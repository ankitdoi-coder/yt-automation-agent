import React, { ReactNode } from 'react';
import { StyleSheet, ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { useTheme } from '@/hooks/useTheme';

interface AppScreenProps {
  children: ReactNode;
  edges?: Edge[];
  style?: ViewStyle;
}

export function AppScreen({ children, edges = ['top'], style }: AppScreenProps) {
  const { colorScheme, tokens } = useTheme();
  const gradientColors =
    colorScheme === 'dark' ? tokens.gradients.pageDark : tokens.gradients.pageLight;

  return (
    <LinearGradient colors={gradientColors} style={[styles.gradient, style]}>
      <SafeAreaView style={styles.safe} edges={edges}>
        {children}
      </SafeAreaView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  gradient: { flex: 1 },
  safe: { flex: 1 },
});
