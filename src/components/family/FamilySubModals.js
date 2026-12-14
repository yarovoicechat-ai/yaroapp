import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  StyleSheet,
  ActivityIndicator,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import YaroCoinIcon from '../YaroCoinIcon';
import { apiUtil } from '../../utils/apiUtil';
import { formatCompactBalance } from '../../utils/numberUtil';
import {
  FAMILY_LEVELS,
  IDENTITY_TIERS,
  FamilyCrestBadge,
  formatCountdownParts,
  getFamilyLevelConfig,
  resolveMemberAvatarSource,
} from './familyConfig';

/* 1. CONGRATULATIONS JOINED FAMILY MODAL */
export function CongratulationsJoinModal({ visible, family, onCheck, onClose }) {
  if (!visible || !family) return null;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.darkCenterBackdrop}>
        <Text style={styles.congratsTitle}>Congratulations</Text>
        <FamilyCrestBadge
          avatar={family.avatar || family.familyAvatar}
          level={family.level || 1}
          badgeText={family.badgeText || family.familyName || family.name}
          size={112}
          showTagRibbon
        />
        <Text style={styles.congratsSub}>Successfully joined family</Text>
        <TouchableOpacity activeOpacity={0.88} onPress={onCheck} style={styles.congratsCheckBtn}>
          <Text style={styles.congratsCheckText}>Check</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onClose} style={styles.congratsCloseCircle}>
          <Icon name="close" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </Modal>
  );
}

