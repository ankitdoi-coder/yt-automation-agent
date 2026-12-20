package com.examiq.studio.core.model

enum class QuizDifficulty {
    EASY,
    MEDIUM,
    HARD
}

data class QuizQuestion(
    val id: String,
    val question: String,
    val options: List<String>,
    val answerIndex: Int,
    val explanation: String,
    val category: String,
    val difficulty: QuizDifficulty = QuizDifficulty.MEDIUM,
    val source: String = "",
    val visualPrompt: String? = null,
    val isCommentChallenge: Boolean = false
)

data class QuizGenerationRequest(
    val topic: String,
    val category: String,
    val questionCount: Int = 10,
    val languageCode: String = "hi",
    val includeVisualPrompts: Boolean = false,
    val commentChallengeLast: Boolean = true,
    val verifyWithSecondPass: Boolean = true
)

data class FactQaReport(
    val passed: Boolean,
    val verifiedCount: Int,
    val repairedCount: Int,
    val minConfidence: Float,
    val issues: List<String> = emptyList()
)

data class VerifiedQuizResult(
    val questions: List<QuizQuestion>,
    val voiceScript: String,
    val modelUsed: String,
    val factQa: FactQaReport,
    val deduplicatedOutCount: Int = 0
)

enum class ProjectStatus {
    DRAFT,
    GENERATING,
    NEEDS_REVIEW,
    APPROVED,
    SCHEDULED,
    PUBLISHED,
    FAILED
}

data class SceneItem(
    val id: String,
    val index: Int,
    val label: String,
    val narrationText: String,
    val visualPrompt: String? = null,
    val imageFilePath: String? = null,
    val videoClipFilePath: String? = null,
    val slidePngFilePath: String? = null,
    val durationMs: Long = 0L,
    val locked: Boolean = false
)

data class VideoProject(
    val id: String,
    val title: String,
    val topic: String,
    val mode: VideoMode,
    val tone: VideoTone,
    val length: VideoLength,
    val theme: VisualTheme,
    val outputProfile: OutputProfile,
    val status: ProjectStatus = ProjectStatus.DRAFT,
    val questions: List<QuizQuestion> = emptyList(),
    val scenes: List<SceneItem> = emptyList(),
    val outputMp4Path: String? = null,
    val thumbnailPath: String? = null,
    val srtPath: String? = null,
    val createdAtEpochMs: Long = 0L,
    val updatedAtEpochMs: Long = 0L
)
