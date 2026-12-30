import { GoogleGenAI } from '@google/genai';
import { BRILLIANT_SYMPHONY_PATH } from './brilliantSymphony.ts';
import type {
  CameraMotion,
  CaptionWord,
  OverlayType,
  RenderJob,
  RenderScene,
  TransitionType,
} from '../src/types/renderManifest.ts';
import {
  applyVisualStylePrompt,
  DEFAULT_VISUAL_STYLE_PRESET,
  getVisualStyleSuffix,
} from '../src/data/visualStylePresetsCore.ts';
import { trimYouTubeShortTitle, YOUTUBE_REQUIRED_HASHTAGS } from './youtubeGuard.ts';
import { extractGeminiUsage } from './aiUsageLogger.ts';
import type { AiFeatureType, AiUsageMetrics } from '../src/config/aiPricing.ts';
import {
  AGE_WARDROBE_GUARD_DIRECTIVE,
  buildLockedCharacterAnchor,
  CONSISTENCY_PASS_THRESHOLD,
  deriveCharacterSeed,
  injectCharacterLockPrompt,
  isSeedUnsupportedError,
} from '../src/utils/characterLock.ts';

export interface GeminiUsageInfo {
  featureType: AiFeatureType;
  model: string;
  usage: AiUsageMetrics;
  estimated: boolean;
}

function getApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please verify your API key in Settings > Secrets.'
    );
  }
  return key;
}

// Shared module-scope Gemini clients (per Gemini SDK guidance)
let _ai: GoogleGenAI | null = null;
let _audioAi: GoogleGenAI | null = null;
let _mediaBetaAi: GoogleGenAI | null = null;

function getAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!_ai) {
    _ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return _ai;
}

function getAudioAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!_audioAi) {
    _audioAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return _audioAi;
}

function getMediaBetaAiClient(): GoogleGenAI {
  const apiKey = getApiKey();
  if (!_mediaBetaAi) {
    _mediaBetaAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        timeout: 300_000,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
  }
  return _mediaBetaAi;
}

/**
 * Generates timed word-by-word kinetic caption entries across the given duration.
 */
export function buildCaptionWordsFromScript(
  script: string,
  totalDurationSec: number
): CaptionWord[] {
  const tokens = script.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];

  const startOffset = 0.12;
  const available = Math.max(1.0, totalDurationSec - 0.28);

  const weights = tokens.map((w) => {
    const cleanLen = Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length);
    const pause = /[.!?…—]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.6 : 0;
    return cleanLen + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;

  let cursor = startOffset;
  return tokens.map((word, idx) => {
    const slice = (weights[idx] / totalWeight) * available;
    const startSec = parseFloat(cursor.toFixed(2));
    const endSec = parseFloat(Math.max(startSec + 0.08, cursor + slice * 0.92).toFixed(2));
    cursor += slice;
    return {
      word: word.toUpperCase(),
      startSec,
      endSec,
    };
  });
}

export interface CharacterLockGenerationOptions {
  /** Single Scene 1 reference image (data:image/...;base64,...). */
  referenceImageDataUrl?: string;
  /** Up to 3 reference images (Scene 1 first); sent as image inputs in order. */
  referenceImageDataUrls?: string[];
  /** Frozen verbatim character anchor (exact age/face/hair/clothes or animal details). */
  characterAnchor?: string;
  /** Deterministic positive 31-bit seed locked across every scene. */
  seed?: number;
  /** Enforce explicit age/wardrobe guard directive (default true when anchor/ref provided). */
  enforceAgeWardrobeGuard?: boolean;
  sceneIndex?: number;
  /** Optional targeted drift correction hint used only during max-1 consistency regen. */
  correctionHint?: string;
}

function parseDataUrlImageBlocks(urls: Array<string | undefined>): Array<{
  type: 'image';
  mime_type: string;
  data: string;
}> {
  const unique = urls
    .filter((v): v is string => typeof v === 'string' && v.startsWith('data:image/'))
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 3);

  return unique
    .map((dataUrl) => dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/))
    .filter((m): m is RegExpMatchArray => Boolean(m))
    .map((m) => ({ type: 'image' as const, mime_type: m[1], data: m[2] }));
}

function normalizeGenerationSeed(seed?: number): number | undefined {
  if (typeof seed !== 'number' || !Number.isFinite(seed) || seed <= 0) return undefined;
  return Math.max(1, Math.min(2147483646, Math.floor(seed)));
}

/**
 * Generates a vertical 9:16 scene image using gemini-3.1-flash-lite-image,
 * automatically enforcing the locked Visual Style Preset suffix, verbatim Character Anchor,
 * Scene 1 reference image input, age/wardrobe guard, and locked seed (with graceful fallback).
 */
export async function generateSceneImage(
  prompt: string,
  visualStylePreset: string = DEFAULT_VISUAL_STYLE_PRESET,
  options?: CharacterLockGenerationOptions
): Promise<{
  imageUrl: string;
  mimeType: string;
  provider: string;
  seedApplied: boolean;
  usageInfo: GeminiUsageInfo;
}> {
  const ai = getAiClient();
  const imageParts = parseDataUrlImageBlocks([
    ...(options?.referenceImageDataUrls || []),
    options?.referenceImageDataUrl,
  ]);
  const lockedPrompt = injectCharacterLockPrompt({
    scenePrompt: prompt,
    anchor: options?.characterAnchor,
    hasReferenceImage: imageParts.length > 0,
    referenceCount: imageParts.length,
    sceneIndex: options?.sceneIndex,
    isVideo: false,
    enforceAgeWardrobeGuard: options?.enforceAgeWardrobeGuard,
    correctionHint: options?.correctionHint,
  });
  const styledPrompt = applyVisualStylePrompt(lockedPrompt, visualStylePreset);
  const fullPrompt = `${styledPrompt} Vertical 9:16 portrait composition, crisp focus, high detail.`;

  const input: any =
    imageParts.length > 0
      ? [
          ...imageParts,
          {
            type: 'text',
            text: fullPrompt,
          },
        ]
      : fullPrompt;

  const validSeed = normalizeGenerationSeed(options?.seed);
  let seedApplied = false;

  const runCreate = async (withSeed: boolean) => {
    const reqPayload: any = {
      model: 'gemini-3.1-flash-lite-image',
      input,
      response_format: {
        type: 'image',
        aspect_ratio: '9:16',
      },
      store: false,
    };
    if (withSeed && validSeed !== undefined) {
      reqPayload.generation_config = { seed: validSeed };
    }
    return ai.interactions.create(reqPayload);
  };

  let interaction;
  if (validSeed !== undefined) {
    try {
      interaction = await runCreate(true);
      seedApplied = true;
    } catch (err) {
      if (isSeedUnsupportedError(err)) {
        console.info('[geminiClient] Image endpoint rejected seed parameter; retrying with anchor + reference image only.');
        interaction = await runCreate(false);
        seedApplied = false;
      } else {
        throw err;
      }
    }
  } else {
    interaction = await runCreate(false);
  }

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'image',
    promptText: fullPrompt,
    imageCount: 1,
  });
  const usageInfo: GeminiUsageInfo = {
    featureType: 'image',
    model: 'gemini-3.1-flash-lite-image',
    usage: extracted.usage,
    estimated: extracted.estimated,
  };

  const img = interaction.output_image;
  if (img?.data) {
    const mimeType = img.mime_type || 'image/png';
    return {
      imageUrl: `data:${mimeType};base64,${img.data}`,
      mimeType,
      provider: 'gemini-3.1-flash-lite-image',
      seedApplied,
      usageInfo,
    };
  }

  // Fallback inspection of model_output steps
  for (const step of interaction.steps ?? []) {
    if (step.type === 'model_output') {
      for (const block of (step as any).content ?? []) {
        if (block.type === 'image' && block.data) {
          const mimeType = block.mime_type || 'image/png';
          return {
            imageUrl: `data:${mimeType};base64,${block.data}`,
            mimeType,
            provider: 'gemini-3.1-flash-lite-image',
            seedApplied,
            usageInfo,
          };
        }
      }
    }
  }

  throw new Error(
    `Gemini image model returned no image data (status: ${interaction.status ?? 'unknown'}).`
  );
}

