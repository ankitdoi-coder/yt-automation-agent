'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const {
  LETTERS,
  escapeHtml,
  formatHighlightHtml,
  normalizeQuizItem,
} = require('./adapter');
const { PROFILES, resolveProfile } = require('./profiles');
const { FONT_MANIFEST, FONTS_DIR } = require('./scripts/download-fonts');
const defaultBrand = require('./brand.config');

const ASSETS_DIR = path.join(__dirname, 'assets');
const TEMPLATES_DIR = path.join(__dirname, 'templates');
const BRIGHT_DIR = path.join(TEMPLATES_DIR, 'bright-mcq');
const FIT_TEXT_PATH = path.join(__dirname, 'fit-text.js');
const BRIGHT_FIT_TEXT_PATH = path.join(__dirname, 'bright-fit-text.js');

const BRIGHT_FONT_MANIFEST = [
  { family: 'NSD', weight: 700, file: 'NotoSansDevanagari-Bold.woff2' },
  { family: 'NSD', weight: 800, file: 'NotoSansDevanagari-ExtraBold.woff2' },
  { family: 'Pop', weight: 700, file: 'Poppins-Bold.woff2' },
  { family: 'Pop', weight: 800, file: 'Poppins-ExtraBold.woff2' },
];

function resolveTheme(options = {}) {
  return String(options.theme || process.env.QUIZ_THEME || 'bright-mcq').trim().toLowerCase();
}

const UNICODE_RANGES = {
  devanagari:
    'U+0900-097F, U+1CD0-1CF9, U+200C-200D, U+20A8, U+20B9, U+20F0, U+25CC, U+A830-A839, U+A8E0-A8FF, U+11B00-11B09',
  latin:
    'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+2074, U+20AC, U+2122, U+2191, U+2193, U+2212, U+FEFF, U+FFFD',
};

const PROFILE_FIT_BOUNDS = {
  'reel-9x16': {
    question: { max: 80, min: 52, minHard: 34, maxLines: 3 },
    option: { max: 60, min: 40, minWrap: 28 },
    answer: { max: 116, min: 34 },
    explanation: { max: 58, min: 36 },
  },
  'shorts-9x16': {
    question: { max: 80, min: 52, minHard: 34, maxLines: 3 },
    option: { max: 60, min: 40, minWrap: 28 },
    answer: { max: 116, min: 34 },
    explanation: { max: 58, min: 36 },
  },
  'feed-4x5': {
    question: { max: 54, min: 38, minHard: 26, maxLines: 3 },
    option: { max: 46, min: 32, minWrap: 22 },
    answer: { max: 82, min: 28 },
    explanation: { max: 42, min: 26 },
  },
  'feed-1x1': {
    question: { max: 46, min: 30, minHard: 22, maxLines: 3 },
    option: { max: 40, min: 28, minWrap: 20 },
    answer: { max: 72, min: 24 },
    explanation: { max: 38, min: 24 },
  },
};

let cachedResources = null;

