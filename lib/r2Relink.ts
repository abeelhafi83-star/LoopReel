import type { R2RenderObject } from './sharedMediaStore.ts';

export interface RelinkMatchCandidate {
  id: string;
  title: string;
  mediaId?: string;
  retryUploadFilename?: string;
  serverRunId?: string;
  guesses?: string[];
  createdAtIso?: string;
  completedAtIso?: string;
  sizeBytes?: number;
}

export interface RelinkMatch {
  candidate: RelinkMatchCandidate;
  object: R2RenderObject;
  score: number;
  reason: 'exact_id' | 'filename_title' | 'time_size' | 'time_window';
}

export function normalizeRelinkTitle(value?: string | null): string {
  return String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function candidateIds(candidate: RelinkMatchCandidate): Set<string> {
  const out = new Set<string>();
  const add = (raw?: string) => {
    const value = String(raw || '').trim();
    if (!value) return;
    out.add(value.toLowerCase());
    const base = value.split('?')[0].split('#')[0].split('/').filter(Boolean).pop() || value;
    out.add(base.toLowerCase());
    out.add(base.toLowerCase().replace(/\.mp4$/i, ''));
  };
  add(candidate.id);
  add(candidate.mediaId);
  add(candidate.retryUploadFilename);
  add(candidate.serverRunId);
  for (const guess of candidate.guesses || []) add(guess);
  return out;
}

function scoreMatch(candidate: RelinkMatchCandidate, object: R2RenderObject): { score: number; reason: RelinkMatch['reason'] } | null {
  const ids = candidateIds(candidate);
  if (
    ids.has(object.renderId.toLowerCase()) ||
    ids.has(object.filename.toLowerCase()) ||
    ids.has(object.objectKey.toLowerCase())
  ) {
    return { score: 100, reason: 'exact_id' };
  }
  const titleKey = normalizeRelinkTitle(candidate.title);
  const fileKey = normalizeRelinkTitle(object.filename.replace(/\.mp4$/i, ''));
  if (titleKey.length >= 8 && (fileKey.includes(titleKey) || titleKey.includes(fileKey))) {
    return { score: 85, reason: 'filename_title' };
  }
  const objectMs = Date.parse(object.lastModifiedIso || '');
  const candidateMs = Date.parse(candidate.completedAtIso || candidate.createdAtIso || '');
  if (!Number.isFinite(objectMs) || !Number.isFinite(candidateMs)) return null;
  const deltaMs = Math.abs(objectMs - candidateMs);
  const candidateSize = Number(candidate.sizeBytes || 0);
  if (candidateSize > 0 && object.sizeBytes > 0) {
    const sizeDeltaRatio = Math.abs(object.sizeBytes - candidateSize) / Math.max(object.sizeBytes, candidateSize);
    if (deltaMs <= 15 * 60_000 && sizeDeltaRatio <= 0.02) {
      return { score: 90, reason: 'time_size' };
    }
  }
  // Dog case: catalog timestamp is minute-level and size may be absent.
  // A unique object within 3 minutes is strong evidence; ambiguity is
  // rejected by matchRelinkCandidates below.
  if (deltaMs <= 3 * 60_000 && object.sizeBytes > 0) {
    return { score: 70, reason: 'time_window' };
  }
  return null;
}

/**
 * One-to-one deterministic matching. Exact IDs win; time/size matches are
 * accepted only when unique on both candidate and object sides.
 */
export function matchRelinkCandidates(
  candidates: RelinkMatchCandidate[],
  objects: R2RenderObject[]
): { matches: RelinkMatch[]; ambiguousCandidateIds: string[]; unmatchedCandidateIds: string[] } {
  const scored: RelinkMatch[] = [];
  for (const candidate of candidates) {
    for (const object of objects) {
      const scoredMatch = scoreMatch(candidate, object);
      if (scoredMatch) scored.push({ candidate, object, ...scoredMatch });
    }
  }
  scored.sort((a, b) => b.score - a.score);
  const matches: RelinkMatch[] = [];
  const usedCandidates = new Set<string>();
  const usedObjects = new Set<string>();
  const ambiguous = new Set<string>();

  for (const match of scored) {
    if (usedCandidates.has(match.candidate.id) || usedObjects.has(match.object.objectKey)) continue;
    if (match.score < 100) {
      const sameCandidate = scored.filter(
        (other) =>
          other.candidate.id === match.candidate.id &&
          other.object.objectKey !== match.object.objectKey &&
          other.score >= match.score - 5 &&
          !usedObjects.has(other.object.objectKey)
      );
      const sameObject = scored.filter(
        (other) =>
          other.object.objectKey === match.object.objectKey &&
          other.candidate.id !== match.candidate.id &&
          other.score >= match.score - 5 &&
          !usedCandidates.has(other.candidate.id)
      );
      if (sameCandidate.length > 0 || sameObject.length > 0) {
        ambiguous.add(match.candidate.id);
        continue;
      }
    }
    matches.push(match);
    usedCandidates.add(match.candidate.id);
    usedObjects.add(match.object.objectKey);
  }
  return {
    matches,
    ambiguousCandidateIds: Array.from(ambiguous),
    unmatchedCandidateIds: candidates.filter((c) => !usedCandidates.has(c.id)).map((c) => c.id),
  };
}
