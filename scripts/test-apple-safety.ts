/** Apple flag + safety fixes tests. Local only, no network/secrets/renders. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

for (const key of ['STORAGE_BUCKET','STORAGE_ACCESS_KEY_ID','STORAGE_SECRET_ACCESS_KEY','S3_BUCKET','AWS_S3_BUCKET']) delete process.env[key];

const { normalizeAuthIdentity, isAppleRelayEmail, shouldUseRedirectForOAuth } = await import('../src/data/authIdentity.ts');
const { parseBooleanFlag, ENABLE_APPLE_SIGNIN } = await import('../src/data/featureFlags.ts');
const laneB = await import('../lib/laneBPreflight.ts');
const gate = await import('../lib/mediaGate.ts');
const shared = await import('../lib/sharedMediaStore.ts');
const relink = await import('../lib/r2Relink.ts');
const catalog = await import('../src/utils/apexRunCatalog.ts');

let passed = 0;
function check(name: string, fn: () => void | Promise<void>) {
  return Promise.resolve().then(fn).then(() => { passed += 1; console.log(`ok - ${name}`); });
}
const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

await check('Apple flag default false; only true/1 enable', () => {
  assert.equal(ENABLE_APPLE_SIGNIN, false);
  assert.equal(parseBooleanFlag(undefined), false);
  assert.equal(parseBooleanFlag('false'), false);
  assert.equal(parseBooleanFlag('true'), true);
  assert.equal(parseBooleanFlag('1'), true);
  assert.match(read('.env.example'), /ENABLE_APPLE_SIGNIN=false/);
  assert.match(read('.env.example'), /VITE_ENABLE_APPLE_SIGNIN=false/);
});

await check('Apple provider/button code exists but UI hidden when flag false', () => {
  const firebase = read('src/firebase.ts');
  assert.match(firebase, /new OAuthProvider\('apple\.com'\)/);
  assert.match(firebase, /addScope\('email'\)/);
  assert.match(firebase, /addScope\('name'\)/);
  assert.match(firebase, /signInWithAppleRedirect/);
  assert.match(firebase, /getOAuthRedirectSignInResult/);
  assert.match(firebase, /account-exists-with-different-credential/);
  const guest = read('src/components/GuestUnlockCard.tsx');
  assert.ok(guest.indexOf('guest-unlock-google-btn') < guest.indexOf('guest-unlock-apple-btn'));
  assert.match(guest, /ENABLE_APPLE_SIGNIN && onApple/);
  assert.match(guest, /Continue with Apple/);
  const modal = read('src/components/SignInModal.tsx');
  assert.ok(modal.indexOf('sign-in-google-btn') < modal.indexOf('sign-in-apple-btn'));
  assert.match(modal, /ENABLE_APPLE_SIGNIN &&/);
  assert.match(modal, /bg-black/);
  const app = read('src/App.tsx');
  assert.match(app, /method\.method === 'apple' && !ENABLE_APPLE_SIGNIN/);
  assert.match(app, /saveGuestUnlockSnapshot/);
});

await check('Hide My Email relay + missing email identity is uid-primary', () => {
  const relay = normalizeAuthIdentity({
    uid: 'apple_uid_1',
    email: 'abc123@privaterelay.appleid.com',
    displayName: null,
    providerData: [{ providerId: 'apple.com', email: 'abc123@privaterelay.appleid.com' }],
  });
  assert.equal(relay.uid, 'apple_uid_1');
  assert.equal(relay.isAppleRelayEmail, true);
  assert.equal(relay.hasUsableEmail, true);
  assert.equal(relay.displayName, 'Creator');
  assert.equal(isAppleRelayEmail(relay.email), true);
  const noEmail = normalizeAuthIdentity({ uid: 'apple_uid_2', email: null, providerData: [{ providerId: 'apple.com' }] });
  assert.equal(noEmail.email, '');
  assert.equal(noEmail.displayName, 'Creator');
  assert.equal(shouldUseRedirectForOAuth('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Instagram'), true);
  assert.equal(shouldUseRedirectForOAuth('Mozilla/5.0 (Windows NT 10.0) Chrome'), false);
  assert.match(read('firestore.rules'), /data\.email\.size\(\) == 0/);
  assert.match(read('server.ts'), /client_reference_id', verified\.uid/);
});

await check('Lane B hard preflight caps scenes/seconds/USD, owner no bypass in code path', () => {
  const ok = laneB.evaluateLaneBPreflight([{ durationSec: 5 }, { durationSec: 5 }]);
  assert.equal(ok.ok, true);
  assert.equal(ok.totalSeconds, 12);
  assert.equal(ok.estimatedUsd, 1.8);
  assert.equal(laneB.evaluateLaneBPreflight([{ durationSec: 5 }, { durationSec: 5 }, { durationSec: 5 }]).ok, false);
  assert.equal(laneB.evaluateLaneBPreflight([{ durationSec: 8 }, { durationSec: 8 }]).ok, false);
  assert.equal(laneB.evaluateLaneBPreflight([{ durationSec: 5 }, { durationSec: 5 }], { estimatedUsdOverride: 2.26 }).ok, false);
  assert.throws(() => laneB.assertLaneBPreflight([{ durationSec: 10 }, { durationSec: 10 }]), /maxTotalSeconds=12/);
  assert.match(read('lib/autopilotRunner.ts'), /assertLaneBPreflight\(job\.scenes\)/);
  assert.match(read('server.ts'), /evaluateLaneBPreflight\(selectedTemplate\.scenes\)/);
});

await check('Ready gate requires permanent HTTPS + size + HEAD + persisted', () => {
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://cdn.example.com/renders/a.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: true }).ready, true);
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: '', sizeBytes: 10, publicHeadStatus: 200, persisted: true }).status, 'missing_media');
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://tmpfiles.org/a.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: true }).ready, false);
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://cdn.example.com/a.mp4', sizeBytes: 0, publicHeadStatus: 200, persisted: true }).ready, false);
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://cdn.example.com/a.mp4', sizeBytes: 10, persisted: true }).ready, false);
  assert.equal(gate.evaluateReadyMediaGate({ mp4Url: 'https://cdn.example.com/a.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: false }).ready, false);
  assert.equal(gate.evaluateReadyMediaGate({ uploadFailed: true }).status, 'upload_failed');
  assert.equal(gate.isReadyQueueRecord({ status: 'missing_media', mp4Url: 'https://cdn.example.com/a.mp4', sizeBytes: 10, publicHeadStatus: 200, persisted: true }), false);
});

await check('Catalog synthesis: export cost without media is missing_media, not Ready/manual', () => {
  const merged = catalog.mergeAutopilotAndApexVideos({
    exportedVideos: [{
      id: 'exp1', projectId: 'dog1', title: 'The Dog Who Ran 100 Miles for Love',
      videoType: 'true_animation', durationSec: 40, userId: 'owner', source: 'autopilot',
      totalCostUsd: 6.013, scriptCostUsd: 0, imageCostUsd: 0, videoCostUsd: 6,
      voiceoverCostUsd: 0, musicCostUsd: 0, captionsCostUsd: 0, otherCostUsd: 0,
      eventCount: 1, hasEstimated: true, createdAtMs: Date.parse('2026-12-25T19:24:00-05:00'),
    } as any],
  });
  assert.equal(merged[0].status, 'missing_media');
  assert.equal(merged[0].trigger, 'unknown');
  assert.equal(merged[0].credits_used, 0);
  assert.equal(merged[0].totalCostUsd, 6.013);
});

await check('R2 list XML parse + relink match exact/time-size/ambiguous', () => {
  const xml = `<ListBucketResult><IsTruncated>false</IsTruncated>
    <Contents><Key>renders/lr_my3aagbq_my3ab6gl.mp4</Key><Size>12345</Size><LastModified>2026-12-25T20:00:00.000Z</LastModified><ETag>"abc"</ETag></Contents>
    <Contents><Key>renders/dog_render_1.mp4</Key><Size>31730000</Size><LastModified>2026-12-26T00:24:47.000Z</LastModified></Contents>
    <Contents><Key>renders/cover.jpg</Key><Size>10</Size></Contents></ListBucketResult>`;
  const parsed = shared.parseR2ListObjectsXml(xml);
  assert.equal(parsed.objects.length, 2);
  assert.equal(parsed.objects[0].renderId, 'lr_my3aagbq_my3ab6gl');
  const exact = relink.matchRelinkCandidates(
    [{ id: 'x', title: 'Other', retryUploadFilename: 'lr_my3aagbq_my3ab6gl.mp4' }],
    parsed.objects
  );
  assert.equal(exact.matches[0].reason, 'exact_id');
  const dog = relink.matchRelinkCandidates(
    [{ id: 'dog1', title: 'The Dog Who Ran 100 Miles for Love', createdAtIso: '2026-12-26T00:24:00.000Z', sizeBytes: 31730000 }],
    parsed.objects
  );
  assert.equal(dog.matches[0].object.renderId, 'dog_render_1');
  assert.equal(dog.matches[0].reason, 'time_size');
  const ambiguous = relink.matchRelinkCandidates(
    [{ id: 'a', title: 'Ambiguous', createdAtIso: '2026-12-26T00:24:00.000Z' }],
    [
      { renderId: 'one', objectKey: 'renders/one.mp4', filename: 'one.mp4', sizeBytes: 10, lastModifiedIso: '2026-12-26T00:24:10.000Z' },
      { renderId: 'two', objectKey: 'renders/two.mp4', filename: 'two.mp4', sizeBytes: 10, lastModifiedIso: '2026-12-26T00:24:20.000Z' },
    ]
  );
  assert.equal(ambiguous.matches.length, 0);
  assert.deepEqual(ambiguous.ambiguousCandidateIds, ['a']);
  // Idempotent matching: same input yields same one-to-one match, no duplicates.
  const again = relink.matchRelinkCandidates(
    [{ id: 'x', title: 'Other', retryUploadFilename: 'lr_my3aagbq_my3ab6gl.mp4' }],
    parsed.objects
  );
  assert.equal(again.matches.length, 1);
});

await check('R2 list signed request + HEAD fail/success without public URL in report fields', async () => {
  const env = {
    STORAGE_BUCKET: 'loopreel-media',
    STORAGE_ENDPOINT: 'https://example.r2.cloudflarestorage.com',
    STORAGE_REGION: 'auto',
    STORAGE_ACCESS_KEY_ID: 'test-access-key',
    STORAGE_SECRET_ACCESS_KEY: 'test-secret-key',
    STORAGE_PUBLIC_BASE_URL: 'https://media.example.com',
  };
  const listed = await shared.listR2RenderObjects({
    env,
    fetchImpl: async (url: any, init: any) => {
      assert.match(String(url), /list-type=2/);
      assert.match(String(url), /prefix=renders%2F/);
      assert.ok(init.headers.Authorization.startsWith('AWS4-HMAC-SHA256'));
      return new Response('<ListBucketResult><IsTruncated>false</IsTruncated><Contents><Key>renders/abc123.mp4</Key><Size>999</Size><LastModified>2026-12-25T00:00:00.000Z</LastModified></Contents></ListBucketResult>', { status: 200 });
    },
  });
  assert.equal(listed.objects[0].renderId, 'abc123');
  assert.ok(!JSON.stringify(listed).includes('media.example.com'));

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response(null, { status: 404, headers: { 'content-length': '0' } });
    assert.equal(await shared.checkDeterministicR2Object('missing123', env), null);
    globalThis.fetch = async () => new Response(null, { status: 200, headers: { 'content-length': '31730000', 'content-type': 'video/mp4' } });
    const head = await shared.checkDeterministicR2Object('dog_render_1', env);
    assert.equal(head?.sizeBytes, 31730000);
    assert.equal(head?.verifiedVia, 'public_head');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

console.log(`ALL PASS (${passed})`);
