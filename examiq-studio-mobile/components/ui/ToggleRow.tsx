import React from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

interface ToggleRowProps {
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  value: boolean;
  onValueChange: (val: boolean) => void;
  disabled?: boolean;
}

export function ToggleRow({
  label,
  subtitle,
  icon,
  value,
  onValueChange,
  disabled = false,
}: ToggleRowProps) {
  const { colors, tokens } = useTheme();

  return (
    <View style={[styles.row, disabled && { opacity: 0.55 }]}>
      <View style={[styles.iconBox, { backgroundColor: colors.primarySoft }]}>
        <Ionicons name={icon} size={19} color={colors.primary} />
      </View>
      <View style={styles.body}>
        <Text style={[styles.label, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
          {label}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.border, true: colors.primary }}
        thumbColor="#FFFFFF"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 12,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: 2 },
  label: { fontSize: 14 },
  sub: { fontSize: 12 },
});
