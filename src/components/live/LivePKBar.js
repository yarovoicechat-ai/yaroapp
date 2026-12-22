import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  Image,
  TouchableOpacity,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar } from '../../utils/avatarUtil';

export function LivePKSeatsRow({
  isPKActive = true,
  leftContributors = [],
  rightContributors = [],
  onPressLeftSeat,
  onPressRightSeat,
}) {
  if (!isPKActive) return null;

  const defaultLeft = [
    { id: 'l1', seat: 1, avatar: null },
    { id: 'l2', seat: 2, avatar: null },
    { id: 'l3', seat: 3, avatar: null },
  ];
  const defaultRight = [
    { id: 'r1', seat: 1, avatar: null },
    { id: 'r2', seat: 2, avatar: null },
    { id: 'r3', seat: 3, avatar: null },
  ];

  const leftSeats = leftContributors.length > 0 ? leftContributors : defaultLeft;
  const rightSeats = rightContributors.length > 0 ? rightContributors : defaultRight;

  return (
    <View style={styles.seatsBarContainer}>
      <View style={styles.seatsRow}>
        {leftSeats.slice(0, 3).map((item, idx) => (
          <TouchableOpacity
            key={item.id || idx}
            activeOpacity={0.8}
            onPress={() => onPressLeftSeat && onPressLeftSeat(item)}
            style={styles.seatCircle}
          >
            {item.avatar ? (
              <Image source={getUserAvatar(item)} style={styles.seatCircleAvatar} />
            ) : (
              <MaterialCommunityIcons name="sofa-single" size={16} color="#E2E8F0" />
            )}
          </TouchableOpacity>
        ))}
      </View>

      <LinearGradient
        colors={['#7C3AED', '#C026D3', '#EC4899']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.validPkPill}
      >
        <Text style={styles.validPkText}>valid PK &gt;=500 💎</Text>
      </LinearGradient>

      <View style={styles.seatsRow}>
        {rightSeats.slice(0, 3).map((item, idx) => (
          <TouchableOpacity
            key={item.id || idx}
            activeOpacity={0.8}
            onPress={() => onPressRightSeat && onPressRightSeat(item)}
            style={styles.seatCircle}
          >
            {item.avatar ? (
              <Image source={getUserAvatar(item)} style={styles.seatCircleAvatar} />
            ) : (
              <MaterialCommunityIcons name="sofa-single" size={16} color="#E2E8F0" />
            )}
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

export default function LivePKBar({
  isPKActive = true,
  leftScore = 0,
  rightScore = 0,
  timeLeft = '05:00',
  hideTimer = false,
}) {
  if (!isPKActive) return null;

  const total = leftScore + rightScore;
  const leftPercent = total > 0
    ? Math.max(15, Math.min(85, Math.round((leftScore / total) * 100)))
    : 50;
  const rightPercent = 100 - leftPercent;

  return (
    <View style={styles.container}>
      {/* Full-width Blue (Left) vs Pink (Right) Score Progress Bar */}
      <View style={styles.barTrack}>
        <LinearGradient
          colors={['#00B4FF', '#0EA5E9', '#38BDF8']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.barLeft, { width: `${leftPercent}%` }]}
        >
          <Text style={styles.barScoreLeft}>★ {Number(leftScore).toLocaleString()}</Text>
        </LinearGradient>

        <LinearGradient
          colors={['#FF006E', '#EC4899', '#F43F5E']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={[styles.barRight, { width: `${rightPercent}%` }]}
        >
          <Text style={styles.barScoreRight}>{Number(rightScore).toLocaleString()} ★</Text>
        </LinearGradient>

        {/* Center Clash Spark */}
        <View style={[styles.vsGlowPoint, { left: `${leftPercent}%` }]} />
      </View>

      {!hideTimer && (
        <View style={styles.timerOverlayWrap} pointerEvents="none">
          <View style={styles.timerPill}>
            <Text style={styles.timerPkLabel}>PK </Text>
            <Text style={styles.timerValue}>{timeLeft}</Text>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    zIndex: 20,
    position: 'relative',
  },
  barTrack: {
    height: 20,
    flexDirection: 'row',
    width: '100%',
    position: 'relative',
    overflow: 'hidden',
  },
  barLeft: {
    height: '100%',
    justifyContent: 'center',
    paddingLeft: 10,
  },
  barRight: {
    height: '100%',
    justifyContent: 'center',
    alignItems: 'flex-end',
    paddingRight: 10,
  },
  barScoreLeft: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 3,
  },
  barScoreRight: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.45)',
    textShadowRadius: 3,
  },
  vsGlowPoint: {
    position: 'absolute',
    top: -1,
    bottom: -1,
    width: 6,
    marginLeft: -3,
    backgroundColor: '#FFFFFF',
    borderRadius: 3,
    shadowColor: '#FFFFFF',
    shadowOpacity: 1,
    shadowRadius: 6,
    elevation: 6,
  },
  timerOverlayWrap: {
    position: 'absolute',
    top: 20,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 25,
  },
  timerPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 18, 30, 0.78)',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    borderWidth: 1,
    borderTopWidth: 0,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  timerPkLabel: {
    color: '#FBBF24',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  timerValue: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  seatsBarContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: 'rgba(12, 22, 34, 0.92)',
    zIndex: 18,
  },
  seatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  seatCircle: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(148, 163, 184, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
    overflow: 'hidden',
  },
  seatCircleAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  validPkPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  validPkText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});

