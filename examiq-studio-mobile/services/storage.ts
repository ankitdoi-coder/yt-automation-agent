import { Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { SQLiteDatabase } from 'expo-sqlite';
import { getCredentialKeyByEnvName } from '@/constants/credentials';
import {
  VideoProject,
  QuizQuestion,
  SceneItem,
  RenderJob,
  PublishReceipt,
  ExperimentEntity,
  AnalyticsEntity,
  ChannelEntity,
  ProjectStatus,
  ProjectWorkflow,
  SemiProjectState,
  CredentialGroup,
  QuizLanguageCode,
  QuizDifficulty,
} from '@/types';
export type { VideoProject, ProjectStatus, PublishReceipt, RenderJob } from '@/types';

/**
 * Storage Service - SecureStore for credentials + SQLite for app data
 * Includes Platform.OS === 'web' in-memory/localStorage fallback.
 */

const isWeb = Platform.OS === 'web';
const WEB_DB_KEY = 'examiq_studio_web_db_v1';
const WEB_SECURE_KEY = 'examiq_studio_web_secure_v1';

function getNativeSQLite(): typeof import('expo-sqlite') {
  return Platform.select({
    web: (): typeof import('expo-sqlite') => {
      throw new Error('Native SQLite is not used on web');
    },
    default: (): typeof import('expo-sqlite') => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      return require('expo-sqlite');
    },
  })();
}

function getNativeSecureStore(): typeof import('expo-secure-store') {
  return Platform.select({
    web: (): typeof import('expo-secure-store') => {
      throw new Error('Native SecureStore is not used on web');
    },
    default: (): typeof import('expo-secure-store') => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      return require('expo-secure-store');
    },
  })();
}

// ==================== Web Fallback Store ====================

type WebPublishRecord = PublishReceipt & {
  id?: string;
  projectId: string;
  title?: string;
  description?: string;
  tags?: string[];
  privacyStatus?: string;
  scheduledPublishAtIso?: string;
  success?: boolean;
  errorMessage?: string;
  warnings?: string[];
};

interface WebDbState {
  projects: VideoProject[];
  quizQuestions: Record<string, QuizQuestion[]>;
  scenes: Record<string, SceneItem[]>;
  renderJobs: RenderJob[];
  publishHistory: WebPublishRecord[];
  credentialsMeta: Record<string, { key: string; groupName: string; isSensitive: number; updatedAtEpochMs: number }>;
  experiments: ExperimentEntity[];
  analytics: AnalyticsEntity[];
  channels: Record<string, ChannelEntity>;
}

const createEmptyWebDb = (): WebDbState => ({
  projects: [],
  quizQuestions: {},
  scenes: {},
  renderJobs: [],
  publishHistory: [],
  credentialsMeta: {},
  experiments: [],
  analytics: [],
  channels: {},
});

let webDbMemory: WebDbState = createEmptyWebDb();
let webSecureMemory: Record<string, string> = {};

function getWebStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore restricted localStorage access
  }
  return null;
}

function readWebDb(): WebDbState {
  const storage = getWebStorage();
  if (storage) {
    try {
      const raw = storage.getItem(WEB_DB_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<WebDbState>;
        webDbMemory = {
          ...createEmptyWebDb(),
          ...parsed,
          projects: Array.isArray(parsed.projects) ? parsed.projects : [],
          quizQuestions: parsed.quizQuestions ?? {},
          scenes: parsed.scenes ?? {},
          renderJobs: Array.isArray(parsed.renderJobs) ? parsed.renderJobs : [],
          publishHistory: Array.isArray(parsed.publishHistory) ? parsed.publishHistory : [],
          credentialsMeta: parsed.credentialsMeta ?? {},
          experiments: Array.isArray(parsed.experiments) ? parsed.experiments : [],
          analytics: Array.isArray(parsed.analytics) ? parsed.analytics : [],
          channels: parsed.channels ?? {},
        };
      }
    } catch {
      // Fallback to in-memory state if JSON/storage fails
    }
  }
  return webDbMemory;
}

function writeWebDb(state: WebDbState): void {
  webDbMemory = state;
  const storage = getWebStorage();
  if (storage) {
    try {
      storage.setItem(WEB_DB_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota/storage errors
    }
  }
}

function readWebSecure(): Record<string, string> {
  if (isWeb) return webSecureMemory;
  const storage = getWebStorage();
  if (storage) {
    try {
      const raw = storage.getItem(WEB_SECURE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          webSecureMemory = parsed as Record<string, string>;
        }
      }
    } catch {
      // Fallback to in-memory store
    }
  }
  return webSecureMemory;
}

function writeWebSecure(data: Record<string, string>): void {
  webSecureMemory = data;
  if (isWeb) return;
  const storage = getWebStorage();
  if (storage) {
    try {
      storage.setItem(WEB_SECURE_KEY, JSON.stringify(data));
    } catch {
      // Ignore quota/storage errors
    }
  }
}

function normalizeProject(project: VideoProject): VideoProject {
  return {
    ...project,
    ownerKey: project.ownerKey ?? undefined,
    languageCode: (project.languageCode || 'hi') as QuizLanguageCode,
    category: project.category ?? 'General Knowledge',
    difficulty: (project.difficulty ?? 'easy') as QuizDifficulty,
    questions: Array.isArray(project.questions) ? project.questions : [],
    scenes: Array.isArray(project.scenes) ? project.scenes : [],
    outputMp4Path: project.outputMp4Path ?? undefined,
    thumbnailPath: project.thumbnailPath ?? undefined,
    srtPath: project.srtPath ?? undefined,
    voiceScript: project.voiceScript ?? undefined,
    introText: project.introText ?? undefined,
    targetDurationSec: project.targetDurationSec ?? undefined,
    actualDurationSec: project.actualDurationSec ?? undefined,
    metadataJson: project.metadataJson ?? undefined,
    workflow: (project.workflow === 'semi' ? 'semi' : 'full_ai') as ProjectWorkflow,
    semiState: project.semiState ?? undefined,
  };
}

