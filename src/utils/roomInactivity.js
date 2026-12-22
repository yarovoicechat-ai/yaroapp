export const ROOM_INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000;
export const SPEECH_ACTIVITY_GRACE_MS = 2 * 60 * 1000;

/**
 * Evaluates whether a voice-room participant has exceeded the 10-minute
 * unseated inactivity limit (in room > 10 minutes without joining a seat).
 * Seated users (whether muted or unmuted) are NEVER auto-kicked for mute duration.
 */
export const evaluateRoomInactivity = ({
  now = Date.now(),
  isExempt = false,
  isSeated = false,
  unseatedSince = null,
  lastSpokeAt = null,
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

  // Seated users (muted or unmuted) are never auto-kicked for being muted.
  return { shouldKick: false, reason: null, message: null };
};
