/**
 * Type definitions for ExamIQ Studio Mobile
 * Ported from Kotlin models
 */

// ==================== Enums ====================

export type VisualTheme =
  | 'bright-mcq'
  | 'globe'
  | 'premium'
  | 'quiz_card_luxury'
  | 'short_quiz_visuals'
  | 'long_quiz_classic'
  | 'fb_legacy_white'
  | 'fb_legacy_ai_feed'
  | 'standard_slideshow'
  | 'youtube_thumbnail_quiz';

export type OutputProfile =
  | 'shorts-9x16'
  | 'reel-9x16'
  | 'feed-4x5'
  | 'feed-1x1'
  | 'long-16x9';

export type VideoMode =
  // AgentTube
  | 'tutorial'
  | 'explainer'
  | 'list'
  | 'review'
  | 'story'
  // Quiz Video
  | 'quiz'
  | 'quiz_visuals'
  | 'quiz_short'
  | 'quiz_short_no_image'
  // Visual/Tone styles
  | 'educational'
  | 'informative'
  | 'engaging'
  | 'professional'
  | 'ethereal'
  // Social/Repurpose
  | 'standalone_10_7s'
  | 'fb_single_q_reel'
  | 'fb_multi_q_reel'
  | 'fb_feed_carousel'
  | 'shorts_repurpose';

export type ModeCategory = 'agent_tube' | 'quiz_video' | 'social_reels_feed' | 'repurpose';

export type VideoTone =
  | 'educational'
  | 'informative'
  | 'engaging'
  | 'analytical'
  | 'narrative'
  | 'energetic'
  | 'professional'
  | 'ethereal';

export type VideoLength = 'short' | 'medium' | 'long';

export type ShortsRepurposeLayout = 'blur' | 'crop' | 'stacked';

export type SlideKind =
  | 'hook_title'
  | 'quiz_question'
  | 'quiz_timer'
  | 'quiz_answer'
  | 'quiz_comment_challenge'
  | 'standard_scene'
  | 'cta_outro'
  | 'thumbnail';

export type ProjectStatus =
  | 'draft'
  | 'generating'
  | 'needs_review'
  | 'approved'
  | 'scheduled'
  | 'published'
  | 'failed';

export type ProjectWorkflow = 'full_ai' | 'semi';

export interface SemiProjectState {
  qvm?: Record<string, any>;
  qvz?: Record<string, any>;
}

export type SocialPlatform = 'youtube' | 'facebook' | 'instagram' | 'zernio' | 'export_bundle_telegram';

export type PrivacyStatus = 'public' | 'private' | 'unlisted' | 'scheduled' | 'draft';

export type AiTextProvider = 'gemini' | 'openai' | 'openrouter' | 'kimi' | 'mimo' | 'glm';

export type TtsProvider =
  | 'elevenlabs'
  | 'azure_speech'
  | 'gemini_native_tts'
  | 'edge_tts'
  | 'google_translate_tts'
  | 'pollinations_tts'
  | 'openai_tts'
  | 'android_tts';

export type ImageGenProvider = 'openai' | 'huggingface_flux' | 'gemini_image' | 'pollinations' | 'ai_horde';

export type VideoGenProvider = 'seedance' | 'minimax_h3' | 'google_omni' | 'kling' | 'wan' | 'slideshow';

export type CredentialGroup =
  | 'ai_text'
  | 'tts'
  | 'ai_image'
  | 'ai_video'
  | 'youtube'
  | 'meta_facebook'
  | 'meta_instagram'
  | 'zernio'
  | 'delivery_webhook';

export type ProgressBarMode = 'static' | 'timer' | 'off';

export type ImportFormat =
  | 'credentials_json'
  | 'tokens_json'
  | 'google_oauth_client_json'
  | 'dotenv'
  | 'auto_detect';

export type QuizLanguageCode = 'hi' | 'en' | 'hi-en';
export type QuizDifficulty = 'easy' | 'medium' | 'hard';

// ==================== Core Data Types ====================

export interface ThemePalette {
  primaryHex: string;
  backgroundHex: string;
  backgroundGradientHex: string[];
  accentHex: string;
  cardHex: string;
  textHex: string;
  highlightHex: string;
  correctHex: string;
  footerHex: string;
}

