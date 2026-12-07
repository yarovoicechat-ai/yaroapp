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
  DEFAULT_AGENCY_AVATAR,
  GreenIncomeBannerCard,
  SelectDateModal,
  getMonthMetadata,
} from '../../components/agency/AgencyCenterShared';

const INVITE_ROLE_META = {
  bd: {
    title: 'Invite BD',
    cardTitle: 'Invite New BD',
    btnLabel: 'Invite BD',
    bgColors: ['#F5F3FF', '#FFFFFF'],
    btnBg: '#EDE9FE',
    btnColor: '#7C3AED',
    accent: '#7C3AED',
    sub: 'Enter numeric User ID to send an official BD Partner invitation.',
  },
  agency: {
    title: 'Invite Agency',
    cardTitle: 'Number of Invite Agency',
    btnLabel: 'Invite Agency',
    bgColors: ['#EFF6FF', '#FFFFFF'],
    btnBg: '#DBEAFE',
    btnColor: '#0284C7',
    accent: '#0284C7',
    sub: 'Enter numeric User ID to invite a partner as an Official Agency.',
  },
  host: {
    title: 'Invite Host',
    cardTitle: 'Number of Hosts',
    btnLabel: 'Invite Host',
    bgColors: ['#FFF1F6', '#FFFFFF'],
    btnBg: '#FCE7F3',
    btnColor: '#DB2777',
    accent: '#DB2777',
    sub: 'Enter numeric User ID to invite a creator as an Official Host.',
  },
};

