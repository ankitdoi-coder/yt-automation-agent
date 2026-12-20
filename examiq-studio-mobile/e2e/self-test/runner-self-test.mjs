import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect } from '../lib/assert.mjs';
import {
  resetMocks,
  setPlatformOS,
  seedSecureStore,
  getAxiosRequests,
  queueAxiosResponses,
  seedLegacyProjectsSchema,
  getRawDatabase,
  loadAppModule,
} from '../lib/expo-mocks.mjs';
import { runStaticAudit } from '../lib/static-audit.mjs';
import {
  checkWebPrerequisites,
  launchChromium,
  startStaticSpaServer,
  attachPageErrorCollectors,
  inspectContrastAndLuminance,
  inspectForbiddenBackgrounds,
  inspectLayoutBounds,
} from '../lib/web-harness.mjs';
import {
  GOOD_LIGHT_STUDIO_HTML,
  BAD_CONTRAST_HTML,
  BAD_OVERLAP_HTML,
  BAD_DARK_BG_HTML,
  writeSyntheticStaticProject,
} from '../fixtures/quiz-contracts.mjs';

export function getSelfTests() {
  return [
    {
      id: 'SELF-01',
      tier: 0,
      kind: 'self',
      name: 'ts-loader transpiles .ts modules, resolves @/ aliases, and isolates require.cache',
      fn: async () => {
        resetMocks();
        const voiceScript1 = loadAppModule('services/voiceScript.ts');
        expect.equal(typeof voiceScript1.formatQuizScript, 'function', 'formatQuizScript must be exported');

        const modes = loadAppModule('constants/modes.ts');
        expect.equal(typeof modes.getDefaultQuestionCount, 'function', 'getDefaultQuestionCount must be exported');

        const store1 = loadAppModule('stores/projectStore.ts');
        store1.useProjectStore.getState().addProject({ id: 'iso-1', title: 'Test' });
        expect.equal(store1.useProjectStore.getState().projects.length, 1);

        resetMocks();
        const store2 = loadAppModule('stores/projectStore.ts');
        expect.equal(store2.useProjectStore.getState().projects.length, 0, 'resetMocks must clear Zustand store singleton');
      },
    },
    {
      id: 'SELF-02',
      tier: 0,
      kind: 'self',
      name: 'expo-mocks backs expo-sqlite with node:sqlite, supports PRAGMA & ALTER TABLE, and isolates SecureStore/localStorage',
      fn: async () => {
        resetMocks({ platformOS: 'android' });
        const wrapper = seedLegacyProjectsSchema('examiq_studio.db', {
          id: 'legacy-1',
          title: 'Old Project',
          totalQuestions: 20,
        });
        const colsBefore = wrapper.getAllSync('PRAGMA table_info(projects)').map((c) => c.name);
        expect.notIncludes(colsBefore, 'language_code', 'Legacy fixture should start without language_code');

        wrapper.execSync("ALTER TABLE projects ADD COLUMN language_code TEXT DEFAULT 'hi'");
        const colsAfter = wrapper.getAllSync('PRAGMA table_info(projects)').map((c) => c.name);
        expect.includes(colsAfter, 'language_code', 'ALTER TABLE should add language_code');
        const row = wrapper.getFirstSync('SELECT id, language_code FROM projects WHERE id = ?', ['legacy-1']);
        expect.equal(row.language_code, 'hi');
        expect.ok(getRawDatabase('examiq_studio.db') !== null, 'Raw DatabaseSync should be registered');

        // Platform toggle + localStorage polyfill
        const rn = (await import('node:module')).createRequire(import.meta.url)('react-native');
        expect.equal(rn.Platform.OS, 'android');
        setPlatformOS('web');
        expect.equal(rn.Platform.OS, 'web');
        globalThis.localStorage.setItem('k', 'v');
        expect.equal(globalThis.localStorage.getItem('k'), 'v');

        // Crypto + SecureStore
        seedSecureStore({ cred_TEST: 'secret-val' });
        const ss = (await import('node:module')).createRequire(import.meta.url)('expo-secure-store');
        expect.equal(await ss.getItemAsync('cred_TEST'), 'secret-val');
        const cryptoMod = (await import('node:module')).createRequire(import.meta.url)('expo-crypto');
        const hash = await cryptoMod.digestStringAsync('SHA-256', 'hello', { encoding: 'hex' });
        expect.equal(hash.length, 64);
      },
    },
    {
      id: 'SELF-03',
      tier: 0,
      kind: 'self',
      name: 'expo-mocks intercepts both axios.post and axios.create().post and records request payloads',
      fn: async () => {
        resetMocks();
        const axios = (await import('node:module')).createRequire(import.meta.url)('axios');
        queueAxiosResponses([
          { status: 200, data: { ok: 1 } },
          { status: 200, data: { ok: 2 } },
        ]);

        const r1 = await axios.post('https://generativelanguage.googleapis.com/v1beta/models/g:generateContent', {
          generationConfig: { maxOutputTokens: 8192 },
        });
        expect.equal(r1.data.ok, 1);

        const client = axios.create({ baseURL: 'https://openrouter.ai/api/v1/chat/completions', headers: { Authorization: 'Bearer k' } });
        const r2 = await client.post('', { max_tokens: 8192 });
        expect.equal(r2.data.ok, 2);

        const reqs = getAxiosRequests();
        expect.equal(reqs.length, 2);
        expect.equal(reqs[1].headers.Authorization, 'Bearer k');
      },
    },
    {
      id: 'SELF-04',
      tier: 0,
      kind: 'self',
      name: 'static-audit passes clean Light Studio fixture (ignoring constants/themes.ts) and catches all R3-STATIC-01..06 violations',
      fn: async () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examiq-static-selftest-'));
        try {
          const cleanDir = path.join(tmp, 'clean');
          writeSyntheticStaticProject(cleanDir);
          const cleanResult = runStaticAudit(cleanDir);
          expect.equal(cleanResult.passed, true, `Clean fixture should pass, got: ${JSON.stringify(cleanResult.violations)}`);

          for (const rule of ['R3-STATIC-01', 'R3-STATIC-02', 'R3-STATIC-03', 'R3-STATIC-04', 'R3-STATIC-05', 'R3-STATIC-06']) {
            const badDir = path.join(tmp, `bad-${rule}`);
            writeSyntheticStaticProject(badDir, { breakRule: rule });
            const badResult = runStaticAudit(badDir);
            expect.equal(badResult.passed, false, `Fixture breaking ${rule} must fail static audit`);
            expect.ok(
              badResult.violations.some((v) => v.rule === rule),
              `Expected violation for ${rule}, got: ${JSON.stringify(badResult.violations)}`
            );
          }
        } finally {
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      },
    },
    {
      id: 'SELF-05',
      tier: 0,
      kind: 'self',
      name: 'web-harness checkWebPrerequisites handles missing react-dom/react-native-web cleanly without crashing',
      fn: async () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examiq-prereq-'));
        try {
          const res = checkWebPrerequisites(tmp);
          expect.equal(res.ok, false);
          expect.includes(res.missing, 'react-dom');
          expect.includes(res.missing, 'react-native-web');
          expect.match(res.message, /M1 prerequisite missing/);
        } finally {
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      },
    },
    {
      id: 'SELF-06',
      tier: 0,
      kind: 'self',
      name: 'web-harness HTTP SPA server + Playwright Chrome verifies passing Light Studio HTML and catches contrast, overlap, and dark-bg defects',
      fn: async () => {
        const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'examiq-web-selftest-'));
        fs.writeFileSync(path.join(tmp, 'index.html'), GOOD_LIGHT_STUDIO_HTML, 'utf8');
        fs.writeFileSync(path.join(tmp, 'bad-contrast.html'), BAD_CONTRAST_HTML, 'utf8');
        fs.writeFileSync(path.join(tmp, 'bad-overlap.html'), BAD_OVERLAP_HTML, 'utf8');
        fs.writeFileSync(path.join(tmp, 'bad-dark.html'), BAD_DARK_BG_HTML, 'utf8');

        const server = await startStaticSpaServer(tmp);
        const browser = await launchChromium();
        try {
          const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
          const page = await context.newPage();
          const collectors = attachPageErrorCollectors(page);

          // 1. Good page + SPA fallback route
          await page.goto(`${server.url}/builder/script`, { waitUntil: 'domcontentloaded' });
          const goodContrast = await inspectContrastAndLuminance(page);
          expect.gt(goodContrast.rootLuminance, 0.85, 'Light Studio root luminance must be > 0.85');
          expect.equal(goodContrast.failures.length, 0, `Good page should have 0 contrast failures: ${JSON.stringify(goodContrast.failures)}`);
          const goodDark = await inspectForbiddenBackgrounds(page);
          expect.equal(goodDark.violations.length, 0);
          const goodLayout = await inspectLayoutBounds(page);
          expect.equal(goodLayout.hasHorizontalOverflow, false);
          expect.equal(goodLayout.overlaps.length, 0);

          // 2. Bad contrast (#FFF on #FFF)
          await page.goto(`${server.url}/bad-contrast.html`, { waitUntil: 'domcontentloaded' });
          const badContrast = await inspectContrastAndLuminance(page);
          expect.gt(badContrast.failures.length, 0, 'Must detect white-on-white contrast failure');

          // 3. Bad overlap
          await page.goto(`${server.url}/bad-overlap.html`, { waitUntil: 'domcontentloaded' });
          const badLayout = await inspectLayoutBounds(page);
          expect.gt(badLayout.overlaps.length, 0, 'Must detect overlapping sibling buttons');

          // 4. Bad dark background (#1E1E1E)
          await page.goto(`${server.url}/bad-dark.html`, { waitUntil: 'domcontentloaded' });
          const badDark = await inspectForbiddenBackgrounds(page);
          expect.gt(badDark.violations.length, 0, 'Must detect forbidden rgb(30, 30, 30) background');

          expect.equal(collectors.pageErrors.length, 0);
          collectors.detach();
          await context.close();
        } finally {
          await browser.close();
          await server.close();
          fs.rmSync(tmp, { recursive: true, force: true });
        }
      },
    },
  ];
}
