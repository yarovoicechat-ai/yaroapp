import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar, getCachedAvatarSource, isValidAvatarUrl } from '../../utils/avatarUtil';
import { API_BASE_URL } from '../../utils/apiUtil';

const FAMILY_SERVER_DOMAIN = (API_BASE_URL || 'https://api.yaroapp.in/api').replace(/\/api\/?$/i, '');

const DUMMY_UNSPLASH_MARKERS = [
  'photo-1534528741775-53994a69daeb',
  'photo-1518709268805-4e9042af9f23',
  'photo-1507003211169-0a1dd7228f2d',
  'photo-1506744038136-46273834b3fb',
  'photo-1517841905240-472988babdf9',
  'photo-1470225620780-dba8ba36b745',
];

export function resolveFamilyImageUri(rawUri) {
  if (!rawUri || typeof rawUri !== 'string') return null;
  const clean = rawUri.trim();
  if (!clean || !isValidAvatarUrl(clean)) return null;
  if (DUMMY_UNSPLASH_MARKERS.some((m) => clean.includes(m))) return null;
  if (/^(https?:|data:|file:|content:)/i.test(clean)) return clean;
  if (clean.startsWith('//')) return `https:${clean}`;
  const pathWithSlash = clean.startsWith('/') ? clean : `/${clean}`;
  return `${FAMILY_SERVER_DOMAIN}${pathWithSlash}`;
}

export function resolveFamilyAvatarSource(familyOrUri) {
  if (!familyOrUri) return null;
  if (typeof familyOrUri === 'number') return familyOrUri;
  if (typeof familyOrUri === 'string') {
    const uri = resolveFamilyImageUri(familyOrUri);
    return uri ? getCachedAvatarSource(uri) : null;
  }
  const candidates = [
    familyOrUri.avatar,
    familyOrUri.cover,
    familyOrUri.image,
    familyOrUri.leader?.avatar,
    familyOrUri.leader?.image,
    ...(Array.isArray(familyOrUri.memberAvatars) ? familyOrUri.memberAvatars : []),
    ...(Array.isArray(familyOrUri.members)
      ? familyOrUri.members.map((m) => (typeof m === 'object' ? m.avatar || m.image : ''))
      : []),
  ];
  for (const cand of candidates) {
    const uri = resolveFamilyImageUri(cand);
    if (uri) return getCachedAvatarSource(uri);
  }
  return null;
}

export const FAMILY_CREATION_COST = 500000;
export const FAMILY_FREE_WEALTH_LEVEL = 35;

