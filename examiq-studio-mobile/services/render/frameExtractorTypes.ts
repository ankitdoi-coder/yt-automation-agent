import { SlideKind, OutputProfile } from '@/types';

/**
 * Frame extractor types
 */

export interface FrameData {
  framePath: string;
  durationSec: number;
  slideKind: SlideKind;
  questionNumber: number;
  base64?: string;
}

export interface SlideDuration {
  slideKind: SlideKind;
  questionNumber: number;
  durationSec: number;
}

export interface DurationConfig {
  hookMs: number;
  questionMs: number;
  timerMs: number;
  answerMs: number;
  commentChallengeMs: number;
  ctaMs: number;
}

export const DEFAULT_DURATION_CONFIG: DurationConfig = {
  hookMs: 3000,
  questionMs: 5000,
  timerMs: 0,
  answerMs: 3000,
  commentChallengeMs: 4000,
  ctaMs: 3000,
};

export interface FrameSequenceItem {
  framePath: string;
  durationSec: number;
  slideKind: SlideKind;
  questionNumber: number;
}

export interface VideoProfileSpecs {
  width: number;
  height: number;
  fps: number;
}

export function getProfileSpecs(profile: OutputProfile): VideoProfileSpecs {
  const specs: Record<OutputProfile, VideoProfileSpecs> = {
    'shorts-9x16': { width: 1080, height: 1920, fps: 30 },
    'reel-9x16': { width: 1080, height: 1920, fps: 30 },
    'feed-4x5': { width: 1080, height: 1350, fps: 30 },
    'feed-1x1': { width: 1080, height: 1080, fps: 30 },
    'long-16x9': { width: 1920, height: 1080, fps: 30 },
  };
  return specs[profile] || specs['shorts-9x16'];
}

export interface CompositionConfig {
  enableBgm: boolean;
  bgmVolume: number;
  enableTickTock: boolean;
  tickVolume: number;
  enableDing: boolean;
  dingVolume: number;
  targetLufs: number;
  targetSpeed?: number;
  maxSpeed: number;
}

export const DEFAULT_COMPOSITION_CONFIG: CompositionConfig = {
  enableBgm: true,
  bgmVolume: 0.14,
  enableTickTock: true,
  tickVolume: 0.45,
  enableDing: true,
  dingVolume: 0.38,
  targetLufs: -14.0,
  targetSpeed: undefined,
  maxSpeed: 2.5,
};