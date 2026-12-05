import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet, TouchableOpacity } from 'react-native';

interface GameLoadingProps {
  message?: string;
  onClose?: () => void;
}

export const GameLoading: React.FC<GameLoadingProps> = ({
  message = 'Loading Greedy King...',
  onClose,
}) => {
  return (
    <View style={styles.container}>
      {Boolean(onClose) && (
        <TouchableOpacity
          style={styles.closeBtn}
          onPress={onClose}
          activeOpacity={0.8}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Text style={styles.closeText}>✕</Text>
        </TouchableOpacity>
      )}
      <ActivityIndicator size="large" color="#FFD54F" />
      <Text style={styles.message}>{message}</Text>
      <Text style={styles.subMessage}>Preparing game arena...</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1B0938',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    elevation: 25,
    padding: 24,
  },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 26,
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: 'rgba(42, 12, 82, 0.92)',
    borderWidth: 1.5,
    borderColor: '#FFC83C',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 18,
  },
  message: {
    marginTop: 14,
    fontSize: 13,
    fontWeight: '700',
    color: '#F8FAFC',
    textAlign: 'center',
  },
  subMessage: {
    marginTop: 6,
    fontSize: 11,
    color: '#94A3B8',
    textAlign: 'center',
  },
});
