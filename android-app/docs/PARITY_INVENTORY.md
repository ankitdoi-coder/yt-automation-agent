# ExamIQ Studio — Feature, Mode, Profile, Theme & Asset Parity Inventory

This inventory maps **100% of video generation features, modes, aspect profiles, visual themes, AI/TTS/media providers, publishing flows, and offline media assets** in `d:\youtube-automation-agent` (both the AgentTube/Lumen pipeline and the GK Quiz Shorts / Facebook & Instagram Reels pipelines) to their implementations in `d:\youtube-automation-agent\android-app`.

---

## 1. Master 29-Feature Parity Table (`PROJECT.md` #1–#29)

| # | Feature | Source JS Path(s) & Lines | Android Package / Class | Milestone | M1 Status |
|---|---|---|---|---|---|
| 1 | AgentTube Video Modes (`tutorial`, `explainer`, `list`, `review`, `story` + tones & lengths) | `index.js:481-508, 579-587`; `agents/script-writer-agent.js:27-60` | `core/model/CatalogModels.kt` (`VideoMode`, `VideoTone`, `VideoLength`), `ModeCatalog.kt` | M1, M2, M3, M5 | M1 Complete (Catalog + Specs) |
| 2 | GK Quiz Video Modes (`quiz`, `quiz_visuals`, `quiz_short`, `quiz_short_no_image`, `standalone_10_7s`) | `index.js:481-496, 1764-1792`; `agents/production-management-agent.js:418-518`; `build-quiz-pipeline.js:158-186` | `core/model/CatalogModels.kt` (`VideoMode`), `ModeCatalog.kt` | M1, M2, M3, M5 | M1 Complete (Catalog + Specs) |
| 3 | Facebook & IG Reels/Feed Modes (`fb_single_q_reel`, `fb_multi_q_reel`, `fb_feed_carousel`) | `facebook/fb-runner.js:90-105`; `facebook/video-maker.js:358-765`; `facebook/ai-quiz-image-generator.js:37-67` | `core/model/CatalogModels.kt` (`VideoMode`), `ModeCatalog.kt` | M1, M3, M5 | M1 Complete (Catalog + Specs) |
| 4 | Shorts Repurposing (`blur`, `crop`, `stacked`, 1–5 clips `20–60s` + burned `.srt`) | `utils/shorts-repurposing-service.js:6, 37-126, 208-245` | `core/model/CatalogModels.kt` (`ShortsRepurposeLayout`, `VideoMode.SHORTS_REPURPOSE`), `ModeCatalog.kt` | M1, M3, M5 | M1 Complete (Catalog + Specs) |
| 5 | Output Aspect Profiles (5 profiles @ 30fps + `1280x720` thumbnail) | `quiz-renderer/profiles.js:3-50`; `agents/thumbnail-designer-agent.js:67, 706-726` | `core/model/CatalogModels.kt` (`OutputProfile`, `ThumbnailSpec`, `OutputConfiguration`) | M1, M3, M5 | M1 Complete (Catalog + Overrides) |
| 6 | Theme 1: `bright-mcq` | `quiz-renderer/templates/bright-mcq/bright.css:1-90`, `bright.html`, `quiz-renderer/index.js:270-373`, `brand.config.js` | `core/model/ThemeCatalog.kt` (`VisualTheme.BRIGHT_MCQ`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 7 | Theme 2: `globe` | `quiz-renderer/templates/base.css:1-843`, `quiz-question.html`, `quiz-answer.html`, `quiz-renderer/index.js:36-68` | `core/model/ThemeCatalog.kt` (`VisualTheme.GLOBE`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 8 | Theme 3: `premium` | `quiz-renderer/premium.js:1-408` | `core/model/ThemeCatalog.kt` (`VisualTheme.PREMIUM`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 9 | Theme 4: `quiz_card_luxury` | `templates/quiz-card.html:11-83`; `utils/ai-video-generator.js:2236-2428`; `config/growth.json:12` | `core/model/ThemeCatalog.kt` (`VisualTheme.QUIZ_CARD_LUXURY`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 10 | Theme 5: `short_quiz_visuals` | `utils/ai-video-generator.js:2014-2233, 3426-3484` | `core/model/ThemeCatalog.kt` (`VisualTheme.SHORT_QUIZ_VISUALS`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 11 | Theme 6: `long_quiz_classic` | `utils/ai-video-generator.js:1849-2011, 3332-3423` | `core/model/ThemeCatalog.kt` (`VisualTheme.LONG_QUIZ_CLASSIC`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 12 | Theme 7: `fb_legacy_white` | `facebook/video-maker.js:142-353` | `core/model/ThemeCatalog.kt` (`VisualTheme.FB_LEGACY_WHITE`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 13 | Theme 8: `fb_legacy_ai_feed` | `facebook/ai-quiz-image-generator.js:80-200` | `core/model/ThemeCatalog.kt` (`VisualTheme.FB_LEGACY_AI_FEED`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 14 | Themes 9 & 10: `standard_slideshow` & `youtube_thumbnail_quiz` | `utils/ai-video-generator.js:1694-1847, 2453-2497`; `agents/thumbnail-designer-agent.js:218-429` | `core/model/ThemeCatalog.kt` (`VisualTheme.STANDARD_SLIDESHOW`, `VisualTheme.YOUTUBE_THUMBNAIL_QUIZ`) | M1, M3, M5 | M1 Complete (ThemeSpec) |
| 15 | Offline Fonts & Media Assets | `assets/audio/*.wav`, `assets/channel_logo.png`, `quiz-renderer/assets/*.png`, `quiz-renderer/fonts/*.woff2` | `app/src/main/assets/{audio,images,fonts}/` | M1, M3 | M1 Complete (31 assets bundled) |
| 16 | Text Auto-Fit & Highlight Markup | `quiz-renderer/fit-text.js`, `bright-fit-text.js` | `core/util/TextFitter` (M3), `core/contracts/RenderingContracts.kt` (`SlideRenderer`) | M3 | Contract Ready |
| 17 | AI Text Providers (6) + Vault | `utils/ai-text-service.js`, `utils/ai-video-generator.js`, `config/vault*.json` | `core/contracts/AiTextService`, `core/model/AiTextProvider` | M2, M5 | Contract + Model Ready |
| 18 | Quiz Generation, Fact QA & Deduplication | `agents/script-writer-agent.js`, `utils/quiz-dedup.js` | `core/contracts/QuizGeneratorService`, `core/model/QuizAndProjectModels.kt` | M2, M5 | Contract + Model Ready |
| 19 | TTS Waterfall (8+2) & Narration | `utils/tts-service.js`, `utils/ai-video-generator.js` | `core/contracts/TtsService`, `core/model/TtsProvider` | M2, M5 | Contract + Model Ready |
| 20 | AI Image (5) & Video (6) Providers | `utils/image-service.js`, `utils/video-providers.js` | `core/contracts/ImageGenerationService`, `VideoClipService`, `core/model/AiAndTtsModels.kt` | M2, M5 | Contract + Model Ready |
| 21 | Audio Alignment, SFX, BGM & Loudness | `facebook/video-maker.js`, `utils/audio-aligner.js` | `core/contracts/AudioMixer`, `core/model/RenderingModels.kt` | M3 | Contract + Model Ready |
| 22 | On-Device MP4 Compose & Technical QA Gate | `utils/production-readiness-service.js`, `facebook/video-maker.js` | `core/contracts/VideoComposer`, `TechnicalQaGate`, `core/model/RenderingModels.kt` | M3 | Contract + Model Ready |
| 23 | Encrypted Credential Vault & Import | `.env.example`, `config/credentials.example.json` | `core/contracts/CredentialStore`, `SecretRedactor`, `core/model/CredentialKey` (37 keys) | M2, M5 | Contract + 37 Keys + Redactor Ready |
| 24 | Local Video Preview & Device Download | Android `MediaStore` + `Media3` ExoPlayer | `core/contracts/MediaExportService`, `core/model/ExportedMediaUri` | M3, M5 | Contract + FileProvider Ready |
| 25 | Direct YouTube OAuth & Publishing | `agents/youtube-uploader-agent.js`, `utils/youtube-oauth.js` | `core/contracts/SocialPublisher`, `OAuthSessionManager`, `SocialPlatform.YOUTUBE` | M4, M5 | Contract + OAuth Redirect Ready |
| 26 | Direct Facebook OAuth & Publishing | `facebook/fb-uploader.js`, `facebook/get-permanent-token.js` | `core/contracts/SocialPublisher`, `OAuthSessionManager`, `SocialPlatform.FACEBOOK` | M4, M5 | Contract + Model Ready |
| 27 | Direct Instagram OAuth & Publishing | `facebook/ig-uploader.js` | `core/contracts/SocialPublisher`, `OAuthSessionManager`, `SocialPlatform.INSTAGRAM` | M4, M5 | Contract + Model Ready |
| 28 | Optional Zernio, Telegram Delivery, Analytics/SEO/Scene Repair | `facebook/zernio-uploader.js`, `dashboard/`, `utils/telegram.js` | `core/contracts/SocialPublisher` (`ZERNIO`, `EXPORT_BUNDLE_TELEGRAM`), `ProjectRepository` | M2, M4, M5 | Contract + Model Ready |
| 29 | Clean Upgrade Architecture & APK Build | `android-app/` | `core/contracts/ExecutionModeProvider` (`LOCAL_SERVERLESS` / `REMOTE_SERVER`), `di/AppContainer.kt` | M1–M5 | M1 Complete (APK + Tests) |

---

## 2. Video Modes & Formats Matrix (19 `VideoMode` + 3 `ShortsRepurposeLayout` + 3 `VideoLength`)

| `VideoMode` | `id` | Category | Default Profile | Default Theme | AI Images | Narration | Duration / Pacing |
|---|---|---|---|---|---|---|---|
| `TUTORIAL` | `tutorial` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–720s (`moderate`) |
| `EXPLAINER` | `explainer` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–720s (`steady`) |
| `LIST` | `list` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–720s (`quick`) |
| `REVIEW` | `review` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 240–900s (`detailed`) |
| `STORY` | `story` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 180–1200s (`dynamic`) |
| `QUIZ` | `quiz` | `QUIZ_VIDEO` | `long-16x9` | `long_quiz_classic` | No | Yes | 360–900s (`20s/Q`) |
| `QUIZ_VISUALS` | `quiz_visuals` | `QUIZ_VIDEO` | `long-16x9` | `long_quiz_classic` | Yes | Yes | 360–900s (`20s/Q`) |
| `QUIZ_SHORT` | `quiz_short` | `QUIZ_VIDEO` | `shorts-9x16` | `short_quiz_visuals` | Yes | Yes | 45–75s (`5.5s/Q`) |
| `QUIZ_SHORT_NO_IMAGE` | `quiz_short_no_image` | `QUIZ_VIDEO` | `shorts-9x16` | `quiz_card_luxury` | No | Yes | 45–75s (`5.5s/Q`) |
| `EDUCATIONAL` | `educational` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–720s (`steady`) |
| `INFORMATIVE` | `informative` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–720s (`steady`) |
| `ENGAGING` | `engaging` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–600s (`quick`) |
| `PROFESSIONAL` | `professional` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 180–720s (`steady`) |
| `ETHEREAL` | `ethereal` | `AGENT_TUBE` | `long-16x9` | `standard_slideshow` | Yes | Yes | 120–600s (`dynamic`) |
| `STANDALONE_10_7S` | `standalone_10_7s` | `QUIZ_VIDEO` | `shorts-9x16` | `globe` | No | No | 32–65s (`10.7s/Q`) |
| `FB_SINGLE_Q_REEL` | `fb_single_q_reel` | `SOCIAL_REELS_FEED` | `reel-9x16` | `bright-mcq` | No | Yes | 15–35s (`3-segment`) |
| `FB_MULTI_Q_REEL` | `fb_multi_q_reel` | `SOCIAL_REELS_FEED` | `reel-9x16` | `bright-mcq` | No | Yes | 25–60s (`rapid-fire 58s`) |
| `FB_FEED_CAROUSEL` | `fb_feed_carousel` | `SOCIAL_REELS_FEED` | `feed-1x1` | `fb_legacy_ai_feed` | Yes | No | Static 2-slide / photo |
| `SHORTS_REPURPOSE` | `shorts_repurpose` | `REPURPOSE` | `shorts-9x16` | `standard_slideshow` | No | No | 20–60s (`blur`/`crop`/`stacked`) |

- **`VideoLength`**: `SHORT` (`2-4 minutes`, 20Q), `MEDIUM` (`8-12 minutes`, 50Q), `LONG` (`15-20 minutes`, 100Q).
- **`ShortsRepurposeLayout`**: `BLUR` (`blur`), `CROP` (`crop`), `STACKED` (`stacked`, 56% / 1075px height at `y=250px`).

---

## 3. Output Aspect Profiles & Thumbnail Matrix (`quiz-renderer/profiles.js`)

| `OutputProfile` | `id` | Dimensions | Aspect | FPS | `showCtaButtons` Default | `bright-mcq` Override |
|---|---|---|---|---|---|---|
| `SHORTS_9X16` | `shorts-9x16` | `1080x1920` | `9:16` | 30 | `true` | `scale=1.0, offsetY=0` |
| `REEL_9X16` | `reel-9x16` | `1080x1920` | `9:16` | 30 | `true` | `scale=1.0, offsetY=0` |
| `FEED_4X5` | `feed-4x5` | `1080x1350` | `4:5` | 30 | `true` | `scale=0.95, offsetY=-50, hideRing=true` |
| `FEED_1X1` | `feed-1x1` | `1080x1080` | `1:1` | 30 | `false` | `scale=0.72, offsetY=-30, hideRing=true` |
| `LONG_16X9` | `long-16x9` | `1920x1080` | `16:9` | 30 | `false` | N/A |
| `ThumbnailSpec` | `youtube-thumb` | `1280x720` | `16:9` | — | — | Max 2MB, JPEG q90 -> q80 fallback |

---

## 4. Visual Themes Matrix (`ThemeCatalog.kt`, 10 Themes)

| # | `VisualTheme` | `id` | Default Profile | Primary / Bg / Accent / Correct Hex | Font Families | Safe Zone (`T/B/L/R`) |
|---|---|---|---|---|---|---|
| 1 | `BRIGHT_MCQ` | `bright-mcq` | `shorts-9x16` | `#FF5BDB` / `#0B1F3A` / `#F5A623` / `#19F04D` | `NSD`, `Pop`, `NotoSansDevanagari`, `Poppins` | `80 / 150 / 55 / 73` |
| 2 | `GLOBE` | `globe` | `shorts-9x16` | `#FFE424` / `#001A45` / `#F0D21C` / `#B80B0D` | `Baloo 2`, `Mukta`, `Noto Sans Devanagari`, `Poppins` | `14 / 2 / 20 / 10` |
| 3 | `PREMIUM` | `premium` | `shorts-9x16` | `#FFD54A` / `#2A0F54` / `#FF4FA3` / `#22C55E` | `Mukta`, `Noto Devanagari`, `Noto Sans Devanagari` | `60 / 44 / 60 / 60` |
| 4 | `QUIZ_CARD_LUXURY` | `quiz_card_luxury` | `shorts-9x16` | `#E8B92F` / `#000000` / `#F6D56A` / `#2ECC71` | `Mukta`, `Noto Sans Devanagari`, `Playfair Display` | `270 / 650 / 80 / 80` |
| 5 | `SHORT_QUIZ_VISUALS` | `short_quiz_visuals` | `shorts-9x16` | `#DC2626` / `#091226` / `#FACC15` / `#16A34A` | `Noto Sans Devanagari`, `Poppins`, `Baloo 2` | `130 / 104 / 60 / 60` |
| 6 | `LONG_QUIZ_CLASSIC` | `long_quiz_classic` | `long-16x9` | `#E00000` / `#FFFFFF` / `#FFE600` / `#16A34A` | `Noto Sans Devanagari`, `Mukta`, `Poppins` | `36 / 28 / 100 / 100` |
| 7 | `FB_LEGACY_WHITE` | `fb_legacy_white` | `reel-9x16` | `#FFD800` / `#FFFFFF` / `#FF5376` / `#22C55E` | `Noto Sans Devanagari`, `Poppins`, `Mukta` | `220 / 385 / 60 / 60` |
| 8 | `FB_LEGACY_AI_FEED` | `fb_legacy_ai_feed` | `feed-1x1` | `#FACC15` / `#020617` / `#38BDF8` / `#10B981` | `Noto Sans Devanagari`, `Poppins` | `40 / 140 / 50 / 50` |
| 9 | `STANDARD_SLIDESHOW` | `standard_slideshow` | `long-16x9` | `#22D3EE` / `#0B1220` / `#F59E0B` / `#34D399` | `Noto Sans Devanagari`, `Poppins`, `Mukta` | `90 / 120 / 110 / 110` |
| 10 | `YOUTUBE_THUMBNAIL_QUIZ` | `youtube_thumbnail_quiz` | `long-16x9` | `#FFD700` / `#0B132B` / `#D32F2F` / `#00E676` | `Noto Sans Devanagari`, `Poppins`, `Baloo 2` | `14 / 26 / 50 / 50` |

---

## 5. AI Text, TTS, Image, Video & Publishing Providers (`CredentialKey`, 37 Keys)

| Domain | Providers | CredentialKey(s) |
|---|---|---|
| **AI Text (6)** | `GEMINI`, `OPENAI`, `OPENROUTER`, `KIMI`, `MIMO`, `GLM` | `GEMINI_API_KEY`, `OPENAI_API_KEY`, `OPENROUTER_API_KEY`, `KIMI_API_KEY`, `MIMO_API_KEY`, `GLM_API_KEY` |
| **TTS (8+2)** | `ELEVENLABS`, `AZURE_SPEECH`, `GEMINI_NATIVE_TTS`, `EDGE_TTS`, `GOOGLE_TRANSLATE_TTS`, `POLLINATIONS_TTS`, `OPENAI_TTS`, `OPENROUTER_FISH_TTS`, `FREETTS`, `ANDROID_TTS` | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, `POLLINATIONS_API_KEY`, `FREETTS_API_KEY` (+ shared Gemini/OpenAI/OpenRouter keys) |
| **AI Image (5)** | `OPENAI`, `HUGGINGFACE_FLUX`, `GEMINI_IMAGE`, `POLLINATIONS`, `AI_HORDE` | `HUGGINGFACE_API_KEY`, `AI_HORDE_API_KEY` (+ OpenAI/Gemini/Pollinations) |
| **AI Video (6)** | `SEEDANCE`, `MINIMAX_H3`, `GOOGLE_OMNI`, `KLING`, `WAN`, `SLIDESHOW` | `REPLICATE_API_TOKEN`, `MINIMAX_API_KEY`, `KLING_ACCESS_KEY`, `KLING_SECRET_KEY`, `DASHSCOPE_API_KEY` (+ Gemini) |
| **YouTube** | `SocialPlatform.YOUTUBE` (`youtube.googleapis.com`) | `YOUTUBE_OAUTH_CLIENT_ID`, `YOUTUBE_OAUTH_CLIENT_SECRET`, `YOUTUBE_OAUTH_ACCESS_TOKEN`, `YOUTUBE_OAUTH_REFRESH_TOKEN`, `YOUTUBE_OAUTH_EXPIRY_MS`, `YOUTUBE_DATA_API_KEY` |
| **Facebook** | `SocialPlatform.FACEBOOK` (`graph.facebook.com/v21.0`, `rupload.facebook.com/video-upload`) | `META_FB_APP_ID`, `META_FB_APP_SECRET`, `META_FB_PAGE_ID`, `META_FB_PAGE_ACCESS_TOKEN` |
| **Instagram** | `SocialPlatform.INSTAGRAM` (`rupload.facebook.com/ig-api-upload`) | `META_IG_BUSINESS_ACCOUNT_ID`, `META_IG_USER_ACCESS_TOKEN` |
| **Zernio & Delivery** | `SocialPlatform.ZERNIO`, `EXPORT_BUNDLE_TELEGRAM` | `ZERNIO_API_KEY`, `ZERNIO_FACEBOOK_ACCOUNT_ID`, `ZERNIO_INSTAGRAM_ACCOUNT_ID`, `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `NOTIFICATION_WEBHOOK_URL` |

---

## 6. Offline Bundled Assets (`app/src/main/assets/`)

- **Audio (`assets/audio/`, 4 WAVs)**: `correct_ding.wav`, `countdown_tick_tock.wav`, `quiz_suspense_bgm.wav`, `tick.wav` (copied from `d:\youtube-automation-agent\assets\audio\`).
- **Images (`assets/images/`, 9 PNGs)**: `badge-correct-answer.png`, `banner-gk-quiz.png`, `bg-globe-blue.png`, `btn-instagram.png`, `btn-subscribe.png`, `footer-bar.png`, `icon-bulb.png`, `logo-examiq.png` (from `quiz-renderer/assets/`) + `channel_logo.png` (from `assets/`).
- **Fonts (`assets/fonts/`, 18 `.ttf` converted from `quiz-renderer/fonts/*.woff2`)**:
  - `baloo-2-devanagari-{700,800}-normal.ttf`, `baloo-2-latin-{700,800}-normal.ttf`
  - `mukta-devanagari-{700,800}-normal.ttf`, `mukta-latin-{700,800}-normal.ttf`
  - `noto-sans-devanagari-devanagari-{700,800}-normal.ttf`, `noto-sans-devanagari-latin-{700,800}-normal.ttf`
  - `NotoSansDevanagari-{Bold,ExtraBold}.ttf`, `Poppins-{Bold,ExtraBold}.ttf`, `poppins-latin-{700,800}-normal.ttf`
