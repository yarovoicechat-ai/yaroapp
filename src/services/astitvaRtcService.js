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
        const rtcJoinT0 = Date.now();
        console.log(`[RTC-TIMING] astitva_join_start channel=${creds.channelName} role=${creds.role}`);
        await client.joinRoom({
          channelName: creds.channelName,
          uid: creds.uid,
          token: creds.token,
          role: creds.role,
          publishAudio: callbacks.publishAudio !== false,
          publishVideo: Boolean(callbacks.publishVideo),
          ...(callbacks.video ? { video: callbacks.video } : {}),
        });
        console.log(`[RTC-TIMING] astitva_join_connected channel=${creds.channelName} elapsed_ms=${Date.now() - rtcJoinT0}`);
      } catch (joinError) {
        for (const off of unsubs) {
          try { if (typeof off === 'function') off(); } catch (_) {}
        }
        try { await client.leaveRoom(); } catch (_) {}
        try { await client.destroy(); } catch (_) {}
        throw joinError;
      }

      // ===== Real-Time Audio Health Watchdog (Fixes silent UDP/ICE/NAT stalls) =====
      // Root cause in @astitva/react-native-rtc:
      // 1) transport connectionstatechange 'disconnected' sets state='reconnecting'
      //    without calling restartIce() or scheduleAutoReconnect().
      // 2) ws.onclose skips scheduleAutoReconnect() when state is already 'reconnecting'.
      // 3) No getStats() RTP watchdog exists to detect silent media death while TCP socket stays open.
      const WATCHDOG_INTERVAL_MS = 4000;
      const RECOVERY_COOLDOWN_MS = 12000;
      let watchdogTimer = null;
      let watchdogDestroyed = false;
      let lastStats = null;
      let lastRecoveryAt = 0;
      let recoveryCount = 0;
      let transportDegradedTicks = 0;
      let reconnectingStuckTicks = 0;
      let outboundStalledTicks = 0;
      let inboundStalledTicks = 0;
      let recoveryInFlight = false;
      let lastRecoveryAction = 'none';

      const emitHealth = (health) => {
        if (typeof callbacks.onAudioHealth === 'function') {
          try { callbacks.onAudioHealth(health); } catch (_) {}
        }
      };

      const triggerBoundedRecovery = async (reason, preferFullReconnect = false) => {
        if (watchdogDestroyed || recoveryInFlight) return;
        const now = Date.now();
        const minCooldown = recoveryCount >= 6 ? 30000 : RECOVERY_COOLDOWN_MS;
        if (now - lastRecoveryAt < minCooldown) return;

        recoveryInFlight = true;
        lastRecoveryAt = now;
        recoveryCount += 1;

        try {
          if (!preferFullReconnect && typeof client.restartIce === 'function') {
            lastRecoveryAction = `restartIce:${reason}`;
            console.warn(`[YARO_RTC Watchdog] #${recoveryCount} restartIce (${reason})`);
            await client.restartIce();
          } else if (typeof client.reconnect === 'function') {
            lastRecoveryAction = `reconnect:${reason}`;
            console.warn(`[YARO_RTC Watchdog] #${recoveryCount} reconnect (${reason})`);
            await client.reconnect();
          }
        } catch (err) {
          console.warn(`[YARO_RTC Watchdog] restartIce failed (${err?.message || err}); escalating to reconnect`);
          try {
            if (!watchdogDestroyed && typeof client.reconnect === 'function') {
              lastRecoveryAction = `reconnect_fallback:${reason}`;
              await client.reconnect();
            }
          } catch (recErr) {
            console.warn(`[YARO_RTC Watchdog] reconnect failed:`, recErr?.message || recErr);
          }
        } finally {
          recoveryInFlight = false;
        }
      };

      const runWatchdogTick = async () => {
        if (watchdogDestroyed || recoveryInFlight) return;
        if (typeof client.getStats !== 'function') return;

        try {
          const snap = await client.getStats();
          if (watchdogDestroyed || !snap) return;

          const prev = lastStats;
          lastStats = snap;

          const deltaInPkts = prev ? Math.max(0, (snap.inboundPacketsReceived || 0) - (prev.inboundPacketsReceived || 0)) : 0;
          const deltaOutPkts = prev ? Math.max(0, (snap.outboundPacketsSent || 0) - (prev.outboundPacketsSent || 0)) : 0;

          if (deltaInPkts > 0 || deltaOutPkts > 0) {
            // Fresh RTP flowing — reset escalation counters
            recoveryCount = 0;
          }

          const sendBad = ['disconnected', 'failed', 'closed'].includes(String(snap.sendTransportState || '')) ||
            ['disconnected', 'failed', 'closed'].includes(String(snap.sendIceState || ''));
          const recvBad = ['disconnected', 'failed', 'closed'].includes(String(snap.recvTransportState || '')) ||
            ['disconnected', 'failed', 'closed'].includes(String(snap.recvIceState || ''));

          const connState = String(snap.connectionState || '');

          if (sendBad || recvBad) {
            transportDegradedTicks += 1;
          } else {
            transportDegradedTicks = 0;
          }

          if (connState === 'reconnecting') {
            reconnectingStuckTicks += 1;
          } else {
            reconnectingStuckTicks = 0;
          }

          const trackEnded = snap.audioTrackState === 'ended';
          const shouldBeSending = callbacks.publishAudio !== false && !snap.muted && creds.role !== 'subscriber' && creds.role !== 'audience';
          if (shouldBeSending && (trackEnded || (prev && deltaOutPkts === 0 && connState === 'connected'))) {
            outboundStalledTicks += 1;
          } else {
            outboundStalledTicks = 0;
          }

          const remoteCount = typeof client.getRemoteStreams === 'function' ? (client.getRemoteStreams()?.length || 0) : 0;
          if (remoteCount > 0 && connState === 'connected' && prev && deltaInPkts === 0) {
            inboundStalledTicks += 1;
          } else {
            inboundStalledTicks = 0;
          }

          emitHealth({
            ...snap,
            deltaInPkts,
            deltaOutPkts,
            remoteCount,
            recoveryCount,
            lastRecoveryAction,
          });

          // 1. Transport / ICE stuck in disconnected/failed for >= 8s (fixes client.js silent drop)
          if (transportDegradedTicks >= 2) {
            const escalate = transportDegradedTicks >= 4 || snap.sendIceState === 'failed' || snap.recvIceState === 'failed';
            transportDegradedTicks = 0;
            void triggerBoundedRecovery(
              `transport_${snap.sendTransportState}_${snap.recvTransportState}_ice_${snap.sendIceState}_${snap.recvIceState}`,
              escalate
            );
            return;
          }

          // 2. Stuck in 'reconnecting' state for >= 12s (fixes client.js ws.onclose bug)
          if (reconnectingStuckTicks >= 3) {
            reconnectingStuckTicks = 0;
            void triggerBoundedRecovery('stuck_reconnecting', true);
            return;
          }

          // 3. Local outbound mic track died or stopped sending while unmuted for >= 12s
          if (trackEnded || outboundStalledTicks >= 3) {
            outboundStalledTicks = 0;
            void triggerBoundedRecovery(trackEnded ? 'local_track_ended' : 'outbound_rtp_stall', trackEnded);
            return;
          }

          // 4. Both inbound & outbound completely stalled while connected for >= 16s (silent NAT drop)
          if (inboundStalledTicks >= 4 && (!shouldBeSending || (prev && deltaOutPkts === 0))) {
            inboundStalledTicks = 0;
            void triggerBoundedRecovery('silent_rtp_nat_stall', false);
          }
        } catch (statsErr) {
          console.warn('[YARO_RTC Watchdog] stats poll error:', statsErr?.message || statsErr);
        }
      };

      watchdogTimer = setInterval(() => {
        void runWatchdogTick();
      }, WATCHDOG_INTERVAL_MS);

      return {
        provider: 'astitva',
        client,
        getAudioHealth() {
          return {
            lastStats,
            recoveryCount,
            lastRecoveryAction,
            transportDegradedTicks,
            reconnectingStuckTicks,
            outboundStalledTicks,
            inboundStalledTicks,
          };
        },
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
          watchdogDestroyed = true;
          if (watchdogTimer) {
            clearInterval(watchdogTimer);
            watchdogTimer = null;
          }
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
