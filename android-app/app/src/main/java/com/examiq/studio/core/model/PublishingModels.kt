package com.examiq.studio.core.model

import java.io.File

enum class SocialPlatform {
    YOUTUBE,
    FACEBOOK,
    INSTAGRAM,
    ZERNIO,
    EXPORT_BUNDLE_TELEGRAM
}

enum class PrivacyStatus {
    PUBLIC,
    PRIVATE,
    UNLISTED,
    SCHEDULED,
    DRAFT
}

data class PrerequisiteCheckResult(
    val ready: Boolean,
    val platform: SocialPlatform,
    val missingItems: List<String> = emptyList(),
    val warnings: List<String> = emptyList()
)

data class PublishRequest(
    val platform: SocialPlatform,
    val mp4File: File,
    val carouselImages: List<File> = emptyList(),
    val thumbnailFile: File? = null,
    val captionFile: File? = null,
    val title: String,
    val descriptionOrCaption: String,
    val tags: List<String> = emptyList(),
    val categoryId: String = "27",
    val languageCode: String = "hi",
    val privacyStatus: PrivacyStatus = PrivacyStatus.PUBLIC,
    val scheduledPublishAtIso: String? = null,
    val isShortOrReel: Boolean = true,
    val shareToFeed: Boolean = true,
    val containsSyntheticMedia: Boolean = true,
    val postEngagementComment: Boolean = true,
    val techQaPassed: Boolean = false,
    val factQaPassed: Boolean = false
)

data class PublishReceipt(
    val platform: SocialPlatform,
    val remoteId: String,
    val remoteUrl: String? = null,
    val privacyObserved: String? = null,
    val commentPostedId: String? = null,
    val warnings: List<String> = emptyList(),
    val publishedAtEpochMs: Long = 0L
)

data class OAuthLaunchSpec(
    val platform: SocialPlatform,
    val authorizationUrl: String,
    val redirectUri: String,
    val state: String,
    val codeVerifier: String? = null,
    val scopes: List<String>
)

data class OAuthConnectionStatus(
    val platform: SocialPlatform,
    val connected: Boolean,
    val accountDisplayName: String? = null,
    val grantedScopes: List<String> = emptyList(),
    val expiresAtEpochMs: Long? = null
)
