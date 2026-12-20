import { expect } from '../lib/assert.mjs';
import {
  withIsolatedWebPage,
  gotoAppRoute,
  inspectContrastAndLuminance,
  inspectForbiddenBackgrounds,
  inspectLayoutBounds,
} from '../lib/web-harness.mjs';
import {
  DEVANAGARI_RE,
  makeHindiQuestions,
  buildAiTransportResponse,
} from '../fixtures/quiz-contracts.mjs';

export function getTier4Tests() {
  return [
    {
      id: 'T4-SCEN-01',
      tier: 4,
      feature: 'F1+F2+F3+F4+F5+F7',
      kind: 'web',
      name: 'Scenario 1: Full 9-Step Hindi Offline-Fallback Creation Journey (Topic -> Publish)',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl, collectors) => {
          // 1. Dashboard -> Create Project -> Topic (Step 1)
          await gotoAppRoute(page, baseUrl, '/');
          await page.getByText(/Create Project/i).first().click();
          await page.waitForURL(/\/builder\/topic/);
          expect.ok(await page.getByText(/Step 1 of 9/i).isVisible());

          await page.getByPlaceholder(/Indian Polity/i).fill('भारतीय संविधान');
          await page.getByText('Medium', { exact: true }).click();
          const countText = await page.locator('text=/^\\d+\\s*Qs$/i').first().innerText();
          expect.gte(parseInt(countText, 10), 20);
          await page.getByText('Next', { exact: true }).click();

          // 2. Mode (Step 2)
          await page.waitForURL(/\/builder\/mode/);
          expect.ok(await page.getByText(/Step 2 of 9/i).isVisible());
          await page.getByText(/Continue/i).first().click();

          // 3. Theme (Step 3)
          await page.waitForURL(/\/builder\/theme/);
          expect.ok(await page.getByText(/Step 3 of 9/i).isVisible());
          await page.getByText('Next', { exact: true }).click();

          // 4. Review (Step 4) - Offline fallback >= 20 Devanagari questions + Edit Q1
          await page.waitForURL(/\/builder\/review/);
          expect.ok(await page.getByText(/Step 4 of 9/i).isVisible());
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).waitFor({ timeout: 15000 });

          const deleteIcons = await page.getByText('🗑️').count();
          expect.gte(deleteIcons, 20, 'Review must generate >= 20 Hindi questions');
          const reviewText = await page.evaluate(() => document.getElementById('root')?.innerText || '');
          expect.match(reviewText, DEVANAGARI_RE, 'Review questions must be in Devanagari Hindi');

          // 5. Script (Step 5) - Auto-populated Hindi script, edit, Save, reload verify
          await page.getByText(/Continue to Voice Script/i).click();
          await page.waitForURL(/\/builder\/script/);
          expect.ok(await page.getByText(/Step 5 of 9/i).isVisible());

          const scriptArea = page.getByPlaceholder(/Script will appear here/i);
          const autoScript = await scriptArea.inputValue();
          expect.gt(autoScript.trim().length, 80);
          expect.match(autoScript, DEVANAGARI_RE);

          const editedScript = `${autoScript}\nअतिरिक्त संपादित पंक्ति।`;
          await scriptArea.fill(editedScript);
          await page.getByText(/Save/i).first().click();
          await page.waitForTimeout(300);
          await page.reload({ waitUntil: 'domcontentloaded' });
          await scriptArea.waitFor({ timeout: 10000 });
          expect.equal(await scriptArea.inputValue(), editedScript, 'Saved script must survive reload');

          // 6. Preview (Step 6) -> Render (Step 7) -> QA (Step 8) -> Publish (Step 9)
          await page.getByText(/Continue to Slide Preview/i).click();
          await page.waitForURL(/\/builder\/preview/);
          expect.ok(await page.getByText(/Step 6 of 9/i).isVisible());
          await page.getByText(/Continue to Render Video/i).click();

          await page.waitForURL(/\/builder\/render/);
          expect.ok(await page.getByText(/Step 7 of 9/i).isVisible());
          await page.getByText(/Continue to QA/i).waitFor({ timeout: 20000 });
          await page.getByText(/Continue to QA/i).click();

          await page.waitForURL(/\/builder\/qa/);
          expect.ok(await page.getByText(/Step 8 of 9/i).isVisible());
          await page.getByText(/Continue to Publish/i).waitFor({ timeout: 15000 });
          await page.getByText(/Continue to Publish/i).click();

          await page.waitForURL(/\/builder\/publish/);
          expect.ok(await page.getByText(/Step 9 of 9/i).isVisible());
          expect.equal(collectors.pageErrors.length, 0);
        });
      },
    },
    {
      id: 'T4-SCEN-02',
      tier: 4,
      feature: 'F1+F2+F3+F4+F5+F7',
      kind: 'web',
      name: 'Scenario 2: English & Hinglish Question + Voice Script End-to-End Journey (Zero Devanagari Leak)',
      fn: async (webCtx) => {
        for (const langLabel of ['English', 'Hinglish']) {
          await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
            await gotoAppRoute(page, baseUrl, '/builder/topic');
            await page.getByPlaceholder(/Indian Polity/i).fill(`${langLabel} Polity Test`);
            for (let i = 0; i < 4; i++) {
              if (await page.getByText(langLabel, { exact: true }).isVisible().catch(() => false)) break;
              await page.getByText(/Hindi|English|Hinglish/i).first().click();
              await page.waitForTimeout(100);
            }
            await page.getByText('Next', { exact: true }).click();
            await page.waitForURL(/\/builder\/mode/);
            await page.getByText(/Continue/i).first().click();
            await page.waitForURL(/\/builder\/theme/);
            await page.getByText('Next', { exact: true }).click();
            await page.waitForURL(/\/builder\/review/);
            await page.getByText('Generate', { exact: true }).click();
            await page.getByText(/Continue to Voice Script/i).waitFor({ timeout: 15000 });

            const reviewCount = await page.getByText('🗑️').count();
            expect.gte(reviewCount, 20, `${langLabel} review must have >= 20 questions`);
            await page.getByText(/Continue to Voice Script/i).click();
            await page.waitForURL(/\/builder\/script/);

            const scriptArea = page.getByPlaceholder(/Script will appear here/i);
            const scriptVal = await scriptArea.inputValue();
            expect.gt(scriptVal.trim().length, 60);
            expect.notMatch(scriptVal, DEVANAGARI_RE, `${langLabel} script must contain zero Devanagari`);

            await page.reload({ waitUntil: 'domcontentloaded' });
            await scriptArea.waitFor({ timeout: 10000 });
            expect.gt((await scriptArea.inputValue()).trim().length, 60);
          });
        }
      },
    },
    {
      id: 'T4-SCEN-03',
      tier: 4,
      feature: 'F1+F2+F3+F7',
      kind: 'web',
      name: 'Scenario 3: Credentials Roundtrip (/settings/credentials) -> Mocked Gemini AI with < 20 Partial Retry/Top-Up',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          const batch = makeHindiQuestions(25);
          let aiCalls = 0;
          await page.route('**/generativelanguage.googleapis.com/**', async (route) => {
            aiCalls++;
            const slice = aiCalls === 1 ? batch.slice(0, 8) : batch.slice(8, 25);
            const mockRes = buildAiTransportResponse({ url: route.request().url(), data: {} }, slice, 'hi');
            await route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify(mockRes.data),
            });
          });

          await gotoAppRoute(page, baseUrl, '/settings/credentials');
          await page.getByPlaceholder(/Google Gemini/i).fill('AIzaMockedE2EKey99');
          await page.waitForTimeout(300);

          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('AI TopUp Hindi Polity');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);
          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder\/theme/);
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/review/);
          await page.getByText('Generate', { exact: true }).click();
          await page.getByText(/Continue to Voice Script/i).waitFor({ timeout: 15000 });

          expect.gte(aiCalls, 2, 'Partial <20 AI response must trigger retry/top-up call');
          expect.gte(await page.getByText('🗑️').count(), 20);
        });
      },
    },
    {
      id: 'T4-SCEN-04',
      tier: 4,
      feature: 'F4+F5+F7',
      kind: 'web',
      name: 'Scenario 4: /builder/script Format Toggle (Standard <-> Shorts/Reels), Regenerate, Copy Toast & Empty-Questions Guard',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          // Empty-questions guard first
          await gotoAppRoute(page, baseUrl, '/builder/script');
          const emptyRoot = await page.evaluate(() => (document.getElementById('root')?.innerText || '').trim());
          expect.gt(emptyRoot.length, 20, 'Empty /builder/script must render guidance/empty state cleanly');

          // Now populate via builder flow
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Script Toggle Test');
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
          const std = await area.inputValue();
          await page.getByText(/Shorts\/Reels/i).click();
          await page.getByText('Regenerate', { exact: true }).first().click();
          await page.waitForTimeout(250);
          const shorts = await area.inputValue();
          expect.notEqual(shorts, std);

          await page.getByText('Standard', { exact: true }).click();
          await page.getByText('Regenerate', { exact: true }).first().click();
          await page.waitForTimeout(250);
          expect.gt((await area.inputValue()).trim().length, 50);

          await page.getByText(/Copy/i).first().click();
          expect.ok(await page.getByText(/Copied/i).first().isVisible({ timeout: 4000 }).catch(() => false));
        });
      },
    },
    {
      id: 'T4-SCEN-05',
      tier: 4,
      feature: 'F1+F6+F7',
      kind: 'web',
      name: 'Scenario 5: Project Resume (Close -> Dashboard Continue), History Sync & Web-Safe Delete',
      fn: async (webCtx) => {
        await withIsolatedWebPage(webCtx, async (page, baseUrl) => {
          await gotoAppRoute(page, baseUrl, '/builder/topic');
          await page.getByPlaceholder(/Indian Polity/i).fill('Resume Project Alpha');
          await page.getByText('Next', { exact: true }).click();
          await page.waitForURL(/\/builder\/mode/);

          await page.getByLabel('Close').first().click();
          await page.waitForURL(/\/$|\/dashboard/);
          expect.ok(await page.getByText(/Resume Project Alpha/i).first().isVisible());

          await page.getByText(/Continue/i).first().click();
          await page.waitForURL(/\/builder/);

          await gotoAppRoute(page, baseUrl, '/history');
          expect.ok(await page.getByText(/Resume Project Alpha/i).first().isVisible());

          await gotoAppRoute(page, baseUrl, '/');
          await page.getByLabel('Delete project').first().click();
          const delBtn = page.getByText(/^Delete$/i).last();
          if (await delBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
            await delBtn.click();
          }
          await page.waitForTimeout(300);
          expect.equal(await page.getByText(/Resume Project Alpha/i).count(), 0);
        });
      },
    },
    {
      id: 'T4-SCEN-06',
      tier: 4,
      feature: 'F6+F7',
      kind: 'web',
      name: 'Scenario 6: Settings Actions + Full 14-Route Light Studio Contrast/Dark-RGB/Overlap Sweep (390x844 & 1280x800)',
      fn: async (webCtx) => {
        const allRoutes = [
          '/', '/builder', '/history', '/settings', '/settings/credentials',
          '/builder/topic', '/builder/mode', '/builder/theme', '/builder/review',
          '/builder/script', '/builder/preview', '/builder/render', '/builder/qa', '/builder/publish',
        ];
        for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
          await withIsolatedWebPage(
            webCtx,
            async (page, baseUrl, collectors) => {
              for (const route of allRoutes) {
                await gotoAppRoute(page, baseUrl, route);
                const contrast = await inspectContrastAndLuminance(page);
                expect.gt(contrast.rootLuminance, 0.80, `${route} (${vp.width}x${vp.height}) root must be light`);
                expect.equal(
                  contrast.failures.length,
                  0,
                  `${route} (${vp.width}x${vp.height}) contrast failures: ${JSON.stringify(contrast.failures.slice(0, 3))}`
                );
                const dark = await inspectForbiddenBackgrounds(page);
                expect.equal(dark.violations.length, 0, `${route} forbidden RGBs: ${JSON.stringify(dark.violations)}`);
                const layout = await inspectLayoutBounds(page);
                expect.equal(layout.hasHorizontalOverflow, false, `${route} (${vp.width}x${vp.height}) horizontal overflow`);
                expect.equal(layout.overlaps.length, 0, `${route} (${vp.width}x${vp.height}) overlaps: ${JSON.stringify(layout.overlaps)}`);
              }
              expect.equal(collectors.pageErrors.length, 0, `Uncaught pageErrors: ${collectors.pageErrors.join('; ')}`);
            },
            vp
          );
        }
      },
    },
  ];
}
