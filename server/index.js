'use strict';

require('dotenv').config({ path: require('path').resolve(__dirname, '..', '.env') });

const crypto = require('crypto');
const express = require('express');
const rateLimit = require('express-rate-limit');
const os = require('os');
const { SequentialJobQueue } = require('./job-queue');
const { verifyJwt } = require('./auth-jwt');
const authRouter = require('./routes/auth');
const billingRouter = require('./routes/billing');
const quizRouter = require('./routes/quiz');
const scriptRouter = require('./routes/script');
const ttsRouter = require('./routes/tts');
const { createRenderRouter } = require('./routes/render');
const publishRouter = require('./routes/publish');
const userDataRouter = require('./routes/user-data');
const { getUserEntitlement, initSaasDb } = require('./saas-db');

const app = express();
app.set('trust proxy', 1);

const PORT = Number(process.env.PORT || process.env.SERVER_PORT || 3001);
const API_TOKEN = String(process.env.APP_API_TOKEN || '').trim();
const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();
const NODE_ENV = String(process.env.NODE_ENV || '').trim();
const ALLOW_INSECURE_DEV_AUTH = process.env.ALLOW_INSECURE_DEV_AUTH === '1';
if (NODE_ENV !== 'production' && !API_TOKEN && !JWT_SECRET) {
  if (!ALLOW_INSECURE_DEV_AUTH) {
    throw new Error('Authentication configuration required: set JWT_SECRET or APP_API_TOKEN');
  }
}
if (NODE_ENV === 'production' && !JWT_SECRET && !API_TOKEN) {
  throw new Error('Production requires JWT_SECRET or APP_API_TOKEN');
}

const jobQueue = new SequentialJobQueue();
app.locals.jobQueue = jobQueue;

function constantTimeTokenMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// CORS for React Native / Expo Go / Web
app.use((req, res, next) => {
  const allowedOrigins = String(process.env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  const origin = String(req.headers.origin || '').trim();
  if (!origin || allowedOrigins.length === 0 || allowedOrigins.includes(origin)) {
    if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  return next();
});

app.use(express.json({ limit: '1mb' }));

// Public health check (no auth, no rate limit)
app.get('/api/health', (_req, res) => {
  const mem = process.memoryUsage();
  res.json({
    ok: true,
    service: 'examiq-studio-server',
    uptimeSec: Math.round(process.uptime()),
    memoryMb: {
      rss: Math.round(mem.rss / 1024 / 1024),
      heapUsed: Math.round(mem.heapUsed / 1024 / 1024),
      systemFree: Math.round(os.freemem() / 1024 / 1024),
      systemTotal: Math.round(os.totalmem() / 1024 / 1024),
    },
    queue: jobQueue.getStats(),
    authRequired: Boolean(API_TOKEN),
  });
});

// Constant-time Bearer token (JWT or APP_API_TOKEN) auth on all /api routes except GET /api/health, POST /api/auth/login, POST /api/auth/register
app.use('/api', (req, res, next) => {
  if (req.method === 'GET' && req.path === '/health') return next();
  if (req.method === 'POST' && (req.path === '/auth/login' || req.path === '/auth/register')) return next();
  if (!API_TOKEN && !JWT_SECRET) return next();

  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (JWT_SECRET) {
    const jwtPayload = verifyJwt(token, JWT_SECRET);
    if (jwtPayload) {
      req.user = jwtPayload;
      return next();
    }
  }

  if (API_TOKEN && constantTimeTokenMatch(token, API_TOKEN)) {
    req.user = { sub: 'api-token', role: 'admin', name: 'Admin' };
    return next();
  }

  return res.status(401).json({ error: 'Unauthorized: invalid or missing Bearer token' });
});

// Rate limiters
const generalApiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests, please try again in a minute.' },
});

const renderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Render rate limit exceeded (max 5 renders per 10 minutes).' },
});

const quizLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Quiz generation rate limit exceeded (max 15 requests per 10 minutes).' },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many login attempts. Please wait 15 minutes.' },
});

app.use('/api', generalApiLimiter);
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/render', renderLimiter);
app.use('/api/quiz/generate', quizLimiter);

// SaaS subscription & daily quota gate for non-admin users
async function requireActiveSubscription(req, res, next) {
  try {
    if (!req.user || req.user.role === 'admin') return next();
    const ent = await getUserEntitlement(req.user);
    req.entitlement = ent;
    if (ent.locked) {
      return res.status(403).json({
        error: 'Subscription required. Please choose a plan to unlock GK Quiz Studio.',
        code: 'PLAN_REQUIRED',
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

async function requireRenderQuota(req, res, next) {
  try {
    if (!req.user || req.user.role === 'admin') return next();
    const ent = req.entitlement || (await getUserEntitlement(req.user));
    if (ent.plan === 'free' || ent.plan === 'starter') {
      if (ent.credits <= 0) {
        return res.status(403).json({
          error: 'No video credits remaining! Watch an ad or buy a plan to continue.',
          code: 'PLAN_REQUIRED',
        });
      }
      return next();
    }
    if (ent.dailyVideoLimit > 0 && ent.usedToday >= ent.dailyVideoLimit) {
      return res.status(429).json({
        error: `Daily limit reached (${ent.usedToday}/${ent.dailyVideoLimit} videos today on ${ent.planName} plan). Upgrade for more!`,
        code: 'QUOTA_EXCEEDED',
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

async function requirePublishAccess(req, res, next) {
  try {
    if (!req.user || req.user.role === 'admin') return next();
    if (req.method === 'GET' && req.path === '/status') return next();
    const ent = req.entitlement || (await getUserEntitlement(req.user));
    if (!ent.canPublish) {
      return res.status(403).json({
        error: 'Direct posting to YT/FB/Insta requires Gold or Platinum plan.',
        code: 'UPGRADE_REQUIRED',
      });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

app.use('/api/auth', authRouter);
app.use('/api/billing', billingRouter);
app.use('/api/quiz', requireActiveSubscription, quizRouter);
app.use('/api/script', requireActiveSubscription, scriptRouter);
app.use('/api/tts', requireActiveSubscription, ttsRouter);
app.use('/api/render', requireActiveSubscription, requireRenderQuota);
app.use('/api', createRenderRouter(jobQueue));
app.use('/api/publish', requireActiveSubscription, requirePublishAccess, publishRouter);
app.use('/api/user', userDataRouter);

app.use((err, _req, res, _next) => {
  if (err && err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Payload too large (max 1mb).' });
  }
  console.error('[Server Error]', err);
  return res.status(500).json({ error: err?.message || 'Internal server error' });
});

if (require.main === module) {
  initSaasDb()
    .then(() => {
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`[ExamIQ Server] Listening on http://0.0.0.0:${PORT}`);
        console.log(`[ExamIQ Server] Auth guard: ${API_TOKEN ? 'ENABLED (APP_API_TOKEN)' : 'DISABLED (dev mode)'}`);
      });
    })
    .catch((err) => {
      console.error('[ExamIQ Server] Failed to initialize SaaS DB:', err);
      process.exit(1);
    });
}

module.exports = { app, jobQueue };