/* 2. FAMILY LEVEL MODAL (Lv.1 - Lv.16, Identity Rewards & Privileges Table + Rules) */
export function FamilyLevelModal({ visible, myFamilyData, onClose }) {
  const [rulesVisible, setRulesVisible] = useState(false);
  if (!visible || !myFamilyData) return null;
  const level = Number(myFamilyData.level || 1);
  const exp = Number(myFamilyData.exp || 0);
  const nextCfg = level < 16 ? getFamilyLevelConfig(level + 1) : null;
  const pct = nextCfg
    ? Math.min(100, Math.round((exp / Math.max(1, nextCfg.expRequired)) * 100))
    : 100;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <LinearGradient colors={['#271A10', '#1C130C', '#120C07']} style={styles.fullPageDark}>
        <View style={styles.subPageHeader}>
          <TouchableOpacity onPress={onClose} style={styles.subHeaderBtn}>
            <Icon name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.subHeaderTitle}>Family Level</Text>
          <TouchableOpacity onPress={() => setRulesVisible(true)} style={styles.subHeaderHelp}>
            <Icon name="help" size={16} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.levelScroll} showsVerticalScrollIndicator={false}>
          <View style={{ alignItems: 'center', marginBottom: 14 }}>
            <FamilyCrestBadge
              avatar={myFamilyData.avatar}
              level={level}
              badgeText={myFamilyData.badgeText || myFamilyData.name}
              size={84}
              showTagRibbon
            />
          </View>

          <View style={styles.levelProgressWrap}>
            <Text style={styles.levelProgressTop}>
              {level >= 16 ? 'Max Level Reached' : `Exp ${exp.toLocaleString()} / ${nextCfg.expRequired.toLocaleString()}`}
            </Text>
            <View style={styles.goldBarTrack}>
              <View style={[styles.goldBarFill, { width: `${pct}%` }]} />
            </View>
            <View style={styles.levelEndsRow}>
              <Text style={styles.levelEndTxt}>Lv.{level}</Text>
              <Text style={styles.levelEndTxt}>{level >= 16 ? 'Lv.16 MAX' : `Lv.${level + 1}`}</Text>
            </View>
          </View>

          <Text style={styles.goldDividerTitle}>— Family Identity —</Text>
          {IDENTITY_TIERS.map((tier) => (
            <View key={`id-tier-${tier.level}`} style={styles.identityBlock}>
              <Text style={styles.identityTierTitle}>Lv.{tier.level}</Text>
              <View style={styles.identityCardsRow}>
                <View style={styles.identityItemCard}>
                  <LinearGradient colors={tier.tagBg} style={styles.miniTagPreview}>
                    <Text style={styles.miniTagText}>Family</Text>
                  </LinearGradient>
                  <Text style={styles.identityItemLabel}>Family Tag</Text>
                </View>

                <View style={styles.identityItemCard}>
                  <View style={[styles.miniFramePreview, { borderColor: tier.frameBorder }]}>
                    <Text style={styles.miniFrameLvl}>Lv.{tier.level}</Text>
                  </View>
                  <Text style={styles.identityItemLabel}>Family Frame</Text>
                </View>

                <View style={styles.identityItemCard}>
                  <LinearGradient colors={tier.pageBg} style={styles.miniBgPreview} />
                  <Text style={styles.identityItemLabel}>Page Background</Text>
                </View>

                <View style={styles.identityItemCard}>
                  <MaterialCommunityIcons name="medal" size={28} color={tier.medalColor} />
                  <Text style={styles.identityItemLabel}>Family Medal</Text>
                </View>
              </View>
            </View>
          ))}

          <Text style={[styles.goldDividerTitle, { marginTop: 18 }]}>— Privileges —</Text>
          <View style={styles.privTable}>
            <View style={styles.privHeaderRow}>
              <Text style={[styles.privCell, styles.privHeaderTxt]}>Family Level</Text>
              <Text style={[styles.privCell, styles.privHeaderTxt]}>Members</Text>
              <Text style={[styles.privCell, styles.privHeaderTxt]}>Co-Leaders</Text>
            </View>
            {FAMILY_LEVELS.map((row) => (
              <View
                key={`priv-${row.level}`}
                style={[styles.privDataRow, row.level === level && styles.privActiveRow]}
              >
                <Text style={styles.privCellTxt}>{row.level}</Text>
                <Text style={styles.privCellTxt}>{row.maxMembers}</Text>
                <Text style={styles.privCellTxt}>{row.maxCoLeaders}</Text>
              </View>
            ))}
          </View>
        </ScrollView>

        {/* Family Level Rules Sub-Modal */}
        <Modal visible={rulesVisible} transparent animationType="fade" onRequestClose={() => setRulesVisible(false)}>
          <View style={styles.rulesDarkOverlay}>
            <View style={styles.rulesDarkCard}>
              <View style={styles.modalBarRow}>
                <Text style={styles.rulesDarkTitle}>Family Level Rules</Text>
                <TouchableOpacity onPress={() => setRulesVisible(false)}>
                  <Icon name="close" size={22} color="#CBD5E1" />
                </TouchableOpacity>
              </View>
              <ScrollView style={{ maxHeight: 420 }}>
                <Text style={styles.ruleQ}>1. What is the Family level?</Text>
                <Text style={styles.ruleA}>
                  Family level represents the strength of a family. The stronger the family, the higher the level (Lv.1 to Lv.16).
                </Text>
                <Text style={styles.ruleQ}>2. How to improve the Family level?</Text>
                <Text style={styles.ruleA}>
                  All family members can contribute family Exp by completing daily family tasks. Click on the Task & Reward module to participate in daily tasks and earn rewards.
                </Text>
                <Text style={styles.ruleQ}>3. How to increase the Family Exp?</Text>
                <Text style={styles.ruleA}>
                  • Sign in Family: +5 Exp, +15 Exp for SVIP3+ users.{'\n'}
                  • Send gifts to Family member: 600 coins = 2 Exp.{'\n'}
                  • Send gift to non-family member: 600 coins = 1 Exp.{'\n'}
                  • On mic in Family member room for 5 mins: 5 mins = 50 Exp, Maximum 600 Exp per user per Day.{'\n'}
                  • Upper limit of total Exp added every week is 5,000,000.
                </Text>
                <Text style={styles.ruleQ}>4. What can the Family level upgrade bring?</Text>
                <Text style={styles.ruleA}>
                  As the family level increases, maximum members (50 to 1,800) and co-leaders (5 to 26) increase, alongside exclusive Family Tags, Frames, Backgrounds, and Medals.
                </Text>
              </ScrollView>
            </View>
          </View>
        </Modal>
      </LinearGradient>
    </Modal>
  );
}

