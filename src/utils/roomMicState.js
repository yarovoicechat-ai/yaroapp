// Full seat snapshots can arrive after a newer mute/unmute event. While the
// user remains seated, explicit mic events own their mute state.
export const resolveRoomMicMute = (desiredAudio, seatMuted, forceMuted = false) =>
  Boolean(forceMuted || (desiredAudio.isOnSeat ? desiredAudio.isMuted : seatMuted));

export const getAgoraAudioSyncPlan = ({
  isOnSeat,
  isMuted,
  isMusicActive = false,
  micVolume = 100,
  musicVolume = 100,
}) => {
  const normalizedOnSeat = Boolean(isOnSeat);
  const normalizedMute = Boolean(isMuted) || !normalizedOnSeat;
  const canPublishMic = Boolean(normalizedOnSeat && !normalizedMute);
  const canPublishMixing = Boolean(normalizedOnSeat && isMusicActive);
  const shouldKeepLocalStreamAlive = canPublishMic || canPublishMixing;
  const rawMusic = Math.max(0, Math.min(500, Number(musicVolume) || 0));
  const safeMusicVolume = Math.max(0, Math.min(100, Math.round(rawMusic > 100 ? 100 : rawMusic)));
  return {
    isOnSeat: normalizedOnSeat,
    isMuted: normalizedMute,
    canPublishMic,
    canPublishMixing,
    shouldKeepLocalStreamAlive,
    publishMicrophoneTrack: shouldKeepLocalStreamAlive,
    enableLocalAudio: canPublishMic,
    muteRecordingSignal: !canPublishMic,
    recordingSignalVolume: canPublishMic ? (micVolume || 100) : 0,
    muteLocalAudioStream: !shouldKeepLocalStreamAlive,
    audioMixingPublishVolume: canPublishMixing ? safeMusicVolume : 0,
    audioMixingPlayoutVolume: safeMusicVolume,
  };
};
