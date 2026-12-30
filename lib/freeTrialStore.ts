import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';

export const FREE_TRIAL_MAX_DURATION_SEC = 60;
export const FREE_TRIAL_END_CARD_CONTEXT = 'free-trial' as const;
/** Deprecated: free scenes are clean; attribution is the end card only. */
export const FREE_TRIAL_WATERMARK_TEXT = '';
const STALE_RESERVATION_TTL_MS = 10 * 60 * 1000;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export type FreeTrialStatusKind = 'eligible' | 'reserved' | 'used';

export interface FreeTrialRecord {
  userId: string;
  status: 'reserved' | 'used';
  reservedAtIso?: string;
  reservedProjectId?: string;
  usedAtIso?: string;
  usedProjectId?: string;
  durationSec?: number;
  updatedAtIso?: string;
}

export interface FreeTrialReleaseTombstone {
  userId: string;
  releasedAtIso: string;
  reservedAtIso?: string;
}

export interface FreeTrialStatusSummary {
  /** Dedicated 1-free-Studio-video token; Transform credits never consume it. */
  dedicatedFreeStudioVideoToken: {
    available: boolean;
    reservedFor: 'studio-free-video';
    transformCanConsume: false;
  };
  eligible: boolean;
  used: boolean;
  status: FreeTrialStatusKind;
  maxDurationSec: number;
  usedAtIso?: string;
  usedProjectId?: string;
}

export interface FreeTrialStoreData {
  version: 1;
  records: Record<string, FreeTrialRecord>;
  releases?: Record<string, FreeTrialReleaseTombstone>;
}

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'free-trial-usage.json');

function getStorePath(): string {
  const custom = process.env.FREE_TRIAL_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function emptyStore(): FreeTrialStoreData {
  return { version: 1, records: {}, releases: {} };
}

function recordTimeMs(record: FreeTrialRecord): number {
  const ms = Date.parse(record.updatedAtIso || record.usedAtIso || record.reservedAtIso || '');
  return Number.isFinite(ms) ? ms : 0;
}

export function normalizeFreeTrialStore(raw: unknown): FreeTrialStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<FreeTrialStoreData>;
  const records: Record<string, FreeTrialRecord> = {};
  if (parsed.records && typeof parsed.records === 'object') {
    for (const [userId, record] of Object.entries(parsed.records)) {
      if (!record || typeof record !== 'object') continue;
      if (record.status !== 'reserved' && record.status !== 'used') continue;
      records[userId] = { ...record, userId: record.userId || userId };
    }
  }
  const releases: Record<string, FreeTrialReleaseTombstone> = {};
  if (parsed.releases && typeof parsed.releases === 'object') {
    for (const [userId, tombstone] of Object.entries(parsed.releases)) {
      if (!tombstone || typeof tombstone !== 'object' || !tombstone.releasedAtIso) continue;
      releases[userId] = { ...tombstone, userId: tombstone.userId || userId };
    }
  }
  return { version: 1, records, releases };
}

function mergeFreeTrialRecord(
  a: FreeTrialRecord | undefined,
  b: FreeTrialRecord | undefined
): FreeTrialRecord | undefined {
  if (!a) return b;
  if (!b) return a;
  // Used is terminal: a stale reserved copy can never make the trial eligible again.
  if (a.status === 'used' || b.status === 'used') {
    const used = [a, b].filter((r) => r.status === 'used');
    used.sort((x, y) => recordTimeMs(x) - recordTimeMs(y));
    const first = used[0];
    const other = first === a ? b : a;
    return {
      ...other,
      ...first,
      status: 'used',
      durationSec: first.durationSec ?? other.durationSec,
      updatedAtIso: first.updatedAtIso || first.usedAtIso,
    };
  }
  return recordTimeMs(b) > recordTimeMs(a) ? b : a;
}

/**
 * Union merge for durable persistence. Used records never regress; a release
 * tombstone removes only the reservation it released (or an older one), while
 * a newer reservation after a release survives. Empty local + durable state
 * therefore restores trial usage instead of granting a second free video.
 */
