package com.examiq.studio.core.model

object ThemeCatalog {
    val all: List<ThemeSpec> = listOf(
        // 1. bright-mcq
        ThemeSpec(
            theme = VisualTheme.BRIGHT_MCQ,
            id = VisualTheme.BRIGHT_MCQ.id,
            displayName = VisualTheme.BRIGHT_MCQ.displayName,
            supportedProfiles = setOf(
                OutputProfile.SHORTS_9X16,
                OutputProfile.REEL_9X16,
                OutputProfile.FEED_4X5,
                OutputProfile.FEED_1X1
            ),
            defaultProfile = OutputProfile.SHORTS_9X16,
            palette = ThemePalette(
                primaryHex = "#FF5BDB",
                backgroundHex = "#0B1F3A",
                backgroundGradientHex = listOf("#0B1F3A", "#0D3C5E", "#0E8FA0", "#0FB08F", "#12C48B"),
                accentHex = "#F5A623",
                cardHex = "#FFFFFF",
                textHex = "#2B1B6B",
                highlightHex = "#E91E8C",
                correctHex = "#19F04D",
                footerHex = "#0A0B3A"
            ),
            fontFamilies = listOf("NSD", "Pop", "NotoSansDevanagari", "Poppins"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 38,
                questionMaxPx = 58,
                optionMinPx = 36,
                optionMaxPx = 50,
                titleMaxPx = 68,
                explanationMaxPx = 46
            ),
            safeZone = SafeZoneInsets(
                topPx = 80,
                bottomPx = 150,
                leftPx = 55,
                rightPx = 73
            ),
            profileOverrides = mapOf(
                OutputProfile.SHORTS_9X16 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = true),
                OutputProfile.REEL_9X16 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = true),
                OutputProfile.FEED_4X5 to ProfileTransformOverride(scale = 0.95f, offsetYPx = -50, showCtaButtons = true, hideDecorativeRing = true),
                OutputProfile.FEED_1X1 to ProfileTransformOverride(scale = 0.72f, offsetYPx = -30, showCtaButtons = false, hideDecorativeRing = true)
            ),
            defaults = mapOf(
                "channelName" to "Exam IQ Bharat",
                "showSubscribedPill" to "true",
                "subscribedText" to "Subscribed",
                "progressMode" to "static",
                "timerSeconds" to "10",
                "showExplanation" to "false",
                "progressPct" to "18"
            )
        ),

        // 2. globe
        ThemeSpec(
            theme = VisualTheme.GLOBE,
            id = VisualTheme.GLOBE.id,
            displayName = VisualTheme.GLOBE.displayName,
            supportedProfiles = setOf(
                OutputProfile.SHORTS_9X16,
                OutputProfile.REEL_9X16,
                OutputProfile.FEED_4X5,
                OutputProfile.FEED_1X1
            ),
            defaultProfile = OutputProfile.SHORTS_9X16,
            palette = ThemePalette(
                primaryHex = "#FFE424",
                backgroundHex = "#001A45",
                backgroundGradientHex = listOf("#001A45", "#07266B", "#02123D"),
                accentHex = "#F0D21C",
                cardHex = "#FFFFFF",
                textHex = "#0B1F4D",
                highlightHex = "#D8181A",
                correctHex = "#B80B0D",
                footerHex = "#07266B"
            ),
            fontFamilies = listOf("Baloo 2", "Mukta", "Noto Sans Devanagari", "Poppins"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 34,
                questionMaxPx = 80,
                optionMinPx = 28,
                optionMaxPx = 60,
                titleMaxPx = 64,
                explanationMaxPx = 58
            ),
            safeZone = SafeZoneInsets(
                topPx = 14,
                bottomPx = 2,
                leftPx = 20,
                rightPx = 10
            ),
            profileOverrides = mapOf(
                OutputProfile.SHORTS_9X16 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = true),
                OutputProfile.REEL_9X16 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = true),
                OutputProfile.FEED_4X5 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = true),
                OutputProfile.FEED_1X1 to ProfileTransformOverride(scale = 1.0f, offsetYPx = 0, showCtaButtons = false)
            ),
            defaults = mapOf(
                "bgAsset" to "images/bg-globe-blue.png",
                "logoAsset" to "images/logo-examiq.png",
                "bulbAsset" to "images/icon-bulb.png",
                "footerBarAsset" to "images/footer-bar.png",
                "creamCardHex" to "#FEF6DF",
                "optionBorderHex" to "#2154BD"
            )
        ),

        // 3. premium
        ThemeSpec(
            theme = VisualTheme.PREMIUM,
            id = VisualTheme.PREMIUM.id,
            displayName = VisualTheme.PREMIUM.displayName,
            supportedProfiles = setOf(
                OutputProfile.SHORTS_9X16,
                OutputProfile.REEL_9X16
            ),
            defaultProfile = OutputProfile.SHORTS_9X16,
            palette = ThemePalette(
                primaryHex = "#FFD54A",
                backgroundHex = "#2A0F54",
                backgroundGradientHex = listOf("#2A0F54", "#3D1670", "#1C0A3E"),
                accentHex = "#FF4FA3",
                cardHex = "#FFFFFF",
                textHex = "#1B1350",
                highlightHex = "#22D3EE",
                correctHex = "#22C55E",
                footerHex = "#1E1A4A"
            ),
            fontFamilies = listOf("Mukta", "Noto Devanagari", "Noto Sans Devanagari"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 38,
                questionMaxPx = 48,
                optionMinPx = 30,
                optionMaxPx = 36,
                titleMaxPx = 40,
                explanationMaxPx = 34
            ),
            safeZone = SafeZoneInsets(
                topPx = 60,
                bottomPx = 44,
                leftPx = 60,
                rightPx = 60
            ),
            defaults = mapOf(
                "footerLeft" to "Smart Study Plus 2",
                "footerRight" to "Subscribe",
                "blobColors" to "#ff4fa3,#4f7cff,#22d3ee"
            )
        ),

        // 4. quiz_card_luxury
        ThemeSpec(
            theme = VisualTheme.QUIZ_CARD_LUXURY,
            id = VisualTheme.QUIZ_CARD_LUXURY.id,
            displayName = VisualTheme.QUIZ_CARD_LUXURY.displayName,
            supportedProfiles = setOf(
                OutputProfile.SHORTS_9X16,
                OutputProfile.REEL_9X16
            ),
            defaultProfile = OutputProfile.SHORTS_9X16,
            palette = ThemePalette(
                primaryHex = "#E8B92F",
                backgroundHex = "#000000",
                backgroundGradientHex = listOf("#1A1A1A", "#000000"),
                accentHex = "#F6D56A",
                cardHex = "#141414",
                textHex = "#F2F2F2",
                highlightHex = "#B8860B",
                correctHex = "#2ECC71",
                footerHex = "#141414"
            ),
            fontFamilies = listOf("Mukta", "Noto Sans Devanagari", "Playfair Display"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 34,
                questionMaxPx = 46,
                optionMinPx = 34,
                optionMaxPx = 40,
                titleMaxPx = 58,
                explanationMaxPx = 44
            ),
            safeZone = SafeZoneInsets(
                topPx = 270,
                bottomPx = 650,
                leftPx = 80,
                rightPx = 80
            ),
            defaults = mapOf(
                "brand" to "EXAMIQ Bharat",
                "totalQuestions" to "10",
                "correctBgHex" to "#0E2418",
                "cardBorderHex" to "#2C2C2C"
            )
        ),

        // 5. short_quiz_visuals
        ThemeSpec(
            theme = VisualTheme.SHORT_QUIZ_VISUALS,
            id = VisualTheme.SHORT_QUIZ_VISUALS.id,
            displayName = VisualTheme.SHORT_QUIZ_VISUALS.displayName,
            supportedProfiles = setOf(
                OutputProfile.SHORTS_9X16,
                OutputProfile.REEL_9X16
            ),
            defaultProfile = OutputProfile.SHORTS_9X16,
            palette = ThemePalette(
                primaryHex = "#DC2626",
                backgroundHex = "#091226",
                backgroundGradientHex = listOf("#091226", "#0D1B3E", "#070D1E"),
                accentHex = "#FACC15",
                cardHex = "#FFFFFF",
                textHex = "#0F172A",
                highlightHex = "#FFE600",
                correctHex = "#16A34A",
                footerHex = "#FACC15"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Poppins", "Baloo 2"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 38,
                questionMaxPx = 44,
                optionMinPx = 34,
                optionMaxPx = 42,
                titleMaxPx = 38,
                explanationMaxPx = 34
            ),
            safeZone = SafeZoneInsets(
                topPx = 130,
                bottomPx = 104,
                leftPx = 60,
                rightPx = 60
            ),
            defaults = mapOf(
                "visualBoxWidth" to "960",
                "visualBoxHeight" to "480",
                "headerHeight" to "130",
                "footerHeight" to "104"
            )
        ),

        // 6. long_quiz_classic
        ThemeSpec(
            theme = VisualTheme.LONG_QUIZ_CLASSIC,
            id = VisualTheme.LONG_QUIZ_CLASSIC.id,
            displayName = VisualTheme.LONG_QUIZ_CLASSIC.displayName,
            supportedProfiles = setOf(OutputProfile.LONG_16X9),
            defaultProfile = OutputProfile.LONG_16X9,
            palette = ThemePalette(
                primaryHex = "#E00000",
                backgroundHex = "#FFFFFF",
                backgroundGradientHex = listOf("#FFFFFF", "#F4F6F8"),
                accentHex = "#FFE600",
                cardHex = "#F4F6F8",
                textHex = "#000000",
                highlightHex = "#B91C1C",
                correctHex = "#16A34A",
                footerHex = "#FFE600"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Mukta", "Poppins"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 40,
                questionMaxPx = 58,
                optionMinPx = 38,
                optionMaxPx = 46,
                titleMaxPx = 96,
                explanationMaxPx = 32
            ),
            safeZone = SafeZoneInsets(
                topPx = 36,
                bottomPx = 28,
                leftPx = 100,
                rightPx = 100
            ),
            defaults = mapOf(
                "explanationBgHex" to "#F0F7FF",
                "explanationTextHex" to "#1E3A8A",
                "explanationBorderHex" to "#2563EB",
                "splitVisualSize" to "480"
            )
        ),

        // 7. fb_legacy_white
        ThemeSpec(
            theme = VisualTheme.FB_LEGACY_WHITE,
            id = VisualTheme.FB_LEGACY_WHITE.id,
            displayName = VisualTheme.FB_LEGACY_WHITE.displayName,
            supportedProfiles = setOf(
                OutputProfile.REEL_9X16,
                OutputProfile.SHORTS_9X16
            ),
            defaultProfile = OutputProfile.REEL_9X16,
            palette = ThemePalette(
                primaryHex = "#FFD800",
                backgroundHex = "#FFFFFF",
                backgroundGradientHex = listOf("#FFFFFF"),
                accentHex = "#FF5376",
                cardHex = "#FFF7ED",
                textHex = "#C0392B",
                highlightHex = "#E50914",
                correctHex = "#22C55E",
                footerHex = "#FF5376"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Poppins", "Mukta"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 52,
                questionMaxPx = 60,
                optionMinPx = 40,
                optionMaxPx = 52,
                titleMaxPx = 50,
                explanationMaxPx = 34
            ),
            safeZone = SafeZoneInsets(
                topPx = 220,
                bottomPx = 385,
                leftPx = 60,
                rightPx = 60
            ),
            defaults = mapOf(
                "topBarHeight" to "220",
                "timerTrackY" to "1380",
                "timerFillHex" to "#DC2626",
                "brandBarRangeY" to "1430..1535",
                "tappingHandAnchor" to "860,1485"
            )
        ),

        // 8. fb_legacy_ai_feed
        ThemeSpec(
            theme = VisualTheme.FB_LEGACY_AI_FEED,
            id = VisualTheme.FB_LEGACY_AI_FEED.id,
            displayName = VisualTheme.FB_LEGACY_AI_FEED.displayName,
            supportedProfiles = setOf(OutputProfile.FEED_1X1),
            defaultProfile = OutputProfile.FEED_1X1,
            palette = ThemePalette(
                primaryHex = "#FACC15",
                backgroundHex = "#020617",
                backgroundGradientHex = listOf("#0F172A", "#020617"),
                accentHex = "#38BDF8",
                cardHex = "#1E293B",
                textHex = "#FFFFFF",
                highlightHex = "#E11D48",
                correctHex = "#10B981",
                footerHex = "#1E1B4B"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Poppins"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 30,
                questionMaxPx = 36,
                optionMinPx = 24,
                optionMaxPx = 28,
                titleMaxPx = 32,
                explanationMaxPx = 24
            ),
            safeZone = SafeZoneInsets(
                topPx = 40,
                bottomPx = 140,
                leftPx = 50,
                rightPx = 50
            ),
            defaults = mapOf(
                "badgeColors" to "#ef4444,#3b82f6,#f59e0b,#10b981",
                "optionMaxChars" to "22",
                "gridLayout" to "2x2"
            )
        ),

        // 9. standard_slideshow
        ThemeSpec(
            theme = VisualTheme.STANDARD_SLIDESHOW,
            id = VisualTheme.STANDARD_SLIDESHOW.id,
            displayName = VisualTheme.STANDARD_SLIDESHOW.displayName,
            supportedProfiles = setOf(
                OutputProfile.LONG_16X9,
                OutputProfile.SHORTS_9X16
            ),
            defaultProfile = OutputProfile.LONG_16X9,
            palette = ThemePalette(
                primaryHex = "#22D3EE",
                backgroundHex = "#0B1220",
                backgroundGradientHex = listOf("#0B1220", "#131A2E", "#1A2340"),
                accentHex = "#F59E0B",
                cardHex = "#131A2E",
                textHex = "#F4F6FB",
                highlightHex = "#A78BFA",
                correctHex = "#34D399",
                footerHex = "#070B16"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Poppins", "Mukta"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 40,
                questionMaxPx = 96,
                optionMinPx = 36,
                optionMaxPx = 40,
                titleMaxPx = 96,
                explanationMaxPx = 38
            ),
            safeZone = SafeZoneInsets(
                topPx = 90,
                bottomPx = 120,
                leftPx = 110,
                rightPx = 110
            ),
            defaults = mapOf(
                "rotatingAccents" to "#22d3ee,#f59e0b,#a78bfa,#34d399,#f472b6,#60a5fa",
                "fadeTransitionSec" to "0.5",
                "subtitleHex" to "#B9C2D8"
            )
        ),

        // 10. youtube_thumbnail_quiz
        ThemeSpec(
            theme = VisualTheme.YOUTUBE_THUMBNAIL_QUIZ,
            id = VisualTheme.YOUTUBE_THUMBNAIL_QUIZ.id,
            displayName = VisualTheme.YOUTUBE_THUMBNAIL_QUIZ.displayName,
            supportedProfiles = setOf(OutputProfile.LONG_16X9),
            defaultProfile = OutputProfile.LONG_16X9,
            palette = ThemePalette(
                primaryHex = "#FFD700",
                backgroundHex = "#0B132B",
                backgroundGradientHex = listOf("#0B132B", "#1C2541", "#0A0E1A"),
                accentHex = "#D32F2F",
                cardHex = "#111B30",
                textHex = "#FFFFFF",
                highlightHex = "#FFEA00",
                correctHex = "#00E676",
                footerHex = "#D32F2F"
            ),
            fontFamilies = listOf("Noto Sans Devanagari", "Poppins", "Baloo 2"),
            typographyBounds = ThemeTypographyBounds(
                questionMinPx = 52,
                questionMaxPx = 64,
                optionMinPx = 30,
                optionMaxPx = 38,
                titleMaxPx = 68,
                explanationMaxPx = 36
            ),
            safeZone = SafeZoneInsets(
                topPx = 14,
                bottomPx = 26,
                leftPx = 50,
                rightPx = 50
            ),
            defaults = mapOf(
                "thumbnailWidth" to "1280",
                "thumbnailHeight" to "720",
                "outerBorderHex" to "#FFD700",
                "stampBgHex" to "#D32F2F"
            )
        )
    )

    private val byTheme: Map<VisualTheme, ThemeSpec> = all.associateBy { it.theme }
    private val byId: Map<String, ThemeSpec> = all.associateBy { it.id }

    fun get(theme: VisualTheme): ThemeSpec = byTheme.getValue(theme)

    fun findById(id: String): ThemeSpec? = byId[id]
}
