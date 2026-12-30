import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  TRANSFORM_TEMPLATES,
  DEFAULT_TRANSFORM_TEMPLATE_ID,
  MAX_CUSTOM_PROMPT_LENGTH,
  MAX_REFERENCE_IMAGES,
  TRANSFORM_OUTPUT_WIDTH,
  TRANSFORM_OUTPUT_HEIGHT,
  buildSafeTransformPrompt,
  getTransformTemplateById,
} from '../src/data/transformTemplates.ts';
import { normalizeVideoBufferTo1080x1920 } from '../lib/realVideoRenderer.ts';

let passed = 0;
const ok = (name: string, fn: () => void) => { fn(); passed++; console.log('PASS', name); };

ok('No Template first + default, Cat still available', () => {
  assert.equal(TRANSFORM_TEMPLATES[0].id, 'none');
  assert.equal(DEFAULT_TRANSFORM_TEMPLATE_ID, 'none');
  assert.ok(getTransformTemplateById('cat'));
  assert.match(getTransformTemplateById('none')!.promptPreset, /no template transformation/i);
  assert.match(getTransformTemplateById('none')!.promptPreset, /exact original art style/i);
});
ok('prompt limit 1200 + max 3 refs + 1080 output constants', () => {
  assert.equal(MAX_CUSTOM_PROMPT_LENGTH, 1200);
  assert.equal(MAX_REFERENCE_IMAGES, 3);
  assert.equal(TRANSFORM_OUTPUT_WIDTH, 1080);
  assert.equal(TRANSFORM_OUTPUT_HEIGHT, 1920);
});
ok('Character Lock covers hair/ears/wings/tail/eyelashes/two-character separation', () => {
  const p = buildSafeTransformPrompt(getTransformTemplateById('none')!, 'x'.repeat(2000), { characterLock: true, referenceCount: 3 });
  for (const needle of ['CHARACTER LOCK ON','hair length','ear shape','wings','tail shape','break apart','eyelashes','makeup','two or more characters','no swapping','no merging','all 3 reference images'])
    assert.ok(p.toLowerCase().includes(needle.toLowerCase()), needle);
  assert.ok(!p.includes('x'.repeat(1201)), 'custom prompt truncated to 1200');
});
ok('Character Lock off still preserves style', () => {
  const p = buildSafeTransformPrompt(getTransformTemplateById('cat')!, '', { characterLock: false });
  assert.match(p, /Preserve the uploaded subject/);
});
ok('source wiring: UI/server/gemini multi-ref + defaults', () => {
  const ui = fs.readFileSync('src/components/PhotoTransformStudio.tsx', 'utf8');
  const server = fs.readFileSync('server.ts', 'utf8');
  const gemini = fs.readFileSync('lib/geminiClient.ts', 'utf8');
  const app = fs.readFileSync('src/App.tsx', 'utf8');
  assert.match(ui, /transform-character-lock-toggle/);
  assert.match(ui, /transform-add-reference-btn/);
  assert.match(ui, /close-up \/ one main character/);
  assert.match(ui, /imageDataUrls: referenceImages\.map/);
  assert.match(server, /imageDataUrls: referenceImages/);
  assert.match(server, /normalizeVideoBufferTo1080x1920/);
  assert.match(server, /resolution: '1080p'/);
  assert.match(gemini, /imageParts\.length > 1/);
  assert.match(app, /useState<TransformTemplateId>\('none'\)/);
  assert.ok(!ui.includes("|| 'cat'"), 'studio must not default Cat');
});

// Synthetic zero-spend FFmpeg proof: 720x1280 in -> 1080x1920 out
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'lr-transform-test-'));
const input = path.join(tmp, 'in.mp4');
const gen = spawnSync('ffmpeg', ['-y','-f','lavfi','-i','color=c=blue:s=720x1280:r=30:d=1','-f','lavfi','-i','sine=frequency=440:d=1','-shortest','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac',input], { encoding: 'utf8' });
assert.equal(gen.status, 0, gen.stderr?.slice(-500));
const normalized = await normalizeVideoBufferTo1080x1920(fs.readFileSync(input));
const out = path.join(tmp, 'out.mp4');
fs.writeFileSync(out, normalized.buffer);
const probe = spawnSync('ffmpeg', ['-hide_banner','-i',out], { encoding: 'utf8' });
assert.match(probe.stderr, /1080x1920/);
passed++; console.log('PASS synthetic 720x1280 normalized to 1080x1920');
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`ALL PASS (${passed})`);
