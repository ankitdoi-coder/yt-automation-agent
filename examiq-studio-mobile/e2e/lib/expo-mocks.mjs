import { createRequire } from 'node:module';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

const require = createRequire(import.meta.url);
const tsLoader = require('./ts-loader.cjs');

let state = {
  platformOS: 'android',
  databases: new Map(),
  secureStore: new Map(),
  files: new Map(),
  clipboardText: '',
  alerts: [],
  axiosRequests: [],
  axiosQueue: [],
  axiosHandler: null,
  localStorageMap: new Map(),
};

function installLocalStoragePolyfill() {
  const storage = {
    get length() {
      return state.localStorageMap.size;
    },
    clear() {
      state.localStorageMap.clear();
    },
    getItem(key) {
      return state.localStorageMap.has(String(key)) ? state.localStorageMap.get(String(key)) : null;
    },
    setItem(key, value) {
      state.localStorageMap.set(String(key), String(value));
    },
    removeItem(key) {
      state.localStorageMap.delete(String(key));
    },
    key(index) {
      const keys = Array.from(state.localStorageMap.keys());
      return index >= 0 && index < keys.length ? keys[index] : null;
    },
  };

  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  });
}

function normalizeSqlParams(paramsOrFirst, rest) {
  if (Array.isArray(paramsOrFirst)) {
    return paramsOrFirst.map((v) => (v === undefined ? null : v));
  }
  if (paramsOrFirst === undefined && rest.length === 0) {
    return [];
  }
  return [paramsOrFirst, ...rest].map((v) => (v === undefined ? null : v));
}

function createSqliteWrapper(dbName) {
  let rawDb = state.databases.get(dbName);
  if (!rawDb) {
    rawDb = new DatabaseSync(':memory:');
    state.databases.set(dbName, rawDb);
  }

  return {
    execSync(sql) {
      rawDb.exec(sql);
    },
    runSync(sql, paramsOrFirst, ...rest) {
      const params = normalizeSqlParams(paramsOrFirst, rest);
      const stmt = rawDb.prepare(sql);
      return stmt.run(...params);
    },
    getFirstSync(sql, paramsOrFirst, ...rest) {
      const params = normalizeSqlParams(paramsOrFirst, rest);
      const stmt = rawDb.prepare(sql);
      const row = stmt.get(...params);
      return row ?? null;
    },
    getAllSync(sql, paramsOrFirst, ...rest) {
      const params = normalizeSqlParams(paramsOrFirst, rest);
      const stmt = rawDb.prepare(sql);
      return stmt.all(...params);
    },
    withTransactionSync(fn) {
      rawDb.exec('BEGIN');
      try {
        const res = fn();
        rawDb.exec('COMMIT');
        return res;
      } catch (err) {
        rawDb.exec('ROLLBACK');
        throw err;
      }
    },
    closeSync() {
      if (state.databases.has(dbName)) {
        try {
          rawDb.close();
        } catch {
          // ignore already closed
        }
        state.databases.delete(dbName);
      }
    },
    __raw: rawDb,
  };
}

function createAxiosMock() {
  async function dispatchAxios(method, url, data, config = {}) {
    const reqRecord = {
      method,
      url,
      data,
      headers: config.headers || {},
      baseURL: config.baseURL || '',
      timestamp: Date.now(),
    };
    state.axiosRequests.push(reqRecord);

    if (typeof state.axiosHandler === 'function') {
      return await state.axiosHandler(reqRecord);
    }

    if (state.axiosQueue.length > 0) {
      const next = state.axiosQueue.shift();
      if (typeof next === 'function') {
        return await next(reqRecord);
      }
      if (next && next.error) {
        const err = new Error(next.error.message || 'Mock HTTP error');
        err.response = next.error.response || { status: next.error.status || 500, data: next.error.data || {} };
        throw err;
      }
      return next;
    }

    const err = new Error(`Mock axios: no handler or queued response for ${method} ${url}`);
    err.response = { status: 500, data: { error: { message: 'No mock axios response queued' } } };
    throw err;
  }

  function buildInstance(instanceConfig = {}) {
    const reqInterceptors = [];
    const resInterceptors = [];

    const instance = {
      defaults: { ...instanceConfig },
      interceptors: {
        request: {
          use(onFulfilled, onRejected) {
            reqInterceptors.push({ onFulfilled, onRejected });
            return reqInterceptors.length - 1;
          },
        },
        response: {
          use(onFulfilled, onRejected) {
            resInterceptors.push({ onFulfilled, onRejected });
            return resInterceptors.length - 1;
          },
        },
      },
      async post(url, data, config = {}) {
        const mergedUrl =
          url && (url.startsWith('http://') || url.startsWith('https://'))
            ? url
            : `${instanceConfig.baseURL || ''}${url || ''}`;
        const mergedConfig = {
          ...instanceConfig,
          ...config,
          headers: { ...(instanceConfig.headers || {}), ...(config.headers || {}) },
        };
        try {
          let res = await dispatchAxios('POST', mergedUrl, data, mergedConfig);
          for (const ic of resInterceptors) {
            if (ic.onFulfilled) res = await ic.onFulfilled(res);
          }
          return res;
        } catch (err) {
          for (const ic of resInterceptors) {
            if (ic.onRejected) {
              try {
                await ic.onRejected(err);
              } catch (rejectedErr) {
                err = rejectedErr;
              }
            }
          }
          throw err;
        }
      },
      async get(url, config = {}) {
        const mergedUrl =
          url && (url.startsWith('http://') || url.startsWith('https://'))
            ? url
            : `${instanceConfig.baseURL || ''}${url || ''}`;
        const mergedConfig = {
          ...instanceConfig,
          ...config,
          headers: { ...(instanceConfig.headers || {}), ...(config.headers || {}) },
        };
        return dispatchAxios('GET', mergedUrl, undefined, mergedConfig);
      },
    };
    return instance;
  }

  const root = buildInstance({});
  root.create = (cfg = {}) => buildInstance(cfg);
  root.default = root;
  return root;
}

