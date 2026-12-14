import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  Linking,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { API_BASE_URL, apiPublic } from '../../utils/apiUtil';
import YaroCoinIcon from '../YaroCoinIcon';
import { formatCompactBalance } from '../../utils/numberUtil';

const LIVE_EVENTS_URL = 'https://api.yaroapp.in/api/public/events';
const CACHE_KEY = 'adminPublishedEventsCache:v1';
const PILL_WIDTH = 94;
const PILL_HEIGHT = 28;
const DEFAULT_BANNER_WIDTH = Dimensions.get('window').width - 32;

export const normalizeEventImageUrl = (raw) => {
  if (!raw || typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('http://')) return trimmed.replace(/^http:\/\//, 'https://');
  if (trimmed.startsWith('https://') || trimmed.startsWith('data:image')) return trimmed;
  return `${API_BASE_URL.replace(/\/api\/?$/, '')}${trimmed.startsWith('/') ? '' : '/'}${trimmed}`;
};

export const normalizePublishedEvent = (item, index = 0) => {
  if (!item || typeof item !== 'object') return null;
  if (item.isHidden === true) return null;
  const image = normalizeEventImageUrl(item.imageUrl || item.image || '');
  const roomImage = normalizeEventImageUrl(item.roomImageUrl || item.roomImage || item.imageUrl || item.image || '');
  return {
    ...item,
    id: String(item._id || item.id || `event-${index}`),
    _id: String(item._id || item.id || `event-${index}`),
    title: String(item.title || 'Event').trim(),
    description: String(item.description || '').trim(),
    eventType: String(item.eventType || 'standard').toLowerCase(),
    image,
    imageUrl: image,
    roomImage,
    roomImageUrl: roomImage,
    isHidden: Boolean(item.isHidden),
    topRewards: Array.isArray(item.topRewards) ? item.topRewards : [],
    actionUrl: String(item.actionUrl || '').trim(),
    rewardCoins: Number(item.rewardCoins || 0),
  };
};

export function usePublishedEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const fetchIdRef = useRef(0);

  const fetchEvents = useCallback(async () => {
    const requestId = ++fetchIdRef.current;
    try {
      const endpoints = __DEV__
        ? [LIVE_EVENTS_URL, '/public/events']
        : ['/public/events'];
      let response = null;
      for (const endpoint of endpoints) {
        try {
          response = await apiPublic.get(endpoint);
          break;
        } catch (_) {}
      }
      if (!response || requestId !== fetchIdRef.current) return;

      const payload = response.data?.data;
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.events)
          ? payload.events
          : [];
      const normalized = list.map(normalizePublishedEvent).filter(Boolean);
      setEvents(normalized);

      const cacheable = normalized.filter((e) => !e.image.startsWith('data:'));
      if (cacheable.length) {
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(cacheable)).catch(() => {});
      } else {
        AsyncStorage.removeItem(CACHE_KEY).catch(() => {});
      }
    } catch (_) {
      try {
        const cached = JSON.parse((await AsyncStorage.getItem(CACHE_KEY)) || '[]');
        if (requestId === fetchIdRef.current && Array.isArray(cached)) {
          setEvents(cached.map(normalizePublishedEvent).filter(Boolean));
        }
      } catch (_) {}
    } finally {
      if (requestId === fetchIdRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchEvents();
    const timer = setInterval(fetchEvents, 60_000);
    return () => clearInterval(timer);
  }, [fetchEvents]);

  return { events, loading, refetch: fetchEvents };
}