/* 3. FAMILY TASKS & TREASURE CHEST MODAL */
export function FamilyTasksModal({
  visible,
  myFamilyData,
  dailyTasks,
  isCheckedInToday,
  checkingIn,
  onSignIn,
  onGoRooms,
  onClaimChest,
  onClose,
}) {
  if (!visible || !myFamilyData) return null;
  const level = Number(myFamilyData.level || 1);
  const exp = Number(myFamilyData.exp || 0);
  const nextCfg = level < 16 ? getFamilyLevelConfig(level + 1) : null;
  const pct = nextCfg
    ? Math.min(100, Math.round((exp / Math.max(1, nextCfg.expRequired)) * 100))
    : 100;
  const chests = dailyTasks?.treasureChests || [
    { tier: 1, label: 'Completed Family sign in', current: 0, target: 11, rewardCoins: 100, claimed: false },
    { tier: 2, label: 'On mic in Family room for 5 mins', current: 0, target: 15, rewardCoins: 200, claimed: false },
    { tier: 3, label: 'Send gifts to Family Members', current: 0, target: 21, rewardCoins: 500, claimed: false },
  ];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <LinearGradient colors={['#271A10', '#1C130C', '#F8FAFC']} locations={[0, 0.35, 0.36]} style={{ flex: 1 }}>
        <View style={styles.subPageHeader}>
          <TouchableOpacity onPress={onClose} style={styles.subHeaderBtn}>
            <Icon name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.subHeaderTitle}>Family Tasks</Text>
          <View style={{ width: 34 }} />
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 28 }} showsVerticalScrollIndicator={false}>
          <View style={styles.tasksHero}>
            <FamilyCrestBadge
              avatar={myFamilyData.avatar}
              level={level}
              badgeText={myFamilyData.badgeText}
              size={66}
              showTagRibbon={false}
            />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.tasksFamName}>{myFamilyData.name}</Text>
              <View style={[styles.goldBarTrack, { marginTop: 6 }]}>
                <View style={[styles.goldBarFill, { width: `${pct}%` }]} />
              </View>
              <Text style={styles.tasksExpNote}>
                {level >= 16 ? 'Max Level Reached (Lv.16)' : `Lv.${level} • Exp ${exp.toLocaleString()} / ${nextCfg.expRequired.toLocaleString()}`}
              </Text>
            </View>
          </View>

          <View style={styles.tasksWhiteCard}>
            <Text style={styles.tasksSectionHeading}>Family Treasure Chest</Text>
            <View style={styles.chestsRow}>
              {chests.map((c) => {
                const canClaim = !c.claimed && c.current >= c.target;
                return (
                  <View key={`chest-${c.tier}`} style={styles.chestTile}>
                    <MaterialCommunityIcons
                      name="treasure-chest"
                      size={40}
                      color={c.claimed ? '#94A3B8' : canClaim ? '#F59E0B' : '#7C3AED'}
                    />
                    <TouchableOpacity
                      disabled={!canClaim}
                      onPress={() => onClaimChest?.(c.tier)}
                      style={[
                        styles.chestBtn,
                        c.claimed ? styles.chestBtnDone : canClaim ? styles.chestBtnReady : styles.chestBtnLocked,
                      ]}
                    >
                      <Text style={styles.chestBtnText}>{c.claimed ? 'Claimed' : 'Get'}</Text>
                    </TouchableOpacity>
                    <Text style={styles.chestDesc} numberOfLines={2}>
                      {c.current} members ({c.current}/{c.target}) {'\n'}{c.label}
                    </Text>
                  </View>
                );
              })}
            </View>

            <Text style={[styles.tasksSectionHeading, { marginTop: 18 }]}>Daily Task</Text>

            <View style={styles.dailyTaskRow}>
              <View style={[styles.taskIconCircle, { backgroundColor: '#DCFCE7' }]}>
                <MaterialCommunityIcons name="calendar-check" size={22} color="#16A34A" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.dailyTaskTitle}>Sign in Family</Text>
                <Text style={styles.dailyTaskSub}>+5 Exp (+15 Exp for SVIP3+ users)</Text>
              </View>
              <TouchableOpacity
                disabled={isCheckedInToday || checkingIn}
                onPress={onSignIn}
                style={[styles.taskActionPill, isCheckedInToday && styles.taskActionDone]}
              >
                {checkingIn ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.taskActionText}>{isCheckedInToday ? 'Done' : 'Sign in'}</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.dailyTaskRow}>
              <View style={[styles.taskIconCircle, { backgroundColor: '#FCE7F3' }]}>
                <MaterialCommunityIcons name="gift" size={22} color="#DB2777" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.dailyTaskTitle}>Send gift to Family members (x2)</Text>
                <Text style={styles.dailyTaskSub}>600 coins = 2 Exp</Text>
              </View>
              <TouchableOpacity onPress={onGoRooms} style={styles.taskActionPill}>
                <Text style={styles.taskActionText}>Go</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dailyTaskRow}>
              <View style={[styles.taskIconCircle, { backgroundColor: '#FFE4E6' }]}>
                <MaterialCommunityIcons name="gift-outline" size={22} color="#E11D48" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.dailyTaskTitle}>Send gift to non-family members</Text>
                <Text style={styles.dailyTaskSub}>600 coins = 1 Exp</Text>
              </View>
              <TouchableOpacity onPress={onGoRooms} style={styles.taskActionPill}>
                <Text style={styles.taskActionText}>Go</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.dailyTaskRow}>
              <View style={[styles.taskIconCircle, { backgroundColor: '#E0F2FE' }]}>
                <MaterialCommunityIcons name="microphone" size={22} color="#0284C7" />
              </View>
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text style={styles.dailyTaskTitle}>On mic in Family member room for 5 mins</Text>
                <Text style={styles.dailyTaskSub}>
                  5 mins = 50 Exp, Max 600 Exp/day ({dailyTasks?.userMicExpToday || 0}/600 today)
                </Text>
              </View>
              <TouchableOpacity onPress={onGoRooms} style={styles.taskActionPill}>
                <Text style={styles.taskActionText}>Go</Text>
              </TouchableOpacity>
            </View>
          </View>
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

