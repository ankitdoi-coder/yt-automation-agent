'use strict';

const express = require('express');
const { AITextService } = require('../../utils/ai-text-service');
const { parseQuizText, normalizeQuestionItem } = require('../../utils/quiz-single-pass');
const { validateBody, quizRequestSchema } = require('./validate');
const { getUserCredential } = require('../saas-db');

const router = express.Router();

const HINDI_FALLBACK_BANK = [
  {
    question: 'भारतीय संविधान का कौन-सा अनुच्छेद मौलिक अधिकारों से संबंधित है?',
    options: ['अनुच्छेद 12-35', 'अनुच्छेद 36-51', 'अनुच्छेद 52-78', 'अनुच्छेद 79-122'],
    answerIndex: 0,
    explanation: 'मौलिक अधिकार संविधान के भाग III (अनुच्छेद 12 से 35) में वर्णित हैं।',
  },
  {
    question: 'भारत की राजधानी क्या है?',
    options: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'],
    answerIndex: 1,
    explanation: 'नई दिल्ली भारत की राजधानी है।',
  },
  {
    question: 'भारतीय संविधान सभा के स्थायी अध्यक्ष कौन थे?',
    options: ['डॉ. भीमराव अंबेडकर', 'डॉ. राजेंद्र प्रसाद', 'पंडित जवाहरलाल नेहरू', 'सरदार पटेल'],
    answerIndex: 1,
    explanation: 'डॉ. राजेंद्र प्रसाद 11 दिसंबर 1946 को स्थायी अध्यक्ष चुने गए थे।',
  },
  {
    question: 'भारत का राष्ट्रीय पशु कौन-सा है?',
    options: ['शेर', 'बाघ', 'हाथी', 'तेंदुआ'],
    answerIndex: 1,
    explanation: 'रॉयल बंगाल टाइगर (बाघ) भारत का राष्ट्रीय पशु है।',
  },
  {
    question: 'पानी का रासायनिक सूत्र क्या है?',
    options: ['CO2', 'H2O', 'O2', 'NaCl'],
    answerIndex: 1,
    explanation: 'पानी हाइड्रोजन के दो और ऑक्सीजन के एक परमाणु (H2O) से बनता है।',
  },
  {
    question: 'सौरमंडल का सबसे बड़ा ग्रह कौन-सा है?',
    options: ['पृथ्वी', 'मंगल', 'बृहस्पति', 'शनि'],
    answerIndex: 2,
    explanation: 'बृहस्पति सौरमंडल का सबसे बड़ा ग्रह है।',
  },
  {
    question: 'भारत में पंचायती राज व्यवस्था किस संशोधन से लागू हुई?',
    options: ['42वां संशोधन', '44वां संशोधन', '73वां संशोधन', '86वां संशोधन'],
    answerIndex: 2,
    explanation: '73वें संविधान संशोधन 1992 द्वारा पंचायती राज को संवैधानिक दर्जा मिला।',
  },
  {
    question: 'विश्व पर्यावरण दिवस कब मनाया जाता है?',
    options: ['5 जून', '22 अप्रैल', '16 सितंबर', '1 दिसंबर'],
    answerIndex: 0,
    explanation: 'हर साल 5 जून को विश्व पर्यावरण दिवस मनाया जाता है।',
  },
  {
    question: 'भारत का सबसे ऊँचा पर्वत शिखर कौन-सा है?',
    options: ['माउंट एवरेस्ट', 'कंचनजंघा', 'नंदा देवी', 'कामेत'],
    answerIndex: 1,
    explanation: 'कंचनजंघा भारत में स्थित सबसे ऊँचा पर्वत शिखर है।',
  },
  {
    question: 'लोकसभा का सदस्य बनने की न्यूनतम आयु क्या है?',
    options: ['18 वर्ष', '21 वर्ष', '25 वर्ष', '30 वर्ष'],
    answerIndex: 2,
    explanation: 'लोकसभा चुनाव लड़ने के लिए न्यूनतम आयु 25 वर्ष है।',
  },
];

function normalizeLanguageCode(lang) {
  const v = String(lang || 'hi').toLowerCase().trim();
  if (v === 'english' || v === 'en') return 'en';
  if (v === 'hinglish' || v === 'hi-en') return 'hi-en';
  return 'hi';
}

