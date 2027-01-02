import React, { useState, useEffect, useContext, useCallback, useRef, useMemo } from 'react';
import {
  AppState,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Image,
  ImageBackground,
  Modal,
  Platform,
  RefreshControl,
  View as ScreenBackgroundView,
  StatusBar as ScreenBackgroundStatusBar,
  ActivityIndicator,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset, getTabScreenBottomPadding } from '../../utils/safeAreaUtils';
import { useNavigation, useFocusEffect, useIsFocused } from '@react-navigation/native';
import { AuthContext } from '../../context/AuthProvider';
import { useVoiceRoom, isSameRoom } from '../../context/VoiceRoomContext';
import { AlertService } from '../../utils/AlertService';
import { apiUtil } from '../../utils/apiUtil';
import { getSocket } from '../../sockets';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { countries } from '../../constants/countries';
import { ROOM_CATEGORY_TAGS, ROOM_SEAT_OPTIONS } from '../../constants/party';
import AdminBannerCarousel from '../../components/AdminBannerCarousel';
import CountryPickerModal from '../../components/party/CountryPickerModal';
import CreateRoomModal from '../../components/party/CreateRoomModal';
import DailyCheckinModal from '../../components/party/DailyCheckinModal';
import RoomLockModal from '../../components/room/RoomLockModal';
import SvgaView from '../../components/SvgaView';

const PARTY_BG = require('../../assets/backgraund/party_bg.png');
const PARTY_MINE_ICON = require('../../assets/icons/party_mine_room.png');
const PARTY_CAT_WEALTH = require('../../assets/icons/party_cat_wealth.png');
const PARTY_CAT_CHARM = require('../../assets/icons/party_cat_charm.png');
const PARTY_CAT_ROOM = require('../../assets/icons/party_cat_room.png');
const RECENT_ROOMS_KEY = '@yaro_recent_party_rooms';
const PARTY_ROOMS_CACHE_KEY = '@yaro_party_rooms_cache_v1';

const clampVal = (value, min, max) => Math.min(Math.max(value, min), max);

export const getListRoomDisplayAvatars = (item) => {
  const onlineNum = Number(item?.onlineCount || 0);
  if (!Number.isFinite(onlineNum) || onlineNum <= 0) {
    return { onlineNum: 0, displayAvatars: [], showOverflowCountPill: false };
  }
  const rawAvatars = Array.isArray(item?.participantAvatars) ? item.participantAvatars : [];
  const mergedAvatars = [];
  const seen = new Set();
  const candidates = rawAvatars.length > 0 ? rawAvatars : [item?.hostAvatar];
  candidates.forEach((u) => {
    const clean = String(u || '').trim();
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      mergedAvatars.push(clean);
    }
  });
  const maxVisibleAvatars = onlineNum > 5 ? 5 : Math.min(onlineNum, 6);
  const displayAvatars = mergedAvatars.slice(0, maxVisibleAvatars);
  return {
    onlineNum,
    displayAvatars,
    showOverflowCountPill: onlineNum > 5,
  };
};

export const getResponsivePartyMetrics = (rawWidth, rawHeight) => {
  const width = Math.max(300, Number(rawWidth) || 360);
  const height = Math.max(520, Number(rawHeight) || 740);
  const isSmallWidth = width < 365;
  const isShortHeight = height < 710;
  const isTablet = width >= 600;
  const gridColumns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const horizontalPad = isSmallWidth ? 10 : isTablet ? 20 : 14;
  const gridGap = isSmallWidth ? 8 : isTablet ? 14 : 10;
  const cardWidth = Math.floor((width - horizontalPad * 2 - gridGap * (gridColumns - 1)) / gridColumns);
  const cardHeight = Math.round(cardWidth * (isTablet ? 1.12 : 1.24));
  const quickCatHeight = Math.round(clampVal(width * 0.175, isShortHeight ? 56 : 64, 92));
  const listCoverSize = isSmallWidth ? 74 : isTablet ? 96 : 86;
  const topTabGap = isSmallWidth ? 10 : isTablet ? 20 : 13;
  const topTabFont = isSmallWidth ? 13.5 : isTablet ? 16 : 14.5;
  const topTabActiveFont = isSmallWidth ? 15 : isTablet ? 17.5 : 16;
  const actionBtnSize = isSmallWidth ? 30 : 34;

  return {
    width,
    height,
    isSmallWidth,
    isShortHeight,
    isTablet,
    gridColumns,
    horizontalPad,
    gridGap,
    cardWidth,
    cardHeight,
    quickCatHeight,
    listCoverSize,
    topTabGap,
    topTabFont,
    topTabActiveFont,
    actionBtnSize,
  };
};

const TOP_NAV_TABS = ['Follow', 'Explore', 'Nearby', 'Beauty', 'New'];

const QUICK_CATEGORIES = [
  { key: 'wealth', label: 'Wealth', image: PARTY_CAT_WEALTH },
  { key: 'charm', label: 'Charm', image: PARTY_CAT_CHARM },
  { key: 'room', label: 'Room', image: PARTY_CAT_ROOM },
];

export const getRoomTypeBadgeMeta = (room) => {
  const rawType = String(room?.roomType || '').trim().toLowerCase();
  const rawCat = String(room?.category || '').trim().toLowerCase();
  if (rawType === 'video' || /video/.test(rawCat)) {
    return { key: 'video', label: '🎬 Video', bgColor: 'rgba(220, 38, 38, 0.90)' };
  }
  if (rawType === 'pk' || /\bpk\b/.test(rawCat) || room?.isPkActive) {
    return { key: 'pk', label: '⚔️ PK', bgColor: 'rgba(234, 88, 12, 0.90)' };
  }
  if (rawType === 'music' || /music/.test(rawCat)) {
    return { key: 'music', label: '🎵 Music', bgColor: 'rgba(219, 39, 119, 0.85)' };
  }
  if (rawType === 'dating' || /dating/.test(rawCat)) {
    return { key: 'dating', label: '💖 Dating', bgColor: 'rgba(225, 29, 72, 0.85)' };
  }
  if (rawType === 'gaming' || /gaming/.test(rawCat)) {
    return { key: 'gaming', label: '🎮 Gaming', bgColor: 'rgba(79, 70, 229, 0.85)' };
  }
  if (rawType === 'chill' || /chill/.test(rawCat)) {
    return { key: 'chill', label: '☕ Chill', bgColor: 'rgba(2, 132, 199, 0.85)' };
  }
  return { key: 'chat', label: '💬 Chat', bgColor: 'rgba(109, 40, 217, 0.82)' };
};

