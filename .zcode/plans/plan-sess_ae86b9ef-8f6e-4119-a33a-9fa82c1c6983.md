# Android App Implementation Plan: ExamIQ Studio - Full YouTube Automation

## Context
Transform the existing **YouTube Automation Agent** (Node.js/Express + quiz-renderer) into a **fully offline-capable Android application** (Kotlin/Jetpack Compose) that includes ALL features, ALL 10 themes, secure API key storage, and direct publishing to YouTube/Facebook/Instagram.

The user wants:
- Complete video generation pipeline on-device (no server required initially)
- All 10 themes from ThemeCatalog.kt
- Secure in-app API key storage
- Direct download + publish to YouTube, Facebook, Instagram
- Future server-based upgrade path

## Current Assets Analysis

### ✅ Android App (Models Only - 8 files)
- `AiAndTtsModels.kt` - AI/TTS provider enums, request/response models
- `CatalogModels.kt` - VideoMode, VideoTone, VideoLength, OutputProfile, VisualTheme, ThemeSpec, ModeSpec
- `CredentialModels.kt` - 74 CredentialKey enums across 13 groups
- `PublishingModels.kt` - SocialPlatform, PrivacyStatus, PublishRequest/Receipt
- `QuizAndProjectModels.kt` - QuizQuestion, VideoProject, SceneItem, ProjectStatus
- `RenderingModels.kt` - SlideKind, BrandOverlayConfig, AudioMixConfig, VideoCompositionPlan
- `ThemeCatalog.kt` - **10 complete themes** with palettes, fonts, safe zones, overrides
- `ModeCatalog.kt` - 33 VideoMode variants across 4 categories

### ✅ Node.js Backend (Full Pipeline)
- `quiz-single-pass.js` - Single-pass Gemini quiz + voice script generation
- `quiz-narration.js` - 18-rule Hindi voice script formatting
- `quiz-renderer/index.js` - Playwright HTML→PNG (10 themes, 18 fonts, 8 assets)
- `ffmpeg.js` - Video composition, audio mixing, loudnorm
- `credential-manager.js` - Encrypted storage, OAuth flows
- `database/db.js` - SQLite schema (12 tables)

## Implementation Strategy: 4 Phases

### Phase 1: Core Rendering Engine (Weeks 1-2)
**Replace Playwright/HTML with Compose Canvas/Skia**

| Component | Source | Android Implementation |
|-----------|--------|------------------------|
| Theme Engine | `ThemeCatalog.kt` + `quiz-renderer` CSS | `ThemeEngine.kt` - Compose Canvas per theme |
| Fonts | 18 WOFF2 in `quiz-renderer/fonts/` | `FontManager.kt` - `Typeface` from assets |
| Assets | 8 PNG in `quiz-renderer/assets/` | Drawable resources (base64→XML) |
| Text Fitting | `fit-text.js` + `bright-fit-text.js` | `TextFitter.kt` - `TextMeasurer` + binary search |
| Slide Rendering | HTML templates → Canvas | `SlideRenderer.kt` - `PictureRecorder`→`Bitmap` |

**Key Files to Create:**
- `domain/render/ThemeEngine.kt` - Base theme renderer interface
- `domain/render/theme/impl/` - 10 theme implementations (BrightMcqTheme, GlobeTheme, PremiumTheme, QuizCardLuxuryTheme, ShortQuizVisualsTheme, LongQuizClassicTheme, FbLegacyWhiteTheme, FbLegacyAiFeedTheme, StandardSlideshowTheme, YouTubeThumbnailTheme)
- `domain/render/TextFitter.kt` - Port of fit-text.js logic
- `domain/render/FontManager.kt` - Load bundled WOFF2 fonts
- `domain/render/AssetManager.kt` - Access bundled PNG assets
- `domain/render/SlideRenderer.kt` - Main entry: `renderSlide(spec) -> Bitmap`
- `domain/render/FrameExtractor.kt` - Extract frames for FFmpeg

### Phase 2: AI, TTS & Quiz Generation (Weeks 2-3)
**Port Node.js services to Kotlin + OkHttp**

| Component | Source | Android Implementation |
|-----------|--------|------------------------|
| AI Text | `ai-text-service.js` (6 providers) | `AiTextService.kt` + 6 provider impls |
| TTS | 7 providers in Node.js | `TtsService.kt` + provider impls |
| Secure Storage | `credential-manager.js` | `SecureCredentialStore.kt` (EncryptedSharedPreferences + Keystore) |
| Quiz Gen | `quiz-single-pass.js` | `QuizGenerator.kt` (coroutines + Flow) |
| Voice Script | `quiz-narration.js` (18 rules) | `VoiceScriptFormatter.kt` |

**Key Files to Create:**
- `domain/ai/AiTextService.kt` - Interface + `GeminiProvider`, `OpenAiProvider`, `OpenRouterProvider`, `KimiProvider`, `MiMoProvider`, `GlmProvider`
- `domain/tts/TtsService.kt` - Interface + `ElevenLabsProvider`, `AzureTtsProvider`, `EdgeTtsProvider`, `GoogleTranslateTtsProvider`, `PollinationsTtsProvider`, `OpenAiTtsProvider`, `AndroidTtsProvider`
- `data/secure/SecureCredentialStore.kt` - AES-256 GCM + Keystore
- `domain/quiz/QuizGenerator.kt` - Single-pass generation
- `domain/quiz/VoiceScriptFormatter.kt` - 18-rule formatter
- `domain/quiz/model/` - Quiz data classes

