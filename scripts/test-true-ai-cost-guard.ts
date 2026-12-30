import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatHonestCostUsd } from '../src/config/aiPricing.ts';
import {
  DAILY_GEMINI_ALERT_THRESHOLDS,
  MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  OWNER_QA_TRUE_AI_CAP_MESSAGE,
  TRUE_AI_CREDITS_PER_SCENE,
  TRUE_AI_MAX_RETRIES,
  classifySpendActorCategory,
  estimateTrueAiClipUsd,
  evaluateDailyGeminiSpendAlerts,
  evaluateOwnerQaDailyTrueAiCap,
  evaluateRealUserTrueAiGate,
  isOwnerOrQaUsageActor,
} from '../lib/trueAiCostGuard.ts';

const ROOT = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function testConstantsAndDailyCap() {
  assert.equal(MAX_DAILY_OWNER_QA_TRUE_AI_USD, 7.0, 'Hard daily Owner/QA True AI cap must be $7.00');
  assert.equal(TRUE_AI_MAX_RETRIES, 0, 'True AI maxRetries must be 0 (single attempt only)');
  assert.equal(TRUE_AI_CREDITS_PER_SCENE, 25, 'True AI paid credit cost must be 25 credits/scene');
  assert.equal(
    OWNER_QA_TRUE_AI_CAP_MESSAGE,
    'Daily Owner/QA True AI cap ($7.00) reached. Try again tomorrow or use standard Image+Motion scenes.'
  );

  const clip8s = estimateTrueAiClipUsd(8);
  assert.ok(clip8s > 0 && clip8s <= 2.5, `8s clip estimate should be realistic, got ${clip8s}`);

  // Under cap: $5.80 + $1.20 = $7.00 allowed
  const okEval = evaluateOwnerQaDailyTrueAiCap({ spentTodayUsd: 5.8, projectedCallUsd: 1.2 });
  assert.equal(okEval.allowed, true, 'Exact $7.00 projected total should be allowed');
  assert.equal(okEval.capUsd, 7.0);

  // Would exceed cap: $6.00 + $1.20 = $7.20 blocked
  const overEval = evaluateOwnerQaDailyTrueAiCap({ spentTodayUsd: 6.0, projectedCallUsd: 1.2 });
  assert.equal(overEval.allowed, false, 'Projected spend over $7.00 must be blocked');
  assert.equal(overEval.error, OWNER_QA_TRUE_AI_CAP_MESSAGE);

  // Already at cap: $7.00 + $0.01 blocked
  const atCapEval = evaluateOwnerQaDailyTrueAiCap({ spentTodayUsd: 7.0, projectedCallUsd: 0.01 });
  assert.equal(atCapEval.allowed, false, 'Spend already at $7.00 must be blocked');
  assert.equal(atCapEval.error, OWNER_QA_TRUE_AI_CAP_MESSAGE);

  // Caller cannot raise cap above $7.00
  const raisedCapAttempt = evaluateOwnerQaDailyTrueAiCap({
    spentTodayUsd: 6.5,
    projectedCallUsd: 1.0,
    capUsd: 50,
  });
  assert.equal(raisedCapAttempt.allowed, false, 'Cap must never exceed hard $7.00 ceiling');
  assert.equal(raisedCapAttempt.capUsd, 7.0);
}

function testZeroRetriesInGeminiClientAndAutopilot() {
  const geminiClientSrc = readFile('lib/geminiClient.ts');
  const fnStart = geminiClientSrc.indexOf('export async function generateSceneVideo');
  assert.ok(fnStart >= 0, 'generateSceneVideo must exist in lib/geminiClient.ts');
  const fnBody = geminiClientSrc.slice(fnStart);
  assert.ok(
    !fnBody.includes('Retrying without seed') && !fnBody.includes('Retrying at 720p'),
    'generateSceneVideo must not contain automatic retry catch branches'
  );
  assert.ok(
    fnBody.includes('maxRetries = 0') || fnBody.includes('TRUE_AI_MAX_RETRIES'),
    'generateSceneVideo should document/enforce zero retries'
  );

  const autopilotSrc = readFile('lib/autopilotRunner.ts');
  assert.ok(
    autopilotSrc.includes('const canRegenVideo = false;'),
    'Autopilot must disable True AI consistency-regen retries (canRegenVideo = false)'
  );
  assert.ok(
    autopilotSrc.includes('evaluateOwnerQaDailyTrueAiCap') &&
      autopilotSrc.includes('getOwnerQaDailyTrueAiSpendUsd'),
    'Autopilot must enforce the combined $7.00 daily Owner/QA True AI cap before calling generateSceneVideo'
  );
}

