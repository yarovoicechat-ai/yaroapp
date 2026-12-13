import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Pressable,
  Text,
  View,
  requireNativeComponent,
} from 'react-native';
import { SvgUri } from 'react-native-svg';
import Video from 'react-native-video';
import { SvgaPlayer } from '@dasimems/react-native-svga';
import AssetImage from './AssetImage';
import { resolveMediaUrl } from '../utils/assetUrl';
import { reserveDecorativeEffect, useAdaptiveSelector } from '../performance/adaptiveRuntime';

const selectProfile = runtime => runtime.profile;
const selectNetworkProfile = runtime => runtime.networkProfile;

export const NativeSvgaPlayer = Platform.OS === 'android'
  ? requireNativeComponent('SvgaPlayerView')
  : null;

const inferType = (uri, explicitType) => {
  const cleanUri = String(uri || '').split('?')[0].toLowerCase();
  if (cleanUri.endsWith('.svga')) return 'svga';
  if (cleanUri.endsWith('.svg')) return 'svg';
  if (cleanUri.endsWith('.gif')) return 'gif';
  if (cleanUri.endsWith('.webp')) return 'webp';
  if (/\.(?:mp4|m4v|mov)$/.test(cleanUri)) return 'video';
  if (explicitType) return String(explicitType).toLowerCase();
  return 'image';
};

const GiftMedia = ({
  source,
  mediaType,
  style,
  resizeMode = 'contain',
  fallbackSource,
  repeat = true,
  muted = true,
  onFinish,
  onLoad,
  onError,
}) => {
  const profile = useAdaptiveSelector(selectProfile);
  const networkProfile = useAdaptiveSelector(selectNetworkProfile);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [fallbackFailed, setFallbackFailed] = useState(false);
  useEffect(() => { setFailed(false); setFallbackFailed(false); setAttempt(0); }, [source]);
  useEffect(() => {
    if (!failed || attempt >= 2) return undefined;
    const timer = setTimeout(() => { setAttempt(value => value + 1); setFailed(false); }, 1000 * (attempt + 1));
    return () => clearTimeout(timer);
  }, [failed, attempt]);
  const fail = useCallback(error => { setFailed(true); onError?.(error); }, [onError]);
  const resolvedSource = useMemo(() => {
    if (!source) return '';
    const raw = typeof source === 'object' ? source?.uri : source;
    if (typeof raw !== 'string') return '';
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (/^(?:https?:\/\/|file:\/\/|content:\/\/|data:|asset:\/\/)/i.test(trimmed)) {
      return trimmed;
    }
    if (/^(?:animations\/|assets\/)/i.test(trimmed)) {
      return `asset://${trimmed.replace(/^assets\//i, '')}`;
    }
    return resolveMediaUrl(trimmed);
  }, [source]);
  const type = useMemo(() => inferType(resolvedSource || source, mediaType), [resolvedSource, source, mediaType]);
  const [effectAllowed, setEffectAllowed] = useState(true);
  const fallbackUri = typeof fallbackSource === 'object' ? fallbackSource?.uri : fallbackSource;
  const usableFallback = Boolean(fallbackUri) && inferType(fallbackUri) !== 'svga' && !fallbackFailed;
  const reducedEffects = profile !== 'high';
  const networkConstrained = ['poor', 'veryPoor', 'offline'].includes(networkProfile);

  useEffect(() => {
    if (type !== 'svga') {
      setEffectAllowed(true);
      return undefined;
    }
    const release = reserveDecorativeEffect(profile);
    setEffectAllowed(Boolean(release));
    return release || undefined;
  }, [resolvedSource, type, profile]);

  if (type === 'svga' && (!effectAllowed || (networkConstrained && /^https?:/i.test(resolvedSource)))) {
    if (usableFallback) {
      return <AssetImage source={fallbackSource} style={style} resizeMode={resizeMode} onLoad={onLoad} />;
    }
    return null;
  }
  const flattenedStyle = StyleSheet.flatten(style) || {};
  const width = flattenedStyle.width || '100%';
  const height = flattenedStyle.height || '100%';

  if (!resolvedSource || failed) {
    if (usableFallback) {
      return (
        <AssetImage
          source={fallbackSource}
          style={style}
          resizeMode={resizeMode}
          onLoad={onLoad}
          onError={() => {
            setFallbackFailed(true);
            onLoad?.();
          }}
        />
      );
    }
    return (
      <Pressable style={[styles.fallback, style]} accessibilityLabel="Retry media loading"
        onPress={() => { setAttempt(value => value + 1); setFailed(false); setFallbackFailed(false); }}>
        <Text style={{ color: '#94A3B8', fontSize: 22 }}>↻</Text>
      </Pressable>
    );
  }

  if (type === 'svga') {
    if (NativeSvgaPlayer) {
      return (
        <View style={[styles.svgaWrapper, style]} pointerEvents="none">
          <NativeSvgaPlayer
            key={`${resolvedSource}:${attempt}`}
            source={resolvedSource}
            style={styles.svgaNative}
            loops={!reducedEffects && repeat ? 0 : 1}
            autoPlay={effectAllowed}
            muteBuiltInAudio={muted}
            resizeMode={resizeMode}
            scaleMode={resizeMode === 'contain' ? 'aspectFit' : 'aspectFill'}
            onPlaybackFinished={onFinish}
            onPlaybackReady={onLoad}
            onPlaybackError={fail}
          />
        </View>
      );
    }
    return (
      <SvgaPlayer
        key={`${resolvedSource}:${attempt}`}
        source={resolvedSource}
        style={style}
        loops={!reducedEffects && repeat ? 0 : 1}
        autoPlay={effectAllowed}
        muteBuiltInAudio={muted}
        scaleMode={resizeMode === 'contain' ? 'aspectFit' : 'aspectFill'}
        onFinish={onFinish}
        onStart={onLoad}
        onError={fail}
      />
    );
  }

  if (type === 'svg') {
    return (
      <SvgUri
        key={`${source}:${attempt}`}
        uri={source}
        width={width}
        height={height}
        onLoad={onLoad}
        onError={fail}
      />
    );
  }

  if (type === 'video' || type === 'mp4') {
    return (
      <Video
        key={`${source}:${attempt}`}
        source={{ uri: source }}
        style={style}
        resizeMode={resizeMode}
        repeat={!reducedEffects && repeat}
        muted={muted}
        paused={reducedEffects || networkConstrained}
        playInBackground={false}
        playWhenInactive={false}
        ignoreSilentSwitch="ignore"
        onLoad={onLoad}
        onError={fail}
      />
    );
  }

  // Fresco dependencies enable animated GIF and animated WebP playback on
  // Android; static PNG/JPEG/WebP uses the same component.
  return (
    <AssetImage
      source={{ uri: source }}
      style={style}
      resizeMode={resizeMode}
      onLoad={onLoad}
      onError={fail}
    />
  );
};

const styles = StyleSheet.create({
  svgaWrapper: {
    backgroundColor: 'transparent',
    overflow: 'hidden',
  },
  svgaNative: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'transparent',
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});

export default GiftMedia;
