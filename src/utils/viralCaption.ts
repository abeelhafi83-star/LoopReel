/**
 * Deterministic, truthful viral caption + pinned-comment builder.
 *
 * No AI call, no randomness: the same title/style/duration always produces
 * the same pack, so Ready-to-Post copy is stable across reloads. Claims are
 * style-aware: silent skits never claim voiceover, non-3D styles never claim
 * 3D, and durations are stated from the actual video length.
 */

export type ViralCaptionKind =
  | '3d_story_voiceover'
  | 'animal_heroes'
  | 'silent_skit'
  | 'survival_trailer'
  | 'story_voiceover'
  | 'generic';

export interface ViralCaptionInput {
  title?: string;
  description?: string;
  topic?: string;
  /** Lane id, visual style preset, or free-form style label. */
  style?: string;
  lane?: string;
  durationSec?: number;
  hasVoiceover?: boolean;
  hasCaptions?: boolean;
  silent?: boolean;
  hashtags?: string[] | string;
}

export interface ViralCaptionPack {
  kind: ViralCaptionKind;
  title: string;
  caption: string;
  hashtags: string[];
  hashtagLine: string;
  pinnedComment: string;
  /** Caption + hashtag line, ready to paste as the post caption. */
  captionWithHashtags: string;
  /** Caption, hashtags and pinned comment in one copyable block. */
  combined: string;
}

/** Ibrahim's exact pinned comment for 3D story + voiceover videos. */
export const EXACT_3D_STORY_PINNED_COMMENT =
  'Made this entire 3D story + voiceover in 60 seconds on my phone using LoopReel Studio (tryloopreel.com) — free to try 🎬';

function cleanText(value: unknown): string {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function truncateAtWord(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function detectViralCaptionKind(input: ViralCaptionInput): ViralCaptionKind {
  const lane = cleanText(input.lane).toLowerCase();
  const style = cleanText(input.style).toLowerCase();
  const haystack = `${lane} ${style}`;
  const silent =
    input.silent === true ||
    lane === 'silent-skits' ||
    lane === 'silent_skit' ||
    haystack.includes('silent') ||
    haystack.includes('slapstick') ||
    (input.hasVoiceover === false && input.hasCaptions === false);
  if (silent) return 'silent_skit';
  if (
    lane === 'apex-cinema' ||
    haystack.includes('apex') ||
    haystack.includes('survival trailer') ||
    haystack.includes('cinema trailer')
  ) {
    return 'survival_trailer';
  }
  const is3d =
    haystack.includes('3d') ||
    haystack.includes('pixar') ||
    lane === 'animal-heroes' ||
    haystack.includes('animal heroes') ||
    haystack.includes('animal-heroes');
  if (is3d && input.hasVoiceover !== false) {
    return lane === 'animal-heroes' || haystack.includes('animal')
      ? 'animal_heroes'
      : '3d_story_voiceover';
  }
  if (input.hasVoiceover === true) return 'story_voiceover';
  return 'generic';
}

function durationPhrase(durationSec?: number): string {
  const sec = Math.round(Number(durationSec) || 0);
  if (sec <= 0) return 'on my phone';
  if (sec <= 60) return 'in 60 seconds on my phone';
  return `in about ${sec} seconds on my phone`;
}

function buildPinnedComment(kind: ViralCaptionKind, input: ViralCaptionInput): string {
  const sec = Math.round(Number(input.durationSec) || 0);
  switch (kind) {
    case '3d_story_voiceover':
      // Exact approved wording; only swap the duration claim if the video is
      // genuinely longer than 60s so the post never over-claims.
      if (sec > 60) {
        return `Made this entire 3D story + voiceover in about ${sec} seconds on my phone using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
      }
      return EXACT_3D_STORY_PINNED_COMMENT;
    case 'animal_heroes':
      return `Made this entire 3D animal story + voiceover ${durationPhrase(input.durationSec)} using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
    case 'silent_skit':
      return `Made this silent pet skit ${durationPhrase(input.durationSec)} using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
    case 'survival_trailer':
      return `Made this survival trailer + narrator voiceover ${durationPhrase(input.durationSec)} using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
    case 'story_voiceover':
      return `Made this entire story video + voiceover ${durationPhrase(input.durationSec)} using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
    default:
      return `Made this video ${durationPhrase(input.durationSec)} using LoopReel Studio (tryloopreel.com) — free to try 🎬`;
  }
}

function normalizeHashtags(raw: string[] | string | undefined): string[] {
  const parts = Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/);
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of parts) {
    const cleaned = String(part || '')
      .replace(/^#+/, '')
      .replace(/[^a-zA-Z0-9_]/g, '');
    if (!cleaned) continue;
    const tag = `#${cleaned}`;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(tag);
  }
  return out;
}

const KIND_HASHTAGS: Record<ViralCaptionKind, string[]> = {
  '3d_story_voiceover': ['#3DStory', '#StoryTime', '#Shorts', '#LoopReel'],
  animal_heroes: ['#AnimalHeroes', '#3DStory', '#TrueStory', '#Shorts', '#LoopReel'],
  silent_skit: ['#FunnyPets', '#PetSkit', '#SilentComedy', '#Shorts', '#LoopReel'],
  survival_trailer: ['#Survival', '#MovieTrailer', '#Shorts', '#LoopReel'],
  story_voiceover: ['#StoryTime', '#Shorts', '#LoopReel'],
  generic: ['#Shorts', '#LoopReel'],
};

const KIND_HOOK: Record<ViralCaptionKind, string> = {
  '3d_story_voiceover': 'Wait for the ending… 👀',
  animal_heroes: 'This animal hero story is real. Wait for the ending… 👀',
  silent_skit: 'No words needed. Watch till the end 😂',
  survival_trailer: 'Would you survive this? Watch till the end… 🥶',
  story_voiceover: 'Wait for the ending… 👀',
  generic: 'Watch till the end… 👀',
};

export function buildViralCaptionPack(input: ViralCaptionInput): ViralCaptionPack {
  const kind = detectViralCaptionKind(input);
  const title = cleanText(input.title) || 'Untitled LoopReel Video';
  const detail = truncateAtWord(cleanText(input.description) || cleanText(input.topic), 180);

  const captionLines = [title];
  if (detail && detail.toLowerCase() !== title.toLowerCase()) captionLines.push(detail);
  captionLines.push(KIND_HOOK[kind]);
  const caption = captionLines.join('\n');

  const hashtags = normalizeHashtags([
    ...normalizeHashtags(input.hashtags),
    ...KIND_HASHTAGS[kind],
  ]).slice(0, 8);
  const hashtagLine = hashtags.join(' ');
  const pinnedComment = buildPinnedComment(kind, input);
  const captionWithHashtags = hashtagLine ? `${caption}\n\n${hashtagLine}` : caption;
  const combined = `${captionWithHashtags}\n\n📌 Pinned comment:\n${pinnedComment}`;

  return {
    kind,
    title,
    caption,
    hashtags,
    hashtagLine,
    pinnedComment,
    captionWithHashtags,
    combined,
  };
}
