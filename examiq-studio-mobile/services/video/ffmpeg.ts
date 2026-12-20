import * as FileSystem from 'expo-file-system/legacy';
import { OutputProfile } from '@/types';

/**
 * FFmpeg wrapper for React Native/Expo.
 * Avoids static `@ffmpeg/ffmpeg` ESM worker imports that fail Metro bundling on Android.
 * Attach a WebView/native FFmpeg executor via `registerFFmpegExecutor`.
 */
export interface FFmpegLike {
  on(event: 'log', cb: (data: { message: string }) => void): void;
  on(event: 'progress', cb: (data: { progress: number }) => void): void;
  off(event: 'log', cb: (data: { message: string }) => void): void;
  off(event: 'progress', cb: (data: { progress: number }) => void): void;
  exec(args: string[]): Promise<number>;
  writeFile(path: string, data: Uint8Array | string): Promise<void>;
  readFile(path: string): Promise<Uint8Array | string>;
  deleteFile(path: string): Promise<void>;
  listDir(path: string): Promise<Array<{ name: string }>>;
}

let ffmpegInstance: FFmpegLike | null = null;

export function registerFFmpegExecutor(executor: FFmpegLike): void {
  ffmpegInstance = executor;
}

/**
 * Get registered FFmpeg instance
 */
export async function getFFmpeg(): Promise<FFmpegLike> {
  if (ffmpegInstance) return ffmpegInstance;
  throw new Error(
    'FFmpeg executor is not registered on this device. Attach a WebView or native FFmpeg bridge via registerFFmpegExecutor().'
  );
}

/**
 * Execute FFmpeg command
 */
export async function runFFmpeg(
  args: string[],
  onProgress?: (progress: number) => void
): Promise<{ stdout: string; stderr: string }> {
  const ffmpeg = await getFFmpeg();
  
  const logs: string[] = [];
  const logHandler = ({ message }: { message: string }) => {
    logs.push(message);
  };
  const progressHandler = ({ progress: p }: { progress: number }) => {
    onProgress?.(p);
  };

  ffmpeg.on('log', logHandler);
  ffmpeg.on('progress', progressHandler);

  try {
    await ffmpeg.exec(args);
    const joined = logs.join('\n');
    return { stdout: joined, stderr: joined };
  } finally {
    ffmpeg.off('log', logHandler);
    ffmpeg.off('progress', progressHandler);
  }
}

/**
 * Write file to FFmpeg virtual filesystem
 */
export async function writeFFmpegFile(path: string, data: Uint8Array | string): Promise<void> {
  const ffmpeg = await getFFmpeg();
  await ffmpeg.writeFile(path, data);
}

/**
 * Read file from FFmpeg virtual filesystem
 */
export async function readFFmpegFile(path: string): Promise<Uint8Array> {
  const ffmpeg = await getFFmpeg();
  const data = await ffmpeg.readFile(path);
  return typeof data === 'string' ? new TextEncoder().encode(data) : data;
}

/**
 * Delete file from FFmpeg virtual filesystem
 */
export async function deleteFFmpegFile(path: string): Promise<void> {
  const ffmpeg = await getFFmpeg();
  await ffmpeg.deleteFile(path);
}

/**
 * List files in FFmpeg virtual filesystem
 */
export async function listFFmpegFiles(path: string = '/'): Promise<string[]> {
  const ffmpeg = await getFFmpeg();
  const files = await ffmpeg.listDir(path);
  return files.map((f: { name: string }) => f.name);
}

/**
 * Get media duration using ffprobe
 */
export async function getMediaDuration(filePath: string): Promise<number> {
  const ffmpeg = await getFFmpeg();
  
  // Copy file to FFmpeg FS
  const fileName = `input_${Date.now()}${filePath.split('.').pop()}`;
  const fileData = await FileSystem.readAsStringAsync(filePath, { encoding: 'base64' });
  await ffmpeg.writeFile(fileName, fileData);

  try {
    const result = await runFFmpeg([
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-of', 'default=noprint_wrappers=1:nokey=1',
      '-i', fileName,
    ]);

    const duration = parseFloat(result.stdout.trim());
    return isNaN(duration) ? 0 : duration;
  } finally {
    await ffmpeg.deleteFile(fileName).catch(() => {});
  }
}

/**
 * Get video info (width, height, fps, duration)
 */
