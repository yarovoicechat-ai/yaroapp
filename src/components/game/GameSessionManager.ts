import { AppState, AppStateStatus } from 'react-native';
import { apiUtil } from '../../utils/apiUtil';
import { getSocket } from '../../sockets';
import { gameBridge } from './GameBridge';
import {
  CocosToRnEventType,
  GameErrorPayload,
  GameResultPayload,
  PlayerActionPayload,
} from './GameBridgeTypes';

export type GameSessionState =
  | 'ROOM_ACTIVE'
  | 'CREATING_SESSION'
  | 'LOADING_GAME'
  | 'GAME_READY'
  | 'PLAYING'
  | 'MINIMIZED'
  | 'RECONNECTING'
  | 'COMPLETING'
  | 'EXITING'
  | 'ERROR';

export interface GameMetadata {
  id: string;
  gameId: string;
  title: string;
  category?: string;
  gameUrl: string;
  icon?: string;
  minBet?: number;
  maxBet?: number;
  multipliers?: number[];
  gradient?: string[];
}

export type StateChangeListener = (
  newState: GameSessionState,
  previousState: GameSessionState
) => void;

export class GameSessionManager {
  private currentState: GameSessionState = 'ROOM_ACTIVE';
  private previousState: GameSessionState = 'ROOM_ACTIVE';
  private activeGame: GameMetadata | null = null;
  private currentRoomId: string = '';
  private sessionId: string = '';
  private launchTicket: string = '';
  private stateListeners: Set<StateChangeListener> = new Set();
  private appStateSubscription: any = null;
  private bridgeUnsubscribers: (() => void)[] = [];
  private betInFlightCount: number = 0;
  private payoutInFlightCount: number = 0;
  private nextBetSeq: number = 0;
  private latestCommittedBetSeq: number = 0;
  private launchSeq: number = 0;
  private authoritativeBalance: number | undefined = undefined;
  private lastWalletCommitAt: number = 0;
  private lastWalletEventAt: number = 0;
  private recentWalletTrail: Array<{ balance: number; ts: number }> = [];
  private settledWinRounds: Set<string> = new Set();
  private walletOpQueue: Promise<void> = Promise.resolve();

  private recordCommittedBalance(balance: number, updatedAt?: number): void {
    const now = Date.now();
    this.authoritativeBalance = balance;
    this.lastWalletCommitAt = now;
    if (typeof updatedAt === 'number' && updatedAt > this.lastWalletEventAt) {
      this.lastWalletEventAt = updatedAt;
    }
    this.recentWalletTrail = this.recentWalletTrail
      .filter((entry) => now - entry.ts < 20000)
      .slice(-39);
    this.recentWalletTrail.push({ balance, ts: now });
  }

  /**
   * Guards Cocos WebView & AuthContext against delayed out-of-order Socket.IO
   * balanceUpdated events or stale /user/profile responses replaying older
   * balances from recent bets/payouts while still allowing genuine external
   * balance changes (e.g. admin top-ups or recharge).
   */
  public shouldApplyExternalBalanceUpdate(coins: number, updatedAt?: number): boolean {
    if (typeof coins !== 'number' || isNaN(coins)) return false;
    if (this.betInFlightCount > 0 || this.payoutInFlightCount > 0) return false;
    if (
      typeof updatedAt === 'number' &&
      updatedAt > 0 &&
      this.lastWalletEventAt > 0 &&
      updatedAt < this.lastWalletEventAt
    ) {
      return false;
    }
    const now = Date.now();
    if (this.sessionId || now - this.lastWalletCommitAt < 15000) {
      this.recentWalletTrail = this.recentWalletTrail.filter((entry) => now - entry.ts < 20000);
      if (typeof this.authoritativeBalance === 'number') {
        if (coins === this.authoritativeBalance) return true;
        if (now - this.lastWalletCommitAt < 15000 && this.recentWalletTrail.some((e) => e.balance === coins)) {
          return false;
        }
      }
    }
    return true;
  }

  private enqueueWalletOp(sessionIdSnapshot: string, op: () => Promise<void>): Promise<void> {
    const next = this.walletOpQueue.then(async () => {
      if (!this.sessionId || this.sessionId !== sessionIdSnapshot) return;
      await op();
    });
    this.walletOpQueue = next.catch(() => {});
    return next;
  }

  constructor() {
    this.setupAppStateListener();
  }

