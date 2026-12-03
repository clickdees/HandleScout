import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { platforms, getPlatform, buildProfileUrl, validateUsername } from '../platforms/registry.js';
import { checkGitHubProfile } from './github-checker.js';
import { checkPublicProfile } from './profile-checker.js';

const batches = new Map();
const listeners = new Map();
const cache = new Map();
const savedChecks = new Map();
const maxUsernames = Number(process.env.MAX_USERNAMES_PER_BATCH || 20);
const githubMinIntervalMs = Number(process.env.GITHUB_MIN_INTERVAL_MS || 2000);
const githubCacheTtlMs = Number(process.env.GITHUB_CACHE_TTL_MS || 900000);
const timeoutMs = Number(process.env.CHECK_TIMEOUT_MS || 15000);
const dataDir = path.resolve('./.handlescout-data');
const cacheFile = path.join(dataDir, 'public-profile-cache.json');
const historyFile = path.join(dataDir, 'check-history.json');
const historyCheckerVersion = 2;
let lastGithubRequestAt = 0;
let githubPauseUntil = 0;
let githubPauseReason = '';
let githubBlocked = false;
let githubQueueTail = Promise.resolve();

const terminalStatuses = new Set([
  'TAKEN', 'AVAILABLE_CONFIRMED', 'NOT_FOUND_UNCONFIRMED', 'UNKNOWN',
  'MANUAL_REQUIRED', 'RATE_LIMITED', 'ACCESS_DENIED', 'ERROR', 'UNSUPPORTED', 'INVALID', 'CANCELLED'
]);

await Promise.all([loadCache(), loadHistory()]);

async function loadCache() {
  try {
    const raw = await fs.readFile(cacheFile, 'utf8');
    const parsed = JSON.parse(raw);
    for (const [key, value] of Object.entries(parsed)) cache.set(key, value);
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('[cache] Could not load cache:', error.message);
  }
}

async function loadHistory() {
  try {
    const raw = await fs.readFile(historyFile, 'utf8');
    const parsed = JSON.parse(raw);
    for (const [key, value] of Object.entries(parsed)) savedChecks.set(key, value);
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('[history] Could not load check history:', error.message);
  }
}

let historyWrite = Promise.resolve();
function persistHistory() {
  const snapshot = JSON.stringify(Object.fromEntries(savedChecks.entries()), null, 2);
  historyWrite = historyWrite.catch(() => undefined).then(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    const temporaryFile = `${historyFile}.tmp`;
    await fs.writeFile(temporaryFile, snapshot, 'utf8');
    await fs.rename(temporaryFile, historyFile);
  });
  return historyWrite;
}

export async function flushCheckHistory() {
  await historyWrite;
}

function saveCheckHistory(platform, username, check) {
  if (!check?.status || ['PENDING', 'CHECKING', 'CANCELLED'].includes(check.status)) return;
  savedChecks.set(cacheKey(platform, username), {
    username,
    platform,
    status: check.status,
    message: check.message || '',
    profileUrl: check.profileUrl || buildProfileUrl(platform, username),
    checkedAt: check.checkedAt || new Date().toISOString(),
    confirmedByUser: Boolean(check.confirmedByUser),
    checkerVersion: historyCheckerVersion,
    savedAt: new Date().toISOString()
  });
  persistHistory().catch((error) => console.warn('[history] Could not persist check history:', error.message));
}

const reusableStatuses = new Set([
  'TAKEN', 'AVAILABLE_CONFIRMED', 'UNKNOWN', 'MANUAL_REQUIRED', 'NOT_FOUND_UNCONFIRMED'
]);

function getReusableCheck(platformId, username) {
  const saved = savedChecks.get(cacheKey(platformId, username));
  if (!saved || !reusableStatuses.has(saved.status)) return null;
  if (!saved.confirmedByUser && saved.checkerVersion !== historyCheckerVersion) return null;
  return {
    platform: platformId,
    mode: 'automatic',
    status: saved.status,
    message: `Previously checked ${new Date(saved.checkedAt).toLocaleString()}. ${saved.message}`,
    profileUrl: saved.profileUrl || buildProfileUrl(platformId, username),
    checkedAt: saved.checkedAt,
    confirmedByUser: saved.confirmedByUser,
    opened: false,
    cached: true
  };
}

async function persistCache() {
  await fs.mkdir(dataDir, { recursive: true });
  const obj = Object.fromEntries(cache.entries());
  await fs.writeFile(cacheFile, JSON.stringify(obj, null, 2), 'utf8');
}

