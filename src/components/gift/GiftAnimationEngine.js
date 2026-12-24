import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  Image,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import GiftMedia from '../GiftMedia';
import { receiverPositionRegistry } from './constants/giftConfig';
import { resolveGiftVisual, sanitizeGiftLabel } from './giftMediaUtils';

const { width, height } = Dimensions.get('window');
const PREMIUM_TYPES = new Set(['SPECIAL', 'CENTER_STAGE', 'FULL_SCREEN', 'VIP', 'LUXURY']);

const firstReceiver = (animation) => animation?.receivers?.[0] || animation?.receiver || null;

export default function GiftAnimationEngine({ animation, onAnimationComplete, fullScreen = true }) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.72)).current;
  const translateY = useRef(new Animated.Value(34)).current;
  const ribbonOpacity = useRef(new Animated.Value(0)).current;
  const flightOpacity = useRef(new Animated.Value(0)).current;
  const flightScale = useRef(new Animated.Value(0.85)).current;
  const flightX = useRef(new Animated.Value(width / 2 - 26)).current;
  const flightY = useRef(new Animated.Value(height * 0.55 - 26)).current;
  const extraProgress = useRef(new Animated.Value(0)).current;
  const burstOpacity = useRef(new Animated.Value(0)).current;
  const burstScale = useRef(new Animated.Value(0.2)).current;
  const onCompleteRef = useRef(onAnimationComplete);
  onCompleteRef.current = onAnimationComplete;
  const [loadedMedia, setLoadedMedia] = useState(null);

  const nestedGift = animation?.gift && typeof animation.gift === 'object' ? animation.gift : {};
  const gift = {
    ...nestedGift,
    animationUrl: nestedGift.animationUrl || animation?.animationUrl || animation?.giftAnimationUrl,
    mediaUrl: nestedGift.mediaUrl || animation?.mediaUrl,
    image: nestedGift.image || animation?.giftImage || animation?.image,
    giftImage: nestedGift.giftImage || animation?.giftImage,
    icon: nestedGift.icon || animation?.giftIcon || animation?.icon,
    name: nestedGift.name || animation?.giftName || animation?.name,
    mediaType: nestedGift.mediaType || animation?.mediaType,
  };
  const animationType = String(animation?.animationType || gift.animationType || 'NORMAL').toUpperCase();
  const animationUrl = gift.animationUrl || gift.mediaUrl || animation?.animationUrl || '';
  const giftVisual = resolveGiftVisual(gift);
  const isSvga =
    String(gift.mediaType || '').toLowerCase() === 'svga' ||
    [animationUrl, giftVisual.giftImage, gift.image, gift.icon].some(
      (candidate) => /\.svga(?:[?#]|$)/i.test(String(candidate || ''))
    );
  const visualUrl = animationUrl || ((PREMIUM_TYPES.has(animationType) || isSvga) ? giftVisual.giftImage : '');
  const animationId = animation?.id || animation?.animationId || null;
  const receiver = firstReceiver(animation);
  const receiversList = Array.isArray(animation?.receivers) && animation.receivers.length > 0
    ? animation.receivers
    : (receiver ? [receiver] : []);
  const receiverId = receiver?.id || receiver?._id || receiver?.userId || receiver?.name;
  const target = receiverPositionRegistry.getTargetCenter(receiverId) || {
    x: width / 2,
    y: height * 0.28,
  };
  const targetX = Math.max(8, Math.min(width - 60, target.x - 26));
  const targetY = Math.max(24, Math.min(height - 72, target.y - 26));
  const extraTargets = receiversList.slice(1, 13).map((rec, idx) => {
    const rid = rec?.id || rec?._id || rec?.userId || rec?.name || `extra_${idx}`;
    const c = receiverPositionRegistry.getTargetCenter(rid) || {
      x: width / 2,
      y: height * 0.28,
    };
    return {
      key: `${rid}_${idx}`,
      x: c.x,
      y: c.y,
      tx: Math.max(8, Math.min(width - 60, c.x - 26)),
      ty: Math.max(24, Math.min(height - 72, c.y - 26)),
    };
  });
  const isFlightAnimation = !fullScreen && !PREMIUM_TYPES.has(animationType) && !isSvga;
  const flightSource = isSvga ? animationUrl : (giftVisual.giftImage || animationUrl);
  const hasAnyVisual = Boolean(visualUrl || flightSource || giftVisual.giftIcon);
  const mediaSource = isFlightAnimation ? flightSource : visualUrl || flightSource;
  const mediaKey = `${animationId}:${mediaSource}`;
  const mediaReady = !mediaSource || loadedMedia === mediaKey;
  const markMediaReady = useCallback(() => setLoadedMedia(mediaKey), [mediaKey]);

  useEffect(() => {
    if (!animationId || mediaReady) return undefined;
    // A failed download must release the queue, while slow downloads retain
    // their full visible playback duration after the media becomes ready.
    const loadingTimeout = setTimeout(() => onCompleteRef.current?.(animationId), 12000);
    return () => clearTimeout(loadingTimeout);
  }, [animationId, mediaKey, mediaReady]);

  useEffect(() => {
    if (!animation || !animationId) return undefined;

    if (!hasAnyVisual) {
      const noVisualTimer = setTimeout(() => onCompleteRef.current?.(animationId), 0);
      return () => clearTimeout(noVisualTimer);
    }

    if (!mediaReady) {
      opacity.setValue(0);
      ribbonOpacity.setValue(0);
      flightOpacity.setValue(0);
      burstOpacity.setValue(0);
      return undefined;
    }

    if (isFlightAnimation) {
      flightOpacity.setValue(1);
      flightScale.setValue(0.85);
      flightX.setValue(width / 2 - 26);
      flightY.setValue(height * 0.55 - 26);
      extraProgress.setValue(0);
      burstOpacity.setValue(0);
      burstScale.setValue(0.2);

      const flight = Animated.parallel([
        Animated.timing(flightX, {
          toValue: targetX,
          duration: 760,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(flightY, {
          toValue: targetY,
          duration: 760,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(extraProgress, {
          toValue: 1,
          duration: 760,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.sequence([
          Animated.timing(flightScale, { toValue: 1.15, duration: 250, useNativeDriver: true }),
          Animated.timing(flightScale, { toValue: 0.65, duration: 510, useNativeDriver: true }),
        ]),
      ]);
      let arrivalAnimation = null;

      flight.start(({ finished }) => {
        if (!finished) return;
        arrivalAnimation = Animated.sequence([
          Animated.delay(500),
          Animated.timing(burstOpacity, { toValue: 1, duration: 1, useNativeDriver: true }),
          Animated.parallel([
            Animated.timing(flightOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
            Animated.timing(flightScale, { toValue: 0.15, duration: 220, useNativeDriver: true }),
            Animated.timing(burstOpacity, { toValue: 0, duration: 360, useNativeDriver: true }),
            Animated.timing(burstScale, { toValue: 1.75, duration: 360, useNativeDriver: true }),
          ]),
        ]);
        arrivalAnimation.start(({ finished: completed }) => {
          if (completed) onCompleteRef.current?.(animationId);
        });
      });

      return () => {
        flight.stop();
        arrivalAnimation?.stop();
        flightOpacity.stopAnimation();
        flightScale.stopAnimation();
        flightX.stopAnimation();
        flightY.stopAnimation();
        burstOpacity.stopAnimation();
        burstScale.stopAnimation();
      };
    }

    opacity.setValue(0);
    scale.setValue(0.72);
    translateY.setValue(34);
    ribbonOpacity.setValue(0);
    flightOpacity.setValue(0);
    flightScale.setValue(1.15);
    flightX.setValue(width / 2 - 32);
    flightY.setValue(height * 0.44 - 32);
    extraProgress.setValue(0);
    burstOpacity.setValue(0);
    burstScale.setValue(0.35);

    const requestedDuration = Number(animation.duration || gift.duration || 3200);
    const duration = isSvga
      ? Math.min(8000, Math.max(3600, requestedDuration))
      : Math.min(6000, Math.max(2000, requestedDuration));
    const enterDuration = 320;
    const exitDuration = 260;
    const holdDuration = Math.max(1000, duration - enterDuration - exitDuration);
    const sequence = Animated.sequence([
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.spring(scale, { toValue: 1, friction: 7, tension: 55, useNativeDriver: true }),
        Animated.timing(translateY, {
          toValue: 0,
          duration: enterDuration,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(ribbonOpacity, { toValue: 1, duration: 240, useNativeDriver: true }),
      ]),
      Animated.delay(holdDuration),
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: exitDuration, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.55, duration: exitDuration, useNativeDriver: true }),
        Animated.timing(ribbonOpacity, { toValue: 0, duration: 200, useNativeDriver: true }),
        Animated.timing(flightOpacity, { toValue: 1, duration: 140, useNativeDriver: true }),
      ]),
      // Clearly visible glowing gift flying directly onto the recipient's avatar
      Animated.parallel([
        Animated.timing(flightX, {
          toValue: targetX - 6,
          duration: 680,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(flightY, {
          toValue: targetY - 6,
          duration: 680,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(extraProgress, {
          toValue: 1,
          duration: 680,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(flightScale, {
          toValue: 0.78,
          duration: 680,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
      ]),
      // Clear landing pulse + bright golden/pink ring burst right on the recipient's avatar
      Animated.parallel([
        Animated.timing(flightScale, { toValue: 1.0, duration: 120, useNativeDriver: true }),
        Animated.timing(burstOpacity, { toValue: 1, duration: 100, useNativeDriver: true }),
        Animated.timing(burstScale, { toValue: 1.4, duration: 120, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(flightScale, { toValue: 0.12, duration: 220, useNativeDriver: true }),
        Animated.timing(flightOpacity, { toValue: 0, duration: 220, useNativeDriver: true }),
        Animated.timing(burstScale, { toValue: 1.9, duration: 220, useNativeDriver: true }),
      ]),
      Animated.timing(burstOpacity, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]);

    sequence.start(({ finished }) => {
      if (finished) onCompleteRef.current?.(animationId);
    });
    return () => sequence.stop();
  }, [
    animation,
    animationId,
    burstOpacity,
    burstScale,
    flightOpacity,
    flightScale,
    flightX,
    flightY,
    extraProgress,
    gift.duration,
    hasAnyVisual,
    mediaReady,
    isSvga,
    isFlightAnimation,
    opacity,
    ribbonOpacity,
    scale,
    targetX,
    targetY,
    translateY,
  ]);

  if (!animation) return null;

  const quantity = Number(animation.quantity || 1);
  const senderName = animation.sender?.name || 'User';
  const baseReceiverName = receiver?.name || 'Host';
  const receiverName = receiversList.length > 1 ? `${baseReceiverName} +${receiversList.length - 1}` : baseReceiverName;

  if (isFlightAnimation) {
    return (
      <View style={styles.overlay} pointerEvents="none">
        <Animated.View
          style={[
            styles.flightVisual,
            {
              opacity: flightOpacity,
              transform: [{ translateX: flightX }, { translateY: flightY }, { scale: flightScale }],
            },
          ]}
        >
          {flightSource ? (
            <GiftMedia
              key={mediaKey}
              source={flightSource}
              mediaType={gift.mediaType}
              style={styles.flightImage}
              resizeMode="contain"
              repeat
              muted
              onLoad={markMediaReady}
            />
          ) : giftVisual.giftIcon ? (
            <Text style={styles.flightEmoji}>{giftVisual.giftIcon}</Text>
          ) : (
            <MaterialCommunityIcons name="gift" size={44} color="#FDE68A" />
          )}
          {quantity > 1 ? (
            <View style={styles.flightQuantity}>
              <Text style={styles.flightQuantityText}>x{quantity}</Text>
            </View>
          ) : null}
        </Animated.View>
        <Animated.View
          style={[
            styles.burst,
            {
              left: target.x - 30,
              top: target.y - 30,
              opacity: burstOpacity,
              transform: [{ scale: burstScale }],
            },
          ]}
        >
          <MaterialCommunityIcons name="star-four-points" size={40} color="#FDE68A" />
        </Animated.View>
        {extraTargets.map((et) => (
          <React.Fragment key={et.key}>
            <Animated.View
              style={[
                styles.flightVisual,
                {
                  opacity: flightOpacity,
                  transform: [
                    {
                      translateX: extraProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [width / 2 - 26, et.tx],
                      }),
                    },
                    {
                      translateY: extraProgress.interpolate({
                        inputRange: [0, 1],
                        outputRange: [height * 0.55 - 26, et.ty],
                      }),
                    },
                    { scale: flightScale },
                  ],
                },
              ]}
            >
              {(giftVisual.staticImage || (giftVisual.giftImage && !/\.svga(?:[?#]|$)/i.test(giftVisual.giftImage))) ? (
                <Image
                  source={{ uri: giftVisual.staticImage || giftVisual.giftImage }}
                  style={styles.flightImage}
                  resizeMode="contain"
                />
              ) : giftVisual.giftIcon ? (
                <Text style={styles.flightEmoji}>{giftVisual.giftIcon}</Text>
              ) : (
                <MaterialCommunityIcons name="gift" size={44} color="#FDE68A" />
              )}
              {quantity > 1 ? (
                <View style={styles.flightQuantity}>
                  <Text style={styles.flightQuantityText}>x{quantity}</Text>
                </View>
              ) : null}
            </Animated.View>
            <Animated.View
              style={[
                styles.burst,
                {
                  left: et.x - 30,
                  top: et.y - 30,
                  opacity: burstOpacity,
                  transform: [{ scale: burstScale }],
                },
              ]}
            >
              <MaterialCommunityIcons name="star-four-points" size={40} color="#FDE68A" />
            </Animated.View>
          </React.Fragment>
        ))}
      </View>
    );
  }

  const stageSource = visualUrl || flightSource;
  const safeFallback =
    giftVisual.staticImage && giftVisual.staticImage !== stageSource
      ? { uri: giftVisual.staticImage }
      : undefined;

  return (
    <View style={styles.overlay} pointerEvents="none">
      <Animated.View style={[styles.mediaStage, { opacity, transform: [{ translateY }, { scale }] }]}>
        {stageSource ? <GiftMedia
          key={mediaKey}
          source={stageSource}
          mediaType={gift.mediaType}
          style={styles.media}
          resizeMode="contain"
          fallbackSource={safeFallback}
          repeat
          muted
          onLoad={markMediaReady}
        /> : <Text style={{ fontSize: Math.round(width * 0.5) }}>{giftVisual.giftIcon || '🎁'}</Text>}
      </Animated.View>
      <Animated.View style={[styles.ribbonWrap, { opacity: ribbonOpacity }]}>
        <LinearGradient
          colors={['rgba(49,17,82,0.94)', 'rgba(190,24,93,0.96)', 'rgba(79,70,229,0.94)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 0 }}
          style={styles.ribbon}
        >
          <Text style={styles.sender} numberOfLines={1}>{senderName}</Text>
          <Text style={styles.action}> sent </Text>
          <Text style={styles.giftName} numberOfLines={1}>{sanitizeGiftLabel(gift.name, 'Gift')}</Text>
          <Text style={styles.action}> to </Text>
          <Text style={styles.receiver} numberOfLines={1}>{receiverName}</Text>
          <View style={styles.quantityPill}>
            <Text style={styles.quantityText}>x{quantity}</Text>
          </View>
        </LinearGradient>
      </Animated.View>
      {/* Post-animation lightweight glowing gift icon that flies clearly onto recipient's avatar & vanishes */}
      <Animated.View
        style={[
          styles.flightVisual,
          styles.avatarFlightHalo,
          {
            opacity: flightOpacity,
            transform: [{ translateX: flightX }, { translateY: flightY }, { scale: flightScale }],
          },
        ]}
      >
        {(giftVisual.staticImage || (giftVisual.giftImage && !/\.svga(?:[?#]|$)/i.test(giftVisual.giftImage))) ? (
          <Image
            source={{ uri: giftVisual.staticImage || giftVisual.giftImage }}
            style={styles.avatarFlightImage}
            resizeMode="contain"
          />
        ) : (
          <Text style={styles.flightEmoji}>{giftVisual.giftIcon || '🎁'}</Text>
        )}
      </Animated.View>
      <Animated.View
        style={[
          styles.burst,
          styles.avatarArrivalRing,
          {
            left: target.x - 32,
            top: target.y - 32,
            opacity: burstOpacity,
            transform: [{ scale: burstScale }],
          },
        ]}
      >
        <MaterialCommunityIcons name="star-four-points" size={38} color="#FEF08A" />
      </Animated.View>
      {extraTargets.map((et) => (
        <React.Fragment key={`post_${et.key}`}>
          <Animated.View
            style={[
              styles.flightVisual,
              styles.avatarFlightHalo,
              {
                opacity: flightOpacity,
                transform: [
                  {
                    translateX: extraProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [width / 2 - 32, et.tx - 6],
                    }),
                  },
                  {
                    translateY: extraProgress.interpolate({
                      inputRange: [0, 1],
                      outputRange: [height * 0.44 - 32, et.ty - 6],
                    }),
                  },
                  { scale: flightScale },
                ],
              },
            ]}
          >
            {(giftVisual.staticImage || (giftVisual.giftImage && !/\.svga(?:[?#]|$)/i.test(giftVisual.giftImage))) ? (
              <Image
                source={{ uri: giftVisual.staticImage || giftVisual.giftImage }}
                style={styles.avatarFlightImage}
                resizeMode="contain"
              />
            ) : (
              <Text style={styles.flightEmoji}>{giftVisual.giftIcon || '🎁'}</Text>
            )}
          </Animated.View>
          <Animated.View
            style={[
              styles.burst,
              styles.avatarArrivalRing,
              {
                left: et.x - 32,
                top: et.y - 32,
                opacity: burstOpacity,
                transform: [{ scale: burstScale }],
              },
            ]}
          >
            <MaterialCommunityIcons name="star-four-points" size={38} color="#FEF08A" />
          </Animated.View>
        </React.Fragment>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10400,
    elevation: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaStage: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  media: { width: '100%', height: '100%' },
  flightVisual: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 52,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flightImage: { width: 52, height: 52 },
  flightEmoji: { fontSize: 42, textAlign: 'center' },
  flightQuantity: {
    position: 'absolute',
    right: -8,
    bottom: -3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 10,
    backgroundColor: '#4C1D95',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  flightQuantityText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  burst: {
    position: 'absolute',
    width: 60,
    height: 60,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ribbonWrap: {
    position: 'absolute',
    top: height * 0.68,
    maxWidth: width - 28,
    borderRadius: 18,
    overflow: 'hidden',
  },
  ribbon: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.38)',
    borderRadius: 18,
  },
  sender: { maxWidth: width * 0.2, color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  action: { color: 'rgba(255,255,255,0.8)', fontSize: 10, fontWeight: '600' },
  giftName: { maxWidth: width * 0.22, color: '#FEF08A', fontSize: 11, fontWeight: '900' },
  receiver: { maxWidth: width * 0.18, color: '#BAE6FD', fontSize: 11, fontWeight: '800' },
  quantityPill: { marginLeft: 7, paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, backgroundColor: '#FDE047' },
  quantityText: { color: '#4C1D95', fontSize: 10, fontWeight: '900' },
  avatarFlightHalo: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(124, 58, 237, 0.55)',
    borderWidth: 2,
    borderColor: '#FEF08A',
    shadowColor: '#F472B6',
    shadowOpacity: 0.9,
    shadowRadius: 12,
    elevation: 14,
  },
  avatarFlightImage: {
    width: 48,
    height: 48,
  },
  avatarArrivalRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 3,
    borderColor: '#FDE047',
    backgroundColor: 'rgba(236, 72, 153, 0.25)',
  },
});