export function mergeFreeTrialStoreData(
  a: FreeTrialStoreData,
  b: FreeTrialStoreData
): FreeTrialStoreData {
  const left = normalizeFreeTrialStore(a);
  const right = normalizeFreeTrialStore(b);
  const releases: Record<string, FreeTrialReleaseTombstone> = { ...left.releases };
  for (const [userId, tombstone] of Object.entries(right.releases || {})) {
    const existing = releases[userId];
    if (!existing || Date.parse(tombstone.releasedAtIso) > Date.parse(existing.releasedAtIso)) {
      releases[userId] = tombstone;
    }
  }
  const records: Record<string, FreeTrialRecord> = {};
  const userIds = new Set([...Object.keys(left.records), ...Object.keys(right.records)]);
  for (const userId of userIds) {
    const merged = mergeFreeTrialRecord(left.records[userId], right.records[userId]);
    if (!merged) continue;
    const tombstone = releases[userId];
    if (
      merged.status === 'reserved' &&
      tombstone &&
      Date.parse(tombstone.releasedAtIso) >= recordTimeMs(merged) &&
      (!tombstone.reservedAtIso || tombstone.reservedAtIso === merged.reservedAtIso)
    ) {
      continue;
    }
    records[userId] = merged;
  }
  return { version: 1, records, releases };
}

const durableStore = new DurableJsonStore<FreeTrialStoreData>({
  stateName: 'free-trial-usage',
  localPath: getStorePath,
  empty: emptyStore,
  normalize: normalizeFreeTrialStore,
  merge: mergeFreeTrialStoreData,
  isEmpty: (d) =>
    Object.keys(d.records).length === 0 && Object.keys(d.releases || {}).length === 0,
});

/** Hydrate from R2 before serving; seed R2 from a pre-existing local file. */
export async function initFreeTrialStore(): Promise<void> {
  await durableStore.init();
  const current = durableStore.load();
  if (Object.keys(current.records).length > 0 || Object.keys(current.releases || {}).length > 0) {
    durableStore.save(current);
    await durableStore.flushNow();
  }
}

export async function refreshFreeTrialStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushFreeTrialStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): FreeTrialStoreData {
  return durableStore.load();
}

function saveStore(store: FreeTrialStoreData): void {
  durableStore.save(store);
  // Critical entitlement write: write through immediately, not just debounced.
  void durableStore.flushNow();
}

function reapStaleReservation(record: FreeTrialRecord | undefined): boolean {
  if (!record || record.status !== 'reserved') return false;
  const reservedMs = record.reservedAtIso ? Date.parse(record.reservedAtIso) : 0;
  return Number.isFinite(reservedMs) && Date.now() - reservedMs >= STALE_RESERVATION_TTL_MS;
}


function withDedicatedToken(
  s: Omit<FreeTrialStatusSummary, 'dedicatedFreeStudioVideoToken'>
): FreeTrialStatusSummary {
  return {
    ...s,
    dedicatedFreeStudioVideoToken: {
      available: s.eligible,
      reservedFor: 'studio-free-video',
      transformCanConsume: false,
    },
  };
}
export function getFreeTrialStatus(userId: string): FreeTrialStatusSummary {
  if (!SAFE_ID_PATTERN.test(userId)) {
    return withDedicatedToken({
      eligible: false,
      used: false,
      status: 'used',
      maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
    });
  }

  const store = loadStore();
  const record = store.records[userId];
  if (!record) {
    return withDedicatedToken({
      eligible: true,
      used: false,
      status: 'eligible',
      maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
    });
  }

  if (record.status === 'reserved' && reapStaleReservation(record)) {
    delete store.records[userId];
    store.releases = {
      ...(store.releases || {}),
      [userId]: {
        userId,
        releasedAtIso: new Date().toISOString(),
        reservedAtIso: record.reservedAtIso,
      },
    };
    saveStore(store);
    return withDedicatedToken({
      eligible: true,
      used: false,
      status: 'eligible',
      maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
    });
  }

  if (record.status === 'used') {
    return withDedicatedToken({
      eligible: false,
      used: true,
      status: 'used',
      maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
      usedAtIso: record.usedAtIso,
      usedProjectId: record.usedProjectId,
    });
  }

  return withDedicatedToken({
    eligible: false,
    used: false,
    status: 'reserved',
    maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
    usedProjectId: record.reservedProjectId,
  });
}

