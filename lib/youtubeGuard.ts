import { applyAutopilotCaptionCta } from './laneAPolicy.ts';

export const YOUTUBE_REQUIRED_HASHTAGS = ['#shorts', '#history', '#untoldstories'];
export const DEFAULT_YT_MIN_SPACING_HOURS = 8;
export const DEFAULT_YT_MAX_PER_DAY = 2;

// In-memory ledger of recent YouTube Shorts upload timestamps (UTC ms)
const youtubeUploadHistoryMs: number[] = [];

/**
 * Trims any video title cleanly to strictly under 50 characters (<= 49 chars).
 */
export function trimYouTubeShortTitle(rawTitle: string): string {
  const clean = (rawTitle || 'Untold History Short').replace(/\s+/g, ' ').trim();
  if (clean.length < 50) return clean;

  // Trim at word boundary under 49 chars so it never cuts mid-word
  const slice = clean.slice(0, 48);
  const lastSpace = slice.lastIndexOf(' ');
  const trimmed = lastSpace >= 20 ? slice.slice(0, lastSpace) : slice;
  return trimmed.replace(/[,:;\-–—\s]+$/, '');
}

/**
 * Ensures #shorts #history #untoldstories are always appended to description and tag list.
 */
export function buildYouTubeShortMetadata(input: {
  title: string;
  description?: string;
  hashtags?: string[];
}) {
  const safeTitle = trimYouTubeShortTitle(input.title);
  const rawTags = Array.isArray(input.hashtags) ? input.hashtags : [];
  const normalizedTags: string[] = [];
  const seen = new Set<string>();

  for (const tag of [...rawTags, ...YOUTUBE_REQUIRED_HASHTAGS]) {
    const clean = `#${String(tag || '').replace(/^#+/, '').trim()}`;
    if (clean.length > 1 && !seen.has(clean.toLowerCase())) {
      seen.add(clean.toLowerCase());
      normalizedTags.push(clean);
    }
  }

  let desc = applyAutopilotCaptionCta((input.description || safeTitle).trim());
  const missingFromDesc = YOUTUBE_REQUIRED_HASHTAGS.filter(
    (tag) => !desc.toLowerCase().includes(tag.toLowerCase())
  );
  if (missingFromDesc.length > 0) {
    desc = `${desc}\n\n${missingFromDesc.join(' ')}`.trim();
  }

  return {
    title: safeTitle,
    description: desc,
    hashtags: normalizedTags,
    tags: normalizedTags.map((t) => t.replace(/^#/, '')),
    madeForKids: false,
    selfDeclaredMadeForKids: false,
  };
}

export interface YouTubeGuardCheckResult {
  allowed: boolean;
  reason?: string;
  nextEligibleAtIso?: string;
  uploadsLast24h: number;
  minSpacingHours: number;
  maxPerDay: number;
}

/**
 * Checks whether an immediate YouTube Shorts upload complies with spacing & daily limits
 * (default: minimum 8 hours between uploads, max 2 uploads per 24 hours).
 */
export function checkYouTubeUploadGuard(options?: {
  minSpacingHours?: number;
  maxPerDay?: number;
  scheduledTimeIso?: string;
  nowMs?: number;
}): YouTubeGuardCheckResult {
  const minSpacingHours = Math.max(
    1,
    Math.min(48, Number(options?.minSpacingHours) || DEFAULT_YT_MIN_SPACING_HOURS)
  );
  const maxPerDay = Math.max(1, Math.min(10, Number(options?.maxPerDay) || DEFAULT_YT_MAX_PER_DAY));
  const nowMs = options?.nowMs ?? Date.now();
  const targetMs = options?.scheduledTimeIso ? Date.parse(options.scheduledTimeIso) : nowMs;
  const effectiveMs = Number.isFinite(targetMs) ? targetMs : nowMs;

  const dayWindowMs = 24 * 60 * 60 * 1000;
  const spacingMs = minSpacingHours * 60 * 60 * 1000;

  // Prune entries older than 48h
  for (let i = youtubeUploadHistoryMs.length - 1; i >= 0; i--) {
    if (nowMs - youtubeUploadHistoryMs[i] > dayWindowMs * 2) {
      youtubeUploadHistoryMs.splice(i, 1);
    }
  }

  const recent24h = youtubeUploadHistoryMs
    .filter((ts) => Math.abs(effectiveMs - ts) < dayWindowMs)
    .sort((a, b) => a - b);

  // 1. Check max per day cap
  if (recent24h.length >= maxPerDay) {
    const oldestInWindow = recent24h[0];
    const nextEligibleMs = oldestInWindow + dayWindowMs + 60_000;
    return {
      allowed: false,
      reason: `YouTube Upload Guard: reached daily cap (${recent24h.length}/${maxPerDay} Shorts in 24h). Next safe slot is ${new Date(
        nextEligibleMs
      ).toLocaleString()}.`,
      nextEligibleAtIso: new Date(nextEligibleMs).toISOString(),
      uploadsLast24h: recent24h.length,
      minSpacingHours,
      maxPerDay,
    };
  }

  // 2. Check minimum spacing from most recent upload
  if (recent24h.length > 0) {
    const latest = recent24h[recent24h.length - 1];
    const gapMs = effectiveMs - latest;
    if (gapMs < spacingMs) {
      const nextEligibleMs = latest + spacingMs;
      const hrsLeft = ((nextEligibleMs - effectiveMs) / (60 * 60 * 1000)).toFixed(1);
      return {
        allowed: false,
        reason: `YouTube Upload Guard: enforce ${minSpacingHours}h minimum spacing between Shorts (${hrsLeft}h remaining). Next safe slot: ${new Date(
          nextEligibleMs
        ).toLocaleString()}.`,
        nextEligibleAtIso: new Date(nextEligibleMs).toISOString(),
        uploadsLast24h: recent24h.length,
        minSpacingHours,
        maxPerDay,
      };
    }
  }

  return {
    allowed: true,
    uploadsLast24h: recent24h.length,
    minSpacingHours,
    maxPerDay,
  };
}

export function recordYouTubeUploadTimestamp(timestampIso?: string): void {
  const parsed = timestampIso ? Date.parse(timestampIso) : Date.now();
  youtubeUploadHistoryMs.push(Number.isFinite(parsed) ? parsed : Date.now());
}
