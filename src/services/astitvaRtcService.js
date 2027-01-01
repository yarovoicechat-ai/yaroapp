/**
 * Astitva RTC Client Adapter for YaroApp
 *
 * Bridges YaroApp's authenticated backend endpoints (/rtc/client-config, /rtc/tokens)
 * with @astitva/react-native-rtc. Never embeds private API secrets, App Certificates,
 * or dummy fallback credentials in frontend code.
 */

import { apiUtil } from '../utils/apiUtil';

let cachedClientConfig = {
  provider: 'agora',
  appId: null,
  signalingUrl: null,
  apiBaseUrl: null,
  lastFetchedAt: 0,
};

let webRtcGlobalsRegistered = false;

function ensureWebRtcGlobals() {
  if (webRtcGlobalsRegistered) return;
  try {
    // eslint-disable-next-line global-require
    const webrtc = require('react-native-webrtc');
    if (typeof webrtc?.registerGlobals === 'function') {
      webrtc.registerGlobals();
    }
    webRtcGlobalsRegistered = true;
  } catch (_) {
    // Non-RN test environments (Jest) mock the SDK without react-native-webrtc
  }
}

function loadAstitvaSdk() {
  ensureWebRtcGlobals();
  try {
    // Dynamic require preserves existing Agora-only builds until native linking is enabled
    // eslint-disable-next-line global-require
    return require('@astitva/react-native-rtc');
  } catch (err) {
    throw new Error(
      `@astitva/react-native-rtc is not linked in this build: ${err?.message || err}`,
    );
  }
}

let initializedSdkSignature = null;
let inFlightJoinPromise = null;

export function resetAstitvaSdkGuard() {
  initializedSdkSignature = null;
  inFlightJoinPromise = null;
}

export function validateAstitvaSessionCredentials(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const appId = typeof payload.appId === 'string' ? payload.appId.trim() : '';
  const signalingUrl =
    typeof payload.signalingUrl === 'string' ? payload.signalingUrl.trim() : '';
  const rawToken = payload.token ?? payload.sessionToken;
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  const channelName =
    typeof payload.channelName === 'string' ? payload.channelName.trim() : '';
  const uid = payload.uid !== undefined && payload.uid !== null ? String(payload.uid).trim() : '';

  if (!appId || !signalingUrl || !token || !channelName || !uid) {
    return null;
  }

  if (payload.expiresAt) {
    const expMs = new Date(payload.expiresAt).getTime();
    if (!Number.isFinite(expMs) || expMs <= Date.now()) {
      return null;
    }
  }

  if (typeof __DEV__ !== 'undefined' && !__DEV__ && !signalingUrl.startsWith('wss://')) {
    return null;
  }

  return {
    appId,
    signalingUrl,
    apiBaseUrl: typeof payload.apiBaseUrl === 'string' ? payload.apiBaseUrl.trim() : undefined,
    token,
    channelName,
    uid,
    role: payload.role || 'publisher',
    expiresAt: payload.expiresAt || undefined,
    iceServers: Array.isArray(payload.iceServers) ? payload.iceServers : undefined,
  };
}

/**
 * Resolves the authoritative room RTC execution plan solely from the room-token backend response.
 * Never allows global /rtc/client-config to override the room's persisted provider.
 */
export function resolveRoomRtcExecutionPlan(creds) {
  if (!creds || typeof creds !== 'object') {
    throw new Error('The server did not provide room voice credentials. Please leave and rejoin the room.');
  }

  const rawProvider = String(creds.provider || creds.rawProvider || creds.rtcProvider || '')
    .trim()
    .toLowerCase();

  if (rawProvider === 'astitva' || rawProvider === 'yaro_rtc' || rawProvider === 'astitva_rtc') {
    const validated = validateAstitvaSessionCredentials({
      ...creds,
      role: creds.role || (creds.isPublisher === false ? 'subscriber' : 'publisher'),
    });
    if (!validated) {
      throw new Error('The server returned invalid or expired Astitva room voice credentials.');
    }
    return {
      provider: 'astitva',
      credentials: validated,
      isPublisher: creds.isPublisher !== false && validated.role !== 'subscriber',
    };
  }

  if (!rawProvider || rawProvider === 'agora') {
    const appId = creds.appId ? String(creds.appId).trim() : '';
    const channelName = creds.channelName ? String(creds.channelName).trim() : '';
    const token = creds.token ? String(creds.token).trim() : '';
    const uid = Number(creds.agoraUid);
    if (!token || !appId || !channelName || !Number.isInteger(uid) || uid <= 0) {
      throw new Error('The server did not provide valid room voice credentials. Please leave and rejoin the room.');
    }
    return {
      provider: 'agora',
      credentials: {
        appId,
        channelName,
        uid,
        token,
      },
      isPublisher: creds.isPublisher !== false,
    };
  }

  throw new Error(`Unsupported room RTC provider: ${creds.provider}`);
}

