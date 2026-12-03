import test from 'node:test';
import assert from 'node:assert/strict';
import { createBatch, getBatch, confirmManualResult, cancelBatch } from '../server/src/services/batch-manager.js';

const tick = (ms = 25) => new Promise((resolve) => setTimeout(resolve, ms));

test('batch manager removes case-insensitive duplicates and preserves first-seen order', async () => {
  const batch = createBatch({
    usernames: [' @MakerName ', 'makERname', 'SecondName', '', 'SecondName'],
    platforms: ['instagram']
  });
  assert.deepEqual(batch.usernames, ['MakerName', 'SecondName']);
  assert.equal(batch.duplicateCount, 2);
  await tick();
  const stored = getBatch(batch.id);
  assert.equal(stored.state, 'AWAITING_MANUAL');
  assert.equal(stored.results[0].checks[0].status, 'MANUAL_REQUIRED');
});

test('manual confirmation records user-confirmed availability and closes the batch', async () => {
  const batch = createBatch({ usernames: ['onehandle'], platforms: ['instagram'] });
  await tick();
  const result = confirmManualResult(batch.id, 'onehandle', 'instagram', 'available');
  assert.equal(result.results[0].checks[0].status, 'AVAILABLE_CONFIRMED');
  assert.equal(result.results[0].checks[0].confirmedByUser, true);
  assert.equal(result.state, 'COMPLETED');
});

test('cancelling marks unreviewed manual checks as cancelled', async () => {
  const batch = createBatch({ usernames: ['anotherhandle'], platforms: ['tiktok'] });
  const result = cancelBatch(batch.id);
  assert.equal(result.state, 'CANCELLED');
  assert.equal(result.results[0].checks[0].status, 'CANCELLED');
});
