import React from 'react';
import {
  View,
  Text,
  Modal,
  TouchableOpacity,
  StyleSheet,
  Dimensions,
  Alert,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';

const { width } = Dimensions.get('window');

export default function LiveToolsBottomSheet({
  visible,
  onClose,
  isHost = false,
  isCoHost = false,
  isLocked = false,
  muted = false,
  camera = true,
  onSwitchCamera,
  onToggleMute,
  onToggleCamera,
  onLockRoom,
  onManage,
  onMusic,
  onBlockUser,
  onShare,
  onReport,
  onDailyTask,
  onEffects,
  onBeauty,
  onGames,
  bottomPadding = 16,
}) {
  if (!visible) return null;

  const tools = isHost
    ? [
        { id: 'flip', name: 'Switch Camera', a11y: 'Flip Camera', icon: 'camera-reverse-outline', action: onSwitchCamera },
        { id: 'mute', name: muted ? 'Mic Off' : 'Microphone', icon: muted ? 'mic-off-outline' : 'mic-outline', action: onToggleMute },
        { id: 'beauty', name: 'Beauty', icon: 'happy-outline', action: onBeauty || onClose },
        { id: 'music', name: 'Music', icon: 'musical-notes-outline', action: onMusic || onEffects || onClose },
        { id: 'manage', name: 'Manage', icon: 'people-outline', action: onManage || onClose },
        { id: 'share', name: 'Share', icon: 'share-outline', action: onShare },
        { id: 'block', name: 'Block user', icon: 'person-remove-outline', action: onBlockUser || onClose },
        { id: 'lock', name: isLocked ? 'Make Public' : 'Private Live', icon: isLocked ? 'lock-open-outline' : 'lock-closed-outline', action: onLockRoom },
      ]
    : isCoHost ? [
        { id: 'games', name: 'Live Games', icon: 'game-controller-outline', action: onGames },
        { id: 'mute', name: muted ? 'Unmute' : 'Microphone', icon: muted ? 'mic-off-outline' : 'mic-outline', action: onToggleMute },
        { id: 'cam', name: camera ? 'Camera Off' : 'Camera On', icon: camera ? 'videocam-outline' : 'videocam-off-outline', action: onToggleCamera },
        { id: 'flip', name: 'Switch Camera', a11y: 'Flip Camera', icon: 'camera-reverse-outline', action: onSwitchCamera },
        { id: 'beauty', name: 'Beauty', icon: 'happy-outline', action: onBeauty },
        { id: 'effects', name: 'Effects', icon: 'color-wand-outline', action: onEffects },
        { id: 'share', name: 'Share', icon: 'share-outline', action: onShare },
      ] : [
        { id: 'games', name: 'Live Games', icon: 'game-controller-outline', action: onGames },
        { id: 'report', name: 'Report', icon: 'flag-outline', action: onReport },
        { id: 'share', name: 'Share', icon: 'share-outline', action: onShare },
        { id: 'task', name: 'Daily task', icon: 'calendar-outline', action: onDailyTask },
      ];

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFillObject}
          activeOpacity={1}
          onPress={onClose}
        />

        <View style={[styles.sheetContainer, { paddingBottom: bottomPadding + 18 }]}>
          <View style={styles.headerRow}>
            <View style={{ width: 28 }} />
            <Text style={styles.sheetTitle}>More</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              style={styles.closeBtn}
            >
              <Icon name="close" size={22} color="#E2E8F0" />
            </TouchableOpacity>
          </View>
          <View style={styles.headerDivider} />

          <View style={styles.grid}>
            {tools.map(tool => (
              <TouchableOpacity
                key={tool.id}
                accessibilityLabel={tool.a11y || tool.name}
                activeOpacity={0.75}
                onPress={() => {
                  if (!tool.action || tool.action === onClose) {
                    Alert.alert(tool.name, 'This control is currently unavailable.');
                    return;
                  }
                  tool.action();
                }}
                style={styles.toolItem}
              >
                <View style={styles.toolIconWrap}>
                  <Icon name={tool.icon} size={24} color="#F8FAFC" />
                </View>
                <Text style={styles.toolName} numberOfLines={1}>
                  {tool.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#1C1E2B',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 14,
    paddingHorizontal: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  sheetTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
    textAlign: 'center',
  },
  closeBtn: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    marginBottom: 18,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  toolItem: {
    width: (width - 28) / 4,
    alignItems: 'center',
    marginBottom: 22,
  },
  toolIconWrap: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  toolName: {
    color: '#CBD5E1',
    fontSize: 12,
    fontWeight: '500',
    textAlign: 'center',
  },
});