export const AstitvaRtcService = {
  /**
   * Fetches active RTC provider & public App ID configuration from YaroServer.
   * Never returns or caches private App Certificates or API secrets.
   */
  async getClientConfig(forceRefresh = false) {
    const now = Date.now();
    if (
      !forceRefresh &&
      cachedClientConfig.lastFetchedAt &&
      now - cachedClientConfig.lastFetchedAt < 300000
    ) {
      return cachedClientConfig;
    }

    const res = await apiUtil.get('/rtc/client-config');
    const data = res?.data?.data || res?.data || {};
    const rawProv = String(data.provider || data.rawProvider || '').trim().toLowerCase();
    cachedClientConfig = {
      provider: rawProv === 'astitva' || rawProv === 'yaro_rtc' ? 'astitva' : 'agora',
      appId: data.appId ? String(data.appId).trim() : null,
      signalingUrl: data.signalingUrl ? String(data.signalingUrl).trim() : null,
      apiBaseUrl: data.apiBaseUrl ? String(data.apiBaseUrl).trim() : null,
      lastFetchedAt: now,
    };
    return cachedClientConfig;
  },

  /**
   * Requests a short-lived Astitva RTC token (and optional ephemeral TURN iceServers)
   * from the authenticated app backend.
   */
  async fetchSessionToken({ channelName, uid, role = 'publisher' }) {
    if (!channelName || !uid) {
      throw new Error('channelName and uid are required to request an Astitva RTC token');
    }
    const res = await apiUtil.post('/rtc/tokens', {
      channelName: String(channelName),
      uid: String(uid),
      role,
    });
    const payload = res?.data?.data || res?.data;
    const validated = validateAstitvaSessionCredentials({
      ...payload,
      channelName: payload?.channelName || channelName,
      uid: payload?.uid || uid,
    });
    if (!validated) {
      throw new Error('Backend did not return valid Astitva RTC session credentials');
    }
    return validated;
  },

  /**
   * Resolves Astitva RTC session credentials for a call or room ONLY when the backend
   * active RTC provider is 'astitva'. Returns null when Agora is active or unavailable.
   */
  async resolveCallSessionIfActive({ channelName, uid, role = 'publisher', existingPayload = null } = {}) {
    try {
      const existingProvider = String(
        existingPayload?.rtcProvider || existingPayload?.astitvaRtc?.provider || '',
      )
        .trim()
        .toLowerCase();
      if (existingProvider === 'astitva' || existingProvider === 'yaro_rtc' || existingProvider === 'astitva_rtc') {
        const prevalidated = validateAstitvaSessionCredentials({
          ...existingPayload?.astitvaRtc,
          channelName: existingPayload?.astitvaRtc?.channelName || channelName,
          uid: existingPayload?.astitvaRtc?.uid || uid,
        });
        if (prevalidated) {
          return { rtcProvider: 'astitva', astitvaRtc: prevalidated };
        }
      }

      const cfg = await this.getClientConfig();
      if (cfg?.provider !== 'astitva' || !channelName || !uid) {
        return null;
      }

      const creds = await this.fetchSessionToken({
        channelName: String(channelName),
        uid: String(uid),
        role,
      });
      return { rtcProvider: 'astitva', astitvaRtc: creds };
    } catch (_) {
      return null;
    }
  },

  /**
   * Creates and connects a real @astitva/react-native-rtc call/room session.
   */
  async createAndJoinSession(sessionCredentials, callbacks = {}, sdkOverride = null) {
    const creds = validateAstitvaSessionCredentials(sessionCredentials);
    if (!creds) {
      throw new Error('Missing valid Astitva RTC credentials (appId, signalingUrl, token, channelName, uid)');
    }

    const sdk = sdkOverride || loadAstitvaSdk();
    const signature = `${creds.appId}:${creds.signalingUrl}:${creds.apiBaseUrl || ''}`;
    if (initializedSdkSignature !== signature) {
      sdk.initialize({
        appId: creds.appId,
        signalingUrl: creds.signalingUrl,
        apiBaseUrl: creds.apiBaseUrl,
        autoReconnect: true,
        maxReconnectAttempts: 15,
        defaultAudioRoute: callbacks.defaultAudioRoute || 'speaker',
      });
      initializedSdkSignature = signature;
    }

    if (inFlightJoinPromise) {
      return inFlightJoinPromise;
    }

    inFlightJoinPromise = (async () => {
      const client = sdk.createClient();
      const unsubs = [];

      if (typeof callbacks.onConnectionStateChanged === 'function') {
        unsubs.push(client.on('connectionStateChanged', callbacks.onConnectionStateChanged));
      }
      if (typeof callbacks.onParticipantLeft === 'function') {
        unsubs.push(client.on('participantLeft', callbacks.onParticipantLeft));
      }
      if (typeof callbacks.onMuteChanged === 'function') {
        unsubs.push(client.on('muteChanged', callbacks.onMuteChanged));
      }
      if (typeof callbacks.onError === 'function') {
        unsubs.push(client.on('error', callbacks.onError));
      }
      if (typeof callbacks.onLocalStreamChanged === 'function') {
        unsubs.push(client.on('localStreamChanged', callbacks.onLocalStreamChanged));
      }
      if (typeof callbacks.onRemoteStreamAdded === 'function') {
        unsubs.push(client.on('remoteStreamAdded', callbacks.onRemoteStreamAdded));
      }
      if (typeof callbacks.onRemoteStreamRemoved === 'function') {
        unsubs.push(client.on('remoteStreamRemoved', callbacks.onRemoteStreamRemoved));
      }
      if (typeof callbacks.onConsumerLayersChanged === 'function') {
        unsubs.push(client.on('consumerLayersChanged', callbacks.onConsumerLayersChanged));
      }

      try {
        await client.joinRoom({
          channelName: creds.channelName,
          uid: creds.uid,
          token: creds.token,
          role: creds.role,
          publishAudio: callbacks.publishAudio !== false,
          publishVideo: Boolean(callbacks.publishVideo),
          ...(callbacks.video ? { video: callbacks.video } : {}),
        });
      } catch (joinError) {
        for (const off of unsubs) {
          try { if (typeof off === 'function') off(); } catch (_) {}
        }
        try { await client.leaveRoom(); } catch (_) {}
        try { await client.destroy(); } catch (_) {}
        throw joinError;
      }

      return {
        provider: 'astitva',
        client,
        async setMuted(muted) {
          if (muted) {
            await client.muteAudio();
          } else {
            if (!client.localProducer && typeof client.enableMicrophone === 'function') {
              await client.enableMicrophone();
            }
            await client.unmuteAudio();
          }
        },
        async setVideoMuted(muted) {
          if (muted) await client.muteVideo();
          else await client.unmuteVideo();
        },
        async enableCamera(opts) {
          return client.enableCamera(opts);
        },
        async disableCamera() {
          return client.disableCamera();
        },
        async switchCamera() {
          return client.switchCamera();
        },
        async setVideoQuality(consumerId, spatialLayer, temporalLayer) {
          return client.setVideoQuality(consumerId, spatialLayer, temporalLayer);
        },
        async requestKeyFrame(consumerId) {
          return client.requestKeyFrame(consumerId);
        },
        getLocalVideoStreamURL() {
          return client.getLocalVideoStreamURL();
        },
        getRemoteStreams() {
          return client.getRemoteStreams();
        },
        async setSpeaker(speakerOn) {
          await client.setAudioRoute(speakerOn ? 'speaker' : 'earpiece');
        },
        async setAudioRoute(route) {
          return client.setAudioRoute(route);
        },
        async getStats() {
          return client.getStats();
        },
        async reconnect() {
          return client.reconnect();
        },
        async teardown() {
          for (const off of unsubs) {
            try { if (typeof off === 'function') off(); } catch (_) {}
          }
          try { await client.leaveRoom(); } catch (_) {}
          try { await client.destroy(); } catch (_) {}
        },
      };
    })();

    try {
      return await inFlightJoinPromise;
    } finally {
      inFlightJoinPromise = null;
    }
  },
};

export default AstitvaRtcService;
