import { VideoMode, VideoTone, VideoLength, OutputProfile, VisualTheme, ShortsRepurposeLayout, ModeCategory } from '@/types';
export type { VideoMode, ModeCategory } from '@/types';

/**
 * Video Modes - Exact port from Kotlin CatalogModels.kt
 */
export const VIDEO_MODES: Record<VideoMode, {
  id: VideoMode;
  displayName: string;
  category: ModeCategory;
  structureSteps: string[];
  defaultTone: VideoTone;
  pacingLabel: string;
  defaultTheme: VisualTheme;
  defaultProfile: OutputProfile;
  supportedProfiles: OutputProfile[];
  requiresAiImages: boolean;
  requiresNarration: boolean;
  defaultQuestionCount: number | null;
  targetDurationMinSec: number;
  targetDurationMaxSec: number;
  secondsPerQuestion: number | null;
  supportedRepurposeLayouts: ShortsRepurposeLayout[];
}> = {
  // AgentTube formats
  tutorial: {
    id: 'tutorial',
    displayName: 'Tutorial',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Prerequisites', 'Step-by-step', 'Demo', 'Summary', 'CTA'],
    defaultTone: 'educational',
    pacingLabel: 'Moderate',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 300,
    targetDurationMaxSec: 1200,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  explainer: {
    id: 'explainer',
    displayName: 'Explainer',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Problem', 'Solution', 'How it works', 'Benefits', 'CTA'],
    defaultTone: 'informative',
    pacingLabel: 'Moderate',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 180,
    targetDurationMaxSec: 600,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  list: {
    id: 'list',
    displayName: 'List / Top-N',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Criteria', 'Items 1-N', 'Comparison', 'Winner', 'CTA'],
    defaultTone: 'engaging',
    pacingLabel: 'Fast',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 300,
    targetDurationMaxSec: 900,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  review: {
    id: 'review',
    displayName: 'Review & Comparison',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Specs', 'Pros/Cons', 'Verdict', 'CTA'],
    defaultTone: 'analytical',
    pacingLabel: 'Moderate',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 300,
    targetDurationMaxSec: 1200,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  story: {
    id: 'story',
    displayName: 'Story / Narrative',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Beginning', 'Conflict', 'Resolution', 'Lesson', 'CTA'],
    defaultTone: 'narrative',
    pacingLabel: 'Slow',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 180,
    targetDurationMaxSec: 900,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },

  // GK Quiz formats
  quiz: {
    id: 'quiz',
    displayName: 'Long GK Quiz (16:9)',
    category: 'quiz_video',
    structureSteps: ['Hook', 'Q1', 'A1', 'Q2', 'A2', '...', 'CTA'],
    defaultTone: 'educational',
    pacingLabel: 'Moderate',
    defaultTheme: 'long_quiz_classic',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9'],
    requiresAiImages: false,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 600,
    targetDurationMaxSec: 1800,
    secondsPerQuestion: 30,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  quiz_visuals: {
    id: 'quiz_visuals',
    displayName: 'Long GK Quiz + Visuals (16:9)',
    category: 'quiz_video',
    structureSteps: ['Hook', 'Q1+Visual', 'A1', 'Q2+Visual', 'A2', '...', 'CTA'],
    defaultTone: 'educational',
    pacingLabel: 'Moderate',
    defaultTheme: 'short_quiz_visuals',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 600,
    targetDurationMaxSec: 1800,
    secondsPerQuestion: 40,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  quiz_short: {
    id: 'quiz_short',
    displayName: 'GK Quiz Short + Visuals (9:16)',
    category: 'quiz_video',
    structureSteps: ['Hook', 'Q1', 'A1', 'Q2', 'A2', '...', 'Comment Challenge', 'CTA'],
    defaultTone: 'energetic',
    pacingLabel: 'Fast',
    defaultTheme: 'short_quiz_visuals',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 30,
    targetDurationMaxSec: 60,
    secondsPerQuestion: 8,
    supportedRepurposeLayouts: [],
  },
  quiz_short_no_image: {
    id: 'quiz_short_no_image',
    displayName: 'GK Quiz Short Clean (9:16)',
    category: 'quiz_video',
    structureSteps: ['Hook', 'Q1', 'A1', 'Q2', 'A2', '...', 'Comment Challenge', 'CTA'],
    defaultTone: 'energetic',
    pacingLabel: 'Fast',
    defaultTheme: 'bright-mcq',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    requiresAiImages: false,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 20,
    targetDurationMaxSec: 50,
    secondsPerQuestion: 6,
    supportedRepurposeLayouts: [],
  },

  // Visual/Tone request styles
  educational: {
    id: 'educational',
    displayName: 'Educational',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Concept', 'Examples', 'Practice', 'Summary', 'CTA'],
    defaultTone: 'educational',
    pacingLabel: 'Moderate',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 180,
    targetDurationMaxSec: 600,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  informative: {
    id: 'informative',
    displayName: 'Informative',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Facts', 'Analysis', 'Implications', 'CTA'],
    defaultTone: 'informative',
    pacingLabel: 'Moderate',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 180,
    targetDurationMaxSec: 600,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  engaging: {
    id: 'engaging',
    displayName: 'Engaging',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Story', 'Twist', 'Lesson', 'CTA'],
    defaultTone: 'engaging',
    pacingLabel: 'Fast',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16', 'long-16x9'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 30,
    targetDurationMaxSec: 90,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  professional: {
    id: 'professional',
    displayName: 'Professional',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Context', 'Analysis', 'Recommendation', 'CTA'],
    defaultTone: 'professional',
    pacingLabel: 'Slow',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'long-16x9',
    supportedProfiles: ['long-16x9', 'shorts-9x16'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 180,
    targetDurationMaxSec: 600,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
  ethereal: {
    id: 'ethereal',
    displayName: 'Ethereal',
    category: 'agent_tube',
    structureSteps: ['Hook', 'Atmosphere', 'Journey', 'Revelation', 'CTA'],
    defaultTone: 'ethereal',
    pacingLabel: 'Slow',
    defaultTheme: 'premium',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16', 'long-16x9'],
    requiresAiImages: true,
    requiresNarration: true,
    defaultQuestionCount: null,
    targetDurationMinSec: 60,
    targetDurationMaxSec: 180,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },

  // Standalone & Social Reels/Feed & Repurpose
  standalone_10_7s: {
    id: 'standalone_10_7s',
    displayName: 'Standalone Quiz Short (10.7s/Q)',
    category: 'social_reels_feed',
    structureSteps: ['Hook', 'Q', 'Timer', 'A', 'Next...'],
    defaultTone: 'energetic',
    pacingLabel: 'Very Fast',
    defaultTheme: 'bright-mcq',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    requiresAiImages: false,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 25,
    targetDurationMaxSec: 40,
    secondsPerQuestion: 10.7,
    supportedRepurposeLayouts: [],
  },
  fb_single_q_reel: {
    id: 'fb_single_q_reel',
    displayName: 'FB/IG Single-Q 3-Segment Reel',
    category: 'social_reels_feed',
    structureSteps: ['Hook', 'Question', 'Answer', 'CTA'],
    defaultTone: 'engaging',
    pacingLabel: 'Fast',
    defaultTheme: 'fb_legacy_white',
    defaultProfile: 'reel-9x16',
    supportedProfiles: ['reel-9x16', 'shorts-9x16'],
    requiresAiImages: false,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 15,
    targetDurationMaxSec: 30,
    secondsPerQuestion: 15,
    supportedRepurposeLayouts: [],
  },
  fb_multi_q_reel: {
    id: 'fb_multi_q_reel',
    displayName: 'FB/IG Multi-Q Rapid-Fire Reel',
    category: 'social_reels_feed',
    structureSteps: ['Hook', 'Q1', 'A1', 'Q2', 'A2', '...', 'CTA'],
    defaultTone: 'energetic',
    pacingLabel: 'Very Fast',
    defaultTheme: 'fb_legacy_white',
    defaultProfile: 'reel-9x16',
    supportedProfiles: ['reel-9x16', 'shorts-9x16'],
    requiresAiImages: false,
    requiresNarration: true,
    defaultQuestionCount: 20,
    targetDurationMinSec: 20,
    targetDurationMaxSec: 45,
    secondsPerQuestion: 5,
    supportedRepurposeLayouts: [],
  },
  fb_feed_carousel: {
    id: 'fb_feed_carousel',
    displayName: 'FB/IG Feed Photo & 2-Slide Carousel',
    category: 'social_reels_feed',
    structureSteps: ['Slide 1: Question', 'Slide 2: Answer'],
    defaultTone: 'informative',
    pacingLabel: 'Static',
    defaultTheme: 'fb_legacy_ai_feed',
    defaultProfile: 'feed-1x1',
    supportedProfiles: ['feed-1x1'],
    requiresAiImages: true,
    requiresNarration: false,
    defaultQuestionCount: 20,
    targetDurationMinSec: 0,
    targetDurationMaxSec: 0,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: [],
  },
  shorts_repurpose: {
    id: 'shorts_repurpose',
    displayName: 'Shorts Repurposer (Long -> 9:16)',
    category: 'repurpose',
    structureSteps: ['Extract highlights', 'Reframe', 'Add captions', 'Export'],
    defaultTone: 'informative',
    pacingLabel: 'N/A',
    defaultTheme: 'standard_slideshow',
    defaultProfile: 'shorts-9x16',
    supportedProfiles: ['shorts-9x16', 'reel-9x16'],
    requiresAiImages: false,
    requiresNarration: false,
    defaultQuestionCount: null,
    targetDurationMinSec: 15,
    targetDurationMaxSec: 60,
    secondsPerQuestion: null,
    supportedRepurposeLayouts: ['blur', 'crop', 'stacked'],
  },
};

/**
 * Video Tones
 */
export const VIDEO_TONES: Record<VideoTone, { id: VideoTone; displayName: string }> = {
  educational: { id: 'educational', displayName: 'Educational' },
  informative: { id: 'informative', displayName: 'Informative' },
  engaging: { id: 'engaging', displayName: 'Engaging' },
  analytical: { id: 'analytical', displayName: 'Analytical' },
  narrative: { id: 'narrative', displayName: 'Narrative' },
  energetic: { id: 'energetic', displayName: 'Energetic' },
  professional: { id: 'professional', displayName: 'Professional' },
  ethereal: { id: 'ethereal', displayName: 'Ethereal' },
};

/**
 * Video Lengths
 */
export const VIDEO_LENGTHS: Record<VideoLength, { id: VideoLength; durationLabel: string; defaultLongQuestionCount: number }> = {
  short: { id: 'short', durationLabel: '2-4 minutes', defaultLongQuestionCount: 20 },
  medium: { id: 'medium', durationLabel: '8-12 minutes', defaultLongQuestionCount: 50 },
  long: { id: 'long', durationLabel: '15-20 minutes', defaultLongQuestionCount: 100 },
};

/**
 * Output Profiles
 */
export const OUTPUT_PROFILES: Record<OutputProfile, {
  id: OutputProfile;
  width: number;
  height: number;
  aspectRatio: string;
  fps: number;
  defaultShowCtaButtons: boolean;
  displayName: string;
}> = {
  'shorts-9x16': { id: 'shorts-9x16', width: 1080, height: 1920, aspectRatio: '9:16', fps: 30, defaultShowCtaButtons: true, displayName: 'YouTube Shorts (9:16)' },
  'reel-9x16': { id: 'reel-9x16', width: 1080, height: 1920, aspectRatio: '9:16', fps: 30, defaultShowCtaButtons: true, displayName: 'Instagram/FB Reel (9:16)' },
  'feed-4x5': { id: 'feed-4x5', width: 1080, height: 1350, aspectRatio: '4:5', fps: 30, defaultShowCtaButtons: true, displayName: 'Feed Post (4:5)' },
  'feed-1x1': { id: 'feed-1x1', width: 1080, height: 1080, aspectRatio: '1:1', fps: 30, defaultShowCtaButtons: false, displayName: 'Feed Square (1:1)' },
  'long-16x9': { id: 'long-16x9', width: 1920, height: 1080, aspectRatio: '16:9', fps: 30, defaultShowCtaButtons: false, displayName: 'YouTube Video (16:9)' },
};

/**
 * Shorts Repurpose Layouts
 */
export const SHORTS_REPURPOSE_LAYOUTS: Record<ShortsRepurposeLayout, {
  id: ShortsRepurposeLayout;
  displayName: string;
  description: string;
}> = {
  blur: { id: 'blur', displayName: 'Blur Backdrop', description: 'Full-bleed boxblur=28:3 backdrop with centered 16:9 foreground' },
  crop: { id: 'crop', displayName: 'Center Crop', description: 'Center-cropped 9:16 scale-to-fill' },
  stacked: { id: 'stacked', displayName: 'Stacked Split', description: 'Blurred backdrop with 56% height (1075px) video stacked at y=250px' },
};

/**
 * Mode Categories
 */
export const MODE_CATEGORIES: Record<ModeCategory, { id: ModeCategory; displayName: string }> = {
  agent_tube: { id: 'agent_tube', displayName: 'AgentTube (Long-form)' },
  quiz_video: { id: 'quiz_video', displayName: 'GK Quiz Videos' },
  social_reels_feed: { id: 'social_reels_feed', displayName: 'Social Reels/Feed' },
  repurpose: { id: 'repurpose', displayName: 'Repurpose' },
};

/**
 * Get modes by category
 */
export function getModesByCategory(category: ModeCategory): VideoMode[] {
  return Object.entries(VIDEO_MODES)
    .filter(([, mode]) => mode.category === category)
    .map(([id]) => id as VideoMode);
}

/**
 * Get mode config
 */
export function getModeConfig(mode: VideoMode) {
  return VIDEO_MODES[mode];
}

/**
 * Get compatible profiles for a mode
 */
export function getCompatibleProfiles(mode: VideoMode): OutputProfile[] {
  return VIDEO_MODES[mode]?.supportedProfiles || ['shorts-9x16'];
}

/**
 * Get default theme for mode
 */
export function getDefaultThemeForMode(mode: VideoMode): VisualTheme {
  return VIDEO_MODES[mode]?.defaultTheme || 'bright-mcq';
}

/**
 * Get default profile for mode
 */
export function getDefaultProfileForMode(mode: VideoMode): OutputProfile {
  return VIDEO_MODES[mode]?.defaultProfile || 'shorts-9x16';
}

/**
 * Get default question count for mode
 */
export function getDefaultQuestionCount(mode: VideoMode, length: VideoLength): number {
  const modeConfig = VIDEO_MODES[mode];
  if (modeConfig?.defaultQuestionCount != null) {
    return Math.max(20, modeConfig.defaultQuestionCount);
  }

  const lengthConfig = VIDEO_LENGTHS[length];
  return Math.max(20, lengthConfig?.defaultLongQuestionCount || 20);
}

/**
 * Get all mode IDs
 */
export const MODE_IDS: VideoMode[] = Object.keys(VIDEO_MODES) as VideoMode[];