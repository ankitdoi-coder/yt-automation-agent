package com.examiq.studio.core.contracts

import com.examiq.studio.core.model.AiTextRequest
import com.examiq.studio.core.model.AiTextResponse
import com.examiq.studio.core.model.ImageGenRequest
import com.examiq.studio.core.model.QuizGenerationRequest
import com.examiq.studio.core.model.TtsAudioResult
import com.examiq.studio.core.model.TtsRequest
import com.examiq.studio.core.model.VerifiedQuizResult
import com.examiq.studio.core.model.VideoClipRequest
import com.examiq.studio.core.model.VideoClipResult
import java.io.File

interface AiTextService {
    suspend fun generateText(request: AiTextRequest): Result<AiTextResponse>
}

interface QuizGeneratorService {
    suspend fun generateAndVerifyQuiz(request: QuizGenerationRequest): Result<VerifiedQuizResult>
}

interface TtsService {
    suspend fun synthesize(request: TtsRequest, outputWavFile: File): Result<TtsAudioResult>
}

interface ImageGenerationService {
    suspend fun generateImage(request: ImageGenRequest, outputFile: File): Result<File>
}

interface VideoClipService {
    suspend fun generateClip(request: VideoClipRequest, outputFile: File): Result<VideoClipResult>
}
