package com.examiq.studio.core.model

import java.io.File

enum class AiTextProvider {
    GEMINI,
    OPENAI,
    OPENROUTER,
    KIMI,
    MIMO,
    GLM
}

data class AiTextRequest(
    val prompt: String,
    val systemInstruction: String? = null,
    val preferredProvider: AiTextProvider? = null,
    val modelOverride: String? = null,
    val maxTokens: Int = 4096,
    val temperature: Float? = null,
    val jsonMode: Boolean = false
)

data class AiTextResponse(
    val text: String,
    val provider: AiTextProvider,
    val model: String,
    val promptTokens: Int = 0,
    val completionTokens: Int = 0
)

enum class TtsProvider {
    ELEVENLABS,
    AZURE_SPEECH,
    GEMINI_NATIVE_TTS,
    EDGE_TTS,
    GOOGLE_TRANSLATE_TTS,
    POLLINATIONS_TTS,
    OPENAI_TTS,
    OPENROUTER_FISH_TTS,
    FREETTS,
    ANDROID_TTS
}

data class TtsRequest(
    val text: String,
    val languageCode: String = "hi-IN",
    val voiceId: String? = null,
    val speakingRate: Float = 1.0f,
    val preferredProvider: TtsProvider? = null,
    val stickySessionId: String? = null
)

data class TtsAudioResult(
    val wavFile: File,
    val providerUsed: TtsProvider,
    val voiceUsed: String,
    val durationMs: Long,
    val sampleRateHz: Int = 24000
)

enum class ImageGenProvider {
    OPENAI,
    HUGGINGFACE_FLUX,
    GEMINI_IMAGE,
    POLLINATIONS,
    AI_HORDE
}

data class ImageGenRequest(
    val prompt: String,
    val width: Int = 1536,
    val height: Int = 1024,
    val styleHint: String? = null,
    val preferredProvider: ImageGenProvider? = null
)

enum class VideoGenProvider {
    SEEDANCE,
    MINIMAX_H3,
    GOOGLE_OMNI,
    KLING,
    WAN,
    SLIDESHOW
}

data class VideoClipRequest(
    val prompt: String,
    val durationSeconds: Int = 8,
    val aspectRatio: String = "16:9",
    val resolution: String = "720p",
    val firstFrame: File? = null,
    val lastFrame: File? = null,
    val generateAudio: Boolean = false,
    val preferredProvider: VideoGenProvider? = null
)

data class VideoClipResult(
    val mp4File: File,
    val providerUsed: VideoGenProvider,
    val modelUsed: String,
    val durationMs: Long
)
