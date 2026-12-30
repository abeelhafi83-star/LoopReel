import {
  collection,
  deleteDoc,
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
import { isOwnerAdminEmail } from './activityTracker';
import { computeExitFeedbackCounts } from './exitFeedbackCounts';

export { computeExitFeedbackCounts } from './exitFeedbackCounts';

export const EXIT_FEEDBACK_REASONS = [
  'Too expensive',
  'Confusing',
  'Quality bad',
  'Just looking',
  'Other',
] as const;

export const EXIT_FEEDBACK_TRIGGERS = [
  'free_preview',
  'inline_home',
  'mouse_leave_top',
  'back',
  'visibility_hidden',
  'pagehide_return',
  'preview_close',
  'export_abandon',
  'flow_abandon',
  // Legacy triggers retained so historical responses remain countable.
  'idle_20s',
  'idle_45s',
] as const;

export type ExitFeedbackReason = (typeof EXIT_FEEDBACK_REASONS)[number];
export type ExitFeedbackTrigger = (typeof EXIT_FEEDBACK_TRIGGERS)[number];

export interface ExitFeedbackDoc {
  id: string;
  reason: ExitFeedbackReason | '';
  otherText: string;
  rating: number | null;
  trigger: ExitFeedbackTrigger;
  path: string;
  sessionId: string;
  isGuest: boolean;
  visitorStatus: 'guest' | 'signed_in';
  createdAtMs: number;
}

export interface ExitFeedbackSnapshot {
  items: ExitFeedbackDoc[];
  totalCount: number;
  countsByReason: Record<ExitFeedbackReason, number>;
  countsByTrigger: Record<ExitFeedbackTrigger, number>;
  freePreviewRatedCount: number;
  freePreviewAvgRating: number | null;
  fetchedAtMs: number;
}

const EXIT_FEEDBACK_SHOWN_SESSION_KEY = 'loopreel_exit_feedback_shown_v1';
const EXIT_FEEDBACK_SESSION_ID_KEY = 'loopreel_exit_feedback_session_id_v1';
const EXIT_FEEDBACK_ENGAGED_SESSION_KEY = 'loopreel_exit_feedback_engaged_v1';
const EXIT_FEEDBACK_PENDING_SESSION_KEY = 'loopreel_exit_feedback_pending_v1';
export const GUEST_FEEDBACK_HANDLED_EVENT = 'loopreel:guest-feedback-handled';
export const GUEST_FEEDBACK_ENGAGED_EVENT = 'loopreel:guest-feedback-engaged';
export const GUEST_FEEDBACK_EXIT_INTENT_EVENT = 'loopreel:guest-feedback-exit-intent';
export const GUEST_PREVIEW_SEEN_EVENT = 'loopreel:guest-preview-seen';

let inMemoryExitFeedbackShown = false;
let inMemoryExitFeedbackEngaged = false;
let inMemoryFreePreviewCardOpen = false;
let inMemorySessionId: string | null = null;

export function hasExitFeedbackTriggeredThisSession(): boolean {
  if (inMemoryExitFeedbackShown) return true;
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage?.getItem(EXIT_FEEDBACK_SHOWN_SESSION_KEY) === '1') {
      inMemoryExitFeedbackShown = true;
      return true;
    }
  } catch {
    // Ignore storage restrictions
  }
  return false;
}

export function markExitFeedbackTriggeredThisSession(): void {
  inMemoryExitFeedbackShown = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(EXIT_FEEDBACK_SHOWN_SESSION_KEY, '1');
  } catch {
    // Ignore storage restrictions
  }
  try {
    window.dispatchEvent(new CustomEvent(GUEST_FEEDBACK_HANDLED_EVENT));
  } catch {
    // Ignore restricted event environments
  }
}

/**
 * Meaningful engagement gate: the exit popup must never fire on first load.
 * A completed free preview marks this immediately; the modal also marks it
 * after sustained visible dwell or repeated interaction.
 */
