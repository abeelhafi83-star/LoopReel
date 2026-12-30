import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  APEX_CINEMA_PRESETS,
  TRUE_ANIMAL_HERO_PRESETS,
  VIRAL_SKIT_TEMPLATES,
} from '../lib/viralSkitPresets';

const root = process.cwd();
const vaultThumbSrc = fs.readFileSync(path.join(root, 'src/data/vaultThumbnails.ts'), 'utf8');
const vaultCompSrc = fs.readFileSync(path.join(root, 'src/components/ViralStoryVault.tsx'), 'utf8');
const reviewQueueSrc = fs.readFileSync(path.join(root, 'src/components/ReviewQueue.tsx'), 'utf8');
const audioSettingsSrc = fs.readFileSync(path.join(root, 'src/components/AudioSettings.tsx'), 'utf8');
const captionsEditorSrc = fs.readFileSync(path.join(root, 'src/components/CaptionsEditor.tsx'), 'utf8');
const stripSrc = fs.readFileSync(path.join(root, 'src/components/LiveReelPreviewStrip.tsx'), 'utf8');
const appSrc = fs.readFileSync(path.join(root, 'src/App.tsx'), 'utf8');

const results: string[] = [];
const check = (name: string, fn: () => void) => {
  fn();
  results.push(`PASS: ${name}`);
};

