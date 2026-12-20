'use strict';

const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const axios = require('axios');
const { MsEdgeTTS, OUTPUT_FORMAT } = require('msedge-tts');
const { z } = require('zod');
const { validateBody } = require('./validate');
const { getUserCredential } = require('../saas-db');

let ffmpegBin = 'ffmpeg';
try {
  const staticPath = require('ffmpeg-static');
  if (staticPath && fs.existsSync(staticPath)) {
    ffmpegBin = staticPath;
  }
} catch {
  // fallback to system ffmpeg
}

const router = express.Router();

const ttsSchema = z.object({
  engine: z.enum(['edge', 'google', 'gemini', 'elevenlabs']),
  voice: z.string().trim().max(100).optional(),
  language: z.enum(['hi', 'en', 'hi-en']).optional().default('hi'),
  scriptText: z.string().trim().max(15000).optional(),
  segments: z
    .array(
      z.object({
        questionText: z.string().trim().min(1).max(600),
        answerText: z.string().trim().min(1).max(400),
      })
    )
    .max(30)
    .optional(),
  apiKey: z.string().trim().max(300).optional(),
});

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) return resolve();
      return reject(new Error(`FFmpeg failed (code ${code}): ${stderr.slice(-400)}`));
    });
  });
}

async function createSilenceMp3(outPath, sec) {
  await runFfmpeg([
    '-y',
    '-f', 'lavfi',
    '-i', 'anullsrc=r=24000:cl=mono',
    '-t', String(sec),
    '-c:a', 'libmp3lame',
    '-b:a', '48k',
    outPath,
  ]);
}

function sanitizeTtsText(text) {
  return String(text || '')
    .replace(/[—–]/g, ', ')
    .replace(/[<>&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function synthEdgeOnce(text, voice, outMp3) {
  const tts = new MsEdgeTTS();
  try {
    await tts.setMetadata(voice || 'hi-IN-SwaraNeural', OUTPUT_FORMAT.AUDIO_24KHZ_48KBITRATE_MONO_MP3);
    const { audioStream } = tts.toStream(sanitizeTtsText(text));
    await new Promise((resolve, reject) => {
      const ws = fs.createWriteStream(outMp3);
      audioStream.pipe(ws);
      ws.on('finish', resolve);
      ws.on('error', reject);
      audioStream.on('error', reject);
    });
  } finally {
    try {
      if (typeof tts.close === 'function') tts.close();
    } catch {
      // ignore
    }
  }
}

async function synthEdge(text, voice, language, outMp3) {
  let lastErr = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      await synthEdgeOnce(text, voice, outMp3);
      if (fs.existsSync(outMp3) && fs.statSync(outMp3).size > 200) return;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 350 * attempt));
    }
  }
  console.warn('[Edge TTS] Falling back to Google TTS for segment after error:', lastErr?.message || lastErr);
  await synthGoogleTranslate(sanitizeTtsText(text), language, outMp3);
}

function splitForGoogleTts(text, maxLen = 175) {
  const words = String(text || '').trim().split(/\s+/);
  const chunks = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxLen) {
      if (cur) chunks.push(cur.trim());
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) chunks.push(cur.trim());
  return chunks.length ? chunks : [''];
}

async function synthGoogleTranslate(text, language, outMp3) {
  const tl = language === 'en' ? 'en-IN' : 'hi';
  const chunks = splitForGoogleTts(text);
  const buffers = [];
  for (const chunk of chunks) {
    if (!chunk) continue;
    const url = `https://translate.google.com/translate_tts?ie=UTF-8&tl=${encodeURIComponent(tl)}&client=tw-ob&q=${encodeURIComponent(chunk)}`;
    const res = await axios.get(url, {
      responseType: 'arraybuffer',
      timeout: 15000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Referer: 'https://translate.google.com/',
      },
    });
    buffers.push(Buffer.from(res.data));
  }
  if (!buffers.length) throw new Error('Google TTS returned empty audio');
  fs.writeFileSync(outMp3, Buffer.concat(buffers));
}

