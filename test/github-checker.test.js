import test from 'node:test';
import assert from 'node:assert/strict';
import { checkGitHubProfile } from '../server/src/services/github-checker.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('a public GitHub profile response is TAKEN', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ login: 'handle-scout', html_url: 'https://github.com/handle-scout' }), {
    status: 200,
    headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '58' }
  });
  const result = await checkGitHubProfile('handle-scout');
  assert.equal(result.status, 'TAKEN');
  assert.equal(result.profileUrl, 'https://github.com/handle-scout');
});

test('a GitHub 404 is NOT_FOUND_UNCONFIRMED, never AVAILABLE', async () => {
  globalThis.fetch = async () => new Response('', { status: 404 });
  const result = await checkGitHubProfile('not-a-real-handle');
  assert.equal(result.status, 'NOT_FOUND_UNCONFIRMED');
  assert.match(result.message, /does not confirm/i);
});

test('a rate-limited GitHub response stops automatic checking', async () => {
  const reset = Math.floor(Date.now() / 1000) + 120;
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'API rate limit exceeded' }), {
    status: 403,
    headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) }
  });
  const result = await checkGitHubProfile('another-handle');
  assert.equal(result.status, 'RATE_LIMITED');
  assert.ok(result.retryAt);
});

test('a non-rate-limit GitHub 403 is ACCESS_DENIED', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'Forbidden' }), {
    status: 403,
    headers: { 'content-type': 'application/json', 'x-ratelimit-remaining': '50' }
  });
  const result = await checkGitHubProfile('blocked-handle');
  assert.equal(result.status, 'ACCESS_DENIED');
});

test('a GitHub 429 is RATE_LIMITED', async () => {
  globalThis.fetch = async () => new Response('Too many requests', {
    status: 429,
    headers: { 'retry-after': '90' }
  });
  const result = await checkGitHubProfile('another-handle');
  assert.equal(result.status, 'RATE_LIMITED');
  assert.ok(result.retryAt);
});
