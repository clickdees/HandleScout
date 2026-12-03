import test from 'node:test';
import assert from 'node:assert/strict';
import { platforms, getPlatform, buildProfileUrl, validateUsername } from '../server/src/platforms/registry.js';

test('platform registry contains the requested core platforms', () => {
  const ids = platforms.map((platform) => platform.id);
  for (const id of ['instagram', 'tiktok', 'youtube', 'reddit', 'github', 'discord', 'facebook', 'twitch', 'x']) {
    assert.ok(ids.includes(id), `expected platform ${id}`);
  }
});

test('only GitHub is configured for automatic lookup in this starter', () => {
  assert.equal(getPlatform('github').mode, 'automatic');
  assert.ok(platforms.filter((platform) => platform.mode === 'manual').length >= 8);
});

test('profile URLs are built from platform IDs and encoded username segments', () => {
  assert.equal(buildProfileUrl('instagram', '@name.one'), 'https://www.instagram.com/name.one/');
  assert.equal(buildProfileUrl('github', 'handle-scout'), 'https://github.com/handle-scout');
  assert.equal(buildProfileUrl('discord', 'someone'), 'https://discord.com/app');
  assert.equal(buildProfileUrl('threads', 'someone'), 'https://www.threads.com/@someone');
});

test('generic username validation rejects URLs, spaces, and empty entries', () => {
  assert.equal(validateUsername('creator_name'), null);
  assert.equal(validateUsername('  @creator_name  '), null);
  assert.match(validateUsername('creator name'), /spaces/);
  assert.match(validateUsername('https://example.com'), /URL/);
  assert.match(validateUsername(''), /empty/);
});
