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
  createCredentialPreload,
  createIsolatedWorkspace,
  isolateVault,
  isolateVideoMaker,
  isolateImageGenerator,
  snapshotPathState,
  assertPathUnchanged,
  probeMedia,
  measureVideoAudio,
  inspectPng,
  inspectPngCrop,
  computeMeanAbsDiff,
  verifyZeroExternalNetwork,
} = require('../lib/env-guard');

installPaidApiNetworkGuard();

const {
  REFERENCE_IMAGES,
  REFERENCE_CANONICAL_ITEM,
  SCHEMA_YT_SCRIPT_QUIZ,
  SCHEMA_FB_CONTENT_VAULT,
  clone,
  getDailyShorts3QSlice,
  getRepoFbVaultItems,
  get10QuestionBatch,
} = require('../lib/fixtures');

function qrPath(...parts) {
  return path.join(REPO_ROOT, 'quiz-renderer', ...parts);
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
  // T4-W1: Full YouTube Short MP4 via scripts/build-daily-short.js
  // =========================================================================
  {
    id: 'T4-W1',
    feature: 'F1,F2,F3,F4,F5,F6,F7,F8,F10',
    tier: 4,
    name: 'Workload 1: YouTube Short MP4 via scripts/build-daily-short.js (3-Q isolated, tech_qa.json + independent ffmpeg/frame checks)',
    async fn() {
      const ws = createIsolatedWorkspace('t4-w1-yt-short-');
      const e2eDate = '2099-01-01';
      try {
        const quizSlice = getDailyShorts3QSlice();
        ws.writeJson(path.join('runs', e2eDate, 'quiz.json'), quizSlice);

        const preloadPath = createCredentialPreload(ws.sub('preload'));
        const scriptPath = path.join(REPO_ROOT, 'scripts', 'build-daily-short.js');

        const res = spawnSync(
          process.execPath,
          ['-r', preloadPath, scriptPath, e2eDate],
          {
            cwd: ws.root,
            env: buildSafeChildEnv({ QUIZ_TEMPLATE: 'v2' }),
            encoding: 'utf8',
            timeout: 360000,
          }
        );

        assert.strictEqual(
          res.status,
          0,
          `build-daily-short.js failed (code=${res.status}):\nSTDOUT:\n${res.stdout}\nSTDERR:\n${res.stderr}`
        );

        const runDir = path.join(ws.root, 'runs', e2eDate);
        const techQaPath = path.join(runDir, 'tech_qa.json');
        const metadataPath = path.join(runDir, 'metadata.json');
        const videoPath = path.join(runDir, 'video.mp4');

        assert.ok(fs.existsSync(techQaPath), 'tech_qa.json must be generated in isolated runDir');
        assert.ok(fs.existsSync(metadataPath), 'metadata.json must be generated in isolated runDir');
        assert.ok(fs.existsSync(videoPath), 'video.mp4 must be generated in isolated runDir');

        const techQa = JSON.parse(fs.readFileSync(techQaPath, 'utf8'));
        assert.strictEqual(techQa.qa_passed, true, `tech_qa.qa_passed must be true, got: ${JSON.stringify(techQa)}`);
        for (const gateKey of [
          'resolution_1080x1920',
          'vertical_format',
          'duration_valid',
          'silence_gap_under_1_2s',
          'loudness_near_14_lufs',
          'audio_present',
        ]) {
          assert.strictEqual(techQa.gates?.[gateKey], true, `QA gate "${gateKey}" failed: ${JSON.stringify(techQa.gates)}`);
        }

        const framePaths = [];
        for (let i = 1; i <= 5; i++) {
          const framePath = path.join(runDir, `qa_frame_${i}.png`);
          assert.ok(fs.existsSync(framePath), `Missing ${framePath}`);
          const frameInfo = await inspectPng(framePath);
          assert.strictEqual(frameInfo.width, 1080);
          assert.strictEqual(frameInfo.height, 1920);
          assert.ok(
            frameInfo.stats.channels[0].stdev > 10,
            `qa_frame_${i}.png must have non-trivial visual variance (stdev=${frameInfo.stats.channels[0].stdev.toFixed(1)})`
          );
          framePaths.push(framePath);
        }

        // Independently verify frames differ across the video (not identical frozen/blank frames)
        let maxFrameDiff = 0;
        let distinctPairCount = 0;
        for (let i = 0; i < framePaths.length - 1; i++) {
          const d = await computeMeanAbsDiff(framePaths[i], framePaths[i + 1]);
          if (d.mae255 > 0.5) distinctPairCount++;
          if (d.mae255 > maxFrameDiff) maxFrameDiff = d.mae255;
        }
        const spanDiff13 = await computeMeanAbsDiff(framePaths[0], framePaths[2]);
        const spanDiff35 = await computeMeanAbsDiff(framePaths[2], framePaths[4]);
        assert.ok(
          maxFrameDiff > 0.5 && distinctPairCount >= 2 && (spanDiff13.mae255 > 0.5 || spanDiff35.mae255 > 0.5),
          `QA frames must differ across video timeline (distinctPairs=${distinctPairCount}, maxMae=${maxFrameDiff.toFixed(2)})`
        );

        const media = await probeMedia(videoPath);
        assert.strictEqual(media.hasVideo, true, 'video.mp4 must contain video stream');
        assert.strictEqual(media.hasAudio, true, 'video.mp4 must contain audio stream');
        assert.strictEqual(media.width, 1080);
        assert.strictEqual(media.height, 1920);
        assert.ok(media.duration >= 15, `Expected duration >= 15s, got ${media.duration}s`);

        // Independently run ffmpeg ebur128 + silencedetect rather than trusting tech_qa.json alone
        const audioMetrics = await measureVideoAudio(videoPath);
        assert.ok(Number.isFinite(audioMetrics.lufs), 'Independent ffmpeg ebur128 must measure finite LUFS');
        assert.ok(
          audioMetrics.lufs >= -19 && audioMetrics.lufs <= -10,
          `Independent ffmpeg loudness ${audioMetrics.lufs} LUFS outside [-19, -10]`
        );
        assert.ok(
          audioMetrics.maxSilence < 1.2,
          `Independent ffmpeg detected excessive silence gap ${audioMetrics.maxSilence}s (>= 1.2s)`
        );

        const metadata = JSON.parse(fs.readFileSync(metadataPath, 'utf8'));
        assert.ok(metadata.title && metadata.description && Array.isArray(metadata.tags));

        return {
          durationSec: Number(media.duration.toFixed(2)),
          lufs: audioMetrics.lufs,
          maxSilenceSec: audioMetrics.maxSilence,
        };
      } finally {
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // T4-W2: FB/IG Reel MP4 via createMultiQuestionReel + runFacebookReelsAutomation
  // =========================================================================
  {
    id: 'T4-W2',
    feature: 'F1,F2,F3,F4,F5,F6,F7,F8,F11',
    tier: 4,
    name: 'Workload 2: FB/IG Reel MP4 (createMultiQuestionReel + fb-runner export mode, isolated history & output)',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2', FB_DELIVERY_MODE: 'export' });
      const repoHistoryPath = path.join(REPO_ROOT, 'facebook', 'data', 'history.json');
      const repoFbOutputDir = path.join(REPO_ROOT, 'facebook', 'output');
      const historyBefore = snapshotPathState(repoHistoryPath);
      const fbOutputBefore = snapshotPathState(repoFbOutputDir);

      const ws = createIsolatedWorkspace('t4-w2-fb-reel-');
      try {
        const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
        const { ContentVault } = require(path.join(REPO_ROOT, 'facebook', 'content-vault.js'));
        const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
        const { runFacebookReelsAutomation } = require(path.join(REPO_ROOT, 'facebook', 'fb-runner.js'));

        // Part A: Direct 3-question createMultiQuestionReel
        const maker1 = new FacebookVideoMaker();
        isolateVideoMaker(maker1, ws.sub('maker1'));
        const items = getRepoFbVaultItems(3);
        const multiMp4 = await maker1.createMultiQuestionReel(items, { partNum: 1, quizTemplate: 'v2' });
        assert.ok(multiMp4.startsWith(ws.root), `Multi reel MP4 escaped isolation: ${multiMp4}`);
        const multiProbe = await probeMedia(multiMp4);
        assert.strictEqual(multiProbe.hasVideo, true);
        assert.strictEqual(multiProbe.hasAudio, true);
        assert.strictEqual(multiProbe.width, 1080);
        assert.strictEqual(multiProbe.height, 1920);
        assert.ok(multiProbe.duration > 5, `Expected multi reel duration > 5s, got ${multiProbe.duration}`);

        // Part B: runFacebookReelsAutomation export-only with isolated vault, maker, imgGen, exportDir
        const vault = new ContentVault();
        const isolatedHistory = isolateVault(vault, ws.sub('vault'));
        const maker2 = new FacebookVideoMaker();
        isolateVideoMaker(maker2, ws.sub('maker2'));
        const imgGen = new AIQuizImageGenerator();
        isolateImageGenerator(imgGen, ws.sub('imggen'));
        const exportDir = ws.sub('export_ready');

        const autoRes = await runFacebookReelsAutomation({
          args: ['--export-only', '--skip-photo', '--count', '1', '--questions-per-reel', '2'],
          count: 1,
          questionsPerReel: 2,
          deliveryMode: 'export',
          isPhotoOnly: false,
          skipPhoto: true,
          exportDir,
          sendTelegram: false,
          vault,
          videoMaker: maker2,
          photoGenerator: imgGen,
        });

        assert.ok(autoRes && typeof autoRes === 'object', 'fb-runner must return a summary object');
        assert.strictEqual(autoRes.deliveryMode, 'export', `Expected deliveryMode="export", got ${autoRes.deliveryMode}`);
        assert.ok(
          Array.isArray(autoRes.results) && autoRes.results.length >= 1,
          'fb-runner must return >=1 result in autoRes.results'
        );
        assert.ok(fs.existsSync(isolatedHistory), 'Isolated history.json must exist');
        const exportFiles = fs.readdirSync(exportDir).filter(f => /\.mp4$/i.test(f));
        assert.ok(exportFiles.length >= 1, `Expected exported MP4 in ${exportDir}`);
        const exportProbe = await probeMedia(path.join(exportDir, exportFiles[0]));
        assert.strictEqual(exportProbe.width, 1080);
        assert.strictEqual(exportProbe.height, 1920);
        assert.strictEqual(exportProbe.hasAudio, true);

        assertPathUnchanged(repoHistoryPath, historyBefore, 'facebook/data/history.json');
        assertPathUnchanged(repoFbOutputDir, fbOutputBefore, 'facebook/output/');

        return {
          multiReelDurationSec: Number(multiProbe.duration.toFixed(2)),
          exportDurationSec: Number(exportProbe.duration.toFixed(2)),
        };
      } finally {
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // T4-W3: FB/IG Feed Photo Post Q+A PNGs via AIQuizImageGenerator
  // =========================================================================
  {
    id: 'T4-W3',
    feature: 'F1,F2,F3,F4,F5,F6,F8,F12',
    tier: 4,
    name: 'Workload 3: FB/IG Feed Photo Post Q+A PNGs (feed-1x1 1080x1080 & feed-4x5 1080x1350)',
    async fn() {
      applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
      installPaidApiNetworkGuard();
      const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
      const ws = createIsolatedWorkspace('t4-w3-fb-feed-');
      try {
        const imgGen = new AIQuizImageGenerator();
        const item = clone(SCHEMA_FB_CONTENT_VAULT);

        const out1x1 = isolateImageGenerator(imgGen, ws.sub('feed-1x1')).outputDir;
        const res1x1 = await imgGen.createQuizImage(item, {
          profile: 'feed-1x1',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs1x1 = collectPngPathsFromResult(res1x1, out1x1);
        assert.ok(pngs1x1.length >= 2, `Expected Q+A PNG pair for feed-1x1, got ${pngs1x1.length}`);
        for (const p of pngs1x1) {
          const info = await inspectPng(p);
          assert.strictEqual(info.width, 1080);
          assert.strictEqual(info.height, 1080);
          assert.ok(info.stats.channels[0].stdev > 5, 'feed-1x1 PNG must not be blank');
        }
        const diff1x1 = await computeMeanAbsDiff(pngs1x1[0], pngs1x1[1]);
        assert.ok(
          diff1x1.mae255 > 5.0,
          `feed-1x1 Question and Answer PNGs must visibly differ (mae=${diff1x1.mae255.toFixed(2)})`
        );

        const out4x5 = isolateImageGenerator(imgGen, ws.sub('feed-4x5')).outputDir;
        const res4x5 = await imgGen.createQuizImage(item, {
          profile: 'feed-4x5',
          useAiBackground: false,
          quizTemplate: 'v2',
        });
        const pngs4x5 = collectPngPathsFromResult(res4x5, out4x5);
        assert.ok(pngs4x5.length >= 2, `Expected Q+A PNG pair for feed-4x5, got ${pngs4x5.length}`);
        for (const p of pngs4x5) {
          const info = await inspectPng(p);
          assert.strictEqual(info.width, 1080);
          assert.strictEqual(info.height, 1350);
          assert.ok(info.stats.channels[0].stdev > 5, 'feed-4x5 PNG must not be blank');
        }
        const diff4x5 = await computeMeanAbsDiff(pngs4x5[0], pngs4x5[1]);
        assert.ok(
          diff4x5.mae255 > 5.0,
          `feed-4x5 Question and Answer PNGs must visibly differ (mae=${diff4x5.mae255.toFixed(2)})`
        );

        return { pngs1x1: pngs1x1.length, pngs4x5: pngs4x5.length };
      } finally {
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // T4-W4: 10-question (20-slide) batch performance (<1.5s/slide, 1 browser, 0 network)
  // =========================================================================
  {
    id: 'T4-W4',
    feature: 'F1,F2,F3,F6,F7,F8',
    tier: 4,
    name: 'Workload 4: 10-question (20-slide) batch render (<1.5s/slide, single browser, zero network)',
    async fn() {
      const { launchQuizBrowser, renderQuizBatch } = require(qrPath('index.js'));
      const batch = get10QuestionBatch();
      assert.strictEqual(batch.length, 10);

      const browser = await launchQuizBrowser();
      try {
        const started = Date.now();
        const { result: slides, externalRequests, pageCount, launchCount } = await verifyZeroExternalNetwork(
          () => renderQuizBatch(batch, { browser, profile: 'shorts-9x16' }),
          { browser }
        );
        const elapsedMs = Date.now() - started;
        const avgPerSlideMs = elapsedMs / 20;

        assert.strictEqual(externalRequests.length, 0, 'Batch render must perform 0 external network requests');
        assert.strictEqual(launchCount, 0, `renderQuizBatch must reuse caller browser (0 new launches, got ${launchCount})`);
        assert.ok(pageCount >= 20, `Expected >=20 pages opened for 20-slide batch, got ${pageCount}`);
        assert.strictEqual(slides.length, 10, '10-question batch must return 10 Q+A slide pairs');

        for (let i = 0; i < slides.length; i++) {
          const pair = slides[i];
          const q = await inspectPng(pair.questionPng);
          const a = await inspectPng(pair.answerPng);
          assert.strictEqual(q.width, 1080);
          assert.strictEqual(q.height, 1920);
          assert.strictEqual(a.width, 1080);
          assert.strictEqual(a.height, 1920);
          const qaDiff = await computeMeanAbsDiff(pair.questionPng, pair.answerPng);
          assert.ok(qaDiff.mae255 > 5.0, `Batch item ${i + 1} Q and A must visibly differ (mae=${qaDiff.mae255.toFixed(2)})`);
          if (i + 1 < slides.length) {
            const nextDiff = await computeMeanAbsDiff(pair.questionPng, slides[i + 1].questionPng);
            assert.ok(
              nextDiff.mae255 > 1.0,
              `Batch slides ${i + 1} and ${i + 2} must be visually distinct (mae=${nextDiff.mae255.toFixed(2)})`
            );
          }
        }

        assert.ok(
          avgPerSlideMs < 1500,
          `Batch average ${avgPerSlideMs.toFixed(1)}ms/slide exceeded 1500ms budget (total ${elapsedMs}ms for 20 slides)`
        );

        return {
          totalMs: elapsedMs,
          avgMsPerSlide: Number(avgPerSlideMs.toFixed(1)),
          pageCount,
          launchCount,
        };
      } finally {
        await browser.close().catch(() => {});
      }
    },
  },

  // =========================================================================
  // T4-W5: QUIZ_TEMPLATE=legacy regression check across pipelines + build-quiz-pipeline.js
  // =========================================================================
  {
    id: 'T4-W5',
    feature: 'F10,F11,F12',
    tier: 4,
    name: 'Workload 5: QUIZ_TEMPLATE=legacy regression (build-quiz-pipeline.js isolated + YT + FB Maker + FB ImageGen)',
    async fn() {
      // 1. Verify *.legacy.js files exist
      const legacyFiles = [
        path.join(REPO_ROOT, 'utils', 'ai-video-generator.legacy.js'),
        path.join(REPO_ROOT, 'build-quiz-pipeline.legacy.js'),
        path.join(REPO_ROOT, 'facebook', 'video-maker.legacy.js'),
        path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.legacy.js'),
      ];
      for (const f of legacyFiles) {
        assert.ok(fs.existsSync(f), `Missing legacy fallback file: ${f}`);
      }

      const repoFramesDir = path.join(REPO_ROOT, 'frames');
      const repoClipsDir = path.join(REPO_ROOT, 'clips');
      const repoFinalMp4 = path.join(REPO_ROOT, 'final.mp4');
      const framesBefore = snapshotPathState(repoFramesDir);
      const clipsBefore = snapshotPathState(repoClipsDir);
      const finalBefore = snapshotPathState(repoFinalMp4);

      const ws = createIsolatedWorkspace('t4-w5-legacy-');
      try {
        // 2. Run build-quiz-pipeline.js in isolated junctioned temp dir with QUIZ_TEMPLATE=legacy
        const pipeDir = ws.sub('pipeline');
        fs.copyFileSync(path.join(REPO_ROOT, 'build-quiz-pipeline.js'), path.join(pipeDir, 'build-quiz-pipeline.js'));
        fs.copyFileSync(path.join(REPO_ROOT, 'build-quiz-pipeline.legacy.js'), path.join(pipeDir, 'build-quiz-pipeline.legacy.js'));
        fs.copyFileSync(path.join(REPO_ROOT, 'quiz-card.html'), path.join(pipeDir, 'quiz-card.html'));
        const repoQuestions = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'questions.json'), 'utf8'));
        fs.writeFileSync(path.join(pipeDir, 'questions.json'), JSON.stringify(repoQuestions.slice(0, 1), null, 2), 'utf8');
        ws.createJunctions(['node_modules', 'quiz-renderer', 'utils'], 'pipeline');

        const preloadPath = createCredentialPreload(ws.sub('preload'));
        const pipeRes = spawnSync(process.execPath, ['-r', preloadPath, 'build-quiz-pipeline.js', 'questions.json'], {
          cwd: pipeDir,
          env: buildSafeChildEnv({ QUIZ_TEMPLATE: 'legacy' }),
          encoding: 'utf8',
          timeout: 120000,
        });
        assert.strictEqual(
          pipeRes.status,
          0,
          `Isolated build-quiz-pipeline.js (legacy) failed:\n${pipeRes.stdout}\n${pipeRes.stderr}`
        );
        const finalMp4 = path.join(pipeDir, 'final.mp4');
        assert.ok(fs.existsSync(finalMp4), 'Isolated final.mp4 must exist');
        const pipeProbe = await probeMedia(finalMp4);
        assert.strictEqual(pipeProbe.width, 1080);
        assert.strictEqual(pipeProbe.height, 1920);
        assert.strictEqual(pipeProbe.hasAudio, true);

        // 3. FacebookVideoMaker legacy fallback
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'legacy' });
        const { FacebookVideoMaker } = require(path.join(REPO_ROOT, 'facebook', 'video-maker.js'));
        const maker = new FacebookVideoMaker();
        isolateVideoMaker(maker, ws.sub('fb-maker'));
        const fbMp4 = await maker.createReel(clone(SCHEMA_FB_CONTENT_VAULT), { index: 1, quizTemplate: 'legacy' });
        const fbProbe = await probeMedia(fbMp4);
        assert.strictEqual(fbProbe.width, 1080);
        assert.strictEqual(fbProbe.height, 1920);
        assert.strictEqual(fbProbe.hasAudio, true);

        // 4. AIVideoGenerator legacy fallback
        const { AIVideoGenerator } = require(path.join(REPO_ROOT, 'utils', 'ai-video-generator.js'));
        const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));
        const wavPath = ws.filePath('yt/silent.wav');
        await ffmpegUtil.runFFmpeg([
          '-y', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=mono:d=3.0',
          '-t', '3.0', '-c:a', 'pcm_s16le', wavPath,
        ]);
        const gen = new AIVideoGenerator({});
        const ytMp4 = ws.filePath('yt/legacy_short.mp4');
        await gen.generateSlideshowVideo(clone(SCHEMA_YT_SCRIPT_QUIZ), [], wavPath, ytMp4, {
          isShort: true,
          quizTemplate: 'legacy',
        });
        const ytProbe = await probeMedia(ytMp4);
        assert.strictEqual(ytProbe.width, 1080);
        assert.strictEqual(ytProbe.height, 1920);
        assert.strictEqual(ytProbe.hasAudio, true);

        // 5. AIQuizImageGenerator legacy fallback (F12) safely without hitting aiHorde
        installPaidApiNetworkGuard();
        const { AIQuizImageGenerator } = require(path.join(REPO_ROOT, 'facebook', 'ai-quiz-image-generator.js'));
        const imgGen = new AIQuizImageGenerator();
        const { outputDir: fbImgOut } = isolateImageGenerator(imgGen, ws.sub('fb-imggen'));
        const fbImgRes = await imgGen.createQuizImage(clone(SCHEMA_FB_CONTENT_VAULT), { quizTemplate: 'legacy' });
        const fbImgPngs = collectPngPathsFromResult(fbImgRes, fbImgOut);
        assert.ok(fbImgPngs.length >= 1, 'AIQuizImageGenerator legacy mode must produce PNG in isolated outputDir');
        const fbImgInfo = await inspectPng(fbImgPngs[0]);
        assert.strictEqual(fbImgInfo.width, 1080);
        assert.strictEqual(fbImgInfo.height, 1080);

        assertPathUnchanged(repoFramesDir, framesBefore, 'repo root frames/');
        assertPathUnchanged(repoClipsDir, clipsBefore, 'repo root clips/');
        assertPathUnchanged(repoFinalMp4, finalBefore, 'repo root final.mp4');

        return {
          pipelineDurationSec: Number(pipeProbe.duration.toFixed(2)),
          fbDurationSec: Number(fbProbe.duration.toFixed(2)),
          ytDurationSec: Number(ytProbe.duration.toFixed(2)),
          fbLegacyPngs: fbImgPngs.length,
        };
      } finally {
        applyEnvGuard(process.env, { QUIZ_TEMPLATE: 'v2' });
        ws.cleanup();
      }
    },
  },

  // =========================================================================
  // T4-W6: Visual-diff verification + sharp comparison vs IMAGE B & IMAGE C
  // =========================================================================
  {
    id: 'T4-W6',
    feature: 'F2,F3,F4,F5,F9',
    tier: 4,
    name: 'Workload 6: visual-diff.js outputs + sharp color/layout landmark parity vs IMAGE B & IMAGE C',
    async fn() {
      const vdScript = qrPath('tests', 'visual-diff.js');
      const res = spawnSync(process.execPath, [vdScript], {
        cwd: REPO_ROOT,
        env: buildSafeChildEnv(),
        encoding: 'utf8',
        timeout: 180000,
      });
      assert.strictEqual(res.status, 0, `visual-diff.js failed: ${res.stderr || res.stdout}`);

      const outDir = qrPath('tests', 'out');
      const outFiles = fs.readdirSync(outDir).filter(f => /\.png$/i.test(f));
      assert.ok(outFiles.length >= 4, `Expected >=4 PNGs in quiz-renderer/tests/out/, found: ${outFiles.join(', ')}`);
      for (const requiredFile of [
        'question-side-by-side.png',
        'answer-side-by-side.png',
        'question-diff.png',
        'answer-diff.png',
        'question-overlay-50.png',
        'answer-overlay-50.png',
      ]) {
        assert.ok(outFiles.includes(requiredFile), `Missing expected comparison PNG in tests/out/: ${requiredFile}`);
      }
      for (const f of outFiles) {
        const info = await inspectPng(path.join(outDir, f));
        assert.ok(info.stats.channels[0].stdev > 5, `${f} must have non-empty image data`);
        if (/^profile-feed-1x1-.*\.png$/i.test(f)) {
          assert.strictEqual(info.width, 1080, `${f} width must be 1080`);
          assert.strictEqual(info.height, 1080, `${f} height must be 1080`);
        } else if (/^profile-feed-4x5-.*\.png$/i.test(f)) {
          assert.strictEqual(info.width, 1080, `${f} width must be 1080`);
          assert.strictEqual(info.height, 1350, `${f} height must be 1350`);
        } else if (/^(rendered-.*|.*-diff|.*-overlay[^/\\]*)\.png$/i.test(f)) {
          assert.strictEqual(info.width, 1080, `${f} width must be 1080`);
          assert.strictEqual(info.height, 1920, `${f} height must be 1920`);
        } else if (/-side-by-side\.png$/i.test(f)) {
          assert.ok(info.width >= 2160, `${f} width ${info.width} must be >= 2160`);
          assert.strictEqual(info.height, 1920, `${f} height must be 1920`);
        } else if (/-preview\.png$/i.test(f)) {
          assert.ok(info.width >= 400 && info.height >= 400, `${f} preview dims invalid: ${info.width}x${info.height}`);
        } else {
          assert.ok(info.width >= 1080, `${f} width ${info.width} must be >= 1080`);
          assert.ok(info.height >= 1080, `${f} height ${info.height} must be >= 1080`);
        }
      }

      // Render fresh IMAGE B & C slides and verify layout & color landmarks vs resized reference images
      const { renderQuizSlides } = require(qrPath('index.js'));
      const rendered = await renderQuizSlides(clone(REFERENCE_CANONICAL_ITEM), { profile: 'shorts-9x16' });

      const overallDiffB = await computeMeanAbsDiff(rendered.questionPng, REFERENCE_IMAGES.imageB);
      const overallDiffC = await computeMeanAbsDiff(rendered.answerPng, REFERENCE_IMAGES.imageC);
      assert.ok(overallDiffB.maeNorm < 0.30, `IMAGE B overall MAE too high: ${overallDiffB.maeNorm.toFixed(3)}`);
      assert.ok(overallDiffC.maeNorm < 0.30, `IMAGE C overall MAE too high: ${overallDiffC.maeNorm.toFixed(3)}`);

      // Landmark 1: Deep blue top-right sky/globe zone (unoccluded by topic brush or Part badge)
      const topBlue = await inspectPngCrop(rendered.questionPng, { left: 950, top: 0, width: 130, height: 80 });
      assert.ok(
        topBlue.stats.channels[2].mean > topBlue.stats.channels[0].mean,
        `Top header background must be deep blue (B=${topBlue.stats.channels[2].mean.toFixed(1)} > R=${topBlue.stats.channels[0].mean.toFixed(1)})`
      );

      // Landmark 2: Footer dark navy margin band at bottom (calibrated against IMAGE C: lum=58.2, B=79.6 > R=40.9)
      const footerNavy = await inspectPngCrop(rendered.answerPng, { left: 0, top: 1865, width: 1080, height: 45 });
      const footerNavyLum = (footerNavy.stats.channels[0].mean + footerNavy.stats.channels[1].mean + footerNavy.stats.channels[2].mean) / 3;
      assert.ok(
        footerNavyLum < 85 && footerNavy.stats.channels[2].mean > footerNavy.stats.channels[0].mean,
        `Footer bottom navy margin must be dark blue (lum=${footerNavyLum.toFixed(1)}, B=${footerNavy.stats.channels[2].mean.toFixed(1)}, R=${footerNavy.stats.channels[0].mean.toFixed(1)})`
      );

      // Landmark 3: Full footer bar with gold/white ExamIQ Bharat branding (calibrated against IMAGE C: lum=89.2, stdev=98.3)
      const footerBar = await inspectPngCrop(rendered.answerPng, { left: 100, top: 1760, width: 880, height: 140 });
      const footerLum = (footerBar.stats.channels[0].mean + footerBar.stats.channels[1].mean + footerBar.stats.channels[2].mean) / 3;
      assert.ok(
        footerLum < 115 && footerBar.stats.channels[0].stdev > 25,
        `Footer bar must be dark with contrasting branding (lum=${footerLum.toFixed(1)}, stdev=${footerBar.stats.channels[0].stdev.toFixed(1)})`
      );

      return {
        outFilesCount: outFiles.length,
        maeNormB: Number(overallDiffB.maeNorm.toFixed(4)),
        maeNormC: Number(overallDiffC.maeNorm.toFixed(4)),
      };
    },
  },
];

module.exports = tests;
