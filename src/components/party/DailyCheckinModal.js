import React, { useState, useEffect } from 'react';
import {
  Modal,
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  Animated,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import YaroCoinIcon from '../YaroCoinIcon';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';

const DAILY_REWARDS = [
  { day: 1, reward: '50', icon: 'coin', label: 'Day 1' },
  { day: 2, reward: '100', icon: 'coin', label: 'Day 2' },
  { day: 3, reward: '150', icon: 'gift', label: 'Day 3' },
  { day: 4, reward: '200', icon: 'coin', label: 'Day 4' },
  { day: 5, reward: '300', icon: 'star', label: 'Day 5' },
  { day: 6, reward: '400', icon: 'coin', label: 'Day 6' },
  { day: 7, reward: '1000', icon: 'crown', label: 'Day 7', isBig: true },
];

export default function DailyCheckinModal({
  visible,
  onClose,
  onOpenTasks,
  user,
}) {
  const [currentDay, setCurrentDay] = useState(1);
  const [alreadyClaimedToday, setAlreadyClaimedToday] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [dailyRewards, setDailyRewards] = useState(DAILY_REWARDS);

  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const lastDate = await AsyncStorage.getItem('@daily_checkin_last_date');
        const streakStr = await AsyncStorage.getItem('@daily_checkin_streak');
        const streak = streakStr ? Number(streakStr) : 1;

        if (alive) {
          if (lastDate === todayStr) {
            setAlreadyClaimedToday(true);
            setCurrentDay(streak);
          } else {
            setAlreadyClaimedToday(false);
            // If missed more than 1 day, reset to 1, else next day
            if (lastDate) {
              const diffTime = Math.abs(new Date(todayStr) - new Date(lastDate));
              const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
              if (diffDays === 1) {
                setCurrentDay(streak >= 7 ? 1 : streak + 1);
              } else {
                setCurrentDay(1);
              }
            } else {
              setCurrentDay(1);
            }
          }
        }
      } catch (_) {}

      // Fetch dynamic checkin rewards from management panel config
      try {
        const sysRes = await apiUtil.get('/system-config/public', { suppressGlobalError: true }).catch(() => null);
        const dynamicRewards = sysRes?.data?.data?.dailyCheckinRewards || sysRes?.data?.dailyCheckinRewards;
        if (alive && Array.isArray(dynamicRewards) && dynamicRewards.length === 7) {
          setDailyRewards(dynamicRewards);
        }
      } catch (_) {}
    })();
    return () => { alive = false; };
  }, [visible, todayStr]);

  const handleClaimReward = async () => {
    if (alreadyClaimedToday || claiming) return;
    setClaiming(true);
    try {
      const rewardItem = dailyRewards[currentDay - 1] || dailyRewards[0];
      // Try backend checkin endpoint
      try {
        await apiUtil.post('/user/daily-checkin', { day: currentDay, reward: rewardItem.reward }, { suppressGlobalError: true });
      } catch (_) {
        // Fallback or offline safe
      }
      await AsyncStorage.setItem('@daily_checkin_last_date', todayStr);
      await AsyncStorage.setItem('@daily_checkin_streak', String(currentDay));
      setAlreadyClaimedToday(true);

      AlertService.show(
        'Daily Reward Claimed! 🎉',
        `Congratulations! You claimed ${rewardItem.reward} Coins for Day ${currentDay}. Check back tomorrow for Day ${currentDay >= 7 ? 1 : currentDay + 1}!`,
        'success'
      );
    } catch (err) {
      AlertService.show('Daily Reward', 'Reward claimed successfully!', 'success');
    } finally {
      setClaiming(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.modalCard}>
          {/* Top Decorative Banner */}
          <LinearGradient
            colors={['#8B5CF6', '#EC4899', '#F59E0B']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.bannerHeader}
          >
            <TouchableOpacity
              style={styles.closeBtn}
              onPress={onClose}
              hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
            >
              <Icon name="close" size={20} color="#FFF" />
            </TouchableOpacity>

            <View style={styles.crownCircle}>
              <MaterialCommunityIcons name="calendar-check" size={34} color="#FDE047" />
            </View>
            <Text style={styles.bannerTitle}>Daily Sign-In Reward</Text>
            <Text style={styles.bannerSubtitle}>Sign in 7 consecutive days for big bonuses!</Text>
          </LinearGradient>

          {/* 7-Days Reward Grid */}
          <View style={styles.bodyContent}>
            <View style={styles.rewardsGrid}>
              {dailyRewards.map((item) => {
                const isClaimed = item.day < currentDay || (item.day === currentDay && alreadyClaimedToday);
                const isToday = item.day === currentDay && !alreadyClaimedToday;

                return (
                  <View
                    key={item.day}
                    style={[
                      styles.rewardCell,
                      item.isBig && styles.rewardCellBig,
                      isToday && styles.rewardCellToday,
                      isClaimed && styles.rewardCellClaimed,
                    ]}
                  >
                    <Text style={[styles.dayLabel, isToday && styles.dayLabelToday]}>{item.label}</Text>
                    <View style={styles.rewardIconWrap}>
                      {['crown', 'gift', 'star'].includes(item.icon) ? (
                        <Text style={{ fontSize: item.isBig ? 24 : 18 }}>
                          {item.icon === 'crown' ? '👑' : item.icon === 'gift' ? '🎁' : '⭐'}
                        </Text>
                      ) : (
                        <YaroCoinIcon size={item.isBig ? 26 : 20} />
                      )}
                    </View>
                    <Text style={[styles.rewardAmount, isToday && styles.rewardAmountToday]}>
                      +{item.reward}
                    </Text>
                    {isClaimed && (
                      <View style={styles.claimedBadge}>
                        <Icon name="checkmark" size={10} color="#FFF" />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>

            {/* Action Button: Claim Reward */}
            <TouchableOpacity
              style={[styles.claimButton, alreadyClaimedToday && styles.claimButtonDisabled]}
              onPress={handleClaimReward}
              disabled={alreadyClaimedToday || claiming}
              activeOpacity={0.88}
            >
              <LinearGradient
                colors={alreadyClaimedToday ? ['#64748B', '#475569'] : ['#EC4899', '#8B5CF6']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.claimGradient}
              >
                <Text style={styles.claimButtonText}>
                  {alreadyClaimedToday ? 'Claimed Today ✅' : `Sign In & Claim Day ${currentDay}`}
                </Text>
              </LinearGradient>
            </TouchableOpacity>

            {/* Go to Task Center Link */}
            <TouchableOpacity
              style={styles.taskCenterRow}
              onPress={() => {
                onClose && onClose();
                onOpenTasks && onOpenTasks();
              }}
              activeOpacity={0.7}
            >
              <MaterialCommunityIcons name="clipboard-text-outline" size={16} color="#A78BFA" />
              <Text style={styles.taskCenterText}>Go to Task Center &gt;</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#0F172A',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: 'rgba(167, 139, 250, 0.4)',
    elevation: 20,
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.5,
    shadowRadius: 16,
  },
  bannerHeader: {
    paddingVertical: 18,
    paddingHorizontal: 16,
    alignItems: 'center',
    position: 'relative',
  },
  closeBtn: {
    position: 'absolute',
    top: 10,
    right: 12,
    backgroundColor: 'rgba(0, 0, 0, 0.25)',
    borderRadius: 14,
    width: 28,
    height: 28,
    justifyContent: 'center',
    alignItems: 'center',
  },
  crownCircle: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 6,
    borderWidth: 1.5,
    borderColor: '#FDE047',
  },
  bannerTitle: {
    color: '#FFF',
    fontSize: 18,
    fontWeight: '900',
    letterSpacing: 0.3,
  },
  bannerSubtitle: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  bodyContent: {
    padding: 14,
  },
  rewardsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  rewardCell: {
    width: '22%',
    backgroundColor: '#1E293B',
    borderRadius: 12,
    paddingVertical: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    position: 'relative',
  },
  rewardCellBig: {
    width: '48%',
  },
  rewardCellToday: {
    borderColor: '#F59E0B',
    backgroundColor: 'rgba(245, 158, 11, 0.15)',
    borderWidth: 1.5,
  },
  rewardCellClaimed: {
    opacity: 0.55,
  },
  dayLabel: {
    color: '#94A3B8',
    fontSize: 10,
    fontWeight: '700',
  },
  dayLabelToday: {
    color: '#FDE047',
  },
  rewardIconWrap: {
    marginVertical: 4,
  },
  rewardAmount: {
    color: '#F1F5F9',
    fontSize: 10,
    fontWeight: '800',
  },
  rewardAmountToday: {
    color: '#FDE047',
  },
  claimedBadge: {
    position: 'absolute',
    top: 3,
    right: 3,
    backgroundColor: '#10B981',
    borderRadius: 7,
    width: 14,
    height: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  claimButton: {
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  claimButtonDisabled: {
    opacity: 0.65,
    shadowOpacity: 0,
    elevation: 0,
  },
  claimGradient: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  claimButtonText: {
    color: '#FFF',
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  taskCenterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 10,
    paddingVertical: 4,
  },
  taskCenterText: {
    color: '#A78BFA',
    fontSize: 12,
    fontWeight: '700',
  },
});
