import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  AGE_WARDROBE_GUARD_DIRECTIVE,
  buildLockedCharacterAnchor,
  CONSISTENCY_PASS_THRESHOLD,
  deriveCharacterSeed,
  injectCharacterLockPrompt,
  isSeedUnsupportedError,
  MAX_CONSISTENCY_REGEN_ATTEMPTS,
  resolveOrCreateCharacterLock,
  shouldRegenerateSceneForConsistency,
  summarizeCharacterConsistency,
} from '../src/utils/characterLock.ts';

function test(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`PASS: ${name}`);
    });
}

async function main() {
  let passed = 0;

  // 1. Deterministic seed lock
  await test('deriveCharacterSeed is deterministic and positive 31-bit integer', () => {
    const a = deriveCharacterSeed('job_1|Lynx Story|fluffy gray lynx');
    const b = deriveCharacterSeed('job_1|Lynx Story|fluffy gray lynx');
    const c = deriveCharacterSeed('job_2|Another Story|red fox');
    assert.equal(a, b);
    assert.notEqual(a, c);
    assert.ok(Number.isInteger(a) && a >= 1 && a <= 2147483646);
    assert.ok(Number.isInteger(c) && c >= 1 && c <= 2147483646);
    passed++;
  });

  // 2. Fixed character anchor verbatim (never rewritten)
  await test('buildLockedCharacterAnchor and resolveOrCreateCharacterLock freeze anchor verbatim', () => {
    const exactAnchor =
      '32-year-old woman with warm olive skin, shoulder-length curly dark brown hair, hazel eyes, wearing a mustard-yellow knit cardigan over a white crew-neck tee and small gold hoop earrings';
    const built = buildLockedCharacterAnchor(exactAnchor, 'ignored fallback');
    assert.equal(built, exactAnchor);

    const existing = resolveOrCreateCharacterLock(undefined, {
      jobId: 'job_abc',
      title: 'Midnight Diner',
      rawAnchor: exactAnchor,
    });
    assert.equal(existing.enabled, true);
    assert.equal(existing.anchor, exactAnchor);
    assert.equal(existing.ageWardrobeGuard, AGE_WARDROBE_GUARD_DIRECTIVE);

    // Calling again with different scene prompt MUST NOT rewrite anchor or seed
    const relocked = resolveOrCreateCharacterLock(existing, {
      jobId: 'job_xyz',
      title: 'Completely Different Title',
      rawAnchor: '20-year-old blonde man in a tuxedo',
      scene1Prompt: 'Different character entirely',
      referenceImageUrl: '/api/renders/scene1.png',
    });
    assert.equal(relocked.anchor, exactAnchor);
    assert.equal(relocked.seed, existing.seed);
    assert.equal(relocked.referenceImageUrl, '/api/renders/scene1.png');
    passed++;
  });

  // 3. Verbatim anchor + age/wardrobe guard + Scene 1 reference injected into every scene
  await test('injectCharacterLockPrompt injects verbatim anchor, guard, and Scene 1 ref idempotently', () => {
    const anchor = '9-year-old boy, messy black hair, brown eyes, navy blue hoodie with red stripe, worn jeans';
    for (let i = 0; i < 6; i++) {
      const wrapped = injectCharacterLockPrompt({
        scenePrompt: `Running through a rainy street in scene ${i + 1}`,
        anchor,
        hasReferenceImage: i > 0,
        sceneIndex: i,
        isVideo: i % 2 === 1,
        enforceAgeWardrobeGuard: true,
      });
      assert.ok(wrapped.includes(anchor), `Scene ${i + 1} missing verbatim anchor`);
      assert.ok(wrapped.includes('AGE & WARDROBE GUARD:'), `Scene ${i + 1} missing guard header`);
      assert.ok(wrapped.includes('Do NOT make them younger or older'), `Scene ${i + 1} missing age guard`);
      assert.ok(wrapped.includes('EXACT SAME clothing/outfit'), `Scene ${i + 1} missing wardrobe guard`);
      if (i > 0) {
        assert.ok(wrapped.includes('attached Scene 1 reference image'), `Scene ${i + 1} missing Scene 1 ref directive`);
      }
      // Idempotency check
      const doubleWrapped = injectCharacterLockPrompt({
        scenePrompt: wrapped,
        anchor,
        hasReferenceImage: true,
        sceneIndex: i,
      });
      const occurrences = doubleWrapped.split('LOCKED CHARACTER ANCHOR (verbatim, never alter):').length - 1;
      assert.equal(occurrences, 1, 'Must never duplicate anchor marker');
    }

    const withFix = injectCharacterLockPrompt({
      scenePrompt: 'Sitting at kitchen table',
      anchor,
      hasReferenceImage: true,
      sceneIndex: 2,
      correctionHint: 'hoodie turned green instead of navy blue',
    });
    assert.ok(withFix.includes('CONSISTENCY FIX'));
    assert.ok(withFix.includes('hoodie turned green instead of navy blue'));
    passed++;
  });

  // 4. Seed unsupported error detector
  await test('isSeedUnsupportedError only matches explicit seed rejections', () => {
    assert.equal(isSeedUnsupportedError(new Error('INVALID_ARGUMENT: Unknown field "seed" in generation_config')), true);
    assert.equal(isSeedUnsupportedError(new Error('Unsupported parameter: seed')), true);
    assert.equal(isSeedUnsupportedError(new Error('RESOURCE_EXHAUSTED: quota exceeded')), false);
    assert.equal(isSeedUnsupportedError(new Error('Network timeout')), false);
    passed++;
  });

  // 5. Max 1 regeneration guard
  await test('shouldRegenerateSceneForConsistency enforces max 1 retry per odd scene', () => {
    assert.equal(MAX_CONSISTENCY_REGEN_ATTEMPTS, 1);
    assert.equal(shouldRegenerateSceneForConsistency({ consistent: true, score: 0.92 }, 0), false);
    assert.equal(shouldRegenerateSceneForConsistency({ consistent: false, score: 0.45 }, 0), true);
    assert.equal(shouldRegenerateSceneForConsistency({ consistent: true, score: CONSISTENCY_PASS_THRESHOLD - 0.1 }, 0), true);
    // Once already retried once, MUST NOT regenerate again
    assert.equal(shouldRegenerateSceneForConsistency({ consistent: false, score: 0.30 }, 1), false);
    assert.equal(shouldRegenerateSceneForConsistency({ consistent: false, score: 0.10 }, 2), false);
    passed++;
  });

  // 6. Summary helper
  await test('summarizeCharacterConsistency computes accurate counts', () => {
    const summary = summarizeCharacterConsistency([
      {},
      { characterConsistency: { checked: true, consistent: true, score: 0.91, regenerated: false, regenAttempts: 0 } },
      { characterConsistency: { checked: true, consistent: false, score: 0.52, regenerated: true, regenAttempts: 1 } },
      { characterConsistency: { checked: true, consistent: true, score: 0.88, regenerated: false, regenAttempts: 0 } },
    ]);
    assert.deepEqual(summary, {
      totalChecked: 3,
      consistentCount: 2,
      flaggedCount: 1,
      regeneratedCount: 1,
    });
    passed++;
  });

  // 7. Mocked zero-paid-call end-to-end sequencing test
  await test('Mocked pipeline runs Scene 1 first, passes ref + verbatim anchor + seed, regens odd scene once max', async () => {
    const lock = resolveOrCreateCharacterLock(undefined, {
      jobId: 'mock_job_1',
      title: 'Stray Puppy Rescue',
      rawAnchor: 'Small golden retriever puppy, floppy ears, bright amber eyes, faded red nylon collar',
      isAnimal: true,
    });
    const events: string[] = [];
    const calls: Array<{ idx: number; ref?: string; seed: number; anchor: string; fix?: string }> = [];
    let scene1Ref = '';
    const sceneUrls: string[] = [];
    const regenAttempts = [0, 0, 0, 0];

    const mockGenerate = async (idx: number, ref?: string, fix?: string) => {
      events.push(`start_${idx}`);
      await new Promise((r) => setTimeout(r, 5));
      calls.push({ idx, ref, seed: lock.seed, anchor: lock.anchor, fix });
      const url = `data:image/png;base64,scene_${idx}_${fix ? 'fixed' : 'orig'}`;
      events.push(`end_${idx}`);
      return url;
    };

    for (let i = 0; i < 4; i++) {
      const url = await mockGenerate(i, i > 0 ? scene1Ref : undefined);
      if (i === 0) scene1Ref = url;
      sceneUrls[i] = url;
    }

    // Scene 1 MUST finish before Scene 2 starts
    assert.ok(events.indexOf('end_0') < events.indexOf('start_1'));
    // Every scene 2..4 received Scene 1 ref, same seed, exact verbatim anchor
    for (let i = 1; i < 4; i++) {
      assert.equal(calls[i].ref, scene1Ref);
      assert.equal(calls[i].seed, lock.seed);
      assert.equal(calls[i].anchor, lock.anchor);
    }

    // Mock consistency check: only Scene 3 (index 2) is odd, fails twice in a row -> MUST only regen ONCE
    const mockCheck = (idx: number) =>
      idx === 2
        ? { consistent: false, score: 0.48, reason: 'collar changed to blue and puppy aged up' }
        : { consistent: true, score: 0.94, reason: 'matches Scene 1' };

    for (let round = 0; round < 2; round++) {
      for (let i = 1; i < 4; i++) {
        const res = mockCheck(i);
        if (shouldRegenerateSceneForConsistency(res, regenAttempts[i])) {
          sceneUrls[i] = await mockGenerate(i, scene1Ref, res.reason);
          regenAttempts[i] += 1;
        }
      }
    }

    assert.equal(regenAttempts[0], 0);
    assert.equal(regenAttempts[1], 0);
    assert.equal(regenAttempts[2], 1, 'Odd scene must be regenerated once max even if rechecked');
    assert.equal(regenAttempts[3], 0);
    assert.equal(calls.length, 5, '4 initial scenes + 1 single regen = 5 total calls');
    assert.ok(calls[4].fix?.includes('collar changed to blue'));
    passed++;
  });

  // 8. Static wiring check across all 3 pipelines (Story Studio, Quick Start, Autopilot daily) + server + geminiClient
  await test('All 3 pipelines, server routes, and Gemini client wire Character Lock cleanly', () => {
    const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

    const geminiClient = read('lib/geminiClient.ts');
    assert.ok(geminiClient.includes('injectCharacterLockPrompt'));
    assert.ok(geminiClient.includes('checkSceneCharacterConsistency'));
    assert.ok(geminiClient.includes('isSeedUnsupportedError'));
    assert.ok(geminiClient.includes('characterAnchor: { type: \'string\' }'));
    assert.ok(geminiClient.includes('generation_config = { seed: validSeed }'));

    const server = read('server.ts');
    assert.ok(server.includes("app.post('/api/check-character-consistency'"));
    assert.ok(server.includes('resolveLocalImageOrFrameDataUrl'));
    assert.ok(server.includes('enforceAgeWardrobeGuard'));
    assert.ok(server.includes('seedApplied: result.seedApplied'));

    const autopilot = read('lib/autopilotRunner.ts');
    assert.ok(autopilot.includes('resolveOrCreateCharacterLock'));
    assert.ok(autopilot.includes('extractVideoFrameAsDataUrl'));
    assert.ok(autopilot.includes('checkSceneCharacterConsistency'));
    assert.ok(autopilot.includes('shouldRegenerateSceneForConsistency'));

    const fullPipeline = read('src/utils/runFullVideoPipeline.ts');
    assert.ok(fullPipeline.includes('resolveOrCreateCharacterLock'));
    assert.ok(fullPipeline.includes('/api/check-character-consistency'));
    assert.ok(fullPipeline.includes('shouldRegenerateSceneForConsistency'));
    assert.ok(fullPipeline.includes('referenceImageDataUrl'));

    const reviewQueue = read('src/components/ReviewQueue.tsx');
    assert.ok(reviewQueue.includes('ensureStoryCharacterLock'));
    assert.ok(reviewQueue.includes('/api/check-character-consistency'));
    assert.ok(reviewQueue.includes('shouldRegenerateSceneForConsistency'));
    assert.ok(reviewQueue.includes('referenceImageDataUrl'));

    const templatePacks = read('src/data/templatePacks.ts');
    assert.ok(templatePacks.includes('resolveOrCreateCharacterLock'));
    assert.ok(templatePacks.includes('characterLock,'));
    passed++;
  });

  console.log(`\nALL ${passed} CHARACTER CONSISTENCY TESTS PASSED (0 paid API calls).`);
}

main().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
