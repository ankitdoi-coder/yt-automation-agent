'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const {
  REPO_ROOT,
  applyEnvGuard,
  buildSafeChildEnv,
  installPaidApiNetworkGuard,
  createIsolatedWorkspace,
  isolateVideoMaker,
  isolateImageGenerator,
  probeMedia,
  extractVideoFrame,
  inspectPng,
  inspectPngCrop,
  computeMeanAbsDiff,
  verifyZeroExternalNetwork,
  assertNoXssInRender,
} = require('../lib/env-guard');

installPaidApiNetworkGuard();

const {
  REFERENCE_CANONICAL_ITEM,
  SCHEMA_YT_SCRIPT_QUIZ,
  SCHEMA_QUESTIONS_JSON,
  SCHEMA_FB_CONTENT_VAULT,
  LOCAL_BG_DATA_URI,
  clone,
  BOUNDARY_LONG_QUESTION_150,
  BOUNDARY_LONG_EXPLANATION_350,
  BOUNDARY_EXTREME_EXPLANATION_650,
  BOUNDARY_HINDI_CONJUNCTS,
  BOUNDARY_XSS_HTML,
  BOUNDARY_MISSING_PART,
  BOUNDARY_MALFORMED_ITEMS,
} = require('../lib/fixtures');

function qrPath(...parts) {
  return path.join(REPO_ROOT, 'quiz-renderer', ...parts);
}

function loadQuizRenderer() {
  return require(qrPath('index.js'));
}

function collectPngPathsFromResult(result, outputDir) {
  const candidates = new Set();
  const visit = (val) => {
    if (typeof val === 'string' && /\.png$/i.test(val) && fs.existsSync(val)) {
      candidates.add(path.resolve(val));
    } else if (Array.isArray(val)) {
      val.forEach(visit);
    } else if (val && typeof val === 'object') {
      Object.values(val).forEach(visit);
    }
  };
  visit(result);
  if (outputDir && fs.existsSync(outputDir)) {
    for (const f of fs.readdirSync(outputDir)) {
      if (/\.png$/i.test(f)) {
        candidates.add(path.resolve(path.join(outputDir, f)));
      }
    }
  }
  return Array.from(candidates);
}

async function createSilentWav(filePath, durationSec = 3.0) {
  const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));
  await ffmpegUtil.runFFmpeg([
    '-y',
    '-f', 'lavfi',
    '-i', `anullsrc=r=44100:cl=mono:d=${durationSec}`,
    '-t', String(durationSec),
    '-c:a', 'pcm_s16le',
    filePath,
  ]);
  return filePath;
}