### Phase 3: Video Pipeline (Weeks 3-4)
**FFmpeg composition on Android**

| Component | Source | Android Implementation |
|-----------|--------|------------------------|
| FFmpeg | `ffmpeg.js` | `ffmpeg-kit-full` (6.0-2) wrapper |
| Audio Envelope | `quiz-single-pass.js` | `AudioAligner.kt` + `SilenceDetector.kt` |
| DP Alignment | `alignQuizSegments` | `DpAligner.kt` (port of dynamic programming) |
| Video Assembly | `ffmpeg.js` concat | `VideoComposer.kt` |
| Loudness | `loudnorm` filter | `AudioNormalizer.kt` |
| QA Checks | `TechnicalQaReport` | `TechnicalQa.kt` |

**Key Files to Create:**
- `domain/video/FfmpegWrapper.kt` - Kotlin coroutines wrapper
- `domain/video/AudioAligner.kt` - Port of `computeAudioEnvelopeFromPcm` + `bestAlignQuizSegments`
- `domain/video/SilenceDetector.kt` - Port of `detectSilences`
- `domain/video/DpAligner.kt` - Port of `alignQuizSegments` (dynamic programming)
- `domain/video/VideoComposer.kt` - Frames + Audio → MP4
- `domain/video/AudioNormalizer.kt` - FFmpeg loudnorm -14 LUFS
- `domain/video/TechnicalQa.kt` - Resolution, duration, silence, LUFS, moov checks

### Phase 4: Publishing & Complete UI (Weeks 4-5)
**Direct platform publishing + full Compose app**

| Component | Source | Android Implementation |
|-----------|--------|------------------------|
| YouTube | Google APIs + OAuth2 | `YouTubePublisher.kt` |
| Facebook/IG | Meta Graph API | `MetaPublisher.kt` |
| Zernio | REST client | `ZernioPublisher.kt` |
| Database | `database/db.js` | Room: 12 entities + DAOs |
| UI | New | 11 Compose screens + ViewModels |

**Key Files to Create:**
- `domain/publish/YouTubePublisher.kt` - google-api-client-android + OAuth2
- `domain/publish/MetaPublisher.kt` - OkHttp + Graph API
- `domain/publish/ZernioPublisher.kt` - OkHttp REST
- `domain/publish/PublishOrchestrator.kt` - Multi-platform coordination
- `data/database/` - Room: `AppDatabase.kt`, entities, DAOs
- `presentation/screen/` - Dashboard, ProjectBuilder, QuizReview, VoiceScriptPreview, SlidePreview, RenderProgress, TechnicalQa, PublishScreen, History, Credentials, Settings
- `presentation/viewmodel/` - Corresponding ViewModels
- `presentation/navigation/AppNavHost.kt` - Navigation graph
- `ExamIqApp.kt` - Application class with DI

## Dependencies to Add (app/build.gradle.kts)
```kotlin
// FFmpeg
implementation("com.arthenica:ffmpeg-kit-full:6.0-2")

// Google APIs for YouTube
implementation("com.google.api-client:google-api-client-android:1.34.1")
implementation("com.google.apis:google-api-services-youtube:v3-rev20240615-2.0.0")

// Biometric
implementation("androidx.biometric:biometric:1.2.0-alpha04")

// Coil for images
implementation("io.coil-kt:coil-compose:2.6.0")

// KSP for Room (already in root)
ksp("androidx.room:room-compiler:2.6.1")
```

## Architecture
```
ExamIQ Studio (Android)
├── UI Layer (Compose) - 11 screens
├── Domain Layer (Coroutines/Flow)
│   ├── QuizGenerator, VoiceScriptFormatter
│   ├── SlideRenderer, ThemeEngine (10 themes)
│   ├── VideoComposer, AudioAligner, TechnicalQa
│   ├── AiTextService (6 providers), TtsService (7 providers)
│   ├── YouTubePublisher, MetaPublisher, ZernioPublisher
├── Data Layer
│   ├── Room Database (12 tables)
│   ├── EncryptedSharedPreferences (API keys)
│   ├── MediaStore/Scoped Storage (videos)
│   └── Bundled Resources (fonts, assets)
└── Native Layer
    ├── FFmpeg-Kit, Skia/Canvas, ExoPlayer
```

## Verification Plan
1. **Unit Tests**: Each domain component (QuizGenerator, VoiceScriptFormatter, TextFitter, AudioAligner, DpAligner)
2. **Integration Test**: Full pipeline - topic → quiz → voice script → slides → video → QA pass
3. **Device Test**: Render all 10 themes at 1080x1920, verify visual parity with Node.js output
4. **Publish Test**: Upload to YouTube (unlisted), Facebook, Instagram - verify metadata
5. **Performance**: Video generation < 60s for 10-question quiz on mid-range device

## Key Questions for Clarification

1. **FFmpeg License**: `ffmpeg-kit-full` is GPL. App must be open source or use LGPL `ffmpeg-kit`. Preference?
2. **AI Provider Priority**: Start with Gemini only (free tier), or all 6 from day 1?
3. **TTS Priority**: Android built-in TTS (free, offline) first, then cloud providers?
4. **minSdk**: Keep 26 (Android 8.0) or raise to 28/30 for better APIs?
5. **Biometric Lock**: Required for credential screen access?
6. **Export/Import**: Encrypted backup/restore of projects + credentials?

## Next Step
Upon approval, begin Phase 1: Gradle deps → SecureCredentialStore → ThemeEngine → 10 theme implementations → SlideRenderer → TextFitter → FontManager