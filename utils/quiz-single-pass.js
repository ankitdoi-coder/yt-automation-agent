'use strict';

const fs = require('fs');
const path = require('path');
const os = require('os');
const { runFFmpeg: defaultRunFFmpeg } = require('./ffmpeg');
const { LETTERS, numberToHindiWords, convertNumbersInText } = require('./quiz-narration');

/**
 * Quiz Question Generation Prompt (from smart-study-quiz-maker.html PROMPT)
 */
const QUIZ_PROMPT_TEMPLATE = [
  'तुम एक क्विज़ बनाने वाले असिस्टेंट हो।',
  '',
  'नियम:',
  '- हर प्रश्न में ठीक 4 विकल्प हों।',
  '- सही उत्तर A, B, C, D में बराबर बँटा हो, एक ही अक्षर बार-बार न आए।',
  '- तथ्य बिल्कुल सही हों और प्रश्न दोहराए न जाएँ।',
  '- प्रश्न छोटे और साफ़ हों। विकल्प भी छोटे रखो।',
  '- कोई भूमिका, व्याख्या, टेबल, बोल्ड या markdown न लगाओ।',
  '',
  'हर प्रश्न बिल्कुल इसी फ़ॉर्मेट में लिखो:',
  '',
  '1. प्रश्न यहाँ लिखो?',
  'A) पहला विकल्प',
  'B) दूसरा विकल्प',
  'C) तीसरा विकल्प',
  'D) चौथा विकल्प',
  'उत्तर: B',
].join('\n');

/**
 * Voice-Over Script Prompt (from smart-study-quiz-maker.html VOP)
 */
const VOICE_SCRIPT_PROMPT_TEMPLATE = [
  'नीचे दिए क्विज़ की वॉइस ओवर स्क्रिप्ट बनाओ। नियम:',
  '- प्रश्न नंबर, विकल्प (A/B/C/D) और कोई अतिरिक्त जानकारी मत लिखो।',
  '- हर प्रश्न ऐसे लिखो: पहली लाइन में सिर्फ़ प्रश्न, दूसरी लाइन में "इसका सही जवाब है— (सही उत्तर)।"',
  '- दो प्रश्नों के बीच एक खाली लाइन रखो।',
  '- संख्याएँ, सन्, प्रतिशत और फ़ॉर्मूले बोलने के हिसाब से शब्दों में लिखो (जैसे 1526 → पंद्रह सौ छब्बीस, 71% → इकहत्तर प्रतिशत, CFC → सीएफसी)।',
  '- प्रश्न और उत्तर वही रखो जो क्विज़ में हैं, अपनी तरफ़ से कुछ मत जोड़ो।',
  '- पूरा आउटपुट एक ही कोड ब्लॉक में दो।',
].join('\n');

function normalizeQuestionItem(item, idx = 0) {
  if (!item || typeof item !== 'object') return null;
  const qText = String(item.q || item.question || '').trim();
  if (!qText) return null;

  let opts = [];
  if (Array.isArray(item.o)) {
    opts = item.o.map(o => String(typeof o === 'object' ? (o.text || o.label || '') : o).trim());
  } else if (Array.isArray(item.options)) {
    opts = item.options.map(o => String(typeof o === 'object' ? (o.text || o.label || '') : o).trim());
  }
  if (opts.length < 4) return null;
  opts = opts.slice(0, 4);

  let c = -1;
  if (Number.isInteger(item.c) && item.c >= 0 && item.c < 4) c = item.c;
  else if (Number.isInteger(item.answerIndex) && item.answerIndex >= 0 && item.answerIndex < 4) c = item.answerIndex;
  else if (Number.isInteger(item.correct_index) && item.correct_index >= 0 && item.correct_index < 4) c = item.correct_index;
  else if (Number.isInteger(item.correctIndex) && item.correctIndex >= 0 && item.correctIndex < 4) c = item.correctIndex;
  else {
    const letter = String(item.correctOption || item.correctLetter || item.correct || '').trim().toUpperCase();
    const li = LETTERS.indexOf(letter);
    if (li >= 0) c = li;
  }
  if (c < 0 && item.answerText) {
    const ansLower = String(item.answerText).trim().toLowerCase();
    const matchIdx = opts.findIndex(o => o.toLowerCase() === ansLower);
    if (matchIdx >= 0) c = matchIdx;
  }
  if (c < 0) c = 0;

  return { q: qText, o: opts, c, number: item.number || idx + 1 };
}