export function registerExpoMocks(options = {}) {
  state.platformOS = options.platformOS || 'android';
  installLocalStoragePolyfill();

  tsLoader.setMock('expo-sqlite', {
    openDatabaseSync: (name = 'examiq_studio.db') => createSqliteWrapper(name),
  });

  tsLoader.setMock('expo-secure-store', {
    async setItemAsync(key, value) {
      state.secureStore.set(String(key), String(value));
    },
    async getItemAsync(key) {
      return state.secureStore.has(String(key)) ? state.secureStore.get(String(key)) : null;
    },
    async deleteItemAsync(key) {
      state.secureStore.delete(String(key));
    },
  });

  tsLoader.setMock('expo-crypto', {
    CryptoDigestAlgorithm: { SHA256: 'SHA-256', SHA512: 'SHA-512', MD5: 'MD5' },
    CryptoEncoding: { HEX: 'hex', BASE64: 'base64' },
    async digestStringAsync(algorithm, data, opts = {}) {
      const alg = String(algorithm || 'SHA-256').toLowerCase().replace(/[^a-z0-9]/g, '');
      const encoding = opts.encoding === 'base64' ? 'base64' : 'hex';
      return crypto.createHash(alg).update(String(data)).digest(encoding);
    },
    randomUUID() {
      return crypto.randomUUID();
    },
  });

  const fsMock = {
    documentDirectory: 'file:///mock-docs/',
    cacheDirectory: 'file:///mock-cache/',
    EncodingType: { UTF8: 'utf8', Base64: 'base64' },
    async writeAsStringAsync(uri, content) {
      state.files.set(String(uri), String(content));
    },
    async readAsStringAsync(uri) {
      if (!state.files.has(String(uri))) {
        throw new Error(`Mock FS: File not found: ${uri}`);
      }
      return state.files.get(String(uri));
    },
    async getInfoAsync(uri) {
      const exists = state.files.has(String(uri));
      return {
        exists,
        isDirectory: false,
        size: exists ? state.files.get(String(uri)).length : 0,
        uri,
      };
    },
    async makeDirectoryAsync() {},
    async deleteAsync(uri) {
      state.files.delete(String(uri));
    },
    async copyAsync({ from, to }) {
      if (state.files.has(String(from))) {
        state.files.set(String(to), state.files.get(String(from)));
      }
    },
  };
  tsLoader.setMock('expo-file-system', fsMock);
  tsLoader.setMock('expo-file-system/legacy', fsMock);

  tsLoader.setMock('expo-clipboard', {
    async setStringAsync(text) {
      state.clipboardText = String(text);
    },
    async getStringAsync() {
      return state.clipboardText;
    },
  });

  tsLoader.setMock('expo-web-browser', {
    async openAuthSessionAsync(url) {
      return { type: 'cancel', url };
    },
    async openBrowserAsync() {
      return { type: 'opened' };
    },
  });

  const Platform = {
    get OS() {
      return state.platformOS;
    },
    set OS(val) {
      state.platformOS = val;
    },
    select(obj) {
      if (!obj || typeof obj !== 'object') return undefined;
      if (Object.prototype.hasOwnProperty.call(obj, state.platformOS)) {
        return obj[state.platformOS];
      }
      return obj.default;
    },
  };

  tsLoader.setMock('react-native', {
    Platform,
    Alert: {
      alert(title, message, buttons) {
        state.alerts.push({ title, message, buttons });
      },
    },
    Dimensions: {
      get: () => ({ width: 390, height: 844, scale: 3, fontScale: 1 }),
    },
    PixelRatio: {
      get: () => 3,
      roundToNearestPixel: (n) => Math.round(n),
    },
    StyleSheet: {
      create: (styles) => styles,
      flatten: (s) => s,
    },
  });

  tsLoader.setMock('@shopify/react-native-skia', {
    Skia: {
      Surface: { MakeOffscreen: () => null },
      Paint: () => ({}),
      Color: (c) => c,
      Font: () => ({}),
    },
    Canvas: () => null,
  });

  tsLoader.setMock('axios', createAxiosMock());
}

