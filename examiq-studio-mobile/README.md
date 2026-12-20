# ExamIQ Studio Mobile

React Native/Expo app for generating GK quiz videos with all 10 themes, AI-powered content generation, and direct publishing to YouTube, Facebook, and Instagram.

## Features

- **10 Visual Themes**: Bright MCQ, Globe, Premium, Quiz Card Luxury, Short Quiz Visuals, Long Quiz Classic, FB Legacy White, FB Legacy AI Feed, Standard Slideshow, YouTube Thumbnail Quiz
- **AI-Powered Generation**: 6 AI providers (Gemini, OpenAI, OpenRouter, Kimi, MiMo, GLM) for quiz generation
- **Text-to-Speech**: 7 TTS providers (ElevenLabs, Azure, Edge, Google Translate, Pollinations, OpenAI, Android TTS)
- **Video Pipeline**: FFmpeg.wasm for client-side video composition with audio alignment
- **Multi-Platform Publishing**: Direct upload to YouTube, Facebook Reels, Instagram Reels/Feed
- **Secure Credentials**: Encrypted storage with SecureStore + SQLite
- **100% Offline-Capable**: No server required for core features

## Tech Stack

- **Framework**: React Native with Expo Router
- **Language**: TypeScript
- **State Management**: Zustand + React Context
- **Database**: Expo SQLite + SecureStore
- **Video**: FFmpeg.wasm (@ffmpeg/ffmpeg)
- **Graphics**: react-native-skia
- **Navigation**: Expo Router (file-based)
- **Styling**: StyleSheet + Theme Context

## Project Structure

```
examiq-studio-mobile/
├── app/                          # Expo Router screens
│   ├── _layout.tsx              # Root layout with providers
│   ├── (tabs)/                  # Tab navigation
│   │   ├── _layout.tsx          # Tab layout
│   │   ├── dashboard.tsx        # Project dashboard
│   │   ├── builder.tsx          # Project builder entry
│   │   ├── history.tsx          # Project history
│   │   └── settings.tsx         # Settings screen
│   ├── builder/                 # Video creation flow
│   │   ├── topic.tsx            # Topic selection
│   │   ├── mode.tsx             # Video mode selection
│   │   ├── theme.tsx            # Theme selection
│   │   ├── review.tsx           # Question review
│   │   ├── script.tsx           # Voice script preview
│   │   ├── preview.tsx          # Slide preview
│   │   ├── render.tsx           # Video rendering
│   │   ├── qa.tsx               # Technical QA
│   │   └── publish.tsx          # Publishing
│   └── settings/                # Settings screens
│       └── credentials.tsx      # API credentials
├── components/                  # Reusable UI components
│   ├── ThemeCard.tsx
│   ├── QuestionCard.tsx
│   ├── SlidePreview.tsx
│   ├── ProgressRing.tsx
│   └── PlatformCheckbox.tsx
├── constants/                   # App constants
│   ├── themes.ts               # 10 theme definitions
│   ├── modes.ts                # Video modes & profiles
│   └── credentials.ts          # Credential keys
├── hooks/                       # Custom React hooks
│   ├── useProjects.ts
│   ├── useRender.ts
│   ├── usePublish.ts
│   └── useTheme.ts
├── services/                    # Business logic
│   ├── themeEngine.ts          # Skia-based rendering
│   ├── textFitter.ts           # Text fitting algorithm
│   ├── quizGenerator.ts        # AI quiz generation
│   ├── voiceScript.ts          # Voice script formatting
│   ├── api/                    # API clients
│   │   ├── aiText.ts           # 6 AI providers
│   │   ├── tts.ts              # 7 TTS providers
│   │   ├── youtube.ts          # YouTube Data API
│   │   ├── meta.ts             # Meta Graph API
│   │   └── zernio.ts           # Zernio proxy
│   ├── storage.ts              # SecureStore + SQLite
│   ├── video/                  # Video pipeline
│   │   ├── ffmpeg.ts           # FFmpeg.wasm wrapper
│   │   ├── composer.ts         # Video composition
│   │   └── audioAligner.ts     # Audio alignment
│   └── render/                 # Render utilities
├── stores/                      # Zustand stores
│   └── projectStore.ts
├── types/                       # TypeScript types
│   └── index.ts
├── utils/                       # Utility functions
│   ├── dateUtils.ts
│   └── fileUtils.ts
├── providers/                   # React Context providers
│   └── Providers.tsx
├── assets/                      # Static assets
│   ├── fonts/                  # 18 WOFF2 fonts
│   └── images/                 # 8 PNG assets
├── app.json                    # Expo config
├── eas.json                    # EAS Build config
├── package.json
├── tsconfig.json
└── .gitignore
```

## Getting Started

### Prerequisites

- Node.js 18+
- npm or yarn
- Expo CLI (`npm install -g expo-cli`)
- EAS CLI (`npm install -g eas-cli`)
- Android Studio (for emulator) or physical device with Expo Go

