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
  window.formatCompactBalance = function(balance) {
    var num = Math.floor(Number(balance) || 0);
    if (!isFinite(num) || num < 0) return '0';
    if (num >= 1e15) return (num / 1e15).toFixed(1).replace(/\.0$/, '') + 'Q';
    if (num >= 1e12) return (num / 1e12).toFixed(1).replace(/\.0$/, '') + 'T';
    if (num >= 1e9) return (num / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    return num.toLocaleString();
  };

  window.clampTopBalanceLabel = function(ui) {
    if (!ui) return;
    var applyLabelClamp = function(lbl) {
      if (!lbl) return;
      try {
        lbl.enableWrapText = false;
        // Cocos Label.Overflow.SHRINK === 3
        lbl.overflow = 3;
        var ut = lbl.node && lbl.node.getComponent && lbl.node.getComponent('cc.UITransform');
        if (ut && ut.setContentSize) ut.setContentSize(128, 36);
      } catch (e) {}
    };
    applyLabelClamp(ui.balanceLabel);
    applyLabelClamp(ui._topBalanceLabel);
    if (!ui._topBalanceLabel && ui.node) {
      var pill = ui.node.getChildByName('pill_coins_bg');
      var topLbl = pill && pill.getChildByName('TopBalanceLabel');
      var comp = topLbl && topLbl.getComponent && topLbl.getComponent('cc.Label');
      if (comp) applyLabelClamp(comp);
    }
  };

  window.syncCocosBalance = function(balance) {
    var num = Number(balance);
    if (isNaN(num) || num < 0) return;
    window.__YARO_AUTHORITATIVE_BALANCE__ = num;
    if (window.gameManager) {
      window.gameManager._balance = num;
      if (window.gameManager.ui) {
        window.clampTopBalanceLabel(window.gameManager.ui);
        if (typeof window.gameManager.ui.setBalance === 'function') {
          window.gameManager.ui.setBalance(num, false);
        }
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
        // Policy 4 is FIXED_WIDTH in Cocos Creator 3.8.x (fits width edge-to-edge & lets _layoutForViewport fit height cleanly)
        window.cc.view.setDesignResolutionSize(720, 1280, 4);
      } catch (e) {}
    }
    if (window.gameManager && typeof window.gameManager._layoutForViewport === 'function') {
      try { window.gameManager._layoutForViewport(); } catch (e) {}
    }
    window.dispatchEvent(new Event('resize'));
  };

  var ccPollTimer = setInterval(function() {
    if (window.cc && window.cc.view) {
      try {
        window.cc.view.setDesignResolutionSize(720, 1280, 4);
        if (window.gameManager && typeof window.gameManager._layoutForViewport === 'function') {
          window.gameManager._layoutForViewport();
        }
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

    if (gm.ui && !gm.ui.__YARO_FMT_WRAPPED__) {
      gm.ui.__YARO_FMT_WRAPPED__ = true;
      gm.ui.formatNumber = function(val) {
        return window.formatCompactBalance(val);
      };
      window.clampTopBalanceLabel(gm.ui);
      if (typeof gm.ui.updateBalanceDisplay === 'function') {
        gm.ui.updateBalanceDisplay();
      }
    }

    if (typeof gm._layoutForViewport === 'function' && !gm.__YARO_LAYOUT_WRAPPED__) {
      gm.__YARO_LAYOUT_WRAPPED__ = true;
      var origLayout = gm._layoutForViewport;
      gm._layoutForViewport = function() {
        origLayout.apply(this, arguments);
        try {
          if (window.cc && window.cc.view) {
            var canvas = this.node;
            var visibleSize = window.cc.view.getVisibleSize();
            var halfH = visibleSize.height / 2;

            // Keep TopBar (Sound, Trophy, Logo, Clock, Help) at top, and place Coin Pill + '+' right below Clock/Help so nothing overlaps
            var topBar = canvas.getChildByName('TopBar');
            if (topBar) topBar.setPosition(0, halfH - 42, 0);

            var pillCoins = canvas.getChildByName('pill_coins_bg');
            if (pillCoins) pillCoins.setPosition(246, halfH - 102, 0);
            var btnPlus = canvas.getChildByName('btn_plus_green');
            if (btnPlus) btnPlus.setPosition(320, halfH - 101, 0);

            // Ensure ResultPanel (BET / TOTAL BET / WIN) and Choose Chip clear the bottom edge safely
            var resultPanel = canvas.getChildByName('ResultPanel');
            var rpY = -halfH + 62;
            if (resultPanel) resultPanel.setPosition(0, rpY, 0);

            var chipFrame = canvas.getChildByName('choose_chip_frame');
            var chipTitle = canvas.getChildByName('choose_chip_title');
            var chipFrameY = rpY + 114;
            if (chipFrame) chipFrame.setPosition(0, chipFrameY, 0);
            if (chipTitle) chipTitle.setPosition(0, chipFrameY + 68, 0);
            ['chip_50','chip_100','chip_500','chip_1k','chip_5k','chip_10k','chip_50k','chip_100k','chip_500k','chip_1m','chip_5m'].forEach(function(cn) {
              var chipNode = canvas.getChildByName(cn) || (chipFrame ? chipFrame.getChildByName(cn) : null);
              if (chipNode) chipNode.setPosition(chipNode.position.x, chipFrameY, 0);
            });

            // Re-fit Wheel cleanly between Coin Pill bottom (halfH - 136) and Choose Chip top (chipFrameY + 76)
            var topLimit = halfH - 136;
            var bottomLimit = chipFrameY + 76;
            var availableH = Math.max(380, topLimit - bottomLimit);
            var wheelCenterY = (topLimit + bottomLimit) / 2;
            var wheelScale = Math.min(0.92, Math.max(0.65, (availableH - 10) / 660));

            var wheelBase = canvas.getChildByName('wheel_base');
            if (wheelBase) { wheelBase.setPosition(0, wheelCenterY, 0); wheelBase.setScale(wheelScale, wheelScale, 1); }
            var centerHub = canvas.getChildByName('CenterHub');
            if (centerHub) { centerHub.setPosition(0, wheelCenterY, 0); centerHub.setScale(wheelScale, wheelScale, 1); }
            var stageBase = canvas.getChildByName('WheelStageBase');
            if (stageBase) { stageBase.setPosition(0, wheelCenterY - 328 * wheelScale, 0); stageBase.setScale(wheelScale, wheelScale, 1); }
            var pLeft = canvas.getChildByName('PillarLeft');
            if (pLeft) { pLeft.setPosition(-244 * wheelScale, wheelCenterY - 267 * wheelScale, 0); pLeft.setScale(wheelScale, wheelScale, 1); }
            var pRight = canvas.getChildByName('PillarRight');
            if (pRight) { pRight.setPosition(244 * wheelScale, wheelCenterY - 267 * wheelScale, 0); pRight.setScale(-wheelScale, wheelScale, 1); }

            var spotDefs = [
              { id: 'burger', angle: 90 },
              { id: 'lemon', angle: 45 },
              { id: 'taco', angle: 0 },
              { id: 'mango', angle: -45 },
              { id: 'strawberry', angle: -90 },
              { id: 'pizza', angle: -135 },
              { id: 'fruit_bowl', angle: 180 },
              { id: 'hot_dog', angle: 135 }
            ];
            var radius = 245 * wheelScale;
            var self = this;
            spotDefs.forEach(function(def) {
              var rad = (def.angle * Math.PI) / 180;
              var xc = radius * Math.cos(rad);
              var yc = wheelCenterY + radius * Math.sin(rad);
              var spot = self.bettingSpots ? self.bettingSpots.find(function(s) { return s && s.spotId === def.id; }) : null;
              if (spot) {
                if (spot.cardBg) { spot.cardBg.setPosition(xc, yc, 0); spot.cardBg.setScale(wheelScale, wheelScale, 1); }
                if (spot.iconNode) { spot.iconNode.setPosition(xc, yc + 24 * wheelScale, 0); spot.iconNode.setScale(wheelScale, wheelScale, 1); }
                var lbl = canvas.getChildByName('label_' + def.id);
                if (lbl) { lbl.setPosition(xc, yc - 18 * wheelScale, 0); lbl.setScale(wheelScale, wheelScale, 1); }
                if (spot.multiplierBadgeNode) { spot.multiplierBadgeNode.setPosition(xc, yc - 46 * wheelScale, 0); spot.multiplierBadgeNode.setScale(wheelScale, wheelScale, 1); }
                if (spot.betBadge) { spot.betBadge.setPosition(xc, yc + 76 * wheelScale, 0); spot.betBadge.setScale(wheelScale, wheelScale, 1); }
              }
            });
          }
        } catch (e) {}
      };
      try { gm._layoutForViewport(); } catch (e) {}
    }

    if (!initialBalanceSynced && typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number') {
      initialBalanceSynced = true;
      window.syncCocosBalance(window.__YARO_AUTHORITATIVE_BALANCE__);
    }

    if (gm.__YARO_SPOT_WRAPPED__ && gm.__YARO_RECHARGE_WRAPPED__ && gm.__YARO_LAYOUT_WRAPPED__ && gm.ui && gm.ui.__YARO_FMT_WRAPPED__) {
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
