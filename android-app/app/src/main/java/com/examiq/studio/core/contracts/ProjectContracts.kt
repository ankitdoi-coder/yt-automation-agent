package com.examiq.studio.core.contracts

import com.examiq.studio.core.model.ProjectStatus
import com.examiq.studio.core.model.VideoProject
import kotlinx.coroutines.flow.Flow

interface ProjectRepository {
    fun observeAllProjects(): Flow<List<VideoProject>>
    suspend fun getProjectById(id: String): VideoProject?
    suspend fun saveProject(project: VideoProject)
    suspend fun updateStatus(id: String, status: ProjectStatus)
    suspend fun deleteProject(id: String)
}
