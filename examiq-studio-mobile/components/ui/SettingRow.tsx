import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

interface SettingRowProps {
  label: string;
  subtitle?: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconBg?: string;
  iconColor?: string;
  onPress?: () => void;
  destructive?: boolean;
  rightText?: string;
}

export function SettingRow({
  label,
  subtitle,
  icon,
  iconBg,
  iconColor,
  onPress,
  destructive = false,
  rightText,
}: SettingRowProps) {
  const { colors, tokens } = useTheme();

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.8}
      style={styles.row}
    >
      <View
        style={[
          styles.iconBox,
          { backgroundColor: iconBg || (destructive ? '#FEE2E2' : colors.primarySoft) },
        ]}
      >
        <Ionicons
          name={icon}
          size={19}
          color={iconColor || (destructive ? colors.error : colors.primary)}
        />
      </View>
      <View style={styles.body}>
        <Text
          style={[
            styles.label,
            {
              color: destructive ? colors.error : colors.text,
              fontFamily: tokens.fonts.bold,
            },
          ]}
        >
          {label}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {rightText ? (
        <Text style={[styles.rightText, { color: colors.textSecondary, fontFamily: tokens.fonts.semiBold }]}>
          {rightText}
        </Text>
      ) : onPress ? (
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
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
  rightText: { fontSize: 12.5 },
});
