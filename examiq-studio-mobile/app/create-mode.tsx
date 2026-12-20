import React from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppScreen } from '@/components/ui/AppScreen';
import { useTheme } from '@/hooks/useTheme';
import { projectRepository } from '@/services/storage';
import { useProjectStore } from '@/stores/projectStore';
import { VideoProject } from '@/types';

export default function CreateModeScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const addProject = useProjectStore((state) => state.addProject);

  const handleAutomationStudio = () => {
    const now = Date.now();
    const id = `semi_${now}_${Math.random().toString(36).slice(2, 7)}`;
    const dateLabel = new Date(now).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
    });

    const project: VideoProject = {
      id,
      title: `Automation Quiz ${dateLabel}`,
      topic: 'Automation Quiz',
      mode: 'quiz',
      tone: 'educational',
      length: 'medium',
      theme: 'bright-mcq',
      outputProfile: 'shorts-9x16',
      status: 'draft',
      languageCode: 'hi',
      category: 'General Knowledge',
      difficulty: 'medium',
      questions: [],
      scenes: [],
      createdAtEpochMs: now,
      updatedAtEpochMs: now,
      commentChallengeLast: true,
      totalQuestions: 0,
      workflow: 'semi',
      semiState: {},
    };

    projectRepository.create(project);
    addProject(project);
    router.replace({ pathname: '/semi/[projectId]', params: { projectId: id } });
  };

  return (
    <AppScreen edges={['top', 'bottom']}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={[styles.backButton, { backgroundColor: colors.surface, borderColor: colors.border }]}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.headerTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
          Create Video
        </Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.mainCard, { backgroundColor: colors.surface, borderColor: '#10B981' }]}>
          <View style={styles.cardTop}>
            <View style={[styles.cardIcon, { backgroundColor: '#D1FAE5' }]}>
              <Ionicons name="color-wand" size={28} color="#059669" />
            </View>
            <View style={[styles.recommendedPill, { backgroundColor: '#D1FAE5' }]}>
              <Ionicons name="flash" size={12} color="#047857" />
              <Text style={{ color: '#047857', fontSize: 11, fontFamily: tokens.fonts.bold }}>
                Recommended
              </Text>
            </View>
          </View>

          <Text style={[styles.cardTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
            Automation Studio
          </Text>
          <Text style={[styles.cardDescription, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            Generate quiz questions, choose AI or custom voice, preview themes and export the final MP4.
          </Text>

          <View style={styles.featureList}>
            {[
              ['shield-checkmark-outline', 'Improved reliability'],
              ['speedometer-outline', 'Faster processing'],
              ['cloud-outline', 'Stable cloud rendering'],
              ['download-outline', 'HD MP4 export'],
            ].map(([icon, label]) => (
              <View key={label} style={styles.featureRow}>
                <View style={[styles.featureIcon, { backgroundColor: colors.primarySoft }]}>
                  <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={16} color={colors.primary} />
                </View>
                <Text style={{ color: colors.text, fontSize: 13, flex: 1, fontFamily: tokens.fonts.medium }}>
                  {label}
                </Text>
              </View>
            ))}
          </View>

          <TouchableOpacity
            style={[styles.launchButton, { backgroundColor: colors.primary }]}
            onPress={handleAutomationStudio}
          >
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            <Text style={{ color: '#FFFFFF', fontFamily: tokens.fonts.extraBold, fontSize: 14 }}>
              Start Creating
            </Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.infoCard, { backgroundColor: colors.surfaceContainer, borderColor: colors.border }]}>
          <Ionicons name="information-circle-outline" size={19} color={colors.textSecondary} />
          <Text style={[styles.infoText, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            Cloud server rendering is disabled for the initial 1 GB launch to keep creation fast and reliable.
          </Text>
        </View>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    height: 70,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 17 },
  content: { padding: 16, gap: 14, paddingBottom: 100 },
  hero: { borderRadius: 20, padding: 18 },
  heroIcon: {
    width: 48,
    height: 48,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heroTitle: { color: '#FFFFFF', fontSize: 20 },
  heroText: { color: 'rgba(255,255,255,0.88)', fontSize: 13, lineHeight: 19, marginTop: 5 },
  mainCard: { borderRadius: 20, borderWidth: 1.5, padding: 16, gap: 12 },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cardIcon: { width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  recommendedPill: {
    height: 30,
    borderRadius: 999,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  cardTitle: { fontSize: 21, marginTop: 2 },
  cardDescription: { fontSize: 13, lineHeight: 19 },
  featureList: { gap: 8, marginTop: 2 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  featureIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  launchButton: {
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  infoCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  infoText: { fontSize: 12, lineHeight: 18, flex: 1 },
});
