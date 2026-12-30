import type { CaptionWord, RenderScene } from '../src/types/renderManifest.ts';

/**
 * Caption timing + scene/story alignment.
 *
 * Root problem this fixes: captions were estimated evenly and scenes got
 * equal duration slices, then everything was uniformly scaled to the TTS
 * duration — so caption highlights drifted from the voice and scene cuts
 * landed mid-sentence on images that didn't match the spoken line.
 *
 * Rules now:
 *  - If the TTS provider returns real word timestamps, use them verbatim
 *    (monotonic-clamped only).
 *  - Otherwise estimate by spoken weight (syllables/chars + punctuation
 *    pauses) scaled to the ACTUAL audio duration, with the pause placed
 *    AFTER the word (caption end = spoken end, next start after pause).
 *  - Scene boundaries = start time of the first word of each narration
 *    segment, so cuts land exactly where the story segment changes.
 *  - Every scene carries its exact narration segment, and its image
 *    prompt quotes that exact segment.
 */

export function tokenizeScript(script: string): string[] {
  return (script || '').trim().split(/\s+/).filter(Boolean);
}

const NUMBER_WORDS: Record<string, number> = {
  '0': 2, '1': 1, '2': 1, '3': 1, '4': 1, '5': 1, '6': 1, '7': 2, '8': 1, '9': 1,
  '10': 1, '11': 3, '12': 1, '13': 2, '14': 2, '15': 2, '16': 2, '17': 3,
  '18': 2, '19': 2, '20': 2, '30': 2, '40': 2, '50': 2, '60': 2, '70': 3,
  '80': 2, '90': 2, '100': 3, '1000': 3,
};

/** Rough spoken syllable count — better than raw character length. */
export function estimateSyllables(token: string): number {
  const clean = token.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean) return 1;
  if (/^\d+$/.test(clean)) {
    if (NUMBER_WORDS[clean]) return NUMBER_WORDS[clean];
    // e.g. 1953 spoken as "nineteen fifty-three"
    return Math.max(2, Math.ceil(clean.length * 1.2));
  }
  if (clean.length <= 3) return 1;
  let w = clean.replace(/(?:[^laeiouy]e|ed|es)$/, '');
  const groups = w.match(/[aeiouy]+/g);
  return Math.max(1, groups ? groups.length : 1);
}

/** Spoken weight of one token: syllables dominate, long words add a bit. */
export function spokenWeight(token: string): number {
  const cleanLen = token.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '').length;
  return estimateSyllables(token) * 2.2 + Math.min(2.5, cleanLen * 0.18);
}

