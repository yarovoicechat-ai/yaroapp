import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  Image,
  TextInput,
  StyleSheet,
  Modal,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import YaroCoinIcon from '../YaroCoinIcon';
import {
  FamilyCrestBadge,
  formatCountdownParts,
  getFamilyLevelTheme,
  resolveFamilyAvatarSource,
  resolveFamilyImageUri,
  resolveMemberAvatarSource,
} from './familyConfig';

const HONOR_REWARDS = [
  { rank: 'TOP 1', title: 'Grand Champion Family', perk: 'Exclusive Champion Animated Crest, Hall Banner & 5,000,000 Bonus Coin Pool' },
  { rank: 'TOP 2', title: 'Imperial Runner-up', perk: 'Platinum Honor Shield, Custom Family Badge Glow & 2,500,000 Bonus Pool' },
  { rank: 'TOP 3', title: 'Sovereign Contender', perk: 'Emerald Sovereign Frame & 1,200,000 Bonus Coin Pool' },
  { rank: 'TOP 4 - 10', title: 'Elite Top 10 Families', perk: 'Weekly Elite Honor Tag & Shared Weekly Bonus Coins' },
];

export default function FamilyHonorView({
  families = [],
  lastWeekFamilies = [],
  weekEndsAt,
  myFamilyData,
  searchQuery,
  onChangeSearch,
  applyingId,
  onRequestJoin,
  onInspectFamily,
  onOpenCreate,
}) {
  const [subTab, setSubTab] = useState('thisWeek'); // 'thisWeek' | 'lastWeek' | 'reward'
  const [rulesVisible, setRulesVisible] = useState(false);
  const [countdown, setCountdown] = useState(() => formatCountdownParts(weekEndsAt));

  useEffect(() => {
    setCountdown(formatCountdownParts(weekEndsAt));
    const id = setInterval(() => {
      setCountdown(formatCountdownParts(weekEndsAt));
    }, 1000);
    return () => clearInterval(id);
  }, [weekEndsAt]);

  const rawList = subTab === 'lastWeek' && lastWeekFamilies.length > 0 ? lastWeekFamilies : families;
  const filtered = rawList.filter((f) => {
    if (!searchQuery?.trim()) return true;
    const q = searchQuery.trim().toLowerCase();
    return (
      f.name?.toLowerCase().includes(q) ||
      f.badgeText?.toLowerCase().includes(q) ||
      f.slogan?.toLowerCase().includes(q)
    );
  });

  const top1 = rawList[0] || null;
  const getFamilyScore = (fam) =>
    subTab === 'lastWeek'
      ? Number(fam?.lastWeekCoins ?? fam?.diamondsEarned ?? 0)
      : Number(fam?.weeklyCoins ?? fam?.diamondsEarned ?? fam?.coinsEarned ?? 0);

  const myIndex = myFamilyData?._id
    ? rawList.findIndex((f) => String(f._id) === String(myFamilyData._id))
    : -1;
  const myHonorRank = myIndex >= 0 ? myIndex + 1 : myFamilyData?.ranking || null;

  const getFamilyAvatarSources = (fam) => {
    const sources = [];
    const seen = new Set();
    const pushMember = (entry) => {
      if (!entry) return;
      if (typeof entry === 'string') {
        const resolved = resolveFamilyImageUri(entry);
        if (!resolved || seen.has(resolved)) return;
        seen.add(resolved);
        sources.push({ uri: resolved });
        return;
      }
      if (typeof entry === 'object') {
        const rawUri = entry.avatar || entry.image || '';
        const resolved = resolveFamilyImageUri(rawUri);
        const key = resolved || String(entry._id || entry.userId || '');
        if (key && seen.has(key)) return;
        if (key) seen.add(key);
        sources.push(resolveMemberAvatarSource(entry));
      }
    };

    if (Array.isArray(fam?.memberProfiles) && fam.memberProfiles.length > 0) {
      fam.memberProfiles.forEach(pushMember);
    } else if (Array.isArray(fam?.members) && fam.members.length > 0 && typeof fam.members[0] === 'object') {
      if (fam.leader && typeof fam.leader === 'object') pushMember(fam.leader);
      fam.members.forEach(pushMember);
    }
    if (sources.length === 0 && Array.isArray(fam?.memberAvatars)) {
      fam.memberAvatars.forEach(pushMember);
    }
    if (sources.length === 0 && fam?.leader && typeof fam.leader === 'object') {
      pushMember(fam.leader);
    }
    if (sources.length === 0) {
      const famImg = resolveFamilyAvatarSource(fam);
      if (famImg) sources.push(famImg);
    }
    return sources.slice(0, 6);
  };

  const renderMemberAvatars = (fam) => {
    const sources = getFamilyAvatarSources(fam);
    return (
      <View style={styles.miniAvatarsRow}>
        {sources.map((src, i) => (
          <Image
            key={`${fam?._id}-av-${i}`}
            source={src}
            style={[styles.miniAvatar, i > 0 && { marginLeft: -5 }]}
          />
        ))}
      </View>
    );
  };

  const renderRow = (fam, idx) => {
    const rankNum = idx + 1;
    const score = getFamilyScore(fam);
    const isSelf = myFamilyData?._id && String(myFamilyData._id) === String(fam._id);
    const isTop1 = rankNum === 1;
    const isTop2 = rankNum === 2;
    const isTop3 = rankNum === 3;
    const rowColors = isTop1
      ? ['#9333EA', '#DB2777', '#6D28D9']
      : isTop2
      ? ['#0284C7', '#2563EB', '#1E3A8A']
      : isTop3
      ? ['#059669', '#0D9488', '#065F46']
      : ['#0B2B6B', '#0F3684', '#0A255E'];

    const lvlTheme = getFamilyLevelTheme(fam.level || 1);

    const famAvatarSource = resolveFamilyAvatarSource(fam);

    return (
      <TouchableOpacity
        key={fam._id || idx}
        activeOpacity={0.86}
        onPress={() => onInspectFamily?.(fam._id)}
        style={styles.rowWrap}
      >
        <LinearGradient
          colors={rowColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.rowCard, (isTop1 || isTop2 || isTop3) && styles.topRowBorder]}
        >
          {/* Rank */}
          <View style={styles.rankCol}>
            {rankNum <= 3 ? (
              <LinearGradient
                colors={
                  isTop1
                    ? ['#FDE047', '#F59E0B']
                    : isTop2
                    ? ['#E2E8F0', '#94A3B8']
                    : ['#FDBA74', '#B45309']
                }
                style={styles.topBadgeBox}
              >
                <Text style={styles.topBadgeLabel}>TOP {rankNum}</Text>
              </LinearGradient>
            ) : (
              <Text style={styles.rankNumText}>{rankNum}</Text>
            )}
          </View>

          {/* Family Shield + Level */}
          <View style={[styles.shieldThumb, { borderColor: lvlTheme.frameColor }]}>
            {famAvatarSource ? (
              <Image source={famAvatarSource} style={styles.shieldImg} />
            ) : (
              <MaterialCommunityIcons name="shield-crown" size={26} color={lvlTheme.frameColor} />
            )}
            <View style={[styles.shieldLvlTag, { backgroundColor: lvlTheme.tagColors[0] }]}>
              <Text style={styles.shieldLvlText}>Lv.{fam.level || 1}</Text>
            </View>
          </View>

          {/* Info + Member Avatars */}
          <View style={styles.infoCol}>
            <View style={styles.nameBadgeRow}>
              <Text style={styles.famName} numberOfLines={1}>
                {fam.name}
              </Text>
              <View style={styles.tagBadge}>
                <Text style={styles.tagBadgeText}>{fam.badgeText || 'YARO'}</Text>
              </View>
            </View>
            {renderMemberAvatars(fam)}
          </View>

          {/* Score & Apply */}
          <View style={styles.rightCol}>
            <View style={styles.scoreRow}>
              <YaroCoinIcon size={13} />
              <Text style={styles.scoreText}>{score.toLocaleString()}</Text>
            </View>
            {!myFamilyData && !isSelf ? (
              <TouchableOpacity
                onPress={() => onRequestJoin?.(fam)}
                disabled={applyingId === fam._id}
                style={styles.applySmallBtn}
              >
                {applyingId === fam._id ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.applySmallText}>Apply</Text>
                )}
              </TouchableOpacity>
            ) : isSelf ? (
              <Text style={styles.joinedSmallText}>My Family</Text>
            ) : null}
          </View>
        </LinearGradient>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.root}>
      {/* Cosmic Honor Hero Header */}
      <LinearGradient
        colors={['#09143A', '#1E1B6F', '#311075']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroTopRow}>
          <Text style={styles.heroBannerTitle}>FAMILY HONOR</Text>
          <TouchableOpacity onPress={() => setRulesVisible(true)} style={styles.helpBtn}>
            <Icon name="help" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Top 1 Spotlight */}
        {top1 ? (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => onInspectFamily?.(top1._id)}
            style={styles.spotlightBox}
          >
            <FamilyCrestBadge
              avatar={top1}
              level={top1.level || 1}
              badgeText={top1.badgeText || top1.name}
              size={72}
              showTagRibbon={false}
            />
            <View style={styles.spotlightAvatars}>
              {getFamilyAvatarSources(top1).slice(0, 4).map((src, i) => (
                <Image
                  key={`top1-av-${i}`}
                  source={src}
                  style={styles.spotlightMemberPic}
                />
              ))}
            </View>
            <LinearGradient colors={['#2563EB', '#7C3AED']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.weekTop1Pill}>
              <Text style={styles.weekTop1Label}>THIS WEEK TOP 1 • {top1.name}</Text>
            </LinearGradient>
          </TouchableOpacity>
        ) : null}

        {/* Honor Sub Tabs */}
        <View style={styles.subTabsRow}>
          {[
            { key: 'thisWeek', label: 'This Week Ranking' },
            { key: 'lastWeek', label: 'Last Week Ranking' },
            { key: 'reward', label: 'Reward' },
          ].map((t) => {
            const active = subTab === t.key;
            return (
              <TouchableOpacity
                key={t.key}
                onPress={() => setSubTab(t.key)}
                style={[styles.subTabBtn, active && styles.subTabBtnActive]}
              >
                <Text style={[styles.subTabText, active && styles.subTabTextActive]}>{t.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Countdown Row */}
        <View style={styles.countdownRow}>
          <Text style={styles.countdownLabel}>CountDown</Text>
          <View style={styles.timerBox}><Text style={styles.timerNum}>{countdown.days}</Text></View>
          <Text style={styles.timerUnit}>Days</Text>
          <View style={styles.timerBox}><Text style={styles.timerNum}>{countdown.hours}</Text></View>
          <Text style={styles.timerColon}>:</Text>
          <View style={styles.timerBox}><Text style={styles.timerNum}>{countdown.minutes}</Text></View>
          <Text style={styles.timerColon}>:</Text>
          <View style={styles.timerBox}><Text style={styles.timerNum}>{countdown.seconds}</Text></View>
        </View>
      </LinearGradient>

      {subTab === 'reward' ? (
        <View style={styles.rewardListBox}>
          {HONOR_REWARDS.map((item) => (
            <LinearGradient
              key={item.rank}
              colors={['#0F2B6B', '#172554']}
              style={styles.rewardCard}
            >
              <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.rewardRankPill}>
                <Text style={styles.rewardRankText}>{item.rank}</Text>
              </LinearGradient>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.rewardTitle}>{item.title}</Text>
                <Text style={styles.rewardSub}>{item.perk}</Text>
              </View>
            </LinearGradient>
          ))}
        </View>
      ) : (
        <View style={styles.listSection}>
          {/* Search Bar + Create Trigger */}
          <View style={styles.searchRow}>
            <View style={styles.searchBox}>
              <Icon name="search" size={16} color="#93C5FD" />
              <TextInput
                style={styles.searchInput}
                placeholder="Search family name or tag..."
                placeholderTextColor="#64748B"
                value={searchQuery}
                onChangeText={onChangeSearch}
              />
            </View>
            {!myFamilyData && (
              <TouchableOpacity onPress={onOpenCreate} style={styles.createQuickBtn}>
                <Icon name="add" size={16} color="#FFFFFF" />
                <Text style={styles.createQuickText}>Create</Text>
              </TouchableOpacity>
            )}
          </View>

          {filtered.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyText}>No families match your search.</Text>
            </View>
          ) : (
            filtered.map((fam, idx) => renderRow(fam, idx))
          )}
        </View>
      )}

      {/* Sticky Own Family Rank Bar */}
      {myFamilyData && myFamilyData.approvalStatus === 'approved' ? (
        <LinearGradient colors={['#1E3A8A', '#0F172A']} style={styles.myRankStickyBar}>
          <Text style={styles.myRankNum}>No.{myHonorRank || '—'}</Text>
          {resolveFamilyAvatarSource(myFamilyData) ? (
            <Image source={resolveFamilyAvatarSource(myFamilyData)} style={styles.myRankAvatar} />
          ) : (
            <View style={[styles.myRankAvatar, { backgroundColor: '#1E293B', alignItems: 'center', justifyContent: 'center' }]}>
              <MaterialCommunityIcons name="shield-crown" size={20} color="#FDE047" />
            </View>
          )}
          <View style={{ flex: 1, marginLeft: 10 }}>
            <Text style={styles.myRankName} numberOfLines={1}>{myFamilyData.name}</Text>
            <Text style={styles.myRankSub}>Lv.{myFamilyData.level || 1} • {myFamilyData.badgeText || 'YARO'}</Text>
          </View>
          <View style={styles.scoreRow}>
            <YaroCoinIcon size={13} />
            <Text style={styles.scoreText}>{getFamilyScore(myFamilyData).toLocaleString()}</Text>
          </View>
        </LinearGradient>
      ) : null}

      {/* Family Honor Rules Modal */}
      <Modal visible={rulesVisible} transparent animationType="fade" onRequestClose={() => setRulesVisible(false)}>
        <View style={styles.rulesBackdrop}>
          <View style={styles.rulesCard}>
            <View style={styles.rulesHeader}>
              <Text style={styles.rulesTitle}>Family Honor Rules</Text>
              <TouchableOpacity onPress={() => setRulesVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 340 }}>
              <Text style={styles.ruleHeading}>1. Weekly Ranking Calculation</Text>
              <Text style={styles.ruleBody}>
                Family Honor ranks families each week based on total coins sent/supported by members and supporters, Lucky Bags, and daily family activity.
              </Text>
              <Text style={styles.ruleHeading}>2. Weekly Reset & Settlement</Text>
              <Text style={styles.ruleBody}>
                Rankings run Monday 00:00 UTC to Sunday 23:59 UTC. Previous week standings remain visible under "Last Week Ranking".
              </Text>
              <Text style={styles.ruleHeading}>3. Creating a Family</Text>
              <Text style={styles.ruleBody}>
                Creating a Family costs 500,000 Coins (or is Free for users above Wealth Lv.35). Submitted families enter Admin Review before activation.
              </Text>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: 24,
  },
  heroCard: {
    borderRadius: 20,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    marginBottom: 8,
  },
  heroBannerTitle: {
    color: '#FDE047',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 1.5,
  },
  helpBtn: {
    position: 'absolute',
    right: 0,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  spotlightBox: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  spotlightAvatars: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  spotlightMemberPic: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#60A5FA',
  },
  weekTop1Pill: {
    marginTop: 8,
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#93C5FD',
  },
  weekTop1Label: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  subTabsRow: {
    flexDirection: 'row',
    gap: 6,
    marginTop: 12,
  },
  subTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.25)',
    alignItems: 'center',
  },
  subTabBtnActive: {
    backgroundColor: '#2563EB',
    borderColor: '#93C5FD',
  },
  subTabText: {
    color: '#93C5FD',
    fontSize: 11,
    fontWeight: '700',
  },
  subTabTextActive: {
    color: '#FFFFFF',
    fontWeight: '900',
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: 12,
  },
  countdownLabel: {
    color: '#BAE6FD',
    fontSize: 11.5,
    fontWeight: '700',
    marginRight: 4,
  },
  timerBox: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#38BDF8',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 3,
  },
  timerNum: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '900',
  },
  timerUnit: {
    color: '#BAE6FD',
    fontSize: 11,
    fontWeight: '700',
  },
  timerColon: {
    color: '#38BDF8',
    fontWeight: '900',
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#0A1E4E',
    borderRadius: 12,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.28)',
    height: 40,
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    marginLeft: 8,
  },
  createQuickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    height: 40,
    borderRadius: 12,
  },
  createQuickText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  listSection: {
    gap: 7,
  },
  rowWrap: {
    borderRadius: 14,
    overflow: 'hidden',
  },
  rowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.28)',
  },
  topRowBorder: {
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  rankCol: {
    width: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBadgeBox: {
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
  },
  topBadgeLabel: {
    color: '#0F172A',
    fontSize: 9.5,
    fontWeight: '900',
  },
  rankNumText: {
    color: '#BAE6FD',
    fontSize: 14,
    fontWeight: '900',
  },
  shieldThumb: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    position: 'relative',
    marginRight: 10,
  },
  shieldImg: {
    width: '100%',
    height: '100%',
  },
  shieldLvlTag: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    alignItems: 'center',
    paddingVertical: 1,
  },
  shieldLvlText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  infoCol: {
    flex: 1,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  famName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
    maxWidth: 125,
  },
  tagBadge: {
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 6,
  },
  tagBadgeText: {
    color: '#FDE047',
    fontSize: 9,
    fontWeight: '900',
  },
  miniAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  miniAvatar: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  rightCol: {
    alignItems: 'flex-end',
    marginLeft: 6,
    gap: 4,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scoreText: {
    color: '#FDE047',
    fontSize: 12.5,
    fontWeight: '900',
  },
  applySmallBtn: {
    backgroundColor: '#EC4899',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  applySmallText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  joinedSmallText: {
    color: '#86EFAC',
    fontSize: 10.5,
    fontWeight: '800',
  },
  rewardListBox: {
    gap: 10,
  },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(96, 165, 250, 0.35)',
  },
  rewardRankPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  rewardRankText: {
    color: '#0F172A',
    fontSize: 11.5,
    fontWeight: '900',
  },
  rewardTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  rewardSub: {
    color: '#BAE6FD',
    fontSize: 12,
    marginTop: 2,
    lineHeight: 17,
  },
  myRankStickyBar: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#60A5FA',
  },
  myRankNum: {
    color: '#FDE047',
    fontSize: 13.5,
    fontWeight: '900',
    marginRight: 10,
  },
  myRankAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FDE047',
  },
  myRankName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  myRankSub: {
    color: '#93C5FD',
    fontSize: 11,
  },
  emptyBox: {
    paddingVertical: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  rulesBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    padding: 20,
  },
  rulesCard: {
    backgroundColor: '#0F172A',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#3B82F6',
  },
  rulesHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rulesTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  ruleHeading: {
    color: '#FDE047',
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 4,
  },
  ruleBody: {
    color: '#CBD5E1',
    fontSize: 12.5,
    lineHeight: 18,
  },
});
