import React, { ReactNode } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onActionPress?: () => void;
  rightSlot?: ReactNode;
}

export function SectionHeader({ title, actionLabel, onActionPress, rightSlot }: SectionHeaderProps) {
  const { colors, tokens } = useTheme();

  return (
    <View style={styles.row}>
      <Text style={[tokens.typography.sectionTitle, { color: colors.text }]}>{title}</Text>
      {rightSlot ? (
        rightSlot
      ) : actionLabel && onActionPress ? (
        <TouchableOpacity onPress={onActionPress} hitSlop={8}>
          <Text style={[styles.action, { color: colors.primary, fontFamily: tokens.fonts.bold }]}>
            {actionLabel}
          </Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  action: {
    fontSize: 13,
  },
});
