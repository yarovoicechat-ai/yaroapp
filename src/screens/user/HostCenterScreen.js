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
  DEFAULT_AGENCY_AVATAR,
  GreenIncomeBannerCard,
  SelectDateModal,
  getMonthMetadata,
} from '../../components/agency/AgencyCenterShared';

export default function HostCenterScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [dateModalVisible, setDateModalVisible] = useState(false);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hostData, setHostData] = useState(null);
  const [invitations, setInvitations] = useState([]);
  const [agencyModalVisible, setAgencyModalVisible] = useState(false);

  // Application form modal state
  const [applyModalVisible, setApplyModalVisible] = useState(false);
  const [selectedInvite, setSelectedInvite] = useState(null);
  const [formName, setFormName] = useState('');
  const [formWhatsApp, setFormWhatsApp] = useState('');
  const [submittingForm, setSubmittingForm] = useState(false);

  useFocusEffect(
    useCallback(() => {
      fetchHostCenterData();
      return () => {};
    }, [])
  );

  const fetchHostCenterData = async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const [centerRes, inviteRes] = await Promise.allSettled([
        apiUtil.get('/agency/host-center'),
        apiUtil.get('/agency/invitations/my'),
      ]);

      if (centerRes.status === 'fulfilled' && centerRes.value?.data?.data?.host) {
        setHostData(centerRes.value.data.data.host);
      } else {
        setHostData({
          userId: user?.userId,
          name: user?.name,
          userName: user?.userName,
          image: user?.image,
          isHost: Boolean(user?.isHost || user?.hostStatus === 'approved'),
          hostStatus: user?.hostStatus || (user?.isHost ? 'approved' : 'none'),
          beans: user?.beans || 0,
          giftIncome: 0,
          luckyWheelReward: 0,
          giftSharePercent: 70,
          roomData: [],
          agency: {
            agencyCode: user?.agencyCode || 'AGY-10882',
            agencyName: user?.agencyName || 'Direct Creator',
            agencyLogo: user?.agencyLogo || '',
          },
        });
      }

      if (inviteRes.status === 'fulfilled' && inviteRes.value?.data?.data?.invitations) {
        setInvitations(inviteRes.value.data.data.invitations);
      }
    } catch (err) {
      console.warn('Error fetching host center:', err?.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const handleCopyId = () => {
    const idStr = String(hostData?.userId || user?.userId || '');
    if (!idStr) return;
    Clipboard?.setString?.(idStr);
    AlertService.showSuccess('Copied', `ID ${idStr} copied to clipboard.`);
  };

  const handleOpenApplyModal = (invite) => {
    setSelectedInvite(invite);
    setFormName(user?.name || '');
    setFormWhatsApp('');
    setApplyModalVisible(true);
  };

  const handleSubmitApplication = async () => {
    if (!formName.trim() || !formWhatsApp.trim()) {
      AlertService.showError('Required', 'Please fill your Full Name and WhatsApp number.');
      return;
    }

    if (!selectedInvite?._id) {
      AlertService.showError('Error', 'No invitation selected.');
      return;
    }

    try {
      setSubmittingForm(true);
      const res = await apiUtil.post(`/agency/invitations/${selectedInvite._id}/apply`, {
        fullName: formName.trim(),
        whatsappNumber: formWhatsApp.trim(),
      });

      if (res.data?.success) {
        AlertService.showSuccess(
          'Application Submitted!',
          'Your details have been submitted to the agency for approval. You will receive an official host badge once approved.'
        );
        setApplyModalVisible(false);
        fetchHostCenterData();
      } else {
        AlertService.showError('Submission Failed', res.data?.message || 'Failed to submit application.');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Failed to submit application.');
    } finally {
      setSubmittingForm(false);
    }
  };

  const monthMeta = useMemo(
    () => getMonthMetadata(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const agency = hostData?.agency || {};
  const isOfficialHost = Boolean(hostData?.isHost || hostData?.hostStatus === 'approved' || user?.isHost);
  const avatarUri = hostData?.image || user?.image;
  const giftIncome = Number(hostData?.giftIncome ?? hostData?.beans ?? 0);
  const luckyWheelReward = Number(hostData?.luckyWheelReward ?? 0);
  const totalIncome = giftIncome + luckyWheelReward;
  const giftSharePercent = Number(hostData?.giftSharePercent ?? 70);

  const dailyLogs = useMemo(() => {
    if (Array.isArray(hostData?.roomData) && hostData.roomData.length > 0) {
      return hostData.roomData;
    }
    return monthMeta.recentDays.map((dateLabel) => ({
      date: dateLabel,
      videoDurationMins: 0,
      micDurationMins: 0,
    }));
  }, [hostData?.roomData, monthMeta.recentDays]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchHostCenterData(true)}
            tintColor="#059669"
          />
        }
        contentContainerStyle={{ paddingBottom: bottomSafePadding + 28 }}
      >
        {/* Top Mint Gradient Header + Host Identity */}
        <LinearGradient
          colors={['#C6F3D4', '#E5F9EC', '#F4F6F9']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={[styles.topMintBg, { paddingTop: topSafeInset }]}
        >
          {/* App Header */}
          <View style={styles.headerRow}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Icon name="chevron-back" size={24} color="#0F172A" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>Host Center</Text>
            <View style={{ width: 40 }} />
          </View>

          {/* Profile Info */}
          <View style={styles.profileRow}>
            <Image
              source={avatarUri ? { uri: avatarUri } : DEFAULT_AGENCY_AVATAR}
              style={styles.avatar}
            />
            <View style={styles.profileTextCol}>
              <View style={styles.nameBadgeRow}>
                <Text style={styles.hostName} numberOfLines={1}>
                  {hostData?.name || user?.name || 'Creator'}
                </Text>
                <LinearGradient
                  colors={['#F472B6', '#EC4899']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.hostBadgePill}
                >
                  <MaterialCommunityIcons name="microphone" size={11} color="#FFFFFF" />
                  <Text style={styles.hostBadgeText}>
                    {isOfficialHost ? 'Host' : 'Creator'}
                  </Text>
                </LinearGradient>
              </View>

              <TouchableOpacity
                style={styles.idRow}
                onPress={handleCopyId}
                activeOpacity={0.7}
              >
                <Text style={styles.idText}>
                  ID: {hostData?.userId || user?.userId || '--'}
                </Text>
                <Icon name="copy-outline" size={13} color="#64748B" style={{ marginLeft: 6 }} />
              </TouchableOpacity>
            </View>
          </View>

          {/* My Agency Bar */}
          <TouchableOpacity
            style={styles.myAgencyRow}
            onPress={() => setAgencyModalVisible(true)}
            activeOpacity={0.75}
          >
            <Text style={styles.myAgencyLabel}>My Agency</Text>
            <View style={styles.myAgencyRight}>
              <Image
                source={agency?.agencyLogo ? { uri: agency.agencyLogo } : DEFAULT_AGENCY_AVATAR}
                style={styles.agencyLogoSmall}
              />
              <Text style={styles.agencyNameInline} numberOfLines={1}>
                {agency?.agencyName || 'Direct Creator'}
              </Text>
              <Icon name="chevron-forward" size={16} color="#64748B" style={{ marginLeft: 4 }} />
            </View>
          </TouchableOpacity>
        </LinearGradient>

        <View style={styles.bodyContent}>
          {/* Pending Agency Invitations Banner (kept functional) */}
          {invitations.length > 0 && !isOfficialHost && (
            <View style={styles.invitationCard}>
              <View style={styles.invitationHeader}>
                <MaterialCommunityIcons name="email-seal-outline" size={20} color="#047857" />
                <Text style={styles.invitationTitle}>Agency Hosting Invitation Received</Text>
              </View>
              <Text style={styles.invitationSub}>
                Invited by <Text style={{ fontWeight: '800' }}>{invitations[0].agencyName}</Text> to become an Official Host.
              </Text>
              <TouchableOpacity
                style={styles.openFormBtn}
                onPress={() => handleOpenApplyModal(invitations[0])}
                activeOpacity={0.85}
              >
                <Text style={styles.openFormBtnText}>Open Application Form</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Emerald Total Income Card */}
          <GreenIncomeBannerCard
            totalIncome={totalIncome}
            dateRangeLabel={monthMeta.rangeLabel}
            onPressDateRange={() => setDateModalVisible(true)}
          >
            <View style={styles.subIncomeRow}>
              <TouchableOpacity
                style={styles.subIncomeBox}
                onPress={() =>
                  AlertService.show(
                    `Gift Income (${giftSharePercent}%)`,
                    `Earned beans from live & voice room gifts in ${monthMeta.yearMonthLabel}: ${formatCompactBalance(giftIncome)}`,
                    'info'
                  )
                }
                activeOpacity={0.8}
              >
                <Text style={styles.subIncomeLabel}>Gift Income({giftSharePercent}%)</Text>
                <View style={styles.subIncomeBottomRow}>
                  <Text style={styles.subIncomeVal}>{formatCompactBalance(giftIncome)}</Text>
                  <View style={styles.circleArrowBadge}>
                    <Icon name="arrow-forward" size={12} color="#065F46" />
                  </View>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.subIncomeBox}
                onPress={() =>
                  AlertService.show(
                    'Lucky Wheel Reward',
                    `Bonus reward beans in ${monthMeta.yearMonthLabel}: ${formatCompactBalance(luckyWheelReward)}`,
                    'info'
                  )
                }
                activeOpacity={0.8}
              >
                <Text style={styles.subIncomeLabel}>Lucky Wheel Reward</Text>
                <View style={styles.subIncomeBottomRow}>
                  <Text style={styles.subIncomeVal}>{formatCompactBalance(luckyWheelReward)}</Text>
                  <View style={styles.squareArrowBadge}>
                    <MaterialCommunityIcons name="arrow-top-right" size={13} color="#065F46" />
                  </View>
                </View>
              </TouchableOpacity>
            </View>
          </GreenIncomeBannerCard>

          {/* Room Data Section */}
          <Text style={styles.sectionTitle}>Room Data</Text>

          <TouchableOpacity
            style={styles.monthFilterPill}
            onPress={() => setDateModalVisible(true)}
            activeOpacity={0.8}
          >
            <Icon name="calendar-outline" size={15} color="#475569" />
            <Text style={styles.monthFilterText}>{monthMeta.yearMonthLabel}</Text>
            <Icon name="chevron-down" size={14} color="#64748B" />
          </TouchableOpacity>

          {loading ? (
            <ActivityIndicator size="small" color="#059669" style={{ marginVertical: 20 }} />
          ) : (
            dailyLogs.map((item, idx) => (
              <View key={`${item.date}-${idx}`} style={styles.dailyCard}>
                <Text style={styles.dailyDate}>{item.date}</Text>
                <View style={styles.dailyMetricsRow}>
                  <View style={styles.dailyMetricCol}>
                    <Text style={styles.dailyMetricLabel}>Video Duration</Text>
                    <Text style={styles.dailyMetricVal}>{Number(item.videoDurationMins || 0)} mins</Text>
                  </View>
                  <View style={styles.dailyMetricCol}>
                    <Text style={styles.dailyMetricLabel}>Mic Duration</Text>
                    <Text style={styles.dailyMetricVal}>{Number(item.micDurationMins || 0)} mins</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>
      </ScrollView>

      {/* Month / Year Picker Modal */}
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

      {/* Affiliated Agency Info Modal */}
      <Modal
        visible={agencyModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setAgencyModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.agencyModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>My Agency Details</Text>
              <TouchableOpacity onPress={() => setAgencyModalVisible(false)}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <View style={styles.agencyModalProfile}>
              <Image
                source={agency?.agencyLogo ? { uri: agency.agencyLogo } : DEFAULT_AGENCY_AVATAR}
                style={styles.agencyModalLogo}
              />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={styles.agencyModalName}>{agency?.agencyName || 'Direct Creator'}</Text>
                <Text style={styles.agencyModalCode}>Agency Code: {agency?.agencyCode || 'N/A'}</Text>
                <Text style={styles.agencyModalStatus}>
                  Status: {isOfficialHost ? 'Official Host' : 'Unverified / Regular'}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.modalPrimaryBtn}
              onPress={() => {
                setAgencyModalVisible(false);
                navigation.navigate('JoinAgency');
              }}
            >
              <Text style={styles.modalPrimaryBtnText}>View Agency Options</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Host Application Form Modal */}
      <Modal
        visible={applyModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setApplyModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.agencyModalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Official Host Application</Text>
              <TouchableOpacity onPress={() => setApplyModalVisible(false)}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Submit your details to accept the invitation from {selectedInvite?.agencyName}.
            </Text>

            <Text style={styles.formLabel}>Full Name</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Enter your real or display name"
              placeholderTextColor="#94A3B8"
              value={formName}
              onChangeText={setFormName}
            />

            <Text style={styles.formLabel}>User ID Number</Text>
            <TextInput
              style={[styles.formInput, { backgroundColor: '#F1F5F9', color: '#64748B' }]}
              value={String(user?.userId || '')}
              editable={false}
            />

            <Text style={styles.formLabel}>WhatsApp Number</Text>
            <TextInput
              style={styles.formInput}
              placeholder="+91 98765 43210"
              placeholderTextColor="#94A3B8"
              value={formWhatsApp}
              onChangeText={setFormWhatsApp}
              keyboardType="phone-pad"
            />

            <TouchableOpacity
              style={[
                styles.modalPrimaryBtn,
                (!formName.trim() || !formWhatsApp.trim() || submittingForm) && { opacity: 0.6 },
              ]}
              onPress={handleSubmitApplication}
              disabled={!formName.trim() || !formWhatsApp.trim() || submittingForm}
            >
              {submittingForm ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.modalPrimaryBtnText}>Submit to Agency</Text>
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
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    marginTop: 8,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#E2E8F0',
  },
  profileTextCol: {
    flex: 1,
    marginLeft: 12,
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hostName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    maxWidth: '68%',
  },
  hostBadgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 3,
  },
  hostBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  idText: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  myAgencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 14,
  },
  myAgencyLabel: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
  myAgencyRight: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '65%',
  },
  agencyLogoSmall: {
    width: 22,
    height: 22,
    borderRadius: 11,
    marginRight: 6,
    backgroundColor: '#E2E8F0',
  },
  agencyNameInline: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  bodyContent: {
    paddingHorizontal: 14,
  },
  invitationCard: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#6EE7B7',
    borderRadius: 14,
    padding: 14,
    marginBottom: 14,
  },
  invitationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  invitationTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#065F46',
  },
  invitationSub: {
    fontSize: 12.5,
    color: '#047857',
    marginBottom: 10,
  },
  openFormBtn: {
    backgroundColor: '#059669',
    borderRadius: 10,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openFormBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  subIncomeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  subIncomeBox: {
    flex: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  subIncomeLabel: {
    fontSize: 11.5,
    color: '#DCFCE7',
    fontWeight: '500',
    marginBottom: 8,
  },
  subIncomeBottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  subIncomeVal: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FEF9C3',
  },
  circleArrowBadge: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#FEF9C3',
    alignItems: 'center',
    justifyContent: 'center',
  },
  squareArrowBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#FEF9C3',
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
  monthFilterPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 6,
    marginBottom: 12,
    elevation: 1,
  },
  monthFilterText: {
    fontSize: 13.5,
    fontWeight: '600',
    color: '#0F172A',
  },
  dailyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  dailyDate: {
    fontSize: 14.5,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 10,
  },
  dailyMetricsRow: {
    flexDirection: 'row',
  },
  dailyMetricCol: {
    flex: 1,
  },
  dailyMetricLabel: {
    fontSize: 12,
    color: '#64748B',
    marginBottom: 4,
  },
  dailyMetricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  agencyModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
  },
  agencyModalProfile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    padding: 12,
    borderRadius: 12,
    marginBottom: 14,
  },
  agencyModalLogo: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#E2E8F0',
  },
  agencyModalName: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  agencyModalCode: {
    fontSize: 12.5,
    color: '#059669',
    fontWeight: '600',
    marginTop: 2,
  },
  agencyModalStatus: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
    marginTop: 8,
  },
  formInput: {
    height: 44,
    backgroundColor: '#F8FAFC',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    fontSize: 14,
    color: '#0F172A',
  },
  modalPrimaryBtn: {
    height: 46,
    backgroundColor: '#10B981',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  modalPrimaryBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});
