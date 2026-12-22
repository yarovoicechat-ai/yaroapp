import React, { useEffect, useState } from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  FlatList,
  Image,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';

export default function LiveViewersModal({
  visible,
  onClose,
  roomId,
  initialViewers = [],
  viewerCount = 0,
  onPressViewer,
  bottomPadding = 16,
}) {
  const [viewers, setViewers] = useState(initialViewers);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setViewers(Array.isArray(initialViewers) ? initialViewers : []);
    if (!roomId) return;
    let alive = true;
    setLoading(true);
    apiUtil
      .get(`/live/rooms/${roomId}/viewers`)
      .then(res => {
        if (!alive) return;
        const list = res.data?.data;
        if (Array.isArray(list)) {
          setViewers(list);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [visible, roomId]);

  if (!visible) return null;

  const displayCount = Math.max(Number(viewerCount || 0), viewers.length);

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
        <View style={[styles.sheet, { paddingBottom: bottomPadding + 16 }]}>
          <View style={styles.headerRow}>
            <Text style={styles.title}>Online Users ({displayCount})</Text>
            <TouchableOpacity
              onPress={onClose}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Icon name="close" size={22} color="#E2E8F0" />
            </TouchableOpacity>
          </View>
          <View style={styles.divider} />

          {loading && !viewers.length ? (
            <View style={styles.centerBox}>
              <ActivityIndicator color="#FF2D75" size="small" />
            </View>
          ) : !viewers.length ? (
            <View style={styles.centerBox}>
              <Icon name="people-outline" size={40} color="#64748B" />
              <Text style={styles.emptyText}>No viewers online right now</Text>
            </View>
          ) : (
            <FlatList
              data={viewers}
              keyExtractor={(item, idx) => String(item.id || item._id || idx)}
              style={styles.list}
              showsVerticalScrollIndicator={false}
              renderItem={({ item }) => (
                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={() => {
                    onClose?.();
                    onPressViewer?.(item.id || item._id || item.userId);
                  }}
                  style={styles.row}
                >
                  <Image source={getUserAvatar(item)} style={styles.avatar} />
                  <View style={styles.infoCol}>
                    <View style={styles.nameRow}>
                      <Text style={styles.name} numberOfLines={1}>
                        {item.name || 'Viewer'}
                      </Text>
                      {Boolean(item.isHost) && (
                        <View style={styles.hostBadge}>
                          <Text style={styles.hostBadgeText}>Host</Text>
                        </View>
                      )}
                      {Boolean(item.isSvip) && (
                        <View style={styles.svipBadge}>
                          <Text style={styles.svipBadgeText}>SVIP</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.subText}>
                      Lv.{item.level || 1}{item.userId ? ` · ID: ${item.userId}` : ''}
                    </Text>
                  </View>
                  <Icon name="chevron-forward" size={16} color="#64748B" />
                </TouchableOpacity>
              )}
            />
          )}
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
  sheet: {
    backgroundColor: '#1E182B',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '65%',
    minHeight: 320,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 14,
  },
  title: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 64,
    gap: 10,
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 13,
  },
  list: {
    paddingHorizontal: 14,
    paddingTop: 10,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)',
  },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    marginRight: 12,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  infoCol: {
    flex: 1,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    flexShrink: 1,
  },
  hostBadge: {
    backgroundColor: '#FF2D75',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  hostBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
  svipBadge: {
    backgroundColor: '#F59E0B',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 8,
  },
  svipBadgeText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '800',
  },
  subText: {
    color: '#94A3B8',
    fontSize: 11,
    marginTop: 2,
  },
});