export const FAMILY_LEVELS = [
  { level: 1, name: 'Lv.1 Hearth Clan', expRequired: 0, maxMembers: 50, maxCoLeaders: 5, tierColors: ['#166534', '#065F46'] },
  { level: 2, name: 'Lv.2 Rising Clan', expRequired: 1000, maxMembers: 100, maxCoLeaders: 6, tierColors: ['#166534', '#047857'] },
  { level: 3, name: 'Lv.3 Valor Clan', expRequired: 3000, maxMembers: 150, maxCoLeaders: 7, tierColors: ['#15803D', '#059669'] },
  { level: 4, name: 'Lv.4 Noble Clan', expRequired: 6000, maxMembers: 200, maxCoLeaders: 8, tierColors: ['#0F766E', '#0D9488'] },
  { level: 5, name: 'Lv.5 Sapphire Dynasty', expRequired: 12000, maxMembers: 300, maxCoLeaders: 9, tierColors: ['#1D4ED8', '#0284C7'] },
  { level: 6, name: 'Lv.6 Emerald Order', expRequired: 22000, maxMembers: 400, maxCoLeaders: 10, tierColors: ['#1E40AF', '#0369A1'] },
  { level: 7, name: 'Lv.7 Crimson Guard', expRequired: 38000, maxMembers: 500, maxCoLeaders: 11, tierColors: ['#2563EB', '#0EA5E9'] },
  { level: 8, name: 'Lv.8 Astral Union', expRequired: 60000, maxMembers: 600, maxCoLeaders: 12, tierColors: ['#3730A3', '#1D4ED8'] },
  { level: 9, name: 'Lv.9 Amethyst Empire', expRequired: 95000, maxMembers: 750, maxCoLeaders: 13, tierColors: ['#6D28D9', '#7E22CE'] },
  { level: 10, name: 'Lv.10 Crown Legion', expRequired: 145000, maxMembers: 900, maxCoLeaders: 14, tierColors: ['#7C3AED', '#9333EA'] },
  { level: 11, name: 'Lv.11 Celestial Realm', expRequired: 215000, maxMembers: 1050, maxCoLeaders: 15, tierColors: ['#86198F', '#A21CAF'] },
  { level: 12, name: 'Lv.12 Imperial Crest', expRequired: 310000, maxMembers: 1200, maxCoLeaders: 16, tierColors: ['#9333EA', '#C026D3'] },
  { level: 13, name: 'Lv.13 Sovereign Flame', expRequired: 440000, maxMembers: 1350, maxCoLeaders: 18, tierColors: ['#991B1B', '#D97706'] },
  { level: 14, name: 'Lv.14 Mythic Dominion', expRequired: 610000, maxMembers: 1500, maxCoLeaders: 20, tierColors: ['#B91C1C', '#EA580C'] },
  { level: 15, name: 'Lv.15 Eternal Glory', expRequired: 830000, maxMembers: 1650, maxCoLeaders: 22, tierColors: ['#7F1D1D', '#B45309'] },
  { level: 16, name: 'Lv.16 Legend Supreme', expRequired: 1100000, maxMembers: 1800, maxCoLeaders: 26, tierColors: ['#581010', '#B45309'] },
];

export const IDENTITY_TIERS = [
  {
    level: 1,
    tagBg: ['#15803D', '#059669'],
    frameBorder: '#4ADE80',
    pageBg: ['#064E3B', '#022C22'],
    medalColor: '#22C55E',
  },
  {
    level: 5,
    tagBg: ['#1D4ED8', '#0284C7'],
    frameBorder: '#38BDF8',
    pageBg: ['#1E3A8A', '#0F172A'],
    medalColor: '#38BDF8',
  },
  {
    level: 9,
    tagBg: ['#7C3AED', '#A855F7'],
    frameBorder: '#C084FC',
    pageBg: ['#4C1D95', '#1E1B4B'],
    medalColor: '#C084FC',
  },
  {
    level: 13,
    tagBg: ['#B91C1C', '#D97706'],
    frameBorder: '#FBBF24',
    pageBg: ['#450A0A', '#1F1108'],
    medalColor: '#FBBF24',
  },
];

export function getFamilyLevelConfig(level = 1) {
  const numeric = Math.max(1, Math.min(16, Number(level || 1)));
  return FAMILY_LEVELS[numeric - 1] || FAMILY_LEVELS[0];
}

export function getFamilyLevelTheme(level = 1) {
  const lvl = Number(level || 1);
  if (lvl >= 13) {
    return {
      heroColors: ['#3B0707', '#7F1D1D', '#451A03'],
      frameColor: '#F59E0B',
      tagColors: ['#B91C1C', '#D97706'],
      badgeTint: '#FBBF24',
    };
  }
  if (lvl >= 9) {
    return {
      heroColors: ['#2E1065', '#5B21B6', '#3B0764'],
      frameColor: '#C084FC',
      tagColors: ['#7C3AED', '#C026D3'],
      badgeTint: '#E9D5FF',
    };
  }
  if (lvl >= 5) {
    return {
      heroColors: ['#0F172A', '#1E3A8A', '#0C4A6E'],
      frameColor: '#38BDF8',
      tagColors: ['#0284C7', '#2563EB'],
      badgeTint: '#BAE6FD',
    };
  }
  return {
    heroColors: ['#022C22', '#065F46', '#14532D'],
    frameColor: '#34D399',
    tagColors: ['#059669', '#16A34A'],
    badgeTint: '#A7F3D0',
  };
}

