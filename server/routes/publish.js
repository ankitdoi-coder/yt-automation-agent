'use strict';

const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const dns = require('dns').promises;
const { spawn } = require('child_process');
const axios = require('axios');
const { FacebookUploader } = require('../../facebook/fb-uploader');
const { ZernioUploader } = require('../../facebook/zernio-uploader');
const { RENDERS_DIR } = require('./render');
const { validateBody, publishRequestSchema } = require('./validate');

let ffmpegBin = 'ffmpeg';
try {
  const staticPath = require('ffmpeg-static');
  if (staticPath && fs.existsSync(staticPath)) ffmpegBin = staticPath;
} catch {
  // fallback to system ffmpeg
}

const router = express.Router();

function isYouTubeConfigured() {
  return Boolean(
    process.env.YOUTUBE_CLIENT_ID &&
    process.env.YOUTUBE_CLIENT_SECRET &&
    process.env.YOUTUBE_REFRESH_TOKEN
  );
}

function isFacebookDirectConfigured() {
  return Boolean(process.env.FB_PAGE_ID && process.env.FB_PAGE_ACCESS_TOKEN);
}

function isZernioConfigured() {
  return Boolean(process.env.ZERNIO_API_KEY);
}

function isPrivateAddress(address) {
  if (net.isIPv4(address)) {
    const parts = address.split('.').map(Number);
    return (
      parts[0] === 10 ||
      parts[0] === 127 ||
      (parts[0] === 169 && parts[1] === 254) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
      (parts[0] === 192 && parts[1] === 168) ||
      parts[0] === 0 ||
      parts[0] >= 224
    );
  }
  if (net.isIPv6(address)) {
    const normalized = address.toLowerCase();
    return (
      normalized === '::1' ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd')
    );
  }
  return true;
}

async function assertSafeRemoteUrl(rawUrl) {
  const parsed = new URL(rawUrl);
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error('Only HTTP or HTTPS video URLs are allowed');
  }
  if (parsed.username || parsed.password) {
    throw new Error('Credentials in video URLs are not allowed');
  }
  const addresses = await dns.lookup(parsed.hostname, { all: true });
  if (!addresses.length || addresses.some((entry) => isPrivateAddress(entry.address))) {
    throw new Error('Private or reserved-network video URLs are not allowed');
  }
  return parsed;
}

router.get('/status', (_req, res) => {
  res.json({
    youtube: isYouTubeConfigured(),
    facebook: isFacebookDirectConfigured() || isZernioConfigured(),
    instagram: isZernioConfigured(),
    zernio: isZernioConfigured(),
  });
});

// Stream raw video binary from phone (Semi Automation) directly to disk (0 RAM buffering)
router.post('/upload', (req, res) => {
  const uploadId = `pub_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const rawName = String(req.headers['x-filename'] || 'video.mp4').toLowerCase();
  const isWebm = rawName.endsWith('.webm');
  const rawPath = path.join(RENDERS_DIR, `${uploadId}${isWebm ? '.webm' : '.mp4'}`);
  const finalMp4Path = path.join(RENDERS_DIR, `${uploadId}.mp4`);

  const ws = fs.createWriteStream(rawPath);
  req.pipe(ws);

  ws.on('error', (err) => {
    fs.rmSync(rawPath, { force: true });
    return res.status(500).json({ error: err?.message || 'Upload failed' });
  });

  ws.on('finish', () => {
    if (!isWebm) {
      return res.json({ jobId: uploadId, format: 'mp4' });
    }
    const ff = spawn(ffmpegBin, [
      '-y', '-i', rawPath,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '24', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '96k', '-movflags', '+faststart',
      finalMp4Path,
    ]);
    ff.on('close', (code) => {
      fs.rmSync(rawPath, { force: true });
      if (code !== 0) {
        fs.rmSync(finalMp4Path, { force: true });
        return res.status(500).json({ error: `WebM to MP4 conversion failed (code ${code})` });
      }
      return res.json({ jobId: uploadId, format: 'mp4', convertedFrom: 'webm' });
    });
    ff.on('error', (err) => {
      fs.rmSync(rawPath, { force: true });
      return res.status(500).json({ error: err?.message || 'FFmpeg error' });
    });
  });
});

async function uploadToYouTube({ videoPath, title, description, tags = [], privacyStatus = 'public' }) {
  if (!isYouTubeConfigured()) {
    throw new Error('YouTube OAuth credentials (YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN) not set in server .env');
  }

  const { google } = require('googleapis');
  const oauth2Client = new google.auth.OAuth2(
    process.env.YOUTUBE_CLIENT_ID,
    process.env.YOUTUBE_CLIENT_SECRET
  );
  oauth2Client.setCredentials({ refresh_token: process.env.YOUTUBE_REFRESH_TOKEN });

  const youtube = google.youtube({ version: 'v3', auth: oauth2Client });
  const response = await youtube.videos.insert({
    part: ['snippet', 'status'],
    requestBody: {
      snippet: {
        title: String(title || 'ExamIQ Bharat GK Quiz #Shorts').slice(0, 100),
        description: String(description || 'Daily GK Quiz for SSC, Railway, UPSC #Shorts'),
        tags: Array.isArray(tags) ? tags.slice(0, 20) : ['GK', 'Shorts', 'ExamIQ'],
        categoryId: '27',
        defaultLanguage: 'hi',
      },
      status: {
        privacyStatus: ['public', 'unlisted', 'private'].includes(privacyStatus) ? privacyStatus : 'public',
        selfDeclaredMadeForKids: false,
      },
    },
    media: {
      body: fs.createReadStream(videoPath),
    },
  });

  const videoId = response?.data?.id;
  return {
    platform: 'youtube',
    success: true,
    id: videoId,
    url: videoId ? `https://youtube.com/shorts/${videoId}` : null,
  };
}

