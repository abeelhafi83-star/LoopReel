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
import type { UserProfileDoc } from './autopilotFirestore';
import { captureQaSessionFlag, isQaActivityEvent, QA_UTM_SOURCE } from './qaTraffic';

export { isQaActivityEvent } from './qaTraffic';

export const OWNER_ADMIN_EMAIL = 'abeelhafi83@gmail.com';
const OWNER_DEVICE_FLAG_KEY = 'loopreel_is_owner_device_v1';
const DEVICE_ID_KEY = 'loopreel_device_id_v1';
const UTM_STORAGE_KEY = 'loopreel_utm_v1';
const PURCHASE_ACTIVITY_PREFIX = 'loopreel_activity_purchase_v1_';

export function isOwnerAdminEmail(email?: string | null): boolean {
  return Boolean(email && email.trim().toLowerCase() === OWNER_ADMIN_EMAIL);
}

/**
 * Persist a permanent local flag on any device/browser where the owner signs in
 * so visits, install taps, clicks, exports, etc. stay excluded even when signed out.
 */
export function markCurrentDeviceAsOwner(email?: string | null): void {
  if (!isOwnerAdminEmail(email)) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(OWNER_DEVICE_FLAG_KEY, '1');
    }
  } catch {
    // Ignore storage errors in private/restricted contexts
  }
}

export function isCurrentDeviceFlaggedOwner(): boolean {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(OWNER_DEVICE_FLAG_KEY) === '1';
    }
  } catch {
    // Ignore storage errors
  }
  return false;
}

/**
 * Stable anonymous device/browser ID stored locally so analytics can correlate
 * signed-out visits with the same browser if the owner later signs in on it.
 */
export function getOrCreateDeviceId(): string | undefined {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return undefined;
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{4,120}$/.test(existing)) {
      return existing;
    }
    const generated = `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`
      .replace(/[^a-zA-Z0-9_-]/g, '')
      .slice(0, 64);
    window.localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return undefined;
  }
}

export type ActivityEventType =
  | 'page_visit'
  | 'try_free_clicked'
  | 'preview_created'
  | 'transform_upload'
  | 'transform_generate'
  | 'user_signup'
  | 'free_video_started'
  | 'video_exported'
  | 'purchase_completed'
  | 'install_click_android'
  | 'install_click_ios'
  | 'app_installed';

export type ActivityDevice = 'android' | 'ios' | 'desktop';

export interface ActivityUtmParams {
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
}

export interface ActivityEventMeta extends ActivityUtmParams {
  amountUsd?: number;
  planName?: string;
}

export interface ActivityEventDoc {
  id: string;
  eventType: ActivityEventType;
  device: ActivityDevice;
  source: string;
  path: string;
  isStandalone: boolean;
  actorUid?: string;
  actorName?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  deviceId?: string;
  isOwnerDevice?: boolean;
  isQaSession?: boolean;
  amountUsd?: number;
  planName?: string;
  createdAtMs: number;
}

export interface OwnerActivitySnapshot {
  events: ActivityEventDoc[];
  users: (UserProfileDoc & { createdAtMs: number; updatedAtMs: number })[];
  fetchedAtMs: number;
}