function loadCachedResources() {
  if (cachedResources) return cachedResources;

  // 1. Offline @font-face CSS from local .woff2 files (base64 + file:// variants)
  const fontFaceBlocks = [];
  const fileFontFaceBlocks = [];
  for (const entry of FONT_MANIFEST) {
    const fontPath = path.join(FONTS_DIR, entry.file);
    if (!fs.existsSync(fontPath)) {
      throw new Error(
        `Missing offline font "${fontPath}". Run "node quiz-renderer/scripts/download-fonts.js" first.`
      );
    }
    const b64 = fs.readFileSync(fontPath).toString('base64');
    const fileHref = pathToFileURL(fontPath).href;
    const unicodeRange = UNICODE_RANGES[entry.subset] || UNICODE_RANGES.latin;
    fontFaceBlocks.push(
      `@font-face {\n` +
        `  font-family: '${entry.family}';\n` +
        `  font-style: normal;\n` +
        `  font-display: block;\n` +
        `  font-weight: ${entry.weight};\n` +
        `  src: url('data:font/woff2;base64,${b64}') format('woff2');\n` +
        `  unicode-range: ${unicodeRange};\n` +
        `}`
    );
    fileFontFaceBlocks.push(
      `@font-face {\n` +
        `  font-family: '${entry.family}';\n` +
        `  font-style: normal;\n` +
        `  font-display: block;\n` +
        `  font-weight: ${entry.weight};\n` +
        `  src: url('${fileHref}') format('woff2');\n` +
        `  unicode-range: ${unicodeRange};\n` +
        `}`
    );
  }
  const fontCss = fontFaceBlocks.join('\n');
  const fileFontCss = fileFontFaceBlocks.join('\n');

  // 2. Static PNG assets as base64 data URIs (+ file:// URLs for local batch rendering)
  const assetFiles = {
    bgGlobeBlue: 'bg-globe-blue.png',
    logoExamiq: 'logo-examiq.png',
    bannerGkQuiz: 'banner-gk-quiz.png',
    badgeCorrectAnswer: 'badge-correct-answer.png',
    iconBulb: 'icon-bulb.png',
    btnSubscribe: 'btn-subscribe.png',
    btnInstagram: 'btn-instagram.png',
    footerBar: 'footer-bar.png',
  };

  const assets = {};
  const fileAssets = {};
  for (const [key, filename] of Object.entries(assetFiles)) {
    const assetPath = path.join(ASSETS_DIR, filename);
    if (!fs.existsSync(assetPath)) {
      throw new Error(
        `Missing static asset "${assetPath}". Run "node quiz-renderer/scripts/build-assets.js" first.`
      );
    }
    assets[key] = `data:image/png;base64,${fs.readFileSync(assetPath).toString('base64')}`;
    fileAssets[key] = pathToFileURL(assetPath).href;
  }

  // 3. Templates + base.css + fit-text.js
  const baseCss = fs.readFileSync(path.join(TEMPLATES_DIR, 'base.css'), 'utf8');
  const questionTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, 'quiz-question.html'), 'utf8');
  const answerTemplate = fs.readFileSync(path.join(TEMPLATES_DIR, 'quiz-answer.html'), 'utf8');
  const fitTextScript = fs.readFileSync(FIT_TEXT_PATH, 'utf8');

  // 4. bright-mcq resources (fonts, CSS, HTML, fit-text)
  const brightFontFaceBlocks = [];
  const brightFileFontFaceBlocks = [];
  for (const entry of BRIGHT_FONT_MANIFEST) {
    const fontPath = path.join(FONTS_DIR, entry.file);
    if (!fs.existsSync(fontPath)) {
      throw new Error(`Missing bright-mcq font "${fontPath}".`);
    }
    const b64 = fs.readFileSync(fontPath).toString('base64');
    const fileHref = pathToFileURL(fontPath).href;
    brightFontFaceBlocks.push(
      `@font-face { font-family: "${entry.family}"; font-weight: ${entry.weight}; font-display: block; src: url("data:font/woff2;base64,${b64}") format("woff2"); }`
    );
    brightFileFontFaceBlocks.push(
      `@font-face { font-family: "${entry.family}"; font-weight: ${entry.weight}; font-display: block; src: url("${fileHref}") format("woff2"); }`
    );
  }
  const brightFontCss = brightFontFaceBlocks.join('\n');
  const brightFileFontCss = brightFileFontFaceBlocks.join('\n');
  const rawBrightCss = fs.readFileSync(path.join(BRIGHT_DIR, 'bright.css'), 'utf8');
  const brightCss = rawBrightCss.replace(/^@font-face[^\n]*\n?/gm, '');
  const brightHtml = fs.readFileSync(path.join(BRIGHT_DIR, 'bright.html'), 'utf8');
  const brightFitTextScript = fs.readFileSync(BRIGHT_FIT_TEXT_PATH, 'utf8');

  cachedResources = {
    fontCss,
    fileFontCss,
    assets,
    fileAssets,
    baseCss,
    questionTemplate,
    answerTemplate,
    fitTextScript,
    brightFontCss,
    brightFileFontCss,
    brightCss,
    brightHtml,
    brightFitTextScript,
  };
  return cachedResources;
}

