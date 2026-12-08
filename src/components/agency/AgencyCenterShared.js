import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, { Circle } from 'react-native-svg';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { formatCompactBalance } from '../../utils/numberUtil';

export const BEANS_ICON = require('../../assets/icons/beans.png');
export const DEFAULT_AGENCY_AVATAR = require('../../assets/avatars/female_default.webp');

export const COMMISSION_STEPS = [
  { percent: 2, threshold: 0, label: '0' },
  { percent: 4, threshold: 5000000, label: '5M' },
  { percent: 6, threshold: 10000000, label: '10M' },
  { percent: 8, threshold: 50000000, label: '50M' },
  { percent: 10, threshold: 100000000, label: '100M' },
  { percent: 12, threshold: 300000000, label: '300M' },
];

export const GIFT_BONUS_STEPS = [
  { percent: 0, threshold: 0, label: '0' },
  { percent: 5, threshold: 100000, label: '100K' },
  { percent: 10, threshold: 1000000, label: '1M' },
  { percent: 15, threshold: 3000000, label: '3M' },
];

export const formatCompactBeans = (value) => {
  const n = Number(value || 0);
  if (n >= 1000000) {
    const m = n / 1000000;
    return `${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (n >= 1000) {
    const k = n / 1000;
    return `${Number.isInteger(k) ? k : k.toFixed(1)}K`;
  }
  return String(Math.round(n));
};

export const getMonthMetadata = (year, month) => {
  const y = Number(year);
  const m = Number(month);
  const mm = String(m).padStart(2, '0');
  const lastDay = new Date(y, m, 0).getDate();
  const ddLast = String(lastDay).padStart(2, '0');

  const now = new Date();
  const isCurrentMonth = now.getFullYear() === y && now.getMonth() + 1 === m;
  const maxDay = isCurrentMonth ? Math.min(now.getDate(), lastDay) : lastDay;
  const recentDays = [];
  for (let d = maxDay; d >= Math.max(1, maxDay - 2); d--) {
    recentDays.push(`${mm}/${String(d).padStart(2, '0')}`);
  }

  return {
    yearMonthLabel: `${y}/${mm}`,
    rangeLabel: `${mm}/01 - ${mm}/${ddLast}`,
    recentDays,
  };
};

export const CircularRateRing = ({
  percent = 2,
  maxPercent = 12,
  color = '#10B981',
  trackColor = '#E2E8F0',
  size = 48,
}) => {
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const normalized = Math.max(0.06, Math.min(1, Number(percent || 0) / Math.max(1, maxPercent)));
  const strokeDashoffset = circumference * (1 - normalized);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ transform: [{ rotate: '135deg' }] }}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference * 0.78} ${circumference}`}
          strokeLinecap="round"
        />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference * 0.78 * normalized} ${circumference}`}
          strokeLinecap="round"
        />
      </Svg>
      <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={styles.ringPercentText}>
            {percent}
            <Text style={styles.ringPercentSymbol}>%</Text>
          </Text>
        </View>
      </View>
    </View>
  );
};

export const SelectDateModal = ({
  visible,
  year,
  month,
  onClose,
  onConfirm,
}) => {
  const currentYear = new Date().getFullYear();
  const years = [currentYear - 1, currentYear, currentYear + 1];
  const months = Array.from({ length: 12 }, (_, idx) => idx + 1);

  const [draftYear, setDraftYear] = useState(year || currentYear);
  const [draftMonth, setDraftMonth] = useState(month || new Date().getMonth() + 1);

  useEffect(() => {
    if (visible) {
      setDraftYear(year || currentYear);
      setDraftMonth(month || new Date().getMonth() + 1);
    }
  }, [visible, year, month, currentYear]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.sheetBackdrop} activeOpacity={1} onPress={onClose}>
        <TouchableOpacity activeOpacity={1} style={styles.dateSheet}>
          <View style={styles.dateSheetHeader}>
            <TouchableOpacity onPress={onClose} style={styles.dateHeaderAction}>
              <Text style={styles.dateCancelText}>Cancel</Text>
            </TouchableOpacity>
            <Text style={styles.dateTitleText}>Select Date</Text>
            <TouchableOpacity
              onPress={() => onConfirm(draftYear, draftMonth)}
              style={styles.dateHeaderAction}
            >
              <Text style={styles.dateConfirmText}>Confirm</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.dateColumnsRow}>
            <View style={styles.dateActiveBand} pointerEvents="none" />

            <ScrollView
              style={styles.dateColumn}
              contentContainerStyle={styles.dateColumnContent}
              showsVerticalScrollIndicator={false}
            >
              {years.map((y) => {
                const selected = draftYear === y;
                return (
                  <TouchableOpacity
                    key={y}
                    style={styles.dateOptionRow}
                    onPress={() => setDraftYear(y)}
                  >
                    <Text style={[styles.dateOptionText, selected && styles.dateOptionTextActive]}>
                      {y}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <ScrollView
              style={styles.dateColumn}
              contentContainerStyle={styles.dateColumnContent}
              showsVerticalScrollIndicator={false}
            >
              {months.map((m) => {
                const selected = draftMonth === m;
                return (
                  <TouchableOpacity
                    key={m}
                    style={styles.dateOptionRow}
                    onPress={() => setDraftMonth(m)}
                  >
                    <Text style={[styles.dateOptionText, selected && styles.dateOptionTextActive]}>
                      {String(m).padStart(2, '0')}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </TouchableOpacity>
    </Modal>
  );
};

export const RateTierModal = ({
  visible,
  variant = 'commission', // 'commission' | 'giftBonus'
  currentPercent,
  currentVolume = 0,
  onClose,
}) => {
  const isCommission = variant === 'commission';
  const steps = isCommission ? COMMISSION_STEPS : GIFT_BONUS_STEPS;
  const accentColor = isCommission ? '#10B981' : '#3B82F6';
  const rateHighlightColor = isCommission ? '#F59E0B' : '#3B82F6';
  const titlePrefix = isCommission ? 'Current Commission Rate:' : 'Current Gift Bonus Rate:';

  let activeIndex = 0;
  steps.forEach((step, idx) => {
    if (Number(currentVolume || 0) >= step.threshold || Number(currentPercent || 0) >= step.percent) {
      activeIndex = idx;
    }
  });
  const displayPercent = steps[activeIndex]?.percent ?? currentPercent ?? (isCommission ? 2 : 0);
  const nextStep = steps[Math.min(activeIndex + 1, steps.length - 1)];
  const remaining = Math.max(0, nextStep.threshold - Number(currentVolume || 0));

  const now = new Date();
  const endMmDd = `${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`;
  const startDate = new Date(now.getTime() - (isCommission ? 29 : 6) * 86400000);
  const startMmDd = `${String(startDate.getMonth() + 1).padStart(2, '0')}/${String(startDate.getDate()).padStart(2, '0')}`;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.centerModalOverlay}>
        <View style={styles.rateModalCard}>
          <Text style={styles.rateModalTitle}>
            {titlePrefix}{' '}
            <Text style={{ color: rateHighlightColor }}>{displayPercent}%</Text>
          </Text>

          {/* Stepper Track */}
          <View style={styles.stepperWrap}>
            <View style={styles.stepTopRow}>
              {steps.map((s) => (
                <Text key={s.percent} style={styles.stepPercentLabel}>
                  {s.percent}%
                </Text>
              ))}
            </View>

            <View style={styles.stepTrackRow}>
              <View style={styles.stepTrackBg} />
              <View
                style={[
                  styles.stepTrackFill,
                  {
                    backgroundColor: accentColor,
                    width: `${(activeIndex / Math.max(1, steps.length - 1)) * 100}%`,
                  },
                ]}
              />
              {steps.map((s, idx) => {
                const reached = idx <= activeIndex;
                return (
                  <View
                    key={s.percent}
                    style={[
                      styles.stepDot,
                      reached && { backgroundColor: accentColor, width: 12, height: 12, borderRadius: 6 },
                    ]}
                  />
                );
              })}
            </View>

            <View style={styles.stepBottomRow}>
              {steps.map((s) => (
                <View key={s.percent} style={styles.stepBeanItem}>
                  <Image source={BEANS_ICON} style={styles.tinyBeanIcon} resizeMode="contain" />
                  <Text style={styles.stepThresholdLabel}>{s.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Summary Box */}
          <View style={styles.rateSummaryBox}>
            <View style={styles.rateSummaryLine}>
              <Text style={styles.rateSummaryText}>
                {isCommission
                  ? `Earnings in the past 30days (${startMmDd} - ${endMmDd})`
                  : `Gift income in the past 7 days: (${startMmDd} - ${endMmDd})`}
              </Text>
              <View style={styles.inlineBeanRow}>
                <Image source={BEANS_ICON} style={styles.smallBeanIcon} resizeMode="contain" />
                <Text style={styles.rateSummaryBold}>{formatCompactBalance(currentVolume || 0)}</Text>
              </View>
            </View>
            <View style={[styles.rateSummaryLine, { marginTop: 6 }]}>
              <Text style={styles.rateSummaryText}>
                Need{' '}
              </Text>
              <Image source={BEANS_ICON} style={styles.smallBeanIcon} resizeMode="contain" />
              <Text style={styles.rateSummaryText}>
                {' '}
                <Text style={styles.rateSummaryBold}>{formatCompactBalance(remaining)}</Text> to progress to the next level{' '}
                <Text style={{ color: rateHighlightColor, fontWeight: '700' }}>{nextStep.percent}%</Text>
              </Text>
            </View>
          </View>
        </View>

        <TouchableOpacity style={styles.floatingCloseCircle} onPress={onClose} activeOpacity={0.8}>
          <Icon name="close" size={22} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

export const EmptyPeacockState = ({ label = 'No data yet.' }) => (
  <View style={styles.emptyPeacockWrap}>
    <View style={styles.emptyEmblemRing}>
      <MaterialCommunityIcons name="bird" size={44} color="#0F766E" />
    </View>
    <Text style={styles.emptyPeacockText}>{label}</Text>
  </View>
);

export const GreenIncomeBannerCard = ({
  totalIncome = 0,
  dateRangeLabel,
  onPressDateRange,
  children,
}) => (
  <LinearGradient
    colors={['#0B7D3E', '#076331', '#044D25']}
    start={{ x: 0.1, y: 0 }}
    end={{ x: 0.9, y: 1 }}
    style={styles.greenBannerCard}
  >
    {/* Subtle decorative golden sheen along bottom border */}
    <LinearGradient
      colors={['rgba(250,204,21,0)', 'rgba(250,204,21,0.18)', 'rgba(217,119,6,0.34)']}
      style={styles.greenBannerBottomGlow}
      pointerEvents="none"
    />

    <Text style={styles.greenBannerTitle}>Total Income</Text>
    <View style={styles.greenBannerValueRow}>
      <Image source={BEANS_ICON} style={styles.bannerBeanIcon} resizeMode="contain" />
      <Text style={styles.greenBannerAmount}>{formatCompactBalance(totalIncome || 0)}</Text>
    </View>

    <TouchableOpacity
      style={styles.greenDateRangePill}
      onPress={onPressDateRange}
      activeOpacity={0.8}
    >
      <Text style={styles.greenDateRangeText}>{dateRangeLabel}</Text>
      <Icon name="caret-down" size={11} color="#E2FBE9" style={{ marginLeft: 4 }} />
    </TouchableOpacity>

    <View style={{ width: '100%', marginTop: 16 }}>{children}</View>
  </LinearGradient>
);

const styles = StyleSheet.create({
  ringPercentText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#0F172A',
  },
  ringPercentSymbol: {
    fontSize: 9,
    fontWeight: '700',
    color: '#334155',
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  dateSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 24,
  },
  dateSheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  dateHeaderAction: {
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  dateCancelText: {
    fontSize: 15,
    color: '#64748B',
    fontWeight: '500',
  },
  dateTitleText: {
    fontSize: 16,
    color: '#0F172A',
    fontWeight: '700',
  },
  dateConfirmText: {
    fontSize: 15,
    color: '#10B981',
    fontWeight: '700',
  },
  dateColumnsRow: {
    flexDirection: 'row',
    height: 196,
    position: 'relative',
    paddingHorizontal: 24,
  },
  dateActiveBand: {
    position: 'absolute',
    left: 16,
    right: 16,
    top: 76,
    height: 44,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  dateColumn: {
    flex: 1,
  },
  dateColumnContent: {
    paddingVertical: 76,
  },
  dateOptionRow: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateOptionText: {
    fontSize: 16,
    color: '#94A3B8',
    fontWeight: '500',
  },
  dateOptionTextActive: {
    fontSize: 18,
    color: '#0F172A',
    fontWeight: '700',
  },
  centerModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  rateModalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
  },
  rateModalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: '#0F172A',
    marginBottom: 18,
  },
  stepperWrap: {
    marginBottom: 18,
  },
  stepTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  stepPercentLabel: {
    fontSize: 11.5,
    color: '#334155',
    fontWeight: '600',
  },
  stepTrackRow: {
    height: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    position: 'relative',
  },
  stepTrackBg: {
    position: 'absolute',
    left: 4,
    right: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#E2E8F0',
  },
  stepTrackFill: {
    position: 'absolute',
    left: 4,
    height: 4,
    borderRadius: 2,
  },
  stepDot: {
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: '#CBD5E1',
    zIndex: 2,
  },
  stepBottomRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  stepBeanItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  tinyBeanIcon: {
    width: 12,
    height: 12,
  },
  smallBeanIcon: {
    width: 14,
    height: 14,
    marginRight: 3,
  },
  stepThresholdLabel: {
    fontSize: 10,
    color: '#334155',
    fontWeight: '600',
  },
  rateSummaryBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
  },
  rateSummaryLine: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  rateSummaryText: {
    fontSize: 12.5,
    color: '#334155',
    lineHeight: 19,
  },
  inlineBeanRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 4,
  },
  rateSummaryBold: {
    fontWeight: '800',
    color: '#0F172A',
  },
  floatingCloseCircle: {
    marginTop: 18,
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.25)',
  },
  emptyPeacockWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
  },
  emptyEmblemRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 3,
    borderColor: '#D97706',
    backgroundColor: '#FEF3C7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyPeacockText: {
    fontSize: 13.5,
    color: '#475569',
    fontWeight: '500',
  },
  greenBannerCard: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingTop: 16,
    paddingBottom: 14,
    alignItems: 'center',
    overflow: 'hidden',
    elevation: 4,
  },
  greenBannerBottomGlow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 46,
  },
  greenBannerTitle: {
    fontSize: 14,
    color: '#ECFDF5',
    fontWeight: '600',
    marginBottom: 6,
  },
  greenBannerValueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  bannerBeanIcon: {
    width: 28,
    height: 28,
    marginRight: 8,
  },
  greenBannerAmount: {
    fontSize: 30,
    fontWeight: '800',
    color: '#FEF9C3',
    letterSpacing: 0.4,
  },
  greenDateRangePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 999,
  },
  greenDateRangeText: {
    fontSize: 12,
    color: '#ECFDF5',
    fontWeight: '600',
  },
});