export async function getVideoInfo(filePath: string): Promise<{
  width: number;
  height: number;
  fps: number;
  durationSec: number;
}> {
  const ffmpeg = await getFFmpeg();
  
  const fileName = `input_${Date.now()}${filePath.split('.').pop()}`;
  const fileData = await FileSystem.readAsStringAsync(filePath, { encoding: 'base64' });
  await ffmpeg.writeFile(fileName, fileData);

  try {
    const result = await runFFmpeg([
      '-v', 'error',
      '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,r_frame_rate,duration',
      '-of', 'csv=p=0',
      '-i', fileName,
    ]);

    const output = result.stdout.trim();
    const parts = output.split(',');
    const width = parseInt(parts[0]) || 0;
    const height = parseInt(parts[1]) || 0;
    const fpsStr = parts[2] || '30/1';
    const durationStr = parts[3] || '0';

    const fps = parseFps(fpsStr);
    const duration = parseFloat(durationStr) || 0;

    return { width, height, fps, durationSec: duration };
  } finally {
    await ffmpeg.deleteFile(fileName).catch(() => {});
  }
}

function parseFps(fpsStr: string): number {
  const parts = fpsStr.split('/');
  if (parts.length === 2) {
    const num = parseFloat(parts[0]);
    const den = parseFloat(parts[1]);
    if (den !== 0) return num / den;
  }
  return parseFloat(fpsStr) || 30;
}

/**
 * Concatenate frames/images into video
 */
export async function concatFrames(
  framePaths: string[],
  outputPath: string,
  profile: OutputProfile,
  options: {
    fps?: number;
    pixFmt?: string;
    crf?: number;
    preset?: string;
  } = {}
): Promise<void> {
  const ffmpeg = await getFFmpeg();
  
  // Create concat file
  const concatContent = framePaths.map(p => `file '${p}'`).join('\n');
  const concatFile = `concat_${Date.now()}.txt`;
  await ffmpeg.writeFile(concatFile, concatContent);

  const { width, height, fps } = getProfileSpecs(profile);
  
  const args = [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatFile,
    '-vsync', 'vfr',
    '-r', (options.fps || fps).toString(),
    '-pix_fmt', options.pixFmt || 'yuv420p',
    '-c:v', 'libx264',
    '-crf', (options.crf || 18).toString(),
    '-preset', options.preset || 'medium',
    '-s', `${width}x${height}`,
    '-movflags', '+faststart',
    outputPath,
  ];

  await ffmpeg.exec(args);
  
  // Cleanup
  await ffmpeg.deleteFile(concatFile).catch(() => {});
  for (const p of framePaths) {
    await ffmpeg.deleteFile(p).catch(() => {});
  }
}

function getProfileSpecs(profile: OutputProfile): { width: number; height: number; fps: number } {
  const specs: Record<OutputProfile, { width: number; height: number; fps: number }> = {
    'shorts-9x16': { width: 1080, height: 1920, fps: 30 },
    'reel-9x16': { width: 1080, height: 1920, fps: 30 },
    'feed-4x5': { width: 1080, height: 1350, fps: 30 },
    'feed-1x1': { width: 1080, height: 1080, fps: 30 },
    'long-16x9': { width: 1920, height: 1080, fps: 30 },
  };
  return specs[profile];
}

/**
 * Mix audio tracks
 */
export async function mixAudio(
  inputs: { path: string; volume: number }[],
  outputPath: string,
  normalize: boolean = true
): Promise<void> {
  const ffmpeg = await getFFmpeg();

  const filterParts: string[] = [];
  const inputArgs: string[] = [];

  for (let i = 0; i < inputs.length; i++) {
    inputArgs.push('-i', inputs[i].path);
    filterParts.push(`[${i}:a]volume=${inputs[i].volume}[a${i}]`);
  }

  const mixInputs = inputs.map((_, i) => `[a${i}]`).join('');
  filterParts.push(`${mixInputs}amix=inputs=${inputs.length}:duration=first:dropout_transition=3[aout]`);

  const filterComplex = filterParts.join(';');

  const args = [
    '-y',
    ...inputArgs.flatMap((arg, i) => i % 2 === 0 ? ['-i', arg] : [arg]),
    '-filter_complex', filterComplex,
    '-map', '[aout]',
    '-c:a', 'pcm_s16le',
    '-ar', '44100',
    '-ac', '2',
  ];

  if (normalize) {
    args.push('-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json');
  }

  args.push(outputPath);

  await ffmpeg.exec(args);
}

/**
 * Apply loudnorm for EBU R128 compliance (two-pass)
 */
