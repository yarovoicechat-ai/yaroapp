/**
 * Shared Cocos Creator WebView initialization script & URL helper.
 * Used by both GameWebView (in-room overlay) and GreedyKingWebView (standalone).
 */

export function normalizeGameUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (rawUrl.includes('api.yaroapp.in/games/')) {
    return rawUrl.replace('https://api.yaroapp.in/games/', 'https://games.yaroapp.in/');
  }
  return rawUrl;
}

export function buildGameWebViewInitScript(options?: { isGreedyKing?: boolean }): string {
  const isGreedyKing = Boolean(options?.isGreedyKing);
  return `
(function() {
  window.__IS_YARO_NATIVE__ = true;
  ${isGreedyKing ? 'window.__IS_GREEDY_KING__ = true;' : ''}
  window.__YARO_AUTHORITATIVE_BALANCE__ =
    typeof window.__YARO_INITIAL_COINS__ === 'number' && !isNaN(window.__YARO_INITIAL_COINS__)
      ? window.__YARO_INITIAL_COINS__
      : null;

  // 1. Native Message Bridge
  window.sendToNative = function(type, payload, requestId) {
    if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
      window.ReactNativeWebView.postMessage(JSON.stringify({
        version: 1,
        type: type,
        requestId: requestId || ('req_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7)),
        sessionId: window.__YARO_SESSION_ID__ || '',
        payload: payload || {},
        timestamp: Date.now()
      }));
    }
  };

  // Sync authoritative Coins balance into Cocos UI safely
  window.syncCocosBalance = function(balance) {
    var num = Number(balance);
    if (isNaN(num) || num < 0) return;
    window.__YARO_AUTHORITATIVE_BALANCE__ = num;
    if (window.gameManager) {
      window.gameManager._balance = num;
      if (window.gameManager.ui && typeof window.gameManager.ui.setBalance === 'function') {
        window.gameManager.ui.setBalance(num, false);
      }
    }
  };

  // 2. Viewport and Cocos Resolution Adaptation
  window.adaptCocosViewport = function(w, h, isHalf) {
    document.documentElement.style.width = '100%';
    document.documentElement.style.height = '100%';
    document.documentElement.style.overflow = 'hidden';
    document.documentElement.style.margin = '0';
    document.documentElement.style.padding = '0';
    if (document.body) {
      document.body.style.width = '100%';
      document.body.style.height = '100%';
      document.body.style.margin = '0';
      document.body.style.padding = '0';
      document.body.style.overflow = 'hidden';
      document.body.style.backgroundColor = '#0B0716';
    }
    var canvas = document.getElementById('GameCanvas') || document.querySelector('canvas');
    if (canvas) {
      canvas.style.width = '100%';
      canvas.style.height = '100%';
    }
    var container = document.getElementById('Cocos3dGameContainer') || document.getElementById('GameDiv');
    if (container) {
      container.style.width = '100%';
      container.style.height = '100%';
      container.style.overflow = 'hidden';
    }
    if (window.cc && window.cc.view) {
      try {
        if (typeof window.cc.view.enableAutoFullScreen === 'function') {
          window.cc.view.enableAutoFullScreen(false);
        }
        if (typeof window.cc.view.resizeWithBrowserSize === 'function') {
          window.cc.view.resizeWithBrowserSize(true);
        }
        // Policy 1 is FIXED_WIDTH (full width edge-to-edge, accurate 1:1 touch mapping)
        window.cc.view.setDesignResolutionSize(720, 1280, 1);
      } catch (e) {}
    }
    window.dispatchEvent(new Event('resize'));
  };

  var ccPollTimer = setInterval(function() {
    if (window.cc && window.cc.view) {
      try {
        window.cc.view.setDesignResolutionSize(720, 1280, 1);
        clearInterval(ccPollTimer);
      } catch (e) {}
    }
  }, 200);

  // 3. Audio Control
  window.setGameMuted = function(muted) {
    var audios = document.querySelectorAll('audio, video');
    audios.forEach(function(a) { a.muted = muted; });
  };

  // 4. Hook Cocos GameManager: spot click debounce, real Recharge redirect, & balance sync
  var initialBalanceSynced = false;
  var lastSpotClickTimes = {};
  var mgrPollTimer = setInterval(function() {
    var gm = window.gameManager;
    if (!gm) return;

    if (typeof gm._onSpotClicked === 'function' && !gm.__YARO_SPOT_WRAPPED__) {
      gm.__YARO_SPOT_WRAPPED__ = true;
      var origSpotClick = gm._onSpotClicked;
      gm._onSpotClicked = function(spot) {
        var now = Date.now();
        var key = spot && spot.spotId ? spot.spotId : 'general';
        if (lastSpotClickTimes[key] && (now - lastSpotClickTimes[key] < 150)) {
          return;
        }
        lastSpotClickTimes[key] = now;
        return origSpotClick.apply(this, arguments);
      };
    }

    if (typeof gm.onRechargeClicked === 'function' && !gm.__YARO_RECHARGE_WRAPPED__) {
      gm.__YARO_RECHARGE_WRAPPED__ = true;
      gm.onRechargeClicked = function() {
        window.sendToNative('RECHARGE_REQUEST', { source: 'greedy-king-cocos' });
      };
    }

    if (!initialBalanceSynced && typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number') {
      initialBalanceSynced = true;
      window.syncCocosBalance(window.__YARO_AUTHORITATIVE_BALANCE__);
    }

    if (gm.__YARO_SPOT_WRAPPED__ && gm.__YARO_RECHARGE_WRAPPED__) {
      clearInterval(mgrPollTimer);
    }
  }, 200);

  // 5. Intercept WebSocket for Authoritative YARO Wallet Debit
  if (typeof WebSocket !== 'undefined' && !window.__WS_INTERCEPTED__) {
    window.__WS_INTERCEPTED__ = true;
    var origSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function(data) {
      try {
        var str = typeof data === 'string' ? data : '';
        if (str && str.indexOf('PLACE_BET') !== -1) {
          var parsed = JSON.parse(str);
          if (parsed.type === 'PLACE_BET') {
            var spotId = parsed.spotId;
            var amount = Number(parsed.amount);
            var reqId = parsed.nonce || ('req_bet_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7));

            window.sendToNative('BET_REQUEST', {
              spotId: spotId,
              amount: amount,
              playerId: parsed.playerId,
              reqId: reqId
            }, reqId);
          }
        }
      } catch (err) {}
      return origSend.apply(this, arguments);
    };
  }

  // 6. Handle Native Messages (BET_CONFIRMED, BET_REJECTED, PAYOUT_CONFIRMED, UPDATE_SETTINGS)
  window.__YARO_COCOS_RECEIVER__ = function(serialized) {
    try {
      var msg = typeof serialized === 'string' ? JSON.parse(serialized) : serialized;
      if (msg && msg.payload) {
        var action = msg.payload.action;
        if (action === 'BET_CONFIRMED' || action === 'PAYOUT_CONFIRMED') {
          if (typeof msg.payload.balanceAfter === 'number') {
            window.syncCocosBalance(msg.payload.balanceAfter);
          }
        } else if (action === 'BET_REJECTED') {
          if (window.gameManager) {
            window.gameManager._balance = (window.gameManager._balance || 0) + (msg.payload.amount || 0);
            if (window.gameManager.ui) {
              window.gameManager.ui.setBalance(window.gameManager._balance, true);
            }
            if (window.gameManager.baby) {
              window.gameManager.baby.setDialogue(msg.payload.error || 'Not enough coins! Please recharge. 💰');
            }
          }
        } else if (typeof msg.payload.balance === 'number') {
          window.syncCocosBalance(msg.payload.balance);
        }
      }
    } catch (e) {}
  };
})();
true;
`;
}
