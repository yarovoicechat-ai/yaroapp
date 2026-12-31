import {
  AstitvaRtcService,
  resetAstitvaSdkGuard,
  resolveRoomRtcExecutionPlan,
  validateAstitvaSessionCredentials,
} from '../services/astitvaRtcService';
import { RTC_PROVIDERS, normalizeProviderName, resolveRtcProvider } from '../services/rtcProvider';
import { getValidOngoingCall } from '../utils/callValidation';
import { apiUtil } from '../utils/apiUtil';

jest.mock('../utils/apiUtil', () => ({
  apiUtil: {
    get: jest.fn(),
    post: jest.fn(),
  },
}));

describe('YaroApp Astitva RTC Integration & Dual-Provider Routing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    resetAstitvaSdkGuard();
  });

  test('1. Missing RTC credentials default to Agora and reject direct Astitva join', async () => {
    expect(resolveRtcProvider({}, 'audio_call')).toBe(RTC_PROVIDERS.AGORA);
    expect(
      resolveRtcProvider(
        { rtcProvider: 'astitva', astitvaRtc: { appId: 'ast_app_123' } },
        'audio_call',
      ),
    ).toBe(RTC_PROVIDERS.AGORA);
    await expect(
      AstitvaRtcService.createAndJoinSession({ appId: 'only-app-id' }),
    ).rejects.toThrow('Missing valid Astitva RTC credentials');
  });

  test('2. Invalid or expired RTC tokens are rejected', async () => {
    expect(validateAstitvaSessionCredentials({ appId: '', token: '' })).toBeNull();
    expect(
      validateAstitvaSessionCredentials({
        appId: 'ast_app_real_123',
        signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
        token: 'expired.jwt.token',
        channelName: 'room-1',
        uid: 'user-1',
        expiresAt: new Date(Date.now() - 60000).toISOString(),
      }),
    ).toBeNull();
    await expect(
      AstitvaRtcService.createAndJoinSession({
        appId: 'ast_app_real_123',
        signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
        token: 'expired.jwt.token',
        channelName: 'room-1',
        uid: 'user-1',
        expiresAt: new Date(Date.now() - 1000).toISOString(),
      }),
    ).rejects.toThrow('Missing valid Astitva RTC credentials');
  });

  test('3. Agora fallback preserved for video_call, live_stream, and YARO_RTC / astitva normalization', () => {
    const validCreds = {
      appId: 'ast_app_real_123',
      signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
      sessionToken: 'jwt.token.value',
      channelName: 'room-1',
      uid: 'user-1',
    };
    expect(normalizeProviderName('YARO_RTC')).toBe(RTC_PROVIDERS.ASTITVA);
    expect(normalizeProviderName('AGORA')).toBe(RTC_PROVIDERS.AGORA);
    expect(
      resolveRtcProvider({ rtcProvider: 'YARO_RTC', astitvaRtc: validCreds }, 'video_call'),
    ).toBe(RTC_PROVIDERS.AGORA);
    expect(
      resolveRtcProvider({ rtcProvider: 'astitva', astitvaRtc: validCreds }, 'live_stream'),
    ).toBe(RTC_PROVIDERS.ASTITVA);
    expect(
      resolveRtcProvider({ rtcProvider: 'agora' }, 'live_stream'),
    ).toBe(RTC_PROVIDERS.AGORA);
    expect(
      resolveRtcProvider({ rtcProvider: 'YARO_RTC', astitvaRtc: validCreds }, 'audio_call'),
    ).toBe(RTC_PROVIDERS.ASTITVA);
  });

  test('4 & 5. Successful Astitva audio call lifecycle and clean termination', async () => {
    const offMock = jest.fn();
    const mockClient = {
      on: jest.fn(() => offMock),
      joinRoom: jest.fn(async () => undefined),
      muteAudio: jest.fn(async () => undefined),
      unmuteAudio: jest.fn(async () => undefined),
      setAudioRoute: jest.fn(async (r) => r),
      getStats: jest.fn(async () => ({ outboundPacketsSent: 10 })),
      reconnect: jest.fn(async () => undefined),
      leaveRoom: jest.fn(async () => undefined),
      destroy: jest.fn(async () => undefined),
    };
    const mockSdk = {
      initialize: jest.fn(),
      createClient: jest.fn(() => mockClient),
    };

    const session = await AstitvaRtcService.createAndJoinSession(
      {
        appId: 'ast_app_real_123',
        signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
        apiBaseUrl: 'https://api.rtc.astitvainnovation.in',
        sessionToken: 'jwt.token.value',
        channelName: 'call-room-42',
        uid: 'user-100',
      },
      { defaultAudioRoute: 'speaker', onParticipantLeft: jest.fn() },
      mockSdk,
    );

    expect(mockSdk.initialize).toHaveBeenCalledTimes(1);
    expect(mockClient.joinRoom).toHaveBeenCalledWith(
      expect.objectContaining({
        channelName: 'call-room-42',
        uid: 'user-100',
        token: 'jwt.token.value',
      }),
    );

    await session.setMuted(true);
    expect(mockClient.muteAudio).toHaveBeenCalled();
    await session.setMuted(false);
    expect(mockClient.unmuteAudio).toHaveBeenCalled();
    await session.setSpeaker(false);
    expect(mockClient.setAudioRoute).toHaveBeenCalledWith('earpiece');

    await session.teardown();
    expect(offMock).toHaveBeenCalled();
    expect(mockClient.leaveRoom).toHaveBeenCalled();
    expect(mockClient.destroy).toHaveBeenCalled();
  });

  test('6. Duplicate initialization prevention across repeated/concurrent joins', async () => {
    const mockClient = {
      on: jest.fn(() => jest.fn()),
      joinRoom: jest.fn(async () => undefined),
      leaveRoom: jest.fn(async () => undefined),
      destroy: jest.fn(async () => undefined),
    };
    const mockSdk = {
      initialize: jest.fn(),
      createClient: jest.fn(() => mockClient),
    };
    const creds = {
      appId: 'ast_app_real_123',
      signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
      token: 'jwt.token.value',
      channelName: 'call-room-99',
      uid: 'user-1',
    };

    const [s1, s2] = await Promise.all([
      AstitvaRtcService.createAndJoinSession(creds, {}, mockSdk),
      AstitvaRtcService.createAndJoinSession(creds, {}, mockSdk),
    ]);
    expect(mockSdk.initialize).toHaveBeenCalledTimes(1);
    expect(s1).toBe(s2);
  });

  test('7. Network disconnection and reconnect handling', async () => {
    const listeners = {};
    const mockClient = {
      on: jest.fn((evt, cb) => {
        listeners[evt] = cb;
        return jest.fn();
      }),
      joinRoom: jest.fn(async () => undefined),
      reconnect: jest.fn(async () => undefined),
      leaveRoom: jest.fn(async () => undefined),
      destroy: jest.fn(async () => undefined),
    };
    const mockSdk = {
      initialize: jest.fn(),
      createClient: jest.fn(() => mockClient),
    };
    const onConn = jest.fn();

    const session = await AstitvaRtcService.createAndJoinSession(
      {
        appId: 'ast_app_real_123',
        signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
        token: 'jwt.token.value',
        channelName: 'call-room-net',
        uid: 'user-1',
      },
      { onConnectionStateChanged: onConn },
      mockSdk,
    );

    listeners.connectionStateChanged({ state: 'disconnected', reason: 'network_drop' });
    expect(onConn).toHaveBeenCalledWith({ state: 'disconnected', reason: 'network_drop' });
    await session.reconnect();
    expect(mockClient.reconnect).toHaveBeenCalledTimes(1);
  });

  test('8. Fetching server config/token aligns YARO_RTC without exposing secrets', async () => {
    apiUtil.get.mockResolvedValueOnce({
      data: {
        data: {
          provider: 'YARO_RTC',
          appId: 'yaro_astitva_rtc',
          signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
          apiBaseUrl: 'https://api.rtc.astitvainnovation.in',
        },
      },
    });
    const cfg = await AstitvaRtcService.getClientConfig(true);
    expect(cfg.provider).toBe('astitva');
    expect(cfg.appId).toBe('yaro_astitva_rtc');

    apiUtil.post.mockResolvedValueOnce({
      data: {
        data: {
          provider: 'astitva',
          appId: 'yaro_astitva_rtc',
          signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
          sessionToken: 'short.lived.jwt',
          channelName: 'call-55',
          uid: 'u-55',
        },
      },
    });
    const tok = await AstitvaRtcService.fetchSessionToken({
      channelName: 'call-55',
      uid: 'u-55',
    });
    expect(tok.token).toBe('short.lived.jwt');
    expect(tok.appId).toBe('yaro_astitva_rtc');
  });

  test('9. getValidOngoingCall accepts Astitva credentials and preserves Agora fallback', () => {
    const astitvaOngoing = getValidOngoingCall(
      {
        transactionId: 'txn-1',
        channelName: 'ch-1',
        rtcProvider: 'YARO_RTC',
        astitvaRtc: {
          appId: 'yaro_astitva_rtc',
          signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
          token: 'jwt.token.ok',
          uid: 'user-1',
        },
      },
      true,
    );
    expect(astitvaOngoing).toEqual(
      expect.objectContaining({
        transactionId: 'txn-1',
        channelName: 'ch-1',
        rtcProvider: 'astitva',
      }),
    );

    const agoraOngoing = getValidOngoingCall(
      {
        transactionId: 'txn-2',
        channelName: 'ch-2',
        agora: {
          appId: 'agora_app_123',
          callerToken: 'agora_tok',
          callerAgoraUid: 1001,
        },
      },
      true,
    );
    expect(agoraOngoing).toEqual(
      expect.objectContaining({
        transactionId: 'txn-2',
        channelName: 'ch-2',
      }),
    );
  });

  test('10. resolveRoomRtcExecutionPlan routes AGORA room responses to Agora', () => {
    const plan = resolveRoomRtcExecutionPlan({
      provider: 'AGORA',
      appId: 'agora_app_1',
      channelName: 'voiceroom_100000026',
      token: '007agora_token',
      agoraUid: 1001,
      isPublisher: true,
    });
    expect(plan).toEqual({
      provider: 'agora',
      credentials: {
        appId: 'agora_app_1',
        channelName: 'voiceroom_100000026',
        uid: 1001,
        token: '007agora_token',
      },
      isPublisher: true,
    });
  });

  test('11. resolveRoomRtcExecutionPlan routes YARO_RTC host & participant consistently regardless of global config', () => {
    const hostPlan = resolveRoomRtcExecutionPlan({
      provider: 'YARO_RTC',
      appId: 'dd81e23cfc781e40a88a51e4e7c04644',
      signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
      token: 'ast_host_jwt',
      channelName: 'voiceroom_100000026',
      uid: 'host_mongo_id',
      isPublisher: true,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    expect(hostPlan.provider).toBe('astitva');
    expect(hostPlan.isPublisher).toBe(true);
    expect(hostPlan.credentials.role).toBe('publisher');

    const participantPlan = resolveRoomRtcExecutionPlan({
      provider: 'YARO_RTC',
      appId: 'dd81e23cfc781e40a88a51e4e7c04644',
      signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
      token: 'ast_sub_jwt',
      channelName: 'voiceroom_100000026',
      uid: 'sub_mongo_id',
      isPublisher: false,
      expiresAt: new Date(Date.now() + 60000).toISOString(),
    });
    expect(participantPlan.provider).toBe('astitva');
    expect(participantPlan.isPublisher).toBe(false);
    expect(participantPlan.credentials.role).toBe('subscriber');
  });

  test('12. resolveRoomRtcExecutionPlan rejects invalid/expired Astitva or missing Agora credentials', () => {
    expect(() => resolveRoomRtcExecutionPlan(null)).toThrow();
    expect(() =>
      resolveRoomRtcExecutionPlan({
        provider: 'YARO_RTC',
        appId: 'dd81e23cfc781e40a88a51e4e7c04644',
        signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
        token: 'expired_jwt',
        channelName: 'voiceroom_1',
        uid: 'u1',
        expiresAt: new Date(Date.now() - 5000).toISOString(),
      }),
    ).toThrow(/invalid or expired Astitva/i);
    expect(() =>
      resolveRoomRtcExecutionPlan({
        provider: 'UNKNOWN_RTC',
      }),
    ).toThrow(/Unsupported room RTC provider/i);
  });

  test('13. AstitvaRtcService cleans up listeners and client on failed join and teardown', async () => {
    const off = jest.fn();
    const failClient = {
      on: jest.fn(() => off),
      joinRoom: jest.fn(async () => {
        throw new Error('Signaling connect failed');
      }),
      leaveRoom: jest.fn(async () => undefined),
      destroy: jest.fn(async () => undefined),
    };
    const mockSdk = {
      initialize: jest.fn(),
      createClient: jest.fn(() => failClient),
    };

    await expect(
      AstitvaRtcService.createAndJoinSession(
        {
          appId: 'dd81e23cfc781e40a88a51e4e7c04644',
          signalingUrl: 'wss://ws.rtc.astitvainnovation.in',
          token: 'jwt_ok',
          channelName: 'voiceroom_1',
          uid: 'u1',
        },
        { onError: jest.fn() },
        mockSdk,
      ),
    ).rejects.toThrow('Signaling connect failed');

    expect(off).toHaveBeenCalledTimes(1);
    expect(failClient.leaveRoom).toHaveBeenCalledTimes(1);
    expect(failClient.destroy).toHaveBeenCalledTimes(1);
  });
});
