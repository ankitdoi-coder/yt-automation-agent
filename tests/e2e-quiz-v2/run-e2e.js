'use strict';

// Must be first: strip all 23 paid/social/upload env keys to '' before any require()
const {
  REPO_ROOT,
  PAID_AND_UPLOAD_ENV_KEYS,
  applyEnvGuard,
  buildSafeChildEnv,
  installPaidApiNetworkGuard,
  createCredentialPreload,
  createIsolatedWorkspace,
  isolateVault,
  inspectPng,
  inspectPngCrop,
  computeMeanAbsDiff,
  isAllowedLocalUrl,
} = require('./lib/env-guard');

applyEnvGuard(process.env);
installPaidApiNetworkGuard();

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const sharp = require('sharp');

const fixtures = require('./lib/fixtures');

function loadAllTiers() {
  return {
    1: require('./tiers/tier1-features'),
    2: require('./tiers/tier2-boundaries'),
    3: require('./tiers/tier3-pairwise'),
    4: require('./tiers/tier4-workloads'),
  };
}

function parseTierValue(raw, label) {
  const s = String(raw ?? '').trim();
  if (!/^[1-4]$/.test(s)) {
    throw new Error(`Invalid --tier value: ${label}`);
  }
  return Number(s);
}

function parseArgs(argv) {
  const opts = {
    tiers: [],
    all: false,
    selfCheck: false,
    list: false,
    jsonOut: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--all') {
      opts.all = true;
    } else if (arg === '--self-check') {
      opts.selfCheck = true;
    } else if (arg === '--list') {
      opts.list = true;
    } else if (arg === '--tier') {
      if (i + 1 >= argv.length) {
        throw new Error('Missing value for --tier');
      }
      const rawVal = argv[++i];
      opts.tiers.push(parseTierValue(rawVal, rawVal));
    } else if (arg.startsWith('--tier=')) {
      const rawVal = arg.slice('--tier='.length);
      opts.tiers.push(parseTierValue(rawVal, arg));
    } else if (arg === '--json-out') {
      if (i + 1 >= argv.length) {
        throw new Error('Missing value for --json-out');
      }
      opts.jsonOut = path.resolve(argv[++i]);
    } else if (arg.startsWith('--json-out=')) {
      opts.jsonOut = path.resolve(arg.slice('--json-out='.length));
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else {
      throw new Error(`Unknown CLI flag: ${arg}`);
    }
  }

  if (opts.all) {
    opts.tiers = [1, 2, 3, 4];
  }

  return opts;
}

function printHelp() {
  console.log(`Usage: node tests/e2e-quiz-v2/run-e2e.js [options]

Options:
  --tier <1|2|3|4>   Run a specific test tier (repeatable)
  --all              Run Tiers 1-4 sequentially
  --self-check       Validate harness, safety guard, fixtures, and test counts (works pre-M1/M2/M3)
  --list             List all test IDs and counts across Tiers 1-4
  --json-out <path>  Write structured JSON report to <path>
  -h, --help         Show this help message`);
}

function listTests(tiersMap) {
  let grandTotal = 0;
  for (const tierNum of [1, 2, 3, 4]) {
    const list = tiersMap[tierNum];
    grandTotal += list.length;
    console.log(`\n=== Tier ${tierNum} (${list.length} tests) ===`);
    for (const t of list) {
      console.log(`  ${t.id.padEnd(10)} [${String(t.feature).padEnd(8)}] ${t.name}`);
    }
  }
  console.log(`\nTotal: ${grandTotal} tests (T1=${tiersMap[1].length}, T2=${tiersMap[2].length}, T3=${tiersMap[3].length}, T4=${tiersMap[4].length})`);
}

