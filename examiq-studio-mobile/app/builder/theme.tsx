import React, { useEffect, useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, FlatList } from 'react-native';
import { AppScreen } from '@/components/ui/AppScreen';
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTheme } from '@/hooks/useTheme';
import { BuilderHeader } from '@/components/BuilderHeader';
import {
  VisualTheme,
  OutputProfile,
  THEMES,
  THEME_IDS,
  getThemesForProfile,
  getDefaultThemeForProfile,
  OUTPUT_PROFILES,
} from '@/constants/themes';
import { VIDEO_TONES } from '@/constants/modes';
import { VideoTone } from '@/types';
import { resolveIconName } from '@/utils/iconUtils';

type RouteParams = {
  projectId?: string;
  mode?: string;
  theme?: VisualTheme;
  profile?: OutputProfile;
  tone?: VideoTone;
};

const PROFILE_ICONS: Record<OutputProfile, { icon: string; color: string }> = {
  'shorts-9x16': { icon: 'phone-portrait', color: '#1A1D2E' },
  'reel-9x16': { icon: 'logo-instagram', color: '#E1306C' },
  'feed-4x5': { icon: 'image', color: '#3B82F6' },
  'feed-1x1': { icon: 'grid', color: '#2563EB' },
  'long-16x9': { icon: 'tv', color: '#EF4444' },
};

const THEME_BADGE_ICONS: Record<VisualTheme, string> = {
  'bright-mcq': 'bulb',
  globe: 'globe',
  premium: 'play-circle',
  quiz_card_luxury: 'ribbon',
  short_quiz_visuals: 'help-circle',
  long_quiz_classic: 'book',
  fb_legacy_white: 'logo-facebook',
  fb_legacy_ai_feed: 'sparkles',
  standard_slideshow: 'layers',
  youtube_thumbnail_quiz: 'logo-youtube',
};

