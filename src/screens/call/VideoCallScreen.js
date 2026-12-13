import React, { useState, useEffect, useRef, useContext, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  Dimensions,
  StatusBar,
  Alert,
  ActivityIndicator,
  Linking,
  PermissionsAndroid,
  Platform,
  FlatList,
  Animated,
  AppState,
  BackHandler,
  NativeModules,
  DeviceEventEmitter,
} from 'react-native';
import { useNavigation, useRoute, CommonActions, StackActions } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import VideoCallSafetyModal from '../../components/call/VideoCallSafetyModal';
import VideoCallGiftModal from '../../components/call/VideoCallGiftModal';
import InCallManager from 'react-native-incall-manager';
import {
  createAgoraRtcEngine,
  ChannelProfileType,
  ClientRoleType,
  RtcSurfaceView,
  RtcTextureView,
  RenderModeType,
  VideoSourceType,
} from 'react-native-agora';
import { AuthContext } from '../../context/AuthProvider';
import { useCall } from '../../context/CallContext';
import { useVoiceRoom } from '../../context/VoiceRoomContext';
import { apiUtil } from '../../utils/apiUtil';
import { getSocket } from '../../sockets';
import { getUserAvatar } from '../../utils/avatarUtil';
import { getRoleAgoraCredentials } from '../../utils/callValidation';
import { AlertService } from '../../utils/AlertService';
import { AgoraClientService } from '../../services/agoraService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { resolveGiftVisual } from '../../components/gift/giftMediaUtils';
import GiftMedia from '../../components/GiftMedia';
import { FloatingCallBridge } from '../../services/FloatingCallBridge';
import { useAdaptiveSelector } from '../../performance/adaptiveRuntime';
import { getAdaptiveVideoConfig, shouldReduceVideoForQuality } from '../../utils/adaptiveVideoConfig';

const { width, height } = Dimensions.get('window');
const VideoRenderer = RtcSurfaceView;
const QUANTITIES = [1, 5, 10, 52, 99, 520];
const selectPerformanceProfile = runtime => runtime.profile;

