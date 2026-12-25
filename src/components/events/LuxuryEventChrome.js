import React, { useEffect, useState } from 'react';
import {
  Modal,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AlertService } from '../../utils/AlertService';

export const LUXURY_EVENT_TABS = [
  { key: 'annual', title: 'Annual Reward', shortTitle: 'Annual\nReward', icon: '👑', colors: ['#7F1D1D', '#DC2626', '#F59E0B'] },
  { key: 'agency_battle', title: 'Agency Battle', shortTitle: 'Agency\nBattle', icon: '⚔️', colors: ['#1E3A8A', '#2563EB', '#F59E0B'] },
  { key: 'gifter_glory', title: '2026 Gifter Glory', shortTitle: '2026\nGifter Glory', icon: '🏆', colors: ['#18181B', '#78350F', '#FBBF24'] },
  { key: 'weekly_cp', title: 'Weekly CP', shortTitle: 'Weekly\nCP', icon: '💝', colors: ['#581C87', '#DB2777', '#F472B6'] },
  { key: 'recharge', title: 'Recharge Event', shortTitle: 'Recharge\nEvent', icon: '💰', colors: ['#7C2D12', '#DC2626', '#FBBF24'] },
  { key: 'lucky_draw', title: 'Lucky Draw', shortTitle: 'Lucky\nDraw', icon: '🎡', colors: ['#4C1D95', '#7C3AED', '#FDE047'] },
  { key: 'winter', title: 'Winter Wonderland', shortTitle: 'Winter\nWonder', icon: '❄️', colors: ['#031024', '#0284C7', '#38BDF8'] },
  { key: 'christmas', title: 'Christmas Carnival', shortTitle: 'Christmas\nCarnival', icon: '🎄', colors: ['#450A0A', '#B91C1C', '#15803D'] },
];

