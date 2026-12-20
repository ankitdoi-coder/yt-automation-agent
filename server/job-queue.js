'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.resolve(__dirname, 'data');
const JOBS_FILE = path.join(DATA_DIR, 'jobs.json');
const JOB_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MAX_JOBS = 50;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000; // 10 minutes

/**
 * Sequential 1-at-a-time job queue designed for 1 GB RAM Oracle VMs.
 * Includes TTL/count eviction and atomic JSON persistence across restarts.
 */
class SequentialJobQueue {
  constructor() {
    this.jobs = new Map();
    this.queue = [];
    this.running = false;

    fs.mkdirSync(DATA_DIR, { recursive: true });
    this._loadFromDisk();
    this._cleanupTimer = setInterval(() => this.evictOldJobs(), CLEANUP_INTERVAL_MS);
    this._cleanupTimer.unref();
  }

  _loadFromDisk() {
    try {
      if (!fs.existsSync(JOBS_FILE)) return;
      const raw = fs.readFileSync(JOBS_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return;

      let changed = false;
      for (const job of parsed) {
        if (!job || !job.id) continue;
        if (job.status === 'running' || job.status === 'pending') {
          job.status = 'failed';
          job.currentStep = 'Failed';
          job.error = 'server restarted';
          job.updatedAt = Date.now();
          changed = true;
        }
        this.jobs.set(job.id, job);
      }

      this.evictOldJobs(false);
      if (changed) this._persistToDisk();
    } catch (err) {
      console.warn('[JobQueue] Failed to load jobs.json:', err.message);
    }
  }

  _persistToDisk() {
    try {
      const list = Array.from(this.jobs.values()).map((j) => ({
        id: j.id,
        type: j.type,
        status: j.status,
        progress: j.progress,
        currentStep: j.currentStep,
        outputPath: j.outputPath || null,
        downloadUrl: j.downloadUrl || null,
        ownerUserId: j.ownerUserId || null,
        error: j.error || null,
        createdAt: j.createdAt,
        updatedAt: j.updatedAt,
      }));
      const tmpPath = `${JOBS_FILE}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(list, null, 2), 'utf8');
      fs.renameSync(tmpPath, JOBS_FILE);
    } catch (err) {
      console.warn('[JobQueue] Failed to persist jobs.json:', err.message);
    }
  }

  evictOldJobs(persist = true) {
    const now = Date.now();
    let evicted = false;

    for (const [id, job] of this.jobs.entries()) {
      const isTerminal = job.status === 'completed' || job.status === 'failed';
      if (isTerminal && now - (job.updatedAt || job.createdAt || now) > JOB_TTL_MS) {
        this.jobs.delete(id);
        evicted = true;
      }
    }

    if (this.jobs.size > MAX_JOBS) {
      const terminalSorted = Array.from(this.jobs.values())
        .filter((j) => j.status === 'completed' || j.status === 'failed')
        .sort((a, b) => (a.updatedAt || a.createdAt) - (b.updatedAt || b.createdAt));

      for (const job of terminalSorted) {
        if (this.jobs.size <= MAX_JOBS) break;
        this.jobs.delete(job.id);
        evicted = true;
      }
    }

    if (evicted && persist) {
      this._persistToDisk();
    }
  }

  createJob(type, payload, workerFn, ownerUserId = null) {
    this.evictOldJobs(false);
    const id = `job_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const job = {
      id,
      type,
      status: 'pending',
      progress: 0,
      currentStep: 'Queued',
      outputPath: null,
      downloadUrl: null,
      error: null,
      ownerUserId: ownerUserId ? String(ownerUserId) : null,
      createdAt: Date.now(),
      updatedAt: Date.now(),
    };
    this.jobs.set(id, job);
    this._persistToDisk();
    this.queue.push({ id, payload, workerFn });
    this._drain();
    return job;
  }

  getJob(id) {
    return this.jobs.get(id) || null;
  }

  getStats() {
    let pending = 0;
    let running = 0;
    for (const job of this.jobs.values()) {
      if (job.status === 'pending') pending++;
      if (job.status === 'running') running++;
    }
    return { pending, running, total: this.jobs.size };
  }

  updateJob(id, patch) {
    const job = this.jobs.get(id);
    if (!job) return;
    Object.assign(job, patch, { updatedAt: Date.now() });
    if (patch.status || patch.downloadUrl || patch.error) {
      this._persistToDisk();
    }
  }

  async _drain() {
    if (this.running || this.queue.length === 0) return;
    this.running = true;

    while (this.queue.length > 0) {
      const item = this.queue.shift();
      const { id, payload, workerFn } = item;
      this.updateJob(id, { status: 'running', progress: 0.05, currentStep: 'Starting...' });

      try {
        const result = await workerFn(
          payload,
          (progress, currentStep) => {
            this.updateJob(id, { progress, currentStep });
          },
          id
        );
        this.updateJob(id, {
          status: 'completed',
          progress: 1,
          currentStep: 'Completed',
          outputPath: result.outputPath || null,
          downloadUrl: result.downloadUrl || null,
        });
      } catch (err) {
        this.updateJob(id, {
          status: 'failed',
          currentStep: 'Failed',
          error: err?.message || String(err),
        });
      }
    }

    this.running = false;
  }
}

module.exports = { SequentialJobQueue };
