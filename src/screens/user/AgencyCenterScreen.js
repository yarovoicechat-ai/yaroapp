import React, { useState, useContext, useCallback, useMemo } from 'react';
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
  Modal,
  Alert,
  Clipboard,
  RefreshControl,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { formatCompactBalance } from '../../utils/numberUtil';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import {
  COMMISSION_STEPS,
  GIFT_BONUS_STEPS,
  DEFAULT_AGENCY_AVATAR,
  CircularRateRing,
  SelectDateModal,
  RateTierModal,
  GreenIncomeBannerCard,
  formatCompactBeans,
  getMonthMetadata,
} from '../../components/agency/AgencyCenterShared';
import {
  EditAgencyNameModal,
  InviteNewHostsModal,
  MyAgencyIncomeModal,
  InviteAgencyIncomeModal,
  AgencyListSheetModal,
} from '../../components/agency/AgencyCenterViews';

export default function AgencyCenterScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user, setUser } = useContext(AuthContext);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [dateModalVisible, setDateModalVisible] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [agencyData, setAgencyData] = useState(null);

  // Sub-modals & views
  const [editNameVisible, setEditNameVisible] = useState(false);
  const [savingName, setSavingName] = useState(false);
  const [rateModalVariant, setRateModalVariant] = useState(null); // null | 'commission' | 'giftBonus'
  const [incomeModalMode, setIncomeModalMode] = useState(null); // null | 'myAgency' | 'inviteAgency'
  const [listSheetMode, setListSheetMode] = useState(null); // null | 'hosts' | 'invitedAgencies' | 'applications'

  // Invite Host modal state
  const [inviteHostVisible, setInviteHostVisible] = useState(false);
  const [targetHostId, setTargetHostId] = useState('');
  const [targetHostCode, setTargetHostCode] = useState('');
  const [invitingHost, setInvitingHost] = useState(false);

  // Invite Agency modal state
  const [inviteAgencyVisible, setInviteAgencyVisible] = useState(false);
  const [inviteAgencyUserId, setInviteAgencyUserId] = useState('');
  const [invitingAgency, setInvitingAgency] = useState(false);

  // Approval action state
  const [processingId, setProcessingId] = useState(null);

  useFocusEffect(
    useCallback(() => {
      fetchAgencyCenter();
      return () => {};
    }, [])
  );

  const fetchAgencyCenter = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await apiUtil.get('/agency/center');
      if (res.data?.success && res.data.data) {
        setAgencyData(res.data.data);
      }
    } catch (err) {
      console.warn('Failed to load agency center:', err?.message);
      setAgencyData({
        agency: {
          name: user?.agencyName || `${user?.name || 'Creator'}'s Agency`,
          code: user?.agencyCode || `AGY-${user?.userId || 10882}`,
          logo: user?.agencyLogo || user?.image || '',
          ownerId: user?.userId,
          ownerName: user?.name,
          commissionRate: 4,
          giftBonusRate: 0,
          balance: 0,
          totalHosts: 0,
          totalBeans: 0,
        },
        hosts: [],
        pendingApplications: [],
        sentInvitations: [],
        invitedAgencies: [],
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCopyOwnerId = () => {
    const idVal = String(agency.ownerId || user?.userId || '');
    if (!idVal) return;
    Clipboard?.setString?.(idVal);
    AlertService.showSuccess('Copied', `ID ${idVal} copied to clipboard.`);
  };

  const handleSaveAgencyName = async (nextName) => {
    if (!nextName) return;
    try {
      setSavingName(true);
      const res = await apiUtil.patch('/agency/name', { name: nextName });
      if (res.data?.success) {
        setAgencyData((prev) =>
          prev
            ? {
                ...prev,
                agency: { ...prev.agency, name: res.data?.data?.name || nextName },
              }
            : prev
        );
        if (typeof setUser === 'function') {
          setUser((u) => (u ? { ...u, agencyName: nextName } : u));
        }
        AlertService.showSuccess('Updated', 'Agency name updated successfully.');
        setEditNameVisible(false);
      } else {
        AlertService.showError('Update Failed', res.data?.message || 'Unable to rename agency.');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Unable to rename agency.');
    } finally {
      setSavingName(false);
    }
  };

  const handleSendInviteHost = async () => {
    const trimmedId = targetHostId.trim();
    if (!trimmedId) {
      AlertService.showError('Required', 'Please enter User ID.');
      return;
    }

    try {
      setInvitingHost(true);
      const res = await apiUtil.post('/agency/invite-host', {
        hostUserId: trimmedId,
        ...(targetHostCode.trim() ? { hostCode: targetHostCode.trim() } : {}),
      });

      if (res.data?.success) {
        AlertService.showSuccess('Invitation Sent', res.data?.message || 'Host invitation sent successfully.');
        setInviteHostVisible(false);
        setTargetHostId('');
        setTargetHostCode('');
        fetchAgencyCenter(true);
      } else if (
        res.data?.code === 'ALREADY_HOST' ||
        res.data?.message?.toLowerCase().includes('already host')
      ) {
        AlertService.showError('Already Host', 'This user is already an Official Host.');
      } else {
        AlertService.showError('Invite Failed', res.data?.message || 'Failed to invite host.');
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || '';
      if (msg.toLowerCase().includes('already host') || err?.response?.data?.code === 'ALREADY_HOST') {
        AlertService.showError('Already Host', 'This user is already an Official Host.');
      } else {
        AlertService.showError('Invite Error', msg || 'User not found or unable to send invitation.');
      }
    } finally {
      setInvitingHost(false);
    }
  };

  const handleSendInviteAgency = async () => {
    const trimmedId = inviteAgencyUserId.trim();
    if (!trimmedId) {
      AlertService.showError('Required', 'Please enter User ID.');
      return;
    }
    try {
      setInvitingAgency(true);
      const res = await apiUtil.post('/team/invitations', {
        recipientUserId: trimmedId,
        role: 'agency',
        requestKey: `agency-invite-${trimmedId}-${Date.now()}`,
      });
      if (res.data?.success) {
        AlertService.showSuccess('Invitation Sent', `Agency invitation sent to ID ${trimmedId}.`);
        setInviteAgencyVisible(false);
        setInviteAgencyUserId('');
        fetchAgencyCenter(true);
      } else {
        AlertService.showError('Failed', res.data?.message || 'Unable to send agency invitation.');
      }
    } catch (err) {
      AlertService.showError(
        'Invite Notice',
        err?.response?.data?.message || err?.message || 'Unable to invite agency.'
      );
    } finally {
      setInvitingAgency(false);
    }
  };

  const handleApproveHost = async (invitationId, hostName) => {
    Alert.alert(
      'Approve Official Host',
      `Approve ${hostName || 'this applicant'} as an Official Host?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            try {
              setProcessingId(invitationId);
              const res = await apiUtil.post(`/agency/invitations/${invitationId}/approve`);
              if (res.data?.success) {
                AlertService.showSuccess('Host Approved', `${hostName || 'Host'} is now an Official Host!`);
                fetchAgencyCenter(true);
              } else {
                AlertService.showError('Approval Failed', res.data?.message || 'Unable to approve host.');
              }
            } catch (err) {
              AlertService.showError('Approval Error', err?.response?.data?.message || err?.message || 'Failed to approve host.');
            } finally {
              setProcessingId(null);
            }
          },
        },
      ]
    );
  };

  const handleRejectHost = async (invitationId) => {
    try {
      setProcessingId(invitationId);
      const res = await apiUtil.post(`/agency/invitations/${invitationId}/reject`);
      if (res.data?.success) {
        AlertService.showSuccess('Application Rejected', 'Host application rejected.');
        fetchAgencyCenter(true);
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || 'Failed to reject.');
    } finally {
      setProcessingId(null);
    }
  };

  const monthMeta = useMemo(
    () => getMonthMetadata(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const agency = agencyData?.agency || {};
  const hosts = agencyData?.hosts || [];
  const pendingApplications = agencyData?.pendingApplications || [];
  const sentInvitations = agencyData?.sentInvitations || [];
  const invitedAgencies = agencyData?.invitedAgencies || [];

  const totalVolume = Number(agency?.totalBeans || 0);
  const myAgencyIncome = Number(agency?.balance || 0) + totalVolume;
  const inviteAgencyIncome = invitedAgencies.reduce((sum, ag) => sum + Number(ag.balance || 0), 0);
  const totalCombinedIncome = myAgencyIncome + inviteAgencyIncome;

  // Commission Step Calculation (4%..20%)
  let activeCommIdx = 0;
  COMMISSION_STEPS.forEach((step, idx) => {
    if (totalVolume >= step.threshold) activeCommIdx = idx;
  });
  const displayCommissionRate = COMMISSION_STEPS[activeCommIdx].percent;
  const nextCommStep = COMMISSION_STEPS[Math.min(activeCommIdx + 1, COMMISSION_STEPS.length - 1)];
  const toNextCommText = `${formatCompactBeans(Math.max(0, nextCommStep.threshold - totalVolume))} to`;

  // Gift Bonus Step Calculation (0%..15%)
  let activeBonusIdx = 0;
  GIFT_BONUS_STEPS.forEach((step, idx) => {
    if (totalVolume >= step.threshold) activeBonusIdx = idx;
  });
  const displayGiftBonusRate = GIFT_BONUS_STEPS[activeBonusIdx].percent;
  const nextBonusStep = GIFT_BONUS_STEPS[Math.min(activeBonusIdx + 1, GIFT_BONUS_STEPS.length - 1)];
  const toNextBonusText = `${formatCompactBeans(Math.max(0, nextBonusStep.threshold - totalVolume))} to`;

  const combinedMaxRate = Math.min(94.5, 70 + displayCommissionRate + displayGiftBonusRate).toFixed(1);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchAgencyCenter(true)}
            tintColor="#059669"
          />
        }
        contentContainerStyle={{ paddingBottom: bottomSafePadding + 28 }}
      >
        {/* Mint Top Gradient Header & Agency Owner Identity */}
        <LinearGradient
          colors={['#C6F3D4', '#E5F9EC', '#F4F6F9']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[styles.topMintBg, { paddingTop: topSafeInset }]}
        >
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Icon name="chevron-back" size={24} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Agency Center</Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.ownerRow}>
            <Image
              source={
                agency?.ownerImage || agency?.logo || user?.image
                  ? { uri: agency?.ownerImage || agency?.logo || user?.image }
                  : DEFAULT_AGENCY_AVATAR
              }
              style={styles.ownerAvatar}
            />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.ownerName} numberOfLines={1}>
                {agency?.ownerName || user?.name || 'Agency Owner'}
              </Text>
              <View style={styles.ownerMetaRow}>
                <TouchableOpacity style={styles.inlineCopyTap} onPress={handleCopyOwnerId}>
                  <Text style={styles.ownerMetaText}>
                    ID: {agency?.ownerId || user?.userId || '--'}
                  </Text>
                  <Icon name="copy-outline" size={12} color="#64748B" style={{ marginLeft: 4 }} />
                </TouchableOpacity>

                <Text style={styles.metaBullet}> • </Text>

                <TouchableOpacity
                  style={styles.inlineAgencyEditTap}
                  onPress={() => setEditNameVisible(true)}
                >
                  <Text style={styles.ownerMetaText} numberOfLines={1}>
                    Agency name:{agency?.name || 'Official Agency'}
                  </Text>
                  <Icon name="pencil" size={12} color="#475569" style={{ marginLeft: 4 }} />
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.bodyContent}>
          {/* My Commission Rate Card */}
          <View style={styles.whiteCard}>
            <TouchableOpacity
              style={styles.rateCardHeader}
              onPress={() =>
                AlertService.show(
                  'My Commission Rate',
                  'Your effective agency rate includes base host share plus your active Commission Rate and Gift Bonus tiers (up to Max 94.5%).',
                  'info'
                )
              }
              activeOpacity={0.75}
            >
              <Text style={styles.rateCardTitle}>
                My Commission Rate:{combinedMaxRate}%
              </Text>
              <Icon name="help-circle-outline" size={15} color="#64748B" style={{ marginHorizontal: 4 }} />
              <Text style={styles.rateCardMax}>(Max 94.5%)</Text>
            </TouchableOpacity>

            <View style={styles.ringCardsRow}>
              <TouchableOpacity
                style={styles.ringSubCard}
                onPress={() => setRateModalVariant('commission')}
                activeOpacity={0.8}
              >
                <CircularRateRing
                  percent={displayCommissionRate}
                  maxPercent={20}
                  color="#10B981"
                  trackColor="#D1FAE5"
                />
                <View style={styles.ringTextCol}>
                  <View style={styles.maxGreenBadge}>
                    <Text style={styles.maxGreenBadgeText}>Max 20%</Text>
                  </View>
                  <Text style={styles.ringAmountText}>{toNextCommText}</Text>
                  <Text style={styles.ringSubText}>Next Level ({nextCommStep.percent}%)</Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.ringSubCard}
                onPress={() => setRateModalVariant('giftBonus')}
                activeOpacity={0.8}
              >
                <CircularRateRing
                  percent={displayGiftBonusRate}
                  maxPercent={15}
                  color="#3B82F6"
                  trackColor="#DBEAFE"
                />
                <View style={styles.ringTextCol}>
                  <View style={styles.maxBlueBadge}>
                    <Text style={styles.maxBlueBadgeText}>Max 15%</Text>
                  </View>
                  <Text style={styles.ringAmountText}>{toNextBonusText}</Text>
                  <Text style={styles.ringSubText}>Next Level ({nextBonusStep.percent}%)</Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>

          {/* Total Income Green Banner */}
          <GreenIncomeBannerCard
            totalIncome={totalCombinedIncome}
            dateRangeLabel={monthMeta.rangeLabel}
            onPressDateRange={() => setDateModalVisible(true)}
          >
            <TouchableOpacity
              style={styles.incomeStackedRow}
              onPress={() => setIncomeModalMode('myAgency')}
              activeOpacity={0.8}
            >
              <View style={styles.incomeStackedLeft}>
                <MaterialCommunityIcons name="database" size={26} color="#A7F3D0" />
                <View style={{ marginLeft: 12 }}>
                  <Text style={styles.incomeStackedLabel}>My Agency Income</Text>
                  <Text style={styles.incomeStackedVal}>{formatCompactBalance(myAgencyIncome)}</Text>
                </View>
              </View>
              <View style={styles.translucentArrowCircle}>
                <Icon name="arrow-forward" size={14} color="#D1FAE5" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.incomeStackedRow, { marginTop: 10 }]}
              onPress={() => setIncomeModalMode('inviteAgency')}
              activeOpacity={0.8}
            >
              <View style={styles.incomeStackedLeft}>
                <MaterialCommunityIcons name="hand-coin-outline" size={26} color="#A7F3D0" />
                <View style={{ marginLeft: 12 }}>
                  <Text style={styles.incomeStackedLabel}>Invite Agency Income</Text>
                  <Text style={styles.incomeStackedVal}>{formatCompactBalance(inviteAgencyIncome)}</Text>
                </View>
              </View>
              <View style={styles.translucentArrowCircle}>
                <Icon name="arrow-forward" size={14} color="#D1FAE5" />
              </View>
            </TouchableOpacity>
          </GreenIncomeBannerCard>

          {/* Invitation Section */}
          <Text style={styles.sectionTitle}>Invitation</Text>

          <View style={styles.invitationGrid}>
            <LinearGradient
              colors={['#FFF1F6', '#FFFFFF']}
              style={styles.inviteStatCard}
            >
              <Text style={styles.inviteStatLabel}>Number of Hosts</Text>
              <Text style={styles.inviteStatCount}>{hosts.length}</Text>
              <TouchableOpacity
                style={styles.pinkSoftBtn}
                onPress={() => setInviteHostVisible(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.pinkSoftBtnText}>Invite Host</Text>
              </TouchableOpacity>
            </LinearGradient>

            <LinearGradient
              colors={['#EFF6FF', '#FFFFFF']}
              style={styles.inviteStatCard}
            >
              <Text style={styles.inviteStatLabel}>Number of Invite Agency</Text>
              <Text style={styles.inviteStatCount}>{invitedAgencies.length}</Text>
              <TouchableOpacity
                style={styles.blueSoftBtn}
                onPress={() => setInviteAgencyVisible(true)}
                activeOpacity={0.8}
              >
                <Text style={styles.blueSoftBtnText}>Invite Agency</Text>
              </TouchableOpacity>
            </LinearGradient>
          </View>

          {/* Bottom Menu Items */}
          {loading ? (
            <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 14 }} />
          ) : (
            <View style={{ gap: 10, marginTop: 12 }}>
              <TouchableOpacity
                style={styles.menuRowCard}
                onPress={() => setListSheetMode('hosts')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowLeft}>
                  <MaterialCommunityIcons name="microphone-outline" size={20} color="#334155" />
                  <Text style={styles.menuRowTitle}>Host List</Text>
                </View>
                <View style={styles.menuArrowCircle}>
                  <Icon name="arrow-forward" size={14} color="#475569" />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRowCard}
                onPress={() => setListSheetMode('invitedAgencies')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowLeft}>
                  <MaterialCommunityIcons name="account-network-outline" size={20} color="#334155" />
                  <Text style={styles.menuRowTitle}>Invite Agency List</Text>
                </View>
                <View style={styles.menuArrowCircle}>
                  <Icon name="arrow-forward" size={14} color="#475569" />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.menuRowCard}
                onPress={() => setListSheetMode('applications')}
                activeOpacity={0.75}
              >
                <View style={styles.menuRowLeft}>
                  <MaterialCommunityIcons name="file-document-edit-outline" size={20} color="#334155" />
                  <Text style={styles.menuRowTitle}>Host Application</Text>
                  {pendingApplications.length > 0 && (
                    <View style={styles.pendingPill}>
                      <Text style={styles.pendingPillText}>{pendingApplications.length}</Text>
                    </View>
                  )}
                </View>
                <View style={styles.menuArrowCircle}>
                  <Icon name="arrow-forward" size={14} color="#475569" />
                </View>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Modals & Sub-screens */}
      <SelectDateModal
        visible={dateModalVisible}
        year={selectedYear}
        month={selectedMonth}
        onClose={() => setDateModalVisible(false)}
        onConfirm={(y, m) => {
          setSelectedYear(y);
          setSelectedMonth(m);
          setDateModalVisible(false);
        }}
      />

      <RateTierModal
        visible={rateModalVariant !== null}
        variant={rateModalVariant || 'commission'}
        currentPercent={rateModalVariant === 'giftBonus' ? displayGiftBonusRate : displayCommissionRate}
        currentVolume={totalVolume}
        onClose={() => setRateModalVariant(null)}
      />

      <EditAgencyNameModal
        visible={editNameVisible}
        initialName={agency?.name || ''}
        saving={savingName}
        onClose={() => setEditNameVisible(false)}
        onSubmit={handleSaveAgencyName}
      />

      <InviteNewHostsModal
        visible={inviteHostVisible}
        targetHostId={targetHostId}
        setTargetHostId={setTargetHostId}
        targetHostCode={targetHostCode}
        setTargetHostCode={setTargetHostCode}
        inviting={invitingHost}
        sentInvitations={sentInvitations}
        agencyCode={agency?.code || ''}
        agencyName={agency?.name || ''}
        onClose={() => setInviteHostVisible(false)}
        onSendInvite={handleSendInviteHost}
      />

      <MyAgencyIncomeModal
        visible={incomeModalMode === 'myAgency'}
        agency={agency}
        hosts={hosts}
        user={user}
        monthLabel={monthMeta.yearMonthLabel}
        onOpenDatePicker={() => setDateModalVisible(true)}
        onClose={() => setIncomeModalMode(null)}
      />

      <InviteAgencyIncomeModal
        visible={incomeModalMode === 'inviteAgency'}
        invitedAgencies={invitedAgencies}
        monthLabel={monthMeta.yearMonthLabel}
        onOpenDatePicker={() => setDateModalVisible(true)}
        onClose={() => setIncomeModalMode(null)}
      />

      <AgencyListSheetModal
        visible={listSheetMode !== null}
        mode={listSheetMode || 'hosts'}
        hosts={hosts}
        invitedAgencies={invitedAgencies}
        pendingApplications={pendingApplications}
        processingId={processingId}
        onApproveHost={handleApproveHost}
        onRejectHost={handleRejectHost}
        onOpenInviteHost={() => {
          setListSheetMode(null);
          setInviteHostVisible(true);
        }}
        onClose={() => setListSheetMode(null)}
      />

      {/* Invite Agency Quick Modal */}
      <Modal
        visible={inviteAgencyVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteAgencyVisible(false)}
      >
        <View style={styles.centerOverlay}>
          <View style={styles.inviteAgencyBox}>
            <View style={styles.inviteAgencyHeader}>
              <Text style={styles.inviteAgencyTitle}>Invite New Agency</Text>
              <TouchableOpacity onPress={() => setInviteAgencyVisible(false)}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.inviteAgencySub}>
              Enter the User ID of the partner you want to invite as a Sub-Agency.
            </Text>
            <TextInput
              style={styles.inviteAgencyInput}
              placeholder="Please Enter User ID"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              value={inviteAgencyUserId}
              onChangeText={setInviteAgencyUserId}
            />
            <TouchableOpacity
              style={[styles.inviteAgencySubmitBtn, (!inviteAgencyUserId.trim() || invitingAgency) && { opacity: 0.6 }]}
              onPress={handleSendInviteAgency}
              disabled={!inviteAgencyUserId.trim() || invitingAgency}
            >
              {invitingAgency ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.inviteAgencySubmitText}>Send Agency Invite</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F4F6F9',
  },
  topMintBg: {
    paddingBottom: 14,
  },
  headerRow: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  ownerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 6,
  },
  ownerAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#E2E8F0',
  },
  ownerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  ownerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    marginTop: 3,
  },
  inlineCopyTap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineAgencyEditTap: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: 165,
  },
  ownerMetaText: {
    fontSize: 12,
    color: '#475569',
    fontWeight: '500',
  },
  metaBullet: {
    fontSize: 12,
    color: '#94A3B8',
  },
  bodyContent: {
    paddingHorizontal: 14,
  },
  whiteCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  rateCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  rateCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  rateCardMax: {
    fontSize: 13.5,
    color: '#64748B',
    fontWeight: '500',
  },
  ringCardsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  ringSubCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    gap: 8,
  },
  ringTextCol: {
    flex: 1,
  },
  maxGreenBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 3,
  },
  maxGreenBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#15803D',
  },
  maxBlueBadge: {
    alignSelf: 'flex-start',
    backgroundColor: '#DBEAFE',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginBottom: 3,
  },
  maxBlueBadgeText: {
    fontSize: 9.5,
    fontWeight: '700',
    color: '#1D4ED8',
  },
  ringAmountText: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  ringSubText: {
    fontSize: 10,
    color: '#64748B',
    marginTop: 1,
  },
  incomeStackedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  incomeStackedLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  incomeStackedLabel: {
    fontSize: 12.5,
    color: '#DCFCE7',
    fontWeight: '500',
  },
  incomeStackedVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FEF9C3',
    marginTop: 2,
  },
  translucentArrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 18,
    marginBottom: 10,
  },
  invitationGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  inviteStatCard: {
    flex: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
  },
  inviteStatLabel: {
    fontSize: 12,
    color: '#334155',
    fontWeight: '500',
    textAlign: 'center',
  },
  inviteStatCount: {
    fontSize: 22,
    fontWeight: '800',
    color: '#0F172A',
    marginVertical: 10,
  },
  pinkSoftBtn: {
    width: '100%',
    height: 36,
    borderRadius: 10,
    backgroundColor: '#FCE7F3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinkSoftBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#DB2777',
  },
  blueSoftBtn: {
    width: '100%',
    height: 36,
    borderRadius: 10,
    backgroundColor: '#DBEAFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  blueSoftBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    color: '#0284C7',
  },
  menuRowCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  menuRowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  menuRowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  pendingPill: {
    backgroundColor: '#EF4444',
    borderRadius: 999,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  menuArrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 22,
  },
  inviteAgencyBox: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
  },
  inviteAgencyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  inviteAgencyTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  inviteAgencySub: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
  },
  inviteAgencyInput: {
    height: 46,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: '#0F172A',
    marginBottom: 14,
  },
  inviteAgencySubmitBtn: {
    height: 46,
    backgroundColor: '#0284C7',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  inviteAgencySubmitText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});
