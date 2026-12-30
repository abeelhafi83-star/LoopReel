import { GoogleGenAI } from '@google/genai';

export interface ViralHookItem {
  hook: string;
  angle: string;
  visualCue: string;
}

export interface ViralHookGenerationRequest {
  topic: string;
  niche?: string;
  platform?: 'all' | 'tiktok' | 'shorts' | 'reels';
}

export interface ViralHookGenerationResult {
  hooks: ViralHookItem[];
  topic: string;
  niche: string;
  platform: 'all' | 'tiktok' | 'shorts' | 'reels';
  cached: boolean;
  model: string;
}

const HOOK_MODEL = 'gemini-3.5-flash-lite';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes
const MAX_CACHE_ENTRIES = 250;

// Sliding-window abuse protection: per-IP + global circuit breaker
const PER_IP_MINUTE_LIMIT = 6;
const PER_IP_HOUR_LIMIT = 25;
const GLOBAL_HOUR_LIMIT = 150;
const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

interface CacheEntry {
  hooks: ViralHookItem[];
  createdAtMs: number;
}

const hookCache = new Map<string, CacheEntry>();
const ipMinuteLog = new Map<string, number[]>();
const ipHourLog = new Map<string, number[]>();
let globalHourTimestamps: number[] = [];

let _hookAi: GoogleGenAI | null = null;

function getHookAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Please verify your API key in Settings > Secrets.'
    );
  }
  if (!_hookAi) {
    _hookAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return _hookAi;
}

export function sanitizeHookInput(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeHookPlatform(raw: unknown): 'all' | 'tiktok' | 'shorts' | 'reels' {
  const val = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (val === 'tiktok' || val === 'shorts' || val === 'reels') return val;
  return 'all';
}

export function checkHookGeneratorRateLimit(clientIpKey: string): {
  allowed: boolean;
  retryAfterSec?: number;
  reason?: string;
} {
  const now = Date.now();
  const key = (clientIpKey || 'unknown').slice(0, 120);

  // Global hourly circuit breaker
  globalHourTimestamps = globalHourTimestamps.filter((ts) => now - ts < ONE_HOUR_MS);
  if (globalHourTimestamps.length >= GLOBAL_HOUR_LIMIT) {
    const oldest = globalHourTimestamps[0] || now;
    const retryAfterSec = Math.max(30, Math.ceil((oldest + ONE_HOUR_MS - now) / 1000));
    return {
      allowed: false,
      retryAfterSec,
      reason: 'High traffic right now. Please try again in a minute.',
    };
  }

  // Per-IP 1-minute window
  const recentMin = (ipMinuteLog.get(key) || []).filter((ts) => now - ts < ONE_MINUTE_MS);
  if (recentMin.length >= PER_IP_MINUTE_LIMIT) {
    const oldest = recentMin[0] || now;
    const retryAfterSec = Math.max(5, Math.ceil((oldest + ONE_MINUTE_MS - now) / 1000));
    ipMinuteLog.set(key, recentMin);
    return {
      allowed: false,
      retryAfterSec,
      reason: `Slow down—up to ${PER_IP_MINUTE_LIMIT} free generations per minute. Try again in ${retryAfterSec}s.`,
    };
  }

  // Per-IP 1-hour window
  const recentHour = (ipHourLog.get(key) || []).filter((ts) => now - ts < ONE_HOUR_MS);
  if (recentHour.length >= PER_IP_HOUR_LIMIT) {
    const oldest = recentHour[0] || now;
    const retryAfterSec = Math.max(60, Math.ceil((oldest + ONE_HOUR_MS - now) / 1000));
    ipHourLog.set(key, recentHour);
    return {
      allowed: false,
      retryAfterSec,
      reason: `Hourly limit reached (${PER_IP_HOUR_LIMIT} free hook sets/hour). Try again later or create your free video now.`,
    };
  }

  // Record this request
  recentMin.push(now);
  recentHour.push(now);
  globalHourTimestamps.push(now);
  ipMinuteLog.set(key, recentMin);
  ipHourLog.set(key, recentHour);

  // Opportunistic cleanup so maps stay tiny
  if (ipMinuteLog.size > 1000) {
    for (const [k, list] of ipMinuteLog.entries()) {
      if (list.every((ts) => now - ts >= ONE_MINUTE_MS)) ipMinuteLog.delete(k);
    }
  }
  if (ipHourLog.size > 1000) {
    for (const [k, list] of ipHourLog.entries()) {
      if (list.every((ts) => now - ts >= ONE_HOUR_MS)) ipHourLog.delete(k);
    }
  }

  return { allowed: true };
}

function buildCacheKey(topic: string, niche: string, platform: string): string {
  return `${topic.toLowerCase()}||${niche.toLowerCase()}||${platform}`;
}

function getCachedHooks(key: string): ViralHookItem[] | null {
  const entry = hookCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAtMs > CACHE_TTL_MS) {
    hookCache.delete(key);
    return null;
  }
  return entry.hooks;
}

