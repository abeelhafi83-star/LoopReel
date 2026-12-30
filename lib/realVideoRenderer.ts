import { spawn, spawnSync } from 'child_process';
import { BRILLIANT_SYMPHONY_PATH } from './brilliantSymphony.ts';
import { BRILLIANT_SYMPHONY_DATA_URI } from './brilliantSymphonyData.ts';
import ffmpegStatic from 'ffmpeg-static';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { RenderJob, RenderProgress, RenderScene } from '../src/types/renderManifest.ts';
import { groupWordsIntoPhrases } from './captionPhrases.ts';
import {
  SharedMediaUploadError,
  persistCompiledMediaToSharedStorage,
} from './sharedMediaStore.ts';
import { validateExternalUrl } from './urlSafety.ts';
import {
  CAPTION_SAFE_ZONE,
  END_CARD_DURATION_SEC,
  END_CARD_LINE_1,
  END_CARD_LINE_2,
  END_CARD_METADATA_MARKER,
  outputDurationSec,
  shouldAppendEndCard,
} from './videoLayout.ts';

export const RENDERS_DIR = path.join(os.tmpdir(), 'loopreel-renders');
const BUNDLED_FONTS_DIR = path.resolve(process.cwd(), 'fonts');

export function resolveFfmpegBinary(): string {
  const envBin = process.env.FFMPEG_PATH?.trim();
  if (envBin && fs.existsSync(envBin)) {
    return envBin;
  }

  const staticBin = typeof ffmpegStatic === 'string' ? ffmpegStatic.trim() : '';
  if (staticBin && fs.existsSync(staticBin)) {
    try {
      fs.chmodSync(staticBin, 0o755);
    } catch {
      // ignore read-only fs errors
    }
    return staticBin;
  }

  for (const candidate of ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg']) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }

  return 'ffmpeg';
}

let cachedFfmpegHealth: { ok: boolean; ffmpegPath: string; version?: string } | null = null;

export function verifyFfmpegExecutable(): {
  ok: boolean;
  ffmpegPath: string;
  version?: string;
} {
  const ffmpegPath = resolveFfmpegBinary();
  if (cachedFfmpegHealth?.ok && cachedFfmpegHealth.ffmpegPath === ffmpegPath) {
    return cachedFfmpegHealth;
  }

  try {
    const result = spawnSync(ffmpegPath, ['-version'], {
      shell: false,
      encoding: 'utf8',
      timeout: 4000,
    });
    const ok = !result.error && result.status === 0;
    const firstLine = (result.stdout || '').split('\n')[0]?.trim() || undefined;
    const info = { ok, ffmpegPath, version: firstLine };
    if (ok) {
      cachedFfmpegHealth = info;
    }
    return info;
  } catch {
    return { ok: false, ffmpegPath };
  }
}

function ensureRendersDir() {
  if (!fs.existsSync(RENDERS_DIR)) {
    fs.mkdirSync(RENDERS_DIR, { recursive: true });
  }
}

const PERSISTENT_SHOWCASE_ASSETS: Record<string, string> = {
  'presenter_scene_1.jpg': 'pro_presenter_intro_1797828467103.jpg',
  'presenter_scene_2.jpg': 'pro_presenter_tap_1797828478875.jpg',
  'presenter_scene_3.jpg': 'pro_presenter_magic_1797828490471.jpg',
  'presenter_scene_4.jpg': 'pro_presenter_autopost_1797828505246.jpg',
  'presenter_scene_5.jpg': 'pro_presenter_linkbio_1797828516050.jpg',
  'presenter_scene_6.jpg': 'pro_presenter_thumbsup_1797828528770.jpg',
  'lr_animated_presenter_mxwt4she_cover.jpg': 'pro_presenter_intro_1797828467103.jpg',
  'presenter_cover.jpg': 'pro_presenter_intro_1797828467103.jpg',
  'story_scene_1.jpg': 'toddler_couch_safety_1797826594442.jpg',
  'story_scene_2.jpg': 'dad_washing_dishes_1797826613102.jpg',
  'story_scene_3.jpg': 'glowing_charcoal_table_1797826623923.jpg',
  'story_scene_4.jpg': 'father_rushing_help_1797826634865.jpg',
  'story_scene_5.jpg': 'emergency_room_rush_1797826654013.jpg',
  'story_scene_6.jpg': 'doctor_treating_child_1797826665718.jpg',
  'story_scene_7.jpg': 'safe_home_lesson_1797826678162.jpg',
  'lr_child_safety_mxwrn2cf_cover.jpg': 'toddler_couch_safety_1797826594442.jpg',
  'story_cover.jpg': 'toddler_couch_safety_1797826594442.jpg',
};

/**
 * Safely resolves a filename inside RENDERS_DIR, rejecting any path traversal.
 */
export function resolveRenderFile(filename: string): string | null {
  ensureRendersDir();
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return null;
  }
  const resolved = path.resolve(RENDERS_DIR, filename);
  const root = path.resolve(RENDERS_DIR) + path.sep;
  if (!resolved.startsWith(root)) {
    return null;
  }
  return resolved;
}

/**
 * Resolves an existing rendered media file from RENDERS_DIR, falling back to
 * persisted repository showcase images when ephemeral /tmp renders have been cleared.
 */
