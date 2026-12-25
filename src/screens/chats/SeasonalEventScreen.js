import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  RefreshControl,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiPublic } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { formatCompactBalance } from '../../utils/numberUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { normalizeEventImageUrl } from '../../components/room/EventBannerSlider';
import {
  CheckInRewardsModal,
  EventFloatingActions,
  EventFooterDisclaimer,
  EventRulesModal,
  LiveTickerBar,
  LuxuryCountdownBar,
  TopEventBannerStrip,
  useEventCountdown,
} from '../../components/events/LuxuryEventChrome';

export const SEASONAL_THEMES = {
  winter: {
    key: 'winter',
    defaultTitle: '❄️ Winter Wonderland',
    subtitle: 'Frost Crown Leaderboard & Top 1–10 Exclusive Prizes',
    heroGradient: ['#031024', '#0C2D52', '#155E75', '#061A30'],
    bgColor: '#041226',
    cardBg: 'rgba(14, 42, 74, 0.78)',
    cardBorder: 'rgba(125, 211, 252, 0.35)',
    accent: '#38BDF8',
    accentSoft: 'rgba(56, 189, 248, 0.18)',
    tabActiveGradient: ['#0284C7', '#06B6D4'],
    ctaGradient: ['#0EA5E9', '#2563EB'],
    decorations: '❄️   💎   🏔️   ❄️   ✨',
    eventTabLabel: '❄️ Event',
    rewardTabLabel: '🎁 Top 1-10 Rewards',
    podium1Gradient: ['#0284C7', '#38BDF8', '#E0F2FE'],
    podium2Gradient: ['#1E3A8A', '#3B82F6'],
    podium3Gradient: ['#155E75', '#06B6D4'],
  },
  christmas: {
    key: 'christmas',
    defaultTitle: '🎄 Christmas Carnival',
    subtitle: 'Santa Sleigh Gala & Top 1–10 Grand Holiday Rewards',
    heroGradient: ['#2B0509', '#7F1D1D', '#14532D', '#1E080B'],
    bgColor: '#1A0609',
    cardBg: 'rgba(69, 10, 15, 0.76)',
    cardBorder: 'rgba(251, 191, 36, 0.42)',
    accent: '#FBBF24',
    accentSoft: 'rgba(251, 191, 36, 0.18)',
    tabActiveGradient: ['#DC2626', '#D97706'],
    ctaGradient: ['#DC2626', '#15803D'],
    decorations: '🎄   🎅   🎁   🔔   ⛄   ✨',
    eventTabLabel: '🎄 Event',
    rewardTabLabel: '🎁 Top 1-10 Rewards',
    podium1Gradient: ['#B91C1C', '#F59E0B', '#FEF08A'],
    podium2Gradient: ['#166534', '#22C55E'],
    podium3Gradient: ['#9A3412', '#EA580C'],
  },
};

