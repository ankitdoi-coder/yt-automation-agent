package com.examiq.studio.di

import android.content.Context
import com.examiq.studio.core.contracts.AiTextService
import com.examiq.studio.core.contracts.AudioMixer
import com.examiq.studio.core.contracts.CredentialStore
import com.examiq.studio.core.contracts.ExecutionMode
import com.examiq.studio.core.contracts.ExecutionModeProvider
import com.examiq.studio.core.contracts.ImageGenerationService
import com.examiq.studio.core.contracts.MediaExportService
import com.examiq.studio.core.contracts.OAuthSessionManager
import com.examiq.studio.core.contracts.ProjectRepository
import com.examiq.studio.core.contracts.QuizGeneratorService
import com.examiq.studio.core.contracts.SlideRenderer
import com.examiq.studio.core.contracts.SocialPublisher
import com.examiq.studio.core.contracts.TechnicalQaGate
import com.examiq.studio.core.contracts.TtsService
import com.examiq.studio.core.contracts.VideoClipService
import com.examiq.studio.core.contracts.VideoComposer
import com.examiq.studio.core.model.CredentialKey
import com.examiq.studio.core.model.ModeCatalog
import com.examiq.studio.core.model.ModeSpec
import com.examiq.studio.core.model.OutputProfile
import com.examiq.studio.core.model.SocialPlatform
import com.examiq.studio.core.model.ThemeCatalog
import com.examiq.studio.core.model.ThemeSpec
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

/**
 * Default on-device ExecutionModeProvider.
 * Starts in LOCAL_SERVERLESS and validates HTTPS endpoints before allowing REMOTE_SERVER.
 */
class LocalExecutionModeProvider : ExecutionModeProvider {
    private val _activeMode = MutableStateFlow(ExecutionMode.LOCAL_SERVERLESS)
    override val activeMode: StateFlow<ExecutionMode> = _activeMode.asStateFlow()

    private val _serverEndpoint = MutableStateFlow<String?>(null)
    override val serverEndpoint: StateFlow<String?> = _serverEndpoint.asStateFlow()

    override suspend fun setMode(mode: ExecutionMode, serverEndpoint: String?) {
        if (mode == ExecutionMode.REMOTE_SERVER) {
            val normalized = serverEndpoint?.trim()
            require(!normalized.isNullOrEmpty() && normalized.startsWith("https://")) {
                "REMOTE_SERVER mode requires a valid https:// serverEndpoint"
            }
            _serverEndpoint.value = normalized
        } else {
            _serverEndpoint.value = null
        }
        _activeMode.value = mode
    }
}

/**
 * Manual constructor DI container (zero backend server dependency).
 * M1 wires ExecutionModeProvider and domain catalogs; M2–M4 populate the service slots.
 */
class AppContainer(val applicationContext: Context) {
    val executionModeProvider: ExecutionModeProvider = LocalExecutionModeProvider()

    // M1 immutable catalogs
    val modes: List<ModeSpec> = ModeCatalog.all
    val themes: List<ThemeSpec> = ThemeCatalog.all
    val profiles: List<OutputProfile> = OutputProfile.entries
    val credentialKeys: List<CredentialKey> = CredentialKey.entries

    // M2: Encrypted storage, Room repository, AI/TTS/Media providers
    var credentialStore: CredentialStore? = null
    var projectRepository: ProjectRepository? = null
    var aiTextService: AiTextService? = null
    var quizGeneratorService: QuizGeneratorService? = null
    var ttsService: TtsService? = null
    var imageGenerationService: ImageGenerationService? = null
    var videoClipService: VideoClipService? = null

    // M3: Rendering, Audio Mixing, MP4 Composition, QA Gate, MediaStore Export
    var slideRenderer: SlideRenderer? = null
    var audioMixer: AudioMixer? = null
    var videoComposer: VideoComposer? = null
    var technicalQaGate: TechnicalQaGate? = null
    var mediaExportService: MediaExportService? = null

    // M4: Direct OAuth & Platform Publishers
    var oAuthSessionManager: OAuthSessionManager? = null
    var publishers: Map<SocialPlatform, SocialPublisher> = emptyMap()
}
