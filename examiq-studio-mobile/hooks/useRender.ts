import { useState, useCallback, useEffect } from 'react';
import { renderJobRepository, RenderJob } from '@/services/storage';
import { composeQuizVideo, VideoCompositionResult, CompositionConfig } from '@/services/video/composer';
import { SlideRenderResult, OutputProfile, QuizQuestion, VisualTheme } from '@/types';
import { renderSlideToBase64 } from '@/services/themeEngine';
import { voiceScriptFormatter, formatQuizScript } from '@/services/voiceScript';
import { aiTextService } from '@/services/api/aiText';
import { ttsService } from '@/services/api/tts';
import * as FileSystem from 'expo-file-system/legacy';

/**
 * Hook for managing video rendering pipeline
 */
export function useRender() {
  const [renderJob, setRenderJob] = useState<RenderJob | null>(null);
  const [progress, setProgress] = useState(0);
  const [currentStep, setCurrentStep] = useState('');
  const [isRendering, setIsRendering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VideoCompositionResult | null>(null);

  const startRender = useCallback(async (
    projectId: string,
    slides: SlideRenderResult[],
    voiceAudioPath: string,
    profile: OutputProfile,
    outputPath: string,
    config: CompositionConfig,
    questions: QuizQuestion[] = [],
    bgmPath?: string,
    tickPath?: string,
    dingPath?: string
  ) => {
    setIsRendering(true);
    setProgress(0);
    setError(null);
    setResult(null);

    const jobId = `render_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const job: RenderJob = {
      id: jobId,
      projectId,
      status: 'running',
      progress: 0,
      currentStep: 'Initializing...',
      currentStepIndex: 0,
      startedAt: Date.now(),
    };

    renderJobRepository.create(job);
    setRenderJob(job);

    const progressCallback = (p: number, step: string) => {
      setProgress(p);
      setCurrentStep(step);
      renderJobRepository.update({
        ...job,
        progress: p,
        currentStep: step,
      });
    };

    try {
      const result = await composeQuizVideo(
        projectId,
        slides,
        voiceAudioPath,
        profile,
        outputPath,
        config,
        questions,
        undefined, // bgmPath
        undefined, // tickPath
        undefined, // dingPath
        progressCallback
      );

      const completedJob: RenderJob = {
        ...job,
        status: result.success ? 'completed' : 'failed',
        progress: 1,
        currentStep: result.success ? 'Complete' : 'Failed',
        errorMessage: result.error,
        outputFileUri: result.outputPath,
        completedAt: Date.now(),
      };

      renderJobRepository.update(completedJob);
      setRenderJob(completedJob);
      setResult(result);

      if (!result.success) {
        throw new Error(result.error || 'Render failed');
      }

      return result;
    } catch (e: any) {
      setError(e.message);
      renderJobRepository.update({
        ...job,
        status: 'failed',
        errorMessage: e.message,
      });
      throw e;
    } finally {
      setIsRendering(false);
    }
  }, []);

  const cancelRender = useCallback(() => {
    if (renderJob) {
      renderJobRepository.update({
        ...renderJob,
        status: 'failed',
        errorMessage: 'Cancelled by user',
      });
      setIsRendering(false);
    }
  }, [renderJob]);

  const retryRender = useCallback(() => {
    if (renderJob) {
      // Re-start with same parameters (would need to store params)
      setError(null);
    }
  }, [renderJob]);

  return {
    renderJob,
    progress,
    currentStep,
    isRendering,
    error,
    result,
    startRender,
    cancelRender,
    retryRender,
  };
}

/**
 * Hook for generating voice script and audio
 */
export function useVoiceGeneration() {
  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const generateVoiceScript = useCallback(async (
    questions: any[],
    options: {
      includeIntro?: boolean;
      introText?: string;
      commentChallengeLast?: boolean;
    } = {}
  ): Promise<string> => {
    setIsGenerating(true);
    setError(null);
    try {
      const script = formatQuizScript(questions, 'hi', options);
      return script;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const generateAudio = useCallback(async (
    script: string,
    languageCode: string = 'hi-IN',
    provider?: string
  ): Promise<string> => {
    setIsGenerating(true);
    setError(null);
    try {
      const result = await ttsService.generateSpeech({
        text: script,
        languageCode,
        preferredProvider: provider as any,
        speakingRate: 1.0,
      });
      return result.wavFileUri;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsGenerating(false);
    }
  }, []);

  const generateQuizAndVoiceScript = useCallback(async (
    topic: string,
    count: number = 10,
    difficulty: string = 'मध्यम',
    language: string = 'हिंदी',
    commentChallengeLast: boolean = false,
    introText: string = ''
  ) => {
    setIsGenerating(true);
    setError(null);
    try {
      const result = await aiTextService.generateText({
        prompt: `Generate ${count} quiz questions about ${topic} in ${language}`,
        maxTokens: 4096,
        temperature: 0.7,
        jsonMode: false,
      });
      // This would use the quizGenerator service
      return result;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsGenerating(false);
    }
  }, []);

  return {
    isGenerating,
    progress,
    error,
    generateVoiceScript,
    generateAudio,
    generateQuizAndVoiceScript,
  };
}

/**
 * Hook for rendering slides to bitmaps
 */
export function useSlideRenderer() {
  const [isRendering, setIsRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [slides, setSlides] = useState<SlideRenderResult[]>([]);
  const [error, setError] = useState<string | null>(null);

  const renderSlides = useCallback(async (
    projectId: string,
    questions: any[],
    profile: any,
    theme: any,
    brand: any
  ): Promise<SlideRenderResult[]> => {
    setIsRendering(true);
    setProgress(0);
    setError(null);
    const results: SlideRenderResult[] = [];

    try {
      for (let i = 0; i < questions.length; i++) {
        const q = questions[i];
        
        // Question slide
        const qSlide = await renderSlideToBase64(theme, profile, {
          theme,
          profile,
          slideKind: 'quiz_question',
          titleText: q.topic || '',
          partLabel: q.partLabel || '',
          seriesLabel: q.seriesLabel || '',
          questionNumber: i + 1,
          questionText: q.question,
          options: q.options,
          correctIndex: q.answerIndex,
          explanationText: q.explanation,
          brand,
        });
        results.push({
          id: `${q.id}_q`,
          slideKind: 'quiz_question',
          questionNumber: i + 1,
          width: profile.width,
          height: profile.height,
          bitmapBase64: qSlide,
          theme,
        });

        setProgress((i + 0.5) / questions.length);

        // Answer slide
        const aSlide = await renderSlideToBase64(theme, profile, {
          theme,
          profile,
          slideKind: 'quiz_answer',
          titleText: q.topic || '',
          partLabel: q.partLabel || '',
          seriesLabel: q.seriesLabel || '',
          questionNumber: i + 1,
          questionText: q.question,
          options: q.options,
          correctIndex: q.answerIndex,
          explanationText: q.explanation,
          brand,
        });
        results.push({
          id: `${q.id}_a`,
          slideKind: 'quiz_answer',
          questionNumber: i + 1,
          width: profile.width,
          height: profile.height,
          bitmapBase64: aSlide,
          theme,
        });

        setProgress((i + 1) / questions.length);
      }

      // Add hook slide
      const hookSlide = await renderSlideToBase64(theme, profile, {
        theme,
        profile,
        slideKind: 'hook_title',
        titleText: (questions[0] as any)?.topic || 'Quiz',
        questionNumber: 0,
        questionText: '',
        options: [],
        correctIndex: -1,
        brand,
      });
      results.unshift({
        id: 'hook',
        slideKind: 'hook_title',
        questionNumber: 0,
        width: profile.width,
        height: profile.height,
        bitmapBase64: hookSlide,
        theme,
      });

      // Add CTA slide
      const ctaSlide = await renderSlideToBase64(theme, profile, {
        theme,
        profile,
        slideKind: 'cta_outro',
        titleText: '',
        questionNumber: 0,
        questionText: '',
        options: [],
        correctIndex: -1,
        brand,
      });
      results.push({
        id: 'cta',
        slideKind: 'cta_outro',
        questionNumber: 0,
        width: profile.width,
        height: profile.height,
        bitmapBase64: ctaSlide,
        theme,
      });

      setSlides(results);
      return results;
    } catch (e: any) {
      setError(e.message);
      throw e;
    } finally {
      setIsRendering(false);
    }
  }, []);

  const renderSingleSlide = useCallback(async (
    theme: VisualTheme,
    profile: any,
    spec: any
  ) => {
    return renderSlideToBase64(theme, profile, spec);
  }, []);

  return {
    isRendering,
    progress,
    slides,
    error,
    renderSlides,
    renderSingleSlide,
  };
}