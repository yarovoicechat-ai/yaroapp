import React, { useState, useEffect, useContext, useCallback } from 'react';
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
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

export default function HostCenterScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [hostData, setHostData] = useState(null);
  const [invitations, setInvitations] = useState([]);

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

  const fetchHostCenterData = async () => {
    try {
      setLoading(true);
      const [centerRes, inviteRes] = await Promise.allSettled([
        apiUtil.get('/agency/host-center'),
        apiUtil.get('/agency/invitations/my')
      ]);

      if (centerRes.status === 'fulfilled' && centerRes.value?.data?.data?.host) {
        setHostData(centerRes.value.data.data.host);
      } else {
        // Fallback
        setHostData({
          userId: user?.userId,
          name: user?.name,
          userName: user?.userName,
          image: user?.image,
          isHost: Boolean(user?.isHost || user?.hostStatus === 'approved'),
          hostStatus: user?.hostStatus || (user?.isHost ? 'approved' : 'none'),
          beans: user?.beans || 0,
          diamonds: user?.diamonds || 0,
          agency: {
            agencyCode: user?.agencyCode || 'AGY-10882',
            agencyName: user?.agencyName || 'Official Agency',
            agencyLogo: user?.agencyLogo || '',
          }
        });
      }

      if (inviteRes.status === 'fulfilled' && inviteRes.value?.data?.data?.invitations) {
        setInvitations(inviteRes.value.data.data.invitations);
      }
    } catch (err) {
      console.warn("Error fetching host center:", err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleOpenApplyModal = (invite) => {
    setSelectedInvite(invite);
    setFormName(user?.name || '');
    setFormWhatsApp('');
    setApplyModalVisible(true);
  };

  const handleSubmitApplication = async () => {
    if (!formName.trim() || !formWhatsApp.trim()) {
      AlertService.showError("Required", "Please fill your Full Name and WhatsApp number.");
      return;
    }

    if (!selectedInvite?._id) {
      AlertService.showError("Error", "No invitation selected.");
      return;
    }

    try {
      setSubmittingForm(true);
      const res = await apiUtil.post(`/agency/invitations/${selectedInvite._id}/apply`, {
        fullName: formName.trim(),
        whatsappNumber: formWhatsApp.trim()
      });

      if (res.data?.success) {
        AlertService.showSuccess(
          "Application Submitted!",
          "Your details have been submitted to the agency for approval. You will receive an official host badge once approved."
        );
        setApplyModalVisible(false);
        fetchHostCenterData();
      } else {
        AlertService.showError("Submission Failed", res.data?.message || "Failed to submit application.");
      }
    } catch (err) {
      AlertService.showError("Error", err?.response?.data?.message || err?.message || "Failed to submit application.");
    } finally {
      setSubmittingForm(false);
    }
  };

  const agency = hostData?.agency || {};
  const isOfficialHost = Boolean(hostData?.isHost || hostData?.hostStatus === 'approved' || user?.isHost);

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0F19" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Host Center</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollArea, { paddingBottom: bottomSafePadding + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Pending Agency Invitations Banner (if any) */}
        {invitations.length > 0 && !isOfficialHost && (
          <View style={styles.invitationCard}>
            <View style={styles.invitationHeader}>
              <MaterialCommunityIcons name="email-seal-outline" size={24} color="#F59E0B" />
              <Text style={styles.invitationTitle}>Agency Hosting Invitation Received!</Text>
            </View>
            <Text style={styles.invitationSub}>
              You have been invited by <Text style={{ color: '#F59E0B', fontWeight: 'bold' }}>{invitations[0].agencyName}</Text> to become an Official Host.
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

        {/* Top Section: Host Profile & Status */}
        <LinearGradient
          colors={isOfficialHost ? ['#065F46', '#047857', '#059669'] : ['#1E293B', '#334155', '#475569']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hostStatusCard}
        >
          <View style={styles.hostProfileRow}>
            <Image
              source={{ uri: user?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
              style={styles.hostAvatar}
            />
            <View style={styles.hostProfileInfo}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.hostName} numberOfLines={1}>{user?.name || 'Creator'}</Text>
                {isOfficialHost && (
                  <MaterialIcons name="verified" size={18} color="#FBBF24" style={{ marginLeft: 6 }} />
                )}
              </View>
              <Text style={styles.hostIdText}>User ID: {user?.userId}</Text>
              <View style={[styles.statusBadge, isOfficialHost ? styles.statusBadgeApproved : styles.statusBadgePending]}>
                <Text style={styles.statusBadgeText}>
                  {isOfficialHost ? '🌟 Official Host' : 'Application Needed'}
                </Text>
              </View>
            </View>
          </View>

          {/* Beans Earnings Row */}
          <View style={styles.earningsRow}>
            <View style={styles.earningItem}>
              <Text style={styles.earningVal}>{(hostData?.beans || user?.beans || 0).toLocaleString()} 🫘</Text>
              <Text style={styles.earningLabel}>Beans Balance</Text>
            </View>
            <View style={styles.earningDivider} />
            <View style={styles.earningItem}>
              <Text style={styles.earningVal}>{user?.level || 1}</Text>
              <Text style={styles.earningLabel}>Host Level</Text>
            </View>
            <View style={styles.earningDivider} />
            <View style={styles.earningItem}>
              <Text style={styles.earningVal}>{isOfficialHost ? 'Active' : 'Regular'}</Text>
              <Text style={styles.earningLabel}>Stage Status</Text>
            </View>
          </View>
        </LinearGradient>

        {/* CRUCIAL REQUIREMENT: Host Center me agency ka number agency name and agency logo show hoga */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Affiliated Agency Information</Text>
          <Text style={styles.cardSubtitle}>Your registered talent agency and official representation</Text>

          <View style={styles.agencyDisplayBox}>
            <Image
              source={{ uri: agency.agencyLogo || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
              style={styles.agencyLogoBig}
            />
            <View style={styles.agencyTextCol}>
              <Text style={styles.agencyNameBig}>{agency.agencyName || 'Elite Creators Agency'}</Text>

              <View style={styles.agencyCodeWrap}>
                <MaterialCommunityIcons name="card-account-details-outline" size={16} color="#F59E0B" />
                <Text style={styles.agencyCodeBig}>Agency No: {agency.agencyCode || 'AGY-10882'}</Text>
              </View>

              <View style={styles.agencyOfficialBadge}>
                <Text style={styles.agencyOfficialBadgeText}>Verified Partner</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Hosting Guidelines & Perks */}
        <View style={styles.card}>
          <Text style={styles.cardHeaderTitle}>Official Host Benefits</Text>
          <View style={styles.perkRow}>
            <Text style={styles.perkIcon}>🎤</Text>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.perkTitle}>Dedicated Voice Stage</Text>
              <Text style={styles.perkSub}>Priority room seat locking and audience charm ranking privileges.</Text>
            </View>
          </View>

          <View style={styles.perkRow}>
            <Image source={require('../../assets/icons/coin.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.perkTitle}>Weekly Beans Cashout</Text>
              <Text style={styles.perkSub}>Direct withdrawal for beans earned through gifts and party contributions.</Text>
            </View>
          </View>

          <View style={styles.perkRow}>
            <Text style={styles.perkIcon}>🛡️</Text>
            <View style={{ flex: 1, marginLeft: 10 }}>
              <Text style={styles.perkTitle}>Agency Support & Security</Text>
              <Text style={styles.perkSub}>Your agency provides content guidance, event features, and account protection.</Text>
            </View>
          </View>
        </View>
      </ScrollView>

      {/* Host Application Form Modal */}
      <Modal visible={applyModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Official Host Application</Text>
              <TouchableOpacity onPress={() => setApplyModalVisible(false)}>
                <Icon name="close" size={24} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Fill in your details to accept the invitation from {selectedInvite?.agencyName}. Your agency will review and approve your official status.
            </Text>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>Full Name</Text>
              <TextInput
                style={styles.formInput}
                placeholder="Enter your real or display name"
                placeholderTextColor="#94A3B8"
                value={formName}
                onChangeText={setFormName}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>User ID Number</Text>
              <TextInput
                style={[styles.formInput, { backgroundColor: '#131B2E', color: '#94A3B8' }]}
                value={String(user?.userId || '')}
                editable={false}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.formLabel}>WhatsApp Number</Text>
              <TextInput
                style={styles.formInput}
                placeholder="+91 98765 43210"
                placeholderTextColor="#94A3B8"
                value={formWhatsApp}
                onChangeText={setFormWhatsApp}
                keyboardType="phone-pad"
              />
            </View>

            <TouchableOpacity
              style={[styles.submitFormBtn, (!formName.trim() || !formWhatsApp.trim() || submittingForm) && { opacity: 0.6 }]}
              onPress={handleSubmitApplication}
              disabled={!formName.trim() || !formWhatsApp.trim() || submittingForm}
            >
              {submittingForm ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Text style={styles.submitFormBtnText}>Submit to Agency for Approval</Text>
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
    backgroundColor: '#0B0F19',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
  },
  scrollArea: {
    padding: 16,
  },
  invitationCard: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: '#F59E0B',
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  invitationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  invitationTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#F59E0B',
    marginLeft: 8,
  },
  invitationSub: {
    fontSize: 13,
    color: '#CBD5E1',
    lineHeight: 18,
    marginBottom: 12,
  },
  openFormBtn: {
    backgroundColor: '#F59E0B',
    borderRadius: 10,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  openFormBtnText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#000',
  },
  hostStatusCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    elevation: 8,
  },
  hostProfileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  hostAvatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#FFF',
    backgroundColor: '#334155',
  },
  hostProfileInfo: {
    flex: 1,
    marginLeft: 14,
  },
  hostName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFF',
  },
  hostIdText: {
    fontSize: 12,
    color: '#CBD5E1',
    marginTop: 2,
  },
  statusBadge: {
    alignSelf: 'flex-start',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginTop: 6,
  },
  statusBadgeApproved: {
    backgroundColor: 'rgba(251, 191, 36, 0.25)',
  },
  statusBadgePending: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#FFF',
  },
  earningsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
  },
  earningItem: {
    flex: 1,
    alignItems: 'center',
  },
  earningVal: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
  earningLabel: {
    fontSize: 10,
    color: '#CBD5E1',
    marginTop: 2,
  },
  earningDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  card: {
    backgroundColor: '#131B2E',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    marginBottom: 16,
  },
  cardHeaderTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  cardSubtitle: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
    marginBottom: 14,
  },
  agencyDisplayBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1E293B',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#334155',
  },
  agencyLogoBig: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: '#334155',
    borderWidth: 2,
    borderColor: '#F59E0B',
  },
  agencyTextCol: {
    flex: 1,
    marginLeft: 14,
  },
  agencyNameBig: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  agencyCodeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  agencyCodeBig: {
    fontSize: 13,
    fontWeight: '700',
    color: '#F59E0B',
    marginLeft: 4,
  },
  agencyOfficialBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
    marginTop: 6,
  },
  agencyOfficialBadgeText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#10B981',
  },
  perkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  perkIcon: {
    fontSize: 22,
  },
  perkTitle: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFF',
  },
  perkSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 20,
    padding: 20,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFF',
  },
  modalSub: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 18,
    marginBottom: 16,
  },
  formGroup: {
    marginBottom: 14,
  },
  formLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#CBD5E1',
    marginBottom: 6,
  },
  formInput: {
    height: 48,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#FFF',
  },
  submitFormBtn: {
    height: 48,
    backgroundColor: '#10B981',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  submitFormBtnText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
});
