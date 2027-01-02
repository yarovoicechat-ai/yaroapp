import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { resolveGiftVisual } from './giftMediaUtils';

const { width } = Dimensions.get('window');
const DEFAULT_AVATAR = 'https://api.yaroapp.in/uploads/avatars/female_default.webp';
const FLOW_COLORS = [
  ['rgba(236,72,153,0.96)', 'rgba(147,51,234,0.94)'],
  ['rgba(168,85,247,0.96)', 'rgba(79,70,229,0.94)'],
  ['rgba(14,165,233,0.96)', 'rgba(37,99,235,0.94)'],
  ['rgba(244,63,94,0.96)', 'rgba(190,24,93,0.94)'],
  ['rgba(217,70,239,0.96)', 'rgba(124,58,237,0.94)'],
];

export function mergeGiftNotificationList(prevList = [], incoming) {
  const items = Array.isArray(incoming) ? incoming : (incoming ? [incoming] : []);
  if (!items.length) return prevList;
  const next = [...prevList];
  items.forEach((item) => {
    if (!item) return;
    const senderKey = String(item.senderId || item.senderName || '').trim().toLowerCase();
    const giftKey = String(item.giftId || item.giftName || '').trim().toLowerCase();
    const receiverKey = String(
      item.receiverId || item.receivers?.[0]?.id || item.receivers?.[0]?._id || item.receiverText || item.receiverName || ''
    ).trim().toLowerCase();
    const existingIdx = next.findIndex((cur) => {
      const cSender = String(cur.senderId || cur.senderName || '').trim().toLowerCase();
      const cGift = String(cur.giftId || cur.giftName || '').trim().toLowerCase();
      const cRec = String(
        cur.receiverId || cur.receivers?.[0]?.id || cur.receivers?.[0]?._id || cur.receiverText || cur.receiverName || ''
      ).trim().toLowerCase();
      return senderKey && giftKey && cSender === senderKey && cGift === giftKey && cRec === receiverKey;
    });
    if (existingIdx !== -1) {
      const existing = next[existingIdx];
      const incomingCombo = Number(item.comboCount || 0);
      const summedQty = Number(existing.quantity || 1) + Number(item.quantity || 1);
      // Keep patti quantity strictly synced with sender comboCount when present so button & patti ALWAYS match
      const syncedQty = incomingCombo > 0 ? Math.max(incomingCombo, Number(existing.quantity || 0)) : summedQty;
      next[existingIdx] = {
        ...existing,
        quantity: syncedQty,
        comboTick: Number(existing.comboTick || 0) + 1,
        timestamp: Date.now(),
      };
    } else {
      const initialQty = Number(item.comboCount || 0) > 0
        ? Math.max(Number(item.comboCount), Number(item.quantity || 1))
        : Number(item.quantity || 1);
      next.push({ ...item, quantity: initialQty, comboTick: Number(item.comboTick || 0) });
    }
  });
  return next.slice(-4);
}

