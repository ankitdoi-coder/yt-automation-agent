'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');

const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'saas.db');

const MAX_AD_REWARDS_PER_DAY = 2;

const PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter Pack',
    priceInr: 49,
    durationDays: 30,
    dailyVideoLimit: 0,
    creditsGrant: 10,
    canPublish: false,
    canAutopilot: false,
    badge: '10 Credits',
    features: [
      '10 Video Credits (30 Days Validity)',
      'AI Quiz + Free Edge/Google TTS',
      'No Watermark • HD MP4 Download',
      'Best to test before monthly plan',
    ],
  },
  bronze: {
    id: 'bronze',
    name: 'Bronze',
    priceInr: 99,
    durationDays: 30,
    dailyVideoLimit: 1,
    creditsGrant: 0,
    canPublish: false,
    canAutopilot: false,
    badge: 'Starter',
    features: [
      '1 Quiz Video / day (30/month)',
      'Full AI & Semi Automation modes',
      'All 15+ Quiz Themes • No Watermark',
      'HD MP4 Download',
    ],
  },
  silver: {
    id: 'silver',
    name: 'Silver',
    priceInr: 199,
    durationDays: 30,
    dailyVideoLimit: 3,
    creditsGrant: 0,
    canPublish: false,
    canAutopilot: false,
    badge: 'Value',
    features: [
      '3 Quiz Videos / day (90/month)',
      'Full AI & Semi Automation modes',
      'All Themes, Voices & 1080p Export',
      'Priority Render Queue',
    ],
  },
  gold: {
    id: 'gold',
    name: 'Gold',
    priceInr: 599,
    durationDays: 30,
    dailyVideoLimit: 10,
    creditsGrant: 0,
    canPublish: true,
    canAutopilot: false,
    badge: 'Most Popular',
    features: [
      '10 Quiz Videos / day',
      'Direct Post to YouTube, FB & Insta',
      'Priority Cloud Render Queue',
      'All Themes, Voices & PDF Export',
    ],
  },
  platinum: {
    id: 'platinum',
    name: 'Platinum',
    priceInr: 999,
    durationDays: 30,
    dailyVideoLimit: 30,
    creditsGrant: 0,
    canPublish: true,
    canAutopilot: true,
    badge: 'Full Autopilot',
    features: [
      'Up to 30 Videos / day + Direct Posting',
      'Fully Automated YT/FB/Insta Autopilot',
      'Connect Once & Daily Auto-Upload',
      'Priority Support & 8GB VPS Access',
    ],
  },
};

function getIstDateKey() {
  const now = new Date();
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

let dbInstance = null;
let initPromise = null;

function getCredentialEncryptionKey() {
  const configured = String(process.env.CREDENTIAL_ENCRYPTION_KEY || process.env.JWT_SECRET || '').trim();
  if (!configured) throw new Error('CREDENTIAL_ENCRYPTION_KEY or JWT_SECRET is required');
  return crypto.createHash('sha256').update(configured).digest();
}

function encryptSecret(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', getCredentialEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString('base64url')}:${tag.toString('base64url')}:${encrypted.toString('base64url')}`;
}

function decryptSecret(value) {
  const parts = String(value || '').split(':');
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('Unsupported credential encryption format');
  const iv = Buffer.from(parts[1], 'base64url');
  const tag = Buffer.from(parts[2], 'base64url');
  const encrypted = Buffer.from(parts[3], 'base64url');
  const decipher = crypto.createDecipheriv('aes-256-gcm', getCredentialEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

function openDb() {
  if (dbInstance) return dbInstance;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  dbInstance = new sqlite3.Database(DB_PATH);
  return dbInstance;
}

function run(sql, params = []) {
  const db = openDb();
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(err) {
      if (err) return reject(err);
      return resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function get(sql, params = []) {
  const db = openDb();
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) return reject(err);
      return resolve(row || null);
    });
  });
}

function all(sql, params = []) {
  const db = openDb();
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) return reject(err);
      return resolve(rows || []);
    });
  });
}

