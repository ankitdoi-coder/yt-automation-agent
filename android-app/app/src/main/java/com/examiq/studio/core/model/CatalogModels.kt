package com.examiq.studio.core.model

enum class VideoMode(
    val id: String,
    val displayName: String,
) {
    // 5 AgentTube script formats
    TUTORIAL("tutorial", "Tutorial"),
    EXPLAINER("explainer", "Explainer"),
    LIST("list", "List / Top-N"),
    REVIEW("review", "Review & Comparison"),
    STORY("story", "Story / Narrative"),

    // 4 GK Quiz formats
    QUIZ("quiz", "Long GK Quiz (16:9)"),
    QUIZ_VISUALS("quiz_visuals", "Long GK Quiz + Visuals (16:9)"),
    QUIZ_SHORT("quiz_short", "GK Quiz Short + Visuals (9:16)"),
    QUIZ_SHORT_NO_IMAGE("quiz_short_no_image", "GK Quiz Short Clean (9:16)"),

    // 5 Visual / Tone request styles (index.js allowedStyles)
    EDUCATIONAL("educational", "Educational"),
    INFORMATIVE("informative", "Informative"),
    ENGAGING("engaging", "Engaging"),
    PROFESSIONAL("professional", "Professional"),
    ETHEREAL("ethereal", "Ethereal"),

    // Standalone & Social Reels/Feed & Repurpose modes
    STANDALONE_10_7S("standalone_10_7s", "Standalone Quiz Short (10.7s/Q)"),
    FB_SINGLE_Q_REEL("fb_single_q_reel", "FB/IG Single-Q 3-Segment Reel"),
    FB_MULTI_Q_REEL("fb_multi_q_reel", "FB/IG Multi-Q Rapid-Fire Reel"),
    FB_FEED_CAROUSEL("fb_feed_carousel", "FB/IG Feed Photo & 2-Slide Carousel"),
    SHORTS_REPURPOSE("shorts_repurpose", "Shorts Repurposer (Long -> 9:16)")
}

enum class ModeCategory {
    AGENT_TUBE,
    QUIZ_VIDEO,
    SOCIAL_REELS_FEED,
    REPURPOSE
}

enum class VideoTone(val id: String, val displayName: String) {
    EDUCATIONAL("educational", "Educational"),
    INFORMATIVE("informative", "Informative"),
    ENGAGING("engaging", "Engaging"),
    ANALYTICAL("analytical", "Analytical"),
    NARRATIVE("narrative", "Narrative"),
    ENERGETIC("energetic", "Energetic"),
    PROFESSIONAL("professional", "Professional"),
    ETHEREAL("ethereal", "Ethereal")
}

enum class VideoLength(
    val id: String,
    val durationLabel: String,
    val defaultLongQuestionCount: Int
) {
    SHORT("short", "2-4 minutes", 20),
    MEDIUM("medium", "8-12 minutes", 50),
    LONG("long", "15-20 minutes", 100)
}

enum class ShortsRepurposeLayout(
    val id: String,
    val displayName: String,
    val description: String
) {
    BLUR("blur", "Blur Backdrop", "Full-bleed boxblur=28:3 backdrop with centered 16:9 foreground"),
    CROP("crop", "Center Crop", "Center-cropped 9:16 scale-to-fill"),
    STACKED("stacked", "Stacked Split", "Blurred backdrop with 56% height (1075px) video stacked at y=250px")
}

enum class OutputProfile(
    val id: String,
    val width: Int,
    val height: Int,
    val aspectRatio: String,
    val fps: Int,
    val defaultShowCtaButtons: Boolean
) {
    SHORTS_9X16("shorts-9x16", 1080, 1920, "9:16", 30, true),
    REEL_9X16("reel-9x16", 1080, 1920, "9:16", 30, true),
    FEED_4X5("feed-4x5", 1080, 1350, "4:5", 30, true),
    FEED_1X1("feed-1x1", 1080, 1080, "1:1", 30, false),
    LONG_16X9("long-16x9", 1920, 1080, "16:9", 30, false)
}