export function reserveFreeTrialExport(params: {
  userId: string;
  projectId: string;
  durationSec: number;
  hasTrueAnimationScene: boolean;
}): { ok: boolean; statusCode: number; error?: string } {
  if (!SAFE_ID_PATTERN.test(params.userId)) {
    return { ok: false, statusCode: 401, error: 'Valid signed-in account required for free trial.' };
  }

  if (params.hasTrueAnimationScene) {
    return {
      ok: false,
      statusCode: 403,
      error:
        'True AI animation is not included in the free 60s Story Reel. Switch all scenes to AI Images + Camera Motion, or choose a plan ($14.99/$28.99/$58.99) or Build a 40s True AI Video ($9.99).',
    };
  }

  const durationSec = Number(params.durationSec) || 0;
  if (durationSec <= 0 || durationSec > FREE_TRIAL_MAX_DURATION_SEC + 0.5) {
    return {
      ok: false,
      statusCode: 400,
      error: `Free trial videos can be up to ${FREE_TRIAL_MAX_DURATION_SEC} seconds (current: ${Math.round(durationSec)}s). Shorten your scenes or upgrade to a plan.`,
    };
  }

  const store = loadStore();
  const existing = store.records[params.userId];
  if (existing) {
    if (existing.status === 'used') {
      return {
        ok: false,
        statusCode: 403,
        error:
          'Your free 60s Story Reel trial has already been used. Choose a plan ($14.99/$28.99/$58.99) or Build a 40s True AI Video ($9.99) to continue.',
      };
    }
    if (existing.status === 'reserved' && !reapStaleReservation(existing)) {
      return {
        ok: false,
        statusCode: 409,
        error: 'Your free trial video is currently exporting. Please wait for it to finish.',
      };
    }
  }

  const cleanProjectId = String(params.projectId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120) || `trial_${Date.now().toString(36)}`;

  store.records[params.userId] = {
    userId: params.userId,
    status: 'reserved',
    reservedAtIso: new Date().toISOString(),
    reservedProjectId: cleanProjectId,
    durationSec: parseFloat(durationSec.toFixed(1)),
    updatedAtIso: new Date().toISOString(),
  };
  saveStore(store);

  return { ok: true, statusCode: 200 };
}

export function markFreeTrialUsed(params: {
  userId: string;
  projectId: string;
  durationSec?: number;
}): FreeTrialStatusSummary {
  const store = loadStore();
  const existing = store.records[params.userId];
  if (existing?.status === 'used') {
    return withDedicatedToken({
      eligible: false,
      used: true,
      status: 'used',
      maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
      usedAtIso: existing.usedAtIso,
      usedProjectId: existing.usedProjectId,
    });
  }

  const cleanProjectId = String(params.projectId || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120) || `trial_${Date.now().toString(36)}`;
  const usedAtIso = new Date().toISOString();

  store.records[params.userId] = {
    userId: params.userId,
    status: 'used',
    usedAtIso,
    usedProjectId: cleanProjectId,
    durationSec:
      typeof params.durationSec === 'number' && Number.isFinite(params.durationSec)
        ? parseFloat(params.durationSec.toFixed(1))
        : existing?.durationSec,
    updatedAtIso: usedAtIso,
  };
  saveStore(store);

  return withDedicatedToken({
    eligible: false,
    used: true,
    status: 'used',
    maxDurationSec: FREE_TRIAL_MAX_DURATION_SEC,
    usedAtIso,
    usedProjectId: cleanProjectId,
  });
}

export function releaseFreeTrialIfFailed(params: { userId: string }): void {
  const store = loadStore();
  const existing = store.records[params.userId];
  if (!existing || existing.status !== 'reserved') return;
  delete store.records[params.userId];
  store.releases = {
    ...(store.releases || {}),
    [params.userId]: {
      userId: params.userId,
      releasedAtIso: new Date().toISOString(),
      reservedAtIso: existing.reservedAtIso,
    },
  };
  saveStore(store);
}