export interface ThemeTypographyBounds {
  questionMinPx: number;
  questionMaxPx: number;
  optionMinPx: number;
  optionMaxPx: number;
  titleMaxPx: number;
  explanationMaxPx: number;
}

export interface SafeZoneInsets {
  topPx: number;
  bottomPx: number;
  leftPx: number;
  rightPx: number;
}

export interface ProfileTransformOverride {
  scale: number;
  offsetYPx: number;
  showCtaButtons?: boolean | null;
  hideDecorativeRing?: boolean;
}

export interface ThemeSpec {
  theme: VisualTheme;
  id: string;
  displayName: string;
  supportedProfiles: OutputProfile[];
  defaultProfile: OutputProfile;
  palette: ThemePalette;
  fontFamilies: string[];
  typographyBounds: ThemeTypographyBounds;
  safeZone: SafeZoneInsets;
  profileOverrides: Partial<Record<OutputProfile, ProfileTransformOverride>>;
  defaults: Record<string, string>;
}

export interface BrandOverlayConfig {
  channelName: string;
  showSubscribedPill: boolean;
  subscribedText: string;
  progressMode: ProgressBarMode;
  timerSeconds: number;
  showExplanation: boolean;
  showCtaButtons: boolean;
}

export interface SlideRenderSpec {
  theme: VisualTheme;
  profile: OutputProfile;
  slideKind: SlideKind;
  titleText: string;
  partLabel?: string;
  seriesLabel?: string;
  questionNumber: number;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanationText?: string;
  visualImageFile?: string; // base64 or URI
  backgroundImageFile?: string; // base64 or URI
  brand: BrandOverlayConfig;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
  category: string;
  difficulty: 'easy' | 'medium' | 'hard';
  source: string;
  visualPrompt?: string;
  isCommentChallenge: boolean;
}

export interface QuizGenerationRequest {
  topic: string;
  category: string;
  questionCount: number;
  languageCode: string;
  difficulty?: QuizDifficulty;
  includeVisualPrompts: boolean;
  commentChallengeLast: boolean;
  verifyWithSecondPass: boolean;
}

export interface FactQaReport {
  passed: boolean;
  verifiedCount: number;
  repairedCount: number;
  minConfidence: number;
  issues: string[];
}

export interface VerifiedQuizResult {
  questions: QuizQuestion[];
  voiceScript: string;
  modelUsed: string;
  factQa: FactQaReport;
  deduplicatedOutCount: number;
}

export interface VideoProject {
  id: string;
  ownerKey?: string;
  title: string;
  topic: string;
  mode: VideoMode;
  tone: VideoTone;
  length: VideoLength;
  theme: VisualTheme;
  outputProfile: OutputProfile;
  status: ProjectStatus;
  languageCode?: QuizLanguageCode;
  category?: string;
  difficulty?: QuizDifficulty;
  questions: QuizQuestion[];
  scenes: SceneItem[];
  outputMp4Path?: string;
  thumbnailPath?: string;
  srtPath?: string;
  createdAtEpochMs: number;
  updatedAtEpochMs: number;
  voiceScript?: string;
  introText?: string;
  commentChallengeLast: boolean;
  targetDurationSec?: number;
  actualDurationSec?: number;
  totalQuestions: number;
  metadataJson?: string;
  workflow?: ProjectWorkflow;
  semiState?: SemiProjectState;
}

export interface SceneItem {
  id: string;
  index: number;
  label: string;
  narrationText: string;
  visualPrompt?: string;
  imageFilePath?: string;
  videoClipFilePath?: string;
  slidePngFilePath?: string;
  durationMs: number;
  locked: boolean;
}

export interface AiTextRequest {
  prompt: string;
  systemInstruction?: string;
  preferredProvider?: AiTextProvider;
  modelOverride?: string;
  maxTokens: number;
  temperature?: number;
  jsonMode: boolean;
}

export interface AiTextResponse {
  text: string;
  provider: AiTextProvider;
  model: string;
  promptTokens: number;
  completionTokens: number;
}

export interface TtsRequest {
  text: string;
  languageCode: string;
  voiceId?: string;
  speakingRate: number;
  preferredProvider?: TtsProvider;
  stickySessionId?: string;
}

