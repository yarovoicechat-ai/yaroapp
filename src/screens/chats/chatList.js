import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Image,
  StatusBar,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  ScrollView,
  Alert,
} from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset, getTabScreenBottomPadding } from '../../utils/safeAreaUtils';
import Icon from 'react-native-vector-icons/Ionicons';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { AuthContext } from '../../context/AuthProvider';
import useInboxMessages from '../../hooks/useInboxMessages';
import { formatConversationTime } from '../../utils/chatTimeUtil';
import { AlertService } from '../../utils/AlertService';
import LinearGradient from 'react-native-linear-gradient';

const monthlyCardFloatImg = require('../../assets/card/monthly_card_float.png');

const OFFICIAL_CHANNELS = [
  {
    id: 'official_system',
    title: 'System',
    subtitle: 'Official notices & asset rewards',
    time: '',
    unreadCount: 0,
    iconName: 'notifications',
    iconBg: '#F59E0B',
    route: 'SystemNoticeScreen',
  },
  {
    id: 'official_event',
    title: 'Event',
    subtitle: '[Activity]',
    time: '',
    unreadCount: 0,
    iconName: 'flash',
    iconBg: '#8B5CF6',
    route: 'EventScreen',
  },
  {
    id: 'official_reward_assistant',
    title: 'Reward Assistant',
    subtitle: 'Rewards received! Check...',
    time: '',
    unreadCount: 0,
    iconName: 'gift',
    iconBg: '#F59E0B',
    route: 'RewardAssistantScreen',
  },
  {
    id: 'official_yaro',
    title: 'Yaro Official',
    subtitle: '[Notification]',
    time: '',
    unreadCount: 0,
    iconName: 'megaphone',
    iconBg: '#7C3AED',
    route: 'YaroOfficialScreen',
  },
  {
    id: 'official_team_black',
    title: 'Team Black',
    subtitle: '[Notification]',
    time: '',
    unreadCount: 0,
    iconName: 'home',
    iconBg: '#C2410C',
    route: 'TeamBlackScreen',
  },
];

