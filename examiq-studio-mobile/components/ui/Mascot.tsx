import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

let mascotAsset: any = null;
try {
  mascotAsset = require('../../assets/images/mascot.png');
} catch {
  mascotAsset = null;
}

export function Mascot({ size = 104 }: { size?: number }) {
  if (mascotAsset) {
    return (
      <Image
        source={mascotAsset}
        style={{ width: size, height: size }}
        resizeMode="contain"
        accessibilityLabel="ExamIQ Bharat Studio Mascot"
      />
    );
  }

  return (
    <View style={[styles.fallbackWrap, { width: size, height: size, borderRadius: size / 2 }]}>
      <Ionicons name="sparkles" size={size * 0.42} color="#FFFFFF" />
      <View style={styles.badge}>
        <Ionicons name="videocam" size={14} color="#5B2BE0" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fallbackWrap: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
