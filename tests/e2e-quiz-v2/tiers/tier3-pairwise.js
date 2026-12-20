'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const {
  REPO_ROOT,
  applyEnvGuard,
  installPaidApiNetworkGuard,
  createIsolatedWorkspace,
  isolateImageGenerator,
  probeMedia,
  extractVideoFrame,
  inspectPng,
  computeMeanAbsDiff,
  verifyZeroExternalNetwork,
} = require('../lib/env-guard');

installPaidApiNetworkGuard();

const {
  REFERENCE_CANONICAL_ITEM,
  SCHEMA_YT_SCRIPT_QUIZ,
  SCHEMA_QUESTIONS_JSON,
  SCHEMA_FB_CONTENT_VAULT,
  LOCAL_BG_DATA_URI,
  clone,
  getDailyShorts3QSlice,
  BOUNDARY_LONG_QUESTION_150,
  BOUNDARY_LONG_EXPLANATION_350,
  BOUNDARY_HINDI_CONJUNCTS,
  BOUNDARY_MISSING_PART,
} = require('../lib/fixtures');

function qrPath(...parts) {
  return path.join(REPO_ROOT, 'quiz-renderer', ...parts);
}

function loadQuizRenderer() {
  return require(qrPath('index.js'));
}

const PROFILE_DIMS = Object.freeze({
  'reel-9x16': { width: 1080, height: 1920 },
  'shorts-9x16': { width: 1080, height: 1920 },
  'feed-1x1': { width: 1080, height: 1080 },
  'feed-4x5': { width: 1080, height: 1350 },
});

function buildSchemaInput(schemaKey, variant = 'normal') {
  if (schemaKey === 'yt-script') {
    const q = clone(SCHEMA_YT_SCRIPT_QUIZ.quiz.questions[0]);
    if (variant === 'long') {
      q.question = BOUNDARY_LONG_QUESTION_150.question;
      q.explanation = BOUNDARY_LONG_EXPLANATION_350.explanation;
    } else if (variant === 'conjuncts') {
      q.question = BOUNDARY_HINDI_CONJUNCTS.question;
      q.explanation = BOUNDARY_HINDI_CONJUNCTS.explanation;
    }
    return {
      raw: q,
      context: {
        subject: SCHEMA_YT_SCRIPT_QUIZ.subject,
        subjectSub: `(${SCHEMA_YT_SCRIPT_QUIZ.subjectHindi})`,
        part: variant === 'no-part' ? null : SCHEMA_YT_SCRIPT_QUIZ.partNumber,
      },
    };
  }
  if (schemaKey === 'daily-shorts') {
    const slice = getDailyShorts3QSlice();
    const q = clone(slice.questions[0]);
    if (variant === 'long') {
      q.question = BOUNDARY_LONG_QUESTION_150.question;
      q.explanation = BOUNDARY_LONG_EXPLANATION_350.explanation;
    } else if (variant === 'conjuncts') {
      q.question = BOUNDARY_HINDI_CONJUNCTS.question;
      q.explanation = BOUNDARY_HINDI_CONJUNCTS.explanation;
    }
    return {
      raw: q,
      context: {
        subject: slice.subject,
        subjectSub: `(${slice.subjectHindi})`,
        part: variant === 'no-part' ? null : slice.partNumber,
      },
    };
  }
  if (schemaKey === 'questions-json') {
    const item = clone(SCHEMA_QUESTIONS_JSON);
    if (variant === 'long') {
      item.q = BOUNDARY_LONG_QUESTION_150.question;
    } else if (variant === 'conjuncts') {
      item.q = BOUNDARY_HINDI_CONJUNCTS.question;
    }
    if (variant === 'no-part') {
      delete item.part;
    }
    return { raw: item, context: {} };
  }
  if (schemaKey === 'fb-vault') {
    const item = clone(SCHEMA_FB_CONTENT_VAULT);
    if (variant === 'long') {
      item.question = BOUNDARY_LONG_QUESTION_150.question;
      item.explanation = BOUNDARY_LONG_EXPLANATION_350.explanation;
    } else if (variant === 'conjuncts') {
      item.question = BOUNDARY_HINDI_CONJUNCTS.question;
      item.explanation = BOUNDARY_HINDI_CONJUNCTS.explanation;
    } else if (variant === 'no-part') {
      Object.assign(item, { topic: BOUNDARY_MISSING_PART.subject });
    }
    return { raw: item, context: {} };
  }
  return { raw: clone(REFERENCE_CANONICAL_ITEM), context: {} };
}

