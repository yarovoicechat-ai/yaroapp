import { API_BASE_URL } from '../../utils/apiUtil';

const API_ORIGIN = String(API_BASE_URL || 'https://api.yaroapp.in/api').replace(/\/api\/?$/i, '');

export const isGiftImageUri = (value) =>
  typeof value === 'string' && (
    /^(?:https?:\/\/|file:\/\/|content:\/\/|data:image\/|\/uploads\/|uploads\/)/i.test(value.trim()) ||
    /\.(?:png|jpe?g|gif|webp|svg|svga|mp4)(?:[?#]|$)/i.test(value.trim())
  );

export const normalizeGiftImageUri = (value) => {
  if (!isGiftImageUri(value)) return '';
  const uri = value.trim();
  if (/^https?:\/\//i.test(uri) || /^(?:file|content|data):/i.test(uri)) return uri;
  return `${API_ORIGIN}/${uri.replace(/^\/+/, '')}`;
};

const isStaticGiftImage = (value) =>
  isGiftImageUri(value) && !/\.svga(?:[?#]|$)/i.test(String(value).trim());

export const sanitizeGiftLabel = (rawName, fallback = 'Gift') => {
  if (!rawName || typeof rawName !== 'string') return fallback;
  const clean = rawName.trim();
  if (!clean) return fallback;
  if (/^(?:https?:\/\/|file:\/\/|content:\/\/|data:|\/uploads\/|uploads\/)/i.test(clean)) {
    const tail = clean.split('?')[0].split('/').pop() || '';
    const stem = tail.replace(/\.[^/.]+$/, '');
    if (!stem || /^\d+$/.test(stem) || stem.length > 25) return fallback;
    return stem.charAt(0).toUpperCase() + stem.slice(1);
  }
  return clean;
};

export const resolveGiftVisual = (gift = {}) => {
  const icons = [gift.giftEmoji, gift.emoji, gift.giftIcon, gift.icon].filter(Boolean);
  const imageCandidate =
    gift.image || gift.giftImage || gift.imageUrl || gift.iconUrl || gift.thumbnail || gift.previewUrl ||
    icons.find(isGiftImageUri) || '';
  const giftImage = normalizeGiftImageUri(imageCandidate);
  const staticCandidate = [
    gift.thumbnail,
    gift.previewUrl,
    gift.iconUrl,
    gift.imageUrl,
    gift.image,
    gift.giftImage,
    ...icons,
  ].find(isStaticGiftImage);

  return {
    giftImage,
    staticImage: normalizeGiftImageUri(staticCandidate || ''),
    giftIcon: icons.find((value) => !isGiftImageUri(value)) || '',
  };
};
