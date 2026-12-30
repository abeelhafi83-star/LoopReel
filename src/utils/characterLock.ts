/**
 * Shared pure Character Lock helpers for Story Studio, Quick Start, and Autopilot daily.
 * Zero network, filesystem, DOM, or paid-API dependencies so both server and browser
 * pipelines (and zero-cost unit tests) share identical rules.
 */

export const AGE_WARDROBE_GUARD_DIRECTIVE =
  'EXACT SAME PERSON/CHARACTER as Scene 1 reference image and Character Anchor. Keep identical age, facial structure, eyes, skin tone or fur/coat markings, hairstyle/hair color, body build, and EXACT SAME clothing/outfit/colors/accessories across every scene. Do NOT make them younger or older, do NOT change hair, face, species/breed, or wardrobe, and do NOT invent a different person.';

export const CONSISTENCY_PASS_THRESHOLD = 0.72;
export const MAX_CONSISTENCY_REGEN_ATTEMPTS = 1;

export interface CharacterConsistencyCheck {
  checked: boolean;
  consistent: boolean;
  score?: number;
  reason?: string;
  driftFlags?: string[];
  regenerated?: boolean;
  regenAttempts?: number;
}

export interface CharacterLockSpec {
  enabled: boolean;
  /** Frozen verbatim character anchor (exact age/face/hair/clothes or animal markings/collar). */
  anchor: string;
  /** Deterministic positive 32-bit seed locked across every scene in the story. */
  seed: number;
  /** Saved Scene 1 visual reference URL (/api/renders/... or data:image/...). */
  referenceImageUrl?: string;
  /** Explicit age & wardrobe guard appended to every scene prompt. */
  ageWardrobeGuard: string;
  lockedAt?: string;
}

const ANCHOR_MARKER = 'LOCKED CHARACTER ANCHOR (verbatim, never alter):';
const GUARD_MARKER = 'AGE & WARDROBE GUARD:';

/**
 * Computes a deterministic positive 31-bit integer seed (1..2147483646) via FNV-1a.
 */
export function deriveCharacterSeed(input: string): number {
  const text = String(input || 'loopreel-character').trim() || 'loopreel-character';
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  const unsigned = hash >>> 0;
  return (unsigned % 2147483646) + 1;
}

