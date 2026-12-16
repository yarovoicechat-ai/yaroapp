import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

export default function RoomThreeDotModal({
  visible,
  onClose,
  canModerate = true,
  isRoomOwner = false,
  canAssignRoomAdmin = false,
  onReportRoom,
  onOpenSeatSettings,
  onLockSeats,
  onOpenThemeModal,
  onShareRoom,
  onOpenAdminSettings,
  onClearChat,
  onGatherFollowers,
  onKickUser,
  onInviteUser,
  onMuteUser,
  onBanChat,
  onRemoveSeat,
  isGlobalRoomManager = false,
  onBanRoom,
  onOpenPK,
  onOpenCrossRoomPK,
  onOpenCalculator,
  showSeatCharm = false,
  onToggleSeatCharm,
  onOpenWatchTogether,
  hasVideoAccess = false,
  onToggleStealth,
  isStealthActive = false,
  isRoomLocked = false,
  onUnlockRoom,
  bottomSafePadding = 16,
}) {
  if (!visible) return null;

  // Normal guest users see Report & Share, while Official Room Managers / Special IDs also see Moderation tools
  const guestItems = [
    {
      id: 'report',
      label: 'Report',
      icon: 'alert-circle-outline',
      iconColor: '#8B5CF6', // Purple
      onPress: onReportRoom,
    },
    {
      id: 'share',
      label: 'Share',
      icon: 'share-variant-outline',
      iconColor: '#F43F5E', // Coral
      onPress: onShareRoom,
    },
    ...(hasVideoAccess ? [
      {
        id: 'watch_together_guest',
        label: 'Video Mode 🎬',
        icon: 'youtube',
        iconColor: '#EF4444',
        onPress: () => {
          onClose();
          setTimeout(() => {
            onOpenWatchTogether && onOpenWatchTogether();
          }, 300);
        },
      },
    ] : []),
    ...(isGlobalRoomManager ? [
      {
        id: 'stealth',
        label: isStealthActive ? 'Stealth Mode (Active 🕵️)' : 'Stealth Mode (Ghost Entry)',
        icon: isStealthActive ? 'eye-off' : 'eye-off-outline',
        iconColor: '#A855F7',
        onPress: onToggleStealth,
      },
      {
        id: 'ban_room',
        label: 'Terminate & Ban Room 🚫',
        icon: 'cancel',
        iconColor: '#EF4444',
        onPress: onBanRoom,
      },
    ] : []),
  ];

  // Room Owner sees full management suite
  const ownerItems = [
    {
      id: 'seat_charm_toggle',
      label: showSeatCharm ? 'Seat Charm: ON 🌸 (Tap to Hide)' : 'Seat Charm: OFF 🌸 (Show Gifting)',
      icon: 'flower-tulip',
      iconColor: '#EC4899',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onToggleSeatCharm && onToggleSeatCharm();
        }, 250);
      },
    },
    {
      id: 'in_room_pk',
      label: 'PK Battle (Personal • Team • Vote) ⚔️',
      icon: 'sword-cross',
      iconColor: '#F59E0B',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onOpenPK && onOpenPK();
        }, 300);
      },
    },
    {
      id: 'cross_room_pk',
      label: 'Room PK (Cross-Room Battle) 🏆',
      icon: 'trophy-award',
      iconColor: '#EF4444',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onOpenCrossRoomPK && onOpenCrossRoomPK();
        }, 300);
      },
    },
    {
      id: 'charm_calc',
      label: 'Charm Activity 🌟',
      icon: 'calculator',
      iconColor: '#F59E0B',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onOpenCalculator && onOpenCalculator();
        }, 300);
      },
    },
    {
      id: 'mic_count',
      label: 'Number of Mic',
      icon: 'microphone-outline',
      iconColor: '#EC4899', // Pink
      onPress: onOpenSeatSettings,
    },
    {
      id: 'lock',
      label: isRoomLocked ? 'Unlock Room' : 'Lock',
      icon: isRoomLocked ? 'lock-open-variant-outline' : 'lock-outline',
      iconColor: isRoomLocked ? '#10B981' : '#F97316',
      onPress: () => {
        if (isRoomLocked) {
          Alert.alert(
            'Unlock Room',
            'Do you want to unlock the room and make it public?',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Unlock',
                style: 'destructive',
                onPress: () => onUnlockRoom && onUnlockRoom(),
              },
            ]
          );
        } else {
          onLockSeats && onLockSeats();
        }
      },
    },
    {
      id: 'decorations',
      label: 'Room Decorations',
      icon: 'palette-outline',
      iconColor: '#A855F7', // Purple
      onPress: onOpenThemeModal,
    },
    {
      id: 'share',
      label: 'Share',
      icon: 'share-variant-outline',
      iconColor: '#F43F5E', // Coral
      onPress: onShareRoom,
    },
    {
      id: 'admin',
      label: 'Admin',
      icon: 'account-star-outline',
      iconColor: '#06B6D4', // Cyan
      onPress: onOpenAdminSettings,
    },
    {
      id: 'clear_chat',
      label: 'Clear comments history',
      icon: 'delete-outline',
      iconColor: '#F43F5E', // Red-Pink
      onPress: onClearChat,
    },
    {
      id: 'gather',
      label: 'Gather followers',
      icon: 'bullhorn-outline',
      iconColor: '#EAB308', // Yellow
      onPress: onGatherFollowers,
    },
    ...(hasVideoAccess ? [
      {
        id: 'watch_together_guest',
        label: 'Video Mode 🎬',
        icon: 'youtube',
        iconColor: '#EF4444',
        onPress: () => {
          onClose();
          setTimeout(() => {
            onOpenWatchTogether && onOpenWatchTogether();
          }, 300);
        },
      },
    ] : []),
    ...(isGlobalRoomManager ? [
      {
        id: 'stealth',
        label: isStealthActive ? 'Stealth Mode (Active 🕵️)' : 'Stealth Mode (Ghost Entry)',
        icon: isStealthActive ? 'eye-off' : 'eye-off-outline',
        iconColor: '#A855F7',
        onPress: onToggleStealth,
      },
      {
        id: 'ban_room',
        label: 'Terminate & Ban Room 🚫',
        icon: 'cancel',
        iconColor: '#EF4444',
        onPress: onBanRoom,
      },
    ] : []),
  ];

  // Room Admin gets PK tools + moderation: in_room_pk, cross_room_pk, kick, invite, mute, seat lock/unlock, ban chat, remove seat
  const roomAdminItems = [
    {
      id: 'in_room_pk',
      label: 'PK Battle (Personal • Team • Vote) ⚔️',
      icon: 'sword-cross',
      iconColor: '#F59E0B',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onOpenPK && onOpenPK();
        }, 300);
      },
    },
    {
      id: 'cross_room_pk',
      label: 'Room PK (Cross-Room Battle) 🏆',
      icon: 'trophy-award',
      iconColor: '#EF4444',
      onPress: () => {
        onClose();
        setTimeout(() => {
          onOpenCrossRoomPK && onOpenCrossRoomPK();
        }, 300);
      },
    },
    {
      id: 'kick',
      label: 'Kick',
      icon: 'logout-variant',
      iconColor: '#EF4444',
      onPress: onKickUser || onOpenAdminSettings,
    },
    {
      id: 'invite',
      label: 'Invite',
      icon: 'account-plus-outline',
      iconColor: '#10B981',
      onPress: onInviteUser || onShareRoom,
    },
    {
      id: 'mute',
      label: 'Mute',
      icon: 'microphone-off',
      iconColor: '#F59E0B',
      onPress: onMuteUser,
    },
    {
      id: 'lock_seats',
      label: 'Seat Lock / Unlock',
      icon: 'lock-outline',
      iconColor: '#F97316',
      onPress: onLockSeats,
    },
    {
      id: 'ban_chat',
      label: 'Ban Chat',
      icon: 'comment-off-outline',
      iconColor: '#6366F1',
      onPress: onBanChat,
    },
    {
      id: 'remove_seat',
      label: 'Remove Seat',
      icon: 'seat-passenger',
      iconColor: '#EC4899',
      onPress: onRemoveSeat,
    },
    ...(canAssignRoomAdmin && onOpenAdminSettings ? [
      {
        id: 'admin',
        label: 'Admin',
        icon: 'account-star-outline',
        iconColor: '#06B6D4',
        onPress: onOpenAdminSettings,
      },
    ] : []),
  ];

  const toolItems = isRoomOwner
    ? ownerItems
    : (canModerate ? roomAdminItems : guestItems);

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
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={[styles.sheetContainer, { paddingBottom: Math.max(bottomSafePadding, 20) }]}>
          {toolItems.map((item, index) => (
            <React.Fragment key={item.id}>
              <TouchableOpacity
                style={styles.toolRow}
                onPress={() => {
                  try {
                    if (onClose) onClose();
                    setTimeout(() => {
                      try {
                        if (item.onPress) item.onPress();
                      } catch (e) {
                        console.warn('[RoomThreeDotModal] Action failed:', e);
                      }
                    }, 350);
                  } catch (err) {
                    console.warn('[RoomThreeDotModal] Press error:', err);
                  }
                }}
                activeOpacity={0.7}
              >
                <View style={styles.iconWrapper}>
                  <MaterialCommunityIcons name={item.icon} size={24} color={item.iconColor} />
                </View>
                <Text style={styles.toolLabel}>{item.label}</Text>
              </TouchableOpacity>
              {index < toolItems.length - 1 && <View style={styles.divider} />}
            </React.Fragment>
          ))}

          {/* Bottom Cancel Button */}
          <View style={[styles.divider, { marginVertical: 8, height: 4, backgroundColor: '#F8FAFC' }]} />
          <TouchableOpacity
            style={styles.cancelBtn}
            onPress={onClose}
            activeOpacity={0.7}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 16,
    paddingHorizontal: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
    elevation: 20,
  },
  toolRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    position: 'relative',
  },
  iconWrapper: {
    marginRight: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolLabel: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#1E293B',
    textAlign: 'center',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#F1F5F9',
  },
  cancelBtn: {
    paddingVertical: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontSize: 15.5,
    fontWeight: '600',
    color: '#94A3B8',
  },
});