async function runSelfCheck(tiersMap, jsonOut = null) {
  const checks = [];
  let passedCount = 0;
  let failedCount = 0;

  const check = async (name, fn) => {
    const start = Date.now();
    try {
      await fn();
      passedCount++;
      checks.push({ name, status: 'passed', durationMs: Date.now() - start });
      console.log(`  [PASS] ${name}`);
    } catch (err) {
      failedCount++;
      checks.push({ name, status: 'failed', durationMs: Date.now() - start, error: err.message });
      console.error(`  [FAIL] ${name}: ${err.message}`);
      throw err;
    }
  };

  console.log('=== E2E Harness Self-Check ===');

  try {
    await check('Env guard sets all 23 paid/upload keys to empty string (never delete) and blocks dotenv overwrite', async () => {
      assert.ok(PAID_AND_UPLOAD_ENV_KEYS.length >= 22);
      for (const k of PAID_AND_UPLOAD_ENV_KEYS) {
        assert.strictEqual(Object.prototype.hasOwnProperty.call(process.env, k), true, `Missing env key ${k}`);
        assert.strictEqual(process.env[k], '', `Key ${k} must be empty string`);
      }
      const guardedCopy = applyEnvGuard({ ...process.env }, { GEMINI_API_KEY: undefined });
      assert.strictEqual(Object.prototype.hasOwnProperty.call(guardedCopy, 'GEMINI_API_KEY'), true);
      assert.strictEqual(guardedCopy.GEMINI_API_KEY, '', 'Protected key must stay empty string even when extra passes undefined');

      require('dotenv').config({ path: path.join(REPO_ROOT, '.env') });
      for (const k of PAID_AND_UPLOAD_ENV_KEYS) {
        assert.strictEqual(process.env[k], '', `dotenv overwrote empty-string key ${k}`);
      }
    });

    await check('createCredentialPreload neutralizes config/credentials.json and paid fallback methods in child Node process', async () => {
      const ws = createIsolatedWorkspace('e2e-selfcheck-preload-');
      try {
        const preload = createCredentialPreload(ws.root);
        const probe = spawnSync(
          process.execPath,
          [
            '-r', preload,
            '-e',
            `const { CredentialManager } = require(${JSON.stringify(path.join(REPO_ROOT, 'utils', 'credential-manager.js'))});
             const { AIVideoGenerator } = require(${JSON.stringify(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'))});
             (async () => {
               const cm = new CredentialManager();
               await cm.initialize();
               const gen = new AIVideoGenerator({});
               let hordeBlocked = false;
               try { await gen.generateAIHordeImage('test', 'x.png'); } catch (e) { hordeBlocked = /BLOCKED_IN_E2E/.test(e.message); }
               let freeTtsBlocked = false;
               try { await gen.generateFreeTTS('test', 'x.mp3'); } catch (e) { freeTtsBlocked = /BLOCKED_IN_E2E/.test(e.message); }
               console.log(JSON.stringify({
                 creds: Object.keys(cm.credentials || {}),
                 tokens: Object.keys(cm.tokens || {}),
                 aiHordeKey: gen.aiHordeApiKey,
                 freeTtsKey: gen.freeTtsApiKey,
                 hordeBlocked,
                 freeTtsBlocked,
               }));
             })();`,
          ],
          {
            cwd: ws.root,
            env: buildSafeChildEnv(),
            encoding: 'utf8',
            timeout: 180000,
          }
        );
        assert.strictEqual(
          probe.status,
          0,
          `Preload probe failed (status=${probe.status}, err=${probe.error?.message || 'none'}): ${probe.stderr || probe.stdout}`
        );
        const parsed = JSON.parse(probe.stdout.trim().split(/\r?\n/).pop());
        assert.deepStrictEqual(parsed.creds, []);
        assert.deepStrictEqual(parsed.tokens, []);
        assert.strictEqual(parsed.aiHordeKey, '');
        assert.strictEqual(parsed.freeTtsKey, '');
        assert.strictEqual(parsed.hordeBlocked, true);
        assert.strictEqual(parsed.freeTtsBlocked, true);
      } finally {
        ws.cleanup();
      }
    });

    await check('Isolated workspace, vault isolation, PNG inspection, inspectPngCrop, and diff utilities work', async () => {
      const ws = createIsolatedWorkspace('e2e-selfcheck-ws-');
      try {
        const fakeVault = { historyFile: path.join(REPO_ROOT, 'facebook', 'data', 'history.json') };
        const isolatedHist = isolateVault(fakeVault, ws.sub('vault'));
        assert.ok(isolatedHist.startsWith(ws.root));
        assert.ok(fs.existsSync(isolatedHist));

        const bufA = await sharp({
          create: { width: 16, height: 16, channels: 3, background: { r: 10, g: 20, b: 100 } },
        }).png().toBuffer();
        const bufB = await sharp({
          create: { width: 16, height: 16, channels: 3, background: { r: 10, g: 20, b: 100 } },
        }).png().toBuffer();

        const info = await inspectPng(bufA);
        assert.strictEqual(info.width, 16);
        assert.strictEqual(info.height, 16);

        // Verify inspectPngCrop materializes the extracted crop before computing stats
        const whiteRight = await sharp({
          create: { width: 16, height: 16, channels: 3, background: { r: 255, g: 255, b: 255 } },
        }).png().toBuffer();
        const splitBuf = await sharp({
          create: { width: 32, height: 16, channels: 3, background: { r: 0, g: 0, b: 0 } },
        }).composite([{ input: whiteRight, left: 16, top: 0 }]).png().toBuffer();
        const leftStats = await inspectPngCrop(splitBuf, { left: 0, top: 0, width: 16, height: 16 });
        const rightStats = await inspectPngCrop(splitBuf, { left: 16, top: 0, width: 16, height: 16 });
        assert.ok(leftStats.stats.channels[0].mean < 1, 'Left black crop must have mean ~0');
        assert.ok(rightStats.stats.channels[0].mean > 254, 'Right white crop must have mean ~255');

        const diff = await computeMeanAbsDiff(bufA, bufB);
        assert.strictEqual(diff.mae255, 0);
        assert.strictEqual(isAllowedLocalUrl('file:///x.html'), true);
        assert.strictEqual(isAllowedLocalUrl('https://fonts.googleapis.com/css2'), false);
      } finally {
        ws.cleanup();
      }
    });

    await check('Fixtures cover reference item, 4 repo schemas, boundary payloads, and reference images', async () => {
      assert.strictEqual(fixtures.REFERENCE_CANONICAL_ITEM.subject, 'Bhugol');
      assert.strictEqual(fixtures.REFERENCE_CANONICAL_ITEM.answerIndex, 1);
      assert.ok(fixtures.BOUNDARY_LONG_QUESTION_150.question.length >= 140);
      assert.ok(fixtures.BOUNDARY_LONG_EXPLANATION_350.explanation.length >= 320);
      assert.ok(fixtures.BOUNDARY_EXTREME_EXPLANATION_650.explanation.length > 600);
      assert.strictEqual(fixtures.getDailyShorts3QSlice().questions.length, 3);
      assert.strictEqual(fixtures.getRepoFbVaultItems(3).length, 3);
      assert.strictEqual(fixtures.get10QuestionBatch().length, 10);
      assert.ok(fs.existsSync(fixtures.REFERENCE_IMAGES.imageB), 'Missing IMAGE B reference file');
      assert.ok(fs.existsSync(fixtures.REFERENCE_IMAGES.imageC), 'Missing IMAGE C reference file');
    });

    await check('Tier counts and feature coverage meet all thresholds (T1>=60, T2>=60, T3>=16, T4=6)', async () => {
      assert.ok(tiersMap[1].length >= 60, `Tier 1 has ${tiersMap[1].length}, expected >=60`);
      assert.ok(tiersMap[2].length >= 60, `Tier 2 has ${tiersMap[2].length}, expected >=60`);
      assert.ok(tiersMap[3].length >= 16, `Tier 3 has ${tiersMap[3].length}, expected >=16`);
      assert.strictEqual(tiersMap[4].length, 6, `Tier 4 has ${tiersMap[4].length}, expected 6`);

      for (const tierNum of [1, 2]) {
        const counts = {};
        for (const t of tiersMap[tierNum]) {
          counts[t.feature] = (counts[t.feature] || 0) + 1;
        }
        for (let f = 1; f <= 12; f++) {
          const key = `F${f}`;
          assert.ok((counts[key] || 0) >= 5, `Tier ${tierNum} feature ${key} has ${counts[key] || 0} tests (<5)`);
        }
      }

      const ids = new Set();
      for (const tierNum of [1, 2, 3, 4]) {
        for (const t of tiersMap[tierNum]) {
          assert.ok(!ids.has(t.id), `Duplicate test ID: ${t.id}`);
          ids.add(t.id);
          assert.strictEqual(typeof t.fn, 'function', `Test ${t.id} missing fn`);
        }
      }
    });

    return {
      mode: 'self-check',
      passed: passedCount,
      failed: failedCount,
      total: checks.length,
      checks,
    };
  } finally {
    if (jsonOut) {
      const report = {
        mode: 'self-check',
        passed: passedCount,
        failed: failedCount,
        total: checks.length,
        checks,
      };
      fs.mkdirSync(path.dirname(jsonOut), { recursive: true });
      fs.writeFileSync(jsonOut, JSON.stringify(report, null, 2), 'utf8');
    }
  }
}