const tests = [
  // =========================================================================
  // F1: Unified quiz-renderer/ engine & batch browser reuse (5 tests)
  // =========================================================================
  {
    id: 'T1-F1-01',
    feature: 'F1',
    tier: 1,
    name: 'quiz-renderer/index.js exports required public contract functions',
    async fn() {
      const qr = loadQuizRenderer();
      assert.strictEqual(typeof qr.renderQuizSlides, 'function', 'renderQuizSlides must be exported');
      assert.strictEqual(typeof qr.launchQuizBrowser, 'function', 'launchQuizBrowser must be exported');
      assert.strictEqual(typeof qr.renderQuizBatch, 'function', 'renderQuizBatch must be exported');
      assert.strictEqual(typeof qr.normalizeQuizItem, 'function', 'normalizeQuizItem must be exported');
    },
  },
  {
    id: 'T1-F1-02',
    feature: 'F1',
    tier: 1,
    name: 'renderQuizSlides returns questionPng, answerPng, item, warnings, profile',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      assert.ok(Buffer.isBuffer(res.questionPng), 'questionPng must be a Buffer');
      assert.ok(Buffer.isBuffer(res.answerPng), 'answerPng must be a Buffer');
      assert.ok(res.item && typeof res.item === 'object', 'item must be returned');
      assert.ok(Array.isArray(res.warnings), 'warnings must be an array');
      assert.ok(res.profile && typeof res.profile === 'object', 'profile metadata must be returned');

      const qInfo = await inspectPng(res.questionPng);
      const aInfo = await inspectPng(res.answerPng);
      assert.strictEqual(qInfo.width, 1080);
      assert.strictEqual(qInfo.height, 1920);
      assert.strictEqual(aInfo.width, 1080);
      assert.strictEqual(aInfo.height, 1920);
    },
  },
  {
    id: 'T1-F1-03',
    feature: 'F1',
    tier: 1,
    name: 'renderQuizSlides writes questionOutPath and answerOutPath to isolated disk paths',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const ws = createIsolatedWorkspace('t1-f1-03-');
      try {
        const qOut = ws.filePath('slides/q1.png');
        const aOut = ws.filePath('slides/a1.png');
        const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          profile: 'shorts-9x16',
          questionOutPath: qOut,
          answerOutPath: aOut,
        });
        assert.ok(fs.existsSync(qOut), 'questionOutPath must exist on disk');
        assert.ok(fs.existsSync(aOut), 'answerOutPath must exist on disk');
        assert.deepStrictEqual(fs.readFileSync(qOut), res.questionPng);
        assert.deepStrictEqual(fs.readFileSync(aOut), res.answerPng);
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F1-04',
    feature: 'F1',
    tier: 1,
    name: 'launchQuizBrowser + renderQuizBatch reuses single browser cleanly across items',
    async fn() {
      const { launchQuizBrowser, renderQuizBatch } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        assert.strictEqual(browser.isConnected(), true, 'launched browser must be connected');
        const items = [
          clone(REFERENCE_CANONICAL_ITEM),
          { ...clone(REFERENCE_CANONICAL_ITEM), qNo: 2 },
        ];
        const results = await renderQuizBatch(items, { browser, profile: 'shorts-9x16' });
        assert.strictEqual(results.length, 2, 'batch must return 2 slide pairs');
        for (const entry of results) {
          const qInfo = await inspectPng(entry.questionPng);
          const aInfo = await inspectPng(entry.answerPng);
          assert.strictEqual(qInfo.width, 1080);
          assert.strictEqual(aInfo.height, 1920);
        }
        assert.strictEqual(browser.isConnected(), true, 'caller-managed browser must stay connected');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F1-05',
    feature: 'F1',
    tier: 1,
    name: 'renderQuizSlides rejects malformed input with a descriptive Error',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      await assert.rejects(
        () => renderQuizSlides(null),
        (err) => err instanceof Error && err.message.length > 0
      );
    },
  },

  // =========================================================================
  // F2: Offline Hindi/Latin fonts & Devanagari rendering (5 tests)
  // =========================================================================
  {
    id: 'T1-F2-01',
    feature: 'F2',
    tier: 1,
    name: 'quiz-renderer/fonts contains self-hosted non-empty woff2/ttf fonts for all 4 families',
    async fn() {
      const fontsDir = qrPath('fonts');
      assert.ok(fs.existsSync(fontsDir), 'quiz-renderer/fonts directory must exist');
      const files = fs.readdirSync(fontsDir).filter(f => /\.(woff2|ttf)$/i.test(f));
      assert.ok(files.length >= 4, `Expected >=4 font files, got ${files.length}`);
      const lower = files.map(f => f.toLowerCase());
      for (const family of ['baloo', 'mukta', 'noto', 'poppins']) {
        const match = files.find((_f, idx) => lower[idx].includes(family));
        assert.ok(match, `Missing font file for family "${family}"`);
        const stat = fs.statSync(path.join(fontsDir, match));
        assert.ok(stat.size > 5000, `Font file ${match} looks too small (${stat.size} bytes)`);
      }
    },
  },
  {
    id: 'T1-F2-02',
    feature: 'F2',
    tier: 1,
    name: 'Rendered slide HTML declares local @font-face rules and loads fonts offline with zero remote URLs',
    async fn() {
      const qr = loadQuizRenderer();
      const profile = qr.resolveProfile('shorts-9x16');
      const item = qr.normalizeQuizItem(clone(REFERENCE_CANONICAL_ITEM));
      const qHtml = qr.buildSlideHtml('question', item, profile);
      assert.ok(/@font-face\s*\{/i.test(qHtml), 'Rendered slide HTML must declare @font-face rules');
      assert.ok(/data:font\/(woff2|ttf)/i.test(qHtml), 'Rendered slide HTML must embed local font data URIs');
      assert.ok(!/https?:\/\/fonts\.googleapis\.com/i.test(qHtml), 'Rendered slide HTML must not reference Google Fonts');
      assert.ok(!/https?:\/\/fonts\.gstatic\.com/i.test(qHtml), 'Rendered slide HTML must not reference gstatic');

      const browser = await qr.launchQuizBrowser();
      try {
        const { result: fontReport, externalRequests } = await verifyZeroExternalNetwork(async () => {
          const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: 1 });
          try {
            const page = await context.newPage();
            await page.setContent(qHtml, { waitUntil: 'domcontentloaded' });
            return await page.evaluate(async () => {
              await document.fonts.ready;
              const loaded = Array.from(document.fonts)
                .filter((f) => f.status === 'loaded')
                .map((f) => f.family.replace(/['"]/g, ''));
              return { status: document.fonts.status, loaded };
            });
          } finally {
            await context.close().catch(() => {});
          }
        }, { browser, inspectDom: false });
        assert.strictEqual(externalRequests.length, 0, 'Font loading must perform zero external network requests');
        assert.strictEqual(fontReport.status, 'loaded', 'document.fonts.status must reach loaded');
        assert.ok(fontReport.loaded.length >= 1, `Expected >=1 loaded local font family, got ${fontReport.loaded.length}`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F2-03',
    feature: 'F2',
    tier: 1,
    name: 'Templates declare lang="hi" and CSS sets optimizeLegibility, font-kerning, and paint-order',
    async fn() {
      const qHtml = fs.readFileSync(qrPath('templates', 'quiz-question.html'), 'utf8');
      const aHtml = fs.readFileSync(qrPath('templates', 'quiz-answer.html'), 'utf8');
      const css = fs.readFileSync(qrPath('templates', 'base.css'), 'utf8');

      assert.ok(/<html[^>]*lang=["']hi["']/i.test(qHtml), 'quiz-question.html must set lang="hi"');
      assert.ok(/<html[^>]*lang=["']hi["']/i.test(aHtml), 'quiz-answer.html must set lang="hi"');
      assert.ok(/text-rendering\s*:\s*optimizeLegibility/i.test(css), 'base.css must set optimizeLegibility');
      assert.ok(/font-kerning\s*:\s*normal/i.test(css), 'base.css must set font-kerning: normal');
      assert.ok(/paint-order\s*:\s*stroke\s+fill/i.test(css), 'base.css must include paint-order: stroke fill');
    },
  },
  {
    id: 'T1-F2-04',
    feature: 'F2',
    tier: 1,
    name: 'Rendering completes offline with zero external HTTP/HTTPS network requests',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { externalRequests } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        assert.strictEqual(externalRequests.length, 0);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F2-05',
    feature: 'F2',
    tier: 1,
    name: 'Hindi conjuncts (क्ष, त्र, ज्ञ, ंँ) render cleanly to non-blank slide buffers',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_HINDI_CONJUNCTS), { profile: 'shorts-9x16' });
      const qStats = await inspectPng(res.questionPng);
      const aStats = await inspectPng(res.answerPng);
      assert.strictEqual(qStats.width, 1080);
      assert.strictEqual(aStats.width, 1080);
      assert.ok(qStats.stats.channels[0].stdev > 15, 'Question render must have meaningful visual contrast');
      assert.ok(aStats.stats.channels[0].stdev > 15, 'Answer render must have meaningful visual contrast');
    },
  },

  // =========================================================================
  // F3: Static PNG asset layers & cleanup (5 tests)
  // =========================================================================
  {
    id: 'T1-F3-01',
    feature: 'F3',
    tier: 1,
    name: 'All 8 static PNG asset layers exist in quiz-renderer/assets/ and are valid PNGs',
    async fn() {
      const required = [
        'bg-globe-blue.png',
        'logo-examiq.png',
        'banner-gk-quiz.png',
        'badge-correct-answer.png',
        'icon-bulb.png',
        'btn-subscribe.png',
        'btn-instagram.png',
        'footer-bar.png',
      ];
      for (const file of required) {
        const full = qrPath('assets', file);
        assert.ok(fs.existsSync(full), `Missing static asset: ${file}`);
        const info = await inspectPng(full);
        assert.ok(info.width > 16 && info.height > 16, `Asset ${file} has invalid dimensions ${info.width}x${info.height}`);
      }
    },
  },
  {
    id: 'T1-F3-02',
    feature: 'F3',
    tier: 1,
    name: 'Overlay PNG assets preserve alpha transparency channel',
    async fn() {
      const alphaAssets = [
        'logo-examiq.png',
        'banner-gk-quiz.png',
        'badge-correct-answer.png',
        'icon-bulb.png',
      ];
      for (const file of alphaAssets) {
        const info = await inspectPng(qrPath('assets', file));
        assert.strictEqual(info.hasAlpha, true, `${file} must have an alpha channel`);
        assert.strictEqual(info.channels, 4, `${file} must be RGBA (4 channels)`);
      }
    },
  },
  {
    id: 'T1-F3-03',
    feature: 'F3',
    tier: 1,
    name: 'bg-globe-blue.png is 1080x1920 deep blue canvas',
    async fn() {
      const info = await inspectPng(qrPath('assets', 'bg-globe-blue.png'));
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
      const [r, g, b] = info.stats.channels.map(c => c.mean);
      assert.ok(b > r && b > g, `Expected blue-dominant background, got RGB(${r.toFixed(1)}, ${g.toFixed(1)}, ${b.toFixed(1)})`);
    },
  },
  {
    id: 'T1-F3-04',
    feature: 'F3',
    tier: 1,
    name: 'Rendered Question slide stacks static local PNG asset layers via decoded <img> elements',
    async fn() {
      const qr = loadQuizRenderer();
      const profile = qr.resolveProfile('shorts-9x16', { showCtaButtons: true });
      const item = qr.normalizeQuizItem(clone(REFERENCE_CANONICAL_ITEM));
      const qHtml = qr.buildSlideHtml('question', item, profile);
      const browser = await qr.launchQuizBrowser();
      try {
        const { result: imgs, externalRequests } = await verifyZeroExternalNetwork(async () => {
          const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: 1 });
          try {
            const page = await context.newPage();
            await page.setContent(qHtml, { waitUntil: 'domcontentloaded' });
            return await page.evaluate(async () => {
              await Promise.all(
                Array.from(document.images).map((img) =>
                  img.complete
                    ? (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve())
                    : new Promise((res) => {
                        img.addEventListener('load', res, { once: true });
                        img.addEventListener('error', res, { once: true });
                      })
                )
              );
              return Array.from(document.images).map((img) => ({
                srcPrefix: String(img.getAttribute('src') || '').slice(0, 48),
                complete: img.complete,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
              }));
            });
          } finally {
            await context.close().catch(() => {});
          }
        }, { browser, inspectDom: false });
        assert.strictEqual(externalRequests.length, 0, 'Static <img> layers must load with zero external requests');
        assert.ok(
          imgs.length >= 6,
          `Expected >=6 stacked <img> layers on Question slide (bg, logo, banner, 2 CTAs, footer), got ${imgs.length}`
        );
        for (const img of imgs) {
          assert.ok(img.complete && img.naturalWidth > 0 && img.naturalHeight > 0, `Broken <img> layer: ${JSON.stringify(img)}`);
          assert.ok(
            /^(data:image\/png|file:\/\/)/i.test(img.srcPrefix),
            `Expected local PNG/file asset src, got "${img.srcPrefix}"`
          );
        }
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F3-05',
    feature: 'F3',
    tier: 1,
    name: 'Documentation notes asset replacement and manual high-res export candidates',
    async fn() {
      const readmePath = qrPath('README.md');
      assert.ok(fs.existsSync(readmePath), 'quiz-renderer/README.md must exist');
      const readme = fs.readFileSync(readmePath, 'utf8');
      assert.ok(/assets\//i.test(readme), 'README.md must explain assets/');
      assert.ok(/high-?res|higher-resolution|manual/i.test(readme), 'README.md must document assets needing manual high-res export');
    },
  },

  // =========================================================================
  // F4: Question slide template — IMAGE B (5 tests)
  // =========================================================================
  {
    id: 'T1-F4-01',
    feature: 'F4',
    tier: 1,
    name: 'Question slide renders yellow topic pill and deep-blue header background',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      // Sample yellow topic pill region (~y=80..190, x=320..760)
      const topicCrop = await inspectPngCrop(res.questionPng, { left: 320, top: 80, width: 440, height: 110 });
      const maxYellowR = topicCrop.stats.channels[0].max;
      const maxYellowG = topicCrop.stats.channels[1].max;
      const meanR = topicCrop.stats.channels[0].mean;
      const meanB = topicCrop.stats.channels[2].mean;
      assert.ok(maxYellowR > 200 && maxYellowG > 170, 'Topic header band must contain bright yellow pill pixels');
      assert.ok(meanR > meanB, `Topic pill crop must be yellow-warm (R=${meanR.toFixed(1)} > B=${meanB.toFixed(1)})`);
    },
  },
  {
    id: 'T1-F4-02',
    feature: 'F4',
    tier: 1,
    name: 'Question slide renders bright white question card in mid-upper band',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      const cardCrop = await inspectPngCrop(res.questionPng, { left: 120, top: 560, width: 840, height: 240 });
      const meanLum = (cardCrop.stats.channels[0].mean + cardCrop.stats.channels[1].mean + cardCrop.stats.channels[2].mean) / 3;
      assert.ok(meanLum > 150, `Question card region must be bright white/light, got mean luminance ${meanLum.toFixed(1)}`);
      assert.ok(cardCrop.stats.channels[0].stdev > 20, 'Question card crop must contain text/border contrast');
    },
  },
  {
    id: 'T1-F4-03',
    feature: 'F4',
    tier: 1,
    name: 'Question slide renders **highlight** spans with distinct red emphasis',
    async fn() {
      const sharp = require('sharp');
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const withHl = clone(REFERENCE_CANONICAL_ITEM);
        const plain = {
          ...clone(REFERENCE_CANONICAL_ITEM),
          question: REFERENCE_CANONICAL_ITEM.question.replace(/\*\*/g, ''),
        };
        const resHl = await renderQuizSlides(withHl, { browser, profile: 'shorts-9x16' });
        const resPlain = await renderQuizSlides(plain, { browser, profile: 'shorts-9x16' });

        const cardCrop = { left: 100, top: 580, width: 880, height: 340 };
        const diff = await computeMeanAbsDiff(resHl.questionPng, resPlain.questionPng, { crop: cardCrop });
        assert.ok(
          diff.mae255 > 0.2,
          `**highlight** markup must visibly change rendered Question card pixels (mae=${diff.mae255.toFixed(2)})`
        );

        const hlRaw = await sharp(resHl.questionPng).extract(cardCrop).removeAlpha().raw().toBuffer();
        const plRaw = await sharp(resPlain.questionPng).extract(cardCrop).removeAlpha().raw().toBuffer();
        let changedPixels = 0;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        for (let i = 0; i < hlRaw.length; i += 3) {
          const delta =
            Math.abs(hlRaw[i] - plRaw[i]) +
            Math.abs(hlRaw[i + 1] - plRaw[i + 1]) +
            Math.abs(hlRaw[i + 2] - plRaw[i + 2]);
          if (delta > 30) {
            changedPixels++;
            sumR += hlRaw[i];
            sumG += hlRaw[i + 1];
            sumB += hlRaw[i + 2];
          }
        }
        assert.ok(changedPixels > 100, `Expected >100 changed pixels for **highlight**, got ${changedPixels}`);
        const meanR = sumR / changedPixels;
        const meanG = sumG / changedPixels;
        const meanB = sumB / changedPixels;
        assert.ok(
          meanR > meanG && meanR > meanB,
          `Highlighted pixels must render red emphasis (R=${meanR.toFixed(1)} > G=${meanG.toFixed(1)}, B=${meanB.toFixed(1)})`
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F4-04',
    feature: 'F4',
    tier: 1,
    name: 'Question slide with omitted part & empty subjectSub renders cleanly without warnings',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_MISSING_PART), { profile: 'shorts-9x16' });
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
      assert.strictEqual(res.item.part, null);
    },
  },
  {
    id: 'T1-F4-05',
    feature: 'F4',
    tier: 1,
    name: 'Question and Answer slides share identical top header and bottom footer pixels',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      const headerDiff = await computeMeanAbsDiff(res.questionPng, res.answerPng, {
        crop: { left: 0, top: 0, width: 1080, height: 220 },
      });
      const footerDiff = await computeMeanAbsDiff(res.questionPng, res.answerPng, {
        crop: { left: 0, top: 1520, width: 1080, height: 400 },
      });
      assert.ok(headerDiff.mae255 < 2.0, `Header band must match between Q & A slides (mae=${headerDiff.mae255.toFixed(2)})`);
      assert.ok(footerDiff.mae255 < 2.0, `CTA+Footer band must match between Q & A slides (mae=${footerDiff.mae255.toFixed(2)})`);
    },
  },

  // =========================================================================
  // F5: Answer slide template — IMAGE C (5 tests)
  // =========================================================================
  {
    id: 'T1-F5-01',
    feature: 'F5',
    tier: 1,
    name: 'Answer slide replaces question mid-band with Correct Answer, Answer box & Explanation card',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      const midDiff = await computeMeanAbsDiff(res.questionPng, res.answerPng, {
        crop: { left: 60, top: 260, width: 960, height: 1200 },
      });
      assert.ok(midDiff.mae255 > 12.0, `Mid-band of Q & A slides must visibly differ (mae=${midDiff.mae255.toFixed(2)})`);
    },
  },
  {
    id: 'T1-F5-02',
    feature: 'F5',
    tier: 1,
    name: 'Rendered Answer slide includes Answer: pill, Explanation: pill, and decoded lightbulb <img>',
    async fn() {
      const qr = loadQuizRenderer();
      const profile = qr.resolveProfile('shorts-9x16', { showCtaButtons: true });
      const item = qr.normalizeQuizItem(clone(REFERENCE_CANONICAL_ITEM));
      const aHtml = qr.buildSlideHtml('answer', item, profile);
      const browser = await qr.launchQuizBrowser();
      try {
        const { result: domInfo, externalRequests } = await verifyZeroExternalNetwork(async () => {
          const context = await browser.newContext({ viewport: { width: profile.width, height: profile.height }, deviceScaleFactor: 1 });
          try {
            const page = await context.newPage();
            await page.setContent(aHtml, { waitUntil: 'domcontentloaded' });
            return await page.evaluate(async () => {
              await Promise.all(
                Array.from(document.images).map((img) =>
                  img.complete
                    ? (typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve())
                    : new Promise((res) => {
                        img.addEventListener('load', res, { once: true });
                        img.addEventListener('error', res, { once: true });
                      })
                )
              );
              const imgs = Array.from(document.images).map((img) => ({
                className: String(img.className || ''),
                srcPrefix: String(img.getAttribute('src') || '').slice(0, 48),
                complete: img.complete,
                naturalWidth: img.naturalWidth,
                naturalHeight: img.naturalHeight,
                insideExpl: Boolean(img.closest('.expl-pill')),
              }));
              return {
                bodyText: document.body ? document.body.innerText : '',
                imgs,
              };
            });
          } finally {
            await context.close().catch(() => {});
          }
        }, { browser, inspectDom: false });

        assert.strictEqual(externalRequests.length, 0, 'Answer slide must load with zero external requests');
        assert.ok(/Answer:/i.test(domInfo.bodyText), 'Rendered Answer slide must show Answer: label');
        assert.ok(/Explanation:/i.test(domInfo.bodyText), 'Rendered Answer slide must show Explanation: label');
        assert.ok(domInfo.imgs.length >= 7, `Expected >=7 <img> layers on Answer slide (including bulb), got ${domInfo.imgs.length}`);
        const bulbImg = domInfo.imgs.find((img) => img.insideExpl || /bulb/i.test(img.className));
        assert.ok(bulbImg, 'Rendered Answer slide must include Explanation lightbulb <img>');
        assert.ok(
          bulbImg.complete && bulbImg.naturalWidth > 0 && bulbImg.naturalHeight > 0,
          `Explanation lightbulb <img> must decode cleanly: ${JSON.stringify(bulbImg)}`
        );
        assert.ok(
          /^(data:image\/png|file:\/\/)/i.test(bulbImg.srcPrefix),
          `Explanation lightbulb <img> must use local PNG/file src, got "${bulbImg.srcPrefix}"`
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F5-03',
    feature: 'F5',
    tier: 1,
    name: 'Answer slide renders distinct outputs for answerIndex 0..3 (<Letter>. <option>)',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const resA = await renderQuizSlides({ ...clone(REFERENCE_CANONICAL_ITEM), answerIndex: 0 }, { browser, profile: 'shorts-9x16' });
        const resD = await renderQuizSlides({ ...clone(REFERENCE_CANONICAL_ITEM), answerIndex: 3 }, { browser, profile: 'shorts-9x16' });
        const diff = await computeMeanAbsDiff(resA.answerPng, resD.answerPng, {
          crop: { left: 80, top: 650, width: 920, height: 270 },
        });
        assert.ok(diff.mae255 > 1.5, 'Changing answerIndex 0 -> 3 must visibly change the Answer box');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F5-04',
    feature: 'F5',
    tier: 1,
    name: 'Answer slide renders warm cream cards and red highlight pixels inside explanation',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      const expCrop = await inspectPngCrop(res.answerPng, { left: 140, top: 1080, width: 800, height: 320 });
      const [meanR, meanG, meanB] = expCrop.stats.channels.map(c => c.mean);
      assert.ok(
        meanR > 175 && meanG > 165 && meanB > 140,
        `Expected warm light cream explanation area, got RGB(${meanR.toFixed(1)}, ${meanG.toFixed(1)}, ${meanB.toFixed(1)})`
      );
      assert.ok(expCrop.stats.channels[0].stdev > 10, 'Explanation crop must contain rendered body text');
    },
  },
  {
    id: 'T1-F5-05',
    feature: 'F5',
    tier: 1,
    name: 'Answer slide emits zero warnings on reference fixture',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      assert.strictEqual(res.warnings.length, 0, `Expected 0 warnings, got: ${res.warnings.join('; ')}`);
    },
  },

  // =========================================================================
  // F6: Schema adapter & escaping (5 tests)
  // =========================================================================
  {
    id: 'T1-F6-01',
    feature: 'F6',
    tier: 1,
    name: 'normalizeQuizItem normalizes canonical and YT script.quiz items',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      const cNorm = normalizeQuizItem(clone(REFERENCE_CANONICAL_ITEM));
      assert.strictEqual(cNorm.subject, 'Bhugol');
      assert.strictEqual(cNorm.subjectSub, '(Geography)');
      assert.strictEqual(cNorm.part, '1/2');
      assert.strictEqual(cNorm.qNo, 1);
      assert.strictEqual(cNorm.options.length, 4);
      assert.strictEqual(cNorm.answerIndex, 1);

      const ytQ = clone(SCHEMA_YT_SCRIPT_QUIZ.quiz.questions[0]);
      const ytNorm = normalizeQuizItem(ytQ, {
        subject: SCHEMA_YT_SCRIPT_QUIZ.subject,
        subjectSub: `(${SCHEMA_YT_SCRIPT_QUIZ.subjectHindi})`,
        part: SCHEMA_YT_SCRIPT_QUIZ.partNumber,
      });
      assert.strictEqual(ytNorm.subject, 'Polity');
      assert.strictEqual(ytNorm.answerIndex, 1);
      assert.strictEqual(ytNorm.options.length, 4);
    },
  },
  {
    id: 'T1-F6-02',
    feature: 'F6',
    tier: 1,
    name: 'normalizeQuizItem normalizes questions.json schema (q, correct letter, title, part)',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      const norm = normalizeQuizItem(clone(SCHEMA_QUESTIONS_JSON));
      assert.strictEqual(norm.answerIndex, 0);
      assert.strictEqual(norm.options.length, 4);
      assert.ok(norm.question.includes('अनुच्छेद'));
      assert.ok(norm.subject.length > 0);
    },
  },
  {
    id: 'T1-F6-03',
    feature: 'F6',
    tier: 1,
    name: 'normalizeQuizItem normalizes FB ContentVault schema and strips A)/B) prefixes',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      const item = clone(SCHEMA_FB_CONTENT_VAULT);
      item.options = [
        { letter: 'A', text: 'A) रूस' },
        { letter: 'B', text: 'B. चीन' },
        { letter: 'C', text: 'C: उत्तर कोरिया' },
        { letter: 'D', text: 'अमेरिका' },
      ];
      const norm = normalizeQuizItem(item);
      assert.strictEqual(norm.answerIndex, 0);
      assert.deepStrictEqual(norm.options, ['रूस', 'चीन', 'उत्तर कोरिया', 'अमेरिका']);
      assert.ok(norm.explanation.includes('रूस'));
    },
  },
  {
    id: 'T1-F6-04',
    feature: 'F6',
    tier: 1,
    name: 'HTML escaping protects against XSS while converting **word** to <span class="hl">',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await assertNoXssInRender(
          () => renderQuizSlides(clone(BOUNDARY_XSS_HTML), { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        const qInfo = await inspectPng(res.questionPng);
        assert.strictEqual(qInfo.width, 1080);
        assert.ok(domSnapshots.length >= 2, 'Expected DOM snapshots for both Q & A slides');
        assert.ok(domSnapshots[0].bodyText.includes('हाइलाइट'), 'Highlighted text must still render');
        assert.ok(
          domSnapshots[0].bodyText.includes('<script>') || domSnapshots[0].bodyText.includes('alert(1)'),
          'Escaped payload should appear as literal text rather than executing'
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F6-05',
    feature: 'F6',
    tier: 1,
    name: 'normalizeQuizItem throws descriptive Error on malformed quiz objects',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      for (const bad of BOUNDARY_MALFORMED_ITEMS) {
        assert.throws(
          () => normalizeQuizItem(bad ? clone(bad) : bad),
          (err) => err instanceof Error && err.message.length > 5
        );
      }
    },
  },

  // =========================================================================
  // F7: Binary-search fit-text.js & overflow guard (5 tests)
  // =========================================================================
  {
    id: 'T1-F7-01',
    feature: 'F7',
    tier: 1,
    name: 'Rendered [data-fit] DOM elements fit cleanly with scrollHeight <= clientHeight',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_LONG_QUESTION_150), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        assert.ok(domSnapshots.length >= 2, 'Expected DOM snapshots for Question and Answer slides');
        const allFitEls = domSnapshots.flatMap((s) => s.fitElements || []);
        assert.ok(allFitEls.length >= 7, `Expected >=7 [data-fit] elements across Q+A, got ${allFitEls.length}`);
        for (const el of allFitEls) {
          assert.ok(
            el.scrollHeight <= el.clientHeight + 1,
            `[data-fit="${el.role}"] overflowed vertically: scrollHeight=${el.scrollHeight} > clientHeight=${el.clientHeight}`
          );
          assert.ok(
            el.scrollWidth <= el.clientWidth + 1,
            `[data-fit="${el.role}"] overflowed horizontally: scrollWidth=${el.scrollWidth} > clientWidth=${el.clientWidth}`
          );
        }
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F7-02',
    feature: 'F7',
    tier: 1,
    name: 'Reference item fits cleanly within bounds with zero overflow warnings',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      assert.strictEqual(res.warnings.length, 0);
    },
  },
  {
    id: 'T1-F7-03',
    feature: 'F7',
    tier: 1,
    name: 'Long ~150-char Hindi question renders inside question box without clipping',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_LONG_QUESTION_150), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        const info = await inspectPng(res.questionPng);
        assert.strictEqual(info.width, 1080);
        assert.strictEqual(info.height, 1920);
        const qFit = (domSnapshots[0]?.fitElements || []).find((e) => e.role === 'question');
        assert.ok(qFit, 'Expected [data-fit="question"] element in DOM');
        assert.ok(qFit.scrollHeight <= qFit.clientHeight + 1, `Question overflowed: ${qFit.scrollHeight} > ${qFit.clientHeight}`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F7-04',
    feature: 'F7',
    tier: 1,
    name: 'Long ~350-char Hindi explanation fits cleanly inside explanation card',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_LONG_EXPLANATION_350), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        const info = await inspectPng(res.answerPng);
        assert.strictEqual(info.width, 1080);
        assert.strictEqual(info.height, 1920);
        const expFit = (domSnapshots[1]?.fitElements || []).find((e) => e.role === 'explanation');
        assert.ok(expFit, 'Expected [data-fit="explanation"] element in DOM');
        assert.ok(expFit.scrollHeight <= expFit.clientHeight + 1, `Explanation overflowed: ${expFit.scrollHeight} > ${expFit.clientHeight}`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F7-05',
    feature: 'F7',
    tier: 1,
    name: 'Extreme >600-char explanation emits min-size/truncation warning and never cuts mid-word',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_EXTREME_EXPLANATION_650), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        assert.ok(res.warnings.length >= 1, 'Expected at least 1 warning when >600-char explanation hits min font/truncation');
        const info = await inspectPng(res.answerPng);
        assert.strictEqual(info.width, 1080);
        assert.strictEqual(info.height, 1920);
        const expFit = (domSnapshots[1]?.fitElements || []).find((e) => e.role === 'explanation');
        assert.ok(expFit, 'Expected [data-fit="explanation"] element in DOM');
        assert.ok(expFit.scrollHeight <= expFit.clientHeight + 1, `Truncated explanation overflowed: ${expFit.scrollHeight} > ${expFit.clientHeight}`);
        const plainSrc = BOUNDARY_EXTREME_EXPLANATION_650.explanation.replace(/\*\*/g, '').trim();
        assert.ok(expFit.text.length >= 40 && expFit.text.length < plainSrc.length, 'Explanation must be truncated rather than left overflowing');
        assert.ok(/[।॥.!?]["'”’)\]]?$/u.test(expFit.text), `Truncated text must end at sentence boundary, got: "${expFit.text.slice(-30)}"`);
        assert.ok(plainSrc.startsWith(expFit.text), 'Truncated text must match a complete sentence prefix (never mid-word)');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },

  // =========================================================================
  // F8: 4 Output profiles (5 tests)
  // =========================================================================
  {
    id: 'T1-F8-01',
    feature: 'F8',
    tier: 1,
    name: 'profiles.js defines all 4 profiles and exports resolveProfile (shorts-9x16 defaults showCtaButtons=true)',
    async fn() {
      const profilesMod = require(qrPath('profiles.js'));
      assert.strictEqual(typeof profilesMod.resolveProfile, 'function');
      for (const name of ['reel-9x16', 'shorts-9x16', 'feed-1x1', 'feed-4x5']) {
        const p = profilesMod.resolveProfile(name);
        assert.ok(p && p.width === 1080 && p.height > 0, `Invalid profile resolution for ${name}`);
      }
      assert.strictEqual(
        profilesMod.resolveProfile('shorts-9x16').showCtaButtons,
        true,
        'shorts-9x16 must default showCtaButtons to true per R4'
      );
      assert.strictEqual(
        profilesMod.resolveProfile('shorts-9x16', { showCtaButtons: false }).showCtaButtons,
        false,
        'shorts-9x16 must allow explicit showCtaButtons: false'
      );
      assert.strictEqual(profilesMod.resolveProfile('reel-9x16').showCtaButtons, true);
    },
  },
  {
    id: 'T1-F8-02',
    feature: 'F8',
    tier: 1,
    name: 'shorts-9x16 and reel-9x16 render both Q+A slides at 1080x1920 with showCtaButtons=true default',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        for (const profile of ['shorts-9x16', 'reel-9x16']) {
          const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile });
          assert.strictEqual(res.profile.showCtaButtons, true, `${profile} must default showCtaButtons to true`);
          const q = await inspectPng(res.questionPng);
          const a = await inspectPng(res.answerPng);
          assert.strictEqual(q.width, 1080);
          assert.strictEqual(q.height, 1920);
          assert.strictEqual(a.width, 1080);
          assert.strictEqual(a.height, 1920);
        }
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T1-F8-03',
    feature: 'F8',
    tier: 1,
    name: 'feed-1x1 renders both Q+A slides at 1080x1080 with scaled card & footer in frame',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'feed-1x1' });
      const q = await inspectPng(res.questionPng);
      const a = await inspectPng(res.answerPng);
      assert.strictEqual(q.width, 1080);
      assert.strictEqual(q.height, 1080);
      assert.strictEqual(a.width, 1080);
      assert.strictEqual(a.height, 1080);
      const qaDiff = await computeMeanAbsDiff(res.questionPng, res.answerPng);
      assert.ok(qaDiff.mae255 > 5.0, `feed-1x1 Q and A must visibly differ (mae=${qaDiff.mae255.toFixed(2)})`);
      const midCard = await inspectPngCrop(res.questionPng, { left: 260, top: 480, width: 560, height: 270 });
      assert.ok(midCard.stats.channels[0].stdev > 15 && midCard.stats.channels[0].max > 180, 'feed-1x1 card region must be non-blank');
      const footerCrop = await inspectPngCrop(res.answerPng, { left: 260, top: 965, width: 560, height: 110 });
      const footerLum = (footerCrop.stats.channels[0].mean + footerCrop.stats.channels[1].mean + footerCrop.stats.channels[2].mean) / 3;
      assert.ok(footerCrop.stats.channels[0].stdev > 15 && footerLum < 145, `feed-1x1 footer must be scaled into bottom band (stdev=${footerCrop.stats.channels[0].stdev.toFixed(1)}, lum=${footerLum.toFixed(1)})`);
    },
  },
  {
    id: 'T1-F8-04',
    feature: 'F8',
    tier: 1,
    name: 'feed-4x5 renders both Q+A slides at 1080x1350 with scaled card & footer in frame',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'feed-4x5' });
      const q = await inspectPng(res.questionPng);
      const a = await inspectPng(res.answerPng);
      assert.strictEqual(q.width, 1080);
      assert.strictEqual(q.height, 1350);
      assert.strictEqual(a.width, 1080);
      assert.strictEqual(a.height, 1350);
      const qaDiff = await computeMeanAbsDiff(res.questionPng, res.answerPng);
      assert.ok(qaDiff.mae255 > 5.0, `feed-4x5 Q and A must visibly differ (mae=${qaDiff.mae255.toFixed(2)})`);
      const midCard = await inspectPngCrop(res.questionPng, { left: 260, top: 600, width: 560, height: 320 });
      assert.ok(midCard.stats.channels[0].stdev > 15 && midCard.stats.channels[0].max > 180, 'feed-4x5 card region must be non-blank');
      const footerCrop = await inspectPngCrop(res.answerPng, { left: 260, top: 1210, width: 560, height: 135 });
      const footerLum = (footerCrop.stats.channels[0].mean + footerCrop.stats.channels[1].mean + footerCrop.stats.channels[2].mean) / 3;
      assert.ok(footerCrop.stats.channels[0].stdev > 15 && footerLum < 145, `feed-4x5 footer must be scaled into bottom band (stdev=${footerCrop.stats.channels[0].stdev.toFixed(1)}, lum=${footerLum.toFixed(1)})`);
    },
  },
  {
    id: 'T1-F8-05',
    feature: 'F8',
    tier: 1,
    name: 'shorts-9x16 defaults showCtaButtons=true; showCtaButtons=false hides CTA band on Q+A and unknown profile throws',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const defaultShorts = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'shorts-9x16',
        });
        assert.strictEqual(defaultShorts.profile.showCtaButtons, true, 'shorts-9x16 must default showCtaButtons to true');
        const noCta = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'shorts-9x16',
          showCtaButtons: false,
        });
        const qCtaDiff = await computeMeanAbsDiff(defaultShorts.questionPng, noCta.questionPng, {
          crop: { left: 60, top: 1450, width: 960, height: 270 },
        });
        const aCtaDiff = await computeMeanAbsDiff(defaultShorts.answerPng, noCta.answerPng, {
          crop: { left: 60, top: 1450, width: 960, height: 270 },
        });
        assert.ok(qCtaDiff.mae255 > 5.0, `showCtaButtons=false must visibly change Q CTA band vs default shorts-9x16 (mae=${qCtaDiff.mae255.toFixed(2)})`);
        assert.ok(aCtaDiff.mae255 > 5.0, `showCtaButtons=false must visibly change A CTA band vs default shorts-9x16 (mae=${aCtaDiff.mae255.toFixed(2)})`);
        await assert.rejects(
          () => renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'unknown-99x99' }),
          /profile/i
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },

  // =========================================================================
  // F9: Visual-diff verification & README (5 tests)
  // =========================================================================
  {
    id: 'T1-F9-01',
    feature: 'F9',
    tier: 1,
    name: 'visual-diff.js and reference/question.png & reference/answer.png exist',
    async fn() {
      assert.ok(fs.existsSync(qrPath('tests', 'visual-diff.js')), 'visual-diff.js must exist');
      assert.ok(fs.existsSync(qrPath('tests', 'reference', 'question.png')), 'reference/question.png must exist');
      assert.ok(fs.existsSync(qrPath('tests', 'reference', 'answer.png')), 'reference/answer.png must exist');
    },
  },
  {
    id: 'T1-F9-02',
    feature: 'F9',
    tier: 1,
    name: 'Running node quiz-renderer/tests/visual-diff.js exits with code 0',
    async fn() {
      const res = spawnSync(process.execPath, [qrPath('tests', 'visual-diff.js')], {
        cwd: REPO_ROOT,
        env: buildSafeChildEnv(),
        encoding: 'utf8',
        timeout: 180000,
      });
      assert.strictEqual(res.status, 0, `visual-diff.js failed (${res.status}): ${res.stderr || res.stdout}`);
    },
  },
  {
    id: 'T1-F9-03',
    feature: 'F9',
    tier: 1,
    name: 'visual-diff.js produces side-by-side and overlay/diff PNGs in quiz-renderer/tests/out/',
    async fn() {
      const outDir = qrPath('tests', 'out');
      assert.ok(fs.existsSync(outDir), 'tests/out/ must exist');
      const pngs = fs.readdirSync(outDir).filter(f => /\.png$/i.test(f));
      assert.ok(pngs.length >= 4, `Expected >=4 PNG artifacts in tests/out/, found: ${pngs.join(', ')}`);
      const joined = pngs.join(' ').toLowerCase();
      assert.ok(joined.includes('question'), 'tests/out/ must include question comparison PNGs');
      assert.ok(joined.includes('answer'), 'tests/out/ must include answer comparison PNGs');
    },
  },
  {
    id: 'T1-F9-04',
    feature: 'F9',
    tier: 1,
    name: 'Generated visual-diff PNGs have valid profile-aware dimensions and non-empty image data',
    async fn() {
      const outDir = qrPath('tests', 'out');
      const pngs = fs.readdirSync(outDir).filter(f => /\.png$/i.test(f));
      assert.ok(pngs.length > 0, 'tests/out/ must contain PNG files');
      for (const requiredFile of [
        'question-side-by-side.png',
        'answer-side-by-side.png',
        'question-diff.png',
        'answer-diff.png',
        'question-overlay-50.png',
        'answer-overlay-50.png',
      ]) {
        assert.ok(pngs.includes(requiredFile), `Missing expected comparison PNG in tests/out/: ${requiredFile}`);
      }
      for (const file of pngs) {
        const info = await inspectPng(path.join(outDir, file));
        assert.ok(info.stats.channels[0].stdev > 5, `${file} must have non-empty image data`);
        if (/^profile-feed-1x1-.*\.png$/i.test(file)) {
          assert.strictEqual(info.width, 1080, `${file} width must be 1080`);
          assert.strictEqual(info.height, 1080, `${file} height must be 1080`);
        } else if (/^profile-feed-4x5-.*\.png$/i.test(file)) {
          assert.strictEqual(info.width, 1080, `${file} width must be 1080`);
          assert.strictEqual(info.height, 1350, `${file} height must be 1350`);
        } else if (/^(rendered-.*|.*-diff|.*-overlay[^/\\]*)\.png$/i.test(file)) {
          assert.strictEqual(info.width, 1080, `${file} width must be 1080`);
          assert.strictEqual(info.height, 1920, `${file} height must be 1920`);
        } else if (/-side-by-side\.png$/i.test(file)) {
          assert.ok(info.width >= 2160, `${file} width ${info.width} must be >= 2160`);
          assert.strictEqual(info.height, 1920, `${file} height must be 1920`);
        } else if (/-preview\.png$/i.test(file)) {
          assert.ok(info.width >= 400 && info.height >= 400, `${file} preview dims invalid: ${info.width}x${info.height}`);
        } else {
          assert.ok(info.width >= 1080, `${file} width ${info.width} must be >= 1080`);
          assert.ok(info.height >= 1080, `${file} height ${info.height} must be >= 1080`);
        }
      }
    },
  },
  {
    id: 'T1-F9-05',
    feature: 'F9',
    tier: 1,
    name: 'quiz-renderer/README.md documents assets, CSS variables, and adding profiles',
    async fn() {
      const readme = fs.readFileSync(qrPath('README.md'), 'utf8');
      assert.ok(/base\.css/i.test(readme), 'README must document base.css variables');
      assert.ok(/profiles\.js/i.test(readme), 'README must document profiles.js');
      assert.ok(/--[a-z-]+/i.test(readme), 'README must show CSS variable adjustment');
    },
  },

  // =========================================================================
  // F10: YouTube pipeline integration & legacy fallback (5 tests)
  // =========================================================================
  {
    id: 'T1-F10-01',
    feature: 'F10',
    tier: 1,
    name: 'YouTube legacy fallback files exist (ai-video-generator.legacy.js & build-quiz-pipeline.legacy.js)',
    async fn() {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'utils', 'ai-video-generator.legacy.js')), 'Missing utils/ai-video-generator.legacy.js');
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'build-quiz-pipeline.legacy.js')), 'Missing build-quiz-pipeline.legacy.js');
    },
  },
  {
    id: 'T1-F10-02',
    feature: 'F10',
    tier: 1,
    name: 'AIVideoGenerator routes omitted QUIZ_TEMPLATE to v2 and diverges visually from legacy',
    async fn() {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'utils', 'ai-video-generator.legacy.js')), 'Missing utils/ai-video-generator.legacy.js');
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const ws = createIsolatedWorkspace('t1-f10-02-');
      try {
        const gen = new AIVideoGenerator({});
        const wavPath = await createSilentWav(ws.filePath('silent.wav'), 3.0);
        const script = clone(SCHEMA_YT_SCRIPT_QUIZ);

        // Omitted QUIZ_TEMPLATE must default to v2
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: undefined });
        const outDefault = ws.filePath('short_default.mp4');
        await gen.generateSlideshowVideo(clone(script), [], wavPath, outDefault, { isShort: true });
        const metaDefault = await probeMedia(outDefault);
        assert.strictEqual(metaDefault.width, 1080);
        assert.strictEqual(metaDefault.height, 1920);
        assert.strictEqual(metaDefault.hasAudio, true);

        // Explicit v2
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        const outV2 = ws.filePath('short_v2.mp4');
        await gen.generateSlideshowVideo(clone(script), [], wavPath, outV2, { isShort: true, quizTemplate: 'v2' });

        // Explicit legacy
        const outLegacy = ws.filePath('short_legacy.mp4');
        await gen.generateSlideshowVideo(clone(script), [], wavPath, outLegacy, { isShort: true, quizTemplate: 'legacy' });

        let maxLegacyDiff = 0;
        for (const tSec of [0.4, 1.5, 2.5]) {
          const fDef = await extractVideoFrame(outDefault, ws.filePath(`f_def_${tSec}.png`), tSec);
          const fV2 = await extractVideoFrame(outV2, ws.filePath(`f_v2_${tSec}.png`), tSec);
          const fLeg = await extractVideoFrame(outLegacy, ws.filePath(`f_leg_${tSec}.png`), tSec);
          const defVsV2 = await computeMeanAbsDiff(fDef, fV2);
          assert.ok(defVsV2.mae255 < 2.0, `Default omitted QUIZ_TEMPLATE must match v2 at t=${tSec}s (mae=${defVsV2.mae255.toFixed(2)})`);
          const v2VsLeg = await computeMeanAbsDiff(fV2, fLeg);
          if (v2VsLeg.mae255 > maxLegacyDiff) {
            maxLegacyDiff = v2VsLeg.mae255;
          }
        }
        assert.ok(maxLegacyDiff > 5.0, `v2 and legacy Shorts must produce visually distinct frames (maxMae=${maxLegacyDiff.toFixed(2)})`);
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F10-03',
    feature: 'F10',
    tier: 1,
    name: 'AIVideoGenerator.buildQuizSlideData preserves Short slide count (1+2N) and partNumber',
    async fn() {
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      const slides = gen.buildQuizSlideData(clone(SCHEMA_YT_SCRIPT_QUIZ));
      assert.strictEqual(slides.length, 3, '1-Q Short script must yield 1 hook + 2 Q/A slides');
      assert.strictEqual(slides[0].partNumber, 2);
      assert.ok(String(slides[0].kind).toLowerCase().includes('hook'));
      assert.ok(String(slides[1].kind).toLowerCase().includes('question'));
      assert.ok(String(slides[2].kind).toLowerCase().includes('answer'));
    },
  },
  {
    id: 'T1-F10-04',
    feature: 'F10',
    tier: 1,
    name: 'AIVideoGenerator 16:9 long-form quiz HTML generation remains intact',
    async fn() {
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      const longScript = {
        ...clone(SCHEMA_YT_SCRIPT_QUIZ),
        isShort: false,
        quiz: { ...clone(SCHEMA_YT_SCRIPT_QUIZ.quiz), isShort: false },
        metadata: { strategy: { contentType: 'quiz', requestedStyle: 'quiz' } },
      };
      const slides = gen.buildSlideData(longScript, []);
      const html = gen.createSlideshowHTML(longScript, [], slides);
      assert.ok(typeof html === 'string' && html.includes('class="slide'), '16:9 HTML slideshow must remain intact');
    },
  },
  {
    id: 'T1-F10-05',
    feature: 'F10',
    tier: 1,
    name: 'AIVideoGenerator with stripped API keys instantiates zero paid TTS clients',
    async fn() {
      applyEnvGuard(process.env);
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      assert.strictEqual(Boolean(gen.elevenLabsApiKey), false, 'elevenLabsApiKey must be empty');
      assert.strictEqual(Boolean(gen.gemini), false, 'gemini client must not be initialized');
      assert.strictEqual(Boolean(gen.openai), false, 'openai client must not be initialized');
      assert.strictEqual(Boolean(gen.azureSpeechKey), false, 'azureSpeechKey must be empty');
      assert.strictEqual(Boolean(gen.aiHordeApiKey), false, 'aiHordeApiKey must be neutralized in E2E');
      assert.strictEqual(Boolean(gen.freeTtsApiKey), false, 'freeTtsApiKey must be neutralized in E2E');
    },
  },

  // =========================================================================
  // F11: FB/IG Reels pipeline integration & legacy fallback (5 tests)
  // =========================================================================
  {
    id: 'T1-F11-01',
    feature: 'F11',
    tier: 1,
    name: 'facebook/video-maker.legacy.js exists alongside facebook/video-maker.js',
    async fn() {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'facebook', 'video-maker.legacy.js')), 'Missing facebook/video-maker.legacy.js');
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'facebook', 'video-maker.js')), 'Missing facebook/video-maker.js');
    },
  },
  {
    id: 'T1-F11-02',
    feature: 'F11',
    tier: 1,
    name: 'FacebookVideoMaker._buildSVG compatibility method still returns valid SVG XML',
    async fn() {
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t1-f11-02-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const svg = maker._buildSVG({ item: clone(SCHEMA_FB_CONTENT_VAULT), isAnswer: false });
        assert.ok(typeof svg === 'string' && svg.includes('<svg') && svg.includes('</svg>'), '_buildSVG must return valid SVG');
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F11-03',
    feature: 'F11',
    tier: 1,
    name: 'FacebookVideoMaker.createReel renders 1080x1920 MP4 via quiz-renderer in v2 mode',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t1-f11-03-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const mp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), { index: 1, quizTemplate: 'v2' });
        assert.ok(mp4.startsWith(ws.root), `Output MP4 must stay inside isolated dir, got: ${mp4}`);
        const media = await probeMedia(mp4);
        assert.strictEqual(media.width, 1080);
        assert.strictEqual(media.height, 1920);
        assert.strictEqual(media.hasAudio, true);
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F11-04',
    feature: 'F11',
    tier: 1,
    name: 'FacebookVideoMaker respects QUIZ_TEMPLATE=legacy fallback cleanly',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'legacy' });
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t1-f11-04-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const mp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), { index: 1, quizTemplate: 'legacy' });
        const media = await probeMedia(mp4);
        assert.strictEqual(media.width, 1080);
        assert.strictEqual(media.height, 1920);
        assert.strictEqual(media.hasAudio, true);
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F11-05',
    feature: 'F11',
    tier: 1,
    name: 'facebook/audio-effects.js ensureAudioAssets returns existing valid WAV assets',
    async fn() {
      const { ensureAudioAssets } = require(path.join(REPO_ROOT, 'facebook', 'audio-effects.js'));
      const assets = ensureAudioAssets();
      for (const k of ['bgmPath', 'tickTockPath', 'chimePath']) {
        assert.ok(assets[k] && fs.existsSync(assets[k]), `Missing audio asset ${k}`);
        assert.ok(fs.statSync(assets[k]).size > 1000, `Audio asset ${k} too small`);
      }
    },
  },

  // =========================================================================
  // F12: FB/IG Feed photo post integration & legacy fallback (5 tests)
  // =========================================================================
  {
    id: 'T1-F12-01',
    feature: 'F12',
    tier: 1,
    name: 'facebook/ai-quiz-image-generator.legacy.js exists alongside ai-quiz-image-generator.js',
    async fn() {
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.legacy.js')), 'Missing facebook/ai-quiz-image-generator.legacy.js');
      assert.ok(fs.existsSync(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js')), 'Missing facebook/ai-quiz-image-generator.js');
    },
  },
  {
    id: 'T1-F12-02',
    feature: 'F12',
    tier: 1,
    name: 'AIQuizImageGenerator.createQuizImage outputs BOTH 1080x1080 Q+A PNGs for feed-1x1',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t1-f12-02-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-1x1',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2, `Expected both Question and Answer PNGs (>=2), got ${pngs.length}`);
        for (const p of pngs) {
          const info = await inspectPng(p);
          assert.strictEqual(info.width, 1080);
          assert.strictEqual(info.height, 1080);
        }
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F12-03',
    feature: 'F12',
    tier: 1,
    name: 'AIQuizImageGenerator.createQuizImage outputs BOTH 1080x1350 Q+A PNGs for feed-4x5',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t1-f12-03-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-4x5',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2, `Expected both Question and Answer PNGs (>=2), got ${pngs.length}`);
        for (const p of pngs) {
          const info = await inspectPng(p);
          assert.strictEqual(info.width, 1080);
          assert.strictEqual(info.height, 1350);
        }
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F12-04',
    feature: 'F12',
    tier: 1,
    name: 'AIQuizImageGenerator uses static background by default and renders backgroundDataUri without calling generateImage',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      installPaidApiNetworkGuard();
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t1-f12-04-');
      let generateImageCalls = 0;
      const origProtoGenImg = AIVideoGenerator.prototype.generateImage;
      AIVideoGenerator.prototype.generateImage = async function (...args) {
        generateImageCalls++;
        return origProtoGenImg.apply(this, args);
      };
      try {
        const imgGen = new AIQuizImageGenerator();
        const outDefault = isolateImageGenerator(imgGen, ws.sub('default')).outputDir;
        const resDefault = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), { profile: 'feed-1x1', quizTemplate: 'v2' });
        const defaultPngs = collectPngPathsFromResult(resDefault, outDefault);
        assert.ok(defaultPngs.length >= 2);
        assert.strictEqual(generateImageCalls, 0, 'Static background default must not invoke generateImage');

        const outCustom = isolateImageGenerator(imgGen, ws.sub('custom')).outputDir;
        const resCustom = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-1x1',
          useAiBackground: true,
          backgroundDataUri: LOCAL_BG_DATA_URI,
          quizTemplate: 'v2',
        });
        const customPngs = collectPngPathsFromResult(resCustom, outCustom);
        assert.ok(customPngs.length >= 2);
        assert.strictEqual(generateImageCalls, 0, 'useAiBackground:true with backgroundDataUri must NOT invoke generateImage');
        const bgDiff = await computeMeanAbsDiff(defaultPngs[0], customPngs[0]);
        assert.ok(bgDiff.mae255 > 1.0, 'Provided backgroundDataUri must visibly change the rendered background');
      } finally {
        AIVideoGenerator.prototype.generateImage = origProtoGenImg;
        ws.cleanup();
      }
    },
  },
  {
    id: 'T1-F12-05',
    feature: 'F12',
    tier: 1,
    name: 'AIQuizImageGenerator supports QUIZ_TEMPLATE=legacy fallback without paid API calls',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'legacy' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t1-f12-05-');
      try {
        const imgGen = new AIQuizImageGenerator();
        // Neutralize hardcoded fallback keys on instance to guarantee zero external StableHorde hits
        if (imgGen.aiGenerator) {
          imgGen.aiGenerator.aiHordeApiKey = '';
          imgGen.aiGenerator.pollinationsApiKey = '';
        }
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), { quizTemplate: 'legacy' });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 1, 'Legacy mode must still produce output PNG in isolated outputDir');
        const info = await inspectPng(pngs[0]);
        assert.strictEqual(info.width, 1080);
        assert.strictEqual(info.height, 1080);
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },
];

module.exports = tests;
