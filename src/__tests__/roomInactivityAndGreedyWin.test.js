import vm from 'vm';
import { evaluateRoomInactivity, ROOM_INACTIVITY_TIMEOUT_MS } from '../utils/roomInactivity';
import { resolveDisplayId } from '../utils/identityId';
import { buildGameWebViewInitScript } from '../components/game/gameWebViewScript';

describe('Room 10-min inactivity auto-leave, Test/Fake ID display, and Greedy Win 1x fix', () => {
  it('kicks unseated user after 10 minutes without joining a seat', () => {
    const start = 1_000_000;
    expect(
      evaluateRoomInactivity({
        now: start + ROOM_INACTIVITY_TIMEOUT_MS - 1000,
        isSeated: false,
        unseatedSince: start,
      }).shouldKick
    ).toBe(false);

    const res = evaluateRoomInactivity({
      now: start + ROOM_INACTIVITY_TIMEOUT_MS,
      isSeated: false,
      unseatedSince: start,
    });
    expect(res.shouldKick).toBe(true);
    expect(res.reason).toBe('no_seat');
  });

  it('kicks seated muted user after 10 minutes on mute', () => {
    const start = 2_000_000;
    expect(
      evaluateRoomInactivity({
        now: start + ROOM_INACTIVITY_TIMEOUT_MS - 500,
        isSeated: true,
        isMuted: true,
        seatedSince: start,
        mutedSince: start,
        lastSpokeAt: start,
      }).shouldKick
    ).toBe(false);

    const res = evaluateRoomInactivity({
      now: start + ROOM_INACTIVITY_TIMEOUT_MS,
      isSeated: true,
      isMuted: true,
      seatedSince: start,
      mutedSince: start,
      lastSpokeAt: start,
    });
    expect(res.shouldKick).toBe(true);
    expect(res.reason).toBe('muted');
  });

  it('keeps unmuted seated user in room even when silent', () => {
    const start = 3_000_000;
    const spokeAt = start + 5 * 60 * 1000;

    expect(
      evaluateRoomInactivity({
        now: start + ROOM_INACTIVITY_TIMEOUT_MS + 60_000,
        isSeated: true,
        isMuted: false,
        seatedSince: start,
        mutedSince: null,
        lastSpokeAt: spokeAt,
      }).shouldKick
    ).toBe(false);

    const res = evaluateRoomInactivity({
      now: spokeAt + ROOM_INACTIVITY_TIMEOUT_MS,
      isSeated: true,
      isMuted: false,
      seatedSince: start,
      mutedSince: null,
      lastSpokeAt: spokeAt,
    });
    expect(res.shouldKick).toBe(false);
    expect(res.reason).toBe(null);
  });

  it('exempts room owner and global room manager from auto-kick', () => {
    const start = 4_000_000;
    expect(
      evaluateRoomInactivity({
        now: start + ROOM_INACTIVITY_TIMEOUT_MS * 3,
        isExempt: true,
        isSeated: true,
        isMuted: true,
        seatedSince: start,
        mutedSince: start,
      }).shouldKick
    ).toBe(false);
  });

  it('never kicks an actively speaking user even if mute or seat sync lagged', () => {
    const start = 5_000_000;
    const now = start + ROOM_INACTIVITY_TIMEOUT_MS + 60_000;
    expect(
      evaluateRoomInactivity({
        now,
        isSeated: true,
        isMuted: true,
        seatedSince: start,
        mutedSince: start,
        lastSpokeAt: now - 15_000,
      }).shouldKick
    ).toBe(false);
    expect(
      evaluateRoomInactivity({
        now,
        isSeated: false,
        unseatedSince: start,
        lastSpokeAt: now - 30_000,
      }).shouldKick
    ).toBe(false);
  });

  it('resolves display ID normally for test/fake accounts just like regular users', () => {
    expect(resolveDisplayId({ userId: 1000000999, isTestAccount: true })).toEqual({
      effectiveId: '1000000999',
      isUnique: false,
    });
  });

  it('does not double-count Greedy King 3000 win into 6000 across Result + Payout + Settlement', () => {
    jest.useFakeTimers();
    try {
      const postedMessages = [];
      const mockSpot = {
        spotId: 'mango',
        displayName: 'Mango',
        multiplier: 5,
        currentBet: 600,
        setHighlight: jest.fn(),
        setDimmed: jest.fn(),
        playWinFlash: jest.fn(),
        clearBet: jest.fn(),
        addBet: jest.fn(),
      };
      const mockUi = {
        setStatus: jest.fn(),
        setBalance: jest.fn(),
        updateBalanceDisplay: jest.fn(),
        setTotalBet: jest.fn(),
        setTodaysWin: jest.fn(function (v) {
          this._todaysWin = v;
        }),
        setTimer: jest.fn(),
        setPhaseTitle: jest.fn(),
        updateHistory: jest.fn(),
        showResultModal: jest.fn(),
        showBettingStartedBanner: jest.fn(),
        hideWinModal: jest.fn(),
        _todaysWin: 0,
      };
      const mockGm = {
        node: {
          getChildByName: () => null,
        },
        ui: mockUi,
        bettingSpots: [mockSpot],
        _winningSpotIndex: 0,
        _currentHighlightIndex: 0,
        _spinTotalSteps: 24,
        _spinCurrentStep: 24,
        _history: [],
        _balance: 10000,
        _todaysWin: 0,
        _isServerControlled: true,
        _state: 'SPINNING',
        _moveGlowToSpot: jest.fn(),
        _layoutForViewport: jest.fn(),
        _onSpotClicked: jest.fn(),
        onRechargeClicked: jest.fn(),
        update: jest.fn(),
        startSpinningPhase: jest.fn(),
        _updateBettingPhase: jest.fn(),
        _updateSpinningPhase: jest.fn(),
        startResultPhase: function () {
          const spot = this.bettingSpots[this._winningSpotIndex];
          const win = (spot ? spot.currentBet : 0) * (spot ? spot.multiplier : 5); // 600 * 5 = 3000
          if (win > 0) {
            this._balance += win;
            this._todaysWin += win;
            this.ui.setBalance(this._balance, true);
            this.ui.setTodaysWin(this._todaysWin);
          }
        },
        startPayoutPhase: function () {
          const spot = this.bettingSpots[this._winningSpotIndex];
          const win = (spot ? spot.currentBet : 0) * (spot ? spot.multiplier : 5); // 600 * 5 = 3000 again in Cocos
          if (win > 0) {
            this._balance += win;
            this._todaysWin += win;
            this.ui.setBalance(this._balance, true);
            this.ui.setTodaysWin(this._todaysWin);
          }
        },
        _onServerMessage: function (msg) {
          if (msg.type === 'ROUND_SETTLEMENT' && msg.wonAmount > 0) {
            this._todaysWin += msg.wonAmount;
            this.ui.setTodaysWin(this._todaysWin);
          }
        },
      };

      const sandbox = {
        window: null,
        document: {
          readyState: 'complete',
          documentElement: { style: {}, appendChild: jest.fn() },
          head: { appendChild: jest.fn() },
          body: { style: {} },
          getElementById: () => null,
          querySelector: () => null,
          querySelectorAll: () => [],
          createElement: () => ({ style: {}, set id(v) {}, set textContent(v) {} }),
          addEventListener: jest.fn(),
        },
        Event: function () {},
        ReactNativeWebView: {
          postMessage: (raw) => postedMessages.push(JSON.parse(raw)),
        },
        console,
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
      };
      sandbox.window = sandbox;
      sandbox.window.__YARO_SESSION_ID__ = 'sess_live_test';
      sandbox.window.__YARO_INITIAL_COINS__ = 10000;
      sandbox.window.gameManager = mockGm;

      const script = buildGameWebViewInitScript({ isGreedyKing: true });
      vm.runInNewContext(script, sandbox);

      // Trigger the 50ms mgrPollTimer to install hooks
      jest.advanceTimersByTime(100);

      // Simulate server round #2256570 RESULT -> PAYOUT -> ROUND_SETTLEMENT
      mockGm._onServerMessage({
        type: 'PHASE_CHANGE',
        roundId: 2256570,
        state: 'RESULT',
        timer: 5,
        winner: { id: 'mango', name: 'Mango', multiplier: 5 },
      });

      expect(mockGm._todaysWin).toBe(3000);
      expect(mockUi._todaysWin).toBe(3000);

      // Simulate Cocos 4s scheduled startPayoutPhase() + server PAYOUT tick
      mockGm.startPayoutPhase();
      expect(mockGm._todaysWin).toBe(3000);
      expect(mockUi._todaysWin).toBe(3000);

      // Simulate duplicate ROUND_SETTLEMENT for the same round
      mockGm._onServerMessage({
        type: 'ROUND_SETTLEMENT',
        roundId: 2256570,
        wonAmount: 3000,
        balance: 13000,
      });
      expect(mockGm._todaysWin).toBe(3000);
      expect(mockUi._todaysWin).toBe(3000);

      // Ensure only ONE WIN_PAYOUT for 3000 was emitted to native
      const winMsgs = postedMessages.filter((m) => m.type === 'WIN_PAYOUT' || m.type === 'ROUND_WIN');
      expect(winMsgs.length).toBe(1);
      expect(winMsgs[0].payload.winAmount).toBe(3000);
    } finally {
      jest.useRealTimers();
    }
  });
});
