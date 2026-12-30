/** Clean layout/end-card tests. Local only: no network, secrets, or paid renders. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const layout = await import('../lib/videoLayout.ts');
const renderer = await import('../lib/realVideoRenderer.ts');
const caption = await import('../src/utils/viralCaption.ts');

let passed = 0;
function check(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}
const read = (rel: string) => fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');

function jobWith(branding: any, position: 'top' | 'center' | 'bottom' = 'top'): any {
  return {
    jobId: 'layout_test',
    title: 'Layout Test',
    fps: 30,
    width: 1080,
    height: 1920,
    scenes: [
      {
        id: 's1',
        title: 'Scene',
        imageUrl: '',
        durationSec: 4,
        cameraMotion: 'slow-zoom-in',
      },
    ],
    audio: { musicVolume: 0.1 },
    captions: {
      enabled: true,
      captionsEnabled: true,
      style: 'purple-pill-karaoke',
      position,
      fontSize: 64,
      highlightColor: '#9333EA',
      words: [
        { word: 'HELLO', startSec: 1, endSec: 1.4 },
        { word: 'WORLD', startSec: 1.4, endSec: 1.9 },
      ],
    },
    branding,
  };
}

check('caption safe zone is center-lower on 1080x1920 and legacy positions normalize', () => {
  assert.equal(layout.CAPTION_SAFE_ZONE.width, 1080);
  assert.equal(layout.CAPTION_SAFE_ZONE.height, 1920);
  assert.equal(layout.CAPTION_SAFE_ZONE.assAlignment, 2);
  assert.equal(layout.CAPTION_SAFE_ZONE.marginLeft, 120);
  assert.equal(layout.CAPTION_SAFE_ZONE.marginRight, 170);
  assert.equal(layout.CAPTION_SAFE_ZONE.marginVertical, 500);
  assert.equal(layout.CAPTION_SAFE_ZONE.captionBottomY, 1420);
  assert.ok(layout.CAPTION_SAFE_ZONE.captionBottomY < layout.CAPTION_SAFE_ZONE.bottomUiTopY);
  for (const pos of ['top', 'center', 'bottom', undefined]) {
    assert.equal(layout.captionSafeZoneForPosition(pos as any), layout.CAPTION_SAFE_ZONE);
  }
});

check('end-card eligibility: free/promo only, paid/uncertain/already-applied clean', () => {
  assert.equal(layout.resolveEndCardContext({ freeTrialReserved: true }), 'free-trial');
  assert.equal(layout.resolveEndCardContext({ autopilotPromo: true }), 'autopilot-promo');
  assert.equal(layout.resolveEndCardContext({ paidSubscriber: true }), 'paid-clean');
  assert.equal(layout.resolveEndCardContext({}), 'none');
  assert.equal(layout.isAutopilotPromoHandle('@the1storyteller4you'), true);
  assert.equal(layout.isAutopilotPromoHandle('the1storyteller4you'), true);
  assert.equal(layout.isAutopilotPromoHandle('@someoneelse'), false);

  for (const context of ['free-trial', 'autopilot-promo'] as const) {
    const branding = layout.cleanBrandingForEndCardContext(context);
    assert.equal(branding.showWatermark, false);
    assert.equal(branding.watermarkText, '');
    assert.equal(layout.shouldAppendEndCard(branding), true);
    assert.equal(layout.outputDurationSec(44, branding), 46);
  }
  for (const context of ['paid-clean', 'none'] as const) {
    const branding = layout.cleanBrandingForEndCardContext(context);
    assert.equal(layout.shouldAppendEndCard(branding), false);
    assert.equal(layout.outputDurationSec(44, branding), 44);
  }
  assert.equal(layout.shouldAppendEndCard(undefined), false);
  assert.equal(
    layout.shouldAppendEndCard({
      showEndCard: true,
      endCardContext: 'free-trial',
      endCardApplied: true,
    }),
    false
  );
  assert.equal(
    layout.shouldAppendEndCard({
      showEndCard: false,
      endCardContext: 'autopilot-promo',
    }),
    false
  );
});

check('ASS has no top banner, safe-zone captions, exact end-card only when eligible', () => {
  const freeAss = renderer.buildAssSubtitles(
    jobWith(layout.cleanBrandingForEndCardContext('free-trial'), 'top')
  );
  assert.doesNotMatch(freeAss, /Download LoopReel App|Link in Bio|Style: Watermark/);
  assert.match(freeAss, /Style: Default,[^,]+,64,[^\n]*,2,120,170,500,1/);
  assert.ok(freeAss.includes(layout.END_CARD_LINE_1));
  assert.ok(freeAss.includes(layout.END_CARD_LINE_2));
  assert.match(freeAss, /Dialogue: 3,0:00:04\.00,0:00:06\.00,EndCardLine1/);
  assert.match(freeAss, /\\pos\(540,905\)/);
  assert.match(freeAss, /\\pos\(540,1015\)/);

  const paidAss = renderer.buildAssSubtitles(
    jobWith(layout.cleanBrandingForEndCardContext('paid-clean'), 'center')
  );
  assert.doesNotMatch(paidAss, /Download LoopReel App|Link in Bio|Style: Watermark/);
  assert.ok(!paidAss.includes(layout.END_CARD_LINE_1));
  assert.ok(!paidAss.includes(layout.END_CARD_LINE_2));
  assert.match(paidAss, /Style: Default,[^,]+,64,[^\n]*,2,120,170,500,1/);
});

check('server context is authoritative and promo is owner-channel only', () => {
  const server = read('server.ts');
  assert.match(server, /Client branding is never trusted/);
  assert.match(server, /resolveEndCardContext\(\{ freeTrialReserved: true \}\)/);
  assert.match(server, /paidSubscriber: getUserPurchaseSummary\(verified\.uid\)\.paidAccounts > 0/);
  assert.match(server, /actor\.userId === 'owner'/);
  assert.match(server, /isAutopilotPromoHandle\(channelName\)/);
  assert.match(server, /isAutopilotPromoHandle\(config\.handle\)/);
  assert.doesNotMatch(server, /FREE_TRIAL_WATERMARK_TEXT|Download LoopReel App/);

  const runner = read('lib/autopilotRunner.ts');
  assert.match(runner, /autopilotPromo: req\.autopilotPromoEndCard === true/);
  assert.match(runner, /cleanBrandingForEndCardContext\(endCardContext\)/);
  assert.match(runner, /const finalDurationSec = outputDurationSec/);
  assert.doesNotMatch(runner, /Download LoopReel App/);
});

check('Remotion/client render paths have no top badge and use safe zone/end card', () => {
  for (const rel of [
    'remotion/FacelessVideo.tsx',
    'remotion/CaptionLayer.tsx',
    'src/components/CaptionsEditor.tsx',
    'src/App.tsx',
    'src/components/RenderModal.tsx',
  ]) {
    assert.doesNotMatch(read(rel), /Download LoopReel App|Link in Bio/, rel);
  }
  assert.match(read('remotion/FacelessVideo.tsx'), /shouldAppendEndCard\(job\.branding\)/);
  assert.match(read('remotion/FacelessVideo.tsx'), /END_CARD_LINE_1/);
  assert.match(read('remotion/CaptionLayer.tsx'), /CAPTION_SAFE_ZONE\.marginVertical/);
  assert.match(read('src/components/CaptionsEditor.tsx'), /Center-lower safe zone/);
  assert.match(read('src/components/CaptionsEditor.tsx'), /Clean scenes — no top banner/);
});

check('queue/history caption pack receives truthful output duration', () => {
  const control = read('src/components/AutopilotDailyControlCenter.tsx');
  assert.equal((control.match(/durationSec: run\.duration_sec/g) || []).length, 2);
  assert.match(control, /duration_sec\?: number/);
  assert.match(read('lib/autopilotDailyStore.ts'), /duration_sec\?: number/);
  assert.match(read('server.ts'), /duration_sec: runResult\.durationSec/);

  const pack = caption.buildViralCaptionPack({
    title: 'A 3D animal rescue story',
    lane: 'animal-heroes',
    style: '3D Pixar animal story',
    hasVoiceover: true,
    hasCaptions: true,
    durationSec: 61.5,
  } as any);
  assert.doesNotMatch(JSON.stringify(pack), /60-second|60 second|in 60s/);
});

check('renderer metadata/duplicate guard and audio tail are present', () => {
  const src = read('lib/realVideoRenderer.ts');
  assert.match(src, /END_CARD_METADATA_MARKER/);
  assert.match(src, /jobAlreadyHasEndCard/);
  assert.match(src, /endCardApplied: true/);
  assert.match(src, /color=c=0x020617/);
  assert.match(src, /afade=t=out/);
  assert.match(src, /apad=whole_dur=/);
  assert.doesNotMatch(src, /Download LoopReel App|Link in Bio|Style: Watermark/);
});

console.log(`\nALL PASS (${passed}) clean-layout/endcard`);