function testStrictPaidOnlyGateForRealUsers() {
  const guest = evaluateRealUserTrueAiGate({
    isOwner: false,
    isAuthenticated: false,
    hasVerifiedVideoPass: false,
    hasVerifiedPaidPlan: false,
    paidCreditsRemaining: 0,
  });
  assert.equal(guest.allowed, false);
  assert.equal(guest.httpStatus, 401);

  const freeUser = evaluateRealUserTrueAiGate({
    isOwner: false,
    isAuthenticated: true,
    hasVerifiedVideoPass: false,
    hasVerifiedPaidPlan: false,
    paidCreditsRemaining: 100,
  });
  assert.equal(freeUser.allowed, false);
  assert.equal(freeUser.httpStatus, 402);

  const lowCreditPaid = evaluateRealUserTrueAiGate({
    isOwner: false,
    isAuthenticated: true,
    hasVerifiedVideoPass: false,
    hasVerifiedPaidPlan: true,
    paidCreditsRemaining: 24,
  });
  assert.equal(lowCreditPaid.allowed, false);
  assert.equal(lowCreditPaid.httpStatus, 402);

  const okPaid = evaluateRealUserTrueAiGate({
    isOwner: false,
    isAuthenticated: true,
    hasVerifiedVideoPass: false,
    hasVerifiedPaidPlan: true,
    paidCreditsRemaining: 25,
  });
  assert.equal(okPaid.allowed, true);
  assert.equal(okPaid.httpStatus, 200);
  assert.equal(okPaid.entitlement, 'paid_credits');

  const okPass = evaluateRealUserTrueAiGate({
    isOwner: false,
    isAuthenticated: true,
    hasVerifiedVideoPass: true,
    hasVerifiedPaidPlan: false,
    paidCreditsRemaining: 0,
  });
  assert.equal(okPass.allowed, true);
  assert.equal(okPass.httpStatus, 200);
  assert.equal(okPass.entitlement, 'video_pass');

  const owner = evaluateRealUserTrueAiGate({
    isOwner: true,
    isAuthenticated: true,
    hasVerifiedVideoPass: false,
    hasVerifiedPaidPlan: false,
    paidCreditsRemaining: 0,
  });
  assert.equal(owner.allowed, true);
  assert.equal(owner.entitlement, 'owner');

  const serverSrc = readFile('server.ts');
  for (const routeLiteral of ["app.post('/api/generate/video'", "app.post('/api/transform/video'"]) {
    const start = serverSrc.indexOf(routeLiteral);
    assert.ok(start >= 0, `Route ${routeLiteral} must exist in server.ts`);
    const nextRoute = serverSrc.indexOf('\napp.', start + 20);
    const body = serverSrc.slice(start, nextRoute > start ? nextRoute : start + 5000);
    const capIdx = body.indexOf('evaluateOwnerQaDailyTrueAiCap');
    const gateIdx = body.indexOf('evaluateRealUserTrueAiGate');
    const veoIdx = body.indexOf('generateSceneVideo(');
    assert.ok(capIdx > 0, `${routeLiteral} must check evaluateOwnerQaDailyTrueAiCap`);
    assert.ok(gateIdx > 0, `${routeLiteral} must check evaluateRealUserTrueAiGate`);
    assert.ok(
      veoIdx > capIdx && veoIdx > gateIdx,
      `${routeLiteral} must run cap and paid gate BEFORE generateSceneVideo`
    );
  }
}

