export const ROOM_INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Evaluates whether a voice-room participant has exceeded the 10-minute
 * inactivity limit:
 *  1) In room > 10 minutes without joining a seat
 *  2) On a seat with mic muted > 10 minutes
 *  3) On a seat without speaking in voice > 10 minutes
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

  if (supportsSpeechCheck) {
    const speechBaseline = Math.max(Number(seatedSince) || 0, Number(lastSpokeAt) || 0);
    if (speechBaseline > 0 && currentTs - speechBaseline >= limit) {
      return {
        shouldKick: true,
        reason: 'no_speech',
        message: 'Aapne seat par 10 minute se voice me baat nahi ki, isliye aapko room se bahar kar diya gaya.',
      };
    }
  }

  return { shouldKick: false, reason: null, message: null };
};