function detectDevice(): ActivityDevice {
  const ua = (typeof navigator !== 'undefined' ? navigator.userAgent : '').toLowerCase();
  if (/iphone|ipad|ipod/.test(ua)) return 'ios';
  if (/android/.test(ua)) return 'android';
  return 'desktop';
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

const SIGNUP_LOGGED_PREFIX = 'loopreel_logged_signup_v1_';
const FREE_VIDEO_STARTED_PREFIX = 'loopreel_free_started_v1_';
const TRY_FREE_CLICKED_SESSION_KEY = 'loopreel_try_free_clicked_v1';
const PREVIEW_CREATED_SESSION_KEY = 'loopreel_preview_created_v1';
const TRANSFORM_UPLOAD_SESSION_KEY = 'loopreel_transform_upload_v1';
const TRANSFORM_GENERATE_SESSION_KEY = 'loopreel_transform_generate_v1';

const inMemoryLoggedKeys = new Set<string>();

/**
 * Capture and persist first-touch UTM parameters (utm_source, utm_medium, utm_campaign)
 * in both sessionStorage and localStorage so subsequent funnel steps keep attribution
 * across Google Sign-In flows, reloads, and query-string cleanup.
 */
export function captureSessionUtmParams(): ActivityUtmParams {
  if (typeof window === 'undefined') return {};
  // Analytics-only: tag Muse QA automated runs for dashboard exclusion.
  captureQaSessionFlag();
  try {
    const params = new URLSearchParams(window.location.search);
    const urlSource = (params.get('utm_source') || '').trim().toLowerCase().slice(0, 60);
    const urlMedium = (params.get('utm_medium') || '').trim().toLowerCase().slice(0, 60);
    const urlCampaign = (params.get('utm_campaign') || '').trim().toLowerCase().slice(0, 100);

    if (urlSource || urlMedium || urlCampaign) {
      const captured: ActivityUtmParams = {
        ...(urlSource ? { utmSource: urlSource } : {}),
        ...(urlMedium ? { utmMedium: urlMedium } : {}),
        ...(urlCampaign ? { utmCampaign: urlCampaign } : {}),
      };
      const serialized = JSON.stringify(captured);
      try {
        window.sessionStorage.setItem(UTM_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage errors
      }
      try {
        window.localStorage.setItem(UTM_STORAGE_KEY, serialized);
      } catch {
        // Ignore storage errors
      }
      return captured;
    }

    const readStored = (storage: Storage | undefined): ActivityUtmParams | null => {
      if (!storage) return null;
      try {
        const raw = storage.getItem(UTM_STORAGE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as ActivityUtmParams;
        const out: ActivityUtmParams = {
          ...(parsed.utmSource ? { utmSource: String(parsed.utmSource).slice(0, 60) } : {}),
          ...(parsed.utmMedium ? { utmMedium: String(parsed.utmMedium).slice(0, 60) } : {}),
          ...(parsed.utmCampaign ? { utmCampaign: String(parsed.utmCampaign).slice(0, 100) } : {}),
        };
        if (out.utmSource || out.utmMedium || out.utmCampaign) return out;
      } catch {
        // Ignore parse/storage errors
      }
      return null;
    };

    return readStored(window.sessionStorage) || readStored(window.localStorage) || {};
  } catch {
    return {};
  }
}

function detectTrafficSource(utm?: ActivityUtmParams): string {
  if (typeof window === 'undefined') return 'direct';
  try {
    const resolvedUtm = utm || captureSessionUtmParams();
    if (resolvedUtm.utmSource) return resolvedUtm.utmSource.slice(0, 60);

    const params = new URLSearchParams(window.location.search);
    const refParam = (params.get('ref') || '').trim().toLowerCase();
    if (refParam) return refParam.slice(0, 60);

    const installParam = (params.get('install') || '').trim().toLowerCase();
    if (installParam === 'ios') return 'ios_install_link';
    if (installParam === 'android') return 'android_install_link';

    const ref = (document.referrer || '').toLowerCase();
    if (ref.includes('tiktok.com')) return 'tiktok';
    if (ref.includes('instagram.com') || ref.includes('l.instagram.com')) return 'instagram';
    if (ref.includes('youtube.com') || ref.includes('youtu.be')) return 'youtube';
    if (ref.includes('bit.ly') || ref.includes('bitly.com')) return 'bitly';
    if (ref.includes('facebook.com') || ref.includes('fb.com')) return 'facebook';
    if (ref.includes('t.co') || ref.includes('x.com') || ref.includes('twitter.com')) return 'x_twitter';
    if (ref.includes('google.')) return 'google';

    try {
      if (window.self !== window.top) return 'studio_preview';
    } catch {
      return 'studio_preview';
    }

    if (detectStandalone()) return 'installed_app';
    return 'direct';
  } catch {
    return 'direct';
  }
}

function buildSafeEventId(): string {
  const ts = Date.now().toString(36);
  const rand = Math.random().toString(36).slice(2, 10);
  return `ev_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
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

/**
 * Append a live visitor or creator activity event to /activityEvents/{eventId}.
 * Fails silently so analytics tracking never disrupts the user experience.
 */
export async function logActivityEvent(
  eventType: ActivityEventType,
  sourceOverride?: string,
  meta?: ActivityEventMeta
): Promise<void> {
  try {
    const currentUser = auth.currentUser;
    if (currentUser?.email && isOwnerAdminEmail(currentUser.email)) {
      markCurrentDeviceAsOwner(currentUser.email);
    }

    const qaSession = captureQaSessionFlag();
    const utm = captureSessionUtmParams();
    const utmSource = (
      qaSession ? QA_UTM_SOURCE : meta?.utmSource || utm.utmSource || ''
    )
      .trim()
      .toLowerCase()
      .slice(0, 60);
    const utmMedium = (meta?.utmMedium || utm.utmMedium || '').trim().toLowerCase().slice(0, 60);
    const utmCampaign = (meta?.utmCampaign || utm.utmCampaign || '').trim().toLowerCase().slice(0, 100);

    const eventId = buildSafeEventId();
    const currentPath =
      typeof window !== 'undefined'
        ? `${window.location.pathname || '/'}${window.location.search || ''}`.slice(0, 120)
        : '/';
    const source =
      (sourceOverride || detectTrafficSource({ utmSource, utmMedium, utmCampaign }) || 'direct')
        .trim()
        .slice(0, 60) || 'direct';

    const ownerFlag =
      isCurrentDeviceFlaggedOwner() || isOwnerAdminEmail(currentUser?.email);
    const deviceId = getOrCreateDeviceId();

    const payload: Record<string, unknown> = {
      eventType,
      device: detectDevice(),
      source,
      path: currentPath || '/',
      isStandalone: detectStandalone(),
      isOwnerDevice: ownerFlag,
      createdAt: serverTimestamp(),
    };

    if (deviceId) {
      payload.deviceId = deviceId;
    }
    if (utmSource) {
      payload.utmSource = utmSource;
    }
    if (utmMedium) {
      payload.utmMedium = utmMedium;
    }
    if (utmCampaign) {
      payload.utmCampaign = utmCampaign;
    }
    if (
      typeof meta?.amountUsd === 'number' &&
      Number.isFinite(meta.amountUsd) &&
      meta.amountUsd >= 0 &&
      meta.amountUsd <= 10000
    ) {
      payload.amountUsd = Number(meta.amountUsd.toFixed(2));
    }
    if (meta?.planName && typeof meta.planName === 'string') {
      const cleanPlan = meta.planName.trim().slice(0, 80);
      if (cleanPlan) payload.planName = cleanPlan;
    }

    if (currentUser?.uid && /^[a-zA-Z0-9_-]{1,128}$/.test(currentUser.uid)) {
      payload.actorUid = currentUser.uid;
      const displayLabel = (currentUser.displayName || currentUser.email || '').trim().slice(0, 80);
      if (displayLabel) {
        payload.actorName = displayLabel;
      }
    }

    await setDoc(doc(db, 'activityEvents', eventId), payload);
  } catch {
    // Never interrupt app UX if offline or blocked by browser privacy tools
  }
}

/**
 * Record at most one page_visit per browser session to stay ultra quota-efficient.
 */
export function logSessionVisitOnce(): void {
  if (typeof window === 'undefined') return;
  // Always capture UTMs on landing even if page_visit already ran this session
  captureSessionUtmParams();
  try {
    const key = 'loopreel_session_visit_v1';
    if (window.sessionStorage.getItem(key) === '1') return;
    window.sessionStorage.setItem(key, '1');
  } catch {
    // Ignore storage restrictions
  }
  void logActivityEvent('page_visit');
}

/**
 * Record at most one try_free_clicked (TryFreeClick) funnel event per browser session
 * with UTM + device attribution and owner exclusion, preventing double-counting.
 */
export function logTryFreeClickOnce(): void {
  if (typeof window === 'undefined') return;
  captureSessionUtmParams();
  if (inMemoryLoggedKeys.has(TRY_FREE_CLICKED_SESSION_KEY)) return;
  try {
    if (window.sessionStorage?.getItem(TRY_FREE_CLICKED_SESSION_KEY) === '1') {
      inMemoryLoggedKeys.add(TRY_FREE_CLICKED_SESSION_KEY);
      return;
    }
    window.sessionStorage?.setItem(TRY_FREE_CLICKED_SESSION_KEY, '1');
  } catch {
    // Fall back to in-memory guard
  }
  inMemoryLoggedKeys.add(TRY_FREE_CLICKED_SESSION_KEY);
  void logActivityEvent('try_free_clicked');
}

/**
 * Record at most one preview_created (PreviewCreated) funnel event per browser session
 * with UTM + device attribution and owner exclusion, preventing double-counting.
 */
export function logPreviewCreatedOnce(): void {
  if (typeof window === 'undefined') return;
  captureSessionUtmParams();
  if (inMemoryLoggedKeys.has(PREVIEW_CREATED_SESSION_KEY)) return;
  try {
    if (window.sessionStorage?.getItem(PREVIEW_CREATED_SESSION_KEY) === '1') {
      inMemoryLoggedKeys.add(PREVIEW_CREATED_SESSION_KEY);
      return;
    }
    window.sessionStorage?.setItem(PREVIEW_CREATED_SESSION_KEY, '1');
  } catch {
    // Fall back to in-memory guard
  }
  inMemoryLoggedKeys.add(PREVIEW_CREATED_SESSION_KEY);
  void logActivityEvent('preview_created');
}

/**
 * Record at most one transform_upload (TransformUpload) funnel event per browser session
 * with UTM + device attribution and owner exclusion, preventing double-counting.
 */
export function logTransformUploadOnce(): void {
  if (typeof window === 'undefined') return;
  captureSessionUtmParams();
  if (inMemoryLoggedKeys.has(TRANSFORM_UPLOAD_SESSION_KEY)) return;
  try {
    if (window.sessionStorage?.getItem(TRANSFORM_UPLOAD_SESSION_KEY) === '1') {
      inMemoryLoggedKeys.add(TRANSFORM_UPLOAD_SESSION_KEY);
      return;
    }
    window.sessionStorage?.setItem(TRANSFORM_UPLOAD_SESSION_KEY, '1');
  } catch {
    // Fall back to in-memory guard
  }
  inMemoryLoggedKeys.add(TRANSFORM_UPLOAD_SESSION_KEY);
  void logActivityEvent('transform_upload');
}

/**
 * Record at most one transform_generate (TransformGenerate) funnel event per browser session
 * (or per transform attempt key) with UTM + device attribution and owner exclusion.
 */
export function logTransformGenerateOnce(attemptKey?: string): void {
  if (typeof window === 'undefined') return;
  captureSessionUtmParams();
  const key = attemptKey
    ? `${TRANSFORM_GENERATE_SESSION_KEY}_${attemptKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`
    : TRANSFORM_GENERATE_SESSION_KEY;
  if (inMemoryLoggedKeys.has(key)) return;
  try {
    if (window.sessionStorage?.getItem(key) === '1') {
      inMemoryLoggedKeys.add(key);
      return;
    }
    window.sessionStorage?.setItem(key, '1');
  } catch {
    // Fall back to in-memory guard
  }
  inMemoryLoggedKeys.add(key);
  void logActivityEvent('transform_generate');
}

/**
 * Record a deduplicated user_signup funnel event once per Firebase UID with UTM + device.
 * Marks owner devices first so owner sign-ins are flagged and excluded from customer stats.
 */
export function logSignupOnceForUser(
  user: { uid?: string | null; email?: string | null } | null | undefined
): void {
  if (!user?.uid) return;
  markCurrentDeviceAsOwner(user.email);
  const key = `${SIGNUP_LOGGED_PREFIX}${user.uid}`;
  if (inMemoryLoggedKeys.has(key)) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (window.localStorage.getItem(key) === '1') {
        inMemoryLoggedKeys.add(key);
        return;
      }
      window.localStorage.setItem(key, '1');
    }
  } catch {
    // Continue with in-memory guard if storage is restricted
  }
  inMemoryLoggedKeys.add(key);
  void logActivityEvent('user_signup');
}

/**
 * Record a deduplicated free_video_started funnel event per project/job with UTM + device.
 */
export function logFreeVideoStartedOnce(jobId?: string): void {
  const cleanJobId = (jobId || 'free_trial').trim().slice(0, 80);
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const key = `${FREE_VIDEO_STARTED_PREFIX}${cleanJobId}`;
      if (window.sessionStorage.getItem(key) === '1') return;
      window.sessionStorage.setItem(key, '1');
    }
  } catch {
    // Continue if storage is restricted
  }
  void logActivityEvent('free_video_started');
}

/**
 * Log a deduplicated purchase_completed activity-feed event from a
 * server-verified Stripe confirmation only. The authoritative Purchase
 * funnel count comes from the server ledger; this client event is only the
 * owner activity feed mirror and must never be derived from URL parameters.
 */
export function logPurchaseActivityOnce(
  verifiedPurchaseEventId: string,
  params: { amountUsd: number; planName: string }
): void {
  const cleanId = (verifiedPurchaseEventId || '').trim();
  if (!cleanId) return;
  if (isOwnerAdminEmail(auth.currentUser?.email) || isCurrentDeviceFlaggedOwner()) return;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const key = `${PURCHASE_ACTIVITY_PREFIX}${cleanId}`;
      if (window.localStorage.getItem(key)) return;
      window.localStorage.setItem(key, String(Date.now()));
    }
  } catch {
    // Continue if storage is restricted
  }
  void logActivityEvent('purchase_completed', undefined, {
    amountUsd: params.amountUsd,
    planName: params.planName,
  });
}

/**
 * Fetch bounded live activity events and registered user profiles for the verified owner.
 */
export async function fetchOwnerActivitySnapshot(): Promise<OwnerActivitySnapshot> {
  const eventsRef = collection(db, 'activityEvents');
  const usersRef = collection(db, 'users');

  let events: ActivityEventDoc[] = [];
  let users: (UserProfileDoc & { createdAtMs: number; updatedAtMs: number })[] = [];

  try {
    const evSnap = await getDocs(query(eventsRef, orderBy('createdAt', 'desc'), limit(500)));
    events = evSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        eventType: (data.eventType || 'page_visit') as ActivityEventType,
        device: (data.device || 'desktop') as ActivityDevice,
        source: String(data.source || 'direct'),
        path: String(data.path || '/'),
        isStandalone: Boolean(data.isStandalone),
        actorUid: typeof data.actorUid === 'string' ? data.actorUid : undefined,
        actorName: typeof data.actorName === 'string' ? data.actorName : undefined,
        utmSource: typeof data.utmSource === 'string' ? data.utmSource : undefined,
        utmMedium: typeof data.utmMedium === 'string' ? data.utmMedium : undefined,
        utmCampaign: typeof data.utmCampaign === 'string' ? data.utmCampaign : undefined,
        deviceId: typeof data.deviceId === 'string' ? data.deviceId : undefined,
        isOwnerDevice: data.isOwnerDevice === true,
        isQaSession: data.isQaSession === true,
        amountUsd: typeof data.amountUsd === 'number' ? data.amountUsd : undefined,
        planName: typeof data.planName === 'string' ? data.planName : undefined,
        createdAtMs: toEpochMs(data.createdAt),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'activityEvents');
  }

  try {
    const usersSnap = await getDocs(query(usersRef, limit(200)));
    users = usersSnap.docs
      .map((d) => {
        const data = d.data() as UserProfileDoc;
        return {
          ...data,
          uid: data.uid || d.id,
          createdAtMs: toEpochMs(data.createdAt),
          updatedAtMs: toEpochMs(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtMs - a.createdAtMs);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }

  return {
    events,
    users,
    fetchedAtMs: Date.now(),
  };
}

/**
 * Determine whether an activity event belongs to the owner account, an owner-flagged
 * device/browser, a deviceId associated with the owner, or internal studio previews.
 */
export function buildOwnerExclusionSets(
  events: ActivityEventDoc[],
  users: OwnerActivitySnapshot['users'],
  currentOwnerUid?: string | null,
  currentOwnerDisplayName?: string | null
): {
  ownerUids: Set<string>;
  ownerNames: Set<string>;
  ownerDeviceIds: Set<string>;
} {
  const ownerUids = new Set<string>();
  const ownerNames = new Set<string>([OWNER_ADMIN_EMAIL]);
  const ownerDeviceIds = new Set<string>();

  if (currentOwnerUid) ownerUids.add(currentOwnerUid);
  if (currentOwnerDisplayName?.trim()) {
    ownerNames.add(currentOwnerDisplayName.trim().toLowerCase());
  }

  for (const u of users) {
    if (isOwnerAdminEmail(u.email)) {
      if (u.uid) ownerUids.add(u.uid);
      if (u.email?.trim()) ownerNames.add(u.email.trim().toLowerCase());
      if (u.displayName?.trim()) ownerNames.add(u.displayName.trim().toLowerCase());
    }
  }

  // Pass 1: collect every deviceId tied to an owner account or owner-flagged browser
  for (const ev of events) {
    const actorLower = (ev.actorName || '').trim().toLowerCase();
    const isDirectOwner =
      ev.isOwnerDevice === true ||
      Boolean(ev.actorUid && ownerUids.has(ev.actorUid)) ||
      Boolean(actorLower && ownerNames.has(actorLower));
    if (isDirectOwner && ev.deviceId) {
      ownerDeviceIds.add(ev.deviceId);
    }
  }

  return { ownerUids, ownerNames, ownerDeviceIds };
}

export function isOwnerActivityEvent(
  ev: ActivityEventDoc,
  sets: {
    ownerUids: Set<string>;
    ownerNames: Set<string>;
    ownerDeviceIds: Set<string>;
  }
): boolean {
  if (ev.isOwnerDevice === true) return true;
  if (ev.source === 'studio_preview') return true;
  if (ev.actorUid && sets.ownerUids.has(ev.actorUid)) return true;
  const actorLower = (ev.actorName || '').trim().toLowerCase();
  if (actorLower && sets.ownerNames.has(actorLower)) return true;
  if (ev.deviceId && sets.ownerDeviceIds.has(ev.deviceId)) return true;
  return false;
}

/**
 * Owner-only helper to delete a specific test event from the live activity feed.
 */
export async function deleteOwnerActivityEvent(eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'activityEvents', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `activityEvents/${eventId}`);
  }
}
