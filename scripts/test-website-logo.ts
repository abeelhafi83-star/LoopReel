import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();

function pngSize(file: string): [number, number] {
  const b = readFileSync(path.join(root, file));
  assert.equal(b.subarray(1, 4).toString(), 'PNG', `${file} is PNG`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

function jpegSize(file: string): [number, number] {
  const b = readFileSync(path.join(root, file));
  assert.equal(b[0], 0xff, `${file} JPEG SOI`);
  assert.equal(b[1], 0xd8, `${file} JPEG SOI`);
  let offset = 2;
  while (offset < b.length) {
    assert.equal(b[offset], 0xff, `${file} JPEG marker`);
    const marker = b[offset + 1];
    const length = b.readUInt16BE(offset + 2);
    if ([0xc0, 0xc1, 0xc2].includes(marker)) {
      return [b.readUInt16BE(offset + 7), b.readUInt16BE(offset + 5)];
    }
    offset += 2 + length;
  }
  throw new Error(`${file} JPEG size not found`);
}

const checks: Array<[string, [number, number], 'png' | 'jpg']> = [
  ['public/favicon.png', [64, 64], 'png'],
  ['public/apple-touch-icon.png', [180, 180], 'png'],
  ['public/pwa-192x192.png', [192, 192], 'png'],
  ['public/pwa-512x512.png', [512, 512], 'png'],
  ['public/pwa-maskable-512x512.png', [512, 512], 'png'],
  ['public/assets/branding/app_icon_192.jpg', [192, 192], 'jpg'],
  ['public/assets/branding/loopreel_official_logo.jpg', [1024, 1024], 'jpg'],
  ['public/assets/branding/loopreel_og_logo.jpg', [1200, 630], 'jpg'],
];

for (const [file, expected, kind] of checks) {
  assert.deepEqual(kind === 'png' ? pngSize(file) : jpegSize(file), expected, file);
  assert.ok(statSync(path.join(root, file)).size > 1000, `${file} non-empty`);
}

const index = readFileSync(path.join(root, 'index.html'), 'utf8');
for (const needle of [
  'href="/favicon.png"',
  'href="/apple-touch-icon.png"',
  'property="og:image" content="https://tryloopreel.com/assets/branding/loopreel_og_logo.jpg"',
  'name="twitter:image" content="https://tryloopreel.com/assets/branding/loopreel_og_logo.jpg"',
]) assert.ok(index.includes(needle), `index includes ${needle}`);

for (const file of ['src/App.tsx', 'src/components/HookGeneratorPage.tsx']) {
  const text = readFileSync(path.join(root, file), 'utf8');
  assert.ok((text.match(/app_icon_192\.jpg/g) || []).length >= 2, `${file} header+footer logo`);
}
assert.ok(
  readFileSync(path.join(root, 'src/components/CreatorStudioDrawer.tsx'), 'utf8').includes('app_icon_192.jpg'),
  'drawer logo'
);

console.log('website logo: ALL PASS');
