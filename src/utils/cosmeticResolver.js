import { getUserAvatar } from './avatarUtil';
import { resolveMediaUrl } from './assetUrl';

export const USER_COSMETIC_FIELDS = [
  'nameEffect',
  'equippedFrame',
  'equippedFrameAsset',
  'equippedEntry',
  'equippedEntryAsset',
  'equippedEntryEffect',
  'equippedEntryTag',
  'equippedTassel',
  'equippedTasselAsset',
  'equippedEntrance',
  'equippedEntranceAsset',
  'equippedChatBubble',
  'equippedChatBubbleAsset',
  'equippedMicWave',
  'equippedBadge',
  'equippedBadgeAsset',
  'equippedBadges',
  'equippedTag',
  'equippedTagAsset',
  'equippedVipId',
  'equippedSvipId',
  'equippedRoomTheme',
  'equippedEntryFrame',
  'storeInventory',
  'wealthExp',
  'wealthLevel',
  'charmExp',
  'charmLevel',
  'claimedLevelRewards',
  'equippedVehicle',
  'equippedVehicleAsset',
  'equippedCustomId',
  'equippedProfileBorder',
  'equippedProfileBorderAsset',
];

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value || {}, key);

export const resolveAssetUrl = (url) => {
  return resolveMediaUrl(url);
};

const isRemoteAssetUrl = (value) =>
  typeof value === 'string' && /^(?:https?:\/\/|file:\/\/|content:\/\/|data:|asset:\/\/|\/|uploads\/|assets\/|animations\/|vip\/|api\/)/i.test(value.trim());

