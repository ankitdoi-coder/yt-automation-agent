'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');

const mockRegistry = new Map();
let hooksInstalled = false;
const originalResolveFilename = Module._resolveFilename;
const originalLoad = Module._load;

function resolveWithExtensions(candidatePath) {
  const extensions = ['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.json'];
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isFile()) {
    return candidatePath;
  }
  for (const ext of extensions) {
    const withExt = candidatePath + ext;
    if (fs.existsSync(withExt) && fs.statSync(withExt).isFile()) {
      return withExt;
    }
  }
  if (fs.existsSync(candidatePath) && fs.statSync(candidatePath).isDirectory()) {
    for (const ext of extensions) {
      const idxPath = path.join(candidatePath, 'index' + ext);
      if (fs.existsSync(idxPath) && fs.statSync(idxPath).isFile()) {
        return idxPath;
      }
    }
  }
  return null;
}

function compileTypeScriptFile(moduleObj, filename, isTsx) {
  const source = fs.readFileSync(filename, 'utf8');
  const transpiled = ts.transpileModule(source, {
    fileName: filename,
    reportDiagnostics: false,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: isTsx ? ts.JsxEmit.ReactJSX : ts.JsxEmit.None,
      esModuleInterop: true,
      allowSyntheticDefaultImports: true,
      resolveJsonModule: true,
      isolatedModules: true,
      skipLibCheck: true,
    },
  });
  moduleObj._compile(transpiled.outputText, filename);
}

function installHooks() {
  if (hooksInstalled) return;
  hooksInstalled = true;

  require.extensions['.ts'] = function compileTs(moduleObj, filename) {
    compileTypeScriptFile(moduleObj, filename, false);
  };

  require.extensions['.tsx'] = function compileTsx(moduleObj, filename) {
    compileTypeScriptFile(moduleObj, filename, true);
  };

  for (const assetExt of ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ttf', '.otf', '.woff', '.woff2', '.mp3', '.wav']) {
    require.extensions[assetExt] = function loadAsset(moduleObj, filename) {
      moduleObj.exports = filename;
    };
  }

  Module._resolveFilename = function customResolve(request, parent, isMain, options) {
    if (mockRegistry.has(request)) {
      return `__mock__:${request}`;
    }

    if (request.startsWith('@/')) {
      const target = path.join(PROJECT_ROOT, request.slice(2));
      const resolved = resolveWithExtensions(target);
      if (resolved) return resolved;
    }

    if ((request.startsWith('./') || request.startsWith('../')) && parent && parent.filename) {
      const baseDir = path.dirname(parent.filename);
      const target = path.resolve(baseDir, request);
      const resolved = resolveWithExtensions(target);
      if (resolved) return resolved;
    }

    return originalResolveFilename.call(this, request, parent, isMain, options);
  };

  Module._load = function customLoad(request, parent, isMain) {
    if (mockRegistry.has(request)) {
      return mockRegistry.get(request);
    }
    if (typeof request === 'string' && request.startsWith('__mock__:')) {
      const key = request.slice('__mock__:'.length);
      return mockRegistry.get(key);
    }
    return originalLoad.call(this, request, parent, isMain);
  };
}

function setMock(specifier, exportsObj) {
  installHooks();
  mockRegistry.set(specifier, exportsObj);
}

function deleteMock(specifier) {
  mockRegistry.delete(specifier);
}

function clearMocks() {
  mockRegistry.clear();
}

function getMock(specifier) {
  return mockRegistry.get(specifier);
}

function resetAppModuleCache() {
  const appDirs = ['services', 'stores', 'constants', 'hooks', 'utils', 'types', 'app', 'components', 'providers'];
  const prefixes = appDirs.map((d) => path.join(PROJECT_ROOT, d) + path.sep);
  for (const key of Object.keys(require.cache)) {
    const normalized = path.normalize(key);
    if (prefixes.some((p) => normalized.startsWith(p))) {
      delete require.cache[key];
    }
  }
}

function loadTsModule(relOrAbsPath) {
  installHooks();
  const target = path.isAbsolute(relOrAbsPath)
    ? relOrAbsPath
    : path.join(PROJECT_ROOT, relOrAbsPath);
  const resolved = resolveWithExtensions(target);
  if (!resolved) {
    throw new Error(`ts-loader: Cannot resolve module '${relOrAbsPath}' (resolved base '${target}')`);
  }
  return require(resolved);
}

installHooks();

module.exports = {
  PROJECT_ROOT,
  installHooks,
  setMock,
  deleteMock,
  clearMocks,
  getMock,
  resetAppModuleCache,
  loadTsModule,
  resolveWithExtensions,
};
