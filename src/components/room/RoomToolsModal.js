import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Image,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export default function RoomToolsModal({
  visible,
  onClose,
  isMuted,
  onToggleMic,
  onFollowRoom,
  onTakeSeat,
  onRoomSettings,
  onLockSeats,
  onClearChat,
  onOpenMusic,
  onOpenSeatSettings,
  onOpenThemeModal,
  onOpenSeatSkinModal,
  showSeatCharm = false,
  onToggleSeatCharm,
  onOpenCalculator,
  seatCount = 8,
  isHost,
  isGlobalRoomManager = false,
  isStealthActive = false,
  onToggleStealth,
  onBanRoom,
  onOpenRoomTasks,
  onOpenRoomSupport,
  onOpenMedal,
  onOpenGames,
  onOpenPK,
  onOpenCrossRoomPK,
  onOpenWatchTogether,
  hasVideoAccess = false,
  hasRoomHosting = false,
  bottomSafePadding = 16,
}) {
  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <TouchableOpacity
          style={styles.backdropDismissArea}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={[styles.sheetContainer, { paddingBottom: bottomSafePadding + 16 }]} pointerEvents="auto">
          <View style={styles.sheetHandle} />

          {/* Top Quick Actions: Follow the room + Take a seat */}
          <View style={styles.topPillsRow}>
            <TouchableOpacity
              style={styles.actionPillBtn}
              onPress={() => {
                onClose();
                onFollowRoom && onFollowRoom();
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.actionPillText}>Follow the room</Text>
              <View style={styles.actionPillIconCircle}>
                <Icon name="star-outline" size={16} color="#FFF" />
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.actionPillBtn}
              onPress={() => {
                onClose();
                onTakeSeat && onTakeSeat();
              }}
              activeOpacity={0.85}
            >
              <Text style={styles.actionPillText}>Take a seat</Text>
              <View style={styles.actionPillIconCircle}>
                <MaterialCommunityIcons name="chair-rolling" size={16} color="#FFF" />
              </View>
            </TouchableOpacity>
          </View>

          {/* Section Title */}
          <Text style={styles.sectionTitle}>Room Tools</Text>

          {/* Tools Grid / Row */}
          <View style={styles.toolsRow}>
            {/* Mute */}
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
                onToggleMic && onToggleMic();
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.toolCircle, isMuted && styles.toolCircleMuted]}>
                <Icon name={isMuted ? 'volume-mute' : 'volume-high'} size={22} color="#8B5CF6" />
              </View>
              <Text style={styles.toolLabel}>Mute</Text>
            </TouchableOpacity>

            {/* Room music - Restricted to Room Owner & Admin */}
            {Boolean(isHost || isGlobalRoomManager) && (
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
                setTimeout(() => {
                  onOpenMusic && onOpenMusic();
                }, 450);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.toolCircle, { borderColor: '#C084FC' }]}>
                <MaterialCommunityIcons name="music" size={22} color="#C084FC" />
              </View>
              <Text style={styles.toolLabel}>Music 🎵</Text>
            </TouchableOpacity>
            )}

            {/* Broadcast */}
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
              }}
              activeOpacity={0.8}
            >
              <View style={styles.toolCircle}>
                <MaterialCommunityIcons name="bullhorn-outline" size={22} color="#8B5CF6" />
              </View>
              <Text style={styles.toolLabel}>Broadcast</Text>
            </TouchableOpacity>

            {/* In-Room PK (Personal, Team, Vote) - Only Owner & Admin */}
            {Boolean(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                testID="room-tools-pk-btn"
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  setTimeout(() => {
                    onOpenPK && onOpenPK();
                  }, 350);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                  <MaterialCommunityIcons name="sword-cross" size={24} color="#F59E0B" />
                </View>
                <Text style={[styles.toolLabel, { color: '#FCD34D', fontWeight: 'bold' }]}>PK</Text>
              </TouchableOpacity>
            )}

            {/* Cross-Room PK (Room vs Room Battle) - Only Owner & Admin */}
            {Boolean(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                testID="room-tools-cross-room-pk-btn"
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  setTimeout(() => {
                    onOpenCrossRoomPK && onOpenCrossRoomPK();
                  }, 350);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#EF4444', backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                  <MaterialCommunityIcons name="trophy-award" size={24} color="#EF4444" />
                </View>
                <Text style={[styles.toolLabel, { color: '#FCA5A5', fontWeight: 'bold' }]}>Room PK</Text>
              </TouchableOpacity>
            )}

            {/* Video Mode (Matching Reference Video - User-Wise Admin Access Only) */}
            {Boolean(hasVideoAccess) && (
              <TouchableOpacity
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  setTimeout(() => {
                    onOpenWatchTogether && onOpenWatchTogether();
                  }, 350);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.15)' }]}>
                  <MaterialCommunityIcons name="play-circle" size={26} color="#F59E0B" />
                </View>
                <Text style={[styles.toolLabel, { color: '#FCD34D', fontWeight: 'bold' }]}>Video</Text>
              </TouchableOpacity>
            )}

            {/* Seat Layout (if host or official manager) */}
            {(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  setTimeout(() => {
                    onOpenSeatSettings && onOpenSeatSettings();
                  }, 450);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#10B981' }]}>
                  <MaterialCommunityIcons name="view-grid" size={22} color="#10B981" />
                </View>
                <Text style={styles.toolLabel}>{seatCount} Seats</Text>
              </TouchableOpacity>
            )}

            {/* Lock All Seats (if host or official manager) */}
            {(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  onLockSeats && onLockSeats();
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#F59E0B' }]}>
                  <MaterialCommunityIcons name="lock-outline" size={22} color="#F59E0B" />
                </View>
                <Text style={styles.toolLabel}>Lock Seats</Text>
              </TouchableOpacity>
            )}

            {/* Clear Chat (if host or official manager) */}
            {(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  onClearChat && onClearChat();
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#EF4444' }]}>
                  <MaterialCommunityIcons name="broom" size={22} color="#EF4444" />
                </View>
                <Text style={styles.toolLabel}>Clear Chat</Text>
              </TouchableOpacity>
            )}

            {/* Charm Counter Toggle (shows gifting value below seat names) */}
            {(isHost || isGlobalRoomManager) && (
              <TouchableOpacity
                testID="room-tools-charm-toggle-btn"
                style={styles.toolCol}
                onPress={() => {
                  onToggleSeatCharm && onToggleSeatCharm();
                }}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.toolCircle,
                    {
                      borderColor: showSeatCharm ? '#EC4899' : '#94A3B8',
                      backgroundColor: showSeatCharm ? 'rgba(236, 72, 153, 0.25)' : 'rgba(148, 163, 184, 0.14)',
                    },
                  ]}
                >
                  <MaterialCommunityIcons
                    name="flower-tulip"
                    size={24}
                    color={showSeatCharm ? '#F472B6' : '#CBD5E1'}
                  />
                </View>
                <Text
                  style={[
                    styles.toolLabel,
                    { color: showSeatCharm ? '#F9A8D4' : '#CBD5E1', fontWeight: 'bold' },
                  ]}
                  numberOfLines={1}
                >
                  {showSeatCharm ? 'Charm ON 🌸' : 'Charm OFF'}
                </Text>
              </TouchableOpacity>
            )}

            {/* Calculator Activity */}
            <TouchableOpacity
              testID="room-tools-charm-calc-btn"
              style={styles.toolCol}
              onPress={() => {
                onClose();
                setTimeout(() => {
                  onOpenCalculator && onOpenCalculator();
                }, 350);
              }}
              activeOpacity={0.8}
            >
              <View
                style={[
                  styles.toolCircle,
                  { borderColor: '#8B5CF6', backgroundColor: 'rgba(139, 92, 246, 0.2)' },
                ]}
              >
                <MaterialCommunityIcons name="calculator" size={24} color="#C084FC" />
              </View>
              <Text
                style={[
                  styles.toolLabel,
                  { color: '#E0E7FF', fontWeight: 'bold' },
                ]}
                numberOfLines={1}
              >
                Calculator
              </Text>
            </TouchableOpacity>

            {/* Room Tasks */}
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
                setTimeout(() => {
                  onOpenRoomTasks && onOpenRoomTasks();
                }, 350);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.toolCircle, { borderColor: '#818CF8' }]}>
                <MaterialCommunityIcons name="clipboard-check-outline" size={22} color="#818CF8" />
              </View>
              <Text style={styles.toolLabel}>Tasks 🎯</Text>
            </TouchableOpacity>

            {/* Medal Center */}
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
                setTimeout(() => {
                  onOpenMedal && onOpenMedal();
                }, 350);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.toolCircle, { borderColor: '#F59E0B' }]}>
                <MaterialCommunityIcons name="medal" size={22} color="#F59E0B" />
              </View>
              <Text style={styles.toolLabel}>Medal 🎖️</Text>
            </TouchableOpacity>

            {/* Live Interactive Cocos Games: Greedy King */}
            <TouchableOpacity
              style={styles.toolCol}
              onPress={() => {
                onClose();
                setTimeout(() => {
                  onOpenGames && onOpenGames();
                }, 350);
              }}
              activeOpacity={0.8}
            >
              <View style={[styles.toolCircle, { borderColor: '#F59E0B', backgroundColor: 'rgba(245, 158, 11, 0.15)', overflow: 'hidden' }]}>
                <Image
                  source={require('../../assets/icons/greedy_king_badge.png')}
                  style={{ width: 28, height: 28, borderRadius: 6 }}
                  resizeMode="contain"
                />
              </View>
              <Text style={styles.toolLabel}>Greedy King</Text>
            </TouchableOpacity>

            {/* Room Support - only visible if user has room hosting */}
            {hasRoomHosting && (
              <TouchableOpacity
                style={styles.toolCol}
                onPress={() => {
                  onClose();
                  setTimeout(() => {
                    onOpenRoomSupport && onOpenRoomSupport();
                  }, 350);
                }}
                activeOpacity={0.8}
              >
                <View style={[styles.toolCircle, { borderColor: '#F59E0B' }]}>
                  <MaterialCommunityIcons name="trophy-award" size={22} color="#F59E0B" />
                </View>
                <Text style={styles.toolLabel}>Support 🏆</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* OWNER & OFFICIAL TOOLS SECTION */}
          {(isHost || isGlobalRoomManager) && (
            <View style={styles.ownerToolsSection}>
              <View style={styles.ownerHeaderRow}>
                <MaterialCommunityIcons name="shield-crown" size={16} color="#F59E0B" />
                <Text style={styles.ownerSectionTitle}>
                  {isHost && isGlobalRoomManager ? 'OWNER & OFFICIAL CONTROLS' : isGlobalRoomManager ? 'OFFICIAL MANAGER CONTROLS' : 'OWNER TOOLS'}
                </Text>
              </View>
              <View style={styles.toolsRow}>
                {/* 1. Theme (Host & Global Manager) */}
                <TouchableOpacity
                  style={styles.toolCol}
                  onPress={() => {
                    onClose();
                    setTimeout(() => {
                      onOpenThemeModal && onOpenThemeModal();
                    }, 400);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.toolCircle, { borderColor: '#F59E0B' }]}>
                    <MaterialCommunityIcons name="palette" size={22} color="#F59E0B" />
                  </View>
                  <Text style={styles.toolLabel}>Theme</Text>
                </TouchableOpacity>

                {/* 2. Seat Skin (Host & Global Manager) */}
                <TouchableOpacity
                  style={styles.toolCol}
                  onPress={() => {
                    onClose();
                    setTimeout(() => {
                      onOpenSeatSkinModal && onOpenSeatSkinModal();
                    }, 400);
                  }}
                  activeOpacity={0.8}
                >
                  <View style={[styles.toolCircle, { borderColor: '#10B981' }]}>
                    <MaterialCommunityIcons name="chair-rolling" size={22} color="#10B981" />
                  </View>
                  <Text style={styles.toolLabel}>Seat Skin</Text>
                </TouchableOpacity>

                {/* 3. Global Controller: Stealth Mode */}
                {isGlobalRoomManager && (
                  <TouchableOpacity
                    style={styles.toolCol}
                    onPress={() => {
                      onToggleStealth && onToggleStealth();
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.toolCircle, isStealthActive ? { borderColor: '#A855F7', backgroundColor: 'rgba(168, 85, 247, 0.25)' } : { borderColor: '#A855F7' }]}>
                      <MaterialCommunityIcons name={isStealthActive ? 'eye-off' : 'eye-off-outline'} size={22} color="#A855F7" />
                    </View>
                    <Text style={[styles.toolLabel, isStealthActive && { color: '#C084FC', fontWeight: 'bold' }]}>
                      {isStealthActive ? 'Stealth ON' : 'Stealth OFF'}
                    </Text>
                  </TouchableOpacity>
                )}

                {/* 4. Global Controller: Ban Room */}
                {isGlobalRoomManager && (
                  <TouchableOpacity
                    style={styles.toolCol}
                    onPress={() => {
                      onClose();
                      onBanRoom && onBanRoom();
                    }}
                    activeOpacity={0.8}
                  >
                    <View style={[styles.toolCircle, { borderColor: '#EF4444', backgroundColor: 'rgba(239, 68, 68, 0.15)' }]}>
                      <MaterialCommunityIcons name="cancel" size={22} color="#EF4444" />
                    </View>
                    <Text style={[styles.toolLabel, { color: '#F87171' }]}>Ban Room 🚫</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  backdropDismissArea: {
    flex: 1,
    width: '100%',
  },
  sheetContainer: {
    width: '100%',
    backgroundColor: '#121424',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    elevation: 25,
    zIndex: 100,
  },
  sheetHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#334155',
    alignSelf: 'center',
    marginBottom: 16,
  },
  topPillsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 20,
  },
  actionPillBtn: {
    flex: 1,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#1E2338',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: 'rgba(139, 92, 246, 0.25)',
  },
  actionPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFF',
  },
  actionPillIconCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#7C3AED',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#94A3B8',
    marginBottom: 14,
    letterSpacing: 0.5,
  },
  toolsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
    marginBottom: 12,
  },
  toolCol: {
    alignItems: 'center',
    width: 60,
  },
  toolCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: '#1D223B',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.08)',
    marginBottom: 6,
  },
  toolCircleMuted: {
    backgroundColor: 'rgba(239, 68, 68, 0.15)',
    borderColor: '#EF4444',
  },
  toolLabel: {
    fontSize: 11,
    color: '#94A3B8',
    fontWeight: '600',
    textAlign: 'center',
  },
  ownerToolsSection: {
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.1)',
  },
  ownerHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 12,
  },
  ownerSectionTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: '#F59E0B',
    letterSpacing: 0.8,
  },
});