export function resetMocks(options = {}) {
  for (const [, rawDb] of state.databases.entries()) {
    try {
      rawDb.close();
    } catch {
      // ignore
    }
  }
  state = {
    platformOS: options.platformOS || 'android',
    databases: new Map(),
    secureStore: new Map(),
    files: new Map(),
    clipboardText: '',
    alerts: [],
    axiosRequests: [],
    axiosQueue: [],
    axiosHandler: null,
    localStorageMap: new Map(),
  };
  tsLoader.resetAppModuleCache();
  registerExpoMocks(options);
}

export function setPlatformOS(os) {
  state.platformOS = os;
}

export function seedSecureStore(entries = {}) {
  for (const [k, v] of Object.entries(entries)) {
    state.secureStore.set(String(k), String(v));
  }
}

export function getSecureStoreSnapshot() {
  return Object.fromEntries(state.secureStore.entries());
}

export function getClipboardText() {
  return state.clipboardText;
}

export function getRecordedAlerts() {
  return [...state.alerts];
}

export function getAxiosRequests() {
  return [...state.axiosRequests];
}

export function queueAxiosResponses(responses = []) {
  state.axiosQueue.push(...responses);
}

export function setAxiosHandler(fn) {
  state.axiosHandler = fn;
}

export function resetAxiosMock() {
  state.axiosRequests = [];
  state.axiosQueue = [];
  state.axiosHandler = null;
}

export function seedLegacyProjectsSchema(dbName = 'examiq_studio.db', legacyRow = null) {
  const wrapper = createSqliteWrapper(dbName);
  wrapper.execSync(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      mode TEXT NOT NULL,
      tone TEXT NOT NULL,
      length TEXT NOT NULL,
      theme TEXT NOT NULL,
      output_profile TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      questions_json TEXT,
      scenes_json TEXT,
      output_mp4_path TEXT,
      thumbnail_path TEXT,
      srt_path TEXT,
      voice_script TEXT,
      intro_text TEXT,
      comment_challenge_last INTEGER DEFAULT 1,
      target_duration_sec INTEGER DEFAULT 0,
      actual_duration_sec INTEGER DEFAULT 0,
      total_questions INTEGER DEFAULT 0,
      metadata_json TEXT,
      created_at_epoch_ms INTEGER NOT NULL,
      updated_at_epoch_ms INTEGER NOT NULL
    );
  `);

  if (legacyRow) {
    wrapper.runSync(
      `INSERT INTO projects (
        id, title, topic, mode, tone, length, theme, output_profile, status,
        questions_json, scenes_json, output_mp4_path, thumbnail_path, srt_path,
        voice_script, intro_text, comment_challenge_last, target_duration_sec,
        actual_duration_sec, total_questions, metadata_json,
        created_at_epoch_ms, updated_at_epoch_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        legacyRow.id,
        legacyRow.title || 'Legacy Quiz',
        legacyRow.topic || 'Indian History',
        legacyRow.mode || 'quiz',
        legacyRow.tone || 'dramatic_countdown',
        legacyRow.length || 'medium',
        legacyRow.theme || 'bright-mcq',
        legacyRow.outputProfile || 'shorts-9x16',
        legacyRow.status || 'draft',
        JSON.stringify(legacyRow.questions || []),
        JSON.stringify(legacyRow.scenes || []),
        null,
        null,
        null,
        legacyRow.voiceScript ?? null,
        legacyRow.introText ?? null,
        1,
        0,
        0,
        legacyRow.totalQuestions ?? 20,
        null,
        legacyRow.createdAtEpochMs || Date.now(),
        legacyRow.updatedAtEpochMs || Date.now(),
      ]
    );
  }
  return wrapper;
}

export function getRawDatabase(dbName = 'examiq_studio.db') {
  return state.databases.get(dbName) || null;
}

export function loadAppModule(relPath) {
  return tsLoader.loadTsModule(relPath);
}

export const PROJECT_ROOT = tsLoader.PROJECT_ROOT;
