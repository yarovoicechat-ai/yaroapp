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
  Linking,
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

export default function AgencyCenterScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [agencyData, setAgencyData] = useState(null);
  const [activeTab, setActiveTab] = useState('hosts'); // 'hosts' | 'pending' | 'targets'

  // Invite Host modal state
  const [inviteModalVisible, setInviteModalVisible] = useState(false);
  const [targetHostId, setTargetHostId] = useState('');
  const [targetHostCode, setTargetHostCode] = useState('');
  const [inviting, setInviting] = useState(false);

  // Approval action state
  const [processingId, setProcessingId] = useState(null);

  useFocusEffect(
    useCallback(() => {
      fetchAgencyCenter();
      return () => {};
    }, [])
  );

  const fetchAgencyCenter = async () => {
    try {
      setLoading(true);
      const res = await apiUtil.get('/agency/center');
      if (res.data?.success && res.data.data) {
        setAgencyData(res.data.data);
      }
    } catch (err) {
      console.warn("Failed to load agency center:", err?.message);
      // Fallback
      setAgencyData({
        agency: {
          name: user?.agencyName || `${user?.name || 'Creator'}'s Agency`,
          code: user?.agencyCode || `AGY-${user?.userId || 10882}`,
          logo: user?.agencyLogo || user?.image || '',
          ownerId: user?.userId,
          ownerName: user?.name,
          commissionRate: 15,
          totalHosts: 0,
          totalBeans: 0,
          commissionTiers: [
            { target: 100000, percent: 10 },
            { target: 500000, percent: 15 },
            { target: 1000000, percent: 20 },
            { target: 3000000, percent: 25 },
            { target: 5000000, percent: 30 }
          ],
          currentTier: { target: 500000, percent: 15 }
        },
        hosts: [],
        pendingApplications: []
      });
    } finally {
      setLoading(false);
    }
  };

  const handleSendInvite = async () => {
    const trimmedId = targetHostId.trim();
    if (!trimmedId) {
      AlertService.showError("Required", "Please enter the user ID number to invite.");
      return;
    }

    try {
      setInviting(true);
      const res = await apiUtil.post('/agency/invite-host', {
        hostUserId: trimmedId,
        ...(targetHostCode.trim() ? { hostCode: targetHostCode.trim() } : {}),
      });

      if (res.data?.success) {
        AlertService.showSuccess("Invitation Sent", res.data?.message || "Host invitation sent successfully.");
        setInviteModalVisible(false);
        setTargetHostId('');
        setTargetHostCode('');
        fetchAgencyCenter();
      } else {
        if (res.data?.code === 'ALREADY_HOST' || res.data?.message?.toLowerCase().includes('already host')) {
          AlertService.showError("Already Host", "This user is already an Official Host.");
        } else {
          AlertService.showError("Invite Failed", res.data?.message || "Failed to invite host.");
        }
      }
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "";
      if (msg.toLowerCase().includes('already host') || err?.response?.data?.code === 'ALREADY_HOST') {
        AlertService.showError("Already Host", "This user is already an Official Host.");
      } else {
        AlertService.showError("Invite Error", msg || "User not found or unable to send invitation.");
      }
    } finally {
      setInviting(false);
    }
  };

  const handleApproveHost = async (invitationId, hostName) => {
    Alert.alert(
      "Approve Official Host",
      `Are you sure you want to approve ${hostName} as an Official Host of your agency?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Approve",
          onPress: async () => {
            try {
              setProcessingId(invitationId);
              const res = await apiUtil.post(`/agency/invitations/${invitationId}/approve`);
              if (res.data?.success) {
                AlertService.showSuccess("Host Approved", `${hostName} is now an Official Host!`);
                fetchAgencyCenter();
              } else {
                AlertService.showError("Approval Failed", res.data?.message || "Unable to approve host.");
              }
            } catch (err) {
              AlertService.showError("Approval Error", err?.response?.data?.message || err?.message || "Failed to approve host.");
            } finally {
              setProcessingId(null);
            }
          }
        }
      ]
    );
  };

  const handleRejectHost = async (invitationId) => {
    try {
      setProcessingId(invitationId);
      const res = await apiUtil.post(`/agency/invitations/${invitationId}/reject`);
      if (res.data?.success) {
        AlertService.showSuccess("Application Rejected", "Host application rejected.");
        fetchAgencyCenter();
      }
    } catch (err) {
      AlertService.showError("Error", err?.response?.data?.message || "Failed to reject.");
    } finally {
      setProcessingId(null);
    }
  };

  const agency = agencyData?.agency || {};
  const hosts = agencyData?.hosts || [];
  const pendingApplications = agencyData?.pendingApplications || [];
  const tiers = agency?.commissionTiers || [];

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0F19" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Agency Center</Text>
        <TouchableOpacity onPress={() => setInviteModalVisible(true)} style={styles.headerActionBtn}>
          <MaterialCommunityIcons name="account-plus" size={22} color="#F59E0B" />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollArea, { paddingBottom: bottomSafePadding + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Top Section: Agency Details Card */}
        <LinearGradient
          colors={['#1F1D36', '#3B185F', '#511281']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.agencyTopCard}
        >
          <View style={styles.agencyInfoRow}>
            <Image
              source={{ uri: agency.logo || user?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
              style={styles.agencyLogo}
            />
            <View style={styles.agencyDetailsCol}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.agencyName} numberOfLines={1}>{agency.name || 'Official Agency'}</Text>
                <MaterialIcons name="verified" size={18} color="#F59E0B" style={{ marginLeft: 6 }} />
              </View>
              <View style={styles.agencyCodePill}>
                <Text style={styles.agencyCodeText}>Agency ID: {agency.code || 'AGY-108'}</Text>
              </View>
              <Text style={styles.ownerText}>Owner: {agency.ownerName || user?.name} (ID: {agency.ownerId || user?.userId})</Text>
            </View>
          </View>

          {/* Quick Metrics */}
          <View style={styles.metricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{hosts.length}</Text>
              <Text style={styles.metricLabel}>Active Hosts</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{agency.commissionRate || 15}%</Text>
              <Text style={styles.metricLabel}>Commission</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricVal}>{(agency.totalBeans || 0).toLocaleString()}</Text>
              <Text style={styles.metricLabel}>Total Beans</Text>
            </View>
          </View>

          {/* Invite Host Banner Button */}
          <TouchableOpacity
            style={styles.inviteHostBannerBtn}
            onPress={() => setInviteModalVisible(true)}
            activeOpacity={0.85}
          >
            <MaterialCommunityIcons name="account-plus-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
            <Text style={styles.inviteHostBannerText}>Invite Host to Agency</Text>
          </TouchableOpacity>
        </LinearGradient>

        {/* Tab Selector */}
        <View style={styles.tabsRow}>
          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'hosts' && styles.tabBtnActive]}
            onPress={() => setActiveTab('hosts')}
          >
            <Text style={[styles.tabText, activeTab === 'hosts' && styles.tabTextActive]}>
              Hosts ({hosts.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'pending' && styles.tabBtnActive]}
            onPress={() => setActiveTab('pending')}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={[styles.tabText, activeTab === 'pending' && styles.tabTextActive]}>
                Pending Approvals
              </Text>
              {pendingApplications.length > 0 && (
                <View style={styles.badgeCount}>
                  <Text style={styles.badgeCountText}>{pendingApplications.length}</Text>
                </View>
              )}
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.tabBtn, activeTab === 'targets' && styles.tabBtnActive]}
            onPress={() => setActiveTab('targets')}
          >
            <Text style={[styles.tabText, activeTab === 'targets' && styles.tabTextActive]}>
              Target & Commission
            </Text>
          </TouchableOpacity>
        </View>

        {/* Tab 1: Official Hosts List */}
        {activeTab === 'hosts' && (
          <View style={styles.card}>
            <View style={styles.cardHeaderRow}>
              <Text style={styles.cardTitle}>Official Agency Hosts</Text>
              <TouchableOpacity onPress={() => setInviteModalVisible(true)}>
                <Text style={styles.addHostText}>+ Invite Host</Text>
              </TouchableOpacity>
            </View>

            {hosts.length === 0 ? (
              <View style={styles.emptyWrap}>
                <MaterialCommunityIcons name="account-group-outline" size={48} color="#64748B" />
                <Text style={styles.emptyTitle}>No Hosts Yet</Text>
                <Text style={styles.emptySub}>Invite creators using their User ID to join your official hosting team.</Text>
                <TouchableOpacity
                  style={styles.emptyActionBtn}
                  onPress={() => setInviteModalVisible(true)}
                >
                  <Text style={styles.emptyActionText}>Invite First Host</Text>
                </TouchableOpacity>
              </View>
            ) : (
              hosts.map((host, idx) => (
                <View key={host._id || idx} style={styles.hostRow}>
                  <Image
                    source={{ uri: host.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
                    style={styles.hostAvatar}
                  />
                  <View style={styles.hostInfo}>
                    <Text style={styles.hostName} numberOfLines={1}>{host.name}</Text>
                    <Text style={styles.hostSub}>User ID: {host.userId} | Level: {host.level || 1}</Text>
                    <Text style={styles.hostBeans}>Beans: {(host.beans || 0).toLocaleString()} 🫘</Text>
                  </View>
                  <View style={styles.officialBadge}>
                    <Text style={styles.officialBadgeText}>Official</Text>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* Tab 2: Pending Applications */}
        {activeTab === 'pending' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Pending Host Applications</Text>
            <Text style={styles.cardSubtitle}>Review and approve hosts who submitted application forms</Text>

            {pendingApplications.length === 0 ? (
              <View style={styles.emptyWrap}>
                <MaterialCommunityIcons name="check-decagram-outline" size={48} color="#10B981" />
                <Text style={styles.emptyTitle}>All Clear!</Text>
                <Text style={styles.emptySub}>No pending host approvals waiting right now.</Text>
              </View>
            ) : (
              pendingApplications.map((app, idx) => (
                <View key={app._id || idx} style={styles.pendingCard}>
                  <View style={styles.pendingHeader}>
                    <Image
                      source={{ uri: app.hostObjectId?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp' }}
                      style={styles.pendingAvatar}
                    />
                    <View style={styles.pendingInfo}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        <Text style={styles.pendingName}>{app.fullName || app.hostObjectId?.name || 'Applicant'}</Text>
                        {app.requestType && app.requestType !== 'join' ? (
                          <View style={{ backgroundColor: 'rgba(245,158,11,0.2)', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6 }}>
                            <Text style={{ color: '#FBBF24', fontSize: 10, fontWeight: '800' }}>
                              {app.requestType === 'become_agency' ? 'BECOME AGENCY' : 'CHANGE AGENCY'}
                            </Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.pendingSub}>User ID: {app.hostUserId}</Text>
                      <Text style={styles.pendingPhone}>WhatsApp: {app.whatsappNumber || 'N/A'}</Text>
                      {Array.isArray(app.hostCategories) && app.hostCategories.length > 0 ? (
                        <Text style={{ color: '#A5B4FC', fontSize: 11.5, marginTop: 2, fontWeight: '600' }}>
                          Category: {app.hostCategories.map((c) => (c === 'room' ? 'Group Voice Room' : c === 'live' ? 'Live Host' : c)).join(' + ')}
                        </Text>
                      ) : null}
                      {app.verificationVideoUrl ? (
                        <TouchableOpacity
                          style={{ marginTop: 6, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(219,39,119,0.22)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 }}
                          onPress={() => Linking.openURL(app.verificationVideoUrl).catch(() => AlertService.show('Video', app.verificationVideoUrl, 'info'))}
                        >
                          <Icon name="videocam" size={14} color="#F472B6" />
                          <Text style={{ color: '#F9A8D4', fontSize: 11.5, fontWeight: '700' }}>Watch Verification Video</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                  </View>

                  <View style={styles.pendingActionsRow}>
                    <TouchableOpacity
                      style={styles.rejectBtn}
                      onPress={() => handleRejectHost(app._id)}
                      disabled={processingId === app._id}
                    >
                      <Text style={styles.rejectBtnText}>Reject</Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.approveBtn}
                      onPress={() => handleApproveHost(app._id, app.fullName || app.hostObjectId?.name)}
                      disabled={processingId === app._id}
                    >
                      {processingId === app._id ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <Text style={styles.approveBtnText}>Approve Host</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {/* Tab 3: Target & % Commission Ladder */}
        {activeTab === 'targets' && (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Commission & Monthly Targets</Text>
            <Text style={styles.cardSubtitle}>Agency commission increases based on total beans achieved by your hosts</Text>

            <View style={styles.targetTable}>
              <View style={styles.tableHeader}>
                <Text style={[styles.tableColHeader, { flex: 1.5 }]}>Monthly Target</Text>
                <Text style={[styles.tableColHeader, { flex: 1, textAlign: 'center' }]}>Commission %</Text>
                <Text style={[styles.tableColHeader, { flex: 1, textAlign: 'right' }]}>Status</Text>
              </View>

              {tiers.map((tier, idx) => {
                const totalAchieved = agency.totalBeans || 0;
                const isReached = totalAchieved >= tier.target;

                return (
                  <View
                    key={idx}
                    style={[
                      styles.tableRow,
                      isReached && styles.tableRowAchieved
                    ]}
                  >
                    <View style={{ flex: 1.5, flexDirection: 'row', alignItems: 'center' }}>
                      <Text style={{ fontSize: 16, marginRight: 6 }}>🫘</Text>
                      <Text style={styles.tierTargetText}>{tier.target.toLocaleString()}</Text>
                    </View>
                    <Text style={[styles.tierPercentText, { flex: 1, textAlign: 'center' }]}>
                      {tier.percent}%
                    </Text>
                    <View style={{ flex: 1, alignItems: 'flex-end' }}>
                      <View style={[styles.tierStatusBadge, isReached ? styles.badgeSuccess : styles.badgePending]}>
                        <Text style={[styles.tierStatusText, isReached ? { color: '#10B981' } : { color: '#94A3B8' }]}>
                          {isReached ? 'Active' : 'Locked'}
                        </Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>

      {/* Invite Host Modal */}
      <Modal visible={inviteModalVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Invite Host to Agency</Text>
              <TouchableOpacity onPress={() => setInviteModalVisible(false)}>
                <Icon name="close" size={24} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              Enter the user's ID number and Host Code (from their Join Agency page). They will receive your invitation right away.
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Enter User ID (e.g. 530015240)"
              placeholderTextColor="#94A3B8"
              value={targetHostId}
              onChangeText={setTargetHostId}
              keyboardType="number-pad"
            />

            <TextInput
              style={[styles.modalInput, { marginTop: 10 }]}
              placeholder="Enter Host Code (Optional, e.g. yPGKDI)"
              placeholderTextColor="#94A3B8"
              value={targetHostCode}
              onChangeText={setTargetHostCode}
              autoCapitalize="none"
              autoCorrect={false}
            />

            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setInviteModalVisible(false)}
              >
                <Text style={styles.modalCancelText}>Cancel</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.modalSubmitBtn, (!targetHostId.trim() || inviting) && { opacity: 0.6 }]}
                onPress={handleSendInvite}
                disabled={!targetHostId.trim() || inviting}
              >
                {inviting ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.modalSubmitText}>Send Invite</Text>
                )}
              </TouchableOpacity>
            </View>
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
  headerActionBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scrollArea: {
    padding: 16,
  },
  agencyTopCard: {
    borderRadius: 20,
    padding: 18,
    marginBottom: 20,
    elevation: 8,
  },
  agencyInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  agencyLogo: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: '#F59E0B',
    backgroundColor: '#1E293B',
  },
  agencyDetailsCol: {
    flex: 1,
    marginLeft: 14,
  },
  agencyName: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#FFF',
  },
  agencyCodePill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(245, 158, 11, 0.2)',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 4,
  },
  agencyCodeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  ownerText: {
    fontSize: 11,
    color: '#CBD5E1',
    marginTop: 4,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.3)',
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 10,
    marginBottom: 14,
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
  },
  metricLabel: {
    fontSize: 10,
    color: '#94A3B8',
    marginTop: 2,
  },
  metricDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255,255,255,0.15)',
  },
  inviteHostBannerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F59E0B',
    borderRadius: 12,
    height: 44,
  },
  inviteHostBannerText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#000',
  },
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 4,
    marginBottom: 16,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabBtnActive: {
    backgroundColor: '#0F172A',
  },
  tabText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#94A3B8',
  },
  tabTextActive: {
    color: '#F59E0B',
  },
  badgeCount: {
    backgroundColor: '#EF4444',
    borderRadius: 8,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 4,
  },
  badgeCountText: {
    fontSize: 10,
    fontWeight: 'bold',
    color: '#FFF',
  },
  card: {
    backgroundColor: '#131B2E',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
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
  addHostText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  hostRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  hostAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#334155',
  },
  hostInfo: {
    flex: 1,
    marginLeft: 12,
  },
  hostName: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#FFF',
  },
  hostSub: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 2,
  },
  hostBeans: {
    fontSize: 11,
    color: '#F59E0B',
    fontWeight: '600',
    marginTop: 2,
  },
  officialBadge: {
    backgroundColor: 'rgba(16, 185, 129, 0.15)',
    borderWidth: 1,
    borderColor: '#10B981',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  officialBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#10B981',
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 240,
  },
  emptyActionBtn: {
    marginTop: 14,
    backgroundColor: '#F59E0B',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  emptyActionText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#000',
  },
  pendingCard: {
    backgroundColor: '#1E293B',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  pendingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  pendingAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#334155',
  },
  pendingInfo: {
    flex: 1,
    marginLeft: 12,
  },
  pendingName: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
  pendingSub: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 2,
  },
  pendingPhone: {
    fontSize: 12,
    color: '#10B981',
    fontWeight: '600',
    marginTop: 2,
  },
  pendingActionsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  rejectBtn: {
    flex: 1,
    height: 40,
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#EF4444',
  },
  approveBtn: {
    flex: 1.5,
    height: 40,
    backgroundColor: '#10B981',
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  approveBtnText: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#FFF',
  },
  targetTable: {
    backgroundColor: '#0F172A',
    borderRadius: 12,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    paddingVertical: 10,
    paddingHorizontal: 12,
    backgroundColor: '#1E293B',
  },
  tableColHeader: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#94A3B8',
    textTransform: 'uppercase',
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#1E293B',
  },
  tableRowAchieved: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
  },
  tierTargetText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFF',
  },
  tierPercentText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#F59E0B',
  },
  tierStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  badgeSuccess: {
    backgroundColor: 'rgba(16, 185, 129, 0.2)',
  },
  badgePending: {
    backgroundColor: 'rgba(148, 163, 184, 0.15)',
  },
  tierStatusText: {
    fontSize: 11,
    fontWeight: 'bold',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalBox: {
    width: '100%',
    backgroundColor: '#1E293B',
    borderRadius: 18,
    padding: 20,
  },
  modalHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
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
  modalInput: {
    height: 48,
    backgroundColor: '#0F172A',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#FFF',
    marginBottom: 18,
  },
  modalActionsRow: {
    flexDirection: 'row',
    gap: 12,
  },
  modalCancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#334155',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#CBD5E1',
  },
  modalSubmitBtn: {
    flex: 1.5,
    height: 44,
    borderRadius: 10,
    backgroundColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalSubmitText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#000',
  },
});
