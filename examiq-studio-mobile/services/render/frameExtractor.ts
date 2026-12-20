import { SlideRenderResult, SlideKind, OutputProfile } from '@/types';
import { FrameData, SlideDuration, DurationConfig, DEFAULT_DURATION_CONFIG, FrameSequenceItem } from './frameExtractorTypes';
export type { FrameData, SlideDuration, DurationConfig, FrameSequenceItem } from './frameExtractorTypes';

/**
 * FrameExtractor - Manages frame sequence for FFmpeg video composition
 * Handles bitmap to frame file conversion with proper naming
 */

export class FrameExtractor {
  private frameCounter = 0;
  private frameFiles: FrameData[] = [];
  private outputDir: string;
  private profile: OutputProfile;

  constructor(outputDir: string, profile: OutputProfile) {
    this.outputDir = outputDir;
    this.profile = profile;
  }

  /**
   * Saves a slide bitmap as a frame file for FFmpeg
   */
  async saveFrame(
    bitmapBase64: string,
    slideKind: SlideKind,
    questionNumber: number
  ): Promise<FrameData> {
    const frameIndex = this.frameCounter++;
    const fileName = `frame_${frameIndex.toString().padStart(5, '0')}_${slideKind}_q${questionNumber}.png`;
    
    // In real implementation, save to filesystem
    // For now, return frame data
    const frameData: FrameData = {
      framePath: fileName,
      durationSec: 3, // Default, will be updated from alignment
      slideKind,
      questionNumber,
      base64: bitmapBase64,
    };
    
    this.frameFiles.push(frameData);
    return frameData;
  }

  /**
   * Saves multiple frames from slide results
   */
  async saveFrames(slides: SlideRenderResult[]): Promise<FrameData[]> {
    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      await this.saveFrame(slide.bitmapBase64, slide.slideKind, slide.questionNumber);
    }
    return this.frameFiles;
  }

  /**
   * Generates frame sequence with durations for FFmpeg concat
   */
  generateFrameSequence(slideDurations: number[]): FrameData[] {
    const sequence: FrameData[] = [];
    
    for (let i = 0; i < Math.min(slideDurations.length, this.frameFiles.length); i++) {
      sequence.push({
        ...this.frameFiles[i],
        durationSec: slideDurations[i] || 3,
      });
    }
    
    return sequence;
  }

  /**
   * Creates FFmpeg concat file content
   */
  createConcatContent(frameSequence: FrameData[]): string {
    let content = '';
    for (const frame of frameSequence) {
      content += `file '${frame.framePath}'\n`;
      content += `duration ${frame.durationSec}\n`;
    }
    // Repeat last frame
    if (frameSequence.length > 0) {
      content += `file '${frameSequence[frameSequence.length - 1].framePath}'\n`;
    }
    return content;
  }

  /**
   * Gets all frame files in order
   */
  getFrameFiles(): FrameData[] {
    return [...this.frameFiles];
  }

  /**
   * Clears all saved frames
   */
  clearFrames(): void {
    this.frameFiles = [];
    this.frameCounter = 0;
  }

  /**
   * Gets the frame count
   */
  getFrameCount(): number {
    return this.frameFiles.length;
  }
}

/**
 * FrameSequenceGenerator - Generates frame sequences for different video types
 */
export class FrameSequenceGenerator {
  /**
   * Generates frame sequence for a quiz video
   */
  static generateQuizSequence(
    questionCount: number,
    profile: OutputProfile,
    options: {
      includeHook?: boolean;
      includeCta?: boolean;
      includeCommentChallenge?: boolean;
      durations?: DurationConfig;
    } = {}
  ): SlideDuration[] {
    const { includeHook = true, includeCta = true, includeCommentChallenge = true, durations = DEFAULT_DURATION_CONFIG } = options;
    const sequence: SlideDuration[] = [];

    // Hook slide
    if (includeHook) {
      sequence.push({ slideKind: 'hook_title', questionNumber: 0, durationSec: durations.hookMs / 1000 });
    }

    // Question + Answer pairs
    for (let i = 1; i <= questionCount; i++) {
      const isLast = i === questionCount;

      sequence.push({ slideKind: 'quiz_question', questionNumber: i, durationSec: durations.questionMs / 1000 });
      
      if (durations.timerMs > 0) {
        sequence.push({ slideKind: 'quiz_timer', questionNumber: i, durationSec: durations.timerMs / 1000 });
      }
      
      sequence.push({ slideKind: 'quiz_answer', questionNumber: i, durationSec: durations.answerMs / 1000 });

      if (isLast && includeCommentChallenge) {
        sequence.push({ slideKind: 'quiz_comment_challenge', questionNumber: i, durationSec: durations.commentChallengeMs / 1000 });
      }
    }

    // CTA slide
    if (includeCta) {
      sequence.push({ slideKind: 'cta_outro', questionNumber: 0, durationSec: durations.ctaMs / 1000 });
    }

    return sequence;
  }

  /**
   * Generates frame sequence for Shorts Repurpose
   */
  static generateRepurposeSequence(
    sourceDurationMs: number,
    segmentDurationMs: number,
    profile: OutputProfile
  ): SlideDuration[] {
    const sequence: SlideDuration[] = [];
    const segments = Math.floor(sourceDurationMs / segmentDurationMs);

    for (let i = 0; i < segments; i++) {
      sequence.push({
        slideKind: 'standard_scene',
        questionNumber: i + 1,
        durationSec: segmentDurationMs / 1000,
      });
    }

    return sequence;
  }
}

export const generateQuizSequence = FrameSequenceGenerator.generateQuizSequence.bind(FrameSequenceGenerator);