import React, { useMemo } from 'react';
import { View, Image, StyleSheet, Text } from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Icon from 'react-native-vector-icons/Ionicons';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import { getUserAvatar, getCachedAvatarSource } from '../utils/avatarUtil';
import { normalizeCosmeticAsset, resolveFrameAsset } from '../utils/cosmeticResolver';
import SvgaView from './SvgaView';
import AssetImage from './AssetImage';
import { getRankFrame, HOLE_CONFIG } from './ranking/RankAvatar';

/**
 * Premium Avatar Component with Animated / Decorative Frame Overlays
 *
 * Supported Frame Types / Names:
 * - 'Rose frame' / 'rose': Romantic pink border with roses and sparkle gems
 * - 'Gold Angel Wings' / 'Galaxy Wings' / 'wings': Side wings with cosmic/golden ring
 * - 'Imperial Crown' / 'Golden Crown' / 'crown': Gleaming golden ring with royal crown
 * - 'Cyber Neon Frame' / 'Neon Rockstar' / 'neon': Cyan & violet high-tech neon borders
 * - 'Ruby Dragon Frame' / 'dragon': Fiery crimson flame ring
 * - 'Purple Crystal Frame' / 'crystal': Amethyst faceted crystal ring
 * - 'Sakura Blossom Frame' / 'sakura': Cherry blossom pastel flower ring
 * - Custom object: { name, previewColor, border, waveColors }
 */