export function resolveExistingRenderFile(filename: string): string | null {
  const renderedPath = resolveRenderFile(filename);
  if (renderedPath && fs.existsSync(renderedPath)) {
    return renderedPath;
  }
  const mappedAsset = PERSISTENT_SHOWCASE_ASSETS[filename];
  if (mappedAsset) {
    const assetsRoot = path.resolve(process.cwd(), 'src/assets/images');
    const assetPath = path.resolve(assetsRoot, mappedAsset);
    if (assetPath.startsWith(assetsRoot + path.sep) && fs.existsSync(assetPath)) {
      return assetPath;
    }
  }
  return null;
}

/**
 * Saves binary media (WAV, MP4, JPG, PNG) safely into RENDERS_DIR and returns its public API path.
 */
export function saveMediaBufferToRenders(
  buffer: Buffer,
  prefix: string,
  ext: 'mp4' | 'wav' | 'mp3' | 'jpg' | 'png'
): { filename: string; filePath: string; publicPath: string } {
  ensureRendersDir();
  const safePrefix = prefix.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 36) || 'media';
  const filename = `${safePrefix}_${Date.now().toString(36)}.${ext}`;
  const filePath = resolveRenderFile(filename);
  if (!filePath) {
    throw new Error('Failed to generate safe output filename.');
  }
  fs.writeFileSync(filePath, buffer);
  return {
    filename,
    filePath,
    publicPath: `/api/renders/${filename}`,
  };
}

function runFfmpeg(
  args: string[],
  onProgressSeconds?: (sec: number) => void
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpegBin = resolveFfmpegBinary();
    const proc = spawn(ffmpegBin, args, { shell: false });
    let stderr = '';

    proc.stdout?.on('data', (chunk: Buffer) => {
      if (!onProgressSeconds) return;
      const text = chunk.toString('utf8');
      const match = text.match(/out_time_ms=(\d+)/);
      if (match) {
        const sec = Number(match[1]) / 1_000_000;
        if (Number.isFinite(sec)) onProgressSeconds(sec);
      }
    });

    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 6000) stderr = stderr.slice(-6000);
    });

    proc.on('error', (err) => {
      reject(new Error(`Failed to invoke ffmpeg: ${err.message}`));
    });

    proc.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        const lastLines = stderr.trim().split('\n').slice(-6).join(' | ');
        reject(new Error(`FFmpeg exited with code ${code}: ${lastLines || 'Unknown error'}`));
      }
    });
  });
}

/**
 * Extracts a single representative JPEG frame from a local MP4 video clip as a
 * base64 data URL (used for Scene 1 Character Lock reference and pre-export checks).
 */
export async function extractVideoFrameAsDataUrl(
  videoFilePath: string,
  atSec = 0.5
): Promise<string | null> {
  if (!videoFilePath || !fs.existsSync(videoFilePath)) return null;
  ensureRendersDir();
  const safeSeek = Math.max(0, Number.isFinite(atSec) ? atSec : 0.5).toFixed(2);
  const tmpName = `char_ref_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}.jpg`;
  const tmpPath = resolveRenderFile(tmpName);
  if (!tmpPath) return null;

  try {
    await runFfmpeg([
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-ss',
      safeSeek,
      '-i',
      videoFilePath,
      '-frames:v',
      '1',
      '-vf',
      'scale=540:-2',
      '-q:v',
      '4',
      tmpPath,
    ]);
    if (!fs.existsSync(tmpPath)) return null;
    const buf = fs.readFileSync(tmpPath);
    if (buf.length === 0) return null;
    return `data:image/jpeg;base64,${buf.toString('base64')}`;
  } catch {
    // Fallback to frame 0 for very short clips
    try {
      await runFfmpeg([
        '-y',
        '-hide_banner',
        '-loglevel',
        'error',
        '-i',
        videoFilePath,
        '-frames:v',
        '1',
        '-vf',
        'scale=540:-2',
        '-q:v',
        '4',
        tmpPath,
      ]);
      if (!fs.existsSync(tmpPath)) return null;
      const buf = fs.readFileSync(tmpPath);
      if (buf.length === 0) return null;
      return `data:image/jpeg;base64,${buf.toString('base64')}`;
    } catch {
      return null;
    }
  } finally {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
  }
}

/**
 * Normalizes a provider clip (often 720x1280) to a true 1080x1920 H.264 MP4.
 * Paid Transform exports are clean: no watermark, no end card, audio preserved
 * when present. Throws on failure so callers never silently ship 720p as 1080p.
 */
export async function normalizeVideoBufferTo1080x1920(
  inputBuffer: Buffer
): Promise<{ buffer: Buffer; width: 1080; height: 1920 }> {
  ensureRendersDir();
  const stamp = `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const inputPath = path.join(RENDERS_DIR, `transform_in_${stamp}.mp4`);
  const outputPath = path.join(RENDERS_DIR, `transform_1080_${stamp}.mp4`);
  fs.writeFileSync(inputPath, inputBuffer);
  try {
    await runFfmpeg([
      '-y', '-i', inputPath,
      '-vf', 'scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1,fps=30',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p',
      '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart',
      outputPath,
    ]);
    const buffer = fs.readFileSync(outputPath);
    if (!buffer.length) throw new Error('1080x1920 normalization produced an empty MP4.');
    return { buffer, width: 1080, height: 1920 };
  } finally {
    for (const f of [inputPath, outputPath]) {
      try { fs.unlinkSync(f); } catch { /* already gone */ }
    }
  }
}

function formatAssTime(sec: number): string {
  const clamped = Math.max(0, sec);
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = Math.floor(clamped % 60);
  const cs = Math.floor((clamped - Math.floor(clamped)) * 100);
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(
    2,
    '0'
  )}`;
}