function normalizeAnchorWhitespace(text: string): string {
  return String(text || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts a usable verbatim character anchor from an existing prompt when an LLM or
 * preset template did not supply a dedicated `characterAnchor` field.
 */
function extractAnchorHintFromPrompt(prompt: string): string {
  const cleaned = normalizeAnchorWhitespace(prompt);
  if (!cleaned) return '';

  const labeled = cleaned.match(
    /(?:CHARACTERS?|SUBJECT|PROTAGONIST|HERO)\s*:\s*([^.]{10,320}\.?)/i
  );
  if (labeled?.[1]) {
    return labeled[1].replace(/\s*SCENE\s*:.*$/i, '').trim();
  }

  const firstSentence = cleaned.split(/(?<=[.!?])\s+/)[0] || cleaned;
  return firstSentence.slice(0, 260).trim();
}

/**
 * Builds a frozen character anchor string. When `rawAnchor` is provided (>= 8 chars),
 * it is preserved verbatim (only trimming outer whitespace / collapsing accidental newlines).
 */
export function buildLockedCharacterAnchor(
  rawAnchor?: string | null,
  fallbackContext?: string | null,
  opts?: { title?: string; isAnimal?: boolean }
): string {
  const direct = normalizeAnchorWhitespace(rawAnchor || '');
  if (direct.length >= 8) {
    return direct.slice(0, 460);
  }

  const extracted = extractAnchorHintFromPrompt(fallbackContext || '');
  if (extracted.length >= 10) {
    return extracted.slice(0, 420);
  }

  const titleHint = normalizeAnchorWhitespace(opts?.title || '').slice(0, 120);
  if (opts?.isAnimal) {
    return titleHint
      ? `Lead animal character from "${titleHint}" with consistent exact species, breed, age, fur colors/markings, eye color, body size, and collar/accessories from Scene 1`
      : 'Lead animal character with consistent exact species, breed, age, fur colors/markings, eye color, body size, and collar/accessories from Scene 1';
  }

  return titleHint
    ? `Lead character from "${titleHint}" with consistent exact age, face, skin tone, hairstyle/color, body build, and exact same clothing/outfit colors and accessories from Scene 1`
    : 'Lead character with consistent exact age, face, skin tone, hairstyle/color, body build, and exact same clothing/outfit colors and accessories from Scene 1';
}

/**
 * Returns the existing CharacterLock verbatim if already locked, otherwise creates a new
 * locked spec with deterministic seed and age/wardrobe guard.
 */
export function resolveOrCreateCharacterLock(
  existing: Partial<CharacterLockSpec> | null | undefined,
  fallback: {
    jobId?: string;
    title?: string;
    scene1Prompt?: string;
    rawAnchor?: string;
    isAnimal?: boolean;
    referenceImageUrl?: string;
  }
): CharacterLockSpec {
  const hasExistingAnchor =
    typeof existing?.anchor === 'string' && existing.anchor.trim().length >= 8;
  const anchor = hasExistingAnchor
    ? normalizeAnchorWhitespace(existing!.anchor!).slice(0, 460)
    : buildLockedCharacterAnchor(fallback.rawAnchor, fallback.scene1Prompt, {
        title: fallback.title,
        isAnimal: fallback.isAnimal,
      });

  const existingSeed =
    typeof existing?.seed === 'number' && Number.isFinite(existing.seed) && existing.seed > 0
      ? Math.floor(existing.seed)
      : 0;
  const seed =
    existingSeed > 0
      ? existingSeed
      : deriveCharacterSeed(`${fallback.jobId || ''}|${fallback.title || ''}|${anchor}`);

  const referenceImageUrl =
    (typeof existing?.referenceImageUrl === 'string' && existing.referenceImageUrl.trim()) ||
    (typeof fallback.referenceImageUrl === 'string' && fallback.referenceImageUrl.trim()) ||
    undefined;

  const ageWardrobeGuard =
    typeof existing?.ageWardrobeGuard === 'string' && existing.ageWardrobeGuard.trim().length > 20
      ? existing.ageWardrobeGuard.trim()
      : AGE_WARDROBE_GUARD_DIRECTIVE;

  return {
    enabled: existing?.enabled !== false,
    anchor,
    seed,
    ...(referenceImageUrl ? { referenceImageUrl } : {}),
    ageWardrobeGuard,
    lockedAt: existing?.lockedAt || new Date().toISOString(),
  };
}

/**
 * Prepends the verbatim locked character anchor, age/wardrobe guard, and Scene 1
 * reference matching instruction without rewriting the anchor or duplicating headers.
 */
export function injectCharacterLockPrompt(params: {
  scenePrompt: string;
  anchor?: string | null;
  hasReferenceImage?: boolean;
  referenceCount?: number;
  sceneIndex?: number;
  isVideo?: boolean;
  enforceAgeWardrobeGuard?: boolean;
  correctionHint?: string | null;
}): string {
  const base = String(params.scenePrompt || '').trim();
  const anchor = normalizeAnchorWhitespace(params.anchor || '');
  const enforceGuard = params.enforceAgeWardrobeGuard !== false;
  const correction = normalizeAnchorWhitespace(params.correctionHint || '');

  // Avoid double-wrapping prompts that were already locked upstream
  if (base.includes(ANCHOR_MARKER) && base.includes(GUARD_MARKER)) {
    if (!correction) return base;
    return `${base} CONSISTENCY FIX (match Scene 1 reference): ${correction}`;
  }

  const parts: string[] = [];

  if (anchor) {
    parts.push(`${ANCHOR_MARKER} ${anchor}.`);
  }

  if (enforceGuard && (anchor || params.hasReferenceImage)) {
    parts.push(`${GUARD_MARKER} ${AGE_WARDROBE_GUARD_DIRECTIVE}`);
  }

  if (params.hasReferenceImage) {
    const count = Math.max(1, Number(params.referenceCount) || 1);
    parts.push(
      count > 1
        ? `CHARACTER LOCK REFERENCE: Use all ${count} attached reference images (starting with Scene 1) as the exact visual identity source for face, age, hair/fur markings, body build, and clothing.`
        : `CHARACTER LOCK REFERENCE: Use the attached Scene 1 reference image as the exact visual identity source for face, age, hair/fur markings, body build, and clothing.${
            params.isVideo ? ' Keep the exact same character identity throughout the entire video clip.' : ''
          }`
    );
  }

  if (correction) {
    parts.push(
      `CONSISTENCY FIX (match Scene 1 reference exactly): ${correction}.`
    );
  }

  if (parts.length === 0) return base;

  const sceneLabel =
    typeof params.sceneIndex === 'number' && Number.isFinite(params.sceneIndex)
      ? `SCENE ${params.sceneIndex + 1} ACTION:`
      : 'SCENE ACTION:';

  return `${parts.join(' ')} ${sceneLabel} ${base}`.trim();
}

/**
 * Pure retry guard enforcing max 1 regeneration per odd/inconsistent scene.
 */
export function shouldRegenerateSceneForConsistency(
  check: { consistent?: boolean; score?: number } | null | undefined,
  alreadyRetriedCount = 0
): boolean {
  if (!check) return false;
  const attempts = Math.max(0, Math.floor(Number(alreadyRetriedCount) || 0));
  if (attempts >= MAX_CONSISTENCY_REGEN_ATTEMPTS) return false;
  if (check.consistent === false) return true;
  if (typeof check.score === 'number' && Number.isFinite(check.score)) {
    return check.score < CONSISTENCY_PASS_THRESHOLD;
  }
  return false;
}

/**
 * Detects explicit API rejections of the `seed` parameter so callers can retry once
 * without `seed` while keeping the reference image, anchor, and guard intact.
 */
export function isSeedUnsupportedError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '');
  if (!msg) return false;
  return (
    /seed/i.test(msg) &&
    /(unknown|invalid|unsupported|unrecognized|not allowed|additional propert|unexpected|invalid_argument)/i.test(
      msg
    )
  );
}

/**
 * Summarizes consistency checks across a job's scenes for logs and metadata.
 */
export function summarizeCharacterConsistency(
  scenes: Array<{ characterConsistency?: CharacterConsistencyCheck }>
): {
  totalChecked: number;
  consistentCount: number;
  flaggedCount: number;
  regeneratedCount: number;
} {
  let totalChecked = 0;
  let consistentCount = 0;
  let flaggedCount = 0;
  let regeneratedCount = 0;

  for (const scene of scenes) {
    const cc = scene?.characterConsistency;
    if (!cc?.checked) continue;
    totalChecked++;
    if (cc.consistent) consistentCount++;
    else flaggedCount++;
    if (cc.regenerated) regeneratedCount++;
  }

  return { totalChecked, consistentCount, flaggedCount, regeneratedCount };
}
