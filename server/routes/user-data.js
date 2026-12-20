'use strict';

const express = require('express');
const {
  setUserCredential,
  getUserCredential,
  listUserCredentials,
  deleteUserCredential,
  upsertUserProject,
  listUserProjects,
  deleteUserProject,
} = require('../saas-db');

const router = express.Router();

router.get('/credentials/status', (req, res) => {
  if (!req.user || req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  const keys = {
    GEMINI_API_KEY: 'GEMINI_API_KEY',
    ZERNIO_API_KEY: 'ZERNIO_API_KEY',
    YOUTUBE_OAUTH_CLIENT_ID: 'YOUTUBE_CLIENT_ID',
    YOUTUBE_OAUTH_CLIENT_SECRET: 'YOUTUBE_CLIENT_SECRET',
    YOUTUBE_OAUTH_REFRESH_TOKEN: 'YOUTUBE_REFRESH_TOKEN',
    FB_APP_ID: 'FB_APP_ID',
    FB_APP_SECRET: 'FB_APP_SECRET',
    FB_PAGE_ID: 'FB_PAGE_ID',
    FB_PAGE_ACCESS_TOKEN: 'FB_PAGE_ACCESS_TOKEN',
  };
  const credentials = {};
  for (const [appKey, envKey] of Object.entries(keys)) {
    credentials[appKey] = Boolean(String(process.env[envKey] || '').trim());
  }
  return res.json({ credentials });
});

function getUserId(req) {
  if (!req.user || req.user.role === 'admin') return null;
  return req.user.userId || req.user.id || req.user.sub || null;
}

router.use((req, res, next) => {
  if (!getUserId(req)) return res.status(403).json({ error: 'User account required' });
  return next();
});

router.get('/credentials', async (req, res) => {
  try {
    return res.json({ credentials: await listUserCredentials(getUserId(req)) });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load credentials' });
  }
});

router.put('/credentials/:key', async (req, res) => {
  try {
    const key = String(req.params.key || '').toUpperCase();
    const value = String(req.body?.value || '');
    await setUserCredential(getUserId(req), key, value);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to save credential' });
  }
});

router.delete('/credentials/:key', async (req, res) => {
  try {
    await deleteUserCredential(getUserId(req), req.params.key);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to delete credential' });
  }
});

router.get('/projects', async (req, res) => {
  try {
    return res.json({ projects: await listUserProjects(getUserId(req)) });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to load projects' });
  }
});

router.put('/projects/:id', async (req, res) => {
  try {
    await upsertUserProject(getUserId(req), req.body?.project);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to save project' });
  }
});

router.delete('/projects/:id', async (req, res) => {
  try {
    await deleteUserProject(getUserId(req), req.params.id);
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Failed to delete project' });
  }
});

module.exports = router;