// 1. Every preset across Animal Heroes, Pet Skits, and Apex Cinema has a static local thumbnail entry
check('All 18 Viral Story Vault presets & Step 1 quick prompts have static bundled local thumbnails ($0 runtime API cost)', () => {
  const allPresets = [
    ...TRUE_ANIMAL_HERO_PRESETS,
    ...VIRAL_SKIT_TEMPLATES,
    ...APEX_CINEMA_PRESETS,
  ];
  for (const preset of allPresets) {
    assert.ok(
      vaultThumbSrc.includes(`'${preset.id}':`),
      `Missing static thumbnail mapping for preset ${preset.id}`
    );
  }
  for (const extraKey of ['featured-lampo-dog', 'featured-janitor-glove', 'child-safety-story', 'dj-cat-club', 'golden-sky-dragon', 'midnight-detective', 'lynx-snow-rescue']) {
    assert.ok(
      vaultThumbSrc.includes(`'${extraKey}':`),
      `Missing static thumbnail mapping for Step 1 story ${extraKey}`
    );
  }
  const remoteUrls = vaultThumbSrc.match(/https?:\/\/[^\s'"]+/g) ?? [];
  assert.deepEqual(
    remoteUrls,
    ['https://pub-8e3dcfb57500416a92e95b2679dd96c8.r2.dev/renders/lr_my4k3ivz_my4kb5w5_cover.jpg'],
    'must not use arbitrary external CDN URLs (only verified first-party R2 Janitor cover is allowed)'
  );
  const expectedGenerated = [
    'vault_mayor_stubbs_1798584168527.jpg',
    'vault_wojtek_bear_1798584169337.jpg',
    'vault_sergeant_stubby_1798584169312.jpg',
    'vault_cher_ami_1798584169847.jpg',
    'vault_togo_sled_dog_1798584171810.jpg',
    'vault_hachiko_1798584171036.jpg',
    'prompt_stranger_groceries_1798585503650.jpg',
    'prompt_baby_monitor_1798585504006.jpg',
    'prompt_lighthouse_1893_1798585504649.jpg',
  ];
  for (const fname of expectedGenerated) {
    const full = path.join(root, 'src/assets/images', fname);
    assert.ok(fs.existsSync(full), `Missing generated asset ${fname}`);
  }
  assert.ok(vaultThumbSrc.includes('groceries: promptStrangerGroceriesImg'));
  assert.ok(vaultThumbSrc.includes('monitor: promptBabyMonitorImg'));
  assert.ok(vaultThumbSrc.includes('lighthouse: promptLighthouse1893Img'));
});

// 2. ViralStoryVault cards render 16:9 thumbnails with active orange/purple glow & no live image API calls
check('ViralStoryVault renders 16:9 thumbnails on Heroes, Skits, and Apex cards with active orange/purple glow', () => {
  assert.match(vaultCompSrc, /getVaultThumbnailForPreset/);
  assert.equal(vaultCompSrc.split('aspect-video').length - 1, 4, 'all 4 vault card groups must render 16:9 aspect-video thumbnails');
  assert.ok(vaultCompSrc.includes('referrerPolicy="no-referrer"'));
  assert.ok(vaultCompSrc.includes('border-[#E06D53] ring-2 ring-[#E06D53]/60'));
  assert.ok(!vaultCompSrc.includes('/api/generate/image'), 'browsing Step 1 must never call live image generation API');
});

// 3. Step 1 keeps all 13 existing categories and renders horizontal swipeable visual image cards for all prompts
check('Step 1 keeps all 13 existing categories and upgrades story prompts to side-by-side horizontal carousels', () => {
  const requiredCategories = [
    'Trending',
    'Funny & Pranks',
    'Photo Video',
    'Business & Promos',
    'Storytime',
    '3D Pixar',
    'Animal Heroes',
    'Suspense',
    'Pets',
    'Motivation & 8K',
    'Dark History',
    'Anime',
    'Mythology',
  ];
  for (const label of requiredCategories) {
    assert.ok(reviewQueueSrc.includes(`label: '${label}'`), `Missing Step 1 category: ${label}`);
  }
  const rowPattern = 'flex flex-row flex-nowrap overflow-x-auto gap-3[\\s\\S]{0,80}snap-x snap-mandatory[\\s\\S]{0,60}\\[-webkit-overflow-scrolling:touch\\]';
  assert.match(reviewQueueSrc, new RegExp(`data-testid="step1-category-cards-carousel"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(reviewQueueSrc, new RegExp(`data-testid="sample-prompt-chips"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(reviewQueueSrc, new RegExp(`data-testid="visual-style-preset-grid"[\\s\\S]{0,220}${rowPattern}`));
  assert.match(vaultCompSrc, new RegExp(`data-testid="vault-heroes-list"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(vaultCompSrc, new RegExp(`data-testid="vault-skits-list"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(vaultCompSrc, new RegExp(`data-testid="vault-apex-list"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(vaultCompSrc, new RegExp(`data-testid="vault-generated-ideas-carousel"[\\s\\S]{0,40}${rowPattern}`));
  assert.ok(reviewQueueSrc.includes('Child Safety Story'));
  assert.ok(reviewQueueSrc.includes('Lampo: Train-Riding Stray Dog'));
  assert.ok(reviewQueueSrc.includes('The Janitor'));
  assert.ok(reviewQueueSrc.includes('min-w-[156px] max-w-[168px] shrink-0 snap-start'));
  assert.ok(vaultCompSrc.includes('min-w-[156px] max-w-[168px] shrink-0 snap-start'));
});

// 4. Step 2 existing voices & music rendered as side-by-side horizontal swipeable cards with 1-tap Listen buttons
check('Step 2 voices and music render as side-by-side horizontal carousels with fixed mobile widths', () => {
  const rowPattern = 'flex flex-row flex-nowrap overflow-x-auto gap-3[\\s\\S]{0,80}snap-x snap-mandatory[\\s\\S]{0,60}\\[-webkit-overflow-scrolling:touch\\]';
  assert.match(audioSettingsSrc, new RegExp(`data-testid="voice-cards-carousel"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(audioSettingsSrc, new RegExp(`data-testid="music-cards-carousel"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(audioSettingsSrc, /data-testid=\{`voice-listen-btn-\$\{v\.id\}`\}/);
  assert.ok(audioSettingsSrc.includes('min-w-[156px] max-w-[168px] shrink-0 snap-start'));
  for (const voiceId of ['Kore', 'Charon', 'Puck', 'Fenrir', 'Zephyr']) {
    assert.ok(audioSettingsSrc.includes(`id: '${voiceId}'`), `Missing existing voice ${voiceId}`);
  }
});

// 5. Step 4 existing caption styles rendered as side-by-side horizontal swipeable cards with visual font/color preview badges
check('Step 4 caption styles render as side-by-side horizontal carousel with fixed mobile widths', () => {
  const rowPattern = 'flex flex-row flex-nowrap overflow-x-auto gap-3[\\s\\S]{0,80}snap-x snap-mandatory[\\s\\S]{0,60}\\[-webkit-overflow-scrolling:touch\\]';
  assert.match(captionsEditorSrc, /export const CaptionStylePreviewBadge/);
  assert.match(captionsEditorSrc, new RegExp(`data-testid="caption-style-carousel"[\\s\\S]{0,40}${rowPattern}`));
  assert.match(captionsEditorSrc, /data-testid=\{`caption-preview-badge-\$\{st\.value\}`\}/);
  assert.ok(captionsEditorSrc.includes('min-w-[156px] max-w-[168px] shrink-0 snap-start'));
});

// 6. LiveReelPreviewStrip renders expanded by default across Steps 1–4 with vertical 9:16 preview card, live caption overlay, specs, and Listen button
check('LiveReelPreviewStrip renders expanded vertical 9:16 preview by default across Steps 1–4 with live caption overlay and Listen button', () => {
  assert.match(stripSrc, /data-testid="wizard-live-reel-preview-strip"/);
  assert.match(stripSrc, /data-expanded="true"/);
  assert.match(stripSrc, /data-testid="live-reel-vertical-card"/);
  assert.ok(stripSrc.includes('w-[114px] min-w-[110px] max-w-[130px] h-[202px] sm:w-[124px] sm:h-[220px]'));
  assert.match(stripSrc, /data-testid="live-reel-aspect-badge"[\s\S]{0,220}9:16/);
  assert.match(stripSrc, /data-testid="live-reel-caption-preview"/);
  assert.match(stripSrc, /<CaptionStylePreviewBadge/);
  assert.match(stripSrc, /data-testid="live-reel-voice-sample-btn"/);
  assert.match(stripSrc, /data-testid="live-reel-specs-row"/);
  assert.match(stripSrc, /referrerPolicy="no-referrer"/);
  assert.match(
    appSrc,
    /showCreatorWizardChrome && creatorStep >= 1 && creatorStep <= 5 && \(\s*<LiveReelPreviewStrip/
  );
  const progressIdx = appSrc.indexOf('data-testid="creator-wizard-progress"');
  const stripIdx = appSrc.indexOf('<LiveReelPreviewStrip');
  assert.ok(progressIdx > 0 && stripIdx > progressIdx, 'LiveReelPreviewStrip must render below Step X of 6 progress header');
  assert.match(appSrc, /step5-player-heading/);
});

console.log(results.join('\n'));
console.log(`\n✅ All ${results.length}/${results.length} Wizard visual upgrade checks passed ($0 API cost).`);
