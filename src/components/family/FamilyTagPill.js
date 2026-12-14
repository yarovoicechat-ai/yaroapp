import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getFamilyLevelTheme } from './familyConfig';

export function extractFamilyBadgeInfo(userOrFamily, fallbackTag = '') {
  const familyObj =
    userOrFamily && typeof userOrFamily === 'object'
      ? userOrFamily.family && typeof userOrFamily.family === 'object'
        ? userOrFamily.family
        : userOrFamily.badgeText !== undefined || userOrFamily.memberCount !== undefined
          ? userOrFamily
          : null
      : null;

  const rawTag = String(
    familyObj?.badgeText ||
      familyObj?.name ||
      (userOrFamily && typeof userOrFamily === 'object'
        ? userOrFamily.familyTag || userOrFamily.clubName || ''
        : '') ||
      fallbackTag ||
      '',
  ).trim();

  if (!rawTag) return null;

  const level = Math.max(1, Number(familyObj?.level || userOrFamily?.familyLevel || 1));
  const name = String(familyObj?.name || rawTag).trim();
  const id = familyObj?._id || familyObj?.id || null;

  return {
    id,
    tag: rawTag,
    name,
    level,
    badgeColor: familyObj?.badgeColor || null,
  };
}

export default function FamilyTagPill({
  user = null,
  family = null,
  fallbackTag = '',
  compact = false,
  showLevel = true,
  showFullName = false,
  onPress = null,
  style = null,
}) {
  const info = extractFamilyBadgeInfo(family || user, fallbackTag);
  if (!info) return null;

  const theme = getFamilyLevelTheme(info.level);
  const colors = Array.isArray(theme?.tagColors) && theme.tagColors.length >= 2
    ? theme.tagColors
    : ['#15803D', '#059669'];
  const borderColor = theme?.frameColor || 'rgba(255,255,255,0.35)';
  const label = showFullName && info.name && info.name !== info.tag
    ? `${info.tag} · ${info.name}`
    : info.tag;

  const content = (
    <LinearGradient
      colors={colors}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={[
        compact ? styles.pillCompact : styles.pill,
        { borderColor },
        style,
      ]}
    >
      <MaterialCommunityIcons
        name="shield-crown"
        size={compact ? 9 : 11}
        color={theme?.badgeTint || '#FDE68A'}
        style={{ marginRight: compact ? 2 : 3 }}
      />
      {showLevel && !compact && (
        <Text style={styles.levelText} numberOfLines={1}>
          Lv.{info.level}
        </Text>
      )}
      <Text
        style={compact ? styles.tagTextCompact : styles.tagText}
        numberOfLines={1}
      >
        {label}
      </Text>
    </LinearGradient>
  );

  if (typeof onPress === 'function') {
    return (
      <TouchableOpacity activeOpacity={0.8} onPress={() => onPress(info)}>
        {content}
      </TouchableOpacity>
    );
  }

  return content;
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: 10,
    borderWidth: 0.9,
    alignSelf: 'flex-start',
    maxWidth: 180,
  },
  pillCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 5,
    paddingVertical: 1.5,
    borderRadius: 8,
    borderWidth: 0.7,
    alignSelf: 'flex-start',
    maxWidth: 96,
  },
  levelText: {
    color: '#FEF08A',
    fontSize: 9,
    fontWeight: '900',
    marginRight: 3,
  },
  tagText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
    flexShrink: 1,
  },
  tagTextCompact: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '800',
    letterSpacing: 0.15,
    flexShrink: 1,
  },
});
