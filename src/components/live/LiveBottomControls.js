import React from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export default function LiveBottomControls({
  isHost = false,
  isPK = false,
  requestCount = 0,
  onOpenChat,
  onOpenPK,
  onDirectPK,
  onOpenRequests,
  onOpenGift,
  onOpenTools,
  onOpenGames,
  bottomPadding = 12,
}) {
  return (
    <View style={[styles.container, { paddingBottom: bottomPadding }]}>
      {/* 1. Quick Chat Pill */}
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onOpenChat}
        style={styles.chatPill}
      >
        <LinearGradient
          colors={['#EC4899', '#DB2777']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.chatGradient}
        >
          <Text style={styles.chatText}>Say something</Text>
        </LinearGradient>
      </TouchableOpacity>

      {/* Right Controls Row */}
      <View style={styles.rightButtonsRow}>
        {/* 1. Gift Box Button */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={onOpenGift}
          style={styles.giftCircle}
          accessibilityLabel="Send Gift"
        >
          <LinearGradient
            colors={['#C084FC', '#A855F7', '#EC4899']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.giftGradient}
          >
            <MaterialCommunityIcons name="gift" size={24} color="#FFF" />
          </LinearGradient>
        </TouchableOpacity>

        {/* 2. Direct PK Button (Outside menu for Host) OR Co-Host Link for Viewers */}
        {isHost ? (
          <>
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={onDirectPK || onOpenPK}
              style={styles.pkPillBtn}
              accessibilityLabel="PK Battle"
            >
              <LinearGradient
                colors={isPK ? ['#EF4444', '#DC2626'] : ['#FF1493', '#7C3AED']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.pkPillGradient}
              >
                <MaterialCommunityIcons name="sword-cross" size={16} color="#FFF" />
                <Text style={styles.pkPillText}>{isPK ? 'End PK' : 'PK'}</Text>
              </LinearGradient>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.8}
              onPress={onOpenRequests || onOpenPK}
              style={styles.iconCircle}
              accessibilityLabel="Guest Requests"
            >
              <MaterialCommunityIcons name="account-multiple-plus-outline" size={20} color="#FFF" />
              {requestCount > 0 && (
                <View style={styles.requestBadge}>
                  <Text style={styles.requestBadgeText}>{requestCount > 9 ? '9+' : requestCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={onOpenPK}
            style={styles.iconCircle}
            accessibilityLabel="PK Battle"
          >
            <MaterialCommunityIcons name="link-variant" size={22} color="#FFF" />
          </TouchableOpacity>
        )}

        {/* 3. Menu Button */}
        <TouchableOpacity
          accessibilityLabel="Live menu"
          onPress={onOpenTools}
          style={styles.iconCircle}
        >
          <MaterialCommunityIcons name="dots-horizontal" size={24} color="#FFF" />
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 8,
    zIndex: 20,
  },
  rightButtonsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  chatPill: {
    borderRadius: 20,
    overflow: 'hidden',
    minWidth: 120,
  },
  chatGradient: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatText: {
    color: '#FFF',
    fontWeight: '800',
    fontSize: 13,
  },
  menuColumn: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    height: 98,
    marginTop: -54,
  },
  gameIconAboveMenu: {
    alignItems: 'center',
    marginBottom: 6,
    zIndex: 25,
  },
  gameGradientBadge: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#FF1493',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 5,
    elevation: 6,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.4)',
  },
  gamePillTag: {
    position: 'absolute',
    bottom: -6,
    backgroundColor: '#FF1493',
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: '#FFF',
  },
  gamePillText: {
    color: '#FFF',
    fontSize: 8,
    fontWeight: '900',
  },
  iconCircle: {
    width: 38,
    height: 38,
    borderRadius: 20,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  giftCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#EC4899',
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  giftGradient: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pkPillBtn: {
    borderRadius: 20,
    overflow: 'hidden',
    elevation: 6,
    shadowColor: '#FF1493',
    shadowOpacity: 0.5,
    shadowRadius: 6,
  },
  pkPillGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 11,
    height: 38,
    gap: 4,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    borderRadius: 20,
  },
  pkPillText: {
    color: '#FFF',
    fontSize: 12,
    fontWeight: '900',
    letterSpacing: 0.4,
  },
  requestBadge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#EF4444',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 3,
    borderWidth: 1,
    borderColor: '#FFF',
  },
  requestBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '900',
  },
});

