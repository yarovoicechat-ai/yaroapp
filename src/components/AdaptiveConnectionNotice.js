import React from 'react';
import { StatusBar, StyleSheet, Text, View } from 'react-native';
import { useAdaptiveSelector } from '../performance/adaptiveRuntime';

const selectNetworkProfile = value => value.networkProfile;

export default function AdaptiveConnectionNotice() {
  const profile = useAdaptiveSelector(selectNetworkProfile);
  if (!['offline', 'veryPoor', 'poor'].includes(profile)) return null;

  const label = profile === 'offline'
    ? 'Offline — saved pages only; actions need a connection'
    : profile === 'veryPoor'
      ? 'Unstable connection — wait for server confirmation'
      : 'Slow connection — showing saved content when available';

  return (
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={styles.anchor}>
      <View style={styles.pill}>
        <View style={[styles.dot, profile === 'offline' && styles.offlineDot]} />
        <Text numberOfLines={1} style={styles.label}>{label}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
    top: (StatusBar.currentHeight || 0) + 5,
    left: 14,
    right: 14,
    zIndex: 10000,
    alignItems: 'center',
  },
  pill: {
    minHeight: 30,
    maxWidth: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 5,
    backgroundColor: 'rgba(37, 31, 20, 0.94)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  dot: { width: 7, height: 7, borderRadius: 4, marginRight: 7, backgroundColor: '#FBBF24' },
  offlineDot: { backgroundColor: '#FB7185' },
  label: { color: '#FFF7ED', fontSize: 11, fontWeight: '600', flexShrink: 1 },
});
