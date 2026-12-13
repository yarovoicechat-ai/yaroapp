import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { resolveMediaUrl } from '../utils/assetUrl';
import { useAdaptiveSelector } from '../performance/adaptiveRuntime';

const selectNetworkProfile = runtime => runtime.networkProfile;

// Retry the requested asset itself. Never replace a failed custom asset with
// an unrelated default avatar or seat, but smoothly show fallbackSource underneath with 0ms delay.
export default function AssetImage({ source, fallbackSource, style, onError, onLoad, ...props }) {
  const networkProfile = useAdaptiveSelector(selectNetworkProfile);
  const uri = resolveMediaUrl(source);
  const [state, setState] = useState({ uri, attempt: 0, status: 'loading' });
  const current = state.uri === uri ? state : { uri, attempt: 0, status: 'loading' };

  useEffect(() => {
    setState({ uri, attempt: 0, status: 'loading' });
  }, [uri]);

  useEffect(() => {
    if (networkProfile === 'good' && current.status === 'error') {
      setState({ uri, attempt: 0, status: 'loading' });
    }
  }, [networkProfile, current.status, uri]);

  useEffect(() => {
    if (current.status !== 'retry') return undefined;
    const timer = setTimeout(() => {
      setState(previous => (previous.uri === uri
        ? { uri, attempt: previous.attempt + 1, status: 'loading' }
        : previous));
    }, 800 * (current.attempt + 1));
    return () => clearTimeout(timer);
  }, [uri, current.status, current.attempt]);

  if (!uri || typeof source === 'number') {
    return <Image {...props} source={source || fallbackSource} style={style} onError={onError} onLoad={onLoad} />;
  }

  const flattened = StyleSheet.flatten(style) || {};
  const borderRadius = flattened.borderRadius;
  const isGif = /\.gif(?:[?#]|$)/i.test(uri) || /^data:image\/gif/i.test(uri);
  const maxRetries = networkProfile === 'offline' ? 0 : (['poor', 'veryPoor'].includes(networkProfile) ? 1 : 2);

  return (
    <View style={style}>
      {fallbackSource ? (
        <Image
          {...props}
          source={fallbackSource}
          style={[StyleSheet.absoluteFillObject, { borderRadius }]}
          fadeDuration={0}
        />
      ) : null}
      <Image
        {...props}
        resizeMethod={props.resizeMethod || (isGif ? 'auto' : 'resize')}
        resizeMultiplier={props.resizeMultiplier || (['poor', 'veryPoor'].includes(networkProfile) ? 0.72 : undefined)}
        key={`${uri}:${current.attempt}`}
        source={{
          ...(typeof source === 'object' ? source : {}),
          uri,
          ...(current.attempt > 0 ? { cache: 'reload' } : { cache: 'force-cache' }),
        }}
        style={[StyleSheet.absoluteFillObject, { borderRadius }]}
        fadeDuration={0}
        onLoad={event => {
          setState(previous => (previous.uri === uri ? { ...previous, status: 'ready' } : previous));
          onLoad?.(event);
        }}
        onError={event => {
          setState(previous => (previous.uri === uri
            ? { ...previous, status: previous.attempt < maxRetries ? 'retry' : 'error' }
            : previous));
          onError?.(event);
        }}
      />
      {current.status === 'error' && !fallbackSource ? (
        <Pressable
          accessibilityLabel="Retry image loading"
          style={styles.overlay}
          onPress={() => setState({ uri, attempt: 0, status: 'loading' })}
        >
          <Text style={styles.retry}>↻</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  retry: { color: '#94A3B8', fontSize: 22 },
});
