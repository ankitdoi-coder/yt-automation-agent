import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';
import { Mascot } from './Mascot';

interface GradientHeroProps {
  onCreatePress: () => void;
}

export function GradientHero({ onCreatePress }: GradientHeroProps) {
  const { tokens } = useTheme();

  return (
    <LinearGradient
      colors={tokens.gradients.heroCard}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={[styles.card, tokens.shadows.hero]}
    >
      {/* Decorative soft circles */}
      <View style={[styles.circle, styles.circleTopRight]} />
      <View style={[styles.circle, styles.circleBottomLeft]} />

      <View style={styles.left}>
        <Text style={[styles.headline, { fontFamily: tokens.fonts.extraBold }]}>
          Turn Your Ideas{'\n'}
          <Text style={{ color: tokens.colors.light.yellowHighlight }}>into Viral Quiz Videos!</Text>
        </Text>
        <Text style={[styles.subline, { fontFamily: tokens.fonts.medium }]}>
          AI Powered • Multi-Platform
        </Text>
        <TouchableOpacity
          style={styles.ctaBtn}
          onPress={onCreatePress}
          activeOpacity={0.88}
          accessibilityLabel="Create Project"
        >
          <Ionicons name="add" size={18} color="#4A2CE8" />
          <Text style={[styles.ctaText, { fontFamily: tokens.fonts.bold }]}>Create Project</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.mascotSlot}>
        <Mascot size={102} />
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  circle: {
    position: 'absolute',
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  circleTopRight: {
    width: 140,
    height: 140,
    top: -40,
    right: -25,
  },
  circleBottomLeft: {
    width: 90,
    height: 90,
    bottom: -30,
    left: 20,
  },
  left: {
    flex: 1,
    paddingRight: 8,
    gap: 8,
  },
  headline: {
    color: '#FFFFFF',
    fontSize: 18,
    lineHeight: 24,
  },
  subline: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 12,
  },
  ctaBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 999,
    marginTop: 4,
  },
  ctaText: {
    color: '#4A2CE8',
    fontSize: 13,
  },
  mascotSlot: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
