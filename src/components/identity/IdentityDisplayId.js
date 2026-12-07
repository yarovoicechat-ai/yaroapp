import React, { memo, useCallback } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ToastAndroid, Clipboard } from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import SvgaView from '../SvgaView';
import { resolveDisplayId } from '../../utils/identityId';

const IdentityDisplayId = memo(function IdentityDisplayId({ userId, officialDisplayId = null, isOfficial = false,
  customDisplayId = null, badgeUrl = null, badgeText = null, showBadge = true, showCopy = true,
  showPrefix = true, prefix = 'YARO ID : ', fontSize = 13, textColor = '#64748B', isTestAccount = false, user = null, style }) {
  const isTest = Boolean(isTestAccount || user?.isTestAccount);
  const effectiveUserId = userId ?? user?.userId ?? user?.meethiId ?? user?._id;
  const { effectiveId, isUnique } = resolveDisplayId({
    userId: effectiveUserId,
    officialDisplayId: officialDisplayId ?? user?.displayId,
    isOfficial: Boolean(isOfficial || user?.isOfficial),
    customDisplayId: customDisplayId ?? user?.customDisplayId ?? user?.equippedCustomId ?? user?.uniqueId,
    isTestAccount: isTest,
  });
  const cleanBadgeUrl = badgeUrl && !/frame/i.test(String(badgeUrl)) ? badgeUrl : null;
  const handleCopy = useCallback(() => {
    if (!effectiveId) return;
    Clipboard.setString(effectiveId);
    if (ToastAndroid?.show) ToastAndroid.show(`ID ${effectiveId} copied!`, ToastAndroid.SHORT);
  }, [effectiveId]);
  if (!effectiveId) return null;
  const color = isUnique ? '#D97706' : (textColor || '#64748B');
  return <View style={[styles.row, style]}>
    {isUnique ? showBadge && (cleanBadgeUrl ? <SvgaView source={cleanBadgeUrl} style={styles.badge} resizeMode="contain" /> : <MaterialCommunityIcons name="shield-crown" size={fontSize + 5} color="#FFD700" style={styles.badgeFallback} />) : showPrefix && <Text style={[styles.prefix, { fontSize, color: textColor }]}>{prefix}</Text>}
    <Text numberOfLines={1} style={[styles.id, { fontSize, color }, isUnique && styles.unique]}>{effectiveId}</Text>
    {showCopy && Boolean(effectiveId) && <TouchableOpacity accessibilityLabel={`Copy ID ${effectiveId}`} onPress={handleCopy} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={styles.copy}><Icon name="copy-outline" size={fontSize + 2} color={isUnique ? '#D97706' : textColor} /></TouchableOpacity>}
  </View>;
});

export default IdentityDisplayId;
const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minWidth: 0, flexShrink: 1 },
  prefix: { fontWeight: '500', includeFontPadding: false },
  id: { fontWeight: '600', flexShrink: 1, includeFontPadding: false, letterSpacing: 0 },
  unique: { fontWeight: '800', textShadowColor: 'rgba(212,175,55,0.35)', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 3 },
  badge: { width: 38, height: 20, marginRight: 3 },
  badgeFallback: { marginRight: 3 },
  copy: { marginLeft: 4, padding: 2 },
});
