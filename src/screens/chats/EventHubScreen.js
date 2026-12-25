import React, { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Image,
  Modal,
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
import { AuthContext } from '../../context/AuthProvider';
import { apiPublic, apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { formatCompactBalance } from '../../utils/numberUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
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

const RECHARGE_GRID = [
  { id: 'r1', icon: '👑', name: 'Frame', price: '19999' },
  { id: 'r2', icon: '🏎️', name: 'Vehicle', price: '29999' },
  { id: 'r3', icon: '💠', name: 'VIP', price: '69999' },
  { id: 'r4', icon: '💎', name: 'Diamonds', price: '880' },
  { id: 'r5', icon: '💎', name: 'Diamonds', price: '100' },
  { id: 'r6', icon: '⭕', name: 'Frame', price: '19999' },
  { id: 'r7', icon: '🦁', name: 'Vehicle', price: '39999' },
  { id: 'r8', icon: '🛡️', name: 'Badge', price: '19999' },
];

const POINT_SHOP_ITEMS = [
  { id: 'p1', icon: '🎧', title: 'AirPods Pro', cost: 800000, surplus: 4 },
  { id: 'p2', icon: '👑', title: '2026 Frame', cost: 100, surplus: 20 },
  { id: 'p3', icon: '🌹', title: 'Royal Frame', cost: 240, surplus: 15 },
  { id: 'p4', icon: '💫', title: 'Aura Ring', cost: 240, surplus: 12 },
  { id: 'p5', icon: '🏰', title: 'Throne Card', cost: 200, surplus: 18 },
  { id: 'p6', icon: '🛋️', title: 'VIP Seat', cost: 500, surplus: 10 },
  { id: 'p7', icon: '🐆', title: 'Panther Ride', cost: 500, surplus: 8 },
  { id: 'p8', icon: '🏎️', title: 'Gold Supercar', cost: 1200, surplus: 5 },
  { id: 'p9', icon: '💎', title: '100 Diamonds', cost: 150, surplus: 50 },
  { id: 'p10', icon: '💎', title: '500 Diamonds', cost: 750, surplus: 30 },
  { id: 'p11', icon: '💎', title: '1000 Diamonds', cost: 1500, surplus: 20 },
  { id: 'p12', icon: '💎', title: '5000 Diamonds', cost: 6500, surplus: 10 },
  { id: 'p13', icon: '💬', title: 'Gold Bubble', cost: 30, surplus: 99 },
  { id: 'p14', icon: '🎫', title: 'EXP 1000', cost: 1000, surplus: 40 },
  { id: 'p15', icon: '🎫', title: 'EXP 5000', cost: 5000, surplus: 25 },
];

const ANNUAL_MEDALS = [
  { id: 'm1', lv: 'Lv.1', title: 'Bronze Gifter', progress: '0/3', icon: '🥉' },
  { id: 'm2', lv: 'Lv.2', title: 'Silver Gifter', progress: '0/3', icon: '🥈' },
  { id: 'm3', lv: 'Lv.3', title: 'Gold Gifter', progress: '0/3', icon: '🥇' },
  { id: 'm4', lv: 'Lv.4', title: 'Platinum Gifter', progress: '0/3', icon: '💎' },
  { id: 'm5', lv: 'Lv.5', title: 'Royal Gifter', progress: '0/3', icon: '👑' },
  { id: 'm6', lv: 'Lv.6', title: 'Imperial Legend', progress: '0/3', icon: '🏆' },
];

const WHEEL_SLICES = ['100💎', '500💎', 'VIP 1d', 'Frame', '2000💎', 'Ride 3d'];

const EVENT_RULES = {
  annual: [
    'Annual Reward runs from 12/4 to 12/31 across all Yaro Voice Rooms.',
    'Participate in Agency Battle, Gifter Glory, Weekly CP, and Lucky Gifts to win physical & in-app prizes.',
    'Tap any event card below to enter its live leaderboard and rewards.',
  ],
  agency_battle: [
    'Agencies compete in Star Agency and Rising Agency brackets across 4 knockout stages.',
    'Stage 1: N=100 (12/21-12/24) -> 100->64 (12/25-12/27) -> 64->32 (12/28-12/29) -> Grand Finals (12/30-12/31).',
    'Join an agency from Me -> Join Agency to contribute diamonds to your agency.',
  ],
  gifter_glory: [
    'Every 100 Diamonds gifted in Voice Rooms earns 1 Glory Point.',
    'Redeem Glory Points in the Point Shop for exclusive 2026 Frames, Supercars, Diamonds & EXP cards.',
    'Unlock Annual Medals as your cumulative gifting rises.',
  ],
  weekly_cp: [
    'Send CP gifts to your partner to climb the Weekly CP Ferris Wheel.',
    'Top 3 CP pairs each week win exclusive Couple Frames, Rings, and Room Banners.',
    'Tap Invite at the bottom to bond with a partner in CP Space.',
  ],
  recharge: [
    'Complete daily diamond recharge milestones (20K / 50K Diamonds) to earn Lucky Draw cards.',
    'Draw cards from the 8-slot Daily Recharge board for Frames, Vehicles, VIP, and Diamonds.',
  ],
  lucky_draw: [
    'Exchange Beans or use Lucky Draw tickets to spin the Beans to Diamonds Lucky Wheel.',
    'All rewards are credited directly to your Yaro wallet and backpack.',
  ],
};

export default function EventHubScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 20);
  const { user } = useContext(AuthContext);

  const initialKey = String(route?.params?.initialEvent || 'annual');
  const [activeEvent, setActiveEvent] = useState(initialKey);
  const [rulesVisible, setRulesVisible] = useState(false);
  const [checkInVisible, setCheckInVisible] = useState(false);
  const [recordVisible, setRecordVisible] = useState(false);

  // Sub-tabs
  const [agencyTier, setAgencyTier] = useState('star'); // 'star' | 'rising'
  const [agencyStage, setAgencyStage] = useState(0);
  const [agencySubTab, setAgencySubTab] = useState('rank'); // 'rank' | 'rewards'
  const [gloryTab, setGloryTab] = useState('shop'); // 'shop' | 'badge' | 'ranking'
  const [cpTab, setCpTab] = useState('ranking'); // 'ranking' | 'reward' | 'my'
  const [cpWeek, setCpWeek] = useState('this'); // 'this' | 'last'

  // Interactive states
  const [loading, setLoading] = useState(false);
  const [gifterRank, setGifterRank] = useState([]);
  const [agencyRank, setAgencyRank] = useState([]);
  const [spentPointsOffset, setSpentPointsOffset] = useState(0);
  const [redeemRecords, setRedeemRecords] = useState([]);
  const [drawCount, setDrawCount] = useState(1);
  const [spinning, setSpinning] = useState(false);
  const wheelSpin = useRef(new Animated.Value(0)).current;
  const wheelDegRef = useRef(0);

  const countdown = useEventCountdown(activeEvent === 'weekly_cp' ? 156 : 246);

  useEffect(() => {
    if (route?.params?.initialEvent) {
      setActiveEvent(String(route.params.initialEvent));
    }
  }, [route?.params?.initialEvent]);

  const handleSelectTopStrip = (key) => {
    if (key === 'winter') {
      navigation.navigate('WinterEvent', { eventType: 'winter' });
      return;
    }
    if (key === 'christmas') {
      navigation.navigate('ChristmasEvent', { eventType: 'christmas' });
      return;
    }
    setActiveEvent(key);
  };

  const loadRankings = useCallback(async () => {
    setLoading(true);
    try {
      const [coinsRes, famRes] = await Promise.allSettled([
        apiPublic.get('/live/ranking', { params: { type: 'coins', range: 'weekly' } }),
        apiUtil.get('/family'),
      ]);
      if (coinsRes.status === 'fulfilled' && Array.isArray(coinsRes.value?.data?.data)) {
        setGifterRank(coinsRes.value.data.data);
      }
      if (famRes.status === 'fulfilled') {
        const list = famRes.value?.data?.data?.families || [];
        setAgencyRank(
          list.map((f, idx) => ({
            rank: idx + 1,
            name: f.name || `Agency ${idx + 1}`,
            avatar: f.avatar || '',
            score: Number(f.diamondsEarned || f.exp || 0),
          })),
        );
      }
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRankings();
  }, [loadRankings]);

  const availablePoints = useMemo(() => {
    const earned = Math.floor(Number(user?.spentDiamonds || 0) / 100);
    return Math.max(0, earned - spentPointsOffset);
  }, [user?.spentDiamonds, spentPointsOffset]);

  const handleRedeemPointItem = (item) => {
    if (availablePoints < item.cost) {
      AlertService.show('Insufficient Points', `You need ${item.cost.toLocaleString()} points (100 Diamonds gifted = 1 Point).`, 'warning');
      return;
    }
    setSpentPointsOffset((p) => p + item.cost);
    setRedeemRecords((prev) => [
      { id: `${item.id}_${Date.now()}`, title: item.title, cost: item.cost, time: 'Just now' },
      ...prev,
    ]);
    AlertService.show('Redeemed!', `You redeemed ${item.title} for ${item.cost.toLocaleString()} points.`, 'success');
  };

  const handleDrawCard = () => {
    if (drawCount <= 0) {
      AlertService.show('No Draws Left', 'Recharge Diamonds to earn Daily Recharge draw cards!', 'info');
      navigation.navigate('Wallet');
      return;
    }
    const prize = RECHARGE_GRID[Math.floor(Math.random() * RECHARGE_GRID.length)];
    setDrawCount((c) => Math.max(0, c - 1));
    AlertService.show('Lucky Draw Win!', `Congratulations! You drew ${prize.icon} ${prize.name} (${prize.price})!`, 'success');
  };

  const handleSpinWheel = () => {
    if (spinning) return;
    setSpinning(true);
    const sliceIdx = Math.floor(Math.random() * WHEEL_SLICES.length);
    const nextDeg = wheelDegRef.current + 1440 + sliceIdx * 60;
    wheelDegRef.current = nextDeg;
    Animated.timing(wheelSpin, {
      toValue: nextDeg,
      duration: 2800,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setSpinning(false);
      AlertService.show('Lucky Wheel!', `You landed on ${WHEEL_SLICES[sliceIdx]}!`, 'success');
    });
  };

  const bgColors = useMemo(() => {
    switch (activeEvent) {
      case 'agency_battle':
        return ['#061433', '#0F2B6B', '#040B1F'];
      case 'gifter_glory':
        return ['#140C04', '#2C1808', '#09090B'];
      case 'weekly_cp':
        return ['#2E084D', '#581C87', '#1E0833'];
      case 'recharge':
        return ['#450A0A', '#7F1D1D', '#2A0606'];
      case 'lucky_draw':
        return ['#1F073B', '#4C1D95', '#130426'];
      default:
        return ['#3D0712', '#7F1D1D', '#1A0409'];
    }
  }, [activeEvent]);

  const wheelRotate = wheelSpin.interpolate({
    inputRange: [0, 360],
    outputRange: ['0deg', '360deg'],
  });

  return (
    <LinearGradient colors={bgColors} style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      {/* Top Header + Horizontal Event Switcher */}
      <View style={[styles.topChrome, { paddingTop: topSafeInset + 6 }]}>
        <View style={styles.navRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.8}>
            <Icon name="chevron-back" size={22} color="#FFF" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>
            {activeEvent === 'annual'
              ? 'Annual Reward'
              : activeEvent === 'agency_battle'
                ? 'Annual Agency Battle'
                : activeEvent === 'gifter_glory'
                  ? '2026 Gifter Glory'
                  : activeEvent === 'weekly_cp'
                    ? 'Weekly CP'
                    : activeEvent === 'recharge'
                      ? 'Recharge Event'
                      : 'Lucky Draw'}
          </Text>
          <TouchableOpacity onPress={() => setCheckInVisible(true)} style={styles.checkInTopPill} activeOpacity={0.85}>
            <Text style={styles.checkInTopText}>📅 Check-In</Text>
          </TouchableOpacity>
        </View>
        <TopEventBannerStrip activeKey={activeEvent} onSelect={handleSelectTopStrip} />
      </View>

      <EventFloatingActions
        onOpenRules={() => setRulesVisible(true)}
        onOpenCheckIn={() => setCheckInVisible(true)}
        shareTitle={`Yaro ${activeEvent.replace('_', ' ')}`}
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: bottomPadding + 78 }}
      >
        {/* 1. ANNUAL REWARD HUB */}
        {activeEvent === 'annual' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#7F1D1D', '#B91C1C', '#450A0A']} style={styles.annualHeroCard}>
              <Text style={styles.annualMascot}>🤖👑✨</Text>
              <Text style={styles.annualTitle}>Annual Reward</Text>
              <Text style={styles.annualDates}>12/4 - 12/31</Text>
              <View style={styles.prizeShelf}>
                <Text style={styles.prizeItem}>📱 iPhone</Text>
                <Text style={styles.prizeItem}>💻 iPad</Text>
                <Text style={styles.prizeItem}>⌚ Watch</Text>
                <Text style={styles.prizeItem}>🎧 Max</Text>
              </View>
            </LinearGradient>

            <View style={styles.annualCardsGrid}>
              {[
                { key: 'agency_battle', icon: '🦁⚔️', title: 'Annual Agency Battle', date: '12/21-12/31', badge: 'LIVE' },
                { key: 'gifter_glory', icon: '👑🏆', title: 'Gifter Glory 2026', date: '12/4-12/31', badge: 'HOT' },
                { key: 'weekly_cp', icon: '💎💝', title: 'Perfect Pair', date: 'Weekly', badge: 'CP' },
                { key: 'recharge', icon: '💰🎁', title: 'Recharge Event', date: 'Daily', badge: 'NEW' },
                { key: 'lucky_draw', icon: '🎡✨', title: 'Lucky Gifts', date: 'Daily', badge: 'SPIN' },
                { key: 'winter', icon: '❄️👑', title: 'Winter Wonderland', date: 'Seasonal', badge: 'TOP 10' },
              ].map((card) => (
                <TouchableOpacity
                  key={card.key}
                  activeOpacity={0.85}
                  onPress={() => handleSelectTopStrip(card.key)}
                  style={styles.annualEventCard}
                >
                  <LinearGradient colors={['rgba(127,29,29,0.9)', 'rgba(69,10,10,0.95)']} style={styles.annualCardInner}>
                    <View style={styles.annualBadge}>
                      <Text style={styles.annualBadgeText}>{card.badge}</Text>
                    </View>
                    <Text style={styles.annualCardIcon}>{card.icon}</Text>
                    <Text style={styles.annualCardTitle}>{card.title}</Text>
                    <Text style={styles.annualCardDate}>{card.date}</Text>
                  </LinearGradient>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        ) : null}

        {/* 2. ANNUAL AGENCY BATTLE */}
        {activeEvent === 'agency_battle' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#1E3A8A', '#1D4ED8', '#7C2D12']} style={styles.battleHero}>
              <Text style={styles.battleClash}>🐉⚔️🦁</Text>
              <Text style={styles.battleTitle}>ANNUAL AGENCY BATTLE</Text>
              <Text style={styles.battleDates}>21 Dec 09:00 AM - 31 Dec 11:59 PM</Text>
            </LinearGradient>

            <View style={styles.dualToggleRow}>
              {[
                { k: 'star', label: 'Star Agency' },
                { k: 'rising', label: 'Rising Agency' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.k}
                  onPress={() => setAgencyTier(t.k)}
                  style={[styles.goldOutlineBtn, agencyTier === t.k && styles.goldFillBtn]}
                >
                  <Text style={[styles.goldOutlineText, agencyTier === t.k && styles.goldFillText]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.bracketRow}>
              {[
                { label: 'N=100', date: '12/21-12/24' },
                { label: '100→64', date: '12/25-12/27' },
                { label: '64→32', date: '12/28-12/29' },
                { label: 'Grand Finals', date: '12/30-12/31' },
              ].map((st, idx) => (
                <TouchableOpacity
                  key={st.label}
                  onPress={() => setAgencyStage(idx)}
                  style={[styles.bracketNode, agencyStage === idx && styles.bracketNodeActive]}
                >
                  <Text style={styles.bracketLabel}>{st.label}</Text>
                  <Text style={styles.bracketDate}>{st.date}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.dualToggleRow}>
              {[
                { k: 'rank', label: 'Rank' },
                { k: 'rewards', label: 'Rewards' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.k}
                  onPress={() => setAgencySubTab(t.k)}
                  style={[styles.subPillBtn, agencySubTab === t.k && styles.subPillBtnActive]}
                >
                  <Text style={[styles.subPillText, agencySubTab === t.k && styles.subPillTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {agencySubTab === 'rank' ? (
              <View>
                {/* TOP 1 Crown */}
                <LinearGradient colors={['#92400E', '#F59E0B', '#78350F']} style={styles.top1CrownCard}>
                  <Text style={styles.crownTag}>👑 TOP 1</Text>
                  <Image
                    source={getUserAvatar({ avatar: agencyRank[0]?.avatar, image: agencyRank[0]?.avatar })}
                    style={styles.top1Avatar}
                  />
                  <Text style={styles.top1Name}>{agencyRank[0]?.name || 'West Bengal Tigers'}</Text>
                  <Text style={styles.top1Score}>💎 {formatCompactBalance(agencyRank[0]?.score || 120060000)}</Text>
                </LinearGradient>

                <View style={styles.top23Row}>
                  {[1, 2].map((idx) => {
                    const row = agencyRank[idx];
                    return (
                      <View key={idx} style={styles.top23Card}>
                        <Text style={styles.top23Badge}>{idx === 1 ? '🥈 TOP 2' : '🥉 TOP 3'}</Text>
                        <Image source={getUserAvatar({ avatar: row?.avatar, image: row?.avatar })} style={styles.top23Avatar} />
                        <Text style={styles.top23Name} numberOfLines={1}>{row?.name || (idx === 1 ? 'NB Official' : 'Mr Rajan')}</Text>
                        <Text style={styles.top23Score}>💎 {formatCompactBalance(row?.score || (idx === 1 ? 50970000 : 23050000))}</Text>
                      </View>
                    );
                  })}
                </View>

                {(agencyRank.length > 3 ? agencyRank.slice(3, 15) : [
                  { rank: 4, name: 'Sanam Agency', score: 11490000 },
                  { rank: 5, name: 'Shreya Official', score: 8940000 },
                  { rank: 6, name: 'Devfa Agency', score: 8680000 },
                  { rank: 7, name: 'Aijaz Official', score: 5610000 },
                  { rank: 8, name: 'Mr Magic', score: 5130000 },
                ]).map((row) => (
                  <View key={row.rank} style={styles.battleRow}>
                    <Text style={styles.battleRowRank}>TOP {String(row.rank).padStart(2, '0')}</Text>
                    <Image source={getUserAvatar({ avatar: row.avatar, image: row.avatar })} style={styles.battleRowAvatar} />
                    <Text style={styles.battleRowName} numberOfLines={1}>{row.name}</Text>
                    <View style={styles.qualifiedBadge}>
                      <Text style={styles.qualifiedText}>Qualified</Text>
                    </View>
                    <Text style={styles.battleRowScore}>💎 {formatCompactBalance(row.score || 0)}</Text>
                  </View>
                ))}
              </View>
            ) : (
              <View style={styles.rewardBox}>
                {[
                  { rank: 'TOP 1 Agency', reward: '1,000,000 Diamonds + Official Trophy + Home Banner' },
                  { rank: 'TOP 2 Agency', reward: '600,000 Diamonds + Royal Agency Frame (30d)' },
                  { rank: 'TOP 3 Agency', reward: '350,000 Diamonds + Elite Agency Frame (30d)' },
                  { rank: 'TOP 4 - 10', reward: '100,000 Diamonds + Qualified Agency Badge' },
                ].map((rw) => (
                  <View key={rw.rank} style={styles.rewardLine}>
                    <Text style={styles.rewardLineTitle}>{rw.rank}</Text>
                    <Text style={styles.rewardLineDesc}>{rw.reward}</Text>
                  </View>
                ))}
              </View>
            )}
          </View>
        ) : null}

        {/* 3. 2026 GIFTER GLORY */}
        {activeEvent === 'gifter_glory' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#27272A', '#78350F', '#18181B']} style={styles.gloryHero}>
              <Text style={styles.gloryTrophy}>🏆🤖✨</Text>
              <Text style={styles.gloryTitle}>2026 Gifter Glory</Text>
              <Text style={styles.gloryDates}>04 Dec 09:00 AM - 31 Dec 11:59 PM</Text>
            </LinearGradient>

            <View style={styles.gloryTabsRow}>
              {[
                { k: 'shop', label: 'Point Shop' },
                { k: 'badge', label: 'Annual Badge' },
                { k: 'ranking', label: 'Ranking' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.k}
                  onPress={() => setGloryTab(t.k)}
                  style={[styles.gloryTabBtn, gloryTab === t.k && styles.gloryTabBtnActive]}
                >
                  <Text style={[styles.gloryTabText, gloryTab === t.k && styles.gloryTabTextActive]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {gloryTab === 'shop' ? (
              <View>
                <LiveTickerBar
                  messages={[
                    'K***n redeemed Bubble 1 Days 🎁',
                    'A***j redeemed Theme 3 Days ✨',
                    'R***a redeemed Gold Supercar 🏎️',
                  ]}
                />
                <View style={styles.pointsCard}>
                  <View>
                    <Text style={styles.pointsLabel}>Available points</Text>
                    <Text style={styles.pointsValue}>⭐ {availablePoints.toLocaleString()}</Text>
                    <Text style={styles.pointsHint}>100 Diamonds = 1 Point</Text>
                  </View>
                  <TouchableOpacity onPress={() => setRecordVisible(true)} style={styles.recordBtn}>
                    <Text style={styles.recordBtnText}>Record »</Text>
                  </TouchableOpacity>
                </View>

                <View style={styles.shopGrid}>
                  {POINT_SHOP_ITEMS.map((item) => (
                    <View key={item.id} style={styles.shopCell}>
                      <View style={styles.surplusPill}>
                        <Text style={styles.surplusText}>Surplus:{item.surplus}</Text>
                      </View>
                      <Text style={styles.shopIcon}>{item.icon}</Text>
                      <Text style={styles.shopTitle} numberOfLines={1}>{item.title}</Text>
                      <Text style={styles.shopCost}>{item.cost.toLocaleString()} ⭐</Text>
                      <TouchableOpacity onPress={() => handleRedeemPointItem(item)} activeOpacity={0.85} style={{ width: '100%' }}>
                        <LinearGradient colors={['#FDE047', '#D97706']} style={styles.redeemBtn}>
                          <Text style={styles.redeemBtnText}>Redeem</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    </View>
                  ))}
                </View>
              </View>
            ) : gloryTab === 'badge' ? (
              <View>
                <Text style={styles.medalHeading}>Annual Medal 0/8</Text>
                <View style={styles.shopGrid}>
                  {ANNUAL_MEDALS.map((m) => (
                    <View key={m.id} style={styles.medalCard}>
                      <Text style={styles.medalIcon}>{m.icon}</Text>
                      <Text style={styles.medalTitle}>{m.title}</Text>
                      <Text style={styles.medalLv}>{m.lv}  {m.progress}</Text>
                    </View>
                  ))}
                </View>
              </View>
            ) : (
              <View style={styles.rewardBox}>
                {loading ? (
                  <ActivityIndicator color="#FDE047" />
                ) : gifterRank.length === 0 ? (
                  <Text style={styles.emptySmall}>Gift in any Voice Room to enter Gifter Glory Top 10!</Text>
                ) : (
                  gifterRank.slice(0, 10).map((entry, idx) => (
                    <View key={entry._id || idx} style={styles.battleRow}>
                      <Text style={styles.battleRowRank}>#{idx + 1}</Text>
                      <Image source={getUserAvatar({ avatar: entry.avatar, image: entry.avatar })} style={styles.battleRowAvatar} />
                      <Text style={styles.battleRowName} numberOfLines={1}>{entry.name || 'Player'}</Text>
                      <Text style={styles.battleRowScore}>💎 {formatCompactBalance(entry.score || 0)}</Text>
                    </View>
                  ))
                )}
              </View>
            )}
          </View>
        ) : null}

        {/* 4. WEEKLY CP */}
        {activeEvent === 'weekly_cp' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#581C87', '#9D174D', '#3B0764']} style={styles.cpWheelCard}>
              <Text style={styles.cpWheelSub}>🎡 Love Ferris Wheel</Text>
              <View style={styles.cpWheelRing}>
                <Text style={styles.cpWheelCenter}>Weekly{'\n'}CP</Text>
                <View style={[styles.cpPod, { top: -10, alignSelf: 'center' }]}><Text style={styles.cpPodText}>💝 1</Text></View>
                <View style={[styles.cpPod, { left: -12, top: 55 }]}><Text style={styles.cpPodText}>💗 2</Text></View>
                <View style={[styles.cpPod, { right: -12, top: 55 }]}><Text style={styles.cpPodText}>💖 3</Text></View>
                <View style={[styles.cpPod, { bottom: -10, alignSelf: 'center' }]}><Text style={styles.cpPodText}>💘 4</Text></View>
              </View>
              <LuxuryCountdownBar {...countdown} accent="#F9A8D4" />
            </LinearGradient>

            <View style={styles.gloryTabsRow}>
              {[
                { k: 'ranking', label: 'Ranking' },
                { k: 'reward', label: 'Reward' },
                { k: 'my', label: 'My CP' },
              ].map((t) => (
                <TouchableOpacity
                  key={t.k}
                  onPress={() => setCpTab(t.k)}
                  style={[styles.cpTabBtn, cpTab === t.k && styles.cpTabBtnActive]}
                >
                  <Text style={[styles.gloryTabText, cpTab === t.k && { color: '#FFF' }]}>{t.label}</Text>
                </TouchableOpacity>
              ))}
            </View>

            {cpTab === 'ranking' ? (
              <View>
                <View style={styles.weekToggleRow}>
                  {['this', 'last'].map((wk) => (
                    <TouchableOpacity
                      key={wk}
                      onPress={() => setCpWeek(wk)}
                      style={[styles.weekPill, cpWeek === wk && styles.weekPillActive]}
                    >
                      <Text style={styles.weekPillText}>{wk === 'this' ? 'This Week' : 'Last Week'}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                {[
                  { rank: 'Top 1', left: 'A***n', right: 'P***a', score: '28.42M' },
                  { rank: 'Top 2', left: 'R***k', right: 'P***t', score: '6.04M' },
                  { rank: 'Top 3', left: 'M***d', right: 'P***u', score: '5.84M' },
                ].map((pair) => (
                  <LinearGradient key={pair.rank} colors={['rgba(219,39,119,0.35)', 'rgba(88,28,135,0.6)']} style={styles.cpPairCard}>
                    <Text style={styles.cpPairBadge}>{pair.rank}</Text>
                    <View style={styles.cpPairRow}>
                      <Text style={styles.cpPairName}>{pair.left}</Text>
                      <Text style={styles.cpPairHeart}>💝 {pair.score}</Text>
                      <Text style={styles.cpPairName}>{pair.right}</Text>
                    </View>
                  </LinearGradient>
                ))}
              </View>
            ) : cpTab === 'reward' ? (
              <View style={styles.rewardBox}>
                <View style={styles.rewardLine}>
                  <Text style={styles.rewardLineTitle}>Top 1 CP Pair</Text>
                  <Text style={styles.rewardLineDesc}>Eternal Love Frame (30d) + Golden Ferris Entry + 300K Coins</Text>
                </View>
                <View style={styles.rewardLine}>
                  <Text style={styles.rewardLineTitle}>Top 2 - 3 CP Pairs</Text>
                  <Text style={styles.rewardLineDesc}>Heart Halo Frame (15d) + Couple Ride (15d) + 120K Coins</Text>
                </View>
              </View>
            ) : (
              <View style={styles.rewardBox}>
                <Text style={styles.emptySmall}>Visit CP Space to invite a partner and climb the Weekly CP ranking!</Text>
              </View>
            )}
          </View>
        ) : null}

        {/* 5. RECHARGE EVENT */}
        {activeEvent === 'recharge' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#991B1B', '#DC2626', '#7F1D1D']} style={styles.rechargeHero}>
              <Text style={styles.rechargeChest}>🦅💎🧰</Text>
              <Text style={styles.rechargeTitle}>Recharge Event</Text>
              <LuxuryCountdownBar {...countdown} />
            </LinearGradient>

            <View style={styles.dailyRechargeBox}>
              <Text style={styles.dailyRechargeHeading}>Daily Recharge</Text>
              <Text style={styles.dailyRechargeSub}>Complete the daily recharge task to join the lucky draw.</Text>
              <LiveTickerBar messages={['R***N has won Diamonds 100 💎', 'A***H has won Frame 19999 👑']} />

              <View style={styles.rechargeGrid}>
                {RECHARGE_GRID.map((slot) => (
                  <View key={slot.id} style={styles.rechargeCell}>
                    <Text style={styles.rechargeIcon}>{slot.icon}</Text>
                    <Text style={styles.rechargeName}>{slot.name}</Text>
                    <Text style={styles.rechargePrice}>{slot.price} 💎</Text>
                  </View>
                ))}
              </View>

              <TouchableOpacity onPress={handleDrawCard} activeOpacity={0.85} style={{ marginTop: 10 }}>
                <LinearGradient colors={['#FEF08A', '#F59E0B', '#D97706']} style={styles.rechargeCta}>
                  <Text style={styles.rechargeCtaText}>Recharge and draw Cards</Text>
                </LinearGradient>
              </TouchableOpacity>
              <Text style={styles.remainingDrawText}>Remaining card draw: {drawCount} 🎫</Text>

              <View style={styles.milestoneRow}>
                <View style={styles.milestoneItem}><Text style={styles.milestoneTxt}>1 day · 3 per</Text></View>
                <View style={styles.milestoneItem}><Text style={styles.milestoneTxt}>7 day · 7 per</Text></View>
              </View>

              {[
                { title: 'Recharge 20K diamonds', progress: '0/20000' },
                { title: 'Recharge 50K diamonds', progress: '0/50000' },
              ].map((task) => (
                <View key={task.title} style={styles.taskRow}>
                  <Text style={styles.taskIcon}>🎫</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.taskTitle}>{task.title}</Text>
                    <Text style={styles.taskProg}>{task.progress}</Text>
                  </View>
                  <TouchableOpacity onPress={() => navigation.navigate('Wallet')} style={styles.undonePill}>
                    <Text style={styles.undoneText}>UnDone</Text>
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {/* 6. BEANS TO DIAMONDS LUCKY DRAW */}
        {activeEvent === 'lucky_draw' ? (
          <View style={styles.sectionPad}>
            <LinearGradient colors={['#4C1D95', '#6D28D9', '#3B0764']} style={styles.wheelStage}>
              <Animated.View style={[styles.wheelCircle, { transform: [{ rotate: wheelRotate }] }]}>
                <Text style={styles.wheelEmoji}>🎡</Text>
                <Text style={styles.wheelSliceText}>100💎 · 500💎 · VIP · Frame</Text>
              </Animated.View>
              <Text style={styles.wheelTitle}>Beans to Diamonds{'\n'}Lucky Draw</Text>
              <LuxuryCountdownBar {...countdown} accent="#E9D5FF" />
              <TouchableOpacity onPress={handleSpinWheel} activeOpacity={0.85} style={{ width: '100%', marginTop: 8 }}>
                <LinearGradient colors={['#A855F7', '#EC4899', '#F59E0B']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.exchangeBtn}>
                  <Text style={styles.exchangeBtnText}>{spinning ? 'Spinning...' : 'Exchange Benefits'}</Text>
                </LinearGradient>
              </TouchableOpacity>
            </LinearGradient>
          </View>
        ) : null}

        <EventFooterDisclaimer />
      </ScrollView>

      {/* Bottom Sticky Action Bar */}
      {(activeEvent === 'agency_battle' || activeEvent === 'weekly_cp') ? (
        <View style={[styles.stickyBottomBar, { paddingBottom: Math.max(12, insets.bottom) }]}>
          <Text style={styles.stickyHint}>
            {activeEvent === 'agency_battle' ? 'Join an agency to participate' : 'No CP, Go and Invite!'}
          </Text>
          <TouchableOpacity
            onPress={() => navigation.navigate(activeEvent === 'agency_battle' ? 'AgencyCenter' : 'CpSpace')}
            activeOpacity={0.85}
          >
            <LinearGradient colors={['#FDE047', '#F59E0B']} style={styles.stickyCta}>
              <Text style={styles.stickyCtaText}>
                {activeEvent === 'agency_battle' ? 'Join Agency' : 'Invite'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>
      ) : null}

      <EventRulesModal
        visible={rulesVisible}
        onClose={() => setRulesVisible(false)}
        title="Event Rules"
        rules={EVENT_RULES[activeEvent] || EVENT_RULES.annual}
      />
      <CheckInRewardsModal visible={checkInVisible} onClose={() => setCheckInVisible(false)} />

      <Modal visible={recordVisible} transparent animationType="fade" onRequestClose={() => setRecordVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.recordCard}>
            <Text style={styles.modalTitle}>Redeem History</Text>
            {redeemRecords.length === 0 ? (
              <Text style={styles.emptySmall}>No items redeemed yet.</Text>
            ) : (
              redeemRecords.map((r) => (
                <View key={r.id} style={styles.recordRow}>
                  <Text style={styles.recordItem}>{r.title}</Text>
                  <Text style={styles.recordCost}>-{r.cost} ⭐</Text>
                </View>
              ))
            )}
            <TouchableOpacity onPress={() => setRecordVisible(false)} style={styles.closeRecordBtn}>
              <Text style={styles.closeRecordText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topChrome: { backgroundColor: 'rgba(0,0,0,0.45)', paddingBottom: 4 },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: { color: '#FDE047', fontSize: 16, fontWeight: '900' },
  checkInTopPill: {
    backgroundColor: 'rgba(245,158,11,0.25)',
    borderWidth: 1,
    borderColor: '#FDE047',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  checkInTopText: { color: '#FEF08A', fontSize: 11, fontWeight: '800' },
  sectionPad: { paddingHorizontal: 14, paddingTop: 10 },
  annualHeroCard: {
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: 'rgba(253,224,71,0.55)',
    marginBottom: 14,
  },
  annualMascot: { fontSize: 40, marginBottom: 4 },
  annualTitle: { color: '#FEF08A', fontSize: 26, fontWeight: '900' },
  annualDates: { color: '#FDE68A', fontSize: 13, fontWeight: '700', marginTop: 2 },
  prizeShelf: { flexDirection: 'row', gap: 10, marginTop: 12, flexWrap: 'wrap', justifyContent: 'center' },
  prizeItem: {
    color: '#FFF',
    fontSize: 11.5,
    fontWeight: '700',
    backgroundColor: 'rgba(0,0,0,0.35)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  annualCardsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  annualEventCard: { width: '48%', borderRadius: 16, overflow: 'hidden', borderWidth: 1.5, borderColor: '#F59E0B' },
  annualCardInner: { padding: 14, alignItems: 'center', minHeight: 126, justifyContent: 'center' },
  annualBadge: {
    position: 'absolute',
    right: 8,
    top: 8,
    backgroundColor: '#F59E0B',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  annualBadgeText: { color: '#451A03', fontSize: 9, fontWeight: '900' },
  annualCardIcon: { fontSize: 30, marginBottom: 6 },
  annualCardTitle: { color: '#FEF08A', fontSize: 13.5, fontWeight: '900', textAlign: 'center' },
  annualCardDate: { color: '#FCA5A5', fontSize: 11, fontWeight: '700', marginTop: 3 },
  battleHero: {
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  battleClash: { fontSize: 38, marginBottom: 4 },
  battleTitle: { color: '#FEF08A', fontSize: 20, fontWeight: '900', textAlign: 'center' },
  battleDates: { color: '#CBD5E1', fontSize: 11.5, marginTop: 4 },
  dualToggleRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  goldOutlineBtn: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(15,23,42,0.7)',
  },
  goldFillBtn: { backgroundColor: '#F59E0B' },
  goldOutlineText: { color: '#FDE047', fontSize: 13, fontWeight: '800' },
  goldFillText: { color: '#451A03' },
  bracketRow: { flexDirection: 'row', gap: 6, marginTop: 12 },
  bracketNode: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.8)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.45)',
    paddingVertical: 8,
    alignItems: 'center',
  },
  bracketNodeActive: { borderColor: '#FDE047', backgroundColor: 'rgba(217,119,6,0.3)' },
  bracketLabel: { color: '#FFF', fontSize: 11, fontWeight: '900' },
  bracketDate: { color: '#93C5FD', fontSize: 9.5, marginTop: 2 },
  subPillBtn: {
    flex: 1,
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
    backgroundColor: 'rgba(30,58,138,0.65)',
  },
  subPillBtnActive: { backgroundColor: '#FDE047' },
  subPillText: { color: '#CBD5E1', fontWeight: '800', fontSize: 13 },
  subPillTextActive: { color: '#451A03', fontWeight: '900' },
  top1CrownCard: {
    marginTop: 14,
    borderRadius: 18,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: '#FEF08A',
  },
  crownTag: { color: '#FEF08A', fontSize: 14, fontWeight: '900', marginBottom: 6 },
  top1Avatar: { width: 68, height: 68, borderRadius: 34, borderWidth: 2.5, borderColor: '#FEF08A' },
  top1Name: { color: '#FFF', fontSize: 15, fontWeight: '900', marginTop: 6 },
  top1Score: { color: '#FEF08A', fontSize: 13, fontWeight: '800', marginTop: 2 },
  top23Row: { flexDirection: 'row', gap: 10, marginTop: 10 },
  top23Card: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.85)',
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.4)',
  },
  top23Badge: { color: '#E2E8F0', fontSize: 12, fontWeight: '900', marginBottom: 6 },
  top23Avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 1.5, borderColor: '#93C5FD' },
  top23Name: { color: '#FFF', fontSize: 12.5, fontWeight: '800', marginTop: 6 },
  top23Score: { color: '#93C5FD', fontSize: 12, fontWeight: '800', marginTop: 2 },
  battleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(15,23,42,0.85)',
    borderRadius: 14,
    padding: 10,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(96,165,250,0.3)',
  },
  battleRowRank: { color: '#FDE047', fontSize: 12, fontWeight: '900', width: 54 },
  battleRowAvatar: { width: 34, height: 34, borderRadius: 17 },
  battleRowName: { color: '#FFF', fontSize: 13, fontWeight: '700', flex: 1 },
  qualifiedBadge: {
    backgroundColor: 'rgba(22,163,74,0.28)',
    borderWidth: 1,
    borderColor: '#4ADE80',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  qualifiedText: { color: '#86EFAC', fontSize: 10, fontWeight: '800' },
  battleRowScore: { color: '#93C5FD', fontSize: 12, fontWeight: '800' },
  rewardBox: {
    marginTop: 12,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.35)',
  },
  rewardLine: { marginBottom: 12 },
  rewardLineTitle: { color: '#FDE047', fontSize: 13.5, fontWeight: '900' },
  rewardLineDesc: { color: '#E2E8F0', fontSize: 12, marginTop: 2 },
  gloryHero: {
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
  },
  gloryTrophy: { fontSize: 40, marginBottom: 4 },
  gloryTitle: { color: '#FDE047', fontSize: 24, fontWeight: '900' },
  gloryDates: { color: '#E2E8F0', fontSize: 12, marginTop: 3 },
  gloryTabsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  gloryTabBtn: {
    flex: 1,
    backgroundColor: 'rgba(24,24,27,0.85)',
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.3)',
  },
  gloryTabBtnActive: { backgroundColor: '#F59E0B', borderColor: '#FEF08A' },
  gloryTabText: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '800' },
  gloryTabTextActive: { color: '#451A03', fontWeight: '900' },
  pointsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(24,24,27,0.9)',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#F59E0B',
    marginTop: 8,
  },
  pointsLabel: { color: '#CBD5E1', fontSize: 12 },
  pointsValue: { color: '#FDE047', fontSize: 22, fontWeight: '900', marginTop: 2 },
  pointsHint: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  recordBtn: {
    backgroundColor: 'rgba(245,158,11,0.2)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  recordBtnText: { color: '#FDE047', fontSize: 12, fontWeight: '800' },
  shopGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  shopCell: {
    width: '31.5%',
    backgroundColor: 'rgba(24,24,27,0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.35)',
    padding: 10,
    alignItems: 'center',
  },
  surplusPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(15,23,42,0.9)',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 2,
    marginBottom: 4,
  },
  surplusText: { color: '#CBD5E1', fontSize: 9, fontWeight: '700' },
  shopIcon: { fontSize: 26, marginVertical: 4 },
  shopTitle: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  shopCost: { color: '#FDE047', fontSize: 11.5, fontWeight: '900', marginVertical: 4 },
  redeemBtn: { borderRadius: 999, paddingVertical: 5, alignItems: 'center' },
  redeemBtnText: { color: '#451A03', fontSize: 11, fontWeight: '900' },
  medalHeading: { color: '#FDE047', fontSize: 16, fontWeight: '900', marginTop: 14, textAlign: 'center' },
  medalCard: {
    width: '31.5%',
    backgroundColor: 'rgba(24,24,27,0.9)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.45)',
    padding: 12,
    alignItems: 'center',
  },
  medalIcon: { fontSize: 30, marginBottom: 4 },
  medalTitle: { color: '#FFF', fontSize: 11, fontWeight: '800', textAlign: 'center' },
  medalLv: { color: '#FDE047', fontSize: 10.5, fontWeight: '700', marginTop: 3 },
  cpWheelCard: {
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#F472B6',
  },
  cpWheelSub: { color: '#F9A8D4', fontSize: 12, fontWeight: '800', marginBottom: 10 },
  cpWheelRing: {
    width: 170,
    height: 170,
    borderRadius: 85,
    borderWidth: 6,
    borderColor: '#FDE047',
    backgroundColor: 'rgba(88,28,135,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  cpWheelCenter: { color: '#FEF08A', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  cpPod: {
    position: 'absolute',
    backgroundColor: '#DB2777',
    borderWidth: 1.5,
    borderColor: '#FDE047',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  cpPodText: { color: '#FFF', fontSize: 11, fontWeight: '900' },
  cpTabBtn: {
    flex: 1,
    backgroundColor: 'rgba(88,28,135,0.7)',
    borderRadius: 999,
    paddingVertical: 9,
    alignItems: 'center',
  },
  cpTabBtnActive: { backgroundColor: '#DB2777' },
  weekToggleRow: { flexDirection: 'row', justifyContent: 'center', gap: 10, marginVertical: 12 },
  weekPill: {
    paddingHorizontal: 16,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  weekPillActive: { backgroundColor: '#FDE047' },
  weekPillText: { color: '#0F172A', fontWeight: '800', fontSize: 12 },
  cpPairCard: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#F472B6',
  },
  cpPairBadge: { color: '#FDE047', fontSize: 12, fontWeight: '900', marginBottom: 4 },
  cpPairRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cpPairName: { color: '#FFF', fontSize: 13.5, fontWeight: '800' },
  cpPairHeart: { color: '#F9A8D4', fontSize: 13, fontWeight: '900' },
  rechargeHero: {
    borderRadius: 20,
    padding: 18,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#FDE047',
  },
  rechargeChest: { fontSize: 38, marginBottom: 4 },
  rechargeTitle: { color: '#FEF08A', fontSize: 24, fontWeight: '900' },
  dailyRechargeBox: {
    marginTop: 12,
    backgroundColor: 'rgba(127,29,29,0.85)',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 14,
  },
  dailyRechargeHeading: { color: '#FEF08A', fontSize: 18, fontWeight: '900', textAlign: 'center' },
  dailyRechargeSub: { color: '#FECACA', fontSize: 11.5, textAlign: 'center', marginTop: 3 },
  rechargeGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  rechargeCell: {
    width: '23%',
    backgroundColor: 'rgba(69,10,10,0.9)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.45)',
    paddingVertical: 10,
    alignItems: 'center',
  },
  rechargeIcon: { fontSize: 22 },
  rechargeName: { color: '#FFF', fontSize: 10.5, fontWeight: '800', marginTop: 3 },
  rechargePrice: { color: '#FDE047', fontSize: 9.5, fontWeight: '700', marginTop: 1 },
  rechargeCta: { borderRadius: 999, paddingVertical: 12, alignItems: 'center' },
  rechargeCtaText: { color: '#451A03', fontSize: 14, fontWeight: '900' },
  remainingDrawText: { color: '#FEF08A', fontSize: 12, fontWeight: '700', textAlign: 'center', marginTop: 8 },
  milestoneRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  milestoneItem: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 10,
    padding: 8,
    alignItems: 'center',
  },
  milestoneTxt: { color: '#FDE68A', fontSize: 11.5, fontWeight: '800' },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: 'rgba(69,10,10,0.95)',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
    borderWidth: 1,
    borderColor: 'rgba(253,224,71,0.25)',
  },
  taskIcon: { fontSize: 22 },
  taskTitle: { color: '#FFF', fontSize: 12.5, fontWeight: '800' },
  taskProg: { color: '#FDE047', fontSize: 11, marginTop: 2 },
  undonePill: {
    backgroundColor: 'rgba(245,158,11,0.22)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  undoneText: { color: '#FEF08A', fontSize: 11, fontWeight: '800' },
  wheelStage: {
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: '#C084FC',
  },
  wheelCircle: {
    width: 190,
    height: 190,
    borderRadius: 95,
    borderWidth: 6,
    borderColor: '#FDE047',
    backgroundColor: 'rgba(88,28,135,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  wheelEmoji: { fontSize: 54 },
  wheelSliceText: { color: '#FEF08A', fontSize: 10.5, fontWeight: '800', marginTop: 4 },
  wheelTitle: { color: '#FFF', fontSize: 22, fontWeight: '900', textAlign: 'center' },
  exchangeBtn: { borderRadius: 999, paddingVertical: 13, alignItems: 'center' },
  exchangeBtnText: { color: '#FFF', fontSize: 15, fontWeight: '900' },
  stickyBottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.94)',
    borderTopWidth: 1,
    borderColor: 'rgba(253,224,71,0.35)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  stickyHint: { color: '#E2E8F0', fontSize: 12.5, fontWeight: '700' },
  stickyCta: { borderRadius: 999, paddingHorizontal: 22, paddingVertical: 9 },
  stickyCtaText: { color: '#451A03', fontSize: 13, fontWeight: '900' },
  emptySmall: { color: '#CBD5E1', fontSize: 12.5, textAlign: 'center', paddingVertical: 14 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  recordCard: {
    width: '100%',
    backgroundColor: '#0F172A',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    padding: 18,
  },
  modalTitle: { color: '#FDE047', fontSize: 17, fontWeight: '900', marginBottom: 10 },
  recordRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  recordItem: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  recordCost: { color: '#FDE047', fontSize: 13, fontWeight: '800' },
  closeRecordBtn: { marginTop: 14, alignSelf: 'center', backgroundColor: '#F59E0B', borderRadius: 999, paddingHorizontal: 24, paddingVertical: 8 },
  closeRecordText: { color: '#451A03', fontWeight: '900' },
});
