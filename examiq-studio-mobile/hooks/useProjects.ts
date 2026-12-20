import { useState, useEffect, useCallback } from 'react';
import { projectRepository, VideoProject, ProjectStatus } from '@/services/storage';
import { useProjectStore } from '@/stores/projectStore';
import { serverClient } from '@/services/api/serverClient';

/**
 * Hook for managing projects list and operations
 */
export function useProjects() {
  const [projects, setProjects] = useState<VideoProject[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<ProjectStatus | null>(null);

  const { setProjects: setStoreProjects } = useProjectStore();

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = filter 
        ? projectRepository.getByStatus(filter)
        : projectRepository.getAll();
      serverClient.getServerProjects().then(({ projects: serverProjects }) => {
        if (!Array.isArray(serverProjects) || filter) return;
        for (const project of serverProjects) {
          if (!projectRepository.getById(project.id)) {
            projectRepository.create(project);
          }
        }
        const merged = projectRepository.getAll();
        setProjects(merged);
        setStoreProjects(merged);
      }).catch(() => {});
      setProjects(data);
      setStoreProjects(data);
    } catch (e: any) {
      setError(e.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [filter, setStoreProjects]);

  useEffect(() => {
    loadProjects();
  }, [loadProjects]);

  const createProject = useCallback(async (project: VideoProject) => {
    try {
      projectRepository.create(project);
      serverClient.saveServerProject(project).catch(() => null);
      await loadProjects();
      return project;
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  }, [loadProjects]);

  const updateProject = useCallback(async (project: VideoProject) => {
    try {
      projectRepository.update(project);
      serverClient.saveServerProject(project).catch(() => null);
      await loadProjects();
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  }, [loadProjects]);

  const deleteProject = useCallback(async (id: string) => {
    try {
      projectRepository.delete(id);
      serverClient.deleteServerProject(id).catch(() => null);
      await loadProjects();
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  }, [loadProjects]);

  const updateStatus = useCallback(async (id: string, status: ProjectStatus) => {
    try {
      projectRepository.updateStatus(id, status);
      await loadProjects();
    } catch (e: any) {
      setError(e.message);
      throw e;
    }
  }, [loadProjects]);

  const refresh = useCallback(() => loadProjects(), [loadProjects]);

  return {
    projects,
    loading,
    error,
    filter,
    setFilter,
    createProject,
    updateProject,
    deleteProject,
    updateStatus,
    refresh,
  };
}

/**
 * Hook for single project operations
 */
export function useProject(projectId: string | null) {
  const [project, setProject] = useState<VideoProject | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadProject = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    try {
      const data = projectRepository.getById(projectId);
      setProject(data);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    loadProject();
  }, [loadProject]);

  return { project, loading, error, refresh: loadProject };
}