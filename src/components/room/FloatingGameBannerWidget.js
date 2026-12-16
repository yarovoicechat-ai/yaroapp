import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  TouchableOpacity,
  StyleSheet,
  Image,
  FlatList,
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
  const activeIndexRef = useRef(0);
  const listRef = useRef(null);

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
        // Keep prior state or safely hide if unverified
      }
    };

    checkVisibility();
    return () => {
      isMounted = false;
    };
  }, [roomType]);

  // Auto-slide between Greedy King and Yaro Teen Patti every 3.5s
  useEffect(() => {
    if (!isVisible || GAME_BANNER_ITEMS.length <= 1) return undefined;
    const interval = setInterval(() => {
      const nextIdx = (activeIndexRef.current + 1) % GAME_BANNER_ITEMS.length;
      activeIndexRef.current = nextIdx;
      setActiveIndex(nextIdx);
      try {
        listRef.current?.scrollToIndex({ index: nextIdx, animated: true });
      } catch (_) {}
    }, 3500);
    return () => clearInterval(interval);
  }, [isVisible]);

  if (!isVisible) {
    return null;
  }

  const handleGamePress = (item) => {
    const fullGame = LIVE_GAMES_LIST.find(g => g.id === item.id) || {
      id: item.id,
      gameId: item.gameId,
      title: item.title,
      gameUrl: item.gameUrl,
    };
    if (onSelectGame) {
      onSelectGame(fullGame);
    }
  };

  return (
    <View style={[styles.container, style]} pointerEvents="box-none">
      <FlatList
        ref={listRef}
        data={GAME_BANNER_ITEMS}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        snapToInterval={BADGE_SIZE}
        decelerationRate="fast"
        disableIntervalMomentum
        keyExtractor={(item) => item.id}
        getItemLayout={(_, index) => ({ length: BADGE_SIZE, offset: BADGE_SIZE * index, index })}
        onScrollToIndexFailed={() => {}}
        onMomentumScrollEnd={(e) => {
          const idx = Math.round(e.nativeEvent.contentOffset.x / BADGE_SIZE);
          const bounded = Math.max(0, Math.min(idx, GAME_BANNER_ITEMS.length - 1));
          activeIndexRef.current = bounded;
          setActiveIndex(bounded);
        }}
        style={styles.sliderBox}
        renderItem={({ item }) => (
          <TouchableOpacity
            activeOpacity={0.88}
            onPress={() => handleGamePress(item)}
            style={styles.badgeTouchArea}
            accessibilityLabel={`Game ${item.title}`}
          >
            <Image
              source={item.badgeImage}
              style={styles.badgeImage}
              resizeMode="cover"
            />
          </TouchableOpacity>
        )}
      />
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
  badgeTouchArea: {
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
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