async function initSaasDb() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await run(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        credits INTEGER NOT NULL DEFAULT 2,
        created_at INTEGER NOT NULL
      )
    `);
    const cols = await all(`PRAGMA table_info(users)`);
    if (!cols.some((c) => c.name === 'credits')) {
      await run(`ALTER TABLE users ADD COLUMN credits INTEGER NOT NULL DEFAULT 2`);
    }
    if (!cols.some((c) => c.name === 'blocked')) {
      await run(`ALTER TABLE users ADD COLUMN blocked INTEGER NOT NULL DEFAULT 0`);
    }
    if (!cols.some((c) => c.name === 'blocked_at')) {
      await run(`ALTER TABLE users ADD COLUMN blocked_at INTEGER`);
    }
    await run(`
      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        plan TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'active',
        price_inr INTEGER NOT NULL DEFAULT 0,
        starts_at INTEGER NOT NULL,
        expires_at INTEGER NOT NULL,
        payment_ref TEXT,
        created_at INTEGER NOT NULL
      )
    `);
    await run(`
      CREATE INDEX IF NOT EXISTS idx_subs_user_exp
      ON subscriptions(user_id, status, expires_at)
    `);
    await run(`
      CREATE TABLE IF NOT EXISTS daily_usage (
        user_id TEXT NOT NULL,
        usage_date TEXT NOT NULL,
        videos_count INTEGER NOT NULL DEFAULT 0,
        ad_rewards_count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (user_id, usage_date)
      )
    `);
    const usageCols = await all(`PRAGMA table_info(daily_usage)`);
    if (!usageCols.some((c) => c.name === 'ad_rewards_count')) {
      await run(`ALTER TABLE daily_usage ADD COLUMN ad_rewards_count INTEGER NOT NULL DEFAULT 0`);
    }
    await run(`
      CREATE TABLE IF NOT EXISTS user_credentials (
        user_id TEXT NOT NULL,
        credential_key TEXT NOT NULL,
        encrypted_value TEXT NOT NULL,
        updated_at INTEGER NOT NULL,
        PRIMARY KEY (user_id, credential_key)
      )
    `);
    await run(`
      CREATE TABLE IF NOT EXISTS user_projects (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        project_json TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      )
    `);
    await run(`CREATE INDEX IF NOT EXISTS idx_user_projects_owner ON user_projects(user_id, updated_at)`);
    await run(`
      CREATE TABLE IF NOT EXISTS admin_audit (
        id TEXT PRIMARY KEY,
        admin_email TEXT NOT NULL,
        action TEXT NOT NULL,
        target_user_id TEXT,
        target_email TEXT,
        details_json TEXT,
        created_at INTEGER NOT NULL
      )
    `);
    await run(`
      CREATE TABLE IF NOT EXISTS payment_requests (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        user_email TEXT NOT NULL,
        plan TEXT NOT NULL,
        amount_inr INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        payment_ref TEXT,
        screenshot_url TEXT,
        created_at INTEGER NOT NULL,
        reviewed_at INTEGER,
        reviewed_by TEXT
      )
    `);
    await run(`
      CREATE TABLE IF NOT EXISTS ad_reward_nonces (
        nonce TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        ad_unit TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'issued',
        issued_at INTEGER NOT NULL,
        claimed_at INTEGER
      )
    `);
    await run(`CREATE INDEX IF NOT EXISTS idx_ad_nonces_user ON ad_reward_nonces(user_id, issued_at)`);
    await run(`
      CREATE TABLE IF NOT EXISTS ad_telemetry (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL,
        ad_unit TEXT NOT NULL,
        nonce TEXT,
        event_type TEXT NOT NULL,
        status TEXT NOT NULL,
        reward_amount INTEGER DEFAULT 0,
        error_code TEXT,
        app_version TEXT,
        build_type TEXT,
        platform TEXT,
        created_at INTEGER NOT NULL
      )
    `);
    await run(`CREATE INDEX IF NOT EXISTS idx_ad_telemetry_user ON ad_telemetry(user_id, created_at)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_ad_telemetry_event ON ad_telemetry(event_type, created_at)`);
  })();
  return initPromise;
}

async function createUser({ name, email, passwordHash, role = 'user' }) {
  await initSaasDb();
  const id = `usr_${crypto.randomUUID()}`;
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim() || 'User';
  const now = Date.now();
  await run(
    'INSERT INTO users (id, name, email, password_hash, role, credits, created_at) VALUES (?, ?, ?, ?, ?, 2, ?)',
    [id, cleanName, cleanEmail, passwordHash, role, now]
  );
  return { id, name: cleanName, email: cleanEmail, role, credits: 2, createdAt: now };
}

async function findUserByEmail(email) {
  await initSaasDb();
  const cleanEmail = String(email || '').trim().toLowerCase();
  return get('SELECT * FROM users WHERE email = ?', [cleanEmail]);
}

async function findUserById(id) {
  await initSaasDb();
  return get('SELECT * FROM users WHERE id = ?', [id]);
}

async function getActiveSubscription(userId) {
  await initSaasDb();
  const now = Date.now();
  return get(
    `SELECT * FROM subscriptions
     WHERE user_id = ? AND status = 'active' AND expires_at > ?
     ORDER BY expires_at DESC LIMIT 1`,
    [userId, now]
  );
}

async function activateSubscription(userId, planId, paymentRef = 'manual', daysOverride = null) {
  await initSaasDb();
  const plan = PLANS[planId];
  if (!plan) throw new Error(`Unknown plan: ${planId}`);
  const now = Date.now();
  const days = Number(daysOverride || plan.durationDays || 30);
  const expiresAt = now + days * 24 * 60 * 60 * 1000;
  const subId = `sub_${crypto.randomUUID()}`;

  await run(`UPDATE subscriptions SET status = 'superseded' WHERE user_id = ? AND status = 'active'`, [userId]);
  await run(
    `INSERT INTO subscriptions (id, user_id, plan, status, price_inr, starts_at, expires_at, payment_ref, created_at)
     VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)`,
    [subId, userId, plan.id, plan.priceInr, now, expiresAt, String(paymentRef || 'manual'), now]
  );
  if (plan.creditsGrant && plan.creditsGrant > 0) {
    await run(`UPDATE users SET credits = COALESCE(credits, 0) + ? WHERE id = ?`, [
      plan.creditsGrant,
      userId,
    ]);
  }
  return { id: subId, plan: plan.id, startsAt: now, expiresAt };
}

async function getTodayStats(userId) {
  await initSaasDb();
  const dateKey = getIstDateKey();
  const row = await get(
    'SELECT videos_count, ad_rewards_count FROM daily_usage WHERE user_id = ? AND usage_date = ?',
    [userId, dateKey]
  );
  return {
    videosCount: row ? Number(row.videos_count || 0) : 0,
    adRewardsCount: row ? Number(row.ad_rewards_count || 0) : 0,
  };
}

async function incrementTodayUsage(userId) {
  await initSaasDb();
  const dateKey = getIstDateKey();
  await run(
    `INSERT INTO daily_usage (user_id, usage_date, videos_count, ad_rewards_count)
     VALUES (?, ?, 1, 0)
     ON CONFLICT(user_id, usage_date) DO UPDATE SET videos_count = videos_count + 1`,
    [userId, dateKey]
  );
  return (await getTodayStats(userId)).videosCount;
}

async function consumeUserCredit(userId) {
  await initSaasDb();
  const res = await run(
    `UPDATE users SET credits = credits - 1 WHERE id = ? AND credits > 0`,
    [userId]
  );
  if (!res.changes) {
    throw new Error('No video credits remaining');
  }
  const u = await findUserById(userId);
  return Number(u?.credits || 0);
}

async function createAdRewardNonce(userId, adUnit) {
  await initSaasDb();
  const nonce = `ad_${crypto.randomBytes(24).toString('hex')}`;
  await run(
    `INSERT INTO ad_reward_nonces (nonce, user_id, ad_unit, status, issued_at)
     VALUES (?, ?, ?, 'issued', ?)`,
    [nonce, String(userId), String(adUnit || '').slice(0, 150), Date.now()]
  );
  return nonce;
}

async function claimAdRewardCredit(userId, nonce) {
  await initSaasDb();
  const cleanNonce = String(nonce || '').trim();
  if (!cleanNonce) throw new Error('Reward session is missing');
  const row = await get(
    'SELECT * FROM ad_reward_nonces WHERE nonce = ? AND user_id = ?',
    [cleanNonce, String(userId)]
  );
  if (!row) throw new Error('Invalid reward session');
  if (row.status !== 'issued') throw new Error('Reward already claimed');
  if (Date.now() - Number(row.issued_at) > 10 * 60 * 1000) {
    await run(`UPDATE ad_reward_nonces SET status='expired' WHERE nonce=?`, [cleanNonce]);
    throw new Error('Reward session expired');
  }
  await run(
    `UPDATE ad_reward_nonces SET status='claimed', claimed_at=? WHERE nonce=? AND status='issued'`,
    [Date.now(), cleanNonce]
  );
  return grantAdRewardCredit(userId);
}

async function grantAdRewardCredit(userId) {
  await initSaasDb();
  const dateKey = getIstDateKey();
  const stats = await getTodayStats(userId);
  if (stats.adRewardsCount >= MAX_AD_REWARDS_PER_DAY) {
    const err = new Error(`Daily ad reward limit reached (${MAX_AD_REWARDS_PER_DAY}/day). Come back tomorrow or upgrade!`);
    err.code = 'AD_LIMIT_REACHED';
    throw err;
  }
  await run(
    `INSERT INTO daily_usage (user_id, usage_date, videos_count, ad_rewards_count)
     VALUES (?, ?, 0, 1)
     ON CONFLICT(user_id, usage_date) DO UPDATE SET ad_rewards_count = ad_rewards_count + 1`,
    [userId, dateKey]
  );
  await run(`UPDATE users SET credits = COALESCE(credits, 0) + 1 WHERE id = ?`, [userId]);
  return true;
}

async function getUserEntitlement(user) {
  if (!user || user.role === 'admin') {
    return {
      plan: 'admin',
      planName: 'Admin Unlimited',
      locked: false,
      credits: -1,
      dailyVideoLimit: -1,
      usedToday: 0,
      remainingToday: -1,
      adRewardsLeftToday: 0,
      canPublish: true,
      canAutopilot: true,
      expiresAt: null,
    };
  }

  const userId = user.userId || user.id || user.sub;
  const dbUser = userId ? await findUserById(userId) : null;
  const credits = Number(dbUser?.credits ?? user.credits ?? 0);
  const sub = userId ? await getActiveSubscription(userId) : null;
  const stats = userId ? await getTodayStats(userId) : { videosCount: 0, adRewardsCount: 0 };
  const adRewardsLeftToday = Math.max(0, MAX_AD_REWARDS_PER_DAY - stats.adRewardsCount);

  if (!sub || !PLANS[sub.plan]) {
    return {
      plan: 'free',
      planName: 'Free Plan',
      locked: credits <= 0,
      credits,
      dailyVideoLimit: 0,
      usedToday: stats.videosCount,
      remainingToday: credits,
      adRewardsLeftToday,
      canPublish: false,
      canAutopilot: false,
      expiresAt: null,
    };
  }

  const plan = PLANS[sub.plan];
  if (plan.id === 'starter') {
    return {
      plan: 'starter',
      planName: 'Starter Pack',
      locked: credits <= 0,
      credits,
      dailyVideoLimit: 0,
      usedToday: stats.videosCount,
      remainingToday: credits,
      adRewardsLeftToday,
      canPublish: false,
      canAutopilot: false,
      expiresAt: sub.expires_at,
    };
  }

  const remainingToday =
    plan.dailyVideoLimit < 0 ? -1 : Math.max(0, plan.dailyVideoLimit - stats.videosCount);

  return {
    plan: plan.id,
    planName: plan.name,
    locked: false,
    credits,
    dailyVideoLimit: plan.dailyVideoLimit,
    usedToday: stats.videosCount,
    remainingToday,
    adRewardsLeftToday,
    canPublish: plan.canPublish,
    canAutopilot: plan.canAutopilot,
    expiresAt: sub.expires_at,
  };
}

async function setUserCredential(userId, key, value) {
  await initSaasDb();
  const cleanKey = String(key || '').trim().toUpperCase().slice(0, 100);
  if (!cleanKey) throw new Error('Credential key is required');
  await run(
    `INSERT INTO user_credentials (user_id, credential_key, encrypted_value, updated_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(user_id, credential_key) DO UPDATE SET encrypted_value = excluded.encrypted_value, updated_at = excluded.updated_at`,
    [String(userId), cleanKey, encryptSecret(value), Date.now()]
  );
}

async function getUserCredential(userId, key) {
  await initSaasDb();
  const row = await get(
    'SELECT encrypted_value FROM user_credentials WHERE user_id = ? AND credential_key = ?',
    [String(userId), String(key || '').trim().toUpperCase()]
  );
  return row ? decryptSecret(row.encrypted_value) : null;
}

async function listUserCredentials(userId) {
  await initSaasDb();
  const rows = await all(
    'SELECT credential_key, encrypted_value FROM user_credentials WHERE user_id = ? ORDER BY credential_key',
    [String(userId)]
  );
  return Object.fromEntries(rows.map((row) => [
    row.credential_key,
    decryptSecret(row.encrypted_value),
  ]));
}

async function deleteUserCredential(userId, key) {
  await initSaasDb();
  await run(
    'DELETE FROM user_credentials WHERE user_id = ? AND credential_key = ?',
    [String(userId), String(key || '').trim().toUpperCase()]
  );
}

async function addAdminAudit(adminEmail, action, targetUserId = null, targetEmail = null, details = {}) {
  await initSaasDb();
  await run(
    `INSERT INTO admin_audit (id, admin_email, action, target_user_id, target_email, details_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [`aud_${crypto.randomUUID()}`, String(adminEmail), String(action), targetUserId, targetEmail, JSON.stringify(details), Date.now()]
  );
}

