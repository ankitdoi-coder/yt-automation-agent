import * as FileSystem from 'expo-file-system/legacy';
import { runFFmpeg, writeFFmpegFile, readFFmpegFile, concatFrames, mixAudio, loudnormTwoPass, detectSilence, createSilence, getVideoInfo } from './ffmpeg';
import { renderSlideToBase64 } from '../themeEngine';
import { OutputProfile, SlideRenderResult, SlideKind, QuizQuestion } from '@/types';
import { FrameExtractor, FrameData, SlideDuration, generateQuizSequence, DurationConfig, FrameSequenceItem } from '../render/frameExtractor';
import { audioAligner, AlignmentResult, bestAlignQuizSegments, segmentsToSlideDurations, extractAudioEnvelope } from '../audioAligner';

/**
 * VideoComposer - Orchestrates complete video generation pipeline
 * Frames + Audio → MP4 with QA checks
 */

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

export interface VideoCompositionResult {
  outputPath: string;
  durationMs: number;
  width: number;
  height: number;
  alignment: AlignmentResult;
  slideDurations: number[];
  qaReport?: TechnicalQaReport;
  success: boolean;
  error?: string;
}

export interface TechnicalQaReport {
  passed: boolean;
  width: number;
  height: number;
  durationMs: number;
  maxSilenceGapMs: number;
  measuredLufs: number;
  audioPresent: boolean;
  moovBeforeMdat: boolean;
  failures: string[];
}

/**
 * Main video composition function
 */
export async function composeQuizVideo(
  projectId: string,
  slides: SlideRenderResult[],
  voiceAudioPath: string,
  profile: OutputProfile,
  outputPath: string,
  config: CompositionConfig = defaultConfig(),
  questions: QuizQuestion[] = [],
  bgmPath?: string,
  tickPath?: string,
  dingPath?: string,
  onProgress?: (progress: number, step: string) => void
): Promise<VideoCompositionResult> {
  const tempDir = `${FileSystem.cacheDirectory}video_${projectId}/`;
  await FileSystem.makeDirectoryAsync(tempDir, { intermediates: true });

  try {
    // Step 1: Save slide frames
    onProgress?.(0.1, 'Saving slide frames...');
    await saveSlideFrames(slides, tempDir);

    // Step 2: Generate frame sequence with durations
    onProgress?.(0.2, 'Generating frame sequence...');
    const frameSequence = generateFrameSequence(slides, profile);

    // Step 3: Extract audio envelope and align segments
    onProgress?.(0.3, 'Analyzing audio...');
    const alignment = await alignAudio(voiceAudioPath, questions, profile);

    // Step 4: Compute slide durations from alignment
    onProgress?.(0.4, 'Computing slide durations...');
    const slideDurations = computeSlideDurations(alignment, config);

    // Step 5: Create video from frames
    onProgress?.(0.5, 'Rendering video from frames...');
    const rawVideoPath = `${tempDir}raw_video.mp4`;
    await renderVideoFromFrames(frameSequence, slideDurations, profile, rawVideoPath, onProgress);

    // Step 6: Mix audio tracks
    onProgress?.(0.6, 'Mixing audio tracks...');
    const mixedAudioPath = `${tempDir}mixed_audio.wav`;
    await mixAudioTracks(
      voiceAudioPath,
      bgmPath,
      tickPath,
      dingPath,
      mixedAudioPath,
      config,
      slideDurations,
      alignment
    );

    // Step 7: Normalize audio loudness
    onProgress?.(0.7, 'Normalizing audio loudness...');
    const normalizedAudioPath = `${tempDir}normalized_audio.wav`;
    await loudnormTwoPass(mixedAudioPath, normalizedAudioPath, -14, -1.5, 11);

    // Step 8: Combine video and audio
    onProgress?.(0.8, 'Combining video and audio...');
    await combineVideoAudio(rawVideoPath, normalizedAudioPath, outputPath);

    // Step 9: Run QA checks
    onProgress?.(0.9, 'Running quality checks...');
    const qaReport = await runQaChecks(outputPath, profile);

    // Step 10: Finalize
    onProgress?.(1.0, 'Complete!');

    const videoInfo = await getVideoInfo(outputPath);

    return {
      outputPath,
      durationMs: videoInfo.durationSec * 1000,
      width: videoInfo.width,
      height: videoInfo.height,
      alignment,
      slideDurations,
      qaReport,
      success: true,
    };
  } catch (error: any) {
    return {
      outputPath,
      durationMs: 0,
      width: 0,
      height: 0,
      alignment: { segments: [], introEndSec: 0, success: false, threshold: 0.022, badCount: 999 },
      slideDurations: [],
      success: false,
      error: error.message,
    };
  }
}

