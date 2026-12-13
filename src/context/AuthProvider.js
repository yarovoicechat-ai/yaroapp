import React, {
  createContext,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState, DeviceEventEmitter, Image } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUtil, setMemoryAuthTokens, clearMemoryAuthTokens } from '../utils/apiUtil';
import { initSocket, getSocket } from '../sockets/';
import { attachSocketListeners } from '../utils/initializeSocket';
import { setDynamicDefaultAssets } from '../utils/cosmeticResolver';
import { syncFCMToken, requestUserPermission } from '../utils/NotificationManager';
import { AUTH_SESSION_EXPIRED_EVENT, clearAuthSession } from '../utils/authSession';
import { mergeCanonicalUser } from '../utils/cosmeticResolver';
import { gameSessionManager } from '../components/game/GameSessionManager';
import { getAdaptiveRuntimeState } from '../performance/adaptiveRuntime';

export const AuthContext = createContext();
const PROFILE_CACHE_VERSION = 2;
const PROFILE_CACHE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const omitPrivateCachedFields = (profile) => {
  const {
    storeInventory, transactions, coins, diamonds, beans, sellerCoins, walletBalance,
    withdrawableBeans, accessToken, refreshToken, password, ...safeProfile
  } = profile || {};
  return safeProfile;
};

const getItemId = (item) =>
  item?.catalogItem?._id ||
  item?.catalogItem?.id ||
  item?.itemId?._id ||
  item?.itemId ||
  item?._id ||
  item?.id ||
  null;

