import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { QuizQuestion, QuizDifficulty, QuizLanguageCode } from '@/types';
import { useTheme } from '@/hooks/useTheme';

interface QuestionCardProps {
  question: QuizQuestion;
  index: number;
  total: number;
  onEdit?: () => void;
  onDelete?: () => void;
  showAnswer?: boolean;
  showExplanation?: boolean;
  languageCode?: QuizLanguageCode | string;
}

const LABELS = {
  hi: { correct: 'सही', explanation: 'व्याख्या', source: 'स्रोत' },
  en: { correct: 'Correct', explanation: 'Explanation', source: 'Source' },
  'hi-en': { correct: 'Sahi', explanation: 'Explanation', source: 'Source' },
} as const;

function resolveCardLabels(languageCode: string | undefined, questionText: string) {
  const normalized = (languageCode || '').toLowerCase().trim();
  if (normalized === 'hi' || normalized === 'hindi') return LABELS.hi;
  if (normalized === 'hi-en' || normalized === 'hinglish') return LABELS['hi-en'];
  if (normalized === 'en' || normalized === 'english') return LABELS.en;
  return /[\u0900-\u097F]/.test(questionText) ? LABELS.hi : LABELS.en;
}

const DIFFICULTY_STYLES: Record<QuizDifficulty, { bg: string; fg: string }> = {
  easy: { bg: '#DCFCE7', fg: '#15803D' },
  medium: { bg: '#FEF3C7', fg: '#B45309' },
  hard: { bg: '#FEE2E2', fg: '#DC2626' },
};

export const QuestionCard: React.FC<QuestionCardProps> = ({
  question,
  index,
  total,
  onEdit,
  onDelete,
  showAnswer = true,
  showExplanation = true,
  languageCode,
}) => {
  const { colors } = useTheme();
  const letters = ['A', 'B', 'C', 'D'];
  const diffKey = (question.difficulty in DIFFICULTY_STYLES ? question.difficulty : 'medium') as QuizDifficulty;
  const diffStyle = DIFFICULTY_STYLES[diffKey];
  const cardLabels = resolveCardLabels(languageCode, question.question || '');

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <View style={[styles.questionNumberBadge, { backgroundColor: colors.primary }]}>
            <Text style={styles.questionNumberText}>{index + 1}</Text>
          </View>
          {total > 0 && (
            <Text style={[styles.totalText, { color: colors.textSecondary }]}>
              of {total}
            </Text>
          )}
          <View style={[styles.difficultyBadge, { backgroundColor: diffStyle.bg }]}>
            <Text style={[styles.difficultyBadgeText, { color: diffStyle.fg }]}>
              {diffKey.toUpperCase()}
            </Text>
          </View>
        </View>
        <View style={styles.headerRight}>
          {onEdit && (
            <TouchableOpacity
              onPress={onEdit}
              style={[styles.actionButton, { backgroundColor: colors.surfaceContainer }]}
              accessibilityLabel="Edit question"
              accessibilityRole="button"
            >
              <Ionicons name="pencil" size={16} color={colors.primary} />
            </TouchableOpacity>
          )}
          {onDelete && (
            <TouchableOpacity
              onPress={onDelete}
              style={[styles.actionButton, { backgroundColor: '#FEF2F2' }]}
              accessibilityLabel="Delete question"
              accessibilityRole="button"
            >
              <Ionicons name="trash-outline" size={16} color={colors.error} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      <Text style={[styles.questionText, { color: colors.text }]}>{question.question}</Text>

      <View style={styles.optionsContainer}>
        {question.options.map((option, i) => {
          const isCorrect = i === question.answerIndex;
          const highlightCorrect = showAnswer && isCorrect;
          return (
            <View
              key={i}
              style={[
                styles.option,
                {
                  backgroundColor: highlightCorrect ? '#ECFDF5' : colors.background,
                  borderColor: highlightCorrect ? colors.success : colors.border,
                },
              ]}
            >
              <View
                style={[
                  styles.optionLetter,
                  {
                    backgroundColor: highlightCorrect ? colors.success : colors.surfaceContainer,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.optionLetterText,
                    { color: highlightCorrect ? '#FFFFFF' : colors.text },
                  ]}
                >
                  {letters[i] ?? String(i + 1)}
                </Text>
              </View>
              <Text style={[styles.optionText, { color: colors.text }]}>{option}</Text>
              {highlightCorrect && (
                <View style={styles.correctBadge}>
                  <Ionicons name="checkmark-circle" size={15} color="#059669" />
                  <Text style={styles.correctBadgeText}>{cardLabels.correct}</Text>
                </View>
              )}
            </View>
          );
        })}
      </View>

      {showExplanation && !!question.explanation && (
        <View style={[styles.explanation, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
          <View style={styles.explanationHeader}>
            <Ionicons name="bulb-outline" size={15} color="#059669" />
            <Text style={styles.explanationLabel}>{cardLabels.explanation}</Text>
          </View>
          <Text style={[styles.explanationText, { color: colors.text }]}>{question.explanation}</Text>
        </View>
      )}

      {!!question.source && (
        <Text style={[styles.source, { color: colors.textSecondary }]}>
          {cardLabels.source}: {question.source}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1,
    shadowColor: '#1A1D2E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  headerRight: {
    flexDirection: 'row',
    gap: 8,
  },
  questionNumberBadge: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionNumberText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  totalText: {
    fontSize: 12,
    fontWeight: '600',
  },
  difficultyBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 10,
  },
  difficultyBadgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  questionText: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 24,
    marginBottom: 14,
  },
  optionsContainer: {
    gap: 10,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    minHeight: 54,
  },
  optionLetter: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  optionLetterText: {
    fontWeight: '700',
    fontSize: 13,
  },
  optionText: {
    flex: 1,
    fontSize: 14,
    lineHeight: 21,
  },
  correctBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: 8,
  },
  correctBadgeText: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '700',
  },
  explanation: {
    marginTop: 14,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  explanationHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  explanationLabel: {
    fontSize: 12,
    color: '#059669',
    fontWeight: '700',
  },
  explanationText: {
    fontSize: 13,
    lineHeight: 20,
  },
  source: {
    marginTop: 10,
    fontSize: 11,
    fontStyle: 'italic',
  },
});

export default QuestionCard;