export function hasGuestFeedbackEngagement(): boolean {
  if (inMemoryExitFeedbackEngaged) return true;
  if (typeof window === 'undefined') return false;
  try {
    if (window.sessionStorage?.getItem(EXIT_FEEDBACK_ENGAGED_SESSION_KEY) === '1') {
      inMemoryExitFeedbackEngaged = true;
      return true;
    }
  } catch {
    // Ignore storage restrictions
  }
  return false;
}

export function markGuestFeedbackEngaged(): void {
  if (hasGuestFeedbackEngagement()) return;
  inMemoryExitFeedbackEngaged = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage?.setItem(EXIT_FEEDBACK_ENGAGED_SESSION_KEY, '1');
  } catch {
    // Ignore storage restrictions
  }
  try {
    window.dispatchEvent(new CustomEvent(GUEST_FEEDBACK_ENGAGED_EVENT));
  } catch {
    // Ignore restricted event environments
  }
}

/**
 * Preview seen/completed: arm exit feedback ONLY. This must never open the
 * popup or any feedback card by itself; opening requires a later leave signal
 * (exit-top, Back, visibility/pagehide return, close, or back/abandon).
 */
export function markGuestPreviewSeen(): void {
  markGuestFeedbackEngaged();
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(new CustomEvent(GUEST_PREVIEW_SEEN_EVENT));
  } catch {
    // Ignore restricted event environments
  }
}

/** Ask the mounted modal to open right now (close/back/abandon actions). */
export function requestGuestExitFeedback(trigger: ExitFeedbackTrigger): void {
  if (typeof window === 'undefined') return;
  try {
    window.dispatchEvent(
      new CustomEvent(GUEST_FEEDBACK_EXIT_INTENT_EVENT, { detail: { trigger } })
    );
  } catch {
    // Ignore restricted event environments
  }
}

/**
 * pagehide cannot reliably display UI while the page is being discarded.
 * Remember the intent for this tab session and open immediately if the page
 * returns via bfcache/reload instead of marking feedback as already shown.
 */
export function markPendingGuestExitFeedback(trigger: ExitFeedbackTrigger): void {
  if (typeof window === 'undefined' || hasExitFeedbackTriggeredThisSession()) return;
  try {
    window.sessionStorage?.setItem(EXIT_FEEDBACK_PENDING_SESSION_KEY, trigger);
  } catch {
    // Ignore storage restrictions
  }
}

export function consumePendingGuestExitFeedback(): ExitFeedbackTrigger | null {
  if (typeof window === 'undefined') return null;
  try {
    const pending = window.sessionStorage?.getItem(EXIT_FEEDBACK_PENDING_SESSION_KEY);
    window.sessionStorage?.removeItem(EXIT_FEEDBACK_PENDING_SESSION_KEY);
    return pending && (EXIT_FEEDBACK_TRIGGERS as readonly string[]).includes(pending)
      ? (pending as ExitFeedbackTrigger)
      : null;
  } catch {
    return null;
  }
}

export function setFreePreviewFeedbackCardOpen(open: boolean): void {
  inMemoryFreePreviewCardOpen = open;
}

export function isFreePreviewFeedbackCardOpen(): boolean {
  return inMemoryFreePreviewCardOpen;
}

export function getOrCreateGuestFeedbackSessionId(): string {
  if (inMemorySessionId) return inMemorySessionId;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const existing = window.sessionStorage.getItem(EXIT_FEEDBACK_SESSION_ID_KEY);
      if (existing && /^[a-zA-Z0-9_-]{4,128}$/.test(existing)) {
        inMemorySessionId = existing;
        return existing;
      }
      const generated = `gs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
        .replace(/[^a-zA-Z0-9_-]/g, '')
        .slice(0, 64);
      window.sessionStorage.setItem(EXIT_FEEDBACK_SESSION_ID_KEY, generated);
      inMemorySessionId = generated;
      return generated;
    }
  } catch {
    // Fall back to in-memory ID
  }
  const fallback = `gs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  inMemorySessionId = fallback;
  return fallback;
}

