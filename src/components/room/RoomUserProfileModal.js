import React, { useContext, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Dimensions,
  ScrollView,
  Image,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AvatarWithFrame from '../AvatarWithFrame';
import IdentityDisplayId from '../identity/IdentityDisplayId';
import FamilyTagPill from '../family/FamilyTagPill';
import SvgaView from '../SvgaView';
import { AuthContext } from '../../context/AuthProvider';
import { getUserAvatar } from '../../utils/avatarUtil';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';

const { width } = Dimensions.get('window');

// SVIP Assets
const SVIP4_BADGE = require('../../assets/svip/svip4_badge.png');
const SVIP5_BADGE = require('../../assets/svip/svip5_badge.png');
const SVIP3_TAG = require('../../assets/svip/svip3_tag.png');
const VISCOUNT_BADGE = require('../../assets/king/viscount_badge.png');

// Prestige Medals including Viscount, SVIP 5 Lion, SVIP 4 Tiger Badge and SVIP 3 Wolf Crest
const PRESTIGE_MEDALS = [
  { id: 'king_viscount', label: 'Viscount', isCustomImage: true, image: VISCOUNT_BADGE, colors: ['#A855F7', '#7C3AED'] },
  { id: 'svip5_lion', label: 'SVIP 5 Lion', isCustomImage: true, image: SVIP5_BADGE, colors: ['#F59E0B', '#B45309'] },
  { id: 'svip4_tiger', label: 'SVIP 4 Tiger', isCustomImage: true, image: SVIP4_BADGE, colors: ['#F59E0B', '#B45309'] },
  { id: 'svip3_wolf', label: 'SVIP 3 Wolf', isCustomImage: true, image: SVIP3_TAG, colors: ['#8B5CF6', '#6D28D9'] },
  { id: 'm1', label: 'Heart', icon: 'heart', colors: ['#EF4444', '#DC2626'] },
  { id: 'm2', label: 'Verified', icon: 'shield-check', colors: ['#F59E0B', '#D97706'] },
  { id: 'm3', label: 'Golden Heart', icon: 'heart-multiple', colors: ['#F59E0B', '#B45309'] },
  { id: 'm4', label: 'Chalice', icon: 'trophy', colors: ['#D97706', '#92400E'] },
  { id: 'm5', label: '30-Day', icon: 'shield-star', colors: ['#10B981', '#059669'] },
  { id: 'm6', label: 'Gift', icon: 'gift', colors: ['#84CC16', '#65A30D'] },
  { id: 'm7', label: 'Crown', icon: 'crown', colors: ['#38BDF8', '#0284C7'] },
  { id: 'm8', label: 'Rose', icon: 'flower', colors: ['#EC4899', '#BE185D'] },
  { id: 'm9', label: 'Shield', icon: 'shield-sun', colors: ['#F59E0B', '#B45309'] },
];

export default function RoomUserProfileModal({
  visible,
  onClose,
  user,
  currentUserId,
  currentUserFrame = null,
  onMention,
  onGift,
  onFollow,
  onReport,
  onLeaveSeat,
  onOpenFullProfile,
  onOpenChat,
  isHostOrAdmin = false,
  isRoomOwner = false,
  isGlobalRoomManager = false,
  canAssignRoomAdmin = false,
  canOfficialModerate = false,
  canAssignCoHost = false,
  canOfficialMute = false,
  canOfficialChatBan = false,
  canOfficialKick = false,
  canOfficialLock = false,
  onAssignCoHost,
  roomOwnerId,
  admins = [],
  seats = [],
  onToggleAdmin,
  onBanChat,
  onKickUser,
  onBanUser,
  canBanUser = false,
  onRemoveFromSeat,
  onToggleSeatLock,
  onMuteSeat,
  onOpenGroup,
  bannedChatUsers = [],
  mutedUsers = [],
  bottomSafePadding = 16,
}) {
  const { user: authUser, equippedFrame } = useContext(AuthContext) || {};
  const [resolvedProfile, setResolvedProfile] = useState(null);
  const targetUserId = String(user?.userId || user?.id || user?._id || '');
  const [isFollowing, setIsFollowing] = useState(false);
  const [currentFollowersCount, setCurrentFollowersCount] = useState(0);
  const [followLoading, setFollowLoading] = useState(false);

  useEffect(() => {
    if (!visible || !targetUserId) {
      setResolvedProfile(null);
      return undefined;
    }

    let current = true;
    setResolvedProfile(null);

    // Record profile visit in background
    apiUtil.post(`/user/visit/${encodeURIComponent(targetUserId)}`).catch(() => {});

    apiUtil.get(`/user/profile/${encodeURIComponent(targetUserId)}`)
      .then((response) => {
        const profile = response.data?.user || response.data?.data?.user || response.data?.data;
        if (current && profile && typeof profile === 'object') {
          setResolvedProfile(profile);
          setIsFollowing(Boolean(profile.isFollowing));
          setCurrentFollowersCount(
            Number(profile.followersCount ?? (Array.isArray(profile.followers) ? profile.followers.length : 0))
          );
        }
      })
      .catch(() => {});

    return () => { current = false; };
  }, [visible, targetUserId]);

  useEffect(() => {
    const initialFollowing = Boolean(resolvedProfile?.isFollowing || user?.isFollowing);
    setIsFollowing(initialFollowing);
    const initialCount = Number(
      resolvedProfile?.followersCount ??
      user?.followersCount ??
      (Array.isArray(user?.followers) ? user.followers.length : 0)
    );
    setCurrentFollowersCount(initialCount);
  }, [user, resolvedProfile]);

  const handleToggleFollow = async () => {
    if (followLoading || !targetUserId) return;
    setFollowLoading(true);
    const nextFollowing = !isFollowing;
    setIsFollowing(nextFollowing);
    setCurrentFollowersCount((prev) => Math.max(0, prev + (nextFollowing ? 1 : -1)));

    try {
      const res = await apiUtil.post(`/user/follow/${encodeURIComponent(targetUserId)}`);
      if (res.data?.success) {
        onFollow && onFollow(nextFollowing);
      }
    } catch (err) {
      setIsFollowing(!nextFollowing);
      setCurrentFollowersCount((prev) => Math.max(0, prev + (nextFollowing ? -1 : 1)));
      AlertService.show('Notice', err?.response?.data?.message || 'Could not update follow status', 'error');
    } finally {
      setFollowLoading(false);
    }
  };

  if (!visible || !user) return null;

  const currentAuthId = String(currentUserId || authUser?.userId || authUser?.id || authUser?._id || '');
  const isSelf = Boolean(
    user?.isCurrentUser ||
    (targetUserId && currentAuthId && targetUserId === currentAuthId)
  );

  const displayData = { ...user, ...(resolvedProfile || {}), effectiveIdentity: resolvedProfile?.effectiveIdentity || user?.effectiveIdentity };
  const targetName = displayData.name || displayData.userName || 'User';
  const targetGender = displayData.gender || '';
  const targetAge = displayData.age ?? null;
  const wealthLevel = displayData.wealthLevel ?? displayData.level ?? 1;
  const charmLevel = displayData.charmLevel ?? displayData.hostLevel ?? 1;
  const targetSvipLevel = Number(displayData.svipLevel ?? displayData.svip ?? (displayData.isSvip ? 1 : 0));
  const targetVipLevel = Number(displayData.vipLevel ?? displayData.vip ?? 0);
  const hasVip = Boolean(displayData.isVip || targetVipLevel > 0);
  const agencyName = displayData.agencyName || displayData.agency?.name || displayData.agencyCode || null;
  const followersCount = currentFollowersCount || displayData.followersCount || 0;
  const userBio = displayData.bio || displayData.about || (isSelf ? 'Adding Information can gain more followers.' : '');

  const targetBadges = Array.isArray(displayData.equippedBadges) && displayData.equippedBadges.length > 0
    ? displayData.equippedBadges
    : Array.isArray(displayData.honors) && displayData.honors.length > 0
    ? displayData.honors
    : Array.isArray(displayData.badges) && displayData.badges.length > 0
    ? displayData.badges
    : [];

  const uniqueId =
    displayData.effectiveIdentity?.customDisplayId ||
    displayData.customDisplayId ||
    displayData.equippedCustomId ||
    displayData.uniqueId ||
    displayData.customId ||
    resolvedProfile?.customDisplayId ||
    resolvedProfile?.equippedCustomId ||
    resolvedProfile?.uniqueId ||
    user?.customDisplayId ||
    user?.equippedCustomId ||
    user?.uniqueId ||
    null;
  const hasUniqueId = Boolean(uniqueId && String(uniqueId).trim());
  const displayId = uniqueId || displayData.displayId || displayData.customDisplayId || targetUserId || '—';
  const rawUniqueBadgeUrl =
    displayData.uniqueIdBadge?.badgeIconUrl ||
    displayData.uniqueIdBadge?.badgeUrl ||
    displayData.badgeIconUrl ||
    displayData.effectiveIdentity?.uniqueIdBadge?.badgeIconUrl ||
    resolvedProfile?.uniqueIdBadge?.badgeIconUrl ||
    resolvedProfile?.badgeIconUrl ||
    user?.uniqueIdBadge?.badgeIconUrl ||
    null;
  const uniqueIdBadgeUrl =
    rawUniqueBadgeUrl && !/frame/i.test(String(rawUniqueBadgeUrl)) ? rawUniqueBadgeUrl : null;
  const uniqueIdBadgeText =
    displayData.uniqueIdBadge?.badgeName ||
    resolvedProfile?.uniqueIdBadge?.badgeName ||
    (hasUniqueId ? 'VIP' : 'ID');

  // Room roles
  const targetUserAllIds = [
    targetUserId,
    user?.userId,
    user?.id,
    user?._id,
    resolvedProfile?.userId,
    resolvedProfile?.id,
    resolvedProfile?._id,
  ].filter(Boolean).map(String);
  const ownerIdStr = String(roomOwnerId || '');
  const isTargetOwner = Boolean(ownerIdStr && targetUserAllIds.includes(ownerIdStr));
  const isTargetAdmin = admins.some((admId) => targetUserAllIds.includes(String(admId)));
  const isTargetChatBanned = bannedChatUsers.some((id) => targetUserAllIds.includes(String(id)));

  // Seat
  const targetSeat = seats.find((s) => {
    if (!s || !s.user) return false;
    const sIds = [s.user.userId, s.user._id, s.user.id].filter(Boolean).map(String);
    return sIds.some((sid) => targetUserAllIds.includes(sid));
  });
  const isTargetMuted = Boolean(
    targetSeat?.isMuted ||
    mutedUsers.some((id) => targetUserAllIds.includes(String(id)))
  );

  const hasOfficialBanUserPower = Boolean(
    canBanUser ||
    canOfficialModerate ||
    canOfficialMute ||
    canOfficialChatBan ||
    canOfficialKick ||
    canOfficialLock ||
    isGlobalRoomManager
  );
  const hasOfficialAssignAdminPower = Boolean(
    isRoomOwner ||
    isGlobalRoomManager ||
    canAssignRoomAdmin ||
    authUser?.officialPowers?.isFullPower ||
    (authUser?.officialPowers?.roomScope !== 'selected' && authUser?.officialPowers?.canAssignRoomAdmin)
  );
  const hasOfficialModOverride = Boolean(
    isGlobalRoomManager ||
    canOfficialModerate ||
    canOfficialMute ||
    canOfficialChatBan ||
    canOfficialKick ||
    canOfficialLock ||
    canAssignRoomAdmin
  );
  const allowDestructiveAgainstTarget = Boolean(!isTargetOwner || hasOfficialModOverride);
  // canModerate is true when current user is room owner, host, admin, or official power holder, and NOT viewing themselves
  const canModerate = !isSelf && (isRoomOwner || isHostOrAdmin || isGlobalRoomManager || hasOfficialBanUserPower || hasOfficialAssignAdminPower || canAssignCoHost);

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />

        {/* Bottom Sheet Card matching Screenshots 1, 2, 3 & media_1792863692214.png */}
        <View style={styles.sheetWrapper}>
          <View style={[styles.bottomSheetCard, { paddingBottom: Math.max(bottomSafePadding, 20) }]}>
            {/* Top Report Button (Only shown when not self) */}
            {!isSelf && (
              <TouchableOpacity
                style={styles.topReportBtn}
                onPress={() => {
                  onClose();
                  onReport && onReport(user);
                }}
                activeOpacity={0.7}
              >
                <MaterialCommunityIcons name="alert-outline" size={20} color="#94A3B8" />
                <Text style={styles.topReportText}>Report</Text>
              </TouchableOpacity>
            )}

            <View style={styles.profileContentContainer}>
              {/* Spacer so content starts cleanly below the floating avatar */}
              <View style={styles.avatarFloatingSpacer} />

              {/* 2. User Name + Gender Badge */}
              <View style={styles.nameRow}>
              <Text style={styles.userName} numberOfLines={1}>
                {targetName}
              </Text>

              {/* Gender Tag */}
              {targetGender === 'female' ? (
                <View style={styles.genderFemalePill}>
                  <Text style={styles.genderText}>♀ {targetAge || ''}</Text>
                </View>
              ) : targetGender === 'male' ? (
                <View style={styles.genderMaleCircle}>
                  <Text style={styles.genderMaleIcon}>♂ {targetAge || ''}</Text>
                </View>
              ) : null}
            </View>

            {/* 3. Badges Row: Wealth Level, Charm Level, VIP/SVIP, Agency, Admin/Owner */}
            <View style={styles.badgesRow}>
              {/* Wealth Level Pill */}
              <View style={styles.levelBronzePill}>
                <MaterialCommunityIcons name="star-four-points" size={11} color="#FFF" style={{ marginRight: 2 }} />
                <Text style={styles.levelText}>Lv.{wealthLevel}</Text>
              </View>

              {/* Charm Level Pill */}
              <View style={styles.levelSilverPill}>
                <MaterialCommunityIcons name="star" size={11} color="#CBD5E1" style={{ marginRight: 2 }} />
                <Text style={styles.levelText}>Lv.{charmLevel}</Text>
              </View>

              {/* VIP / SVIP badge */}
              {targetSvipLevel > 0 ? (
                targetSvipLevel === 3 ? (
                  <View style={styles.modalSvip3Wrap}>
                    <Image source={SVIP3_TAG} style={styles.modalSvip3Tag} resizeMode="contain" />
                  </View>
                ) : targetSvipLevel === 4 ? (
                  <View style={styles.modalSvip4TigerWrap}>
                    <Image source={SVIP4_BADGE} style={styles.modalTigerBadgeImg} resizeMode="contain" />
                    <Text style={styles.modalSvip4Text}>SVIP 4</Text>
                  </View>
                ) : targetSvipLevel === 5 ? (
                  <View style={styles.modalSvip4TigerWrap}>
                    <Image source={SVIP5_BADGE} style={styles.modalTigerBadgeImg} resizeMode="contain" />
                    <Text style={styles.modalSvip4Text}>SVIP 5</Text>
                  </View>
                ) : (
                  <LinearGradient
                    colors={['#7C3AED', '#A855F7']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={styles.modalSvipGeneralPill}
                  >
                    <Text style={styles.modalSvipGeneralText}>👑 SVIP {targetSvipLevel}</Text>
                  </LinearGradient>
                )
              ) : hasVip ? (
                <View style={styles.vipPill}>
                  <Text style={styles.vipText}>{targetVipLevel > 0 ? `VIP ${targetVipLevel}` : 'VIP'}</Text>
                </View>
              ) : null}

              {/* Family Tag if user belongs to a family */}
              <FamilyTagPill user={displayData} />

              {/* Agency Tag if user belongs to an agency */}
              {Boolean(agencyName) && (
                <View style={styles.agencyPill}>
                  <Text style={styles.agencyText}>{agencyName}</Text>
                </View>
              )}

              {/* Admin or Owner Badge */}
              {isTargetOwner && (
                <View style={styles.ownerBadgePill}>
                  <Text style={styles.roleBadgeText}>Owner</Text>
                </View>
              )}
              {isTargetAdmin && !isTargetOwner && (
                <View style={styles.adminBadgePill}>
                  <Text style={styles.roleBadgeText}>Admin</Text>
                </View>
              )}

              {/* Official Designation Tag */}
              {(() => {
                const role = String(displayData.role || resolvedProfile?.role || '').toLowerCase();
                if (role === 'owner') {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#F59E0B' }]}>
                      <Text style={styles.roleBadgeText}>👑 Owner</Text>
                    </View>
                  );
                }
                if (role === 'operator') {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#3B82F6' }]}>
                      <Text style={styles.roleBadgeText}>⚙️ Operator</Text>
                    </View>
                  );
                }
                if (role === 'countrymanager' || role === 'country-manager') {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#10B981' }]}>
                      <Text style={styles.roleBadgeText}>🌐 Country Mgr</Text>
                    </View>
                  );
                }
                if (role === 'statemanager' || role === 'state-manager') {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#8B5CF6' }]}>
                      <Text style={styles.roleBadgeText}>🏛️ State Mgr</Text>
                    </View>
                  );
                }
                if (role === 'official') {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#EC4899' }]}>
                      <Text style={styles.roleBadgeText}>⚡ Official</Text>
                    </View>
                  );
                }
                if (
                  role === 'admin' ||
                  role === 'superadmin' ||
                  displayData.isGlobalRoomManager ||
                  resolvedProfile?.isGlobalRoomManager ||
                  displayData.isStaff ||
                  resolvedProfile?.isStaff
                ) {
                  return (
                    <View style={[styles.ownerBadgePill, { backgroundColor: '#DC2626' }]}>
                      <Text style={styles.roleBadgeText}>🛡️ Staff</Text>
                    </View>
                  );
                }
                return null;
              })()}

              {/* Equipped Tag (Animation File / Theme Asset .svga, .gif, .webp, .png, or Text Pill) */}
              {(() => {
                const tagAsset = displayData.equippedTagAsset || resolvedProfile?.equippedTagAsset || user?.equippedTagAsset || null;
                const tagMedia = tagAsset?.animationUrl || tagAsset?.imageUrl || displayData.equippedTagAnimation || resolvedProfile?.equippedTagAnimation || null;
                const tagName = displayData.equippedTag || resolvedProfile?.equippedTag || tagAsset?.name || displayData.equippedEntryTag || resolvedProfile?.equippedEntryTag || null;
                const isTagSvga = Boolean(tagMedia && /\.svga(?:[?#]|$)/i.test(tagMedia));

                if (!tagMedia && !tagName) return null;

                return (
                  <View style={{ marginHorizontal: 2 }}>
                    {tagMedia ? (
                      isTagSvga ? (
                        <SvgaView source={tagMedia} style={{ width: 88, height: 26 }} resizeMode="contain" />
                      ) : (
                        <Image source={{ uri: tagMedia }} style={{ width: 88, height: 26 }} resizeMode="contain" />
                      )
                    ) : (
                      <View style={[styles.agencyPill, { backgroundColor: 'rgba(245, 158, 11, 0.2)', borderColor: 'rgba(245, 158, 11, 0.4)' }]}>
                        <Text style={[styles.agencyText, { color: '#F59E0B' }]}>
                          {tagName}
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })()}

              {/* Equipped Badge (Icon or image) */}
              {Boolean(
                displayData.equippedBadge ||
                resolvedProfile?.equippedBadge ||
                displayData.equippedBadgeAsset?.imageUrl ||
                resolvedProfile?.equippedBadgeAsset?.imageUrl
              ) && (
                <View style={[styles.agencyPill, { backgroundColor: 'rgba(139, 92, 246, 0.2)', borderColor: 'rgba(139, 92, 246, 0.4)' }]}>
                  {(displayData.equippedBadgeAsset?.imageUrl || resolvedProfile?.equippedBadgeAsset?.imageUrl) ? (
                    <Image
                      source={{ uri: displayData.equippedBadgeAsset?.imageUrl || resolvedProfile?.equippedBadgeAsset?.imageUrl }}
                      style={{ width: 14, height: 14, marginRight: 3 }}
                      resizeMode="contain"
                    />
                  ) : null}
                  <Text style={[styles.agencyText, { color: '#C084FC' }]}>
                    {typeof (displayData.equippedBadge || resolvedProfile?.equippedBadge) === 'string'
                      ? (displayData.equippedBadge || resolvedProfile?.equippedBadge)
                      : (displayData.equippedBadge?.name || resolvedProfile?.equippedBadge?.name || 'Badge')}
                  </Text>
                </View>
              )}
            </View>

            {/* 4. Prestigious Medals Row (Shown whenever user has badges/medals) */}
            {targetBadges && targetBadges.length > 0 && (
              <View style={styles.medalsShelfContainer}>
                <View style={styles.medalsScroll}>
                  {targetBadges.map((badge, idx) => {
                    const icon = badge.icon || badge.badgeIcon || badge.imageUrl;
                    const isUrl = typeof icon === 'string' && (icon.startsWith('http') || icon.startsWith('/'));
                    return (
                      <View key={badge.id || badge._id || idx} style={styles.medalItemWrap}>
                        <LinearGradient
                          colors={badge.colors || ['#F59E0B', '#D97706']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 1 }}
                          style={styles.medalCircle}
                        >
                          {isUrl ? (
                            <Image source={{ uri: icon }} style={styles.medalCustomImg} resizeMode="contain" />
                          ) : (
                            <MaterialCommunityIcons name={badge.icon || 'shield-check'} size={15} color="#FFFFFF" />
                          )}
                        </LinearGradient>
                      </View>
                    );
                  })}
                </View>
              </View>
            )}

            {/* 5. YARO ID / Unique ID with SVGA Badge & Followers Row */}
            <View style={styles.idFollowersRow}>
              <IdentityDisplayId
                userId={displayData.userId || targetUserId}
                customDisplayId={hasUniqueId ? uniqueId : null}
                officialDisplayId={displayData.officialDisplayId || (displayData.isOfficial || displayData.effectiveIdentity?.isOfficial ? displayData.displayId || displayData.effectiveIdentity?.displayId : null)}
                isOfficial={Boolean(displayData.isOfficial || displayData.effectiveIdentity?.isOfficial)}
                badgeUrl={uniqueIdBadgeUrl}
                badgeText={uniqueIdBadgeText}
                showBadge={true}
                showCopy={true}
                showPrefix={!hasUniqueId && !displayData.isOfficial}
                prefix="YARO ID : "
                fontSize={12}
                style={styles.identityDisplayWrap}
              />
              <View style={styles.greenFollowersBadge}>
                <MaterialCommunityIcons name="account-group" size={13} color="#FFFFFF" style={{ marginRight: 4 }} />
                <Text style={styles.followersBadgeText}>{formatCompactBalance(followersCount)} Followers</Text>
              </View>
            </View>

            {/* 6. Bio Text (Screenshots 1, 2, 3) */}
            {!!userBio && (
              <Text style={styles.bioText} numberOfLines={2}>
                {userBio}
              </Text>
            )}

            {/* ------------------------------------------------------------- */}
            {/* CASE A: User is looking at THEMSELVES (Screenshot 1) */}
            {/* ------------------------------------------------------------- */}
            {isSelf && (
              <View style={styles.selfActionRow}>
                {/* Profile Button */}
                <TouchableOpacity
                  style={styles.actionColBtn}
                  onPress={() => {
                    onClose();
                    onOpenFullProfile && onOpenFullProfile(user);
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.selfIconCircle}>
                    <MaterialCommunityIcons name="account" size={32} color="#0EA5E9" />
                  </View>
                  <Text style={styles.actionColLabel}>Profile</Text>
                </TouchableOpacity>

                {/* Leave the seat Button */}
                <TouchableOpacity
                  style={styles.actionColBtn}
                  onPress={() => {
                    onClose();
                    onLeaveSeat && onLeaveSeat();
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.selfIconCircle}>
                    <MaterialCommunityIcons name="seat-passenger" size={32} color="#EAB308" />
                  </View>
                  <Text style={styles.actionColLabel}>Leave the seat</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* ------------------------------------------------------------- */}
            {/* CASE B: User is GUEST viewing ANOTHER USER (Screenshot 2) */}
            {/* ------------------------------------------------------------- */}
            {!isSelf && !canModerate && (
              <>
                <View style={styles.actionButtonsRow}>
                  {/* Profile */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onOpenFullProfile && onOpenFullProfile(user);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="account" size={28} color="#0EA5E9" />
                    </View>
                    <Text style={styles.actionColLabel}>Profile</Text>
                  </TouchableOpacity>

                  {/* Chat */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onOpenChat && onOpenChat(user);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="chat" size={28} color="#A855F7" />
                    </View>
                    <Text style={styles.actionColLabel}>Chat</Text>
                  </TouchableOpacity>

                  {/* Mute Mic */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onMuteSeat && onMuteSeat(user);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons
                        name={isTargetMuted ? 'volume-high' : 'volume-mute'}
                        size={28}
                        color="#F97316"
                      />
                    </View>
                    <Text style={styles.actionColLabel}>{isTargetMuted ? 'Unmute' : 'Mute Mic'}</Text>
                  </TouchableOpacity>

                  {/* Mention */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onMention && onMention(targetName);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="at" size={28} color="#EAB308" />
                    </View>
                    <Text style={styles.actionColLabel}>Mention</Text>
                  </TouchableOpacity>
                </View>

                {/* Bottom Row: Follow (white with yellow border) & Send Gifts (golden yellow) */}
                <View style={styles.bottomButtonsRow}>
                  <TouchableOpacity
                    style={[styles.followOutlineBtn, isFollowing && styles.followingBtn]}
                    onPress={handleToggleFollow}
                    disabled={followLoading}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
                      {isFollowing ? (displayData.isMutual ? 'Unfollow' : 'Following') : 'Follow'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.sendGiftSolidBtn}
                    onPress={() => {
                      onClose();
                      onGift && onGift(user);
                    }}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#FACC15', '#F59E0B']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.sendGiftGrad}
                    >
                      <Text style={styles.sendGiftText}>Send Gifts</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </>
            )}

            {/* ------------------------------------------------------------- */}
            {/* CASE C: User is HOST / ADMIN viewing ANOTHER USER (Screenshot 3) */}
            {/* ------------------------------------------------------------- */}
            {!isSelf && canModerate && (
              <>
                {/* Row 1: Profile | Chat | Mention (3 items) */}
                <View style={[styles.actionButtonsRow, { justifyContent: 'space-around', paddingHorizontal: 20 }]}>
                  {/* Profile */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onOpenFullProfile && onOpenFullProfile(user);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="account" size={28} color="#0EA5E9" />
                    </View>
                    <Text style={styles.actionColLabel}>Profile</Text>
                  </TouchableOpacity>

                  {/* Chat */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onOpenChat && onOpenChat(user);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="chat" size={28} color="#A855F7" />
                    </View>
                    <Text style={styles.actionColLabel}>Chat</Text>
                  </TouchableOpacity>

                  {/* Mention */}
                  <TouchableOpacity
                    style={styles.actionColBtn}
                    onPress={() => {
                      onClose();
                      onMention && onMention(targetName);
                    }}
                    activeOpacity={0.75}
                  >
                    <View style={styles.selfIconCircle}>
                      <MaterialCommunityIcons name="at" size={28} color="#EAB308" />
                    </View>
                    <Text style={styles.actionColLabel}>Mention</Text>
                  </TouchableOpacity>
                </View>

                {/* Moderation Grid matching Screenshot 3 */}
                <View style={styles.moderationGrid}>
                  {/* Row 1: Lock | Mute | Ban Chat | Kick */}
                  {allowDestructiveAgainstTarget && (
                    <View style={styles.moderationRow}>
                      {/* Lock */}
                      {(isRoomOwner || isHostOrAdmin || isGlobalRoomManager || canOfficialLock) && (
                        <TouchableOpacity
                          style={styles.moderationItem}
                          onPress={() => targetSeat && onToggleSeatLock && onToggleSeatLock(targetSeat.seatIndex)}
                          activeOpacity={0.7}
                        >
                          <MaterialCommunityIcons
                            name={targetSeat?.isLocked ? 'lock' : 'lock-outline'}
                            size={28}
                            color="#64748B"
                          />
                          <Text style={styles.moderationLabel}>
                            {targetSeat?.isLocked ? 'Unlock' : 'Lock'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {/* Mute */}
                      {(isRoomOwner || isHostOrAdmin || isGlobalRoomManager || canOfficialMute) && (
                        <TouchableOpacity
                          style={styles.moderationItem}
                          onPress={() => onMuteSeat && onMuteSeat(user)}
                          activeOpacity={0.7}
                        >
                          <MaterialCommunityIcons
                            name={isTargetMuted ? 'microphone' : 'microphone-off'}
                            size={28}
                            color="#64748B"
                          />
                          <Text style={styles.moderationLabel}>
                            {isTargetMuted ? 'Unmute' : 'Mute'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {/* Ban Chat */}
                      {(isRoomOwner || isHostOrAdmin || isGlobalRoomManager || canOfficialChatBan || canOfficialMute) && (
                        <TouchableOpacity
                          style={styles.moderationItem}
                          onPress={() => onBanChat && onBanChat(user)}
                          activeOpacity={0.7}
                        >
                          <MaterialCommunityIcons
                            name={isTargetChatBanned ? 'comment-text-outline' : 'comment-off-outline'}
                            size={28}
                            color="#64748B"
                          />
                          <Text style={styles.moderationLabel}>
                            {isTargetChatBanned ? 'Unban Chat' : 'Ban Chat'}
                          </Text>
                        </TouchableOpacity>
                      )}

                      {/* Kick */}
                      {(isRoomOwner || isHostOrAdmin || isGlobalRoomManager || canOfficialKick) && (
                        <TouchableOpacity
                          style={styles.moderationItem}
                          onPress={() => {
                            onClose();
                            onKickUser && onKickUser(user);
                          }}
                          activeOpacity={0.7}
                        >
                          <MaterialCommunityIcons name="logout-variant" size={28} color="#64748B" />
                          <Text style={styles.moderationLabel}>Kick</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  )}

                  {/* Row 2: Remove | Co-Host | Fan Club | Admin */}
                  <View style={styles.moderationRow}>
                    {/* Remove from seat */}
                    {allowDestructiveAgainstTarget && (isRoomOwner || isHostOrAdmin || isGlobalRoomManager || canOfficialKick) && (
                      <TouchableOpacity
                        style={styles.moderationItem}
                        onPress={() => {
                          onClose();
                          onRemoveFromSeat && onRemoveFromSeat(user);
                        }}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons name="seat-passenger" size={28} color="#64748B" />
                        <Text style={styles.moderationLabel}>Remove</Text>
                      </TouchableOpacity>
                    )}

                    {/* Co-Host Seat Assign / Remove */}
                    {(canAssignCoHost || isRoomOwner || isGlobalRoomManager) && onAssignCoHost && (
                      <TouchableOpacity
                        style={styles.moderationItem}
                        onPress={() => {
                          onClose();
                          onAssignCoHost(user);
                        }}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons
                          name={targetSeat?.seatIndex === 1 ? 'account-heart' : 'account-heart-outline'}
                          size={28}
                          color="#EC4899"
                        />
                        <Text style={styles.moderationLabel}>
                          {targetSeat?.seatIndex === 1 ? 'Off Co-Host' : 'Co-Host'}
                        </Text>
                      </TouchableOpacity>
                    )}

                    {/* Fan Club */}
                    <TouchableOpacity
                      style={styles.moderationItem}
                      onPress={() => {
                        onClose();
                        onOpenGroup && onOpenGroup();
                      }}
                      activeOpacity={0.7}
                    >
                      <MaterialCommunityIcons name="account-group-outline" size={28} color="#64748B" />
                      <Text style={styles.moderationLabel}>Fan Club</Text>
                    </TouchableOpacity>

                    {/* Admin Toggle - Room Owner or Official Room Admin Appoint Power */}
                    {(hasOfficialAssignAdminPower && !isTargetOwner) && (
                      <TouchableOpacity
                        style={styles.moderationItem}
                        onPress={() => onToggleAdmin && onToggleAdmin(user)}
                        activeOpacity={0.7}
                      >
                        <MaterialCommunityIcons
                          name={isTargetAdmin ? 'account-minus-outline' : 'account-plus-outline'}
                          size={28}
                          color="#64748B"
                        />
                        <Text style={styles.moderationLabel}>
                          {isTargetAdmin ? 'Remove Admin' : 'Admin'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>

                {/* Bottom Row: Follow & Send Gifts */}
                <View style={styles.bottomButtonsRow}>
                  <TouchableOpacity
                    style={[styles.followOutlineBtn, isFollowing && styles.followingBtn]}
                    onPress={handleToggleFollow}
                    disabled={followLoading}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.followBtnText, isFollowing && styles.followingBtnText]}>
                      {isFollowing ? (displayData.isMutual ? 'Unfollow' : 'Following') : 'Follow'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.sendGiftSolidBtn}
                    onPress={() => {
                      onClose();
                      onGift && onGift(user);
                    }}
                    activeOpacity={0.85}
                  >
                    <LinearGradient
                      colors={['#FACC15', '#F59E0B']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 0 }}
                      style={styles.sendGiftGrad}
                    >
                      <Text style={styles.sendGiftText}>Send Gifts</Text>
                    </LinearGradient>
                  </TouchableOpacity>
                </View>
              </>
            )}
          </View>
        </View>

          {/* Floating Avatar centered on card's top edge (50% outside above card, 50% inside) matching media_1792863692214.png */}
          <View style={styles.floatingAvatarWrap} pointerEvents="box-none">
            <TouchableOpacity
              activeOpacity={0.9}
              onPress={() => {
                onClose();
                onOpenFullProfile && onOpenFullProfile(isSelf ? (authUser || user) : user);
              }}
            >
              <AvatarWithFrame
                user={isSelf ? (authUser || user) : user}
                frame={
                  (isSelf
                    ? (authUser?.equippedFrameAsset || authUser?.equippedFrame || equippedFrame || currentUserFrame)
                    : (user?.equippedFrameAsset || user?.equippedFrame)) || null
                }
                size={84}
                showOnlineDot={false}
              />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  sheetWrapper: {
    width: '100%',
    position: 'relative',
  },
  bottomSheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 16,
    maxHeight: '92%',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 14,
    elevation: 20,
    overflow: 'visible',
  },
  floatingAvatarWrap: {
    position: 'absolute',
    top: -42,
    left: 0,
    right: 0,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 99,
    elevation: 25,
  },
  avatarFloatingSpacer: {
    height: 48,
  },
  topReportBtn: {
    position: 'absolute',
    top: 14,
    right: 18,
    alignItems: 'center',
    zIndex: 10,
  },
  topReportText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    marginTop: 1,
  },
  profileContentScroll: {
    width: '100%',
  },
  profileContentContainer: {
    width: '100%',
    alignItems: 'center',
    paddingBottom: 10,
  },
  idPillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  uniqueIdBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
    marginRight: 6,
  },
  uniqueIdBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  uniqueIdValText: {
    color: '#B45309',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
    maxWidth: '85%',
  },
  userName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#1E293B',
    marginRight: 6,
  },
  genderMaleCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genderMaleIcon: {
    fontSize: 13,
    color: '#0284C7',
    fontWeight: '900',
  },
  genderFemalePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FCE7F3',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  genderText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DB2777',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 10,
    flexWrap: 'wrap',
  },
  levelBronzePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#9A5B28',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  levelSilverPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#64748B',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  levelText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  vipPill: {
    backgroundColor: '#334155',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  vipText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FACC15',
  },
  modalSvip3Wrap: {
    height: 20,
    justifyContent: 'center',
  },
  modalSvip3Tag: {
    width: 65,
    height: 20,
  },
  modalSvip4TigerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 10,
    gap: 3,
  },
  modalTigerBadgeImg: {
    width: 16,
    height: 16,
  },
  modalSvip4Text: {
    fontSize: 10,
    fontWeight: '900',
    color: '#FDE047',
  },
  modalSvipGeneralPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  modalSvipGeneralText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  medalCustomImg: {
    width: 22,
    height: 22,
  },
  agencyPill: {
    backgroundColor: '#0F172A',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  agencyText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#38BDF8',
  },
  ownerBadgePill: {
    backgroundColor: '#F97316',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  adminBadgePill: {
    backgroundColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  roleBadgeText: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  medalsShelfContainer: {
    width: '100%',
    marginVertical: 4,
  },
  medalsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  medalItemWrap: {
    marginHorizontal: 3,
  },
  medalCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  idFollowersRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 6,
    gap: 8,
    flexWrap: 'wrap',
  },
  identityDisplayWrap: {
    flexShrink: 1,
    minWidth: 0,
  },
  mazaIdText: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
  },
  greenFollowersBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#10B981',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  followersBadgeText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  bioText: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 16,
    paddingHorizontal: 16,
    lineHeight: 18,
  },
  // Self actions (Screenshot 1)
  selfActionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    width: '100%',
    paddingHorizontal: 30,
    paddingVertical: 14,
  },
  actionColBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 70,
  },
  selfIconCircle: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  actionColLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
  },
  // Guest / Another user 4 action buttons (Screenshot 2)
  actionButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 12,
    marginVertical: 10,
  },
  // Moderation Grid (Screenshot 3)
  moderationGrid: {
    width: '100%',
    paddingHorizontal: 10,
    marginVertical: 12,
  },
  moderationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    marginVertical: 8,
  },
  moderationItem: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 68,
  },
  moderationLabel: {
    fontSize: 12,
    color: '#475569',
    marginTop: 4,
    fontWeight: '600',
    textAlign: 'center',
  },
  // Bottom Buttons: Follow & Send Gifts
  bottomButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    paddingHorizontal: 10,
    marginTop: 14,
    gap: 12,
  },
  followOutlineBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  followingBtn: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
  },
  followBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#F59E0B',
  },
  followingBtnText: {
    color: '#D97706',
  },
  sendGiftSolidBtn: {
    flex: 1.2,
    height: 46,
    borderRadius: 23,
    overflow: 'hidden',
  },
  sendGiftGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendGiftText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.3,
  },
});