export default function BDCenterScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);

  const normalizedRole = String(user?.role || '').replace(/[-_\s]/g, '').toLowerCase();
  const normalizedAppRole = String(user?.appRole || '').replace(/[-_\s]/g, '').toLowerCase();
  const isBdLeader = Boolean(
    user?.isBdLeader ||
    normalizedRole === 'bdleader' ||
    normalizedAppRole === 'bdleader' ||
    normalizedRole === 'owner' ||
    normalizedRole === 'superadmin' ||
    normalizedRole === 'admin'
  );
  const bdInviteRoles = useMemo(
    () => (isBdLeader ? ['bd', 'agency', 'host'] : ['agency', 'host']),
    [isBdLeader]
  );

  const now = useMemo(() => new Date(), []);
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(now.getMonth() + 1);
  const [dateModalVisible, setDateModalVisible] = useState(false);

  const [refreshing, setRefreshing] = useState(false);
  const [reportSummary, setReportSummary] = useState({
    totalBeans: 0,
    bdCount: 0,
    agencyCount: 0,
    hostCount: 0,
  });

  // Invite Modal State
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [inviteRole, setInviteRole] = useState('agency');
  const [inviteUserId, setInviteUserId] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);

  // Register Agency Modal State
  const [registerModalVisible, setRegisterModalVisible] = useState(false);
  const [agencyName, setAgencyName] = useState('');
  const [agencyCode, setAgencyCode] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [idProofDoc, setIdProofDoc] = useState('');
  const [regProofDoc, setRegProofDoc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchBdOverview = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      const monthStr = `${selectedYear}-${String(selectedMonth).padStart(2, '0')}`;
      const res = await apiUtil.get('/team/report', {
        params: { month: monthStr, page: 1 },
        suppressGlobalError: true,
      });
      if (res.data?.success && res.data?.data) {
        const d = res.data.data;
        const members = Array.isArray(d.members) ? d.members : Array.isArray(d.children) ? d.children : [];
        const counts = members.reduce(
          (acc, m) => {
            const r = String(m.role || '').replace(/[-_\s]/g, '').toLowerCase();
            if (r === 'bd') acc.bd += 1;
            else if (r === 'agency') acc.agency += 1;
            else if (r === 'host') acc.host += 1;
            return acc;
          },
          { bd: 0, agency: 0, host: 0 }
        );
        setReportSummary({
          totalBeans: Number(d.summary?.totalBeans ?? d.totals?.beans ?? d.root?.achievedBeans ?? user?.beans ?? 0),
          bdCount: Number(d.summary?.bdCount ?? counts.bd),
          agencyCount: Number(d.summary?.agencyCount ?? counts.agency),
          hostCount: Number(d.summary?.hostCount ?? counts.host),
        });
      }
    } catch (_err) {
      // keep existing or fallback summary
    } finally {
      setRefreshing(false);
    }
  }, [selectedYear, selectedMonth, user?.beans]);

  useFocusEffect(
    useCallback(() => {
      fetchBdOverview();
      return () => {};
    }, [fetchBdOverview])
  );

  const handleCopyId = () => {
    const idVal = String(user?.userId || '');
    if (!idVal) return;
    Clipboard?.setString?.(idVal);
    AlertService.showSuccess('Copied', `ID ${idVal} copied to clipboard.`);
  };

  const openInviteModal = (roleKey) => {
    setInviteRole(roleKey);
    setInviteUserId('');
    setInviteModalVisible(true);
  };

  const handleSendBdInvite = async () => {
    if (!inviteUserId.trim()) {
      AlertService.showError('Required', 'Please enter numeric User ID.');
      return;
    }
    try {
      setSendingInvite(true);
      const res = await apiUtil.post('/team/invitations', {
        recipientUserId: inviteUserId.trim(),
        role: inviteRole,
        requestKey: `bd-${inviteRole}-${inviteUserId.trim()}-${Date.now()}`,
      });
      if (res.data?.success) {
        AlertService.showSuccess(
          'Invitation Sent',
          `${inviteRole.toUpperCase()} invitation sent to User ID ${inviteUserId.trim()}.`
        );
        setInviteUserId('');
        setInviteModalVisible(false);
        fetchBdOverview(true);
      } else {
        AlertService.showError('Failed', res.data?.message || 'Could not send invitation');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Invitation failed');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRegisterAgency = async () => {
    if (!agencyName.trim() || !whatsapp.trim()) {
      AlertService.showError('Required', 'Please provide Agency Name and WhatsApp contact.');
      return;
    }

    try {
      setSubmitting(true);
      const docs = [];
      if (idProofDoc.trim()) docs.push({ type: 'ID_PROOF', url: idProofDoc.trim(), name: 'Government ID' });
      if (regProofDoc.trim()) docs.push({ type: 'REGISTRATION_CERT', url: regProofDoc.trim(), name: 'Registration / Address' });

      const res = await apiUtil.post('/agency/apply-bd', {
        name: agencyName.trim(),
        code: agencyCode.trim() || undefined,
        whatsappNumber: whatsapp.trim(),
        documents: docs,
        bdId: user?._id,
      });

      if (res.data?.success) {
        setRegisterModalVisible(false);
        Alert.alert(
          'Agency Registered Successfully!',
          'Your agency has been created and Agency Center is now unlocked on your profile.',
          [
            {
              text: 'Go to Agency Center',
              onPress: () => navigation.replace('AgencyCenter'),
            },
          ]
        );
      } else {
        AlertService.showError('Registration Failed', res.data?.message || 'Failed to submit agency application.');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Submission error.');
    } finally {
      setSubmitting(false);
    }
  };

  const monthMeta = useMemo(
    () => getMonthMetadata(selectedYear, selectedMonth),
    [selectedYear, selectedMonth]
  );

  const activeInviteMeta = INVITE_ROLE_META[inviteRole] || INVITE_ROLE_META.agency;

  const getRoleStatCount = (r) => {
    if (r === 'bd') return reportSummary.bdCount;
    if (r === 'agency') return reportSummary.agencyCount;
    return reportSummary.hostCount;
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => fetchBdOverview(true)}
            tintColor="#059669"
          />
        }
        contentContainerStyle={{ paddingBottom: bottomSafePadding + 28 }}
      >
        {/* Mint Top Gradient Header */}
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
            <Text style={styles.headerTitle}>{isBdLeader ? 'BD Leader Center' : 'BD Center'}</Text>
            <View style={{ width: 40 }} />
          </View>

          <View style={styles.profileRow}>
            <Image
              source={user?.image ? { uri: user.image } : DEFAULT_AGENCY_AVATAR}
              style={styles.avatar}
            />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <View style={styles.nameBadgeRow}>
                <Text style={styles.ownerName} numberOfLines={1}>
                  {user?.name || 'BD Partner'}
                </Text>
                <LinearGradient
                  colors={isBdLeader ? ['#7C3AED', '#6D28D9'] : ['#0EA5E9', '#0284C7']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.rolePill}
                >
                  <MaterialCommunityIcons name="briefcase-check" size={11} color="#FFFFFF" />
                  <Text style={styles.rolePillText}>{isBdLeader ? 'BD Leader' : 'BD'}</Text>
                </LinearGradient>
              </View>

              <TouchableOpacity style={styles.idRow} onPress={handleCopyId} activeOpacity={0.7}>
                <Text style={styles.idText}>ID: {user?.userId || '--'}</Text>
                <Icon name="copy-outline" size={13} color="#64748B" style={{ marginLeft: 6 }} />
              </TouchableOpacity>
            </View>
          </View>
        </LinearGradient>

        <View style={styles.bodyContent}>
          {/* Emerald Team Income & Analytics Banner */}
          <GreenIncomeBannerCard
            totalIncome={reportSummary.totalBeans}
            dateRangeLabel={monthMeta.rangeLabel}
            onPressDateRange={() => setDateModalVisible(true)}
          >
            <TouchableOpacity
              style={styles.bannerActionRow}
              onPress={() => navigation.navigate('BDDashboard')}
              activeOpacity={0.85}
            >
              <View style={styles.bannerActionLeft}>
                <MaterialCommunityIcons name="chart-line" size={24} color="#A7F3D0" />
                <View style={{ marginLeft: 12 }}>
                  <Text style={styles.bannerActionLabel}>
                    {isBdLeader ? 'BD Leader Dashboard' : 'BD Portal & Analytics'}
                  </Text>
                  <Text style={styles.bannerActionSub}>
                    View targets, downline members & revenue breakdown
                  </Text>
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
            {bdInviteRoles.map((r) => {
              const meta = INVITE_ROLE_META[r];
              return (
                <LinearGradient key={r} colors={meta.bgColors} style={styles.inviteStatCard}>
                  <Text style={styles.inviteStatLabel} numberOfLines={2}>
                    {meta.cardTitle}
                  </Text>
                  <Text style={styles.inviteStatCount}>
                    {formatCompactBalance(getRoleStatCount(r))}
                  </Text>
                  <TouchableOpacity
                    style={[styles.inviteSoftBtn, { backgroundColor: meta.btnBg }]}
                    onPress={() => openInviteModal(r)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.inviteSoftBtnText, { color: meta.btnColor }]} numberOfLines={1}>
                      {meta.btnLabel}
                    </Text>
                  </TouchableOpacity>
                </LinearGradient>
              );
            })}
          </View>

          {/* Navigation Menu Rows */}
          <View style={{ gap: 10, marginTop: 14 }}>
            <TouchableOpacity
              style={styles.menuRowCard}
              onPress={() => navigation.navigate('BDDashboard')}
              activeOpacity={0.75}
            >
              <View style={styles.menuRowLeft}>
                <MaterialCommunityIcons name="account-group-outline" size={20} color="#059669" />
                <Text style={styles.menuRowTitle}>
                  {isBdLeader ? 'BD Leader Team Hierarchy' : 'BD Team & Targets'}
                </Text>
              </View>
              <View style={styles.menuArrowCircle}>
                <Icon name="arrow-forward" size={14} color="#475569" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.menuRowCard}
              onPress={() => setRegisterModalVisible(true)}
              activeOpacity={0.75}
            >
              <View style={styles.menuRowLeft}>
                <MaterialCommunityIcons name="domain-plus" size={20} color="#0284C7" />
                <Text style={styles.menuRowTitle}>Register Talent Agency</Text>
              </View>
              <View style={styles.menuArrowCircle}>
                <Icon name="arrow-forward" size={14} color="#475569" />
              </View>
            </TouchableOpacity>
          </View>
        </View>
      </ScrollView>

      {/* Date Picker Modal */}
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

      {/* Quick Role Invite Modal */}
      <Modal
        visible={inviteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setInviteModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{activeInviteMeta.title}</Text>
              <TouchableOpacity onPress={() => setInviteModalVisible(false)}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>{activeInviteMeta.sub}</Text>

            <View style={styles.roleChipsRow}>
              {bdInviteRoles.map((r) => {
                const active = inviteRole === r;
                const meta = INVITE_ROLE_META[r];
                return (
                  <TouchableOpacity
                    key={r}
                    style={[
                      styles.roleChip,
                      active && { borderColor: meta.accent, backgroundColor: meta.btnBg },
                    ]}
                    onPress={() => setInviteRole(r)}
                  >
                    <Text style={[styles.roleChipText, active && { color: meta.btnColor }]}>
                      {meta.btnLabel}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>User ID</Text>
            <TextInput
              style={styles.grayInput}
              placeholder="Please Enter User ID"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              value={inviteUserId}
              onChangeText={setInviteUserId}
            />

            <TouchableOpacity
              style={[
                styles.primaryCta,
                { backgroundColor: activeInviteMeta.accent },
                (!inviteUserId.trim() || sendingInvite) && { opacity: 0.6 },
              ]}
              onPress={handleSendBdInvite}
              disabled={!inviteUserId.trim() || sendingInvite}
            >
              {sendingInvite ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryCtaText}>Send Invitation</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Agency Registration Modal */}
      <Modal
        visible={registerModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setRegisterModalVisible(false)}
      >
        <View style={styles.sheetBackdrop}>
          <View style={styles.sheetCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Register Talent Agency</Text>
              <TouchableOpacity onPress={() => setRegisterModalVisible(false)}>
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Fill agency and document details for official verification.
            </Text>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 420 }}>
              <Text style={styles.fieldLabel}>Agency Name *</Text>
              <TextInput
                style={styles.grayInput}
                placeholder="e.g. Royal Stars Talent Agency"
                placeholderTextColor="#94A3B8"
                value={agencyName}
                onChangeText={setAgencyName}
              />

              <Text style={styles.fieldLabel}>Desired Agency Code (Optional)</Text>
              <TextInput
                style={styles.grayInput}
                placeholder="e.g. AGY-ROYAL (Optional)"
                placeholderTextColor="#94A3B8"
                value={agencyCode}
                onChangeText={setAgencyCode}
                autoCapitalize="characters"
              />

              <Text style={styles.fieldLabel}>WhatsApp Contact Number *</Text>
              <TextInput
                style={styles.grayInput}
                placeholder="+91 98765 43210"
                placeholderTextColor="#94A3B8"
                value={whatsapp}
                onChangeText={setWhatsapp}
                keyboardType="phone-pad"
              />

              <Text style={styles.fieldLabel}>Government ID Proof</Text>
              <TextInput
                style={styles.grayInput}
                placeholder="Enter ID document reference / link"
                placeholderTextColor="#94A3B8"
                value={idProofDoc}
                onChangeText={setIdProofDoc}
              />

              <Text style={styles.fieldLabel}>Address Proof / Registration Certificate</Text>
              <TextInput
                style={styles.grayInput}
                placeholder="Enter registration certificate link"
                placeholderTextColor="#94A3B8"
                value={regProofDoc}
                onChangeText={setRegProofDoc}
              />
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.primaryCta,
                { backgroundColor: '#10B981', marginTop: 12 },
                (!agencyName.trim() || !whatsapp.trim() || submitting) && { opacity: 0.6 },
              ]}
              onPress={handleRegisterAgency}
              disabled={!agencyName.trim() || !whatsapp.trim() || submitting}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryCtaText}>Submit & Unlock Agency Center</Text>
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
    marginTop: 6,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#E2E8F0',
  },
  nameBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ownerName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    maxWidth: '64%',
  },
  rolePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  rolePillText: {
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
    fontSize: 12.5,
    color: '#475569',
    fontWeight: '500',
  },
  bodyContent: {
    paddingHorizontal: 14,
  },
  bannerActionRow: {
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
  bannerActionLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  bannerActionLabel: {
    fontSize: 13.5,
    color: '#ECFDF5',
    fontWeight: '700',
  },
  bannerActionSub: {
    fontSize: 11,
    color: '#D1FAE5',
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
    justifyContent: 'space-between',
  },
  inviteStatLabel: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
    textAlign: 'center',
    minHeight: 30,
  },
  inviteStatCount: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    marginVertical: 8,
  },
  inviteSoftBtn: {
    width: '100%',
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  inviteSoftBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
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
  menuArrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'flex-end',
  },
  sheetCard: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 20,
    paddingBottom: 28,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  modalTitle: {
    fontSize: 16.5,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 13,
    color: '#64748B',
    marginBottom: 14,
  },
  roleChipsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 14,
  },
  roleChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  roleChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  grayInput: {
    height: 46,
    backgroundColor: '#F3F4F6',
    borderRadius: 10,
    paddingHorizontal: 12,
    fontSize: 14.5,
    color: '#0F172A',
    marginBottom: 12,
  },
  primaryCta: {
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '700',
  },
});
