import React, { useEffect, useMemo, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { seatReactionMedia } from '../../utils/seatReactions';

const PIP_LAYOUTS = {
  1: [[0.5, 0.5]],
  2: [[0.28, 0.28], [0.72, 0.72]],
  3: [[0.28, 0.28], [0.5, 0.5], [0.72, 0.72]],
  4: [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]],
  5: [[0.28, 0.28], [0.72, 0.28], [0.5, 0.5], [0.28, 0.72], [0.72, 0.72]],
  6: [[0.28, 0.24], [0.72, 0.24], [0.28, 0.5], [0.72, 0.5], [0.28, 0.76], [0.72, 0.76]],
};

const HAND_RESULTS = {
  rock: { glyph: '✊', bg: '#7C3AED', border: '#DDD6FE' },
  paper: { glyph: '✋', bg: '#0284C7', border: '#BAE6FD' },
  scissors: { glyph: '✌️', bg: '#E11D48', border: '#FECDD3' },
};

export default React.memo(function SeatReaction({ id, emoji, gifUrl, emojiData, size = 54 }) {
  const media = useMemo(() => seatReactionMedia({ emoji, gifUrl, emojiData }), [emoji, gifUrl, emojiData]);
  const [failedSource, setFailedSource] = useState(0);
  const diceValue = Number(emojiData?.diceValue);
  const hasDiceOutcome = String(emoji || emojiData?.code || '').toLowerCase() === 'ludo_dice' && Number.isInteger(diceValue) && diceValue >= 1 && diceValue <= 6;
  const handKey = String(emojiData?.handResult || '').toLowerCase();
  const hasHandOutcome = String(emoji || emojiData?.code || '').toLowerCase() === 'hand_dice' && Boolean(HAND_RESULTS[handKey]);
  const [showOutcome, setShowOutcome] = useState(false);

  useEffect(() => {
    setFailedSource(0);
    setShowOutcome(false);
    if (!hasDiceOutcome && !hasHandOutcome) return undefined;
    const timer = setTimeout(() => setShowOutcome(true), 1350);
    return () => clearTimeout(timer);
  }, [id, media, hasDiceOutcome, hasHandOutcome]);

  const source = media.sources[failedSource];
  const dieBox = Math.round(size * 1.05);
  const pipSize = Math.max(7, Math.round(dieBox * (diceValue === 1 ? 0.24 : 0.16)));

  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -Math.round(size * 0.2),
        width: size * 1.4,
        height: size * 1.4,
        alignItems: 'center',
        justifyContent: 'center',
        alignSelf: 'center',
        zIndex: 99999,
        elevation: 99999,
      }}
    >
      {showOutcome && hasDiceOutcome ? (
        <View
          style={{
            width: dieBox,
            height: dieBox,
            borderRadius: Math.round(dieBox * 0.24),
            backgroundColor: '#FFFBEB',
            borderWidth: 2.5,
            borderColor: '#F59E0B',
            position: 'relative',
            shadowColor: '#000',
            shadowOpacity: 0.35,
            shadowRadius: 4,
            elevation: 8,
          }}
        >
          {(PIP_LAYOUTS[diceValue] || PIP_LAYOUTS[1]).map(([px, py], i) => (
            <View
              key={i}
              style={{
                position: 'absolute',
                width: pipSize,
                height: pipSize,
                borderRadius: pipSize / 2,
                backgroundColor: diceValue === 1 ? '#DC2626' : '#1E293B',
                left: Math.round(px * (dieBox - 5) - pipSize / 2),
                top: Math.round(py * (dieBox - 5) - pipSize / 2),
              }}
            />
          ))}
        </View>
      ) : showOutcome && hasHandOutcome ? (
        <View
          style={{
            width: dieBox,
            height: dieBox,
            borderRadius: dieBox / 2,
            backgroundColor: HAND_RESULTS[handKey].bg,
            borderWidth: 2.5,
            borderColor: HAND_RESULTS[handKey].border,
            alignItems: 'center',
            justifyContent: 'center',
            elevation: 8,
          }}
        >
          <Text allowFontScaling={false} style={{ fontSize: Math.round(dieBox * 0.56), includeFontPadding: false }}>
            {HAND_RESULTS[handKey].glyph}
          </Text>
        </View>
      ) : source ? (
        <Image
          key={failedSource}
          testID="seat-reaction-image"
          source={source}
          onError={() => setFailedSource(index => index + 1)}
          style={{ width: size * 1.25, height: size * 1.25 }}
          resizeMode="contain"
        />
      ) : (
        <Text
          allowFontScaling={false}
          style={{
            color: '#FFFFFF',
            fontSize: Math.round(size * 0.95),
            lineHeight: Math.ceil(size * 1.15),
            includeFontPadding: false,
            textAlign: 'center',
          }}
        >
          {media.text}
        </Text>
      )}
    </View>
  );
});
