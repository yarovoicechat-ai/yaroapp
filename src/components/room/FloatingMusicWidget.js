import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

export default function FloatingMusicWidget({
  visible = false,
  isPlaying = false,
  currentTrack = null,
  onNextTrack,
  onStopTrack,
  onTogglePlay,
  onPress,
}) {
  // Position near upper-left/center below room header
  const initialX = 14;
  const initialY = Math.min(SCREEN_HEIGHT * 0.22, 190);
  const pan = useRef(new Animated.ValueXY({ x: initialX, y: initialY })).current;

  // Spinning disc animation
  const spinAnim = useRef(new Animated.Value(0)).current;
  const spinLoop = useRef(null);

  useEffect(() => {
    if (isPlaying) {
      spinLoop.current = Animated.loop(
        Animated.timing(spinAnim, {
          toValue: 1,
          duration: 3500,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      );
      spinLoop.current.start();
    } else {
      if (spinLoop.current) {
        spinLoop.current.stop();
      }
    }
    return () => {
      if (spinLoop.current) spinLoop.current.stop();
    };
  }, [isPlaying, spinAnim]);

  const spin = spinAnim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gestureState) =>
        Math.abs(gestureState.dx) > 6 || Math.abs(gestureState.dy) > 6,
      onPanResponderGrant: () => {
        pan.setOffset({
          x: pan.x._value,
          y: pan.y._value,
        });
        pan.setValue({ x: 0, y: 0 });
      },
      onPanResponderMove: Animated.event([null, { dx: pan.x, dy: pan.y }], {
        useNativeDriver: false,
      }),
      onPanResponderRelease: () => {
        pan.flattenOffset();
      },
    })
  ).current;

  if (!visible) return null;

  const trackTitle = currentTrack?.title || 'Playing Music';
  const trackArtist = currentTrack?.artist || 'In-Room Music';

  return (
    <Animated.View
      style={[
        styles.floatingContainer,
        {
          transform: [{ translateX: pan.x }, { translateY: pan.y }],
        },
      ]}
      {...panResponder.panHandlers}
    >
      <TouchableOpacity
        activeOpacity={0.92}
        onPress={onPress}
        style={styles.touchCard}
      >
        <LinearGradient
          colors={['#1E1B4B', '#0F172A']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.cardGradient}
        >
          {/* Animated Vinyl Disc */}
          <Animated.View
            style={[
              styles.discWrapper,
              isPlaying && { transform: [{ rotate: spin }] },
            ]}
          >
            <LinearGradient
              colors={['#38BDF8', '#8B5CF6', '#EC4899']}
              style={styles.discGrad}
            >
              <MaterialCommunityIcons name="disc" size={24} color="#FFF" />
            </LinearGradient>
          </Animated.View>

          {/* Song Info */}
          <View style={styles.infoCol}>
            <Text style={styles.trackTitle} numberOfLines={1}>
              {trackTitle}
            </Text>
            <Text style={styles.trackArtist} numberOfLines={1}>
              {trackArtist}
            </Text>
          </View>

          {/* Controls: Play/Pause, Next Track, Close/Stop */}
          <View style={styles.controlsRow}>
            {/* Play/Pause Button */}
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                onTogglePlay && onTogglePlay();
              }}
              style={styles.controlBtn}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              activeOpacity={0.75}
            >
              <MaterialCommunityIcons
                name={isPlaying ? 'pause-circle' : 'play-circle'}
                size={24}
                color="#38BDF8"
              />
            </TouchableOpacity>

            {/* Change Song Button */}
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                onNextTrack && onNextTrack();
              }}
              style={styles.controlBtn}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 6 }}
              activeOpacity={0.75}
            >
              <MaterialCommunityIcons name="skip-next" size={24} color="#FBBF24" />
            </TouchableOpacity>

            {/* Stop & Close Music Button */}
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                onStopTrack && onStopTrack();
              }}
              style={styles.controlBtn}
              hitSlop={{ top: 10, bottom: 10, left: 6, right: 10 }}
              activeOpacity={0.75}
            >
              <MaterialCommunityIcons name="close-circle" size={24} color="#EF4444" />
            </TouchableOpacity>
          </View>
        </LinearGradient>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  floatingContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 9998,
  },
  touchCard: {
    borderRadius: 24,
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 12,
  },
  cardGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: '#7C67B8',
    maxWidth: 240,
    gap: 8,
  },
  discWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
  },
  discGrad: {
    width: '100%',
    height: '100%',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoCol: {
    flex: 1,
    minWidth: 70,
    maxWidth: 110,
  },
  trackTitle: {
    color: '#FFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  trackArtist: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '600',
    marginTop: 1,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  controlBtn: {
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