function setCachedHooks(key: string, hooks: ViralHookItem[]): void {
  if (hookCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = hookCache.keys().next().value;
    if (oldestKey) hookCache.delete(oldestKey);
  }
  hookCache.set(key, { hooks, createdAtMs: Date.now() });
}

/**
 * Generates 10 scroll-stopping first-3-second hooks using ultra-cheap gemini-3.5-flash-lite
 * via the @google/genai Interactions API (stateless, minimal thinking, structured JSON).
 */
export async function generateViralHooks(
  req: ViralHookGenerationRequest
): Promise<ViralHookGenerationResult> {
  const topic = sanitizeHookInput(req.topic, 180);
  const niche = sanitizeHookInput(req.niche || '', 60);
  const platform = normalizeHookPlatform(req.platform);

  if (topic.length < 2) {
    throw new Error('Please enter a topic or niche (at least 2 characters).');
  }

  const cacheKey = buildCacheKey(topic, niche, platform);
  const cached = getCachedHooks(cacheKey);
  if (cached) {
    return {
      hooks: cached,
      topic,
      niche,
      platform,
      cached: true,
      model: HOOK_MODEL,
    };
  }

  const platformLabel =
    platform === 'tiktok'
      ? 'TikTok'
      : platform === 'shorts'
      ? 'YouTube Shorts'
      : platform === 'reels'
      ? 'Instagram Reels'
      : 'YouTube Shorts, Instagram Reels, and TikTok';

  const userPrompt = [
    `Topic: "${topic}"`,
    niche ? `Niche: "${niche}"` : '',
    `Platform: ${platformLabel}`,
    'Write exactly 10 distinct, punchy first-3-second video hooks.',
  ]
    .filter(Boolean)
    .join('\n');

  const ai = getHookAiClient();
  const interaction = await ai.interactions.create({
    model: HOOK_MODEL,
    system_instruction:
      'You write scroll-stopping first-3-second spoken hooks for vertical short-form videos. Return exactly 10 distinct hooks. Each hook must be 6-18 words, natural spoken English, zero hashtags, zero emojis, zero clickbait filler. Vary the hook angles (Curiosity Gap, Pattern Interrupt, Bold Claim, Story Tease, Mistake Warning, Contrarian Take, Specific Number, POV Opener, Urgent Question, Unexpected Proof). Keep visualCue under 12 words.',
    input: userPrompt,
    generation_config: {
      thinking_level: 'minimal',
    },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          hooks: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                hook: { type: 'string', description: 'Spoken first-3-second hook (6-18 words).' },
                angle: { type: 'string', description: 'Short 2-word hook technique label.' },
                visualCue: {
                  type: 'string',
                  description: 'Opening 3-second vertical shot idea (under 12 words).',
                },
              },
              required: ['hook', 'angle', 'visualCue'],
            },
          },
        },
        required: ['hooks'],
      },
    },
    store: false,
  });

  const rawText = (interaction.output_text || '').trim();
  if (!rawText) {
    throw new Error('Hook generator returned an empty response. Please try again.');
  }

  let parsed: { hooks?: unknown[] };
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error('Could not parse generated hooks. Please try again.');
  }

  const rawList = Array.isArray(parsed?.hooks) ? parsed.hooks : [];
  const cleaned: ViralHookItem[] = rawList
    .map((item: any) => ({
      hook: sanitizeHookInput(item?.hook, 180).replace(/^["“]|["”]$/g, ''),
      angle: sanitizeHookInput(item?.angle, 32) || 'Scroll Stopper',
      visualCue: sanitizeHookInput(item?.visualCue, 110) || 'Close-up vertical hook shot',
    }))
    .filter((item) => item.hook.length >= 6)
    .slice(0, 10);

  if (cleaned.length === 0) {
    throw new Error('No hooks could be generated for that topic. Try rephrasing your topic.');
  }

  setCachedHooks(cacheKey, cleaned);

  return {
    hooks: cleaned,
    topic,
    niche,
    platform,
    cached: false,
    model: HOOK_MODEL,
  };
}