function cacheKey(platform, username) {
  return `${platform}:${username.toLowerCase()}`;
}

function getCached(platform, username) {
  const key = cacheKey(platform, username);
  const item = cache.get(key);
  if (!item) return null;
  if (Date.now() - item.savedAt > githubCacheTtlMs) {
    cache.delete(key);
    return null;
  }
  return { ...item.result, cached: true };
}

function setCached(platform, username, result) {
  cache.set(cacheKey(platform, username), {
    savedAt: Date.now(),
    result
  });
  persistCache().catch((error) => console.warn('[cache] Could not persist cache:', error.message));
}

function safeBatchView(batch) {
  const results = batch.results.map((row) => ({
    username: row.username,
    checks: row.checks.map((check) => ({ ...check }))
  }));
  return {
    id: batch.id,
    usernames: batch.usernames,
    duplicateCount: batch.duplicateCount,
    platforms: batch.platformIds,
    state: batch.state,
    createdAt: batch.createdAt,
    updatedAt: batch.updatedAt,
    progress: calculateProgress(results),
    results,
    githubPause: githubPauseUntil > Date.now()
      ? { until: new Date(githubPauseUntil).toISOString(), reason: githubPauseReason }
      : null
  };
}

function calculateProgress(results) {
  const checks = results.flatMap((row) => row.checks);
  const completed = checks.filter((check) => terminalStatuses.has(check.status)).length;
  return { completed, total: checks.length, percent: checks.length ? Math.round((completed / checks.length) * 100) : 0 };
}

function notify(batch) {
  batch.updatedAt = new Date().toISOString();
  const payload = JSON.stringify(safeBatchView(batch));
  for (const response of listeners.get(batch.id) || []) {
    try { response.write(`event: batch\ndata: ${payload}\n\n`); } catch { /* disconnected client */ }
  }
}

function updateBatchState(batch) {
  if (batch.cancelled) {
    batch.state = 'CANCELLED';
    return;
  }
  const checks = batch.results.flatMap((row) => row.checks);
  const pendingManual = checks.some((c) => c.status === 'MANUAL_REQUIRED');
  const inFlight = checks.some((c) => c.status === 'PENDING' || c.status === 'CHECKING');
  if (inFlight) batch.state = 'RUNNING';
  else if (pendingManual) batch.state = 'AWAITING_MANUAL';
  else batch.state = 'COMPLETED';
}

