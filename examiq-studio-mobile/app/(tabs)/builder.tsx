import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/hooks/useTheme';

export default function BuilderTabScreen() {
  const router = useRouter();
  const { colors } = useTheme();

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Ionicons name="videocam" size={64} color={colors.primary} />
        <Text style={[styles.title, { color: colors.text }]}>Create New Video</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Start the guided pipeline: Topic → Mode → 10 Themes → Quiz Review → Voice Script → Render → Publish
        </Text>
        <TouchableOpacity
          style={[styles.button, { backgroundColor: colors.primary }]}
          onPress={() => router.push('/create-mode')}
        >
          <Ionicons name="add-circle" size={22} color="#FFF" />
          <Text style={styles.buttonText}>Start Video Builder</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 16 },
  title: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  subtitle: { fontSize: 14, textAlign: 'center', lineHeight: 20 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 24, paddingVertical: 14, borderRadius: 12, marginTop: 8 },
  buttonText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
