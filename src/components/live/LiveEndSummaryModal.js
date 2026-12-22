import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  Image,
  StyleSheet,
  StatusBar,
  ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar } from '../../utils/avatarUtil';

export default function LiveEndSummaryModal({
  visible,
  onReturnHome,
  host,
  durationText = '00:00:00',
  income = 0,
  viewerCount = 0,
  newFans = 0,
  commentCount = 0,
  gifterCount = 0,
  onOpenWallet,
  onOpenMoreData,
  onOpenFeedback,
}) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent={false}
      onRequestClose={onReturnHome}
    >
      <LinearGradient
        colors={['#250930', '#161124', '#082729', '#053533']}
        locations={[0, 0.35, 0.72, 1]}
        style={[styles.container, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 16 }]}
      >
        <StatusBar barStyle="light-content" backgroundColor="#250930" />

        {/* Top-Left Close X */}
        <View style={styles.topRow}>
          <TouchableOpacity
            onPress={onReturnHome}
            activeOpacity={0.75}
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            accessibilityLabel="Return to homepage"
            style={styles.closeBtn}
          >
            <Icon name="close" size={26} color="#E2E8F0" />
          </TouchableOpacity>
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* Overlapping Host Avatar + Summary Card */}
          <View style={styles.profileCardWrap}>
            <View style={styles.avatarRing}>
              <Image source={getUserAvatar(host)} style={styles.avatar} />
            </View>

            <View style={styles.profileCard}>
              <Text style={styles.hostName} numberOfLines={1}>
                {host?.name || 'YARO Host'}
              </Text>
              <Text style={styles.hostBio} numberOfLines={1}>
                {host?.bio || 'I forgot to introduce myself'}
              </Text>

              <View style={styles.topStatsRow}>
                <View style={styles.topStatItem}>
                  <View style={styles.statIconCircle}>
                    <MaterialCommunityIcons name="diamond-stone" size={20} color="#E2E8F0" />
                  </View>
                  <View>
                    <Text style={styles.topStatLabel}>Diamonds</Text>
                    <Text style={styles.topStatValue}>
                      {Number(income || 0).toLocaleString()}
                    </Text>
                  </View>
                </View>

                <View style={styles.topStatItem}>
                  <View style={styles.statIconCircle}>
                    <Icon name="people" size={20} color="#E2E8F0" />
                  </View>
                  <View>
                    <Text style={styles.topStatLabel}>Viewers</Text>
                    <Text style={styles.topStatValue}>
                      {Number(viewerCount || 0).toLocaleString()}
                    </Text>
                  </View>
                </View>
              </View>
            </View>
          </View>

          {/* Broadcast Data Section */}
          <Text style={styles.sectionTitle}>Broadcast data</Text>
          <View style={styles.dataCard}>
            <View style={styles.dataRow}>
              <View style={styles.dataCell}>
                <Text style={styles.dataLabel}>Live Time</Text>
                <Text style={styles.dataValue}>{durationText}</Text>
              </View>
              <View style={styles.dataCell}>
                <Text style={styles.dataLabel}>New fans</Text>
                <Text style={styles.dataValue}>{Number(newFans || 0)}</Text>
              </View>
            </View>

            <View style={[styles.dataRow, { marginTop: 22 }]}>
              <View style={styles.dataCell}>
                <Text style={styles.dataLabel}>Comment</Text>
                <Text style={styles.dataValue}>{Number(commentCount || 0)}</Text>
              </View>
              <View style={styles.dataCell}>
                <Text style={styles.dataLabel}>Gifters</Text>
                <Text style={styles.dataValue}>{Number(gifterCount || 0)}</Text>
              </View>
            </View>
          </View>

          {/* Action Rows: My Wallet / More data / Question feedback */}
          <View style={styles.linksList}>
            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onOpenWallet || onReturnHome}
              style={styles.linkRow}
            >
              <Text style={styles.linkText}>My Wallet</Text>
              <Icon name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onOpenMoreData || onReturnHome}
              style={styles.linkRow}
            >
              <Text style={styles.linkText}>More data</Text>
              <Icon name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.75}
              onPress={onOpenFeedback || onReturnHome}
              style={styles.linkRow}
            >
              <Text style={styles.linkText}>Question feedback</Text>
              <Icon name="chevron-forward" size={18} color="#94A3B8" />
            </TouchableOpacity>
          </View>
        </ScrollView>
      </LinearGradient>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  closeBtn: {
    padding: 4,
  },
  scrollContent: {
    paddingBottom: 24,
  },
  profileCardWrap: {
    marginTop: 12,
    alignItems: 'center',
  },
  avatarRing: {
    width: 78,
    height: 78,
    borderRadius: 39,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    backgroundColor: '#1E1B4B',
    zIndex: 5,
    marginBottom: -39,
  },
  avatar: {
    width: '100%',
    height: '100%',
  },
  profileCard: {
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 16,
    paddingTop: 50,
    paddingBottom: 22,
    paddingHorizontal: 20,
    alignItems: 'center',
  },
  hostName: {
    fontSize: 20,
    fontWeight: '800',
    color: '#F43F7A',
    marginBottom: 6,
  },
  hostBio: {
    fontSize: 13,
    color: '#CBD5E1',
    marginBottom: 22,
  },
  topStatsRow: {
    flexDirection: 'row',
    width: '100%',
    justifyContent: 'space-around',
  },
  topStatItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    justifyContent: 'center',
  },
  statIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  topStatLabel: {
    fontSize: 12,
    color: '#94A3B8',
    marginBottom: 2,
  },
  topStatValue: {
    fontSize: 22,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  sectionTitle: {
    color: '#F8FAFC',
    fontSize: 19,
    fontWeight: '600',
    marginTop: 26,
    marginBottom: 14,
  },
  dataCard: {
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 16,
    paddingVertical: 20,
    paddingHorizontal: 18,
  },
  dataRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dataCell: {
    flex: 1,
  },
  dataLabel: {
    color: '#94A3B8',
    fontSize: 12,
    marginBottom: 6,
  },
  dataValue: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '700',
  },
  linksList: {
    marginTop: 18,
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 15,
    paddingHorizontal: 2,
  },
  linkText: {
    color: '#F1F5F9',
    fontSize: 15,
    fontWeight: '500',
  },
});
