import React, { useEffect, useState } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { BuilderHeader } from '@/components/BuilderHeader';
import { THEMES } from '@/constants/themes';
import { projectRepository, quizQuestionRepository } from '@/services/storage';
import { QuizQuestion, VideoProject } from '@/types';
import { resolveIconName } from '@/utils/iconUtils';

type RouteParams = {
  projectId?: string;
};

type PreviewSlide = {
  id: string;
  label: string;
  kind: 'hook' | 'question' | 'answer';
  questionNumber?: number;
  title: string;
  options?: string[];
  answerIndex?: number;
  explanation?: string;
};

export default function PreviewScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();
  const [project, setProject] = useState<VideoProject | null>(null);
  const [slides, setSlides] = useState<PreviewSlide[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);

  useEffect(() => {
    if (!params.projectId) return;
    const proj = projectRepository.getById(params.projectId);
    const qs: QuizQuestion[] = quizQuestionRepository.getByProjectId(params.projectId);
    setProject(proj);

    const generated: PreviewSlide[] = [
      {
        id: 'hook',
        label: 'Hook',
        kind: 'hook',
        title: proj?.topic || 'GK Quiz',
        explanation: `${qs.length} Questions • ${proj?.languageCode === 'en' ? 'English' : proj?.languageCode === 'hi-en' ? 'Hinglish' : 'Hindi'}`,
      },
    ];

    qs.forEach((q, idx) => {
      generated.push({
        id: `q_${idx}`,
        label: `Q${idx + 1}`,
        kind: 'question',
        questionNumber: idx + 1,
        title: q.question,
        options: q.options,
      });
      generated.push({
        id: `a_${idx}`,
        label: `Ans ${idx + 1}`,
        kind: 'answer',
        questionNumber: idx + 1,
        title: q.question,
        options: q.options,
        answerIndex: q.answerIndex,
        explanation: q.explanation,
      });
    });

    setSlides(generated);
    setSelectedIndex(0);
  }, [params.projectId]);

  const handleContinue = () => {
    router.push({ pathname: '/builder/render', params: { projectId: params.projectId } });
  };

  const themeSpec = THEMES[project?.theme || 'bright-mcq'] || THEMES['bright-mcq'];
  const slideBg = themeSpec.palette.backgroundGradientHex?.[0] || themeSpec.palette.backgroundHex;
  const slideCardBg = themeSpec.palette.cardHex || '#FFFFFF';
  const slideTextColor = themeSpec.palette.textHex || '#111827';
  const slideMutedColor = themeSpec.palette.footerHex || themeSpec.palette.textHex || '#4B5563';
  const slideAccent = themeSpec.palette.accentHex || themeSpec.palette.primaryHex || colors.primary;

  const activeSlide = slides[selectedIndex];
  const letters = ['A', 'B', 'C', 'D'];
  const isLandscape = project?.outputProfile === 'long-16x9';

  return (
    <AppScreen edges={['top', 'bottom']}>
      <BuilderHeader title="Preview Slides" step={6} totalSteps={9} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Main Themed Slide Canvas */}
        {activeSlide ? (
          <View style={[styles.previewWrapper, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View
              style={[
                styles.slideCanvas,
                {
                  backgroundColor: slideBg,
                  aspectRatio: isLandscape ? 16 / 9 : 9 / 14,
                },
              ]}
            >
              {/* Top Pill */}
              <View style={styles.canvasTopRow}>
                <View style={[styles.qPill, { backgroundColor: slideAccent }]}>
                  <Text style={styles.qPillText}>
                    {activeSlide.kind === 'hook'
                      ? 'INTRO'
                      : `Q ${activeSlide.questionNumber} / ${Math.max(1, Math.floor((slides.length - 1) / 2))}`}
                  </Text>
                </View>
                <Text style={[styles.themeTag, { color: slideMutedColor }]} numberOfLines={1}>
                  {themeSpec.displayName}
                </Text>
              </View>

              {activeSlide.kind === 'hook' ? (
                <View style={styles.hookBody}>
                  <Ionicons name="trophy" size={44} color={slideAccent} />
                  <Text style={[styles.hookTitle, { color: slideTextColor }]}>{activeSlide.title}</Text>
                  <Text style={[styles.hookSub, { color: slideMutedColor }]}>{activeSlide.explanation}</Text>
                </View>
              ) : (
                <View style={styles.qaBody}>
                  <Text style={[styles.slideQuestion, { color: slideTextColor }]} numberOfLines={4}>
                    {activeSlide.title}
                  </Text>
                  <View style={styles.slideOptions}>
                    {(activeSlide.options || []).slice(0, 4).map((opt, idx) => {
                      const isCorrect = activeSlide.kind === 'answer' && idx === activeSlide.answerIndex;
                      return (
                        <View
                          key={idx}
                          style={[
                            styles.slideOptionBox,
                            {
                              backgroundColor: isCorrect ? '#10B981' : slideCardBg,
                              borderColor: isCorrect ? '#059669' : `${slideAccent}55`,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.slideOptionText,
                              { color: isCorrect ? '#FFFFFF' : slideTextColor },
                            ]}
                            numberOfLines={2}
                          >
                            {letters[idx]}. {opt}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                  {activeSlide.kind === 'answer' && !!activeSlide.explanation && (
                    <View style={[styles.answerBanner, { backgroundColor: slideAccent + '22' }]}>
                      <Text style={[styles.answerBannerText, { color: slideTextColor }]} numberOfLines={2}>
                        ✓ {activeSlide.explanation}
                      </Text>
                    </View>
                  )}
                </View>
              )}
            </View>

            <Text style={[styles.slideCounter, { color: colors.textSecondary }]}>
              Slide {selectedIndex + 1} of {slides.length} • {activeSlide.label}
            </Text>
          </View>
        ) : null}

        {/* Thumbnail Strip */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.thumbStrip}>
          {slides.map((s, idx) => {
            const active = idx === selectedIndex;
            return (
              <TouchableOpacity
                key={s.id}
                style={[
                  styles.thumbChip,
                  {
                    backgroundColor: active ? colors.primary : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
                onPress={() => setSelectedIndex(idx)}
              >
                <Text style={[styles.thumbChipText, { color: active ? '#FFF' : colors.text }]}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Continue to Render Video */}
        <TouchableOpacity
          style={[
            styles.continueButton,
            { backgroundColor: slides.length > 0 ? colors.primary : colors.textSecondary },
          ]}
          onPress={handleContinue}
          disabled={slides.length === 0}
        >
          <Ionicons name={resolveIconName('videocam')} size={20} color="#FFF" />
          <Text style={styles.continueButtonText}>Render MP4 Video</Text>
          <Ionicons name={resolveIconName('chevron-forward')} size={20} color="#FFF" />
        </TouchableOpacity>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 100 },
  previewWrapper: { padding: 14, borderRadius: 16, borderWidth: 1, alignItems: 'center', gap: 10 },
  slideCanvas: {
    width: '100%',
    maxWidth: 320,
    borderRadius: 16,
    padding: 16,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  canvasTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  qPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12 },
  qPillText: { color: '#FFF', fontSize: 11, fontWeight: '800' },
  themeTag: { fontSize: 11, fontWeight: '600', flex: 1, textAlign: 'right' },
  hookBody: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 8 },
  hookTitle: { fontSize: 22, fontWeight: '800', textAlign: 'center' },
  hookSub: { fontSize: 13, fontWeight: '600', textAlign: 'center' },
  qaBody: { flex: 1, justifyContent: 'center', gap: 10, marginTop: 8 },
  slideQuestion: { fontSize: 15, fontWeight: '800', lineHeight: 21, textAlign: 'center', marginBottom: 4 },
  slideOptions: { gap: 7 },
  slideOptionBox: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 10, borderWidth: 1.5 },
  slideOptionText: { fontSize: 12, fontWeight: '700' },
  answerBanner: { padding: 8, borderRadius: 8, marginTop: 4 },
  answerBannerText: { fontSize: 11, fontWeight: '700', textAlign: 'center' },
  slideCounter: { fontSize: 12, fontWeight: '600' },
  thumbStrip: { gap: 8, paddingVertical: 4 },
  thumbChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 1 },
  thumbChipText: { fontSize: 12, fontWeight: '700' },
  continueButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 16,
    borderRadius: 14,
  },
  continueButtonText: { color: '#FFF', fontWeight: '700', fontSize: 16 },
});