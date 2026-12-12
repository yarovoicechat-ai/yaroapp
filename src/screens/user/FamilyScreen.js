import React, { useState, useEffect, useContext, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  StatusBar,
  TextInput,
  ActivityIndicator,
  Modal,
  Alert,
  RefreshControl,
  Dimensions,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchImageLibrary } from 'react-native-image-picker';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { useVoiceRoom } from '../../context/VoiceRoomContext';
import { apiUtil, API_BASE_URL } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getInstallationDeviceId } from '../../utils/deviceIdentity';
import { getAppTopSafeInset } from '../../utils/safeAreaUtils';
import YaroCoinIcon from '../../components/YaroCoinIcon';
import { getUserAvatar } from '../../utils/avatarUtil';
import FamilyHonorView from '../../components/family/FamilyHonorView';
import FamilyMyDashboard from '../../components/family/FamilyMyDashboard';
import {
  CongratulationsJoinModal,
  FamilyLevelModal,
  FamilyTasksModal,
  FamilySupportModal,
  FamilyMembersModal,
} from '../../components/family/FamilySubModals';
import {
  FAMILY_CREATION_COST,
  FAMILY_FREE_WEALTH_LEVEL,
} from '../../components/family/familyConfig';

const { width } = Dimensions.get('window');

const PRESET_AVATARS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200',
  'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200',
  'https://images.unsplash.com/photo-1506744038136-46273834b3fb?w=200',
  'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?w=200',
];

