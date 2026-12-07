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
  Alert,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { AuthContext } from '../../context/AuthProvider';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';

export default function BDCenterScreen() {
  const navigation = useNavigation();
  const { user } = useContext(AuthContext);
  const roleNormalized = String(user?.appRole || user?.role || '').toLowerCase();
  const isBdLeader = roleNormalized === 'bdleader' || roleNormalized === 'bd_leader';
  const bdInviteRoles = isBdLeader ? ['bd', 'agency', 'host'] : ['agency', 'host'];
  const [inviteUserId, setInviteUserId] = useState('');
  const [inviteRole, setInviteRole] = useState('agency');
  const [sendingInvite, setSendingInvite] = useState(false);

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
        AlertService.showSuccess('Invitation Sent', `${inviteRole.toUpperCase()} invitation sent to User ID ${inviteUserId.trim()}.`);
        setInviteUserId('');
      } else {
        AlertService.showError('Failed', res.data?.message || 'Could not send invitation');
      }
    } catch (err) {
      AlertService.showError('Error', err?.response?.data?.message || err?.message || 'Invitation failed');
    } finally {
      setSendingInvite(false);
    }
  };
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomSafePadding = getStackScreenBottomPadding(insets.bottom);

  const [agencyName, setAgencyName] = useState('');
  const [agencyCode, setAgencyCode] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [idProofDoc, setIdProofDoc] = useState('');
  const [regProofDoc, setRegProofDoc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleRegisterAgency = async () => {
    if (!agencyName.trim() || !whatsapp.trim()) {
      AlertService.showError("Required", "Please provide Agency Name and WhatsApp contact.");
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
        bdId: user?._id
      });

      if (res.data?.success) {
        Alert.alert(
          "Agency Registered Successfully! 🎉",
          "Your agency has been created and Agency Center is now unlocked on your profile. You can start inviting hosts immediately.",
          [
            {
              text: "Go to Agency Center",
              onPress: () => navigation.replace('AgencyCenter')
            }
          ]
        );
      } else {
        AlertService.showError("Registration Failed", res.data?.message || "Failed to submit agency application.");
      }
    } catch (err) {
      AlertService.showError("Error", err?.response?.data?.message || err?.message || "Submission error.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0F19" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Icon name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>BD & Agency Portal</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollArea, { paddingBottom: bottomSafePadding + 30 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Banner */}
        <LinearGradient
          colors={['#1E3A8A', '#1D4ED8', '#2563EB']}
          style={styles.bannerCard}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        >
          <MaterialCommunityIcons name="briefcase-check" size={32} color="#93C5FD" style={{ marginBottom: 8 }} />
          <Text style={styles.bannerTitle}>Business Development & Agency Center</Text>
          <Text style={styles.bannerSub}>
            Register a verified talent agency with official documentation to manage hosts, earn target-based commissions, and access the Agency Center.
          </Text>
        </LinearGradient>

        {/* Agency Registration Form */}
        <View style={styles.card}>
          <View style={styles.inviteSectionCard}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <Text style={styles.cardHeaderTitle}>{isBdLeader ? 'BD Leader Invite' : 'BD Center Invite'}</Text>
              <TouchableOpacity onPress={() => navigation.navigate('TeamDashboard')} style={styles.teamDashPill}>
                <Text style={styles.teamDashPillText}>Team Dashboard →</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.cardSubtitle}>
              {isBdLeader ? 'Invite BD, Agency, or Host directly by User ID' : 'Invite Agency or Host directly by User ID'}
            </Text>
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
              {bdInviteRoles.map((r) => (
                <TouchableOpacity
                  key={r}
                  onPress={() => setInviteRole(r)}
                  style={[styles.roleChipBtn, inviteRole === r && styles.roleChipBtnActive]}
                >
                  <Text style={[styles.roleChipText, inviteRole === r && styles.roleChipTextActive]}>
                    {r === 'bd' ? 'Invite BD' : r === 'agency' ? 'Invite Agency' : 'Invite Host'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput
                style={[styles.formInput, { flex: 1 }]}
                placeholder="Enter User ID"
                placeholderTextColor="#64748B"
                keyboardType="number-pad"
                value={inviteUserId}
                onChangeText={setInviteUserId}
              />
              <TouchableOpacity
                style={[styles.submitBtn, { marginTop: 0, paddingHorizontal: 18 }, sendingInvite && { opacity: 0.6 }]}
                onPress={handleSendBdInvite}
                disabled={sendingInvite}
              >
                <Text style={styles.submitBtnText}>{sendingInvite ? '...' : 'Invite'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          <Text style={styles.cardHeaderTitle}>Agency Registration Form</Text>
          <Text style={styles.cardSubtitle}>Fill required agency and document details for verification</Text>

          <View style={styles.formGroup}>
            <Text style={styles.formLabel}>Agency Name *</Text>
            <TextInput
              style={styles.formInput}
              placeholder="e.g. Royal Stars Talent Agency"
              placeholderTextColor="#94A3B8"
              value={agencyName}
              onChangeText={setAgencyName}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.formLabel}>Desired Agency Code (Optional)</Text>
            <TextInput
              style={styles.formInput}
              placeholder="e.g. AGY-ROYAL (Leave empty to auto-generate)"
              placeholderTextColor="#94A3B8"
              value={agencyCode}
              onChangeText={setAgencyCode}
              autoCapitalize="characters"
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.formLabel}>WhatsApp Contact Number *</Text>
            <TextInput
              style={styles.formInput}
              placeholder="+91 98765 43210"
              placeholderTextColor="#94A3B8"
              value={whatsapp}
              onChangeText={setWhatsapp}
              keyboardType="phone-pad"
            />
          </View>

          {/* Document Uploads */}
          <View style={styles.formGroup}>
            <Text style={styles.formLabel}>Government ID Proof (Aadhaar/PAN/Passport URL or ID)</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Enter ID document reference / link"
              placeholderTextColor="#94A3B8"
              value={idProofDoc}
              onChangeText={setIdProofDoc}
            />
          </View>

          <View style={styles.formGroup}>
            <Text style={styles.formLabel}>Address Proof / Registration Certificate Document</Text>
            <TextInput
              style={styles.formInput}
              placeholder="Enter registration certificate / address proof link"
              placeholderTextColor="#94A3B8"
              value={regProofDoc}
              onChangeText={setRegProofDoc}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, (!agencyName.trim() || !whatsapp.trim() || submitting) && { opacity: 0.6 }]}
            onPress={handleRegisterAgency}
            disabled={!agencyName.trim() || !whatsapp.trim() || submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Text style={styles.submitBtnText}>Submit & Unlock Agency Center</Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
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
  bannerCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 20,
    elevation: 8,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 6,
  },
  bannerSub: {
    fontSize: 13,
    color: '#DBEAFE',
    lineHeight: 19,
  },
  card: {
    backgroundColor: '#131B2E',
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    borderColor: '#1E293B',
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
  submitBtn: {
    height: 50,
    backgroundColor: '#F59E0B',
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  submitBtnText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#000',
  },
  inviteSectionCard: {
    backgroundColor: '#111827',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#1E293B',
    padding: 14,
    marginBottom: 16,
  },
  teamDashPill: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.4)',
  },
  teamDashPillText: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '700',
  },
  roleChipBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  roleChipBtnActive: {
    backgroundColor: 'rgba(245, 158, 11, 0.18)',
    borderColor: '#F59E0B',
  },
  roleChipText: {
    color: '#94A3B8',
    fontSize: 12,
    fontWeight: '700',
  },
  roleChipTextActive: {
    color: '#FBBF24',
  },
});
