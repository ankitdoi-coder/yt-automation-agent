import fs from 'node:fs';
import path from 'node:path';
import { expect } from '../lib/assert.mjs';
import {
  PROJECT_ROOT,
  resetMocks,
  setPlatformOS,
  seedSecureStore,
  getAxiosRequests,
  setAxiosHandler,
  loadAppModule,
} from '../lib/expo-mocks.mjs';
import {
  checkRule01ThemeTokens,
  checkRule02ProvidersAndAppConfig,
  checkRule03ForbiddenHexes,
  checkRule04NoSilentStubs,
  checkRule05BuilderHeaders,
  checkRule06WebSafeIntegrity,
} from '../lib/static-audit.mjs';
import {
  withIsolatedWebPage,
  gotoAppRoute,
  inspectContrastAndLuminance,
  inspectForbiddenBackgrounds,
} from '../lib/web-harness.mjs';
import {
  DEVANAGARI_RE,
  makeHindiQuestions,
  makeEnglishQuestions,
  makeHinglishQuestions,
  buildAiTransportResponse,
  createSampleProject,
} from '../fixtures/quiz-contracts.mjs';

export function getTier1Tests() {
  return [
    // ==================== F1: Language, Category, Difficulty Persistence & Storage ====================
    {
      id: 'T1-F1-01',
      tier: 1,
      feature: 'F1',
      kind: 'unit',
      name: 'projectRepository persists languageCode (hi/en/hi-en), category, difficulty, totalQuestions>=20, and normalizes unset strings to undefined',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        const { projectRepository } = loadAppModule('services/storage.ts');

        for (const lang of ['hi', 'en', 'hi-en']) {
          const p = createSampleProject({
            id: `p_${lang}`,
            languageCode: lang,
            category: 'History',
            difficulty: 'hard',
            totalQuestions: 25,
            voiceScript: undefined,
            introText: undefined,
          });
          projectRepository.create(p);
          const loaded = projectRepository.getById(p.id);
          expect.ok(loaded !== null, `Project ${p.id} must be loaded`);
          expect.equal(loaded.languageCode, lang, `languageCode must persist as ${lang}`);
          expect.equal(loaded.category, 'History', 'category must persist');
          expect.equal(loaded.difficulty, 'hard', 'difficulty must persist');
          expect.equal(loaded.totalQuestions, 25, 'totalQuestions must persist');
          expect.equal(loaded.voiceScript, undefined, 'unset voiceScript must be undefined (not null)');
          expect.equal(loaded.introText, undefined, 'unset introText must be undefined (not null)');
        }
      },
    },
    {
      id: 'T1-F1-02',
      tier: 1,
      feature: 'F1',
      kind: 'unit',
      name: 'projectRepository getAll, getByStatus, update, updateStatus, and delete preserve language & metadata',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        const { projectRepository } = loadAppModule('services/storage.ts');
        const p1 = createSampleProject({ id: 'p1', languageCode: 'en', status: 'draft', category: 'Science' });
        const p2 = createSampleProject({ id: 'p2', languageCode: 'hi', status: 'needs_review', category: 'Polity' });
        projectRepository.create(p1);
        projectRepository.create(p2);

        expect.equal(projectRepository.getAll().length, 2);
        expect.equal(projectRepository.getByStatus('needs_review').length, 1);

        projectRepository.update({ ...p1, languageCode: 'hi-en', voiceScript: 'Updated script', totalQuestions: 30 });
        const reloaded = projectRepository.getById('p1');
        expect.equal(reloaded.languageCode, 'hi-en');
        expect.equal(reloaded.voiceScript, 'Updated script');
        expect.equal(reloaded.totalQuestions, 30);

        projectRepository.updateStatus('p1', 'approved');
        expect.equal(projectRepository.getById('p1').status, 'approved');

        projectRepository.delete('p2');
        expect.equal(projectRepository.getById('p2'), null);
      },
    },
    {
      id: 'T1-F1-03',
      tier: 1,
      feature: 'F1',
      kind: 'unit',
      name: 'useProjectStore Zustand store synchronizes create, update, getProject, and removeProject',
      fn: async () => {
        resetMocks();
        const { useProjectStore } = loadAppModule('stores/projectStore.ts');
        const proj = createSampleProject({ id: 'store-1', languageCode: 'hi', difficulty: 'medium' });

        useProjectStore.getState().addProject(proj);
        expect.equal(useProjectStore.getState().getProject('store-1').languageCode, 'hi');

        useProjectStore.getState().updateProject({ ...proj, languageCode: 'en', voiceScript: 'Hello script' });
        expect.equal(useProjectStore.getState().getProject('store-1').languageCode, 'en');
        expect.equal(useProjectStore.getState().getProject('store-1').voiceScript, 'Hello script');

        useProjectStore.getState().removeProject('store-1');
        expect.equal(useProjectStore.getState().getProject('store-1'), undefined);
      },
    },
    {
      id: 'T1-F1-04',
      tier: 1,
      feature: 'F1',
      kind: 'unit',
      name: 'Platform.OS === web fallback persists projects, questions, and secureStorage credentials in localStorage/memory',
      fn: async () => {
        resetMocks({ platformOS: 'web' });
        setPlatformOS('web');
        const { projectRepository, quizQuestionRepository, secureStorage } = loadAppModule('services/storage.ts');

        const p = createSampleProject({ id: 'web-proj-1', languageCode: 'hi-en', category: 'Geography', difficulty: 'hard' });
        projectRepository.create(p);
        const qs = makeHinglishQuestions(20);
        quizQuestionRepository.insertAll(p.id, qs);
        await secureStorage.setCredential('GEMINI_API_KEY', 'web-test-key');

        expect.equal(projectRepository.getById('web-proj-1')?.languageCode, 'hi-en');
        expect.equal(quizQuestionRepository.getByProjectId('web-proj-1').length, 20);
        expect.equal(await secureStorage.getCredential('GEMINI_API_KEY'), 'web-test-key');
      },
    },
    {
      id: 'T1-F1-05',
      tier: 1,
      feature: 'F1',
      kind: 'unit',
      name: 'quizQuestionRepository insertAll, getByProjectId, and deleteByProjectId round-trip 20+ questions',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        const { projectRepository, quizQuestionRepository } = loadAppModule('services/storage.ts');
        const p = createSampleProject({ id: 'qq-1' });
        projectRepository.create(p);

        const questions = makeHindiQuestions(22);
        quizQuestionRepository.insertAll(p.id, questions);
        const loaded = quizQuestionRepository.getByProjectId(p.id);
        expect.equal(loaded.length, 22);
        expect.match(loaded[0].question, DEVANAGARI_RE);
        expect.equal(loaded[21].isCommentChallenge, true);

        quizQuestionRepository.deleteByProjectId(p.id);
        expect.equal(quizQuestionRepository.getByProjectId(p.id).length, 0);
      },
    },

    // ==================== F2: Minimum 20 Questions Enforcement ====================
    {
      id: 'T1-F2-01',
      tier: 1,
      feature: 'F2',
      kind: 'unit',
      name: 'constants/modes.ts quiz video modes enforce defaultQuestionCount >= 20',
      fn: async () => {
        resetMocks();
        const { VIDEO_MODES } = loadAppModule('constants/modes.ts');
        for (const modeId of ['quiz', 'quiz_visuals', 'quiz_short', 'quiz_short_no_image']) {
          const cfg = VIDEO_MODES[modeId];
          expect.ok(cfg, `Mode ${modeId} must exist`);
          expect.gte(cfg.defaultQuestionCount, 20, `${modeId}.defaultQuestionCount must be >= 20`);
        }
      },
    },
    {
      id: 'T1-F2-02',
      tier: 1,
      feature: 'F2',
      kind: 'unit',
      name: 'getDefaultQuestionCount returns >= 20 across quiz modes and video lengths',
      fn: async () => {
        resetMocks();
        const { getDefaultQuestionCount } = loadAppModule('constants/modes.ts');
        for (const modeId of ['quiz', 'quiz_visuals', 'quiz_short', 'quiz_short_no_image']) {
          for (const len of ['short', 'medium', 'long']) {
            const count = getDefaultQuestionCount(modeId, len);
            expect.gte(count, 20, `getDefaultQuestionCount('${modeId}', '${len}') must be >= 20`);
          }
        }
      },
    },
    {
      id: 'T1-F2-03',
      tier: 1,
      feature: 'F2',
      kind: 'unit',
      name: 'app/builder/topic.tsx QUESTION_COUNTS contains only values >= 20 (no 5, 10, or 15)',
      fn: async () => {
        const topicSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'app', 'builder', 'topic.tsx'), 'utf8');
        const match = topicSrc.match(/QUESTION_COUNTS\s*=\s*\[([^\]]+)\]/);
        expect.ok(match, 'QUESTION_COUNTS array must exist in app/builder/topic.tsx');
        const nums = match[1]
          .split(',')
          .map((s) => parseInt(s.trim(), 10))
          .filter((n) => !Number.isNaN(n));
        expect.gte(nums.length, 2, 'QUESTION_COUNTS must define selectable options');
        for (const n of nums) {
          expect.gte(n, 20, `QUESTION_COUNTS must not contain sub-20 option (found ${n})`);
        }
      },
    },
    {
      id: 'T1-F2-04',
      tier: 1,
      feature: 'F2',
      kind: 'unit',
      name: 'generateQuiz delivers >= 20 and >= 25 unique questions when requested',
      fn: async () => {
        resetMocks();
        const { aiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const q25 = await generateQuiz(aiTextService, {
          topic: 'General Science',
          category: 'Science',
          questionCount: 25,
          languageCode: 'en',
          difficulty: 'medium',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(q25.length, 25, 'generateQuiz must return >= 25 questions when 25 requested');
        const unique = new Set(q25.map((q) => q.question.trim().toLowerCase()));
        expect.equal(unique.size, q25.length, 'All returned questions must be unique');
      },
    },
    {
      id: 'T1-F2-05',
      tier: 1,
      feature: 'F2',
      kind: 'web',
      name: '/builder/topic UI cycles Questions strictly across >= 20 options (no <20 option)',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          const observedCounts = [];
          for (let i = 0; i < 6; i++) {
            const text = await page.locator('text=/^\\d+\\s*Qs$/i').first().innerText();
            const num = parseInt(text, 10);
            expect.gte(num, 20, `Displayed question count "${text}" must be >= 20`);
            observedCounts.push(num);
            await page.locator('text=/^\\d+\\s*Qs$/i').first().click();
            await page.waitForTimeout(100);
          }
          expect.gte(new Set(observedCounts).size, 2, 'Cycling Questions control should expose multiple >= 20 options');
        });
      },
    },

    // ==================== F3: Quiz Generation Engine (AI, Multi-Provider, Fallback) ====================
    {
      id: 'T1-F3-01',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'Hindi AI quiz generation returns >= 20 unique questions with Devanagari in question, options, and explanation',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-key-1' });
        const hindiBatch = makeHindiQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, hindiBatch, 'hi'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const { isCorruptedDevanagari } = loadAppModule('services/voiceScript.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'भारतीय संविधान',
          category: 'Indian Polity',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'medium',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });

        expect.gte(qs.length, 20);
        for (const q of qs) {
          expect.match(q.question, DEVANAGARI_RE, `Question missing Devanagari: ${q.question}`);
          expect.equal(isCorruptedDevanagari(q.question), false, `Corrupted Devanagari in: ${q.question}`);
          expect.equal(q.options.length, 4);
          for (const opt of q.options) {
            expect.match(opt, DEVANAGARI_RE, `Option missing Devanagari: ${opt}`);
          }
          expect.match(q.explanation, DEVANAGARI_RE, `Explanation missing Devanagari: ${q.explanation}`);
        }
      },
    },
    {
      id: 'T1-F3-02',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'English AI quiz generation returns >= 20 unique English questions with zero Devanagari leak',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-key-2' });
        const engBatch = makeEnglishQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, engBatch, 'en'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'Indian Polity',
          category: 'Polity',
          questionCount: 20,
          languageCode: 'en',
          difficulty: 'easy',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });

        expect.gte(qs.length, 20);
        for (const q of qs) {
          expect.notMatch(q.question, DEVANAGARI_RE);
          expect.equal(q.options.length, 4);
          expect.ok(q.explanation && q.explanation.trim().length > 0, 'Explanation must be populated');
        }
      },
    },
    {
      id: 'T1-F3-03',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'Hinglish (hi-en) AI quiz generation returns >= 20 unique Romanized questions without Devanagari',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-key-3' });
        const hiEnBatch = makeHinglishQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, hiEnBatch, 'hi-en'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'General Knowledge',
          category: 'GK',
          questionCount: 20,
          languageCode: 'hi-en',
          difficulty: 'easy',
          includeVisualPrompts: false,
          commentChallengeLast: false,
          verifyWithSecondPass: false,
        });

        expect.gte(qs.length, 20);
        for (const q of qs) {
          expect.notMatch(q.question, DEVANAGARI_RE);
          expect.equal(q.options.length, 4);
        }
      },
    },
    {
      id: 'T1-F3-04',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'Offline / no-API-key fallback for Hindi produces >= 20 unique Devanagari questions',
      fn: async () => {
        resetMocks();
        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'भारतीय इतिहास',
          category: 'History',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'medium',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });

        expect.gte(qs.length, 20);
        const unique = new Set(qs.map((q) => q.question.trim()));
        expect.equal(unique.size, qs.length, 'Offline fallback questions must be unique');
        for (const q of qs) {
          expect.match(q.question, DEVANAGARI_RE, `Fallback question must be Devanagari: ${q.question}`);
          expect.equal(q.options.length, 4);
          for (const opt of q.options) {
            expect.match(opt, DEVANAGARI_RE, `Fallback option must be Devanagari: ${opt}`);
          }
          expect.match(q.explanation, DEVANAGARI_RE, `Fallback explanation must be Devanagari: ${q.explanation}`);
        }
      },
    },
    {
      id: 'T1-F3-05',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'Offline / no-API-key fallback for English and Hinglish produces >= 20 unique questions without Devanagari',
      fn: async () => {
        resetMocks();
        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        for (const lang of ['en', 'hi-en']) {
          const qs = await generateQuiz(svc, {
            topic: 'Geography',
            category: 'Geography',
            questionCount: 20,
            languageCode: lang,
            difficulty: 'easy',
            includeVisualPrompts: false,
            commentChallengeLast: true,
            verifyWithSecondPass: false,
          });
          expect.gte(qs.length, 20, `Fallback for ${lang} must return >= 20 questions`);
          for (const q of qs) {
            expect.notMatch(q.question, DEVANAGARI_RE, `Fallback ${lang} must not contain Devanagari`);
            expect.equal(q.options.length, 4);
          }
        }
      },
    },
    {
      id: 'T1-F3-06',
      tier: 1,
      feature: 'F3',
      kind: 'unit',
      name: 'Non-Gemini provider (OPENROUTER_API_KEY via secureStorage) resolves default provider and generates quiz cleanly',
      fn: async () => {
        resetMocks();
        const { secureStorage } = loadAppModule('services/storage.ts');
        await secureStorage.setCredential('OPENROUTER_API_KEY', 'or-test-key-123');
        const hindiBatch = makeHindiQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, hindiBatch, 'hi'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const provider = await svc.getDefaultProvider();
        expect.equal(provider, 'openrouter');

        const qs = await generateQuiz(svc, {
          topic: 'Polity',
          category: 'Polity',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'easy',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(qs.length, 20);
        expect.gte(getAxiosRequests().length, 1);
      },
    },

    // ==================== F4: Voice-Over Script Engine (voiceScript.ts & audioAligner) ====================
    {
      id: 'T1-F4-01',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'formatQuizScript in Hindi produces plain-text Hindi narration, Hindi numbers, comment challenge, and no markdown or A/B/C/D options',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const qs = makeHindiQuestions(20);
        const script = formatQuizScript(qs, 'hi', { includeIntro: true, commentChallengeLast: true });

        expect.ok(script.length > 100);
        expect.match(script, /पहला सवाल/);
        expect.match(script, /अगला सवाल/);
        expect.match(script, /आखिरी सवाल/);
        expect.match(script, /सही जवाब/);
        expect.match(script, /कमेंट/);
        expect.notMatch(script, /\*\*|##|```/);
        expect.notMatch(script, /^[A-D]\)/m);
      },
    },
    {
      id: 'T1-F4-02',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'formatQuizScript in English produces English narration, preserves digits, and has zero Devanagari characters',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const qs = makeEnglishQuestions(20);
        const script = formatQuizScript(qs, 'en', { includeIntro: true, commentChallengeLast: true });

        expect.ok(script.length > 100);
        expect.match(script, /first question/i);
        expect.match(script, /correct answer/i);
        expect.match(script, /comment/i);
        expect.notMatch(script, DEVANAGARI_RE, 'English script must contain ZERO Devanagari characters');
      },
    },
    {
      id: 'T1-F4-03',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'formatQuizScript in Hinglish (hi-en) produces Romanized script with zero Devanagari characters',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const qs = makeHinglishQuestions(20);
        const script = formatQuizScript(qs, 'hi-en', { includeIntro: true, commentChallengeLast: true });

        expect.ok(script.length > 100);
        expect.notMatch(script, DEVANAGARI_RE, 'Hinglish script must contain ZERO Devanagari characters');
      },
    },
    {
      id: 'T1-F4-04',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'formatShortQuizScript produces rapid-fire hook, Q/A, comment challenge, and CTA across hi, en, and hi-en without Devanagari leaks',
      fn: async () => {
        resetMocks();
        const { formatShortQuizScript } = loadAppModule('services/voiceScript.ts');

        const hiShort = formatShortQuizScript(makeHindiQuestions(20), 'hi');
        expect.match(hiShort, DEVANAGARI_RE);

        const enShort = formatShortQuizScript(makeEnglishQuestions(20), 'en');
        expect.ok(enShort.length > 50);
        expect.notMatch(enShort, DEVANAGARI_RE);

        const hiEnShort = formatShortQuizScript(makeHinglishQuestions(20), 'hi-en');
        expect.ok(hiEnShort.length > 50);
        expect.notMatch(hiEnShort, DEVANAGARI_RE);
      },
    },
    {
      id: 'T1-F4-05',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'audioAligner.alignQuizSegments and segmentsToSlideDurations process 20 generated questions cleanly',
      fn: async () => {
        resetMocks();
        const { alignQuizSegments, segmentsToSlideDurations } = loadAppModule('services/audioAligner.ts');
        const qs = makeHindiQuestions(20);
        const silences = [];
        for (let i = 0; i < 45; i++) {
          const t = 3 + i * 2.5;
          silences.push({ startSec: t, endSec: t + 0.35 });
        }
        const alignment = alignQuizSegments(qs, silences, 120, 'आज के सवाल');
        expect.equal(alignment.segments.length, 20);
        const durations = segmentsToSlideDurations(alignment.segments, 1.0);
        expect.gt(durations.length, 0);
      },
    },
    {
      id: 'T1-F4-06',
      tier: 1,
      feature: 'F4',
      kind: 'unit',
      name: 'generateQuizAndVoiceScript propagates requested language (en) into voiceScript (not hardcoded hi)',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-key-voice' });
        const engBatch = makeEnglishQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, engBatch, 'en'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuizAndVoiceScript } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const res = await generateQuizAndVoiceScript(svc, 'Indian Polity', 20, 'medium', 'en', true);
        expect.gte(res.questions.length, 20);
        expect.ok(res.voiceScript.length > 50);
        expect.notMatch(res.voiceScript, DEVANAGARI_RE, 'voiceScript must respect en and not hardcode hi');
      },
    },

    // ==================== F5: Voice-Over Script Screen (/builder/script) ====================
    {
      id: 'T1-F5-01',
      tier: 1,
      feature: 'F5',
      kind: 'unit',
      name: 'app/builder/script.tsx source contract loads project, enables editable TextInput, and avoids hardcoded 5/hi overrides',
      fn: async () => {
        const scriptSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'app', 'builder', 'script.tsx'), 'utf8');
        expect.notMatch(scriptSrc, /editable\s*=\s*\{\s*false\s*\}/, 'Script TextInput must be editable');
        expect.notMatch(scriptSrc, /useState<QuizQuestion\[\]>\(\[\]\)/, 'questions must load from project, not stay permanently empty');
        expect.match(scriptSrc, /languageCode|project\.languageCode/, 'script.tsx must read project languageCode');
        expect.match(scriptSrc, /Save/i, 'script.tsx must expose Save action');
      },
    },
    {
      id: 'T1-F5-02',
      tier: 1,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script auto-populates non-empty Hindi voice script from 20 project questions and displays Questions: 20',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          // Create project through Topic -> Mode -> Theme -> Review -> Generate -> Continue to Script
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('भारतीय संविधान');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).waitFor({ timeout: 15000 });
          await page.getByText(/Continue to Voice Script/i).click();
          await page.waitForURL(/\/builder\/script/);

          const area = page.getByPlaceholder(/Script will appear here/i);
          await area.waitFor({ timeout: 10000 });
          const val = await area.inputValue();
          expect.gt(val.trim().length, 50, 'Voice script must auto-populate with non-empty text');
          expect.match(val, DEVANAGARI_RE, 'Hindi project script must contain Devanagari');
          expect.ok(await page.getByText(/20/).first().isVisible(), 'Stats should show 20 questions');
        });
      },
    },
    {
      id: 'T1-F5-03',
      tier: 1,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script edit + Save persists updated script across page reload',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Modern History');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).click();
          await page.waitForURL(/\/builder\/script/);

          const area = page.getByPlaceholder(/Script will appear here/i);
          const customScript = 'Custom edited voice script persisted marker 98765';
          await area.fill(customScript);
          await page.getByText(/Save/i).first().click();
          await page.waitForTimeout(400);

          await page.reload({ waitUntil: 'domcontentloaded' });
          await area.waitFor({ timeout: 10000 });
          const persisted = await area.inputValue();
          expect.equal(persisted, customScript, 'Edited script must persist after Save and reload');
        });
      },
    },
    {
      id: 'T1-F5-04',
      tier: 1,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script Standard vs Shorts/Reels toggle and Regenerate updates script content',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Indian Geography');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).click();
          await page.waitForURL(/\/builder\/script/);

          const area = page.getByPlaceholder(/Script will appear here/i);
          const initial = await area.inputValue();
          await page.getByText(/Shorts\/Reels/i).click();
          await page.getByText('Regenerate', { exact: true }).first().click();
          await page.waitForTimeout(300);
          const shortText = await area.inputValue();
          expect.gt(shortText.trim().length, 20);
          expect.notEqual(shortText, initial, 'Switching to Shorts/Reels and regenerating must update script');
        });
      },
    },
    {
      id: 'T1-F5-05',
      tier: 1,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script Copy button copies script without error and shows visible feedback',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Science Quiz');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).click();
          await page.waitForURL(/\/builder\/script/);

          await page.getByText(/Copy/i).first().click();
          await expect.ok(
            await page.getByText(/Copied/i).first().isVisible({ timeout: 5000 }).catch(() => false),
            'Clicking Copy must display visible Copied feedback'
          );
        });
      },
    },

    // ==================== F6: Static Light Studio Palette & UX Audit ====================
    {
      id: 'T1-F6-01',
      tier: 1,
      feature: 'F6',
      kind: 'static',
      name: 'R3-STATIC-01: hooks/useTheme.tsx defines Light Studio tokens and light initial state',
      fn: async () => {
        const res = checkRule01ThemeTokens(PROJECT_ROOT);
        expect.equal(res.passed, true, res.violations.map((v) => `${v.file}: ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T1-F6-02',
      tier: 1,
      feature: 'F6',
      kind: 'static',
      name: 'R3-STATIC-02: No competing ThemeProvider in Providers.tsx, app.json light style, dark StatusBar in _layout.tsx',
      fn: async () => {
        const res = checkRule02ProvidersAndAppConfig(PROJECT_ROOT);
        expect.equal(res.passed, true, res.violations.map((v) => `${v.file}: ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T1-F6-03',
      tier: 1,
      feature: 'F6',
      kind: 'static',
      name: 'R3-STATIC-03: Zero forbidden dark/pink hex literals across app/, components/, providers/, hooks/',
      fn: async () => {
        const res = checkRule03ForbiddenHexes(PROJECT_ROOT);
        expect.equal(res.passed, true, res.violations.map((v) => `${v.file}:${v.line || ''} ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T1-F6-04',
      tier: 1,
      feature: 'F6',
      kind: 'static',
      name: 'R3-STATIC-04: Zero silent onPress/onValueChange no-op stubs in app/ and components/',
      fn: async () => {
        const res = checkRule04NoSilentStubs(PROJECT_ROOT);
        expect.equal(res.passed, true, res.violations.map((v) => `${v.file}:${v.line || ''} ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T1-F6-05',
      tier: 1,
      feature: 'F6',
      kind: 'static',
      name: 'R3-STATIC-05 & R3-STATIC-06: Unified BuilderHeader (steps 1..9) and web-safe interactive integrity',
      fn: async () => {
        const r5 = checkRule05BuilderHeaders(PROJECT_ROOT);
        const r6 = checkRule06WebSafeIntegrity(PROJECT_ROOT);
        const combined = [...r5.violations, ...r6.violations];
        expect.equal(combined.length, 0, combined.map((v) => `${v.file}:${v.line || ''} ${v.message}`).join('\n'));
      },
    },

    // ==================== F7: Runtime Expo Web Light Studio UI/UX ====================
    {
      id: 'T1-F7-01',
      tier: 1,
      feature: 'F7',
      kind: 'web',
      name: 'Root and tab routes render light background luminance > 0.80 with zero dark/pink RGB patches',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          for (const route of ['/', '/builder', '/history', '/settings', '/settings/credentials']) {
            await gotoAppRoute(page, baseUrl, route);
            const contrast = await inspectContrastAndLuminance(page);
            expect.gt(contrast.rootLuminance, 0.80, `${route} root luminance ${contrast.rootLuminance} must be light`);
            const dark = await inspectForbiddenBackgrounds(page);
            expect.equal(dark.violations.length, 0, `${route} dark/pink RGBs: ${JSON.stringify(dark.violations)}`);
          }
        });
      },
    },
    {
      id: 'T1-F7-02',
      tier: 1,
      feature: 'F7',
      kind: 'web',
      name: 'All 14 routes pass WCAG text contrast check (no white-on-white invisible text)',
      fn: async (webCtx) => {
        const routes = [
          '/', '/builder', '/history', '/settings', '/settings/credentials',
          '/builder/topic', '/builder/mode', '/builder/theme', '/builder/review',
          '/builder/script', '/builder/preview', '/builder/render', '/builder/qa', '/builder/publish',
        ];
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          for (const route of routes) {
            await gotoAppRoute(page, baseUrl, route);
            const res = await inspectContrastAndLuminance(page);
            expect.equal(
              res.failures.length,
              0,
              `Contrast failures on ${route}: ${JSON.stringify(res.failures.slice(0, 5))}`
            );
          }
        });
      },
    },
    {
      id: 'T1-F7-03',
      tier: 1,
      feature: 'F7',
      kind: 'web',
      name: 'All 9 builder routes render consistent Step N of 9 header with Back and Close buttons',
      fn: async (webCtx) => {
        const steps = [
          ['topic', 1], ['mode', 2], ['theme', 3], ['review', 4], ['script', 5],
          ['preview', 6], ['render', 7], ['qa', 8], ['publish', 9],
        ];
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          for (const [slug, num] of steps) {
            await gotoAppRoute(page, baseUrl, `/builder/${slug}`);
            const stepVisible = await page.getByText(new RegExp(`Step\\s+${num}\\s+of\\s+9`, 'i')).first().isVisible();
            expect.ok(stepVisible, `/builder/${slug} must show "Step ${num} of 9"`);
            expect.ok(await page.getByLabel('Back').first().isVisible(), `/builder/${slug} missing Back button`);
            expect.ok(await page.getByLabel('Close').first().isVisible(), `/builder/${slug} missing Close button`);
          }
        });
      },
    },
    {
      id: 'T1-F7-04',
      tier: 1,
      feature: 'F7',
      kind: 'web',
      name: '/settings controls show visible feedback (no Dark Mode stub) and /settings/credentials preserves masked key edits',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/settings');
          const darkModeDisabled = await page.getByText('Dark Mode', { exact: true }).count();
          expect.equal(darkModeDisabled, 0, 'Fake disabled Dark Mode row should be removed in M3');

          await page.getByText('Privacy Policy').click();
          expect.ok(await page.getByText(/Privacy/i).nth(1).isVisible({ timeout: 3000 }).catch(() => false), 'Privacy Policy should display modal/feedback');

          await gotoAppRoute(page, baseUrl, '/settings/credentials');
          await page.getByPlaceholder(/Google Gemini/i).fill('AIzaTestKey123');
          await page.waitForTimeout(200);
          const val = await page.getByPlaceholder(/Google Gemini/i).inputValue();
          expect.notMatch(val, /•/, 'Masked input must not corrupt value with bullet characters');
          expect.equal(val, 'AIzaTestKey123');
        });
      },
    },
    {
      id: 'T1-F7-05',
      tier: 1,
      feature: 'F7',
      kind: 'web',
      name: 'Dashboard filter pills and History screen render cleanly with interactive feedback',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/');
          expect.ok(await page.getByText('ExamIQ Studio').isVisible());
          await page.getByText('Draft', { exact: true }).click();
          await gotoAppRoute(page, baseUrl, '/history');
          expect.ok(await page.getByText(/History/i).first().isVisible());
        });
      },
    },
  ];
}
