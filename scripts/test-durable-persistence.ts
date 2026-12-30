/**
 * Durable persistence merge tests (no R2, no network, no secrets).
 * Run: npx tsx scripts/test-durable-persistence.ts
 *
 * Core redeploy scenario: local state is EMPTY (fresh container) and R2 state
 * has config/runs/records/locks. Merge must yield the R2 state, never empty.
 */
import assert from 'node:assert';
import { mergeAutopilotStoreData, buildDefaultDailyAutopilotConfig } from '../lib/autopilotDailyStore.ts';
import { mergeSharedManifestData } from '../lib/sharedMediaStore.ts';
import { mergePostingStoreData } from '../lib/postingIdempotencyStore.ts';

// --- Autopilot: empty local + R2 state => R2 state survives ---
const r2Config = {
  ...buildDefaultDailyAutopilotConfig('owner-uid'),
  webhookUrl: 'https://hook.example.invalid/secret-path',
  destinations: {
    readyToPostQueue: true,
    tiktokDirect: false,
    youtubeShortsDirect: false,
    webhookAutoPublish: true,
  },
  updatedAtIso: '2026-12-25T19:00:00.000Z',
};
const nightBusRun: any = {
  id: 'run-night-bus',
  ownerId: 'owner-uid',
  status: 'completed',
  lane: 'smart-mix',
  resolvedLane: 'animal-heroes',
  title: 'The Night Bus Driver Who Waited',
  topic: 'night bus',
  mp4_url: 'https://example.invalid/renders/night-bus.mp4',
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
  make_dispatch_status: 'sent',
  make_sent_at: '2026-12-25T19:30:00.000Z',
};
const emptyAutopilot = { version: 1 as const, configs: {}, autopilot_runs: [] };
const r2Autopilot = {
  version: 1 as const,
  configs: { 'owner-uid': r2Config },
  autopilot_runs: [nightBusRun],
};
const mergedAutopilot = mergeAutopilotStoreData(emptyAutopilot, r2Autopilot);
assert.equal(mergedAutopilot.autopilot_runs.length, 1, 'Ready Queue run survives empty local');
assert.equal(mergedAutopilot.autopilot_runs[0].title, 'The Night Bus Driver Who Waited');
assert.equal(mergedAutopilot.autopilot_runs[0].make_dispatch_status, 'sent');
assert.equal(
  mergedAutopilot.configs['owner-uid'].webhookUrl,
  r2Config.webhookUrl,
  'Make destination survives empty local'
);
// Symmetric: R2 empty + local state => local survives (first seed).
assert.equal(mergeAutopilotStoreData(r2Autopilot, emptyAutopilot).autopilot_runs.length, 1);
// Newer config wins; equal-age empty webhook never wipes configured webhook.
const newerEmptyWebhook = {
  ...r2Config,
  webhookUrl: '',
  updatedAtIso: '2026-12-25T20:00:00.000Z',
};
assert.equal(
  mergeAutopilotStoreData(
    { version: 1, configs: { 'owner-uid': r2Config }, autopilot_runs: [] },
    { version: 1, configs: { 'owner-uid': newerEmptyWebhook }, autopilot_runs: [] }
  ).configs['owner-uid'].updatedAtIso,
  '2026-12-25T20:00:00.000Z',
  'newer config wins'
);
assert.equal(
  mergeAutopilotStoreData(
    { version: 1, configs: { 'owner-uid': { ...r2Config, webhookUrl: '' } }, autopilot_runs: [] },
    r2Autopilot
  ).configs['owner-uid'].webhookUrl,
  r2Config.webhookUrl,
  'equal-age empty webhook does not wipe configured webhook'
);
// Run tie-break: sent dispatch never regresses to unsent at equal freshness.
const unsentCopy = { ...nightBusRun, make_dispatch_status: undefined, make_sent_at: undefined };
assert.equal(
  mergeAutopilotStoreData(
    { version: 1, configs: {}, autopilot_runs: [unsentCopy] },
    r2Autopilot
  ).autopilot_runs[0].make_dispatch_status,
  'sent'
);

// --- Shared manifest: empty local + R2 records => records survive ---
const record: any = {
  id: 'lr_test',
  mediaId: 'lr_test',
  filename: 'lr_test.mp4',
  localUrl: '/api/renders/lr_test.mp4',
  mediaUrl: 'https://example.invalid/renders/lr_test.mp4',
  size: 123,
  sizeBytes: 123,
  contentType: 'video/mp4',
  storageMode: 's3_bucket',
  createdAt: '2026-12-25T19:00:00.000Z',
  createdAtIso: '2026-12-25T19:00:00.000Z',
  status: 'ready',
};
const mergedManifest = mergeSharedManifestData(
  { version: 1, records: {} },
  { version: 1, records: { 'lr_test.mp4': record } }
);
assert.equal(Object.keys(mergedManifest.records).length, 1, 'manifest record survives');
assert.equal(mergedManifest.records['lr_test.mp4'].status, 'ready');

