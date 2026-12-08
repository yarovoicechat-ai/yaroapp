export function isBannerForPlacement(banner, placement) {
  if (!banner || banner.isActive === false) return false;
  const target = String(placement || '').trim().toLowerCase();
  const rawPlacements = Array.isArray(banner.placements) && banner.placements.length
    ? banner.placements
    : [banner.placement || 'home'];
  const normalized = rawPlacements.map((p) => String(p || '').trim().toLowerCase()).filter(Boolean);
  return normalized.includes(target) || normalized.includes('all');
}
