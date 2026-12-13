import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import Svg, { Defs, LinearGradient, Stop, Polygon } from 'react-native-svg';
export const calculatorAssets = {
  frame: require('../../assets/calculator/calc_frame_plain.png'),
  title: require('../../assets/calculator/calc_badge_text.png'),
  help: require('../../assets/calculator/calc_help_btn.png'),
  close: require('../../assets/calculator/calc_close_btn.png'),
  confirm: require('../../assets/calculator/calc_confirm_btn.png'),
  star: require('../../assets/calculator/calc_star.png'),
  heart: require('../../assets/calculator/calc_heart.png'),
};
export function CalculatorRibbon({ title, setup = false, small = false }) {
  return <View style={[styles.ribbon, small && styles.small]} pointerEvents="none">
    {setup ? <Image source={calculatorAssets.title} style={StyleSheet.absoluteFill} resizeMode="contain" /> : <>
      <Svg width="100%" height="100%" viewBox="0 0 440 110" preserveAspectRatio="none">
        <Defs><LinearGradient id="ribbonBlue" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#0079ff" /><Stop offset="0.45" stopColor="#061f91" /><Stop offset="1" stopColor="#003fe8" />
        </LinearGradient></Defs>
        <Polygon points="34,8 406,8 434,55 406,102 34,102 6,55" fill="#09c9ff" stroke="#47eaff" strokeWidth="5" />
        <Polygon points="38,15 402,15 426,55 402,95 38,95 14,55" fill="url(#ribbonBlue)" stroke="white" strokeWidth="3" />
        <Polygon points="43,23 397,23 416,55 397,87 43,87 24,55" fill="none" stroke="#00e8ff" strokeWidth="2" />
      </Svg>
      <Text style={[styles.title, small && styles.smallTitle]} numberOfLines={1}>{title}</Text>
    </>}
  </View>;
}
export function CalculatorDecorations() {
  return <View style={styles.decorations} pointerEvents="none">
    <Image source={calculatorAssets.star} style={[styles.decor, { left: '4%', top: 15, width: 42, height: 42, transform: [{ rotate: '-18deg' }] }]} />
    <Image source={calculatorAssets.heart} style={[styles.decor, { left: '23%', top: -2, width: 35, height: 35 }]} />
    <Image source={calculatorAssets.star} style={[styles.decor, { right: '23%', top: 0, width: 38, height: 38, transform: [{ rotate: '16deg' }] }]} />
    <Image source={calculatorAssets.heart} style={[styles.decor, { right: '4%', top: 18, width: 37, height: 37 }]} />
  </View>;
}
const styles = StyleSheet.create({
  ribbon: { width: 200, height: 52, alignItems: 'center', justifyContent: 'center' },
  small: { width: 138, height: 35 }, title: { position: 'absolute', left: 27, right: 27, color: 'white', textAlign: 'center', fontSize: 17, fontWeight: '800' },
  smallTitle: { left: 17, right: 17, fontSize: 10 },
  decorations: { position: 'absolute', left: 8, right: 8, top: -48, height: 65 }, decor: { position: 'absolute', resizeMode: 'contain' },
});
