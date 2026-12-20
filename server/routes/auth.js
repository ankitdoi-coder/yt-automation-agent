'use strict';

const express = require('express');
const { z } = require('zod');
const { hashPassword, signJwt, verifyPassword } = require('../auth-jwt');
const { createUser, findUserByEmail, findUserById, getUserEntitlement } = require('../saas-db');
const { validateBody } = require('./validate');

const router = express.Router();

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required').max(150),
  password: z.string().min(1, 'Password is required').max(200),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Valid email is required').max(150),
  password: z.string().min(6, 'Password must be at least 6 characters').max(200),
});

router.post('/register', validateBody(registerSchema), async (req, res) => {
  try {
    const { name, email, password } = req.validated;
    const jwtSecret = String(process.env.JWT_SECRET || '').trim();
    if (!jwtSecret) {
      return res.status(503).json({ error: 'Authentication is not configured on server' });
    }

    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const cleanEmail = email.toLowerCase();
    if (adminEmail && cleanEmail === adminEmail) {
      return res.status(409).json({ error: 'This email is reserved. Please use another email.' });
    }

    const existing = await findUserByEmail(cleanEmail);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists. Please sign in.' });
    }

    const passwordHash = hashPassword(password);
    const user = await createUser({ name, email: cleanEmail, passwordHash, role: 'user' });
    const entitlement = await getUserEntitlement(user);

    const expiresInSec = 7 * 24 * 3600;
    const token = signJwt(
      { sub: user.email, userId: user.id, role: 'user', name: user.name },
      jwtSecret,
      expiresInSec
    );

    return res.status(201).json({
      token,
      expiresInSec,
      user: {
        id: user.id,
        email: user.email,
        role: 'user',
        name: user.name,
        entitlement,
      },
    });
  } catch (err) {
    console.error('[Auth Register Error]', err);
    return res.status(500).json({ error: err?.message || 'Registration failed' });
  }
});

router.post('/login', validateBody(loginSchema), async (req, res) => {
  try {
    const { email, password } = req.validated;
    const adminEmail = String(process.env.ADMIN_EMAIL || '').trim().toLowerCase();
    const adminHash = String(process.env.ADMIN_PASSWORD_HASH || '').trim();
    const jwtSecret = String(process.env.JWT_SECRET || '').trim();

    if (!jwtSecret) {
      return res.status(503).json({ error: 'Authentication is not configured on server' });
    }

    const cleanEmail = email.toLowerCase();

    // 1. Admin login check
    if (adminEmail && adminHash && cleanEmail === adminEmail) {
      if (!verifyPassword(password, adminHash)) {
        return res.status(401).json({ error: 'Invalid email or password' });
      }
      const expiresInSec = 7 * 24 * 3600;
      const token = signJwt({ sub: adminEmail, role: 'admin', name: 'Admin' }, jwtSecret, expiresInSec);
      const entitlement = await getUserEntitlement({ role: 'admin' });
      return res.json({
        token,
        expiresInSec,
        user: {
          email: adminEmail,
          role: 'admin',
          name: 'Admin',
          entitlement,
        },
      });
    }

    // 2. Normal SaaS user login check
    const dbUser = await findUserByEmail(cleanEmail);
    if (!dbUser || !verifyPassword(password, dbUser.password_hash)) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }
    if (Number(dbUser.blocked || 0) === 1) {
      return res.status(403).json({
        error: 'You were blocked by admin. Please contact admin: ankitdoi82@gmail.com or WhatsApp +91 8239512145',
        code: 'ACCOUNT_BLOCKED',
      });
    }

    const entitlement = await getUserEntitlement(dbUser);
    const expiresInSec = 7 * 24 * 3600;
    const token = signJwt(
      { sub: dbUser.email, userId: dbUser.id, role: dbUser.role, name: dbUser.name },
      jwtSecret,
      expiresInSec
    );

    return res.json({
      token,
      expiresInSec,
      user: {
        id: dbUser.id,
        email: dbUser.email,
        role: dbUser.role,
        name: dbUser.name,
        entitlement,
      },
    });
  } catch (err) {
    console.error('[Auth Login Error]', err);
    return res.status(500).json({ error: err?.message || 'Login failed' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const reqUser = req.user || { sub: 'token-client', role: 'admin', name: 'Admin' };
    if (reqUser.role === 'admin') {
      const entitlement = await getUserEntitlement({ role: 'admin' });
      return res.json({
        user: {
          email: reqUser.sub || 'admin',
          role: 'admin',
          name: reqUser.name || 'Admin',
          entitlement,
        },
      });
    }

    const dbUser = reqUser.userId
      ? await findUserById(reqUser.userId)
      : await findUserByEmail(reqUser.sub);

    if (!dbUser) {
      return res.status(401).json({ error: 'User account not found' });
    }
    if (Number(dbUser.blocked || 0) === 1) {
      return res.status(403).json({
        error: 'You were blocked by admin. Please contact admin: ankitdoi82@gmail.com or WhatsApp +91 8239512145',
        code: 'ACCOUNT_BLOCKED',
      });
    }

    const entitlement = await getUserEntitlement(dbUser);
    return res.json({
      user: {
        id: dbUser.id,
        email: dbUser.email,
        role: dbUser.role,
        name: dbUser.name,
        entitlement,
      },
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load profile' });
  }
});

module.exports = router;