function testOwnerQaVsRealUserClassification() {
  const ctx = {
    ownerUids: new Set(['ownerFirebaseUid1234567890']),
    ownerNames: new Set(['abeelhafi83@gmail.com', 'abe elhafi']),
    verifiedRealUserUids: new Set(['realCustomerUid123456789012']),
  };

  // Historical owner raw Firebase UID must reclassify to owner_qa even with stale actorCategory='real_user'
  assert.equal(
    classifySpendActorCategory({
      userId: 'ownerFirebaseUid1234567890',
      userLabel: 'Abe Elhafi',
      actorCategory: 'real_user',
      ...ctx,
    }),
    'owner_qa'
  );
  // Historical owner display name match
  assert.equal(
    classifySpendActorCategory({
      userId: 'legacy_uid_01',
      userLabel: 'Abe Elhafi',
      ...ctx,
    }),
    'owner_qa'
  );
  // Guest / unverified / QA / test / cron / autopilot rows MUST classify into owner_qa (never Real Users)
  assert.equal(isOwnerOrQaUsageActor({ userId: 'owner', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'guest', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: '', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'cron', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'uid_123', email: 'abeelhafi83@gmail.com', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'uid_qa', userLabel: 'muse_qa_runner', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'test_user_9', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'uid_cron', automationSource: 'cron', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'uid_ap', source: 'autopilot', ...ctx }), true);
  assert.equal(isOwnerOrQaUsageActor({ userId: 'uid_vault', projectId: 'ap_daily_123', ...ctx }), true);

  // ONLY verified non-owner user accounts classify into real_user
  assert.equal(
    classifySpendActorCategory({
      userId: 'realCustomerUid123456789012',
      userLabel: 'creator@example.com',
      ...ctx,
    }),
    'real_user'
  );
}

function testTieredDailyGeminiSpendAlertsScopedStrictly() {
  assert.equal(DAILY_GEMINI_ALERT_THRESHOLDS.warningUsd, 5.0);
  assert.equal(DAILY_GEMINI_ALERT_THRESHOLDS.ownerQaCapUsd, 7.0);
  assert.equal(DAILY_GEMINI_ALERT_THRESHOLDS.criticalUsd, 10.0);

  // Below $5: no alerts
  const under = evaluateDailyGeminiSpendAlerts({
    totalDailyUsd: 4.99,
    ownerQaTrueAiDailyUsd: 4.99,
    ownerQaTotalDailyUsd: 4.99,
    realUsersTotalDailyUsd: 0,
  });
  assert.equal(under.level, 'none');
  assert.equal(under.activeTiers.length, 0);

  // Combined spend $8.50 driven by paid Real Users ($7.50) + Owner/QA standard images ($1.00),
  // with Owner/QA/Cron True AI = $0.00 -> MUST NOT trigger $7 Cap Reached!
  const realUserHeavy = evaluateDailyGeminiSpendAlerts({
    totalDailyUsd: 8.5,
    ownerQaTrueAiDailyUsd: 0,
    ownerQaTotalDailyUsd: 1.0,
    realUsersTotalDailyUsd: 7.5,
  });
  assert.equal(realUserHeavy.warningReached, true, '$5 combined warning should trigger');
  assert.equal(
    realUserHeavy.ownerQaCapReached,
    false,
    '$7 Cap Reached MUST NOT trigger from Real Users spend when Owner/QA/Cron Veo < $7'
  );
  assert.equal(realUserHeavy.criticalReached, false);
  assert.deepEqual(
    realUserHeavy.activeTiers.map((t) => t.tier),
    ['warning']
  );
  assert.ok(
    realUserHeavy.activeTiers[0].triggeredByBucket.includes('Real Users'),
    '$5 warning must clearly label triggering bucket'
  );

  // Owner/QA standard images = $8.00, Owner/QA/Cron True AI = $1.20 -> MUST NOT trigger $7 Cap!
  const ownerImagesOnly = evaluateDailyGeminiSpendAlerts({
    totalDailyUsd: 8.0,
    ownerQaTrueAiDailyUsd: 1.2,
    ownerQaTotalDailyUsd: 8.0,
    realUsersTotalDailyUsd: 0,
  });
  assert.equal(
    ownerImagesOnly.ownerQaCapReached,
    false,
    '$7 Cap Reached MUST NOT trigger from standard image renders when Owner/QA/Cron Veo < $7'
  );

  // Owner/QA/Cron True AI = $7.00 -> triggers BOTH $7 Cap Reached and $5 Warning
  const ownerVeoCap = evaluateDailyGeminiSpendAlerts({
    totalDailyUsd: 7.0,
    ownerQaTrueAiDailyUsd: 7.0,
    ownerQaTotalDailyUsd: 7.0,
    realUsersTotalDailyUsd: 0,
  });
  assert.equal(ownerVeoCap.level, 'cap_reached');
  assert.equal(ownerVeoCap.ownerQaCapReached, true);
  assert.equal(ownerVeoCap.warningReached, true);
  assert.deepEqual(
    ownerVeoCap.activeTiers.map((t) => t.tier),
    ['cap_reached', 'warning']
  );
  assert.ok(
    ownerVeoCap.activeTiers[0].triggeredByBucket.includes('Owner / QA / Cron True AI'),
    '$7 cap banner must explicitly label Owner / QA / Cron True AI bucket'
  );

  // $10.50 Critical driven by Real Users ($10.20) + Owner/QA ($0.30, Veo $0.00):
  // Triggers $10 Critical + $5 Warning, does NOT trigger $7 Owner/QA/Cron Cap!
  const criticalNoOwnerCap = evaluateDailyGeminiSpendAlerts({
    totalDailyUsd: 10.5,
    ownerQaTrueAiDailyUsd: 0,
    ownerQaTotalDailyUsd: 0.3,
    realUsersTotalDailyUsd: 10.2,
  });
  assert.equal(criticalNoOwnerCap.level, 'critical');
  assert.equal(criticalNoOwnerCap.criticalReached, true);
  assert.equal(criticalNoOwnerCap.ownerQaCapReached, false);
  assert.deepEqual(
    criticalNoOwnerCap.activeTiers.map((t) => t.tier),
    ['critical', 'warning']
  );
  assert.ok(
    criticalNoOwnerCap.activeTiers[0].triggeredByBucket.includes('Real Users'),
    '$10 critical banner must clearly label triggering bucket'
  );
}

