package com.examiq.studio.core.contracts

import com.examiq.studio.core.model.OAuthConnectionStatus
import com.examiq.studio.core.model.OAuthLaunchSpec
import com.examiq.studio.core.model.PrerequisiteCheckResult
import com.examiq.studio.core.model.PublishReceipt
import com.examiq.studio.core.model.PublishRequest
import com.examiq.studio.core.model.SocialPlatform

interface SocialPublisher {
    val platform: SocialPlatform
    suspend fun checkPrerequisites(): PrerequisiteCheckResult
    suspend fun publish(request: PublishRequest): Result<PublishReceipt>
}

interface OAuthSessionManager {
    fun buildAuthIntent(platform: SocialPlatform): OAuthLaunchSpec
    suspend fun handleAuthCallback(platform: SocialPlatform, callbackUri: String): Result<OAuthConnectionStatus>
    suspend fun refreshIfNeeded(platform: SocialPlatform): Result<String>
}
