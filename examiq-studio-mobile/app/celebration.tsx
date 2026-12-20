import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Linking,
  Share,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { serverClient } from '@/services/api/serverClient';

export default function CelebrationScreen() {
  const router = useRouter();
  const { colors, tokens } = useTheme();
  const { platform, title } = useLocalSearchParams<{ platform?: string; title?: string }>();
  const [referralCode, setReferralCode] = useState('');
  const [userName, setUserName] = useState('');

  const scaleAnim = useRef(new Animated.Value(0.5)).current;
  const fadeAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scaleAnim, { toValue: 1, friction: 5, useNativeDriver: true }),
      Animated.timing(fadeAnim, { toValue: 1, duration: 500, useNativeDriver: true }),
    ]).start();

    serverClient.getAuthSession().then((s) => {
      const name = s?.user?.name || s?.user?.email || '';
      setUserName(name);
      // Simple referral code from user email/name
      const code = name.split('@')[0].replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 8);
      setReferralCode(code || 'FRIEND');
    });
  }, []);

  const platformLabel = platform === 'youtube' ? 'YouTube' : platform === 'instagram' ? 'Instagram' : platform === 'facebook' ? 'Facebook' : 'Social Media';
  const platformIcon = platform === 'youtube' ? 'logo-youtube' : platform === 'instagram' ? 'logo-instagram' : 'logo-facebook';
  const platformColor = platform === 'youtube' ? '#DC2626' : platform === 'instagram' ? '#E1306C' : '#1877F2';

  const handleShareAchievement = async () => {
    const videoTitle = title || 'GK Quiz Video';
    const msg = `🎉 मैंने अभी "${videoTitle}" ${platformLabel} पर publish किया!\n\nGK Quiz Studio app से — AI से quiz video बनाओ 3 minutes में!\n\nApp try करो: https://wa.me/918239512145\nRef code: ${referralCode} (use करने पर +5 free credits!)`;
    await Share.share({ message: msg });
  };

  const handleShareWhatsApp = () => {
    const msg = `🎉 मैंने अभी GK Quiz Video ${platformLabel} पर publish किया!\n\nGK Quiz Studio से — AI से video बनाओ!\nRef code: ${referralCode} → +5 free credits!\n\nContact: https://wa.me/918239512145`;
    Linking.openURL(`https://wa.me/?text=${encodeURIComponent(msg)}`).catch(() => {});
  };

  const handleViewChannel = () => {
    if (platform === 'youtube') {
      Linking.openURL('https://www.youtube.com/@examiqbharat').catch(() => {});
    }
  };

  return (
    <SafeAreaView style={[styles.container, { backgroundColor: colors.background }]}>
      <View style={styles.inner}>
        {/* Celebration Animation */}
        <Animated.View style={[styles.celebCircle, { transform: [{ scale: scaleAnim }], opacity: fadeAnim }]}>
          <LinearGradient colors={['#10B981', '#059669']} style={styles.celebGradient}>
            <Ionicons name="checkmark" size={52} color="#FFF" />
          </LinearGradient>
        </Animated.View>

        <Animated.View style={{ opacity: fadeAnim, alignItems: 'center', gap: 8 }}>
          <Text style={[styles.congrats, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
            🎉 बधाई हो!
          </Text>
          <View style={styles.platformRow}>
            <Ionicons name={platformIcon as any} size={18} color={platformColor} />
            <Text style={[styles.platformText, { color: platformColor, fontFamily: tokens.fonts.bold }]}>
              {platformLabel} पर Publish हो गया!
            </Text>
          </View>
          {title ? (
            <Text style={[styles.videoTitle, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]} numberOfLines={2}>
              "{title}"
            </Text>
          ) : null}
        </Animated.View>

        {/* Referral Card */}
        <Animated.View style={[styles.referralCard, { backgroundColor: colors.surface, borderColor: colors.primary, opacity: fadeAnim }]}>
          <View style={styles.referralTop}>
            <Ionicons name="gift-outline" size={20} color={colors.primary} />
            <Text style={[styles.referralTitle, { color: colors.text, fontFamily: tokens.fonts.extraBold }]}>
              दोस्तों को Share करो → +5 Credits पाओ!
            </Text>
          </View>
          <Text style={[styles.referralSub, { color: colors.textSecondary, fontFamily: tokens.fonts.medium }]}>
            हर दोस्त जो आपका referral code use करके register करे, आपको +5 free credits मिलेंगे
          </Text>
          <View style={[styles.codeBox, { backgroundColor: colors.primarySoft, borderColor: colors.primary }]}>
            <Text style={[styles.codeLabel, { color: colors.textSecondary }]}>Your Referral Code</Text>
            <Text style={[styles.codeValue, { color: colors.primary, fontFamily: tokens.fonts.extraBold }]}>
              {referralCode}
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.whatsappBtn, { backgroundColor: '#25D366' }]}
            onPress={handleShareWhatsApp}
          >
            <Ionicons name="logo-whatsapp" size={18} color="#FFF" />
            <Text style={[styles.whatsappBtnText, { fontFamily: tokens.fonts.bold }]}>
              WhatsApp पर Share करो
            </Text>
          </TouchableOpacity>
        </Animated.View>

        {/* Proof nudge */}
        <TouchableOpacity
          style={[styles.proofNudge, { backgroundColor: '#FEE2E2', borderColor: '#FECACA' }]}
          onPress={handleViewChannel}
        >
          <Ionicons name="logo-youtube" size={16} color="#DC2626" />
          <Text style={[styles.proofNudgeText, { fontFamily: tokens.fonts.medium }]}>
            @examiqbharat — Demo Autopilot Channel (run by this app) →
          </Text>
        </TouchableOpacity>

        {/* Actions */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.shareBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={handleShareAchievement}
          >
            <Ionicons name="share-social-outline" size={18} color={colors.primary} />
            <Text style={[styles.shareBtnText, { color: colors.primary, fontFamily: tokens.fonts.bold }]}>
              Achievement Share करो
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.homeBtn, { backgroundColor: colors.primary }]}
            onPress={() => router.replace('/(tabs)')}
          >
            <Ionicons name="home-outline" size={18} color="#FFF" />
            <Text style={[styles.homeBtnText, { fontFamily: tokens.fonts.bold }]}>Dashboard पर जाओ</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  inner: { flex: 1, padding: 20, alignItems: 'center', gap: 20, justifyContent: 'center' },
  celebCircle: { width: 110, height: 110, borderRadius: 55, overflow: 'hidden' },
  celebGradient: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  congrats: { fontSize: 30, textAlign: 'center' },
  platformRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  platformText: { fontSize: 16 },
  videoTitle: { fontSize: 13, textAlign: 'center', paddingHorizontal: 20 },
  referralCard: {
    width: '100%', borderRadius: 20, borderWidth: 1.5,
    padding: 16, gap: 12,
  },
  referralTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  referralTitle: { fontSize: 14, flex: 1 },
  referralSub: { fontSize: 12.5, lineHeight: 18 },
  codeBox: {
    borderRadius: 12, borderWidth: 1,
    padding: 12, alignItems: 'center', gap: 2,
  },
  codeLabel: { fontSize: 11, fontWeight: '600' },
  codeValue: { fontSize: 24, letterSpacing: 3 },
  whatsappBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 8, paddingVertical: 12, borderRadius: 12,
  },
  whatsappBtnText: { color: '#FFF', fontSize: 14 },
  proofNudge: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 12, borderWidth: 1,
    width: '100%',
  },
  proofNudgeText: { fontSize: 12, color: '#DC2626', flex: 1 },
  actions: { flexDirection: 'row', gap: 10, width: '100%' },
  shareBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 13, borderRadius: 14, borderWidth: 1,
  },
  shareBtnText: { fontSize: 13 },
  homeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 6, paddingVertical: 13, borderRadius: 14,
  },
  homeBtnText: { color: '#FFF', fontSize: 13 },
});