export default function ChatListScreen({ embedded = false, onNavigate, onClose } = {}) {
  const insets = useSafeAreaInsets();
  const topSafeInset = embedded ? 0 : getAppTopSafeInset(insets.top);
  const bottomTabBarPadding = embedded ? 16 : getTabScreenBottomPadding(insets.bottom);
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const openScreen = (name, params) => (onNavigate ? onNavigate(name, params) : navigation.navigate(name, params));
  const { user } = useContext(AuthContext);

  const [mainTab, setMainTab] = useState('chats'); // 'chats' | 'events' | 'contacts'
  const [searchQuery, setSearchQuery] = useState('');
  const [eventsList, setEventsList] = useState([]);
  const [eventsLoading, setEventsLoading] = useState(false);
  const [eventFilter, setEventFilter] = useState('all'); // 'all' | 'subscribed'
  const [subscribingId, setSubscribingId] = useState(null);

  const { conversations, loading, refresh: fetchConversations } = useInboxMessages();

  // Contacts counts summary (friends, followers, following)
  const [contactsSummary, setContactsSummary] = useState({
    friendsCount: 0,
    followersCount: 0,
    followingCount: 0,
  });

  const [hasFamily, setHasFamily] = useState(
    Boolean(user?.familyId || user?.family || user?.hasFamily || user?.family_id)
  );

  const [systemSummary, setSystemSummary] = useState({
    subtitle: 'Official notices & asset rewards',
    time: '',
    unreadCount: 0,
  });

  const [officialSummary, setOfficialSummary] = useState({
    subtitle: '[Notification]',
    time: '',
    unreadCount: 0,
  });

  const fetchSystemSummary = useCallback(async () => {
    try {
      const [sysRes, offRes] = await Promise.allSettled([
        apiUtil.get('/notifications', {
          params: { limit: 1, type: 'system' },
          suppressGlobalError: true,
        }),
        apiUtil.get('/notifications', {
          params: { limit: 1, type: 'official' },
          suppressGlobalError: true,
        }),
      ]);

      if (sysRes.status === 'fulfilled') {
        const payload = sysRes.value?.data?.data || {};
        const list = Array.isArray(payload.notifications) ? payload.notifications : [];
        const latest = list[0];
        const unread = Number(payload.unreadCount || 0);
        setSystemSummary({
          subtitle: latest
            ? String(latest.message || latest.title || latest.body || 'Official notices & asset rewards')
            : 'Official notices & asset rewards',
          time: latest?.createdAt ? (formatConversationTime(latest.createdAt) || '') : '',
          unreadCount: unread,
        });
      }

      if (offRes.status === 'fulfilled') {
        const payload = offRes.value?.data?.data || {};
        const list = Array.isArray(payload.notifications) ? payload.notifications : [];
        const latest = list[0];
        const unread = Number(payload.unreadCount || 0);
        if (latest || unread > 0) {
          setOfficialSummary({
            subtitle: latest
              ? String(latest.title || latest.message || '[Notification]')
              : '[Notification]',
            time: latest?.createdAt ? (formatConversationTime(latest.createdAt) || '') : '',
            unreadCount: unread,
          });
        }
      }
    } catch (_) {}
  }, []);

  const fetchContactsSummary = useCallback(async () => {
    try {
      const res = await apiUtil.get('/user/contacts-summary');
      if (res.data?.success && res.data?.data) {
        setContactsSummary(res.data.data);
      }
    } catch (_) {}
  }, []);

  const fetchFamilyInfo = useCallback(async () => {
    try {
      const res = await apiUtil.get('/family/my', { suppressGlobalError: true });
      if (res?.data?.data?.family || res?.data?.family) {
        setHasFamily(true);
      } else if (!user?.familyId && !user?.family && !user?.hasFamily && !user?.family_id) {
        setHasFamily(false);
      }
    } catch (_) {}
  }, [user]);

  const fetchEventsList = useCallback(async () => {
    try {
      setEventsLoading(true);
      const endpoint = eventFilter === 'subscribed' ? '/room-events/subscribed' : '/room-events/all';
      const res = await apiUtil.get(endpoint);
      if (res.data?.success && res.data.data?.events) {
        setEventsList(res.data.data.events);
      }
    } catch (_) {}
    finally {
      setEventsLoading(false);
    }
  }, [eventFilter]);

  const handleToggleEventSubscribe = async (item) => {
    try {
      setSubscribingId(item._id);
      const res = await apiUtil.post(`/room-events/${item._id}/subscribe`);
      if (res.data?.success) {
        const { isSubscribed, subscribersCount } = res.data.data;
        setEventsList(prev =>
          prev.map(ev =>
            ev._id === item._id ? { ...ev, isSubscribed, subscribersCount } : ev
          )
        );
        AlertService.showSuccess(
          isSubscribed ? "Subscribed!" : "Unsubscribed",
          isSubscribed ? `Reminder set for "${item.title}"` : "Reminder removed"
        );
      }
    } catch (err) {
      AlertService.showError("Subscription Failed", err?.response?.data?.message || "Failed to update subscription");
    } finally {
      setSubscribingId(null);
    }
  };

  useEffect(() => {
    if (isFocused) {
      fetchConversations();
      fetchContactsSummary();
      fetchFamilyInfo();
      fetchSystemSummary();
      if (mainTab === 'events') {
        fetchEventsList();
      }
    }
  }, [isFocused, mainTab, fetchConversations, fetchContactsSummary, fetchFamilyInfo, fetchSystemSummary, fetchEventsList]);

  // Filtered direct conversations
  const filteredConversations = (conversations || []).filter((conv) => {
    if (!searchQuery.trim()) return true;
    const other = (conv.participants || []).find(
      (p) => String(p?._id || p?.userId) !== String(user?._id || user?.userId)
    ) || conv.otherUser || conv;
    const name = String(other?.name || '').toLowerCase();
    const q = searchQuery.trim().toLowerCase();
    return name.includes(q);
  });

  // Render Official Channel Row
  const renderOfficialChannel = (item) => (
    <TouchableOpacity
      key={item.id}
      activeOpacity={0.75}
      style={styles.chatRow}
      onPress={() => openScreen(item.route)}
    >
      <View style={[styles.avatarBox, { backgroundColor: item.iconBg }]}>
        <Icon name={item.iconName} size={24} color="#FFFFFF" />
      </View>
      <View style={styles.chatRowCenter}>
        <Text style={styles.titleText}>{item.title}</Text>
        <Text style={styles.subtitleText} numberOfLines={1}>
          {item.subtitle}
        </Text>
      </View>
      <View style={styles.chatRowRight}>
        <Text style={styles.timeText}>{item.time}</Text>
        {item.unreadCount > 0 ? (
          <View style={styles.badgePill}>
            <Text style={styles.badgeText}>{item.unreadCount}</Text>
          </View>
        ) : (
          <View style={{ height: 20 }} />
        )}
      </View>
    </TouchableOpacity>
  );

  // Render Direct Conversation Row
  const renderConversationItem = ({ item }) => {
    const other = (item.participants || []).find(
      (p) => String(p?._id || p?.userId) !== String(user?._id || user?.userId)
    ) || item.otherUser || item;
    const lastMsg =
      typeof item.lastMessage === 'string'
        ? item.lastMessage
        : item.lastMessage?.content || item.lastMessage?.text || '[Share]';
    const senderName = other?.name || 'User';

    const lastMsgTimeRaw =
      item.lastMessage?.createdAt ||
      item.lastMessage?.sentAt ||
      item.lastMessage?.updatedAt ||
      item.updatedAt ||
      item.createdAt;
    const conversationTime = formatConversationTime(lastMsgTimeRaw) || 'Recently';

    return (
      <TouchableOpacity
        activeOpacity={0.75}
        style={styles.chatRow}
        onPress={() =>
          openScreen('Chat', {
            conversationId: item._id,
            otherUser: other,
            lastMessageTime: lastMsgTimeRaw,
          })
        }
        onLongPress={() => {
          Alert.alert(
            'Delete Conversation',
            `Delete conversation with ${senderName}?`,
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: async () => {
                  try {
                    await apiUtil.delete(`/chat/conversation/${item._id}`).catch(() => {});
                  } catch (_) {}
                  fetchConversations && fetchConversations();
                  AlertService.show('Chat Deleted', `Conversation with ${senderName} removed.`, 'info');
                },
              },
            ]
          );
        }}
      >
        <View style={styles.avatarBox}>
          <Image source={getUserAvatar(other)} style={styles.avatarImg} />
          {other?.isOnline && <View style={styles.onlineDot} />}
        </View>

        <View style={styles.chatRowCenter}>
          <View style={styles.nameRow}>
            <Text style={styles.titleText} numberOfLines={1}>
              {senderName}
            </Text>
            {other?.isHost && (
              <Icon name="checkmark-circle" size={15} color="#3B82F6" style={{ marginLeft: 4 }} />
            )}
          </View>
          <Text style={styles.subtitleText} numberOfLines={1}>
            {lastMsg}
          </Text>
        </View>

        <View style={styles.chatRowRight}>
          <Text style={styles.timeText}>{conversationTime}</Text>
          {Number(item.unreadCount) > 0 ? (
            <View style={styles.badgePill}>
              <Text style={styles.badgeText}>
                {Number(item.unreadCount) > 99 ? '99+' : Number(item.unreadCount)}
              </Text>
            </View>
          ) : (
            <View style={{ height: 20 }} />
          )}
        </View>
      </TouchableOpacity>
    );
  };

  // Contacts View matching media_1795650517843_43c65be8.jpg
  const renderContactsView = () => (
    <ScrollView
      contentContainerStyle={[styles.contactsContent, { paddingBottom: bottomTabBarPadding + 80 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* 1. Family group (only when in family) */}
      {Boolean(hasFamily) && (
        <TouchableOpacity
          style={styles.contactCard}
          activeOpacity={0.8}
          onPress={() => openScreen('TeamBlackScreen')}
        >
          <View style={styles.contactLeft}>
            <View style={[styles.contactIconCircle, { backgroundColor: '#FDF2F8' }]}>
              <Text style={{ fontSize: 22 }}>🏠</Text>
            </View>
            <Text style={styles.contactCardTitle}>Family group</Text>
          </View>
          <Icon name="chevron-forward" size={18} color="#CBD5E1" />
        </TouchableOpacity>
      )}

      {/* 2. Friends */}
      <TouchableOpacity
        style={styles.contactCard}
        activeOpacity={0.8}
        onPress={() => openScreen('FriendsScreen')}
      >
        <View style={styles.contactLeft}>
          <View style={[styles.contactIconCircle, { backgroundColor: '#EFF6FF' }]}>
            <Icon name="people" size={22} color="#3B82F6" />
          </View>
          <Text style={styles.contactCardTitle}>Friends</Text>
        </View>
        <View style={styles.contactRightRow}>
          <Text style={styles.contactCountText}>{contactsSummary.friendsCount}</Text>
          <Icon name="chevron-forward" size={18} color="#CBD5E1" />
        </View>
      </TouchableOpacity>

      {/* 3. Followers */}
      <TouchableOpacity
        style={styles.contactCard}
        activeOpacity={0.8}
        onPress={() => openScreen('Followers', { initialTab: 'followers' })}
      >
        <View style={styles.contactLeft}>
          <View style={[styles.contactIconCircle, { backgroundColor: '#F5F3FF' }]}>
            <Icon name="person-add" size={20} color="#8B5CF6" />
          </View>
          <Text style={styles.contactCardTitle}>Followers</Text>
        </View>
        <View style={styles.contactRightRow}>
          <Text style={styles.contactCountText}>{contactsSummary.followersCount}</Text>
          <Icon name="chevron-forward" size={18} color="#CBD5E1" />
        </View>
      </TouchableOpacity>

      {/* 4. Following */}
      <TouchableOpacity
        style={styles.contactCard}
        activeOpacity={0.8}
        onPress={() => openScreen('Followers', { initialTab: 'following' })}
      >
        <View style={styles.contactLeft}>
          <View style={[styles.contactIconCircle, { backgroundColor: '#FFFBEB' }]}>
            <Icon name="star" size={20} color="#F59E0B" />
          </View>
          <Text style={styles.contactCardTitle}>Following</Text>
        </View>
        <View style={styles.contactRightRow}>
          <Text style={styles.contactCountText}>{contactsSummary.followingCount}</Text>
          <Icon name="chevron-forward" size={18} color="#CBD5E1" />
        </View>
      </TouchableOpacity>

      {/* 5. Family (Group when joined, or Explore Family Guilds when not yet joined) */}
      <TouchableOpacity
        style={styles.contactCard}
        activeOpacity={0.8}
        onPress={() => openScreen('FamilyScreen')}
      >
        <View style={styles.contactLeft}>
          <View style={[styles.contactIconCircle, { backgroundColor: '#ECFDF5' }]}>
            <Icon name="home" size={20} color="#10B981" />
          </View>
          <View>
            <Text style={styles.contactCardTitle}>{hasFamily ? 'My Family Guild' : 'Family Guilds'}</Text>
            <Text style={{ fontSize: 11, color: '#64748B', marginTop: 1 }}>
              {hasFamily ? 'Members, check-in, rooms & rankings' : 'Explore clans, join or create a guild'}
            </Text>
          </View>
        </View>
        <Icon name="chevron-forward" size={18} color="#CBD5E1" />
      </TouchableOpacity>

      {/* Floating Monthly Card Widget */}
      <TouchableOpacity
        style={styles.floatingMonthlyCard}
        activeOpacity={0.85}
        onPress={() => openScreen('Store')}
      >
        <Image
          source={monthlyCardFloatImg}
          style={styles.monthlyCardImg}
          resizeMode="contain"
        />
      </TouchableOpacity>
    </ScrollView>
  );

  // Events View matching Module 8 requirements
  const renderEventsView = () => (
    <ScrollView
      contentContainerStyle={[styles.contactsContent, { paddingBottom: bottomTabBarPadding + 80 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Event Sub-Tabs: All / Subscribed */}
      <View style={styles.eventFilterRow}>
        <TouchableOpacity
          style={[styles.eventFilterChip, eventFilter === 'all' && styles.eventFilterChipActive]}
          onPress={() => setEventFilter('all')}
          activeOpacity={0.8}
        >
          <Text style={[styles.eventFilterText, eventFilter === 'all' && styles.eventFilterTextActive]}>
            All Events
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.eventFilterChip, eventFilter === 'subscribed' && styles.eventFilterChipActive]}
          onPress={() => setEventFilter('subscribed')}
          activeOpacity={0.8}
        >
          <Text style={[styles.eventFilterText, eventFilter === 'subscribed' && styles.eventFilterTextActive]}>
            Subscribed
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.moreEventsBtn}
          onPress={() => openScreen('EventScreen')}
          activeOpacity={0.8}
        >
          <Text style={styles.moreEventsText}>All Activities →</Text>
        </TouchableOpacity>
      </View>

      {eventsLoading ? (
        <ActivityIndicator size="small" color="#7C3AED" style={{ marginTop: 30 }} />
      ) : eventsList.length === 0 ? (
        <View style={styles.eventEmptyBox}>
          <Icon name="calendar-outline" size={44} color="#94A3B8" />
          <Text style={styles.eventEmptyTitle}>
            {eventFilter === 'subscribed' ? 'No Subscribed Events' : 'No Events Scheduled'}
          </Text>
          <Text style={styles.eventEmptySub}>
            {eventFilter === 'subscribed'
              ? 'Subscribe to platform events to receive starting alerts!'
              : 'New voice activities and competitions will appear here.'}
          </Text>
        </View>
      ) : (
        eventsList.map((item) => (
          <View key={String(item._id || item.id)} style={styles.inboxEventCard}>
            {item.imageUrl ? (
              <Image
                source={{ uri: item.imageUrl }}
                style={styles.inboxEventBanner}
                resizeMode="cover"
              />
            ) : null}
            <View style={styles.inboxEventBody}>
              <View style={styles.inboxEventTagRow}>
                <View style={[styles.inboxStatusBadge, item.status === 'live' && styles.inboxStatusBadgeLive]}>
                  <Text style={[styles.inboxStatusText, item.status === 'live' && styles.inboxStatusTextLive]}>
                    {item.status === 'live' ? '🟢 Live Now' : '🕒 Upcoming'}
                  </Text>
                </View>
                <Text style={styles.inboxEventTime}>
                  {new Date(item.startAt).toLocaleString('en-IN', {
                    weekday: 'short',
                    hour: 'numeric',
                    minute: '2-digit',
                    hour12: true,
                  })}
                </Text>
              </View>

              <Text style={styles.inboxEventTitle}>{item.title}</Text>
              {item.description ? (
                <Text style={styles.inboxEventDesc} numberOfLines={2}>{item.description}</Text>
              ) : null}

              <View style={styles.inboxEventFooter}>
                <Text style={styles.inboxSubCount}>
                  {(item.subscribersCount || 0).toLocaleString()} subscribed
                </Text>

                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  {Boolean(item.status === 'live' || item.roomId) && (
                    <TouchableOpacity
                      style={styles.inboxJoinBtn}
                      activeOpacity={0.85}
                      onPress={() => {
                        if (item.roomId) {
                          navigation.navigate('VoiceRoom', { roomId: item.roomId, roomName: item.title });
                        } else {
                          openScreen('EventScreen');
                        }
                      }}
                    >
                      <LinearGradient
                        colors={['#10B981', '#059669']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.inboxJoinGradient}
                      >
                        <Icon name="play" size={11} color="#FFF" style={{ marginRight: 2 }} />
                        <Text style={styles.inboxJoinText}>Join</Text>
                      </LinearGradient>
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity
                    style={[styles.inboxSubBtn, item.isSubscribed && styles.inboxSubBtnActive]}
                    activeOpacity={0.85}
                    onPress={() => handleToggleEventSubscribe(item)}
                    disabled={subscribingId === item._id}
                  >
                    {subscribingId === item._id ? (
                      <ActivityIndicator size="small" color="#FFF" />
                    ) : (
                      <Text style={[styles.inboxSubText, item.isSubscribed && styles.inboxSubTextActive]}>
                        {item.isSubscribed ? '✓ Subscribed' : '+ Subscribe'}
                      </Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );

  return (
    <View style={[styles.container, { paddingTop: topSafeInset }]}>
      {isFocused ? <StatusBar translucent barStyle="dark-content" backgroundColor="transparent" /> : null}

      {/* Top Tabs & Search Pill Header */}
      <View style={styles.topHeader}>
        <View style={styles.tabsRow}>
          {/* Chats Tab */}
          <TouchableOpacity
            style={styles.tabBtn}
            activeOpacity={0.8}
            onPress={() => setMainTab('chats')}
          >
            <Text style={[styles.tabBtnText, mainTab === 'chats' && styles.tabBtnTextActive]}>
              Chats
            </Text>
            {mainTab === 'chats' && <View style={styles.tabUnderline} />}
          </TouchableOpacity>

          {/* Events Tab */}
          <TouchableOpacity
            style={styles.tabBtn}
            activeOpacity={0.8}
            onPress={() => {
              setMainTab('events');
              fetchEventsList();
            }}
          >
            <Text style={[styles.tabBtnText, mainTab === 'events' && styles.tabBtnTextActive]}>
              Events
            </Text>
            {mainTab === 'events' && <View style={styles.tabUnderline} />}
          </TouchableOpacity>

          {/* Contacts Tab */}
          <TouchableOpacity
            style={styles.tabBtn}
            activeOpacity={0.8}
            onPress={() => setMainTab('contacts')}
          >
            <Text style={[styles.tabBtnText, mainTab === 'contacts' && styles.tabBtnTextActive]}>
              Contacts
            </Text>
            {mainTab === 'contacts' && <View style={styles.tabUnderline} />}
          </TouchableOpacity>
        </View>

        {/* Right Search Bar or Add Contact icon */}
        <View style={styles.rightSearchRow}>
          <View style={styles.searchPill}>
            <Icon name="search" size={16} color="#7C3AED" style={{ marginRight: 6 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
          </View>

          {mainTab === 'contacts' && (
            <TouchableOpacity
              style={styles.addContactBtn}
              activeOpacity={0.7}
              onPress={() => openScreen('Search')}
            >
              <Icon name="person-add-outline" size={22} color="#1E293B" />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {mainTab === 'contacts' ? (
        renderContactsView()
      ) : mainTab === 'events' ? (
        renderEventsView()
      ) : (
        <FlatList
          data={filteredConversations}
          keyExtractor={(item) => String(item._id || item.id)}
          renderItem={renderConversationItem}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingBottom: bottomTabBarPadding + 20 }}
          ListHeaderComponent={
            <View>
              {/* Chatlist Subheader Row */}
              <View style={styles.chatlistSubheader}>
                <Text style={styles.chatlistTitle}>Chatlist</Text>
                <TouchableOpacity activeOpacity={0.7} onPress={() => setSearchQuery('')}>
                  <Text style={styles.allBtnText}>All</Text>
                </TouchableOpacity>
              </View>

              {/* Official System Channels */}
              {OFFICIAL_CHANNELS.filter(item => item.id !== 'official_team_black' || Boolean(hasFamily))
                .map((item) => {
                  if (item.id === 'official_system') {
                    return {
                      ...item,
                      subtitle: systemSummary.subtitle,
                      time: systemSummary.time,
                      unreadCount: systemSummary.unreadCount,
                    };
                  }
                  if (item.id === 'official_yaro') {
                    return {
                      ...item,
                      subtitle: officialSummary.subtitle,
                      time: officialSummary.time,
                      unreadCount: officialSummary.unreadCount,
                    };
                  }
                  return item;
                })
                .map(renderOfficialChannel)}
            </View>
          }
          ListEmptyComponent={
            loading ? (
              <ActivityIndicator size="small" color="#7C3AED" style={{ marginTop: 24 }} />
            ) : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topHeader: {
    height: 54,
    backgroundColor: '#F4F1FA',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  tabBtn: {
    paddingVertical: 8,
    marginRight: 20,
    position: 'relative',
    alignItems: 'center',
  },
  tabBtnText: {
    fontSize: 20,
    fontWeight: '600',
    color: '#64748B',
  },
  tabBtnTextActive: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 2,
    width: 22,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#7C3AED',
  },
  rightSearchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 12,
    height: 36,
    width: 140,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  addContactBtn: {
    marginLeft: 10,
    padding: 4,
  },
  chatlistSubheader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 6,
  },
  chatlistTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#1E293B',
  },
  allBtnText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7C3AED',
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
  },
  avatarBox: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
    position: 'relative',
  },
  avatarImg: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  onlineDot: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 11,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: '#10B981',
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  chatRowCenter: {
    flex: 1,
    justifyContent: 'center',
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 4,
  },
  titleText: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  subtitleText: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  chatRowRight: {
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  timeText: {
    fontSize: 11,
    color: '#94A3B8',
    marginBottom: 4,
  },
  badgePill: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: 'bold',
  },
  contactsContent: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  contactCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 4,
    elevation: 2,
  },
  contactLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 14,
  },
  contactCardTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
  },
  contactRightRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  contactCountText: {
    fontSize: 14,
    color: '#94A3B8',
    marginRight: 8,
  },
  floatingMonthlyCard: {
    position: 'absolute',
    right: 16,
    bottom: 20,
    width: 90,
    height: 90,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthlyCardImg: {
    width: 84,
    height: 84,
  },
  eventFilterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 8,
  },
  eventFilterChip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: '#E2E8F0',
  },
  eventFilterChipActive: {
    backgroundColor: '#7C3AED',
  },
  eventFilterText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  eventFilterTextActive: {
    color: '#FFFFFF',
  },
  moreEventsBtn: {
    marginLeft: 'auto',
    paddingVertical: 6,
    paddingHorizontal: 8,
  },
  moreEventsText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#7C3AED',
  },
  eventEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    paddingHorizontal: 20,
  },
  eventEmptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 10,
  },
  eventEmptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  inboxEventCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#F1F5F9',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  inboxEventBanner: {
    width: '100%',
    height: 110,
  },
  inboxEventBody: {
    padding: 12,
  },
  inboxEventTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  inboxStatusBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  inboxStatusBadgeLive: {
    backgroundColor: '#D1FAE5',
  },
  inboxStatusText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#D97706',
  },
  inboxStatusTextLive: {
    color: '#059669',
  },
  inboxEventTime: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
  },
  inboxEventTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 4,
  },
  inboxEventDesc: {
    fontSize: 11,
    color: '#64748B',
    lineHeight: 16,
    marginBottom: 8,
  },
  inboxEventFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    paddingTop: 8,
    marginTop: 4,
  },
  inboxSubCount: {
    fontSize: 11,
    color: '#94A3B8',
  },
  inboxJoinBtn: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  inboxJoinGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  inboxJoinText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  inboxSubBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  inboxSubBtnActive: {
    backgroundColor: '#10B981',
  },
  inboxSubText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  inboxSubTextActive: {
    color: '#FFFFFF',
  },
});
