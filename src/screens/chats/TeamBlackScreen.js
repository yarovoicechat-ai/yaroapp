import React, { useState, useContext, useEffect, useCallback, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Alert,
  Image,
  Modal,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useNavigation, useRoute, useIsFocused } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { launchImageLibrary } from 'react-native-image-picker';
import Icon from 'react-native-vector-icons/Ionicons';
import { getAppTopSafeInset, getStackScreenBottomPadding } from '../../utils/safeAreaUtils';
import { AuthContext } from '../../context/AuthProvider';
import { apiUtil, API_BASE_URL } from '../../utils/apiUtil';
import { getSocket, initSocket } from '../../sockets';
import { getInstallationDeviceId } from '../../utils/deviceIdentity';
import { getUserAvatar } from '../../utils/avatarUtil';
import { AlertService } from '../../utils/AlertService';

export default function TeamBlackScreen() {
  const navigation = useNavigation();
  const route = useRoute();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const bottomPadding = getStackScreenBottomPadding(insets.bottom, 12);
  const { user, fetchUserProfile } = useContext(AuthContext);

  const [family, setFamily] = useState(route?.params?.family || user?.family || null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [messageInput, setMessageInput] = useState('');
  const [luckyModalVisible, setLuckyModalVisible] = useState(false);
  const [luckyCoins, setLuckyCoins] = useState('100');
  const [luckyPackets, setLuckyPackets] = useState('5');
  const [luckyNote, setLuckyNote] = useState('Good luck to our Family! 🎉');
  const [sendingLucky, setSendingLucky] = useState(false);
  const scrollRef = useRef(null);

  const familyId = String(route?.params?.familyId || family?._id || user?.family?._id || '');
  const familyName = family?.name || user?.family?.name || user?.familyName || 'Family Group';

  const loadChat = useCallback(async () => {
    try {
      setLoading(true);
      let targetFamily = family;
      let targetId = familyId;
      if (!targetId) {
        const myRes = await apiUtil.get('/family/my', { suppressGlobalError: true }).catch(() => null);
        targetFamily = myRes?.data?.data?.family || null;
        if (targetFamily) {
          setFamily(targetFamily);
          targetId = String(targetFamily._id);
        }
      }
      if (!targetId) {
        setMessages([]);
        return;
      }
      const msgRes = await apiUtil.get(`/family/${targetId}/messages`, { suppressGlobalError: true });
      const loaded = msgRes?.data?.data?.messages || [];
      if (msgRes?.data?.data?.family) setFamily(msgRes.data.data.family);
      setMessages(Array.isArray(loaded) ? loaded : []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [familyId, family]);

  useEffect(() => {
    if (isFocused) {
      loadChat();
    }
  }, [isFocused, loadChat]);

  useEffect(() => {
    if (!familyId) return undefined;
    let mounted = true;
    let sockRef = null;
    const onNewMessage = (msg) => {
      if (!mounted || !msg || String(msg.familyId) !== String(familyId)) return;
      setMessages((prev) => (prev.some((m) => String(m._id) === String(msg._id)) ? prev : [...prev, msg]));
      setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
    };
    const onLuckyUpdate = (updatedMsg) => {
      if (!mounted || !updatedMsg || String(updatedMsg.familyId) !== String(familyId)) return;
      setMessages((prev) => prev.map((m) => (String(m._id) === String(updatedMsg._id) ? updatedMsg : m)));
    };
    (async () => {
      const sock = getSocket() || (await initSocket());
      if (!sock || !mounted) return;
      sockRef = sock;
      sock.emit('joinFamilyChat', { familyId });
      sock.on('family:message', onNewMessage);
      sock.on('family:lucky_bag_updated', onLuckyUpdate);
    })();
    return () => {
      mounted = false;
      if (sockRef) {
        sockRef.off('family:message', onNewMessage);
        sockRef.off('family:lucky_bag_updated', onLuckyUpdate);
        sockRef.emit('leaveFamilyChat', { familyId });
      }
    };
  }, [familyId]);

  const handleSend = async () => {
    if (!messageInput.trim() || !familyId || sending) return;
    const text = messageInput.trim();
    setMessageInput('');
    setSending(true);
    try {
      const res = await apiUtil.post(`/family/${familyId}/messages`, { type: 'text', text });
      const created = res?.data?.data?.message;
      if (created) {
        setMessages((prev) => (prev.some((m) => String(m._id) === String(created._id)) ? prev : [...prev, created]));
        setTimeout(() => scrollRef.current?.scrollToEnd?.({ animated: true }), 80);
      }
    } catch (err) {
      AlertService.show('Notice', err?.response?.data?.message || 'Could not send message', 'warning');
      setMessageInput(text);
    } finally {
      setSending(false);
    }
  };

  const handlePickImage = async () => {
    if (!familyId) return;
    try {
      const result = await launchImageLibrary({ mediaType: 'photo', quality: 0.8, selectionLimit: 1 });
      if (result.didCancel || !result.assets?.[0]?.uri) return;
      const asset = result.assets[0];
      const token = await AsyncStorage.getItem('accessToken');
      const deviceId = await getInstallationDeviceId().catch(() => '');
      const ext = String(asset.fileName || asset.uri || '').split('.').pop()?.toLowerCase() || 'jpg';
      const formData = new FormData();
      formData.append('file', {
        uri: asset.uri,
        type: asset.type || `image/${ext === 'png' ? 'png' : 'jpeg'}`,
        name: asset.fileName || `fam_chat_${Date.now()}.${ext}`,
      });
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (deviceId) headers['x-device-id'] = deviceId;
      const upRes = await fetch(`${API_BASE_URL}/upload/file`, { method: 'POST', headers, body: formData });
      const upJson = await upRes.json().catch(() => null);
      const mediaUrl = upJson?.data?.url || upJson?.url;
      if (!upRes.ok || !mediaUrl) throw new Error(upJson?.message || 'Image upload failed');
      const res = await apiUtil.post(`/family/${familyId}/messages`, { type: 'image', mediaUrl, text: '' });
      const created = res?.data?.data?.message;
      if (created) {
        setMessages((prev) => (prev.some((m) => String(m._id) === String(created._id)) ? prev : [...prev, created]));
      }
    } catch (err) {
      AlertService.show('Upload Error', err?.message || 'Failed to send image', 'error');
    }
  };

  const handleSendLuckyBag = async () => {
    if (!familyId || sendingLucky) return;
    const totalCoins = Math.floor(Number(luckyCoins));
    const totalPackets = Math.floor(Number(luckyPackets));
    if (!totalCoins || totalCoins < 10) {
      AlertService.show('Invalid Amount', 'Enter at least 10 Coins for a Lucky Bag.', 'warning');
      return;
    }
    setSendingLucky(true);
    try {
      const res = await apiUtil.post(`/family/${familyId}/lucky-bag`, {
        totalCoins,
        totalPackets: Math.max(1, Math.min(20, totalPackets || 5)),
        text: luckyNote.trim() || 'Best wishes to our Family!',
      });
      const created = res?.data?.data?.message;
      if (created) {
        setMessages((prev) => (prev.some((m) => String(m._id) === String(created._id)) ? prev : [...prev, created]));
      }
      setLuckyModalVisible(false);
      fetchUserProfile?.().catch?.(() => {});
      AlertService.show('Lucky Bag Sent! 🧧', `Shared ${totalCoins} Coins with ${familyName}!`, 'success');
    } catch (err) {
      AlertService.show('Error', err?.response?.data?.message || err?.message || 'Failed to send lucky bag', 'error');
    } finally {
      setSendingLucky(false);
    }
  };

  const handleClaimLuckyBag = async (msg) => {
    if (!familyId || !msg?._id) return;
    try {
      const res = await apiUtil.post(`/family/${familyId}/lucky-bag/${msg._id}/claim`);
      const updated = res?.data?.data?.message;
      if (updated) {
        setMessages((prev) => prev.map((m) => (String(m._id) === String(updated._id) ? updated : m)));
      }
      fetchUserProfile?.().catch?.(() => {});
      AlertService.show('Claimed! 🎉', res?.data?.message || 'Coins added to your wallet!', 'success');
    } catch (err) {
      AlertService.show('Lucky Bag', err?.response?.data?.message || 'Could not claim lucky bag', 'info');
    }
  };

  const myDbId = String(user?._id || user?.id || '');

  return (
    <KeyboardAvoidingView
      style={[styles.container, { paddingTop: topSafeInset }]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <StatusBar barStyle="dark-content" backgroundColor="#F8FAFC" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn} activeOpacity={0.7}>
          <Icon name="arrow-back" size={24} color="#1E293B" />
        </TouchableOpacity>
        <View style={styles.headerTitleRow}>
          <Text style={styles.headerTitle} numberOfLines={1}>{familyName} 🏠</Text>
        </View>
        <TouchableOpacity
          style={styles.settingsBtn}
          onPress={() => navigation.navigate('FamilyScreen')}
          activeOpacity={0.7}
        >
          <Icon name="settings-outline" size={22} color="#1E293B" />
        </TouchableOpacity>
      </View>

      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 20 }]}
        showsVerticalScrollIndicator={false}
        onContentSizeChange={() => scrollRef.current?.scrollToEnd?.({ animated: false })}
      >
        <Text style={styles.bannerSubtitle}>Welcome to {familyName} group chat!</Text>

        {loading ? (
          <ActivityIndicator size="large" color="#7C3AED" style={{ marginTop: 40 }} />
        ) : !familyId ? (
          <View style={styles.emptyContainer}>
            <Icon name="shield-outline" size={46} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Join a Family First</Text>
            <Text style={styles.emptySub}>Join or create a Family Guild to unlock live group chat and Lucky Bags.</Text>
            <TouchableOpacity
              onPress={() => navigation.navigate('FamilyScreen')}
              style={{ marginTop: 14, backgroundColor: '#7C3AED', paddingHorizontal: 18, paddingVertical: 10, borderRadius: 20 }}
            >
              <Text style={{ color: '#FFF', fontWeight: '700' }}>Open Family Guilds</Text>
            </TouchableOpacity>
          </View>
        ) : messages.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Icon name="chatbubbles-outline" size={46} color="#94A3B8" />
            <Text style={styles.emptyTitle}>No messages yet</Text>
            <Text style={styles.emptySub}>Send a message or Lucky Coin Bag to start chatting with your family!</Text>
          </View>
        ) : (
          messages.map((msg) => {
            if (msg.type === 'system') {
              return (
                <View key={msg._id} style={{ alignItems: 'center', marginVertical: 8 }}>
                  <Text style={{ fontSize: 11, color: '#64748B', backgroundColor: '#E2E8F0', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 }}>
                    {msg.text}
                  </Text>
                </View>
              );
            }
            const senderObj = msg.sender || {};
            const isMe = Boolean(myDbId && String(senderObj._id || senderObj) === myDbId);
            const timeLabel = msg.createdAt ? new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';

            if (msg.type === 'lucky_bag') {
              const bag = msg.luckyBag || {};
              const claims = bag.claims || [];
              const claimedByMe = claims.find((c) => String(c.user) === myDbId);
              const packetsLeft = Math.max(0, (bag.totalPackets || 0) - claims.length);
              return (
                <View key={msg._id} style={styles.msgBlock}>
                  <Text style={styles.timestampCenter}>{timeLabel}</Text>
                  <TouchableOpacity
                    activeOpacity={0.85}
                    onPress={() => handleClaimLuckyBag(msg)}
                    style={{
                      backgroundColor: packetsLeft > 0 && !claimedByMe ? '#DC2626' : '#F97316',
                      borderRadius: 16,
                      padding: 14,
                      maxWidth: '82%',
                      alignSelf: isMe ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Image source={require('../../assets/icons/coin.png')} style={{ width: 32, height: 32 }} resizeMode="contain" />
                      <View style={{ flex: 1 }}>
                        <Text style={{ color: '#FEF08A', fontWeight: '800', fontSize: 14 }}>
                          {senderObj.name || 'Member'}'s Lucky Bag 🧧
                        </Text>
                        <Text style={{ color: '#FFF', fontSize: 12, marginTop: 2 }}>{msg.text || 'Tap to claim coins!'}</Text>
                      </View>
                    </View>
                    <Text style={{ color: 'rgba(255,255,255,0.9)', fontSize: 11, marginTop: 8, fontWeight: '600' }}>
                      {claimedByMe
                        ? `Claimed ${claimedByMe.amount} Coins ✓`
                        : packetsLeft > 0
                        ? `${packetsLeft}/${bag.totalPackets} left • Tap to Claim!`
                        : 'All packets claimed'}
                    </Text>
                  </TouchableOpacity>
                </View>
              );
            }

            return (
              <View key={msg._id} style={styles.msgBlock}>
                <Text style={styles.timestampCenter}>{timeLabel}</Text>
                {isMe ? (
                  <View style={styles.myBubbleRow}>
                    <View style={styles.myBubble}>
                      {msg.mediaUrl ? (
                        <Image source={{ uri: msg.mediaUrl }} style={{ width: 180, height: 180, borderRadius: 12, marginBottom: msg.text ? 6 : 0 }} resizeMode="cover" />
                      ) : null}
                      {msg.text ? <Text style={styles.myBubbleText}>{msg.text}</Text> : null}
                    </View>
                  </View>
                ) : (
                  <View style={styles.assistantMsgRow}>
                    <Image
                      source={getUserAvatar({ avatar: senderObj.avatar || senderObj.image, gender: senderObj.gender })}
                      style={styles.assistantAvatar}
                    />
                    <View style={[styles.assistantBubbleContent, { marginLeft: 10, flex: 1 }]}>
                      <View style={[styles.assistantHeaderRow, { flexDirection: 'row', alignItems: 'center', marginBottom: 4 }]}>
                        <Text style={[styles.assistantName, { fontWeight: '700', color: '#0F172A', marginRight: 6 }]}>{senderObj.name || 'Member'}</Text>
                        <View style={styles.levelBadge}>
                          <Text style={styles.levelBadgeText}>Lv.{senderObj.level || 1}</Text>
                        </View>
                      </View>
                      <View style={styles.assistantBubble}>
                        {msg.mediaUrl ? (
                          <Image source={{ uri: msg.mediaUrl }} style={{ width: 180, height: 180, borderRadius: 12, marginBottom: msg.text ? 6 : 0 }} resizeMode="cover" />
                        ) : null}
                        {msg.text ? <Text style={styles.bubbleBodyText}>{msg.text}</Text> : null}
                      </View>
                    </View>
                  </View>
                )}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Bottom Chat Bar */}
      <View style={[styles.bottomInputBar, { paddingBottom: bottomPadding }]}>
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            placeholder="Type a message"
            placeholderTextColor="#94A3B8"
            value={messageInput}
            onChangeText={setMessageInput}
            onSubmitEditing={handleSend}
          />
          <TouchableOpacity
            style={[styles.sendCircle, { backgroundColor: '#7C3AED' }]}
            onPress={handleSend}
            disabled={sending}
            activeOpacity={0.8}
          >
            <Icon name="arrow-forward" size={18} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        {/* Action icons row */}
        <View style={styles.actionIconsRow}>
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7} onPress={handlePickImage}>
            <Icon name="image-outline" size={24} color="#64748B" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionBtn} activeOpacity={0.7} onPress={() => setLuckyModalVisible(true)}>
            <Image source={require('../../assets/icons/coin.png')} style={{ width: 22, height: 22 }} resizeMode="contain" />
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionBtn}
            activeOpacity={0.7}
            onPress={() => navigation.navigate('FamilyScreen')}
          >
            <Icon name="shield-outline" size={23} color="#7C3AED" />
          </TouchableOpacity>
        </View>
      </View>

      {/* Lucky Bag Modal */}
      <Modal visible={luckyModalVisible} transparent animationType="slide" onRequestClose={() => setLuckyModalVisible(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 }}>
          <View style={{ backgroundColor: '#FFF', borderRadius: 20, padding: 18 }}>
            <Text style={{ fontSize: 17, fontWeight: '800', color: '#0F172A', marginBottom: 12 }}>Send Family Lucky Bag 🧧</Text>
            <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>Total Coins (Min 10)</Text>
            <TextInput
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 10, marginBottom: 10, color: '#0F172A' }}
              keyboardType="numeric"
              value={luckyCoins}
              onChangeText={setLuckyCoins}
            />
            <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>Number of Packets (1-20)</Text>
            <TextInput
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 10, marginBottom: 10, color: '#0F172A' }}
              keyboardType="numeric"
              value={luckyPackets}
              onChangeText={setLuckyPackets}
            />
            <Text style={{ fontSize: 12, color: '#64748B', marginBottom: 4 }}>Blessing Note</Text>
            <TextInput
              style={{ borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 12, padding: 10, marginBottom: 14, color: '#0F172A' }}
              value={luckyNote}
              onChangeText={setLuckyNote}
            />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                onPress={() => setLuckyModalVisible(false)}
                style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: '#F1F5F9', alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '700', color: '#475569' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleSendLuckyBag}
                disabled={sendingLucky}
                style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: '#DC2626', alignItems: 'center' }}
              >
                <Text style={{ fontWeight: '700', color: '#FFF' }}>{sendingLucky ? 'Sending...' : 'Send Bag'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E2E8F0',
  },
  backBtn: {
    width: 40,
    height: 40,
    justifyContent: 'center',
  },
  headerTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  settingsBtn: {
    width: 40,
    height: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
  },
  bannerSubtitle: {
    textAlign: 'center',
    fontSize: 13,
    color: '#64748B',
    marginBottom: 8,
  },
  msgBlock: {
    marginBottom: 16,
  },
  timestampCenter: {
    textAlign: 'center',
    fontSize: 11,
    color: '#94A3B8',
    marginBottom: 10,
  },
  assistantMsgRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  assistantAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#FED7AA',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  avatarEmoji: {
    fontSize: 22,
  },
  assistantBubbleContent: {
    flex: 1,
  },
  assistantHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  assistantName: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
    marginRight: 6,
  },
  levelBadge: {
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginRight: 4,
  },
  levelBadgeText: {
    fontSize: 10,
    color: '#64748B',
  },
  tagBadge: {
    backgroundColor: '#F3E8FF',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
    marginRight: 4,
  },
  tagBadgeText: {
    fontSize: 10,
    color: '#7C3AED',
  },
  tagBadgeGold: {
    backgroundColor: '#FEF3C7',
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  tagBadgeGoldText: {
    fontSize: 10,
    color: '#D97706',
  },
  assistantBubble: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderTopLeftRadius: 4,
    padding: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 2,
  },
  bubbleBodyText: {
    fontSize: 14,
    color: '#1E293B',
    lineHeight: 20,
    marginBottom: 8,
  },
  checkDetailsLink: {
    fontSize: 13,
    color: '#3B82F6',
    fontWeight: '600',
  },
  myBubbleRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  myBubble: {
    backgroundColor: '#7C3AED',
    borderRadius: 16,
    borderTopRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 10,
    maxWidth: '80%',
  },
  myBubbleText: {
    fontSize: 14,
    color: '#FFFFFF',
  },
  bottomInputBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E2E8F0',
    paddingTop: 8,
    paddingHorizontal: 16,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 24,
    paddingHorizontal: 14,
    height: 44,
  },
  textInput: {
    flex: 1,
    fontSize: 14,
    color: '#0F172A',
    paddingVertical: 0,
  },
  iconInsideInput: {
    paddingHorizontal: 6,
  },
  sendCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#C084FC',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionIconsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 8,
  },
  actionBtn: {
    padding: 8,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 50,
    paddingHorizontal: 24,
  },
  emptyTitle: {
    marginTop: 12,
    fontSize: 16,
    fontWeight: '700',
    color: '#475569',
  },
  emptySub: {
    marginTop: 6,
    fontSize: 13,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
