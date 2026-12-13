import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'yaro.public-read-cache.v1:';
const INDEX_KEY = `${PREFIX}index`;
const MAX_CACHE_ENTRIES = 20;
const MAX_ENTRY_BYTES = 300 * 1024;
const MAX_STALE_MS = 7 * 24 * 60 * 60 * 1000;
let writeQueue = Promise.resolve();

const storageKey = key => `${PREFIX}${encodeURIComponent(String(key)).slice(0, 180)}`;

/** Only use for non-sensitive, read-only public data. Never cache balances or transactions. */
export const readLocalReadCache = async (key, { maxStaleMs = MAX_STALE_MS } = {}) => {
  try {
    const raw = await AsyncStorage.getItem(storageKey(key));
    if (!raw || raw.length > MAX_ENTRY_BYTES) return null;
    const parsed = JSON.parse(raw);
    if (parsed?.version !== 1 || !Number.isFinite(parsed.savedAt) || !('value' in parsed)) return null;
    if (Date.now() - parsed.savedAt > maxStaleMs) return null;
    return { value: parsed.value, savedAt: parsed.savedAt, stale: Date.now() - parsed.savedAt > (parsed.ttlMs || 0) };
  } catch (_) {
    return null;
  }
};

export const writeLocalReadCache = (key, value, { ttlMs = 5 * 60 * 1000 } = {}) => {
  let serialized;
  try {
    serialized = JSON.stringify({ version: 1, savedAt: Date.now(), ttlMs, value });
  } catch (_) {
    return Promise.resolve(false);
  }
  if (serialized.length > MAX_ENTRY_BYTES) return Promise.resolve(false);

  const nextWrite = writeQueue.then(async () => {
    const keyName = storageKey(key);
    const rawIndex = await AsyncStorage.getItem(INDEX_KEY).catch(() => null);
    let previous = [];
    try {
      const parsedIndex = JSON.parse(rawIndex || '[]');
      previous = Array.isArray(parsedIndex) ? parsedIndex.filter(item => typeof item === 'string' && item.startsWith(PREFIX)) : [];
    } catch (_) {}
    let index = [];
    index = [keyName, ...previous.filter(item => item !== keyName)].slice(0, MAX_CACHE_ENTRIES);
    const evicted = previous.filter(item => !index.includes(item));
    await AsyncStorage.setItem(keyName, serialized);
    await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
    if (evicted.length) await AsyncStorage.multiRemove(evicted);
    return true;
  });
  writeQueue = nextWrite.catch(() => undefined);
  return nextWrite.catch(() => false);
};