function defaultConfig(): CompositionConfig {
  return {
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
}

async function saveSlideFrames(slides: SlideRenderResult[], tempDir: string): Promise<void> {
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const base64 = slide.bitmapBase64.replace(/^data:image\/png;base64,/, '');
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let j = 0; j < binary.length; j++) {
      bytes[j] = binary.charCodeAt(j);
    }
    const filePath = `${tempDir}slide_${i.toString().padStart(5, '0')}.png`;
    await FileSystem.writeAsStringAsync(filePath, base64, { encoding: 'base64' });
  }
}

function generateFrameSequence(
  slides: SlideRenderResult[],
  profile: OutputProfile
): FrameSequenceItem[] {
  const sequence: FrameSequenceItem[] = [];
  
  for (let i = 0; i < slides.length; i++) {
    const slide = slides[i];
    const framePath = `slide_${i.toString().padStart(5, '0')}.png`;
    
    // Duration will be set later from alignment
    sequence.push({
      framePath,
      durationSec: 3, // Default, will be overwritten
      slideKind: slide.slideKind,
      questionNumber: slide.questionNumber,
    });
  }
  
  return sequence;
}

async function alignAudio(
  voiceAudioPath: string,
  questions: QuizQuestion[],
  profile: OutputProfile
): Promise<AlignmentResult> {
  // Extract audio envelope
  const envelope = await extractAudioEnvelope(voiceAudioPath);
  
  // Get total duration
  const videoInfo = await getVideoInfo(voiceAudioPath);
  const totalDuration = videoInfo.durationSec;
  
  // Convert questions to alignment format
  const alignmentQuestions = questions.map(q => ({
    question: q.question,
    options: q.options,
    answerIndex: q.answerIndex,
  }));
  
  // Run best alignment
  const alignment = bestAlignQuizSegments(alignmentQuestions, new Float32Array(envelope.envelope), totalDuration, {
    introText: '', // Would be passed from project
  });
  
  return alignment;
}

function computeSlideDurations(alignment: AlignmentResult, config: CompositionConfig): number[] {
  const speed = config.targetSpeed || 1.0;
  return segmentsToSlideDurations(alignment.segments, speed, { introEnd: alignment.introEndSec });
}

async function renderVideoFromFrames(
  frameSequence: FrameSequenceItem[],
  slideDurations: number[],
  profile: OutputProfile,
  outputPath: string,
  onProgress?: (progress: number, step: string) => void
): Promise<void> {
  // Update frame durations
  const framesWithDuration = frameSequence.map((frame, i) => ({
    ...frame,
    durationSec: slideDurations[i] || 3,
  }));

  // Create concat file
  const concatContent = framesWithDuration.map(f => 
    `file '${f.framePath}'\nduration ${f.durationSec}`
  ).join('\n') + `\nfile '${framesWithDuration[framesWithDuration.length - 1].framePath}'`;
  
  const concatFile = `${FileSystem.cacheDirectory}concat_${Date.now()}.txt`;
  await FileSystem.writeAsStringAsync(concatFile, concatContent);

  // Copy frames to FFmpeg FS
  // In real implementation, copy all frame files to FFmpeg FS

  // Run FFmpeg concat
  const { width, height, fps } = getProfileSpecs(profile);
  
  await runFFmpeg([
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatFile,
    '-vsync', 'vfr',
    '-r', fps.toString(),
    '-pix_fmt', 'yuv420p',
    '-c:v', 'libx264',
    '-crf', '18',
    '-preset', 'medium',
    '-s', `${width}x${height}`,
    '-movflags', '+faststart',
    `${FileSystem.cacheDirectory}raw_video.mp4`,
  ], (p) => {
    // Progress callback
  });

  // Copy result to output path
  // await FileSystem.copyAsync({ from: ..., to: outputPath });
}

async function mixAudioTracks(
  voicePath: string,
  bgmPath: string | undefined,
  tickPath: string | undefined,
  dingPath: string | undefined,
  outputPath: string,
  config: CompositionConfig,
  slideDurations: number[],
  alignment: AlignmentResult
): Promise<void> {
  const inputs: { path: string; volume: number }[] = [
    { path: voicePath, volume: 1.0 },
  ];

  if (config.enableBgm && bgmPath) {
    inputs.push({ path: bgmPath, volume: config.bgmVolume });
  }

  if (config.enableTickTock && tickPath) {
    inputs.push({ path: tickPath, volume: config.tickVolume });
  }

  if (config.enableDing && dingPath) {
    inputs.push({ path: dingPath, volume: config.dingVolume });
  }

  await mixAudio(inputs, `${FileSystem.cacheDirectory}mixed_audio.wav`, false);
}

async function combineVideoAudio(videoPath: string, audioPath: string, outputPath: string): Promise<void> {
  await runFFmpeg([
    '-y',
    '-i', videoPath,
    '-i', audioPath,
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '128k',
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-shortest',
    '-movflags', '+faststart',
    outputPath,
  ]);
}

