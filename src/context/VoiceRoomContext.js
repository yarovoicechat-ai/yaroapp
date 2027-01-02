import { getRoomSeatConfig } from '../utils/roomSeats';
import { resolveRoomMicMute, getAgoraAudioSyncPlan } from '../utils/roomMicState';
import { mergeCanonicalUser } from '../utils/cosmeticResolver';
import { evaluateRoomInactivity } from '../utils/roomInactivity';
import { AUTH_SESSION_EXPIRED_EVENT } from '../utils/authSession';
import React, { createContext, useContext, useState, useRef, useEffect, useMemo } from 'react';
import { AppState, DeviceEventEmitter, InteractionManager, NativeModules } from 'react-native';
import Video from 'react-native-video';
import { navigationRef, navigate, navigateToVoiceRoom } from '../utils/navigationRef';
import { AlertService } from '../utils/AlertService';
import { getSocket, initSocket } from '../sockets';
import { apiUtil } from '../utils/apiUtil';
import { requestMicrophonePermission } from '../utils/permissions';
import {
  createAgoraRtcEngine,
  ChannelProfileType,
  ClientRoleType,
  AudioMixingStateType,
  AudioMixingReasonType,
  AudioProfileType,
  AudioScenarioType,
} from 'react-native-agora';
import InCallManager from 'react-native-incall-manager';
import { AgoraClientService } from '../services/agoraService';
import { AstitvaRtcService, resolveRoomRtcExecutionPlan } from '../services/astitvaRtcService';
import InAppReviewService from '../services/InAppReviewService';

const normalizeRoomId = (id) => {
  const clean = String(id || '').trim();
  if (/^10000\d{3}$/.test(clean)) {
    const lastDigits = clean.slice(5);
    return `100000000${lastDigits}`.slice(-10);
  }
  return clean;
};

// Persists each user's explicit mic mute preference per room across background/exit/re-entry
const explicitMicMuteByRoom = new Map();

export const isSameRoom = (a, b) => {
  if (!a || !b) return false;
  const idsA = [
    typeof a === 'string' ? a : null,
    a?.id,
    a?.roomId,
    a?.channelName,
    a?._id,
    a?.customDisplayId,
    a?.uniqueId,
    a?.legacyId,
    a?.displayRoomId,
  ].filter(Boolean).map(String);

  const idsB = [
    typeof b === 'string' ? b : null,
    b?.id,
    b?.roomId,
    b?.channelName,
    b?._id,
    b?.customDisplayId,
    b?.uniqueId,
    b?.legacyId,
    b?.displayRoomId,
  ].filter(Boolean).map(String);

  return idsA.some((idA) =>
    idsB.some((idB) => idA === idB || normalizeRoomId(idA) === normalizeRoomId(idB))
  );
};

const getSeatAgoraUids = (userObj) => {
  if (!userObj) return [];
  const uids = new Set();
  const explicitAgoraUid = Number(userObj.agoraUid);
  if (Number.isSafeInteger(explicitAgoraUid) && explicitAgoraUid > 0) uids.add(explicitAgoraUid);
  const numId = Number(userObj.numericUserId || userObj.userId);
  if (Number.isSafeInteger(numId) && numId > 0) uids.add(numId);
  const rawStr = String(userObj.userId || userObj._id || userObj.id || '').trim();
  const numRaw = Number(rawStr);
  if (Number.isSafeInteger(numRaw) && numRaw > 0) uids.add(numRaw);
  const stripped = parseInt(rawStr.replace(/\D/g, '').slice(-8), 10);
  if (Number.isSafeInteger(stripped) && stripped > 0) uids.add(stripped);
  const mongoTail = parseInt(String(userObj._id || userObj.id || '').slice(-8), 16);
  if (Number.isSafeInteger(mongoTail) && mongoTail > 0) uids.add(mongoTail);
  return Array.from(uids);
};

export const isSameUser = (u1, u2) => {
  if (!u1 || !u2) return false;
  const ids1 = [
    typeof u1 === 'string' ? u1 : null,
    u1?.userId,
    u1?.id,
    u1?._id,
    u1?.meethiId,
  ].filter(Boolean).map(String);

  const ids2 = [
    typeof u2 === 'string' ? u2 : null,
    u2?.userId,
    u2?.id,
    u2?._id,
    u2?.meethiId,
  ].filter(Boolean).map(String);

  return ids1.some((id1) =>
    ids2.some((id2) => id1 === id2 || normalizeRoomId(id1) === normalizeRoomId(id2))
  );
};

import { VoiceRoomSpeakingContext, useVoiceRoomSpeaking } from './VoiceRoomSpeakingContext';

const VoiceRoomContext = createContext();

