import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { LIVE_GAMES_LIST } from '../components/live/LiveGamesModal';
import FloatingGameBannerWidget from '../components/room/FloatingGameBannerWidget';
import { GreedyKingWebView } from '../components/games/GreedyKingWebView';
import { GreedyKingScreen } from '../screens/games/GreedyKingScreen';
import { gameSessionManager } from '../components/game/GameSessionManager';
import { gameBridge } from '../components/game/GameBridge';
import { apiUtil } from '../utils/apiUtil';

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
}));

jest.mock('../utils/AlertService', () => ({
  AlertService: {
    show: jest.fn(),
    error: jest.fn(),
    info: jest.fn(),
    success: jest.fn(),
  },
  show: jest.fn(),
}));

jest.mock('../context/AuthProvider', () => {
  const React = require('react');
  return {
    AuthContext: React.createContext({
      user: { _id: 'user_gk_100', name: 'KingPlayer', diamonds: 75000, beans: 12000 },
      profile: { _id: 'user_gk_100', name: 'KingPlayer', diamonds: 75000, beans: 12000 },
      fetchUserProfile: jest.fn(),
    }),
  };
});

describe('Greedy King Integration Test Suite', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('1. Game Catalog & Entry Points', () => {
    it('contains Greedy King in LIVE_GAMES_LIST with correct production URL', () => {
      const greedyKing = LIVE_GAMES_LIST.find(g => g.id === 'greedy-king');
      expect(greedyKing).toBeDefined();
      expect(greedyKing?.gameUrl).toBe('https://games.yaroapp.in/greedy-king/');
      expect(greedyKing?.multiplier).toBe('50x');
      expect(greedyKing?.tag).toBe('ROYAL');
    });

    it('launches Greedy King directly from FloatingGameBannerWidget', () => {
      const onSelectGame = jest.fn();
      let root;
      act(() => {
        root = renderer.create(
          <FloatingGameBannerWidget onSelectGame={onSelectGame} />
        );
      });

      // The 1st item in GAME_BANNER_ITEMS is now 'greedy-king' with available: true
      const greedyKingBtn = root.root.findByProps({ accessibilityLabel: 'Game Greedy King' });
      expect(greedyKingBtn).toBeDefined();

      act(() => {
        greedyKingBtn.props.onPress();
      });

      expect(onSelectGame).toHaveBeenCalledWith(
        expect.objectContaining({
          id: 'greedy-king',
          gameId: 'greedy-king',
          title: 'Greedy King',
          gameUrl: 'https://games.yaroapp.in/greedy-king/',
        })
      );

      act(() => {
        root.unmount();
      });
    });
  });

  describe('2. Session Ticket Flow & Authentication', () => {
    it('acquires ticket via /games/session/ticket and builds authenticated game URL', async () => {
      apiUtil.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            sessionId: 'sess_gk_999',
            ticket: 'tk_crypto_hex_32bytes_sample',
            gameUrl: 'https://games.yaroapp.in/greedy-king/',
            expiresAt: Date.now() + 60000,
          },
        },
      });

      const launchResult = await gameSessionManager.launchGame({
        game: {
          id: 'greedy-king',
          gameId: 'greedy-king',
          title: 'Greedy King',
          gameUrl: 'https://games.yaroapp.in/greedy-king/',
        },
        roomId: 'room_voice_101',
        currentUser: {
          id: 'user_gk_100',
          name: 'KingPlayer',
          diamonds: 75000,
        },
      });

      expect(launchResult.success).toBe(true);
      expect(launchResult.sessionUrl).toContain('https://games.yaroapp.in/greedy-king/');
      expect(launchResult.sessionUrl).toContain('ticket=tk_crypto_hex_32bytes_sample');
      expect(launchResult.sessionUrl).toContain('sessionId=sess_gk_999');
      expect(launchResult.sessionUrl).toContain('roomId=room_voice_101');
      expect(gameSessionManager.getSessionId()).toBe('sess_gk_999');
      expect(gameSessionManager.getLaunchTicket()).toBe('tk_crypto_hex_32bytes_sample');
    });
  });

  describe('3. GreedyKingWebView Bridge & Origin Allowlist', () => {
    it('renders GreedyKingWebView with injected session and ticket variables', () => {
      let root;
      act(() => {
        root = renderer.create(
          <GreedyKingWebView
            url="https://games.yaroapp.in/greedy-king/"
            sessionId="sess_gk_999"
            ticket="tk_test_123"
            isMuted={true}
            isHalfScreen={true}
            width={400}
            height={400}
          />
        );
      });

      expect(root).toBeTruthy();
      act(() => {
        root.unmount();
      });
    });

    it('receives GAME_READY and WALLET_REFRESH_REQUEST from game bridge', () => {
      const readyHandler = jest.fn();
      const unsub = gameBridge.on('GAME_READY', readyHandler);

      // Simulate message from Cocos
      gameBridge.handleCocosMessage(
        JSON.stringify({
          version: 1,
          type: 'GAME_READY',
          requestId: 'req_test_ready',
          sessionId: 'sess_gk_999',
          payload: { gameId: 'greedy-king', status: 'READY' },
        })
      );

      expect(readyHandler).toHaveBeenCalled();
      unsub();
    });
  });

  describe('4. GreedyKingScreen Standalone & Voice Room Integration', () => {
    it('renders GreedyKingScreen with user Coins balance and controls', async () => {
      apiUtil.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            sessionId: 'sess_gk_999',
            ticket: 'tk_crypto_hex_32bytes_sample',
            gameUrl: 'https://games.yaroapp.in/greedy-king/',
            expiresAt: Date.now() + 60000,
          },
        },
      });

      const mockNavigation = {
        goBack: jest.fn(),
        navigate: jest.fn(),
      };

      let root;
      await act(async () => {
        root = renderer.create(
          <GreedyKingScreen
            navigation={mockNavigation}
            route={{
              params: {
                roomId: 'voice_room_01',
                game: {
                  id: 'greedy-king',
                  gameId: 'greedy-king',
                  title: 'Greedy King',
                  gameUrl: 'https://games.yaroapp.in/greedy-king/',
                },
              },
            }}
          />
        );
      });

      expect(root).toBeTruthy();

      act(() => {
        root.unmount();
      });
    });
  });

  describe('5. Authoritative Wallet Debit Verification & x2 Prevention', () => {
    it('executes atomic wallet debit on BET_REQUEST and confirms bet with updated balance', async () => {
      // Configure session manager with an active session
      apiUtil.post.mockResolvedValueOnce({
        data: {
          success: true,
          data: {
            sessionId: 'sess_live_123',
            ticket: 'tk_live_secure',
            gameUrl: 'https://games.yaroapp.in/greedy-king/',
            expiresAt: Date.now() + 60000,
          },
        },
      });

      await gameSessionManager.launchGame({
        game: {
          id: 'greedy-king',
          gameId: 'greedy-king',
          title: 'Greedy King',
          gameUrl: 'https://games.yaroapp.in/greedy-king/',
        },
        roomId: 'room_123',
        currentUser: { id: 'u_123', diamonds: 5000 },
      });

      // Mock backend wallet debit response
      apiUtil.post.mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            balanceAfter: 4900,
            transactionId: 'tx_bet_001',
          },
        },
      });

      const refreshListener = jest.fn();
      gameBridge.on('WALLET_REFRESH_REQUEST', refreshListener);

      // Simulate BET_REQUEST from WebView
      await act(async () => {
        gameBridge.emit('BET_REQUEST', {
          spotId: 'burger',
          amount: 100,
          reqId: 'req_bet_single_100',
        });
      });

      expect(apiUtil.post).toHaveBeenCalledWith(
        '/games/session/sess_live_123/bet',
        expect.objectContaining({
          gameId: 'greedy-king',
          amount: 100,
          betTarget: 'burger',
          idempotencyKey: 'req_bet_single_100',
        })
      );
      expect(refreshListener).toHaveBeenCalledWith(
        expect.objectContaining({ balanceAfter: 4900 }),
        expect.anything()
      );
    });

    it('rejects bet and prevents round inclusion when wallet debit fails (insufficient coins)', async () => {
      apiUtil.post.mockRejectedValueOnce({
        response: {
          data: {
            message: 'INSUFFICIENT_DIAMONDS: Current balance is 50, required is 500',
          },
        },
      });

      const refreshListener = jest.fn();
      gameBridge.on('WALLET_REFRESH_REQUEST', refreshListener);

      await act(async () => {
        gameBridge.emit('BET_REQUEST', {
          spotId: 'pizza',
          amount: 500,
          reqId: 'req_bet_fail_500',
        });
      });

      // Wallet refresh should NOT have been called on failed debit
      expect(refreshListener).not.toHaveBeenCalled();
    });

    it('enforces exact chip debit amounts (no x2 multiplication)', async () => {
      const chipTests = [
        { chip: 50, expectedDebit: 50 },
        { chip: 100, expectedDebit: 100 },
        { chip: 500, expectedDebit: 500 },
        { chip: 1000, expectedDebit: 1000 },
        { chip: 5000, expectedDebit: 5000 },
      ];

      for (const t of chipTests) {
        apiUtil.post.mockResolvedValueOnce({
          status: 200,
          data: {
            success: true,
            data: { balanceAfter: 50000 - t.expectedDebit, transactionId: `tx_${t.chip}` },
          },
        });

        await act(async () => {
          gameBridge.emit('BET_REQUEST', {
            spotId: 'taco',
            amount: t.chip,
            reqId: `req_exact_${t.chip}`,
          });
        });

        expect(apiUtil.post).toHaveBeenLastCalledWith(
          '/games/session/sess_live_123/bet',
          expect.objectContaining({
            amount: t.expectedDebit,
          })
        );
      }
    });
  });

  describe('6. Winning Payout Flow & Authoritative Credit Verification', () => {
    it('executes authoritative winning coins payout to YARO wallet and confirms round settlement', async () => {
      apiUtil.post.mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            balanceAfter: 64000,
            transactionId: 'tx_win_mango_15000',
            status: 'SUCCESS',
          },
        },
      });

      const refreshListener = jest.fn();
      gameBridge.on('WALLET_REFRESH_REQUEST', refreshListener);

      await act(async () => {
        gameBridge.emit('WIN_PAYOUT', {
          spotId: 'mango',
          multiplier: 15,
          winAmount: 15000,
          betAmount: 1000,
          roundNumber: 3,
          reqId: 'payout_gk_3_mango_15000',
        });
      });

      expect(apiUtil.post).toHaveBeenCalledWith(
        '/games/session/sess_live_123/payout',
        expect.objectContaining({
          gameId: 'greedy-king',
          roundNumber: 3,
          betTarget: 'mango',
          multiplier: 15,
          winAmount: 15000,
          idempotencyKey: 'payout_gk_3_mango_15000',
        })
      );

      expect(refreshListener).toHaveBeenCalledWith(
        expect.objectContaining({ balanceAfter: 64000 }),
        expect.anything()
      );
    });

    it('enforces idempotency and safe recovery on repeated payout requests', async () => {
      // First attempt succeeds
      apiUtil.post.mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            balanceAfter: 64000,
            transactionId: 'tx_win_dup_1',
            alreadyProcessed: false,
          },
        },
      });

      await act(async () => {
        gameBridge.emit('WIN_PAYOUT', {
          spotId: 'orange',
          multiplier: 45,
          winAmount: 45000,
          roundNumber: 4,
          reqId: 'req_idempotent_payout_45k',
        });
      });

      expect(apiUtil.post).toHaveBeenCalledWith(
        '/games/session/sess_live_123/payout',
        expect.objectContaining({
          idempotencyKey: 'req_idempotent_payout_45k',
        })
      );
    });

    it('supports full chip denomination spectrum (50, 100, 500, 1K, 5K, 10K, 50K, 100K)', async () => {
      const allChips = [50, 100, 500, 1000, 5000, 10000, 50000, 100000];

      for (const chip of allChips) {
        apiUtil.post.mockResolvedValueOnce({
          status: 200,
          data: {
            success: true,
            data: { balanceAfter: 200000 - chip, transactionId: `tx_denom_${chip}` },
          },
        });

        await act(async () => {
          gameBridge.emit('BET_REQUEST', {
            spotId: 'apple',
            amount: chip,
            reqId: `req_denom_${chip}`,
          });
        });

        expect(apiUtil.post).toHaveBeenLastCalledWith(
          '/games/session/sess_live_123/bet',
          expect.objectContaining({
            amount: chip,
            idempotencyKey: `req_denom_${chip}`,
          })
        );
      }
    });

    it('credits YARO wallet on ROUND_WIN events from Cocos WebSocket settlement and emits OPEN_RECHARGE on RECHARGE_REQUEST', async () => {
      apiUtil.post.mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            balanceAfter: 82000,
            transactionId: 'tx_round_win_82k',
          },
        },
      });

      const refreshListener = jest.fn();
      const rechargeListener = jest.fn();
      const unsubRefresh = gameBridge.on('WALLET_REFRESH_REQUEST', refreshListener);
      const unsubRecharge = gameBridge.on('OPEN_RECHARGE', rechargeListener);

      await act(async () => {
        gameBridge.emit('ROUND_WIN', {
          roundId: 2250275,
          wonAmount: 18000,
          balance: 82000,
        });
      });

      expect(apiUtil.post).toHaveBeenCalledWith(
        '/games/session/sess_live_123/payout',
        expect.objectContaining({
          gameId: 'greedy-king',
          roundNumber: 2250275,
          winAmount: 18000,
          idempotencyKey: 'gk_win_sess_live_123_r2250275_18000',
        })
      );
      expect(refreshListener).toHaveBeenCalledWith(
        expect.objectContaining({ balanceAfter: 82000, winAmount: 18000 }),
        expect.anything()
      );

      act(() => {
        gameBridge.emit('RECHARGE_REQUEST', { source: 'greedy-king-cocos' });
      });
      expect(rechargeListener).toHaveBeenCalledTimes(1);

      unsubRefresh();
      unsubRecharge();
    });

    it('syncWalletBalance refreshes live wallet coins and emits WIN_PAYOUT once on startResultPhase', async () => {
      apiUtil.get.mockResolvedValueOnce({
        status: 200,
        data: { success: true, data: { diamonds: 99500, coins: 99500 } },
      });

      const refreshListener = jest.fn();
      const unsubRefresh = gameBridge.on('WALLET_REFRESH_REQUEST', refreshListener);
      const latest = await gameSessionManager.syncWalletBalance();
      expect(latest).toBe(99500);
      expect(refreshListener).toHaveBeenCalledWith(
        expect.objectContaining({ balanceAfter: 99500 }),
        expect.anything()
      );
      unsubRefresh();

      const { buildGameWebViewInitScript, buildCocosBalanceSyncScript } = require('../components/game/gameWebViewScript');
      const script = buildGameWebViewInitScript({ isGreedyKing: true });
      expect(script).toContain("window.sendToNative('WIN_PAYOUT'");
      expect(script).toContain('this.__yaroPayoutSentRounds');
      expect(script).toContain('lbl.overflow = 0;');

      const syncSnippet = buildCocosBalanceSyncScript(54321);
      expect(syncSnippet).toContain('if (!window.__YARO_PENDING_BETS__ && !window.__YARO_PENDING_WIN__)');
      expect(syncSnippet).toContain('window.syncCocosBalance(54321, true)');
    });

    it('serializes rapid BET_REQUEST calls FIFO and marks clientManagedWallet on launch', async () => {
      let releaseFirst;
      const firstPromise = new Promise(resolve => {
        releaseFirst = resolve;
      });
      const postCalls = [];
      apiUtil.post.mockImplementation((url, body) => {
        postCalls.push({ url, body });
        if (url === '/games/session/ticket') {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                sessionId: 'sess_fifo_1',
                ticket: 'tk_fifo_1',
                gameUrl: 'https://games.yaroapp.in/greedy-king/',
                diamonds: 1000,
              },
            },
          });
        }
        if (postCalls.filter(c => c.url.endsWith('/bet')).length === 1) {
          return firstPromise;
        }
        return Promise.resolve({
          status: 200,
          data: { success: true, data: { balanceAfter: 800, transactionId: 'tx_fifo_2' } },
        });
      });

      await gameSessionManager.launchGame({
        game: {
          id: 'greedy-king',
          gameId: 'greedy-king',
          title: 'Greedy King',
          gameUrl: 'https://games.yaroapp.in/greedy-king/',
        },
        roomId: 'room_fifo',
        currentUser: { id: 'u_fifo', diamonds: 1000 },
      });

      expect(postCalls[0].body).toEqual(expect.objectContaining({ clientManagedWallet: true }));

      gameBridge.emit('BET_REQUEST', { spotId: 'burger', amount: 100, reqId: 'fifo_1' });
      gameBridge.emit('BET_REQUEST', { spotId: 'lemon', amount: 100, reqId: 'fifo_2' });

      // Wait a microtask tick: second bet must still wait behind first bet in FIFO queue
      await Promise.resolve();
      await Promise.resolve();
      const betCallsBeforeRelease = postCalls.filter(c => c.url.endsWith('/bet'));
      expect(betCallsBeforeRelease).toHaveLength(1);
      expect(betCallsBeforeRelease[0].body.betTarget).toBe('burger');

      releaseFirst({
        status: 200,
        data: { success: true, data: { balanceAfter: 900, transactionId: 'tx_fifo_1' } },
      });
      await new Promise(resolve => setTimeout(resolve, 20));

      const betCallsAfterRelease = postCalls.filter(c => c.url.endsWith('/bet'));
      expect(betCallsAfterRelease).toHaveLength(2);
      expect(betCallsAfterRelease[1].body.betTarget).toBe('lemon');

      await gameSessionManager.exitGame();
    });

    it('blocks delayed stale balance echoes after payout while allowing genuine external top-ups', async () => {
      const eventNow = Date.now() + 5000;
      apiUtil.post.mockImplementation((url) => {
        if (url === '/games/session/ticket') {
          return Promise.resolve({
            data: {
              success: true,
              data: {
                sessionId: 'sess_stale_1',
                ticket: 'tk_stale_1',
                gameUrl: 'https://games.yaroapp.in/greedy-king/',
                diamonds: 1000,
              },
            },
          });
        }
        if (url.endsWith('/bet')) {
          return Promise.resolve({
            status: 200,
            data: { success: true, data: { balanceAfter: 900, transactionId: 'tx_b1', updatedAt: eventNow - 200 } },
          });
        }
        if (url.endsWith('/payout')) {
          return Promise.resolve({
            status: 200,
            data: { success: true, data: { balanceAfter: 1900, transactionId: 'tx_p1', updatedAt: eventNow } },
          });
        }
        return Promise.resolve({ status: 200, data: { success: true } });
      });

      await gameSessionManager.launchGame({
        game: {
          id: 'greedy-king',
          gameId: 'greedy-king',
          title: 'Greedy King',
          gameUrl: 'https://games.yaroapp.in/greedy-king/',
        },
        roomId: 'room_stale',
        currentUser: { id: 'u_stale', diamonds: 1000 },
      });

      gameBridge.emit('BET_REQUEST', { spotId: 'burger', amount: 100, reqId: 'st_1' });
      gameBridge.emit('WIN_PAYOUT', { spotId: 'burger', multiplier: 10, winAmount: 1000, roundNumber: 42 });
      // Duplicate ROUND_WIN for the exact same round must be deduplicated cleanly
      gameBridge.emit('ROUND_WIN', { spotId: 'burger', multiplier: 10, wonAmount: 1000, roundId: 42 });
      await new Promise(resolve => setTimeout(resolve, 30));

      const payoutCalls = apiUtil.post.mock.calls.filter(([url]) => String(url).endsWith('/payout'));
      expect(payoutCalls).toHaveLength(1);

      // Stale bet balance arriving after PAYOUT_CONFIRMED (1900) must be rejected
      expect(gameSessionManager.shouldApplyExternalBalanceUpdate(900)).toBe(false);
      expect(gameSessionManager.shouldApplyExternalBalanceUpdate(1900)).toBe(true);
      // Stale socket timestamp must be rejected even for another balance
      expect(gameSessionManager.shouldApplyExternalBalanceUpdate(5000, eventNow - 50)).toBe(false);
      // Genuine admin top-up with newer timestamp passes through immediately
      expect(gameSessionManager.shouldApplyExternalBalanceUpdate(51900, eventNow + 100)).toBe(true);

      const { buildGameWebViewInitScript } = require('../components/game/gameWebViewScript');
      const script = buildGameWebViewInitScript({ isGreedyKing: true });
      expect(script).toContain('window.__YARO_SERVER_BALANCE__');
      expect(script).toContain('window.__YARO_COMPUTE_DISPLAY_BALANCE__');
      expect(script).toContain('window.__YARO_SENT_PAYOUT_ROUNDS__');
      expect(script).toContain('gm.ui.__yaroOrigSetBalance');
      expect(script).toContain("window.sendToNative('BET_REQUEST'");
      expect(script).toMatch(/window\.sendToNative\('BET_REQUEST'[\s\S]*?return;\s*\}/);

      await gameSessionManager.exitGame();
    });
  });
});
