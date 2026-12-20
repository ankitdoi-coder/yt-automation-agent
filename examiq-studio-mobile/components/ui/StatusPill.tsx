import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTheme } from '@/hooks/useTheme';

interface StatusPillProps {
  status: string;
  label?: string;
}

export function StatusPill({ status, label }: StatusPillProps) {
  const { tokens } = useTheme();
  const spec = tokens.statusColors[status] || tokens.statusColors.draft;

  return (
    <View style={[styles.pill, { backgroundColor: spec.bg }]}>
      <Text style={[styles.text, { color: spec.fg, fontFamily: tokens.fonts.bold }]}>
        {label || spec.label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  text: {
    fontSize: 10.5,
  },
});
