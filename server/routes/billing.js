'use strict';

const express = require('express');
const { z } = require('zod');
const {
  PLANS,
  activateSubscription,
  consumeUserCredit,
  findUserByEmail,
  findUserById,
  getUserEntitlement,
  grantAdRewardCredit,
  incrementTodayUsage,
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
  createAdRewardNonce,
  claimAdRewardCredit,
  logAdTelemetry,
  getAdMetrics,
} = require('../saas-db');
const { validateBody } = require('./validate');

const router = express.Router();

const adminActivateSchema = z.object({
  email: z.string().trim().email('Valid user email is required').max(150),
  planId: z.enum(['starter', 'bronze', 'silver', 'gold', 'platinum']),
  days: z.number().int().min(1).max(365).optional(),
  paymentRef: z.string().trim().max(120).optional(),
});

router.get('/plans', async (req, res) => {
  try {
    const entitlement = await getUserEntitlement(req.user || { role: 'admin' });
    const razorpayConfigured = Boolean(
      process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET
    );
    return res.json({
      plans: Object.values(PLANS),
      entitlement,
      razorpayConfigured,
      adminContact: 'ankitdoi82@gmail.com',
      adminWhatsapp: '8239512145',
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load plans' });
  }
});

router.post('/admin/activate', validateBody(adminActivateSchema), async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const { email, planId, days, paymentRef } = req.validated;
    const user = await findUserByEmail(email);
    if (!user) {
      return res.status(404).json({ error: `No registered user found with email ${email}` });
    }

    const sub = await activateSubscription(
      user.id,
      planId,
      paymentRef || `admin_grant_${Date.now()}`,
      days || 30
    );
    const entitlement = await getUserEntitlement(user);
    await addAdminAudit(req.user.sub || 'admin', 'activate_plan', user.id, user.email, { planId, days: days || 30, paymentRef });

    return res.json({
      ok: true,
      user: { id: user.id, name: user.name, email: user.email },
      subscription: sub,
      entitlement,
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to activate plan' });
  }
});

router.get('/admin/users', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    return res.json({ users: await listRegisteredUsers() });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load users' });
  }
});

router.post('/admin/users/:id/block', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const blocked = req.body?.blocked !== false;
    const result = await setUserBlocked(req.params.id, blocked);
    const user = await findUserById(req.params.id).catch(() => null);
    await addAdminAudit(
      req.user.sub || 'admin',
      blocked ? 'block_user' : 'unblock_user',
      req.params.id,
      user?.email || null,
      {}
    );
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to update user access' });
  }
});

router.post('/payment-request', async (req, res) => {
  try {
    if (!req.user || req.user.role === 'admin') {
      return res.status(403).json({ error: 'User account required' });
    }
    const planId = String(req.body?.planId || '');
    const screenshotUrl = req.body?.screenshotUrl ? String(req.body.screenshotUrl).slice(0, 500) : null;
    const userId = req.user.userId || req.user.id || req.user.sub;
    const user = await findUserByEmail(req.user.sub);
    if (!user) return res.status(404).json({ error: 'User account not found' });
    await createPaymentRequest(user.id, user.email, planId, screenshotUrl);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Unable to create payment request' });
  }
});

router.get('/admin/payments', async (req, res) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  return res.json({ payments: await listPaymentRequests(req.query?.status || null) });
});

router.post('/admin/payments/:id/review', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    const status = String(req.body?.status || '');
    const paymentRef = req.body?.paymentRef ? String(req.body.paymentRef).slice(0, 120) : null;
    const result = await reviewPaymentRequest(req.params.id, status, req.user.sub || 'admin', paymentRef);
    await addAdminAudit(req.user.sub || 'admin', `payment_${status}`, null, null, { paymentId: req.params.id, paymentRef });
    return res.json(result);
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Unable to review payment' });
  }
});

router.get('/admin/revenue', async (req, res) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  return res.json(await getAdminRevenueSummary());
});

router.get('/admin/activation-history', async (req, res) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  return res.json({ activations: await listActivationHistory(req.query?.limit) });
});

router.get('/admin/audit', async (req, res) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  return res.json({ audit: await listAdminAudit(req.query?.limit) });
});

router.get('/admin/users/:id/detail', async (req, res) => {
  if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
  try {
    return res.json(await getAdminUserDetail(req.params.id));
  } catch (err) {
    return res.status(404).json({ error: err?.message || 'User not found' });
  }
});

router.post('/admin/users/:id/credits', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    const amount = Number(req.body?.amount);
    const reason = String(req.body?.reason || '').slice(0, 200);
    const user = await adjustUserCredits(req.params.id, amount, reason);
    await addAdminAudit(req.user.sub || 'admin', 'adjust_credits', req.params.id, user.email, { amount, reason });
    return res.json({ ok: true, credits: Number(user.credits || 0) });
  } catch (err) {
    return res.status(400).json({ error: err?.message || 'Unable to adjust credits' });
  }
});

