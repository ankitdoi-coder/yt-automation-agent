'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const axios = require('axios');
const FormData = require('form-data');
const sharp = require('sharp');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const { validateBody, renderRequestSchema } = require('./validate');
const { consumeUserCredit, getUserEntitlement, incrementTodayUsage } = require('../saas-db');

let ffmpegBin = 'ffmpeg';
try {
  const staticPath = require('ffmpeg-static');
  if (staticPath && fs.existsSync(staticPath)) {
    ffmpegBin = staticPath;
  }
} catch {
  // Fallback to system ffmpeg in PATH
}

const RENDERS_DIR = path.resolve(__dirname, '..', 'renders');
fs.mkdirSync(RENDERS_DIR, { recursive: true });

const RENDER_TTL_MS = 2 * 60 * 60 * 1000; // Auto-delete MP4s after 2 hours
const MAX_STORED_VIDEOS = 20;

function cleanupOldRenders() {
  try {
    const entries = fs.readdirSync(RENDERS_DIR)
      .filter((name) => name.endsWith('.mp4'))
      .map((name) => {
        const fullPath = path.join(RENDERS_DIR, name);
        const stat = fs.statSync(fullPath);
        return { name, fullPath, mtimeMs: stat.mtimeMs };
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs);

    const now = Date.now();
    entries.forEach((file, index) => {
      if (index >= MAX_STORED_VIDEOS || now - file.mtimeMs > RENDER_TTL_MS) {
        fs.rmSync(file.fullPath, { force: true });
      }
    });
  } catch {
    // ignore cleanup errors
  }
}

setInterval(cleanupOldRenders, 30 * 60 * 1000).unref();

const PROFILE_DIMENSIONS = {
  'shorts-9x16': { width: 1080, height: 1920 },
  'reel-9x16': { width: 1080, height: 1920 },
  'feed-4x5': { width: 1080, height: 1350 },
  'feed-1x1': { width: 1080, height: 1080 },
  'long-16x9': { width: 1920, height: 1080 },
  'youtube-shorts': { width: 1080, height: 1920 },
  'instagram-reels': { width: 1080, height: 1920 },
  'instagram-feed': { width: 1080, height: 1350 },
  'feed-square': { width: 1080, height: 1080 },
  'youtube-landscape': { width: 1920, height: 1080 },
};

const THEME_PALETTES = {
  'bright-mcq': { bg1: '#EEF2FF', bg2: '#E0E7FF', card: '#FFFFFF', text: '#111827', muted: '#4B5563', accent: '#5B3DF5', badge: '#FEF3C7', badgeText: '#92400E' },
  'globe': { bg1: '#0F172A', bg2: '#1E3A8A', card: '#1E293B', text: '#F8FAFC', muted: '#CBD5E1', accent: '#38BDF8', badge: '#0284C7', badgeText: '#FFFFFF' },
  'examiq-globe': { bg1: '#0F172A', bg2: '#1E3A8A', card: '#1E293B', text: '#F8FAFC', muted: '#CBD5E1', accent: '#38BDF8', badge: '#0284C7', badgeText: '#FFFFFF' },
  'premium': { bg1: '#2E1065', bg2: '#5B21B6', card: '#1E1B4B', text: '#FFFFFF', muted: '#DDD6FE', accent: '#A855F7', badge: '#F59E0B', badgeText: '#111827' },
  'premium-gradient': { bg1: '#2E1065', bg2: '#5B21B6', card: '#1E1B4B', text: '#FFFFFF', muted: '#DDD6FE', accent: '#A855F7', badge: '#F59E0B', badgeText: '#111827' },
  'quiz_card_luxury': { bg1: '#09090B', bg2: '#18181B', card: '#27272A', text: '#FAFAFA', muted: '#D4D4D8', accent: '#F59E0B', badge: '#F59E0B', badgeText: '#18181B' },
  'quiz-card-luxury': { bg1: '#09090B', bg2: '#18181B', card: '#27272A', text: '#FAFAFA', muted: '#D4D4D8', accent: '#F59E0B', badge: '#F59E0B', badgeText: '#18181B' },
  'short_quiz_visuals': { bg1: '#0C4A6E', bg2: '#0284C7', card: '#FFFFFF', text: '#0F172A', muted: '#475569', accent: '#0284C7', badge: '#E0F2FE', badgeText: '#0369A1' },
  'short-quiz-visuals': { bg1: '#0C4A6E', bg2: '#0284C7', card: '#FFFFFF', text: '#0F172A', muted: '#475569', accent: '#0284C7', badge: '#E0F2FE', badgeText: '#0369A1' },
  'long_quiz_classic': { bg1: '#064E3B', bg2: '#047857', card: '#ECFDF5', text: '#064E3B', muted: '#047857', accent: '#10B981', badge: '#D1FAE5', badgeText: '#065F46' },
  'long-quiz-classic': { bg1: '#064E3B', bg2: '#047857', card: '#ECFDF5', text: '#064E3B', muted: '#047857', accent: '#10B981', badge: '#D1FAE5', badgeText: '#065F46' },
  'fb_legacy_white': { bg1: '#F8FAFC', bg2: '#E2E8F0', card: '#FFFFFF', text: '#0F172A', muted: '#475569', accent: '#1877F2', badge: '#DBEAFE', badgeText: '#1D4ED8' },
  'fb-legacy-white': { bg1: '#F8FAFC', bg2: '#E2E8F0', card: '#FFFFFF', text: '#0F172A', muted: '#475569', accent: '#1877F2', badge: '#DBEAFE', badgeText: '#1D4ED8' },
  'fb_legacy_ai_feed': { bg1: '#1E293B', bg2: '#0F172A', card: '#1E293B', text: '#F8FAFC', muted: '#CBD5E1', accent: '#3B82F6', badge: '#1D4ED8', badgeText: '#FFFFFF' },
  'standard_slideshow': { bg1: '#FFFFFF', bg2: '#F3F4F6', card: '#FFFFFF', text: '#111827', muted: '#6B7280', accent: '#5B3DF5', badge: '#E5E7EB', badgeText: '#111827' },
  'youtube_thumbnail_quiz': { bg1: '#7F1D1D', bg2: '#DC2626', card: '#18181B', text: '#FFFFFF', muted: '#FCA5A5', accent: '#FACC15', badge: '#EF4444', badgeText: '#FFFFFF' },
  'youtube-thumbnail': { bg1: '#7F1D1D', bg2: '#DC2626', card: '#18181B', text: '#FFFFFF', muted: '#FCA5A5', accent: '#FACC15', badge: '#EF4444', badgeText: '#FFFFFF' },
};

function escapeXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapText(text, maxChars) {
  const words = String(text || '').trim().split(/\s+/);
  const lines = [];
  let current = '';
  for (const w of words) {
    if (!current) {
      current = w;
    } else if ((current + ' ' + w).length <= maxChars) {
      current += ' ' + w;
    } else {
      lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function buildQuestionSvg({ question, index, total, showAnswer, theme, width, height, topic }) {
  const p = THEME_PALETTES[theme] || THEME_PALETTES['bright-mcq'];
  const isLandscape = width > height;
  const padX = Math.round(width * 0.06);
  const cardW = width - padX * 2;
  const qLines = wrapText(question.question, isLandscape ? 52 : 30).slice(0, 4);
  const qFontSize = isLandscape ? 42 : 44;
  const optFontSize = isLandscape ? 32 : 34;

  let yCursor = isLandscape ? 160 : 280;
  const qTspans = qLines
    .map((line, i) => `<tspan x="${width / 2}" dy="${i === 0 ? 0 : Math.round(qFontSize * 1.28)}">${escapeXml(line)}</tspan>`)
    .join('');

  yCursor += qLines.length * Math.round(qFontSize * 1.28) + 70;

  const letters = ['A', 'B', 'C', 'D'];
  const options = Array.isArray(question.options) ? question.options.slice(0, 4) : [];
  const optHeight = isLandscape ? 92 : 120;
  const optGap = isLandscape ? 22 : 28;

  const ansIdx = typeof question.correctIndex === 'number' ? question.correctIndex : (typeof question.answerIndex === 'number' ? question.answerIndex : 0);
  const optBlocks = options.map((opt, idx) => {
    const isCorrect = showAnswer && idx === ansIdx;
    const fill = isCorrect ? '#10B981' : p.card;
    const stroke = isCorrect ? '#059669' : p.accent;
    const txtColor = isCorrect ? '#FFFFFF' : p.text;
    const boxY = yCursor + idx * (optHeight + optGap);
    const optLines = wrapText(`${letters[idx]}. ${opt}`, isLandscape ? 54 : 34).slice(0, 2);
    const textY = boxY + Math.round(optHeight / 2) - (optLines.length > 1 ? 12 : -10);

    return `
      <rect x="${padX}" y="${boxY}" width="${cardW}" height="${optHeight}" rx="22" fill="${fill}" stroke="${stroke}" stroke-width="3" />
      <text x="${padX + 36}" y="${textY}" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="${optFontSize}" font-weight="700" fill="${txtColor}">
        ${optLines.map((l, li) => `<tspan x="${padX + 36}" dy="${li === 0 ? 0 : 38}">${escapeXml(l)}</tspan>`).join('')}
      </text>
    `;
  }).join('');

  const answerBannerY = yCursor + 4 * (optHeight + optGap) + 30;
  const answerBanner = showAnswer
    ? `
      <rect x="${padX}" y="${answerBannerY}" width="${cardW}" height="120" rx="20" fill="${p.badge}" />
      <text x="${width / 2}" y="${answerBannerY + 52}" text-anchor="middle" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="32" font-weight="800" fill="${p.badgeText}">
        सही उत्तर: ${letters[ansIdx] || 'A'}
      </text>
      <text x="${width / 2}" y="${answerBannerY + 94}" text-anchor="middle" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="24" font-weight="600" fill="${p.badgeText}">
        ${escapeXml(String(question.explanation || '').slice(0, 72))}
      </text>
    `
    : `
      <text x="${width / 2}" y="${answerBannerY + 54}" text-anchor="middle" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="32" font-weight="700" fill="${p.accent}">
        ⏱️ 5 सेकंड में उत्तर सोचें...
      </text>
    `;

  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${p.bg1}" />
          <stop offset="100%" stop-color="${p.bg2}" />
        </linearGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)" />
      <rect x="${padX}" y="60" width="240" height="54" rx="27" fill="${p.accent}" />
      <text x="${padX + 120}" y="96" text-anchor="middle" font-family="Arial, sans-serif" font-size="26" font-weight="800" fill="#FFFFFF">
        Q ${index + 1} / ${total}
      </text>
      <text x="${width - padX}" y="96" text-anchor="end" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="26" font-weight="700" fill="${p.muted}">
        ${escapeXml(String(topic || 'ExamIQ Bharat').slice(0, 28))}
      </text>
      <text x="${width / 2}" y="${isLandscape ? 180 : 240}" text-anchor="middle" font-family="Noto Sans Devanagari, Arial, sans-serif" font-size="${qFontSize}" font-weight="800" fill="${p.text}">
        ${qTspans}
      </text>
      ${optBlocks}
      ${answerBanner}
    </svg>
  `;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited with code ${code}: ${stderr.slice(-500)}`));
    });
  });
}

