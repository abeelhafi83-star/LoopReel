import type { CaptionWord, RenderJob } from '../src/types/renderManifest.ts';
import {
  alignScenesToNarration,
  buildExactSegmentPrompt,
  estimateCaptionWords,
  extractQuotedSegment,
  resolveSceneSegments,
  tokenizeScript,
} from './captionTiming.ts';

/**
 * Automatic alignment QA gate — runs on EVERY video before export, no
 * manual steps. If caption/scene alignment fails, it auto-repairs
 * (re-time captions, re-cut scenes at segment boundaries, re-stamp
 * exact-segment prompts) and re-checks. Export must never proceed with
 * a misaligned job: callers throw when `ok` is still false after repair.
 */

export interface AlignmentIssue {
  code: string;
  detail: string;
}

export interface AlignmentReport {
  ok: boolean;
  /** Issues remaining after repair (empty when ok). */
  issues: AlignmentIssue[];
  /** Issues found before repair. */
  initialIssues: AlignmentIssue[];
  repaired: boolean;
  job: RenderJob;
}

const BOUNDARY_TOLERANCE_SEC = 0.35;

function normalizeTokens(text: string): string[] {
  return tokenizeScript(text).map((t) => t.toUpperCase().replace(/[^A-Z0-9\u0600-\u06FF]/g, ''));
}

export function scriptFromJob(job: RenderJob): string {
  if (job.captions?.words?.length) return job.captions.words.map((w) => w.word).join(' ');
  const fromScenes = (job.scenes || []).map((s) => s.narration || '').filter(Boolean).join(' ');
  return fromScenes || job.description || '';
}

export function checkAlignment(job: RenderJob): AlignmentIssue[] {
  const issues: AlignmentIssue[] = [];
  const words = job.captions?.words || [];
  const scenes = job.scenes || [];
  const captionsOn =
    job.captions?.enabled !== false &&
    job.captions?.captionsEnabled !== false &&
    job.captions?.style !== 'none';
  if (!captionsOn || scenes.length === 0) return issues;
  if (words.length === 0) {
    issues.push({ code: 'no-caption-words', detail: 'Captions enabled but no timed words.' });
    return issues;
  }

  // 1. Monotonic, sane word timings starting near the voice onset.
  if (words[0].startSec > 0.8) {
    issues.push({
      code: 'caption-late-start',
      detail: `First caption starts at ${words[0].startSec}s, voice starts near 0s.`,
    });
  }
  for (let i = 0; i < words.length; i++) {
    if (!(words[i].endSec > words[i].startSec)) {
      issues.push({ code: 'caption-bad-span', detail: `Word ${i} end <= start.` });
      break;
    }
    if (i > 0 && words[i].startSec < words[i - 1].startSec) {
      issues.push({ code: 'caption-non-monotonic', detail: `Word ${i} starts before previous.` });
      break;
    }
  }

  const script = scriptFromJob(job);
  const segments = resolveSceneSegments(scenes, script);

  // 2. Segments must reconstruct the script, in order.
  const segTokens = normalizeTokens(segments.join(' '));
  const scriptTokens = normalizeTokens(script);
  if (
    segTokens.length !== scriptTokens.length ||
    segTokens.some((t, i) => t !== scriptTokens[i])
  ) {
    issues.push({
      code: 'segment-script-mismatch',
      detail: `Scene segments (${segTokens.length} tokens) do not reconstruct script (${scriptTokens.length} tokens).`,
    });
  }

  // 3. Every scene prompt must quote its exact segment.
  scenes.forEach((scene, idx) => {
    const segment = segments[idx] || '';
    if (segment && !(scene.promptNotes || '').includes(segment)) {
      issues.push({
        code: 'prompt-segment-mismatch',
        detail: `Scene ${idx + 1} prompt does not quote its exact narration segment.`,
      });
    }
  });

  // 4. Scene cuts must land on segment first-word starts.
  const segCounts = segments.map((s) => Math.max(1, tokenizeScript(s).length));
  const totalSegTokens = segCounts.reduce((a, b) => a + b, 0);
  let sceneCursor = 0;
  let tokenCursor = 0;
  for (let i = 0; i < scenes.length; i++) {
    if (i > 0) {
      const wordIdx = Math.min(
        words.length - 1,
        Math.round((tokenCursor / totalSegTokens) * words.length)
      );
      const expected = words[wordIdx].startSec;
      if (Math.abs(sceneCursor - expected) > BOUNDARY_TOLERANCE_SEC) {
        issues.push({
          code: 'scene-cut-misaligned',
          detail: `Scene ${i + 1} starts at ${sceneCursor.toFixed(2)}s, segment starts at ${expected.toFixed(2)}s.`,
        });
      }
    }
    sceneCursor += Number(scenes[i].durationSec) || 0;
    tokenCursor += segCounts[i] || 0;
  }

  // 5. No dead tail / captions must finish inside the scenes.
  const captionEnd = words[words.length - 1].endSec;
  if (sceneCursor > captionEnd + 1.0) {
    issues.push({
      code: 'dead-tail',
      detail: `Scenes run ${(sceneCursor - captionEnd).toFixed(2)}s past narration end.`,
    });
  }
  if (captionEnd > sceneCursor + 0.35) {
    issues.push({
      code: 'caption-overrun',
      detail: `Captions end ${(captionEnd - sceneCursor).toFixed(2)}s after scenes end.`,
    });
  }

  return issues;
}

