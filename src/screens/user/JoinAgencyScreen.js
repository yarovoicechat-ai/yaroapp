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
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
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
    hostCode: user?.hostCode || '',
    isHost: Boolean(user?.isHost),
    currentAgency: null,
    pendingInvitations: [],
  });

  // Method 1 Search & Join State
  const [agencyUserIdInput, setAgencyUserIdInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const [foundAgency, setFoundAgency] = useState(null);
  const [submittingJoin, setSubmittingJoin] = useState(false);
  const [processingInviteId, setProcessingInviteId] = useState(null);

  const fetchJoinInfo = useCallback(async (isPull = false) => {
    try {
      if (isPull) setRefreshing(true);
      else setLoading(true);
      const res = await apiUtil.get('/agency/join-info', { suppressGlobalError: true });
      if (res?.data?.success && res.data.data) {
        setJoinInfo(res.data.data);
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

  const handleSearchAgency = async () => {
    const trimmed = agencyUserIdInput.trim();
    if (!trimmed) {
      setSearchError("Please enter Agency's User ID");
      setFoundAgency(null);
      return;
    }
    try {
      setSearching(true);
      setSearchError('');
      setFoundAgency(null);
      const res = await apiUtil.get('/agency/search', {
        params: { query: trimmed },
        suppressGlobalError: true,
      });
      if (res?.data?.success && res.data.data?.agency) {
        setFoundAgency(res.data.data.agency);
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

  const handleApplyJoinAgency = async () => {
    if (!foundAgency?.id) return;
    try {
      setSubmittingJoin(true);
      const res = await apiUtil.post(
        '/agency/join-request',
        { agencyId: foundAgency.id },
        { suppressGlobalError: true }
      );
      if (res?.data?.success) {
        AlertService.show(
          res.data.data?.joinedImmediately ? 'Joined Agency!' : 'Request Sent!',
          res.data.message || `Join request sent to ${foundAgency.name}.`,
          'success'
        );
        setFoundAgency(null);
        setAgencyUserIdInput('');
        if (typeof refreshUser === 'function') {
          refreshUser().catch(() => {});
        }
        fetchJoinInfo(false);
      } else {
        AlertService.show('Notice', res?.data?.message || 'Could not send join request.', 'warning');
      }
    } catch (err) {
      AlertService.show(
        'Join Failed',
        err?.response?.data?.message || 'Could not send join request. Please try again.',
        'error'
      );
    } finally {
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
  const pendingInvitations = Array.isArray(joinInfo.pendingInvitations) ? joinInfo.pendingInvitations : [];

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />

      {/* Top Mint-Green Ambient Gradient Background */}
      <LinearGradient
        colors={['#B8F5B1', '#DDFCE0', '#F3F6F5', '#F3F6F5']}
        locations={[0, 0.24, 0.44, 1]}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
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
        {/* Hero Emerald Banner Card (Matching Reference Design) */}
        <View style={styles.heroBannerOuter}>
          <LinearGradient
            colors={['#064E22', '#03712D', '#023817']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroBanner}
          >
            {/* Subtle decorative glow stripes */}
            <View style={styles.heroGlowCircle} />
            <View style={styles.heroRow}>
              <View style={styles.heroTextCol}>
                <Text style={styles.heroTitle}>Join Yaro{'\n'}Agency</Text>
                <Text style={styles.heroSubtitle}>Unlock more ways to make money</Text>
              </View>

              {/* Golden-framed tilted App Emblem */}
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

        {/* Active Agency Status Banner (if user already joined an agency) */}
        {currentAgency ? (
          <View style={styles.activeAgencyCard}>
            <View style={styles.activeAgencyHeader}>
              <View style={styles.activeDot} />
              <Text style={styles.activeAgencyTag}>ALREADY JOINED AGENCY</Text>
            </View>
            <View style={styles.activeAgencyRow}>
              <Image
                source={{
                  uri:
                    resolveMediaUrl(currentAgency.logo) ||
                    'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                }}
                style={styles.agencyResultAvatar}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.agencyResultName} numberOfLines={1}>
                  {currentAgency.name}
                </Text>
                <Text style={styles.agencyResultMeta}>
                  Code: {currentAgency.code}
                  {currentAgency.ownerUserId ? ` • Owner ID: ${currentAgency.ownerUserId}` : ''}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.hostCenterChip}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('HostCenter')}
              >
                <Text style={styles.hostCenterChipText}>Host Center</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : null}

        {/* Section Heading */}
        <Text style={styles.sectionHeading}>Choose Method 1 or Method 2</Text>

        {/* METHOD 1 CARD */}
        <View style={styles.methodCard}>
          <MethodRibbon label="Method 1" />

          <Text style={styles.cardHeading}>Enter agency's User ID to join</Text>
          <View style={styles.cardDivider} />

          <Text style={styles.inputLabel}>Agency's User ID (provided by agency)</Text>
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
                  setFoundAgency(null);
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

          {/* Search Result Preview Card */}
          {foundAgency ? (
            <View style={styles.resultBox}>
              <View style={styles.resultTopRow}>
                <Image
                  source={{
                    uri:
                      resolveMediaUrl(foundAgency.logo || foundAgency.ownerAvatar) ||
                      'https://api.yaroapp.in/uploads/avatars/female_default.webp',
                  }}
                  style={styles.agencyResultAvatar}
                />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                    <Text style={styles.agencyResultName} numberOfLines={1}>
                      {foundAgency.name}
                    </Text>
                    <MaterialIcons name="verified" size={16} color="#00B83E" />
                  </View>
                  <Text style={styles.agencyResultMeta}>
                    Agency ID: {foundAgency.ownerUserId || foundAgency.code} • Code: {foundAgency.code}
                  </Text>
                  <Text style={styles.agencyResultSubMeta}>
                    Owner: {foundAgency.ownerName} • {foundAgency.totalHosts || 0} Active Hosts
                  </Text>
                </View>
              </View>

              {foundAgency.existingRequestStatus === 'PENDING_AGENCY_APPROVAL' ? (
                <View style={styles.pendingPill}>
                  <Icon name="time-outline" size={15} color="#B45309" />
                  <Text style={styles.pendingPillText}>Request Already Pending Approval</Text>
                </View>
              ) : (
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={[styles.confirmJoinBtn, submittingJoin && { opacity: 0.7 }]}
                  onPress={handleApplyJoinAgency}
                  disabled={submittingJoin}
                >
                  {submittingJoin ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <>
                      <MaterialCommunityIcons name="handshake-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.confirmJoinBtnText}>
                        {foundAgency.existingRequestStatus === 'INVITED'
                          ? 'Accept & Join Agency'
                          : 'Confirm & Join Agency'}
                      </Text>
                    </>
                  )}
                </TouchableOpacity>
              )}
            </View>
          ) : null}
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
            {/* User ID Row */}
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

            {/* Unique Per-User Host Code Row */}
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

        {/* Pending Invitations / Join Requests List (shown when active) */}
        {pendingInvitations.length > 0 ? (
          <View style={styles.invitationsSection}>
            <Text style={styles.invitationsHeading}>
              Pending Invitations & Requests ({pendingInvitations.length})
            </Text>
            {pendingInvitations.map((inv) => {
              const isFromAgency = inv.status === 'INVITED';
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
                      <Text
                        style={[
                          styles.inviteStatusText,
                          { color: isFromAgency ? '#059669' : '#D97706' },
                        ]}
                      >
                        {isFromAgency
                          ? '✨ Agency invited you to join!'
                          : '⏳ Waiting for agency owner approval'}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.inviteActionRow}>
                    {isFromAgency ? (
                      <TouchableOpacity
                        activeOpacity={0.85}
                        style={[styles.acceptBtn, isBusy && { opacity: 0.7 }]}
                        onPress={() => handleAcceptInvitation(inv.id, inv.agencyName)}
                        disabled={isBusy}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Text style={styles.acceptBtnText}>Accept & Join</Text>
                        )}
                      </TouchableOpacity>
                    ) : null}

                    <TouchableOpacity
                      activeOpacity={0.8}
                      style={[styles.declineBtn, !isFromAgency && { flex: 1 }]}
                      onPress={() => handleDeclineInvitation(inv.id)}
                      disabled={isBusy}
                    >
                      <Text style={styles.declineBtnText}>
                        {isFromAgency ? 'Decline' : 'Cancel Request'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        ) : null}
      </ScrollView>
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 6,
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

  // Active Agency Card
  activeAgencyCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#A7F3D0',
    padding: 14,
    marginBottom: 16,
  },
  activeAgencyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
  },
  activeDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#059669',
  },
  activeAgencyTag: {
    fontSize: 10.5,
    fontWeight: '800',
    color: '#065F46',
    letterSpacing: 0.6,
  },
  activeAgencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  hostCenterChip: {
    backgroundColor: '#00B83E',
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
  },
  hostCenterChipText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '700',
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
    position: 'relative',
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
    letterSpacing: 0.2,
  },

  // Search Result Box
  resultBox: {
    marginTop: 14,
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#D1FAE5',
    padding: 12,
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
    flexShrink: 1,
  },
  agencyResultMeta: {
    fontSize: 12,
    color: '#475569',
    marginTop: 2,
    fontWeight: '600',
  },
  agencyResultSubMeta: {
    fontSize: 11.5,
    color: '#64748B',
    marginTop: 2,
  },
  confirmJoinBtn: {
    marginTop: 12,
    backgroundColor: '#059669',
    height: 44,
    borderRadius: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  confirmJoinBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  pendingPill: {
    marginTop: 12,
    backgroundColor: '#FEF3C7',
    borderRadius: 10,
    paddingVertical: 9,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  pendingPillText: {
    color: '#92400E',
    fontSize: 12.5,
    fontWeight: '700',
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

  // Pending Invitations Section
  invitationsSection: {
    marginTop: 2,
  },
  invitationsHeading: {
    fontSize: 15,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 10,
    marginLeft: 2,
  },
  invitationCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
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
});