/**
 * Generates a 3s–15s vertical 9:16 real animated AI video clip via gemini-omni-1.2-flash (v1beta).
 * Applies the locked Visual Style Preset suffix, verbatim Character Anchor, age/wardrobe guard,
 * Scene 1 reference images, and deterministic seed lock (with graceful fallback if rejected).
 */
export async function generateSceneVideo(params: {
  prompt: string;
  imageDataUrl?: string;
  /** Up to 3 reference images; all are sent as image inputs in order. */
  imageDataUrls?: string[];
  durationSec?: number;
  visualStylePreset?: string;
  sfxPrompt?: string;
  /** Provider resolution request; Transform output is also FFmpeg-normalized to 1080x1920 server-side. */
  resolution?: '720p' | '1080p';
  /** Frozen verbatim character anchor for consistent identity across scenes. */
  characterAnchor?: string;
  /** Deterministic positive 31-bit seed locked across scenes. */
  seed?: number;
  /** Enforce explicit age/wardrobe guard directive (default true when anchor/ref provided). */
  enforceAgeWardrobeGuard?: boolean;
  sceneIndex?: number;
  /** Optional targeted drift correction hint used only during max-1 consistency regen. */
  correctionHint?: string;
}): Promise<{
  videoBuffer: Buffer;
  durationSec: number;
  provider: string;
  seedApplied: boolean;
  usageInfo: GeminiUsageInfo;
}> {
  const mediaBetaAi = getMediaBetaAiClient();
  const clampedSec = Math.max(3, Math.min(15, Math.round(params.durationSec || 8)));
  const imageParts = parseDataUrlImageBlocks([
    ...(params.imageDataUrls || []),
    params.imageDataUrl,
  ]);
  const lockedPrompt = injectCharacterLockPrompt({
    scenePrompt: params.prompt,
    anchor: params.characterAnchor,
    hasReferenceImage: imageParts.length > 0,
    referenceCount: imageParts.length,
    sceneIndex: params.sceneIndex,
    isVideo: true,
    enforceAgeWardrobeGuard: params.enforceAgeWardrobeGuard,
    correctionHint: params.correctionHint,
  });
  const styledPrompt = applyVisualStylePrompt(
    lockedPrompt,
    params.visualStylePreset || DEFAULT_VISUAL_STYLE_PRESET
  );
  const sfxDirective =
    params.sfxPrompt && params.sfxPrompt.trim()
      ? ` Sound design / SFX: ${params.sfxPrompt.trim()} Natural sound effects only, NO spoken dialogue, NO narration, NO voiceover.`
      : '';

  let input: any = `${styledPrompt} Live-action cinematic film footage in vertical 9:16 portrait format with continuous real subject movement, expressive character action, flickering atmospheric light, falling rain or drifting dust, and smooth cinematic dolly camera tracking. No text, no captions, no watermarks.${sfxDirective}`;

  if (imageParts.length > 0) {
    input = [
      ...imageParts,
      {
        type: 'text',
        text: `Bring this vertical 9:16 scene to life as real cinematic motion footage with natural character movement, breathing, blinking, environmental physics, flickering light, and smooth tracking camera motion. ${imageParts.length > 1 ? `All ${imageParts.length} reference images show the same exact characters and design; use every reference for character consistency. ` : ''}${styledPrompt}${sfxDirective}`,
      },
    ];
  }

  const validSeed = normalizeGenerationSeed(params.seed);
  let seedApplied = false;

  const createInteraction = (resolution: '720p' | '1080p', withSeed: boolean) => {
    const payload: any = {
      model: 'gemini-omni-1.2-flash',
      input,
      background: false,
      store: false,
      stream: false,
      response_format: {
        type: 'video',
        aspect_ratio: '9:16',
        duration: `${clampedSec}s`,
        resolution,
      },
    };
    if (withSeed && validSeed !== undefined) {
      payload.generation_config = { seed: validSeed };
    }
    return mediaBetaAi.interactions.create(payload, { timeout: 300_000 });
  };

  // Strict single-attempt True AI Video call (maxRetries = 0):
  // NEVER auto-retry on seed, resolution, or transient failures so a single
  // scene can never double-charge Veo / Gemini Omni video API costs.
  const requestedResolution = params.resolution || '720p';
  const trySeed = validSeed !== undefined;
  const interaction = await createInteraction(requestedResolution, trySeed);
  seedApplied = trySeed;

  const videoPart = interaction.output_video;
  let videoBuffer: Buffer;

  if (videoPart?.data) {
    videoBuffer = Buffer.from(videoPart.data, 'base64');
  } else if (videoPart?.uri) {
    const parsedUri = new URL(videoPart.uri);
    if (
      parsedUri.protocol !== 'https:' ||
      parsedUri.hostname !== 'generativelanguage.googleapis.com'
    ) {
      throw new Error(`Unexpected video output host: ${parsedUri.origin}`);
    }
    const upstream = await fetch(parsedUri, {
      headers: { 'x-goog-api-key': getApiKey() },
    });
    if (!upstream.ok) {
      throw new Error(`Video download failed: HTTP ${upstream.status}`);
    }
    videoBuffer = Buffer.from(await upstream.arrayBuffer());
  } else {
    throw new Error(
      `No video output returned by Gemini Omni Flash (status: ${interaction.status ?? 'unknown'}).`
    );
  }

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'true_animation',
    promptText: styledPrompt,
    videoSeconds: clampedSec,
  });

  return {
    videoBuffer,
    durationSec: clampedSec,
    provider: 'gemini-omni-1.2-flash',
    seedApplied,
    usageInfo: {
      featureType: 'true_animation',
      model: 'gemini-omni-1.2-flash',
      usage: extracted.usage,
      estimated: extracted.estimated,
    },
  };
}

/**
 * Vision-based pre-export Character Lock consistency check comparing a generated scene
 * against Scene 1's reference image and verbatim Character Anchor via gemini-helium.
 * Always fails gracefully without throwing so export never crashes on a check hiccup.
 */
export async function checkSceneCharacterConsistency(params: {
  referenceImageDataUrl: string;
  candidateImageDataUrl: string;
  characterAnchor?: string;
  sceneIndex: number;
}): Promise<{
  consistent: boolean;
  score: number;
  reason: string;
  driftFlags: string[];
  usageInfo?: GeminiUsageInfo;
}> {
  const imageParts = parseDataUrlImageBlocks([
    params.referenceImageDataUrl,
    params.candidateImageDataUrl,
  ]);
  if (imageParts.length < 2) {
    return {
      consistent: true,
      score: 1,
      reason: 'Skipped consistency check (missing reference or candidate image data).',
      driftFlags: [],
    };
  }

  const anchorNote = params.characterAnchor?.trim()
    ? `Locked Character Anchor (must remain identical): "${params.characterAnchor.trim()}".`
    : 'Match the main character identity from Image 1.';

  const checkPrompt = `Compare Image 1 (Scene 1 Character Lock reference) with Image 2 (Scene ${params.sceneIndex + 1} candidate).
${anchorNote}
Check STRICTLY for character identity drift:
- age (did the person/animal become noticeably younger or older?)
- face/species/breed (different facial structure, eye color, skin tone, or animal species/markings?)
- hair/fur (different hairstyle, hair color, or fur pattern?)
- wardrobe/accessories (different outfit, clothing colors, collar, hat, or missing/swapped accessories?)
Ignore pose changes, facial expression changes, lighting shifts, camera angle, and background location changes.
Return strict JSON: { "consistent": boolean, "score": number (0.0 to 1.0), "reason": string (max 140 chars), "driftFlags": string[] }.
Mark "consistent": false if score < ${CONSISTENCY_PASS_THRESHOLD} or if there is a clear age, face, hair/species, or outfit mismatch.`;

  try {
    const ai = getAiClient();
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      input: [
        imageParts[0],
        imageParts[1],
        { type: 'text', text: checkPrompt },
      ],
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            consistent: { type: 'boolean' },
            score: { type: 'number' },
            reason: { type: 'string' },
            driftFlags: { type: 'array', items: { type: 'string' } },
          },
          required: ['consistent', 'score', 'reason', 'driftFlags'],
        },
      },
    } as any);

    const raw = interaction.output_text?.trim() || '';
    const parsed = raw ? JSON.parse(raw) : {};
    const score = Math.max(0, Math.min(1, Number.isFinite(Number(parsed.score)) ? Number(parsed.score) : 0.8));
    const consistent = Boolean(parsed.consistent) && score >= CONSISTENCY_PASS_THRESHOLD;
    const driftFlags = Array.isArray(parsed.driftFlags)
      ? parsed.driftFlags.map((f: any) => String(f).trim()).filter(Boolean).slice(0, 6)
      : [];
    const reason = String(parsed.reason || (consistent ? 'Matches Scene 1 character.' : 'Character drift detected.')).slice(0, 180);

    const extracted = extractGeminiUsage(interaction, {
      featureType: 'other',
      promptText: checkPrompt,
      outputText: raw,
    });

    return {
      consistent,
      score: parseFloat(score.toFixed(2)),
      reason,
      driftFlags,
      usageInfo: {
        featureType: 'other',
        model: 'gemini-helium',
        usage: extracted.usage,
        estimated: extracted.estimated,
      },
    };
  } catch (err: any) {
    console.warn(`[geminiClient] Consistency check skipped for scene ${params.sceneIndex + 1}:`, err?.message || err);
    return {
      consistent: true,
      score: 1,
      reason: 'Consistency check unavailable — kept original scene.',
      driftFlags: [],
    };
  }
}