const MINE_ROOM_CATEGORIES = [
  { tag: 'Chat 💬', title: 'Chat', subtitle: 'Hangout & voice chat', icon: 'chatbubbles', colors: ['#8B5CF6', '#6D28D9'] },
  { tag: 'Music 🎵', title: 'Music', subtitle: 'Singing, DJ & songs', icon: 'musical-notes', colors: ['#EC4899', '#BE185D'] },
  { tag: 'PK ⚔️', title: 'PK', subtitle: 'Host battles & PK wars', icon: 'flash', colors: ['#EA580C', '#DC2626'] },
  { tag: 'Video 🎬', title: 'Video', subtitle: 'Watch YouTube & videos together', icon: 'videocam', colors: ['#DC2626', '#9333EA'], requiresVideoAccess: true },
  { tag: 'Dating 💖', title: 'Dating', subtitle: 'Meet friends & match', icon: 'heart', colors: ['#F43F5E', '#E11D48'] },
  { tag: 'Gaming 🎮', title: 'Gaming', subtitle: 'Games & room fun', icon: 'game-controller', colors: ['#6366F1', '#4338CA'] },
  { tag: 'Chill ☕', title: 'Chill', subtitle: 'Late night vibe & relax', icon: 'cafe', colors: ['#0EA5E9', '#0369A1'] },
];

