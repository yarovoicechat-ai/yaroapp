import React, { useState, useEffect, useContext, useCallback, useRef } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  Dimensions,
  FlatList,
  RefreshControl,
  View as ScreenBackgroundView,
  StatusBar as ScreenBackgroundStatusBar,
  StyleSheet as ScreenBackgroundStyleSheet,
  ActivityIndicator,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset, getTabScreenBottomPadding } from '../../utils/safeAreaUtils';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { AuthContext } from '../../context/AuthProvider';
import { useVoiceRoom, isSameRoom } from '../../context/VoiceRoomContext';
import { AlertService } from '../../utils/AlertService';
import { apiUtil } from '../../utils/apiUtil';
import { getSocket } from '../../sockets';
import { getUserAvatar } from '../../utils/avatarUtil';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { countries } from '../../constants/countries';
import { ROOM_CATEGORY_TAGS, ROOM_SEAT_OPTIONS } from '../../constants/party';
import AdminBannerCarousel from '../../components/AdminBannerCarousel';
import CountryPickerModal from '../../components/party/CountryPickerModal';
import CreateRoomModal from '../../components/party/CreateRoomModal';
import DailyCheckinModal from '../../components/party/DailyCheckinModal';
import RoomLockModal from '../../components/room/RoomLockModal';
import SvgaView from '../../components/SvgaView';

const { width } = Dimensions.get('window');
const cardWidth = (width - 44) / 2;

const TOP_NAV_TABS = ['Follow', 'Explore', 'Nearby', 'Beauty', 'New'];

// A room can be reached with an old user-ID alias as well as its canonical
// channel ID.  Keep the list canonical here so an owner can never appear as
// two room cards while old data is being migrated on the server.
const getRoomOwnerKey = (room) => String(
  room?.ownerId?._id || room?.ownerId || room?.hostId || room?.hostUserId || ''
).trim();

const getRoomCanonicalKey = (room) => String(
  room?.channelName || room?.roomId || room?.id || room?._id || ''
).trim();

const isLegacyUserIdRoom = (room) => {
  const roomKey = getRoomCanonicalKey(room);
  const ownerUserId = String(room?.owner?.userId || room?.hostId || '').trim();
  return Boolean(roomKey && ownerUserId && roomKey === ownerUserId);
};

const dedupeRooms = (list) => {
  const byOwner = new Map();
  const byRoom = new Set();
  const ordered = [...(Array.isArray(list) ? list : [])].sort((a, b) => {
    const aLegacy = isLegacyUserIdRoom(a);
    const bLegacy = isLegacyUserIdRoom(b);
    return Number(aLegacy) - Number(bLegacy);
  });
  return ordered.filter((room) => {
    const roomKey = getRoomCanonicalKey(room);
    const ownerKey = getRoomOwnerKey(room);
    if (!roomKey || byRoom.has(roomKey)) return false;
    if (ownerKey && byOwner.has(ownerKey)) return false;
    byRoom.add(roomKey);
    if (ownerKey) byOwner.set(ownerKey, room);
    return true;
  });
};

const POPULAR_COUNTRY_CHIPS = [
  { id: 'all', name: '', label: 'All', flag: '' },
  { id: 'in', name: 'India', label: 'India', flag: '🇮🇳' },
  { id: 'pk', name: 'Pakistan', label: 'Pakistan', flag: '🇵🇰' },
  { id: 'bd', name: 'Bangladesh', label: 'Bangladesh', flag: '🇧🇩' },
  { id: 'ae', name: 'United Arab Emirates', label: 'UAE', flag: '🇦🇪' },
  { id: 'sa', name: 'Saudi Arabia', label: 'Saudi', flag: '🇸🇦' },
  { id: 'us', name: 'United States', label: 'USA', flag: '🇺🇸' },
  { id: 'gb', name: 'United Kingdom', label: 'UK', flag: '🇬🇧' },
  { id: 'more', name: 'MORE', label: 'More 🌐', flag: '🌐' },
];