function getAudioDurationSec(filePath) {
  return new Promise((resolve) => {
    const proc = spawn(ffmpegBin, ['-i', filePath], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', () => resolve(0));
    proc.on('close', () => {
      const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/);
      if (!m) return resolve(0);
      const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
      resolve(Number.isFinite(sec) ? sec : 0);
    });
  });
}

async function createSilentAudio(outPath, durationSec) {
  await runFfmpeg([
    '-y',
    '-f', 'lavfi',
    '-i', 'anullsrc=r=24000:cl=mono',
    '-t', String(durationSec.toFixed(3)),
    '-c:a', 'libmp3lame',
    '-b:a', '48k',
    outPath,
  ]);
}

async function padAudioWithSilence(inPath, outPath, padSec) {
  await runFfmpeg([
    '-y',
    '-i', inPath,
    '-af', `apad=pad_dur=${padSec.toFixed(3)}`,
    '-c:a', 'libmp3lame',
    '-b:a', '48k',
    outPath,
  ]);
}

function buildQuestionNarration(q, idx, language) {
  const opts = Array.isArray(q.options) ? q.options.slice(0, 4) : [];
  if (language === 'en') {
    return `Question ${idx + 1}. ${q.question}. Option A, ${opts[0] || ''}. Option B, ${opts[1] || ''}. Option C, ${opts[2] || ''}. Option D, ${opts[3] || ''}.`;
  }
  return `प्रश्न ${idx + 1}. ${q.question}. विकल्प A, ${opts[0] || ''}. विकल्प B, ${opts[1] || ''}. विकल्प C, ${opts[2] || ''}. विकल्प D, ${opts[3] || ''}.`;
}