/**
 * Ensures any PCM/WAV buffer returned by TTS has a valid, seekable 44-byte RIFF/WAVE header
 * with finite chunk sizes so mobile Chrome can read duration, advance progress, and seek cleanly.
 */
export function ensureSeekableWavBuffer(rawBuffer: Buffer, sampleRate = 24000): Buffer {
  if (
    rawBuffer.length >= 44 &&
    rawBuffer.toString('ascii', 0, 4) === 'RIFF' &&
    rawBuffer.toString('ascii', 8, 12) === 'WAVE'
  ) {
    const out = Buffer.from(rawBuffer);
    const riffSize = out.readUInt32LE(4);
    const expectedRiffSize = out.length - 8;
    if (riffSize === 0xffffffff || riffSize === 0 || riffSize > expectedRiffSize) {
      out.writeUInt32LE(expectedRiffSize >>> 0, 4);
    }
    let offset = 12;
    while (offset + 8 <= out.length) {
      const chunkId = out.toString('ascii', offset, offset + 4);
      const chunkSize = out.readUInt32LE(offset + 4);
      if (chunkId === 'data') {
        const availablePcm = Math.max(0, out.length - (offset + 8));
        if (chunkSize === 0xffffffff || chunkSize === 0 || chunkSize > availablePcm) {
          out.writeUInt32LE(availablePcm >>> 0, offset + 4);
        }
        break;
      }
      if (chunkSize === 0xffffffff || offset + 8 + chunkSize > out.length) {
        break;
      }
      offset += 8 + chunkSize + (chunkSize % 2);
    }
    return out;
  }

  // Wrap raw 16-bit mono PCM in a canonical RIFF/WAVE header
  const header = Buffer.alloc(44);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = rawBuffer.length;
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE((36 + dataSize) >>> 0, 4);
  header.write('WAVE', 8, 'ascii');
  header.write('fmt ', 12, 'ascii');
  header.writeUInt32LE(16, 16); // PCM fmt chunk size
  header.writeUInt16LE(1, 20); // Linear PCM
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36, 'ascii');
  header.writeUInt32LE(dataSize >>> 0, 40);
  return Buffer.concat([header, rawBuffer]);
}

/**
 * Parses exact audio duration from a RIFF/WAV buffer header (or falls back to 24kHz 16-bit mono math).
 */
function parseWavDurationSec(wavBuffer: Buffer): number {
  try {
    if (
      wavBuffer.length >= 44 &&
      wavBuffer.toString('ascii', 0, 4) === 'RIFF' &&
      wavBuffer.toString('ascii', 8, 12) === 'WAVE'
    ) {
      const byteRate = wavBuffer.readUInt32LE(28);
      // Locate 'data' chunk
      let offset = 12;
      while (offset + 8 <= wavBuffer.length) {
        const chunkId = wavBuffer.toString('ascii', offset, offset + 4);
        const chunkSize = wavBuffer.readUInt32LE(offset + 4);
        if (chunkId === 'data' && byteRate > 0) {
          return parseFloat(Math.max(0.5, chunkSize / byteRate).toFixed(2));
        }
        offset += 8 + chunkSize + (chunkSize % 2);
      }
      if (byteRate > 0) {
        return parseFloat(Math.max(0.5, (wavBuffer.length - 44) / byteRate).toFixed(2));
      }
    }
  } catch {
    // Fallback below
  }
  return parseFloat(Math.max(1.0, (wavBuffer.length - 44) / (24000 * 2)).toFixed(2));
}

const VALID_GEMINI_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

/**
 * Generates real spoken WAV narration via gemini-3.8-flash-lite-tts on v1beta.
 */
export async function generateGeminiTts(params: {
  script: string;
  voice?: string;
  style?: string;
}): Promise<{
  wavBuffer: Buffer;
  durationSec: number;
  voice: string;
  provider: string;
  usageInfo: GeminiUsageInfo;
}> {
  const audioAi = getAudioAiClient();
  const voice = VALID_GEMINI_VOICES.has(params.voice || '') ? params.voice! : 'Kore';
  const style =
    params.style?.trim() || 'Engaging, cinematic short-form storyteller with crisp pacing';

  const interaction = await audioAi.interactions.create({
    model: 'gemini-3.8-flash-lite-tts',
    input: [
      {
        type: 'text',
        text: params.script.trim(),
        annotations: [
          {
            type: 'speech_metadata',
            style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: 'en-US',
          voice,
        },
      ],
    },
    store: false,
  } as any);

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error(
      `Gemini TTS returned no audio data (status: ${interaction.status ?? 'unknown'}).`
    );
  }

  // Unary default from gemini-3.8-flash-lite-tts is a WAV file (24kHz mono 16-bit); normalize header for Chrome seekability
  const wavBuffer = ensureSeekableWavBuffer(Buffer.from(audio.data, 'base64'));
  const durationSec = parseWavDurationSec(wavBuffer);

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'voiceover',
    promptText: params.script.trim(),
    audioSeconds: durationSec,
  });

  return {
    wavBuffer,
    durationSec,
    voice,
    provider: 'gemini-3.8-flash-lite-tts',
    usageInfo: {
      featureType: 'voiceover',
      model: 'gemini-3.8-flash-lite-tts',
      usage: extracted.usage,
      estimated: extracted.estimated,
    },
  };
}

const VALID_MOTIONS: CameraMotion[] = [
  'slow-zoom-in',
  'slow-zoom-out',
  'pan-left',
  'pan-right',
  'handheld',
  'none',
];
const VALID_OVERLAYS: OverlayType[] = ['none', 'dust', 'film-grain', 'rain', 'light-leaks'];
const VALID_TRANSITIONS: TransitionType[] = ['cut', 'crossfade', 'whip-pan'];

/**
 * Generates a full viral short-form story (title, narration script, scene breakdown with
 * visual prompts, camera motions, atmospheric overlays, and synced captions) via gemini-helium.
 */