const isAnimatedAssetUrl = (value) =>
  typeof value === 'string' && /\.(?:svga|gif|webp|mp4|m4v|mov)(?:[?#]|$)/i.test(value.trim());

/**
 * Store/profile/socket endpoints have historically returned cosmetics in a
 * few different shapes. Collapse all of them into the canonical asset shape
 * consumed by the room renderers. A direct CDN URL is also a valid asset.
 */
export const normalizeCosmeticAsset = (value) => {
  if (!value) return null;

  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (!isRemoteAssetUrl(trimmed)) return { id: trimmed, name: trimmed };
    const normalizedUrl = resolveAssetUrl(trimmed);
    return isAnimatedAssetUrl(trimmed)
      ? { id: trimmed, name: '', animationUrl: normalizedUrl, imageUrl: '' }
      : { id: trimmed, name: '', animationUrl: '', imageUrl: normalizedUrl };
  }

  if (typeof value !== 'object') return null;

  const nested =
    value.asset ||
    value.catalogItem ||
    value.cosmetic ||
    value.item ||
    (value.itemId && typeof value.itemId === 'object' ? value.itemId : null) ||
    {};
  const merged = { ...nested, ...value };
  const directUrl = merged.uri || merged.url || merged.src || '';
  const animCandidate =
    merged.animationUrl ||
    merged.animationURL ||
    merged.svgaUrl ||
    merged.mediaUrl ||
    (isAnimatedAssetUrl(directUrl) ? directUrl : '') ||
    (isAnimatedAssetUrl(merged.imageUrl) ? merged.imageUrl : '') ||
    (isAnimatedAssetUrl(merged.imageURL) ? merged.imageURL : '') ||
    (isAnimatedAssetUrl(merged.image) ? merged.image : '') ||
    (isAnimatedAssetUrl(merged.previewUrl) ? merged.previewUrl : '') ||
    (isAnimatedAssetUrl(merged.coverImage) ? merged.coverImage : '');
  const animationUrl = typeof animCandidate === 'string' && animCandidate.trim()
    ? (isRemoteAssetUrl(animCandidate) ? resolveAssetUrl(animCandidate.trim()) : animCandidate.trim()) : '';
  const rawImg = merged.imageUrl ||
    merged.imageURL ||
    merged.image ||
    merged.previewUrl ||
    merged.thumbnail ||
    merged.coverImage ||
    (!animationUrl && isRemoteAssetUrl(directUrl) ? directUrl : '');
  const imageUrl = typeof rawImg === 'string' && rawImg.trim() ? resolveAssetUrl(rawImg.trim()) : '';

  return {
    ...merged,
    id: merged.id || merged._id || merged.itemId || merged.name || animationUrl || imageUrl || '',
    name: merged.name || merged.title || '',
    animationUrl: typeof animationUrl === 'string' ? animationUrl.trim() : '',
    imageUrl: typeof imageUrl === 'string' ? imageUrl.trim() : '',
  };
};

export const resolveFrameAsset = (user, explicitFrame = null) => {
  let raw =
    explicitFrame ||
    user?.equippedFrameAsset ||
    user?.equippedProfileFrame ||
    user?.frameAsset ||
    user?.equippedFrame ||
    user?.equippedAvatarFrame ||
    user?.profileFrame ||
    user?.frame ||
    user?.frameId ||
    user?.avatarFrameAsset ||
    user?.avatarFrame ||
    user?.effectiveIdentity?.avatarFrame ||
    null;

  if (!raw) return null;

  const normalized = normalizeCosmeticAsset(raw);
  if (!normalized) return null;

  let animUrl = normalized.animationUrl;
  const isServerAnimUrl = typeof animUrl === 'string' && /^https?:\/\//i.test(animUrl);
  const isServerImageUrl = typeof normalized.imageUrl === 'string' && /^https?:\/\//i.test(normalized.imageUrl);
  const hasExplicitServerMedia = isServerAnimUrl || isServerImageUrl;
  const nameStr = String(normalized.name || normalized.id || (!hasExplicitServerMedia ? normalized.imageUrl : '') || '').toLowerCase();

  // Only map generic local vip_frame_1..5 SVGAs when no explicit server media URL exists.
  // Never overwrite a custom uploaded PNG/GIF/WebP/SVGA frame from server with a VIP frame.
  if (!hasExplicitServerMedia) {
    const vipMatch = nameStr.match(/vip[_\s-]?frame[_\s-]?([1-5])|vip[_\s-]?([1-5])/i);
    if (vipMatch) {
      const level = vipMatch[1] || vipMatch[2];
      animUrl = `asset://animations/vip_frame_${level}.svga`;
    } else if (!animUrl || animUrl.toLowerCase().endsWith('.png')) {
      // Map known frame styles to hardware-accelerated animated SVGAs
      if (nameStr.includes('rose') || nameStr.includes('blossom') || nameStr.includes('starter')) {
        animUrl = 'asset://animations/vip_frame_1.svga';
      } else if (nameStr.includes('wing') || nameStr.includes('angel') || nameStr.includes('graceful') || nameStr.includes('phoenix')) {
        animUrl = 'asset://animations/vip_frame_2.svga';
      } else if (nameStr.includes('neon') || nameStr.includes('crystal') || nameStr.includes('rockstar') || nameStr.includes('tiara') || nameStr.includes('amethyst')) {
        animUrl = 'asset://animations/vip_frame_3.svga';
      } else if (nameStr.includes('dragon') || nameStr.includes('fire') || nameStr.includes('ruby') || nameStr.includes('amber')) {
        animUrl = 'asset://animations/vip_frame_4.svga';
      } else if (nameStr.includes('crown') || nameStr.includes('imperial') || nameStr.includes('gold') || nameStr.includes('king') || nameStr.includes('sovereign') || nameStr.includes('eternity')) {
        animUrl = 'asset://animations/vip_frame_5.svga';
      }
    }

    // If imageUrl has a vip_frame png, map to the svga equivalent
    if (!animUrl && normalized.imageUrl) {
      const imgVip = normalized.imageUrl.match(/vip_frame_([1-5])\.(?:png|svga)/i);
      if (imgVip) {
        animUrl = `asset://animations/vip_frame_${imgVip[1]}.svga`;
      }
    }
  }

  return {
    ...normalized,
    animationUrl: animUrl || normalized.animationUrl || '',
  };
};

export const DEFAULT_ENTRANCE_ASSET = {
  id: 'default_entrance',
  name: 'Default Entrance',
  isDefault: true,
  imageUrl: '',
  bannerColors: ['#854D0E', '#B45309', '#78350F'],
  metadata: {
    comingText: 'enter the room',
    isDefault: true,
  },
};

export const resolveEntryAssets = (payload) => {
  const user = payload?.user || {};
  // Explicit room slots, including null, override cached profile cosmetics.
  const firstSlot = (keys, fallback) => {
    for (const candidate of keys) {
      if (payload && Object.prototype.hasOwnProperty.call(payload, candidate)) {
        return payload[candidate];
      }
    }
    return fallback;
  };
  const activeAsset = value => {
    const asset = normalizeCosmeticAsset(value);
    if (!asset || asset.isActive === false ||
      (asset.expiresAt && !(new Date(asset.expiresAt).getTime() > Date.now()))) return null;
    return asset;
  };
  return {
    entry: activeAsset(firstSlot(['entry', 'effect', 'entryAsset'],
        payload?.equippedEntryAsset ||
        payload?.vehicle ||
        payload?.equippedVehicle ||
        payload?.equippedVehicleAsset ||
        user?.equippedVehicleAsset ||
        user?.equippedVehicle ||
        user?.equippedEntryAsset ||
        user?.equippedEntryEffect ||
        user?.equippedEntry ||
        null,
    )),
    entrance: activeAsset(firstSlot(['entrance', 'entranceAsset'],
        payload?.equippedEntranceAsset ||
        user?.equippedEntranceAsset ||
        user?.equippedEntrance ||
        null,
    )) || DEFAULT_ENTRANCE_ASSET,
    tassel: normalizeCosmeticAsset(
      payload?.tassel ||
        payload?.tasselAsset ||
        payload?.equippedTasselAsset ||
        user?.equippedTasselAsset ||
        user?.equippedTassel ||
        null,
    ),
  };
};

/** Preserve canonical cosmetics when a partial endpoint omits them. */
export const mergeCanonicalUser = (previous, incoming) => {
  if (!incoming || typeof incoming !== 'object') return previous || incoming;
  const merged = { ...(previous || {}), ...incoming };
  USER_COSMETIC_FIELDS.forEach((field) => {
    if (!hasOwn(incoming, field) && hasOwn(previous, field)) {
      merged[field] = previous[field];
    }
  });
  return merged;
};

export const resolveUserCosmetics = (user) => {
  if (!user || typeof user !== 'object') {
    return {
      avatar: getUserAvatar(null),
      profileFrame: null,
      entryEffect: null,
      chatBubble: null,
      tassel: null,
      entrance: null,
      micWave: null,
      badge: null,
      vip: null,
      level: 1,
    };
  }

  return {
    avatar: getUserAvatar(user),
    profileFrame: resolveFrameAsset(user),
    entryEffect: normalizeCosmeticAsset(
      user.equippedEntryAsset || user.equippedEntryEffect || user.equippedEntry || null,
    ),
    chatBubble: user.equippedChatBubbleAsset || user.equippedChatBubble || null,
    tassel: normalizeCosmeticAsset(
      user.equippedTasselAsset || user.equippedTassel || user.equippedTassle || null,
    ),
    entrance: normalizeCosmeticAsset(user.equippedEntranceAsset || user.equippedEntrance || null),
    micWave: user.equippedMicWave || null,
    badge:
      normalizeCosmeticAsset(user.equippedBadgeAsset) ||
      user.equippedBadge ||
      (Array.isArray(user.equippedBadges) ? user.equippedBadges[0] : null) ||
      null,
    tag:
      normalizeCosmeticAsset(user.equippedTagAsset) ||
      user.equippedTag ||
      user.equippedEntryTag ||
      (user.role === 'admin' ? '🛡️ ADMIN' : user.role === 'superAdmin' ? '👑 SUPER ADMIN' : user.isGlobalRoomManager ? '⚡ OFFICIAL' : null),
    vip:
      user.equippedVipId ||
      user.equippedSvipId ||
      (user.isSvip ? 'SVIP' : user.isVip ? 'VIP' : null),
    level: user.level ?? null,
    wealthLevel: user.wealthLevel ?? user.level ?? null,
    wealthExp: user.wealthExp || 0,
    charmLevel: user.charmLevel ?? null,
    charmExp: user.charmExp || 0,
    vehicle: normalizeCosmeticAsset(user.equippedVehicleAsset || user.equippedVehicle || null),
    profileBorder: normalizeCosmeticAsset(user.equippedProfileBorderAsset || user.equippedProfileBorder || null),
    customId: user.equippedCustomId || null,
  };
};

export const DEFAULT_ROOM_BG = require('../assets/backgraund/default_room_bg.png');

// HD Seat Skin Assets
export const DEFAULT_SEAT_IMAGE = require('../assets/seats/default_seat.png');
export const LOCK_SEAT_IMAGE = require('../assets/seats/lock_seat.png');

let dynamicDefaultSeatMicImage = '';
let dynamicDefaultSeatLockImage = '';
let dynamicDefaultRoomThemeImage = '';

export const setDynamicDefaultAssets = (config) => {
  if (!config) return;
  if (config.defaultSeatMicImage !== undefined) dynamicDefaultSeatMicImage = config.defaultSeatMicImage;
  if (config.defaultSeatLockImage !== undefined) dynamicDefaultSeatLockImage = config.defaultSeatLockImage;
  if (config.defaultRoomThemeImage !== undefined) dynamicDefaultRoomThemeImage = config.defaultRoomThemeImage;
};

export const getDefaultSeatMicImage = () => {
  if (dynamicDefaultSeatMicImage && typeof dynamicDefaultSeatMicImage === 'string') {
    return { uri: resolveAssetUrl(dynamicDefaultSeatMicImage) };
  }
  return DEFAULT_SEAT_IMAGE;
};

export const getDefaultSeatLockImage = () => {
  if (dynamicDefaultSeatLockImage && typeof dynamicDefaultSeatLockImage === 'string') {
    return { uri: resolveAssetUrl(dynamicDefaultSeatLockImage) };
  }
  return LOCK_SEAT_IMAGE;
};

export const getDefaultRoomThemeImage = () => {
  if (dynamicDefaultRoomThemeImage && typeof dynamicDefaultRoomThemeImage === 'string') {
    return { uri: resolveAssetUrl(dynamicDefaultRoomThemeImage) };
  }
  return DEFAULT_ROOM_BG;
};

export const SEAT_SKIN_ASSETS = {
  default: DEFAULT_SEAT_IMAGE,
  lock: LOCK_SEAT_IMAGE,
};

// Purchasable themes/skins come from the API; only code-native defaults live here.
export const DEFAULT_ROOM_THEME = {
  id: 'default',
  itemId: 'default',
  name: 'Yaro Night Sky',
  coverImage: DEFAULT_ROOM_BG,
  bgColors: ['#0A1128', '#001F54', '#034078'],
  previewColor: '#0052CC',
  desc: 'Default Yaro room theme with starry night sky & blue dunes',
  isPreset: true,
  isFree: true,
};

export const DEFAULT_SEAT_SKIN = {
  id: 'default',
  itemId: 'default',
  name: 'Default Seat',
  seatSkinType: 'default',
  imageUrl: DEFAULT_SEAT_IMAGE,
  image: DEFAULT_SEAT_IMAGE,
  icon: 'microphone',
  previewColor: '#FFFFFF',
  borderColor: 'rgba(255, 255, 255, 0.75)',
  bgColor: 'rgba(255, 255, 255, 0.14)',
  ringColors: ['#FFFFFF', '#FFFFFF', '#FFFFFF'],
  desc: 'Default Yaro room seat microphone skin',
  isPreset: true,
  isFree: true,
};

export const SEAT_SKIN_CATALOG = [
  DEFAULT_SEAT_SKIN,
];

export const ROOM_THEME_CATALOG = [
  DEFAULT_ROOM_THEME,
];

const asAsset = (value) => {
  if (!value) return null;
  return typeof value === 'string' ? { id: value, name: value } : value;
};

const normalizeTheme = (value) => {
  const asset = asAsset(value);
  if (!asset) return null;
  const rawId = String(asset.id || asset.itemId || asset._id || asset.name || '').toLowerCase().trim();
  const isDeprecatedTheme = ['theme_1', 'classic', 'gold', 'royal_gold', 'cyber_neon', 'neon', 'sakura_blossom', 'dream', 'galaxy_cosmos', 'galaxy', 'glaxy', 'sunset_glow', 'twilight'].some(
    (kw) => rawId.includes(kw)
  );
  if (isDeprecatedTheme) {
    return DEFAULT_ROOM_THEME;
  }
  const matchedPreset = ROOM_THEME_CATALOG.find((p) => {
    const pid = String(p.id).toLowerCase();
    const pname = String(p.name).toLowerCase();
    return rawId === pid || rawId === pname || rawId.includes(pid);
  });
  const base = matchedPreset || DEFAULT_ROOM_THEME;
  const isDefault = (base.id === 'default' || base.id === 'theme_1' || rawId === 'default' || rawId === 'theme_1' || !rawId);
  const metadata = asset.metadata || {};

  const rawAnimCandidate =
    asset.animationUrl ||
    metadata.animationUrl ||
    asset.svgaUrl ||
    metadata.svgaUrl ||
    '';
  const rawCoverCandidate =
    asset.coverImage !== undefined
      ? asset.coverImage
      : (asset.imageUrl || asset.backgroundImage || metadata.coverImage || (isDefault ? getDefaultRoomThemeImage() : base.coverImage));
  const coverStr = typeof rawCoverCandidate === 'string'
    ? rawCoverCandidate
    : (typeof rawCoverCandidate === 'object' && rawCoverCandidate?.uri ? String(rawCoverCandidate.uri) : '');
  const resolvedAnimUrl = resolveAssetUrl(
    rawAnimCandidate || (/\.(svga|mp4|webm|gif|webp)(?:[?#]|$)/i.test(coverStr) ? coverStr : '')
  );

  return {
    ...base,
    ...asset,
    id: asset.id || asset.itemId || asset._id || base.id,
    itemId: asset.itemId || asset.id || asset._id || base.itemId,
    name: asset.name || base.name,
    coverImage: rawCoverCandidate,
    imageUrl: typeof (asset.imageUrl || coverStr) === 'string' && (asset.imageUrl || coverStr)
      ? resolveAssetUrl(asset.imageUrl || coverStr)
      : (asset.imageUrl || rawCoverCandidate),
    animationUrl: resolvedAnimUrl || '',
    bgColors:
      (Array.isArray(asset.bgColors) && asset.bgColors.length >= 2 ? asset.bgColors : null) ||
      (Array.isArray(asset.backgroundColors) && asset.backgroundColors.length >= 2 ? asset.backgroundColors : null) ||
      (Array.isArray(metadata.bgColors) && metadata.bgColors.length >= 2 ? metadata.bgColors : null) ||
      base.bgColors,
    previewColor:
      asset.previewColor || metadata.previewColor || asset.bgColor || base.previewColor,
  };
};

const normalizeSeatSkin = (value) => {
  const asset = asAsset(value);
  if (!asset) return null;
  const rawId = String(asset.id || asset.itemId || asset._id || asset.name || '').toLowerCase().trim();
  const metadata = asset.metadata || {};

  // Check if matches any preset by ID or name or seatSkinType
  const matchedPreset = SEAT_SKIN_CATALOG.find((p) => {
    const pid = String(p.id).toLowerCase();
    const pname = String(p.name).toLowerCase();
    const ptype = String(p.seatSkinType || '').toLowerCase();
    return (
      rawId === pid ||
      rawId === pname ||
      rawId === ptype ||
      String(metadata.seatSkinType || '').toLowerCase() === pid ||
      String(metadata.seatSkinType || '').toLowerCase() === ptype ||
      String(asset.name || '').toLowerCase() === pname ||
      rawId.includes(pid)
    );
  });

  const base = matchedPreset || DEFAULT_SEAT_SKIN;

  return {
    ...base,
    ...asset,
    id: asset.id || asset.itemId || asset._id || base.id,
    itemId: asset.itemId || asset.id || asset._id || base.itemId,
    name: asset.name || base.name,
    imageUrl: typeof (asset.imageUrl || asset.coverImage || metadata.imageUrl) === 'string'
      ? resolveAssetUrl(asset.imageUrl || asset.coverImage || metadata.imageUrl) : (asset.imageUrl || asset.coverImage || metadata.imageUrl || base.imageUrl),
    animationUrl: resolveAssetUrl(asset.animationUrl || metadata.animationUrl),
    seatSkinType: asset.seatSkinType || metadata.seatSkinType || base.seatSkinType,
    icon: asset.icon || metadata.icon || base.icon,
    previewColor:
      asset.previewColor || metadata.previewColor || asset.bgColor || base.previewColor,
    borderColor: asset.borderColor || metadata.borderColor || base.borderColor,
    bgColor: asset.bgColor || metadata.bgColor || base.bgColor,
    ringColors: asset.ringColors || metadata.ringColors || base.ringColors,
    desc: asset.desc || metadata.desc || metadata.description || base.desc,
  };
};

export const resolveRoomTheme = (room, currentTheme = null) =>
  normalizeTheme(currentTheme || room?.themeAsset || room?.equippedRoomTheme) ||
  (room?.themeId ? normalizeTheme({ id: room.themeId, name: room.themeId }) : null) ||
  DEFAULT_ROOM_THEME;

export const resolveSeatSkin = (room, currentSeatSkin = null) =>
  normalizeSeatSkin(currentSeatSkin || room?.seatSkinAsset) ||
  (room?.seatSkinId ? normalizeSeatSkin({ id: room.seatSkinId, name: room.seatSkinId }) : null) ||
  DEFAULT_SEAT_SKIN;

export const DEFAULT_MIC_WAVE_COLORS = ['#FFFFFF', '#FFFFFF', '#FFFFFF'];

export const resolveSeatMicWaveColors = (seatUser = null) => {
  const waveAsset = seatUser?.equippedMicWave || seatUser?.effectiveIdentity?.micWave || null;
  if (waveAsset && typeof waveAsset === 'object') {
    const colors = Array.isArray(waveAsset.waveColors)
      ? waveAsset.waveColors.filter((c) => typeof c === 'string' && c.trim())
      : [];
    if (colors.length > 0 && waveAsset.enabled !== false) {
      return colors;
    }
    const single = waveAsset.previewColor || waveAsset.color || waveAsset.metadata?.previewColor;
    if (typeof single === 'string' && single.trim() && !/default|none/i.test(String(waveAsset.name || ''))) {
      return [single.trim(), single.trim(), single.trim()];
    }
  }
  return DEFAULT_MIC_WAVE_COLORS;
};
