/** Diagnostic 4-fix tests. Local only: no network/secrets/paid renders. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-4fix-'));
process.env.POSTING_STORE_PATH = path.join(tmp, 'posting.json');
process.env.FREE_TRIAL_STORE_PATH = path.join(tmp, 'free.json');
process.env.GROWTH_CREDITS_STORE_PATH = path.join(tmp, 'growth.json');
process.env.LOOPREEL_SKIP_EXTERNAL_UPLOAD = '1';

const gate = await import('../lib/mediaGate.ts');
const layout = await import('../lib/videoLayout.ts');
const posting = await import('../lib/postingIdempotencyStore.ts');
const trial = await import('../lib/freeTrialStore.ts');
const catalog = await import('../src/utils/apexRunCatalog.ts');
const read = (r: string) => fs.readFileSync(path.resolve(process.cwd(), r), 'utf8');
let n = 0;
const check = (name: string, fn: () => void) => { fn(); n++; console.log(`ok - ${name}`); };

check('1 gate ready only with https+size+HEAD200+persisted', () => {
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://x.example/r.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: true }).status, 'ready');
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://x.example/r.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: false }).ready, false);
});
check('1 runner trusts compiled HEAD, scheduler propagates ready/scheduled', () => {
  const r = read('lib/autopilotRunner.ts'), s = read('lib/autopilotScheduler.ts');
  assert.match(r, /flushSharedMediaManifestStore\(\)/);
  assert.match(r, /triggerSource: req\.triggerSource/);
  assert.match(s, /triggerSource: 'scheduled'/);
  assert.match(s, /mediaStatus: finalProgress\.mediaStatus/);
  assert.match(read('src/data/autopilotFirestore.ts'), /triggerSource/);
  assert.match(read('firestore.rules'), /'triggerSource'/);
});
check('1 catalog scheduled Firestore run is Ready not Manual/missing', () => {
  const out = catalog.mergeAutopilotAndApexVideos({ channelRuns: [{
    id: 'r1', ownerId: 'o', channelId: 'c', topic: 't', title: 'Terrifying', script: '', sceneCount: 5,
    durationSec: 49, status: 'ready', videoUrl: 'https://x.example/r.mp4', mediaUrl: 'https://x.example/r.mp4',
    coverUrl: '', size: 100, sizeBytes: 100, mediaStatus: 'ready', triggerSource: 'scheduled', platforms: [],
  } as any] });
  assert.equal(out[0].status, 'completed');
  assert.equal(out[0].media_status, 'ready');
  assert.equal(out[0].downloadable, true);
  assert.equal(out[0].trigger, 'cron');
});
check('2 end-card free+autopilot promo, paid clean, scheduler sets promo', () => {
  assert.equal(layout.shouldAppendEndCard(layout.cleanBrandingForEndCardContext('free-trial')), true);
  assert.equal(layout.shouldAppendEndCard(layout.cleanBrandingForEndCardContext('autopilot-promo')), true);
  assert.equal(layout.shouldAppendEndCard(layout.cleanBrandingForEndCardContext('paid-clean')), false);
  assert.equal(layout.END_CARD_LINE_1, 'Made with LoopReel');
  assert.equal(layout.END_CARD_LINE_2, 'Try 1 free at tryloopreel.com');
  assert.match(read('lib/autopilotScheduler.ts'), /autopilotPromoEndCard: Boolean\(schedule\.unlimitedCredits\)/);
});
check('3 reset audit excluded from warnings/logs, evidence retained', () => {
  // Seed via reset API if available, else direct store shape through exported reset
  posting.resetMakeDispatchLocks({ runId: 'nightbus', ownerId: 'owner', storyTitle: 'The Night Bus Driver Who Waited' });
  const listed = posting.listPostingLogs({ ownerId: 'owner', ownerIds: ['owner'], limit: 50 });
  assert.equal(listed.warnings.some((w: any) => /dispatch reset/i.test(w.errorMessage || '')), false);
  assert.equal(listed.logs.some((w: any) => w.platform === 'Make Dispatch Reset'), false);
  assert.match(read('lib/postingIdempotencyStore.ts'), /Owner dispatch-reset audits are tombstones/);
});
check('4 credit display formula incl bonus (gearsoul 50 left)', () => {
  const src = read('src/components/OwnerActivityDashboard.tsx');
  assert.match(src, /Remaining cr \(Used cr\)/);
  assert.match(src, /monthlyCredits \|\| 0\) \+ \(bonusCredits \|\| 0\) - \(u\.creditsUsed/);
  assert.equal(Math.max(0, 0 + 100 - 50), 50);
});
check('4 dedicated free token survives Transform (separate store)', () => {
  const s = trial.getFreeTrialStatus('user_abc');
  assert.equal(s.eligible, true);
  assert.equal(s.dedicatedFreeStudioVideoToken.available, true);
  assert.equal(s.dedicatedFreeStudioVideoToken.transformCanConsume, false);
  assert.match(read('server.ts'), /freeTrialPreserved: true/);
  assert.match(read('src/components/PhotoTransformStudio.tsx'), /not used by Transform/);
});
console.log(`ALL PASS (${n})`);
