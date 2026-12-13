# Yaro adaptive performance report

**Checked:** 13 December 2026 (IST)  
**Branch:** `codex/merge-yaroapp` in isolated `YaroAppMerged` worktree  
**Base:** GitHub `origin/main` at `80cbe232774004e5df5cf946e7851aa0750627dd`  
**State:** changes are local and uncommitted; no release or production deploy was made.

## What changed

- `android/app/src/main/java/yaro/vc/app/YaroDeviceRuntimeModule.kt:35` adds foreground-only Android signals: memory class/pressure, app PSS, CPU every 30 seconds, battery temperature/charging, connectivity/validated network, thermal status listener and frame-duration counts. It unregisters monitors on pause and React invalidation. `MainApplication.kt:27` registers the package.
- `src/performance/adaptiveRuntime.js:42` classifies request/network quality; `:51` classifies device/thermal/frame samples; `:107` owns the native/AppState lifecycle. Profile changes feed media/UI components without restarting the app.
- `src/components/AssetImage.js:43` bounds retries under poor connectivity and keeps native image resizing; `src/components/SvgaView.js:85` and `src/components/GiftMedia.js:85` cap decorative effects and pause/restrict remote media when device/network conditions are poor. `src/components/room/VipMicWave.js` reduces speaking ripples on lower profiles.
- `src/screens/call/VideoCallScreen.js:140` and `src/screens/user/LiveStreamScreen.js:292` reduce publishing resolution/frame rate from 540x960 at 15 FPS to 360x640 at 10 FPS during low device profile or Agora transmit-quality degradation. Video is restored only after five consecutive good quality callbacks; audio handling is untouched.
- `App.tsx:83` starts and stops the runtime; `:116` shows an unobtrusive poor/offline notice.

## Evidence and limits

Baseline device evidence is from an existing Android 0.3.0 install, not a repeatable per-screen run: PSS 324,725 KB (~317 MiB), graphics memory 104,176 KB (~102 MiB), battery 32.1 C while charging, thermal status normal. Historical `gfxinfo` reported 29.99% janky frames and 30 ms CPU frame-time p95 across 12,528 frames from prior sessions. Do not interpret this as an isolated home/room baseline or an after result.

Focused Jest checks for the adaptive classifier and bounded cache pass (2 suites, 7 tests); Babel parsed 19 changed/new JS/TSX modules. Native Kotlin compile and device after-build measurement are pending because Gradle failed to load its Windows `native-platform.dll`. See `YARO_BEFORE_AFTER_BENCHMARKS.md`.

Profiles use OS low-RAM/low-memory flags, current thermal status, available memory relative to Android's reported threshold, observed frame samples and request samples. The implementation does not force CPU/GPU clocks, claim carrier packet-loss measurement, terminate calls, or disable Agora audio. It does not yet turn on deep traces or provide a low-RAM/thermal sustained-use test. Exact improvement in FPS, PSS or temperature has not been measured.

## Remaining work

- Build/install this branch after Gradle native tooling works; repeat fresh home, room scrolling, gift effects and live camera captures with the same device/session recipe.
- Verify profile transition timing and callback behavior on a physical Android device and a second low-memory device.
- Verify that every screen applies existing freeze/pagination work from latest; this runtime is an adaptation layer, not a screen-by-screen audit of all product surfaces.
- Treat battery temperature as a reported sensor value, not an app-specific heat attribution.