async function synthGemini(text, voiceName, apiKey, workDir, outMp3) {
  const model = 'gemini-2.5-flash-preview-tts';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await axios.post(
    url,
    {
      contents: [{ parts: [{ text: String(text) }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: voiceName || 'Puck',
            },
          },
        },
      },
    },
    { timeout: 45000 }
  );

  const part = res.data?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) {
    throw new Error('Gemini TTS did not return audio data');
  }
  const pcmBuf = Buffer.from(part.inlineData.data, 'base64');
  const rawPcm = path.join(workDir, `gem_${crypto.randomBytes(4).toString('hex')}.pcm`);
  fs.writeFileSync(rawPcm, pcmBuf);

  await runFfmpeg([
    '-y',
    '-f', 's16le',
    '-ar', '24000',
    '-ac', '1',
    '-i', rawPcm,
    '-c:a', 'libmp3lame',
    '-b:a', '64k',
    outMp3,
  ]);
  fs.rmSync(rawPcm, { force: true });
}

async function synthElevenLabs(text, voiceId, apiKey, outMp3) {
  const targetVoice = voiceId || process.env.ELEVENLABS_VOICE_ID || '21m00Tcm4TlvDq8ikWAM';
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(targetVoice)}`;
  const res = await axios.post(
    url,
    {
      text: String(text),
      model_id: process.env.ELEVENLABS_TTS_MODEL || 'eleven_multilingual_v2',
      voice_settings: { stability: 0.5, similarity_boost: 0.75 },
    },
    {
      headers: {
        'xi-api-key': apiKey,
        'Content-Type': 'application/json',
        Accept: 'audio/mpeg',
      },
      responseType: 'arraybuffer',
      timeout: 45000,
    }
  );
  fs.writeFileSync(outMp3, Buffer.from(res.data));
}

router.post('/generate', validateBody(ttsSchema), async (req, res) => {
  const { engine, voice, language, scriptText, segments, apiKey } = req.validated;
  const isAdmin = req.user?.role === 'admin';

  // Enforce API key check for paid engines
  let resolvedKey = String(apiKey || '').trim();
  if (engine === 'gemini') {
    if (!resolvedKey && req.user?.role !== 'admin') {
      const userId = req.user?.userId || req.user?.id || req.user?.sub;
      if (userId) resolvedKey = String(await getUserCredential(userId, 'GEMINI_API_KEY') || '').trim();
    }
    if (!resolvedKey && isAdmin) resolvedKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!resolvedKey) {
      return res.status(400).json({
        error: 'Gemini API key missing! Please put your GEMINI_API_KEY in Settings -> API Credentials first.',
        code: 'MISSING_API_KEY',
      });
    }
  } else if (engine === 'elevenlabs') {
    if (!resolvedKey && req.user?.role !== 'admin') {
      const userId = req.user?.userId || req.user?.id || req.user?.sub;
      if (userId) resolvedKey = String(await getUserCredential(userId, 'ELEVENLABS_API_KEY') || '').trim();
    }
    if (!resolvedKey && isAdmin) resolvedKey = String(process.env.ELEVENLABS_API_KEY || '').trim();
    if (!resolvedKey) {
      return res.status(400).json({
        error: 'ElevenLabs API key missing! Please put your ELEVENLABS_API_KEY in Settings -> API Credentials first.',
        code: 'MISSING_API_KEY',
      });
    }
  }

  const workDir = path.join(__dirname, '..', 'renders', `tts_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`);
  fs.mkdirSync(workDir, { recursive: true });

  try {
    const outMp3 = path.join(workDir, 'voiceover.mp3');

    const synthOne = async (txt, fileOut) => {
      if (engine === 'edge') {
        await synthEdge(
          txt,
          voice || (language === 'en' ? 'en-IN-NeerjaNeural' : 'hi-IN-SwaraNeural'),
          language,
          fileOut
        );
      } else if (engine === 'google') {
        await synthGoogleTranslate(sanitizeTtsText(txt), language, fileOut);
      } else if (engine === 'gemini') {
        await synthGemini(txt, voice || 'Puck', resolvedKey, workDir, fileOut);
      } else if (engine === 'elevenlabs') {
        await synthElevenLabs(txt, voice, resolvedKey, fileOut);
      }
    };

    // For Gemini & ElevenLabs, synthesize in 1 single API call to avoid RPM rate-limits (Gemini Free = 3 RPM)
    if ((engine === 'gemini' || engine === 'elevenlabs') && Array.isArray(segments) && segments.length > 0) {
      const combinedScript = segments
        .map((s) => `${sanitizeTtsText(s.questionText)}\n...\n${sanitizeTtsText(s.answerText)}`)
        .join('\n\n...\n\n');
      const raw = path.join(workDir, 'raw_single.mp3');
      await synthOne(combinedScript, raw);
      await runFfmpeg(['-y', '-i', raw, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', outMp3]);
    } else if (Array.isArray(segments) && segments.length > 0) {
      const silShort = path.join(workDir, 'sil_short.mp3');
      const silLong = path.join(workDir, 'sil_long.mp3');
      await createSilenceMp3(silShort, 0.4);
      await createSilenceMp3(silLong, 0.85);

      const concatList = [];
      for (let i = 0; i < segments.length; i++) {
        const seg = segments[i];
        const qRaw = path.join(workDir, `q_${i}_raw.mp3`);
        const aRaw = path.join(workDir, `a_${i}_raw.mp3`);
        const qNorm = path.join(workDir, `q_${i}.mp3`);
        const aNorm = path.join(workDir, `a_${i}.mp3`);

        await synthOne(seg.questionText, qRaw);
        await runFfmpeg(['-y', '-i', qRaw, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', qNorm]);
        concatList.push(`file '${qNorm.replace(/\\/g, '/')}'`);
        concatList.push(`file '${silShort.replace(/\\/g, '/')}'`);

        await synthOne(seg.answerText, aRaw);
        await runFfmpeg(['-y', '-i', aRaw, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '48k', aNorm]);
        concatList.push(`file '${aNorm.replace(/\\/g, '/')}'`);
        concatList.push(`file '${silLong.replace(/\\/g, '/')}'`);
      }

      const listPath = path.join(workDir, 'concat.txt');
      fs.writeFileSync(listPath, concatList.join('\n'), 'utf8');
      await runFfmpeg([
        '-y',
        '-f', 'concat',
        '-safe', '0',
        '-i', listPath,
        '-c:a', 'libmp3lame',
        '-b:a', '64k',
        outMp3,
      ]);
    } else if (scriptText) {
      const raw = path.join(workDir, 'raw.mp3');
      await synthOne(scriptText, raw);
      await runFfmpeg(['-y', '-i', raw, '-ar', '24000', '-ac', '1', '-c:a', 'libmp3lame', '-b:a', '64k', outMp3]);
    } else {
      return res.status(400).json({ error: 'Provide either segments or scriptText for TTS generation.' });
    }

    const audioBase64 = fs.readFileSync(outMp3).toString('base64');
    return res.json({
      ok: true,
      engine,
      voice: voice || 'default',
      mime: 'audio/mpeg',
      filename: `voiceover_${engine}_${Date.now()}.mp3`,
      audioBase64,
    });
  } catch (err) {
    console.error('[TTS Generate Error]', err?.response?.data || err?.message || err);
    const msg =
      err?.response?.data?.error?.message ||
      err?.response?.data?.detail?.message ||
      err?.message ||
      'TTS generation failed';
    return res.status(500).json({ error: msg });
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
});

module.exports = router;
