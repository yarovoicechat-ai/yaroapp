import React, { useRef, useEffect, useState, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { gameBridge } from '../game/GameBridge';
import { GameLoading } from '../game/GameLoading';
import { GameError } from '../game/GameError';
import { normalizeGameUrl } from '../game/gameWebViewScript';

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
  onRefreshBalance?: () => void;
}

/**
 * Clean, lightweight bootstrap for Yaro Teen Patti.
 * IMPORTANT: Do NOT inject Greedy King's buildGameWebViewInitScript() here,
 * because Teen Patti has its own YaroBridge + GameNetwork Socket.IO engine.
 */
const TEEN_PATTI_BOOTSTRAP_JS = `
(function() {
  window.__IS_YARO_NATIVE__ = true;
  try {
    if (!document.getElementById('yaro-tp-bg')) {
      var st = document.createElement('style');
      st.id = 'yaro-tp-bg';
      st.textContent = 'html,body,#GameDiv,#Cocos3dGameContainer,#GameCanvas{background:#120726!important;margin:0;padding:0;overflow:hidden;}';
      (document.head || document.documentElement).appendChild(st);
    }
  } catch (e) {}
  true;
})();
`;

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
  onRefreshBalance,
}) => {
  const webViewRef = useRef<WebView>(null);
  const loadFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const buildTeenPattiUrl = useCallback((raw: string) => {
    const base = normalizeGameUrl(raw || '');
    if (!base) return '';
    // Ensure Teen Patti connects to the live games.yaroapp.in socket server (not localhost:3104)
    if (!/[?&](server|serverUrl|wsUrl)=/i.test(base)) {
      const sep = base.includes('?') ? '&' : '?';
      return `${base}${sep}server=${encodeURIComponent('https://games.yaroapp.in')}`;
    }
    return base;
  }, []);

  const [activeUrl, setActiveUrl] = useState(() => buildTeenPattiUrl(url));
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = buildTeenPattiUrl(url);
    setActiveUrl(nextUrl);
    if (nextUrl) {
      setErrorState(null);
    }
  }, [url, buildTeenPattiUrl]);

  useEffect(() => {
    gameBridge.setWebViewRef(webViewRef);
    gameBridge.setSessionId(sessionId);

    return () => {
      if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
      gameBridge.setWebViewRef(null);
    };
  }, [sessionId]);

  const handleMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const raw = event?.nativeEvent?.data;
      if (!raw) return;
      try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        const type = String(parsed?.type || '').toUpperCase();
        if (type === 'GAME_READY') {
          if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
          setLoading(false);
          onGameReady?.();
          return;
        }
        if (type === 'EXIT_GAME' || type === 'GAME_EXIT') {
          onClose?.();
          return;
        }
        if (type === 'ROUND_COMPLETED') {
          onRefreshBalance?.();
          return;
        }
        gameBridge.handleCocosMessage(raw);
      } catch (err) {
        console.warn('[YaroTeenPattiView] Message parse notice:', err);
      }
    },
    [onGameReady, onClose, onRefreshBalance]
  );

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
            ${TEEN_PATTI_BOOTSTRAP_JS}
          `}
          onMessage={handleMessage}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => {
            if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
            loadFallbackTimerRef.current = setTimeout(() => setLoading(false), 2200);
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
    backgroundColor: '#120726',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
    backgroundColor: '#120726',
  },
});

export default YaroTeenPattiView;
