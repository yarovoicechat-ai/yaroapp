import { formatCompactBalance } from '../utils/numberUtil';
import { GameSessionManager } from '../components/game/GameSessionManager';
import { gameBridge } from '../components/game/GameBridge';
import { apiUtil } from '../utils/apiUtil';

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    post: jest.fn(),
    get: jest.fn(),
  },
}));

jest.mock('../sockets', () => ({
  getSocket: jest.fn(() => null),
}));

describe('Teen Patti Real Yaro Wallet Integration (No Dummy Balance)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('formats coins cleanly: exact below 100,000 and K/M/B/T at >= 100,000', () => {
    expect(formatCompactBalance(0)).toBe('0');
    expect(formatCompactBalance(500)).toBe('500');
    expect(formatCompactBalance(99999)).toBe('99,999');
    expect(formatCompactBalance(100000)).toBe('100K');
    expect(formatCompactBalance(1500000)).toBe('1.5M');
    expect(formatCompactBalance(2300000000)).toBe('2.3B');
  });

  it('loads distinct real server wallet balances for 3 different Yaro user accounts with zero leakage', async () => {
    const accounts = [
      { id: 'u1', name: 'User One', serverDiamonds: 750 },
      { id: 'u2', name: 'User Two', serverDiamonds: 150000 },
      { id: 'u3', name: 'User Three', serverDiamonds: 2500000 },
    ];

    for (const acc of accounts) {
      const mgr = new GameSessionManager();
      apiUtil.post.mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            sessionId: `sess_${acc.id}`,
            ticket: `ticket_${acc.id}`,
            gameUrl: 'https://games.yaroapp.in/teen-patti/',
            diamonds: acc.serverDiamonds,
            balance: acc.serverDiamonds,
          },
        },
      });

      const res = await mgr.launchGame({
        game: { id: 'teen-patti', gameId: 'teen-patti', title: 'Yaro Teen Patti', gameUrl: 'https://games.yaroapp.in/teen-patti/' },
        roomId: 'room_100000026',
        currentUser: { id: acc.id, name: acc.name, diamonds: 999999 }, // stale local value must be ignored
      });

      expect(res.success).toBe(true);
      expect(res.balance).toBe(acc.serverDiamonds);
      expect(res.sessionUrl).toContain('https://games.yaroapp.in/teen-patti/');
      await mgr.exitGame();
    }
  });

  it('fails cleanly with error instead of showing dummy coins when server wallet API fails', async () => {
    const mgr = new GameSessionManager();
    apiUtil.post.mockResolvedValueOnce({
      status: 200,
      data: {
        success: true,
        data: {
          sessionId: 'sess_fail',
          ticket: 'ticket_fail',
          gameUrl: 'https://games.yaroapp.in/teen-patti/',
          // No balance returned
        },
      },
    });
    apiUtil.get.mockRejectedValueOnce(new Error('Wallet service unavailable'));

    const res = await mgr.launchGame({
      game: { id: 'teen-patti', gameId: 'teen-patti', title: 'Yaro Teen Patti', gameUrl: 'https://games.yaroapp.in/teen-patti/' },
      roomId: 'room_100000026',
      currentUser: { id: 'u_fail', name: 'Offline User' },
    });

    expect(res.success).toBe(false);
    expect(res.error).toMatch(/real Yaro wallet balance/i);
  });

  it('routes Teen Patti bet debit and winning payout through authoritative YaroServer endpoints', async () => {
    const mgr = new GameSessionManager();
    apiUtil.post
      .mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            sessionId: 'sess_tx_1',
            ticket: 'ticket_tx_1',
            gameUrl: 'https://games.yaroapp.in/teen-patti/',
            diamonds: 5000,
            balance: 5000,
          },
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            success: true,
            balanceAfter: 4500,
            transactionId: 'tx_bet_1',
          },
        },
      })
      .mockResolvedValueOnce({
        status: 200,
        data: {
          success: true,
          data: {
            success: true,
            balanceAfter: 5500,
            transactionId: 'tx_win_1',
          },
        },
      });

    await mgr.launchGame({
      game: { id: 'teen-patti', gameId: 'teen-patti', title: 'Yaro Teen Patti', gameUrl: 'https://games.yaroapp.in/teen-patti/' },
      roomId: 'room_100000026',
      currentUser: { id: 'u_tx', name: 'Tx Tester' },
    });

    const walletEvents = [];
    const unsub = gameBridge.on('WALLET_REFRESH_REQUEST', (p) => walletEvents.push(p));

    gameBridge.emit('BET_REQUEST', { spotId: 'A', amount: 500, reqId: 'tp_bet_test_1' });
    await new Promise((r) => setTimeout(r, 40));

    gameBridge.emit('WIN_PAYOUT', { spotId: 'teen_patti_win', multiplier: 2, winAmount: 1000, roundNumber: 101, reqId: 'tp_win_test_1' });
    await new Promise((r) => setTimeout(r, 40));

    unsub();

    expect(apiUtil.post).toHaveBeenNthCalledWith(2, '/games/session/sess_tx_1/bet', expect.objectContaining({
      gameId: 'teen-patti',
      amount: 500,
      betTarget: 'A',
      idempotencyKey: 'tp_bet_test_1',
    }));
    expect(apiUtil.post).toHaveBeenNthCalledWith(3, '/games/session/sess_tx_1/payout', expect.objectContaining({
      gameId: 'teen-patti',
      winAmount: 1000,
      idempotencyKey: 'tp_win_test_1',
    }));
    expect(walletEvents.some((e) => e.balanceAfter === 4500)).toBe(true);
    expect(walletEvents.some((e) => e.balanceAfter === 5500)).toBe(true);

    await mgr.exitGame();
  });
});
