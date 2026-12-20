import { runFFmpeg, readFFmpegFile } from './video/ffmpeg';
import { QuizQuestion, AudioEnvelope, SilenceInterval, AlignmentResult, SegmentTiming } from '@/types';
export type { AlignmentResult } from '@/types';

/**
 * AudioAligner - Port of utils/quiz-single-pass.js audio alignment logic
 * Computes audio envelope, detects silences, and aligns quiz segments using dynamic programming
 */

const SAMPLE_RATE = 24000;
const WINDOW_MS = 10; // 10ms windows
const FRAME_SIZE = SAMPLE_RATE * WINDOW_MS / 1000; // 240 samples per window

/**
 * Extracts audio envelope from audio file using FFmpeg
 * Returns 10ms window average absolute amplitude
 */
export async function extractAudioEnvelope(audioPath: string): Promise<AudioEnvelope> {
  // Convert to 24kHz mono PCM
  const pcmPath = `${audioPath.replace(/\.[^.]+$/, '')}_env.pcm`;
  
  await runFFmpeg([
    '-y', '-i', audioPath,
    '-f', 's16le', '-acodec', 'pcm_s16le',
    '-ac', '1', '-ar', SAMPLE_RATE.toString(),
    pcmPath,
  ]);

  // Read PCM data and compute envelope
  const pcmData = await readFFmpegFile(pcmPath);
  await runFFmpeg(['-y', '-i', pcmPath, '-f', 'null', '-']); // Cleanup

  return computeAudioEnvelopeFromPcm(pcmData);
}

/**
 * Computes 10ms window average absolute amplitude envelope from 16-bit signed LE mono PCM
 * Direct port of computeAudioEnvelopeFromPcm in quiz-single-pass.js
 */
export function computeAudioEnvelopeFromPcm(pcmBuffer: Uint8Array): AudioEnvelope {
  if (pcmBuffer.length < 2) {
    return { envelope: [], durationSec: 0, sampleRate: SAMPLE_RATE };
  }

  const totalSamples = pcmBuffer.length / 2;
  const windowSize = Math.max(1, FRAME_SIZE);
  const windowCount = Math.floor(totalSamples / windowSize);
  const envelope = new Float32Array(windowCount);

  for (let i = 0; i < windowCount; i++) {
    let sum = 0;
    const startSample = i * windowSize;

    for (let j = 0; j < windowSize; j++) {
      const sampleIndex = (startSample + j) * 2;
      if (sampleIndex + 1 < pcmBuffer.length) {
        // Read 16-bit signed little-endian
        const sample = (pcmBuffer[sampleIndex + 1] << 8) | pcmBuffer[sampleIndex];
        const signedSample = sample > 32767 ? sample - 65536 : sample;
        sum += Math.abs(signedSample / 32768.0);
      }
    }
    envelope[i] = sum / windowSize;
  }

  const durationSec = totalSamples / SAMPLE_RATE;
  return { envelope: Array.from(envelope), durationSec, sampleRate: SAMPLE_RATE };
}

/**
 * Detects silent intervals where envelope < threshold for >= minBins
 * Direct port of detectSilences in quiz-single-pass.js
 */
export function detectSilences(
  envelope: AudioEnvelope,
  threshold: number = 0.022,
  minBins: number = 15 // 150ms
): SilenceInterval[] {
  const av = envelope.envelope;
  if (av.length === 0) return [];

  const silences: SilenceInterval[] = [];
  let silenceStart = -1;
  const n = av.length;

  for (let i = 0; i < n; i++) {
    if (av[i] < threshold) {
      if (silenceStart < 0) silenceStart = i;
    } else if (silenceStart >= 0) {
      if (i - silenceStart >= minBins) {
        silences.push({
          startSec: silenceStart / 100.0,
          endSec: i / 100.0,
        });
      }
      silenceStart = -1;
    }
  }

  // Handle silence at end
  if (silenceStart >= 0 && n - silenceStart >= minBins) {
    silences.push({
      startSec: silenceStart / 100.0,
      endSec: n / 100.0,
    });
  }

  return silences;
}

/**
 * Aligns quiz segments against detected silences using dynamic programming
 * Direct port of alignQuizSegments in quiz-single-pass.js
 */
