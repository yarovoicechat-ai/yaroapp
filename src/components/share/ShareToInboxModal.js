import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  Image,
  ActivityIndicator,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialIcons from 'react-native-vector-icons/MaterialIcons';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { apiUtil } from '../../utils/apiUtil';
import { AlertService } from '../../utils/AlertService';
import { getUserAvatar } from '../../utils/avatarUtil';

export default function ShareToInboxModal({
  visible,
  onClose,
  shareData, // { kind: 'room' | 'user', id: string, name: string, image?: string, url?: string }
}) {
  const insets = useSafeAreaInsets() || { bottom: 0 };
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState(new Set());
  const [sending, setSending] = useState(false);

  // Fetch friends and recent contacts
  const fetchContacts = useCallback(async () => {
    try {
      setLoading(true);
      // Fetch friends or conversations
      const [friendsRes, convRes] = await Promise.allSettled([
        apiUtil.get('/user/friends'),
        apiUtil.get('/chat/conversations'),
      ]);

      const candidateMap = new Map();

      if (friendsRes.status === 'fulfilled' && friendsRes.value?.data?.data?.friends) {
        for (const f of friendsRes.value.data.data.friends) {
          const uid = String(f._id || f.id || f.userId);
          if (uid) candidateMap.set(uid, f);
        }
      }

      if (convRes.status === 'fulfilled' && Array.isArray(convRes.value?.data?.data?.conversations)) {
        for (const c of convRes.value.data.data.conversations) {
          const other = c.otherUser || c.participant || c.user;
          if (other) {
            const uid = String(other._id || other.id || other.userId);
            if (uid && !candidateMap.has(uid)) {
              candidateMap.set(uid, other);
            }
          }
        }
      }

      setUsers(Array.from(candidateMap.values()));
    } catch (err) {
      console.warn('Failed to load share contacts:', err?.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (visible) {
      setSelectedUserIds(new Set());
      setSearchQuery('');
      fetchContacts();
    }
  }, [visible, fetchContacts]);

  // Search filter
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(u => {
      const name = String(u.name || u.userName || '').toLowerCase();
      const id = String(u.userId || u.id || '');
      return name.includes(q) || id.includes(q);
    });
  }, [users, searchQuery]);

  const toggleSelectUser = (id) => {
    setSelectedUserIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleSendShare = async () => {
    if (selectedUserIds.size === 0) {
      AlertService.showError('Select Recipient', 'Please select at least one friend to share with.');
      return;
    }
    if (!shareData || !shareData.id) {
      AlertService.showError('Error', 'Share item details are missing.');
      return;
    }

    try {
      setSending(true);
      const recipientIds = Array.from(selectedUserIds);

      const res = await apiUtil.post('/chat/share', {
        recipientIds,
        kind: shareData.kind || 'room',
        id: shareData.id,
        name: shareData.name || (shareData.kind === 'room' ? 'Voice Room' : 'User Profile'),
        image: shareData.image || '',
        url: shareData.url || '',
      });

      if (res.data?.success) {
        AlertService.showSuccess(
          'Shared Successfully! 🎉',
          `Shared with ${res.data.data?.sentCount || recipientIds.length} friend(s) in Yaro Inbox.`
        );
        onClose();
      } else {
        AlertService.showError('Share Failed', res.data?.message || 'Unable to send share message.');
      }
    } catch (err) {
      AlertService.showError('Share Error', err?.response?.data?.message || err?.message || 'Failed to share message.');
    } finally {
      setSending(false);
    }
  };

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <View style={[styles.sheetContent, { paddingBottom: Math.max(insets.bottom, 16) + 10 }]}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View>
              <Text style={styles.title}>Share to Yaro Inbox</Text>
              <Text style={styles.subtitle}>
                {selectedUserIds.size > 0
                  ? `${selectedUserIds.size} recipient(s) selected`
                  : 'Select friends or search by Name / ID'}
              </Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn} activeOpacity={0.7}>
              <Icon name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          {/* Search Bar */}
          <View style={styles.searchBar}>
            <Icon name="search" size={18} color="#94A3B8" style={{ marginRight: 8 }} />
            <TextInput
              style={styles.searchInput}
              placeholder="Search by Name or Yaro ID..."
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
            />
            {Boolean(searchQuery) && (
              <TouchableOpacity onPress={() => setSearchQuery('')} activeOpacity={0.7}>
                <Icon name="close-circle" size={16} color="#94A3B8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Users List */}
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color="#7C3AED" />
              <Text style={styles.loadingText}>Loading friends...</Text>
            </View>
          ) : filteredUsers.length === 0 ? (
            <View style={styles.centerBox}>
              <Icon name="people-outline" size={40} color="#CBD5E1" />
              <Text style={styles.emptyTitle}>No Friends Found</Text>
              <Text style={styles.emptySub}>
                {searchQuery ? 'No users matched your search.' : 'Add friends or chat with users to share easily!'}
              </Text>
            </View>
          ) : (
            <FlatList
              data={filteredUsers}
              keyExtractor={(item, index) => String(item._id || item.id || item.userId || index)}
              showsVerticalScrollIndicator={false}
              style={{ maxHeight: 320 }}
              renderItem={({ item }) => {
                const uid = String(item._id || item.id || item.userId);
                const isSelected = selectedUserIds.has(uid);
                const avatar = getUserAvatar(item);

                return (
                  <TouchableOpacity
                    style={[styles.userRow, isSelected && styles.userRowSelected]}
                    activeOpacity={0.8}
                    onPress={() => toggleSelectUser(uid)}
                  >
                    <Image
                      source={typeof avatar === 'object' ? avatar : { uri: avatar }}
                      style={styles.userAvatar}
                    />
                    <View style={styles.userInfo}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {item.name || item.userName || 'Yaro User'}
                      </Text>
                      <Text style={styles.userIdText}>
                        ID: {item.userId || item.displayId || item.meethiId || uid}
                      </Text>
                    </View>

                    <View style={[styles.checkbox, isSelected && styles.checkboxActive]}>
                      {isSelected && <Icon name="checkmark" size={14} color="#FFF" />}
                    </View>
                  </TouchableOpacity>
                );
              }}
            />
          )}

          {/* Send Action Button */}
          <TouchableOpacity
            style={[styles.sendBtn, (selectedUserIds.size === 0 || sending) && styles.sendBtnDisabled]}
            disabled={selectedUserIds.size === 0 || sending}
            activeOpacity={0.85}
            onPress={handleSendShare}
          >
            <LinearGradient
              colors={selectedUserIds.size > 0 ? ['#7C3AED', '#6D28D9'] : ['#CBD5E1', '#94A3B8']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.sendGradient}
            >
              {sending ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Icon name="send" size={16} color="#FFF" style={{ marginRight: 6 }} />
                  <Text style={styles.sendBtnText}>
                    Send to {selectedUserIds.size > 0 ? `${selectedUserIds.size} Friend(s)` : 'Inbox'}
                  </Text>
                </View>
              )}
            </LinearGradient>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'flex-end',
  },
  sheetContent: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    maxHeight: '80%',
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  title: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
  },
  closeBtn: {
    padding: 6,
    borderRadius: 20,
    backgroundColor: '#F1F5F9',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 12,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
    paddingVertical: 0,
  },
  centerBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  loadingText: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#1E293B',
    marginTop: 8,
  },
  emptySub: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    marginTop: 4,
    maxWidth: 240,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    marginBottom: 4,
  },
  userRowSelected: {
    backgroundColor: 'rgba(124, 58, 237, 0.08)',
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E2E8F0',
    marginRight: 12,
  },
  userInfo: {
    flex: 1,
  },
  userName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  userIdText: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: '#7C3AED',
    borderColor: '#7C3AED',
  },
  sendBtn: {
    borderRadius: 14,
    overflow: 'hidden',
    marginTop: 14,
  },
  sendBtnDisabled: {
    opacity: 0.65,
  },
  sendGradient: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
  },
});
