import React from 'react';
import { Image } from 'react-native';

const YARO_COIN_ICON = require('../assets/icons/coin.png');

export default function YaroCoinIcon({ size = 18, style }) {
  return (
    <Image
      source={YARO_COIN_ICON}
      style={[{ width: size, height: size, resizeMode: 'contain' }, style]}
    />
  );
}

export { YARO_COIN_ICON };
