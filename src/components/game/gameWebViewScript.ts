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

/**
 * Generates an inline JS snippet to sync authoritative wallet coins into Cocos
 * without clobbering optimistic in-flight bet deductions.
 */
export function buildCocosBalanceSyncScript(coinsBalance: number): string {
  const safeCoins = Math.max(0, Math.floor(Number(coinsBalance) || 0));
  return `
    window.__YARO_INITIAL_COINS__ = ${safeCoins};
    if (!window.__YARO_PENDING_BETS__ && !window.__YARO_PENDING_WIN__) {
      window.__YARO_SERVER_BALANCE__ = ${safeCoins};
      window.__YARO_AUTHORITATIVE_BALANCE__ = ${safeCoins};
      if (typeof window.syncCocosBalance === 'function') {
        window.syncCocosBalance(${safeCoins}, true);
      }
    }
    true;
  `;
}

export function buildGameWebViewInitScript(options?: { isGreedyKing?: boolean }): string {
  const isGreedyKing = Boolean(options?.isGreedyKing);
  return `
(function() {
  window.__IS_YARO_NATIVE__ = true;
  ${isGreedyKing ? 'window.__IS_GREEDY_KING__ = true;' : ''}
  window.__YARO_SERVER_BALANCE__ =
    typeof window.__YARO_INITIAL_COINS__ === 'number' && !isNaN(window.__YARO_INITIAL_COINS__)
      ? window.__YARO_INITIAL_COINS__
      : null;
  window.__YARO_AUTHORITATIVE_BALANCE__ = window.__YARO_SERVER_BALANCE__;
  window.__YARO_PENDING_BETS__ = window.__YARO_PENDING_BETS__ || 0;
  window.__YARO_PENDING_WIN__ = window.__YARO_PENDING_WIN__ || 0;
  window.__YARO_COMPUTE_DISPLAY_BALANCE__ = function() {
    var srv =
      typeof window.__YARO_SERVER_BALANCE__ === 'number' && !isNaN(window.__YARO_SERVER_BALANCE__)
        ? window.__YARO_SERVER_BALANCE__
        : (typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number' && !isNaN(window.__YARO_AUTHORITATIVE_BALANCE__)
            ? window.__YARO_AUTHORITATIVE_BALANCE__
            : 0);
    return Math.max(0, srv - (window.__YARO_PENDING_BETS__ || 0) + (window.__YARO_PENDING_WIN__ || 0));
  };

  // Prevent white/black canvas flash during WebView bootstrap
  (function applyCarnivalBackdrop() {
    var injectStyle = function() {
      try {
        if (document.getElementById('yaro-anti-black')) return;
        var st = document.createElement('style');
        st.id = 'yaro-anti-black';
        st.textContent = 'html,body,#GameDiv,#Cocos3dGameContainer,#GameCanvas{background:#1B0938!important;}';
        (document.head || document.documentElement).appendChild(st);
      } catch (e) {}
    };
    injectStyle();
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', injectStyle, { once: true });
    }
  })();

  // 1. Native Message Bridge
  window.__YARO_SENT_PAYOUT_ROUNDS__ = window.__YARO_SENT_PAYOUT_ROUNDS__ || {};
  window.__YARO_LAST_PAYOUT_SENT_AT__ = window.__YARO_LAST_PAYOUT_SENT_AT__ || 0;
  window.sendToNative = function(type, payload, requestId) {
    if (type === 'WIN_PAYOUT' || type === 'ROUND_WIN') {
      var gmRef = window.gameManager;
      var roundKey = String((payload && (payload.roundNumber || payload.roundId)) || (gmRef && gmRef.__yaroRoundId) || 0);
      var winAmt = Number((payload && (payload.winAmount || payload.wonAmount)) || 0);
      if (winAmt <= 0) return;
      var nowTs = Date.now();
      if (window.__YARO_SENT_PAYOUT_ROUNDS__[roundKey] || (roundKey === '0' && nowTs - window.__YARO_LAST_PAYOUT_SENT_AT__ < 3500)) {
        return;
      }
      window.__YARO_SENT_PAYOUT_ROUNDS__[roundKey] = true;
      window.__YARO_LAST_PAYOUT_SENT_AT__ = nowTs;
    }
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
    if (num >= 999.9e12) return '999T+';
    if (num >= 1e12) {
      var t = num / 1e12;
      return (t >= 100 ? Math.floor(t) : t.toFixed(1).replace(/\.0$/, '')) + 'T';
    }
    if (num >= 1e9) {
      var b = num / 1e9;
      return (b >= 100 ? Math.floor(b) : b.toFixed(1).replace(/\.0$/, '')) + 'B';
    }
    return num.toLocaleString();
  };

  window.clampTopBalanceLabel = function(ui) {
    if (!ui) return;
    var applyLabelClamp = function(lbl, xPos, w) {
      if (!lbl) return;
      try {
        var txtLen = String(lbl.string || '').length;
        var fs = txtLen >= 11 ? 13 : txtLen >= 9 ? 15 : txtLen >= 7 ? 17 : 19;
        lbl.enableWrapText = false;
        // Cocos Label.Overflow.NONE === 0 prevents comma wrapping onto 2 lines inside the pill
        lbl.overflow = 0;
        lbl.fontSize = fs;
        lbl.lineHeight = fs + 4;
        lbl.horizontalAlign = 1;
        lbl.verticalAlign = 1;
        if (typeof xPos === 'number' && lbl.node) {
          lbl.node.setPosition(xPos, 0, 0);
        }
        var ut = lbl.node && lbl.node.getComponent && lbl.node.getComponent('cc.UITransform');
        if (ut && ut.setContentSize) ut.setContentSize(w || 88, 24);
      } catch (e) {}
    };
    applyLabelClamp(ui.balanceLabel);
    applyLabelClamp(ui._topBalanceLabel, 15, 88);
    if (ui.node) {
      var pill = ui.node.getChildByName('pill_coins_bg');
      var topLbl = pill && pill.getChildByName('TopBalanceLabel');
      var comp = topLbl && topLbl.getComponent && topLbl.getComponent('cc.Label');
      if (comp) applyLabelClamp(comp, 15, 88);
      var rp = ui.node.getChildByName('ResultPanel');
      var winCard = rp && rp.getChildByName('Card_WIN');
      var winNode = winCard && winCard.getChildByName('WinAmountLbl');
      var winComp = winNode && winNode.getComponent && winNode.getComponent('cc.Label');
      if (winComp) {
        try {
          var wLen = String(winComp.string || '').length;
          var wFs = wLen >= 9 ? 15 : wLen >= 7 ? 18 : wLen >= 6 ? 20 : 24;
          winComp.enableWrapText = false;
          winComp.overflow = 0;
          winComp.fontSize = wFs;
          winComp.lineHeight = wFs + 4;
          winNode.setPosition(22, 0, 0);
        } catch (e) {}
      }
    }
  };

  window.syncCocosBalance = function(balance, isServerConfirmed) {
    var num = Math.max(0, Math.floor(Number(balance) || 0));
    if (isNaN(num)) return;
    if (isServerConfirmed === true || typeof window.__YARO_SERVER_BALANCE__ !== 'number' || isNaN(window.__YARO_SERVER_BALANCE__)) {
      window.__YARO_SERVER_BALANCE__ = num;
    }
    var displayNum = isServerConfirmed === true ? window.__YARO_COMPUTE_DISPLAY_BALANCE__() : num;
    window.__YARO_AUTHORITATIVE_BALANCE__ = displayNum;
    var gm = window.gameManager;
    if (gm) {
      gm._balance = displayNum;
      if (gm.ui) {
        try {
          if (window.cc && window.cc.Tween) {
            window.cc.Tween.stopAllByTarget(gm.ui);
          }
        } catch (e) {}
        gm.ui._displayBalance = displayNum;
        gm.ui._targetBalance = displayNum;
        window.clampTopBalanceLabel(gm.ui);
        if (typeof gm.ui.__yaroOrigSetBalance === 'function') {
          gm.ui.__yaroOrigSetBalance.call(gm.ui, displayNum, false);
        } else if (typeof gm.ui.setBalance === 'function') {
          gm.ui.setBalance(displayNum, false);
        }
        if (typeof gm.ui.updateBalanceDisplay === 'function') {
          gm.ui.updateBalanceDisplay();
        }
        var formatted = window.formatCompactBalance(displayNum);
        if (gm.ui.balanceLabel) {
          gm.ui.balanceLabel.string = formatted;
        }
        if (gm.ui._topBalanceLabel) {
          gm.ui._topBalanceLabel.string = formatted;
          gm.__YARO_TOP_PILL_SYNCED__ = true;
        } else if (gm.ui.node) {
          var pill = gm.ui.node.getChildByName('pill_coins_bg');
          var topLbl = pill && pill.getChildByName('TopBalanceLabel');
          var comp = topLbl && topLbl.getComponent && topLbl.getComponent('cc.Label');
          if (comp) {
            comp.string = formatted;
            gm.ui._topBalanceLabel = comp;
            gm.__YARO_TOP_PILL_SYNCED__ = true;
          }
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
      document.body.style.backgroundColor = '#1B0938';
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
    window.dispatchEvent(new Event('resize'));
    if (window.gameManager && typeof window.gameManager._layoutForViewport === 'function') {
      try { window.gameManager._layoutForViewport(); } catch (e) {}
    }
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
  }, 50);

  // 3. Audio Control
  window.setGameMuted = function(muted) {
    var audios = document.querySelectorAll('audio, video');
    audios.forEach(function(a) { a.muted = muted; });
  };

  // 4. Hook Cocos GameManager: fast optimistic rapid betting, real Recharge redirect, & balance sync
  var initialBalanceSynced = false;
  var lastSpotClickTimes = {};
  window.__YARO_PENDING_BETS__ = 0;
  window.__YARO_PENDING_NONCES__ = {};
  var mgrPollTimer = setInterval(function() {
    var gm = window.gameManager;
    if (!gm) return;
    if (!gm.__YARO_INIT_BAL_CLEARED__) {
      gm.__YARO_INIT_BAL_CLEARED__ = true;
      var initAuth = typeof window.__YARO_SERVER_BALANCE__ === 'number'
        ? window.__YARO_SERVER_BALANCE__
        : (typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number' ? window.__YARO_AUTHORITATIVE_BALANCE__ : 0);
      window.syncCocosBalance(initAuth, true);
    }

    // Remove Cocos 350ms BettingSpot._onTouched delay & stack-free bounce tween so rapid clicks feel instant
    if (gm.bettingSpots && gm.bettingSpots.length > 0 && !gm.__YARO_FAST_SPOTS_WRAPPED__) {
      gm.__YARO_FAST_SPOTS_WRAPPED__ = true;
      gm.bettingSpots.forEach(function(sp) {
        if (!sp) return;
        sp._lastTouchTime = 0;
        sp._onTouched = function(ev) {
          if (ev) ev.propagationStopped = true;
          var now = Date.now();
          if (now - (this._lastTouchTime || 0) < 25) return;
          this._lastTouchTime = now;
          if (this._onClickCallback) this._onClickCallback(this);
        };
        if (typeof sp._hookTouch === 'function' && sp.node) {
          sp._hookTouch(sp.node);
        }
        if (typeof sp.addBet === 'function' && !sp.__YARO_FAST_ADDBET__) {
          sp.__YARO_FAST_ADDBET__ = true;
          var origAddBet = sp.addBet;
          sp.addBet = function(amt) {
            try {
              if (window.cc && window.cc.Tween) {
                if (this.node) window.cc.Tween.stopAllByTarget(this.node);
                if (this.betBadge) window.cc.Tween.stopAllByTarget(this.betBadge);
              }
            } catch (e) {}
            return origAddBet.apply(this, arguments);
          };
        }
      });
    }

    if (typeof gm._onSpotClicked === 'function' && !gm.__YARO_SPOT_WRAPPED__) {
      gm.__YARO_SPOT_WRAPPED__ = true;
      var origSpotClick = gm._onSpotClicked;
      gm._onSpotClicked = function(spot) {
        var now = Date.now();
        var key = spot && spot.spotId ? spot.spotId : 'general';
        if (lastSpotClickTimes[key] && (now - lastSpotClickTimes[key] < 25)) {
          return;
        }
        lastSpotClickTimes[key] = now;
        return origSpotClick.apply(this, arguments);
      };
    }

    // Bypass Cocos 250ms placeBet throttle and update spot/totalBet/balance optimistically in <1ms
    if (typeof gm.placeBet === 'function' && !gm.__YARO_PLACEBET_WRAPPED__) {
      gm.__YARO_PLACEBET_WRAPPED__ = true;
      gm.placeBet = function(spotId, customAmt) {
        if (!this.bettingSpots || this.bettingSpots.length === 0) {
          if (typeof this._setupBettingSpots === 'function') this._setupBettingSpots(this.node);
        }
        var spot = this.bettingSpots ? this.bettingSpots.find(function(s) { return s && s.spotId === spotId; }) : null;
        if (!spot) return false;
        if (this._state !== 'BETTING') {
          if (this.ui && typeof this.ui.setStatus === 'function') this.ui.setStatus('Betting phase closed');
          return false;
        }
        var amt = customAmt !== undefined ? Number(customAmt) : (this.chipSelector ? Number(this.chipSelector.selectedAmount) : 100);
        if (!amt || amt <= 0) return false;
        var curBal = typeof window.__YARO_COMPUTE_DISPLAY_BALANCE__ === 'function'
          ? window.__YARO_COMPUTE_DISPLAY_BALANCE__()
          : Number(this._balance || 0);
        if (curBal < amt) {
          if (this.ui && typeof this.ui.setStatus === 'function') {
            this.ui.setStatus('Insufficient coins! Have ' + curBal + ', need ' + amt);
          }
          if (this.baby && typeof this.baby.setDialogue === 'function') {
            this.baby.setDialogue('Not enough coins! Tap (+) to recharge! 💰');
          }
          return false;
        }

        var reqId = 'req_bet_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
        window.__YARO_PENDING_NONCES__[reqId] = { spotId: spot.spotId, amount: amt };
        window.__YARO_PENDING_BETS__ = (window.__YARO_PENDING_BETS__ || 0) + amt;

        // Instant optimistic feedback: show chip + deduct balance + update TOTAL BET immediately
        spot.addBet(amt);
        window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
        if (this.audio && typeof this.audio.playChipSound === 'function') this.audio.playChipSound();
        if (this.ui) {
          if (typeof this.ui.setStatus === 'function') this.ui.setStatus('Bet Accepted');
          if (typeof this.ui.setTotalBet === 'function' && typeof this.getTotalBet === 'function') {
            this.ui.setTotalBet(this.getTotalBet());
          }
        }

        if (this.network && this.network.isConnected) {
          // WebSocket.prototype.send intercepts PLACE_BET and forwards BET_REQUEST with reqId to native
          this.network.placeBet(spot.spotId, amt, reqId);
        } else {
          window.sendToNative('BET_REQUEST', {
            spotId: spot.spotId,
            amount: amt,
            roundNumber: Number(this.__yaroRoundId) || 1,
            playerId: this.network ? this.network.playerId : '',
            reqId: reqId
          }, reqId);
        }
        return true;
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
      if (typeof gm.ui.setBalance === 'function') {
        gm.ui.__yaroOrigSetBalance = gm.ui.setBalance;
        gm.ui.setBalance = function(val) {
          var displayBal =
            typeof window.__YARO_SERVER_BALANCE__ === 'number' && !isNaN(window.__YARO_SERVER_BALANCE__)
              ? window.__YARO_COMPUTE_DISPLAY_BALANCE__()
              : Math.max(0, Math.floor(Number(val) || 0));
          this._targetBalance = displayBal;
          this._displayBalance = displayBal;
          if (typeof this.updateBalanceDisplay === 'function') {
            this.updateBalanceDisplay();
          }
          window.clampTopBalanceLabel(this);
        };
      }
      if (typeof gm.ui.setWin === 'function') {
        var origSetWin = gm.ui.setWin;
        gm.ui.setWin = function() {
          var out = origSetWin.apply(this, arguments);
          window.clampTopBalanceLabel(this);
          return out;
        };
      }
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

            // Fill full viewport height so there are no dark gaps above/below stage curtains
            var bgNode = canvas.getChildByName('Background');
            if (bgNode) {
              bgNode.setPosition(0, 0, 0);
              var bgScale = Math.max(1, visibleSize.height / 1280, visibleSize.width / 720);
              bgNode.setScale(bgScale, bgScale, 1);
            }

            // 1. Keep TopBar (Sound, Trophy, Logo, Clock, Help) lower so Cut (X) fits cleanly above ? with zero overlap
            var topBar = canvas.getChildByName('TopBar');
            if (topBar) {
              topBar.setPosition(0, halfH - 98, 0);
              topBar.setScale(0.86, 0.86, 1);
              var logoNode = topBar.getChildByName('GameLogo');
              if (logoNode) {
                logoNode.setPosition(0, 0, 0);
                logoNode.setScale(0.92, 0.92, 1);
              }
            }

            // 1b. Cut / Close (X) icon centered cleanly ABOVE ? (HelpBtn) with clear vertical gap
            try {
              var helpNode = topBar ? topBar.getChildByName('HelpBtn') : null;
              var cutX = helpNode ? (topBar.position.x + helpNode.position.x * 0.86) : 275;
              var cutY = halfH - 22;
              var cutBtn = canvas.getChildByName('YaroCutCloseBtn');
              if (!cutBtn && window.cc && window.cc.Node) {
                cutBtn = new window.cc.Node('YaroCutCloseBtn');
                var cutUt = cutBtn.addComponent('cc.UITransform');
                if (cutUt && cutUt.setContentSize) cutUt.setContentSize(38, 38);
                var cutG = cutBtn.addComponent('cc.Graphics');
                if (cutG && window.cc.Color) {
                  cutG.fillColor = new window.cc.Color(42, 12, 82, 235);
                  cutG.circle(0, 0, 15);
                  cutG.fill();
                  cutG.strokeColor = new window.cc.Color(255, 200, 60, 255);
                  cutG.lineWidth = 2.2;
                  cutG.stroke();
                }
                var cutLblNode = new window.cc.Node('XLabel');
                var cutLblUt = cutLblNode.addComponent('cc.UITransform');
                if (cutLblUt && cutLblUt.setContentSize) cutLblUt.setContentSize(30, 30);
                var cutLbl = cutLblNode.addComponent('cc.Label');
                if (cutLbl && window.cc.Color) {
                  cutLbl.string = '✕';
                  cutLbl.fontSize = 18;
                  cutLbl.lineHeight = 20;
                  cutLbl.isBold = true;
                  cutLbl.color = new window.cc.Color(255, 255, 255, 255);
                  cutLbl.horizontalAlign = 1;
                  cutLbl.verticalAlign = 1;
                }
                cutBtn.addChild(cutLblNode);
                var uiLayer = canvas.layer || 33554432;
                cutBtn.layer = uiLayer;
                cutLblNode.layer = uiLayer;
                cutBtn.on('touch-end', function(ev) {
                  if (ev) ev.propagationStopped = true;
                  window.sendToNative('GAME_EXIT', { source: 'greedy-king-cut' });
                });
                canvas.addChild(cutBtn);
                if (topBar) {
                  cutBtn.setSiblingIndex(topBar.getSiblingIndex() + 1);
                }
              }
              if (cutBtn) {
                cutBtn.active = true;
                cutBtn.setPosition(cutX, cutY, 0);
                cutBtn.setScale(1, 1, 1);
              }
            } catch (cutErr) {}

            // 2. Make Coin Pill LARGER (1.08x) and place it LOWER below Clock/Help so nothing overlaps
            var pillCoinsY = halfH - 160;
            var pillCoins = canvas.getChildByName('pill_coins_bg');
            if (pillCoins) {
              pillCoins.active = true;
              pillCoins.setPosition(228, pillCoinsY, 0);
              pillCoins.setScale(1.08, 1.08, 1);
            }
            var btnPlus = canvas.getChildByName('btn_plus_green');
            if (btnPlus) {
              btnPlus.active = true;
              btnPlus.setPosition(306, pillCoinsY + 1, 0);
              btnPlus.setScale(1.08, 1.08, 1);
            }
            if (this.ui) {
              window.clampTopBalanceLabel(this.ui);
            }

            // 3. Hide stray static res_pizza sprite on Canvas so it never floats over ResultPanel
            var resPizza = canvas.getChildByName('res_pizza');
            if (resPizza) resPizza.active = false;

            // 4. Show HistoryBar (Result row + 8 recent winning badges) slightly bigger at the bottom
            var historyBar = canvas.getChildByName('HistoryBar') || (this.ui ? this.ui.historyContainer : null);
            var historyY = -halfH + 86;
            if (historyBar) {
              historyBar.active = true;
              historyBar.setPosition(0, historyY, 0);
              historyBar.setScale(0.97, 0.97, 1);
              var hIcon = historyBar.getChildByName('HIcon');
              if (hIcon) hIcon.setPosition(-284, -45, 0);
              for (var hi = 0; hi < 8; hi++) {
                var hb = historyBar.getChildByName('HistoryBadge_' + hi);
                if (hb) hb.setPosition(-218 + hi * 64, -45, 0);
              }
              var hArrow = historyBar.getChildByName('HistoryArrowBtn');
              if (hArrow) {
                hArrow.setPosition(298, -45, 0);
                if (!hArrow.__YARO_HIST_WIRED__ && this.ui && typeof this.ui.showHistoryModal === 'function') {
                  hArrow.__YARO_HIST_WIRED__ = true;
                  var mgrRef = this;
                  hArrow.on('touch-end', function() {
                    mgrRef.ui.showHistoryModal(mgrRef._history || []);
                  });
                }
              }
            }

            // 5. ResultPanel (BET / TOTAL BET / WIN) slightly bigger right above HistoryBar
            var resultPanel = canvas.getChildByName('ResultPanel');
            var rpY = -halfH + 162;
            if (resultPanel) {
              resultPanel.active = true;
              resultPanel.setPosition(0, rpY, 0);
              resultPanel.setScale(0.97, 0.97, 1);
              var rpUt = resultPanel.getComponent && resultPanel.getComponent('cc.UITransform');
              if (rpUt && rpUt.setContentSize) {
                rpUt.setContentSize(690, 104);
                rpUt.setAnchorPoint(0.5, 0.5);
              }
            }

            // 6. Choose Chip Frame & chips slightly bigger right above ResultPanel (all 7 visible chips fit cleanly inside frame, no side leak!)
            var chipFrame = canvas.getChildByName('choose_chip_frame');
            var chipTitle = canvas.getChildByName('choose_chip_title');
            var chipFrameY = -halfH + 284;
            this.__YARO_CHIP_Y__ = chipFrameY;
            if (chipFrame) {
              chipFrame.setPosition(0, chipFrameY, 0);
              chipFrame.setScale(0.96, 0.95, 1);
            }
            if (chipTitle) {
              chipTitle.setPosition(0, chipFrameY + 64, 0);
              chipTitle.setScale(0.93, 0.93, 1);
            }

            // Normalize chip spacing (step 82px from -246 to +246) so bigger chips stay cleanly inside frame edges
            var cs = this.chipSelector;
            var selIdx = cs && typeof cs._selectedIndex === 'number' ? cs._selectedIndex : 0;
            var chipList = (cs && cs.chipNodes && cs.chipNodes.length)
              ? cs.chipNodes
              : ['chip_50','chip_100','chip_500','chip_1k','chip_5k','chip_10k','chip_50k','chip_100k','chip_500k','chip_1m','chip_5m']
                  .map(function(cn) { return canvas.getChildByName(cn) || (chipFrame ? chipFrame.getChildByName(cn) : null); })
                  .filter(Boolean);
            var chipStep = 82;
            var chipStartX = -246;
            if (cs) {
              cs._baseX = chipList.map(function(_, idx) { return chipStartX + idx * chipStep; });
              cs._maxScroll = 0;
              var span = (chipList.length - 1) * chipStep;
              cs._minScroll = Math.min(0, 492 - span);
            }
            var scrollOff = cs && typeof cs._scrollOffset === 'number' ? cs._scrollOffset : 0;
            chipList.forEach(function(chipNode, idx) {
              var isSel = idx === selIdx;
              var cx = chipStartX + idx * chipStep + scrollOff;
              chipNode.setPosition(cx, chipFrameY + (isSel ? 7 : 0), 0);
              var sc = isSel ? 1.06 : 0.90;
              chipNode.setScale(sc, sc, 1);
              chipNode.active = Math.abs(cx) <= 262;
            });
            if (cs && cs._glowNode && chipList[selIdx]) {
              var curSel = chipList[selIdx];
              cs._glowNode.setPosition(curSel.position.x, chipFrameY + 7, 0);
              cs._glowNode.setScale(0.92, 0.92, 1);
              cs._glowNode.active = curSel.active;
            }

            // 7. Scale & strictly center Ferris Wheel + Stage + Pillars inside remaining 75% space
            var topLimit = halfH - 145;
            var pillCoinsBottom = pillCoinsY - 42;
            var bottomLimit = chipFrameY + 90;
            var availableH = Math.max(300, topLimit - bottomLimit);
            var midY = (topLimit + bottomLimit) / 2;
            var scaleByH = (availableH - 16) / 722;
            var scaleByCoin = (pillCoinsBottom - 12 - midY) / 288;
            var wheelScale = Math.min(0.84, Math.max(0.48, Math.min(scaleByH, scaleByCoin)));
            var wheelCenterY = midY + 21 * wheelScale;

            var wheelBase = canvas.getChildByName('wheel_base');
            if (wheelBase) {
              var wbUt = wheelBase.getComponent && wheelBase.getComponent('cc.UITransform');
              if (wbUt && wbUt.setAnchorPoint) wbUt.setAnchorPoint(0.5, 0.5);
              wheelBase.setPosition(0, wheelCenterY, 0);
              wheelBase.setScale(wheelScale, wheelScale, 1);
            }
            var centerHub = canvas.getChildByName('CenterHub');
            if (centerHub) {
              var chUt = centerHub.getComponent && centerHub.getComponent('cc.UITransform');
              if (chUt && chUt.setAnchorPoint) chUt.setAnchorPoint(0.5, 0.5);
              centerHub.setPosition(0, wheelCenterY, 0);
              centerHub.setScale(wheelScale, wheelScale, 1);
            }
            var stageBase = canvas.getChildByName('WheelStageBase');
            if (stageBase) {
              var sbUt = stageBase.getComponent && stageBase.getComponent('cc.UITransform');
              if (sbUt && sbUt.setAnchorPoint) sbUt.setAnchorPoint(0.5, 0.5);
              stageBase.setPosition(0, wheelCenterY - 328 * wheelScale, 0);
              stageBase.setScale(wheelScale, wheelScale, 1);
            }
            var pLeft = canvas.getChildByName('PillarLeft');
            if (pLeft) { pLeft.setPosition(-244 * wheelScale, wheelCenterY - 267 * wheelScale, 0); pLeft.setScale(wheelScale, wheelScale, 1); }
            var pRight = canvas.getChildByName('PillarRight');
            if (pRight) { pRight.setPosition(244 * wheelScale, wheelCenterY - 267 * wheelScale, 0); pRight.setScale(-wheelScale, wheelScale, 1); }
            if (this._glowHaloNode) {
              this._glowHaloNode.setScale(wheelScale, wheelScale, 1);
            }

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
                if (spot._baseScale && spot._baseScale.set) {
                  spot._baseScale.set(wheelScale, wheelScale, 1);
                }
                if (spot.cardBg) { spot.cardBg.setPosition(xc, yc, 0); spot.cardBg.setScale(wheelScale, wheelScale, 1); }
                if (spot.iconNode) { spot.iconNode.setPosition(xc, yc + 24 * wheelScale, 0); spot.iconNode.setScale(wheelScale, wheelScale, 1); }
                var lbl = canvas.getChildByName('label_' + def.id);
                if (lbl) { lbl.setPosition(xc, yc - 18 * wheelScale, 0); lbl.setScale(wheelScale, wheelScale, 1); }
                if (spot.multiplierBadgeNode) { spot.multiplierBadgeNode.setPosition(xc, yc - 46 * wheelScale, 0); spot.multiplierBadgeNode.setScale(wheelScale, wheelScale, 1); }
                if (spot.betBadge) { spot.betBadge.setPosition(xc, yc + 76 * wheelScale, 0); spot.betBadge.setScale(wheelScale, wheelScale, 1); }
              }
            });

            this.__YARO_TARGETS__ = {
              pillY: pillCoinsY,
              rpY: rpY
            };
          }
        } catch (e) {}
      };
      try { gm._layoutForViewport(); } catch (e) {}
    }

    // Wrap ChipSelector._updateChipVisuals and _applyScrollOffset so tapping or scrolling chips preserves dynamic chipFrameY and clips off-frame chips
    if (gm.chipSelector && !gm.chipSelector.__YARO_CHIPS_WRAPPED__) {
      gm.chipSelector.__YARO_CHIPS_WRAPPED__ = true;
      var syncChipNodesLayout = function(selector) {
        try {
          var targetBaseY = typeof gm.__YARO_CHIP_Y__ === 'number' ? gm.__YARO_CHIP_Y__ : -318;
          var nodes = selector.chipNodes || [];
          for (var ci = 0; ci < nodes.length; ci++) {
            var cn = nodes[ci];
            if (!cn) continue;
            var isSel = ci === selector._selectedIndex;
            if (window.cc && window.cc.Tween) {
              window.cc.Tween.stopAllByTarget(cn);
            }
            cn.setPosition(cn.position.x, targetBaseY + (isSel ? 7 : 0), 0);
            var sc = isSel ? 1.06 : 0.90;
            cn.setScale(sc, sc, 1);
            cn.active = Math.abs(cn.position.x) <= 262;
          }
          if (selector._glowNode && nodes[selector._selectedIndex]) {
            var curSel = nodes[selector._selectedIndex];
            selector._glowNode.setPosition(curSel.position.x, targetBaseY + 7, 0);
            selector._glowNode.setScale(0.92, 0.92, 1);
            selector._glowNode.active = curSel.active;
          }
        } catch (e) {}
      };
      if (typeof gm.chipSelector._updateChipVisuals === 'function') {
        var origChipVisuals = gm.chipSelector._updateChipVisuals;
        gm.chipSelector._updateChipVisuals = function() {
          origChipVisuals.apply(this, arguments);
          syncChipNodesLayout(this);
        };
      }
      if (typeof gm.chipSelector._applyScrollOffset === 'function') {
        var origApplyScroll = gm.chipSelector._applyScrollOffset;
        gm.chipSelector._applyScrollOffset = function() {
          origApplyScroll.apply(this, arguments);
          syncChipNodesLayout(this);
        };
      }
      syncChipNodesLayout(gm.chipSelector);
    }

    // Guard per-frame against index.js's 250ms layoutInterval overwriting Coin Pill / HistoryBar / Wheel
    if (typeof gm.update === 'function' && !gm.__YARO_UPDATE_WRAPPED__) {
      gm.__YARO_UPDATE_WRAPPED__ = true;
      var origUpdate = gm.update;
      gm.update = function() {
        origUpdate.apply(this, arguments);
        try {
          var canvas = this.node;
          var targets = this.__YARO_TARGETS__;
          if (canvas && targets) {
            var pc = canvas.getChildByName('pill_coins_bg');
            var hb = canvas.getChildByName('HistoryBar') || (this.ui ? this.ui.historyContainer : null);
            var rp = canvas.getChildByName('ResultPanel');
            var needsRelayout =
              (pc && Math.abs(pc.position.y - targets.pillY) > 1.5) ||
              (hb && !hb.active) ||
              (rp && Math.abs(rp.position.y - targets.rpY) > 1.5);
            if (needsRelayout && typeof this._layoutForViewport === 'function') {
              this._layoutForViewport();
            }
          }
        } catch (e) {}
      };
    }

    // Guard spin/result synchronization: prevent wheel-result mismatch, double win modal, and BETTING banner during DRAWING
    if (!gm.__YARO_ROUND_SYNC_WRAPPED__) {
      gm.__YARO_ROUND_SYNC_WRAPPED__ = true;
      gm.__yaroRoundId = gm.__yaroRoundId || 0;
      gm.__yaroResultRoundShown = null;
      gm.__yaroLastResultAt = 0;

      var resolveWinnerSpotIndex = function(winnerObj) {
        if (!winnerObj || !gm.bettingSpots) return -1;
        var wid = winnerObj.id || winnerObj.spotId;
        if (!wid) return -1;
        return gm.bettingSpots.findIndex(function(s) { return s && s.spotId === wid; });
      };

      var forceSnapToWinnerSpot = function(idx) {
        if (idx < 0 || !gm.bettingSpots || !gm.bettingSpots[idx]) return;
        gm._winningSpotIndex = idx;
        gm._currentHighlightIndex = idx;
        gm._spinCurrentStep = gm._spinTotalSteps || 40;
        if (typeof gm._moveGlowToSpot === 'function') {
          gm._moveGlowToSpot(idx, false);
        }
        gm.bettingSpots.forEach(function(sp, sIdx) {
          if (!sp) return;
          var isWin = sIdx === idx;
          if (typeof sp.setHighlight === 'function') sp.setHighlight(isWin);
          if (typeof sp.setDimmed === 'function') sp.setDimmed(!isWin);
        });
      };

      var hideBettingBannerImmediately = function() {
        try {
          if (gm.ui && gm.ui.bettingStartedBanner) {
            if (window.cc && window.cc.Tween) {
              window.cc.Tween.stopAllByTarget(gm.ui.bettingStartedBanner);
            }
            gm.ui.bettingStartedBanner.active = false;
          }
        } catch (e) {}
      };

      if (gm.ui && typeof gm.ui.showBettingStartedBanner === 'function' && !gm.ui.__YARO_BANNER_WRAPPED__) {
        gm.ui.__YARO_BANNER_WRAPPED__ = true;
        var origShowBanner = gm.ui.showBettingStartedBanner;
        gm.ui.showBettingStartedBanner = function() {
          if (gm._state !== 'BETTING' || (typeof gm._roundTimer === 'number' && gm._roundTimer <= 3 && gm._roundTimer > 0)) {
            hideBettingBannerImmediately();
            return;
          }
          return origShowBanner.apply(this, arguments);
        };
      }

      if (gm.ui && typeof gm.ui.showResultModal === 'function' && !gm.ui.__YARO_MODAL_WRAPPED__) {
        gm.ui.__YARO_MODAL_WRAPPED__ = true;
        var origShowResultModal = gm.ui.showResultModal;
        gm.ui.showResultModal = function() {
          var now = Date.now();
          if (gm.__yaroLastModalAt && (now - gm.__yaroLastModalAt < 2000)) {
            return;
          }
          gm.__yaroLastModalAt = now;
          try {
            if (this.winModalNode && window.cc && window.cc.Tween) {
              window.cc.Tween.stopAllByTarget(this.winModalNode);
            }
          } catch (e) {}
          return origShowResultModal.apply(this, arguments);
        };
      }

      if (typeof gm.startSpinningPhase === 'function') {
        var origStartSpin = gm.startSpinningPhase;
        gm.startSpinningPhase = function() {
          hideBettingBannerImmediately();
          origStartSpin.apply(this, arguments);
          try {
            // Finish all wheel steps within ~3.6s so wheel ALWAYS lands cleanly before 5.0s server RESULT
            if (this._spinStepIntervals && this._spinStepIntervals.length > 0) {
              var sum = 0;
              for (var k = 0; k < this._spinStepIntervals.length; k++) sum += this._spinStepIntervals[k];
              var scaleDur = 3.6 / (sum || 1);
              for (var m = 0; m < this._spinStepIntervals.length; m++) {
                this._spinStepIntervals[m] *= scaleDur;
              }
            }
            if (this.ui && typeof this.ui.setPhaseTitle === 'function') {
              this.ui.setPhaseTitle('Drawing');
            }
          } catch (e) {}
        };
      }

      if (typeof gm._updateBettingPhase === 'function') {
        var origUpdateBetting = gm._updateBettingPhase;
        gm._updateBettingPhase = function(dt) {
          if (this._isServerControlled) {
            this._roundTimer = Math.max(0.1, (this._roundTimer || 0) - dt);
            if (this.ui && typeof this.ui.setTimer === 'function') {
              this.ui.setTimer(this._roundTimer);
            }
            return;
          }
          return origUpdateBetting.apply(this, arguments);
        };
      }

      if (typeof gm._updateSpinningPhase === 'function') {
        var origUpdateSpin = gm._updateSpinningPhase;
        gm._updateSpinningPhase = function(dt) {
          hideBettingBannerImmediately();
          this._spinElapsed = (this._spinElapsed || 0) + dt;
          var rem = Math.max(0, Math.ceil((this._spinTotalDuration || 5) - this._spinElapsed));
          if (this.ui) {
            if (typeof this.ui.setPhaseTitle === 'function') this.ui.setPhaseTitle('Drawing');
            if (typeof this.ui.setTimer === 'function') this.ui.setTimer(rem);
          }
          if (this._spinCurrentStep < this._spinTotalSteps) {
            var interval = (this._spinStepIntervals && this._spinStepIntervals[this._spinCurrentStep]) || 0.05;
            this._spinStepTimer = (this._spinStepTimer || 0) + dt;
            if (this._spinStepTimer >= interval) {
              this._spinStepTimer = Math.min(0.03, Math.max(0, this._spinStepTimer - interval));
              this._spinCurrentStep++;
              var nextSpot = (this._currentHighlightIndex + 1) % (this.bettingSpots ? this.bettingSpots.length : 8);
              this._currentHighlightIndex = nextSpot;
              if (typeof this._moveGlowToSpot === 'function') this._moveGlowToSpot(nextSpot, true);
              if (this.audio && typeof this.audio.playTick === 'function') this.audio.playTick();
              if (this.bettingSpots) {
                this.bettingSpots.forEach(function(sp, idx) {
                  if (!sp) return;
                  var isHl = idx === nextSpot;
                  if (typeof sp.setHighlight === 'function') sp.setHighlight(isHl);
                  if (typeof sp.setDimmed === 'function') sp.setDimmed(!isHl);
                });
              }
            }
          } else {
            forceSnapToWinnerSpot(this._winningSpotIndex);
            var winSpot = this.bettingSpots ? this.bettingSpots[this._winningSpotIndex] : null;
            if (winSpot && !winSpot._isWinFlashing && typeof winSpot.playWinFlash === 'function') {
              winSpot.playWinFlash();
            }
            if (!this._isServerControlled && this._spinElapsed >= 5) {
              this.startResultPhase();
            }
          }
        };
      }

      gm.__yaroPayoutSentRounds = gm.__yaroPayoutSentRounds || {};
      gm.__yaroTodaysWinCreditedRounds = gm.__yaroTodaysWinCreditedRounds || {};

      if (typeof gm.startResultPhase === 'function') {
        var origStartResult = gm.startResultPhase;
        gm.startResultPhase = function() {
          var now = Date.now();
          var rKey = String(this.__yaroRoundId || 0);
          if (this._isServerControlled) {
            if (this.__yaroResultRoundShown === rKey || (now - (this.__yaroLastResultAt || 0) < 2500)) {
              return;
            }
            this.__yaroResultRoundShown = rKey;
          }
          this.__yaroLastResultAt = now;
          hideBettingBannerImmediately();
          forceSnapToWinnerSpot(this._winningSpotIndex);

          var winSpot = this.bettingSpots ? this.bettingSpots[this._winningSpotIndex] : null;
          var spotBet = Number(winSpot && winSpot.currentBet ? winSpot.currentBet : 0);
          var spotMult = Number(winSpot && winSpot.multiplier ? winSpot.multiplier : 0);
          var computedWin = Math.round(spotBet * spotMult);
          var payoutRoundKey = String(this.__yaroRoundId || ('local_' + ((this._history && this._history.length) || 0)));
          this.__yaroLastResultWinKey = payoutRoundKey;
          var prevTodaysWin = Number(this._todaysWin || 0);
          var alreadyCreditedWinDisplay = Boolean(this.__yaroTodaysWinCreditedRounds[payoutRoundKey]);

          var res = origStartResult.apply(this, arguments);

          if (alreadyCreditedWinDisplay) {
            this._todaysWin = prevTodaysWin;
            if (this.ui && typeof this.ui.setTodaysWin === 'function') {
              this.ui.setTodaysWin(prevTodaysWin);
            }
          } else if (Number(this._todaysWin || 0) > prevTodaysWin) {
            this.__yaroTodaysWinCreditedRounds[payoutRoundKey] = true;
          }

          if (computedWin > 0 && !this.__yaroPayoutSentRounds[payoutRoundKey]) {
            this.__yaroPayoutSentRounds[payoutRoundKey] = true;
            window.__YARO_PENDING_WIN__ = (window.__YARO_PENDING_WIN__ || 0) + computedWin;
            window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
            window.sendToNative('WIN_PAYOUT', {
              spotId: (winSpot && winSpot.spotId) || 'winner',
              multiplier: spotMult || 1,
              winAmount: computedWin,
              betAmount: spotBet,
              roundNumber: Number(this.__yaroRoundId) || Math.max(1, (this._history && this._history.length) || 1),
              reqId: 'gk_win_' + (window.__YARO_SESSION_ID__ || 'sess') + '_r' + payoutRoundKey + '_' + computedWin,
            });
          } else if (typeof window.__YARO_SERVER_BALANCE__ === 'number') {
            window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
          }
          return res;
        };
      }

      if (typeof gm.startPayoutPhase === 'function') {
        var origStartPayout = gm.startPayoutPhase;
        gm.startPayoutPhase = function() {
          var payoutKey = String(this.__yaroLastResultWinKey || this.__yaroRoundId || 0);
          var prevTodaysWin = Number(this._todaysWin || 0);
          var alreadyCreditedWinDisplay = Boolean(this.__yaroTodaysWinCreditedRounds[payoutKey]);
          var res = origStartPayout.apply(this, arguments);
          // Prevent origStartPayout from double-crediting _todaysWin or _balance after startResultPhase already credited it
          if (alreadyCreditedWinDisplay) {
            this._todaysWin = prevTodaysWin;
            if (this.ui && typeof this.ui.setTodaysWin === 'function') {
              this.ui.setTodaysWin(prevTodaysWin);
            }
          } else if (Number(this._todaysWin || 0) > prevTodaysWin) {
            this.__yaroTodaysWinCreditedRounds[payoutKey] = true;
          }
          if (typeof window.__YARO_SERVER_BALANCE__ === 'number') {
            window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
          }
          return res;
        };
      }

      if (typeof gm._onServerMessage === 'function') {
        var origOnServerMsg = gm._onServerMessage;
        gm._onServerMessage = function(msg) {
          if (!msg) return origOnServerMsg.apply(this, arguments);
          if (typeof msg.roundId === 'number') {
            if (this.__yaroRoundId !== msg.roundId) {
              this.__yaroRoundId = msg.roundId;
              this.__yaroResultRoundShown = null;
            }
          } else if (msg.data && typeof msg.data.roundId === 'number') {
            if (this.__yaroRoundId !== msg.data.roundId) {
              this.__yaroRoundId = msg.data.roundId;
              this.__yaroResultRoundShown = null;
            }
          }

          if (msg.winner) {
            var wIdx = resolveWinnerSpotIndex(msg.winner);
            if (wIdx >= 0) this._winningSpotIndex = wIdx;
          }

          // Never let guest WebSocket balances (e.g. 200,000) overwrite YARO authoritative wallet balance
          var lockedBal = window.__YARO_COMPUTE_DISPLAY_BALANCE__();
          var isWalletSyncMsg =
            msg.type === 'AUTH_SUCCESS' ||
            msg.type === 'INIT_STATE' ||
            msg.type === 'BALANCE_UPDATE' ||
            msg.type === 'BET_RESPONSE' ||
            msg.type === 'ROUND_SETTLEMENT' ||
            msg.type === 'ROUND_RESULT';
          var msgWonAmt = Number(msg.wonAmount || 0);
          var serverRoundKey = String(msg.roundId || this.__yaroRoundId || 0);
          if (msg.type === 'ROUND_SETTLEMENT' && msgWonAmt > 0 && !this.__yaroPayoutSentRounds[serverRoundKey]) {
            this.__yaroPayoutSentRounds[serverRoundKey] = true;
            window.__YARO_PENDING_WIN__ = (window.__YARO_PENDING_WIN__ || 0) + msgWonAmt;
            lockedBal = window.__YARO_COMPUTE_DISPLAY_BALANCE__();
          }
          if (isWalletSyncMsg) {
            if ('balance' in msg) msg.balance = lockedBal;
            if (msg.data && 'balance' in msg.data) msg.data.balance = lockedBal;
            if (msg.playerWins && typeof msg.playerWins === 'object') {
              Object.keys(msg.playerWins).forEach(function(pk) {
                if (msg.playerWins[pk] && 'balanceAfter' in msg.playerWins[pk]) {
                  msg.playerWins[pk].balanceAfter = lockedBal;
                }
              });
            }
          }

          // Prevent stale/racing TIMER_TICK from resetting state to BETTING during DRAWING or double-calling RESULT
          if (msg.type === 'TIMER_TICK') {
            this._isServerControlled = true;
            if (typeof msg.timer === 'number') {
              this._roundTimer = msg.timer;
              if (this.ui) {
                this.ui.setTimer(this._roundTimer);
                if (msg.jackpotPool && typeof this.ui.updateJackpotDisplay === 'function') {
                  this.ui.updateJackpotDisplay(msg.jackpotPool);
                }
              }
            }
            if (msg.state === 'SPINNING' && this._state !== 'SPINNING') {
              // Wait for PHASE_CHANGE('SPINNING') which carries winner; only fallback if not server spinning yet
              return;
            }
            if (msg.state === 'RESULT') {
              // PHASE_CHANGE('RESULT') triggers startResultPhase exactly once with authoritative winner
              return;
            }
            if (msg.state === 'BETTING' && this._state !== 'BETTING' && (typeof msg.timer !== 'number' || msg.timer <= 2)) {
              return;
            }
            return origOnServerMsg.apply(this, arguments);
          }

          if (msg.type === 'PHASE_CHANGE') {
            this._isServerControlled = true;
            if (typeof msg.timer === 'number') {
              this._roundTimer = msg.timer;
              if (this.ui) this.ui.setTimer(this._roundTimer);
            }
            if (msg.state === 'BETTING') {
              window.__YARO_PENDING_BETS__ = 0;
              window.__YARO_PENDING_NONCES__ = {};
              window.__YARO_PENDING_WIN__ = 0;
            }
            if (msg.state === 'SPINNING') {
              hideBettingBannerImmediately();
              if (this._state === 'SPINNING') {
                // Already spinning cleanly; just update winning target without restarting spin loop mid-way
                return;
              }
              return origOnServerMsg.apply(this, arguments);
            }
            if (msg.state === 'RESULT') {
              forceSnapToWinnerSpot(this._winningSpotIndex);
              this.startResultPhase();
              return;
            }
          }

          if (msg.type === 'BET_RESPONSE') {
            // placeBet() already applied optimistic spot bet & balance on tap; skip duplicate addBet
            if (msg.success) {
              return;
            }
            return;
          }

          var prevTodaysWinMsg = Number(this._todaysWin || 0);
          var msgRes = origOnServerMsg.apply(this, arguments);
          if (Number(this._todaysWin || 0) > prevTodaysWinMsg) {
            if (this.__yaroTodaysWinCreditedRounds[serverRoundKey]) {
              this._todaysWin = prevTodaysWinMsg;
              if (this.ui && typeof this.ui.setTodaysWin === 'function') {
                this.ui.setTodaysWin(prevTodaysWinMsg);
              }
            } else {
              this.__yaroTodaysWinCreditedRounds[serverRoundKey] = true;
            }
          }
          if (isWalletSyncMsg && typeof window.__YARO_SERVER_BALANCE__ === 'number') {
            window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
          }
          return msgRes;
        };
      }
    }

    if (!initialBalanceSynced) {
      initialBalanceSynced = true;
      var bootBal =
        typeof window.__YARO_SERVER_BALANCE__ === 'number' && !isNaN(window.__YARO_SERVER_BALANCE__)
          ? window.__YARO_SERVER_BALANCE__
          : 0;
      window.syncCocosBalance(bootBal, true);
    }

    if (!window.__YARO_READY_EMITTED__) {
      window.__YARO_READY_EMITTED__ = true;
      var notifyReady = function() {
        window.sendToNative('GAME_READY', { source: 'greedy-king-cocos' });
      };
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(function() {
          setTimeout(notifyReady, 16);
        });
      } else {
        setTimeout(notifyReady, 24);
      }
    }

    if (
      gm.__YARO_SPOT_WRAPPED__ &&
      gm.__YARO_RECHARGE_WRAPPED__ &&
      gm.__YARO_LAYOUT_WRAPPED__ &&
      gm.__YARO_UPDATE_WRAPPED__ &&
      gm.__YARO_ROUND_SYNC_WRAPPED__ &&
      gm.__YARO_FAST_SPOTS_WRAPPED__ &&
      gm.__YARO_PLACEBET_WRAPPED__ &&
      gm.__YARO_TOP_PILL_SYNCED__ &&
      gm.chipSelector &&
      gm.chipSelector.__YARO_CHIPS_WRAPPED__ &&
      gm.ui &&
      gm.ui.__YARO_FMT_WRAPPED__
    ) {
      clearInterval(mgrPollTimer);
    } else if (!gm.__YARO_TOP_PILL_SYNCED__ && typeof window.__YARO_SERVER_BALANCE__ === 'number') {
      window.syncCocosBalance(window.__YARO_SERVER_BALANCE__, true);
    }
  }, 50);

  // 5. Intercept WebSocket so PLACE_BET is processed exclusively via Authoritative YARO Wallet (prevents YaroGameServer double-debit/ghost-credit)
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
              roundNumber: Number(window.gameManager && window.gameManager.__yaroRoundId) || 1,
              playerId: parsed.playerId,
              reqId: reqId
            }, reqId);
            return;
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
        if (action === 'BET_CONFIRMED') {
          var reqId = msg.payload.reqId;
          var confirmedAmt = Number(msg.payload.amount || 0);
          if (reqId && window.__YARO_PENDING_NONCES__ && window.__YARO_PENDING_NONCES__[reqId]) {
            confirmedAmt = Number(window.__YARO_PENDING_NONCES__[reqId].amount || confirmedAmt);
            delete window.__YARO_PENDING_NONCES__[reqId];
            window.__YARO_PENDING_BETS__ = Math.max(0, (window.__YARO_PENDING_BETS__ || 0) - confirmedAmt);
          } else if (confirmedAmt > 0 && window.__YARO_PENDING_BETS__ > 0) {
            window.__YARO_PENDING_BETS__ = Math.max(0, window.__YARO_PENDING_BETS__ - confirmedAmt);
          }
          if (typeof msg.payload.balanceAfter === 'number') {
            window.syncCocosBalance(msg.payload.balanceAfter, true);
          }
        } else if (action === 'PAYOUT_CONFIRMED') {
          window.__YARO_PENDING_BETS__ = 0;
          window.__YARO_PENDING_NONCES__ = {};
          window.__YARO_PENDING_WIN__ = 0;
          var payoutBal = typeof msg.payload.balanceAfter === 'number'
            ? msg.payload.balanceAfter
            : msg.payload.balance;
          if (typeof payoutBal === 'number' && !isNaN(payoutBal)) {
            window.syncCocosBalance(payoutBal, true);
          }
        } else if (action === 'SYNC_BALANCE') {
          var syncBal = typeof msg.payload.balanceAfter === 'number'
            ? msg.payload.balanceAfter
            : msg.payload.balance;
          if (typeof syncBal === 'number' && !isNaN(syncBal)) {
            window.syncCocosBalance(syncBal, true);
          }
        } else if (action === 'BET_REJECTED') {
          var rejId = msg.payload.reqId;
          var rejAmt = Number(msg.payload.amount || 0);
          var rejSpotId = msg.payload.spotId;
          if (rejId && window.__YARO_PENDING_NONCES__ && window.__YARO_PENDING_NONCES__[rejId]) {
            rejAmt = Number(window.__YARO_PENDING_NONCES__[rejId].amount || rejAmt);
            rejSpotId = window.__YARO_PENDING_NONCES__[rejId].spotId || rejSpotId;
            delete window.__YARO_PENDING_NONCES__[rejId];
          }
          window.__YARO_PENDING_BETS__ = Math.max(0, (window.__YARO_PENDING_BETS__ || 0) - rejAmt);
          if (window.gameManager) {
            var gm = window.gameManager;
            if (rejSpotId && gm.bettingSpots && rejAmt > 0) {
              var sp = gm.bettingSpots.find(function(s) { return s && s.spotId === rejSpotId; });
              if (sp && typeof sp.setBet === 'function') {
                sp.setBet(Math.max(0, (sp.currentBet || 0) - rejAmt));
              }
            }
            window.syncCocosBalance(window.__YARO_COMPUTE_DISPLAY_BALANCE__());
            if (gm.ui && typeof gm.ui.setTotalBet === 'function' && typeof gm.getTotalBet === 'function') {
              gm.ui.setTotalBet(gm.getTotalBet());
            }
            if (gm.baby && typeof gm.baby.setDialogue === 'function') {
              gm.baby.setDialogue(msg.payload.error || 'Not enough coins! Please recharge. 💰');
            }
          }
        } else if (typeof msg.payload.balance === 'number') {
          window.syncCocosBalance(msg.payload.balance, true);
        }
      }
    } catch (e) {}
  };
})();
true;
`;
}
