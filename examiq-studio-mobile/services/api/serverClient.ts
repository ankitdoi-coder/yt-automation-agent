import * as FileSystemLegacy from 'expo-file-system/legacy';
import { secureStorage } from '@/services/storage';
import { QuizDifficulty, QuizLanguageCode, QuizQuestion, PrivacyStatus, SocialPlatform } from '@/types';

const SERVER_URL_KEY = 'SERVER_URL';
const SERVER_TOKEN_KEY = 'SERVER_TOKEN';
const AUTH_TOKEN_KEY = 'AUTH_TOKEN';
const AUTH_USER_KEY = 'AUTH_USER';
export const DEFAULT_SERVER_URL = 'https://smartstudyplus2.duckdns.org';

export interface UserEntitlement {
  plan: 'admin' | 'free' | 'starter' | 'bronze' | 'silver' | 'gold' | 'platinum';
  planName: string;
  locked: boolean;
  credits?: number;
  dailyVideoLimit: number;
  usedToday: number;
  remainingToday: number;
  adRewardsLeftToday?: number;
  canPublish: boolean;
  canAutopilot: boolean;
  expiresAt: number | null;
}

export interface PlanInfo {
  id: 'starter' | 'bronze' | 'silver' | 'gold' | 'platinum';
  name: string;
  priceInr: number;
  durationDays: number;
  dailyVideoLimit: number;
  creditsGrant?: number;
  canPublish: boolean;
  canAutopilot: boolean;
  badge: string;
  features: string[];
}

export interface AuthUser {
  id?: string;
  email: string;
  role: 'admin' | 'user';
  name: string;
  entitlement?: UserEntitlement;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

export interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  role: 'user';
  credits: number;
  createdAt: number;
  blocked: boolean;
  blockedAt: number | null;
  plan: 'free' | 'starter' | 'bronze' | 'silver' | 'gold' | 'platinum';
  planName: string;
  subscriptionExpiry: number | null;
  totalVideos: number;
  videosToday: number;
}

export interface RevenueSummary {
  totalRevenue: number;
  todayRevenue: number;
  monthRevenue: number;
  activeSubscriptions: number;
  planCounts: Record<string, number>;
}

export interface PaymentRequestRow {
  id: string;
  userId: string;
  userEmail: string;
  plan: string;
  amountInr: number;
  status: 'pending' | 'approved' | 'rejected';
  paymentRef: string | null;
  screenshotUrl: string | null;
  createdAt: number;
  reviewedAt: number | null;
  reviewedBy: string | null;
}

export interface ServerConfig {
  url: string;
  token: string;
}

export interface ServerHealthResponse {
  ok: boolean;
  service?: string;
  uptimeSec?: number;
  memoryMb?: {
    rss: number;
    heapUsed: number;
    systemFree: number;
    systemTotal: number;
  };
  queue?: {
    pending: number;
    running: number;
    total: number;
  };
  authRequired?: boolean;
  error?: string;
}

export interface ServerJobStatus {
  id: string;
  type: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  progress: number;
  currentStep: string;
  downloadUrl: string | null;
  error: string | null;
}

function normalizeUrl(raw: string): string {
  return String(raw || '').trim().replace(/\/+$/, '');
}

async function requestJson<T>(path: string, options: RequestInit = {}, timeoutMs = 45000): Promise<T> {
  const { url, token } = await getServerConfig();
  if (!url) {
    throw new Error('Server URL is not configured in Settings');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${url}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    const text = await res.text();
    let data: any = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { error: text };
    }

    if (!res.ok) {
      throw new Error(data?.error || `Server error HTTP ${res.status}`);
    }

    return data as T;
  } finally {
    clearTimeout(timer);
  }
}

