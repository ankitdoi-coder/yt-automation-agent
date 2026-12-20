import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

interface SelectFieldProps {
  label?: string;
  value: string;
  onPress: () => void;
  leftIcon?: keyof typeof Ionicons.glyphMap;
}

export function SelectField({ label, value, onPress, leftIcon }: SelectFieldProps) {
  const { colors, tokens } = useTheme();

  return (
    <View style={styles.wrap}>
      {label ? (
        <Text style={[styles.label, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
          {label}
        </Text>
      ) : null}
      <TouchableOpacity
        onPress={onPress}
        activeOpacity={0.85}
        style={[
          styles.box,
          { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <View style={styles.left}>
          {leftIcon ? <Ionicons name={leftIcon} size={18} color={colors.primary} /> : null}
          <Text style={[styles.val, { color: colors.text, fontFamily: tokens.fonts.semiBold }]} numberOfLines={1}>
            {value}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 13 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    minHeight: 48,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  val: { fontSize: 14, flex: 1 },
});
