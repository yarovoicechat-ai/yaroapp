# Yaro App — Half-Screen Multiplayer Game Integration

## 1. Architecture Overview

Cocos Creator 3.8.x multiplayer games run directly inside the active `VoiceRoom` screen without navigating away or interrupting Agora voice audio:

- **Top 50%**: Existing Yaro Voice Room remains visible and interactive (`pointerEvents="box-none"` on the game wrapper — seats, mic controls, chat, gifts, and host/admin actions remain active).
- **Bottom 50%**: `GameContainer` (`height: 50%`) hosts a compact native `GameHeader` (title, server-authoritative wallet balance, transaction history, mute/unmute, fullscreen toggle, minimize, close) and `GameWebView` (`react-native-webview`).
- **Minimize Without Reload**: Minimizing hides the container (`display: 'none'`) while keeping the WebView mounted, showing a floating restore pill so returning to the game never triggers a WebView reload.
- **Agora Compatibility**: Game audio defaults to muted (`isMuted = true`), preventing audio focus conflicts with Agora RTC.

## 2. Key Files

- **Room Integration**: `src/screens/user/VoiceRoom.js` (Games trigger, `handleSelectGame`, `GameContainer` bottom 50% overlay, floating minimize pill).
- **Half-Screen Container & History**: `src/components/game/GameContainer.tsx` & `src/components/game/GameHeader.tsx`.
- **WebView & JS Bridge**: `src/components/game/GameWebView.tsx`, `src/components/game/GameBridge.ts`, `src/components/game/gameWebViewScript.ts`, `src/components/game/GameLoading.tsx`, `src/components/game/GameError.tsx`.
- **Session & Wallet State Machine**: `src/components/game/GameSessionManager.ts`.
- **Backend Endpoints (`YaroServer/src/modules/games/`)**:
  - `GET /api/games` — Game catalog
  - `GET /api/games/config` — Visibility config
  - `POST /api/games/session` — Create/join room-scoped session & issue short-lived launch ticket
  - `GET /api/games/session/:id` — Validate/fetch active session
  - `POST /api/games/session/:id/join` & `POST /api/games/session/:id/leave`
  - `POST /api/games/session/:id/bet` — Idempotent server-side bet/entry deduction
  - `POST /api/games/session/:id/payout` — Idempotent server-side verified payout credit
  - `POST /api/games/session/:id/result` — Server-side round settlement
  - `GET /api/games/wallet` — Authoritative wallet balance & transaction history
  - Socket.IO (`game.socket.ts`): `game:authenticate`, `game:place_bet`, `game:leave`, `game:player_joined`, `game:bet_placed`, `balanceUpdated`.

## 3. Security & Financial Integrity

- No JWT secrets or DB credentials in React Native or WebView.
- Launch uses short-lived single-use tickets (`POST /api/games/session`) injected into the WebView bootstrap before content load.
- All WebView messages are validated through `GameBridge` (`handleCocosMessage`) and serialized through `GameSessionManager.enqueueWalletOp` with idempotency keys (`reqId` / `payout_<sessionId>_r<round>_u<userId>_<amount>`).
- WebView never mutates wallet state directly; all debits, payouts, and refunds are executed and confirmed on `YaroServer`.

## 4. Lifecycle & Platform Verification

- **Android Back Button**: Closes history modal → exits fullscreen → minimizes game without leaving the Voice Room.
- **AppState Foreground/Background**: Handled in `GameSessionManager` (`setupAppStateListener`) to preserve session continuity and resync authoritative balance on resume.
- **Error Recovery**: `GameWebView` catches network/HTTP errors, retries with production host fallback, and exposes a Retry UI via `GameError`.
- **iOS Compatibility**: Uses `react-native-webview` with `useSafeAreaInsets()` bottom padding and `allowsInlineMediaPlayback` support.
