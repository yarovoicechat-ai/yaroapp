import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  StyleSheet,
  BackHandler,
  Dimensions,
  LayoutChangeEvent,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GameWebView } from './GameWebView';
import { GameMetadata } from './GameSessionManager';

export interface GameContainerProps {
  game: GameMetadata | null;
  sessionUrl: string;
  sessionId: string;
  ticket: string;
  coinsBalance: number; // Spending Currency: Coins
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onRecharge?: () => void;
  onRefreshBalance?: () => void;
}

export const GameContainer: React.FC<GameContainerProps> = ({
  game,
  sessionUrl,
  sessionId,
  ticket,
  coinsBalance,
  isFullscreen: externalIsFullscreen,
  onToggleFullscreen,
  onClose,
  onMinimize,
  onRecharge,
  onRefreshBalance,
}) => {
  const insets = useSafeAreaInsets();
  const [internalFullscreen, setInternalFullscreen] = useState(false);
  const isFullscreen = externalIsFullscreen !== undefined ? externalIsFullscreen : internalFullscreen;
  const [isMuted] = useState(true); // Default game audio to muted so Agora voice is uninterrupted
  const [dimensions, setDimensions] = useState({
    width: Dimensions.get('window').width,
    height: Math.round(Dimensions.get('window').height * 0.75),
  });

  // Handle hardware Back button on Android
  useEffect(() => {
    const onBackPress = () => {
      if (isFullscreen) {
        if (onToggleFullscreen) {
          onToggleFullscreen();
        } else {
          setInternalFullscreen(false);
        }
        return true;
      }
      onMinimize();
      return true;
    };

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress
    );
    return () => subscription.remove();
  }, [isFullscreen, onMinimize, onToggleFullscreen]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setDimensions({ width, height });
    }
  }, []);

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.container,
        isFullscreen
          ? [styles.fullscreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]
          : [styles.halfScreen, { paddingBottom: insets.bottom }],
      ]}
    >
      {/* Pure Cocos Creator WebView - No native header bar */}
      <View style={styles.webContainer}>
        <GameWebView
          url={sessionUrl}
          sessionId={sessionId}
          ticket={ticket}
          coinsBalance={coinsBalance}
          isMuted={isMuted}
          isHalfScreen={!isFullscreen}
          width={dimensions.width}
          height={dimensions.height}
          onClose={onClose}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0B0716',
    overflow: 'hidden',
    zIndex: 100,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  halfScreen: {
    flex: 1,
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  fullscreen: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 50,
  },
  webContainer: {
    flex: 1,
    backgroundColor: '#0B0716',
  },
});
