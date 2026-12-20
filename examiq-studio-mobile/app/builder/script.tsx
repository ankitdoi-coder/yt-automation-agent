import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput, Alert, ActivityIndicator } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { QuizQuestion } from '@/types';
import { formatQuizScript, formatShortQuizScript } from '@/services/voiceScript';
import { projectRepository, quizQuestionRepository, VideoProject } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';

type RouteParams = {
  projectId?: string;
};

export default function ScriptScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [scriptType, setScriptType] = useState<'standard' | 'short'>('standard');
  const [script, setScript] = useState('');
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [project, setProject] = useState<VideoProject | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [generating, setGenerating] = useState(false);

  const buildScript = useCallback(
    async (qs: QuizQuestion[], proj: VideoProject | null, type: 'standard' | 'short') => {
      if (!qs || qs.length === 0) return;
      setGenerating(true);
      try {
        const lang = proj?.languageCode || 'hi';
        const hasServer = await serverClient.isConfigured();
        let nextScript = '';

        if (hasServer) {
          try {
            const res = await serverClient.generateVoiceScript({
              topic: proj?.topic || 'GK Quiz',
              language: lang,
              questions: qs,
              tone: type,
            });
            nextScript = res.script || '';
          } catch {
            // Fall back to on-device formatter if server unreachable
          }
        }

        if (!nextScript) {
          nextScript =
            type === 'short'
              ? formatShortQuizScript(qs, lang)
              : formatQuizScript(qs, lang, {
                  includeIntro: true,
                  commentChallengeLast: proj?.commentChallengeLast ?? true,
                });
        }

        setScript(nextScript);
        if (proj?.id && nextScript) {
          projectRepository.update({ ...proj, voiceScript: nextScript, updatedAtEpochMs: Date.now() });
        }
      } finally {
        setGenerating(false);
      }
    },
    []
  );

  const loadProjectData = useCallback(async () => {
    if (!params.projectId) return;
    const proj = projectRepository.getById(params.projectId);
    const loadedQuestions = quizQuestionRepository.getByProjectId(params.projectId);
    if (proj) setProject(proj);
    setQuestions(loadedQuestions || []);

    if (proj?.voiceScript) {
      setScript(proj.voiceScript);
    } else if (loadedQuestions && loadedQuestions.length > 0) {
      await buildScript(loadedQuestions, proj, scriptType);
    }
  }, [params.projectId, scriptType, buildScript]);

  useEffect(() => {
    loadProjectData();
  }, [loadProjectData]);

  const handleRegenerate = () => {
    buildScript(questions, project, scriptType);
  };

  const copyToClipboard = () => {
    Alert.alert('Script Ready', 'You can edit the script directly above; it is saved automatically.');
  };

  const handleContinue = async () => {
    if (project?.id && script.trim()) {
      projectRepository.update({ ...project, voiceScript: script, updatedAtEpochMs: Date.now() });
    }
    router.push({ pathname: '/builder/preview', params: { projectId: params.projectId } });
  };

  const langLabel =
    project?.languageCode === 'en'
      ? 'English (en-IN)'
      : project?.languageCode === 'hi-en'
      ? 'Hinglish (hi-IN)'
      : 'Hindi (hi-IN)';

  return (
    <AppScreen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Header */}
        <View style={[styles.header, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Ionicons name="chevron-back" size={28} color={colors.text} />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Text style={[styles.stepIndicator, { color: colors.textSecondary }]}>Step 5 of 9</Text>
            <Text style={[styles.headerTitle, { color: colors.text }]}>Voice-Over Script</Text>
          </View>
          <TouchableOpacity onPress={copyToClipboard} style={styles.copyButton}>
            <Ionicons name="copy-outline" size={22} color={colors.text} />
          </TouchableOpacity>
        </View>

        {/* Progress Bar */}
        <View style={[styles.progressContainer, { backgroundColor: colors.surface, borderBottomColor: colors.border }]}>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { backgroundColor: colors.primary, width: '56%' }]} />
          </View>
          <View style={styles.progressLabels}>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Topic</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Theme</Text>
            <Text style={[styles.progressLabel, { color: colors.textSecondary }]}>Review</Text>
            <Text style={[styles.progressLabel, { color: colors.primary }]}>Script</Text>
          </View>
        </View>

        {/* Content */}
        <View style={styles.content}>
          {/* Script Type Selector */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Script Format</Text>
            <View style={styles.scriptTypeSelector}>
              <TouchableOpacity
                style={[styles.scriptTypeButton, scriptType === 'standard' && styles.scriptTypeButtonActive]}
                onPress={() => {
                  setScriptType('standard');
                  buildScript(questions, project, 'standard');
                }}
              >
                <Text style={[styles.scriptTypeButtonText, scriptType === 'standard' && styles.scriptTypeButtonTextActive]}>
                  Standard
                </Text>
                <Text style={styles.scriptTypeButtonDesc}>Full quiz with intro</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.scriptTypeButton, scriptType === 'short' && styles.scriptTypeButtonActive]}
                onPress={() => {
                  setScriptType('short');
                  buildScript(questions, project, 'short');
                }}
              >
                <Text style={[styles.scriptTypeButtonText, scriptType === 'short' && styles.scriptTypeButtonTextActive]}>
                  Shorts/Reels
                </Text>
                <Text style={styles.scriptTypeButtonDesc}>Rapid-fire with hook</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Script Preview */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <View style={styles.scriptHeader}>
              <Text style={[styles.sectionTitle, { color: colors.text }]}>Voice-Over Script</Text>
              <TouchableOpacity
                style={[styles.regenerateButton, { backgroundColor: colors.primary }]}
                onPress={handleRegenerate}
                disabled={generating}
              >
                {generating ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Ionicons name="refresh" size={18} color="#FFF" />
                )}
                <Text style={styles.regenerateButtonText}>{generating ? 'Working...' : 'Regenerate'}</Text>
              </TouchableOpacity>
            </View>

            <TextInput
              style={[styles.scriptTextArea, { backgroundColor: colors.background, color: colors.text }]}
              value={script}
              onChangeText={setScript}
              multiline
              editable={true}
              numberOfLines={20}
              placeholder="Script will appear here after generation..."
              placeholderTextColor={colors.textSecondary}
            />

            {/* Playback Controls */}
            <View style={styles.playbackControls}>
              <TouchableOpacity
                style={[styles.playButton, isPlaying ? { backgroundColor: colors.error } : { backgroundColor: colors.primary }]}
                onPress={() => setIsPlaying(!isPlaying)}
              >
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={24} color="#FFF" />
                <Text style={styles.playButtonText}>{isPlaying ? 'Pause' : 'Preview Timing'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.regenerateButton, { backgroundColor: colors.secondary }]} onPress={handleRegenerate}>
                <Ionicons name="refresh" size={18} color="#FFF" />
                <Text style={styles.regenerateButtonText}>Regenerate</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* TTS Settings */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>TTS Settings</Text>
            <View style={styles.settingsRow}>
              <View style={styles.settingItem}>
                <Text style={[styles.settingLabel, { color: colors.textSecondary }]}>Language</Text>
                <Text style={[styles.settingValue, { color: colors.text }]}>{langLabel}</Text>
              </View>
              <View style={styles.settingItem}>
                <Text style={[styles.settingLabel, { color: colors.textSecondary }]}>Voice</Text>
                <Text style={[styles.settingValue, { color: colors.text }]}>Neural Edge TTS</Text>
              </View>
              <View style={styles.settingItem}>
                <Text style={[styles.settingLabel, { color: colors.textSecondary }]}>Speed</Text>
                <Text style={[styles.settingValue, { color: colors.text }]}>1.0x</Text>
              </View>
            </View>
          </View>

          {/* Stats */}
          <View style={[styles.card, { backgroundColor: colors.surface }]}>
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Script Stats</Text>
            <View style={styles.statsGrid}>
              <StatItem label="Words" value={script.split(/\s+/).filter(w => w.length > 0).length} />
              <StatItem label="Est. Duration" value={`${Math.round(script.split(/\s+/).filter(w => w.length > 0).length * 0.48)}s`} />
              <StatItem label="Questions" value={questions.length} />
              <StatItem label="Type" value={scriptType === 'standard' ? 'Standard' : 'Shorts'} />
            </View>
          </View>

          {/* Continue Button */}
          <TouchableOpacity
            style={[styles.continueButton, { backgroundColor: colors.primary }]}
            onPress={handleContinue}
          >
            <Text style={styles.continueButtonText}>Continue to Slide Preview</Text>
            <Ionicons name="chevron-forward" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </ScrollView>
    </AppScreen>
  );
}