function testHonestCostFormattingAndAllExportsRendering() {
  // Honest est. vs exact usageMetadata formatting
  assert.equal(formatHonestCostUsd(6.01, true), '$6.01 est.');
  assert.equal(formatHonestCostUsd(0.16, true), '$0.160 est.');
  assert.equal(formatHonestCostUsd(6.01, false), '$6.01');
  assert.equal(formatHonestCostUsd(0.16, false), '$0.160');
  assert.equal(formatHonestCostUsd(0, true), '$0.00');

  const dashboardSrc = readFile('src/components/OwnerActivityDashboard.tsx');
  assert.ok(
    dashboardSrc.includes('data-testid="owner-daily-gemini-spend-alerts"'),
    'OwnerActivityDashboard must render tiered daily Gemini spend alerts at top of dashboard'
  );
  assert.ok(
    dashboardSrc.includes('Bucket: {tierItem.triggeredByBucket}'),
    'OwnerActivityDashboard must display which bucket triggered each alert banner'
  );
  assert.ok(
    dashboardSrc.includes('classificationCtx={costClassificationCtx}'),
    'OwnerActivityDashboard must pass costClassificationCtx to OwnerCostsSection'
  );

  const costsSrc = readFile('src/components/OwnerCostsSection.tsx');
  assert.ok(
    !costsSrc.includes('analytics.exports.slice(0, 40)'),
    'OwnerCostsSection MUST NOT truncate exports to 40 rows (all 51+ exports must display)'
  );
  assert.ok(
    costsSrc.includes('analytics.exports.map((video)'),
    'OwnerCostsSection must render all rows in analytics.exports'
  );
  assert.ok(
    costsSrc.includes('formatHonestCostUsd'),
    'OwnerCostsSection must use formatHonestCostUsd for honest est. vs usageMetadata labeling'
  );
  assert.ok(
    costsSrc.includes('Owner / QA / Cron Spend') && costsSrc.includes('Real Users Spend'),
    'OwnerCostsSection must split metrics cleanly into Owner / QA / Cron Spend vs. Real Users Spend'
  );

  const trackerSrc = readFile('src/data/aiUsageTracker.ts');
  assert.ok(
    trackerSrc.includes("collection(db, 'exportedVideoCosts'), orderBy('createdAt', 'desc'), limit(500)"),
    'aiUsageTracker must query up to 500 exportedVideoCosts documents so all 51+ exports load cleanly'
  );
}

testConstantsAndDailyCap();
testZeroRetriesInGeminiClientAndAutopilot();
testStrictPaidOnlyGateForRealUsers();
testOwnerQaVsRealUserClassification();
testTieredDailyGeminiSpendAlertsScopedStrictly();
testHonestCostFormattingAndAllExportsRendering();

console.log('✅ All True AI Cost-Guard & Owner Dashboard Telemetry checks passed ($0 API cost).');
