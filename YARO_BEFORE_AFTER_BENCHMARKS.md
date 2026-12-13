# Yaro before/after benchmarks

**Date:** 13 December 2026 (IST)  
**App baseline ref:** `80cbe232774004e5df5cf946e7851aa0750627dd`  
**Optimized source:** isolated `YaroAppMerged`, branch `codex/merge-yaroapp` (uncommitted)

| Metric | Before / baseline evidence | After | Interpretation |
|---|---:|---:|---|
| Connected Vivo app PSS | 324,725 KB (~317 MiB), one foreground sample | Not measured | No optimized APK built/installed |
| Graphics memory | 104,176 KB (~102 MiB), one sample | Not measured | Not a clean per-screen comparison |
| Historical janky frames | 29.99% over 12,528 cumulative frames | Not measured | Cross-session history; not a reproducible baseline |
| Historical CPU frame-time p95 | 30 ms | Not measured | Same cumulative graphics history |
| Battery temperature / thermal | 32.1 C while charging; OS thermal status 0 (normal) | Not measured | Did not reproduce reported heat |
| Workstation public health probes | Five requests: 201–234 ms | Not rerun | Narrow workstation network vantage point |
| Monitoring-reported process RSS | 508.96 MB | Not rerun | Single production snapshot; not a trend |
| Adaptive/cache tests | No matching test baseline | 7/7 pass | Current focused JS unit tests only |
| Changed/new JS/TSX parse | No matching parse baseline | 19 modules parsed via Babel | Syntax check, not behavioral or native build proof |
| Android Kotlin build | Existing installed APK was available | Blocked | Gradle startup failed loading Windows `native-platform.dll`; no source compile result |
| Weak-network/thermal sustained test | Not performed | Not performed | No shaping, 30/60-minute run or controlled warm-device trial |

## Test failures / existing contract mismatches

- `youtubeWatchTogether.test.js` expects `apiUtil.get` to be called with a single argument, while the search implementation uses an AbortController `signal` in the second Axios config argument. Its full focused suite failed; with a 15-second timeout the first case fails its outdated mock expectation rather than timing out. The implementation fallback starts at `/voice-club/youtube/search` and tries `/youtube/search` only after failure.
- `messageNotifications.test.js` was brought over from local app changes and currently fails against this worktree's Jest mock and `MessageNotificationService.js` contract (`AndroidStyle.INBOX` missing in mock, differing style/action/idempotency expectations). This is outside the performance patch and should be reconciled separately before considering the overall merge complete.
- Kotlin module build verification is blocked by local Gradle native tooling startup, so native compile correctness is still unknown.

## Conclusion

No numeric before/after speed, jank, heat, memory or server-capacity improvement is claimed. The source adds measurable runtime signals and adaptive behavior, and the focused logic tests pass, but optimization is not verified on the device. Repeat the same screen-level traces on the same Android device with baseline and rebuilt branch APKs, and run a controlled weak-network test before using performance targets or deciding server upgrade.
