import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  StatusBar,
  Image,
  Clipboard,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { resolveMediaUrl } from '../../utils/assetUrl';

const yaroAppIcon = require('../../assets/app_icon.png');

export default function BecomeAgencyScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 24);

  const agency = route.params?.agency || null;
  const displayAgencyId = String(agency?.ownerUserId || agency?.code || '—');

  const handleCopyId = () => {
    if (!displayAgencyId || displayAgencyId === '—') return;
    Clipboard.setString(displayAgencyId);
    AlertService.show('Copied', `Agency ID (${displayAgencyId}) copied!`, 'success');
  };

  const handleOpenChat = () => {
    if (agency?.ownerObjectId) {
      navigation.navigate('Chat', {
        otherUser: {
          _id: agency.ownerObjectId,
          userId: agency.ownerUserId,
          name: agency.name || agency.ownerName || 'Agency',
          image: agency.logo,
        },
      });
    } else {
      AlertService.show('Agency Chat', `Agency: ${agency?.name || 'My Agency'}`, 'info');
    }
  };

  const openPolicyRules = (initialTab = 'invite') => {
    navigation.navigate('AgencyPolicyRules', { initialTab });
  };

  return (
    <View style={styles.root}>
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
        <Text style={styles.headerTitle}>Become Agency</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 92 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Blue Yaro Agency Policy Banner (Screenshot 4 -> opens Screenshot 5/6/7 Rules) */}
        <TouchableOpacity activeOpacity={0.9} onPress={() => openPolicyRules('invite')}>
          <LinearGradient
            colors={['#0EA5E9', '#2563EB', '#1D4ED8']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.policyBanner}
          >
            {/* Book Icon on Left */}
            <View style={styles.bookBadge}>
              <Image source={yaroAppIcon} style={styles.bookLogo} resizeMode="cover" />
              <Text style={styles.bookLabel}>Yaro</Text>
            </View>

            {/* Right Text & Pills */}
            <View style={{ flex: 1 }}>
              <Text style={styles.policyTitle}>Yaro Agency Policy</Text>
              <View style={styles.policyPillsRow}>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.policyPill}
                  onPress={() => openPolicyRules('invite')}
                >
                  <Text style={styles.policyPillText}>High share ratio</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  activeOpacity={0.85}
                  style={styles.policyPill}
                  onPress={() => openPolicyRules('gift')}
                >
                  <Text style={styles.policyPillText}>Huge bonus</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.viewDetailsRow}>
                <Text style={styles.viewDetailsText}>View details</Text>
                <Icon name="chevron-forward" size={14} color="#FFFFFF" />
              </View>
            </View>
          </LinearGradient>
        </TouchableOpacity>

        {/* My Agency Card (when user is currently under an agency) */}
        {agency ? (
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
        ) : null}

        {/* Reminder Card */}
        <View style={styles.card}>
          <Text style={styles.reminderTitle}>Reminder</Text>

          <View style={styles.bulletRow}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              You are welcomed to become the agency if you have host resources, please check the above policy for more details.
            </Text>
          </View>

          <View style={[styles.bulletRow, { marginTop: 10 }]}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              After the agency approves your application, you will become an agency.
            </Text>
          </View>

          <View style={[styles.bulletRow, { marginTop: 10 }]}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              Your Daily Active Bonus will be removed once you become an agency, but you will earn 5–15% extra commission on gifts.
            </Text>
          </View>

          {/* Visual Side-by-Side Comparison Graphic */}
          <View style={styles.compareRow}>
            <View style={styles.compareLeftBox}>
              <Text style={styles.compareSmallTitle}>Live &amp; Voice Duration</Text>
              <Text style={styles.compareSmallSub}>140/180 min</Text>
              <View style={styles.compareBarTrack}>
                <View style={styles.compareBarFill} />
              </View>
              <View style={styles.removedBadge}>
                <Icon name="close-circle" size={14} color="#FFFFFF" />
                <Text style={styles.badgeTextWhite}>Removed</Text>
              </View>
            </View>

            <LinearGradient
              colors={['#DCFCE7', '#BBF7D0']}
              style={styles.compareRightBox}
            >
              <View style={styles.percentRow}>
                <Text style={styles.percentText}>15%</Text>
                <MaterialCommunityIcons name="gift" size={30} color="#059669" />
              </View>
              <View style={styles.youWillGetBadge}>
                <Icon name="checkmark-circle" size={14} color="#FFFFFF" />
                <Text style={styles.badgeTextWhite}>You Will Get</Text>
              </View>
            </LinearGradient>
          </View>

          <View style={[styles.bulletRow, { marginTop: 12 }]}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              If the agency rejects your application, you will not be able to apply again within 14 days.
            </Text>
          </View>

          <View style={[styles.bulletRow, { marginTop: 10 }]}>
            <Text style={styles.bulletDot}>•</Text>
            <Text style={styles.bulletText}>
              If the agency does not review within 3 days, your application will be automatically approved.
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Fixed Bottom Green CTA Button */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(bottomPadding, 16) }]}>
        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.applyBtn}
          onPress={() => navigation.navigate('ApplyAgencyForm', { currentAgency: agency })}
        >
          <Text style={styles.applyBtnText}>Apply for agency</Text>
        </TouchableOpacity>
      </View>
    </View>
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
  policyBanner: {
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 14,
    elevation: 4,
    shadowColor: '#1D4ED8',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
  },
  bookBadge: {
    width: 68,
    height: 78,
    borderRadius: 12,
    backgroundColor: '#38BDF8',
    borderWidth: 2,
    borderColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 6,
  },
  bookLogo: {
    width: 38,
    height: 38,
    borderRadius: 10,
  },
  bookLabel: {
    marginTop: 4,
    fontSize: 11,
    fontWeight: '800',
    color: '#0C4A6E',
  },
  policyTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    marginBottom: 8,
  },
  policyPillsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  policyPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  policyPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#2563EB',
  },
  viewDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewDetailsText: {
    color: '#E0F2FE',
    fontSize: 12.5,
    fontWeight: '600',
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
  reminderTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#111827',
    marginBottom: 12,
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
    color: '#374151',
  },
  compareRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 14,
  },
  compareLeftBox: {
    flex: 1,
    backgroundColor: '#F3F4F6',
    borderRadius: 12,
    padding: 12,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  compareSmallTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#6B7280',
  },
  compareSmallSub: {
    fontSize: 10.5,
    color: '#9CA3AF',
    marginTop: 2,
  },
  compareBarTrack: {
    width: '100%',
    height: 6,
    borderRadius: 3,
    backgroundColor: '#E5E7EB',
    marginVertical: 8,
    overflow: 'hidden',
  },
  compareBarFill: {
    width: '72%',
    height: '100%',
    backgroundColor: '#9CA3AF',
  },
  removedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#9CA3AF',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  compareRightBox: {
    flex: 1,
    borderRadius: 12,
    padding: 12,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  percentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginVertical: 6,
  },
  percentText: {
    fontSize: 26,
    fontWeight: '900',
    color: '#065F46',
  },
  youWillGetBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#00C844',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeTextWhite: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  applyBtn: {
    backgroundColor: '#00C844',
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  applyBtnText: {
    color: '#FFFFFF',
    fontSize: 16.5,
    fontWeight: '700',
  },
});