export const FALLBACK_TOP_REWARDS = {
  winter: [
    { rank: 1, title: 'Frost Emperor', coins: 500000, rewardText: '500K Coins + Aurora Crown Frame (30d) + Ice Dragon Entry', badge: '👑' },
    { rank: 2, title: 'Glacier Sovereign', coins: 300000, rewardText: '300K Coins + Crystal Frost Frame (30d) + Snow Wolf Entry', badge: '🥈' },
    { rank: 3, title: 'Blizzard Noble', coins: 200000, rewardText: '200K Coins + Glacial Halo Frame (15d) + Polar Sled Entry', badge: '🥉' },
    { rank: 4, title: 'Snowflake Guardian', coins: 120000, rewardText: '120K Coins + Frostbite Frame (15d) + Winter Tag', badge: '❄️' },
    { rank: 5, title: 'Ice Crystal Knight', coins: 90000, rewardText: '90K Coins + Frostbite Frame (10d) + Winter Tag', badge: '💎' },
    { rank: 6, title: 'Arctic Voyager', coins: 65000, rewardText: '65K Coins + Snow Glow Frame (7d)', badge: '🧊' },
    { rank: 7, title: 'Winter Star', coins: 45000, rewardText: '45K Coins + Snow Glow Frame (7d)', badge: '⭐' },
    { rank: 8, title: 'Frost Runner', coins: 30000, rewardText: '30K Coins + Winter Snowflake Badge (7d)', badge: '🌟' },
    { rank: 9, title: 'Chill Challenger', coins: 20000, rewardText: '20K Coins + Winter Snowflake Badge (7d)', badge: '✨' },
    { rank: 10, title: 'Snow Rookie', coins: 10000, rewardText: '10K Coins + Winter Snowflake Badge (5d)', badge: '🎖️' },
  ],
  christmas: [
    { rank: 1, title: 'Santa Supreme', coins: 600000, rewardText: '600K Coins + Golden Santa Frame (30d) + Reindeer Sleigh Entry', badge: '🎅' },
    { rank: 2, title: 'Christmas Royal', coins: 350000, rewardText: '350K Coins + Holly Wreath Frame (30d) + Magic Sleigh Entry', badge: '🎄' },
    { rank: 3, title: 'Jingle Star', coins: 220000, rewardText: '220K Coins + Candy Cane Frame (15d) + Festive Bells Entry', badge: '🔔' },
    { rank: 4, title: 'Gift Champion', coins: 130000, rewardText: '130K Coins + Noel Glow Frame (15d) + Santa Tag', badge: '🎁' },
    { rank: 5, title: 'Snowman Hero', coins: 95000, rewardText: '95K Coins + Noel Glow Frame (10d) + Santa Tag', badge: '⛄' },
    { rank: 6, title: 'Mistletoe Ace', coins: 70000, rewardText: '70K Coins + Festive Ribbon Frame (7d)', badge: '🎀' },
    { rank: 7, title: 'Starlight Elf', coins: 50000, rewardText: '50K Coins + Festive Ribbon Frame (7d)', badge: '🌟' },
    { rank: 8, title: 'Cookie Keeper', coins: 35000, rewardText: '35K Coins + Christmas Bell Badge (7d)', badge: '🍪' },
    { rank: 9, title: 'Sparkle Cheer', coins: 22000, rewardText: '22K Coins + Christmas Bell Badge (7d)', badge: '✨' },
    { rank: 10, title: 'Festive Spirit', coins: 12000, rewardText: '12K Coins + Christmas Bell Badge (5d)', badge: '🧦' },
  ],
};

export function getSeasonalTheme(eventType) {
  return String(eventType || '').toLowerCase() === 'christmas'
    ? SEASONAL_THEMES.christmas
    : SEASONAL_THEMES.winter;
}

