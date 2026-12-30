/**
 * Single editable Gemini API pricing table for LoopReel Studio cost tracking.
 *
 * Pure TypeScript module (no React or Node imports) so both the backend server
 * and the Owner Activity Dashboard can compute consistent USD estimates.
 *
 * Updating any price here immediately recalculates estimated costs across the
 * Owner Activity Dashboard "Costs" section.
 *
 * IMPORTANT: Cost estimates derived from this table are strictly owner-only and
 * must never be exposed to normal users.
 */

export type AiFeatureType =
  | 'script'
  | 'image'
  | 'true_animation'
  | 'voiceover'
  | 'music'
  | 'captions'
  | 'other';

export interface ModelPriceConfig {
  /** Human-readable label shown in the Owner Activity Dashboard. */
  label: string;
  /** USD per 1,000,000 input tokens (text/prompt). */
  inputPer1MTokensUsd?: number;
  /** USD per 1,000,000 output tokens (completion). */
  outputPer1MTokensUsd?: number;
  /** USD per generated image. */
  perImageUsd?: number;
  /** USD per generated video second. */
  perVideoSecondUsd?: number;
  /** USD per generated audio second (TTS / music). */
  perAudioSecondUsd?: number;
  /** Optional billing note shown as reference in this file. */
  note?: string;
  /** True when the rate is an estimate pending verification against official billing. */
  hasTodoRate?: boolean;
}

export interface AiUsageMetrics {
  inputTokens?: number;
  outputTokens?: number;
  imageCount?: number;
  videoSeconds?: number;
  audioSeconds?: number;
}

export interface AiUsagePayload {
  id: string;
  timestampMs: number;
  userId: string;
  userLabel?: string;
  projectId?: string;
  featureType: AiFeatureType;
  model: string;
  usage: AiUsageMetrics;
  estimated: boolean;
}

export const AI_FEATURE_LABELS: Record<AiFeatureType, string> = {
  script: 'Script / Story',
  image: 'Scene Images',
  true_animation: 'True AI Video',
  voiceover: 'Voiceover (TTS)',
  music: 'Music',
  captions: 'Captions',
  other: 'Other',
};

export const AI_FEATURE_ORDER: AiFeatureType[] = [
  'true_animation',
  'image',
  'voiceover',
  'script',
  'music',
  'captions',
  'other',
];

/**
 * Editable per-model USD price table.
 *
 * Known standard Gemini rates are filled in from published Google AI pricing.
 * Any preview / alias model whose exact billed SKU is not confirmed is marked
 * with a `// TODO:` comment and `hasTodoRate: true` so you can easily verify
 * and update it from your Google AI Studio / Cloud Billing invoice.
 */