export const VoiceRoomProvider = ({ children }) => {
  const [activeRoom, setActiveRoom] = useState(null);
  const activeRoomRef = useRef(null);
  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [currentSeatIndex, setCurrentSeatIndex] = useState(null);
  const [isOwner, setIsOwner] = useState(false);
  const [isGlobalRoomManager, setIsGlobalRoomManager] = useState(false);
  const [roomOfficialPowers, setRoomOfficialPowers] = useState(null);
  const [admins, setAdmins] = useState([]);
  const [bannedChatUsers, setBannedChatUsers] = useState([]);
  const [mutedUsers, setMutedUsers] = useState([]);
  const [locallyMutedUsers, setLocallyMutedUsers] = useState([]);
  const [seatCount, setSeatCount] = useState(8);
  const [onlineCount, setOnlineCount] = useState(0);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [joinedNotification, setJoinedNotification] = useState(null);

  const [seats, setSeats] = useState([]);
  const [chatMessages, setChatMessages] = useState([]);
  const [activeEntryEffect, setActiveEntryEffect] = useState(null);
  const hasPlayedSelfEntranceRef = useRef(false);
  const nameEffectHandlerRef = useRef(null);
  const [activeVipEntry, setActiveVipEntry] = useState(null);
  const [currentRoomTheme, setCurrentRoomTheme] = useState(null);
  const [currentSeatSkin, setCurrentSeatSkin] = useState(null);
  const [showSeatCharm, setShowSeatCharm] = useState(false);

  // Re-sync local seat and server room cosmetics whenever the user equips/updates a frame or identity asset
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('user:cosmetics_updated', (updatedUser) => {
      if (!updatedUser || typeof updatedUser !== 'object') return;
      const merged = mergeCanonicalUser(currentUserRef.current, updatedUser);
      currentUserRef.current = merged;
      const frame = merged?.equippedFrameAsset || merged?.equippedFrame || merged?.effectiveIdentity?.avatarFrame || null;
      setSeats((prev) =>
        prev.map((s) => {
          if (!s?.user || !isSameUser(s.user, merged)) return s;
          return {
            ...s,
            user: {
              ...s.user,
              ...merged,
              equippedFrame: frame,
              equippedFrameAsset: merged?.equippedFrameAsset || null,
            },
          };
        })
      );
      const roomId = activeRoomIdRef.current;
      const sock = socketRef.current || getSocket();
      if (sock?.connected && roomId) {
        sock.emit('voice_room:join', {
          roomId,
          user: {
            id: merged?._id || merged?.id || '',
            userId: String(merged?.userId || merged?._id || merged?.id || ''),
            name: merged?.name || 'User',
            image: merged?.image || merged?.avatar || '',
            avatar: merged?.image || merged?.avatar || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
            gender: merged?.gender,
            level: merged?.level,
            equippedFrame: merged?.equippedFrameAsset || merged?.equippedFrame || null,
            equippedFrameAsset: merged?.equippedFrameAsset || null,
          },
          silent: true,
          resync: true,
          supportsSpeechActivity: true,
          stealth: Boolean(merged?.officialPowers?.ghostSettings?.stealthEnabled),
          hideEntryAndFrame: Boolean(merged?.officialPowers?.ghostSettings?.hideEntryAndFrame || merged?.officialPowers?.ghostSettings?.stealthEnabled),
        });
      }
    });
    return () => sub.remove();
  }, []);

  // Returning to current active room (e.g. from minimized floating state or other screens)
  // Keep VoiceRoomContext value memoized cleanly below.
  const [agoraStatus, setAgoraStatus] = useState('disconnected'); // 'connecting' | 'connected' | 'error'
  const [agoraErrorMessage, setAgoraErrorMessage] = useState(null);

  // Music Player State
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [currentTrack, setCurrentTrack] = useState(null);
  const [isMusicLoading, setIsMusicLoading] = useState(false);
  const [yaroMusicUri, setYaroMusicUri] = useState(null);
  const [yaroMusicFallbackUri, setYaroMusicFallbackUri] = useState(null);
  const yaroMusicRef = useRef(null);
  const [musicEnhancementStatus, setMusicEnhancementStatus] = useState(null);
  const musicIntentRef = useRef("stopped");
  const [musicVolume, setMusicVolumeState] = useState(500);
  const [bassLevel, setBassLevelState] = useState(6);
  const [micVolume, setMicVolumeState] = useState(100);
  const [speakerphoneEnabled, setSpeakerphoneEnabledState] = useState(true);
  const speakerphoneEnabledRef = useRef(true);
  speakerphoneEnabledRef.current = speakerphoneEnabled;
  const onSongEndedCallbackRef = useRef(null);
  const isSwitchingTrackRef = useRef(false);
  const volumeThrottleTimerRef = useRef(null);

  // Speaking Indicators & Live Requests & Reactions State
  const [speakingSeatIndices, setSpeakingSeatIndices] = useState(new Set());
  const [pendingLiveRequests, setPendingLiveRequests] = useState([]);
  const [lastReaction, setLastReaction] = useState(null);

  const socketRef = useRef(null);
  const activeRoomIdRef = useRef(null);
  const lastRoomJoinEmitAtRef = useRef(0);
  const currentSeatIndexRef = useRef(null);
  const currentUserRef = useRef(null);
  const agoraEngineRef = useRef(null);
  const astitvaRoomSessionRef = useRef(null);
  const agoraInitSessionRef = useRef(null);
  const roomSessionRef = useRef(0);
  const agoraRetryTimerRef = useRef(null);
  const agoraTokenRetryInFlightRef = useRef(false);
  const agoraTokenRetrySessionRef = useRef(null);
  const agoraAuthRefreshTimerRef = useRef(null);
  const agoraAuthRefreshInFlightRef = useRef(false);
  const agoraAuthRefreshQueuedRef = useRef(false);
  const agoraAuthForceRejoinQueuedRef = useRef(false);
  const agoraAuthRefreshAttemptsRef = useRef(0);
  const agoraPublisherAuthorizedRef = useRef(false);
  const agoraCredentialsRef = useRef(null);
  const reconnectHandlerRef = useRef(null);
  const seenJoinEventsRef = useRef(new Set());
  const seenLeaveEventsRef = useRef(new Set());
  const recentJoinUsersRef = useRef(new Map());
  const recentEntryUsersRef = useRef(new Map());
  const roomMemberIdsRef = useRef(new Set());
  const hasRoomMemberSnapshotRef = useRef(false);

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;
  const desiredLocalAudioRef = useRef({ isOnSeat: false, isMuted: true });
  const roomModerationRef = useRef({ mutedUsers: [], isGlobalRoomManager: false, officialPowers: null });
  const roomOfficialPowersRef = useRef(null);
  roomOfficialPowersRef.current = roomOfficialPowers;
  const musicSwitchTimerRef = useRef(null);
  const musicSwitchRequestRef = useRef(0);
  const musicLoadTimeoutRef = useRef(null);
  const musicFailureHandlerRef = useRef(null);
  const musicSelectionRef = useRef(null);
  const musicVolumeRef = useRef(musicVolume);
  musicVolumeRef.current = musicVolume;
  const bassLevelRef = useRef(bassLevel);
  const musicEnhancedRef = useRef(false);
  const musicEnhanceRequestRef = useRef(0);
  const musicEnhanceHandlerRef = useRef(null);
  const musicPendingEnhancementRef = useRef(null);

  const currentSeatsRef = useRef(seats);
  currentSeatsRef.current = seats;
  const locallyMutedUsersRef = useRef(new Set());
  locallyMutedUsersRef.current = new Set((locallyMutedUsers || []).map(String));
  const hasSeatSnapshotRef = useRef(false);
  const ghostSpeakerFirstSeenRef = useRef(new Map());
  const suppressedRemoteUidsRef = useRef(new Set());

  const currentLocalUidRef = useRef(null);
  const lastVolumeReportTimeRef = useRef(0);
  const syncLocalMicStateRef = useRef(null);
  const isOwnerRef = useRef(isOwner);
  isOwnerRef.current = isOwner;
  const isGlobalRoomManagerRef = useRef(isGlobalRoomManager);
  isGlobalRoomManagerRef.current = isGlobalRoomManager;
  const leaveRoomRef = useRef(null);
  const inactivityTrackerRef = useRef({
    roomKey: null,
    unseatedSince: null,
    seatedSince: null,
    mutedSince: null,
    lastSpokeAt: null,
    lastSpeechPingAt: 0,
    prevSeated: false,
    prevMuted: true,
  });

  // Sync ref with current seat
  currentSeatIndexRef.current = currentSeatIndex;

  // Reset / transition inactivity timestamps on room, seat, and mute changes
  const activeRoomTrackerKey = activeRoom?.id || activeRoom?.roomId || activeRoom?._id || null;
  useEffect(() => {
    const now = Date.now();
    const tracker = inactivityTrackerRef.current;
    if (!activeRoomTrackerKey) {
      tracker.roomKey = null;
      tracker.unseatedSince = null;
      tracker.seatedSince = null;
      tracker.mutedSince = null;
      tracker.lastSpokeAt = null;
      tracker.lastSpeechPingAt = 0;
      tracker.prevSeated = false;
      tracker.prevMuted = true;
      return;
    }

    const isSeatedNow = currentSeatIndex !== null && currentSeatIndex !== undefined;
    const isMutedNow = Boolean(isMuted);

    if (tracker.roomKey !== activeRoomTrackerKey) {
      tracker.roomKey = activeRoomTrackerKey;
      tracker.prevSeated = isSeatedNow;
      tracker.prevMuted = isMutedNow;
      tracker.unseatedSince = isSeatedNow ? null : now;
      tracker.seatedSince = isSeatedNow ? now : null;
      tracker.mutedSince = isSeatedNow && isMutedNow ? now : null;
      tracker.lastSpokeAt = isSeatedNow ? now : null;
      tracker.lastSpeechPingAt = 0;
      return;
    }

    if (isSeatedNow && !tracker.prevSeated) {
      tracker.unseatedSince = null;
      tracker.seatedSince = now;
      tracker.lastSpokeAt = now;
      tracker.mutedSince = isMutedNow ? now : null;
    } else if (!isSeatedNow && tracker.prevSeated) {
      tracker.unseatedSince = now;
      tracker.seatedSince = null;
      tracker.mutedSince = null;
      tracker.lastSpokeAt = null;
    } else if (isSeatedNow) {
      if (isMutedNow && !tracker.prevMuted) {
        tracker.mutedSince = now;
      } else if (!isMutedNow && tracker.prevMuted) {
        tracker.mutedSince = null;
      } else if (isMutedNow && !tracker.mutedSince) {
        tracker.mutedSince = now;
      }
    }

    tracker.prevSeated = isSeatedNow;
    tracker.prevMuted = isMutedNow;
  }, [activeRoomTrackerKey, currentSeatIndex, isMuted]);

  // Enforce 10-minute room inactivity auto-leave (no seat / muted > 10m / silent > 10m)
  useEffect(() => {
    if (!activeRoomTrackerKey) return undefined;
    const interval = setInterval(() => {
      if (!activeRoomIdRef.current) return;
      const tracker = inactivityTrackerRef.current;
      if (tracker.roomKey !== activeRoomTrackerKey) return;
      const isSeatedNow = currentSeatIndexRef.current !== null && currentSeatIndexRef.current !== undefined;
      const result = evaluateRoomInactivity({
        now: Date.now(),
        isExempt: Boolean(isOwnerRef.current || isGlobalRoomManagerRef.current),
        isSeated: isSeatedNow,
        isMuted: Boolean(isMutedRef.current),
        unseatedSince: tracker.unseatedSince,
        seatedSince: tracker.seatedSince,
        mutedSince: tracker.mutedSince,
        lastSpokeAt: tracker.lastSpokeAt,
        supportsSpeechCheck: true,
      });

      if (result.shouldKick) {
        clearInterval(interval);
        const exitMsg = result.message || 'Room inactivity timeout reached.';
        leaveRoomRef.current?.(currentUserRef.current);
        AlertService.show('Removed from Room', exitMsg, 'info');
      }
    }, 10000);

    return () => clearInterval(interval);
  }, [activeRoomTrackerKey]);

  // AppState Listener (Background / Foreground transition safety)
  useEffect(() => {
    const handleAppStateChange = (nextAppState) => {
      console.log('📡 [VoiceRoomContext] AppState change:', nextAppState);
      if (nextAppState === 'active' && activeRoomIdRef.current) {
        // App returned to foreground - reconcile audio & socket
        const sock = socketRef.current || getSocket();
        if (sock) {
          if (!sock.connected) {
            console.log('📡 [VoiceRoomContext] Reconnecting socket on app foreground...');
            sock.connect();
          } else {
            // Re-sync room state silently without replaying entrance effects
            sock.emit('voice_room:join', {
              roomId: activeRoomIdRef.current,
              user: currentUserRef.current,
              isHost: isOwner,
              customSeats: seatCount,
              silent: true,
              resync: true,
              supportsSpeechActivity: true,
              stealth: Boolean(currentUserRef.current?.officialPowers?.ghostSettings?.stealthEnabled),
              hideEntryAndFrame: Boolean(currentUserRef.current?.officialPowers?.ghostSettings?.hideEntryAndFrame || currentUserRef.current?.officialPowers?.ghostSettings?.stealthEnabled),
            });
          }
        }

        // Reconcile Agora audio stream
        syncLocalMicStateRef.current?.(currentSeatIndexRef.current !== null, isMutedRef.current);
      }
    };

    const subscription = AppState.addEventListener('change', handleAppStateChange);
    return () => subscription.remove();
  }, [isOwner, seatCount]);

  const scheduleAgoraAuthorizationRefresh = (delayMs = 350, forceRejoin = false) => {
    if (!activeRoomIdRef.current || (!agoraEngineRef.current && !astitvaRoomSessionRef.current)) return;
    if (forceRejoin) {
      agoraAuthForceRejoinQueuedRef.current = true;
    }
    if (agoraAuthRefreshTimerRef.current) clearTimeout(agoraAuthRefreshTimerRef.current);
    agoraAuthRefreshTimerRef.current = setTimeout(() => {
      agoraAuthRefreshTimerRef.current = null;
      const credentials = agoraCredentialsRef.current;
      if (credentials?.roomId && credentials?.roomSessionId) {
        const shouldForceRejoin = agoraAuthForceRejoinQueuedRef.current;
        agoraAuthForceRejoinQueuedRef.current = false;
        refreshAgoraAuthorization(credentials.roomId, credentials.roomSessionId, shouldForceRejoin).catch(() => {});
      }
    }, delayMs);
  };

  const fetchRoomAgoraToken = async (roomId) => {
    const encodedId = encodeURIComponent(roomId);
    const attempts = [
      () => apiUtil.post(`/voice-club/rooms/${encodedId}/rtc-token`, {}),
      () => apiUtil.get(`/voiceclub/rooms/${encodedId}/agora-token`),
      () => apiUtil.get(`/voice-club/rooms/${encodedId}/agora-token`),
      () => apiUtil.get(`/rooms/${encodedId}/agora-token`),
    ];
    let lastErr = null;
    for (const run of attempts) {
      try {
        const res = await run();
        if (res.data?.success && res.data?.data) {
          return res.data.data;
        }
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Could not authorize room voice');
  };

  const teardownAgoraEngine = (engine) => {
    if (!engine) return;
    try { engine.stopAudioMixing(); } catch (_) {}
    try { engine.enableAudioVolumeIndication(0, 3, false); } catch (_) {}
    try { engine.muteRecordingSignal?.(true); } catch (_) {}
    try { engine.adjustRecordingSignalVolume(0); } catch (_) {}
    try { engine.muteLocalAudioStream(true); } catch (_) {}
    try { engine.muteAllRemoteAudioStreams(true); } catch (_) {}
    try {
      engine.updateChannelMediaOptions({
        clientRoleType: ClientRoleType.ClientRoleAudience,
        publishMicrophoneTrack: false,
        publishMediaPlayerAudioTrack: false,
        autoSubscribeAudio: false,
      });
    } catch (_) {}
    try { engine.setClientRole(ClientRoleType.ClientRoleAudience); } catch (_) {}
    try { engine.enableLocalAudio(false); } catch (_) {}
    try { engine.disableAudio(); } catch (_) {}
    try { engine.leaveChannel(); } catch (_) {}
    try { AgoraClientService.releaseEngine(engine); } catch (_) {}
  };

  const teardownAstitvaRoom = async () => {
    const sess = astitvaRoomSessionRef.current;
    astitvaRoomSessionRef.current = null;
    if (sess) {
      try {
        await sess.teardown();
      } catch (_) {}
    }
  };

  const syncLocalMicState = (isOnSeat, shouldMute) => {
    const engine = agoraEngineRef.current;
    const isMusicActive = musicIntentRef.current === 'playing';
    const plan = getAgoraAudioSyncPlan({
      isOnSeat,
      isMuted: shouldMute,
      isMusicActive,
      micVolume: micVolume || 100,
      musicVolume: musicVolumeRef.current,
    });
    desiredLocalAudioRef.current = { isOnSeat: plan.isOnSeat, isMuted: plan.isMuted };
    isMutedRef.current = plan.isMuted;
    const role = plan.isOnSeat
      ? ClientRoleType.ClientRoleBroadcaster
      : ClientRoleType.ClientRoleAudience;
    if (engine) {
      try {
        engine.setClientRole(role);
        engine.updateChannelMediaOptions({
          clientRoleType: role,
          publishMicrophoneTrack: plan.publishMicrophoneTrack,
          autoSubscribeAudio: true,
        });
        if (plan.canPublishMic) {
          engine.enableLocalAudio(true);
          try { engine.muteRecordingSignal?.(false); } catch (_) {}
          engine.adjustRecordingSignalVolume(plan.recordingSignalVolume);
          engine.muteLocalAudioStream(false);
        } else {
          try { engine.muteRecordingSignal?.(true); } catch (_) {}
          engine.adjustRecordingSignalVolume(0);
          engine.muteLocalAudioStream(plan.muteLocalAudioStream);
          if (!plan.canPublishMixing) {
            try { engine.enableLocalAudio(false); } catch (_) {}
          }
        }
        engine.adjustAudioMixingPublishVolume(plan.audioMixingPublishVolume);
        engine.adjustAudioMixingPlayoutVolume(plan.audioMixingPlayoutVolume);
        if (plan.canPublishMixing) {
          try { engine.resumeAudioMixing(); } catch (_) {}
        }
      } catch (agoraErr) {
        console.warn('Agora microphone sync notice:', agoraErr?.message || agoraErr);
      }
    }
    if (astitvaRoomSessionRef.current) {
      if (plan.canPublishMic && !agoraPublisherAuthorizedRef.current) {
        scheduleAgoraAuthorizationRefresh(80);
      }
      Promise.resolve(astitvaRoomSessionRef.current.setMuted(!plan.canPublishMic)).catch(() => {});
    }
  };
  syncLocalMicStateRef.current = syncLocalMicState;

  const refreshAgoraAuthorization = async (roomId, roomSessionId, forceRejoin = false) => {
    if (agoraAuthRefreshInFlightRef.current) {
      agoraAuthRefreshQueuedRef.current = true;
      if (forceRejoin) agoraAuthForceRejoinQueuedRef.current = true;
      return;
    }
    const engine = agoraEngineRef.current;
    const astitvaSession = astitvaRoomSessionRef.current;
    const credentials = agoraCredentialsRef.current;
    const isCurrentSession = () => (
      roomSessionRef.current === roomSessionId && activeRoomIdRef.current === roomId &&
      (agoraEngineRef.current === engine || astitvaRoomSessionRef.current === astitvaSession)
    );
    if ((!engine && !astitvaSession) || !credentials || !isCurrentSession()) return;

    // YARO_RTC (Astitva) participant role upgrade: subscriber -> publisher when user takes a seat
    if (!engine && astitvaSession && credentials.provider === 'astitva') {
      agoraAuthRefreshInFlightRef.current = true;
      try {
        const refreshed = await fetchRoomAgoraToken(roomId);
        if (!isCurrentSession()) return;
        const plan = resolveRoomRtcExecutionPlan(refreshed);
        const wasPublisher = agoraPublisherAuthorizedRef.current;
        agoraPublisherAuthorizedRef.current = Boolean(plan.isPublisher);
        if (plan.provider === 'astitva' && ((plan.isPublisher && !wasPublisher) || forceRejoin)) {
          const desired = desiredLocalAudioRef.current;
          await teardownAstitvaRoom();
          if (!isCurrentSession()) return;
          const astitvaCreds = plan.credentials;
          agoraCredentialsRef.current = {
            provider: 'astitva',
            appId: astitvaCreds.appId,
            channelName: astitvaCreds.channelName,
            uid: astitvaCreds.uid,
            token: astitvaCreds.token,
            roomId,
            roomSessionId,
          };
          const upgradedSession = await AstitvaRtcService.createAndJoinSession(astitvaCreds, {
            defaultAudioRoute: speakerphoneEnabledRef.current ? 'speaker' : 'earpiece',
            publishAudio: Boolean(desired.isOnSeat && !desired.isMuted),
            onConnectionStateChanged: ({ state, reason }) => {
              if (!isCurrentSession()) return;
              if (state === 'connected') {
                agoraAuthRefreshAttemptsRef.current = 0;
                setAgoraStatus('connected');
                setAgoraErrorMessage(null);
              } else if (state === 'reconnecting') {
                setAgoraStatus('connecting');
              } else if (state === 'disconnected') {
                if (agoraAuthRefreshAttemptsRef.current < 8) {
                  agoraAuthRefreshAttemptsRef.current += 1;
                  setAgoraStatus('connecting');
                  setAgoraErrorMessage(null);
                  const backoff = Math.min(8000, 1200 * agoraAuthRefreshAttemptsRef.current);
                  scheduleAgoraAuthorizationRefresh(backoff, true);
                } else {
                  setAgoraStatus('error');
                  setAgoraErrorMessage(reason || 'Voice connection lost');
                }
              }
            },
          });
          if (!isCurrentSession()) {
            await upgradedSession.teardown?.().catch(() => {});
            return;
          }
          astitvaRoomSessionRef.current = upgradedSession;
          setAgoraStatus('connected');
          setAgoraErrorMessage(null);
        }
      } catch (astitvaRefreshErr) {
        console.warn('YARO_RTC participant publisher upgrade notice:', astitvaRefreshErr?.message || astitvaRefreshErr);
      } finally {
        agoraAuthRefreshInFlightRef.current = false;
      }
      return;
    }

    agoraAuthRefreshInFlightRef.current = true;
    try {
      const refreshed = await fetchRoomAgoraToken(roomId);
      if (!refreshed?.token) throw new Error('The server did not provide a room voice token. Please leave and rejoin the room.');
      if (
        String(refreshed.appId || '') !== String(credentials.appId) ||
        String(refreshed.channelName || '') !== String(credentials.channelName) ||
        Number(refreshed.agoraUid) !== Number(credentials.uid)
      ) {
        throw new Error('Room voice settings changed. Leave and rejoin the room to reconnect safely.');
      }
      if (!isCurrentSession()) return;

      const desired = desiredLocalAudioRef.current;
      const canPublish = Boolean(desired.isOnSeat && !desired.isMuted);
      agoraPublisherAuthorizedRef.current = canPublish;
      credentials.token = refreshed.token;
      const renewResult = engine.renewToken(refreshed.token);
      if (renewResult !== 0 && forceRejoin) {
        try { engine.leaveChannel(); } catch (_) {}
        const canPublish = Boolean(desired.isOnSeat && !desired.isMuted);
        const role = desired.isOnSeat
          ? ClientRoleType.ClientRoleBroadcaster
          : ClientRoleType.ClientRoleAudience;
        const joinResult = engine.joinChannel(refreshed.token, credentials.channelName, credentials.uid, {
          clientRoleType: role,
          publishMicrophoneTrack: canPublish,
          autoSubscribeAudio: true,
        });
        if (joinResult !== 0) throw new Error(`Agora reconnect error (${joinResult})`);
        engine.muteLocalAudioStream(!canPublish);
        engine.enableLocalAudio(Boolean(canPublish));
      } else {
        syncLocalMicState(desired.isOnSeat, desired.isMuted);
      }

      if (Boolean(desired.isOnSeat && !desired.isMuted) === agoraPublisherAuthorizedRef.current) {
        agoraAuthRefreshAttemptsRef.current = 0;
      } else if (agoraAuthRefreshAttemptsRef.current < 2) {
        agoraAuthRefreshAttemptsRef.current += 1;
        scheduleAgoraAuthorizationRefresh(500);
      }
    } catch (error) {
      if (isCurrentSession()) {
        const message = error?.response?.data?.message || error?.message || 'Room voice authorization could not be refreshed.';
        console.warn('Agora room authorization refresh notice:', message);
        setAgoraErrorMessage(message);
        if (error?.response?.status === 401 || error?.response?.status === 403) setAgoraStatus('error');
      }
      throw error;
    } finally {
      agoraAuthRefreshInFlightRef.current = false;
      if (agoraAuthRefreshQueuedRef.current) {
        agoraAuthRefreshQueuedRef.current = false;
        scheduleAgoraAuthorizationRefresh(150);
      }
    }
  };

  const initAgoraVoice = async (roomId, roomSessionId) => {
    if (agoraInitSessionRef.current === roomSessionId) return;
    const isCurrentSession = () => (
      roomSessionRef.current === roomSessionId && activeRoomIdRef.current === roomId
    );
    agoraInitSessionRef.current = roomSessionId;
    setAgoraStatus('connecting');
    setAgoraErrorMessage(null);
    const joinT0 = Date.now();
    console.log(`[RTC-TIMING] init_start room=${roomId} t=${joinT0}`);
    try {
      // Parallelize microphone permission check and RTC token fetch to eliminate sequential waterfall
      let creds = null;
      const [, tokenResult] = await Promise.all([
        requestMicrophonePermission().catch(() => false),
        fetchRoomAgoraToken(roomId).catch((err) => {
          console.warn('Room RTC token fetch notice:', err?.message);
          throw new Error(err?.response?.data?.message || 'Could not authorize room voice. Check your connection and rejoin the room.');
        }),
      ]);
      creds = tokenResult;
      if (!isCurrentSession()) return;
      console.log(`[RTC-TIMING] perm_and_token_done room=${roomId} elapsed_ms=${Date.now() - joinT0}`);

      const plan = resolveRoomRtcExecutionPlan(creds);
      if (plan.provider !== 'astitva') {
        throw new Error('Voice rooms require Astitva RTC credentials; Agora fallback is disabled.');
      }
      const isPublisherAuthorized = plan.isPublisher;
      agoraPublisherAuthorizedRef.current = isPublisherAuthorized;

      if (plan.provider === 'astitva') {
        if (agoraEngineRef.current) {
          const oldAgora = agoraEngineRef.current;
          agoraEngineRef.current = null;
          teardownAgoraEngine(oldAgora);
        }
        await teardownAstitvaRoom();
        if (!isCurrentSession()) return;

        const astitvaCreds = plan.credentials;
        agoraCredentialsRef.current = {
          provider: 'astitva',
          appId: astitvaCreds.appId,
          channelName: astitvaCreds.channelName,
          uid: astitvaCreds.uid,
          token: astitvaCreds.token,
          roomId,
          roomSessionId,
        };
        currentLocalUidRef.current = astitvaCreds.uid;

        const session = await AstitvaRtcService.createAndJoinSession(astitvaCreds, {
          defaultAudioRoute: speakerphoneEnabledRef.current ? 'speaker' : 'earpiece',
          publishAudio: desiredLocalAudioRef.current.isOnSeat && !desiredLocalAudioRef.current.isMuted,
          onConnectionStateChanged: ({ state, reason }) => {
            if (!isCurrentSession()) return;
            if (state === 'connected') {
              agoraAuthRefreshAttemptsRef.current = 0;
              setAgoraStatus('connected');
              setAgoraErrorMessage(null);
            } else if (state === 'reconnecting') {
              setAgoraStatus('connecting');
            } else if (state === 'disconnected') {
              if (agoraAuthRefreshAttemptsRef.current < 8) {
                agoraAuthRefreshAttemptsRef.current += 1;
                setAgoraStatus('connecting');
                setAgoraErrorMessage(null);
                const backoff = Math.min(8000, 1200 * agoraAuthRefreshAttemptsRef.current);
                scheduleAgoraAuthorizationRefresh(backoff, true);
              } else {
                setAgoraStatus('error');
                setAgoraErrorMessage(reason || 'Voice connection lost');
              }
            }
          },
          onError: ({ message }) => {
            if (isCurrentSession()) {
              console.warn('[VoiceRoom] Astitva RTC error:', message);
            }
          },
        });
        if (!isCurrentSession()) {
          await session.teardown();
          return;
        }
        astitvaRoomSessionRef.current = session;
        setAgoraStatus('connected');
        setAgoraErrorMessage(null);
        const desiredNow = desiredLocalAudioRef.current;
        syncLocalMicState(desiredNow.isOnSeat, desiredNow.isMuted);
        return;
      }

      await teardownAstitvaRoom();
      if (!isCurrentSession()) return;

      const { appId, channelName, uid, token } = plan.credentials;
      agoraCredentialsRef.current = { appId, channelName, uid, token, roomId, roomSessionId };
      currentLocalUidRef.current = uid;

      const { engine } = AgoraClientService.prepareEngineForAppId(appId, createAgoraRtcEngine);
      agoraEngineRef.current = engine;
      engine.initialize({ appId });
      const initPlan = getAgoraAudioSyncPlan({
        isOnSeat: desiredLocalAudioRef.current.isOnSeat,
        isMuted: desiredLocalAudioRef.current.isMuted,
        isMusicActive: musicIntentRef.current === 'playing',
        micVolume: micVolume || 100,
        musicVolume: musicVolumeRef.current,
      });
      engine.enableAudio();
      engine.enableLocalAudio(initPlan.enableLocalAudio);
      try { engine.muteRecordingSignal?.(initPlan.muteRecordingSignal); } catch (_) {}
      engine.setChannelProfile(ChannelProfileType.ChannelProfileLiveBroadcasting);
      engine.setAudioProfile(
        AudioProfileType.AudioProfileSpeechStandard,
        AudioScenarioType?.AudioScenarioGameStreaming ?? AudioScenarioType?.AudioScenarioDefault ?? 3
      );
      // Enable Acoustic Echo Cancellation (AEC) & AI Noise Suppression so speaker media (YouTube / room music)
      // is not picked up by the microphone and echoed back as double voice.
      try {
        engine.setParameters?.('{"che.audio.enable.aec":true}');
        engine.setParameters?.('{"che.audio.enable.ns":true}');
        engine.setParameters?.('{"che.audio.enable.agc":true}');
        engine.setAINSMode?.(true, 0);
      } catch (_) {}
      engine.setDefaultAudioRouteToSpeakerphone(speakerphoneEnabledRef.current);
      engine.setEnableSpeakerphone(speakerphoneEnabledRef.current);
      engine.muteAllRemoteAudioStreams(!speakerphoneEnabledRef.current);
      engine.adjustPlaybackSignalVolume(speakerphoneEnabledRef.current ? 150 : 0);
      engine.adjustRecordingSignalVolume(initPlan.recordingSignalVolume);
      engine.muteLocalAudioStream(initPlan.muteLocalAudioStream);
      engine.enableAudioVolumeIndication(200, 3, true);

      try {
        InCallManager.start({ media: 'audio', auto: false });
        InCallManager.setForceSpeakerphoneOn(true);
        InCallManager.setSpeakerphoneOn(true);
      } catch (_) {}

      engine.registerEventHandler({
        onJoinChannelSuccess: (conn) => {
          if (!isCurrentSession() || agoraEngineRef.current !== engine) {
            teardownAgoraEngine(engine);
            try { InCallManager.stop(); } catch (_) {}
            return;
          }
          console.warn('🎙️ [VoiceRoom] Agora Voice joined successfully! Channel:', conn?.channelId, 'UID:', conn?.localUid);
          setAgoraStatus('connected');
          setAgoraErrorMessage(null);
          try {
            const spkOn = speakerphoneEnabledRef.current;
            engine.setDefaultAudioRouteToSpeakerphone(spkOn);
            engine.setEnableSpeakerphone(spkOn);
            engine.muteAllRemoteAudioStreams(!spkOn);
            engine.adjustPlaybackSignalVolume(spkOn ? 150 : 0);
          } catch (_) {}
          try {
            InCallManager.setForceSpeakerphoneOn(true);
            InCallManager.setSpeakerphoneOn(true);
          } catch (_) {}
          const desired = desiredLocalAudioRef.current;
          syncLocalMicState(desired.isOnSeat, desired.isMuted);
          try {
            engine.enableAudioVolumeIndication(200, 3, true);
          } catch (_) {}
        },
        onAudioVolumeIndication: (conn, speakers, totalVolume) => {
          if (!isCurrentSession() || agoraEngineRef.current !== engine) return;
          const now = Date.now();
          if (now - lastVolumeReportTimeRef.current < 180) return;
          lastVolumeReportTimeRef.current = now;

          const activeIndices = new Set();
          const currentSeat = currentSeatIndexRef.current;
          const currentMuted = isMutedRef.current;

          if (Array.isArray(speakers)) {
            speakers.forEach((spk) => {
              const vol = spk?.volume || 0;
              const spkUid = spk?.uid;
              if (vol > 12) {
                if ((spkUid === 0 || spkUid === currentLocalUidRef.current) && currentSeat !== null && !currentMuted) {
                  activeIndices.add(currentSeat);
                  inactivityTrackerRef.current.lastSpokeAt = now;
                  inactivityTrackerRef.current.mutedSince = null;
                  inactivityTrackerRef.current.unseatedSince = null;
                  if (now - inactivityTrackerRef.current.lastSpeechPingAt >= 15000) {
                    inactivityTrackerRef.current.lastSpeechPingAt = now;
                    const sock = socketRef.current || getSocket();
                    const activeRid = activeRoomIdRef.current;
                    if (sock?.connected && activeRid) {
                      sock.emit('voice_room:speaking_activity', { roomId: activeRid });
                    }
                  }
                } else if (spkUid > 0) {
                  const matchedSeat = currentSeatsRef.current.find((s) => {
                    if (!s.user) return false;
                    return getSeatAgoraUids(s.user).includes(spkUid);
                  });
                  if (matchedSeat) {
                    ghostSpeakerFirstSeenRef.current.delete(spkUid);
                    if (suppressedRemoteUidsRef.current.has(spkUid)) {
                      const seatUidStr = String(matchedSeat.user?.userId || matchedSeat.user?._id || matchedSeat.user?.id || '');
                      if (speakerphoneEnabledRef.current && !locallyMutedUsersRef.current.has(seatUidStr)) {
                        try { engine.muteRemoteAudioStream(spkUid, false); } catch (_) {}
                      }
                      suppressedRemoteUidsRef.current.delete(spkUid);
                    }
                    if (!matchedSeat.isMuted) {
                      activeIndices.add(matchedSeat.seatIndex);
                    }
                  } else if (hasSeatSnapshotRef.current) {
                    // Suppress ghost audio from remote speakers who are not on any seat after a brief sync window.
                    const firstSeen = ghostSpeakerFirstSeenRef.current.get(spkUid) || now;
                    ghostSpeakerFirstSeenRef.current.set(spkUid, firstSeen);
                    if (now - firstSeen >= 2000 && !suppressedRemoteUidsRef.current.has(spkUid)) {
                      suppressedRemoteUidsRef.current.add(spkUid);
                      try { engine.muteRemoteAudioStream(spkUid, true); } catch (_) {}
                    }
                  }
                }
              }
            });
          }

          setSpeakingSeatIndices((prev) => {
            if (prev.size === activeIndices.size && [...prev].every((x) => activeIndices.has(x))) {
              return prev;
            }
            return activeIndices;
          });
        },
        onUserJoined: (conn, remoteUid) => {
          console.warn('🎙️ [VoiceRoom] Remote speaker joined voice channel:', remoteUid);
        },
        onUserOffline: (conn, remoteUid, reason) => {
          console.warn('🎙️ [VoiceRoom] Remote speaker offline from channel:', remoteUid, reason);
        },
        onUserMuteAudio: (conn, remoteUid, muted) => {
          console.warn('🎙️ [VoiceRoom] Remote user audio mute state:', remoteUid, muted);
        },
        onAudioMixingFinished: () => {
          if (!isCurrentSession() || agoraEngineRef.current !== engine || musicIntentRef.current === 'stopped') return;
          if (isSwitchingTrackRef.current) return;
          const advance = musicIntentRef.current === 'playing';
          setIsMusicPlaying(false);
          setIsMusicLoading(false);
          if (advance && onSongEndedCallbackRef.current) {
            onSongEndedCallbackRef.current();
          } else {
            setCurrentTrack(null);
            musicIntentRef.current = 'stopped';
          }
        },
        onAudioMixingStateChanged: (state, reason) => {
          if (!isCurrentSession() || agoraEngineRef.current !== engine || musicIntentRef.current === 'stopped') return;
          // Events from the old track must not change the pending selection.
          if (musicSwitchTimerRef.current) return;
          if (state === AudioMixingStateType.AudioMixingStateStopped && (reason === AudioMixingReasonType.AudioMixingReasonAllLoopsCompleted || reason === 723 || reason === 0 || !reason)) {
            if (isSwitchingTrackRef.current) return;
            const advance = musicIntentRef.current === 'playing' && !isSwitchingTrackRef.current;
            setIsMusicPlaying(false);
            setIsMusicLoading(false);
            if (advance && onSongEndedCallbackRef.current) {
              onSongEndedCallbackRef.current();
            } else {
              setCurrentTrack(null);
              musicIntentRef.current = 'stopped';
            }
          } else if (state === AudioMixingStateType.AudioMixingStatePlaying) {
            clearTimeout(musicLoadTimeoutRef.current);
            musicFailureHandlerRef.current = null;
            if (musicIntentRef.current === 'paused') {
              isSwitchingTrackRef.current = false;
              setIsMusicLoading(false);
              setIsMusicPlaying(false);
              try {
                if (engine.pauseAudioMixing() < 0) stopMusicMixing();
              } catch (_) { stopMusicMixing(); }
              const pending = musicPendingEnhancementRef.current;
              musicPendingEnhancementRef.current = null;
              pending?.();
              return;
            }
            setIsMusicPlaying(true);
            setIsMusicLoading(false);
            isSwitchingTrackRef.current = false;
            const pending = musicPendingEnhancementRef.current;
            musicPendingEnhancementRef.current = null;
            pending?.();
          } else if (state === AudioMixingStateType.AudioMixingStatePaused) {
            if (musicIntentRef.current !== 'paused') return;
            clearTimeout(musicLoadTimeoutRef.current);
            isSwitchingTrackRef.current = false;
            setIsMusicPlaying(false);
            setIsMusicLoading(false);
          } else if (state === AudioMixingStateType.AudioMixingStateFailed) {
            clearTimeout(musicLoadTimeoutRef.current);
            if (musicFailureHandlerRef.current) {
              musicFailureHandlerRef.current();
              return;
            }
            musicIntentRef.current = 'stopped';
            isSwitchingTrackRef.current = false;
            setIsMusicPlaying(false);
            setIsMusicLoading(false);
            setCurrentTrack(null);
          }
        },
        onError: (err, msg) => {
          if (!isCurrentSession() || agoraEngineRef.current !== engine) return;
          console.error('🎙️ [VoiceRoom] Agora engine event:', err, msg);
          setAgoraErrorMessage(`Agora Code ${err}: ${msg || 'Error'}`);
          if (err === 109 || err === 110) {
            if (agoraTokenRetryInFlightRef.current) return;
            if (agoraTokenRetrySessionRef.current === roomSessionId) {
              setAgoraStatus('error');
              setAgoraErrorMessage(`Agora rejected the refreshed room token (code ${err}). Leave and rejoin the room or contact support.`);
              return;
            }
            agoraTokenRetrySessionRef.current = roomSessionId;
            agoraTokenRetryInFlightRef.current = true;
            setAgoraStatus('connecting');
            setAgoraErrorMessage('Refreshing room voice authorization…');
            refreshAgoraAuthorization(roomId, roomSessionId, true)
              .catch((retryError) => {
                if (!isCurrentSession() || agoraEngineRef.current !== engine) return;
                const message = retryError?.response?.data?.message || retryError?.message || 'Room voice authorization failed. Please leave and rejoin the room.';
                setAgoraStatus('error');
                setAgoraErrorMessage(message);
                AlertService.show('Room voice disconnected', message, 'warning');
              })
              .finally(() => { agoraTokenRetryInFlightRef.current = false; });
          }
        },
      });

      if (!isCurrentSession()) {
        if (agoraEngineRef.current === engine) agoraEngineRef.current = null;
        teardownAgoraEngine(engine);
        try { InCallManager.stop(); } catch (_) {}
        return;
      }
      const desired = desiredLocalAudioRef.current;
      const canPublish = Boolean(desired.isOnSeat && !desired.isMuted);
      const initialRole = desired.isOnSeat
        ? ClientRoleType.ClientRoleBroadcaster
        : ClientRoleType.ClientRoleAudience;
      const joinRes = engine.joinChannel(token, channelName, uid, {
        clientRoleType: initialRole,
        publishMicrophoneTrack: canPublish,
        autoSubscribeAudio: true,
      });
      console.warn('🎙️ [VoiceRoom] joinChannel res code:', joinRes);
      if (joinRes !== 0) throw new Error(`Agora could not join the room voice channel (code ${joinRes}).`);
      if (!isCurrentSession() || agoraEngineRef.current !== engine) {
        if (agoraEngineRef.current === engine) agoraEngineRef.current = null;
        teardownAgoraEngine(engine);
        try { InCallManager.stop(); } catch (_) {}
        return;
      }

      const desiredNow = desiredLocalAudioRef.current;
      syncLocalMicState(desiredNow.isOnSeat, desiredNow.isMuted);
      engine.muteAllRemoteAudioStreams(!speakerphoneEnabledRef.current);
      if (!speakerphoneEnabledRef.current) {
        try { engine.adjustPlaybackSignalVolume(0); } catch (_) {}
      }
    } catch (err) {
      console.warn('⚠️ Agora voice init warning:', err?.message);
      if (isCurrentSession()) {
        setAgoraStatus('error');
        setAgoraErrorMessage(err?.message || 'Init error');
      }
    } finally {
      if (agoraInitSessionRef.current === roomSessionId) {
        agoraInitSessionRef.current = null;
      }
    }
  };

  // Music Mixing Controls — restricted strictly to Room Owner / Room Admin / Global Room Manager
  const canControlRoomMusic = () => {
    if (!activeRoomIdRef.current) return false;
    const actorIds = [currentUserRef.current?.userId, currentUserRef.current?._id, currentUserRef.current?.id]
      .filter(Boolean)
      .map(String);
    const scoped = roomOfficialPowersRef.current || roomModerationRef.current?.officialPowers || currentUserRef.current?.officialPowers || {};
    const isAdmin = admins.some((id) => actorIds.includes(String(id)));
    return Boolean(isOwner || isAdmin || isGlobalRoomManager || scoped?.isFullPower || scoped?.isGlobalRoomManager);
  };

  const startMusicMixing = (audioUri, trackName, fallbackUri = null, startPosition = 0, intent = 'playing') => {
    if (!canControlRoomMusic()) {
      AlertService.show('Admin Only', 'Only the room owner or room admin can play or control music.', 'warning');
      return;
    }
    if (!audioUri) {
      AlertService.show('Music unavailable', 'Please select a valid audio file.', 'warning');
      return;
    }
    // YARO_RTC: play audio via Android ExoPlayer (react-native-video) when Agora engine is inactive
    if (!agoraEngineRef.current) {
      const tryUri = String(audioUri).trim();
      clearTimeout(musicSwitchTimerRef.current);
      clearTimeout(musicLoadTimeoutRef.current);
      musicIntentRef.current = intent;
      musicSelectionRef.current = { audioUri: tryUri, trackName, fallbackUri, startPosition };
      setCurrentTrack(trackName || 'Audio Track');
      setMusicEnhancementStatus(null);
      setIsMusicLoading(true);
      setIsMusicPlaying(intent !== 'paused');
      setYaroMusicFallbackUri(fallbackUri ? String(fallbackUri).trim() : null);
      setYaroMusicUri(tryUri);
      return;
    }
    const engine = agoraEngineRef.current;
    clearTimeout(musicSwitchTimerRef.current);
    clearTimeout(musicLoadTimeoutRef.current);
    NativeModules.MusicAudioProcessor?.cancel?.();
    const requestId = ++musicSwitchRequestRef.current;
    musicEnhanceRequestRef.current += 1;
    musicEnhancedRef.current = false;
    musicPendingEnhancementRef.current = null;
    musicSelectionRef.current = { audioUri, trackName, fallbackUri, startPosition };
    musicFailureHandlerRef.current = null;
    musicIntentRef.current = intent;
    isSwitchingTrackRef.current = true;
    setIsMusicLoading(true);
    setIsMusicPlaying(false);
    setCurrentTrack(trackName || 'Audio Track');
    setMusicEnhancementStatus('preparing');
    try { engine.stopAudioMixing(); } catch (_) {}

    let playbackUri = audioUri;
    let started = false;
    let retried = false;
    let lastPosition = startPosition;
    const isActive = () => requestId === musicSwitchRequestRef.current && agoraEngineRef.current === engine && musicIntentRef.current !== 'stopped';
    const schedule = (callback) => {
      clearTimeout(musicSwitchTimerRef.current);
      musicSwitchTimerRef.current = setTimeout(() => {
        musicSwitchTimerRef.current = null;
        if (isActive()) callback();
      }, 600);
    };
    const recover = () => {
      if (!isActive()) return;
      clearTimeout(musicLoadTimeoutRef.current);
      musicFailureHandlerRef.current = null;
      if (!retried && canControlRoomMusic()) {
        retried = true;
        musicEnhancedRef.current = false;
        musicPendingEnhancementRef.current = null;
        setMusicEnhancementStatus('unavailable');
        schedule(() => startTrack(fallbackUri || audioUri, lastPosition));
        try { engine.stopAudioMixing(); } catch (_) {}
      } else {
        stopMusicMixing();
        AlertService.show('Unable to play this song', 'Please select another song or check access to the audio file.', 'warning');
      }
    };
    const startTrack = (uri, position = startPosition) => {
      started = true;
      lastPosition = position;
      musicFailureHandlerRef.current = recover;
      musicLoadTimeoutRef.current = setTimeout(recover, 8000);
      try {
        const result = engine.startAudioMixing(uri, false, 1, Math.max(0, Math.round(position)));
        if (typeof result === 'number' && result < 0) throw new Error('Audio mixing could not start (' + result + ')');
        const selected = Math.max(0, Math.min(500, Number(musicVolumeRef.current) || 0));
        const safeVol = Math.max(0, Math.min(100, Math.round(selected > 100 ? 100 : selected)));
        const isSeated = Boolean(desiredLocalAudioRef.current.isOnSeat);
        const isMicMuted = Boolean(isMutedRef.current || !isSeated);
        if (isSeated) {
          // Keep music publishing alive even when the host's microphone is muted,
          // so room listeners hear the song cleanly without microphone voice.
          engine.updateChannelMediaOptions({
            clientRoleType: ClientRoleType.ClientRoleBroadcaster,
            publishMicrophoneTrack: true,
            autoSubscribeAudio: true,
          });
          if (isMicMuted) {
            try { engine.muteRecordingSignal?.(true); } catch (_) {}
            engine.adjustRecordingSignalVolume(0);
          } else {
            engine.enableLocalAudio(true);
            try { engine.muteRecordingSignal?.(false); } catch (_) {}
            engine.adjustRecordingSignalVolume(micVolume || 100);
          }
          engine.muteLocalAudioStream(false);
        }
        engine.adjustAudioMixingPublishVolume(isSeated ? safeVol : 0);
        engine.adjustAudioMixingPlayoutVolume(safeVol);
      } catch (error) {
        console.warn('Audio mixing start error:', error?.message);
        recover();
      }
    };
    const applyEnhanced = (uri, enhancementId) => {
      if (!isActive() || enhancementId !== musicEnhanceRequestRef.current) return;
      if (isSwitchingTrackRef.current) {
        musicPendingEnhancementRef.current = () => applyEnhanced(uri, enhancementId);
        return;
      }
      let position = lastPosition;
      try { position = Math.max(0, engine.getAudioMixingCurrentPosition()); } catch (_) {}
      musicEnhancedRef.current = true;
      setMusicEnhancementStatus('ready');
      isSwitchingTrackRef.current = true;
      setIsMusicLoading(true);
      clearTimeout(musicLoadTimeoutRef.current);
      schedule(() => startTrack(uri, position));
      try { engine.stopAudioMixing(); } catch (_) {}
    };
    const prepareEnhancement = async () => {
      const enhancementId = ++musicEnhanceRequestRef.current;
      musicPendingEnhancementRef.current = null;
      setMusicEnhancementStatus('preparing');
      try {
        if (!NativeModules.MusicAudioProcessor?.prepare) throw new Error('Music enhancement requires the latest Android app.');
        let uri;
        try { uri = await NativeModules.MusicAudioProcessor.prepare(audioUri, bassLevelRef.current); }
        catch (error) {
          if (!isActive() || enhancementId !== musicEnhanceRequestRef.current) return;
          if (!fallbackUri || fallbackUri === audioUri) throw error;
          uri = await NativeModules.MusicAudioProcessor.prepare(fallbackUri, bassLevelRef.current);
        }
        if (!isActive() || enhancementId !== musicEnhanceRequestRef.current) return;
        if (!started) {
          playbackUri = uri;
          musicEnhancedRef.current = true;
          setMusicEnhancementStatus('ready');
        } else applyEnhanced(uri, enhancementId);
      } catch (error) {
        if (!isActive() || enhancementId !== musicEnhanceRequestRef.current) return;
        setMusicEnhancementStatus('unavailable');
        console.warn('Background music enhancement:', error?.message);
      }
    };
    musicEnhanceHandlerRef.current = prepareEnhancement;
    // Original audio starts without waiting for decoding or bass processing.
    schedule(() => {
      if (!canControlRoomMusic()) { stopMusicMixing(); return; }
      startTrack(playbackUri);
    });
    prepareEnhancement();
  };
  const pauseMusicMixing = () => {
    if (!canControlRoomMusic()) return;
    musicIntentRef.current = "paused";
    setIsMusicPlaying(false);
    if (isSwitchingTrackRef.current) return;
    if (agoraEngineRef.current) {
      try {
        agoraEngineRef.current.pauseAudioMixing();
      } catch (err) {
        console.warn('pauseAudioMixing notice:', err?.message || err);
      }
    }
  };

  const resumeMusicMixing = () => {
    if (!canControlRoomMusic()) return;
    musicIntentRef.current = "playing";
    if (isSwitchingTrackRef.current) return;
    if (agoraEngineRef.current) {
      try {
        const selected = Math.max(0, Math.min(500, Number(musicVolumeRef.current) || 0));
        const safeVol = Math.max(0, Math.min(100, Math.round(selected > 100 ? 100 : selected)));
        const isSeated = Boolean(desiredLocalAudioRef.current.isOnSeat);
        const isMicMuted = Boolean(isMutedRef.current || !isSeated);
        if (isSeated) {
          agoraEngineRef.current.updateChannelMediaOptions({
            clientRoleType: ClientRoleType.ClientRoleBroadcaster,
            publishMicrophoneTrack: true,
            autoSubscribeAudio: true,
          });
          if (isMicMuted) {
            try { agoraEngineRef.current.muteRecordingSignal?.(true); } catch (_) {}
            agoraEngineRef.current.adjustRecordingSignalVolume(0);
          } else {
            agoraEngineRef.current.enableLocalAudio(true);
            try { agoraEngineRef.current.muteRecordingSignal?.(false); } catch (_) {}
            agoraEngineRef.current.adjustRecordingSignalVolume(micVolume || 100);
          }
          agoraEngineRef.current.muteLocalAudioStream(false);
        }
        agoraEngineRef.current.adjustAudioMixingPublishVolume(isSeated ? safeVol : 0);
        agoraEngineRef.current.adjustAudioMixingPlayoutVolume(safeVol);
        const result = agoraEngineRef.current.resumeAudioMixing();
        if (result < 0) throw new Error('Resume failed');
        setIsMusicPlaying(true);
      } catch (err) {
        const selection = musicSelectionRef.current;
        if (selection) startMusicMixing(selection.audioUri, selection.trackName, selection.fallbackUri);
        else stopMusicMixing();
      }
    } else if (yaroMusicUri) {
      setIsMusicPlaying(true);
    } else {
      stopMusicMixing();
    }
  };

  const stopMusicMixing = () => {
    NativeModules.MusicAudioProcessor?.cancel?.();
    musicEnhanceRequestRef.current += 1;
    musicEnhanceHandlerRef.current = null;
    musicPendingEnhancementRef.current = null;
    musicEnhancedRef.current = false;
    setMusicEnhancementStatus(null);
    musicSelectionRef.current = null;
    clearTimeout(musicLoadTimeoutRef.current);
    musicFailureHandlerRef.current = null;
    musicIntentRef.current = "stopped";
    setIsMusicLoading(false);
    setIsMusicPlaying(false);
    setCurrentTrack(null);
    musicSwitchRequestRef.current += 1;
    isSwitchingTrackRef.current = false;
    if (musicSwitchTimerRef.current) {
      clearTimeout(musicSwitchTimerRef.current);
      musicSwitchTimerRef.current = null;
    }
    setYaroMusicUri(null);
    setYaroMusicFallbackUri(null);
    if (agoraEngineRef.current) {
      try {
        agoraEngineRef.current.stopAudioMixing();
        syncLocalMicState(desiredLocalAudioRef.current.isOnSeat, isMutedRef.current);
        setIsMusicPlaying(false);
        setCurrentTrack(null);
      } catch (err) {}
    }
  };

  const setMusicVolume = (vol) => {
    if (!canControlRoomMusic()) return;
    const safeVol = Math.max(0, Math.min(500, Math.round(vol)));
    musicVolumeRef.current = safeVol;
    setMusicVolumeState(safeVol);
    if (agoraEngineRef.current) {
      if (volumeThrottleTimerRef.current) clearTimeout(volumeThrottleTimerRef.current);
      volumeThrottleTimerRef.current = setTimeout(() => {
        try {
          const volume = Math.max(0, Math.min(100, Math.round(safeVol > 100 ? 100 : safeVol)));
          agoraEngineRef.current?.adjustAudioMixingPublishVolume(volume);
          agoraEngineRef.current?.adjustAudioMixingPlayoutVolume(volume);
        } catch (err) {}
      }, 50);
    }
  };

  const setBassLevel = (level) => {
    const clamped = Math.max(-15, Math.min(15, Math.round(level)));
    if (clamped === bassLevelRef.current) return;
    bassLevelRef.current = clamped;
    setBassLevelState(clamped);
    const selection = musicSelectionRef.current;
    if (selection && musicIntentRef.current !== 'stopped') {
      return musicEnhanceHandlerRef.current?.();
    }
  };

  const getMusicProgress = React.useCallback(() => {
    const engine = agoraEngineRef.current;
    if (!engine || musicIntentRef.current === 'stopped' || isSwitchingTrackRef.current) return { position: 0, duration: 0 };
    try {
      return { position: Math.max(0, engine.getAudioMixingCurrentPosition()), duration: Math.max(0, engine.getAudioMixingDuration()) };
    } catch (_) { return { position: 0, duration: 0 }; }
  }, []);

  const registerOnSongEnded = (callback) => {
    onSongEndedCallbackRef.current = callback;
  };

  const seekMusicMixing = (position) => {
    const engine = agoraEngineRef.current;
    if (!canControlRoomMusic() || !engine || isSwitchingTrackRef.current || musicIntentRef.current === 'stopped') return false;
    try {
      const duration = engine.getAudioMixingDuration();
      if (duration <= 0 || !Number.isFinite(position)) return false;
      const target = Math.max(0, Math.min(duration - 1, Math.round(position)));
      return engine.setAudioMixingPosition(target) === 0;
    } catch (_) { return false; }
  };

  const setMicVolume = (vol) => {
    const clamped = Math.max(0, Math.min(200, Math.round(vol)));
    setMicVolumeState(clamped);
    if (agoraEngineRef.current && !isMutedRef.current && desiredLocalAudioRef.current.isOnSeat) {
      try {
        agoraEngineRef.current.adjustRecordingSignalVolume(clamped);
      } catch (err) {}
    }
  };

  const setSpeakerphoneEnabled = (enabled) => {
    const next = Boolean(enabled);
    speakerphoneEnabledRef.current = next;
    setSpeakerphoneEnabledState(next);
    if (astitvaRoomSessionRef.current) {
      Promise.resolve(astitvaRoomSessionRef.current.setSpeaker(next)).catch(() => {});
    }
    try {
      agoraEngineRef.current?.setDefaultAudioRouteToSpeakerphone(next);
      agoraEngineRef.current?.setEnableSpeakerphone(next);
      // When muted (false), completely silence all audio streams so NO voice comes through
      agoraEngineRef.current?.adjustPlaybackSignalVolume(next ? 150 : 0);
      agoraEngineRef.current?.muteAllRemoteAudioStreams(!next);
      const selectedVol = Math.max(0, Math.min(500, Number(musicVolumeRef.current) || 0));
      const safeMusicVol = Math.max(0, Math.min(100, Math.round(selectedVol > 100 ? 100 : selectedVol)));
      agoraEngineRef.current?.adjustAudioMixingPlayoutVolume(next ? safeMusicVol : 0);
      try {
        InCallManager.setForceSpeakerphoneOn(next);
        InCallManager.setSpeakerphoneOn(next);
      } catch (_) {}
    } catch (err) {
      console.warn('Speaker route update notice:', err?.message || err);
    }
  };

  const getSeatConfig = getRoomSeatConfig;

  // The server changes the layout atomically; never truncate occupied seats locally.
  const setRoomSeatCount = (newCount) => {
    const sock = socketRef.current || getSocket();
    const roomId = activeRoomIdRef.current;
    if (!sock?.connected || !roomId) return Promise.reject(new Error('Connect to the room first'));
    return new Promise((resolve, reject) => {
      sock.timeout(15000).emit('voice_room:update_seat_count', { roomId, seatCount: Number(newCount) }, (error, response) => {
        if (error || !response?.success) { reject(new Error(response?.message || 'Could not confirm seat layout. Please try again.')); return; }
        resolve(response);
      });
    });
  };

  const detachSocketListeners = (sock) => {
    if (!sock) return;
    sock.off('voice_room:state');
    sock.off('voice_room:seat_updated');
    sock.off('voice_room:seat_muted');
    sock.off('voice_room:seat_locked');
    sock.off('voice_room:user_joined');
    sock.off('voice_room:user_left');
    sock.off('voice_room:chat_message');
    sock.off('voice_room:chat_cleared');
    sock.off('voice_room:reaction_received');
    sock.off('voice_room:reaction');
    sock.off('voice_room:seat_invitation');
    sock.off('voice_room:error');
    sock.off('voice_room:theme_updated');
    sock.off('voice_room:seat_skin_updated');
    sock.off('voice_room:seat_charm_updated');
    sock.off('voice_room:seats_updated');
    sock.off('voice_room:moved_to_audience');
    sock.off('voice_room:user_kicked');
    sock.off('voice_room:force_leave');
    sock.off('voice_room:all_seats_locked');
    sock.off('voice_room:details_updated');
    sock.off('voice_room:live_seat_request');
    sock.off('voice_room:live_request_submitted');
    sock.off('voice_room:live_request_approved');
    sock.off('voice_room:live_request_rejected');
    sock.off('voice_room:moderation_state');
    sock.off('voice_room:admin_updated');
    sock.off('voice_room:manager_role_updated');
    sock.off('official_powers:updated');
    sock.off('voice_room:presence_sync');
    sock.off('voice_room:force_mute');
    sock.off('room:vip-entry');
    sock.off('vip:entry');
    sock.off('entry:effect');
    if (nameEffectHandlerRef.current) {
      sock.off('identity:name-effect-updated', nameEffectHandlerRef.current);
      nameEffectHandlerRef.current = null;
    }
    sock.off('room:entry');
    if (reconnectHandlerRef.current) {
      sock.off('connect', reconnectHandlerRef.current);
      reconnectHandlerRef.current = null;
    }
  };

  // Generate empty seats
  const buildInitialSeats = (count, hostUser) => {
    const config = getSeatConfig(count);
    const totalCount = config.totalCount;
    const arr = [];
    // Seat 0 is Host
    arr.push({
      seatIndex: 0,
      isHost: true,
      user: hostUser || null,
      isMuted: false,
      isLocked: false,
    });

    for (let i = 1; i < totalCount; i++) {
      arr.push({
        seatIndex: i,
        isHost: false,
        user: null,
        isMuted: true,
        isLocked: false,
      });
    }
    return arr;
  };

  // Enter Room with Real-Time Socket Connection
  const enterRoom = async (roomData, userIsHost = false, customSeats = 8, currentUser = null) => {
    const roomId = String(roomData?.channelName || roomData?.id || roomData?.roomId || roomData?._id || '');
    const currentUserId = currentUser?.userId
      ? String(currentUser.userId)
      : (currentUser?._id || currentUser?.id)
        ? String(currentUser._id || currentUser.id)
        : null;
    if (!roomId || !currentUserId) {
      AlertService.show('Room unavailable', 'Could not identify the room or your account.', 'error');
      return false;
    }

    const previousRoomId = activeRoomIdRef.current;
    if (previousRoomId && (previousRoomId === roomId || isSameRoom(previousRoomId, roomData) || isSameRoom(activeRoomRef.current, roomData))) {
      // Returning to current active room (e.g. from minimized floating state or other screens)
      console.log('📡 [VoiceRoomContext] Already inside active room session:', previousRoomId);
      const latestUser = mergeCanonicalUser(currentUserRef.current, currentUser);
      if (latestUser) {
        currentUserRef.current = latestUser;
        const latestFrame = latestUser?.equippedFrameAsset || latestUser?.equippedFrame || latestUser?.effectiveIdentity?.avatarFrame || null;
        setSeats((prev) =>
          prev.map((s) =>
            s?.user && isSameUser(s.user, latestUser)
              ? {
                  ...s,
                  user: {
                    ...s.user,
                    equippedFrame: latestFrame,
                    equippedFrameAsset: latestUser?.equippedFrameAsset || null,
                    effectiveIdentity: latestUser?.effectiveIdentity || s.user.effectiveIdentity,
                    nameEffect: latestUser?.nameEffect || s.user.nameEffect,
                  },
                }
              : s
          )
        );
      }
      const sock = socketRef.current || getSocket();
      const nowMs = Date.now();
      const joinedJustNow = previousRoomId === roomId && nowMs - lastRoomJoinEmitAtRef.current < 2500;
      if (sock?.connected && !joinedJustNow) {
        lastRoomJoinEmitAtRef.current = nowMs;
        sock.emit('voice_room:join', {
          roomId: previousRoomId,
          user: {
            id: latestUser?._id || latestUser?.id || '',
            userId: currentUserId,
            name: latestUser?.name || (userIsHost ? 'Host' : 'Guest'),
            image: latestUser?.image || latestUser?.avatar || roomData?.coverImage || '',
            avatar: latestUser?.image || latestUser?.avatar || roomData?.coverImage || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
            gender: latestUser?.gender,
            level: latestUser?.level,
            equippedFrame: latestUser?.equippedFrameAsset || latestUser?.equippedFrame || null,
            equippedFrameAsset: latestUser?.equippedFrameAsset || null,
          },
          isHost: Boolean(userIsHost || roomData?.isSelfHost),
          customSeats,
          roomTitle: roomData?.title,
          silent: true,
          resync: true,
          supportsSpeechActivity: true,
          stealth: Boolean(latestUser?.officialPowers?.ghostSettings?.stealthEnabled),
          hideEntryAndFrame: Boolean(latestUser?.officialPowers?.ghostSettings?.hideEntryAndFrame || latestUser?.officialPowers?.ghostSettings?.stealthEnabled),
        });
      }
      setIsMinimized(false);
      return true;
    }

    // Clean up previous room completely before entering a new room!
    // Prevents sticky seats, duplicate room presence, and Agora voice channel cross-room audio leak.
    if (previousRoomId && !isSameRoom(previousRoomId, roomData)) {
      console.log(`[VoiceRoom] Leaving previous room ${previousRoomId} before entering ${roomId}`);
      const sock = socketRef.current || getSocket();
      if (sock?.connected) {
        if (currentSeatIndexRef.current !== null) {
          sock.emit('voice_room:leave_seat', {
            roomId: previousRoomId,
            seatIndex: currentSeatIndexRef.current,
            user: currentUserRef.current || currentUser,
          });
        }
        sock.emit('voice_room:leave', {
          roomId: previousRoomId,
          user: {
            userId: currentUserId,
            name: currentUserRef.current?.name || currentUser?.name || 'User',
          },
        });
      }
      currentSeatIndexRef.current = null;
      desiredLocalAudioRef.current = { isOnSeat: false, isMuted: true };
      isMutedRef.current = true;
      setIsMuted(true);

      const oldEngine = agoraEngineRef.current;
      agoraEngineRef.current = null;
      if (oldEngine) {
        teardownAgoraEngine(oldEngine);
      }
      hasSeatSnapshotRef.current = false;
      ghostSpeakerFirstSeenRef.current.clear();
      suppressedRemoteUidsRef.current.clear();
      setAgoraStatus('disconnected');
      agoraPublisherAuthorizedRef.current = false;
      agoraCredentialsRef.current = null;
      agoraInitSessionRef.current = null;
      setSeats([]);
      setSpeakingSeatIndices(new Set());
    }

    const roomSessionId = ++roomSessionRef.current;

    setActiveRoom(roomData);
    setLastReaction(null);
    setIsMinimized(false);
    setOnlineUsers([]);
    setOnlineCount(0);
    seenJoinEventsRef.current.clear();
    seenLeaveEventsRef.current.clear();
    recentJoinUsersRef.current.clear();
    recentEntryUsersRef.current.clear();
    roomMemberIdsRef.current.clear();
    hasRoomMemberSnapshotRef.current = false;
    hasPlayedSelfEntranceRef.current = false;
    setMutedUsers([]);
    if (roomModerationRef.current) {
      roomModerationRef.current.mutedUsers = [];
    }
    setLocallyMutedUsers([]);

    activeRoomIdRef.current = roomId;
    currentUserRef.current = currentUser;

    const roomHostId = (roomData?.hostId || roomData?.hostUserId || roomData?.creatorId)
      ? String(roomData.hostId || roomData.hostUserId || roomData.creatorId)
      : null;

    const actuallyOwner = Boolean(
      userIsHost ||
      Boolean(roomData?.isSelfHost) ||
      (currentUserId && roomHostId && (
        String(currentUserId) === String(roomHostId) ||
        normalizeRoomId(currentUserId) === normalizeRoomId(roomHostId)
      )) ||
      (currentUserId && (
        String(currentUserId) === String(roomId) ||
        normalizeRoomId(currentUserId) === normalizeRoomId(roomId)
      )) ||
      (currentUserId && (roomData?.ownerId || roomData?.owner?._id) && (
        String(currentUserId) === String(roomData.ownerId || roomData.owner?._id)
      ))
    );

    setIsOwner(actuallyOwner);
    setIsGlobalRoomManager(Boolean(currentUser?.isGlobalRoomManager));
    setSeatCount(customSeats);
    setAdmins([]);
    setBannedChatUsers([]);
    setMutedUsers([]);
    roomModerationRef.current = { mutedUsers: [], isGlobalRoomManager: Boolean(currentUser?.isGlobalRoomManager) };
    setLocallyMutedUsers([]);

    try {
      InCallManager.setKeepScreenOn(true);
    } catch (inCallErr) {
      console.warn('InCallManager keepScreen notice:', inCallErr?.message);
    }

    const isOfficialAccount = Boolean(
      currentUser?.isOfficial ||
      currentUser?.officialPowers?.isFullPower ||
      currentUser?.isGlobalRoomManager
    );
    const shouldAutoSeatOwner = Boolean(actuallyOwner && !isOfficialAccount);

    const hostObj = shouldAutoSeatOwner
      ? {
          userId: currentUserId,
          name: currentUser?.name || 'You (Host)',
          avatar: currentUser?.avatar || currentUser?.image || roomData.coverImage || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
          image: currentUser?.image || currentUser?.avatar || roomData.coverImage || '',
          gender: currentUser?.gender,
          level: currentUser?.level,
          isCurrentUser: true,
          equippedFrame: currentUser?.equippedFrameAsset || currentUser?.equippedFrame || null,
          equippedFrameAsset: currentUser?.equippedFrameAsset || null,
        }
      : null;

    const joinRoomKey = normalizeRoomId(activeRoomIdRef.current || roomData?.channelName || roomData?.roomId || roomData?.id || '');
    const savedExplicitMute = joinRoomKey ? explicitMicMuteByRoom.get(joinRoomKey) : undefined;
    const shouldStartMuted = !shouldAutoSeatOwner || savedExplicitMute === true;
    desiredLocalAudioRef.current = { isOnSeat: shouldAutoSeatOwner, isMuted: shouldStartMuted };
    isMutedRef.current = shouldStartMuted;
    const initialSeats = buildInitialSeats(customSeats, hostObj);
    setSeats(initialSeats);

    if (shouldAutoSeatOwner) {
      setCurrentSeatIndex(0);
      setIsMuted(shouldStartMuted);
    } else {
      setCurrentSeatIndex(null);
      setIsMuted(true);
    }

    agoraPublisherAuthorizedRef.current = false;
    agoraCredentialsRef.current = null;
    agoraTokenRetrySessionRef.current = null;
    agoraAuthRefreshAttemptsRef.current = 0;
    if (agoraAuthRefreshTimerRef.current) {
      clearTimeout(agoraAuthRefreshTimerRef.current);
      agoraAuthRefreshTimerRef.current = null;
    }

    const scheduleDeferredAgoraInit = () => {
      if (roomSessionRef.current === roomSessionId && activeRoomIdRef.current === roomId) {
        initAgoraVoice(roomId, roomSessionId);
      }
    };

    setChatMessages([]);
    roomMemberIdsRef.current.clear();
    hasRoomMemberSnapshotRef.current = false;
    hasPlayedSelfEntranceRef.current = false;
    setMutedUsers([]);
    if (roomModerationRef.current) {
      roomModerationRef.current.mutedUsers = [];
    }
    setLocallyMutedUsers([]);

    // Helper to tag current user's seat and preserve occupant identity & cosmetics across partial updates
    const mapSeatsWithCurrentUser = (rawSeats, myUserId) => {
      if (!Array.isArray(rawSeats)) return [];
      const prevSeats = currentSeatsRef.current || [];
      return rawSeats.map((s) => {
        if (!s) return s;
        const prevSeat = prevSeats.find((p) => p && p.seatIndex === s.seatIndex);
        const prevUser = prevSeat?.user && String(prevSeat.user.userId || prevSeat.user.id || prevSeat.user._id || '') === String(s.user?.userId || s.user?.id || s.user?._id || '')
          ? prevSeat.user
          : null;

        let mergedUser = s.user;
        if (s.user && prevUser) {
          mergedUser = mergeCanonicalUser(prevUser, s.user);
          if (!mergedUser.avatar && prevUser.avatar) mergedUser.avatar = prevUser.avatar;
          if (!mergedUser.image && prevUser.image) mergedUser.image = prevUser.image;
          if (!mergedUser.profilePic && prevUser.profilePic) mergedUser.profilePic = prevUser.profilePic;
          if (!mergedUser.equippedFrame && prevUser.equippedFrame) mergedUser.equippedFrame = prevUser.equippedFrame;
          if (!mergedUser.equippedFrameAsset && prevUser.equippedFrameAsset) mergedUser.equippedFrameAsset = prevUser.equippedFrameAsset;
          if (!mergedUser.effectiveIdentity && prevUser.effectiveIdentity) mergedUser.effectiveIdentity = prevUser.effectiveIdentity;
        }

        return {
          ...s,
          user: mergedUser
            ? {
                ...mergedUser,
                isCurrentUser: Boolean(
                  myUserId &&
                  (isSameUser(mergedUser, myUserId) ||
                   isSameUser(mergedUser, currentUserRef.current) ||
                   (s.seatIndex === 0 && Boolean(isOwner || roomData?.isSelfHost) && !isOfficialAccount))
                ),
              }
            : null,
        };
      });
    };
    const isCurrentRoomEvent = (payload) => {
      if (!payload?.roomId) return true;
      const targetId = normalizeRoomId(payload.roomId);
      const candidates = [
        roomId,
        roomData?.id,
        roomData?.roomId,
        roomData?.channelName,
        roomData?._id,
        roomData?.customDisplayId,
        roomData?.uniqueId,
        roomData?.legacyId,
        roomData?.displayRoomId,
        activeRoomIdRef.current,
      ].filter(Boolean).map(normalizeRoomId);
      return candidates.includes(targetId);
    };

    const reconcileMappedSeats = (
      rawSeats,
      { preserveLocalMicOnSeat = false, forceMutedUsers = null, globalManagerFlag = null, ownerFlag = isOwnerRef.current } = {},
    ) => {
      if (!Array.isArray(rawSeats)) return [];
      hasSeatSnapshotRef.current = true;
      const mapped = mapSeatsWithCurrentUser(rawSeats, currentUserId);
      const engine = agoraEngineRef.current;
      if (engine && suppressedRemoteUidsRef.current.size > 0) {
        mapped.forEach((seat) => {
          if (!seat?.user) return;
          const uidStr = String(seat.user.userId || seat.user._id || seat.user.id || '');
          if (locallyMutedUsersRef.current.has(uidStr)) return;
          getSeatAgoraUids(seat.user).forEach((numericUid) => {
            if (suppressedRemoteUidsRef.current.has(numericUid)) {
              suppressedRemoteUidsRef.current.delete(numericUid);
              ghostSpeakerFirstSeenRef.current.delete(numericUid);
              if (speakerphoneEnabledRef.current) {
                try { engine.muteRemoteAudioStream(numericUid, false); } catch (_) {}
              }
            }
          });
        });
      }
      const mySeat = mapped.find((s) => s.user && (s.user.isCurrentUser || (s.seatIndex === 0 && Boolean(ownerFlag) && !isOfficialAccount)));
      if (mySeat) {
        setCurrentSeatIndex(mySeat.seatIndex);
        currentSeatIndexRef.current = mySeat.seatIndex;
        const moderation = roomModerationRef.current;
        const effectiveMutedList = Array.isArray(forceMutedUsers) ? forceMutedUsers.map(String) : (moderation.mutedUsers || []);
        const isServerMuted = Boolean(currentUserId && effectiveMutedList.some((id) =>
          String(id) === String(currentUserId) || normalizeRoomId(id) === normalizeRoomId(currentUserId)
        ));
        const shouldMute = preserveLocalMicOnSeat
          ? resolveRoomMicMute(desiredLocalAudioRef.current, mySeat.isMuted, isServerMuted)
          : Boolean(
              mySeat.isMuted ||
              isServerMuted ||
              explicitMicMuteByRoom.get(normalizeRoomId(activeRoomIdRef.current)) === true
            );
        mySeat.isMuted = shouldMute;
        setIsMuted(shouldMute);
        syncLocalMicState(true, shouldMute);
      } else if (
        (currentSeatIndexRef.current !== null && currentSeatIndexRef.current !== undefined) ||
        desiredLocalAudioRef.current.isOnSeat ||
        agoraPublisherAuthorizedRef.current
      ) {
        setCurrentSeatIndex(null);
        currentSeatIndexRef.current = null;
        setIsMuted(true);
        syncLocalMicState(false, true);
        scheduleAgoraAuthorizationRefresh();
      }
      setSeats(mapped);
      return mapped;
    };

    // Socket.IO Room Connection
    try {
      let sock = getSocket();
      if (!sock || !sock.connected) {
        sock = await initSocket();
      }

      if (roomSessionRef.current !== roomSessionId || activeRoomIdRef.current !== roomId) {
        return false;
      }

      if (sock) {
        socketRef.current = sock;
        detachSocketListeners(sock);

        // 1. Initial Synchronized Room State from Server
        sock.on('voice_room:state', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.seatCount) setSeatCount(Number(data.seatCount));
          console.log('📡 [VoiceRoom] Initial state received from server:', data?.roomId);
          const hasServerOwnership = typeof data?.isOwner === 'boolean' || typeof data?.isHost === 'boolean';
          const serverSaysOwner = hasServerOwnership
            ? Boolean(data.isOwner ?? data.isHost)
            : Boolean(actuallyOwner ||
            (data?.hostUser?.userId && currentUserId && (
              String(data.hostUser.userId) === String(currentUserId) ||
              normalizeRoomId(data.hostUser.userId) === normalizeRoomId(currentUserId)
            ))
          );
          setIsOwner(serverSaysOwner);
          setIsGlobalRoomManager(Boolean(data?.isGlobalRoomManager));
          setRoomOfficialPowers(data?.scopedOfficialPowers || null);
          setAdmins(Array.isArray(data?.admins) ? data.admins.map(String) : []);
          setBannedChatUsers(Array.isArray(data?.bannedChatUsers) ? data.bannedChatUsers.map(String) : []);
          const syncedMutedUsers = Array.isArray(data?.mutedUsers) ? data.mutedUsers.map(String) : [];
          setMutedUsers(syncedMutedUsers);
          roomModerationRef.current = {
            mutedUsers: syncedMutedUsers,
            isGlobalRoomManager: Boolean(data?.isGlobalRoomManager),
            officialPowers: data?.scopedOfficialPowers || null,
          };
          if (!serverSaysOwner && currentUserId) {
            setChatMessages((prev) => {
              if (prev.some((m) => m.type === 'welcome')) return prev;
              const hostName = data?.hostUser?.name || roomData.hostName || 'Host';
              const hostAvatar = data?.hostUser?.avatar || data?.hostUser?.image || roomData.coverImage || 'https://api.yaroapp.in/uploads/avatars/male_default.webp';
              return [
                ...prev,
                {
                  id: `welcome-initial-${Date.now()}`,
                  type: 'welcome',
                  variant: 'joined',
                  targetUserId: currentUserId,
                  targetUserName: currentUser?.name || 'Friend',
                  isOwner: false,
                  roomHostName: hostName,
                  avatar: hostAvatar,
                  equippedFrame: null,
                  timestamp: Date.now(),
                },
              ];
            });
          }
          if (data?.seats && Array.isArray(data.seats) && data.seats.length > 0) {
            reconcileMappedSeats(data.seats, {
              preserveLocalMicOnSeat: Boolean(
                desiredLocalAudioRef.current.isOnSeat && !desiredLocalAudioRef.current.isMuted
              ),
              forceMutedUsers: data?.mutedUsers || [],
              globalManagerFlag: Boolean(data?.isGlobalRoomManager),
              ownerFlag: serverSaysOwner,
            });
          }
          if (data?.coverImage) {
            setActiveRoom((prev) => (prev ? { ...prev, coverImage: data.coverImage } : prev));
          }
          if (data?.title) {
            setActiveRoom((prev) => (prev ? { ...prev, title: data.title } : prev));
          }
          if (data && Object.prototype.hasOwnProperty.call(data, 'about')) {
            setActiveRoom((prev) => (prev ? { ...prev, about: data.about || '' } : prev));
          }
          if (data?.uniqueId || data?.displayRoomId || data?.badgeUrl || data?.uniqueIdBadge) {
            setActiveRoom((prev) => (prev ? {
              ...prev,
              uniqueId: data.uniqueId || prev?.uniqueId,
              displayRoomId: data.displayRoomId || data.uniqueId || prev?.displayRoomId,
              badgeUrl: data.badgeUrl || data.uniqueIdBadge?.badgeIconUrl || prev?.badgeUrl,
              uniqueIdBadge: data.uniqueIdBadge || prev?.uniqueIdBadge,
            } : prev));
          }
          if (Array.isArray(data?.onlineUsers)) {
            setOnlineUsers(data.onlineUsers);
            roomMemberIdsRef.current = new Set(data.onlineUsers.flatMap((person) =>
              [person?.userId, person?.id, person?._id].filter(Boolean).map(String)
            ));
            hasRoomMemberSnapshotRef.current = true;
          }
          if (data?.onlineCount !== undefined) {
            setOnlineCount(data.onlineCount);
          }
          if (data && Object.prototype.hasOwnProperty.call(data, 'themeId')) {
            setCurrentRoomTheme(data.themeAsset || data.themeId || null);
          }
          if (data?.seatSkinAsset || data?.seatSkinId) {
            setCurrentSeatSkin(data.seatSkinAsset || data.seatSkinId);
          }
          if (data && typeof data.showSeatCharm === 'boolean') {
            setShowSeatCharm(data.showSeatCharm);
          } else {
            setShowSeatCharm(false);
          }
        });

        sock.on('voice_room:manager_role_updated', (data) => {
          setIsGlobalRoomManager(Boolean(data?.isGlobalRoomManager));
          roomModerationRef.current.isGlobalRoomManager = Boolean(data?.isGlobalRoomManager);
        });

        sock.on('official_powers:updated', (data) => {
          if (data?.officialPowers && currentUserRef.current) {
            currentUserRef.current = {
              ...currentUserRef.current,
              officialPowers: data.officialPowers,
              isGlobalRoomManager: Boolean(data?.isGlobalRoomManager),
            };
          }
          setRoomOfficialPowers((prev) => ({ ...(prev || {}), ...(data?.officialPowers || {}) }));
          setIsGlobalRoomManager(Boolean(data?.isGlobalRoomManager));
          roomModerationRef.current.isGlobalRoomManager = Boolean(data?.isGlobalRoomManager);
          roomModerationRef.current.officialPowers = data?.officialPowers || roomModerationRef.current.officialPowers;
          try {
            DeviceEventEmitter.emit('user:official_powers_updated', data);
          } catch (_) {}
        });

        sock.on('voice_room:presence_sync', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.onlineCount !== undefined) setOnlineCount(Number(data.onlineCount) || 0);
          if (Array.isArray(data?.onlineUsers)) {
            setOnlineUsers(data.onlineUsers);
            roomMemberIdsRef.current = new Set(
              data.onlineUsers.flatMap((person) => [person?.userId, person?.id, person?._id].filter(Boolean).map(String))
            );
          }
          if (Array.isArray(data?.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });

        // 1.1 Reaction received broadcast
        const handleReactionReceived = (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] Reaction received:', data?.emoji, data?.user, data?.seatIndex);
          if (data?.emoji) {
            const rawUser = data.user;
            const parsedName = typeof rawUser === 'object' ? (rawUser?.userName || rawUser?.name || rawUser?.user) : rawUser;
            const parsedUserId = data.userId || (typeof rawUser === 'object' ? (rawUser?.userId || rawUser?.id || rawUser?._id) : undefined);
            const parsedSeatIndex = typeof data.seatIndex === 'number'
              ? data.seatIndex
              : (typeof rawUser === 'object' && typeof rawUser?.seatIndex === 'number' ? rawUser.seatIndex : undefined);

            setLastReaction({
              roomId: activeRoomIdRef.current,
              id: data.id || ('react-' + Date.now() + Math.random()),
              emoji: data.emoji,
              gifUrl: data.gifUrl || data.emojiData?.gifUrl || null,
              name: data.name || data.emojiData?.name || null,
              emojiData:
                data.emojiData || data.diceValue || data.handResult
                  ? {
                      ...(data.emojiData || {}),
                      ...(data.diceValue !== undefined ? { diceValue: data.diceValue } : {}),
                      ...(data.handResult !== undefined ? { handResult: data.handResult } : {}),
                    }
                  : null,
              user: parsedName || 'Guest',
              userId: parsedUserId,
              seatIndex: parsedSeatIndex,
              timestamp: Date.now(),
            });
          }
        };
        sock.on('voice_room:reaction_received', handleReactionReceived);

        // 1.15 Seat invitation listener
        sock.on('voice_room:seat_invitation', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          AlertService.show(
            'Seat Invitation 🎤',
            `${data.hostName || 'The Host'} invited you to speak on Seat ${Number(data.seatIndex || 0) + 1}.`,
            'info',
            [
              { text: 'Decline', style: 'cancel' },
              {
                text: 'Accept',
                onPress: () => {
                  sock.emit('voice_room:take_seat', {
                    roomId: data.roomId,
                    seatIndex: Number(data.seatIndex ?? 1),
                  });
                },
              },
            ]
          );
        });

        // 1.2 All seats locked broadcast
        sock.on('voice_room:all_seats_locked', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });

        // 1.3 Room Details (DP / Title / About) updated broadcast
        sock.on('voice_room:details_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] Room details updated from server:', data);
          if (data) {
            if (data.seatCount) setSeatCount(Number(data.seatCount));
            if (Array.isArray(data.seats)) {
              reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
            }
            setActiveRoom((prev) => (prev ? {
              ...prev,
              coverImage: data.coverImage || prev.coverImage,
              title: data.title || prev.title,
              about: typeof data.about === 'string' ? data.about : prev.about,
              seatCount: data.seatCount || prev.seatCount,
              isLocked: typeof data.isLocked === 'boolean' ? data.isLocked : prev.isLocked,
              mode: data.mode || prev.mode,
              hasPin: typeof data.hasPin === 'boolean' ? data.hasPin : prev.hasPin,
            } : prev));
          }
        });

        // 1.4 Co-Host Live Seat Requests & Decisions
        sock.on('voice_room:live_seat_request', (data) => {
          console.log('📡 [VoiceRoom] Live seat request received from:', data?.requester?.name);
          setPendingLiveRequests((prev) => [...prev.filter((r) => r.requestId !== data.requestId), data]);
        });

        sock.on('voice_room:live_request_submitted', (data) => {
          AlertService.show('Application Sent', data?.message || 'Application sent to Host! Waiting for approval.', 'info');
        });

        sock.on('voice_room:live_request_approved', (data) => {
          console.log('📡 [VoiceRoom] Live request approved:', data);
          if (data?.targetUserId && currentUserId && String(data.targetUserId) === String(currentUserId)) {
            const activeMuted = roomModerationRef.current?.mutedUsers || [];
            const isForceMutedNow = activeMuted.some((id) =>
              String(id) === String(currentUserId) || normalizeRoomId(id) === normalizeRoomId(currentUserId)
            );
            setCurrentSeatIndex(data.seatIndex);
            setIsMuted(isForceMutedNow);
            syncLocalMicState(true, isForceMutedNow);
            AlertService.show('Approved! 🎉', `Host approved your application for Live seat #${data.seatIndex + 1}!`, 'success');
          }
        });

        sock.on('voice_room:live_request_rejected', (data) => {
          console.log('📡 [VoiceRoom] Live request rejected:', data);
          if (data?.targetUserId && currentUserId && String(data.targetUserId) === String(currentUserId)) {
            AlertService.show('Application Declined', data?.message || 'Your application was declined by the room host.', 'warning');
          }
        });

        // 2. Real-Time Seat Change (Any user took or vacated a seat)
        sock.on('voice_room:seat_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.seatCount) setSeatCount(Number(data.seatCount));
          console.log('📡 [VoiceRoom] Real-time seat update:', data?.seatIndex, data?.user?.name);
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });

        // 3. Mic Mute / Unmute
        sock.on('voice_room:seat_muted', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (Array.isArray(data?.mutedUsers)) {
            roomModerationRef.current.mutedUsers = data.mutedUsers.map(String);
            setMutedUsers(roomModerationRef.current.mutedUsers);
          }
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, {
              preserveLocalMicOnSeat: currentSeatIndexRef.current !== data.seatIndex,
              forceMutedUsers: Array.isArray(data?.mutedUsers) ? data.mutedUsers : null,
            });
          } else if (data?.seatIndex !== undefined) {
            setSeats((prev) => prev.map((s) => (s.seatIndex === data.seatIndex ? { ...s, isMuted: data.isMuted } : s)));
          }
          if (currentSeatIndexRef.current === data.seatIndex) {
            const activeMutedList = Array.isArray(data?.mutedUsers)
              ? data.mutedUsers.map(String)
              : (roomModerationRef.current?.mutedUsers || []);
            const actorIds = [currentUserId, currentUserRef.current?._id, currentUserRef.current?.id].filter(Boolean).map(String);
            const isSelfForceMuted = activeMutedList.some((id) =>
              actorIds.some((aid) => aid === String(id) || normalizeRoomId(aid) === normalizeRoomId(id))
            );
            const nextMuted = Boolean(data.isMuted || isSelfForceMuted);
            setIsMuted(nextMuted);
            syncLocalMicState(true, nextMuted);
            scheduleAgoraAuthorizationRefresh();
          }
        });

        sock.on('voice_room:admin_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (Array.isArray(data?.admins)) {
            setAdmins(data.admins.map(String));
          }
        });

        sock.on('voice_room:moderation_state', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (Array.isArray(data?.admins)) setAdmins(data.admins.map(String));
          if (Array.isArray(data?.bannedChatUsers)) setBannedChatUsers(data.bannedChatUsers.map(String));
          if (Array.isArray(data?.mutedUsers)) {
            const nextMutedList = data.mutedUsers.map(String);
            roomModerationRef.current.mutedUsers = nextMutedList;
            setMutedUsers(nextMutedList);
            const actorIds = [currentUserId, currentUserRef.current?._id, currentUserRef.current?.id].filter(Boolean).map(String);
            const isMeForceMuted = actorIds.length > 0 && nextMutedList.some((id) =>
              actorIds.some((aid) => aid === String(id) || normalizeRoomId(aid) === normalizeRoomId(id))
            );
            if (isMeForceMuted) {
              setIsMuted(true);
              setSeats((prev) => prev.map((s) => (
                s?.user && isSameUser(s.user, currentUserRef.current || currentUserId) ? { ...s, isMuted: true } : s
              )));
              syncLocalMicState(currentSeatIndexRef.current !== null, true);
              scheduleAgoraAuthorizationRefresh();
            }
          }
        });

        sock.on('voice_room:force_mute', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          const actorIds = [currentUserId, currentUserRef.current?._id, currentUserRef.current?.id].filter(Boolean).map(String);
          const targetStr = String(data?.targetUserId || '');
          const isMe = Boolean(targetStr && (actorIds.includes(targetStr) || actorIds.some((id) => normalizeRoomId(id) === normalizeRoomId(targetStr))));
          if (!isMe) return;
          const nextMuted = Boolean(data.isMuted);
          setMutedUsers((prev) => {
            const cleaned = prev.filter((id) => !actorIds.includes(String(id)) && normalizeRoomId(id) !== normalizeRoomId(targetStr));
            return nextMuted ? [...cleaned, targetStr] : cleaned;
          });
          if (roomModerationRef.current) {
            const cleaned = (roomModerationRef.current.mutedUsers || []).filter((id) => !actorIds.includes(String(id)) && normalizeRoomId(id) !== normalizeRoomId(targetStr));
            roomModerationRef.current.mutedUsers = nextMuted ? [...cleaned, targetStr] : cleaned;
          }
          setIsMuted(nextMuted);
          setSeats((prev) => prev.map((s) => (
            s?.user && isSameUser(s.user, currentUserRef.current || currentUserId) ? { ...s, isMuted: nextMuted } : s
          )));
          syncLocalMicState(currentSeatIndexRef.current !== null, nextMuted);
          scheduleAgoraAuthorizationRefresh();
        });

        // 4. Seat Lock
        sock.on('voice_room:seat_locked', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });

        // 4.1 Real-time Room Theme Updated (All users update instantly)
        sock.on('voice_room:theme_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] Room theme updated:', data?.themeId);
          if (data && Object.prototype.hasOwnProperty.call(data, 'themeId')) {
            setCurrentRoomTheme(data.themeAsset || data.themeId || null);
          }
        });

        // 4.2 Real-time Seat Skin Updated (All seats update instantly)
        sock.on('voice_room:seat_skin_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] Room seat skin updated:', data?.seatSkinId);
          if (data && Object.prototype.hasOwnProperty.call(data, 'seatSkinId')) {
            setCurrentSeatSkin(data.seatSkinAsset || data.seatSkinId || null);
          }
        });

        // 4.3 Real-time Seat Charm (Flower 🌸) Updated
        sock.on('voice_room:seat_charm_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] Room seat charm updated:', data?.showSeatCharm);
          if (data && typeof data.showSeatCharm === 'boolean') {
            setShowSeatCharm(data.showSeatCharm);
          }
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });
        sock.on('voice_room:seats_updated', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
        });

        // 5. User Joined Room
        sock.on('voice_room:user_joined', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          console.log('📡 [VoiceRoom] User joined room:', data?.user?.name);
          if (data?.onlineCount !== undefined) setOnlineCount(data.onlineCount);
          const joinedUserIds = new Set(
            [data?.user?.userId, data?.user?.id, data?.user?._id].filter(Boolean).map(String),
          );
          joinedUserIds.forEach((id) => roomMemberIdsRef.current.add(id));
          if (joinedUserIds.size) {
            setOnlineUsers((previous) => [
              ...previous.filter((person) => ![
                person?.userId,
                person?.id,
                person?._id,
              ].filter(Boolean).some((id) => joinedUserIds.has(String(id)))),
              data.user,
            ]);
          }
          if (data?.user && !data?.announcementSent) {
            acceptEntryEffect(data, 'voice_room:user_joined');
          }
          const isSelf = Boolean(
            currentUserId &&
            (String(data?.user?.userId) === String(currentUserId) ||
             String(data?.user?.id) === String(currentUserId) ||
             String(data?.user?._id) === String(currentUserId))
          );
          if (!isSelf && data?.user?.name) {
            const joinEventId =
              data.eventId ||
              `join:${data.user.userId || data.user.id || data.user.name}`;
            const joinedUserKey = String(data.user.userId || data.user.id || data.user._id || data.user.name);
            const now = Date.now();
            const lastAnnouncementAt = recentJoinUsersRef.current.get(joinedUserKey) || 0;
            if (seenJoinEventsRef.current.has(joinEventId) || now - lastAnnouncementAt < 3000) return;
            seenJoinEventsRef.current.add(joinEventId);
            recentJoinUsersRef.current.set(joinedUserKey, now);
            if (seenJoinEventsRef.current.size > 200) {
              const first = seenJoinEventsRef.current.values().next().value;
              seenJoinEventsRef.current.delete(first);
            }
            if (recentJoinUsersRef.current.size > 200) {
              const first = recentJoinUsersRef.current.keys().next().value;
              recentJoinUsersRef.current.delete(first);
            }
            // User requirement: Do NOT show welcome greeting card to existing occupants in room.
          } else if (isSelf && !actuallyOwner) {
            // User requirement: Welcome greeting card & "Come on mic" banner is ONLY shown to the user who joins!
            setChatMessages((prev) => {
              if (prev.some((m) => m.type === 'welcome')) return prev;
              const joinEventId = data?.eventId || `join-self-${Date.now()}`;
              return [
                ...prev,
                {
                  id: `welcome-${joinEventId}`,
                  type: 'welcome',
                  variant: 'joined',
                  targetUserId: currentUserId,
                  targetUserName: currentUser?.name || data?.user?.name || 'Friend',
                  isOwner: false,
                  roomHostName: roomData.hostName || 'Host',
                  avatar: roomData.coverImage || 'https://api.yaroapp.in/uploads/avatars/male_default.webp',
                  equippedFrame: null,
                  timestamp: Date.now(),
                },
              ];
            });
          }
        });

        // 6. User Left Room
        sock.on('voice_room:user_left', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          const leaveEventId = String(data?.eventId || '');
          if (leaveEventId && seenLeaveEventsRef.current.has(leaveEventId)) return;
          if (leaveEventId) {
            seenLeaveEventsRef.current.add(leaveEventId);
            if (seenLeaveEventsRef.current.size > 200) {
              seenLeaveEventsRef.current.delete(seenLeaveEventsRef.current.values().next().value);
            }
          }
          console.log('📡 [VoiceRoom] User left room:', data?.user?.name);
          if (data?.onlineCount !== undefined) setOnlineCount(data.onlineCount);
          const leavingUserIds = new Set(
            [data?.user?.userId, data?.user?.id, data?.user?._id].filter(Boolean).map(String),
          );
          leavingUserIds.forEach((id) => roomMemberIdsRef.current.delete(id));
          const leavingUserName = String(data?.user?.name || '');
          const matchesLeavingUser = (value) => {
            const ids = [value?.userId, value?.user?.userId, value?.user?.id, value?.user?._id]
              .filter(Boolean).map(String);
            return ids.some((id) => leavingUserIds.has(id)) || Boolean(
              !leavingUserIds.size && leavingUserName &&
              String(value?.user?.name || value?.targetUserName || value?.name || '') === leavingUserName
            );
          };
          if (leavingUserIds.size) {
            setOnlineUsers((previous) => previous.filter((person) => ![
              person?.userId,
              person?.id,
              person?._id,
            ].filter(Boolean).some((id) => leavingUserIds.has(String(id)))));
          }
          if (data?.seats && Array.isArray(data.seats)) {
            reconcileMappedSeats(data.seats, { preserveLocalMicOnSeat: true });
          }
          // Immediately suppress any lingering remote Agora audio from a departed user who is not seated.
          const eng = agoraEngineRef.current;
          if (eng && data?.user) {
            const seatList = Array.isArray(data?.seats) ? data.seats : currentSeatsRef.current;
            const stillSeated = (seatList || []).some((s) => s?.user && isSameUser(s.user, data.user));
            if (!stillSeated) {
              getSeatAgoraUids(data.user).forEach((remoteUid) => {
                suppressedRemoteUidsRef.current.add(remoteUid);
                try { eng.muteRemoteAudioStream(remoteUid, true); } catch (_) {}
              });
            }
          }
          setChatMessages((previous) => previous.filter((message) =>
            message.type !== 'welcome' || !(
              leavingUserIds.has(String(message.targetUserId || '')) ||
              (!message.targetUserId && leavingUserName && message.targetUserName === leavingUserName)
            )
          ));
          setJoinedNotification((previous) => previous && !matchesLeavingUser(previous) ? previous : null);
          setActiveEntryEffect((previous) => previous && !matchesLeavingUser(previous) ? previous : null);
          setActiveVipEntry((previous) => previous && !matchesLeavingUser(previous) ? previous : null);

        });

        // 6.1 Moved to Audience by Admin/Host (User stays in room, mic muted)
        sock.on('voice_room:moved_to_audience', (data) => {
          if (data?.targetUserId && currentUserId && String(data.targetUserId) === String(currentUserId)) {
            setCurrentSeatIndex(null);
            setIsMuted(true);
            syncLocalMicState(false, true);
            scheduleAgoraAuthorizationRefresh();
            AlertService.show('Moved to Audience', 'Aapko host ne seat se hatakar audience me move kiya hai. Aap room me bane rahenge.', 'info');
          }
        });

        // 6.2 Kicked from Room with 24 Hours Ban
        sock.on('voice_room:user_kicked', (data) => {
          if (data?.targetUserId && currentUserId && String(data.targetUserId) === String(currentUserId)) {
            AlertService.show('Banned from Room', 'Aapko is room se 24 ghante ke liye ban kar diya gaya hai.', 'error');
            leaveRoom(currentUserRef.current);
          }
        });

        sock.on('voice_room:force_leave', (data) => {
          if (data?.code === 'OWNER_SWITCHED_ROOM' || /visited another room/i.test(data?.reason || '')) {
            // Silently release background room session without blocking alert popup
            leaveRoom(currentUserRef.current);
            return;
          }
          AlertService.show('Notice', data?.reason || 'Room session closed', 'warning');
          leaveRoom(currentUserRef.current);
        });

        // 7. Chat Message Broadcast
        sock.on('voice_room:chat_message', (msg) => {
          if (msg?.type === 'system' && /(?:joined (?:the )?room|left (?:the )?room|took seat|vacated seat|approved for Live seat)/i.test(msg.text || '')) return;
          if (msg) {
            // Ignore redundant text-based gift messages if any
            if (msg.type === 'gift' && !msg.giftImage && !msg.transactionId) {
              return;
            }
            setChatMessages((prev) => {
              if (prev.some((m) => m.id === msg.id)) return prev;
              if (msg.type === 'system') {
                const recentSame = prev.slice(-3).find(
                  (m) => m.type === 'system' && m.text === msg.text && Math.abs((m.timestamp || 0) - (msg.timestamp || Date.now())) < 4000
                );
                if (recentSame) return prev;
              }
              return [...prev.slice(-79), msg];
            });
          }
        });
        sock.on('voice_room:chat_cleared', (data) => {
          if (!isCurrentRoomEvent(data)) return;
          setChatMessages([]);
        });

        // 8. Reconnect recovery: re-emit voice_room:join if connection was interrupted
        const reconnectHandler = () => {
          if (activeRoomIdRef.current) {
            console.log('📡 [VoiceRoom] Socket reconnected, re-joining room channel:', activeRoomIdRef.current);
            const latestUser = currentUserRef.current || currentUser;
            sock.emit('voice_room:join', {
              roomId: activeRoomIdRef.current,
              user: {
                id: latestUser?._id || latestUser?.id || '',
                userId: currentUserId,
                name: latestUser?.name || (actuallyOwner ? 'Host' : 'Guest'),
                image: latestUser?.image || latestUser?.avatar || roomData.coverImage || '',
                avatar: latestUser?.image || latestUser?.avatar || roomData.coverImage || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                gender: latestUser?.gender,
                level: latestUser?.level,
                equippedFrame: latestUser?.equippedFrameAsset || latestUser?.equippedFrame || null,
                equippedFrameAsset: latestUser?.equippedFrameAsset || null,
              },
              isHost: actuallyOwner,
              customSeats,
              roomTitle: roomData.title,
              silent: true,
              resync: true,
              supportsSpeechActivity: true,
              stealth: Boolean(latestUser?.officialPowers?.ghostSettings?.stealthEnabled),
              hideEntryAndFrame: Boolean(latestUser?.officialPowers?.ghostSettings?.hideEntryAndFrame || latestUser?.officialPowers?.ghostSettings?.stealthEnabled),
            });
          }
        };
        reconnectHandlerRef.current = reconnectHandler;
        sock.on('connect', reconnectHandler);

        // 9. Error notifications
        sock.on('voice_room:error', (err) => {
          if (err?.code === 'ROOM_PIN_REQUIRED') { setActiveRoom(previous => previous ? { ...previous, isLocked: true, hasPin: true, mode: 'Private (PIN)', pinRequiredAt: Date.now() } : previous); return; }
          const message = String(err?.message || '');
          if (message.includes('seat_lock') || message.includes('Could not acquire lock') || message.includes('LockUnavailableError')) {
            console.warn('[VoiceRoom] Suppressed internal lock contention error:', message);
            return;
          }
          if (err?.code === 'ROOM_NOT_JOINED' || /seat already taken|seat is locked|host seat|could not update this seat/i.test(message)) {
            if (currentSeatIndexRef.current === null || currentSeatIndexRef.current === undefined) {
              setSeats((prev) =>
                prev.map((s) => (s?.user?.isCurrentUser ? { ...s, user: null, isMuted: true } : s))
              );
              syncLocalMicState(false, true);
            }
          }
          if (err?.message) {
            AlertService.show('Voice Room', err.message, 'warning');
          }
        });

        // 10. Room Entry & VIP Entry effects
        const rememberEntryEvent = (data, isRichEffect = false) => {
          const userKeys = [...new Set([
            data?.user?.userId,
            data?.userId,
            data?.user?.id,
            data?.user?._id,
          ].filter(Boolean).map(String))];
          const entryId = String(data?.entryId || data?.id || '');
          const eventKey = entryId ? `event:${entryId}` : '';
          const now = Date.now();
          const eventSeenAt = eventKey ? (recentEntryUsersRef.current.get(eventKey) || 0) : 0;
          const hasSeenEvent = eventKey && eventSeenAt && (now - eventSeenAt < 6000);
          const hasRecentUserEvent = userKeys.some((key) => {
            const seenAt = recentEntryUsersRef.current.get(key) || 0;
            return seenAt && now - seenAt < 3000;
          });
          // Do not suppress rich entry effect with vehicle/banner if only bare join event was seen
          if (hasSeenEvent || (!isRichEffect && hasRecentUserEvent)) return false;
          userKeys.forEach((key) => recentEntryUsersRef.current.set(key, now));
          if (eventKey) recentEntryUsersRef.current.set(eventKey, now);
          if (recentEntryUsersRef.current.size > 200) {
            const first = recentEntryUsersRef.current.keys().next().value;
            recentEntryUsersRef.current.delete(first);
          }
          return true;
        };
        const acceptEntryEffect = (data, eventName) => {
          if (!isCurrentRoomEvent(data)) return;
          const userKeys = [data?.user?.userId, data?.userId, data?.user?.id, data?.user?._id]
            .filter(Boolean).map(String);
          const isSelf = Boolean(
            currentUserId &&
            userKeys.some((k) => String(k) === String(currentUserId))
          );
          if (isSelf) {
            if (hasPlayedSelfEntranceRef.current) {
              return;
            }
            hasPlayedSelfEntranceRef.current = true;
          }
          const isRichEffect = Boolean(data?.entry || data?.effect || data?.entrance || data?.hasEntry);
          if (!rememberEntryEvent(data, isRichEffect)) return;
          console.warn(`📡 [VoiceRoom] ${eventName} received in Context:`, data?.entryId, data?.user?.name);
          if (data?.user) {
            const entryUserIds = [data.user.userId, data.userId, data.user.id, data.user._id].filter(Boolean).map(String);
            entryUserIds.forEach((id) => roomMemberIdsRef.current.add(id));
            setOnlineUsers((prev) => {
              const exists = prev.some((p) =>
                entryUserIds.includes(String(p?.userId || p?.id || p?._id || ''))
              );
              return exists ? prev : [...prev, data.user];
            });
          }
          // Preserve socket bursts that React may batch into a single render.
          setActiveEntryEffect(previous => ({
            ...data,
            queuedEntries: [...(previous?.queuedEntries || []), data].slice(-100),
          }));
        };
        const handleNameEffectUpdated = (data) => {
          const keys = [data?.userId, data?.userObjectId].filter(Boolean).map(String);
          if (!keys.length) return;
          const matches = value => [value?.userId, value?.id, value?._id, value?.senderId]
            .some(id => keys.includes(String(id)));
          const patch = value => matches(value) ? { ...value, nameEffect: data.nameEffect } : value;
          setOnlineUsers(previous => previous.map(patch));
          setSeats(previous => previous.map(seat => ({ ...seat, user: seat.user ? patch(seat.user) : null })));
          setChatMessages(previous => previous.map(patch));
        };
        nameEffectHandlerRef.current = handleNameEffectUpdated;
        sock.on('identity:name-effect-updated', handleNameEffectUpdated);
        sock.on('entry:effect', (data) => {
          acceptEntryEffect(data, 'entry:effect');
        });
        sock.on('room:entry', (data) => {
          acceptEntryEffect(data, 'room:entry');
        });
        sock.on('room:vip-entry', (data) => {
          console.log('📡 [VoiceRoom] room:vip-entry received:', data?.vipId, data?.user?.name);
          if (data?.effect || data?.entry || data?.entrance) {
            acceptEntryEffect(data, 'room:vip-entry');
            return;
          }
          if (!rememberEntryEvent(data)) return;
        });
        sock.on('vip:entry', (data) => {
          if (data?.effect || data?.entry || data?.entrance) {
            acceptEntryEffect(data, 'vip:entry');
            return;
          }
          if (!rememberEntryEvent(data)) return;
        });

        // Join room on server immediately before heavy native audio engine initialization
        lastRoomJoinEmitAtRef.current = Date.now();
        sock.emit('voice_room:join', {
          roomId,
          user: {
            id: currentUser?._id || currentUser?.id || '',
            userId: currentUserId,
            name: currentUser?.name || (actuallyOwner ? 'Host' : 'Guest'),
            image: currentUser?.image || currentUser?.avatar || roomData.coverImage || '',
            avatar: currentUser?.image || currentUser?.avatar || roomData.coverImage || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
            gender: currentUser?.gender,
            level: currentUser?.level,
            equippedFrame: currentUser?.equippedFrameAsset || currentUser?.equippedFrame || null,
            equippedFrameAsset: currentUser?.equippedFrameAsset || null,
            equippedEntry: currentUser?.equippedEntryAsset || currentUser?.equippedEntry || null,
            equippedEntryAsset: currentUser?.equippedEntryAsset || null,
            equippedVehicle: currentUser?.equippedVehicleAsset || currentUser?.equippedVehicle || null,
            equippedVehicleAsset: currentUser?.equippedVehicleAsset || null,
            equippedTassel: currentUser?.equippedTasselAsset || currentUser?.equippedTassel || null,
            equippedTasselAsset: currentUser?.equippedTasselAsset || null,
            equippedEntrance: currentUser?.equippedEntranceAsset || currentUser?.equippedEntrance || null,
            equippedEntranceAsset: currentUser?.equippedEntranceAsset || null,
            wealthLevel: currentUser?.wealthLevel ?? currentUser?.level ?? 1,
            nameEffect: currentUser?.nameEffect || null,
          },
          isHost: actuallyOwner,
          customSeats,
          roomTitle: roomData.title,
          supportsSpeechActivity: true,
          stealth: Boolean(currentUser?.officialPowers?.ghostSettings?.stealthEnabled),
          hideEntryAndFrame: Boolean(currentUser?.officialPowers?.ghostSettings?.hideEntryAndFrame || currentUser?.officialPowers?.ghostSettings?.stealthEnabled),
        });

        scheduleDeferredAgoraInit();
        sock.emit('voice_room:subscribe_gifts', { roomId });
        InAppReviewService.recordRoomJoined(roomId, currentUserId);
      } else {
        scheduleDeferredAgoraInit();
      }
    } catch (err) {
      console.warn('VoiceRoom socket initialization error:', err);
      scheduleDeferredAgoraInit();
    }
  };

  // Take or Change Seat with Real-Time Broadcast
  const takeSeat = async (newSeatIndex, currentUser) => {
    const targetSeat = seats.find((s) => s.seatIndex === newSeatIndex);
    if (targetSeat?.isLocked) {
      AlertService.show('Seat Locked', 'This seat is locked by the host', 'warning');
      return false;
    }

    try {
      const granted = await requestMicrophonePermission();
      if (!granted) {
        AlertService.show('Microphone permission needed', 'Allow microphone access in Settings to speak in the room.', 'warning');
        return false;
      }
    } catch (permErr) {
      console.warn('Microphone permission check on take seat:', permErr?.message || permErr);
      return false;
    }

    const currentUserId = currentUser?.userId ? String(currentUser.userId) : (currentUser?._id || currentUser?.id ? String(currentUser._id || currentUser.id) : null);
    if (!currentUserId) {
      AlertService.show('Seat unavailable', 'Could not identify your account.', 'error');
      return false;
    }
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (!sock || !sock.connected || !roomId) {
      if (sock && !sock.connected) {
        try { sock.connect(); } catch (_) {}
      }
      AlertService.show('Seat unavailable', 'Connecting to the room... Please try again in a moment.', 'warning');
      return false;
    }
    const optimisticSeatUser = {
      id: currentUser?._id || currentUser?.id || '',
      userId: currentUserId,
      name: currentUser?.name || 'You',
      image: currentUser?.image || currentUser?.avatar || '',
      avatar: currentUser?.image || currentUser?.avatar || 'https://api.yaroapp.in/uploads/avatars/male_default.webp',
      gender: currentUser?.gender,
      level: currentUser?.level,
      equippedFrame: currentUser?.equippedFrameAsset || currentUser?.equippedFrame || null,
      equippedFrameAsset: currentUser?.equippedFrameAsset || null,
      equippedTag: currentUser?.equippedTag || null,
      equippedTagAsset: currentUser?.equippedTagAsset || null,
      role: currentUser?.role || null,
      isSvip: Boolean(currentUser?.isSvip || currentUser?.equippedSvipId),
      svipLevel: currentUser?.svipLevel || (currentUser?.equippedSvipId ? 1 : null),
    };
    const activeMutedList = roomModerationRef.current?.mutedUsers || mutedUsers || [];
    const isSelfForceMuted = activeMutedList.some((id) =>
      String(id) === String(currentUserId) || normalizeRoomId(id) === normalizeRoomId(currentUserId)
    );
    const initialSeatMute = Boolean(newSeatIndex !== 0 || isSelfForceMuted);
    if (!targetSeat?.user) {
      setSeats((prev) =>
        prev.map((s) => {
          if (s.seatIndex === newSeatIndex) {
            return { ...s, user: { ...optimisticSeatUser, isCurrentUser: true }, isMuted: initialSeatMute };
          }
          if (s.user && String(s.user.userId || s.user.id || s.user._id || '') === String(currentUserId)) {
            return { ...s, user: null, isMuted: true };
          }
          return s;
        })
      );
      if (initialSeatMute) {
        setIsMuted(true);
        syncLocalMicState(true, true);
      }
    }
    sock.emit('voice_room:take_seat', {
        roomId,
        seatIndex: newSeatIndex,
        user: optimisticSeatUser,
      });

    return true;
  };

  // Lock single seat
  const lockSeat = (seatIndex) => {
    if (seatIndex === 0) return;
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    setSeats((prev) =>
      prev.map((s) => {
        if (s.seatIndex === seatIndex) {
          return { ...s, isLocked: true, user: null };
        }
        return s;
      })
    );
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:lock_seat', { roomId, seatIndex, isLocked: true });
    }
  };

  // Unlock single seat
  const unlockSeat = (seatIndex) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    setSeats((prev) =>
      prev.map((s) => {
        if (s.seatIndex === seatIndex) {
          return { ...s, isLocked: false };
        }
        return s;
      })
    );
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:lock_seat', { roomId, seatIndex, isLocked: false });
    }
  };

  // Toggle seat lock
  const toggleSeatLock = (seatIndex) => {
    const seat = seats.find((s) => s.seatIndex === seatIndex);
    if (!seat) return;
    if (seat.isLocked) {
      unlockSeat(seatIndex);
    } else {
      lockSeat(seatIndex);
    }
  };

  // Lock all guest seats
  const lockAllSeats = () => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    setSeats((prev) =>
      prev.map((s) => {
        if (s.seatIndex === 0) return s;
        return { ...s, isLocked: true, user: null };
      })
    );
    if (sock && roomId) {
      sock.emit('voice_room:lock_all_seats', { roomId, isLocked: true });
    }
  };

  // Unlock all guest seats
  const unlockAllSeats = () => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    setSeats((prev) =>
      prev.map((s) => {
        if (s.seatIndex === 0) return s;
        return { ...s, isLocked: false };
      })
    );
    if (sock && roomId) {
      sock.emit('voice_room:lock_all_seats', { roomId, isLocked: false });
    }
  };

  // Toggle lock all seats
  const toggleLockAllSeats = () => {
    const hasAnyUnlocked = seats.some((s) => s.seatIndex !== 0 && !s.isLocked);
    if (hasAnyUnlocked) {
      lockAllSeats();
    } else {
      unlockAllSeats();
    }
  };

  // Co-Host Live Seat Application
  const applyLiveSeat = async (seatIndex, user) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    const resolvedUser = user || currentUserRef.current;
    if (!sock || !roomId) {
      AlertService.show('Seat unavailable', 'The room connection is not ready. Please try again.', 'warning');
      return false;
    }
    try {
      const microphoneGranted = await requestMicrophonePermission();
      if (!microphoneGranted) {
        AlertService.show(
          'Microphone permission needed',
          'Allow microphone access before applying for a live seat so you can speak after approval.',
          'warning',
        );
        return false;
      }
    } catch (permissionError) {
      AlertService.show('Microphone unavailable', permissionError?.message || 'Could not request microphone access.', 'error');
      return false;
    }
    if (sock && roomId) {
      sock.emit('voice_room:apply_live_seat', {
        roomId,
        seatIndex,
        user: {
          userId: resolvedUser?.userId || resolvedUser?._id || resolvedUser?.id,
          name: resolvedUser?.name || 'Guest',
          image: resolvedUser?.image || resolvedUser?.avatar || '',
        },
      });
      return true;
    }
    return false;
  };

  // Owner Response to Live Seat Application
  const respondLiveRequest = (requestId, approved) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId && requestId) {
      sock.emit('voice_room:respond_live_request', {
        roomId,
        requestId,
        approved: Boolean(approved),
      });
      setPendingLiveRequests((prev) => prev.filter((r) => r.requestId !== requestId));
    }
  };

  // Vacate Seat
  const leaveSeat = (currentUser) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const currentUserId = currentUser?.userId
      ? String(currentUser.userId)
      : (currentUser?._id || currentUser?.id ? String(currentUser._id || currentUser.id) : null);
    const seatIdx = currentSeatIndexRef.current;

    setSeats((prev) =>
      prev.map((s) => {
        if (s.user && (s.user.isCurrentUser || String(s.user.userId) === String(currentUserId))) {
          return { ...s, user: null, isMuted: true };
        }
        return s;
      })
    );
    setCurrentSeatIndex(null);
    setIsMuted(true);
    syncLocalMicState(false, true);

    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:leave_seat', {
        roomId,
        seatIndex: seatIdx,
        user: { userId: currentUserId, name: currentUser?.name || 'You' },
      });
      scheduleAgoraAuthorizationRefresh();
    }
  };

  // Minimize (Keep in Floating Mode)
  const minimizeRoom = () => {
    setIsMinimized(true);
    setLastReaction(null);
    setActiveEntryEffect(null);
    try {
      if (navigationRef && typeof navigationRef.isReady === 'function' && navigationRef.isReady()) {
        if (navigationRef.canGoBack && navigationRef.canGoBack()) {
          navigationRef.goBack();
        } else {
          navigationRef.navigate('MainTabs');
        }
      } else if (typeof navigate === 'function') {
        navigate('MainTabs');
      }
    } catch (navErr) {
      console.warn('Navigation minimize error:', navErr);
    }
  };

  // Maximize (Restore from Floating Mode)
  const maximizeRoom = () => {
    const targetRoom = activeRoomRef.current || activeRoom;
    if (targetRoom) {
      const roomId = targetRoom.id || targetRoom.roomId || targetRoom._id;
      const roomParams = { room: targetRoom, roomId, isPinVerified: true };
      try {
        navigateToVoiceRoom(roomParams);
      } catch (navErr) {
        console.warn('Navigation maximize error:', navErr);
      }
    }
    setIsMinimized(false);
  };

  // Leave completely
  const leaveRoom = (currentUser, { navigateBack = true } = {}) => {
    const leavingSeatIndex = currentSeatIndexRef.current;
    // Invalidate pending permission/token requests and delayed retries before teardown.
    roomSessionRef.current += 1;
    agoraInitSessionRef.current = null;
    if (agoraRetryTimerRef.current) {
      clearTimeout(agoraRetryTimerRef.current);
      agoraRetryTimerRef.current = null;
    }
    if (agoraAuthRefreshTimerRef.current) {
      clearTimeout(agoraAuthRefreshTimerRef.current);
      agoraAuthRefreshTimerRef.current = null;
    }
    agoraAuthRefreshQueuedRef.current = false;
    agoraAuthForceRejoinQueuedRef.current = false;
    agoraPublisherAuthorizedRef.current = false;
    agoraCredentialsRef.current = null;
    if (musicSwitchTimerRef.current) {
      clearTimeout(musicSwitchTimerRef.current);
      musicSwitchTimerRef.current = null;
    }
    musicSwitchRequestRef.current += 1;
    musicIntentRef.current = "stopped";
    clearTimeout(musicLoadTimeoutRef.current);
    musicFailureHandlerRef.current = null;
    setIsMusicLoading(false);
    musicSelectionRef.current = null;
    isSwitchingTrackRef.current = false;
    musicEnhanceRequestRef.current += 1;
    musicEnhanceHandlerRef.current = null;
    musicPendingEnhancementRef.current = null;
    musicEnhancedRef.current = false;
    setMusicEnhancementStatus(null);
    NativeModules.MusicAudioProcessor?.cancel?.();
    if (volumeThrottleTimerRef.current) {
      clearTimeout(volumeThrottleTimerRef.current);
      volumeThrottleTimerRef.current = null;
    }
    desiredLocalAudioRef.current = { isOnSeat: false, isMuted: true };
    roomModerationRef.current = { mutedUsers: [], isGlobalRoomManager: false };
    isMutedRef.current = true;
    currentSeatIndexRef.current = null;

    try {
      InCallManager.setKeepScreenOn(false);
      InCallManager.stop();
    } catch (_) {}

    const engine = agoraEngineRef.current;
    agoraEngineRef.current = null;
    if (engine) {
      teardownAgoraEngine(engine);
    }
    void teardownAstitvaRoom();
    hasSeatSnapshotRef.current = false;
    ghostSpeakerFirstSeenRef.current.clear();
    suppressedRemoteUidsRef.current.clear();
    setAgoraStatus('disconnected');
    setAgoraErrorMessage(null);

    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    const resolvedCurrentUser = currentUser || currentUserRef.current;
    const userPayload = {
      userId: resolvedCurrentUser?.userId || resolvedCurrentUser?._id || resolvedCurrentUser?.id || 'guest',
      name: resolvedCurrentUser?.name || 'User',
    };

    if (sock && roomId) {
      if (leavingSeatIndex !== null) {
        sock.emit('voice_room:leave_seat', {
          roomId,
          seatIndex: leavingSeatIndex,
          user: userPayload,
        });
      }

      sock.emit('voice_room:leave', {
        roomId,
        user: userPayload,
      });
      detachSocketListeners(sock);
      socketRef.current = null;
    }
    if (roomId) {
      InAppReviewService.recordRoomExited(roomId, userPayload.userId);
    }
    activeRoomIdRef.current = null;
    setActiveRoom(null);
    roomMemberIdsRef.current.clear();
    hasRoomMemberSnapshotRef.current = false;
    hasPlayedSelfEntranceRef.current = false;
    setMutedUsers([]);
    if (roomModerationRef.current) {
      roomModerationRef.current.mutedUsers = [];
    }
    setLocallyMutedUsers([]);
    setIsMinimized(false);
    setCurrentSeatIndex(null);
    setIsMuted(true);
    setIsOwner(false);
    setIsGlobalRoomManager(false);
    setRoomOfficialPowers(null);
    if (roomModerationRef.current) roomModerationRef.current.officialPowers = null;
    setSeats([]);
    setOnlineUsers([]);
    setOnlineCount(0);
    setChatMessages([]);
    setAdmins([]);
    setBannedChatUsers([]);
    setMutedUsers([]);
    setLocallyMutedUsers([]);
    hasPlayedSelfEntranceRef.current = false;
    setMutedUsers([]);
    if (roomModerationRef.current) {
      roomModerationRef.current.mutedUsers = [];
    }
    setLocallyMutedUsers([]);
    setActiveEntryEffect(null);
    setActiveVipEntry(null);
    setLastReaction(null);
    recentEntryUsersRef.current?.clear?.();
    seenJoinEventsRef.current?.clear?.();
    recentJoinUsersRef.current?.clear?.();
    setIsMusicPlaying(false);
    setCurrentTrack(null);
    if (!navigateBack) return;
    try {
      if (navigationRef && typeof navigationRef.isReady === 'function' && navigationRef.isReady()) {
        if (navigationRef.canGoBack && navigationRef.canGoBack()) {
          navigationRef.goBack();
        } else {
          navigationRef.navigate('MainTabs');
        }
      } else if (typeof navigate === 'function') {
        navigate('MainTabs');
      }
    } catch (navErr) {
      console.warn('Navigation leave error:', navErr);
    }
  };
  leaveRoomRef.current = leaveRoom;

  useEffect(() => {
    const cleanOnAuthEnd = () => {
      if (activeRoomIdRef.current || agoraEngineRef.current) {
        leaveRoomRef.current?.(currentUserRef.current, { navigateBack: false });
      }
    };
    const logoutSub = DeviceEventEmitter.addListener('auth:logout', cleanOnAuthEnd);
    const expiredSub = DeviceEventEmitter.addListener(AUTH_SESSION_EXPIRED_EVENT, cleanOnAuthEnd);
    return () => {
      logoutSub.remove();
      expiredSub.remove();
      cleanOnAuthEnd();
    };
  }, []);

  // Toggle Mute
  const toggleMic = (currentUser) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const seatIdx = currentSeatIndexRef.current;
    if (seatIdx === null || seatIdx === undefined) return;
    const actor = currentUser || currentUserRef.current;
    const actorIds = [actor?.userId, actor?._id, actor?.id].filter(Boolean).map(String);
    const activeMutedList = Array.from(new Set([...(mutedUsers || []), ...((roomModerationRef.current?.mutedUsers) || [])].map(String)));
    const isForceMuted = actorIds.length > 0 && activeMutedList.some((id) =>
      actorIds.some((aid) => aid === String(id) || normalizeRoomId(aid) === normalizeRoomId(id))
    );
    if (isForceMuted && isMutedRef.current) {
      setIsMuted(true);
      syncLocalMicState(true, true);
      AlertService.show('Mic Locked', 'Host or Official Moderator has muted your mic. You cannot unmute until they open it.', 'warning');
      return;
    }

    const next = !isMutedRef.current;
    if (roomId) {
      explicitMicMuteByRoom.set(normalizeRoomId(roomId), next);
    }
    setIsMuted(next);
    syncLocalMicState(true, next);
    setSeats((seatList) => seatList.map((s) =>
      s.seatIndex === seatIdx && s.user ? { ...s, isMuted: next } : s
    ));
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:mute_seat', { roomId, seatIndex: seatIdx, isMuted: next });
    }
  };

  // Send real-time chat message via socket
  const broadcastChatMessage = (msg, extraBubble = null) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId && msg) {
      const enrichedMsg = {
        ...msg,
        chatBubble: extraBubble || msg.chatBubble || currentUserRef.current?.equippedChatBubbleAsset || currentUserRef.current?.equippedChatBubble || null,
        chatBubbleId: msg.chatBubbleId || currentUserRef.current?.equippedChatBubble || null,
      };
      if (msg.isBullet) {
        return new Promise((resolve, reject) => {
          sock.timeout(15000).emit('voice_room:send_chat', { roomId, message: enrichedMsg }, (error, response) => {
            if (error) { reject(new Error('Message confirmation timed out. Retry to check the same message without paying twice.')); return; }
            if (!response?.success) { reject(new Error(response?.message || 'Could not send bullet message')); return; }
            if (!Number.isFinite(response.diamonds) || response.chargedDiamonds === undefined) {
              reject(new Error('Bullet billing is unavailable. Please try again after the server update.')); return;
            }
            resolve(response);
          });
        });
      }
      sock.emit('voice_room:send_chat', { roomId, message: enrichedMsg });
    }
    if (msg?.isBullet) return Promise.reject(new Error('Connect to the room before sending a bullet message'));
  };

  // Update Room Theme (Owner Only - updates real time for all users)
  const updateRoomTheme = (theme) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (theme) {
      setCurrentRoomTheme(theme);
    }
    if (sock && roomId && theme) {
      const themeId = theme.itemId || theme.id || theme._id || 'default';
      sock.emit('voice_room:update_theme', {
        roomId,
        themeId,
        themeAsset: theme,
      });
    }
  };

  // Update Room Seat Skin (Owner Only - updates real time for all seats)
  const updateRoomSeatSkin = (seatSkin) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId && seatSkin) {
      const skinId = seatSkin.itemId || seatSkin.id || seatSkin._id;
      setCurrentSeatSkin(seatSkin);
      sock.emit('voice_room:update_seat_skin', {
        roomId,
        seatSkinId: skinId,
        seatSkinAsset: seatSkin,
      });
    }
  };

  // Update Room Seat Charm / Flower 🌸 Visibility (Tool toggle - updates real time)
  const updateSeatCharm = (visible) => {
    const nextVal = Boolean(visible);
    setShowSeatCharm(nextVal);
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:update_seat_charm', {
        roomId,
        showSeatCharm: nextVal,
      });
    }
  };

  // Send real-time reaction via socket
  const broadcastReaction = (emojiOrItem, optionsOrName, explicitSeatIndex = null) => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    const isObj = optionsOrName && typeof optionsOrName === 'object';
    const userName = isObj ? (optionsOrName.userName || optionsOrName.name || optionsOrName.user || 'Guest') : (optionsOrName || 'Guest');
    const resolvedUserId = isObj && (optionsOrName.userId || optionsOrName.id || optionsOrName._id)
      ? (optionsOrName.userId || optionsOrName.id || optionsOrName._id)
      : (currentUserRef.current?.userId || currentUserRef.current?.id || currentUserRef.current?._id);
    const seatIdx = isObj && optionsOrName.seatIndex !== undefined && optionsOrName.seatIndex !== null
      ? optionsOrName.seatIndex
      : (explicitSeatIndex !== null ? explicitSeatIndex : currentSeatIndexRef.current);

    const isEmojiObj = typeof emojiOrItem === 'object' && emojiOrItem !== null;
    const emojiVal = isEmojiObj ? (emojiOrItem.code || emojiOrItem.gifUrl || emojiOrItem.name || emojiOrItem.emoji) : emojiOrItem;
    const gifUrl = isEmojiObj ? (emojiOrItem.gifUrl || (typeof emojiOrItem.localGif === 'string' ? emojiOrItem.localGif : null)) : (isObj ? optionsOrName.gifUrl : null);
    const emojiName = isEmojiObj ? emojiOrItem.name : (isObj ? optionsOrName.name : null);

    if (sock?.connected && roomId && emojiVal) {
      const diceValue = isEmojiObj && emojiOrItem.diceValue !== undefined ? emojiOrItem.diceValue : undefined;
      const handResult = isEmojiObj && emojiOrItem.handResult !== undefined ? emojiOrItem.handResult : undefined;
      sock.emit('voice_room:reaction', {
        roomId,
        emoji: emojiVal,
        gifUrl,
        name: emojiName,
        ...(diceValue !== undefined ? { diceValue } : {}),
        ...(handResult !== undefined ? { handResult } : {}),
        emojiData: isEmojiObj
          ? {
              code: emojiOrItem.code,
              name: emojiOrItem.name,
              gifUrl: emojiOrItem.gifUrl,
              ...(diceValue !== undefined ? { diceValue } : {}),
              ...(handResult !== undefined ? { handResult } : {}),
            }
          : null,
        user: userName,
        userId: resolvedUserId,
        seatIndex: seatIdx,
      });
    }
  };

  // Clear Chat
  const clearChat = () => {
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (!roomId || !sock) {
      AlertService.show('Chat unavailable', 'The room connection is not ready. Please try again.', 'warning');
      return;
    }
    AlertService.show(
      'Clear room chat?',
      'This clears the messages currently shown to everyone in the room. Saved private and system messages are not affected.',
      'warning',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Clear chat', style: 'destructive', onPress: () => sock.emit('voice_room:clear_chat', { roomId }) },
      ],
    );
  };

  // Toggle Admin Status
  const toggleAdmin = (targetUserId, targetName) => {
    const targetId = String(targetUserId || '');
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (!targetId || !roomId || !sock) return;
    sock.emit('voice_room:toggle_admin', { roomId, targetUserId: targetId });
    AlertService.show('Room Admin', `${targetName || 'User'} admin access update sent.`, 'info');
  };

  // Toggle Chat Ban
  const toggleChatBan = (targetUserId, targetName) => {
    const targetId = String(targetUserId || '');
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (!targetId || !roomId || !sock) return;
    sock.emit('voice_room:toggle_chat_ban', { roomId, targetUserId: targetId });
    AlertService.show('Room Chat', `${targetName || 'User'} chat access update sent.`, 'info');
  };

  // Force Mute/Unmute Mic of user
  const toggleMuteUser = (targetUserId, targetName) => {
    const targetId = String(targetUserId || '');
    if (!targetId) return;
    const actorIds = [currentUserRef.current?.userId, currentUserRef.current?._id, currentUserRef.current?.id].filter(Boolean).map(String);
    const scoped = roomOfficialPowersRef.current || roomModerationRef.current?.officialPowers || currentUserRef.current?.officialPowers || {};
    const hasOfficialMute = Boolean(
      isGlobalRoomManager ||
      scoped?.isFullPower ||
      scoped?.isGlobalRoomManager ||
      scoped?.canMuteAnyUser
    );
    const isModerator = isOwner || admins.some((id) => actorIds.includes(String(id))) || hasOfficialMute;
    if (isModerator) {
      const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
      const sock = socketRef.current || getSocket();
      const targetSeat = seats.find((seat) => {
        if (!seat?.user) return false;
        const sIds = [seat.user.userId, seat.user.id, seat.user._id].filter(Boolean).map(String);
        return sIds.some((sid) => sid === targetId || normalizeRoomId(sid) === normalizeRoomId(targetId));
      });
      const targetAllIds = Array.from(new Set([
        targetId,
        targetSeat?.user?.userId,
        targetSeat?.user?.id,
        targetSeat?.user?._id,
      ].filter(Boolean).map(String)));
      const isCurrentlyMuted = targetSeat !== undefined
        ? Boolean(targetSeat.isMuted)
        : mutedUsers.some((id) => targetAllIds.some((tid) => String(id) === tid || normalizeRoomId(id) === normalizeRoomId(tid)));
      const nextMuted = !isCurrentlyMuted;

      setMutedUsers((prev) => nextMuted
        ? [...prev.filter((id) => !targetAllIds.some((tid) => String(id) === tid || normalizeRoomId(id) === normalizeRoomId(tid))), targetId]
        : prev.filter((id) => !targetAllIds.some((tid) => String(id) === tid || normalizeRoomId(id) === normalizeRoomId(tid)))
      );
      if (roomModerationRef.current) {
        roomModerationRef.current.mutedUsers = nextMuted
          ? [...(roomModerationRef.current.mutedUsers || []).filter((id) => !targetAllIds.some((tid) => String(id) === tid || normalizeRoomId(id) === normalizeRoomId(tid))), targetId]
          : (roomModerationRef.current.mutedUsers || []).filter((id) => !targetAllIds.some((tid) => String(id) === tid || normalizeRoomId(id) === normalizeRoomId(tid)));
      }

      // Also update the target seat if they are on mic
      if (targetSeat) {
        setSeats((prev) => prev.map((s) => s.seatIndex === targetSeat.seatIndex ? { ...s, isMuted: nextMuted } : s));
        if (sock && roomId) {
          sock.emit('voice_room:mute_seat', { roomId, seatIndex: targetSeat.seatIndex, isMuted: nextMuted });
        }
      }

      if (sock && roomId) {
        sock.emit('voice_room:toggle_user_mute', { roomId, targetUserId: targetId, isMuted: nextMuted });
      }
      AlertService.show('Moderation', `${targetName || 'User'} microphone is now ${nextMuted ? 'locked (admin mute)' : 'unmuted'}.`, 'info');
      return;
    }

    AlertService.show('Permission Denied', 'Only the room owner or room admin can mute or unmute other users.', 'warning');
  };

  // Remove from seat to audience (stays in room, can take seat again)
  const removeFromSeat = (targetUserId, targetName) => {
    setSeats((prev) =>
      prev.map((s) => {
        if (s.user && (String(s.user.userId) === String(targetUserId) || String(s.user._id) === String(targetUserId) || String(s.user.id) === String(targetUserId))) {
          return { ...s, user: null, isMuted: true };
        }
        return s;
      })
    );
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:kick_from_seat', { roomId, targetUserId, targetName });
    }
    AlertService.show('Moved to Audience', `${targetName} was moved to audience`, 'info');
  };

  // Kick from seat (alias for removeFromSeat)
  const kickFromSeat = removeFromSeat;

  // Kick from room with 24 Hours Ban (user cannot re-join for 24 hours)
  const kickFromRoom24h = (targetUserId, targetName) => {
    setSeats((prev) =>
      prev.map((s) => {
        if (s.user && (String(s.user.userId) === String(targetUserId) || String(s.user._id) === String(targetUserId) || String(s.user.id) === String(targetUserId))) {
          return { ...s, user: null, isMuted: true };
        }
        return s;
      })
    );
    setOnlineUsers((prev) => prev.filter((u) => String(u.userId) !== String(targetUserId)));
    setChatMessages((prev) => [
      ...prev,
      { id: 'kick-' + Date.now(), type: 'system', text: `🚫 ${targetName} was kicked from the room by Administrator (24 Hours Ban).` },
    ]);

    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:kick_user', { roomId, targetUserId, targetName, ban24h: true });
    }
    AlertService.show('Kicked (24h Ban)', `${targetName} has been kicked and banned for 24 hours`, 'error');
  };

  const kickFromRoom = kickFromRoom24h;

  // Assign or remove Co-Host seat (Seat 1) by Owner or Official ID
  const assignCoHost = (targetUserId, targetName, seatIndex = 1) => {
    const targetId = String(targetUserId || '');
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (!targetId || !roomId || !sock) return;
    sock.emit('voice_room:assign_cohost', { roomId, targetUserId: targetId, seatIndex });
    AlertService.show('Co-Host Seat', `${targetName || 'User'} co-host seat update sent.`, 'info');
  };

  // Update room settings (title, cover, about, seats, lock)
  const updateRoomDetails = (updatedData) => {
    setActiveRoom((prev) => ({ ...prev, ...updatedData }));
    const roomId = activeRoomIdRef.current || activeRoom?.id || activeRoom?.roomId;
    const sock = socketRef.current || getSocket();
    if (sock && roomId) {
      sock.emit('voice_room:update_details', {
        roomId,
        ...updatedData,
      });
    }

  };

  const contextValue = useMemo(
    () => ({
      activeRoom,
      isMinimized,
      setIsMinimized,
      isMuted,
      currentSeatIndex,
      isOwner,
      isGlobalRoomManager,
      roomOfficialPowers,
      admins,
      bannedChatUsers,
      mutedUsers,
      locallyMutedUsers,
      seatCount,
      seats,
      pendingLiveRequests,
      lastReaction,
      onlineCount,
      onlineUsers,
      joinedNotification,
      setJoinedNotification,
      activeEntryEffect,
      setActiveEntryEffect,
      activeVipEntry,
      setActiveVipEntry,
      chatMessages,
      enterRoom,
      updateRoomDetails,
      takeSeat,
      leaveSeat,
      applyLiveSeat,
      respondLiveRequest,
      minimizeRoom,
      maximizeRoom,
      leaveRoom,
      toggleMic,
      clearChat,
      toggleAdmin,
      toggleChatBan,
      toggleMuteUser,
      kickFromSeat,
      removeFromSeat,
      kickFromRoom,
      kickFromRoom24h,
      assignCoHost,
      setChatMessages,
      lockSeat,
      unlockSeat,
      toggleSeatLock,
      lockAllSeats,
      unlockAllSeats,
      toggleLockAllSeats,
      broadcastChatMessage,
      broadcastReaction,
      agoraStatus,
      agoraErrorMessage,
      isMusicPlaying,
      isMusicLoading,
      musicEnhancementStatus,
      getMusicProgress,
      seekMusicMixing,
      currentTrack,
      musicVolume,
      bassLevel,
      micVolume,
      speakerphoneEnabled,
      startMusicMixing,
      pauseMusicMixing,
      resumeMusicMixing,
      stopMusicMixing,
      setMusicVolume,
      setBassLevel,
      registerOnSongEnded,
      setMicVolume,
      setSpeakerphoneEnabled,
      setRoomSeatCount,
      currentRoomTheme,
      currentSeatSkin,
      updateRoomTheme,
      updateRoomSeatSkin,
      showSeatCharm,
      setShowSeatCharm,
      updateSeatCharm,
    }),
    [
      activeRoom,
      isMinimized,
      isMuted,
      currentSeatIndex,
      isOwner,
      isGlobalRoomManager,
      roomOfficialPowers,
      admins,
      bannedChatUsers,
      mutedUsers,
      locallyMutedUsers,
      seatCount,
      seats,
      pendingLiveRequests,
      lastReaction,
      onlineCount,
      onlineUsers,
      joinedNotification,
      activeEntryEffect,
      activeVipEntry,
      chatMessages,
      agoraStatus,
      agoraErrorMessage,
      isMusicPlaying,
      isMusicLoading,
      musicEnhancementStatus,
      currentTrack,
      musicVolume,
      bassLevel,
      micVolume,
      speakerphoneEnabled,
      currentRoomTheme,
      currentSeatSkin,
      showSeatCharm,
    ]
  );

  return (
    <VoiceRoomContext.Provider value={contextValue}>
      <VoiceRoomSpeakingContext.Provider value={speakingSeatIndices}>
        {children}
        {yaroMusicUri ? (
          <Video
            ref={yaroMusicRef}
            source={{ uri: yaroMusicUri }}
            paused={!isMusicPlaying}
            volume={Math.max(0, Math.min(1, (Number(musicVolume) || 80) / 100))}
            playInBackground
            ignoreSilentSwitch="ignore"
            mixWithOthers="mix"
            audioOnly
            style={{ width: 0, height: 0, position: 'absolute' }}
            onLoad={() => {
              setIsMusicLoading(false);
              if (musicIntentRef.current !== 'paused') {
                setIsMusicPlaying(true);
              }
            }}
            onEnd={() => {
              if (musicIntentRef.current !== 'playing') {
                setIsMusicPlaying(false);
                setIsMusicLoading(false);
                return;
              }
              setIsMusicPlaying(false);
              setIsMusicLoading(false);
              if (onSongEndedCallbackRef.current) {
                onSongEndedCallbackRef.current();
              } else {
                setYaroMusicUri(null);
              }
            }}
            onError={(e) => {
              console.warn('[YARO_RTC Music ExoPlayer]', e?.error || e);
              if (yaroMusicFallbackUri && yaroMusicFallbackUri !== yaroMusicUri) {
                const fb = yaroMusicFallbackUri;
                setYaroMusicFallbackUri(null);
                setYaroMusicUri(fb);
                return;
              }
              setIsMusicLoading(false);
              setIsMusicPlaying(false);
              setYaroMusicUri(null);
              AlertService.show('Music unavailable', 'Could not play this audio track. Please try another song.', 'warning');
            }}
          />
        ) : null}
      </VoiceRoomSpeakingContext.Provider>
    </VoiceRoomContext.Provider>
  );
};

export { useVoiceRoomSpeaking };

export const useVoiceRoom = () => {
  const context = useContext(VoiceRoomContext);
  if (!context) {
    throw new Error('useVoiceRoom must be used within a VoiceRoomProvider');
  }
  return context;
};
