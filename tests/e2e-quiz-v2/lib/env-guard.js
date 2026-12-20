'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');
const { promisify } = require('util');
const sharp = require('sharp');

const execFileAsync = promisify(execFile);

const REPO_ROOT = path.resolve(__dirname, '..', '..', '..');

const PAID_AND_UPLOAD_ENV_KEYS = Object.freeze([
  'ELEVENLABS_API_KEY',
  'ELEVENLABS_API_KEYS',
  'GEMINI_API_KEY',
  'GEMINI_API_KEYS',
  'OPENAI_API_KEY',
  'AZURE_SPEECH_KEY',
  'AZURE_SPEECH_REGION',
  'POLLINATIONS_API_KEY',
  'REPLICATE_API_TOKEN',
  'REPLICATE_API_KEY',
  'HF_TOKEN',
  'HUGGINGFACE_API_KEY',
  'OPENROUTER_API_KEY',
  'AI_HORDE_API_KEY',
  'AI_HORDE_SHARED_KEY',
  'FREETTS_API_KEY',
  'FB_PAGE_ID',
  'FB_PAGE_ACCESS_TOKEN',
  'FB_APP_ID',
  'FB_APP_SECRET',
  'ZERNIO_API_KEY',
  'TELEGRAM_BOT_TOKEN',
  'TELEGRAM_CHAT_ID',
]);

const PROTECTED_ENV_KEY_SET = new Set(PAID_AND_UPLOAD_ENV_KEYS);

const BLOCKED_EXTERNAL_API_HOSTS = Object.freeze([
  'stablehorde.net',
  'freetts.org',
  'api.elevenlabs.io',
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.replicate.com',
  'gen.pollinations.ai',
  'image.pollinations.ai',
  'api.zernio.com',
  'zernio.com',
  'graph.facebook.com',
  'rupload.facebook.com',
  'graph-video.facebook.com',
  'api.telegram.org',
  'router.huggingface.co',
  'openrouter.ai',
]);

/**
 * Sets every paid/social/upload env key to '' (NEVER delete),
 * so dotenv.config() sees Object.hasOwnProperty === true and refuses to overwrite from .env.
 */
function applyEnvGuard(targetEnv = process.env, extra = {}) {
  for (const key of PAID_AND_UPLOAD_ENV_KEYS) {
    targetEnv[key] = '';
  }
  for (const [k, v] of Object.entries(extra)) {
    const upperKey = String(k).toUpperCase();
    const isProtected = PROTECTED_ENV_KEY_SET.has(upperKey);
    if (v === undefined) {
      if (isProtected) {
        targetEnv[upperKey] = '';
      } else {
        delete targetEnv[k];
      }
    } else {
      targetEnv[isProtected ? upperKey : k] = String(v);
    }
  }
  return targetEnv;
}

// Immediately guard the current process env before any repo module is loaded.
applyEnvGuard(process.env);

function buildSafeChildEnv(extra = {}) {
  const envCopy = { ...process.env };
  return applyEnvGuard(envCopy, extra);
}

function patchGeneratorClassPrototype(AIVideoGenerator) {
  if (!AIVideoGenerator || !AIVideoGenerator.prototype) return;
  const proto = AIVideoGenerator.prototype;
  if (proto.__e2ePaidGuardInstalled) return;

  for (const keyProp of ['aiHordeApiKey', 'freeTtsApiKey']) {
    try {
      Object.defineProperty(proto, keyProp, {
        configurable: true,
        enumerable: true,
        get() {
          return '';
        },
        set() {},
      });
    } catch (_err) {}
  }

  proto.generateAIHordeImage = async function blockedAiHorde() {
    if (this && this.__allowAiHordeTest === true) {
      throw new Error('ALLOW_AI_HORDE_TEST is disabled in E2E zero-cost mode');
    }
    throw new Error('BLOCKED_IN_E2E: AIVideoGenerator.generateAIHordeImage is blocked in zero-cost E2E mode');
  };

  proto.generateFreeTTS = async function blockedFreeTts() {
    throw new Error('BLOCKED_IN_E2E: AIVideoGenerator.generateFreeTTS is blocked in zero-cost E2E mode');
  };

  for (const paidImgMethod of [
    'generatePollinationsImage',
    'generateOpenAIImage',
    'generateGeminiImage',
    'generateHuggingFaceImage',
  ]) {
    if (typeof proto[paidImgMethod] === 'function') {
      proto[paidImgMethod] = async function blockedPaidImage() {
        throw new Error(`BLOCKED_IN_E2E: AIVideoGenerator.${paidImgMethod} is blocked in zero-cost E2E mode`);
      };
    }
  }

  proto.__e2ePaidGuardInstalled = true;
}

