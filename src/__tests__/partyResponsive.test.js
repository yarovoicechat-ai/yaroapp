jest.mock('../context/VoiceRoomContext', () => ({
  useVoiceRoom: () => ({ enterRoom: jest.fn(), activeRoom: null, setIsMinimized: jest.fn() }),
  isSameRoom: jest.fn(() => false),
}));

jest.mock('../sockets', () => ({
  getSocket: jest.fn(() => null),
}));

import { getResponsivePartyMetrics } from '../screens/user/Party';

describe('Party screen responsive layout metrics', () => {
  it('uses 2 columns and compact spacing on narrow phones (320x640)', () => {
    const m = getResponsivePartyMetrics(320, 640);
    expect(m.isSmallWidth).toBe(true);
    expect(m.isShortHeight).toBe(true);
    expect(m.isTablet).toBe(false);
    expect(m.gridColumns).toBe(2);
    expect(m.horizontalPad).toBe(10);
    expect(m.cardWidth * 2 + m.horizontalPad * 2 + m.gridGap).toBeLessThanOrEqual(320);
    expect(m.quickCatHeight).toBeLessThanOrEqual(66);
  });

  it('uses 2 columns and standard spacing on regular phones (412x892)', () => {
    const m = getResponsivePartyMetrics(412, 892);
    expect(m.isSmallWidth).toBe(false);
    expect(m.isShortHeight).toBe(false);
    expect(m.gridColumns).toBe(2);
    expect(m.horizontalPad).toBe(14);
    expect(m.cardWidth * 2 + m.horizontalPad * 2 + m.gridGap).toBeLessThanOrEqual(412);
    expect(m.quickCatHeight).toBeGreaterThanOrEqual(64);
    expect(m.quickCatHeight).toBeLessThanOrEqual(92);
  });

  it('scales up to 3 columns on foldables/tablets (768x1024) and 4 columns on wide tablets (1024x1366)', () => {
    const tab = getResponsivePartyMetrics(768, 1024);
    expect(tab.isTablet).toBe(true);
    expect(tab.gridColumns).toBe(3);
    expect(tab.cardWidth * 3 + tab.horizontalPad * 2 + tab.gridGap * 2).toBeLessThanOrEqual(768);

    const wide = getResponsivePartyMetrics(1024, 1366);
    expect(wide.gridColumns).toBe(4);
    expect(wide.cardWidth * 4 + wide.horizontalPad * 2 + wide.gridGap * 3).toBeLessThanOrEqual(1024);
  });
});