function resolveBackgroundDataUri(backgroundDataUri, fallbackDataUri) {
  if (!backgroundDataUri) return fallbackDataUri;
  const raw = String(backgroundDataUri).trim();
  if (!raw) return fallbackDataUri;
  if (raw.startsWith('data:')) return raw;

  let localPath = raw;
  if (raw.startsWith('file://')) {
    try {
      localPath = require('url').fileURLToPath(raw);
    } catch {
      localPath = raw.replace(/^file:\/\/\/?/, '');
    }
  }
  if (fs.existsSync(localPath)) {
    const ext = path.extname(localPath).toLowerCase();
    const mime =
      ext === '.jpg' || ext === '.jpeg'
        ? 'image/jpeg'
        : ext === '.webp'
          ? 'image/webp'
          : 'image/png';
    return `data:${mime};base64,${fs.readFileSync(localPath).toString('base64')}`;
  }
  throw new Error(`quiz-renderer: backgroundDataUri is neither a data: URI nor an existing local file: ${raw}`);
}

function applyTemplateTokens(template, replacements) {
  let out = template;
  for (const [token, value] of Object.entries(replacements)) {
    out = out.split(token).join(value);
  }
  return out;
}

function buildPartBadgeHtml(part) {
  if (part === null || part === undefined || part === '') {
    return '';
  }
  return `
    <div class="part-badge" aria-label="Part ${escapeHtml(String(part))}">
      <svg class="part-brush-svg" viewBox="0 0 180 170" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <filter id="partShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" flood-color="#000B24" flood-opacity="0.55"/>
          </filter>
        </defs>
        <path filter="url(#partShadow)" fill="#D91215" d="
          M 34,26 C 58,10 105,8 142,20 C 166,28 174,56 170,92
          C 166,126 146,154 108,160 C 68,166 28,150 16,118
          C 6,90 12,42 34,26 Z
        "/>
        <path fill="#EC1B1E" opacity="0.88" d="
          M 22,48 C 52,22 118,16 154,36 C 170,46 168,118 144,142
          C 114,164 46,156 24,126 C 10,104 10,64 22,48 Z
        "/>
      </svg>
      <div class="part-badge-text">
        <span class="part-label">Part</span>
        <span class="part-val">${escapeHtml(String(part))}</span>
      </div>
    </div>
  `;
}

function buildOptionsHtml(options, fitBounds) {
  return options
    .map((opt, idx) => {
      const letter = LETTERS[idx];
      return `
        <div class="option-pill">
          <div class="option-circle">
            <span class="option-letter">${letter}</span>
          </div>
          <div class="option-text"
               data-fit="option"
               data-fit-max="${fitBounds.option.max}"
               data-fit-min="${fitBounds.option.min}"
               data-fit-min-wrap="${fitBounds.option.minWrap}">${formatHighlightHtml(opt)}</div>
        </div>
      `;
    })
    .join('\n');
}

