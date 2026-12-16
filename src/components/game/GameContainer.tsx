import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  BackHandler,
  Dimensions,
  LayoutChangeEvent,
  Modal,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Ionicons';
import { GameWebView } from './GameWebView';
import { YaroTeenPattiView } from '../games/YaroTeenPattiView';
import { GameHeader } from './GameHeader';
import { GameMetadata } from './GameSessionManager';
import { apiUtil } from '../../utils/apiUtil';

export function getGameSheetHeightRatio(game: GameMetadata | { id?: string; gameId?: string } | null | undefined): number {
  const gid = String(game?.gameId || game?.id || '').trim().toLowerCase();
  if (gid === 'greedy-king') return 0.72;
  if (gid === 'teen-patti') return 0.60;
  if (gid === 'lucky-wheel') return 0.68;
  if (gid === 'lucky-7' || gid === 'crash') return 0.62;
  return 0.65;
}

export interface GameContainerProps {
  game: GameMetadata | null;
  sessionUrl: string;
  sessionId: string;
  ticket: string;
  coinsBalance: number; // Spending Currency: Coins / Beans wallet
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onClose: () => void;
  onMinimize: () => void;
  onRecharge?: () => void;
  onRefreshBalance?: () => void;
}

export const GameContainer: React.FC<GameContainerProps> = ({
  game,
  sessionUrl,
  sessionId,
  ticket,
  coinsBalance,
  isFullscreen: externalIsFullscreen,
  onToggleFullscreen,
  onClose,
  onMinimize,
  onRecharge,
  onRefreshBalance,
}) => {
  const insets = useSafeAreaInsets();
  const [internalFullscreen, setInternalFullscreen] = useState(false);
  const isFullscreen = externalIsFullscreen !== undefined ? externalIsFullscreen : internalFullscreen;
  const [isMuted, setIsMuted] = useState(true); // Default muted so Agora voice stays crystal-clear
  const [historyVisible, setHistoryVisible] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyItems, setHistoryItems] = useState<any[]>([]);
  const [dimensions, setDimensions] = useState({
    width: Dimensions.get('window').width,
    height: Math.round(Dimensions.get('window').height * getGameSheetHeightRatio(game)),
  });

  useEffect(() => {
    const ratio = getGameSheetHeightRatio(game);
    setDimensions(prev => ({
      width: prev.width || Dimensions.get('window').width,
      height: isFullscreen
        ? Dimensions.get('window').height
        : Math.round(Dimensions.get('window').height * ratio),
    }));
  }, [game?.gameId, game?.id, isFullscreen]);

  const handleToggleFullscreen = useCallback(() => {
    if (onToggleFullscreen) {
      onToggleFullscreen();
    } else {
      setInternalFullscreen(prev => !prev);
    }
  }, [onToggleFullscreen]);

  const handleOpenHistory = useCallback(async () => {
    setHistoryVisible(true);
    setHistoryLoading(true);
    try {
      const res = await apiUtil.get('/games/wallet');
      const list = res?.data?.data?.history;
      setHistoryItems(Array.isArray(list) ? list : []);
      onRefreshBalance?.();
    } catch {
      setHistoryItems([]);
    } finally {
      setHistoryLoading(false);
    }
  }, [onRefreshBalance]);

  // Handle hardware Back button on Android
  useEffect(() => {
    const onBackPress = () => {
      if (historyVisible) {
        setHistoryVisible(false);
        return true;
      }
      if (isFullscreen) {
        handleToggleFullscreen();
        return true;
      }
      onMinimize();
      return true;
    };

    const subscription = BackHandler.addEventListener(
      'hardwareBackPress',
      onBackPress
    );
    return () => subscription.remove();
  }, [historyVisible, isFullscreen, onMinimize, handleToggleFullscreen]);

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    if (width > 0 && height > 0) {
      setDimensions({ width, height });
    }
  }, []);

  return (
    <View
      onLayout={onLayout}
      style={[
        styles.container,
        isFullscreen
          ? [styles.fullscreen, { paddingTop: insets.top, paddingBottom: insets.bottom }]
          : [styles.halfScreen, { paddingBottom: insets.bottom }],
      ]}
    >
      {/* Pure Cocos Creator WebView - No native header bar, only game visible */}
      <View style={styles.webContainer}>
        {game?.gameId === 'teen-patti' || game?.id === 'teen-patti' ? (
          <YaroTeenPattiView
            url={sessionUrl}
            sessionId={sessionId}
            ticket={ticket}
            coinsBalance={coinsBalance}
            isMuted={isMuted}
            isHalfScreen={!isFullscreen}
            width={dimensions.width}
            height={dimensions.height}
            onClose={onClose}
            onRefreshBalance={onRefreshBalance}
          />
        ) : (
          <GameWebView
            url={sessionUrl}
            gameName={game?.title || 'Greedy King'}
            sessionId={sessionId}
            ticket={ticket}
            coinsBalance={coinsBalance}
            isMuted={isMuted}
            isHalfScreen={!isFullscreen}
            width={dimensions.width}
            height={dimensions.height}
            onClose={onClose}
          />
        )}
      </View>

      {/* Server-Verified Game Transaction History Modal */}
      <Modal
        visible={historyVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setHistoryVisible(false)}
      >
        <View style={styles.historyBackdrop}>
          <View style={styles.historyCard}>
            <View style={styles.historyHeader}>
              <Text style={styles.historyTitle}>Game Wallet History</Text>
              <TouchableOpacity onPress={() => setHistoryVisible(false)}>
                <Icon name="close" size={20} color="#CBD5E1" />
              </TouchableOpacity>
            </View>
            {historyLoading ? (
              <ActivityIndicator size="small" color="#F59E0B" style={{ marginVertical: 24 }} />
            ) : historyItems.length === 0 ? (
              <Text style={styles.historyEmpty}>No game transactions yet.</Text>
            ) : (
              <ScrollView style={{ maxHeight: 280 }}>
                {historyItems.map((tx: any, idx: number) => {
                  const type = String(tx?.type || 'BET').toUpperCase();
                  const isCredit = type === 'WIN' || type === 'PAYOUT' || type === 'REFUND';
                  const amt = Number(tx?.amount || 0);
                  return (
                    <View key={tx?._id || idx} style={styles.historyRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.historyType}>
                          {type} · {tx?.gameId || 'Game'}
                        </Text>
                        <Text style={styles.historyDate}>
                          {tx?.createdAt ? new Date(tx.createdAt).toLocaleString() : ''}
                        </Text>
                      </View>
                      <Text style={[styles.historyAmt, { color: isCredit ? '#4ADE80' : '#FCA5A5' }]}>
                        {isCredit ? '+' : '-'}{amt.toLocaleString()}
                      </Text>
                    </View>
                  );
                })}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#1B0938',
    overflow: 'hidden',
    zIndex: 100,
    elevation: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
  },
  halfScreen: {
    flex: 1,
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
  },
  fullscreen: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 999,
    elevation: 50,
  },
  webContainer: {
    flex: 1,
    backgroundColor: '#1B0938',
  },
  historyBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  historyCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: '#120826',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    padding: 14,
  },
  historyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  historyTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  historyEmpty: {
    color: '#94A3B8',
    fontSize: 12.5,
    textAlign: 'center',
    paddingVertical: 20,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.1)',
  },
  historyType: {
    color: '#F8FAFC',
    fontSize: 12,
    fontWeight: '700',
  },
  historyDate: {
    color: '#94A3B8',
    fontSize: 10.5,
    marginTop: 2,
  },
  historyAmt: {
    fontSize: 12.5,
    fontWeight: '900',
  },
});
