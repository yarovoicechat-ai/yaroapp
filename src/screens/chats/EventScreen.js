import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  Image,
  Alert,
} from 'react-native';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import EventBannerSlider, { usePublishedEvents } from '../../components/room/EventBannerSlider';

const DEFAULT_EVENTS = [
  {
    _id: 'def-1',
    title: 'Voice Idol Singing Contest 🎤',
    description: 'Showcase your vocal talents! Top singers voted by audience with gifts receive exclusive SVIP & Crown avatar frame.',
    imageUrl: 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&q=80',
    startAt: new Date(Date.now() + 4 * 3600000).toISOString(),
    subscribersCount: 142,
    isSubscribed: false,
    status: 'upcoming'
  },
  {
    _id: 'def-2',
    title: 'Blind Date Audio Party ❤️',
    description: 'Find your romantic partner on 8-seat audio stage! Confess feelings, send couple gifts, and activate CP space.',
    imageUrl: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?w=600&q=80',
    startAt: new Date(Date.now() + 7 * 3600000).toISOString(),
    subscribersCount: 98,
    isSubscribed: false,
    status: 'upcoming'
  },
  {
    _id: 'def-3',
    title: 'Truth Or Dare Showdown 🎲',
    description: 'Exciting questions and hilarious dares on microphone! Spin the wheel and challenge your friends.',
    imageUrl: 'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?w=600&q=80',
    startAt: new Date(Date.now() + 12 * 3600000).toISOString(),
    subscribersCount: 215,
    isSubscribed: true,
    status: 'upcoming'
  }
];

