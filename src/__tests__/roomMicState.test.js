import { resolveRoomMicMute, getAgoraAudioSyncPlan } from '../utils/roomMicState';
import { resolveSeatMicWaveColors, DEFAULT_MIC_WAVE_COLORS } from '../utils/cosmeticResolver';

test('a delayed seat snapshot cannot mute an already unmuted speaker', () => {
  expect(resolveRoomMicMute({ isOnSeat: true, isMuted: false }, true)).toBe(false);
});

test('snapshots cannot undo an explicit self mute or moderator mute', () => {
  expect(resolveRoomMicMute({ isOnSeat: true, isMuted: true }, false)).toBe(true);
  expect(resolveRoomMicMute({ isOnSeat: true, isMuted: false }, false, true)).toBe(true);
});

test('taking a seat from audience uses the server mute state', () => {
  expect(resolveRoomMicMute({ isOnSeat: false, isMuted: true }, false)).toBe(false);
  expect(resolveRoomMicMute({ isOnSeat: false, isMuted: true }, true)).toBe(true);
});

test('muted user never publishes mic audio without music mixing', () => {
  const plan = getAgoraAudioSyncPlan({ isOnSeat: true, isMuted: true, isMusicActive: false, micVolume: 100 });
  expect(plan.canPublishMic).toBe(false);
  expect(plan.enableLocalAudio).toBe(false);
  expect(plan.muteRecordingSignal).toBe(true);
  expect(plan.recordingSignalVolume).toBe(0);
  expect(plan.muteLocalAudioStream).toBe(true);
  expect(plan.publishMicrophoneTrack).toBe(false);
});

test('muted user with active music silences mic recording while keeping music stream alive', () => {
  const plan = getAgoraAudioSyncPlan({ isOnSeat: true, isMuted: true, isMusicActive: true, micVolume: 100, musicVolume: 80 });
  expect(plan.canPublishMic).toBe(false);
  expect(plan.canPublishMixing).toBe(true);
  expect(plan.enableLocalAudio).toBe(false);
  expect(plan.muteRecordingSignal).toBe(true);
  expect(plan.recordingSignalVolume).toBe(0);
  expect(plan.muteLocalAudioStream).toBe(false);
  expect(plan.audioMixingPublishVolume).toBe(80);
});

test('default mic wave color is always pure white unless user equipped a custom wave', () => {
  expect(DEFAULT_MIC_WAVE_COLORS).toEqual(['#FFFFFF', '#FFFFFF', '#FFFFFF']);
  expect(resolveSeatMicWaveColors({ userId: '1001', avatar: 'https://example.com/a.jpg' })).toEqual(['#FFFFFF', '#FFFFFF', '#FFFFFF']);
  expect(resolveSeatMicWaveColors(null)).toEqual(['#FFFFFF', '#FFFFFF', '#FFFFFF']);
  expect(resolveSeatMicWaveColors({ equippedMicWave: { waveColors: ['#111111', '#222222'] } })).toEqual(['#111111', '#222222']);
});
