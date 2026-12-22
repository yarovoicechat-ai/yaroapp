import React, { useRef, useEffect, useState, useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView, WebViewMessageEvent } from 'react-native-webview';
import { gameBridge } from '../game/GameBridge';
import { gameSessionManager } from '../game/GameSessionManager';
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
 * Authoritative Yaro Wallet Bridge for Yaro Teen Patti.
 * - Locks PlayerBalance.setBalance to YaroServer's verified User.diamonds balance
 *   (completely ignores any dummy/demo balance from Teen Patti's separate game server).
 * - Routes every PLACE_BET through YaroServer POST /api/games/session/:id/bet before
 *   forwarding to the Teen Patti multiplayer table socket.
 * - Formats displayed coins >= 100,000 into K / M / B / T.
 */
const TEEN_PATTI_BOOTSTRAP_JS = `
(function() {
  window.__IS_YARO_NATIVE__ = true;
  window.__YARO_TP_PENDING_BETS__ = {};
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

  function renderAuthoritativeBalance(pb) {
    if (!pb) return;
    if (typeof window.__YARO_AUTHORITATIVE_BALANCE__ !== 'number' || isNaN(window.__YARO_AUTHORITATIVE_BALANCE__)) {
      return;
    }
    var authBal = Math.max(0, Math.floor(window.__YARO_AUTHORITATIVE_BALANCE__));
    var lbl = pb.balanceLabel || pb.label || (pb.node && pb.node.getComponent && pb.node.getComponent('cc.Label'));
    if (lbl && typeof lbl.string !== 'undefined') {
      lbl.string = window.__YARO_FORMAT_COINS__(authBal);
    }
  }

  function patchBalanceComponent(pb) {
    if (!pb || pb.__yaroAuthPatched) return;
    pb.__yaroAuthPatched = true;
    var origSet = pb.setBalance;
    pb.setBalance = function(_ignoredGameServerAmount, _animate) {
      // NEVER display Teen Patti game-server dummy/demo balance; always render YaroServer authoritative balance
      var authBal = (typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number' && !isNaN(window.__YARO_AUTHORITATIVE_BALANCE__))
        ? Math.max(0, Math.floor(window.__YARO_AUTHORITATIVE_BALANCE__))
        : 0;
      if (typeof origSet === 'function') {
        try { origSet.call(this, authBal, false); } catch (e) {}
      }
      renderAuthoritativeBalance(this);
    };
    renderAuthoritativeBalance(pb);
  }

  function patchNetworkComponent(net) {
    if (!net || net.__yaroWalletPatched) return;
    net.__yaroWalletPatched = true;
    var origPlaceBet = net.placeBet;
    if (typeof origPlaceBet !== 'function') return;
    net.__origPlaceBet = origPlaceBet.bind(net);
    net.placeBet = function(position, amount) {
      var amt = Math.floor(Number(amount || 0));
      if (!amt || amt <= 0) return;
      var curBal = Number(window.__YARO_AUTHORITATIVE_BALANCE__ || 0);
      if (curBal < amt) {
        if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
          window.ReactNativeWebView.postMessage(JSON.stringify({
            version: 1,
            type: 'RECHARGE_REQUEST',
            requestId: 'tp_rch_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
            sessionId: window.__YARO_SESSION_ID__ || '',
            payload: { required: amt, current: curBal },
            timestamp: Date.now()
          }));
        }
        return;
      }
      var reqId = 'tp_bet_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
      window.__YARO_TP_PENDING_BETS__[reqId] = { position: position, amount: amt, net: net };
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          version: 1,
          type: 'BET_REQUEST',
          requestId: reqId,
          sessionId: window.__YARO_SESSION_ID__ || '',
          payload: { spotId: String(position || 'B'), amount: amt, reqId: reqId },
          timestamp: Date.now()
        }));
      }
    };
  }

  window.__YARO_SYNC_TP_BALANCE__ = function(realCoins) {
    if (typeof realCoins !== 'number' || isNaN(realCoins)) return;
    var safe = Math.max(0, Math.floor(realCoins));
    window.__YARO_AUTHORITATIVE_BALANCE__ = safe;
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

  window.onNativeMessage = function(rawMsg) {
    try {
      var msg = typeof rawMsg === 'string' ? JSON.parse(rawMsg) : rawMsg;
      var payload = (msg && msg.payload) || msg || {};
      var action = payload.action;
      if (typeof payload.balanceAfter === 'number' && !isNaN(payload.balanceAfter)) {
        window.__YARO_SYNC_TP_BALANCE__(payload.balanceAfter);
      } else if (typeof payload.balance === 'number' && !isNaN(payload.balance)) {
        window.__YARO_SYNC_TP_BALANCE__(payload.balance);
      }
      if (action === 'BET_CONFIRMED' && payload.reqId) {
        var pending = window.__YARO_TP_PENDING_BETS__[payload.reqId];
        delete window.__YARO_TP_PENDING_BETS__[payload.reqId];
        if (pending && pending.net && typeof pending.net.__origPlaceBet === 'function') {
          pending.net.__origPlaceBet(pending.position, pending.amount);
        }
      } else if (action === 'BET_REJECTED' && payload.reqId) {
        delete window.__YARO_TP_PENDING_BETS__[payload.reqId];
      }
    } catch (e) {}
  };
  // GameBridge.sendToCocos delivers messages via window.__YARO_COCOS_RECEIVER__
  window.__YARO_COCOS_RECEIVER__ = window.onNativeMessage;

  var tries = 0;
  var bootTimer = setInterval(function() {
    tries++;
    if (tries > 60) {
      clearInterval(bootTimer);
      return;
    }
    try {
      var ccRef = window.cc;
      var scene = ccRef && ccRef.director && ccRef.director.getScene && ccRef.director.getScene();
      if (!scene) return;
      var pb = findCompRecursive(scene, 'PlayerBalance');
      var net = findCompRecursive(scene, 'GameNetwork');
      if (pb) patchBalanceComponent(pb);
      if (net) patchNetworkComponent(net);
      if (pb && net) {
        clearInterval(bootTimer);
      }
    } catch (e) {}
  }, 300);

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
  const hasRealBalance = typeof coinsBalance === 'number' && Number.isFinite(coinsBalance);
  const latestCoinsRef = useRef<number | undefined>(hasRealBalance ? coinsBalance : undefined);
  if (hasRealBalance) latestCoinsRef.current = coinsBalance;

  const buildTeenPattiUrl = useCallback((raw: string) => {
    let next = normalizeGameUrl(raw || '');
    if (!next) return '';
    // Ensure Teen Patti connects to the live games.yaroapp.in socket server (not localhost:3104)
    if (!/[?&](server|serverUrl|wsUrl)=/i.test(next)) {
      const sep = next.includes('?') ? '&' : '?';
      next = `${next}${sep}server=${encodeURIComponent('https://games.yaroapp.in')}`;
    }
    return next;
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

  // Live sync whenever authoritative YaroServer wallet balance changes
  useEffect(() => {
    if (
      typeof coinsBalance === 'number' &&
      Number.isFinite(coinsBalance) &&
      webViewRef.current &&
      gameSessionManager.shouldApplyExternalBalanceUpdate(coinsBalance)
    ) {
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
          const totalPayout = Number(parsed?.totalPayout || parsed?.payload?.totalPayout || 0);
          const roundId = Number(parsed?.roundId || parsed?.payload?.roundId || 0) || Date.now();
          if (totalPayout > 0) {
            // Credit verified winning payout on authoritative YaroServer wallet
            gameBridge.emit('WIN_PAYOUT', {
              spotId: 'teen_patti_win',
              multiplier: 2,
              winAmount: totalPayout,
              roundNumber: roundId,
              reqId: `tp_win_${sessionId}_${roundId}_${totalPayout}`,
            });
          } else {
            onRefreshBalance?.();
          }
          return;
        }
        // Forward BET_REQUEST, RECHARGE_REQUEST, etc. to GameSessionManager
        gameBridge.handleCocosMessage(raw);
      } catch (err) {
        console.warn('[YaroTeenPattiView] Message parse notice:', err);
      }
    },
    [sessionId, onGameReady, onClose, onRefreshBalance]
  );

  const handleRetry = () => {
    if (loadFallbackTimerRef.current) clearTimeout(loadFallbackTimerRef.current);
    setErrorState(null);
    setLoading(true);
    webViewRef.current?.reload();
  };

  return (
    <View style={styles.container}>
      {Boolean(activeUrl && hasRealBalance) && (
        <WebView
          ref={webViewRef}
          source={{ uri: activeUrl }}
          originWhitelist={['*']}
          injectedJavaScriptBeforeContentLoaded={`
            window.__YARO_SESSION_ID__ = ${JSON.stringify(sessionId || '')};
            window.__YARO_TICKET__ = ${JSON.stringify(ticket || '')};
            window.__YARO_AUTHORITATIVE_BALANCE__ = ${Math.max(0, Math.floor(Number(coinsBalance)))};
            window.__YARO_INITIAL_COINS__ = ${Math.max(0, Math.floor(Number(coinsBalance)))};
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

      {(loading || !activeUrl || !hasRealBalance) && !errorState && (
        <GameLoading
          message={!hasRealBalance ? 'Loading Wallet Balance...' : (!activeUrl ? 'Starting Yaro Teen Patti...' : 'Loading Yaro Teen Patti...')}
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
