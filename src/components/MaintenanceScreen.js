import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

function formatCountdown(targetIso) {
  if (!targetIso) return null;
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) return null;
  const diff = Math.max(0, targetMs - Date.now());
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return {
    ended: diff === 0,
    days: String(d).padStart(2, '0'),
    hours: String(h).padStart(2, '0'),
    mins: String(m).padStart(2, '0'),
    secs: String(s).padStart(2, '0'),
    formattedDate: new Date(targetMs).toLocaleString(),
  };
}

export default function MaintenanceScreen({ message, resumeAt, onRetry }) {
  const [checking, setChecking] = useState(false);
  const [countdown, setCountdown] = useState(() => formatCountdown(resumeAt));

  useEffect(() => {
    setCountdown(formatCountdown(resumeAt));
    if (!resumeAt) return undefined;
    const t = setInterval(() => {
      setCountdown(formatCountdown(resumeAt));
    }, 1000);
    return () => clearInterval(t);
  }, [resumeAt]);

  const handleRetry = async () => {
    if (checking || !onRetry) return;
    setChecking(true);
    try {
      await onRetry();
    } finally {
      setChecking(false);
    }
  };

  return (
    <LinearGradient colors={['#09051A', '#1B0E38', '#0D071E']} style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

      <View style={styles.card}>
        <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.iconCircle}>
          <MaterialCommunityIcons name="wrench-cog" size={44} color="#2E1065" />
        </LinearGradient>

        <Text style={styles.badgeText}>SCHEDULED MAINTENANCE</Text>
        <Text style={styles.title}>We&apos;ll Be Back Soon!</Text>
        <Text style={styles.message}>
          {message || 'Yaro is currently undergoing scheduled maintenance. Please check back shortly.'}
        </Text>

        {countdown ? (
          <View style={styles.timerBox}>
            <Text style={styles.timerLabel}>
              {countdown.ended ? 'Maintenance window completing...' : 'Expected Back Online In'}
            </Text>
            <View style={styles.timerRow}>
              {[
                { val: countdown.days, unit: 'D' },
                { val: countdown.hours, unit: 'H' },
                { val: countdown.mins, unit: 'M' },
                { val: countdown.secs, unit: 'S' },
              ].map((b) => (
                <View key={b.unit} style={styles.timerCell}>
                  <Text style={styles.timerVal}>{b.val}</Text>
                  <Text style={styles.timerUnit}>{b.unit}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.exactTimeText}>Start Time: {countdown.formattedDate}</Text>
          </View>
        ) : null}

        <TouchableOpacity onPress={handleRetry} disabled={checking} activeOpacity={0.85} style={{ width: '100%' }}>
          <LinearGradient colors={['#FDE047', '#F59E0B']} style={styles.retryBtn}>
            {checking ? (
              <ActivityIndicator size="small" color="#451A03" />
            ) : (
              <Text style={styles.retryText}>Check Status</Text>
            )}
          </LinearGradient>
        </TouchableOpacity>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    backgroundColor: 'rgba(24, 16, 48, 0.92)',
    borderRadius: 24,
    borderWidth: 1.5,
    borderColor: 'rgba(253, 224, 71, 0.4)',
    padding: 24,
    alignItems: 'center',
  },
  iconCircle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  badgeText: {
    color: '#FDE047',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.4,
    marginBottom: 6,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10,
  },
  message: {
    color: '#CBD5E1',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
    marginBottom: 20,
  },
  timerBox: {
    width: '100%',
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.35)',
    padding: 14,
    alignItems: 'center',
    marginBottom: 20,
  },
  timerLabel: {
    color: '#FDE68A',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 10,
  },
  timerRow: {
    flexDirection: 'row',
    gap: 10,
  },
  timerCell: {
    minWidth: 52,
    backgroundColor: '#1E1B4B',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#F59E0B',
    paddingVertical: 8,
    alignItems: 'center',
  },
  timerVal: {
    color: '#FDE047',
    fontSize: 18,
    fontWeight: '900',
  },
  timerUnit: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
  exactTimeText: {
    color: '#94A3B8',
    fontSize: 11.5,
    fontWeight: '600',
    marginTop: 10,
    textAlign: 'center',
  },
  retryBtn: {
    borderRadius: 999,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryText: {
    color: '#451A03',
    fontSize: 14.5,
    fontWeight: '900',
  },
});
