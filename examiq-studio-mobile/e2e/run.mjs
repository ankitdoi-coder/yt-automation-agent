import { TestRunner } from './lib/assert.mjs';
import {
  DEFAULT_PROJECT_ROOT,
  checkWebPrerequisites,
  startExpoWebSession,
} from './lib/web-harness.mjs';
import { getSelfTests } from './self-test/runner-self-test.mjs';
import { getTier1Tests } from './tests/tier1-features.mjs';
import { getTier2Tests } from './tests/tier2-boundaries.mjs';
import { getTier3Tests } from './tests/tier3-combinations.mjs';
import { getTier4Tests } from './tests/tier4-scenarios.mjs';

function parseArgs(argv) {
  const args = {
    selfTest: false,
    unit: false,
    staticAudit: false,
    web: false,
    tier: null,
    all: false,
    json: false,
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--self-test') args.selfTest = true;
    else if (token === '--unit') args.unit = true;
    else if (token === '--static') args.staticAudit = true;
    else if (token === '--web') args.web = true;
    else if (token === '--all') args.all = true;
    else if (token === '--json') args.json = true;
    else if (token === '--tier') {
      const next = argv[i + 1];
      const num = parseInt(next, 10);
      if (![1, 2, 3, 4].includes(num)) {
        throw new Error(`Invalid --tier value: ${next}. Expected 1, 2, 3, or 4.`);
      }
      args.tier = num;
      i++;
    } else if (token.startsWith('--tier=')) {
      const num = parseInt(token.split('=')[1], 10);
      if (![1, 2, 3, 4].includes(num)) {
        throw new Error(`Invalid --tier value: ${token}. Expected 1, 2, 3, or 4.`);
      }
      args.tier = num;
    } else if (token === '--help' || token === '-h') {
      console.log(
        'Usage: node e2e/run.mjs [--self-test] [--unit] [--static] [--web] [--tier <1|2|3|4>] [--all] [--json]'
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI flag: ${token}`);
    }
  }

  if (!args.selfTest && !args.unit && !args.staticAudit && !args.web && args.tier === null && !args.all) {
    args.all = true;
  }

  return args;
}

function selectTests(args) {
  if (args.selfTest) {
    return { label: 'E2E Runner Self-Test', tests: getSelfTests() };
  }

  const allTierTests = [
    ...getTier1Tests(),
    ...getTier2Tests(),
    ...getTier3Tests(),
    ...getTier4Tests(),
  ];

  let selected = allTierTests;

  if (args.tier !== null) {
    selected = selected.filter((t) => t.tier === args.tier);
  }

  if (!args.all && (args.unit || args.staticAudit || args.web)) {
    const allowedKinds = new Set();
    if (args.unit) allowedKinds.add('unit');
    if (args.staticAudit) allowedKinds.add('static');
    if (args.web) allowedKinds.add('web');
    selected = selected.filter((t) => allowedKinds.has(t.kind));
  }

  const labelParts = [];
  if (args.all) labelParts.push('All Tiers (1-4)');
  else {
    if (args.tier !== null) labelParts.push(`Tier ${args.tier}`);
    if (args.unit) labelParts.push('Unit/Contract');
    if (args.staticAudit) labelParts.push('Static Audit');
    if (args.web) labelParts.push('Web Playwright');
  }

  return { label: labelParts.join(' + ') || 'E2E Suite', tests: selected };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const runner = new TestRunner({ json: args.json });
  const { label, tests } = selectTests(args);

  if (!args.json) {
    console.log(`Running ${label} (${tests.length} tests)...`);
  }

  let webSession = null;
  let webCtx = null;
  const needsWeb = tests.some((t) => t.kind === 'web');

  try {
    if (needsWeb) {
      if (process.env.E2E_WEB_URL) {
        webSession = await startExpoWebSession(DEFAULT_PROJECT_ROOT);
        webCtx = webSession;
      } else {
        const prereq = checkWebPrerequisites(DEFAULT_PROJECT_ROOT);
        if (!prereq.ok) {
          webCtx = { prereqError: prereq.message };
          if (!args.json) {
            console.warn(`[WARN] ${prereq.message}`);
          }
        } else {
          try {
            webSession = await startExpoWebSession(DEFAULT_PROJECT_ROOT);
            webCtx = webSession;
          } catch (err) {
            webCtx = { prereqError: `Expo Web startup failed: ${err.message}` };
            if (!args.json) {
              console.warn(`[WARN] ${webCtx.prereqError}`);
            }
          }
        }
      }
    }

    const tiersPresent = [...new Set(tests.map((t) => t.tier))].sort((a, b) => a - b);
    for (const tierNum of tiersPresent) {
      const tierTests = tests.filter((t) => t.tier === tierNum);
      if (!args.json && tierNum > 0) {
        console.log(`\n--- Tier ${tierNum} (${tierTests.length} tests) ---`);
      }
      await runner.runTests(tierTests, webCtx || {});
    }
  } finally {
    if (webSession) {
      await webSession.close();
    }
  }

  const summary = runner.printSummary(label);
  process.exitCode = summary.success ? 0 : 1;
}

main().catch((err) => {
  console.error('Fatal runner error:', err);
  process.exitCode = 1;
});
