import React, { useCallback, useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, ActivityIndicator } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { BuilderHeader } from '@/components/BuilderHeader';
import { QuizQuestion, VideoProject } from '@/types';
import { projectRepository, quizQuestionRepository } from '@/services/storage';
import { serverClient } from '@/services/api/serverClient';
import { AiTextService } from '@/services/api/aiText';
import { generateQuizAndVoiceScript } from '@/services/quizGenerator';
import { resolveIconName } from '@/utils/iconUtils';

type RouteParams = {
  projectId?: string;
  mode?: string;
  theme?: string;
  profile?: string;
  tone?: string;
};

export default function ReviewScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [project, setProject] = useState<VideoProject | null>(null);
  const [questions, setQuestions] = useState<QuizQuestion[]>([]);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sourceLabel, setSourceLabel] = useState<string>('');

  const runGenerate = useCallback(async (proj: VideoProject) => {
    setGenerating(true);
    setError(null);
    try {
      const targetCount = Math.max(20, proj.totalQuestions || 20);
      const langCode = proj.languageCode || 'hi';
      const hasServer = await serverClient.isConfigured();
      const serverCredentials: Record<string, string> =
        await serverClient.getServerCredentials().catch(() => ({}));
      const hasUserGeminiKey = Boolean(serverCredentials.GEMINI_API_KEY);
      let generated: QuizQuestion[] = [];
      let usedSource = 'local';

      if (hasUserGeminiKey) {
        const aiSvc = new AiTextService();
        const res = await generateQuizAndVoiceScript(
          aiSvc,
          proj.topic,
          targetCount,
          proj.difficulty || 'medium',
          langCode === 'en' ? 'English' : langCode === 'hi-en' ? 'Hinglish' : 'हिंदी',
          proj.commentChallengeLast,
          proj.introText || ''
        );
        generated = res.questions;
        usedSource = `On-Device (${res.modelUsed})`;
      } else if (hasServer) {
        const res = await serverClient.generateQuiz({
          topic: proj.topic,
          language: langCode,
          count: targetCount,
          difficulty: proj.difficulty,
          category: proj.category,
        });
        generated = res.questions;
        usedSource = `Server (${res.source})`;
      }

      setQuestions(generated);
      setSourceLabel(usedSource);
      quizQuestionRepository.deleteByProjectId(proj.id);
      quizQuestionRepository.insertAll(proj.id, generated);
    } catch (e: any) {
      setError(e?.message || 'Failed to generate questions');
    } finally {
      setGenerating(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!params.projectId) return;
      const proj = projectRepository.getById(params.projectId);
      if (!active || !proj) return;

      // Persist selected theme / profile / mode if passed from previous step
      const mergedProj: VideoProject = {
        ...proj,
        theme: (params.theme as any) || proj.theme,
        outputProfile: (params.profile as any) || proj.outputProfile,
        mode: (params.mode as any) || proj.mode,
        updatedAtEpochMs: Date.now(),
      };
      if (params.theme || params.profile || params.mode) {
        projectRepository.update(mergedProj);
      }
      setProject(mergedProj);

      const existing = quizQuestionRepository.getByProjectId(proj.id);
      if (!active) return;
      if (existing && existing.length >= 20) {
        setQuestions(existing);
        setSourceLabel('Saved');
      } else {
        await runGenerate(mergedProj);
      }
    })();
    return () => {
      active = false;
    };
  }, [params.projectId, params.theme, params.profile, params.mode, runGenerate]);

  const handleContinue = () => {
    router.push({ pathname: '/builder/script', params: { projectId: params.projectId } });
  };

  const letters = ['A', 'B', 'C', 'D'];

  return (
    <AppScreen edges={['top', 'bottom']}>
      <BuilderHeader title="Review Questions" step={4} totalSteps={9} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Top Summary Card */}
        <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.summaryTop}>
            <View style={{ flex: 1 }}>
              <Text style={[styles.topicTitle, { color: colors.text }]} numberOfLines={1}>
                {project?.topic || 'GK Quiz'}
              </Text>
              <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                Language: {project?.languageCode === 'en' ? 'English' : project?.languageCode === 'hi-en' ? 'Hinglish' : 'Hindi'} • {questions.length} Questions {sourceLabel ? `• ${sourceLabel}` : ''}
              </Text>
            </View>
            <TouchableOpacity
              style={[styles.regenBtn, { backgroundColor: colors.primary }]}
              onPress={() => project && runGenerate(project)}
              disabled={generating || !project}
            >
              {generating ? (
                <ActivityIndicator size="small" color="#FFF" />
              ) : (
                <Ionicons name={resolveIconName('refresh')} size={16} color="#FFF" />
              )}
              <Text style={styles.regenBtnText}>{generating ? 'Generating...' : 'Regenerate'}</Text>
            </TouchableOpacity>
          </View>

          {error && (
            <View style={[styles.errorBox, { backgroundColor: colors.error + '15', borderColor: colors.error }]}>
              <Text style={{ color: colors.error, fontSize: 13 }}>{error}</Text>
            </View>
          )}
        </View>

        {/* Loading State */}
        {generating && questions.length === 0 && (
          <View style={[styles.loadingBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <ActivityIndicator size="large" color={colors.primary} />
            <Text style={[styles.loadingText, { color: colors.text }]}>
              Generating {Math.max(20, project?.totalQuestions || 20)} quiz questions...
            </Text>
          </View>
        )}

        {/* Questions List rendered directly in ScrollView (no nested FlatList) */}
        <View style={styles.listContainer}>
          {questions.map((item, idx) => (
            <View
              key={item.id || String(idx)}
              style={[styles.questionCard, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <View style={styles.qHeader}>
                <View style={[styles.qBadge, { backgroundColor: colors.primary + '18' }]}>
                  <Text style={[styles.qBadgeText, { color: colors.primary }]}>Q{idx + 1}</Text>
                </View>
                <View style={[styles.verifiedBadge, { backgroundColor: colors.success + '18' }]}>
                  <Ionicons name="checkmark-circle" size={13} color={colors.success} />
                  <Text style={{ color: colors.success, fontSize: 11, fontWeight: '600' }}>Verified</Text>
                </View>
              </View>

              <Text style={[styles.questionText, { color: colors.text }]}>{item.question}</Text>

              <View style={styles.optionsList}>
                {(item.options || []).map((opt, optIdx) => {
                  const isCorrect = optIdx === item.answerIndex;
                  return (
                    <View
                      key={optIdx}
                      style={[
                        styles.optionRow,
                        {
                          backgroundColor: isCorrect ? colors.success + '14' : colors.surfaceContainer,
                          borderColor: isCorrect ? colors.success : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.optionText,
                          { color: isCorrect ? colors.success : colors.text, fontWeight: isCorrect ? '700' : '500' },
                        ]}
                      >
                        {letters[optIdx] || optIdx + 1}. {opt}
                      </Text>
                      {isCorrect && <Ionicons name="checkmark" size={16} color={colors.success} />}
                    </View>
                  );
                })}
              </View>

              {!!item.explanation && (
                <Text style={[styles.explanationText, { color: colors.textSecondary }]}>
                  💡 {item.explanation}
                </Text>
              )}
            </View>
          ))}
        </View>

        {/* Continue CTA */}
        <TouchableOpacity
          style={[
            styles.continueBtn,
            { backgroundColor: questions.length > 0 ? colors.primary : colors.textSecondary },
          ]}
          disabled={questions.length === 0 || generating}
          onPress={handleContinue}
        >
          <Text style={styles.continueBtnText}>Next: Voice-Over Script</Text>
          <Ionicons name={resolveIconName('arrow-forward')} size={18} color="#FFF" />
        </TouchableOpacity>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 48, gap: 14 },
  summaryCard: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 10 },
  summaryTop: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  topicTitle: { fontSize: 17, fontWeight: '800' },
  metaText: { fontSize: 12, marginTop: 3 },
  regenBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10 },
  regenBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  errorBox: { padding: 10, borderRadius: 10, borderWidth: 1 },
  loadingBox: { padding: 32, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 12 },
  loadingText: { fontSize: 14, fontWeight: '600' },
  listContainer: { gap: 12 },
  questionCard: { padding: 16, borderRadius: 16, borderWidth: 1, gap: 10 },
  qHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  qBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  qBadgeText: { fontSize: 12, fontWeight: '800' },
  verifiedBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  questionText: { fontSize: 15, fontWeight: '700', lineHeight: 22 },
  optionsList: { gap: 6 },
  optionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, borderWidth: 1 },
  optionText: { fontSize: 13, flex: 1 },
  explanationText: { fontSize: 12, lineHeight: 18, marginTop: 2 },
  continueBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 15, borderRadius: 14, marginTop: 6 },
  continueBtnText: { color: '#FFF', fontSize: 15, fontWeight: '700' },
});
