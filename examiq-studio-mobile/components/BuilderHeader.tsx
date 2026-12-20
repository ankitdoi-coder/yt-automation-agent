import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { resolveIconName } from '@/utils/iconUtils';

interface BuilderHeaderProps {
  title: string;
  step: number;
  totalSteps?: number;
  onBack?: () => void;
  onClose?: () => void;
  rightAction?: React.ReactNode;
}

export function BuilderHeader({
  title,
  step,
  totalSteps = 9,
  onBack,
  onClose,
  rightAction,
}: BuilderHeaderProps) {
  const router = useRouter();
  const { colors, tokens } = useTheme();

  return (
    <View style={[styles.wrapper, { backgroundColor: 'transparent', borderBottomColor: colors.border }]}>
      <View style={styles.topBar}>
            <TouchableOpacity
              onPress={onBack ?? (() => router.back())}
              style={[styles.iconBtn, { backgroundColor: colors.surfaceContainer }]}
              accessibilityLabel="Back"
              accessibilityRole="button"
            >
              <Ionicons name={resolveIconName('arrow-back')} size={20} color={colors.text} />
            </TouchableOpacity>

        <View style={styles.center}>
          <Text style={[styles.title, { color: colors.text, fontFamily: tokens.fonts.extraBold }]} numberOfLines={1}>
            {title}
          </Text>
          <Text style={[styles.subtitle, { color: colors.textSecondary, fontFamily: tokens.fonts.semiBold }]}>
            Step {step} of {totalSteps}
          </Text>
        </View>

        <View style={styles.rightSlot}>
          {rightAction}
          {(!rightAction || onClose) && (
            <TouchableOpacity
              onPress={onClose ?? (() => router.replace('/(tabs)'))}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceContainer }]}
              accessibilityLabel="Close"
              accessibilityRole="button"
            >
              <Ionicons name={resolveIconName('close')} size={18} color={colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Step dot progress indicator */}
      <View style={styles.stepperRow}>
        {Array.from({ length: totalSteps }).map((_, idx) => {
          const stepNum = idx + 1;
          const isDone = stepNum < step;
          const isCurrent = stepNum === step;
          return (
            <React.Fragment key={stepNum}>
              <View
                style={[
                  styles.dot,
                  isDone && { backgroundColor: colors.primary, borderColor: colors.primary },
                  isCurrent && {
                    backgroundColor: colors.surface,
                    borderColor: colors.primary,
                    borderWidth: 2,
                    width: 18,
                    height: 18,
                    borderRadius: 9,
                  },
                  !isDone && !isCurrent && { backgroundColor: colors.border, borderColor: colors.border },
                ]}
              >
                {isDone && <Ionicons name={resolveIconName('checkmark')} size={10} color="#FFFFFF" />}
                {isCurrent && <View style={[styles.innerDot, { backgroundColor: colors.primary }]} />}
              </View>
              {idx < totalSteps - 1 && (
                <View
                  style={[
                    styles.line,
                    { backgroundColor: isDone ? colors.primary : colors.border },
                  ]}
                />
              )}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingTop: 8,
    paddingBottom: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
    gap: 8,
  },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rightSlot: {
    minWidth: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  line: {
    flex: 1,
    height: 2,
    marginHorizontal: 2,
  },
});