export default function VideoCallScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);
  const performanceProfile = useAdaptiveSelector(selectPerformanceProfile);
  const performanceProfileRef = useRef(performanceProfile);
  performanceProfileRef.current = performanceProfile;
  const { user, fetchUserProfile } = useContext(AuthContext);
  const { clearCall, setActiveCall } = useCall();
  const { activeRoom, leaveRoom } = useVoiceRoom();

  const {
    channelName = '',
    transactionId = '',
    name = 'Host',
    image = '',
    gender,
    agora: rawAgora,
    isCaller = false,
    maxMinutes = 15,
  } = route.params || {};

  const agora = useMemo(() => {
    if (typeof rawAgora === 'string') {
      try { return JSON.parse(rawAgora) || {}; } catch (_) { return {}; }
    }
    return rawAgora || {};
  }, [rawAgora]);

  const partnerId =
    route.params?.hostId ||
    route.params?.userId ||
    route.params?.callerId ||
    route.params?.host?._id ||
    route.params?.meethiId ||
    '';
  const myId = user?.userId || user?.meethiId || user?.id || '';

  // Call States
  const [callDuration, setCallDuration] = useState(0);
  const [isCameraOn, setIsCameraOn] = useState(true);
  const [hasCameraPermission, setHasCameraPermission] = useState(Platform.OS !== 'android');
  const [isMuted, setIsMuted] = useState(false);
  const [isSpeakerOn, setIsSpeakerOn] = useState(true);
  const [isFrontCamera, setIsFrontCamera] = useState(true);
  const [remoteUid, setRemoteUid] = useState(null);
  const [isChannelJoined, setIsChannelJoined] = useState(false);
  const [remoteVideoActive, setRemoteVideoActive] = useState(true);
  const [isEngineReady, setIsEngineReady] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const minimizedRef = useRef(false);
  const callActionsRef = useRef({});

  // Gift States
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [gifts, setGifts] = useState([]);
  const [loadingGifts, setLoadingGifts] = useState(false);
  const [activeTab, setActiveTab] = useState('Popular');
  const [selectedGift, setSelectedGift] = useState(null);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [showQtyPicker, setShowQtyPicker] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [activeGiftBanner, setActiveGiftBanner] = useState(null);

  // Safety Controls
  const [safetyModalVisible, setSafetyModalVisible] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate behavior');
  const [reportDetails, setReportDetails] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  const agoraEngineRef = useRef(null);
  const videoNetworkLimitedRef = useRef(false);
  const videoQualityRecoverySamplesRef = useRef(0);
  const videoEncoderModeRef = useRef('normal');
  const timerRef = useRef(null);
  const isLeavingRef = useRef(false);
  const giftBannerTimerRef = useRef(null);

  const applyAdaptiveVideoMode = useCallback(() => {
    const engine = agoraEngineRef.current;
    if (!engine) return;
    const nextMode = videoNetworkLimitedRef.current || performanceProfileRef.current !== 'high' ? 'reduced' : 'normal';
    if (videoEncoderModeRef.current === nextMode) return;
    try {
      const result = engine.setVideoEncoderConfiguration(getAdaptiveVideoConfig(nextMode));
      if (typeof result === 'number' && result < 0) return;
      videoEncoderModeRef.current = nextMode;
    } catch (error) {
      console.warn('[VideoCall] Could not adapt encoder profile:', error?.message || error);
    }
  }, []);

  useEffect(() => { applyAdaptiveVideoMode(); }, [applyAdaptiveVideoMode, performanceProfile]);

  // Timer: starts once remoteUid is connected
  useEffect(() => {
    if (!remoteUid) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [remoteUid]);

  const formatTime = (secs) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // Socket: remote call ended & incoming gifts during video call
  useEffect(() => {
    const sock = getSocket();
    if (!sock) return;

    const onCallEnded = (payload) => {
      if (!payload || !payload.transactionId || payload.transactionId === transactionId) {
        console.log('📞 Remote ended video call via socket');
        handleEndCall();
      }
    };

    const onGiftReceived = (payload) => {
      if (String(payload?.callId || '') !== String(transactionId)) return;
      console.log('🎁 In-call gift received:', payload);
      const giftData = payload?.gift || payload;
      setActiveGiftBanner({
        senderName: payload?.senderName || payload?.sender?.name || name || 'Partner',
        giftName: giftData?.name || 'Gift',
        giftImage: giftData?.image || giftData?.iconUrl || '',
        quantity: payload?.quantity || 1,
      });
      if (giftBannerTimerRef.current) clearTimeout(giftBannerTimerRef.current);
      giftBannerTimerRef.current = setTimeout(() => {
        setActiveGiftBanner(null);
      }, 3500);
    };

    sock.on('callEnded', onCallEnded);
    sock.on('endCall', onCallEnded);
    sock.on('giftReceived', onGiftReceived);
    sock.on('gift:received', onGiftReceived);
    sock.on('callGift', onGiftReceived);

    return () => {
      sock.off('callEnded', onCallEnded);
      sock.off('endCall', onCallEnded);
      sock.off('giftReceived', onGiftReceived);
      sock.off('gift:received', onGiftReceived);
      sock.off('callGift', onGiftReceived);
    };
  }, [transactionId, name]);

  // Dynamic Categories for Gifts
  const categories = useMemo(() => {
    const cats = gifts
      .map((g) => (typeof g.category === 'string' ? g.category.trim() : g.category?.name?.trim()))
      .filter((name) => name && !['all', 'popular'].includes(name.toLowerCase()));
    return ['Popular', ...Array.from(new Set(cats))];
  }, [gifts]);

  const filteredGifts = useMemo(() => {
    if (!activeTab || ['all', 'popular'].includes(activeTab.toLowerCase())) return gifts;
    return gifts.filter((g) => {
      const c = typeof g.category === 'string' ? g.category : g.category?.name || '';
      return c.toLowerCase() === activeTab.toLowerCase();
    });
  }, [activeTab, gifts]);

  const fetchGifts = async () => {
    setLoadingGifts(true);
    try {
      const res = await apiUtil.get('/gifts');
      if (res.data?.success) {
        setGifts(Array.isArray(res.data.data) ? res.data.data : []);
      } else {
        setGifts([]);
      }
    } catch (err) {
      console.log('Error fetching gifts:', err?.message);
      setGifts([]);
    } finally {
      setLoadingGifts(false);
    }
  };

  const openGiftModal = () => {
    setSelectedGift(null);
    setSelectedQuantity(1);
    setShowQtyPicker(false);
    setShowGiftModal(true);
    if (!gifts.length) {
      fetchGifts();
    }
  };

  const handleSendGift = async () => {
    if (!selectedGift) {
      AlertService.show('Select a gift', 'Please tap on a gift to select it.', 'info');
      return;
    }
    const costPerUnit = Number(selectedGift.price ?? selectedGift.cost ?? selectedGift.priceCoins ?? selectedGift.priceDiamonds ?? 0);
    const totalCost = costPerUnit * selectedQuantity;
    const balance = Number(user?.coins || 0);

    if (balance < totalCost) {
      Alert.alert(
        'Insufficient Coins',
        `You need ${totalCost.toLocaleString()} Coins to send this gift. Your balance is ${balance.toLocaleString()} Coins.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Recharge',
            onPress: () => {
              setShowGiftModal(false);
              navigation.navigate('Recharge');
            },
          },
        ]
      );
      return;
    }

    try {
      if (!partnerId) {
        AlertService.show('Gift unavailable', 'Call participant details are missing. End and restart this call.', 'error');
        return;
      }
      setSendingGift(true);
      const res = await apiUtil.post('/gifts/send', {
        requestId: `vg_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
        giftId: selectedGift._id || selectedGift.id,
        quantity: selectedQuantity,
        receiverId: partnerId,
        receiverIds: partnerId ? [partnerId] : [],
        callId: transactionId,
        currency: 'COINS',
      });

      if (res.data?.success) {
        fetchUserProfile?.();
        const visual = resolveGiftVisual(selectedGift);
        setActiveGiftBanner({
          senderName: 'You',
          giftName: selectedGift.name,
          giftImage: visual.giftImage,
          giftIcon: visual.giftIcon,
          quantity: selectedQuantity,
        });
        if (giftBannerTimerRef.current) clearTimeout(giftBannerTimerRef.current);
        giftBannerTimerRef.current = setTimeout(() => {
          setActiveGiftBanner(null);
        }, 3500);

        setShowGiftModal(false);
        setSelectedGift(null);
        setSelectedQuantity(1);
      } else {
        AlertService.show('Gift failed', res.data?.message || 'Could not send gift', 'error');
      }
    } catch (err) {
      AlertService.show('Failed', err.response?.data?.message || err.message || 'Could not send gift', 'error');
    } finally {
      setSendingGift(false);
    }
  };

  // Initialize Agora Video Engine
  useEffect(() => {
    let engine = null;
    let cancelled = false;

    const setupVideoCall = async () => {
      try {
        let cameraGranted = true;
        if (Platform.OS === 'android') {
          const granted = await PermissionsAndroid.requestMultiple([
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ]);
          cameraGranted = granted[PermissionsAndroid.PERMISSIONS.CAMERA] === PermissionsAndroid.RESULTS.GRANTED;
          const audioGranted = granted[PermissionsAndroid.PERMISSIONS.RECORD_AUDIO] === PermissionsAndroid.RESULTS.GRANTED;
          if (cancelled || isLeavingRef.current) return;
          setHasCameraPermission(cameraGranted);
          if (!cameraGranted) {
            setIsCameraOn(false);
            console.warn('⚠️ Camera permission not granted:', granted);
            Alert.alert(
              'Camera Permission Needed',
              'Allow camera access in Settings, then end and restart the call to enable video. Audio can continue meanwhile.',
              [
                { text: 'Continue Audio Call', style: 'cancel' },
                { text: 'Open Settings', onPress: () => Linking.openSettings() },
              ]
            );
          }
          if (!audioGranted) {
            throw new Error('Microphone permission is required for this call.');
          }
        }

        if (cancelled || isLeavingRef.current) return;
        if (!channelName || !getRoleAgoraCredentials(agora, isCaller)) {
          throw new Error('Call connection details are unavailable.');
        }
        if (activeRoom) leaveRoom(user, { navigateBack: false });
        InCallManager.start({ media: 'video', auto: true });
        InCallManager.setSpeakerphoneOn(true);

        const creds = getRoleAgoraCredentials(agora, isCaller);
        const appId = creds?.appId || agora?.appId || AgoraClientService.getAppId();
        const token = creds?.token || (isCaller ? agora?.callerToken : agora?.hostToken) || agora?.token || '';
        const uid = creds?.uid !== undefined ? creds.uid : (isCaller ? agora?.callerAgoraUid : agora?.hostAgoraUid) || 0;

        console.log('🎥 Initializing Agora Video:', { appId, channelName, uid, hasToken: !!token });

        const prep = AgoraClientService.prepareEngineForAppId(appId, createAgoraRtcEngine);
        engine = prep.engine;
        agoraEngineRef.current = engine;
        videoEncoderModeRef.current = 'normal';

        engine.initialize({ appId });
        engine.enableVideo();
        engine.enableAudio();
        engine.setChannelProfile(ChannelProfileType.ChannelProfileCommunication);
        engine.setClientRole(ClientRoleType.ClientRoleBroadcaster);
        engine.enableLocalVideo(cameraGranted);
        engine.enableLocalAudio(true);
        engine.muteLocalVideoStream(!cameraGranted);
        engine.muteLocalAudioStream(false);
        engine.muteAllRemoteVideoStreams(false);
        engine.muteAllRemoteAudioStreams(false);
        applyAdaptiveVideoMode();
        engine.setDefaultAudioRouteToSpeakerphone(true);
        engine.setEnableSpeakerphone(true);
        engine.adjustPlaybackSignalVolume(150);
        engine.adjustRecordingSignalVolume(100);
        if (cameraGranted) {
          engine.startPreview(VideoSourceType.VideoSourceCameraPrimary);
        }
        setIsEngineReady(true);

        engine.registerEventHandler({
          onJoinChannelSuccess: (connection, elapsed) => {
            console.log('✅ Video call channel joined:', connection.channelId, 'uid:', connection.localUid);
            setIsChannelJoined(true);
            try {
              engine.muteLocalVideoStream(!cameraGranted);
              engine.muteLocalAudioStream(false);
              engine.muteAllRemoteVideoStreams(false);
              engine.muteAllRemoteAudioStreams(false);
              engine.setDefaultAudioRouteToSpeakerphone(true);
              engine.setEnableSpeakerphone(true);
              engine.adjustPlaybackSignalVolume(150);
              engine.adjustRecordingSignalVolume(100);
            } catch (_) {}
          },
          onUserJoined: (connection, u, elapsed) => {
            console.log('👤 Remote user joined video:', u);
            setRemoteUid(u);
            setRemoteVideoActive(true);
          },
          onRemoteVideoStateChanged: (connection, u, state, reason, elapsed) => {
            console.log('🎥 Remote video state changed:', u, 'state:', state, 'reason:', reason);
            if (state === 1 || state === 2 || state === 3) {
              setRemoteUid(u);
              setRemoteVideoActive(true);
            } else if (state === 0 && reason === 5) {
              setRemoteVideoActive(false);
            }
          },
          onNetworkQuality: (_connection, remote, txQuality, rxQuality) => {
            if (remote !== 0 || isLeavingRef.current) return;
            if (shouldReduceVideoForQuality(txQuality) || Number(rxQuality) >= 4) {
              videoNetworkLimitedRef.current = true;
              videoQualityRecoverySamplesRef.current = 0;
              applyAdaptiveVideoMode();
              return;
            }
            if (Number(txQuality) > 0 && Number(txQuality) <= 2 && Number(rxQuality) > 0 && Number(rxQuality) <= 2) {
              videoQualityRecoverySamplesRef.current += 1;
              if (videoQualityRecoverySamplesRef.current >= 5) {
                videoNetworkLimitedRef.current = false;
                videoQualityRecoverySamplesRef.current = 0;
                applyAdaptiveVideoMode();
              }
            } else {
              videoQualityRecoverySamplesRef.current = 0;
            }
          },
          onUserMuteVideo: (connection, u, muted) => {
            console.log('👤 Remote muted video:', u, muted);
            setRemoteVideoActive(!muted);
          },
          onUserOffline: (connection, u, reason) => {
            console.log('👤 Remote user offline:', u);
            if (remoteUid && (u === remoteUid || !remoteUid)) {
              setRemoteUid(null);
              setTimeout(() => { if (!cancelled && !isLeavingRef.current) handleEndCall(); }, 1200);
            }
          },
          onError: (err, msg) => {
            console.log('⚠️ Agora video error:', err, msg);
          },
        });

        const joinResult = engine.joinChannel(token, channelName, uid, {
          clientRoleType: ClientRoleType.ClientRoleBroadcaster,
          publishCameraTrack: cameraGranted,
          publishMicrophoneTrack: true,
          autoSubscribeAudio: true,
          autoSubscribeVideo: true,
        });
        console.log('🎥 [VideoCall] joinResult code:', joinResult);
        if (typeof joinResult === 'number' && joinResult < 0 && joinResult !== -5 && joinResult !== -17) {
          throw new Error(`Call connection failed (code ${joinResult}).`);
        }
      } catch (err) {
        console.log('Agora video initialization failed:', err?.message);
        if (!cancelled && !isLeavingRef.current) {
          AlertService.show('Call unavailable', err?.message || 'Please try calling again.', 'error');
          handleEndCall();
        }
      }
    };

    setupVideoCall();

    return () => {
      cancelled = true;
      try {
        InCallManager.stop();
        if (engine && agoraEngineRef.current === engine) {
          agoraEngineRef.current = null;
          try { engine.stopPreview(); } catch (_) {}
          AgoraClientService.releaseEngine(engine);
        }
      } catch (_) {}
    };
  }, [agora, channelName, isCaller]);

  const toggleCamera = () => {
    if (!hasCameraPermission) {
      Alert.alert(
        'Camera Permission Needed',
        'Allow camera access in Settings, then end and restart the call to enable video.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Open Settings', onPress: () => Linking.openSettings() },
        ]
      );
      return;
    }

    const nextState = !isCameraOn;
    setIsCameraOn(nextState);
    if (agoraEngineRef.current) {
      agoraEngineRef.current.enableLocalVideo(nextState);
      agoraEngineRef.current.muteLocalVideoStream(!nextState);
      if (nextState) {
        agoraEngineRef.current.startPreview();
      } else {
        agoraEngineRef.current.stopPreview();
      }
    }
  };

  const toggleSwitchCamera = () => {
    setIsFrontCamera(!isFrontCamera);
    if (agoraEngineRef.current) {
      agoraEngineRef.current.switchCamera();
    }
  };

  const toggleMute = () => {
    const nextMute = !isMuted;
    setIsMuted(nextMute);
    if (agoraEngineRef.current) {
      agoraEngineRef.current.muteLocalAudioStream(nextMute);
    }
  };

  const toggleSpeaker = () => {
    const nextSpeaker = !isSpeakerOn;
    setIsSpeakerOn(nextSpeaker);
    InCallManager.setSpeakerphoneOn(nextSpeaker);
    if (agoraEngineRef.current) {
      agoraEngineRef.current.setEnableSpeakerphone(nextSpeaker);
    }
  };

  const handleEndCall = async () => {
    if (isLeavingRef.current) return;
    isLeavingRef.current = true;
    FloatingCallBridge.stopFloatingCall();
    NativeModules.CallPip?.setCallActive(false);
    clearCall();

    try {
      if (timerRef.current) clearInterval(timerRef.current);
      if (giftBannerTimerRef.current) clearTimeout(giftBannerTimerRef.current);
      InCallManager.stop();
      if (agoraEngineRef.current) {
        const engineToRelease = agoraEngineRef.current;
        agoraEngineRef.current = null;
        try { engineToRelease.stopPreview(); } catch (_) {}
        AgoraClientService.releaseEngine(engineToRelease);
      }

      if (transactionId) {
        getSocket()?.emit('endCall', { transactionId });
        await apiUtil.post('/call/end', { transactionId }).catch(() => null);
      }
    } catch (e) {
      console.log('End call cleanup notice:', e?.message);
    } finally {
      clearCall();
      fetchUserProfile?.();
      navigation.dispatch(CommonActions.reset({ index: 0, routes: [{ name: 'MainTabs' }] }));
    }
  };

  const restoreVideoCall = useCallback(() => {
    if (isLeavingRef.current) return;
    minimizedRef.current = false;
    setIsMinimized(false);
    FloatingCallBridge.stopFloatingCall();
    const state = navigation.getState();
    const callIndex = state.routes.findIndex(item => item.key === route.key);
    if (callIndex >= 0 && state.index > callIndex) {
      navigation.dispatch(StackActions.pop(state.index - callIndex));
    }
  }, [navigation, route.key]);

  const minimizeVideoCall = useCallback(() => {
    if (isLeavingRef.current || minimizedRef.current) return;
    minimizedRef.current = true;
    setIsMinimized(true);
    setShowGiftModal(false);
    setSafetyModalVisible(false);
    navigation.push('MainTabs');
  }, [navigation]);

  callActionsRef.current = { end: handleEndCall, restore: restoreVideoCall };

  useEffect(() => {
    if (isLeavingRef.current) return;
    setActiveCall({
      type: 'video', screen: 'VideoCall', isMinimized, transactionId, channelName,
      name, image, timer: callDuration, isMuted, isSpeakerOn, params: route.params,
      onExpand: () => callActionsRef.current.restore(),
      onEndCall: () => callActionsRef.current.end(),
      onToggleMute: () => setIsMuted(value => !value),
    });
  }, [isMinimized, callDuration, isMuted, isSpeakerOn, transactionId, channelName, name, image, route.params, setActiveCall]);

  useEffect(() => {
    const engine = agoraEngineRef.current;
    if (!engine || !isChannelJoined || isLeavingRef.current) return;
    engine.enableLocalAudio(true);
    engine.muteLocalAudioStream(isMuted);
    engine.updateChannelMediaOptions({ publishMicrophoneTrack: !isMuted });
    engine.setEnableSpeakerphone(isSpeakerOn);
    InCallManager.setSpeakerphoneOn(isSpeakerOn);
    FloatingCallBridge.updateFloatingCallState({ isMuted, isSpeaker: isSpeakerOn });
  }, [isMuted, isSpeakerOn, isChannelJoined]);

  useEffect(() => {
    NativeModules.CallPip?.setCallActive(isChannelJoined && !isLeavingRef.current);
    if (!isMinimized) FloatingCallBridge.stopFloatingCall();
  }, [isChannelJoined, isMinimized]);

  useEffect(() => {
    const pip = DeviceEventEmitter.addListener('onCallPictureInPictureChanged', event => {
      if (event?.isInPictureInPictureMode && minimizedRef.current) {
        callActionsRef.current.restore();
      }
    });
    return () => pip.remove();
  }, []);

  useEffect(() => navigation.addListener('focus', () => {
    minimizedRef.current = false;
    setIsMinimized(false);
    FloatingCallBridge.stopFloatingCall();
  }), [navigation]);

  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!navigation.isFocused() || isLeavingRef.current) return false;
      minimizeVideoCall();
      return true;
    });
    const appState = AppState.addEventListener('change', state => {
      if (state === 'active') FloatingCallBridge.stopFloatingCall();
      else if (state === 'background' && minimizedRef.current && !isLeavingRef.current) {
        FloatingCallBridge.startFloatingCall({ name, image, isMuted, isSpeaker: isSpeakerOn });
      }
    });
    const unsubscribe = FloatingCallBridge.subscribeEvents({
      onToggleMute: value => setIsMuted(previous => value ?? !previous),
      onToggleSpeaker: value => setIsSpeakerOn(previous => value ?? !previous),
    });
    return () => { back.remove(); appState.remove(); unsubscribe(); };
  }, [navigation, minimizeVideoCall, name, image, isMuted, isSpeakerOn]);

  useEffect(() => () => {
    NativeModules.CallPip?.setCallActive(false);
    FloatingCallBridge.stopFloatingCall();
    clearCall();
  }, [transactionId]);

  const handleBlockUser = () => {
    const targetUserId = partnerId || route.params?.hostId || route.params?.userId;
    if (!targetUserId) {
      handleEndCall();
      return;
    }

    Alert.alert(
      'Block & End Call',
      `Are you sure you want to block ${name}? This will immediately end the call.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiUtil.post(`/user/block-contact/${targetUserId}`);
              AlertService.show('Blocked', `${name} has been blocked.`, 'success');
            } finally {
              setSafetyModalVisible(false);
              handleEndCall();
            }
          },
        },
      ]
    );
  };

  const handleSubmitReport = async () => {
    const targetUserId = partnerId || route.params?.hostId || route.params?.userId;
    if (!targetUserId) return;

    try {
      setSubmittingReport(true);
      await apiUtil.post('/user/report', {
        reportedUserId: targetUserId,
        reason: reportReason,
        description: reportDetails || reportReason,
        reportedType: 'call',
      });
      setSafetyModalVisible(false);
      AlertService.show('Report Submitted', 'Our moderation team will review this call recording.', 'success');
    } catch (e) {
      AlertService.show('Error', e?.message || 'Failed to submit report', 'error');
    } finally {
      setSubmittingReport(false);
    }
  };

  if (isMinimized) return null;

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Main Remote Video or Fallback Avatar */}
      <View style={StyleSheet.absoluteFillObject}>
        {remoteUid && remoteVideoActive && isEngineReady ? (
          <VideoRenderer
            style={StyleSheet.absoluteFillObject}
            zOrderMediaOverlay={false}
            canvas={{
              uid: Number(remoteUid),
              sourceType: VideoSourceType.VideoSourceRemote,
              renderMode: RenderModeType.RenderModeHidden,
            }}
          />
        ) : (
          <View style={styles.remoteFallback}>
            <LinearGradient
              colors={['#100624', '#1E0E3E', '#090314']}
              style={StyleSheet.absoluteFillObject}
            />
            <View style={styles.remoteAvatarGlow}>
              <Image
                source={getUserAvatar({ image, gender: route.params?.gender }, route.params?.gender)}
                style={styles.remoteAvatar}
              />
            </View>
            <Text style={styles.remotePartnerName}>{name}</Text>
            <Text style={styles.remoteConnectingText}>
              {remoteUid ? (remoteVideoActive ? 'Video Connected' : 'Camera Muted') : `Connecting with ${name}...`}
            </Text>
          </View>
        )}
      </View>

      {/* Top Header Overlay */}
      <View style={[styles.topHeader, { paddingTop: topSafeInset + 8 }]}>
        <View style={styles.callMetaCard}>
          <Image
            source={getUserAvatar({ image, gender: route.params?.gender }, route.params?.gender)}
            style={styles.metaAvatar}
          />
          <View style={styles.metaInfoWrap}>
            <Text style={styles.metaName} numberOfLines={1}>
              {name}
            </Text>
            <View style={styles.metaTimerRow}>
              <View style={styles.liveGreenDot} />
              <Text style={styles.metaTimer}>
                {remoteUid ? formatTime(callDuration) : 'Connecting...'}
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity accessibilityLabel="Minimize video call" accessibilityRole="button"
          style={styles.safetyBtn} onPress={minimizeVideoCall} activeOpacity={0.8}>
          <Icon name="chevron-down" size={22} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.safetyBtn}
          onPress={() => setSafetyModalVisible(true)}
          activeOpacity={0.8}
        >
          <Icon name="shield-checkmark-outline" size={19} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Floating Active Gift Animation Banner */}
      {activeGiftBanner && (
        <View style={styles.giftBannerFloating}>
          <LinearGradient
            colors={['rgba(255, 64, 129, 0.95)', 'rgba(124, 58, 237, 0.95)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.giftBannerGradient}
          >
            {activeGiftBanner.giftImage ? (
              <Image source={{ uri: activeGiftBanner.giftImage }} style={styles.giftBannerImage} resizeMode="contain" />
            ) : (
              <Text style={styles.giftBannerEmoji}>{activeGiftBanner.giftIcon || '🎁'}</Text>
            )}
            <View style={styles.giftBannerTextWrap}>
              <Text style={styles.giftBannerSender} numberOfLines={1}>
                {activeGiftBanner.senderName} sent
              </Text>
              <Text style={styles.giftBannerName} numberOfLines={1}>
                {activeGiftBanner.giftName} x{activeGiftBanner.quantity}
              </Text>
            </View>
          </LinearGradient>
        </View>
      )}

      {/* Floating Picture-in-Picture Local Video View */}
      {isCameraOn && (
        <View style={styles.localPipCard}>
          {isEngineReady ? (
            <VideoRenderer
              style={StyleSheet.absoluteFillObject}
              zOrderMediaOverlay={true}
              canvas={{
                uid: 0,
                sourceType: VideoSourceType.VideoSourceCameraPrimary,
                renderMode: RenderModeType.RenderModeHidden,
              }}
            />
          ) : (
            <View style={styles.localFallback}>
              <Icon name="person" size={24} color="#CBD5E1" />
            </View>
          )}
          <TouchableOpacity style={styles.cameraFlipBtn} onPress={toggleSwitchCamera} activeOpacity={0.8}>
            <Icon name="camera-reverse" size={17} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      )}

      {/* Bottom Floating Control Bar with GIFT Button */}
      <View style={[styles.bottomControlsBar, { paddingBottom: bottomPadding }]}>
        <View style={styles.controlsRow}>
          {/* Camera Toggle */}
          <TouchableOpacity
            style={[styles.controlCircle, !isCameraOn && styles.controlCircleOff]}
            onPress={toggleCamera}
            activeOpacity={0.8}
          >
            <Icon name={isCameraOn ? 'videocam' : 'videocam-off'} size={22} color="#FFFFFF" />
          </TouchableOpacity>

          {/* Mic Toggle */}
          <TouchableOpacity
            style={[styles.controlCircle, isMuted && styles.controlCircleOff]}
            onPress={toggleMute}
            activeOpacity={0.8}
          >
            <Icon name={isMuted ? 'mic-off' : 'mic'} size={22} color="#FFFFFF" />
          </TouchableOpacity>

          {/* GIFT BUTTON (Center Spotlight) */}
          <TouchableOpacity
            style={styles.giftSpotlightBtn}
            onPress={openGiftModal}
            activeOpacity={0.85}
          >
            <LinearGradient
              colors={['#FF3366', '#FF007A', '#7928CA']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.giftBtnGradient}
            >
              <Icon name="gift" size={26} color="#FFFFFF" />
            </LinearGradient>
            <Text style={styles.giftBtnLabel}>Gift</Text>
          </TouchableOpacity>

          {/* Speaker Toggle */}
          <TouchableOpacity
            style={[styles.controlCircle, !isSpeakerOn && styles.controlCircleOff]}
            onPress={toggleSpeaker}
            activeOpacity={0.8}
          >
            <Icon name={isSpeakerOn ? 'volume-high' : 'volume-mute'} size={22} color="#FFFFFF" />
          </TouchableOpacity>

          {/* End Call Button */}
          <TouchableOpacity
            style={styles.endCallCircle}
            onPress={handleEndCall}
            activeOpacity={0.8}
          >
            <LinearGradient
              colors={['#EF4444', '#DC2626']}
              style={styles.endCallGradient}
            >
              <Icon name="call" size={24} color="#FFFFFF" style={{ transform: [{ rotate: '135deg' }] }} />
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>

      <VideoCallGiftModal
        visible={showGiftModal}
        onClose={() => setShowGiftModal(false)}
        onRecharge={() => { setShowGiftModal(false); navigation.navigate('Recharge'); }}
        name={name}
        user={user}
        bottomInset={insets.bottom}
        categories={categories}
        activeTab={activeTab}
        onTabChange={(tab) => { setActiveTab(tab); setSelectedGift(null); }}
        loading={loadingGifts}
        gifts={filteredGifts}
        selectedGift={selectedGift}
        onSelectGift={setSelectedGift}
        selectedQuantity={selectedQuantity}
        onSelectQuantity={setSelectedQuantity}
        quantityMenuVisible={showQtyPicker}
        onToggleQuantityMenu={() => setShowQtyPicker(!showQtyPicker)}
        onCloseQuantityMenu={() => setShowQtyPicker(false)}
        sending={sendingGift}
        onSend={handleSendGift}
        styles={styles}
      />
      <VideoCallSafetyModal
        visible={safetyModalVisible}
        onClose={() => setSafetyModalVisible(false)}
        onBlock={handleBlockUser}
        selectedReason={reportReason}
        onSelectReason={setReportReason}
        details={reportDetails}
        onChangeDetails={setReportDetails}
        submitting={submittingReport}
        onSubmit={handleSubmitReport}
        styles={styles}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#090314',
  },
  remoteFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  remoteAvatarGlow: {
    width: 140,
    height: 140,
    borderRadius: 70,
    padding: 4,
    backgroundColor: 'rgba(124, 58, 237, 0.35)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  remoteAvatar: {
    width: 132,
    height: 132,
    borderRadius: 66,
  },
  remotePartnerName: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 6,
    textShadowColor: 'rgba(0,0,0,0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  remoteConnectingText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 14,
    fontWeight: '600',
  },

  // Top Header
  topHeader: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    zIndex: 10,
  },
  callMetaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 24,
    backgroundColor: 'rgba(15, 6, 32, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    maxWidth: width * 0.58,
  },
  metaAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 9,
    borderWidth: 1.5,
    borderColor: '#7C3AED',
  },
  metaInfoWrap: {
    flexShrink: 1,
  },
  metaName: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  metaTimerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 5,
  },
  liveGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  metaTimer: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11.5,
    fontWeight: '700',
  },
  safetyBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(15, 6, 32, 0.75)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Local PiP
  localPipCard: {
    position: 'absolute',
    top: 96,
    right: 16,
    width: 104,
    height: 148,
    borderRadius: 18,
    overflow: 'hidden',
    backgroundColor: 'transparent',
    borderWidth: 2,
    borderColor: '#7C3AED',
    elevation: 8,
    zIndex: 15,
  },
  localFallback: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#1E1B4B',
  },
  cameraFlipBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Active Gift Banner
  giftBannerFloating: {
    position: 'absolute',
    top: 155,
    left: 20,
    zIndex: 25,
    borderRadius: 24,
    overflow: 'hidden',
    elevation: 10,
    maxWidth: width * 0.7,
  },
  giftBannerGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 10,
  },
  giftBannerImage: {
    width: 38,
    height: 38,
  },
  giftBannerEmoji: {
    fontSize: 28,
  },
  giftBannerTextWrap: {
    flexShrink: 1,
  },
  giftBannerSender: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 11,
    fontWeight: '600',
  },
  giftBannerName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },

  // Bottom Controls
  bottomControlsBar: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 0,
    alignItems: 'center',
    zIndex: 10,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 36,
    backgroundColor: 'rgba(15, 6, 34, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  controlCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  controlCircleOff: {
    backgroundColor: 'rgba(239, 68, 68, 0.45)',
  },
  giftSpotlightBtn: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftBtnGradient: {
    width: 54,
    height: 54,
    borderRadius: 27,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 8,
    shadowColor: '#FF007A',
    shadowOpacity: 0.6,
    shadowRadius: 10,
  },
  giftBtnLabel: {
    color: '#FF80BF',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  endCallCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    overflow: 'hidden',
  },
  endCallGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Gift Modal
  giftModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  giftModalSheet: {
    backgroundColor: '#160832',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 16,
    paddingHorizontal: 16,
    maxHeight: height * 0.68,
    overflow: 'hidden',
  },
  giftModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  giftHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  giftModalTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  diamondBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 215, 0, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.3)',
  },
  diamondIconSmall: {
    width: 13,
    height: 13,
    marginRight: 4,
  },
  diamondBadgeText: {
    color: '#FFD700',
    fontSize: 12,
    fontWeight: '800',
  },
  giftHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rechargeBtnSmall: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  rechargeGradient: {
    paddingHorizontal: 11,
    paddingVertical: 5,
  },
  rechargeTextSmall: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  giftCloseBtn: {
    padding: 4,
  },

  // Categories
  giftCategoriesBar: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    paddingBottom: 8,
  },
  catTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  catTabActive: {
    backgroundColor: '#7C3AED',
  },
  catTabText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 12,
    fontWeight: '700',
  },
  catTabTextActive: {
    color: '#FFFFFF',
  },

  // Grid
  giftsGridContent: {
    paddingVertical: 4,
  },
  emptyGiftsWrap: {
    height: 150,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyGiftsText: {
    color: 'rgba(255,255,255,0.4)',
    fontSize: 13,
    marginTop: 8,
  },
  giftCard: {
    flex: 1 / 4,
    margin: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 16,
    backgroundColor: 'rgba(28, 14, 58, 0.7)',
    borderWidth: 1.2,
    borderColor: 'rgba(168, 85, 247, 0.25)',
    alignItems: 'center',
  },
  giftCardSelected: {
    borderColor: '#EC4899',
    backgroundColor: 'rgba(236, 72, 153, 0.22)',
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 4,
  },
  giftThumbWrap: {
    width: 46,
    height: 46,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 4,
  },
  giftThumb: {
    width: 44,
    height: 44,
  },
  giftEmoji: {
    fontSize: 28,
  },
  giftItemName: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  giftPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  giftItemPrice: {
    color: '#FFD700',
    fontSize: 10.5,
    fontWeight: '800',
  },

  // Bottom Send Row
  giftModalBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  qtyContainer: {
    position: 'relative',
  },
  qtyPickerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  qtyPickerText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  qtyMenu: {
    position: 'absolute',
    bottom: 42,
    left: 0,
    width: 80,
    backgroundColor: '#241042',
    borderRadius: 12,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.15)',
    zIndex: 30,
  },
  qtyMenuItem: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  qtyMenuText: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 12,
    fontWeight: '700',
  },
  qtyMenuTextActive: {
    color: '#EC4899',
    fontWeight: '900',
  },
  sendGiftBtn: {
    flex: 1,
    marginLeft: 12,
    borderRadius: 20,
    overflow: 'hidden',
  },
  sendGiftBtnDisabled: {
    opacity: 0.5,
  },
  sendGiftGradient: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendGiftBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },

  // Safety Dialog
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  safetyDialog: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 20,
  },
  safetyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 16,
  },
  safetyTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
  },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    backgroundColor: '#FEE2E2',
    borderRadius: 14,
    marginBottom: 16,
  },
  dangerText: {
    color: '#DC2626',
    fontWeight: '800',
    fontSize: 14,
  },
  reportHeaderTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#64748B',
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  reasonOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 10,
    marginBottom: 4,
  },
  reasonOptionActive: {
    backgroundColor: '#F3E8FF',
  },
  reasonText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#334155',
  },
  reportInput: {
    height: 70,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    fontSize: 13,
    color: '#1E293B',
    textAlignVertical: 'top',
    marginTop: 8,
    marginBottom: 14,
  },
  reportActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelReportBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
  },
  cancelReportText: {
    color: '#64748B',
    fontWeight: '700',
    fontSize: 14,
  },
  submitReportBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
  },
  submitReportText: {
    color: '#FFFFFF',
    fontWeight: '800',
    fontSize: 14,
  },
});
