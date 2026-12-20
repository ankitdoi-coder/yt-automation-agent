import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Image,
  Linking,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '@/hooks/useTheme';
import { secureStorage } from '@/services/storage';

export const ONBOARDING_DONE_KEY = 'onboarding_v1_done';

const STEPS = [
  { icon: 'bulb-outline' as const, color: '#F59E0B', bg: '#FEF3C7', title: 'Topic डालो', desc: 'कोई भी GK topic लिखो — Science, Polity, History, Current Affairs' },
  { icon: 'sparkles' as const, color: '#6D28D9', bg: '#EDE8FF', title: 'AI Quiz बनाएगा', desc: 'Gemini AI 10 questions + voice script automatically generate करेगा' },
  { icon: 'videocam-outline' as const, color: '#059669', bg: '#D1FAE5', title: 'Video Ready!', desc: 'Themed MP4 video बनेगा — YouTube, Reels, Shorts सब के लिए' },
];

export default function OnboardingScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 600, useNativeDriver: true }),
      Animated.timing(slideAnim, { toValue: 0, duration: 600, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleStart = async () => {
    await secureStorage.setCredential(ONBOARDING_DONE_KEY, '1');
    router.replace('/create-mode');
  };

  const handleSkip = async () => {
    await secureStorage.setCredential(ONBOARDING_DONE_KEY, '1');
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <Animated.View style={{ opacity: fadeAnim, transform: [{ translateY: slideAnim }] }}>
          {/* Header */}
          <View style={styles.headerRow}>
            <View style={styles.proofPill}>
              <Ionicons name="logo-youtube" size={14} color="#DC2626" />
              <Text style={styles.proofPillText}>125K+ Subscribers Already Using This</Text>
            </View>
            <TouchableOpacity onPress={handleSkip}>
              <Text style={[styles.skipText, { color: colors.textSecondary }]}>Skip</Text>
            </TouchableOpacity>
          </View>

          {/* Hero */}
          <LinearGradient colors={tokens.gradients.heroCard} style={styles.hero}>
            <View style={styles.heroIconRow}>
              <Ionicons name="film" size={40} color="#FFF" />
            </View>
            <Text style={[styles.heroTitle, { fontFamily: tokens.fonts.extraBold }]}>
              पहला Video{'\n'}बिल्कुल Free! 🎉
            </Text>
            <Text style={[styles.heroSub, { fontFamily: tokens.fonts.medium }]}>
              3 minutes में अपना पहला GK Quiz Video बनाओ
            </Text>
            <View style={styles.freeChip}>
              <Ionicons name="gift-outline" size={14} color="#059669" />
              <Text style={styles.freeChipText}>10 Free Credits मिलेंगे — कोई card नहीं चाहिए</Text>
            </View>
          </LinearGradient>

          {/* Social Proof Banner */}
          <TouchableOpacity
            style={[styles.proofCard, { backgroundColor: colors.surface, borderColor: '#DC2626' }]}
            onPress={() => Linking.openURL('https://www.youtube.com/@examiqbharat')}
            activeOpacity={0.85}
          >
            <View style={[styles.proofIconBox, { backgroundColor: '#FEE2E2' }]}>
              <Ionicons name="logo-youtube" size={24} color="#DC2626" />
            </View>
            <View style={styles.proofTextBox}>
              <Text style={[styles.proofTitle, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
                Demo Autopilot: @examiqbharat
              </Text>
              <Text style={[styles.proofSub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
                Completely run by autopilot (demo channel only, not a focused main channel)
              </Text>
            </View>
            <Ionicons name="open-outline" size={16} color={colors.textSecondary} />
          </TouchableOpacity>

          {/* Steps */}
          <Text style={[styles.stepsTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
            कैसे काम करता है?
          </Text>
          {STEPS.map((step, i) => (
            <View key={i} style={[styles.stepRow, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={[styles.stepNum, { backgroundColor: step.bg }]}>
                <Ionicons name={step.icon} size={22} color={step.color} />
              </View>
              <View style={styles.stepText}>
                <Text style={[styles.stepTitle, { color: colors.text, fontFamily: tokens.fonts.bold }]}>
                  {i + 1}. {step.title}
                </Text>
                <Text style={[styles.stepDesc, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
                  {step.desc}
                </Text>
              </View>
            </View>
          ))}

          {/* CTA */}
          <TouchableOpacity style={styles.ctaBtn} onPress={handleStart} activeOpacity={0.88}>
            <LinearGradient colors={tokens.gradients.primaryButton} style={styles.ctaGradient}>
              <Ionicons name="rocket-outline" size={22} color="#FFF" />
              <Text style={[styles.ctaText, { fontFamily: tokens.fonts.extraBold }]}>
                अभी पहला Video बनाओ — Free!
              </Text>
            </LinearGradient>
          </TouchableOpacity>

          <Text style={[styles.footerNote, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            कोई credit card नहीं • कोई hidden charge नहीं
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scroll: { padding: 18, gap: 16, paddingBottom: 40 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
  proofPill: {
    flexDirection: 'row', alignItems: 'center', gap: 5,
    backgroundColor: '#FEE2E2', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999,
  },
  proofPillText: { fontSize: 11, fontWeight: '700', color: '#DC2626' },
  skipText: { fontSize: 14, fontWeight: '600' },
  hero: { borderRadius: 22, padding: 22, gap: 10, alignItems: 'center' },
  heroIconRow: { width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { color: '#FFF', fontSize: 28, textAlign: 'center', lineHeight: 36 },
  heroSub: { color: 'rgba(255,255,255,0.9)', fontSize: 14, textAlign: 'center' },
  freeChip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    backgroundColor: '#FFF', paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, marginTop: 4,
  },
  freeChipText: { fontSize: 12, fontWeight: '700', color: '#059669' },
  proofCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    padding: 14, borderRadius: 16, borderWidth: 1.5,
  },
  proofIconBox: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  proofTextBox: { flex: 1, gap: 2 },
  proofTitle: { fontSize: 13 },
  proofSub: { fontSize: 11.5, lineHeight: 16 },
  stepsTitle: { fontSize: 17, marginTop: 4 },
  stepRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    padding: 14, borderRadius: 16, borderWidth: 1,
  },
  stepNum: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  stepText: { flex: 1, gap: 3 },
  stepTitle: { fontSize: 14 },
  stepDesc: { fontSize: 12.5, lineHeight: 17 },
  ctaBtn: { borderRadius: 16, overflow: 'hidden', marginTop: 8 },
  ctaGradient: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 17 },
  ctaText: { color: '#FFF', fontSize: 17 },
  footerNote: { fontSize: 12, textAlign: 'center' },
});
