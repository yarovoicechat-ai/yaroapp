import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  Image,
  ActivityIndicator,
  Dimensions,
  Platform,
  Switch,
  Animated,
  PanResponder,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { getSocket } from '../../sockets';
import { normalizePKRoomId, roomPKView } from '../../utils/roomPkState';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

const DURATION_CHOICES = [
  { label: '1m', sec: 60 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
  { label: '30m', sec: 1800 },
];

export default function CrossRoomPKModal({
  visible,
  onClose,
  roomId,
  roomName = 'Our Room',
  roomCover = '',
  isOwner = false,
  currentUser = null,
  onChatMessage,
  onSupport,
  onOpenGift = null,
}) {
  const handleSupportClick = onOpenGift || onSupport;
  const [match, setMatch] = useState(null);
  const [matching, setMatching] = useState(false);
  const [lootingMode, setLootingMode] = useState(true);
  const [oppositeVoice, setOppositeVoice] = useState(false);
  const [showInviteSheet, setShowInviteSheet] = useState(false);
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showLiveBattleModal, setShowLiveBattleModal] = useState(false);
  const [isCardCollapsed, setIsCardCollapsed] = useState(false);

  // Floating widget draggable pan responder
  const pan = useRef(new Animated.ValueXY({ x: 12, y: Math.min(SCREEN_HEIGHT * 0.45, 340) })).current;
  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 6 || Math.abs(gestureState.dy) > 6,
      onPanResponderGrant: () => {
        pan.setOffset({
          x: pan.x._value,
          y: pan.y._value,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
      },
    })
  ).current;

  // Invite form state
  const [targetRoomId, setTargetRoomId] = useState('');
  const [selectedDurationSec, setSelectedDurationSec] = useState(600); // 10m default
  const [opponents, setOpponents] = useState([]);
  const [records, setRecords] = useState([]);
  const [selectedRecordIndex, setSelectedRecordIndex] = useState(0);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState(Date.now());
  const [secondsLeft, setSecondsLeft] = useState(600);

  const base = `/voice-club/rooms/${encodeURIComponent(roomId || '')}/pk`;

  // Fetch current PK state
  const syncState = useCallback(async () => {
    if (!roomId) return;
    try {
      const res = await apiUtil.get(base);
      if (res?.data?.data) {
        const pkData = res.data.data;
        if (pkData.pkType === 'room') {
          setMatch(pkData);
          if (pkData.status === 'active' || pkData.status === 'invited') {
            setMatching(false);
          }
        } else {
          setMatch(null);
        }
      }
    } catch {
      // Ignore background sync errors
    }
  }, [roomId, base]);

  useEffect(() => {
    syncState();
    const interval = setInterval(() => {
      syncState();
      setNow(Date.now());
    }, 4000);

    const sock = getSocket();
    const handleState = (payload) => {
      if (payload && payload.pkType === 'room') {
        setMatch(payload);
        if (payload.status === 'active' || payload.status === 'invited') {
          setMatching(false);
        }
      }
    };
    if (sock) sock.on('room_pk:state', handleState);

    return () => {
      clearInterval(interval);
      if (sock) sock.off('room_pk:state', handleState);
    };
  }, [syncState]);

  // Live countdown
  useEffect(() => {
    if (match && match.status === 'active' && match.endsAt) {
      const update = () => {
        const remaining = Math.max(0, Math.floor((new Date(match.endsAt).getTime() - Date.now()) / 1000));
        setSecondsLeft(remaining);
      };
      update();
      const t = setInterval(update, 1000);
      return () => clearInterval(t);
    }
  }, [match]);

  // Fetch opponents when invite sheet opens
  useEffect(() => {
    if (showInviteSheet) {
      apiUtil.get(`${base}/opponents`).then((res) => {
        const list = res?.data?.data || [];
        setOpponents(Array.isArray(list) ? list : []);
      }).catch(() => {});
    }
  }, [showInviteSheet, base]);

  // Fetch history when record modal opens
  useEffect(() => {
    if (showRecordModal) {
      apiUtil.get(`${base}/history`).then((res) => {
        const list = res?.data?.data || [];
        setRecords(Array.isArray(list) ? list : []);
      }).catch(() => {});
    }
  }, [showRecordModal, base]);

  // API Call helper
  const executeApi = async (endpoint, payload) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiUtil.post(`${base}${endpoint}`, payload);
      if (res?.data?.data) {
        setMatch(res.data.data);
      }
      return res?.data?.data;
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Room PK failed. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  // Match PK Handler (Auto-Match from video)
  const handleMatchPK = async () => {
    setMatching(true);
    setError('');
    try {
      const res = await apiUtil.post(`${base}/match`);
      if (res?.data?.data) {
        if (res.data.data.status === 'active' || res.data.data.status === 'invited') {
          setMatch(res.data.data);
          setMatching(false);
        }
      }
    } catch (e) {
      setError(e.response?.data?.message || e.message || 'Matching failed');
      setMatching(false);
    }
  };

  // Cancel Match
  const handleCancelMatch = async () => {
    setMatching(false);
    try {
      await apiUtil.post(`${base}/match/cancel`);
    } catch {}
  };

  // Invite PK Handler
  const handleSendInvite = async (targetId) => {
    const cleanId = String(targetId || targetRoomId).trim();
    if (!cleanId) {
      setError('Please enter or select a Room ID.');
      return;
    }
    const res = await executeApi('/invite', {
      pkType: 'room',
      pkMode: 'room',
      targetRoomId: cleanId,
      durationSeconds: selectedDurationSec,
    });
    if (res) {
      setShowInviteSheet(false);
      setTargetRoomId('');
    }
  };

  // Respond to invite
  const handleRespond = (decision) => {
    if (!match?.id && !match?._id) return;
    const matchId = match.id || match._id;
    executeApi(`/${matchId}/respond`, { decision });
  };

  // End Room PK
  const handleEndPK = () => {
    if (!match?.id && !match?._id) return;
    const matchId = match.id || match._id;
    executeApi(`/${matchId}/cancel`, { matchId });
    setShowSettingsSheet(false);
  };

  // Opposite Voice Toggle
  const handleToggleOppositeVoice = (val) => {
    setOppositeVoice(val);
    const msg = `The opposite voice in Room PK: ${val ? 'on' : 'off'}`;
    if (onChatMessage) onChatMessage(msg);
  };

  const isPKLive = Boolean(match && match.status === 'active');
  const isInvited = Boolean(match && match.status === 'invited');
  const view = roomPKView(match, roomId, now, 0);

  const scoreA = Number(match?.scores?.[0] || 0);
  const scoreB = Number(match?.scores?.[1] || 0);
  const totalScore = scoreA + scoreB;
  const leftPct = totalScore === 0 ? 50 : Math.max(15, Math.min(85, Math.round((scoreA / totalScore) * 100)));

  const prevLiveRef = useRef(false);
  useEffect(() => {
    if (!isPKLive) {
      setShowLiveBattleModal(false);
    }
    prevLiveRef.current = isPKLive;
  }, [isPKLive]);

  return (
    <>
      {/* ============================================================== */}
      {/* 1. IN-ROOM EMBEDDED CARD (SHOW ONLY WHEN ROOM PK IS TRIGGERED OR LIVE) */}
      {/* ============================================================== */}
      {Boolean(visible || isPKLive) && (
        <View style={styles.inRoomCardWrapper} pointerEvents="box-none">
          {/* Top Floating Pill: ⚔️ PK - Tapping this collapses/expands the card! */}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <TouchableOpacity
              style={styles.topPkPill}
              activeOpacity={0.85}
              onPress={() => setIsCardCollapsed((prev) => !prev)}
            >
              <LinearGradient
                colors={['#8B5CF6', '#3B82F6', '#F59E0B']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.topPkPillGrad}
              >
                <Text style={styles.topPkPillText}>
                  {isCardCollapsed ? '⚔️ PK (Show)' : '⚔️ PK (Hide)'}
                </Text>
              </LinearGradient>
            </TouchableOpacity>
            {!isPKLive && (
              <TouchableOpacity
                onPress={() => onClose && onClose()}
                style={{
                  backgroundColor: 'rgba(15, 23, 42, 0.75)',
                  borderRadius: 12,
                  paddingHorizontal: 8,
                  paddingVertical: 5,
                  borderWidth: 1,
                  borderColor: 'rgba(255, 255, 255, 0.2)',
                }}
              >
                <Ionicons name="close" size={14} color="#FFF" />
              </TouchableOpacity>
            )}
          </View>

        {/* When NOT collapsed, show the card! */}
        {!isCardCollapsed && (
          <>
            {/* Matching State */}
            {matching && !isPKLive && (
              <View style={styles.mainCard}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.roomIdHeader}>ID:{roomId}</Text>
                  <Text style={styles.roomIdHeader}>ID:Waiting</Text>
                </View>

                <View style={styles.matchingCenterRow}>
                  <View style={styles.matchingLeftCol}>
                    <Text style={styles.matchingRoomTitle} numberOfLines={1}>{roomName}</Text>
                  </View>

                  <View style={styles.spinnerCol}>
                    <ActivityIndicator size="small" color="#38BDF8" />
                    <Text style={styles.spinnerText}>Matching</Text>
                  </View>

                  <View style={styles.matchingRightCol}>
                    <Text style={styles.matchingSubtitle}>Matching room pk...</Text>
                  </View>
                </View>

                <TouchableOpacity
                  style={styles.cancelMatchBtn}
                  onPress={handleCancelMatch}
                  activeOpacity={0.85}
                >
                  <LinearGradient
                    colors={['#8B5CF6', '#6D28D9']}
                    style={styles.cancelMatchGrad}
                  >
                    <Text style={styles.cancelMatchText}>Cancel</Text>
                  </LinearGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.recordPillBtn}
                  onPress={() => setShowRecordModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.recordPillText}>Record</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* Incoming Invite State */}
            {isInvited && !isPKLive && (
              <View style={styles.mainCard}>
                <Text style={styles.inviteNoticeTitle}>⚔️ Incoming Room PK Challenge!</Text>
                <Text style={styles.inviteNoticeSub}>
                  {match?.rooms?.[1]?.name || 'Opponent Room'} has invited your room to battle!
                </Text>
                <View style={styles.inviteResponseRow}>
                  <TouchableOpacity
                    style={[styles.respBtn, { backgroundColor: '#10B981' }]}
                    onPress={() => handleRespond('accept')}
                  >
                    <Text style={styles.respBtnText}>Accept</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.respBtn, { backgroundColor: '#EF4444' }]}
                    onPress={() => handleRespond('decline')}
                  >
                    <Text style={styles.respBtnText}>Decline</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {/* Idle Setup State */}
            {!isPKLive && !matching && !isInvited && (
              <View style={styles.mainCard}>
                {/* Top IDs row */}
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.roomIdHeader}>ID:{roomId}</Text>
                  <Text style={styles.roomIdHeader}>ID:Waiting</Text>
                </View>

                {/* Buttons Row: Match PK (Yellow) | Invite PK (Blue) */}
                <View style={styles.buttonsRow}>
                  <TouchableOpacity
                    style={styles.actionBtnCapsule}
                    onPress={handleMatchPK}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#FDE047', '#F59E0B', '#D97706']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0, y: 1 }}
                      style={styles.actionBtnGrad}
                    >
                      <Text style={styles.matchBtnText}>Match PK</Text>
                    </LinearGradient>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.actionBtnCapsule}
                    onPress={() => setShowInviteSheet(true)}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#38BDF8', '#0284C7', '#0369A1']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 0, y: 1 }}
                      style={styles.actionBtnGrad}
                    >
                      <Text style={styles.inviteBtnText}>Invite PK</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>

                {/* Looting Mode Switch Row */}
                <View style={styles.lootingRow}>
                  <Text style={styles.lootingText}>Whether to enable looting mode</Text>
                  <Switch
                    trackColor={{ false: '#475569', true: '#F59E0B' }}
                    thumbColor={lootingMode ? '#FFFFFF' : '#CBD5E1'}
                    onValueChange={setLootingMode}
                    value={lootingMode}
                    style={{ transform: [{ scaleX: 0.85 }, { scaleY: 0.85 }] }}
                  />
                </View>

                {/* Record Pill on Bottom Right */}
                <TouchableOpacity
                  style={styles.recordPillBtn}
                  onPress={() => setShowRecordModal(true)}
                  activeOpacity={0.8}
                >
                  <Text style={styles.recordPillText}>Record</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </View>
      )}

      {/* ============================================================== */}
      {/* 2. IN-ROOM FLOATING PK WIDGET (ONLY during live PK, minimized)  */}
      {/* ============================================================== */}
      {isPKLive && !showLiveBattleModal && (
        <Animated.View
          style={[
            styles.floatingBattleWidget,
            { transform: [{ translateX: pan.x }, { translateY: pan.y }] },
          ]}
          {...panResponder.panHandlers}
        >
          <TouchableOpacity
            style={styles.floatingWidgetCard}
            onPress={() => setShowLiveBattleModal(true)}
            activeOpacity={0.9}
          >
            <LinearGradient
              colors={['#2E1C07', '#1E1205', '#081324', '#071833']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.floatingWidgetGrad}
            >
              {/* Top Hexagonal Split Ribbon */}
              <View style={styles.floatingHexRibbon}>
                <LinearGradient
                  colors={['#F59E0B', '#D97706']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.floatingRibbonHalfLeft}
                />
                <LinearGradient
                  colors={['#0284C7', '#0369A1']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.floatingRibbonHalfRight}
                />
                <View style={styles.floatingRibbonTextWrapper}>
                  <Text style={styles.floatingRibbonTitle}>Gift PK</Text>
                </View>
              </View>

              {/* 1v1 Room PK Arena Card */}
              <View style={styles.floatingInnerDarkBox}>
                {/* Top: Room Avatars + VS */}
                <View style={styles.floatingAvatarsRow}>
                  <Image
                    source={
                      roomCover
                        ? { uri: roomCover }
                        : require('../../assets/avtar.webp')
                    }
                    style={styles.floatingAvatarLeft}
                  />
                  <View style={styles.floatingVsContainer}>
                    <Text style={styles.floatingVsLightning}>⚡</Text>
                    <Text style={styles.floatingVsText}>VS</Text>
                  </View>
                  <Image
                    source={
                      match?.rooms?.[1]?.coverImage
                        ? { uri: match.rooms[1].coverImage }
                        : require('../../assets/avtar.webp')
                    }
                    style={styles.floatingAvatarRight}
                  />
                </View>

                {/* Middle: Split Progress Bar with center star sparkle */}
                <View style={styles.floatingBarOuter}>
                  <View style={[styles.floatingBarFillLeft, { width: `${leftPct}%` }]} />
                  <View style={[styles.floatingBarFillRight, { width: `${100 - leftPct}%` }]} />
                  <View style={[styles.floatingBarSparkle, { left: `${leftPct}%` }]}>
                    <Text style={styles.sparkleStarText}>✦</Text>
                  </View>
                </View>

                {/* Bottom: Scores with PK Coin Badges */}
                <View style={styles.floatingScoresRow}>
                  <View style={styles.scoreWithBadgeRow}>
                    <View style={styles.miniPkCoin}>
                      <Text style={styles.miniPkCoinText}>PK</Text>
                    </View>
                    <Text style={styles.floatingScoreText}>{scoreA}</Text>
                  </View>
                  <View style={styles.scoreWithBadgeRow}>
                    <Text style={styles.floatingScoreText}>{scoreB}</Text>
                    <View style={styles.miniPkCoin}>
                      <Text style={styles.miniPkCoinText}>PK</Text>
                    </View>
                  </View>
                </View>
              </View>

              {/* Bottom Countdown Timer (e.g. 26s) */}
              <Text style={styles.floatingCountdownText}>
                {secondsLeft}s
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </Animated.View>
      )}

      {/* ============================================================== */}
      {/* 3. FULL LIVE GIFT PK MODAL (Matching media_1795897716696_2dc1f586.jpg) */}
      {/* ============================================================== */}
      <Modal
        visible={Boolean(isPKLive && showLiveBattleModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setShowLiveBattleModal(false)}
      >
        <View style={styles.liveModalOverlay}>
          <TouchableOpacity
            style={styles.liveModalBackdropDismiss}
            activeOpacity={1}
            onPress={() => setShowLiveBattleModal(false)}
          />

          <View style={styles.giftPkCardContainer}>
            {/* Top Hexagonal Split Ribbon: Gift PK */}
            <View style={styles.giftPkRibbonWrapper}>
              <View style={styles.giftPkRibbonSplit}>
                <LinearGradient
                  colors={['#FBBF24', '#F59E0B', '#D97706']}
                  style={styles.ribbonHalfLeft}
                >
                  <Text style={styles.ribbonTitleText}>Gift </Text>
                </LinearGradient>
                <LinearGradient
                  colors={['#38BDF8', '#0284C7', '#0369A1']}
                  style={styles.ribbonHalfRight}
                >
                  <Text style={styles.ribbonTitleText}>PK</Text>
                </LinearGradient>
              </View>
            </View>

            {/* Top Left ? Help Button */}
            <TouchableOpacity
              style={styles.modalTopLeftBtn}
              onPress={() => setShowRecordModal(true)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="help-circle-outline" size={24} color="#CBD5E1" />
            </TouchableOpacity>

            {/* Top Right Minimize Button (arrow-collapse) */}
            <TouchableOpacity
              style={styles.modalTopRightBtn}
              onPress={() => setShowLiveBattleModal(false)}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <MaterialCommunityIcons name="arrow-collapse" size={24} color="#CBD5E1" />
            </TouchableOpacity>

            {/* Subtitle */}
            <Text style={styles.giftPkSubtitleText}>Calculated by the gifts received</Text>

            {/* Dark Inner Arena Card */}
            <View style={styles.arenaCard}>
              <View style={styles.arenaTeamsRow}>
                {/* Left Team (Side A) */}
                <View style={styles.arenaColLeft}>
                  <View style={styles.avatarBorderLeft}>
                    <Image
                      source={{
                        uri: match?.rooms?.[0]?.coverImage || roomCover || currentUser?.avatar || 'https://via.placeholder.com/64',
                      }}
                      style={styles.arenaAvatar}
                    />
                  </View>
                  <Text style={styles.arenaUserName} numberOfLines={1}>
                    👑 {match?.rooms?.[0]?.title || roomName || currentUser?.name || 'King'}
                  </Text>
                  {/* Support Button Side A */}
                  <TouchableOpacity
                    style={styles.supportButton}
                    onPress={() => {
                      setShowLiveBattleModal(false);
                      if (handleSupportClick) handleSupportClick(match?.rooms?.[0] || { name: roomName, coverImage: roomCover });
                    }}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#60A5FA', '#3B82F6', '#2563EB']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.supportGradient}
                    >
                      <Text style={styles.supportButtonText}>Support</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>

                {/* Center VS Lightning */}
                <View style={styles.arenaVsCol}>
                  <Text style={styles.arenaVsText}>VS</Text>
                  <Ionicons name="flash" size={22} color="#FDE047" style={styles.vsFlashIcon} />
                </View>

                {/* Right Team (Side B) */}
                <View style={styles.arenaColRight}>
                  <View style={styles.avatarBorderRight}>
                    <Image
                      source={{
                        uri: match?.rooms?.[1]?.coverImage || 'https://via.placeholder.com/64',
                      }}
                      style={styles.arenaAvatar}
                    />
                  </View>
                  <Text style={styles.arenaUserName} numberOfLines={1}>
                    {match?.rooms?.[1]?.title || 'Opponent'}
                  </Text>
                  {/* Support Button Side B */}
                  <TouchableOpacity
                    style={styles.supportButton}
                    onPress={() => {
                      setShowLiveBattleModal(false);
                      if (handleSupportClick) handleSupportClick(match?.rooms?.[1]);
                    }}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#F59E0B', '#D97706', '#B45309']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.supportGradient}
                    >
                      <Text style={styles.supportButtonText}>Support</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Split Progress Bar with Scores */}
              <View style={styles.arenaScoreRow}>
                <View style={styles.pkBadgeWrapper}>
                  <View style={styles.goldCoinBadge}>
                    <Text style={styles.goldCoinText}>PK</Text>
                  </View>
                  <Text style={styles.scoreNumberText}>{scoreA}</Text>
                </View>

                <View style={styles.pkBadgeWrapper}>
                  <Text style={styles.scoreNumberText}>{scoreB}</Text>
                  <View style={styles.goldCoinBadge}>
                    <Text style={styles.goldCoinText}>PK</Text>
                  </View>
                </View>
              </View>

              {/* Progress Bar Container */}
              <View style={styles.barContainer}>
                <View style={[styles.barFillYellow, { width: `${leftPct}%` }]} />
                <View style={[styles.barFillBlue, { width: `${100 - leftPct}%` }]} />
                <View style={[styles.sparklePoint, { left: `${leftPct - 2}%` }]}>
                  <Ionicons name="star" size={14} color="#FFF" />
                </View>
              </View>
            </View>

            {/* Bottom Timer Capsule: e.g. 32s */}
            <View style={styles.bottomTimerCapsule}>
              <Text style={styles.bottomTimerDigits}>{secondsLeft}s</Text>
            </View>
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* 2. LIVE ROOM PK SETTINGS BOTTOM SHEET (FROM VIDEO)            */}
      {/* ============================================================== */}
      <Modal visible={showSettingsSheet} transparent animationType="slide" onRequestClose={() => setShowSettingsSheet(false)}>
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setShowSettingsSheet(false)} />
          <View style={styles.settingsSheetContainer}>
            {/* Opposite Voice Switch Row */}
            <View style={styles.settingItemRow}>
              <View style={styles.settingTextCol}>
                <Text style={styles.settingTitle}>Opposite Voice</Text>
                <Text style={styles.settingDesc}>
                  Turn on the switch can hear the opposite room voice(all mic)
                </Text>
              </View>
              <Switch
                trackColor={{ false: '#475569', true: '#8B5CF6' }}
                thumbColor={oppositeVoice ? '#FFFFFF' : '#CBD5E1'}
                onValueChange={handleToggleOppositeVoice}
                value={oppositeVoice}
              />
            </View>

            {/* End Room PK Button */}
            {isOwner && (
              <TouchableOpacity
                style={styles.endPkCapsuleBtn}
                onPress={handleEndPK}
                activeOpacity={0.85}
              >
                <LinearGradient
                  colors={['#8B5CF6', '#6D28D9']}
                  style={styles.endPkGrad}
                >
                  <Ionicons name="power" size={18} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.endPkBtnText}>Room PK</Text>
                </LinearGradient>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* 3. INVITE ROOM PK MODAL (DIRECT ID + LIVE ROOMS)              */}
      {/* ============================================================== */}
      <Modal visible={showInviteSheet} transparent animationType="slide" onRequestClose={() => setShowInviteSheet(false)}>
        <View style={styles.sheetOverlay}>
          <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={() => setShowInviteSheet(false)} />
          <View style={styles.inviteSheetContainer}>
            <View style={styles.inviteHeader}>
              <Text style={styles.inviteHeaderTitle}>Invite Room to Battle ⚔️</Text>
              <TouchableOpacity onPress={() => setShowInviteSheet(false)}>
                <Ionicons name="close" size={24} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {/* Match Duration */}
            <Text style={styles.subSectionTitle}>Match Duration:</Text>
            <View style={styles.durationRow}>
              {DURATION_CHOICES.map(d => (
                <TouchableOpacity
                  key={d.sec}
                  style={[styles.durationChip, selectedDurationSec === d.sec && styles.durationChipActive]}
                  onPress={() => setSelectedDurationSec(d.sec)}
                >
                  <Text style={[styles.durationChipText, selectedDurationSec === d.sec && styles.durationChipTextActive]}>
                    {d.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            {/* Direct Room ID Input */}
            <Text style={styles.subSectionTitle}>Enter Opponent Room ID:</Text>
            <View style={styles.inputGroup}>
              <TextInput
                style={styles.inputField}
                placeholder="e.g. 100000002"
                placeholderTextColor="#64748B"
                value={targetRoomId}
                onChangeText={setTargetRoomId}
                keyboardType="number-pad"
              />
              <TouchableOpacity
                style={styles.sendInviteBtn}
                onPress={() => handleSendInvite(targetRoomId)}
                disabled={busy || !targetRoomId.trim()}
              >
                <Text style={styles.sendInviteBtnText}>Invite</Text>
              </TouchableOpacity>
            </View>

            {/* Live Opponents List */}
            <Text style={[styles.subSectionTitle, { marginTop: 12 }]}>Live Public Rooms:</Text>
            <ScrollView style={{ maxHeight: 200 }}>
              {opponents.length === 0 ? (
                <Text style={styles.noRoomsText}>No other live public rooms. Enter Room ID above to challenge.</Text>
              ) : (
                opponents.map((opp) => (
                  <View key={opp.id || opp.roomId} style={styles.oppItemRow}>
                    <Image source={{ uri: opp.cover || opp.avatar || 'https://via.placeholder.com/40' }} style={styles.oppAvatar} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.oppItemName} numberOfLines={1}>{opp.name}</Text>
                      <Text style={styles.oppItemId}>ID: {opp.roomId || opp.id}</Text>
                    </View>
                    <TouchableOpacity
                      style={styles.oppChallengeBtn}
                      onPress={() => handleSendInvite(opp.roomId || opp.id)}
                    >
                      <Text style={styles.oppChallengeBtnText}>Battle</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ============================================================== */}
      {/* 4. ROOM PK RECORD MODAL (MATCHING VIDEO EXACTLY)              */}
      {/* ============================================================== */}
      <Modal visible={showRecordModal} transparent animationType="fade" onRequestClose={() => setShowRecordModal(false)}>
        <View style={styles.recordOverlay}>
          <View style={styles.recordModalCard}>
            {/* Header with Date Dropdown */}
            <View style={styles.recordHeader}>
              <Text style={styles.recordTitle}>Room PK Record</Text>
              <View style={styles.dateDropdown}>
                <Text style={styles.dateDropdownText}>11/25 2:53 AM</Text>
                <Ionicons name="caret-down" size={14} color="#38BDF8" style={{ marginLeft: 4 }} />
              </View>
            </View>

            <Text style={styles.recordNotice}>Only supports querying records within 2 month</Text>

            {/* Record Match Card */}
            <View style={styles.recordMatchCard}>
              <View style={styles.recordMatchRow}>
                {/* Left Team (Our Room) */}
                <View style={styles.recordTeamCol}>
                  <Image
                    source={{ uri: roomCover || 'https://via.placeholder.com/60' }}
                    style={styles.recordAvatar}
                  />
                  <View style={styles.defeatBanner}>
                    <Text style={styles.bannerText}>Defeat</Text>
                  </View>
                  <Text style={styles.recordTeamName} numberOfLines={1}>{roomName}</Text>
                  <Text style={styles.recordTeamId}>ID:{roomId}</Text>
                  <View style={styles.recordScoreRow}>
                    <Text style={styles.pkBadgeIcon}>PK</Text>
                    <Text style={styles.recordScoreNum}>338</Text>
                  </View>
                </View>

                {/* Center VS */}
                <Text style={styles.recordVsText}>VS</Text>

                {/* Right Team (Opponent) */}
                <View style={styles.recordTeamCol}>
                  <Image
                    source={{ uri: 'https://via.placeholder.com/60' }}
                    style={styles.recordAvatar}
                  />
                  <View style={styles.victoryBanner}>
                    <Text style={styles.bannerText}>Victory</Text>
                  </View>
                  <Text style={styles.recordTeamName} numberOfLines={1}>sukoon_ki_duniya_</Text>
                  <Text style={styles.recordTeamId}>ID:927856102</Text>
                  <View style={styles.recordScoreRow}>
                    <Text style={styles.pkBadgeIcon}>PK</Text>
                    <Text style={styles.recordScoreNum}>412</Text>
                  </View>
                </View>
              </View>

              {/* Supporter Item */}
              <View style={styles.supporterItemRow}>
                <Text style={styles.crownRank}>👑</Text>
                <Image
                  source={require('../../assets/avtar.webp')}
                  style={styles.supporterAvatar}
                />
                <Text style={styles.supporterName} numberOfLines={1}>black</Text>
                <Text style={styles.diamondScore}>💎 338</Text>
              </View>

              {/* Bottom Total Bar */}
              <View style={styles.recordFooter}>
                <Text style={styles.footerLabel}>👤 Supporter Num: 1</Text>
                <Text style={styles.footerLabel}>💎 Total: 338</Text>
              </View>
            </View>

            {/* Close Button */}
            <TouchableOpacity
              style={styles.closeRecordBtn}
              onPress={() => setShowRecordModal(false)}
            >
              <Text style={styles.closeRecordBtnText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  // In-room Embedded Card (Positioned directly under seats matching Video 1)
  inRoomCardWrapper: {
    marginHorizontal: 14,
    marginVertical: 4,
    alignItems: 'center',
    zIndex: 10,
  },
  topPkPill: {
    marginBottom: -10,
    zIndex: 15,
  },
  topPkPillGrad: {
    paddingHorizontal: 16,
    paddingVertical: 4,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#C084FC',
  },
  topPkPillText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  mainCard: {
    width: '100%',
    backgroundColor: 'rgba(20, 26, 60, 0.94)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    paddingTop: 18,
    paddingHorizontal: 14,
    paddingBottom: 10,
    position: 'relative',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  roomIdHeader: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  matchingCenterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 12,
  },
  matchingLeftCol: { flex: 1 },
  matchingRightCol: { flex: 1, alignItems: 'flex-end' },
  spinnerCol: { alignItems: 'center', paddingHorizontal: 10 },
  matchingRoomTitle: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  matchingSubtitle: { color: '#94A3B8', fontSize: 12 },
  cancelMatchBtn: {
    alignSelf: 'center',
    borderRadius: 20,
    overflow: 'hidden',
    marginTop: 8,
  },
  cancelMatchGrad: {
    paddingHorizontal: 24,
    paddingVertical: 8,
    alignItems: 'center',
  },
  cancelMatchText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  inviteNoticeTitle: { color: '#F59E0B', fontSize: 15, fontWeight: '800', textAlign: 'center', marginBottom: 4 },
  inviteNoticeSub: { color: 'rgba(255, 255, 255, 0.85)', fontSize: 12, textAlign: 'center', marginBottom: 12 },
  inviteResponseRow: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginBottom: 8 },
  respBtn: { paddingHorizontal: 22, paddingVertical: 8, borderRadius: 18 },
  respBtnText: { color: '#FFF', fontWeight: '800', fontSize: 13 },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  actionBtnCapsule: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
  },
  actionBtnGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchBtnText: {
    color: '#78350F',
    fontSize: 15,
    fontWeight: '900',
  },
  inviteBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  lootingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 60,
  },
  lootingText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontWeight: '500',
  },
  recordPillBtn: {
    position: 'absolute',
    right: 10,
    bottom: 8,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
  },
  recordPillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
  },

  // Floating Battle Widget (In-Room when PK is live and minimized)
  floatingBattleWidget: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 99999,
    elevation: 20,
  },
  floatingWidgetCard: {
    width: 172,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.15)',
    elevation: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 8,
  },
  floatingWidgetGrad: {
    paddingTop: 16,
    paddingBottom: 6,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  floatingHexRibbon: {
    position: 'absolute',
    top: 0,
    flexDirection: 'row',
    height: 20,
    borderRadius: 10,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 100,
    zIndex: 10,
  },
  floatingRibbonHalfLeft: {
    flex: 1,
    height: '100%',
  },
  floatingRibbonHalfRight: {
    flex: 1,
    height: '100%',
  },
  floatingRibbonTextWrapper: {
    position: 'absolute',
    paddingHorizontal: 10,
  },
  floatingRibbonTitle: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.2,
  },
  floatingInnerDarkBox: {
    width: '100%',
    backgroundColor: '#090D1A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.06)',
    paddingVertical: 8,
    paddingHorizontal: 6,
    marginTop: 4,
    marginBottom: 4,
  },
  floatingAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginBottom: 6,
  },
  floatingAvatarLeft: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  floatingAvatarRight: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#00B0FF',
  },
  floatingVsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingVsLightning: {
    fontSize: 13,
    color: '#FDE047',
    marginBottom: -4,
  },
  floatingVsText: {
    color: '#FDE047',
    fontSize: 14,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  floatingBarOuter: {
    width: '100%',
    height: 7,
    borderRadius: 4,
    backgroundColor: '#1E293B',
    flexDirection: 'row',
    position: 'relative',
    marginVertical: 4,
  },
  floatingBarFillLeft: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
  },
  floatingBarFillRight: {
    height: '100%',
    backgroundColor: '#00B0FF',
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
  },
  floatingBarSparkle: {
    position: 'absolute',
    top: -6,
    marginLeft: -8,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  sparkleStarText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
    textShadowColor: '#FFFFFF',
    textShadowRadius: 6,
  },
  floatingScoresRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 2,
    marginTop: 2,
  },
  scoreWithBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  miniPkCoin: {
    width: 17,
    height: 17,
    borderRadius: 9,
    backgroundColor: '#0F172A',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniPkCoinText: {
    color: '#FDE047',
    fontSize: 7.5,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  floatingScoreText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    fontStyle: 'italic',
  },
  floatingCountdownText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
    marginTop: 4,
    letterSpacing: 0.5,
  },

  // Full Live Gift PK Modal (Matching media_1795897716696_2dc1f586.jpg)
  liveModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  liveModalBackdropDismiss: {
    ...StyleSheet.absoluteFillObject,
  },
  giftPkCardContainer: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#1E1B4B',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#6366F1',
    paddingTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 20,
    alignItems: 'center',
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.6,
    shadowRadius: 12,
    elevation: 16,
  },
  giftPkRibbonWrapper: {
    marginBottom: 6,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 6,
    elevation: 6,
  },
  giftPkRibbonSplit: {
    flexDirection: 'row',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  ribbonHalfLeft: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonHalfRight: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonTitleText: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: 0.5,
  },
  modalTopLeftBtn: {
    position: 'absolute',
    top: 16,
    left: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTopRightBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftPkSubtitleText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 12,
    fontWeight: '500',
    marginBottom: 16,
    textAlign: 'center',
  },

  // Dark Inner Arena Card
  arenaCard: {
    width: '100%',
    backgroundColor: '#0F1026',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  arenaTeamsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  arenaColLeft: {
    flex: 1,
    alignItems: 'center',
  },
  arenaColRight: {
    flex: 1,
    alignItems: 'center',
  },
  avatarBorderLeft: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 2.5,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
  avatarBorderRight: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 2.5,
    borderColor: '#38BDF8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
  arenaAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  arenaUserName: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    maxWidth: 90,
    textAlign: 'center',
  },
  supportButton: {
    width: 84,
    height: 28,
    borderRadius: 14,
    overflow: 'hidden',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 4,
  },
  supportGradient: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportButtonText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
  supportPlaceholder: {
    height: 28,
  },
  arenaVsCol: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  arenaVsText: {
    color: '#FDE047',
    fontSize: 24,
    fontWeight: '900',
    fontStyle: 'italic',
    textShadowColor: 'rgba(245, 158, 11, 0.7)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 6,
  },
  vsFlashIcon: {
    marginTop: -4,
  },

  // Scores Row & Split Progress Bar
  arenaScoreRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  pkBadgeWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  goldCoinBadge: {
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  goldCoinText: {
    color: '#78350F',
    fontSize: 10,
    fontWeight: '900',
  },
  scoreNumberText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '900',
  },
  barContainer: {
    width: '100%',
    height: 8,
    borderRadius: 4,
    backgroundColor: '#334155',
    flexDirection: 'row',
    overflow: 'hidden',
    position: 'relative',
  },
  barFillYellow: {
    height: '100%',
    backgroundColor: '#F59E0B',
  },
  barFillBlue: {
    height: '100%',
    backgroundColor: '#38BDF8',
  },
  sparklePoint: {
    position: 'absolute',
    top: -3,
    zIndex: 10,
  },

  // Bottom Timer Capsule (e.g. 32s)
  bottomTimerCapsule: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 22,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#60A5FA',
    marginBottom: 6,
  },
  bottomTimerDigits: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '900',
  },
  miniSettingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
    paddingVertical: 4,
  },
  miniSettingsText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  mainCard: {
    width: '100%',
    backgroundColor: 'rgba(20, 26, 60, 0.94)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    paddingTop: 18,
    paddingHorizontal: 14,
    paddingBottom: 10,
    position: 'relative',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  roomIdHeader: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  buttonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  actionBtnCapsule: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
  },
  actionBtnGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchBtnText: {
    color: '#78350F',
    fontSize: 15,
    fontWeight: '900',
  },
  inviteBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
  },
  lootingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingRight: 60,
  },
  lootingText: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    fontWeight: '500',
  },
  recordPillBtn: {
    position: 'absolute',
    right: 10,
    bottom: 8,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 12,
  },
  recordPillText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },

  // Matching Mode
  matchingCenterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  matchingLeftCol: {
    flex: 1,
  },
  matchingRoomTitle: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  spinnerCol: {
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  spinnerText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
  },
  matchingRightCol: {
    flex: 1,
    alignItems: 'flex-end',
  },
  matchingSubtitle: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '500',
  },
  cancelMatchBtn: {
    width: 100,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    alignSelf: 'center',
    marginTop: 6,
  },
  cancelMatchGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelMatchText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },

  // Live Battle Card
  liveBattleCard: {
    width: '100%',
    backgroundColor: 'rgba(20, 26, 60, 0.94)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    paddingTop: 16,
    paddingHorizontal: 12,
    paddingBottom: 10,
    position: 'relative',
    shadowColor: '#38BDF8',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 10,
    elevation: 12,
  },
  liveTimerRow: {
    alignItems: 'center',
    marginTop: -4,
  },
  liveTimerDigits: {
    color: '#F59E0B',
    fontSize: 14,
    fontWeight: '900',
  },
  prizePoolBadge: {
    alignSelf: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 12,
    marginVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  prizePoolText: {
    color: '#E0E7FF',
    fontSize: 11,
    fontWeight: '700',
  },
  battleTeamsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  teamColLeft: {
    flex: 1,
  },
  teamColRight: {
    flex: 1,
    alignItems: 'flex-end',
  },
  teamRoomId: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
    marginBottom: 2,
  },
  teamNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  teamAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 6,
  },
  teamRoomName: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 90,
  },
  progressBarContainer: {
    width: '100%',
    height: 18,
    borderRadius: 9,
    flexDirection: 'row',
    overflow: 'hidden',
    position: 'relative',
    marginVertical: 6,
  },
  yellowProgress: {
    backgroundColor: '#F59E0B',
    justifyContent: 'center',
    paddingLeft: 8,
  },
  blueProgress: {
    backgroundColor: '#0284C7',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 8,
  },
  scoreTextLeft: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '900',
  },
  scoreTextRight: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '900',
  },
  centerLightning: {
    position: 'absolute',
    top: 1,
    width: 16,
    height: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  supportersRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingRight: 60,
    marginTop: 2,
  },
  supportersColLeft: {},
  supportersColRight: {
    alignItems: 'flex-end',
  },
  supporterLabel: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '600',
    marginBottom: 2,
  },
  avatarSlotsRow: {
    flexDirection: 'row',
    gap: 4,
  },
  yellowSlot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
    opacity: 0.7,
  },
  blueSlot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#0284C7',
    opacity: 0.7,
  },

  // Settings Sheet
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetBackdrop: {
    flex: 1,
  },
  settingsSheetContainer: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    borderTopWidth: 1.5,
    borderColor: '#38BDF8',
  },
  settingItemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 24,
  },
  settingTextCol: {
    flex: 1,
    paddingRight: 14,
  },
  settingTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '700',
    marginBottom: 4,
  },
  settingDesc: {
    color: '#94A3B8',
    fontSize: 12,
    lineHeight: 16,
  },
  endPkCapsuleBtn: {
    width: 160,
    height: 44,
    borderRadius: 22,
    overflow: 'hidden',
    alignSelf: 'center',
  },
  endPkGrad: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  endPkBtnText: {
    color: '#FFF',
    fontSize: 15,
    fontWeight: '800',
  },

  // Invite Sheet
  inviteSheetContainer: {
    backgroundColor: '#0F172A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    padding: 20,
    maxHeight: SCREEN_HEIGHT * 0.7,
    borderTopWidth: 1.5,
    borderColor: '#38BDF8',
  },
  inviteHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  inviteHeaderTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  subSectionTitle: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  durationChip: {
    flex: 1,
    paddingVertical: 7,
    backgroundColor: '#1E293B',
    borderRadius: 8,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: '#0284C7',
  },
  durationChipText: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '700',
  },
  durationChipTextActive: {
    color: '#FFF',
  },
  inputGroup: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  inputField: {
    flex: 1,
    backgroundColor: '#1E293B',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    color: '#FFF',
    fontSize: 13,
  },
  sendInviteBtn: {
    backgroundColor: '#0284C7',
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
  },
  sendInviteBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '800',
  },
  noRoomsText: {
    color: '#64748B',
    fontSize: 11,
    marginVertical: 10,
  },
  oppItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    padding: 8,
    borderRadius: 10,
    marginBottom: 6,
  },
  oppAvatar: {
    width: 34,
    height: 34,
    borderRadius: 6,
    marginRight: 8,
  },
  oppItemName: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
  },
  oppItemId: {
    color: '#94A3B8',
    fontSize: 10,
  },
  oppChallengeBtn: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
  },
  oppChallengeBtnText: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
  },

  // Record Modal
  recordOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  recordModalCard: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: '#0F172A',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#38BDF8',
    padding: 18,
  },
  recordHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  recordTitle: {
    color: '#FFF',
    fontSize: 16,
    fontWeight: '800',
  },
  dateDropdown: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  dateDropdownText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
  },
  recordNotice: {
    color: '#64748B',
    fontSize: 10,
    marginBottom: 14,
  },
  recordMatchCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    marginBottom: 14,
  },
  recordMatchRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginBottom: 12,
  },
  recordTeamCol: {
    alignItems: 'center',
    flex: 1,
  },
  recordAvatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  defeatBanner: {
    backgroundColor: '#475569',
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
    marginTop: -8,
  },
  victoryBanner: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 8,
    paddingVertical: 1,
    borderRadius: 6,
    marginTop: -8,
  },
  bannerText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
  recordTeamName: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    maxWidth: 90,
  },
  recordTeamId: {
    color: '#94A3B8',
    fontSize: 9,
  },
  recordScoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  pkBadgeIcon: {
    color: '#F59E0B',
    fontSize: 10,
    fontWeight: '900',
    marginRight: 4,
  },
  recordScoreNum: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '900',
  },
  recordVsText: {
    color: '#EF4444',
    fontSize: 18,
    fontWeight: '900',
  },
  supporterItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    padding: 6,
    borderRadius: 8,
    marginBottom: 8,
  },
  crownRank: {
    fontSize: 14,
    marginRight: 6,
  },
  supporterAvatar: {
    width: 24,
    height: 24,
    borderRadius: 12,
    marginRight: 6,
  },
  supporterName: {
    color: '#FFF',
    fontSize: 11,
    flex: 1,
  },
  diamondScore: {
    color: '#C084FC',
    fontSize: 11,
    fontWeight: '800',
  },
  recordFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: '#334155',
  },
  footerLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '600',
  },
  closeRecordBtn: {
    backgroundColor: '#334155',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  closeRecordBtnText: {
    color: '#FFF',
    fontSize: 13,
    fontWeight: '700',
  },

  // Incoming Invite Notice
  inviteNoticeTitle: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 4,
    textAlign: 'center',
  },
  inviteNoticeSub: {
    color: '#CBD5E1',
    fontSize: 11,
    textAlign: 'center',
    marginBottom: 10,
  },
  inviteResponseRow: {
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
  },
  respBtn: {
    paddingHorizontal: 20,
    paddingVertical: 6,
    borderRadius: 10,
  },
  respBtnText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '800',
  },
});
