import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const DEFAULT_PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.map': 'application/json; charset=utf-8',
};

export function checkWebPrerequisites(projectRoot = DEFAULT_PROJECT_ROOT) {
  const missing = [];
  const reactDomPkg = path.join(projectRoot, 'node_modules', 'react-dom', 'package.json');
  const rnwPkg = path.join(projectRoot, 'node_modules', 'react-native-web', 'package.json');
  if (!fs.existsSync(reactDomPkg)) missing.push('react-dom');
  if (!fs.existsSync(rnwPkg)) missing.push('react-native-web');

  if (missing.length > 0) {
    return {
      ok: false,
      missing,
      message: `M1 prerequisite missing: ${missing.join(', ')} not installed in ${projectRoot}/node_modules`,
    };
  }
  return { ok: true, missing: [] };
}

export function loadPlaywright(projectRoot = DEFAULT_PROJECT_ROOT) {
  const candidates = [
    path.resolve(projectRoot, '..', 'node_modules', 'playwright'),
    path.resolve(projectRoot, 'node_modules', 'playwright'),
    'playwright',
  ];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch {
      // try next
    }
  }
  throw new Error(`Playwright package not found in: ${candidates.join(', ')}`);
}

export async function launchChromium(projectRoot = DEFAULT_PROJECT_ROOT) {
  const pw = loadPlaywright(projectRoot);
  const channels = ['chrome', 'msedge'];
  let lastErr = null;
  for (const channel of channels) {
    try {
      return await pw.chromium.launch({ channel, headless: true });
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Failed to launch Playwright Chromium (${channels.join('/')}): ${lastErr?.message}`);
}

export async function exportExpoWeb(projectRoot = DEFAULT_PROJECT_ROOT, outputDir = null) {
  const prereq = checkWebPrerequisites(projectRoot);
  if (!prereq.ok) {
    throw new Error(prereq.message);
  }

  const expoCli = path.join(projectRoot, 'node_modules', 'expo', 'bin', 'cli');
  if (!fs.existsSync(expoCli)) {
    throw new Error(`Expo CLI not found at ${expoCli}`);
  }

  const targetDir = outputDir || fs.mkdtempSync(path.join(os.tmpdir(), 'examiq-web-export-'));
  const ownsTempDir = !outputDir;

  await new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [expoCli, 'export', '--platform', 'web', '--output-dir', targetDir],
      {
        cwd: projectRoot,
        env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1' },
        stdio: ['ignore', 'pipe', 'pipe'],
      }
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `expo export --platform web exited with code ${code}\nSTDOUT:\n${stdout.slice(-1200)}\nSTDERR:\n${stderr.slice(-1200)}`
          )
        );
      }
    });
  });

  return {
    outputDir: targetDir,
    cleanup() {
      if (ownsTempDir && fs.existsSync(targetDir)) {
        fs.rmSync(targetDir, { recursive: true, force: true });
      }
    },
  };
}

export async function startStaticSpaServer(staticDir) {
  const resolvedRoot = path.resolve(staticDir);

  const server = http.createServer((req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
      let relPath = decodeURIComponent(reqUrl.pathname);
      if (relPath === '/') relPath = '/index.html';

      const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
      let filePath = path.join(resolvedRoot, safePath);

      if (!filePath.startsWith(resolvedRoot)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
        filePath = path.join(filePath, 'index.html');
      }

      if (!fs.existsSync(filePath)) {
        const ext = path.extname(safePath);
        if (!ext || ext === '.html') {
          const htmlFallback = path.join(resolvedRoot, 'index.html');
          if (fs.existsSync(htmlFallback)) {
            res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
            fs.createReadStream(htmlFallback).pipe(res);
            return;
          }
        }
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.writeHead(500);
      res.end(err.message);
    }
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    server,
    port,
    url: `http://127.0.0.1:${port}`,
    async close() {
      await new Promise((resolve) => server.close(() => resolve()));
    },
  };
}

export async function startExpoWebSession(projectRoot = DEFAULT_PROJECT_ROOT) {
  const overrideUrl = process.env.E2E_WEB_URL;
  const browser = await launchChromium(projectRoot);

  if (overrideUrl) {
    return {
      url: overrideUrl.replace(/\/$/, ''),
      browser,
      async close() {
        await browser.close();
      },
    };
  }

  let exported = null;
  let serverInfo = null;
  try {
    exported = await exportExpoWeb(projectRoot);
    serverInfo = await startStaticSpaServer(exported.outputDir);
    return {
      url: serverInfo.url,
      browser,
      async close() {
        try {
          await browser.close();
        } finally {
          try {
            await serverInfo.close();
          } finally {
            exported.cleanup();
          }
        }
      },
    };
  } catch (err) {
    try {
      await browser.close();
    } catch {
      // ignore
    }
    if (serverInfo) {
      try {
        await serverInfo.close();
      } catch {
        // ignore
      }
    }
    if (exported) {
      exported.cleanup();
    }
    throw err;
  }
}

export function attachPageErrorCollectors(page) {
  const pageErrors = [];
  const consoleErrors = [];
  const onPageError = (err) => pageErrors.push(err?.message || String(err));
  const onConsole = (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  };
  page.on('pageerror', onPageError);
  page.on('console', onConsole);
  return {
    pageErrors,
    consoleErrors,
    detach() {
      page.off('pageerror', onPageError);
      page.off('console', onConsole);
    },
  };
}

export async function inspectContrastAndLuminance(page) {
  return page.evaluate(() => {
    function parseRgba(str) {
      if (!str || str === 'transparent') return { r: 0, g: 0, b: 0, a: 0 };
      const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (!m) return { r: 0, g: 0, b: 0, a: 0 };
      return {
        r: Number(m[1]),
        g: Number(m[2]),
        b: Number(m[3]),
        a: m[4] === undefined ? 1 : Number(m[4]),
      };
    }

    function compositeOver(fg, bg) {
      const a = fg.a;
      if (a >= 0.999) return { r: fg.r, g: fg.g, b: fg.b, a: 1 };
      return {
        r: fg.r * a + bg.r * (1 - a),
        g: fg.g * a + bg.g * (1 - a),
        b: fg.b * a + bg.b * (1 - a),
        a: 1,
      };
    }

    function luminance(rgb) {
      const chan = [rgb.r, rgb.g, rgb.b].map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
    }

    function contrastRatio(c1, c2) {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      const lighter = Math.max(l1, l2);
      const darker = Math.min(l1, l2);
      return (lighter + 0.05) / (darker + 0.05);
    }

    function resolveEffectiveBackground(el) {
      const chain = [];
      let cur = el;
      while (cur && cur.nodeType === 1) {
        chain.push(cur);
        cur = cur.parentElement;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (let i = chain.length - 1; i >= 0; i--) {
        const style = window.getComputedStyle(chain[i]);
        const parsed = parseRgba(style.backgroundColor);
        if (parsed.a > 0.01) {
          bg = compositeOver(parsed, bg);
        }
      }
      return bg;
    }

    const rootTarget = document.getElementById('root') || document.body;
    const rootBg = resolveEffectiveBackground(rootTarget);
    const rootLuminance = luminance(rootBg);

    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const seenElements = new Set();
    const failures = [];
    let checkedCount = 0;

    let node;
    while ((node = walker.nextNode())) {
      const text = (node.nodeValue || '').trim();
      if (!text) continue;
      const el = node.parentElement;
      if (!el || seenElements.has(el)) continue;
      seenElements.add(el);

      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;

      const bg = resolveEffectiveBackground(el);
      const rawFg = parseRgba(style.color);
      const fg = compositeOver(rawFg, bg);
      const ratio = contrastRatio(fg, bg);

      const fontSize = parseFloat(style.fontSize) || 14;
      const fontWeight = parseInt(style.fontWeight, 10) || (style.fontWeight === 'bold' ? 700 : 400);
      const isLarge = fontSize >= 24 || (fontWeight >= 700 && fontSize >= 18.66);
      const minRequired = isLarge ? 3.0 : 4.5;

      checkedCount++;
      if (ratio < minRequired) {
        failures.push({
          text: text.slice(0, 60),
          ratio: Number(ratio.toFixed(2)),
          minRequired,
          fg: `rgb(${Math.round(fg.r)},${Math.round(fg.g)},${Math.round(fg.b)})`,
          bg: `rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`,
          fontSize,
        });
      }
    }

    return {
      rootLuminance: Number(rootLuminance.toFixed(3)),
      rootRgb: `rgb(${Math.round(rootBg.r)},${Math.round(rootBg.g)},${Math.round(rootBg.b)})`,
      checkedCount,
      failures,
    };
  });
}

export async function inspectForbiddenBackgrounds(page) {
  return page.evaluate(() => {
    const FORBIDDEN_RGBS = new Set([
      'rgb(11, 11, 11)',    // #0B0B0B
      'rgb(30, 30, 30)',    // #1E1E1E
      'rgb(42, 42, 42)',    // #2A2A2A
      'rgb(42, 26, 58)',    // #2A1A3A
      'rgb(51, 51, 51)',    // #333333
      'rgb(255, 91, 219)',  // #FF5BDB
      'rgb(22, 18, 59)',    // #16123B
      'rgb(43, 34, 110)',   // #2B226E
    ]);

    const all = document.querySelectorAll('*');
    const violations = [];
    let checkedCount = 0;

    for (const el of all) {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        continue;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) continue;

      checkedCount++;
      const bg = style.backgroundColor;
      if (FORBIDDEN_RGBS.has(bg)) {
        violations.push({
          tag: el.tagName.toLowerCase(),
          bg,
          text: (el.innerText || '').trim().slice(0, 40),
        });
      }
    }

    return { checkedCount, violations };
  });
}

export async function inspectLayoutBounds(page) {
  return page.evaluate(() => {
    const scrollWidth = document.documentElement.scrollWidth;
    const innerWidth = window.innerWidth;
    const hasHorizontalOverflow = scrollWidth > innerWidth + 1;

    const candidates = Array.from(
      document.querySelectorAll('button, [role="button"], a[href], input, textarea, select')
    ).filter((el) => {
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    });

    const overlaps = [];
    for (let i = 0; i < candidates.length; i++) {
      const a = candidates[i];
      const ra = a.getBoundingClientRect();
      for (let j = i + 1; j < candidates.length; j++) {
        const b = candidates[j];
        if (a.contains(b) || b.contains(a)) continue;
        const rb = b.getBoundingClientRect();

        const xOverlap = Math.max(0, Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left));
        const yOverlap = Math.max(0, Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top));
        const area = xOverlap * yOverlap;

        if (area > 4) {
          overlaps.push({
            area: Math.round(area),
            aText: (a.innerText || a.getAttribute('aria-label') || a.getAttribute('placeholder') || a.tagName).trim().slice(0, 30),
            bText: (b.innerText || b.getAttribute('aria-label') || b.getAttribute('placeholder') || b.tagName).trim().slice(0, 30),
          });
        }
      }
    }

    return {
      scrollWidth,
      innerWidth,
      hasHorizontalOverflow,
      interactiveCount: candidates.length,
      overlaps,
    };
  });
}

export async function withIsolatedWebPage(webCtx, fn, viewport = { width: 390, height: 844 }) {
  if (!webCtx || webCtx.prereqError) {
    throw new Error(webCtx?.prereqError || 'Expo Web runtime session is unavailable');
  }
  if (!webCtx.browser || !webCtx.url) {
    throw new Error('Expo Web session missing browser or url');
  }

  const context = await webCtx.browser.newContext({ viewport });
  const page = await context.newPage();
  const collectors = attachPageErrorCollectors(page);
  try {
    await page.goto(`${webCtx.url}/`, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      try {
        window.localStorage.clear();
      } catch {
        // ignore
      }
    });
    return await fn(page, webCtx.url, collectors);
  } finally {
    collectors.detach();
    await context.close();
  }
}

export async function gotoAppRoute(page, baseUrl, routePath) {
  const cleanRoute = routePath.startsWith('/') ? routePath : `/${routePath}`;
  await page.goto(`${baseUrl}${cleanRoute}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(
    () => {
      const root = document.getElementById('root') || document.body;
      return Boolean(root && (root.innerText || '').trim().length > 0);
    },
    { timeout: 15000 }
  );
  // Brief settle for async useEffect renders
  await page.waitForTimeout(250);
}

