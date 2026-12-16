import React, { useRef, useEffect, useState, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { gameBridge } from '../game/GameBridge';
import { gameSessionManager } from '../game/GameSessionManager';
import { GameLoading } from '../game/GameLoading';
import { GameError } from '../game/GameError';
import {
  buildCocosBalanceSyncScript,
  buildGameWebViewInitScript,
  normalizeGameUrl,
} from '../game/gameWebViewScript';

export interface YaroTeenPattiViewProps {
  url?: string;
  sessionId: string;
  ticket: string;
  coinsBalance?: number;
  isMuted?: boolean;
  isHalfScreen?: boolean;
  width?: number;
  height?: number;
  onGameReady?: () => void;
  onError?: (err: string) => void;
  onClose?: () => void;
}

const TRUSTED_ORIGINS = [
  'https://games.yaroapp.in*',
  'https://game-api.yaroapp.in*',
  'https://api.yaroapp.in*',
  'https://yaroapp.in*',
];

const INJECTED_INIT_SCRIPT = buildGameWebViewInitScript();

/**
 * Half-screen Cocos Creator 3.8.x Teen Patti WebView embedded inside VoiceRoom.
 * Passes short-lived launch ticket via injected bootstrap (never via user-controlled identity query params).
 */
export const YaroTeenPattiView: React.FC<YaroTeenPattiViewProps> = ({
  url = 'https://games.yaroapp.in/teen-patti/',
  sessionId,
  ticket,
  coinsBalance,
  isMuted = true,
  isHalfScreen = true,
  width = 0,
  height = 0,
  onGameReady,
  onError,
  onClose,
}) => {
  const webViewRef = useRef<WebView>(null);
  const latestCoinsRef = useRef(coinsBalance);
  latestCoinsRef.current = coinsBalance;
  const loadFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [activeUrl, setActiveUrl] = useState(() => normalizeGameUrl(url || 'https://games.yaroapp.in/teen-patti/'));
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    setActiveUrl(normalizeGameUrl(url || 'https://games.yaroapp.in/teen-patti/'));
  }, [url]);

  useEffect(() => {
    gameBridge.setWebViewRef(webViewRef);
    gameBridge.setSessionId(sessionId);

    const unsubReady = gameBridge.on('GAME_READY', () => {
      if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
      setLoading(false);
      const latestCoins = latestCoinsRef.current;
      if (typeof latestCoins === 'number' && !isNaN(latestCoins) && typeof webViewRef.current?.injectJavaScript === 'function') {
        webViewRef.current.injectJavaScript(buildCocosBalanceSyncScript(latestCoins));
      }
      onGameReady?.();
    });

    const unsubExit = gameBridge.on('GAME_EXIT', () => {
      onClose?.();
    });

    return () => {
      unsubReady();
      unsubExit();
      if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
      gameBridge.setWebViewRef(null);
    };
  }, [sessionId, onGameReady, onClose]);

  useEffect(() => {
    if (typeof webViewRef.current?.injectJavaScript === 'function') {
      webViewRef.current.injectJavaScript(`
        if (typeof window.setGameMuted === 'function') {
          window.setGameMuted(${Boolean(isMuted)});
        }
        true;
      `);
    }
  }, [isMuted]);

  useEffect(() => {
    if (
      typeof webViewRef.current?.injectJavaScript === 'function' &&
      typeof coinsBalance === 'number' &&
      !isNaN(coinsBalance) &&
      gameSessionManager.shouldApplyExternalBalanceUpdate(coinsBalance)
    ) {
      webViewRef.current.injectJavaScript(buildCocosBalanceSyncScript(coinsBalance));
    }
  }, [coinsBalance]);

  useEffect(() => {
    if (typeof webViewRef.current?.injectJavaScript === 'function' && width > 0 && height > 0) {
      webViewRef.current.injectJavaScript(`
        if (typeof window.adaptCocosViewport === 'function') {
          window.adaptCocosViewport(${width}, ${height}, ${Boolean(isHalfScreen)});
        }
        true;
      `);
    }
  }, [width, height, isHalfScreen]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      gameBridge.handleCocosMessage(event.nativeEvent.data);
    } catch (err) {
      console.warn('[YaroTeenPattiView] Message parsing error:', err);
    }
  }, []);

  const handleRetry = () => {
    if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
    setErrorState(null);
    setLoading(true);
    webViewRef.current?.reload();
  };

  return (
    <View style={styles.container}>
      {Boolean(activeUrl) && (
        <WebView
          ref={webViewRef}
          source={{ uri: activeUrl }}
          originWhitelist={TRUSTED_ORIGINS}
          injectedJavaScriptBeforeContentLoaded={`
            window.__YARO_SESSION_ID__ = ${JSON.stringify(sessionId || '')};
            window.__YARO_TICKET__ = ${JSON.stringify(ticket || '')};
            window.__YARO_INITIAL_COINS__ = ${typeof coinsBalance === 'number' && !isNaN(coinsBalance) ? coinsBalance : 'null'};
            ${INJECTED_INIT_SCRIPT}
          `}
          onMessage={handleMessage}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => {
            const latestCoins = latestCoinsRef.current;
            if (typeof latestCoins === 'number' && !isNaN(latestCoins) && webViewRef.current) {
              webViewRef.current.injectJavaScript(buildCocosBalanceSyncScript(latestCoins));
            }
            if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
            loadFallbackTimerRef.current = setTimeout(() => setLoading(false), 8000);
          }}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            if (activeUrl.includes('games.yaroapp.in') && !activeUrl.includes('api.yaroapp.in')) {
              setActiveUrl(activeUrl.replace('https://games.yaroapp.in/', 'https://api.yaroapp.in/games/'));
              return;
            }
            setLoading(false);
            setErrorState(nativeEvent.description || 'Failed to load Yaro Teen Patti');
            onError?.(nativeEvent.description);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            if (nativeEvent.statusCode >= 400) {
              if (activeUrl.includes('games.yaroapp.in') && !activeUrl.includes('api.yaroapp.in')) {
                setActiveUrl(activeUrl.replace('https://games.yaroapp.in/', 'https://api.yaroapp.in/games/'));
                return;
              }
              setLoading(false);
              setErrorState(`HTTP Error ${nativeEvent.statusCode}`);
            }
          }}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          mixedContentMode="never"
          style={styles.webview}
        />
      )}

      {loading && !errorState && <GameLoading gameName="Yaro Teen Patti" />}
      {Boolean(errorState) && (
        <GameError
          message={errorState || 'Connection failed'}
          onRetry={handleRetry}
          onClose={onClose}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1B0938',
  },
  webview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
});

export default YaroTeenPattiView;