function buildAnswerNarration(q, language) {
  const letters = ['A', 'B', 'C', 'D'];
  const ansIdx = typeof q.correctIndex === 'number' ? q.correctIndex : (typeof q.answerIndex === 'number' ? q.answerIndex : 0);
  const ansText = (Array.isArray(q.options) && q.options[ansIdx]) ? q.options[ansIdx] : '';
  const exp = String(q.explanation || '').trim();
  if (language === 'en') {
    return `The correct answer is ${letters[ansIdx] || 'A'}, ${ansText}. ${exp}`;
  }
  return `सही उत्तर है विकल्प ${letters[ansIdx] || 'A'}, ${ansText}. ${exp}`;
}

async function synthesizeSpeech(text, language, outMp3Path) {
  try {
    const tts = new MsEdgeTTS();
    const voice = language === 'en' ? 'en-IN-NeerjaNeural' : 'hi-IN-SwaraNeural';
    await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(String(text || 'ExamIQ Bharat GK Quiz'));
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(outMp3Path);
      audioStream.pipe(ws);
      ws.on('finish', resolve);
      ws.on('error', reject);
      audioStream.on('error', reject);
    });
    if (fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 500) {
      return true;
    }
  } catch {
    // Fallback below
  }
  return false;
}

async function uploadToCloudinary(filePath, jobId) {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) return null;

  const timestamp = Math.floor(Date.now() / 1000);
  const folder = 'examiq-videos';
  const publicId = jobId;
  const sigBase = `folder=${folder}&public_id=${publicId}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash('sha1').update(sigBase).digest('hex');

  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('api_key', apiKey);
  form.append('timestamp', String(timestamp));
  form.append('folder', folder);
  form.append('public_id', publicId);
  form.append('signature', signature);

  const res = await axios.post(
    `https://api.cloudinary.com/v1_1/${cloudName}/video/upload`,
    form,
    {
      headers: form.getHeaders(),
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
      timeout: 120000,
    }
  );
  return res.data?.secure_url || res.data?.url || null;
}

