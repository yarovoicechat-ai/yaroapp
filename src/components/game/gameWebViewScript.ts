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
        lbl.enableWrapText = false;
        // Cocos Label.Overflow.SHRINK === 3
        lbl.overflow = 3;
        lbl.fontSize = 19;
        lbl.lineHeight = 23;
        lbl.horizontalAlign = 1;
        lbl.verticalAlign = 1;
        if (typeof xPos === 'number' && lbl.node) {
          lbl.node.setPosition(xPos, 0, 0);
        }
        var ut = lbl.node && lbl.node.getComponent && lbl.node.getComponent('cc.UITransform');
        if (ut && ut.setContentSize) ut.setContentSize(w || 78, 34);
      } catch (e) {}
    };
    applyLabelClamp(ui.balanceLabel);
    applyLabelClamp(ui._topBalanceLabel, 16, 78);
    if (ui.node) {
      var pill = ui.node.getChildByName('pill_coins_bg');
      var topLbl = pill && pill.getChildByName('TopBalanceLabel');
      var comp = topLbl && topLbl.getComponent && topLbl.getComponent('cc.Label');
      if (comp) applyLabelClamp(comp, 16, 78);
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

            // Fill full viewport height so there are no dark gaps above/below stage curtains
            var bgNode = canvas.getChildByName('Background');
            if (bgNode) {
              bgNode.setPosition(0, 0, 0);
              var bgScale = Math.max(1, visibleSize.height / 1280, visibleSize.width / 720);
              bgNode.setScale(bgScale, bgScale, 1);
            }

            // 1. Keep TopBar (Sound, Trophy, Logo, Clock, Help) proportional & unclipped inside 75% screen
            var topBar = canvas.getChildByName('TopBar');
            if (topBar) {
              topBar.setPosition(0, halfH - 50, 0);
              topBar.setScale(0.90, 0.90, 1);
              var logoNode = topBar.getChildByName('GameLogo');
              if (logoNode) {
                logoNode.setPosition(0, 0, 0);
                logoNode.setScale(0.94, 0.94, 1);
              }
            }

            // 2. Make Coin Pill LARGER (1.08x) and place it LOWER below Clock/Help so nothing overlaps
            var pillCoinsY = halfH - 128;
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

            // 4. Show HistoryBar (Result row + 8 recent winning badges) scaled cleanly at the bottom
            var historyBar = canvas.getChildByName('HistoryBar') || (this.ui ? this.ui.historyContainer : null);
            var historyY = -halfH + 84;
            if (historyBar) {
              historyBar.active = true;
              historyBar.setPosition(0, historyY, 0);
              historyBar.setScale(0.90, 0.90, 1);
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

            // 5. ResultPanel (BET / TOTAL BET / WIN) right above HistoryBar
            var resultPanel = canvas.getChildByName('ResultPanel');
            var rpY = -halfH + 154;
            if (resultPanel) {
              resultPanel.active = true;
              resultPanel.setPosition(0, rpY, 0);
              resultPanel.setScale(0.90, 0.90, 1);
              var rpUt = resultPanel.getComponent && resultPanel.getComponent('cc.UITransform');
              if (rpUt && rpUt.setContentSize) {
                rpUt.setContentSize(690, 104);
                rpUt.setAnchorPoint(0.5, 0.5);
              }
            }

            // 6. Choose Chip Frame & chips right above ResultPanel (all 7 visible chips fit cleanly inside frame, no side leak!)
            var chipFrame = canvas.getChildByName('choose_chip_frame');
            var chipTitle = canvas.getChildByName('choose_chip_title');
            var chipFrameY = -halfH + 266;
            this.__YARO_CHIP_Y__ = chipFrameY;
            if (chipFrame) {
              chipFrame.setPosition(0, chipFrameY, 0);
              chipFrame.setScale(0.90, 0.88, 1);
            }
            if (chipTitle) {
              chipTitle.setPosition(0, chipFrameY + 58, 0);
              chipTitle.setScale(0.88, 0.88, 1);
            }

            // Normalize chip spacing (step 78px from -234 to +234) so nothing leaks/clips outside frame edges
            var cs = this.chipSelector;
            var selIdx = cs && typeof cs._selectedIndex === 'number' ? cs._selectedIndex : 0;
            var chipList = (cs && cs.chipNodes && cs.chipNodes.length)
              ? cs.chipNodes
              : ['chip_50','chip_100','chip_500','chip_1k','chip_5k','chip_10k','chip_50k','chip_100k','chip_500k','chip_1m','chip_5m']
                  .map(function(cn) { return canvas.getChildByName(cn) || (chipFrame ? chipFrame.getChildByName(cn) : null); })
                  .filter(Boolean);
            var chipStep = 78;
            var chipStartX = -234;
            if (cs) {
              cs._baseX = chipList.map(function(_, idx) { return chipStartX + idx * chipStep; });
              cs._maxScroll = 0;
              var span = (chipList.length - 1) * chipStep;
              cs._minScroll = Math.min(0, 468 - span);
            }
            var scrollOff = cs && typeof cs._scrollOffset === 'number' ? cs._scrollOffset : 0;
            chipList.forEach(function(chipNode, idx) {
              var isSel = idx === selIdx;
              var cx = chipStartX + idx * chipStep + scrollOff;
              chipNode.setPosition(cx, chipFrameY + (isSel ? 7 : 0), 0);
              var sc = isSel ? 0.98 : 0.82;
              chipNode.setScale(sc, sc, 1);
              chipNode.active = Math.abs(cx) <= 248;
            });
            if (cs && cs._glowNode && chipList[selIdx]) {
              var curSel = chipList[selIdx];
              cs._glowNode.setPosition(curSel.position.x, chipFrameY + 7, 0);
              cs._glowNode.setScale(0.84, 0.84, 1);
              cs._glowNode.active = curSel.active;
            }

            // 7. Scale & strictly center Ferris Wheel + Stage + Pillars inside remaining 75% space
            var topLimit = halfH - 102;
            var pillCoinsBottom = pillCoinsY - 44.5;
            var bottomLimit = chipFrameY + 84;
            var availableH = Math.max(320, topLimit - bottomLimit);
            var midY = (topLimit + bottomLimit) / 2;
            var scaleByH = (availableH - 18) / 722;
            var scaleByCoin = (pillCoinsBottom - 14 - midY) / 288;
            var wheelScale = Math.min(0.88, Math.max(0.48, Math.min(scaleByH, scaleByCoin)));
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
            var sc = isSel ? 0.98 : 0.82;
            cn.setScale(sc, sc, 1);
            cn.active = Math.abs(cn.position.x) <= 248;
          }
          if (selector._glowNode && nodes[selector._selectedIndex]) {
            var curSel = nodes[selector._selectedIndex];
            selector._glowNode.setPosition(curSel.position.x, targetBaseY + 7, 0);
            selector._glowNode.setScale(0.84, 0.84, 1);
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

    if (!initialBalanceSynced && typeof window.__YARO_AUTHORITATIVE_BALANCE__ === 'number') {
      initialBalanceSynced = true;
      window.syncCocosBalance(window.__YARO_AUTHORITATIVE_BALANCE__);
    }

    if (
      gm.__YARO_SPOT_WRAPPED__ &&
      gm.__YARO_RECHARGE_WRAPPED__ &&
      gm.__YARO_LAYOUT_WRAPPED__ &&
      gm.__YARO_UPDATE_WRAPPED__ &&
      gm.chipSelector &&
      gm.chipSelector.__YARO_CHIPS_WRAPPED__ &&
      gm.ui &&
      gm.ui.__YARO_FMT_WRAPPED__
    ) {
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
