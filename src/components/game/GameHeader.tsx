import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import Icon from 'react-native-vector-icons/Ionicons';
import { GameMetadata } from './GameSessionManager';

interface GameHeaderProps {
  game: GameMetadata | null;
  coinsBalance: number;
  isFullscreen: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onToggleFullscreen: () => void;
  onMinimize: () => void;
  onClose: () => void;
  onRecharge?: () => void;
  onOpenHistory?: () => void;
}

export const GameHeader: React.FC<GameHeaderProps> = ({
  game,
  coinsBalance,
  isFullscreen,
  isMuted,
  onToggleMute,
  onToggleFullscreen,
  onMinimize,
  onClose,
  onRecharge,
  onOpenHistory,
}) => {
  return (
    <View style={styles.headerContainer}>
      <View style={styles.leftSection}>
        <View style={styles.iconBadge}>
          <MaterialCommunityIcons name="gamepad-variant" size={16} color="#FDE047" />
        </View>
        <Text style={styles.gameTitle} numberOfLines={1}>
          {game?.title || 'Multiplayer Game'}
        </Text>
      </View>

      <TouchableOpacity
        style={styles.balanceBadge}
        activeOpacity={0.8}
        onPress={onRecharge}
        accessibilityLabel="Game wallet balance"
      >
        <Text style={styles.coinIcon}>🪙</Text>
        <Text style={styles.balanceAmount} numberOfLines={1}>
          {Number(coinsBalance || 0).toLocaleString()}
        </Text>
        {Boolean(onRecharge) && (
          <View style={styles.addIconWrap}>
            <Icon name="add" size={10} color="#FFF" />
          </View>
        )}
      </TouchableOpacity>

      <View style={styles.actionsSection}>
        {Boolean(onOpenHistory) && (
          <TouchableOpacity
            style={styles.actionBtn}
            onPress={onOpenHistory}
            activeOpacity={0.75}
            accessibilityLabel="Game transaction history"
          >
            <MaterialCommunityIcons name="history" size={16} color="#E2E8F0" />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onToggleMute}
          activeOpacity={0.75}
          accessibilityLabel={isMuted ? 'Unmute game audio' : 'Mute game audio'}
        >
          <Icon
            name={isMuted ? 'volume-mute' : 'volume-high'}
            size={15}
            color={isMuted ? '#94A3B8' : '#38BDF8'}
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onToggleFullscreen}
          activeOpacity={0.75}
          accessibilityLabel={isFullscreen ? 'Half screen' : 'Full screen'}
        >
          <MaterialCommunityIcons
            name={isFullscreen ? 'arrow-collapse' : 'arrow-expand'}
            size={15}
            color="#E2E8F0"
          />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.actionBtn}
          onPress={onMinimize}
          activeOpacity={0.75}
          accessibilityLabel="Minimize game"
        >
          <Icon name="chevron-down" size={17} color="#E2E8F0" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionBtn, styles.closeBtn]}
          onPress={onClose}
          activeOpacity={0.75}
          accessibilityLabel="Close game"
        >
          <Icon name="close" size={16} color="#FCA5A5" />
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  headerContainer: {
    height: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    backgroundColor: '#120826',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  leftSection: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 6,
  },
  iconBadge: {
    width: 24,
    height: 24,
    borderRadius: 7,
    backgroundColor: 'rgba(139, 92, 246, 0.28)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 6,
  },
  gameTitle: {
    fontSize: 12.5,
    fontWeight: '800',
    color: '#F8FAFC',
    flexShrink: 1,
  },
  balanceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 215, 0, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 215, 0, 0.35)',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    marginRight: 6,
  },
  coinIcon: {
    fontSize: 11,
    marginRight: 3,
  },
  balanceAmount: {
    fontSize: 11.5,
    fontWeight: '800',
    color: '#FFD700',
  },
  addIconWrap: {
    marginLeft: 4,
    backgroundColor: '#EC4899',
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionsSection: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtn: {
    backgroundColor: 'rgba(239,68,68,0.2)',
  },
});