function buildBrightSlideHtml(kind, item, profile, options = {}) {
  const res = loadCachedResources();
  const useFileUrls = Boolean(options.useFileUrls);
  const activeFontCss = useFileUrls ? res.brightFileFontCss : res.brightFontCss;
  const brand = { ...defaultBrand, ...(options.brand || {}) };
  if (item.channelName) brand.channelName = item.channelName;

  const isA = kind === 'answer';
  const tx = (profile.width - 1080 * profile.scale) / 2;
  const optPositions = [0, 1, 2, 3]
    .map((i) => `#opt${i}{top:calc((var(--opt-y) + ${i} * var(--opt-pitch))*1px)}`)
    .join('');

  const opts = item.options
    .slice(0, 4)
    .map((o, i) => {
      const cls = `opt abs${isA && i === item.answerIndex ? ' correct' : ''}`;
      return (
        `<div id="opt${i}" class="${cls}">` +
        `<div class="l px">${LETTERS[i]}</div>` +
        `<div class="t"><span data-fit data-single-line data-min="36" data-max="50">${escapeHtml(o)}</span></div>` +
        `</div>`
      );
    })
    .join('');

  const subText = [item.partLabel, item.seriesLabel].filter(Boolean).join(' | ');
  const subpill = subText
    ? `<div id="subpill" class="abs"><span data-fit data-single-line data-min="28" data-max="44">${escapeHtml(subText)}</span></div>`
    : '';

  const words = String(brand.channelName || 'Exam IQ Bharat').trim().split(/\s+/);
  const nameHtml = words
    .map((w, i) => `<span class="w${Math.min(i + 1, 3)}">${escapeHtml(w)}</span>`)
    .join(' ');

  let logo = `<div class="logo px">${escapeHtml((words[0] && words[0][0]) || 'E')}</div>`;
  if (brand.logoPath && fs.existsSync(brand.logoPath)) {
    if (useFileUrls) {
      logo = `<img src="${pathToFileURL(brand.logoPath).href}" alt="">`;
    } else {
      const ext = path.extname(brand.logoPath).toLowerCase();
      const mime = ext === '.jpg' || ext === '.jpeg' ? 'image/jpeg' : ext === '.webp' ? 'image/webp' : 'image/png';
      const b64 = fs.readFileSync(brand.logoPath).toString('base64');
      logo = `<img src="data:${mime};base64,${b64}" alt="">`;
    }
  }

  const subscribed = brand.showSubscribedPill
    ? `<div id="subd" class="abs">${escapeHtml(brand.subscribedText || 'Subscribed')}<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg></div>`
    : '';

  const mode = brand.progressMode || 'static';
  const bar = !isA && mode !== 'off'
    ? `<div id="bar" class="abs${mode === 'timer' ? ' anim' : ''}" style="--dur:${Number(brand.timerSeconds) || 10}s"><i></i></div>`
    : '';

  const expl = isA && brand.showExplanation && item.explanation
    ? `<div id="expl" class="abs"><div data-fit data-truncate data-min="30" data-max="46">${escapeHtml(item.explanation)}</div></div>`
    : '';

  const qNoStr = String(item.qNo);
  const digits = qNoStr.length;
  const badgeFs = digits === 1 ? 52 : digits === 2 ? 40 : 30;

  let extraStageCss = '';
  if (options.backgroundDataUri) {
    const bgUri = resolveBackgroundDataUri(options.backgroundDataUri, '');
    if (bgUri) {
      extraStageCss = `#stage{background:linear-gradient(180deg,rgba(11,31,58,.68),rgba(14,143,160,.58)),url('${bgUri}') center/cover no-repeat !important;}`;
    }
  }
  if (profile.name === 'feed-1x1' || profile.name === 'feed-4x5') {
    extraStageCss += `#ring1{display:none;}`;
  }

  const map = {
    W: profile.width,
    H: profile.height,
    TX: tx,
    TY: profile.offsetY,
    SCALE: profile.scale,
    SLIDE: kind,
    PROGRESS: brand.progressPct ?? 18,
    OPT_POSITIONS: optPositions,
    OPTIONS: opts,
    SUBPILL: subpill,
    SUBSCRIBED: subscribed,
    BAR: bar,
    EXPL: expl,
    LOGO: logo,
    CHANNEL: nameHtml,
    SUBJECT: escapeHtml(item.subject),
    QUESTION: formatHighlightHtml(item.question),
    QNO: escapeHtml(qNoStr),
    BADGE_FS: badgeFs,
  };

  let html = res.brightHtml
    .replace('<link rel="stylesheet" href="bright.css">', `<style>${activeFontCss}\n${res.brightCss}\n${extraStageCss}</style>`)
    .replace('</body>', `<script>${res.brightFitTextScript}</script></body>`);

  return html.replace(/\{\{(\w+)\}\}/g, (_, k) => (k in map ? String(map[k]) : ''));
}