/**
 * Formats structured questions into the plain-text quiz format expected by VOP.
 */
function formatQuestionsAsQuizText(questions = []) {
  return (questions || [])
    .map((raw, idx) => {
      const q = normalizeQuestionItem(raw, idx);
      if (!q) return '';
      return [
        `${idx + 1}. ${q.q}`,
        `A) ${q.o[0]}`,
        `B) ${q.o[1]}`,
        `C) ${q.o[2]}`,
        `D) ${q.o[3]}`,
        `उत्तर: ${LETTERS[q.c]}`,
      ].join('\n');
    })
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Parses plain-text quiz (from PROMPT output) into structured { q, o, c } items.
 * Direct port of parse() in smart-study-quiz-maker.html.
 */
function parseQuizText(text = '') {
  const lines = String(text || '')
    .replace(/\r/g, '')
    .replace(/[*`#]/g, '')
    .split('\n')
    .map(s => s.trim())
    .filter(Boolean);

  const out = [];
  let cur = null;
  let m;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if ((m = l.match(/^(?:प्रश्न\s*|Q\.?\s*)?(\d+)\s*[.):\-]\s*(.+)$/i))) {
      cur = { q: m[2].trim(), o: [], c: -1 };
      out.push(cur);
    } else if (cur && (m = l.match(/(?:उत्तर|answer|ans)\s*[:：\-]?\s*\(?\s*([A-Da-d])\b/i))) {
      cur.c = 'abcd'.indexOf(m[1].toLowerCase());
    } else if (cur && (m = l.match(/^[•\-\s]*\(?([A-Da-d])[).]\s*(.+)$/))) {
      let x = m[2];
      const mk = /[✔✅]/.test(x);
      x = x.replace(/[✔✅]/g, '').trim();
      if (cur.o.length < 4) {
        cur.o.push(x);
        if (mk) cur.c = cur.o.length - 1;
      }
    } else if (cur && !cur.o.length) {
      cur.q += ' ' + l;
    }
  }

  return out.filter(q => q.o.length === 4 && q.c >= 0);
}

/**
 * Builds the VOP prompt for Gemini LLM.
 */
function buildVoiceScriptPrompt(quizInput, options = {}) {
  const quizText = Array.isArray(quizInput)
    ? formatQuestionsAsQuizText(quizInput)
    : String(quizInput || '').trim();

  const extraRules = [];
  if (options.commentChallengeLast) {
    extraRules.push('- आखिरी प्रश्न के लिए दूसरी लाइन में उत्तर न लिखें, बल्कि लिखें: "इसका सही जवाब आप कमेंट बॉक्स में बताइए।"');
  }

  const promptBody = extraRules.length
    ? VOICE_SCRIPT_PROMPT_TEMPLATE + '\n' + extraRules.join('\n')
    : VOICE_SCRIPT_PROMPT_TEMPLATE;

  return `${promptBody}\n\nक्विज़:\n${quizText}`;
}

/**
 * Strips markdown code fences and normalizes line breaks in Gemini VOP output.
 */
function cleanVoiceScriptOutput(rawText = '') {
  let text = String(rawText || '').replace(/\r\n/g, '\n').trim();
  const fenceMatch = text.match(/```(?:[a-zA-Z0-9_-]+)?\n([\s\S]*?)```/);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  } else {
    text = text.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/```$/, '').trim();
  }
  return text.replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Deterministic fallback voice script (port of #cq + Hindi speakable numbers).
 */
function buildFallbackVoiceScript(questions = [], options = {}) {
  const normalized = (questions || []).map((q, i) => normalizeQuestionItem(q, i)).filter(Boolean);
  const blocks = normalized.map((q, idx) => {
    const isLast = idx === normalized.length - 1;
    const qSpoken = convertNumbersInText(q.q);
    if (isLast && options.commentChallengeLast) {
      const qNumWord = numberToHindiWords(idx + 1) || String(idx + 1);
      return `${qSpoken}\nसवाल नंबर ${qNumWord} का सही जवाब आप कमेंट बॉक्स में बताइए।`;
    }
    const ansSpoken = convertNumbersInText(q.o[q.c]);
    return `${qSpoken}\nइसका सही जवाब है— ${ansSpoken}।`;
  });

  if (options.introText && String(options.introText).trim()) {
    return `${convertNumbersInText(String(options.introText).trim())}\n\n${blocks.join('\n\n')}`;
  }
  return blocks.join('\n\n');
}

/**
 * Generates a single-pass voice-over script using the provided Gemini/AITextService instance.
 * Falls back cleanly to deterministic script if the LLM call fails or returns malformed blocks.
 */
async function generateVoiceScriptWithGemini(questions = [], aiTextService, options = {}) {
  const normalized = (questions || []).map((q, i) => normalizeQuestionItem(q, i)).filter(Boolean);
  if (!normalized.length) return '';

  const fallback = buildFallbackVoiceScript(normalized, options);
  if (!aiTextService || typeof aiTextService.generateText !== 'function' || !aiTextService.isAvailable()) {
    return fallback;
  }

  try {
    const prompt = buildVoiceScriptPrompt(normalized, options);
    const raw = await aiTextService.generateText(prompt, {
      model: options.model || aiTextService.model,
      maxTokens: options.maxTokens || 4096,
      temperature: options.temperature ?? 0.3,
    });
    const cleaned = cleanVoiceScriptOutput(raw);
    let blocks = cleaned.split(/\n\s*\n/).map(b => b.trim()).filter(Boolean);
    if (blocks.length === normalized.length + 1 && !blocks[0].includes('\n') && blocks.slice(1).every(b => b.includes('\n'))) {
      blocks = blocks.slice(1);
    }
    if (blocks.length >= normalized.length) {
      const selected = blocks.slice(0, normalized.length);
      if (selected.every(b => b.includes('\n'))) {
        if (options.introText && String(options.introText).trim()) {
          return `${convertNumbersInText(String(options.introText).trim())}\n\n${selected.join('\n\n')}`;
        }
        return selected.join('\n\n');
      }
    }
  } catch (_) {
    // Fall back to deterministic speakable script
  }

  return fallback;
}

/**
 * Single-pass Gemini LLM: generates BOTH quiz questions AND the VOP voice script
 * using the same Gemini model.
 */
async function generateQuizAndVoiceScriptWithGemini({
  topic,
  count = 10,
  difficulty = 'मध्यम',
  language = 'हिंदी',
  aiTextService,
  model,
  commentChallengeLast = false,
  introText = '',
} = {}) {
  if (!aiTextService || typeof aiTextService.generateText !== 'function' || !aiTextService.isAvailable()) {
    throw new Error('AITextService with Gemini is required for generateQuizAndVoiceScriptWithGemini');
  }

  const targetModel = model || aiTextService.model;
  const quizPrompt = [
    QUIZ_PROMPT_TEMPLATE,
    '',
    `टॉपिक: ${topic || 'सामान्य ज्ञान'}`,
    `प्रश्नों की संख्या: ${count}`,
    `कठिनाई स्तर: ${difficulty}`,
    `भाषा: ${language}`,
    'पूरा आउटपुट केवल प्रश्नों के रूप में दो।',
  ].join('\n');

  const rawQuiz = await aiTextService.generateText(quizPrompt, {
    model: targetModel,
    maxTokens: 4096,
    temperature: 0.7,
  });

  const questions = parseQuizText(cleanVoiceScriptOutput(rawQuiz));
  if (!questions.length) {
    throw new Error('Gemini quiz generation produced 0 valid parsed questions');
  }

  const voiceScript = await generateVoiceScriptWithGemini(questions, aiTextService, {
    model: targetModel,
    commentChallengeLast,
    introText,
  });

  return {
    questions,
    voiceScript,
    model: targetModel,
  };
}

/**
 * Computes 10ms window average absolute amplitude envelope AV from 16-bit signed LE mono PCM.
 * Matches loadAudio() in smart-study-quiz-maker.html.
 */
function computeAudioEnvelopeFromPcm(pcmBuffer, sampleRate = 24000) {
  if (!pcmBuffer || pcmBuffer.length < 2) {
    return { envelope: new Float32Array(0), duration: 0, sampleRate };
  }
  const totalSamples = Math.floor(pcmBuffer.length / 2);
  const w = Math.max(1, Math.floor(sampleRate * 0.01));
  const n = Math.floor(totalSamples / w);
  const AV = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    let sum = 0;
    const startSample = i * w;
    for (let j = 0; j < w; j++) {
      const sample = pcmBuffer.readInt16LE((startSample + j) * 2) / 32768;
      sum += Math.abs(sample);
    }
    AV[i] = sum / w;
  }

  return {
    envelope: AV,
    duration: totalSamples / sampleRate,
    sampleRate,
  };
}

/**
 * Decodes any audio file to 24kHz mono s16le PCM via FFmpeg and returns its 10ms envelope + duration.
 */
async function extractAudioEnvelope(audioPath, runFFmpegFn = defaultRunFFmpeg, sampleRate = 24000) {
  const tmpPcm = path.join(os.tmpdir(), `quiz_env_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.pcm`);
  try {
    await runFFmpegFn([
      '-y', '-i', audioPath,
      '-f', 's16le', '-acodec', 'pcm_s16le', '-ac', '1', '-ar', String(sampleRate),
      tmpPcm,
    ]);
    const buf = await fs.promises.readFile(tmpPcm);
    return computeAudioEnvelopeFromPcm(buf, sampleRate);
  } finally {
    await fs.promises.unlink(tmpPcm).catch(() => {});
  }
}

/**
 * Detects silent intervals [startSec, endSec] where AV[i] < threshold for >= minBins (default 15 = 150ms).
 * Direct port of sils(th) in smart-study-quiz-maker.html.
 */
function detectSilences(AV, threshold = 0.022, minBins = 15) {
  const out = [];
  if (!AV || !AV.length) return out;
  let s0 = -1;
  const n = AV.length;
  for (let i = 0; i < n; i++) {
    if (AV[i] < threshold) {
      if (s0 < 0) s0 = i;
    } else if (s0 >= 0) {
      if (i - s0 >= minBins) out.push([s0 / 100, i / 100]);
      s0 = -1;
    }
  }
  if (s0 >= 0 && n - s0 >= minBins) out.push([s0 / 100, n / 100]);
  return out;
}

/**
 * Dynamic programming alignment of N questions against detected silences.
 * Direct port of align() in smart-study-quiz-maker.html, with optional leading introText support.
 */
function alignQuizSegments(questions = [], silences = [], totalDuration = 0, options = {}) {
  const Qs = (questions || []).map((q, i) => normalizeQuestionItem(q, i)).filter(Boolean);
  const N = Qs.length;
  if (!N) {
    return { segs: [], introEnd: 0, ok: true };
  }

  const SIL = Array.isArray(silences) ? silences : [];
  const n = SIL.length;
  const TD = Number(totalDuration) || 0;
  const st = SIL.map(a => a[0]);
  const en = SIL.map(a => a[1]);
  const mid = SIL.map(a => (a[0] + a[1]) / 2);
  const du = SIL.map(a => a[1] - a[0]);

  const sp = (s) => String(s || '').replace(/\d+/g, m => 'xxxxxxxxxxxxxxx'.slice(0, { 1: 3, 2: 5, 3: 9 }[m.length] || 15));
  const introLen = options.introText ? sp(options.introText).length : 0;
  const w = Qs.map(q => [sp(q.q).length, 16 + sp(q.o[q.c]).length]);

  let tot = introLen;
  w.forEach(a => { tot += a[0] + a[1]; });
  if (tot <= 0) tot = 1;

  const ex = [];
  let x = introLen;
  w.forEach(a => {
    ex.push([(x + a[0]) / tot * TD, (x + a[0] + a[1]) / tot * TD]);
    x += a[0] + a[1];
  });
  const introEx = introLen > 0 ? (introLen / tot * TD) : 0;

  const da = st.map((_, i) => {
    const g = st[i + 1] - en[i];
    return i + 1 < n && g >= 0.8 && g <= 1.3 && du[i + 1] >= 0.2 && du[i + 1] <= 0.55;
  });

  function cq(k, i) {
    return Math.pow(mid[i] - ex[k][0], 2) * 0.15 - 70 * (da[i] ? 1 : 0) - 25 * Math.min(du[i], 0.7);
  }
  function ca(k, j) {
    return Math.pow(mid[j] - ex[k][1], 2) * 0.15 - 25 * Math.min(du[j], 0.7);
  }

  const be = [];
  const bp = [];
  for (let k = 0; k < N; k++) {
    be.push({});
    bp.push({});
  }

  for (let i = 0; i < n; i++) {
    if (introLen > 0 && mid[i] < introEx * 0.4) continue;
    be[0][i] = cq(0, i);
  }

  for (let k = 0; k < N - 1; k++) {
    for (const key of Object.keys(be[k])) {
      const i = Number(key);
      const c = be[k][i];
      for (let j = i + 1; j < n; j++) {
        if (st[j] < en[i] + 0.9) continue;
        const ac = ca(k, j);
        for (let i2 = j + 1; i2 < n; i2++) {
          if (st[i2] < en[j] + 0.2) continue;
          if (mid[i2] - mid[j] >= 16) break;
          const v = c + ac + cq(k + 1, i2);
          if (be[k + 1][i2] === undefined || v < be[k + 1][i2]) {
            be[k + 1][i2] = v;
            bp[k + 1][i2] = [i, j];
          }
        }
      }
    }
  }

  let fin = -1;
  let fv = 1e18;
  const tailGuard = Math.min(4.5, TD * 0.25);
  for (const qKey of Object.keys(be[N - 1])) {
    const qIdx = Number(qKey);
    if (be[N - 1][qIdx] < fv && mid[qIdx] <= TD - tailGuard) {
      fv = be[N - 1][qIdx];
      fin = qIdx;
    }
  }
  // If tailGuard was too strict, relax to any valid end before TD
  if (fin < 0) {
    for (const qKey of Object.keys(be[N - 1])) {
      const qIdx = Number(qKey);
      if (be[N - 1][qIdx] < fv && mid[qIdx] < TD) {
        fv = be[N - 1][qIdx];
        fin = qIdx;
      }
    }
  }

  const qe = [];
  const ae = [];
  const qi = [];
  const ok = fin >= 0 && TD > 0;

  if (ok) {
    let cur = fin;
    qe[N - 1] = mid[fin];
    qi[N - 1] = fin;
    for (let k = N - 1; k > 0; k--) {
      const p = bp[k][cur];
      qe[k - 1] = mid[p[0]];
      qi[k - 1] = p[0];
      ae[k - 1] = mid[p[1]];
      cur = p[0];
    }
    ae[N - 1] = TD;
  } else {
    for (let k = 0; k < N; k++) {
      qe[k] = ex[k][0];
      ae[k] = k < N - 1 ? ex[k][1] : TD;
    }
  }

  let introEnd = 0;
  if (introLen > 0) {
    let bestIntro = introEx;
    let bestDist = 1e9;
    const firstQi = qi[0];
    for (let i = 0; i < n; i++) {
      if (firstQi !== undefined && i >= firstQi) break;
      if (mid[i] >= qe[0] - 0.5) break;
      const dist = Math.abs(mid[i] - introEx);
      if (dist < bestDist) {
        bestDist = dist;
        bestIntro = mid[i];
      }
    }
    introEnd = Math.max(0.5, Math.min(bestIntro, Math.max(0.5, qe[0] - 0.5)));
  }

  const out = [];
  for (let k = 0; k < N; k++) {
    out.push({
      qs: k ? ae[k - 1] : introEnd,
      qe: qe[k],
      ae: ae[k],
      an: qi[k] !== undefined
        ? (da[qi[k]] ? en[qi[k] + 1] : en[qi[k]] + 1.35)
        : qe[k] + 1.35,
    });
  }

  return { segs: out, introEnd, ok };
}

/**
 * Evaluates multiple silence thresholds and returns the best-aligned result.
 * Direct port of bestAlign() in smart-study-quiz-maker.html.
 */
function bestAlignQuizSegments(questions = [], AV, totalDuration = 0, options = {}) {
  let bst = null;
  let bs = 1e9;
  const thresholds = [0.015, 0.03, 0.04, 0.022];

  for (const th of thresholds) {
    const silences = detectSilences(AV, th);
    const r = alignQuizSegments(questions, silences, totalDuration, options);
    let bad = 0;
    const g = r.segs;
    const N = g.length;
    for (let k = 0; k < N; k++) {
      const x = g[k];
      if (k < N - 1 && (x.ae - x.qe < 1.6 || x.ae - x.qe > 6.5)) bad++;
      if (k < N - 1 && (x.qe - x.qs < 1 || x.qe - x.qs > 10.5)) bad++;
    }
    if (!r.ok) bad += 50;
    if (bad < bs) {
      bs = bad;
      bst = { ...r, threshold: th, badCount: bad };
    }
  }

  return bst || { segs: [], introEnd: 0, ok: false, threshold: 0.022, badCount: 50 };
}

/**
 * Computes automatic playback speed multiplier to fit targetDurationSeconds.
 * Direct port of autoSpd() in smart-study-quiz-maker.html.
 */
function computeAutoSpeed(totalDuration, targetDurationSeconds = 0, options = {}) {
  const TD = Number(totalDuration) || 0;
  const L = Number(targetDurationSeconds) || 0;
  const maxSpeed = Number(options.maxSpeed) || 2.5;
  if (!TD || !L || TD <= L - 1) return 1.0;
  const r = Math.ceil((TD / (L - 1)) * 100) / 100;
  return Number(Math.min(maxSpeed, Math.max(1.0, r)).toFixed(2));
}

/**
 * Converts aligned segments into per-slide durations [q0, a0, q1, a1, ...] (or [intro, q0, a0, ...]).
 * Matches show()/seg() timing in smart-study-quiz-maker.html.
 */
function segmentsToSlideDurations(segs = [], speed = 1.0, options = {}) {
  const RT = Math.max(0.5, Number(speed) || 1.0);
  const durations = [];
  let effectiveIntroEnd = options.introEnd && options.introEnd > 0 ? Number(options.introEnd) : 0;

  if (effectiveIntroEnd > 0) {
    if (segs.length > 0 && Number(segs[0].qs) === 0) {
      effectiveIntroEnd = Math.min(effectiveIntroEnd, Math.max(0.2, Number(segs[0].ae) - 0.5));
    }
    durations.push(Number((effectiveIntroEnd / RT).toFixed(3)));
  }

  for (let i = 0; i < segs.length; i++) {
    const g = segs[i];
    const qs = (i === 0 && effectiveIntroEnd > 0 && Number(g.qs) < effectiveIntroEnd) ? effectiveIntroEnd : Number(g.qs);
    const dd = Math.max(0.2, (Number(g.ae) - qs) / RT);
    const minPhase = Math.min(0.25, dd / 2);
    let revT = Math.min(Math.max(((g.an || g.qe + 1.3) - qs) / RT - 0.05, 2.3), dd - minPhase);
    if (revT < minPhase) revT = Math.max(minPhase, dd - minPhase);
    const ansT = Math.max(minPhase, dd - revT);
    durations.push(Number(revT.toFixed(3)));
    durations.push(Number(ansT.toFixed(3)));
  }

  return durations;
}

module.exports = {
  QUIZ_PROMPT_TEMPLATE,
  VOICE_SCRIPT_PROMPT_TEMPLATE,
  normalizeQuestionItem,
  formatQuestionsAsQuizText,
  parseQuizText,
  buildVoiceScriptPrompt,
  cleanVoiceScriptOutput,
  buildFallbackVoiceScript,
  generateVoiceScriptWithGemini,
  generateQuizAndVoiceScriptWithGemini,
  computeAudioEnvelopeFromPcm,
  extractAudioEnvelope,
  detectSilences,
  alignQuizSegments,
  bestAlignQuizSegments,
  computeAutoSpeed,
  segmentsToSlideDurations,
};
