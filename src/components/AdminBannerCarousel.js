import { isBannerForPlacement } from '../utils/bannerPlacement';
import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { API_BASE_URL, apiPublic, apiUtil } from '../utils/apiUtil';
import { AuthContext } from '../context/AuthProvider';
import { useVoiceRoom } from '../context/VoiceRoomContext';

const LIVE_BANNERS_URL = 'https://api.yaroapp.in/api/public/banners';

const normalizeBanner = (item, index) => {
  const rawImage = item?.imageUrl || item?.image || item?.url;
  if (!rawImage || typeof rawImage !== 'string') return null;
  const image = rawImage.startsWith('http://')
    ? rawImage.replace(/^http:\/\//, 'https://')
    : rawImage.startsWith('https://') || rawImage.startsWith('data:image')
      ? rawImage
      : `${API_BASE_URL.replace(/\/api\/?$/, '')}${rawImage.startsWith('/') ? '' : '/'}${rawImage}`;
  return { ...item, id: String(item?._id || item?.id || `banner-${index}`), image };
};

export default function AdminBannerCarousel({
  placement,
  refreshTrigger = 0,
  compactHero = false,
  showDots = true,
}) {
  const navigation = useNavigation();
  const { user } = useContext(AuthContext) || {};
  const { enterRoom } = useVoiceRoom ? useVoiceRoom() : { enterRoom: () => {} };
  const listRef = useRef(null);
  const [banners, setBanners] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);
  const fetchId = useRef(0);
  const lastFetchedAtRef = useRef(0);
  const bannersRef = useRef([]);
  const rawIndexRef = useRef(0);
  const resetTimerRef = useRef(null);
  const cacheKey = `adminBannersCache:${placement}`;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const safeWidth = Math.max(300, windowWidth || 360);
  const horizontalMargin = compactHero ? (safeWidth < 365 ? 10 : safeWidth >= 600 ? 20 : 14) : 16;
  const slideWidth = Math.max(240, safeWidth - horizontalMargin * 2);
  const cardHeight = compactHero
    ? Math.round(Math.min(Math.max(slideWidth * 0.27, windowHeight < 710 ? 84 : 94), 132))
    : Math.round(Math.min(Math.max(slideWidth * 0.36, 118), 172));

  const carouselData = React.useMemo(() => {
    if (banners.length <= 1) return banners;
    return [...banners, { ...banners[0], id: `${banners[0].id}__loop_clone`, __isLoopClone: true }];
  }, [banners]);

  useEffect(() => { bannersRef.current = banners; }, [banners]);

  useEffect(() => () => {
    if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
  }, []);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(cacheKey)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0 && bannersRef.current.length === 0) {
          const valid = parsed.filter((item) => isBannerForPlacement(item, placement)).map(normalizeBanner).filter(Boolean);
          if (valid.length > 0) setBanners(valid);
        }
      })
      .catch(() => {});
    return () => { active = false; };
  }, [cacheKey, placement]);

  const fetchBanners = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && bannersRef.current.length > 0 && now - lastFetchedAtRef.current < 15000) {
      return;
    }
    const requestId = ++fetchId.current;
    try {
      const endpoints = __DEV__
        ? [LIVE_BANNERS_URL, '/public/banners']
        : ['/public/banners', LIVE_BANNERS_URL];
      let response = null;
      let lastError = null;
      for (const endpoint of endpoints) {
        try {
          response = await apiPublic.get(endpoint, {
            params: { placement, _t: Date.now() },
          });
          if (response?.data) break;
        } catch (error) {
          lastError = error;
        }
      }
      if (!response) throw lastError || new Error('Banner service unavailable');
      if (requestId !== fetchId.current) return;

      const payload = response.data?.data;
      const items = Array.isArray(payload) ? payload : (payload?.banners || response.data?.banners || []);
      if (!Array.isArray(items)) return;

      lastFetchedAtRef.current = Date.now();
      const selected = items
        .filter(item => isBannerForPlacement(item, placement))
        .map(normalizeBanner)
        .filter(Boolean);

      if (selected.length > 0) {
        const sameList =
          bannersRef.current.length === selected.length &&
          bannersRef.current.every((b, idx) => b.id === selected[idx].id && b.image === selected[idx].image);
        if (!sameList) {
          setBanners(selected);
          setActiveIndex(0);
          rawIndexRef.current = 0;
          try { listRef.current?.scrollToOffset({ offset: 0, animated: false }); } catch (_) {}
        }
        const cacheable = selected.filter(item => !item.image.startsWith('data:'));
        await AsyncStorage.setItem(cacheKey, JSON.stringify(cacheable));
      } else if (response.status === 200) {
        setBanners([]);
        await AsyncStorage.removeItem(cacheKey);
      }
    } catch (error) {
      console.log(`[BANNERS:${placement}] Fetch failed:`, error?.message || error);
      if (bannersRef.current.length === 0) {
        try {
          const cached = JSON.parse(await AsyncStorage.getItem(cacheKey) || '[]');
          if (fetchId.current === requestId && Array.isArray(cached) && cached.length > 0) {
            setBanners(cached.filter(item => isBannerForPlacement(item, placement)));
          }
        } catch (_) {}
      }
    }
  }, [cacheKey, placement]);

  useFocusEffect(useCallback(() => {
    fetchBanners(bannersRef.current.length === 0);
    const refreshInterval = setInterval(() => fetchBanners(true), 60_000);
    const slideInterval = setInterval(() => {
      const currentBanners = bannersRef.current;
      if (currentBanners.length <= 1) return;
      const nextRaw = rawIndexRef.current + 1;
      rawIndexRef.current = nextRaw;
      setActiveIndex(nextRaw >= currentBanners.length ? 0 : nextRaw);
      try {
        listRef.current?.scrollToIndex({ index: nextRaw, animated: true });
      } catch (_) {}
      if (nextRaw >= currentBanners.length) {
        if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
        resetTimerRef.current = setTimeout(() => {
          rawIndexRef.current = 0;
          try {
            listRef.current?.scrollToOffset({ offset: 0, animated: false });
          } catch (_) {}
        }, 420);
      }
    }, 4_500);
    return () => {
      clearInterval(refreshInterval);
      clearInterval(slideInterval);
      if (resetTimerRef.current) clearTimeout(resetTimerRef.current);
    };
  }, [fetchBanners]));

  useEffect(() => {
    if (refreshTrigger > 0) {
      fetchBanners(true);
    }
  }, [refreshTrigger, fetchBanners]);

  const openBanner = async (banner) => {
    // Check if banner is for Customer Support / Help & Support / Official Room 1000000086
    const checkStr = `${banner?.title || ''} ${banner?.name || ''} ${banner?.targetScreen || ''} ${banner?.link || ''} ${banner?.linkUrl || ''}`.toLowerCase();
    const isSupportBanner = 
      checkStr.includes('help') || 
      checkStr.includes('support') || 
      checkStr.includes('1000000086') || 
      checkStr.includes('official') ||
      banner?.targetScreen === 'HelpAndSupport';

    if (isSupportBanner) {
      const officialRoom = {
        id: '1000000086',
        roomId: '1000000086',
        channelName: '1000000086',
        title: '🎧 Official Help & Support',
        hostName: 'Yaro Official Support',
        hostId: '1000000086',
        category: 'Support',
        mode: 'Public',
        seatCount: 8,
        onlineCount: '1',
        isSelfHost: false,
      };

      try {
        const res = await apiUtil.get('/family/support-room', { suppressGlobalError: true });
        const serverRoom = res?.data?.data?.room;
        const targetRoom = serverRoom
          ? { ...officialRoom, ...serverRoom, id: '1000000086', roomId: '1000000086', channelName: '1000000086' }
          : officialRoom;

        if (enterRoom) {
          enterRoom(targetRoom, false, targetRoom.seatCount || 8, user);
        }
        navigation.navigate('VoiceRoom', { room: targetRoom });
      } catch (_) {
        if (enterRoom) {
          enterRoom(officialRoom, false, 8, user);
        }
        navigation.navigate('VoiceRoom', { room: officialRoom });
      }
      return;
    }

    const type = String(banner?.targetType || '').toLowerCase();
    const url = banner?.linkUrl || banner?.link;
    if (type === 'external' && url) {
      try { await Linking.openURL(url); } catch (error) { console.log('Could not open banner URL:', error?.message); }
      return;
    }
    const screen = type === 'internal' ? banner?.targetScreen : (banner?.targetScreen || banner?.link);
    if (screen) {
      try { navigation.navigate(screen); } catch (error) { console.log('Could not open banner screen:', error?.message); }
    }
  };

  if (!banners.length) return null;

  return (
    <View
      style={[
        styles.container,
        compactHero && styles.compactHeroContainer,
        { marginHorizontal: horizontalMargin },
      ]}
    >
      <FlatList
        ref={listRef}
        data={carouselData}
        horizontal
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={3}
        removeClippedSubviews={true}
        showsHorizontalScrollIndicator={false}
        snapToInterval={slideWidth}
        decelerationRate="fast"
        disableIntervalMomentum
        keyExtractor={item => item.id}
        getItemLayout={(_, index) => ({ length: slideWidth, offset: slideWidth * index, index })}
        onMomentumScrollEnd={(event) => {
          const nextRaw = Math.round(event.nativeEvent.contentOffset.x / slideWidth);
          if (banners.length > 1 && nextRaw >= banners.length) {
            rawIndexRef.current = 0;
            setActiveIndex(0);
            try { listRef.current?.scrollToOffset({ offset: 0, animated: false }); } catch (_) {}
            return;
          }
          const boundedIndex = Math.max(0, Math.min(nextRaw, banners.length - 1));
          rawIndexRef.current = boundedIndex;
          setActiveIndex(boundedIndex);
        }}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[
              styles.card,
              compactHero && styles.compactHeroCard,
              { width: slideWidth, height: cardHeight },
            ]}
            activeOpacity={0.9}
            onPress={() => openBanner(item)}
            accessibilityRole="button"
            accessibilityLabel={item.title || 'Promotion banner'}
          >
            <Image
              source={{ uri: item.image, cache: 'force-cache' }}
              style={styles.image}
              resizeMode="cover"
              resizeMethod="resize"
              fadeDuration={0}
            />
            {(!compactHero || !item.image) && (
              <LinearGradient
                colors={['transparent', 'rgba(15, 10, 34, 0.14)', 'rgba(15, 10, 34, 0.82)']}
                locations={[0, 0.42, 1]}
                style={StyleSheet.absoluteFillObject}
              />
            )}
            {item.title && !compactHero ? <Text style={styles.title} numberOfLines={2}>{item.title}</Text> : null}
          </TouchableOpacity>
        )}
      />
      {showDots && banners.length > 1 ? (
        <View style={styles.dots}>
          {banners.map((item, index) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => {
                rawIndexRef.current = index;
                listRef.current?.scrollToIndex({ index, animated: true });
                setActiveIndex(index);
              }}
              accessibilityRole="button"
              accessibilityLabel={`Show banner ${index + 1}`}
              style={[styles.dot, activeIndex === index && styles.activeDot]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginHorizontal: 16, marginTop: 8, marginBottom: 6 },
  compactHeroContainer: { marginHorizontal: 14, marginTop: 4, marginBottom: 8 },
  card: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#4C1D95',
  },
  compactHeroCard: {
    borderRadius: 16,
  },
  image: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  title: {
    position: 'absolute',
    left: 16,
    right: 16,
    bottom: 14,
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: '900',
    textShadowColor: 'rgba(0, 0, 0, 0.35)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 4,
  },
  dots: { flexDirection: 'row', alignSelf: 'center', gap: 6, paddingTop: 8 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(196, 181, 253, 0.5)' },
  activeDot: { width: 18, backgroundColor: '#6C5CE7' },
});