export async function getServerConfig(): Promise<ServerConfig> {
  const [url, authToken, serverToken] = await Promise.all([
    secureStorage.getCredential(SERVER_URL_KEY),
    secureStorage.getCredential(AUTH_TOKEN_KEY),
    secureStorage.getCredential(SERVER_TOKEN_KEY),
  ]);
  const normalized = normalizeUrl(url || DEFAULT_SERVER_URL);
  const upgradedUrl =
    normalized === 'http://129.203.90.45:3001' ? DEFAULT_SERVER_URL : normalized;
  return {
    url: upgradedUrl,
    token: String(authToken || serverToken || '').trim(),
  };
}

export async function saveServerConfig(url: string, token: string): Promise<void> {
  const cleanUrl = normalizeUrl(url);
  const cleanToken = String(token || '').trim();

  if (cleanUrl) {
    await secureStorage.setCredential(SERVER_URL_KEY, cleanUrl);
  } else {
    await secureStorage.deleteCredential(SERVER_URL_KEY);
  }

  if (cleanToken) {
    await secureStorage.setCredential(SERVER_TOKEN_KEY, cleanToken);
  } else {
    await secureStorage.deleteCredential(SERVER_TOKEN_KEY);
  }
}

export const serverClient = {
  getConfig: getServerConfig,
  saveConfig: saveServerConfig,

  async login(email: string, password: string): Promise<AuthSession> {
    const { url } = await getServerConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${url}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Login failed (HTTP ${res.status})`);
      }
      const session: AuthSession = {
        token: String(data.token),
        user: {
          id: data.user?.id ? String(data.user.id) : undefined,
          email: String(data.user?.email || email.trim()),
          role: data.user?.role === 'user' ? 'user' : 'admin',
          name: String(data.user?.name || 'Admin'),
          entitlement: data.user?.entitlement,
        },
      };
      await Promise.all([
        secureStorage.setCredential(AUTH_TOKEN_KEY, session.token),
        secureStorage.setCredential(AUTH_USER_KEY, JSON.stringify(session.user)),
      ]);
      secureStorage.setActiveOwner(
        session.user.role === 'admin' ? null : session.user.email,
        session.user.role
      );
      return session;
    } finally {
      clearTimeout(timer);
    }
  },

  async register(name: string, email: string, password: string): Promise<AuthSession> {
    const { url } = await getServerConfig();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(`${url}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || `Registration failed (HTTP ${res.status})`);
      }
      const session: AuthSession = {
        token: String(data.token),
        user: {
          id: data.user?.id ? String(data.user.id) : undefined,
          email: String(data.user?.email || email.trim()),
          role: data.user?.role === 'user' ? 'user' : 'admin',
          name: String(data.user?.name || name.trim()),
          entitlement: data.user?.entitlement,
        },
      };
      await Promise.all([
        secureStorage.setCredential(AUTH_TOKEN_KEY, session.token),
        secureStorage.setCredential(AUTH_USER_KEY, JSON.stringify(session.user)),
      ]);
      secureStorage.setActiveOwner(
        session.user.role === 'admin' ? null : session.user.email,
        session.user.role
      );
      return session;
    } finally {
      clearTimeout(timer);
    }
  },

  async getMe(): Promise<AuthUser> {
    const data = await requestJson<{ user: AuthUser }>('/api/auth/me', { method: 'GET' }, 10000);
    if (data?.user) {
      await secureStorage.setCredential(AUTH_USER_KEY, JSON.stringify(data.user));
      secureStorage.setActiveOwner(
        data.user.role === 'admin' ? null : data.user.email,
        data.user.role
      );
    }
    return data.user;
  },

  async getPlans(): Promise<{
    plans: PlanInfo[];
    entitlement: UserEntitlement;
    razorpayConfigured: boolean;
    adminContact: string;
    adminWhatsapp?: string;
  }> {
    return requestJson('/api/billing/plans', { method: 'GET' }, 12000);
  },

  async claimAdReward(): Promise<{ ok: boolean; entitlement: UserEntitlement }> {
    throw new Error('Start a rewarded ad session before claiming');
  },

  async startAdRewardSession(adUnit = 'rewarded-test'): Promise<{ ok: boolean; nonce: string; expiresInSec: number }> {
    return requestJson(
      '/api/billing/ad-reward/session',
      { method: 'POST', body: JSON.stringify({ adUnit }) },
      12000
    );
  },

  async claimAdRewardNonce(nonce: string): Promise<{ ok: boolean; entitlement: UserEntitlement }> {
    return requestJson(
      '/api/billing/ad-reward/claim',
      { method: 'POST', body: JSON.stringify({ nonce }) },
      12000
    );
  },

  async getServerCredentials(): Promise<Record<string, string>> {
    const data = await requestJson<{ credentials: Record<string, string> }>('/api/user/credentials', { method: 'GET' }, 12000);
    return data.credentials || {};
  },

  async getAdminCredentialStatus(): Promise<Record<string, boolean>> {
    const data = await requestJson<{ credentials: Record<string, boolean> }>(
      '/api/user/credentials/status',
      { method: 'GET' },
      12000
    );
    return data.credentials || {};
  },

  async saveServerCredential(key: string, value: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/user/credentials/${encodeURIComponent(key.toUpperCase())}`,
      { method: 'PUT', body: JSON.stringify({ value }) },
      12000
    );
  },

  async deleteServerCredential(key: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/user/credentials/${encodeURIComponent(key.toUpperCase())}`,
      { method: 'DELETE' },
      12000
    );
  },

  async getServerProjects(): Promise<{ projects: any[] }> {
    return requestJson('/api/user/projects', { method: 'GET' }, 12000);
  },

  async adminGetUsers(): Promise<{ users: AdminUserRow[] }> {
    return requestJson('/api/billing/admin/users', { method: 'GET' }, 12000);
  },

  async adminSetUserBlocked(userId: string, blocked: boolean): Promise<{ ok: boolean; blocked: boolean }> {
    return requestJson(
      `/api/billing/admin/users/${encodeURIComponent(userId)}/block`,
      { method: 'POST', body: JSON.stringify({ blocked }) },
      12000
    );
  },

  async adminGetRevenue(): Promise<RevenueSummary> {
    return requestJson('/api/billing/admin/revenue', { method: 'GET' }, 12000);
  },

  async adminGetPayments(status?: string): Promise<{ payments: PaymentRequestRow[] }> {
    const query = status ? `?status=${encodeURIComponent(status)}` : '';
    return requestJson(`/api/billing/admin/payments${query}`, { method: 'GET' }, 12000);
  },

  async adminReviewPayment(paymentId: string, status: 'approved' | 'rejected', paymentRef?: string): Promise<{ ok: boolean; status: string }> {
    return requestJson(
      `/api/billing/admin/payments/${encodeURIComponent(paymentId)}/review`,
      { method: 'POST', body: JSON.stringify({ status, paymentRef }) },
      12000
    );
  },

  async adminGetActivationHistory(): Promise<{ activations: any[] }> {
    return requestJson('/api/billing/admin/activation-history', { method: 'GET' }, 12000);
  },

  async adminGetAudit(): Promise<{ audit: any[] }> {
    return requestJson('/api/billing/admin/audit', { method: 'GET' }, 12000);
  },

  async adminGetUserDetail(userId: string): Promise<any> {
    return requestJson(`/api/billing/admin/users/${encodeURIComponent(userId)}/detail`, { method: 'GET' }, 12000);
  },

  async createPaymentRequest(planId: PlanInfo['id'], screenshotUrl?: string): Promise<{ ok: boolean }> {
    return requestJson(
      '/api/billing/payment-request',
      { method: 'POST', body: JSON.stringify({ planId, screenshotUrl }) },
      12000
    );
  },

  async adminAdjustCredits(userId: string, amount: number, reason = ''): Promise<{ ok: boolean; credits: number }> {
    return requestJson(
      `/api/billing/admin/users/${encodeURIComponent(userId)}/credits`,
      { method: 'POST', body: JSON.stringify({ amount, reason }) },
      12000
    );
  },

  async saveServerProject(project: any): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/user/projects/${encodeURIComponent(project.id)}`,
      { method: 'PUT', body: JSON.stringify({ project }) },
      12000
    );
  },

  async deleteServerProject(projectId: string): Promise<void> {
    await requestJson<{ ok: boolean }>(
      `/api/user/projects/${encodeURIComponent(projectId)}`,
      { method: 'DELETE' },
      12000
    );
  },

  async adminActivatePlan(email: string, planId: PlanInfo['id'], days = 30): Promise<{
    ok: boolean;
    entitlement: UserEntitlement;
  }> {
    return requestJson(
      '/api/billing/admin/activate',
      {
        method: 'POST',
        body: JSON.stringify({ email: email.trim(), planId, days }),
      },
      12000
    );
  },

  async consumeSemiQuota(): Promise<{ ok: boolean; entitlement: UserEntitlement }> {
    return requestJson('/api/billing/consume-semi', { method: 'POST' }, 10000);
  },

  async getAuthSession(): Promise<AuthSession | null> {
    const [token, userJson] = await Promise.all([
      secureStorage.getCredential(AUTH_TOKEN_KEY),
      secureStorage.getCredential(AUTH_USER_KEY),
    ]);
    if (!token) {
      secureStorage.setActiveOwner(null, 'user');
      return null;
    }
    try {
      const user = userJson ? (JSON.parse(userJson) as AuthUser) : { email: 'admin', role: 'admin' as const, name: 'Admin' };
      secureStorage.setActiveOwner(
        user.role === 'admin' ? null : user.email,
        user.role
      );
      return { token, user };
    } catch {
      const user = { email: 'admin', role: 'admin' as const, name: 'Admin' };
      secureStorage.setActiveOwner(null, 'admin');
      return { token, user };
    }
  },

  async logout(): Promise<void> {
    await Promise.all([
      secureStorage.deleteCredential(AUTH_TOKEN_KEY),
      secureStorage.deleteCredential(AUTH_USER_KEY),
    ]);
    secureStorage.setActiveOwner(null, 'user');
  },

  async isConfigured(): Promise<boolean> {
    const { url } = await getServerConfig();
    return Boolean(url);
  },

  async testConnection(overrideUrl?: string, overrideToken?: string): Promise<ServerHealthResponse> {
    const cfg = await getServerConfig();
    const targetUrl = normalizeUrl(overrideUrl ?? cfg.url);
    const targetToken = String(overrideToken ?? cfg.token).trim();

    if (!targetUrl) {
      return { ok: false, error: 'Enter your Oracle VM Server URL first' };
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      const headers: Record<string, string> = {};
      if (targetToken) headers.Authorization = `Bearer ${targetToken}`;
      const res = await fetch(`${targetUrl}/api/health`, { headers, signal: controller.signal });
      const data = await res.json();
      if (!res.ok) {
        return { ok: false, error: data?.error || `HTTP ${res.status}` };
      }
      return data as ServerHealthResponse;
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Unable to reach server' };
    } finally {
      clearTimeout(timer);
    }
  },

  async generateQuiz(params: {
    topic: string;
    language: QuizLanguageCode;
    count: number;
    difficulty?: QuizDifficulty;
    category?: string;
    allowSmallCount?: boolean;
    geminiApiKey?: string;
  }): Promise<{ questions: QuizQuestion[]; source: string }> {
    const data = await requestJson<{ questions: any[]; provider?: string; source?: string }>(
      '/api/quiz/generate',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      90000
    );

    const providerSource = data.provider || data.source || 'server';
    const mapped: QuizQuestion[] = (data.questions || []).map((q, idx) => ({
      id: q.id || `q_${Date.now()}_${idx}`,
      question: String(q.question || ''),
      options: Array.isArray(q.options) ? q.options.slice(0, 4).map(String) : ['A', 'B', 'C', 'D'],
      answerIndex: typeof q.answerIndex === 'number' ? q.answerIndex : (typeof q.correctIndex === 'number' ? q.correctIndex : 0),
      explanation: String(q.explanation || ''),
      category: String(q.category || params.category || 'General Knowledge'),
      difficulty: (q.difficulty || params.difficulty || 'medium') as QuizDifficulty,
      source: String(q.source || providerSource),
      isCommentChallenge: Boolean(q.isCommentChallenge ?? false),
    }));

    return { questions: mapped, source: providerSource };
  },

  async generateTts(params: {
    engine: 'edge' | 'google' | 'gemini' | 'elevenlabs';
    voice?: string;
    language?: 'hi' | 'en' | 'hi-en';
    segments?: Array<{ questionText: string; answerText: string }>;
    scriptText?: string;
    apiKey?: string;
  }): Promise<{ ok: boolean; audioBase64: string; filename: string; mime: string }> {
    return requestJson(
      '/api/tts/generate',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      120000
    );
  },

  async generateVoiceScript(params: {
    topic: string;
    language: QuizLanguageCode;
    questions: QuizQuestion[];
    tone?: string;
  }): Promise<{ script: string; source: string }> {
    return requestJson<{ script: string; source: string }>(
      '/api/script/generate',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      60000
    );
  },

  async startRender(params: {
    topic: string;
    language: QuizLanguageCode;
    theme: string;
    profile: string;
    questions: QuizQuestion[];
    voiceScript?: string;
  }): Promise<{ jobId: string; status: string }> {
    return requestJson<{ jobId: string; status: string }>(
      '/api/render',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      30000
    );
  },

  async getJobStatus(jobId: string): Promise<ServerJobStatus> {
    return requestJson<ServerJobStatus>(`/api/jobs/${encodeURIComponent(jobId)}`, { method: 'GET' }, 15000);
  },

  async getDownloadInfo(jobId: string): Promise<{ url: string; headers: Record<string, string> }> {
    const { url, token } = await getServerConfig();
    if (!url) throw new Error('Server URL not configured');
    const headers: Record<string, string> = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    return {
      url: `${url}/api/videos/${encodeURIComponent(jobId)}/download`,
      headers,
    };
  },

  async getPublishStatus(): Promise<{ youtube: boolean; facebook: boolean; instagram: boolean; zernio: boolean }> {
    return requestJson('/api/publish/status', { method: 'GET' }, 10000);
  },

  async uploadVideoForPublish(fileUri: string, filename = 'video.mp4'): Promise<{ jobId: string }> {
    const { url, token } = await getServerConfig();
    if (!url) throw new Error('Server URL not configured');
    const headers: Record<string, string> = {
      'Content-Type': 'application/octet-stream',
      'X-Filename': filename,
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await FileSystemLegacy.uploadAsync(`${url}/api/publish/upload`, fileUri, {
      httpMethod: 'POST',
      uploadType: FileSystemLegacy.FileSystemUploadType.BINARY_CONTENT,
      headers,
    });
    const data = res.body ? JSON.parse(res.body) : {};
    if (res.status < 200 || res.status >= 300) {
      throw new Error(data?.error || `Upload failed (HTTP ${res.status})`);
    }
    return { jobId: String(data.jobId) };
  },

  async publishVideo(params: {
    jobId?: string;
    videoUrl?: string;
    title: string;
    description: string;
    tags: string[];
    privacyStatus: PrivacyStatus;
    platforms: SocialPlatform[];
    firstComment?: string;
  }): Promise<{ results: Record<string, any> }> {
    return requestJson(
      '/api/publish',
      {
        method: 'POST',
        body: JSON.stringify(params),
      },
      120000
    );
  },
};