### Installation

```bash
# Clone and navigate
cd examiq-studio-mobile

# Install dependencies
npm install

# Start development server
npx expo start

# Scan QR code with Expo Go app on your phone
# Or press 'a' for Android emulator / 'i' for iOS simulator
```

### Building for Production

```bash
# Configure EAS (first time)
eas build:configure

# Build preview APK
eas build --platform android --profile preview

# Build production AAB
eas build --platform android --profile production

# Submit to Play Store
eas submit --platform android
```

## Configuration

### API Keys

Add your API keys in the Credentials screen or via SecureStore:

1. **AI Providers** (at least one required):
   - `GEMINI_API_KEY` - Google Gemini
   - `OPENAI_API_KEY` - OpenAI
   - `OPENROUTER_API_KEY` - OpenRouter
   - `KIMI_API_KEY` - Kimi (Moonshot)
   - `MIMO_API_KEY` - MiMo (Xiaomi)
   - `GLM_API_KEY` - GLM (Zhipu AI)

2. **TTS Providers**:
   - `ELEVENLABS_API_KEY` + `ELEVENLABS_VOICE_ID`
   - `AZURE_SPEECH_KEY` + `AZURE_SPEECH_REGION`
   - `OPENAI_API_KEY` (for OpenAI TTS)

3. **YouTube**:
   - `YOUTUBE_OAUTH_CLIENT_ID` + `YOUTUBE_OAUTH_CLIENT_SECRET`
   - Run OAuth flow in app to get tokens

4. **Meta (Facebook/Instagram)**:
   - `FB_APP_ID` + `FB_APP_SECRET`
   - `FB_PAGE_ID` + `FB_PAGE_ACCESS_TOKEN`
   - `IG_BUSINESS_ACCOUNT_ID` + `IG_USER_ACCESS_TOKEN`

5. **Zernio** (optional):
   - `ZERNIO_API_KEY` + account IDs

### Fonts

Place 18 WOFF2 fonts in `assets/fonts/`:
- NotoSansDevanagari (5 weights)
- Poppins (5 weights)
- Mukta (5 weights)
- Baloo2 (2 weights)
- PlayfairDisplay (1 weight)

### Assets

Place 8 PNG assets in `assets/images/`:
- `bg-globe-blue.png`
- `logo-examiq.png`
- `banner-gk-quiz.png`
- `badge-correct-answer.png`
- `icon-bulb.png`
- `btn-subscribe.png`
- `btn-instagram.png`
- `footer-bar.png`

## Usage Flow

1. **Dashboard** → View projects, create new
2. **Topic** → Enter quiz topic (e.g., "Indian Polity")
3. **Mode** → Select video format (Quiz Short, Long Quiz, Reels, etc.)
4. **Theme** → Choose visual theme (10 options)
4. **Review** → AI generates questions, review/edit
5. **Script** → Preview voice-over script (Standard/Shorts format)
5. **Preview** → Render slide previews with theme
6. **Render** → Generate video with FFmpeg (frames + audio)
6. **QA** → Technical quality checks (resolution, loudness, silence)
7. **Publish** → Select platforms, add metadata, publish

## Key Implementation Details

### Theme Engine (`services/themeEngine.ts`)
- Pure TypeScript Skia rendering
- 10 themes with full palette, typography, safe zones
- Binary search text fitting (ported from fit-text.js)
- Renders to SkImage → base64 PNG

### Audio Alignment (`services/audioAligner.ts`)
- Port of quiz-single-pass.js dynamic programming
- 10ms window envelope extraction
- Silence detection + DP alignment
- Per-slide duration calculation

### Video Composition (`services/video/composer.ts`)
- FrameExtractor for FFmpeg concat
- Audio mixing (voice + BGM + tick + ding)
- Two-pass loudnorm EBU R128 (-14 LUFS)
- Technical QA checks

### Secure Storage (`services/storage.ts`)
- Expo SecureStore for API keys (AES-256)
- SQLite for projects, questions, render jobs, history
- Encrypted backup/restore with password

## Development Notes

### Running on Low-End Hardware
- Use GitHub Codespaces (free 4GB RAM)
- Or your Oracle Cloud VM with code-server
- Build happens in cloud via EAS

### Testing on Device
```bash
npx expo start --tunnel
# Scan QR with Expo Go
```

### Adding New Themes
1. Add theme to `constants/themes.ts`
2. Add font families to `assets/fonts/`
3. Theme engine auto-picks up new themes

### Adding AI Providers
1. Add config to `services/api/aiText.ts`
2. Implement provider in `AiTextService`

## License

MIT License - Feel free to use and modify.

## Support

For issues, check:
- Expo docs: https://docs.expo.dev
- FFmpeg.wasm: https://github.com/ffmpegwasm/ffmpeg.wasm
- React Native Skia: https://github.com/shopify/react-native-skia