export function alignQuizSegments(
  questions: Array<{ question: string; options: string[]; answerIndex: number }>,
  silences: SilenceInterval[],
  totalDurationSec: number,
  introText: string = ''
): AlignmentResult {
  const qs = questions.map((q, i) => normalizeQuestionItem(q, i)).filter(q => q !== null)!;
  const N = qs.length;
  
  if (N === 0) {
    return { segments: [], introEndSec: 0, success: true, threshold: 0.022, badCount: 0 };
  }

  const silenceList = [...silences];
  const n = silenceList.length;
  
  const st = silenceList.map(s => s.startSec);
  const en = silenceList.map(s => s.endSec);
  const mid = silenceList.map(s => (s.startSec + s.endSec) / 2);
  const du = silenceList.map(s => s.endSec - s.startSec);

  const TD = totalDurationSec;
  const introLen = introText ? sp(introText).length : 0;

  // Calculate expected positions for each question/answer
  const w = qs.map(q => [
    sp(q?.question ?? '').length,
    16 + sp(q?.options[q?.answerIndex ?? 0] ?? '').length
  ]);

  let tot = introLen;
  w.forEach(pair => { tot += pair[0] + pair[1]; });
  if (tot <= 0) tot = 1;

  const ex: [number, number][] = [];
  let x = introLen;
  for (let i = 0; i < N; i++) {
    ex.push([(x + w[i][0]) / tot * TD, (x + w[i][0] + w[i][1]) / tot * TD]);
    x += w[i][0] + w[i][1];
  }
  const introEx = introLen > 0 ? (introLen / tot * TD) : 0;

  // Detect silence patterns (da array)
  const da: boolean[] = [];
  for (let i = 0; i < n - 1; i++) {
    const gap = st[i + 1] - en[i];
    da.push(gap >= 0.8 && gap <= 1.3 && du[i + 1] >= 0.2 && du[i + 1] <= 0.55);
  }

  // Cost functions
  function cq(k: number, i: number): number {
    return Math.pow(mid[i] - ex[k][0], 2) * 0.15 - 70 * (da[i] ? 1 : 0) - 25 * Math.min(du[i], 0.7);
  }

  function ca(k: number, j: number): number {
    return Math.pow(mid[j] - ex[k][1], 2) * 0.15 - 25 * Math.min(du[j], 0.7);
  }

  // Dynamic programming
  const be: Map<number, number>[] = Array.from({ length: N }, () => new Map());
  const bp: Map<number, [number, number]>[] = Array.from({ length: N }, () => new Map());

  // Initialize first question
  for (let i = 0; i < n; i++) {
    if (introLen > 0 && mid[i] < introEx * 0.4) continue;
    be[0].set(i, cq(0, i));
  }

  // DP for remaining questions
  for (let k = 0; k < N - 1; k++) {
    for (const [i, cost] of be[k]) {
      for (let j = i + 1; j < n; j++) {
        if (st[j] < en[i] + 0.9) continue;
        const ac = ca(k, j);
        for (let i2 = j + 1; i2 < n; i2++) {
          if (st[i2] < en[j] + 0.2) continue;
          if (mid[i2] - mid[j] >= 16) break;
          const v = cost + ac + cq(k + 1, i2);
          if (!be[k + 1].has(i2) || v < (be[k + 1].get(i2) || Infinity)) {
            be[k + 1].set(i2, v);
            bp[k + 1].set(i2, [i, j]);
          }
        }
      }
    }
  }

  // Find best ending
  let fin = -1;
  let fv = Infinity;
  const tailGuard = Math.min(4.5, TD * 0.25);

  for (const [qIdx, cost] of be[N - 1]) {
    if (cost < fv && mid[qIdx] <= TD - tailGuard) {
      fv = cost;
      fin = qIdx;
    }
  }

  // Relax tail guard if needed
  if (fin < 0) {
    for (const [qIdx, cost] of be[N - 1]) {
      if (cost < fv && mid[qIdx] < TD) {
        fv = cost;
        fin = qIdx;
      }
    }
  }

  const ok = fin >= 0 && TD > 0;
  const segments: SegmentTiming[] = Array.from({ length: N }, () => ({
    qs: 0, qe: 0, answerEnd: 0, answerIndex: -1,
  }));
  let introEnd = 0;

  if (ok) {
    let cur = fin;
    segments[N - 1].qe = mid[fin];
    segments[N - 1].answerIndex = fin;
    
    for (let k = N - 1; k > 0; k--) {
      const p = bp[k].get(cur)!;
      segments[k - 1].qe = mid[p[0]];
      segments[k - 1].answerIndex = p[0];
      segments[k - 1].answerEnd = da[p[1]] ? en[p[1] + 1] : en[p[1]] + 1.35;
      cur = p[0];
    }
    segments[N - 1].answerEnd = TD;

    // Calculate start times
    for (let k = 0; k < N; k++) {
      segments[k].qs = k === 0 ? introEnd : segments[k - 1].answerEnd;
    }

    // Calculate intro end
    if (introLen > 0) {
      let bestIntro = introEx;
      let bestDist = Infinity;
      const firstQi = segments[0].answerIndex;
      for (let i = 0; i < n; i++) {
        if (firstQi !== -1 && i >= firstQi) break;
        if (mid[i] >= segments[0].qe - 0.5) break;
        const dist = Math.abs(mid[i] - introEx);
        if (dist < bestDist) {
          bestDist = dist;
          bestIntro = mid[i];
        }
      }
      introEnd = Math.max(0.5, Math.min(bestIntro, Math.max(0.5, segments[0].qe - 0.5)));
    }
  } else {
    // Fallback: use expected positions
    for (let k = 0; k < N; k++) {
      segments[k].qs = k === 0 ? introEnd : ex[k][1];
      segments[k].qe = ex[k][0];
      segments[k].answerEnd = k < N - 1 ? ex[k][1] : TD;
      segments[k].answerEnd = Math.max(segments[k].answerEnd, segments[k].qe + 1.35);
    }
  }

  return {
    segments,
    introEndSec: introEnd,
    success: ok,
    threshold: 0.022,
    badCount: ok ? 0 : 50,
  };
}

