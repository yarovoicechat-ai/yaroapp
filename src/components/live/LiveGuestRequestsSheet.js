import React, { useState } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar } from '../../utils/avatarUtil';

export default function LiveGuestRequestsSheet({
  visible,
  requests = [],
  onClose,
  onRespond,
  onOpenSettings,
  bottomPadding = 16,
}) {
  const [activeTab, setActiveTab] = useState('apply');

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={s.backdrop}>
        <TouchableOpacity
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Close requests"
        />
        <View style={[s.sheet, { paddingBottom: bottomPadding + 20 }]}>
          {/* Header Tabs: Apply | Invite   Setting | Close */}
          <View style={s.headerBar}>
            <View style={s.tabsRow}>
              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setActiveTab('apply')}
                style={s.tabBtn}
              >
                <Text
                  style={[
                    s.tabText,
                    activeTab === 'apply' && s.tabTextActive,
                  ]}
                >
                  Apply{requests.length > 0 ? ` (${requests.length})` : ''}
                </Text>
                {activeTab === 'apply' && <View style={s.tabUnderline} />}
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.8}
                onPress={() => setActiveTab('invite')}
                style={s.tabBtn}
              >
                <Text
                  style={[
                    s.tabText,
                    activeTab === 'invite' && s.tabTextActive,
                  ]}
                >
                  Invite
                </Text>
                {activeTab === 'invite' && <View style={s.tabUnderline} />}
              </TouchableOpacity>
            </View>

            <View style={s.rightActions}>
              {onOpenSettings && (
                <>
                  <TouchableOpacity onPress={onOpenSettings} activeOpacity={0.75}>
                    <Text style={s.rightActionText}>Setting</Text>
                  </TouchableOpacity>
                  <Text style={s.rightDivider}>|</Text>
                </>
              )}
              <TouchableOpacity onPress={onClose} activeOpacity={0.75}>
                <Text style={s.rightActionText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={s.headerBorder} />

          {/* Content Area */}
          {activeTab === 'apply' ? (
            <ScrollView style={s.list} contentContainerStyle={s.listContent}>
              {!requests.length ? (
                <View style={s.emptyWrap}>
                  <MaterialCommunityIcons
                    name="package-variant"
                    size={58}
                    color="#64748B"
                    style={{ marginBottom: 12, opacity: 0.8 }}
                  />
                  <Text style={s.emptyText}>There's nothing here</Text>
                </View>
              ) : (
                requests.map(user => (
                  <View key={user.id} style={s.row}>
                    <Image source={getUserAvatar(user)} style={s.avatar} />
                    <View style={s.userInfo}>
                      <Text style={s.name} numberOfLines={1}>
                        {user.name || 'Viewer'}
                      </Text>
                      <Text style={s.sub}>Applied for mic seat</Text>
                    </View>
                    <TouchableOpacity
                      onPress={() => onRespond?.(user.id, false)}
                      style={s.decline}
                    >
                      <Text style={s.white}>Decline</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => onRespond?.(user.id, true)}
                      style={s.accept}
                    >
                      <Text style={s.white}>Accept</Text>
                    </TouchableOpacity>
                  </View>
                ))
              )}
            </ScrollView>
          ) : (
            <View style={s.emptyWrap}>
              <MaterialCommunityIcons
                name="package-variant"
                size={58}
                color="#64748B"
                style={{ marginBottom: 12, opacity: 0.8 }}
              />
              <Text style={s.emptyText}>There's nothing here</Text>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  sheet: {
    backgroundColor: '#241B2F',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    minHeight: 360,
  },
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: 14,
  },
  tabsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
  },
  tabBtn: {
    paddingBottom: 10,
    alignItems: 'center',
    position: 'relative',
  },
  tabText: {
    color: '#9CA3AF',
    fontSize: 15,
    fontWeight: '600',
  },
  tabTextActive: {
    color: '#FF2D75',
    fontWeight: '700',
  },
  tabUnderline: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 3,
    borderRadius: 2,
    backgroundColor: '#FF2D75',
  },
  rightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 10,
  },
  rightActionText: {
    color: '#E2E8F0',
    fontSize: 13,
    fontWeight: '600',
  },
  rightDivider: {
    color: 'rgba(255, 255, 255, 0.25)',
    fontSize: 13,
  },
  headerBorder: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  list: {
    maxHeight: 300,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 72,
  },
  emptyText: {
    color: '#CBD5E1',
    fontSize: 14,
    fontWeight: '500',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    padding: 10,
    gap: 8,
    marginBottom: 10,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: '#FF2D75',
  },
  userInfo: {
    flex: 1,
  },
  name: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  sub: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
  decline: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  accept: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: '#FF2D75',
  },
  white: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
});