export async function loudnormTwoPass(
  inputPath: string,
  outputPath: string,
  targetI: number = -14,
  targetTP: number = -1.5,
  targetLRA: number = 11
): Promise<{ measuredStats: any; verifiedStats: any }> {
  const ffmpeg = await getFFmpeg();

  // Pass 1: Measure
  const measureArgs = [
    '-y', '-i', inputPath,
    '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:print_format=json`,
    '-f', 'null', '-',
  ];

  const measureResult = await runFFmpeg(measureArgs);
  const measuredStats = parseLoudnormStats(measureResult.stderr);

  // Pass 2: Apply
  const filter = `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:measured_I=${measuredStats.input_i}:measured_TP=${measuredStats.input_tp}:measured_LRA=${measuredStats.input_lra}:measured_thresh=${measuredStats.input_thresh}:offset=${measuredStats.target_offset}:linear=true:print_format=json`;

  const normalizeArgs = [
    '-y', '-i', inputPath,
    '-af', filter,
    '-c:a', 'pcm_s16le',
    '-ar', '44100',
    outputPath,
  ];

  await runFFmpeg(normalizeArgs);

  // Verify
  const verifyArgs = [
    '-y', '-i', outputPath,
    '-af', `loudnorm=I=${targetI}:TP=${targetTP}:LRA=${targetLRA}:print_format=json`,
    '-f', 'null', '-',
  ];

  const verifyResult = await runFFmpeg(verifyArgs);
  const verifiedStats = parseLoudnormStats(verifyResult.stderr);

  return { measuredStats, verifiedStats };
}

function parseLoudnormStats(stderr: string): any {
  const stats: Record<string, string> = {};
  const jsonStart = stderr.indexOf('{');
  const jsonEnd = stderr.lastIndexOf('}') + 1;
  
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    const jsonStr = stderr.substring(jsonStart, jsonEnd);
    try {
      const json = JSON.parse(jsonStr);
      for (const key of Object.keys(json)) {
        stats[key] = json[key];
      }
    } catch (e) {
      console.warn('Failed to parse loudnorm stats:', e);
    }
  }
  
  return stats;
}

/**
 * Detect silence in audio
 */
export async function detectSilence(
  inputPath: string,
  thresholdDb: number = -40,
  durationSec: number = 0.15
): Promise<Array<{ start: number; end: number; duration: number }>> {
  const ffmpeg = await getFFmpeg();

  const args = [
    '-y', '-i', inputPath,
    '-af', `silencedetect=n=${thresholdDb}dB:d=${durationSec}`,
    '-f', 'null', '-',
  ];

  const result = await runFFmpeg(args);
  return parseSilenceOutput(result.stderr);
}

function parseSilenceOutput(stderr: string): Array<{ start: number; end: number; duration: number }> {
  const silences: Array<{ start: number; end: number; duration: number }> = [];
  const lines = stderr.split('\n');
  
  let currentStart = 0;
  for (const line of lines) {
    if (line.includes('silence_start:')) {
      const match = line.match(/silence_start:\s*([0-9.]+)/);
      if (match) currentStart = parseFloat(match[1]);
    } else if (line.includes('silence_end:')) {
      const match = line.match(/silence_end:\s*([0-9.]+).*silence_duration:\s*([0-9.]+)/);
      if (match) {
        const end = parseFloat(match[1]);
        const duration = parseFloat(match[2]);
        silences.push({ start: currentStart, end, duration });
      }
    }
  }
  
  return silences;
}

/**
 * Create silent audio file
 */
export async function createSilence(
  outputPath: string,
  durationSec: number,
  sampleRate: number = 44100,
  channels: number = 2
): Promise<void> {
  const ffmpeg = await getFFmpeg();

  const args = [
    '-y',
    '-f', 'lavfi',
    '-i', `anullsrc=r=${sampleRate}:cl=${channels === 1 ? 'mono' : 'stereo'}`,
    '-t', durationSec.toString(),
    '-c:a', 'pcm_s16le',
    outputPath,
  ];

  await ffmpeg.exec(args);
}

/**
 * Change audio speed/tempo
 */
export async function changeSpeed(
  inputPath: string,
  outputPath: string,
  speed: number
): Promise<void> {
  const ffmpeg = await getFFmpeg();

  const atempo = speed > 2.0 ? `atempo=2.0,atempo=${speed/2.0}` : `atempo=${speed}`;

  const args = [
    '-y', '-i', inputPath,
    '-af', atempo,
    '-c:a', 'pcm_s16le',
    '-ar', '44100',
    outputPath,
  ];

  await ffmpeg.exec(args);
}

/**
 * Clean up FFmpeg virtual filesystem
 */
export async function cleanupFFmpeg(): Promise<void> {
  if (ffmpegInstance) {
    try {
      const files = await ffmpegInstance.listDir('/');
      for (const file of files) {
        await ffmpegInstance.deleteFile(file.name);
      }
    } catch (e) {
      console.warn('FFmpeg cleanup failed:', e);
    }
  }
}

export async function getFFmpegInstance(): Promise<any> {
  return getFFmpeg();
}