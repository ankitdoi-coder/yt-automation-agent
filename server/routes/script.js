'use strict';

const express = require('express');
const { formatStrictQuizScript, formatShortQuizScript } = require('../../utils/quiz-narration');
const { validateBody, scriptRequestSchema } = require('./validate');

const router = express.Router();

function formatEnglishScript(questions, { scriptType, introText, commentChallengeLast }) {
  const lines = [];
  if (introText) lines.push(introText);
  else lines.push(`Today we have ${questions.length} important GK questions.`);

  questions.forEach((q, idx) => {
    const ans = q.options?.[q.answerIndex] || '';
    if (commentChallengeLast && idx === questions.length - 1 && questions.length > 1) {
      lines.push(`Question ${idx + 1}: ${q.question}\nTell us the right answer in the comments!`);
    } else if (scriptType === 'short') {
      lines.push(`${q.question}\nAnswer: ${ans}`);
    } else {
      lines.push(`Question ${idx + 1}: ${q.question}\nThe correct answer is ${ans}.`);
    }
  });
  return lines.join('\n\n');
}

function formatHinglishScript(questions, { introText, commentChallengeLast }) {
  const lines = [];
  if (introText) lines.push(introText);
  else lines.push(`Aaj hum dekhenge ${questions.length} mahatvapurna GK prashn.`);

  questions.forEach((q, idx) => {
    const ans = q.options?.[q.answerIndex] || '';
    if (commentChallengeLast && idx === questions.length - 1 && questions.length > 1) {
      lines.push(`Prashn ${idx + 1}: ${q.question}\nIska sahi jawab comment box mein batayein.`);
    } else {
      lines.push(`Prashn ${idx + 1}: ${q.question}\nIska sahi jawab hai ${ans}.`);
    }
  });
  return lines.join('\n\n');
}

router.post('/generate', validateBody(scriptRequestSchema), (req, res) => {
  try {
    const { questions, language, scriptType, commentChallengeLast, introText } = req.validated;
    const lang = String(language || 'hi').toLowerCase().trim();

    let script = '';
    if (lang === 'en' || lang === 'english') {
      script = formatEnglishScript(questions, { scriptType, introText, commentChallengeLast });
    } else if (lang === 'hi-en' || lang === 'hinglish') {
      script = formatHinglishScript(questions, { introText, commentChallengeLast });
    } else if (scriptType === 'short') {
      script = formatShortQuizScript(questions, 'hi', {
        hook: introText || 'दम है तो पांच में से तीन सही करके दिखाओ!',
        cta: 'पूरे टेस्ट और फ्री पीडीएफ के लिए सब्सक्राइब करें!',
      });
    } else {
      script = formatStrictQuizScript(questions, 'hi', {
        includeIntro: true,
        introText: introText || `आज हम देखेंगे सामान्य ज्ञान के ${questions.length} महत्वपूर्ण प्रश्न।`,
        commentChallengeLast,
      });
    }

    const wordCount = script.trim().split(/\s+/).filter(Boolean).length;
    const estimatedDurationSec = Math.max(10, Math.round((wordCount / 145) * 60));

    return res.json({
      success: true,
      language: lang,
      scriptType,
      wordCount,
      estimatedDurationSec,
      script,
    });
  } catch (error) {
    return res.status(500).json({ success: false, error: error.message || 'Script generation failed' });
  }
});

module.exports = router;