// 16 orthogonal pairwise combinations covering:
// 4 profiles x 4 repo schemas x showCtaButtons(T/F) x useAiBackground(F/T) x variant(normal/long/conjuncts/no-part)
const MATRIX_16 = [
  { id: 'T3-PW-01', profile: 'shorts-9x16', schema: 'yt-script', showCtaButtons: true, useAiBackground: false, variant: 'normal' },
  { id: 'T3-PW-02', profile: 'shorts-9x16', schema: 'daily-shorts', showCtaButtons: false, useAiBackground: true, variant: 'long' },
  { id: 'T3-PW-03', profile: 'shorts-9x16', schema: 'questions-json', showCtaButtons: true, useAiBackground: true, variant: 'conjuncts' },
  { id: 'T3-PW-04', profile: 'shorts-9x16', schema: 'fb-vault', showCtaButtons: false, useAiBackground: false, variant: 'no-part' },

  { id: 'T3-PW-05', profile: 'reel-9x16', schema: 'yt-script', showCtaButtons: false, useAiBackground: true, variant: 'conjuncts' },
  { id: 'T3-PW-06', profile: 'reel-9x16', schema: 'daily-shorts', showCtaButtons: true, useAiBackground: false, variant: 'no-part' },
  { id: 'T3-PW-07', profile: 'reel-9x16', schema: 'questions-json', showCtaButtons: false, useAiBackground: false, variant: 'normal' },
  { id: 'T3-PW-08', profile: 'reel-9x16', schema: 'fb-vault', showCtaButtons: true, useAiBackground: true, variant: 'long' },

  { id: 'T3-PW-09', profile: 'feed-1x1', schema: 'yt-script', showCtaButtons: false, useAiBackground: false, variant: 'long' },
  { id: 'T3-PW-10', profile: 'feed-1x1', schema: 'daily-shorts', showCtaButtons: true, useAiBackground: true, variant: 'normal' },
  { id: 'T3-PW-11', profile: 'feed-1x1', schema: 'questions-json', showCtaButtons: false, useAiBackground: true, variant: 'no-part' },
  { id: 'T3-PW-12', profile: 'feed-1x1', schema: 'fb-vault', showCtaButtons: true, useAiBackground: false, variant: 'conjuncts' },

  { id: 'T3-PW-13', profile: 'feed-4x5', schema: 'yt-script', showCtaButtons: true, useAiBackground: true, variant: 'no-part' },
  { id: 'T3-PW-14', profile: 'feed-4x5', schema: 'daily-shorts', showCtaButtons: false, useAiBackground: false, variant: 'conjuncts' },
  { id: 'T3-PW-15', profile: 'feed-4x5', schema: 'questions-json', showCtaButtons: true, useAiBackground: false, variant: 'long' },
  { id: 'T3-PW-16', profile: 'feed-4x5', schema: 'fb-vault', showCtaButtons: false, useAiBackground: true, variant: 'normal' },
];