export default function EventScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 16);

  const [activeTab, setActiveTab] = useState('all'); // 'all' | 'subscribed'
  const [events, setEvents] = useState(DEFAULT_EVENTS);
  const [loading, setLoading] = useState(true);
  const [subscribingId, setSubscribingId] = useState(null);
  const { events: officialEvents, refetch: refetchOfficialEvents } = usePublishedEvents();

  useFocusEffect(
    useCallback(() => {
      fetchEvents();
      refetchOfficialEvents();
      return () => {};
    }, [activeTab, refetchOfficialEvents])
  );

  const fetchEvents = async () => {
    try {
      setLoading(true);
      const endpoint = activeTab === 'subscribed' ? '/room-events/subscribed' : '/room-events/all';
      const res = await apiUtil.get(endpoint);
      if (res.data?.success && res.data.data?.events) {
        if (res.data.data.events.length > 0) {
          setEvents(res.data.data.events);
        } else if (activeTab === 'all') {
          setEvents(DEFAULT_EVENTS);
        } else {
          setEvents([]);
        }
      }
    } catch (err) {
      console.warn("Failed to fetch events:", err?.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleSubscribe = async (event) => {
    try {
      setSubscribingId(event._id);
      const res = await apiUtil.post(`/room-events/${event._id}/subscribe`);
      if (res.data?.success) {
        const { isSubscribed, subscribersCount } = res.data.data;
        setEvents(prev =>
          prev.map(ev =>
            ev._id === event._id
              ? { ...ev, isSubscribed, subscribersCount }
              : ev
          )
        );
        AlertService.showSuccess(
          isSubscribed ? "Subscribed to Event!" : "Unsubscribed",
          isSubscribed
            ? `You will get a reminder notification when "${event.title}" starts!`
            : "Reminder removed."
        );
      }
    } catch (err) {
      // Local toggle fallback for preview events
      setEvents(prev =>
        prev.map(ev =>
          ev._id === event._id
            ? { ...ev, isSubscribed: !ev.isSubscribed, subscribersCount: (ev.subscribersCount || 0) + (ev.isSubscribed ? -1 : 1) }
            : ev
        )
      );
    } finally {
      setSubscribingId(null);
    }
  };

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="#0B0F19" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={styles.backBtn}
          activeOpacity={0.7}
        >
          <Icon name="arrow-back" size={24} color="#FFF" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Events & Activities</Text>
        <View style={{ width: 40 }} />
      </View>

      {/* Tabs */}
      <View style={styles.tabBar}>
        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'all' && styles.tabBtnActive]}
          onPress={() => setActiveTab('all')}
        >
          <Text style={[styles.tabText, activeTab === 'all' && styles.tabTextActive]}>
            All Events
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, activeTab === 'subscribed' && styles.tabBtnActive]}
          onPress={() => setActiveTab('subscribed')}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text style={[styles.tabText, activeTab === 'subscribed' && styles.tabTextActive]}>
              Subscribed
            </Text>
            <View style={styles.remindBadge}>
              <Icon name="notifications" size={10} color="#FFF" />
            </View>
          </View>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.scrollContent, { paddingBottom: bottomPadding + 40 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Luxury Event Hub Carousel */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 10, paddingBottom: 14 }}
        >
          {[
            { key: 'annual', title: 'Annual Reward', sub: '12/4 - 12/31', icon: '👑', colors: ['#7F1D1D', '#DC2626'] },
            { key: 'agency_battle', title: 'Agency Battle', sub: 'N=100 Bracket', icon: '⚔️', colors: ['#1E3A8A', '#2563EB'] },
            { key: 'gifter_glory', title: '2026 Gifter Glory', sub: 'Point Shop', icon: '🏆', colors: ['#27272A', '#92400E'] },
            { key: 'weekly_cp', title: 'Weekly CP', sub: 'Ferris Wheel', icon: '💝', colors: ['#581C87', '#DB2777'] },
            { key: 'recharge', title: 'Recharge Event', sub: 'Draw Cards', icon: '💰', colors: ['#991B1B', '#D97706'] },
            { key: 'lucky_draw', title: 'Lucky Draw', sub: 'Spin Wheel', icon: '🎡', colors: ['#4C1D95', '#7C3AED'] },
          ].map((ev) => (
            <TouchableOpacity
              key={ev.key}
              activeOpacity={0.88}
              onPress={() => navigation.navigate('EventHub', { initialEvent: ev.key })}
              style={{ width: 132, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(253,224,71,0.45)' }}
            >
              <LinearGradient colors={ev.colors} style={{ padding: 12, minHeight: 88, justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 20 }}>{ev.icon}</Text>
                <View>
                  <Text style={{ color: '#FEF08A', fontSize: 13, fontWeight: '900' }} numberOfLines={1}>{ev.title}</Text>
                  <Text style={{ color: '#E2E8F0', fontSize: 10.5, fontWeight: '700', marginTop: 2 }}>{ev.sub} →</Text>
                </View>
              </LinearGradient>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {activeTab === 'all' && (() => {
          const winterEv = officialEvents.find((e) => e.eventType === 'winter' && !e.isHidden);
          const christmasEv = officialEvents.find((e) => e.eventType === 'christmas' && !e.isHidden);
          if (!winterEv && !christmasEv) return null;
          return (
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
              {winterEv ? (
                <TouchableOpacity
                  style={{ flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(56,189,248,0.45)' }}
                  activeOpacity={0.88}
                  onPress={() => navigation.navigate('WinterEvent', { eventType: 'winter' })}
                >
                  <LinearGradient
                    colors={['#031024', '#0C4A6E', '#0284C7']}
                    style={{ padding: 12, minHeight: 96, justifyContent: 'space-between' }}
                  >
                    <Text style={{ fontSize: 18 }}>❄️ 💎</Text>
                    <View>
                      <Text style={{ color: '#FFF', fontSize: 14, fontWeight: '900' }} numberOfLines={1}>
                        Winter Event
                      </Text>
                      <Text style={{ color: '#BAE6FD', fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                        Event &amp; Top 1–10 Rewards →
                      </Text>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}

              {christmasEv ? (
                <TouchableOpacity
                  style={{ flex: 1, borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(251,191,36,0.5)' }}
                  activeOpacity={0.88}
                  onPress={() => navigation.navigate('ChristmasEvent', { eventType: 'christmas' })}
                >
                  <LinearGradient
                    colors={['#450A0A', '#991B1B', '#14532D']}
                    style={{ padding: 12, minHeight: 96, justifyContent: 'space-between' }}
                  >
                    <Text style={{ fontSize: 18 }}>🎄 🎅</Text>
                    <View>
                      <Text style={{ color: '#FEF08A', fontSize: 14, fontWeight: '900' }} numberOfLines={1}>
                        Christmas Event
                      </Text>
                      <Text style={{ color: '#FDE68A', fontSize: 11, fontWeight: '700', marginTop: 2 }}>
                        Event &amp; Top 1–10 Rewards →
                      </Text>
                    </View>
                  </LinearGradient>
                </TouchableOpacity>
              ) : null}
            </View>
          );
        })()}

        {activeTab === 'all' && officialEvents.length > 0 ? (
          <EventBannerSlider variant="banner" />
        ) : null}

        {loading ? (
          <ActivityIndicator size="large" color="#F59E0B" style={{ marginTop: 40 }} />
        ) : events.length === 0 ? (
          <View style={styles.emptyContainer}>
            <MaterialCommunityIcons name="calendar-heart" size={54} color="#64748B" />
            <Text style={styles.emptyTitle}>
              {activeTab === 'subscribed' ? 'No Subscribed Events' : 'No Events Scheduled'}
            </Text>
            <Text style={styles.emptySub}>
              {activeTab === 'subscribed'
                ? 'Subscribe to upcoming room events to receive start reminders and alerts in your inbox!'
                : 'Stay tuned for upcoming platform activities and voice party celebrations.'}
            </Text>
          </View>
        ) : (
          events.map((item) => (
            <View key={item._id} style={styles.card}>
              <Image
                source={{ uri: item.imageUrl || 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=600&q=80' }}
                style={styles.cardBanner}
              />

              <View style={styles.cardBody}>
                <View style={styles.tagRow}>
                  <View style={styles.statusBadge}>
                    <Text style={styles.statusBadgeText}>
                      {item.status === 'live' ? '🟢 Live Now' : '🕒 Upcoming'}
                    </Text>
                  </View>
                  <Text style={styles.timeText}>
                    {new Date(item.startAt).toLocaleString('en-IN', {
                      weekday: 'short',
                      hour: 'numeric',
                      minute: '2-digit',
                      hour12: true
                    })}
                  </Text>
                </View>

                <Text style={styles.cardTitle}>{item.title}</Text>
                <Text style={styles.cardDescription} numberOfLines={2}>
                  {item.description}
                </Text>

                <View style={styles.cardFooter}>
                  <View style={styles.subscriberRow}>
                    <MaterialCommunityIcons name="account-group" size={16} color="#94A3B8" />
                    <Text style={styles.subscriberText}>
                      {(item.subscribersCount || 0).toLocaleString()} subscribed
                    </Text>
                  </View>

                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {Boolean(item.status === 'live' || item.roomId) && (
                      <TouchableOpacity
                        style={styles.joinBtn}
                        onPress={() => {
                          if (item.roomId) {
                            navigation.navigate('VoiceRoom', { roomId: item.roomId, roomName: item.title });
                          } else {
                            AlertService.showSuccess("Event Active", `Event "${item.title}" is happening now!`);
                          }
                        }}
                        activeOpacity={0.85}
                      >
                        <LinearGradient
                          colors={['#10B981', '#059669']}
                          start={{ x: 0, y: 0 }}
                          end={{ x: 1, y: 0 }}
                          style={styles.joinGradient}
                        >
                          <Icon name="play" size={13} color="#FFF" style={{ marginRight: 3 }} />
                          <Text style={styles.joinBtnText}>Join Event</Text>
                        </LinearGradient>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      style={[
                        styles.subscribeBtn,
                        item.isSubscribed && styles.subscribedBtn
                      ]}
                      onPress={() => handleToggleSubscribe(item)}
                      disabled={subscribingId === item._id}
                      activeOpacity={0.85}
                    >
                      {subscribingId === item._id ? (
                        <ActivityIndicator size="small" color="#FFF" />
                      ) : (
                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                          <Icon
                            name={item.isSubscribed ? "checkmark-circle" : "notifications"}
                            size={14}
                            color="#FFF"
                            style={{ marginRight: 4 }}
                          />
                          <Text style={styles.subscribeBtnText}>
                            {item.isSubscribed ? "Subscribed" : "Subscribe"}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </View>
          ))
        )}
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
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#1E293B',
    marginHorizontal: 16,
    marginTop: 14,
    borderRadius: 12,
    padding: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 9,
  },
  tabBtnActive: {
    backgroundColor: '#0F172A',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#94A3B8',
  },
  tabTextActive: {
    color: '#F59E0B',
  },
  remindBadge: {
    backgroundColor: '#F59E0B',
    borderRadius: 7,
    padding: 3,
    marginLeft: 6,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  card: {
    backgroundColor: '#131B2E',
    borderRadius: 18,
    marginBottom: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#1E293B',
  },
  cardBanner: {
    height: 120,
    width: '100%',
    backgroundColor: '#1E293B',
  },
  cardBody: {
    padding: 16,
  },
  tagRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  statusBadge: {
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeText: {
    fontSize: 11,
    color: '#F59E0B',
    fontWeight: 'bold',
  },
  timeText: {
    fontSize: 11,
    color: '#CBD5E1',
    fontWeight: '600',
  },
  cardTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginBottom: 4,
  },
  cardDescription: {
    fontSize: 12,
    color: '#94A3B8',
    lineHeight: 18,
    marginBottom: 12,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#1E293B',
    paddingTop: 10,
  },
  subscriberRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  subscriberText: {
    fontSize: 12,
    color: '#94A3B8',
    marginLeft: 4,
  },
  subscribeBtn: {
    backgroundColor: '#2563EB',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  joinBtn: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  joinGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  joinBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFF',
  },
  subscribedBtn: {
    backgroundColor: '#059669',
  },
  subscribeBtnText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#FFF',
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 60,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#FFF',
    marginTop: 12,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 260,
    lineHeight: 18,
  },
});