function hexToAssBgr(hex: string): string {
  const clean = hex.replace('#', '').trim();
  if (/^[0-9a-fA-F]{6}$/.test(clean)) {
    const r = clean.slice(0, 2);
    const g = clean.slice(2, 4);
    const b = clean.slice(4, 6);
    return `&H00${b}${g}${r}`.toUpperCase();
  }
  return '&H0015CCFA'; // Amber/Yellow fallback
}

function escapeAssText(text: string): string {
  return text.replace(/\\/g, '\\\\').replace(/\{/g, '(').replace(/\}/g, ')').replace(/\r?\n/g, ' ');
}

export function buildAssSubtitles(job: RenderJob): string {
  const { captions } = job;
  const fontSize = Math.max(40, Math.min(86, Number(captions?.fontSize) || 62));
  const highlightAss = hexToAssBgr(captions?.highlightColor || '#9333EA');
  const sceneDurationSec = Math.max(
    1,
    (job.scenes || []).reduce((sum, scene) => sum + (Number(scene.durationSec) || 5), 0)
  );
  const totalDurationSec = outputDurationSec(sceneDurationSec, job.branding);
  const appendEndCard = shouldAppendEndCard(job.branding);
  const hookTitleSize = (job.title || '').length > 34 ? 72 : 84;

  const header = `[Script Info]
Title: ${escapeAssText(job.title || 'LoopReel Video')}
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,Liberation Sans,${fontSize},&H00FFFFFF,${highlightAss},&H00000000,&H00000000,-1,0,0,0,100,100,1,0,1,6,3,${CAPTION_SAFE_ZONE.assAlignment},${CAPTION_SAFE_ZONE.marginLeft},${CAPTION_SAFE_ZONE.marginRight},${CAPTION_SAFE_ZONE.marginVertical},1
Style: HookTitle,Liberation Sans,${hookTitleSize},&H00FFFFFF,${highlightAss},&H00000000,&H00000000,-1,0,0,0,100,100,1,0,1,7,4,5,110,110,0,1
Style: EndCardLine1,Liberation Sans,64,&H00FFFFFF,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0.5,0,1,3,2,5,90,90,0,1
Style: EndCardLine2,Liberation Sans,54,&H0015CCFA,&H0015CCFA,&H00000000,&H00000000,-1,0,0,0,100,100,0.5,0,1,3,2,5,90,90,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
`;

  const lines: string[] = [];

  // Scenes are intentionally 100% clean: no permanent top attribution banner.
  // Frame-0 Hook Title Card cleanly centered for the first 1.0 second
  // (skipped when captions disabled).
  const captionsAllowed =
    captions?.enabled !== false &&
    captions?.captionsEnabled !== false &&
    captions?.style !== 'none';
  const cleanTitle = captionsAllowed ? escapeAssText((job.title || '').trim().toUpperCase()) : '';
  if (cleanTitle) {
    lines.push(
      `Dialogue: 1,0:00:00.00,0:00:00.80,HookTitle,,0,0,0,,{\\fad(0,160)}${cleanTitle}`
    );
  }

  // Whole-phrase karaoke captions in the center-lower safe zone.
  if (captionsAllowed && Array.isArray(captions?.words) && captions.words.length > 0) {
    const phrases = groupWordsIntoPhrases(captions.words);

    for (let pIdx = 0; pIdx < phrases.length; pIdx++) {
      const phrase = phrases[pIdx];
      const nextPhrase = phrases[pIdx + 1];

      for (let j = 0; j < phrase.words.length; j++) {
        const current = phrase.words[j];
        const nextWord = phrase.words[j + 1] || nextPhrase?.words[0];
        const rawStart = Math.max(0, Number(current.startSec) || 0);
        const rawEnd = Math.max(
          rawStart + 0.1,
          nextWord
            ? Math.min(Number(current.endSec) + 0.08, Number(nextWord.startSec))
            : Number(current.endSec)
        );

        // Captions start at their actual timed start — never clamped
        // behind the hook title (that delayed the first words ~1s).
        const start = rawStart;
        const end = Math.min(sceneDurationSec, Math.max(start + 0.1, rawEnd));
        if (end <= start) continue;

        const effectiveStyle = captions?.style || 'purple-pill-karaoke';
        const isPurplePill = effectiveStyle === 'purple-pill-karaoke';
        const purplePillHex =
          captions?.highlightColor && captions.highlightColor.toUpperCase() !== '#FACC15'
            ? captions.highlightColor
            : '#9333EA';
        const purplePillAss = hexToAssBgr(purplePillHex);

        const styledText = phrase.words
          .map((w, idx) => {
            const safeWord = escapeAssText(isPurplePill ? w.word.toUpperCase() : w.word);
            if (idx === j) {
              if (isPurplePill) {
                return `{\\c&H00FFFFFF&\\3c${purplePillAss}&\\4c${purplePillAss}&\\bord14\\xbord18\\ybord8\\shad0\\fscx100\\fscy100}${safeWord}{\\rDefault}`;
              }
              return `{\\c${highlightAss}\\fscx107\\fscy107}${safeWord}{\\c&H00FFFFFF&\\fscx100\\fscy100}`;
            }
            return safeWord;
          })
          .join(' ');

        lines.push(
          `Dialogue: 0,${formatAssTime(start)},${formatAssTime(end)},Default,,0,0,0,,${styledText}`
        );
      }
    }
  }

  if (appendEndCard) {
    const start = formatAssTime(sceneDurationSec);
    const end = formatAssTime(totalDurationSec);
    lines.push(
      `Dialogue: 3,${start},${end},EndCardLine1,,0,0,0,,{\\pos(540,905)\\fad(150,150)}${escapeAssText(END_CARD_LINE_1)}`,
      `Dialogue: 3,${start},${end},EndCardLine2,,0,0,0,,{\\pos(540,1015)\\fad(150,150)}${escapeAssText(END_CARD_LINE_2)}`
    );
  }

  return header + lines.join('\n') + '\n';
}

