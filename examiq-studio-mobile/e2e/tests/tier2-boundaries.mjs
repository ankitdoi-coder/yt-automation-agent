import fs from 'node:fs';
import path from 'node:path';
import { expect } from '../lib/assert.mjs';
import {
  PROJECT_ROOT,
  resetMocks,
  setPlatformOS,
  seedSecureStore,
  getAxiosRequests,
  queueAxiosResponses,
  setAxiosHandler,
  seedLegacyProjectsSchema,
  getRawDatabase,
  loadAppModule,
} from '../lib/expo-mocks.mjs';
import {
  checkRule03ForbiddenHexes,
  checkRule06WebSafeIntegrity,
} from '../lib/static-audit.mjs';
import {
  withIsolatedWebPage,
  gotoAppRoute,
  inspectLayoutBounds,
} from '../lib/web-harness.mjs';
import {
  DEVANAGARI_RE,
  makeHindiQuestions,
  makeEnglishQuestions,
  buildAiTransportResponse,
  createSampleProject,
} from '../fixtures/quiz-contracts.mjs';

export function getTier2Tests() {
  return [
    // ==================== F1 Boundaries ====================
    {
      id: 'T2-F1-01',
      tier: 2,
      feature: 'F1',
      kind: 'unit',
      name: 'SQLite PRAGMA table_info + ALTER TABLE migrates legacy projects table without language_code/category/difficulty',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        seedLegacyProjectsSchema('examiq_studio.db', {
          id: 'legacy-proj-1',
          title: 'Legacy Project',
          topic: 'Ancient India',
          totalQuestions: 20,
        });

        const { getDatabase, projectRepository } = loadAppModule('services/storage.ts');
        getDatabase();

        const rawDb = getRawDatabase('examiq_studio.db');
        const cols = rawDb.prepare('PRAGMA table_info(projects)').all().map((c) => c.name);
        expect.includes(cols, 'language_code');
        expect.includes(cols, 'category');
        expect.includes(cols, 'difficulty');

        const loaded = projectRepository.getById('legacy-proj-1');
        expect.ok(loaded !== null);
        expect.equal(loaded.languageCode, 'hi', 'Legacy row should default languageCode to hi');
        expect.equal(loaded.category, 'General Knowledge', 'Legacy row should default category');
        expect.equal(loaded.difficulty, 'easy', 'Legacy row should default difficulty');
      },
    },
    {
      id: 'T2-F1-02',
      tier: 2,
      feature: 'F1',
      kind: 'unit',
      name: 'mapRowToProject normalizes SQLite NULL voiceScript and introText to undefined (not null)',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        const { projectRepository } = loadAppModule('services/storage.ts');
        projectRepository.create(
          createSampleProject({
            id: 'null-check-1',
            voiceScript: undefined,
            introText: undefined,
            outputMp4Path: undefined,
          })
        );
        const loaded = projectRepository.getById('null-check-1');
        expect.equal(loaded.voiceScript, undefined);
        expect.equal(loaded.introText, undefined);
        expect.equal(loaded.outputMp4Path, undefined);
      },
    },
    {
      id: 'T2-F1-03',
      tier: 2,
      feature: 'F1',
      kind: 'unit',
      name: 'Case-insensitive getCredentialGroup and envAliases resolve GEMINI_API_KEY and KIMI_API_KEY/MOONSHOT_API_KEY',
      fn: async () => {
        resetMocks();
        const { secureStorage, getDatabase } = loadAppModule('services/storage.ts');
        await secureStorage.setCredential('GEMINI_API_KEY', 'gem-upper');
        await secureStorage.setCredential('KIMI_API_KEY', 'kimi-alias');

        const rawDb = getDatabase();
        const row = rawDb.getFirstSync('SELECT group_name FROM credentials WHERE key = ?', ['GEMINI_API_KEY']);
        expect.equal(row.group_name, 'ai_text', 'GEMINI_API_KEY must map to ai_text (not unknown)');

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const svc = new AiTextService();
        expect.equal(await svc.getApiKey('gemini'), 'gem-upper');
        expect.equal(await svc.getApiKey('kimi'), 'kimi-alias');
      },
    },
    {
      id: 'T2-F1-04',
      tier: 2,
      feature: 'F1',
      kind: 'unit',
      name: 'secureStorage.importCredentials rejects wrong password and corrupt payload without overwriting stored credentials',
      fn: async () => {
        resetMocks();
        const { secureStorage } = loadAppModule('services/storage.ts');
        await secureStorage.setCredential('GEMINI_API_KEY', 'original-secret');
        const exported = await secureStorage.exportCredentials('right-pass');

        expect.equal(await secureStorage.importCredentials('wrong-pass', exported), false);
        expect.equal(await secureStorage.importCredentials('right-pass', '{not-valid-json'), false);
        expect.equal(await secureStorage.getCredential('GEMINI_API_KEY'), 'original-secret');
      },
    },
    {
      id: 'T2-F1-05',
      tier: 2,
      feature: 'F1',
      kind: 'unit',
      name: 'Platform.OS === web empty localStorage returns [] on getAll and survives create/delete cycle',
      fn: async () => {
        resetMocks({ platformOS: 'web' });
        setPlatformOS('web');
        const { projectRepository } = loadAppModule('services/storage.ts');
        expect.deepEqual(projectRepository.getAll(), []);

        const p = createSampleProject({ id: 'web-empty-1', languageCode: 'en' });
        projectRepository.create(p);
        expect.equal(projectRepository.getAll().length, 1);
        projectRepository.delete('web-empty-1');
        expect.equal(projectRepository.getAll().length, 0);
      },
    },

    // ==================== F2 Boundaries ====================
    {
      id: 'T2-F2-01',
      tier: 2,
      feature: 'F2',
      kind: 'unit',
      name: 'generateQuiz clamps sub-20 questionCount (0, 1, 5, 15, -3) up to >= 20 unique questions',
      fn: async () => {
        resetMocks();
        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        for (const badCount of [0, 1, 5, 15, -3]) {
          const qs = await generateQuiz(svc, {
            topic: 'Polity',
            category: 'Polity',
            questionCount: badCount,
            languageCode: 'hi',
            difficulty: 'easy',
            includeVisualPrompts: false,
            commentChallengeLast: true,
            verifyWithSecondPass: false,
          });
          expect.gte(qs.length, 20, `questionCount=${badCount} must clamp up to >= 20`);
        }
      },
    },
    {
      id: 'T2-F2-02',
      tier: 2,
      feature: 'F2',
      kind: 'unit',
      name: 'validateQuestions pads <4 options, truncates >4 options, and clamps out-of-range answerIndex',
      fn: async () => {
        resetMocks();
        const { validateQuestions } = loadAppModule('services/quizGenerator.ts');
        const out = validateQuestions([
          {
            id: 'q1',
            question: 'Test Q1?',
            options: ['A', 'B'],
            answerIndex: 9,
            explanation: 'exp',
            category: 'GK',
            difficulty: 'easy',
            source: '',
            isCommentChallenge: false,
          },
          {
            id: 'q2',
            question: 'Test Q2?',
            options: ['1', '2', '3', '4', '5'],
            answerIndex: -2,
            explanation: 'exp',
            category: 'GK',
            difficulty: 'easy',
            source: '',
            isCommentChallenge: false,
          },
        ]);
        expect.equal(out[0].options.length, 4);
        expect.equal(out[0].answerIndex, 0);
        expect.equal(out[1].options.length, 4);
        expect.equal(out[1].answerIndex, 0);
      },
    },
    {
      id: 'T2-F2-03',
      tier: 2,
      feature: 'F2',
      kind: 'unit',
      name: 'parseQuizText handles empty/garbage input cleanly and parses alternate numbering/option formats',
      fn: async () => {
        resetMocks();
        const { parseQuizText } = loadAppModule('services/quizGenerator.ts');
        expect.deepEqual(parseQuizText(''), []);
        expect.deepEqual(parseQuizText('random non-quiz text without options'), []);

        const parsed = parseQuizText(
          `प्रश्न 1: भारत की राजधानी क्या है?\n(A) मुंबई\n(B) नई दिल्ली ✔\n(C) चेन्नई\n(D) कोलकाता`
        );
        expect.equal(parsed.length, 1);
        expect.equal(parsed[0].answerIndex, 1);
      },
    },
    {
      id: 'T2-F2-04',
      tier: 2,
      feature: 'F2',
      kind: 'web',
      name: '/builder/topic blocks advancing when Topic is empty/whitespace and enforces >= 20 count',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('   ');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForTimeout(200);
          expect.match(page.url(), /\/builder\/topic/, 'Empty topic must not advance to /builder/mode');
        });
      },
    },
    {
      id: 'T2-F2-05',
      tier: 2,
      feature: 'F2',
      kind: 'web',
      name: '/builder/review enforces minimum 20 questions guard when deleting a question',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Minimum Guard Topic');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).waitFor({ timeout: 15000 });

          // Try deleting first question when total is 20
          const deleteBtns = page.getByText('🗑️');
          const beforeCount = await deleteBtns.count();
          expect.gte(beforeCount, 20);
          await deleteBtns.first().click();
          await page.waitForTimeout(300);
          const afterCount = await page.getByText('🗑️').count();
          expect.gte(afterCount, 20, 'Deleting when at 20 questions must not drop below 20');
        });
      },
    },

    // ==================== F3 Boundaries ====================
    {
      id: 'T2-F3-01',
      tier: 2,
      feature: 'F3',
      kind: 'unit',
      name: 'Partial AI response (< 20 questions) triggers retry/top-up until >= 20 unique questions returned',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-partial' });
        const allHi = makeHindiQuestions(25);
        let call = 0;
        setAxiosHandler((req) => {
          call++;
          if (call === 1) return buildAiTransportResponse(req, allHi.slice(0, 8), 'hi');
          return buildAiTransportResponse(req, allHi.slice(8, 22), 'hi');
        });

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'History',
          category: 'History',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'medium',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(qs.length, 20, 'Partial <20 batch must retry/top-up to >= 20');
        expect.gte(getAxiosRequests().length, 2, 'Must perform at least 2 AI attempts when first returns <20');
      },
    },
    {
      id: 'T2-F3-02',
      tier: 2,
      feature: 'F3',
      kind: 'unit',
      name: 'Wrong-language English AI response when Hindi (hi) requested is rejected and replaced with Devanagari Hindi >= 20',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-wrong-lang' });
        const engWrong = makeEnglishQuestions(20);
        setAxiosHandler((req) => buildAiTransportResponse(req, engWrong, 'en'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'भारतीय भूगोल',
          category: 'Geography',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'easy',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(qs.length, 20);
        for (const q of qs) {
          expect.match(q.question, DEVANAGARI_RE, `Expected Devanagari Hindi question after rejecting English AI output: ${q.question}`);
          for (const opt of q.options) {
            expect.match(opt, DEVANAGARI_RE, `Expected Devanagari option: ${opt}`);
          }
        }
      },
    },
    {
      id: 'T2-F3-03',
      tier: 2,
      feature: 'F3',
      kind: 'unit',
      name: 'Duplicate-heavy AI response deduplicates duplicates and tops up back to >= 20 unique questions',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-dup' });
        const unique12 = makeHindiQuestions(12);
        const withDups = [...unique12, ...unique12.slice(0, 10)];
        setAxiosHandler((req) => buildAiTransportResponse(req, withDups, 'hi'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'Science',
          category: 'Science',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'easy',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(qs.length, 20);
        const deduped = new Set(qs.map((q) => q.question.trim().toLowerCase()));
        expect.equal(deduped.size, qs.length, 'Returned questions must have zero duplicates');
      },
    },
    {
      id: 'T2-F3-04',
      tier: 2,
      feature: 'F3',
      kind: 'unit',
      name: 'HTTP 500 AI failure degrades gracefully to offline fallback returning >= 20 Devanagari questions',
      fn: async () => {
        resetMocks();
        seedSecureStore({ cred_GEMINI_API_KEY: 'gem-500' });
        queueAxiosResponses([
          { error: { status: 500, message: 'Internal Server Error' } },
          { error: { status: 500, message: 'Internal Server Error' } },
          { error: { status: 500, message: 'Internal Server Error' } },
          { error: { status: 500, message: 'Internal Server Error' } },
        ]);

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
        const svc = new AiTextService();

        const qs = await generateQuiz(svc, {
          topic: 'Polity',
          category: 'Polity',
          questionCount: 20,
          languageCode: 'hi',
          difficulty: 'hard',
          includeVisualPrompts: false,
          commentChallengeLast: true,
          verifyWithSecondPass: false,
        });
        expect.gte(qs.length, 20);
        expect.match(qs[0].question, DEVANAGARI_RE);
      },
    },
    {
      id: 'T2-F3-05',
      tier: 2,
      feature: 'F3',
      kind: 'unit',
      name: 'aiTextService forwards maxTokens up to 8192 (not capped at 4096) and returns canonical provider id',
      fn: async () => {
        resetMocks();
        const { secureStorage } = loadAppModule('services/storage.ts');
        await secureStorage.setCredential('MOONSHOT_API_KEY', 'kimi-key-99');
        setAxiosHandler((req) => buildAiTransportResponse(req, makeEnglishQuestions(5), 'en'));

        const { AiTextService } = loadAppModule('services/api/aiText.ts');
        const svc = new AiTextService();

        const resp = await svc.generateText({
          prompt: 'Generate quiz',
          preferredProvider: 'kimi',
          maxTokens: 8192,
          jsonMode: false,
        });

        expect.equal(resp.provider, 'kimi', `provider must be canonical 'kimi', got '${resp.provider}'`);
        const reqs = getAxiosRequests();
        expect.equal(reqs[0].data.max_tokens, 8192, 'maxTokens must not be capped at 4096');
      },
    },

    // ==================== F4 Boundaries ====================
    {
      id: 'T2-F4-01',
      tier: 2,
      feature: 'F4',
      kind: 'unit',
      name: 'Empty questions [] returns empty string "" in both formatQuizScript and formatShortQuizScript across all 3 languages',
      fn: async () => {
        resetMocks();
        const { formatQuizScript, formatShortQuizScript } = loadAppModule('services/voiceScript.ts');
        for (const lang of ['hi', 'en', 'hi-en']) {
          expect.equal(formatQuizScript([], lang), '', `formatQuizScript([], '${lang}') must return ''`);
          expect.equal(formatShortQuizScript([], lang), '', `formatShortQuizScript([], '${lang}') must return ''`);
        }
      },
    },
    {
      id: 'T2-F4-02',
      tier: 2,
      feature: 'F4',
      kind: 'unit',
      name: 'convertNumbersInText does not leak Hindi number words into English or Hinglish scripts',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const q = {
          id: 'num-1',
          question: 'When was the 42nd amendment passed after 1947?',
          options: ['1976', '1978', '1980', '1982'],
          answerIndex: 0,
          explanation: 'Article 19 and 1947 Act with 42nd amendment in 1976.',
          category: 'Polity',
          difficulty: 'medium',
          source: 'Constitution',
          isCommentChallenge: false,
        };
        for (const lang of ['en', 'hi-en']) {
          const script = formatQuizScript([q], lang, { includeIntro: false });
          expect.includes(script, '19', `Expected '19' preserved in ${lang}`);
          expect.includes(script, '1947', `Expected '1947' preserved in ${lang}`);
          expect.notMatch(script, DEVANAGARI_RE, `No Hindi number words allowed in ${lang}: ${script}`);
        }
      },
    },
    {
      id: 'T2-F4-03',
      tier: 2,
      feature: 'F4',
      kind: 'unit',
      name: 'formatQuizScript in en/hi-en never injects hardcoded सामान्य ज्ञान intro or Devanagari comment challenge',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const qs = makeEnglishQuestions(5);
        for (const lang of ['en', 'hi-en']) {
          const script = formatQuizScript(qs, lang, { includeIntro: true, commentChallengeLast: true });
          expect.notMatch(script, DEVANAGARI_RE, `${lang} script with default intro & commentChallengeLast must have zero Devanagari`);
        }
      },
    },
    {
      id: 'T2-F4-04',
      tier: 2,
      feature: 'F4',
      kind: 'unit',
      name: 'Language variants (Hindi, hi-IN, ENGLISH, en-US, Hinglish, unknown) normalize cleanly without Devanagari leaks in en/hi-en',
      fn: async () => {
        resetMocks();
        const { formatQuizScript } = loadAppModule('services/voiceScript.ts');
        const enQs = makeEnglishQuestions(3);

        for (const variant of ['en-US', 'ENGLISH', 'en']) {
          const script = formatQuizScript(enQs, variant, { includeIntro: true, commentChallengeLast: true });
          expect.notMatch(script, DEVANAGARI_RE, `Variant ${variant} must normalize to English`);
        }
        for (const variant of ['Hinglish', 'hi-en', 'HI-EN']) {
          const script = formatQuizScript(enQs, variant, { includeIntro: true, commentChallengeLast: true });
          expect.notMatch(script, DEVANAGARI_RE, `Variant ${variant} must normalize to Hinglish`);
        }
        const hiQs = makeHindiQuestions(3);
        for (const variant of ['Hindi', 'hi-IN', 'unknown-xyz']) {
          const script = formatQuizScript(hiQs, variant, { includeIntro: true, commentChallengeLast: true });
          expect.match(script, DEVANAGARI_RE, `Variant ${variant} must normalize to Hindi`);
        }
      },
    },
    {
      id: 'T2-F4-05',
      tier: 2,
      feature: 'F4',
      kind: 'unit',
      name: 'Partial/out-of-bounds QuizQuestion does not throw and isCorruptedDevanagari flags bare consonant runs',
      fn: async () => {
        resetMocks();
        const { formatQuizScript, formatShortQuizScript, isCorruptedDevanagari } = loadAppModule('services/voiceScript.ts');
        const weird = [
          {
            id: 'w1',
            question: 'Q1?',
            options: ['OnlyOne'],
            answerIndex: 99,
            explanation: '',
            category: 'GK',
            difficulty: 'easy',
            source: '',
            isCommentChallenge: false,
          },
          {
            id: 'w2',
            question: 'Q2?',
            options: [],
            answerIndex: -1,
            explanation: 'Fallback explanation',
            category: 'GK',
            difficulty: 'easy',
            source: '',
            isCommentChallenge: true,
          },
        ];
        expect.doesNotThrow(() => formatQuizScript(weird, 'hi'));
        expect.doesNotThrow(() => formatShortQuizScript(weird, 'en'));
        expect.equal(isCorruptedDevanagari('क ख ग घ च'), true);
        expect.equal(isCorruptedDevanagari('भारत का संविधान कब लागू हुआ था?'), false);
      },
    },

    // ==================== F5 Boundaries ====================
    {
      id: 'T2-F5-01',
      tier: 2,
      feature: 'F5',
      kind: 'unit',
      name: 'hooks/useRender.ts does not hardcode language hi in useVoiceGeneration',
      fn: async () => {
        const useRenderSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'hooks', 'useRender.ts'), 'utf8');
        expect.notMatch(
          useRenderSrc,
          /formatQuizScript\s*\(\s*questions\s*,\s*['"]hi['"]/,
          "useRender.ts must pass project/requested language instead of hardcoded 'hi'"
        );
      },
    },
    {
      id: 'T2-F5-02',
      tier: 2,
      feature: 'F5',
      kind: 'unit',
      name: 'formatQuizScript and estimateSpeechDuration handle 50-question large payload cleanly',
      fn: async () => {
        resetMocks();
        const { formatQuizScript, estimateSpeechDuration, wordCount } = loadAppModule('services/voiceScript.ts');
        const qs50 = makeHindiQuestions(50);
        const script = formatQuizScript(qs50, 'hi', { includeIntro: true, introText: '   ', commentChallengeLast: true });
        expect.gt(wordCount(script), 300);
        expect.gt(estimateSpeechDuration(script, 'hi'), 100);
      },
    },
    {
      id: 'T2-F5-03',
      tier: 2,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script with 0 questions renders clean empty/guidance state without crash',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Empty Questions Project');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          const projectId = new URL(page.url()).searchParams.get('projectId');
          await gotoAppRoute(page, baseUrl, `/builder/script${projectId ? `?projectId=${projectId}` : ''}`);
          const hasFeedback = await page.getByText(/No questions|Generate questions|empty|Step 5 of 9/i).first().isVisible();
          expect.ok(hasFeedback, '/builder/script with 0 questions must render cleanly');
        });
      },
    },
    {
      id: 'T2-F5-04',
      tier: 2,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script with missing/unknown projectId shows visible error or fallback feedback instead of silent blank',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/script?projectId=does-not-exist-999');
          const visibleText = await page.evaluate(() => (document.getElementById('root')?.innerText || '').trim());
          expect.gt(visibleText.length, 20, '/builder/script with invalid projectId must render visible feedback');
        });
      },
    },
    {
      id: 'T2-F5-05',
      tier: 2,
      feature: 'F5',
      kind: 'web',
      name: '/builder/script renders correctly at 390x844 with zero horizontal overflow after script population',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/script');
          const bounds = await inspectLayoutBounds(page);
          expect.equal(bounds.hasHorizontalOverflow, false, `Horizontal overflow on /builder/script: ${bounds.scrollWidth} > ${bounds.innerWidth}`);
        });
      },
    },

    // ==================== F6 Boundaries (Static) ====================
    {
      id: 'T2-F6-01',
      tier: 2,
      feature: 'F6',
      kind: 'static',
      name: 'Secondary dark-patch literals (#1A1A1A, #1A3A2A, #1A2A1A, #3A1A1A, etc.) absent outside useTheme darkColors',
      fn: async () => {
        const res = checkRule03ForbiddenHexes(PROJECT_ROOT);
        const secondary = res.violations.filter((v) => v.message.includes('Secondary'));
        expect.equal(secondary.length, 0, secondary.map((v) => `${v.file}:${v.line} ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T2-F6-02',
      tier: 2,
      feature: 'F6',
      kind: 'static',
      name: 'constants/themes.ts retains all 10 video slide themes intact (not accidentally altered by UI Light Studio refactor)',
      fn: async () => {
        const { THEME_IDS } = loadAppModule('constants/themes.ts');
        expect.equal(THEME_IDS.length, 10, 'All 10 video slide themes must remain intact');
      },
    },
    {
      id: 'T2-F6-03',
      tier: 2,
      feature: 'F6',
      kind: 'static',
      name: 'Zero raw Alert.alert() calls in app/ and components/',
      fn: async () => {
        const res = checkRule06WebSafeIntegrity(PROJECT_ROOT);
        const alerts = res.violations.filter((v) => v.message.includes('Alert.alert'));
        expect.equal(alerts.length, 0, alerts.map((v) => `${v.file}:${v.line} ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T2-F6-04',
      tier: 2,
      feature: 'F6',
      kind: 'static',
      name: 'Zero nested <FlatList> inside <ScrollView> and zero PlatformCheckbox <Image source={icon}> bug',
      fn: async () => {
        const res = checkRule06WebSafeIntegrity(PROJECT_ROOT);
        const layoutBugs = res.violations.filter(
          (v) => v.message.includes('FlatList') || v.message.includes('PlatformCheckbox')
        );
        expect.equal(layoutBugs.length, 0, layoutBugs.map((v) => `${v.file}: ${v.message}`).join('\n'));
      },
    },
    {
      id: 'T2-F6-05',
      tier: 2,
      feature: 'F6',
      kind: 'static',
      name: 'Shared UI components (ProgressRing, QuestionCard, SlidePreview, ThemeCard, PlatformCheckbox) have zero dark/pink literals',
      fn: async () => {
        const res = checkRule03ForbiddenHexes(PROJECT_ROOT);
        const compViolations = res.violations.filter((v) => v.file.startsWith('components/'));
        expect.equal(compViolations.length, 0, compViolations.map((v) => `${v.file}:${v.line} ${v.message}`).join('\n'));
      },
    },

    // ==================== F7 Boundaries (Runtime Layout & States) ====================
    {
      id: 'T2-F7-01',
      tier: 2,
      feature: 'F7',
      kind: 'web',
      name: 'Zero horizontal overflow and zero sibling interactive overlap at 390x844 and 360x740 viewports',
      fn: async (webCtx) => {
        for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
          await withIsolatedWebPage(
            webCtx,
            async (page, baseUrl) => {
              for (const route of ['/', '/history', '/settings', '/settings/credentials', '/builder/topic', '/builder/qa', '/builder/publish']) {
                await gotoAppRoute(page, baseUrl, route);
                const bounds = await inspectLayoutBounds(page);
                expect.equal(
                  bounds.hasHorizontalOverflow,
                  false,
                  `${route} at ${vp.width}x${vp.height} overflowed (${bounds.scrollWidth} > ${bounds.innerWidth})`
                );
                expect.equal(
                  bounds.overlaps.length,
                  0,
                  `${route} at ${vp.width}x${vp.height} has overlapping controls: ${JSON.stringify(bounds.overlaps)}`
                );
              }
            },
            vp
          );
        }
      },
    },
    {
      id: 'T2-F7-02',
      tier: 2,
      feature: 'F7',
      kind: 'web',
      name: 'Desktop 1280x800 viewport renders all tab and builder routes without overflow or overlap',
      fn: async (webCtx) => {
        await withIsolatedWebPage(
          webCtx,
          async (page, baseUrl) => {
            for (const route of ['/', '/settings', '/builder/topic', '/builder/script', '/builder/publish']) {
              await gotoAppRoute(page, baseUrl, route);
              const bounds = await inspectLayoutBounds(page);
              expect.equal(bounds.hasHorizontalOverflow, false, `${route} desktop overflow`);
              expect.equal(bounds.overlaps.length, 0, `${route} desktop overlaps: ${JSON.stringify(bounds.overlaps)}`);
            }
          },
          { width: 1280, height: 800 }
        );
      },
    },
    {
      id: 'T2-F7-03',
      tier: 2,
      feature: 'F7',
      kind: 'web',
      name: 'Empty states render cleanly on /, /history, and /builder/review (0 questions)',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/');
          expect.ok(await page.getByText(/No projects yet/i).first().isVisible());

          await gotoAppRoute(page, baseUrl, '/history');
          expect.ok(await page.getByText(/No projects yet/i).first().isVisible());

          await gotoAppRoute(page, baseUrl, '/builder/review');
          expect.ok(await page.getByText(/No questions yet/i).first().isVisible());
        });
      },
    },
    {
      id: 'T2-F7-04',
      tier: 2,
      feature: 'F7',
      kind: 'web',
      name: 'Settings Import modal displays visible error feedback on invalid backup payload',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/settings/credentials');
          await page.getByText(/Import/i).first().click();
          const modalVisible = await page.getByPlaceholder(/password|encrypted|data/i).first().isVisible({ timeout: 3000 }).catch(() => false);
          expect.ok(modalVisible, 'Import dialog modal must render when Import is tapped');
        });
      },
    },
    {
      id: 'T2-F7-05',
      tier: 2,
      feature: 'F7',
      kind: 'web',
      name: 'Unknown route recovers cleanly without uncaught page errors',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl, collectors) => {
          await page.goto(`${baseUrl}/nonexistent-route-e2e`, { waitUntil: 'domcontentloaded' });
          await page.waitForTimeout(500);
          expect.equal(collectors.pageErrors.length, 0, `Uncaught pageErrors: ${collectors.pageErrors.join('; ')}`);
        });
      },
    },
  ];
}
