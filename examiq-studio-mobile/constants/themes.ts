import { ThemeSpec, VisualTheme, OutputProfile, ThemePalette, ThemeTypographyBounds, SafeZoneInsets, ProfileTransformOverride } from '@/types';
export type { VisualTheme, OutputProfile } from '@/types';
export { OUTPUT_PROFILES } from './modes';

/**
 * All 10 Visual Themes - Exact port from Kotlin ThemeCatalog.kt
 */
export const THEMES: Record<VisualTheme, ThemeSpec> = {
  'bright-mcq': {
    theme: 'bright-mcq',
    id: 'bright-mcq',
    displayName: 'Bright MCQ',
    supportedProfiles: ['shorts-9x16', 'reel-9x16', 'feed-4x5', 'feed-1x1'],
    defaultProfile: 'shorts-9x16',
    palette: {
      primaryHex: '#FF5BDB',
      backgroundHex: '#0B1F3A',
      backgroundGradientHex: ['#0B1F3A', '#0D3C5E', '#0E8FA0', '#0FB08F', '#12C48B'],
      accentHex: '#F5A623',
      cardHex: '#FFFFFF',
      textHex: '#2B1B6B',
      highlightHex: '#E91E8C',
      correctHex: '#19F04D',
      footerHex: '#0A0B3A',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins'],
    typographyBounds: {
      questionMinPx: 38,
      questionMaxPx: 58,
      optionMinPx: 36,
      optionMaxPx: 50,
      titleMaxPx: 68,
      explanationMaxPx: 46,
    },
    safeZone: { topPx: 80, bottomPx: 150, leftPx: 55, rightPx: 73 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'feed-4x5': { scale: 0.95, offsetYPx: -50, showCtaButtons: true, hideDecorativeRing: true },
      'feed-1x1': { scale: 0.72, offsetYPx: -30, showCtaButtons: false, hideDecorativeRing: true },
    },
    defaults: {
      channelName: 'Exam IQ Bharat',
      showSubscribedPill: 'true',
      subscribedText: 'Subscribed',
      progressMode: 'static',
      timerSeconds: '10',
      showExplanation: 'false',
      progressPct: '18',
    },
  },

  globe: {
    theme: 'globe',
    id: 'globe',
    displayName: 'ExamIQ Globe',
    supportedProfiles: ['shorts-9x16', 'reel-9x16', 'feed-4x5', 'feed-1x1'],
    defaultProfile: 'shorts-9x16',
    palette: {
      primaryHex: '#FFE424',
      backgroundHex: '#001A45',
      backgroundGradientHex: ['#001A45', '#07266B', '#02123D'],
      accentHex: '#F0D21C',
      cardHex: '#FFFFFF',
      textHex: '#0B1F4D',
      highlightHex: '#D8181A',
      correctHex: '#B80B0D',
      footerHex: '#07266B',
    },
    fontFamilies: ['Baloo2', 'Mukta', 'NotoSansDevanagari', 'Poppins'],
    typographyBounds: {
      questionMinPx: 34,
      questionMaxPx: 80,
      optionMinPx: 28,
      optionMaxPx: 60,
      titleMaxPx: 64,
      explanationMaxPx: 58,
    },
    safeZone: { topPx: 14, bottomPx: 2, leftPx: 20, rightPx: 10 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'feed-4x5': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'feed-1x1': { scale: 1.0, offsetYPx: 0, showCtaButtons: false },
    },
    defaults: {
      bgAsset: 'images/bg-globe-blue.png',
      logoAsset: 'images/logo-examiq.png',
      bulbAsset: 'images/icon-bulb.png',
      footerBarAsset: 'images/footer-bar.png',
      creamCardHex: '#FEF6DF',
      optionBorderHex: '#2154BD',
    },
  },

  premium: {
    theme: 'premium',
    id: 'premium',
    displayName: 'Premium Gradient',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    defaultProfile: 'shorts-9x16',
    palette: {
      primaryHex: '#FFD54A',
      backgroundHex: '#2A0F54',
      backgroundGradientHex: ['#2A0F54', '#3D1670', '#1C0A3E'],
      accentHex: '#FF4FA3',
      cardHex: '#FFFFFF',
      textHex: '#1B1350',
      highlightHex: '#22D3EE',
      correctHex: '#22C55E',
      footerHex: '#1E1A4A',
    },
    fontFamilies: ['Mukta', 'NotoSansDevanagari'],
    typographyBounds: {
      questionMinPx: 38,
      questionMaxPx: 48,
      optionMinPx: 30,
      optionMaxPx: 36,
      titleMaxPx: 40,
      explanationMaxPx: 34,
    },
    safeZone: { topPx: 60, bottomPx: 44, leftPx: 60, rightPx: 60 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
    },
    defaults: {
      footerLeft: 'ExamIQ Bharat',
      footerRight: 'Subscribe',
      blobColors: '#ff4fa3,#4f7cff,#22d3ee',
    },
  },

  'quiz_card_luxury': {
    theme: 'quiz_card_luxury',
    id: 'quiz_card_luxury',
    displayName: 'Quiz Card Luxury',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    defaultProfile: 'shorts-9x16',
    palette: {
      primaryHex: '#E8B92F',
      backgroundHex: '#000000',
      backgroundGradientHex: ['#1A1A1A', '#000000'],
      accentHex: '#F6D56A',
      cardHex: '#141414',
      textHex: '#F2F2F2',
      highlightHex: '#B8860B',
      correctHex: '#2ECC71',
      footerHex: '#141414',
    },
    fontFamilies: ['Mukta', 'NotoSansDevanagari', 'PlayfairDisplay'],
    typographyBounds: {
      questionMinPx: 34,
      questionMaxPx: 46,
      optionMinPx: 34,
      optionMaxPx: 40,
      titleMaxPx: 58,
      explanationMaxPx: 44,
    },
    safeZone: { topPx: 270, bottomPx: 650, leftPx: 80, rightPx: 80 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
    },
    defaults: {
      brand: 'EXAMIQ Bharat',
      totalQuestions: '10',
      correctBgHex: '#0E2418',
      cardBorderHex: '#2C2C2C',
    },
  },

  'short_quiz_visuals': {
    theme: 'short_quiz_visuals',
    id: 'short_quiz_visuals',
    displayName: 'Short Quiz Visuals',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    defaultProfile: 'shorts-9x16',
    palette: {
      primaryHex: '#DC2626',
      backgroundHex: '#091226',
      backgroundGradientHex: ['#091226', '#0D1B3E', '#070D1E'],
      accentHex: '#FACC15',
      cardHex: '#FFFFFF',
      textHex: '#0F172A',
      highlightHex: '#FFE600',
      correctHex: '#16A34A',
      footerHex: '#FACC15',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins', 'Baloo2'],
    typographyBounds: {
      questionMinPx: 38,
      questionMaxPx: 44,
      optionMinPx: 34,
      optionMaxPx: 42,
      titleMaxPx: 38,
      explanationMaxPx: 34,
    },
    safeZone: { topPx: 130, bottomPx: 104, leftPx: 60, rightPx: 60 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
    },
    defaults: {
      visualBoxWidth: '960',
      visualBoxHeight: '480',
      headerHeight: '130',
      footerHeight: '104',
    },
  },

  'long_quiz_classic': {
    theme: 'long_quiz_classic',
    id: 'long_quiz_classic',
    displayName: 'Long Quiz Classic',
    supportedProfiles: ['long-16x9'],
    defaultProfile: 'long-16x9',
    palette: {
      primaryHex: '#E00000',
      backgroundHex: '#FFFFFF',
      backgroundGradientHex: ['#FFFFFF', '#F4F6F8'],
      accentHex: '#FFE600',
      cardHex: '#F4F6F8',
      textHex: '#000000',
      highlightHex: '#B91C1C',
      correctHex: '#16A34A',
      footerHex: '#FFE600',
    },
    fontFamilies: ['NotoSansDevanagari', 'Mukta', 'Poppins'],
    typographyBounds: {
      questionMinPx: 40,
      questionMaxPx: 58,
      optionMinPx: 38,
      optionMaxPx: 46,
      titleMaxPx: 96,
      explanationMaxPx: 32,
    },
    safeZone: { topPx: 36, bottomPx: 28, leftPx: 100, rightPx: 100 },
    profileOverrides: {
      'long-16x9': { scale: 1.0, offsetYPx: 0, showCtaButtons: false },
    },
    defaults: {
      explanationBgHex: '#F0F7FF',
      explanationTextHex: '#1E3A8A',
      explanationBorderHex: '#2563EB',
      splitVisualSize: '480',
    },
  },

  'fb_legacy_white': {
    theme: 'fb_legacy_white',
    id: 'fb_legacy_white',
    displayName: 'FB Legacy White',
    supportedProfiles: ['reel-9x16', 'shorts-9x16'],
    defaultProfile: 'reel-9x16',
    palette: {
      primaryHex: '#FFD800',
      backgroundHex: '#FFFFFF',
      backgroundGradientHex: ['#FFFFFF'],
      accentHex: '#FF5376',
      cardHex: '#FFF7ED',
      textHex: '#C0392B',
      highlightHex: '#E50914',
      correctHex: '#22C55E',
      footerHex: '#FF5376',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins', 'Mukta'],
    typographyBounds: {
      questionMinPx: 52,
      questionMaxPx: 60,
      optionMinPx: 40,
      optionMaxPx: 52,
      titleMaxPx: 50,
      explanationMaxPx: 34,
    },
    safeZone: { topPx: 220, bottomPx: 385, leftPx: 60, rightPx: 60 },
    profileOverrides: {
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
      'reel-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
    },
    defaults: {
      topBarHeight: '220',
      timerTrackY: '1380',
      timerFillHex: '#DC2626',
      brandBarRangeY: '1430..1535',
      tappingHandAnchor: '860,1485',
    },
  },

  'fb_legacy_ai_feed': {
    theme: 'fb_legacy_ai_feed',
    id: 'fb_legacy_ai_feed',
    displayName: 'FB Legacy AI Feed',
    supportedProfiles: ['feed-1x1'],
    defaultProfile: 'feed-1x1',
    palette: {
      primaryHex: '#FACC15',
      backgroundHex: '#020617',
      backgroundGradientHex: ['#0F172A', '#020617'],
      accentHex: '#38BDF8',
      cardHex: '#1E293B',
      textHex: '#FFFFFF',
      highlightHex: '#E11D48',
      correctHex: '#10B981',
      footerHex: '#1E1B4B',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins'],
    typographyBounds: {
      questionMinPx: 30,
      questionMaxPx: 36,
      optionMinPx: 24,
      optionMaxPx: 28,
      titleMaxPx: 32,
      explanationMaxPx: 24,
    },
    safeZone: { topPx: 40, bottomPx: 140, leftPx: 50, rightPx: 50 },
    profileOverrides: {
      'feed-1x1': { scale: 1.0, offsetYPx: 0, showCtaButtons: false },
    },
    defaults: {
      badgeColors: '#ef4444,#3b82f6,#f59e0b,#10b981',
      optionMaxChars: '22',
      gridLayout: '2x2',
    },
  },

  'standard_slideshow': {
    theme: 'standard_slideshow',
    id: 'standard_slideshow',
    displayName: 'Standard Slideshow',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    defaultProfile: 'long-16x9',
    palette: {
      primaryHex: '#22D3EE',
      backgroundHex: '#0B1220',
      backgroundGradientHex: ['#0B1220', '#131A2E', '#1A2340'],
      accentHex: '#F59E0B',
      cardHex: '#131A2E',
      textHex: '#F4F6FB',
      highlightHex: '#A78BFA',
      correctHex: '#34D399',
      footerHex: '#070B16',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins', 'Mukta'],
    typographyBounds: {
      questionMinPx: 40,
      questionMaxPx: 96,
      optionMinPx: 36,
      optionMaxPx: 40,
      titleMaxPx: 96,
      explanationMaxPx: 38,
    },
    safeZone: { topPx: 90, bottomPx: 120, leftPx: 110, rightPx: 110 },
    profileOverrides: {
      'long-16x9': { scale: 1.0, offsetYPx: 0, showCtaButtons: false },
      'shorts-9x16': { scale: 1.0, offsetYPx: 0, showCtaButtons: true },
    },
    defaults: {
      rotatingAccents: '#22d3ee,#f59e0b,#a78bfa,#34d399,#f472b6,#60a5fa',
      fadeTransitionSec: '0.5',
      subtitleHex: '#B9C2D8',
    },
  },

  'youtube_thumbnail_quiz': {
    theme: 'youtube_thumbnail_quiz',
    id: 'youtube_thumbnail_quiz',
    displayName: 'YouTube Thumbnail Quiz',
    supportedProfiles: ['long-16x9'],
    defaultProfile: 'long-16x9',
    palette: {
      primaryHex: '#FFD700',
      backgroundHex: '#0B132B',
      backgroundGradientHex: ['#0B132B', '#1C2541', '#0A0E1A'],
      accentHex: '#D32F2F',
      cardHex: '#111B30',
      textHex: '#FFFFFF',
      highlightHex: '#FFEA00',
      correctHex: '#00E676',
      footerHex: '#D32F2F',
    },
    fontFamilies: ['NotoSansDevanagari', 'Poppins', 'Baloo2'],
    typographyBounds: {
      questionMinPx: 52,
      questionMaxPx: 64,
      optionMinPx: 30,
      optionMaxPx: 38,
      titleMaxPx: 68,
      explanationMaxPx: 36,
    },
    safeZone: { topPx: 14, bottomPx: 26, leftPx: 50, rightPx: 50 },
    profileOverrides: {
      'long-16x9': { scale: 1.0, offsetYPx: 0, showCtaButtons: false },
    },
    defaults: {
      thumbnailWidth: '1280',
      thumbnailHeight: '720',
      outerBorderHex: '#FFD700',
      stampBgHex: '#D32F2F',
    },
  },
};

/**
 * Theme IDs in order for UI display
 */
export const THEME_IDS: VisualTheme[] = [
  'bright-mcq',
  'globe',
  'premium',
  'quiz_card_luxury',
  'short_quiz_visuals',
  'long_quiz_classic',
  'fb_legacy_white',
  'fb_legacy_ai_feed',
  'standard_slideshow',
  'youtube_thumbnail_quiz',
];

/**
 * Get theme by ID
 */
export function getTheme(themeId: VisualTheme): ThemeSpec {
  return THEMES[themeId];
}

/**
 * Get themes compatible with a profile
 */
export function getThemesForProfile(profileId: OutputProfile): VisualTheme[] {
  return THEME_IDS.filter(themeId => THEMES[themeId].supportedProfiles.includes(profileId));
}

/**
 * Get default theme for a profile
 */
export function getDefaultThemeForProfile(profileId: OutputProfile): VisualTheme {
  const compatible = getThemesForProfile(profileId);
  return compatible[0] || 'bright-mcq';
}