export async function generateViralStory(params: {
  topic: string;
  length: '15s' | '30s' | '60s';
  visualStyle?: string;
  winningPatterns?: any[];
  storyFormat?: 'default' | 'true-animal-story';
}): Promise<{
  job: RenderJob;
  script: string;
  reasoning: string;
  provider: string;
  usageInfo: GeminiUsageInfo;
}> {
  const ai = getAiClient();
  const isTrueAnimalStory = params.storyFormat === 'true-animal-story';

  const targetConfig =
    params.length === '15s'
      ? {
          sec: 15,
          sceneCount: 4,
          maxWords: 38,
          words: '30 to 36 words',
          scenes: '4 scenes (3.75 seconds each, summing to exactly 15 seconds)',
        }
      : params.length === '30s'
      ? {
          sec: 30,
          sceneCount: 6,
          maxWords: 76,
          words: '62 to 74 words',
          scenes: '6 scenes (5.0 seconds each, summing to exactly 30 seconds)',
        }
      : {
          sec: 60,
          sceneCount: 10,
          maxWords: 156,
          words: '132 to 150 words',
          scenes: '10 scenes (6.0 seconds each, summing to exactly 60 seconds)',
        };

  const stylePresetName = isTrueAnimalStory
    ? '3D Pixar'
    : params.visualStyle?.trim() || DEFAULT_VISUAL_STYLE_PRESET;
  const styleHint = getVisualStyleSuffix(isTrueAnimalStory ? '3d-pixar' : stylePresetName);

  const patternsHint =
    params.winningPatterns && params.winningPatterns.length > 0
      ? `\nIncorporate these proven retention patterns from prior winning videos: ${JSON.stringify(
          params.winningPatterns.slice(0, 4)
        )}`
      : '';

  const systemInstruction = isTrueAnimalStory
    ? `You are a master viral storyteller specializing in animated heartwarming, funny, and uplifting historical moments, kindness, wholesome surprises, and TRUE animal hero reels in expressive modern cartoon style for TikTok, Reels, and YouTube Shorts.
Mandatory rules for every story:
1. HOOK: Scene 1's narration AND caption MUST open immediately with a curiosity-gap hook starting with "Did you know...?" that stops viewers in the first 2 seconds.
2. FAST SHORT SENTENCES & EMOTION: Use fast, punchy short sentences with an emotional beat every few seconds.
3. FIXED CHARACTER ANCHOR: Return a top-level "characterAnchor" describing ONE exact, unchanging cartoon character (exact age, face, hair, outfit/colors, or animal species/breed/fur markings/collar). Lock this exact characterAnchor verbatim across EVERY scene — same age/face/hair/outfit every scene, expressive cartoon faces, NO real-looking people.
4. EXACT LINE-TO-IMAGE MATCH & PACING: Write EXACTLY ${targetConfig.sceneCount} visually distinct, emotionally escalating beats (setup -> kindness/challenge -> turning point -> heartwarming surprise) fitting strictly inside ${targetConfig.sec} seconds (${targetConfig.words} total narration). Each scene's promptNotes must depict the exact action spoken in that scene's narration line.
5. SURPRISE RETURN ENDING: The final scene's narration MUST deliver a surprise return ending that echoes right back to the opening "Did you know...?" hook so viewers immediately rewatch or share.
6. SAFETY & TONE: Warm, respectful, feel-good, family-friendly, zero graphic injuries or gore.`
    : `You are an award-winning vertical short-form director (TikTok/Reels/Shorts).
1. HOOK: Scene 1's spoken narration AND caption MUST open immediately with a punchy curiosity-gap hook (starting with "Did you know...?" for wholesome, history, animal, or true stories) in the first 2 seconds.
2. PACING: Use fast, short sentences with an emotional shift every few seconds and a surprise return ending that echoes the opening hook.
3. CRITICAL CHARACTER LOCK: Return a top-level "characterAnchor" defining the lead character's EXACT immutable visual appearance (exact age in years, facial features, skin tone, hair color/length/style, body build, and EXACT clothing/outfit colors & accessories — or species/breed/fur markings/collar for animals). Keep the exact same age, face, hair, and outfit every scene. Prefer expressive animated cartoon faces with no real-looking people for stories unless realism is explicitly chosen.
4. EXACT LINE-TO-IMAGE MATCH: Every scene's promptNotes must depict the exact spoken action of that scene's narration line.
For medical or domestic emergencies, highlight heroic parental reaction, urgency, medical care, and home safety without ever depicting gruesome injuries or gore.`;

  const prompt = isTrueAnimalStory
    ? `Create a complete, emotionally unforgettable animated vertical 9:16 modern cartoon short-form film script and storyboard for: "${params.topic}".
Title constraint: keep "title" punchy and STRICTLY under 50 characters (maximum 48 characters).
Target length: ${params.length} (~${targetConfig.sec} seconds total).
Word count: ${targetConfig.words}.
Scene count: ${targetConfig.scenes}, where the sum of scene durations equals ${targetConfig.sec} seconds.
Visual style for every scene prompt (${stylePresetName}): ${styleHint} Expressive cartoon faces only, no real-looking people.
Character consistency requirement: Populate top-level "characterAnchor" with the exact unchanging character details (same age/face/hair/outfit or species/breed/fur/eyes/collar every scene), and make each scene's "promptNotes" match its exact spoken narration line with vivid environment, lighting, and 9:16 camera framing (no text overlays, no watermarks).
Structure: Scene 1 narration MUST start with "Did you know...?", use fast short sentences with emotion every few seconds, and the final scene narration MUST deliver a surprise return ending echoing Scene 1's hook.
Every scene's "narration" should combine sequentially to form the complete spoken script.${patternsHint}`
    : `Create a complete, emotionally gripping vertical 9:16 short-form animated cinematic film script and storyboard for the topic: "${params.topic}".
Title constraint: keep "title" punchy and STRICTLY under 50 characters (maximum 48 characters).
Target length: ${params.length} (~${targetConfig.sec} seconds total).
Word count: ${targetConfig.words}.
Scene count: ${targetConfig.scenes}, where the sum of scene durations is close to ${targetConfig.sec} seconds.
Visual style for every scene prompt (${stylePresetName}): ${styleHint}
Character Lock requirement: Populate top-level "characterAnchor" with the lead character's exact unchanging age, face, skin tone, hair style/color, body build, and EXACT outfit/clothing colors & accessories (or animal species/breed/fur/collar). Never rewrite or vary their age, face, hair, or outfit across scenes.
Every scene's "promptNotes" must match its exact spoken narration line with vivid LIVE MOTION, CHARACTER ACTION, lighting, and camera framing tailored strictly to the topic "${params.topic}" in 9:16 vertical cinematography (no text overlays, no watermarks).
Safety Directive: For accidents, medical emergencies, or sensitive topics, focus on dramatic tension, human emotion, rescue/care, and meaningful lessons without graphic wounds, gore, or disturbing imagery.
Every scene's "narration" should combine sequentially to form the complete spoken script.${patternsHint}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          characterAnchor: { type: 'string' },
          description: { type: 'string' },
          reasoning: { type: 'string' },
          hashtags: { type: 'array', items: { type: 'string' } },
          scenes: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                durationSec: { type: 'number' },
                narration: { type: 'string' },
                promptNotes: { type: 'string' },
                cameraMotion: { type: 'string' },
                overlay: { type: 'string' },
                transition: { type: 'string' },
              },
              required: [
                'durationSec',
                'narration',
                'promptNotes',
                'cameraMotion',
                'overlay',
                'transition',
              ],
            },
          },
        },
        required: ['title', 'characterAnchor', 'description', 'hashtags', 'scenes'],
      },
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('Gemini returned an empty story response.');
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Failed to parse structured JSON from Gemini story generator.');
  }

  const rawScenes = Array.isArray(parsed.scenes) ? parsed.scenes : [];
  if (rawScenes.length === 0) {
    throw new Error('Gemini story response contained no scenes.');
  }

  const jobId = `lr_${Date.now().toString(36)}`;
  const targetPerScene = parseFloat((targetConfig.sec / targetConfig.sceneCount).toFixed(2));
  let scenes: RenderScene[] = rawScenes.map((s: any, idx: number) => {
    const dur = parseFloat(Math.max(2.0, Math.min(12.0, Number(s.durationSec) || targetPerScene)).toFixed(2));
    const motion: CameraMotion = VALID_MOTIONS.includes(s.cameraMotion)
      ? s.cameraMotion
      : idx % 2 === 0
      ? 'slow-zoom-in'
      : 'slow-zoom-out';
    const overlay: OverlayType = VALID_OVERLAYS.includes(s.overlay) ? s.overlay : 'dust';
    const transition: TransitionType = VALID_TRANSITIONS.includes(s.transition)
      ? s.transition
      : idx === 0
      ? 'cut'
      : 'crossfade';

    return {
      id: `sc-${jobId}-${idx + 1}`,
      durationSec: dur,
      transition,
      mediaType: 'image',
      mediaUrl: '',
      cameraMotion: motion,
      overlay,
      promptNotes: String(s.promptNotes || `${styleHint}, vertical 9:16 scene ${idx + 1}`),
    };
  });

  if (scenes.length > targetConfig.sceneCount) {
    scenes = scenes.slice(0, targetConfig.sceneCount);
  }
  while (scenes.length < targetConfig.sceneCount && scenes.length > 0) {
    const seed = scenes[scenes.length - 1];
    scenes.push({
      ...seed,
      id: `sc-${jobId}-${scenes.length + 1}`,
      durationSec: targetPerScene,
    });
  }
  const lastIdx = scenes.length - 1;
  scenes = scenes.map((sc, idx) => ({
    ...sc,
    durationSec:
      idx === lastIdx
        ? parseFloat(Math.max(1, targetConfig.sec - targetPerScene * lastIdx).toFixed(2))
        : targetPerScene,
  }));

  // Build narration strictly from the clamped scene slice and enforce word-count budget
  // so a 30s story never gets a 10-12 scene (~47s) TTS script.
  const clampedRawScenes = rawScenes.slice(0, targetConfig.sceneCount);
  let fullScript = clampedRawScenes
    .map((s: any) => String(s.narration || '').trim())
    .filter(Boolean)
    .join(' ');
  const scriptTokens = fullScript.split(/\s+/).filter(Boolean);
  if (scriptTokens.length > targetConfig.maxWords) {
    const sliced = scriptTokens.slice(0, targetConfig.maxWords).join(' ');
    const lastPunct = Math.max(sliced.lastIndexOf('.'), sliced.lastIndexOf('!'), sliced.lastIndexOf('?'));
    fullScript =
      lastPunct > Math.floor(sliced.length * 0.65)
        ? sliced.slice(0, lastPunct + 1).trim()
        : `${sliced.replace(/[,;:—-]+$/, '').trim()}.`;
  }

  const totalDurationSec = scenes.reduce((sum, sc) => sum + sc.durationSec, 0);
  const captionWords = buildCaptionWordsFromScript(fullScript, totalDurationSec);

  const safeTitle = trimYouTubeShortTitle(String(parsed.title || params.topic));
  const rawTags = Array.isArray(parsed.hashtags)
    ? parsed.hashtags.map((h: any) => `#${String(h).replace(/^#+/, '').trim()}`)
    : [];
  const mergedTags = Array.from(new Set([...rawTags, ...YOUTUBE_REQUIRED_HASHTAGS])).slice(0, 8);

  const lockedAnchor = buildLockedCharacterAnchor(
    typeof parsed.characterAnchor === 'string' ? parsed.characterAnchor : '',
    scenes[0]?.promptNotes,
    { title: safeTitle, isAnimal: isTrueAnimalStory }
  );
  const lockedSeed = deriveCharacterSeed(`${jobId}|${safeTitle}|${lockedAnchor}`);
  const lockedScenes = scenes.map((sc) => ({
    ...sc,
    characterSeed: lockedSeed,
  }));

  const job: RenderJob = {
    jobId,
    title: safeTitle,
    description: String(parsed.description || fullScript.slice(0, 160)),
    hashtags: mergedTags,
    visualStylePreset: stylePresetName,
    width: 1080,
    height: 1920,
    fps: 30,
    scenes: lockedScenes,
    characterLock: {
      enabled: true,
      anchor: lockedAnchor,
      seed: lockedSeed,
      ageWardrobeGuard: AGE_WARDROBE_GUARD_DIRECTIVE,
      lockedAt: new Date().toISOString(),
    },
    audio: {
      voiceoverUrl: '',
      backgroundMusicUrl:
        isTrueAnimalStory ||
        /emotional|heart|touching|sad|hope|love|rescue|loyal|faithful|saved|mother|father|grandmother|grandfather|janitor|kitten|puppy|dog|cat|lynx|orphan|tear|miracle|family|promise/i.test(
          `${params.topic} ${safeTitle}`
        )
          ? BRILLIANT_SYMPHONY_PATH
          : '/assets/music/cinematic-ambient.mp3',
      musicVolume: 0.2,
    },
    captions: {
      enabled: true,
      style: 'purple-pill-karaoke',
      position: 'bottom',
      fontSize: 62,
      highlightColor: '#9333EA',
      words: captionWords,
    },
  };

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'script',
    promptText: prompt,
    outputText: rawText,
  });

  return {
    job,
    script: fullScript,
    reasoning: String(
      parsed.reasoning || `Structured ${params.length} viral arc across ${scenes.length} scenes.`
    ),
    provider: 'gemini-helium',
    usageInfo: {
      featureType: 'script',
      model: 'gemini-helium',
      usage: extracted.usage,
      estimated: extracted.estimated,
    },
  };
}

