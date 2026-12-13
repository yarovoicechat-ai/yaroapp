import { AppState, NativeEventEmitter, NativeModules } from 'react-native';
import { useEffect, useState } from 'react';

const DEVICE_EVENT = 'yaroDeviceRuntime';
const API_WINDOW = 20;
const nativeRuntime = NativeModules.YaroDeviceRuntime;
const nativeEmitter = nativeRuntime ? new NativeEventEmitter(nativeRuntime) : null;
const listeners = new Set();
const requestSamples = [];
let nativeSubscription = null;
let appStateSubscription = null;
let started = false;
let state = {
  appState: AppState.currentState || 'active',
  device: null,
  profile: 'balanced',
  thermalLevel: 'unknown',
  network: { available: true, validated: true, type: 'unknown' },
  networkProfile: 'unknown',
  networkMetrics: { p50Ms: null, p95Ms: null, failureRate: 0, consecutiveFailures: 0, samples: 0 },
  socket: { reconnects: 0, failures: 0 },
  updatedAt: Date.now(),
};

const emit = () => {
  state = { ...state, updatedAt: Date.now() };
  listeners.forEach(listener => {
    try { listener(state); } catch (_) {}
  });
};

const thermalName = status => ({
  0: 'normal', 1: 'light', 2: 'moderate', 3: 'severe', 4: 'critical', 5: 'emergency', 6: 'shutdown',
}[Number(status)] || 'unknown');

const percentile = (values, q) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]);
};

const getNetworkProfile = (network, metrics) => {
  if (network?.available === false || network?.validated === false) return 'offline';
  if (!metrics.samples) return 'unknown';
  if (metrics.consecutiveFailures >= 3 || metrics.failureRate >= 0.5 || (metrics.p95Ms || 0) >= 5000) return 'veryPoor';
  if (metrics.failureRate >= 0.25 || (metrics.p95Ms || 0) >= 3000) return 'poor';
  if (metrics.failureRate >= 0.1 || (metrics.p50Ms || 0) >= 1200) return 'moderate';
  return 'good';
};

const getDeviceProfile = (device, thermalLevel, frameSamples = null) => {
  const thermal = Number(device?.thermalStatus);
  if (device?.lowRamDevice || device?.lowMemory || thermal >= 3) return 'low';
  if (thermal === 1 || thermal === 2) return 'balanced';
  if (Number.isFinite(frameSamples?.jankRate) && frameSamples.frames >= 30) {
    if (frameSamples.jankRate >= 0.15) return 'low';
    if (frameSamples.jankRate >= 0.05) return 'balanced';
  }
  const available = Number(device?.availableMemoryMb);
  const threshold = Number(device?.memoryThresholdMb);
  if (available > 0 && threshold > 0 && available < threshold * 1.25) return 'low';
  if (available > 0 && threshold > 0 && available < threshold * 2) return 'balanced';
  return 'high';
};

export const calculateAdaptiveState = (previous, patch) => {
  const merged = {
    ...previous,
    ...patch,
    device: patch.device ? { ...(previous.device || {}), ...patch.device } : previous.device,
    network: patch.network ? { ...previous.network, ...patch.network } : previous.network,
    socket: patch.socket ? { ...previous.socket, ...patch.socket } : previous.socket,
  };
  const thermalLevel = thermalName(merged.device?.thermalStatus);
  const metrics = merged.networkMetrics || previous.networkMetrics;
  const profile = getDeviceProfile(merged.device, thermalLevel, merged.frameSamples);
  return {
    ...merged,
    profile,
    thermalLevel,
    networkProfile: getNetworkProfile(merged.network, metrics),
  };
};

export const subscribeAdaptiveRuntime = listener => {
  listeners.add(listener);
  listener(state);
  return () => listeners.delete(listener);
};

export const useAdaptiveSelector = selector => {
  const [selected, setSelected] = useState(() => selector(state));
  useEffect(() => subscribeAdaptiveRuntime(next => {
    const value = selector(next);
    setSelected(previous => (Object.is(previous, value) ? previous : value));
  }), [selector]);
  return selected;
};

export const getAdaptiveRuntimeState = () => state;

