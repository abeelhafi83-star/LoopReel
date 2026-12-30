/**
 * Muse QA traffic tagging (analytics-only).
 *
 * Automated QA browser runs open the app with either:
 *   ?utm_source=muse_qa
 *   ?lr_qa=1
 * The flag is persisted for the browser session so later funnel steps
 * (TryFreeClick, PreviewCreated, SignUp, Export...) in the same QA run stay
 * tagged even after the query string is cleaned. Owner Dashboard excludes
 * these events from Real Visits/funnel under "Exclude Owner" and shows a
 * visible QA-excluded count.
 *
 * This module is analytics-only: it must never gate auth, credits, purchase
 * recording, or any security decision. Normal ad UTM traffic (any other
 * utm_source, no lr_qa) is completely unaffected.
 */

export const QA_UTM_SOURCE = 'muse_qa';
export const QA_SESSION_STORAGE_KEY = 'loopreel_lr_qa_v1';

export interface QaClassifiableEvent {
  utmSource?: string | null;
  source?: string | null;
  path?: string | null;
  isQaSession?: boolean | null;
}

function normalize(value?: string | null): string {
  return (value || '').trim().toLowerCase();
}

export function isQaUtmSource(value?: string | null): boolean {
  return normalize(value) === QA_UTM_SOURCE;
}

/** True when a query string carries utm_source=muse_qa or lr_qa=1. */
export function hasQaFlagInSearch(search?: string | null): boolean {
  if (!search) return false;
  try {
    const params = new URLSearchParams(
      search.startsWith('?') ? search.slice(1) : search
    );
    if (isQaUtmSource(params.get('utm_source'))) return true;
    const lrQa = normalize(params.get('lr_qa'));
    return lrQa === '1' || lrQa === 'true';
  } catch {
    return false;
  }
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/**
 * Capture the QA flag from the current URL into session storage and report
 * whether this browser session is a QA session. Safe to call repeatedly;
 * a normal (non-QA) visit never sets the flag.
 */
export function captureQaSessionFlag(
  search?: string | null,
  storage?: StorageLike | null
): boolean {
  const store =
    storage ??
    (typeof window !== 'undefined' ? window.sessionStorage : null);
  const flaggedInUrl = hasQaFlagInSearch(
    search ?? (typeof window !== 'undefined' ? window.location.search : '')
  );
  if (flaggedInUrl) {
    try {
      store?.setItem(QA_SESSION_STORAGE_KEY, '1');
    } catch {
      // Storage restricted: URL flag still classifies this page load.
    }
    return true;
  }
  return isQaSessionActive(store);
}

export function isQaSessionActive(storage?: StorageLike | null): boolean {
  const store =
    storage ??
    (typeof window !== 'undefined' ? window.sessionStorage : null);
  try {
    return store?.getItem(QA_SESSION_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Classify a stored activity event as Muse QA traffic. Covers new events
 * (isQaSession / utmSource=muse_qa) and any event whose stored path still
 * carries the QA query flag.
 */
export function isQaActivityEvent(ev: QaClassifiableEvent): boolean {
  if (ev.isQaSession === true) return true;
  if (isQaUtmSource(ev.utmSource)) return true;
  if (isQaUtmSource(ev.source)) return true;
  const path = ev.path || '';
  const qIndex = path.indexOf('?');
  if (qIndex >= 0 && hasQaFlagInSearch(path.slice(qIndex))) return true;
  return false;
}

export function countQaActivityEvents(events: QaClassifiableEvent[]): number {
  return events.filter(isQaActivityEvent).length;
}