export const AI_MODEL_PRICING: Record<string, ModelPriceConfig> = {
  // Active text / story / topic / AI guide model used in lib/geminiClient.ts
  'gemini-helium': {
    label: 'Gemini Helium (Text)',
    // TODO: Confirm exact published rate for gemini-helium in your Google Cloud Billing SKU.
    // Placeholder matches Gemini 2.5 Flash standard paid tier ($0.30 / 1M input, $2.50 / 1M output).
    inputPer1MTokensUsd: 0.30,
    outputPer1MTokensUsd: 2.50,
    hasTodoRate: true,
    note: 'TODO: Verify gemini-helium SKU rate; currently using Gemini 2.5 Flash paid tier as estimate.',
  },

  // Active 9:16 scene image generation model used in lib/geminiClient.ts
  'gemini-3.1-flash-lite-image': {
    label: 'Gemini 3.1 Flash Lite Image',
    // TODO: Confirm exact per-image price for gemini-3.1-flash-lite-image in billing.
    // Standard Gemini Flash / Imagen Fast image output is ~$0.03–$0.039 per image.
    perImageUsd: 0.039,
    hasTodoRate: true,
    note: 'TODO: Verify exact per-image rate for gemini-3.1-flash-lite-image; currently using $0.039/image estimate.',
  },

  // Active real animated 9:16 AI video generation model used in lib/geminiClient.ts
  'gemini-omni-1.2-flash': {
    label: 'Gemini Omni 1.2 Flash (Video)',
    // TODO: Confirm exact per-second video rate for gemini-omni-1.2-flash (720p) in billing.
    // Comparable fast 720p AI video tiers (e.g. Veo Fast) are typically ~$0.10–$0.15/sec.
    perVideoSecondUsd: 0.15,
    hasTodoRate: true,
    note: 'TODO: Verify exact per-video-second rate for gemini-omni-1.2-flash 720p; currently using $0.15/sec estimate.',
  },

  // Active TTS narration model used in lib/geminiClient.ts
  'gemini-3.8-flash-lite-tts': {
    label: 'Gemini 3.8 Flash Lite TTS',
    // TODO: Confirm whether gemini-3.8-flash-lite-tts is billed per audio second or per token.
    // Using a conservative token + audio estimate based on Gemini 2.5 Flash TTS rates.
    inputPer1MTokensUsd: 0.50,
    outputPer1MTokensUsd: 10.0,
    perAudioSecondUsd: 0.0025,
    hasTodoRate: true,
    note: 'TODO: Verify exact TTS billing unit (token vs audio second) for gemini-3.8-flash-lite-tts.',
  },

  // Published standard Gemini models (kept ready if switched in the future)
  'gemini-2.5-flash': {
    label: 'Gemini 2.5 Flash',
    inputPer1MTokensUsd: 0.30,
    outputPer1MTokensUsd: 2.50,
    note: 'Standard published Gemini 2.5 Flash paid tier (<=200k context).',
  },
  'gemini-2.5-flash-lite': {
    label: 'Gemini 2.5 Flash-Lite',
    inputPer1MTokensUsd: 0.10,
    outputPer1MTokensUsd: 0.40,
    note: 'Standard published Gemini 2.5 Flash-Lite paid tier.',
  },
  'gemini-2.5-pro': {
    label: 'Gemini 2.5 Pro',
    inputPer1MTokensUsd: 1.25,
    outputPer1MTokensUsd: 10.0,
    note: 'Standard published Gemini 2.5 Pro paid tier (<=200k context).',
  },
  'gemini-2.5-flash-image': {
    label: 'Gemini 2.5 Flash Image',
    perImageUsd: 0.039,
    note: 'Standard published Gemini 2.5 Flash Image output rate (~1,290 output tokens/image).',
  },
  'gemini-2.5-flash-preview-tts': {
    label: 'Gemini 2.5 Flash TTS',
    inputPer1MTokensUsd: 0.50,
    outputPer1MTokensUsd: 10.0,
    note: 'Standard published Gemini 2.5 Flash Preview TTS token pricing.',
  },
  'veo-3.0-fast-generate-001': {
    label: 'Veo 3 Fast (720p)',
    perVideoSecondUsd: 0.15,
    note: 'Standard published Veo 3 Fast rate per generated video second.',
  },

  // Fallback defaults used if an unknown or custom model name is logged
  default_text: {
    label: 'Fallback Text Model',
    // TODO: Adjust fallback text rate if you add new text models.
    inputPer1MTokensUsd: 0.30,
    outputPer1MTokensUsd: 2.50,
    hasTodoRate: true,
  },
  default_image: {
    label: 'Fallback Image Model',
    // TODO: Adjust fallback image rate if you add new image models.
    perImageUsd: 0.039,
    hasTodoRate: true,
  },
  default_video: {
    label: 'Fallback Video Model',
    // TODO: Adjust fallback video rate if you add new video models.
    perVideoSecondUsd: 0.15,
    hasTodoRate: true,
  },
  default_audio: {
    label: 'Fallback Audio / TTS Model',
    // TODO: Adjust fallback audio rate if you add new TTS models.
    perAudioSecondUsd: 0.0025,
    hasTodoRate: true,
  },
  default_music: {
    label: 'Fallback Music Model',
    // TODO: Set real rate if Gemini/Lyria music generation is added later.
    perAudioSecondUsd: 0.0,
    hasTodoRate: true,
  },
};

