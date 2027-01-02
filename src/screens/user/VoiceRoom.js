import { reactionSeatIndex, seatReactionMedia } from '../../utils/seatReactions';
import { isFreshRoomReaction } from '../../utils/roomEvents';
import IdentityDisplayId from '../../components/identity/IdentityDisplayId';
import { buildRoomShare } from '../../utils/shareLinks';
import { getRoomSeatConfig } from '../../utils/roomSeats';
import { roomKeyboardLift } from '../../utils/roomKeyboard';
import { appendRoomMention } from '../../utils/roomMention';
import React, { useState, useEffect, useRef, useContext, useCallback, useMemo } from 'react';
import {
  View,
  ActivityIndicator,
  Text,
  StyleSheet,
  TouchableOpacity,
  TouchableWithoutFeedback,
  Image,
  ImageBackground,
  Dimensions,
  FlatList,
  TextInput,
  Animated,
  Easing,
  StatusBar,
  Alert,
  ScrollView,
  BackHandler,
  Share,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  Clipboard,
  DeviceEventEmitter,
  Modal,
} from 'react-native';
import { useNavigation, useRoute, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { useVoiceRoom, isSameRoom } from '../../context/VoiceRoomContext';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { getSocket } from '../../sockets';
import AsyncStorage from '@react-native-async-storage/async-storage';
import RoomUserProfileModal from '../../components/room/RoomUserProfileModal';
import RoomDetailsModal from '../../components/room/RoomDetailsModal';
import RoomGroupPrivilegeModal from '../../components/room/RoomGroupPrivilegeModal';
import RoomEntryEffectEngine from '../../components/room/RoomEntryEffectEngine';
import ResponsiveChatBubble from '../../components/room/ResponsiveChatBubble';
import VoiceRoomSeatGrid from '../../components/room/VoiceRoomSeatGrid';
import RoomPKPanel from '../../components/room/RoomPKPanel';
import CrossRoomPKModal from '../../components/room/CrossRoomPKModal';
import YouTubeRoomPlayer from '../../components/room/YouTubeRoomPlayer';
import YouTubeSearchModal from '../../components/room/YouTubeSearchModal';
import AvatarWithFrame from '../../components/AvatarWithFrame';
import SvgaView from '../../components/SvgaView';
import {
  GiftButton,
  GiftPanel,
  GiftAnimationEngine,
  GiftQuickSend,
  GiftCombo,
  GiftRoomNotification,
  useGift,
  useGiftQueue,
  useGiftSocket,
  useGiftBalance,
  receiverPositionRegistry,
} from '../../components/gift';
import { resolveGiftVisual, isGiftImageUri } from '../../components/gift/giftMediaUtils';
import { mergeGiftNotificationList } from '../../components/gift/GiftRoomNotification';
import { roomGiftRecipients } from '../../utils/giftRecipients';
import RoomToolsModal from '../../components/room/RoomToolsModal';
import RoomThreeDotModal from '../../components/room/RoomThreeDotModal';
import RoomExitModal from '../../components/room/RoomExitModal';
import RoomCalculatorModal from '../../components/room/RoomCalculatorModal';
import FloatingCalculatorWidget from '../../components/room/FloatingCalculatorWidget';
import FloatingMusicWidget from '../../components/room/FloatingMusicWidget';
import RoomEmojiModal from '../../components/room/RoomEmojiModal';
import RoomWealthModal from '../../components/room/RoomWealthModal';
import RoomOnlineUsersModal from '../../components/room/RoomOnlineUsersModal';
import RoomMusicModal from '../../components/room/RoomMusicModal';
import SeatLayoutModal from '../../components/room/SeatLayoutModal';
import RoomThemeModal from '../../components/room/RoomThemeModal';
import RoomSeatSkinModal from '../../components/room/RoomSeatSkinModal';
import RoomTasksModal from '../../components/room/RoomTasksModal';
import RoomSupportModal from '../../components/room/RoomSupportModal';
import RoomEventModal from '../../components/room/RoomEventModal';
import FloatingEventBannerWidget from '../../components/room/FloatingEventBannerWidget';
import EventBannerSlider from '../../components/room/EventBannerSlider';
import EventVolunteerModal from '../../components/room/EventVolunteerModal';
import RoomSettingsModal from '../../components/room/RoomSettingsModal';
import SelfSeatOptionsModal from '../../components/room/SelfSeatOptionsModal';
import RoomReportModal from '../../components/room/RoomReportModal';
import RoomSeatActionModal from '../../components/room/RoomSeatActionModal';
import RoomAdminListModal from '../../components/room/RoomAdminListModal';
import RoomLockModal from '../../components/room/RoomLockModal';
import RoomShareModal from '../../components/room/RoomShareModal';
import RoomGatherFollowersModal from '../../components/room/RoomGatherFollowersModal';
import RoomMessageNoticeModal from '../../components/room/RoomMessageNoticeModal';
import RoomAnnouncementModal from '../../components/room/RoomAnnouncementModal';
import RoomInboxModal from '../../components/room/RoomInboxModal';
import LiveGamesModal from '../../components/live/LiveGamesModal';
import LiveRoomGameView from '../../components/live/LiveRoomGameView';
import FloatingGameBannerWidget from '../../components/room/FloatingGameBannerWidget';
import { GameContainer, getGameSheetHeightRatio, gameSessionManager, gameBridge } from '../../components/game';
import useInboxMessages from '../../hooks/useInboxMessages';
import {
  resolveEntryAssets,
  resolveRoomTheme,
  resolveSeatSkin,
  DEFAULT_ROOM_BG,
  DEFAULT_ROOM_THEME,
  getDefaultRoomThemeImage,
} from '../../utils/cosmeticResolver';

const { width, height } = Dimensions.get('window');

const measuredSeatNodes = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
const registerGiftAvatarPosition = (ref, receiverIds, forceMeasure = false) => {
  if (!ref || typeof ref.measureInWindow !== 'function') return;
  const key = receiverIds.filter(Boolean).join('|');
  if (!forceMeasure && measuredSeatNodes) {
    const prev = measuredSeatNodes.get(ref);
    const now = Date.now();
    if (prev && prev.key === key && now - prev.ts < 800) {
      return;
    }
    measuredSeatNodes.set(ref, { key, ts: now });
  }
  requestAnimationFrame(() => {
    ref.measureInWindow((x, y, avatarWidth, avatarHeight) => {
      if (!avatarWidth || !avatarHeight) return;
      receiverIds.filter(Boolean).forEach((receiverId) => {
        receiverPositionRegistry.register(receiverId, {
          x,
          y,
          width: avatarWidth,
          height: avatarHeight,
        });
      });
    });
  });
};

export const sanitizeGiftName = (name) => {
  if (!name || typeof name !== 'string') return 'Gift';
  const clean = name.trim();
  if (/^https?:\/\/|^\/|^file:|\.(png|jpg|jpeg|svga|webp|gif|mp4)$/i.test(clean)) {
    const parts = clean.split(/[/\\]/);
    const last = parts[parts.length - 1] || 'Gift';
    const withoutExt = last.replace(/\.[^/.]+$/, '');
    if (/^\d+$/.test(withoutExt) || withoutExt.length > 25) {
      return 'Gift';
    }
    return withoutExt.charAt(0).toUpperCase() + withoutExt.slice(1);
  }
  return clean;
};

const hasPlayableGiftVisual = (payload) => {
  const nestedGift = payload?.gift && typeof payload.gift === 'object' ? payload.gift : {};
  const gift = {
    ...nestedGift,
    animationUrl: nestedGift.animationUrl || payload?.animationUrl || payload?.giftAnimationUrl,
    mediaUrl: nestedGift.mediaUrl || payload?.mediaUrl,
    image: nestedGift.image || payload?.giftImage || payload?.image,
    giftImage: nestedGift.giftImage || payload?.giftImage,
    icon: nestedGift.icon || payload?.giftIcon || payload?.icon,
    name: sanitizeGiftName(nestedGift.name || payload?.giftName || payload?.name),
  };
  const giftVisual = resolveGiftVisual(gift);
  return Boolean(
    gift.animationUrl ||
      gift.mediaUrl ||
      payload?.animationUrl ||
      giftVisual.giftImage ||
      giftVisual.giftIcon,
  );
};

function DanmakuItem({ bullet, onComplete }) {
  const animX = useRef(new Animated.Value(width + 10)).current;

  const [cardWidth, setCardWidth] = useState(null);
  useEffect(() => {
    if (!cardWidth) return undefined;
    animX.setValue(width + 10);
    const motion = Animated.timing(animX, {
      toValue: -cardWidth - 20,
      duration: Math.round((width + cardWidth + 30) / 65 * 1000),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    motion.start(({ finished }) => {
      if (finished) {
        onComplete(bullet.id);
      }
    });
    return () => motion.stop();
  }, [animX, cardWidth, bullet.id]);

  const topPosition = height * 0.53 + (bullet.track || 0) * 38;

  return (
    <Animated.View
      onLayout={(event) => setCardWidth(event.nativeEvent.layout.width)}
      style={[
        styles.flyingBulletCard,
        {
          top: topPosition,
          transform: [{ translateX: animX }],
        },
      ]}
    >
      <LinearGradient
        colors={['#126B8C', '#25536B', '#193C52']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.flyingBulletGradient}
      >
        {bullet.avatar ? (
          <Image source={{ uri: bullet.avatar }} style={styles.flyingBulletAvatar} />
        ) : (
          <View style={[styles.flyingBulletAvatar, styles.flyingBulletAvatarFallback]}>
            <Icon name="person" size={14} color="#E2E8F0" />
          </View>
        )}
        <Text style={styles.flyingBulletUser}>{bullet.user}:</Text>
        <Text style={styles.flyingBulletText} numberOfLines={1}>{bullet.text}</Text>
        <Text style={{ fontSize: 13, marginLeft: 4 }}>🚀</Text>
      </LinearGradient>
    </Animated.View>
  );
}

export default function VoiceRoomScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const isRoomFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user, updateDiamonds, fetchUserProfile } = useContext(AuthContext);

  const {
    activeRoom,
    isMuted,
    currentSeatIndex,
    isOwner: contextIsOwner,
    isGlobalRoomManager: contextIsGlobalRoomManager,
    roomOfficialPowers,
    admins,
    bannedChatUsers,
    mutedUsers,
    locallyMutedUsers,
    speakerphoneEnabled,
    seats,
    seatCount,
    setRoomSeatCount,
    onlineCount,
    onlineUsers,
    chatMessages,
    enterRoom,
    takeSeat,
    leaveSeat,
    isMinimized,
    setIsMinimized,
    minimizeRoom,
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
    updateRoomDetails,
    lockSeat,
    unlockSeat,
    toggleSeatLock,
    lockAllSeats,
    unlockAllSeats,
    toggleLockAllSeats,
    pendingLiveRequests,
    lastReaction,
    applyLiveSeat,
    respondLiveRequest,
    broadcastChatMessage,
    broadcastReaction,
    activeEntryEffect,
    setActiveEntryEffect,
    agoraStatus,
    agoraErrorMessage,
    isMusicPlaying,
    isMusicLoading,
    getMusicProgress,
    musicEnhancementStatus,
    seekMusicMixing,
    currentTrack,
    musicVolume,
    bassLevel,
    micVolume,
    startMusicMixing,
    pauseMusicMixing,
    resumeMusicMixing,
    stopMusicMixing,
    setMusicVolume,
    setBassLevel,
    registerOnSongEnded,
    setMicVolume,
    setSpeakerphoneEnabled,
    currentRoomTheme,
    currentSeatSkin,
    updateRoomTheme,
    updateRoomSeatSkin,
    showSeatCharm,
    updateSeatCharm,
  } = useVoiceRoom();

  const handleEntryEffectComplete = useCallback((entryId) => {
    setActiveEntryEffect?.((previous) => {
      if (!previous) return null;
      if (!entryId) return null;
      const remainingQueued = (previous?.queuedEntries || []).filter(
          (e) => (e.entryId || e.eventId || e.id) !== entryId
      );
      if (remainingQueued.length === 0) return null;
      return {
        ...remainingQueued[0],
        queuedEntries: remainingQueued,
      };
    });
  }, [setActiveEntryEffect]);

  // Modals for Tools, Music, Seat Layout, Themes & Seat Skins (Owner Tools)
  const [toolsModalVisible, setToolsModalVisible] = useState(false);
  const [musicModalVisible, setMusicModalVisible] = useState(false);
  const [seatLayoutModalVisible, setSeatLayoutModalVisible] = useState(false);
  const [themeModalVisible, setThemeModalVisible] = useState(false);
  const [seatSkinModalVisible, setSeatSkinModalVisible] = useState(false);
  const [roomTasksVisible, setRoomTasksVisible] = useState(false);
  const [roomSupportVisible, setRoomSupportVisible] = useState(false);
  const [roomEventModalVisible, setRoomEventModalVisible] = useState(false);
  const [roomEventInitialMode, setRoomEventInitialMode] = useState('list');
  const [eventVolunteerModalVisible, setEventVolunteerModalVisible] = useState(false);
  const [adminListModalVisible, setAdminListModalVisible] = useState(false);
  const [roomLockModalVisible, setRoomLockModalVisible] = useState(false);
  const [roomLockModalMode, setRoomLockModalMode] = useState('set_pin');
  const [shareModalVisible, setShareModalVisible] = useState(false);
  const [gatherFollowersVisible, setGatherFollowersVisible] = useState(false);
  const [roomInboxModalVisible, setRoomInboxModalVisible] = useState(false);
  const { unreadCount: inboxUnreadCount } = useInboxMessages();

  const currentRoomId = activeRoom?.id || activeRoom?.roomId || room?.id || room?.roomId || route?.params?.roomId || '';
  const activeRoomId = currentRoomId;

  // Periodic on-mic heartbeat for Room Tasks (10 min, 30 min, 120 min)
  useEffect(() => {
    if (!isUserOnSeat || isMuted || !activeRoomId) return;

    const micHeartbeatInterval = setInterval(() => {
      apiUtil.post(`/voice-club/rooms/${activeRoomId}/tasks/mic-heartbeat`, { minutes: 1 }, { suppressGlobalError: true }).catch(() => {});
    }, 60000);

    return () => clearInterval(micHeartbeatInterval);
  }, [isUserOnSeat, isMuted, activeRoomId]);

  // Periodic stay heartbeat for Fan Club EXP (1 min stay = 10 EXP)
  useEffect(() => {
    if (!activeRoomId) return;

    const stayInterval = setInterval(() => {
      apiUtil.post(`/voice-club/rooms/${activeRoomId}/fan-club/stay`, { minutes: 1 }, { suppressGlobalError: true }).catch(() => {});
    }, 60000);

    return () => clearInterval(stayInterval);
  }, [activeRoomId]);

  // Android Keyboard Tracker for clean chat positioning
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [roomLayoutHeight, setRoomLayoutHeight] = useState(0);
  const roomBaseHeightRef = useRef(0);
  const roomViewportRef = useRef(null);
  const [viewportBottom, setViewportBottom] = useState(null);
  const [keyboardTop, setKeyboardTop] = useState(null);
  const measureRoomViewport = useCallback(() => {
    roomViewportRef.current?.measureInWindow((x, y, measuredWidth, measuredHeight) => {
      // Android's measureInWindow excludes the status-bar origin while
      // keyboard endCoordinates.screenY is in screen coordinates.
      const windowOrigin = Platform.OS === 'android' ? (StatusBar.currentHeight || 0) : 0;
      if (measuredHeight > 0) setViewportBottom(y + measuredHeight + windowOrigin);
    });
  }, []);
  const keyboardLift = isKeyboardVisible
    ? (viewportBottom !== null && keyboardTop !== null
      ? roomKeyboardLift(viewportBottom, keyboardTop)
      : Math.max(0, keyboardHeight - Math.max(0, roomBaseHeightRef.current - roomLayoutHeight)))
    : 0;

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => {
        setIsKeyboardVisible(true);
        setKeyboardHeight(e.endCoordinates.height);
        setKeyboardTop(e.endCoordinates.screenY);
        requestAnimationFrame(measureRoomViewport);
        setTimeout(() => {
          chatListRef.current?.scrollToEnd({ animated: true });
        }, 120);
      }
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => {
        setIsKeyboardVisible(false);
        setKeyboardHeight(0);
        setKeyboardTop(null);
        setIsChatBarExpanded(false);
      }
    );
    const frameSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame',
      (event) => {
        setKeyboardTop(event.endCoordinates.screenY);
        setKeyboardHeight(event.endCoordinates.height);
        requestAnimationFrame(measureRoomViewport);
      }
    );
    return () => {
      showSub.remove();
      hideSub.remove();
      frameSub.remove();
    };
  }, [measureRoomViewport]);

  // Room Reactions & Seat Moving Reactions State
  const [reactions, setReactions] = useState([]);
  const [seatReactions, setSeatReactions] = useState({});
  const lastDisplayedReactionIdRef = useRef('');
  const seatsRef = useRef(seats);
  seatsRef.current = seats;

  // Broadcast Reaction Listener (All users in room see floating reactions & seat moving reactions)
  useEffect(() => {
    if (lastReaction?.emoji) {
      if (!isFreshRoomReaction(lastReaction, currentRoomId)) return;
      const rxId = String(lastReaction.id || '');
      if (rxId && lastDisplayedReactionIdRef.current === rxId) return;
      lastDisplayedReactionIdRef.current = rxId;
      const id = rxId || ('react-' + Date.now() + Math.random());
      const resolvedReactionSeatIndex = reactionSeatIndex(seatsRef.current || [], lastReaction.userId, lastReaction.seatIndex);
      if (resolvedReactionSeatIndex !== undefined && resolvedReactionSeatIndex !== null) {
        setSeatReactions((prev) => ({
          ...prev,
          [resolvedReactionSeatIndex]: {
            emoji: lastReaction.emoji,
            gifUrl: lastReaction.gifUrl || lastReaction.emojiData?.gifUrl || (typeof lastReaction.emoji === 'string' && lastReaction.emoji.endsWith('.gif') ? lastReaction.emoji : null),
            name: lastReaction.name || lastReaction.emojiData?.name,
            emojiData: lastReaction.emojiData,
            id,
            timestamp: Date.now(),
          },
        }));
      }

      setReactions((prev) => [...prev, {
        id,
        emoji: lastReaction.emoji,
        gifUrl: lastReaction.gifUrl || lastReaction.emojiData?.gifUrl,
        name: lastReaction.name || lastReaction.emojiData?.name,
        seatIndex: resolvedReactionSeatIndex,
      }]);
      setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
        if (resolvedReactionSeatIndex !== undefined && resolvedReactionSeatIndex !== null) {
          setSeatReactions((prev) => {
            const next = { ...prev };
            if (next[resolvedReactionSeatIndex]?.id === id) {
              delete next[resolvedReactionSeatIndex];
            }
            return next;
          });
        }
      }, ['ludo_dice', 'hand_dice'].includes(String(lastReaction.emojiData?.code || lastReaction.emoji || '').toLowerCase()) ? 3400 : 2500);
    }
  }, [lastReaction]);

  // Image 2 Announcement & Notice States
  const [roomAnnouncement, setRoomAnnouncement] = useState('');
  const [isEditingAnnouncement, setIsEditingAnnouncement] = useState(false);
  const [tempAnnouncement, setTempAnnouncement] = useState('');

  // Image 1 Top Flying Gift Announcement State
  const [flyingGiftBanner, setFlyingGiftBanner] = useState(null);
  const flyingGiftAnim = useRef(new Animated.Value(-60)).current;
  const flyingGiftOpacity = useRef(new Animated.Value(0)).current;

  const triggerFlyingGiftBanner = (bannerData) => {
    setFlyingGiftBanner(bannerData);
    flyingGiftAnim.setValue(-40);
    flyingGiftOpacity.setValue(0);
    Animated.parallel([
      Animated.spring(flyingGiftAnim, {
        toValue: 0,
        friction: 6,
        tension: 40,
        useNativeDriver: true,
      }),
      Animated.timing(flyingGiftOpacity, {
        toValue: 1,
        duration: 250,
        useNativeDriver: true,
      }),
    ]).start();

    setTimeout(() => {
      Animated.parallel([
        Animated.timing(flyingGiftAnim, {
          toValue: -40,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(flyingGiftOpacity, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start(() => setFlyingGiftBanner(null));
    }, 3800);
  };

  const incomingRoomId = route.params?.roomId || route.params?.id || route.params?.room?.id;
  const isSelfHostFromDeepLink = Boolean(incomingRoomId && user?.userId && String(incomingRoomId) === String(user.userId));

  const room = activeRoom || route.params?.room || {
    id: incomingRoomId || '',
    roomId: incomingRoomId || '',
    title: isSelfHostFromDeepLink ? (user?.name ? `${user.name}'s Party Lounge 🎶` : 'Voice Party Lounge 🎶') : (incomingRoomId ? `Voice Room #${incomingRoomId}` : 'Voice Party Lounge 🎶'),
    hostName: isSelfHostFromDeepLink ? (user?.name || '') : '',
    coverImage: isSelfHostFromDeepLink ? (user?.avatar || user?.image || '') : '',
    onlineCount: '0',
    flag: '🇮🇳',
    hostId: incomingRoomId,
    isSelfHost: isSelfHostFromDeepLink,
  };

  const activeTheme = resolveRoomTheme(room, currentRoomTheme);
  const activeSeatSkin = resolveSeatSkin(room, currentSeatSkin);

  const handleShareRoom = async () => {
    try {
      const shareRoomId = room.id || room.roomId || route.params?.roomId || room?.uniqueId || '';
      if (!shareRoomId) {
        AlertService.show('Room unavailable', 'This room does not have a valid ID yet.', 'warning');
        return;
      }
      const shareTitle = currentRoomTitle || room.title || 'Voice Party Lounge';
      await Share.share(buildRoomShare(shareRoomId, shareTitle));
    } catch (err) {
      console.log('Share room error:', err);
    }
  };

  // UGC Moderation: Report & Block in Voice Room
  const [ugcReportModalVisible, setUgcReportModalVisible] = useState(false);
  const [ugcReportTargetUser, setUgcReportTargetUser] = useState(null);
  const [ugcReportReason, setUgcReportReason] = useState('Inappropriate content');
  const [ugcReportDetails, setUgcReportDetails] = useState('');
  const [submittingUgcReport, setSubmittingUgcReport] = useState(false);

  const UGC_REPORT_REASONS = [
    'Inappropriate content',
    'Harassment or bullying',
    'Spam or scam',
    'Underage user',
    'Hate speech',
    'Other',
  ];

  const handleBlockUserFromRoom = (targetUser) => {
    const targetUserId = targetUser?._id || targetUser?.userId || targetUser?.id;
    if (!targetUserId) return;

    Alert.alert(
      'Block User',
      `Are you sure you want to block ${targetUser.name || 'this user'}? You will no longer interact with them.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiUtil.post(`/user/block-contact/${targetUserId}`);
              if (res.data?.success) {
                setProfileModalVisible(false);
                AlertService.show('Blocked', `${targetUser.name || 'User'} has been blocked.`, 'success');
              } else {
                AlertService.show('Error', res.data?.message || 'Failed to block user', 'error');
              }
            } catch (err) {
              AlertService.show('Error', err.response?.data?.message || 'Failed to block user', 'error');
            }
          },
        },
      ]
    );
  };

  const handleSendUgcReport = async () => {
    const targetUserId = ugcReportTargetUser?._id || ugcReportTargetUser?.userId || ugcReportTargetUser?.id;
    if (!targetUserId) return;

    try {
      setSubmittingUgcReport(true);
      const res = await apiUtil.post('/user/report', {
        reportedUserId: targetUserId,
        reason: ugcReportReason,
        description: ugcReportDetails || ugcReportReason,
        reportedType: 'user',
      });
      if (res.data?.success) {
        setUgcReportModalVisible(false);
        setUgcReportDetails('');
        AlertService.show('Report Submitted', 'Thank you for reporting. Our safety team will review this.', 'success');
      } else {
        AlertService.show('Error', res.data?.message || 'Failed to submit report', 'error');
      }
    } catch (err) {
      AlertService.show('Error', err.response?.data?.message || 'Failed to submit report', 'error');
    } finally {
      setSubmittingUgcReport(false);
    }
  };

  // Ensure that whenever VoiceRoom is in focus, isMinimized is false
  useFocusEffect(
    useCallback(() => {
      setIsMinimized?.(false);
      fetchUserProfile?.()?.catch?.(() => {});
      if (gameSessionManager.getSessionId?.()) {
        gameSessionManager.syncWalletBalance?.();
      }
    }, [setIsMinimized, fetchUserProfile])
  );

  // Initialize or synchronize room in context
  useEffect(() => {
    if (route.params?.room || route.params?.roomId || route.params?.id) {
      const incoming = route.params?.room || { id: route.params?.roomId || route.params?.id };
      if (activeRoom && isSameRoom(activeRoom, incoming)) {
        enterRoom(incoming, Boolean(incoming?.isSelfHost), incoming?.seatCount || 8, user);
        setIsMinimized?.(false);
        return;
      }
      if (route.params?.room) {
        const isSelf = Boolean(incoming.isSelfHost);
        enterRoom(incoming, isSelf, incoming.seatCount || 8, user);
      } else if (route.params?.roomId || route.params?.id) {
        const incomingId = String(route.params.roomId || route.params.id);
        const myId = String(user?.userId || user?._id || '');
        const isSelf = Boolean(myId && myId === incomingId);
        const deepLinkedRoom = {
          id: incomingId,
          roomId: incomingId,
          channelName: incomingId,
          title: route.params?.roomName || (isSelf ? (user?.name ? `${user.name}'s Party Lounge 🎶` : 'Voice Party Lounge 🎶') : `Voice Room #${incomingId}`),
          hostName: isSelf ? (user?.name || '') : '',
          coverImage: route.params?.roomImage || (isSelf ? (user?.avatar || user?.image || '') : ''),
          onlineCount: '0',
          flag: '🇮🇳',
          seatCount: 8,
          isSelfHost: isSelf,
          hostId: incomingId,
        };
        enterRoom(deepLinkedRoom, isSelf, 8, user);
      }
    }
  }, [route.params?.room, route.params?.roomId, route.params?.id]);

  // Strict ownership check: prevent visitor from getting host/admin controls
  const currentUserId = user?.userId ? String(user.userId) : (user?._id || user?.id ? String(user._id || user.id) : null);
  const roomHostId = (room?.hostId || room?.hostUserId || room?.creatorId || room?.ownerId || room?.owner?._id)
    ? String(room.hostId || room.hostUserId || room.creatorId || room.ownerId || room.owner?._id)
    : null;
  const normalizeOwnerId = (id) => {
    const clean = String(id || '').trim();
    if (/^10000\d{3}$/.test(clean)) {
      return `100000000${clean.slice(5)}`.slice(-10);
    }
    return clean;
  };

  const isSelfHostParam = Boolean(route.params?.room?.isSelfHost || room?.isSelfHost);
  const isIdMatch = Boolean(
    currentUserId && roomHostId && normalizeOwnerId(currentUserId) === normalizeOwnerId(roomHostId)
  );
  const isContextOwnerMatch = Boolean(contextIsOwner && activeRoom?.id === room?.id && (activeRoom?.isSelfHost || isSelfHostParam || isIdMatch));

  const isRoomOwner = Boolean(isSelfHostParam || isIdMatch || isContextOwnerMatch);
  const autoInviteShownRoomRef = useRef(null);

  // Automatically open "Invite your friends" popup once when owner enters their own room
  useEffect(() => {
    const ownerRoomKey = String(activeRoomId || room?.id || room?.roomId || '');
    if (!ownerRoomKey || !isRoomOwner) return;
    if (autoInviteShownRoomRef.current === ownerRoomKey) return;

    autoInviteShownRoomRef.current = ownerRoomKey;
    const timer = setTimeout(() => {
      setShareModalVisible(true);
    }, 650);
    return () => clearTimeout(timer);
  }, [isRoomOwner, activeRoomId, room?.id, room?.roomId]);

  // Room support eligibility: User must have room hosting capability or be hosting the room
  const hasRoomHosting = Boolean(
    isRoomOwner ||
    isContextOwnerMatch ||
    user?.canRoomHost === true ||
    (Array.isArray(user?.hostTypes) && user.hostTypes.some((t) => ['room', 'room_hosting', 'roomhosting'].includes(String(t).toLowerCase()))) ||
    (Array.isArray(user?.hostingTypes) && user.hostingTypes.some((t) => ['room', 'room_hosting', 'roomhosting'].includes(String(t).toLowerCase()))) ||
    (user?.role === 'host' && user?.canRoomHost !== false && (!Array.isArray(user?.hostTypes) || user.hostTypes.length === 0 || user.hostTypes.includes('room'))) ||
    (user?.hostingStatus === 'approved' && (user?.canRoomHost === true || (Array.isArray(user?.hostTypes) && user.hostTypes.includes('room'))))
  );

  const actualHostName =
    room?.hostName ||
    room?.owner?.name ||
    room?.ownerName ||
    room?.creatorName ||
    seats[0]?.user?.name ||
    (isRoomOwner ? (user?.name || 'You') : 'Room Host');

  const actualHostAvatar =
    currentRoomCover ||
    room?.coverImage ||
    room?.owner?.avatar ||
    room?.owner?.image ||
    seats[0]?.user?.avatar ||
    (isRoomOwner ? (user?.avatar || user?.image) : 'https://api.yaroapp.in/uploads/avatars/female_default.webp');

  const actualHostUserId =
    roomHostId ||
    room?.hostId ||
    room?.ownerId ||
    room?.owner?._id ||
    room?.creatorId ||
    seats[0]?.user?.userId ||
    (isRoomOwner ? user?.userId : null);

  const displayRoomId =
    room?.customDisplayId ||
    room?.displayRoomId ||
    room?.uniqueId ||
    activeRoom?.customDisplayId ||
    activeRoom?.displayRoomId ||
    activeRoom?.uniqueId ||
    room?.roomId ||
    room?.channelName ||
    (currentRoomId && /^\d+$/.test(String(currentRoomId)) ? String(currentRoomId) : null) ||
    '—';

  const rawRoomBadgeUrl =
    room?.badgeUrl ||
    room?.uniqueIdBadge?.badgeIconUrl ||
    activeRoom?.badgeUrl ||
    activeRoom?.uniqueIdBadge?.badgeIconUrl ||
    (isRoomOwner ? (user?.uniqueIdBadge?.badgeIconUrl || user?.effectiveIdentity?.uniqueIdBadge?.badgeIconUrl || user?.badgeUrl) : null) ||
    seats[0]?.user?.uniqueIdBadge?.badgeIconUrl ||
    null;
  const roomBadgeUrl =
    rawRoomBadgeUrl && !/frame/i.test(String(rawRoomBadgeUrl)) ? rawRoomBadgeUrl : null;

  // Stealth Mode & Official Moderation
  const effectiveOfficialPowers = useMemo(() => {
    const basePowers = user?.officialPowers || {};
    if (!roomOfficialPowers || typeof roomOfficialPowers !== 'object') return basePowers;
    return {
      ...basePowers,
      ...roomOfficialPowers,
      canManageAdmins: Boolean(basePowers.canManageAdmins || roomOfficialPowers.canManageAdmins),
      canGrantAssets: Boolean(basePowers.canGrantAssets || roomOfficialPowers.canGrantAssets),
      canManageVip: Boolean(basePowers.canManageVip || roomOfficialPowers.canManageVip),
    };
  }, [user?.officialPowers, roomOfficialPowers]);

  const isEffectiveGlobalRoomManager = Boolean(
    contextIsGlobalRoomManager || user?.isGlobalRoomManager === true ||
    effectiveOfficialPowers?.isGlobalRoomManager === true ||
    effectiveOfficialPowers?.isFullPower === true
  );

  const normalizeScopeAlias = (value) => {
    const clean = String(value || '').trim().replace(/^room_/i, '').toLowerCase();
    if (!clean) return [];
    const list = [clean];
    if (/^10000\d{3}$/.test(clean)) {
      list.push(`100000000${clean.slice(5)}`.slice(-10));
    } else if (/^1000000\d{3}$/.test(clean)) {
      list.push(`10000${clean.slice(-3)}`);
    }
    return list;
  };

  const isPowerScopedToThisRoom = (() => {
    const p = effectiveOfficialPowers || {};
    if (p.isFullPower) return true;
    if (p.roomScope !== 'selected') return true;
    const allowed = new Set(
      (Array.isArray(p.allowedRoomIds) ? p.allowedRoomIds : []).flatMap((x) => normalizeScopeAlias(x))
    );
    if (allowed.size === 0) return false;
    const candidates = [
      room?.id,
      room?.roomId,
      room?.channelName,
      room?._id,
      room?.customDisplayId,
      room?.displayRoomId,
      room?.uniqueId,
      room?.legacyId,
      activeRoom?.id,
      activeRoom?.roomId,
      activeRoom?.channelName,
      activeRoom?.customDisplayId,
      activeRoom?.displayRoomId,
      activeRoom?.uniqueId,
      route?.params?.roomId,
      displayRoomId !== '—' ? displayRoomId : null,
      room?.ownerId,
      room?.hostId,
      seats?.[0]?.user?.userId,
      actualHostUserId,
    ].flatMap((v) => normalizeScopeAlias(v));
    return candidates.some((cand) => allowed.has(cand));
  })();

  const canBypassLockForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canBypassRoomLock ||
    roomOfficialPowers?.canGhostEntry ||
    (isPowerScopedToThisRoom && (effectiveOfficialPowers?.canBypassRoomLock || effectiveOfficialPowers?.canGhostEntry))
  );

  const canAssignRoomAdminForThisRoom = Boolean(
    isRoomOwner ||
    isContextOwnerMatch ||
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canAssignRoomAdmin ||
    (isPowerScopedToThisRoom && effectiveOfficialPowers?.canAssignRoomAdmin)
  );

  const canOfficialMuteForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canMuteAnyUser ||
    (isPowerScopedToThisRoom && effectiveOfficialPowers?.canMuteAnyUser)
  );

  const canOfficialChatBanForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canBanUser ||
    roomOfficialPowers?.canMuteAnyUser ||
    (isPowerScopedToThisRoom && (effectiveOfficialPowers?.canBanUser || effectiveOfficialPowers?.canMuteAnyUser))
  );

  const canOfficialKickForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canKickAnyUser ||
    (isPowerScopedToThisRoom && effectiveOfficialPowers?.canKickAnyUser)
  );

  const canOfficialLockForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    roomOfficialPowers?.canLockAnySeat ||
    (isPowerScopedToThisRoom && effectiveOfficialPowers?.canLockAnySeat)
  );

  const hasAnyOfficialPowerAccount = Boolean(
    isEffectiveGlobalRoomManager ||
    effectiveOfficialPowers?.canBanRoom ||
    effectiveOfficialPowers?.canBanUser ||
    effectiveOfficialPowers?.canBanDevice ||
    effectiveOfficialPowers?.canManageAdmins ||
    effectiveOfficialPowers?.canAssignRoomAdmin ||
    effectiveOfficialPowers?.canGhostEntry ||
    effectiveOfficialPowers?.canBypassRoomLock ||
    effectiveOfficialPowers?.canKickAnyUser ||
    effectiveOfficialPowers?.canMuteAnyUser ||
    effectiveOfficialPowers?.canLockAnySeat ||
    roomOfficialPowers?.canAssignRoomAdmin ||
    roomOfficialPowers?.canMuteAnyUser ||
    roomOfficialPowers?.canKickAnyUser ||
    roomOfficialPowers?.canLockAnySeat
  );

  const canOfficialCoHostForThisRoom = Boolean(
    hasAnyOfficialPowerAccount
  );

  const isOfficialModeratorForThisRoom = Boolean(
    isEffectiveGlobalRoomManager ||
    (roomOfficialPowers?.canAssignRoomAdmin || roomOfficialPowers?.canMuteAnyUser || roomOfficialPowers?.canKickAnyUser || roomOfficialPowers?.canBanUser || roomOfficialPowers?.canLockAnySeat) ||
    (isPowerScopedToThisRoom && (
      effectiveOfficialPowers?.canAssignRoomAdmin ||
      effectiveOfficialPowers?.canMuteAnyUser ||
      effectiveOfficialPowers?.canKickAnyUser ||
      effectiveOfficialPowers?.canBanUser ||
      effectiveOfficialPowers?.canLockAnySeat
    ))
  );

  const currentUserAllIds = [user?.userId, user?._id, user?.id, currentUserId].filter(Boolean).map(String);
  const isCurrentUserAdmin = Boolean(
    isRoomOwner ||
    isContextOwnerMatch ||
    isEffectiveGlobalRoomManager ||
    contextIsGlobalRoomManager ||
    isOfficialModeratorForThisRoom ||
    (Array.isArray(admins) && admins.some((admId) => currentUserAllIds.includes(String(admId))))
  );

  const stopMusicMixingRef = useRef(stopMusicMixing);
  stopMusicMixingRef.current = stopMusicMixing;

  const [isStealthMode, setIsStealthMode] = useState(Boolean(user?.officialPowers?.ghostSettings?.stealthEnabled));

  const handleOfficialBanRoom = () => {
    Alert.alert(
      'Terminate & Ban Room 🚫',
      'Are you sure you want to ban and terminate this voice room? All users will be immediately ejected and this room will be recorded as BANNED in the system & panel.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Ban',
          style: 'destructive',
          onPress: () => {
            const sock = getSocket();
            const targetRoomId = room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
            const mySpecialId = user?.specialCode || user?.specialId || user?.userId || 'Special ID';
            if (sock && targetRoomId) {
              sock.emit('voice_room:ban_room', {
                roomId: targetRoomId,
                specialId: mySpecialId,
                reason: `Terminated & banned by Special ID (${mySpecialId}).`,
              });
              AlertService.show('Room Banned 🚫', 'Voice room has been terminated & banned.', 'success');
              handleLeaveCompletely();
            }
          },
        },
      ]
    );
  };

  const handleOfficialBanUser = (targetUser) => {
    const targetUserId = String(targetUser?.userId || targetUser?.id || targetUser?._id || '');
    const targetName = targetUser?.name || targetUser?.userName || `User #${targetUserId}`;
    if (!targetUserId) return;

    Alert.alert(
      'Permanent User Ban 🚫',
      `Are you sure you want to permanently ban ${targetName} (ID: ${targetUserId})? Their account will be blocked and they will be immediately ejected from the platform.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Confirm Ban',
          style: 'destructive',
          onPress: () => {
            const sock = getSocket();
            const targetRoomId = room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
            if (sock) {
              sock.emit('voice_room:ban_user', {
                roomId: targetRoomId,
                targetUserId,
                reason: 'Officially banned via Mobile App Official Manager Power.',
              });
              setProfileModalVisible(false);
              AlertService.show('User Banned', `${targetName} has been banned and ejected.`, 'success');
            }
          },
        },
      ]
    );
  };

  const handleUnlockRoom = async (options = {}) => {
    if (options && options.alreadyUnlocked === true) { setCurrentRoomLocked(false); setHasRoomPin(false); setEditRoomLocked(false); setIsPinVerified(true); return; }
    try {
      const targetRoomId = currentRoomId || room?._id || room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
      const res = await apiUtil.post(`/voice-club/rooms/${targetRoomId}/lock`, {
        isLocked: false,
      });
      if (res.data?.success) {
        setCurrentRoomLocked(false);
        setHasRoomPin(false);
        setEditRoomLocked(false);
        setIsPinVerified(true);
        AlertService.show('Room Unlocked', 'Room is now public and unlocked', 'success');
      } else {
        AlertService.show('Notice', res.data?.message || 'Failed to unlock room', 'info');
      }
    } catch (e) {
      AlertService.show('Notice', e?.response?.data?.message || e?.message || 'Failed to unlock room', 'info');
    }
  };

  // Balance & Chat
  const [inputText, setInputText] = useState('');
  const chatListRef = useRef(null);
  const [chatContentWidth, setChatContentWidth] = useState(null);
  const textInputRef = useRef(null);

  // Seat Action Modal for Host/Admin
  const [selectedSeatForAction, setSelectedSeatForAction] = useState(null);
  const [seatActionModalVisible, setSeatActionModalVisible] = useState(false);
  const [inviteTargetSeatIndex, setInviteTargetSeatIndex] = useState(null);
  const [isChatBarExpanded, setIsChatBarExpanded] = useState(false);
  const [selectedChatMessage, setSelectedChatMessage] = useState(null);
  const [replyTargetMessage, setReplyTargetMessage] = useState(null);
  const isUserOnSeat = currentSeatIndex !== null && currentSeatIndex !== undefined && currentSeatIndex !== -1;

  useEffect(() => {
    if (!isChatBarExpanded) return undefined;
    const focusTimer = setTimeout(() => textInputRef.current?.focus(), 120);
    return () => clearTimeout(focusTimer);
  }, [isChatBarExpanded]);

  // Bullet Message (Danmaku "udte udte jaye")
  const [isBulletMode, setIsBulletMode] = useState(false);
  const [bulletMessages, setBulletMessages] = useState([]);
  const bulletTrackRef = useRef(0);
  const handledBulletMessageIdsRef = useRef(new Set());

  const triggerBulletMessage = useCallback((bulletData) => {
    const track = bulletTrackRef.current % 4;
    bulletTrackRef.current += 1;
    const newBullet = {
      ...bulletData,
      track,
    };
    setBulletMessages((prev) => [...prev, newBullet]);
  }, []);

  const handleRemoveBullet = (bulletId) => {
    setBulletMessages((prev) => prev.filter((b) => b.id !== bulletId));
  };

  useEffect(() => {
    const recentSlice = chatMessages.slice(-8);
    recentSlice.forEach((message) => {
      if (!message?.id || handledBulletMessageIdsRef.current.has(String(message.id))) return;
      handledBulletMessageIdsRef.current.add(String(message.id));
      if (handledBulletMessageIdsRef.current.size > 160) {
        const oldest = handledBulletMessageIdsRef.current.values().next().value;
        handledBulletMessageIdsRef.current.delete(oldest);
      }
      if (!message.isBullet) return;

      triggerBulletMessage({
        id: `bullet-${message.id}`,
        text: message.text || message.content || '',
        user: message.senderName || message.user || 'User',
        avatar: message.avatar || message.sender?.avatar,
      });
    });
  }, [chatMessages, triggerBulletMessage]);

  // Modals
  // New Enterprise Gift Flow Hooks
  const { diamondBalance, setDiamondBalance, deductLocalBalance } = useGiftBalance();
  const { activeAnimation, completeAnimation, enqueue: enqueueGiftAnimation, clearQueue: clearGiftQueue } = useGiftQueue();
  const pendingComboAnimRef = useRef(null);
  const [roomGiftNotifications, setRoomGiftNotifications] = useState([]);

  useEffect(() => {
    clearGiftQueue();
    setReactions([]);
    setSeatReactions({});
  }, [currentRoomId, clearGiftQueue]);

  // Register Host and Seats screen positions for Flight Animation targeting
  useEffect(() => {
    // 1. Host Seat 0 (Top Left of Featured Pair)
    const hostLayout = { x: width * 0.5 - 61 - 24, y: topSafeInset + 115, width: 56, height: 56 };
    receiverPositionRegistry.register('host', hostLayout);
    if (room?.hostId) receiverPositionRegistry.register(room.hostId, hostLayout);
    if (room?.ownerId) receiverPositionRegistry.register(room.ownerId, hostLayout);
    if (room?.hostName) receiverPositionRegistry.register(room.hostName, hostLayout);

    // 2. Co-Host Seat 1 (Top Right of Featured Pair)
    const coHostLayout = { x: width * 0.5 + 61 - 24, y: topSafeInset + 115, width: 56, height: 56 };
    receiverPositionRegistry.register('cohost', coHostLayout);

  }, [room?.hostId, room?.ownerId, room?.hostName, seats, seatCount, topSafeInset]);

  const [roomContributors, setRoomContributors] = useState([]);
  const contributorsRequest = useRef(0);

  const fetchRoomContributors = useCallback(async () => {
    const version = ++contributorsRequest.current;
    const activeRoomId = currentRoomId || room?.id || room?.roomId || route?.params?.roomId;
    if (!activeRoomId) return;
    try {
      const res = await apiUtil.get(`/voice-club/rooms/${activeRoomId}/contributors?period=daily`, { suppressGlobalError: true });
      if (version === contributorsRequest.current && res?.data?.success && Array.isArray(res.data.data?.contributors)) {
        setRoomContributors(res.data.data.contributors);
      }
    } catch (_) {}
  }, [currentRoomId, room?.id, room?.roomId, route?.params?.roomId]);

  useEffect(() => {
    setRoomContributors([]);
    fetchRoomContributors();
    const timer = setInterval(fetchRoomContributors, 15000);
    return () => {
      clearInterval(timer);
      contributorsRequest.current += 1;
    };
  }, [fetchRoomContributors]);

  const contributionDebounceRef = useRef(null);
  useEffect(() => () => {
    if (contributionDebounceRef.current) clearTimeout(contributionDebounceRef.current);
  }, []);

  const recordContribution = useCallback(() => {
    // Debounce HTTP contributor refresh during rapid gift bursts so VoiceRoom never lags
    if (contributionDebounceRef.current) clearTimeout(contributionDebounceRef.current);
    contributionDebounceRef.current = setTimeout(() => {
      fetchRoomContributors();
    }, 2500);
  }, [fetchRoomContributors]);

  const giftHook = useGift({
    availableReceivers: roomGiftRecipients(room, seats, user),
    roomId: currentRoomId,
    diamondBalance,
    deductLocalBalance,
    onGiftSentSuccess: (data) => {
      const giftName = sanitizeGiftName(data.gift?.name);
      const giftVisual = resolveGiftVisual(data.gift);
      const receiverNames = Array.isArray(data.receivers)
        ? data.receivers.map((r) => r.name).join(', ')
        : 'Host';
      const txId = data.transactionId || ('gift-local-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4));
      
      const sentDiamonds = Number(
        data.totalDiamonds ||
        data.totalPrice ||
        (Number(data.gift?.price || data.gift?.cost || 0) * (data.quantity || 1) * Math.max(1, Array.isArray(data.receivers) ? data.receivers.length : 1))
      ) || 0;
      recordContribution(user, sentDiamonds);

      setChatMessages((prev) => {
        if (prev.some((m) => m.id === txId || (data.transactionId && m.transactionId === data.transactionId))) {
          return prev;
        }
          return [
            ...prev.slice(-79),
            {
              id: txId,
              transactionId: data.transactionId || txId,
              type: 'gift',
              user: user?.name || 'You',
              avatar: user?.avatar || user?.image || null,
              gift: giftName,
              giftName: giftName,
              giftIcon: giftVisual.giftIcon,
              giftImage: giftVisual.giftImage || null,
              to: receiverNames,
              count: data.quantity || 1,
              combo: data.comboCount || 1,
              isSvip: Number(data.sender?.svipLevel || user?.svipLevel || 0) > 0,
              svipLevel: data.sender?.svipLevel || user?.svipLevel || null,
              timestamp: Date.now(),
            },
          ];
      });

      // Multi-sending patti support: Generate a separate notification patti for each receiver
      const recipients = Array.isArray(data.receivers) && data.receivers.length > 0
        ? data.receivers
        : (data.receiver ? [data.receiver] : [{ name: 'Host', avatar: '' }]);

      const newNotifs = recipients.map((rec, idx) => ({
        id: `notif_${txId}_${rec.id || rec.userId || idx}_${Math.random().toString(36).substr(2, 4)}`,
        senderId: user?.userId || user?._id || user?.id || 'you',
        senderName: user?.name || 'You',
        senderAvatar: user?.image || user?.avatar,
        giftId: data.gift?._id || data.gift?.id || giftName,
        giftName,
        giftIcon: giftVisual.giftIcon,
        giftImage: giftVisual.giftImage,
        quantity: data.quantity || 1,
        comboCount: data.comboCount || data.quantity || 1,
        receiverId: rec.id || rec._id || rec.userId || '',
        receiverText: rec.name || 'Recipient',
        receiverAvatar: rec.avatar || rec.image || '',
        receivers: [rec],
        timestamp: Date.now() + idx,
      }));

      setRoomGiftNotifications((prev) => mergeGiftNotificationList(prev, newNotifs));

      const localAnimation = {
        id: 'anim-' + Date.now(),
        gift: data.gift,
        sender: { id: user?.userId || 'you', name: user?.name || 'You', avatar: user?.avatar },
        receivers: data.receivers,
        quantity: data.quantity || 1,
        comboCount: data.comboCount || 1,
        animationType: data.gift?.animationType || 'PARTICLE',
        duration: data.gift?.duration,
      };
      if (hasPlayableGiftVisual(localAnimation)) {
        // Defer full-screen gift animation until combo finishes (Stage 1: fly to avatar -> Stage 2: Combo -> Stage 3: final animation)
        pendingComboAnimRef.current = localAnimation;
      }
    },
  });

  useGiftSocket({
    roomId: currentRoomId,
    currentUserId: user?.userId || user?._id || user?.id,
    currentUser: user,
    onGiftReceived: (payload) => {
      if (payload.sender && payload.gift) {
        const myId = user?.userId || user?._id || user?.id;
        const senderId = payload.sender.userId || payload.sender.id || payload.sender._id;
        if (myId && senderId && String(myId) === String(senderId)) {
          return; // Already added locally by sender
        }
        const receiverText = Array.isArray(payload.receivers) && payload.receivers.length > 0
          ? payload.receivers.map((r) => r.name || 'Recipient').join(', ')
          : payload.receiver?.name || 'Everyone';
        const recDiamonds = Number(
          payload.totalDiamonds ||
          payload.totalPrice ||
          (Number(payload.gift?.price || payload.gift?.cost || 0) * (payload.quantity || 1))
        ) || 0;
        recordContribution(payload.sender, recDiamonds);

        const giftVisual = resolveGiftVisual({
          ...payload.gift,
          giftImage: payload.gift.image || payload.gift.giftImage || payload.giftImage,
          giftIcon: payload.gift.icon || payload.giftIcon,
        });
        const msgId = 'gift-sock-' + (payload.transactionId || Date.now());
        setChatMessages((prev) => {
          if (prev.some((m) => m.id === msgId || (payload.transactionId && m.transactionId === payload.transactionId))) {
            return prev;
          }
          return [
            ...prev.slice(-79),
            {
              id: msgId,
              transactionId: payload.transactionId,
              type: 'gift',
              user: payload.sender.name || 'User',
              avatar: payload.sender.avatar || payload.sender.image || null,
              gift: sanitizeGiftName(payload.gift.name),
              giftName: sanitizeGiftName(payload.gift.name),
              giftIcon: giftVisual.giftIcon,
              giftImage: giftVisual.giftImage || null,
              to: receiverText,
              count: payload.quantity || 1,
              combo: payload.comboCount || payload.combo || 1,
              isSvip: Number(payload.sender.svipLevel || payload.sender.svip || 0) > 0,
              svipLevel: payload.sender.svipLevel || payload.sender.svip || null,
              timestamp: Date.now(),
            },
          ];
        });
      }
    },
    onGiftAnimation: (animPayload) => {
      if (hasPlayableGiftVisual(animPayload)) {
        enqueueGiftAnimation(animPayload);
      }
    },
    onRoomNotification: (notif) => {
      if (notif) {
        setRoomGiftNotifications((prev) => mergeGiftNotificationList(prev, notif));
      }
    },
  });


  const [giftPanelVisible, setGiftPanelVisible] = useState(false);
  const giftModalVisible = giftPanelVisible;
  const setGiftModalVisible = setGiftPanelVisible;

  const [exitModalVisible, setExitModalVisible] = useState(false);



  const [roomMenuModalVisible, setRoomMenuModalVisible] = useState(false);
  const [emojiModalVisible, setEmojiModalVisible] = useState(false);
  const [messageModalVisible, setMessageModalVisible] = useState(false);
  const [activeGiftTab, setActiveGiftTab] = useState('Gift');
  const [profileModalVisible, setProfileModalVisible] = useState(false);
  const [selectedProfileUser, setSelectedProfileUser] = useState(null);
  const [selfSeatModalVisible, setSelfSeatModalVisible] = useState(false);
  const [wealthModalVisible, setWealthModalVisible] = useState(false);
  const [onlineUsersModalVisible, setOnlineUsersModalVisible] = useState(false);
  const [pkPanelTrigger, setPkPanelTrigger] = useState(0);
  const [crossRoomPkModalVisible, setCrossRoomPkModalVisible] = useState(false);
  const [watchTogetherActive, setWatchTogetherActive] = useState(false);
  const [teamBattleState, setTeamBattleState] = useState(null);
  const [activeWatchSession, setActiveWatchSession] = useState(null);
  const [isYoutubeFullscreen, setIsYoutubeFullscreen] = useState(false);
  const [ytSearchModalVisible, setYtSearchModalVisible] = useState(false);

  const handleOpenWatchSearch = useCallback(() => {
    setYtSearchModalVisible(true);
  }, []);

  const handleCloseWatchPlayer = useCallback(() => {
    setIsYoutubeFullscreen(false);
    setWatchTogetherActive(false);
    setActiveWatchSession(null);
  }, []);
  const [calculatorModalVisible, setCalculatorModalVisible] = useState(false);
  const [calculatorSession, setCalculatorSession] = useState(null);

  useEffect(() => {
    const sock = getSocket();
    if (!sock) return;

    const handleCalcStarted = (data) => {
      console.log('[VoiceRoom] Calculator started:', data);
      setCalculatorSession(data);
      const starter = data?.startedBy?.name || 'Host';
      setChatMessages((prev) => [
        ...prev,
        {
          id: `calc_start_${Date.now()}_${Math.random()}`,
          text: `Calculator opened by ${starter}. ⭐777`,
          isSystem: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    };

    const handleCalcUpdated = (data) => {
      setCalculatorSession(data);
    };

    const handleCalcEnded = (data) => {
      console.log('[VoiceRoom] Calculator ended:', data);
      setCalculatorSession(data);
      const sup = data?.topSupporter?.name || 'None';
      const charm = data?.topCharming?.name || 'None';
      setChatMessages((prev) => [
        ...prev,
        {
          id: `calc_end_${Date.now()}_${Math.random()}`,
          text: `Calculator closed. The top supporter is ${sup}. The top charming is ${charm}.`,
          isSystem: true,
          createdAt: new Date().toISOString(),
        },
      ]);
    };

    sock.on('room:calculator:started', handleCalcStarted);
    sock.on('room:calculator:updated', handleCalcUpdated);
    sock.on('room:calculator:ended', handleCalcEnded);

    const targetRoomId = currentRoomId || room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
    if (targetRoomId) {
      sock.emit('room:calculator:get', { roomId: targetRoomId }, (res) => {
        if (res?.success && res?.data) {
          setCalculatorSession(res.data);
        }
      });
    }

    return () => {
      sock.off('room:calculator:started', handleCalcStarted);
      sock.off('room:calculator:updated', handleCalcUpdated);
      sock.off('room:calculator:ended', handleCalcEnded);
    };
  }, [currentRoomId, room?.id, room?.roomId, room?.channelName]);

  const handleStartCalculator = (theme, durationMins) => {
    return new Promise((resolve, reject) => {
      const sock = getSocket();
      const targetRoomId = currentRoomId || room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
      if (!sock) {
        AlertService.show('Error', 'Network connection unavailable', 'error');
        return reject(new Error('No socket'));
      }
      sock.emit(
        'room:calculator:start',
        { roomId: targetRoomId, theme, durationMins },
        (res) => {
          if (res?.success) {
            setCalculatorSession(res.data);
            AlertService.show('Started', `Calculator "${theme}" started for ${durationMins} mins!`, 'success');
            resolve(res.data);
          } else {
            AlertService.show('Notice', res?.message || 'Could not start calculator', 'error');
            reject(new Error(res?.message));
          }
        }
      );
    });
  };

  const handleEndCalculator = () => {
    return new Promise((resolve, reject) => {
      const sock = getSocket();
      const targetRoomId = currentRoomId || room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
      if (!sock) return reject(new Error('No socket'));
      sock.emit('room:calculator:end', { roomId: targetRoomId }, (res) => {
        if (res?.success) {
          setCalculatorSession(res.data);
          AlertService.show('Ended', 'Calculator ended.', 'info');
          resolve(res.data);
        } else {
          AlertService.show('Notice', res?.message || 'Could not end calculator', 'error');
          reject(new Error(res?.message));
        }
      });
    });
  };

  const handleShareCalculator = (session) => {
    const sock = getSocket();
    const targetRoomId = currentRoomId || room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
    if (sock && targetRoomId) {
      sock.emit('voice_room:send_chat', {
        roomId: targetRoomId,
        message: `🌟 Join our Calculator activity: "${session?.theme || 'Charm'}"!`,
      });
    }
    AlertService.show('Shared', 'Shared to room chat!', 'success');
  };

  const handleOpenCalculator = useCallback(() => {
    if (calculatorSession?.status !== 'active') {
      setCalculatorSession(null);
    }
    setCalculatorModalVisible(true);
  }, [calculatorSession]);

  const handleNextMusicTrack = useCallback(() => {
    const list = [
      { id: 's1', title: 'Club Party Beats 2026 🎧', artist: 'DJ Yaro Live', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3' },
      { id: 's2', title: 'Lofi Chill Vibes ☕', artist: 'Night Owl Club', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3' },
      { id: 's3', title: 'Bollywood Party Remix 💃', artist: 'Desi Club Mix', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-3.mp3' },
      { id: 's4', title: 'Deep Bass EDM Blast 🔊', artist: 'Electro Wave', uri: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-4.mp3' },
    ];
    let nextIdx = 0;
    if (currentTrack) {
      const idx = list.findIndex(t => t.uri === currentTrack.uri || t.id === currentTrack.id);
      if (idx >= 0) nextIdx = (idx + 1) % list.length;
    }
    const nextSong = list[nextIdx];
    if (startMusicMixing) {
      startMusicMixing(nextSong.uri, nextSong.title, nextSong.artist);
    }
  }, [currentTrack, startMusicMixing]);

  const hasActiveRoomLock = React.useMemo(() => {
    if (isEffectiveGlobalRoomManager) return true;
    const nowMs = Date.now();
    if (user?.roomLockExpiresAt && new Date(user.roomLockExpiresAt).getTime() > nowMs) return true;
    if (Array.isArray(user?.storeInventory)) {
      return user.storeInventory.some((it) => {
        const cat = String(it?.category || '').trim().toLowerCase();
        if (cat !== 'room lock' && cat !== 'room_lock') return false;
        return !it?.expiresAt || new Date(it.expiresAt).getTime() > nowMs;
      });
    }
    return false;
  }, [isEffectiveGlobalRoomManager, user?.roomLockExpiresAt, user?.storeInventory]);

  const [dynamicVideoAccess, setDynamicVideoAccess] = useState(false);

  useEffect(() => {
    let alive = true;
    apiUtil.get('/user/profile').then(res => {
      if (!alive) return;
      const profile = res?.data?.data || res?.data?.user || res?.data;
      if (profile && (profile.hasVideoAccess || profile.canWatchTogether || profile.videoAccess || profile.permissions?.hasVideoAccess)) {
        setDynamicVideoAccess(true);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const isOfficialVideoOverride = Boolean(
    isEffectiveGlobalRoomManager ||
    user?.officialPowers?.isFullPower ||
    user?.officialPowers?.canWatchTogether ||
    user?.officialPowers?.hasVideoAccess ||
    ['owner', 'admin', 'superadmin', 'super_admin', 'operator', 'official'].includes(String(user?.role || '').toLowerCase())
  );
  const isVideoRoomType = Boolean(
    String(room?.roomType || '').toLowerCase() === 'video' ||
    /video/i.test(String(room?.category || ''))
  );
  const hasVideoAccess = Boolean(
    isOfficialVideoOverride ||
    (isVideoRoomType && (isRoomOwner || isCurrentUserAdmin || isContextOwnerMatch || isEffectiveGlobalRoomManager))
  );

  useEffect(() => {
    try {
      if (!DeviceEventEmitter || typeof DeviceEventEmitter.addListener !== 'function') return;
      const sub = DeviceEventEmitter.addListener('user:video_permission_updated', (data) => {
        try {
          const isTarget = [user?.userId, user?._id, user?.id].some(
            (id) => [data?.userId, data?.userDbId].some((target) => target != null && String(target) === String(id))
          );
          if (isTarget && !data?.hasVideoAccess && !data?.canWatchTogether) {
            setYtSearchModalVisible(false);
          }
        } catch (innerErr) {
          console.warn('[VoiceRoom] Video permission listener error:', innerErr);
        }
      });
      return () => {
        try { sub?.remove(); } catch (_) {}
      };
    } catch (e) {
      console.warn('[VoiceRoom] Failed to attach video permission listener:', e);
    }
  }, [user]);

  useEffect(() => {
    const targetRoomId = currentRoomId || room?.id || room?.roomId;
    if (!targetRoomId) return;
    let alive = true;
    const syncActiveWatch = () => {
      apiUtil.get(`/voice-club/rooms/${targetRoomId}/watch`, { suppressGlobalError: true }).then((res) => {
        if (!alive) return;
        const data = res?.data?.data || res?.data;
        if (data && data.videoId && data.isActive !== false) {
          setActiveWatchSession(data);
          setWatchTogetherActive(true);
        }
      }).catch(() => {});
    };
    syncActiveWatch();

    const sock = getSocket();
    const handleRoomWatchStarted = (data) => {
      if (!alive || !data?.videoId) return;
      setActiveWatchSession(data);
      setWatchTogetherActive(true);
    };
    const handleRoomWatchClosed = () => {
      if (!alive) return;
      setIsYoutubeFullscreen(false);
      setWatchTogetherActive(false);
      setActiveWatchSession(null);
    };
    if (sock) {
      sock.on('connect', syncActiveWatch);
      sock.on('roomWatch:videoSelected', handleRoomWatchStarted);
      sock.on('roomWatch:syncState', handleRoomWatchStarted);
      sock.on('roomWatch:play', handleRoomWatchStarted);
      sock.on('roomWatch:sessionClosed', handleRoomWatchClosed);
    }

    // Fallback periodic sync in case a socket event was missed during reconnect or ID alias mismatch
    const pollTimer = setInterval(() => {
      if (alive) syncActiveWatch();
    }, 15000);

    return () => {
      alive = false;
      clearInterval(pollTimer);
      if (sock) {
        sock.off('connect', syncActiveWatch);
        sock.off('roomWatch:videoSelected', handleRoomWatchStarted);
        sock.off('roomWatch:syncState', handleRoomWatchStarted);
        sock.off('roomWatch:play', handleRoomWatchStarted);
        sock.off('roomWatch:sessionClosed', handleRoomWatchClosed);
      }
    };
  }, [currentRoomId, room?.id, room?.roomId]);
  const [gamesModalVisible, setGamesModalVisible] = useState(false);
  const [roomBonds, setRoomBonds] = useState([]);

  const seatedUserIdsKey = useMemo(() => {
    const ids = (Array.isArray(seats) ? seats : [])
      .map((s) => s?.user?._id || s?.user?.id || s?.user?.userId)
      .filter(Boolean)
      .map(String);
    return Array.from(new Set(ids)).sort().join(',');
  }, [seats]);

  useEffect(() => {
    let alive = true;
    if (!seatedUserIdsKey || !seatedUserIdsKey.includes(',')) {
      setRoomBonds([]);
      return undefined;
    }
    const fetchRoomBonds = () => {
      apiUtil
        .get(`/couple/room-bonds?userIds=${encodeURIComponent(seatedUserIdsKey)}`, { suppressGlobalError: true })
        .then((res) => {
          if (!alive) return;
          const payload = res?.data?.data || res?.data || {};
          if (payload.isCpEnabled === false) {
            setRoomBonds([]);
          } else {
            setRoomBonds(Array.isArray(payload.bonds) ? payload.bonds : []);
          }
        })
        .catch(() => {});
    };
    fetchRoomBonds();
    const sock = getSocket();
    const handleBondUpdated = () => fetchRoomBonds();
    if (sock) sock.on('relationship:updated', handleBondUpdated);
    return () => {
      alive = false;
      if (sock) sock.off('relationship:updated', handleBondUpdated);
    };
  }, [seatedUserIdsKey]);
  const [activeGame, setActiveGame] = useState(null);
  const [isGameMinimized, setIsGameMinimized] = useState(false);
  const [isGameFullscreen, setIsGameFullscreen] = useState(false);
  const [activeGameSessionUrl, setActiveGameSessionUrl] = useState('');
  const [activeGameSessionId, setActiveGameSessionId] = useState('');
  const [activeGameTicket, setActiveGameTicket] = useState('');
  const gameLaunchSeqRef = useRef(0);

  const handleSelectGame = async (game) => {
    setGamesModalVisible(false);
    const launchId = ++gameLaunchSeqRef.current;
    // Open modal immediately on tap so user sees themed loader instead of delayed/dead tap
    setActiveGame(game);
    setActiveGameSessionUrl('');
    setActiveGameSessionId('');
    setActiveGameTicket('');
    setIsGameMinimized(false);
    setIsGameFullscreen(false);
    if (typeof fetchUserProfile === 'function') {
      fetchUserProfile().catch(() => {});
    }
    try {
      const roomId =
        currentRoomId ||
        room?.channelName ||
        room?.id ||
        room?.roomId ||
        room?._id ||
        'global_room';
      const result = await gameSessionManager.launchGame({
        game,
        roomId,
        currentUser: user || {},
      });
      if (launchId !== gameLaunchSeqRef.current) return;
      if (result.success && result.sessionUrl) {
        if (typeof result.balance === 'number') {
          updateDiamonds?.(result.balance);
        }
        setActiveGameSessionUrl(result.sessionUrl);
        setActiveGameSessionId(gameSessionManager.getSessionId());
        setActiveGameTicket(gameSessionManager.getLaunchTicket());
      } else {
        setActiveGame(null);
        AlertService.show('Game Launch Error', result.error || 'Failed to start game session', 'error');
      }
    } catch (err) {
      if (launchId !== gameLaunchSeqRef.current) return;
      setActiveGame(null);
      AlertService.show('Game Error', err?.message || 'Could not launch game', 'error');
    }
  };

  const handleCloseGame = async () => {
    ++gameLaunchSeqRef.current;
    try {
      await gameSessionManager.exitGame();
    } catch {}
    setActiveGame(null);
    setActiveGameSessionUrl('');
    setActiveGameSessionId('');
    setActiveGameTicket('');
    setIsGameMinimized(false);
    setIsGameFullscreen(false);
  };

  useEffect(() => {
    const unsubWallet = gameBridge.on('WALLET_REFRESH_REQUEST', (payload) => {
      if (typeof payload?.balanceAfter === 'number') {
        updateDiamonds?.(payload.balanceAfter);
      } else if (typeof fetchUserProfile === 'function') {
        fetchUserProfile();
      }
    });
    const unsubRecharge = gameBridge.on('OPEN_RECHARGE', () => {
      setIsGameMinimized(true);
      navigation.navigate('Recharge');
    });
    return () => {
      unsubWallet();
      unsubRecharge();
    };
  }, [fetchUserProfile, navigation, updateDiamonds]);
  const topRoomContributors = useMemo(() => {
    const list = Array.isArray(roomContributors) ? roomContributors : [];
    return [...list]
      .filter((u) => Number(u.points || u.wealthPoints || u.diamonds || u.totalDiamonds || u.totalSent || 0) > 0)
      .sort((a, b) =>
        Number(b.wealthPoints || b.points || b.diamonds || b.totalDiamonds || b.totalSent || 0) -
        Number(a.wealthPoints || a.points || a.diamonds || a.totalDiamonds || a.totalSent || 0),
      )
      .slice(0, 3);
  }, [roomContributors]);

  // Room Details and Settings Modals
  const [currentRoomTitle, setCurrentRoomTitle] = useState(room.title);
  const [currentRoomCover, setCurrentRoomCover] = useState(room.coverImage);
  const [currentRoomAbout, setCurrentRoomAbout] = useState(room.about || '');
  const [currentSeatCount, setCurrentSeatCount] = useState(room.seatCount || 8);
  const [currentRoomLocked, setCurrentRoomLocked] = useState(Boolean(room.isLocked || /private\s*\(pin\)/i.test(room.mode || '')));
  const [hasRoomPin, setHasRoomPin] = useState(Boolean(room.hasPin || room.pin || room.isLocked || /private\s*\(pin\)/i.test(room.mode || '')));
  const [isPinVerified, setIsPinVerified] = useState(Boolean(route?.params?.isPinVerified));

  useEffect(() => {
    if (room?.title && room.title !== currentRoomTitle) {
      setCurrentRoomTitle(room.title);
    }
    if (room?.coverImage && room.coverImage !== currentRoomCover) {
      setCurrentRoomCover(room.coverImage);
    }
    if (room?.about !== undefined && room.about !== currentRoomAbout) {
      setCurrentRoomAbout(room.about);
    }
  }, [room?.title, room?.coverImage, room?.about]);

  // Verification belongs to this room, never to a previous room session.
  useEffect(() => {
    setIsPinVerified(Boolean(route?.params?.isPinVerified && String(route?.params?.room?.id || route?.params?.roomId || '') === String(room.id || room.roomId)));
  }, [room.id, room.roomId]);
  useEffect(() => {
    if (room.pinRequiredAt) { setIsPinVerified(false); setRoomLockModalMode('enter_pin'); setRoomLockModalVisible(true); }
  }, [room.pinRequiredAt]);
  // Prompt PIN when a member enters a locked room
  useEffect(() => {
    const isLocked = Boolean(currentRoomLocked || room.isLocked || /private\s*\(pin\)/i.test(room.mode || ''));
    if (isLocked && !canBypassLockForThisRoom && !isRoomOwner && !isPinVerified) {
      setRoomLockModalMode('enter_pin');
      setRoomLockModalVisible(true);
    }
  }, [currentRoomLocked, room.isLocked, room.mode, canBypassLockForThisRoom, isRoomOwner, isPinVerified]);

  const [roomDetailsModalVisible, setRoomDetailsModalVisible] = useState(false);
  const [seatApplyMode, setSeatApplyMode] = useState(String(room?.seatApplyMode || 'free').toLowerCase() === 'request' ? 'request' : 'free');
  const [pendingSeatRequests, setPendingSeatRequests] = useState([]);

  useEffect(() => {
    const sock = getSocket();
    if (!sock || !activeRoomId) return undefined;
    const handleModeUpdate = (payload) => {
      if (!payload) return;
      const mode = String(payload.seatApplyMode || 'free').toLowerCase() === 'request' ? 'request' : 'free';
      setSeatApplyMode(mode);
      if (mode === 'free') setPendingSeatRequests([]);
    };
    const handleRequestsUpdate = (payload) => {
      if (Array.isArray(payload?.pendingSeatRequests)) {
        setPendingSeatRequests(payload.pendingSeatRequests);
      }
    };
    sock.on('voice_room:seat_apply_mode_updated', handleModeUpdate);
    sock.on('voice_room:seat_requests_updated', handleRequestsUpdate);
    return () => {
      sock.off('voice_room:seat_apply_mode_updated', handleModeUpdate);
      sock.off('voice_room:seat_requests_updated', handleRequestsUpdate);
    };
  }, [activeRoomId]);

  const handleRespondSeatRequest = useCallback((targetUserId, action) => {
    const sock = getSocket();
    if (!sock || !activeRoomId || !targetUserId) return;
    sock.emit('voice_room:respond_seat_request', {
      roomId: activeRoomId,
      targetUserId: String(targetUserId),
      action,
    });
  }, [activeRoomId]);
  const [groupModalVisible, setGroupModalVisible] = useState(false);
  const [roomSettingsModalVisible, setRoomSettingsModalVisible] = useState(false);
  const [isSavingRoomSettings, setIsSavingRoomSettings] = useState(false);

  // Edit settings form state
  const [editRoomName, setEditRoomName] = useState(room.title || '');
  const [editRoomCover, setEditRoomCover] = useState(room.coverImage);
  const [pendingRoomCoverUpload, setPendingRoomCoverUpload] = useState(null);
  const [editRoomAbout, setEditRoomAbout] = useState(room.about || '');
  const [editSeatCount, setEditSeatCount] = useState(room.seatCount || 8);
  const [editRoomLocked, setEditRoomLocked] = useState(Boolean(room.isLocked || /private\s*\(pin\)/i.test(room.mode || '')));
  const [editRoomPin, setEditRoomPin] = useState('');

  // Refs to avoid stale closures in Android hardwareBackPress handler
  const isChatBarExpandedRef = useRef(false);
  isChatBarExpandedRef.current = isChatBarExpanded;
  const isKeyboardVisibleRef = useRef(false);
  isKeyboardVisibleRef.current = isKeyboardVisible;

  const modalsStateRef = useRef({});
  modalsStateRef.current = {
    isChatBarExpanded,
    isKeyboardVisible,
    exitModalVisible,
    giftPanelVisible,
    roomMenuModalVisible,
    toolsModalVisible,
    emojiModalVisible,
    messageModalVisible,
    roomTasksVisible,
    roomSupportVisible,
    roomDetailsModalVisible,
    groupModalVisible,
    roomSettingsModalVisible,
    profileModalVisible,
    wealthModalVisible,
    onlineUsersModalVisible,
    seatSkinModalVisible,
    themeModalVisible,
    seatLayoutModalVisible,
    musicModalVisible,
    selfSeatModalVisible,
    seatActionModalVisible,
  };

  useEffect(() => {
    if (!isRoomFocused) {
      return undefined;
    }
    const onBackPress = () => {
      if (typeof navigation?.isFocused === 'function' && !navigation.isFocused()) {
        return false;
      }
      const s = modalsStateRef.current;

      // 1. If room chat input is open or keyboard is visible, dismiss it immediately!
      if (s.isChatBarExpanded || s.isKeyboardVisible) {
        setIsChatBarExpanded(false);
        Keyboard.dismiss();
        return true;
      }

      // 2. If exit modal is already visible, dismiss it
      if (s.exitModalVisible) {
        setExitModalVisible(false);
        return true;
      }

      // 3. If any room sheet / modal is open, dismiss it first
      if (s.giftPanelVisible) {
        setGiftPanelVisible(false);
        return true;
      }
      if (s.toolsModalVisible || s.roomMenuModalVisible) {
        setToolsModalVisible(false);
        setRoomMenuModalVisible(false);
        return true;
      }
      if (s.roomTasksVisible) {
        setRoomTasksVisible(false);
        return true;
      }
      if (s.roomSupportVisible) {
        setRoomSupportVisible(false);
        return true;
      }
      if (s.emojiModalVisible) {
        setEmojiModalVisible(false);
        return true;
      }
      if (s.messageModalVisible) {
        setMessageModalVisible(false);
        return true;
      }
      if (s.wealthModalVisible) {
        setWealthModalVisible(false);
        return true;
      }
      if (s.onlineUsersModalVisible) {
        setOnlineUsersModalVisible(false);
        return true;
      }
      if (s.profileModalVisible) {
        setProfileModalVisible(false);
        return true;
      }
      if (s.roomDetailsModalVisible) {
        setRoomDetailsModalVisible(false);
        return true;
      }
      if (s.groupModalVisible) {
        setGroupModalVisible(false);
        return true;
      }
      if (s.roomSettingsModalVisible) {
        setRoomSettingsModalVisible(false);
        return true;
      }
      if (s.seatSkinModalVisible) {
        setSeatSkinModalVisible(false);
        return true;
      }
      if (s.themeModalVisible) {
        setThemeModalVisible(false);
        return true;
      }
      if (s.seatLayoutModalVisible) {
        setSeatLayoutModalVisible(false);
        return true;
      }
      if (s.musicModalVisible) {
        setMusicModalVisible(false);
        return true;
      }
      if (s.selfSeatModalVisible) {
        setSelfSeatModalVisible(false);
        return true;
      }
      if (s.seatActionModalVisible) {
        setSeatActionModalVisible(false);
        return true;
      }

      // 4. Fallback: prompt room exit confirmation modal
      setExitModalVisible(true);
      return true;
    };

    const sub = BackHandler.addEventListener('hardwareBackPress', onBackPress);
    return () => sub.remove();
  }, [isRoomFocused, navigation]);

  useEffect(() => {
    const about = room.about || '';
    const locked = Boolean(room.isLocked || /private\s*\(pin\)/i.test(room.mode || ''));
    setCurrentRoomTitle(room.title || 'Voice Room');
    setCurrentRoomCover(room.coverImage || '');
    setCurrentRoomAbout(about);
    setCurrentSeatCount(room.seatCount || 8);
    setCurrentRoomLocked(locked);
    setHasRoomPin(Boolean(room.hasPin || room.pin));
    setRoomAnnouncement(about);

    // Refresh the editor whenever it opens or a different room is loaded. Keep
    // drafts untouched while the host is actively editing the form.
    if (!roomSettingsModalVisible) {
      setEditRoomName(room.title || '');
      setEditRoomCover(room.coverImage || '');
      setPendingRoomCoverUpload(null);
      setEditRoomAbout(about);
      setEditSeatCount(room.seatCount || 8);
      setEditRoomLocked(locked);
      setEditRoomPin('');
    }
  }, [room.id, room.title, room.coverImage, room.about, room.seatCount, room.isLocked, room.mode, room.hasPin, room.pin, roomSettingsModalVisible]);

  const openRoomSettings = () => {
    const about = room.about || '';
    const locked = Boolean(room.isLocked || /private\s*\(pin\)/i.test(room.mode || ''));
    setEditRoomName(room.title || '');
    setEditRoomCover(room.coverImage || '');
    setPendingRoomCoverUpload(null);
    setEditRoomAbout(about);
    setEditSeatCount(room.seatCount || 8);
    setEditRoomLocked(locked);
    setHasRoomPin(Boolean(room.hasPin || room.pin));
    setEditRoomPin('');
    setRoomSettingsModalVisible(true);
  };

  const persistRoomSettings = async (settings) => {
    const targetRoomId = room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
    const response = await apiUtil.post('/voice-room/create-or-update', {
      ...settings,
      roomId: targetRoomId,
      channelName: targetRoomId,
    });
    if (!response.data?.success) {
      throw new Error(response.data?.message || 'Room settings save nahi ho sakin.');
    }

    const canonicalRoom = response.data?.data?.room || {};
    const savedSettings = {
      title: canonicalRoom.title || settings.title,
      coverImage: canonicalRoom.coverImage || settings.coverImage || '',
      about: canonicalRoom.about ?? settings.about ?? '',
      seatCount: canonicalRoom.seatCount || settings.seatCount || 8,
      category: canonicalRoom.category || settings.category || 'Music 🎵',
      mode: canonicalRoom.mode || settings.mode || 'Public',
      isLocked: typeof canonicalRoom.isLocked === 'boolean' ? canonicalRoom.isLocked : Boolean(settings.isLocked),
      hasPin: typeof canonicalRoom.hasPin === 'boolean' ? canonicalRoom.hasPin : Boolean(settings.isLocked && (settings.pin || hasRoomPin)),
    };

    const roomUserId = String(user?.userId || user?.meethiId || user?._id || room.id || room.roomId || '');
    const config = { ...savedSettings };
    await Promise.all([
      AsyncStorage.setItem('@yaro_my_room_config', JSON.stringify(config)),
      AsyncStorage.setItem(`@yaro_room_created_${roomUserId}`, JSON.stringify(config)),
    ]).catch((cacheError) => console.log('Room cache sync warning:', cacheError?.message || cacheError));

    setCurrentRoomTitle(savedSettings.title);
    setCurrentRoomCover(savedSettings.coverImage);
    setCurrentRoomAbout(savedSettings.about);
    setCurrentSeatCount(savedSettings.seatCount);
    setCurrentRoomLocked(savedSettings.isLocked);
    setHasRoomPin(savedSettings.hasPin);
    setRoomAnnouncement(savedSettings.about);
    setEditRoomName(savedSettings.title);
    setEditRoomCover(savedSettings.coverImage);
    setEditRoomAbout(savedSettings.about);
    setEditSeatCount(savedSettings.seatCount);
    setEditRoomLocked(savedSettings.isLocked);
    setEditRoomPin('');
    setPendingRoomCoverUpload(null);

    updateRoomDetails(savedSettings);
    return savedSettings;
  };

  const handleSaveRoomSettings = async (updates) => {
    if (isSavingRoomSettings) return;
    if (updates?.seatApplyMode !== undefined) {
      const nextMode = updates.seatApplyMode === 'request' ? 'request' : 'free';
      const sock = getSocket();
      if (sock && activeRoomId) {
        sock.emit('voice_room:set_seat_apply_mode', { roomId: activeRoomId, seatApplyMode: nextMode });
      }
      setSeatApplyMode(nextMode);
      AlertService.show(
        'Seat Apply Mode Updated',
        nextMode === 'request'
          ? 'Request Mode ON: Users must request approval before sitting on a seat.'
          : 'Free Mode ON: Users can sit directly on any available seat.',
        'success'
      );
      return;
    }

    const titleToSave = (updates?.title !== undefined ? updates.title : editRoomName).trim();
    if (!titleToSave) {
      AlertService.show('Required', 'Please enter a valid room title', 'error');
      return;
    }

    if (!updates && editRoomLocked && editRoomPin && editRoomPin.length !== 4) {
      AlertService.show('PIN Required', 'PIN 4 digits ka hona chahiye.', 'error');
      return;
    }

    if (!updates && editRoomLocked && !editRoomPin && !hasRoomPin) {
      AlertService.show('PIN Required', 'Please enter a 4-digit PIN for passcode lock', 'error');
      return;
    }

    setIsSavingRoomSettings(true);
    try {
      let coverImageToSave = updates?.coverImage !== undefined ? updates.coverImage : editRoomCover;
      const assetToUpload = updates?.imageAsset || pendingRoomCoverUpload;

      if (assetToUpload) {
        AlertService.show('Uploading', 'Room DP upload ho raha hai...', 'info');
        const uploadData = new FormData();
        uploadData.append('file', {
          uri: assetToUpload.uri,
          type: assetToUpload.type || 'image/jpeg',
          name: assetToUpload.name || `room-cover-${Date.now()}.jpg`,
        });
        const uploadResponse = await apiUtil.post('/upload/room-cover', uploadData);
        if (!uploadResponse.data?.success || !uploadResponse.data?.data?.url) {
          throw new Error(uploadResponse.data?.message || 'Room DP upload nahi ho saka.');
        }
        coverImageToSave = uploadResponse.data.data.url;
      } else if (!updates && /^(file|content):\/\//i.test(String(coverImageToSave || ''))) {
        AlertService.show('Room DP Required', 'Room DP ko dobara select karein, phir save karein.', 'error');
        setIsSavingRoomSettings(false);
        return;
      }

      const aboutToSave = (updates?.about !== undefined ? updates.about : editRoomAbout).trim();
      const seatCountToSave = updates?.seatCount !== undefined ? updates.seatCount : editSeatCount;

      await persistRoomSettings({
        title: titleToSave,
        coverImage: coverImageToSave,
        about: aboutToSave,
        seatCount: seatCountToSave,
        category: room.category || 'Music 🎵',
        mode: editRoomLocked ? 'Private (PIN)' : 'Public',
        isLocked: editRoomLocked,
        pin: editRoomLocked ? (editRoomPin || undefined) : '',
      });
      setCurrentRoomTitle(titleToSave);
      setCurrentRoomAbout(aboutToSave);
      setCurrentRoomCover(coverImageToSave);
      setEditRoomName(titleToSave);
      setEditRoomAbout(aboutToSave);
      setEditRoomCover(coverImageToSave);
      setPendingRoomCoverUpload(null);
      AlertService.show('Settings Saved', 'Room settings saved and applied successfully!', 'success');
    } catch (e) {
      console.log('Error saving room config', e?.message || e);
      AlertService.show('Save Failed', e?.message || 'Room settings save nahi ho sakin. Dobara try karein.', 'error');
    } finally {
      setIsSavingRoomSettings(false);
    }
  };

  const handleSaveAnnouncement = async () => {
    if (isSavingRoomSettings) return;
    const announcement = tempAnnouncement.trim();
    setIsSavingRoomSettings(true);
    try {
      await persistRoomSettings({
        title: currentRoomTitle || room.title || 'Voice Room',
        coverImage: currentRoomCover || room.coverImage || '',
        about: announcement,
        seatCount: currentSeatCount || room.seatCount || 8,
        category: room.category || 'Music 🎵',
        mode: currentRoomLocked ? 'Private (PIN)' : (room.mode || 'Public'),
        isLocked: currentRoomLocked,
      });
      setIsEditingAnnouncement(false);
      AlertService.show('Announcement Saved', 'Room announcement saved successfully.', 'success');
    } catch (e) {
      AlertService.show('Save Failed', e?.message || 'Room announcement save nahi ho saka.', 'error');
    } finally {
      setIsSavingRoomSettings(false);
    }
  };

  // Pulse animation for host
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulseAnim, {
          toValue: 1.14,
          duration: 900,
          useNativeDriver: true,
        }),
        Animated.timing(pulseAnim, {
          toValue: 1,
          duration: 900,
          useNativeDriver: true,
        }),
      ])
    );
    pulseLoop.start();
    return () => pulseLoop.stop();
  }, [pulseAnim]);

  // Handle seat clicks
  const handleSeatPress = (seat) => {
    if (seat.seatIndex === 0 && !seat.user && !(isContextOwnerMatch || isIdMatch || canOfficialCoHostForThisRoom)) {
      AlertService.show('Host seat', 'Only the room host can use this seat.', 'info');
      return;
    }
    if (seat.user) {
      const myIdList = [
        user?._id,
        user?.id,
        user?.userId,
        user?.user_id,
      ].filter(Boolean).map(String);

      const seatUserIdList = [
        seat.user.userId,
        seat.user.id,
        seat.user._id,
        seat.user.user_id,
      ].filter(Boolean).map(String);

      const isMatchingId = myIdList.some((id) => seatUserIdList.includes(id));
      const isCurrentUserSeat = Boolean(
        seat.user.isCurrentUser ||
        isMatchingId ||
        (seat.seatIndex === 0 && (isRoomOwner || isContextOwnerMatch))
      );

      if (isCurrentUserSeat) {
        // Current user clicked their own seat -> show own Profile modal with "Profile" & "Leave the seat"
        setSelectedProfileUser({
          ...user,
          ...seat.user,
          isCurrentUser: true,
          userId: user?.userId || user?._id || user?.id || seat.user.userId || seat.user.id,
          name: user?.name || seat.user.name,
          avatar: user?.avatar || user?.image || seat.user.avatar,
          image: user?.image || user?.avatar || seat.user.image || seat.user.avatar,
          followersCount: user?.followersCount ?? seat.user.followersCount,
          level: user?.level ?? seat.user.level,
          charm: user?.charm || seat.user.charm || 0,
          gender: user?.gender || seat.user.gender,
          isOwner: isRoomOwner || isContextOwnerMatch || seat.seatIndex === 0,
          isAdmin: isCurrentUserAdmin && !isRoomOwner,
          equippedFrame: user?.equippedFrame || seat.user?.equippedFrame || null,
          equippedFrameAsset: user?.equippedFrameAsset || seat.user?.equippedFrameAsset || null,
        });
        setProfileModalVisible(true);
      } else {
        // Clicked another user's seat -> show Profile modal
        setSelectedProfileUser({
          ...seat.user,
          gender: seat.user?.gender,
          equippedFrame: seat.user?.equippedFrameAsset || seat.user?.equippedFrame || null,
          equippedFrameAsset: seat.user?.equippedFrameAsset || seat.user?.equippedFrame || null,
        });
        setProfileModalVisible(true);
      }
    } else if (seat.isLocked) {
      if (isCurrentUserAdmin || canOfficialLockForThisRoom || (seat.seatIndex === 1 && canOfficialCoHostForThisRoom)) {
        // Host / Admin / Official clicked on a locked seat -> show unlock & co-host actions
        setSelectedSeatForAction(seat);
        setSeatActionModalVisible(true);
      } else {
        AlertService.show('Seat Locked', `Seat #${seat.seatIndex + 1} has been locked by the host`, 'warning');
      }
    } else if (isCurrentUserAdmin || canOfficialLockForThisRoom || (seat.seatIndex <= 1 && canOfficialCoHostForThisRoom)) {
      // Host / Admin / Official clicked on an empty seat -> open seat action modal (Lock, Lock All, On mic, Invite)
      setSelectedSeatForAction(seat);
      setSeatActionModalVisible(true);
    } else {
      // Respect live Room Seat Apply Mode: 'request' sends a request for Owner/Admin approval; 'free' sits directly
      if (seatApplyMode === 'request') {
        const sock = getSocket();
        if (sock && activeRoomId) {
          sock.emit('voice_room:request_seat', {
            roomId: activeRoomId,
            seatIndex: seat.seatIndex,
            user: {
              userId: user?.userId || currentUserId,
              id: user?._id || user?.id,
              name: user?.name || 'User',
              avatar: user?.avatar || user?.image || '',
            },
          });
        }
        AlertService.show('Seat Request Sent', `Waiting for the room owner or admin to approve Seat #${seat.seatIndex + 1}.`, 'info');
      } else {
        // Free mode: guest user sits directly
        takeSeat(seat.seatIndex, user);
      }
    }
  };

  const [sendingBullet, setSendingBullet] = useState(false);
  const sendingBulletRef = useRef(false);
  const pendingBulletRef = useRef(null);
  // Paid messages appear only after the server accepts and charges them.
  const handleSendMessage = async () => {
    if (!inputText.trim() || sendingBulletRef.current) return;

    if (user?.userId && bannedChatUsers.map(String).includes(String(user.userId))) {
      AlertService.show('Muted from Chat', 'You are currently muted from chat in this room', 'error');
      return;
    }

    const trimmed = inputText.trim();

    const newMsg = {
      id: isBulletMode
        ? (pendingBulletRef.current?.text === trimmed && pendingBulletRef.current?.roomId === currentRoomId ? pendingBulletRef.current.id : `bullet-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`)
        : 'm-' + Date.now(),
      type: 'user',
      user: user?.name || 'You',
      userId: user?.userId || user?._id || user?.id,
      senderId: user?.userId || user?._id || user?.id,
      senderName: user?.name || 'You',
      avatar: user?.avatar || user?.image,
      chatBubble: user?.equippedChatBubbleAsset || user?.equippedChatBubble || null,
      chatBubbleId: user?.equippedChatBubble || null,
      level: user?.wealthLevel || user?.level || 1,
      wealthLevel: user?.wealthLevel || user?.level || 1,
      charmLevel: user?.charmLevel ?? 0,
      isOwner: isRoomOwner,
      userRole: isRoomOwner ? 'owner' : (isCurrentUserAdmin ? 'admin' : (user?.isStaff ? 'staff' : 'user')),
      isStaff: Boolean(user?.isStaff || user?.role === 'admin' || user?.role === 'superAdmin'),
      isVip: Boolean(user?.isVip || user?.equippedVipId),
      isSvip: Boolean(user?.isSvip || user?.equippedSvipId),
      svipLevel: user?.svipLevel || (user?.equippedSvipId ? 1 : null),
      vipLevel: user?.vipLevel || (user?.equippedVipId ? 1 : null),
      equippedTag: user?.equippedTag || null,
      equippedTagAsset: user?.equippedTagAsset || null,
      equippedBadge: user?.equippedBadge || null,
      equippedBadgeAsset: user?.equippedBadgeAsset || null,
      equippedBadges: Array.isArray(user?.equippedBadges) ? user.equippedBadges : [],
      text: trimmed,
      isBullet: isBulletMode,
      ...(replyTargetMessage ? {
        replyTo: {
          id: replyTargetMessage.id,
          user: replyTargetMessage.user || replyTargetMessage.senderName || 'User',
          text: replyTargetMessage.text || replyTargetMessage.content || '',
        },
      } : {}),
    };
    if (replyTargetMessage) {
      setReplyTargetMessage(null);
    }

    if (isBulletMode) {
      pendingBulletRef.current = { id: newMsg.id, text: trimmed, roomId: currentRoomId };
      sendingBulletRef.current = true;
      setSendingBullet(true);
      try {
        const result = await broadcastChatMessage(newMsg);
        updateDiamonds?.(result.coins ?? result.diamonds);
        pendingBulletRef.current = null;
        setInputText(current => current.trim() === trimmed ? '' : current);
      } catch (error) {
        AlertService.show('Bullet Message', error.message || 'Could not send bullet message', 'error');
      } finally {
        sendingBulletRef.current = false;
        setSendingBullet(false);
      }
      return;
    }
    setChatMessages(prev => [...prev, newMsg]);
    setInputText('');
    broadcastChatMessage(newMsg);

    setTimeout(() => {
      chatListRef.current?.scrollToEnd({ animated: true });
    }, 100);
  };

  const lastScrolledCountRef = useRef(0);

  // Handle mentioning user
  const handleMentionUser = useCallback((targetUser) => {
    setProfileModalVisible(false);
    setInputText(prev => appendRoomMention(prev, targetUser));
    setIsChatBarExpanded(true);
    setTimeout(() => {
      textInputRef.current?.focus();
    }, 200);
  }, []);

  const handlePressChatUser = useCallback((u) => {
    setSelectedProfileUser(u);
    setProfileModalVisible(true);
  }, []);

  const renderChatItem = useCallback(({ item }) => {
    if (item.type === 'system') {
      return (
        <View style={styles.systemChatBubble}>
          <Text style={styles.systemChatText}>{item.text}</Text>
        </View>
      );
    }
    if (item.type === 'welcome') {
      const isJoinerSelf = Boolean(
        currentUserId &&
        (String(item.targetUserId) === String(currentUserId) ||
         (item.targetUserName && user?.name && String(item.targetUserName).toLowerCase() === String(user.name).toLowerCase()))
      );
      if (!isJoinerSelf || isRoomOwner) {
        return null;
      }

      return (
        <View style={{ marginBottom: 4 }}>
          <ResponsiveChatBubble
            availableWidth={chatContentWidth}
            message={item}
            sender={{ name: item.roomHostName, avatar: item.avatar }}
            onPressUser={handlePressChatUser}
            onMention={handleMentionUser}
          />
          <TouchableOpacity
            style={styles.comeOnMicBanner}
            activeOpacity={0.85}
            onPress={() => {
              const emptySeat = seats.find((s) => s.seatIndex > 0 && !s.user && !s.isLocked);
              if (emptySeat) {
                handleSeatPress(emptySeat);
              } else {
                AlertService.show('Seats Full', 'All seats are currently occupied.', 'info');
              }
            }}
          >
            <LinearGradient
              colors={['#A855F7', '#C084FC']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.comeOnMicGradient}
            >
              <Text style={styles.comeOnMicText}>Come on mic and chat together~</Text>
              <View style={styles.comeOnMicIconWrapper}>
                <MaterialCommunityIcons name="microphone-variant" size={17} color="#FEF08A" />
                <Text style={{ fontSize: 12, marginLeft: 2 }}>🎁</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      );
    }
    return (
      <TouchableOpacity
        activeOpacity={0.88}
        onLongPress={() => {
          setSelectedChatMessage(item);
        }}
      >
        <ResponsiveChatBubble
          availableWidth={chatContentWidth}
          message={item}
          sender={{ name: item.user, avatar: item.avatar }}
          isVip={Boolean(item.isVip || item.vipLevel)}
          isSvip={Boolean(item.isSvip || item.svipLevel)}
          bubbleConfig={item.bubbleConfig}
          onPressUser={handlePressChatUser}
        />
      </TouchableOpacity>
    );
  }, [chatContentWidth, currentUserId, handleMentionUser, handlePressChatUser, handleSeatPress, isRoomOwner, seats, user?.name]);

  // Handle reactions
  const handleSendReaction = (emojiOrItem) => {
    const currentUid = String(user?.userId || user?._id || user?.id || '');
    const resolvedSeatIndex = reactionSeatIndex(seats, user, currentSeatIndex ??
      ((isRoomOwner || contextIsOwner) && seats?.[0]?.user ? 0 : undefined));

    const isObj = typeof emojiOrItem === 'object' && emojiOrItem !== null;
    const emojiCode = isObj ? (emojiOrItem.code || emojiOrItem.name || emojiOrItem.gifUrl || emojiOrItem.emoji) : emojiOrItem;
    const normCode = String(emojiCode || '').toLowerCase();
    const rolledDice = normCode === 'ludo_dice' ? (emojiOrItem?.diceValue || (Math.floor(Math.random() * 6) + 1)) : undefined;
    const rolledHand = normCode === 'hand_dice' ? (emojiOrItem?.handResult || ['rock', 'paper', 'scissors'][Math.floor(Math.random() * 3)]) : undefined;
    const enhancedEmojiItem = isObj
      ? {
          ...emojiOrItem,
          ...(rolledDice !== undefined ? { diceValue: rolledDice } : {}),
          ...(rolledHand !== undefined ? { handResult: rolledHand } : {}),
        }
      : emojiOrItem;
    const gifUrl = isObj ? (emojiOrItem.localGif || emojiOrItem.gifUrl) : null;
    const emojiName = isObj ? emojiOrItem.name : null;

    const id = 'react-' + Date.now() + Math.random();
    if (resolvedSeatIndex !== undefined && resolvedSeatIndex !== null) {
      setSeatReactions((prev) => ({
        ...prev,
        [resolvedSeatIndex]: {
          emoji: emojiCode,
          gifUrl,
          name: emojiName,
          emojiData: isObj ? enhancedEmojiItem : null,
          id,
          timestamp: Date.now(),
        },
      }));
    }
    setReactions(prev => [...prev, { id, emoji: emojiCode, gifUrl, name: emojiName, seatIndex: resolvedSeatIndex }]);
    broadcastReaction(enhancedEmojiItem, {
      userId: currentUid,
      seatIndex: resolvedSeatIndex,
      userName: user?.name || 'Guest',
      gifUrl,
      name: emojiName,
    });
    setTimeout(() => {
      setReactions(prev => prev.filter(r => r.id !== id));
      if (resolvedSeatIndex !== undefined && resolvedSeatIndex !== null) {
        setSeatReactions((prev) => {
          const next = { ...prev };
          if (next[resolvedSeatIndex]?.id === id) {
            delete next[resolvedSeatIndex];
          }
          return next;
        });
      }
    }, rolledDice !== undefined || rolledHand !== undefined ? 3400 : 2500);
  };

  // Play Sound Effect
  const handlePlaySoundEffect = (soundName, soundEmoji) => {
    handleSendReaction(soundEmoji);
    setChatMessages(prev => [
      ...prev,
      { id: 'sfx-' + Date.now(), type: 'system', text: `🔊 ${user?.name || 'Room'} played ${soundName} ${soundEmoji}!` },
    ]);
  };

  // Handle exit choices (Keep vs Leave)
  const handleKeepFloating = () => {
    setExitModalVisible(false);
    minimizeRoom();
  };

  const handleLeaveCompletely = () => {
    setExitModalVisible(false);
    leaveRoom(user);
  };

  // Dynamic Seat Layout according to seatCount (8, 10, 15)
  // Upar 2 seat, uske niche 8 seat (4+4) = 10 total!
  const getSeatConfig = getRoomSeatConfig;

  const seatConfig = getSeatConfig(seatCount);
  const targetTotalSeats = seatConfig.totalCount;
  const fullSeats = [...seats];
  while (fullSeats.length < targetTotalSeats) {
    fullSeats.push({
      seatIndex: fullSeats.length,
      isHost: fullSeats.length === 0,
      user: null,
      isMuted: true,
      isLocked: false,
      charm: 0,
    });
  }

  // Top 2 seats: Seat 0 (Host 👑) & Seat 1 (Co-Host 💖)
  const topTwoSeats = fullSeats.slice(0, 2);

  // Bottom guest seats: exactly bottomCount seats (2 to 2 + bottomCount)!
  const bottomRemainingSeats = fullSeats.slice(2, 2 + seatConfig.bottomCount);
  const isCompactLayout = seatConfig.isCompact;
  const isSixPerRow = Boolean(seatConfig.isSixPerRow);
  const bottomSeatsPerRow = seatConfig.seatsPerRow;
  const bottomSeatRows = [];
  for (let i = 0; i < bottomRemainingSeats.length; i += bottomSeatsPerRow) {
    bottomSeatRows.push(bottomRemainingSeats.slice(i, i + bottomSeatsPerRow));
  }

  const normalizeThemeMediaUrl = (rawVal) => {
    if (!rawVal) return '';
    if (typeof rawVal === 'object' && rawVal?.uri) {
      return normalizeThemeMediaUrl(rawVal.uri);
    }
    if (typeof rawVal !== 'string') return '';
    const u = rawVal.trim();
    if (!u || u === 'null' || u === 'undefined' || u === '[object Object]') return '';
    if (u.startsWith('http://') || u.startsWith('https://') || u.startsWith('data:') || u.startsWith('file:') || u.startsWith('content:') || u.startsWith('asset://')) {
      return u;
    }
    const clean = u.startsWith('/') ? u : `/${u}`;
    return `https://api.yaroapp.in${clean}`;
  };

  const resolvedThemeAnimationUrl = (() => {
    const candidates = [
      activeTheme?.animationUrl,
      activeTheme?.metadata?.animationUrl,
      activeTheme?.svgaUrl,
      activeTheme?.imageUrl,
      activeTheme?.coverImage,
    ];
    for (const candidate of candidates) {
      const url = normalizeThemeMediaUrl(candidate);
      if (url && /\.(svga|mp4|webm|gif|webp)(?:[?#]|$)/i.test(url)) {
        return url;
      }
    }
    return '';
  })();

  const resolvedThemeImage = (() => {
    const raw = activeTheme?.coverImage || activeTheme?.imageUrl;
    if (raw) {
      if (typeof raw === 'number') return raw;
      const normalizedUrl = normalizeThemeMediaUrl(raw);
      if (normalizedUrl && !/\.(svga|mp4|webm)(?:[?#]|$)/i.test(normalizedUrl)) {
        return { uri: normalizedUrl };
      }
    }
    return (activeTheme?.id === 'default' || !activeTheme?.id) ? getDefaultRoomThemeImage() : null;
  })();

  const resolvedThemeStaticUri =
    resolvedThemeImage && typeof resolvedThemeImage === 'object' && resolvedThemeImage?.uri
      ? resolvedThemeImage.uri
      : '';

  const hasAnimatedTheme = Boolean(resolvedThemeAnimationUrl);
  const hasThemeWallpaper = Boolean(resolvedThemeImage || hasAnimatedTheme);

  return (
    <KeyboardAvoidingView style={styles.screenContainer} enabled={Platform.OS === 'ios'} behavior="padding">
    <View ref={roomViewportRef} collapsable={false} style={styles.screenContainer} onLayout={measureRoomViewport}>
    <ImageBackground
      source={resolvedThemeImage || getDefaultRoomThemeImage()}
      style={[
        styles.screenContainer,
        { backgroundColor: activeTheme?.bgColors?.[0] || '#1E0A3C' },
      ]}
      onLayout={({ nativeEvent }) => {
        const nextHeight = nativeEvent.layout.height;
        setRoomLayoutHeight(nextHeight);
        measureRoomViewport();
        if (!isKeyboardVisible) roomBaseHeightRef.current = nextHeight;
      }}
      resizeMode="cover"
    >
      {/* Full-Screen Animated Room Theme Layer (.svga / .gif / .webp / .mp4) */}
      {hasAnimatedTheme ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { overflow: 'hidden' }]}>
          <SvgaView
            source={resolvedThemeAnimationUrl}
            fallbackImage={resolvedThemeStaticUri || undefined}
            loops={0}
            autoPlay={true}
            resizeMode="cover"
            scaleMode="aspectFill"
            muteBuiltInAudio={true}
            style={StyleSheet.absoluteFillObject}
          />
        </View>
      ) : null}

      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      {/* Ambient Gradient Overlay tuned for wallpaper & SVGA clarity while preserving seat & chat readability */}
      <LinearGradient
        colors={
          hasAnimatedTheme
            ? ['rgba(10, 4, 22, 0.22)', 'rgba(10, 4, 22, 0.05)', 'rgba(8, 2, 18, 0.50)']
            : hasThemeWallpaper
            ? ['rgba(15, 7, 32, 0.35)', 'rgba(10, 4, 22, 0.15)', 'rgba(8, 2, 18, 0.65)']
            : (Array.isArray(activeTheme?.bgColors) && activeTheme.bgColors.length >= 2
                ? activeTheme.bgColors
                : ['rgba(15, 7, 32, 0.40)', 'rgba(10, 4, 22, 0.25)', 'rgba(8, 2, 18, 0.70)'])
        }
        pointerEvents="none"
        style={StyleSheet.absoluteFillObject}
      />

      {/* Voice Room Interactive Area (Full screen with stable layout) */}
      <View style={styles.voiceRoomFull}>
      {/* Top Header Bar (Matching Image 1 & 2) */}
      <View style={[styles.topHeaderBar, { paddingTop: topSafeInset + 4 }]}>
        {/* Left: Room Avatar & Info */}
        <TouchableOpacity
          style={styles.headerRoomInfoTouch}
          activeOpacity={0.8}
          onPress={() => setRoomDetailsModalVisible(true)}
        >
          <Image
            source={{ uri: currentRoomCover || room.coverImage || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
            style={styles.headerRoomAvatar}
          />
          <View style={styles.headerRoomTexts}>
            <Text style={styles.headerRoomTitle} numberOfLines={1}>
              {currentRoomTitle || room.title}
            </Text>
            <View style={styles.headerRoomSubRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <IdentityDisplayId
                  userId={displayRoomId}
                  customDisplayId={displayRoomId}
                  badgeUrl={roomBadgeUrl}
                  showBadge
                  showPrefix
                  prefix="Room ID: "
                  showCopy={false}
                  fontSize={10}
                  textColor="#CBD5E1"
                />
              </View>
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => setOnlineUsersModalVisible(true)}
                hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}
              >
                <Text style={styles.headerRoomMembersText}>👤 {onlineCount ?? 0}</Text>
              </TouchableOpacity>
              {agoraStatus === 'connected' ? (
                <View style={styles.voiceLiveBadge}>
                  <View style={styles.voiceGreenDot} />
                  <Text style={styles.voiceLiveText}>Live</Text>
                </View>
              ) : agoraStatus === 'connecting' ? (
                <View style={[styles.voiceLiveBadge, { backgroundColor: 'rgba(245, 158, 11, 0.25)' }]}>
                  <Text style={[styles.voiceLiveText, { color: '#FBBF24' }]}>Voice...</Text>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => AlertService.show('Voice Diagnostic', agoraErrorMessage || 'Agora Voice disconnected. Reconnecting...', 'info')}
                  style={[styles.voiceLiveBadge, { backgroundColor: 'rgba(239, 68, 68, 0.25)' }]}
                >
                  <Text style={[styles.voiceLiveText, { color: '#EF4444' }]}>Voice ⚠️</Text>
                </TouchableOpacity>
              )}
              <MaterialCommunityIcons name="chevron-right" size={13} color="rgba(255, 255, 255, 0.6)" />
            </View>
          </View>
        </TouchableOpacity>

        {/* Right Actions: Share, 3-dots Menu, Power Exit */}
        <View style={styles.headerRightActionIcons}>
          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setShareModalVisible(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="share-variant-outline" size={19} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => setToolsModalVisible(true)}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="dots-horizontal" size={21} color="#FFF" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.headerIconBtn}
            onPress={() => {
              setExitModalVisible(true);
            }}
            activeOpacity={0.8}
          >
            <MaterialCommunityIcons name="power" size={19} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Sub-Header Row: Group Tag, Event Pill & Top 3 Contributors */}
      <View style={styles.subHeaderRow}>
        {/* Left: Fan Club + Event Badges */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <TouchableOpacity
            style={styles.groupPillBadge}
            activeOpacity={0.8}
            onPress={() => setGroupModalVisible(true)}
          >
            <Text style={{ fontSize: 11, marginRight: 3 }}>💜</Text>
            <Text style={styles.groupPillText}>Fan Club</Text>
          </TouchableOpacity>

          <EventBannerSlider
            variant="pill"
            onPressEvent={() => setRoomEventModalVisible(true)}
          />
        </View>

        {/* Keep Top 3 and place Tasks directly underneath it. */}
        <View style={styles.topContribActions}>
          <TouchableOpacity
            style={styles.topContribRowTouch}
            onPress={() => setWealthModalVisible(true)}
            activeOpacity={0.8}
          >
            <View style={styles.topContribAvatarsRow}>
              {topRoomContributors.length > 0 ? (
                topRoomContributors.slice(0, 3).map((member, index) => (
                  <View
                    key={String(member.id || member._id || member.userId || index)}
                    style={[styles.contribAvatarWrap, { marginLeft: index ? -6 : 0, zIndex: 3 - index }]}
                  >
                    <Image source={getUserAvatar(member)} style={styles.smallContribAvatar} />
                    <View style={[styles.contribRankBadge, { backgroundColor: ['#F59E0B', '#94A3B8', '#B45309'][index] }]}>
                      <Text style={styles.contribRankText}>{index + 1}</Text>
                    </View>
                  </View>
                ))
              ) : (
                <View style={styles.emptyContribRow}>
                  <View style={styles.contribEmptyCircle}>
                    <MaterialCommunityIcons name="account" size={15} color="rgba(255,255,255,0.4)" />
                  </View>
                  <View style={[styles.contribEmptyCircle, { marginLeft: -6 }]}>
                    <MaterialCommunityIcons name="account" size={15} color="rgba(255,255,255,0.4)" />
                  </View>
                  <View style={[styles.contribEmptyCircle, { marginLeft: -6 }]}>
                    <MaterialCommunityIcons name="account" size={15} color="rgba(255,255,255,0.4)" />
                  </View>
                </View>
              )}
            </View>
            <MaterialCommunityIcons name="chevron-right" size={15} color="rgba(255, 255, 255, 0.7)" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.topTasksButton}
            onPress={() => setRoomTasksVisible(true)}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="clipboard-list-outline" size={13} color="#DBEAFE" />
            <Text style={styles.topTasksText}>Tasks</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Top Flying Gift Announcement Banner (Image 1 top left) */}
      {flyingGiftBanner && (
        <Animated.View
          style={[
            styles.flyingGiftBannerContainer,
            {
              transform: [{ translateY: flyingGiftAnim }],
              opacity: flyingGiftOpacity,
            },
          ]}
        >
          <LinearGradient
            colors={['#BE185D', '#9333EA', '#4F46E5']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.flyingGiftGradient}
          >
            <Image
              source={{ uri: flyingGiftBanner.senderAvatar || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
              style={styles.flyingGiftAvatar}
            />
            <View style={styles.flyingGiftTextCol}>
              <Text style={styles.flyingGiftSender} numberOfLines={1}>
                {flyingGiftBanner.senderName}
              </Text>
              <Text style={styles.flyingGiftAction} numberOfLines={1}>
                Sent {flyingGiftBanner.giftName}
              </Text>
            </View>
            <Text style={styles.flyingGiftEmoji}>
              {!isGiftImageUri(flyingGiftBanner.giftIcon) ? (flyingGiftBanner.giftIcon || '💖') : '🎁'}
            </Text>
            <Text style={styles.flyingGiftMultiplier}>
              x{flyingGiftBanner.combo || 1}
            </Text>
          </LinearGradient>
        </Animated.View>
      )}

      {/* Request Mode Seat Application Banner (Host & Admins Only) */}
      {(isRoomOwner || isContextOwnerMatch || isCurrentUserAdmin) && pendingSeatRequests.length > 0 && (
        <View style={styles.liveRequestBannerContainer}>
          {pendingSeatRequests.map((req) => (
            <View key={`sreq-${req.userId}`} style={styles.liveRequestCard}>
              <Image
                source={{ uri: req.avatar || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
                style={styles.liveRequestAvatar}
              />
              <View style={styles.liveRequestInfo}>
                <Text style={styles.liveRequestName} numberOfLines={1}>{req.name || 'Guest'}</Text>
                <Text style={styles.liveRequestSub}>Requested Seat #{Number(req.seatIndex) + 1}</Text>
              </View>
              <View style={styles.liveRequestActions}>
                <TouchableOpacity
                  style={styles.liveRequestDeclineBtn}
                  onPress={() => handleRespondSeatRequest(req.userId, 'reject')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveRequestDeclineText}>Reject</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.liveRequestAcceptBtn}
                  onPress={() => handleRespondSeatRequest(req.userId, 'approve')}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveRequestAcceptText}>Approve</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Live Seat Application Requests Banner (Host & Admins Only) */}
      {(isRoomOwner || isContextOwnerMatch || isCurrentUserAdmin) && pendingLiveRequests?.length > 0 && (
        <View style={styles.liveRequestBannerContainer}>
          {pendingLiveRequests.map((req) => (
            <View key={req.requestId} style={styles.liveRequestCard}>
              <Image
                source={{ uri: req.requester?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
                style={styles.liveRequestAvatar}
              />
              <View style={styles.liveRequestInfo}>
                <Text style={styles.liveRequestName} numberOfLines={1}>{req.requester?.name || 'Guest'}</Text>
                <Text style={styles.liveRequestSub}>Applied for Seat #{Number(req.seatIndex) + 1}</Text>
              </View>
              <View style={styles.liveRequestActions}>
                <TouchableOpacity
                  style={styles.liveRequestDeclineBtn}
                  onPress={() => respondLiveRequest(req.requestId, false)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveRequestDeclineText}>Decline</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.liveRequestAcceptBtn}
                  onPress={() => respondLiveRequest(req.requestId, true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.liveRequestAcceptText}>Accept</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* YouTube Watch Together Player Area (matching video reference) */}
      {watchTogetherActive && (
        <YouTubeRoomPlayer
          roomId={currentRoomId || room?.id || room?.roomId}
          isHost={Boolean(hasVideoAccess)}
          currentUser={user}
          initialSession={activeWatchSession}
          onOpenSearch={handleOpenWatchSearch}
          onClosePlayer={handleCloseWatchPlayer}
          onFullscreenChange={setIsYoutubeFullscreen}
        />
      )}

      {/* Gift Celebration Banner */}
      <VoiceRoomSeatGrid
        topTwoSeats={topTwoSeats}
        bottomSeatRows={bottomSeatRows}
        isCompactLayout={isCompactLayout || watchTogetherActive}
        isSixPerRow={isSixPerRow}
        activeSeatSkin={activeSeatSkin}
        user={user}
        room={room}
        showSeatCharm={showSeatCharm}
        handleSeatPress={handleSeatPress}
        registerGiftAvatarPosition={registerGiftAvatarPosition}
        activeSeatReactions={seatReactions}
        roomBonds={roomBonds}
        teamBattle={teamBattleState}
        styles={styles}
      />

      <RoomPKPanel
        roomId={currentRoomId || room?.id || room?.roomId}
        onTeamBattleChange={setTeamBattleState}
        isOwner={Boolean(
          isRoomOwner ||
          isContextOwnerMatch ||
          isCurrentUserAdmin ||
          isEffectiveGlobalRoomManager ||
          (seats?.[0]?.user && [String(user?._id || ''), String(user?.id || ''), String(user?.userId || '')].some(uid => uid && uid === String(seats[0].user.userId || seats[0].user.id || seats[0].user._id)))
        )}
        bottomSafePadding={bottomSafePadding}
        openTrigger={pkPanelTrigger}
        roomUsers={onlineUsers}
        roomSeats={seats}
        currentUser={user}
        onOpenGift={(targetUser, category = 'PK') => {
          if (!targetUser) return;
          const uid = String(targetUser.userId || targetUser.id || targetUser._id || '');
          giftHook.setSelectedReceivers([
            {
              id: uid,
              userId: uid,
              name: targetUser.name || 'User',
              avatar: targetUser.avatar || targetUser.image || '',
            },
          ]);
          if (giftHook?.setActiveCategory) {
            giftHook.setActiveCategory(category || 'PK');
          }
          setGiftModalVisible(true);
        }}
      />

      {/* Dedicated Cross-Room PK Modal */}
      <CrossRoomPKModal
        visible={crossRoomPkModalVisible}
        onClose={() => setCrossRoomPkModalVisible(false)}
        roomId={currentRoomId || room?.id || room?.roomId}
        roomName={room?.roomName || room?.name || 'Our Room'}
        roomCover={room?.coverImage || room?.cover || ''}
        isOwner={Boolean(
          isRoomOwner ||
          isContextOwnerMatch ||
          isCurrentUserAdmin ||
          isEffectiveGlobalRoomManager ||
          (seats?.[0]?.user && [String(user?._id || ''), String(user?.id || ''), String(user?.userId || '')].some(uid => uid && uid === String(seats[0].user.userId || seats[0].user.id || seats[0].user._id)))
        )}
        currentUser={user}
        onOpenGift={(targetUser, category = 'PK') => {
          if (!targetUser) return;
          const uid = String(targetUser.userId || targetUser.id || targetUser._id || '');
          giftHook.setSelectedReceivers([
            {
              id: uid,
              userId: uid,
              name: targetUser.name || targetUser.title || 'User',
              avatar: targetUser.avatar || targetUser.coverImage || '',
            },
          ]);
          if (giftHook?.setActiveCategory) {
            giftHook.setActiveCategory(category || 'PK');
          }
          setGiftModalVisible(true);
        }}
        onChatMessage={(text) => {
          setChatMessages((prev) => [
            ...prev,
            {
              id: `opp_voice_${Date.now()}_${Math.random()}`,
              text,
              isSystem: true,
              createdAt: new Date().toISOString(),
            },
          ]);
        }}
        onSupport={() => setGiftPanelVisible(true)}
      />

      {/* Notice & Announcement & Event Row (Image 2 Model) */}
      <View style={styles.noticeAnnouncementRow}>
        {/* Left Column: Upar Notice & Niche Announcement */}
        <View style={styles.noticeAnnouncementCol}>
          {/* 1. Upar Notice */}
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>
              Please respect each other and chat in friendly manner. Abuse, sexual and violent contents are not allowed. All violators will be banned.
            </Text>
          </View>

          {/* 2. Niche Announcement */}
          <View style={styles.announcementCard}>
            <View style={styles.announcementHeader}>
              <Text style={styles.announcementLabel}>Announcement:</Text>
              <TouchableOpacity
                onPress={() => {
                  if (isRoomOwner || admins.includes(currentUserId)) {
                    setTempAnnouncement(roomAnnouncement);
                    setIsEditingAnnouncement(true);
                  } else {
                    AlertService.show('Room Announcement', roomAnnouncement, 'info');
                  }
                }}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="pencil-outline" size={14} color="#F59E0B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.announcementBody} numberOfLines={2}>
              {roomAnnouncement || 'No announcement yet.'}
            </Text>
          </View>
        </View>

        {/* Auto-sliding Room Support & Event Side Card */}
        <FloatingEventBannerWidget
          roomId={activeRoomId}
          onPressSupport={() => setRoomSupportVisible(true)}
          onPressEvent={() => {
            setRoomEventInitialMode('list');
            setRoomEventModalVisible(true);
          }}
          onPressVolunteer={() => setEventVolunteerModalVisible(true)}
        />
      </View>

      {/* Floating Reaction Emojis Overlay (Audience only, seated users show on avatar) */}
      <View style={styles.floatingReactionsContainer} pointerEvents="none">
        {reactions.filter((r) => r.seatIndex === undefined || r.seatIndex === null).map((r) => {
          const media = seatReactionMedia({ emoji: r.emoji, gifUrl: r.gifUrl, emojiData: r.emojiData });
          const source = media.sources[0];
          if (source) {
            return (
              <Image
                key={r.id}
                source={source}
                style={{ width: 44, height: 44, margin: 4 }}
                resizeMode="contain"
              />
            );
          }
          return (
            <Text key={r.id} allowFontScaling={false} style={styles.floatingEmoji}>
              {media.text}
            </Text>
          );
        })}
      </View>

      {/* Live Chat Stream with Floating Right Widgets (Image 1 & 2 Model) */}
      <View style={styles.chatAreaContainer}>
        <TouchableOpacity
          style={styles.clearRoomChatButton}
          onPress={() => {
            if (isCurrentUserAdmin) {
              clearChat();
              return;
            }
            AlertService.show(
              'Clear chat screen?',
              'This clears messages only on your screen. Other users and saved history are not affected.',
              'warning',
              [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Clear', style: 'destructive', onPress: () => setChatMessages([]) },
              ],
            );
          }}
          activeOpacity={0.8}
          accessibilityLabel="Clear room chat"
        >
          <MaterialCommunityIcons name="delete-sweep-outline" size={16} color="#FFF" />
          <Text style={styles.clearRoomChatText}>Clear</Text>
        </TouchableOpacity>
        <FlatList
          ref={chatListRef}
          data={chatMessages}
          extraData={chatContentWidth}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          style={styles.chatFlatList}
          contentContainerStyle={{
            paddingBottom: isChatBarExpanded
              ? Math.max(88, (isKeyboardVisible ? Math.max(keyboardHeight, keyboardLift) : 0) + 74)
              : 28,
          }}
          keyboardShouldPersistTaps="handled"
          initialNumToRender={12}
          maxToRenderPerBatch={6}
          windowSize={5}
          updateCellsBatchingPeriod={50}
          removeClippedSubviews={true}
          onContentSizeChange={() => {
            const latestId = chatMessages.length > 0 ? chatMessages[chatMessages.length - 1]?.id : null;
            if (latestId && latestId !== lastScrolledCountRef.current) {
              lastScrolledCountRef.current = latestId;
              requestAnimationFrame(() => {
                chatListRef.current?.scrollToEnd({ animated: true });
              });
            }
          }}
          onLayout={({ nativeEvent }) => {
            const nextWidth = nativeEvent.layout.width;
            if (nextWidth > 0 && Math.abs(nextWidth - chatContentWidth) > 2) {
              setChatContentWidth(nextWidth);
            }
            requestAnimationFrame(() => {
              chatListRef.current?.scrollToEnd({ animated: false });
            });
          }}
          renderItem={renderChatItem}
        />

        {/* Floating quick inbox control */}
        <View
          style={[
            styles.rightFloatingWidgetsCol,
            {
              right: Math.max(10, insets.right + 8),
              bottom: Math.max(95, bottomSafePadding + 72),
            },
          ]}
          pointerEvents="box-none"
        >
          {/* Private inbox shortcut */}
          <TouchableOpacity
            style={styles.floatingChatBubbleBtn}
            accessibilityLabel="Inbox"
            onPress={() => setRoomInboxModalVisible(true)}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="chat" size={20} color="#FFFFFF" />
            {Number(inboxUnreadCount) > 0 && (
              <View style={styles.floatingInboxBadge}>
                <Text style={styles.floatingInboxBadgeText}>
                  {Number(inboxUnreadCount) > 99 ? '99+' : Number(inboxUnreadCount)}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Room Control Bar */}
      <View
        pointerEvents={isChatBarExpanded ? 'none' : 'auto'}
        style={[
          styles.bottomControlBar,
          { paddingBottom: insets.bottom > 0 ? insets.bottom : 6 },
          isChatBarExpanded && { opacity: 0 },
        ]}
      >
        {!isUserOnSeat ? (
          <>
            {/* 1. Speaker button */}
            <TouchableOpacity
              style={styles.controlCircleBtn}
              onPress={() => {
                setSpeakerphoneEnabled(!speakerphoneEnabled);
              }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={speakerphoneEnabled ? 'volume-high' : 'volume-off'}
                size={22}
                color={speakerphoneEnabled ? '#FFF' : '#EF4444'}
              />
            </TouchableOpacity>

            {/* Open the shared room chat composer. */}
            <TouchableOpacity
              style={styles.controlCircleBtn}
              onPress={() => setIsChatBarExpanded(true)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="chat-processing-outline" size={22} color="#FFF" />
            </TouchableOpacity>

            {/* 4. Luxury Gift Tray Trigger */}
            <GiftButton
              onPress={() => setGiftPanelVisible((prev) => !prev)}
              badgeText={giftHook.comboCount > 1 ? `x${giftHook.comboCount}` : null}
            />

            {/* Menu Column */}
            <View style={styles.voiceMenuColumn}>
              <FloatingGameBannerWidget
                onSelectGame={handleSelectGame}
                style={{ marginBottom: 4 }}
              />
              <TouchableOpacity
                style={styles.controlCircleBtn}
                onPress={() => setRoomMenuModalVisible(true)}
                activeOpacity={0.8}
                accessibilityLabel="Room Menu"
              >
                <MaterialCommunityIcons name="view-grid-outline" size={22} color="#FFF" />
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            {/* 1. Speaker button */}
            <TouchableOpacity
              style={styles.controlCircleBtn}
              onPress={() => {
                setSpeakerphoneEnabled(!speakerphoneEnabled);
              }}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={speakerphoneEnabled ? 'volume-high' : 'volume-off'}
                size={22}
                color={speakerphoneEnabled ? '#FFF' : '#EF4444'}
              />
            </TouchableOpacity>

            {/* 2. Microphone button (Live or Muted) */}
            <TouchableOpacity
              style={[
                styles.controlCircleBtn,
                isMuted ? styles.controlCircleBtnMuted : styles.controlCircleBtnActive,
              ]}
              onPress={() => toggleMic()}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons
                name={isMuted ? 'microphone-off' : 'microphone'}
                size={23}
                color={isMuted ? '#EF4444' : '#10B981'}
              />
            </TouchableOpacity>

            {/* 3. Chat input pill (Restored: visible directly on bottom bar like earlier) */}
            <TouchableOpacity
              style={styles.bottomBarInputPill}
              onPress={() => {
                setIsChatBarExpanded(true);
                setTimeout(() => textInputRef.current?.focus(), 120);
              }}
              activeOpacity={0.85}
            >
              <Icon name="chatbubble-ellipses-outline" size={15} color="rgba(255, 255, 255, 0.7)" style={{ marginRight: 6 }} />
              <Text style={styles.bottomBarInputPlaceholder} numberOfLines={1}>
                {inputText ? inputText : (isBulletMode ? 'Bullet 🚀' : 'Say hi...')}
              </Text>
            </TouchableOpacity>

            {/* 4. Emoji Faces Sheet Trigger */}
            <TouchableOpacity
              style={styles.controlCircleBtn}
              onPress={() => setEmojiModalVisible(true)}
              activeOpacity={0.8}
            >
              <MaterialCommunityIcons name="emoticon-happy-outline" size={23} color="#FFF" />
            </TouchableOpacity>

            {/* 5. Luxury Gift Tray Trigger */}
            <GiftButton
              onPress={() => setGiftPanelVisible((prev) => !prev)}
              badgeText={giftHook.comboCount > 1 ? `x${giftHook.comboCount}` : null}
            />

            {/* Menu Column */}
            <View style={styles.voiceMenuColumn}>
              <FloatingGameBannerWidget
                onSelectGame={handleSelectGame}
                style={{ marginBottom: 4 }}
              />
              <TouchableOpacity
                style={styles.controlCircleBtn}
                onPress={() => setRoomMenuModalVisible(true)}
                activeOpacity={0.8}
                accessibilityLabel="Room Menu"
              >
                <MaterialCommunityIcons name="view-grid-outline" size={22} color="#FFF" />
              </TouchableOpacity>
            </View>
          </>
        )}
      </View>
      </View>

      {/* Cocos Creator 3.8.x Game View (Pure Game Sheet — No Native Header, Host/Co-Host Visible Above) */}
      {Boolean(activeGame) && (
        <View
          style={[
            styles.voiceGameModalWrapper,
            isGameMinimized && { display: 'none' },
          ]}
          pointerEvents="box-none"
        >
          {!isGameFullscreen && (
            <TouchableWithoutFeedback onPress={() => setIsGameMinimized(true)}>
              <View style={styles.voiceGameBackdrop} />
            </TouchableWithoutFeedback>
          )}
          <View
            style={[
              styles.voiceGameAreaContainer,
              !isGameFullscreen && {
                height: Math.round(Dimensions.get('window').height * getGameSheetHeightRatio(activeGame)),
              },
              isGameFullscreen && styles.voiceGameAreaFullscreen,
            ]}
          >
            <GameContainer
              game={activeGame}
              sessionUrl={activeGameSessionUrl}
              sessionId={activeGameSessionId}
              ticket={activeGameTicket}
              coinsBalance={Number(user?.diamonds ?? 0)}
              isFullscreen={isGameFullscreen}
              onToggleFullscreen={() => setIsGameFullscreen(prev => !prev)}
              onClose={handleCloseGame}
              onMinimize={() => setIsGameMinimized(true)}
              onRecharge={() => navigation.navigate('Recharge')}
              onRefreshBalance={() => {
                if (typeof fetchUserProfile === 'function') fetchUserProfile();
              }}
            />
          </View>
        </View>
      )}

      {/* Floating Mini Game Pill when minimized */}
      {Boolean(activeGame && isGameMinimized) && (
        <TouchableOpacity
          style={styles.floatingMiniGamePill}
          activeOpacity={0.85}
          onPress={() => {
            setIsGameMinimized(false);
            fetchUserProfile?.()?.catch?.(() => {});
            gameSessionManager.syncWalletBalance?.();
          }}
        >
          <LinearGradient
            colors={['#FF1493', '#8B5CF6']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.floatingMiniGameGradient}
          >
            <View style={styles.floatingMiniGameDot} />
            <MaterialCommunityIcons name="crown" size={16} color="#FFD700" />
            <Text style={styles.floatingMiniGameText} numberOfLines={1}>
              {activeGame?.title || 'Greedy King'}
            </Text>
            <TouchableOpacity
              onPress={handleCloseGame}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <MaterialCommunityIcons name="close-circle" size={16} color="rgba(255, 255, 255, 0.85)" />
            </TouchableOpacity>
          </LinearGradient>
        </TouchableOpacity>
      )}

      {/* Backdrop to dismiss room chat composer on outside tap */}
      {isChatBarExpanded && (
        <TouchableWithoutFeedback
          onPress={() => {
            setIsChatBarExpanded(false);
            Keyboard.dismiss();
          }}
        >
          <View style={styles.chatBackdropDismiss} />
        </TouchableWithoutFeedback>
      )}

      {/* Single chat composer, positioned directly above the keyboard. */}
      {isChatBarExpanded && (
        <View style={[
          styles.floatingChatInputBarContainer,
          {
            bottom: isKeyboardVisible
              ? Math.max(keyboardHeight, keyboardLift)
              : Math.max(6, (insets.bottom || 0) + 4),
          },
        ]}>
          {/* WhatsApp-Style Reply Preview Bar */}
          {Boolean(replyTargetMessage) && (
            <View style={styles.replyPreviewHeader}>
              <View style={styles.replyPreviewBarLine} />
              <View style={{ flex: 1, paddingLeft: 8 }}>
                <Text style={styles.replyPreviewUserText} numberOfLines={1}>
                  Replying to {replyTargetMessage.user || replyTargetMessage.senderName || 'User'}
                </Text>
                <Text style={styles.replyPreviewSnippetText} numberOfLines={1}>
                  {replyTargetMessage.text || replyTargetMessage.content || 'Message'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setReplyTargetMessage(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                style={{ padding: 4 }}
              >
                <Icon name="close" size={16} color="#CBD5E1" />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.floatingChatInputBar}>
            <TouchableOpacity
              style={[styles.bulletToggleBtn, isBulletMode && styles.bulletToggleBtnActive]}
              onPress={() => {
                const next = !isBulletMode;
                setIsBulletMode(next);
              }}
              activeOpacity={0.8}
            >
              <Text style={{ fontSize: 16 }}>🚀</Text>
              {isBulletMode && <View style={styles.bulletActiveDot} />}
            </TouchableOpacity>

            <View style={styles.chatInputPill}>
              <TextInput
                ref={textInputRef}
                style={styles.chatTextInput}
                placeholder={isBulletMode ? 'Bullet message (1 coin)...' : 'Type a message...'}
                placeholderTextColor="rgba(255, 255, 255, 0.45)"
                value={inputText}
                maxLength={500}
                onChangeText={setInputText}
                onSubmitEditing={handleSendMessage}
                returnKeyType="send"
                autoFocus
              />
              <TouchableOpacity onPress={handleSendMessage} disabled={sendingBullet} style={styles.sendMsgBtn} activeOpacity={0.85}>
                <LinearGradient
                  colors={['#8B5CF6', '#6D28D9']}
                  style={styles.sendBtnGradient}
                >
                  {sendingBullet ? <ActivityIndicator size="small" color="#FFFFFF" /> : <Icon name="send" size={13} color="#FFFFFF" />}
                </LinearGradient>
              </TouchableOpacity>
            </View>

            <TouchableOpacity
              onPress={() => {
                setIsChatBarExpanded(false);
                Keyboard.dismiss();
              }}
              style={{ paddingHorizontal: 6 }}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
              activeOpacity={0.8}
            >
              <Icon name="close-circle" size={22} color="rgba(255, 255, 255, 0.7)" />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* MESSAGE CONTEXT ACTION MODAL (COPY, REPLY, DELETE) */}
      <Modal
        visible={Boolean(selectedChatMessage)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedChatMessage(null)}
      >
        <TouchableOpacity
          style={styles.messageActionBackdrop}
          activeOpacity={1}
          onPress={() => setSelectedChatMessage(null)}
        >
          <View style={styles.messageActionSheet}>
            <View style={styles.messageActionHeader}>
              <Text style={styles.messageActionTitle} numberOfLines={1}>
                {selectedChatMessage?.user || selectedChatMessage?.senderName || 'Message'}
              </Text>
              <Text style={styles.messageActionPreview} numberOfLines={2}>
                "{selectedChatMessage?.text || selectedChatMessage?.content || ''}"
              </Text>
            </View>

            {/* 1. Copy Message */}
            <TouchableOpacity
              style={styles.messageActionBtn}
              onPress={() => {
                const txt = selectedChatMessage?.text || selectedChatMessage?.content || '';
                Clipboard.setString(txt);
                setSelectedChatMessage(null);
                AlertService.show('Copied', 'Message copied to clipboard', 'info');
              }}
            >
              <MaterialCommunityIcons name="content-copy" size={20} color="#38BDF8" style={{ marginRight: 12 }} />
              <Text style={styles.messageActionBtnText}>Copy Text</Text>
            </TouchableOpacity>

            {/* 2. WhatsApp-Style Reply */}
            <TouchableOpacity
              style={styles.messageActionBtn}
              onPress={() => {
                const target = selectedChatMessage;
                setSelectedChatMessage(null);
                setReplyTargetMessage(target);
                setIsChatBarExpanded(true);
                setTimeout(() => textInputRef.current?.focus(), 150);
              }}
            >
              <MaterialCommunityIcons name="reply" size={22} color="#A78BFA" style={{ marginRight: 12 }} />
              <Text style={styles.messageActionBtnText}>Reply</Text>
            </TouchableOpacity>

            {/* 3. Delete Message */}
            {Boolean(
              isRoomOwner ||
              isCurrentUserAdmin ||
              String(selectedChatMessage?.senderId || selectedChatMessage?.userId) === String(user?._id || user?.userId || user?.id)
            ) && (
              <TouchableOpacity
                style={styles.messageActionBtn}
                onPress={() => {
                  const msgId = selectedChatMessage?.id;
                  setChatMessages(prev => prev.filter(m => m.id !== msgId));
                  setSelectedChatMessage(null);
                  AlertService.show('Deleted', 'Message deleted', 'info');
                }}
              >
                <MaterialCommunityIcons name="delete-outline" size={20} color="#EF4444" style={{ marginRight: 12 }} />
                <Text style={[styles.messageActionBtnText, { color: '#EF4444' }]}>Delete Message</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.messageActionBtn, { borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.08)', marginTop: 4 }]}
              onPress={() => setSelectedChatMessage(null)}
            >
              <Text style={[styles.messageActionBtnText, { color: '#94A3B8', textAlign: 'center', width: '100%' }]}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Flying Bullet Messages (Danmaku "udte udte jaye") Overlay */}
      {bulletMessages.length > 0 && (
        <View style={styles.bulletOverlay} pointerEvents="none">
          {bulletMessages.map((b) => (
            <DanmakuItem key={b.id} bullet={b} onComplete={handleRemoveBullet} />
          ))}
        </View>
      )}

      {/* Floating Calculator Widget */}
      <FloatingCalculatorWidget
        activeSession={calculatorSession}
        onPress={() => setCalculatorModalVisible(true)}
      />

      {/* Floating Music Widget (controls restricted to Room Owner / Admin) */}
      <FloatingMusicWidget
        visible={Boolean(isMusicPlaying || currentTrack)}
        isPlaying={Boolean(isMusicPlaying)}
        currentTrack={currentTrack}
        onNextTrack={() => {
          if (!isRoomOwner && !isCurrentUserAdmin && !isContextOwnerMatch && !isEffectiveGlobalRoomManager) {
            AlertService.show('Admin Only', 'Only the room owner or room admin can control music.', 'warning');
            return;
          }
          handleNextMusicTrack();
        }}
        onStopTrack={() => {
          if (!isRoomOwner && !isCurrentUserAdmin && !isContextOwnerMatch && !isEffectiveGlobalRoomManager) {
            AlertService.show('Admin Only', 'Only the room owner or room admin can control music.', 'warning');
            return;
          }
          if (stopMusicMixing) stopMusicMixing();
        }}
        onTogglePlay={() => {
          if (!isRoomOwner && !isCurrentUserAdmin && !isContextOwnerMatch && !isEffectiveGlobalRoomManager) {
            AlertService.show('Admin Only', 'Only the room owner or room admin can control music.', 'warning');
            return;
          }
          if (isMusicPlaying) {
            if (pauseMusicMixing) pauseMusicMixing();
          } else {
            if (resumeMusicMixing) resumeMusicMixing();
          }
        }}
        onPress={() => {
          if (!isRoomOwner && !isCurrentUserAdmin && !isContextOwnerMatch && !isEffectiveGlobalRoomManager) {
            AlertService.show('Admin Only', 'Only the room owner or room admin can manage room music.', 'warning');
            return;
          }
          setMusicModalVisible(true);
        }}
      />

      {/* Room Calculator Modal */}
      <RoomCalculatorModal
        visible={calculatorModalVisible}
        onClose={() => {
          setCalculatorModalVisible(false);
          if (calculatorSession?.status === 'ended') {
            setCalculatorSession(null);
          }
        }}
        roomId={currentRoomId || room?.id || room?.roomId}
        isOwner={Boolean(
          isRoomOwner ||
          isContextOwnerMatch ||
          isCurrentUserAdmin ||
          isEffectiveGlobalRoomManager
        )}
        activeSession={calculatorSession}
        onStartSession={handleStartCalculator}
        onEndSession={handleEndCalculator}
        onShareSession={handleShareCalculator}
      />

      {/* MODAL 1: EXIT MODAL (KEEP VS LEAVE) */}
      <RoomExitModal
        visible={exitModalVisible}
        onClose={() => setExitModalVisible(false)}
        onKeepFloating={handleKeepFloating}
        onLeaveCompletely={handleLeaveCompletely}
      />

      {/* MODAL 2A: ROOM TOOLS MENU MODAL (TRIGGERED BY BOTTOM 4-SQUARES MENU) */}
      <RoomToolsModal
        visible={roomMenuModalVisible}
        onClose={() => setRoomMenuModalVisible(false)}
        isMuted={isMuted}
        onToggleMic={toggleMic}
        onFollowRoom={() => AlertService.show('Followed', 'You are now following this room!', 'success')}
        onTakeSeat={() => {
          const freeIdx = seats.findIndex(s => !s.user && !s.isLocked);
          if (freeIdx !== -1) {
            takeSeat(freeIdx, user);
          } else {
            AlertService.show('Seats Full', 'All seats are currently occupied.', 'info');
          }
        }}
        onRoomSettings={openRoomSettings}
        onLockSeats={toggleLockAllSeats}
        onClearChat={clearChat}
        onOpenMusic={() => {
          if (!isRoomOwner && !isCurrentUserAdmin && !isContextOwnerMatch && !isEffectiveGlobalRoomManager) {
            AlertService.show('Admin Only', 'Only the room owner or room admin can play or control music.', 'warning');
            return;
          }
          setMusicModalVisible(true);
        }}
        onOpenSeatSettings={() => setSeatLayoutModalVisible(true)}
        onOpenThemeModal={() => setThemeModalVisible(true)}
        onOpenSeatSkinModal={() => setSeatSkinModalVisible(true)}
        showSeatCharm={showSeatCharm}
        onToggleSeatCharm={() => {
          updateSeatCharm(!showSeatCharm);
          AlertService.show(
            !showSeatCharm ? 'Seat Charm On 🌸' : 'Seat Charm Off',
            !showSeatCharm ? 'Seat charm flower points enabled.' : 'Seat charm flower points hidden.',
            'info'
          );
        }}
        onOpenCalculator={handleOpenCalculator}
        seatCount={seatCount}
        isHost={isRoomOwner || isContextOwnerMatch || isCurrentUserAdmin || isEffectiveGlobalRoomManager}
        isGlobalRoomManager={isEffectiveGlobalRoomManager}
        isStealthActive={isStealthMode}
        onToggleStealth={() => {
          const next = !isStealthMode;
          setIsStealthMode(next);
          const sock = getSocket();
          const targetRoomId = room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
          if (sock && targetRoomId) {
            sock.emit('voice_room:join', {
              roomId: targetRoomId,
              user: {
                id: user?._id || user?.id || '',
                userId: user?.userId || currentUserId,
                name: user?.name || 'Manager',
                avatar: user?.avatar || user?.image || '',
              },
              stealth: next,
            });
          }
          AlertService.show(
            next ? 'Stealth Mode Active 🕵️' : 'Stealth Mode Off',
            next
              ? 'Aap room me hide ho chuke hain (invisible in audience & entry suppressed).'
              : 'Aap ab normally visible hain.',
            'info'
          );
        }}
        onBanRoom={handleOfficialBanRoom}
        onOpenRoomTasks={() => setRoomTasksVisible(true)}
        onOpenMedal={() => navigation.navigate('Medal')}
        onOpenPK={() => setPkPanelTrigger(prev => prev + 1)}
        onOpenCrossRoomPK={() => setCrossRoomPkModalVisible(true)}
        hasVideoAccess={hasVideoAccess}
        onOpenWatchTogether={() => {
          if (!hasVideoAccess) {
            AlertService.show(
              'Video Room Type Required',
              isVideoRoomType
                ? 'Only the Video room owner, room admin, or Official ID can play videos.'
                : 'Video sirf Video Type Room me hi chalega. Official ID hi kisi bhi room type me video play kar sakti hai.',
              'warning'
            );
            return;
          }
          setWatchTogetherActive(true);
          setYtSearchModalVisible(true);
        }}
        hasRoomHosting={hasRoomHosting}
        onOpenGames={() => setGamesModalVisible(true)}
        onOpenRoomSupport={() => {
          if (hasRoomHosting) {
            setRoomSupportVisible(true);
          }
        }}
        bottomSafePadding={bottomSafePadding}
      />

      {/* YouTube Watch Together Search Modal */}
      <YouTubeSearchModal
        visible={ytSearchModalVisible}
        onClose={() => setYtSearchModalVisible(false)}
        roomId={currentRoomId || room?.id || room?.roomId}
        onSelectVideo={async (video) => {
          try {
            const targetRoomId = currentRoomId || room?.id || room?.roomId;
            const optimistic = {
              ...video,
              videoTitle: video.title || video.videoTitle || 'YouTube Video',
              status: 'playing',
              currentTime: 0,
              expectedCurrentTime: 0,
            };
            setActiveWatchSession(optimistic);
            setWatchTogetherActive(true);
            try {
              const selectRes = await apiUtil.post(`/voice-club/rooms/${targetRoomId}/watch/select`, video);
              const serverSession = selectRes?.data?.data;
              if (serverSession?.videoId) {
                setActiveWatchSession(serverSession);
              }
            } catch (httpErr) {
              const socket = getSocket();
              if (socket) {
                socket.emit('roomWatch:selectVideo', { roomId: targetRoomId, videoData: video });
              }
              throw httpErr;
            }
          } catch (err) {
            console.warn('[WatchTogether] Select error:', err);
          }
        }}
      />

      {/* MODAL 2B: ROOM 3-DOT HEADER MODAL (TRIGGERED BY TOP RIGHT 3-DOTS BUTTON) */}
      <RoomThreeDotModal
        visible={toolsModalVisible}
        onClose={() => setToolsModalVisible(false)}
        canModerate={isCurrentUserAdmin}
        isRoomOwner={isRoomOwner}
        canAssignRoomAdmin={canAssignRoomAdminForThisRoom}
        hasVideoAccess={hasVideoAccess}
        onOpenWatchTogether={() => {
          if (!hasVideoAccess) {
            AlertService.show(
              'Video Access Restricted',
              'You do not have permission to start Video Mode. Please ask room host or administrator.',
              'warning'
            );
            return;
          }
          setYtSearchModalVisible(true);
        }}
        onOpenPK={() => setPkPanelTrigger(prev => prev + 1)}
        onOpenCrossRoomPK={() => setCrossRoomPkModalVisible(true)}
        onOpenCalculator={handleOpenCalculator}
        showSeatCharm={showSeatCharm}
        onToggleSeatCharm={() => {
          updateSeatCharm(!showSeatCharm);
          AlertService.show(
            !showSeatCharm ? 'Seat Charm On 🌸' : 'Seat Charm Off',
            !showSeatCharm ? 'Ab har seat par name ke niche gifting charm dikhega.' : 'Seat charm hidden.',
            'info'
          );
        }}
        onKickUser={() => {
          setToolsModalVisible(false);
          setOnlineUsersModalVisible(true);
        }}
        onInviteUser={() => {
          setToolsModalVisible(false);
          setShareModalVisible(true);
        }}
        onMuteUser={() => {
          setToolsModalVisible(false);
          setOnlineUsersModalVisible(true);
        }}
        onBanChat={() => {
          setToolsModalVisible(false);
          setOnlineUsersModalVisible(true);
        }}
        onRemoveSeat={() => {
          setToolsModalVisible(false);
          setOnlineUsersModalVisible(true);
        }}
        onReportRoom={() => {
          setToolsModalVisible(false);
          setUgcReportTargetUser({
            id: room?.hostId || room?.ownerId,
            userId: room?.hostId || room?.ownerId,
            name: room?.hostName || currentRoomTitle,
            avatar: currentRoomCover,
          });
          setUgcReportModalVisible(true);
        }}
        onOpenSeatSettings={() => {
          setToolsModalVisible(false);
          setSeatLayoutModalVisible(true);
        }}
        onLockSeats={() => {
          setToolsModalVisible(false);
          if (!currentRoomLocked && !hasActiveRoomLock) {
            setRoomLockModalMode('not_purchased');
          } else {
            setRoomLockModalMode('set_pin');
          }
          setRoomLockModalVisible(true);
        }}
        onOpenThemeModal={() => {
          setToolsModalVisible(false);
          setThemeModalVisible(true);
        }}
        onShareRoom={() => {
          setToolsModalVisible(false);
          setShareModalVisible(true);
        }}
        onOpenAdminSettings={() => {
          setToolsModalVisible(false);
          setAdminListModalVisible(true);
        }}
        onClearChat={clearChat}
        onGatherFollowers={() => {
          setToolsModalVisible(false);
          setGatherFollowersVisible(true);
        }}
        isGlobalRoomManager={isEffectiveGlobalRoomManager}
        onBanRoom={handleOfficialBanRoom}
        onToggleStealth={() => {
          const next = !isStealthMode;
          setIsStealthMode(next);
          const sock = getSocket();
          const targetRoomId = room?.id || room?.roomId || room?.channelName || route?.params?.roomId;
          if (sock && targetRoomId) {
            sock.emit('voice_room:join', {
              roomId: targetRoomId,
              user: {
                id: user?._id || user?.id || '',
                userId: user?.userId || currentUserId,
                name: user?.name || 'Manager',
                avatar: user?.avatar || user?.image || '',
              },
              stealth: next,
            });
          }
          AlertService.show(
            next ? 'Stealth Mode Active 🕵️' : 'Stealth Mode Off',
            next
              ? 'Aap room me hide ho chuke hain (invisible in audience & entry suppressed).'
              : 'Aap ab normally visible hain.',
            'info'
          );
        }}
        isStealthActive={isStealthMode}
        isRoomLocked={currentRoomLocked}
        onUnlockRoom={handleUnlockRoom}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: ROOM ADMIN LIST (MATCHING USER SCREENSHOT media_1792690947708.png) */}
      <RoomAdminListModal
        visible={adminListModalVisible}
        onClose={() => setAdminListModalVisible(false)}
        roomId={currentRoomId || room?.roomId || room?.id || route?.params?.roomId}
        isOwner={isRoomOwner || isContextOwnerMatch}
        canManageAdmin={canAssignRoomAdminForThisRoom}
      />

      {/* MODAL: ROOM LOCK (MATCHING media_1792690965383.png & media_1792690977464.png & media_1792691000624.png) */}
      <RoomLockModal
        visible={roomLockModalVisible}
        onClose={(verified = false) => {
          setRoomLockModalVisible(false);
          if (roomLockModalMode === 'enter_pin' && verified !== true && !isEffectiveGlobalRoomManager && !isRoomOwner && !isPinVerified) {
            handleLeaveCompletely();
            navigation.goBack();
          }
        }}
        mode={roomLockModalMode}
        roomId={currentRoomId || room?._id || room?.id || room?.roomId || room?.channelName || route?.params?.roomId}
        isRoomLocked={Boolean(currentRoomLocked || room?.isLocked)}
        onUnlockRoom={handleUnlockRoom}
        onSuccess={(pin) => {
          setIsPinVerified(true);
          if (roomLockModalMode === 'enter_pin') enterRoom(room, false, room.seatCount || 8, user);
          if (roomLockModalMode === 'set_pin') {
            setCurrentRoomLocked(true);
            setHasRoomPin(true);
          }
        }}
        onBuyLock={() => {
          navigation.navigate('Store', { initialCategory: 'Room Lock' });
        }}
        onLockRequired={() => {
          setRoomLockModalMode('not_purchased');
          setRoomLockModalVisible(true);
        }}
      />

      {/* MODAL: ROOM SHARE / INVITE FRIENDS (Screenshot 3) */}
      <RoomShareModal
        visible={shareModalVisible}
        onClose={() => setShareModalVisible(false)}
        roomName={currentRoomTitle || room?.title || 'Voice Room'}
        roomId={room?.id || room?.roomId || room?.channelName || route?.params?.roomId}
        roomImage={currentRoomCover || room?.coverImage || room?.image || actualHostAvatar || ''}
        roomCategory={room?.category || 'Chat'}
        onShareWithFriends={() => {
          handleShareRoom();
        }}
      />

      {/* MODAL: GATHER FOLLOWERS (MATCHING media_1792691076423.png) */}
      <RoomGatherFollowersModal
        visible={gatherFollowersVisible}
        onClose={() => setGatherFollowersVisible(false)}
        onGetCharm={() => {
          navigation.navigate('Level');
        }}
      />

      {/* MODAL: ROOM TASKS MODAL (MATCHING REFERENCE VIDEO 00:06-00:21) */}
      <RoomTasksModal
        visible={roomTasksVisible}
        onClose={() => setRoomTasksVisible(false)}
        roomId={room?.id || room?.roomId || route?.params?.roomId}
      />

      {/* MODAL: ROOM SUPPORT MODAL (MATCHING REFERENCE VIDEO 00:22-00:37) */}
      <RoomSupportModal
        visible={roomSupportVisible}
        onClose={() => setRoomSupportVisible(false)}
        roomId={room?.id || room?.roomId || route?.params?.roomId}
        canManageAutoSend={Boolean(isRoomOwner || isContextOwnerMatch)}
      />

      {/* MODAL: ROOM EVENT MODAL (CREATE EVENT & SUBSCRIBE) */}
      <RoomEventModal
        visible={roomEventModalVisible}
        onClose={() => {
          setRoomEventModalVisible(false);
          setRoomEventInitialMode('list');
        }}
        roomId={room?._id || activeRoom?._id || room?.id || room?.roomId || room?.channelName || route?.params?.roomId}
        channelName={room?.channelName || activeRoom?.channelName}
        roomTitle={room?.title || room?.name || activeRoom?.title || 'Voice Room'}
        roomCoverImage={room?.coverImage || room?.image || activeRoom?.coverImage || ''}
        roomDisplayId={room?.uniqueId || room?.customDisplayId || room?.roomId || room?.channelName || room?.id || ''}
        currentUser={user}
        initialMode={roomEventInitialMode}
        onShareEventRoom={() => setShareModalVisible(true)}
        isOwnerOrAdmin={Boolean(isRoomOwner || isCurrentUserAdmin || isContextOwnerMatch)}
      />

      {/* MODAL: BECOME THE EVENT VOLUNTEER (BASIC & ADVANCE TASKS + REWARDS) */}
      <EventVolunteerModal
        visible={eventVolunteerModalVisible}
        onClose={() => setEventVolunteerModalVisible(false)}
        isOwnerOrAdmin={Boolean(isRoomOwner || isCurrentUserAdmin || isContextOwnerMatch)}
        onPressCreateEvent={() => {
          setRoomEventInitialMode('create');
          setRoomEventModalVisible(true);
        }}
      />

      {/* MODAL: ROOM THEME (OWNER TOOLS) */}
      <RoomThemeModal
        visible={themeModalVisible}
        onClose={() => setThemeModalVisible(false)}
        currentTheme={activeTheme}
        onSelectTheme={updateRoomTheme}
        currentSeatSkin={activeSeatSkin}
        onSelectSeatSkin={updateRoomSeatSkin}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: ROOM SEAT SKIN (OWNER TOOLS) */}
      <RoomSeatSkinModal
        visible={seatSkinModalVisible}
        onClose={() => setSeatSkinModalVisible(false)}
        currentSeatSkin={activeSeatSkin}
        onSelectSeatSkin={updateRoomSeatSkin}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: IN-ROOM MUSIC PLAYER MODAL */}
      <RoomMusicModal
        visible={musicModalVisible}
        onClose={() => setMusicModalVisible(false)}
        isMusicPlaying={isMusicPlaying}
        isMusicLoading={isMusicLoading}
        musicEnhancementStatus={musicEnhancementStatus}
        getMusicProgress={getMusicProgress}
        onSeekTrack={seekMusicMixing}
        currentTrack={currentTrack}
        musicVolume={musicVolume}
        bassLevel={bassLevel}
        micVolume={micVolume}
        onPlayTrack={(...args) => {
          startMusicMixing(...args);
        }}
        onPauseTrack={() => {
          pauseMusicMixing();
        }}
        onResumeTrack={() => {
          resumeMusicMixing();
        }}
        onStopTrack={stopMusicMixing}
        onSetMusicVolume={(volume) => {
          setMusicVolume(volume);
        }}
        onSetBassLevel={(level) => {
          setBassLevel(level);
        }}
        registerOnSongEnded={registerOnSongEnded}
        onSetMicVolume={setMicVolume}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: SEAT LAYOUT CONFIGURATION MODAL */}
      <SeatLayoutModal
        visible={seatLayoutModalVisible}
        onClose={() => setSeatLayoutModalVisible(false)}
        currentSeatCount={seatCount}
        onSelectSeatCount={async (count) => {
          try {
            await setRoomSeatCount(count);
            setSeatLayoutModalVisible(false);
            AlertService.show('Seat Layout', `Room updated to ${count} seats`, 'success');
            return true;
          } catch (error) {
            AlertService.show('Seat Layout', error.message, 'error');
            return false;
          }
        }}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: EMOJI / REACTIONS MODAL */}
      <RoomEmojiModal
        visible={emojiModalVisible}
        onClose={() => setEmojiModalVisible(false)}
        onSelectEmoji={handleSendReaction}
        bottomSafePadding={bottomSafePadding}
      />

      <RoomMessageNoticeModal
        visible={messageModalVisible}
        onClose={() => setMessageModalVisible(false)}
        bottomSafePadding={bottomSafePadding}
        styles={styles}
      />

      {/* MODAL 3: ROOM USER PROFILE CARD (MODULAR COMPONENT) */}
      <RoomUserProfileModal
        visible={profileModalVisible}
        onClose={() => setProfileModalVisible(false)}
        user={selectedProfileUser}
        currentUserId={user?.userId || user?.id || user?._id}
        currentUserFrame={user?.equippedFrameAsset || user?.equippedFrame}
        onLeaveSeat={() => leaveSeat(user)}
        onOpenFullProfile={(target) => {
          setProfileModalVisible(false);
          const targetId = target?.userId || target?.id || target?._id || target?.displayId;
          const targetUserObj = target || selectedProfileUser;
          if (setIsMinimized) setIsMinimized(true);
          else if (minimizeRoom) minimizeRoom();
          navigation.navigate('UserProfile', {
            userId: targetId || user?.userId || user?._id || user?.id,
            user: targetUserObj,
            fromVoiceRoom: true,
          });
        }}
        onOpenChat={(target) => {
          setProfileModalVisible(false);
          if (setIsMinimized) setIsMinimized(true);
          else if (minimizeRoom) minimizeRoom();
          navigation.navigate('Chat', {
            user: target,
            otherUser: target,
            fromVoiceRoom: true,
          });
        }}
        onMention={handleMentionUser}
        onGift={(u) => {
          giftHook.setSelectedReceivers([
            {
              id: u?.id || u?._id || u?.userId,
              userId: u?.userId,
              name: u?.name || 'User',
              avatar: u?.avatar || u?.image,
            },
          ]);
          setGiftModalVisible(true);
        }}
        onFollow={(u) => {
          AlertService.show('Followed', `You are now following ${u?.name || 'this user'}!`, 'success');
        }}
        onReport={(u) => {
          setUgcReportTargetUser(u);
          setUgcReportModalVisible(true);
        }}
        isHostOrAdmin={isCurrentUserAdmin}
        isRoomOwner={isRoomOwner}
        isGlobalRoomManager={isEffectiveGlobalRoomManager}
        canAssignRoomAdmin={canAssignRoomAdminForThisRoom}
        canOfficialModerate={isOfficialModeratorForThisRoom}
        canAssignCoHost={canOfficialCoHostForThisRoom || isRoomOwner || isContextOwnerMatch}
        canOfficialMute={canOfficialMuteForThisRoom}
        canOfficialChatBan={canOfficialChatBanForThisRoom}
        canOfficialKick={canOfficialKickForThisRoom}
        canOfficialLock={canOfficialLockForThisRoom}
        onAssignCoHost={(u) => assignCoHost(String(u?.userId || u?.id || u?._id), u?.name, 1)}
        roomOwnerId={room.hostId || room.creatorId || room.ownerId || (isContextOwnerMatch ? user?.userId : null)}
        admins={admins}
        seats={seats}
        onToggleAdmin={(u) => toggleAdmin(String(u?.userId || u?.id || u?._id), u?.name)}
        onBanChat={(u) => toggleChatBan(String(u?.userId || u?.id || u?._id), u?.name)}
        onKickUser={(u) => kickFromRoom24h(String(u?.userId || u?.id || u?._id), u?.name)}
        onBanUser={handleOfficialBanUser}
        canBanUser={Boolean(canOfficialChatBanForThisRoom || user?.officialPowers?.canBanUser || isEffectiveGlobalRoomManager)}
        onRemoveFromSeat={(u) => removeFromSeat(String(u?.userId || u?.id || u?._id), u?.name)}
        onToggleSeatLock={(seatIdx) => toggleSeatLock(seatIdx)}
        onMuteSeat={(u) => toggleMuteUser(String(u?.userId || u?.id || u?._id), u?.name)}
        bannedChatUsers={bannedChatUsers}
        mutedUsers={mutedUsers}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: ROOM WEALTH LEADERBOARD */}
      <RoomWealthModal
        visible={wealthModalVisible}
        onClose={() => setWealthModalVisible(false)}
        onSelectUser={(u) => {
          setSelectedProfileUser(u);
          setProfileModalVisible(true);
        }}
        currentUser={user}
        roomId={currentRoomId || room?.id || room?.roomId || route?.params?.roomId}
        onOpenGiftPanel={() => setGiftPanelVisible(true)}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL: ROOM ONLINE USERS LIST */}
      <RoomOnlineUsersModal
        visible={onlineUsersModalVisible}
        onClose={() => {
          setOnlineUsersModalVisible(false);
          setInviteTargetSeatIndex(null);
        }}
        onSelectUser={(u) => {
          setSelectedProfileUser(u);
          setProfileModalVisible(true);
        }}
        bottomSafePadding={bottomSafePadding}
        users={onlineUsers}
        seats={seats}
        roomOwnerId={actualHostUserId}
        admins={admins}
        inviteSeatIndex={inviteTargetSeatIndex}
        onInviteToSeat={(targetUser, seatIdx) => {
          const sock = getSocket();
          const roomId = currentRoomId || room?.id || room?.roomId || route?.params?.roomId;
          const targetId = targetUser?.userId || targetUser?._id || targetUser?.id;
          if (sock && roomId && targetId) {
            sock.emit('voice_room:invite_seat', {
              roomId,
              targetUserId: targetId,
              seatIndex: seatIdx != null ? seatIdx : 1,
            });
            AlertService.show(
              'Invitation Sent',
              `Invited ${targetUser.name || 'user'} to mic ${seatIdx != null ? Number(seatIdx) + 1 : ''}.`,
              'success'
            );
          }
        }}
      />


      {/* ============================================================== */}
      <SelfSeatOptionsModal
        visible={selfSeatModalVisible}
        onClose={() => setSelfSeatModalVisible(false)}
        isMuted={isMuted}
        onLeaveSeat={() => leaveSeat(user)}
        onToggleMic={toggleMic}
        styles={styles}
      />
      {/* ROOM ENTRY EFFECT ANIMATION ENGINE */}
      <RoomEntryEffectEngine
        key={String(currentRoomId || room?.id || room?.roomId || 'room')}
        activeEntry={activeEntryEffect}
        onComplete={handleEntryEffectComplete}
      />

      {/* NEW 3-STAGE GIFT COMBO (FLY TO AVATAR -> xN COMBO -> FINAL ANIMATION LAST) */}
      <GiftCombo
        comboCount={giftHook.comboCount}
        gift={giftHook.lastSentGift?.gift}
        giftName={sanitizeGiftName(giftHook.lastSentGift?.gift?.name)}
        giftIcon={resolveGiftVisual(giftHook.lastSentGift?.gift || {}).giftIcon || '🎁'}
        giftImage={resolveGiftVisual(giftHook.lastSentGift?.gift || {}).staticImage}
        targetSeatIndex={giftHook.lastSentGift?.receivers?.[0]?.seatIndex ?? 0}
        targetSeatIndices={
          Array.isArray(giftHook.lastSentGift?.receivers) && giftHook.lastSentGift.receivers.length > 0
            ? giftHook.lastSentGift.receivers.map((r) => {
                if (Number.isFinite(Number(r?.seatIndex))) return Number(r.seatIndex);
                const rId = String(r?.userId || r?.id || r?._id || '');
                const matchedSeat = seats.find(
                  (s) => s?.user && String(s.user.userId || s.user.id || s.user._id || '') === rId
                );
                return matchedSeat ? matchedSeat.seatIndex : 0;
              })
            : [0]
        }
        bottomInset={bottomSafePadding + 78}
        onComboTap={() => {
          const last = giftHook.lastSentGift;
          if (!last?.gift) return;
          giftHook.executeSend(
            last.gift,
            1,
            last.receivers?.length ? last.receivers : null
          );
        }}
        onComboFinish={() => {
          const finalAnim = pendingComboAnimRef.current;
          pendingComboAnimRef.current = null;
          if (finalAnim && hasPlayableGiftVisual(finalAnim)) {
            enqueueGiftAnimation(finalAnim);
          }
        }}
      />

      {/* ROOM GIFT NOTIFICATION BANNER */}
      <GiftRoomNotification
        notifications={roomGiftNotifications}
        onDismiss={(id) =>
          setRoomGiftNotifications((prev) => prev.filter((n) => n.id !== id))
        }
      />

      {/* MODAL 6A: ROOM DETAILS CARD (MODULAR COMPONENT) */}
      <RoomDetailsModal
        visible={roomDetailsModalVisible}
        onClose={() => setRoomDetailsModalVisible(false)}
        room={{
          id: displayRoomId,
          uniqueId: room.uniqueId || room.customDisplayId || (isRoomOwner ? user?.customDisplayId : null) || seats[0]?.user?.customDisplayId,
          badgeUrl: roomBadgeUrl,
          title: currentRoomTitle || room.title || room.roomName || room.name || 'Voice Room',
          coverImage: currentRoomCover || room.coverImage,
          tag: room.tag || '',
          about: currentRoomAbout || room.about || '',
          onlineCount: onlineCount,
        }}
        badgeUrl={roomBadgeUrl}
        owner={{
          name: actualHostName,
          avatar: actualHostAvatar,
          userId: actualHostUserId,
        }}
        onOpenSettings={() => setRoomSettingsModalVisible(true)}
        onOpenGroup={() => setGroupModalVisible(true)}
        members={onlineUsers}
        onFollow={() => {}}
        onJoin={() => {}}
        bottomSafePadding={bottomSafePadding}
      />

      {/* MODAL 6B: ROOM GROUP PRIVILEGE CARD */}
      <RoomGroupPrivilegeModal
        visible={groupModalVisible}
        onClose={() => setGroupModalVisible(false)}
        room={{
          id: currentRoomId || room?.id || room?.roomId || route?.params?.roomId || displayRoomId,
          uniqueId: room.uniqueId || room.customDisplayId || (isRoomOwner ? user?.customDisplayId : null) || seats[0]?.user?.customDisplayId,
          title: currentRoomTitle || room.title || 'Voice Room',
          coverImage: currentRoomCover || room.coverImage,
          tag: room.tag || '',
          about: currentRoomAbout || room.about || '',
          seatApplyMode,
        }}
        owner={{
          name: actualHostName,
          avatar: actualHostAvatar,
          userId: actualHostUserId,
        }}
        isRoomOwner={isRoomOwner}
        currentUser={user}
        membersCount={onlineCount || 0}
        members={onlineUsers}
        topContributors={topRoomContributors}
        onJoinGroup={() => {}}
        bottomSafePadding={bottomSafePadding}
      />

      {/* ============================================================== */}
      {/* MODAL 7: ROOM SETTINGS MODAL (FULL SCREEN YELLOW HEADER) */}
      <RoomSettingsModal
        visible={roomSettingsModalVisible}
        onClose={() => setRoomSettingsModalVisible(false)}
        onOpenMedal={() => navigation.navigate('Medal')}
        room={{
          id: displayRoomId,
          uniqueId: room.uniqueId || room.customDisplayId || (isRoomOwner ? user?.customDisplayId : null) || seats[0]?.user?.customDisplayId,
          badgeUrl: roomBadgeUrl,
          title: currentRoomTitle || room.title || 'Voice Room',
          coverImage: currentRoomCover || room.coverImage,
          tag: room.tag || '',
          about: currentRoomAbout || room.about || '',
          seatApplyMode,
        }}
        badgeUrl={roomBadgeUrl}
        user={user}
        onSave={handleSaveRoomSettings}
        isSaving={isSavingRoomSettings}
        bottomSafePadding={bottomSafePadding}
        blockedUsers={room.blockedUsers || []}
        onUnblockUser={async (blockedUserId) => {
          try {
            await apiUtil.post(`/rooms/${room.id || room.roomId}/unblock`, { userId: blockedUserId });
            AlertService.show('Unblocked', 'User has been unblocked from the room.', 'success');
          } catch (e) {
            console.log('Unblock error:', e);
          }
        }}
      />
      <RoomReportModal
        visible={ugcReportModalVisible}
        onClose={() => setUgcReportModalVisible(false)}
        targetUser={ugcReportTargetUser}
        reasons={UGC_REPORT_REASONS}
        selectedReason={ugcReportReason}
        setSelectedReason={setUgcReportReason}
        details={ugcReportDetails}
        setDetails={setUgcReportDetails}
        submitting={submittingUgcReport}
        onSubmit={handleSendUgcReport}
        bottomSafePadding={bottomSafePadding}
        styles={styles}
      />
      <RoomSeatActionModal
        visible={seatActionModalVisible}
        onClose={() => {
          setSeatActionModalVisible(false);
          setSelectedSeatForAction(null);
        }}
        selectedSeat={selectedSeatForAction}
        seats={seats}
        toggleSeatLock={toggleSeatLock}
        lockAllSeats={lockAllSeats}
        unlockAllSeats={unlockAllSeats}
        takeSeat={takeSeat}
        applyLiveSeat={applyLiveSeat}
        user={user}
        isModerator={isCurrentUserAdmin}
        onInviteToSeat={(seatIdx) => {
          setInviteTargetSeatIndex(seatIdx);
          setOnlineUsersModalVisible(true);
        }}
        setOnlineUsersModalVisible={setOnlineUsersModalVisible}
        bottomSafePadding={bottomSafePadding}
        styles={styles}
      />
      {/* Enterprise Gift Panel Sheet */}
      <GiftPanel
        visible={giftPanelVisible}
        onClose={() => {
          setGiftPanelVisible(false);
          giftHook.setSelectedReceivers([]);
        }}
        room={room}
        user={user}
        seats={seats}
        diamondBalance={diamondBalance}
        onTopUp={() => {
          setGiftPanelVisible(false);
          giftHook.setSelectedReceivers([]);
          navigation.navigate('Wallet');
        }}
        giftHook={giftHook}
        bottomSafePadding={bottomSafePadding}
      />

      {/* Old GiftQuickSend replaced by unified video-style GiftCombo button */}

      {/* ENTERPRISE GIFT ANIMATION ENGINE (ABOVE GIFT PANEL & QUICK SEND) */}
      <GiftAnimationEngine
        animation={activeAnimation}
        onAnimationComplete={completeAnimation}
        fullScreen
      />

      <RoomAnnouncementModal
        visible={isEditingAnnouncement}
        onClose={() => setIsEditingAnnouncement(false)}
        announcement={tempAnnouncement}
        onChangeAnnouncement={setTempAnnouncement}
        onSave={handleSaveAnnouncement}
        saving={isSavingRoomSettings}
        styles={styles}
      />

      {/* In-Room Private Inbox Popup Modal */}
      <RoomInboxModal
        visible={roomInboxModalVisible}
        onClose={() => setRoomInboxModalVisible(false)}
        onOpenConversation={(item) => {
          const participant = item?.user || item?.participant || {};
          const receiverId = participant._id || participant.id || participant.userId;
          if (receiverId) {
            navigation.navigate('Chat', {
              conversationId: item._id || item.id,
              otherUser: participant,
            });
          }
        }}
      />





      {/* 3. Live Games Catalog Modal */}
      <LiveGamesModal
        visible={gamesModalVisible}
        onClose={() => setGamesModalVisible(false)}
        onSelectGame={handleSelectGame}
        coinBalance={Number(user?.diamonds ?? 0)}
        onRecharge={() => navigation.navigate('Recharge')}
        bottomPadding={insets.bottom}
        roomType="voice"
      />

    </ImageBackground>
    </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#0C0806',
  },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingBottom: 6,
  },
  hostInfoCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(25, 20, 18, 0.85)',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(217, 119, 6, 0.4)',
    padding: 3,
    paddingRight: 4,
    maxWidth: width * 0.52,
  },
  hostCapsuleAvatar: {
    width: 34,
    height: 34,
    borderRadius: 8,
    marginRight: 6,
  },
  hostCapsuleTexts: {
    flex: 1,
    marginRight: 6,
  },
  hostCapsuleName: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  capsuleIdRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 1,
  },
  capsuleIdText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  starCircleBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#00BCD4',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topContribAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  smallContribAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
  },
  headerOnlineCountText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
    marginRight: 8,
  },
  headerPowerBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    marginTop: -2,
  },
  trophyBadgeCapsule: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 24, 20, 0.8)',
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  trophyAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 2,
  },
  trophyDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#334155',
    borderWidth: 1,
    borderColor: '#475569',
  },
  roomLevelCrestBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
  },
  roomLevelCrestText: {
    color: '#FDE047',
    fontSize: 11,
    fontWeight: '800',
  },
  roomJoinBanner: {
    position: 'absolute',
    top: 260,
    left: 16,
    width: Math.min(width - 32, 278),
    zIndex: 10800,
    elevation: 22,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 7,
  },
  roomJoinBannerGradient: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5.5,
    borderRadius: 22,
    borderWidth: 1.2,
    borderColor: 'rgba(254, 240, 138, 0.85)',
  },
  joinUserName: {
    maxWidth: width * 0.5,
    flexShrink: 1,
    color: '#FEF3C7',
    fontSize: 11.5,
    fontWeight: '900',
  },
  joinCopyColumn: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  joinAvatarWithBadge: {
    position: 'relative',
    width: 38,
    height: 38,
    marginRight: 8,
  },
  joinAvatarEmoji: {
    position: 'absolute',
    top: -7,
    right: -4,
    fontSize: 13,
    zIndex: 3,
  },
  joinLevelBadge: {
    backgroundColor: 'rgba(76,29,149,0.9)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 8,
    marginLeft: 0,
    marginTop: 2,
    borderWidth: 0.7,
    borderColor: 'rgba(255,255,255,0.55)',
  },
  joinLevelText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  joinSubText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  giftCelebrationBanner: {
    marginHorizontal: 16,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 4,
  },
  giftCelebrationText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  voiceLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(16, 185, 129, 0.25)',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 6,
    marginLeft: 4,
  },
  voiceGreenDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#10B981',
    marginRight: 3,
  },
  voiceLiveText: {
    color: '#10B981',
    fontSize: 9,
    fontWeight: '800',
  },
  topTwoSeatsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
    marginBottom: 2,
  },
  topFeaturedSeatItem: {
    alignItems: 'center',
    width: 90,
  },
  topFeaturedAvatarBox: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    backgroundColor: 'transparent',
  },
  hostGoldBorder: {},
  cpPinkBorder: {},
  topFeaturedAvatarImg: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  hostCrest: {
    borderColor: '#F59E0B',
  },
  cpCrest: {
    borderColor: '#EC4899',
  },
  topSeatUserName: {
    color: '#FFD700',
    fontSize: 11,
    fontWeight: '800',
    marginTop: 3,
    maxWidth: 80,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },
  topFeaturedEmptyCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostEmptyBorder: {
    borderWidth: 0,
    borderColor: 'transparent',
  },
  cpEmptyBorder: {
    borderWidth: 0,
    borderColor: 'transparent',
  },
  topSeatLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  hostLabelColor: {
    color: '#FBBF24',
  },
  cpLabelColor: {
    color: '#F472B6',
  },
  seatsAreaContainer: {
    paddingHorizontal: 8,
    marginTop: 2,
    zIndex: 95,
    elevation: 8,
  },
  seatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
  },
  seatItem: {
    alignItems: 'center',
    width: (width - 16) / 5,
  },
  emptySeatWrapper: {
    alignItems: 'center',
  },
  emptySeatCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'transparent',
    borderWidth: 0,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatNumText: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 10,
    fontWeight: '600',
    marginTop: 3,
  },
  occupiedSeatWrapper: {
    alignItems: 'center',
  },
  occupiedAvatarContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guestAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  avatarCrestFrame: {
    position: 'absolute',
    bottom: -4,
    backgroundColor: 'rgba(30, 20, 10, 0.9)',
    borderRadius: 6,
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  micMuteBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatUserName: {
    color: '#FFD700',
    fontSize: 10,
    fontWeight: '700',
    marginTop: 3,
    maxWidth: 64,
    textAlign: 'center',
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },
  charmPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: 2,
  },
  charmFlower: {
    fontSize: 8,
    marginRight: 2,
  },
  charmVal: {
    fontSize: 9,
    color: 'rgba(255, 255, 255, 0.75)',
    fontWeight: '700',
  },
  midInfoSection: {
    paddingHorizontal: 16,
    marginTop: 12,
  },
  yaroNoticeText: {
    color: '#00E5FF',
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  partyTagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    marginTop: 8,
  },
  partyTagHash: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
    marginRight: 4,
  },
  partyTagText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  chatAreaContainer: {
    flex: 1,
    paddingLeft: 10,
    paddingRight: 60,
    marginTop: 4,
    marginBottom: 4,
    width: '100%',
  },
  clearRoomChatButton: {
    position: 'absolute',
    top: 0,
    right: 66,
    zIndex: 5,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
  },
  clearRoomChatText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  chatFlatList: {
    flex: 1,
  },
  comingBannerRow: {
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
    marginBottom: 6,
  },
  comingBannerText: {
    color: '#CBD5E1',
    fontSize: 11.5,
    fontWeight: '600',
  },
  quickActionsPillsRow: {
    gap: 6,
    marginBottom: 6,
  },
  cyanPillBtn: {
    height: 34,
    width: 145,
    borderRadius: 17,
    backgroundColor: 'rgba(8, 145, 178, 0.85)',
    borderWidth: 1,
    borderColor: '#06B6D4',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 10,
    paddingRight: 3,
  },
  cyanPillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  cyanPillIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#0891B2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerOnlineTouchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  firstRechargeWidget: {
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    borderRadius: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  firstRechargeWidgetText: {
    color: '#FDE047',
    fontSize: 8.5,
    fontWeight: '800',
    marginTop: 1,
  },
  rocketWidget: {
    alignItems: 'center',
  },
  rocketCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1.5,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rocketPercentBadge: {
    backgroundColor: '#2563EB',
    borderRadius: 7,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginTop: -5,
  },
  rocketPercentText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '800',
  },
  userChatBubble: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginBottom: 4,
    maxWidth: '100%',
    alignSelf: 'flex-start',
  },
  chatAvatarThumb: {
    width: 26,
    height: 26,
    borderRadius: 13,
    marginRight: 6,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  chatContentCol: {
    flexShrink: 1,
  },
  chatUserHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  chatSenderName: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  chatLevelPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderRadius: 7,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  chatLevelText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '800',
  },
  chatMessageText: {
    color: '#FFF',
    fontSize: 12,
    lineHeight: 16,
    marginTop: 1,
    flexWrap: 'wrap',
  },
  
  
  giftChatBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    marginBottom: 4,
    maxWidth: '100%',
  },
  giftChatUser: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#FDE047',
  },
  giftChatText: {
    fontSize: 10.5,
    color: '#FFF',
  },
  giftChatReceiver: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#F472B6',
  },
  floatingReactionsContainer: {
    position: 'absolute',
    bottom: 85,
    right: 16,
    alignItems: 'center',
  },
  floatingEmoji: {
    color: '#FFFFFF',
    fontSize: 42,
    lineHeight: 52,
    marginBottom: 6,
  },
  bottomControlBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingTop: 2,
    backgroundColor: 'transparent',
    justifyContent: 'space-between',
    gap: 4,
  },
  chatInputWrapper: {
    flex: 1,
    maxWidth: 125,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  chatInputPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    minHeight: 38,
  },
  chatTextInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    paddingVertical: 4,
  },
  sendMsgBtn: {
    paddingLeft: 4,
  },
  sendBtnGradient: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatBackdropDismiss: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    zIndex: 115,
  },
  controlCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftTriggerBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
  },
  giftTriggerGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Modal Backdrops
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  // Exit Dialog Box
  exitDialogBox: {
    backgroundColor: '#1E1B4B',
    marginHorizontal: 20,
    marginBottom: 40,
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  exitDialogIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(139, 92, 246, 0.2)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  exitDialogTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  exitDialogSub: {
    fontSize: 12.5,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 18,
    marginBottom: 20,
  },
  exitDialogBtnRow: {
    width: '100%',
    gap: 10,
  },
  exitKeepBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  exitKeepGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  exitKeepBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  exitLeaveBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#EF4444',
    paddingVertical: 12,
    borderRadius: 14,
  },
  exitLeaveBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#EF4444',
  },
  // Menu Sheet
  menuSheet: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#64748B',
    borderRadius: 2,
    alignSelf: 'center',
    marginBottom: 14,
  },
  menuSheetTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 16,
    textAlign: 'center',
  },
  menuGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 16,
  },
  menuItemCard: {
    width: (width - 56) / 2,
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  menuItemIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 10,
  },
  menuItemLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  menuItemSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  closeSheetBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingVertical: 12,
    borderRadius: 14,
    alignItems: 'center',
  },
  closeSheetBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#CBD5E1',
  },
  // Profile Sheet
  profileSheet: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
  },
  profileHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  profileAvatarLarge: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 2,
    borderColor: '#818CF8',
    marginRight: 14,
  },
  profileInfoColumn: {
    flex: 1,
  },
  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  profileSheetName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginRight: 6,
  },
  adminPill: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  adminPillText: {
    fontSize: 9,
    fontWeight: '900',
    color: '#000',
  },
  profileSheetId: {
    fontSize: 11,
    color: '#94A3B8',
    marginBottom: 4,
  },
  levelGenderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  levelBadge: {
    backgroundColor: '#4338CA',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  levelBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#C7D2FE',
  },
  genderBadge: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EC4899',
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  viewProfileBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#6366F1',
    paddingVertical: 11,
    borderRadius: 12,
  },
  viewProfileBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  mentionActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2FF',
    paddingVertical: 11,
    borderRadius: 12,
  },
  mentionActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#4F46E5',
  },
  giftActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EC4899',
    paddingVertical: 11,
    borderRadius: 12,
  },
  giftActionBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  ugcSafetyRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  ugcReportBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(244, 63, 94, 0.12)',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.3)',
  },
  ugcReportBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#f43f5e',
  },
  ugcBlockBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  ugcBlockBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
    color: '#ef4444',
  },
  ugcReasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 10,
    marginBottom: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
  },
  ugcReasonItemSelected: {
    backgroundColor: 'rgba(3, 220, 254, 0.15)',
    borderWidth: 1,
    borderColor: '#03dcfe',
  },
  ugcReasonText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 13,
  },
  ugcReasonTextSelected: {
    color: '#03dcfe',
    fontWeight: '700',
  },
  adminToolsContainer: {
    backgroundColor: '#0F172A',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  adminToolsTitle: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FDE047',
    marginBottom: 10,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  adminToolsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  toolItemText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E2E8F0',
    marginLeft: 4,
  },
  // Self Seat Sheet
  selfSeatSheet: {
    backgroundColor: '#1E293B',
    marginHorizontal: 20,
    marginBottom: 40,
    borderRadius: 20,
    padding: 20,
  },
  selfSeatTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFF',
    marginBottom: 14,
    textAlign: 'center',
  },
  selfSeatActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0F172A',
    padding: 14,
    borderRadius: 12,
    marginBottom: 10,
  },
  selfSeatActionText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  selfSeatCancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  selfSeatCancelText: {
    fontSize: 12,
    color: '#94A3B8',
    fontWeight: '600',
  },
  // Gift Modal
  giftModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  giftModalSheet: {
    backgroundColor: '#1E1B4B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.15)',
  },
  giftModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  coinBalanceTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  coinBalanceNumber: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FDE047',
  },
  giftToLabel: {
    fontSize: 12,
    color: '#CBD5E1',
  },
  closeGiftBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  giftGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 16,
  },
  giftCard: {
    width: (width - 60) / 3,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  giftCardSelected: {
    borderColor: '#EC4899',
    backgroundColor: 'rgba(236, 72, 153, 0.15)',
  },
  giftIconEmoji: {
    fontSize: 32,
    marginBottom: 4,
  },
  giftNameText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFF',
    marginBottom: 2,
  },
  giftCostRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  giftCostText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FDE047',
  },
  sendGiftBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  sendGiftGradient: {
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendGiftBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFF',
  },
  // Edit Room
  editInputLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#CBD5E1',
    marginBottom: 6,
    marginTop: 8,
  },
  editTextInput: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#FFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  saveEditBtn: {
    borderRadius: 12,
    overflow: 'hidden',
    marginTop: 16,
  },
  saveEditGradient: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveEditText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFF',
  },

  /* Room Details Bottom Sheet */
  roomDetailsSheet: {
    backgroundColor: '#1E293B',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '85%',
  },
  roomDetailsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  roomCoverAvatarWrap: {
    position: 'relative',
    marginRight: 14,
  },
  roomCoverAvatar: {
    width: 68,
    height: 68,
    borderRadius: 20,
    borderWidth: 2,
    borderColor: '#EC4899',
  },
  roomLiveDotBadge: {
    position: 'absolute',
    bottom: -2,
    right: -2,
    backgroundColor: '#0F172A',
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  roomLivePulse: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },
  roomDetailsInfoCol: {
    flex: 1,
  },
  roomDetailsTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  roomDetailsMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  roomIdBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roomIdText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
  },
  roomFlagBadge: {
    fontSize: 14,
  },
  roomHotnessBadge: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  roomHotnessText: {
    color: '#F87171',
    fontSize: 11,
    fontWeight: '800',
  },
  roomCategoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  categoryPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  categoryPillText: {
    color: '#CBD5E1',
    fontSize: 10.5,
    fontWeight: '700',
  },
  
  announcementHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
    gap: 6,
  },
  
  announcementContent: {
    color: '#E2E8F0',
    fontSize: 13,
    lineHeight: 18,
  },
  hostProfileStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 14,
    padding: 10,
    marginBottom: 16,
  },
  hostStripAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    marginRight: 10,
  },
  hostStripDetails: {
    flex: 1,
  },
  hostStripName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  hostCrownTag: {
    backgroundColor: '#FEF08A',
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: 4,
  },
  hostCrownTagText: {
    color: '#854D0E',
    fontSize: 9,
    fontWeight: '900',
  },
  hostStripSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  roomDetailsActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  roomSettingsTriggerBtn: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  roomSettingsGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
  },
  roomSettingsBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  roomShareBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(99, 102, 241, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(99, 102, 241, 0.35)',
    borderRadius: 14,
    paddingVertical: 12,
  },
  roomShareBtnText: {
    color: '#818CF8',
    fontSize: 13.5,
    fontWeight: '800',
  },

  /* Room Settings Editor Sheet */
  roomSettingsSheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '90%',
  },
  settingsHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  settingsSheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    marginLeft: 8,
  },
  headerSavePillBtn: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  headerSavePillGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    gap: 4,
  },
  headerSavePillText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  fixedSettingsFooter: {
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  settingsSectionTitle: {
    color: '#CBD5E1',
    fontSize: 12.5,
    fontWeight: '800',
    marginBottom: 10,
  },
  coversScrollRow: {
    gap: 10,
    paddingBottom: 14,
  },
  coverThumbItem: {
    width: 64,
    height: 64,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  coverThumbSelected: {
    borderColor: '#EC4899',
  },
  coverThumbImg: {
    width: '100%',
    height: '100%',
  },
  coverCheckMark: {
    position: 'absolute',
    top: 4,
    right: 4,
    backgroundColor: '#EC4899',
    width: 18,
    height: 18,
    borderRadius: 9,
    justifyContent: 'center',
    alignItems: 'center',
  },
  settingsInputGroup: {
    marginBottom: 14,
  },
  settingsLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  settingsInputLabel: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
  },
  settingsCharCount: {
    color: '#64748B',
    fontSize: 11,
  },
  settingsTextInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: '#FFF',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  seatOptionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 6,
  },
  seatOptionChip: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  seatOptionChipActive: {
    backgroundColor: 'rgba(139, 92, 246, 0.25)',
    borderColor: '#8B5CF6',
  },
  seatOptionText: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '700',
  },
  seatOptionTextActive: {
    color: '#A78BFA',
    fontWeight: '800',
  },
  lockToggleRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  lockChoiceCard: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
  },
  lockChoiceCardActive: {
    borderColor: '#8B5CF6',
    backgroundColor: 'rgba(139, 92, 246, 0.12)',
  },
  lockChoiceTitle: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 6,
  },
  lockChoiceSub: {
    color: '#64748B',
    fontSize: 10,
    marginTop: 2,
  },
  pinInputContainer: {
    marginTop: 10,
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.25)',
  },
  pinInputHint: {
    color: '#F87171',
    fontSize: 11.5,
    fontWeight: '700',
    marginBottom: 6,
  },
  pinTextInput: {
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#FFF',
    fontSize: 16,
    letterSpacing: 6,
    textAlign: 'center',
    fontWeight: '800',
  },
  saveSettingsSubmitBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 18,
    marginBottom: 8,
  },
  saveSettingsSubmitGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
  },
  saveSettingsSubmitText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  lockedSeatCircle: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderColor: 'rgba(245, 158, 11, 0.4)',
    borderWidth: 1.5,
  },
  manualUploadAvatarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginTop: 8,
    marginBottom: 16,
  },
  manualUploadAvatarPreview: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#1E293B',
  },
  manualUploadActionsCol: {
    flex: 1,
    marginLeft: 12,
  },
  manualUploadTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  manualUploadSub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
    marginBottom: 8,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  uploadMiniBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },
  bulletOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    elevation: 9999,
  },
  flyingBulletCard: {
    position: 'absolute',
    alignSelf: 'flex-start',
    zIndex: 99999,
    elevation: 99999,
  },
  flyingBulletGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: 20,
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  flyingBulletAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 6,
    borderWidth: 1,
    borderColor: '#FFF',
  },
  flyingBulletAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#334155',
  },
  flyingBulletUser: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
    marginRight: 4,
  },
  flyingBulletText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
    maxWidth: 220,
  },
  bulletToggleBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  bulletToggleBtnActive: {
    backgroundColor: '#7C3AED',
    borderWidth: 1,
    borderColor: '#A78BFA',
  },
  bulletActiveDot: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#10B981',
  },
  bulletChatBadge: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 4,
    alignSelf: 'flex-start',
    marginBottom: 2,
  },
  bulletChatBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },

  /* Room Tools Sheet (Screenshot 6) */
  roomToolsSheet: {
    backgroundColor: '#18181B',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  toolsPillRow: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 12,
  },
  actionPillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0E7490',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 22,
  },
  actionPillText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  actionPillIconCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  roomToolsTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 8,
    marginBottom: 16,
  },
  toolsIconsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  toolCircleCol: {
    alignItems: 'center',
    width: (width - 40) / 5,
  },
  toolRoundIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  toolRoundIconMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
  },
  toolRoundLabel: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },

  /* Emoji Sheet (Screenshot 5) */
  emojiSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  emojiTabsRow: {
    flexDirection: 'row',
    gap: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 14,
  },
  emojiTabItem: {
    padding: 6,
    borderRadius: 12,
  },
  emojiTabItemActive: {
    backgroundColor: '#F1F5F9',
  },
  emojiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
  },
  emojiGridCard: {
    width: (width - 64) / 4,
    alignItems: 'center',
    paddingVertical: 10,
  },
  emojiGridIcon: {
    fontSize: 34,
    marginBottom: 4,
  },
  emojiGridLabel: {
    fontSize: 11,
    color: '#475569',
    fontWeight: '500',
  },

  /* Message Notices Sheet (Screenshot 7) */
  messageNoticesSheet: {
    backgroundColor: '#1E1206',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 14,
  },
  messageNoticesHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 12,
  },
  messageNoticesTitle: {
    color: '#FFF',
    fontSize: 17,
    fontWeight: '700',
  },
  messageRowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.05)',
  },
  noticeIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  noticeInfoCol: {
    flex: 1,
  },
  noticeTitle: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '600',
  },
  noticeTimestamp: {
    color: '#94A3B8',
    fontSize: 11,
  },

  /* Gift Modal Screenshot 8 Styles */
  giftRecipientsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
    paddingHorizontal: 6,
  },
  recipientPill: {
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  recipientPillActive: {
    backgroundColor: '#D97706',
  },
  recipientPillText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '600',
  },
  giftTabsScroll: {
    flexDirection: 'row',
    gap: 16,
    paddingBottom: 8,
    paddingHorizontal: 6,
  },
  giftTabItem: {
    alignItems: 'center',
    paddingBottom: 4,
  },
  giftTabText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  giftTabTextActive: {
    color: '#FFF',
    fontWeight: '700',
  },
  giftTabActiveLine: {
    width: 16,
    height: 3,
    backgroundColor: '#FFF',
    borderRadius: 2,
    marginTop: 4,
  },
  giftGridScreenshot: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 8,
    marginVertical: 10,
  },
  giftItemCard: {
    width: (width - 56) / 4,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
    position: 'relative',
  },
  giftItemCardSelected: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.1)',
  },
  weeklyBadgeWrap: {
    position: 'absolute',
    top: 3,
    right: 3,
    backgroundColor: '#2563EB',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 4,
  },
  weeklyBadgeText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '800',
  },
  giftLargeIcon: {
    fontSize: 28,
    marginVertical: 4,
  },
  giftDaysRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  giftDaysText: {
    fontSize: 9,
    color: '#94A3B8',
  },
  giftItemName: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
    textAlign: 'center',
  },
  giftPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  giftPriceVal: {
    color: '#CBD5E1',
    fontSize: 10,
    fontWeight: '700',
  },
  giftBottomControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.08)',
  },
  giftCoinBalanceCol: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  giftBalanceText: {
    color: '#F59E0B',
    fontSize: 16,
    fontWeight: '800',
    marginRight: 6,
  },
  giftTopUpLink: {
    color: '#F59E0B',
    fontSize: 12,
    fontWeight: '700',
  },
  giftActionRightCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  giftCountBox: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  giftCountText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  giftSendPillBtn: {
    backgroundColor: '#92400E',
    paddingHorizontal: 22,
    paddingVertical: 7,
    borderRadius: 16,
  },
  giftSendPillBtnText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '700',
  },
  // Modal 8 Empty Seat Action Sheet (Screenshot 3)
  emptySeatActionSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 16,
    width: '100%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 20,
  },
  emptySeatActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 14,
  },
  emptySeatActionItem: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 64,
  },
  emptySeatIconCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  emptySeatActionLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  // Dynamic Bottom Bar Controls
  controlCircleBtnActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1.5,
    borderColor: '#10B981',
  },
  controlCircleBtnMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  bottomBarInputPill: {
    flex: 1,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    marginHorizontal: 4,
  },
  bottomBarInputPlaceholder: {
    color: 'rgba(255, 255, 255, 0.65)',
    fontSize: 12,
    fontWeight: '500',
    flex: 1,
  },
  floatingChatInputBarContainer: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 25,
  },
  replyPreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    borderTopWidth: 1,
    borderTopColor: 'rgba(56, 189, 248, 0.3)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  replyPreviewBarLine: {
    width: 3,
    height: 28,
    backgroundColor: '#38BDF8',
    borderRadius: 2,
  },
  replyPreviewUserText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '800',
  },
  replyPreviewSnippetText: {
    color: 'rgba(255, 255, 255, 0.75)',
    fontSize: 11,
    marginTop: 1,
  },
  messageActionBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  messageActionSheet: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  messageActionHeader: {
    paddingBottom: 12,
    marginBottom: 6,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.08)',
  },
  messageActionTitle: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '800',
  },
  messageActionPreview: {
    color: '#94A3B8',
    fontSize: 12,
    marginTop: 3,
    fontStyle: 'italic',
  },
  messageActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 8,
    borderRadius: 10,
  },
  messageActionBtnText: {
    color: '#F1F5F9',
    fontSize: 14,
    fontWeight: '700',
  },
  floatingChatInputBar: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1238',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    zIndex: 9999,
    elevation: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    gap: 8,
  },

  // Image 1 & 2 Header Styles
  headerRoomInfoTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: width * 0.55,
  },
  headerRoomAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    marginRight: 8,
  },
  headerRoomTexts: {
    flex: 1,
  },
  headerRoomTitle: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  headerRoomSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  headerRoomIdText: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  headerRoomMembersText: {
    color: '#E2E8F0',
    fontSize: 10,
    fontWeight: '700',
  },
  headerRightActionIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  headerIconBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Sub Header: Group Tag & Top Contributors
  groupPillBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(147, 51, 234, 0.35)',
    borderColor: 'rgba(168, 85, 247, 0.6)',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  groupPillText: {
    color: '#E9D5FF',
    fontSize: 11,
    fontWeight: '800',
  },
  topContribRowTouch: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  topContribActions: {
    alignItems: 'flex-end',
    gap: 4,
  },
  topTasksButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(37, 99, 235, 0.82)',
    borderWidth: 1,
    borderColor: 'rgba(191, 219, 254, 0.6)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  topTasksText: {
    color: '#EFF6FF',
    fontSize: 10,
    fontWeight: '800',
  },
  contribAvatarWrap: {
    position: 'relative',
  },
  contribRankBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    width: 13,
    height: 13,
    borderRadius: 6.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#FFF',
  },
  contribRankText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '900',
  },
  emptyContribRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contribEmptyCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },

  // Image 1 Top Flying Gift Banner
  flyingGiftBannerContainer: {
    position: 'absolute',
    top: 90,
    left: 12,
    zIndex: 999,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#BE185D',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.6,
    shadowRadius: 6,
    elevation: 8,
  },
  flyingGiftGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 5,
    gap: 6,
  },
  flyingGiftAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  flyingGiftTextCol: {
    maxWidth: 110,
  },
  flyingGiftSender: {
    color: '#FEF08A',
    fontSize: 10,
    fontWeight: '800',
  },
  flyingGiftAction: {
    color: '#FFF',
    fontSize: 8.5,
    fontWeight: '600',
  },
  flyingGiftEmoji: {
    fontSize: 16,
  },
  flyingGiftMultiplier: {
    fontSize: 18,
    fontWeight: '900',
    color: '#FDE047',
    fontStyle: 'italic',
  },

  // PK Button
  pkButtonContainer: {
    alignItems: 'center',
    marginVertical: 4,
  },
  pkButton: {
    borderRadius: 14,
    padding: 1.2,
    backgroundColor: '#38BDF8',
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.6,
    shadowRadius: 4,
    elevation: 4,
  },
  pkGradient: {
    paddingHorizontal: 16,
    paddingVertical: 2.5,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pkText: {
    fontSize: 12,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#38BDF8',
    letterSpacing: 1.5,
  },

  // Notice & Announcement & Event (Image 2)
  noticeAnnouncementRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    marginHorizontal: 10,
    marginTop: 2,
    gap: 8,
  },
  noticeAnnouncementCol: {
    flex: 1,
    gap: 4,
  },
  noticeCard: {
    backgroundColor: 'rgba(9, 32, 42, 0.85)',
    borderColor: 'rgba(20, 75, 90, 0.6)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  noticeText: {
    color: '#F59E0B',
    fontSize: 10,
    lineHeight: 13.5,
    fontWeight: '500',
  },
  announcementCard: {
    backgroundColor: 'rgba(9, 32, 42, 0.85)',
    borderColor: 'rgba(20, 75, 90, 0.6)',
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  announcementHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  announcementLabel: {
    color: '#F59E0B',
    fontSize: 10,
    fontWeight: 'bold',
  },
  announcementBody: {
    color: '#FDE047',
    fontSize: 10,
    lineHeight: 13.5,
  },
  sideEventCard: {
    width: 90,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(30, 10, 45, 0.85)',
  },
  sideEventGradient: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingVertical: 6,
  },
  sideEventTitle: {
    fontSize: 10.5,
    fontWeight: '900',
    color: '#FFF',
    textShadowColor: 'rgba(236, 72, 153, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  sideEventSub: {
    fontSize: 13,
    fontWeight: '900',
    color: '#FDE047',
  },
  sideEventDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingBottom: 4,
  },
  eventDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
  },
  eventDotActive: {
    width: 10,
    backgroundColor: '#FFF',
  },

  // Come on mic and chat together Banner (Compact, matches announcement & welcome width)
  comeOnMicBanner: {
    maxWidth: width * 0.78,
    alignSelf: 'flex-start',
    marginTop: 4,
    marginBottom: 4,
    borderRadius: 8,
    overflow: 'hidden',
    shadowColor: '#C084FC',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 4,
  },
  comeOnMicGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  comeOnMicText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  comeOnMicIconWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  // Floating Widgets on Right Side (Lucky, Bag, Solid Green Message Button)
  rightFloatingWidgetsCol: {
    position: 'absolute',
    right: 10,
    bottom: 95,
    alignItems: 'center',
    gap: 10,
    zIndex: 40,
    elevation: 10,
  },
  luckyFruitWidget: {
    alignItems: 'center',
  },
  luckyFruitBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.2,
    borderColor: '#F472B6',
  },
  luckyFruitLabel: {
    fontSize: 7.5,
    fontWeight: '900',
    color: '#FFF',
  },
  luckyDotsRow: {
    flexDirection: 'row',
    gap: 2,
    marginTop: 2,
  },
  tinyDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.4)',
  },
  treasureChestWidget: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  floatingChatBubbleBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#22C55E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 6,
  },
  floatingInboxBadge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: '#EF4444',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  floatingInboxBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },

  // Announcement Edit Modal
  announcementModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  announcementModalCard: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 18,
    padding: 20,
    borderWidth: 1.2,
    borderColor: 'rgba(245, 158, 11, 0.4)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  announcementModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  announcementModalTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  announcementTextInput: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 12,
    padding: 12,
    color: '#FFF',
    fontSize: 13,
    minHeight: 80,
    textAlignVertical: 'top',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.15)',
  },
  announcementModalButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
    marginTop: 16,
  },
  announcementCancelBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  announcementCancelText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  announcementSaveBtn: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
  },
  announcementSaveText: {
    color: '#000',
    fontSize: 13,
    fontWeight: '800',
  },
  liveRequestBannerContainer: {
    marginHorizontal: 12,
    marginBottom: 8,
    gap: 6,
    zIndex: 99,
  },
  liveRequestCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 41, 59, 0.95)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.5)',
  },
  liveRequestAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 10,
    backgroundColor: '#334155',
  },
  liveRequestInfo: {
    flex: 1,
  },
  liveRequestName: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },
  liveRequestSub: {
    color: '#F59E0B',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 1,
  },
  liveRequestActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  liveRequestDeclineBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#EF4444',
  },
  liveRequestDeclineText: {
    color: '#EF4444',
    fontSize: 11,
    fontWeight: '700',
  },
  liveRequestAcceptBtn: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: '#10B981',
  },
  liveRequestAcceptText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },
  systemChatBubble: {
    backgroundColor: 'rgba(25, 18, 5, 0.88)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginVertical: 3,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.65)',
    alignSelf: 'flex-start',
    maxWidth: width * 0.85,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.3,
    shadowRadius: 3,
  },
  systemChatText: {
    color: '#FFD700',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.3,
    textShadowColor: 'rgba(0, 0, 0, 0.95)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2.5,
  },
  voiceMenuColumn: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: 96,
    marginTop: -52,
  },
  voiceGameIconAboveMenu: {
    alignItems: 'center',
    marginBottom: 6,
    zIndex: 25,
  },
  voiceGameGradientBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF1493',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  voiceGamePillTag: {
    position: 'absolute',
    bottom: -6,
    backgroundColor: '#FF1493',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FFF',
  },
  voiceGamePillText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  voiceRoomTopHalf: {
    height: '50%',
    width: '100%',
    overflow: 'hidden',
  },
  voiceRoomBottomHalf: {
    height: '50%',
    width: '100%',
    backgroundColor: '#0F172A',
  },
  voiceRoomFull: {
    flex: 1,
    width: '100%',
  },
  voiceGameModalWrapper: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 100,
    elevation: 25,
    justifyContent: 'flex-end',
  },
  voiceGameBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  voiceGameAreaContainer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: Math.round(Dimensions.get('window').height * 0.72),
    backgroundColor: '#0B0716',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    overflow: 'hidden',
    zIndex: 101,
    elevation: 30,
    borderTopWidth: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.35,
    shadowRadius: 10,
  },
  voiceGameAreaFullscreen: {
    top: 0,
    height: '100%',
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    borderTopWidth: 0,
  },
  floatingMiniGamePill: {
    position: 'absolute',
    right: 14,
    bottom: 110,
    zIndex: 90,
    elevation: 10,
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
  },
  floatingMiniGameGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.35)',
  },
  floatingMiniGameText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    maxWidth: 90,
  },
  floatingMiniGameDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#00F0FF',
  },
});
