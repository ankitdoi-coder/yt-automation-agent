package com.examiq.studio.core.contracts

import android.graphics.Bitmap
import com.examiq.studio.core.model.AudioMixConfig
import com.examiq.studio.core.model.AudioTimeline
import com.examiq.studio.core.model.ExportedMediaUri
import com.examiq.studio.core.model.NarrationSegment
import com.examiq.studio.core.model.QaThresholds
import com.examiq.studio.core.model.SlideRenderSpec
import com.examiq.studio.core.model.TechnicalQaReport
import com.examiq.studio.core.model.VideoCompositionOutput
import com.examiq.studio.core.model.VideoCompositionPlan
import com.examiq.studio.core.model.VideoProject
import java.io.File

interface SlideRenderer {
    suspend fun renderSlide(spec: SlideRenderSpec, outputPng: File? = null): Result<Bitmap>
}

interface AudioMixer {
    suspend fun alignAndMixQuizAudio(
        segments: List<NarrationSegment>,
        config: AudioMixConfig,
        outputWav: File
    ): Result<AudioTimeline>
}

interface VideoComposer {
    suspend fun composeVideo(
        plan: VideoCompositionPlan,
        outputMp4: File,
        onProgress: (Float) -> Unit = {}
    ): Result<VideoCompositionOutput>
}

interface TechnicalQaGate {
    suspend fun validate(mp4File: File, spec: QaThresholds): TechnicalQaReport
}

interface MediaExportService {
    suspend fun exportVideoToDevice(
        mp4File: File,
        displayName: String,
        subdir: String = "ExamIQStudio"
    ): Result<ExportedMediaUri>

    suspend fun exportCarouselImages(
        images: List<File>,
        prefix: String
    ): Result<List<ExportedMediaUri>>

    suspend fun exportBundleZip(
        project: VideoProject,
        outputDir: File
    ): Result<File>
}
