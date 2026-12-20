# ExamIQ Studio — Android Architecture

## 1. System Overview (100% Serverless On-Device Execution)
ExamIQ Studio runs **completely on-device** (`ExecutionMode.LOCAL_SERVERLESS`) with zero backend server dependency:
- All AI text/quiz generation, TTS narration synthesis, slide bitmap rendering, audio alignment/normalization, H.264/AAC MP4 video muxing, technical QA, local `MediaStore` export, and direct YouTube/Facebook/Instagram OAuth + HTTPS publishing execute directly from the Android device.
- `core/contracts/` defines pure Kotlin service interfaces so UI ViewModels and domain models have zero coupling to Room, Android Keystore, `OkHttp`, or `MediaCodec`.

## 2. Package Dependency Graph & Boundary Rules

```
ui/  ──────────────────────────▶  core/contracts/  ◀──  data/  (Room DB)
  │                                     │          ◀──  core/security/ (EncryptedSharedPreferences)
  └──────────▶  core/model/  ◀──────────┘          ◀──  network/ (AI, TTS, OAuth, YT/FB/IG/Zernio)
                                                   ◀──  engine/  (Canvas render, Audio, MediaCodec)
di/ (AppContainer) wires concrete implementations to core/contracts/ interfaces.
```

**Strictly enforced M1 boundaries** (verified by `ServiceContractBoundaryTest`):
- `core/contracts/` and `core/model/` MUST NOT import `ui.*`, `data.*`, `network.*`, `engine.*`, `di.*`, `androidx.compose.*`, `androidx.room.*`, `okhttp3.*`, `retrofit2.*`, `android.content.Context`, `android.app.*`, or `android.webkit.*`.
- Only `RenderingContracts.kt` (`SlideRenderer`) may reference `android.graphics.Bitmap`.

## 3. Service Contract Registry (`com.examiq.studio.core.contracts`)

| File | Contract / Symbol | Responsibility |
|---|---|---|
| `ExecutionContracts.kt` | `ExecutionMode`, `ExecutionModeProvider` | Switches between `LOCAL_SERVERLESS` and future `REMOTE_SERVER` |
| `CredentialContracts.kt` | `CredentialStore`, `SecretRedactor` | Encrypted key CRUD, JSON/`.env` import, regex log/UI redaction |
| `AiAndTtsContracts.kt` | `AiTextService`, `QuizGeneratorService`, `TtsService`, `ImageGenerationService`, `VideoClipService` | AI text/quiz generation, two-pass fact QA, TTS waterfall, image/clip generation |
| `RenderingContracts.kt` | `SlideRenderer`, `AudioMixer`, `VideoComposer`, `TechnicalQaGate`, `MediaExportService` | 10-theme slide rendering, PCM DP audio alignment, H.264/AAC MP4 muxing, QA gate, `MediaStore`/ZIP export |
| `PublishingContracts.kt` | `SocialPublisher`, `OAuthSessionManager` | Direct YouTube, Facebook, Instagram, Zernio, Telegram publishing + OAuth 2.0 flows |
| `ProjectContracts.kt` | `ProjectRepository` | Project lifecycle persistence decoupled from Room |

## 4. Future Server Upgrade Boundary (`ExecutionMode.REMOTE_SERVER`)
To upgrade to a remote backend without modifying UI screens or `core/model/`:
1. Implement remote HTTP/gRPC adapters (e.g., `RemoteAiTextService`, `RemoteVideoComposer`, `RemoteSocialPublisher`) against the identical `core/contracts/` interfaces.
2. Call `ExecutionModeProvider.setMode(ExecutionMode.REMOTE_SERVER, "https://api.example.com")`.
3. `AppContainer` binds the remote adapters whenever `activeMode == REMOTE_SERVER`, keeping `SlideRenderer.renderSlide(..., outputPng)` and `VideoComposer.composeVideo(...)` file-based so artifacts stream transparently to device storage.

## 5. Security & Key Management Architecture
- **Storage**: `EncryptedSharedPreferences` backed by Android Keystore (`AES256_GCM`) in M2 (`CredentialStore`).
- **Zero Hardcoded Secrets**: All 37 `CredentialKey` entries are user-supplied or imported from `credentials.json`/`tokens.json`/`.env`. Verified by static scanning in `ServiceContractBoundaryTest`.
- **Log & UI Protection**: `SecretRedactor.redact(...)` scrubs `sk-`, `AIza`, `EAA`, `ft_live_`, `hf_`, `r8_`, `ya29.`, `1//`, Telegram bot tokens, webhook URLs, `Bearer`/`OAuth` headers, and JSON/query secret fields; `SecretRedactor.maskLast4(...)` masks UI displays (`••••1234`).
- **Manifest Hardening**: `android:allowBackup="false"`, `android:usesCleartextTraffic="false"`, scoped `FileProvider` (`${applicationId}.fileprovider`).

## 6. Rendering & Media Pipeline Architecture (M3 Scope)
1. **Slide Rendering**: Native Android `Canvas` + `StaticLayout` using bundled offline `.ttf` fonts (`assets/fonts/`) and PNGs (`assets/images/`), implementing all 10 `VisualTheme`s and 5 `OutputProfile`s.
2. **Audio Alignment & Mixing**: Single-pass 10ms PCM envelope extraction + DP silence alignment + auto-speed (`<=1.35x`) + bundled WAV SFX (`assets/audio/`) + `-14 LUFS` normalization.
3. **MP4 Composition & QA**: 30fps `MediaCodec` H.264 AVC (`yuv420p`) + AAC + `MoovFaststartOptimizer` (`moov` before `mdat`) -> `TechnicalQaGate` (resolution, duration, `<1.2s` silence, `-19..-10 LUFS`, `moov` atom order) -> `MediaStore` export.
