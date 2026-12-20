package com.examiq.studio.core.contracts

import kotlinx.coroutines.flow.StateFlow

enum class ExecutionMode {
    LOCAL_SERVERLESS,
    REMOTE_SERVER
}

interface ExecutionModeProvider {
    val activeMode: StateFlow<ExecutionMode>
    val serverEndpoint: StateFlow<String?>
    suspend fun setMode(mode: ExecutionMode, serverEndpoint: String? = null)
}
