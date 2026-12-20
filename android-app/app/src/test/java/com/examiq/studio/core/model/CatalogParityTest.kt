package com.examiq.studio.core.model

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class CatalogParityTest {

    @Test
    fun modeCatalog_coversAll14RequestedStylesAndSpecializedModes() {
        assertTrue("Expected at least 14 modes", ModeCatalog.all.size >= 14)

        val expectedRequiredIds = listOf(
            "tutorial",
            "explainer",
            "list",
            "review",
            "story",
            "educational",
            "informative",
            "engaging",
            "professional",
            "ethereal",
            "quiz",
            "quiz_visuals",
            "quiz_short",
            "quiz_short_no_image",
            "standalone_10_7s",
            "fb_single_q_reel",
            "fb_multi_q_reel",
            "fb_feed_carousel",
            "shorts_repurpose"
        )

        val catalogIds = ModeCatalog.all.map { it.id }.toSet()
        for (id in expectedRequiredIds) {
            assertTrue("Missing VideoMode id: $id", id in catalogIds)
            assertNotNull("ModeCatalog.findById($id) should not be null", ModeCatalog.findById(id))
        }

        assertEquals(
            setOf(ShortsRepurposeLayout.BLUR, ShortsRepurposeLayout.CROP, ShortsRepurposeLayout.STACKED),
            ShortsRepurposeLayout.entries.toSet()
        )
        assertEquals(
            setOf(VideoLength.SHORT, VideoLength.MEDIUM, VideoLength.LONG),
            VideoLength.entries.toSet()
        )
    }

    @Test
    fun outputProfiles_andThumbnailSpec_matchExactDimensionsAndFps() {
        assertEquals(5, OutputProfile.entries.size)

        assertEquals(1080, OutputProfile.SHORTS_9X16.width)
        assertEquals(1920, OutputProfile.SHORTS_9X16.height)
        assertEquals(1080, OutputProfile.REEL_9X16.width)
        assertEquals(1920, OutputProfile.REEL_9X16.height)
        assertEquals(1080, OutputProfile.FEED_4X5.width)
        assertEquals(1350, OutputProfile.FEED_4X5.height)
        assertEquals(1080, OutputProfile.FEED_1X1.width)
        assertEquals(1080, OutputProfile.FEED_1X1.height)
        assertEquals(1920, OutputProfile.LONG_16X9.width)
        assertEquals(1080, OutputProfile.LONG_16X9.height)

        OutputProfile.entries.forEach { profile ->
            assertEquals("Expected 30fps for ${profile.id}", 30, profile.fps)
        }

        val thumb = ThumbnailSpec()
        assertEquals(1280, thumb.width)
        assertEquals(720, thumb.height)
        assertEquals("16:9", thumb.aspectRatio)
        assertEquals(2L * 1024L * 1024L, thumb.maxFileSizeBytes)
    }

    @Test
    fun themeCatalog_coversAll10ThemesWithValidPalettesFontsAndSafeZones() {
        assertEquals(10, ThemeCatalog.all.size)
        assertEquals(VisualTheme.entries.toSet(), ThemeCatalog.all.map { it.theme }.toSet())

        val hexRegex = Regex("^#[0-9A-Fa-f]{6}$")
        for (spec in ThemeCatalog.all) {
            assertTrue("Empty fontFamilies on ${spec.id}", spec.fontFamilies.isNotEmpty())
            assertTrue("Empty supportedProfiles on ${spec.id}", spec.supportedProfiles.isNotEmpty())
            assertTrue("Invalid primaryHex on ${spec.id}", hexRegex.matches(spec.palette.primaryHex))
            assertTrue("Invalid backgroundHex on ${spec.id}", hexRegex.matches(spec.palette.backgroundHex))
            assertTrue("Invalid accentHex on ${spec.id}", hexRegex.matches(spec.palette.accentHex))
            assertTrue("Invalid cardHex on ${spec.id}", hexRegex.matches(spec.palette.cardHex))
            assertTrue("Invalid textHex on ${spec.id}", hexRegex.matches(spec.palette.textHex))
            assertTrue("Invalid correctHex on ${spec.id}", hexRegex.matches(spec.palette.correctHex))
            assertTrue("SafeZone topPx >= 0 on ${spec.id}", spec.safeZone.topPx >= 0)
            assertTrue("SafeZone bottomPx >= 0 on ${spec.id}", spec.safeZone.bottomPx >= 0)
            assertTrue("SafeZone leftPx >= 0 on ${spec.id}", spec.safeZone.leftPx >= 0)
            assertTrue("SafeZone rightPx >= 0 on ${spec.id}", spec.safeZone.rightPx >= 0)
        }
    }

    @Test
    fun outputConfiguration_resolvesBrightMcqProfileOverridesCorrectly() {
        val feed4x5 = OutputConfiguration.resolve(
            mode = VideoMode.FB_SINGLE_Q_REEL,
            theme = VisualTheme.BRIGHT_MCQ,
            profile = OutputProfile.FEED_4X5
        )
        assertEquals(0.95f, feed4x5.scale, 0.0001f)
        assertEquals(-50, feed4x5.offsetY)
        assertTrue(feed4x5.showCtaButtons)
        assertTrue(feed4x5.hideDecorativeRing)

        val feed1x1 = OutputConfiguration.resolve(
            mode = VideoMode.FB_FEED_CAROUSEL,
            theme = VisualTheme.BRIGHT_MCQ,
            profile = OutputProfile.FEED_1X1
        )
        assertEquals(0.72f, feed1x1.scale, 0.0001f)
        assertEquals(-30, feed1x1.offsetY)
        assertFalse(feed1x1.showCtaButtons)
        assertTrue(feed1x1.hideDecorativeRing)
    }

    @Test
    fun credentialKeys_coverAll37KeysAcrossAll9GroupsWithUniqueEnvNames() {
        assertEquals(37, CredentialKey.entries.size)
        assertEquals(
            CredentialGroup.entries.toSet(),
            CredentialKey.entries.map { it.group }.toSet()
        )
        val envNames = CredentialKey.entries.map { it.envName }
        assertEquals("Duplicate envName in CredentialKey", envNames.size, envNames.toSet().size)

        assertTrue(CredentialKey.GEMINI_API_KEY.isSensitive)
        assertTrue(CredentialKey.YOUTUBE_OAUTH_REFRESH_TOKEN.isSensitive)
        assertTrue(CredentialKey.META_FB_PAGE_ACCESS_TOKEN.isSensitive)
        assertFalse(CredentialKey.META_FB_PAGE_ID.isSensitive)
        assertFalse(CredentialKey.TELEGRAM_CHAT_ID.isSensitive)
    }
}
