import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { BuilderHeader } from '@/components/BuilderHeader';
import { VideoMode, ModeCategory, VIDEO_MODES, OUTPUT_PROFILES, getModesByCategory, getDefaultThemeForMode, getDefaultProfileForMode } from '@/constants/modes';
import { OutputProfile, VisualTheme } from '@/types';

type RouteParams = {
  projectId?: string;
};

export default function ModeScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [selectedMode, setSelectedMode] = useState<VideoMode>('quiz_short');
  const [expandedCategories, setExpandedCategories] = useState<ModeCategory[]>(['quiz_video']);

  useEffect(() => {
    if (params.projectId) {
      // Load project and set current mode
    }
  }, [params.projectId]);

  const handleContinue = () => {
    const modeConfig = VIDEO_MODES[selectedMode];
    const theme = modeConfig.defaultTheme;
    const profile = modeConfig.defaultProfile;
    router.push({
      pathname: '/builder/theme',
      params: {
        projectId: params.projectId,
        mode: selectedMode,
        theme,
        profile,
      },
    });
  };

  const modeCategories: { category: ModeCategory; label: string; icon: string }[] = [
    { category: 'quiz_video', label: 'GK Quiz Videos', icon: 'help-circle' },
    { category: 'social_reels_feed', label: 'Social Reels/Feed', icon: 'share-social' },
    { category: 'agent_tube', label: 'AgentTube (Long-form)', icon: 'videocam' },
    { category: 'repurpose', label: 'Repurpose', icon: 'refresh' },
  ];

  return (
    <AppScreen edges={['top', 'bottom']}>
      <BuilderHeader title="Video Mode" step={2} totalSteps={9} />
      <ScrollView contentContainerStyle={styles.scrollContent}>

        {/* Categories */}
        <View style={styles.content}>
          {modeCategories.map(({ category, label, icon }) => (
            <View key={category} style={[styles.categoryCard, { backgroundColor: colors.surface }]}>
              <TouchableOpacity
                style={styles.categoryHeader}
                onPress={() => setExpandedCategories(prev => 
                  prev.includes(category) 
                    ? prev.filter(c => c !== category) 
                    : [...prev, category]
                )}
              >
                <View style={[styles.categoryIcon, { backgroundColor: `${colors.primary}20` }]}>
                  <Ionicons name={icon as any} size={24} color={colors.primary} />
                </View>
                <View style={styles.categoryInfo}>
                  <Text style={[styles.categoryTitle, { color: colors.text }]}>{label}</Text>
                  <Text style={[styles.categoryCount, { color: colors.textSecondary }]}>
                    {getModesByCategory(category).length} modes
                  </Text>
                </View>
                <Ionicons 
                  name={expandedCategories.includes(category) ? 'remove' : 'add'} 
                  size={24} 
                  color={colors.textSecondary} 
                />
              </TouchableOpacity>

              {expandedCategories.includes(category) && (
                <View style={styles.modesGrid}>
                  {getModesByCategory(category).map(modeId => {
                    const mode = VIDEO_MODES[modeId];
                    const isSelected = selectedMode === modeId;
                    return (
                      <TouchableOpacity
                        key={modeId}
                        style={[
                          styles.modeCard,
                          isSelected && styles.modeCardSelected,
                          { borderColor: isSelected ? colors.primary : colors.border }
                        ]}
                        onPress={() => setSelectedMode(modeId)}
                        activeOpacity={0.8}
                      >
                        <View style={styles.modeCardHeader}>
                          <Text style={[
                            styles.modeCardTitle,
                            { color: isSelected ? colors.primary : colors.text }
                          ]}>
                            {mode.displayName}
                          </Text>
                          {isSelected && (
                            <View style={styles.checkBadge}>
                              <Ionicons name="checkmark" size={18} color={colors.primary} />
                            </View>
                          )}
                        </View>
                        <Text style={[styles.modeCardDesc, { color: colors.textSecondary }]}>
                          {mode.pacingLabel} • {mode.targetDurationMinSec}-{Math.floor(mode.targetDurationMaxSec/60)}min
                        </Text>
                        <View style={styles.modeCardMeta}>
                          <MetaItem label="Profile" value={OUTPUT_PROFILES[mode.defaultProfile].displayName} />
                          <MetaItem label="Theme" value={getThemeDisplayName(mode.defaultTheme)} />
                          <MetaItem label="Questions" value={String(mode.defaultQuestionCount || 'N/A')} />
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )}
            </View>
          ))}
        </View>

        {/* Continue Button */}
        <TouchableOpacity
          style={[styles.continueButton, { backgroundColor: colors.primary }]}
          onPress={handleContinue}
        >
          <Text style={styles.continueButtonText}>Continue to Theme Selection</Text>
          <Ionicons name="chevron-forward" size={20} color="#FFF" />
        </TouchableOpacity>
      </ScrollView>
    </AppScreen>
  );
}

function MetaItem({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View style={styles.metaItem}>
      <Text style={[styles.metaLabel, { color: colors.textSecondary }]}>{label}</Text>
      <Text style={[styles.metaValue, { color: colors.text }]}>{value}</Text>
    </View>
  );
}

function getThemeDisplayName(themeId: VisualTheme): string {
  const themes: Record<VisualTheme, string> = {
    'bright-mcq': 'Bright MCQ',
    'globe': 'ExamIQ Globe',
    'premium': 'Premium Gradient',
    'quiz_card_luxury': 'Quiz Card Luxury',
    'short_quiz_visuals': 'Short Quiz Visuals',
    'long_quiz_classic': 'Long Quiz Classic',
    'fb_legacy_white': 'FB Legacy White',
    'fb_legacy_ai_feed': 'FB Legacy AI Feed',
    'standard_slideshow': 'Standard Slideshow',
    'youtube_thumbnail_quiz': 'YouTube Thumbnail',
  };
  return themes[themeId] || themeId;
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderTopWidth: 0 },
  backButton: { padding: 8 },
  headerCenter: { flex: 1 },
  stepIndicator: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  progressContainer: { padding: 16, borderBottomWidth: 1 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: '#333', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressLabel: { fontSize: 11, fontWeight: '600' },
  content: { padding: 16, gap: 16 },
  categoryCard: { borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB', overflow: 'hidden' },
  categoryHeader: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  categoryIcon: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  categoryInfo: { flex: 1 },
  categoryTitle: { fontSize: 16, fontWeight: '700' },
  categoryCount: { fontSize: 12, marginTop: 2 },
  modesGrid: { padding: 16, gap: 12 },
  modeCard: { padding: 16, borderRadius: 12, borderWidth: 1, backgroundColor: '#1E1E1E' },
  modeCardSelected: { borderWidth: 2, backgroundColor: '#2A1A3A' },
  modeCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  modeCardTitle: { fontSize: 15, fontWeight: '700' },
  modeCardDesc: { fontSize: 12, marginBottom: 12 },
  modeCardMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 16 },
  metaItem: { flex: 1, minWidth: 80 },
  metaLabel: { fontSize: 10, textTransform: 'uppercase' },
  metaValue: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  checkBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: '#FF5BDB', alignItems: 'center', justifyContent: 'center' },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 24,
    marginBottom: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 4,
  },
  continueButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});
