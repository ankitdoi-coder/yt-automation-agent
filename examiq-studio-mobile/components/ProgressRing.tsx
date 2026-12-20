import React from 'react';
import { View, Text, StyleSheet, Animated, Easing } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface ProgressRingProps {
  progress: number; // 0-1
  size?: number;
  strokeWidth?: number;
  trackColor?: string;
  progressColor?: string;
  showPercentage?: boolean;
  label?: string;
  animated?: boolean;
  duration?: number;
}

export const ProgressRing: React.FC<ProgressRingProps> = ({
  progress,
  size = 120,
  strokeWidth = 8,
  trackColor,
  progressColor,
  showPercentage = true,
  label,
  animated = true,
  duration = 500,
}) => {
  const { colors } = useTheme();
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const animatedProgress = React.useRef(new Animated.Value(clamped)).current;

  React.useEffect(() => {
    if (animated) {
      Animated.timing(animatedProgress, {
        toValue: clamped,
        duration,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
    } else {
      animatedProgress.setValue(clamped);
    }
  }, [clamped, animated, duration, animatedProgress]);

  // Right half sweeps -135deg -> +45deg over progress [0, 0.5]
  const rightRotate = animatedProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['-135deg', '45deg', '45deg'],
  });

  // Left half stays hidden at 45deg until 0.5, then sweeps +45deg -> +225deg over [0.5, 1]
  const leftRotate = animatedProgress.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['45deg', '45deg', '225deg'],
  });

  const resolvedTrackColor = trackColor || colors.border;
  const resolvedProgressColor = progressColor || colors.primary;
  const halfSize = size / 2;
  const radius = size / 2;
  const percentFontSize = size <= 90 ? 14 : 24;

  return (
    <View style={styles.container}>
      <View style={[styles.ringContainer, { width: size, height: size }]}>
        {/* Background track */}
        <View
          style={[
            styles.ringTrack,
            {
              width: size,
              height: size,
              borderRadius: radius,
              borderWidth: strokeWidth,
              borderColor: resolvedTrackColor,
            },
          ]}
        />

        {/* Right half arc (0% -> 50%) */}
        <View style={[styles.halfClip, { left: halfSize, width: halfSize, height: size }]}>
          <Animated.View
            style={[
              styles.halfCircle,
              {
                left: -halfSize,
                width: size,
                height: size,
                borderRadius: radius,
                borderWidth: strokeWidth,
                borderTopColor: resolvedProgressColor,
                borderRightColor: resolvedProgressColor,
                borderBottomColor: 'transparent',
                borderLeftColor: 'transparent',
                transform: [{ rotate: rightRotate }],
              },
            ]}
          />
        </View>

        {/* Left half arc (50% -> 100%) */}
        <View style={[styles.halfClip, { left: 0, width: halfSize, height: size }]}>
          <Animated.View
            style={[
              styles.halfCircle,
              {
                left: 0,
                width: size,
                height: size,
                borderRadius: radius,
                borderWidth: strokeWidth,
                borderTopColor: resolvedProgressColor,
                borderRightColor: resolvedProgressColor,
                borderBottomColor: 'transparent',
                borderLeftColor: 'transparent',
                transform: [{ rotate: leftRotate }],
              },
            ]}
          />
        </View>

        {/* Center percentage & label */}
        <View style={[styles.centerContent, { paddingHorizontal: strokeWidth + 8 }]}>
          {showPercentage && (
            <Text style={[styles.percentageText, { color: colors.text, fontSize: percentFontSize }]}>
              {Math.round(clamped * 100)}%
            </Text>
          )}
          {label ? (
            <Text
              style={[styles.labelText, { color: colors.textSecondary }]}
              numberOfLines={2}
            >
              {label}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringContainer: {
    position: 'relative',
  },
  ringTrack: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
  halfClip: {
    position: 'absolute',
    top: 0,
    overflow: 'hidden',
  },
  halfCircle: {
    position: 'absolute',
    top: 0,
  },
  centerContent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  percentageText: {
    fontWeight: '700',
  },
  labelText: {
    fontSize: 12,
    marginTop: 4,
    textAlign: 'center',
    fontWeight: '500',
  },
});

export default ProgressRing;
