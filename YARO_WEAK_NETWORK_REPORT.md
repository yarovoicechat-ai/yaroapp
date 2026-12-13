# Yaro weak-network report

**Checked:** 13 December 2026 (IST) · **Base:** `80cbe232` · **Branch:** `codex/merge-yaroapp`

## Changes

- `src/utils/apiUtil.js:39` measures request outcomes and retries bounded read-only GET/HEAD/OPTIONS failures with exponential delay and jitter. It does not blindly retry writes or finance actions. `:90` deduplicates matching in-flight GETs and scopes private requests to an auth epoch. `YouTubeSearchModal.js` cancels stale searches as the query/modal changes.
- `src/performance/adaptiveRuntime.js:42` derives network quality from validated connectivity and a rolling window of the latest 20 request durations/failures, plus socket connection failures. Android link speed alone is not used as a quality verdict.
- `src/screens/user/LiveListScreen.js:106` serves a public room-list snapshot while refreshing when connected; on offline it leaves cached rooms visible, suppresses polling, and uses 60-second polling under poor connectivity instead of 15 seconds. Only non-private room entries are cached after recursive removal of common credential/contact/wallet fields.
- `src/utils/localReadCache.js:5` bounds storage to 20 entries, 300 KB per serialized entry and seven days max staleness. `src/context/AuthProvider.js:22` version-tags user-profile cache, expires at seven days and removes financial/auth fields. Wallet values remain server-authoritative.
- `src/components/AssetImage.js:43` bounds retries; its `resizeMultiplier` only changes local decode/render size and does **not** reduce downloaded bytes. Remote SVGA/video loads are deferred or paused under constrained links; see `SvgaView.js` and `GiftMedia.js`.
- `src/components/AdaptiveConnectionNotice.js:11` clearly says offline actions require a connection and users must wait for server confirmation. The app does not queue general writes for later.

## What was measured

The connected phone had Wi-Fi and LTE connectivity in the earlier audit. No controlled 2G/3G shaping, packet loss, high-latency profile, network handoff, or weak-carrier reproduction was run. Five earlier workstation health probes were 201–234 ms; those do not represent phone API latency. Unit checks pass (7/7) and the 19 changed/new JS/TSX modules parsed via Babel.

## Gaps

No global P0/P1/P2 request scheduler, general write queue, idempotency retrofit, ETag support, outgoing-media compressor, or server-payload pagination changes were introduced because their contracts/benefit were not established in this branch. Socket.IO has one singleton with exponential reconnect (1 second initial, max 30 seconds), but reconnection does not itself prove message delivery/ack semantics. Validate duplicate listener and delivery behavior with reconnect tests before changing event semantics. Run controlled network shaping and prove key screen usability and write confirmation before claiming weak-network completion.
