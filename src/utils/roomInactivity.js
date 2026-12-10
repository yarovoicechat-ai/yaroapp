export const ROOM_INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
export const SPEECH_ACTIVITY_GRACE_MS = 2 * 60 * 1000;

/**
 * Evaluates whether a voice-room participant has exceeded the 10-minute
 * inactivity limit:
 *  1) In room > 10 minutes without joining a seat
 *  2) On a seat with mic muted > 10 minutes
 *  Never kicks a participant who spoke recently.
 */
export const evaluateRoomInactivity = ({
  now = Date.now(),
  isExempt = false,
  isSeated = false,
  isMuted = true,
  unseatedSince = null,
  seatedSince = null,
  mutedSince = null,
  lastSpokeAt = null,
  supportsSpeechCheck = true,
  timeoutMs = ROOM_INACTIVITY_TIMEOUT_MS,
} = {}) => {
  if (isExempt) {
    return { shouldKick: false, reason: null, message: null };
  }

  const currentTs = Number(now) || Date.now();
  const limit = Number(timeoutMs) > 0 ? Number(timeoutMs) : ROOM_INACTIVITY_TIMEOUT_MS;
  const speechGrace = Math.min(limit, SPEECH_ACTIVITY_GRACE_MS);

  if (typeof lastSpokeAt === 'number' && lastSpokeAt > 0 && currentTs - lastSpokeAt < speechGrace) {
    return { shouldKick: false, reason: null, message: null };
  }

  if (!isSeated) {
    if (typeof unseatedSince === 'number' && unseatedSince > 0 && currentTs - unseatedSince >= limit) {
      return {
        shouldKick: true,
        reason: 'no_seat',
        message: 'Aap 10 minute se zyada bina seat join kiye room me the, isliye room se bahar kar diya gaya.',
      };
    }
    return { shouldKick: false, reason: null, message: null };
  }

  if (isMuted) {
    if (typeof mutedSince === 'number' && mutedSince > 0 && currentTs - mutedSince >= limit) {
      return {
        shouldKick: true,
        reason: 'muted',
        message: 'Aapka mic seat par 10 minute se zyada mute tha, isliye aapko room se bahar kar diya gaya.',
      };
    }
  }

  // Keep users who are actively seated with their microphone ON in the room.
  // Do not auto-kick unmuted speakers if hardware mic levels dip or stay quiet.
  return { shouldKick: false, reason: null, message: null };
};
