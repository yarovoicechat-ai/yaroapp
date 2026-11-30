import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Image,
  Animated,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { apiUtil } from '../../utils/apiUtil';

const DEFAULT_EVENT_SLIDES = [
  { id: 'def-1', title: 'Singing Idol 🎤', timeText: 'Tonight 8 PM', gradient: ['#F59E0B', '#B45309'] },
  { id: 'def-2', title: 'Party Carnival 🎉', timeText: 'Live Now 🟢', gradient: ['#EC4899', '#BE185D'] },
  { id: 'def-3', title: 'Charm Battle 🏆', timeText: 'Starts 10 PM', gradient: ['#8B5CF6', '#6D28D9'] },
];

export default function FloatingEventBannerWidget({
  roomId,
  onPressEvent,
  style,
}) {
  const [eventList, setEventList] = useState(DEFAULT_EVENT_SLIDES);
  const [currentIndex, setCurrentIndex] = useState(0);
  const fadeAnim = useRef(new Animated.Value(1)).current;

  // Fetch real room events
  useEffect(() => {
    let isMounted = true;
    if (roomId) {
      apiUtil.get(`/room-events/room/${roomId}`)
        .then(res => {
          if (isMounted && res.data?.data?.events?.length > 0) {
            const formatted = res.data.data.events.map((ev, i) => ({
              id: ev._id,
              title: ev.title,
              timeText: new Date(ev.startAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }),
              gradient: [
                ['#F59E0B', '#B45309'],
                ['#EC4899', '#BE185D'],
                ['#8B5CF6', '#6D28D9'],
                ['#3B82F6', '#1D4ED8'],
              ][i % 4],
            }));
            setEventList(formatted);
          }
        })
        .catch(() => {});
    }
    return () => { isMounted = false; };
  }, [roomId]);

  // CRUCIAL REQUIREMENT: "jaise room support hai vaise hi event ka rahega automaticly slid hoga"
  useEffect(() => {
    if (eventList.length <= 1) return;

    const interval = setInterval(() => {
      Animated.sequence([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 350,
          useNativeDriver: true,
        }),
        Animated.timing(fadeAnim, {
          toValue: 1,
          duration: 350,
          useNativeDriver: true,
        }),
      ]).start();

      setCurrentIndex(prev => (prev + 1) % eventList.length);
    }, 4500);

    return () => clearInterval(interval);
  }, [eventList.length]);

  const currentEvent = eventList[currentIndex] || eventList[0];

  return (
    <TouchableOpacity
      style={[styles.container, style]}
      activeOpacity={0.88}
      onPress={onPressEvent}
    >
      <LinearGradient
        colors={currentEvent.gradient || ['#F59E0B', '#B45309']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.gradient}
      >
        <Animated.View style={[styles.innerContent, { opacity: fadeAnim }]}>
          <View style={styles.iconCircle}>
            <MaterialCommunityIcons name="calendar-star" size={14} color="#FFF" />
          </View>
          <View style={styles.textCol}>
            <Text style={styles.eventLabel} numberOfLines={1}>EVENT</Text>
            <Text style={styles.eventTitle} numberOfLines={1}>{currentEvent.title}</Text>
          </View>
        </Animated.View>
      </LinearGradient>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    height: 38,
    borderRadius: 19,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
  gradient: {
    flex: 1,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  innerContent: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 6,
  },
  textCol: {
    justifyContent: 'center',
  },
  eventLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FEF3C7',
    letterSpacing: 0.5,
  },
  eventTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFF',
    maxWidth: 95,
  },
});
