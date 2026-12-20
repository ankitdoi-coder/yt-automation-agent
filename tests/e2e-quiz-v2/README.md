# Opaque-Box 4-Tier E2E Test Suite (`tests/e2e-quiz-v2/`)

Independent, requirement-driven E2E verification suite for the unified HTML+Playwright quiz slide renderer (`quiz-renderer/`) and its YouTube / Facebook / Instagram pipeline integrations (`QUIZ_TEMPLATE=v2|legacy`).

## Safety & Isolation Guarantees
- **Zero paid API calls / zero live uploads:** `lib/env-guard.js` sets all 23 paid/social/upload env vars (`ELEVENLABS_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY`, `FB_PAGE_ACCESS_TOKEN`, `ZERNIO_API_KEY`, `TELEGRAM_BOT_TOKEN`, etc.) to empty string `''` (never `delete`, so `dotenv.config()` cannot re-populate them from `.env`).
- **Credentials isolation:** Subprocesses (`scripts/build-daily-short.js`) receive a `--require` preload (`createCredentialPreload`) stubbing `CredentialManager.prototype.loadCredentials` & `loadTokens` to `{}` so `config/credentials.json` is neutralized without modifying repository files.
- **Filesystem isolation:** All generated PNGs, MP4s, `tech_qa.json`, `metadata.json`, `history.json`, and `build-quiz-pipeline.js` junctioned runs execute strictly inside `os.tmpdir()` and clean up in `finally` blocks.

## Structure
- `run-e2e.js` — CLI runner (`--tier 1..4`, `--all`, `--self-check`, `--list`, `--json-out <path>`)
- `lib/env-guard.js` — Paid-key guard, preload generator, temp workspace & junction manager, `ffprobe` / `sharp` inspection, Playwright network monitor
- `lib/fixtures.js` — Exact IMAGE B / IMAGE C reference item, 4 repo schemas, boundary fixtures (~150-char Q, ~350-char & >600-char explanation, Hindi conjuncts `क्ष`/`त्र`/`ज्ञ`/`ंँ`, XSS/HTML payload, invalid `answerIndex`, 10-Q batch)
- `tiers/tier1-features.js` — 60 primary feature tests (5 per feature across F1–F12)
- `tiers/tier2-boundaries.js` — 60 boundary & corner-case tests (5 per feature across F1–F12)
- `tiers/tier3-pairwise.js` — 18 pairwise cross-feature combination tests (`profile × schema × showCtaButtons × useAiBackground × QUIZ_TEMPLATE`)
- `tiers/tier4-workloads.js` — 6 real-world E2E workloads (`T4-W1` YouTube Short MP4, `T4-W2` FB/IG Reel MP4 + export mode, `T4-W3` FB/IG Feed photo Q+A PNGs, `T4-W4` 10-Q/20-slide `<1.5s/slide` batch perf, `T4-W5` `QUIZ_TEMPLATE=legacy` regression, `T4-W6` visual-diff parity check)

## Commands
```bash
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --list
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --self-check
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --tier 1
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --tier 2
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --tier 3
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --tier 4
"C:\Program Files\nodejs\node.exe" tests/e2e-quiz-v2/run-e2e.js --all --json-out reports/e2e-quiz-v2.json
```

## Windows Node Binary Note
- Invoke `run-e2e.js` with the system Node binary (`"C:\Program Files\nodejs\node.exe"`, v26.x) rather than an IDE-bundled Node shim (e.g. Antigravity's `bin/node.exe` v22.13.1, which can stall on `spawnSync` subprocess checks).
- Every child-process spawn inside the suite uses `process.execPath`, so launching `run-e2e.js` with system Node propagates cleanly to all subprocess checks.