function delay(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason || new Error('Cancelled'));
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    const onAbort = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      reject(signal.reason || new Error('Cancelled'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}


function scheduleGithubCheck(username, signal) {
  const job = githubQueueTail.then(async () => {
    if (signal.aborted) throw signal.reason || new Error('Batch cancelled.');
    if (githubBlocked) {
      return {
        status: 'ACCESS_DENIED',
        message: 'GitHub checks were stopped after a 403 Forbidden response. No further requests were sent.'
      };
    }
    if (githubPauseUntil > Date.now()) {
      return {
        status: 'RATE_LIMITED',
        message: `GitHub checks are paused until ${new Date(githubPauseUntil).toLocaleString()}. ${githubPauseReason}`,
        retryAt: new Date(githubPauseUntil).toISOString()
      };
    }

    const waitMs = Math.max(0, lastGithubRequestAt + githubMinIntervalMs - Date.now());
    if (waitMs > 0) await delay(waitMs, signal);
    if (signal.aborted) throw signal.reason || new Error('Batch cancelled.');
    if (githubBlocked) {
      return {
        status: 'ACCESS_DENIED',
        message: 'GitHub checks were stopped after a 403 Forbidden response. No further requests were sent.'
      };
    }
    if (githubPauseUntil > Date.now()) {
      return {
        status: 'RATE_LIMITED',
        message: `GitHub checks are paused until ${new Date(githubPauseUntil).toLocaleString()}. ${githubPauseReason}`,
        retryAt: new Date(githubPauseUntil).toISOString()
      };
    }

    lastGithubRequestAt = Date.now();
    const result = await checkGitHubProfile(username, { timeoutMs, signal });
    if (result.status === 'ACCESS_DENIED') githubBlocked = true;
    if (result.status === 'RATE_LIMITED') {
      githubPauseUntil = result.retryAt ? Date.parse(result.retryAt) : Date.now() + 60000;
      if (!Number.isFinite(githubPauseUntil) || githubPauseUntil <= Date.now()) githubPauseUntil = Date.now() + 60000;
      githubPauseReason = result.message;
    }
    return result;
  });
  // Keep the global queue alive after a cancellation or rejected request.
  githubQueueTail = job.catch(() => undefined);
  return job;
}

function createCheck(platformId, username, reuseHistory) {
  const platform = getPlatform(platformId);
  const profileUrl = buildProfileUrl(platformId, username);
  const validationError = validateUsername(username) || (platformId === 'github' && !/^(?!-)(?!.*--)[a-z0-9-]{1,39}(?<!-)$/i.test(username)
    ? 'GitHub usernames must be 1–39 characters using letters, numbers, and single hyphens.'
    : null);
  if (validationError) {
    return { platform: platformId, mode: platform.mode, status: 'INVALID', message: validationError, profileUrl, opened: false };
  }
  if (reuseHistory) {
    const saved = getReusableCheck(platformId, username);
    if (saved) return saved;
  }
  if (platform.mode === 'manual') {
    return { platform: platformId, mode: 'manual', status: 'MANUAL_REQUIRED', message: platform.note, profileUrl, opened: false };
  }
  return { platform: platformId, mode: 'automatic', status: 'PENDING', message: 'Waiting for the local queue.', profileUrl, opened: false };
}

export function createBatch(input) {
  const rawUsernames = Array.isArray(input?.usernames) ? input.usernames : [];
  const platformIds = Array.isArray(input?.platforms) ? input.platforms : [];
  if (!rawUsernames.length) throw new Error('Enter at least one username.');
  if (!platformIds.length) throw new Error('Select at least one platform.');

  const uniquePlatforms = [...new Set(platformIds)];
  const unknown = uniquePlatforms.filter((id) => !getPlatform(id));
  if (unknown.length) throw new Error(`Unknown platform selection: ${unknown.join(', ')}`);

  const seen = new Set();
  const usernames = [];
  for (const value of rawUsernames) {
    if (typeof value !== 'string') continue;
    const trimmed = value.trim().replace(/^@/, '');
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    usernames.push(trimmed);
  }
  const duplicateCount = rawUsernames.filter((v) => typeof v === 'string' && v.trim()).length - usernames.length;
  if (!usernames.length) throw new Error('No valid usernames were found in the input.');
  if (usernames.length > maxUsernames) throw new Error(`After removing duplicates, this batch still exceeds ${maxUsernames} usernames.`);

  const batch = {
    id: randomUUID(),
    usernames,
    duplicateCount,
    platformIds: uniquePlatforms,
    reuseHistory: input?.reuseHistory !== false,
    results: usernames.map((username) => ({
      username,
      checks: uniquePlatforms.map((platformId) => createCheck(platformId, username, input?.reuseHistory !== false))
    })),
    state: 'RUNNING',
    cancelled: false,
    controller: new AbortController(),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  batches.set(batch.id, batch);
  notify(batch);
  setImmediate(() => runAutomaticChecks(batch).catch((error) => {
    console.error('[batch] Unexpected runner failure:', error);
    batch.state = 'ERROR';
    notify(batch);
  }));
  return safeBatchView(batch);
}

async function runAutomaticChecks(batch) {
  const automaticChecks = batch.results.flatMap((row) => row.checks
    .filter((check) => check.mode === 'automatic' && check.status === 'PENDING')
    .map((check) => ({ row, check })));

  for (const { row, check } of automaticChecks) {
    if (batch.cancelled || batch.controller.signal.aborted) break;

    const cached = batch.reuseHistory ? getCached(check.platform, row.username) : null;
    if (cached) {
      Object.assign(check, cached, { message: `${cached.message} (cached result)` });
      saveCheckHistory(check.platform, row.username, check);
      notify(batch);
      continue;
    }

    if (batch.cancelled) break;
    check.status = 'CHECKING';
    check.message = check.platform === 'github'
      ? 'Waiting for the shared GitHub request queue.'
      : 'Checking the public profile in a headless browser.';
    notify(batch);

    let result;
    try {
      if (check.platform === 'github') {
        result = await scheduleGithubCheck(row.username, batch.controller.signal);
      } else {
        result = await checkPublicProfile(check.platform, row.username, check.profileUrl, {
          timeoutMs,
          signal: batch.controller.signal
        });
      }
    } catch (error) {
      if (batch.cancelled || batch.controller.signal.aborted) break;
      result = { status: 'ERROR', message: error?.message || 'The check failed.' };
    }

    if (batch.cancelled) break;
    Object.assign(check, result);
    saveCheckHistory(check.platform, row.username, check);
    if (result.status === 'TAKEN' || result.status === 'NOT_FOUND_UNCONFIRMED') {
      setCached(check.platform, row.username, result);
    }
    if (result.status === 'RATE_LIMITED') {
      githubPauseUntil = result.retryAt ? Date.parse(result.retryAt) : Date.now() + 60000;
      if (!Number.isFinite(githubPauseUntil) || githubPauseUntil <= Date.now()) githubPauseUntil = Date.now() + 60000;
      githubPauseReason = result.message;
      // The rest of the provider's tasks are marked, not sent.
    }
    notify(batch);
  }

  if (batch.cancelled) {
    for (const row of batch.results) {
      for (const check of row.checks) {
        if (['PENDING', 'CHECKING', 'MANUAL_REQUIRED'].includes(check.status)) {
          check.status = 'CANCELLED';
          check.message = 'Batch cancelled by the user.';
        }
      }
    }
  } else if (githubPauseUntil > Date.now()) {
    for (const row of batch.results) {
      for (const check of row.checks) {
        if (check.platform === 'github' && check.status === 'PENDING') {
          check.status = 'RATE_LIMITED';
          check.message = `GitHub checks stopped after a rate-limit response. ${githubPauseReason}`;
          check.retryAt = new Date(githubPauseUntil).toISOString();
        }
      }
    }
  }

  updateBatchState(batch);
  notify(batch);
}

export function getBatch(id) {
  const batch = batches.get(id);
  return batch ? safeBatchView(batch) : null;
}

export function addBatchListener(id, response) {
  const batch = batches.get(id);
  if (!batch) return false;
  if (!listeners.has(id)) listeners.set(id, new Set());
  listeners.get(id).add(response);
  response.write(`event: batch\ndata: ${JSON.stringify(safeBatchView(batch))}\n\n`);
  return true;
}

export function removeBatchListener(id, response) {
  const set = listeners.get(id);
  if (!set) return;
  set.delete(response);
  if (!set.size) listeners.delete(id);
}

export function cancelBatch(id) {
  const batch = batches.get(id);
  if (!batch) return null;
  batch.cancelled = true;
  batch.controller.abort(new Error('Batch cancelled by user.'));
  for (const row of batch.results) {
    for (const check of row.checks) {
      if (['PENDING', 'CHECKING', 'MANUAL_REQUIRED'].includes(check.status)) {
        check.status = 'CANCELLED';
        check.message = 'Batch cancelled by the user.';
      }
    }
  }
  updateBatchState(batch);
  notify(batch);
  return safeBatchView(batch);
}

export function confirmManualResult(id, username, platformId, choice) {
  const batch = batches.get(id);
  if (!batch) return null;
  const row = batch.results.find((item) => item.username === username);
  const check = row?.checks.find((item) => item.platform === platformId);
  if (!check || !['MANUAL_REQUIRED', 'NOT_FOUND_UNCONFIRMED'].includes(check.status)) throw new Error('This result is not awaiting manual confirmation.');
  if (check.status === 'CANCELLED') throw new Error('This batch has been cancelled.');

  const allowed = {
    taken: { status: 'TAKEN', message: 'You confirmed that the profile exists / the handle is taken.' },
    available: { status: 'AVAILABLE_CONFIRMED', message: 'You manually confirmed availability on the platform.' },
    unclear: { status: 'UNKNOWN', message: 'Manual review was inconclusive.' }
  };
  const selected = allowed[choice];
  if (!selected) throw new Error('Choose taken, available, or unclear.');
  Object.assign(check, selected, {
    checkedAt: new Date().toISOString(),
    confirmedByUser: true,
    opened: check.opened
  });
  saveCheckHistory(platformId, username, check);
  updateBatchState(batch);
  notify(batch);
  return safeBatchView(batch);
}

export function markProfileOpened(id, username, platformId) {
  const batch = batches.get(id);
  if (!batch) return null;
  const row = batch.results.find((item) => item.username === username);
  const check = row?.checks.find((item) => item.platform === platformId);
  if (!check) return null;
  check.opened = true;
  check.message = 'Opened in a new tab in your regular browser. Confirm the result yourself.';
  saveCheckHistory(platformId, username, check);
  notify(batch);
  return safeBatchView(batch);
}

export function getMaxUsernames() {
  return maxUsernames;
}
