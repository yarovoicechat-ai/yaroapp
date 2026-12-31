export const CALL_COINS_PER_MINUTE_VOICE = 600;
export const CALL_COINS_PER_MINUTE_VIDEO = 1200;
export const CALL_DIAMONDS_PER_MINUTE = 600; // Alias for backward compatibility

export const hasCallStartIdentity = data =>
  Boolean(
    data &&
    typeof data === 'object' &&
    String(data.transactionId || '').trim() &&
    String(data.channelName || '').trim()
  );

export const parseAgoraPayload = value => {
  if (value && typeof value === 'object') return value;
  if (typeof value !== 'string') return {};
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch (_) {
    return {};
  }
};

export const getRoleAgoraCredentials = (value, isCaller) => {
  const agora = parseAgoraPayload(value);
  const token = isCaller
    ? (agora.callerToken || agora.token)
    : (agora.hostToken || agora.token);
  const rawUid = isCaller
    ? (agora.callerAgoraUid !== undefined ? agora.callerAgoraUid : (agora.uid !== undefined ? agora.uid : agora.agoraUid))
    : (agora.hostAgoraUid !== undefined ? agora.hostAgoraUid : (agora.uid !== undefined ? agora.uid : agora.agoraUid));
  const uid = Number(rawUid);
  const appId = typeof agora.appId === 'string' ? agora.appId.trim() : '';

  if (
    !appId ||
    typeof token !== 'string' ||
    !token.trim() ||
    !Number.isInteger(uid) ||
    uid < 0 ||
    uid > 4294967295
  ) {
    return null;
  }
  return {
    appId,
    token: token.trim(),
    uid,
    agora: {
      ...agora,
      appId,
      [isCaller ? 'callerToken' : 'hostToken']: token.trim(),
      [isCaller ? 'callerAgoraUid' : 'hostAgoraUid']: uid,
    },
  };
};

export const isAstitvaProviderName = value => {
  const clean = String(value || '').trim().toLowerCase();
  return clean === 'astitva' || clean === 'yaro_rtc' || clean === 'astitva_rtc';
};

export const getAstitvaOngoingCredentials = data => {
  const creds = data?.astitvaRtc && typeof data.astitvaRtc === 'object' ? data.astitvaRtc : null;
  if (!creds) return null;
  const appId = typeof creds.appId === 'string' ? creds.appId.trim() : '';
  const signalingUrl = typeof creds.signalingUrl === 'string' ? creds.signalingUrl.trim() : '';
  const token = typeof (creds.token ?? creds.sessionToken) === 'string'
    ? String(creds.token ?? creds.sessionToken).trim()
    : '';
  const channelName = String(creds.channelName || data?.channelName || '').trim();
  const uid = creds.uid !== undefined && creds.uid !== null ? String(creds.uid).trim() : '';
  if (!appId || !signalingUrl || !token || !channelName || !uid) return null;
  return {
    ...creds,
    appId,
    signalingUrl,
    token,
    channelName,
    uid,
  };
};

export const getValidOngoingCall = (data, isCaller) => {
  if (!hasCallStartIdentity(data)) return null;
  const requestedProvider = data?.rtcProvider || data?.astitvaRtc?.provider;
  if (isAstitvaProviderName(requestedProvider)) {
    const astitvaCreds = getAstitvaOngoingCredentials(data);
    if (astitvaCreds) {
      return {
        transactionId: String(data.transactionId),
        channelName: String(data.channelName),
        rtcProvider: 'astitva',
        astitvaRtc: astitvaCreds,
        agora: parseAgoraPayload(data.agora),
      };
    }
  }
  const credentials = getRoleAgoraCredentials(data.agora, isCaller);
  if (!credentials) return null;
  return {
    transactionId: String(data.transactionId),
    channelName: String(data.channelName),
    agora: credentials.agora,
  };
};
