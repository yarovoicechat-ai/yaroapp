import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Image,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import LinearGradient from 'react-native-linear-gradient';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { apiUtil } from '../../utils/apiUtil';

dayjs.extend(relativeTime);

const OFFICIAL_ANNOUNCEMENTS = [
  {
    id: '1',
    title: 'Follow US and Win Big 🎁',
    subtitle: 'The key to Follow - awesome rewards are floating your way! Follow our official team handles and host parties to unlock daily rewards.',
    gradient: ['#EC4899', '#F43F5E'],
    date: 'Today 10:00 AM',
    actionText: 'Check details >',
  },
  {
    id: '2',
    title: 'Aap sabhi yaaron ko Mera dhanyavad ❤️',
    subtitle: 'Har weekend hum lekar aate hain naye exciting gifts aur coin rebate events! Stay tuned and keep spreading love in voice rooms.',
    gradient: ['#F59E0B', '#D97706'],
    date: 'Yesterday 8:00 PM',
    actionText: 'Check details >',
  },
  {
    id: '3',
    title: 'Yaro Official Community Announcement 📢',
    subtitle: 'Strict policy update: All edited/fake images and unverified sellers will face instant ban. Please report any suspicious activity to official support.',
    gradient: ['#6366F1', '#4F46E5'],
    date: 'Yesterday 3:00 AM',
    actionText: 'Check details >',
  },
];

export default function YaroOfficialScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 16);

  const [officialNotices, setOfficialNotices] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchOfficialNotices = useCallback(async () => {
    try {
      setLoading(true);
      const response = await apiUtil.get('/notifications', {
        params: { limit: 50, type: 'official' },
        suppressGlobalError: true,
      });
      const payload = response.data?.data || {};
      const list = Array.isArray(payload.notifications) ? payload.notifications : [];

      const mapped = list.map((n) => {
        const isRejected = String(n.data?.eventStatus || n.title || '').toLowerCase().includes('reject');
        const isApproved = String(n.data?.eventStatus || n.title || '').toLowerCase().includes('approv') ||
          String(n.data?.eventStatus || '').toLowerCase() === 'live';

        return {
          id: String(n._id || n.id),
          title: n.title || 'Yaro Official Notice',
          subtitle: n.message || n.content || '',
          imageUrl: n.data?.imageUrl || '',
          gradient: isRejected
            ? ['#EF4444', '#DC2626']
            : isApproved
              ? ['#10B981', '#059669']
              : ['#7C3AED', '#4F46E5'],
          date: n.createdAt ? dayjs(n.createdAt).fromNow() : 'Just now',
          actionText: n.data?.roomId ? 'Open Room >' : 'Check details >',
          data: n.data || {},
          isRead: Boolean(n.isRead),
        };
      });
      setOfficialNotices(mapped);

      // Mark unread official messages as read
      list
        .filter((n) => !n.isRead && (n._id || n.id))
        .slice(0, 20)
        .forEach((n) => {
          apiUtil.patch(`/notifications/${n._id || n.id}/read`, {}, { suppressGlobalError: true }).catch(() => {});
        });
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchOfficialNotices();
    }, [fetchOfficialNotices])
  );

  useEffect(() => {
    fetchOfficialNotices();
  }, [fetchOfficialNotices]);

  const handleCardPress = (item) => {
    if (item.data?.roomId && item.data?.action === 'open_room') {
      navigation.navigate('VoiceRoom', {
        roomId: item.data.roomId,
      });
      return;
    }
    Alert.alert(item.title, item.subtitle);
  };

  const handleViewGuide = () => {
    Alert.alert(
      'Yaro Official Guide',
      'This channel delivers verified platform updates, room event accept/reject results, community guidelines, security notices, and official platform events.'
    );
  };

  const displayItems = [...officialNotices, ...OFFICIAL_ANNOUNCEMENTS];

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <Icon name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Yaro Official</Text>
        <View style={styles.headerRightSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 80 }]}
        showsVerticalScrollIndicator={false}
      >
        {loading && officialNotices.length === 0 ? (
          <ActivityIndicator size="small" color="#7C3AED" style={{ marginVertical: 14 }} />
        ) : null}

        {displayItems.map((item) => (
          <TouchableOpacity
            key={item.id}
            style={styles.card}
            activeOpacity={0.9}
            onPress={() => handleCardPress(item)}
          >
            {item.imageUrl ? (
              <Image source={{ uri: item.imageUrl }} style={styles.cardCoverImage} resizeMode="cover" />
            ) : (
              <LinearGradient
                colors={item.gradient}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.cardBanner}
              >
                <Text style={styles.bannerEmoji}>📢</Text>
                <Text style={styles.bannerTitle} numberOfLines={1}>
                  {item.title}
                </Text>
              </LinearGradient>
            )}

            <View style={styles.cardBody}>
              <Text style={styles.itemTitle}>{item.title}</Text>
              <Text style={styles.itemSubtitle}>{item.subtitle}</Text>
              <View style={styles.cardFooter}>
                <Text style={styles.dateText}>{item.date}</Text>
                <Text style={styles.actionLink}>{item.actionText}</Text>
              </View>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Sticky Bottom View guide Button */}
      <View style={[styles.bottomBar, { paddingBottom: bottomPadding }]}>
        <TouchableOpacity
          style={styles.guideBtn}
          onPress={handleViewGuide}
          activeOpacity={0.85}
        >
          <Text style={styles.guideBtnText}>View guide</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  headerRightSpacer: {
    width: 40,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    marginBottom: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 1,
    borderColor: '#F1F5F9',
  },
  cardCoverImage: {
    width: '100%',
    height: 118,
    backgroundColor: '#E2E8F0',
  },
  cardBanner: {
    height: 88,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  bannerEmoji: {
    fontSize: 28,
    marginRight: 12,
  },
  bannerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#FFF',
    flex: 1,
  },
  cardBody: {
    padding: 16,
  },
  itemTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#0F172A',
    marginBottom: 4,
  },
  itemSubtitle: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 19,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    paddingTop: 10,
  },
  dateText: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '500',
  },
  actionLink: {
    fontSize: 12,
    color: '#7C3AED',
    fontWeight: '700',
  },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
  },
  guideBtn: {
    height: 46,
    borderRadius: 12,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  guideBtnText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#FFF',
  },
});