// ==================== SQLite Database ====================

let db: SQLiteDatabase | null = null;
let activeOwnerKey = '__unassigned__';
let activeOwnerRole: 'admin' | 'user' = 'user';

export function setActiveProjectOwner(ownerKey: string | null, role: 'admin' | 'user' = 'user'): void {
  activeOwnerRole = role;
  activeOwnerKey = role === 'admin'
    ? '__admin__'
    : ownerKey
      ? ownerKey.trim().toLowerCase()
      : '__signed_out__';
}

function projectVisibleToActiveOwner(ownerKey: string | null | undefined): boolean {
  if (activeOwnerRole === 'admin') return ownerKey == null || ownerKey === '__admin__';
  return Boolean(ownerKey && ownerKey === activeOwnerKey);
}

export function getDatabase(): SQLiteDatabase {
  if (isWeb) {
    throw new Error('Native SQLite is not used on web');
  }
  if (!db) {
    db = getNativeSQLite().openDatabaseSync('examiq_studio.db');
    initializeDatabase(db);
  }
  return db;
}

function initializeDatabase(database: SQLiteDatabase): void {
  database.execSync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
  `);

  // Projects table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      owner_key TEXT,
      title TEXT NOT NULL,
      topic TEXT NOT NULL,
      mode TEXT NOT NULL,
      tone TEXT NOT NULL,
      length TEXT NOT NULL,
      theme TEXT NOT NULL,
      output_profile TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      language_code TEXT DEFAULT 'hi',
      category TEXT DEFAULT 'General Knowledge',
      difficulty TEXT DEFAULT 'easy',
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
      workflow TEXT DEFAULT 'full_ai',
      semi_state_json TEXT,
      created_at_epoch_ms INTEGER NOT NULL,
      updated_at_epoch_ms INTEGER NOT NULL
    );
  `);

  // Idempotent migration for existing databases missing new columns
  const projectCols = database.getAllSync('PRAGMA table_info(projects)') as Array<{ name: string }>;
  const colNames = new Set(projectCols.map(c => c.name));
  if (!colNames.has('owner_key')) {
    database.execSync('ALTER TABLE projects ADD COLUMN owner_key TEXT;');
  }
  if (!colNames.has('language_code')) {
    database.execSync("ALTER TABLE projects ADD COLUMN language_code TEXT DEFAULT 'hi';");
  }
  if (!colNames.has('category')) {
    database.execSync("ALTER TABLE projects ADD COLUMN category TEXT DEFAULT 'General Knowledge';");
  }
  if (!colNames.has('difficulty')) {
    database.execSync("ALTER TABLE projects ADD COLUMN difficulty TEXT DEFAULT 'easy';");
  }
  if (!colNames.has('workflow')) {
    database.execSync("ALTER TABLE projects ADD COLUMN workflow TEXT DEFAULT 'full_ai';");
  }
  if (!colNames.has('semi_state_json')) {
    database.execSync("ALTER TABLE projects ADD COLUMN semi_state_json TEXT;");
  }

  // Quiz Questions table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS quiz_questions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      question_index INTEGER NOT NULL,
      question TEXT NOT NULL,
      options_json TEXT NOT NULL,
      answer_index INTEGER NOT NULL,
      explanation TEXT DEFAULT '',
      category TEXT DEFAULT 'General',
      difficulty TEXT DEFAULT 'medium',
      source TEXT DEFAULT '',
      visual_prompt TEXT,
      is_comment_challenge INTEGER DEFAULT 0,
      verified INTEGER DEFAULT 0,
      created_at_epoch_ms INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_quiz_questions_project ON quiz_questions(project_id);
  `);

  // Scenes table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS scenes (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      scene_index INTEGER NOT NULL,
      slide_kind TEXT NOT NULL,
      narration_text TEXT NOT NULL,
      visual_prompt TEXT,
      image_file_path TEXT,
      video_clip_file_path TEXT,
      slide_png_file_path TEXT,
      duration_ms INTEGER DEFAULT 0,
      locked INTEGER DEFAULT 0,
      created_at_epoch_ms INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_scenes_project ON scenes(project_id);
  `);

  // Render Jobs table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS render_jobs (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      progress REAL DEFAULT 0,
      current_step TEXT DEFAULT '',
      error_message TEXT,
      output_file_path TEXT,
      qa_report_json TEXT,
      started_at_epoch_ms INTEGER DEFAULT 0,
      completed_at_epoch_ms INTEGER DEFAULT 0,
      created_at_epoch_ms INTEGER NOT NULL,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
  `);

  // Publish History table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS publish_history (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL,
      platform TEXT NOT NULL,
      remote_id TEXT NOT NULL,
      remote_url TEXT,
      title TEXT NOT NULL,
      description TEXT,
      tags_json TEXT,
      privacy_status TEXT NOT NULL,
      scheduled_publish_at_iso TEXT,
      comment_posted_id TEXT,
      published_at_epoch_ms INTEGER NOT NULL,
      success INTEGER DEFAULT 1,
      error_message TEXT,
      warnings_json TEXT,
      FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_publish_history_project ON publish_history(project_id);
    CREATE INDEX IF NOT EXISTS idx_publish_history_platform ON publish_history(platform);
  `);

  // Credentials table (encrypted values stored in SecureStore, metadata here)
  database.execSync(`
    CREATE TABLE IF NOT EXISTS credentials (
      key TEXT PRIMARY KEY,
      group_name TEXT NOT NULL,
      is_sensitive INTEGER DEFAULT 1,
      updated_at_epoch_ms INTEGER NOT NULL
    );
  `);

  // Experiments table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS experiments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      hypothesis TEXT NOT NULL,
      variant_a_json TEXT NOT NULL,
      variant_b_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'running',
      start_date_epoch_ms INTEGER NOT NULL,
      end_date_epoch_ms INTEGER,
      results_json TEXT,
      decision TEXT,
      created_at_epoch_ms INTEGER NOT NULL
    );
  `);

  // Analytics table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS analytics (
      id TEXT PRIMARY KEY,
      date TEXT NOT NULL,
      metric_name TEXT NOT NULL,
      metric_value REAL NOT NULL,
      platform TEXT,
      project_id TEXT,
      metadata_json TEXT,
      created_at_epoch_ms INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_analytics_date ON analytics(date);
    CREATE INDEX IF NOT EXISTS idx_analytics_metric ON analytics(metric_name);
  `);

  // Channels table
  database.execSync(`
    CREATE TABLE IF NOT EXISTS channels (
      id TEXT PRIMARY KEY DEFAULT 'default',
      name TEXT NOT NULL,
      description TEXT,
      default_category_id TEXT DEFAULT '27',
      default_privacy TEXT DEFAULT 'private',
      website_url TEXT,
      business_email TEXT,
      competitor_channels_json TEXT,
      target_audience TEXT,
      posting_frequency TEXT DEFAULT 'daily',
      preferred_post_time TEXT DEFAULT '14:00',
      updated_at_epoch_ms INTEGER NOT NULL
    );
  `);
}

