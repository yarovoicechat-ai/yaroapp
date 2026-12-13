import AsyncStorage from "@react-native-async-storage/async-storage";
import axios from "axios";
import { BASE_URL } from "@env";
import { jwtDecode } from "jwt-decode";
import { AlertService } from "./AlertService";
import i18next from "i18next";
import { clearAuthSession } from './authSession';
import { getInstallationDeviceId } from './deviceIdentity';
import { DeviceEventEmitter } from 'react-native';
import { recordNetworkRequest } from '../performance/adaptiveRuntime';

const PRODUCTION_BASE_URL = 'https://api.yaroapp.in/api';
const normalizeApiBaseUrl = rawUrl => {
  const origin = String(rawUrl || PRODUCTION_BASE_URL)
    .trim()
    .replace(/\/+$/, '')
    .replace(/(?:\/api)+$/i, '');
  return `${origin}/api`;
};
const API_BASE_URL = normalizeApiBaseUrl(BASE_URL || PRODUCTION_BASE_URL);
const NETWORK_TIMEOUT_MS = 15000;
const INVALID_REFRESH_STATUSES = [400, 401, 403, 404];
let privateGetAuthEpoch = 0;

// Public instance (no tokens, no interceptors)
const apiPublic = axios.create({
  baseURL: API_BASE_URL,
  timeout: NETWORK_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

// Private instance (tokens + interceptors)
const apiUtil = axios.create({
  baseURL: API_BASE_URL,
  timeout: NETWORK_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

const addNetworkRetry = (client) => {
  client.interceptors.response.use(
    response => {
      const config = response?.config;
      if (config) {
        recordNetworkRequest({
          durationMs: Date.now() - (config.__networkStartedAt || Date.now()),
          success: true,
          method: config.method,
          url: config.url,
          retry: Number(config.__networkRetryCount) > 0,
        });
      }
      return response;
    },
    async error => {
      const config = error.config;
      if (config) {
        recordNetworkRequest({
          durationMs: Date.now() - (config.__networkStartedAt || Date.now()),
          success: false,
          method: config.method,
          url: config.url,
          retry: Number(config.__networkRetryCount) > 0,
        });
      }
      const retryable = !error.response || [502, 503, 504].includes(error.response?.status);
      const readOnly = ['get', 'head', 'options'].includes(String(config?.method || 'get').toLowerCase());
      const retryCount = Number(config?.__networkRetryCount) || 0;
      const maxRetries = error.response ? 2 : 1;
      if (
        config && readOnly && config.networkRetry !== false && retryable &&
        error.code !== 'ERR_CANCELED' && retryCount < maxRetries
      ) {
        config.__networkRetryCount = retryCount + 1;
        if (error.code === 'ECONNABORTED') {
          config.timeout = Math.max(5000, Math.min(Number(config.timeout) || NETWORK_TIMEOUT_MS, 8000));
        }
        const baseDelay = Math.min(2500, 500 * (2 ** retryCount));
        const jitter = Math.floor(Math.random() * Math.max(100, baseDelay * 0.25));
        await new Promise(resolve => setTimeout(resolve, baseDelay + jitter));
        return client.request(config);
      }
      return Promise.reject(error);
    }
  );
};

addNetworkRetry(apiPublic);
addNetworkRetry(apiUtil);

const installReadDeduplication = (client, authenticated) => {
  const originalGet = client.get.bind(client);
  const pending = new Map();
  client.get = (url, config = {}) => {
    if (config.dedupe === false || config.signal || config.cancelToken) return originalGet(url, config);
    let paramsKey;
    try {
      const params = config.params || {};
      paramsKey = JSON.stringify(Object.keys(params).sort().reduce((result, key) => {
        result[key] = params[key];
        return result;
      }, {}));
    } catch (_) {
      return originalGet(url, config);
    }
    const authScope = authenticated ? privateGetAuthEpoch : 'public';
    const key = `${authScope}:${String(url)}:${paramsKey}:${config.timeout || NETWORK_TIMEOUT_MS}`;
    const existing = pending.get(key);
    if (existing) return existing;
    const request = originalGet(url, config);
    pending.set(key, request);
    const release = () => { if (pending.get(key) === request) pending.delete(key); };
    request.then(release, release);
    return request;
  };
  return () => pending.clear();
};

installReadDeduplication(apiPublic, false);
const clearPrivatePendingGets = installReadDeduplication(apiUtil, true);
DeviceEventEmitter.addListener('auth-session-expired', () => {
  privateGetAuthEpoch += 1;
  clearPrivatePendingGets();
});
DeviceEventEmitter.addListener('auth-tokens-updated', () => {
  privateGetAuthEpoch += 1;
  clearPrivatePendingGets();
});

apiPublic.interceptors.request.use(req => {
  req.__networkStartedAt = Date.now();
  return req;
});
apiUtil.interceptors.request.use(req => {
  req.__networkStartedAt = Date.now();
  return req;
});

apiPublic.interceptors.request.use(async (req) => {
  try {
    const devId = await getInstallationDeviceId();
    if (devId && req.headers) {
      req.headers['x-device-id'] = devId;
    }
  } catch (_) {}
  return req;
});

apiPublic.interceptors.response.use(
  (response) => response,
  async (error) => {
    const resData = error.response?.data;
    const statusCode = error.response?.status;
    const errorCode = resData?.code || resData?.errorCode;
    if (statusCode === 403 && (errorCode === 'ACCOUNT_BANNED' || errorCode === 'DEVICE_BANNED')) {
      try {
        DeviceEventEmitter.emit('AUTH_BANNED_EVENT', {
          code: errorCode,
          message: resData.message,
          ...resData.data,
        });
      } catch (_) {}
    }
    return Promise.reject(error);
  }
);

const getApiErrorMessage = (error, fallback = 'Something went wrong') => {
  if (error?.code === '12501' || error?.message?.includes('CANCELLED') || error?.message?.includes('canceled')) {
    return 'Google Sign-In canceled.';
  }
  if (error?.code === '10' || error?.message?.includes('DEVELOPER_ERROR') || error?.message?.includes('10:')) {
    return 'Google Sign-In error: SHA-1 fingerprint mismatch or missing Google Play Services configuration.';
  }
  if (!error?.response) {
    const msg = error?.message || '';
    if (msg.includes('Network Error') || msg.includes('ERR_NETWORK') || msg.includes('timeout') || msg.includes('ECONNABORTED')) {
      const detail = msg ? ` (${msg})` : '';
      return `Server se connection nahi ho pa raha. Internet check karke dobara try karein.${detail}`;
    }
    return msg || fallback;
  }
  const data = error.response?.data;
  if (data?.message) return data.message;
  if (Array.isArray(data?.errors) && data.errors[0]?.message) return data.errors[0].message;
  if (Array.isArray(data?.errors) && data.errors[0]?.msg) return data.errors[0].msg;
  if (typeof data === 'string' && data.length < 150) return data;
  return error.message || fallback;
};

const exchangeCoins = async (coins) => {
  try {
    return await apiUtil.post('/user/exchange-coins', { coins });
  } catch (error) {
    if (error.response?.status !== 404) throw error;
    return apiUtil.post('/user/exchange', { coins });
  }
};

// --------------------
// Refresh Token API (using apiPublic)
// --------------------
const refreshTokenGenerate = async (body) => {
  try {
    const response = await apiPublic.post("/auth/refresh-token", body);
    console.log("Refresh API Response:", response.data);
    return response;
  } catch (error) {
    console.log("Refresh API Failed:", error.response?.data || error.message);
    throw error;
  }
};

let refreshPromise = null;
let memoryAccessToken = null;
let memoryRefreshToken = null;

export const setMemoryAuthTokens = (accessToken, refreshToken) => {
  const changed = (accessToken !== undefined && (accessToken || null) !== memoryAccessToken) ||
    (refreshToken !== undefined && (refreshToken || null) !== memoryRefreshToken);
  if (accessToken !== undefined) memoryAccessToken = accessToken || null;
  if (refreshToken !== undefined) memoryRefreshToken = refreshToken || null;
  if (changed) {
    privateGetAuthEpoch += 1;
    clearPrivatePendingGets();
  }
};

export const clearMemoryAuthTokens = () => {
  memoryAccessToken = null;
  memoryRefreshToken = null;
  privateGetAuthEpoch += 1;
  clearPrivatePendingGets();
};

DeviceEventEmitter.addListener('auth-session-expired', clearMemoryAuthTokens);
DeviceEventEmitter.addListener('auth-tokens-updated', (tokens) => {
  if (tokens) {
    setMemoryAuthTokens(tokens.accessToken, tokens.refreshToken);
  }
});

const decodedExpCache = new Map();
const getJwtExpMs = (jwt) => {
  if (!jwt || typeof jwt !== 'string') return 0;
  if (decodedExpCache.has(jwt)) return decodedExpCache.get(jwt);
  let expMs = 0;
  try {
    const decoded = jwtDecode(jwt);
    expMs = decoded?.exp ? Number(decoded.exp) * 1000 : 0;
  } catch (_) {
    expMs = 0;
  }
  if (decodedExpCache.size > 8) decodedExpCache.clear();
  decodedExpCache.set(jwt, expMs);
  return expMs;
};

// --------------------
// Interceptor for private API
// --------------------
const publicPaths = [
  "/auth/login",
  "/auth/register",
  "/auth/forgot-password",
  "/auth/refresh-token",
];

apiUtil.interceptors.request.use(async (req) => {
  // Attach persistent installation device ID to every request
  try {
    const devId = await getInstallationDeviceId();
    if (devId && req.headers) {
      req.headers['x-device-id'] = devId;
    }
  } catch (_) {}

  // Handle FormData in React Native: remove hardcoded 'application/json' Content-Type
  // so the native layer automatically sets 'multipart/form-data; boundary=...'
  if (req.data && (typeof req.data.append === 'function' || (typeof FormData !== 'undefined' && req.data instanceof FormData))) {
    if (req.headers) {
      delete req.headers['Content-Type'];
      delete req.headers['content-type'];
    }
  }

  // Skip attaching token for public APIs
  if (publicPaths.some((path) => req.url.includes(path))) {
    return req;
  }

  let refreshToken = memoryRefreshToken;
  let token = memoryAccessToken;
  if (!refreshToken || !token) {
    const pairs = await AsyncStorage.multiGet(["refreshToken", "accessToken"]);
    refreshToken = pairs[0]?.[1] || null;
    token = pairs[1]?.[1] || null;
    setMemoryAuthTokens(token, refreshToken);
  }
  if (refreshToken && token) {
    req.headers.Authorization = `Bearer ${token}`;

    const nowMs = Date.now();
    const accessExpMs = getJwtExpMs(token);
    const refreshExpMs = getJwtExpMs(refreshToken);
    const isExpiredAccess = !accessExpMs || accessExpMs - nowMs < 1000;
    const isExpiredRefresh = !refreshExpMs || refreshExpMs - nowMs < 1000;

    if (!isExpiredAccess) {
      // Access token still valid
      return req;
    }

    if (isExpiredRefresh) {
      // Both expired -> clear storage + logout
      console.log("Refresh token expired -> logging out");
      await clearAuthSession();
      return req;
    }

    // Access expired, refresh valid -> get new tokens
    console.log("Access token expired, refreshing...");
    try {
      if (!refreshPromise) {
        refreshPromise = refreshTokenGenerate({ token: refreshToken })
          .finally(() => { refreshPromise = null; });
      }
      const refreshResponse = await refreshPromise;

      const newAccess = refreshResponse.data?.data?.accessToken;

      if (newAccess) {
        setMemoryAuthTokens(newAccess, refreshToken);
        await AsyncStorage.setItem("accessToken", newAccess);
        req.headers.Authorization = `Bearer ${newAccess}`;
      }

      return req;
    } catch (err) {
      console.log("Token refresh failed, clearing storage");
      const status = err.response?.status;
      if (INVALID_REFRESH_STATUSES.includes(status)) {
        await clearAuthSession();
      }
      return req;
    }
  }

  console.log("No tokens found, sending request without auth");
  return req;
});

// --------------------
// Response Interceptor for Global Errors
// --------------------
apiUtil.interceptors.response.use(
  (response) => response,
  async (error) => {
    const resData = error.response?.data;
    const statusCode = error.response?.status;
    const errorCode = resData?.code || resData?.errorCode;

    // Handle Ban Restrictions (Account Banned or Device Banned)
    if (statusCode === 403 && (errorCode === 'ACCOUNT_BANNED' || errorCode === 'DEVICE_BANNED')) {
      try {
        DeviceEventEmitter.emit('AUTH_BANNED_EVENT', {
          code: errorCode,
          message: resData.message,
          ...resData.data,
        });
      } catch (_) {}

      if (errorCode === 'ACCOUNT_BANNED') {
        await clearAuthSession({ notify: false });
      }
      return Promise.reject(error);
    }

    const reqUrl = String(error.config?.url || '').toLowerCase();
    const isBackgroundOrRoomApi =
      Boolean(error.config?.suppressGlobalError) ||
      reqUrl.includes('/games/session/') ||
      reqUrl.includes('/tasks/') ||
      reqUrl.includes('/mic-heartbeat') ||
      reqUrl.includes('/fan-club/') ||
      reqUrl.includes('/contributors') ||
      reqUrl.includes('/watch') ||
      reqUrl.includes('/room-events') ||
      reqUrl.includes('/support');

    if (error.response?.status === 401) {
      const code = error.response?.data?.code;
      const msg = error.response?.data?.message || '';
      if (code === 'SINGLE_DEVICE_LOGOUT' || msg.includes('kisi aur device')) {
        await clearAuthSession();
        AlertService.show(
          'Logged Out',
          msg || 'Aapka account kisi aur device me login ho gaya hai.',
          'error'
        );
      }
    } else if (error.response?.status === 500 && !isBackgroundOrRoomApi) {
      AlertService.show(
        i18next.t('error.server_busy_title') || 'Server Busy',
        i18next.t('error.server_busy_msg') || 'Something went wrong. Please try again after some time.',
        'error'
      );
    }
    return Promise.reject(error);
  }
);

// --------------------
// Exports
// --------------------
export { apiUtil, apiPublic, exchangeCoins, getApiErrorMessage, API_BASE_URL };
export default apiUtil;
