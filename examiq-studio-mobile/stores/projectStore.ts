import { create } from 'zustand';
import { VideoProject } from '@/types';

interface ProjectStoreState {
  projects: VideoProject[];
  setProjects: (projects: VideoProject[]) => void;
  addProject: (project: VideoProject) => void;
  updateProject: (project: VideoProject) => void;
  removeProject: (id: string) => void;
  getProject: (id: string) => VideoProject | undefined;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projects: [],
  
  setProjects: (projects) => set({ projects }),
  
  addProject: (project) => set(state => ({ 
    projects: [project, ...state.projects] 
  })),
  
  updateProject: (project) => set(state => ({
    projects: state.projects.map(p => p.id === project.id ? project : p)
  })),
  
  removeProject: (id) => set(state => ({
    projects: state.projects.filter(p => p.id !== id)
  })),
  
  getProject: (id) => get().projects.find(p => p.id === id),
}));