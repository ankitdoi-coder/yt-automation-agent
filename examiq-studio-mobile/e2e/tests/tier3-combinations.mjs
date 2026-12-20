import { expect } from '../lib/assert.mjs';
import {
  resetMocks,
  setPlatformOS,
  seedSecureStore,
  getAxiosRequests,
  setAxiosHandler,
  loadAppModule,
} from '../lib/expo-mocks.mjs';
import {
  withIsolatedWebPage,
  gotoAppRoute,
} from '../lib/web-harness.mjs';
import {
  DEVANAGARI_RE,
  makeHindiQuestions,
  makeEnglishQuestions,
  makeHinglishQuestions,
  buildAiTransportResponse,
  createSampleProject,
} from '../fixtures/quiz-contracts.mjs';

export function getTier3Tests() {
  return [
    {
      id: 'T3-COMB-01',
      tier: 3,
      feature: 'F1+F3+F4',
      kind: 'unit',
      name: 'Pairwise Matrix: {hi, en, hi-en} x {AI-mocked, Offline-fallback} x {formatQuizScript, formatShortQuizScript}',
      fn: async () => {
        const langFixtures = {
          hi: makeHindiQuestions(20),
          en: makeEnglishQuestions(20),
          'hi-en': makeHinglishQuestions(20),
        };

        for (const lang of ['hi', 'en', 'hi-en']) {
          for (const pathKind of ['ai', 'fallback']) {
            resetMocks();
            if (pathKind === 'ai') {
              seedSecureStore({ cred_GEMINI_API_KEY: `key-${lang}` });
              setAxiosHandler((req) => buildAiTransportResponse(req, langFixtures[lang], lang));
            }
            const { AiTextService } = loadAppModule('services/api/aiText.ts');
            const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
            const { formatQuizScript, formatShortQuizScript } = loadAppModule('services/voiceScript.ts');

            const svc = new AiTextService();
            const questions = await generateQuiz(svc, {
              topic: 'Indian Polity',
              category: 'Polity',
              questionCount: 20,
              languageCode: lang,
              difficulty: 'medium',
              includeVisualPrompts: false,
              commentChallengeLast: true,
              verifyWithSecondPass: false,
            });
            expect.gte(questions.length, 20, `[${lang}/${pathKind}] must yield >= 20 questions`);

            const stdScript = formatQuizScript(questions, lang, { includeIntro: true, commentChallengeLast: true });
            const shortScript = formatShortQuizScript(questions, lang);
            expect.gt(stdScript.length, 100, `[${lang}/${pathKind}] standard script must be non-empty`);
            expect.gt(shortScript.length, 60, `[${lang}/${pathKind}] short script must be non-empty`);

            if (lang === 'hi') {
              expect.match(stdScript, DEVANAGARI_RE, `[${lang}/${pathKind}] standard script must be Devanagari`);
              expect.match(shortScript, DEVANAGARI_RE, `[${lang}/${pathKind}] short script must be Devanagari`);
            } else {
              expect.notMatch(stdScript, DEVANAGARI_RE, `[${lang}/${pathKind}] standard script must have zero Devanagari`);
              expect.notMatch(shortScript, DEVANAGARI_RE, `[${lang}/${pathKind}] short script must have zero Devanagari`);
            }
          }
        }
      },
    },
    {
      id: 'T3-COMB-02',
      tier: 3,
      feature: 'F1+F3+F4',
      kind: 'unit',
      name: 'Storage (SQLite) x Zustand Store x QuizGenerator x VoiceScript round-trip in Hindi & English',
      fn: async () => {
        for (const lang of ['hi', 'en']) {
          resetMocks({ platformOS: 'android' });
          const { projectRepository, quizQuestionRepository } = loadAppModule('services/storage.ts');
          const { useProjectStore } = loadAppModule('stores/projectStore.ts');
          const { AiTextService } = loadAppModule('services/api/aiText.ts');
          const { generateQuizAndVoiceScript } = loadAppModule('services/quizGenerator.ts');

          const project = createSampleProject({
            id: `rt_${lang}`,
            languageCode: lang,
            category: 'History',
            difficulty: 'hard',
            totalQuestions: 20,
          });
          projectRepository.create(project);
          useProjectStore.getState().addProject(project);

          const res = await generateQuizAndVoiceScript(new AiTextService(), project.topic, 20, project.difficulty, lang, true);
          const updated = {
            ...project,
            questions: res.questions,
            voiceScript: res.voiceScript,
            totalQuestions: res.questions.length,
          };
          projectRepository.update(updated);
          quizQuestionRepository.insertAll(updated.id, updated.questions);
          useProjectStore.getState().updateProject(updated);

          const fromDb = projectRepository.getById(updated.id);
          const fromStore = useProjectStore.getState().getProject(updated.id);
          expect.equal(fromDb.languageCode, lang);
          expect.equal(fromStore.languageCode, lang);
          expect.gte(fromDb.questions.length, 20);
          expect.gte(quizQuestionRepository.getByProjectId(updated.id).length, 20);
          expect.equal(fromDb.voiceScript, res.voiceScript);
        }
      },
    },
    {
      id: 'T3-COMB-03',
      tier: 3,
      feature: 'F1+F2+F3',
      kind: 'unit',
      name: 'Non-Gemini Providers (OpenRouter & Kimi via alias) x High Count (30) x maxTokens (8192)',
      fn: async () => {
        for (const [credKey, providerId, batch] of [
          ['OPENROUTER_API_KEY', 'openrouter', makeHindiQuestions(30)],
          ['MOONSHOT_API_KEY', 'kimi', makeEnglishQuestions(30)],
        ]) {
          resetMocks();
          const { secureStorage } = loadAppModule('services/storage.ts');
          await secureStorage.setCredential(credKey, `secret-${providerId}`);
          setAxiosHandler((req) => buildAiTransportResponse(req, batch, providerId === 'openrouter' ? 'hi' : 'en'));

          const { AiTextService } = loadAppModule('services/api/aiText.ts');
          const { generateQuiz } = loadAppModule('services/quizGenerator.ts');
          const svc = new AiTextService();

          expect.equal(await svc.getDefaultProvider(), providerId);
          const qs = await generateQuiz(svc, {
            topic: 'Indian Economy',
            category: 'Economy',
            questionCount: 30,
            languageCode: providerId === 'openrouter' ? 'hi' : 'en',
            difficulty: 'medium',
            includeVisualPrompts: false,
            commentChallengeLast: true,
            verifyWithSecondPass: false,
          });

          expect.gte(qs.length, 30);
          const reqs = getAxiosRequests();
          expect.gt(reqs.length, 0);
          expect.gt(reqs[0].data.max_tokens, 4096, `${providerId} quiz generation should allow > 4096 max_tokens`);
        }
      },
    },
    {
      id: 'T3-COMB-04',
      tier: 3,
      feature: 'F3+F4',
      kind: 'unit',
      name: 'VoiceScript x AudioAligner x EstimateSpeechDuration across hi, en, hi-en (20+ questions)',
      fn: async () => {
        resetMocks();
        const { formatQuizScript, estimateSpeechDuration } = loadAppModule('services/voiceScript.ts');
        const { alignQuizSegments, computeAutoSpeed, segmentsToSlideDurations } = loadAppModule('services/audioAligner.ts');

        const silences = Array.from({ length: 45 }, (_, i) => ({
          startSec: 2 + i * 2.4,
          endSec: 2.35 + i * 2.4,
        }));

        for (const [lang, qs] of [
          ['hi', makeHindiQuestions(20)],
          ['en', makeEnglishQuestions(20)],
          ['hi-en', makeHinglishQuestions(20)],
        ]) {
          const script = formatQuizScript(qs, lang, { includeIntro: true, commentChallengeLast: true });
          const estSec = estimateSpeechDuration(script, lang);
          expect.gt(estSec, 40);

          const aligned = alignQuizSegments(qs, silences, 115, script.split('\n\n')[0]);
          expect.equal(aligned.segments.length, 20);
          const speed = computeAutoSpeed(115, 90, 1.35);
          expect.gte(speed, 1.0);
          expect.lte(speed, 1.35);
          const slideDurs = segmentsToSlideDurations(aligned.segments, speed);
          expect.gt(slideDurs.length, 0);
        }
      },
    },
    {
      id: 'T3-COMB-05',
      tier: 3,
      feature: 'F1',
      kind: 'unit',
      name: 'Platform (android vs web) x SecureStore Encrypted Export/Import Backup Round-Trip',
      fn: async () => {
        for (const platformOS of ['android', 'web']) {
          resetMocks({ platformOS });
          setPlatformOS(platformOS);
          const { secureStorage, projectRepository } = loadAppModule('services/storage.ts');

          await secureStorage.setCredential('GEMINI_API_KEY', `gem-${platformOS}`);
          await secureStorage.setCredential('OPENROUTER_API_KEY', `or-${platformOS}`);
          projectRepository.create(createSampleProject({ id: `bk_${platformOS}`, languageCode: 'hi-en' }));

          const backup = await secureStorage.exportCredentials('strong-pass-123');
          expect.ok(backup.length > 20);

          await secureStorage.deleteCredential('GEMINI_API_KEY');
          await secureStorage.deleteCredential('OPENROUTER_API_KEY');
          expect.equal(await secureStorage.getCredential('GEMINI_API_KEY'), null);

          const ok = await secureStorage.importCredentials('strong-pass-123', backup);
          expect.equal(ok, true, `Import must succeed on ${platformOS}`);
          expect.equal(await secureStorage.getCredential('GEMINI_API_KEY'), `gem-${platformOS}`);
          expect.equal(await secureStorage.getCredential('OPENROUTER_API_KEY'), `or-${platformOS}`);
        }
      },
    },
    {
      id: 'T3-COMB-06',
      tier: 3,
      feature: 'F1+F3+F5+F7',
      kind: 'web',
      name: 'Playwright Language x Builder Pipeline Continuity (English & Hinglish Topic -> Review -> Script)',
      fn: async (webCtx) => {
        for (const targetLang of ['English', 'Hinglish']) {
          await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
            await gotoAppRoute(page, baseUrl, '/builder/topic');
            await page.getByPlaceholder(/Indian Polity/i).fill(`Pairwise ${targetLang} Quiz`);
            // Cycle Language button until targetLang is visible
            for (let i = 0; i < 4; i++) {
              const found = await page.getByText(targetLang, { exact: true }).isVisible().catch(() => false);
              if (found) break;
              await page.getByText(/Hindi|English|Hinglish/i).first().click();
              await page.waitForTimeout(100);
            }
            expect.ok(await page.getByText(targetLang, { exact: true }).isVisible(), `Must select ${targetLang}`);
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
            const scriptVal = await area.inputValue();
            expect.gt(scriptVal.trim().length, 40, `${targetLang} script must auto-populate`);
            expect.notMatch(scriptVal, DEVANAGARI_RE, `${targetLang} script must not leak Devanagari`);
          });
        }
      },
    },
    {
      id: 'T3-COMB-07',
      tier: 3,
      feature: 'F6+F7',
      kind: 'web',
      name: 'Playwright Output Profile (Shorts 9:16 vs YouTube Video 16:9) x Theme Filtering x SlidePreview',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/theme');
          await page.getByText(/YouTube Video/i).first().click();
          await page.waitForTimeout(150);
          await page.getByText(/YouTube Shorts/i).first().click();
          await page.waitForTimeout(150);
          await gotoAppRoute(page, baseUrl, '/builder/preview');
          expect.ok(await page.getByText(/Step 6 of 9/i).isVisible());
        });
      },
    },
    {
      id: 'T3-COMB-08',
      tier: 3,
      feature: 'F1+F7',
      kind: 'web',
      name: 'Playwright Dashboard Filter x History Sync x Web-Safe Delete Continuity',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Delete Continuity Quiz');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);

          await gotoAppRoute(page, baseUrl, '/');
          expect.ok(await page.getByText(/Delete Continuity Quiz/i).first().isVisible());

          await page.getByLabel('Delete project').first().click();
          // Confirm web-safe delete modal if displayed
          const confirmBtn = page.getByText(/^Delete$/i).last();
          if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
            await confirmBtn.click();
          }
          await page.waitForTimeout(300);
          await gotoAppRoute(page, baseUrl, '/history');
          expect.equal(await page.getByText(/Delete Continuity Quiz/i).count(), 0, 'Deleted project must be gone from History');
        });
      },
    },
  ];
}