export const AuthProvider = ({ children }) => {
  const defaultUser = {
    _id: 'guest_101',
    name: 'Yaro User',
    coins: 0,
    diamonds: 0,
    gender: 'male',
    avatar: null,
    equippedFrame: null,
    equippedMicWave: null,
  };

  const [user, setUser] = useState(defaultUser);
  const userRef = useRef(defaultUser);
  const [role, setRole] = useState('user');
  const [hosts, setHosts] = useState([]);
  const [equippedFrame, setEquippedFrameState] = useState(null);
  const [equippedMicWave, setEquippedMicWaveState] = useState(null);
  const [equippedEntry, setEquippedEntryState] = useState(null);
  const [equippedChatBubble, setEquippedChatBubbleState] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const warmedImagesRef = useRef(new Set());
  const lastBalanceEventAtRef = useRef(0);
  const cachePersistTimerRef = useRef(null);

  const schedulePersistCachedUser = useCallback((profile) => {
    if (!profile || typeof profile !== 'object') return;
    if (cachePersistTimerRef.current) clearTimeout(cachePersistTimerRef.current);
    cachePersistTimerRef.current = setTimeout(() => {
      cachePersistTimerRef.current = null;
      // Cache only a bounded, non-sensitive profile snapshot. Wallet values remain server-authoritative.
      const cache = {
        cacheVersion: PROFILE_CACHE_VERSION,
        cachedAt: Date.now(),
        profile: omitPrivateCachedFields(profile),
      };
      AsyncStorage.setItem('cachedUser', JSON.stringify(cache)).catch(() => undefined);
    }, 350);
  }, []);
  const syncEquippedState = useCallback((profile) => {
    // Warm only the equipped previews; never download the entire store at login.
    if (getAdaptiveRuntimeState().networkProfile !== 'good') return;
    const assets = [profile?.equippedFrameAsset, profile?.equippedChatBubbleAsset,
      profile?.equippedEntryAsset, profile?.equippedTagAsset];
    for (const asset of assets) {
      const rawUri = asset?.coverImageUrl || asset?.imageUrl;
      if (typeof rawUri !== 'string' || !rawUri.trim()) continue;
      const uri = rawUri.startsWith('/') ? 'https://api.yaroapp.in' + rawUri : rawUri;
      if (!/^https?:\/\//i.test(uri) || !/\.(png|jpe?g|webp|gif)(?:[?#]|$)/i.test(uri) || warmedImagesRef.current.has(uri)) continue;
      if (warmedImagesRef.current.size >= 64) warmedImagesRef.current.clear();
      warmedImagesRef.current.add(uri);
      Image.prefetch(uri).then(ok => { if (!ok) warmedImagesRef.current.delete(uri); })
        .catch(() => warmedImagesRef.current.delete(uri));
    }
    setEquippedFrameState(profile?.equippedFrame || null);
    setEquippedMicWaveState(profile?.equippedMicWave || null);
    setEquippedEntryState(
      profile?.equippedEntry || profile?.equippedEntryEffect || null,
    );
    setEquippedChatBubbleState(profile?.equippedChatBubble || null);
  }, []);

  const commitCanonicalUser = useCallback(
    async (incoming) => {
      if (!incoming || typeof incoming !== 'object') return userRef.current;
      const next = mergeCanonicalUser(userRef.current, incoming);
      userRef.current = next;
      setUser(next);
      syncEquippedState(next);
      try {
        DeviceEventEmitter.emit('user:cosmetics_updated', next);
      } catch (_) {}
      schedulePersistCachedUser(next);
      return next;
    },
    [syncEquippedState, schedulePersistCachedUser],
  );

  /**
   * The server validates ownership and returns the canonical equipped fields.
   * No client supplied asset URL is persisted or trusted.
   */
  const equipCosmetic = useCallback(
    async (item, category, shouldEquip = true) => {
      const name = typeof item === 'string' ? item : item?.name || '';
      const response = await apiUtil.post(
        '/store/equip',
        {
          itemId: shouldEquip ? getItemId(item) : null,
          name: shouldEquip ? name : '',
          category,
          equipped: Boolean(shouldEquip),
        },
        { suppressGlobalError: true },
      );
      const payload = response?.data?.data?.user || response?.data?.data;
      if (!response?.data?.success || !payload) {
        throw new Error(response?.data?.message || 'Item equip nahi ho saka');
      }
      const normalizedCat = String(category || '').trim().toLowerCase();
      const nextPayload =
        normalizedCat.includes('frame')
          ? {
              ...payload,
              effectiveIdentity: {
                ...(userRef.current?.effectiveIdentity || {}),
                ...(payload?.effectiveIdentity || {}),
                avatarFrame:
                  payload?.equippedFrameAsset?.animationUrl ||
                  payload?.equippedFrameAsset?.imageUrl ||
                  payload?.equippedFrame ||
                  null,
              },
            }
          : payload;
      return commitCanonicalUser(nextPayload);
    },
    [commitCanonicalUser],
  );

  useEffect(() => {
    const subscription = DeviceEventEmitter.addListener('identityNameEffectUpdated', data => {
      const current = userRef.current;
      if (!current || ![current.userId, current._id, current.id].some(id =>
        [data?.userId, data?.userObjectId].some(target => target != null && String(target) === String(id)))) return;
      commitCanonicalUser({ ...current, nameEffect: data.nameEffect,
        effectiveIdentity: { ...(current.effectiveIdentity || {}), nameEffect: data.nameEffect } });
    });
    const videoPermSub = DeviceEventEmitter.addListener('user:video_permission_updated', (data) => {
      const current = userRef.current;
      if (!current) return;
      const match = [current.userId, current._id, current.id].some(
        (id) => [data?.userId, data?.userDbId].some((target) => target != null && String(target) === String(id))
      );
      if (match) {
        commitCanonicalUser({
          ...current,
          hasVideoAccess: Boolean(data?.hasVideoAccess),
          canWatchTogether: Boolean(data?.canWatchTogether || data?.hasVideoAccess),
        });
      }
    });
    const balanceSub = DeviceEventEmitter.addListener('user:balance_updated', (data) => {
      if (!data || typeof data !== 'object') return;
      const eventTs =
        typeof data.updatedAt === 'number' && !isNaN(data.updatedAt) ? data.updatedAt : 0;
      if (eventTs > 0 && eventTs < lastBalanceEventAtRef.current) {
        return;
      }
      if (eventTs > 0) {
        lastBalanceEventAtRef.current = eventTs;
      }
      const patch = {};
      if (typeof data.diamonds === 'number' && !isNaN(data.diamonds)) {
        if (gameSessionManager.shouldApplyExternalBalanceUpdate(data.diamonds, eventTs)) {
          patch.diamonds = data.diamonds;
        }
      } else if (typeof data.coins === 'number' && !isNaN(data.coins)) {
        if (gameSessionManager.shouldApplyExternalBalanceUpdate(data.coins, eventTs)) {
          patch.diamonds = data.coins;
        }
      }
      if (typeof data.beans === 'number' && !isNaN(data.beans)) {
        patch.beans = data.beans;
      }
      if (Object.keys(patch).length > 0 && userRef.current) {
        commitCanonicalUser({ ...userRef.current, ...patch });
      }
    });
    const officialPowerSub = DeviceEventEmitter.addListener('user:official_powers_updated', (data) => {
      const current = userRef.current;
      if (!current || !data?.officialPowers) return;
      commitCanonicalUser({
        ...current,
        officialPowers: data.officialPowers,
        isGlobalRoomManager: Boolean(data?.isGlobalRoomManager),
      });
    });
    return () => {
      subscription.remove();
      videoPermSub.remove();
      balanceSub.remove();
      officialPowerSub.remove();
    };
  }, [commitCanonicalUser]);

  const setEquippedFrame = useCallback(
    (item) => equipCosmetic(item, 'Frames', Boolean(item)),
    [equipCosmetic],
  );
  const setEquippedEntry = useCallback(
    (item) => equipCosmetic(item, 'Entry', Boolean(item)),
    [equipCosmetic],
  );
  const setEquippedMicWave = useCallback(
    (item) => equipCosmetic(item, 'Mic Wave', Boolean(item)),
    [equipCosmetic],
  );
  const setEquippedChatBubble = useCallback(
    (item) => equipCosmetic(item, 'Chat Bubble', Boolean(item)),
    [equipCosmetic],
  );

  const fetchUserProfile = useCallback(async () => {
    try {
      const response = await apiUtil.get('/user/profile', { params: { _t: Date.now() } });
      if (!response?.data?.success) return null;
      const profile = response.data.data?.user || response.data.data;
      if (
        profile &&
        typeof profile.diamonds === 'number' &&
        userRef.current &&
        typeof userRef.current.diamonds === 'number' &&
        !gameSessionManager.shouldApplyExternalBalanceUpdate(profile.diamonds)
      ) {
        profile.diamonds = userRef.current.diamonds;
      }
      return await commitCanonicalUser(profile);
    } catch (error) {
      console.warn('[AUTH] Profile refresh failed:', error?.message);
      return null;
    }
  }, [commitCanonicalUser]);

  const loadAuthState = useCallback(async () => {
    try {
      const values = await AsyncStorage.multiGet([
        'accessToken',
        'refreshToken',
        'role',
        'cachedUser',
      ]);
      const stored = Object.fromEntries(values);
      if (!stored.accessToken || !stored.refreshToken) {
        clearMemoryAuthTokens();
        setIsAuthenticated(false);
        return;
      }

      setMemoryAuthTokens(stored.accessToken, stored.refreshToken);
      setIsAuthenticated(true);
      setRole(stored.role || 'user');

      if (stored.cachedUser) {
        try {
          const record = JSON.parse(stored.cachedUser);
          const isVersioned = record?.cacheVersion === PROFILE_CACHE_VERSION && record?.profile;
          const cachedAt = Number(record?.cachedAt) || 0;
          if (isVersioned && cachedAt > 0 && Date.now() - cachedAt <= PROFILE_CACHE_MAX_AGE_MS) {
            const cached = omitPrivateCachedFields(record.profile);
            userRef.current = cached;
            setUser(cached);
            syncEquippedState(cached);
            setLoading(false);
            if (cached.userId === 888888) return;
          } else {
            await AsyncStorage.removeItem('cachedUser');
          }
        } catch (_) {
          await AsyncStorage.removeItem('cachedUser');
        }
      }


      await fetchUserProfile();
      apiUtil.get('/system-config/public').then((res) => {
        if (res.data?.data) {
          setDynamicDefaultAssets(res.data.data);
        }
      }).catch(() => {});
      const socket = await initSocket();
      attachSocketListeners(socket, setHosts);
    } catch (error) {
      console.warn('[AUTH] Session restore failed:', error?.message);
    } finally {
      setLoading(false);
    }
  }, [fetchUserProfile, syncEquippedState]);

  useEffect(() => {
    const authExpiredSubscription = DeviceEventEmitter.addListener(
      AUTH_SESSION_EXPIRED_EVENT,
      (payload) => {
        if (payload?.notify === false) return;
        userRef.current = null;
        setUser(null);
        setRole(null);
        setIsAuthenticated(false);
        getSocket()?.disconnect();
      },
    );
    loadAuthState();

    const subscription = AppState.addEventListener('change', (nextState) => {
      const socket = getSocket();
      if (nextState === 'active') {
        if (userRef.current) {
          fetchUserProfile();
        }
        if (!socket) return;
        syncFCMToken();
        if (!socket.connected) initSocket();
      }
    });

    return () => {
      authExpiredSubscription.remove();
      subscription.remove();
      getSocket()?.disconnect();
    };
  }, [loadAuthState]);

  const login = useCallback(async ({
    accessToken,
    refreshToken,
    role: nextRole,
    gender,
  }) => {
    setMemoryAuthTokens(accessToken, refreshToken);
    await AsyncStorage.multiSet([
      ['accessToken', accessToken],
      ['refreshToken', refreshToken],
      ['role', nextRole],
      ['gender', gender || ''],
    ]);
    setRole(nextRole);
    setIsAuthenticated(true);
    await Promise.allSettled([
      fetchUserProfile(),
      requestUserPermission(),
      (async () => {
        getSocket()?.disconnect();
        const socket = await initSocket();
        attachSocketListeners(socket, setHosts);
      })(),
    ]);
  }, [fetchUserProfile]);

  const logout = useCallback(async () => {
    DeviceEventEmitter.emit('auth:logout');
    clearMemoryAuthTokens();
    await clearAuthSession({ notify: false });
    userRef.current = null;
    setUser(null);
    syncEquippedState(null);
    setRole(null);
    setIsAuthenticated(false);
    getSocket()?.disconnect();
  }, [syncEquippedState]);

  const updateUserLocally = useCallback((patch) => {
    setUser((previous) => {
      const next = { ...(previous || {}), ...patch };
      userRef.current = next;
      schedulePersistCachedUser(next);
      return next;
    });
  }, [schedulePersistCachedUser]);

  const updateCoins = useCallback((coins) => updateUserLocally({ coins }), [updateUserLocally]);
  const updateDiamonds = useCallback((diamonds) => updateUserLocally({ diamonds }), [updateUserLocally]);
  const updateBeans = useCallback((beans) => updateUserLocally({ beans }), [updateUserLocally]);

  const contextValue = useMemo(
    () => ({
      user,
      setUser,
      role,
      isAuthenticated,
      loading,
      login,
      logout,
      hosts,
      setHosts,
      fetchUserProfile,
      updateCoins,
      updateDiamonds,
      updateBeans,
      equipCosmetic,
      equippedFrame,
      setEquippedFrame,
      equippedMicWave,
      setEquippedMicWave,
      equippedEntry,
      setEquippedEntry,
      equippedChatBubble,
      setEquippedChatBubble,
    }),
    [
      user,
      role,
      isAuthenticated,
      loading,
      login,
      logout,
      hosts,
      fetchUserProfile,
      updateCoins,
      updateDiamonds,
      updateBeans,
      equipCosmetic,
      equippedFrame,
      setEquippedFrame,
      equippedMicWave,
      setEquippedMicWave,
      equippedEntry,
      setEquippedEntry,
      equippedChatBubble,
      setEquippedChatBubble,
    ]
  );

  return (
    <AuthContext.Provider value={contextValue}>
      {children}
    </AuthContext.Provider>
  );
};
