# Yaro memory and GPU report

**Checked:** 13 December 2026 (IST) · **Base:** `80cbe232` · **Branch:** `codex/merge-yaroapp`

## Baseline

The installed app's audit snapshot showed PSS 324,725 KB (~317 MiB), graphics memory 104,176 KB (~102 MiB), and CPU 0.4% at one idle capture. Historical, cross-session graphics totals covered 12,528 frames with 29.99% jank, CPU frame-time p95 30 ms and GPU frame-time p95 10 ms. These are not a fresh screen-local memory leak or GPU benchmark; a second later snapshot differed. No comparable after capture exists.

## Related mitigations

- Latest upstream `80cbe232` already includes image downsampling, SVGA lifecycle changes, inactive-tab freezing and voice-room chat list work. This branch keeps those latest improvements.
- `AssetImage.js:57` retains resize decoding for non-GIF sources and limits retries while offline/poor. Local rendering size does not change network transfer size.
- `SvgaView.js:85`, `GiftMedia.js:85` and `VipMicWave.js` limit optional simultaneous/repeating effects under balanced/low profiles; poor network pauses remote decorative SVGA/video.
- `LiveListScreen.js:106` avoids refetch/poll storms when offline/degraded and caches bounded public room data. `localReadCache.js:5` caps disk entries and per-entry serialized size.
- `YaroDeviceRuntimeModule.kt:209` collects app-window frame-duration counts off the UI thread; `:228` snapshots app PSS and Android memory pressure. The JS classifier accumulates frame samples (`adaptiveRuntime.js:112`) rather than judging a single short interval.

## Verification and limits

Adaptive/cache unit tests: 7/7 pass. Babel parsed 19 JS/TSX modules. The Kotlin module and resulting APK were not built because Gradle failed during startup on Windows native-platform DLL loading. No heap dump, Android Studio profiler session, GPU trace, allocation timeline, repeated navigation test, long room session or after PSS/texture/frame sample was collected. Therefore, memory leak removal or a GPU/jank percentage reduction is not claimed.

## Next measurement

Use the same physical device and app state, reset `gfxinfo`, then record separate 60-second home scroll, live list scroll, voice-room idle/chat scroll and gift-heavy room intervals. Capture PSS/native/graphics memory at start, 5/15/30 minutes, and after repeated navigation; include device model, Android build, refresh rate, charging and network. Compare against the identical baseline APK and check trend for retained memory after leaving each screen.