async function resolveAssetToLocalFile(
  url: string,
  workDir: string,
  baseName: string,
  fallbackExt: string
): Promise<string | null> {
  if (!url || typeof url !== 'string' || !url.trim()) return null;
  const trimmed = url.trim();

  // 0. Approved Brilliant Symphony (Option 3): decode embedded data URI to
  // a temp MP3 for ffmpeg instead of the stale bundled filename asset.
  if (trimmed === BRILLIANT_SYMPHONY_PATH || trimmed.startsWith(`${BRILLIANT_SYMPHONY_PATH}?`)) {
    const match = BRILLIANT_SYMPHONY_DATA_URI.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      const outPath = path.join(workDir, `${baseName}.mp3`);
      fs.writeFileSync(outPath, Buffer.from(match[2], 'base64'));
      return outPath;
    }
    // fall through to filename asset as fallback
  }

  // 1. Local rendered file (/api/renders/:filename)
  if (trimmed.startsWith('/api/renders/')) {
    const fname = trimmed.replace('/api/renders/', '').split('?')[0];
    const resolved = resolveExistingRenderFile(fname);
    if (resolved) {
      return resolved;
    }
    return null;
  }

  // 1b. Local bundled static asset (/assets/...)
  if (trimmed.startsWith('/assets/')) {
    const rel = trimmed.split('?')[0].replace(/^\/+/, '');
    const publicRoot = path.resolve(process.cwd(), 'public') + path.sep;
    const distRoot = path.resolve(process.cwd(), 'dist') + path.sep;
    const publicPath = path.resolve(process.cwd(), 'public', rel);
    if (publicPath.startsWith(publicRoot) && fs.existsSync(publicPath)) {
      return publicPath;
    }
    const distPath = path.resolve(process.cwd(), 'dist', rel);
    if (distPath.startsWith(distRoot) && fs.existsSync(distPath)) {
      return distPath;
    }
    return null;
  }

  // 2. Base64 data URL
  if (trimmed.startsWith('data:')) {
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return null;
    const mime = match[1].toLowerCase();
    let ext = fallbackExt;
    if (mime.includes('png')) ext = 'png';
    else if (mime.includes('jpeg') || mime.includes('jpg')) ext = 'jpg';
    else if (mime.includes('webp')) ext = 'webp';
    else if (mime.includes('mp4')) ext = 'mp4';
    else if (mime.includes('wav')) ext = 'wav';
    else if (mime.includes('mpeg') || mime.includes('mp3')) ext = 'mp3';
    else if (mime.includes('m4a') || mime.includes('mp4') || mime.includes('aac')) ext = 'm4a';
    const outPath = path.join(workDir, `${baseName}.${ext}`);
    fs.writeFileSync(outPath, Buffer.from(match[2], 'base64'));
    return outPath;
  }

  // 3. Public remote HTTP/HTTPS URL (SSRF-validated)
  try {
    const safeUrl = validateExternalUrl(trimmed);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    const res = await fetch(safeUrl.toString(), { signal: controller.signal });
    clearTimeout(timeout);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length === 0) return null;
    const outPath = path.join(workDir, `${baseName}.${fallbackExt}`);
    fs.writeFileSync(outPath, buf);
    return outPath;
  } catch {
    return null;
  }
}

function probeHasAudioStream(filePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ffmpegBin = resolveFfmpegBinary();
    const proc = spawn(ffmpegBin, ['-hide_banner', '-i', filePath], { shell: false });
    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 8000) stderr = stderr.slice(-8000);
    });
    proc.on('error', () => resolve(false));
    proc.on('close', () => {
      resolve(/Stream\s+#\d+:\d+[^\n]*:\s*Audio:/i.test(stderr));
    });
  });
}

function probeHasEndCardMetadata(filePath: string): Promise<boolean> {
  return new Promise((resolve) => {
    const ffmpegBin = resolveFfmpegBinary();
    const proc = spawn(ffmpegBin, ['-hide_banner', '-i', filePath], { shell: false });
    let stderr = '';
    proc.stderr?.on('data', (chunk: Buffer) => {
      stderr += chunk.toString('utf8');
      if (stderr.length > 12000) stderr = stderr.slice(-12000);
    });
    proc.on('error', () => resolve(false));
    proc.on('close', () => resolve(stderr.includes(END_CARD_METADATA_MARKER)));
  });
}