export interface TtsAudioResult {
  wavFileUri: string; // file:// URI
  providerUsed: TtsProvider;
  voiceUsed: string;
  durationMs: number;
  sampleRateHz: number;
}

export interface ImageGenRequest {
  prompt: string;
  width: number;
  height: number;
  styleHint?: string;
  preferredProvider?: ImageGenProvider;
}

export interface VideoClipRequest {
  prompt: string;
  durationSeconds: number;
  aspectRatio: string;
  resolution: string;
  firstFrame?: string; // base64
  lastFrame?: string; // base64
  generateAudio: boolean;
  preferredProvider?: VideoGenProvider;
}

export interface VideoClipResult {
  mp4FileUri: string;
  providerUsed: VideoGenProvider;
  modelUsed: string;
  durationMs: number;
}

export interface PrerequisiteCheckResult {
  ready: boolean;
  platform: SocialPlatform;
  missingItems: string[];
  warnings?: string[];
}

export interface PublishRequest {
  platform: SocialPlatform;
  mp4FileUri: string;
  carouselImages: string[];
  thumbnailFileUri?: string;
  captionFileUri?: string;
  title: string;
  descriptionOrCaption: string;
  tags: string[];
  categoryId: string;
  languageCode: string;
  privacyStatus: PrivacyStatus;
  scheduledPublishAtIso?: string;
  isShortOrReel: boolean;
  shareToFeed: boolean;
  containsSyntheticMedia: boolean;
  postEngagementComment: boolean;
  techQaPassed: boolean;
  factQaPassed: boolean;
}

export interface PublishReceipt {
  platform: SocialPlatform;
  remoteId: string;
  remoteUrl?: string;
  privacyObserved?: string;
  commentPostedId?: string;
  warnings?: string[];
  publishedAtEpochMs: number;
}

export interface OAuthLaunchSpec {
  platform: SocialPlatform;
  authorizationUrl: string;
  redirectUri: string;
  state: string;
  codeVerifier?: string;
  scopes: string[];
}

export interface OAuthConnectionStatus {
  platform: SocialPlatform;
  connected: boolean;
  accountDisplayName?: string;
  grantedScopes: string[];
  expiresAtEpochMs?: number;
}

// ==================== Rendering Types ====================

export interface RenderJob {
  id: string;
  projectId: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number; // 0-1
  currentStep: string;
  currentStepIndex: number;
  errorMessage?: string;
  outputFileUri?: string;
  qaReport?: TechnicalQaReport;
  startedAt: number;
  completedAt?: number;
}

export interface SlideRenderResult {
  id?: string;
  slideKind: SlideKind;
  questionNumber: number;
  width: number;
  height: number;
  bitmapBase64: string; // PNG base64
  theme: VisualTheme;
}

export interface FrameSequenceItem {
  frameBase64: string;
  durationSec: number;
  slideKind: SlideKind;
  questionNumber: number;
}

export interface AlignmentResult {
  segments: SegmentTiming[];
  introEndSec: number;
  success: boolean;
  threshold: number;
  badCount: number;
}

export interface SegmentTiming {
  qs: number;
  qe: number;
  answerEnd: number;
  answerIndex: number;
}

export interface AudioEnvelope {
  envelope: number[];
  durationSec: number;
  sampleRate: number;
}

export interface SilenceInterval {
  startSec: number;
  endSec: number;
}

export interface TechnicalQaReport {
  passed: boolean;
  width: number;
  height: number;
  durationMs: number;
  maxSilenceGapMs: number;
  measuredLufs: number;
  audioPresent: boolean;
  moovBeforeMdat: boolean;
  qaFrames: string[]; // base64 PNGs
  failures: string[];
}

export interface CompositionConfig {
  enableBgm: boolean;
  bgmVolume: number;
  enableTickTock: boolean;
  tickVolume: number;
  enableDing: boolean;
  dingVolume: number;
  targetLufs: number;
  targetSpeed?: number;
  maxSpeed: number;
}

// ==================== Storage Types ====================

export interface CredentialKey {
  envName: string;
  group: CredentialGroup;
  displayName: string;
  isSensitive: boolean;
  envAliases?: string[];
}

export interface CredentialItem {
  key: string;
  value: string;
  group: CredentialGroup;
  isSensitive: boolean;
  updatedAt: number;
}

