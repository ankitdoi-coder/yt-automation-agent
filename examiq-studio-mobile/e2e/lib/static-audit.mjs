import fs from 'node:fs';
import path from 'node:path';

export const DEFAULT_PROJECT_ROOT = path.resolve(import.meta.dirname, '..', '..');

export const LIGHT_STUDIO_TOKENS = {
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceContainer: '#EEF0F8',
  primary: '#5B3DF5',
  text: '#1A1D2E',
  textSecondary: '#6B7280',
  border: '#E5E7EB',
};

export const PRIMARY_FORBIDDEN_HEXES = [
  '#0B0B0B',
  '#1E1E1E',
  '#2A2A2A',
  '#2A1A3A',
  '#333333',
  '#333',
  '#FF5BDB',
  '#16123B',
  '#2B226E',
];

export const SECONDARY_DARK_HEXES = [
  '#1A1A1A',
  '#1A3A2A',
  '#1A2A1A',
  '#3A1A1A',
  '#0E0F1A',
  '#171928',
  '#22253A',
];

export const BUILDER_STEPS = [
  { file: 'topic.tsx', step: 1 },
  { file: 'mode.tsx', step: 2 },
  { file: 'theme.tsx', step: 3 },
  { file: 'review.tsx', step: 4 },
  { file: 'script.tsx', step: 5 },
  { file: 'preview.tsx', step: 6 },
  { file: 'render.tsx', step: 7 },
  { file: 'qa.tsx', step: 8 },
  { file: 'publish.tsx', step: 9 },
];

function walkTsFiles(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'e2e' || entry.name === '.expo' || entry.name === 'dist') {
        continue;
      }
      walkTsFiles(fullPath, results);
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

function readIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return fs.readFileSync(filePath, 'utf8');
}

function findLineNumber(content, index) {
  return content.slice(0, index).split('\n').length;
}

function stripUseThemeDarkColorsBlock(content) {
  return content.replace(/const\s+darkColors\s*=\s*\{[\s\S]*?\};/m, '/* darkColors excluded */');
}