function isBlockedExternalApiUrl(rawUrl, baseUrl = '') {
  const urlStr = String(rawUrl || '');
  let host = '';
  try {
    host = new URL(urlStr, baseUrl || 'http://localhost').hostname.toLowerCase();
  } catch (_err) {
    host = urlStr.toLowerCase();
  }
  return BLOCKED_EXTERNAL_API_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`));
}

function attachAxiosInterceptor(instance) {
  if (!instance || !instance.interceptors || !instance.interceptors.request) return instance;
  if (instance.__e2ePaidGuardInstalled) return instance;
  instance.interceptors.request.use((config) => {
    const rawUrl = String((config && config.url) || '');
    const baseUrl = (config && config.baseURL) || (instance.defaults && instance.defaults.baseURL) || '';
    if (isBlockedExternalApiUrl(rawUrl, baseUrl)) {
      return Promise.reject(
        new Error(`BLOCKED_IN_E2E: External paid/fallback API request blocked (${rawUrl || baseUrl})`)
      );
    }
    return config;
  });
  instance.__e2ePaidGuardInstalled = true;
  return instance;
}

/**
 * Installs prototype + axios network guards blocking hardcoded AI Horde / FreeTTS
 * and paid/upload APIs even across fresh or legacy AIVideoGenerator instances.
 */
function installPaidApiNetworkGuard() {
  try {
    const axios = require('axios');
    if (axios) {
      attachAxiosInterceptor(axios);
      if (typeof axios.create === 'function' && !axios.create.__e2ePaidGuardWrapped) {
        const origCreate = axios.create;
        const wrappedCreate = function guardedAxiosCreate(...args) {
          const instance = origCreate.apply(axios, args);
          return attachAxiosInterceptor(instance);
        };
        wrappedCreate.__e2ePaidGuardWrapped = true;
        axios.create = wrappedCreate;
      }
      if (
        axios.Axios &&
        axios.Axios.prototype &&
        typeof axios.Axios.prototype.request === 'function' &&
        !axios.Axios.prototype.__e2ePaidGuardInstalled
      ) {
        const origProtoRequest = axios.Axios.prototype.request;
        axios.Axios.prototype.request = function guardedAxiosRequest(configOrUrl, config) {
          const cfg = typeof configOrUrl === 'string'
            ? { ...(config || {}), url: configOrUrl }
            : (configOrUrl || {});
          const rawUrl = String(cfg.url || '');
          const baseUrl = cfg.baseURL || (this && this.defaults && this.defaults.baseURL) || '';
          if (isBlockedExternalApiUrl(rawUrl, baseUrl)) {
            return Promise.reject(
              new Error(`BLOCKED_IN_E2E: External paid/fallback API request blocked (${rawUrl || baseUrl})`)
            );
          }
          return origProtoRequest.call(this, configOrUrl, config);
        };
        axios.Axios.prototype.__e2ePaidGuardInstalled = true;
      }
    }
  } catch (_err) {}

  for (const relPath of [
    path.join('utils', 'ai-video-generator.js'),
    path.join('utils', 'ai-video-generator.legacy.js'),
  ]) {
    const fullPath = path.join(REPO_ROOT, relPath);
    if (fs.existsSync(fullPath)) {
      try {
        const mod = require(fullPath);
        patchGeneratorClassPrototype(mod && mod.AIVideoGenerator);
      } catch (_err) {}
    }
  }
}

/**
 * Writes a Node `--require` preload script into tempDir that neutralizes
 * config/credentials.json and config/tokens.json via CredentialManager.prototype
 * and activates installPaidApiNetworkGuard() without editing any repository code.
 */
function createCredentialPreload(tempDir) {
  fs.mkdirSync(tempDir, { recursive: true });
  const preloadPath = path.join(tempDir, 'credential-preload.js');
  const credMgrPath = path.join(REPO_ROOT, 'utils', 'credential-manager.js');
  const envGuardPath = path.join(__dirname, 'env-guard.js');
  const keysJson = JSON.stringify(PAID_AND_UPLOAD_ENV_KEYS);
  const credMgrJson = JSON.stringify(credMgrPath);
  const envGuardJson = JSON.stringify(envGuardPath);

  const script = `'use strict';
for (const k of ${keysJson}) {
  process.env[k] = '';
}
const { CredentialManager } = require(${credMgrJson});
CredentialManager.prototype.loadCredentials = async function () {
  this.credentials = {};
};
CredentialManager.prototype.loadTokens = async function () {
  this.tokens = {};
};
const envGuard = require(${envGuardJson});
envGuard.installPaidApiNetworkGuard();
`;
  fs.writeFileSync(preloadPath, script, 'utf8');
  return preloadPath;
}

function createJunctions(targetDir, dirs = [], sourceRoot = REPO_ROOT) {
  fs.mkdirSync(targetDir, { recursive: true });
  const created = [];
  for (const dirName of dirs) {
    const src = path.join(sourceRoot, dirName);
    const dest = path.join(targetDir, dirName);
    if (!fs.existsSync(src) || fs.existsSync(dest)) {
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.symlinkSync(src, dest, 'junction');
    created.push(dest);
  }
  return created;
}

function removeJunctions(junctionPaths) {
  for (const jPath of junctionPaths) {
    try {
      if (fs.existsSync(jPath)) {
        const stat = fs.lstatSync(jPath);
        if (stat.isSymbolicLink()) {
          fs.rmdirSync(jPath);
        }
      }
    } catch (_err) {
      try {
        fs.unlinkSync(jPath);
      } catch (_ignore) {}
    }
  }
}

function createIsolatedWorkspace(prefix = 'e2e-quiz-v2-') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  const trackedJunctions = [];

  return {
    root,
    sub(relPath) {
      const full = path.join(root, relPath);
      fs.mkdirSync(full, { recursive: true });
      return full;
    },
    filePath(relPath) {
      const full = path.join(root, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      return full;
    },
    writeFile(relPath, content) {
      const full = path.join(root, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content, 'utf8');
      return full;
    },
    writeJson(relPath, data) {
      const full = path.join(root, relPath);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, JSON.stringify(data, null, 2), 'utf8');
      return full;
    },
    createJunctions(dirs, targetSubdir = '.') {
      const targetDir = targetSubdir === '.' ? root : path.join(root, targetSubdir);
      const created = createJunctions(targetDir, dirs, REPO_ROOT);
      trackedJunctions.push(...created);
      return created;
    },
    cleanup() {
      removeJunctions(trackedJunctions);
      try {
        fs.rmSync(root, { recursive: true, force: true });
      } catch (_err) {}
    },
  };
}

function isolateVault(vault, dir) {
  fs.mkdirSync(dir, { recursive: true });
  const historyPath = path.join(dir, 'history.json');
  if (!fs.existsSync(historyPath)) {
    fs.writeFileSync(historyPath, JSON.stringify({ uploadedIds: [], uploads: [] }, null, 2), 'utf8');
  }
  vault.historyFile = historyPath;
  return historyPath;
}

function isolateVideoMaker(maker, dir) {
  const outputDir = path.join(dir, 'output');
  const tempDir = path.join(dir, 'temp');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(tempDir, { recursive: true });
  maker.outputDir = outputDir;
  maker.tempDir = tempDir;
  return { outputDir, tempDir };
}

function isolateImageGenerator(imgGen, dir) {
  const outputDir = path.join(dir, 'output');
  const tempDir = path.join(dir, 'temp');
  fs.mkdirSync(outputDir, { recursive: true });
  fs.mkdirSync(tempDir, { recursive: true });
  imgGen.outputDir = outputDir;
  imgGen.tempDir = tempDir;
  return { outputDir, tempDir };
}

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function snapshotPathState(targetPath) {
  if (!fs.existsSync(targetPath)) {
    return { exists: false, type: null, entries: {} };
  }
  const st = fs.statSync(targetPath);
  if (st.isFile()) {
    return { exists: true, type: 'file', hash: sha256File(targetPath), size: st.size };
  }
  const entries = {};
  const walk = (dir, prefix = '') => {
    const names = fs.readdirSync(dir).sort();
    for (const name of names) {
      const full = path.join(dir, name);
      const rel = prefix ? `${prefix}/${name}` : name;
      const fst = fs.lstatSync(full);
      if (fst.isDirectory()) {
        entries[rel] = { type: 'dir' };
        walk(full, rel);
      } else if (fst.isFile()) {
        entries[rel] = { type: 'file', hash: sha256File(full), size: fst.size };
      } else {
        entries[rel] = { type: 'other' };
      }
    }
  };
  walk(targetPath);
  return { exists: true, type: 'dir', entries };
}

function assertPathUnchanged(targetPath, beforeState, label = targetPath) {
  const afterState = snapshotPathState(targetPath);
  assert.deepStrictEqual(
    afterState,
    beforeState,
    `Repo path MUST NOT be created, modified, or removed: ${label}`
  );
}

async function probeMedia(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Media file does not exist: ${filePath}`);
  }
  const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));
  const ffprobePath = ffmpegUtil.getFFprobePath();

  try {
    const { stdout } = await execFileAsync(ffprobePath, [
      '-v', 'error',
      '-show_format',
      '-show_streams',
      '-of', 'json',
      filePath,
    ], { maxBuffer: 16 * 1024 * 1024 });

    const parsed = JSON.parse(stdout || '{}');
    const streams = Array.isArray(parsed.streams) ? parsed.streams : [];
    const videoStream = streams.find(s => s.codec_type === 'video') || null;
    const audioStream = streams.find(s => s.codec_type === 'audio') || null;
    const duration = Number(parsed.format?.duration || videoStream?.duration || audioStream?.duration || 0);

    return {
      filePath,
      format: parsed.format || {},
      streams,
      videoStream,
      audioStream,
      width: videoStream ? Number(videoStream.width) : 0,
      height: videoStream ? Number(videoStream.height) : 0,
      duration,
      hasVideo: Boolean(videoStream),
      hasAudio: Boolean(audioStream),
    };
  } catch (ffprobeErr) {
    let stderr = '';
    try {
      await ffmpegUtil.runFFmpeg(['-i', filePath]);
    } catch (e) {
      stderr = String(e.stderr || '');
    }
    const resMatch = stderr.match(/Video:.*?(\d{3,4})x(\d{3,4})/);
    const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i);
    const hasAudio = /Audio:/i.test(stderr);
    const hasVideo = /Video:/i.test(stderr);
    const duration = durMatch
      ? Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])
      : 0;
    if (!hasVideo && !hasAudio) {
      throw new Error(`ffprobe and ffmpeg probe both failed for ${filePath}: ${ffprobeErr.message}`);
    }
    return {
      filePath,
      format: {},
      streams: [],
      videoStream: hasVideo ? { codec_type: 'video' } : null,
      audioStream: hasAudio ? { codec_type: 'audio' } : null,
      width: resMatch ? Number(resMatch[1]) : 0,
      height: resMatch ? Number(resMatch[2]) : 0,
      duration,
      hasVideo,
      hasAudio,
    };
  }
}