function buildSlideHtml(kind, item, profile, options = {}) {
  if (resolveTheme(options) === 'bright-mcq') {
    return buildBrightSlideHtml(kind, item, profile, options);
  }
  const res = loadCachedResources();
  const fitBounds = PROFILE_FIT_BOUNDS[profile.name] || PROFILE_FIT_BOUNDS['shorts-9x16'];
  const useFileUrls = Boolean(options.useFileUrls);
  const activeAssets = useFileUrls ? res.fileAssets : res.assets;
  const activeFontCss = useFileUrls ? res.fileFontCss : res.fontCss;
  const bgDataUri = resolveBackgroundDataUri(options.backgroundDataUri, activeAssets.bgGlobeBlue);
  const showCta = profile.showCtaButtons ? 'true' : 'false';
  const stageInlineStyle =
    profile.scale !== 1 || profile.offsetY !== 0
      ? `--scale: ${profile.scale}; --offset-y: ${profile.offsetY}px;`
      : '';

  const subjectSubHtml = item.subjectSub
    ? `<span class="topic-sub">${escapeHtml(item.subjectSub)}</span>`
    : '';
  const hasTopicClass = item.part ? 'has-part' : 'no-part';

  const commonReplacements = {
    '{{FONT_CSS}}': activeFontCss,
    '{{BASE_CSS}}': res.baseCss,
    '{{FIT_TEXT_JS}}': res.fitTextScript,
    '{{PROFILE}}': escapeHtml(profile.name),
    '{{SHOW_CTA}}': showCta,
    '{{STAGE_STYLE}}': stageInlineStyle,
    '{{TOPIC_PART_CLASS}}': hasTopicClass,
    '{{ASSET_BG_GLOBE_BLUE}}': bgDataUri,
    '{{ASSET_LOGO_EXAMIQ}}': activeAssets.logoExamiq,
    '{{ASSET_BTN_SUBSCRIBE}}': activeAssets.btnSubscribe,
    '{{ASSET_BTN_INSTAGRAM}}': activeAssets.btnInstagram,
    '{{ASSET_FOOTER_BAR}}': activeAssets.footerBar,
    '{{SUBJECT}}': escapeHtml(item.subject),
    '{{SUBJECT_SUB_HTML}}': subjectSubHtml,
    '{{PART_BADGE_HTML}}': buildPartBadgeHtml(item.part),
  };

  if (kind === 'question') {
    return applyTemplateTokens(res.questionTemplate, {
      ...commonReplacements,
      '{{ASSET_BANNER_GK_QUIZ}}': activeAssets.bannerGkQuiz,
      '{{Q_NO}}': escapeHtml(String(item.qNo)),
      '{{QUESTION_HTML}}': formatHighlightHtml(item.question),
      '{{OPTIONS_HTML}}': buildOptionsHtml(item.options, fitBounds),
      '{{FIT_Q_MAX}}': String(fitBounds.question.max),
      '{{FIT_Q_MIN}}': String(fitBounds.question.min),
      '{{FIT_Q_MIN_HARD}}': String(fitBounds.question.minHard),
      '{{FIT_Q_MAX_LINES}}': String(fitBounds.question.maxLines),
    });
  }

  const answerLetter = LETTERS[item.answerIndex];
  const answerText = `${answerLetter}. ${item.options[item.answerIndex]}`;

  return applyTemplateTokens(res.answerTemplate, {
    ...commonReplacements,
    '{{ASSET_BADGE_CORRECT_ANSWER}}': activeAssets.badgeCorrectAnswer,
    '{{ASSET_ICON_BULB}}': activeAssets.iconBulb,
    '{{ANSWER_VALUE_HTML}}': formatHighlightHtml(answerText),
    '{{EXPLANATION_HTML}}': formatHighlightHtml(item.explanation || ''),
    '{{FIT_ANS_MAX}}': String(fitBounds.answer.max),
    '{{FIT_ANS_MIN}}': String(fitBounds.answer.min),
    '{{FIT_EXPL_MAX}}': String(fitBounds.explanation.max),
    '{{FIT_EXPL_MIN}}': String(fitBounds.explanation.min),
  });
}