router.post('/', validateBody(publishRequestSchema), async (req, res) => {
  const {
    jobId,
    videoUrl: explicitUrl,
    title,
    description,
    tags,
    privacyStatus,
    platforms,
    firstComment,
  } = req.validated;

  let resolvedPath = null;
  let tempDownloadedPath = null;

  if (!resolvedPath && jobId) {
    const cleanId = String(jobId).replace(/[^a-zA-Z0-9_-]/g, '');
    const job = req.app.locals.jobQueue?.getJob(cleanId);
    if (job?.ownerUserId && req.user?.role !== 'admin') {
      const ownerId = req.user?.userId || req.user?.id || req.user?.sub;
      if (job.ownerUserId !== ownerId) {
        return res.status(403).json({ error: 'This rendered video belongs to another user' });
      }
    }
    const localCandidate = path.join(RENDERS_DIR, `${cleanId}.mp4`);
    if (fs.existsSync(localCandidate)) {
      resolvedPath = localCandidate;
    }
  }

  if (!resolvedPath) {
    const cleanId = String(jobId || 'url').replace(/[^a-zA-Z0-9_-]/g, '');
    const job = jobId ? req.app.locals.jobQueue?.getJob(cleanId) : null;
    const remoteUrl = explicitUrl || (job?.downloadUrl && /^https?:\/\//i.test(job.downloadUrl) ? job.downloadUrl : null);
    if (remoteUrl) {
      await assertSafeRemoteUrl(remoteUrl);
      tempDownloadedPath = path.join(os.tmpdir(), `examiq_pub_${cleanId}_${Date.now()}.mp4`);
      const resp = await axios.get(remoteUrl, {
        responseType: 'stream',
        timeout: 60000,
        maxRedirects: 0,
        validateStatus: (status) => status >= 200 && status < 300,
      });
      await new Promise((resolve, reject) => {
        const ws = fs.createWriteStream(tempDownloadedPath);
        resp.data.pipe(ws);
        ws.on('finish', resolve);
        ws.on('error', reject);
      });
      resolvedPath = tempDownloadedPath;
    }
  }

  if (!resolvedPath || !fs.existsSync(resolvedPath)) {
    return res.status(404).json({ error: 'Rendered MP4 file not found on server or cloud. Render the video first.' });
  }

  try {
    const targetList = Array.isArray(platforms) ? platforms.map((p) => String(p).toLowerCase()) : ['youtube'];
    const results = {};

  if (targetList.includes('youtube')) {
    try {
      results.youtube = await uploadToYouTube({
        videoPath: resolvedPath,
        title,
        description,
        tags,
        privacyStatus,
      });
    } catch (err) {
      results.youtube = { platform: 'youtube', success: false, error: err?.message || String(err) };
    }
  }

  const needsFb = targetList.includes('facebook');
  const needsIg = targetList.includes('instagram');

  if (needsFb || needsIg) {
    if (isZernioConfigured()) {
      try {
        const zernio = new ZernioUploader();
        const targets = [];
        if (needsFb) targets.push('facebook');
        if (needsIg) targets.push('instagram');
        const zRes = await zernio.publishMultiReel(resolvedPath, {
          title,
          description,
          firstComment,
          targets,
        });
        if (needsFb) results.facebook = { platform: 'facebook', success: true, detail: zRes };
        if (needsIg) results.instagram = { platform: 'instagram', success: true, detail: zRes };
      } catch (err) {
        if (needsFb) results.facebook = { platform: 'facebook', success: false, error: err?.message || String(err) };
        if (needsIg) results.instagram = { platform: 'instagram', success: false, error: err?.message || String(err) };
      }
    } else {
      if (needsFb) {
        try {
          const fb = new FacebookUploader();
          const fbRes = await fb.publishReel(resolvedPath, { title, description });
          results.facebook = { platform: 'facebook', success: true, detail: fbRes };
        } catch (err) {
          results.facebook = { platform: 'facebook', success: false, error: err?.message || String(err) };
        }
      }
      if (needsIg) {
        results.instagram = {
          platform: 'instagram',
          success: false,
          error: 'Instagram Reels publishing requires ZERNIO_API_KEY in server .env',
        };
      }
    }
  }

  const anySuccess = Object.values(results).some((r) => r && r.success);
  return res.status(anySuccess ? 200 : 500).json({ results });
  } finally {
    if (tempDownloadedPath) {
      fs.rmSync(tempDownloadedPath, { force: true });
    }
  }
});

module.exports = router;