  public getState(): GameSessionState {
    return this.currentState;
  }

  public getActiveGame(): GameMetadata | null {
    return this.activeGame;
  }

  public getSessionId(): string {
    return this.sessionId;
  }

  public getLaunchTicket(): string {
    return this.launchTicket;
  }

  public onStateChange(listener: StateChangeListener): () => void {
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  private setState(nextState: GameSessionState) {
    if (this.currentState === nextState) return;
    this.previousState = this.currentState;
    this.currentState = nextState;
    this.stateListeners.forEach(fn => {
      try {
        fn(this.currentState, this.previousState);
      } catch (err) {
        console.warn('[GameSessionManager] Listener error:', err);
      }
    });
  }

  /**
   * Launch game: Requests single-use ticket and sets up bridge
   */
  public async launchGame(params: {
    game: GameMetadata;
    roomId: string;
    currentUser: {
      id?: string;
      _id?: string;
      userId?: string | number;
      name?: string;
      nickName?: string;
      image?: string;
      diamonds?: number;
      coins?: number;
    };
  }): Promise<{ success: boolean; sessionUrl?: string; balance?: number; error?: string }> {
    const myLaunchSeq = ++this.launchSeq;
    try {
      this.activeGame = params.game;
      this.currentRoomId = params.roomId;
      this.authoritativeBalance = undefined;
      this.betInFlightCount = 0;
      this.payoutInFlightCount = 0;
      this.nextBetSeq = 0;
      this.latestCommittedBetSeq = 0;
      this.lastWalletCommitAt = 0;
      this.lastWalletEventAt = 0;
      this.recentWalletTrail = [];
      this.settledWinRounds.clear();
      this.walletOpQueue = Promise.resolve();
      this.setState('CREATING_SESSION');

      const gameId = params.game.gameId || params.game.id;
      const resolvedUserId = String(
        params.currentUser?.id || params.currentUser?._id || params.currentUser?.userId || ''
      );
      const resolvedUserName = params.currentUser?.name || params.currentUser?.nickName || 'Player';

      // 1. Request launch ticket + live server coin balance from backend
      let response;
      const ticketBody = {
        gameId,
        roomId: params.roomId,
        userId: resolvedUserId,
        userName: resolvedUserName,
        clientManagedWallet: true,
      };
      try {
        response = await apiUtil.post('/games/session/ticket', ticketBody);
      } catch {
        response = await apiUtil.post('/games/session', ticketBody);
      }

      if (myLaunchSeq !== this.launchSeq) {
        return { success: false, error: 'Launch canceled' };
      }

      const data = response?.data?.data || response?.data;
      if (!data?.ticket || !data?.sessionId) {
        throw new Error(response?.data?.message || 'Failed to acquire game ticket');
      }

      let liveBalance: number | undefined =
        typeof data.balance === 'number'
          ? data.balance
          : typeof data.diamonds === 'number'
            ? data.diamonds
            : typeof data.coins === 'number'
              ? data.coins
              : undefined;

      if (typeof liveBalance !== 'number') {
        try {
          const walletRes = await apiUtil.get?.('/games/wallet');
          const walletData = walletRes?.data?.data || walletRes?.data;
          if (typeof walletData?.diamonds === 'number') {
            liveBalance = walletData.diamonds;
          } else if (typeof walletData?.coins === 'number') {
            liveBalance = walletData.coins;
          }
        } catch {}
      }

      // Never fall back to dummy/demo/local balance if server wallet is unavailable for Teen Patti
      if (typeof liveBalance !== 'number' || isNaN(liveBalance)) {
        if (gameId === 'teen-patti') {
          throw new Error('Could not verify your real Yaro wallet balance from server. Please retry.');
        }
        if (typeof params.currentUser?.diamonds === 'number') {
          liveBalance = Number(params.currentUser.diamonds);
        }
      }

      this.authoritativeBalance = typeof liveBalance === 'number' && !isNaN(liveBalance) ? liveBalance : undefined;

      this.sessionId = data.sessionId;
      this.launchTicket = data.ticket;
      gameBridge.setSessionId(data.sessionId);

      // 2. Set up Bridge event listeners
      this.setupBridgeListeners();

      // 3. Connect Socket.IO to game session
      const socket = getSocket();
      if (socket) {
        socket.emit('game:authenticate', { ticket: data.ticket, userId: resolvedUserId }, (res: any) => {
          if (res?.success) {
            if (typeof res?.user?.diamonds === 'number' && typeof this.authoritativeBalance !== 'number') {
              this.authoritativeBalance = Number(res.user.diamonds);
              gameBridge.emit('WALLET_REFRESH_REQUEST', { balanceAfter: this.authoritativeBalance });
            }
            console.log('[GameSessionManager] Socket authenticated for game session');
          }
        });
      }

      if (typeof this.authoritativeBalance === 'number') {
        gameBridge.emit('WALLET_REFRESH_REQUEST', { balanceAfter: this.authoritativeBalance });
      }

      this.setState('LOADING_GAME');

      const resolvedBaseUrl = String(
        data.gameUrl || params.game.gameUrl || `https://games.yaroapp.in/${gameId}/`
      ).trim().replace('https://api.yaroapp.in/games/', 'https://games.yaroapp.in/');
      const separator = resolvedBaseUrl.includes('?') ? '&' : '?';
      const sessionUrl = `${resolvedBaseUrl}${separator}ticket=${encodeURIComponent(
        data.ticket
      )}&sessionId=${encodeURIComponent(data.sessionId)}&roomId=${encodeURIComponent(
        params.roomId
      )}&userId=${encodeURIComponent(resolvedUserId)}&userName=${encodeURIComponent(
        resolvedUserName
      )}`;

      return { success: true, sessionUrl, balance: this.authoritativeBalance };
    } catch (err: any) {
      console.error('[GameSessionManager] Launch error:', err);
      this.setState('ERROR');
      return { success: false, error: err.message || 'Game launch failed' };
    }
  }

  private setupBridgeListeners() {
    this.cleanupBridgeListeners();

    // GAME_READY
    const unsubReady = gameBridge.on('GAME_READY', () => {
      if (this.currentState === 'LOADING_GAME') {
        this.setState('GAME_READY');
        this.setState('PLAYING');
      }
      if (typeof this.authoritativeBalance === 'number') {
        gameBridge.sendToCocos('UPDATE_SETTINGS' as any, {
          action: 'SYNC_BALANCE',
          balance: this.authoritativeBalance,
          balanceAfter: this.authoritativeBalance,
        });
      }
    });

    // GAME_MINIMIZED
    const unsubMinimized = gameBridge.on('GAME_MINIMIZED', () => {
      this.minimizeGame();
    });

    // GAME_EXIT
    const unsubExit = gameBridge.on('GAME_EXIT', () => {
      this.exitGame();
    });

    // GAME_ERROR
    const unsubError = gameBridge.on<GameErrorPayload>('GAME_ERROR', payload => {
      console.warn('[GameSessionManager] Game reported error:', payload);
      if (payload?.fatal) {
        this.setState('ERROR');
      }
    });

    // BET_REQUEST: Authoritative YARO Wallet Debit (strict FIFO queue prevents out-of-order UI/balance jumps)
    const unsubBet = gameBridge.on<{
      spotId: string;
      amount: number;
      roundNumber?: number;
      playerId?: string;
      reqId?: string;
    }>('BET_REQUEST', payload => {
      if (!payload?.amount || !this.sessionId) return;
      const sessionIdSnapshot = this.sessionId;
      const amount = Number(payload.amount);
      const spotId = payload.spotId || 'general';
      const roundNumber = Math.max(1, Math.floor(Number(payload.roundNumber) || 1));
      const idempotencyKey =
        payload.reqId ||
        `gk_bet_${sessionIdSnapshot}_${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${spotId}`;

      const mySeq = ++this.nextBetSeq;
      this.betInFlightCount += 1;

      void this.enqueueWalletOp(sessionIdSnapshot, async () => {
        try {
          const res = await apiUtil.post(`/games/session/${sessionIdSnapshot}/bet`, {
            gameId: this.activeGame?.gameId || 'greedy-king',
            amount,
            betTarget: spotId,
            roundNumber,
            idempotencyKey,
          });

          const data = res?.data?.data || res?.data;
          if (data?.success || res?.status === 200) {
            const balanceAfter = data?.balanceAfter;
            if (typeof balanceAfter === 'number' && mySeq >= this.latestCommittedBetSeq) {
              this.latestCommittedBetSeq = mySeq;
              this.recordCommittedBalance(balanceAfter, Number(data?.updatedAt) || Date.now());
            }
            const txId = data?.transactionId;
            this.betInFlightCount = Math.max(0, this.betInFlightCount - 1);

            // Notify Cocos WebView of successful authoritative debit
            gameBridge.sendToCocos('UPDATE_SETTINGS' as any, {
              action: 'BET_CONFIRMED',
              spotId,
              amount,
              reqId: payload.reqId || idempotencyKey,
              balanceAfter: this.authoritativeBalance ?? balanceAfter,
              transactionId: txId,
            });

            // Sync AuthContext/VoiceRoom cleanly once the queued burst finishes
            if (this.betInFlightCount === 0 && this.payoutInFlightCount === 0) {
              gameBridge.emit('WALLET_REFRESH_REQUEST', {
                balanceAfter: this.authoritativeBalance ?? balanceAfter,
                updatedAt: this.lastWalletCommitAt,
              });
            }
          } else {
            this.betInFlightCount = Math.max(0, this.betInFlightCount - 1);
            throw new Error(data?.message || 'Debit failed');
          }
        } catch (err: any) {
          this.betInFlightCount = Math.max(0, this.betInFlightCount - 1);
          const errMsg = err?.response?.data?.message || err?.message || 'Insufficient Coins';
          console.warn('[GameSessionManager] Wallet debit rejected:', errMsg);
          gameBridge.sendToCocos('UPDATE_SETTINGS' as any, {
            action: 'BET_REJECTED',
            spotId,
            amount,
            reqId: payload.reqId || idempotencyKey,
            error: errMsg,
          });
        }
      });
    });

    // WIN_PAYOUT & ROUND_WIN: Authoritative Winning Coins Payout to YARO Wallet (serialized after any in-flight bets)
    const handleWinningPayout = (payload: {
      spotId?: string;
      multiplier?: number;
      winAmount?: number;
      wonAmount?: number;
      betAmount?: number;
      roundNumber?: number;
      roundId?: number;
      reqId?: string;
    }) => {
      const winAmount = Number(payload?.winAmount ?? payload?.wonAmount ?? 0);
      if (!winAmount || winAmount <= 0 || !this.sessionId) return;
      const sessionIdSnapshot = this.sessionId;
      const spotId = payload.spotId || 'winner';
      const multiplier = Math.max(1, Number(payload.multiplier) || 1);
      const roundNumber = Number(payload.roundNumber ?? payload.roundId) || 1;
      const roundDedupeKey = roundNumber > 1
        ? `${sessionIdSnapshot}:${roundNumber}`
        : `${sessionIdSnapshot}:r1:${winAmount}:${spotId}`;
      if (this.settledWinRounds.has(roundDedupeKey)) {
        return;
      }
      this.settledWinRounds.add(roundDedupeKey);
      const idempotencyKey = payload.reqId || `gk_win_${sessionIdSnapshot}_r${roundNumber}_${winAmount}`;
      this.payoutInFlightCount += 1;

      void this.enqueueWalletOp(sessionIdSnapshot, async () => {
        try {
          const res = await apiUtil.post(`/games/session/${sessionIdSnapshot}/payout`, {
            gameId: this.activeGame?.gameId || 'greedy-king',
            roundNumber,
            betTarget: spotId,
            multiplier,
            winAmount,
            idempotencyKey,
          });

          const data = res?.data?.data || res?.data;
          if (data?.success || res?.status === 200) {
            const balanceAfter = data?.balanceAfter;
            if (typeof balanceAfter === 'number') {
              this.recordCommittedBalance(balanceAfter, Number(data?.updatedAt) || Date.now());
            }
            const txId = data?.transactionId;

            // Confirm payout to Game WebView
            gameBridge.sendToCocos('UPDATE_SETTINGS' as any, {
              action: 'PAYOUT_CONFIRMED',
              spotId,
              winAmount,
              balanceAfter,
              transactionId: txId,
            });

            // Refresh wallet balance across VoiceRoom and user profile
            gameBridge.emit('WALLET_REFRESH_REQUEST', {
              balanceAfter,
              winAmount,
              updatedAt: this.lastWalletCommitAt,
            });
          }
        } catch (err: any) {
          console.error('[GameSessionManager] Payout credit failed:', err?.message);
        } finally {
          this.payoutInFlightCount = Math.max(0, this.payoutInFlightCount - 1);
        }
      });
    };

    const unsubWin = gameBridge.on('WIN_PAYOUT', handleWinningPayout);
    const unsubRoundWin = gameBridge.on('ROUND_WIN', handleWinningPayout);

    // RECHARGE_REQUEST: Open in-app recharge flow
    const unsubRecharge = gameBridge.on('RECHARGE_REQUEST', () => {
      gameBridge.emit('OPEN_RECHARGE');
    });

    this.bridgeUnsubscribers.push(
      unsubReady,
      unsubMinimized,
      unsubExit,
      unsubError,
      unsubBet,
      unsubWin,
      unsubRoundWin,
      unsubRecharge
    );
  }

  private cleanupBridgeListeners() {
    this.bridgeUnsubscribers.forEach(fn => fn());
    this.bridgeUnsubscribers = [];
  }

  /**
   * Minimize the active game
   */
  public minimizeGame(): void {
    if (this.currentState === 'PLAYING' || this.currentState === 'GAME_READY') {
      this.setState('MINIMIZED');
      gameBridge.pauseGame();
    }
  }

  /**
   * Fetch latest live wallet balance from YaroServer and sync both Cocos WebView & AuthContext
   */
  public async syncWalletBalance(): Promise<number | undefined> {
    if (this.betInFlightCount > 0 || this.payoutInFlightCount > 0) return this.authoritativeBalance;
    try {
      const walletRes = await apiUtil.get?.('/games/wallet');
      const walletData = walletRes?.data?.data || walletRes?.data;
      const liveBalance =
        typeof walletData?.diamonds === 'number'
          ? walletData.diamonds
          : typeof walletData?.coins === 'number'
            ? walletData.coins
            : undefined;
      if (typeof liveBalance === 'number' && !isNaN(liveBalance)) {
        this.recordCommittedBalance(liveBalance, Date.now());
        gameBridge.sendToCocos('UPDATE_SETTINGS' as any, {
          action: 'SYNC_BALANCE',
          balance: liveBalance,
          balanceAfter: liveBalance,
        });
        gameBridge.emit('WALLET_REFRESH_REQUEST', {
          balanceAfter: liveBalance,
          updatedAt: this.lastWalletCommitAt,
        });
        return liveBalance;
      }
    } catch {}
    return this.authoritativeBalance;
  }

  /**
   * Restore minimized game back to half-screen
   */
  public restoreGame(): void {
    if (this.currentState === 'MINIMIZED') {
      this.setState('PLAYING');
      gameBridge.resumeGame();
      void this.syncWalletBalance();
    }
  }

  /**
   * Exit game session cleanly
   */
  public async exitGame(): Promise<void> {
    const exitLaunchSeq = ++this.launchSeq;
    if (this.currentState === 'ROOM_ACTIVE' || this.currentState === 'EXITING') return;

    this.setState('EXITING');

    try {
      gameBridge.exitGame();

      // Notify backend that user left session
      if (this.sessionId) {
        try {
          await apiUtil.post(`/games/session/${this.sessionId}/leave`, {});
        } catch {}
        const socket = getSocket();
        if (socket) {
          socket.emit('game:leave', { sessionId: this.sessionId });
        }
      }
    } finally {
      if (exitLaunchSeq === this.launchSeq) {
        this.cleanupBridgeListeners();
        this.activeGame = null;
        this.sessionId = '';
        this.launchTicket = '';
        this.authoritativeBalance = undefined;
        this.betInFlightCount = 0;
        this.payoutInFlightCount = 0;
        this.nextBetSeq = 0;
        this.latestCommittedBetSeq = 0;
        this.lastWalletCommitAt = 0;
        this.lastWalletEventAt = 0;
        this.recentWalletTrail = [];
        this.settledWinRounds.clear();
        this.walletOpQueue = Promise.resolve();
        this.setState('ROOM_ACTIVE');
      }
    }
  }

  /**
   * App state listener for background / foreground
   */
  private setupAppStateListener() {
    this.appStateSubscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        if (nextState === 'background' || nextState === 'inactive') {
          if (this.currentState === 'PLAYING') {
            gameBridge.pauseGame();
          }
        } else if (nextState === 'active') {
          if (this.currentState === 'PLAYING') {
            gameBridge.resumeGame();
            void this.syncWalletBalance();
          }
        }
      }
    );
  }

  public destroy(): void {
    if (this.appStateSubscription) {
      this.appStateSubscription.remove();
      this.appStateSubscription = null;
    }
    this.cleanupBridgeListeners();
    this.stateListeners.clear();
  }
}

export const gameSessionManager = new GameSessionManager();
