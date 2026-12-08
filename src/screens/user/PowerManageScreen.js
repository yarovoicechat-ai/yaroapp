import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  Share,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import YaroCoinIcon from '../../components/YaroCoinIcon';

const DURATION_OPTIONS = [
  { label: '3 Days', days: 3 },
  { label: '7 Days', days: 7 },
  { label: '15 Days', days: 15 },
  { label: '30 Days', days: 30 },
  { label: 'Lifetime', days: 0 },
];

const VIP_DURATIONS = [7, 15, 30, 90];

const BAN_DURATION_PRESETS = ['1 Hour', '24 Hours', '3 Days', '7 Days', '30 Days', 'Permanent'];

const ROLE_LABELS = {
  admin: 'Admin',
  superAdmin: 'Super Admin',
  bdLeader: 'BD Leader',
  bd: 'BD',
  agency: 'Agency',
  customerSupport: 'Support',
  coinSeller: 'Coin Seller',
};

export default function PowerManageScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { fetchUserProfile } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [activeTab, setActiveTab] = useState('powers'); // 'powers' | 'assets' | 'vip'

  const [profile, setProfile] = useState(null);
  const [quotas, setQuotas] = useState([]);
  const [fullCatalog, setFullCatalog] = useState([]);
  const [vipPackages, setVipPackages] = useState([]);
  const [svipTiers, setSvipTiers] = useState([]);

  // Target User Lookup
  const [targetQuery, setTargetQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [targetUser, setTargetUser] = useState(null);

  // Asset Gift State
  const [assetSearch, setAssetSearch] = useState('');
  const [selectedAsset, setSelectedAsset] = useState(null);
  const [selectedDays, setSelectedDays] = useState(7);
  const [autoEquip, setAutoEquip] = useState(true);
  const [giftingAsset, setGiftingAsset] = useState(false);

  // VIP State
  const [vipPlanType, setVipPlanType] = useState('vip'); // 'vip' | 'svip'
  const [selectedVipPlan, setSelectedVipPlan] = useState(null);
  const [vipDays, setVipDays] = useState(30);
  const [processingVip, setProcessingVip] = useState(false);

  // Moderation (ID Ban & Device Ban) State
  const [banUserIdInput, setBanUserIdInput] = useState('');
  const [banUserDuration, setBanUserDuration] = useState('24 Hours');
  const [banUserReason, setBanUserReason] = useState('Violation of platform policy');
  const [banDeviceIdInput, setBanDeviceIdInput] = useState('');
  const [banDeviceDuration, setBanDeviceDuration] = useState('24 Hours');
  const [banDeviceReason, setBanDeviceReason] = useState('Device restricted by official authority');
  const [bannedUsersList, setBannedUsersList] = useState([]);
  const [bannedDevicesList, setBannedDevicesList] = useState([]);
  const [processingBan, setProcessingBan] = useState(false);

  // Create Admin / Role State
  const [adminRole, setAdminRole] = useState('admin');
  const [adminLinkUserId, setAdminLinkUserId] = useState('');
  const [adminName, setAdminName] = useState('');
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPhone, setAdminPhone] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [creatingAdmin, setCreatingAdmin] = useState(false);
  const [createdAdminInfo, setCreatedAdminInfo] = useState(null);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/official-powers/my');
      const data = res?.data?.data;
      if (data) {
        setProfile(data);
        setQuotas(Array.isArray(data.quotas) ? data.quotas : []);

        if (data.assetPermissions?.canGrantAssets) {
          try {
            const catRes = await apiUtil.get('/official-powers/assets/catalog');
            const catData = catRes?.data?.data;
            if (catData) {
              setQuotas(Array.isArray(catData.quotas) ? catData.quotas : []);
              setFullCatalog(Array.isArray(catData.fullCatalog) ? catData.fullCatalog : []);
            }
          } catch (e) {
            console.log('[PowerManage] Catalog load error:', e?.message);
          }
        }

        if (data.vipPermissions?.canManageVip) {
          try {
            const vipRes = await apiUtil.get('/official-powers/vip/plans');
            const vData = vipRes?.data?.data;
            if (vData) {
              setVipPackages(Array.isArray(vData.vipPackages) ? vData.vipPackages : []);
              setSvipTiers(Array.isArray(vData.svipTiers) ? vData.svipTiers : []);
            }
          } catch (e) {
            console.log('[PowerManage] VIP plans load error:', e?.message);
          }
        }

        if (data.moderationPermissions?.canBanUser || data.moderationPermissions?.canBanDevice) {
          try {
            const [buRes, bdRes] = await Promise.all([
              data.moderationPermissions?.canBanUser
                ? apiUtil.get('/official-powers/bans/users?status=active&limit=15').catch(() => null)
                : Promise.resolve(null),
              data.moderationPermissions?.canBanDevice
                ? apiUtil.get('/official-powers/bans/devices?status=banned&limit=15').catch(() => null)
                : Promise.resolve(null),
            ]);
            if (Array.isArray(buRes?.data?.data?.users)) setBannedUsersList(buRes.data.data.users);
            if (Array.isArray(bdRes?.data?.data?.devices)) setBannedDevicesList(bdRes.data.data.devices);
          } catch (e) {
            console.log('[PowerManage] Bans list load error:', e?.message);
          }
        }
      }
    } catch (err) {
      AlertService.showError('Power Manage', err?.response?.data?.message || 'Could not load official power settings.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const powers = profile?.powers || {};
  const canUseAssets = Boolean(profile?.assetPermissions?.canGrantAssets || quotas.length > 0);
  const isFullAssetCatalog = Boolean(profile?.assetPermissions?.mode === 'full' || powers?.isFullPower);
  const canUseVip = Boolean(profile?.vipPermissions?.canManageVip || powers?.isFullPower);
  const canBanUsers = Boolean(profile?.moderationPermissions?.canBanUser || powers?.canBanUser || powers?.isFullPower);
  const canBanDevices = Boolean(profile?.moderationPermissions?.canBanDevice || powers?.canBanDevice || powers?.isFullPower);
  const canUseBans = canBanUsers || canBanDevices;
  const canCreateAdmins = Boolean(profile?.adminPermissions?.canManageAdmins || powers?.canManageAdmins || powers?.isFullPower);
  const allowedAdminRoles = useMemo(
    () => (Array.isArray(profile?.adminPermissions?.allowedRoles) && profile.adminPermissions.allowedRoles.length > 0
      ? profile.adminPermissions.allowedRoles
      : ['admin', 'bdLeader', 'bd', 'agency']),
    [profile]
  );

  const handleToggleSetting = async (field, nextValue) => {
    if (savingSettings) return;
    try {
      setSavingSettings(true);
      const res = await apiUtil.patch('/official-powers/my/settings', {
        [field]: nextValue,
      });
      if (res?.data?.success) {
        const updated = res?.data?.data?.powers;
        setProfile((prev) => ({ ...(prev || {}), powers: updated || prev?.powers }));
        if (typeof fetchUserProfile === 'function') {
          fetchUserProfile().catch(() => {});
        }
        AlertService.showSuccess(
          'Updated',
          field === 'stealthEnabled'
            ? nextValue
              ? 'Ghost Invisible Mode is ON. You can enter locked rooms without increasing user count.'
              : 'Ghost Invisible Mode turned OFF.'
            : nextValue
              ? 'Entry Effect, Frame & Badges are now hidden in rooms.'
              : 'Entry Effect & Frame visibility restored.',
        );
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Could not update setting');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleLookupUser = async () => {
    if (!targetQuery.trim()) {
      AlertService.showError('User ID Required', 'Enter numeric User ID to inspect.');
      return;
    }
    try {
      setLookupLoading(true);
      const res = await apiUtil.get(`/official-powers/user-lookup?query=${encodeURIComponent(targetQuery.trim())}`);
      if (res?.data?.success && res?.data?.data?.user) {
        const found = res.data.data.user;
        setTargetUser(found);
        setBanUserIdInput(String(found.userId || ''));
        if (Array.isArray(found.resolvedDevices) && found.resolvedDevices.length > 0) {
          setBanDeviceIdInput(found.resolvedDevices[0].deviceId);
        }
      } else {
        setTargetUser(null);
        AlertService.showError('Not Found', res?.data?.message || 'User not found');
      }
    } catch (err) {
      setTargetUser(null);
      AlertService.showError('Lookup Failed', err?.response?.data?.message || 'User not found');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleGiftSelectedAsset = async () => {
    if (!targetUser?.userId && !targetQuery.trim()) {
      AlertService.showError('Recipient Required', 'Search or enter the recipient User ID first.');
      return;
    }
    if (!selectedAsset) {
      AlertService.showError('Select Asset', 'Choose an asset or quota package to gift.');
      return;
    }
    try {
      setGiftingAsset(true);
      const res = await apiUtil.post('/official-powers/assets/gift', {
        userQuery: String(targetUser?.userId || targetQuery.trim()),
        assetQuery: String(selectedAsset.assetId || selectedAsset._id || selectedAsset.name),
        durationDays: Number(selectedDays),
        autoEquip,
      });
      if (res?.data?.success) {
        AlertService.showSuccess('Asset Gifted!', res.data.message || 'Asset delivered successfully.');
        await loadData();
        handleLookupUser().catch(() => {});
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Could not gift asset');
      }
    } catch (err) {
      AlertService.showError('Gift Failed', err?.response?.data?.message || 'Could not gift asset');
    } finally {
      setGiftingAsset(false);
    }
  };

  const handleGrantVip = async () => {
    const identifier = String(targetUser?.userId || targetQuery.trim());
    if (!identifier) {
      AlertService.showError('Recipient Required', 'Enter a Target User ID first.');
      return;
    }
    if (!selectedVipPlan) {
      AlertService.showError('Select Plan', 'Select a VIP or SVIP tier first.');
      return;
    }
    try {
      setProcessingVip(true);
      const res = await apiUtil.post('/official-powers/vip/grant', {
        userIdentifier: identifier,
        planType: vipPlanType,
        planId: selectedVipPlan.slug || selectedVipPlan._id,
        durationDays: vipDays,
      });
      if (res?.data?.success) {
        AlertService.showSuccess('VIP Granted', res.data.message || 'VIP/SVIP activated!');
        handleLookupUser().catch(() => {});
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Could not grant VIP');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Could not grant VIP');
    } finally {
      setProcessingVip(false);
    }
  };

  const handleRevokeVip = async (planTypeToRemove) => {
    const identifier = String(targetUser?.userId || targetQuery.trim());
    if (!identifier) {
      AlertService.showError('Recipient Required', 'Enter a Target User ID first.');
      return;
    }
    try {
      setProcessingVip(true);
      const res = await apiUtil.post('/official-powers/vip/revoke', {
        userIdentifier: identifier,
        planType: planTypeToRemove,
      });
      if (res?.data?.success) {
        AlertService.showSuccess('VIP Removed', res.data.message || 'VIP/SVIP removed.');
        handleLookupUser().catch(() => {});
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Could not remove VIP');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Could not remove VIP');
    } finally {
      setProcessingVip(false);
    }
  };

  const refreshBanLists = async () => {
    try {
      const [buRes, bdRes] = await Promise.all([
        canBanUsers ? apiUtil.get('/official-powers/bans/users?status=active&limit=15').catch(() => null) : Promise.resolve(null),
        canBanDevices ? apiUtil.get('/official-powers/bans/devices?status=banned&limit=15').catch(() => null) : Promise.resolve(null),
      ]);
      if (Array.isArray(buRes?.data?.data?.users)) setBannedUsersList(buRes.data.data.users);
      if (Array.isArray(bdRes?.data?.data?.devices)) setBannedDevicesList(bdRes.data.data.devices);
    } catch (_e) {}
  };

  const handleBanOrUnbanUser = async (mode, overrideUserId) => {
    const uid = String(overrideUserId || banUserIdInput || targetUser?.userId || targetQuery).trim();
    if (!uid) {
      AlertService.showError('User ID Required', 'Enter or find a User ID first.');
      return;
    }
    try {
      setProcessingBan(true);
      const isBan = mode === 'ban';
      const endpoint = isBan ? '/official-powers/bans/user' : '/official-powers/bans/user/unban';
      const payload = isBan
        ? {
            userId: uid,
            banType: banUserDuration === 'Permanent' ? 'permanent' : 'temporary',
            duration: banUserDuration,
            reason: banUserReason.trim() || 'Suspended via Official Power Manage',
          }
        : { userId: uid, reason: 'Unbanned via Official Power Manage' };
      const res = await apiUtil.post(endpoint, payload);
      if (res?.data?.success) {
        AlertService.showSuccess(isBan ? 'ID Banned' : 'ID Unbanned', res.data.message || 'Done');
        await refreshBanLists();
        if (targetUser) handleLookupUser().catch(() => {});
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Operation failed');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Could not update user ban status');
    } finally {
      setProcessingBan(false);
    }
  };

  const handleBanOrUnbanDevice = async (mode, overrideDeviceId) => {
    const did = String(overrideDeviceId || banDeviceIdInput).trim();
    if (!did) {
      AlertService.showError('Device ID Required', 'Enter a Device ID or look up a user to pick their device.');
      return;
    }
    try {
      setProcessingBan(true);
      const isBan = mode === 'ban';
      const endpoint = isBan ? '/official-powers/bans/device' : '/official-powers/bans/device/unban';
      const payload = isBan
        ? {
            deviceId: did,
            banType: banDeviceDuration === 'Permanent' ? 'permanent' : 'temporary',
            duration: banDeviceDuration,
            reason: banDeviceReason.trim() || 'Device restricted via Official Power Manage',
          }
        : { deviceId: did, reason: 'Device unbanned via Official Power Manage' };
      const res = await apiUtil.post(endpoint, payload);
      if (res?.data?.success) {
        AlertService.showSuccess(isBan ? 'Device Banned' : 'Device Unbanned', res.data.message || 'Done');
        await refreshBanLists();
        if (targetUser) handleLookupUser().catch(() => {});
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Operation failed');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Could not update device ban status');
    } finally {
      setProcessingBan(false);
    }
  };

  const handleFillAdminFromTarget = () => {
    if (!targetUser) return;
    setAdminLinkUserId(String(targetUser.userId || ''));
    if (targetUser.name) setAdminName(targetUser.name);
    if (targetUser.email) setAdminEmail(targetUser.email);
    if (targetUser.phoneNumber) setAdminPhone(targetUser.phoneNumber);
  };

  const handleCreateAdminAccount = async () => {
    if (!adminName.trim() || (!adminEmail.trim() && !adminPhone.trim())) {
      AlertService.showError('Missing Details', 'Enter Name and Email or Phone Number.');
      return;
    }
    try {
      setCreatingAdmin(true);
      const res = await apiUtil.post('/official-powers/admins/create', {
        targetUserId: adminLinkUserId.trim() || undefined,
        name: adminName.trim(),
        email: adminEmail.trim(),
        phoneNumber: adminPhone.trim(),
        password: adminPassword.trim() || undefined,
        targetRole: adminRole,
      });
      if (res?.data?.success) {
        setCreatedAdminInfo(res.data.data);
        AlertService.showSuccess('Account Created!', res.data.message || `${adminRole} account is now active.`);
      } else {
        AlertService.showError('Failed', res?.data?.message || 'Could not create admin account');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Failed to create admin account');
    } finally {
      setCreatingAdmin(false);
    }
  };

  const handleShareAdminCredentials = async () => {
    if (!createdAdminInfo) return;
    try {
      await Share.share({
        message: [
          `Yaro ${ROLE_LABELS[createdAdminInfo.role] || createdAdminInfo.role} Panel Access`,
          `Login URL: ${createdAdminInfo.loginUrl}`,
          `Email: ${createdAdminInfo.email || 'N/A'}`,
          `Password: ${createdAdminInfo.password}`,
          `Code: ${createdAdminInfo.employeeCode}`,
        ].join('\n'),
      });
    } catch (_e) {}
  };

  const filteredCatalog = useMemo(() => {
    const q = assetSearch.trim().toLowerCase();
    const list = isFullAssetCatalog ? fullCatalog : quotas;
    if (!q) return list.slice(0, 60);
    return list
      .filter((item) => {
        const name = String(item.assetName || item.name || '').toLowerCase();
        const cat = String(item.assetCategory || item.category || '').toLowerCase();
        const uid = String(item.uniqueId || '').toLowerCase();
        return name.includes(q) || cat.includes(q) || uid.includes(q);
      })
      .slice(0, 60);
  }, [assetSearch, fullCatalog, isFullAssetCatalog, quotas]);

  const activePowerTags = useMemo(() => {
    const tags = [];
    if (powers.isFullPower) tags.push('FULL SUPREME POWER');
    if (powers.isGlobalRoomManager) tags.push('Global Manager');
    if (powers.canGhostEntry) tags.push('Ghost Entry');
    if (powers.canBypassRoomLock) tags.push('Bypass Room Lock');
    if (powers.canKickAnyUser) tags.push('Anti-Kick & Kick');
    if (powers.canMuteAnyUser) tags.push('Mute & Chat Mod');
    if (powers.canLockAnySeat) tags.push('Seat Lock Control');
    if (powers.canBanRoom) tags.push('Room Ban');
    if (powers.canBanUser) tags.push('ID Ban');
    if (powers.canBanDevice) tags.push('Device Ban');
    if (powers.canManageAdmins) tags.push('Create Admin');
    if (powers.canAssignRoomAdmin) tags.push('Appoint Room Admins');
    if (powers.hasRoomImmunity) tags.push('100% Moderation Immunity');
    return tags;
  }, [powers]);

  if (loading) {
    return (
      <View style={[styles.container, styles.center, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color="#F59E0B" />
        <Text style={styles.loadingText}>Loading Command Console...</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      {/* Top Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Icon name="chevron-back" size={24} color="#F8FAFC" />
        </TouchableOpacity>
        <View style={{ alignItems: 'center' }}>
          <Text style={styles.headerTitle}>Power Manage</Text>
          <Text style={styles.headerSub}>Official Command & Asset Vault</Text>
        </View>
        <TouchableOpacity style={styles.backBtn} onPress={loadData}>
          <Icon name="refresh" size={20} color="#F59E0B" />
        </TouchableOpacity>
      </View>

      {/* Royal Identity Banner */}
      <LinearGradient
        colors={['#1E1B4B', '#312E81', '#111827']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroRow}>
          <View style={styles.heroIconWrap}>
            <Icon name="shield-checkmark" size={28} color="#FBBF24" />
          </View>
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Text style={styles.heroTitle}>{profile?.user?.name || 'Official Authority'}</Text>
              <View style={styles.scopePill}>
                <Text style={styles.scopePillText}>
                  {powers.isFullPower
                    ? 'FULL POWER · ALL ROOMS'
                    : powers.roomScope === 'selected'
                      ? `SELECTED ROOMS (${(powers.allowedRoomIds || []).length})`
                      : 'ALL ROOMS'}
                </Text>
              </View>
            </View>
            <Text style={styles.heroId}>ID: {profile?.user?.userId || 'N/A'}</Text>
            {powers.roomScope === 'selected' && (powers.allowedRoomIds || []).length > 0 && (
              <Text style={styles.selectedRoomsText} numberOfLines={2}>
                Rooms: {(powers.allowedRoomIds || []).join(', ')}
              </Text>
            )}
          </View>
        </View>

        {activePowerTags.length > 0 && (
          <View style={styles.tagWrap}>
            {activePowerTags.map((t) => (
              <View key={t} style={styles.powerPill}>
                <Text style={styles.powerPillText}>{t}</Text>
              </View>
            ))}
          </View>
        )}
      </LinearGradient>

      {/* Segmented Tabs */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 50, marginBottom: 8 }} contentContainerStyle={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'powers' && styles.tabBtnActive]}
          onPress={() => setActiveTab('powers')}
        >
          <Icon name="eye-off" size={16} color={activeTab === 'powers' ? '#111827' : '#94A3B8'} />
          <Text style={[styles.tabText, activeTab === 'powers' && styles.tabTextActive]}>Stealth & Shield</Text>
        </TouchableOpacity>

        {canUseAssets && (
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'assets' && styles.tabBtnActive]}
            onPress={() => setActiveTab('assets')}
          >
            <Icon name="gift" size={16} color={activeTab === 'assets' ? '#111827' : '#94A3B8'} />
            <Text style={[styles.tabText, activeTab === 'assets' && styles.tabTextActive]}>
              {isFullAssetCatalog ? 'All Assets' : `Assets (${quotas.length})`}
            </Text>
          </TouchableOpacity>
        )}

        {canUseVip && (
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'vip' && styles.tabBtnActive]}
            onPress={() => setActiveTab('vip')}
          >
            <Icon name="diamond" size={16} color={activeTab === 'vip' ? '#111827' : '#94A3B8'} />
            <Text style={[styles.tabText, activeTab === 'vip' && styles.tabTextActive]}>VIP Control</Text>
          </TouchableOpacity>
        )}

        {canUseBans && (
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'bans' && styles.tabBtnActive]}
            onPress={() => setActiveTab('bans')}
          >
            <Icon name="ban" size={16} color={activeTab === 'bans' ? '#111827' : '#94A3B8'} />
            <Text style={[styles.tabText, activeTab === 'bans' && styles.tabTextActive]}>ID & Device Ban</Text>
          </TouchableOpacity>
        )}

        {canCreateAdmins && (
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'admins' && styles.tabBtnActive]}
            onPress={() => setActiveTab('admins')}
          >
            <Icon name="person-add" size={16} color={activeTab === 'admins' ? '#111827' : '#94A3B8'} />
            <Text style={[styles.tabText, activeTab === 'admins' && styles.tabTextActive]}>Create Admin</Text>
          </TouchableOpacity>
        )}
      </ScrollView>

      <ScrollView contentContainerStyle={styles.scrollBody} keyboardShouldPersistTaps="handled">
        {/* TAB 1: STEALTH & SHIELD */}
        {activeTab === 'powers' && (
          <View style={styles.sectionWrap}>
            <View style={styles.controlCard}>
              <View style={styles.controlHeader}>
                <View style={[styles.controlIconBox, { backgroundColor: 'rgba(139, 92, 246, 0.2)' }]}>
                  <Icon name="eye-off-outline" size={22} color="#A78BFA" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.controlTitle}>Ghost Invisible Mode</Text>
                  <Text style={styles.controlDesc}>
                    Enter any allowed room (including PIN Locked rooms) invisibly. Nobody sees you and room online count will NOT increase.
                  </Text>
                </View>
                <Switch
                  value={Boolean(powers?.ghostSettings?.stealthEnabled)}
                  disabled={savingSettings || (!powers.canGhostEntry && !powers.isGlobalRoomManager && !powers.isFullPower)}
                  onValueChange={(val) => handleToggleSetting('stealthEnabled', val)}
                  trackColor={{ false: '#334155', true: '#8B5CF6' }}
                  thumbColor="#F8FAFC"
                />
              </View>
            </View>

            <View style={styles.controlCard}>
              <View style={styles.controlHeader}>
                <View style={[styles.controlIconBox, { backgroundColor: 'rgba(245, 158, 11, 0.18)' }]}>
                  <Icon name="sparkles-outline" size={22} color="#FBBF24" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.controlTitle}>Hide Entry Effect & Frame</Text>
                  <Text style={styles.controlDesc}>
                    Hides your Avatar Frame, Entry Effect, Entrance, and VIP/Official badges inside voice rooms.
                  </Text>
                </View>
                <Switch
                  value={Boolean(powers?.ghostSettings?.hideEntryAndFrame)}
                  disabled={savingSettings}
                  onValueChange={(val) => handleToggleSetting('hideEntryAndFrame', val)}
                  trackColor={{ false: '#334155', true: '#F59E0B' }}
                  thumbColor="#F8FAFC"
                />
              </View>
            </View>

            <View style={styles.immunityBox}>
              <Text style={styles.immunityTitle}>Active Defense & Lock Bypass Status</Text>
              <View style={styles.immunityRow}>
                <Icon name="key-outline" size={16} color={powers.canBypassRoomLock ? '#34D399' : '#64748B'} />
                <Text style={styles.immunityText}>
                  Locked Room Bypass: {powers.canBypassRoomLock ? 'Enabled (No PIN required)' : 'Disabled'}
                </Text>
              </View>
              <View style={styles.immunityRow}>
                <Icon name="shield-half-outline" size={16} color={powers.hasRoomImmunity ? '#34D399' : '#64748B'} />
                <Text style={styles.immunityText}>
                  Anti-Kick / Anti-Mute / Anti-Seat-Remove / Anti-Chat-Ban: {powers.hasRoomImmunity ? 'Protected' : 'Standard'}
                </Text>
              </View>
            </View>
          </View>
        )}

        {/* TARGET USER LOOKUP BAR FOR ASSETS, VIP, BANS & ADMIN LINKING */}
        {(activeTab === 'assets' || activeTab === 'vip' || activeTab === 'bans' || activeTab === 'admins') && (
          <View style={styles.lookupCard}>
            <Text style={styles.lookupLabel}>Target User ID (Search to Inspect, Ban, Device Ban, Assets, VIP or Promote)</Text>
            <View style={styles.lookupRow}>
              <TextInput
                style={styles.lookupInput}
                placeholder="Enter numeric User ID (e.g. 53001524)"
                placeholderTextColor="#64748B"
                value={targetQuery}
                onChangeText={setTargetQuery}
                keyboardType="default"
              />
              <TouchableOpacity style={styles.lookupBtn} onPress={handleLookupUser} disabled={lookupLoading}>
                {lookupLoading ? (
                  <ActivityIndicator size="small" color="#111827" />
                ) : (
                  <Text style={styles.lookupBtnText}>Find User</Text>
                )}
              </TouchableOpacity>
            </View>

            {targetUser && (
              <View style={styles.targetPreview}>
                <Image
                  source={{ uri: targetUser.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
                  style={styles.targetAvatar}
                />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <Text style={styles.targetName}>{targetUser.name || targetUser.userName}</Text>
                    {targetUser.isBanned && (
                      <View style={styles.bannedPill}>
                        <Text style={styles.bannedPillText}>BANNED ({targetUser.banType || 'active'})</Text>
                      </View>
                    )}
                  </View>
                  <Text style={styles.targetSub}>
                    ID: {targetUser.userId} · Role: {targetUser.appRole || targetUser.role || 'user'}
                  </Text>
                  <Text style={styles.targetVipStatus}>
                    VIP: {targetUser.equippedVipId || 'None'} · SVIP: {targetUser.equippedSvipId || 'None'}
                  </Text>
                  {Array.isArray(targetUser.resolvedDevices) && targetUser.resolvedDevices.length > 0 && (
                    <View style={[styles.chipsRow, { marginTop: 6 }]}>
                      {targetUser.resolvedDevices.map((dev) => (
                        <TouchableOpacity
                          key={dev.deviceId}
                          style={[styles.deviceChip, dev.isBanned && styles.deviceChipBanned]}
                          onPress={() => {
                            setBanDeviceIdInput(dev.deviceId);
                            if (canUseBans) setActiveTab('bans');
                          }}
                        >
                          <Text style={styles.deviceChipText} numberOfLines={1}>
                            {dev.isBanned ? '🚫 ' : '📱 '}
                            {dev.deviceId.slice(0, 14)}{dev.deviceId.length > 14 ? '...' : ''}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            )}
          </View>
        )}

        {/* TAB 2: GIFT ASSETS (QUOTA OR FULL CATALOG) */}
        {activeTab === 'assets' && canUseAssets && (
          <View style={styles.sectionWrap}>
            <TextInput
              style={styles.searchInput}
              placeholder="Search frame, entry effect, room lock, unique ID..."
              placeholderTextColor="#64748B"
              value={assetSearch}
              onChangeText={setAssetSearch}
            />

            <Text style={styles.sectionLabel}>
              {isFullAssetCatalog ? 'Full Power Catalog (Select Any Asset)' : 'Your Allocated Stock'}
            </Text>

            <View style={styles.assetGrid}>
              {filteredCatalog.map((item) => {
                const key = String(item._id || item.assetId || item.name);
                const isSelected = String(selectedAsset?._id || selectedAsset?.assetId || '') === key;
                const title = item.assetName || item.name;
                const cat = item.assetCategory || item.category;
                const availPkgs = item.availablePackages || [];

                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.assetCard, isSelected && styles.assetCardSelected]}
                    onPress={() => {
                      setSelectedAsset(item);
                      if (availPkgs.length > 0) {
                        setSelectedDays(availPkgs[0].days);
                      }
                    }}
                  >
                    {item.imageUrl ? (
                      <Image source={{ uri: item.imageUrl }} style={styles.assetThumb} />
                    ) : (
                      <View style={[styles.assetThumb, styles.center]}>
                        <YaroCoinIcon size={24} />
                      </View>
                    )}
                    <Text style={styles.assetTitle} numberOfLines={1}>{title}</Text>
                    <Text style={styles.assetCat}>{cat}</Text>
                    {!isFullAssetCatalog && availPkgs.length > 0 ? (
                      <View style={styles.quotaPkgRow}>
                        {availPkgs.map((p) => (
                          <View key={p.days} style={styles.quotaPkgBadge}>
                            <Text style={styles.quotaPkgText}>
                              {p.days > 0 ? `${p.days}d` : '∞'}: {p.remainingQuantity} left
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : (
                      <View style={styles.fullBadge}>
                        <Text style={styles.fullBadgeText}>UNLIMITED</Text>
                      </View>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {filteredCatalog.length === 0 && (
              <Text style={styles.emptyText}>No assets available in this list.</Text>
            )}

            {selectedAsset && (
              <View style={styles.actionCard}>
                <Text style={styles.sectionLabel}>
                  Validity for "{selectedAsset.assetName || selectedAsset.name}"
                </Text>
                <View style={styles.chipsRow}>
                  {(isFullAssetCatalog
                    ? DURATION_OPTIONS
                    : (selectedAsset.availablePackages || []).map((p) => ({
                        days: p.days,
                        label: p.days > 0 ? `${p.days}d (${p.remainingQuantity})` : `Lifetime (${p.remainingQuantity})`,
                      }))
                  ).map((opt) => (
                    <TouchableOpacity
                      key={opt.days}
                      style={[styles.durChip, Number(selectedDays) === Number(opt.days) && styles.durChipActive]}
                      onPress={() => setSelectedDays(opt.days)}
                    >
                      <Text style={[styles.durText, Number(selectedDays) === Number(opt.days) && styles.durTextActive]}>
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <View style={[styles.controlHeader, { marginTop: 12 }]}>
                  <Text style={styles.immunityText}>Auto-Activate on Recipient</Text>
                  <Switch
                    value={autoEquip}
                    onValueChange={setAutoEquip}
                    trackColor={{ false: '#334155', true: '#10B981' }}
                    thumbColor="#F8FAFC"
                  />
                </View>

                <TouchableOpacity
                  style={[styles.primaryBtn, giftingAsset && { opacity: 0.6 }]}
                  disabled={giftingAsset}
                  onPress={handleGiftSelectedAsset}
                >
                  {giftingAsset ? (
                    <ActivityIndicator size="small" color="#111827" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Gift Asset Now</Text>
                  )}
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}

        {/* TAB 3: VIP / SVIP GRANT & REMOVE */}
        {activeTab === 'vip' && canUseVip && (
          <View style={styles.sectionWrap}>
            <View style={styles.actionCard}>
              <Text style={styles.sectionLabel}>Select Type</Text>
              <View style={styles.chipsRow}>
                {['vip', 'svip'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.durChip, vipPlanType === t && styles.durChipActive]}
                    onPress={() => {
                      setVipPlanType(t);
                      setSelectedVipPlan(null);
                    }}
                  >
                    <Text style={[styles.durText, vipPlanType === t && styles.durTextActive]}>
                      {t.toUpperCase()}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.sectionLabel, { marginTop: 14 }]}>Select {vipPlanType.toUpperCase()} Tier</Text>
              <View style={styles.chipsRow}>
                {(vipPlanType === 'vip' ? vipPackages : svipTiers).map((plan) => {
                  const active = selectedVipPlan?.slug === plan.slug;
                  return (
                    <TouchableOpacity
                      key={plan._id || plan.slug}
                      style={[styles.durChip, active && styles.durChipActive]}
                      onPress={() => setSelectedVipPlan(plan)}
                    >
                      <Text style={[styles.durText, active && styles.durTextActive]}>{plan.name}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={[styles.sectionLabel, { marginTop: 14 }]}>Duration</Text>
              <View style={styles.chipsRow}>
                {VIP_DURATIONS.map((d) => (
                  <TouchableOpacity
                    key={d}
                    style={[styles.durChip, vipDays === d && styles.durChipActive]}
                    onPress={() => setVipDays(d)}
                  >
                    <Text style={[styles.durText, vipDays === d && styles.durTextActive]}>{d} Days</Text>
                  </TouchableOpacity>
                ))}
              </View>

              <TouchableOpacity
                style={[styles.primaryBtn, { marginTop: 16 }, processingVip && { opacity: 0.6 }]}
                disabled={processingVip}
                onPress={handleGrantVip}
              >
                {processingVip ? (
                  <ActivityIndicator size="small" color="#111827" />
                ) : (
                  <Text style={styles.primaryBtnText}>Grant {vipPlanType.toUpperCase()}</Text>
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.revokeCard}>
              <Text style={styles.revokeTitle}>Remove / Revoke VIP & SVIP</Text>
              <Text style={styles.controlDesc}>
                Immediately strips active VIP, SVIP, or both from the recipient user ID above.
              </Text>
              <View style={styles.revokeRow}>
                <TouchableOpacity
                  style={styles.revokeBtn}
                  disabled={processingVip}
                  onPress={() => handleRevokeVip('vip')}
                >
                  <Text style={styles.revokeBtnText}>Remove VIP</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.revokeBtn}
                  disabled={processingVip}
                  onPress={() => handleRevokeVip('svip')}
                >
                  <Text style={styles.revokeBtnText}>Remove SVIP</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.revokeBtn, { backgroundColor: '#991B1B', borderColor: '#EF4444' }]}
                  disabled={processingVip}
                  onPress={() => handleRevokeVip('all')}
                >
                  <Text style={styles.revokeBtnText}>Remove Both</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}

        {/* TAB 4: ID BAN & DEVICE BAN */}
        {activeTab === 'bans' && canUseBans && (
          <View style={styles.sectionWrap}>
            {canBanUsers && (
              <View style={styles.actionCard}>
                <Text style={styles.controlTitle}>User ID Ban / Unban Control</Text>
                <Text style={[styles.controlDesc, { marginBottom: 10 }]}>
                  Immediately suspend or restore any User ID. Active sessions will be disconnected at once.
                </Text>

                <Text style={styles.sectionLabel}>Target User ID</Text>
                <TextInput
                  style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                  placeholder="Enter numeric User ID to ban/unban"
                  placeholderTextColor="#64748B"
                  value={banUserIdInput}
                  onChangeText={setBanUserIdInput}
                />

                <Text style={styles.sectionLabel}>Ban Duration</Text>
                <View style={styles.chipsRow}>
                  {BAN_DURATION_PRESETS.map((d) => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.durChip, banUserDuration === d && styles.durChipActive]}
                      onPress={() => setBanUserDuration(d)}
                    >
                      <Text style={[styles.durText, banUserDuration === d && styles.durTextActive]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.sectionLabel, { marginTop: 12 }]}>Reason</Text>
                <TextInput
                  style={[styles.searchInput, { marginTop: 6 }]}
                  placeholder="Reason for ban"
                  placeholderTextColor="#64748B"
                  value={banUserReason}
                  onChangeText={setBanUserReason}
                />

                <View style={styles.revokeRow}>
                  <TouchableOpacity
                    style={[styles.revokeBtn, processingBan && { opacity: 0.6 }]}
                    disabled={processingBan}
                    onPress={() => handleBanOrUnbanUser('ban')}
                  >
                    <Text style={styles.revokeBtnText}>Ban User ID</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.unbanBtn, processingBan && { opacity: 0.6 }]}
                    disabled={processingBan}
                    onPress={() => handleBanOrUnbanUser('unban')}
                  >
                    <Text style={styles.unbanBtnText}>Unban User ID</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {canBanDevices && (
              <View style={styles.actionCard}>
                <Text style={styles.controlTitle}>Device Ban / Unban Control</Text>
                <Text style={[styles.controlDesc, { marginBottom: 10 }]}>
                  Ban a physical device ID directly or look up any User ID above and tap their device badge.
                </Text>

                <Text style={styles.sectionLabel}>Target Device ID</Text>
                <TextInput
                  style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                  placeholder="Enter or paste Device ID"
                  placeholderTextColor="#64748B"
                  value={banDeviceIdInput}
                  onChangeText={setBanDeviceIdInput}
                />

                <Text style={styles.sectionLabel}>Device Ban Duration</Text>
                <View style={styles.chipsRow}>
                  {BAN_DURATION_PRESETS.map((d) => (
                    <TouchableOpacity
                      key={d}
                      style={[styles.durChip, banDeviceDuration === d && styles.durChipActive]}
                      onPress={() => setBanDeviceDuration(d)}
                    >
                      <Text style={[styles.durText, banDeviceDuration === d && styles.durTextActive]}>{d}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={[styles.sectionLabel, { marginTop: 12 }]}>Reason</Text>
                <TextInput
                  style={[styles.searchInput, { marginTop: 6 }]}
                  placeholder="Reason for device ban"
                  placeholderTextColor="#64748B"
                  value={banDeviceReason}
                  onChangeText={setBanDeviceReason}
                />

                <View style={styles.revokeRow}>
                  <TouchableOpacity
                    style={[styles.revokeBtn, processingBan && { opacity: 0.6 }]}
                    disabled={processingBan}
                    onPress={() => handleBanOrUnbanDevice('ban')}
                  >
                    <Text style={styles.revokeBtnText}>Ban Device</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.unbanBtn, processingBan && { opacity: 0.6 }]}
                    disabled={processingBan}
                    onPress={() => handleBanOrUnbanDevice('unban')}
                  >
                    <Text style={styles.unbanBtnText}>Unban Device</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}

            {bannedUsersList.length > 0 && (
              <View style={styles.actionCard}>
                <Text style={styles.sectionLabel}>Active Banned IDs ({bannedUsersList.length})</Text>
                {bannedUsersList.slice(0, 8).map((u) => (
                  <View key={String(u._id || u.userId)} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listTitle}>{u.name || `User #${u.userId}`} ({u.userId})</Text>
                      <Text style={styles.listSub}>{u.remainingTime || u.banType} · {u.banReason || 'Suspended'}</Text>
                    </View>
                    <TouchableOpacity style={styles.miniUnbanBtn} onPress={() => handleBanOrUnbanUser('unban', u.userId)}>
                      <Text style={styles.miniUnbanText}>Unban</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}

            {bannedDevicesList.length > 0 && (
              <View style={styles.actionCard}>
                <Text style={styles.sectionLabel}>Active Banned Devices ({bannedDevicesList.length})</Text>
                {bannedDevicesList.slice(0, 8).map((d) => (
                  <View key={String(d._id || d.deviceId)} style={styles.listRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.listTitle} numberOfLines={1}>{d.deviceId}</Text>
                      <Text style={styles.listSub}>{d.remainingTime || d.banType} · {d.banReason || 'Restricted'}</Text>
                    </View>
                    <TouchableOpacity style={styles.miniUnbanBtn} onPress={() => handleBanOrUnbanDevice('unban', d.deviceId)}>
                      <Text style={styles.miniUnbanText}>Unban</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}

        {/* TAB 5: CREATE / PROMOTE ADMIN & ROLES */}
        {activeTab === 'admins' && canCreateAdmins && (
          <View style={styles.sectionWrap}>
            <View style={styles.actionCard}>
              <Text style={styles.controlTitle}>Create / Grant Admin & Role Power</Text>
              <Text style={[styles.controlDesc, { marginBottom: 10 }]}>
                Create a new Admin / Super Admin / BD / Agency panel account or promote an existing Yaro User ID.
              </Text>

              {targetUser && (
                <TouchableOpacity style={styles.prefillBtn} onPress={handleFillAdminFromTarget}>
                  <Text style={styles.prefillBtnText}>
                    Fill from found User #{targetUser.userId} ({targetUser.name})
                  </Text>
                </TouchableOpacity>
              )}

              <Text style={styles.sectionLabel}>Select Role</Text>
              <View style={[styles.chipsRow, { marginBottom: 12 }]}>
                {allowedAdminRoles.map((r) => (
                  <TouchableOpacity
                    key={r}
                    style={[styles.durChip, adminRole === r && styles.durChipActive]}
                    onPress={() => setAdminRole(r)}
                  >
                    <Text style={[styles.durText, adminRole === r && styles.durTextActive]}>
                      {ROLE_LABELS[r] || r}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.sectionLabel}>Link Yaro User ID (Optional)</Text>
              <TextInput
                style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                placeholder="Numeric Yaro ID (optional)"
                placeholderTextColor="#64748B"
                value={adminLinkUserId}
                onChangeText={setAdminLinkUserId}
              />

              <Text style={styles.sectionLabel}>Full Name *</Text>
              <TextInput
                style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                placeholder="Enter name"
                placeholderTextColor="#64748B"
                value={adminName}
                onChangeText={setAdminName}
              />

              <Text style={styles.sectionLabel}>Email Address *</Text>
              <TextInput
                style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                placeholder="admin@example.com"
                placeholderTextColor="#64748B"
                autoCapitalize="none"
                keyboardType="email-address"
                value={adminEmail}
                onChangeText={setAdminEmail}
              />

              <Text style={styles.sectionLabel}>Phone Number (Optional)</Text>
              <TextInput
                style={[styles.searchInput, { marginTop: 6, marginBottom: 10 }]}
                placeholder="+91..."
                placeholderTextColor="#64748B"
                value={adminPhone}
                onChangeText={setAdminPhone}
              />

              <Text style={styles.sectionLabel}>Password (Leave blank to auto-generate)</Text>
              <TextInput
                style={[styles.searchInput, { marginTop: 6 }]}
                placeholder="Min 6 characters or leave blank"
                placeholderTextColor="#64748B"
                value={adminPassword}
                onChangeText={setAdminPassword}
              />

              <TouchableOpacity
                style={[styles.primaryBtn, creatingAdmin && { opacity: 0.6 }]}
                disabled={creatingAdmin}
                onPress={handleCreateAdminAccount}
              >
                {creatingAdmin ? (
                  <ActivityIndicator size="small" color="#111827" />
                ) : (
                  <Text style={styles.primaryBtnText}>Create {ROLE_LABELS[adminRole] || adminRole} Account</Text>
                )}
              </TouchableOpacity>
            </View>

            {createdAdminInfo && (
              <View style={styles.immunityBox}>
                <Text style={styles.immunityTitle}>
                  Created {ROLE_LABELS[createdAdminInfo.role] || createdAdminInfo.role} Credentials
                </Text>
                <Text style={styles.immunityText}>Login URL: {createdAdminInfo.loginUrl}</Text>
                <Text style={styles.immunityText}>Email: {createdAdminInfo.email || 'N/A'}</Text>
                <Text style={styles.immunityText}>Password: {createdAdminInfo.password}</Text>
                <Text style={styles.immunityText}>Code: {createdAdminInfo.employeeCode}</Text>
                <TouchableOpacity style={[styles.primaryBtn, { marginTop: 8 }]} onPress={handleShareAdminCredentials}>
                  <Text style={styles.primaryBtnText}>Share Credentials</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#070B14' },
  center: { alignItems: 'center', justifyContent: 'center' },
  loadingText: { color: '#94A3B8', marginTop: 10, fontSize: 13 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(148, 163, 184, 0.14)',
  },
  backBtn: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#111827' },
  headerTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '800' },
  headerSub: { color: '#FBBF24', fontSize: 11, fontWeight: '600' },
  heroCard: {
    margin: 14,
    borderRadius: 18,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.35)',
  },
  heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  heroIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.15)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.45)',
  },
  heroTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  heroId: { color: '#CBD5E1', fontSize: 12, marginTop: 2 },
  selectedRoomsText: { color: '#A5B4FC', fontSize: 11, marginTop: 4 },
  scopePill: {
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.5)',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  scopePillText: { color: '#FDE68A', fontSize: 10, fontWeight: '800' },
  tagWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 },
  powerPill: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  powerPillText: { color: '#E2E8F0', fontSize: 10.5, fontWeight: '700' },
  tabsRow: { flexDirection: 'row', paddingHorizontal: 14, gap: 8, alignItems: 'center' },
  tabBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: '#111827',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  tabBtnActive: { backgroundColor: '#F59E0B', borderColor: '#FBBF24' },
  tabText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  tabTextActive: { color: '#111827', fontWeight: '800' },
  scrollBody: { paddingHorizontal: 14, paddingBottom: 40 },
  sectionWrap: { gap: 12 },
  controlCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  controlHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  controlIconBox: { width: 42, height: 42, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  controlTitle: { color: '#F8FAFC', fontSize: 14.5, fontWeight: '800' },
  controlDesc: { color: '#94A3B8', fontSize: 11.5, marginTop: 3, lineHeight: 16 },
  immunityBox: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(52, 211, 153, 0.28)',
    gap: 8,
  },
  immunityTitle: { color: '#34D399', fontSize: 13, fontWeight: '800' },
  immunityRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  immunityText: { color: '#CBD5E1', fontSize: 12, fontWeight: '600', flex: 1 },
  lookupCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 12,
  },
  lookupLabel: { color: '#E2E8F0', fontSize: 12, fontWeight: '700', marginBottom: 8 },
  lookupRow: { flexDirection: 'row', gap: 8 },
  lookupInput: {
    flex: 1,
    backgroundColor: '#070B14',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    height: 42,
    color: '#FFF',
    fontSize: 13,
  },
  lookupBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    paddingHorizontal: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  lookupBtnText: { color: '#111827', fontWeight: '800', fontSize: 12.5 },
  targetPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
  },
  targetAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#1E293B' },
  targetName: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  targetSub: { color: '#94A3B8', fontSize: 11.5 },
  targetVipStatus: { color: '#FBBF24', fontSize: 11, fontWeight: '700', marginTop: 2 },
  searchInput: {
    backgroundColor: '#111827',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#1E293B',
    paddingHorizontal: 12,
    height: 42,
    color: '#FFF',
    fontSize: 13,
  },
  sectionLabel: { color: '#CBD5E1', fontSize: 12.5, fontWeight: '800' },
  assetGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  assetCard: {
    width: '48%',
    backgroundColor: '#111827',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  assetCardSelected: { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.08)' },
  assetThumb: { width: '100%', height: 64, borderRadius: 10, backgroundColor: '#0B0F19', resizeMode: 'contain', marginBottom: 8 },
  assetTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  assetCat: { color: '#94A3B8', fontSize: 10.5, marginTop: 2 },
  quotaPkgRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 6 },
  quotaPkgBadge: { backgroundColor: 'rgba(16, 185, 129, 0.16)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  quotaPkgText: { color: '#34D399', fontSize: 10, fontWeight: '700' },
  fullBadge: { alignSelf: 'flex-start', marginTop: 6, backgroundColor: 'rgba(245, 158, 11, 0.18)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  fullBadgeText: { color: '#FBBF24', fontSize: 10, fontWeight: '800' },
  actionCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  durChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#070B14',
    borderWidth: 1,
    borderColor: '#334155',
  },
  durChipActive: { backgroundColor: 'rgba(245, 158, 11, 0.18)', borderColor: '#F59E0B' },
  durText: { color: '#94A3B8', fontSize: 12, fontWeight: '700' },
  durTextActive: { color: '#FBBF24' },
  primaryBtn: {
    marginTop: 14,
    height: 46,
    borderRadius: 12,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#111827', fontSize: 14, fontWeight: '800' },
  revokeCard: {
    backgroundColor: '#160B10',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.35)',
  },
  revokeTitle: { color: '#FCA5A5', fontSize: 14, fontWeight: '800', marginBottom: 4 },
  revokeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  revokeBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#7F1D1D',
    borderWidth: 1,
    borderColor: '#B91C1C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  revokeBtnText: { color: '#FEE2E2', fontSize: 11.5, fontWeight: '800' },
  unbanBtn: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#065F46',
    borderWidth: 1,
    borderColor: '#10B981',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unbanBtnText: { color: '#D1FAE5', fontSize: 11.5, fontWeight: '800' },
  bannedPill: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  bannedPillText: { color: '#FCA5A5', fontSize: 9.5, fontWeight: '800' },
  deviceChip: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  deviceChipBanned: {
    borderColor: '#EF4444',
    backgroundColor: 'rgba(239, 68, 68, 0.14)',
  },
  deviceChipText: { color: '#E2E8F0', fontSize: 10.5, fontWeight: '700' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    marginTop: 6,
  },
  listTitle: { color: '#F8FAFC', fontSize: 12.5, fontWeight: '700' },
  listSub: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  miniUnbanBtn: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  miniUnbanText: { color: '#34D399', fontSize: 11, fontWeight: '800' },
  prefillBtn: {
    backgroundColor: 'rgba(59, 130, 246, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(59, 130, 246, 0.45)',
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
    alignItems: 'center',
  },
  prefillBtnText: { color: '#93C5FD', fontSize: 12, fontWeight: '700' },
  emptyText: { color: '#64748B', textAlign: 'center', paddingVertical: 20, fontSize: 13 },
});