async function launchQuizBrowser(options = {}) {
  const launchArgs = [
    '--no-sandbox',
    '--disable-setuid-sandbox',
    '--disable-dev-shm-usage',
    ...(Array.isArray(options.args) ? options.args : []),
  ];

  const candidates = [];
  const envExe = options.executablePath || process.env.PLAYWRIGHT_EXECUTABLE_PATH;
  if (envExe) {
    candidates.push({ headless: true, executablePath: envExe, args: launchArgs });
  }
  candidates.push({ headless: true, args: launchArgs });
  candidates.push({ headless: true, channel: 'chrome', args: launchArgs });
  candidates.push({ headless: true, channel: 'msedge', args: launchArgs });

  const errors = [];
  for (const cfg of candidates) {
    try {
      return await chromium.launch(cfg);
    } catch (err) {
      errors.push(`${cfg.executablePath || cfg.channel || 'bundled'}: ${err.message}`);
    }
  }
  throw new Error(`launchQuizBrowser failed across all Chromium candidates:\n${errors.join('\n')}`);
}

async function fitAndWaitPage(page) {
  return page.evaluate(async () => {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }

    const imgPromises = Array.from(document.images || []).map((img) => {
      if (img.complete) {
        return typeof img.decode === 'function' ? img.decode().catch(() => {}) : Promise.resolve();
      }
      return new Promise((resolve) => {
        const done = () => {
          if (typeof img.decode === 'function') {
            img.decode().catch(() => {}).then(resolve);
          } else {
            resolve();
          }
        };
        img.addEventListener('load', done, { once: true });
        img.addEventListener('error', resolve, { once: true });
      });
    });
    await Promise.all(imgPromises);

    for (const selector of ['.topic-main', '.topic-sub']) {
      const topicEl = document.querySelector(selector);
      if (topicEl) {
        topicEl.style.fontSize = '';
        let fs = parseFloat(window.getComputedStyle(topicEl).fontSize) || 76;
        while (topicEl.scrollWidth > topicEl.clientWidth + 1 && fs > 22) {
          fs -= 2;
          topicEl.style.fontSize = fs + 'px';
        }
      }
    }

    if (typeof window.__fitAll === 'function') {
      const warnings = window.__fitAll();
      const qNoText = document.querySelector('[data-qno]')?.textContent ?? null;
      return { warnings, fitted: [], qNoText };
    }
    if (window.QuizFitText && typeof window.QuizFitText.fitQuizElements === 'function') {
      return window.QuizFitText.fitQuizElements(document);
    }
    return { warnings: [], fitted: [] };
  });
}

async function captureSlidePng(page, cdpSession, profile) {
  const clip = { x: 0, y: 0, width: profile.width, height: profile.height };
  if (cdpSession) {
    try {
      const res = await cdpSession.send('Page.captureScreenshot', {
        format: 'png',
        optimizeForSpeed: true,
        clip: { ...clip, scale: 1 },
      });
      if (res && res.data) {
        return Buffer.from(res.data, 'base64');
      }
    } catch {
      // Fallback to standard Playwright screenshot
    }
  }
  return page.screenshot({
    type: 'png',
    clip,
  });
}

