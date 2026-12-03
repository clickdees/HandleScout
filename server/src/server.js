import 'dotenv/config';
import Fastify from 'fastify';
import { publicPlatformList, getPlatform, buildProfileUrl } from './platforms/registry.js';
import { closeProfileChecker } from './services/profile-checker.js';
import {
  createBatch, getBatch, addBatchListener, removeBatchListener,
  cancelBatch, confirmManualResult, markProfileOpened, getMaxUsernames, flushCheckHistory
} from './services/batch-manager.js';

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT || 3030);
const app = Fastify({ logger: true, bodyLimit: 128 * 1024 });

function isLoopbackAddress(address = '') {
  return address === '127.0.0.1' || address === '::1' || address.startsWith('::ffff:127.');
}

function isLocalOrigin(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
}

app.addHook('onRequest', async (request, reply) => {
  if (!isLoopbackAddress(request.ip) || !isLocalOrigin(request.headers.origin)) {
    return reply.code(403).send({ error: 'HandleScout accepts requests only from this computer.' });
  }
});

app.get('/api/health', async () => ({ ok: true, app: 'HandleScout', localOnly: true }));
app.get('/api/platforms', async () => ({ platforms: publicPlatformList(), maxUsernames: getMaxUsernames() }));

app.post('/api/batches', async (request, reply) => {
  try {
    const batch = createBatch(request.body || {});
    return reply.code(202).send(batch);
  } catch (error) {
    return reply.code(400).send({ error: error.message });
  }
});

app.get('/api/batches/:id', async (request, reply) => {
  const batch = getBatch(request.params.id);
  if (!batch) return reply.code(404).send({ error: 'Batch not found.' });
  return batch;
});

app.get('/api/batches/:id/events', async (request, reply) => {
  const batch = getBatch(request.params.id);
  if (!batch) return reply.code(404).send({ error: 'Batch not found.' });
  reply.hijack();
  const response = reply.raw;
  response.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no'
  });
  const added = addBatchListener(request.params.id, response);
  if (!added) {
    response.end();
    return;
  }
  const heartbeat = setInterval(() => {
    try { response.write(': keep-alive\n\n'); } catch { /* closed */ }
  }, 20000);
  response.on('close', () => {
    clearInterval(heartbeat);
    removeBatchListener(request.params.id, response);
  });
});

app.post('/api/batches/:id/cancel', async (request, reply) => {
  const batch = cancelBatch(request.params.id);
  if (!batch) return reply.code(404).send({ error: 'Batch not found.' });
  return batch;
});

app.post('/api/batches/:id/confirm', async (request, reply) => {
  const { username, platform, choice } = request.body || {};
  try {
    const batch = confirmManualResult(request.params.id, username, platform, choice);
    if (!batch) return reply.code(404).send({ error: 'Batch not found.' });
    return batch;
  } catch (error) {
    return reply.code(400).send({ error: error.message });
  }
});

app.post('/api/batches/:id/open-profile', async (request, reply) => {
  const { username, platform } = request.body || {};
  if (typeof username !== 'string' || typeof platform !== 'string') {
    return reply.code(400).send({ error: 'A username and platform are required.' });
  }
  const definition = getPlatform(platform);
  if (!definition) return reply.code(400).send({ error: 'Unknown platform.' });
  const batch = getBatch(request.params.id);
  const matching = batch?.results.find((row) => row.username === username)?.checks.find((check) => check.platform === platform);
  if (!matching || !matching.profileUrl) return reply.code(404).send({ error: 'No profile link is available for this result.' });

  // URL construction stays server-side; the client opens this registry URL
  // in the user's existing browser session.
  const safeUrl = buildProfileUrl(platform, username);
  const updated = markProfileOpened(request.params.id, username, platform);
  return { opened: true, profileUrl: safeUrl, batch: updated };
});

app.setErrorHandler((error, request, reply) => {
  request.log.error(error);
  if (!reply.sent) reply.code(500).send({ error: 'An unexpected local server error occurred.' });
});

const shutdown = async () => {
  await flushCheckHistory();
  await closeProfileChecker();
  await app.close();
};

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => shutdown().finally(() => process.exit(0)));
}

try {
  await app.listen({ host, port });
  app.log.info(`HandleScout API listening at http://${host}:${port}`);
} catch (error) {
  app.log.error(error);
  process.exit(1);
}