async function listAdminAudit(limit = 100) {
  await initSaasDb();
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const rows = await all(
    'SELECT * FROM admin_audit ORDER BY created_at DESC LIMIT ?',
    [safeLimit]
  );
  return rows.map((row) => ({
    id: row.id,
    adminEmail: row.admin_email,
    action: row.action,
    targetUserId: row.target_user_id,
    targetEmail: row.target_email,
    details: row.details_json ? JSON.parse(row.details_json) : {},
    createdAt: row.created_at,
  }));
}

async function createPaymentRequest(userId, userEmail, planId, screenshotUrl = null) {
  await initSaasDb();
  const plan = PLANS[planId];
  if (!plan) throw new Error('Unknown plan');
  await run(
    `INSERT INTO payment_requests (id, user_id, user_email, plan, amount_inr, status, screenshot_url, created_at)
     VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
    [`pay_${crypto.randomUUID()}`, String(userId), String(userEmail).toLowerCase(), planId, plan.priceInr, screenshotUrl, Date.now()]
  );
  return { ok: true };
}

async function listPaymentRequests(status = null) {
  await initSaasDb();
  const rows = status
    ? await all('SELECT * FROM payment_requests WHERE status = ? ORDER BY created_at DESC', [status])
    : await all('SELECT * FROM payment_requests ORDER BY created_at DESC');
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    userEmail: row.user_email,
    plan: row.plan,
    amountInr: row.amount_inr,
    status: row.status,
    paymentRef: row.payment_ref,
    screenshotUrl: row.screenshot_url,
    createdAt: row.created_at,
    reviewedAt: row.reviewed_at,
    reviewedBy: row.reviewed_by,
  }));
}

async function reviewPaymentRequest(paymentId, status, reviewer, paymentRef = null) {
  await initSaasDb();
  if (!['approved', 'rejected'].includes(status)) throw new Error('Invalid payment status');
  const payment = await get('SELECT * FROM payment_requests WHERE id = ?', [paymentId]);
  if (!payment) throw new Error('Payment request not found');
  if (payment.status !== 'pending') throw new Error('Payment request already reviewed');
  await run(
    `UPDATE payment_requests SET status = ?, reviewed_at = ?, reviewed_by = ?, payment_ref = ?
     WHERE id = ?`,
    [status, Date.now(), String(reviewer), paymentRef, paymentId]
  );
  if (status === 'approved') {
    await activateSubscription(payment.user_id, payment.plan, paymentRef || `upi_${paymentId}`, 30);
  }
  return { ok: true, status, plan: payment.plan };
}

async function getAdminRevenueSummary() {
  await initSaasDb();
  const subs = await all(
    `SELECT plan, price_inr, created_at, status FROM subscriptions`
  );
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const monthMs = 30 * dayMs;
  const paid = subs.filter((row) => Number(row.price_inr || 0) > 0);
  return {
    totalRevenue: paid.reduce((sum, row) => sum + Number(row.price_inr || 0), 0),
    todayRevenue: paid.filter((row) => now - Number(row.created_at) <= dayMs).reduce((sum, row) => sum + Number(row.price_inr || 0), 0),
    monthRevenue: paid.filter((row) => now - Number(row.created_at) <= monthMs).reduce((sum, row) => sum + Number(row.price_inr || 0), 0),
    activeSubscriptions: (await all(`SELECT COUNT(*) AS count FROM subscriptions WHERE status='active' AND expires_at>?`, [now]))[0]?.count || 0,
    planCounts: Object.fromEntries(
      (await all(`SELECT plan, COUNT(*) AS count FROM subscriptions WHERE status='active' AND expires_at>? GROUP BY plan`, [now]))
        .map((row) => [row.plan, row.count])
    ),
  };
}

async function listActivationHistory(limit = 100) {
  await initSaasDb();
  const safeLimit = Math.max(1, Math.min(500, Number(limit) || 100));
  const rows = await all(
    `SELECT s.*, u.name, u.email
     FROM subscriptions s
     LEFT JOIN users u ON u.id = s.user_id
     ORDER BY s.created_at DESC LIMIT ?`,
    [safeLimit]
  );
  return rows.map((row) => ({
    id: row.id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    plan: row.plan,
    planName: PLANS[row.plan]?.name || row.plan,
    priceInr: row.price_inr,
    status: row.status,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    paymentRef: row.payment_ref,
    createdAt: row.created_at,
  }));
}

async function getAdminUserDetail(userId) {
  await initSaasDb();
  const user = await findUserById(userId);
  if (!user) throw new Error('User not found');
  const subscriptions = await all(
    'SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC',
    [userId]
  );
  const usage = await all(
    'SELECT usage_date, videos_count, ad_rewards_count FROM daily_usage WHERE user_id = ? ORDER BY usage_date DESC',
    [userId]
  );
  const projects = await listUserProjects(userId);
  const entitlement = await getUserEntitlement(user);
  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      credits: Number(user.credits || 0),
      blocked: Boolean(user.blocked),
      blockedAt: user.blocked_at ? Number(user.blocked_at) : null,
      createdAt: Number(user.created_at || 0),
    },
    entitlement,
    subscriptions: subscriptions.map((row) => ({
      id: row.id,
      plan: row.plan,
      planName: PLANS[row.plan]?.name || row.plan,
      status: row.status,
      priceInr: row.price_inr,
      startsAt: row.starts_at,
      expiresAt: row.expires_at,
      paymentRef: row.payment_ref,
    })),
    usage: usage.map((row) => ({
      date: row.usage_date,
      videos: row.videos_count,
      adRewards: row.ad_rewards_count,
    })),
    projects: projects.map((project) => ({
      id: project.id,
      title: project.title,
      status: project.status,
      workflow: project.workflow,
      createdAtEpochMs: project.createdAtEpochMs,
    })),
  };
}

async function adjustUserCredits(userId, amount, reason = '') {
  await initSaasDb();
  const cleanAmount = Number(amount);
  if (!Number.isInteger(cleanAmount)) throw new Error('Credit amount must be a whole number');
  await run(
    'UPDATE users SET credits = MAX(0, COALESCE(credits, 0) + ?) WHERE id = ?',
    [cleanAmount, String(userId)]
  );
  return findUserById(userId);
}

async function setUserBlocked(userId, blocked) {
  await initSaasDb();
  const now = Date.now();
  await run(
    'UPDATE users SET blocked = ?, blocked_at = ? WHERE id = ?',
    [blocked ? 1 : 0, blocked ? now : null, String(userId)]
  );
  return { ok: true, blocked: Boolean(blocked) };
}

async function listRegisteredUsers() {
  await initSaasDb();
  const users = await all(`
    SELECT u.id, u.name, u.email, u.role, u.credits, u.created_at,
           COALESCE(u.blocked, 0) AS blocked,
           u.blocked_at
    FROM users u
    WHERE u.role = 'user'
    ORDER BY u.created_at DESC
  `);

  const output = [];
  for (const user of users) {
    const sub = await getActiveSubscription(user.id);
    const usage = await all(
      'SELECT usage_date, videos_count FROM daily_usage WHERE user_id = ?',
      [user.id]
    );
    const totalVideos = usage.reduce((sum, row) => sum + Number(row.videos_count || 0), 0);
    const todayStats = await getTodayStats(user.id);
    output.push({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      credits: Number(user.credits || 0),
      createdAt: Number(user.created_at || 0),
      blocked: Boolean(user.blocked),
      blockedAt: user.blocked_at ? Number(user.blocked_at) : null,
      plan: sub?.plan || 'free',
      planName: sub?.plan ? (PLANS[sub.plan]?.name || sub.plan) : 'Free Plan',
      subscriptionExpiry: sub?.expires_at ? Number(sub.expires_at) : null,
      totalVideos,
      videosToday: todayStats.videosCount,
    });
  }
  return output;
}

async function upsertUserProject(userId, project) {
  await initSaasDb();
  const id = String(project?.id || '').trim();
  if (!id) throw new Error('Project id is required');
  const now = Date.now();
  await run(
    `INSERT INTO user_projects (id, user_id, project_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       project_json = excluded.project_json,
       updated_at = excluded.updated_at
     WHERE user_projects.user_id = excluded.user_id`,
    [id, String(userId), JSON.stringify(project), now, now]
  );
}

async function listUserProjects(userId) {
  await initSaasDb();
  const rows = await all(
    'SELECT project_json FROM user_projects WHERE user_id = ? ORDER BY updated_at DESC',
    [String(userId)]
  );
  return rows.map((row) => JSON.parse(row.project_json));
}

async function deleteUserProject(userId, projectId) {
  await initSaasDb();
  await run(
    'DELETE FROM user_projects WHERE user_id = ? AND id = ?',
    [String(userId), String(projectId)]
  );
}

module.exports = {
  PLANS,
  initSaasDb,
  createUser,
  findUserByEmail,
  findUserById,
  activateSubscription,
  incrementTodayUsage,
  consumeUserCredit,
  grantAdRewardCredit,
  createAdRewardNonce,
  claimAdRewardCredit,
  getUserEntitlement,
  setUserCredential,
  getUserCredential,
  listUserCredentials,
  deleteUserCredential,
  upsertUserProject,
  listUserProjects,
  deleteUserProject,
  listRegisteredUsers,
  setUserBlocked,
  createPaymentRequest,
  listPaymentRequests,
  reviewPaymentRequest,
  getAdminRevenueSummary,
  addAdminAudit,
  listAdminAudit,
  listActivationHistory,
  getAdminUserDetail,
  adjustUserCredits,
};


// Ad telemetry logging
async function logAdTelemetry(userId, adUnit, eventType, status, nonce = null, rewardAmount = 0, errorCode = null, appVersion = null, buildType = null, platform = null) {
  await initSaasDb();
  await run(
    `INSERT INTO ad_telemetry (id, user_id, ad_unit, nonce, event_type, status, reward_amount, error_code, app_version, build_type, platform, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [`tel_${crypto.randomUUID()}`, String(userId), String(adUnit || '').slice(0, 150), nonce, eventType, status, rewardAmount, errorCode, appVersion, buildType, platform, Date.now()]
  );
}

async function getAdMetrics() {
  await initSaasDb();
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const monthMs = 30 * dayMs;
  
  const allEvents = await all(`SELECT * FROM ad_telemetry`);
  const todayEvents = allEvents.filter(e => now - Number(e.created_at) <= dayMs);
  const monthEvents = allEvents.filter(e => now - Number(e.created_at) <= monthMs);
  
  const sessionsIssued = allEvents.filter(e => e.event_type === 'session_issued').length;
  const adsLoaded = allEvents.filter(e => e.event_type === 'ad_loaded').length;
  const adsShown = allEvents.filter(e => e.event_type === 'ad_shown').length;
  const adsCompleted = allEvents.filter(e => e.event_type === 'ad_completed').length;
  const rewardsClaimed = allEvents.filter(e => e.event_type === 'reward_claimed').length;
  const replayAttempts = allEvents.filter(e => e.event_type === 'replay_attempt').length;
  
  const creditsGranted = allEvents.filter(e => e.event_type === 'reward_claimed' && e.status === 'success').reduce((sum, e) => sum + Number(e.reward_amount || 0), 0);
  
  return {
    allTime: {
      sessionsIssued,
      adsLoaded,
      adsShown,
      adsCompleted,
      rewardsClaimed,
      replayAttempts,
      creditsGranted,
      fillRate: adsLoaded > 0 ? ((adsShown / adsLoaded) * 100).toFixed(1) : 0,
      completionRate: adsShown > 0 ? ((adsCompleted / adsShown) * 100).toFixed(1) : 0,
      rewardRate: adsCompleted > 0 ? ((rewardsClaimed / adsCompleted) * 100).toFixed(1) : 0,
    },
    today: {
      sessionsIssued: todayEvents.filter(e => e.event_type === 'session_issued').length,
      adsLoaded: todayEvents.filter(e => e.event_type === 'ad_loaded').length,
      adsShown: todayEvents.filter(e => e.event_type === 'ad_shown').length,
      adsCompleted: todayEvents.filter(e => e.event_type === 'ad_completed').length,
      rewardsClaimed: todayEvents.filter(e => e.event_type === 'reward_claimed').length,
      creditsGranted: todayEvents.filter(e => e.event_type === 'reward_claimed' && e.status === 'success').reduce((sum, e) => sum + Number(e.reward_amount || 0), 0),
    },
    month: {
      sessionsIssued: monthEvents.filter(e => e.event_type === 'session_issued').length,
      adsLoaded: monthEvents.filter(e => e.event_type === 'ad_loaded').length,
      adsShown: monthEvents.filter(e => e.event_type === 'ad_shown').length,
      adsCompleted: monthEvents.filter(e => e.event_type === 'ad_completed').length,
      rewardsClaimed: monthEvents.filter(e => e.event_type === 'reward_claimed').length,
      creditsGranted: monthEvents.filter(e => e.event_type === 'reward_claimed' && e.status === 'success').reduce((sum, e) => sum + Number(e.reward_amount || 0), 0),
    },
  };
}