async function measureVideoAudio(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Media file does not exist: ${filePath}`);
  }
  const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));

  let eburStderr = '';
  try {
    const res = await ffmpegUtil.runFFmpeg(['-i', filePath, '-af', 'ebur128=framelog=verbose', '-f', 'null', '-']);
    eburStderr = String(res.stderr || '');
  } catch (err) {
    eburStderr = String(err.stderr || '');
  }
  const lufsMatches = [...eburStderr.matchAll(/I:\s*(-?\d+(?:\.\d+)?)\s*LUFS/g)];
  const lufs = lufsMatches.length > 0 ? Number(lufsMatches[lufsMatches.length - 1][1]) : NaN;

  let silenceStderr = '';
  try {
    const res = await ffmpegUtil.runFFmpeg(['-i', filePath, '-af', 'silencedetect=noise=-30dB:d=1.0', '-f', 'null', '-']);
    silenceStderr = String(res.stderr || '');
  } catch (err) {
    silenceStderr = String(err.stderr || '');
  }
  const silenceDurations = [...silenceStderr.matchAll(/silence_duration:\s*(\d+(?:\.\d+)?)/g)].map((m) => Number(m[1]));
  const maxSilence = silenceDurations.length > 0 ? Math.max(...silenceDurations) : 0;

  return {
    lufs,
    silenceDurations,
    maxSilence,
  };
}

async function extractVideoFrame(videoPath, outPngPath, timeSec = 1.0) {
  const ffmpegUtil = require(path.join(REPO_ROOT, 'utils', 'ffmpeg.js'));
  fs.mkdirSync(path.dirname(outPngPath), { recursive: true });
  await ffmpegUtil.runFFmpeg([
    '-y',
    '-ss', String(timeSec),
    '-i', videoPath,
    '-vframes', '1',
    outPngPath,
  ]);
  return outPngPath;
}

async function inspectPng(bufOrPath) {
  const buf = Buffer.isBuffer(bufOrPath)
    ? bufOrPath
    : fs.readFileSync(bufOrPath);

  if (buf.length < 24) {
    throw new Error(`Invalid PNG: too small (${buf.length} bytes)`);
  }
  const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buf.subarray(0, 8).equals(pngMagic)) {
    throw new Error('Invalid PNG: missing PNG signature bytes');
  }

  const image = sharp(buf);
  const metadata = await image.metadata();
  const stats = await image.stats();

  return {
    width: metadata.width,
    height: metadata.height,
    channels: metadata.channels,
    hasAlpha: Boolean(metadata.hasAlpha),
    format: metadata.format,
    sizeBytes: buf.length,
    stats,
  };
}

/**
 * Materializes the extracted crop via .toBuffer() before calling .stats(),
 * because sharp(...).extract(crop).stats() computes statistics over the full uncropped image.
 */
async function inspectPngCrop(bufOrPath, crop) {
  const buf = Buffer.isBuffer(bufOrPath)
    ? bufOrPath
    : fs.readFileSync(bufOrPath);
  const croppedBuf = await sharp(buf).extract(crop).toBuffer();
  const croppedImg = sharp(croppedBuf);
  const metadata = await croppedImg.metadata();
  const stats = await croppedImg.stats();

  return {
    width: metadata.width,
    height: metadata.height,
    channels: metadata.channels,
    hasAlpha: Boolean(metadata.hasAlpha),
    format: metadata.format,
    sizeBytes: croppedBuf.length,
    stats,
  };
}

async function computeMeanAbsDiff(bufA, bufB, options = {}) {
  const metaA = await sharp(bufA).metadata();
  let imgA = sharp(bufA);
  let imgB = sharp(bufB);

  if (options.crop) {
    const { left, top, width, height } = options.crop;
    imgA = imgA.extract({ left, top, width, height });
    if (options.resizeToMatch !== false) {
      imgB = imgB.resize(metaA.width, metaA.height, { fit: 'fill' });
    }
    imgB = imgB.extract({ left, top, width, height });
  } else if (options.resizeToMatch !== false) {
    imgB = imgB.resize(metaA.width, metaA.height, { fit: 'fill' });
  }

  const rawA = await imgA.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const rawB = await imgB.removeAlpha().raw().toBuffer({ resolveWithObject: true });

  if (rawA.data.length !== rawB.data.length) {
    throw new Error(`Buffer length mismatch after normalization: ${rawA.data.length} vs ${rawB.data.length}`);
  }

  let sumAbs = 0;
  let sumSq = 0;
  const len = rawA.data.length;
  for (let i = 0; i < len; i++) {
    const d = Math.abs(rawA.data[i] - rawB.data[i]);
    sumAbs += d;
    sumSq += d * d;
  }

  const mae255 = sumAbs / len;
  const rmse255 = Math.sqrt(sumSq / len);

  return {
    mae255,
    maeNorm: mae255 / 255,
    rmse255,
    width: rawA.info.width,
    height: rawA.info.height,
    pixelCount: rawA.info.width * rawA.info.height,
  };
}

function isAllowedLocalUrl(urlStr) {
  const s = String(urlStr || '');
  return (
    s.startsWith('file://') ||
    s.startsWith('data:') ||
    s.startsWith('blob:') ||
    s.startsWith('about:')
  );
}

/**
 * Monitors all Playwright pages (provided browser AND any browser launched inside fn)
 * for external HTTP(S)/WS requests, JS dialogs, pageerrors, page creation counts, and optional DOM state.
 * Restores all wrapped browser/context/page/chromium hooks in finally so shared browsers can be reused cleanly.
 */
async function verifyZeroExternalNetwork(fn, options = {}) {
  const externalRequests = [];
  const dialogs = [];
  const pageErrors = [];
  const domSnapshots = [];
  const blockExternal = options.blockExternal !== false;
  const inspectDom = options.inspectDom !== false;
  const restoreCallbacks = [];
  let pageCount = 0;
  let launchCount = 0;

  const instrumentPage = async (page) => {
    if (!page || page.__e2eInstrumented) return page;
    page.__e2eInstrumented = true;

    const onRequest = (req) => {
      const url = req.url();
      if (!isAllowedLocalUrl(url)) {
        externalRequests.push({ url, resourceType: req.resourceType(), method: req.method() });
      }
    };

    const onDialog = async (dialog) => {
      dialogs.push({ type: dialog.type(), message: dialog.message() });
      await dialog.dismiss().catch(() => {});
    };

    const onPageError = (err) => {
      pageErrors.push(err && err.message ? err.message : String(err));
    };

    page.on('request', onRequest);
    page.on('dialog', onDialog);
    page.on('pageerror', onPageError);

    let routeHandler = null;
    if (blockExternal) {
      routeHandler = (route) => {
        const url = route.request().url();
        if (isAllowedLocalUrl(url)) {
          return route.continue();
        }
        return route.abort('blockedbyclient');
      };
      await page.route('**/*', routeHandler);
    }

    const hasOwnScreenshot = Object.prototype.hasOwnProperty.call(page, 'screenshot');
    const origScreenshot = typeof page.screenshot === 'function' ? page.screenshot : null;
    if (inspectDom && origScreenshot) {
      page.screenshot = async (...sArgs) => {
        try {
          const snap = await page.evaluate(() => {
            const fitEls = Array.from(document.querySelectorAll('[data-fit]')).map((el) => {
              const cs = window.getComputedStyle(el);
              return {
                role: el.getAttribute('data-fit'),
                scrollHeight: el.scrollHeight,
                clientHeight: el.clientHeight,
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
                fontSize: parseFloat(cs.fontSize) || 0,
                text: (el.innerText || el.textContent || '').trim(),
              };
            });
            return {
              hasXssFlag: typeof window.__xss !== 'undefined',
              evilImgCount: document.querySelectorAll('img[src*="evil.example.com"]').length,
              bodyText: document.body ? document.body.innerText : '',
              fitElements: fitEls,
            };
          });
          domSnapshots.push(snap);
        } catch (_err) {}
        return origScreenshot.apply(page, sArgs);
      };
    }

    restoreCallbacks.push(() => {
      try {
        if (typeof page.off === 'function') {
          page.off('request', onRequest);
          page.off('dialog', onDialog);
          page.off('pageerror', onPageError);
        } else if (typeof page.removeListener === 'function') {
          page.removeListener('request', onRequest);
          page.removeListener('dialog', onDialog);
          page.removeListener('pageerror', onPageError);
        }
      } catch (_err) {}
      if (routeHandler && typeof page.unroute === 'function') {
        try {
          const res = page.unroute('**/*', routeHandler);
          if (res && typeof res.catch === 'function') {
            res.catch(() => {});
          }
        } catch (_err) {}
      }
      if (inspectDom && origScreenshot) {
        if (hasOwnScreenshot) {
          page.screenshot = origScreenshot;
        } else {
          delete page.screenshot;
        }
      }
      delete page.__e2eInstrumented;
    });

    return page;
  };

  const attachContext = (ctx) => {
    if (!ctx || ctx.__e2eContextMonitored) return ctx;
    const hasOwnCtxNewPage = Object.prototype.hasOwnProperty.call(ctx, 'newPage');
    const origCtxNewPage = ctx.newPage;
    ctx.newPage = async (...pArgs) => {
      pageCount++;
      const page = await origCtxNewPage.apply(ctx, pArgs);
      await instrumentPage(page);
      return page;
    };
    ctx.__e2eContextMonitored = true;
    restoreCallbacks.push(() => {
      if (hasOwnCtxNewPage) {
        ctx.newPage = origCtxNewPage;
      } else {
        delete ctx.newPage;
      }
      delete ctx.__e2eContextMonitored;
    });
    return ctx;
  };

  const attachBrowser = (browser) => {
    if (!browser || browser.__e2eNetworkMonitored) return browser;
    const hasOwnNewPage = Object.prototype.hasOwnProperty.call(browser, 'newPage');
    const hasOwnNewContext = Object.prototype.hasOwnProperty.call(browser, 'newContext');
    const origNewPage = browser.newPage;
    const origNewContext = browser.newContext;

    browser.newPage = async (...args) => {
      pageCount++;
      const page = await origNewPage.apply(browser, args);
      await instrumentPage(page);
      return page;
    };

    browser.newContext = async (...args) => {
      const ctx = await origNewContext.apply(browser, args);
      return attachContext(ctx);
    };

    browser.__e2eNetworkMonitored = true;
    restoreCallbacks.push(() => {
      if (hasOwnNewPage) {
        browser.newPage = origNewPage;
      } else {
        delete browser.newPage;
      }
      if (hasOwnNewContext) {
        browser.newContext = origNewContext;
      } else {
        delete browser.newContext;
      }
      delete browser.__e2eNetworkMonitored;
    });
    return browser;
  };

  if (options.browser) {
    attachBrowser(options.browser);
  }

  let pw = null;
  let origLaunch = null;
  let origLaunchPersistent = null;
  let hasOwnLaunch = false;
  let hasOwnLaunchPersistent = false;
  try {
    pw = require('playwright');
    if (pw && pw.chromium) {
      hasOwnLaunch = Object.prototype.hasOwnProperty.call(pw.chromium, 'launch');
      origLaunch = pw.chromium.launch;
      pw.chromium.launch = async (...args) => {
        launchCount++;
        const b = await origLaunch.apply(pw.chromium, args);
        return attachBrowser(b);
      };
      if (typeof pw.chromium.launchPersistentContext === 'function') {
        hasOwnLaunchPersistent = Object.prototype.hasOwnProperty.call(pw.chromium, 'launchPersistentContext');
        origLaunchPersistent = pw.chromium.launchPersistentContext;
        pw.chromium.launchPersistentContext = async (...args) => {
          launchCount++;
          const ctx = await origLaunchPersistent.apply(pw.chromium, args);
          attachContext(ctx);
          for (const existingPage of ctx.pages()) {
            await instrumentPage(existingPage);
          }
          return ctx;
        };
      }
    }
  } catch (_err) {}

  let result;
  try {
    result = await fn({
      externalRequests,
      dialogs,
      pageErrors,
      domSnapshots,
      getPageCount: () => pageCount,
      getLaunchCount: () => launchCount,
      attachBrowser,
      instrumentPage,
    });
  } finally {
    while (restoreCallbacks.length > 0) {
      const restore = restoreCallbacks.pop();
      try {
        restore();
      } catch (_err) {}
    }
    if (pw && pw.chromium) {
      if (origLaunch) {
        if (hasOwnLaunch) {
          pw.chromium.launch = origLaunch;
        } else {
          delete pw.chromium.launch;
        }
      }
      if (origLaunchPersistent) {
        if (hasOwnLaunchPersistent) {
          pw.chromium.launchPersistentContext = origLaunchPersistent;
        } else {
          delete pw.chromium.launchPersistentContext;
        }
      }
    }
  }

  if (options.throwOnExternal !== false && externalRequests.length > 0) {
    throw new Error(
      `External network requests detected (${externalRequests.length}): ${externalRequests.map(r => r.url).join(', ')}`
    );
  }
  if (options.throwOnDialog !== false && dialogs.length > 0) {
    throw new Error(
      `Playwright dialog triggered (possible XSS): ${dialogs.map(d => `${d.type}:${d.message}`).join(', ')}`
    );
  }
  if (options.throwOnPageError !== false && pageErrors.length > 0) {
    throw new Error(
      `Playwright pageerror triggered: ${pageErrors.join(' | ')}`
    );
  }

  return {
    result,
    externalRequests,
    dialogs,
    pageErrors,
    domSnapshots,
    pageCount,
    launchCount,
  };
}

/**
 * Runs a render function inside verifyZeroExternalNetwork and asserts zero XSS execution:
 * zero dialogs, zero pageerrors, zero external requests (e.g. evil.example.com),
 * zero window.__xss flag, and zero injected evil <img> elements in DOM.
 */
async function assertNoXssInRender(renderFn, options = {}) {
  const res = await verifyZeroExternalNetwork(renderFn, { ...options, inspectDom: true });
  assert.strictEqual(res.dialogs.length, 0, 'XSS dialog must never trigger');
  assert.strictEqual(res.pageErrors.length, 0, 'XSS pageerror must never trigger');
  assert.strictEqual(res.externalRequests.length, 0, 'Injected external URL must never trigger a network request');
  for (const snap of res.domSnapshots) {
    assert.strictEqual(snap.hasXssFlag, false, 'Injected <script>window.__xss=1</script> must not execute');
    assert.strictEqual(snap.evilImgCount, 0, 'Injected <img src="https://evil.example.com/..."> must not exist as DOM element');
  }
  return res;
}

module.exports = {
  REPO_ROOT,
  PAID_AND_UPLOAD_ENV_KEYS,
  BLOCKED_EXTERNAL_API_HOSTS,
  applyEnvGuard,
  buildSafeChildEnv,
  installPaidApiNetworkGuard,
  createCredentialPreload,
  createJunctions,
  removeJunctions,
  createIsolatedWorkspace,
  isolateVault,
  isolateVideoMaker,
  isolateImageGenerator,
  sha256File,
  snapshotPathState,
  assertPathUnchanged,
  probeMedia,
  measureVideoAudio,
  extractVideoFrame,
  inspectPng,
  inspectPngCrop,
  computeMeanAbsDiff,
  isAllowedLocalUrl,
  verifyZeroExternalNetwork,
  assertNoXssInRender,
};
