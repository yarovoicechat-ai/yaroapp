import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Dimensions,
  Image,
} from 'react-native';
import { resolveGiftVisual, sanitizeGiftLabel } from './giftMediaUtils';
import { formatCompactBalance } from '../../utils/numberUtil';

const { width } = Dimensions.get('window');
const H_PADDING = 10;
const GAP = 6;
// Exactly 4 columns per row
export const CARD_WIDTH = Math.floor((width - H_PADDING * 2 - GAP * 3) / 4);

function GiftCard({ gift, isSelected = false, onSelect }) {
  const isSelectedBool = Boolean(isSelected);

  const price = Number(
    gift.price !== undefined
      ? gift.price
      : (gift.cost !== undefined ? gift.cost : (gift.priceDiamonds || 0))
  );

  const giftVisual = resolveGiftVisual(gift);
  const staticCandidate = giftVisual.staticImage || null;
  const safeEmoji = giftVisual.giftIcon || '🎁';
  const safeName = sanitizeGiftLabel(gift.name, 'Gift');

  const handlePress = React.useCallback(() => {
    onSelect(gift);
  }, [onSelect, gift]);

  return (
    <TouchableOpacity
      style={[
        styles.container,
        isSelectedBool && styles.containerSelected,
      ]}
      onPress={handlePress}
      activeOpacity={0.75}
    >
      <View style={styles.mediaContainer}>
        {staticCandidate ? (
          <Image
            source={{ uri: staticCandidate }}
            style={styles.media}
            resizeMode="contain"
            fadeDuration={0}
          />
        ) : (
          <Text style={styles.emojiIcon}>{safeEmoji}</Text>
        )}
      </View>

      <Text
        style={[styles.giftName, isSelectedBool && styles.giftNameSelected]}
        numberOfLines={1}
      >
        {safeName}
      </Text>

      <View style={styles.priceRow}>
        <Image
          source={require('../../assets/icons/coin.png')}
          style={styles.coinIcon}
          resizeMode="contain"
        />
        <Text style={styles.priceText}>
          {formatCompactBalance(price)}
        </Text>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    width: CARD_WIDTH,
    height: 112,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
    paddingVertical: 6,
    marginBottom: GAP,
    backgroundColor: 'transparent',
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  containerSelected: {
    backgroundColor: '#FDF2F8',
    borderColor: '#EC4899',
  },
  mediaContainer: {
    width: 54,
    height: 54,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  media: {
    width: 52,
    height: 52,
  },
  emojiIcon: {
    fontSize: 36,
  },
  giftName: {
    color: '#1F2937',
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: '96%',
    marginBottom: 2,
  },
  giftNameSelected: {
    color: '#111827',
    fontWeight: '700',
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  coinIcon: {
    width: 11,
    height: 11,
  },
  priceText: {
    color: '#6B7280',
    fontSize: 10.5,
    fontWeight: '600',
  },
});

export default React.memo(GiftCard, (prevProps, nextProps) => {
  const prevId = prevProps.gift?._id || prevProps.gift?.id;
  const nextId = nextProps.gift?._id || nextProps.gift?.id;
  return (
    prevId === nextId &&
    Boolean(prevProps.isSelected) === Boolean(nextProps.isSelected) &&
    prevProps.gift?.price === nextProps.gift?.price &&
    prevProps.gift?.cost === nextProps.gift?.cost &&
    prevProps.gift?.name === nextProps.gift?.name &&
    prevProps.gift?.image === nextProps.gift?.image &&
    prevProps.gift?.thumbnail === nextProps.gift?.thumbnail
  );
});
