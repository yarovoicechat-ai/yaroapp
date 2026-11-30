import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Animated,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';

export default function FloatingEventBannerWidget({
  hasRoomHosting = false,
  roomId,
  onPressSupport,
  onPressEvent,
  style,
}) {
  const [activeSlide, setActiveSlide] = useState(hasRoomHosting ? 'support' : 'event');
  const [currentEvent, setCurrentEvent] = useState(null);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Fetch real room events silently with suppressGlobalError
  useEffect(() => {
    let isMounted = true;
    if (roomId) {
      apiUtil.get(`/room-events/room/${roomId}`, { suppressGlobalError: true })
        .then(res => {
          if (isMounted && res.data?.data?.events?.length > 0) {
            setCurrentEvent(res.data.data.events[0]);
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [roomId]);

  // Auto slide between Room Support and Event every 4.5 seconds
  useEffect(() => {
    if (!hasRoomHosting) {
      setActiveSlide('event');
      return;
    }

    const interval = setInterval(() => {
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();

      setActiveSlide(prev => (prev === 'support' ? 'event' : 'support'));
    }, 4500);

    return () => clearInterval(interval);
  }, [hasRoomHosting, fadeAnim]);

  const isSupport = activeSlide === 'support';
  const handlePress = () => {
    if (isSupport) {
      if (onPressSupport) onPressSupport();
    } else {
      if (onPressEvent) onPressEvent();
    }
  };

  const gradientColors = isSupport
    ? ['#0F766E', '#2563EB']
    : ['#9333EA', '#DB2777'];

  return (
    <TouchableOpacity
      style={[styles.sideEventCard, style]}
      activeOpacity={0.85}
      onPress={handlePress}
    >
      <LinearGradient
        colors={gradientColors}
        style={styles.sideEventGradient}
      >
        <Animated.View style={[styles.contentContainer, { opacity: fadeAnim }]}>
          <MaterialCommunityIcons
            name={isSupport ? 'hand-heart' : 'calendar-star'}
            size={20}
            color={isSupport ? '#CCFBF1' : '#FDE68A'}
          />
          <Text style={styles.sideEventTitle}>Room</Text>
          <Text style={styles.sideEventSub} numberOfLines={1}>
            {isSupport ? 'Support' : (currentEvent?.title ? currentEvent.title.slice(0, 10) : 'Event')}
          </Text>
        </Animated.View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  sideEventCard: {
    width: 90,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.2,
    borderColor: '#EC4899',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30, 10, 45, 0.85)',
  },
  sideEventGradient: {
    width: '100%',
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideEventTitle: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 2,
  },
  sideEventSub: {
    color: '#E0E7FF',
    fontSize: 10,
    fontWeight: '600',
  },
});
