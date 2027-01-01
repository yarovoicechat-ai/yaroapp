






import React, { useContext, useEffect, useState, useRef, useMemo, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Image,
  ScrollView,
  FlatList,
  TouchableOpacity,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Modal,
  Clipboard,
  View as ScreenBackgroundView,
  StatusBar as ScreenBackgroundStatusBar,
  StyleSheet as ScreenBackgroundStyleSheet
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/MaterialIcons';
import Ionicons from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiUtil } from '../../utils/apiUtil';
import { AuthContext } from '../../context/AuthProvider';
import { getSocket } from '../../sockets';
import { AlertService } from '../../utils/AlertService';
import GiftMedia from '../../components/GiftMedia';
import { resolveGiftVisual } from '../../components/gift/giftMediaUtils';
import { getUserAvatar } from '../../utils/avatarUtil';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getAppTopSafeInset } from '../../utils/safeAreaUtils';
import ChatGiftModal from '../../components/chat/ChatGiftModal';
import ChatSafetyMenu from '../../components/chat/ChatSafetyMenu';
import { formatMessageTime, formatLastSeen, formatMessageDateDivider } from '../../utils/chatTimeUtil';

const { width } = Dimensions.get('window');
const SCREEN_WIDTH = width;
const getEntityIds = (entity) => {
  if (entity == null) return [];
  if (typeof entity !== 'object') return [String(entity)];
  return [entity._id, entity.id, entity.userId].filter(Boolean).map(String);
};

const getMessageKey = (message) => message?.transactionId
  ? `gift:${message.transactionId}`
  : String(message?._id || message?.id || '');

