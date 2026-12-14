import { extractFamilyBadgeInfo } from '../components/family/FamilyTagPill';
import { getGreedyWinBannerMeta } from '../components/games/GreedyWinFloatingBanner';
import { getSeasonalTheme, FALLBACK_TOP_REWARDS } from '../screens/chats/SeasonalEventScreen';
import { normalizePublishedEvent } from '../components/room/EventBannerSlider';

describe('FamilyTagPill metadata extraction', () => {
  it('extracts family badgeText, name, and level from user.family', () => {
    const info = extractFamilyBadgeInfo({
      name: 'Alex',
      family: {
        _id: 'fam123',
        name: 'Royal Eagles',
        badgeText: 'EAGLE',
        level: 9,
      },
    });
    expect(info).toEqual({
      id: 'fam123',
      tag: 'EAGLE',
      name: 'Royal Eagles',
      level: 9,
      badgeColor: null,
    });
  });

  it('falls back to familyTag or clubName when nested family object is absent', () => {
    const info = extractFamilyBadgeInfo({ familyTag: 'KINGS' });
    expect(info.tag).toBe('KINGS');
    expect(info.level).toBe(1);
  });

  it('returns null when user has no family', () => {
    expect(extractFamilyBadgeInfo({ name: 'SoloUser' })).toBeNull();
    expect(extractFamilyBadgeInfo(null)).toBeNull();
  });
});

describe('GreedyWinFloatingBanner metadata formatting', () => {
  it('formats x5 Burger win with avatar and coins', () => {
    const meta = getGreedyWinBannerMeta({
      id: 'payout_1',
      userName: 'Ashraf',
      avatar: 'https://api.yaroapp.in/uploads/a.jpg',
      winAmount: 5000,
      multiplier: 5,
      spotId: 'burger',
      spotName: 'Burger',
    });
    expect(meta.userName).toBe('Ashraf');
    expect(meta.avatar).toBe('https://api.yaroapp.in/uploads/a.jpg');
    expect(meta.multiplierLabel).toBe('x5');
    expect(meta.emoji).toBe('🍔');
    expect(meta.isJackpot).toBe(false);
    expect(meta.isSuperJackpot).toBe(false);
  });

  it('marks x45 Hot Dog win as super jackpot with fiery styling', () => {
    const meta = getGreedyWinBannerMeta({
      id: 'payout_45',
      userName: 'KingPlayer',
      avatar: 'https://api.yaroapp.in/uploads/k.jpg',
      winAmount: 450000,
      multiplier: 45,
      spotId: 'hot_dog',
      spotName: 'Hot Dog',
    });
    expect(meta.multiplierLabel).toBe('x45');
    expect(meta.emoji).toBe('🌭');
    expect(meta.isJackpot).toBe(true);
    expect(meta.isSuperJackpot).toBe(true);
    expect(meta.gradientColors[0]).toBe('#7F1D1D');
  });
});

describe('Winter & Christmas Events (Top 1-10 Rewards, Hide, Room Image)', () => {
  it('provides unique themes and full Top 1 to Top 10 rewards for both Winter and Christmas', () => {
    const winter = getSeasonalTheme('winter');
    const christmas = getSeasonalTheme('christmas');
    expect(winter.key).toBe('winter');
    expect(christmas.key).toBe('christmas');
    expect(winter.bgColor).not.toBe(christmas.bgColor);
    expect(FALLBACK_TOP_REWARDS.winter).toHaveLength(10);
    expect(FALLBACK_TOP_REWARDS.christmas).toHaveLength(10);
    expect(FALLBACK_TOP_REWARDS.winter[0].rank).toBe(1);
    expect(FALLBACK_TOP_REWARDS.winter[9].rank).toBe(10);
    expect(FALLBACK_TOP_REWARDS.christmas[0].rank).toBe(1);
    expect(FALLBACK_TOP_REWARDS.christmas[9].rank).toBe(10);
  });

  it('filters out hidden events and preserves roomImageUrl in normalizePublishedEvent', () => {
    expect(normalizePublishedEvent({ _id: 'e1', title: 'Hidden', isHidden: true })).toBeNull();
    const visible = normalizePublishedEvent({
      _id: 'e2',
      title: 'Winter',
      eventType: 'winter',
      imageUrl: 'https://api.yaroapp.in/uploads/banner.jpg',
      roomImageUrl: 'https://api.yaroapp.in/uploads/room.jpg',
      isHidden: false,
    });
    expect(visible.eventType).toBe('winter');
    expect(visible.image).toBe('https://api.yaroapp.in/uploads/banner.jpg');
    expect(visible.roomImage).toBe('https://api.yaroapp.in/uploads/room.jpg');
  });
});
