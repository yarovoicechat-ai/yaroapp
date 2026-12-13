import AsyncStorage from '@react-native-async-storage/async-storage';
import { readLocalReadCache, writeLocalReadCache } from '../utils/localReadCache';

beforeEach(async () => {
  await AsyncStorage.clear();
});

test('stores and reads versioned public data with its freshness state', async () => {
  await writeLocalReadCache('rooms:all', [{ id: 'room-1' }], { ttlMs: 60_000 });
  await expect(readLocalReadCache('rooms:all')).resolves.toEqual({
    value: [{ id: 'room-1' }],
    savedAt: expect.any(Number),
    stale: false,
  });
});

test('returns expired-but-allowed data as stale and rejects data beyond the stale window', async () => {
  await writeLocalReadCache('rooms:all', [{ id: 'room-1' }], { ttlMs: 0 });
  await new Promise(resolve => setTimeout(resolve, 2));
  await expect(readLocalReadCache('rooms:all', { maxStaleMs: 60_000 })).resolves.toEqual(expect.objectContaining({ stale: true }));
  await expect(readLocalReadCache('rooms:all', { maxStaleMs: 0 })).resolves.toBeNull();
});

test('rejects payloads above the per-entry disk limit', async () => {
  await expect(writeLocalReadCache('oversized', 'x'.repeat(301 * 1024))).resolves.toBe(false);
  await expect(readLocalReadCache('oversized')).resolves.toBeNull();
});

test('keeps the bounded cache index and evicts its oldest entries', async () => {
  for (let index = 0; index < 22; index += 1) {
    await writeLocalReadCache(`item-${index}`, index);
  }
  const keys = await AsyncStorage.getAllKeys();
  const cacheEntries = keys.filter(key => key.startsWith('yaro.public-read-cache.v1:') && key !== 'yaro.public-read-cache.v1:index');
  expect(cacheEntries).toHaveLength(20);
  await expect(readLocalReadCache('item-0')).resolves.toBeNull();
  await expect(readLocalReadCache('item-21')).resolves.toEqual(expect.objectContaining({ value: 21 }));
});