async function runQaChecks(videoPath: string, profile: OutputProfile): Promise<TechnicalQaReport> {
  const failures: string[] = [];
  const videoInfo = await getVideoInfo(videoPath);

  // Check resolution
  const { width, height } = getProfileSpecs(profile);
  if (videoInfo.width !== width || videoInfo.height !== height) {
    failures.push(`Resolution mismatch: expected ${width}x${height}, got ${videoInfo.width}x${videoInfo.height}`);
  }

  // Check duration
  const durationMs = videoInfo.durationSec * 1000;
  const minDuration = 15000;
  const maxDuration = profile === 'long-16x9' ? 1200000 : 90000;
  if (durationMs < minDuration || durationMs > maxDuration) {
    failures.push(`Duration out of range: ${durationMs}ms`);
  }

  // Check silence gaps
  const maxSilenceGapMs = await checkMaxSilenceGap(videoPath);
  if (maxSilenceGapMs > 1200) {
    failures.push(`Max silence gap: ${maxSilenceGapMs}ms`);
  }

  // Check loudness
  const measuredLufs = await measureLoudness(videoPath);
  if (measuredLufs < -19 || measuredLufs > -10) {
    failures.push(`Loudness out of range: ${measuredLufs} LUFS`);
  }

  // Check audio presence
  const audioPresent = await checkAudioPresent(videoPath);
  if (!audioPresent) {
    failures.push('No audio track found');
  }

  // Check moov atom
  const moovBeforeMdat = await checkMoovPosition(videoPath);
  if (!moovBeforeMdat) {
    failures.push('moov atom not before mdat (faststart required)');
  }

  return {
    passed: failures.length === 0,
    width: videoInfo.width,
    height: videoInfo.height,
    durationMs,
    maxSilenceGapMs,
    measuredLufs,
    audioPresent,
    moovBeforeMdat,
    failures,
  };
}

async function checkMaxSilenceGap(videoPath: string): Promise<number> {
  // Extract audio and detect silences
  const tempAudio = `${FileSystem.cacheDirectory}qa_audio.wav`;
  await runFFmpeg([
    '-y', '-i', videoPath,
    '-vn', '-acodec', 'pcm_s16le', '-ar', '24000', '-ac', '1',
    tempAudio,
  ]);

  const silences = await detectSilence(tempAudio, -40, 0.15);
  await FileSystem.deleteAsync(tempAudio, { idempotent: true });

  return silences.length > 0 ? Math.max(...silences.map(s => s.duration * 1000)) : 0;
}

async function measureLoudness(videoPath: string): Promise<number> {
  const tempAudio = `${FileSystem.cacheDirectory}qa_loudness.wav`;
  await runFFmpeg([
    '-y', '-i', videoPath,
    '-vn', '-acodec', 'pcm_s16le', '-ar', '44100', '-ac', '2',
    tempAudio,
  ]);

  const result = await runFFmpeg([
    '-y', '-i', tempAudio,
    '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json',
    '-f', 'null', '-',
  ]);

  await FileSystem.deleteAsync(tempAudio, { idempotent: true });

  const stats = parseLoudnormStats(result.stderr);
  return parseFloat(stats.input_i || '-100');
}

function parseLoudnormStats(stderr: string): any {
  const stats: Record<string, string> = {};
  const jsonStart = stderr.indexOf('{');
  const jsonEnd = stderr.lastIndexOf('}') + 1;
  
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    const jsonStr = stderr.substring(jsonStart, jsonEnd);
    try {
      return JSON.parse(jsonStr);
    } catch {}
  }
  return { input_i: '-100' };
}

async function checkAudioPresent(videoPath: string): Promise<boolean> {
  try {
    await runFFmpeg([
      '-y', '-i', videoPath,
      '-map', '0:a:0', '-f', 'null', '-',
    ]);
    return true;
  } catch {
    return false;
  }
}

async function checkMoovPosition(videoPath: string): Promise<boolean> {
  try {
    const result = await runFFmpeg([
      '-y', '-i', videoPath,
      '-v', 'error',
      '-show_entries', 'format=movflags',
      '-of', 'default=noprint_wrappers=1:nokey=1',
    ]);
    return result.stdout.toLowerCase().includes('faststart');
  } catch {
    return false;
  }
}

function getProfileSpecs(profile: OutputProfile): { width: number; height: number; fps: number } {
  const specs: Record<string, { width: number; height: number; fps: number }> = {
    'shorts-9x16': { width: 1080, height: 1920, fps: 30 },
    'reel-9x16': { width: 1080, height: 1920, fps: 30 },
    'feed-4x5': { width: 1080, height: 1350, fps: 30 },
    'feed-1x1': { width: 1080, height: 1080, fps: 30 },
    'long-16x9': { width: 1920, height: 1080, fps: 30 },
  };
  return specs[profile] || specs['shorts-9x16'];
}