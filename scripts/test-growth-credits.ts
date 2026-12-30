/**
 * Growth credits + viral caption tests (no R2, no network, no secrets).
 * Run: npx tsx scripts/test-growth-credits.ts
 */
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

for (const key of [
  'STORAGE_BUCKET',
  'STORAGE_ACCESS_KEY_ID',
  'STORAGE_SECRET_ACCESS_KEY',
  'S3_BUCKET',
  'AWS_S3_BUCKET',
]) {
  delete process.env[key];
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-growth-'));
process.env.GROWTH_CREDITS_STORE_PATH = path.join(tmp, 'growth.json');

const growth = await import('../lib/growthCreditsStore.ts');
const { buildViralCaptionPack, EXACT_3D_STORY_PINNED_COMMENT } = await import(
  '../src/utils/viralCaption.ts'
);

await growth.initGrowthCreditsStore();

// --- Referral registration + status ---
const referrer = growth.registerReferrer({ uid: 'referrer1', email: 'ref@example.com' });
assert.equal(referrer.referralLink, 'https://tryloopreel.com/?ref=referrer1');
assert.equal(referrer.cap, 10);
assert.equal(referrer.rewardCredits, 50);
assert.equal(referrer.pendingCount, 0);

// --- Self-referral rejected (uid and email) ---
assert.equal(
  growth.claimReferral({ referrerUid: 'referrer1', referredUid: 'referrer1', referredEmail: 'x@example.com' }).ok,
  false
);
const selfEmail = growth.claimReferral({
  referrerUid: 'referrer1',
  referredUid: 'otherUid1',
  referredEmail: 'REF@example.com',
});
assert.equal(selfEmail.ok, false);
if (!selfEmail.ok) assert.equal(selfEmail.reason, 'self_referral');

// --- Unknown / malformed referrer rejected ---
assert.equal(
  growth.claimReferral({ referrerUid: 'nobody123', referredUid: 'friend1', referredEmail: 'f1@example.com' }).ok,
  false
);
assert.equal(
  growth.claimReferral({ referrerUid: '../evil', referredUid: 'friend1', referredEmail: 'f1@example.com' }).ok,
  false
);

// --- Free-trial gating: no credit before completion ---
const claim = growth.claimReferral({
  referrerUid: 'referrer1',
  referredUid: 'friend1',
  referredEmail: 'friend1@example.com',
});
assert.deepEqual(claim, { ok: true, status: 'pending', duplicate: false });
assert.equal(growth.getBonusCredits('referrer1'), 0, 'signup alone must not pay');
assert.equal(growth.getReferralStatus('referrer1').pendingCount, 1);

// Duplicate claim (same uid, then same email under a new uid) cannot re-attribute.
growth.registerReferrer({ uid: 'referrer2', email: 'ref2@example.com' });
const dupUid = growth.claimReferral({
  referrerUid: 'referrer2',
  referredUid: 'friend1',
  referredEmail: 'friend1@example.com',
});
assert.deepEqual(dupUid, { ok: true, status: 'already_attributed', duplicate: true });
const dupEmail = growth.claimReferral({
  referrerUid: 'referrer2',
  referredUid: 'friend1b',
  referredEmail: 'friend1@example.com',
});
assert.equal(dupEmail.ok, false);
if (!dupEmail.ok) assert.equal(dupEmail.reason, 'duplicate_email');

// Award with wrong email does not pay.
assert.equal(
  growth.awardReferralForFreeTrialCompletion({
    referredUid: 'friend1',
    referredEmail: 'someone-else@example.com',
  }).ok,
  false
);
assert.equal(growth.getBonusCredits('referrer1'), 0);

// Completion pays +50 exactly once.
const award = growth.awardReferralForFreeTrialCompletion({
  referredUid: 'friend1',
  referredEmail: 'friend1@example.com',
  projectId: 'proj1',
});
assert.equal(award.ok, true);
assert.equal(growth.getBonusCredits('referrer1'), 50);
const awardAgain = growth.awardReferralForFreeTrialCompletion({
  referredUid: 'friend1',
  referredEmail: 'friend1@example.com',
  projectId: 'proj1',
});
assert.equal(awardAgain.ok, true);
if (awardAgain.ok) assert.equal(awardAgain.status, 'already_rewarded');
assert.equal(growth.getBonusCredits('referrer1'), 50, 'duplicate completion must not double-pay');
assert.equal(growth.getReferralStatus('referrer1').rewardedCount, 1);
assert.equal(growth.getReferralStatus('referrer1').earnedCredits, 50);

// No attribution -> no award.
assert.equal(
  growth.awardReferralForFreeTrialCompletion({ referredUid: 'stranger1', referredEmail: 's@example.com' }).ok,
  false
);

// --- Cap: 10 rewarded referrals max ---
for (let i = 2; i <= 11; i += 1) {
  const uid = `friend${i}`;
  assert.equal(
    growth.claimReferral({ referrerUid: 'referrer1', referredUid: uid, referredEmail: `${uid}@example.com` }).ok,
    true
  );
  const res = growth.awardReferralForFreeTrialCompletion({
    referredUid: uid,
    referredEmail: `${uid}@example.com`,
  });
  if (i <= 10) {
    assert.equal(res.ok, true, `friend${i} within cap`);
  } else {
    assert.equal(res.ok, false, '11th rewarded referral exceeds cap');
    if (!res.ok) assert.equal(res.status, 'cap_blocked');
  }
}
assert.equal(growth.getReferralStatus('referrer1').rewardedCount, 10);
assert.equal(growth.getReferralStatus('referrer1').capRemaining, 0);
assert.equal(growth.getBonusCredits('referrer1'), 500);

// --- Promo grants: fixed +100, idempotent, owner-self rejected ---
const promo = growth.grantPromoCredits({
  targetUserId: 'creator1',
  actorUid: 'owner1',
  idempotencyKey: 'promo-test-key-1',
});
assert.equal(promo.ok, true);
if (promo.ok) {
  assert.equal(promo.duplicate, false);
  assert.equal(promo.grant.credits, 100);
  assert.equal(promo.bonusCredits, 100);
}
const promoDup = growth.grantPromoCredits({
  targetUserId: 'creator1',
  actorUid: 'owner1',
  idempotencyKey: 'promo-test-key-1',
});
assert.equal(promoDup.ok, true);
if (promoDup.ok) assert.equal(promoDup.duplicate, true);
assert.equal(growth.getBonusCredits('creator1'), 100, 'same idempotency key must not double-grant');
// Lifetime cap: a NEW idempotency key still cannot grant a second +100.
const promoSecond = growth.grantPromoCredits({
  targetUserId: 'creator1',
  actorUid: 'owner1',
  idempotencyKey: 'promo-test-key-2',
});
assert.equal(promoSecond.ok, true);
if (promoSecond.ok) {
  assert.equal(promoSecond.alreadyGranted, true);
  assert.equal(promoSecond.duplicate, true);
}
assert.equal(growth.getBonusCredits('creator1'), 100, 'exactly one promo grant per creator, lifetime');
const promoConflict = growth.grantPromoCredits({
  targetUserId: 'creator2',
  actorUid: 'owner1',
  idempotencyKey: 'promo-test-key-1',
});
assert.equal(promoConflict.ok, false, 'key reuse for another user is a conflict');
assert.equal(
  growth.grantPromoCredits({ targetUserId: 'owner1', actorUid: 'owner1', idempotencyKey: 'promo-self-1' }).ok,
  false
);
assert.equal(
  growth.grantPromoCredits({ targetUserId: 'creator1', actorUid: 'owner1', idempotencyKey: 'short' }).ok,
  false
);

// --- Metrics ---
const metrics = growth.getGrowthMetrics();
assert.equal(metrics.rewardedReferrals, 10);
assert.equal(metrics.capBlockedReferrals, 1);
assert.equal(metrics.referralCreditsGranted, 500);
assert.equal(metrics.promoGrants, 1);
assert.equal(metrics.promoCreditsGranted, 100);
assert.equal(metrics.totalBonusCreditsGranted, 600);
assert.deepEqual(metrics.promoGrantedUserIds, ['creator1']);

// --- Merge: durable state survives empty local; rewarded never regresses ---
const empty = { version: 1 as const, referrers: {}, attributions: {}, grants: {} };
const durable = JSON.parse(fs.readFileSync(process.env.GROWTH_CREDITS_STORE_PATH, 'utf-8'));
const merged = growth.mergeGrowthCreditsStoreData(empty, durable);
assert.equal(Object.keys(merged.grants).length, Object.keys(durable.grants).length);
assert.equal(merged.attributions['friend1'].status, 'rewarded');
const stalePending = JSON.parse(JSON.stringify(durable));
stalePending.attributions['friend1'].status = 'pending';
const mergedStale = growth.mergeGrowthCreditsStoreData(stalePending, durable);
assert.equal(mergedStale.attributions['friend1'].status, 'rewarded', 'rewarded never regresses');

// --- Caption variants ---
const exact = buildViralCaptionPack({
  title: 'The Brave Little Fox',
  style: '3D Pixar story',
  durationSec: 45,
  hasVoiceover: true,
  hasCaptions: true,
});
assert.equal(exact.pinnedComment, EXACT_3D_STORY_PINNED_COMMENT);
assert.ok(exact.caption.includes('The Brave Little Fox'));
assert.ok(exact.hashtagLine.includes('#LoopReel'));

const long3d = buildViralCaptionPack({
  title: 'Long Tale',
  style: '3D story',
  durationSec: 90,
  hasVoiceover: true,
});
assert.ok(long3d.pinnedComment.includes('about 90 seconds'), 'no false 60s claim for long videos');

const silent = buildViralCaptionPack({
  title: 'Kitten Spaghetti Fail',
  lane: 'silent-skits',
  durationSec: 20,
  hasVoiceover: false,
  hasCaptions: false,
});
assert.equal(silent.kind, 'silent_skit');
assert.ok(silent.pinnedComment.includes('silent pet skit'));
assert.ok(!silent.pinnedComment.toLowerCase().includes('voiceover'));

const apex = buildViralCaptionPack({
  title: 'Sub-Zero',
  lane: 'apex-cinema',
  durationSec: 45,
  hasVoiceover: true,
  hasCaptions: true,
});
assert.equal(apex.kind, 'survival_trailer');
assert.ok(apex.pinnedComment.includes('survival trailer'));

const animal = buildViralCaptionPack({
  title: 'Hachiko',
  lane: 'animal-heroes',
  durationSec: 50,
  hasVoiceover: true,
  hashtags: ['#TrueStory', 'dogs', '#dogs'],
});
assert.equal(animal.kind, 'animal_heroes');
assert.ok(animal.pinnedComment.includes('3D animal story + voiceover'));
assert.equal(animal.hashtags.filter((h) => h.toLowerCase() === '#dogs').length, 1);
assert.ok(animal.combined.includes('📌 Pinned comment:'));

// Determinism: same input -> identical pack.
assert.deepEqual(buildViralCaptionPack({ title: 'X', lane: 'silent-skits' }), buildViralCaptionPack({ title: 'X', lane: 'silent-skits' }));

console.log('growth credits + caption tests: ALL PASS');
