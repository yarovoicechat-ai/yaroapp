import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Image,
  Animated,
} from 'react-native';
import { LIVE_GAMES_LIST } from '../live/LiveGamesModal';
import { apiUtil } from '../../utils/apiUtil';

const BADGE_SIZE = 54;

export const GAME_BANNER_ITEMS = [
  {
    id: 'greedy-king',
    gameId: 'greedy-king',
    title: 'Greedy King',
    gameUrl: 'https://games.yaroapp.in/greedy-king/',
    available: true,
    badgeImage: require('../../assets/icons/greedy_king_badge.png'),
  },
  {
    id: 'teen-patti',
    gameId: 'teen-patti',
    title: 'Yaro Teen Patti',
    gameUrl: 'https://games.yaroapp.in/teen-patti/',
    available: true,
    badgeImage: require('../../assets/icons/yaro_teen_patti_badge.jpg'),
  },
];

export default function FloatingGameBannerWidget({
  onSelectGame,
  style,
  roomType = 'voice', // 'voice' | 'live'
}) {
  const [isVisible, setIsVisible] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const slideAnim = useRef(new Animated.Value(0)).current;

  // Check server visibility configuration
  useEffect(() => {
    let isMounted = true;
    const checkVisibility = async () => {
      try {
        const res = await apiUtil.get('/games/config');
        const gkConfig = res?.data?.data?.greedyKing;
        if (gkConfig && isMounted) {
          if (gkConfig.isHidden || gkConfig.isActive === false) {
            setIsVisible(false);
          } else if (roomType === 'voice' && gkConfig.showInVoiceRoom === false) {
            setIsVisible(false);
          } else if (roomType === 'live' && gkConfig.showInLiveRoom === false) {
            setIsVisible(false);
          } else if (gkConfig.showFloatingBanner === false) {
            setIsVisible(false);
          } else {
            setIsVisible(true);
          }
        }
      } catch {
        // Keep prior state
      }
    };

    checkVisibility();
    return () => {
      isMounted = false;
    };
  }, [roomType]);

  // Smoothly auto-slide between Greedy King and Yaro Teen Patti every 3.5s
  // Uses a single TouchableOpacity (never swallows taps like a tiny horizontal FlatList)
  useEffect(() => {
    if (!isVisible || GAME_BANNER_ITEMS.length <= 1) return undefined;
    const interval = setInterval(() => {
      Animated.timing(slideAnim, {
        toValue: -BADGE_SIZE,
        duration: 240,
        useNativeDriver: true,
      }).start(() => {
        setActiveIndex((prev) => (prev + 1) % GAME_BANNER_ITEMS.length);
        slideAnim.setValue(BADGE_SIZE);
        Animated.timing(slideAnim, {
          toValue: 0,
          duration: 240,
          useNativeDriver: true,
        }).start();
      });
    }, 3500);
    return () => clearInterval(interval);
  }, [isVisible, slideAnim]);

  if (!isVisible) {
    return null;
  }

  const activeItem = GAME_BANNER_ITEMS[activeIndex] || GAME_BANNER_ITEMS[0];

  const handleGamePress = () => {
    const fullGame = LIVE_GAMES_LIST.find(g => g.id === activeItem.id) || {
      id: activeItem.id,
      gameId: activeItem.gameId,
      title: activeItem.title,
      gameUrl: activeItem.gameUrl,
    };
    if (onSelectGame) {
      onSelectGame(fullGame);
    }
  };

  return (
    <View style={[styles.container, style]} pointerEvents="box-none">
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={handleGamePress}
        style={styles.sliderBox}
        accessibilityLabel={`Game ${activeItem.title}`}
      >
        <Animated.View style={{ transform: [{ translateX: slideAnim }] }}>
          <Image
            source={activeItem.badgeImage}
            style={styles.badgeImage}
            resizeMode="cover"
          />
        </Animated.View>
      </TouchableOpacity>
      {GAME_BANNER_ITEMS.length > 1 && (
        <View style={styles.dotsRow} pointerEvents="none">
          {GAME_BANNER_ITEMS.map((item, idx) => (
            <View
              key={item.id}
              style={[styles.dot, activeIndex === idx && styles.dotActive]}
            />
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    width: BADGE_SIZE + 2,
    zIndex: 30,
  },
  sliderBox: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: 12,
    overflow: 'hidden',
  },
  badgeImage: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: 12,
  },
  dotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 3,
  },
  dot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.4)',
  },
  dotActive: {
    width: 9,
    backgroundColor: '#FDE047',
  },
});
