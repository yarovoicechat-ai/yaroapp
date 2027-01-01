import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation } from '@react-navigation/native';

const STORAGE_KEY = 'yaro_first_recharge_state_v1';
const REMINDER_COOLDOWN_MS = 24 * 60 * 60 * 1000; // 24 hours between gentle reminders

/**
 * Non-intrusive first-time user recharge indication banner.
 * - Shown when user has 0 diamonds and has not completed a recharge.
 * - Dismissing snoozes for 24h; permanently hidden after recharge or opt-out.
 */
export default function FirstTimeRechargeBanner({ user }) {
  const navigation = useNavigation();
  const [visible, setVisible] = useState(false);

  const diamonds = Number(user?.diamonds ?? user?.coins ?? 0);
  const userId = String(user?._id || user?.id || user?.userId || '');

  useEffect(() => {
    let active = true;
    const evaluate = async () => {
      if (!userId) {
        if (active) setVisible(false);
        return;
      }
      // Once user has recharged / holds diamonds, hide permanently.
      if (diamonds > 0) {
        if (active) setVisible(false);
        try {
          await AsyncStorage.setItem(
            `${STORAGE_KEY}:${userId}`,
            JSON.stringify({ optedOut: true, completedRecharge: true, updatedAt: Date.now() })
          );
        } catch (_) {}
        return;
      }

      try {
        const raw = await AsyncStorage.getItem(`${STORAGE_KEY}:${userId}`);
        const state = raw ? JSON.parse(raw) : null;
        if (state?.optedOut || state?.completedRecharge) {
          if (active) setVisible(false);
          return;
        }
        const dismissedAt = Number(state?.dismissedAt || 0);
        if (dismissedAt && Date.now() - dismissedAt < REMINDER_COOLDOWN_MS) {
          if (active) setVisible(false);
          return;
        }
        if (active) setVisible(true);
      } catch (_) {
        if (active) setVisible(false);
      }
    };
    evaluate();
    return () => {
      active = false;
    };
  }, [userId, diamonds]);

  const handleDismiss = useCallback(async () => {
    setVisible(false);
    if (!userId) return;
    try {
      await AsyncStorage.setItem(
        `${STORAGE_KEY}:${userId}`,
        JSON.stringify({ dismissedAt: Date.now(), optedOut: false })
      );
    } catch (_) {}
  }, [userId]);

  const handleRechargePress = useCallback(() => {
    setVisible(false);
    try {
      navigation.navigate('Recharge');
    } catch (_) {
      try {
        navigation.navigate('Wallet');
      } catch (__) {}
    }
  }, [navigation]);

  if (!visible) return null;

  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={['#3B0764', '#701A75', '#9D174D']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.card}
      >
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="diamond-stone" size={22} color="#FDE047" />
        </View>
        <View style={styles.textCol}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>First-Time Recharge Bonus</Text>
            <View style={styles.newPill}>
              <Text style={styles.newPillText}>NEW</Text>
            </View>
          </View>
          <Text style={styles.sub} numberOfLines={2}>
            Top up Diamonds to send gifts, unlock frames &amp; level up faster.
          </Text>
        </View>
        <TouchableOpacity
          style={styles.ctaBtn}
          onPress={handleRechargePress}
          activeOpacity={0.85}
          accessibilityLabel="Open Recharge"
        >
          <Text style={styles.ctaText}>Recharge</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={handleDismiss}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
          accessibilityLabel="Dismiss recharge reminder"
        >
          <MaterialCommunityIcons name="close" size={16} color="rgba(255,255,255,0.7)" />
        </TouchableOpacity>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginHorizontal: 12,
    marginTop: 8,
    marginBottom: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.35)',
    gap: 8,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(253, 224, 71, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  textCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '800',
  },
  newPill: {
    backgroundColor: '#FDE047',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  newPillText: {
    color: '#3B0764',
    fontSize: 8.5,
    fontWeight: '900',
  },
  sub: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 10.5,
    marginTop: 2,
    lineHeight: 14,
  },
  ctaBtn: {
    backgroundColor: '#FDE047',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  ctaText: {
    color: '#3B0764',
    fontSize: 11,
    fontWeight: '900',
  },
  closeBtn: {
    padding: 2,
  },
});