export default function PartyScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomTabBarPadding = getTabScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);
  const { enterRoom, activeRoom, setIsMinimized } = useVoiceRoom();

  const [activeTab, setActiveTab] = useState('Explore');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');

  // Daily Sign-In & Task Check-In State
  const [dailyCheckinVisible, setDailyCheckinVisible] = useState(false);
  const [isDailyTaskEnabled, setIsDailyTaskEnabled] = useState(true);

  useEffect(() => {
    let isSubscribed = true;
    apiUtil.get('/system-config/public').then((res) => {
      if (isSubscribed && res.data?.success && res.data?.data?.isDailyTaskEnabled !== undefined) {
        setIsDailyTaskEnabled(Boolean(res.data.data.isDailyTaskEnabled));
      }
    }).catch(() => {});
    return () => { isSubscribed = false; };
  }, []);

  useEffect(() => {
    (async () => {
      try {
        if (!isDailyTaskEnabled) return;
        const todayStr = new Date().toISOString().slice(0, 10);
        const lastDate = await AsyncStorage.getItem('@daily_checkin_last_date');
        if (lastDate !== todayStr) {
          // User just entered app: show daily task reward / sign-in claim popup
          setTimeout(() => {
            setDailyCheckinVisible(true);
          }, 1200);
        }
      } catch (_) {}
    })();
  }, [isDailyTaskEnabled]);

  // Go Live Room Creation Modal State
  const [goLiveModalVisible, setGoLiveModalVisible] = useState(false);
  const [roomTitleInput, setRoomTitleInput] = useState('');
  const [roomAboutInput, setRoomAboutInput] = useState('');
  const [selectedCover, setSelectedCover] = useState(user?.avatar || 'https://api.yaroapp.in/uploads/avatars/female_default.webp');
  const [selectedSeatCount, setSelectedSeatCount] = useState(8);
  const [selectedCategory, setSelectedCategory] = useState(ROOM_CATEGORY_TAGS[1]);
  const [roomMode, setRoomMode] = useState('Public');

  // Real rooms state - No dummy data
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerRefreshTrigger, setBannerRefreshTrigger] = useState(0);
  const [roomsError, setRoomsError] = useState(false);
  const roomFetchSeq = useRef(0);
  const hasLoadedRoomsRef = useRef(false);
  const countryFilteredRooms = selectedCountry
    ? rooms.filter((room) => {
        const c = String(room?.country || '').trim().toLowerCase();
        const sc = selectedCountry.trim().toLowerCase();
        if ((sc === 'india' || sc === 'in') && (!c || c === 'india' || c === 'in')) return true;
        return c === sc || c.includes(sc);
      })
    : rooms;

  const myCountryName = String(user?.country?.name || user?.country || '').trim().toLowerCase();
  const followingIds = new Set(
    Array.isArray(user?.following)
      ? user.following.map((id) => String(id?._id || id || '').trim()).filter(Boolean)
      : []
  );

  const visibleRooms = [...countryFilteredRooms].sort((a, b) => {
    if (activeTab === 'New') {
      const ta = new Date(a?.createdAt || a?.updatedAt || 0).getTime() || 0;
      const tb = new Date(b?.createdAt || b?.updatedAt || 0).getTime() || 0;
      return tb - ta;
    }
    if (activeTab === 'Nearby' && myCountryName) {
      const aMatch = String(a?.country || '').trim().toLowerCase() === myCountryName ? 1 : 0;
      const bMatch = String(b?.country || '').trim().toLowerCase() === myCountryName ? 1 : 0;
      if (aMatch !== bMatch) return bMatch - aMatch;
    }
    if (activeTab === 'Follow' && followingIds.size > 0) {
      const aFollow = followingIds.has(getRoomOwnerKey(a)) ? 1 : 0;
      const bFollow = followingIds.has(getRoomOwnerKey(b)) ? 1 : 0;
      if (aFollow !== bFollow) return bFollow - aFollow;
    }
    if (activeTab === 'Beauty') {
      const aBeauty = /beauty|music|chat/i.test(String(a?.category || '')) ? 1 : 0;
      const bBeauty = /beauty|music|chat/i.test(String(b?.category || '')) ? 1 : 0;
      if (aBeauty !== bBeauty) return bBeauty - aBeauty;
    }
    return 0;
  });

  // Fetch real active rooms from backend
  const fetchRooms = useCallback(async (options = {}) => {
    const requestId = ++roomFetchSeq.current;
    const isSilent = Boolean(options?.silent);
    const tabParam = options?.tab || activeTab;
    try {
      if (!isSilent) setLoadingRooms(true);
      setRoomsError(false);
      const params = {
        ...(selectedCountry ? { country: selectedCountry } : {}),
        ...(tabParam ? { tab: tabParam } : {}),
        _t: Date.now(),
      };
      const res = await apiUtil.get('/voice-room/rooms', { params });
      if (requestId !== roomFetchSeq.current) return;
      const list = res.data?.data?.rooms || res.data?.data || [];
      if (Array.isArray(list)) {
        hasLoadedRoomsRef.current = true;
        setRooms(dedupeRooms([...list]));
      } else {
        setRooms([]);
      }
    } catch (err) {
      if (requestId !== roomFetchSeq.current) return;
      console.log('Error fetching active rooms:', err?.message);
      setRoomsError(true);
    } finally {
      if (requestId === roomFetchSeq.current) {
        if (!isSilent) setLoadingRooms(false);
      }
    }
  }, [selectedCountry, activeTab]);

  const handleRefreshRooms = useCallback(async (options = {}) => {
    const tabOverride = options?.tab;
    setRefreshing(true);
    setBannerRefreshTrigger((n) => n + 1);
    try {
      await fetchRooms({ silent: true, tab: tabOverride });
    } finally {
      setRefreshing(false);
    }
  }, [fetchRooms]);

  useFocusEffect(useCallback(() => {
    fetchRooms({ silent: hasLoadedRoomsRef.current });
    const interval = setInterval(() => {
      fetchRooms({ silent: true });
    }, 20000);
    return () => clearInterval(interval);
  }, [fetchRooms]));

  useEffect(() => {
    const unsubTabPress = navigation.addListener('tabPress', () => {
      if (navigation.isFocused?.()) {
        handleRefreshRooms();
      }
    });
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && navigation.isFocused?.()) {
        handleRefreshRooms();
      }
    });
    const sock = getSocket?.();
    const onRoomListChanged = () => {
      if (navigation.isFocused?.()) {
        fetchRooms({ silent: true });
      }
    };
    sock?.on?.('room:created', onRoomListChanged);
    sock?.on?.('room:updated', onRoomListChanged);
    sock?.on?.('room:closed', onRoomListChanged);
    sock?.on?.('voiceRoomUpdated', onRoomListChanged);
    return () => {
      unsubTabPress?.();
      appSub?.remove?.();
      sock?.off?.('room:created', onRoomListChanged);
      sock?.off?.('room:updated', onRoomListChanged);
      sock?.off?.('room:closed', onRoomListChanged);
      sock?.off?.('voiceRoomUpdated', onRoomListChanged);
    };
  }, [navigation, handleRefreshRooms, fetchRooms]);

  const [lockedRoomTarget, setLockedRoomTarget] = useState(null);

  // Direct room entry on click - Locked rooms prompt for PIN
  const handleRoomCardPress = (roomItem) => {
    const isLocked = Boolean(roomItem.isLocked || /private\s*\(pin\)/i.test(roomItem.mode || ''));
    const myId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    const isOwner = roomItem.isSelfHost || String(roomItem.ownerId || roomItem.hostId || '') === myId;
    if (isLocked && !isOwner) {
      setLockedRoomTarget(roomItem);
      return;
    }
    if (activeRoom && isSameRoom(activeRoom, roomItem)) {
      setIsMinimized?.(false);
      navigation.navigate('VoiceRoom', { room: activeRoom, isPinVerified: isOwner });
      return;
    }
    enterRoom(roomItem, roomItem.isSelfHost, roomItem.seatCount || 8, user);
    navigation.navigate('VoiceRoom', { room: roomItem, isPinVerified: isOwner });
  };

  const launchRoomWithConfig = async (config) => {
    const myUserId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    if (!myUserId) {
      AlertService.show('Room unavailable', 'Could not identify your account.', 'error');
      return;
    }
    const finalTitle = config.title || (user?.name ? `${user.name}'s Party Club 🎶` : 'My Voice Party 🎵');

    let canonicalRoomId = String(config.channelName || config.roomId || '').trim();
    let serverRoom = config;

    // Strict rule: Room ID must NEVER be user ID!
    // If room ID is missing or equals user ID, request/sync canonical 9-digit room from backend
    if (!canonicalRoomId || canonicalRoomId === myUserId) {
      try {
        const payload = {
          title: finalTitle,
          about: config.about || '',
          coverImage: config.coverImage || selectedCover || user?.avatar || user?.image,
          category: config.category || 'Music 🎵',
          mode: config.mode || 'Public',
          seatCount: config.seatCount || 8,
          isLocked: Boolean(config.isLocked || /private\s*\(pin\)/i.test(config.mode || '')),
          hasPin: Boolean(config.hasPin),
        };
        const res = await apiUtil.post('/voice-room/my-room', payload);
        if (res.data?.success && res.data?.data) {
          serverRoom = res.data.data.room || res.data.data;
          canonicalRoomId = String(serverRoom.channelName || serverRoom.roomId || '').trim();
        }
      } catch (e) {
        console.warn('Failed to sync room with backend:', e?.message);
      }
    }

    if (!canonicalRoomId || canonicalRoomId === myUserId) {
      try {
        const getRes = await apiUtil.get('/voice-room/my-room');
        if (getRes.data?.success && getRes.data?.data?.room?.channelName) {
          canonicalRoomId = String(getRes.data.data.room.channelName).trim();
          serverRoom = getRes.data.data.room;
        }
      } catch (_) {}
    }

    if (!canonicalRoomId || canonicalRoomId === myUserId) {
      canonicalRoomId = '100000000';
    }

    const newRoom = {
      ...serverRoom,
      id: canonicalRoomId,
      roomId: canonicalRoomId,
      channelName: canonicalRoomId,
      title: serverRoom.title || finalTitle,
      about: serverRoom.about || config.about || '',
      hostName: user?.name || 'You',
      hostId: myUserId,
      ownerId: user?._id || user?.id || myUserId,
      country: user?.country?.name || '',
      coverImage: serverRoom.coverImage || config.coverImage || selectedCover || user?.avatar || user?.image,
      onlineCount: '0',
      flag: user?.country?.flag || '🇮🇳',
      category: serverRoom.category || config.category || 'Music 🎵',
      mode: serverRoom.mode || config.mode || 'Public',
      isLocked: Boolean(serverRoom.isLocked || config.isLocked || /private\s*\(pin\)/i.test(config.mode || '')),
      hasPin: Boolean(serverRoom.hasPin || config.hasPin),
      seatCount: serverRoom.seatCount || config.seatCount || 8,
      isSelfHost: true,
    };

    // Save locally with canonical 9-digit room ID
    AsyncStorage.setItem(`@yaro_room_created_${myUserId}`, JSON.stringify(newRoom)).catch(() => null);

    setRooms((prev) => dedupeRooms([
      newRoom,
      ...prev.filter((r) => {
        const roomKey = getRoomCanonicalKey(r);
        const ownerKey = getRoomOwnerKey(r);
        return roomKey !== canonicalRoomId && roomKey !== myUserId && ownerKey !== myUserId;
      }),
    ]));
    enterRoom(newRoom, true, newRoom.seatCount, user);
    navigation.navigate('VoiceRoom', { room: newRoom });
  };

  // Direct Entry into Official Customer Support Live Voice Room
  const handleEnterSupportRoom = async () => {
    try {
      const res = await apiUtil.get('/family/support-room', { suppressGlobalError: true });
      const serverRoom = res?.data?.data?.room;
      const supportRoom = serverRoom ? {
        id: '1000000086',
        roomId: '1000000086',
        channelName: '1000000086',
        title: '🎧 Official Help & Support',
        hostName: 'Yaro Official Support',
        category: 'Support',
        mode: 'Public',
        seatCount: 8,
        onlineCount: '1',
        isSelfHost: false,
        ...serverRoom,
      } : {
        id: '1000000086',
        roomId: '1000000086',
        channelName: '1000000086',
        title: '🎧 Official Help & Support',
        hostName: 'Yaro Official Support',
        category: 'Support',
        mode: 'Public',
        seatCount: 8,
        onlineCount: '1',
        isSelfHost: false,
      };
      enterRoom(supportRoom, false, supportRoom.seatCount || 8, user);
      navigation.navigate('VoiceRoom', { room: supportRoom });
    } catch (_) {
      const fallbackRoom = {
        id: '1000000086',
        roomId: '1000000086',
        channelName: '1000000086',
        title: '🎧 Official Help & Support',
        hostName: 'Yaro Official Support',
        category: 'Support',
        mode: 'Public',
        seatCount: 8,
        onlineCount: '1',
        isSelfHost: false,
      };
      enterRoom(fallbackRoom, false, 8, user);
      navigation.navigate('VoiceRoom', { room: fallbackRoom });
    }
  };

  // First time room create, then direct room opening!
  const handleOpenGoLive = async () => {
    if (user?.role === 'host') {
      const canRoom = user?.canRoomHost !== false && (!Array.isArray(user?.hostTypes) || user.hostTypes.length === 0 || user.hostTypes.includes('room'));
      if (!canRoom) {
        AlertService.show(
          'Room Hosting Not Enabled',
          'Your host account is configured for 1-on-1 calls only. Please contact admin to enable Room Hosting permissions.',
          'info'
        );
        return;
      }
    }

    const myUserId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    if (!myUserId) {
      AlertService.show('Room unavailable', 'Could not identify your account.', 'error');
      return;
    }

    try {
      // Server room details are canonical; local cache can contain an older cover.
      const res = await apiUtil.get('/voice-room/my-room');
      if (res.data?.success && res.data?.data?.exists && res.data?.data?.room) {
        const existingRoom = res.data.data.room;
        await AsyncStorage.setItem(`@yaro_room_created_${myUserId}`, JSON.stringify(existingRoom));
        launchRoomWithConfig(existingRoom);
        return;
      }
    } catch (_) {}

    try {
      const stored = await AsyncStorage.getItem(`@yaro_room_created_${myUserId}`);
      if (stored) {
        const parsed = JSON.parse(stored);
        const storedRoomId = String(parsed?.channelName || parsed?.roomId || parsed?.id || '').trim();
        if (storedRoomId && storedRoomId !== myUserId) {
          launchRoomWithConfig(parsed);
          return;
        } else {
          AsyncStorage.removeItem(`@yaro_room_created_${myUserId}`).catch(() => null);
        }
      }
    } catch (_) {}

    // First time only: show creation modal
    setRoomTitleInput(user?.name ? `${user.name}'s Party Club 🎶` : 'Late Night Chitchat ❤️');
    setRoomAboutInput('Welcome everyone! Jump on a seat, chat, send gifts & enjoy!');
    setSelectedCover(user?.avatar || user?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp');
    setGoLiveModalVisible(true);
  };

  const handleCreateRoom = async () => {
    const finalTitle = roomTitleInput.trim() || (user?.name ? `${user.name}'s Party Club 🎶` : 'My Voice Party 🎵');
    const finalAbout = roomAboutInput.trim();
    const config = {
      title: finalTitle,
      about: finalAbout,
      coverImage: selectedCover,
      category: selectedCategory,
      mode: roomMode,
      seatCount: selectedSeatCount,
    };

    setGoLiveModalVisible(false);
    await launchRoomWithConfig(config);
  };

  const renderTopNavAndFilters = () => (
    <View style={styles.headerContainer}>
      {/* 1. Top Bar Navigation Tabs & Right Action Icons */}
      <View style={[styles.topNavRow, { paddingTop: topSafeInset + 4 }]}>
        {/* Left Tabs */}
        <View style={styles.leftTabsGroup}>
          {TOP_NAV_TABS.map((tab) => {
            const isActive = activeTab === tab;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => {
                  setActiveTab(tab);
                  fetchRooms({ silent: true, tab });
                }}
                activeOpacity={0.8}
                style={styles.tabButton}
              >
                <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                  {tab}
                </Text>
                {isActive && <View style={styles.activeIndicator} />}
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Right Action Icons: Search & HD Trophy (Leaderboard) */}
        <View style={styles.rightIconsGroup}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.iconCircleBtn}
            onPress={() => navigation.navigate('Search')}
          >
            <Icon name="search" size={20} color="#1E293B" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.trophyIconBtn}
            onPress={() => navigation.navigate('Ranking')}
          >
            <SvgaView
              source="asset://animations/game_ranking_enter.svga"
              style={styles.trophyIconImg}
              resizeMode="contain"
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Country / Filter Chips Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterChipsScroll}
      >
        {POPULAR_COUNTRY_CHIPS.map((chip) => {
          const isSelected = chip.name === 'MORE'
            ? false
            : (!selectedCountry && !chip.name) || (selectedCountry && chip.name && selectedCountry.toLowerCase() === chip.name.toLowerCase());

          return (
            <TouchableOpacity
              key={chip.id}
              onPress={() => {
                if (chip.id === 'more') {
                  setCountryPickerVisible(true);
                } else {
                  setSelectedCountry(chip.name);
                }
              }}
              activeOpacity={0.8}
              style={[
                styles.countryGroupPill,
                isSelected && styles.countryGroupPillActive,
              ]}
            >
              {isSelected ? (
                <LinearGradient
                  colors={['#8B5CF6', '#6C5CE7']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[StyleSheet.absoluteFillObject, { borderRadius: 20 }]}
                />
              ) : null}
              {Boolean(chip.flag) ? <Text style={{ fontSize: 13, marginRight: 4 }}>{chip.flag}</Text> : null}
              <Text
                style={{
                  color: isSelected ? '#FFFFFF' : '#475569',
                  fontSize: 12,
                  fontWeight: isSelected ? '900' : '700',
                }}
              >
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Selected Country Active Filter Badge */}
      {selectedCountry ? (
        <View style={{ marginHorizontal: 16, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <TouchableOpacity
            onPress={() => setSelectedCountry('')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              backgroundColor: '#EDE9FE',
              borderRadius: 12,
              paddingHorizontal: 10,
              paddingVertical: 5,
              borderWidth: 1,
              borderColor: '#DDD6FE',
            }}
            activeOpacity={0.7}
          >
            <Text style={{ color: '#6D28D9', fontSize: 11, fontWeight: '800' }}>
              Filtering: {selectedCountry} Rooms
            </Text>
            <Icon name="close-circle" size={15} color="#6D28D9" style={{ marginLeft: 6 }} />
          </TouchableOpacity>
          <Text style={{ color: '#94A3B8', fontSize: 11, fontWeight: '600' }}>
            {visibleRooms.length} room{visibleRooms.length === 1 ? '' : 's'} live
          </Text>
        </View>
      ) : null}
    </View>
  );

  const renderRoomCard = ({ item, keyProp }) => (
    <TouchableOpacity
      key={keyProp}
      activeOpacity={0.88}
      style={styles.cardContainer}
      onPress={() => handleRoomCardPress(item)}
    >
      <Image source={{ uri: item.coverImage }} style={styles.cardCoverImg} resizeMode="cover" />
      
      {/* Bottom Gradient overlay */}
      <LinearGradient
        colors={['transparent', 'rgba(0, 0, 0, 0.4)', 'rgba(0, 0, 0, 0.88)']}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Top Left: Online Status Dot */}
      <View style={styles.onlineDotOverlay}>
        <View style={styles.greenDotInner} />
      </View>

      {/* Bottom Information Overlay */}
      <View style={styles.cardBottomOverlay}>
        {/* Title / Status */}
        <Text style={styles.roomStatusTitle} numberOfLines={1}>
          {item.title}
        </Text>

        {/* Bottom Row: Flag on Left, Listener Count on Right */}
        <View style={styles.cardFooterRow}>
          <Text style={styles.flagIconText}>
            {typeof item.flag === 'string'
              ? item.flag
              : (item.flag && typeof item.flag === 'object'
                  ? item.flag.flag || item.flag.name || '🇮🇳'
                  : (typeof item.country === 'object'
                      ? item.country?.flag || item.country?.name || '🇮🇳'
                      : (typeof item.country === 'string' && item.country ? item.country : '🇮🇳')))}
          </Text>

          <View style={styles.listenersGroup}>
            <Text style={{ fontSize: 11, marginRight: 2 }}>🔥</Text>
            <Text style={styles.listenerValText}>{item.onlineCount}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <ScreenBackgroundView style={[{ flex: 1, backgroundColor: '#F8FAFC' }]}>
      <ScreenBackgroundStatusBar translucent backgroundColor="transparent" barStyle="dark-content" animated />
      <LinearGradient colors={['#F8FAFC', '#F1F5F9', '#E2E8F0']} style={ScreenBackgroundStyleSheet.absoluteFillObject} />
      
      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefreshRooms}
            progressViewOffset={topSafeInset + 12}
            colors={['#7C3AED', '#EC4899']}
            tintColor="#7C3AED"
          />
        }
        contentContainerStyle={[
          styles.listContentContainer,
          { paddingBottom: bottomTabBarPadding + 64 },
        ]}
      >
        {/* 1. Top Nav Tabs & Country Filter Chips */}
        {renderTopNavAndFilters()}

        {/* 2. First 4 Rooms Grid (before banner) */}
        {loadingRooms && rooms.length === 0 ? (
          <ActivityIndicator size="large" color="#7C3AED" style={{ marginVertical: 55 }} />
        ) : visibleRooms.length > 0 ? (
          <View style={styles.roomsGridContainer}>
            {visibleRooms.slice(0, 4).map((item, idx) =>
              renderRoomCard({ item, keyProp: getRoomCanonicalKey(item) || String(item?._id || item?.id || idx) })
            )}
          </View>
        ) : (
          <View style={{ alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 24, backgroundColor: '#FFFFFF', marginHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: '#F1F5F9', elevation: 1 }}>
            <Text style={{ fontSize: 44, marginBottom: 8 }}>
              {selectedCountry ? (countries.find(c => c.name.toLowerCase() === selectedCountry.toLowerCase())?.flag || '🌍') : '🎙️'}
            </Text>
            <Text style={{ fontSize: 17, fontWeight: '800', color: '#1E293B', marginTop: 4, textAlign: 'center' }}>
              {roomsError
                ? 'Could Not Load Rooms'
                : selectedCountry
                  ? `No Active Rooms in ${selectedCountry}`
                  : 'No Active Voice Rooms'}
            </Text>
            <Text style={{ fontSize: 13, color: '#64748B', textAlign: 'center', marginTop: 6, lineHeight: 19 }}>
              {roomsError
                ? 'Check your internet connection and try again.'
                : selectedCountry
                  ? `Be the first host to start a party in ${selectedCountry}! Invite friends and talk.`
                  : 'Start your own voice room now and meet amazing people!'}
            </Text>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <TouchableOpacity
                onPress={handleOpenGoLive}
                style={{
                  backgroundColor: '#7C3AED',
                  borderRadius: 14,
                  paddingHorizontal: 18,
                  paddingVertical: 11,
                  elevation: 2,
                }}
                activeOpacity={0.85}
              >
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
                  Start {selectedCountry ? `${selectedCountry} ` : ''}Party 🚀
                </Text>
              </TouchableOpacity>

              {selectedCountry ? (
                <TouchableOpacity
                  onPress={() => setSelectedCountry('')}
                  style={{
                    backgroundColor: '#EEF2FF',
                    borderRadius: 14,
                    paddingHorizontal: 14,
                    paddingVertical: 11,
                  }}
                  activeOpacity={0.8}
                >
                  <Text style={{ color: '#4F46E5', fontWeight: '800', fontSize: 13 }}>Show All</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        )}

        {/* 3. Panel-managed banner after the first four rooms */}
        <AdminBannerCarousel placement="party" refreshTrigger={bannerRefreshTrigger} />

        {/* 4. Remaining Rooms Grid (after banner) */}
        {visibleRooms.length > 4 && (
          <View style={styles.roomsGridContainer}>
            {visibleRooms.slice(4).map((item, idx) =>
              renderRoomCard({ item, keyProp: getRoomCanonicalKey(item) || String(item?._id || item?.id || (idx + 4)) })
            )}
          </View>
        )}
      </ScrollView>

      <CountryPickerModal
        visible={countryPickerVisible}
        onClose={() => setCountryPickerVisible(false)}
        bottomPadding={bottomTabBarPadding}
        countries={countries}
        search={countrySearch}
        onSearchChange={setCountrySearch}
        selectedCountry={selectedCountry}
        onSelectCountry={(country) => {
          setSelectedCountry(country);
          setCountryPickerVisible(false);
          setCountrySearch('');
        }}
        onSelectAll={() => {
          setSelectedCountry('');
          setCountryPickerVisible(false);
        }}
      />
      {/* FLOATING "DAILY TASK" & "GO LIVE" BUTTONS (JUST ABOVE BOTTOM TAB BAR) */}
      <View
        pointerEvents="box-none"
        style={[styles.floatingGoLiveWrapper, { bottom: bottomTabBarPadding + 14 }]}
      >
        {/* Daily Task Button (Placed Right Above Go Live) */}
        {isDailyTaskEnabled && (
          <TouchableOpacity
            activeOpacity={0.88}
            style={styles.floatingDailyTaskBtn}
            onPress={() => setDailyCheckinVisible(true)}
          >
            <LinearGradient
              colors={['#F59E0B', '#EF4444', '#EC4899']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.floatingDailyTaskGradient}
            >
              <MaterialCommunityIcons name="calendar-check" size={18} color="#FFF" style={{ marginRight: 5 }} />
              <Text style={styles.floatingDailyTaskText}>Daily Task</Text>
              <View style={styles.dailyTaskDot} />
            </LinearGradient>
          </TouchableOpacity>
        )}

        {/* Go Live Button */}
        <TouchableOpacity
          activeOpacity={0.88}
          style={styles.floatingGoLiveBtn}
          onPress={handleOpenGoLive}
        >
          <LinearGradient
            colors={['#EC4899', '#8B5CF6', '#6366F1']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.floatingGoLiveGradient}
          >
            <View style={styles.floatingLivePulseDot}>
              <MaterialCommunityIcons name="broadcast" size={20} color="#FFF" />
            </View>
            <Text style={styles.floatingGoLiveText}>Go Live</Text>
            <Icon name="chevron-forward" size={16} color="rgba(255,255,255,0.85)" style={{ marginLeft: 3 }} />
          </LinearGradient>
        </TouchableOpacity>
      </View>

      {/* Daily Sign-In & Task Check-In Reward Modal */}
      <DailyCheckinModal
        visible={Boolean(isDailyTaskEnabled && dailyCheckinVisible)}
        onClose={() => setDailyCheckinVisible(false)}
        onOpenTasks={() => navigation.navigate('TasksScreen')}
        user={user}
      />

      {/* ============================================================== */}
      {/* GO LIVE: CREATE VOICE PARTY ROOM MODAL                          */}
      {/* ============================================================== */}
      <CreateRoomModal
        visible={goLiveModalVisible}
        onClose={() => setGoLiveModalVisible(false)}
        bottomTabBarPadding={bottomTabBarPadding}
        styles={styles}
        user={user}
        roomTitleInput={roomTitleInput}
        setRoomTitleInput={setRoomTitleInput}
        roomAboutInput={roomAboutInput}
        setRoomAboutInput={setRoomAboutInput}
        selectedCover={selectedCover}
        setSelectedCover={setSelectedCover}
        selectedSeatCount={selectedSeatCount}
        setSelectedSeatCount={setSelectedSeatCount}
        selectedCategory={selectedCategory}
        setSelectedCategory={setSelectedCategory}
        roomMode={roomMode}
        setRoomMode={setRoomMode}
        seatOptions={ROOM_SEAT_OPTIONS}
        categoryTags={ROOM_CATEGORY_TAGS}
        onCreateRoom={handleCreateRoom}
        onCoverSelected={(image, source) => AlertService.show(source === 'gallery' ? 'Cover Selected' : 'Photo Captured', source === 'gallery' ? 'Cover image selected from gallery' : 'New cover photo captured', 'success')}
        onCoverError={(error, source) => AlertService.show(source === 'gallery' ? 'Upload Error' : 'Camera Error', error?.message || (source === 'gallery' ? 'Failed to select image' : 'Failed to capture photo'), 'error')}
      />

      <RoomLockModal
        visible={Boolean(lockedRoomTarget)}
        onClose={() => setLockedRoomTarget(null)}
        mode="enter_pin"
        roomId={lockedRoomTarget?._id || lockedRoomTarget?.id || lockedRoomTarget?.roomId || lockedRoomTarget?.channelName}
        onSuccess={() => {
          const target = lockedRoomTarget;
          setLockedRoomTarget(null);
          if (target) {
            if (activeRoom && isSameRoom(activeRoom, target)) {
              setIsMinimized?.(false);
              navigation.navigate('VoiceRoom', { room: activeRoom, isPinVerified: true });
              return;
            }
            enterRoom(target, target.isSelfHost, target.seatCount || 8, user);
            navigation.navigate('VoiceRoom', { room: target, isPinVerified: true });
          }
        }}
      />

    </ScreenBackgroundView>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    paddingBottom: 8,
  },
  // 1. Top Nav Row
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  leftTabsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  tabButton: {
    alignItems: 'center',
    position: 'relative',
    paddingVertical: 4,
  },
  tabText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#64748B',
  },
  tabTextActive: {
    fontSize: 18,
    fontWeight: '900',
    color: '#0F172A',
  },
  activeIndicator: {
    position: 'absolute',
    bottom: -2,
    width: 22,
    height: 3,
    backgroundColor: '#6C5CE7',
    borderRadius: 2,
  },
  rightIconsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconCircleBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  trophyIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'transparent',
  },
  trophyIconImg: {
    width: 44,
    height: 44,
    backgroundColor: 'transparent',
  },
  crownBadgeBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  newBadgeTag: {
    position: 'absolute',
    bottom: -4,
    backgroundColor: '#FF2D55',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 6,
  },
  newBadgeText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '800',
  },

  // 2. Country / Filter Chips Row
  filterChipsScroll: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    gap: 8,
    alignItems: 'center',
  },
  popularPillBtn: {
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 2,
  },
  popularPillGradient: {
    paddingHorizontal: 18,
    paddingVertical: 7,
  },
  popularPillText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  countryGroupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 4,
  },
  countryGroupPillActive: {
    borderColor: '#6C5CE7',
    backgroundColor: '#F5F3FF',
  },
  flagsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  flagEmoji: {
    fontSize: 14,
  },

  // 4. Party Rooms Grid
  listContentContainer: {
    paddingHorizontal: 0,
    paddingTop: 4,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  cardContainer: {
    width: cardWidth,
    height: 220,
    borderRadius: 20,
    marginBottom: 14,
    overflow: 'hidden',
    backgroundColor: '#1E293B',
    position: 'relative',
    elevation: 4,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  cardCoverImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  onlineDotOverlay: {
    position: 'absolute',
    top: 10,
    left: 10,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  greenDotInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#22C55E',
  },
  cardBottomOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    padding: 10,
  },
  roomStatusTitle: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 6,
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flagIconText: {
    fontSize: 15,
  },
  listenersGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listenerValText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.75)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  // Go Live Header & Modal Styles
  goLiveHeaderBtn: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  goLiveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 16,
  },
  goLiveBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
    maxHeight: '90%',
  },
  modalHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  modalTitleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  modalSheetTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
    marginLeft: 8,
  },
  closeModalBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
    justifyContent: 'center',
    alignItems: 'center',
  },
  inputFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#334155',
    marginBottom: 6,
    marginTop: 10,
  },
  textInputField: {
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#0F172A',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  coversScroll: {
    marginBottom: 4,
  },
  coverThumbnailWrap: {
    width: 60,
    height: 60,
    borderRadius: 14,
    marginRight: 10,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  coverThumbnailActive: {
    borderColor: '#EC4899',
  },
  coverThumbnailImg: {
    width: '100%',
    height: '100%',
  },
  selectedCoverCheck: {
    position: 'absolute',
    top: 3,
    right: 3,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: '#EC4899',
    justifyContent: 'center',
    alignItems: 'center',
  },
  chipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 4,
  },
  seatChip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: 'transparent',
  },
  seatChipActive: {
    backgroundColor: '#F5F3FF',
    borderColor: '#7C3AED',
  },
  seatChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
    marginLeft: 4,
  },
  seatChipTextActive: {
    color: '#7C3AED',
    fontWeight: '700',
  },
  categoryChip: {
    backgroundColor: '#F8FAFC',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  categoryChipActive: {
    backgroundColor: '#FDF2F8',
    borderColor: '#EC4899',
  },
  categoryChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  categoryChipTextActive: {
    color: '#EC4899',
    fontWeight: '700',
  },
  submitGoLiveBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 20,
    marginBottom: 8,
  },
  submitGoLiveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  submitGoLiveText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#FFFFFF',
  },

  roomsGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 4,
  },

  /* Floating Go Live FAB (Just Above Bottom Tab Bar, on Right Side) */
  floatingGoLiveWrapper: {
    position: 'absolute',
    right: 18,
    alignItems: 'flex-end',
    zIndex: 999,
    gap: 10,
  },
  floatingDailyTaskBtn: {
    borderRadius: 24,
    overflow: 'hidden',
    shadowColor: '#F59E0B',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 8,
  },
  floatingDailyTaskGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 24,
  },
  floatingDailyTaskText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  dailyTaskDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#FDE047',
    marginLeft: 6,
  },
  floatingGoLiveBtn: {
    borderRadius: 30,
    overflow: 'hidden',
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 8,
  },
  floatingGoLiveGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 11,
  },
  floatingLivePulseDot: {
    marginRight: 6,
  },
  floatingGoLiveText: {
    color: '#FFFFFF',
    fontSize: 14.5,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  manualUploadAvatarBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginTop: 6,
    marginBottom: 16,
  },
  manualUploadAvatarPreview: {
    width: 68,
    height: 68,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  manualUploadActionsCol: {
    flex: 1,
    marginLeft: 12,
  },
  manualUploadTitle: {
    color: '#1E293B',
    fontSize: 13,
    fontWeight: '700',
  },
  manualUploadSub: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
    marginBottom: 8,
  },
  uploadBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  uploadMiniBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  uploadMiniBtnText: {
    color: '#1E293B',
    fontSize: 11,
    fontWeight: '700',
  },
  roomCardModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  roomCardModalCover: {
    width: 80,
    height: 80,
    borderRadius: 16,
    backgroundColor: '#E2E8F0',
  },
  roomCardModalInfo: {
    flex: 1,
    marginLeft: 14,
  },
  roomCardModalTitle: {
    color: '#1E293B',
    fontSize: 16,
    fontWeight: '800',
  },
  roomCardModalHost: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },
  roomCardModalBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  roomCardModalCategory: {
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  roomCardModalCategoryText: {
    color: '#475569',
    fontSize: 11,
    fontWeight: '700',
  },
  roomCardModalHotness: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  roomCardModalHotnessText: {
    color: '#D97706',
    fontSize: 11,
    fontWeight: '700',
  },
  roomCardAboutBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
  },
  roomCardAboutText: {
    color: '#475569',
    fontSize: 13,
    lineHeight: 18,
  },
  joinRoomPrimaryBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 10,
  },
  joinRoomPrimaryGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
  },
  joinRoomPrimaryText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryActionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  roomSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    paddingVertical: 11,
  },
  roomSecondaryBtnText: {
    color: '#6366F1',
    fontSize: 13,
    fontWeight: '700',
  },
  dismissRoomModalBtn: {
    alignItems: 'center',
    paddingVertical: 10,
  },
  dismissRoomModalText: {
    color: '#94A3B8',
    fontSize: 13,
    fontWeight: '600',
  },
  supportBannerWrapper: {
    marginHorizontal: 16,
    marginVertical: 10,
    borderRadius: 16,
    overflow: 'hidden',
    elevation: 4,
    shadowColor: '#4F46E5',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  supportBannerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  supportBannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 10,
  },
  supportIconBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  supportBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  supportBannerSub: {
    fontSize: 11,
    color: '#C7D2FE',
    marginTop: 2,
  },
  livePulseDot: {
    backgroundColor: '#EF4444',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
  },
  livePulseText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  supportEnterPill: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
  },
  supportEnterPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#1E1B2E',
  },
});