function AvatarWithFrame({
  user,
  avatarSource,
  avatarUri,
  frame,
  rank,
  size = 80,
  frameScale: propFrameScale,
  showOnlineDot = true,
  isOnline = true,
  style,
}) {
  const rankNum = Number(rank || (typeof frame === 'string' && /top\s*1/i.test(frame) ? 1 : typeof frame === 'string' && /top\s*2/i.test(frame) ? 2 : typeof frame === 'string' && /top\s*3/i.test(frame) ? 3 : 0));
  const rankFrameSource = getRankFrame(rankNum);
  const resolvedFrame = useMemo(() => resolveFrameAsset(user, frame), [user, frame]);
  const frameName = String(resolvedFrame?.name || resolvedFrame?.id || '').toLowerCase();

  const uploadedFrame = useMemo(() => {
    const hasResolvedOverlay = Boolean(
      resolvedFrame?.animationUrl ||
      resolvedFrame?.frameOverlayUrl ||
      resolvedFrame?.overlayUrl ||
      resolvedFrame?.frameImageUrl ||
      resolvedFrame?.transparentImageUrl ||
      resolvedFrame?.imageUrl ||
      resolvedFrame?.image,
    );
    if (hasResolvedOverlay) return resolvedFrame;

    const inventoryList = Array.isArray(user?.storeInventory)
      ? user.storeInventory
      : Array.isArray(user?.inventory)
        ? user.inventory
        : Array.isArray(user?.activeAssets)
          ? user.activeAssets
          : [];

    if (!frameName || !inventoryList.length) return null;

    const searchKey = frameName.toLowerCase();
    const isFrameCategory = (item) => {
      const cat = String(item?.catalogItem?.category || item?.category || item?.type || '').trim().toLowerCase();
      return !cat || ['frame', 'frames', 'avatar_frame', 'profile_frame'].includes(cat);
    };
    const found =
      inventoryList.find((item) => {
        if (!isFrameCategory(item)) return false;
        const idMatch =
          String(item?._id || '').toLowerCase() === searchKey ||
          String(item?.id || '').toLowerCase() === searchKey ||
          String(item?.itemId || '').toLowerCase() === searchKey ||
          String(item?.catalogItem?._id || '').toLowerCase() === searchKey ||
          String(item?.catalogItem?.id || '').toLowerCase() === searchKey;
        const hasMedia = Boolean(
          item?.animationUrl ||
          item?.frameOverlayUrl ||
          item?.overlayUrl ||
          item?.frameImageUrl ||
          item?.imageUrl ||
          item?.image ||
          item?.catalogItem
        );
        return idMatch && hasMedia;
      }) ||
      inventoryList.find((item) => {
        if (!isFrameCategory(item)) return false;
        const nameMatch =
          String(item?.name || '').toLowerCase() === searchKey ||
          String(item?.catalogItem?.name || '').toLowerCase() === searchKey;
        const hasMedia = Boolean(
          item?.animationUrl ||
          item?.frameOverlayUrl ||
          item?.overlayUrl ||
          item?.frameImageUrl ||
          item?.imageUrl ||
          item?.image ||
          item?.catalogItem
        );
        return nameMatch && hasMedia;
      });
    return found ? normalizeCosmeticAsset(found) : null;
  }, [resolvedFrame, frameName, user?.storeInventory, user?.inventory, user?.activeAssets]);

  const frameOverlaySource =
    uploadedFrame?.frameOverlayUrl ||
    uploadedFrame?.overlayUrl ||
    uploadedFrame?.frameImageUrl ||
    uploadedFrame?.transparentImageUrl ||
    uploadedFrame?.imageUrl ||
    uploadedFrame?.image ||
    null;

  // Resolve user avatar strictly - never let the frame image or SVGA become the user's avatar
  const frameAssetUrl = uploadedFrame?.imageUrl || null;
  const explicitAvatar =
    avatarSource ||
    (typeof avatarUri === 'string' && avatarUri
      ? getCachedAvatarSource(avatarUri)
      : avatarUri);
  let avatar = explicitAvatar || getUserAvatar(user);

  if (
    avatar &&
    typeof avatar === 'object' &&
    avatar.uri &&
    (
      (frameAssetUrl && avatar.uri === frameAssetUrl) ||
      avatar.uri.toLowerCase().endsWith('.svga')
    )
  ) {
    avatar = getUserAvatar(null, user?.gender);
  }

  const isDefaultFrame = ['default', 'default frame', 'none', 'no frame', 'null'].includes(frameName.trim());
  const hasFrame = Boolean(uploadedFrame?.animationUrl || frameOverlaySource || (resolvedFrame && frameName && !isDefaultFrame));

  // Render specific luxury frame ornament overlays (fallback when no asset file uploaded)
  const renderFrameDecorations = () => {
    if (!hasFrame || uploadedFrame?.animationUrl || frameOverlaySource) return null;

    // 1. ROSE FRAME
    if (frameName.includes('rose')) {
      return (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <View style={[styles.decorBadge, { top: -4, right: -2 }]}>
            <Text style={{ fontSize: Math.max(12, size * 0.22) }}>🌸</Text>
          </View>
          <View style={[styles.decorBadge, { bottom: -2, left: -2 }]}>
            <Text style={{ fontSize: Math.max(12, size * 0.22) }}>🌹</Text>
          </View>
        </View>
      );
    }

    // 2. WINGS FRAME
    if (frameName.includes('wing')) {
      const isGold = frameName.includes('gold');
      const wingColor = isGold ? '#F59E0B' : '#A855F7';
      const wingGrad = isGold ? ['#F59E0B', '#D97706'] : ['#C084FC', '#7C3AED'];

      return (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <LinearGradient
            colors={wingGrad}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[
              styles.wingLeftShape,
              {
                width: Math.max(16, size * 0.26),
                height: Math.max(26, size * 0.46),
                left: -Math.max(10, size * 0.16),
                top: (size - Math.max(26, size * 0.46)) / 2,
              },
            ]}
          />
          <LinearGradient
            colors={wingGrad}
            start={{ x: 1, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={[
              styles.wingRightShape,
              {
                width: Math.max(16, size * 0.26),
                height: Math.max(26, size * 0.46),
                right: -Math.max(10, size * 0.16),
                top: (size - Math.max(26, size * 0.46)) / 2,
              },
            ]}
          />
        </View>
      );
    }

    // 3. CROWN FRAME
    if (frameName.includes('crown')) {
      return (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <View style={[styles.decorBadge, { top: -Math.max(14, size * 0.22), alignSelf: 'center' }]}>
            <Text style={{ fontSize: Math.max(16, size * 0.28) }}>👑</Text>
          </View>
        </View>
      );
    }

    // 4. CYBER NEON / ROCKSTAR FRAME
    if (frameName.includes('neon') || frameName.includes('rockstar')) {
      return (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <View style={[styles.decorBadge, { top: -4, right: -4 }]}>
            <MaterialCommunityIcons name="lightning-bolt" size={Math.max(14, size * 0.22)} color="#06B6D4" />
          </View>
          <View style={[styles.decorBadge, { bottom: -4, left: -4 }]}>
            <MaterialCommunityIcons name="music-note" size={Math.max(14, size * 0.22)} color="#8B5CF6" />
          </View>
        </View>
      );
    }

    // 5. DRAGON FRAME
    if (frameName.includes('dragon')) {
      return (
        <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
          <View style={[styles.decorBadge, { top: -6, alignSelf: 'center' }]}>
            <Text style={{ fontSize: Math.max(15, size * 0.25) }}>🔥</Text>
          </View>
        </View>
      );
    }

    // Unknown named frames still need a visible room representation. The
    // uploaded asset will take over automatically as soon as its URL arrives.
    return (
      <View
        style={[
          styles.genericFrameRing,
          {
            width: size + Math.max(4, Math.round(size * 0.12)),
            height: size + Math.max(4, Math.round(size * 0.12)),
            borderRadius: (size + Math.max(4, Math.round(size * 0.12))) / 2,
            borderColor: resolvedFrame?.previewColor || resolvedFrame?.borderColor || '#FBBF24',
          },
        ]}
        pointerEvents="none"
      />
    );
  };

  // Keep the user's avatar at exactly `size`; scale frames cleanly around each
  // avatar so small seat badges stay compact and profile avatars remain balanced.
  const defaultFrameScale = size >= 70 ? 1.38 : size >= 52 ? 1.34 : 1.28;
  const maxAllowedScale = size <= 48 ? 1.44 : 1.56;
  const configuredFrameScale =
    propFrameScale ??
    uploadedFrame?.frameScale ??
    uploadedFrame?.metadata?.frameScale ??
    resolvedFrame?.frameScale ??
    resolvedFrame?.metadata?.frameScale;
  const frameScaleText = String(configuredFrameScale ?? '').trim();
  const parsedFrameScale = Number(frameScaleText.replace(/%$/, ''));
  const normalizedFrameScale = frameScaleText.endsWith('%')
    ? parsedFrameScale / 100
    : parsedFrameScale > 3 && parsedFrameScale <= 300
      ? parsedFrameScale / 100
      : parsedFrameScale;
  // Re-center oversized legacy backend frame scales (e.g. 1.75-2.0) into a balanced range
  const fittedCustomScale = Number.isFinite(normalizedFrameScale) && normalizedFrameScale > 0
    ? (normalizedFrameScale >= 1.65 ? Math.min(maxAllowedScale, normalizedFrameScale * 0.8) : normalizedFrameScale)
    : null;
  const frameScale = fittedCustomScale
    ? Math.min(maxAllowedScale, Math.max(1.05, fittedCustomScale))
    : defaultFrameScale;
  const frameSize = Math.max(1, Math.round(size * frameScale));

  const defaultAvatar = getUserAvatar(null, user?.gender);

  const animFrameSource = useMemo(() => {
    if (isDefaultFrame) {
      return null;
    }
    if (uploadedFrame?.animationUrl && /\.svga(?:[?#]|$)/i.test(uploadedFrame.animationUrl)) {
      return uploadedFrame.animationUrl;
    }
    if (typeof frameOverlaySource === 'string' && /\.svga(?:[?#]|$)/i.test(frameOverlaySource)) {
      return frameOverlaySource;
    }

    // If an explicit uploaded/assigned frame media URL or static asset already exists
    // (e.g. PNG, WebP, GIF, JPG), NEVER overwrite it with local vip_frame_1..5 SVGAs.
    const hasExplicitOverlay = Boolean(
      (typeof frameOverlaySource === 'number') ||
      (typeof frameOverlaySource === 'string' && frameOverlaySource.trim().length > 0) ||
      (typeof uploadedFrame?.animationUrl === 'string' && /^(?:https?:\/\/|file:\/\/|content:\/\/|data:|asset:\/\/)/i.test(uploadedFrame.animationUrl.trim()))
    );
    if (hasExplicitOverlay) {
      return uploadedFrame?.animationUrl || null;
    }

    const combinedStr = `${frameName} ${uploadedFrame?.id || ''} ${uploadedFrame?.imageUrl || ''} ${typeof frameOverlaySource === 'string' ? frameOverlaySource : ''}`.toLowerCase();
    const vipMatch = combinedStr.match(/vip[_\s-]?frame[_\s-]?([1-5])|vip[_\s-]?([1-5])/i);
    if (vipMatch) {
      const lvl = vipMatch[1] || vipMatch[2];
      return `asset://animations/vip_frame_${lvl}.svga`;
    }
    if (combinedStr.includes('rose') || combinedStr.includes('blossom') || combinedStr.includes('starter')) {
      return 'asset://animations/vip_frame_1.svga';
    }
    if (combinedStr.includes('wing') || combinedStr.includes('angel') || combinedStr.includes('graceful') || combinedStr.includes('phoenix')) {
      return 'asset://animations/vip_frame_2.svga';
    }
    if (combinedStr.includes('neon') || combinedStr.includes('crystal') || combinedStr.includes('rockstar') || combinedStr.includes('tiara')) {
      return 'asset://animations/vip_frame_3.svga';
    }
    if (combinedStr.includes('dragon') || combinedStr.includes('fire') || combinedStr.includes('ruby')) {
      return 'asset://animations/vip_frame_4.svga';
    }
    if (combinedStr.includes('crown') || combinedStr.includes('imperial') || combinedStr.includes('gold') || combinedStr.includes('king') || combinedStr.includes('sovereign')) {
      return 'asset://animations/vip_frame_5.svga';
    }
    // Only fall back to VIP tier frame when no explicit named frame was resolved
    if (!hasFrame) {
      const userTier = Number(user?.svipLevel || user?.svip || user?.vipLevel || user?.vip || 0);
      if (userTier > 0) {
        return `asset://animations/vip_frame_${Math.min(Math.max(userTier, 1), 5)}.svga`;
      }
    }
    return uploadedFrame?.animationUrl || null;
  }, [uploadedFrame, frameOverlaySource, frameName, isDefaultFrame, hasFrame, user?.svipLevel, user?.svip, user?.vipLevel, user?.vip]);

  const staticFallbackFrame = useMemo(() => {
    if (typeof frameOverlaySource === 'string' && !/\.svga(?:[?#]|$)/i.test(frameOverlaySource)) {
      return frameOverlaySource;
    }
    if (uploadedFrame?.imageUrl && typeof uploadedFrame.imageUrl === 'string' && !/\.svga(?:[?#]|$)/i.test(uploadedFrame.imageUrl)) {
      return uploadedFrame.imageUrl;
    }
    if (uploadedFrame?.frameImageUrl && typeof uploadedFrame.frameImageUrl === 'string' && !/\.svga(?:[?#]|$)/i.test(uploadedFrame.frameImageUrl)) {
      return uploadedFrame.frameImageUrl;
    }
    const animUrl = uploadedFrame?.animationUrl || (typeof frameOverlaySource === 'string' ? frameOverlaySource : '');
    if (typeof animUrl === 'string' && /\.svga(?:[?#]|$)/i.test(animUrl)) {
      const vipMatch = animUrl.match(/vip_frame_([1-5])\.svga/i);
      if (vipMatch) {
        return `asset://vip/frame/vip_frame_${vipMatch[1]}.png`;
      }
      return animUrl.replace(/\.svga([?#]|$)/i, '.png$1');
    }
    return undefined;
  }, [uploadedFrame, frameOverlaySource]);

  return (
    <View style={[{ width: size, height: size, alignItems: 'center', justifyContent: 'center', overflow: 'visible' }, style]}>
      {/* Inner Avatar Image - Pure Borderless Circle with Solid Underlay */}
      <View
        style={[
          styles.avatarCircleMask,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
          },
        ]}
      >
        <Image
          source={defaultAvatar}
          style={[
            styles.avatarImage,
            StyleSheet.absoluteFillObject,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
            },
          ]}
          resizeMode="cover"
        />
        <AssetImage
          source={avatar}
          fallbackSource={defaultAvatar}
          resizeMethod="resize"
          fadeDuration={0}
          style={[
            styles.avatarImage,
            StyleSheet.absoluteFillObject,
            {
              width: size,
              height: size,
              borderRadius: size / 2,
            },
          ]}
          resizeMode="cover"
        />
      </View>

      {/* Rank Frame or Uploaded frame overlay */}
      {rankFrameSource ? (
        (() => {
          const cfg = HOLE_CONFIG[rankNum] || { holeRatio: 0.68, aspect: 1.0 };
          const fittedHoleRatio = Math.max(cfg.holeRatio, size <= 48 ? 0.72 : 0.66);
          const fW = Math.round(size / fittedHoleRatio);
          const fH = Math.round(fW * cfg.aspect);
          return (
            <Image
              source={rankFrameSource}
              style={{
                position: 'absolute',
                top: Math.round((size - fH) / 2),
                left: Math.round((size - fW) / 2),
                width: fW,
                height: fH,
                zIndex: 10,
              }}
              resizeMode="contain"
              pointerEvents="none"
            />
          );
        })()
      ) : animFrameSource ? (
        <View
          style={{
            position: 'absolute',
            top: (size - frameSize) / 2,
            left: (size - frameSize) / 2,
            width: frameSize,
            height: frameSize,
            zIndex: 10,
            justifyContent: 'center',
            alignItems: 'center',
          }}
          pointerEvents="none"
        >
          <SvgaView
            source={animFrameSource}
            fallbackImage={staticFallbackFrame}
            style={StyleSheet.absoluteFillObject}
            loops={0}
            resizeMode="contain"
          />
        </View>
      ) : frameOverlaySource ? (
        <AssetImage
          source={typeof frameOverlaySource === 'string' ? { uri: frameOverlaySource } : frameOverlaySource}
          style={{
            position: 'absolute',
            top: (size - frameSize) / 2,
            left: (size - frameSize) / 2,
            width: frameSize,
            height: frameSize,
            zIndex: 10,
          }}
          resizeMode="contain"
          pointerEvents="none"
        />
      ) : null}

      {/* Frame Decorative Ornaments (Fallback) */}
      {renderFrameDecorations()}

      {/* Online Status Dot */}
      {showOnlineDot && (
        <View
          style={[
            styles.onlineDot,
            {
              width: Math.max(10, Math.round(size * 0.16)),
              height: Math.max(10, Math.round(size * 0.16)),
              borderRadius: Math.max(5, Math.round(size * 0.08)),
              backgroundColor: isOnline ? '#10B981' : '#94A3B8',
              bottom: 0,
              right: 0,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  avatarCircleMask: {
    overflow: 'hidden',
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarImage: {
    backgroundColor: 'transparent',
  },
  decorBadge: {
    position: 'absolute',
    zIndex: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  genericFrameRing: {
    position: 'absolute',
    borderWidth: 2.5,
    backgroundColor: 'transparent',
    zIndex: 8,
  },
  wingLeftShape: {
    position: 'absolute',
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    borderTopRightRadius: 4,
    borderBottomRightRadius: 4,
    opacity: 0.95,
    zIndex: 5,
    transform: [{ rotate: '-18deg' }],
  },
  wingRightShape: {
    position: 'absolute',
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    borderTopLeftRadius: 4,
    borderBottomLeftRadius: 4,
    opacity: 0.95,
    zIndex: 5,
    transform: [{ rotate: '18deg' }],
  },
  onlineDot: {
    position: 'absolute',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    zIndex: 12,
  },
});

export default React.memo(AvatarWithFrame);