router.post('/ad-reward', async (req, res) => {
  return res.status(410).json({
    error: 'Direct ad credit claiming is disabled. Start and complete a rewarded ad session.',
    code: 'AD_SESSION_REQUIRED',
  });
});

router.post('/ad-reward/session', async (req, res) => {
  try {
    if (!req.user || req.user.role === 'admin') return res.status(403).json({ error: 'User account required' });
    const userId = req.user.userId || req.user.id || req.user.sub;
    if (!userId) return res.status(401).json({ error: 'User account not found' });
    
    const adUnit = String(req.body?.adUnit || 'rewarded').slice(0, 150);
    const nonce = await createAdRewardNonce(userId, adUnit);
    
    await logAdTelemetry(
      userId,
      adUnit,
      'session_issued',
      'success',
      nonce,
      0,
      null,
      req.body?.appVersion,
      req.body?.buildType,
      req.body?.platform
    );
    
    return res.json({ ok: true, nonce, expiresInSec: 600 });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Unable to start ad reward session' });
  }
});

router.post('/ad-reward/claim', async (req, res) => {
  try {
    if (!req.user || req.user.role === 'admin') return res.status(403).json({ error: 'User account required' });
    const userId = req.user.userId || req.user.id || req.user.sub;
    if (!userId) return res.status(401).json({ error: 'User account not found' });
    
    const nonce = String(req.body?.nonce || '').trim();
    const adUnit = String(req.body?.adUnit || 'rewarded').slice(0, 150);
    
    try {
      await claimAdRewardCredit(userId, nonce);
      
      await logAdTelemetry(
        userId,
        adUnit,
        'reward_claimed',
        'success',
        nonce,
        1,
        null,
        req.body?.appVersion,
        req.body?.buildType,
        req.body?.platform
      );
      
      const entitlement = await getUserEntitlement(req.user);
      return res.json({ ok: true, entitlement });
    } catch (err) {
      const errorCode = err?.code || 'CLAIM_FAILED';
      
      if (err?.message?.includes('already claimed')) {
        await logAdTelemetry(
          userId,
          adUnit,
          'replay_attempt',
          'blocked',
          nonce,
          0,
          'REPLAY_DETECTED',
          req.body?.appVersion,
          req.body?.buildType,
          req.body?.platform
        );
      } else {
        await logAdTelemetry(
          userId,
          adUnit,
          'reward_claimed',
          'failed',
          nonce,
          0,
          errorCode,
          req.body?.appVersion,
          req.body?.buildType,
          req.body?.platform
        );
      }
      
      const status = err?.code === 'AD_LIMIT_REACHED' ? 429 : 400;
      return res.status(status).json({ error: err?.message || 'Unable to grant ad reward', code: errorCode });
    }
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Claim processing failed' });
  }
});

router.get('/admin/ad-metrics', async (req, res) => {
  try {
    if (!req.user || req.user.role !== 'admin') return res.status(403).json({ error: 'Admin access required' });
    const metrics = await getAdMetrics();
    return res.json(metrics);
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load ad metrics' });
  }
});

router.post('/consume-semi', async (req, res) => {
  try {
    if (!req.user || req.user.role === 'admin') {
      const entitlement = await getUserEntitlement({ role: 'admin' });
      return res.json({ ok: true, entitlement });
    }
    const ent = await getUserEntitlement(req.user);
    const userId = req.user.userId || req.user.id || req.user.sub;

    if (ent.plan === 'free' || ent.plan === 'starter') {
      if (ent.credits <= 0) {
        return res.status(403).json({
          error: 'No video credits left! Watch a quick ad (+1 free credit) or buy a plan.',
          code: 'PLAN_REQUIRED',
        });
      }
      if (userId) await consumeUserCredit(userId);
      const updatedEnt = await getUserEntitlement(req.user);
      return res.json({ ok: true, entitlement: updatedEnt });
    }

    if (ent.locked) {
      return res.status(403).json({
        error: 'Subscription required. Please choose a plan to create videos.',
        code: 'PLAN_REQUIRED',
      });
    }
    if (ent.dailyVideoLimit > 0 && ent.usedToday >= ent.dailyVideoLimit) {
      return res.status(429).json({
        error: `Daily limit reached (${ent.usedToday}/${ent.dailyVideoLimit} videos today on ${ent.planName} plan). Upgrade for more!`,
        code: 'QUOTA_EXCEEDED',
      });
    }
    if (userId) {
      await incrementTodayUsage(userId);
    }
    const updatedEnt = await getUserEntitlement(req.user);
    return res.json({ ok: true, entitlement: updatedEnt });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Quota check failed' });
  }
});

module.exports = router;