/* 4. FAMILY SUPPORT FULL SCREEN MODAL */
export function FamilySupportModal({ visible, myFamilyData, weeklySupport, currentUser, onClose }) {
  const [tab, setTab] = useState('thisWeek'); // 'thisWeek' | 'lastWeek' | 'rules'
  const [tierGroup, setTierGroup] = useState('TOP1-3'); // 'TOP1-3' | 'TOP4-10' | 'TOP11-20'
  const [countdown, setCountdown] = useState(() => formatCountdownParts(weeklySupport?.weekEndsAt));

  useEffect(() => {
    if (!visible) return undefined;
    setCountdown(formatCountdownParts(weeklySupport?.weekEndsAt));
    const timer = setInterval(() => setCountdown(formatCountdownParts(weeklySupport?.weekEndsAt)), 1000);
    return () => clearInterval(timer);
  }, [visible, weeklySupport?.weekEndsAt]);

  if (!visible || !myFamilyData) return null;

  const rb = weeklySupport?.rewardBreakdown || {};
  const lastRb = weeklySupport?.lastWeekRewardBreakdown || {};
  const list =
    tab === 'lastWeek'
      ? weeklySupport?.lastWeekSupporters || []
      : weeklySupport?.topSupporters || [];

  const tierCols =
    tierGroup === 'TOP1-3'
      ? [
          { label: 'Top1 Coins', val: Number(rb.top1 ?? 0), lastVal: Number(lastRb.top1 ?? 0) },
          { label: 'Top2 Coins', val: Number(rb.top2 ?? 0), lastVal: Number(lastRb.top2 ?? 0) },
          { label: 'Top3 Coins', val: Number(rb.top3 ?? 0), lastVal: Number(lastRb.top3 ?? 0) },
        ]
      : tierGroup === 'TOP4-10'
      ? [
          { label: 'Top4-6 Coins', val: Number(rb.top4to6 ?? 0), lastVal: Number(lastRb.top4to6 ?? 0) },
          { label: 'Top7-10 Coins', val: Number(rb.top7to10 ?? 0), lastVal: Number(lastRb.top7to10 ?? 0) },
        ]
      : [
          { label: 'Top11-15 Coins', val: Number(rb.top11to15 ?? 0), lastVal: Number(lastRb.top11to15 ?? 0) },
          { label: 'Top16-20 Coins', val: Number(rb.top16to20 ?? 0), lastVal: Number(lastRb.top16to20 ?? 0) },
        ];

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <LinearGradient colors={['#5A0A0A', '#3B0808', '#250505']} style={styles.fullPageDark}>
        <View style={styles.subPageHeader}>
          <TouchableOpacity onPress={onClose} style={styles.subHeaderBtn}>
            <Icon name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.subHeaderTitle}>Family Support</Text>
          <View style={{ width: 34 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 80 }} showsVerticalScrollIndicator={false}>
          <Text style={styles.supportHeroBanner}>FAMILY SUPPORT</Text>

          <View style={styles.bonusCountdownRow}>
            <Text style={styles.bonusCountdownTxt}>Bonus send time  </Text>
            <Text style={styles.bonusCountdownNum}>{countdown.days} days</Text>
            <Text style={styles.bonusCountdownNum}>  {countdown.hours} : {countdown.minutes} : {countdown.seconds}</Text>
          </View>

          {/* Tier Dropdown Switcher */}
          <View style={styles.tierChipsRow}>
            {['TOP1-3', 'TOP4-10', 'TOP11-20'].map((key) => (
              <TouchableOpacity
                key={key}
                onPress={() => setTierGroup(key)}
                style={[styles.tierChipBtn, tierGroup === key && styles.tierChipBtnActive]}
              >
                <Text style={[styles.tierChipTxt, tierGroup === key && { color: '#0F172A' }]}>{key}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Reward Summary Table */}
          <View style={styles.supportTableCard}>
            <View style={styles.supportTableRow}>
              <Text style={styles.supportTblHdr}>Week</Text>
              <Text style={styles.supportTblHdr}>Lv</Text>
              <Text style={styles.supportTblHdr}>Leader</Text>
              {tierCols.map((c) => (
                <Text key={c.label} style={styles.supportTblHdr}>{c.label}</Text>
              ))}
            </View>
            <View style={styles.supportTableRow}>
              <Text style={styles.supportTblCell}>This week</Text>
              <Text style={styles.supportTblCell}>{weeklySupport?.supportLevel || 1}</Text>
              <Text style={styles.supportTblCell}>{formatCompactBalance(Number(rb.leaderCoins ?? 0))}</Text>
              {tierCols.map((c) => (
                <Text key={`this-${c.label}`} style={styles.supportTblCell}>{formatCompactBalance(c.val)}</Text>
              ))}
            </View>
            <View style={styles.supportTableRow}>
              <Text style={styles.supportTblCellMuted}>Last week</Text>
              <Text style={styles.supportTblCellMuted}>{weeklySupport?.lastWeekSupportLevel || '—'}</Text>
              <Text style={styles.supportTblCellMuted}>{formatCompactBalance(Number(lastRb.leaderCoins ?? 0))}</Text>
              {tierCols.map((c) => (
                <Text key={`last-${c.label}`} style={styles.supportTblCellMuted}>{formatCompactBalance(c.lastVal)}</Text>
              ))}
            </View>
          </View>

          {/* Tabs */}
          <View style={[styles.tierChipsRow, { marginTop: 12 }]}>
            {[
              { key: 'thisWeek', label: 'This week ranking' },
              { key: 'lastWeek', label: 'Last week ranking' },
              { key: 'rules', label: 'Bonus/Rules' },
            ].map((t) => (
              <TouchableOpacity
                key={t.key}
                onPress={() => setTab(t.key)}
                style={[styles.tierChipBtn, tab === t.key && styles.tierChipBtnActive]}
              >
                <Text style={[styles.tierChipTxt, tab === t.key && { color: '#0F172A' }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {tab === 'rules' ? (
            <View style={styles.supportRulesBox}>
              <Text style={styles.ruleQ}>Weekly Support Bonus Rules</Text>
              <Text style={styles.ruleA}>
                Only members who contribute during the week qualify to share the weekly TOP20 bonus pool alongside the Family Leader. Higher support contribution unlocks higher Total Bonus tiers (up to 1B coins).
              </Text>
            </View>
          ) : list.length === 0 ? (
            <View style={{ paddingVertical: 32, alignItems: 'center' }}>
              <Text style={{ color: '#FDE68A', fontSize: 13 }}>No supporters recorded in this period yet.</Text>
            </View>
          ) : (
            list.map((entry, idx) => {
              const rank = idx + 1;
              const u = entry.user || {};
              return (
                <View key={u._id || idx} style={styles.supporterListRow}>
                  <Text style={styles.supporterRankNum}>{rank}</Text>
                  <Image source={resolveMemberAvatarSource(u)} style={styles.supporterRowAvatar} />
                  <View style={{ flex: 1, marginLeft: 10 }}>
                    <Text style={styles.supporterRowName} numberOfLines={1}>{u.name || 'Supporter'}</Text>
                    <Text style={styles.supporterRowSub}>Lv.{u.level || 1}{u.svipLevel ? ` • SVIP${u.svipLevel}` : ''}</Text>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <YaroCoinIcon size={13} />
                    <Text style={styles.supporterRowCoins}>{Number(entry.coins || 0).toLocaleString()}</Text>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>

        <View style={styles.supportStickySelf}>
          <Text style={{ color: '#FDE047', fontWeight: '900', marginRight: 10 }}>
            {weeklySupport?.myRank ? `#${weeklySupport.myRank}` : '—'}
          </Text>
          <Image source={resolveMemberAvatarSource(currentUser)} style={styles.supporterRowAvatar} />
          <Text style={[styles.supporterRowName, { flex: 1, marginLeft: 10 }]} numberOfLines={1}>
            {currentUser?.name || 'You'}
          </Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <YaroCoinIcon size={13} />
            <Text style={styles.supporterRowCoins}>{Number(weeklySupport?.myContribution || 0).toLocaleString()}</Text>
          </View>
        </View>
      </LinearGradient>
    </Modal>
  );
}

/* 5. FAMILY MEMBERS LIST & INVITATION SEARCH/RECOMMEND MODAL */
export function FamilyMembersModal({
  visible,
  myFamilyData,
  isLeader,
  isCoLeader,
  onSelectManageMember,
  onOpenUserProfile,
  onInviteSent,
  onClose,
}) {
  const [inviteOpen, setInviteOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [recs, setRecs] = useState([]);
  const [loadingRecs, setLoadingRecs] = useState(false);
  const [invitingId, setInvitingId] = useState(null);

  useEffect(() => {
    if (!inviteOpen || !myFamilyData?._id) return;
    let active = true;
    setLoadingRecs(true);
    apiUtil
      .get(`/family/${myFamilyData._id}/recommendations?q=${encodeURIComponent(query.trim())}`, { suppressGlobalError: true })
      .then((res) => {
        if (active) setRecs(res?.data?.data?.users || []);
      })
      .catch(() => {
        if (active) setRecs([]);
      })
      .finally(() => {
        if (active) setLoadingRecs(false);
      });
    return () => {
      active = false;
    };
  }, [inviteOpen, myFamilyData?._id, query]);

  if (!visible || !myFamilyData) return null;

  const leaderId = String(myFamilyData.leader?._id || myFamilyData.leader || '');
  const coSet = new Set((myFamilyData.coLeaders || []).map((c) => String(c._id || c)));
  const members = [...(myFamilyData.members || [])].sort((a, b) => {
    const rank = (m) => (String(m._id) === leaderId ? 0 : coSet.has(String(m._id)) ? 1 : 2);
    return rank(a) - rank(b);
  });

  const handleInviteUser = async (u) => {
    if (!u || invitingId) return;
    setInvitingId(u._id);
    try {
      await apiUtil.post(`/family/${myFamilyData._id}/invite`, {
        targetId: u._id,
        targetNumericId: u.userId,
      });
      setRecs((prev) => prev.filter((item) => String(item._id) !== String(u._id)));
      onInviteSent?.(u);
    } catch (_) {
      // handled cleanly by Alert / apiUtil
    } finally {
      setInvitingId(null);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.lightPage}>
        <View style={styles.lightHeader}>
          <TouchableOpacity onPress={onClose} style={styles.subHeaderBtn}>
            <Icon name="chevron-back" size={24} color="#0F172A" />
          </TouchableOpacity>
          <Text style={styles.lightHeaderTitle}>Family Member ({members.length})</Text>
          {isLeader || isCoLeader ? (
            <TouchableOpacity onPress={() => setInviteOpen(true)} style={styles.lightInvitePill}>
              <Icon name="person-add-outline" size={16} color="#059669" />
              <Text style={{ color: '#059669', fontWeight: '800', fontSize: 12 }}>Invite</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 52 }} />
          )}
        </View>

        <ScrollView contentContainerStyle={{ padding: 14, paddingBottom: 30 }}>
          {members.map((m, idx) => {
            const isMLeader = String(m._id) === leaderId;
            const isMCo = coSet.has(String(m._id));
            return (
              <TouchableOpacity
                key={m._id || idx}
                activeOpacity={0.8}
                onPress={() => onOpenUserProfile?.(m)}
                style={styles.memberWhiteRow}
              >
                <Image source={resolveMemberAvatarSource(m)} style={styles.memberWhiteAvatar} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.memberWhiteName}>{m.name || 'Member'}</Text>
                    {isMLeader ? (
                      <View style={[styles.memberBadgeChip, { backgroundColor: '#F59E0B' }]}>
                        <Text style={styles.memberBadgeChipTxt}>Leader</Text>
                      </View>
                    ) : isMCo ? (
                      <View style={[styles.memberBadgeChip, { backgroundColor: '#10B981' }]}>
                        <Text style={styles.memberBadgeChipTxt}>Co-Leader</Text>
                      </View>
                    ) : null}
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    {Number(m.svipLevel || 0) > 0 && (
                      <View style={styles.svipMiniPill}>
                        <Text style={styles.svipMiniTxt}>SVIP{m.svipLevel}</Text>
                      </View>
                    )}
                    <View style={styles.lvlMiniPill}>
                      <Text style={styles.lvlMiniTxt}>Lv.{m.wealthLevel || m.level || 1}</Text>
                    </View>
                    <Text style={styles.lastActiveTxt}>
                      {m.isOnline ? '● Online' : `ID: ${m.userId || '—'}`}
                    </Text>
                  </View>
                </View>

                {isLeader && !isMLeader && (
                  <TouchableOpacity onPress={() => onSelectManageMember?.(m)} style={{ padding: 8 }}>
                    <Icon name="ellipsis-vertical" size={18} color="#64748B" />
                  </TouchableOpacity>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Family Invitation Modal */}
        <Modal visible={inviteOpen} animationType="slide" onRequestClose={() => setInviteOpen(false)}>
          <View style={styles.lightPage}>
            <View style={styles.lightHeader}>
              <TouchableOpacity onPress={() => setInviteOpen(false)} style={styles.subHeaderBtn}>
                <Icon name="chevron-back" size={24} color="#0F172A" />
              </TouchableOpacity>
              <Text style={styles.lightHeaderTitle}>Family Invitation</Text>
              <View style={{ width: 34 }} />
            </View>

            <View style={styles.inviteSearchWrap}>
              <Icon name="search" size={18} color="#94A3B8" />
              <TextInput
                style={styles.inviteSearchInput}
                placeholder="Enter ID to search"
                placeholderTextColor="#94A3B8"
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <Text style={styles.recommendHeading}>Recommend</Text>
            <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}>
              {loadingRecs ? (
                <ActivityIndicator size="small" color="#10B981" style={{ marginTop: 24 }} />
              ) : recs.length === 0 ? (
                <Text style={{ color: '#64748B', textAlign: 'center', marginTop: 24 }}>
                  No users found for "{query}".
                </Text>
              ) : (
                recs.map((u) => (
                  <View key={u._id} style={styles.memberWhiteRow}>
                    <Image source={resolveMemberAvatarSource(u)} style={styles.memberWhiteAvatar} />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <Text style={styles.memberWhiteName}>{u.name || 'User'}</Text>
                      <Text style={styles.lastActiveTxt}>ID: {u.userId || '—'}</Text>
                    </View>
                    <TouchableOpacity
                      disabled={invitingId === u._id}
                      onPress={() => handleInviteUser(u)}
                      style={styles.inviteGreenBtn}
                    >
                      {invitingId === u._id ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.inviteGreenTxt}>Invite</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          </View>
        </Modal>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  darkCenterBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 20, 0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  congratsTitle: {
    color: '#FDE68A',
    fontSize: 28,
    fontWeight: '900',
    marginBottom: 22,
  },
  congratsSub: {
    color: '#F8FAFC',
    fontSize: 15,
    fontWeight: '700',
    marginTop: 18,
  },
  congratsCheckBtn: {
    marginTop: 26,
    backgroundColor: '#10B981',
    paddingHorizontal: 56,
    paddingVertical: 13,
    borderRadius: 26,
  },
  congratsCheckText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  congratsCloseCircle: {
    marginTop: 24,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullPageDark: {
    flex: 1,
  },
  subPageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 42,
    paddingBottom: 12,
  },
  subHeaderBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subHeaderTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '800',
  },
  subHeaderHelp: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  levelScroll: {
    paddingHorizontal: 14,
    paddingBottom: 32,
  },
  levelProgressWrap: {
    marginBottom: 18,
  },
  levelProgressTop: {
    color: '#FDE68A',
    fontSize: 12.5,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 6,
  },
  goldBarTrack: {
    height: 7,
    backgroundColor: 'rgba(255,255,255,0.16)',
    borderRadius: 4,
    overflow: 'hidden',
  },
  goldBarFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 4,
  },
  levelEndsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  levelEndTxt: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '700',
  },
  goldDividerTitle: {
    color: '#FDE68A',
    fontSize: 14,
    fontWeight: '800',
    textAlign: 'center',
    marginVertical: 10,
  },
  identityBlock: {
    marginBottom: 14,
  },
  identityTierTitle: {
    color: '#FDE047',
    fontSize: 13.5,
    fontWeight: '900',
    marginBottom: 8,
  },
  identityCardsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  identityItemCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.2)',
    minHeight: 78,
  },
  miniTagPreview: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  miniTagText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  miniFramePreview: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniFrameLvl: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
  },
  miniBgPreview: {
    width: 36,
    height: 28,
    borderRadius: 6,
  },
  identityItemLabel: {
    color: '#E2E8F0',
    fontSize: 9.5,
    textAlign: 'center',
    marginTop: 6,
  },
  privTable: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.2)',
  },
  privHeaderRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingVertical: 10,
  },
  privDataRow: {
    flexDirection: 'row',
    paddingVertical: 9,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
  },
  privActiveRow: {
    backgroundColor: 'rgba(245, 158, 11, 0.16)',
  },
  privCell: {
    flex: 1,
    textAlign: 'center',
  },
  privHeaderTxt: {
    color: '#FDE047',
    fontSize: 12,
    fontWeight: '800',
  },
  privCellTxt: {
    flex: 1,
    textAlign: 'center',
    color: '#F8FAFC',
    fontSize: 12.5,
    fontWeight: '700',
  },
  rulesDarkOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    padding: 18,
  },
  rulesDarkCard: {
    backgroundColor: '#261A10',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#D97706',
  },
  modalBarRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  rulesDarkTitle: {
    color: '#FDE68A',
    fontSize: 16,
    fontWeight: '900',
  },
  ruleQ: {
    color: '#FDE047',
    fontSize: 13.5,
    fontWeight: '800',
    marginTop: 10,
    marginBottom: 4,
  },
  ruleA: {
    color: '#E2E8F0',
    fontSize: 12.5,
    lineHeight: 19,
  },
  tasksHero: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  tasksFamName: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  tasksExpNote: {
    color: '#FDE68A',
    fontSize: 11.5,
    marginTop: 5,
    fontWeight: '600',
  },
  tasksWhiteCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 16,
    minHeight: 520,
  },
  tasksSectionHeading: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '800',
    marginBottom: 12,
  },
  chestsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  chestTile: {
    flex: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  chestBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 12,
  },
  chestBtnLocked: {
    backgroundColor: '#94A3B8',
  },
  chestBtnReady: {
    backgroundColor: '#10B981',
  },
  chestBtnDone: {
    backgroundColor: '#CBD5E1',
  },
  chestBtnText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  chestDesc: {
    color: '#475569',
    fontSize: 10,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 14,
  },
  dailyTaskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  taskIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dailyTaskTitle: {
    color: '#0F172A',
    fontSize: 13.5,
    fontWeight: '700',
  },
  dailyTaskSub: {
    color: '#64748B',
    fontSize: 11.5,
    marginTop: 2,
  },
  taskActionPill: {
    backgroundColor: '#10B981',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 16,
    marginLeft: 8,
  },
  taskActionDone: {
    backgroundColor: '#94A3B8',
  },
  taskActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  supportHeroBanner: {
    color: '#FDE68A',
    fontSize: 22,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: 1.2,
    marginBottom: 8,
  },
  bonusCountdownRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  bonusCountdownTxt: {
    color: '#FECACA',
    fontSize: 12.5,
    fontWeight: '600',
  },
  bonusCountdownNum: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '900',
  },
  tierChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  tierChipBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.3)',
    alignItems: 'center',
  },
  tierChipBtnActive: {
    backgroundColor: '#FDE047',
    borderColor: '#FDE047',
  },
  tierChipTxt: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
  },
  supportTableCard: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.28)',
  },
  supportTableRow: {
    flexDirection: 'row',
    paddingVertical: 7,
  },
  supportTblHdr: {
    flex: 1,
    color: '#FDE047',
    fontSize: 10.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  supportTblCell: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    textAlign: 'center',
  },
  supportTblCellMuted: {
    flex: 1,
    color: '#CBD5E1',
    fontSize: 11,
    textAlign: 'center',
  },
  supportRulesBox: {
    backgroundColor: 'rgba(0,0,0,0.3)',
    padding: 16,
    borderRadius: 14,
    marginTop: 8,
  },
  supporterListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: 12,
    marginBottom: 7,
  },
  supporterRankNum: {
    width: 28,
    color: '#FDE047',
    fontSize: 13.5,
    fontWeight: '900',
  },
  supporterRowAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
  },
  supporterRowName: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '800',
  },
  supporterRowSub: {
    color: '#FCA5A5',
    fontSize: 11,
    marginTop: 2,
  },
  supporterRowCoins: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '900',
  },
  supportStickySelf: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#2B0707',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(253, 224, 71, 0.35)',
  },
  lightPage: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  lightHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    paddingTop: 42,
    paddingBottom: 12,
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  lightHeaderTitle: {
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '800',
  },
  lightInvitePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 14,
  },
  memberWhiteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 12,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  memberWhiteAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  memberWhiteName: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
  },
  memberBadgeChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  memberBadgeChipTxt: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  svipMiniPill: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  svipMiniTxt: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  lvlMiniPill: {
    backgroundColor: '#10B981',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
  },
  lvlMiniTxt: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '900',
  },
  lastActiveTxt: {
    color: '#64748B',
    fontSize: 11.5,
  },
  inviteSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    margin: 14,
    borderRadius: 22,
    paddingHorizontal: 14,
    height: 42,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  inviteSearchInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 13.5,
    marginLeft: 8,
  },
  recommendHeading: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: '700',
    marginHorizontal: 16,
    marginBottom: 8,
  },
  inviteGreenBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 16,
  },
  inviteGreenTxt: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
});
