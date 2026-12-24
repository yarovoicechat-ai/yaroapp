import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Animated,
  DeviceEventEmitter,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getUserAvatar } from '../../utils/avatarUtil';
import { formatCompactBalance } from '../../utils/numberUtil';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

const SPOT_EMOJI_MAP = {
  burger: '🍔',
  lemon: '🍋',
  taco: '🌮',
  mango: '🥭',
  strawberry: '🍓',
  pizza: '🍕',
  fruit_bowl: '🥗',
  hot_dog: '🌭',
  teen_patti: '🃏',
};

export function getGreedyWinBannerMeta(payload = {}) {
  const multiplier = Math.max(1, Number(payload.multiplier || 5));
  const winAmount = Math.max(0, Number(payload.winAmount || 0));
  const spotId = String(payload.spotId || payload.betTarget || '').trim().toLowerCase();
  const rawGameName = String(payload.gameName || '').trim();
  const isTeenPatti = spotId === 'teen_patti' || rawGameName.toLowerCase().includes('teen patti');
  const emoji = SPOT_EMOJI_MAP[spotId] || (isTeenPatti ? '🃏' : multiplier >= 45 ? '🌭' : multiplier >= 25 ? '🥗' : multiplier >= 15 ? '🍕' : '🎰');
  const isJackpot = multiplier >= 15;
  const isSuperJackpot = multiplier >= 45;
  const userName = String(payload.userName || payload.name || 'Player').trim() || 'Player';
  const formattedWin = winAmount >= 100000 ? formatCompactBalance(winAmount) : winAmount.toLocaleString();

  return {
    id: String(payload.id || `${payload.userId || userName}:${winAmount}:${multiplier}:${Date.now()}`),
    userName,
    avatar: payload.avatar || payload.image || '',
    winAmount,
    formattedWin,
    multiplier,
    multiplierLabel: isTeenPatti && multiplier <= 1 ? 'WIN' : `x${multiplier}`,
    emoji,
    spotName: String(payload.spotName || '').trim(),
    gameName: isTeenPatti ? 'Teen Patti' : 'Greedy',
    isTeenPatti,
    isJackpot,
    isSuperJackpot,
    gradientColors: isSuperJackpot
      ? ['#7F1D1D', '#DC2626', '#D97706']
      : isTeenPatti
        ? ['#064E3B', '#059669', '#D97706']
        : isJackpot
          ? ['#581C87', '#9333EA', '#D97706']
          : ['#1E1B4B', '#4338CA', '#7C3AED'],
    borderColor: isSuperJackpot ? '#FDE047' : isTeenPatti ? '#6EE7B7' : isJackpot ? '#FBBF24' : '#C4B5FD',
  };
}

