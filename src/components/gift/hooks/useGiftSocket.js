import { useEffect, useRef, useCallback } from 'react';
import { AppState } from 'react-native';
import { getSocket } from '../../../sockets';
import { roomEventId } from '../../../utils/roomEvents';

export function useGiftSocket({
  roomId,
  callId,
  currentUserId,
  currentUser,
  onGiftReceived,
  onGiftAnimation,
  onGiftSent,
  onRoomNotification,
  onComboUpdate,
}) {
  const isAppActiveRef = useRef(true);
  const seenTransactionsRef = useRef(new Set());
  const seenAnimationsRef = useRef(new Set());

  // Keep callback refs up to date without triggering effect recreation
  const onGiftAnimationRef = useRef(onGiftAnimation);
  onGiftAnimationRef.current = onGiftAnimation;

  const onGiftReceivedRef = useRef(onGiftReceived);
  onGiftReceivedRef.current = onGiftReceived;

  const onGiftSentRef = useRef(onGiftSent);
  onGiftSentRef.current = onGiftSent;

  const onRoomNotificationRef = useRef(onRoomNotification);
  onRoomNotificationRef.current = onRoomNotification;

  const onComboUpdateRef = useRef(onComboUpdate);
  onComboUpdateRef.current = onComboUpdate;


  // AppState Listener (Background / Foreground transition safety)
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextAppState) => {
      isAppActiveRef.current = nextAppState === 'active';
      if (nextAppState === 'active' && roomId) {
        const socket = getSocket();
        if (socket && socket.connected) {
          socket.emit('voice_room:subscribe_gifts', { roomId });
        }
      }
    });

    return () => {
      subscription.remove();
    };
  }, [roomId]);

  useEffect(() => {
    let attachedSocket = null;
    let pollInterval = null;
    let isDisposed = false;
    let detach = () => {};

    const attach = (socket) => {
      if (isDisposed || !socket || attachedSocket) return;
      attachedSocket = socket;

      if (roomId) {
        socket.emit('voice_room:subscribe_gifts', { roomId });
      }

    const isSelfUser = (sender) => {
      if (!sender) return false;
      const candidates = [
        currentUserId,
        typeof currentUser === 'object' ? currentUser?._id : null,
        typeof currentUser === 'object' ? currentUser?.userId : null,
        typeof currentUser === 'object' ? currentUser?.id : null,
      ].filter(Boolean).map(String);

      const senderCandidates = [
        sender._id,
        sender.userId,
        sender.id,
        sender.user_id,
      ].filter(Boolean).map(String);

      return candidates.some((c) => senderCandidates.includes(c));
    };

    const handleGiftAnimation = (payload) => {
      if (!payload || !isAppActiveRef.current) return;
      if (payload.roomId && roomId && roomEventId(payload.roomId) !== roomEventId(roomId)) return;
      // Do not duplicate if sender is self (sender already queued local animation)
      if (isSelfUser(payload.sender)) return;

      const animId = payload.animationId || payload.id;
      if (animId) {
        if (seenAnimationsRef.current.has(animId)) return;
        seenAnimationsRef.current.add(animId);
        // keep set bounded
        if (seenAnimationsRef.current.size > 100) {
          const first = seenAnimationsRef.current.values().next().value;
          seenAnimationsRef.current.delete(first);
        }
      }

      onGiftAnimationRef.current && onGiftAnimationRef.current(payload);
    };

    const handleGiftReceived = (payload) => {
      if (!payload) return;
      if (payload.roomId && roomId && roomEventId(payload.roomId) !== roomEventId(roomId)) return;
      // Do not duplicate chat/notification if sender is self
      if (isSelfUser(payload.sender)) return;

      const txId = payload.transactionId || payload.id;
      if (txId) {
        if (seenTransactionsRef.current.has(txId)) return;
        seenTransactionsRef.current.add(txId);
        if (seenTransactionsRef.current.size > 100) {
          const first = seenTransactionsRef.current.values().next().value;
          seenTransactionsRef.current.delete(first);
        }
      }

      onGiftReceivedRef.current && onGiftReceivedRef.current(payload);

      if (onRoomNotificationRef.current && payload.sender && payload.gift && isAppActiveRef.current) {
        const recipients =
          Array.isArray(payload.receivers) && payload.receivers.length > 0
            ? payload.receivers
            : payload.receiver
            ? [payload.receiver]
            : [{ name: 'Everyone', avatar: '' }];

        const giftImage =
          payload.gift.image ||
          payload.gift.giftImage ||
          payload.gift.previewUrl ||
          payload.giftImage ||
          '';

        const notifs = recipients.map((rec, idx) => ({
          id: `notif_${txId || Date.now()}_${rec.id || rec.userId || idx}_${Math.random().toString(36).substr(2, 4)}`,
          senderName: payload.sender.name || 'User',
          senderAvatar: payload.sender.avatar || payload.sender.image,
          giftName: payload.gift.name,
          giftIcon: /^https?:\/\/|\/uploads\/|uploads\//i.test(String(payload.gift.icon || '').trim())
            ? (payload.gift.giftEmoji || payload.gift.emoji || '🎁')
            : (payload.gift.icon || payload.gift.giftEmoji || '🎁'),
          giftImage,
          quantity: payload.quantity || 1,
          receiverText: rec.name || 'Recipient',
          receiverAvatar: rec.avatar || rec.image || '',
          receivers: [rec],
          timestamp: Date.now() + idx,
        }));

        onRoomNotificationRef.current(notifs);
      }

      if (onComboUpdateRef.current && payload.comboCount > 1 && isAppActiveRef.current) {
        onComboUpdateRef.current(payload);
      }
    };

    const handleGiftSent = (payload) => {
      if (!payload) return;
      onGiftSentRef.current && onGiftSentRef.current(payload);
    };

      const handleConnect = () => {
        if (roomId) {
          socket.emit('voice_room:subscribe_gifts', { roomId });
        }
      };

      socket.on('gift:animation', handleGiftAnimation);
      socket.on('gift:received', handleGiftReceived);
      socket.on('gift:sent', handleGiftSent);
      socket.on('connect', handleConnect);
      detach = () => {
        socket.off('gift:animation', handleGiftAnimation);
        socket.off('gift:received', handleGiftReceived);
        socket.off('gift:sent', handleGiftSent);
        socket.off('connect', handleConnect);
      };
    };

    const checkSocket = () => {
      const socket = getSocket();
      if (socket === attachedSocket) return;
      detach();
      attachedSocket = null;
      if (socket) attach(socket);
    };
    checkSocket();
    pollInterval = setInterval(checkSocket, 1000);

    return () => {
      isDisposed = true;
      if (pollInterval) clearInterval(pollInterval);
      detach();
    };
  }, [roomId, currentUserId, callId]);
}
