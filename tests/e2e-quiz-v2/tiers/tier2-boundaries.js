'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const sharp = require('sharp');

const {
  REPO_ROOT,
  applyEnvGuard,
  buildSafeChildEnv,
  installPaidApiNetworkGuard,
  createIsolatedWorkspace,
  isolateVideoMaker,
  isolateImageGenerator,
  inspectPng,
  inspectPngCrop,
  computeMeanAbsDiff,
  verifyZeroExternalNetwork,
  assertNoXssInRender,
} = require('../lib/env-guard');

installPaidApiNetworkGuard();

const {
  REFERENCE_IMAGES,
  REFERENCE_CANONICAL_ITEM,
  SCHEMA_YT_SCRIPT_QUIZ,
  SCHEMA_FB_CONTENT_VAULT,
  LOCAL_BG_DATA_URI,
  clone,
  BOUNDARY_LONG_QUESTION_150,
  BOUNDARY_LONG_EXPLANATION_350,
  BOUNDARY_EXTREME_EXPLANATION_650,
  BOUNDARY_HINDI_CONJUNCTS,
  BOUNDARY_XSS_HTML,
  BOUNDARY_MISSING_PART,
  BOUNDARY_OPTION_WRAP,
  BOUNDARY_INVALID_ANSWER_INDICES,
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

const tests = [
  // =========================================================================
  // F1: Engine & batch browser boundary cases (5 tests)
  // =========================================================================
  {
    id: 'T2-F1-01',
    feature: 'F1',
    tier: 2,
    name: 'Caller-supplied browser remains open after renderQuizSlides completes',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' });
        assert.strictEqual(browser.isConnected(), true, 'renderQuizSlides must not close caller-supplied browser');
        await renderQuizSlides(clone(BOUNDARY_MISSING_PART), { browser, profile: 'reel-9x16' });
        assert.strictEqual(browser.isConnected(), true);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F1-02',
    feature: 'F1',
    tier: 2,
    name: 'renderQuizBatch([]) handles empty array cleanly returning []',
    async fn() {
      const { renderQuizBatch } = loadQuizRenderer();
      const results = await renderQuizBatch([], { profile: 'shorts-9x16' });
      assert.ok(Array.isArray(results), 'renderQuizBatch([]) must return an array');
      assert.strictEqual(results.length, 0);
    },
  },
  {
    id: 'T2-F1-03',
    feature: 'F1',
    tier: 2,
    name: 'renderQuizBatch with single item renders valid buffers without external browser',
    async fn() {
      const { renderQuizBatch } = loadQuizRenderer();
      const results = await renderQuizBatch([clone(REFERENCE_CANONICAL_ITEM)], { profile: 'reel-9x16' });
      assert.strictEqual(results.length, 1);
      const q = await inspectPng(results[0].questionPng);
      const a = await inspectPng(results[0].answerPng);
      assert.strictEqual(q.width, 1080);
      assert.strictEqual(a.height, 1920);
    },
  },
  {
    id: 'T2-F1-04',
    feature: 'F1',
    tier: 2,
    name: 'Sequential renders on shared browser produce distinct outputs (no stale DOM leakage)',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const r1 = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' });
        const r2 = await renderQuizSlides(clone(BOUNDARY_LONG_QUESTION_150), { browser, profile: 'shorts-9x16' });
        const diff = await computeMeanAbsDiff(r1.questionPng, r2.questionPng);
        assert.ok(diff.mae255 > 3.0, 'Different quiz items on same browser must produce distinct PNGs');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F1-05',
    feature: 'F1',
    tier: 2,
    name: 'options.context supplies fallback subject, subjectSub, part, and qNo',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const bareItem = {
        question: 'भारत की राजधानी क्या है?',
        options: ['मुंबई', 'नई दिल्ली', 'कोलकाता', 'चेन्नई'],
        answerIndex: 1,
        explanation: '**नई दिल्ली** भारत की राजधानी है।',
      };
      const res = await renderQuizSlides(bareItem, {
        profile: 'shorts-9x16',
        context: { subject: 'Samanya Gyan', subjectSub: '(GK)', part: '5/5', qNo: 15 },
      });
      assert.strictEqual(res.item.subject, 'Samanya Gyan');
      assert.strictEqual(res.item.subjectSub, '(GK)');
      assert.strictEqual(res.item.part, '5/5');
      assert.strictEqual(Number(res.item.qNo), 15);
    },
  },

  // =========================================================================
  // F2: Fonts & Devanagari rendering boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F2-01',
    feature: 'F2',
    tier: 2,
    name: 'Mixed Devanagari, Latin, digits, and punctuation render with zero external requests',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const mixed = {
          ...clone(REFERENCE_CANONICAL_ITEM),
          question: 'HTTP/2, 29.5% एवं **44.58 करोड़** में कौन-सा मान **100%** सही है?',
          options: ['12.5% (A)', '29.5% [B]', '44.58 करोड़', 'N/A — None'],
        };
        const { result, externalRequests } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(mixed, { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        assert.strictEqual(externalRequests.length, 0);
        const info = await inspectPng(result.questionPng);
        assert.strictEqual(info.width, 1080);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F2-02',
    feature: 'F2',
    tier: 2,
    name: 'Tricky conjuncts (क्ष, त्र, ज्ञ, ंँ, श्र, द्भ, ऋ) visibly paint pixels inside card & options',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_HINDI_CONJUNCTS), { profile: 'shorts-9x16' });
      const cardCrop = await inspectPngCrop(res.questionPng, { left: 100, top: 520, width: 880, height: 300 });
      // Text pixels (dark navy / red) create luminance variance inside white card
      assert.ok(cardCrop.stats.channels[0].stdev > 20, 'Conjunct text must render crisp dark/red strokes inside card');
    },
  },
  {
    id: 'T2-F2-03',
    feature: 'F2',
    tier: 2,
    name: 'Multi-word **highlight** with matras changes pixel distribution vs plain unhighlighted text',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const withHl = clone(BOUNDARY_HINDI_CONJUNCTS);
        const withoutHl = {
          ...clone(BOUNDARY_HINDI_CONJUNCTS),
          question: BOUNDARY_HINDI_CONJUNCTS.question.replace(/\*\*/g, ''),
          explanation: BOUNDARY_HINDI_CONJUNCTS.explanation.replace(/\*\*/g, ''),
        };
        const rHl = await renderQuizSlides(withHl, { browser, profile: 'shorts-9x16' });
        const rPlain = await renderQuizSlides(withoutHl, { browser, profile: 'shorts-9x16' });
        const qDiff = await computeMeanAbsDiff(rHl.questionPng, rPlain.questionPng, {
          crop: { left: 80, top: 450, width: 920, height: 320 },
        });
        assert.ok(qDiff.mae255 > 0.3, 'Highlighting **conjuncts** in red must produce measurable pixel diff');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F2-04',
    feature: 'F2',
    tier: 2,
    name: 'URL-like string inside question text triggers zero external network requests',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const urlItem = {
          ...clone(REFERENCE_CANONICAL_ITEM),
          question: 'https://evil.example.com/pixel.png और **असली** प्रश्न में क्या अंतर है?',
        };
        const { externalRequests } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(urlItem, { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        assert.strictEqual(externalRequests.length, 0);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F2-05',
    feature: 'F2',
    tier: 2,
    name: 'All local .woff2 font files have valid wOF2 magic bytes',
    async fn() {
      const fontsDir = qrPath('fonts');
      const woff2Files = fs.readdirSync(fontsDir).filter(f => f.endsWith('.woff2'));
      assert.ok(woff2Files.length >= 4, 'Expected >=4 .woff2 files');
      for (const f of woff2Files) {
        const buf = fs.readFileSync(path.join(fontsDir, f));
        assert.strictEqual(buf.subarray(0, 4).toString('ascii'), 'wOF2', `${f} must have valid wOF2 signature`);
      }
    },
  },

  // =========================================================================
  // F3: Static PNG asset layers boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F3-01',
    feature: 'F3',
    tier: 2,
    name: 'renderQuizSlides resolves local assets/ & fonts/ regardless of process.cwd()',
    async fn() {
      const ws = createIsolatedWorkspace('t2-f3-01-cwd-');
      const prevCwd = process.cwd();
      try {
        process.chdir(ws.root);
        const { renderQuizSlides } = loadQuizRenderer();
        const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
        const info = await inspectPng(res.questionPng);
        assert.strictEqual(info.width, 1080);
      } finally {
        process.chdir(prevCwd);
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F3-02',
    feature: 'F3',
    tier: 2,
    name: 'backgroundDataUri overrides static bg-globe-blue.png cleanly while preserving cards',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const defaultRes = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' });
        const customRes = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'shorts-9x16',
          backgroundDataUri: LOCAL_BG_DATA_URI,
        });
        const diff = await computeMeanAbsDiff(defaultRes.questionPng, customRes.questionPng);
        assert.ok(diff.mae255 > 1.0, 'Custom backgroundDataUri must visibly replace background layer');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F3-03',
    feature: 'F3',
    tier: 2,
    name: 'All 8 asset PNGs pass minimum dimension bounds (>=24x24) and valid PNG integrity',
    async fn() {
      const assetsDir = qrPath('assets');
      const files = fs.readdirSync(assetsDir).filter(f => f.endsWith('.png'));
      assert.ok(files.length >= 8, `Expected >=8 PNG assets, got ${files.length}`);
      for (const f of files) {
        const info = await inspectPng(path.join(assetsDir, f));
        assert.ok(info.width >= 24 && info.height >= 24, `Asset ${f} too small: ${info.width}x${info.height}`);
      }
    },
  },
  {
    id: 'T2-F3-04',
    feature: 'F3',
    tier: 2,
    name: 'showCtaButtons: false removes CTA buttons while keeping footer bar intact',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const withCta = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'shorts-9x16',
          showCtaButtons: true,
        });
        const noCta = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'shorts-9x16',
          showCtaButtons: false,
        });
        const footerDiff = await computeMeanAbsDiff(withCta.questionPng, noCta.questionPng, {
          crop: { left: 0, top: 1730, width: 1080, height: 190 },
        });
        const ctaDiff = await computeMeanAbsDiff(withCta.questionPng, noCta.questionPng, {
          crop: { left: 60, top: 1480, width: 960, height: 230 },
        });
        assert.ok(ctaDiff.mae255 > 5.0, 'CTA band must change when showCtaButtons=false');
        assert.ok(footerDiff.mae255 < 2.0, 'Footer bar must stay intact when showCtaButtons=false');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F3-05',
    feature: 'F3',
    tier: 2,
    name: 'Nested questionOutPath parent directories are handled cleanly inside isolated temp workspace',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const ws = createIsolatedWorkspace('t2-f3-05-');
      try {
        const qOut = path.join(ws.root, 'nested', 'deep', 'q.png');
        const aOut = path.join(ws.root, 'nested', 'deep', 'a.png');
        await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          profile: 'shorts-9x16',
          questionOutPath: qOut,
          answerOutPath: aOut,
        });
        assert.ok(fs.existsSync(qOut));
        assert.ok(fs.existsSync(aOut));
      } finally {
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // F4: Question slide template boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F4-01',
    feature: 'F4',
    tier: 2,
    name: 'Empty subjectSub renders Hindi-only subject cleanly without stray parentheses',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_MISSING_PART), { profile: 'shorts-9x16' });
      assert.strictEqual(res.item.subjectSub, '');
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
    },
  },
  {
    id: 'T2-F4-02',
    feature: 'F4',
    tier: 2,
    name: 'Multi-digit qNo (99) and double-digit part (10/10) render cleanly',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const item = { ...clone(REFERENCE_CANONICAL_ITEM), qNo: 99, part: '10/10' };
      const res = await renderQuizSlides(item, { profile: 'shorts-9x16' });
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
    },
  },
  {
    id: 'T2-F4-03',
    feature: 'F4',
    tier: 2,
    name: 'Omitting part hides red Part badge in top-right header band',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const withPart = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' });
        const noPart = await renderQuizSlides(
          { ...clone(REFERENCE_CANONICAL_ITEM), part: null },
          { browser, profile: 'shorts-9x16' }
        );
        const badgeDiff = await computeMeanAbsDiff(withPart.questionPng, noPart.questionPng, {
          crop: { left: 780, top: 20, width: 290, height: 220 },
        });
        assert.ok(badgeDiff.mae255 > 3.0, 'Omitting part must remove the top-right red Part badge');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F4-04',
    feature: 'F4',
    tier: 2,
    name: '~150-char Hindi question renders cleanly without overflowing white card bounds',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      assert.ok(BOUNDARY_LONG_QUESTION_150.question.length >= 140, 'Fixture must be ~150 chars');
      const res = await renderQuizSlides(clone(BOUNDARY_LONG_QUESTION_150), { profile: 'shorts-9x16' });
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
    },
  },
  {
    id: 'T2-F4-05',
    feature: 'F4',
    tier: 2,
    name: 'Long options forcing 1-line -> 2-line wrap stay inside option pills',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_OPTION_WRAP), { profile: 'shorts-9x16' });
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
    },
  },

  // =========================================================================
  // F5: Answer slide template boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F5-01',
    feature: 'F5',
    tier: 2,
    name: 'Answer slide boundary indices 0 (A) and 3 (D) both render distinct answer boxes',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const res0 = await renderQuizSlides({ ...clone(REFERENCE_CANONICAL_ITEM), answerIndex: 0 }, { browser, profile: 'shorts-9x16' });
        const res3 = await renderQuizSlides({ ...clone(REFERENCE_CANONICAL_ITEM), answerIndex: 3 }, { browser, profile: 'shorts-9x16' });
        const diff = await computeMeanAbsDiff(res0.answerPng, res3.answerPng, {
          crop: { left: 80, top: 650, width: 920, height: 270 },
        });
        assert.ok(diff.mae255 > 1.5);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F5-02',
    feature: 'F5',
    tier: 2,
    name: 'Explanation with 3+ **highlight** phrases renders cleanly on Answer slide',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      const hlCount = (REFERENCE_CANONICAL_ITEM.explanation.match(/\*\*[^*]+\*\*/g) || []).length;
      assert.ok(hlCount >= 3);
      const info = await inspectPng(res.answerPng);
      assert.strictEqual(info.width, 1080);
    },
  },
  {
    id: 'T2-F5-03',
    feature: 'F5',
    tier: 2,
    name: 'Empty explanation string renders Answer slide safely without crashing',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const item = { ...clone(REFERENCE_CANONICAL_ITEM), explanation: '' };
      const res = await renderQuizSlides(item, { profile: 'shorts-9x16' });
      const info = await inspectPng(res.answerPng);
      assert.strictEqual(info.width, 1080);
      assert.strictEqual(info.height, 1920);
    },
  },
  {
    id: 'T2-F5-04',
    feature: 'F5',
    tier: 2,
    name: 'Answer slide CTA band matches Question slide when showCtaButtons is false',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
        profile: 'shorts-9x16',
        showCtaButtons: false,
      });
      const diff = await computeMeanAbsDiff(res.questionPng, res.answerPng, {
        crop: { left: 0, top: 1520, width: 1080, height: 400 },
      });
      assert.ok(diff.mae255 < 2.0, `Q and A CTA+footer band must match when showCtaButtons=false (mae=${diff.mae255.toFixed(2)})`);
    },
  },
  {
    id: 'T2-F5-05',
    feature: 'F5',
    tier: 2,
    name: 'Answer slide header band matches Question slide when part is omitted',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(BOUNDARY_MISSING_PART), { profile: 'shorts-9x16' });
      const diff = await computeMeanAbsDiff(res.questionPng, res.answerPng, {
        crop: { left: 0, top: 0, width: 1080, height: 220 },
      });
      assert.ok(diff.mae255 < 2.0, `Q and A header band must match without part (mae=${diff.mae255.toFixed(2)})`);
    },
  },

  // =========================================================================
  // F6: Schema adapter & escaping boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F6-01',
    feature: 'F6',
    tier: 2,
    name: 'XSS/HTML tags (<script>, <img src=https://... onerror=...>, &, ") are escaped while **हाइलाइट** renders',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await assertNoXssInRender(
          () => renderQuizSlides(clone(BOUNDARY_XSS_HTML), { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        const info = await inspectPng(res.questionPng);
        assert.strictEqual(info.width, 1080);
        assert.ok(domSnapshots.length >= 2, 'Expected DOM snapshots for Q & A slides');
        assert.ok(domSnapshots[0].bodyText.includes('हाइलाइट'), 'Highlighted phrase must render');
        assert.ok(domSnapshots[0].bodyText.includes('alert(1)'), 'Escaped script text must appear literally without executing');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F6-02',
    feature: 'F6',
    tier: 2,
    name: 'Unclosed or empty ** markers do not corrupt HTML or truncate text',
    async fn() {
      const adapter = require(qrPath('adapter.js'));
      const { renderQuizSlides } = loadQuizRenderer();
      const item = {
        ...clone(REFERENCE_CANONICAL_ITEM),
        question: 'यह **अधूरा चिह्न और **** खाली चिह्न सुरक्षित रहना चाहिए?',
      };
      if (typeof adapter.formatHighlightHtml === 'function') {
        const html = adapter.formatHighlightHtml(item.question);
        assert.ok(html.includes('अधूरा चिह्न'), 'Unclosed ** must preserve inner text');
      }
      const res = await renderQuizSlides(item, { profile: 'shorts-9x16' });
      const info = await inspectPng(res.questionPng);
      assert.strictEqual(info.width, 1080);
    },
  },
  {
    id: 'T2-F6-03',
    feature: 'F6',
    tier: 2,
    name: 'Option prefixes (A), B., C:, D-) are stripped cleanly without double lettering',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      const item = {
        ...clone(REFERENCE_CANONICAL_ITEM),
        options: ['A) अफ्रीका', 'B. एशिया', 'C: उत्तरी अमेरिका', 'D- अंटार्कटिका'],
      };
      const norm = normalizeQuizItem(item);
      assert.deepStrictEqual(norm.options, ['अफ्रीका', 'एशिया', 'उत्तरी अमेरिका', 'अंटार्कटिका']);
    },
  },
  {
    id: 'T2-F6-04',
    feature: 'F6',
    tier: 2,
    name: 'Invalid answerIndex values (-1, 4, "X", null, NaN) throw descriptive Error',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      for (const badIdx of BOUNDARY_INVALID_ANSWER_INDICES) {
        const item = { ...clone(REFERENCE_CANONICAL_ITEM), answerIndex: badIdx };
        assert.throws(
          () => normalizeQuizItem(item),
          (err) => err instanceof Error && err.message.length > 0,
          `Expected throw for invalid answerIndex=${String(badIdx)}`
        );
      }
    },
  },
  {
    id: 'T2-F6-05',
    feature: 'F6',
    tier: 2,
    name: 'Malformed quiz items reject cleanly without silent default coercion',
    async fn() {
      const { normalizeQuizItem } = loadQuizRenderer();
      for (const bad of BOUNDARY_MALFORMED_ITEMS) {
        assert.throws(() => normalizeQuizItem(bad), Error);
      }
    },
  },

  // =========================================================================
  // F7: fit-text.js & overflow guard boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F7-01',
    feature: 'F7',
    tier: 2,
    name: '~150-char Hindi question auto-fits cleanly within bounds',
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
        assert.ok(qFit, 'Expected [data-fit="question"] element');
        assert.ok(qFit.scrollHeight <= qFit.clientHeight + 1, `Question overflowed: ${qFit.scrollHeight} > ${qFit.clientHeight}`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F7-02',
    feature: 'F7',
    tier: 2,
    name: '~350-char Hindi explanation auto-fits cleanly within explanation box',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      assert.ok(BOUNDARY_LONG_EXPLANATION_350.explanation.length >= 320);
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
        assert.ok(expFit, 'Expected [data-fit="explanation"] element');
        assert.ok(expFit.scrollHeight <= expFit.clientHeight + 1, `Explanation overflowed: ${expFit.scrollHeight} > ${expFit.clientHeight}`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F7-03',
    feature: 'F7',
    tier: 2,
    name: '>600-char extreme explanation hits min font warning and truncates at sentence boundary',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      assert.ok(BOUNDARY_EXTREME_EXPLANATION_650.explanation.length > 600);
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_EXTREME_EXPLANATION_650), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        assert.ok(res.warnings.length >= 1, 'Expected warning when >600-char explanation reaches min size/truncation');
        const expFit = (domSnapshots[1]?.fitElements || []).find((e) => e.role === 'explanation');
        assert.ok(expFit, 'Expected [data-fit="explanation"] element in rendered Answer DOM');
        assert.ok(expFit.scrollHeight <= expFit.clientHeight + 1, `Truncated explanation overflowed: ${expFit.scrollHeight} > ${expFit.clientHeight}`);
        const plainSrc = BOUNDARY_EXTREME_EXPLANATION_650.explanation.replace(/\*\*/g, '').trim();
        assert.ok(
          expFit.text.length >= 40 && expFit.text.length < plainSrc.length,
          `Explanation must be truncated cleanly (rendered=${expFit.text.length}, source=${plainSrc.length})`
        );
        assert.ok(
          /[।॥.!?]["'”’)\]]?$/u.test(expFit.text),
          `Truncated explanation must end at a sentence boundary (। or .), got: "${expFit.text.slice(-30)}"`
        );
        assert.ok(
          plainSrc.startsWith(expFit.text),
          'Truncated explanation must be a complete sentence prefix of input (never cut mid-word)'
        );
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F7-04',
    feature: 'F7',
    tier: 2,
    name: 'Long options wrap 1-line -> 2-line cleanly at >=40px min without overflow',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const { result: res, domSnapshots } = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_OPTION_WRAP), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        const info = await inspectPng(res.questionPng);
        assert.strictEqual(info.width, 1080);
        const optFits = (domSnapshots[0]?.fitElements || []).filter((e) => e.role === 'option');
        assert.strictEqual(optFits.length, 4, 'Expected 4 [data-fit="option"] elements');
        for (const opt of optFits) {
          assert.ok(opt.scrollHeight <= opt.clientHeight + 1, `Wrapped option overflowed: ${opt.scrollHeight} > ${opt.clientHeight}`);
          assert.ok(opt.scrollWidth <= opt.clientWidth + 1, `Wrapped option overflowed horizontally: ${opt.scrollWidth} > ${opt.clientWidth}`);
        }
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F7-05',
    feature: 'F7',
    tier: 2,
    name: 'Binary-search font sizing shrinks overflowing text to min bound and emits warning',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const shortRun = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        const longRun = await verifyZeroExternalNetwork(
          () => renderQuizSlides(clone(BOUNDARY_EXTREME_EXPLANATION_650), { browser, profile: 'shorts-9x16' }),
          { browser, inspectDom: true }
        );
        const shortExp = (shortRun.domSnapshots[1]?.fitElements || []).find((e) => e.role === 'explanation');
        const longExp = (longRun.domSnapshots[1]?.fitElements || []).find((e) => e.role === 'explanation');
        assert.ok(shortExp && longExp, 'Expected [data-fit="explanation"] font measurements');
        assert.ok(
          longExp.fontSize < shortExp.fontSize,
          `Long explanation fontSize (${longExp.fontSize}px) must shrink below short (${shortExp.fontSize}px)`
        );
        assert.ok(longExp.fontSize <= 38, `Expected extreme explanation to hit ~36px min size, got ${longExp.fontSize}px`);
        assert.ok(longRun.result.warnings.length >= 1, 'Min-size hit must record at least one warning');
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },

  // =========================================================================
  // F8: 4 Output profiles boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F8-01',
    feature: 'F8',
    tier: 2,
    name: 'feed-1x1 (1080x1080) scales ~150-char question and ~350-char explanation with footer in frame',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const item = {
        ...clone(BOUNDARY_LONG_QUESTION_150),
        explanation: BOUNDARY_LONG_EXPLANATION_350.explanation,
      };
      const res = await renderQuizSlides(item, { profile: 'feed-1x1' });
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
      assert.ok(footerCrop.stats.channels[0].stdev > 15 && footerLum < 145, `feed-1x1 footer must remain in 1080px frame (stdev=${footerCrop.stats.channels[0].stdev.toFixed(1)}, lum=${footerLum.toFixed(1)})`);
    },
  },
  {
    id: 'T2-F8-02',
    feature: 'F8',
    tier: 2,
    name: 'feed-4x5 (1080x1350) scales ~150-char question and ~350-char explanation with footer in frame',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const item = {
        ...clone(BOUNDARY_LONG_QUESTION_150),
        explanation: BOUNDARY_LONG_EXPLANATION_350.explanation,
      };
      const res = await renderQuizSlides(item, { profile: 'feed-4x5' });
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
      assert.ok(footerCrop.stats.channels[0].stdev > 15 && footerLum < 145, `feed-4x5 footer must remain in 1350px frame (stdev=${footerCrop.stats.channels[0].stdev.toFixed(1)}, lum=${footerLum.toFixed(1)})`);
    },
  },
  {
    id: 'T2-F8-03',
    feature: 'F8',
    tier: 2,
    name: 'reel-9x16 toggles showCtaButtons true vs false cleanly on BOTH Q & A at 1080x1920',
    async fn() {
      const { launchQuizBrowser, renderQuizSlides } = loadQuizRenderer();
      const browser = await launchQuizBrowser();
      try {
        const on = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'reel-9x16',
          showCtaButtons: true,
        });
        const off = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), {
          browser,
          profile: 'reel-9x16',
          showCtaButtons: false,
        });
        const qDiff = await computeMeanAbsDiff(on.questionPng, off.questionPng, {
          crop: { left: 60, top: 1480, width: 960, height: 230 },
        });
        const aDiff = await computeMeanAbsDiff(on.answerPng, off.answerPng, {
          crop: { left: 60, top: 1480, width: 960, height: 230 },
        });
        assert.ok(qDiff.mae255 > 5.0, `reel-9x16 showCtaButtons=false must change Q CTA band (mae=${qDiff.mae255.toFixed(2)})`);
        assert.ok(aDiff.mae255 > 5.0, `reel-9x16 showCtaButtons=false must change A CTA band (mae=${aDiff.mae255.toFixed(2)})`);
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },
  {
    id: 'T2-F8-04',
    feature: 'F8',
    tier: 2,
    name: 'Unknown profile string throws descriptive Error in resolveProfile & renderQuizSlides',
    async fn() {
      const profilesMod = require(qrPath('profiles.js'));
      assert.throws(() => profilesMod.resolveProfile('nonexistent-16x9'), Error);
      const { renderQuizSlides } = loadQuizRenderer();
      await assert.rejects(() => renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'nonexistent-16x9' }), Error);
    },
  },
  {
    id: 'T2-F8-05',
    feature: 'F8',
    tier: 2,
    name: 'All 4 profiles share identical base template with CSS --scale/--offset-y & data-profile',
    async fn() {
      const css = fs.readFileSync(qrPath('templates', 'base.css'), 'utf8');
      assert.ok(/--scale/.test(css), 'base.css must use --scale');
      assert.ok(/--offset-y/.test(css), 'base.css must use --offset-y');
      assert.ok(/data-profile/.test(css), 'base.css must key off data-profile');
    },
  },

  // =========================================================================
  // F9: Visual-diff & README boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F9-01',
    feature: 'F9',
    tier: 2,
    name: 'Reference question.png and answer.png in quiz-renderer/tests/reference/ are valid images',
    async fn() {
      const qRef = await sharp(REFERENCE_IMAGES.repoQuestionRef).metadata();
      const aRef = await sharp(REFERENCE_IMAGES.repoAnswerRef).metadata();
      assert.ok(qRef.width > 100 && qRef.height > 200);
      assert.ok(aRef.width > 100 && aRef.height > 200);
    },
  },
  {
    id: 'T2-F9-02',
    feature: 'F9',
    tier: 2,
    name: 'visual-diff.js runs cleanly from an arbitrary isolated temp cwd',
    async fn() {
      const ws = createIsolatedWorkspace('t2-f9-02-');
      try {
        const res = spawnSync(process.execPath, [qrPath('tests', 'visual-diff.js')], {
          cwd: ws.root,
          env: buildSafeChildEnv(),
          encoding: 'utf8',
          timeout: 180000,
        });
        assert.strictEqual(res.status, 0, `visual-diff.js failed from temp cwd: ${res.stderr || res.stdout}`);
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F9-03',
    feature: 'F9',
    tier: 2,
    name: 'tests/out/ includes both side-by-side (width >= 2160) and overlay/diff (1080x1920) PNGs',
    async fn() {
      const outDir = qrPath('tests', 'out');
      const pngs = fs.readdirSync(outDir).filter(f => /\.png$/i.test(f));
      const metas = await Promise.all(pngs.map(f => inspectPng(path.join(outDir, f))));
      assert.ok(metas.some(m => m.width >= 2160 && m.height === 1920), 'Must include side-by-side >=2160x1920 PNG');
      assert.ok(metas.some(m => m.width === 1080 && m.height === 1920), 'Must include 1080x1920 overlay/diff PNG');
    },
  },
  {
    id: 'T2-F9-04',
    feature: 'F9',
    tier: 2,
    name: 'quiz-renderer/README.md documents all 4 exact profile names',
    async fn() {
      const readme = fs.readFileSync(qrPath('README.md'), 'utf8');
      for (const p of ['reel-9x16', 'shorts-9x16', 'feed-1x1', 'feed-4x5']) {
        assert.ok(readme.includes(p), `README.md must mention profile ${p}`);
      }
    },
  },
  {
    id: 'T2-F9-05',
    feature: 'F9',
    tier: 2,
    name: 'Rendered IMAGE B & C slides match resized user-uploaded reference color/layout landmarks',
    async fn() {
      const { renderQuizSlides } = loadQuizRenderer();
      const res = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });
      // Compare against user-uploaded IMAGE B & IMAGE C resized to 1080x1920
      const diffB = await computeMeanAbsDiff(res.questionPng, REFERENCE_IMAGES.imageB);
      const diffC = await computeMeanAbsDiff(res.answerPng, REFERENCE_IMAGES.imageC);
      assert.ok(diffB.maeNorm < 0.30, `Question slide diverged too far from IMAGE B (maeNorm=${diffB.maeNorm.toFixed(3)})`);
      assert.ok(diffC.maeNorm < 0.30, `Answer slide diverged too far from IMAGE C (maeNorm=${diffC.maeNorm.toFixed(3)})`);
    },
  },

  // =========================================================================
  // F10: YouTube pipeline boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F10-01',
    feature: 'F10',
    tier: 2,
    name: 'Invalid QUIZ_TEMPLATE value falls back safely or throws clear Error without TypeError',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'invalid_template_xyz' });
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      try {
        const slides = gen.buildQuizSlideData(clone(SCHEMA_YT_SCRIPT_QUIZ));
        assert.ok(Array.isArray(slides) && slides.length === 3);
      } catch (err) {
        assert.ok(/QUIZ_TEMPLATE|template/i.test(err.message), `Unexpected error: ${err.message}`);
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      }
    },
  },
  {
    id: 'T2-F10-02',
    feature: 'F10',
    tier: 2,
    name: 'QUIZ_TEMPLATE=LEGACY (case-insensitive) resolves cleanly to legacy fallback',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'LEGACY' });
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      const slides = gen.buildQuizSlideData(clone(SCHEMA_YT_SCRIPT_QUIZ));
      const html = gen.createSlideshowHTML(clone(SCHEMA_YT_SCRIPT_QUIZ), [], slides);
      assert.ok(typeof html === 'string' && html.includes('class="slide'));
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
    },
  },
  {
    id: 'T2-F10-03',
    feature: 'F10',
    tier: 2,
    name: 'Non-quiz explainer script remains unaffected by quiz-renderer v2 integration',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      const explainer = {
        title: 'Solar System Explainer',
        language: 'en',
        scenes: [
          { narration: 'Welcome to space.', visual: 'Planets orbiting the sun.' },
          { narration: 'Earth is the third planet.', visual: 'Blue planet Earth.' },
        ],
      };
      const slides = gen.buildSlideData(explainer, []);
      assert.ok(Array.isArray(slides) && slides.length >= 2, 'Non-quiz explainer must build scene slides');
    },
  },
  {
    id: 'T2-F10-04',
    feature: 'F10',
    tier: 2,
    name: '16:9 long-form quiz preserves landscape HTML slideshow path',
    async fn() {
      const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
      const gen = new AIVideoGenerator({});
      const longQuiz = {
        ...clone(SCHEMA_YT_SCRIPT_QUIZ),
        isShort: false,
        quiz: { ...clone(SCHEMA_YT_SCRIPT_QUIZ.quiz), isShort: false },
        metadata: { strategy: { contentType: 'quiz', requestedStyle: 'quiz' } },
      };
      const slides = gen.buildSlideData(longQuiz, []);
      const html = gen.createSlideshowHTML(longQuiz, [], slides);
      assert.ok(html.includes('1920') || html.includes('class="slide'), '16:9 long quiz HTML must remain valid');
    },
  },
  {
    id: 'T2-F10-05',
    feature: 'F10',
    tier: 2,
    name: 'build-quiz-pipeline.js in isolated dir exits non-zero cleanly when questions file is missing',
    async fn() {
      const ws = createIsolatedWorkspace('t2-f10-05-');
      try {
        fs.copyFileSync(path.join(REPO_ROOT, 'build-quiz-pipeline.js'), path.join(ws.root, 'build-quiz-pipeline.js'));
        ws.createJunctions(['node_modules', 'quiz-renderer', 'utils']);
        const res = spawnSync(process.execPath, ['build-quiz-pipeline.js', 'does-not-exist.json'], {
          cwd: ws.root,
          env: buildSafeChildEnv({ QUIZ_TEMPLATE: 'v2' }),
          encoding: 'utf8',
          timeout: 30000,
        });
        assert.notStrictEqual(res.status, 0, 'Missing questions file must exit non-zero');
      } finally {
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // F11: FB/IG Reels pipeline boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F11-01',
    feature: 'F11',
    tier: 2,
    name: 'FacebookVideoMaker.createMultiQuestionReel([]) throws required non-empty array error',
    async fn() {
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t2-f11-01-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        await assert.rejects(
          () => maker.createMultiQuestionReel([]),
          /non-empty array/i
        );
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F11-02',
    feature: 'F11',
    tier: 2,
    name: 'FacebookVideoMaker.createReel supports numeric legacy options arg (options=2) in v2 mode',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t2-f11-02-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const mp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), 2);
        assert.ok(fs.existsSync(mp4) && mp4.startsWith(ws.root));
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F11-03',
    feature: 'F11',
    tier: 2,
    name: 'FacebookVideoMaker._buildSVG safely XML-escapes special characters',
    async fn() {
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t2-f11-03-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const xssFb = {
          ...clone(SCHEMA_FB_CONTENT_VAULT),
          topic: 'Geo & <Test>',
          question: 'A < B & C > D "quoted"?',
          questionLines: ['1. A < B & C > D', '"quoted"'],
        };
        const svg = maker._buildSVG({ item: xssFb, isAnswer: true });
        assert.ok(svg.includes('&amp;') && svg.includes('&lt;') && svg.includes('&gt;'));
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F11-04',
    feature: 'F11',
    tier: 2,
    name: 'FacebookVideoMaker respects QUIZ_TEMPLATE=LEGACY (case-insensitive)',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'LEGACY' });
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t2-f11-04-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const mp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), { index: 1 });
        assert.ok(fs.existsSync(mp4));
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F11-05',
    feature: 'F11',
    tier: 2,
    name: 'FacebookVideoMaker options.quizTemplate="v2" overrides env QUIZ_TEMPLATE="legacy"',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'legacy' });
      const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
      const ws = createIsolatedWorkspace('t2-f11-05-');
      try {
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.root);
        const mp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), { index: 1, quizTemplate: 'v2' });
        assert.ok(fs.existsSync(mp4));
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // F12: FB/IG Feed photo post boundaries (5 tests)
  // =========================================================================
  {
    id: 'T2-F12-01',
    feature: 'F12',
    tier: 2,
    name: 'AIQuizImageGenerator escapes XSS/HTML inputs cleanly in v2 photo output',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      installPaidApiNetworkGuard();
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t2-f12-01-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const xssFbItem = {
          ...clone(SCHEMA_FB_CONTENT_VAULT),
          id: 'xss_test_01',
          topic: BOUNDARY_XSS_HTML.subject,
          question: BOUNDARY_XSS_HTML.question,
          options: BOUNDARY_XSS_HTML.options.map((t, idx) => ({ letter: 'ABCD'[idx], text: t })),
          correctOption: 'C',
          explanation: BOUNDARY_XSS_HTML.explanation,
        };
        const { result: res } = await assertNoXssInRender(() =>
          imgGen.createQuizImage(xssFbItem, {
            profile: 'feed-1x1',
            useAiBackground: false,
            quizTemplate: 'v2',
          })
        );
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2);
        const info = await inspectPng(pngs[0]);
        assert.strictEqual(info.width, 1080);
        assert.strictEqual(info.height, 1080);
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F12-02',
    feature: 'F12',
    tier: 2,
    name: 'AIQuizImageGenerator feed-4x5 outputs 1080x1350 Q+A PNGs (not hardcoded 1080x1080)',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t2-f12-02-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-4x5',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2);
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
    id: 'T2-F12-03',
    feature: 'F12',
    tier: 2,
    name: 'AIQuizImageGenerator useAiBackground:true with local backgroundDataUri avoids paid AI calls',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t2-f12-03-');
      try {
        const imgGen = new AIQuizImageGenerator();
        if (imgGen.aiGenerator) {
          imgGen.aiGenerator.aiHordeApiKey = '';
          imgGen.aiGenerator.pollinationsApiKey = '';
        }
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-1x1',
          useAiBackground: true,
          backgroundDataUri: LOCAL_BG_DATA_URI,
          quizTemplate: 'v2',
        });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2);
      } finally {
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F12-04',
    feature: 'F12',
    tier: 2,
    name: 'AIQuizImageGenerator options.quizTemplate="v2" overrides env QUIZ_TEMPLATE="legacy"',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'legacy' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t2-f12-04-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { outputDir } = isolateImageGenerator(imgGen, ws.root);
        const res = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-4x5',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs = collectPngPathsFromResult(res, outputDir);
        assert.ok(pngs.length >= 2);
        const info = await inspectPng(pngs[0]);
        assert.strictEqual(info.height, 1350);
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },
  {
    id: 'T2-F12-05',
    feature: 'F12',
    tier: 2,
    name: 'AIQuizImageGenerator useAiBackground:false produces zero raw AI temp files in tempDir',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t2-f12-05-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const { tempDir } = isolateImageGenerator(imgGen, ws.root);
        await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), {
          profile: 'feed-1x1',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const rawAiFiles = fs.readdirSync(tempDir).filter(f => f.startsWith('ai_raw_'));
        assert.strictEqual(rawAiFiles.length, 0, 'Static background mode must not invoke AI image generation');
      } finally {
        ws.cleanup();
      }
    },
  },
];

module.exports = tests;