// --- Posting locks: empty local + R2 locks => locks survive, posted wins ---
const postedLock: any = {
  hash: 'abc',
  ownerId: 'owner-uid',
  platform: 'TikTok',
  platformSlug: 'tiktok',
  normalizedMediaUrl: 'https://example.invalid/v.mp4',
  rawMediaUrl: 'https://example.invalid/v.mp4',
  normalizedTitle: 'night bus',
  storyTitle: 'Night Bus',
  status: 'posted',
  runId: 'run-night-bus',
  updatedAtIso: '2026-12-25T19:30:00.000Z',
};
const emptyPosting = {
  version: 1 as const,
  posts: {},
  dailyChannels: {},
  webhookExports: {},
  uploadGuardFingerprints: {},
};
const mergedPosting = mergePostingStoreData(emptyPosting, {
  ...emptyPosting,
  uploadGuardFingerprints: { abc: postedLock },
});
assert.equal(
  mergedPosting.uploadGuardFingerprints['abc'].status,
  'posted',
  'upload-guard lock survives empty local'
);
const inFlightOlder = {
  ...postedLock,
  status: 'in_flight',
  updatedAtIso: '2026-12-25T19:29:00.000Z',
};
assert.equal(
  mergePostingStoreData(
    { ...emptyPosting, uploadGuardFingerprints: { abc: inFlightOlder } },
    { ...emptyPosting, uploadGuardFingerprints: { abc: postedLock } }
  ).uploadGuardFingerprints['abc'].status,
  'posted',
  'posted lock never regresses'
);

// Reset -> successful re-send: newer sent must beat stale reset copy both orders.
const resetCopy: any = {
  ...nightBusRun,
  make_dispatch_status: undefined,
  make_sent_at: undefined,
  make_dispatch_reset_at: '2026-12-25T20:10:00.000Z',
  make_dispatch_reset_count: 1,
  shared_platforms: [],
};
const resentCopy: any = {
  ...resetCopy,
  make_dispatch_status: 'sent',
  make_sent_at: '2026-12-25T20:16:00.000Z',
  shared_platforms: ['Make/Buffer'],
};
for (const [a,b] of [[resetCopy,resentCopy],[resentCopy,resetCopy]] as const) {
  const merged = mergeAutopilotStoreData(
    { version: 1, configs: {}, autopilot_runs: [a] },
    { version: 1, configs: {}, autopilot_runs: [b] }
  ).autopilot_runs[0];
  assert.equal(merged.make_dispatch_status, 'sent', 'reset tombstone must not override newer sent');
  assert.equal(merged.make_sent_at, resentCopy.make_sent_at);
  assert.ok(merged.shared_platforms.includes('Make/Buffer'));
}
// Newer reset after an older sent still allows exactly one re-send.
const olderSent: any = { ...nightBusRun, make_sent_at: '2026-12-25T20:03:00.000Z' };
assert.equal(
  mergeAutopilotStoreData(
    { version: 1, configs: {}, autopilot_runs: [olderSent] },
    { version: 1, configs: {}, autopilot_runs: [resetCopy] }
  ).autopilot_runs[0].make_dispatch_status,
  undefined,
  'newer reset wins over older sent'
);
// Posting locks: reset tombstone older than re-posted lock must not resurrect.
const resetLock: any = { ...postedLock, status: 'failed', updatedAtIso: '2026-12-25T20:10:00.000Z', postedAtIso: undefined };
const repostedLock: any = { ...postedLock, status: 'posted', updatedAtIso: '2026-12-25T20:16:00.000Z', postedAtIso: '2026-12-25T20:16:00.000Z' };
for (const [a,b] of [[resetLock,repostedLock],[repostedLock,resetLock]] as const) {
  assert.equal(
    mergePostingStoreData(
      { ...emptyPosting, uploadGuardFingerprints: { abc: a } },
      { ...emptyPosting, uploadGuardFingerprints: { abc: b } }
    ).uploadGuardFingerprints['abc'].status,
    'posted',
    'reset lock tombstone must not override newer posted lock'
  );
}

console.log('durable persistence merge tests: ALL PASS');