export default function GreedyWinFloatingBanner() {
  const insets = useSafeAreaInsets();
  const [activeBanner, setActiveBanner] = useState(null);
  const queueRef = useRef([]);
  const isAnimatingRef = useRef(false);
  const seenIdsRef = useRef(new Map());
  const translateX = useRef(new Animated.Value(SCREEN_WIDTH + 30)).current;
  const bannerWidthRef = useRef(Math.min(SCREEN_WIDTH - 24, 340));

  const playNext = useCallback(() => {
    if (isAnimatingRef.current) return;
    const next = queueRef.current.shift();
    if (!next) {
      setActiveBanner(null);
      return;
    }

    isAnimatingRef.current = true;
    setActiveBanner(next);
    const startX = SCREEN_WIDTH + 28;
    const endX = -(bannerWidthRef.current + 60);
    translateX.setValue(startX);

    // Smooth marquee glide from right -> pause briefly near center -> fly out left
    const centerX = Math.max(12, Math.floor((SCREEN_WIDTH - bannerWidthRef.current) / 2));
    Animated.sequence([
      Animated.timing(translateX, {
        toValue: centerX,
        duration: 750,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(next.isSuperJackpot ? 3400 : 2600),
      Animated.timing(translateX, {
        toValue: endX,
        duration: 850,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      isAnimatingRef.current = false;
      if (finished) {
        playNext();
      } else {
        setActiveBanner(null);
      }
    });
  }, [translateX]);

  const enqueueBanner = useCallback((rawPayload) => {
    if (!rawPayload || Number(rawPayload.winAmount || 0) <= 0) return;
    const meta = getGreedyWinBannerMeta(rawPayload);
    const now = Date.now();
    // Prune seen IDs older than 8s
    for (const [k, ts] of seenIdsRef.current.entries()) {
      if (now - ts > 8000) seenIdsRef.current.delete(k);
    }
    if (seenIdsRef.current.has(meta.id)) return;
    seenIdsRef.current.set(meta.id, now);

    if (queueRef.current.length >= 12) {
      queueRef.current.shift();
    }
    queueRef.current.push(meta);
    if (!isAnimatingRef.current) {
      playNext();
    }
  }, [playNext]);

  useEffect(() => {
    const sub = DeviceEventEmitter.addListener('greedyKingWinBanner', enqueueBanner);
    return () => {
      sub?.remove?.();
    };
  }, [enqueueBanner]);

  if (!activeBanner) return null;

  const topOffset = Math.max(insets?.top || 0, 28) + 8;

  return (
    <View style={[styles.overlay, { top: topOffset }]} pointerEvents="none">
      <Animated.View
        onLayout={(e) => {
          const w = e?.nativeEvent?.layout?.width;
          if (w && w > 80) bannerWidthRef.current = w;
        }}
        style={[
          styles.animatedWrap,
          { transform: [{ translateX }] },
        ]}
      >
        <LinearGradient
          colors={activeBanner.gradientColors}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.bannerPill, { borderColor: activeBanner.borderColor }]}
        >
          <View style={styles.avatarRing}>
            <Image
              source={getUserAvatar({ avatar: activeBanner.avatar, image: activeBanner.avatar })}
              style={styles.avatar}
            />
          </View>

          <View style={styles.textCol}>
            <View style={styles.topLine}>
              <Text style={styles.userName} numberOfLines={1}>
                {activeBanner.userName}
              </Text>
              <Text style={styles.wonLabel}> won in {activeBanner.gameName || 'Greedy'}!</Text>
            </View>
            <View style={styles.bottomLine}>
              <Text style={styles.coinText}>🪙 {activeBanner.formattedWin}</Text>
              <View style={[
                styles.multiplierBadge,
                activeBanner.isSuperJackpot && styles.multiplierBadgeJackpot,
              ]}>
                <Text style={styles.multiplierText}>
                  {activeBanner.emoji} {activeBanner.multiplierLabel}
                </Text>
              </View>
            </View>
          </View>
        </LinearGradient>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 9999,
    elevation: 30,
    alignItems: 'flex-start',
  },
  animatedWrap: {
    maxWidth: SCREEN_WIDTH - 24,
  },
  bannerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 24,
    borderWidth: 1.4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.38,
    shadowRadius: 8,
    elevation: 10,
  },
  avatarRing: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FDE047',
    overflow: 'hidden',
    backgroundColor: '#1E293B',
    marginRight: 8,
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 17,
  },
  textCol: {
    flexShrink: 1,
    justifyContent: 'center',
  },
  topLine: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  userName: {
    color: '#FEF08A',
    fontSize: 12,
    fontWeight: '900',
    maxWidth: 120,
  },
  wonLabel: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  bottomLine: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
  },
  coinText: {
    color: '#FDE047',
    fontSize: 13,
    fontWeight: '900',
    marginRight: 7,
  },
  multiplierBadge: {
    backgroundColor: 'rgba(0,0,0,0.38)',
    borderRadius: 10,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderWidth: 0.9,
    borderColor: 'rgba(253,224,71,0.7)',
  },
  multiplierBadgeJackpot: {
    backgroundColor: '#F59E0B',
    borderColor: '#FEF9C3',
  },
  multiplierText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
});
