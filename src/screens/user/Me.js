import { buildProfileShare } from '../../utils/shareLinks';
import UniversalShareModal from '../../components/share/UniversalShareModal';
import React, { useContext, useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Dimensions,
  Clipboard,
  Alert,
  StatusBar,
  Share,
  Image,
  ImageBackground,
  Linking,
} from 'react-native';

const meDiamondCardBg = require('../../assets/card/me_diamond_card_bg.png');
const meBeansCardBg = require('../../assets/card/me_beans_card_bg.png');
import { useNavigation, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset, getTabScreenBottomPadding } from '../../utils/safeAreaUtils';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AuthContext } from '../../context/AuthProvider';
import { AlertService } from '../../utils/AlertService';
import { useTranslation } from 'react-i18next';
import LinearGradient from 'react-native-linear-gradient';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import DeviceInfo from 'react-native-device-info';
import { apiUtil } from '../../utils/apiUtil';
import AvatarWithFrame from '../../components/AvatarWithFrame';
import IdentityDisplayId from '../../components/identity/IdentityDisplayId';
import SvgaView from '../../components/SvgaView';
import { formatCompactBalance } from '../../utils/numberUtil';

const { width } = Dimensions.get('window');

export default function MeScreen() {
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomTabBarPadding = getTabScreenBottomPadding(insets.bottom);
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const { t } = useTranslation();
  const { user, fetchUserProfile, logout, loading, equippedFrame } = useContext(AuthContext);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [powerAccess, setPowerAccess] = useState(false);
  const [appConfig, setAppConfig] = useState({
    isFamilyEnabled: true,
    isCpEnabled: true,
    isInviteEarnEnabled: false,
    isOfflineCoinEnabled: true,
  });

  const lastFocusSyncRef = React.useRef({ profile: 0, config: 0, powers: 0 });

  const checkPowerManageAccess = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && now - lastFocusSyncRef.current.powers < 15000) return;
    lastFocusSyncRef.current.powers = now;
    try {
      const res = await apiUtil.get('/official-powers/my');
      const next = Boolean(res?.data?.data?.hasAccess);
      setPowerAccess(prev => (prev === next ? prev : next));
    } catch (_err) {
      // fallback to local flags
    }
  }, []);

  useEffect(() => {
    checkPowerManageAccess();
  }, [checkPowerManageAccess, user?.userId, user?.officialPowers, user?.isGlobalRoomManager]);

  const hasPowerManageAccess = Boolean(
    powerAccess ||
    user?.isGlobalRoomManager ||
    user?.officialPowers?.isFullPower ||
    user?.officialPowers?.isGlobalRoomManager ||
    user?.officialPowers?.canBanRoom ||
    user?.officialPowers?.canBanUser ||
    user?.officialPowers?.canBanDevice ||
    user?.officialPowers?.canManageAdmins ||
    user?.officialPowers?.canGhostEntry ||
    user?.officialPowers?.canBypassRoomLock ||
    user?.officialPowers?.canKickAnyUser ||
    user?.officialPowers?.canMuteAnyUser ||
    user?.officialPowers?.canLockAnySeat ||
    user?.officialPowers?.canGrantAssets ||
    user?.officialPowers?.canManageVip
  );
  const identity = user?.effectiveIdentity || {};
  const displayId = user?.displayId || identity.displayId || user?.equippedCustomId || user?.userId || user?._id?.slice(-8) || '---';
  const idBadgeUrl = user?.uniqueIdBadge?.badgeIconUrl || identity.uniqueIdBadge?.badgeIconUrl ||
    user?.officialBadge?.badgeUrl || identity.officialBadge?.badgeUrl || null;
  const isOfficialId = Boolean(user?.isOfficial || identity.isOfficial);

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current.profile < 15000) return undefined;
      lastFocusSyncRef.current.profile = now;
      fetchUserProfile();
      return undefined;
    }, [fetchUserProfile])
  );

  const handleCopyId = () => {
    if (displayId) {
      Clipboard.setString(String(displayId));
      AlertService.show('Success', 'ID copied to clipboard!', 'success');
    }
  };

  const [shareModalVisible, setShareModalVisible] = useState(false);

  const handleShareProfile = () => {
    setShareModalVisible(true);
  };

  const handleLogout = async () => {
    setLogoutLoading(true);
    try {
      const token = await AsyncStorage.getItem('accessToken');
      const deviceId = await DeviceInfo.getUniqueId();
      if (token) {
        try {
          await apiUtil.post(
            '/auth/user-logout',
            { deviceId, userFrom: 'app' },
            { headers: { Authorization: `Bearer ${token}` }, timeout: 5000 },
          );
        } catch (apiErr) {
          console.log('Server logout call notice:', apiErr.response?.data || apiErr.message);
        }
      }
      await logout();
      navigation
        .getParent()
        ?.reset({ index: 0, routes: [{ name: 'SignIn' }] });
    } catch (err) {
      console.log('❌ Logout error:', err.message);
      await logout();
      navigation
        .getParent()
        ?.reset({ index: 0, routes: [{ name: 'SignIn' }] });
    } finally {
      setLogoutLoading(false);
    }
  };

  const confirmLogout = () => {
    Alert.alert(
      t('profile.logout') || 'Logout',
      'Are you sure you want to log out of your account?',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Logout', style: 'destructive', onPress: handleLogout },
      ]
    );
  };

  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastFocusSyncRef.current.config < 15000) return undefined;
      lastFocusSyncRef.current.config = now;
      let isMounted = true;
      apiUtil.get('/system-config/public')
        .then(res => {
          if (isMounted && res.data?.data) {
            const d = res.data.data;
            const next = {
              isFamilyEnabled: d.isFamilyEnabled !== undefined ? Boolean(d.isFamilyEnabled) : true,
              isCpEnabled: Boolean(d.isCpEnabled),
              isInviteEarnEnabled: Boolean(d.isInviteEarnEnabled),
              isOfflineCoinEnabled: d.isOfflineCoinEnabled !== undefined ? Boolean(d.isOfflineCoinEnabled) : true,
            };
            setAppConfig(prev =>
              prev.isFamilyEnabled === next.isFamilyEnabled &&
              prev.isCpEnabled === next.isCpEnabled &&
              prev.isInviteEarnEnabled === next.isInviteEarnEnabled &&
              prev.isOfflineCoinEnabled === next.isOfflineCoinEnabled
                ? prev
                : next
            );
          }
        })
        .catch(() => {});
      return () => { isMounted = false; };
    }, [])
  );

  if (loading) {
    return (
      <View style={[styles.screenContainer, { justifyContent: 'center', alignItems: 'center' }]}>
        {isFocused ? <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" animated /> : null}
        <ActivityIndicator size="large" color="#7C3AED" />
        <Text style={styles.loaderText}>Loading profile...</Text>
      </View>
    );
  }

  const isApprovedHost = Boolean(
    user?.isHost ||
    user?.hostStatus === 'approved' ||
    user?.role === 'host' ||
    user?.isApprovedHost ||
    user?.isHostApproved ||
    user?.hostingApproved ||
    user?.hostingStatus === 'approved' ||
    user?.appFeatures?.hostCenter ||
    (user?.hasAppOption && user?.appRole === 'host')
  );
  const hasAgencyPrivilege = Boolean(
    user?.isAgency ||
    user?.role === 'agency' ||
    user?.isAgencyOwner ||
    user?.hasAgency ||
    user?.role === 'owner' ||
    user?.role === 'operator' ||
    user?.appFeatures?.agencyPortal ||
    user?.appFeatures?.agencyDashboard ||
    (user?.hasAppOption && user?.appRole === 'agency')
  );
  const isBdLeader = Boolean(
    user?.isBdLeader ||
    String(user?.role || '').replace(/[-_]/g, '').toLowerCase() === 'bdleader' ||
    (user?.hasAppOption && String(user?.appRole || '').replace(/[-_]/g, '').toLowerCase() === 'bdleader')
  );
  const hasBdPrivilege = Boolean(
    isBdLeader ||
    user?.isBd ||
    user?.role === 'bd' ||
    user?.role === 'bd-leader' ||
    user?.role === 'bdLeader' ||
    user?.isBdLeader ||
    user?.role === 'admin' ||
    user?.role === 'superAdmin' ||
    user?.isBD ||
    user?.appFeatures?.bdCenter ||
    user?.appFeatures?.bdDashboard ||
    (user?.hasAppOption && (user?.appRole === 'bd' || user?.appRole === 'bdLeader' || user?.appRole === 'bd-leader'))
  );
  const hasCoinSellerPrivilege = Boolean(
    user?.isCoinSeller ||
    ['coinseller', 'seller', 'owner'].includes(String(user?.role || '').toLowerCase()) ||
    user?.appFeatures?.coinSeller
  );

  // 4 items in every line (Row 1: Tasks, Fan Club, Level, Apply Hosting)
  const serviceItems = [
    {
      id: 'arEffects', label: 'Effects',
      icon: <View style={[styles.serviceIconCircle, { backgroundColor: '#F3E8FF' }]}><Ionicons name="sparkles-outline" size={26} color="#A855F7" /></View>,
      onPress: () => navigation.navigate('ARFilterStudio'),
    },
    ...((hasBdPrivilege || hasAgencyPrivilege || isApprovedHost || ['owner', 'operator', 'superAdmin', 'admin'].includes(user?.role)) ? [{
      id: 'teamTargets', label: 'Team & Targets', icon: <View style={[styles.serviceIconCircle, { backgroundColor: '#EEF2FF' }]}><MaterialCommunityIcons name="account-group-outline" size={26} color="#4F46E5" /></View>,
      onPress: () => navigation.navigate('TeamDashboard'),
    }] : []),
    ...(appConfig.isFamilyEnabled ? [{
      id: 'family',
      label: user?.family?.name ? `Family (${user.family.badgeText || user.family.name})` : 'Family Guild',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#F3E8FF' }]}>
          <MaterialCommunityIcons name="shield-crown" size={26} color="#7C3AED" />
        </View>
      ),
      onPress: () => navigation.navigate('Family'),
    }] : []),
    ...(appConfig.isCpEnabled ? [{
      id: 'cpSpace',
      label: 'CP Space',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FFE4E6' }]}>
          <MaterialCommunityIcons name="heart-pulse" size={26} color="#E11D48" />
        </View>
      ),
      onPress: () => navigation.navigate('CpSpace'),
    }] : []),
    {
      id: 'tasks',
      label: 'Tasks',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#ECFDF5' }]}>
          <Ionicons name="checkbox-outline" size={26} color="#10B981" />
        </View>
      ),
      onPress: () => navigation.navigate('Tasks'),
    },
    {
      id: 'fanClub',
      label: 'Fan Club',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FDF2F8' }]}>
          <Ionicons name="heart-outline" size={26} color="#EC4899" />
        </View>
      ),
      onPress: () => navigation.navigate('FanClub'),
    },
    {
      id: 'level',
      label: 'My Level',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FFFBEB' }]}>
          <MaterialCommunityIcons name="crown" size={26} color="#F59E0B" />
        </View>
      ),
      onPress: () => navigation.navigate('Level'),
    },
    ...(appConfig.isInviteEarnEnabled ? [{
      id: 'inviteEarn',
      label: 'Invite & Earn',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FEF3C7' }]}>
          <MaterialCommunityIcons name="gift" size={26} color="#D97706" />
        </View>
      ),
      onPress: () => navigation.navigate('InviteEarn'),
    }] : []),
    ...(appConfig.isOfflineCoinEnabled ? [{
      id: 'offlineCoin',
      label: 'Offline Coin',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FEF3C7' }]}>
          <Ionicons name="storefront-outline" size={25} color="#B45309" />
        </View>
      ),
      onPress: () => navigation.navigate('OfflineCoinSellers'),
    }] : []),
    {
      id: 'joinAgency',
      label: 'Join Agency',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#DCFCE7' }]}>
          <MaterialCommunityIcons name="handshake-outline" size={26} color="#00B83E" />
        </View>
      ),
      onPress: () => navigation.navigate('JoinAgency'),
    },
    ...(isApprovedHost
      ? [
          {
            id: 'hostCenter',
            label: 'Host Center',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#ECFDF5' }]}>
                <MaterialCommunityIcons name="account-star" size={26} color="#059669" />
              </View>
            ),
            onPress: () => navigation.navigate('HostCenter'),
          },
          {
            id: 'dataCenter',
            label: 'Data Center',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#EEF2FF' }]}>
                <MaterialIcons name="insights" size={26} color="#4F46E5" />
              </View>
            ),
            onPress: () => navigation.navigate('DataCenter'),
          },
        ]
      : [
          {
            id: 'applyHosting',
            label: 'Apply Hosting',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#FDF2F8' }]}>
                <MaterialCommunityIcons name="microphone-variant" size={26} color="#EC4899" />
              </View>
            ),
            onPress: () => navigation.navigate('HostApply'),
          },
        ]),
    ...(hasAgencyPrivilege
      ? [
          {
            id: 'agencyCenter',
            label: 'Agency Center',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#FAF5FF' }]}>
                <MaterialCommunityIcons name="shield-crown" size={26} color="#7C3AED" />
              </View>
            ),
            onPress: () => navigation.navigate('AgencyCenter'),
          },
          {
            id: 'agency',
            label: 'Agency Hub',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#FAF5FF' }]}>
                <MaterialCommunityIcons name="shield-crown-outline" size={26} color="#7C3AED" />
              </View>
            ),
            onPress: () => navigation.navigate('AgencyDashboard'),
          },
        ]
      : []),
    ...(hasBdPrivilege
      ? [
          {
            id: 'bdCenter',
            label: 'BD Center',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#EEF2FF' }]}>
                <MaterialCommunityIcons name="briefcase-account" size={26} color="#4F46E5" />
              </View>
            ),
            onPress: () => navigation.navigate('BDCenter'),
          },
          {
            id: 'bdPortal',
            label: isBdLeader ? 'BD Leader' : 'BD Portal',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#FEF3C7' }]}>
                <MaterialCommunityIcons name="account-tie" size={26} color="#D97706" />
              </View>
            ),
            onPress: () => navigation.navigate('BDDashboard'),
          },
        ]
      : []),
    ...(hasCoinSellerPrivilege
      ? [
          {
            id: 'coinSeller',
            label: 'Coin Seller',
            icon: (
              <View style={[styles.serviceIconCircle, { backgroundColor: '#FEF3C7' }]}>
                <MaterialCommunityIcons name="hand-coin" size={26} color="#D97706" />
              </View>
            ),
            onPress: () => navigation.navigate('CoinSeller'),
          },
        ]
      : []),
    {
      id: 'verification',
      label: 'Verification',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#EFF6FF' }]}>
          <MaterialIcons name="verified" size={26} color="#2563EB" />
        </View>
      ),
      onPress: () => navigation.navigate('VerificationHub'),
    },
    ...(isApprovedHost ? [{
      id: 'liveActivity',
      label: 'Live Activity',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#F0F9FF' }]}>
          <Ionicons name="id-card" size={26} color="#0284C7" />
        </View>
      ),
      onPress: () => navigation.navigate('IdManage'),
    }] : []),
    {
      id: 'medal',
      label: 'Medal',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FFFBEB' }]}>
          <MaterialCommunityIcons name="medal" size={26} color="#F59E0B" />
        </View>
      ),
      onPress: () => navigation.navigate('Medal'),
    },
    {
      id: 'store',
      label: 'Store',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FDF2F8' }]}>
          <Ionicons name="bag-handle" size={25} color="#EC4899" />
        </View>
      ),
      onPress: () => navigation.navigate('Store'),
    },
    {
      id: 'myItems',
      label: 'My Items',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#F5F3FF' }]}>
          <Ionicons name="cube" size={26} color="#8B5CF6" />
        </View>
      ),
      onPress: () => navigation.navigate('MyItems'),
    },
    {
      id: 'blockedUsers',
      label: 'Blocked Users',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FEF2F2' }]}>
          <MaterialIcons name="block" size={26} color="#EF4444" />
        </View>
      ),
      onPress: () => navigation.navigate('Blacklist'),
    },
    {
      id: 'rules',
      label: 'Rules',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#FFFBEB' }]}>
          <Ionicons name="document-text" size={25} color="#F59E0B" />
        </View>
      ),
      onPress: () => navigation.navigate('Rules'),
    },
    {
      id: 'helpSupport',
      label: 'Help & Support',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#EFF6FF' }]}>
          <Ionicons name="headset" size={25} color="#2563EB" />
        </View>
      ),
      onPress: () => navigation.navigate('HelpAndSupport'),
    },
    {
      id: 'settings',
      label: 'Settings',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#F1F5F9' }]}>
          <Ionicons name="settings-outline" size={24} color="#475569" />
        </View>
      ),
      onPress: () => navigation.navigate('Setting'),
    },
    ...(hasPowerManageAccess ? [{
      id: 'powerManage',
      label: 'Power Manage',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#1E1B4B', borderWidth: 1, borderColor: 'rgba(251, 191, 36, 0.55)' }]}>
          <Ionicons name="shield-checkmark" size={24} color="#FBBF24" />
        </View>
      ),
      onPress: () => navigation.navigate('PowerManage'),
    }] : []),
    {
      id: 'logout',
      label: 'Logout',
      icon: (
        <View style={[styles.serviceIconCircle, { backgroundColor: '#F8FAFC' }]}>
          {logoutLoading ? (
            <ActivityIndicator size="small" color="#64748B" />
          ) : (
            <Ionicons name="log-out-outline" size={26} color="#64748B" />
          )}
        </View>
      ),
      onPress: confirmLogout,
    },
  ];

  return (
    <View style={styles.screenContainer}>
      {isFocused ? <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" animated /> : null}

      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: topSafeInset + 4,
            paddingBottom: bottomTabBarPadding + 20,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Header: Title "Me" + Share button only (Settings icon removed as requested) */}
        <View style={styles.headerBar}>
          <View style={styles.headerSidePlaceholder} />
          <Text style={styles.headerTitle}>Me</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <TouchableOpacity
              style={styles.settingsHeaderBtn}
              onPress={handleShareProfile}
              activeOpacity={0.7}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Ionicons name="share-social-outline" size={20} color="#1E293B" />
            </TouchableOpacity>
          </View>
        </View>

        {/* User Card (Soft Pastel Gradient - Tap navigates to full Profile) */}
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => navigation.navigate('Profile')}
          style={styles.userCardWrapper}
        >
          <LinearGradient
            colors={['#F3E8FF', '#EFF6FF', '#FCE7F3']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.userCardGradient}
          >
            {/* Avatar Section with Frame */}
            <View style={styles.avatarSection}>
              <AvatarWithFrame
                user={user}
                frame={
                  user?.equippedFrameAsset ||
                  equippedFrame ||
                  user?.equippedFrame ||
                  (Number(user?.svipLevel || user?.svip || user?.vipLevel || user?.vip || 0) > 0
                    ? `vip_frame_${Math.min(Math.max(Number(user?.svipLevel || user?.svip || user?.vipLevel || user?.vip), 1), 5)}`
                    : null)
                }
                size={78}
                showOnlineDot={true}
                isOnline={true}
              />
            </View>

            {/* Info Section */}
            <View style={styles.userInfoSection}>
              <View style={styles.nameRow}>
                <Text style={styles.userNameText} numberOfLines={1}>
                  {user?.name || 'Yaro User'}
                </Text>
                {user?.isVerified && (
                  <MaterialIcons
                    name="verified"
                    size={18}
                    color="#2563EB"
                    style={{ marginLeft: 6 }}
                  />
                )}
                {/* Wealth Level */}
                <TouchableOpacity
                  onPress={() => navigation.navigate('Level', { initialTab: 'wealth' })}
                  style={[styles.levelBadgeMini, { backgroundColor: '#F59E0B' }]}
                  activeOpacity={0.8}
                >
                  <Text style={styles.levelBadgeMiniText}>Lv.{user?.wealthLevel ?? user?.level ?? '—'}</Text>
                </TouchableOpacity>
                {/* Charm Level */}
                <TouchableOpacity
                  onPress={() => navigation.navigate('Level', { initialTab: 'charm' })}
                  style={[styles.levelBadgeMini, { backgroundColor: '#EC4899' }]}
                  activeOpacity={0.8}
                >
                  <Text style={styles.levelBadgeMiniText}>🌸 Lv.{user?.charmLevel ?? '—'}</Text>
                </TouchableOpacity>
                {/* Equipped Badge */}
                {Boolean(user?.equippedBadge || user?.equippedBadgeAsset) && (
                  <View style={[styles.levelBadgeMini, { backgroundColor: '#7C3AED' }]}>
                    <Text style={styles.levelBadgeMiniText} numberOfLines={1}>
                      🏅 {String(user?.equippedBadgeAsset?.name || user?.equippedBadge)}
                    </Text>
                  </View>
                )}
              </View>

              <TouchableOpacity
                style={styles.idRow}
                onPress={handleCopyId}
                activeOpacity={0.7}
              >
                <IdentityDisplayId
                  userId={user?.userId || user?._id?.slice(-8)}
                  officialDisplayId={displayId}
                  customDisplayId={user?.customDisplayId || user?.equippedCustomId || user?.uniqueId || identity.customDisplayId}
                  isOfficial={isOfficialId}
                  badgeUrl={idBadgeUrl}
                  badgeText={user?.uniqueIdBadge?.badgeName || identity.uniqueIdBadge?.badgeName || 'VIP'}
                  showBadge={true}
                  showPrefix={true}
                  showCopy={true}
                  fontSize={12}
                  textColor="#94A3B8"
                />
              </TouchableOpacity>

              <Text style={styles.bioText} numberOfLines={2}>
                {user?.bio || 'No bio available.'}
              </Text>

              {/* Tag Badges Row */}
              <View style={styles.tagsRow}>
                {(user?.gender || user?.age) && <View style={styles.genderTag}>
                  <Text style={styles.genderTagText}>
                    {user?.gender ? `${user.gender === 'female' ? '\u2640' : '\u2642'} ` : ''}{user?.age || ''}
                  </Text>
                </View>}

                {Boolean(user?.country) && (
                  <View style={styles.countryTag}>
                    <Text style={styles.countryTagText}>
                      {'\u{1F30D} '}{typeof user?.country === 'object' ? `${user?.country?.name || ''} ${user?.country?.flag || ''}`.trim() : user?.country}
                    </Text>
                  </View>
                )}

                {Number(user?.svipLevel || user?.svip || 0) > 0 && <View style={styles.svipTag}>
                  <Text style={styles.svipTagText}>{'\u{1F451}'} SVIP {user?.svipLevel || user?.svip}</Text>
                </View>}

                {/* Staff Tag */}
                {Boolean(user?.role === 'admin' || user?.role === 'superAdmin' || user?.isGlobalRoomManager || user?.isBd || user?.isAgency) && (
                  <View style={[styles.svipTag, { backgroundColor: '#DC2626' }]}>
                    <Text style={styles.svipTagText}>🛡️ Staff</Text>
                  </View>
                )}

                {/* Equipped Custom Tag (Animation File / Theme Asset .svga, .gif, .webp, .png, or Text Pill) */}
                {(() => {
                  const tagMedia = user?.equippedTagAsset?.animationUrl || user?.equippedTagAsset?.imageUrl || null;
                  const isTagSvga = Boolean(tagMedia && /\.svga(?:[?#]|$)/i.test(tagMedia));
                  const tagName = user?.equippedTagAsset?.metadata?.tagText || user?.equippedTagAsset?.name || user?.equippedTag || user?.equippedEntryTag;

                  if (!tagMedia && !tagName) return null;

                  return (
                    <View style={{ marginHorizontal: 2 }}>
                      {tagMedia ? (
                        isTagSvga ? (
                          <SvgaView source={tagMedia} style={{ width: 80, height: 22 }} resizeMode="contain" />
                        ) : (
                          <Image source={{ uri: tagMedia }} style={{ width: 80, height: 22 }} resizeMode="contain" />
                        )
                      ) : (
                        <View style={[styles.svipTag, { backgroundColor: user?.equippedTagAsset?.previewColor || '#D97706' }]}>
                          <Text style={styles.svipTagText}>{tagName}</Text>
                        </View>
                      )}
                    </View>
                  );
                })()}
              </View>
            </View>

            {/* Chevron Arrow */}
            <Ionicons
              name="chevron-forward"
              size={22}
              color="#9CA3AF"
              style={styles.chevronIcon}
            />
          </LinearGradient>
        </TouchableOpacity>

        {/* Stats Row: Friends, Following, Followers, Visitors */}
        <View style={styles.statsRow}>
          <TouchableOpacity
            style={styles.statCol}
            onPress={() => navigation.navigate('Followers', { initialTab: 'friends', tab: 'friends' })}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>
              {formatCompactBalance(user?.friendsCount ?? 0)}
            </Text>
            <Text style={styles.statLabel}>Friends</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCol}
            onPress={() => navigation.navigate('Followers', { initialTab: 'Following', tab: 'following' })}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>
              {formatCompactBalance(user?.followingCount ?? (Array.isArray(user?.following) ? user.following.length : 0))}
            </Text>
            <Text style={styles.statLabel}>Following</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCol}
            onPress={() => navigation.navigate('Followers', { initialTab: 'Followers', tab: 'followers' })}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>
              {formatCompactBalance(user?.followersCount ?? 0)}
            </Text>
            <Text style={styles.statLabel}>Followers</Text>
          </TouchableOpacity>
          <View style={styles.statDivider} />

          <TouchableOpacity
            style={styles.statCol}
            onPress={() => navigation.navigate('Visitors')}
            activeOpacity={0.7}
          >
            <Text style={styles.statValue}>{formatCompactBalance(user?.visitorsCount ?? 0)}</Text>
            <Text style={styles.statLabel}>Visitors</Text>
          </TouchableOpacity>
        </View>

        {/* Dual Luxury Banners: VIP Center & King of Kings SVIP */}
        <View style={styles.vipDualRow}>
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => navigation.navigate('VIP')}
            style={styles.vipHalfCard}
          >
            <LinearGradient
              colors={['#4F46E5', '#7C3AED']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.vipCardInner}
            >
              <View style={styles.vipCardHeader}>
                <MaterialCommunityIcons name="crown" size={24} color="#FBBF24" />
                <View style={styles.vipMiniBadge}>
                  <Text style={styles.vipMiniBadgeText}>
                    {user?.isSvip && user?.equippedSvipId
                      ? (Number(user?.svipLevel || 0) === 0 ? 'VIP+' : `VIP ${user?.svipLevel}`)
                      : 'VIP 1-5'}
                  </Text>
                </View>
              </View>
              <Text style={styles.vipCardTitle}>VIP Center</Text>
              <Text style={styles.vipCardSub}>
                {user?.isSvip ? 'Recharge to Upgrade' : 'Recharge for VIP'}
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => navigation.navigate('KingOfKings')}
            style={styles.vipHalfCard}
          >
            <LinearGradient
              colors={['#2A1C13', '#160E09']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.vipCardInner, { borderColor: '#D4AF37', borderWidth: 1 }]}
            >
              <View style={styles.vipCardHeader}>
                <MaterialCommunityIcons name="shield-crown" size={24} color="#FBBF24" />
                <View style={[styles.vipMiniBadge, { backgroundColor: '#F59E0B' }]}>
                  <Text style={[styles.vipMiniBadgeText, { color: '#78350F' }]}>NOBLE</Text>
                </View>
              </View>
              <Text style={[styles.vipCardTitle, { color: '#FBBF24' }]}>King of Kings</Text>
              <Text style={styles.vipCardSub}>Supercar & Anti-Kick</Text>
            </LinearGradient>
          </TouchableOpacity>
        </View>

        {/* Currency Row: My Diamonds & My Beans */}
        <View style={styles.currencyCardsRow}>
          {/* Card 1: My Diamonds */}
          <TouchableOpacity
            style={[styles.currencyCardItem, { backgroundColor: '#1E120A', borderColor: 'rgba(245, 158, 11, 0.4)', borderWidth: 1 }]}
            activeOpacity={0.88}
            onPress={() => navigation.navigate('Wallet')}
          >
            <ImageBackground
              source={meDiamondCardBg}
              style={styles.currencyCardBg}
              imageStyle={{ borderRadius: 18, opacity: 0.85 }}
              resizeMode="cover"
            >
              <View style={styles.currencyCardRow}>
                <Image
                  source={require('../../assets/icons/coin.png')}
                  style={{ width: 28, height: 28, marginRight: 8 }}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.diamondCardValue} numberOfLines={1}>
                    {formatCompactBalance(user?.coins || 0)}
                  </Text>
                  <Text style={styles.diamondCardLabel} numberOfLines={1}>
                    Coins
                  </Text>
                </View>
                <View style={styles.addCurrencyPill}>
                  <Ionicons name="add" size={16} color="#FFFFFF" />
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>

          {/* Card 2: My Beans */}
          <TouchableOpacity
            style={[styles.currencyCardItem, { backgroundColor: '#022C22', borderColor: 'rgba(16, 185, 129, 0.4)', borderWidth: 1 }]}
            activeOpacity={0.88}
            onPress={() => navigation.navigate('Earning')}
          >
            <ImageBackground
              source={meBeansCardBg}
              style={styles.currencyCardBg}
              imageStyle={{ borderRadius: 18, opacity: 0.85 }}
              resizeMode="cover"
            >
              <View style={styles.currencyCardRow}>
                <Image
                  source={require('../../assets/icons/beans.png')}
                  style={{ width: 26, height: 26, marginRight: 8 }}
                  resizeMode="contain"
                />
                <View style={{ flex: 1 }}>
                  <Text style={styles.beansCardValue} numberOfLines={1}>
                    {formatCompactBalance(user?.beans || 0)}
                  </Text>
                  <Text style={styles.beansCardLabel} numberOfLines={1}>
                    My Beans
                  </Text>
                </View>
                <View style={[styles.addCurrencyPill, { backgroundColor: 'rgba(16, 185, 129, 0.85)' }]}>
                  <Ionicons name="swap-horizontal" size={15} color="#FFFFFF" />
                </View>
              </View>
            </ImageBackground>
          </TouchableOpacity>
        </View>

        {/* Invite & Earn High-Visibility Hero Banner */}
        {appConfig.isInviteEarnEnabled && (
          <TouchableOpacity
            activeOpacity={0.92}
            onPress={() => navigation.navigate('InviteEarn')}
            style={styles.inviteBannerContainer}
          >
            <LinearGradient
              colors={['#4F46E5', '#7C3AED', '#EC4899']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.inviteBannerGradient}
            >
              <View style={styles.inviteBannerLeft}>
                <View style={styles.inviteBannerBadge}>
                  <MaterialCommunityIcons name="gift" size={13} color="#D97706" style={{ marginRight: 3 }} />
                  <Text style={styles.inviteBannerBadgeText}>INVITE & EARN</Text>
                </View>
                <Text style={styles.inviteBannerTitle}>Invite Friends & Earn Coins</Text>
                <Text style={styles.inviteBannerSubtitle} numberOfLines={2}>
                  Friends get 5 Coins! You get 3 on signup + 2 on recharge.
                </Text>
              </View>
              <View style={styles.inviteBannerRight}>
                <View style={styles.inviteBannerBtn}>
                  <Text style={styles.inviteBannerBtnText}>Invite</Text>
                  <MaterialIcons name="chevron-right" size={16} color="#4F46E5" />
                </View>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Official Power Manage Quick Card */}
        {hasPowerManageAccess && (
          <TouchableOpacity
            activeOpacity={0.9}
            onPress={() => navigation.navigate('PowerManage')}
            style={{
              marginBottom: 14,
              borderRadius: 18,
              overflow: 'hidden',
              borderWidth: 1,
              borderColor: 'rgba(251, 191, 36, 0.45)',
            }}
          >
            <LinearGradient
              colors={['#0F172A', '#1E1B4B', '#312E81']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingHorizontal: 14,
                paddingVertical: 12,
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    backgroundColor: 'rgba(251, 191, 36, 0.16)',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginRight: 12,
                  }}
                >
                  <Ionicons name="shield-checkmark" size={22} color="#FBBF24" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#F8FAFC', fontSize: 14.5, fontWeight: '800' }}>
                    Power Manage
                  </Text>
                  <Text style={{ color: '#CBD5E1', fontSize: 11.5, marginTop: 2 }} numberOfLines={1}>
                    Ghost Stealth, Hide Entry/Frame, Gift Assets & VIP Control
                  </Text>
                </View>
              </View>
              <View
                style={{
                  backgroundColor: '#F59E0B',
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                }}
              >
                <Text style={{ color: '#111827', fontSize: 11, fontWeight: '800' }}>Open</Text>
              </View>
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Services & Features Grid (Strictly 4 items per row) */}
        <View style={styles.servicesGridContainer}>
          <Text style={styles.servicesHeaderTitle}>Services & Features</Text>
          <View style={styles.servicesGrid}>
            {serviceItems.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.serviceItem}
                onPress={item.onPress}
                activeOpacity={0.7}
              >
                {item.icon}
                <Text style={styles.serviceItemLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Universal Share Modal (Yaro Inbox, WhatsApp, Telegram, FB, Copy Link) */}
      <UniversalShareModal
        visible={shareModalVisible}
        onClose={() => setShareModalVisible(false)}
        kind="user"
        targetId={user?.userId || user?._id || displayId}
        targetName={user?.name || 'Yaro User'}
        targetImage={user?.image}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screenContainer: {
    flex: 1,
    backgroundColor: '#FAFAFC',
  },
  scrollContent: {
    paddingHorizontal: 16,
  },
  loaderText: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 12,
    fontWeight: '600',
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  headerSidePlaceholder: {
    width: 36,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#0F172A',
    textAlign: 'center',
  },
  settingsHeaderBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // User Card (Clean soft pastel, no cover background)
  userCardWrapper: {
    width: '100%',
    borderRadius: 24,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#C084FC',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
  },
  userCardGradient: {
    borderRadius: 24,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(233, 213, 255, 0.7)',
  },
  avatarSection: {
    position: 'relative',
    marginRight: 14,
  },
  userInfoSection: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 4,
  },
  userNameText: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    maxWidth: 160,
  },
  levelBadgeMini: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 8,
    marginLeft: 4,
  },
  levelBadgeMiniText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
  },
  userIdText: {
    fontSize: 12,
    color: '#64748B',
    fontWeight: '600',
  },
  bioText: {
    fontSize: 12,
    lineHeight: 16,
    color: '#334155',
    marginTop: 3,
  },
  tagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    flexWrap: 'wrap',
    gap: 6,
  },
  genderTag: {
    backgroundColor: '#F3E8FF',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 0.8,
    borderColor: '#E9D5FF',
  },
  genderTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#7C3AED',
  },
  countryTag: {
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 0.8,
    borderColor: '#E2E8F0',
  },
  countryTagText: {
    fontSize: 10.5,
    fontWeight: '600',
    color: '#334155',
  },
  svipTag: {
    backgroundColor: '#FEF3C7',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 0.8,
    borderColor: '#FDE68A',
  },
  svipTagText: {
    fontSize: 10.5,
    fontWeight: '700',
    color: '#B45309',
  },
  chevronIcon: {
    position: 'absolute',
    right: 14,
  },

  // Stats Row
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingVertical: 14,
    marginBottom: 14,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  statCol: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  statLabel: {
    fontSize: 11.5,
    color: '#64748B',
    fontWeight: '600',
    marginTop: 3,
  },
  statDivider: {
    width: 1,
    height: 22,
    backgroundColor: '#F1F5F9',
  },

  // Dual VIP / SVIP banners
  vipDualRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 14,
  },
  vipHalfCard: {
    flex: 1,
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#7C3AED',
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  vipCardInner: {
    padding: 14,
    borderRadius: 20,
  },
  vipCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  vipMiniBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  vipMiniBadgeText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  vipCardTitle: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '800',
  },
  vipCardSub: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontSize: 10.5,
    fontWeight: '600',
    marginTop: 3,
  },

  // Currency Row
  currencyCardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 16,
  },
  currencyCardItem: {
    flex: 1,
    height: 74,
    borderRadius: 18,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
  },
  currencyCardBg: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
  },
  currencyCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
  },
  addCurrencyPill: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 6,
  },
  diamondCardValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  diamondCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FDE68A',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  beansCardValue: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  beansCardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: '#A7F3D0',
    marginTop: 2,
    textShadowColor: 'rgba(0, 0, 0, 0.6)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },

  // Invite & Earn Banner
  inviteBannerContainer: {
    marginHorizontal: 4,
    marginBottom: 16,
    borderRadius: 20,
    elevation: 3,
    shadowColor: '#7C3AED',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  inviteBannerGradient: {
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  inviteBannerLeft: {
    flex: 1,
    paddingRight: 10,
  },
  inviteBannerBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FEF3C7',
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    marginBottom: 4,
  },
  inviteBannerBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
    letterSpacing: 0.5,
  },
  inviteBannerTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 2,
  },
  inviteBannerSubtitle: {
    fontSize: 11.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.9)',
    lineHeight: 16,
  },
  inviteBannerRight: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  inviteBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  inviteBannerBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#4F46E5',
    marginRight: 2,
  },

  // Services Grid (Strictly 4 items per row: width '25%')
  servicesGridContainer: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    paddingVertical: 18,
    paddingHorizontal: 8,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 6,
  },
  servicesHeaderTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 14,
    paddingHorizontal: 8,
  },
  servicesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
  },
  serviceItem: {
    width: '25%',
    alignItems: 'center',
    marginBottom: 18,
  },
  serviceIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  serviceItemLabel: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#334155',
    textAlign: 'center',
    paddingHorizontal: 2,
  },
});
