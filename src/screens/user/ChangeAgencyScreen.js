import React, { useState } from 'react';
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
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { resolveMediaUrl } from '../../utils/assetUrl';

export default function ChangeAgencyScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);

  const agency = route.params?.agency || {};
  const [newAgencyId, setNewAgencyId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const displayAgencyId = String(agency.ownerUserId || agency.code || '—');

  const handleCopyId = () => {
    if (!displayAgencyId || displayAgencyId === '—') return;
    Clipboard.setString(displayAgencyId);
    AlertService.show('Copied', `Agency ID (${displayAgencyId}) copied!`, 'success');
  };

  const handleOpenChat = () => {
    if (agency.ownerObjectId) {
      navigation.navigate('Chat', {
        otherUser: {
          _id: agency.ownerObjectId,
          userId: agency.ownerUserId,
          name: agency.name || agency.ownerName || 'Agency',
          image: agency.logo,
        },
      });
    } else {
      AlertService.show('Agency Chat', `Agency: ${agency.name || 'My Agency'} (ID: ${displayAgencyId})`, 'info');
    }
  };

  const handleApplyChange = async () => {
    const trimmed = newAgencyId.trim();
    if (!trimmed) {
      AlertService.show('Required', "Please enter the New Agency's User ID.", 'warning');
      return;
    }
    try {
      setSubmitting(true);
      const res = await apiUtil.post(
        '/agency/change-request',
        { newAgencyUserId: trimmed },
        { suppressGlobalError: true }
      );
      if (res?.data?.success) {
        AlertService.show(
          'Application Submitted',
          res.data.message || 'Change agency request sent! Auto-approved in 3 days if not reviewed.',
          'success'
        );
        setNewAgencyId('');
        navigation.goBack();
      } else {
        AlertService.show('Notice', res?.data?.message || 'Unable to submit change request.', 'warning');
      }
    } catch (err) {
      AlertService.show(
        'Cannot Apply',
        err?.response?.data?.message || 'Could not submit change agency request.',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.root}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar translucent backgroundColor="transparent" barStyle="dark-content" />

      {/* Header */}
      <View style={[styles.header, { paddingTop: topSafeInset + 8 }]}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
        >
          <Icon name="chevron-back" size={26} color="#111827" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Change Agency</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 24 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/* My Agency Card */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>My Agency</Text>
          <View style={styles.cardDivider} />
          <View style={styles.agencyRow}>
            <Image
              source={{
                uri:
                  resolveMediaUrl(agency.logo) ||
                  'https://api.yaroapp.in/uploads/avatars/female_default.webp',
              }}
              style={styles.agencyAvatar}
            />
            <View style={{ flex: 1 }}>
              <View style={styles.agencyNameRow}>
                <Text style={styles.agencyName} numberOfLines={1}>
                  {agency.name || 'My Agency'}
                </Text>
                <View style={styles.agencyPill}>
                  <MaterialCommunityIcons name="shield-account" size={12} color="#FFFFFF" />
                  <Text style={styles.agencyPillText}>Agency</Text>
                </View>
              </View>
              <TouchableOpacity style={styles.idRow} activeOpacity={0.7} onPress={handleCopyId}>
                <Text style={styles.idText}>ID: {displayAgencyId}</Text>
                <MaterialCommunityIcons name="content-copy" size={14} color="#9CA3AF" style={{ marginLeft: 5 }} />
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.chatBtn} activeOpacity={0.8} onPress={handleOpenChat}>
              <Icon name="chatbubble-ellipses" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>

        {/* New Agency Input Card */}
        <View style={styles.card}>
          <Text style={styles.inputLabel}>User ID (New Agency)</Text>
          <TextInput
            style={styles.input}
            placeholder="Please Enter"
            placeholderTextColor="#B0B7C3"
            value={newAgencyId}
            onChangeText={setNewAgencyId}
            autoCapitalize="none"
            autoCorrect={false}
          />
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.applyBtn, submitting && { opacity: 0.7 }]}
            onPress={handleApplyChange}
            disabled={submitting}
          >
            {submitting ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Text style={styles.applyBtnText}>Apply to change agency</Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Reminder Card */}
        <View style={styles.card}>
          <Text style={styles.reminderTitle}>Reminder</Text>
          <View style={styles.bulletRow}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              You can only apply to change agency once every 30 days, whether approved or rejected.
            </Text>
          </View>
          <View style={[styles.bulletRow, { marginTop: 10 }]}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              If the agency has not reviewed the application within 3 days, it will be automatically approved.
            </Text>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#F4F6F8',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 12,
    backgroundColor: '#FFFFFF',
  },
  backBtn: {
    width: 38,
    height: 38,
    justifyContent: 'center',
    alignItems: 'flex-start',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  headerSpacer: {
    width: 38,
  },
  scrollContent: {
    padding: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
  },
  cardDivider: {
    height: 1,
    backgroundColor: '#F3F4F6',
    marginBottom: 14,
  },
  agencyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  agencyAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F1F5F9',
  },
  agencyNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  agencyName: {
    fontSize: 16,
    fontWeight: '800',
    color: '#111827',
    flexShrink: 1,
  },
  agencyPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#2563EB',
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  agencyPillText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  idRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  idText: {
    fontSize: 13.5,
    color: '#6B7280',
    fontWeight: '500',
  },
  chatBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#0EA5E9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inputLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 12,
  },
  input: {
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    height: 48,
    paddingHorizontal: 14,
    fontSize: 15,
    color: '#111827',
    marginBottom: 14,
  },
  applyBtn: {
    backgroundColor: '#00C844',
    height: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  reminderTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    color: '#374151',
    marginBottom: 10,
  },
  bulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  bulletDot: {
    fontSize: 16,
    lineHeight: 20,
    color: '#374151',
    fontWeight: '700',
  },
  bulletText: {
    flex: 1,
    fontSize: 13.5,
    lineHeight: 20,
    color: '#4B5563',
  },
});