export function formatCountdownParts(targetIso) {
  const targetMs = targetIso ? new Date(targetIso).getTime() : 0;
  const now = Date.now();
  // Default to Sunday 23:59:59 UTC if targetIso absent
  let diff = targetMs > now ? Math.floor((targetMs - now) / 1000) : 0;
  if (!targetIso) {
    const d = new Date();
    const daysLeft = (7 - d.getUTCDay()) % 7 || 7;
    diff = daysLeft * 86400 - (d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds());
  }
  diff = Math.max(0, diff);
  const days = Math.floor(diff / 86400);
  const hours = Math.floor((diff % 86400) / 3600);
  const minutes = Math.floor((diff % 3600) / 60);
  const seconds = diff % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return {
    days: pad(days),
    hours: pad(hours),
    minutes: pad(minutes),
    seconds: pad(seconds),
  };
}

export function FamilyCrestBadge({ avatar, level = 1, badgeText, size = 78, showTagRibbon = true }) {
  const theme = getFamilyLevelTheme(level);
  const imgSize = Math.round(size * 0.64);
  const avatarSource = resolveFamilyAvatarSource(avatar);
  return (
    <View style={[crestStyles.wrap, { minWidth: size + 24 }]}>
      <View style={crestStyles.shieldOuter}>
        <MaterialCommunityIcons
          name="wing"
          size={Math.round(size * 0.42)}
          color={theme.frameColor}
          style={[crestStyles.wingLeft, { transform: [{ scaleX: -1 }] }]}
        />
        <View
          style={[
            crestStyles.frameRing,
            {
              width: imgSize + 10,
              height: imgSize + 10,
              borderRadius: 16,
              borderColor: theme.frameColor,
            },
          ]}
        >
          {avatarSource ? (
            <Image
              source={avatarSource}
              style={{ width: imgSize, height: imgSize, borderRadius: 12 }}
            />
          ) : (
            <MaterialCommunityIcons name="shield-crown" size={Math.round(imgSize * 0.65)} color={theme.frameColor} />
          )}
        </View>
        <MaterialCommunityIcons
          name="wing"
          size={Math.round(size * 0.42)}
          color={theme.frameColor}
          style={crestStyles.wingRight}
        />
      </View>

      <LinearGradient colors={theme.tagColors} style={crestStyles.lvlPill}>
        <Text style={crestStyles.lvlText}>Lv.{level || 1}</Text>
      </LinearGradient>

      {showTagRibbon && badgeText ? (
        <LinearGradient colors={theme.tagColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={crestStyles.tagRibbon}>
          <Text style={crestStyles.tagLevelNum}>{level || 1}</Text>
          <Text style={crestStyles.tagRibbonText} numberOfLines={1}>
            {badgeText}
          </Text>
          <MaterialCommunityIcons name="crown" size={11} color="#FDE047" />
        </LinearGradient>
      ) : null}
    </View>
  );
}

export function resolveMemberAvatarSource(member) {
  if (typeof member === 'string') {
    return getUserAvatar(resolveFamilyImageUri(member) || member);
  }
  const rawAvatar = member?.avatar || member?.image;
  const resolved = resolveFamilyImageUri(rawAvatar);
  return getUserAvatar({
    avatar: resolved || rawAvatar,
    gender: member?.gender,
  });
}

const crestStyles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shieldOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wingLeft: {
    marginRight: -6,
    opacity: 0.9,
  },
  wingRight: {
    marginLeft: -6,
    opacity: 0.9,
  },
  frameRing: {
    borderWidth: 2.5,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  lvlPill: {
    marginTop: -10,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FDE047',
  },
  lvlText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '900',
  },
  tagRibbon: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.65)',
  },
  tagLevelNum: {
    color: '#FDE047',
    fontSize: 10,
    fontWeight: '900',
  },
  tagRibbonText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.6,
    maxWidth: 120,
  },
});
