import React, { useRef, useEffect, useState, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { gameBridge } from './GameBridge';
import { GameLoading } from './GameLoading';
import { GameError } from './GameError';
import { buildGameWebViewInitScript, normalizeGameUrl } from './gameWebViewScript';

interface GameWebViewProps {
  url: string;
  sessionId: string;
  ticket: string;
  coinsBalance?: number;
  isMuted: boolean;
  isHalfScreen: boolean;
  width: number;
  height: number;
  onGameReady?: () => void;
  onError?: (err: string) => void;
  onClose?: () => void;
}

const INJECTED_INIT_SCRIPT = buildGameWebViewInitScript();

export const GameWebView: React.FC<GameWebViewProps> = ({
  url,
  sessionId,
  ticket,
  coinsBalance,
  isMuted,
  isHalfScreen,
  width,
  height,
  onGameReady,
  onError,
  onClose,
}) => {
  const webViewRef = useRef<WebView>(null);
  const latestCoinsRef = useRef(coinsBalance);
  latestCoinsRef.current = coinsBalance;
  const [activeUrl, setActiveUrl] = useState(() => normalizeGameUrl(url));
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    setActiveUrl(normalizeGameUrl(url));
  }, [url]);

  // Bind webViewRef to bridge
  useEffect(() => {
    gameBridge.setWebViewRef(webViewRef);
    gameBridge.setSessionId(sessionId);

    const unsubReady = gameBridge.on('GAME_READY', () => {
      if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
      setLoading(false);
      const latestCoins = latestCoinsRef.current;
      if (typeof latestCoins === 'number' && !isNaN(latestCoins) && webViewRef.current) {
        webViewRef.current.injectJavaScript(`
          window.__YARO_INITIAL_COINS__ = ${latestCoins};
          window.__YARO_AUTHORITATIVE_BALANCE__ = ${latestCoins};
          if (typeof window.syncCocosBalance === 'function') {
            window.syncCocosBalance(Math.max(0, ${latestCoins} - (window.__YARO_PENDING_BETS__ || 0)));
          }
          true;
        `);
      }
      onGameReady?.();
    });

    const unsubExit = gameBridge.on('GAME_EXIT', () => {
      onClose?.();
    });

    return () => {
      unsubReady();
      unsubExit();
      gameBridge.setWebViewRef(null);
    };
  }, [sessionId, onGameReady, onClose]);

  // Handle Mute changes
  useEffect(() => {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (typeof window.setGameMuted === 'function') {
          window.setGameMuted(${isMuted});
        }
        true;
      `);
    }
  }, [isMuted]);

  // Sync Coins balance updates into Cocos WebView
  useEffect(() => {
    if (webViewRef.current && typeof coinsBalance === 'number' && !isNaN(coinsBalance)) {
      webViewRef.current.injectJavaScript(`
        window.__YARO_INITIAL_COINS__ = ${coinsBalance};
        window.__YARO_AUTHORITATIVE_BALANCE__ = ${coinsBalance};
        if (typeof window.syncCocosBalance === 'function') {
          window.syncCocosBalance(Math.max(0, ${coinsBalance} - (window.__YARO_PENDING_BETS__ || 0)));
        }
        true;
      `);
    }
  }, [coinsBalance]);

  // Handle Viewport Resize (Half-screen vs Fullscreen)
  useEffect(() => {
    if (webViewRef.current) {
      webViewRef.current.injectJavaScript(`
        if (typeof window.adaptCocosViewport === 'function') {
          window.adaptCocosViewport(${width}, ${height}, ${isHalfScreen});
        }
        true;
      `);
    }
  }, [width, height, isHalfScreen]);

  const handleMessage = useCallback((event: WebViewMessageEvent) => {
    try {
      gameBridge.handleCocosMessage(event.nativeEvent.data);
    } catch (err) {
      console.warn('[GameWebView] onMessage parsing error:', err);
    }
  }, []);

  const loadFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
    };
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
              webViewRef.current.injectJavaScript(`
                window.__YARO_INITIAL_COINS__ = ${latestCoins};
                window.__YARO_AUTHORITATIVE_BALANCE__ = ${latestCoins};
                if (typeof window.syncCocosBalance === 'function') {
                  window.syncCocosBalance(Math.max(0, ${latestCoins} - (window.__YARO_PENDING_BETS__ || 0)));
                }
                true;
              `);
            }
            if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
            loadFallbackTimerRef.current = setTimeout(() => setLoading(false), 9000);
          }}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('[GameWebView] WebView error:', nativeEvent.description);
            // If games.yaroapp.in fails (DNS or network), fallback to api.yaroapp.in static hosting
            if (activeUrl.includes('games.yaroapp.in') && !activeUrl.includes('api.yaroapp.in')) {
              const fallback = activeUrl.replace('https://games.yaroapp.in/', 'https://api.yaroapp.in/games/');
              console.log('[GameWebView] Retrying with production host fallback:', fallback);
              setActiveUrl(fallback);
              return;
            }
            setLoading(false);
            setErrorState(nativeEvent.description || 'Failed to load Cocos game');
            onError?.(nativeEvent.description);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            const reqUrl = nativeEvent.url || '';
            // Ignore subresource 404s (e.g. favicon.ico, telemetry, font-awesome webfonts) so main game is never blocked
            const isMainDoc = reqUrl.includes('/greedy-king') && !reqUrl.includes('.png') && !reqUrl.includes('.jpg') && !reqUrl.includes('.jpeg') && !reqUrl.includes('.ico') && !reqUrl.includes('.css') && !reqUrl.includes('.woff');
            if (!isMainDoc && !reqUrl.endsWith('/greedy-king/')) {
              console.warn('[GameWebView] Ignored subresource HTTP error:', nativeEvent.statusCode, reqUrl);
              return;
            }
            if (nativeEvent.statusCode >= 400) {
              console.warn('[GameWebView] HTTP error:', nativeEvent.statusCode, reqUrl);
              if (activeUrl.includes('games.yaroapp.in') && !activeUrl.includes('api.yaroapp.in')) {
                const fallback = activeUrl.replace('https://games.yaroapp.in/', 'https://api.yaroapp.in/games/');
                setActiveUrl(fallback);
                return;
              }
              setLoading(false);
              setErrorState(`HTTP Error ${nativeEvent.statusCode}`);
            }
          }}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          cacheEnabled={true}
          cacheMode="LOAD_DEFAULT"
          webviewDebuggingEnabled={true}
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          mixedContentMode="compatibility"
          hardwareAccelerationAndroidEnabled={true}
          androidLayerType="hardware"
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          originWhitelist={['*']}
          style={styles.webView}
        />
      )}

      {(loading || !activeUrl) && !errorState && (
        <GameLoading
          message={!activeUrl ? 'Starting Greedy King...' : 'Loading Greedy King...'}
          onClose={onClose}
        />
      )}

      {Boolean(errorState) && (
        <GameError
          error={errorState!}
          onRetry={handleRetry}
          onClose={() => onClose?.()}
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#1B0938',
    overflow: 'hidden',
  },
  webView: {
    flex: 1,
    backgroundColor: '#1B0938',
  },
});