async function renderSingleSlideOnPage(page, html, profile, cdpSession = null) {
  await page.setContent(html, { waitUntil: 'domcontentloaded' });
  const fitResult = await fitAndWaitPage(page);

  const png = await captureSlidePng(page, cdpSession, profile);

  return {
    png,
    warnings: Array.isArray(fitResult?.warnings) ? fitResult.warnings : [],
    qNoText: fitResult?.qNoText ?? null,
  };
}

async function renderQuizSlides(quizItem, options = {}) {
  const ctx = {
    ...(options.context || {}),
    ...(options.qNo !== undefined ? { qNo: options.qNo } : {}),
  };
  const item = normalizeQuizItem(quizItem, ctx);
  const profile = resolveProfile(options.profile, options);

  const qHtml = buildSlideHtml('question', item, profile, options);
  const aHtml = buildSlideHtml('answer', item, profile, options);

  let ownedBrowser = null;
  let ownedContext = null;
  let page = options.page || null;

  try {
    if (!page) {
      if (options.browserContext) {
        page = await options.browserContext.newPage();
        await page.setViewportSize({ width: profile.width, height: profile.height });
      } else {
        const browser = options.browser || (ownedBrowser = await launchQuizBrowser(options));
        ownedContext = await browser.newContext({
          viewport: { width: profile.width, height: profile.height },
          deviceScaleFactor: 1,
        });
        page = await ownedContext.newPage();
      }
    } else {
      const vp = page.viewportSize();
      if (!vp || vp.width !== profile.width || vp.height !== profile.height) {
        await page.setViewportSize({ width: profile.width, height: profile.height });
      }
    }

    const qRes = await renderSingleSlideOnPage(page, qHtml, profile);
    const aRes = await renderSingleSlideOnPage(page, aHtml, profile);

    const warnings = [...qRes.warnings, ...aRes.warnings];
    for (const w of warnings) {
      console.warn(`[quiz-renderer] ${w}`);
    }

    const qOut = options.questionOutPath || (options.outDir ? path.join(options.outDir, `${options.prefix || 'slide'}_q.png`) : null);
    const aOut = options.answerOutPath || (options.outDir ? path.join(options.outDir, `${options.prefix || 'slide'}_a.png`) : null);
    if (qOut) {
      fs.mkdirSync(path.dirname(qOut), { recursive: true });
      fs.writeFileSync(qOut, qRes.png);
    }
    if (aOut) {
      fs.mkdirSync(path.dirname(aOut), { recursive: true });
      fs.writeFileSync(aOut, aRes.png);
    }

    return {
      questionPng: qRes.png,
      answerPng: aRes.png,
      item,
      warnings,
      profile,
      qNoText: qRes.qNoText,
    };
  } finally {
    if (!options.page) {
      if (options.browserContext && page) {
        await page.close().catch(() => {});
      }
      if (ownedContext) {
        await ownedContext.close().catch(() => {});
      }
      if (ownedBrowser) {
        await ownedBrowser.close().catch(() => {});
      }
    }
  }
}

async function renderSlideFromFileOnPage(page, htmlPath, profile) {
  await page.goto(pathToFileURL(htmlPath).href, { waitUntil: 'domcontentloaded' });
  const fitResult = await fitAndWaitPage(page);
  const png = await captureSlidePng(page, null, profile);

  return {
    png,
    warnings: Array.isArray(fitResult?.warnings) ? fitResult.warnings : [],
    qNoText: fitResult?.qNoText ?? null,
  };
}