function buildSafeFeedbackId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `fb_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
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
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return Number((val as { seconds: number }).seconds || 0) * 1000;
  }
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}


const EXIT_FEEDBACK_LOCAL_STORAGE_KEY = 'loopreel_exit_feedback_local_v1';

export function readLocalExitFeedback(): ExitFeedbackDoc[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage?.getItem(EXIT_FEEDBACK_LOCAL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ExitFeedbackDoc =>
        Boolean(item && typeof item === 'object' && typeof item.id === 'string')
    );
  } catch {
    return [];
  }
}

export function recordLocalExitFeedback(entry: ExitFeedbackDoc): void {
  if (typeof window === 'undefined') return;
  try {
    const existing = readLocalExitFeedback().filter((item) => item.id !== entry.id);
    const next = [entry, ...existing].slice(0, 200);
    window.localStorage?.setItem(EXIT_FEEDBACK_LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore localStorage quota/privacy errors
  }
}

function removeLocalExitFeedback(feedbackId: string): void {
  if (typeof window === 'undefined') return;
  try {
    const next = readLocalExitFeedback().filter((item) => item.id !== feedbackId);
    window.localStorage?.setItem(EXIT_FEEDBACK_LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Persist a feedback response to localStorage and (for guest sessions) to
 * Firestore /exitFeedback/{feedbackId}.
 * Strictly adheres to firebase-blueprint.json and firestore.rules.
 */
export async function submitGuestExitFeedback(input: {
  reason?: ExitFeedbackReason | '';
  otherText?: string;
  rating?: number | null;
  trigger: ExitFeedbackTrigger;
  path?: string;
}): Promise<{ id: string }> {
  if (!EXIT_FEEDBACK_TRIGGERS.includes(input.trigger)) {
    throw new Error('Invalid feedback trigger.');
  }

  const rawReason = input.reason || '';
  const hasValidReason = (EXIT_FEEDBACK_REASONS as readonly string[]).includes(rawReason);
  const validRating =
    typeof input.rating === 'number' &&
    Number.isInteger(input.rating) &&
    input.rating >= 1 &&
    input.rating <= 5
      ? input.rating
      : null;

  if (!hasValidReason) {
    if (!(input.trigger === 'free_preview' && validRating !== null)) {
      throw new Error('Please choose a reason or star rating before submitting.');
    }
  }

  const sanitizedOtherText = String(input.otherText || '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]+/g, ' ')
    .trim()
    .slice(0, 500);

  const rawPath =
    input.path ||
    (typeof window !== 'undefined'
      ? `${window.location.pathname || '/'}${window.location.search || ''}`
      : '/');
  const safePath = (rawPath.trim() || '/').slice(0, 120);

  const sessionId = getOrCreateGuestFeedbackSessionId();
  const feedbackId = buildSafeFeedbackId();

  const currentUser = auth.currentUser;
  const isGuestSession = !currentUser;
  const visitorStatus: 'guest' | 'signed_in' = isGuestSession ? 'guest' : 'signed_in';

  const localRecord: ExitFeedbackDoc = {
    id: feedbackId,
    reason: hasValidReason ? (rawReason as ExitFeedbackReason) : '',
    otherText: sanitizedOtherText,
    rating: validRating,
    trigger: input.trigger,
    path: safePath,
    sessionId,
    isGuest: isGuestSession,
    visitorStatus,
    createdAtMs: Date.now(),
  };

  // Always log locally so the Owner Dashboard Exit Feedback counter reflects it immediately.
  recordLocalExitFeedback(localRecord);

  // Skip Firestore writes for the owner account so owner testing doesn't pollute customer feedback.
  if (currentUser && isOwnerAdminEmail(currentUser.email)) {
    return { id: feedbackId };
  }

  const payload: Record<string, unknown> = {
    reason: hasValidReason ? rawReason : '',
    otherText: sanitizedOtherText,
    trigger: input.trigger,
    path: safePath,
    sessionId,
    isGuest: isGuestSession,
    visitorStatus,
    createdAt: serverTimestamp(),
  };

  if (validRating !== null) {
    payload.rating = validRating;
  }

  try {
    await setDoc(doc(db, 'exitFeedback', feedbackId), payload);
  } catch (err) {
    // Local record is already saved; swallow Firestore offline/permission glitches gracefully.
    console.warn('[exitFeedback] Firestore write skipped, kept local record:', err);
  }
  return { id: feedbackId };
}

/**
 * Owner-only bounded read of recent guest feedback responses + per-reason & per-trigger counts.
 * Merges Firestore entries with any locally recorded responses (deduplicated by id).
 */
export async function fetchOwnerExitFeedbackSnapshot(): Promise<ExitFeedbackSnapshot> {
  const feedbackRef = collection(db, 'exitFeedback');
  const localItems = readLocalExitFeedback();
  let remoteItems: ExitFeedbackDoc[] = [];

  try {
    const snap = await getDocs(query(feedbackRef, orderBy('createdAt', 'desc'), limit(200)));
    remoteItems = snap.docs.map((d) => {
      const data = d.data();
      const rawReason = typeof data.reason === 'string' ? data.reason : '';
      const reason: ExitFeedbackReason | '' = (EXIT_FEEDBACK_REASONS as readonly string[]).includes(
        rawReason
      )
        ? (rawReason as ExitFeedbackReason)
        : rawReason === ''
        ? ''
        : 'Other';
      const rawTrigger = String(data.trigger || 'idle_45s');
      const trigger: ExitFeedbackTrigger = (EXIT_FEEDBACK_TRIGGERS as readonly string[]).includes(
        rawTrigger
      )
        ? (rawTrigger as ExitFeedbackTrigger)
        : 'idle_45s';
      const rating =
        typeof data.rating === 'number' && data.rating >= 1 && data.rating <= 5
          ? Math.round(data.rating)
          : null;

      return {
        id: d.id,
        reason,
        otherText: typeof data.otherText === 'string' ? data.otherText : '',
        rating,
        trigger,
        path: typeof data.path === 'string' && data.path ? data.path : '/',
        sessionId: typeof data.sessionId === 'string' ? data.sessionId : '',
        isGuest: data.isGuest !== false,
        visitorStatus: data.visitorStatus === 'signed_in' ? 'signed_in' : 'guest',
        createdAtMs: toEpochMs(data.createdAt),
      };
    });
  } catch (err) {
    if (localItems.length === 0) {
      handleFirestoreError(err, OperationType.LIST, 'exitFeedback');
    }
  }

  const byId = new Map<string, ExitFeedbackDoc>();
  for (const item of remoteItems) byId.set(item.id, item);
  for (const item of localItems) {
    if (!byId.has(item.id)) byId.set(item.id, item);
  }
  const items = Array.from(byId.values())
    .sort((a, b) => b.createdAtMs - a.createdAtMs)
    .slice(0, 200);

  const {
    totalCount,
    countsByReason,
    countsByTrigger,
    freePreviewRatedCount,
    freePreviewAvgRating,
  } = computeExitFeedbackCounts(items);

  return {
    items,
    totalCount,
    countsByReason,
    countsByTrigger,
    freePreviewRatedCount,
    freePreviewAvgRating,
    fetchedAtMs: Date.now(),
  };
}

/**
 * Owner-only helper to remove a test or spam exit feedback entry.
 */
export async function deleteOwnerExitFeedback(feedbackId: string): Promise<void> {
  removeLocalExitFeedback(feedbackId);
  try {
    await deleteDoc(doc(db, 'exitFeedback', feedbackId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `exitFeedback/${feedbackId}`);
  }
}