const tests = [
  ...MATRIX_16.map((row) => ({
    id: row.id,
    feature: 'F1-F8',
    tier: 3,
    name: `Pairwise (${row.profile} × ${row.schema} × cta=${row.showCtaButtons} × aiBg=${row.useAiBackground} × ${row.variant}) [QUIZ_TEMPLATE=v2]`,
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { raw, context } = buildSchemaInput(row.schema, row.variant);
        const renderOpts = {
          browser,
          profile: row.profile,
          showCtaButtons: row.showCtaButtons,
          context,
        };
        if (row.useAiBackground) {
          renderOpts.backgroundDataUri = LOCAL_BG_DATA_URI;
        }
        const { result, externalRequests } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(raw, renderOpts),
          { browser }
        );
        assert.strictEqual(externalRequests.length, 0);

        const expected = PROFILE_DIMS[row.profile];
        const qInfo = await inspectPng(result.questionPng);
        const aInfo = await inspectPng(result.answerPng);
        assert.strictEqual(qInfo.width, expected.width);
        assert.strictEqual(qInfo.height, expected.height);
        assert.strictEqual(aInfo.width, expected.width);
        assert.strictEqual(aInfo.height, expected.height);
        assert.ok(qInfo.stats.channels[0].stdev > 5, `${row.id} questionPng must have non-trivial visual variance`);
        assert.ok(aInfo.stats.channels[0].stdev > 5, `${row.id} answerPng must have non-trivial visual variance`);
        const qaDiff = await computeMeanAbsDiff(result.questionPng, result.answerPng);
        assert.ok(
          qaDiff.mae255 > 5.0,
          `${row.id} questionPng and answerPng must visibly differ (mae=${qaDiff.mae255.toFixed(2)})`
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  })),

  {
    id: 'T3-PW-17',
    feature: 'F10-F12',
    tier: 3,
    name: 'Pairwise pipeline toggle: AIQuizImageGenerator (feed-4x5 × QUIZ_TEMPLATE=v2 × local bg) vs legacy (1x1)',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t3-pw-17-');
      try {
        const imgGen = new AIQuizImageGenerator();
        if (imgGen.aiGenerator) {
          imgGen.aiGenerator.aiHordeApiKey = '';
          imgGen.aiGenerator.pollinationsApiKey = '';
        }

        const outV2 = isolateImageGenerator(imgGen, ws.sub('v2')).outputDir;
        await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-4x5',
          useAiBackground: true,
          backgroundDataUri: LOCAL_BG_DATA_URI,
          quizTemplate: 'v2',
        });
        const v2Pngs = fs.readdirSync(outV2).filter(f => f.endsWith('.png'));
        assert.ok(v2Pngs.length >= 2, 'v2 photo post must output both Q & A PNGs');
        const v2Info = await inspectPng(path.join(outV2, v2Pngs[0]));
        assert.strictEqual(v2Info.height, 1350);

        const outLegacy = isolateImageGenerator(imgGen, ws.sub('legacy')).outputDir;
        await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), { quizTemplate: 'legacy' });
        const legacyPngs = fs.readdirSync(outLegacy).filter(f => f.endsWith('.png'));
        assert.ok(legacyPngs.length >= 1, 'legacy photo post must still output PNG');
        const legacyInfo = await inspectPng(path.join(outLegacy, legacyPngs[0]));
        assert.strictEqual(legacyInfo.height, 1080);
      } finally {
        ws.cleanup();
      }
    },
  },

  {
    id: 'T3-PW-18',
    feature: 'F10',
    tier: 3,
    name: 'Pairwise pipeline toggle: AIVideoGenerator Shorts (QUIZ_TEMPLATE=v2 vs legacy × shorts-9x16)',
    async fn() {
      assert.ok(
        fs.existsSync(path.join(REPO_ROOT, 'utils', 'ai-video-generator.legacy.js')),
        'Missing utils/ai-video-generator.legacy.js (M2 fallback required)'
      );
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));
      const ws = createIsolatedWorkspace('t3-pw-18-');
      try {
        const wav = ws.filePath('silent.wav');
        await ffmpegUtil.runFFmpeg([
          '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=3.0',
          '-t', '3.0', '-c:a', 'pcm_s16le', wav,
        ]);

        const gen = new AIVideoGenerator({});
        const outV2 = ws.filePath('v2.mp4');
        await gen.generateSlideshowVideo(clone(SCHEMA_YT_SCRIPT_QUIZ), [], wav, outV2, {
          isShort: true,
          quizTemplate: 'v2',
        });
        const mV2 = await probeMedia(outV2);
        assert.strictEqual(mV2.width, 1080);
        assert.strictEqual(mV2.height, 1920);
        assert.strictEqual(mV2.hasAudio, true);

        const outLeg = ws.filePath('legacy.mp4');
        await gen.generateSlideshowVideo(clone(SCHEMA_YT_SCRIPT_QUIZ), [], wav, outLeg, {
          isShort: true,
          quizTemplate: 'legacy',
        });
        const mLeg = await probeMedia(outLeg);
        assert.strictEqual(mLeg.width, 1080);
        assert.strictEqual(mLeg.height, 1920);
        assert.strictEqual(mLeg.hasAudio, true);

        let maxDiff = 0;
        for (const tSec of [0.4, 1.5, 2.5]) {
          const fV2 = await extractVideoFrame(outV2, ws.filePath(`v2_${tSec}.png`), tSec);
          const fLeg = await extractVideoFrame(outLeg, ws.filePath(`leg_${tSec}.png`), tSec);
          const diff = await computeMeanAbsDiff(fV2, fLeg);
          if (diff.mae255 > maxDiff) {
            maxDiff = diff.mae255;
          }
        }
        assert.ok(
          maxDiff > 5.0,
          `v2 and legacy Shorts must produce visually distinct frames (maxMae=${maxDiff.toFixed(2)})`
        );
      } finally {
        ws.cleanup();
      }
    },
  },
];

module.exports = tests;
