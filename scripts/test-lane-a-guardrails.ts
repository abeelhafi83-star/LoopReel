/**
 * Zero-cost unit tests for LoopReel Studio Lane A Autopilot schedule & guardrails.
 * Makes ZERO paid API calls (no Gemini/Veo/TTS/image network requests).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-lane-a-'));
process.env.AI_USAGE_EVENTS_STORE_PATH = path.join(tmpDir, 'ai-usage.json');
process.env.POSTING_STORE_PATH = path.join(tmpDir, 'posting.json');
process.env.AUTOPILOT_DAILY_STORE_PATH = path.join(tmpDir, 'autopilot-daily.json');

const policy = await import('../lib/laneAPolicy.ts');
const usage = await import('../lib/aiUsageLogger.ts');
const yt = await import('../lib/youtubeGuard.ts');
const presets = await import('../lib/viralSkitPresets.ts');

const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`ok - ${name}`);
};

test('1 Lane A weekly schedule: Tue & Fri = True AI Animation (~$6.01, single attempt, High-Stakes Unlikely Animal Bond)', () => {
  // Exact 2026 dates in America/New_York midday (16:00Z = 12:00 PM EDT)
  const week: Array<{ iso: string; day: string; expectTrueAnim: boolean }> = [
    { iso: '2026-04-20T16:00:00Z', day: 'Mon', expectTrueAnim: false },
    { iso: '2026-04-21T16:00:00Z', day: 'Tue', expectTrueAnim: true },
    { iso: '2026-04-22T16:00:00Z', day: 'Wed', expectTrueAnim: false },
    { iso: '2026-04-23T16:00:00Z', day: 'Thu', expectTrueAnim: false },
    { iso: '2026-04-24T16:00:00Z', day: 'Fri', expectTrueAnim: true },
    { iso: '2026-04-25T16:00:00Z', day: 'Sat', expectTrueAnim: false },
    { iso: '2026-04-26T16:00:00Z', day: 'Sun', expectTrueAnim: false },
  ];

  for (const row of week) {
    const plan = policy.resolveLaneADailyPlan({
      date: new Date(row.iso),
      timezone: 'America/New_York',
    });
    assert.equal(plan.weekday, row.day);
    assert.equal(plan.fullAnimatedVideo, row.expectTrueAnim);
    assert.equal(plan.maxAttemptsPerDay, 1);
    assert.equal(plan.allowAutoRetry, false);
    assert.equal(plan.autoPostAllowed, false);
    assert.equal(plan.approvalStatus, 'pending_owner_approval');
    assert.equal(plan.approvalLabel, 'Pending Owner Approval');
    assert.equal(plan.visualStyle, '3D Pixar');

    if (row.expectTrueAnim) {
      assert.equal(plan.mode, 'true_animation');
      assert.equal(plan.targetCostUsd, 6.01);
      assert.equal(plan.maxTrueAnimationVideoSeconds, 40);
      assert.equal(plan.blueprintId, 'high-stakes-unlikely-animal-bond-3d-pixar');
      assert.match(plan.blueprintLabel, /High-Stakes Unlikely Animal Bond/i);
    } else {
      assert.equal(plan.mode, 'image_motion');
      assert.equal(plan.targetCostUsd, 0.16);
      assert.equal(plan.veoClipsAllowed, 0);
      assert.equal(plan.maxTrueAnimationVideoSeconds, 0);
    }
  }
});

test('2 High-Stakes Unlikely Animal Bond presets match 3D Pixar True Story (~$6.01 / 40s)', () => {
  assert.ok(policy.HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS.length >= 5);
  for (const tpl of policy.HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS) {
    assert.equal(tpl.artStyleId, '3d-pixar');
    assert.equal(tpl.category, 'animal-hero');
    assert.equal(tpl.isTrueAiVideo, true);
    const totalSec = tpl.scenes.reduce((s, sc) => s + sc.durationSec, 0);
    assert.equal(totalSec, 40, `Expected 40s (~$6.01) for ${tpl.title}, got ${totalSec}s`);
  }

  // Image-Motion days enforce strictly 0 True AI / Veo clips
  const stripped = policy.enforceZeroVeoImageMotionTemplate(
    policy.HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS[0]
  );
  assert.equal(stripped.isTrueAiVideo, false);
  assert.equal(stripped.scenes.some((s) => s.isTrueAiVideo || s.mediaType === 'video'), false);
  assert.ok(presets.TRUE_ANIMAL_HERO_PRESETS.every((p) => p.isTrueAiVideo === false));
});

test('3 Hard daily automated Gemini spend cap MAX_DAILY_CRON_GEMINI_USD = $7.00 blocks $12+/$18+ spikes', () => {
  assert.equal(policy.MAX_DAILY_CRON_GEMINI_USD, 7.0);

  // Fresh day ($0 spent): Tue/Fri $6.01 run is allowed ($6.01 <= $7.00)
  const firstTue = policy.evaluateDailyCronSpendCap({
    spentTodayUsd: 0,
    projectedRunUsd: 6.01,
  });
  assert.equal(firstTue.allowed, true);
  assert.equal(firstTue.capUsd, 7.0);

  // Second attempt after $6.01 already spent: BLOCKED ($12.02 > $7.00)
  const secondTue = policy.evaluateDailyCronSpendCap({
    spentTodayUsd: 6.01,
    projectedRunUsd: 6.01,
  });
  assert.equal(secondTue.allowed, false);
  assert.match(secondTue.reason || '', /MAX_DAILY_CRON_GEMINI_USD/);

  // Mid-run failure that spent $4.50 already: second Tue attempt BLOCKED ($10.51 > $7.00)
  const retryAfterPartialFail = policy.evaluateDailyCronSpendCap({
    spentTodayUsd: 4.5,
    projectedRunUsd: 6.01,
  });
  assert.equal(retryAfterPartialFail.allowed, false);

  // At $7.00 exact spend: even a $0.16 image-motion run is BLOCKED
  const atCap = policy.evaluateDailyCronSpendCap({
    spentTodayUsd: 7.0,
    projectedRunUsd: 0.16,
  });
  assert.equal(atCap.allowed, false);

  // Env override can NEVER raise cap above $7.00
  assert.equal(policy.resolveDailyCronGeminiCapUsd({ MAX_DAILY_CRON_GEMINI_USD: '25' }), 7.0);
  assert.equal(policy.resolveDailyCronGeminiCapUsd({ MAX_DAILY_CRON_GEMINI_USD: '5.50' }), 5.5);
});

test('4 Automated daily spend logger tallies cron/scheduled Gemini usage separately from manual runs', () => {
  // Record a manual studio event ($6.00) — must NOT consume cron budget
  usage.recordServerAiUsageEvent({
    featureType: 'true_animation',
    model: 'gemini-omni-1.2-flash',
    usage: { videoSeconds: 40 },
    estimated: false,
    userId: 'owner',
    projectId: 'studio_manual_1',
    automationSource: 'manual',
  });
  assert.equal(usage.getAutomatedDailyGeminiSpendUsd({ timezone: 'America/New_York' }).spentTodayUsd, 0);

  // Record a scheduled/cron True AI Animation clip ($6.00) — MUST count toward cron cap
  usage.recordServerAiUsageEvent({
    featureType: 'true_animation',
    model: 'gemini-omni-1.2-flash',
    usage: { videoSeconds: 40 },
    estimated: false,
    userId: 'owner',
    projectId: 'ap_cron_tue_1',
    automationSource: 'scheduled',
  });
  const cronSpend = usage.getAutomatedDailyGeminiSpendUsd({ timezone: 'America/New_York' });
  assert.equal(cronSpend.spentTodayUsd, 6.0);
  assert.equal(
    policy.evaluateDailyCronSpendCap({
      spentTodayUsd: cronSpend.spentTodayUsd,
      projectedRunUsd: 6.01,
    }).allowed,
    false
  );
});

test('5 Caption CTA uses updated free-trial copy and removes legacy VIP link', () => {
  const expectedCta = 'Made with LoopReel — try 1 video free at tryloopreel.com';
  assert.equal(policy.AUTOPILOT_CAPTION_CTA, expectedCta);

  const share = policy.buildAutopilotShareCaption({
    title: 'Owen & Mzee: Tsunami Survivors',
    hookLine: 'Did you know a baby hippo adopted a 130-year-old tortoise?',
    hashtags: '#TrueAnimalStory #3DPixar #Shorts',
  });
  assert.ok(share.includes(expectedCta));
  assert.equal(/join vip/i.test(share), false);

  const ytMeta = yt.buildYouTubeShortMetadata({
    title: 'Owen & Mzee: Tsunami Survivors',
    description: 'Heartwarming true story\n\n🎬 Created with LoopReel Studio\n👉 Create your own or join VIP: https://tryloopreel.com',
  });
  assert.ok(ytMeta.description.includes(expectedCta));
  assert.equal(/join vip/i.test(ytMeta.description), false);
});

test('6 Zero Auto-Posting, single-attempt lock & $7/day cap wired across server.ts, autopilotRunner.ts, and autopilotScheduler.ts', () => {
  const srv = read('server.ts');
  const runner = read('lib/autopilotRunner.ts');
  const sched = read('lib/autopilotScheduler.ts');

  // Zero Auto-Posting in all 3 execution paths
  assert.match(srv, /const shouldWebhookPublish = false;/);
  assert.match(runner, /const effectiveAutoPublish = isAutomatedTrigger \? false : Boolean\(req\.autoPublish\);/);
  assert.match(sched, /autoPublish: false,/);

  // Strict single-attempt cap (no lock release / no 30m retry on Tue/Fri True Animation or spend cap)
  assert.match(srv, /const keepDailyLock =\s*!isManualTrigger && \(effectiveFullAnimatedVideo \|\| isSpendCapErr\);/);
  assert.match(sched, /const blockSameDayRetry = useTrueAnimation \|\| isSpendCapBlocked \|\| !laneAPlan\.allowAutoRetry;/);

  // Spend cap enforced before Gemini calls
  assert.match(srv, /evaluateDailyCronSpendCap/);
  assert.match(runner, /throw new DailyCronSpendCapError\(spendCheck\)/);
  assert.match(sched, /evaluateDailyCronSpendCap/);

  // Legacy VIP link removed from lib/youtubeGuard.ts
  assert.equal(/join VIP/i.test(read('lib/youtubeGuard.ts')), false);
});

console.log(`ALL LANE A GUARDRAILS PASS (${passed})`);