export default function ThemeScreen() {
  const params = useLocalSearchParams<RouteParams>();
  const router = useRouter();
  const { colors } = useTheme();

  const [selectedProfile, setSelectedProfile] = useState<OutputProfile>(params.profile || 'shorts-9x16');
  const [selectedTheme, setSelectedTheme] = useState<VisualTheme>(params.theme || 'bright-mcq');
  const [selectedTone, setSelectedTone] = useState<VideoTone>(params.tone || 'educational');
  const [showAllThemes, setShowAllThemes] = useState(false);

  useEffect(() => {
    if (params.theme) setSelectedTheme(params.theme);
    if (params.profile) setSelectedProfile(params.profile);
    if (params.tone) setSelectedTone(params.tone);
  }, [params.theme, params.profile, params.tone]);

  const compatibleThemes = getThemesForProfile(selectedProfile);
  const displayedThemes = showAllThemes ? THEME_IDS : compatibleThemes;

  const handleSelectProfile = (profileId: OutputProfile) => {
    setSelectedProfile(profileId);
    const compatible = getThemesForProfile(profileId);
    if (!compatible.includes(selectedTheme)) {
      setSelectedTheme(getDefaultThemeForProfile(profileId));
    }
  };

  const handleNext = () => {
    router.push({
      pathname: '/builder/review',
      params: {
        projectId: params.projectId,
        mode: params.mode,
        theme: selectedTheme,
        profile: selectedProfile,
        tone: selectedTone,
      },
    });
  };

  return (
    <AppScreen edges={['top', 'bottom']}>
      <BuilderHeader title="Theme & Output" step={3} totalSteps={9} />

      <ScrollView contentContainerStyle={styles.scrollContent}>
        {/* Choose Output Profile */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="logo-youtube" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Choose Output Profile</Text>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.profileRow}
        >
          {(Object.entries(OUTPUT_PROFILES) as [OutputProfile, (typeof OUTPUT_PROFILES)[OutputProfile]][]).map(([id, profile]) => {
            const active = selectedProfile === id;
            const iconSpec = PROFILE_ICONS[id];
            return (
              <TouchableOpacity
                key={id}
                style={[
                  styles.profileCard,
                  {
                    backgroundColor: colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                    borderWidth: active ? 2 : 1,
                  },
                ]}
                onPress={() => handleSelectProfile(id)}
                activeOpacity={0.85}
              >
                {active && (
                  <View style={[styles.checkCircle, { backgroundColor: colors.primary }]}>
                    <Ionicons name="checkmark" size={11} color="#FFF" />
                  </View>
                )}
                <Ionicons name={iconSpec.icon as any} size={24} color={iconSpec.color} />
                <Text style={[styles.profileName, { color: colors.text }]} numberOfLines={2}>
                  {profile.displayName.replace(/ \(.+\)$/, '')}
                </Text>
                <Text style={[styles.profileRatio, { color: colors.textSecondary }]}>
                  ({profile.aspectRatio})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Select Theme */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name="color-palette" size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>
              Select Theme ({displayedThemes.length})
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.filterBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setShowAllThemes(prev => !prev)}
          >
            <Text style={[styles.filterBtnText, { color: colors.textSecondary }]}>
              {showAllThemes ? 'Compatible' : 'Show All 10'}
            </Text>
            <Ionicons name="chevron-down" size={14} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Visual Theme Grid */}
        <View style={styles.themeGrid}>
          {displayedThemes.map((themeId) => {
            const spec = THEMES[themeId];
            const active = selectedTheme === themeId;
            const bgColor = spec.palette.backgroundGradientHex?.[1] || spec.palette.backgroundHex;
            const accent = spec.palette.accentHex || spec.palette.primaryHex;
            const isLightCard = bgColor.toUpperCase() === '#FFFFFF' || bgColor.toUpperCase() === '#F8F9FA';
            return (
              <TouchableOpacity
                key={themeId}
                style={[
                  styles.themeTile,
                  {
                    backgroundColor: bgColor,
                    borderColor: active ? colors.primary : isLightCard ? colors.border : 'transparent',
                    borderWidth: active ? 2.5 : 1,
                  },
                ]}
                onPress={() => setSelectedTheme(themeId)}
                activeOpacity={0.85}
              >
                {active && (
                  <View style={[styles.tileCheck, { backgroundColor: colors.primary }]}>
                    <Ionicons name={resolveIconName('checkmark')} size={12} color="#FFF" />
                  </View>
                )}
                <View style={[styles.tileIconBadge, { backgroundColor: accent + '30' }]}>
                  <Ionicons
                    name={resolveIconName(THEME_BADGE_ICONS[themeId])}
                    size={22}
                    color={isLightCard ? colors.primary : '#FFF'}
                  />
                </View>
                <Text
                  style={[
                    styles.tileLabel,
                    { color: isLightCard ? '#1A1D2E' : '#FFFFFF' },
                  ]}
                  numberOfLines={2}
                >
                  {spec.displayName}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Select Video Tone */}
        <View style={styles.sectionHeader}>
          <View style={styles.sectionTitleRow}>
            <Ionicons name={resolveIconName('musical-notes')} size={18} color={colors.primary} />
            <Text style={[styles.sectionTitle, { color: colors.text }]}>Select Video Tone</Text>
          </View>
        </View>

        <View style={styles.toneGrid}>
          {(Object.values(VIDEO_TONES) as Array<{ id: VideoTone; displayName: string }>).map(tone => {
            const active = selectedTone === tone.id;
            return (
              <TouchableOpacity
                key={tone.id}
                style={[
                  styles.tonePill,
                  active
                    ? { backgroundColor: colors.primary, borderColor: colors.primary }
                    : { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
                onPress={() => setSelectedTone(tone.id)}
              >
                <Text
                  style={[
                    styles.tonePillText,
                    { color: active ? '#FFF' : colors.textSecondary },
                  ]}
                >
                  {tone.displayName}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Next CTA */}
        <TouchableOpacity
          style={[styles.nextBtn, { backgroundColor: colors.primary }]}
          onPress={handleNext}
          activeOpacity={0.85}
        >
          <Text style={styles.nextBtnText}>Next</Text>
          <Ionicons name={resolveIconName('arrow-forward')} size={18} color="#FFF" />
        </TouchableOpacity>
      </ScrollView>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 40 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 14,
    marginBottom: 10,
  },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  profileRow: { gap: 10, paddingBottom: 4 },
  profileCard: {
    width: 96,
    height: 104,
    borderRadius: 16,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  checkCircle: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileName: { fontSize: 11, fontWeight: '700', textAlign: 'center', lineHeight: 14 },
  profileRatio: { fontSize: 10, fontWeight: '500' },
  filterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
    borderWidth: 1,
  },
  filterBtnText: { fontSize: 12, fontWeight: '600' },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeTile: {
    width: '48.5%',
    height: 98,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  tileCheck: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIconBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 12, fontWeight: '700', textAlign: 'center' },
  toneGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  tonePill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 18,
    borderWidth: 1,
  },
  tonePillText: { fontSize: 12, fontWeight: '600' },
  nextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    borderRadius: 26,
    marginTop: 24,
    elevation: 3,
    shadowColor: '#5B3DF5',
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
  },
  nextBtnText: { color: '#FFF', fontSize: 16, fontWeight: '700' },
});