const SUB_FILTER_CHIPS = [
  { id: 'all', label: 'All', emoji: '' },
  { id: 'official', label: 'Official', emoji: '👑' },
  { id: 'pk', label: 'PK', emoji: '⚔️' },
  { id: 'video', label: 'Video', emoji: '🎬' },
  { id: 'recent', label: 'Recent', emoji: '🕒' },
  { id: 'favourites', label: 'Favourites', emoji: '🩷' },
];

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
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const layout = useMemo(
    () => getResponsivePartyMetrics(windowWidth, windowHeight),
    [windowWidth, windowHeight]
  );
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomTabBarPadding = getTabScreenBottomPadding(insets.bottom);
  const { user } = useContext(AuthContext);
  const { enterRoom, activeRoom, setIsMinimized } = useVoiceRoom();

  const [activeTab, setActiveTab] = useState('Explore');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [hasProfileVideoAccess, setHasProfileVideoAccess] = useState(false);

  useEffect(() => {
    // Avoid redundant /user/profile call when AuthContext already provides video/official power flags.
    const roleStr = String(user?.role || '').toLowerCase();
    const hasExplicitAccessInContext = Boolean(
      user?.hasVideoAccess !== undefined ||
      user?.canWatchTogether !== undefined ||
      user?.officialPowers ||
      user?.isGlobalRoomManager ||
      ['owner', 'admin', 'superadmin', 'super_admin', 'operator', 'official'].includes(roleStr)
    );
    if (!user || hasExplicitAccessInContext) return undefined;

    let alive = true;
    apiUtil.get('/user/profile').then((res) => {
      if (!alive) return;
      const p = res?.data?.data || res?.data?.user || res?.data;
      if (p && (p.hasVideoAccess || p.canWatchTogether || p.isGlobalRoomManager || p.officialPowers?.isFullPower || p.officialPowers?.hasVideoAccess || p.officialPowers?.canWatchTogether)) {
        setHasProfileVideoAccess(true);
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [user]);

  const canCreateVideoRoom = useMemo(() => {
    const roleStr = String(user?.role || '').toLowerCase();
    return Boolean(
      hasProfileVideoAccess ||
      user?.hasVideoAccess ||
      user?.canWatchTogether ||
      user?.isGlobalRoomManager ||
      user?.officialPowers?.isFullPower ||
      user?.officialPowers?.hasVideoAccess ||
      user?.officialPowers?.canWatchTogether ||
      ['owner', 'admin', 'superadmin', 'super_admin', 'operator', 'official'].includes(roleStr)
    );
  }, [user, hasProfileVideoAccess]);

  const showLockedVideoAlert = useCallback(() => {
    AlertService.show(
      'Video Room Locked 🔒',
      'Video room type sabhi users ke liye locked hai. Admin Panel se permission on karwane ke baad hi aap Video type room open kar sakte hain.',
      'warning'
    );
  }, []);
  const [subFilter, setSubFilter] = useState('all');
  const [isListMode, setIsListMode] = useState(false);
  const [recentRoomIds, setRecentRoomIds] = useState([]);
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [mineCategoryModalVisible, setMineCategoryModalVisible] = useState(false);
  const [openingMineCategory, setOpeningMineCategory] = useState(null);
  const openingMineRef = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(RECENT_ROOMS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setRecentRoomIds(parsed.map(String));
      })
      .catch(() => {});
  }, []);

  const recordRecentRoom = useCallback((roomItem) => {
    const key = getRoomCanonicalKey(roomItem);
    if (!key) return;
    setRecentRoomIds((prev) => {
      const next = [key, ...prev.filter((k) => k !== key)].slice(0, 20);
      AsyncStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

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

  // Real rooms state - instant cached hydrate followed by silent background refresh
  const [rooms, setRooms] = useState([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [bannerRefreshTrigger, setBannerRefreshTrigger] = useState(0);
  const [roomsError, setRoomsError] = useState(false);
  const roomFetchSeq = useRef(0);
  const hasLoadedRoomsRef = useRef(false);
  const lastFocusFetchRef = useRef(0);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(PARTY_ROOMS_CACHE_KEY)
      .then((raw) => {
        if (!alive || !raw || hasLoadedRoomsRef.current) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          hasLoadedRoomsRef.current = true;
          setRooms(parsed);
        }
      })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  const myCountryName = String(user?.country?.name || user?.country || '').trim().toLowerCase();
  const followingIds = useMemo(() => new Set(
    Array.isArray(user?.following)
      ? user.following.map((id) => String(id?._id || id || '').trim()).filter(Boolean)
      : []
  ), [user?.following]);

  const visibleRooms = useMemo(() => {
    let list = selectedCountry
      ? rooms.filter((room) => {
          const c = String(room?.country || '').trim().toLowerCase();
          const sc = selectedCountry.trim().toLowerCase();
          if ((sc === 'india' || sc === 'in') && (!c || c === 'india' || c === 'in')) return true;
          return c === sc || c.includes(sc);
        })
      : [...rooms];

    if (subFilter === 'official') {
      list = list.filter((r) => Boolean(r?.isOfficialPinned));
    } else if (subFilter === 'pk') {
      list = list.filter((r) => getRoomTypeBadgeMeta(r).key === 'pk');
    } else if (subFilter === 'video') {
      list = list.filter((r) => getRoomTypeBadgeMeta(r).key === 'video');
    } else if (subFilter === 'favourites' && followingIds.size > 0) {
      const favs = list.filter((r) => followingIds.has(getRoomOwnerKey(r)));
      if (favs.length > 0) list = favs;
    } else if (subFilter === 'recent' && recentRoomIds.length > 0) {
      const recentSet = new Set(recentRoomIds);
      const recents = list.filter((r) => recentSet.has(getRoomCanonicalKey(r)));
      if (recents.length > 0) {
        list = [...recents].sort(
          (a, b) => recentRoomIds.indexOf(getRoomCanonicalKey(a)) - recentRoomIds.indexOf(getRoomCanonicalKey(b))
        );
        return list;
      }
    }

    return [...list].sort((a, b) => {
      if (subFilter === 'official') {
        const ta = new Date(a?.officialPinnedAt || a?.pinnedAt || 0).getTime() || 0;
        const tb = new Date(b?.officialPinnedAt || b?.pinnedAt || 0).getTime() || 0;
        if (ta !== tb) return tb - ta;
      }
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
  }, [rooms, selectedCountry, subFilter, followingIds, recentRoomIds, activeTab, myCountryName]);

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
        const myBlockedSet = new Set(
          (Array.isArray(user?.blockedUsers) ? user.blockedUsers : []).map((b) =>
            String(typeof b === 'object' ? (b?._id || b?.id || b?.userId || '') : b)
          ).filter(Boolean)
        );
        const visibleRooms = myBlockedSet.size > 0
          ? list.filter((room) => {
              const ownerObjId = String(room?.ownerId?._id || room?.owner?._id || room?.ownerId || '');
              const ownerUserId = String(room?.ownerId?.userId || room?.owner?.userId || room?.ownerUserId || '');
              return !myBlockedSet.has(ownerObjId) && !myBlockedSet.has(ownerUserId);
            })
          : list;
        const nextDeduped = dedupeRooms([...visibleRooms]);
        setRooms(nextDeduped);
        if (!selectedCountry && (!tabParam || tabParam === 'Explore')) {
          AsyncStorage.setItem(PARTY_ROOMS_CACHE_KEY, JSON.stringify(nextDeduped.slice(0, 40))).catch(() => {});
        }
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
    ScreenBackgroundStatusBar.setTranslucent?.(true);
    ScreenBackgroundStatusBar.setBackgroundColor?.('transparent', false);
    ScreenBackgroundStatusBar.setBarStyle?.('light-content', true);

    const now = Date.now();
    if (!hasLoadedRoomsRef.current || now - lastFocusFetchRef.current > 15000) {
      lastFocusFetchRef.current = now;
      fetchRooms({ silent: hasLoadedRoomsRef.current });
    }
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') {
        fetchRooms({ silent: true });
      }
    }, 30000);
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
    let roomListRefreshTimer = null;
    const onRoomListChanged = () => {
      if (!navigation.isFocused?.()) return;
      if (roomListRefreshTimer) clearTimeout(roomListRefreshTimer);
      roomListRefreshTimer = setTimeout(() => {
        roomListRefreshTimer = null;
        if (navigation.isFocused?.()) {
          fetchRooms({ silent: true });
        }
      }, 600);
    };
    sock?.on?.('room:created', onRoomListChanged);
    sock?.on?.('room:updated', onRoomListChanged);
    sock?.on?.('room:closed', onRoomListChanged);
    sock?.on?.('voiceRoomUpdated', onRoomListChanged);
    return () => {
      if (roomListRefreshTimer) clearTimeout(roomListRefreshTimer);
      unsubTabPress?.();
      appSub?.remove?.();
      sock?.off?.('room:created', onRoomListChanged);
      sock?.off?.('room:updated', onRoomListChanged);
      sock?.off?.('room:closed', onRoomListChanged);
      sock?.off?.('voiceRoomUpdated', onRoomListChanged);
    };
  }, [navigation, handleRefreshRooms, fetchRooms]);

  const [lockedRoomTarget, setLockedRoomTarget] = useState(null);

  // Direct room entry on click - Locked rooms prompt for PIN unless owner or scoped official bypass
  const handleRoomCardPress = (roomItem) => {
    const isLocked = Boolean(roomItem.isLocked || /private\s*\(pin\)/i.test(roomItem.mode || ''));
    const myId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    const isOwner = roomItem.isSelfHost || String(roomItem.ownerId || roomItem.hostId || '') === myId;
    const powers = user?.officialPowers || {};
    const roomCands = [roomItem.id, roomItem.roomId, roomItem.channelName, roomItem._id, roomItem.ownerId, roomItem.hostId]
      .filter(Boolean)
      .map((v) => String(v).trim().replace(/^room_/i, '').toLowerCase());
    const allowedIds = Array.isArray(powers.allowedRoomIds)
      ? powers.allowedRoomIds.map((v) => String(v).trim().replace(/^room_/i, '').toLowerCase())
      : [];
    const inScope = powers.isFullPower || powers.roomScope !== 'selected' || roomCands.some((c) => allowedIds.includes(c));
    const canBypassLock = Boolean(
      user?.isGlobalRoomManager ||
      powers.isFullPower ||
      (inScope && (powers.isGlobalRoomManager || powers.canGhostEntry || powers.canBypassRoomLock))
    );
    if (isLocked && !isOwner && !canBypassLock) {
      setLockedRoomTarget(roomItem);
      return;
    }
    recordRecentRoom(roomItem);
    if (activeRoom && isSameRoom(activeRoom, roomItem)) {
      setIsMinimized?.(false);
      navigation.navigate('VoiceRoom', { room: activeRoom, isPinVerified: isOwner || canBypassLock });
      return;
    }
    enterRoom(roomItem, roomItem.isSelfHost, roomItem.seatCount || 8, user);
    navigation.navigate('VoiceRoom', { room: roomItem, isPinVerified: isOwner || canBypassLock });
  };

  const launchRoomWithConfig = async (config) => {
    const myUserId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    if (!myUserId) {
      AlertService.show('Room unavailable', 'Could not identify your account.', 'error');
      return;
    }
    const finalTitle = config.title || (user?.name ? `${user.name}'s Party Club 🎶` : 'My Voice Party 🎵');

    let canonicalRoomId = String(config.channelName || config.roomId || config.id || '').trim();
    let serverRoom = config;
    const isExplicitCustomRoom = Boolean(config.isCustomId || config.customDisplayId);

    // Sync canonical room from backend if missing or matches user ID (unless explicitly assigned a custom room ID).
    if (!canonicalRoomId || (!isExplicitCustomRoom && canonicalRoomId === myUserId)) {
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
          canonicalRoomId = String(serverRoom.channelName || serverRoom.roomId || serverRoom.id || '').trim();
        }
      } catch (e) {
        console.warn('Failed to sync room with backend:', e?.message);
      }
    }

    if (!canonicalRoomId || (!serverRoom?.isCustomId && !serverRoom?.customDisplayId && canonicalRoomId === myUserId)) {
      try {
        const getRes = await apiUtil.get('/voice-room/my-room');
        const fetchedRoom = getRes.data?.data?.room;
        const fetchedId = String(fetchedRoom?.channelName || fetchedRoom?.roomId || fetchedRoom?.id || '').trim();
        if (getRes.data?.success && fetchedId) {
          canonicalRoomId = fetchedId;
          serverRoom = fetchedRoom;
        }
      } catch (_) {}
    }

    if (!canonicalRoomId || (!serverRoom?.isCustomId && !serverRoom?.customDisplayId && canonicalRoomId === myUserId)) {
      canonicalRoomId = '100000000';
    }

    const customRoomDisplayId = String(
      serverRoom?.customDisplayId || serverRoom?.displayRoomId || serverRoom?.uniqueId || canonicalRoomId
    ).trim();

    const newRoom = {
      ...serverRoom,
      id: canonicalRoomId,
      roomId: canonicalRoomId,
      channelName: canonicalRoomId,
      customDisplayId: serverRoom?.customDisplayId || null,
      uniqueId: serverRoom?.uniqueId || customRoomDisplayId,
      displayRoomId: customRoomDisplayId,
      isCustomId: Boolean(serverRoom?.isCustomId || serverRoom?.customDisplayId),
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
    if (activeRoom && isSameRoom(activeRoom, newRoom)) {
      setIsMinimized?.(false);
      navigation.navigate('VoiceRoom', { room: activeRoom, isPinVerified: true });
      return;
    }
    enterRoom(newRoom, true, newRoom.seatCount, user);
    navigation.navigate('VoiceRoom', { room: newRoom, isPinVerified: true });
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
    if (/video/i.test(String(selectedCategory)) && !canCreateVideoRoom) {
      showLockedVideoAlert();
      return;
    }
    const finalTitle = roomTitleInput.trim() || (user?.name ? `${user.name}'s Party Club 🎶` : 'My Voice Party 🎵');
    const finalAbout = roomAboutInput.trim();
    const resolvedRoomType = /video/i.test(String(selectedCategory))
      ? 'video'
      : /\bpk\b/i.test(String(selectedCategory))
        ? 'pk'
        : getRoomTypeBadgeMeta({ category: selectedCategory }).key;
    const config = {
      title: finalTitle,
      about: finalAbout,
      coverImage: selectedCover,
      category: selectedCategory,
      roomType: resolvedRoomType,
      mode: roomMode,
      seatCount: selectedSeatCount,
    };

    setGoLiveModalVisible(false);
    await launchRoomWithConfig(config);
  };

  const handleOpenMineIcon = async () => {
    if (openingMineRef.current) return;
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

    if (activeRoom?.isSelfHost) {
      setIsMinimized?.(false);
      navigation.navigate('VoiceRoom', { room: activeRoom, isPinVerified: true });
      return;
    }

    openingMineRef.current = true;
    try {
      const myUserId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
      if (myUserId) {
        try {
          const res = await apiUtil.get('/voice-room/my-room');
          if (res.data?.success && res.data?.data?.exists && res.data?.data?.room) {
            await launchRoomWithConfig({ ...res.data.data.room, isSelfHost: true });
            return;
          }
        } catch (_) {}

        try {
          const stored = await AsyncStorage.getItem(`@yaro_room_created_${myUserId}`);
          if (stored) {
            const parsed = JSON.parse(stored);
            const storedId = String(parsed?.channelName || parsed?.roomId || parsed?.id || '').trim();
            if (storedId && storedId !== myUserId) {
              await launchRoomWithConfig({ ...parsed, isSelfHost: true });
              return;
            }
          }
        } catch (_) {}
      }

      setMineCategoryModalVisible(true);
    } finally {
      openingMineRef.current = false;
    }
  };

  const handleSelectMineCategory = async (categoryTag) => {
    const myUserId = String(user?.userId || user?.meethiId || user?._id || user?.id || '');
    if (!myUserId) {
      AlertService.show('Room unavailable', 'Could not identify your account.', 'error');
      return;
    }
    if (/video/i.test(String(categoryTag)) && !canCreateVideoRoom) {
      showLockedVideoAlert();
      return;
    }
    setOpeningMineCategory(categoryTag);
    let baseConfig = {
      title: user?.name ? `${user.name}'s Party Club 🎶` : 'My Voice Party 🎵',
      about: 'Welcome everyone! Jump on a seat, chat, send gifts & enjoy!',
      coverImage: user?.avatar || user?.image || 'https://api.yaroapp.in/uploads/avatars/female_default.webp',
      mode: 'Public',
      seatCount: 8,
      category: categoryTag,
    };
    try {
      try {
        const res = await apiUtil.get('/voice-room/my-room');
        if (res.data?.success && res.data?.data?.exists && res.data?.data?.room) {
          baseConfig = { ...baseConfig, ...res.data.data.room, category: categoryTag };
        }
      } catch (_) {}

      let finalRoom = baseConfig;
      try {
        const syncRes = await apiUtil.post('/voice-room/my-room', {
          title: baseConfig.title,
          about: baseConfig.about || '',
          coverImage: baseConfig.coverImage,
          category: categoryTag,
          roomType: /video/i.test(String(categoryTag)) ? 'video' : /\bpk\b/i.test(String(categoryTag)) ? 'pk' : undefined,
          mode: baseConfig.mode || 'Public',
          seatCount: baseConfig.seatCount || 8,
          isLocked: Boolean(baseConfig.isLocked || /private\s*\(pin\)/i.test(baseConfig.mode || '')),
          hasPin: Boolean(baseConfig.hasPin),
        });
        if (syncRes.data?.success && syncRes.data?.data) {
          finalRoom = syncRes.data.data.room || syncRes.data.data;
        }
      } catch (_) {}

      setMineCategoryModalVisible(false);
      await launchRoomWithConfig({ ...finalRoom, category: categoryTag, isSelfHost: true });
    } catch (e) {
      setMineCategoryModalVisible(false);
      await launchRoomWithConfig({ ...baseConfig, category: categoryTag, isSelfHost: true });
    } finally {
      setOpeningMineCategory(null);
    }
  };

  const handleQuickCategoryPress = (key) => {
    if (key === 'wealth') {
      navigation.navigate('Ranking', { initialCategory: 'Wealth' });
      return;
    }
    if (key === 'charm') {
      navigation.navigate('Ranking', { initialCategory: 'Charm' });
      return;
    }
    if (key === 'room') {
      navigation.navigate('Ranking', { initialCategory: 'Room' });
    }
  };

  const renderTopNavAndFilters = () => (
    <View style={styles.headerContainer}>
      {/* 1. Top Bar Navigation Tabs & Right Action Icons */}
      <View style={[styles.topNavRow, { paddingTop: topSafeInset + 4, paddingHorizontal: layout.horizontalPad }]}>
        {/* Scrollable Left Tabs so narrow screens / larger fonts never collide with right icons */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.leftTabsScroll}
          contentContainerStyle={[styles.leftTabsGroup, { gap: layout.topTabGap }]}
        >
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
                <View style={styles.tabTitleRow}>
                  <Text
                    maxFontSizeMultiplier={1.15}
                    style={[
                      styles.tabText,
                      { fontSize: layout.topTabFont },
                      isActive && [styles.tabTextActive, { fontSize: layout.topTabActiveFont }],
                    ]}
                  >
                    {tab}
                  </Text>
                  {tab === 'Explore' && isActive ? (
                    <Text maxFontSizeMultiplier={1.15} style={styles.explorePlusGlyph}>+</Text>
                  ) : null}
                </View>
                {isActive && <View style={styles.activeIndicator} />}
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Right Action Icons: Search & Mine / Home Room */}
        <View style={styles.rightIconsGroup}>
          <TouchableOpacity
            activeOpacity={0.8}
            style={[
              styles.iconCircleBtn,
              {
                width: layout.actionBtnSize,
                height: layout.actionBtnSize,
                borderRadius: layout.actionBtnSize / 2,
              },
            ]}
            onPress={() => navigation.navigate('Search')}
          >
            <Icon name="search" size={layout.isSmallWidth ? 16 : 18} color="#FFFFFF" />
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.mineRoomIconBtn,
              { width: layout.actionBtnSize + 2, height: layout.actionBtnSize + 2 },
            ]}
            onPress={handleOpenMineIcon}
          >
            <Image
              source={PARTY_MINE_ICON}
              style={{ width: layout.actionBtnSize - 1, height: layout.actionBtnSize - 1 }}
              resizeMode="contain"
              fadeDuration={0}
            />
          </TouchableOpacity>
        </View>
      </View>

      {/* 2. Country / Filter Chips Row */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={[
          styles.filterChipsScroll,
          { paddingHorizontal: layout.horizontalPad, paddingVertical: layout.isShortHeight ? 4 : 6 },
        ]}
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
                  colors={['#8B5CF6', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[StyleSheet.absoluteFillObject, { borderRadius: 20 }]}
                />
              ) : null}
              {Boolean(chip.flag) ? <Text maxFontSizeMultiplier={1.15} style={{ fontSize: 13, marginRight: 4 }}>{chip.flag}</Text> : null}
              <Text
                maxFontSizeMultiplier={1.15}
                style={{
                  color: isSelected ? '#FFFFFF' : '#1E293B',
                  fontSize: layout.isSmallWidth ? 11.5 : 12,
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
        <View style={{ marginHorizontal: layout.horizontalPad, marginBottom: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <TouchableOpacity
            onPress={() => setSelectedCountry('')}
            style={styles.activeFilterTag}
            activeOpacity={0.7}
          >
            <Text style={styles.activeFilterTagText}>
              Filtering: {selectedCountry}
            </Text>
            <Icon name="close-circle" size={14} color="#6D28D9" style={{ marginLeft: 5 }} />
          </TouchableOpacity>
          <Text style={{ color: '#475569', fontSize: 11, fontWeight: '700' }}>
            {visibleRooms.length} room{visibleRooms.length === 1 ? '' : 's'} live
          </Text>
        </View>
      ) : null}
    </View>
  );

  const renderQuickCategoryRow = () => (
    <View style={[styles.quickCategoryRow, { paddingHorizontal: layout.horizontalPad, gap: layout.gridGap }]}>
      {QUICK_CATEGORIES.map((cat) => (
        <TouchableOpacity
          key={cat.key}
          activeOpacity={0.86}
          onPress={() => handleQuickCategoryPress(cat.key)}
          style={[styles.quickCategoryCard, { height: layout.quickCatHeight }]}
          accessibilityLabel={cat.label}
        >
          <Image
            source={cat.image}
            style={styles.quickCategoryBadgeImage}
            resizeMode="contain"
            fadeDuration={0}
          />
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderSubFilterRow = () => (
    <View style={[styles.subFilterWrapper, { paddingHorizontal: layout.horizontalPad }]}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.subFilterScrollWrap}
        contentContainerStyle={styles.subFilterScroll}
      >
        {SUB_FILTER_CHIPS.map((chip) => {
          const active = subFilter === chip.id;
          return (
            <TouchableOpacity
              key={chip.id}
              activeOpacity={0.82}
              onPress={() => setSubFilter(chip.id)}
              style={[styles.subFilterPill, active && styles.subFilterPillActive]}
            >
              {active ? (
                <LinearGradient
                  colors={['#8B5CF6', '#6D28D9']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
                />
              ) : null}
              {chip.emoji ? <Text maxFontSizeMultiplier={1.15} style={styles.subFilterEmoji}>{chip.emoji}</Text> : null}
              <Text maxFontSizeMultiplier={1.15} style={[styles.subFilterText, active && styles.subFilterTextActive]}>
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <TouchableOpacity
        activeOpacity={0.8}
        style={[styles.gridToggleBtn, isListMode && styles.gridToggleBtnActive]}
        onPress={() => setIsListMode((prev) => !prev)}
      >
        <Icon
          name={isListMode ? 'list' : 'grid-outline'}
          size={17}
          color={isListMode ? '#FFFFFF' : '#6D28D9'}
        />
      </TouchableOpacity>
    </View>
  );

  const handleRoomCardPressRef = useRef(handleRoomCardPress);
  handleRoomCardPressRef.current = handleRoomCardPress;
  const onRoomPressStable = useCallback((roomItem) => {
    handleRoomCardPressRef.current?.(roomItem);
  }, []);

  const roomKeyExtractor = useCallback(
    (item, idx) => getRoomCanonicalKey(item) || String(item?._id || item?.id || idx),
    []
  );

  const gridColumnWrapperStyle = useMemo(
    () =>
      isListMode
        ? undefined
        : [
            styles.gridColumnWrapper,
            {
              paddingHorizontal: layout.horizontalPad,
              justifyContent: layout.gridColumns > 2 ? 'flex-start' : 'space-between',
              gap: layout.gridColumns > 2 ? layout.gridGap : 0,
            },
          ],
    [isListMode, layout.horizontalPad, layout.gridColumns, layout.gridGap]
  );

  const listContentContainerStyle = useMemo(
    () => [
      styles.listContentContainer,
      { paddingBottom: bottomTabBarPadding + 24 },
    ],
    [bottomTabBarPadding]
  );

  const renderRoomItem = useCallback(
    ({ item }) =>
      isListMode ? (
        <PartyListRoomCard
          item={item}
          horizontalPad={layout.horizontalPad}
          coverSize={layout.listCoverSize}
          onPress={onRoomPressStable}
        />
      ) : (
        <PartyGridRoomCard
          item={item}
          width={layout.cardWidth}
          height={layout.cardHeight}
          onPress={onRoomPressStable}
        />
      ),
    [isListMode, layout.horizontalPad, layout.listCoverSize, layout.cardWidth, layout.cardHeight, onRoomPressStable]
  );

  const renderEmptyRoomsState = () => (
    <View style={[styles.emptyStateCard, { marginHorizontal: layout.horizontalPad }]}>
      <Text style={{ fontSize: 42, marginBottom: 8 }}>
        {subFilter === 'official'
          ? '👑'
          : selectedCountry
            ? (countries.find((c) => c.name.toLowerCase() === selectedCountry.toLowerCase())?.flag || '🌍')
            : '🎙️'}
      </Text>
      <Text style={styles.emptyStateTitle}>
        {roomsError
          ? 'Could Not Load Rooms'
          : subFilter === 'official'
            ? 'No Official Pinned Rooms'
            : subFilter === 'pk'
              ? 'No PK Rooms Live'
              : subFilter === 'video'
                ? 'No Video Rooms Live'
                : selectedCountry
                  ? `No Active Rooms in ${selectedCountry}`
                  : 'No Active Voice Rooms'}
      </Text>
      <Text style={styles.emptyStateSub}>
        {roomsError
          ? 'Check your internet connection and try again.'
          : subFilter === 'official'
            ? 'Only rooms pinned as Official from the Admin Panel appear here.'
            : selectedCountry
              ? `Be the first host to start a party in ${selectedCountry}! Invite friends and talk.`
              : 'Start your own voice room now and meet amazing people!'}
      </Text>

      <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
        {subFilter !== 'official' ? (
          <TouchableOpacity
            onPress={handleOpenMineIcon}
            style={styles.emptyPrimaryBtn}
            activeOpacity={0.85}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>
              Open My Room 🚀
            </Text>
          </TouchableOpacity>
        ) : null}

        {(selectedCountry || subFilter !== 'all') ? (
          <TouchableOpacity
            onPress={() => {
              setSelectedCountry('');
              setSubFilter('all');
            }}
            style={styles.emptySecondaryBtn}
            activeOpacity={0.8}
          >
            <Text style={{ color: '#6D28D9', fontWeight: '800', fontSize: 13 }}>Show All</Text>
          </TouchableOpacity>
        ) : null}
      </View>
    </View>
  );

  return (
    <ScreenBackgroundView style={styles.screenRoot}>
      {isFocused ? (
        <ScreenBackgroundStatusBar translucent backgroundColor="transparent" barStyle="light-content" animated />
      ) : null}
      <ImageBackground source={PARTY_BG} style={StyleSheet.absoluteFillObject} resizeMode="cover" fadeDuration={0} />

      {/* Fixed Top Section: Top Nav, Country Chips, Banner, Categories & Sub-Filters */}
      <View style={styles.fixedHeaderSection}>
        {renderTopNavAndFilters()}
        <AdminBannerCarousel placement="party" refreshTrigger={bannerRefreshTrigger} compactHero showDots={false} />
        {renderQuickCategoryRow()}
        {renderSubFilterRow()}
      </View>

      {/* Scrollable Rooms Section below Categories & Sub-Filters */}
      <View style={styles.roomsScrollContainer}>
        {loadingRooms && rooms.length === 0 ? (
          <ActivityIndicator size="large" color="#7C3AED" style={{ marginVertical: 55 }} />
        ) : (
          <FlatList
            key={isListMode ? 'party-rooms-flatlist' : `party-rooms-grid-${layout.gridColumns}`}
            data={visibleRooms}
            keyExtractor={roomKeyExtractor}
            numColumns={isListMode ? 1 : layout.gridColumns}
            columnWrapperStyle={gridColumnWrapperStyle}
            renderItem={renderRoomItem}
            initialNumToRender={8}
            maxToRenderPerBatch={8}
            windowSize={7}
            updateCellsBatchingPeriod={50}
            removeClippedSubviews={Platform.OS === 'android'}
            showsVerticalScrollIndicator={false}
            overScrollMode="always"
            refreshControl={
              <RefreshControl
                refreshing={refreshing}
                onRefresh={handleRefreshRooms}
                colors={['#7C3AED', '#EC4899']}
                tintColor="#FFFFFF"
              />
            }
            contentContainerStyle={listContentContainerStyle}
            ListEmptyComponent={renderEmptyRoomsState}
          />
        )}
      </View>

      {/* Mine / Home Icon -> Choose Room Category Modal */}
      <Modal
        visible={mineCategoryModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => !openingMineCategory && setMineCategoryModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalSheet,
              {
                paddingBottom: bottomTabBarPadding + 20,
                maxHeight: Math.round(layout.height * 0.85),
                width: '100%',
                maxWidth: layout.isTablet ? 520 : '100%',
                alignSelf: 'center',
              },
            ]}
          >
            <View style={styles.modalHeaderRow}>
              <View style={styles.modalTitleBadge}>
                <Icon name="home" size={20} color="#7C3AED" />
                <Text style={styles.modalSheetTitle}>Open My Room</Text>
              </View>
              <TouchableOpacity
                onPress={() => !openingMineCategory && setMineCategoryModalVisible(false)}
                style={styles.closeModalBtn}
              >
                <Icon name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
              <Text style={styles.mineCategorySubtitle}>
                Select which category you want to open your voice room in:
              </Text>

              <View style={styles.mineCategoriesGrid}>
                {MINE_ROOM_CATEGORIES.map((cat) => {
                  const isBusy = openingMineCategory === cat.tag;
                  const isLockedCat = Boolean(cat.requiresVideoAccess && !canCreateVideoRoom);
                  return (
                    <TouchableOpacity
                      key={cat.tag}
                      activeOpacity={0.85}
                      disabled={Boolean(openingMineCategory)}
                      onPress={() => {
                        if (isLockedCat) {
                          showLockedVideoAlert();
                          return;
                        }
                        handleSelectMineCategory(cat.tag);
                      }}
                      style={[styles.mineCategoryItem, isLockedCat && { opacity: 0.65 }]}
                    >
                      <LinearGradient
                        colors={isLockedCat ? ['#64748B', '#475569'] : cat.colors}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.mineCategoryIconBox}
                      >
                        {isBusy ? (
                          <ActivityIndicator size="small" color="#FFFFFF" />
                        ) : (
                          <Icon name={isLockedCat ? 'lock-closed' : cat.icon} size={22} color="#FFFFFF" />
                        )}
                      </LinearGradient>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.mineCategoryName}>
                          {cat.tag} {isLockedCat ? '🔒' : ''}
                        </Text>
                        <Text style={styles.mineCategoryDesc} numberOfLines={1}>
                          {isLockedCat ? 'Locked — Contact Admin Panel to unlock' : cat.subtitle}
                        </Text>
                      </View>
                      <Icon name={isLockedCat ? 'lock-closed' : 'chevron-forward'} size={18} color="#94A3B8" />
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity
                activeOpacity={0.8}
                disabled={Boolean(openingMineCategory)}
                onPress={() => {
                  setMineCategoryModalVisible(false);
                  handleOpenGoLive();
                }}
                style={styles.mineCustomizeBtn}
              >
                <Icon name="options-outline" size={16} color="#6D28D9" style={{ marginRight: 6 }} />
                <Text style={styles.mineCustomizeText}>Customize Room Title, Cover & Seats</Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </View>
      </Modal>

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
      {/* Animated Daily Task SVGA Floating Icon */}
      {isDailyTaskEnabled && (
        <View
          pointerEvents="box-none"
          style={[
            styles.floatingGoLiveWrapper,
            { bottom: bottomTabBarPadding + 14, right: layout.horizontalPad },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.88}
            accessibilityLabel="Daily Task"
            style={{ width: 72, height: 72, alignItems: 'center', justifyContent: 'center' }}
            onPress={() => setDailyCheckinVisible(true)}
          >
            <SvgaView
              source="animations/daily_task_entry.svga"
              loops={0}
              resizeMode="contain"
              style={{ width: 72, height: 72 }}
            />
          </TouchableOpacity>
        </View>
      )}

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
        canCreateVideoRoom={canCreateVideoRoom}
        onLockedVideoPress={showLockedVideoAlert}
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

const resolveRoomFlag = (item) => {
  if (typeof item?.flag === 'string' && item.flag.trim()) return item.flag;
  if (item?.flag && typeof item.flag === 'object') {
    return item.flag.flag || item.flag.name || '🇮🇳';
  }
  if (typeof item?.country === 'object') {
    return item.country?.flag || item.country?.name || '🇮🇳';
  }
  if (typeof item?.country === 'string' && item.country) {
    const matched = countries.find((c) => c.name.toLowerCase() === item.country.trim().toLowerCase());
    return matched?.flag || '🇮🇳';
  }
  return '🇮🇳';
};

const PartyGridRoomCard = React.memo(function PartyGridRoomCard({ item, width, height, onPress }) {
  const typeMeta = getRoomTypeBadgeMeta(item);
  return (
    <TouchableOpacity
      activeOpacity={0.88}
      style={[
        styles.cardContainer,
        {
          width,
          height,
        },
      ]}
      onPress={() => onPress(item)}
    >
      <Image source={{ uri: item.coverImage }} style={styles.cardCoverImg} resizeMode="cover" resizeMethod="resize" fadeDuration={0} />

      {/* Bottom Gradient overlay */}
      <LinearGradient
        colors={['transparent', 'rgba(0, 0, 0, 0.35)', 'rgba(0, 0, 0, 0.86)']}
        style={StyleSheet.absoluteFillObject}
      />

      {/* Top Left: Room Type Pill Badge */}
      <View style={{ position: 'absolute', top: 7, left: 7, flexDirection: 'row', alignItems: 'center', backgroundColor: typeMeta.bgColor, paddingHorizontal: 7, paddingVertical: 2.5, borderRadius: 10 }}>
        <View style={[styles.greenDotInner, { marginRight: 4 }]} />
        <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }} numberOfLines={1}>
          {typeMeta.label}
        </Text>
      </View>

      {/* Top Right Official Badge when Official Pinned */}
      {item.isOfficialPinned ? (
        <View style={styles.officialCardBadge}>
          <Text style={styles.officialCardBadgeText}>👑 Official</Text>
        </View>
      ) : null}

      {/* Bottom Information Overlay */}
      <View style={styles.cardBottomOverlay}>
        <Text style={styles.roomStatusTitle} numberOfLines={1}>
          {item.title}
        </Text>

        <View style={styles.cardFooterRow}>
          <Text style={styles.flagIconText}>
            {resolveRoomFlag(item)}
          </Text>

          <View style={styles.listenersGroup}>
            <Text style={{ fontSize: 11, marginRight: 2 }}>🔥</Text>
            <Text style={styles.listenerValText}>{item.onlineCount}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const PartyListRoomCard = React.memo(function PartyListRoomCard({ item, horizontalPad, coverSize, onPress }) {
  const { onlineNum, displayAvatars, showOverflowCountPill } = getListRoomDisplayAvatars(item);
  const typeMeta = getRoomTypeBadgeMeta(item);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      style={[
        styles.listCardContainer,
        { marginHorizontal: horizontalPad },
      ]}
      onPress={() => onPress(item)}
    >
      <Image
        source={{ uri: item.coverImage || item.hostAvatar }}
        style={[
          styles.listCardCover,
          { width: coverSize, height: coverSize },
        ]}
        resizeMode="cover"
        resizeMethod="resize"
        fadeDuration={0}
      />

      <View style={[styles.listCardMiddle, { minHeight: coverSize - 4 }]}>
        <View style={styles.listCardTopBlock}>
          <View style={styles.listCardTitleRow}>
            <Text style={styles.listCardFlag}>{resolveRoomFlag(item)}</Text>
            <Text style={styles.listCardTitle} numberOfLines={1}>
              {item.title}
            </Text>
          </View>

          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 }}>
            <View style={{ backgroundColor: typeMeta.bgColor, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8 }}>
              <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>{typeMeta.label}</Text>
            </View>
            {item.isOfficialPinned ? (
              <View style={styles.listOfficialTagPill}>
                <Text style={styles.listOfficialTagText}>👑 Official</Text>
              </View>
            ) : null}
          </View>
        </View>

        <View style={styles.listCardAvatarsRow}>
          {displayAvatars.length > 0 ? (
            <>
              {displayAvatars.map((avatarUrl, idx) => (
                <Image
                  key={`${getRoomCanonicalKey(item)}-av-${idx}`}
                  source={{ uri: avatarUrl }}
                  style={styles.listParticipantAvatar}
                  resizeMode="cover"
                  resizeMethod="resize"
                  fadeDuration={0}
                />
              ))}
              {showOverflowCountPill ? (
                <View style={styles.listAvatarOverflowCircle}>
                  <Text style={styles.listAvatarOverflowText}>{onlineNum}</Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text style={styles.listEmptyRoomHint}>No active users</Text>
          )}
        </View>
      </View>

      <View style={[styles.listCardRightCol, { minHeight: coverSize - 4 }]}>
        {item.isOfficialPinned ? (
          <View style={styles.listRightCrownBadge}>
            <MaterialCommunityIcons name="crown" size={15} color="#F59E0B" />
          </View>
        ) : item.isLocked ? (
          <View style={styles.listRightLockBadge}>
            <Icon name="lock-closed" size={13} color="#7C3AED" />
          </View>
        ) : (
          <View />
        )}

        <View style={styles.listEqualizerGroup}>
          <View style={styles.equalizerBars}>
            <View style={[styles.equalizerBar, onlineNum <= 0 && styles.equalizerBarMuted, { height: 7 }]} />
            <View style={[styles.equalizerBar, onlineNum <= 0 && styles.equalizerBarMuted, { height: 12 }]} />
            <View style={[styles.equalizerBar, onlineNum <= 0 && styles.equalizerBarMuted, { height: 9 }]} />
          </View>
          <Text style={styles.listOnlineCountText}>{onlineNum}</Text>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  screenRoot: {
    flex: 1,
    backgroundColor: '#EFE9FD',
  },
  headerContainer: {
    paddingBottom: 2,
  },
  // 1. Top Nav Row
  topNavRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
  leftTabsScroll: {
    flex: 1,
    minWidth: 0,
    marginRight: 8,
  },
  leftTabsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingRight: 4,
  },
  tabButton: {
    alignItems: 'center',
    position: 'relative',
    paddingVertical: 4,
  },
  tabTitleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  tabText: {
    fontSize: 15,
    fontWeight: '600',
    color: 'rgba(255, 255, 255, 0.84)',
  },
  tabTextActive: {
    fontSize: 16.5,
    fontWeight: '900',
    color: '#FFFFFF',
  },
  explorePlusGlyph: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    marginLeft: 1,
    marginTop: -2,
  },
  activeIndicator: {
    position: 'absolute',
    bottom: -1,
    width: 24,
    height: 3,
    backgroundColor: '#FFFFFF',
    borderRadius: 2,
  },
  rightIconsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
  },
  iconCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  mineRoomIconBtn: {
    width: 36,
    height: 36,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mineRoomIconImg: {
    width: 33,
    height: 33,
  },
  bellUnreadDot: {
    position: 'absolute',
    top: 6,
    right: 7,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: '#EF4444',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },

  // 2. Country / Filter Chips Row
  filterChipsScroll: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    gap: 7,
    alignItems: 'center',
  },
  countryGroupPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.95)',
    paddingHorizontal: 12,
    paddingVertical: 5,
    gap: 4,
    overflow: 'hidden',
  },
  countryGroupPillActive: {
    borderColor: 'rgba(255, 255, 255, 0.85)',
    backgroundColor: '#7C3AED',
  },
  activeFilterTag: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: '#DDD6FE',
  },
  activeFilterTagText: {
    color: '#6D28D9',
    fontSize: 11,
    fontWeight: '800',
  },

  // 3. Custom Quick Category Badges (Wealth, Charm, Room)
  quickCategoryRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 8,
    marginBottom: 6,
    alignItems: 'center',
  },
  quickCategoryCard: {
    flex: 1,
    height: 82,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickCategoryBadgeImage: {
    width: '100%',
    height: '100%',
  },

  // 4. Sub-Filter Pills Row + Grid Toggle
  subFilterWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 14,
    paddingRight: 14,
    marginBottom: 8,
    gap: 6,
  },
  subFilterScrollWrap: {
    flex: 1,
    minWidth: 0,
  },
  subFilterScroll: {
    gap: 6,
    alignItems: 'center',
    paddingRight: 4,
  },
  subFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(226, 232, 240, 0.95)',
    overflow: 'hidden',
  },
  subFilterPillActive: {
    borderColor: 'rgba(255, 255, 255, 0.85)',
    backgroundColor: '#7C3AED',
  },
  subFilterEmoji: {
    fontSize: 11,
    marginRight: 4,
  },
  subFilterText: {
    color: '#334155',
    fontSize: 11.5,
    fontWeight: '700',
  },
  subFilterTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  gridToggleBtn: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    borderWidth: 1,
    borderColor: 'rgba(221, 214, 254, 0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  gridToggleBtnActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#FFFFFF',
  },

  // 5. Party Rooms Grid & FlatList Views
  fixedHeaderSection: {
    zIndex: 2,
  },
  roomsScrollContainer: {
    flex: 1,
  },
  gridColumnWrapper: {
    justifyContent: 'space-between',
    paddingHorizontal: 14,
  },
  listContentContainer: {
    paddingHorizontal: 0,
    paddingTop: 2,
  },
  cardContainer: {
    borderRadius: 16,
    marginBottom: 10,
    overflow: 'hidden',
    backgroundColor: '#1E1B4B',
    position: 'relative',
    elevation: 4,
    shadowColor: '#4C1D95',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.16,
    shadowRadius: 8,
  },
  listCardContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 14,
    marginHorizontal: 14,
    marginBottom: 9,
    padding: 9,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.98)',
    elevation: 3,
    shadowColor: '#4C1D95',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
  },
  listCardCover: {
    width: 78,
    height: 78,
    borderRadius: 12,
    backgroundColor: '#E2E8F0',
  },
  listCardMiddle: {
    flex: 1,
    marginLeft: 12,
    minHeight: 74,
    justifyContent: 'space-between',
    paddingVertical: 1,
  },
  listCardTopBlock: {
    gap: 5,
  },
  listCardTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listCardFlag: {
    fontSize: 15,
    marginRight: 5,
  },
  listCardTitle: {
    flex: 1,
    color: '#1E293B',
    fontSize: 15,
    fontWeight: '700',
  },
  listOfficialTagPill: {
    alignSelf: 'flex-start',
    backgroundColor: '#0F766E',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  listOfficialTagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  listCardAvatarsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginTop: 6,
  },
  listParticipantAvatar: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#E2E8F0',
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  listAvatarOverflowCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(51, 65, 85, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  listAvatarOverflowText: {
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
  },
  listEmptyRoomHint: {
    color: '#94A3B8',
    fontSize: 11,
    fontWeight: '600',
  },
  listCardRightCol: {
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    minHeight: 74,
    marginLeft: 8,
    paddingVertical: 2,
  },
  listRightCrownBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#FEF3C7',
    justifyContent: 'center',
    alignItems: 'center',
  },
  listRightLockBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#EDE9FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  listEqualizerGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  equalizerBars: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 2,
    height: 13,
  },
  equalizerBar: {
    width: 2.6,
    borderRadius: 1.5,
    backgroundColor: '#F59E0B',
  },
  equalizerBarMuted: {
    backgroundColor: '#CBD5E1',
  },
  listOnlineCountText: {
    color: '#64748B',
    fontSize: 13,
    fontWeight: '700',
  },
  cardCoverImg: {
    ...StyleSheet.absoluteFillObject,
    width: '100%',
    height: '100%',
  },
  onlineDotOverlay: {
    position: 'absolute',
    top: 9,
    left: 9,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  officialCardBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(109, 40, 217, 0.88)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  officialCardBadgeText: {
    color: '#FEF08A',
    fontSize: 9.5,
    fontWeight: '800',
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
    paddingHorizontal: 10,
    paddingBottom: 8,
    paddingTop: 18,
  },
  roomStatusTitle: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 4,
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  flagIconText: {
    fontSize: 14,
  },
  listenersGroup: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  listenerValText: {
    color: '#FFFFFF',
    fontSize: 11.5,
    fontWeight: '800',
    textShadowColor: 'rgba(0, 0, 0, 0.8)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },

  // Empty State Card
  emptyStateCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 32,
    paddingHorizontal: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.92)',
    marginHorizontal: 14,
    marginBottom: 12,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(221, 214, 254, 0.9)',
    elevation: 2,
  },
  emptyStateTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#1E293B',
    marginTop: 4,
    textAlign: 'center',
  },
  emptyStateSub: {
    fontSize: 12.5,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  emptyPrimaryBtn: {
    backgroundColor: '#7C3AED',
    borderRadius: 14,
    paddingHorizontal: 18,
    paddingVertical: 10,
    elevation: 2,
  },
  emptySecondaryBtn: {
    backgroundColor: '#EDE9FE',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },

  // Bottom Promo Banner (Greedy King)
  bottomPromoContainer: {
    marginHorizontal: 14,
    marginTop: 2,
    marginBottom: 10,
  },
  bottomPromoCard: {
    height: 92,
    borderRadius: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.45)',
    elevation: 4,
    shadowColor: '#581C87',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
  },
  bottomPromoLeft: {
    flex: 1,
    marginRight: 12,
  },
  bottomPromoTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 3,
  },
  bottomPromoTagText: {
    color: '#FDE047',
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  bottomPromoTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
  },
  bottomPromoSub: {
    color: '#E9D5FF',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  bottomPromoCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    elevation: 2,
  },
  bottomPromoCtaText: {
    color: '#451A03',
    fontSize: 13,
    fontWeight: '900',
  },
  bottomPromoDotsRow: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: 5,
    marginTop: 7,
  },
  bottomPromoDot: {
    width: 6,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(139, 92, 246, 0.35)',
  },
  bottomPromoDotActive: {
    width: 16,
    backgroundColor: '#7C3AED',
  },
  mineCategorySubtitle: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '600',
    marginBottom: 12,
  },
  mineCategoriesGrid: {
    gap: 10,
  },
  mineCategoryItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    gap: 12,
  },
  mineCategoryIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mineCategoryName: {
    fontSize: 15,
    fontWeight: '800',
    color: '#0F172A',
  },
  mineCategoryDesc: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  mineCustomizeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 14,
    paddingVertical: 11,
    borderRadius: 14,
    backgroundColor: '#EDE9FE',
  },
  mineCustomizeText: {
    color: '#6D28D9',
    fontSize: 13,
    fontWeight: '800',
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
    gap: 9,
    paddingHorizontal: 14,
    paddingTop: 2,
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
