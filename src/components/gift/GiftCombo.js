import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  TouchableOpacity,
  Image,
  Dimensions,
} from 'react-native';
import { resolveGiftVisual } from './giftMediaUtils';

const { width: SCREEN_W, height: SCREEN_H } = Dimensions.get('window');
const COMBO_WINDOW_MS = 1800;

/**
 * Compute approximate receiver seat position on screen so flying gifts
 * arc naturally from the bottom-right Combo button into the receiver's avatar.
 */
function getSeatTargetCoords(seatIndex = 0) {
  const safeIdx = Number.isFinite(Number(seatIndex)) ? Number(seatIndex) : 0;
  if (safeIdx <= 0) {
    // Host seat centered near top of stage
    return { x: SCREEN_W * 0.5, y: SCREEN_H * 0.25 };
  }
  const cols = 4;
  const zero = safeIdx - 1;
  const col = zero % cols;
  const row = Math.floor(zero / cols);
  const colWidth = (SCREEN_W - 32) / cols;
  return {
    x: 16 + colWidth * col + colWidth * 0.5,
    y: SCREEN_H * 0.34 + row * 82,
  };
}

const FlyingGiftParticle = React.memo(function FlyingGiftParticle({ id, visual, targetX, targetY, startX, startY, onDone }) {
  const progress = useRef(new Animated.Value(0)).current;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    const anim = Animated.timing(progress, {
      toValue: 1,
      duration: 500,
      useNativeDriver: true,
    });
    anim.start(() => onDoneRef.current?.(id));
    return () => {
      anim.stop();
      progress.stopAnimation();
    };
  }, [progress, id]);

  const translateX = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [startX, (startX + targetX) * 0.5 + 18, targetX],
  });
  const translateY = progress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [startY, Math.min(startY, targetY) - 40, targetY],
  });
  const scale = progress.interpolate({
    inputRange: [0, 0.25, 0.85, 1],
    outputRange: [0.6, 1.2, 0.9, 0.25],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 0.1, 0.85, 1],
    outputRange: [0.2, 1, 1, 0],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.flyingParticle,
        {
          opacity,
          transform: [
            { translateX },
            { translateY },
            { scale },
          ],
        },
      ]}
    >
      {visual.staticImage ? (
        <Image source={{ uri: visual.staticImage }} style={styles.flyingImage} resizeMode="contain" fadeDuration={0} />
      ) : (
        <Text style={styles.flyingEmoji}>{visual.giftIcon || '🎁'}</Text>
      )}
    </Animated.View>
  );
});

/**
 * Clean video-matched 3-stage Combo system:
 * 1. Gift icon flies from Combo button straight into receiver's avatar.
 * 2. Circular orange/gold "xN Combo" button stays tappable during combo window.
 * 3. When combo timer expires, onComboFinish() fires to play the final full animation ONCE.
 */
