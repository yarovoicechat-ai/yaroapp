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

const INJECTED_INIT_SCRIPT = buildGameWebViewInitScript();

/**
 * Half-screen Cocos Creator 3.8.x Teen Patti WebView embedded inside VoiceRoom.
 * Waits for a valid session URL + ticket before mounting WebView, filters subresource 404s,
 * and keeps Agora voice uninterrupted (default muted).
 */
export const YaroTeenPattiView: React.FC<YaroTeenPattiViewProps> = ({
  url = '',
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

  const [activeUrl, setActiveUrl] = useState(() => normalizeGameUrl(url || ''));
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = normalizeGameUrl(url || '');
    setActiveUrl(nextUrl);
    if (nextUrl) {
      setErrorState(null);
    }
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
          originWhitelist={['*']}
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
            // Reveal Cocos canvas promptly after DOM/scripts finish even if GAME_READY event is delayed
            loadFallbackTimerRef.current = setTimeout(() => setLoading(false), 2500);
          }}
          onError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            console.warn('[YaroTeenPattiView] WebView error:', nativeEvent.description);
            setLoading(false);
            setErrorState(nativeEvent.description || 'Failed to load Yaro Teen Patti');
            onError?.(nativeEvent.description);
          }}
          onHttpError={(syntheticEvent) => {
            const { nativeEvent } = syntheticEvent;
            const reqUrl = String(nativeEvent.url || '');
            // Ignore non-document subresource 404s (favicon, fonts, optional images)
            const isSubresource = /\.(png|jpg|jpeg|webp|gif|ico|css|woff2?|ttf|mp3|ogg|wav)(?:[?#]|$)/i.test(reqUrl);
            if (isSubresource || !reqUrl.includes('/teen-patti')) {
              return;
            }
            if (nativeEvent.statusCode >= 400) {
              setLoading(false);
              setErrorState(`HTTP Error ${nativeEvent.statusCode}`);
            }
          }}
          javaScriptEnabled={true}
          domStorageEnabled={true}
          cacheEnabled={true}
          cacheMode="LOAD_DEFAULT"
          allowsInlineMediaPlayback={true}
          mediaPlaybackRequiresUserAction={false}
          mixedContentMode="compatibility"
          hardwareAccelerationAndroidEnabled={true}
          androidLayerType="hardware"
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
          showsVerticalScrollIndicator={false}
          style={styles.webview}
        />
      )}

      {(loading || !activeUrl) && !errorState && (
        <GameLoading
          message={!activeUrl ? 'Starting Yaro Teen Patti...' : 'Loading Yaro Teen Patti...'}
          onClose={onClose}
        />
      )}
      {Boolean(errorState) && (
        <GameError
          error={errorState || 'Connection failed'}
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
  webview: {
    flex: 1,
    backgroundColor: '#1B0938',
  },
});

export default YaroTeenPattiView;