export function useEventCountdown(hoursOffset = 246) {
  const [targetMs] = useState(() => Date.now() + hoursOffset * 3600 * 1000);
  const [parts, setParts] = useState({ days: '10', hours: '06', mins: '37', secs: '25' });

  useEffect(() => {
    const tick = () => {
      const diff = Math.max(0, targetMs - Date.now());
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      setParts({
        days: String(d).padStart(2, '0'),
        hours: String(h).padStart(2, '0'),
        mins: String(m).padStart(2, '0'),
        secs: String(s).padStart(2, '0'),
      });
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [targetMs]);

  return parts;
}

export function TopEventBannerStrip({ activeKey, onSelect }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.stripContent}
      style={styles.stripWrap}
    >
      {LUXURY_EVENT_TABS.map((item) => {
        const isActive = item.key === activeKey;
        return (
          <TouchableOpacity
            key={item.key}
            activeOpacity={0.85}
            onPress={() => onSelect(item.key)}
            style={[styles.stripThumbWrap, isActive && styles.stripThumbActive]}
          >
            <LinearGradient colors={item.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.stripThumbGrad}>
              <Text style={styles.stripThumbEmoji}>{item.icon}</Text>
              <Text style={styles.stripThumbTitle} numberOfLines={2}>{item.shortTitle}</Text>
            </LinearGradient>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );
}

export function LuxuryCountdownBar({ days, hours, mins, secs, label = 'CountDown', accent = '#FDE047' }) {
  return (
    <View style={styles.countdownRow}>
      <Text style={styles.countdownLabel}>{label}</Text>
      {[
        { val: days, unit: 'Days' },
        { val: hours, unit: ':' },
        { val: mins, unit: ':' },
        { val: secs, unit: '' },
      ].map((b, i) => (
        <React.Fragment key={i}>
          <View style={[styles.countdownBox, { borderColor: accent }]}>
            <Text style={[styles.countdownVal, { color: accent }]}>{b.val}</Text>
          </View>
          {b.unit ? <Text style={styles.countdownUnit}>{b.unit}</Text> : null}
        </React.Fragment>
      ))}
    </View>
  );
}

export function LiveTickerBar({ messages = [], borderColor = 'rgba(253, 224, 71, 0.45)' }) {
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    if (!messages.length) return undefined;
    const t = setInterval(() => setIdx((p) => (p + 1) % messages.length), 3200);
    return () => clearInterval(t);
  }, [messages.length]);

  if (!messages.length) return null;
  return (
    <View style={[styles.tickerWrap, { borderColor }]}>
      <MaterialCommunityIcons name="bullhorn-variant" size={14} color="#FDE047" />
      <Text style={styles.tickerText} numberOfLines={1}>{messages[idx]}</Text>
    </View>
  );
}

export function EventFloatingActions({ onOpenRules, onOpenCheckIn, shareTitle = 'Yaro Live Event' }) {
  const handleShare = async () => {
    try {
      await Share.share({
        message: `Join ${shareTitle} on Yaro Voice Chat and win exclusive Coins, Frames & Vehicles! https://yaroapp.in/download`,
      });
    } catch (_) {}
  };

  return (
    <View style={styles.floatingRightActions}>
      <TouchableOpacity onPress={onOpenRules} style={styles.roundActionBtn} activeOpacity={0.8}>
        <Text style={styles.roundActionText}>?</Text>
      </TouchableOpacity>
      {onOpenCheckIn ? (
        <TouchableOpacity onPress={onOpenCheckIn} style={[styles.roundActionBtn, styles.checkInActionBtn]} activeOpacity={0.8}>
          <MaterialCommunityIcons name="calendar-check" size={16} color="#FEF08A" />
        </TouchableOpacity>
      ) : null}
      <TouchableOpacity onPress={handleShare} style={styles.roundActionBtn} activeOpacity={0.8}>
        <Icon name="arrow-redo" size={15} color="#FFF" />
      </TouchableOpacity>
    </View>
  );
}

export function EventRulesModal({ visible, onClose, title = 'Event Rules', rules = [] }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <LinearGradient colors={['#1E1B4B', '#311042', '#0F172A']} style={styles.rulesCard}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>📜 {title}</Text>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Icon name="close" size={20} color="#FDE047" />
            </TouchableOpacity>
          </View>
          <ScrollView style={{ maxHeight: 320 }} showsVerticalScrollIndicator={false}>
            {rules.map((r, i) => (
              <View key={i} style={styles.ruleRow}>
                <Text style={styles.ruleNum}>{i + 1}.</Text>
                <Text style={styles.ruleBody}>{r}</Text>
              </View>
            ))}
          </ScrollView>
          <TouchableOpacity onPress={onClose} style={{ marginTop: 14 }}>
            <LinearGradient colors={['#F59E0B', '#D97706']} style={styles.goldCtaBtn}>
              <Text style={styles.goldCtaText}>Got It</Text>
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </Modal>
  );
}

const CHECKIN_DAYS = [
  { day: 1, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Royal Crest (1d)', epicIcon: '💠' },
  { day: 2, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Golden Duck Car (1d)', epicIcon: '🚕' },
  { day: 3, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Aurora Halo + Luck Box', epicIcon: '🎁' },
  { day: 4, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Blue Supercar (2d)', epicIcon: '🏎️' },
  { day: 5, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Mystery Box + Luck Box', epicIcon: '🎁' },
  { day: 6, freeReward: 'Emerald Halo (1d)', freeIcon: '🌿', epicReward: 'Royal Frame (2d)', epicIcon: '🖼️' },
];

export function CheckInRewardsModal({ visible, onClose, themeTitle = 'Check-In Rewards' }) {
  const [claimedDays, setClaimedDays] = useState([]);

  useEffect(() => {
    if (!visible) return;
    AsyncStorage.getItem('yaroEventCheckInDays:v1')
      .then((raw) => {
        if (raw) setClaimedDays(JSON.parse(raw));
      })
      .catch(() => {});
  }, [visible]);

  const handleReceive = async () => {
    const nextDay = Math.min(6, claimedDays.length + 1);
    if (claimedDays.includes(nextDay)) {
      AlertService.show('Already Claimed', 'You have completed all 6 check-in days for this cycle!', 'info');
      return;
    }
    const updated = [...claimedDays, nextDay];
    setClaimedDays(updated);
    await AsyncStorage.setItem('yaroEventCheckInDays:v1', JSON.stringify(updated)).catch(() => {});
    const item = CHECKIN_DAYS[nextDay - 1];
    AlertService.show(
      'Check-In Claimed!',
      `Day ${nextDay} reward claimed: ${item.freeReward}! Send 2,000💎 event gifts to also unlock ${item.epicReward}.`,
      'success',
    );
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.modalBackdrop}>
        <LinearGradient colors={['#09152E', '#11224D', '#070F24']} style={styles.checkInCard}>
          <TouchableOpacity onPress={onClose} style={styles.checkInCloseBtn}>
            <Icon name="close" size={20} color="#FDE047" />
          </TouchableOpacity>

          <View style={styles.checkInHeader}>
            <Text style={styles.checkInMascot}>🤖👑</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.checkInTitle}>{themeTitle}</Text>
              <Text style={styles.checkInSub}>Send event gifts and earn huge rewards 💎</Text>
            </View>
          </View>

          <View style={styles.checkInColHeader}>
            <Text style={styles.checkInColFree}>Free</Text>
            <Text style={styles.checkInStar}>⭐</Text>
            <View style={styles.checkInColEpicWrap}>
              <Text style={styles.checkInColEpic}>Epic</Text>
              <Text style={styles.checkInUnlockHint}>Send 2000💎 to Unlock</Text>
            </View>
          </View>

          <ScrollView style={{ maxHeight: 330 }} showsVerticalScrollIndicator={false}>
            {CHECKIN_DAYS.map((row) => {
              const isClaimed = claimedDays.includes(row.day);
              return (
                <View key={row.day} style={styles.checkInRow}>
                  <View style={[styles.checkInSlot, isClaimed && styles.checkInSlotClaimed]}>
                    <Text style={styles.checkInSlotIcon}>{row.freeIcon}</Text>
                    <Text style={styles.checkInSlotLabel} numberOfLines={1}>{row.freeReward}</Text>
                  </View>

                  <View style={[styles.dayBadge, isClaimed && styles.dayBadgeClaimed]}>
                    <Text style={styles.dayBadgeText}>{row.day}</Text>
                  </View>

                  <View style={[styles.checkInSlot, styles.checkInSlotEpic]}>
                    <Text style={styles.checkInSlotIcon}>{row.epicIcon}</Text>
                    <Text style={styles.checkInSlotLabel} numberOfLines={1}>{row.epicReward}</Text>
                    <Text style={styles.lockBadge}>🔒</Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>

          <TouchableOpacity onPress={handleReceive} style={{ marginTop: 14 }} activeOpacity={0.85}>
            <LinearGradient colors={['#FDE047', '#F59E0B', '#D97706']} style={styles.goldCtaBtn}>
              <Text style={styles.goldCtaText}>
                {claimedDays.length >= 6 ? 'All 6 Days Claimed ✓' : `Receive Day ${claimedDays.length + 1}`}
              </Text>
            </LinearGradient>
          </TouchableOpacity>
        </LinearGradient>
      </View>
    </Modal>
  );
}

export function EventFooterDisclaimer() {
  return (
    <Text style={styles.disclaimer}>
      This activity is not affiliated with Google. All rights reserved by this app.
    </Text>
  );
}

const styles = StyleSheet.create({
  stripWrap: { maxHeight: 62, marginBottom: 4 },
  stripContent: { paddingHorizontal: 12, gap: 8, alignItems: 'center' },
  stripThumbWrap: {
    width: 82,
    height: 52,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  stripThumbActive: {
    borderColor: '#FDE047',
    borderWidth: 2,
    transform: [{ scale: 1.04 }],
  },
  stripThumbGrad: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  stripThumbEmoji: { fontSize: 15, marginBottom: 1 },
  stripThumbTitle: {
    color: '#FFF',
    fontSize: 9.5,
    fontWeight: '800',
    textAlign: 'center',
    lineHeight: 11,
  },
  countdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginVertical: 8,
  },
  countdownLabel: { color: '#FDE68A', fontSize: 12, fontWeight: '700', marginRight: 2 },
  countdownBox: {
    backgroundColor: 'rgba(15, 23, 42, 0.85)',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  countdownVal: { fontSize: 12, fontWeight: '900' },
  countdownUnit: { color: '#FDE68A', fontSize: 11, fontWeight: '800' },
  tickerWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(0,0,0,0.42)',
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginHorizontal: 14,
    marginVertical: 6,
  },
  tickerText: { color: '#FEF08A', fontSize: 11.5, fontWeight: '700', flex: 1 },
  floatingRightActions: {
    position: 'absolute',
    right: 12,
    top: 116,
    gap: 8,
    zIndex: 20,
  },
  roundActionBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInActionBtn: {
    backgroundColor: 'rgba(180, 83, 9, 0.88)',
  },
  roundActionText: { color: '#FFF', fontSize: 15, fontWeight: '900' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 18,
  },
  rulesCard: {
    width: '100%',
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: 'rgba(253, 224, 71, 0.55)',
    padding: 18,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  modalTitle: { color: '#FDE047', fontSize: 17, fontWeight: '900' },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ruleRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  ruleNum: { color: '#FDE047', fontWeight: '900', fontSize: 13 },
  ruleBody: { color: '#E2E8F0', fontSize: 12.5, lineHeight: 18, flex: 1 },
  goldCtaBtn: {
    borderRadius: 999,
    paddingVertical: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goldCtaText: { color: '#451A03', fontSize: 14, fontWeight: '900' },
  checkInCard: {
    width: '100%',
    borderRadius: 22,
    borderWidth: 2,
    borderColor: '#F59E0B',
    padding: 16,
  },
  checkInCloseBtn: {
    position: 'absolute',
    right: 12,
    top: 12,
    zIndex: 5,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkInHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 12,
    paddingRight: 28,
  },
  checkInMascot: { fontSize: 34 },
  checkInTitle: { color: '#FDE047', fontSize: 20, fontWeight: '900' },
  checkInSub: { color: '#CBD5E1', fontSize: 11.5, marginTop: 2 },
  checkInColHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(30, 58, 138, 0.55)',
    borderRadius: 12,
    paddingVertical: 8,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  checkInColFree: { flex: 1, color: '#FFF', fontWeight: '800', textAlign: 'center', fontSize: 13 },
  checkInStar: { fontSize: 16, marginHorizontal: 10 },
  checkInColEpicWrap: { flex: 1, alignItems: 'center' },
  checkInColEpic: { color: '#FDE047', fontWeight: '900', fontSize: 13 },
  checkInUnlockHint: {
    color: '#FEF08A',
    fontSize: 9.5,
    backgroundColor: 'rgba(245, 158, 11, 0.25)',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginTop: 2,
  },
  checkInRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  checkInSlot: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
    borderRadius: 12,
    padding: 8,
    alignItems: 'center',
  },
  checkInSlotClaimed: { borderColor: '#22C55E', backgroundColor: 'rgba(20, 83, 45, 0.45)' },
  checkInSlotEpic: { borderColor: 'rgba(245, 158, 11, 0.45)' },
  checkInSlotIcon: { fontSize: 22 },
  checkInSlotLabel: { color: '#E2E8F0', fontSize: 10, fontWeight: '700', marginTop: 3 },
  lockBadge: { position: 'absolute', right: 5, top: 4, fontSize: 11 },
  dayBadge: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: '#1E293B',
    borderWidth: 1.5,
    borderColor: '#F59E0B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBadgeClaimed: { backgroundColor: '#16A34A', borderColor: '#86EFAC' },
  dayBadgeText: { color: '#FDE047', fontSize: 11, fontWeight: '900' },
  disclaimer: {
    color: 'rgba(255,255,255,0.45)',
    fontSize: 10.5,
    textAlign: 'center',
    marginTop: 18,
    marginBottom: 8,
    paddingHorizontal: 16,
  },
});