/** Pause (in weight units) that follows a token based on its punctuation. */
export function pauseWeightAfter(token: string): number {
  const t = token.trim();
  if (/[.!?…]["'”’)]?$/.test(t)) return 2.6; // sentence pause
  if (/[;:]["'”’)]?$/.test(t)) return 1.5;
  if (/[,—–-]["'”’)]?$/.test(t)) return 1.0; // clause pause
  return 0.18; // natural inter-word gap
}

export interface EstimateOptions {
  /** Silence before first word (TTS lead-in). Default 0.08s. */
  leadInSec?: number;
  /** Silence after last word. Default 0.12s. */
  tailSec?: number;
  uppercase?: boolean;
}

/**
 * Estimate word timings scaled to the actual audio duration.
 * Caption end = end of the spoken word; the punctuation pause sits
 * between endSec and the next word's startSec.
 */
export function estimateCaptionWords(
  script: string,
  audioDurationSec: number,
  opts: EstimateOptions = {}
): CaptionWord[] {
  const tokens = tokenizeScript(script);
  if (tokens.length === 0) return [];
  const leadIn = Math.max(0, opts.leadInSec ?? 0.08);
  const tail = Math.max(0, opts.tailSec ?? 0.12);
  const available = Math.max(0.5, audioDurationSec - leadIn - tail);

  const spoken = tokens.map(spokenWeight);
  const pauses = tokens.map((t, i) => (i === tokens.length - 1 ? 0 : pauseWeightAfter(t)));
  const totalWeight = spoken.reduce((a, b) => a + b, 0) + pauses.reduce((a, b) => a + b, 0) || 1;
  const secPerWeight = available / totalWeight;

  let cursor = leadIn;
  return tokens.map((token, idx) => {
    const startSec = cursor;
    const endSec = startSec + spoken[idx] * secPerWeight;
    cursor = endSec + pauses[idx] * secPerWeight;
    return {
      word: opts.uppercase === false ? token : token.toUpperCase(),
      startSec: round2(startSec),
      endSec: round2(Math.max(startSec + 0.06, endSec)),
    };
  });
}

function round2(n: number): number {
  return parseFloat(n.toFixed(2));
}

/**
 * Use provider-supplied word timestamps verbatim (only monotonic clamping
 * and bounds). Returns null when the timings are unusable so callers fall
 * back to estimation.
 */
export function normalizeProviderWordTimings(
  raw: Array<{ word?: string; startSec?: number; endSec?: number }> | undefined | null,
  script: string,
  audioDurationSec: number
): CaptionWord[] | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const tokens = tokenizeScript(script);
  if (tokens.length === 0) return null;
  // Provider must cover (almost) every script token, in order.
  if (raw.length < tokens.length * 0.9) return null;

  const words: CaptionWord[] = [];
  let prevEnd = 0;
  for (let i = 0; i < Math.min(raw.length, tokens.length); i++) {
    const start = Number(raw[i]?.startSec);
    const end = Number(raw[i]?.endSec);
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    const clampedStart = Math.max(prevEnd, Math.min(start, audioDurationSec));
    const clampedEnd = Math.max(clampedStart + 0.04, Math.min(end, audioDurationSec));
    words.push({
      word: tokens[i].toUpperCase(),
      startSec: round2(clampedStart),
      endSec: round2(clampedEnd),
    });
    prevEnd = clampedEnd;
  }
  // Fill any missing tail tokens by estimation over the remaining audio.
  if (words.length < tokens.length) {
    const rest = estimateCaptionWords(tokens.slice(words.length).join(' '), audioDurationSec - prevEnd, {
      leadInSec: 0,
      tailSec: 0.05,
    });
    for (const w of rest) {
      words.push({ ...w, startSec: round2(w.startSec + prevEnd), endSec: round2(w.endSec + prevEnd) });
    }
  }
  return words;
}

/**
 * Warp estimated timings onto actual audio anchors (e.g. detected speech
 * onset/offset and sentence-pause silences). anchors are
 * {estimatedSec -> actualSec} pairs; piecewise-linear interpolation.
 */
export function warpCaptionWords(
  words: CaptionWord[],
  anchors: Array<{ estimatedSec: number; actualSec: number }>
): CaptionWord[] {
  if (words.length === 0 || anchors.length < 2) return words;
  const pts = [...anchors].sort((a, b) => a.estimatedSec - b.estimatedSec);
  const map = (t: number): number => {
    if (t <= pts[0].estimatedSec) {
      const slope = slopeBetween(pts[0], pts[1]);
      return Math.max(0, pts[0].actualSec + (t - pts[0].estimatedSec) * slope);
    }
    for (let i = 1; i < pts.length; i++) {
      if (t <= pts[i].estimatedSec) {
        const slope = slopeBetween(pts[i - 1], pts[i]);
        return pts[i - 1].actualSec + (t - pts[i - 1].estimatedSec) * slope;
      }
    }
    const last = pts[pts.length - 1];
    const slope = slopeBetween(pts[pts.length - 2], last);
    return last.actualSec + (t - last.estimatedSec) * slope;
  };
  let prevEnd = 0;
  return words.map((w) => {
    const startSec = Math.max(prevEnd, map(w.startSec));
    const endSec = Math.max(startSec + 0.05, map(w.endSec));
    prevEnd = endSec;
    return { ...w, startSec: round2(startSec), endSec: round2(endSec) };
  });
}

function slopeBetween(
  a: { estimatedSec: number; actualSec: number },
  b: { estimatedSec: number; actualSec: number }
): number {
  const dEst = b.estimatedSec - a.estimatedSec;
  if (dEst <= 0.001) return 1;
  // Keep warp sane: never compress/stretch a span beyond 0.5x–2x.
  return Math.max(0.5, Math.min(2, (b.actualSec - a.actualSec) / dEst));
}

/**
 * Split a script into exactly `count` narration segments, in order,
 * preferring sentence/clause boundaries and balancing spoken weight so
 * no scene is starved or overloaded.
 */
export function splitScriptIntoSegments(script: string, count: number): string[] {
  const tokens = tokenizeScript(script);
  if (tokens.length === 0) return [];
  const n = Math.max(1, Math.min(count, tokens.length));
  if (n === 1) return [tokens.join(' ')];

  const weights = tokens.map((t) => spokenWeight(t) + pauseWeightAfter(t));
  const prefix = [0];
  for (const w of weights) prefix.push(prefix[prefix.length - 1] + w);
  const total = prefix[tokens.length];
  const target = total / n;

  // DP partition into n contiguous segments minimizing squared deviation
  // from target weight, with a bonus for cutting at punctuation.
  const cutBonus = (endIdx: number): number => {
    const t = tokens[endIdx - 1] || '';
    if (/[.!?…]["'”’)]?$/.test(t)) return target * 0.35;
    if (/[,;:]["'”’)]?$/.test(t)) return target * 0.15;
    return 0;
  };
  const INF = Number.POSITIVE_INFINITY;
  // dp[k][i] = min cost to split first i tokens into k segments
  const dp: number[][] = Array.from({ length: n + 1 }, () => Array(tokens.length + 1).fill(INF));
  const parent: number[][] = Array.from({ length: n + 1 }, () => Array(tokens.length + 1).fill(-1));
  dp[0][0] = 0;
  for (let k = 1; k <= n; k++) {
    for (let i = k; i <= tokens.length - (n - k); i++) {
      for (let j = k - 1; j < i; j++) {
        if (dp[k - 1][j] === INF) continue;
        const segWeight = prefix[i] - prefix[j];
        const dev = segWeight - target;
        const cost = dp[k - 1][j] + dev * dev - (i < tokens.length ? cutBonus(i) * target : 0);
        if (cost < dp[k][i]) {
          dp[k][i] = cost;
          parent[k][i] = j;
        }
      }
    }
  }
  const segments: string[] = [];
  let i = tokens.length;
  for (let k = n; k >= 1; k--) {
    const j = parent[k][i];
    segments.unshift(tokens.slice(j, i).join(' '));
    i = j;
  }
  return segments.filter(Boolean);
}

/** Extract the exact quoted narration line from a scene prompt, if present. */
export function extractQuotedSegment(promptNotes?: string): string {
  if (!promptNotes) return '';
  const m = promptNotes.match(/["“]([^"”]{8,})["”]/);
  return m ? m[1].trim() : '';
}

/**
 * Resolve the exact narration segment for every scene, in order.
 * Priority: scene.narration -> quoted line in promptNotes -> split the
 * full script across the scene count. Segments always concatenate back
 * to the script when they come from the split path.
 */
export function resolveSceneSegments(
  scenes: Array<Pick<RenderScene, 'narration' | 'promptNotes'>>,
  script: string
): string[] {
  const fromScenes = scenes.map(
    (s) => (s.narration || '').trim() || extractQuotedSegment(s.promptNotes)
  );
  const scriptTokens = tokenizeScript(script);
  const segmentTokens = fromScenes.flatMap((s) => tokenizeScript(s));
  // Trust per-scene segments only if they actually cover the script
  // (same token count ±10%); otherwise they are stale/mismatched.
  if (
    fromScenes.every(Boolean) &&
    scriptTokens.length > 0 &&
    Math.abs(segmentTokens.length - scriptTokens.length) <= Math.max(2, scriptTokens.length * 0.1)
  ) {
    return fromScenes;
  }
  if (scriptTokens.length > 0) return splitScriptIntoSegments(script, scenes.length);
  return fromScenes;
}

/**
 * Align scene durations to narration segment boundaries derived from
 * timed caption words. Scene i starts at the first word of segment i and
 * ends where segment i+1 starts; the last scene ends `tailSec` after the
 * final word. Order and media are preserved; only durations (and the
 * stored narration segment) change.
 */
export function alignScenesToNarration<T extends RenderScene>(
  scenes: T[],
  words: CaptionWord[],
  script: string,
  opts: { tailSec?: number; minSceneSec?: number } = {}
): T[] {
  if (scenes.length === 0 || words.length === 0) return scenes;
  const tailSec = opts.tailSec ?? 0.3;
  const minSceneSec = opts.minSceneSec ?? 0.8;
  const segments = resolveSceneSegments(scenes, script);
  if (segments.length !== scenes.length) return scenes;

  // Token index where each segment starts, mapped onto caption words.
  const segTokenCounts = segments.map((s) => Math.max(1, tokenizeScript(s).length));
  const totalSegTokens = segTokenCounts.reduce((a, b) => a + b, 0);
  const boundaries: number[] = [0];
  let tokenCursor = 0;
  for (let i = 0; i < scenes.length - 1; i++) {
    tokenCursor += segTokenCounts[i];
    const wordIdx = Math.min(
      words.length - 1,
      Math.round((tokenCursor / totalSegTokens) * words.length)
    );
    boundaries.push(words[wordIdx].startSec);
  }
  const narrationEnd = words[words.length - 1].endSec;
  boundaries.push(narrationEnd + tailSec);

  // Enforce monotonic boundaries with a minimum scene length, stealing
  // from the following scene rather than shifting later cuts.
  for (let i = 1; i < boundaries.length; i++) {
    boundaries[i] = Math.max(boundaries[i], boundaries[i - 1] + minSceneSec);
  }
  // If minimums pushed the end past narration+tail, compress uniformly
  // back to the narration end so there is never a dead tail.
  const maxEnd = narrationEnd + tailSec;
  if (boundaries[boundaries.length - 1] > maxEnd && boundaries[boundaries.length - 1] > 0) {
    const scale = maxEnd / boundaries[boundaries.length - 1];
    for (let i = 1; i < boundaries.length; i++) boundaries[i] *= scale;
  }

  return scenes.map((scene, idx) => ({
    ...scene,
    narration: segments[idx],
    narrationStartSec: round2(boundaries[idx]),
    narrationEndSec: round2(boundaries[idx + 1]),
    durationSec: round2(boundaries[idx + 1] - boundaries[idx]),
  }));
}

/**
 * Ensure a scene image prompt depicts the exact spoken segment: the
 * segment is quoted verbatim at the front, existing visual detail kept.
 */
export function buildExactSegmentPrompt(
  segment: string,
  existingPrompt: string,
  sceneIndex: number
): string {
  const cleanSegment = segment.trim();
  const existing = (existingPrompt || '').trim();
  if (!cleanSegment) return existing;
  if (existing.includes(cleanSegment)) return existing;
  const detail = existing
    .replace(/^Scene \d+:\s*/i, '')
    .replace(/show exactly this moment:\s*["“][^"”]*["”]\.?/i, '')
    .trim();
  return (
    `Scene ${sceneIndex + 1}: show exactly this moment: "${cleanSegment}" ` +
    (detail ? `${detail} ` : '') +
    'Same locked character in every scene, NO text, NO words, NO captions in the image.'
  ).trim();
}
