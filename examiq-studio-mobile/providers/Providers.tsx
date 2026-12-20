import React, { createContext, useContext, ReactNode } from 'react';
import { useProjects as useProjectsHook } from '@/hooks/useProjects';
import { useRender as useRenderHook } from '@/hooks/useRender';
import { usePublish as usePublishHook } from '@/hooks/usePublish';
import { useVoiceGeneration as useVoiceGenerationHook } from '@/hooks/useRender';
import { useSlideRenderer as useSlideRendererHook } from '@/hooks/useRender';

interface AppContextType {
  projects: ReturnType<typeof useProjectsHook>;
  render: ReturnType<typeof useRenderHook>;
  publish: ReturnType<typeof usePublishHook>;
  voice: ReturnType<typeof useVoiceGenerationHook>;
  slides: ReturnType<typeof useSlideRendererHook>;
}

const AppContext = createContext<AppContextType | null>(null);

export function Providers({ children }: { children: ReactNode }) {
  const projects = useProjectsHook();
  const render = useRenderHook();
  const publish = usePublishHook();
  const voice = useVoiceGenerationHook();
  const slides = useSlideRendererHook();

  return (
    <AppContext.Provider value={{ projects, render, publish, voice, slides }}>
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within Providers');
  }
  return context;
}

export { ThemeProvider, useTheme } from '@/hooks/useTheme';