# GK Quiz Studio — AI-Powered Android SaaS & Video Automation Platform

<div align="center">

**Production-grade Android SaaS that turns any competitive-exam topic into fact-checked, voice-narrated 9:16 Shorts & 16:9 Long Quiz Videos — built end-to-end with React Native, Node.js, FFmpeg, Razorpay, OTA Sync, and Automated GitHub Actions CI/CD on Oracle Cloud.**

[![Live Backend](https://img.shields.io/badge/API-Live%20on%20Oracle%20Cloud-10B981?style=for-the-badge&logo=oracle&logoColor=white)](https://smartstudyplus2.duckdns.org/api/health)
[![Download APK](https://img.shields.io/badge/Android%20APK-v1.2.0%20Direct%20Download-6366F1?style=for-the-badge&logo=android&logoColor=white)](https://smartstudyplus2.duckdns.org/downloads/gk-quiz-studio-latest.apk)
[![CI/CD Pipeline](https://img.shields.io/badge/CI%2FCD-GitHub%20Actions%20Auto--Deploy-2088FF?style=for-the-badge&logo=github-actions&logoColor=white)](.github/workflows/ci-cd-pipeline.yml)
[![Payments](https://img.shields.io/badge/Payments-Razorpay%20Live%20UPI-072654?style=for-the-badge&logo=razorpay&logoColor=white)](#4-saas-multi-tenancy--live-razorpay-monetization)

</div>

---

## Project Origin & Engineering Ownership (30% Base → 70% Custom SaaS)

This repository started from an open-source single-user YouTube automation CLI/dashboard (**~30% foundation**: core LLM abstraction, FFmpeg rendering helpers, and YouTube Data API v3 upload) and was **re-architected (~70% custom engineering)** into a **live, revenue-ready, multi-tenant Android SaaS product** (**GK Quiz Studio**) running in production on Oracle Cloud.

| Layer | Open-Source Base (~30%) | Custom Engineering Built (~70%) |
| :--- | :--- | :--- |
| **Client Platform** | Local web dashboard only | Full **React Native + Expo SDK 58** Android app (`examiq-studio-mobile/`) with Expo Router, Zustand, SecureStore, and SQLite |
| **Video Studio** | Basic Shorts script flow | **Dual-format Quiz Maker** (`9:16` Shorts + `16:9` Long-Form with `बिंदु:` points), **18 themes**, **12 viral GK presets**, Skia + WebView rendering |
| **AI & TTS Pipeline** | Single-pass script + basic TTS | **BYOK (Bring Your Own Key)** enforcement, clear `API_KEY_ERROR` remediation, **7-provider TTS**, and automated pre-publish QA gate |
| **SaaS & Billing** | Single-user local SQLite | **Multi-tenant SQLite (`saas-db.js`)**, JWT auth, per-user credit ledger, **Live Razorpay Checkout** (HMAC-SHA256 verified + instant UPI prefill), Admin panel |
| **App Delivery & OTA** | Manual local `npm start` | **In-app OTA HTML/Theme sync** (SHA-256 hash diff, zero APK reinstall) + **In-app APK downloader** with progress bar & Android Installer intent |
| **DevOps & Hosting** | Localhost (`localhost:3456`) | **3-Stage GitHub Actions CI/CD** (Test → Gradle Release APK → SSH/SCP to **Oracle Cloud VM**) behind **Caddy HTTPS** + **PM2** |

---

## System Architecture

```mermaid
flowchart LR
    User["Android App (Expo SDK 58 / RN 0.88)"] -->|HTTPS REST + JWT| Caddy["Caddy Reverse Proxy (HTTPS)"]
    Caddy --> Server["Node.js + Express API (PM2 on Oracle VM)"]
    Server --> DB["SQLite SaaS DB (Users, Credits, Orders, Tutorials)"]
    Server --> AI["6-LLM Router (Gemini / OpenAI / OpenRouter / Kimi / MiMo / GLM)"]
    Server --> TTS["7-Provider TTS + FFmpeg Pipeline"]
    Server --> RZP["Razorpay Live Payments (HMAC-SHA256)"]
    Server --> YT["YouTube Data API v3 / Meta Reels"]
    User -->|In-App OTA Sync| Downloads["/downloads (quiz-maker.html + latest.apk)"]
    GH["GitHub Actions (push to main)"] -->|1. Test · 2. Gradle APK · 3. SCP + PM2 Restart| Server
```

---

## Key Engineering Highlights (What I Built)

### 1. Full-Stack Android SaaS Application (`examiq-studio-mobile/`)
- **Tech:** React Native `0.88.2`, Expo `~58.1.4`, TypeScript, Expo Router, Zustand, `@shopify/react-native-skia`, `react-native-webview`, `expo-secure-store`, `expo-sqlite`.
- **Dashboard & Credit Economy:** Real-time user plan status, remaining video credits, automatic credit deduction on render, and free starter credits on signup.
- **BYOK (Bring Your Own Key) Security:** Users connect their own Gemini / ElevenLabs API keys safely; backend always prioritizes user-owned keys and surfaces actionable `MISSING_API_KEY` / `API_KEY_ERROR` cards with 1-tap navigation to **API Credentials** and setup tutorials.

### 2. Dual-Format Quiz Video Engine (`quiz-maker.html` + `utils/` + `server/routes/`)
- **Shorts (`9:16` / `1080×1920`) & Long-Form (`16:9`):** Supports both viral Shorts and detailed marathon GK videos with structured `बिंदु:` explanation points.
- **18 Visual Themes & 12 Viral GK Presets:** Includes 1-tap high-CTR presets (*KBC Midnight Gold*, *Breaking News Alert*, *AMOLED Fire Neon*, *UPSC Slate Pro*, *ExamIQ Navy Gold*, *Lucent Classic Teal*, *Saffron Bharat*, etc.).
- **7-Provider TTS & Audio Alignment:** Edge TTS (free Hindi/English), Google Translate TTS, Gemini AI TTS, ElevenLabs, Azure, OpenAI, and Pollinations with automated FFmpeg normalization (`24kHz` mono MP3) and silence-padding.

### 3. In-App OTA Theme Sync + Self-Updating APK (`services/ota/quizMakerSync.ts` & `app/_layout.tsx`)
- **Zero-Reinstall OTA Sync (~100 KB):** `/api/app/version` computes a live SHA-256 hash of `downloads/quiz-maker.html`. Whenever themes or layouts are updated, the app silently downloads the updated HTML to `FileSystem.documentDirectory` and loads it in WebView—no 55 MB APK reinstall needed.
- **In-App APK Downloader & Installer:** For native/screen releases, `AppUpdateModal` streams the `.apk` inside the app with a live `0% → 100%` progress bar (`FileSystem.createDownloadResumable`) and launches Android's package installer directly via `expo-intent-launcher` (`REQUEST_INSTALL_PACKAGES`).

### 4. SaaS Multi-Tenancy & Live Razorpay Monetization (`server/saas-db.js`, `server/routes/billing.js`)
- **Live Razorpay Integration:** Order creation (`/api/billing/razorpay/order`) and cryptographic payment verification (`/api/billing/razorpay/verify`) using HMAC-SHA256.
- **Frictionless UPI Checkout:** Persists user `phone` during signup/profile and passes `prefill: { name, email, contact }` + `readonly` to Razorpay WebView Checkout so users land directly on UPI/Card payment without re-entering contact details.
- **Admin CMS & Plan Management:** Server-driven Help & Video Tutorials (`/api/app/tutorials`) editable by admins, plus manual/UPI plan activation controls.

### 5. Automated 3-Stage GitHub Actions CI/CD → Oracle Cloud VM (`.github/workflows/ci-cd-pipeline.yml`)
Every `git push` to `main` triggers an automated production release pipeline:
1. **Stage 1 — Backend & Mobile Quality Checks:** Syntax checks (`node --check`) on Express server, routes, and database modules + TypeScript verification (`tsc --noEmit`).
2. **Stage 2 — Headless Android Release APK Build:** Runs `expo prebuild`, tunes Gradle JVM & `2GB` swapfile to prevent CMake/R8 OOM on 2-core CI runners, resolves duplicate native `.so` conflicts via `withGradleMemory.js` (`pickFirsts`), and compiles `arm64-v8a` release APK.
3. **Stage 3 — Zero-Downtime Oracle VM Deployment:** Securely uploads `app-release.apk`, `quiz-maker.html`, and backend code via SSH/SCP to Oracle Cloud (`129.203.90.45`), updates `APP_LATEST_VERSION` in `.env`, and restarts **PM2** behind **Caddy HTTPS**.

---

## Tech Stack

- **Mobile:** React Native, Expo SDK 58, TypeScript, Expo Router, Zustand, React Native Skia, WebView, Expo FileSystem, Expo Intent Launcher, Expo SecureStore
- **Backend:** Node.js, Express, SQLite (`saas-db.js`), Zod validation, JWT Auth, Helmet, Rate Limiting
- **AI & Media:** Google Gemini, OpenAI, OpenRouter, Kimi, MiMo, GLM, Edge TTS, ElevenLabs, FFmpeg, Playwright
- **Payments:** Razorpay Live API (Orders + HMAC-SHA256 Webhook/Signature Verification)
- **DevOps & Cloud:** GitHub Actions CI/CD, Gradle, Oracle Cloud Infrastructure (Ubuntu VM), PM2, Caddy (Auto-HTTPS), DuckDNS

---

## Live Links & Project Structure

- **Live API Health:** [https://smartstudyplus2.duckdns.org/api/health](https://smartstudyplus2.duckdns.org/api/health)
- **Latest Android APK (`v1.2.0`):** [Download GK Quiz Studio APK](https://smartstudyplus2.duckdns.org/downloads/gk-quiz-studio-latest.apk)

```text
├── .github/workflows/
│   └── ci-cd-pipeline.yml        # 3-stage CI/CD: Test -> Gradle APK -> Oracle VM Deploy
├── examiq-studio-mobile/         # React Native + Expo SDK 58 Android SaaS App
│   ├── app/                      # Expo Router screens (Dashboard, Semi, Plans, Help, Settings)
│   ├── assets/semi/
│   │   └── quiz-maker.html       # Dual-format 9:16 + 16:9 Quiz Studio (18 themes, 12 presets)
│   ├── plugins/
│   │   └── withGradleMemory.js   # Expo config plugin for Gradle memory & jniLibs pickFirsts
│   └── services/ota/
│       └── quizMakerSync.ts      # SHA-256 in-app OTA HTML/theme sync engine
├── server/
│   ├── index.js                  # Express API, /api/app/version OTA endpoint, /downloads host
│   ├── saas-db.js                # Multi-tenant SQLite schema (users, credits, orders, tutorials)
│   └── routes/                   # Auth, Billing (Razorpay), Quiz AI, TTS, Render, Publish
└── utils/                        # Single-pass quiz generator, validators & media utilities
```

---

## Author

**Ankit Gurjar** — Full-Stack Java / Node.js & React Native Engineer  
- Email: `ankitdoi82@gmail.com`  
- YouTube: [@ProgrammerAnkit](https://www.youtube.com/@ProgrammerAnkit/videos)  
- Instagram: [@ankit.gurjar.codes](https://www.instagram.com/ankit.gurjar.codes/)