function buildLanguageQuizPrompt(topic, count, difficulty, langCode, category) {
  if (langCode === 'en') {
    return [
      `Generate exactly ${count} multiple-choice quiz questions STRICTLY about the topic "${topic}" (Difficulty: ${difficulty}) in clear English.`,
      'Rules:',
      `- Every single question MUST be directly about "${topic}" only. Do NOT mix questions from other unrelated subjects.`,
      '- Every question must have exactly 4 short options.',
      '- Distribute correct answers evenly across A, B, C, D.',
      '- Facts must be accurate and questions must not repeat.',
      '- Use this exact format for every question:',
      '1. Question text?',
      'A) Option 1',
      'B) Option 2',
      'C) Option 3',
      'D) Option 4',
      'Answer: B',
    ].join('\n');
  }

  if (langCode === 'hi-en') {
    return [
      `Generate exactly ${count} multiple-choice quiz questions STRICTLY about the topic "${topic}" (Difficulty: ${difficulty}) in natural Hinglish (Hindi words written in Roman script, easy to read).`,
      'Rules:',
      `- Every single question MUST be directly about "${topic}" only. Do NOT mix unrelated subjects.`,
      '- Every question must have exactly 4 short options.',
      '- Distribute correct answers evenly across A, B, C, D.',
      '- Format every question exactly like:',
      '1. Question text?',
      'A) Option 1',
      'B) Option 2',
      'C) Option 3',
      'D) Option 4',
      'Answer: B',
    ].join('\n');
  }

  return [
    `केवल विषय "${topic}" (कठिनाई: ${difficulty}) पर शुद्ध देवनागरी हिन्दी में ठीक ${count} बहुविकल्पीय (MCQ) प्रश्न बनाओ।`,
    'नियम:',
    `- सभी ${count} प्रश्न केवल "${topic}" विषय से ही होने चाहिए। किसी अन्य विषय (जैसे भूगोल, इतिहास, राजनीति) के प्रश्न बिल्कुल न मिलाएँ जब तक कि टॉपिक वही न हो।`,
    '- सभी प्रश्न, चारों विकल्प और उत्तर केवल देवनागरी हिन्दी में लिखो।',
    '- हर प्रश्न में ठीक 4 छोटे विकल्प हों।',
    '- सही उत्तर A, B, C, D में बराबर बाँटा हो।',
    '- कोई भूमिका, व्याख्या, टेबल या markdown न लगाओ।',
    'हर प्रश्न बिल्कुल इसी फ़ॉर्मेट में लिखो:',
    '1. प्रश्न यहाँ लिखो?',
    'A) पहला विकल्प',
    'B) दूसरा विकल्प',
    'C) तीसरा विकल्प',
    'D) चौथा विकल्प',
    'उत्तर: B',
  ].join('\n');
}

function buildFallbackQuestions(topic, count, difficulty, category, langCode) {
  const out = [];
  for (let i = 0; i < count; i++) {
    if (langCode === 'en') {
      out.push({
        id: `fb_${Date.now()}_${i}`,
        question: `(${topic}) Sample GK Question ${i + 1}: Which statement is correct about ${topic}?`,
        options: ['Option A', 'Option B', 'Option C', 'Option D'],
        answerIndex: i % 4,
        explanation: `Practice fallback question ${i + 1} on ${topic}. Configure an AI API key on the server for live LLM questions.`,
        category,
        difficulty,
        source: 'Offline Fallback',
        isCommentChallenge: i === count - 1,
      });
    } else if (langCode === 'hi-en') {
      out.push({
        id: `fb_${Date.now()}_${i}`,
        question: `${topic} par prashn ${i + 1}: Is vishay ka sahi tathya kaunsa hai?`,
        options: ['Vikalp A', 'Vikalp B', 'Vikalp C', 'Vikalp D'],
        answerIndex: i % 4,
        explanation: `${topic} ka abhyas prashn ${i + 1}.`,
        category,
        difficulty,
        source: 'Offline Fallback',
        isCommentChallenge: i === count - 1,
      });
    } else {
      const base = HINDI_FALLBACK_BANK[i % HINDI_FALLBACK_BANK.length];
      const suffix = i >= HINDI_FALLBACK_BANK.length ? ` (भाग ${Math.floor(i / HINDI_FALLBACK_BANK.length) + 1})` : '';
      out.push({
        id: `fb_${Date.now()}_${i}`,
        question: `${base.question}${suffix}`,
        options: [...base.options],
        answerIndex: base.answerIndex,
        explanation: base.explanation,
        category,
        difficulty,
        source: 'हिन्दी ऑफ़लाइन बैकअप',
        isCommentChallenge: i === count - 1,
      });
    }
  }
  return out;
}

