package com.examiq.studio.core.model

import java.io.File

enum class SlideKind {
    HOOK_TITLE,
    QUIZ_QUESTION,
    QUIZ_TIMER,
    QUIZ_ANSWER,
    QUIZ_COMMENT_CHALLENGE,
    STANDARD_SCENE,
    CTA_OUTRO,
    THUMBNAIL
}

enum class ProgressBarMode {
    STATIC,
    TIMER,
    OFF
}

data class BrandOverlayConfig(
    val channelName: String = "Exam IQ Bharat",
    val showSubscribedPill: Boolean = true,
    val subscribedText: String = "Subscribed",
    val progressMode: ProgressBarMode = ProgressBarMode.STATIC,
    val timerSeconds: Int = 10,
    val showExplanation: Boolean = false,
    val showCtaButtons: Boolean = true
)

data class SlideRenderSpec(
    val theme: VisualTheme,
    val profile: OutputProfile,
    val slideKind: SlideKind,
    val titleText: String,
    val partLabel: String = "",
    val seriesLabel: String = "",
    val questionNumber: Int = 1,
    val questionText: String = "",
    val options: List<String> = emptyList(),
    val correctIndex: Int = -1,
    val explanationText: String = "",
    val visualImageFile: File? = null,
    val backgroundImageFile: File? = null,
    val brand: BrandOverlayConfig = BrandOverlayConfig()
)

data class NarrationSegment(
    val slideIndex: Int,
    val text: String,
    val kind: SlideKind,
    val wavFile: File? = null,
    val pauseAfterMs: Long = 400L
)

data class AudioMixConfig(
    val targetTotalMs: Long? = null,
    val voiceSpeed: Float = 1.15f,
    val maxAutoSpeed: Float = 1.35f,
    val enableBgm: Boolean = true,
    val bgmVolume: Float = 0.14f,
    val enableTickTock: Boolean = true,
    val tickVolume: Float = 0.45f,
    val enableAnswerDing: Boolean = true,
    val dingVolume: Float = 0.38f,
    val targetLufs: Float = -14.0f,
    val sampleRateHz: Int = 44100
)

data class AlignedSegmentTiming(
    val slideIndex: Int,
    val startMs: Long,
    val endMs: Long,
    val durationMs: Long
)

data class AudioTimeline(
    val masterWavFile: File,
    val totalDurationMs: Long,
    val speedApplied: Float,
    val measuredLufs: Float,
    val segments: List<AlignedSegmentTiming>
)

enum class TransitionStyle {
    CUT,
    FADE_0_5S,
    XFADE_0_3S
}

data class ComposedSlideFrame(
    val slidePngFile: File,
    val startMs: Long,
    val durationMs: Long,
    val kind: SlideKind,
    val transition: TransitionStyle = TransitionStyle.CUT,
    val showCountdownBar: Boolean = false,
    val flashOnStart: Boolean = false
)

data class VideoCompositionPlan(
    val profile: OutputProfile,
    val slides: List<ComposedSlideFrame>,
    val masterAudioWav: File,
    val srtFile: File? = null,
    val burnSubtitles: Boolean = false,
    val fps: Int = 30,
    val animateTopProgressBar: Boolean = false
)

data class VideoCompositionOutput(
    val mp4File: File,
    val width: Int,
    val height: Int,
    val durationMs: Long,
    val fileSizeBytes: Long,
    val moovBeforeMdat: Boolean
)

data class QaThresholds(
    val expectedWidth: Int,
    val expectedHeight: Int,
    val minDurationMs: Long = 15_000L,
    val maxDurationMs: Long = 90_000L,
    val maxSilenceGapMs: Long = 1_200L,
    val minLufs: Float = -19.0f,
    val maxLufs: Float = -10.0f,
    val requireFaststart: Boolean = true
)

data class TechnicalQaReport(
    val passed: Boolean,
    val width: Int,
    val height: Int,
    val durationMs: Long,
    val maxSilenceGapMs: Long,
    val measuredLufs: Float,
    val audioPresent: Boolean,
    val moovBeforeMdat: Boolean,
    val qaFrames: List<File> = emptyList(),
    val failures: List<String> = emptyList()
)

data class ExportedMediaUri(
    val uriString: String,
    val displayName: String,
    val mimeType: String,
    val sizeBytes: Long
)