async function runSelectedTiers(tiersMap, tierNums) {
  const results = [];
  let passed = 0;
  let failed = 0;
  const startedAll = Date.now();

  for (const tierNum of tierNums) {
    const list = tiersMap[tierNum];
    console.log(`\n============================================================`);
    console.log(`Running Tier ${tierNum} (${list.length} tests)`);
    console.log(`============================================================`);

    for (const t of list) {
      const started = Date.now();
      try {
        const details = await t.fn();
        const durationMs = Date.now() - started;
        passed++;
        results.push({
          id: t.id,
          feature: t.feature,
          tier: t.tier,
          name: t.name,
          status: 'passed',
          durationMs,
          ...(details !== undefined ? { details } : {}),
        });
        console.log(`  [PASS] ${t.id} (${durationMs}ms) — ${t.name}`);
      } catch (err) {
        const durationMs = Date.now() - started;
        failed++;
        results.push({
          id: t.id,
          feature: t.feature,
          tier: t.tier,
          name: t.name,
          status: 'failed',
          durationMs,
          error: err && err.stack ? err.stack : String(err),
        });
        console.error(`  [FAIL] ${t.id} (${durationMs}ms) — ${t.name}`);
        console.error(`         ${err && err.message ? err.message : err}`);
      }
    }
  }

  return {
    mode: 'tiers',
    tiers: tierNums,
    total: results.length,
    passed,
    failed,
    durationMs: Date.now() - startedAll,
    results,
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const tiersMap = loadAllTiers();

  if (opts.list) {
    listTests(tiersMap);
    process.exit(0);
  }

  let summary;
  if (opts.selfCheck) {
    summary = await runSelfCheck(tiersMap, opts.jsonOut);
  } else {
    const tiersToRun = opts.tiers.length > 0 ? opts.tiers : [1, 2, 3, 4];
    summary = await runSelectedTiers(tiersMap, tiersToRun);
    if (opts.jsonOut) {
      fs.mkdirSync(path.dirname(opts.jsonOut), { recursive: true });
      fs.writeFileSync(opts.jsonOut, JSON.stringify(summary, null, 2), 'utf8');
    }
  }

  console.log(`\nSummary: ${summary.passed}/${summary.total} passed, ${summary.failed} failed.`);
  process.exit(summary.failed === 0 ? 0 : 1);
}

main().catch((err) => {
  console.error('E2E runner fatal error:', err);
  process.exit(1);
});