function createRenderRouter(jobQueue) {
  const router = express.Router();

  router.post('/render', validateBody(renderRequestSchema), async (req, res) => {
    const {
      topic,
      language,
      theme,
      profile,
      questions,
      voiceScript,
    } = req.validated;

    if (req.user && req.user.role !== 'admin') {
      const userId = req.user.userId || req.user.id || req.user.sub;
      if (userId) {
        const ent = req.entitlement || (await getUserEntitlement(req.user));
        if (ent.plan === 'free' || ent.plan === 'starter') {
          await consumeUserCredit(userId);
        } else {
          await incrementTodayUsage(userId);
        }
      }
    }

    const job = jobQueue.createJob(
      'render',
      { topic, language, theme, profile, questions, voiceScript },
      async (payload, reportProgress, jobId) => {
        cleanupOldRenders();
        const workDir = path.join(RENDERS_DIR, `tmp_${jobId}`);
        const outMp4 = path.join(RENDERS_DIR, `${jobId}.mp4`);
        fs.mkdirSync(workDir, { recursive: true });

        try {
          const dims = PROFILE_DIMENSIONS[payload.profile] || PROFILE_DIMENSIONS['youtube-shorts'];
          const maxSlidesQuestions = payload.questions.slice(0, 20);
          const slidePaths = [];
          const audioParts = [];

          reportProgress(0.12, `Rendering ${maxSlidesQuestions.length * 2} slides & synced voiceover...`);

          for (let i = 0; i < maxSlidesQuestions.length; i++) {
            const q = maxSlidesQuestions[i];
            const qPng = path.join(workDir, `slide_${String(i * 2).padStart(3, '0')}.png`);
            const aPng = path.join(workDir, `slide_${String(i * 2 + 1).padStart(3, '0')}.png`);
            const qRawMp3 = path.join(workDir, `q_raw_${i}.mp3`);
            const qPadMp3 = path.join(workDir, `q_pad_${i}.mp3`);
            const aRawMp3 = path.join(workDir, `a_raw_${i}.mp3`);
            const aPadMp3 = path.join(workDir, `a_pad_${i}.mp3`);

            const qSvg = buildQuestionSvg({
              question: q,
              index: i,
              total: maxSlidesQuestions.length,
              showAnswer: false,
              theme: payload.theme,
              width: dims.width,
              height: dims.height,
              topic: payload.topic,
            });
            await sharp(Buffer.from(qSvg)).png().toFile(qPng);

            const qText = buildQuestionNarration(q, i, payload.language);
            const qHasTts = await synthesizeSpeech(qText, payload.language, qRawMp3);
            if (qHasTts) {
              await padAudioWithSilence(qRawMp3, qPadMp3, 2.5);
            } else {
              await createSilentAudio(qPadMp3, 5.0);
            }
            const qDur = Math.max(3.0, await getAudioDurationSec(qPadMp3));
            slidePaths.push({ file: qPng, duration: qDur });
            audioParts.push(qPadMp3);

            const aSvg = buildQuestionSvg({
              question: q,
              index: i,
              total: maxSlidesQuestions.length,
              showAnswer: true,
              theme: payload.theme,
              width: dims.width,
              height: dims.height,
              topic: payload.topic,
            });
            await sharp(Buffer.from(aSvg)).png().toFile(aPng);

            const aText = buildAnswerNarration(q, payload.language);
            const aHasTts = await synthesizeSpeech(aText, payload.language, aRawMp3);
            if (aHasTts) {
              await padAudioWithSilence(aRawMp3, aPadMp3, 0.7);
            } else {
              await createSilentAudio(aPadMp3, 3.0);
            }
            const aDur = Math.max(2.5, await getAudioDurationSec(aPadMp3));
            slidePaths.push({ file: aPng, duration: aDur });
            audioParts.push(aPadMp3);

            const pct = 0.12 + ((i + 1) / maxSlidesQuestions.length) * 0.62;
            reportProgress(Number(pct.toFixed(2)), `Synced Q${i + 1}/${maxSlidesQuestions.length}`);
          }

          reportProgress(0.76, 'Merging synced voiceover...');
          const audioConcatFile = path.join(workDir, 'audio_concat.txt');
          fs.writeFileSync(
            audioConcatFile,
            audioParts.map((f) => `file '${f.replace(/\\/g, '/')}'`).join('\n'),
            'utf8'
          );
          const mergedAudioPath = path.join(workDir, 'voice.mp3');
          await runFfmpeg([
            '-y',
            '-f', 'concat',
            '-safe', '0',
            '-i', audioConcatFile,
            '-c:a', 'libmp3lame',
            '-b:a', '64k',
            mergedAudioPath,
          ]);

          const concatFile = path.join(workDir, 'concat.txt');
          const concatLines = [];
          for (const s of slidePaths) {
            concatLines.push(`file '${s.file.replace(/\\/g, '/')}'`);
            concatLines.push(`duration ${s.duration.toFixed(3)}`);
          }
          concatLines.push(`file '${slidePaths[slidePaths.length - 1].file.replace(/\\/g, '/')}'`);
          fs.writeFileSync(concatFile, concatLines.join('\n'), 'utf8');

          reportProgress(0.82, 'Encoding synced MP4 with FFmpeg...');

          const ffArgs = [
            '-y',
            '-f', 'concat',
            '-safe', '0',
            '-i', concatFile,
            '-i', mergedAudioPath,
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-crf', '26',
            '-pix_fmt', 'yuv420p',
            '-r', '24',
            '-c:a', 'aac',
            '-b:a', '96k',
            '-shortest',
            '-movflags', '+faststart',
            outMp4,
          ];

          await runFfmpeg(ffArgs);
          reportProgress(0.92, 'Uploading video to cloud...');

          let cloudUrl = null;
          try {
            cloudUrl = await uploadToCloudinary(outMp4, jobId);
          } catch (cloudErr) {
            console.warn('[Cloudinary] Upload failed, keeping local MP4:', cloudErr.message);
          }

          if (cloudUrl) {
            fs.rmSync(outMp4, { force: true });
            return {
              outputPath: cloudUrl,
              downloadUrl: cloudUrl,
            };
          }

          return {
            outputPath: outMp4,
            downloadUrl: `/api/videos/${jobId}/download`,
          };
        } finally {
          fs.rmSync(workDir, { recursive: true, force: true });
        }
      },
      req.user?.userId || req.user?.id || req.user?.sub || null
    );

    return res.status(202).json({
      jobId: job.id,
      status: job.status,
      queueStats: jobQueue.getStats(),
    });
  });

  router.get('/jobs/:id', (req, res) => {
    const job = jobQueue.getJob(req.params.id);
    if (!job) {
      return res.status(404).json({ error: 'Job not found' });
    }
    if (req.user?.role !== 'admin' && job.ownerUserId && job.ownerUserId !== (req.user?.userId || req.user?.id || req.user?.sub)) {
      return res.status(403).json({ error: 'This render job belongs to another user' });
    }
    return res.json({
      id: job.id,
      type: job.type,
      status: job.status,
      progress: job.progress,
      currentStep: job.currentStep,
      downloadUrl: job.downloadUrl,
      error: job.error,
      createdAt: job.createdAt,
      updatedAt: job.updatedAt,
    });
  });

  router.get('/videos/:id/download', (req, res) => {
    const id = String(req.params.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const job = jobQueue.getJob(id);
    if (req.user?.role !== 'admin' && job?.ownerUserId && job.ownerUserId !== (req.user?.userId || req.user?.id || req.user?.sub)) {
      return res.status(403).json({ error: 'This video belongs to another user' });
    }
    if (job?.downloadUrl && /^https?:\/\//i.test(job.downloadUrl)) {
      return res.redirect(job.downloadUrl);
    }
    const filePath = path.join(RENDERS_DIR, `${id}.mp4`);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'Video file not found' });
    }
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader('Content-Disposition', `attachment; filename="examiq_${id}.mp4"`);
    return fs.createReadStream(filePath).pipe(res);
  });

  return router;
}

module.exports = { createRenderRouter, RENDERS_DIR };