function StatItem({ label, value }: { label: string; value: string | number }) {
  const { colors } = useTheme();
  return (
    <View style={styles.statItem}>
      <Text style={[styles.statValue, { color: colors.primary }]}>{value}</Text>
      <Text style={[styles.statLabel, { color: colors.textSecondary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { paddingBottom: 100 },
  header: { flexDirection: 'row', alignItems: 'center', padding: 16, borderBottomWidth: 1, borderTopWidth: 0 },
  backButton: { padding: 8 },
  headerCenter: { flex: 1 },
  copyButton: { padding: 8 },
  stepIndicator: { fontSize: 12, fontWeight: '600', marginBottom: 2 },
  headerTitle: { fontSize: 20, fontWeight: '800' },
  progressContainer: { padding: 16, borderBottomWidth: 1 },
  progressBar: { height: 4, borderRadius: 2, backgroundColor: '#E2E8F0', marginBottom: 8 },
  progressFill: { height: '100%', borderRadius: 2 },
  progressLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  progressLabel: { fontSize: 11, fontWeight: '600' },
  content: { padding: 16, gap: 16 },
  card: { padding: 20, borderRadius: 16, borderWidth: 1, borderColor: '#E5E7EB' },
  sectionTitle: { fontSize: 18, fontWeight: '700', marginBottom: 4 },
  scriptTypeSelector: { flexDirection: 'row', gap: 12, marginTop: 8 },
  scriptTypeButton: { flex: 1, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: '#E5E7EB' },
  scriptTypeButtonActive: { borderColor: '#5B3DF5', backgroundColor: '#5B3DF515' },
  scriptTypeButtonText: { fontSize: 15, fontWeight: '700', color: '#1A1D2E', marginBottom: 4 },
  scriptTypeButtonTextActive: { color: '#5B3DF5' },
  scriptTypeButtonDesc: { fontSize: 12, color: '#64748B' },
  scriptHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  scriptTextArea: { minHeight: 260, padding: 16, borderRadius: 12, fontSize: 14, lineHeight: 22, borderWidth: 1, borderColor: '#E5E7EB', textAlignVertical: 'top' },
  playbackControls: { flexDirection: 'row', gap: 12, marginTop: 16, flexWrap: 'wrap' },
  playButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 12, borderRadius: 8, flex: 1 },
  playButtonText: { color: '#FFF', fontWeight: '600', fontSize: 14 },
  regenerateButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10, borderRadius: 8 },
  regenerateButtonText: { color: '#FFF', fontWeight: '600', fontSize: 13 },
  settingsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 8 },
  settingItem: { flex: 1, minWidth: 100 },
  settingLabel: { fontSize: 12, marginBottom: 4 },
  settingValue: { fontSize: 14, fontWeight: '600' },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 8 },
  statItem: { flex: 1, minWidth: 80, alignItems: 'center', padding: 12, backgroundColor: '#EEF0F8', borderRadius: 8 },
  statValue: { fontSize: 20, fontWeight: '800' },
  statLabel: { fontSize: 11, marginTop: 4 },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    marginTop: 8,
    marginBottom: 32,
  },
  continueButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});