export default function FamilyScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const { user, fetchUserProfile } = useContext(AuthContext);
  const { enterRoom } = useVoiceRoom();

  const [activeTab, setActiveTab] = useState('myFamily'); // 'myFamily' | 'ranking'
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // My Family Data
  const [myFamilyData, setMyFamilyData] = useState(null);
  const [isLeader, setIsLeader] = useState(false);
  const [isCoLeader, setIsCoLeader] = useState(false);
  const [isCheckedInToday, setIsCheckedInToday] = useState(false);
  const [checkingIn, setCheckingIn] = useState(false);
  const [activeRooms, setActiveRooms] = useState([]);
  const [pendingRequests, setPendingRequests] = useState([]);
  const [myInvitations, setMyInvitations] = useState([]);

  // Ranking / Explore Data
  const [families, setFamilies] = useState([]);
  const [lastWeekFamilies, setLastWeekFamilies] = useState([]);
  const [weekEndsAt, setWeekEndsAt] = useState(null);
  const [weeklySupport, setWeeklySupport] = useState(null);
  const [dailyTasks, setDailyTasks] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [applyingId, setApplyingId] = useState(null);

  // Sub-Screen Modals
  const [tasksModalVisible, setTasksModalVisible] = useState(false);
  const [supportModalVisible, setSupportModalVisible] = useState(false);
  const [membersModalVisible, setMembersModalVisible] = useState(false);
  const [noticePopupVisible, setNoticePopupVisible] = useState(false);
  const [moreMenuVisible, setMoreMenuVisible] = useState(false);
  const [congratsFamily, setCongratsFamily] = useState(null);

  // Create Family Page State
  const [createModalVisible, setCreateModalVisible] = useState(false);
  const [familyName, setFamilyName] = useState('');
  const [familyBadge, setFamilyBadge] = useState('');
  const [familyNotice, setFamilyNotice] = useState('');
  const [selectedAvatar, setSelectedAvatar] = useState('');
  const [creating, setCreating] = useState(false);

  const userWealthLevel = Number(user?.wealthLevel || user?.level || 1);
  const isFreeByWealth = userWealthLevel > FAMILY_FREE_WEALTH_LEVEL;
  const creationCost = isFreeByWealth ? 0 : FAMILY_CREATION_COST;
  const isCreateFormValid = Boolean(familyName.trim() && familyBadge.trim());

  // Join Requests Modal (Leader / Co-Leader)
  const [requestsModalVisible, setRequestsModalVisible] = useState(false);
  const [processingRequestId, setProcessingRequestId] = useState(null);

  // Invite Modal (Leader / Co-Leader)
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteNumericId, setInviteNumericId] = useState('');
  const [inviting, setInviting] = useState(false);

  // Level Info Modal ("How to Upgrade")
  const [levelInfoModalVisible, setLevelInfoModalVisible] = useState(false);

  // Edit Notice Modal
  const [noticeModalVisible, setNoticeModalVisible] = useState(false);
  const [newNotice, setNewNotice] = useState('');
  const [savingNotice, setSavingNotice] = useState(false);

  // Manage Member Modal
  const [manageModalVisible, setManageModalVisible] = useState(false);
  const [selectedMember, setSelectedMember] = useState(null);
  const [managing, setManaging] = useState(false);

  // Edit Clan Modal (Leader / Co-Leader)
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState('');
  const [editBadge, setEditBadge] = useState('');
  const [editSlogan, setEditSlogan] = useState('');
  const [editNotice, setEditNotice] = useState('');
  const [editAvatar, setEditAvatar] = useState(PRESET_AVATARS[0]);
  const [savingEdit, setSavingEdit] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // Inspect External / Selected Clan Modal
  const [inspectedFamily, setInspectedFamily] = useState(null);
  const [inspectedRooms, setInspectedRooms] = useState([]);
  const [inspectModalVisible, setInspectModalVisible] = useState(false);
  const [loadingInspect, setLoadingInspect] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const [myRes, listRes] = await Promise.all([
        apiUtil.get('/family/my', { suppressGlobalError: true }).catch(() => null),
        apiUtil.get('/family', { suppressGlobalError: true }).catch(() => null),
      ]);

      const myPayload = myRes?.data?.data;
      if (myPayload && myPayload.family) {
        setMyFamilyData(myPayload.family);
        setIsLeader(Boolean(myPayload.isLeader));
        setIsCoLeader(Boolean(myPayload.isCoLeader));
        setIsCheckedInToday(Boolean(myPayload.isCheckedInToday));
        setActiveRooms(myPayload.activeRooms || []);
        setPendingRequests(myPayload.pendingRequests || []);
        setMyInvitations(myPayload.myInvitations || []);
        setWeeklySupport(myPayload.weeklySupport || null);
        setDailyTasks(myPayload.dailyTasks || null);
        setActiveTab('myFamily');
      } else {
        setMyFamilyData(null);
        setIsLeader(false);
        setIsCoLeader(false);
        setIsCheckedInToday(false);
        setActiveRooms([]);
        setPendingRequests([]);
        setMyInvitations(myPayload?.myInvitations || []);
        setWeeklySupport(null);
        setDailyTasks(null);
        setActiveTab('ranking');
      }

      const listPayload = listRes?.data?.data;
      const famList = Array.isArray(listPayload)
        ? listPayload
        : Array.isArray(listPayload?.families)
        ? listPayload.families
        : [];
      setFamilies(famList);
      setLastWeekFamilies(Array.isArray(listPayload?.lastWeekFamilies) ? listPayload.lastWeekFamilies : []);
      setWeekEndsAt(listPayload?.weekEndsAt || null);
    } catch (_) {
      // Graceful fallback
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openInspectFamily = useCallback(async (familyIdToInspect) => {
    if (!familyIdToInspect) return;
    setInspectModalVisible(true);
    setLoadingInspect(true);
    try {
      const res = await apiUtil.get(`/family/${familyIdToInspect}`, { suppressGlobalError: true });
      const data = res?.data?.data || {};
      if (data.family) {
        setInspectedFamily(data.family);
        setInspectedRooms(Array.isArray(data.activeRooms) ? data.activeRooms : []);
      }
    } catch (_) {
      AlertService.show('Notice', 'Could not load family details.', 'info');
    } finally {
      setLoadingInspect(false);
    }
  }, []);

  useEffect(() => {
    const paramFamilyId = route?.params?.familyId;
    if (paramFamilyId) {
      openInspectFamily(paramFamilyId);
    }
  }, [route?.params?.familyId, openInspectFamily]);

  const handleUploadFamilyAvatar = async (onUploaded) => {
    try {
      const result = await launchImageLibrary({
        mediaType: 'photo',
        quality: 0.85,
        selectionLimit: 1,
      });
      if (result.didCancel || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];
      setUploadingAvatar(true);
      const token = await AsyncStorage.getItem('accessToken');
      const deviceId = await getInstallationDeviceId().catch(() => '');
      const ext = String(asset.fileName || asset.uri || '').split('.').pop()?.toLowerCase() || 'jpg';
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        type: asset.type || `image/${ext === 'png' ? 'png' : 'jpeg'}`,
        name: asset.fileName || `family_avatar_${Date.now()}.${ext}`,
      });
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (deviceId) headers['x-device-id'] = deviceId;
      const res = await fetch(`${API_BASE_URL}/upload/file`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const json = await res.json().catch(() => null);
      const uploadedUrl = json?.data?.url || json?.url;
      if (!res.ok || !uploadedUrl) {
        throw new Error(json?.message || 'Upload failed');
      }
      onUploaded(uploadedUrl);
      AlertService.show('Uploaded', 'Clan logo uploaded!', 'success');
    } catch (err) {
      AlertService.show('Upload Error', err?.message || 'Could not upload image', 'error');
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleEnterClanRoom = (roomItem) => {
    if (!roomItem) return;
    const owner = roomItem.ownerId || {};
    const canonical = String(roomItem.channelName || roomItem.roomId || roomItem.id || roomItem._id || '');
    const myIds = [user?._id, user?.id, user?.userId].filter(Boolean).map(String);
    const ownerIds = [owner?._id, owner?.id, owner?.userId, roomItem.hostId].filter(Boolean).map(String);
    const isSelf = myIds.some((id) => ownerIds.includes(id));
    const formatted = {
      ...roomItem,
      id: canonical,
      roomId: canonical,
      channelName: canonical,
      displayRoomId: roomItem.displayRoomId || roomItem.customDisplayId || roomItem.uniqueId || canonical,
      title: roomItem.title || `${owner?.name || 'Clan'}'s Party`,
      hostName: roomItem.hostName || owner?.name || 'Host',
      hostId: String(owner?.userId || owner?._id || roomItem.hostId || ''),
      coverImage: roomItem.coverImage || owner?.image || owner?.avatar || '',
      seatCount: roomItem.seatCount || 8,
      isSelfHost: isSelf,
    };
    setInspectModalVisible(false);
    enterRoom(formatted, isSelf, formatted.seatCount, user);
    navigation.navigate('VoiceRoom', { room: formatted });
  };

  const openEditFamilyModal = () => {
    if (!myFamilyData) return;
    setEditName(myFamilyData.name || '');
    setEditBadge(myFamilyData.badgeText || '');
    setEditSlogan(myFamilyData.slogan || '');
    setEditNotice(myFamilyData.notice || '');
    setEditAvatar(myFamilyData.avatar || PRESET_AVATARS[0]);
    setEditModalVisible(true);
  };

  const handleSaveEditFamily = async () => {
    if (!myFamilyData?._id || savingEdit) return;
    setSavingEdit(true);
    try {
      await apiUtil.put(`/family/${myFamilyData._id}`, {
        ...(isLeader ? { name: editName.trim(), badgeText: editBadge.trim().toUpperCase() } : {}),
        slogan: editSlogan.trim(),
        notice: editNotice.trim(),
        avatar: editAvatar,
      });
      AlertService.show('Updated! 👑', 'Family details updated successfully.', 'success');
      setEditModalVisible(false);
      loadData();
      fetchUserProfile?.().catch?.(() => {});
    } catch (err) {
      AlertService.show('Update Error', err?.response?.data?.message || err?.message || 'Failed to update family', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  // Daily Check-in & Chest Claim
  const handleCheckin = async () => {
    if (isCheckedInToday || checkingIn) return;
    setCheckingIn(true);
    try {
      const res = await apiUtil.post('/family/checkin', {}, { suppressGlobalError: true });
      AlertService.show('Signed In!', res?.data?.message || 'Family sign-in complete!', 'success');
      setIsCheckedInToday(true);
      if (res?.data?.data?.dailyTasks) setDailyTasks(res.data.data.dailyTasks);
      loadData();
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || err?.message || 'Sign-in failed.', 'info');
    } finally {
      setCheckingIn(false);
    }
  };

  const handleClaimChest = async (tier) => {
    try {
      const res = await apiUtil.post('/family/tasks/chest', { tier });
      AlertService.show('Chest Claimed!', res?.data?.message || 'Reward added to your wallet!', 'success');
      if (res?.data?.data?.dailyTasks) setDailyTasks(res.data.data.dailyTasks);
      fetchUserProfile?.().catch?.(() => {});
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || err?.message || 'Chest not unlocked yet.', 'info');
    }
  };

  // Create Family (500,000 Coins or Free for Wealth Lv.35+, then Under Admin Review)
  const handleCreateFamily = async () => {
    if (!familyName.trim()) {
      AlertService.show('Required', 'Please enter a Family name', 'error');
      return;
    }
    if (!familyBadge.trim()) {
      AlertService.show('Required', 'Please enter a Family tag', 'error');
      return;
    }

    const currentCoins = Math.max(Number(user?.diamonds || 0), Number(user?.coins || 0));
    if (creationCost > 0 && currentCoins < creationCost) {
      Alert.alert(
        'Insufficient Coins',
        `Creating a Family requires ${creationCost.toLocaleString()} Coins (or Wealth Level above Lv.35 for free). Your balance is ${currentCoins.toLocaleString()} Coins. Would you like to recharge?`,
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Recharge', onPress: () => navigation.navigate('Wallet') },
        ]
      );
      return;
    }

    setCreating(true);
    try {
      const res = await apiUtil.post('/family/create', {
        name: familyName.trim(),
        badgeText: familyBadge.trim().toUpperCase(),
        notice: familyNotice.trim() || 'Welcome to our Family! Let us grow together.',
        slogan: familyNotice.trim() || 'United we rise, together we conquer!',
        avatar: selectedAvatar || undefined,
      });

      setCreateModalVisible(false);
      setFamilyName('');
      setFamilyBadge('');
      setFamilyNotice('');
      setSelectedAvatar('');

      await loadData();
      fetchUserProfile?.().catch?.(() => {});
      setActiveTab('myFamily');

      Alert.alert(
        'Submitted for Review',
        res?.data?.message ||
          'Your family creation request is now Under Review by the Admin team. It will be activated once approved.',
        [{ text: 'OK' }]
      );
    } catch (err) {
      AlertService.show('Creation Error', err?.response?.data?.message || err?.message || 'Failed to create family', 'error');
    } finally {
      setCreating(false);
    }
  };

  // Send Join Request to a Clan
  const handleRequestJoin = async (fam) => {
    try {
      setApplyingId(fam._id);
      const res = await apiUtil.post(`/family/${fam._id}/request`, {
        message: 'I would love to join your clan!',
      });
      AlertService.show('Application Sent! 🛡️', res?.data?.message || `Join request sent to ${fam.name} leadership!`, 'success');
    } catch (err) {
      AlertService.show('Application Notice', err?.response?.data?.message || err?.message || `Could not apply to ${fam.name}.`, 'info');
    } finally {
      setApplyingId(null);
    }
  };

  // Leader / Co-Leader handles Join Request (Accept / Reject)
  const handleRequestAction = async (requestId, action) => {
    if (!myFamilyData?._id) return;
    setProcessingRequestId(requestId);
    try {
      const res = await apiUtil.post(`/family/${myFamilyData._id}/requests/${requestId}/action`, { action });
      AlertService.show(action === 'accept' ? 'Member Welcomed! 🎉' : 'Request Rejected', res?.data?.message || 'Action completed.', 'success');
      loadData();
    } catch (err) {
      AlertService.show('Action Notice', err?.response?.data?.message || err?.message || 'Failed to process request.', 'error');
    } finally {
      setProcessingRequestId(null);
    }
  };

  // Leader / Co-Leader invites user by Numeric ID
  const handleInviteUser = async () => {
    if (!inviteNumericId.trim() || !myFamilyData?._id) {
      AlertService.show('Required', 'Please enter user Numeric ID', 'error');
      return;
    }
    setInviting(true);
    try {
      const res = await apiUtil.post(`/family/${myFamilyData._id}/invite`, {
        targetNumericId: inviteNumericId.trim(),
      });
      AlertService.show('Invitation Sent! 💌', res?.data?.message || 'Clan invitation delivered!', 'success');
      setInviteModalVisible(false);
      setInviteNumericId('');
    } catch (err) {
      AlertService.show('Invite Notice', err?.response?.data?.message || err?.message || 'Failed to send invite.', 'info');
    } finally {
      setInviting(false);
    }
  };

  // Respond to incoming family invitation
  const handleRespondInvitation = async (invitation, action) => {
    try {
      const res = await apiUtil.post(`/family/invitations/${invitation.familyId}/${invitation.invitationId}/respond`, {
        action,
      });
      if (action === 'accept') {
        const joinedFam = res?.data?.data?.family || {
          name: invitation.familyName,
          badgeText: invitation.badgeText,
          avatar: invitation.familyAvatar,
          level: invitation.level || 1,
        };
        setCongratsFamily(joinedFam);
      } else {
        AlertService.show('Declined', res?.data?.message || 'Invitation declined.', 'info');
      }
      loadData();
      fetchUserProfile?.().catch?.(() => {});
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || err?.message || 'Failed to respond.', 'error');
    }
  };

  // Leave Family
  const handleLeaveFamily = () => {
    Alert.alert(
      'Leave Family',
      isLeader
        ? 'As the Leader, leaving will transfer leadership to a co-leader or dissolve the clan if you are the only member. Are you sure?'
        : 'Are you sure you want to leave this family?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Leave',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiUtil.post('/family/leave', {}, { suppressGlobalError: true });
              AlertService.show('Left Family', 'You have left the clan.', 'info');
              loadData();
              fetchUserProfile?.().catch?.(() => {});
              setActiveTab('ranking');
            } catch (err) {
              AlertService.show('Error', err?.response?.data?.message || err?.message || 'Failed to leave family', 'error');
            }
          },
        },
      ]
    );
  };

  // Update Notice
  const handleSaveNotice = async () => {
    if (!myFamilyData?._id) return;
    setSavingNotice(true);
    try {
      await apiUtil.put(`/family/${myFamilyData._id}/notice`, { notice: newNotice.trim() });
      AlertService.show('Notice Published', 'Clan announcement updated.', 'success');
      setNoticeModalVisible(false);
      loadData();
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || err?.message || 'Failed to update notice', 'error');
    } finally {
      setSavingNotice(false);
    }
  };

  // Manage Member (Promote / Demote / Kick / Transfer)
  const handleMemberAction = async (action) => {
    if (!myFamilyData?._id || !selectedMember?._id) return;
    setManaging(true);
    try {
      await apiUtil.post(`/family/${myFamilyData._id}/member/${selectedMember._id}/action`, { action });
      AlertService.show('Action Completed', `Member status updated successfully.`, 'success');
      setManageModalVisible(false);
      setSelectedMember(null);
      loadData();
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || err?.message || 'Failed to manage member', 'error');
    } finally {
      setManaging(false);
    }
  };

  return (
    <View
      style={[
        styles.container,
        activeTab === 'ranking'
          ? { backgroundColor: '#071235' }
          : myFamilyData?.approvalStatus === 'approved'
          ? { backgroundColor: '#F1F5F9' }
          : null,
      ]}
    >
      <StatusBar translucent backgroundColor="transparent" barStyle="light-content" />

      {/* Royal Hero Header */}
      <LinearGradient
        colors={activeTab === 'ranking' ? ['#09143A', '#1E1B6F'] : ['#1E1035', '#2E1065', '#4C1D95']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: getAppTopSafeInset(insets.top) + 8 }]}
      >
        <View style={styles.navRow}>
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.iconBtn}>
            <Icon name="chevron-back" size={24} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.navTitle}>{activeTab === 'ranking' ? 'Family Honor' : 'My Family'}</Text>
          {!myFamilyData ? (
            <TouchableOpacity
              onPress={() => setCreateModalVisible(true)}
              style={styles.createPillBtn}
            >
              <Icon name="add" size={16} color="#FFFFFF" />
              <Text style={styles.createPillText}>Create Family</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity onPress={() => setMoreMenuVisible(true)} style={styles.iconBtn}>
              <Icon name="ellipsis-horizontal" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            onPress={() => setActiveTab('myFamily')}
            style={[styles.tabBtn, activeTab === 'myFamily' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabBtnText, activeTab === 'myFamily' && styles.tabBtnTextActive]}>
              🛡️ My Family
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => setActiveTab('ranking')}
            style={[styles.tabBtn, activeTab === 'ranking' && styles.tabBtnActive]}
          >
            <Text style={[styles.tabBtnText, activeTab === 'ranking' && styles.tabBtnTextActive]}>
              🏆 Family Honor
            </Text>
          </TouchableOpacity>
        </View>
      </LinearGradient>

      {/* Main Content */}
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#A855F7" />}
      >
        {/* Incoming Invitations Banner (if any) */}
        {myInvitations.length > 0 && (
          <View style={styles.inviteBannerCard}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <MaterialCommunityIcons name="email-seal-outline" size={26} color="#FBBF24" />
              <View style={{ marginLeft: 10, flex: 1 }}>
                <Text style={styles.inviteBannerTitle}>Clan Invitation 💌</Text>
                <Text style={styles.inviteBannerSub}>
                  You've been invited to join <Text style={{ fontWeight: '700', color: '#FFF' }}>{myInvitations[0].familyName}</Text>!
                </Text>
              </View>
            </View>
            <View style={styles.inviteActionsRow}>
              <TouchableOpacity
                onPress={() => handleRespondInvitation(myInvitations[0], 'accept')}
                style={styles.acceptInviteBtn}
              >
                <Text style={styles.acceptInviteText}>Join Clan 👑</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => handleRespondInvitation(myInvitations[0], 'decline')}
                style={styles.declineInviteBtn}
              >
                <Text style={styles.declineInviteText}>Decline</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {loading && !refreshing ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#A855F7" />
            <Text style={styles.loadingText}>Loading clan halls...</Text>
          </View>
        ) : activeTab === 'myFamily' ? (
          myFamilyData ? (
            myFamilyData.approvalStatus === 'pending' ? (
              /* DEDICATED UNDER REVIEW STATE */
              <View style={styles.underReviewContainer}>
                <View style={styles.underReviewCard}>
                  <View style={styles.underReviewIconCircle}>
                    <MaterialCommunityIcons name="clock-check-outline" size={38} color="#F59E0B" />
                  </View>
                  <View style={styles.underReviewStatusPill}>
                    <Text style={styles.underReviewStatusText}>UNDER REVIEW</Text>
                  </View>
                  <Text style={styles.underReviewTitle}>Family Application Under Review</Text>
                  <Text style={styles.underReviewSubtitle}>
                    Your family creation request has been submitted to the Admin team. Once reviewed and approved, your Family will unlock Check-ins, Family Chat, Voice Rooms, and Rankings automatically.
                  </Text>

                  <View style={styles.underReviewPreviewBox}>
                    <Image
                      source={{ uri: myFamilyData.avatar || PRESET_AVATARS[0] }}
                      style={styles.underReviewAvatar}
                    />
                    <View style={{ flex: 1, marginLeft: 12 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <Text style={styles.underReviewClanName} numberOfLines={1}>
                          {myFamilyData.name}
                        </Text>
                        <View style={styles.badgePill}>
                          <Text style={styles.badgePillText}>
                            {myFamilyData.badgeText || 'YARO'}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.underReviewNotice} numberOfLines={3}>
                        {myFamilyData.notice || myFamilyData.slogan || 'Pending admin verification'}
                      </Text>
                      <Text style={styles.underReviewMeta}>
                        {Number(myFamilyData.diamondsPaidForCreation || 0) > 0
                          ? `Fee Held: ${Number(myFamilyData.diamondsPaidForCreation).toLocaleString()} Coins (auto-refunded if rejected)`
                          : 'Submitted Free (Wealth Lv.35+)'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.underReviewBtnsRow}>
                    <TouchableOpacity
                      onPress={onRefresh}
                      disabled={refreshing}
                      style={styles.underReviewRefreshBtn}
                    >
                      {refreshing ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Icon name="refresh" size={16} color="#FFFFFF" />
                          <Text style={styles.underReviewRefreshText}>Refresh Status</Text>
                        </>
                      )}
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => setActiveTab('ranking')}
                      style={styles.underReviewExploreBtn}
                    >
                      <Text style={styles.underReviewExploreText}>Hall of Fame</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ) : (
            /* ACTIVE MY FAMILY DASHBOARD */
            <FamilyMyDashboard
              myFamilyData={myFamilyData}
              isLeader={isLeader}
              isCoLeader={isCoLeader}
              isCheckedInToday={isCheckedInToday}
              activeRooms={activeRooms}
              pendingRequests={pendingRequests}
              weeklySupport={weeklySupport}
              onOpenLevelModal={() => setLevelInfoModalVisible(true)}
              onOpenHonorTab={() => setActiveTab('ranking')}
              onOpenTasksModal={() => setTasksModalVisible(true)}
              onOpenMembersModal={() => setMembersModalVisible(true)}
              onOpenInviteModal={() => setMembersModalVisible(true)}
              onOpenRequestsModal={() => setRequestsModalVisible(true)}
              onOpenEditModal={openEditFamilyModal}
              onOpenNoticePopup={() => setNoticePopupVisible(true)}
              onOpenSupportModal={() => setSupportModalVisible(true)}
              onOpenChat={() => navigation.navigate('TeamBlackScreen', { familyId: myFamilyData._id, family: myFamilyData })}
              onOpenMoreMenu={() => setMoreMenuVisible(true)}
              onEnterRoom={handleEnterClanRoom}
            />
            )
          ) : (
            /* EMPTY MY FAMILY VIEW */
            <View style={styles.emptyContainer}>
              <LinearGradient
                colors={['#4C1D95', '#6D28D9']}
                style={styles.emptyCrestCircle}
              >
                <MaterialCommunityIcons name="shield-crown" size={64} color="#FBBF24" />
              </LinearGradient>
              <Text style={styles.emptyTitle}>You Haven't Joined a Clan Yet</Text>
              <Text style={styles.emptySub}>
                Join a top dynasty from the Hall of Fame to earn clan coins, wear shared badges, and dominate voice room battles.
              </Text>
              <View style={styles.emptyActionsRow}>
                <TouchableOpacity
                  onPress={() => setActiveTab('ranking')}
                  style={styles.emptyExploreBtn}
                >
                  <Text style={styles.emptyExploreBtnText}>Browse Clans 🏆</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setCreateModalVisible(true)}
                  style={styles.emptyCreateBtn}
                >
                  <Text style={styles.emptyCreateBtnText}>Create Family</Text>
                </TouchableOpacity>
              </View>
            </View>
          )
        ) : (
          /* FAMILY HONOR LEADERBOARD VIEW */
          <FamilyHonorView
            families={families}
            lastWeekFamilies={lastWeekFamilies}
            weekEndsAt={weekEndsAt}
            myFamilyData={myFamilyData}
            searchQuery={searchQuery}
            onChangeSearch={setSearchQuery}
            applyingId={applyingId}
            onRequestJoin={handleRequestJoin}
            onInspectFamily={openInspectFamily}
            onOpenCreate={() => setCreateModalVisible(true)}
          />
        )}
      </ScrollView>

      {/* CREATE FAMILY FULL-SCREEN PAGE (Clean White Layout -> Under Review) */}
      <Modal
        visible={createModalVisible}
        transparent={false}
        animationType="slide"
        onRequestClose={() => setCreateModalVisible(false)}
      >
        <View style={styles.createPageRoot}>
          <StatusBar translucent={false} backgroundColor="#FFFFFF" barStyle="dark-content" />

          {/* Clean Top Bar */}
          <View style={[styles.createPageHeader, { paddingTop: Math.max(insets.top, 10) + 6 }]}>
            <TouchableOpacity
              onPress={() => setCreateModalVisible(false)}
              style={styles.createPageBackBtn}
            >
              <Icon name="chevron-back" size={24} color="#111827" />
            </TouchableOpacity>
            <Text style={styles.createPageTitle}>Create a Family</Text>
            <View style={{ width: 36 }} />
          </View>

          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.createPageScroll}
              keyboardShouldPersistTaps="handled"
            >
              {/* Centered Avatar Box */}
              <TouchableOpacity
                onPress={() => handleUploadFamilyAvatar((url) => setSelectedAvatar(url))}
                disabled={uploadingAvatar}
                activeOpacity={0.85}
                style={styles.createAvatarBox}
              >
                {uploadingAvatar ? (
                  <ActivityIndicator size="small" color="#6B7280" />
                ) : selectedAvatar ? (
                  <>
                    <Image source={{ uri: selectedAvatar }} style={styles.createAvatarPreview} />
                    <View style={styles.createAvatarEditBadge}>
                      <Icon name="camera" size={14} color="#FFFFFF" />
                    </View>
                  </>
                ) : (
                  <>
                    <Icon name="add-circle" size={38} color="#EC4899" />
                    <Text style={styles.createAvatarLabel}>* Upload a Family cover</Text>
                  </>
                )}
              </TouchableOpacity>

              {/* Family Name */}
              <Text style={styles.createFieldTitle}><Text style={{ color: '#EF4444' }}>* </Text>Family name</Text>
              <View style={styles.createInputBox}>
                <TextInput
                  style={styles.createInputField}
                  placeholder="Create a name for your family"
                  placeholderTextColor="#9CA3AF"
                  maxLength={20}
                  value={familyName}
                  onChangeText={setFamilyName}
                />
                <Text style={styles.createCounterText}>{familyName.length}/20</Text>
              </View>

              {/* Family Tag */}
              <Text style={styles.createFieldTitle}><Text style={{ color: '#EF4444' }}>* </Text>Family tag</Text>
              <View style={styles.createInputBox}>
                <TextInput
                  style={styles.createInputField}
                  placeholder="Set a tag for your family"
                  placeholderTextColor="#9CA3AF"
                  maxLength={8}
                  value={familyBadge}
                  onChangeText={setFamilyBadge}
                />
                <Text style={styles.createCounterText}>{familyBadge.length}/8</Text>
              </View>

              {/* Family Announcement */}
              <Text style={styles.createFieldTitle}>Family announcement</Text>
              <View style={styles.createTextAreaBox}>
                <TextInput
                  style={styles.createTextAreaField}
                  placeholder="Welcome to our family!"
                  placeholderTextColor="#9CA3AF"
                  multiline
                  maxLength={300}
                  value={familyNotice}
                  onChangeText={setFamilyNotice}
                />
                <Text style={styles.createAreaCounterText}>{familyNotice.length}/300</Text>
              </View>

              {/* Family Rules Block */}
              <View style={styles.createTipsBox}>
                <Text style={styles.createTipLine}>
                  1. Cost 500,000 coins to create family.
                </Text>
                <Text style={styles.createTipLine}>
                  2. Free create for Wealth Lv.35 or above.
                </Text>
                <Text style={styles.createTipLine}>
                  3. Submitted family enters Under Review by Admin before activation.
                </Text>
              </View>
            </ScrollView>

            {/* Bottom Submit Pill */}
            <View style={[styles.createBottomBar, { paddingBottom: Math.max(insets.bottom, 16) }]}>
              <TouchableOpacity
                onPress={handleCreateFamily}
                disabled={creating || !isCreateFormValid}
                activeOpacity={0.85}
                style={[
                  styles.createBottomPillBtn,
                  (!isCreateFormValid || creating) && styles.createBottomPillBtnDisabled,
                ]}
              >
                {creating ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.createBottomPillText}>
                    {isFreeByWealth
                      ? `CREATE FOR FREE (Lv.${userWealthLevel})`
                      : `CREATE (500,000 Coins)`}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>

      {/* FAMILY LEVEL MODAL (Lv.1-16, Identity Rewards & Privileges + Rules) */}
      <FamilyLevelModal
        visible={levelInfoModalVisible}
        myFamilyData={myFamilyData}
        onClose={() => setLevelInfoModalVisible(false)}
      />

      {/* FAMILY TASKS & TREASURE CHEST MODAL */}
      <FamilyTasksModal
        visible={tasksModalVisible}
        myFamilyData={myFamilyData}
        dailyTasks={dailyTasks}
        isCheckedInToday={isCheckedInToday}
        checkingIn={checkingIn}
        onSignIn={handleCheckin}
        onClaimChest={handleClaimChest}
        onGoRooms={() => {
          setTasksModalVisible(false);
          if (activeRooms.length > 0) handleEnterClanRoom(activeRooms[0]);
          else navigation.navigate('Home');
        }}
        onClose={() => setTasksModalVisible(false)}
      />

      {/* FAMILY SUPPORT MODAL */}
      <FamilySupportModal
        visible={supportModalVisible}
        myFamilyData={myFamilyData}
        weeklySupport={weeklySupport}
        currentUser={user}
        onClose={() => setSupportModalVisible(false)}
      />

      {/* FAMILY MEMBERS & INVITATION MODAL */}
      <FamilyMembersModal
        visible={membersModalVisible}
        myFamilyData={myFamilyData}
        isLeader={isLeader}
        isCoLeader={isCoLeader}
        onSelectManageMember={(m) => {
          setSelectedMember(m);
          setManageModalVisible(true);
        }}
        onOpenUserProfile={(m) => {
          setMembersModalVisible(false);
          navigation.navigate('UserProfile', { userId: m?.userId || m?._id });
        }}
        onInviteSent={(u) => {
          AlertService.show('Invitation Sent', `Invited ${u.name || 'user'} to ${myFamilyData?.name}!`, 'success');
        }}
        onClose={() => setMembersModalVisible(false)}
      />

      {/* CONGRATULATIONS JOINED FAMILY MODAL */}
      <CongratulationsJoinModal
        visible={Boolean(congratsFamily)}
        family={congratsFamily}
        onCheck={() => {
          setCongratsFamily(null);
          setActiveTab('myFamily');
        }}
        onClose={() => setCongratsFamily(null)}
      />

      {/* FAMILY NOTIFICATION POPUP */}
      <Modal
        visible={noticePopupVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setNoticePopupVisible(false)}
      >
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'center', padding: 28 }}>
          <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, padding: 20, alignItems: 'center' }}>
            <Text style={{ color: '#0F172A', fontSize: 17, fontWeight: '800', marginBottom: 10 }}>
              Family notification
            </Text>
            <Text style={{ color: '#475569', fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: 18 }}>
              {myFamilyData?.notice || 'Welcome to our Family!'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 10, width: '100%' }}>
              {(isLeader || isCoLeader) && (
                <TouchableOpacity
                  onPress={() => {
                    setNoticePopupVisible(false);
                    setNewNotice(myFamilyData?.notice || '');
                    setNoticeModalVisible(true);
                  }}
                  style={{ flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 11, borderRadius: 22, alignItems: 'center' }}
                >
                  <Text style={{ color: '#334155', fontWeight: '700' }}>Edit</Text>
                </TouchableOpacity>
              )}
              <TouchableOpacity
                onPress={() => setNoticePopupVisible(false)}
                style={{ flex: 1, backgroundColor: '#10B981', paddingVertical: 11, borderRadius: 22, alignItems: 'center' }}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800' }}>Confirm</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* MORE (...) ACTION SHEET MODAL */}
      <Modal
        visible={moreMenuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setMoreMenuVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setMoreMenuVisible(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
        >
          <View style={{ backgroundColor: '#FFFFFF', borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingBottom: 22 }}>
            {(isLeader || isCoLeader) && (
              <>
                <TouchableOpacity
                  onPress={() => {
                    setMoreMenuVisible(false);
                    setInviteModalVisible(true);
                  }}
                  style={{ paddingVertical: 16, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}
                >
                  <Text style={{ color: '#0F172A', fontSize: 15, fontWeight: '600' }}>Invite by ID</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => {
                    setMoreMenuVisible(false);
                    openEditFamilyModal();
                  }}
                  style={{ paddingVertical: 16, alignItems: 'center', borderBottomWidth: 1, borderBottomColor: '#F1F5F9' }}
                >
                  <Text style={{ color: '#0F172A', fontSize: 15, fontWeight: '600' }}>Edit Family</Text>
                </TouchableOpacity>
              </>
            )}
            <TouchableOpacity
              onPress={() => {
                setMoreMenuVisible(false);
                handleLeaveFamily();
              }}
              style={{ paddingVertical: 16, alignItems: 'center', borderBottomWidth: 6, borderBottomColor: '#F1F5F9' }}
            >
              <Text style={{ color: '#EF4444', fontSize: 15, fontWeight: '700' }}>Leave the family</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMoreMenuVisible(false)}
              style={{ paddingVertical: 15, alignItems: 'center' }}
            >
              <Text style={{ color: '#64748B', fontSize: 15, fontWeight: '600' }}>Cancel</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* JOIN REQUESTS MODAL (Leader/Co-Leader) */}
      <Modal
        visible={requestsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRequestsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Membership Applications 🛡️</Text>
              <TouchableOpacity onPress={() => setRequestsModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {pendingRequests.length === 0 ? (
              <View style={{ paddingVertical: 30, alignItems: 'center' }}>
                <Text style={{ color: '#94A3B8', fontSize: 13 }}>No pending join requests.</Text>
              </View>
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                {pendingRequests.map((reqItem) => (
                  <View key={reqItem._id} style={styles.requestCard}>
                    <Image
                      source={getUserAvatar({
                        avatar: reqItem.user?.avatar,
                        gender: reqItem.user?.gender,
                      })}
                      style={styles.reqAvatar}
                    />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.reqName}>{reqItem.user?.name || 'Applicant'}</Text>
                      <Text style={styles.reqMeta}>ID: {reqItem.user?.userId || '—'} • Lv.{reqItem.user?.level || 1}</Text>
                      <Text style={styles.reqMsg}>"{reqItem.message}"</Text>
                      <View style={styles.reqActionsRow}>
                        <TouchableOpacity
                          onPress={() => handleRequestAction(reqItem._id, 'accept')}
                          disabled={processingRequestId === reqItem._id}
                          style={styles.reqAcceptBtn}
                        >
                          <Text style={styles.reqAcceptText}>Accept ✓</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleRequestAction(reqItem._id, 'reject')}
                          disabled={processingRequestId === reqItem._id}
                          style={styles.reqRejectBtn}
                        >
                          <Text style={styles.reqRejectText}>Reject ✕</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  </View>
                ))}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* INVITE BY ID MODAL */}
      <Modal
        visible={inviteModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Invite Member to Clan 💌</Text>
              <TouchableOpacity onPress={() => setInviteModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>User Numeric ID</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 1002456"
              placeholderTextColor="#64748B"
              keyboardType="numeric"
              value={inviteNumericId}
              onChangeText={setInviteNumericId}
            />

            <TouchableOpacity
              onPress={handleInviteUser}
              disabled={inviting}
              style={styles.submitModalBtn}
            >
              {inviting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitModalBtnText}>Send Clan Invitation 👑</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* EDIT NOTICE MODAL */}
      <Modal
        visible={noticeModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setNoticeModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Publish Clan Notice 📢</Text>
              <TouchableOpacity onPress={() => setNoticeModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.modalInput, { height: 100, textAlignVertical: 'top' }]}
              placeholder="Write the announcement for all clan members..."
              placeholderTextColor="#64748B"
              multiline
              value={newNotice}
              onChangeText={setNewNotice}
            />

            <TouchableOpacity
              onPress={handleSaveNotice}
              disabled={savingNotice}
              style={styles.submitModalBtn}
            >
              {savingNotice ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.submitModalBtnText}>Save Notice</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* EDIT CLAN DETAILS MODAL */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '90%' }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Edit Family Profile ⚙️</Text>
              <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={styles.inputLabel}>Clan Avatar</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14 }}>
                <TouchableOpacity
                  onPress={() => handleUploadFamilyAvatar((url) => setEditAvatar(url))}
                  disabled={uploadingAvatar}
                  style={[styles.avatarPickWrapper, { justifyContent: 'center', alignItems: 'center', backgroundColor: '#26243A' }]}
                >
                  {uploadingAvatar ? (
                    <ActivityIndicator size="small" color="#A855F7" />
                  ) : (
                    <Icon name="camera-outline" size={22} color="#C084FC" />
                  )}
                </TouchableOpacity>
                {PRESET_AVATARS.map((url, i) => (
                  <TouchableOpacity
                    key={i}
                    onPress={() => setEditAvatar(url)}
                    style={[styles.avatarPickWrapper, editAvatar === url && styles.avatarPickSelected]}
                  >
                    <Image source={{ uri: url }} style={styles.avatarPickImg} />
                  </TouchableOpacity>
                ))}
                {editAvatar && !PRESET_AVATARS.includes(editAvatar) && (
                  <View style={[styles.avatarPickWrapper, styles.avatarPickSelected]}>
                    <Image source={{ uri: editAvatar }} style={styles.avatarPickImg} />
                  </View>
                )}
              </ScrollView>
              {isLeader && (
                <>
                  <Text style={styles.inputLabel}>Clan Name</Text>
                  <TextInput
                    style={styles.modalInput}
                    value={editName}
                    onChangeText={setEditName}
                    placeholder="Clan Name"
                    placeholderTextColor="#64748B"
                  />
                  <Text style={styles.inputLabel}>Badge Tag (Max 8 chars)</Text>
                  <TextInput
                    style={styles.modalInput}
                    maxLength={8}
                    value={editBadge}
                    onChangeText={setEditBadge}
                    placeholder="BADGE"
                    placeholderTextColor="#64748B"
                  />
                </>
              )}
              <Text style={styles.inputLabel}>Clan Slogan</Text>
              <TextInput
                style={styles.modalInput}
                value={editSlogan}
                onChangeText={setEditSlogan}
                placeholder="Clan slogan..."
                placeholderTextColor="#64748B"
              />
              <Text style={styles.inputLabel}>Announcement</Text>
              <TextInput
                style={[styles.modalInput, { height: 80, textAlignVertical: 'top' }]}
                multiline
                value={editNotice}
                onChangeText={setEditNotice}
                placeholder="Clan notice..."
                placeholderTextColor="#64748B"
              />
              <TouchableOpacity
                onPress={handleSaveEditFamily}
                disabled={savingEdit}
                style={styles.submitModalBtn}
              >
                {savingEdit ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Text style={styles.submitModalBtnText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* INSPECT CLAN DETAIL MODAL */}
      <Modal
        visible={inspectModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setInspectModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalBox, { maxHeight: '88%' }]}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Family Details 🛡️</Text>
              <TouchableOpacity onPress={() => setInspectModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            {loadingInspect || !inspectedFamily ? (
              <ActivityIndicator size="large" color="#A855F7" style={{ marginVertical: 40 }} />
            ) : (
              <ScrollView showsVerticalScrollIndicator={false}>
                <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 14 }}>
                  <Image source={{ uri: inspectedFamily.avatar }} style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: '#F59E0B' }} />
                  <View style={{ flex: 1, marginLeft: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      <Text style={styles.clanName}>{inspectedFamily.name}</Text>
                      <View style={styles.badgePill}>
                        <Text style={styles.badgePillText}>{inspectedFamily.badgeText || 'CLAN'}</Text>
                      </View>
                    </View>
                    <Text style={styles.clanSlogan}>{inspectedFamily.slogan || inspectedFamily.notice}</Text>
                    <Text style={{ color: '#FBBF24', fontSize: 12, fontWeight: '700', marginTop: 4 }}>
                      Lv.{inspectedFamily.level || 1} • Rank #{inspectedFamily.ranking || 1} • {inspectedFamily.memberCount || inspectedFamily.members?.length || 1}/{inspectedFamily.maxMembers || 20} Members
                    </Text>
                  </View>
                </View>

                <View style={styles.noticeCard}>
                  <Text style={styles.noticeTitle}>Clan Announcement</Text>
                  <Text style={styles.noticeBodyText}>{inspectedFamily.notice}</Text>
                </View>

                {inspectedRooms.length > 0 && (
                  <View style={styles.liveRoomsCard}>
                    <Text style={[styles.sectionHeading, { marginBottom: 8 }]}>Members On Air ({inspectedRooms.length})</Text>
                    {inspectedRooms.map((r, idx) => (
                      <View key={r._id || idx} style={styles.liveRoomRow}>
                        <Image source={getUserAvatar({ avatar: r.ownerId?.avatar || r.coverImage, gender: r.ownerId?.gender })} style={styles.liveHostAvatar} />
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={styles.liveRoomTitle} numberOfLines={1}>{r.title}</Text>
                          <Text style={styles.liveHostName}>Host: {r.hostName || r.ownerId?.name}</Text>
                        </View>
                        <TouchableOpacity onPress={() => handleEnterClanRoom(r)} style={styles.enterRoomBtn}>
                          <Text style={styles.enterRoomBtnText}>Enter 🎙️</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                )}

                <Text style={[styles.sectionHeading, { marginBottom: 8 }]}>
                  Members ({inspectedFamily.members?.length || 1})
                </Text>
                {(inspectedFamily.members || []).slice(0, 20).map((m, idx) => (
                  <TouchableOpacity
                    key={m._id || idx}
                    style={styles.memberCard}
                    onPress={() => {
                      setInspectModalVisible(false);
                      navigation.navigate('UserProfile', { userId: m.userId || m._id });
                    }}
                  >
                    <Image source={getUserAvatar({ avatar: m.avatar || m.image, gender: m.gender })} style={styles.memberAvatar} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.memberName}>{m.name}</Text>
                      <Text style={styles.memberMeta}>ID: {m.userId || '—'} • Lv.{m.level || 1}</Text>
                    </View>
                    <Icon name="chevron-forward" size={16} color="#94A3B8" />
                  </TouchableOpacity>
                ))}

                {String(myFamilyData?._id || '') !== String(inspectedFamily._id) && !myFamilyData && (
                  <TouchableOpacity
                    onPress={() => handleRequestJoin(inspectedFamily)}
                    disabled={applyingId === inspectedFamily._id}
                    style={[styles.submitModalBtn, { marginTop: 10 }]}
                  >
                    <Text style={styles.submitModalBtnText}>
                      {applyingId === inspectedFamily._id ? 'Sending...' : 'Apply to Join Clan 🛡️'}
                    </Text>
                  </TouchableOpacity>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* MANAGE MEMBER MODAL */}
      <Modal
        visible={manageModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setManageModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Manage {selectedMember?.name || 'Member'}</Text>
              <TouchableOpacity onPress={() => setManageModalVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            {managing ? (
              <ActivityIndicator size="large" color="#A855F7" style={{ marginVertical: 30 }} />
            ) : (
              <View style={{ gap: 12, marginTop: 10 }}>
                <TouchableOpacity
                  onPress={() => handleMemberAction('promote_co_leader')}
                  style={styles.actionRowBtn}
                >
                  <Icon name="star" size={20} color="#8B5CF6" />
                  <Text style={styles.actionRowText}>Promote to Co-Leader</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleMemberAction('demote_co_leader')}
                  style={styles.actionRowBtn}
                >
                  <Icon name="arrow-down" size={20} color="#64748B" />
                  <Text style={styles.actionRowText}>Demote to Member</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleMemberAction('transfer_leader')}
                  style={styles.actionRowBtn}
                >
                  <Icon name="shield" size={20} color="#F59E0B" />
                  <Text style={styles.actionRowText}>Transfer Leadership 👑</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleMemberAction('kick')}
                  style={[styles.actionRowBtn, { borderColor: 'rgba(239, 68, 68, 0.3)' }]}
                >
                  <Icon name="trash" size={20} color="#EF4444" />
                  <Text style={[styles.actionRowText, { color: '#EF4444' }]}>Kick from Clan</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0F0E17',
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
  },
  navRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  navTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  createPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    gap: 4,
  },
  createPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    borderRadius: 24,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    alignItems: 'center',
    borderRadius: 20,
  },
  tabBtnActive: {
    backgroundColor: '#6D28D9',
  },
  tabBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  tabBtnTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 60,
  },
  loadingBox: {
    paddingVertical: 60,
    alignItems: 'center',
  },
  loadingText: {
    marginTop: 12,
    fontSize: 14,
    color: '#94A3B8',
  },
  inviteBannerCard: {
    backgroundColor: '#311042',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  inviteBannerTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FBBF24',
  },
  inviteBannerSub: {
    fontSize: 12,
    color: '#E9D5FF',
    marginTop: 2,
  },
  inviteActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    justifyContent: 'flex-end',
  },
  acceptInviteBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 14,
  },
  acceptInviteText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  declineInviteBtn: {
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  declineInviteText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#94A3B8',
  },
  pendingAdminCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
  },
  pendingAdminTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FBBF24',
  },
  pendingAdminSub: {
    fontSize: 11,
    color: '#FEF3C7',
    marginTop: 3,
    lineHeight: 16,
  },
  clanHeroCard: {
    borderRadius: 20,
    padding: 16,
    marginBottom: 14,
  },
  clanHeroTop: {
    flexDirection: 'row',
  },
  clanAvatarWrapper: {
    position: 'relative',
  },
  clanAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  clanLevelBadge: {
    position: 'absolute',
    bottom: -4,
    alignSelf: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  clanLevelText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  clanMetaCol: {
    flex: 1,
    marginLeft: 14,
    justifyContent: 'center',
  },
  clanTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  clanName: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  badgePill: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  badgePillText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#000000',
  },
  clanSlogan: {
    fontSize: 12,
    color: '#E9D5FF',
    marginTop: 4,
  },
  rankPillRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  heroPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
  },
  heroPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  expBox: {
    marginTop: 14,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  expHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  expLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#D8B4FE',
  },
  expValue: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  expTrack: {
    height: 7,
    borderRadius: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    overflow: 'hidden',
  },
  expFill: {
    height: '100%',
    borderRadius: 4,
  },
  managementBar: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 14,
  },
  managePillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#26243A',
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.1)',
  },
  managePillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  checkinCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    marginBottom: 14,
  },
  checkinLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  checkinHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  checkinSub: {
    fontSize: 11,
    color: '#C7D2FE',
    marginTop: 2,
  },
  checkinBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
  },
  checkinBtnActive: {
    backgroundColor: '#F59E0B',
  },
  checkinBtnDisabled: {
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
  },
  checkinBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  liveRoomsCard: {
    backgroundColor: '#1C1428',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.3)',
  },
  liveRoomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#261B33',
    padding: 10,
    borderRadius: 12,
    marginTop: 8,
  },
  liveHostAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#EF4444',
  },
  liveRoomTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  liveHostName: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  enterRoomBtn: {
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  enterRoomBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyLiveBox: {
    paddingVertical: 12,
  },
  emptyLiveText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    fontStyle: 'italic',
  },
  noticeCard: {
    backgroundColor: '#1E1B2E',
    borderRadius: 16,
    padding: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(168, 85, 247, 0.15)',
  },
  noticeHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  noticeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F59E0B',
    marginLeft: 6,
  },
  noticeEditBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  noticeEditText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#A855F7',
  },
  noticeBodyText: {
    fontSize: 12,
    color: '#CBD5E1',
    lineHeight: 18,
  },
  sectionHeaderRow: {
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  memberCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181726',
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  memberRankNum: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
    width: 24,
    textAlign: 'center',
  },
  memberAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  memberName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  roleTag: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  roleTagText: {
    fontSize: 9,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  memberMeta: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  lvlPill: {
    backgroundColor: 'rgba(168, 85, 247, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  lvlPillText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#C084FC',
  },
  manageIconBtn: {
    padding: 8,
  },
  clanActionsRow: {
    marginTop: 16,
    alignItems: 'center',
  },
  leaveClanBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(239, 68, 68, 0.4)',
  },
  leaveClanBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#EF4444',
  },
  podiumContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'flex-end',
    marginBottom: 20,
    paddingVertical: 12,
  },
  podiumCol: {
    alignItems: 'center',
    width: width * 0.28,
  },
  podiumAvatarWrap: {
    position: 'relative',
    borderRadius: 36,
  },
  podiumAvatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
  },
  podiumRankBadge: {
    position: 'absolute',
    bottom: -4,
    right: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  podiumRankText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  podiumName: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    marginTop: 8,
    textAlign: 'center',
  },
  podiumScore: {
    fontSize: 10,
    color: '#F472B6',
    marginTop: 2,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E1B2E',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    marginLeft: 8,
    fontSize: 13,
    color: '#FFFFFF',
  },
  familyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181726',
    borderRadius: 16,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  rankPill: {
    width: 28,
    alignItems: 'center',
  },
  rankPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
  },
  famAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  famName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  famSlogan: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  famStatsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 4,
  },
  famMembers: {
    fontSize: 10,
    color: '#CBD5E1',
  },
  famDiamonds: {
    fontSize: 10,
    color: '#F472B6',
    fontWeight: '600',
  },
  joinBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 16,
  },
  joinBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  joinedPill: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
  },
  joinedPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: 40,
    paddingHorizontal: 20,
  },
  emptyCrestCircle: {
    width: 100,
    height: 100,
    borderRadius: 50,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 20,
  },
  emptyActionsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 24,
  },
  emptyExploreBtn: {
    backgroundColor: '#1E1B2E',
    borderWidth: 1,
    borderColor: '#6D28D9',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 24,
  },
  emptyExploreBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  emptyCreateBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 24,
  },
  emptyCreateBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    justifyContent: 'flex-end',
  },
  modalBox: {
    backgroundColor: '#181726',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    maxHeight: '85%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  feeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    marginBottom: 14,
  },
  feeBannerTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  feeBannerSub: {
    fontSize: 11,
    color: '#FDE68A',
    marginTop: 2,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
    marginBottom: 6,
  },
  avatarPickWrapper: {
    marginRight: 10,
    borderRadius: 25,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  avatarPickSelected: {
    borderColor: '#F59E0B',
  },
  avatarPickImg: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  modalInput: {
    backgroundColor: '#26243A',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#FFFFFF',
    marginBottom: 14,
  },
  nicheTipsBox: {
    backgroundColor: '#1F1B30',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  nicheTipsHeading: {
    fontSize: 12,
    fontWeight: '700',
    color: '#E2E8F0',
    marginBottom: 6,
  },
  nicheTipItem: {
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 17,
    marginBottom: 3,
  },
  submitModalBtn: {
    backgroundColor: '#7C3AED',
    paddingVertical: 13,
    borderRadius: 20,
    alignItems: 'center',
    marginTop: 6,
  },
  submitModalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  levelGuideSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 12,
    lineHeight: 18,
  },
  levelCardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#26243A',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  levelCardBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  levelCardBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  levelCardName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  levelCardReq: {
    fontSize: 11,
    color: '#CBD5E1',
    marginTop: 2,
  },
  levelCardPerk: {
    fontSize: 11,
    color: '#FBBF24',
    marginTop: 3,
    fontWeight: '600',
  },
  howToEarnBox: {
    backgroundColor: '#1A1829',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },
  howToEarnTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    marginBottom: 6,
  },
  howToEarnItem: {
    fontSize: 11,
    color: '#94A3B8',
    lineHeight: 17,
    marginBottom: 4,
  },
  requestCard: {
    flexDirection: 'row',
    backgroundColor: '#26243A',
    padding: 12,
    borderRadius: 14,
    marginBottom: 10,
  },
  reqAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  reqName: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reqMeta: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  reqMsg: {
    fontSize: 11,
    color: '#CBD5E1',
    fontStyle: 'italic',
    marginTop: 4,
  },
  reqActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  reqAcceptBtn: {
    backgroundColor: '#10B981',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  reqAcceptText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  reqRejectBtn: {
    backgroundColor: 'rgba(239, 68, 68, 0.2)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 12,
  },
  reqRejectText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#EF4444',
  },
  actionRowBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#26243A',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.05)',
  },
  actionRowText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  createPageRoot: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  createPageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  createPageBackBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createPageTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  createPageScroll: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 24,
  },
  createAvatarBox: {
    width: 112,
    height: 112,
    borderRadius: 14,
    backgroundColor: '#F3F4F6',
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
    overflow: 'hidden',
    position: 'relative',
  },
  createAvatarPreview: {
    width: '100%',
    height: '100%',
  },
  createAvatarEditBadge: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(17, 24, 39, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  createAvatarLabel: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '500',
    color: '#4B5563',
  },
  createFieldTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  createFieldHelper: {
    fontSize: 12,
    color: '#4B5563',
    lineHeight: 17,
    marginBottom: 8,
    marginTop: -2,
  },
  createInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 14,
    height: 46,
    marginBottom: 18,
  },
  createInputField: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    paddingVertical: 0,
  },
  createCounterText: {
    fontSize: 12,
    color: '#6B7280',
    marginLeft: 8,
  },
  createTextAreaBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 10,
    minHeight: 112,
    marginBottom: 20,
  },
  createTextAreaField: {
    flex: 1,
    fontSize: 14,
    color: '#111827',
    textAlignVertical: 'top',
    minHeight: 72,
    paddingVertical: 0,
  },
  createAreaCounterText: {
    fontSize: 12,
    color: '#6B7280',
    textAlign: 'right',
    marginTop: 4,
  },
  createTipsBox: {
    marginBottom: 12,
  },
  createTipsHeading: {
    fontSize: 12,
    fontWeight: '600',
    color: '#D97706',
    marginBottom: 4,
  },
  createTipLine: {
    fontSize: 12,
    lineHeight: 18,
    color: '#D97706',
    marginBottom: 2,
  },
  createBottomBar: {
    paddingHorizontal: 24,
    paddingTop: 10,
    backgroundColor: '#FFFFFF',
  },
  createBottomPillBtn: {
    height: 48,
    borderRadius: 24,
    backgroundColor: '#7C3AED',
    justifyContent: 'center',
    alignItems: 'center',
  },
  createBottomPillBtnDisabled: {
    backgroundColor: '#D1D5DB',
  },
  createBottomPillText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
  underReviewContainer: {
    paddingTop: 8,
  },
  underReviewCard: {
    backgroundColor: '#1E1B33',
    borderRadius: 22,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.35)',
  },
  underReviewIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: 'rgba(245, 158, 11, 0.14)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  underReviewStatusPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderColor: '#F59E0B',
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
  },
  underReviewStatusText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FBBF24',
    letterSpacing: 0.8,
  },
  underReviewTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  underReviewSubtitle: {
    fontSize: 13,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 19,
    marginTop: 8,
    marginBottom: 18,
  },
  underReviewPreviewBox: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#26243A',
    borderRadius: 16,
    padding: 14,
    marginBottom: 18,
  },
  underReviewAvatar: {
    width: 58,
    height: 58,
    borderRadius: 14,
    backgroundColor: '#374151',
  },
  underReviewClanName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  underReviewNotice: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 4,
    lineHeight: 16,
  },
  underReviewMeta: {
    fontSize: 11,
    color: '#FBBF24',
    marginTop: 6,
    fontWeight: '600',
  },
  underReviewBtnsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
  },
  underReviewRefreshBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#7C3AED',
  },
  underReviewRefreshText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  underReviewExploreBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: 44,
    borderRadius: 22,
    backgroundColor: '#2D2946',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
  },
  underReviewExploreText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#E2E8F0',
  },
});
