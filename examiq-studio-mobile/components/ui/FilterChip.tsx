import React from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface FilterChipProps {
  label: string;
  active?: boolean;
  onPress: () => void;
}

export function FilterChip({ label, active = false, onPress }: FilterChipProps) {
  const { colors, tokens } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.85}
      style={[
        styles.chip,
        active
          ? { backgroundColor: colors.primary, borderColor: colors.primary }
          : { backgroundColor: colors.surface, borderColor: colors.border },
      ]}
    >
      <Text
        style={[
          styles.label,
          {
            color: active ? '#FFFFFF' : colors.textSecondary,
            fontFamily: active ? tokens.fonts.bold : tokens.fonts.semiBold,
          },
        ]}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
  label: {
    fontSize: 12.5,
  },
});
