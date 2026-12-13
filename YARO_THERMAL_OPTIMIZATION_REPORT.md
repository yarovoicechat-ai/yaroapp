# Yaro thermal optimization report

**Checked:** 13 December 2026 (IST) · **Base:** `80cbe232` · **Branch:** `codex/merge-yaroapp`

## Findings

The connected Android phone's audit snapshot was 32.1 C while charging and Android thermal status 0 (normal). It did not reproduce the reported heat, so this is not evidence that the phone never overheats or that Yaro caused the heat. No sustained call, 30-minute room, charging-vs-not-charging comparison, or controlled warm-device capture was run; the active Duo/Tachyon call on the phone was left alone.

## Changes

- `android/app/src/main/java/yaro/vc/app/YaroDeviceRuntimeModule.kt:145` registers the Android thermal listener only while foreground monitoring is requested, receives battery temperature/charging broadcasts, and stops native callbacks on host pause. CPU sampling is every 30 seconds (`:285`); frame metrics are collected on a dedicated handler (`:209`).
- `src/performance/adaptiveRuntime.js:51` maps severe Android thermal state to the low visual profile and light/moderate status to balanced.
- `src/components/SvgaView.js:85`, `src/components/GiftMedia.js:85`, and `src/components/room/VipMicWave.js` limit optional animation load under a reduced profile.
- `src/screens/call/VideoCallScreen.js:140` and `src/screens/user/LiveStreamScreen.js:292` reduce local camera encoder work for low profile / poor transmit quality. Audio and active room membership are not changed.

## Safety and verification

No Android thermal protections are altered; no CPU/GPU clock changes or call termination are added. Classifier/cache unit tests pass (7/7). Native Android compilation could not be verified because Gradle startup failed loading `native-platform.dll`; no rebuilt APK or before/after thermal trace exists. This means the native implementation is not ready to call fully verified.

## Remaining

Run same-device 30-minute room and 60-minute audio-room captures, separately with camera/gifts enabled and disabled, recording Android thermal status, battery temperature, PSS, CPU, frame metrics and charging/network state. Capture baseline and optimized APK under the same ambient conditions. Investigate device-level heat sources such as charging, display brightness, weak radio signal and other foreground apps before attributing heat to the app.