async function renderQuizBatch(quizItems, options = {}) {
  if (!Array.isArray(quizItems)) {
    throw new TypeError('renderQuizBatch: quizItems must be an array');
  }
  if (quizItems.length === 0) {
    return [];
  }

  const baseProfile = resolveProfile(options.profile, options);
  const ownedBrowser = options.browser ? null : await launchQuizBrowser(options);
  const browser = options.browser || ownedBrowser;
  let context = null;
  let tmpDir = null;

  try {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'quiz-renderer-batch-'));
    context = await browser.newContext({
      viewport: { width: baseProfile.width, height: baseProfile.height },
      deviceScaleFactor: 1,
    });

    const itemsMeta = new Array(quizItems.length);
    const slideJobs = [];

    for (let i = 0; i < quizItems.length; i++) {
      const rawItem = quizItems[i];
      const item = normalizeQuizItem(rawItem, {
        index: i,
        ...(options.context || {}),
      });
      const profile = resolveProfile(options.profile, options);
      const qHtml = buildSlideHtml('question', item, profile, { ...options, useFileUrls: true });
      const aHtml = buildSlideHtml('answer', item, profile, { ...options, useFileUrls: true });
      const qHtmlPath = path.join(tmpDir, `slide-${i}-q.html`);
      const aHtmlPath = path.join(tmpDir, `slide-${i}-a.html`);
      fs.writeFileSync(qHtmlPath, qHtml, 'utf8');
      fs.writeFileSync(aHtmlPath, aHtml, 'utf8');

      itemsMeta[i] = { rawItem, item, profile };
      slideJobs.push({ itemIndex: i, kind: 'question', htmlPath: qHtmlPath, profile });
      slideJobs.push({ itemIndex: i, kind: 'answer', htmlPath: aHtmlPath, profile });
    }

    const slideOutputs = Array.from({ length: quizItems.length }, () => ({
      question: null,
      answer: null,
    }));

    let nextJob = 0;
    const requestedConcurrency = Number(options.concurrency);
    const concurrency = Number.isFinite(requestedConcurrency) && requestedConcurrency >= 1
      ? Math.min(Math.floor(requestedConcurrency), slideJobs.length)
      : Math.min(4, slideJobs.length);

    await Promise.all(
      Array.from({ length: concurrency }, async () => {
        while (nextJob < slideJobs.length) {
          const job = slideJobs[nextJob++];
          const page = await context.newPage();
          try {
            if (
              job.profile.width !== baseProfile.width ||
              job.profile.height !== baseProfile.height
            ) {
              await page.setViewportSize({
                width: job.profile.width,
                height: job.profile.height,
              });
            }
            const res = await renderSlideFromFileOnPage(page, job.htmlPath, job.profile);
            slideOutputs[job.itemIndex][job.kind] = res;
          } finally {
            await page.close().catch(() => {});
          }
        }
      })
    );

    const results = new Array(quizItems.length);
    for (let i = 0; i < quizItems.length; i++) {
      const { rawItem, item, profile } = itemsMeta[i];
      const qRes = slideOutputs[i].question;
      const aRes = slideOutputs[i].answer;
      const warnings = [...qRes.warnings, ...aRes.warnings];
      for (const w of warnings) {
        console.warn(`[quiz-renderer] ${w}`);
      }

      const qOut =
        typeof options.questionOutPath === 'function'
          ? options.questionOutPath(i, rawItem)
          : undefined;
      const aOut =
        typeof options.answerOutPath === 'function'
          ? options.answerOutPath(i, rawItem)
          : undefined;
      if (qOut) {
        fs.mkdirSync(path.dirname(qOut), { recursive: true });
        fs.writeFileSync(qOut, qRes.png);
      }
      if (aOut) {
        fs.mkdirSync(path.dirname(aOut), { recursive: true });
        fs.writeFileSync(aOut, aRes.png);
      }

      results[i] = {
        questionPng: qRes.png,
        answerPng: aRes.png,
        item,
        warnings,
        profile,
      };
    }

    return results;
  } finally {
    if (context) await context.close().catch(() => {});
    if (ownedBrowser) await ownedBrowser.close().catch(() => {});
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

module.exports = {
  PROFILES,
  resolveProfile,
  resolveTheme,
  normalizeQuizItem,
  launchQuizBrowser,
  launch: launchQuizBrowser,
  renderQuizSlides,
  renderQuizBatch,
  buildSlideHtml,
};
