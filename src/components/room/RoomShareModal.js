import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  Modal,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Image,
  Linking,
  Share,
  ActivityIndicator,
} from 'react-native';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import LinearGradient from 'react-native-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil } from '../../utils/apiUtil';
import { getUserAvatar } from '../../utils/avatarUtil';
import { AlertService } from '../../utils/AlertService';

const INVITE_TABS = [
  { key: 'recently', label: 'Recently' },
  { key: 'friends', label: 'Friends' },
  { key: 'followers', label: 'Followers' },
  { key: 'room_followers', label: 'Room Followers' },
];

/**
 * Screenshot 3: "Invite your friends" popup
 * Shown both on Room Share click AND automatically when owner enters their own room!
 * Tapping Share sends a rich "Invite you to chat" + "Join the room" invite card to that user's DM.
 */
export default function RoomShareModal({
  visible,
  onClose,
  roomName = 'Yaro Voice Room',
  roomId = '',
  roomImage = '',
  roomCategory = 'Chat',
}) {
  const insets = useSafeAreaInsets() || { bottom: 0 };
  const { user: currentUser } = useContext(AuthContext) || {};
  const [activeTab, setActiveTab] = useState('recently');
  const [loading, setLoading] = useState(false);

  const [recentUsers, setRecentUsers] = useState([]);
  const [friendUsers, setFriendUsers] = useState([]);
  const [followerUsers, setFollowerUsers] = useState([]);
  const [roomFollowerUsers, setRoomFollowerUsers] = useState([]);
  const [sendingIds, setSendingIds] = useState({});
  const [sharedIds, setSharedIds] = useState({});

  const cleanRoomId = String(roomId || '').trim();
  const displayRoomName = String(roomName || 'Yaro Voice Room').trim();
  const shareUrl = `https://yaroapp.in/room/${encodeURIComponent(cleanRoomId)}`;
  const shareText = `I'm in room ${displayRoomName} ID ${cleanRoomId} in Yaro, click the link to join me!\n\n${shareUrl}`;

  const selfIds = useMemo(
    () =>
      new Set(
        [currentUser?._id, currentUser?.id, currentUser?.userId]
          .filter(Boolean)
          .map(String)
      ),
    [currentUser]
  );

  const dedupeUsers = useCallback(
    (list = []) => {
      const map = new Map();
      for (const u of list) {
        if (!u || typeof u !== 'object') continue;
        const candidateIds = [u._id, u.id, u.userId].filter(Boolean).map(String);
        if (!candidateIds.length) continue;
        if (candidateIds.some((id) => selfIds.has(id))) continue;
        const uid = String(u._id || u.id || u.userId).trim();
        if (!uid || map.has(uid)) continue;
        map.set(uid, { ...u, _uid: uid });
      }
      return Array.from(map.values());
    },
    [selfIds]
  );

  const fetchAllInviteTargets = useCallback(async () => {
    try {
      setLoading(true);
      const [convRes, friendsRes, followersRes, clubRes] = await Promise.allSettled([
        apiUtil.get('/chat/conversations', { suppressGlobalError: true }),
        apiUtil.get('/user/friends', { suppressGlobalError: true }),
        apiUtil.get('/user/followers', { suppressGlobalError: true }),
        cleanRoomId
          ? apiUtil.get(`/voice-club/rooms/${cleanRoomId}/contributors?period=all`, { suppressGlobalError: true })
          : Promise.resolve(null),
      ]);

      // 1. Recently (conversations — API returns c.participants array)
      const recents = [];
      if (convRes.status === 'fulfilled') {
        const payload = convRes.value?.data?.data ?? convRes.value?.data ?? {};
        const convList = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.conversations)
            ? payload.conversations
            : [];
        for (const c of convList) {
          if (!c || typeof c !== 'object') continue;
          let other = c.otherUser || c.participant || c.user;
          if (!other && Array.isArray(c.participants)) {
            other =
              c.participants.find((p) => {
                if (!p || typeof p !== 'object') return false;
                const pIds = [p._id, p.id, p.userId].filter(Boolean).map(String);
                return pIds.length > 0 && !pIds.some((id) => selfIds.has(id));
              }) || null;
          }
          if (other && typeof other === 'object') recents.push(other);
        }
      }

      // 2. Friends (/user/friends returns { data: { users: [...] } })
      const friends = [];
      if (friendsRes.status === 'fulfilled') {
        const fPayload = friendsRes.value?.data?.data ?? friendsRes.value?.data ?? {};
        const fList = Array.isArray(fPayload)
          ? fPayload
          : fPayload?.users || fPayload?.friends || [];
        if (Array.isArray(fList)) friends.push(...fList);
      }

      // 3. Followers (/user/followers returns { data: { users: [...] } })
      const followers = [];
      if (followersRes.status === 'fulfilled') {
        const flwPayload = followersRes.value?.data?.data ?? followersRes.value?.data ?? {};
        const flwList = Array.isArray(flwPayload)
          ? flwPayload
          : flwPayload?.users || flwPayload?.followers || [];
        if (Array.isArray(flwList)) followers.push(...flwList);
      }

      // 4. Room Followers / Contributors (with followers fallback)
      const roomFollowers = [];
      if (clubRes.status === 'fulfilled' && clubRes.value) {
        const cPayload = clubRes.value?.data?.data ?? {};
        const cList = Array.isArray(cPayload) ? cPayload : cPayload?.contributors || [];
        if (Array.isArray(cList)) {
          for (const entry of cList) {
            roomFollowers.push(entry.user || entry);
          }
        }
      }

      const dRecent = dedupeUsers(recents);
      const dFriends = dedupeUsers(friends);
      const dFollowers = dedupeUsers(followers);
      const dRoomFollowers = dedupeUsers(roomFollowers.length ? roomFollowers : followers);

      setRecentUsers(dRecent.length ? dRecent : dFriends);
      setFriendUsers(dFriends);
      setFollowerUsers(dFollowers);
      setRoomFollowerUsers(dRoomFollowers);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [cleanRoomId, dedupeUsers, selfIds]);

  useEffect(() => {
    if (visible) {
      setSharedIds({});
      setSendingIds({});
      fetchAllInviteTargets();
    }
  }, [visible, fetchAllInviteTargets]);

  const currentList = useMemo(() => {
    if (activeTab === 'friends') return friendUsers;
    if (activeTab === 'followers') return followerUsers;
    if (activeTab === 'room_followers') return roomFollowerUsers;
    return recentUsers;
  }, [activeTab, recentUsers, friendUsers, followerUsers, roomFollowerUsers]);

  const handleShareExternal = async (platform) => {
    try {
      if (platform === 'instagram') {
        const igUrl = `instagram://sharesheet?text=${encodeURIComponent(shareText)}`;
        const can = await Linking.canOpenURL(igUrl);
        if (can) await Linking.openURL(igUrl);
        else await Share.share({ title: displayRoomName, message: shareText, url: shareUrl });
      } else if (platform === 'whatsapp') {
        const waUrl = `whatsapp://send?text=${encodeURIComponent(shareText)}`;
        const can = await Linking.canOpenURL(waUrl);
        if (can) await Linking.openURL(waUrl);
        else await Share.share({ title: displayRoomName, message: shareText, url: shareUrl });
      } else if (platform === 'telegram') {
        const tgUrl = `tg://msg?text=${encodeURIComponent(shareText)}`;
        const can = await Linking.canOpenURL(tgUrl);
        if (can) await Linking.openURL(tgUrl);
        else {
          await Linking.openURL(`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareText)}`)
            .catch(() => Share.share({ title: displayRoomName, message: shareText, url: shareUrl }));
        }
      } else {
        await Share.share({ title: displayRoomName, message: shareText, url: shareUrl });
      }
    } catch (_) {}
  };

  const handleInviteFriend = async (targetUser) => {
    const uid = targetUser?._uid || String(targetUser?._id || targetUser?.id || targetUser?.userId || '');
    if (!uid || !cleanRoomId) {
      AlertService.showError('Error', 'Room ID missing for invite.');
      return;
    }

    try {
      setSendingIds((prev) => ({ ...prev, [uid]: true }));
      const res = await apiUtil.post(
        '/chat/share',
        {
          recipientIds: [uid],
          kind: 'room',
          id: cleanRoomId,
          name: displayRoomName,
          image: roomImage || '',
          category: roomCategory || 'Chat',
          url: shareUrl,
        },
        { suppressGlobalError: true }
      );

      if (res?.data?.success) {
        setSharedIds((prev) => ({ ...prev, [uid]: true }));
      } else {
        AlertService.showError('Invite Failed', res?.data?.message || 'Could not invite user.');
      }
    } catch (err) {
      AlertService.showError('Invite Failed', err?.response?.data?.message || err?.message || 'Could not send invite.');
    } finally {
      setSendingIds((prev) => ({ ...prev, [uid]: false }));
    }
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose} />

        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
          <View style={styles.handleBar} />
          <Text style={styles.title}>Invite your friends</Text>

          {/* Top External Share Icons Row matching Screenshot 3 */}
          <View style={styles.socialRow}>
            <TouchableOpacity style={styles.socialItem} onPress={() => handleShareExternal('instagram')} activeOpacity={0.8}>
              <LinearGradient colors={['#F58529', '#DD2A7B', '#8134AF']} style={styles.socialIconCircle}>
                <MaterialCommunityIcons name="instagram" size={24} color="#FFFFFF" />
              </LinearGradient>
              <Text style={styles.socialLabel}>Instagram</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.socialItem} onPress={() => handleShareExternal('whatsapp')} activeOpacity={0.8}>
              <View style={[styles.socialIconCircle, { backgroundColor: '#25D366' }]}>
                <MaterialCommunityIcons name="whatsapp" size={26} color="#FFFFFF" />
              </View>
              <Text style={styles.socialLabel}>WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.socialItem} onPress={() => handleShareExternal('telegram')} activeOpacity={0.8}>
              <View style={[styles.socialIconCircle, { backgroundColor: '#229ED9' }]}>
                <Icon name="paper-plane" size={22} color="#FFFFFF" />
              </View>
              <Text style={styles.socialLabel}>Telegram</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.socialItem} onPress={() => handleShareExternal('more')} activeOpacity={0.8}>
              <View style={[styles.socialIconCircle, { backgroundColor: '#F3F4F6' }]}>
                <Icon name="ellipsis-horizontal" size={22} color="#374151" />
              </View>
              <Text style={styles.socialLabel}>More</Text>
            </TouchableOpacity>
          </View>

          {/* Tabs: Recently | Friends | Followers | Room Followers */}
          <View style={styles.tabRow}>
            {INVITE_TABS.map((t) => {
              const active = activeTab === t.key;
              return (
                <TouchableOpacity
                  key={t.key}
                  style={styles.tabBtn}
                  onPress={() => setActiveTab(t.key)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
                  {active ? <View style={styles.tabUnderline} /> : null}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Friends List */}
          {loading ? (
            <View style={styles.centerBox}>
              <ActivityIndicator size="small" color="#7C3AED" />
            </View>
          ) : currentList.length === 0 ? (
            <View style={styles.centerBox}>
              <Icon name="people-outline" size={38} color="#CBD5E1" />
              <Text style={styles.emptyText}>No users found in this list yet.</Text>
            </View>
          ) : (
            <FlatList
              data={currentList}
              keyExtractor={(item) => item._uid}
              showsVerticalScrollIndicator={false}
              style={styles.listScroll}
              renderItem={({ item }) => {
                const uid = item._uid;
                const isSending = Boolean(sendingIds[uid]);
                const isShared = Boolean(sharedIds[uid]);
                const isFemale = String(item.gender || '').toLowerCase() === 'female';
                const hasAgeOrGender = item.age || item.gender;

                return (
                  <View style={styles.userRow}>
                    <Image source={getUserAvatar(item)} style={styles.userAvatar} />
                    <View style={styles.userMetaCol}>
                      <Text style={styles.userName} numberOfLines={1}>
                        {item.name || item.userName || 'Yaro User'}
                      </Text>
                      {hasAgeOrGender ? (
                        <View
                          style={[
                            styles.genderAgeBadge,
                            { backgroundColor: isFemale ? '#EC4899' : '#0EA5E9' },
                          ]}
                        >
                          <Text style={styles.genderAgeText}>
                            {isFemale ? '♀' : '♂'} {item.age || 18}
                          </Text>
                        </View>
                      ) : null}
                    </View>

                    <TouchableOpacity
                      style={[styles.sharePillBtn, isShared && styles.sharedPillBtn]}
                      disabled={isSending || isShared}
                      activeOpacity={0.85}
                      onPress={() => handleInviteFriend(item)}
                    >
                      {isSending ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={[styles.sharePillText, isShared && styles.sharedPillText]}>
                          {isShared ? 'Sent' : 'Share'}
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                );
              }}
            />
          )}

          {/* Bottom Cancel Button */}
          <TouchableOpacity style={styles.cancelBtn} activeOpacity={0.85} onPress={onClose}>
            <Text style={styles.cancelBtnText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  backdrop: {
    flex: 1,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    maxHeight: '78%',
  },
  handleBar: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#9CA3AF',
    alignSelf: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
    textAlign: 'center',
    marginBottom: 18,
  },
  socialRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginBottom: 18,
  },
  socialItem: {
    alignItems: 'center',
  },
  socialIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  socialLabel: {
    fontSize: 11.5,
    color: '#4B5563',
    fontWeight: '500',
  },
  tabRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
    marginBottom: 8,
  },
  tabBtn: {
    paddingVertical: 8,
    alignItems: 'center',
  },
  tabLabel: {
    fontSize: 13.5,
    fontWeight: '500',
    color: '#4B5563',
  },
  tabLabelActive: {
    fontSize: 14,
    fontWeight: '700',
    color: '#111827',
  },
  tabUnderline: {
    width: 16,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: '#7C3AED',
    marginTop: 5,
  },
  listScroll: {
    maxHeight: 280,
    minHeight: 160,
  },
  centerBox: {
    height: 200,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyText: {
    fontSize: 13,
    color: '#9CA3AF',
    marginTop: 8,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
  },
  userAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#E5E7EB',
    marginRight: 12,
  },
  userMetaCol: {
    flex: 1,
    justifyContent: 'center',
    marginRight: 10,
  },
  userName: {
    fontSize: 14.5,
    fontWeight: '500',
    color: '#1F2937',
  },
  genderAgeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 7,
    paddingVertical: 1.5,
    borderRadius: 9,
    marginTop: 4,
  },
  genderAgeText: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '700',
  },
  sharePillBtn: {
    backgroundColor: '#7C3AED',
    paddingHorizontal: 18,
    paddingVertical: 7,
    borderRadius: 18,
    minWidth: 74,
    alignItems: 'center',
  },
  sharedPillBtn: {
    backgroundColor: '#EDE9FE',
  },
  sharePillText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '600',
  },
  sharedPillText: {
    color: '#7C3AED',
  },
  cancelBtn: {
    marginTop: 12,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#F3F4F6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 15,
    fontWeight: '500',
    color: '#374151',
  },
});