const NotificationItem = React.memo(function NotificationItem({ item, index, onDismiss }) {
  const slideAnim = useRef(new Animated.Value(-width * 0.9)).current;
  const opacityAnim = useRef(new Animated.Value(0)).current;
  const qtyScaleAnim = useRef(new Animated.Value(1)).current;
  const enteredRef = useRef(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    const delay = enteredRef.current ? 0 : Math.min((index || 0) * 120, 800);
    let startTimer = null;
    if (!enteredRef.current) {
      enteredRef.current = true;
      startTimer = setTimeout(() => {
        Animated.parallel([
          Animated.spring(slideAnim, {
            toValue: 0,
            friction: 7,
            tension: 58,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
          }),
        ]).start();
      }, delay);
    } else {
      // Pop animation on x2, x3, ... combo increment without re-sliding the banner
      qtyScaleAnim.setValue(1.42);
      Animated.spring(qtyScaleAnim, {
        toValue: 1,
        friction: 5,
        tension: 120,
        useNativeDriver: true,
      }).start();
    }

    const timer = setTimeout(() => {
      Animated.parallel([
        Animated.timing(slideAnim, {
          toValue: -width * 0.75,
          duration: 240,
          useNativeDriver: true,
        }),
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 210,
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished) onDismissRef.current?.(item.id);
      });
    }, 3600 + delay);

    return () => {
      if (startTimer) clearTimeout(startTimer);
      clearTimeout(timer);
      slideAnim.stopAnimation();
      opacityAnim.stopAnimation();
      qtyScaleAnim.stopAnimation();
    };
  }, [item.id, item.quantity, item.comboTick, index, opacityAnim, slideAnim, qtyScaleAnim]);

  const giftVisual = resolveGiftVisual(item);
  // Use static thumbnail inside <Image> so Fresco never tries to decode .svga binaries
  const giftImage = giftVisual.staticImage || (!/\.svga(?:[?#]|$)/i.test(String(giftVisual.giftImage || '')) ? giftVisual.giftImage : '');
  const receiverAvatar = item.receiverAvatar || item.receivers?.[0]?.avatar || DEFAULT_AVATAR;
  const receiverName = item.receiverText || item.receiverName || item.receivers?.[0]?.name || 'Recipient';
  const colors = Array.isArray(item.colors) && item.colors.length >= 2
    ? item.colors
    : FLOW_COLORS[index % FLOW_COLORS.length];

  return (
    <Animated.View
      style={[
        styles.itemWrapper,
        { opacity: opacityAnim, transform: [{ translateX: slideAnim }] },
      ]}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.itemGradient}
      >
        <View style={styles.avatarShell}>
          <Image
            source={{ uri: item.senderAvatar || DEFAULT_AVATAR }}
            style={styles.senderAvatar}
          />
        </View>

        <View style={styles.textContainer}>
          <Text style={styles.senderName} numberOfLines={1}>
            {item.senderName || 'User'}
          </Text>
          <Text style={styles.actionLine} numberOfLines={1}>
            sent <Text style={styles.giftName}>{item.giftName || 'Gift'}</Text>
          </Text>
        </View>

        <View style={styles.giftVisual}>
          {giftImage ? (
            <Image source={{ uri: giftImage }} style={styles.giftImage} resizeMode="contain" />
          ) : giftVisual.giftIcon ? (
            <Text style={styles.giftEmoji}>{giftVisual.giftIcon}</Text>
          ) : (
            <MaterialCommunityIcons name="gift-outline" size={23} color="#FEF08A" />
          )}
          <Animated.View style={[styles.quantityPill, { transform: [{ scale: qtyScaleAnim }] }]}>
            <Text style={styles.quantityText}>×{Number(item.quantity || 1)}</Text>
          </Animated.View>
        </View>

        <View style={styles.receiverWrap}>
          <Image source={{ uri: receiverAvatar }} style={styles.receiverAvatar} />
          <Text style={styles.receiverName} numberOfLines={1}>
            {receiverName}
          </Text>
        </View>
      </LinearGradient>
    </Animated.View>
  );
});

function GiftRoomNotification({ notifications = [], onDismiss }) {
  if (!notifications?.length) return null;

  return (
    <View style={styles.container} pointerEvents="none">
      {notifications.slice(-4).map((item, index) => (
        <NotificationItem
          key={item.id}
          item={item}
          index={index}
          onDismiss={onDismiss}
        />
      ))}
    </View>
  );
}

export default React.memo(GiftRoomNotification);

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: 82,
    left: 8,
    zIndex: 11000,
    elevation: 24,
    gap: 3,
  },
  itemWrapper: {
    width: Math.min(width * 0.8, 330),
    shadowColor: '#EC4899',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 5,
    elevation: 7,
  },
  itemGradient: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 4,
    paddingRight: 6,
    paddingVertical: 3,
    borderRadius: 21,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  avatarShell: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1.2,
    borderColor: '#FDE68A',
  },
  senderAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
  },
  textContainer: {
    flex: 1,
    minWidth: 0,
    marginLeft: 6,
  },
  senderName: {
    color: '#FFFFFF',
    fontSize: 10.5,
    fontWeight: '900',
  },
  actionLine: {
    color: 'rgba(255,255,255,0.86)',
    fontSize: 9.5,
    fontWeight: '600',
    marginTop: 1,
  },
  giftName: {
    color: '#FEF08A',
    fontWeight: '900',
  },
  giftVisual: {
    width: 48,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  giftImage: {
    width: 30,
    height: 30,
  },
  giftEmoji: {
    fontSize: 24,
  },
  quantityPill: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    minWidth: 20,
    paddingHorizontal: 4,
    paddingVertical: 1,
    borderRadius: 8,
    backgroundColor: 'rgba(30,16,55,0.92)',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  quantityText: {
    color: '#FFFFFF',
    fontSize: 8.5,
    fontWeight: '900',
    textAlign: 'center',
  },
  receiverWrap: {
    width: 34,
    alignItems: 'center',
    marginLeft: 2,
  },
  receiverAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: '#FFFFFF',
  },
  receiverName: {
    maxWidth: 34,
    color: '#FFFFFF',
    fontSize: 7,
    fontWeight: '800',
    marginTop: -1,
  },
});