export function resolveModelPriceConfig(
  model: string,
  featureType: AiFeatureType
): { config: ModelPriceConfig; usedFallback: boolean } {
  const normalized = (model || '').trim().toLowerCase();
  if (normalized && AI_MODEL_PRICING[normalized]) {
    return { config: AI_MODEL_PRICING[normalized], usedFallback: false };
  }

  // Match prefix variants (e.g. dated previews or suffixes)
  const keys = Object.keys(AI_MODEL_PRICING);
  for (const key of keys) {
    if (!key.startsWith('default_') && normalized.startsWith(key)) {
      return { config: AI_MODEL_PRICING[key], usedFallback: false };
    }
  }

  if (featureType === 'image') {
    return { config: AI_MODEL_PRICING.default_image, usedFallback: true };
  }
  if (featureType === 'true_animation') {
    return { config: AI_MODEL_PRICING.default_video, usedFallback: true };
  }
  if (featureType === 'voiceover') {
    return { config: AI_MODEL_PRICING.default_audio, usedFallback: true };
  }
  if (featureType === 'music') {
    return { config: AI_MODEL_PRICING.default_music, usedFallback: true };
  }
  return { config: AI_MODEL_PRICING.default_text, usedFallback: true };
}

/**
 * Compute estimated USD cost for a single Gemini API usage event.
 * Avoids double-counting TTS: if both output tokens and perAudioSecondUsd are
 * configured on a voiceover model, prefer token pricing when actual outputTokens
 * are present, and fall back to perAudioSecondUsd when only duration is available.
 */
export function calculateAiUsageCostUsd(input: {
  model: string;
  featureType: AiFeatureType;
  usage: AiUsageMetrics;
}): number {
  const { config } = resolveModelPriceConfig(input.model, input.featureType);
  const usage = input.usage || {};
  let total = 0;

  const inputTokens = Number(usage.inputTokens || 0);
  const outputTokens = Number(usage.outputTokens || 0);
  const imageCount = Number(usage.imageCount || 0);
  const videoSeconds = Number(usage.videoSeconds || 0);
  const audioSeconds = Number(usage.audioSeconds || 0);

  if (inputTokens > 0 && config.inputPer1MTokensUsd) {
    total += (inputTokens / 1_000_000) * config.inputPer1MTokensUsd;
  }

  if (input.featureType === 'voiceover') {
    if (outputTokens > 0 && config.outputPer1MTokensUsd) {
      total += (outputTokens / 1_000_000) * config.outputPer1MTokensUsd;
    } else if (audioSeconds > 0 && config.perAudioSecondUsd) {
      total += audioSeconds * config.perAudioSecondUsd;
    }
  } else {
    if (outputTokens > 0 && config.outputPer1MTokensUsd) {
      total += (outputTokens / 1_000_000) * config.outputPer1MTokensUsd;
    }
    if (audioSeconds > 0 && config.perAudioSecondUsd) {
      total += audioSeconds * config.perAudioSecondUsd;
    }
  }

  if (imageCount > 0 && config.perImageUsd) {
    total += imageCount * config.perImageUsd;
  }

  if (videoSeconds > 0 && config.perVideoSecondUsd) {
    total += videoSeconds * config.perVideoSecondUsd;
  }

  return Math.max(0, Number(total.toFixed(8)));
}

export function formatCostUsd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if (safe === 0) return '$0.00';
  if (safe < 0.01) return `$${safe.toFixed(4)}`;
  if (safe < 1) return `$${safe.toFixed(3)}`;
  return `$${safe.toFixed(2)}`;
}

/**
 * Displays exact `$X.XX` ONLY when verified Gemini `usageMetadata` was recorded
 * (`isEstimated === false`). Whenever `usageMetadata` is absent (unit-cost fallback),
 * appends ` est.` (e.g. `$6.01 est.` or `$0.16 est.`).
 */
export function formatHonestCostUsd(amount: number, isEstimated: boolean): string {
  const safe = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  const formatted = formatCostUsd(safe);
  if (safe <= 0) return formatted;
  return isEstimated ? `${formatted} est.` : formatted;
}