async function jobAlreadyHasEndCard(job: RenderJob): Promise<boolean> {
  if (job.branding?.endCardApplied === true) return true;
  for (const scene of job.scenes || []) {
    const url = String(scene.mediaUrl || '').trim();
    if (!url.startsWith('/api/renders/')) continue;
    const filename = url.replace('/api/renders/', '').split('?')[0];
    const local = resolveExistingRenderFile(filename);
    if (local && (await probeHasEndCardMetadata(local))) return true;
  }
  return false;
}

async function renderSceneSegment(
  scene: RenderScene,
  idx: number,
  workDir: string,
  fps: number
): Promise<string> {
  const dur = Math.max(1.0, Number(scene.durationSec) || 3.0);
  const durStr = dur.toFixed(2);
  const frames = Math.max(1, Math.round(dur * fps));
  const outPath = path.join(workDir, `seg_${String(idx).padStart(3, '0')}.mp4`);

  const localMedia = await resolveAssetToLocalFile(
    scene.mediaUrl,
    workDir,
    `asset_${idx}`,
    scene.mediaType === 'video' ? 'mp4' : 'png'
  );

  // If no media asset yet, render a sleek dark cinematic slate with matching silent stereo AAC so concat never drops segments
  if (!localMedia) {
    await runFfmpeg([
      '-y',
      '-f',
      'lavfi',
      '-i',
      `color=c=0x0f172a:s=1080x1920:r=${fps}:d=${durStr}`,
      '-f',
      'lavfi',
      '-i',
      'anullsrc=channel_layout=stereo:sample_rate=44100',
      '-map',
      '0:v:0',
      '-map',
      '1:a:0',
      '-t',
      durStr,
      '-vf',
      `fps=${fps},setsar=1`,
      '-af',
      `atrim=0:${durStr},asetpts=PTS-STARTPTS`,
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(fps),
      '-video_track_timescale',
      '90000',
      '-c:a',
      'aac',
      '-ar',
      '44100',
      '-ac',
      '2',
      '-b:a',
      '192k',
      outPath,
    ]);
    return outPath;
  }

  const isVideoFile =
    scene.mediaType === 'video' &&
    (localMedia.endsWith('.mp4') || localMedia.endsWith('.webm') || localMedia.endsWith('.mov'));

  if (isVideoFile) {
    const hasAudio = await probeHasAudioStream(localMedia);
    const vf = `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=${fps},setsar=1,setpts=PTS-STARTPTS`;
    const commonArgs = [
      '-y',
      '-stream_loop',
      '-1',
      '-i',
      localMedia,
    ];
    if (hasAudio) {
      await runFfmpeg([
        ...commonArgs,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0',
        '-t',
        durStr,
        '-vf',
        vf,
        '-af',
        `aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${durStr},atrim=0:${durStr},asetpts=PTS-STARTPTS`,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '21',
        '-pix_fmt',
        'yuv420p',
        '-r',
        String(fps),
        '-video_track_timescale',
        '90000',
        '-c:a',
        'aac',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-b:a',
        '192k',
        outPath,
      ]);
    } else {
      await runFfmpeg([
        ...commonArgs,
        '-f',
        'lavfi',
        '-i',
        'anullsrc=channel_layout=stereo:sample_rate=44100',
        '-map',
        '0:v:0',
        '-map',
        '1:a:0',
        '-t',
        durStr,
        '-vf',
        vf,
        '-af',
        `atrim=0:${durStr},asetpts=PTS-STARTPTS`,
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '21',
        '-pix_fmt',
        'yuv420p',
        '-r',
        String(fps),
        '-video_track_timescale',
        '90000',
        '-c:a',
        'aac',
        '-ar',
        '44100',
        '-ac',
        '2',
        '-b:a',
        '192k',
        outPath,
      ]);
    }
    return outPath;
  }

  // Static image with smooth Ken Burns camera motion
  let zoompan = `zoompan=z='min(zoom+0.0011,1.16)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  if (scene.cameraMotion === 'slow-zoom-out') {
    zoompan = `zoompan=z='max(1.16-0.0011*on,1.0)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (scene.cameraMotion === 'pan-left') {
    zoompan = `zoompan=z='1.12':x='max(0,(iw-iw/zoom)*(1-on/${frames}))':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (scene.cameraMotion === 'pan-right') {
    zoompan = `zoompan=z='1.12':x='min(iw-iw/zoom,(iw-iw/zoom)*(on/${frames}))':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (scene.cameraMotion === 'handheld') {
    zoompan = `zoompan=z='1.08':x='iw/2-(iw/zoom/2)+sin(on/8)*14':y='ih/2-(ih/zoom/2)+cos(on/10)*10':d=${frames}:s=1080x1920:fps=${fps}`;
  } else if (scene.cameraMotion === 'none') {
    zoompan = `zoompan=z='1.0':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps}`;
  }

  // Optional subtle vignette/grain look for atmospheric feel
  const overlayFilter =
    scene.overlay === 'film-grain'
      ? ',noise=alls=8:allf=t+u'
      : scene.overlay === 'rain' || scene.overlay === 'rain-snow'
      ? ',eq=contrast=1.06:saturation=0.92'
      : '';

  await runFfmpeg([
    '-y',
    '-loop',
    '1',
    '-i',
    localMedia,
    '-f',
    'lavfi',
    '-i',
    'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-map',
    '0:v:0',
    '-map',
    '1:a:0',
    '-t',
    durStr,
    '-vf',
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,${zoompan}${overlayFilter},setsar=1,setpts=PTS-STARTPTS`,
    '-af',
    `atrim=0:${durStr},asetpts=PTS-STARTPTS`,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-r',
    String(fps),
    '-video_track_timescale',
    '90000',
    '-c:a',
    'aac',
    '-ar',
    '44100',
    '-ac',
    '2',
    '-b:a',
    '192k',
    outPath,
  ]);

  return outPath;
}

/**
 * Compiles a complete 9:16 (1080x1920, 30fps, H.264 + AAC) MP4 video + 1.0s JPG cover
 * using server-side FFmpeg and reports live progress via callback.
 */
export async function renderRealMp4Job(
  job: RenderJob,
  onProgress: (p: RenderProgress) => void
): Promise<RenderProgress> {
  ensureRendersDir();
  const startedAt = Date.now();
  const fps = job.fps || 30;
  const sceneDurationSec = job.scenes.reduce(
    (sum, s) => sum + (Number(s.durationSec) || 3),
    0
  );
  const alreadyHasEndCard = await jobAlreadyHasEndCard(job);
  const renderJob: RenderJob = alreadyHasEndCard
    ? {
        ...job,
        branding: {
          ...job.branding,
          showWatermark: false,
          watermarkText: '',
          showEndCard: false,
          endCardApplied: true,
          endCardVersion: 1,
        },
      }
    : {
        ...job,
        branding: {
          ...job.branding,
          showWatermark: false,
          watermarkText: '',
        },
      };
  const appendEndCard = shouldAppendEndCard(renderJob.branding);
  const totalDurationSec = outputDurationSec(sceneDurationSec, renderJob.branding);
  const totalFrames = Math.max(1, Math.round(totalDurationSec * fps));

  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'loopreel-work-'));
  const safeJobId = (renderJob.jobId || 'video').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) || 'video';
  const stamp = Date.now().toString(36);
  const finalMp4Name = `${safeJobId}_${stamp}.mp4`;
  const coverJpgName = `${safeJobId}_${stamp}_cover.jpg`;
  const finalMp4Path = resolveRenderFile(finalMp4Name)!;
  const coverJpgPath = resolveRenderFile(coverJpgName)!;

  const emit = (partial: Partial<RenderProgress>) => {
    const elapsedSec = parseFloat(((Date.now() - startedAt) / 1000).toFixed(1));
    const progressPct = Math.max(0, Math.min(100, Math.round(partial.progress ?? 0)));
    const currentFrame = Math.min(totalFrames, Math.round((progressPct / 100) * totalFrames));
    const estimatedSecRemaining =
      progressPct > 5 && progressPct < 100
        ? Math.max(1, Math.round((elapsedSec / progressPct) * (100 - progressPct)))
        : 0;

    onProgress({
      jobId: renderJob.jobId,
      stage: partial.stage || 'Encoding Scenes',
      progress: progressPct,
      currentFrame,
      totalFrames,
      fps,
      elapsedSec,
      estimatedSecRemaining,
      durationSec: parseFloat(totalDurationSec.toFixed(2)),
      ...partial,
    });
  };

  try {
    emit({ stage: 'Preparing Assets', progress: 5 });

    // 1. Render each scene clip with camera motion
    const segmentPaths: string[] = [];
    for (let i = 0; i < renderJob.scenes.length; i++) {
      emit({
        stage: 'Encoding Scenes',
        progress: 8 + Math.round((i / Math.max(1, renderJob.scenes.length)) * 52),
      });
      const seg = await renderSceneSegment(renderJob.scenes[i], i, workDir, fps);
      segmentPaths.push(seg);
    }

    // 2. Write ASS kinetic subtitles (skipped when captions are disabled)
    const assPath = path.join(workDir, 'captions.ass');
    const captionsAllowed =
      renderJob.captions?.enabled !== false &&
      renderJob.captions?.captionsEnabled !== false &&
      renderJob.captions?.style !== 'none';
    const hasCaptionsOrHook = Boolean(
      appendEndCard ||
        (captionsAllowed &&
          ((renderJob.title && renderJob.title.trim()) ||
            (renderJob.captions?.words?.length || 0) > 0))
    );
    if (hasCaptionsOrHook) {
      fs.writeFileSync(assPath, buildAssSubtitles(renderJob), 'utf8');
    }

    // 3. Resolve audio tracks (voiceover skipped when voiceoverEnabled === false + ducked background music)
    emit({ stage: 'Compositing Captions & Audio', progress: 65 });
    const voiceoverAllowed = renderJob.audio?.voiceoverEnabled !== false;
    const voLocal = voiceoverAllowed
      ? await resolveAssetToLocalFile(renderJob.audio?.voiceoverUrl || '', workDir, 'vo', 'wav')
      : null;
    const rawBgmVol = Number(renderJob.audio?.musicVolume ?? 0.2);
    const bgmVol = Number.isFinite(rawBgmVol) ? Math.max(0, Math.min(0.4, rawBgmVol)) : 0.2;
    const bgmUrl =
      (renderJob.audio?.backgroundMusicUrl || '').trim() ||
      (bgmVol > 0 ? BRILLIANT_SYMPHONY_PATH : '');
    // Music stays LOW under voice: UI 20% = 0.20 gain (not locked).
    const bgmGain = Math.min(0.4, bgmVol);
    const bgmLocal =
      bgmUrl && bgmVol > 0
        ? await resolveAssetToLocalFile(bgmUrl, workDir, 'bgm', 'mp3')
        : null;

    const finalArgs: string[] = ['-y'];
    for (const segPath of segmentPaths) {
      finalArgs.push('-i', segPath);
    }

    const totalDurStr = totalDurationSec.toFixed(2);
    const audioEndSec = appendEndCard ? sceneDurationSec : totalDurationSec;
    const audioEndStr = audioEndSec.toFixed(2);
    const fadeStart = Math.max(0, audioEndSec - 1.5).toFixed(2);
    const filterChains: string[] = [];

    // Stitch ALL scene segments sequentially (video + per-scene AI SFX audio) so Scene 1 Setup -> Scene 2 Payoff play start to finish
    if (segmentPaths.length === 1) {
      filterChains.push(`[0:v]setpts=PTS-STARTPTS[catv]`, `[0:a]asetpts=PTS-STARTPTS[cata]`);
    } else {
      const concatInputs = segmentPaths.map((_, i) => `[${i}:v][${i}:a]`).join('');
      filterChains.push(
        `${concatInputs}concat=n=${segmentPaths.length}:v=1:a=1[catv][cata]`
      );
    }

    let nextInputIdx = segmentPaths.length;
    let endCardVideoIdx = -1;
    if (appendEndCard) {
      finalArgs.push(
        '-f',
        'lavfi',
        '-i',
        `color=c=0x020617:s=1080x1920:r=${fps}:d=${END_CARD_DURATION_SEC.toFixed(2)}`
      );
      endCardVideoIdx = nextInputIdx++;
      filterChains.push(
        `[${endCardVideoIdx}:v]fps=${fps},setsar=1,format=yuv420p,drawbox=x=70:y=650:w=940:h=620:color=white@0.18:t=2,drawbox=x=440:y=790:w=200:h=8:color=0xFACC15:t=fill,setpts=PTS-STARTPTS[endv]`,
        `[catv][endv]concat=n=2:v=1:a=0[vconcat]`
      );
    } else {
      filterChains.push(`[catv]null[vconcat]`);
    }

    // Video chain with Frame-0 Hook Title Card + ASS captions/end card.
    if (hasCaptionsOrHook) {
      const escapedAss = assPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      if (fs.existsSync(BUNDLED_FONTS_DIR)) {
        const escapedFonts = BUNDLED_FONTS_DIR.replace(/\\/g, '/').replace(/:/g, '\\:');
        filterChains.push(`[vconcat]ass='${escapedAss}':fontsdir='${escapedFonts}'[vout]`);
      } else {
        filterChains.push(`[vconcat]ass='${escapedAss}'[vout]`);
      }
    } else {
      filterChains.push(`[vconcat]null[vout]`);
    }

    let voIdx = -1;
    let bgmIdx = -1;

    if (voLocal) {
      finalArgs.push('-i', voLocal);
      voIdx = nextInputIdx++;
    }
    if (bgmLocal) {
      finalArgs.push('-stream_loop', '-1', '-i', bgmLocal);
      bgmIdx = nextInputIdx++;
    }

    if (voIdx !== -1 && bgmIdx !== -1) {
      filterChains.push(
        `[cata]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[sfx]`,
        `[${voIdx}:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[vo]`,
        `[${bgmIdx}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${bgmGain.toFixed(2)},atrim=0:${audioEndStr},afade=t=out:st=${fadeStart}:d=1.5,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[bgm]`,
        `[sfx][vo][bgm]amix=inputs=3:duration=first:dropout_transition=2:normalize=0[aout]`
      );
    } else if (voIdx !== -1) {
      filterChains.push(
        `[cata]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[sfx]`,
        `[${voIdx}:a]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[vo]`,
        `[sfx][vo]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`
      );
    } else if (bgmIdx !== -1) {
      filterChains.push(
        `[cata]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[sfx]`,
        `[${bgmIdx}:a]aresample=44100,aformat=channel_layouts=stereo,volume=${Math.max(0.38, bgmGain).toFixed(2)},atrim=0:${audioEndStr},afade=t=out:st=${fadeStart}:d=1.5,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[bgm]`,
        `[sfx][bgm]amix=inputs=2:duration=first:dropout_transition=2:normalize=0[aout]`
      );
    } else {
      // Preserve stitched scene AI SFX audio (or silence from matched segments if clips have no audio)
      filterChains.push(
        `[cata]aresample=44100,aformat=channel_layouts=stereo,apad=whole_dur=${totalDurStr},atrim=0:${totalDurStr}[aout]`
      );
    }

    finalArgs.push(
      '-filter_complex',
      filterChains.join(';'),
      '-map',
      '[vout]',
      '-map',
      '[aout]',
      '-t',
      totalDurationSec.toFixed(2),
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '20',
      '-pix_fmt',
      'yuv420p',
      '-r',
      String(fps),
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-metadata',
      `title=${String(renderJob.title || 'LoopReel Video').slice(0, 180)}`,
      '-metadata',
      `comment=${appendEndCard || alreadyHasEndCard ? `${END_CARD_METADATA_MARKER}:${renderJob.branding?.endCardContext || 'existing'}` : 'loopreel_clean_scenes_v1'}`,
      '-movflags',
      '+faststart',
      '-progress',
      'pipe:1',
      finalMp4Path
    );

    await runFfmpeg(finalArgs, (sec) => {
      const ratio = Math.min(1, sec / Math.max(1, totalDurationSec));
      emit({
        stage: 'Compositing Captions & Audio',
        progress: 66 + Math.round(ratio * 26),
      });
    });

    // 4. Extract cover frame JPG at 0.25s (captures the clean centered Frame-0 Hook Title Card)
    emit({ stage: 'Extracting Cover Frame', progress: 95 });
    const coverTimestamp = Math.min(0.25, Math.max(0.05, totalDurationSec * 0.1)).toFixed(2);
    await runFfmpeg([
      '-y',
      '-ss',
      coverTimestamp,
      '-i',
      finalMp4Path,
      '-vframes',
      '1',
      '-q:v',
      '2',
      coverJpgPath,
    ]);

    if (!fs.existsSync(finalMp4Path)) {
      throw new Error('FFmpeg finished without writing the compiled MP4 file to disk.');
    }
    const stat = fs.statSync(finalMp4Path);
    if (!stat.isFile() || stat.size <= 0) {
      throw new Error('Compiled MP4 file was empty (0 bytes) after FFmpeg encoding.');
    }
    const fileSizeMb = parseFloat((stat.size / (1024 * 1024)).toFixed(2));
    const localVideoUrl = `/api/renders/${finalMp4Name}`;
    let canonicalVideoUrl = localVideoUrl;
    let canonicalCoverUrl = `/api/renders/${coverJpgName}`;
    let mediaId: string | undefined;
    let storageMode: string | undefined;

    // 5. Persist compiled MP4 to shared cross-domain storage (Priority 1: R2/S3 w/ fixed Buffer + Content-Length + retries + HEAD check)
    // Never silently fall back to tmpfiles.org or drop at 89% when STORAGE_BUCKET / STORAGE_ENDPOINT are configured.
    emit({
      stage: 'Uploading to Cloud Storage',
      progress: 96,
      localVideoUrl,
      fileSizeBytes: stat.size,
      fileSizeMb,
    });
    let verifiedPublicHead = false;
    let publicHeadStatus: number | undefined;

    try {
      const persistedMp4 = await persistCompiledMediaToSharedStorage({
        localFilePath: finalMp4Path,
        filename: finalMp4Name,
        mediaKind: 'video',
        title: renderJob.title,
        runId: renderJob.jobId,
      });
      canonicalVideoUrl = persistedMp4.mediaUrl || localVideoUrl;
      mediaId = persistedMp4.mediaId;
      storageMode = persistedMp4.storageMode;
      verifiedPublicHead = Boolean(persistedMp4.publicHeadVerified);
      publicHeadStatus = persistedMp4.publicHeadStatus;
    } catch (uploadErr: any) {
      const exactMsg = String(uploadErr?.message || 'Cloud storage upload failed.');
      const isUploadErr = uploadErr instanceof SharedMediaUploadError;
      const failedMediaId = isUploadErr ? uploadErr.mediaId : `med_${path.parse(finalMp4Name).name}`;
      console.error(`[realVideoRenderer] Upload failed for ${finalMp4Name}: ${exactMsg}`);
      const failedProgress: RenderProgress = {
        jobId: renderJob.jobId,
        stage: 'Failed',
        progress: 96,
        currentFrame: totalFrames,
        totalFrames,
        fps,
        elapsedSec: parseFloat(((Date.now() - startedAt) / 1000).toFixed(1)),
        durationSec: parseFloat(totalDurationSec.toFixed(2)),
        endCardApplied: appendEndCard || alreadyHasEndCard,
        endCardContext: renderJob.branding?.endCardContext,
        localVideoUrl,
        mediaId: failedMediaId,
        fileSizeBytes: stat.size,
        fileSizeMb,
        uploadFailed: true,
        uploadError: exactMsg,
        retryUploadFilename: finalMp4Name,
        error: exactMsg,
      };
      onProgress(failedProgress);
      throw uploadErr;
    }

    if (fs.existsSync(coverJpgPath)) {
      try {
        const persistedCover = await persistCompiledMediaToSharedStorage({
          localFilePath: coverJpgPath,
          filename: coverJpgName,
          mediaKind: 'image',
          title: renderJob.title,
          runId: renderJob.jobId,
          skipPublicHeadCheck: true,
        });
        if (persistedCover.mediaUrl) {
          canonicalCoverUrl = persistedCover.mediaUrl;
        }
      } catch (coverErr: any) {
        console.warn(
          `[realVideoRenderer] Cover upload warning for ${coverJpgName}: ${coverErr?.message || coverErr}`
        );
      }
    }

    const finalProgress: RenderProgress = {
      jobId: renderJob.jobId,
      stage: 'Completed',
      progress: 100,
      currentFrame: totalFrames,
      totalFrames,
      fps,
      elapsedSec: parseFloat(((Date.now() - startedAt) / 1000).toFixed(1)),
      estimatedSecRemaining: 0,
      durationSec: parseFloat(totalDurationSec.toFixed(2)),
      endCardApplied: appendEndCard || alreadyHasEndCard,
      endCardContext: renderJob.branding?.endCardContext,
      videoUrl: canonicalVideoUrl,
      localVideoUrl,
      mediaId,
      fileSizeBytes: stat.size,
      storageMode,
      verifiedPublicHead,
      publicHeadStatus,
      coverUrl: canonicalCoverUrl,
      fileSizeMb,
    };

    onProgress(finalProgress);
    return finalProgress;
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // ignore temp cleanup errors
    }
  }
}