export default function SeasonalEventScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);

  const eventType = String(route?.params?.eventType || (route?.name === 'ChristmasEvent' ? 'christmas' : 'winter')).toLowerCase() === 'christmas'
    ? 'christmas'
    : 'winter';
  const theme = getSeasonalTheme(eventType);

  const { user } = useContext(AuthContext);
  const [activeSide, setActiveSide] = useState('event'); // 'event' | 'shop' | 'rewards'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [eventData, setEventData] = useState(null);
  const [leaderboard, setLeaderboard] = useState([]);
  const [topRewards, setTopRewards] = useState(FALLBACK_TOP_REWARDS[eventType]);
  const [rulesVisible, setRulesVisible] = useState(false);
  const [checkInVisible, setCheckInVisible] = useState(false);
  const [spentOffset, setSpentOffset] = useState(0);
  const countdown = useEventCountdown(eventType === 'christmas' ? 192 : 240);

  const availablePoints = useMemo(() => {
    const earned = Math.floor(Number(user?.spentDiamonds || 0) / 100);
    return Math.max(0, earned - spentOffset);
  }, [user?.spentDiamonds, spentOffset]);

  const seasonalShopItems = useMemo(
    () =>
      eventType === 'christmas'
        ? [
            { id: 'c1', icon: '🎅', title: 'Santa Frame', cost: 150, surplus: 20 },
            { id: 'c2', icon: '🛷', title: 'Sleigh Ride', cost: 500, surplus: 10 },
            { id: 'c3', icon: '🎄', title: 'Holly Crown', cost: 240, surplus: 15 },
            { id: 'c4', icon: '💎', title: '100 Diamonds', cost: 150, surplus: 50 },
            { id: 'c5', icon: '💎', title: '500 Diamonds', cost: 750, surplus: 25 },
            { id: 'c6', icon: '🔔', title: 'Jingle Bubble', cost: 40, surplus: 80 },
          ]
        : [
            { id: 'w1', icon: '❄️', title: 'Aurora Frame', cost: 150, surplus: 20 },
            { id: 'w2', icon: '🐉', title: 'Ice Dragon', cost: 500, surplus: 10 },
            { id: 'w3', icon: '💎', title: 'Frost Halo', cost: 240, surplus: 15 },
            { id: 'w4', icon: '💎', title: '100 Diamonds', cost: 150, surplus: 50 },
            { id: 'w5', icon: '💎', title: '500 Diamonds', cost: 750, surplus: 25 },
            { id: 'w6', icon: '🏔️', title: 'Glacier Bubble', cost: 40, surplus: 80 },
          ],
    [eventType],
  );

  const handleSelectTopStrip = (key) => {
    if (key === 'winter') {
      navigation.navigate('WinterEvent', { eventType: 'winter' });
      return;
    }
    if (key === 'christmas') {
      navigation.navigate('ChristmasEvent', { eventType: 'christmas' });
      return;
    }
    navigation.navigate('EventHub', { initialEvent: key });
  };

  const handleRedeemShop = (item) => {
    if (availablePoints < item.cost) {
      AlertService.show('Insufficient Points', `Need ${item.cost} points (100 Diamonds gifted = 1 Point).`, 'warning');
      return;
    }
    setSpentOffset((p) => p + item.cost);
    AlertService.show('Redeemed!', `Redeemed ${item.icon} ${item.title}!`, 'success');
  };

  const loadSeasonalEvent = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await apiPublic.get(`/public/events/seasonal/${eventType}`);
      const payload = res?.data?.data;
      if (payload?.hidden) {
        setHidden(true);
        setEventData(null);
        setLeaderboard([]);
        setTopRewards([]);
      } else if (payload) {
        setHidden(false);
        setEventData(payload.event || null);
        setLeaderboard(Array.isArray(payload.leaderboard) ? payload.leaderboard : []);
        setTopRewards(
          Array.isArray(payload.topRewards) && payload.topRewards.length > 0
            ? payload.topRewards
            : FALLBACK_TOP_REWARDS[eventType],
        );
      }
    } catch (err) {
      console.warn('[SeasonalEventScreen] load error:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [eventType]);

  useEffect(() => {
    loadSeasonalEvent(false);
  }, [loadSeasonalEvent]);

  const heroBannerUri = useMemo(
    () => normalizeEventImageUrl(eventData?.imageUrl || eventData?.image || ''),
    [eventData],
  );

  const top3 = leaderboard.slice(0, 3);
  const restRanks = leaderboard.slice(3, 10);

  const renderPodiumSlot = (entry, rankNum, isCenter = false) => {
    const medalColor = rankNum === 1 ? '#FDE047' : rankNum === 2 ? '#E2E8F0' : '#FDBA74';
    const crownLabel = rankNum === 1 ? '👑 #1' : rankNum === 2 ? '🥈 #2' : '🥉 #3';
    return (
      <TouchableOpacity
        key={rankNum}
        activeOpacity={0.85}
        disabled={!entry}
        onPress={() => {
          if (entry?._id || entry?.userId) {
            navigation.navigate('UserProfile', { userId: entry._id || entry.userId });
          }
        }}
        style={[
          styles.podiumSlot,
          isCenter && styles.podiumSlotCenter,
          { backgroundColor: theme.cardBg, borderColor: isCenter ? medalColor : theme.cardBorder },
        ]}
      >
        <Text style={[styles.podiumRank, { color: medalColor }]}>{crownLabel}</Text>
        <View style={[styles.podiumAvatarWrap, { borderColor: medalColor }, isCenter && styles.podiumAvatarWrapCenter]}>
          {entry ? (
            <Image
              source={getUserAvatar({ avatar: entry.avatar, image: entry.avatar })}
              style={styles.podiumAvatar}
            />
          ) : (
            <MaterialCommunityIcons name="account-question" size={24} color="rgba(255,255,255,0.45)" />
          )}
        </View>
        <Text style={styles.podiumName} numberOfLines={1}>
          {entry?.name || 'Open Spot'}
        </Text>
        <Text style={[styles.podiumScore, { color: theme.accent }]}>
          {entry ? `🪙 ${formatCompactBalance(entry.score || 0)}` : '—'}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bgColor }]}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => loadSeasonalEvent(true)}
            tintColor={theme.accent}
          />
        }
        contentContainerStyle={{ paddingBottom: bottomPadding + 32 }}
      >
        {/* Hero Header */}
        <LinearGradient
          colors={theme.heroGradient}
          style={[styles.hero, { paddingTop: topSafeInset + 10 }]}
        >
          <View style={styles.topBar}>
            <TouchableOpacity
              onPress={() => navigation.goBack()}
              style={styles.backBtn}
              activeOpacity={0.75}
            >
              <Icon name="arrow-back" size={22} color="#FFF" />
            </TouchableOpacity>
            <View style={styles.livePill}>
              <Text style={styles.livePillText}>
                {eventType === 'christmas' ? '🎄 CHRISTMAS CARNIVAL' : '❄️ WINTER WONDERLAND'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setCheckInVisible(true)}
              style={[styles.livePill, { borderColor: '#FDE047' }]}
              activeOpacity={0.85}
            >
              <Text style={styles.livePillText}>📅 Check-In</Text>
            </TouchableOpacity>
          </View>

          <TopEventBannerStrip activeKey={eventType} onSelect={handleSelectTopStrip} />

          <Text style={styles.decorText}>{theme.decorations}</Text>
          <Text style={styles.heroTitle}>{eventData?.title || theme.defaultTitle}</Text>
          <Text style={styles.heroSubtitle}>
            {eventData?.description || theme.subtitle}
          </Text>
          <LuxuryCountdownBar {...countdown} accent={theme.accent} />

          {heroBannerUri ? (
            <Image source={{ uri: heroBannerUri }} style={styles.heroBannerImg} resizeMode="cover" />
          ) : null}

          {/* Three-Tab Luxury Switcher: Ranking | Point Shop | Top 1-10 Rewards */}
          <View style={[styles.dualTabBar, { borderColor: theme.cardBorder }]}>
            <TouchableOpacity
              style={styles.dualTabBtn}
              activeOpacity={0.85}
              onPress={() => setActiveSide('event')}
            >
              {activeSide === 'event' ? (
                <LinearGradient colors={theme.tabActiveGradient} style={styles.dualTabActiveFill}>
                  <Text style={styles.dualTabTextActive}>{theme.eventTabLabel}</Text>
                </LinearGradient>
              ) : (
                <Text style={styles.dualTabText}>{theme.eventTabLabel}</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dualTabBtn}
              activeOpacity={0.85}
              onPress={() => setActiveSide('shop')}
            >
              {activeSide === 'shop' ? (
                <LinearGradient colors={theme.tabActiveGradient} style={styles.dualTabActiveFill}>
                  <Text style={styles.dualTabTextActive}>🛍️ Point Shop</Text>
                </LinearGradient>
              ) : (
                <Text style={styles.dualTabText}>🛍️ Point Shop</Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dualTabBtn}
              activeOpacity={0.85}
              onPress={() => setActiveSide('rewards')}
            >
              {activeSide === 'rewards' ? (
                <LinearGradient colors={theme.tabActiveGradient} style={styles.dualTabActiveFill}>
                  <Text style={styles.dualTabTextActive}>🎁 Rewards</Text>
                </LinearGradient>
              ) : (
                <Text style={styles.dualTabText}>🎁 Rewards</Text>
              )}
            </TouchableOpacity>
          </View>
        </LinearGradient>

        <EventFloatingActions
          onOpenRules={() => setRulesVisible(true)}
          onOpenCheckIn={() => setCheckInVisible(true)}
          shareTitle={theme.defaultTitle}
        />

        <LiveTickerBar
          messages={
            eventType === 'christmas'
              ? ['S***a won Golden Santa Frame 🎅', 'R***n redeemed Reindeer Sleigh 🛷']
              : ['K***n won Aurora Crown Frame ❄️', 'A***j redeemed Ice Dragon Entry 🐉']
          }
          borderColor={theme.cardBorder}
        />

        {loading ? (
          <ActivityIndicator size="large" color={theme.accent} style={{ marginTop: 48 }} />
        ) : hidden ? (
          <View style={[styles.emptyCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
            <MaterialCommunityIcons name="eye-off-outline" size={44} color={theme.accent} />
            <Text style={styles.emptyTitle}>Event Currently Hidden</Text>
            <Text style={styles.emptySub}>
              This seasonal event is currently paused by the management team. Check back soon!
            </Text>
          </View>
        ) : activeSide === 'event' ? (
          <View style={styles.bodyWrap}>
            {/* Mission / How to Participate Card */}
            <View style={[styles.missionCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
              <View style={styles.missionRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.missionTitle}>
                    {eventType === 'christmas' ? '🎅 How to Win Santa Prizes' : '❄️ How to Climb the Winter Rank'}
                  </Text>
                  <Text style={styles.missionDesc}>
                    Send gifts in any Voice Room to earn Event Points. Finish in Top 1 to Top 10 to unlock exclusive coins, frames &amp; entrance vehicles!
                  </Text>
                </View>
              </View>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => navigation.navigate('MainTabs')}
                style={{ marginTop: 10 }}
              >
                <LinearGradient colors={theme.ctaGradient} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.ctaBtn}>
                  <Text style={styles.ctaBtnText}>Join Voice Rooms &amp; Send Gifts →</Text>
                </LinearGradient>
              </TouchableOpacity>
            </View>

            {/* Top 1 - 3 Podium */}
            <Text style={styles.sectionTitle}>🏆 Top 1 – 10 Live Ranking</Text>
            <View style={styles.podiumRow}>
              {renderPodiumSlot(top3[1], 2, false)}
              {renderPodiumSlot(top3[0], 1, true)}
              {renderPodiumSlot(top3[2], 3, false)}
            </View>

            {/* Ranks 4 - 10 */}
            <View style={[styles.listCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}>
              {restRanks.length === 0 ? (
                <Text style={styles.noMoreText}>Send gifts in Voice Rooms to claim Ranks #4 – #10!</Text>
              ) : (
                restRanks.map((entry) => (
                  <TouchableOpacity
                    key={entry._id || entry.rank}
                    style={styles.rankRow}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('UserProfile', { userId: entry._id || entry.userId })}
                  >
                    <View style={[styles.rankNumPill, { backgroundColor: theme.accentSoft }]}>
                      <Text style={[styles.rankNumText, { color: theme.accent }]}>#{entry.rank}</Text>
                    </View>
                    <Image
                      source={getUserAvatar({ avatar: entry.avatar, image: entry.avatar })}
                      style={styles.rankAvatar}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rankName} numberOfLines={1}>{entry.name}</Text>
                      <Text style={styles.rankLevel}>Lv.{entry.wealthLevel || 1} · Qualified</Text>
                    </View>
                    <Text style={[styles.rankScore, { color: theme.accent }]}>
                      🪙 {formatCompactBalance(entry.score || 0)}
                    </Text>
                  </TouchableOpacity>
                ))
              )}
            </View>
          </View>
        ) : activeSide === 'shop' ? (
          <View style={styles.bodyWrap}>
            <View style={[styles.missionCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View>
                <Text style={styles.missionTitle}>⭐ Available Points: {availablePoints.toLocaleString()}</Text>
                <Text style={styles.missionDesc}>100 Diamonds gifted = 1 Event Point</Text>
              </View>
              <TouchableOpacity
                onPress={() => setCheckInVisible(true)}
                style={{ backgroundColor: theme.accentSoft, borderWidth: 1, borderColor: theme.accent, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}
              >
                <Text style={{ color: theme.accent, fontWeight: '900', fontSize: 11.5 }}>Check-In</Text>
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {seasonalShopItems.map((item) => (
                <View
                  key={item.id}
                  style={{
                    width: '31.5%',
                    backgroundColor: theme.cardBg,
                    borderColor: theme.cardBorder,
                    borderWidth: 1,
                    borderRadius: 14,
                    padding: 10,
                    alignItems: 'center',
                  }}
                >
                  <Text style={{ color: '#CBD5E1', fontSize: 9, alignSelf: 'flex-start' }}>Surplus:{item.surplus}</Text>
                  <Text style={{ fontSize: 26, marginVertical: 4 }}>{item.icon}</Text>
                  <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '800' }} numberOfLines={1}>{item.title}</Text>
                  <Text style={{ color: theme.accent, fontSize: 11.5, fontWeight: '900', marginVertical: 4 }}>{item.cost} ⭐</Text>
                  <TouchableOpacity onPress={() => handleRedeemShop(item)} activeOpacity={0.85} style={{ width: '100%' }}>
                    <LinearGradient colors={theme.tabActiveGradient} style={{ borderRadius: 999, paddingVertical: 5, alignItems: 'center' }}>
                      <Text style={{ color: '#FFF', fontSize: 11, fontWeight: '900' }}>Redeem</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        ) : (
          /* REWARDS SIDE: Top 1 to Top 10 Rewards */
          <View style={styles.bodyWrap}>
            <Text style={styles.sectionTitle}>
              {eventType === 'christmas' ? '🎁 Christmas Top 1 – Top 10 Rewards' : '🎁 Winter Top 1 – Top 10 Rewards'}
            </Text>
            {topRewards.slice(0, 10).map((rw, idx) => {
              const rank = Number(rw.rank || idx + 1);
              const isTop3 = rank <= 3;
              const topGrad =
                rank === 1
                  ? theme.podium1Gradient
                  : rank === 2
                    ? theme.podium2Gradient
                    : theme.podium3Gradient;

              if (isTop3) {
                return (
                  <LinearGradient
                    key={rank}
                    colors={topGrad}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.topRewardCard}
                  >
                    <View style={styles.rewardRankCircle}>
                      <Text style={styles.rewardBadgeEmoji}>{rw.badge || `#${rank}`}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.rewardTitleRow}>
                        <Text style={styles.topRewardRank}>TOP {rank}</Text>
                        <Text style={styles.topRewardTitle}> · {rw.title}</Text>
                      </View>
                      <Text style={styles.topRewardDesc}>{rw.rewardText}</Text>
                    </View>
                    <View style={styles.topRewardCoinPill}>
                      <Text style={styles.topRewardCoinText}>🪙 {formatCompactBalance(rw.coins || 0)}</Text>
                    </View>
                  </LinearGradient>
                );
              }

              return (
                <View
                  key={rank}
                  style={[styles.rewardCard, { backgroundColor: theme.cardBg, borderColor: theme.cardBorder }]}
                >
                  <View style={[styles.rewardRankSmall, { backgroundColor: theme.accentSoft }]}>
                    <Text style={styles.rewardBadgeSmall}>{rw.badge || '🎁'}</Text>
                    <Text style={[styles.rewardRankSmallText, { color: theme.accent }]}>#{rank}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rewardName}>{rw.title || `Top ${rank} Winner`}</Text>
                    <Text style={styles.rewardDesc}>{rw.rewardText}</Text>
                  </View>
                  <View style={[styles.coinChip, { borderColor: theme.cardBorder }]}>
                    <Text style={[styles.coinChipText, { color: theme.accent }]}>
                      🪙 {formatCompactBalance(rw.coins || 0)}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
        <EventFooterDisclaimer />
      </ScrollView>

      <EventRulesModal
        visible={rulesVisible}
        onClose={() => setRulesVisible(false)}
        title={`${theme.defaultTitle} Rules`}
        rules={[
          'Send gifts in any Voice Room to earn Event Ranking Points and Point Shop Glory Points.',
          'Top 1 to Top 10 gifters on the leaderboard win exclusive Coins, Frames, and Entrance Vehicles.',
          'Use Check-In Rewards daily and unlock Epic rewards by gifting 2,000 Diamonds.',
        ]}
      />
      <CheckInRewardsModal
        visible={checkInVisible}
        onClose={() => setCheckInVisible(false)}
        themeTitle={eventType === 'christmas' ? 'Christmas Check-In' : 'Winter Check-In'}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  hero: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    borderBottomLeftRadius: 26,
    borderBottomRightRadius: 26,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(0,0,0,0.32)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  livePill: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.28)',
  },
  livePillText: {
    color: '#FEF08A',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
  },
  decorText: {
    textAlign: 'center',
    fontSize: 18,
    marginBottom: 4,
  },
  heroTitle: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.84)',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
    paddingHorizontal: 8,
  },
  heroBannerImg: {
    width: '100%',
    height: 136,
    borderRadius: 16,
    marginTop: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },
  dualTabBar: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderRadius: 16,
    padding: 4,
    marginTop: 14,
    borderWidth: 1,
  },
  dualTabBtn: {
    flex: 1,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  dualTabActiveFill: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dualTabText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 13,
    fontWeight: '800',
  },
  dualTabTextActive: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  bodyWrap: {
    paddingHorizontal: 14,
    paddingTop: 16,
  },
  missionCard: {
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    marginBottom: 16,
  },
  missionRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  missionTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
  },
  missionDesc: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 12,
    marginTop: 4,
    lineHeight: 17,
  },
  ctaBtn: {
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  ctaBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    marginBottom: 12,
  },
  podiumRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  podiumSlot: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1.2,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  podiumSlotCenter: {
    paddingVertical: 16,
    marginBottom: 8,
  },
  podiumRank: {
    fontSize: 12,
    fontWeight: '900',
    marginBottom: 6,
  },
  podiumAvatarWrap: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
    marginBottom: 6,
  },
  podiumAvatarWrapCenter: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  podiumAvatar: {
    width: '100%',
    height: '100%',
  },
  podiumName: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
    maxWidth: '95%',
  },
  podiumScore: {
    fontSize: 11,
    fontWeight: '900',
    marginTop: 3,
  },
  listCard: {
    borderRadius: 16,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  noMoreText: {
    color: 'rgba(255,255,255,0.68)',
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 18,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  rankNumPill: {
    width: 32,
    height: 24,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rankNumText: {
    fontSize: 12,
    fontWeight: '900',
  },
  rankAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    marginRight: 10,
    backgroundColor: 'rgba(0,0,0,0.3)',
  },
  rankName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  rankLevel: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
  },
  rankScore: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  topRewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1.2,
    borderColor: 'rgba(255,255,255,0.38)',
  },
  rewardRankCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rewardBadgeEmoji: {
    fontSize: 22,
  },
  rewardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topRewardRank: {
    color: '#FEF08A',
    fontSize: 12,
    fontWeight: '900',
  },
  topRewardTitle: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '900',
  },
  topRewardDesc: {
    color: 'rgba(255,255,255,0.92)',
    fontSize: 11.5,
    marginTop: 3,
    lineHeight: 16,
  },
  topRewardCoinPill: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 5,
    marginLeft: 8,
  },
  topRewardCoinText: {
    color: '#FEF08A',
    fontSize: 11.5,
    fontWeight: '900',
  },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderWidth: 1,
    padding: 11,
    marginBottom: 8,
  },
  rewardRankSmall: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rewardBadgeSmall: {
    fontSize: 15,
  },
  rewardRankSmallText: {
    fontSize: 10.5,
    fontWeight: '900',
  },
  rewardName: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  rewardDesc: {
    color: 'rgba(255,255,255,0.74)',
    fontSize: 11.5,
    marginTop: 2,
  },
  coinChip: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginLeft: 8,
  },
  coinChipText: {
    fontSize: 11.5,
    fontWeight: '900',
  },
  emptyCard: {
    margin: 18,
    borderRadius: 18,
    borderWidth: 1,
    padding: 28,
    alignItems: 'center',
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
    marginTop: 10,
  },
  emptySub: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12.5,
    textAlign: 'center',
    marginTop: 6,
  },
});