router.post('/generate', validateBody(quizRequestSchema), async (req, res) => {
  try {
    const body = req.validated;
    const topic = body.topic;
    const category = body.category;
    const difficulty = body.difficulty;
    const langCode = normalizeLanguageCode(body.language || body.languageCode);
    const requestedCount = body.allowSmallCount
      ? Math.max(1, Math.min(30, body.count || 10))
      : Math.max(20, Math.min(30, body.count || 20));

    const isAdmin = req.user?.role === 'admin';
    let resolvedGeminiKey = String(body.geminiApiKey || '').trim();
    if (!resolvedGeminiKey && req.user?.role !== 'admin') {
      const userId = req.user?.userId || req.user?.id || req.user?.sub;
      if (userId) resolvedGeminiKey = String(await getUserCredential(userId, 'GEMINI_API_KEY') || '').trim();
    }
    if (!resolvedGeminiKey && isAdmin) {
      resolvedGeminiKey = String(process.env.GEMINI_API_KEY || '').trim();
    }
    if (!resolvedGeminiKey) {
      return res.status(400).json({
        error: 'Gemini API key is not connected. Open Settings → API Credentials and add your Gemini API key.',
        code: 'MISSING_API_KEY',
      });
    }
    const aiService = new AITextService(
      resolvedGeminiKey ? { gemini: { apiKey: resolvedGeminiKey } } : {}
    );
    const collected = [];
    const seen = new Set();
    let usedFallback = false;
    let providerUsed = 'offline_fallback';
    let lastAiError = null;

    if (aiService.isAvailable()) {
      for (let attempt = 0; attempt < 2 && collected.length < requestedCount; attempt++) {
        const remaining = requestedCount - collected.length;
        const prompt = buildLanguageQuizPrompt(topic, remaining, difficulty, langCode, category);
        try {
          const timeoutPromise = new Promise((_, reject) =>
            setTimeout(() => reject(new Error('AI provider timeout (45s)')), 45000)
          );
          const result = await Promise.race([
            aiService.generateText(prompt, { maxTokens: 8192, temperature: 0.7 }),
            timeoutPromise,
          ]);
          const rawText = typeof result === 'string' ? result : (result?.text || '');
          providerUsed = (typeof result === 'object' && result?.provider) || aiService.providerName || 'Google Gemini';
          const parsed = parseQuizText(rawText);
          for (const rawItem of parsed) {
            const norm = normalizeQuestionItem(rawItem, collected.length);
            if (!norm) continue;
            const qText = String(norm.q || norm.question || '').trim();
            const qOpts = Array.isArray(norm.o) ? norm.o : Array.isArray(norm.options) ? norm.options : [];
            const qAns = typeof norm.c === 'number' ? norm.c : typeof norm.answerIndex === 'number' ? norm.answerIndex : 0;
            const key = qText.toLowerCase();
            if (qText && qOpts.length === 4 && !seen.has(key)) {
              seen.add(key);
              collected.push({
                id: `q_${Date.now()}_${collected.length}`,
                question: qText,
                options: qOpts,
                answerIndex: qAns,
                explanation: String(rawItem?.explanation || ''),
                category,
                difficulty,
                source: providerUsed,
                isCommentChallenge: false,
              });
            }
          }
        } catch (err) {
          lastAiError = err?.message || String(err);
          console.warn(`[quiz/generate] Attempt ${attempt + 1} failed:`, lastAiError);
        }
      }
    }

    if (collected.length === 0 && aiService.isAvailable()) {
      return res.status(503).json({
        success: false,
        error: `AI could not generate questions for "${topic}" right now (${lastAiError || 'empty response'}). Please try again.`,
      });
    }

    if (collected.length < requestedCount) {
      usedFallback = true;
      const needed = requestedCount - collected.length;
      const fallback = buildFallbackQuestions(topic, needed, difficulty, category, langCode);
      for (const item of fallback) {
        collected.push(item);
      }
    }

    const finalQuestions = collected.slice(0, requestedCount).map((q, idx, arr) => ({
      ...q,
      isCommentChallenge: Boolean(req.body?.commentChallengeLast) && idx === arr.length - 1,
    }));

    return res.json({
      success: true,
      language: langCode,
      count: finalQuestions.length,
      provider: providerUsed,
      usedFallback,
      questions: finalQuestions,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message || 'Quiz generation failed' });
  }
});

module.exports = router;