/**
 * Evaluates multiple silence thresholds and returns best alignment
 * Direct port of bestAlignQuizSegments in quiz-single-pass.js
 */
export function bestAlignQuizSegments(
  questions: Array<{ question: string; options: string[]; answerIndex: number }>,
  envelope: Float32Array,
  totalDurationSec: number,
  options: { introText?: string } = {}
): AlignmentResult {
  let bestResult: AlignmentResult | null = null;
  let bestScore = Infinity;
  
  const thresholds = [0.015, 0.03, 0.04, 0.022];

  for (const th of thresholds) {
    const silences = detectSilences(
      { envelope: Array.isArray(envelope) ? envelope : Array.from(envelope), durationSec: totalDurationSec, sampleRate: SAMPLE_RATE },
      th,
      15
    );
    
    const result = alignQuizSegments(questions, silences, totalDurationSec, options.introText);

    let bad = 0;
    const segs = result.segments;
    const N = segs.length;

    for (let k = 0; k < N; k++) {
      const s = segs[k];
      if (k < N - 1) {
        // Check answer-to-next-question gap
        if (s.answerEnd - s.qe < 1.6 || s.answerEnd - s.qe > 6.5) bad++;
        // Check question-to-answer gap
        if (s.qe - s.qs < 1.0 || s.qe - s.qs > 10.5) bad++;
      }
    }
    if (!result.success) bad += 50;

    if (bad < bestScore) {
      bestScore = bad;
      bestResult = { ...result, threshold: th, badCount: bad };
    }
  }

  return bestResult || {
    segments: [],
    introEndSec: 0,
    success: false,
    threshold: 0.022,
    badCount: 50,
  };
}

/**
 * Computes automatic playback speed to fit target duration
 * Direct port of computeAutoSpeed in quiz-single-pass.js
 */
export function computeAutoSpeed(
  totalDurationSec: number,
  targetDurationSec: number,
  maxSpeed: number = 2.5
): number {
  if (totalDurationSec <= 0 || targetDurationSec <= 0 || totalDurationSec <= targetDurationSec - 1) {
    return 1.0;
  }
  const ratio = totalDurationSec / (targetDurationSec - 1);
  return Math.max(1.0, Math.min(maxSpeed, Math.round(ratio * 100) / 100));
}

/**
 * Converts aligned segments to per-slide durations
 * Direct port of segmentsToSlideDurations in quiz-single-pass.js
 */
export function segmentsToSlideDurations(
  segments: SegmentTiming[],
  speed: number,
  options: { introEnd?: number } = {}
): number[] {
  const rt = Math.max(0.5, speed);
  const durations: number[] = [];
  let effectiveIntroEnd = options.introEnd && options.introEnd > 0 ? options.introEnd : 0;

  if (effectiveIntroEnd > 0) {
    if (segments.length > 0 && segments[0].qs === 0) {
      effectiveIntroEnd = Math.min(effectiveIntroEnd, Math.max(0.2, segments[0].answerEnd - 0.5));
    }
    durations.push(effectiveIntroEnd / rt);
  }

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const qs = (i === 0 && effectiveIntroEnd > 0 && s.qs < effectiveIntroEnd) ? effectiveIntroEnd : s.qs;
    
    const dd = Math.max(0.2, (s.answerEnd - qs) / rt);
    const minPhase = Math.min(0.25, dd / 2);
    
    let revT = Math.min(Math.max((s.answerEnd - qs) / rt - 0.05, 2.3), dd - minPhase);
    if (revT < minPhase) revT = Math.max(minPhase, dd - minPhase);
    
    const ansT = Math.max(minPhase, dd - revT);
    
    durations.push(revT);
    durations.push(ansT);
  }

  return durations;
}

/**
 * Normalizes question item for alignment (port of normalizeQuestionItem)
 */
function normalizeQuestionItem(
  q: { question: string; options: string[]; answerIndex: number },
  idx: number
): { question: string; options: string[]; answerIndex: number; number: string } | null {
  if (q.options.length < 4) return null;
  
  let c = q.answerIndex;
  if (c < 0 || c >= 4) c = 0;
  
  return {
    question: q.question,
    options: q.options.slice(0, 4),
    answerIndex: c,
    number: (idx + 1).toString(),
  };
}

/**
 * Helper: string proxy for length calculation (port of sp function)
 */
function sp(s: string): string {
  return s.replace(/\d+/g, (match) => {
    const len = match.length;
    if (len === 1) return 'xxx';
    if (len === 2) return 'xxxxx';
    return 'x'.repeat(9);
  });
}

export const audioAligner = {
  extractAudioEnvelope,
  computeAudioEnvelopeFromPcm,
  detectSilences,
  bestAlignQuizSegments,
  segmentsToSlideDurations,
};