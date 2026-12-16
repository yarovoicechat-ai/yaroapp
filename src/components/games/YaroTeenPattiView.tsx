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
 * - Syncs the user's real Yaro app wallet coins into Teen Patti's PlayerBalance component.
 * - Formats balances >= 100,000 into K / M / B / T (e.g., 100K, 1.5M, 2.3B).
 * - Never injects Greedy King's monkey-patch script.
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

  window.__YARO_FORMAT_COINS__ = function(val) {
    var n = Number(val);
    if (!isFinite(n) || isNaN(n) || n <= 0) return '0';
    if (n < 100000) return Math.floor(n).toLocaleString('en-US');
    var fmt = function(v, s) {
      if (v >= 100) return Math.floor(v) + s;
      return (Math.floor(v * 10 + 1e-9) / 10).toFixed(1).replace(/\\.0+$/, '') + s;
    };
    if (n >= 1e12) return n >= 999.9e12 ? '999T+' : fmt(n / 1e12, 'T');
    if (n >= 1e9) return fmt(n / 1e9, 'B');
    if (n >= 1e6) return fmt(n / 1e6, 'M');
    return fmt(n / 1e3, 'K');
  };

  function findCompRecursive(node, name) {
    if (!node) return null;
    try {
      if (node.getComponent) {
        var c = node.getComponent(name);
        if (c) return c;
      }
      var children = node.children || [];
      for (var i = 0; i < children.length; i++) {
        var found = findCompRecursive(children[i], name);
        if (found) return found;
      }
    } catch (e) {}
    return null;
  }

  function patchBalanceComponent(pb) {
    if (!pb || pb.__yaroFmtPatched) return;
    pb.__yaroFmtPatched = true;
    var origSet = pb.setBalance;
    pb.setBalance = function(amount, animate) {
      var target = (typeof amount === 'number' && !isNaN(amount)) ? amount : Number(window.__YARO_INITIAL_COINS__ || 0);
      if (typeof origSet === 'function') {
        try { origSet.call(this, target, false); } catch (e) {}
      }
      var lbl = this.balanceLabel || this.label || (this.node && this.node.getComponent && this.node.getComponent('cc.Label'));
      if (lbl && typeof lbl.string !== 'undefined') {
        lbl.string = window.__YARO_FORMAT_COINS__(target);
      }
    };
  }

  window.__YARO_SYNC_TP_BALANCE__ = function(realCoins) {
    var safe = Math.max(0, Math.floor(Number(realCoins) || 0));
    window.__YARO_INITIAL_COINS__ = safe;
    try {
      var ccRef = window.cc;
      var scene = ccRef && ccRef.director && ccRef.director.getScene && ccRef.director.getScene();
      if (!scene) return;
      var pb = findCompRecursive(scene, 'PlayerBalance');
      if (pb) {
        patchBalanceComponent(pb);
        pb.setBalance(safe, false);
      }
    } catch (e) {}
  };

  // Periodically attach formatter & apply authoritative app coins until scene mounts
  var tries = 0;
  var bootTimer = setInterval(function() {
    tries++;
    if (tries > 40) {
      clearInterval(bootTimer);
      return;
    }
    try {
      var ccRef = window.cc;
      var scene = ccRef && ccRef.director && ccRef.director.getScene && ccRef.director.getScene();
      if (!scene) return;
      var pb = findCompRecursive(scene, 'PlayerBalance');
      if (pb) {
        patchBalanceComponent(pb);
        if (typeof window.__YARO_INITIAL_COINS__ === 'number') {
          pb.setBalance(window.__YARO_INITIAL_COINS__, false);
        }
        clearInterval(bootTimer);
      }
    } catch (e) {}
  }, 350);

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
  const latestCoinsRef = useRef(coinsBalance);
  latestCoinsRef.current = coinsBalance;

  const buildTeenPattiUrl = useCallback((raw: string, initialCoins?: number) => {
    let next = normalizeGameUrl(raw || '');
    if (!next) return '';
    // Ensure Teen Patti connects to the live games.yaroapp.in socket server (not localhost:3104)
    if (!/[?&](server|serverUrl|wsUrl)=/i.test(next)) {
      const sep = next.includes('?') ? '&' : '?';
      next = `${next}${sep}server=${encodeURIComponent('https://games.yaroapp.in')}`;
    }
    // Pass the user's real Yaro app coins instead of letting Teen Patti default to 100,000
    const safeCoins = Math.max(0, Math.floor(Number(initialCoins ?? 0) || 0));
    if (!/[?&]chips=/i.test(next)) {
      const sep = next.includes('?') ? '&' : '?';
      next = `${next}${sep}chips=${safeCoins}`;
    }
    return next;
  }, []);

  const [activeUrl, setActiveUrl] = useState(() => buildTeenPattiUrl(url, coinsBalance));
  const [loading, setLoading] = useState(true);
  const [errorState, setErrorState] = useState<string | null>(null);

  useEffect(() => {
    const nextUrl = buildTeenPattiUrl(url, latestCoinsRef.current);
    setActiveUrl(nextUrl);
    if (nextUrl) {
      setErrorState(null);
    }
  }, [url, buildTeenPattiUrl]);

  // Keep Teen Patti balance synced whenever the user's real Yaro app wallet changes
  useEffect(() => {
    if (typeof coinsBalance === 'number' && !isNaN(coinsBalance) && webViewRef.current) {
      const safeCoins = Math.max(0, Math.floor(coinsBalance));
      webViewRef.current.injectJavaScript(`
        if (typeof window.__YARO_SYNC_TP_BALANCE__ === 'function') {
          window.__YARO_SYNC_TP_BALANCE__(${safeCoins});
        }
        true;
      `);
    }
  }, [coinsBalance]);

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
          if (typeof latestCoinsRef.current === 'number' && webViewRef.current) {
            const safeCoins = Math.max(0, Math.floor(latestCoinsRef.current));
            webViewRef.current.injectJavaScript(`
              if (typeof window.__YARO_SYNC_TP_BALANCE__ === 'function') {
                window.__YARO_SYNC_TP_BALANCE__(${safeCoins});
              }
              true;
            `);
          }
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
            window.__YARO_INITIAL_COINS__ = ${typeof coinsBalance === 'number' && !isNaN(coinsBalance) ? Math.max(0, Math.floor(coinsBalance)) : 0};
            ${TEEN_PATTI_BOOTSTRAP_JS}
          `}
          onMessage={handleMessage}
          onLoadStart={() => setLoading(true)}
          onLoadEnd={() => {
            if (typeof latestCoinsRef.current === 'number' && webViewRef.current) {
              const safeCoins = Math.max(0, Math.floor(latestCoinsRef.current));
              webViewRef.current.injectJavaScript(`
                if (typeof window.__YARO_SYNC_TP_BALANCE__ === 'function') {
                  window.__YARO_SYNC_TP_BALANCE__(${safeCoins});
                }
                true;
              `);
            }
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
