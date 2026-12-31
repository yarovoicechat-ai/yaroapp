/**
 * Dual-Provider RTC Router for YaroApp
 *
 * Preserves Agora as the default production provider until Astitva RTC
 * passes physical-device acceptance testing and is enabled by backend config.
 */

import { validateAstitvaSessionCredentials } from './astitvaRtcService';

export const RTC_PROVIDERS = {
  AGORA: 'agora',
  ASTITVA: 'astitva',
};

export function normalizeProviderName(raw) {
  const clean = String(raw || '').trim().toLowerCase();
  if (clean === 'astitva' || clean === 'yaro_rtc' || clean === 'astitva_rtc') {
    return RTC_PROVIDERS.ASTITVA;
  }
  return RTC_PROVIDERS.AGORA;
}

/**
 * Resolves which RTC provider should handle a call or voice-room session.
 * Returns 'astitva' only when explicitly requested and valid Astitva RTC
 * credentials (appId, signalingUrl, token, channelName, uid) are present.
 */
export function resolveRtcProvider(sessionPayload = {}, feature = 'audio_call') {
  // 1-to-1 video calls remain on Agora until Astitva 1:1 video calling is integrated
  if (feature === 'video_call') {
    return RTC_PROVIDERS.AGORA;
  }

  const rawRequested =
    sessionPayload?.rtcProvider ||
    sessionPayload?.rawProvider ||
    sessionPayload?.provider ||
    sessionPayload?.astitvaRtc?.provider ||
    RTC_PROVIDERS.AGORA;

  if (normalizeProviderName(rawRequested) === RTC_PROVIDERS.ASTITVA) {
    const valid = validateAstitvaSessionCredentials(sessionPayload?.astitvaRtc);
    if (valid) {
      return RTC_PROVIDERS.ASTITVA;
    }
  }

  return RTC_PROVIDERS.AGORA;
}
