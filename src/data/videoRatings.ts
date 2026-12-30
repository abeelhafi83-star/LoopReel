import {
  collection,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';

const RATED_EXPORTS_STORAGE_KEY = 'loopreel_post_export_rated_keys_v1';

export interface VideoRatingDoc {
  id: string;
  userId: string;
  exportKey: string;
  rating: number;
  comment: string;
  videoTitle: string;
  isFreeTrial: boolean;
  createdAtMs: number;
}

export function buildSafeExportKey(jobId: string, videoUrl?: string): string {
  const rawBase = `${jobId || 'export'}_${(videoUrl || '').split('/').pop() || 'mp4'}`;
  const cleaned = rawBase.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 96);
  return cleaned.length >= 2 ? cleaned : `exp_${Date.now().toString(36)}`;
}

function readDoneExportKeys(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(RATED_EXPORTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function hasExportRatingHandled(exportKey: string): boolean {
  if (!exportKey) return false;
  return readDoneExportKeys().includes(exportKey);
}

export function markExportRatingHandled(exportKey: string): void {
  if (!exportKey || typeof window === 'undefined') return;
  try {
    const existing = readDoneExportKeys();
    if (existing.includes(exportKey)) return;
    const next = [...existing.slice(-49), exportKey];
    window.localStorage?.setItem(RATED_EXPORTS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage restrictions
  }
}

function buildSafeRatingDocId(exportKey: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const safeKey = exportKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48);
  return `vr_${safeKey}_${Date.now().toString(36)}_${rand}`.slice(0, 120);
}

function toEpochMs(val: unknown): number {
  if (!val) return 0;
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    try {
      return (val as { toMillis: () => number }).toMillis();
    } catch {
      return 0;
    }
  }
  return 0;
}

/**
 * Save a real post-export 1–5 star rating to Firestore (/videoRatings/{ratingId}).
 * Enforces blueprint & Firestore rules constraints before sending.
 */
export async function submitPostExportRating(input: {
  exportKey: string;
  rating: number;
  comment?: string;
  videoTitle: string;
  isFreeTrial: boolean;
}): Promise<{ id: string }> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Sign in required to save your video rating.');
  }

  const normalizedRating = Math.round(Number(input.rating));
  if (!Number.isInteger(normalizedRating) || normalizedRating < 1 || normalizedRating > 5) {
    throw new Error('Please choose a rating between 1 and 5 stars.');
  }

  const safeExportKey = input.exportKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
  if (safeExportKey.length < 2) {
    throw new Error('Invalid export identifier.');
  }

  const safeComment = String(input.comment || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, 500);

  const safeTitle = (String(input.videoTitle || 'Untitled Video').trim() || 'Untitled Video').slice(
    0,
    160
  );

  const ratingId = buildSafeRatingDocId(safeExportKey);
  const payload = {
    userId: user.uid,
    exportKey: safeExportKey,
    rating: normalizedRating,
    comment: safeComment,
    videoTitle: safeTitle,
    isFreeTrial: Boolean(input.isFreeTrial),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'videoRatings', ratingId), payload);
    markExportRatingHandled(safeExportKey);
    return { id: ratingId };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `videoRatings/${ratingId}`);
  }
}

/**
 * Owner-only bounded read of real post-export ratings.
 */
export async function fetchOwnerVideoRatings(): Promise<VideoRatingDoc[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'videoRatings'), orderBy('createdAt', 'desc'), limit(100))
    );
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: String(data.userId || ''),
        exportKey: String(data.exportKey || ''),
        rating: Number(data.rating || 0),
        comment: typeof data.comment === 'string' ? data.comment : '',
        videoTitle: String(data.videoTitle || 'Untitled Video'),
        isFreeTrial: Boolean(data.isFreeTrial),
        createdAtMs: toEpochMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'videoRatings');
  }
}
