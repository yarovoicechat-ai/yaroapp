import { calculateAdaptiveState } from '../performance/adaptiveRuntime';

const base = {
  profile: 'high',
  thermalLevel: 'normal',
  device: { lowRamDevice: false, lowMemory: false, thermalStatus: 0 },
  network: { available: true, validated: true, type: 'wifi' },
  networkMetrics: { p50Ms: 180, p95Ms: 240, failureRate: 0, consecutiveFailures: 0, samples: 5 },
};

test('maps OS low-memory and severe thermal state to low rendering profile', () => {
  expect(calculateAdaptiveState(base, { device: { lowRamDevice: true } }).profile).toBe('low');
  expect(calculateAdaptiveState(base, { device: { thermalStatus: 3 } }).profile).toBe('low');
});

test('uses measured frame and thermal signals to degrade gradually', () => {
  expect(calculateAdaptiveState(base, { device: { thermalStatus: 2 } }).profile).toBe('balanced');
  expect(calculateAdaptiveState(base, { frameSamples: { frames: 100, slowFrames: 7, jankRate: 0.07 } }).profile).toBe('balanced');
  expect(calculateAdaptiveState(base, { frameSamples: { frames: 100, slowFrames: 18, jankRate: 0.18 } }).profile).toBe('low');
});

test('reports actual offline and degraded networks without marking requests successful', () => {
  expect(calculateAdaptiveState(base, { network: { available: false, validated: false } }).networkProfile).toBe('offline');
  expect(calculateAdaptiveState(base, {
    networkMetrics: { p50Ms: 900, p95Ms: 5200, failureRate: 0.1, consecutiveFailures: 0, samples: 8 },
  }).networkProfile).toBe('veryPoor');
  expect(calculateAdaptiveState(base, {
    networkMetrics: { p50Ms: 1300, p95Ms: 1900, failureRate: 0.1, consecutiveFailures: 0, samples: 8 },
  }).networkProfile).toBe('moderate');
});
