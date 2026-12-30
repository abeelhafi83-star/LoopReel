/**
 * Night Bus already-sent backfill tests (no network, no secrets).
 * Run: npx tsx scripts/test-make-dispatch-backfill.ts
 */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-make-backfill-'));
const postingPath = path.join(tmpDir, 'posting.json');
process.env.POSTING_STORE_PATH = postingPath;
delete process.env.STORAGE_BUCKET;
delete process.env.STORAGE_ACCESS_KEY_ID;
delete process.env.STORAGE_SECRET_ACCESS_KEY;

fs.writeFileSync(
  postingPath,
  JSON.stringify({
    version: 1,
    posts: {
      reset_audit: {
        idempotencyKey: 'reset_audit',
        ownerId: 'owner-uid',
        channelId: 'owner-reset-make-dispatch',
        storyId: 'run-night-bus',
        exportId: 'run-night-bus',
        storyTitle: 'The Night Bus Driver Who Waited',
        platform: 'Make Dispatch Reset',
        postDate: '2026-12-25',
        status: 'skipped',
        runId: 'run-night-bus',
        attempts: 1,
        updatedAtIso: '2026-12-25T20:10:00.000Z',
      },
      platform_posted: {
        idempotencyKey: 'platform_posted',
        ownerId: 'owner-uid',
        channelId: 'owner-send-to-make',
        storyId: 'run-night-bus',
        exportId: 'run-night-bus',
        storyTitle: 'The Night Bus Driver Who Waited',
        platform: 'YouTube Shorts',
        postDate: '2026-12-25',
        status: 'posted',
        runId: 'run-night-bus',
        attempts: 1,
        postedAtIso: '2026-12-25T20:16:00.000Z',
        updatedAtIso: '2026-12-25T20:16:00.000Z',
      },
    },
    dailyChannels: {},
    webhookExports: {
      'run-night-bus': {
        exportId: 'run-night-bus',
        ownerId: 'owner-uid',
        channelId: 'owner-send-to-make',
        storyId: 'run-night-bus',
        storyTitle: 'The Night Bus Driver Who Waited',
        platforms: ['YouTube Shorts'],
        postDate: '2026-12-25',
        status: 'posted',
        attempts: 1,
        postedAtIso: '2026-12-25T20:16:00.000Z',
        updatedAtIso: '2026-12-25T20:16:00.000Z',
      },
    },
    uploadGuardFingerprints: {},
  })
);

const { getMakeDispatchEvidence } = await import('../lib/postingIdempotencyStore.ts');
const { mergeAutopilotStoreData, reconcileMakeDispatchRun } = await import(
  '../lib/autopilotDailyStore.ts'
);

const evidence = getMakeDispatchEvidence('run-night-bus');
assert.equal(evidence.sentAtIso, '2026-12-25T20:16:00.000Z');
assert.equal(evidence.sentSource, 'export_webhook');
assert.equal(evidence.resetAtIso, '2026-12-25T20:10:00.000Z');

const baseRun: any = {
  id: 'run-night-bus',
  ownerId: 'owner-uid',
  status: 'completed',
  lane: 'smart-mix',
  resolvedLane: 'animal-heroes',
  title: 'The Night Bus Driver Who Waited',
  topic: 'night bus',
  mp4_url: 'https://example.invalid/night-bus.mp4',
  cover_url: '',
  storage_mode: 'storage_bucket',
  credits_used: 0,
  created_at: '2026-12-25T19:28:00.000Z',
  completed_at: '2026-12-25T19:28:00.000Z',
  trigger: 'manual',
  share_caption: '',
  shared_platforms: [],
  vault_source: 'import',
  imported: true,
  media_status: 'ready',
};

// Backfill from posted export/platform lock after reset -> re-send.
const backfilled = reconcileMakeDispatchRun(
  { ...baseRun, make_dispatch_reset_at: evidence.resetAtIso },
  evidence
);
assert.equal(backfilled.changed, true);
assert.equal(backfilled.action, 'sent');
assert.equal(backfilled.run.make_dispatch_status, 'sent');
assert.equal(backfilled.run.make_sent_at, evidence.sentAtIso);
assert.ok(backfilled.run.shared_platforms.includes('Make/Buffer'));

// Shared marker alone backfills when there is no reset.
const markerBackfill = reconcileMakeDispatchRun(
  { ...baseRun, shared_platforms: ['Make/Buffer'] },
  {}
);
assert.equal(markerBackfill.run.make_dispatch_status, 'sent');
assert.ok(markerBackfill.run.shared_platforms.includes('Make/Buffer'));

// Sent -> newer reset clears stale sent + marker; old evidence cannot resurrect.
const resetAfterSent = reconcileMakeDispatchRun(backfilled.run, {
  sentAtIso: '2026-12-25T20:16:00.000Z',
  resetAtIso: '2026-12-25T20:20:00.000Z',
  latestOutcomeAtIso: '2026-12-25T20:20:00.000Z',
});
assert.equal(resetAfterSent.action, 'reset');
assert.equal(resetAfterSent.run.make_dispatch_status, undefined);
assert.equal(resetAfterSent.run.make_sent_at, undefined);
assert.ok(!resetAfterSent.run.shared_platforms.includes('Make/Buffer'));

// Reset -> newer sent evidence backfills again (one allowed re-send succeeded).
const resent = reconcileMakeDispatchRun(resetAfterSent.run, {
  sentAtIso: '2026-12-25T20:25:00.000Z',
  resetAtIso: '2026-12-25T20:20:00.000Z',
  latestOutcomeAtIso: '2026-12-25T20:25:00.000Z',
});
assert.equal(resent.run.make_dispatch_status, 'sent');
assert.equal(resent.run.make_sent_at, '2026-12-25T20:25:00.000Z');

// Merge ordering: stale reset cannot override newer sent, either order.
for (const [a, b] of [
  [resetAfterSent.run, resent.run],
  [resent.run, resetAfterSent.run],
] as const) {
  const merged = mergeAutopilotStoreData(
    { version: 1, configs: {}, autopilot_runs: [a] },
    { version: 1, configs: {}, autopilot_runs: [b] }
  ).autopilot_runs[0];
  assert.equal(merged.make_dispatch_status, 'sent');
  assert.equal(merged.make_sent_at, '2026-12-25T20:25:00.000Z');
  assert.ok(merged.shared_platforms.includes('Make/Buffer'));
}

// Merge ordering: newer reset wins over older sent, either order.
for (const [a, b] of [
  [backfilled.run, resetAfterSent.run],
  [resetAfterSent.run, backfilled.run],
] as const) {
  const merged = mergeAutopilotStoreData(
    { version: 1, configs: {}, autopilot_runs: [a] },
    { version: 1, configs: {}, autopilot_runs: [b] }
  ).autopilot_runs[0];
  assert.equal(merged.make_dispatch_status, undefined);
  assert.ok(!merged.shared_platforms.includes('Make/Buffer'));
}

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('make dispatch backfill tests: ALL PASS');