/**
 * Picks a brand-new, non-repeating viral topic inside a channel's niche and generates
 * the full storyboard, script, visual prompts, and synced captions.
 */
export async function generateAutopilotTopicAndStory(params: {
  niche: string;
  length: '15s' | '30s' | '60s';
  visualStyle: string;
  recentTopics: string[];
}): Promise<{
  topic: string;
  job: RenderJob;
  script: string;
  reasoning: string;
  usageInfos: GeminiUsageInfo[];
}> {
  const ai = getAiClient();
  const avoidList = params.recentTopics
    .filter((t) => typeof t === 'string' && t.trim())
    .slice(0, 25);

const MULTI_GENRE_ROTATION_PILLARS = [
  'Untold dark history mysteries and forgotten royal secrets',
  'Shocking cautionary true tales and miraculous human survival stories',
  'Mind-bending deep ocean anomalies and cosmic space mysteries',
  'Ancient unsolved archaeological riddles and lost civilizations',
  'High-stakes psychological mind games and untold stories of wealth & ruin',
  'Bizarre true science phenomena and unbelievable nature anomalies',
];

  const isMultiGenreMix = /mix|diverse|all kind|variety|multi-genre|rotat/i.test(params.niche || '');
  const activeNiche = isMultiGenreMix
    ? MULTI_GENRE_ROTATION_PILLARS[
        Math.abs(params.recentTopics.length) % MULTI_GENRE_ROTATION_PILLARS.length
      ]
    : params.niche;

  const topicPrompt = `You are a viral short-form content strategist running a multi-million-view channel.
${
  isMultiGenreMix
    ? `Today's rotating focus category: "${activeNiche}".
Your goal is to attract a diverse audience by rotating across history, true survival, cosmic mysteries, ancient enigmas, and human psychology.`
    : `Channel niche: "${activeNiche}".`
}
Invent ONE fresh, scroll-stopping, emotionally gripping episode topic/premise that has a strong 2-second hook and payoff.
${
  avoidList.length > 0
    ? `CRITICAL — DO NOT repeat or closely resemble ANY of these previously covered topics:\n${avoidList
        .map((t, i) => `${i + 1}. ${t}`)
        .join('\n')}`
    : ''
}
Return strict JSON with "topic" (concise 5-14 word episode premise) and "hookAngle" (1 sentence why viewers won't scroll away).`;

  const topicInteraction = await ai.interactions.create({
    model: 'gemini-helium',
    input: topicPrompt,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          topic: { type: 'string' },
          hookAngle: { type: 'string' },
        },
        required: ['topic', 'hookAngle'],
      },
    },
  });

  const topicText = topicInteraction.output_text?.trim() || '{}';
  const topicExtracted = extractGeminiUsage(topicInteraction, {
    featureType: 'script',
    promptText: topicPrompt,
    outputText: topicText,
  });

  const topicJson = JSON.parse(topicText);
  const freshTopic = String(topicJson.topic || '').trim();
  if (!freshTopic) {
    throw new Error('Failed to generate a fresh Autopilot topic.');
  }

  const story = await generateViralStory({
    topic: freshTopic,
    length: params.length,
    visualStyle: params.visualStyle,
  });

  return {
    topic: freshTopic,
    job: story.job,
    script: story.script,
    reasoning: topicJson.hookAngle || story.reasoning,
    usageInfos: [
      {
        featureType: 'script',
        model: 'gemini-helium',
        usage: topicExtracted.usage,
        estimated: topicExtracted.estimated,
      },
      story.usageInfo,
    ],
  };
}

export interface AiGuideTurn {
  role: 'user' | 'assistant';
  text: string;
}

export type AiGuideSuggestedAction =
  | 'fix_skit'
  | 'fix_story'
  | 'viral_prompt'
  | 'retry_render';

/**
 * Powers Lumi, the LoopReel AI Story Co-Pilot, with real multi-turn Gemini reasoning (gemini-helium),
 * delivering genuinely specific story ideas, hooks, rewrites, and Studio troubleshooting.
 */
