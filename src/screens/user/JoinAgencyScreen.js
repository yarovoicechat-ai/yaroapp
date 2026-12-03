import React, { useState, useCallback, useContext } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  StatusBar,
  Image,
  Clipboard,
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  Modal,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { launchCamera, launchImageLibrary } from 'react-native-image-picker';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { uploadToCloudinary } from '../../utils/cloudinaryUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { resolveMediaUrl } from '../../utils/assetUrl';

const yaroAppIcon = require('../../assets/app_icon.png');

const MethodRibbon = ({ label }) => (
  <View style={styles.ribbonWrapper}>
    <View style={styles.ribbonFold} />
    <LinearGradient
      colors={['#00B83E', '#048A30']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={styles.ribbonMain}
    >
      <Text style={styles.ribbonText}>{label}</Text>
    </LinearGradient>
    <View style={styles.ribbonTip} />
  </View>
);

export default function JoinAgencyScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 28);
  const { user, refreshUser } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [joinInfo, setJoinInfo] = useState({
    userId: user?.userId || '',
    displayId: user?.userId || '',
    name: user?.name || '',
    phoneNumber: user?.phoneNumber || '',
    hostCode: user?.hostCode || '',
    isHost: Boolean(user?.isHost),
    isChangeAgencyEnabled: true,
    isBecomeAgencyEnabled: true,
    currentAgency: null,
    pendingAgency: null,
    pendingInvitations: [],
  });

  // Method 1 Search & Bottom Sheet Modal (Screenshot 1)
  const [agencyUserIdInput, setAgencyUserIdInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundAgency, setFoundAgency] = useState(null);
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);

  // Fields above Reminder in Screenshot 1 Modal
  const [applicantName, setApplicantName] = useState(user?.name || '');
  const [whatsappNumber, setWhatsappNumber] = useState(user?.phoneNumber || '');
  const [hostCategories, setHostCategories] = useState(['room']); // 'room' | 'live' (multi-select)
  const [verificationVideo, setVerificationVideo] = useState(null);
  const [uploadingVideo, setUploadingVideo] = useState(false);

  const [submittingJoin, setSubmittingJoin] = useState(false);
  const [processingInviteId, setProcessingInviteId] = useState(null);
  const [justSubmittedToast, setJustSubmittedToast] = useState(null);
  const [showMethodViewOverride, setShowMethodViewOverride] = useState(false);

  const fetchJoinInfo = useCallback(async (isPull = false) => {
    try {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      const res = await apiUtil.get('/agency/join-info', { suppressGlobalError: true });
      if (res?.data?.success && res.data.data) {
        const data = res.data.data;
        setJoinInfo(data);
        if (!applicantName && data.name) setApplicantName(data.name);
        if (!whatsappNumber && data.phoneNumber) setWhatsappNumber(data.phoneNumber);
      }
    } catch (err) {
      console.log('JoinAgency info fetch:', err?.response?.data?.message || err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchJoinInfo(false);
    }, [fetchJoinInfo])
  );

  const handleCopy = (label, value) => {
    const str = String(value || '').trim();
    if (!str) return;
    Clipboard.setString(str);
    AlertService.show('Copied', `${label} (${str}) copied to clipboard!`, 'success');
  };

  const toggleHostCategory = (catKey) => {
    setHostCategories((prev) => {
      if (prev.includes(catKey)) {
        if (prev.length === 1) {
          AlertService.show('Required', 'Please select at least one hosting category.', 'info');
          return prev;
        }
        return prev.filter((c) => c !== catKey);
      }
      return [...prev, catKey];
    });
  };

  const handlePickVerificationVideo = async (sourceType) => {
    try {
      const options = {
        mediaType: 'video',
        videoQuality: 'medium',
        durationLimit: 60,
      };
      const result =
        sourceType === 'camera'
          ? await launchCamera(options)
          : await launchImageLibrary(options);

      if (result?.didCancel) return;
      if (result?.errorCode) {
        AlertService.show('Video Error', result.errorMessage || 'Unable to access video.', 'error');
        return;
      }
      const asset = result?.assets?.[0];
      if (asset?.uri) {
        setVerificationVideo({
          uri: asset.uri,
          name: asset.fileName || `host_intro_${Date.now()}.mp4`,
          type: asset.type || 'video/mp4',
          duration: asset.duration || 0,
        });
      }
    } catch (err) {
      AlertService.show('Video Error', 'Could not capture or select video. Please try again.', 'error');
    }
  };

  const handleSearchAgency = async () => {
    const trimmed = agencyUserIdInput.trim();
    if (!trimmed) {
      setSearchError("Please enter Agency's User ID");
      return;
    }
    try {
      setSearching(true);
      setSearchError('');
      const res = await apiUtil.get('/agency/search', {
        params: { query: trimmed },
        suppressGlobalError: true,
      });
      if (res?.data?.success && res.data.data?.agency) {
        setFoundAgency(res.data.data.agency);
        if (!applicantName) setApplicantName(joinInfo.name || user?.name || '');
        if (!whatsappNumber) setWhatsappNumber(joinInfo.phoneNumber || user?.phoneNumber || '');
        setConfirmModalVisible(true);
      } else {
        setSearchError(res?.data?.message || 'Agency not found. Please check the User ID.');
      }
    } catch (err) {
      setSearchError(
        err?.response?.data?.message || 'No agency found for this User ID. Please verify with your agency.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleConfirmJoinAgency = async () => {
    if (!foundAgency?.id) return;
    if (!applicantName.trim()) {
      AlertService.show('Required', 'Please enter your Name.', 'warning');
      return;
    }
    if (!whatsappNumber.trim() || whatsappNumber.replace(/\D/g, '').length < 8) {
      AlertService.show('Required', 'Please enter a valid WhatsApp Number.', 'warning');
      return;
    }
    const includesLive = hostCategories.includes('live');
    if (includesLive && !verificationVideo) {
      AlertService.show(
        'Video Required',
        'Live Host select karne par apna ek short verification video record ya upload karna zaroori hai.',
        'warning'
      );
      return;
    }

    try {
      setSubmittingJoin(true);
      let uploadedVideoUrl = '';
      if (includesLive && verificationVideo) {
        setUploadingVideo(true);
        uploadedVideoUrl = await uploadToCloudinary(verificationVideo, 'raw');
        setUploadingVideo(false);
      }

      const res = await apiUtil.post(
        '/agency/join-request',
        {
          agencyId: foundAgency.id,
          fullName: applicantName.trim(),
          whatsappNumber: whatsappNumber.trim(),
          hostCategories,
          verificationVideoUrl: uploadedVideoUrl,
        },
        { suppressGlobalError: true }
      );

      if (res?.data?.success) {
        const joinedNow = Boolean(res.data.data?.joinedImmediately);
        setConfirmModalVisible(false);
        setShowMethodViewOverride(false);
        setJustSubmittedToast({
          agencyName: foundAgency.name,
          agencyId: foundAgency.ownerUserId || foundAgency.code,
          joinedNow,
        });
        setAgencyUserIdInput('');
        setVerificationVideo(null);
        if (typeof refreshUser === 'function') {
          refreshUser().catch(() => {});
        }
        fetchJoinInfo(false);
      } else {
        AlertService.show('Notice', res?.data?.message || 'Could not submit request.', 'warning');
      }
    } catch (err) {
      AlertService.show(
        'Join Failed',
        err?.response?.data?.message || 'Could not submit join request. Please try again.',
        'error'
      );
    } finally {
      setUploadingVideo(false);
      setSubmittingJoin(false);
    }
  };

  const handleAcceptInvitation = async (invitationId, agencyName) => {
    try {
      setProcessingInviteId(invitationId);
      const res = await apiUtil.post(
        `/agency/invitations/${invitationId}/accept`,
        {},
        { suppressGlobalError: true }
      );
      if (res?.data?.success) {
        AlertService.show('Welcome!', res.data.message || `You joined ${agencyName}!`, 'success');
        if (typeof refreshUser === 'function') {
          refreshUser().catch(() => {});
        }
        fetchJoinInfo(false);
      } else {
        AlertService.show('Error', res?.data?.message || 'Could not accept invitation.', 'error');
      }
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || 'Failed to accept invitation.', 'error');
    } finally {
      setProcessingInviteId(null);
    }
  };

  const handleDeclineInvitation = async (invitationId) => {
    try {
      setProcessingInviteId(invitationId);
      const res = await apiUtil.post(
        `/agency/invitations/${invitationId}/decline`,
        {},
        { suppressGlobalError: true }
      );
      if (res?.data?.success) {
        AlertService.show('Updated', 'Request cancelled.', 'info');
        fetchJoinInfo(false);
      }
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || 'Could not cancel request.', 'error');
    } finally {
      setProcessingInviteId(null);
    }
  };

  const shownUserId = String(joinInfo.userId || user?.userId || '—');
  const shownHostCode = String(joinInfo.hostCode || user?.hostCode || (loading ? '...' : '—'));
  const currentAgency = joinInfo.currentAgency;
  const pendingAgency = joinInfo.pendingAgency;
  const displayLetterAgency = currentAgency || pendingAgency;
  const isApprovedInAgency = Boolean(currentAgency && joinInfo.isHost);
  const pendingInvitations = Array.isArray(joinInfo.pendingInvitations) ? joinInfo.pendingInvitations : [];
  const showChangeAgency = joinInfo.isChangeAgencyEnabled !== false;
  const showBecomeAgency = joinInfo.isBecomeAgencyEnabled !== false;

  // ── SCREENSHOT 2 VIEW: Congratulations / Welcome Letter Screen ─────────────
  if (displayLetterAgency && !showMethodViewOverride) {
    const agencyDisplayId = String(displayLetterAgency.ownerUserId || displayLetterAgency.code || '—');
    return (
      <View style={styles.root}>
        <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />

        <LinearGradient
          colors={['#A7F3D0', '#D1FAE5', '#ECFDF5', '#F3F6F5']}
          locations={[0, 0.28, 0.52, 1]}
          style={StyleSheet.absoluteFillObject}
        />

        {/* Header */}
        <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
          <TouchableOpacity
            onPress={() => navigation.goBack()}
            style={styles.backBtn}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Icon name="chevron-back" size={26} color="#111827" />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Join Agency</Text>
          <TouchableOpacity
            style={styles.codeMiniBtn}
            activeOpacity={0.75}
            onPress={() => setShowMethodViewOverride(true)}
          >
            <Text style={styles.codeMiniBtnText}>My Code</Text>
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 30 }]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => fetchJoinInfo(true)}
              tintColor="#00B83E"
              colors={['#00B83E']}
            />
          }
        >
          {/* Top Notification Toast Banner (Matching Screenshot 2 top bar) */}
          {justSubmittedToast ? (
            <View style={styles.topToastBanner}>
              <Image source={yaroAppIcon} style={styles.toastLogo} />
              <View style={{ flex: 1 }}>
                <Text style={styles.toastTitle}>Yaro Team</Text>
                <Text style={styles.toastSub} numberOfLines={1}>
                  {justSubmittedToast.joinedNow
                    ? `You have successfully joined the agency: ${justSubmittedToast.agencyName} [ID:${justSubmittedToast.agencyId}]`
                    : `Request sent to agency: ${justSubmittedToast.agencyName} [ID:${justSubmittedToast.agencyId}]`}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.toastViewBtn}
                onPress={() => setJustSubmittedToast(null)}
              >
                <Text style={styles.toastViewBtnText}>View</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {/* Congratulations Header + Envelope Ribbon */}
          <View style={styles.congratsHeroWrap}>
            <View style={{ flex: 1 }}>
              <Text style={styles.congratsTitle}>Congratulations</Text>
              <Text style={styles.congratsSub}>
                {isApprovedInAgency
                  ? 'You have joined the Agency'
                  : 'Request Sent — Waiting Agency Approval'}
              </Text>
              {!isApprovedInAgency ? (
                <View style={styles.approvalPendingPill}>
                  <Icon name="time-outline" size={13} color="#92400E" />
                  <Text style={styles.approvalPendingText}>
                    Host Center will unlock once Agency approves
                  </Text>
                </View>
              ) : (
                <TouchableOpacity
                  style={styles.hostUnlockedPill}
                  activeOpacity={0.85}
                  onPress={() => navigation.navigate('HostCenter')}
                >
                  <Icon name="checkmark-circle" size={14} color="#FFFFFF" />
                  <Text style={styles.hostUnlockedText}>Open Host Center →</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Golden Seal Badge */}
            <View style={styles.sealOuter}>
              <LinearGradient
                colors={['#FDE047', '#CA8A04', '#FEF08A']}
                style={styles.sealGoldRing}
              >
                <View style={styles.sealInner}>
                  <Image source={yaroAppIcon} style={styles.sealLogo} resizeMode="cover" />
                </View>
              </LinearGradient>
            </View>
          </View>

          {/* Warm Cream Welcome Letter Card (Matching Screenshot 2) */}
          <View style={styles.letterCard}>
            <Text style={styles.letterDear}>
              Dear <Text style={styles.letterDearName}>{joinInfo.name || user?.name || 'Host'}</Text>
            </Text>

            <Text style={styles.letterBody}>
              Welcome to our agency! We&apos;re very happy to have you on board.
            </Text>

            <Text style={styles.letterBody}>
              From today onward, we look forward to working and growing together with you, supporting your work, and building a truly win-win partnership.
            </Text>

            <Text style={styles.letterBody}>
              Wishing us a smooth and successful journey ahead!
            </Text>

            <View style={styles.letterFooter}>
              <Text style={styles.bestRegards}>Best regards</Text>
              <View style={styles.letterAgencyRow}>
                <Image
                  source={{
                    uri:
                      resolveMediaUrl(displayLetterAgency.logo) ||
                      'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                  }}
                  style={styles.letterAgencyLogo}
                />
                <View>
                  <Text style={styles.letterAgencyName}>{displayLetterAgency.name}</Text>
                  <Text style={styles.letterAgencyId}>ID: {agencyDisplayId}</Text>
                </View>
              </View>
            </View>
          </View>

          {/* Options Card: Change Agency & Become Agency (Controlled from Management Panel!) */}
          {(showChangeAgency || showBecomeAgency) ? (
            <View style={styles.optionsCard}>
              {showChangeAgency ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.optionRow}
                  onPress={() =>
                    navigation.navigate('ChangeAgency', { agency: displayLetterAgency })
                  }
                >
                  <View style={[styles.optionIconCircle, { backgroundColor: '#FEF3C7' }]}>
                    <MaterialCommunityIcons name="swap-horizontal" size={20} color="#F59E0B" />
                  </View>
                  <Text style={styles.optionLabel}>Change Agency</Text>
                  <Icon name="chevron-forward" size={19} color="#9CA3AF" />
                </TouchableOpacity>
              ) : null}

              {showChangeAgency && showBecomeAgency ? <View style={styles.optionDivider} /> : null}

              {showBecomeAgency ? (
                <TouchableOpacity
                  activeOpacity={0.75}
                  style={styles.optionRow}
                  onPress={() =>
                    navigation.navigate('BecomeAgency', { agency: displayLetterAgency })
                  }
                >
                  <View style={[styles.optionIconCircle, { backgroundColor: '#DCFCE7' }]}>
                    <MaterialCommunityIcons name="shield-star" size={20} color="#00B83E" />
                  </View>
                  <Text style={styles.optionLabel}>Become Agency</Text>
                  <Icon name="chevron-forward" size={19} color="#9CA3AF" />
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </View>
    );
  }

  // ── MAIN VIEW: Method 1 & Method 2 + Screenshot 1 Confirm Modal ────────────
  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />

      <LinearGradient
        colors={['#B8F5B1', '#DDFCE0', '#F3F6F5', '#F3F6F5']}
        locations={[0, 0.24, 0.44, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity
          onPress={() => {
            if (showMethodViewOverride && displayLetterAgency) {
              setShowMethodViewOverride(false);
            } else {
              navigation.goBack();
            }
          }}
          style={styles.backBtn}
          activeOpacity={0.7}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chevron-back" size={26} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Join Agency</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchJoinInfo(true)}
            tintColor="#00B83E"
            colors={['#00B83E']}
          />
        }
      >
        {/* Hero Emerald Banner Card */}
        <View style={styles.heroBannerOuter}>
          <LinearGradient
            colors={['#064E22', '#03712D', '#023817']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            <View style={styles.heroGlowCircle} />
            <View style={styles.heroRow}>
              <View style={styles.heroTextCol}>
                <Text style={styles.heroTitle}>Join Yaro{'\n'}Agency</Text>
                <Text style={styles.heroSubtitle}>Unlock more ways to make money</Text>
              </View>

              <View style={styles.heroBadgeTilt}>
                <LinearGradient
                  colors={['#FEF08A', '#D97706', '#FDE047']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.heroBadgeFrame}
                >
                  <View style={styles.heroBadgeInner}>
                    <Image source={yaroAppIcon} style={styles.heroBadgeIcon} resizeMode="cover" />
                  </View>
                </LinearGradient>
              </View>
            </View>
          </LinearGradient>
        </View>

        <Text style={styles.sectionHeading}>Choose Method 1 or Method 2</Text>

        {/* METHOD 1 CARD */}
        <View style={styles.methodCard}>
          <MethodRibbon label="Method 1" />

          <Text style={styles.cardHeading}>Enter agency&apos;s User ID to join</Text>
          <View style={styles.cardDivider} />

          <Text style={styles.inputLabel}>Agency&apos;s User ID (provided by agency)</Text>
          <View style={styles.inputWrap}>
            <TextInput
              style={styles.textInput}
              placeholder="Please enter"
              placeholderTextColor="#B0B7C3"
              value={agencyUserIdInput}
              onChangeText={(txt) => {
                setAgencyUserIdInput(txt);
                if (searchError) setSearchError('');
              }}
              returnKeyType="search"
              onSubmitEditing={handleSearchAgency}
              autoCapitalize="none"
              autoCorrect={false}
            />
            {agencyUserIdInput.length > 0 ? (
              <TouchableOpacity
                onPress={() => {
                  setAgencyUserIdInput('');
                  setSearchError('');
                }}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name="close-circle" size={19} color="#9CA3AF" />
              </TouchableOpacity>
            ) : null}
          </View>

          {searchError ? <Text style={styles.errorText}>{searchError}</Text> : null}

          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.searchBtn, searching && { opacity: 0.75 }]}
            onPress={handleSearchAgency}
            disabled={searching}
          >
            {searching ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.searchBtnText}>Search</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* METHOD 2 CARD */}
        <View style={styles.methodCard}>
          <MethodRibbon label="Method 2" />

          <Text style={styles.cardHeading}>Waiting for Agency invitation</Text>
          <View style={styles.cardDivider} />

          <Text style={styles.method2Subtitle}>
            You are required to provide your ID and host code to the agency.
          </Text>

          <View style={styles.credentialsBox}>
            <View style={styles.credRow}>
              <Text style={styles.credLabel}>User ID: </Text>
              <Text style={styles.credValue} selectable>
                {shownUserId}
              </Text>
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.copyIconBtn}
                onPress={() => handleCopy('User ID', shownUserId)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialCommunityIcons name="content-copy" size={17} color="#00B83E" />
              </TouchableOpacity>
            </View>

            <View style={[styles.credRow, { marginTop: 10 }]}>
              <Text style={styles.credLabel}>Host Code: </Text>
              {loading && !joinInfo.hostCode ? (
                <ActivityIndicator size="small" color="#00B83E" style={{ marginHorizontal: 6 }} />
              ) : (
                <Text style={styles.credValue} selectable>
                  {shownHostCode}
                </Text>
              )}
              <TouchableOpacity
                activeOpacity={0.7}
                style={styles.copyIconBtn}
                onPress={() => handleCopy('Host Code', shownHostCode)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <MaterialCommunityIcons name="content-copy" size={17} color="#00B83E" />
              </TouchableOpacity>
            </View>
          </View>
        </View>

        {/* Pending Method 2 Invitations from Agencies */}
        {pendingInvitations.filter((inv) => inv.status === 'INVITED').length > 0 ? (
          <View style={styles.invitationsSection}>
            <Text style={styles.invitationsHeading}>Agency Invitations Received</Text>
            {pendingInvitations
              .filter((inv) => inv.status === 'INVITED')
              .map((inv) => {
                const isBusy = processingInviteId === inv.id;
                return (
                  <View key={inv.id} style={styles.invitationCard}>
                    <View style={styles.resultTopRow}>
                      <Image
                        source={{
                          uri:
                            resolveMediaUrl(inv.agencyLogo) ||
                            'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                        }}
                        style={styles.agencyResultAvatar}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.agencyResultName} numberOfLines={1}>
                          {inv.agencyName}
                        </Text>
                        <Text style={styles.agencyResultMeta}>Code: {inv.agencyCode}</Text>
                        <Text style={[styles.inviteStatusText, { color: '#059669' }]}>
                          ✨ Invited you to join as Official Host
                        </Text>
                      </View>
                    </View>
                    <View style={styles.inviteActionRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={[styles.acceptBtn, isBusy && { opacity: 0.7 }]}
                        onPress={() => handleAcceptInvitation(inv.id, inv.agencyName)}
                        disabled={isBusy}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.acceptBtnText}>Accept &amp; Join</Text>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        activeOpacity={0.8}
                        style={styles.declineBtn}
                        onPress={() => handleDeclineInvitation(inv.id)}
                        disabled={isBusy}
                      >
                        <Text style={styles.declineBtnText}>Decline</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
          </View>
        ) : null}
      </ScrollView>

      {/* SCREENSHOT 1: Bottom Sheet Modal (Agency Details + Name, WhatsApp, 2 Categories, Conditional Live Video + Reminder) */}
      <Modal
        visible={confirmModalVisible && Boolean(foundAgency)}
        transparent
        animationType="slide"
        onRequestClose={() => setConfirmModalVisible(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.sheetBackdrop}
            activeOpacity={1}
            onPress={() => setConfirmModalVisible(false)}
          />
          <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            style={styles.sheetContainer}
          >
            {/* Sheet Header */}
            <View style={styles.sheetHeader}>
              <View style={{ width: 28 }} />
              <Text style={styles.sheetTitle}>Join Agency</Text>
              <TouchableOpacity
                onPress={() => setConfirmModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Icon name="close" size={24} color="#111827" />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ paddingBottom: 12 }}
            >
              {/* Found Agency Card (Matching Screenshot 1) */}
              {foundAgency ? (
                <View style={styles.sheetAgencyCard}>
                  <Image
                    source={{
                      uri:
                        resolveMediaUrl(foundAgency.logo || foundAgency.ownerAvatar) ||
                        'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                    }}
                    style={styles.sheetAgencyLogo}
                  />
                  <View style={{ flex: 1 }}>
                    <View style={styles.sheetAgencyNameRow}>
                      <Text style={styles.sheetAgencyName} numberOfLines={1}>
                        {foundAgency.name}
                      </Text>
                      <View style={styles.blueAgencyBadge}>
                        <MaterialCommunityIcons name="shield-account" size={12} color="#FFFFFF" />
                        <Text style={styles.blueAgencyBadgeText}>Agency</Text>
                      </View>
                    </View>
                    <Text style={styles.sheetAgencyId}>
                      User ID: {foundAgency.ownerUserId || foundAgency.code}
                    </Text>
                  </View>
                </View>
              ) : null}

              {/* Applicant Details ABOVE Reminder: Name, WhatsApp Number, 2 Hosting Categories & Conditional Live Video */}
              <View style={styles.sheetDetailsCard}>
                <Text style={styles.sheetFieldLabel}>Your Name *</Text>
                <TextInput
                  style={styles.sheetInput}
                  placeholder="Enter your full name"
                  placeholderTextColor="#9CA3AF"
                  value={applicantName}
                  onChangeText={setApplicantName}
                />

                <Text style={styles.sheetFieldLabel}>WhatsApp Number *</Text>
                <TextInput
                  style={styles.sheetInput}
                  placeholder="Enter your WhatsApp number"
                  placeholderTextColor="#9CA3AF"
                  value={whatsappNumber}
                  onChangeText={setWhatsappNumber}
                  keyboardType="phone-pad"
                />

                <Text style={styles.sheetFieldLabel}>Hosting Category (Select 1 or Both) *</Text>
                <View style={styles.catChipRow}>
                  {[
                    { key: 'room', label: 'Group Voice Room', icon: 'account-voice' },
                    { key: 'live', label: 'Live Host', icon: 'video-wireless' },
                  ].map((cat) => {
                    const active = hostCategories.includes(cat.key);
                    return (
                      <TouchableOpacity
                        key={cat.key}
                        activeOpacity={0.8}
                        onPress={() => toggleHostCategory(cat.key)}
                        style={[styles.catChip, active && styles.catChipActive]}
                      >
                        <MaterialCommunityIcons
                          name={cat.icon}
                          size={16}
                          color={active ? '#059669' : '#64748B'}
                        />
                        <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                          {cat.label}
                        </Text>
                        <Icon
                          name={active ? 'checkmark-circle' : 'ellipse-outline'}
                          size={16}
                          color={active ? '#059669' : '#94A3B8'}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Conditional Live Verification Video Option (only when Live Host is selected!) */}
                {hostCategories.includes('live') ? (
                  <View style={styles.videoBox}>
                    <View style={styles.videoHeaderRow}>
                      <MaterialIcons name="videocam" size={18} color="#DB2777" />
                      <Text style={styles.videoTitle}>Live Verification Video *</Text>
                    </View>
                    <Text style={styles.videoHint}>
                      Live Host select karne par apna ek short intro video record ya gallery se upload karein.
                    </Text>

                    {verificationVideo ? (
                      <View style={styles.videoSelectedRow}>
                        <Icon name="checkmark-circle" size={18} color="#059669" />
                        <Text style={styles.videoSelectedName} numberOfLines={1}>
                          {verificationVideo.name}
                        </Text>
                        <TouchableOpacity onPress={() => setVerificationVideo(null)}>
                          <Icon name="close-circle" size={18} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    ) : null}

                    <View style={styles.videoBtnRow}>
                      <TouchableOpacity
                        style={styles.videoActionBtn}
                        activeOpacity={0.8}
                        onPress={() => handlePickVerificationVideo('camera')}
                      >
                        <Icon name="videocam-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.videoActionBtnText}>Record Video</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.videoActionBtn, { backgroundColor: '#4F46E5' }]}
                        activeOpacity={0.8}
                        onPress={() => handlePickVerificationVideo('library')}
                      >
                        <Icon name="cloud-upload-outline" size={16} color="#FFFFFF" />
                        <Text style={styles.videoActionBtnText}>Upload Video</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : null}
              </View>

              {/* Reminder Box (Exact 3 bullets from Screenshot 1) */}
              <View style={styles.sheetReminderCard}>
                <Text style={styles.sheetReminderTitle}>Reminder</Text>
                <View style={styles.bulletRow}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.bulletText}>
                    Please confirm that you agree to join this agency.
                  </Text>
                </View>
                <View style={[styles.bulletRow, { marginTop: 6 }]}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.bulletText}>A host can only join one agency.</Text>
                </View>
                <View style={[styles.bulletRow, { marginTop: 6 }]}>
                  <Text style={styles.bulletDot}>•</Text>
                  <Text style={styles.bulletText}>
                    If you want to change agencies, you need to apply to your current agency online.
                  </Text>
                </View>
              </View>
            </ScrollView>

            {/* Bottom Buttons: Cancel + Confirm (Matching Screenshot 1) */}
            <View style={[styles.sheetBtnRow, { paddingBottom: Math.max(insets.bottom, 12) }]}>
              <TouchableOpacity
                style={styles.sheetCancelBtn}
                activeOpacity={0.8}
                onPress={() => setConfirmModalVisible(false)}
                disabled={submittingJoin}
              >
                <Text style={styles.sheetCancelBtnText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.sheetConfirmBtn, submittingJoin && { opacity: 0.75 }]}
                activeOpacity={0.85}
                onPress={handleConfirmJoinAgency}
                disabled={submittingJoin}
              >
                {submittingJoin ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.sheetConfirmBtnText}>
                      {uploadingVideo ? 'Uploading...' : 'Sending...'}
                    </Text>
                  </View>
                ) : (
                  <Text style={styles.sheetConfirmBtnText}>Confirm</Text>
                )}
              </TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F3F6F5',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
  },
  backBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '700',
    color: '#111827',
    letterSpacing: 0.2,
  },
  headerSpacer: {
    width: 38,
  },
  codeMiniBtn: {
    backgroundColor: 'rgba(0, 184, 62, 0.14)',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  codeMiniBtnText: {
    color: '#047857',
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 6,
  },

  // Hero Banner
  heroBannerOuter: {
    borderRadius: 20,
    marginBottom: 18,
    elevation: 6,
    shadowColor: '#022C22',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.22,
    shadowRadius: 10,
  },
  heroBanner: {
    borderRadius: 20,
    paddingHorizontal: 20,
    paddingVertical: 18,
    overflow: 'hidden',
    position: 'relative',
  },
  heroGlowCircle: {
    position: 'absolute',
    right: -25,
    top: -35,
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: 'rgba(134, 239, 172, 0.14)',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  heroTextCol: {
    flex: 1,
    paddingRight: 10,
  },
  heroTitle: {
    fontSize: 28,
    lineHeight: 33,
    fontWeight: '800',
    fontStyle: 'italic',
    color: '#FDE68A',
    letterSpacing: 0.3,
    marginBottom: 8,
  },
  heroSubtitle: {
    fontSize: 13.5,
    fontWeight: '500',
    color: 'rgba(255, 255, 255, 0.90)',
  },
  heroBadgeTilt: {
    transform: [{ rotate: '-6deg' }],
    marginLeft: 4,
  },
  heroBadgeFrame: {
    width: 78,
    height: 78,
    borderRadius: 20,
    padding: 3.5,
    elevation: 5,
  },
  heroBadgeInner: {
    flex: 1,
    borderRadius: 16.5,
    overflow: 'hidden',
    backgroundColor: '#052E16',
  },
  heroBadgeIcon: {
    width: '100%',
    height: '100%',
  },

  sectionHeading: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 14,
    marginLeft: 2,
  },

  // Method Cards
  methodCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    marginBottom: 16,
    elevation: 2,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
  },
  ribbonWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: -22,
    marginBottom: 10,
    alignSelf: 'flex-start',
    position: 'relative',
  },
  ribbonFold: {
    position: 'absolute',
    left: 0,
    bottom: -4,
    width: 5,
    height: 5,
    backgroundColor: '#045D23',
    borderBottomLeftRadius: 3,
  },
  ribbonMain: {
    paddingLeft: 14,
    paddingRight: 12,
    paddingVertical: 5,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 2,
  },
  ribbonText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
  },
  ribbonTip: {
    width: 0,
    height: 0,
    borderTopWidth: 13,
    borderBottomWidth: 13,
    borderLeftWidth: 10,
    borderTopColor: 'transparent',
    borderBottomColor: 'transparent',
    borderLeftColor: '#048A30',
  },
  cardHeading: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginBottom: 14,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: '500',
    color: '#374151',
    marginBottom: 10,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 14,
  },
  textInput: {
    flex: 1,
    fontSize: 15,
    color: '#111827',
    paddingVertical: 0,
  },
  errorText: {
    color: '#DC2626',
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: -6,
    marginBottom: 12,
  },
  searchBtn: {
    backgroundColor: '#00B83E',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },

  // Method 2 Box
  method2Subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: '#374151',
    marginBottom: 14,
  },
  credentialsBox: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  credRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  credLabel: {
    fontSize: 14.5,
    color: '#6B7280',
    fontWeight: '500',
  },
  credValue: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#00B83E',
    letterSpacing: 0.4,
  },
  copyIconBtn: {
    marginLeft: 8,
    padding: 3,
  },

  // Invitations List
  invitationsSection: {
    marginTop: 2,
  },
  invitationsHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
  },
  invitationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  resultTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  agencyResultAvatar: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: '#E2E8F0',
  },
  agencyResultName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  agencyResultMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
  },
  inviteStatusText: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 3,
  },
  inviteActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  acceptBtn: {
    flex: 1,
    backgroundColor: '#00B83E',
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  acceptBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  declineBtn: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  declineBtnText: {
    color: '#4B5563',
    fontSize: 13.5,
    fontWeight: '700',
  },

  // ── SCREENSHOT 1 BOTTOM SHEET STYLES ──
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  sheetBackdrop: {
    flex: 1,
  },
  sheetContainer: {
    backgroundColor: '#F8FAFC',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 16,
    paddingTop: 14,
    maxHeight: '88%',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#111827',
  },
  sheetAgencyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  sheetAgencyLogo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
  },
  sheetAgencyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  sheetAgencyName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    flexShrink: 1,
  },
  blueAgencyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#2563EB',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  blueAgencyBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  sheetAgencyId: {
    fontSize: 13,
    color: '#6B7280',
    marginTop: 3,
    fontWeight: '500',
  },
  sheetDetailsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  sheetFieldLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: '#374151',
    marginBottom: 6,
  },
  sheetInput: {
    backgroundColor: '#F3F4F6',
    borderRadius: 11,
    height: 44,
    paddingHorizontal: 13,
    fontSize: 14.5,
    color: '#111827',
    marginBottom: 12,
  },
  catChipRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 6,
  },
  catChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#F3F4F6',
    borderWidth: 1.5,
    borderColor: '#E5E7EB',
    borderRadius: 11,
    paddingVertical: 10,
    paddingHorizontal: 8,
  },
  catChipActive: {
    backgroundColor: '#ECFDF5',
    borderColor: '#00B83E',
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#4B5563',
  },
  catChipTextActive: {
    color: '#065F46',
  },
  videoBox: {
    marginTop: 10,
    backgroundColor: '#FDF2F8',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#FBCFE8',
    padding: 12,
  },
  videoHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  videoTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#9D174D',
  },
  videoHint: {
    fontSize: 11.5,
    color: '#831843',
    lineHeight: 16,
    marginBottom: 8,
  },
  videoSelectedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  videoSelectedName: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
  videoBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  videoActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: '#DB2777',
    height: 38,
    borderRadius: 9,
  },
  videoActionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sheetReminderCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 8,
  },
  sheetReminderTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 8,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    fontSize: 15,
    lineHeight: 20,
    color: '#374151',
    fontWeight: '700',
  },
  bulletText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    color: '#4B5563',
  },
  sheetBtnRow: {
    flexDirection: 'row',
    gap: 12,
    paddingTop: 10,
  },
  sheetCancelBtn: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E5E7EB',
  },
  sheetCancelBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#374151',
  },
  sheetConfirmBtn: {
    flex: 1,
    backgroundColor: '#00C844',
    borderRadius: 12,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetConfirmBtnText: {
    fontSize: 15.5,
    fontWeight: '700',
    color: '#FFFFFF',
  },

  // ── SCREENSHOT 2 CONGRATULATIONS LETTER SCREEN ──
  topToastBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 10,
    marginBottom: 14,
    elevation: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  toastLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  toastTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#111827',
  },
  toastSub: {
    fontSize: 11.5,
    color: '#4B5563',
    marginTop: 1,
  },
  toastViewBtn: {
    backgroundColor: '#00C844',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  toastViewBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  congratsHeroWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  congratsTitle: {
    fontSize: 28,
    fontWeight: '900',
    fontStyle: 'italic',
    color: '#065F46',
  },
  congratsSub: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#047857',
    marginTop: 4,
  },
  approvalPendingPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  approvalPendingText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#92400E',
  },
  hostUnlockedPill: {
    marginTop: 8,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#059669',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 10,
  },
  hostUnlockedText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  sealOuter: {
    marginLeft: 8,
  },
  sealGoldRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    padding: 4,
    elevation: 5,
  },
  sealInner: {
    flex: 1,
    borderRadius: 30,
    overflow: 'hidden',
    backgroundColor: '#052E16',
  },
  sealLogo: {
    width: '100%',
    height: '100%',
  },
  letterCard: {
    backgroundColor: '#FFFBEB',
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FDE68A',
    padding: 20,
    marginBottom: 16,
    elevation: 3,
    shadowColor: '#B45309',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  letterDear: {
    fontSize: 16.5,
    fontWeight: '700',
    color: '#1F2937',
    marginBottom: 14,
  },
  letterDearName: {
    color: '#00B83E',
    fontWeight: '800',
  },
  letterBody: {
    fontSize: 14.5,
    lineHeight: 22,
    color: '#374151',
    marginBottom: 12,
  },
  letterFooter: {
    marginTop: 10,
    alignItems: 'flex-end',
  },
  bestRegards: {
    fontSize: 14,
    color: '#4B5563',
    fontWeight: '500',
    marginBottom: 8,
  },
  letterAgencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  letterAgencyLogo: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  letterAgencyName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#1F2937',
  },
  letterAgencyId: {
    fontSize: 12.5,
    color: '#6B7280',
  },
  optionsCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 16,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    gap: 12,
  },
  optionIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLabel: {
    flex: 1,
    fontSize: 15.5,
    fontWeight: '600',
    color: '#111827',
  },
  optionDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
  },
});
