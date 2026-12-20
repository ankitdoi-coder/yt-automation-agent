import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
  Switch,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppScreen } from '@/components/ui/AppScreen';
import { PrimaryGradientButton } from '@/components/ui/PrimaryGradientButton';
import { useProjects } from '@/hooks/useProjects';
import { useTheme } from '@/hooks/useTheme';
import { BuilderHeader } from '@/components/BuilderHeader';
import { VideoProject, QuizDifficulty } from '@/types';

type RouteParams = {
  projectId?: string;
};

const CATEGORIES = ['General Knowledge', 'Indian Polity', 'History', 'Geography', 'Science', 'Current Affairs'];
const LANGUAGES = [
  { code: 'hi', label: 'Hindi' },
  { code: 'en', label: 'English' },
  { code: 'hi-en', label: 'Hinglish' },
];
const QUESTION_COUNTS = [5, 10, 15, 20, 30];

export default function TopicScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { projects, createProject, updateProject } = useProjects();
  const { colors, tokens } = useTheme();

  const [topic, setTopic] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [languageIndex, setLanguageIndex] = useState(0);
  const [questionCountIndex, setQuestionCountIndex] = useState(3); // 20 Qs default
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('easy');
  const [introText, setIntroText] = useState('');
  const [commentChallengeLast, setCommentChallengeLast] = useState(true);
  const [showCategories, setShowCategories] = useState(false);
  const [project, setProject] = useState<VideoProject | null>(null);

  useEffect(() => {
    if (params.projectId) {
      const existing = projects.find(p => p.id === params.projectId);
      if (existing) {
        setProject(existing);
        setTopic(existing.topic || existing.title || '');
        setIntroText(existing.introText || '');
        setCommentChallengeLast(existing.commentChallengeLast);
        const qIdx = QUESTION_COUNTS.indexOf(existing.totalQuestions);
        if (qIdx >= 0) setQuestionCountIndex(qIdx);
      }
    }
  }, [params.projectId, projects]);

  const handleNext = () => {
    if (!topic.trim()) return;
    const count = QUESTION_COUNTS[questionCountIndex];

    if (project) {
      const updated: VideoProject = {
        ...project,
        topic: topic.trim(),
        title: `${topic.trim()} Quiz`,
        introText: introText.trim() || undefined,
        commentChallengeLast,
        totalQuestions: count,
        updatedAtEpochMs: Date.now(),
      };
      updateProject(updated);
      router.push({ pathname: '/builder/mode', params: { projectId: updated.id } });
    } else {
      const newProject: VideoProject = {
        id: `proj_${Date.now()}`,
        title: `${topic.trim()} Quiz`,
        topic: topic.trim(),
        mode: 'quiz_short',
        tone: 'energetic',
        length: 'short',
        theme: 'bright-mcq',
        outputProfile: 'shorts-9x16',
        status: 'draft',
        questions: [],
        scenes: [],
        introText: introText.trim() || undefined,
        createdAtEpochMs: Date.now(),
        updatedAtEpochMs: Date.now(),
        totalQuestions: count,
        commentChallengeLast,
      };
      createProject(newProject);
      router.push({ pathname: '/builder/mode', params: { projectId: newProject.id } });
    }
  };

  return (
    <AppScreen edges={['top', 'bottom']}>
      <BuilderHeader title="Video Builder" step={1} totalSteps={9} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          {/* Hero Intro */}
          <View style={styles.sectionIntro}>
            <View style={[styles.targetBadge, { backgroundColor: '#EDE9FE' }]}>
              <Ionicons name="radio-button-on" size={26} color={colors.primary} />
            </View>
            <View style={styles.introTextCol}>
              <Text style={[styles.heading, { color: colors.text }]}>Topic & Basic Details</Text>
              <Text style={[styles.subheading, { color: colors.textSecondary }]}>
                Tell us what you want to create
              </Text>
            </View>
          </View>

          {/* Topic Input */}
          <Text style={[styles.label, { color: colors.text }]}>
            Topic <Text style={{ color: colors.error }}>*</Text>
          </Text>
          <View style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <Ionicons name="bulb-outline" size={18} color={colors.primary} />
            <TextInput
              style={[styles.textInput, { color: colors.text }]}
              placeholder="e.g., Indian Polity, Modern History..."
              placeholderTextColor={colors.textSecondary}
              value={topic}
              onChangeText={setTopic}
            />
            {topic.length > 0 && (
              <TouchableOpacity onPress={() => setTopic('')}>
                <Ionicons name="close-circle" size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          {/* Category Dropdown */}
          <Text style={[styles.label, { color: colors.text }]}>Category</Text>
          <TouchableOpacity
            style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setShowCategories(prev => !prev)}
          >
            <Ionicons name="book-outline" size={18} color={colors.primary} />
            <Text style={[styles.selectText, { color: colors.text }]}>{category}</Text>
            <Ionicons name={showCategories ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textSecondary} />
          </TouchableOpacity>
          {showCategories && (
            <View style={[styles.dropdownMenu, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              {CATEGORIES.map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={styles.dropdownItem}
                  onPress={() => {
                    setCategory(cat);
                    setShowCategories(false);
                  }}
                >
                  <Text
                    style={{
                      color: cat === category ? colors.primary : colors.text,
                      fontWeight: cat === category ? '700' : '500',
                    }}
                  >
                    {cat}
                  </Text>
                  {cat === category && <Ionicons name="checkmark" size={16} color={colors.primary} />}
                </TouchableOpacity>
              ))}
            </View>
          )}

          {/* Language & Questions 2-Col */}
          <View style={styles.twoCol}>
            <View style={styles.col}>
              <Text style={[styles.label, { color: colors.text }]}>Language</Text>
              <TouchableOpacity
                style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => setLanguageIndex(prev => (prev + 1) % LANGUAGES.length)}
              >
                <Ionicons name="globe-outline" size={18} color="#3B82F6" />
                <Text style={[styles.selectText, { color: colors.text }]}>
                  {LANGUAGES[languageIndex].label}
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <View style={styles.col}>
              <Text style={[styles.label, { color: colors.text }]}>Questions</Text>
              <TouchableOpacity
                style={[styles.inputBox, { backgroundColor: colors.surface, borderColor: colors.border }]}
                onPress={() => setQuestionCountIndex(prev => (prev + 1) % QUESTION_COUNTS.length)}
              >
                <Ionicons name="help-circle" size={18} color={colors.primary} />
                <Text style={[styles.selectText, { color: colors.text }]}>
                  {QUESTION_COUNTS[questionCountIndex]} Qs
                </Text>
                <Ionicons name="chevron-down" size={16} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Difficulty Level Pills */}
          <Text style={[styles.label, { color: colors.text }]}>Difficulty Level</Text>
          <View style={styles.pillRow}>
            {(['easy', 'medium', 'hard'] as QuizDifficulty[]).map(level => {
              const active = difficulty === level;
              return (
                <TouchableOpacity
                  key={level}
                  style={[
                    styles.diffPill,
                    active
                      ? { backgroundColor: colors.primary, borderColor: colors.primary }
                      : { backgroundColor: colors.surface, borderColor: colors.border },
                  ]}
                  onPress={() => setDifficulty(level)}
                >
                  <Text
                    style={[
                      styles.diffPillText,
                      { color: active ? '#FFF' : colors.textSecondary },
                    ]}
                  >
                    {level.charAt(0).toUpperCase() + level.slice(1)}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Intro Text */}
          <Text style={[styles.label, { color: colors.text }]}>Intro Text (Optional)</Text>
          <View style={[styles.textAreaBox, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TextInput
              style={[styles.textArea, { color: colors.text }]}
              placeholder="Let's explore Indian Polity with this amazing quiz!"
              placeholderTextColor={colors.textSecondary}
              value={introText}
              onChangeText={t => setIntroText(t.slice(0, 200))}
              multiline
              maxLength={200}
            />
            <Text style={[styles.charCounter, { color: colors.textSecondary }]}>
              {introText.length}/200
            </Text>
          </View>

          {/* Comment Challenge Toggle */}
          <View style={[styles.toggleCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.toggleIconBox, { backgroundColor: colors.surfaceContainer }]}>
              <Ionicons name="chatbox-ellipses-outline" size={18} color={colors.textSecondary} />
            </View>
            <View style={styles.toggleTextCol}>
              <Text style={[styles.toggleTitle, { color: colors.text }]}>
                Comment Challenge{'\n'}on last question
              </Text>
            </View>
            <Switch
              value={commentChallengeLast}
              onValueChange={setCommentChallengeLast}
              trackColor={{ false: '#D1D5DB', true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          {/* Next CTA */}
          <PrimaryGradientButton
            title="Next →"
            onPress={handleNext}
            disabled={!topic.trim()}
            style={{ marginTop: 10 }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  flex: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  sectionIntro: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 18 },
  targetBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  introTextCol: { flex: 1 },
  heading: { fontSize: 19, fontWeight: '800' },
  subheading: { fontSize: 13, marginTop: 2 },
  label: { fontSize: 13, fontWeight: '700', marginBottom: 6, marginTop: 12 },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    height: 48,
  },
  textInput: { flex: 1, fontSize: 14, fontWeight: '500' },
  selectText: { flex: 1, fontSize: 14, fontWeight: '600' },
  dropdownMenu: {
    borderWidth: 1,
    borderRadius: 14,
    marginTop: 6,
    overflow: 'hidden',
  },
  dropdownItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E7EB',
  },
  twoCol: { flexDirection: 'row', gap: 12 },
  col: { flex: 1 },
  pillRow: { flexDirection: 'row', gap: 10 },
  diffPill: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  diffPillText: { fontSize: 13, fontWeight: '700' },
  textAreaBox: {
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    minHeight: 84,
  },
  textArea: { fontSize: 14, minHeight: 54, textAlignVertical: 'top' },
  charCounter: { fontSize: 11, textAlign: 'right', marginTop: 4 },
  toggleCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: 16,
    padding: 14,
    marginTop: 16,
  },
  toggleIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toggleTextCol: { flex: 1 },
  toggleTitle: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 26,
    marginTop: 22,
    elevation: 3,
    shadowColor: '#5B3DF5',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  nextBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