// ==================== SecureStore Wrapper ====================

const CREDENTIAL_PREFIX = 'cred_';
const OAUTH_PREFIX = 'oauth_';

const INFRASTRUCTURE_KEYS = new Set([
  'SERVER_URL',
  'SERVER_TOKEN',
  'AUTH_TOKEN',
  'AUTH_USER',
  'mock_users',
  'current_user',
]);

function ownerScopedKey(key: string): string {
  if (INFRASTRUCTURE_KEYS.has(key) || activeOwnerKey === '__signed_out__' || activeOwnerKey === '__unassigned__') {
    return key;
  }
  return `${activeOwnerKey}__${key}`;
}

export const secureStorage = {
  setActiveOwner(ownerKey: string | null, role: 'admin' | 'user' = 'user'): void {
    setActiveProjectOwner(ownerKey, role);
  },
  async setCredential(key: string, value: string): Promise<void> {
    const ownerScopedKeyName = ownerScopedKey(key);
    if (isWeb) {
      const store = { ...readWebSecure(), [`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`]: value };
      writeWebSecure(store);
      const webDb = readWebDb();
      webDb.credentialsMeta[ownerScopedKeyName] = {
        key,
        groupName: getCredentialGroup(key),
        isSensitive: 1,
        updatedAtEpochMs: Date.now(),
      };
      writeWebDb(webDb);
      return;
    }

    await getNativeSecureStore().setItemAsync(`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`, value);
    // Update metadata in SQLite
    const database = getDatabase();
    database.runSync(
      'INSERT OR REPLACE INTO credentials (key, group_name, is_sensitive, updated_at_epoch_ms) VALUES (?, ?, ?, ?)',
      [ownerScopedKeyName, getCredentialGroup(key), 1, Date.now()]
    );
  },

  async getCredential(key: string): Promise<string | null> {
    const ownerScopedKeyName = ownerScopedKey(key);
    if (isWeb) {
      const store = readWebSecure();
      return store[`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`] ?? null;
    }
    return getNativeSecureStore().getItemAsync(`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`);
  },

  async deleteCredential(key: string): Promise<void> {
    const ownerScopedKeyName = ownerScopedKey(key);
    if (isWeb) {
      const store = { ...readWebSecure() };
      delete store[`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`];
      writeWebSecure(store);
      const webDb = readWebDb();
      delete webDb.credentialsMeta[ownerScopedKeyName];
      writeWebDb(webDb);
      return;
    }
    await getNativeSecureStore().deleteItemAsync(`${CREDENTIAL_PREFIX}${ownerScopedKeyName}`);
    const database = getDatabase();
    database.runSync('DELETE FROM credentials WHERE key = ?', [ownerScopedKeyName]);
  },

  async getAllCredentials(): Promise<Record<string, string>> {
    if (isWeb) {
      const store = readWebSecure();
      const result: Record<string, string> = {};
      const ownerPrefix = `${activeOwnerKey}__`;
      for (const [storageKey, value] of Object.entries(store)) {
        if (storageKey.startsWith(CREDENTIAL_PREFIX) && value) {
          const key = storageKey.slice(CREDENTIAL_PREFIX.length);
          if (activeOwnerRole === 'admin') {
            result[key] = value;
          } else if (key.startsWith(ownerPrefix)) {
            result[key.slice(ownerPrefix.length)] = value;
          }
        }
      }
      return result;
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT key FROM credentials') as Array<{ key: string }>;
    const result: Record<string, string> = {};
    const secureStore = getNativeSecureStore();
    const ownerPrefix = `${activeOwnerKey}__`;
    for (const row of rows) {
      if (activeOwnerRole !== 'admin' && !row.key.startsWith(ownerPrefix)) continue;
      const value = await secureStore.getItemAsync(`${CREDENTIAL_PREFIX}${row.key}`);
      if (value) {
        result[activeOwnerRole === 'admin' ? row.key : row.key.slice(ownerPrefix.length)] = value;
      }
    }
    return result;
  },

  async setOAuthTokens(platform: string, tokens: any): Promise<void> {
    const scopedPlatform = `${activeOwnerRole === 'admin' ? '__admin__' : activeOwnerKey}__${platform}`;
    if (isWeb) {
      const store = { ...readWebSecure(), [`${OAUTH_PREFIX}${scopedPlatform}`]: JSON.stringify(tokens) };
      writeWebSecure(store);
      return;
    }
    await getNativeSecureStore().setItemAsync(`${OAUTH_PREFIX}${scopedPlatform}`, JSON.stringify(tokens));
  },

  async getOAuthTokens(platform: string): Promise<any | null> {
    const scopedPlatform = `${activeOwnerRole === 'admin' ? '__admin__' : activeOwnerKey}__${platform}`;
    if (isWeb) {
      const json = readWebSecure()[`${OAUTH_PREFIX}${scopedPlatform}`];
      return json ? JSON.parse(json) : null;
    }
    const json = await getNativeSecureStore().getItemAsync(`${OAUTH_PREFIX}${scopedPlatform}`);
    return json ? JSON.parse(json) : null;
  },

  async clearOAuthTokens(platform: string): Promise<void> {
    const scopedPlatform = `${activeOwnerRole === 'admin' ? '__admin__' : activeOwnerKey}__${platform}`;
    if (isWeb) {
      const store = { ...readWebSecure() };
      delete store[`${OAUTH_PREFIX}${scopedPlatform}`];
      writeWebSecure(store);
      return;
    }
    await getNativeSecureStore().deleteItemAsync(`${OAUTH_PREFIX}${scopedPlatform}`);
  },

  async exportCredentials(password: string): Promise<string> {
    const credentials = await this.getAllCredentials();
    const json = JSON.stringify(credentials);
    // Encrypt with password (simplified - use proper crypto in production)
    const encrypted = await Crypto.digestStringAsync(
      'SHA-256' as any,
      password + json,
      { encoding: 'hex' as any }
    );
    return JSON.stringify({ data: json, hash: encrypted });
  },

  async importCredentials(password: string, encryptedData: string): Promise<boolean> {
    try {
      const { data, hash } = JSON.parse(encryptedData);
      const verifyHash = await Crypto.digestStringAsync(
        'SHA-256' as any,
        password + data,
        { encoding: 'hex' as any }
      );
      if (hash !== verifyHash) return false;

      const credentials = JSON.parse(data);
      for (const [key, value] of Object.entries(credentials)) {
        await this.setCredential(key, String(value));
      }
      return true;
    } catch {
      return false;
    }
  },
};

const LEGACY_CREDENTIAL_GROUPS: Record<string, CredentialGroup> = {
  // AI Text
  gemini_api_key: 'ai_text',
  openai_api_key: 'ai_text',
  openrouter_api_key: 'ai_text',
  kimi_api_key: 'ai_text',
  moonshot_api_key: 'ai_text',
  mimo_api_key: 'ai_text',
  glm_api_key: 'ai_text',
  // TTS
  elevenlabs_api_key: 'tts',
  elevenlabs_voice_id: 'tts',
  azure_speech_key: 'tts',
  azure_speech_region: 'tts',
  pollinations_api_key: 'tts',
  freetts_api_key: 'tts',
  // Image/Video
  hf_token: 'ai_image',
  huggingface_api_key: 'ai_image',
  ai_horde_api_key: 'ai_image',
  replicate_api_token: 'ai_video',
  replicate_api_key: 'ai_video',
  minimax_api_key: 'ai_video',
  kling_access_key: 'ai_video',
  kling_secret_key: 'ai_video',
  dashscope_api_key: 'ai_video',
  // YouTube
  youtube_oauth_client_id: 'youtube',
  youtube_oauth_client_secret: 'youtube',
  youtube_oauth_access_token: 'youtube',
  youtube_oauth_refresh_token: 'youtube',
  youtube_oauth_expiry_ms: 'youtube',
  youtube_data_api_key: 'youtube',
  // Meta
  meta_fb_app_id: 'meta_facebook',
  meta_fb_app_secret: 'meta_facebook',
  meta_fb_page_id: 'meta_facebook',
  meta_fb_page_access_token: 'meta_facebook',
  fb_app_id: 'meta_facebook',
  fb_app_secret: 'meta_facebook',
  fb_page_id: 'meta_facebook',
  fb_page_access_token: 'meta_facebook',
  meta_ig_business_account_id: 'meta_instagram',
  meta_ig_user_access_token: 'meta_instagram',
  ig_business_account_id: 'meta_instagram',
  ig_user_access_token: 'meta_instagram',
  // Zernio
  zernio_api_key: 'zernio',
  zernio_facebook_account_id: 'zernio',
  zernio_instagram_account_id: 'zernio',
  // Webhooks
  telegram_bot_token: 'delivery_webhook',
  telegram_chat_id: 'delivery_webhook',
  notification_webhook_url: 'delivery_webhook',
};

export function getCredentialGroup(key: string): string {
  const normalizedUpper = key.trim().toUpperCase();
  const meta = getCredentialKeyByEnvName(normalizedUpper);
  if (meta) {
    return meta.group;
  }
  const normalizedLower = key.trim().toLowerCase();
  return LEGACY_CREDENTIAL_GROUPS[normalizedLower] || 'unknown';
}

// ==================== Repository Functions ====================

export const projectRepository = {
  create(project: VideoProject): void {
    const normalized = normalizeProject({
      ...project,
      ownerKey: activeOwnerRole === 'admin' ? '__admin__' : activeOwnerKey,
    });
    if (isWeb) {
      const webDb = readWebDb();
      const idx = webDb.projects.findIndex(p => p.id === normalized.id);
      if (idx >= 0) {
        webDb.projects[idx] = normalized;
      } else {
        webDb.projects.push(normalized);
      }
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT INTO projects (
        id, owner_key, title, topic, mode, tone, length, theme, output_profile, status,
        language_code, category, difficulty,
        questions_json, scenes_json, output_mp4_path, thumbnail_path, srt_path,
        voice_script, intro_text, comment_challenge_last, target_duration_sec,
        actual_duration_sec, total_questions, metadata_json, workflow, semi_state_json,
        created_at_epoch_ms, updated_at_epoch_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalized.id, normalized.ownerKey ?? null, normalized.title, normalized.topic, normalized.mode, normalized.tone,
        normalized.length, normalized.theme, normalized.outputProfile, normalized.status,
        normalized.languageCode || 'hi', normalized.category ?? 'General Knowledge', normalized.difficulty ?? 'easy',
        JSON.stringify(normalized.questions), JSON.stringify(normalized.scenes),
        normalized.outputMp4Path ?? null, normalized.thumbnailPath ?? null, normalized.srtPath ?? null,
        normalized.voiceScript ?? null, normalized.introText ?? null, normalized.commentChallengeLast ? 1 : 0,
        normalized.targetDurationSec ?? null, normalized.actualDurationSec ?? null, normalized.totalQuestions,
        normalized.metadataJson ?? null, normalized.workflow ?? 'full_ai',
        normalized.semiState ? JSON.stringify(normalized.semiState) : null,
        normalized.createdAtEpochMs, normalized.updatedAtEpochMs,
      ]
    );
  },

  getById(id: string): VideoProject | null {
    if (isWeb) {
      const webDb = readWebDb();
      const found = webDb.projects.find(p => p.id === id);
      return found && projectVisibleToActiveOwner(found.ownerKey) ? normalizeProject(found) : null;
    }

    const database = getDatabase();
    const row = database.getFirstSync('SELECT * FROM projects WHERE id = ?', [id]) as any;
    return row && projectVisibleToActiveOwner(row.owner_key) ? mapRowToProject(row) : null;
  },

  getAll(): VideoProject[] {
    if (isWeb) {
      const webDb = readWebDb();
      return [...webDb.projects]
        .filter(p => projectVisibleToActiveOwner(p.ownerKey))
        .sort((a, b) => b.createdAtEpochMs - a.createdAtEpochMs)
        .map(normalizeProject);
    }

    const database = getDatabase();
    const rows = activeOwnerRole === 'admin'
      ? database.getAllSync("SELECT * FROM projects WHERE owner_key IS NULL OR owner_key = '__admin__' ORDER BY created_at_epoch_ms DESC")
      : database.getAllSync('SELECT * FROM projects WHERE owner_key = ? ORDER BY created_at_epoch_ms DESC', [activeOwnerKey]);
    return rows.map(mapRowToProject);
  },

  getByStatus(status: ProjectStatus): VideoProject[] {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.projects
        .filter(p => projectVisibleToActiveOwner(p.ownerKey) && p.status === status)
        .sort((a, b) => b.createdAtEpochMs - a.createdAtEpochMs)
        .map(normalizeProject);
    }

    const database = getDatabase();
    const rows = activeOwnerRole === 'admin'
      ? database.getAllSync("SELECT * FROM projects WHERE status = ? AND (owner_key IS NULL OR owner_key = '__admin__') ORDER BY created_at_epoch_ms DESC", [status])
      : database.getAllSync('SELECT * FROM projects WHERE status = ? AND owner_key = ? ORDER BY created_at_epoch_ms DESC', [status, activeOwnerKey]);
    return rows.map(mapRowToProject);
  },

  update(project: VideoProject): void {
    const normalized = normalizeProject({ ...project, updatedAtEpochMs: Date.now() });
    if (isWeb) {
      const webDb = readWebDb();
      const idx = webDb.projects.findIndex(p => p.id === normalized.id);
      if (idx >= 0 && projectVisibleToActiveOwner(webDb.projects[idx].ownerKey)) {
        webDb.projects[idx] = normalized;
        writeWebDb(webDb);
      }
      return;
    }

    const database = getDatabase();
    if (activeOwnerRole === 'admin') {
      database.runSync(
        `UPDATE projects SET
          title = ?, topic = ?, mode = ?, tone = ?, length = ?, theme = ?,
          output_profile = ?, status = ?, language_code = ?, category = ?, difficulty = ?,
          questions_json = ?, scenes_json = ?,
          output_mp4_path = ?, thumbnail_path = ?, srt_path = ?,
          voice_script = ?, intro_text = ?, comment_challenge_last = ?,
          target_duration_sec = ?, actual_duration_sec = ?, total_questions = ?,
          metadata_json = ?, workflow = ?, semi_state_json = ?, updated_at_epoch_ms = ?
        WHERE id = ? AND (owner_key IS NULL OR owner_key = '__admin__')`,
        [
          normalized.title, normalized.topic, normalized.mode, normalized.tone, normalized.length,
          normalized.theme, normalized.outputProfile, normalized.status,
          normalized.languageCode || 'hi', normalized.category ?? 'General Knowledge', normalized.difficulty ?? 'easy',
          JSON.stringify(normalized.questions), JSON.stringify(normalized.scenes),
          normalized.outputMp4Path ?? null, normalized.thumbnailPath ?? null, normalized.srtPath ?? null,
          normalized.voiceScript ?? null, normalized.introText ?? null, normalized.commentChallengeLast ? 1 : 0,
          normalized.targetDurationSec ?? null, normalized.actualDurationSec ?? null, normalized.totalQuestions,
          normalized.metadataJson ?? null, normalized.workflow ?? 'full_ai',
          normalized.semiState ? JSON.stringify(normalized.semiState) : null,
          normalized.updatedAtEpochMs, normalized.id,
        ]
      );
    } else {
      database.runSync(
      `UPDATE projects SET 
        title = ?, topic = ?, mode = ?, tone = ?, length = ?, theme = ?,
        output_profile = ?, status = ?, language_code = ?, category = ?, difficulty = ?,
        questions_json = ?, scenes_json = ?,
        output_mp4_path = ?, thumbnail_path = ?, srt_path = ?,
        voice_script = ?, intro_text = ?, comment_challenge_last = ?,
        target_duration_sec = ?, actual_duration_sec = ?, total_questions = ?,
        metadata_json = ?, workflow = ?, semi_state_json = ?, updated_at_epoch_ms = ?
      WHERE id = ? AND owner_key = ?`,
      [
        normalized.title, normalized.topic, normalized.mode, normalized.tone, normalized.length,
        normalized.theme, normalized.outputProfile, normalized.status,
        normalized.languageCode || 'hi', normalized.category ?? 'General Knowledge', normalized.difficulty ?? 'easy',
        JSON.stringify(normalized.questions), JSON.stringify(normalized.scenes),
        normalized.outputMp4Path ?? null, normalized.thumbnailPath ?? null, normalized.srtPath ?? null,
        normalized.voiceScript ?? null, normalized.introText ?? null, normalized.commentChallengeLast ? 1 : 0,
        normalized.targetDurationSec ?? null, normalized.actualDurationSec ?? null, normalized.totalQuestions,
        normalized.metadataJson ?? null, normalized.workflow ?? 'full_ai',
        normalized.semiState ? JSON.stringify(normalized.semiState) : null,
        normalized.updatedAtEpochMs, normalized.id, activeOwnerKey,
      ]
      );
    }
  },

  delete(id: string): void {
    if (isWeb) {
      const webDb = readWebDb();
      webDb.projects = webDb.projects.filter(p => p.id !== id || !projectVisibleToActiveOwner(p.ownerKey));
      delete webDb.quizQuestions[id];
      delete webDb.scenes[id];
      webDb.renderJobs = webDb.renderJobs.filter(j => j.projectId !== id);
      webDb.publishHistory = webDb.publishHistory.filter(h => h.projectId !== id);
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    if (activeOwnerRole === 'admin') {
      database.runSync("DELETE FROM projects WHERE id = ? AND (owner_key IS NULL OR owner_key = '__admin__')", [id]);
    } else {
      database.runSync('DELETE FROM projects WHERE id = ? AND owner_key = ?', [id, activeOwnerKey]);
    }
  },

  updateStatus(id: string, status: ProjectStatus): void {
    if (isWeb) {
      const webDb = readWebDb();
      const idx = webDb.projects.findIndex(p => p.id === id);
      if (idx >= 0 && projectVisibleToActiveOwner(webDb.projects[idx].ownerKey)) {
        webDb.projects[idx] = {
          ...webDb.projects[idx],
          status,
          updatedAtEpochMs: Date.now(),
        };
        writeWebDb(webDb);
      }
      return;
    }

    const database = getDatabase();
    if (activeOwnerRole === 'admin') {
      database.runSync("UPDATE projects SET status = ?, updated_at_epoch_ms = ? WHERE id = ? AND (owner_key IS NULL OR owner_key = '__admin__')", [status, Date.now(), id]);
    } else {
      database.runSync('UPDATE projects SET status = ?, updated_at_epoch_ms = ? WHERE id = ? AND owner_key = ?', [status, Date.now(), id, activeOwnerKey]);
    }
  },
};

export const quizQuestionRepository = {
  insertAll(projectId: string, questions: QuizQuestion[]): void {
    if (isWeb) {
      const webDb = readWebDb();
      const existing = webDb.quizQuestions[projectId] || [];
      webDb.quizQuestions[projectId] = [...existing, ...questions.map(q => ({ ...q }))];
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      database.runSync(
        `INSERT INTO quiz_questions (id, project_id, question_index, question, options_json, answer_index, explanation, category, difficulty, source, visual_prompt, is_comment_challenge, verified, created_at_epoch_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          q.id, projectId, i, q.question, JSON.stringify(q.options), q.answerIndex,
          q.explanation ?? null, q.category, q.difficulty, q.source ?? null, q.visualPrompt ?? null,
          q.isCommentChallenge ? 1 : 0, 0, Date.now(),
        ]
      );
    }
  },

  getByProjectId(projectId: string): QuizQuestion[] {
    if (isWeb) {
      const webDb = readWebDb();
      return [...(webDb.quizQuestions[projectId] || [])];
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM quiz_questions WHERE project_id = ? ORDER BY question_index', [projectId]);
    return rows.map(mapRowToQuizQuestion);
  },

  deleteByProjectId(projectId: string): void {
    if (isWeb) {
      const webDb = readWebDb();
      delete webDb.quizQuestions[projectId];
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync('DELETE FROM quiz_questions WHERE project_id = ?', [projectId]);
  },
};

export const sceneRepository = {
  insertAll(projectId: string, scenes: SceneItem[]): void {
    if (isWeb) {
      const webDb = readWebDb();
      const existing = webDb.scenes[projectId] || [];
      webDb.scenes[projectId] = [...existing, ...scenes.map(s => ({ ...s }))];
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    for (const scene of scenes) {
      database.runSync(
        `INSERT INTO scenes (id, project_id, scene_index, slide_kind, narration_text, visual_prompt, image_file_path, video_clip_file_path, slide_png_file_path, duration_ms, locked, created_at_epoch_ms)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [scene.id, projectId, scene.index, scene.label, scene.narrationText, scene.visualPrompt ?? null, scene.imageFilePath ?? null, scene.videoClipFilePath ?? null, scene.slidePngFilePath ?? null, scene.durationMs, scene.locked ? 1 : 0, Date.now()]
      );
    }
  },

  getByProjectId(projectId: string): SceneItem[] {
    if (isWeb) {
      const webDb = readWebDb();
      return [...(webDb.scenes[projectId] || [])].sort((a, b) => a.index - b.index);
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM scenes WHERE project_id = ? ORDER BY scene_index', [projectId]);
    return rows.map(mapRowToScene);
  },

  deleteByProjectId(projectId: string): void {
    if (isWeb) {
      const webDb = readWebDb();
      delete webDb.scenes[projectId];
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync('DELETE FROM scenes WHERE project_id = ?', [projectId]);
  },
};

export const renderJobRepository = {
  create(job: RenderJob): void {
    if (isWeb) {
      const webDb = readWebDb();
      webDb.renderJobs.push({ ...job });
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT INTO render_jobs (id, project_id, status, progress, current_step, error_message, output_file_path, qa_report_json, started_at_epoch_ms, completed_at_epoch_ms, created_at_epoch_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        job.id,
        job.projectId,
        job.status,
        job.progress,
        job.currentStep,
        job.errorMessage ?? null,
        job.outputFileUri ?? null,
        job.qaReport ? JSON.stringify(job.qaReport) : null,
        job.startedAt,
        job.completedAt ?? null,
        job.startedAt,
      ]
    );
  },

  update(job: RenderJob): void {
    if (isWeb) {
      const webDb = readWebDb();
      const idx = webDb.renderJobs.findIndex(j => j.id === job.id);
      if (idx >= 0) {
        webDb.renderJobs[idx] = { ...job };
        writeWebDb(webDb);
      }
      return;
    }

    const database = getDatabase();
    database.runSync(
      `UPDATE render_jobs SET status = ?, progress = ?, current_step = ?, error_message = ?, output_file_path = ?, qa_report_json = ?, completed_at_epoch_ms = ? WHERE id = ?`,
      [
        job.status,
        job.progress,
        job.currentStep,
        job.errorMessage ?? null,
        job.outputFileUri ?? null,
        job.qaReport ? JSON.stringify(job.qaReport) : null,
        job.completedAt ?? null,
        job.id,
      ]
    );
  },

  getByProjectId(projectId: string): RenderJob[] {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.renderJobs
        .filter(j => j.projectId === projectId)
        .sort((a, b) => b.startedAt - a.startedAt);
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM render_jobs WHERE project_id = ? ORDER BY created_at_epoch_ms DESC', [projectId]);
    return rows.map(mapRowToRenderJob);
  },
};

export const publishHistoryRepository = {
  insert(record: PublishReceipt & { projectId: string; title: string; description: string; tags: string[]; privacyStatus: string; scheduledPublishAtIso?: string; success: boolean; errorMessage?: string; warnings: string[] }): void {
    const id = `pub_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    if (isWeb) {
      const webDb = readWebDb();
      webDb.publishHistory.push({ ...record, id });
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT INTO publish_history (id, project_id, platform, remote_id, remote_url, title, description, tags_json, privacy_status, scheduled_publish_at_iso, comment_posted_id, published_at_epoch_ms, success, error_message, warnings_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        record.projectId, record.platform, record.remoteId, record.remoteUrl ?? null,
        record.title, record.description, JSON.stringify(record.tags),
        record.privacyStatus, record.scheduledPublishAtIso ?? null, record.commentPostedId ?? null,
        record.publishedAtEpochMs, record.success ? 1 : 0, record.errorMessage ?? null,
        JSON.stringify(record.warnings),
      ]
    );
  },

  getByProjectId(projectId: string): (PublishReceipt & { projectId: string })[] {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.publishHistory
        .filter(r => r.projectId === projectId)
        .sort((a, b) => b.publishedAtEpochMs - a.publishedAtEpochMs);
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM publish_history WHERE project_id = ? ORDER BY published_at_epoch_ms DESC', [projectId]);
    return rows.map(mapRowToPublishHistory);
  },
};

export const experimentRepository = {
  create(experiment: ExperimentEntity): void {
    if (isWeb) {
      const webDb = readWebDb();
      webDb.experiments.push({ ...experiment });
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT INTO experiments (id, name, hypothesis, variant_a_json, variant_b_json, status, start_date_epoch_ms, end_date_epoch_ms, results_json, decision, created_at_epoch_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [experiment.id, experiment.name, experiment.hypothesis, experiment.variantAJson, experiment.variantBJson, experiment.status, experiment.startDate, experiment.endDate ?? null, experiment.resultsJson ?? null, experiment.decision ?? null, experiment.createdAt]
    );
  },

  getAll(): ExperimentEntity[] {
    if (isWeb) {
      const webDb = readWebDb();
      return [...webDb.experiments].sort((a, b) => b.startDate - a.startDate);
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM experiments ORDER BY start_date_epoch_ms DESC');
    return rows.map(mapRowToExperiment);
  },

  getByStatus(status: string): ExperimentEntity[] {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.experiments
        .filter(e => e.status === status)
        .sort((a, b) => b.startDate - a.startDate);
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM experiments WHERE status = ? ORDER BY start_date_epoch_ms DESC', [status]);
    return rows.map(mapRowToExperiment);
  },
};

export const analyticsRepository = {
  insert(analytics: AnalyticsEntity): void {
    if (isWeb) {
      const webDb = readWebDb();
      webDb.analytics.push({ ...analytics });
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT INTO analytics (id, date, metric_name, metric_value, platform, project_id, metadata_json, created_at_epoch_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [analytics.id, analytics.date, analytics.metricName, analytics.metricValue, analytics.platform ?? null, analytics.projectId ?? null, analytics.metadataJson ?? null, analytics.createdAt]
    );
  },

  getByDate(date: string): AnalyticsEntity[] {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.analytics
        .filter(a => a.date === date)
        .sort((a, b) => a.metricName.localeCompare(b.metricName));
    }

    const database = getDatabase();
    const rows = database.getAllSync('SELECT * FROM analytics WHERE date = ? ORDER BY metric_name', [date]);
    return rows.map(mapRowToAnalytics);
  },
};

export const channelRepository = {
  getDefault(): ChannelEntity | null {
    if (isWeb) {
      const webDb = readWebDb();
      return webDb.channels['default'] ?? null;
    }

    const database = getDatabase();
    const row = database.getFirstSync('SELECT * FROM channels WHERE id = ?', ['default']);
    return row ? mapRowToChannel(row) : null;
  },

  upsert(channel: ChannelEntity): void {
    if (isWeb) {
      const webDb = readWebDb();
      webDb.channels[channel.id] = { ...channel, updatedAt: Date.now() };
      writeWebDb(webDb);
      return;
    }

    const database = getDatabase();
    database.runSync(
      `INSERT OR REPLACE INTO channels (id, name, description, default_category_id, default_privacy, website_url, business_email, competitor_channels_json, target_audience, posting_frequency, preferred_post_time, updated_at_epoch_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [channel.id, channel.name, channel.description, channel.defaultCategoryId, channel.defaultPrivacy, channel.websiteUrl ?? null, channel.businessEmail ?? null, channel.competitorChannelsJson ?? null, channel.targetAudience ?? null, channel.postingFrequency, channel.preferredPostTime, Date.now()]
    );
  },
};

// ==================== Row Mapping Helpers ====================

function mapRowToProject(row: any): VideoProject {
  return {
    id: row.id,
    ownerKey: row.owner_key ?? undefined,
    title: row.title,
    topic: row.topic,
    mode: row.mode,
    tone: row.tone,
    length: row.length,
    theme: row.theme,
    outputProfile: row.output_profile,
    status: row.status,
    languageCode: (row.language_code as QuizLanguageCode) || 'hi',
    category: row.category ?? 'General Knowledge',
    difficulty: (row.difficulty as QuizDifficulty) ?? 'easy',
    questions: JSON.parse(row.questions_json || '[]'),
    scenes: JSON.parse(row.scenes_json || '[]'),
    outputMp4Path: row.output_mp4_path ?? undefined,
    thumbnailPath: row.thumbnail_path ?? undefined,
    srtPath: row.srt_path ?? undefined,
    voiceScript: row.voice_script ?? undefined,
    introText: row.intro_text ?? undefined,
    commentChallengeLast: Boolean(row.comment_challenge_last),
    targetDurationSec: row.target_duration_sec ?? undefined,
    actualDurationSec: row.actual_duration_sec ?? undefined,
    totalQuestions: row.total_questions,
    metadataJson: row.metadata_json ?? undefined,
    workflow: (row.workflow === 'semi' ? 'semi' : 'full_ai') as ProjectWorkflow,
    semiState: row.semi_state_json ? (JSON.parse(row.semi_state_json) as SemiProjectState) : undefined,
    createdAtEpochMs: row.created_at_epoch_ms,
    updatedAtEpochMs: row.updated_at_epoch_ms,
  };
}

function mapRowToQuizQuestion(row: any): QuizQuestion {
  return {
    id: row.id,
    question: row.question,
    options: JSON.parse(row.options_json),
    answerIndex: row.answer_index,
    explanation: row.explanation,
    category: row.category,
    difficulty: row.difficulty,
    source: row.source,
    visualPrompt: row.visual_prompt ?? undefined,
    isCommentChallenge: Boolean(row.is_comment_challenge),
  };
}

function mapRowToScene(row: any): SceneItem {
  return {
    id: row.id,
    index: row.scene_index,
    label: row.slide_kind,
    narrationText: row.narration_text,
    visualPrompt: row.visual_prompt ?? undefined,
    imageFilePath: row.image_file_path ?? undefined,
    videoClipFilePath: row.video_clip_file_path ?? undefined,
    slidePngFilePath: row.slide_png_file_path ?? undefined,
    durationMs: row.duration_ms,
    locked: Boolean(row.locked),
  };
}

function mapRowToRenderJob(row: any): RenderJob {
  return {
    id: row.id,
    projectId: row.project_id,
    status: row.status,
    progress: row.progress,
    currentStep: row.current_step,
    currentStepIndex: row.current_step_index ?? 0,
    errorMessage: row.error_message ?? undefined,
    outputFileUri: row.output_file_path ?? undefined,
    qaReport: row.qa_report_json ? JSON.parse(row.qa_report_json) : undefined,
    startedAt: row.started_at_epoch_ms,
    completedAt: row.completed_at_epoch_ms ?? undefined,
  };
}

function mapRowToPublishHistory(row: any): any {
  return {
    id: row.id,
    projectId: row.project_id,
    platform: row.platform,
    remoteId: row.remote_id,
    remoteUrl: row.remote_url ?? undefined,
    title: row.title,
    description: row.description ?? undefined,
    tags: JSON.parse(row.tags_json || '[]'),
    privacyStatus: row.privacy_status,
    scheduledPublishAtIso: row.scheduled_publish_at_iso ?? undefined,
    commentPostedId: row.comment_posted_id ?? undefined,
    publishedAtEpochMs: row.published_at_epoch_ms,
    success: Boolean(row.success),
    errorMessage: row.error_message ?? undefined,
    warnings: JSON.parse(row.warnings_json || '[]'),
  };
}

function mapRowToExperiment(row: any): ExperimentEntity {
  return {
    id: row.id,
    name: row.name,
    hypothesis: row.hypothesis,
    variantAJson: row.variant_a_json,
    variantBJson: row.variant_b_json,
    status: row.status,
    startDate: row.start_date_epoch_ms,
    endDate: row.end_date_epoch_ms ?? undefined,
    resultsJson: row.results_json ?? undefined,
    decision: row.decision ?? undefined,
    createdAt: row.created_at_epoch_ms,
  };
}

function mapRowToAnalytics(row: any): AnalyticsEntity {
  return {
    id: row.id,
    date: row.date,
    metricName: row.metric_name,
    metricValue: row.metric_value,
    platform: row.platform ?? undefined,
    projectId: row.project_id ?? undefined,
    metadataJson: row.metadata_json ?? undefined,
    createdAt: row.created_at_epoch_ms,
  };
}

function mapRowToChannel(row: any): ChannelEntity {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    defaultCategoryId: row.default_category_id,
    defaultPrivacy: row.default_privacy,
    websiteUrl: row.website_url ?? undefined,
    businessEmail: row.business_email ?? undefined,
    competitorChannelsJson: row.competitor_channels_json ?? undefined,
    targetAudience: row.target_audience ?? undefined,
    postingFrequency: row.posting_frequency,
    preferredPostTime: row.preferred_post_time,
    updatedAt: row.updated_at_epoch_ms,
  };
}
