import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Image,
  Linking,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';
import { usePublishedEvents } from './EventBannerSlider';

const CARD_WIDTH = 68;
const CARD_HEIGHT = 50;

export default function FloatingEventBannerWidget({
  roomId,
  onPressSupport,
  onPressEvent,
  onPressVolunteer,
  style,
}) {
  const navigation = useNavigation();
  const { events: publishedEvents } = usePublishedEvents();
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef(null);
  const activeIndexRef = useRef(0);
  const slidesRef = useRef([]);

  // Build slides: Volunteer + Management Panel App Events (with uploaded images!) + Room Support.
  // User-created RoomEvents stay strictly inside the Fan Club adjacent Event button (RoomEventModal).
  const slides = useMemo(() => {
    const items = [];

    // 1. Become the Event Volunteer permanent featured slide
    items.push({
      id: 'event-volunteer-featured',
      type: 'volunteer',
      title: 'Volunteer',
    });

    // 1b. Luxury Event Hub quick slides (Annual, Agency Battle, Gifter Glory, Weekly CP, Recharge, Lucky Draw)
    [
      { id: 'hub-annual', key: 'annual', title: 'Annual', sub: 'Reward', icon: '👑', colors: ['#7F1D1D', '#DC2626'] },
      { id: 'hub-battle', key: 'agency_battle', title: 'Agency', sub: 'Battle', icon: '⚔️', colors: ['#1E3A8A', '#2563EB'] },
      { id: 'hub-glory', key: 'gifter_glory', title: 'Gifter', sub: 'Glory 2026', icon: '🏆', colors: ['#78350F', '#D97706'] },
      { id: 'hub-cp', key: 'weekly_cp', title: 'Weekly', sub: 'CP Wheel', icon: '💝', colors: ['#581C87', '#DB2777'] },
      { id: 'hub-recharge', key: 'recharge', title: 'Recharge', sub: 'Draw', icon: '💰', colors: ['#991B1B', '#D97706'] },
      { id: 'hub-wheel', key: 'lucky_draw', title: 'Lucky', sub: 'Wheel', icon: '🎡', colors: ['#4C1D95', '#7C3AED'] },
    ].forEach((hub) => {
      items.push({
        id: hub.id,
        type: 'event_hub',
        hubKey: hub.key,
        title: hub.title,
        sub: hub.sub,
        icon: hub.icon,
        colors: hub.colors,
      });
    });

    // 2. All published Management/Admin Panel App Events (each slides like a banner)
    if (publishedEvents.length > 0) {
      publishedEvents
        .filter((ev) => !ev.isHidden)
        .forEach((ev) => {
          items.push({
            id: `admin-ev-${ev.id}`,
            type: 'admin_event',
            eventType: ev.eventType || 'standard',
            title: ev.title,
            image: ev.roomImage || ev.roomImageUrl || ev.image || '',
            actionUrl: ev.actionUrl || '',
            event: ev,
          });
        });
    }

    // 3. Room Support slide
    items.push({
      id: 'room-support',
      type: 'support',
      title: 'Support',
    });

    return items;
  }, [publishedEvents]);

  useEffect(() => {
    slidesRef.current = slides;
    if (activeIndexRef.current >= slides.length) {
      activeIndexRef.current = 0;
      setActiveIndex(0);
    }
  }, [slides]);

  // Horizontal auto-slide like AdminBannerCarousel whenever > 1 slide
  useEffect(() => {
    if (slides.length <= 1) return undefined;
    const interval = setInterval(() => {
      const currentSlides = slidesRef.current;
      if (currentSlides.length <= 1) return;
      const nextIndex = (activeIndexRef.current + 1) % currentSlides.length;
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);
      try {
        listRef.current?.scrollToIndex({ index: nextIndex, animated: true });
      } catch (_) {}
    }, 4000);

    return () => clearInterval(interval);
  }, [slides.length]);

  const handleSlidePress = async (slide) => {
    if (slide.type === 'volunteer') {
      if (onPressVolunteer) {
        onPressVolunteer();
        return;
      }
      if (onPressEvent) onPressEvent(null);
      return;
    }
    if (slide.type === 'support') {
      if (onPressSupport) onPressSupport();
      return;
    }
    if (slide.type === 'event_hub') {
      try {
        navigation.navigate('EventHub', { initialEvent: slide.hubKey || 'annual' });
        return;
      } catch (_) {}
    }
    if (slide.eventType === 'winter' || slide.actionUrl === 'WinterEvent') {
      try {
        navigation.navigate('WinterEvent', { eventType: 'winter' });
        return;
      } catch (_) {}
    }
    if (slide.eventType === 'christmas' || slide.actionUrl === 'ChristmasEvent') {
      try {
        navigation.navigate('ChristmasEvent', { eventType: 'christmas' });
        return;
      } catch (_) {}
    }
    if (slide.actionUrl && (slide.actionUrl.startsWith('http://') || slide.actionUrl.startsWith('https://'))) {
      try {
        await Linking.openURL(slide.actionUrl);
        return;
      } catch (_) {}
    }
    if (onPressEvent) onPressEvent(slide.event || null);
  };

  const activeSlide = slides[activeIndex] || slides[0];
  const borderColor = activeSlide?.type === 'support' ? '#38BDF8' : '#F59E0B';

  return (
    <View style={[styles.sideEventCard, { borderColor }, style]}>
      <FlatList
        ref={listRef}
        data={slides}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        snapToInterval={CARD_WIDTH}
        decelerationRate="fast"
        disableIntervalMomentum
        keyExtractor={(item) => item.id}
        getItemLayout={(_, index) => ({ length: CARD_WIDTH, offset: CARD_WIDTH * index, index })}
        onScrollToIndexFailed={() => {}}
        onMomentumScrollEnd={(e) => {
          const nextIdx = Math.round(e.nativeEvent.contentOffset.x / CARD_WIDTH);
          const bounded = Math.max(0, Math.min(nextIdx, slides.length - 1));
          activeIndexRef.current = bounded;
          setActiveIndex(bounded);
        }}
        renderItem={({ item }) => {
          if (item.type === 'volunteer') {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.85}
                onPress={() => handleSlidePress(item)}
              >
                <LinearGradient colors={['#DC2626', '#EA580C', '#F59E0B']} style={styles.sideEventGradient}>
                  <MaterialCommunityIcons name="trophy-award" size={14} color="#FEF08A" />
                  <Text style={styles.sideEventTitle}>Event</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>Volunteer</Text>
                </LinearGradient>
              </TouchableOpacity>
            );
          }

          if (item.type === 'event_hub') {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.85}
                onPress={() => handleSlidePress(item)}
              >
                <LinearGradient colors={item.colors} style={styles.sideEventGradient}>
                  <Text style={{ fontSize: 13 }}>{item.icon}</Text>
                  <Text style={styles.sideEventTitle}>{item.title}</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>{item.sub}</Text>
                </LinearGradient>
              </TouchableOpacity>
            );
          }

          if (item.type === 'support') {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.85}
                onPress={() => handleSlidePress(item)}
              >
                <LinearGradient colors={['#0F766E', '#2563EB']} style={styles.sideEventGradient}>
                  <MaterialCommunityIcons name="hand-heart" size={14} color="#CCFBF1" />
                  <Text style={styles.sideEventTitle}>Room</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>Support</Text>
                </LinearGradient>
              </TouchableOpacity>
            );
          }

          if (item.image) {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.88}
                onPress={() => handleSlidePress(item)}
              >
                <Image source={{ uri: item.image }} style={styles.eventBgImage} resizeMode="cover" />
                <LinearGradient
                  colors={['transparent', 'rgba(15, 10, 34, 0.2)', 'rgba(15, 10, 34, 0.85)']}
                  locations={[0, 0.5, 1]}
                  style={StyleSheet.absoluteFillObject}
                />
                <Text style={styles.imageTitleOverlay} numberOfLines={1}>
                  {item.title}
                </Text>
              </TouchableOpacity>
            );
          }

          if (item.eventType === 'winter') {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.85}
                onPress={() => handleSlidePress(item)}
              >
                <LinearGradient colors={['#0369A1', '#0EA5E9', '#06B6D4']} style={styles.sideEventGradient}>
                  <Text style={{ fontSize: 17 }}>❄️</Text>
                  <Text style={styles.sideEventTitle}>Winter</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>Top 1-10</Text>
                </LinearGradient>
              </TouchableOpacity>
            );
          }

          if (item.eventType === 'christmas') {
            return (
              <TouchableOpacity
                style={styles.slideItem}
                activeOpacity={0.85}
                onPress={() => handleSlidePress(item)}
              >
                <LinearGradient colors={['#991B1B', '#DC2626', '#15803D']} style={styles.sideEventGradient}>
                  <Text style={{ fontSize: 17 }}>🎄</Text>
                  <Text style={styles.sideEventTitle}>Christmas</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>Top 1-10</Text>
                </LinearGradient>
              </TouchableOpacity>
            );
          }

          return (
            <TouchableOpacity
              style={styles.slideItem}
              activeOpacity={0.85}
              onPress={() => handleSlidePress(item)}
            >
              <LinearGradient colors={['#9333EA', '#DB2777']} style={styles.sideEventGradient}>
                <MaterialCommunityIcons name="calendar-star" size={19} color="#FDE68A" />
                <Text style={styles.sideEventTitle}>Room</Text>
                <Text style={styles.sideEventSub} numberOfLines={1}>{item.title || 'Event'}</Text>
              </LinearGradient>
            </TouchableOpacity>
          );
        }}
      />

      {slides.length > 1 ? (
        <View style={styles.dotsBar} pointerEvents="none">
          {slides.map((s, i) => (
            <View
              key={s.id}
              style={[styles.dot, activeIndex === i && styles.dotActive]}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  sideEventCard: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    borderRadius: 10,
    marginTop: 8,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: '#EC4899',
    backgroundColor: 'rgba(30, 10, 45, 0.85)',
  },
  slideItem: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
    overflow: 'hidden',
  },
  sideEventGradient: {
    width: '100%',
    height: '100%',
    paddingVertical: 3,
    paddingBottom: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventBgImage: {
    width: '100%',
    height: '100%',
  },
  imageTitleOverlay: {
    position: 'absolute',
    left: 2,
    right: 2,
    bottom: 6,
    color: '#FFFFFF',
    fontSize: 8,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sideEventTitle: {
    color: '#FFF',
    fontSize: 9.5,
    fontWeight: '700',
    marginTop: 0,
  },
  sideEventSub: {
    color: '#E0E7FF',
    fontSize: 8,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  dotsBar: {
    position: 'absolute',
    bottom: 3,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 3,
  },
  dot: {
    width: 3.5,
    height: 3.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  dotActive: {
    width: 9,
    backgroundColor: '#FDE047',
  },
});
