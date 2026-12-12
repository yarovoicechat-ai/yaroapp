import React from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import YaroCoinIcon from '../YaroCoinIcon';
import { formatCompactBalance } from '../../utils/numberUtil';
import {
  FamilyCrestBadge,
  getFamilyLevelConfig,
  getFamilyLevelTheme,
  resolveMemberAvatarSource,
} from './familyConfig';

export default function FamilyMyDashboard({
  myFamilyData,
  isLeader,
  isCoLeader,
  isCheckedInToday,
  activeRooms = [],
  pendingRequests = [],
  weeklySupport,
  onOpenLevelModal,
  onOpenHonorTab,
  onOpenTasksModal,
  onOpenMembersModal,
  onOpenInviteModal,
  onOpenRequestsModal,
  onOpenEditModal,
  onOpenNoticePopup,
  onOpenSupportModal,
  onOpenChat,
  onOpenMoreMenu,
  onEnterRoom,
}) {
  if (!myFamilyData) return null;

  const level = myFamilyData.level || 1;
  const theme = getFamilyLevelTheme(level);
  const levelConfig = getFamilyLevelConfig(level);
  const familyIdDisplay = myFamilyData.familyRoomId || String(myFamilyData._id || '').slice(-9).toUpperCase();

  const leaderId = String(myFamilyData.leader?._id || myFamilyData.leader || '');
  const coLeaderIds = new Set((myFamilyData.coLeaders || []).map((c) => String(c._id || c)));
  const orderedMembers = [
    ...(myFamilyData.leader ? [{ ...myFamilyData.leader, _roleLabel: 'Leader' }] : []),
    ...(myFamilyData.coLeaders || []).map((c) => ({ ...c, _roleLabel: 'Co-Leader' })),
    ...(myFamilyData.members || [])
      .filter((m) => String(m._id) !== leaderId && !coLeaderIds.has(String(m._id)))
      .map((m) => ({ ...m, _roleLabel: 'Member' })),
  ];

  const supportLevel = weeklySupport?.supportLevel || 1;
  const totalBonus = weeklySupport?.totalBonus || 100000;
  const nextLevelTarget = weeklySupport?.nextLevelTarget || 500000;
  const weekContrib = weeklySupport?.thisWeekContribution || Number(myFamilyData.weeklyCoins || myFamilyData.diamondsEarned || 0);
  const supportPct = Math.min(100, Math.round((weekContrib / Math.max(1, nextLevelTarget)) * 100));
  const top3Supporters = (weeklySupport?.topSupporters || []).slice(0, 3);

  return (
    <View style={styles.root}>
      {/* Hero Crest Banner */}
      <LinearGradient
        colors={theme.heroColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroTopActions}>
          <TouchableOpacity onPress={onOpenChat} style={styles.heroTopPill}>
            <Icon name="chatbubbles" size={14} color="#FFFFFF" />
            <Text style={styles.heroTopPillText}>Family Chat</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onOpenMoreMenu} style={styles.moreCircleBtn}>
            <Icon name="ellipsis-horizontal" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <View style={styles.crestCenter}>
          <FamilyCrestBadge
            avatar={myFamilyData.avatar}
            level={level}
            badgeText={myFamilyData.badgeText || myFamilyData.name}
            size={84}
            showTagRibbon
          />
          <Text style={styles.heroFamilyName}>{myFamilyData.name}</Text>
          <Text style={styles.heroFamilyId}>Family ID: {familyIdDisplay}</Text>
        </View>

        {/* Bottom Interactive Stat Pills (Lv.X > & No.X >) */}
        <View style={styles.heroBottomPills}>
          <TouchableOpacity onPress={onOpenLevelModal} style={styles.heroStatBtn}>
            <MaterialCommunityIcons name="crown" size={16} color="#FDE047" />
            <Text style={styles.heroStatText}>Lv.{level}</Text>
            <Icon name="chevron-forward" size={14} color="#CBD5E1" />
          </TouchableOpacity>

          <TouchableOpacity onPress={onOpenHonorTab} style={styles.heroStatBtn}>
            <MaterialCommunityIcons name="trophy" size={16} color="#F59E0B" />
            <Text style={styles.heroStatText}>No.{myFamilyData.ranking || 1}</Text>
            <Icon name="chevron-forward" size={14} color="#CBD5E1" />
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Leader / Co-Leader Quick Tools */}
      {(isLeader || isCoLeader) && (
        <View style={styles.adminStrip}>
          <TouchableOpacity onPress={onOpenInviteModal} style={styles.adminChip}>
            <Icon name="person-add" size={15} color="#0D9488" />
            <Text style={styles.adminChipText}>Invite</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onOpenRequestsModal} style={styles.adminChip}>
            <MaterialCommunityIcons name="account-clock" size={16} color="#7C3AED" />
            <Text style={styles.adminChipText}>
              Requests {pendingRequests.length > 0 ? `(${pendingRequests.length})` : ''}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onOpenEditModal} style={styles.adminChip}>
            <Icon name="settings-outline" size={15} color="#334155" />
            <Text style={styles.adminChipText}>Edit Family</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Task & Reward Card */}
      <TouchableOpacity activeOpacity={0.85} onPress={onOpenTasksModal} style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Task & Reward</Text>
          <Icon name="chevron-forward" size={18} color="#94A3B8" />
        </View>
        <View style={styles.taskRow}>
          <View style={styles.chestBadge}>
            <MaterialCommunityIcons name="treasure-chest" size={26} color="#D97706" />
          </View>
          <Text style={styles.taskStatusText} numberOfLines={1}>
            {isCheckedInToday ? 'Daily Family sign-in completed!' : 'Daily Family sign-in incomplete.'}
          </Text>
          <TouchableOpacity onPress={onOpenTasksModal} style={styles.goGreenBtn}>
            <Text style={styles.goGreenText}>{isCheckedInToday ? 'View' : 'Go'}</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>

      {/* Family Member Preview Card */}
      <TouchableOpacity activeOpacity={0.85} onPress={onOpenMembersModal} style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Family Member</Text>
          <View style={styles.inlineRight}>
            <Text style={styles.memberCountText}>
              {myFamilyData.members?.length || myFamilyData.memberCount || 1}/{myFamilyData.maxMembers || levelConfig.maxMembers}
            </Text>
            <Icon name="chevron-forward" size={18} color="#94A3B8" />
          </View>
        </View>

        <View style={styles.memberPreviewStrip}>
          {orderedMembers.slice(0, 4).map((m, idx) => (
            <View key={m._id || idx} style={styles.memberPreviewItem}>
              <Image source={resolveMemberAvatarSource(m)} style={styles.memberPreviewAvatar} />
              <Text style={styles.memberPreviewName} numberOfLines={1}>{m.name || 'Member'}</Text>
              {m._roleLabel === 'Leader' ? (
                <View style={[styles.rolePill, { backgroundColor: '#F59E0B' }]}>
                  <Text style={styles.rolePillText}>Leader</Text>
                </View>
              ) : m._roleLabel === 'Co-Leader' ? (
                <View style={[styles.rolePill, { backgroundColor: '#10B981' }]}>
                  <Text style={styles.rolePillText}>Co-Leader</Text>
                </View>
              ) : (
                <View style={[styles.rolePill, { backgroundColor: '#94A3B8' }]}>
                  <Text style={styles.rolePillText}>Member</Text>
                </View>
              )}
            </View>
          ))}
        </View>
      </TouchableOpacity>

      {/* Family Notification Card */}
      <TouchableOpacity activeOpacity={0.85} onPress={onOpenNoticePopup} style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Family Notification</Text>
          <Icon name="chevron-forward" size={18} color="#94A3B8" />
        </View>
        <View style={styles.noticeLineRow}>
          <Icon name="volume-medium" size={16} color="#10B981" />
          <Text style={styles.noticeLineText} numberOfLines={1}>
            {myFamilyData.notice || 'Welcome to our Family!'}
          </Text>
        </View>
      </TouchableOpacity>

      {/* Family Support Card */}
      <TouchableOpacity activeOpacity={0.85} onPress={onOpenSupportModal} style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Family Support</Text>
          <Icon name="chevron-forward" size={18} color="#94A3B8" />
        </View>

        <LinearGradient colors={['#FFFBEB', '#FEF3C7']} style={styles.supportInnerBox}>
          <View style={styles.supportTopRow}>
            <View style={{ flex: 1 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text style={styles.supportLvLabel}>This week level</Text>
                <View style={styles.supportLvPill}>
                  <Text style={styles.supportLvPillText}>Lv{supportLevel}</Text>
                </View>
              </View>
              <Text style={styles.supportSubLabel}>
                Next Level  {weekContrib.toLocaleString()} / {nextLevelTarget.toLocaleString()}
              </Text>
            </View>
            <View style={styles.totalBonusBox}>
              <Text style={styles.totalBonusTitle}>Total Bonus</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <YaroCoinIcon size={14} />
                <Text style={styles.totalBonusNum}>{formatCompactBalance(totalBonus)}</Text>
              </View>
            </View>
          </View>

          <View style={styles.supportBarTrack}>
            <View style={[styles.supportBarFill, { width: `${supportPct}%` }]} />
          </View>

          <Text style={styles.supportNoteText}>
            Weekly TOP20 Supporters and Leader will share bonus coins
          </Text>

          {/* Top 3 Supporter Mini Cards */}
          <View style={styles.supportersGrid}>
            {[0, 1, 2].map((slot) => {
              const sup = top3Supporters[slot];
              const cardColors =
                slot === 0
                  ? ['#FEF3C7', '#FDE68A']
                  : slot === 1
                  ? ['#E0F2FE', '#BAE6FD']
                  : ['#FFE4E6', '#FECDD3'];
              return (
                <LinearGradient key={`sup-slot-${slot}`} colors={cardColors} style={styles.supporterMiniCard}>
                  {sup?.user ? (
                    <>
                      <Image source={resolveMemberAvatarSource(sup.user)} style={styles.supporterAvatar} />
                      <Text style={styles.supporterName} numberOfLines={1}>
                        {sup.user.name || 'Supporter'}
                      </Text>
                    </>
                  ) : (
                    <>
                      <View style={styles.supporterPlaceholderCircle}>
                        <Icon name="heart" size={16} color="#CBD5E1" />
                      </View>
                      <Text style={styles.supporterName}>Empty</Text>
                    </>
                  )}
                </LinearGradient>
              );
            })}
          </View>
        </LinearGradient>
      </TouchableOpacity>

      {/* Member Room 2-Column Grid */}
      <View style={styles.roomsSection}>
        <Text style={[styles.sectionTitle, { marginBottom: 10, color: '#0F172A' }]}>
          Member Room ({activeRooms.length})
        </Text>
        {activeRooms.length > 0 ? (
          <View style={styles.roomGrid}>
            {activeRooms.map((roomItem, idx) => (
              <TouchableOpacity
                key={roomItem._id || idx}
                activeOpacity={0.88}
                onPress={() => onEnterRoom?.(roomItem)}
                style={styles.roomTile}
              >
                <Image
                  source={
                    roomItem.coverImage
                      ? { uri: roomItem.coverImage }
                      : resolveMemberAvatarSource(roomItem.ownerId)
                  }
                  style={styles.roomTileCover}
                />
                <View style={styles.roomLvlBadge}>
                  <Text style={styles.roomLvlBadgeText}>Lv.{roomItem.ownerId?.level || 1}</Text>
                </View>
                <View style={styles.roomLiveTag}>
                  <Icon name="radio" size={11} color="#FFFFFF" />
                  <Text style={styles.roomLiveTagText}>LIVE</Text>
                </View>
                <Text style={styles.roomTileTitle} numberOfLines={1}>
                  {roomItem.title || `${roomItem.ownerId?.name || 'Member'}'s Room`}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ) : (
          <View style={styles.emptyRoomsCard}>
            <MaterialCommunityIcons name="microphone-outline" size={28} color="#94A3B8" />
            <Text style={styles.emptyRoomsText}>
              No family members are currently on air. Start a voice room to appear here!
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: 24,
  },
  heroCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.45)',
  },
  heroTopActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  heroTopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  heroTopPillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  moreCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  crestCenter: {
    alignItems: 'center',
    marginTop: 6,
  },
  heroFamilyName: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    marginTop: 6,
  },
  heroFamilyId: {
    color: '#E2E8F0',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 2,
  },
  heroBottomPills: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  heroStatBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.35)',
    paddingVertical: 8,
    borderRadius: 12,
  },
  heroStatText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  adminStrip: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  adminChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  adminChipText: {
    color: '#1E293B',
    fontSize: 12.5,
    fontWeight: '700',
  },
  sectionCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionTitle: {
    color: '#0F172A',
    fontSize: 15,
    fontWeight: '800',
  },
  inlineRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  memberCountText: {
    color: '#64748B',
    fontSize: 12.5,
    fontWeight: '700',
  },
  taskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  chestBadge: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  taskStatusText: {
    flex: 1,
    color: '#334155',
    fontSize: 13,
    fontWeight: '600',
  },
  goGreenBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 18,
  },
  goGreenText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  memberPreviewStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  memberPreviewItem: {
    flex: 1,
    alignItems: 'center',
  },
  memberPreviewAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
  },
  memberPreviewName: {
    color: '#1E293B',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 5,
    maxWidth: 72,
  },
  rolePill: {
    marginTop: 3,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  rolePillText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  noticeLineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  noticeLineText: {
    flex: 1,
    color: '#475569',
    fontSize: 13,
  },
  supportInnerBox: {
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  supportTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  supportLvLabel: {
    color: '#78350F',
    fontSize: 13.5,
    fontWeight: '800',
  },
  supportLvPill: {
    backgroundColor: '#991B1B',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 8,
  },
  supportLvPillText: {
    color: '#FDE047',
    fontSize: 10.5,
    fontWeight: '900',
  },
  supportSubLabel: {
    color: '#92400E',
    fontSize: 11,
    marginTop: 4,
    fontWeight: '600',
  },
  totalBonusBox: {
    alignItems: 'flex-end',
    backgroundColor: '#FFF7ED',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FDBA74',
  },
  totalBonusTitle: {
    color: '#9A3412',
    fontSize: 10,
    fontWeight: '700',
  },
  totalBonusNum: {
    color: '#78350F',
    fontSize: 15,
    fontWeight: '900',
  },
  supportBarTrack: {
    height: 7,
    backgroundColor: 'rgba(180, 83, 9, 0.16)',
    borderRadius: 4,
    overflow: 'hidden',
    marginTop: 8,
  },
  supportBarFill: {
    height: '100%',
    backgroundColor: '#F59E0B',
    borderRadius: 4,
  },
  supportNoteText: {
    color: '#78350F',
    fontSize: 11.5,
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  supportersGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  supporterMiniCard: {
    flex: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  supporterAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  supporterPlaceholderCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  supporterName: {
    color: '#1E293B',
    fontSize: 11,
    fontWeight: '700',
    marginTop: 4,
    maxWidth: 80,
  },
  roomsSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  roomGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  roomTile: {
    width: '48.2%',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  roomTileCover: {
    width: '100%',
    height: 128,
    backgroundColor: '#CBD5E1',
  },
  roomLvlBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(16, 185, 129, 0.92)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  roomLvlBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  roomLiveTag: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: 'rgba(225, 29, 72, 0.9)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  roomLiveTagText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '900',
  },
  roomTileTitle: {
    color: '#0F172A',
    fontSize: 12.5,
    fontWeight: '700',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  emptyRoomsCard: {
    alignItems: 'center',
    paddingVertical: 20,
    gap: 6,
  },
  emptyRoomsText: {
    color: '#64748B',
    fontSize: 12.5,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
});