enum class VisualTheme(
    val id: String,
    val displayName: String
) {
    BRIGHT_MCQ("bright-mcq", "Bright MCQ"),
    GLOBE("globe", "ExamIQ Globe"),
    PREMIUM("premium", "Premium Gradient"),
    QUIZ_CARD_LUXURY("quiz_card_luxury", "Quiz Card Luxury"),
    SHORT_QUIZ_VISUALS("short_quiz_visuals", "Short Quiz Visuals"),
    LONG_QUIZ_CLASSIC("long_quiz_classic", "Long Quiz Classic"),
    FB_LEGACY_WHITE("fb_legacy_white", "FB Legacy White"),
    FB_LEGACY_AI_FEED("fb_legacy_ai_feed", "FB Legacy AI Feed"),
    STANDARD_SLIDESHOW("standard_slideshow", "Standard Slideshow"),
    YOUTUBE_THUMBNAIL_QUIZ("youtube_thumbnail_quiz", "YouTube Thumbnail Quiz")
}

data class ThumbnailSpec(
    val id: String = "youtube-thumb",
    val width: Int = 1280,
    val height: Int = 720,
    val aspectRatio: String = "16:9",
    val maxFileSizeBytes: Long = 2L * 1024L * 1024L,
    val jpegQuality: Int = 90,
    val fallbackJpegQuality: Int = 80,
    val supportsQuizSvgMode: Boolean = true
)

data class SafeZoneInsets(
    val topPx: Int,
    val bottomPx: Int,
    val leftPx: Int,
    val rightPx: Int
)

data class ProfileTransformOverride(
    val scale: Float = 1.0f,
    val offsetYPx: Int = 0,
    val showCtaButtons: Boolean? = null,
    val hideDecorativeRing: Boolean = false
)

data class ThemePalette(
    val primaryHex: String,
    val backgroundHex: String,
    val backgroundGradientHex: List<String>,
    val accentHex: String,
    val cardHex: String,
    val textHex: String,
    val highlightHex: String,
    val correctHex: String,
    val footerHex: String
)

data class ThemeTypographyBounds(
    val questionMinPx: Int,
    val questionMaxPx: Int,
    val optionMinPx: Int,
    val optionMaxPx: Int,
    val titleMaxPx: Int,
    val explanationMaxPx: Int
)

data class ThemeSpec(
    val theme: VisualTheme,
    val id: String,
    val displayName: String,
    val supportedProfiles: Set<OutputProfile>,
    val defaultProfile: OutputProfile,
    val palette: ThemePalette,
    val fontFamilies: List<String>,
    val typographyBounds: ThemeTypographyBounds,
    val safeZone: SafeZoneInsets,
    val profileOverrides: Map<OutputProfile, ProfileTransformOverride> = emptyMap(),
    val defaults: Map<String, String> = emptyMap()
)

data class ModeSpec(
    val mode: VideoMode,
    val id: String,
    val displayName: String,
    val category: ModeCategory,
    val structureSteps: List<String>,
    val defaultTone: VideoTone,
    val pacingLabel: String,
    val defaultTheme: VisualTheme,
    val defaultProfile: OutputProfile,
    val supportedProfiles: Set<OutputProfile>,
    val requiresAiImages: Boolean,
    val requiresNarration: Boolean,
    val defaultQuestionCount: Int?,
    val targetDurationMinSec: Int,
    val targetDurationMaxSec: Int,
    val secondsPerQuestion: Float?,
    val supportedRepurposeLayouts: Set<ShortsRepurposeLayout> = emptySet()
)

data class OutputConfiguration(
    val mode: VideoMode,
    val theme: VisualTheme,
    val profile: OutputProfile,
    val length: VideoLength,
    val width: Int,
    val height: Int,
    val fps: Int,
    val scale: Float,
    val offsetY: Int,
    val showCtaButtons: Boolean,
    val hideDecorativeRing: Boolean,
    val repurposeLayout: ShortsRepurposeLayout? = null,
    val thumbnailSpec: ThumbnailSpec = ThumbnailSpec()
) {
    companion object {
        fun resolve(
            mode: VideoMode,
            theme: VisualTheme,
            profile: OutputProfile,
            length: VideoLength = VideoLength.MEDIUM,
            repurposeLayout: ShortsRepurposeLayout? = null
        ): OutputConfiguration {
            val themeSpec = ThemeCatalog.get(theme)
            val override = themeSpec.profileOverrides[profile]
            val showCta = override?.showCtaButtons ?: profile.defaultShowCtaButtons
            return OutputConfiguration(
                mode = mode,
                theme = theme,
                profile = profile,
                length = length,
                width = profile.width,
                height = profile.height,
                fps = profile.fps,
                scale = override?.scale ?: 1.0f,
                offsetY = override?.offsetYPx ?: 0,
                showCtaButtons = showCta,
                hideDecorativeRing = override?.hideDecorativeRing ?: false,
                repurposeLayout = repurposeLayout
            )
        }
    }
}