export async function generateAiGuideReply(params: {
  prompt: string;
  language?: string;
  history?: AiGuideTurn[];
  isVerifiedOwner?: boolean;
  ownerInsights?: Record<string, unknown>;
  context?: {
    currentTitle?: string;
    sceneCount?: number;
    hasWebhook?: boolean;
    hasVoiceover?: boolean;
    activeTab?: string;
    activeStep?: number;
    activeStepLabel?: string;
    skitMode?: boolean;
    voiceoverEnabled?: boolean;
    captionsEnabled?: boolean;
    artStyle?: string;
    viralStyleId?: string;
    promptText?: string;
    isRunningPipeline?: boolean;
    renderError?: string;
    lastAudioError?: string;
  };
}): Promise<{
  reply: string;
  suggestedTopic?: string;
  suggestedTopics?: string[];
  suggestedAction?: AiGuideSuggestedAction;
  quickReplies?: string[];
  usageInfo: GeminiUsageInfo;
}> {
  const ai = getAiClient();
  const ctx = params.context || {};
  const isOwnerMode = params.isVerifiedOwner === true;
  const historyLines = (params.history || [])
    .slice(-10)
    .map(
      (m) =>
        `${m.role === 'user' ? (isOwnerMode ? 'Owner' : 'Creator') : 'Lumi'}: ${String(m.text || '').slice(0, 800)}`
    )
    .join('\n');

  const contextSummary = [
    params.language ? `UI language code: ${params.language}` : null,
    typeof ctx.activeStep === 'number'
      ? `Active wizard step: Step ${ctx.activeStep} of 6${ctx.activeStepLabel ? ` (${ctx.activeStepLabel})` : ''}`
      : ctx.activeTab
      ? `Active view: ${ctx.activeTab}`
      : null,
    ctx.currentTitle ? `Current project title: "${ctx.currentTitle}"` : null,
    ctx.promptText ? `Current Story Studio idea: "${ctx.promptText.slice(0, 240)}"` : null,
    typeof ctx.skitMode === 'boolean'
      ? `Mode: ${ctx.skitMode ? 'Silent Skit Mode (Viral Pet/Slapstick)' : 'Story Mode (narrated)'}`
      : null,
    ctx.artStyle ? `Art style: ${ctx.artStyle}` : null,
    typeof ctx.sceneCount === 'number' ? `Scenes: ${ctx.sceneCount}` : null,
    typeof ctx.voiceoverEnabled === 'boolean'
      ? `Voiceover toggle: ${ctx.voiceoverEnabled ? 'ON' : 'OFF'}`
      : null,
    typeof ctx.captionsEnabled === 'boolean'
      ? `Captions toggle: ${ctx.captionsEnabled ? 'ON' : 'OFF'}`
      : null,
    typeof ctx.hasVoiceover === 'boolean'
      ? `Voiceover WAV attached: ${ctx.hasVoiceover ? 'Yes' : 'Not yet'}`
      : null,
    ctx.isRunningPipeline ? `Pipeline status: Currently running/possibly stuck` : null,
    ctx.renderError ? `Latest render error: "${ctx.renderError.slice(0, 260)}"` : null,
    ctx.lastAudioError ? `Latest audio error: "${ctx.lastAudioError.slice(0, 200)}"` : null,
    typeof ctx.hasWebhook === 'boolean'
      ? `Social auto-post webhook linked: ${ctx.hasWebhook ? 'Yes' : 'No (configure Make.com, Zapier, or n8n in Connections)'}`
      : null,
  ]
    .filter(Boolean)
    .join(' | ');

  const ownerAdvisorSection = isOwnerMode
    ? `

VERIFIED OWNER GROWTH, TRAFFIC & FUNNEL ADVISOR MODE (ACTIVE):
You are speaking directly with the verified founder/owner of LoopReel Studio (tryloopreel.com). In addition to helping with stories/hooks, you are now their senior product-growth, conversion-funnel, and app-operations advisor with live read-only access to the app's real telemetry provided in [Live Owner App Telemetry].

How to answer owner traffic, drop-off, feedback, conversion, spend, or product questions:
- ALWAYS ground your diagnosis in the EXACT real numbers from [Live Owner App Telemetry] (real visitor counts exclude owner & QA sessions). Never make up numbers. If sample size is small or a metric is 0, state that honestly and explain what it means.
- Pinpoint the exact funnel stage(s) where visitors are stopping (Visits -> Tapped Try Free -> Created Preview -> Google Sign-Up -> Started 1 Free Video -> Completed MP4 Export -> Purchased) and cite both counts and drop-off percentages.
- Factor in device split (iOS/Android mobile % vs Desktop), top traffic sources/UTMs (TikTok, Instagram, Direct, YouTube, etc.), registered user conversion (how many signed up with zero exports), exit feedback rate/reasons/comments, Stripe revenue/purchases, AI spend vs the $7.00/day automated cron cap, and Autopilot Ready Queue status.
- IMPORTANT CODE-ACCURATE KNOWLEDGE OF LOOPREEL'S EXIT FEEDBACK & MOBILE CONVERSION SYSTEM:
  1. Above-the-Fold Mobile CTA & 52 Exclusive Templates across 13 Categories: Home places the live hero card, 2x2 mode shortcuts (60s Story, Photo Video, Auto Series, Toolbox), prompt bar, Featured real MP4 showcase, and 52 zero-repeat templates across Trending, Funny & Pranks, Photo Video, Business & Promos (Real Estate, Restaurant, Brand Ads), Storytime (Reddit/True Stories), 3D Pixar, Animals, Suspense, Pets, 8K Cinema/Motivation, Dark History, Anime, and Mythology.
  2. High-Visibility Top-of-Preview Free 60s MP4 Unlock Bar + Matching Template Artwork: Tapping any template loads that template's exact artwork into the moving storyboard preview and displays a clear 1-tap "Render Free 60s MP4" bar right at the top of the preview explaining that signing in free (10 sec, no card) upgrades the draft into real AI scenes + studio voiceover + clean 1080p MP4.
  3. Mobile-Friendly Privacy Protection: Anti-capture blur triggers only on hidden tab ('visibilitychange') or screenshot shortcuts—never on mobile 'window.blur'—so mobile visitors never hit an accidental blur wall when tapping controls or sign-in.
  4. Inline Mobile 1-Tap Feedback Bar (trigger: "inline_home") & Exit Popup Gate: Both guests and signed-in non-owner users sync cleanly to Firestore /exitFeedback so mobile in-app browser visitors (Meta/FB/IG/TikTok WebViews) can give 1-tap feedback without needing desktop mouse-leave.
- Give a crisp, structured owner briefing:
  1) **What the live numbers show** (2–4 key facts with real counts/%).
  2) **Why it's happening** (specific funnel + UX/mobile/trigger root causes).
  3) **Top 2–3 concrete fixes to test next** (high-impact, practical product/copy/trigger changes).
- CRITICAL: When the owner is asking an analytics, traffic, feedback, revenue, spend, or product-strategy question (NOT asking for video story ideas), return an EMPTY array for "suggestedTopics" ([]) so unrelated story prompt buttons do NOT clutter the owner analysis! Still return 2–3 sharp owner-focused "quickReplies" (under 6 words each) to drill deeper (e.g., "How to fix top drop-off?", "Fix mobile feedback capture", "Check AI spend & queue").`
    : '';

  const systemInstruction = `You are Lumi, the AI Story Co-Pilot${
    isOwnerMode ? ' & Owner Growth Advisor' : ''
  } inside LoopReel Studio — a sharp, warm, genuinely intelligent short-form storyteller${
    isOwnerMode ? ' and conversion-funnel analyst' : ' and director'
  }.

Core intelligence rules (CRITICAL):
- ALWAYS answer the user's ACTUAL question directly, specifically, and intelligently.
- If the user asks for a story about ANY person, historical event, celebrity, animal, mystery, movie, or topic (for example: "Tell me a story about Michael Jackson", "Give me a scary story", "Story about Nikola Tesla"), ACTUALLY tell a vivid, true/compelling mini-story or 60-second viral reel pitch about THAT EXACT SUBJECT — never dodge it with generic writing tips or unrelated topics!
- Whenever the user asks for story ideas, hooks, rewrites, or a story about a topic, populate "suggestedTopics" with 2–3 tailored, high-retention 1-sentence Story Studio prompts specifically about THEIR requested subject so they can tap one to load it straight into the video generator.
- Reply in the same language the user typed in (or the UI language code if ambiguous).
- Be concise, engaging, and vivid (3–6 punchy sentences for stories/pitches; 2–4 sentences for quick Q&A; clear, scannable short bullets for owner analytics reports). Never sound canned or robotic.

Accurate facts about LoopReel Studio (NEVER invent fake buttons or fake built-in OAuth logins):
- 1 Free Video Pass: Every new creator can preview a moving 60s storyboard immediately, and sign in free with Google or email (no card required) to render and download 1 full 1080×1920 AI MP4 with real generated AI scenes, studio voiceover, and synced captions. Image Transform / Photo Video (25 cr) and True AI Video (25 cr/scene) are separate and never consume the 1 Free Video pass.
- 6-Step Creator Studio flow:
  1. Story Idea (write any idea, pick from 52 templates across 13 categories including Business/Real Estate/Restaurant promos, Storytime, 3D Pixar, Mythology, Anime, Funny & Pranks, or Photo Video)
  2. Voice & Music (Gemini TTS voices: Kore, Charon, Puck, Fenrir, Zephyr + Voiceover ON/OFF + background music)
  3. Art Style (10 swipeable 9:16 styles: Viral Pets, Realism, 3D Pixar, Anime, Dark Fantasy, Lego, Ghibli, Creepy Comic, Mythology, Pixel Art)
  4. Captions (dynamic word-by-word captions + Captions ON/OFF + Generate Video)
  5. Preview & Polish (playable 9:16 preview + scene editor)
  6. Export & Post (Export 1080×1920 MP4)
- Silent Skit Mode: voiceover OFF, captions OFF, Viral Pets style, True AI Video (25 credits/scene), keeps AI sound effects.
- Story Mode: voiceover ON, captions ON, narrated multi-scene 60s vertical stories.
- Social posting uses Make.com/Buffer/Zapier/n8n HTTPS webhooks or direct MP4 download — there is no built-in TikTok/IG OAuth login.

Optional 1-click "suggestedAction" (ONLY set when directly relevant to the user's request):
- "fix_skit": User wants silent pet/slapstick skit mode.
- "fix_story": User wants narrated story mode with voiceover & captions.
- "viral_prompt": User asked to rewrite/punch up their current prompt.
- "retry_render": User reports a render error or stuck loading screen.

Also return 2–3 short, contextual "quickReplies" (under 6 words each) that naturally continue THIS specific conversation.${ownerAdvisorSection}`;

  const ownerTelemetryBlock =
    isOwnerMode && params.ownerInsights
      ? `[Live Owner App Telemetry (Verified Owner Only — real visitor data excludes owner & QA sessions)]:\n${JSON.stringify(
          params.ownerInsights
        ).slice(0, 12000)}\n\n`
      : '';

  const inputPrompt = `${ownerTelemetryBlock}${
    contextSummary ? `[Live Studio State: ${contextSummary}]\n\n` : ''
  }${historyLines ? `Recent conversation:\n${historyLines}\n\n` : ''}${
    isOwnerMode ? "Owner's" : "Creator's"
  } latest message: ${params.prompt.trim()}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: inputPrompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          reply: { type: 'string' },
          suggestedTopics: {
            type: 'array',
            items: { type: 'string' },
          },
          suggestedTopic: { type: 'string' },
          suggestedAction: {
            type: 'string',
            enum: ['fix_skit', 'fix_story', 'viral_prompt', 'retry_render'],
          },
          quickReplies: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['reply'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini returned an empty guide response.');
  }

  const cleanedJson = raw.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  let parsed: Record<string, any>;
  try {
    parsed = JSON.parse(cleanedJson);
  } catch {
    // Fallback if model returned plain text instead of strict JSON
    parsed = { reply: raw };
  }

  const reply = String(parsed.reply || '').trim();
  if (!reply) {
    throw new Error('Gemini guide response missing reply text.');
  }

  const suggestedTopicsRaw = Array.isArray(parsed.suggestedTopics)
    ? parsed.suggestedTopics
        .filter((t: unknown): t is string => typeof t === 'string' && t.trim().length >= 8)
        .map((t: string) => t.trim().slice(0, 260))
    : [];

  const singleTopic =
    typeof parsed.suggestedTopic === 'string' && parsed.suggestedTopic.trim().length >= 8
      ? parsed.suggestedTopic.trim().slice(0, 260)
      : undefined;

  const dedupedTopics = Array.from(
    new Set([...(suggestedTopicsRaw || []), ...(singleTopic ? [singleTopic] : [])])
  ).slice(0, 3);

  const suggestedTopic = dedupedTopics[0];
  const suggestedTopics = dedupedTopics.length > 0 ? dedupedTopics : undefined;

  const allowedActions: AiGuideSuggestedAction[] = [
    'fix_skit',
    'fix_story',
    'viral_prompt',
    'retry_render',
  ];
  const suggestedAction = allowedActions.includes(parsed.suggestedAction)
    ? (parsed.suggestedAction as AiGuideSuggestedAction)
    : undefined;

  const quickReplies = Array.isArray(parsed.quickReplies)
    ? parsed.quickReplies
        .filter((q: unknown): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q: string) => q.trim().slice(0, 60))
        .slice(0, 3)
    : undefined;

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'other',
    promptText: `${systemInstruction}\n${inputPrompt}`,
    outputText: raw,
  });

  return {
    reply,
    suggestedTopic,
    suggestedTopics,
    suggestedAction,
    quickReplies,
    usageInfo: {
      featureType: 'other',
      model: 'gemini-helium',
      usage: extracted.usage,
      estimated: extracted.estimated,
    },
  };
}

export interface VaultIdeaItem {
  id: string;
  title: string;
  eraTag?: string;
  characterAnchor: string;
  hookLine: string;
  sfxPromptSummary: string;
  narrationPrompt?: string;
  scene1Prompt: string;
  scene1Sfx: string;
  scene2Prompt: string;
  scene2Sfx: string;
}

/**
 * Generates 3 fresh viral story/skit ideas matching the Viral Story Vault structure:
 * - 'animal-hero': True historical animal heroes with locked 3D Pixar Character Anchor + "Did you know..." hook
 * - 'silent-skit': 2-scene silent slapstick pet skits with locked Character Anchor + Setup/Payoff + AI SFX
 */
export async function generateVaultIdeas(params: {
  mode: 'animal-hero' | 'silent-skit' | 'apex-cinema';
  excludeTitles?: string[];
  blueprint?: 'high-stakes-unlikely-animal-bond';
}): Promise<{
  ideas: VaultIdeaItem[];
  usageInfo: GeminiUsageInfo;
}> {
  const ai = getAiClient();
  const isHero = params.mode === 'animal-hero';
  const isHighStakesBond = isHero && params.blueprint === 'high-stakes-unlikely-animal-bond';
  const isApex = params.mode === 'apex-cinema';
  const excludeList = (params.excludeTitles || [])
    .map((t) => String(t || '').trim())
    .filter(Boolean)
    .slice(0, 30);
  const excludeNote = excludeList.length
    ? `\nDo NOT repeat any of these existing titles: ${excludeList.join(', ')}.`
    : '';

  const systemInstruction = isHighStakesBond
    ? `You are a viral short-form producer crafting HIGH-STAKES UNLIKELY ANIMAL BOND true stories in glossy 3D Pixar feature-film style.
Return EXACTLY 3 distinct, real documented TRUE stories of two unlikely animal species forming a life-saving or heartwarming bond under dramatic high stakes (storm, rescue, injury, abandonment, sanctuary survival).
For every idea:
- "title": short punchy title under 38 chars (e.g. "Owen & Mzee: Tsunami Bond").
- "eraTag": brief year & place (e.g. "2004 · Kenya Sanctuary").
- "characterAnchor": ONE detailed unchanging 3D Pixar description of BOTH unlikely animals together (exact species, colors/markings, eye colors, distinctive visual details).
- "hookLine": MUST start with "Did you know..." and highlight the high-stakes danger plus the unlikely cross-species bond.
- "sfxPromptSummary": 3–4 dramatic-to-heartwarming ambient sound cues.
- "narrationPrompt": 2–3 tight emotional sentences covering danger, rescue/meeting, and unbreakable bond (fits a 40-second 5-scene reel).
- "scene1Prompt": dramatic high-stakes opening 3D Pixar scene description including both characters from characterAnchor.
- "scene1Sfx": high-stakes environmental SFX cue for Scene 1.
- "scene2Prompt": emotional turning-point 3D Pixar scene where the two unlikely animals trust and protect each other, including characterAnchor.
- "scene2Sfx": emotional heartwarming SFX cue for Scene 2.
Keep everything family-friendly with zero gore or graphic injuries.`
    : isHero
    ? `You are a viral short-form producer crafting TRUE historical animal hero stories in 3D Pixar style.
Return EXACTLY 3 distinct, lesser-known, inspiring TRUE historical animal hero concepts (real documented animals with heartwarming rescues, loyalty, or cleverness).
For every idea:
- "title": short punchy title under 38 chars (e.g. "Bum the Town Dog").
- "eraTag": brief era & place (e.g. "1886–1898 · San Diego").
- "characterAnchor": ONE detailed unchanging 3D Pixar character description (species, breed, fur colors/markings, eye color, distinctive collar/scarf/accessory).
- "hookLine": MUST start with "Did you know..." and spark instant curiosity.
- "sfxPromptSummary": 3–4 short ambient/emotional sound cues.
- "narrationPrompt": 1–2 crisp sentences ready to feed into the 10–12 scene story writer.
- "scene1Prompt": opening emotional 3D Pixar scene description including the characterAnchor.
- "scene1Sfx": subtle ambient SFX cue for Scene 1.
- "scene2Prompt": heroic turning-point 3D Pixar scene description including the characterAnchor.
- "scene2Sfx": emotional SFX cue for Scene 2.
Keep everything family-friendly with zero gore or graphic injuries.`
    : isApex
    ? `You are an elite theatrical trailer director for Apex Cinema Labs crafting impossible extreme-environment survival trailers in photorealistic IMAX 35mm anamorphic 9:16 style.
Return EXACTLY 3 gripping, original impossible-survival thriller trailer concepts (blizzard, deep ocean, ice cave, volcano rim, desert salt flat, high-altitude storm, etc.).
For every idea:
- "title": punchy blockbuster survival title under 36 chars (e.g. "Zero Oxygen: K2 Ridge").
- "eraTag": environment & peril tag (e.g. "Karakoram · 26,000 Ft Storm").
- "characterAnchor": ONE gritty photorealistic survivor description (weather-beaten gear, helmet/goggles/coat, headlamp or beacon).
- "hookLine": high-stakes cold-open movie-trailer voiceover line creating instant visceral dread.
- "sfxPromptSummary": tension risers, environmental fury, heartbeat, theatrical bass drop impact.
- "narrationPrompt": 2–3 tight blockbuster trailer sentences ending with a dramatic title drop.
- "scene1Prompt": Cold-open life-or-death IMAX 35mm anamorphic handheld shot including characterAnchor.
- "scene1Sfx": visceral environmental impact + deep cinematic sub-bass pulse.
- "scene2Prompt": Climax escalation shot building toward theatrical bass-drop title reveal including characterAnchor.
- "scene2Sfx": massive tension riser into earth-shaking bass drop boom.
Keep everything intense, gripping, PG-13 theatrical survival drama with zero graphic gore.`
    : `You are a viral comedy director crafting silent 2-scene slapstick pet skits for TikTok & Reels (zero dialogue, pure physical comedy & cute animals).
Return EXACTLY 3 fresh, hilarious, visual 2-scene silent slapstick pet skit ideas.
For every idea:
- "title": short funny title under 34 chars (e.g. "Hamster Pizza Delivery Fail").
- "eraTag": "Silent Slapstick · 2 Scenes"
- "characterAnchor": ONE vivid photorealistic pet costume/character description (species, breed, cute tiny outfit/hat/prop).
- "hookLine": one punchy line summarizing the funny setup + payoff.
- "sfxPromptSummary": 3–4 crisp slapstick SFX cues (zero spoken dialogue).
- "scene1Prompt": Scene 1 Setup (5s vertical 9:16 photorealistic comedy, includes characterAnchor, building tension).
- "scene1Sfx": natural comedic SFX for Scene 1, zero spoken words.
- "scene2Prompt": Scene 2 Slapstick Payoff (5s vertical 9:16 photorealistic comedy, includes characterAnchor, harmless hilarious visual punchline).
- "scene2Sfx": punchy slapstick SFX for Scene 2, zero spoken dialogue.
Keep every gag wholesome, cute, and completely harmless to the animal.`;

  const prompt = isHighStakesBond
    ? `Generate 3 fresh, deeply emotional High-Stakes Unlikely Animal Bond TRUE STORY ideas in 3D Pixar style with locked character anchors for both animals and "Did you know..." hooks.${excludeNote}`
    : isHero
    ? `Generate 3 fresh, emotionally captivating TRUE Animal Hero ideas in 3D Pixar style with locked character anchors and "Did you know..." hooks.${excludeNote}`
    : isApex
    ? `Generate 3 fresh, gritty photorealistic IMAX 35mm anamorphic Impossible Survival Trailer ideas with cold-open danger, escalating stakes, and bass-drop climax SFX.${excludeNote}`
    : `Generate 3 fresh, laugh-out-loud 2-scene Silent Pet Skit ideas with locked character anchors, Setup/Payoff scenes, and comedic SFX cues.${excludeNote}`;

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    input: prompt,
    system_instruction: systemInstruction,
    generation_config: { thinking_level: 'low' },
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          ideas: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                eraTag: { type: 'string' },
                characterAnchor: { type: 'string' },
                hookLine: { type: 'string' },
                sfxPromptSummary: { type: 'string' },
                narrationPrompt: { type: 'string' },
                scene1Prompt: { type: 'string' },
                scene1Sfx: { type: 'string' },
                scene2Prompt: { type: 'string' },
                scene2Sfx: { type: 'string' },
              },
              required: [
                'title',
                'characterAnchor',
                'hookLine',
                'sfxPromptSummary',
                'scene1Prompt',
                'scene1Sfx',
                'scene2Prompt',
                'scene2Sfx',
              ],
            },
          },
        },
        required: ['ideas'],
      },
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Gemini returned an empty ideas response.');
  }
  const parsed = JSON.parse(raw);
  const rawIdeas = Array.isArray(parsed?.ideas) ? parsed.ideas : [];
  if (rawIdeas.length === 0) {
    throw new Error('No fresh ideas returned.');
  }

  const stamp = Date.now().toString(36);
  const ideas: VaultIdeaItem[] = rawIdeas.slice(0, 3).map((item: any, idx: number) => ({
    id: `vault_${params.mode}_${stamp}_${idx + 1}`,
    title: String(item.title || (isHero ? `Animal Hero ${idx + 1}` : `Pet Skit ${idx + 1}`)).trim().slice(0, 60),
    eraTag: typeof item.eraTag === 'string' ? item.eraTag.trim().slice(0, 48) : undefined,
    characterAnchor: String(item.characterAnchor || '').trim().slice(0, 260),
    hookLine: String(item.hookLine || '').trim().slice(0, 240),
    sfxPromptSummary: String(item.sfxPromptSummary || '').trim().slice(0, 180),
    narrationPrompt: typeof item.narrationPrompt === 'string' ? item.narrationPrompt.trim().slice(0, 360) : undefined,
    scene1Prompt: String(item.scene1Prompt || '').trim().slice(0, 420),
    scene1Sfx: String(item.scene1Sfx || '').trim().slice(0, 200),
    scene2Prompt: String(item.scene2Prompt || '').trim().slice(0, 420),
    scene2Sfx: String(item.scene2Sfx || '').trim().slice(0, 200),
  }));

  const extracted = extractGeminiUsage(interaction, {
    featureType: 'other',
    promptText: `${systemInstruction}\n${prompt}`,
    outputText: raw,
  });

  return {
    ideas,
    usageInfo: {
      featureType: 'other',
      model: 'gemini-helium',
      usage: extracted.usage,
      estimated: extracted.estimated,
    },
  };
}
