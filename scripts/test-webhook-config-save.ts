/**
 * Make webhook config save regression tests (stubbed R2, no network/secrets).
 * Run: npx tsx scripts/test-webhook-config-save.ts
 *
 * Bug: typing the Make webhook showed Configured, Save Settings toasted
 * saved, then the field cleared to Not Connected. Root cause: a stale
 * Cloud Run instance (hydrated before the webhook existed) saved a newer
 * empty-webhook config, and merge let the newer empty config wipe the
 * configured webhook; instances also never re-read R2 after boot.
 */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const storePath = path.join(os.tmpdir(), `loopreel-webhook-test-${process.pid}.json`);
process.env.AUTOPILOT_DAILY_STORE_PATH = storePath;
Object.assign(process.env, {
  STORAGE_BUCKET: 'test-bucket',
  STORAGE_ENDPOINT: 'https://example.invalid',
  STORAGE_REGION: 'auto',
  STORAGE_ACCESS_KEY_ID: 'test-access',
  STORAGE_SECRET_ACCESS_KEY: 'test-secret',
});

// Stub R2: GET returns a NEWER empty-webhook config (stale instance save),
// delayed so the local save races hydration. PUT is captured.
const remoteEmptyConfig = {
  ownerId: 'owner-uid',
  handle: '@the1storyteller4you',
  enabled: false,
  lane: 'smart-mix',
  scheduleTime: '09:00',
  timezone: 'America/New_York',
  frequency: 1,
  destinations: {
    readyToPostQueue: true,
    tiktokDirect: false,
    youtubeShortsDirect: false,
    webhookAutoPublish: false,
  },
  webhookUrl: '',
  creditsAvailableSnapshot: 150,
  lastPausedReason: '',
  smartMixCursor: 0,
  usedTitles: [],
  lastRunAtIso: '',
  updatedAtIso: new Date(Date.now() + 60_000).toISOString(),
  isOwnerAccount: true,
};
let putCount = 0;
(globalThis as any).fetch = async (_url: string, opts: any = {}) => {
  if ((opts.method || 'GET') === 'GET') {
    await new Promise((r) => setTimeout(r, 200));
    return new Response(
      JSON.stringify({
        version: 1,
        updatedAtIso: remoteEmptyConfig.updatedAtIso,
        data: { version: 1, configs: { 'owner-uid': remoteEmptyConfig }, autopilot_runs: [] },
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  }
  putCount += 1;
  return new Response('', { status: 200 });
};

const {
  saveDailyAutopilotConfig,
  getDailyAutopilotConfig,
  mergeAutopilotStoreData,
  buildDefaultDailyAutopilotConfig,
  flushAutopilotDailyStore,
} = await import('../lib/autopilotDailyStore.ts');

const WEBHOOK = 'https://hook.us1.make.com/test123';
const destinations = {
  readyToPostQueue: true,
  tiktokDirect: false,
  youtubeShortsDirect: false,
  webhookAutoPublish: true,
};

// 1. Save before hydrate completes: POST response config must be configured.
const saved = saveDailyAutopilotConfig('owner-uid', { webhookUrl: WEBHOOK, destinations });
assert.equal(saved.webhookUrl, WEBHOOK, 'saved config carries webhook');
assert.equal(saved.destinations.webhookAutoPublish, true);

// 2. Hydrate merge with newer empty remote must NOT wipe the webhook.
await new Promise((r) => setTimeout(r, 800));
await flushAutopilotDailyStore();
const reloaded = getDailyAutopilotConfig('owner-uid');
assert.equal(reloaded.webhookUrl, WEBHOOK, 'webhook survives newer empty remote merge');
assert.equal(reloaded.destinations.webhookAutoPublish, true);
assert.ok(putCount >= 1, 'write-through PUT happened');

// 3. Masked save (webhook omitted, as frontend sends after masking) keeps it.
const masked = saveDailyAutopilotConfig('owner-uid', { destinations });
assert.equal(masked.webhookUrl, WEBHOOK, 'masked/omitted save does not wipe webhook');
assert.equal(getDailyAutopilotConfig('owner-uid').webhookUrl, WEBHOOK);

// 4. Explicit clear ('' from server null mapping) removes it, and merge
//    with an older configured copy does not resurrect it.
const cleared = saveDailyAutopilotConfig('owner-uid', { webhookUrl: '', destinations });
assert.equal(cleared.webhookUrl, '', 'explicit clear removes webhook');
assert.ok(cleared.webhookClearedAtIso, 'explicit clear records marker');
const olderConfigured = {
  ...buildDefaultDailyAutopilotConfig('owner-uid'),
  webhookUrl: WEBHOOK,
  destinations,
  updatedAtIso: new Date(Date.now() - 60_000).toISOString(),
};
const mergedAfterClear = mergeAutopilotStoreData(
  { version: 1, configs: { 'owner-uid': cleared }, autopilot_runs: [] },
  { version: 1, configs: { 'owner-uid': olderConfigured }, autopilot_runs: [] }
);
assert.equal(
  mergedAfterClear.configs['owner-uid'].webhookUrl,
  '',
  'explicit clear is not resurrected by older configured copy'
);

// 5. Stale empty (no clear marker) never wipes configured, either order.
const staleEmpty = {
  ...buildDefaultDailyAutopilotConfig('owner-uid'),
  webhookUrl: '',
  updatedAtIso: new Date(Date.now() + 120_000).toISOString(),
};
for (const [a, b] of [
  [olderConfigured, staleEmpty],
  [staleEmpty, olderConfigured],
] as const) {
  const merged = mergeAutopilotStoreData(
    { version: 1, configs: { 'owner-uid': a }, autopilot_runs: [] },
    { version: 1, configs: { 'owner-uid': b }, autopilot_runs: [] }
  );
  assert.equal(merged.configs['owner-uid'].webhookUrl, WEBHOOK, 'stale empty never wipes');
}

try {
  fs.unlinkSync(storePath);
} catch {}
console.log('webhook config save tests: ALL PASS');