export interface ExperimentEntity {
  id: string;
  name: string;
  hypothesis: string;
  variantAJson: string;
  variantBJson: string;
  status: 'running' | 'completed' | 'stopped';
  startDate: number;
  endDate?: number;
  resultsJson?: string;
  decision?: 'keep_a' | 'keep_b' | 'needs_more_data';
  createdAt: number;
}

export interface AnalyticsEntity {
  id: string;
  date: string; // YYYY-MM-DD
  metricName: string;
  metricValue: number;
  platform?: string;
  projectId?: string;
  metadataJson?: string;
  createdAt: number;
}

export interface ChannelEntity {
  id: string;
  name: string;
  description: string;
  defaultCategoryId: string;
  defaultPrivacy: string;
  websiteUrl?: string;
  businessEmail?: string;
  competitorChannelsJson?: string;
  targetAudience?: string;
  postingFrequency: string;
  preferredPostTime: string;
  updatedAt: number;
}

// ==================== UI State Types ====================

export interface DashboardState {
  projects: VideoProject[];
  filter: ProjectStatus | null;
  isLoading: boolean;
}

export interface ProjectBuilderState {
  selectedMode: VideoMode;
  selectedTheme: VisualTheme;
  selectedProfile: OutputProfile;
  selectedLength: VideoLength;
  topic: string;
  questionCount: number;
  isGenerating: boolean;
  error: string | null;
}

export interface QuizReviewState {
  questions: QuizQuestion[];
  isLoading: boolean;
  error: string | null;
}

export interface VoiceScriptState {
  script: string;
  isPlaying: boolean;
  isLoading: boolean;
}

export interface SlidePreviewState {
  slides: SlideRenderResult[];
  isRendering: boolean;
  error: string | null;
}

export interface RenderProgressState {
  progress: number;
  currentStep: string;
  currentStepIndex: number;
  isComplete: boolean;
  isError: boolean;
  errorMessage: string | null;
  outputFileUri: string | null;
}

export interface TechnicalQaState {
  isRunning: boolean;
  report: TechnicalQaReport | null;
  error: string | null;
}

export interface PublishState {
  title: string;
  description: string;
  tags: string[];
  privacyStatus: PrivacyStatus;
  postEngagementComment: boolean;
  selectedPlatforms: SocialPlatform[];
  isPublishing: boolean;
  results: PublishReceipt[];
  error: string | null;
}

export interface HistoryState {
  projects: VideoProject[];
  isLoading: boolean;
}

export interface CredentialsState {
  credentials: Record<string, string>;
  validationResults: Record<string, boolean | null>;
  showValues: Record<string, boolean>;
  expandedGroups: CredentialGroup[];
  showImportDialog: boolean;
}

export interface SettingsState {
  biometricLock: boolean;
  autoSave: boolean;
  highQualityRender: boolean;
  showImportDialog: boolean;
}

export interface ThemePreviewState {
  themes: VisualTheme[];
  selectedTheme: VisualTheme | null;
  selectedProfile: OutputProfile;
}

// ==================== Navigation Types ====================

export type RootStackParamList = {
  '(tabs)': undefined;
  'builder/topic': { projectId?: string } | undefined;
  'builder/mode': { projectId?: string } | undefined;
  'builder/theme': { projectId?: string } | undefined;
  'builder/review': { projectId: string } | undefined;
  'builder/script': { projectId: string } | undefined;
  'builder/preview': { projectId: string } | undefined;
  'builder/render': { projectId: string } | undefined;
  'builder/qa': { projectId: string } | undefined;
  'builder/publish': { projectId: string } | undefined;
  'settings/credentials': undefined;
  'settings/general': undefined;
  'theme-preview': { themeId?: string } | undefined;
  'history': undefined;
};

export type TabParamList = {
  dashboard: undefined;
  builder: undefined;
  history: undefined;
  settings: undefined;
};

// ==================== API Response Types ====================

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
}

export interface YouTubeVideoResponse {
  id: string;
  snippet: {
    title: string;
    description: string;
    publishedAt: string;
    thumbnails: Record<string, { url: string; width: number; height: number }>;
  };
  status: {
    privacyStatus: string;
    uploadStatus: string;
  };
}

export interface MetaPostResponse {
  id: string;
  post_url?: string;
}