export function checkRule01ThemeTokens(rootDir = DEFAULT_PROJECT_ROOT) {
  const relPath = path.join('hooks', 'useTheme.tsx');
  const fullPath = path.join(rootDir, relPath);
  const content = readIfExists(fullPath);
  const violations = [];

  if (content === null) {
    violations.push({ rule: 'R3-STATIC-01', file: relPath, message: 'hooks/useTheme.tsx is missing' });
    return { rule: 'R3-STATIC-01', passed: false, violations };
  }

  for (const [token, hex] of Object.entries(LIGHT_STUDIO_TOKENS)) {
    const re = new RegExp(`${token}\\s*:\\s*['"]${hex}['"]`, 'i');
    if (!re.test(content)) {
      violations.push({
        rule: 'R3-STATIC-01',
        file: relPath,
        message: `lightColors missing expected token ${token}: '${hex}'`,
      });
    }
  }

  if (!/useState(?:<[^>]+>)?\(\s*['"]light['"]\s*\)/.test(content)) {
    violations.push({
      rule: 'R3-STATIC-01',
      file: relPath,
      message: "ThemeProvider must initialize colorScheme state to 'light'",
    });
  }

  return { rule: 'R3-STATIC-01', passed: violations.length === 0, violations };
}

export function checkRule02ProvidersAndAppConfig(rootDir = DEFAULT_PROJECT_ROOT) {
  const violations = [];

  const providersRel = path.join('providers', 'Providers.tsx');
  const providersText = readIfExists(path.join(rootDir, providersRel));
  if (providersText === null) {
    violations.push({ rule: 'R3-STATIC-02', file: providersRel, message: 'providers/Providers.tsx is missing' });
  } else {
    if (/export\s+(?:function|const)\s+ThemeProvider\b/.test(providersText)) {
      violations.push({
        rule: 'R3-STATIC-02',
        file: providersRel,
        message: 'providers/Providers.tsx must not export competing ThemeProvider',
      });
    }
    if (/export\s+(?:function|const)\s+useTheme\b/.test(providersText)) {
      violations.push({
        rule: 'R3-STATIC-02',
        file: providersRel,
        message: 'providers/Providers.tsx must not export competing useTheme',
      });
    }
    if (/\bdarkColors\b/.test(providersText) || /\blightColors\b/.test(providersText)) {
      violations.push({
        rule: 'R3-STATIC-02',
        file: providersRel,
        message: 'providers/Providers.tsx must not define competing darkColors/lightColors',
      });
    }
  }

  const appJsonText = readIfExists(path.join(rootDir, 'app.json'));
  if (appJsonText === null) {
    violations.push({ rule: 'R3-STATIC-02', file: 'app.json', message: 'app.json is missing' });
  } else {
    try {
      const parsed = JSON.parse(appJsonText);
      const style = parsed?.expo?.userInterfaceStyle;
      if (style !== 'light') {
        violations.push({
          rule: 'R3-STATIC-02',
          file: 'app.json',
          message: `expo.userInterfaceStyle must be "light" (found ${JSON.stringify(style)})`,
        });
      }
    } catch (err) {
      violations.push({ rule: 'R3-STATIC-02', file: 'app.json', message: `Invalid app.json: ${err.message}` });
    }
  }

  const layoutRel = path.join('app', '_layout.tsx');
  const layoutText = readIfExists(path.join(rootDir, layoutRel));
  if (layoutText === null) {
    violations.push({ rule: 'R3-STATIC-02', file: layoutRel, message: 'app/_layout.tsx is missing' });
  } else {
    if (!/#F6F7FB/i.test(layoutText)) {
      violations.push({
        rule: 'R3-STATIC-02',
        file: layoutRel,
        message: 'app/_layout.tsx must configure light #F6F7FB background/contentStyle',
      });
    }
    if (!/<StatusBar[^>]*style=["']dark["']/.test(layoutText)) {
      violations.push({
        rule: 'R3-STATIC-02',
        file: layoutRel,
        message: 'app/_layout.tsx must render <StatusBar style="dark" ... />',
      });
    }
  }

  return { rule: 'R3-STATIC-02', passed: violations.length === 0, violations };
}

export function checkRule03ForbiddenHexes(rootDir = DEFAULT_PROJECT_ROOT) {
  const violations = [];
  const scanRoots = ['app', 'components', 'providers', 'hooks'];
  const files = scanRoots.flatMap((dir) => walkTsFiles(path.join(rootDir, dir)));

  // Match primary forbidden hex literals (including 8-char alpha variants like #FF5BDB20 and #333 without matching #333456)
  const primaryRegex = /(?:#0B0B0B|#1E1E1E|#2A2A2A|#2A1A3A|#333333|#333(?![0-9a-fA-F])|#FF5BDB[0-9a-fA-F]{0,2}|#16123B|#2B226E)(?![0-9a-fA-F])/gi;
  const secondaryRegex = /(?:#1A1A1A|#1A3A2A|#1A2A1A|#3A1A1A|#0E0F1A|#171928|#22253A)(?![0-9a-fA-F])/gi;

  for (const fullPath of files) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    if (relPath === 'constants/themes.ts' || relPath.startsWith('e2e/')) continue;

    const raw = fs.readFileSync(fullPath, 'utf8');
    let match;
    primaryRegex.lastIndex = 0;
    while ((match = primaryRegex.exec(raw)) !== null) {
      violations.push({
        rule: 'R3-STATIC-03',
        file: relPath,
        line: findLineNumber(raw, match.index),
        message: `Forbidden dark/pink literal ${match[0]}`,
      });
    }

    const secondarySource = relPath === 'hooks/useTheme.tsx' ? stripUseThemeDarkColorsBlock(raw) : raw;
    secondaryRegex.lastIndex = 0;
    while ((match = secondaryRegex.exec(secondarySource)) !== null) {
      violations.push({
        rule: 'R3-STATIC-03',
        file: relPath,
        line: findLineNumber(secondarySource, match.index),
        message: `Secondary dark-patch literal ${match[0]}`,
      });
    }
  }

  return { rule: 'R3-STATIC-03', passed: violations.length === 0, violations };
}

export function checkRule04NoSilentStubs(rootDir = DEFAULT_PROJECT_ROOT) {
  const violations = [];
  const files = ['app', 'components'].flatMap((dir) => walkTsFiles(path.join(rootDir, dir)));
  const stubRegex = /\b(?:onPress|onValueChange)\s*=\s*\{\s*\(\s*\)\s*=>\s*\{\s*(?:\/\/[^\n]*)?\s*\}\s*\}/g;

  for (const fullPath of files) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');
    let match;
    stubRegex.lastIndex = 0;
    while ((match = stubRegex.exec(content)) !== null) {
      violations.push({
        rule: 'R3-STATIC-04',
        file: relPath,
        line: findLineNumber(content, match.index),
        message: `Silent no-op handler detected: ${match[0].replace(/\s+/g, ' ')}`,
      });
    }
  }

  return { rule: 'R3-STATIC-04', passed: violations.length === 0, violations };
}

export function checkRule05BuilderHeaders(rootDir = DEFAULT_PROJECT_ROOT) {
  const violations = [];

  for (const { file, step } of BUILDER_STEPS) {
    const relPath = `app/builder/${file}`;
    const fullPath = path.join(rootDir, 'app', 'builder', file);
    const content = readIfExists(fullPath);

    if (content === null) {
      violations.push({ rule: 'R3-STATIC-05', file: relPath, message: `Missing builder route ${relPath}` });
      continue;
    }

    if (!/BuilderHeader/.test(content)) {
      violations.push({ rule: 'R3-STATIC-05', file: relPath, message: `Missing <BuilderHeader> in ${relPath}` });
    } else {
      const headerTagMatch = content.match(/<BuilderHeader[\s\S]*?\/>/);
      if (!headerTagMatch) {
        violations.push({
          rule: 'R3-STATIC-05',
          file: relPath,
          message: `<BuilderHeader ... /> JSX element not found in ${relPath}`,
        });
      } else {
        const tag = headerTagMatch[0];
        if (!new RegExp(`step\\s*=\\s*\\{\\s*${step}\\s*\\}`).test(tag)) {
          violations.push({
            rule: 'R3-STATIC-05',
            file: relPath,
            message: `<BuilderHeader> must pass step={${step}} in ${relPath}`,
          });
        }
        if (!/totalSteps\s*=\s*\{\s*9\s*\}/.test(tag)) {
          violations.push({
            rule: 'R3-STATIC-05',
            file: relPath,
            message: `<BuilderHeader> must pass totalSteps={9} in ${relPath}`,
          });
        }
      }
    }

    if (/Step\s+4\s+of\s+4/i.test(content)) {
      violations.push({
        rule: 'R3-STATIC-05',
        file: relPath,
        message: `Legacy "Step 4 of 4" text found in ${relPath}`,
      });
    }
    if (/\[\s*['"]Topic['"]\s*,\s*['"]Mode['"]\s*,\s*['"]Theme['"]/.test(content)) {
      violations.push({
        rule: 'R3-STATIC-05',
        file: relPath,
        message: `Legacy hardcoded progressLabels bar found in ${relPath}`,
      });
    }
  }

  return { rule: 'R3-STATIC-05', passed: violations.length === 0, violations };
}

export function checkRule06WebSafeIntegrity(rootDir = DEFAULT_PROJECT_ROOT) {
  const violations = [];
  const files = ['app', 'components'].flatMap((dir) => walkTsFiles(path.join(rootDir, dir)));

  for (const fullPath of files) {
    const relPath = path.relative(rootDir, fullPath).replace(/\\/g, '/');
    const content = fs.readFileSync(fullPath, 'utf8');

    const alertMatch = content.match(/\bAlert\.alert\s*\(/);
    if (alertMatch) {
      violations.push({
        rule: 'R3-STATIC-06',
        file: relPath,
        line: findLineNumber(content, alertMatch.index),
        message: 'Raw Alert.alert() call is not web-safe; use cross-platform alert/confirm helper or modal',
      });
    }
  }

  const publishRel = 'app/builder/publish.tsx';
  const publishText = readIfExists(path.join(rootDir, 'app', 'builder', 'publish.tsx'));
  if (publishText !== null) {
    if (/<ScrollView[\s\S]*?<FlatList\b/.test(publishText)) {
      violations.push({
        rule: 'R3-STATIC-06',
        file: publishRel,
        message: 'Nested <FlatList> inside <ScrollView> detected in publish.tsx',
      });
    }
  }

  const platformCheckboxRel = 'components/PlatformCheckbox.tsx';
  const platformCheckboxText = readIfExists(path.join(rootDir, 'components', 'PlatformCheckbox.tsx'));
  if (platformCheckboxText !== null && /<Image[^>]*source\s*=\s*\{\s*icon\s*\}/.test(platformCheckboxText)) {
    violations.push({
      rule: 'R3-STATIC-06',
      file: platformCheckboxRel,
      message: 'PlatformCheckbox passes string icon prop directly into <Image source={icon}>',
    });
  }

  const scriptRel = 'app/builder/script.tsx';
  const scriptText = readIfExists(path.join(rootDir, 'app', 'builder', 'script.tsx'));
  if (scriptText !== null && /<TextInput[\s\S]*?editable\s*=\s*\{\s*false\s*\}/.test(scriptText)) {
    violations.push({
      rule: 'R3-STATIC-06',
      file: scriptRel,
      message: 'script.tsx TextInput has editable={false} (must be editable)',
    });
  }

  const credRel = 'app/settings/credentials.tsx';
  const credText = readIfExists(path.join(rootDir, 'app', 'settings', 'credentials.tsx'));
  if (credText !== null && /['"]•['"]\.repeat\s*\(/.test(credText)) {
    violations.push({
      rule: 'R3-STATIC-06',
      file: credRel,
      message: "credentials.tsx uses '•'.repeat(...) in TextInput value, corrupting masked secret edits",
    });
  }

  return { rule: 'R3-STATIC-06', passed: violations.length === 0, violations };
}

export function runStaticAudit(rootDir = DEFAULT_PROJECT_ROOT) {
  const rules = [
    checkRule01ThemeTokens(rootDir),
    checkRule02ProvidersAndAppConfig(rootDir),
    checkRule03ForbiddenHexes(rootDir),
    checkRule04NoSilentStubs(rootDir),
    checkRule05BuilderHeaders(rootDir),
    checkRule06WebSafeIntegrity(rootDir),
  ];

  const violations = rules.flatMap((r) => r.violations);
  return {
    rootDir,
    passed: violations.length === 0,
    rules,
    violations,
  };
}
