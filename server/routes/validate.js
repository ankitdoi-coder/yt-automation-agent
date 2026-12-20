'use strict';

const { z } = require('zod');

const ALLOWED_LANGUAGES = ['hi', 'en', 'hi-en', 'hindi', 'english', 'hinglish'];
const ALLOWED_DIFFICULTIES = ['easy', 'medium', 'hard'];
const ALLOWED_SCRIPT_TYPES = ['standard', 'short'];
const ALLOWED_THEMES = [
  'bright-mcq',
  'globe',
  'examiq-globe',
  'premium',
  'premium-gradient',
  'quiz_card_luxury',
  'quiz-card-luxury',
  'short_quiz_visuals',
  'short-quiz-visuals',
  'long_quiz_classic',
  'long-quiz-classic',
  'fb_legacy_white',
  'fb-legacy-white',
  'fb_legacy_ai_feed',
  'standard_slideshow',
  'youtube_thumbnail_quiz',
  'youtube-thumbnail',
];
const ALLOWED_PROFILES = [
  'shorts-9x16',
  'reel-9x16',
  'feed-4x5',
  'feed-1x1',
  'long-16x9',
  'youtube-shorts',
  'instagram-reels',
  'instagram-feed',
  'feed-square',
  'youtube-landscape',
];
const ALLOWED_PLATFORMS = ['youtube', 'facebook', 'instagram', 'zernio'];
const ALLOWED_PRIVACY = ['public', 'unlisted', 'private'];

const questionItemSchema = z.object({
  id: z.string().max(100).optional(),
  question: z.string().trim().min(1).max(500),
  options: z.array(z.string().trim().min(1).max(200)).min(2).max(4),
  answerIndex: z.number().int().min(0).max(3).optional(),
  correctIndex: z.number().int().min(0).max(3).optional(),
  explanation: z.string().max(600).optional(),
});

const quizRequestSchema = z.object({
  topic: z.string().trim().min(1, 'Topic is required').max(200),
  category: z.string().trim().max(80).optional().default('General Knowledge'),
  difficulty: z.enum(ALLOWED_DIFFICULTIES).optional().default('medium'),
  language: z.enum(ALLOWED_LANGUAGES).optional(),
  languageCode: z.enum(ALLOWED_LANGUAGES).optional(),
  count: z.coerce.number().int().min(1).max(30).optional().default(20),
  commentChallengeLast: z.boolean().optional().default(false),
  allowSmallCount: z.boolean().optional().default(false),
  geminiApiKey: z.string().trim().max(300).optional(),
});

const scriptRequestSchema = z.object({
  questions: z.array(questionItemSchema).min(1, 'At least 1 question is required').max(30),
  language: z.enum(ALLOWED_LANGUAGES).optional().default('hi'),
  scriptType: z.enum(ALLOWED_SCRIPT_TYPES).optional().default('standard'),
  commentChallengeLast: z.boolean().optional().default(true),
  introText: z.string().max(500).optional().default(''),
  topic: z.string().max(200).optional(),
  tone: z.string().max(50).optional(),
});

const renderRequestSchema = z.object({
  topic: z.string().trim().min(1).max(200).optional().default('GK Quiz'),
  language: z.enum(ALLOWED_LANGUAGES).optional().default('hi'),
  theme: z.enum(ALLOWED_THEMES).optional().default('bright-mcq'),
  profile: z.enum(ALLOWED_PROFILES).optional().default('shorts-9x16'),
  questions: z.array(questionItemSchema).min(1, 'At least 1 question is required').max(30),
  voiceScript: z.string().max(15000).optional().default(''),
});

const publishRequestSchema = z.object({
  jobId: z.string().trim().max(100).optional(),
  videoPath: z.string().trim().max(300).optional(),
  videoUrl: z.string().trim().max(500).optional(),
  title: z.string().trim().min(1).max(120).optional().default('ExamIQ Bharat GK Quiz #Shorts'),
  description: z.string().max(5000).optional().default(''),
  tags: z.array(z.string().max(50)).max(30).optional().default([]),
  privacyStatus: z.enum(ALLOWED_PRIVACY).optional().default('public'),
  platforms: z.array(z.enum(ALLOWED_PLATFORMS)).min(1).max(4).optional().default(['youtube']),
  firstComment: z.string().max(500).optional().default(''),
});

function validateBody(schema) {
  return (req, res, next) => {
    const parsed = schema.safeParse(req.body || {});
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
      return res.status(400).json({ error: `Invalid request: ${details.join('; ')}` });
    }
    req.validated = parsed.data;
    return next();
  };
}

module.exports = {
  validateBody,
  quizRequestSchema,
  scriptRequestSchema,
  renderRequestSchema,
  publishRequestSchema,
};
