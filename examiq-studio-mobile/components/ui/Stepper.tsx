import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface StepperProps {
  currentStep: number;
  totalSteps?: number;
}

export function Stepper({ currentStep, totalSteps = 9 }: StepperProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.row}>
      {Array.from({ length: totalSteps }).map((_, idx) => {
        const stepNum = idx + 1;
        const active = stepNum === currentStep;
        const done = stepNum < currentStep;
        return (
          <View
            key={stepNum}
            style={[
              styles.dot,
              active && [styles.activeDot, { backgroundColor: colors.primary }],
              done && { backgroundColor: colors.primary },
              !active && !done && { backgroundColor: colors.border },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  activeDot: {
    width: 22,
  },
});
