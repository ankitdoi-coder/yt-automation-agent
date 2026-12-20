import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

interface StatCardProps {
  title: string;
  value: number;
  backgroundColor: string;
  iconBg: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export function StatCard({ title, value, backgroundColor, iconBg, icon }: StatCardProps) {
  const { colors, tokens } = useTheme();

  return (
    <View style={[styles.card, { backgroundColor }, tokens.shadows.card]}>
      <View style={[styles.iconTile, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={20} color="#FFFFFF" />
      </View>
      <View style={styles.textWrap}>
        <Text style={[styles.value, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
          {value}
        </Text>
        <Text
          style={[styles.title, { color: colors.textSecondary, fontFamily: tokens.fonts.semiBold }]}
          numberOfLines={1}
        >
          {title}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flex: 1,
    minWidth: '46%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: 20,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  textWrap: {
    flex: 1,
  },
  value: {
    fontSize: 22,
    lineHeight: 26,
  },
  title: {
    fontSize: 12,
    marginTop: 2,
  },
});
