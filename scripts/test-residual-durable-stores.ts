/**
 * Residual durable-store merge tests (no R2, no network, no secrets).
 * Run: npx tsx scripts/test-residual-durable-stores.ts
 *
 * Core redeploy scenario for every residual store: local state is EMPTY
 * (fresh container) and durable R2 state has records. Merge must yield the
 * durable records, terminal states must never regress, and deletion/release/
 * ack tombstones must stop stale copies resurrecting removed records.
 */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Local-only mode + isolated store files BEFORE importing the stores.
for (const key of [
  'STORAGE_BUCKET',
  'STORAGE_BUCKET_NAME',
  'S3_BUCKET',
  'AWS_S3_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'S3_ACCESS_KEY_ID',
  'AWS_ACCESS_KEY_ID',
  'R2_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'S3_SECRET_ACCESS_KEY',
  'AWS_SECRET_ACCESS_KEY',
  'R2_SECRET_ACCESS_KEY',
]) {
  delete process.env[key];
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-residual-'));
process.env.FREE_TRIAL_STORE_PATH = path.join(tmp, 'free-trial.json');
process.env.STRIPE_PASS_STORE_PATH = path.join(tmp, 'passes.json');
process.env.FOUNDING_CREATOR_STORE_PATH = path.join(tmp, 'founding.json');
process.env.AUTOPILOT_SCHEDULES_STORE_PATH = path.join(tmp, 'schedules.json');

const { mergeFreeTrialStoreData, initFreeTrialStore, getFreeTrialStatus, reserveFreeTrialExport, releaseFreeTrialIfFailed } =
  await import('../lib/freeTrialStore.ts');
const { mergePassStoreData, initStripePassStore, grantPassFromCheckoutSession, getUserPassSummary, reservePassForVideo, markPassSceneSucceeded, finalizePassOutcome } =
  await import('../lib/stripePassStore.ts');
const { mergeFoundingCreatorStoreData, initFoundingCreatorStore, recordFoundingCreatorClaimFromSession, getFoundingCreatorStatus } =
  await import('../lib/foundingCreatorStore.ts');
const { mergeSchedulerStoreData, initAutopilotSchedulerStore, syncOwnerSchedules, removeOwnerSchedule, listOwnerSchedules, acknowledgeOwnerRuns, getOwnerSchedulerSnapshot } =
  await import('../lib/autopilotScheduler.ts');
const { mergeAiUsageRows } = await import('../lib/aiUsageLogger.ts');

const T1 = '2026-12-25T10:00:00.000Z';
const T2 = '2026-12-25T11:00:00.000Z';
const T3 = '2026-12-25T12:00:00.000Z';

// --- Free trial: used survives empty local and never regresses to reserved ---
const usedTrial: any = {
  version: 1,
  records: { user1: { userId: 'user1', status: 'used', usedAtIso: T2, usedProjectId: 'p1', updatedAtIso: T2 } },
  releases: {},
};
const emptyTrial: any = { version: 1, records: {}, releases: {} };
assert.equal(mergeFreeTrialStoreData(emptyTrial, usedTrial).records['user1'].status, 'used');
assert.equal(mergeFreeTrialStoreData(usedTrial, emptyTrial).records['user1'].status, 'used');
const reservedTrial: any = {
  version: 1,
  records: { user1: { userId: 'user1', status: 'reserved', reservedAtIso: T3, reservedProjectId: 'p2', updatedAtIso: T3 } },
  releases: {},
};
assert.equal(
  mergeFreeTrialStoreData(reservedTrial, usedTrial).records['user1'].status,
  'used',
  'used free trial never regresses'
);
// Release tombstone removes its reservation; newer reservation survives.
const releasedTrial: any = {
  version: 1,
  records: {},
  releases: { user1: { userId: 'user1', releasedAtIso: T2, reservedAtIso: T1 } },
};
const staleReserved: any = {
  version: 1,
  records: { user1: { userId: 'user1', status: 'reserved', reservedAtIso: T1, updatedAtIso: T1 } },
  releases: {},
};
assert.equal(mergeFreeTrialStoreData(staleReserved, releasedTrial).records['user1'], undefined);
const newReserved: any = {
  version: 1,
  records: { user1: { userId: 'user1', status: 'reserved', reservedAtIso: T3, updatedAtIso: T3 } },
  releases: {},
};
assert.equal(mergeFreeTrialStoreData(newReserved, releasedTrial).records['user1'].status, 'reserved');

// --- Stripe passes: granted survives empty local, consumed never regresses ---
const passBase: any = {
  passId: 'pass_1',
  userId: 'user1',
  productType: 'single_ai_video_pass',
  stripeSessionId: 'cs_1',
  stripePaymentIntentId: 'pi_1',
  amountTotalCents: 999,
  currency: 'usd',
  maxDurationSec: 40,
  grantedAtIso: T1,
  succeededSceneCount: 0,
};
const emptyPasses: any = { version: 1, passes: {}, bySessionId: {}, byPaymentIntentId: {} };
const availablePasses: any = {
  ...emptyPasses,
  passes: { pass_1: { ...passBase, status: 'available', updatedAtIso: T1 } },
};
assert.equal(Object.keys(mergePassStoreData(emptyPasses, availablePasses).passes).length, 1);
assert.equal(mergePassStoreData(emptyPasses, availablePasses).bySessionId['cs_1'], 'pass_1');
const consumedPasses: any = {
  ...emptyPasses,
  passes: {
    pass_1: {
      ...passBase,
      status: 'consumed',
      consumedAtIso: T2,
      consumedProjectId: 'proj1',
      succeededSceneCount: 2,
      updatedAtIso: T2,
    },
  },
};
const staleAvailable: any = {
  ...emptyPasses,
  passes: { pass_1: { ...passBase, status: 'available', updatedAtIso: T3 } },
};
for (const merged of [
  mergePassStoreData(consumedPasses, staleAvailable),
  mergePassStoreData(staleAvailable, consumedPasses),
]) {
  assert.equal(merged.passes['pass_1'].status, 'consumed', 'consumed pass never regresses');
  assert.equal(merged.passes['pass_1'].succeededSceneCount, 2);
}
// Fresh reservation does not inherit a stale reservation's delivered clips.
const staleReservedPass: any = {
  ...emptyPasses,
  passes: {
    pass_1: {
      ...passBase,
      status: 'reserved',
      reservedAtIso: T1,
      reservedProjectId: 'old',
      succeededSceneCount: 3,
      updatedAtIso: T1,
    },
  },
};
const freshReservedPass: any = {
  ...emptyPasses,
  passes: {
    pass_1: {
      ...passBase,
      status: 'reserved',
      reservedAtIso: T3,
      reservedProjectId: 'new',
      succeededSceneCount: 0,
      updatedAtIso: T3,
    },
  },
};
assert.equal(
  mergePassStoreData(staleReservedPass, freshReservedPass).passes['pass_1'].succeededSceneCount,
  0,
  'new reservation starts with its own scene count'
);

// --- Founding claims: survive empty local, duplicates collapse to earliest ---
const claimBase: any = {
  userId: 'user1',
  productType: 'founding_creator',
  planTier: 'creator_daily',
  monthlyCredits: 150,
  amountTotalCents: 999,
  currency: 'usd',
};
const emptyFounding: any = {
  version: 1,
  claims: {},
  bySessionId: {},
  bySubscriptionId: {},
  byUserId: {},
};
const foundingA: any = {
  ...emptyFounding,
  claims: {
    fc_1: { ...claimBase, claimId: 'fc_1', stripeSessionId: 'cs_a', stripeSubscriptionId: 'sub_a', claimedAtIso: T1 },
  },
};
const foundingDup: any = {
  ...emptyFounding,
  claims: {
    fc_2: { ...claimBase, claimId: 'fc_2', stripeSessionId: 'cs_b', stripeSubscriptionId: 'sub_a', claimedAtIso: T2 },
    fc_3: { ...claimBase, claimId: 'fc_3', userId: 'user2', stripeSessionId: 'cs_c', claimedAtIso: T2 },
  },
};
assert.equal(Object.keys(mergeFoundingCreatorStoreData(emptyFounding, foundingA).claims).length, 1);
const mergedFounding = mergeFoundingCreatorStoreData(foundingA, foundingDup);
assert.equal(Object.keys(mergedFounding.claims).length, 2, 'same user/subscription collapses');
assert.equal(mergedFounding.byUserId['user1'], 'fc_1', 'earliest claim is canonical');
assert.equal(mergedFounding.bySessionId['cs_a'], 'fc_1');

// --- Scheduler: channels/runs survive empty local, tombstones hold ---
const channelBase: any = {
  channelId: 'chan1',
  ownerId: 'owner1',
  channelName: 'Story Channel',
  niche: 'animal stories',
  visualStyle: 'cinematic',
  videoLength: '30s',
  voice: 'Kore',
  cadence: 'daily',
  postTimeUtc: '14:00',
  platforms: ['TikTok'],
  webhookUrl: 'https://hook.example.invalid/secret-path',
  autoPublish: true,
  isActive: true,
  nextRunAt: T3,
  lastRunAt: T1,
  recentTopics: ['cats'],
  totalGenerated: 3,
  creditsRemainingSnapshot: 100,
  youtubeMinSpacingHours: 4,
  youtubeMaxPerDay: 2,
  originUrl: 'https://tryloopreel.com',
  updatedAtIso: T2,
};
const emptySchedules: any = {
  version: 1,
  channels: {},
  pendingCompletedRuns: [],
  deletedChannels: {},
  acknowledgedRuns: {},
};
const schedulesA: any = {
  ...emptySchedules,
  channels: { 'owner1::chan1': channelBase },
  pendingCompletedRuns: [
    {
      runId: 'run1',
      ownerId: 'owner1',
      channelId: 'chan1',
      topic: 'cats',
      title: 'Cat Story',
      script: '',
      sceneCount: 5,
      durationSec: 30,
      status: 'awaiting_approval',
      videoUrl: 'https://example.invalid/v.mp4',
      coverUrl: '',
      voiceoverUrl: '',
      errorMessage: '',
      creditCost: 6,
      completedAtIso: T2,
    },
  ],
};
const mergedSchedules = mergeSchedulerStoreData(emptySchedules, schedulesA);
assert.equal(Object.keys(mergedSchedules.channels).length, 1, 'schedule survives empty local');
assert.equal(mergedSchedules.pendingCompletedRuns.length, 1, 'pending run survives empty local');
assert.equal(mergedSchedules.channels['owner1::chan1'].webhookUrl, channelBase.webhookUrl);
// Deleted channel does not resurrect from a stale copy; recreation wins.
const deletedSchedules: any = {
  ...emptySchedules,
  deletedChannels: {
    'owner1::chan1': { ownerId: 'owner1', channelId: 'chan1', deletedAtIso: T3 },
  },
};
assert.equal(
  Object.keys(mergeSchedulerStoreData(schedulesA, deletedSchedules).channels).length,
  0,
  'deleted schedule does not resurrect'
);
const recreated: any = {
  ...emptySchedules,
  channels: {
    'owner1::chan1': { ...channelBase, updatedAtIso: '2026-12-25T13:00:00.000Z' },
  },
};
assert.equal(
  Object.keys(mergeSchedulerStoreData(recreated, deletedSchedules).channels).length,
  1,
  'recreated schedule after deletion survives'
);
// Acknowledged run does not resurrect.
const ackedSchedules: any = {
  ...emptySchedules,
  acknowledgedRuns: {
    'owner1::run1': { ownerId: 'owner1', runId: 'run1', acknowledgedAtIso: T3 },
  },
};
assert.equal(
  mergeSchedulerStoreData(schedulesA, ackedSchedules).pendingCompletedRuns.length,
  0,
  'acknowledged run does not resurrect'
);
// Stale empty webhook / older counters never regress a configured channel.
const staleChannel: any = {
  ...emptySchedules,
  channels: {
    'owner1::chan1': {
      ...channelBase,
      webhookUrl: '',
      totalGenerated: 1,
      lastRunAt: '',
      updatedAtIso: T3,
    },
  },
};
const mergedChannel = mergeSchedulerStoreData(schedulesA, staleChannel).channels['owner1::chan1'];
assert.equal(mergedChannel.webhookUrl, channelBase.webhookUrl);
assert.equal(mergedChannel.totalGenerated, 3);
assert.equal(mergedChannel.lastRunAt, T1);

// --- AI usage rows: union by ID, cap newest ---
const usageA: any[] = [
  { id: 'a', timestampMs: 1000, estimatedCostUsd: 0.1 },
  { id: 'b', timestampMs: 2000, estimatedCostUsd: 0.2 },
];
const usageB: any[] = [
  { id: 'b', timestampMs: 2000, estimatedCostUsd: 0.2 },
  { id: 'c', timestampMs: 3000, estimatedCostUsd: 0.3 },
];
assert.deepEqual(mergeAiUsageRows([], usageA, 10).map((r) => r.id), ['a', 'b']);
assert.deepEqual(mergeAiUsageRows(usageA, usageB, 10).map((r) => r.id), ['a', 'b', 'c']);
assert.deepEqual(mergeAiUsageRows(usageA, usageB, 2).map((r) => r.id), ['b', 'c']);

// --- Local seed / behavior (local-only mode, isolated temp files) ---
// Pre-existing local files are read on init (migration seed source).
fs.writeFileSync(
  process.env.FREE_TRIAL_STORE_PATH!,
  JSON.stringify({
    version: 1,
    records: { seeded: { userId: 'seeded', status: 'used', usedAtIso: T1 } },
  })
);
await initFreeTrialStore();
assert.equal(getFreeTrialStatus('seeded').used, true, 'local free-trial seed loads');
assert.equal(
  reserveFreeTrialExport({ userId: 'seeded', projectId: 'p', durationSec: 30, hasTrueAnimationScene: false }).ok,
  false,
  'seeded used trial stays used'
);
assert.equal(
  reserveFreeTrialExport({ userId: 'fresh', projectId: 'p', durationSec: 30, hasTrueAnimationScene: false }).ok,
  true
);
releaseFreeTrialIfFailed({ userId: 'fresh' });
assert.equal(getFreeTrialStatus('fresh').eligible, true, 'released reservation is eligible again');

await initStripePassStore();
const grant = grantPassFromCheckoutSession({
  id: 'cs_test_1',
  mode: 'payment',
  payment_status: 'paid',
  amount_total: 999,
  currency: 'usd',
  payment_intent: 'pi_test_1',
  metadata: { product_type: 'single_ai_video_pass', firebase_uid: 'user9' },
});
assert.equal(grant.granted, true);
assert.equal(getUserPassSummary('user9').availableCount, 1);
const reserved = reservePassForVideo({ userId: 'user9', projectId: 'proj9', durationSec: 30 });
assert.equal(reserved.ok, true);
markPassSceneSucceeded({ userId: 'user9', passId: reserved.pass!.passId, projectId: 'proj9' });
assert.equal(
  finalizePassOutcome({ userId: 'user9', passId: reserved.pass!.passId, projectId: 'proj9' }).action,
  'consumed'
);
assert.equal(getUserPassSummary('user9').consumedCount, 1);
assert.equal(
  grantPassFromCheckoutSession({
    id: 'cs_test_1',
    mode: 'payment',
    payment_status: 'paid',
    amount_total: 999,
    currency: 'usd',
    payment_intent: 'pi_test_1',
    metadata: { product_type: 'single_ai_video_pass', firebase_uid: 'user9' },
  }).duplicate,
  true,
  'duplicate grant still detected after consumption'
);

await initFoundingCreatorStore();
const claim = recordFoundingCreatorClaimFromSession({
  id: 'cs_fc_1',
  mode: 'subscription',
  payment_status: 'paid',
  amount_total: 1449,
  currency: 'usd',
  subscription: 'sub_fc_1',
  metadata: { product_type: 'founding_creator', firebase_uid: 'founder1' },
});
assert.equal(claim.claimed, true);
assert.equal(getFoundingCreatorStatus('founder1').claimedSpots, 1);
assert.equal(getFoundingCreatorStatus('founder1').userAlreadyClaimed, true);

await initAutopilotSchedulerStore();
syncOwnerSchedules({
  ownerId: 'owner9',
  channels: [
    {
      id: 'chan9',
      channelName: 'Nine Channel',
      niche: 'dog stories',
      cadence: 'daily',
      postTimeUtc: '14:00',
      platforms: ['TikTok'],
      webhookUrl: '',
      autoPublish: false,
      isActive: false,
    },
  ],
  creditsRemaining: 50,
  originUrl: 'https://tryloopreel.com',
});
assert.equal(listOwnerSchedules('owner9').length, 1);
assert.equal(getOwnerSchedulerSnapshot('owner9').schedules.length, 1);
assert.equal(acknowledgeOwnerRuns('owner9', ['nope']), 0);
assert.equal(removeOwnerSchedule('owner9', 'chan9'), true);
assert.equal(listOwnerSchedules('owner9').length, 0);

fs.rmSync(tmp, { recursive: true, force: true });
console.log('residual durable store tests: ALL PASS');