function GiftCombo({
  comboCount = 0,
  gift = null,
  giftName = 'Gift',
  giftIcon = '🎁',
  giftImage = '',
  targetSeatIndex = 0,
  targetSeatIndices = null,
  bottomInset = 82,
  onComboTap,
  onComboFinish,
}) {
  const [visible, setVisible] = useState(false);
  const [flights, setFlights] = useState([]);
  const btnScale = useRef(new Animated.Value(1)).current;
  const timerBar = useRef(new Animated.Value(1)).current;
  const finishTimerRef = useRef(null);
  const lastCountRef = useRef(0);
  const onFinishRef = useRef(onComboFinish);
  onFinishRef.current = onComboFinish;

  const visual = resolveGiftVisual({
    ...(gift && typeof gift === 'object' ? gift : {}),
    icon: giftIcon,
    image: giftImage || gift?.image,
    giftImage: giftImage || gift?.giftImage,
  });

  const spawnFlight = useCallback(() => {
    const seatsToHit = Array.isArray(targetSeatIndices) && targetSeatIndices.length > 0
      ? targetSeatIndices
      : [targetSeatIndex];
    const now = Date.now();
    const newFlights = seatsToHit.map((idx, i) => {
      const target = getSeatTargetCoords(idx);
      return {
        id: `fly_${now}_${i}_${Math.random().toString(36).slice(2, 5)}`,
        targetX: target.x - 20,
        targetY: target.y - 20,
      };
    });
    setFlights((prev) => [
      ...prev.slice(-5), // cap active particles at 6 for smooth 60fps
      ...newFlights,
    ]);
  }, [targetSeatIndex, targetSeatIndices]);

  const removeFlight = useCallback((id) => {
    setFlights((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const resetComboTimer = useCallback(() => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
    timerBar.setValue(1);
    Animated.timing(timerBar, {
      toValue: 0,
      duration: COMBO_WINDOW_MS,
      useNativeDriver: true,
    }).start();

    finishTimerRef.current = setTimeout(() => {
      setVisible(false);
      lastCountRef.current = 0;
      onFinishRef.current?.();
    }, COMBO_WINDOW_MS);
  }, [timerBar]);

  useEffect(() => {
    const count = Number(comboCount || 0);
    if (count >= 1 && gift) {
      setVisible(true);
      if (count !== lastCountRef.current) {
        lastCountRef.current = count;
        spawnFlight();
        btnScale.setValue(1.22);
        Animated.spring(btnScale, {
          toValue: 1,
          friction: 4,
          tension: 120,
          useNativeDriver: true,
        }).start();
        resetComboTimer();
      }
    }
  }, [comboCount, gift, spawnFlight, btnScale, resetComboTimer]);

  useEffect(() => () => {
    if (finishTimerRef.current) clearTimeout(finishTimerRef.current);
  }, []);

  const handlePress = useCallback(() => {
    if (!onComboTap) return;
    btnScale.setValue(0.86);
    Animated.spring(btnScale, {
      toValue: 1,
      friction: 3.5,
      tension: 130,
      useNativeDriver: true,
    }).start();
    onComboTap();
  }, [onComboTap, btnScale]);

  const startX = SCREEN_W - 68;
  const startY = SCREEN_H - bottomInset - 60;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="box-none">
      {/* Stage 1: Flying Gift -> Receiver Avatar particles */}
      {flights.map((f) => (
        <FlyingGiftParticle
          key={f.id}
          id={f.id}
          visual={visual}
          startX={startX}
          startY={startY}
          targetX={f.targetX}
          targetY={f.targetY}
          onDone={removeFlight}
        />
      ))}

      {/* Stage 2: Clean Circular Orange/Gold xN Combo Button */}
      {visible && comboCount >= 1 && gift ? (
        <Animated.View
          style={[
            styles.comboWrap,
            {
              bottom: bottomInset,
              transform: [{ scale: btnScale }],
            },
          ]}
        >
          <TouchableOpacity
            style={styles.comboCircle}
            onPress={handlePress}
            activeOpacity={0.85}
          >
            <Text style={styles.comboCountText}>x{comboCount}</Text>
            <Text style={styles.comboWordText}>Combo</Text>
            <View style={styles.progressTrack}>
              <Animated.View
                style={[
                  styles.progressFill,
                  { transform: [{ scaleX: timerBar }] },
                ]}
              />
            </View>
          </TouchableOpacity>
        </Animated.View>
      ) : null}
    </View>
  );
}

export default React.memo(GiftCombo);

const styles = StyleSheet.create({
  flyingParticle: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10300,
  },
  flyingImage: {
    width: 40,
    height: 40,
  },
  flyingEmoji: {
    fontSize: 30,
  },
  comboWrap: {
    position: 'absolute',
    right: 16,
    zIndex: 10250,
    elevation: 12,
  },
  comboCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: '#F59E0B',
    borderWidth: 3,
    borderColor: '#FEF08A',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#D97706',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.45,
    shadowRadius: 8,
    elevation: 10,
    overflow: 'hidden',
  },
  comboCountText: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '900',
    lineHeight: 20,
    textShadowColor: 'rgba(0,0,0,0.28)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  comboWordText: {
    color: '#FFFBEB',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.3,
    marginTop: 1,
  },
  progressTrack: {
    width: 42,
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(0,0,0,0.22)',
    marginTop: 4,
    overflow: 'hidden',
  },
  progressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
});