const update = patch => {
  state = calculateAdaptiveState(state, patch);
  emit();
};

export const startAdaptiveRuntime = () => {
  if (started) return () => {};
  started = true;
  if (nativeEmitter) {
    nativeSubscription = nativeEmitter.addListener(DEVICE_EVENT, payload => {
      const previousFrames = state.frameSamples || { frames: 0, slowFrames: 0 };
      const device = { ...payload };
      const network = device.network || state.network;
      delete device.network;
      const frames = Number(device.framesObserved) || 0;
      const slowFrames = Number(device.slowFramesObserved) || 0;
      delete device.framesObserved;
      delete device.slowFramesObserved;
      const totalFrames = previousFrames.frames + frames;
      const totalSlowFrames = previousFrames.slowFrames + slowFrames;
      update({
        device,
        network,
        frameSamples: {
          frames: totalFrames,
          slowFrames: totalSlowFrames,
          jankRate: totalFrames ? totalSlowFrames / totalFrames : null,
        },
      });
    });
    Promise.resolve(nativeRuntime.startMonitoring?.())
      .then(payload => {
        if (payload && typeof payload === 'object') {
          const device = { ...payload };
          const network = device.network || state.network;
          delete device.network;
          update({ device, network });
        }
      })
      .catch(() => {});
  }
  appStateSubscription = AppState.addEventListener('change', appState => update({ appState }));
  return stopAdaptiveRuntime;
};

export const stopAdaptiveRuntime = () => {
  if (!started) return;
  started = false;
  nativeSubscription?.remove?.();
  nativeSubscription = null;
  appStateSubscription?.remove?.();
  appStateSubscription = null;
  try { nativeRuntime?.stopMonitoring?.(); } catch (_) {}
};

export const recordNetworkRequest = ({ durationMs, success, method, url, retry = false }) => {
  const normalizedMethod = String(method || 'get').toUpperCase();
  const endpoint = String(url || '').split('?')[0].slice(0, 100);
  requestSamples.push({
    durationMs: Math.max(0, Number(durationMs) || 0),
    success: Boolean(success),
    method: normalizedMethod,
    endpoint,
    retry: Boolean(retry),
    at: Date.now(),
  });
  if (requestSamples.length > API_WINDOW) requestSamples.splice(0, requestSamples.length - API_WINDOW);
  let consecutiveFailures = 0;
  for (let i = requestSamples.length - 1; i >= 0 && !requestSamples[i].success; i -= 1) consecutiveFailures += 1;
  const latencies = requestSamples.filter(sample => sample.success).map(sample => sample.durationMs);
  const failed = requestSamples.filter(sample => !sample.success).length;
  const networkMetrics = {
    p50Ms: percentile(latencies, 0.5),
    p95Ms: percentile(latencies, 0.95),
    failureRate: requestSamples.length ? failed / requestSamples.length : 0,
    consecutiveFailures,
    samples: requestSamples.length,
  };
  update({ networkMetrics, lastRequest: { method: normalizedMethod, endpoint, success: Boolean(success), retry: Boolean(retry) } });
};

export const recordSocketSignal = type => {
  const socket = { ...state.socket };
  if (type === 'reconnect') socket.reconnects += 1;
  if (type === 'connect_error' || type === 'reconnect_error') socket.failures += 1;
  update({ socket });
  if (type === 'connect_error') {
    recordNetworkRequest({ method: 'SOCKET', url: '/socket.io', durationMs: 5000, success: false });
  }
};

export const isDecorativeAnimationReduced = () => state.profile === 'low' || state.thermalLevel === 'severe' || state.thermalLevel === 'critical' || state.thermalLevel === 'emergency';
export const isNetworkPoor = () => ['poor', 'veryPoor', 'offline'].includes(state.networkProfile);

const activeDecorativeEffects = new Set();
let nextEffectId = 0;
export const reserveDecorativeEffect = profile => {
  const limit = profile === 'low' ? 1 : profile === 'balanced' ? 4 : Number.POSITIVE_INFINITY;
  if (activeDecorativeEffects.size >= limit) return null;
  const id = ++nextEffectId;
  activeDecorativeEffects.add(id);
  return () => activeDecorativeEffects.delete(id);
};