export interface ZernioResponse {
  upload_id?: string;
  post_id?: string;
  error?: string;
}

// ==================== Utility Types ====================

export type ColorScheme = 'light' | 'dark';

export type DeepPartial<T> = {
  [P in keyof T]?: T[P] extends object ? DeepPartial<T[P]> : T[P];
};

export type Optional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

export type RequiredFields<T, K extends keyof T> = T & Required<Pick<T, K>>;

export type Nullable<T> = T | null;

export type AsyncState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
};

// ==================== Constants ====================

export const LETTERS = ['A', 'B', 'C', 'D'] as const;

export const HINDI_UNITS = [
  'शून्य', 'एक', 'दो', 'तीन', 'चार', 'पाँच', 'छह', 'सात', 'आठ', 'नौ',
  'दस', 'ग्यारह', 'बारह', 'तेरह', 'चौदह', 'पंद्रह', 'सोलह', 'सत्रह', 'अठारह', 'उन्नीस',
  'बीस', 'इक्कीस', 'बाईस', 'तेईस', 'चौबीस', 'पच्चीस', 'छब्बीस', 'सत्ताईस', 'अट्ठाईस', 'उनतीस',
  'तीस', 'इकतीस', 'बत्तीस', 'तैंतीस', 'चौंतीस', 'पैंतीस', 'छत्तीस', 'सैंतीस', 'अड़तीस', 'उनतालीस',
  'चालीस', 'इकतालीस', 'बयालीस', 'तैंतालीस', 'चवालीस', 'पैंतालीस', 'छियालीस', 'सैंतालीस', 'अड़तालीस', 'उनचास',
  'पचास', 'इक्यावन', 'बावन', 'तिरेपन', 'चौवन', 'पचपन', 'छप्पन', 'सत्तावन', 'अट्ठावन', 'उनसठ',
  'साठ', 'इकसठ', 'बासठ', 'तिरेसठ', 'चौंसठ', 'पैंसठ', 'छियासठ', 'सरसठ', 'अड़सठ', 'उनहत्तर',
  'सत्तर', 'इकहत्तर', 'बहत्तर', 'तिहत्तर', 'चौहत्तर', 'पचहत्तर', 'छिहत्तर', 'सतहत्तर', 'अठहत्तर', 'उनासी',
  'अस्सी', 'इक्यासी', 'बयासी', 'तिरासी', 'चौरासी', 'पचासी', 'छियासी', 'सत्तासी', 'अट्ठासी', 'नवासी',
  'नब्बे', 'इक्यानवे', 'बानवे', 'तिरानवे', 'चौरानवे', 'पंचानवे', 'छियानवे', 'सत्तानवे', 'अट्ठानवे', 'निन्यानवे',
] as const;

export const PROFILE_FIT_BOUNDS: Record<OutputProfile, {
  question: { max: number; min: number; minHard: number; maxLines: number };
  option: { max: number; min: number; minWrap: number };
  answer: { max: number; min: number };
  explanation: { max: number; min: number };
}> = {
  'reel-9x16': {
    question: { max: 80, min: 52, minHard: 34, maxLines: 3 },
    option: { max: 60, min: 40, minWrap: 28 },
    answer: { max: 116, min: 34 },
    explanation: { max: 58, min: 36 },
  },
  'shorts-9x16': {
    question: { max: 80, min: 52, minHard: 34, maxLines: 3 },
    option: { max: 60, min: 40, minWrap: 28 },
    answer: { max: 116, min: 34 },
    explanation: { max: 58, min: 36 },
  },
  'feed-4x5': {
    question: { max: 54, min: 38, minHard: 26, maxLines: 3 },
    option: { max: 46, min: 32, minWrap: 22 },
    answer: { max: 82, min: 28 },
    explanation: { max: 42, min: 26 },
  },
  'feed-1x1': {
    question: { max: 46, min: 30, minHard: 22, maxLines: 3 },
    option: { max: 40, min: 28, minWrap: 20 },
    answer: { max: 72, min: 24 },
    explanation: { max: 38, min: 24 },
  },
  'long-16x9': {
    question: { max: 96, min: 40, minHard: 32, maxLines: 4 },
    option: { max: 46, min: 36, minWrap: 28 },
    answer: { max: 120, min: 36 },
    explanation: { max: 48, min: 30 },
  },
};