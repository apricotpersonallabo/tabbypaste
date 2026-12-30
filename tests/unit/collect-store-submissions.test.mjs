import assert from 'node:assert/strict';
import test from 'node:test';
import { collectSubmissions, verifiedVersion } from '../../scripts/release/collect-store-submissions.mjs';

const log = tag => `Submit to edge\tVerify existing package\t2026-12-30T08:00:00Z   RELEASE_TAG: ${tag}\n`;
const job = (id, name, conclusion = 'success') => ({ id, name, conclusion });

test('requires the version from the package verification step', () => {
  assert.equal(verifiedVersion(log('v1.0.16')), 'v1.0.16');
  assert.equal(verifiedVersion(log('v1.0.15')), 'v1.0.15');
  assert.equal(verifiedVersion('RELEASE_TAG: v1.0.16'), undefined);
  assert.equal(verifiedVersion(log('v1.0.16') + log('v1.0.15')), undefined);
});

test('combines separate retries and successful jobs from earlier attempts', async () => {
  const result = await collectSubmissions({
    sourceJobs: [job(1, 'Submit to Chrome Web Store')],
    retryRuns: [{ id: 10 }, { id: 11 }],
    jobsForRun: async id => id === 10
      ? [job(2, 'Submit to edge', 'failure'), job(3, 'Submit to edge')]
      : [job(4, 'Submit to firefox')],
    logsForJob: async () => log('v1.0.16'),
    tag: 'v1.0.16'
  });
  assert.deepEqual(result, ['chrome', 'edge', 'firefox']);
});

test('excludes other versions, failed jobs and unverifiable results', async () => {
  const result = await collectSubmissions({
    sourceJobs: [job(1, 'Submit to Chrome Web Store', 'skipped')],
    retryRuns: [{ id: 10 }],
    jobsForRun: async () => [job(2, 'Submit to edge'), job(3, 'Submit to firefox'), job(4, 'Submit to chrome', 'failure')],
    logsForJob: async (_run, id) => {
      if (id === 3) throw new Error('expired');
      return log('v1.0.15');
    },
    tag: 'v1.0.16',
    warn: () => {}
  });
  assert.deepEqual(result, []);
});
