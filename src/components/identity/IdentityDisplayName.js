import React, { memo, useEffect, useState } from 'react';
import { Text } from 'react-native';

// Styled identity name renderer without per-frame JS color loops.
const IdentityDisplayName = memo(function IdentityDisplayName({
  name = 'User', effect, vipTier, isOfficial = false, fontSize = 14,
  fontWeight = 'bold', numberOfLines = 1, style,
}) {
  const config = effect?.config || effect || {};
  const supplied = config.colors || config.gradient;
  const [clock, setClock] = useState(Date.now());
  const expiresAt = config.expiresAt ? new Date(config.expiresAt).getTime() : null;
  const styled = config.enabled !== false && (!expiresAt || expiresAt > clock) && Boolean(supplied?.length || vipTier?.nameColor);
  const rawBase = supplied?.[0] || vipTier?.nameColor || '#FFD700';
  const base = /^#?(000|111|222|000000|111827|0f172a|black)/i.test(String(rawBase).trim()) ? '#FFD700' : rawBase;
  const text = String(name || '').trim();
  const rawPrefix = String(config.prefixBadge || '').replace(/\u{1F451}/gu, '').trim();
  const fullName = rawPrefix ? rawPrefix + ' ' + text : text;

  useEffect(() => {
    if (!expiresAt || expiresAt <= clock) return undefined;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(2147483647, expiresAt - clock + 10));
    return () => clearTimeout(timer);
  }, [expiresAt, clock]);

  return (
    <Text
      accessibilityLabel={text}
      numberOfLines={numberOfLines}
      style={[
        {
          fontSize,
          fontWeight,
          color: '#FFD700',
          textShadowColor: 'rgba(0, 0, 0, 0.9)',
          textShadowOffset: { width: 0, height: 1 },
          textShadowRadius: 2.5,
        },
        style,
        styled && { color: base },
      ]}
    >
      {fullName}
    </Text>
  );
});

export default IdentityDisplayName;
