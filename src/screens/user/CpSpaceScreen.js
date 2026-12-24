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
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset } from '../../utils/safeAreaUtils';
import { getUserAvatar } from '../../utils/avatarUtil';
import { RELATION_META, getRelationMeta } from '../../components/relationship/relationshipConfig';

const RELATION_TABS = [
  { key: 'cp', label: 'CP', emoji: '❤️' },
  { key: 'bestfriend', label: 'Best Friend', emoji: '⭐' },
  { key: 'brother_sister', label: 'Bro / Sis', emoji: '🛡️' },
];

export default function CpSpaceScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { user, fetchUserProfile } = useContext(AuthContext);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [isCpEnabled, setIsCpEnabled] = useState(true);
  const [activeTab, setActiveTab] = useState('cp');

  const [relationships, setRelationships] = useState([]);
  const [incomingProposals, setIncomingProposals] = useState([]);
  const [outgoingProposals, setOutgoingProposals] = useState([]);
  const [settings, setSettings] = useState({
    penalties: { cp: 50000, bestfriend: 20000, brother_sister: 20000 },
    maxSlots: { cp: 1, bestfriend: 3, brother_sister: 5 },
  });

  // Invite Modal
  const [inviteVisible, setInviteVisible] = useState(false);
  const [inviteRelationType, setInviteRelationType] = useState('cp');
  const [partnerNumericId, setPartnerNumericId] = useState('');
  const [inviteMessage, setInviteMessage] = useState('');
  const [sendingInvite, setSendingInvite] = useState(false);

  // Wall Modal
  const [wallBond, setWallBond] = useState(null);
  const [wallText, setWallText] = useState('');
  const [postingWall, setPostingWall] = useState(false);

  const [processingId, setProcessingId] = useState(null);

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      const res = await apiUtil.get('/couple/my', { suppressGlobalError: true });
      const data = res?.data?.data || res?.data || {};
      setIsCpEnabled(data.isCpEnabled !== false);
      setRelationships(Array.isArray(data.relationships) ? data.relationships : []);
      setIncomingProposals(Array.isArray(data.incomingProposals) ? data.incomingProposals : []);
      setOutgoingProposals(Array.isArray(data.outgoingProposals) ? data.outgoingProposals : []);
      if (data.relationshipSettings) {
        setSettings(data.relationshipSettings);
      }
    } catch (_) {
      // ignore
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSendInvite = async () => {
    if (!partnerNumericId.trim() || sendingInvite) {
      AlertService.show('Missing ID', 'Please enter partner Yaro ID.', 'warning');
      return;
    }
    try {
      setSendingInvite(true);
      const res = await apiUtil.post('/couple/propose', {
        partnerNumericId: partnerNumericId.trim(),
        relationType: inviteRelationType,
        message: inviteMessage.trim() || undefined,
      });
      if (res?.data?.success !== false) {
        AlertService.show('Invite Sent', res?.data?.message || 'Relationship invite sent!', 'success');
        setInviteVisible(false);
        setPartnerNumericId('');
        setInviteMessage('');
        loadData(true);
      } else {
        AlertService.show('Notice', res?.data?.message || 'Could not send invite.', 'warning');
      }
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || err?.message || 'Failed to send invite.', 'error');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleRespondProposal = async (proposalId, action) => {
    try {
      setProcessingId(proposalId);
      const res = await apiUtil.post(`/couple/proposals/${proposalId}/respond`, { action });
      AlertService.show(
        action === 'accept' ? 'Bonded!' : 'Declined',
        res?.data?.message || 'Updated successfully.',
        action === 'accept' ? 'success' : 'info'
      );
      loadData(true);
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || err?.message || 'Action failed.', 'error');
    } finally {
      setProcessingId(null);
    }
  };

  const handleBreakBond = (bond) => {
    const meta = getRelationMeta(bond.relationType);
    const penalty = Number(bond.breakupPenalty ?? settings?.penalties?.[bond.relationType] ?? 0);
    const penaltyMsg =
      penalty > 0
        ? `Breaking this ${meta.label} bond with ${bond.partner?.name || 'partner'} will deduct a ${penalty.toLocaleString()} Coins penalty from your wallet.\n\nDo you want to proceed?`
        : `Are you sure you want to break this ${meta.label} bond with ${bond.partner?.name || 'partner'}?`;

    Alert.alert(`Break ${meta.label} Bond`, penaltyMsg, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: penalty > 0 ? `Pay ${penalty.toLocaleString()} & Break` : 'Break Bond',
        style: 'destructive',
        onPress: async () => {
          try {
            setProcessingId(bond._id);
            const res = await apiUtil.post('/couple/dissolve', { bondId: bond._id });
            AlertService.show('Bond Dissolved', res?.data?.message || 'Relationship dissolved.', 'info');
            fetchUserProfile?.();
            loadData(true);
          } catch (err) {
            AlertService.show(
              'Insufficient Coins / Failed',
              err?.response?.data?.message || err?.message || 'Could not break relationship.',
              'error'
            );
          } finally {
            setProcessingId(null);
          }
        },
      },
    ]);
  };

  const handlePostWall = async () => {
    if (!wallBond?._id || !wallText.trim() || postingWall) return;
    try {
      setPostingWall(true);
      await apiUtil.post('/couple/wall', { bondId: wallBond._id, text: wallText.trim() });
      setWallText('');
      setWallBond(null);
      AlertService.show('Posted', 'Memory saved on your relationship wall!', 'success');
      loadData(true);
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || 'Failed to post note.', 'error');
    } finally {
      setPostingWall(false);
    }
  };

  const currentMeta = getRelationMeta(activeTab);
  const tabBonds = relationships.filter((r) => (r.relationType || 'cp') === activeTab);
  const maxSlotForTab = Number(settings?.maxSlots?.[activeTab] ?? (activeTab === 'cp' ? 1 : activeTab === 'bestfriend' ? 3 : 5));
  const penaltyForTab = Number(settings?.penalties?.[activeTab] ?? (activeTab === 'cp' ? 50000 : 20000));

  return (
    <View style={styles.root}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0A1A" />

      {/* Top Header */}
      <LinearGradient
        colors={['#1E1038', '#0F172A']}
        style={[styles.header, { paddingTop: Math.max(getAppTopSafeInset(insets.top), 14) + 8 }]}
      >
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.headerBtn}>
          <Icon name="chevron-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>CP &amp; Relationships</Text>
        <TouchableOpacity
          onPress={() => {
            setInviteRelationType(activeTab);
            setInviteVisible(true);
          }}
          style={styles.inviteHeaderBtn}
          disabled={!isCpEnabled}
        >
          <Icon name="person-add" size={16} color="#FFFFFF" />
          <Text style={styles.inviteHeaderText}>Invite</Text>
        </TouchableOpacity>
      </LinearGradient>

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#EC4899" />
        </View>
      ) : !isCpEnabled ? (
        <View style={styles.centerBox}>
          <MaterialCommunityIcons name="eye-off-outline" size={48} color="#64748B" />
          <Text style={styles.disabledTitle}>Relationship Space Hidden</Text>
          <Text style={styles.disabledSub}>
            This feature is currently disabled by the platform administrator.
          </Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 14, paddingBottom: 40 }}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadData(true)} tintColor="#EC4899" />}
        >
          {/* 3 Relation Tabs */}
          <View style={styles.tabsRow}>
            {RELATION_TABS.map((t) => {
              const active = activeTab === t.key;
              const count = relationships.filter((r) => (r.relationType || 'cp') === t.key).length;
              return (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => setActiveTab(t.key)}
                  style={[styles.tabBtn, active && styles.tabBtnActive]}
                >
                  <Text style={[styles.tabText, active && styles.tabTextActive]}>
                    {t.emoji} {t.label} ({count})
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Strict Rule Info Banner */}
          <View style={styles.infoBanner}>
            <Text style={styles.infoBannerTitle}>
              {currentMeta.emoji} {currentMeta.label} Rules • Slots: {tabBonds.length}/{maxSlotForTab}
            </Text>
            <Text style={styles.infoBannerText}>
              • {currentMeta.giftHint} (Normal gifts do not increase {currentMeta.label} level)
            </Text>
            <Text style={styles.infoBannerText}>
              • Breakup Penalty: {penaltyForTab.toLocaleString()} Coins
            </Text>
          </View>

          {/* Pending Incoming Invites */}
          {incomingProposals.length > 0 && (
            <View style={styles.sectionBox}>
              <Text style={styles.sectionTitle}>Incoming Invites ({incomingProposals.length})</Text>
              {incomingProposals.map((p) => {
                const pMeta = getRelationMeta(p.relationType);
                return (
                  <View key={p._id} style={styles.proposalCard}>
                    <Image source={getUserAvatar(p.sender)} style={styles.proposalAvatar} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.proposalName}>
                        {p.sender?.name || 'User'} wants to be your {pMeta.emoji} {pMeta.label}
                      </Text>
                      <Text style={styles.proposalSub} numberOfLines={2}>
                        ID: {p.sender?.userId || '—'} • {p.message}
                      </Text>
                    </View>
                    <View style={{ flexDirection: 'row', gap: 6 }}>
                      <TouchableOpacity
                        onPress={() => handleRespondProposal(p._id, 'accept')}
                        disabled={processingId === p._id}
                        style={styles.acceptBtn}
                      >
                        <Text style={styles.acceptBtnText}>Accept</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        onPress={() => handleRespondProposal(p._id, 'decline')}
                        disabled={processingId === p._id}
                        style={styles.declineBtn}
                      >
                        <Text style={styles.declineBtnText}>No</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })}
            </View>
          )}

          {/* Active Bonds for Current Tab */}
          {tabBonds.length === 0 ? (
            <View style={styles.emptyBox}>
              <Text style={styles.emptyBigEmoji}>{currentMeta.emoji}</Text>
              <Text style={styles.emptyTitle}>No Active {currentMeta.label} Yet</Text>
              <Text style={styles.emptySub}>
                Invite someone by Yaro ID to display your joint {currentMeta.label} badge in voice rooms &amp; profile!
              </Text>
              <TouchableOpacity
                onPress={() => {
                  setInviteRelationType(activeTab);
                  setInviteVisible(true);
                }}
                style={styles.emptyCtaBtn}
              >
                <Text style={styles.emptyCtaText}>+ Invite {currentMeta.label}</Text>
              </TouchableOpacity>
            </View>
          ) : (
            tabBonds.map((bond) => {
              const meta = getRelationMeta(bond.relationType);
              const lvl = Number(bond.cpLevel || 1);
              const score = Number(bond.intimacyScore || 0);
              const nextReq = Math.max(1, Number(bond.nextLevelIntimacy || 5000));
              const pct = Math.min(100, Math.round((score / nextReq) * 100));
              const penalty = Number(bond.breakupPenalty ?? penaltyForTab);

              return (
                <LinearGradient
                  key={bond._id}
                  colors={meta.colors}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.bondCard}
                >
                  {/* Joint Pair Visual */}
                  <View style={styles.pairRow}>
                    <View style={styles.pairUser}>
                      <Image source={getUserAvatar(user)} style={styles.pairAvatar} />
                      <Text style={styles.pairName} numberOfLines={1}>
                        {user?.name || 'You'}
                      </Text>
                    </View>

                    <View style={styles.pairBridge}>
                      <View style={styles.pairLineRow}>
                        <View style={styles.pairLine} />
                        <View style={styles.pairCenterIcon}>
                          <Text style={{ fontSize: 20 }}>{meta.emoji}</Text>
                        </View>
                        <View style={styles.pairLine} />
                      </View>
                      <View style={styles.pairLevelPill}>
                        <Text style={styles.pairLevelText}>
                          {meta.label} • Lv.{lvl}
                        </Text>
                      </View>
                      <Text style={styles.pairDays}>{bond.daysTogether || 1} Days Together</Text>
                    </View>

                    <View style={styles.pairUser}>
                      <Image source={getUserAvatar(bond.partner)} style={styles.pairAvatar} />
                      <Text style={styles.pairName} numberOfLines={1}>
                        {bond.partner?.name || 'Partner'}
                      </Text>
                    </View>
                  </View>

                  {/* EXP Progress Bar */}
                  <View style={styles.expBox}>
                    <View style={styles.expLabelRow}>
                      <Text style={styles.expLabel}>Gift EXP: {score.toLocaleString()}</Text>
                      <Text style={styles.expLabel}>Next Lv.{Math.min(10, lvl + 1)}: {nextReq.toLocaleString()}</Text>
                    </View>
                    <View style={styles.expTrack}>
                      <View style={[styles.expFill, { width: `${pct}%` }]} />
                    </View>
                  </View>

                  {/* Actions */}
                  <View style={styles.bondActionsRow}>
                    <TouchableOpacity
                      onPress={() => setWallBond(bond)}
                      style={styles.wallActionBtn}
                    >
                      <Icon name="chatbox-ellipses-outline" size={14} color="#FFFFFF" />
                      <Text style={styles.wallActionText}>Post Note</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleBreakBond(bond)}
                      disabled={processingId === bond._id}
                      style={styles.breakActionBtn}
                    >
                      <Icon name="heart-dislike-outline" size={14} color="#FECDD3" />
                      <Text style={styles.breakActionText}>
                        Break ({penalty > 0 ? `${penalty.toLocaleString()} Coins` : 'Free'})
                      </Text>
                    </TouchableOpacity>
                  </View>
                </LinearGradient>
              );
            })
          )}

          {/* Outgoing Invites */}
          {outgoingProposals.length > 0 && (
            <View style={[styles.sectionBox, { marginTop: 14 }]}>
              <Text style={styles.sectionTitle}>Sent Pending Invites ({outgoingProposals.length})</Text>
              {outgoingProposals.map((p) => {
                const pMeta = getRelationMeta(p.relationType);
                return (
                  <View key={p._id} style={styles.proposalCard}>
                    <Image source={getUserAvatar(p.receiver)} style={styles.proposalAvatar} />
                    <View style={{ flex: 1, marginLeft: 10 }}>
                      <Text style={styles.proposalName}>
                        {p.receiver?.name || 'User'} • {pMeta.emoji} {pMeta.label}
                      </Text>
                      <Text style={styles.proposalSub}>Waiting for acceptance...</Text>
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </ScrollView>
      )}

      {/* Invite Modal */}
      <Modal visible={inviteVisible} transparent animationType="fade" onRequestClose={() => setInviteVisible(false)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send Relationship Invite</Text>
              <TouchableOpacity onPress={() => setInviteVisible(false)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Choose Relation Type</Text>
            <View style={styles.modalTabsRow}>
              {RELATION_TABS.map((t) => (
                <TouchableOpacity
                  key={t.key}
                  onPress={() => setInviteRelationType(t.key)}
                  style={[styles.modalTabBtn, inviteRelationType === t.key && styles.modalTabBtnActive]}
                >
                  <Text style={[styles.modalTabText, inviteRelationType === t.key && { color: '#FFFFFF' }]}>
                    {t.emoji} {t.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.inputLabel}>Partner Yaro ID</Text>
            <TextInput
              value={partnerNumericId}
              onChangeText={setPartnerNumericId}
              placeholder="Enter numeric Yaro ID..."
              placeholderTextColor="#64748B"
              keyboardType="numeric"
              style={styles.input}
            />

            <Text style={styles.inputLabel}>Message (Optional)</Text>
            <TextInput
              value={inviteMessage}
              onChangeText={setInviteMessage}
              placeholder={`Will you be my ${RELATION_META[inviteRelationType]?.label || 'CP'}?`}
              placeholderTextColor="#64748B"
              style={styles.input}
            />

            <TouchableOpacity
              onPress={handleSendInvite}
              disabled={sendingInvite}
              style={styles.submitBtn}
            >
              {sendingInvite ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.submitBtnText}>
                  Send Invite ({(inviteRelationType === 'cp' ? 100000 : inviteRelationType === 'bestfriend' ? 75000 : 50000).toLocaleString()} Coins)
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Post Wall Note Modal */}
      <Modal visible={Boolean(wallBond)} transparent animationType="fade" onRequestClose={() => setWallBond(null)}>
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Post Memory Note</Text>
              <TouchableOpacity onPress={() => setWallBond(null)}>
                <Icon name="close" size={22} color="#94A3B8" />
              </TouchableOpacity>
            </View>
            <TextInput
              value={wallText}
              onChangeText={setWallText}
              placeholder="Write a message for your bond wall..."
              placeholderTextColor="#64748B"
              multiline
              style={[styles.input, { height: 84, textAlignVertical: 'top' }]}
            />
            <TouchableOpacity onPress={handlePostWall} disabled={postingWall} style={styles.submitBtn}>
              <Text style={styles.submitBtnText}>{postingWall ? 'Posting...' : 'Post Note'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0B0A1A' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 14,
  },
  headerBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  inviteHeaderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#EC4899',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 16,
  },
  inviteHeaderText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  centerBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 },
  disabledTitle: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', marginTop: 12 },
  disabledSub: { color: '#94A3B8', fontSize: 13, textAlign: 'center', marginTop: 6 },
  tabsRow: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  tabBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: '#16152B',
    borderWidth: 1,
    borderColor: '#262442',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#EC4899', borderColor: '#F472B6' },
  tabText: { color: '#94A3B8', fontSize: 11.5, fontWeight: '800' },
  tabTextActive: { color: '#FFFFFF' },
  infoBanner: {
    backgroundColor: '#16152B',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: 'rgba(236, 72, 153, 0.25)',
    marginBottom: 14,
  },
  infoBannerTitle: { color: '#F9A8D4', fontSize: 12.5, fontWeight: '800', marginBottom: 4 },
  infoBannerText: { color: '#CBD5E1', fontSize: 11.5, lineHeight: 17 },
  sectionBox: { marginBottom: 14 },
  sectionTitle: { color: '#E2E8F0', fontSize: 13, fontWeight: '800', marginBottom: 8 },
  proposalCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#16152B',
    borderRadius: 14,
    padding: 10,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#262442',
  },
  proposalAvatar: { width: 42, height: 42, borderRadius: 21 },
  proposalName: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  proposalSub: { color: '#94A3B8', fontSize: 11, marginTop: 2 },
  acceptBtn: { backgroundColor: '#10B981', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  acceptBtnText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  declineBtn: { backgroundColor: '#334155', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10 },
  declineBtnText: { color: '#CBD5E1', fontSize: 11, fontWeight: '700' },
  emptyBox: {
    alignItems: 'center',
    backgroundColor: '#16152B',
    borderRadius: 20,
    padding: 26,
    borderWidth: 1,
    borderColor: '#262442',
  },
  emptyBigEmoji: { fontSize: 42, marginBottom: 8 },
  emptyTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  emptySub: { color: '#94A3B8', fontSize: 12.5, textAlign: 'center', marginTop: 6, lineHeight: 18 },
  emptyCtaBtn: {
    marginTop: 16,
    backgroundColor: '#EC4899',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 20,
  },
  emptyCtaText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  bondCard: { borderRadius: 20, padding: 16, marginBottom: 14 },
  pairRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pairUser: { width: 76, alignItems: 'center' },
  pairAvatar: { width: 56, height: 56, borderRadius: 28, borderWidth: 2.5, borderColor: '#FFFFFF' },
  pairName: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginTop: 5, textAlign: 'center' },
  pairBridge: { flex: 1, alignItems: 'center', paddingHorizontal: 6 },
  pairLineRow: { flexDirection: 'row', alignItems: 'center', width: '100%' },
  pairLine: { flex: 1, height: 2.5, backgroundColor: 'rgba(255,255,255,0.6)', borderRadius: 2 },
  pairCenterIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
  },
  pairLevelPill: {
    marginTop: 6,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 12,
  },
  pairLevelText: { color: '#FEF08A', fontSize: 11, fontWeight: '900' },
  pairDays: { color: 'rgba(255,255,255,0.9)', fontSize: 10.5, fontWeight: '700', marginTop: 3 },
  expBox: { marginTop: 14 },
  expLabelRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 5 },
  expLabel: { color: 'rgba(255,255,255,0.92)', fontSize: 11, fontWeight: '700' },
  expTrack: { height: 7, borderRadius: 4, backgroundColor: 'rgba(15, 23, 42, 0.35)', overflow: 'hidden' },
  expFill: { height: '100%', borderRadius: 4, backgroundColor: '#FDE047' },
  bondActionsRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  wallActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingVertical: 9,
    borderRadius: 12,
  },
  wallActionText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  breakActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(254, 205, 211, 0.4)',
  },
  breakActionText: { color: '#FECDD3', fontSize: 11.5, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#16152B',
    borderRadius: 22,
    padding: 18,
    borderWidth: 1,
    borderColor: '#2E2C52',
  },
  modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  modalTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  inputLabel: { color: '#CBD5E1', fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 6 },
  modalTabsRow: { flexDirection: 'row', gap: 6, marginBottom: 8 },
  modalTabBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  modalTabBtnActive: { backgroundColor: '#EC4899', borderColor: '#F472B6' },
  modalTabText: { color: '#94A3B8', fontSize: 11, fontWeight: '800' },
  input: {
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: '#FFFFFF',
    fontSize: 13,
    marginBottom: 8,
  },
  submitBtn: {
    marginTop: 8,
    backgroundColor: '#EC4899',
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