const Massage = ({ route }) => {
  const navigation = useNavigation();
  const isFocused = useIsFocused();
  const insets = useSafeAreaInsets();
  const topSafeInset = getAppTopSafeInset(insets.top);
  const { user, fetchUserProfile } = useContext(AuthContext);
  const scrollViewRef = React.useRef();

  const routeParams = route.params || {};
  const routeConversationId = routeParams.conversationId;
  const otherUser = routeParams.otherUser || routeParams.user || routeParams.chatUser || {};
  const lastMessageTime = routeParams.lastMessageTime;
  const hostTypes = otherUser?.hostTypes || [];
  const isPaidChatHost = Boolean(
    otherUser?.isHost ||
    otherUser?.isApprovedHost ||
    otherUser?.isHostApproved ||
    otherUser?.hostingApproved ||
    String(otherUser?.hostStatus || '').toLowerCase() === 'approved' ||
    ['host', 'agency'].includes(String(otherUser?.role || '').toLowerCase()) ||
    (Array.isArray(hostTypes) && hostTypes.some(type => ['voice', 'video', 'voice_call', 'video_call', 'call', 'audio'].includes(String(type).toLowerCase())))
  );

  const isMongoId = (value) => /^[a-f\d]{24}$/i.test(String(value || ''));
  const [conversationId, setConversationId] = useState(() =>
    isMongoId(routeConversationId) ? String(routeConversationId) : null
  );
  const [resolvingConversation, setResolvingConversation] = useState(!isMongoId(routeConversationId));

  const [messages, setMessages] = useState([]);
  const readContextRef = useRef({});
  readContextRef.current = { conversationId, userId: String(user?._id || user?.id || ''), isFocused };
  const seenMessageIdsRef = useRef(new Set());
  const viewabilityConfig = useRef({ itemVisiblePercentThreshold: 75, minimumViewTime: 500 }).current;
  const onViewableMessagesChanged = useRef(({ viewableItems }) => {
    const context = readContextRef.current;
    if (!context.isFocused || !context.conversationId) return;
    const ids = viewableItems.map(({ item }) => item).filter(item =>
      /^[a-f\d]{24}$/i.test(String(item?._id || '')) &&
      String(item.sender?._id || item.sender) !== context.userId && item.status !== 'seen' &&
      !seenMessageIdsRef.current.has(String(item._id))
    ).map(item => String(item._id));
    if (!ids.length) return;
    ids.forEach(id => seenMessageIdsRef.current.add(id));
    apiUtil.post('/chat/seen', { conversationId: context.conversationId, messageIds: ids })
      .catch(() => ids.forEach(id => seenMessageIdsRef.current.delete(id)));
  }).current;
  const [inputText, setInputText] = useState(
    () => (routeParams.prefillText ? String(routeParams.prefillText) : '')
  );
  const [replyingToMessage, setReplyingToMessage] = useState(null);
  const [selectedMessageAction, setSelectedMessageAction] = useState(null);
  const [menuVisible, setMenuVisible] = useState(false);
  const [showGiftModal, setShowGiftModal] = useState(false);
  const [sendingGift, setSendingGift] = useState(false);
  const [gifts, setGifts] = useState([]);
  const [loadingGifts, setLoadingGifts] = useState(false);
  const [activeTab, setActiveTab] = useState('Popular');
  const [selectedGift, setSelectedGift] = useState(null);
  const [selectedQuantity, setSelectedQuantity] = useState(1);
  const [activeGift, setActiveGift] = useState(null);
  const [inputBarHeight, setInputBarHeight] = useState(76);
  const giftTimerRef = useRef(null);
  const activeGiftVisual = resolveGiftVisual(activeGift?.gift || activeGift || {});

  const receiverId = otherUser?._id || otherUser?.id || otherUser?.userId;
  useEffect(() => {
    let isCurrent = true;
    if (isMongoId(routeConversationId)) {
      setConversationId(String(routeConversationId));
      setResolvingConversation(false);
      return () => { isCurrent = false; };
    }
    setConversationId(null);
    if (!receiverId) {
      setResolvingConversation(false);
      return () => { isCurrent = false; };
    }
    setResolvingConversation(true);
    apiUtil.post('/chat/conversations', { receiverId })
      .then((response) => {
        const resolvedId = response.data?.data?.conversation?._id || response.data?.data?._id;
        if (isCurrent && resolvedId) setConversationId(String(resolvedId));
      })
      .catch((error) => {
        if (isCurrent) {
          AlertService.show('Chat unavailable', error.response?.data?.message || 'Could not open this private chat.', 'error');
        }
      })
      .finally(() => {
        if (isCurrent) setResolvingConversation(false);
      });
    return () => { isCurrent = false; };
  }, [routeConversationId, receiverId]);

  const categories = useMemo(() => {
    const catalogCategories = gifts
      .map((gift) => typeof gift.category === 'string' ? gift.category.trim() : gift.category?.name?.trim())
      .filter(Boolean);
    return ['Popular', ...Array.from(new Set(catalogCategories)).filter(name => !['all', 'popular'].includes(name.toLowerCase()))];
  }, [gifts]);
  const comboQuantities = [1, 10, 99, 520];

  const fetchGifts = async () => {
    setLoadingGifts(true);
    try {
      const res = await apiUtil.get('/gifts');
      if (res.data?.success && Array.isArray(res.data.data)) {
        setGifts(res.data.data);
      } else {
        setGifts([]);
      }
    } catch (err) {
      console.log('Error fetching gifts in ChatScreen:', err.message);
      setGifts([]);
    } finally {
      setLoadingGifts(false);
    }
  };

  useEffect(() => {
    fetchGifts();
  }, []);

  const getFilteredGifts = () => {
    if (!activeTab || ['all', 'popular'].includes(activeTab.toLowerCase())) return gifts;
    return gifts.filter((gift) => {
      const cat = typeof gift.category === 'string' ? gift.category : gift.category?.name || '';
      return cat.toLowerCase() === activeTab.toLowerCase();
    });
  };

  const receiverImage = getUserAvatar(otherUser);

  const appendGiftMessage = useCallback((giftPayload, fallbackGift = null) => {
    const transactionId = giftPayload?.transactionId || giftPayload?.id;
    if (!transactionId) return;
    const giftDetails = giftPayload?.gift || fallbackGift || giftPayload;
    const sender = giftPayload?.sender || {};
    const senderId = sender.id || sender._id || sender.userId || giftPayload?.senderId || '';
    const message = {
      _id: `gift-${transactionId}`,
      transactionId: String(transactionId),
      type: 'gift',
      sender: String(senderId),
      senderName: sender.name || (String(senderId) === String(user?._id || user?.id || user?.userId) ? user?.name : otherUser?.name),
      gift: giftDetails,
      giftName: giftDetails?.name || 'Gift',
      quantity: Number(giftPayload?.quantity || giftPayload?.count || 1),
      updatedAt: giftPayload?.createdAt || giftPayload?.sentAt || new Date().toISOString(),
    };
    setMessages((previous) => {
      if (previous.some((item) => String(item.transactionId || item._id) === String(transactionId))) return previous;
      return [...previous, message];
    });
  }, [otherUser?.name, user?._id, user?.id, user?.name, user?.userId]);

  const [otherUserState, setOtherUserState] = useState(() => ({
    ...otherUser,
    isOnline: Boolean(otherUser?.isOnline),
    lastOnline: otherUser?.lastOnline || otherUser?.lastActiveAt || lastMessageTime || null,
  }));

  useEffect(() => {
    if (otherUser && typeof otherUser === 'object' && Object.keys(otherUser).length > 0) {
      setOtherUserState(prev => ({
        ...prev,
        ...otherUser,
        isOnline: otherUser.isOnline !== undefined ? Boolean(otherUser.isOnline) : prev.isOnline,
        lastOnline: otherUser.lastOnline || otherUser.lastActiveAt || prev.lastOnline,
      }));
    }
  }, [otherUser]);

  useEffect(() => {
    if (!conversationId) return undefined;
    const fetchMessages = async () => {
      const [messagesResult, sentGiftsResult, receivedGiftsResult] = await Promise.allSettled([
        apiUtil.get(`/chat/messages?conversationId=${conversationId}`),
        apiUtil.get('/gifts/sent', { params: { limit: 100 } }),
        apiUtil.get('/gifts/received', { params: { limit: 100 } }),
      ]);

      const resData = messagesResult.status === 'fulfilled' ? messagesResult.value.data?.data : null;
      const messages = Array.isArray(resData?.messages)
        ? resData.messages
        : (Array.isArray(resData) ? resData : (messagesResult.status === 'fulfilled' ? messagesResult.value.data?.messages || [] : []));
      if (resData?.otherParticipant) {
        const op = resData.otherParticipant;
        setOtherUserState(prev => ({
          ...prev,
          ...op,
          isOnline: op.isOnline !== undefined ? Boolean(op.isOnline) : prev.isOnline,
          lastOnline: op.lastOnline || prev.lastOnline,
        }));
      }
      if (messagesResult.status === 'rejected') {
        console.error('Error fetching messages:', messagesResult.reason?.message);
      }

      const sentTransactions = sentGiftsResult.status === 'fulfilled'
        ? sentGiftsResult.value.data?.data?.transactions || []
        : [];
      const receivedTransactions = receivedGiftsResult.status === 'fulfilled'
        ? receivedGiftsResult.value.data?.data?.transactions || []
        : [];
      const currentIds = new Set(getEntityIds(user));
      const otherIds = new Set(getEntityIds(otherUser));
      const giftMessages = [];

      const appendHistoryGift = (transaction, direction) => {
        if (!transaction || transaction.roomId || transaction.callId) return;
        const counterpart = direction === 'sent'
          ? transaction.receiverId || transaction.receiver
          : transaction.senderId || transaction.sender;
        const counterpartIds = getEntityIds(counterpart);
        const receiverIds = Array.isArray(transaction.receiverIds)
          ? transaction.receiverIds.flatMap(getEntityIds)
          : [];
        const matchesConversation = direction === 'sent'
          ? counterpartIds.some((id) => otherIds.has(id)) || receiverIds.some((id) => otherIds.has(id))
          : counterpartIds.some((id) => otherIds.has(id));
        if (!matchesConversation) return;

        const transactionId = transaction.transactionId || transaction._id || transaction.id;
        if (!transactionId) return;
        const sender = direction === 'sent' ? user : (transaction.senderId || transaction.sender || {});
        const receiver = direction === 'sent' ? counterpart : user;
        const senderIds = direction === 'sent' ? [...currentIds] : getEntityIds(sender);
        const gift = transaction.giftId || transaction.gift || {};
        giftMessages.push({
          _id: `gift-${transactionId}`,
          transactionId: String(transactionId),
          type: 'gift',
          sender: senderIds[0] || '',
          senderName: sender?.name || (direction === 'sent' ? user?.name : otherUser?.name),
          receiverId: getEntityIds(receiver)[0] || '',
          receiverName: receiver?.name || (direction === 'sent' ? otherUser?.name : user?.name),
          gift,
          giftName: gift.name || transaction.meta?.giftName || 'Gift',
          quantity: Number(transaction.quantity) || 1,
          createdAt: transaction.createdAt || transaction.updatedAt,
          updatedAt: transaction.createdAt || transaction.updatedAt,
        });
      };

      sentTransactions.forEach((transaction) => appendHistoryGift(transaction, 'sent'));
      receivedTransactions.forEach((transaction) => appendHistoryGift(transaction, 'received'));

      console.log('Fetched chat messages and conversation gift history:', messages.length, giftMessages.length);
      let hiddenSet = new Set();
      try {
        const rawHidden = await AsyncStorage.getItem(`hidden_chat_msgs:${conversationId || 'global'}`);
        const parsedHidden = rawHidden ? JSON.parse(rawHidden) : [];
        if (Array.isArray(parsedHidden)) {
          hiddenSet = new Set(parsedHidden.map(String));
        }
      } catch (_) {}
      setMessages((previous) => {
        const merged = new Map();
        [...messages, ...giftMessages, ...previous].forEach((message) => {
          const key = getMessageKey(message);
          const mId = String(message?._id || message?.id || '');
          if (key && !hiddenSet.has(mId)) merged.set(key, message);
        });
        return [...merged.values()].sort((a, b) => {
          const aTime = new Date(a.createdAt || a.sentAt || a.timestamp || a.updatedAt || 0).getTime();
          const bTime = new Date(b.createdAt || b.sentAt || b.timestamp || b.updatedAt || 0).getTime();
          return aTime - bTime;
        });
      });
    };
    fetchMessages();

    const socket = getSocket();
    if (!socket) return;

    console.log('Socket connected:', socket.id);
    socket.emit('joinConversation', { conversationId });
    console.log('Joined conversation:', conversationId);

    const targetOtherIds = new Set([
      String(otherUser?._id || ''),
      String(otherUser?.id || ''),
      String(otherUser?.userId || ''),
    ].filter(Boolean));

    const handleUserOnline = (data) => {
      const uid = String(data?.userId || data?.id || data || '');
      if (targetOtherIds.has(uid)) {
        setOtherUserState(prev => ({ ...prev, isOnline: true }));
      }
    };

    const handleUserOffline = (data) => {
      const uid = String(data?.userId || data?.id || '');
      if (targetOtherIds.has(uid)) {
        setOtherUserState(prev => ({
          ...prev,
          isOnline: false,
          lastOnline: data?.lastOnline || new Date().toISOString(),
        }));
      }
    };

    socket.on('userOnline', handleUserOnline);
    socket.on('userOffline', handleUserOffline);

    const handleNewMessage = ({ conversationId: convId, message: msgWrapper }) => {
      console.log('New message event received:', { convId, msgWrapper });
      if (convId === conversationId) {
        const newMsg = msgWrapper?.message || msgWrapper;
        if (newMsg) {
          if (!newMsg.createdAt && !newMsg.timestamp) {
            newMsg.createdAt = new Date().toISOString();
          }
          console.log('Adding new message:', newMsg);
          setMessages(prev => {
            if (prev.some((existing) => String(existing._id || existing.id) === String(newMsg._id || newMsg.id))) {
              return prev;
            }
            const updated = [...prev, newMsg];
            return updated.sort((a, b) => {
              const aTime = new Date(a.createdAt || a.sentAt || a.timestamp || a.updatedAt || 0).getTime();
              const bTime = new Date(b.createdAt || b.sentAt || b.timestamp || b.updatedAt || 0).getTime();
              return aTime - bTime;
            });
          });
          const senderId = String(newMsg.sender?._id || newMsg.sender?.id || newMsg.sender || '');
          if (targetOtherIds.has(senderId)) {
            setOtherUserState(prev => ({
              ...prev,
              lastOnline: newMsg.createdAt || new Date().toISOString(),
            }));
          }
        }
      }
    };
    socket.on('newMessageNotification', handleNewMessage);

    const handleMessagesSeen = ({ conversationId: seenConvId, id: seenById, messageIds }) => {
      console.log('Messages seen event:', { seenConvId, seenById });
      if (seenConvId === conversationId && otherUser?._id && seenById === otherUser._id) {
        setMessages(prev =>
          prev.map(msg => !messageIds || messageIds.includes(String(msg._id)) ? { ...msg, status: 'seen' } : msg)
        );
      }
    };
    socket.on('messagesSeen', handleMessagesSeen);

    const handleGiftReceived = (gift) => {
      if (!gift) return;
      const currentUserIds = [user?._id, user?.userId, user?.id].filter(Boolean).map(String);
      const otherUserIds = [otherUser?._id, otherUser?.userId, otherUser?.id].filter(Boolean).map(String);
      const sender = gift.sender || {};
      const receiver = gift.receiver || {};
      const senderIds = [gift.senderId, sender.id, sender._id, sender.userId].filter(Boolean).map(String);
      const receiverIds = [
        gift.receiverId,
        receiver.id,
        receiver._id,
        receiver.userId,
        ...(Array.isArray(gift.receivers) ? gift.receivers.flatMap((item) => [item.id, item._id, item.userId]) : []),
      ].filter(Boolean).map(String);
      const isThisConversation =
        (senderIds.some((id) => currentUserIds.includes(id)) && receiverIds.some((id) => otherUserIds.includes(id))) ||
        (senderIds.some((id) => otherUserIds.includes(id)) && receiverIds.some((id) => currentUserIds.includes(id)));
      if (!isThisConversation) return;

      const giftDetails = gift.gift || gift;
      setActiveGift({
        ...giftDetails,
        gift: giftDetails,
        count: gift.quantity || gift.count || 1,
        senderId: sender.id || sender.userId || gift.senderId,
        receiverId: receiver.id || receiver.userId || gift.receiverId,
      });
      appendGiftMessage(gift, giftDetails);
      if (giftTimerRef.current) clearTimeout(giftTimerRef.current);
      giftTimerRef.current = setTimeout(() => setActiveGift(null), 3000);
    };

    socket.on('giftReceived', handleGiftReceived);
    socket.on('gift:received', handleGiftReceived);

    const handleMessageDeleted = ({ messageId }) => {
      if (messageId) {
        setMessages((prev) => prev.filter((m) => String(m._id || m.id) !== String(messageId)));
      }
    };
    socket.on('messageDeleted', handleMessageDeleted);

    return () => {
      console.log('Cleaning up socket listeners');
      if (giftTimerRef.current) clearTimeout(giftTimerRef.current);
      socket.off('userOnline', handleUserOnline);
      socket.off('userOffline', handleUserOffline);
      socket.off('newMessageNotification', handleNewMessage);
      socket.off('messagesSeen', handleMessagesSeen);
      socket.off('giftReceived', handleGiftReceived);
      socket.off('gift:received', handleGiftReceived);
      socket.off('messageDeleted', handleMessageDeleted);
      socket.emit('exitChat', { conversationId });
    };
  }, [appendGiftMessage, conversationId, user, otherUser]);

  const scrollToBottom = useCallback((animated = true) => {
    requestAnimationFrame(() => {
      scrollViewRef.current?.scrollToEnd({ animated });
    });
  }, []);

  // Mark all unread messages in this conversation as seen immediately when focused
  // and whenever new incoming messages arrive while viewing the conversation.
  const latestMessageId = messages.length > 0 ? String(messages[messages.length - 1]?._id || messages[messages.length - 1]?.id || '') : '';
  useEffect(() => {
    if (!isFocused || !conversationId) return;
    apiUtil.post('/chat/seen', { conversationId }).catch(() => {});
  }, [isFocused, conversationId, latestMessageId]);

  useEffect(() => {
    if (messages.length > 0) {
      scrollToBottom(true);
    }
  }, [messages.length, latestMessageId, scrollToBottom]);

  useEffect(() => {
    const showSub = Keyboard.addListener('keyboardDidShow', () => {
      scrollToBottom(true);
      setTimeout(() => scrollToBottom(true), 120);
    });
    return () => showSub.remove();
  }, [scrollToBottom]);

  const handleCopyMessage = (msg) => {
    setSelectedMessageAction(null);
    const text = msg?.content || msg?.text || '';
    if (text) {
      Clipboard.setString(text);
      AlertService.show('Copied', 'Message copied to clipboard', 'info');
    }
  };

  const handleStartReply = (msg) => {
    setSelectedMessageAction(null);
    setReplyingToMessage(msg);
  };

  const handleDeleteMessageForMe = async (msg) => {
    const target = msg || selectedMessageAction;
    setSelectedMessageAction(null);
    const msgId = String(target?._id || target?.id || '');
    if (!msgId) return;

    setMessages((prev) => prev.filter((m) => String(m._id || m.id) !== msgId));
    try {
      const storageKey = `hidden_chat_msgs:${conversationId || 'global'}`;
      const raw = await AsyncStorage.getItem(storageKey);
      const list = raw ? JSON.parse(raw) : [];
      if (Array.isArray(list) && !list.includes(msgId)) {
        list.push(msgId);
        await AsyncStorage.setItem(storageKey, JSON.stringify(list.slice(-500)));
      }
    } catch (_) {}
  };

  const handleDeleteMessage = async (msg) => {
    const target = msg || selectedMessageAction;
    setSelectedMessageAction(null);
    const msgId = target?._id || target?.id;
    if (!msgId) return;

    setMessages((prev) => prev.filter((m) => String(m._id || m.id) !== String(msgId)));
    try {
      await apiUtil.delete(`/chat/messages/${msgId}`);
    } catch (err) {
      console.log('Error deleting chat message:', err?.message);
    }
  };

  const handleSend = async () => {
    const messageContentToSend = inputText.trim();
    if (!messageContentToSend) return;
    if (!conversationId || resolvingConversation) {
      AlertService.show('Chat is opening', 'Please wait a moment and try again.', 'info');
      return;
    }

    if (messageContentToSend.length > 200) {
      AlertService.show('Limit Exceeded', '1 message me maximum 200 characters hi bhej sakte hain.', 'error');
      return;
    }

    const userBalance = Number(user?.coins || 0);
    const isSenderExempt = ['admin', 'superadmin', 'root'].includes(String(user?.role || '').toLowerCase());
    const paidChat = isPaidChatHost && !isSenderExempt;
    if (paidChat && userBalance < 2) {
      AlertService.show(
        'Insufficient Coins',
        'A message to a host costs 2 Coins. Please recharge your wallet.',
        'error',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Recharge', onPress: () => navigation.navigate('Recharge') },
        ]
      );
      return;
    }

    const targetReceiverId = otherUser?._id || otherUser?.id || otherUser?.userId || route.params?.otherUser?._id || route.params?.otherUser?.id;
    if (!targetReceiverId) {
      AlertService.show('Error', 'Recipient not found', 'error');
      return;
    }

    const replyPayload = replyingToMessage ? {
      id: replyingToMessage._id || replyingToMessage.id,
      senderName: String(replyingToMessage.sender?._id || replyingToMessage.sender?.id || replyingToMessage.sender) === String(user?._id || user?.id)
        ? (user?.name || 'You')
        : (otherUserState?.name || otherUser?.name || 'User'),
      content: replyingToMessage.content || replyingToMessage.text || (replyingToMessage.type === 'gift' ? `[Gift: ${replyingToMessage.giftName || 'Gift'}]` : ''),
    } : undefined;

    setReplyingToMessage(null);

    const now = new Date();
    const nowIso = now.toISOString();
    const tempMessage = {
      _id: `temp-${now.getTime()}`,
      sender: user._id || user.id,
      content: messageContentToSend,
      replyTo: replyPayload,
      status: 'sending',
      createdAt: nowIso,
      updatedAt: nowIso,
      timestamp: now.getTime(),
    };

    setMessages(prev => [...prev, tempMessage]);
    setInputText('');

    try {
      const res = await apiUtil.post('/chat/send', {
        receiverId: targetReceiverId,
        receiver: targetReceiverId,
        recipientId: targetReceiverId,
        content: messageContentToSend,
        replyTo: replyPayload,
        conversationId,
        requestId: tempMessage._id,
      });

      const { message: msgWrapper } = res.data?.data || {};
      const sentMessage = msgWrapper?.message || msgWrapper || res.data?.data;

      console.log('Message sent response:', sentMessage);

      if (sentMessage) {
        setMessages(prev =>
          prev.map(msg => (msg._id === tempMessage._id ? { ...tempMessage, ...sentMessage, status: 'sent' } : msg))
        );
      } else {
        setMessages(prev =>
          prev.map(msg => (msg._id === tempMessage._id ? { ...msg, status: 'sent' } : msg))
        );
      }
      if (fetchUserProfile) fetchUserProfile();
    } catch (err) {
      console.error('Send message error:', err?.response?.data || err.message);
      const isViolation = err.response?.data?.code === 'CHAT_CONTENT_VIOLATION';
      if (isViolation) {
        setMessages(prev => prev.filter(msg => msg._id !== tempMessage._id));
        AlertService.show(
          'Message Not Allowed',
          'Sharing phone numbers, social media handles, messaging-app contact details, or external links is not allowed.',
          'error'
        );
      } else {
        setMessages(prev =>
          prev.map(msg =>
            msg._id === tempMessage._id ? { ...msg, status: 'failed' } : msg
          )
        );
        AlertService.show('Failed to send', err.response?.data?.message || 'Could not send message', 'error');
      }
    }
  };

  const handleGoBack = () => {
    const socket = getSocket();
    if (socket) {
      socket.emit('exitChat', { conversationId });
    }
    navigation.goBack();
  };

  const handleBlockUser = () => {
    AlertService.show(
      "Block User",
      `Are you sure you want to block ${otherUser?.name || 'this user'}?`,
      'info',
      [
        { text: "Cancel", style: "cancel" },
        { text: "Block", style: "destructive", onPress: confirmBlockUser }
      ]
    );
  };

  const confirmBlockUser = async () => {
    try {
      const targetId = otherUser?._id || otherUser?.userId;
      if (!targetId) {
        AlertService.show('Error', 'User ID not found', 'error');
        return;
      }
      const res = await apiUtil.post(`/user/block-contact/${targetId}`);
      if (res.data?.success) {
        AlertService.show('Success', 'User blocked successfully', 'success');
        handleGoBack();
      } else {
        AlertService.show('Error', res.data?.message || 'Failed to block user', 'error');
      }
    } catch (err) {
      console.error('Block user error:', err.message);
      AlertService.show('Error', 'Something went wrong', 'error');
    }
  };

  const handleReportUser = async () => {
    setMenuVisible(false);
    try {
      await apiUtil.post('/user/report', {
        reportedUserId: otherUser?._id || otherUser?.userId,
        reason: 'Inappropriate behaviour',
        description: `Reported from conversation ${conversationId}`,
        severity: 'medium',
      });
      AlertService.show('Reported', 'Our safety team will review this account.', 'success');
    } catch (error) {
      AlertService.show('Report failed', error.response?.data?.message || 'Please try again.', 'error');
    }
  };

  const handleSendGiftChat = async (giftItem = selectedGift, qty = selectedQuantity) => {
    if (!giftItem || sendingGift) return;
    const targetUserId = otherUser?._id || otherUser?.id || otherUser?.userId || route.params?.otherUser?._id || route.params?.otherUser?.id;
    if (!targetUserId) {
      AlertService.show('Error', 'User ID not found', 'error');
      return;
    }

    const cost = Number(giftItem.price ?? giftItem.cost ?? giftItem.priceDiamonds ?? 0) * qty;
    const userBalance = Number(user?.coins || 0);
    if (userBalance < cost) {
      AlertService.show(
        'Insufficient Coins',
        `You need ${cost} Coins to send ${qty}x ${giftItem.name}. Please recharge your wallet.`,
        'error',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Recharge', onPress: () => { setShowGiftModal(false); navigation.navigate('Recharge'); } },
        ]
      );
      return;
    }

    setSendingGift(true);
    try {
      const giftRes = await apiUtil.post('/gifts/send', {
        requestId: `gift_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        giftId: giftItem._id,
        quantity: qty,
        comboCount: 1,
        currency: 'COINS',
        receiverIds: [targetUserId],
        receiverId: targetUserId,
      });

      if (giftRes.data?.success) {
        if (fetchUserProfile) fetchUserProfile();
        setShowGiftModal(false);

        const result = giftRes.data?.data?.data || giftRes.data?.data || {};
        const payload = result?.data || result;
        appendGiftMessage({
          ...payload,
          sender: payload.sender || { id: user?._id || user?.userId || user?.id, name: user?.name },
        }, payload.gift || giftItem);
        setActiveGift({
          ...giftItem,
          ...(payload.gift || {}),
          gift: payload.gift || giftItem,
          count: payload.quantity || qty,
          senderId: payload.sender?.id || payload.sender?.userId || user?._id || user?.id,
          receiverId: payload.receiver?.id || payload.receiver?.userId || targetUserId,
        });
        setSelectedGift(null);
        setSelectedQuantity(1);
        if (giftTimerRef.current) clearTimeout(giftTimerRef.current);
        giftTimerRef.current = setTimeout(() => {
          setActiveGift(null);
        }, 3000);
      } else {
        AlertService.show('Failed', giftRes.data?.message || 'Could not send gift', 'error');
      }
    } catch (err) {
      console.error('Send gift error:', err?.response?.data || err.message);
      AlertService.show('Gift failed', err.response?.data?.message || 'Could not send gift', 'error');
    } finally {
      setSendingGift(false);
    }
  };





  return (
    <ScreenBackgroundView style={[{ flex: 1, backgroundColor: '#F8FAFC' }, { paddingBottom: 0 }]}>
      <ScreenBackgroundStatusBar translucent backgroundColor="transparent" barStyle="dark-content" animated />
      <LinearGradient colors={['#F8FAFC', '#F1F5F9', '#E2E8F0']} style={ScreenBackgroundStyleSheet.absoluteFillObject} />
      {/* Decorative background overlays (matches chat space design) */}
      <View style={styles.starOverlay1} />
      <View style={styles.starOverlay2} />
      <View style={styles.planetWrapper}>
        <LinearGradient
          colors={['rgba(124, 77, 255, 0.12)', 'rgba(3, 220, 254, 0.25)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.planetGlow}
        />
      </View>
      <View style={styles.gridWrapper}>
        <View style={styles.gridLine1} />
        <View style={styles.gridLine2} />
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 0}
      >
        {/* Modern Unified Header */}
        <View style={[styles.navBar, { marginTop: topSafeInset + 8 }]}>
          <TouchableOpacity
            style={styles.navBackButton}
            onPress={handleGoBack}
          >
            <Icon name="chevron-left" size={22} color="#1E293B" />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.navUserInfo}
            activeOpacity={0.8}
            onPress={() => {
              const targetId = otherUser?._id || otherUser?.userId || otherUser?.id || otherUser?.name;
              navigation.navigate('UserProfile', { user: otherUser, userId: targetId, id: targetId });
            }}
          >
            <View style={styles.navAvatarWrapper}>
              <Image source={receiverImage} style={styles.navAvatar} />
              {otherUserState?.isOnline && <View style={styles.navOnlineDot} />}
            </View>
            <View style={styles.navTextWrapper}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={styles.navUserName} numberOfLines={1}>
                  {otherUserState?.name || otherUser?.name || 'User'}
                </Text>
                <Icon name="verified" size={13} color="#03dcfe" style={{ marginLeft: 4 }} />
              </View>
              <Text style={styles.navUserStatus}>
                {formatLastSeen(otherUserState?.isOnline, otherUserState?.lastOnline, lastMessageTime)}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setMenuVisible(true)} style={styles.navBlockButton}>
            <Icon name="more-vert" size={22} color="#1E293B" />
          </TouchableOpacity>
        </View>

        {/* Message Thread */}
        <FlatList
          ref={scrollViewRef}
          style={{ flex: 1 }}
          data={messages}
          keyExtractor={(msg, index) => String(msg?._id || msg?.transactionId || index)}
          viewabilityConfig={viewabilityConfig}
          onViewableItemsChanged={onViewableMessagesChanged}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.chatThread, { paddingBottom: 20 }]}
          onContentSizeChange={() => scrollToBottom(true)}
          onLayout={() => scrollToBottom(false)}
          showsVerticalScrollIndicator={false}
          renderItem={({ item: msg, index }) => {
            if (!msg) return null;
            const senderId = String(msg.sender?._id || msg.sender?.id || msg.sender || '');
            const myIds = [user?._id, user?.id, user?.userId].filter(Boolean).map(String);
            const isSent = myIds.includes(senderId);

            const rawTime = msg.createdAt || msg.sentAt || msg.timestamp || msg.updatedAt;
            const msgTime = formatMessageTime(rawTime);

            const prevMsg = index > 0 ? messages[index - 1] : null;
            const prevRawTime = prevMsg ? (prevMsg.createdAt || prevMsg.sentAt || prevMsg.timestamp || prevMsg.updatedAt) : null;
            const prevDateStr = prevRawTime ? new Date(prevRawTime).toDateString() : '';
            const curDateStr = rawTime ? new Date(rawTime).toDateString() : '';
            const isNewDay = index === 0 || (curDateStr && curDateStr !== prevDateStr);
            const dateDividerText = isNewDay && rawTime ? formatMessageDateDivider(rawTime) : '';

            if (msg.type === 'gift') {
              const giftDetails = msg.gift || msg;
              const giftVisual = resolveGiftVisual(giftDetails);
              const sentByCurrentUser = isSent;
              return (
                <View key={msg._id || msg.transactionId || index}>
                  {isNewDay && Boolean(dateDividerText) && (
                    <View style={styles.dateDividerPill}>
                      <Text style={styles.dateDividerText}>{dateDividerText}</Text>
                    </View>
                  )}
                  <View
                    style={[styles.messageRow, sentByCurrentUser ? styles.messageRowRight : styles.messageRowLeft]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.85}
                      onLongPress={() => setSelectedMessageAction(msg)}
                      delayLongPress={280}
                      style={styles.giftMessageBubble}
                    >
                      {giftVisual.giftImage ? (
                        <Image source={{ uri: giftVisual.giftImage }} style={styles.giftMessageIcon} resizeMode="contain" />
                      ) : giftVisual.giftIcon ? (
                        <Text style={styles.giftMessageEmoji}>{giftVisual.giftIcon}</Text>
                      ) : (
                        <Icon name="card-giftcard" size={24} color="#F59E0B" />
                      )}
                      <Text style={styles.giftMessageText}>
                        {sentByCurrentUser ? 'You sent' : `${msg.senderName || otherUserState?.name || otherUser?.name || 'User'} sent`} {msg.quantity || 1}x {msg.giftName || giftDetails.name || 'Gift'}
                      </Text>
                      {!!msgTime && <Text style={styles.giftMessageTime}>{msgTime}</Text>}
                    </TouchableOpacity>
                  </View>
                </View>
              );
            }

            // 🔗 RICH SHARE PREVIEW CARD (ROOM / USER PROFILE SHARE)
            const isShareMsg = msg.type === 'share' || Boolean(msg.shareData) || (
              typeof msg.content === 'string' && (msg.content.includes('yaroapp.in/room/') || msg.content.includes('yaroapp.in/user/'))
            );

            if (isShareMsg) {
              const rawShare = msg.shareData || {};
              let kind = rawShare.kind;
              let targetId = rawShare.id;
              let targetName = rawShare.name;
              let targetImage = rawShare.image;

              if (!kind) {
                const roomMatch = msg.content?.match(/yaroapp\.in\/room\/([a-zA-Z0-9_-]+)/);
                const userMatch = msg.content?.match(/yaroapp\.in\/user\/([a-zA-Z0-9_-]+)/);
                if (roomMatch) {
                  kind = 'room';
                  targetId = roomMatch[1];
                  const nameMatch = msg.content?.match(/I'm in room (.+?) ID /);
                  targetName = nameMatch ? nameMatch[1] : `Voice Room #${targetId}`;
                } else if (userMatch) {
                  kind = 'user';
                  targetId = userMatch[1];
                  const nameMatch = msg.content?.match(/find me!\n(.+?) \| ID:/);
                  targetName = nameMatch ? nameMatch[1] : `Yaro User #${targetId}`;
                }
              }

              const isRoom = kind === 'room';
              const displayName = targetName || (isRoom ? `Voice Room #${targetId}` : `User #${targetId}`);
              const roomCategoryLabel = rawShare.category || 'Chat';

              // Screenshot 4: "Invite you to chat" Warm Room Invite Card -> Join the room into exact targetId!
              if (isRoom) {
                const openInvitedRoom = () => {
                  navigation.navigate('VoiceRoom', {
                    roomId: String(targetId),
                    roomName: displayName,
                    roomImage: targetImage || '',
                  });
                };

                return (
                  <View key={msg._id || index}>
                    {isNewDay && Boolean(dateDividerText) && (
                      <View style={styles.dateDividerPill}>
                        <Text style={styles.dateDividerText}>{dateDividerText}</Text>
                      </View>
                    )}
                    <View style={[styles.messageRow, isSent ? styles.messageRowRight : styles.messageRowLeft]}>
                      <LinearGradient
                        colors={['#FFF7ED', '#FFEDD5']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.roomInviteCard}
                      >
                        <Text style={styles.roomInviteHeading}>Invite you to chat</Text>

                        <TouchableOpacity
                          style={styles.roomInviteCoverWrap}
                          activeOpacity={0.9}
                          onPress={openInvitedRoom}
                        >
                          {targetImage ? (
                            <Image
                              source={{ uri: targetImage }}
                              style={styles.roomInviteCoverImg}
                              resizeMode="cover"
                            />
                          ) : (
                            <LinearGradient
                              colors={['#F59E0B', '#D97706', '#78350F']}
                              start={{ x: 0, y: 0 }}
                              end={{ x: 1, y: 1 }}
                              style={styles.roomInviteCoverImg}
                            />
                          )}
                          <LinearGradient
                            colors={['rgba(0,0,0,0.18)', 'rgba(0,0,0,0.52)']}
                            style={styles.roomInviteCoverOverlay}
                          >
                            <View style={styles.roomInviteTitleRow}>
                              <MaterialCommunityIcons name="equalizer" size={14} color="#FFFFFF" />
                              <Text style={styles.roomInviteTitleText} numberOfLines={1}>
                                {displayName}
                              </Text>
                            </View>

                            <View style={styles.roomInviteCategoryPill}>
                              <Icon name="chatbubble-ellipses" size={11} color="#E2E8F0" />
                              <Text style={styles.roomInviteCategoryText}>{roomCategoryLabel}</Text>
                            </View>
                          </LinearGradient>
                        </TouchableOpacity>

                        <TouchableOpacity
                          style={styles.joinTheRoomBtn}
                          activeOpacity={0.86}
                          onPress={openInvitedRoom}
                        >
                          <Text style={styles.joinTheRoomBtnText}>Join the room</Text>
                        </TouchableOpacity>
                      </LinearGradient>
                    </View>
                  </View>
                );
              }

              return (
                <View key={msg._id || index}>
                  {isNewDay && Boolean(dateDividerText) && (
                    <View style={styles.dateDividerPill}>
                      <Text style={styles.dateDividerText}>{dateDividerText}</Text>
                    </View>
                  )}
                  <View style={[styles.messageRow, isSent ? styles.messageRowRight : styles.messageRowLeft]}>
                    <View style={[styles.shareCardBubble, isSent ? styles.shareCardBubbleRight : styles.shareCardBubbleLeft]}>
                      {/* Top Header */}
                      <LinearGradient
                        colors={isRoom ? ['#7C3AED', '#6D28D9'] : ['#EC4899', '#DB2777']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 0 }}
                        style={styles.shareCardHeader}
                      >
                        <MaterialCommunityIcons
                          name={isRoom ? 'broadcast' : 'account-heart'}
                          size={15}
                          color="#FFF"
                          style={{ marginRight: 5 }}
                        />
                        <Text style={styles.shareCardHeaderText}>
                          {isRoom ? 'YARO VOICE ROOM' : 'YARO USER PROFILE'}
                        </Text>
                      </LinearGradient>

                      {/* Card Content */}
                      <View style={styles.shareCardContent}>
                        {isRoom ? (
                          <View style={styles.shareRoomPreviewRow}>
                            <Image
                              source={{
                                uri: targetImage || 'https://images.unsplash.com/photo-1516450360452-9312f5e86fc7?w=300&q=80',
                              }}
                              style={styles.shareRoomCover}
                            />
                            <View style={styles.shareRoomDetails}>
                              <Text style={styles.shareCardTitle} numberOfLines={2}>
                                {displayName}
                              </Text>
                              <Text style={styles.shareCardIdText}>
                                ID: {targetId}
                              </Text>
                            </View>
                          </View>
                        ) : (
                          <View style={styles.shareUserPreviewRow}>
                            <Image
                              source={{
                                uri: targetImage || 'https://yaroapp.in/default-avatar.webp',
                              }}
                              style={styles.shareUserAvatar}
                            />
                            <View style={styles.shareUserDetails}>
                              <Text style={styles.shareCardTitle} numberOfLines={1}>
                                {displayName}
                              </Text>
                              <Text style={styles.shareCardIdText}>
                                Yaro ID: {targetId}
                              </Text>
                            </View>
                          </View>
                        )}

                        {/* Action Button */}
                        <TouchableOpacity
                          style={styles.shareCardActionBtn}
                          activeOpacity={0.85}
                          onPress={() => {
                            if (isRoom) {
                              navigation.navigate('VoiceRoom', {
                                roomId: targetId,
                                roomName: displayName,
                              });
                            } else {
                              navigation.navigate('UserProfile', {
                                userId: targetId,
                                otherUser: { userId: targetId, name: displayName, image: targetImage },
                              });
                            }
                          }}
                        >
                          <LinearGradient
                            colors={isRoom ? ['#10B981', '#059669'] : ['#6366F1', '#4F46E5']}
                            start={{ x: 0, y: 0 }}
                            end={{ x: 1, y: 0 }}
                            style={styles.shareCardActionGradient}
                          >
                            <Icon
                              name={isRoom ? 'play-arrow' : 'person'}
                              size={16}
                              color="#FFF"
                              style={{ marginRight: 4 }}
                            />
                            <Text style={styles.shareCardActionText}>
                              {isRoom ? 'Join Room Now' : 'View Profile'}
                            </Text>
                          </LinearGradient>
                        </TouchableOpacity>

                        {/* Time & status */}
                        <View style={styles.shareCardMetaRow}>
                          <Text style={styles.shareCardMetaTime}>{msgTime}</Text>
                          {isSent && (
                            <View style={{ marginLeft: 4 }}>
                              <Icon name="done-all" size={13} color="#7C3AED" />
                            </View>
                          )}
                        </View>
                      </View>
                    </View>
                  </View>
                </View>
              );
            }

            return (
              <View key={msg._id || index}>
                {isNewDay && Boolean(dateDividerText) && (
                  <View style={styles.dateDividerPill}>
                    <Text style={styles.dateDividerText}>{dateDividerText}</Text>
                  </View>
                )}
                <View
                  style={[
                    styles.messageRow,
                    isSent ? styles.messageRowRight : styles.messageRowLeft
                  ]}
                >
                  <TouchableOpacity
                    activeOpacity={0.88}
                    onLongPress={() => setSelectedMessageAction(msg)}
                    delayLongPress={280}
                    style={[
                      isSent ? styles.bubbleWrapperRight : styles.bubbleWrapperLeft,
                      Boolean(msg.replyTo) && { width: Math.min(SCREEN_WIDTH * 0.72, 260) }
                    ]}
                  >
                    {isSent ? (
                      <LinearGradient
                        colors={['#8B5CF6', '#6C5CE7']}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.bubbleSent, Boolean(msg.replyTo) && { width: '100%', minWidth: Math.min(SCREEN_WIDTH * 0.72, 260) }]}
                      >
                        {/* WhatsApp-Style Quoted Reply Box */}
                        {Boolean(msg.replyTo) && (
                          <View style={styles.quotedReplyBoxSent}>
                            <View style={styles.quotedAccentSent} />
                            <View style={styles.quotedContentBox}>
                              <Text style={styles.quotedSenderSent} numberOfLines={1}>
                                {msg.replyTo.senderName || 'Replied Message'}
                              </Text>
                              <Text style={styles.quotedSnippetSent} numberOfLines={2}>
                                {msg.replyTo.content || msg.replyTo.text || msg.replyTo.message || '[Message]'}
                              </Text>
                            </View>
                          </View>
                        )}
                        <Text style={[styles.messageText, { color: '#FFFFFF' }]}>{msg.content}</Text>
                      </LinearGradient>
                    ) : (
                      <View style={[styles.bubbleReceived, Boolean(msg.replyTo) && { width: '100%', minWidth: Math.min(SCREEN_WIDTH * 0.72, 260) }]}>
                        {/* WhatsApp-Style Quoted Reply Box */}
                        {Boolean(msg.replyTo) && (
                          <View style={styles.quotedReplyBoxReceived}>
                            <View style={styles.quotedAccentReceived} />
                            <View style={styles.quotedContentBox}>
                              <Text style={styles.quotedSenderReceived} numberOfLines={1}>
                                {msg.replyTo.senderName || 'Replied Message'}
                              </Text>
                              <Text style={styles.quotedSnippetReceived} numberOfLines={2}>
                                {msg.replyTo.content || msg.replyTo.text || msg.replyTo.message || '[Message]'}
                              </Text>
                            </View>
                          </View>
                        )}
                        <Text style={styles.messageText}>{msg.content}</Text>
                      </View>
                    )}

                    <View style={styles.bubbleMeta}>
                      <Text style={styles.metaTime}>{msgTime}</Text>
                      {isSent && (
                        <View style={{ marginLeft: 4 }}>
                          {msg.status === 'seen' ? (
                            <Icon name="done-all" size={14} color="#03dcfe" />
                          ) : ['sent', 'queued', 'delivered'].includes(msg.status) || !msg.status ? (
                            <Icon name={msg.status === 'delivered' ? 'done-all' : 'done'} size={14} color="rgba(255,255,255,0.55)" />
                          ) : msg.status === 'sending' ? (
                            <ActivityIndicator size={10} color="#03dcfe" />
                          ) : (
                            <Icon name="error-outline" size={14} color="#ff3b30" />
                          )}
                        </View>
                      )}
                    </View>
                  </TouchableOpacity>
                </View>
              </View>
            );
          }}
        />

        {/* Animated Gift Popup Overlay on Chat Screen */}
        {activeGift && (
          <View style={styles.activeGiftOverlay} pointerEvents="none">
            {activeGift.animationUrl ? (
              <GiftMedia
                source={activeGift.animationUrl}
                mediaType={activeGift.mediaType}
                style={{ width: 200, height: 200 }}
                resizeMode="contain"
              />
            ) : activeGiftVisual.giftImage ? (
              <Image source={{ uri: activeGiftVisual.giftImage }} style={{ width: 200, height: 200 }} resizeMode="contain" />
            ) : activeGiftVisual.giftIcon ? (
              <Text style={{ fontSize: 110, textAlign: 'center' }}>{activeGiftVisual.giftIcon}</Text>
            ) : (
              <Icon name="card-giftcard" size={110} color="#FBBF24" />
            )}
            <View style={styles.activeGiftTextBadge}>
              <Text style={styles.activeGiftText}>
                {String(activeGift.senderId) === String(user?._id || user?.id)
                  ? `You sent ${activeGift.count || 1}x ${activeGift.name}!`
                  : `${otherUser?.name || 'User'} sent ${activeGift.count || 1}x ${activeGift.name}!`}
              </Text>
            </View>
          </View>
        )}

        {/* Bottom Input Area */}
        <View
          style={[styles.bottomBarContainer, { paddingBottom: Math.max(12, (insets.bottom || 0) + 8) }]}
          onLayout={({ nativeEvent }) => setInputBarHeight(nativeEvent.layout.height)}
        >
          {/* WhatsApp-Style Reply Bar */}
          {Boolean(replyingToMessage) && (
            <View style={styles.replyBarWrapper}>
              <View style={styles.replyBarIndicator} />
              <View style={styles.replyBarContent}>
                <Text style={styles.replyBarSender} numberOfLines={1}>
                  Replying to {String(replyingToMessage.sender?._id || replyingToMessage.sender?.id || replyingToMessage.sender) === String(user?._id || user?.id)
                    ? 'You'
                    : (otherUserState?.name || otherUser?.name || 'User')}
                </Text>
                <Text style={styles.replyBarSnippet} numberOfLines={1}>
                  {replyingToMessage.content || replyingToMessage.text || (replyingToMessage.type === 'gift' ? `[Gift: ${replyingToMessage.giftName || 'Gift'}]` : '')}
                </Text>
              </View>
              <TouchableOpacity
                style={styles.replyBarCloseBtn}
                onPress={() => setReplyingToMessage(null)}
                hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              >
                <Icon name="close" size={18} color="#64748B" />
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.inputBoxWrapper}>
            <TouchableOpacity
              style={styles.giftIconBtn}
              onPress={() => {
                setSelectedGift(null);
                setSelectedQuantity(1);
                setActiveTab('Popular');
                setShowGiftModal(true);
              }}
            >
              <Icon name="card-giftcard" size={22} color="#fbbf24" />
            </TouchableOpacity>

            <TouchableOpacity style={styles.cameraIconBtn}>
              <Icon name="photo-camera" size={20} color="#fff" />
            </TouchableOpacity>

            <TextInput
              placeholder="Type your message (max 200)..."
              placeholderTextColor="#94A3B8"
              style={styles.messageInput}
              value={inputText}
              onChangeText={setInputText}
              maxLength={200}
              multiline
            />
            {inputText.length > 0 && (
              <Text style={{ fontSize: 10, color: inputText.length >= 185 ? '#ff3b30' : '#8B5CF6', marginRight: 6, fontWeight: 'bold' }}>
                {inputText.length}/200
              </Text>
            )}

            <TouchableOpacity
              style={[
                styles.sendIconBtn,
                { opacity: inputText.trim() ? 1 : 0.6 }
              ]}
              onPress={handleSend}
              disabled={!inputText.trim()}
            >
              <LinearGradient
                colors={['#2911fe', '#03dcfe']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.sendGradient}
              >
                <Icon name="send" size={18} color="#ffffff" style={{ transform: [{ rotate: '-25deg' }] }} />
              </LinearGradient>
            </TouchableOpacity>
          </View>
        </View>

        <ChatSafetyMenu
          visible={menuVisible}
          onClose={() => setMenuVisible(false)}
          top={topSafeInset + 70}
          onReport={handleReportUser}
          onBlock={() => { setMenuVisible(false); handleBlockUser(); }}
          styles={styles}
        />

        <ChatGiftModal
          visible={showGiftModal}
          onClose={() => setShowGiftModal(false)}
          onRecharge={() => { setShowGiftModal(false); navigation.navigate('Recharge'); }}
          bottomInset={insets.bottom}
          user={user}
          otherUser={otherUser}
          categories={categories}
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          loading={loadingGifts}
          gifts={getFilteredGifts()}
          selectedGift={selectedGift}
          onSelectGift={setSelectedGift}
          quantities={comboQuantities}
          selectedQuantity={selectedQuantity}
          onSelectQuantity={setSelectedQuantity}
          sending={sendingGift}
          onSend={() => handleSendGiftChat(selectedGift, selectedQuantity)}
          styles={styles}
        />

        {/* Message Action Sheet Modal (Copy, Reply, Delete) */}
        <Modal
          visible={Boolean(selectedMessageAction)}
          transparent
          animationType="fade"
          onRequestClose={() => setSelectedMessageAction(null)}
        >
          <TouchableOpacity
            style={styles.actionModalOverlay}
            activeOpacity={1}
            onPress={() => setSelectedMessageAction(null)}
          >
            <View style={styles.actionModalSheet}>
              {/* Message preview snippet */}
              <View style={styles.actionModalHeader}>
                <Text style={styles.actionModalPreviewText} numberOfLines={2}>
                  {selectedMessageAction?.content || selectedMessageAction?.text || (selectedMessageAction?.type === 'gift' ? `Gift: ${selectedMessageAction?.giftName || 'Gift'}` : '')}
                </Text>
              </View>

              {/* 1. Reply */}
              <TouchableOpacity
                style={styles.actionModalItem}
                onPress={() => handleStartReply(selectedMessageAction)}
              >
                <View style={[styles.actionModalIconBox, { backgroundColor: '#EDE9FE' }]}>
                  <Icon name="reply" size={20} color="#7C3AED" />
                </View>
                <Text style={styles.actionModalItemText}>Reply</Text>
              </TouchableOpacity>

              {/* 2. Copy (only for text) */}
              {Boolean(selectedMessageAction?.content || selectedMessageAction?.text) && (
                <TouchableOpacity
                  style={styles.actionModalItem}
                  onPress={() => handleCopyMessage(selectedMessageAction)}
                >
                  <View style={[styles.actionModalIconBox, { backgroundColor: '#E0F2FE' }]}>
                    <Icon name="content-copy" size={20} color="#0284C7" />
                  </View>
                  <Text style={styles.actionModalItemText}>Copy Text</Text>
                </TouchableOpacity>
              )}

              {/* 3. Delete for Me (Available for any individual message) */}
              {selectedMessageAction ? (
                <TouchableOpacity
                  style={[styles.actionModalItem, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F1F5F9' }]}
                  onPress={() => handleDeleteMessageForMe(selectedMessageAction)}
                >
                  <View style={[styles.actionModalIconBox, { backgroundColor: '#FEF3C7' }]}>
                    <Icon name="eye-off-outline" size={20} color="#D97706" />
                  </View>
                  <Text style={[styles.actionModalItemText, { color: '#B45309' }]}>Delete for Me</Text>
                </TouchableOpacity>
              ) : null}

              {/* 4. Delete for Everyone (Sender or Admin/Owner) */}
              {(() => {
                if (!selectedMessageAction) return null;
                const sId = String(selectedMessageAction.sender?._id || selectedMessageAction.sender?.id || selectedMessageAction.sender || '');
                const myIds = [user?._id, user?.id, user?.userId].filter(Boolean).map(String);
                const isSender = myIds.includes(sId);
                const isPrivileged = ['owner', 'admin', 'root', 'superadmin'].includes(String(user?.role || '').toLowerCase());
                if (!isSender && !isPrivileged) return null;
                return (
                  <TouchableOpacity
                    style={[styles.actionModalItem, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#F1F5F9' }]}
                    onPress={() => handleDeleteMessage(selectedMessageAction)}
                  >
                    <View style={[styles.actionModalIconBox, { backgroundColor: '#FEE2E2' }]}>
                      <Icon name="delete-outline" size={20} color="#EF4444" />
                    </View>
                    <Text style={[styles.actionModalItemText, { color: '#EF4444' }]}>Delete for Everyone</Text>
                  </TouchableOpacity>
                );
              })()}
            </View>
          </TouchableOpacity>
        </Modal>
      </KeyboardAvoidingView>
    </ScreenBackgroundView>
  );
};

const styles = StyleSheet.create({
  menuOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' },
  giftModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  giftModalContainer: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    maxHeight: '60%',
    padding: 16,
    elevation: 20,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
  },
  giftModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  giftModalTitle: { color: '#0F172A', fontSize: 16, fontWeight: 'bold' },
  giftBalanceRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 12 },
  giftBalancePill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F3E8FF',
    borderWidth: 1,
    borderColor: '#DDD6FE',
    borderRadius: 14,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  giftBalanceText: { color: '#7C3AED', fontSize: 12, fontWeight: 'bold' },
  rechargePlusBtn: { marginLeft: 6, paddingHorizontal: 2 },
  categoryTabsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  categoryTab: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 14,
    backgroundColor: '#F1F5F9',
    marginRight: 8,
  },
  activeCategoryTab: {
    backgroundColor: '#EDE9FE',
    borderWidth: 1,
    borderColor: '#8B5CF6',
  },
  categoryTabText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: 'bold',
  },
  activeCategoryTabText: {
    color: '#8B5CF6',
  },
  giftsGridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-start',
    gap: 6,
    paddingBottom: 16,
  },
  giftGridCard: {
    width: (SCREEN_WIDTH - 54) / 4,
    height: 90,
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    backgroundColor: '#F8FAFC',
  },
  selectedGiftCard: { borderColor: '#8B5CF6', backgroundColor: '#F5F3FF' },
  giftGridCardGradient: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 6 },
  giftIconMedia: { width: 38, height: 38, marginBottom: 4 },
  giftCardName: { color: '#0F172A', fontSize: 11, fontWeight: 'bold', marginBottom: 2 },
  activeGiftOverlay: {
    position: 'absolute',
    top: '30%',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 9999,
    elevation: 25,
  },
  activeGiftTextBadge: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#8B5CF6',
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 10,
    elevation: 8,
    shadowColor: '#8B5CF6',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
  },
  activeGiftText: {
    color: '#0F172A',
    fontSize: 14,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  giftCostTag: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 2 },
  giftCostTagText: { color: '#D97706', fontSize: 10, fontWeight: 'bold' },
  giftFooterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  comboPillsContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  comboPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    marginRight: 6,
  },
  activeComboPill: {
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#F59E0B',
  },
  comboPillText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: 'bold',
  },
  activeComboPillText: {
    color: '#B45309',
  },
  sendGiftActionBtn: {
    borderRadius: 16,
    overflow: 'hidden',
  },
  sendGiftGradient: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sendGiftBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: 'bold',
  },
  giftIconBtn: { paddingHorizontal: 8, paddingVertical: 6, justifyContent: 'center', alignItems: 'center' },
  sendingGiftOverlay: {
    position: 'absolute', top: 0, bottom: 0, left: 0, right: 0,
    backgroundColor: 'rgba(255,255,255,0.85)', borderRadius: 24,
    justifyContent: 'center', alignItems: 'center',
  },
  chatMenu: {
    position: 'absolute', top: 70, right: 16, width: 190,
    paddingVertical: 8, borderRadius: 14, backgroundColor: '#FFFFFF',
    borderWidth: 1, borderColor: '#E2E8F0', elevation: 12,
    shadowColor: '#0F172A', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.1, shadowRadius: 8,
  },
  chatMenuItem: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 13 },
  chatMenuText: { color: '#0F172A', fontSize: 14, fontWeight: '600', marginLeft: 12 },
  // Decorative subtle space elements
  starOverlay1: { opacity: 0 },
  starOverlay2: { opacity: 0 },
  planetWrapper: { opacity: 0 },
  planetGlow: { opacity: 0 },
  gridWrapper: { opacity: 0 },
  gridLine1: { opacity: 0 },
  gridLine2: { opacity: 0 },

  // Modern Navbar Header
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginTop: 8,
    marginBottom: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#FFFFFF',
    elevation: 3,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  navBackButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  navUserInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  navAvatarWrapper: {
    position: 'relative',
    marginRight: 10,
  },
  navAvatar: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 1.5,
    borderColor: '#8B5CF6',
  },
  navOnlineDot: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#10b981',
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  navTextWrapper: {
    flex: 1,
  },
  navUserName: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: '700',
  },
  navUserStatus: {
    color: '#64748B',
    fontSize: 11,
    marginTop: 2,
  },
  navBlockButton: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Message Thread List
  chatThread: {
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  dateDividerPill: {
    alignSelf: 'center',
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 14,
    paddingVertical: 5,
    borderRadius: 14,
    marginVertical: 12,
  },
  dateDividerText: {
    color: '#64748B',
    fontSize: 12,
    fontWeight: '600',
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 6,
    width: '100%',
  },
  messageRowLeft: {
    justifyContent: 'flex-start',
  },
  messageRowRight: {
    justifyContent: 'flex-end',
  },

  // Asymmetric Message bubbles (Tails)
  bubbleWrapperLeft: {
    alignItems: 'flex-start',
    maxWidth: SCREEN_WIDTH * 0.75,
  },
  bubbleWrapperRight: {
    alignItems: 'flex-end',
    maxWidth: SCREEN_WIDTH * 0.75,
  },
  bubbleSent: {
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomLeftRadius: 20,
    borderBottomRightRadius: 4,
    elevation: 2,
    shadowColor: '#6C5CE7',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
  },
  bubbleReceived: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 1,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
  },
  giftMessageBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: SCREEN_WIDTH * 0.82,
    minHeight: 52,
    borderRadius: 16,
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  giftMessageIcon: { width: 34, height: 34 },
  giftMessageEmoji: { fontSize: 26 },
  giftMessageText: { color: '#78350F', fontSize: 12, fontWeight: '700', flexShrink: 1 },
  giftMessageTime: { color: '#A16207', fontSize: 10, alignSelf: 'flex-end' },
  messageText: {
    color: '#0F172A',
    fontSize: 15,
    lineHeight: 20,
  },

  // Metadata timestamps / checkmarks
  bubbleMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    paddingHorizontal: 4,
  },
  metaTime: {
    fontSize: 10,
    color: '#94A3B8',
  },

  // Bottom Input Panel Styling
  bottomBarContainer: {
    width: '100%',
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 12,
    backgroundColor: 'transparent',
  },
  inputBoxWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 30,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 4,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
  },
  cameraIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#2563eb',
    marginRight: 8,
  },
  messageInput: {
    flex: 1,
    color: '#0F172A',
    fontSize: 14,
    paddingHorizontal: 6,
    maxHeight: 100,
    paddingVertical: Platform.OS === 'android' ? 6 : 8,
  },
  sendIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    overflow: 'hidden',
    marginLeft: 8,
  },
  sendGradient: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  // WhatsApp-Style Reply Bar above input
  replyBarWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 16,
    borderTopRightRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 3,
    shadowColor: '#64748B',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },
  replyBarIndicator: {
    width: 4,
    height: 34,
    borderRadius: 2,
    backgroundColor: '#8B5CF6',
    marginRight: 10,
  },
  replyBarContent: {
    flex: 1,
    justifyContent: 'center',
  },
  replyBarSender: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8B5CF6',
    marginBottom: 2,
  },
  replyBarSnippet: {
    fontSize: 13,
    color: '#475569',
  },
  replyBarCloseBtn: {
    padding: 6,
    marginLeft: 8,
  },

  // WhatsApp-Style Quoted Preview inside Message Bubble
  quotedReplyBoxSent: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0, 0, 0, 0.22)',
    borderRadius: 8,
    padding: 7,
    marginBottom: 6,
    minWidth: 150,
    maxWidth: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  quotedAccentSent: {
    width: 4,
    borderRadius: 2,
    backgroundColor: '#03DCFE',
    marginRight: 8,
  },
  quotedSenderSent: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#03DCFE',
    marginBottom: 2,
  },
  quotedSnippetSent: {
    fontSize: 12,
    color: 'rgba(255, 255, 255, 0.92)',
    lineHeight: 16,
  },

  quotedReplyBoxReceived: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 7,
    marginBottom: 6,
    minWidth: 150,
    maxWidth: '100%',
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  quotedAccentReceived: {
    width: 4,
    borderRadius: 2,
    backgroundColor: '#8B5CF6',
    marginRight: 8,
  },
  quotedSenderReceived: {
    fontSize: 11.5,
    fontWeight: '700',
    color: '#8B5CF6',
    marginBottom: 2,
  },
  quotedSnippetReceived: {
    fontSize: 12,
    color: '#475569',
    lineHeight: 16,
  },
  quotedContentBox: {
    flex: 1,
    justifyContent: 'center',
  },

  // Rich Share Preview Card Styles
  shareCardBubble: {
    width: 260,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  shareCardBubbleRight: {
    borderBottomRightRadius: 4,
  },
  shareCardBubbleLeft: {
    borderBottomLeftRadius: 4,
  },
  shareCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  shareCardHeaderText: {
    fontSize: 10,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.6,
  },
  shareCardContent: {
    padding: 12,
  },
  shareRoomPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  shareRoomCover: {
    width: 52,
    height: 52,
    borderRadius: 12,
    backgroundColor: '#F1F5F9',
    marginRight: 10,
  },
  shareRoomDetails: {
    flex: 1,
  },
  shareUserPreviewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 10,
  },
  shareUserAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#F1F5F9',
    marginRight: 10,
  },
  shareUserDetails: {
    flex: 1,
  },
  shareCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
    marginBottom: 3,
  },
  shareCardIdText: {
    fontSize: 11,
    color: '#64748B',
    fontWeight: '600',
  },
  shareCardActionBtn: {
    borderRadius: 10,
    overflow: 'hidden',
    marginTop: 2,
    marginBottom: 6,
  },
  shareCardActionGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 8,
  },
  shareCardActionText: {
    fontSize: 12,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  shareCardMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginTop: 2,
  },
  shareCardMetaTime: {
    fontSize: 10,
    color: '#94A3B8',
  },

  // Screenshot 4: Room Invite Bubble ("Invite you to chat" + "Join the room")
  roomInviteCard: {
    width: 248,
    borderRadius: 16,
    padding: 12,
    borderWidth: 1,
    borderColor: '#FED7AA',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 5,
    elevation: 2,
  },
  roomInviteHeading: {
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginBottom: 8,
  },
  roomInviteCoverWrap: {
    width: '100%',
    height: 110,
    borderRadius: 12,
    overflow: 'hidden',
    position: 'relative',
    marginBottom: 10,
    backgroundColor: '#92400E',
  },
  roomInviteCoverImg: {
    width: '100%',
    height: '100%',
  },
  roomInviteCoverOverlay: {
    ...StyleSheet.absoluteFillObject,
    padding: 10,
    justifyContent: 'space-between',
  },
  roomInviteTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 22,
  },
  roomInviteTitleText: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    textShadowColor: 'rgba(0,0,0,0.65)',
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  roomInviteCategoryPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0, 0, 0, 0.35)',
    paddingHorizontal: 9,
    paddingVertical: 3.5,
    borderRadius: 12,
  },
  roomInviteCategoryText: {
    color: '#F1F5F9',
    fontSize: 11,
    fontWeight: '600',
  },
  joinTheRoomBtn: {
    width: '100%',
    height: 38,
    borderRadius: 19,
    backgroundColor: '#0E97FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinTheRoomBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },

  // Long-Press Message Action Modal
  actionModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'flex-end',
  },
  actionModalSheet: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 12,
    paddingBottom: 28,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 10,
  },
  actionModalHeader: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    marginBottom: 8,
  },
  actionModalPreviewText: {
    fontSize: 13,
    color: '#64748B',
    fontStyle: 'italic',
  },
  actionModalItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 8,
  },
  actionModalIconBox: {
    width: 38,
    height: 38,
    borderRadius: 19,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  actionModalItemText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1E293B',
  },
});

export default Massage;
