/**
 * Conversion & funnel tracking tests (local only: no network, no Stripe,
 * no Firebase, no secrets). Run: npx tsx scripts/test-conversion-funnel.ts
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolate the durable purchase store before importing it.
for (const key of [
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'S3_BUCKET',
  'AWS_S3_BUCKET',
]) {
  delete process.env[key];
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-funnel-'));
process.env.PURCHASE_FUNNEL_STORE_PATH = path.join(tmp, 'purchase-funnel.json');

const {
  createPendingUnlockRenderState,
  savePendingUnlockRender,
  loadPendingUnlockRender,
  claimPendingUnlockRender,
  updatePendingUnlockRender,
  clearPendingUnlockRender,
  decidePendingUnlockRender,
  PENDING_UNLOCK_RENDER_STORAGE_KEY,
} = await import('../src/data/pendingUnlockRender.ts');
const purchase = await import('../lib/purchaseFunnelStore.ts');
const { trackVerifiedPurchase } = await import('../src/utils/metaPixel.ts');
const { computeExitFeedbackCounts } = await import('../src/data/exitFeedbackCounts.ts');
const qa = await import('../src/data/qaTraffic.ts');

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}

class FakeStorage {
  map = new Map<string, string>();
  getItem(k: string) {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.map.set(k, v);
  }
  removeItem(k: string) {
    this.map.delete(k);
  }
}

// ---------- 1. Pending unlock: preserve / restore / claim once ----------
const preview: any = {
  title: 'The Last Bread',
  idea: 'A father shares his last bread',
  packId: 'true_story',
  packName: 'True Story',
  visualStylePreset: 'cinematic',
  voice: 'Charon',
  voiceLabel: 'Deep Narrator',
  captionStyle: 'hormozi-bold',
  captionLabel: 'Bold',
  highlightColor: '#f59e0b',
  hashtags: ['#story'],
  totalDurationSec: 30,
  scenes: [
    { index: 0, label: 'Hook', durationSec: 5, narration: 'He had one bread.', visualPrompt: 'bakery', cameraMotion: 'slow-zoom-in', overlay: 'none' },
    { index: 1, label: 'Twist', durationSec: 5, narration: 'He shared it.', visualPrompt: 'family', cameraMotion: 'pan-left', overlay: 'none' },
  ],
  createdAtMs: Date.now(),
};
const job: any = {
  jobId: 'job_unlock_1',
  title: 'The Last Bread',
  width: 720,
  height: 1280,
  fps: 24,
  scenes: [
    { id: 's1', durationSec: 5, transition: 'cut', mediaType: 'image', mediaUrl: '', cameraMotion: 'slow-zoom-in', overlay: 'none', promptNotes: 'bakery' },
    { id: 's2', durationSec: 5, transition: 'crossfade', mediaType: 'image', mediaUrl: '', cameraMotion: 'pan-left', overlay: 'none', promptNotes: 'family' },
  ],
  audio: { voiceoverUrl: '', voiceoverEnabled: true, voiceName: 'Charon', backgroundMusicUrl: 'https://example.com/music.mp3', musicVolume: 0.14 },
  captions: { enabled: true, captionsEnabled: true, style: 'hormozi-bold', words: [{ word: 'bread', startSec: 0, endSec: 1 }] },
  branding: { showWatermark: true, watermarkText: 'Made with LoopReel' },
  visualStylePreset: 'cinematic',
  storageConfig: { accessKeyId: 'SECRET', secretAccessKey: 'SECRET2' },
  webhookUrl: 'https://hooks.example.com/secret',
};

const storages = { session: new FakeStorage(), local: new FakeStorage() };
const state = createPendingUnlockRenderState({
  source: 'guest_baby_steps',
  preview,
  wizard: { artStyleId: 'cinematic', voice: 'Charon', captionStyleId: 'hormozi-bold', musicId: 'piano' },
  job,
  id: 'unlock_test_1',
});
savePendingUnlockRender(state, storages);

check('pending unlock restores exact wizard state at 1080x1920', () => {
  const loaded = loadPendingUnlockRender(storages);
  assert.ok(loaded);
  assert.equal(loaded.preview.title, 'The Last Bread');
  assert.equal(loaded.preview.scenes.length, 2);
  assert.equal(loaded.wizard.artStyleId, 'cinematic');
  assert.equal(loaded.wizard.voice, 'Charon');
  assert.equal(loaded.wizard.captionStyleId, 'hormozi-bold');
  assert.equal(loaded.wizard.musicId, 'piano');
  assert.equal(loaded.job.width, 1080);
  assert.equal(loaded.job.height, 1920);
  assert.equal(loaded.job.captions.words?.[0]?.word, 'bread');
});

check('pending unlock strips secrets/webhook/storage config', () => {
  const raw = storages.local.getItem(PENDING_UNLOCK_RENDER_STORAGE_KEY) || '';
  assert.ok(!raw.includes('SECRET'));
  assert.ok(!raw.includes('hooks.example.com'));
  assert.ok(!raw.includes('storageConfig'));
  assert.ok(!raw.includes('webhookUrl'));
});

check('auto-render decision: eligible renders free, used/reserved/true-anim guarded', () => {
  const loaded = loadPendingUnlockRender(storages)!;
  assert.deepEqual(
    decidePendingUnlockRender(loaded, { uid: 'u1', freeTrialEligible: true, freeTrialUsed: false }),
    { action: 'render', useFreeTrial: true }
  );
  assert.equal(
    decidePendingUnlockRender(loaded, { uid: 'u1', freeTrialEligible: false, freeTrialUsed: true }).action,
    'blocked'
  );
  assert.equal(
    decidePendingUnlockRender(loaded, { uid: 'u1', freeTrialEligible: false, freeTrialUsed: false, freeTrialReserved: true }).action,
    'wait'
  );
  assert.deepEqual(
    decidePendingUnlockRender(loaded, { uid: 'owner', freeTrialEligible: false, freeTrialUsed: true, ownerUnlimited: true }),
    { action: 'render', useFreeTrial: false }
  );
});

check('claim once: second claim blocked, other user blocked, failed retry allowed', () => {
  const first = claimPendingUnlockRender('unlock_test_1', 'u1', storages);
  assert.equal(first.claimed, true);
  assert.equal(claimPendingUnlockRender('unlock_test_1', 'u1', storages).claimed, false);
  assert.equal(claimPendingUnlockRender('unlock_test_1', 'u2', storages).claimed, false);
  updatePendingUnlockRender({ id: 'unlock_test_1', status: 'failed' }, storages);
  assert.equal(claimPendingUnlockRender('unlock_test_1', 'u1', storages).claimed, true);
});

check('expired/version-mismatched state rejected; clear after success', () => {
  const expired = { ...state, id: 'unlock_old', expiresAtMs: Date.now() - 1000 };
  const s2 = { session: new FakeStorage(), local: new FakeStorage() };
  s2.local.setItem(PENDING_UNLOCK_RENDER_STORAGE_KEY, JSON.stringify(expired));
  assert.equal(loadPendingUnlockRender(s2), null);
  const wrongVersion = { ...state, version: 99 };
  s2.local.setItem(PENDING_UNLOCK_RENDER_STORAGE_KEY, JSON.stringify(wrongVersion));
  assert.equal(loadPendingUnlockRender(s2), null);
  clearPendingUnlockRender('unlock_test_1', storages);
  assert.equal(loadPendingUnlockRender(storages), null);
});

// ---------- 2. Purchase ledger: idempotent, promo != purchase ----------
const checkoutEvent = (id: string, sessionId: string, uid: string, amount = 2899) => ({
  id,
  type: 'checkout.session.completed',
  livemode: true,
  data: {
    object: {
      id: sessionId,
      payment_status: 'paid',
      mode: 'subscription',
      amount_total: amount,
      currency: 'usd',
      client_reference_id: uid,
      subscription: `sub_${uid}`,
      invoice: `in_${uid}`,
      payment_intent: `pi_${uid}`,
      customer_details: { email: `${uid}@example.com` },
      metadata: { firebase_uid: uid },
      created: Math.floor(Date.now() / 1000),
    },
  },
});

check('free promo/trial activation creates no Purchase (Apex case)', () => {
  const trial = purchase.recordPurchaseFromStripeWebhookEvent({
    id: 'evt_trial',
    type: 'customer.subscription.created',
    livemode: true,
    data: {
      object: {
        id: 'sub_apex_promo',
        status: 'trialing',
        metadata: { firebase_uid: 'apex_uid' },
        items: { data: [{ price: { unit_amount: 2899, currency: 'usd' }, quantity: 1 }] },
      },
    },
  });
  assert.equal(trial.recorded, false);
  const summary = purchase.getPurchaseFunnelSummary();
  assert.equal(summary.purchases, 0);
  assert.equal(summary.paidAccounts, 0);
});

check('paid checkout records Purchase plan+amount; duplicate webhook idempotent', () => {
  const first = purchase.recordPurchaseFromStripeWebhookEvent(checkoutEvent('evt_1', 'cs_1', 'buyer1'));
  assert.equal(first.recorded, true);
  assert.equal(first.record?.eventType, 'Purchase');
  assert.equal(first.record?.planName, 'Creator Daily');
  assert.equal(first.record?.amountCents, 2899);
  const dup = purchase.recordPurchaseFromStripeWebhookEvent(checkoutEvent('evt_1_retry', 'cs_1', 'buyer1'));
  assert.equal(dup.duplicate, true);
  // Same initial subscription via invoice + activation must not double-count.
  purchase.recordPurchaseFromStripeWebhookEvent({
    id: 'evt_inv',
    type: 'invoice.paid',
    livemode: true,
    data: { object: { id: 'in_buyer1', status: 'paid', amount_paid: 2899, currency: 'usd', subscription: 'sub_buyer1', metadata: { firebase_uid: 'buyer1' } } },
  });
  purchase.recordPurchaseFromStripeWebhookEvent({
    id: 'evt_sub',
    type: 'customer.subscription.created',
    livemode: true,
    data: { object: { id: 'sub_buyer1', status: 'active', metadata: { firebase_uid: 'buyer1' }, items: { data: [{ price: { unit_amount: 2899, currency: 'usd' }, quantity: 1 }] } } },
  });
  const summary = purchase.getPurchaseFunnelSummary();
  assert.equal(summary.purchases, 1);
  assert.equal(summary.paidAccounts, 1);
  assert.equal(summary.revenueUsd, 28.99);
});

check('paid-account count: distinct buyers, unknown acct, owner/test excluded', () => {
  purchase.recordPurchaseFromStripeWebhookEvent(checkoutEvent('evt_2', 'cs_2', 'buyer2', 1499));
  // Unknown-account purchase (no uid anywhere)
  const unknown = checkoutEvent('evt_3', 'cs_3', '', 999);
  delete (unknown.data.object as any).client_reference_id;
  (unknown.data.object as any).metadata = {};
  (unknown.data.object as any).subscription = 'sub_unknown';
  (unknown.data.object as any).invoice = 'in_unknown';
  (unknown.data.object as any).payment_intent = 'pi_unknown';
  purchase.recordPurchaseFromStripeWebhookEvent(unknown);
  // Owner purchase excluded from paid counts
  const owner = checkoutEvent('evt_4', 'cs_4', 'owner_uid', 2899);
  (owner.data.object as any).customer_details = { email: 'abeelhafi83@gmail.com' };
  purchase.recordPurchaseFromStripeWebhookEvent(owner, { ownerEmail: 'abeelhafi83@gmail.com' });
  // Test-mode purchase excluded
  const testEv = checkoutEvent('evt_5', 'cs_5', 'tester', 2899);
  (testEv as any).livemode = false;
  purchase.recordPurchaseFromStripeWebhookEvent(testEv);

  const summary = purchase.getPurchaseFunnelSummary();
  assert.equal(summary.paidAccounts, 2);
  assert.equal(summary.unknownAccountPurchases, 1);
  assert.equal(summary.purchases, 3);
  assert.ok(summary.ownerOrTestPurchases >= 2);
  // Sanitized records carry no email hash / Stripe ids
  const raw = JSON.stringify(summary.records);
  assert.ok(!raw.includes('customerEmailHash'));
  assert.ok(!raw.includes('cs_1'));
});

// ---------- 3. Meta Pixel: verified only, once, owner excluded ----------
check('pixel Purchase fires once with eventID/value/USD; owner/test excluded', () => {
  const calls: any[] = [];
  const session = new FakeStorage();
  const local = new FakeStorage();
  (globalThis as any).window = {
    sessionStorage: session,
    localStorage: local,
    fbq: (...args: any[]) => calls.push(args),
  };
  const confirmation: any = {
    eventId: 'purchase_test_1',
    value: 28.99,
    currency: 'USD',
    planName: 'Creator Daily',
    shouldTrackPixel: true,
    isOwner: false,
    isTest: false,
  };
  assert.equal(trackVerifiedPurchase(confirmation), true);
  assert.equal(trackVerifiedPurchase(confirmation), false);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0][0], 'track');
  assert.deepEqual(calls[0][1], 'Purchase');
  assert.equal(calls[0][2].value, 28.99);
  assert.equal(calls[0][2].currency, 'USD');
  assert.equal(calls[0][3].eventID, 'purchase_test_1');
  assert.equal(trackVerifiedPurchase({ ...confirmation, eventId: 'p2', isOwner: true }), false);
  assert.equal(trackVerifiedPurchase({ ...confirmation, eventId: 'p3', isTest: true }), false);
  assert.equal(trackVerifiedPurchase({ ...confirmation, eventId: 'p4', shouldTrackPixel: false }), false);
  assert.equal(trackVerifiedPurchase(null), false);
  assert.equal(calls.length, 1);
  delete (globalThis as any).window;
});

// ---------- 4. Exit feedback drawer data ----------
check('exit feedback counts for drawer (reason/trigger/rating)', () => {
  const counts = computeExitFeedbackCounts([
    { reason: 'Other', trigger: 'free_preview', rating: 4 },
    { reason: 'Too expensive', trigger: 'mouse_leave_top', rating: null },
    { reason: '', trigger: 'free_preview', rating: 5 },
  ]);
  assert.equal(counts.totalCount, 3);
  assert.equal(counts.countsByReason.Other, 1);
  assert.equal(counts.countsByReason['Too expensive'], 1);
  assert.equal(counts.countsByTrigger.free_preview, 2);
  assert.equal(counts.freePreviewAvgRating, 4.5);
});

// ---------- 5. Muse QA exclusion vs real ad traffic ----------
check('QA flag capture: utm_source=muse_qa and lr_qa=1 persist in session', () => {
  const session = new FakeStorage();
  assert.equal(qa.captureQaSessionFlag('?utm_source=muse_qa&utm_medium=qa', session), true);
  // Later funnel steps without query string stay tagged in same session.
  assert.equal(qa.captureQaSessionFlag('', session), true);
  const session2 = new FakeStorage();
  assert.equal(qa.captureQaSessionFlag('?lr_qa=1', session2), true);
  assert.equal(qa.isQaSessionActive(session2), true);
});

check('normal ad UTM traffic is NOT QA and does not set the flag', () => {
  const session = new FakeStorage();
  assert.equal(
    qa.captureQaSessionFlag('?utm_source=instagram&utm_medium=cpc&utm_campaign=winner', session),
    false
  );
  assert.equal(qa.isQaSessionActive(session), false);
  assert.equal(qa.hasQaFlagInSearch('?utm_source=meta&utm_campaign=muse_qa_fans'), false);
  assert.equal(qa.hasQaFlagInSearch('?lr_qa=0'), false);
});

check('QA events excluded from real funnel; real events kept', () => {
  const events = [
    { eventType: 'page_visit', utmSource: 'muse_qa', source: 'muse_qa', path: '/?utm_source=muse_qa' },
    { eventType: 'preview_created', utmSource: 'muse_qa', source: 'muse_qa', path: '/' },
    { eventType: 'page_visit', utmSource: 'instagram', source: 'instagram', path: '/?utm_source=instagram' },
    { eventType: 'page_visit', source: 'direct', path: '/?lr_qa=1' },
    { eventType: 'page_visit', source: 'tiktok', path: '/' },
  ];
  assert.equal(qa.countQaActivityEvents(events), 3);
  const real = events.filter((ev) => !qa.isQaActivityEvent(ev));
  assert.equal(real.length, 2);
  assert.ok(real.every((ev) => ev.source === 'instagram' || ev.source === 'tiktok'));
});

console.log(`\nAll ${passed} conversion-funnel checks passed.`);