export default function EventBannerSlider({
  variant = 'banner', // 'pill' | 'banner'
  cardWidth,
  onPressEvent,
  style,
}) {
  const navigation = useNavigation();
  const { events } = usePublishedEvents();
  const listRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const activeIndexRef = useRef(0);
  const slidesRef = useRef([]);

  const imageEvents = events.filter((ev) => Boolean(ev.image));
  const slides = variant === 'pill' ? imageEvents : (imageEvents.length > 0 ? imageEvents : events);

  useEffect(() => {
    slidesRef.current = slides;
    if (activeIndexRef.current >= slides.length) {
      activeIndexRef.current = 0;
      setActiveIndex(0);
    }
  }, [slides]);

  // Auto-slide like AdminBannerCarousel whenever more than 1 event exists
  useEffect(() => {
    if (slides.length <= 1) return undefined;
    const interval = setInterval(() => {
      const list = slidesRef.current;
      if (list.length <= 1) return;
      const nextIndex = (activeIndexRef.current + 1) % list.length;
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);
      try {
        listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
      } catch (_) {}
    }, variant === 'pill' ? 4000 : 4500);
    return () => clearInterval(interval);
  }, [slides.length, variant]);

  const handlePress = async (item) => {
    if (onPressEvent) {
      onPressEvent(item);
      return;
    }
    if (item?.eventType === 'winter') {
      try {
        navigation.navigate('WinterEvent', { eventType: 'winter' });
        return;
      } catch (_) {}
    }
    if (item?.eventType === 'christmas') {
      try {
        navigation.navigate('ChristmasEvent', { eventType: 'christmas' });
        return;
      } catch (_) {}
    }
    const action = item?.actionUrl || '';
    if (action.startsWith('http://') || action.startsWith('https://')) {
      try {
        await Linking.openURL(action);
      } catch (_) {}
      return;
    }
    if (action) {
      try {
        navigation.navigate(action);
        return;
      } catch (_) {}
    }
    try {
      navigation.navigate('EventScreen');
    } catch (_) {}
  };

  // Compact VoiceRoom sub-header Event pill (next to Fan Club)
  if (variant === 'pill') {
    if (slides.length === 0) {
      return (
        <TouchableOpacity
          style={[styles.fallbackPill, style]}
          activeOpacity={0.8}
          onPress={() => handlePress(null)}
          accessibilityRole="button"
          accessibilityLabel="Event"
        >
          <MaterialCommunityIcons name="calendar-star" size={12} color="#FDE047" style={{ marginRight: 4 }} />
          <Text style={styles.fallbackPillText}>Event</Text>
        </TouchableOpacity>
      );
    }

    return (
      <View style={[styles.pillContainer, style]}>
        <FlatList
          ref={listRef}
          data={slides}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          snapToInterval={PILL_WIDTH}
          decelerationRate="fast"
          disableIntervalMomentum
          keyExtractor={(item) => item.id}
          getItemLayout={(_, index) => ({ length: PILL_WIDTH, offset: PILL_WIDTH * index, index })}
          onScrollToIndexFailed={() => {}}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / PILL_WIDTH);
            const bounded = Math.max(0, Math.min(idx, slides.length - 1));
            activeIndexRef.current = bounded;
            setActiveIndex(bounded);
          }}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.pillSlide}
              activeOpacity={0.88}
              onPress={() => handlePress(item)}
              accessibilityRole="button"
              accessibilityLabel={item.title || 'Event'}
            >
              <Image source={{ uri: item.image }} style={styles.pillImage} resizeMode="cover" />
            </TouchableOpacity>
          )}
        />
        {slides.length > 1 ? (
          <View style={styles.pillDots} pointerEvents="none">
            {slides.map((item, idx) => (
              <View
                key={item.id}
                style={[styles.pillDot, activeIndex === idx && styles.pillDotActive]}
              />
            ))}
          </View>
        ) : null}
      </View>
    );
  }

  // Full-width Banner Carousel (identical sliding behavior to AdminBannerCarousel)
  if (slides.length === 0) return null;

  const width = cardWidth || DEFAULT_BANNER_WIDTH;

  return (
    <View style={[styles.bannerContainer, style]}>
      <FlatList
        ref={listRef}
        data={slides}
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={width}
        decelerationRate="fast"
        disableIntervalMomentum
        keyExtractor={(item) => item.id}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        onScrollToIndexFailed={() => {}}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / width);
          const bounded = Math.max(0, Math.min(idx, slides.length - 1));
          activeIndexRef.current = bounded;
          setActiveIndex(bounded);
        }}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={[styles.bannerCard, { width }]}
            activeOpacity={0.9}
            onPress={() => handlePress(item)}
            accessibilityRole="button"
            accessibilityLabel={item.title || 'Event banner'}
          >
            {item.image ? (
              <Image source={{ uri: item.image }} style={styles.bannerImage} resizeMode="cover" />
            ) : (
              <LinearGradient
                colors={['#7C3AED', '#DB2777']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={StyleSheet.absoluteFillObject}
              />
            )}
            <LinearGradient
              colors={['transparent', 'rgba(15, 10, 34, 0.15)', 'rgba(15, 10, 34, 0.85)']}
              locations={[0, 0.45, 1]}
              style={StyleSheet.absoluteFillObject}
            />
            {item.rewardCoins > 0 ? (
              <View style={[styles.rewardBadge, { flexDirection: 'row', alignItems: 'center', gap: 4 }]}>
                <YaroCoinIcon size={13} />
                <Text style={styles.rewardBadgeText}>{formatCompactBalance(item.rewardCoins)}</Text>
              </View>
            ) : null}
            <View style={styles.bannerTextWrap}>
              <Text style={styles.bannerTitle} numberOfLines={1}>{item.title}</Text>
              {item.description && item.description !== item.title ? (
                <Text style={styles.bannerDesc} numberOfLines={1}>{item.description}</Text>
              ) : null}
            </View>
          </TouchableOpacity>
        )}
      />
      {slides.length > 1 ? (
        <View style={styles.dotsRow}>
          {slides.map((item, idx) => (
            <TouchableOpacity
              key={item.id}
              onPress={() => {
                activeIndexRef.current = idx;
                setActiveIndex(idx);
                try {
                  listRef.current?.scrollToIndex({ index: idx, animated: true });
                } catch (_) {}
              }}
              style={[styles.dot, activeIndex === idx && styles.activeDot]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(120, 53, 15, 0.55)',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.4)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 14,
  },
  fallbackPillText: {
    color: '#FEF3C7',
    fontSize: 11,
    fontWeight: '700',
  },
  pillContainer: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(251, 191, 36, 0.6)',
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
  },
  pillSlide: {
    width: PILL_WIDTH,
    height: PILL_HEIGHT,
  },
  pillImage: {
    width: '100%',
    height: '100%',
  },
  pillDots: {
    position: 'absolute',
    bottom: 2,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 3,
  },
  pillDot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  pillDotActive: {
    width: 9,
    backgroundColor: '#FDE047',
  },
  bannerContainer: {
    marginBottom: 14,
  },
  bannerCard: {
    height: 128,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#1E293B',
  },
  bannerImage: {
    width: '100%',
    height: '100%',
  },
  rewardBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderColor: 'rgba(251, 191, 36, 0.6)',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  rewardBadgeText: {
    color: '#FDE047',
    fontSize: 11,
    fontWeight: '800',
  },
  bannerTextWrap: {
    position: 'absolute',
    left: 12,
    right: 12,
    bottom: 10,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  bannerDesc: {
    color: '#E2E8F0',
    fontSize: 11,
    marginTop: 2,
  },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 7,
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.32)',
  },
  activeDot: {
    width: 18,
    backgroundColor: '#F59E0B',
  },
});
