import React, { useState, useCallback, useContext, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  FlatList,
  ScrollView,
  Image,
  StyleSheet,
  useWindowDimensions,
  RefreshControl,
  ActivityIndicator,
  TextInput,
  Linking,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import { apiUtil } from '../../utils/apiUtil';
import {
  getAppTopSafeInset,
  getTabScreenBottomPadding,
} from '../../utils/safeAreaUtils';
import { getUserAvatar } from '../../utils/avatarUtil';
import CountryPickerModal from '../../components/party/CountryPickerModal';
import { countries } from '../../constants/countries';
import { AuthContext } from '../../context/AuthProvider';
import RoomLockModal from '../../components/room/RoomLockModal';
import { readLocalReadCache, writeLocalReadCache } from '../../utils/localReadCache';
import { getAdaptiveRuntimeState, useAdaptiveSelector } from '../../performance/adaptiveRuntime';

const selectNetworkProfile = runtime => runtime.networkProfile;
const removeSensitiveCacheFields = value => {
  if (Array.isArray(value)) return value.map(removeSensitiveCacheFields);
  if (!value || typeof value !== 'object') return value;
  const privateKeys = new Set([
    'pin', 'password', 'token', 'accessToken', 'refreshToken', 'coins', 'diamonds', 'beans',
    'walletBalance', 'sellerCoins', 'withdrawableBeans', 'transactions', 'paymentDetails',
    'phone', 'phoneNumber', 'email', 'deviceId', 'privateData',
  ]);
  return Object.entries(value).reduce((safe, [key, item]) => {
    if (!privateKeys.has(key)) safe[key] = removeSensitiveCacheFields(item);
    return safe;
  }, {});
};

const POPULAR_COUNTRY_CHIPS = [
  { id: 'all', name: '', label: 'All', flag: '🔥' },
  { id: 'in', name: 'India', label: 'India', flag: '🇮🇳' },
  { id: 'pk', name: 'Pakistan', label: 'Pakistan', flag: '🇵🇰' },
  { id: 'bd', name: 'Bangladesh', label: 'Bangladesh', flag: '🇧🇩' },
  { id: 'ae', name: 'United Arab Emirates', label: 'UAE', flag: '🇦🇪' },
  { id: 'sa', name: 'Saudi Arabia', label: 'Saudi', flag: '🇸🇦' },
  { id: 'us', name: 'United States', label: 'USA', flag: '🇺🇸' },
  { id: 'gb', name: 'United Kingdom', label: 'UK', flag: '🇬🇧' },
  { id: 'more', name: 'MORE', label: 'More 🌐', flag: '🌐' },
];

export default function LiveListScreen({ navigation }) {
  const { user } = useContext(AuthContext);
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState('Live');
  const [selectedCountry, setSelectedCountry] = useState('');
  const [countryPickerVisible, setCountryPickerVisible] = useState(false);
  const [countrySearch, setCountrySearch] = useState('');
  const [rooms, setRooms] = useState([]);
  const [banners, setBanners] = useState([]);
  const [hasLoadedRooms, setHasLoadedRooms] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectedLockedRoom, setSelectedLockedRoom] = useState(null);
  const [lockModalVisible, setLockModalVisible] = useState(false);
  const roomsRef = useRef([]);
  const warmedRoomCacheRef = useRef(new Set());
  const networkProfile = useAdaptiveSelector(selectNetworkProfile);
  useEffect(() => { roomsRef.current = rooms; }, [rooms]);

  const handleRoomPress = useCallback((room) => {
    const isHost = String(room.host?._id || room.host?.userId || room.host) === String(user?._id || user?.userId || user?.id);
    if (room.isPrivate && !isHost) {
      setSelectedLockedRoom(room);
      setLockModalVisible(true);
      return;
    }
    navigation.navigate('LiveStream', {
      roomId: room._id,
      room,
    });
  }, [navigation, user]);

  const handleUnlockSuccess = useCallback((pin) => {
    if (!selectedLockedRoom) return;
    const targetRoom = selectedLockedRoom;
    setSelectedLockedRoom(null);
    setLockModalVisible(false);
    navigation.navigate('LiveStream', {
      roomId: targetRoom._id || targetRoom.id || targetRoom.roomId,
      room: targetRoom,
      pin,
    });
  }, [navigation, selectedLockedRoom]);
  const fetchRooms = useCallback(async () => {
    const cacheKey = `live-rooms:${selectedCountry || 'all'}`;
    if (!warmedRoomCacheRef.current.has(cacheKey)) {
      warmedRoomCacheRef.current.add(cacheKey);
      const cached = await readLocalReadCache(cacheKey);
      if (cached?.value) {
        const cachedRooms = Array.isArray(cached.value) ? cached.value : [];
        roomsRef.current = cachedRooms;
        setRooms(cachedRooms);
        setLoading(false);
      }
      if (!cached?.value) setHasLoadedRooms(true);
    }
    if (getAdaptiveRuntimeState().networkProfile === 'offline') {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const params = {};
      if (selectedCountry) params.country = selectedCountry;
      const res = await apiUtil.get('/live/rooms', { params });
      const nextRooms = Array.isArray(res.data?.data) ? res.data.data : [];
      roomsRef.current = nextRooms;
      setRooms(nextRooms);
      setHasLoadedRooms(true);
      const publicCache = nextRooms
        .filter(room => room && room.isPrivate !== true)
        .slice(0, 100)
        .map(removeSensitiveCacheFields);
      void writeLocalReadCache(cacheKey, publicCache, { ttlMs: 2 * 60 * 1000 });
      setError('');
    } catch (e) {
      setHasLoadedRooms(true);
      if (roomsRef.current.length === 0) {
        setError(e.response?.data?.message || 'Unable to load live rooms. Pull down to retry.');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedCountry]);
  const lastBannerFetchRef = React.useRef(0);
  const lastRoomFocusFetchRef = React.useRef(0);
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastRoomFocusFetchRef.current >= 10000) {
        lastRoomFocusFetchRef.current = now;
        fetchRooms();
      }
      if (now - lastBannerFetchRef.current >= 30000) {
        lastBannerFetchRef.current = now;
        apiUtil
          .get('/public/banners?placement=home')
          .then(res => {
            const payload = res.data?.data;
            setBanners(Array.isArray(payload) ? payload : payload?.banners || []);
          })
          .catch(() => {});
      }
      const timer = networkProfile === 'offline'
        ? null
        : setInterval(fetchRooms, ['poor', 'veryPoor'].includes(networkProfile) ? 60000 : 15000);
      return () => { if (timer) clearInterval(timer); };
    }, [fetchRooms, networkProfile]),
  );
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const selectedLower = selectedCountry ? selectedCountry.trim().toLowerCase() : '';
    const list = rooms.filter(room => {
      const matchesCategory =
        category === 'Live' ||
        category === 'New' ||
        room.category === category;
      const matchesSearch = !query || `${room.title} ${room.host?.name || ''}`
        .toLowerCase()
        .includes(query);
      const matchesCountry =
        !selectedLower ||
        String(room.country || room.host?.country || '')
          .trim()
          .toLowerCase() === selectedLower;
      return matchesCategory && matchesSearch && matchesCountry;
    });
    if (category === 'New') {
      return [...list].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }
    return list;
  }, [rooms, category, search, selectedCountry]);
  // Rows allow a full-width panel-managed banner after the first two live cards.
  const rows = useMemo(() => {
    const list = [];
    for (let i = 0; i < filtered.length; i += 2) {
      list.push({ id: filtered[i]._id, rooms: filtered.slice(i, i + 2) });
      if (i === 0 && banners[0]) list.push({ id: 'banner', banner: banners[0] });
    }
    return list;
  }, [filtered, banners]);
  const cardWidth = (width - 18) / 2;
  return (
    <View style={styles.screen}>
      <View
        style={[
          styles.header,
          { paddingTop: getAppTopSafeInset(insets.top) + 10 },
        ]}
      >
        <View style={styles.tabs}>
          {['Live', 'New', 'Beauty', 'PK'].map(item => (
            <TouchableOpacity
              key={item}
              onPress={() => setCategory(item)}
              style={styles.tab}
            >
              <Text
                style={[styles.tabText, item === category && styles.active]}
              >
                {item}
              </Text>
              {item === category && <View style={styles.underline} />}
            </TouchableOpacity>
          ))}
        </View>
        <TouchableOpacity
          accessibilityLabel="Rankings"
          onPress={() => navigation.navigate('Ranking')}
        >
          <Icon name="trophy" size={26} color="#F9C400" />
        </TouchableOpacity>
        <TouchableOpacity
          accessibilityLabel="Search live rooms"
          onPress={() => setSearchOpen(!searchOpen)}
        >
          <Icon name="search-outline" size={27} color="#111" />
        </TouchableOpacity>
      </View>
      {searchOpen && (
        <TextInput
          autoFocus
          style={styles.search}
          value={search}
          onChangeText={setSearch}
          placeholder="Search live rooms or hosts"
          placeholderTextColor="#94A3B8"
        />
      )}
      {/* Country Filter Chips Row */}
      <View style={styles.countryBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.countryScroll}
        >
          {POPULAR_COUNTRY_CHIPS.map(chip => {
            const isSelected =
              chip.id === 'more'
                ? false
                : (!selectedCountry && !chip.name) ||
                  (selectedCountry &&
                    chip.name &&
                    selectedCountry.toLowerCase() === chip.name.toLowerCase());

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
                  styles.countryChip,
                  isSelected && styles.countryChipActive,
                ]}
              >
                {Boolean(chip.flag) && (
                  <Text style={styles.countryFlag}>{chip.flag}</Text>
                )}
                <Text
                  style={[
                    styles.countryLabel,
                    isSelected && styles.countryLabelActive,
                  ]}
                >
                  {chip.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </View>
      {loading && !hasLoadedRooms ? (
        <ActivityIndicator style={{ marginTop: 60 }} color="#E11D48" />
      ) : (
        <FlatList
          data={rows}
          keyExtractor={item => item.id}
          removeClippedSubviews={true}
          maxToRenderPerBatch={6}
          windowSize={5}
          initialNumToRender={6}
          contentContainerStyle={{
            paddingTop: 6,
            paddingBottom: getTabScreenBottomPadding(insets.bottom) + 20,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                fetchRooms();
              }}
              tintColor="#E11D48"
            />
          }
          ListHeaderComponent={
            error ? (
              <Text accessibilityRole="alert" style={styles.error}>
                {error}
              </Text>
            ) : null
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Icon name="videocam-outline" size={46} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>Be the first to go live</Text>
              <Text style={styles.emptyText}>
                Start your live room from the centre tab.
              </Text>
              <TouchableOpacity
                style={styles.create}
                onPress={() => navigation.navigate('CreateLive')}
              >
                <Text style={{ color: '#FFF', fontWeight: '700' }}>
                  Create Live Room
                </Text>
              </TouchableOpacity>
            </View>
          }
          renderItem={({ item }) =>
            item.banner ? (
              <TouchableOpacity
                activeOpacity={0.9}
                onPress={() => {
                  const url =
                    item.banner.linkUrl ||
                    item.banner.redirectUrl ||
                    item.banner.link;
                  if (/^https?:\/\//i.test(url || ''))
                    Linking.openURL(url).catch(() => {});
                }}
              >
                <Image
                  source={{ uri: item.banner.image || item.banner.imageUrl }}
                  style={styles.banner}
                  resizeMethod="resize"
                  fadeDuration={0}
                />
              </TouchableOpacity>
            ) : (
              <View style={styles.row}>
                {item.rooms.map(room => (
                  <TouchableOpacity
                    key={room._id}
                    style={[
                      styles.card,
                      { width: cardWidth, height: cardWidth * 1.48 },
                    ]}
                    onPress={() => handleRoomPress(room)}
                  >
                    <Image
                      source={getUserAvatar(
                        room.coverImage || room.host?.image,
                      )}
                      style={StyleSheet.absoluteFill}
                      resizeMode="cover"
                      resizeMethod="resize"
                      fadeDuration={0}
                    />
                    <LinearGradient
                      colors={['transparent', '#0009']}
                      style={styles.shade}
                    />
                    <View style={styles.live}>
                      <Text style={styles.liveText}>LIVE</Text>
                    </View>
                    {Boolean(room.isPrivate) && (
                      <View style={styles.lockBadge}>
                        <Icon name="lock-closed" size={10} color="#FFF" />
                        <Text style={styles.lockBadgeText}>PIN</Text>
                      </View>
                    )}
                    <View style={styles.viewers}>
                      <Icon name="eye" size={11} color="#FFF" />
                      <Text style={styles.liveText}>
                        {room.viewerCount || 0}
                      </Text>
                    </View>
                    <View style={styles.host}>
                      <Image
                        source={getUserAvatar(room.host)}
                        style={styles.avatar}
                        resizeMethod="resize"
                        fadeDuration={0}
                      />
                      <View style={{ flex: 1 }}>
                        <Text style={styles.name} numberOfLines={1}>
                          {room.host?.name || 'Live host'}
                        </Text>
                        <Text style={styles.roomTitle} numberOfLines={1}>
                          {room.title}
                        </Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                ))}
              </View>
            )
          }
        />
      )}
      <CountryPickerModal
        visible={countryPickerVisible}
        onClose={() => setCountryPickerVisible(false)}
        bottomPadding={insets.bottom}
        countries={countries}
        search={countrySearch}
        onSearchChange={setCountrySearch}
        selectedCountry={selectedCountry}
        onSelectCountry={c => {
          setSelectedCountry(c);
          setCountryPickerVisible(false);
        }}
        onSelectAll={() => {
          setSelectedCountry('');
          setCountryPickerVisible(false);
        }}
      />
      <RoomLockModal
        visible={lockModalVisible}
        mode="enter_pin"
        isLive={true}
        title="Private Live"
        roomId={selectedLockedRoom?._id || selectedLockedRoom?.id || selectedLockedRoom?.roomId || selectedLockedRoom?.channelName}
        onClose={() => {
          setLockModalVisible(false);
          setSelectedLockedRoom(null);
        }}
        onSuccess={handleUnlockSuccess}
      />
    </View>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 17,
    paddingBottom: 20,
    gap: 20,
  },
  tabs: { flexDirection: 'row', flex: 1, gap: 20 },
  tab: { position: 'relative' },
  tabText: { fontSize: 17, fontWeight: '800', color: '#111' },
  active: { color: '#111' },
  underline: {
    height: 3,
    width: 20,
    borderRadius: 3,
    backgroundColor: '#E11D48',
    alignSelf: 'center',
    marginTop: 4,
  },
  countryBar: {
    paddingVertical: 8,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  countryScroll: {
    paddingHorizontal: 14,
    gap: 8,
    alignItems: 'center',
  },
  countryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  countryChipActive: {
    backgroundColor: '#FFF1F2',
    borderColor: '#E11D48',
  },
  countryFlag: {
    fontSize: 14,
    marginRight: 5,
  },
  countryLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#64748B',
  },
  countryLabelActive: {
    color: '#E11D48',
    fontWeight: '800',
  },
  search: {
    marginHorizontal: 16,
    marginBottom: 14,
    backgroundColor: '#F1F5F9',
    padding: 12,
    borderRadius: 12,
    color: '#111',
  },
  row: { flexDirection: 'row', gap: 6, paddingHorizontal: 6 },
  card: { overflow: 'hidden', marginBottom: 6, backgroundColor: '#334155' },
  shade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: '35%' },
  host: {
    position: 'absolute',
    bottom: 12,
    left: 9,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  avatar: { width: 26, height: 26, borderRadius: 13 },
  name: { color: '#FFF', fontWeight: '800', fontSize: 16 },
  roomTitle: { color: '#E2E8F0', fontSize: 10, marginTop: 2 },
  live: {
    position: 'absolute',
    top: 9,
    left: 8,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: '#E11D48',
  },
  liveText: { color: '#FFF', fontWeight: '800', fontSize: 9 },
  lockBadge: {
    position: 'absolute',
    top: 9,
    right: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 5,
    backgroundColor: '#9333EA',
  },
  lockBadgeText: { color: '#FFF', fontWeight: '800', fontSize: 9 },
  viewers: {
    position: 'absolute',
    top: 9,
    right: 8,
    backgroundColor: '#0006',
    borderRadius: 8,
    padding: 4,
    gap: 4,
    flexDirection: 'row',
    alignItems: 'center',
  },
  banner: {
    width: '100%',
    height: 110,
    marginVertical: 8,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
  },
  empty: { alignItems: 'center', padding: 48, paddingTop: 90 },
  emptyTitle: {
    fontSize: 21,
    fontWeight: '800',
    color: '#0F172A',
    marginTop: 20,
  },
  emptyText: { color: '#64748B', textAlign: 'center', marginTop: 9 },
  create: {
    backgroundColor: '#E11D48',
    padding: 15,
    borderRadius: 15,
    marginTop: 22,
  },
  error: { color: '#DC2626', padding: 18 },
});
