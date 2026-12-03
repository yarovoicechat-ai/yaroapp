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
import { apiUtil } from '../../utils/apiUtil';
import { usePublishedEvents } from './EventBannerSlider';

const CARD_WIDTH = 90;
const CARD_HEIGHT = 68;

export default function FloatingEventBannerWidget({
  roomId,
  onPressSupport,
  onPressEvent,
  onPressVolunteer,
  style,
}) {
  const { events: publishedEvents } = usePublishedEvents();
  const [roomEvent, setRoomEvent] = useState(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const listRef = useRef(null);
  const activeIndexRef = useRef(0);
  const slidesRef = useRef([]);

  // Fetch real room events silently with suppressGlobalError
  useEffect(() => {
    let isMounted = true;
    if (roomId) {
      apiUtil.get(`/room-events/room/${roomId}`, { suppressGlobalError: true })
        .then(res => {
          if (isMounted && res.data?.data?.events?.length > 0) {
            setRoomEvent(res.data.data.events[0]);
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [roomId]);

  // Build slides: Management Panel Events (with uploaded images!) + Room Support (+ Room Event fallback)
  const slides = useMemo(() => {
    const items = [];

    // 1. Become the Event Volunteer permanent featured slide
    items.push({
      id: 'event-volunteer-featured',
      type: 'volunteer',
      title: 'Volunteer',
    });

    // 2. All published Management Panel events (each slides like a banner)
    if (publishedEvents.length > 0) {
      publishedEvents.forEach((ev) => {
        items.push({
          id: `admin-ev-${ev.id}`,
          type: 'admin_event',
          title: ev.title,
          image: ev.image || '',
          actionUrl: ev.actionUrl || '',
          event: ev,
        });
      });
    } else if (roomEvent) {
      items.push({
        id: 'room-event-default',
        type: 'room_event',
        title: roomEvent?.title ? roomEvent.title.slice(0, 10) : 'Event',
        image: roomEvent?.imageUrl || '',
        event: roomEvent,
      });
    }

    // 3. Room Support slide
    items.push({
      id: 'room-support',
      type: 'support',
      title: 'Support',
    });

    return items;
  }, [publishedEvents, roomEvent]);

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
                  <MaterialCommunityIcons name="trophy-award" size={19} color="#FEF08A" />
                  <Text style={styles.sideEventTitle}>Event</Text>
                  <Text style={styles.sideEventSub} numberOfLines={1}>Volunteer</Text>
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
                  <MaterialCommunityIcons name="hand-heart" size={19} color="#CCFBF1" />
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
    paddingVertical: 6,
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventBgImage: {
    width: '100%',
    height: '100%',
  },
  imageTitleOverlay: {
    position: 'absolute',
    left: 4,
    right: 4,
    bottom: 9,
    color: '#FFFFFF',
    fontSize: 9.5,
    fontWeight: '800',
    textAlign: 'center',
    textShadowColor: 'rgba(0,0,0,0.85)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sideEventTitle: {
    color: '#FFF',
    fontSize: 11.5,
    fontWeight: '700',
    marginTop: 1,
  },
  sideEventSub: {
    color: '#E0E7FF',
    fontSize: 9.5,
    fontWeight: '600',
    paddingHorizontal: 4,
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