/**
 * Auto-repair: re-time broken captions, re-cut scenes at segment
 * boundaries, re-stamp exact-segment prompts. Returns the repaired job;
 * caller re-checks and blocks export if still failing.
 */
export function repairAlignment(job: RenderJob): RenderJob {
  const scenes = job.scenes || [];
  if (scenes.length === 0) return job;
  const script = scriptFromJob(job);
  if (!script.trim()) return job;

  let words: CaptionWord[] = job.captions?.words || [];
  const wordsBroken =
    words.length === 0 ||
    words[0].startSec > 0.8 ||
    words.some((w, i) => !(w.endSec > w.startSec) || (i > 0 && w.startSec < words[i - 1].startSec)) ||
    Math.abs(words.length - tokenizeScript(script).length) > Math.max(2, tokenizeScript(script).length * 0.1);

  if (wordsBroken) {
    const sceneTotal = scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 0), 0);
    const lastEnd = words.length ? words[words.length - 1].endSec : 0;
    const audioDuration = Math.max(lastEnd, sceneTotal - 0.3, 1);
    words = estimateCaptionWords(script, audioDuration);
  }

  const segments = resolveSceneSegments(scenes, script);
  const stampedScenes = scenes.map((scene, idx) => ({
    ...scene,
    narration: segments[idx] || scene.narration,
    promptNotes: buildExactSegmentPrompt(segments[idx] || '', scene.promptNotes || '', idx),
  }));
  const alignedScenes = alignScenesToNarration(stampedScenes, words, script, { tailSec: 0.3 });

  return {
    ...job,
    scenes: alignedScenes,
    captions: { ...job.captions, words },
  };
}

/**
 * The gate: check -> auto-repair -> re-check. `ok:false` after repair
 * means export must be blocked (never export misaligned).
 */
export function runAlignmentGate(job: RenderJob): AlignmentReport {
  const firstIssues = checkAlignment(job);
  if (firstIssues.length === 0) {
    return { ok: true, issues: [], initialIssues: [], repaired: false, job };
  }
  const repairedJob = repairAlignment(job);
  const remaining = checkAlignment(repairedJob);
  return {
    ok: remaining.length === 0,
    issues: remaining,
    initialIssues: firstIssues,
    repaired: true,
    job: repairedJob,
  };
}

/** True when existing scene media was generated for a different segment. */
export function sceneMediaMatchesSegment(
  scene: { mediaUrl?: string; promptNotes?: string; narration?: string },
  segment: string
): boolean {
  if (!scene.mediaUrl?.trim()) return true; // nothing generated yet
  const quoted = extractQuotedSegment(scene.promptNotes) || scene.narration || '';
  if (!quoted) return false;
  const a = new Set(normalizeTokens(quoted));
  const b = normalizeTokens(segment);
  if (b.length === 0) return true;
  const overlap = b.filter((t) => a.has(t)).length / b.length;
  return overlap >= 0.5;
}
