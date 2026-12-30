import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';

export type PostingLogStatus =
  | 'posting'
  | 'posted'
  | 'failed'
  | 'skipped_duplicate'
  | 'skipped';

export const AUTOPILOT_SKIPPED_NO_VIDEO_URL_LOG = 'Autopilot skipped: no valid videoUrl';

export interface PostingLogEntry {
  idempotencyKey: string;
  ownerId: string;
  channelId: string;
  storyId: string;
  exportId?: string;
  storyTitle: string;
  platform: string;
  postDate: string; // YYYY-MM-DD (UTC)
  status: PostingLogStatus;
  runId: string;
  attempts: number;
  postId?: string;
  errorMessage?: string;
  lockedAtIso?: string;
  postedAtIso?: string;
  updatedAtIso: string;
}

export interface ExportWebhookRecord {
  exportId: string;
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platforms: string[];
  postDate: string;
  status: 'posting' | 'posted' | 'failed' | 'skipped';
  attempts: number;
  videoUrl?: string;
  errorMessage?: string;
  lockedAtIso?: string;
  postedAtIso?: string;
  updatedAtIso: string;
}

export interface DailyChannelGenerationEntry {
  key: string; // ownerId::channelId::YYYY-MM-DD
  ownerId: string;
  channelId: string;
  postDate: string;
  status: 'generating' | 'completed';
  runId: string;
  storyId?: string;
  storyTitle?: string;
  completedCount?: number;
  completedRunIds?: string[];
  completedTitles?: string[];
  startedAtIso: string;
  completedAtIso?: string;
}

export interface UploadGuardFingerprintRecord {
  hash: string;
  ownerId: string;
  platform: string; // Display name e.g. TikTok, Instagram Reels, YouTube Shorts
  platformSlug: string;
  normalizedMediaUrl: string;
  rawMediaUrl: string;
  normalizedTitle: string;
  storyTitle: string;
  status: 'in_flight' | 'posted' | 'failed';
  runId: string;
  exportId?: string;
  postId?: string;
  errorMessage?: string;
  lockedAtIso?: string;
  postedAtIso?: string;
  updatedAtIso: string;
}

interface PostingStoreData {
  version: 1;
  posts: Record<string, PostingLogEntry>;
  dailyChannels: Record<string, DailyChannelGenerationEntry>;
  webhookExports: Record<string, ExportWebhookRecord>;
  uploadGuardFingerprints: Record<string, UploadGuardFingerprintRecord>;
}

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'posting-idempotency.json');
const STALE_POST_LOCK_TTL_MS = 5 * 60 * 1000;
const STALE_GEN_LOCK_TTL_MS = 20 * 60 * 1000;
export const UPLOAD_GUARD_DUPLICATE_WINDOW_DAYS = 30;
const UPLOAD_GUARD_DUPLICATE_WINDOW_MS = UPLOAD_GUARD_DUPLICATE_WINDOW_DAYS * 24 * 60 * 60 * 1000;

function getStorePath(): string {
  const custom = process.env.POSTING_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function normalizePlatformSlug(platform: string): string {
  return (
    String(platform || 'platform')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'platform'
  );
}

export function sanitizeStoryId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (cleaned.length <= 64 && cleaned.length >= 1) return cleaned;
  const hash = crypto.createHash('sha256').update(String(raw || 'story')).digest('hex').slice(0, 12);
  return `${cleaned.slice(0, 48) || 'story'}_${hash}`;
}

/**
 * Deterministic Firestore-safe idempotency key for storyId + platform + date.
 * Format: <storySlug>__<platformSlug>__<YYYY-MM-DD> (always <= 128 chars, [a-zA-Z0-9_-]).
 */
export function buildPostingIdempotencyKey(
  storyId: string,
  platform: string,
  dateKey = getUtcDateKey()
): string {
  const safeStory = sanitizeStoryId(storyId);
  const safePlatform = normalizePlatformSlug(platform);
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(dateKey) ? dateKey : getUtcDateKey();
  const base = `${safeStory}__${safePlatform}__${safeDate}`;
  if (base.length <= 120) return base;
  const hash = crypto.createHash('sha256').update(`${storyId}|${platform}|${safeDate}`).digest('hex').slice(0, 12);
  return `${safeStory.slice(0, 60)}__${safePlatform}__${safeDate}_${hash}`;
}

function dailyChannelKey(ownerId: string, channelId: string, dateKey: string): string {
  const safeOwner = String(ownerId || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  const safeChannel = String(channelId || 'channel').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
  return `${safeOwner}__${safeChannel}__${dateKey}`;
}

function normalizeStore(raw: unknown): PostingStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<PostingStoreData>;
  return {
    version: 1,
    posts: parsed?.posts && typeof parsed.posts === 'object' ? parsed.posts : {},
    dailyChannels:
      parsed?.dailyChannels && typeof parsed.dailyChannels === 'object'
        ? parsed.dailyChannels
        : {},
    webhookExports:
      parsed?.webhookExports && typeof parsed.webhookExports === 'object'
        ? parsed.webhookExports
        : {},
    uploadGuardFingerprints:
      parsed?.uploadGuardFingerprints && typeof parsed.uploadGuardFingerprints === 'object'
        ? parsed.uploadGuardFingerprints
        : {},
  };
}

function mergeRecordMap<T extends { updatedAtIso?: string; completedAtIso?: string; startedAtIso?: string; status?: string }>(
  a: Record<string, T>,
  b: Record<string, T>
): Record<string, T> {
  const out: Record<string, T> = { ...a };
  const freshness = (r: T) => {
    const ms = Date.parse(r.updatedAtIso || r.completedAtIso || r.startedAtIso || '');
    return Number.isFinite(ms) ? ms : 0;
  };
  // Terminal success must never regress to an in-flight/failed lock.
  const statusRank = (r: T) =>
    r.status === 'posted' || r.status === 'completed'
      ? 3
      : r.status === 'posting' || r.status === 'in_flight' || r.status === 'generating'
      ? 2
      : 1;
  for (const [key, recB] of Object.entries(b)) {
    const recA = out[key];
    if (!recA) {
      out[key] = recB;
      continue;
    }
    const fa = freshness(recA);
    const fb = freshness(recB);
    if (fb > fa || (fb === fa && statusRank(recB) > statusRank(recA))) {
      out[key] = recB;
    }
  }
  return out;
}

/**
 * Union merge for durable persistence: every lock/log map merged by key,
 * newer wins, posted/completed never regresses. Empty local store merged
 * with R2 store yields the R2 store — duplicate-post locks survive redeploy.
 */
export function mergePostingStoreData(
  a: PostingStoreData,
  b: PostingStoreData
): PostingStoreData {
  return {
    version: 1,
    posts: mergeRecordMap(a.posts, b.posts),
    dailyChannels: mergeRecordMap(a.dailyChannels, b.dailyChannels),
    webhookExports: mergeRecordMap(a.webhookExports, b.webhookExports),
    uploadGuardFingerprints: mergeRecordMap(
      a.uploadGuardFingerprints,
      b.uploadGuardFingerprints
    ),
  };
}

const durableStore = new DurableJsonStore<PostingStoreData>({
  stateName: 'posting-idempotency',
  localPath: getStorePath,
  empty: () => ({
    version: 1,
    posts: {},
    dailyChannels: {},
    webhookExports: {},
    uploadGuardFingerprints: {},
  }),
  normalize: normalizeStore,
  merge: mergePostingStoreData,
  isEmpty: (d) =>
    Object.keys(d.posts).length === 0 &&
    Object.keys(d.dailyChannels).length === 0 &&
    Object.keys(d.webhookExports).length === 0 &&
    Object.keys(d.uploadGuardFingerprints).length === 0,
});

/** Hydrate posting locks/logs from R2 before serving (server startup). */
export async function initPostingIdempotencyStore(): Promise<void> {
  await durableStore.init();
}

export async function refreshPostingIdempotencyStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushPostingIdempotencyStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): PostingStoreData {
  return durableStore.load();
}

function saveStore(store: PostingStoreData): void {
  durableStore.save(store);
}

function isStaleIso(iso: string | undefined, ttlMs: number): boolean {
  if (!iso) return true;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return true;
  return Date.now() - ms >= ttlMs;
}

function getCompletedCount(entry?: DailyChannelGenerationEntry): number {
  if (!entry) return 0;
  if (typeof entry.completedCount === 'number' && entry.completedCount >= 0) {
    return entry.completedCount;
  }
  if (Array.isArray(entry.completedRunIds)) {
    return entry.completedRunIds.length;
  }
  return entry.status === 'completed' ? 1 : 0;
}

/**
 * Checks whether a story title has already been generated/posted today for this owner/channel.
 * Prevents duplicate same-story runs on the same day even when 2x/day frequency is selected.
 */
export function hasStoryTitleRunToday(params: {
  ownerId: string;
  channelId: string;
  storyTitle: string;
  dateKey?: string;
}): boolean {
  const cleanTitle = String(params.storyTitle || '').trim().toLowerCase();
  if (!cleanTitle) return false;
  const dateKey = params.dateKey || getUtcDateKey();
  const key = dailyChannelKey(params.ownerId, params.channelId, dateKey);
  const store = loadStore();
  const entry = store.dailyChannels[key];
  if (entry) {
    if ((entry.storyTitle || '').trim().toLowerCase() === cleanTitle) return true;
    if (
      Array.isArray(entry.completedTitles) &&
      entry.completedTitles.some((t) => String(t || '').trim().toLowerCase() === cleanTitle)
    ) {
      return true;
    }
  }
  for (const post of Object.values(store.posts)) {
    if (
      post.ownerId === params.ownerId &&
      post.postDate === dateKey &&
      post.storyTitle.trim().toLowerCase() === cleanTitle &&
      (post.status === 'posted' || post.status === 'posting')
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Checks whether a channel has already completed (or is currently generating)
 * its allowed Autopilot videos (default 1/day, or 2/day ONLY when maxPerDay === 2).
 */
export function checkDailyChannelLimit(params: {
  ownerId: string;
  channelId: string;
  dateKey?: string;
  maxPerDay?: number;
}): {
  allowed: boolean;
  reason?: string;
  existing?: DailyChannelGenerationEntry;
  completedCount: number;
  maxPerDay: number;
} {
  const dateKey = params.dateKey || getUtcDateKey();
  const maxPerDay = params.maxPerDay === 2 ? 2 : 1;
  const key = dailyChannelKey(params.ownerId, params.channelId, dateKey);
  const store = loadStore();
  const entry = store.dailyChannels[key];
  const completedCount = getCompletedCount(entry);

  if (!entry) return { allowed: true, completedCount: 0, maxPerDay };

  if (completedCount >= maxPerDay) {
    return {
      allowed: false,
      reason: `Daily Autopilot limit reached: this channel already generated ${completedCount}/${maxPerDay} video${maxPerDay > 1 ? 's' : ''} on ${dateKey}. Next slot opens tomorrow.`,
      existing: entry,
      completedCount,
      maxPerDay,
    };
  }

  if (entry.status === 'generating' && !isStaleIso(entry.startedAtIso, STALE_GEN_LOCK_TTL_MS)) {
    return {
      allowed: false,
      reason: `This channel is already generating an Autopilot video for ${dateKey}. Please wait for it to finish.`,
      existing: entry,
      completedCount,
      maxPerDay,
    };
  }

  return { allowed: true, existing: entry, completedCount, maxPerDay };
}

export function reserveDailyChannelGeneration(params: {
  ownerId: string;
  channelId: string;
  runId: string;
  dateKey?: string;
  maxPerDay?: number;
  storyTitle?: string;
}): { ok: boolean; reason?: string; key: string; postDate: string } {
  const postDate = params.dateKey || getUtcDateKey();
  const maxPerDay = params.maxPerDay === 2 ? 2 : 1;
  const key = dailyChannelKey(params.ownerId, params.channelId, postDate);
  const store = loadStore();
  const existing = store.dailyChannels[key];
  const completedCount = getCompletedCount(existing);

  if (existing) {
    if (completedCount >= maxPerDay) {
      return {
        ok: false,
        reason: `Daily Autopilot limit reached: this channel already generated ${completedCount}/${maxPerDay} video${maxPerDay > 1 ? 's' : ''} on ${postDate}. Next slot opens tomorrow.`,
        key,
        postDate,
      };
    }
    if (
      existing.status === 'generating' &&
      !isStaleIso(existing.startedAtIso, STALE_GEN_LOCK_TTL_MS)
    ) {
      return {
        ok: false,
        reason: `This channel is already generating its Autopilot video for ${postDate}. Please wait for it to finish.`,
        key,
        postDate,
      };
    }
  }

  store.dailyChannels[key] = {
    key,
    ownerId: params.ownerId,
    channelId: params.channelId,
    postDate,
    status: 'generating',
    runId: params.runId,
    storyTitle: params.storyTitle ? params.storyTitle.trim().slice(0, 160) : existing?.storyTitle,
    completedCount,
    completedRunIds: existing?.completedRunIds ? [...existing.completedRunIds] : [],
    completedTitles: existing?.completedTitles ? [...existing.completedTitles] : [],
    startedAtIso: new Date().toISOString(),
  };
  saveStore(store);
  return { ok: true, key, postDate };
}

export function markDailyChannelGenerated(params: {
  ownerId: string;
  channelId: string;
  runId: string;
  storyId?: string;
  storyTitle?: string;
  dateKey?: string;
}): DailyChannelGenerationEntry {
  const postDate = params.dateKey || getUtcDateKey();
  const key = dailyChannelKey(params.ownerId, params.channelId, postDate);
  const store = loadStore();
  const existing = store.dailyChannels[key];
  const nowIso = new Date().toISOString();

  const prevRunIds = Array.isArray(existing?.completedRunIds)
    ? existing.completedRunIds
    : existing?.status === 'completed' && existing.runId
    ? [existing.runId]
    : [];
  const nextRunIds = prevRunIds.includes(params.runId)
    ? prevRunIds
    : [...prevRunIds, params.runId];

  const prevTitles = Array.isArray(existing?.completedTitles)
    ? existing.completedTitles
    : existing?.storyTitle
    ? [existing.storyTitle]
    : [];
  const cleanTitle = (params.storyTitle || existing?.storyTitle || '').trim().slice(0, 160);
  const nextTitles =
    cleanTitle && !prevTitles.includes(cleanTitle) ? [...prevTitles, cleanTitle] : prevTitles;

  const updated: DailyChannelGenerationEntry = {
    key,
    ownerId: params.ownerId,
    channelId: params.channelId,
    postDate,
    status: 'completed',
    runId: params.runId,
    storyId: params.storyId,
    storyTitle: cleanTitle || existing?.storyTitle,
    completedCount: nextRunIds.length,
    completedRunIds: nextRunIds,
    completedTitles: nextTitles,
    startedAtIso: existing?.startedAtIso || nowIso,
    completedAtIso: nowIso,
  };
  store.dailyChannels[key] = updated;
  saveStore(store);
  return updated;
}

export function releaseDailyChannelGenerationIfFailed(params: {
  ownerId: string;
  channelId: string;
  runId: string;
  dateKey?: string;
}): void {
  const postDate = params.dateKey || getUtcDateKey();
  const key = dailyChannelKey(params.ownerId, params.channelId, postDate);
  const store = loadStore();
  const existing = store.dailyChannels[key];
  if (!existing || existing.status !== 'generating') return;
  if (existing.runId && existing.runId !== params.runId) return;
  const completedCount = getCompletedCount(existing);
  if (completedCount > 0) {
    // Restore previous completed state (e.g., 1st of 2x/day succeeded, 2nd failed)
    store.dailyChannels[key] = {
      ...existing,
      status: 'completed',
      runId: existing.completedRunIds?.[existing.completedRunIds.length - 1] || existing.runId,
    };
  } else {
    delete store.dailyChannels[key];
  }
  saveStore(store);
}

/**
 * Checks the idempotency key `storyId + platform + date` and atomically locks
 * the entry in `posting` state before hitting an external webhook.
 * - `posted` -> returns `skip_duplicate` (never re-posts)
 * - `posting` (non-stale) -> returns `skip_locked` (prevents concurrent double-posts)
 * - missing / `failed` / stale `posting` -> acquires lock and returns `acquired`
 */
export function acquirePlatformPostLock(params: {
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platform: string;
  runId: string;
  dateKey?: string;
}): {
  action: 'acquired' | 'skip_duplicate' | 'skip_locked';
  idempotencyKey: string;
  postDate: string;
  entry: PostingLogEntry;
} {
  const postDate = params.dateKey || getUtcDateKey();
  const idempotencyKey = buildPostingIdempotencyKey(params.storyId, params.platform, postDate);
  const store = loadStore();
  const existing = store.posts[idempotencyKey];
  const nowIso = new Date().toISOString();

  if (existing) {
    if (existing.status === 'posted') {
      return { action: 'skip_duplicate', idempotencyKey, postDate, entry: existing };
    }
    if (existing.status === 'posting' && !isStaleIso(existing.lockedAtIso, STALE_POST_LOCK_TTL_MS)) {
      return { action: 'skip_locked', idempotencyKey, postDate, entry: existing };
    }
  }

  const nextEntry: PostingLogEntry = {
    idempotencyKey,
    ownerId: params.ownerId,
    channelId: params.channelId,
    storyId: sanitizeStoryId(params.storyId),
    storyTitle: String(params.storyTitle || 'Untitled Story').trim().slice(0, 160),
    platform: String(params.platform || '').trim().slice(0, 40),
    postDate,
    status: 'posting',
    runId: String(params.runId || '').slice(0, 128),
    attempts: (existing?.attempts || 0) + 1,
    lockedAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.posts[idempotencyKey] = nextEntry;
  saveStore(store);
  return { action: 'acquired', idempotencyKey, postDate, entry: nextEntry };
}

export function markPlatformPostOutcome(params: {
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platform: string;
  runId: string;
  dateKey?: string;
  status: 'posted' | 'failed';
  postId?: string;
  errorMessage?: string;
}): PostingLogEntry {
  const postDate = params.dateKey || getUtcDateKey();
  const idempotencyKey = buildPostingIdempotencyKey(params.storyId, params.platform, postDate);
  const store = loadStore();
  const existing = store.posts[idempotencyKey];
  const nowIso = new Date().toISOString();

  // Terminal state lock: once posted, never downgrade back to failed
  if (existing?.status === 'posted') {
    return existing;
  }

  const updated: PostingLogEntry = {
    idempotencyKey,
    ownerId: params.ownerId,
    channelId: params.channelId,
    storyId: sanitizeStoryId(params.storyId),
    storyTitle: String(params.storyTitle || existing?.storyTitle || 'Untitled Story')
      .trim()
      .slice(0, 160),
    platform: String(params.platform || existing?.platform || '').trim().slice(0, 40),
    postDate,
    status: params.status,
    runId: String(params.runId || existing?.runId || '').slice(0, 128),
    attempts: existing?.attempts || 1,
    postId: params.postId ? String(params.postId).slice(0, 128) : existing?.postId,
    errorMessage:
      params.status === 'failed'
        ? String(params.errorMessage || 'Webhook dispatch failed').slice(0, 500)
        : undefined,
    postedAtIso: params.status === 'posted' ? nowIso : undefined,
    updatedAtIso: nowIso,
  };

  store.posts[idempotencyKey] = updated;
  saveStore(store);
  return updated;
}

/**
 * Export-level idempotency lock: ensures a webhook is dispatched at most ONCE
 * per exportId. Once status is `posted`, subsequent dispatches with the same
 * exportId are deduped and skipped without hitting Make.com again.
 */
export function acquireExportWebhookLock(params: {
  exportId: string;
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platforms: string[];
  dateKey?: string;
}): {
  action: 'acquired' | 'skip_duplicate' | 'skip_locked';
  exportKey: string;
  record: ExportWebhookRecord;
} {
  const postDate = params.dateKey || getUtcDateKey();
  const exportKey = sanitizeStoryId(params.exportId || params.storyId);
  const store = loadStore();
  const existing = store.webhookExports[exportKey];
  const nowIso = new Date().toISOString();

  if (existing) {
    if (existing.status === 'posted') {
      return { action: 'skip_duplicate', exportKey, record: existing };
    }
    if (
      existing.status === 'posting' &&
      !isStaleIso(existing.lockedAtIso, STALE_POST_LOCK_TTL_MS)
    ) {
      return { action: 'skip_locked', exportKey, record: existing };
    }
  }

  const nextRecord: ExportWebhookRecord = {
    exportId: exportKey,
    ownerId: params.ownerId,
    channelId: params.channelId,
    storyId: sanitizeStoryId(params.storyId),
    storyTitle: String(params.storyTitle || 'Untitled Story').trim().slice(0, 160),
    platforms: Array.from(new Set(params.platforms.filter(Boolean))).slice(0, 4),
    postDate,
    status: 'posting',
    attempts: (existing?.attempts || 0) + 1,
    lockedAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  store.webhookExports[exportKey] = nextRecord;
  saveStore(store);
  return { action: 'acquired', exportKey, record: nextRecord };
}

export function getExportWebhookRecord(exportId: string): ExportWebhookRecord | null {
  const exportKey = sanitizeStoryId(exportId);
  return loadStore().webhookExports[exportKey] || null;
}

export interface MakeDispatchEvidence {
  /** Latest timestamped posted export/platform evidence for this run. */
  sentAtIso?: string;
  sentSource?: 'export_webhook' | 'platform_posting_log';
  /** Latest explicit owner reset audit/tombstone for this run. */
  resetAtIso?: string;
  /** Latest matching non-posted outcome, used to avoid clearing a newer failure. */
  latestOutcomeAtIso?: string;
}

const MAKE_DISPATCH_RESET_MESSAGE =
  'Make dispatch reset by owner after verifying Make queue/posts had no duplicates. One re-send allowed.';

function latestIso(values: Array<string | undefined>): string | undefined {
  let latest: string | undefined;
  let latestMs = 0;
  for (const value of values) {
    const ms = Date.parse(value || '');
    if (Number.isFinite(ms) && ms > latestMs) {
      latestMs = ms;
      latest = value;
    }
  }
  return latest;
}

/**
 * Durable evidence that a run was already dispatched to Make/Buffer.
 *
 * A successful send writes the export webhook record and per-platform
 * posting outcomes before/with the run's make_dispatch_status. If a later
 * publish or stale instance loses that run field, these records are the
 * authoritative backfill source. Explicit reset audits are returned too so
 * reconciliation never resurrects a dispatch the owner deliberately reset.
 */
export function getMakeDispatchEvidence(runId: string): MakeDispatchEvidence {
  const cleanRunId = String(runId || '').trim();
  if (!cleanRunId) return {};
  const exportKey = sanitizeStoryId(cleanRunId);
  const store = loadStore();

  const matchesExport = (record: ExportWebhookRecord) =>
    record.exportId === exportKey || record.storyId === exportKey;
  const matchesPost = (entry: PostingLogEntry) =>
    entry.runId === cleanRunId ||
    entry.exportId === exportKey ||
    entry.storyId === exportKey;

  const exportRecords = Object.values(store.webhookExports).filter(matchesExport);
  const postEntries = Object.values(store.posts).filter(matchesPost);

  const postedExportAt = latestIso(
    exportRecords
      .filter((record) => record.status === 'posted')
      .map((record) => record.postedAtIso || record.updatedAtIso)
  );
  const postedPlatformAt = latestIso(
    postEntries
      .filter(
        (entry) =>
          entry.status === 'posted' && entry.platform !== 'Make Dispatch Reset'
      )
      .map((entry) => entry.postedAtIso || entry.updatedAtIso)
  );
  const sentAtIso = latestIso([postedExportAt, postedPlatformAt]);
  const sentSource = sentAtIso
    ? postedExportAt === sentAtIso
      ? 'export_webhook'
      : 'platform_posting_log'
    : undefined;

  const resetAtIso = latestIso([
    ...postEntries
      .filter(
        (entry) =>
          entry.channelId === 'owner-reset-make-dispatch' ||
          entry.platform === 'Make Dispatch Reset' ||
          entry.errorMessage === MAKE_DISPATCH_RESET_MESSAGE
      )
      .map((entry) => entry.updatedAtIso),
    ...exportRecords
      .filter((record) => record.errorMessage === MAKE_DISPATCH_RESET_MESSAGE)
      .map((record) => record.updatedAtIso),
  ]);

  const latestOutcomeAtIso = latestIso([
    ...exportRecords.map((record) => record.updatedAtIso),
    ...postEntries
      .filter((entry) => entry.platform !== 'Make Dispatch Reset')
      .map((entry) => entry.updatedAtIso),
  ]);

  return { sentAtIso, sentSource, resetAtIso, latestOutcomeAtIso };
}

export function markExportWebhookOutcome(params: {
  exportId: string;
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platforms: string[];
  dateKey?: string;
  status: 'posted' | 'failed' | 'skipped';
  videoUrl?: string;
  errorMessage?: string;
}): ExportWebhookRecord {
  const postDate = params.dateKey || getUtcDateKey();
  const exportKey = sanitizeStoryId(params.exportId || params.storyId);
  const store = loadStore();
  const existing = store.webhookExports[exportKey];
  const nowIso = new Date().toISOString();

  if (existing?.status === 'posted') {
    return existing;
  }

  const updated: ExportWebhookRecord = {
    exportId: exportKey,
    ownerId: params.ownerId,
    channelId: params.channelId,
    storyId: sanitizeStoryId(params.storyId),
    storyTitle: String(params.storyTitle || existing?.storyTitle || 'Untitled Story')
      .trim()
      .slice(0, 160),
    platforms: Array.from(new Set(params.platforms.filter(Boolean))).slice(0, 4),
    postDate,
    status: params.status,
    attempts: existing?.attempts || 1,
    videoUrl: params.videoUrl ? String(params.videoUrl).slice(0, 500) : existing?.videoUrl,
    errorMessage:
      params.status === 'posted'
        ? undefined
        : String(params.errorMessage || AUTOPILOT_SKIPPED_NO_VIDEO_URL_LOG).slice(0, 500),
    postedAtIso: params.status === 'posted' ? nowIso : undefined,
    updatedAtIso: nowIso,
  };

  store.webhookExports[exportKey] = updated;
  saveStore(store);
  return updated;
}

/**
 * Logs `"Autopilot skipped: no valid videoUrl"` into the posting log when an export
 * has an empty, relative, `blob:`, `data:`, non-HTTPS, or otherwise invalid videoUrl.
 * Never marks any platform or export as `posted`, so a valid re-export can still post.
 */
export function recordSkippedInvalidVideoUrl(params: {
  ownerId: string;
  channelId: string;
  storyId: string;
  exportId?: string;
  storyTitle: string;
  platforms: string[];
  runId: string;
  dateKey?: string;
  detail?: string;
}): PostingLogEntry[] {
  const postDate = params.dateKey || getUtcDateKey();
  const exportKey = sanitizeStoryId(params.exportId || params.storyId || params.runId);
  const targetPlatforms =
    Array.isArray(params.platforms) && params.platforms.length > 0
      ? Array.from(new Set(params.platforms.filter(Boolean)))
      : ['TikTok'];
  const message = params.detail
    ? `${AUTOPILOT_SKIPPED_NO_VIDEO_URL_LOG} (${params.detail})`.slice(0, 500)
    : AUTOPILOT_SKIPPED_NO_VIDEO_URL_LOG;

  const store = loadStore();
  const nowIso = new Date().toISOString();
  const entries: PostingLogEntry[] = [];

  for (const platform of targetPlatforms) {
    const idempotencyKey = buildPostingIdempotencyKey(params.storyId, platform, postDate);
    const existing = store.posts[idempotencyKey];
    if (existing?.status === 'posted') {
      entries.push(existing);
      continue;
    }

    const skippedEntry: PostingLogEntry = {
      idempotencyKey,
      ownerId: params.ownerId,
      channelId: params.channelId,
      storyId: sanitizeStoryId(params.storyId),
      exportId: exportKey,
      storyTitle: String(params.storyTitle || existing?.storyTitle || 'Untitled Story')
        .trim()
        .slice(0, 160),
      platform: String(platform).trim().slice(0, 40),
      postDate,
      status: 'skipped',
      runId: String(params.runId || existing?.runId || '').slice(0, 128),
      attempts: (existing?.attempts || 0) + 1,
      errorMessage: message,
      updatedAtIso: nowIso,
    };

    store.posts[idempotencyKey] = skippedEntry;
    entries.push(skippedEntry);
  }

  const existingExport = store.webhookExports[exportKey];
  if (existingExport?.status !== 'posted') {
    store.webhookExports[exportKey] = {
      exportId: exportKey,
      ownerId: params.ownerId,
      channelId: params.channelId,
      storyId: sanitizeStoryId(params.storyId),
      storyTitle: String(params.storyTitle || 'Untitled Story').trim().slice(0, 160),
      platforms: targetPlatforms.slice(0, 4),
      postDate,
      status: 'skipped',
      attempts: (existingExport?.attempts || 0) + 1,
      errorMessage: message,
      updatedAtIso: nowIso,
    };
  }

  saveStore(store);
  return entries;
}

export function listPostingLogs(params: {
  ownerId: string;
  ownerIds?: string[];
  channelId?: string;
  limit?: number;
}): {
  logs: PostingLogEntry[];
  warnings: PostingLogEntry[];
  dailyChannels: DailyChannelGenerationEntry[];
} {
  const store = loadStore();
  const maxItems = Math.max(1, Math.min(200, params.limit || 60));
  const allowedOwners = new Set<string>(
    params.ownerIds && params.ownerIds.length > 0 ? params.ownerIds : [params.ownerId]
  );

  const logs = Object.values(store.posts)
    .filter((entry) => {
      // Owner dispatch-reset audits are tombstones, not warnings or current
      // posting state; evidence lookup reads the raw store directly.
      if (entry.platform === 'Make Dispatch Reset' ||
          entry.channelId === 'owner-reset-make-dispatch' ||
          entry.errorMessage === MAKE_DISPATCH_RESET_MESSAGE) return false;
      if (!allowedOwners.has(entry.ownerId)) return false;
      if (params.channelId && entry.channelId !== params.channelId) return false;
      return true;
    })
    .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
    .slice(0, maxItems);

  const warnings = logs.filter(
    (entry) =>
      entry.status === 'skipped' ||
      (entry.errorMessage || '').includes(AUTOPILOT_SKIPPED_NO_VIDEO_URL_LOG)
  );

  const today = getUtcDateKey();
  const dailyChannels = Object.values(store.dailyChannels).filter(
    (entry) =>
      allowedOwners.has(entry.ownerId) &&
      entry.postDate === today &&
      (!params.channelId || entry.channelId === params.channelId)
  );

  return { logs, warnings, dailyChannels };
}

// =============================================================================
// UPLOAD GUARD — STRICT 30-DAY DUPLICATE & IN-FLIGHT UPLOAD PREVENTION
// Hashes normalized mediaUrl + normalized title + canonical platform
// =============================================================================

export function canonicalizeUploadGuardPlatform(rawPlatform: string): {
  slug: string;
  displayName: string;
} {
  const cleaned = String(rawPlatform || '').trim();
  const lower = cleaned.toLowerCase();
  if (lower.includes('tiktok') || lower === 'tt') {
    return { slug: 'tiktok', displayName: 'TikTok' };
  }
  if (lower.includes('instagram') || lower === 'ig' || lower === 'ig_reels') {
    return { slug: 'instagram_reels', displayName: 'Instagram Reels' };
  }
  if (lower.includes('youtube') || lower === 'yt' || lower === 'shorts') {
    return { slug: 'youtube_shorts', displayName: 'YouTube Shorts' };
  }
  if (lower.includes('facebook') || lower === 'fb') {
    return { slug: 'facebook_reels', displayName: 'Facebook Reels' };
  }
  const slug = normalizePlatformSlug(cleaned);
  return { slug, displayName: cleaned || 'Platform' };
}

export function normalizeUploadGuardTitle(rawTitle: string): string {
  return String(rawTitle || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/#[a-z0-9_]+/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function normalizeUploadGuardMediaUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';

  // Extract canonical ID from LoopReel proxy URLs (/api/download-mp4?id=...)
  const proxyMatch = trimmed.match(/\/api\/download-mp4\?([^#]+)/i);
  if (proxyMatch) {
    const params = new URLSearchParams(proxyMatch[1]);
    const idParam = (params.get('id') || '').trim();
    if (idParam) {
      return normalizeUploadGuardMediaUrl(idParam);
    }
  }

  // Canonicalize local /api/renders/<filename> regardless of domain (ai.studio vs tryloopreel.com)
  const rendersMatch = trimmed.match(/\/api\/renders\/([a-zA-Z0-9._-]+)/i);
  if (rendersMatch) {
    return `render://${rendersMatch[1].toLowerCase()}`;
  }

  // For external HTTPS URLs, normalize scheme+host and drop transient query/hash cache-busters
  try {
    const parsed = new URL(trimmed);
    const cleanPath = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.protocol.toLowerCase()}//${parsed.host.toLowerCase()}${cleanPath}`;
  } catch {
    return trimmed.split('?')[0].split('#')[0].toLowerCase();
  }
}

export function buildUploadGuardFingerprint(params: {
  mediaUrl: string;
  title: string;
  platform: string;
}): {
  hash: string;
  normalizedMediaUrl: string;
  normalizedTitle: string;
  platformSlug: string;
  platformLabel: string;
} {
  const normalizedMediaUrl = normalizeUploadGuardMediaUrl(params.mediaUrl);
  const normalizedTitle = normalizeUploadGuardTitle(params.title);
  const { slug: platformSlug, displayName: platformLabel } = canonicalizeUploadGuardPlatform(
    params.platform
  );
  const canonicalInput = `${normalizedMediaUrl}|${normalizedTitle}|${platformSlug}`;
  const hash = crypto.createHash('sha256').update(canonicalInput).digest('hex');
  return {
    hash,
    normalizedMediaUrl,
    normalizedTitle,
    platformSlug,
    platformLabel,
  };
}

export function formatUploadGuardDuplicateNotice(
  platformLabel: string,
  reason: 'posted' | 'in_flight' = 'posted'
): string {
  if (reason === 'in_flight') {
    return `Already posted to ${platformLabel} — duplicate blocked by Upload Guard (upload currently in-flight)`;
  }
  return `Already posted to ${platformLabel} — duplicate blocked by Upload Guard`;
}

function isWithinUploadGuardWindow(iso: string | undefined, nowMs: number): boolean {
  if (!iso) return false;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return false;
  return nowMs - parsed < UPLOAD_GUARD_DUPLICATE_WINDOW_MS;
}

function collectCandidateFingerprints(params: {
  mediaUrl: string;
  alternateMediaUrls?: string[];
  title: string;
  platform: string;
}): Array<ReturnType<typeof buildUploadGuardFingerprint>> {
  const rawUrls = [params.mediaUrl, ...(params.alternateMediaUrls || [])]
    .map((u) => String(u || '').trim())
    .filter(Boolean);
  const uniqueUrls = Array.from(new Set(rawUrls));
  if (uniqueUrls.length === 0) {
    return [
      buildUploadGuardFingerprint({
        mediaUrl: '',
        title: params.title,
        platform: params.platform,
      }),
    ];
  }
  const seenHashes = new Set<string>();
  const out: Array<ReturnType<typeof buildUploadGuardFingerprint>> = [];
  for (const url of uniqueUrls) {
    const fp = buildUploadGuardFingerprint({
      mediaUrl: url,
      title: params.title,
      platform: params.platform,
    });
    if (!seenHashes.has(fp.hash)) {
      seenHashes.add(fp.hash);
      out.push(fp);
    }
  }
  return out;
}

/**
 * Read-only pre-check for UI / API to see if (mediaUrl + normalized title + platform)
 * was already posted or is currently in-flight within the last 30 days.
 */
export function checkUploadGuardDuplicateStatus(params: {
  mediaUrl: string;
  alternateMediaUrls?: string[];
  title: string;
  platforms: string[];
  nowMs?: number;
}): Array<{
  platform: string;
  platformLabel: string;
  platformSlug: string;
  blocked: boolean;
  reason?: 'posted' | 'in_flight';
  notice?: string;
  hash: string;
  postedAtIso?: string;
}> {
  const store = loadStore();
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const results: Array<{
    platform: string;
    platformLabel: string;
    platformSlug: string;
    blocked: boolean;
    reason?: 'posted' | 'in_flight';
    notice?: string;
    hash: string;
    postedAtIso?: string;
  }> = [];

  for (const platform of params.platforms) {
    const candidates = collectCandidateFingerprints({
      mediaUrl: params.mediaUrl,
      alternateMediaUrls: params.alternateMediaUrls,
      title: params.title,
      platform,
    });
    const primary = candidates[0];
    let matched: UploadGuardFingerprintRecord | undefined;
    let blockedReason: 'posted' | 'in_flight' | undefined;

    for (const fp of candidates) {
      const existing = store.uploadGuardFingerprints[fp.hash];
      if (!existing) continue;
      if (
        existing.status === 'posted' &&
        isWithinUploadGuardWindow(existing.postedAtIso || existing.updatedAtIso, nowMs)
      ) {
        matched = existing;
        blockedReason = 'posted';
        break;
      }
      if (
        existing.status === 'in_flight' &&
        !isStaleIso(existing.lockedAtIso || existing.updatedAtIso, STALE_POST_LOCK_TTL_MS)
      ) {
        matched = existing;
        blockedReason = 'in_flight';
        break;
      }
    }

    if (matched && blockedReason) {
      results.push({
        platform,
        platformLabel: primary.platformLabel,
        platformSlug: primary.platformSlug,
        blocked: true,
        reason: blockedReason,
        notice: formatUploadGuardDuplicateNotice(primary.platformLabel, blockedReason),
        hash: matched.hash,
        postedAtIso: matched.postedAtIso,
      });
    } else {
      results.push({
        platform,
        platformLabel: primary.platformLabel,
        platformSlug: primary.platformSlug,
        blocked: false,
        hash: primary.hash,
      });
    }
  }

  return results;
}

/**
 * Atomically checks and acquires a 30-day Upload Guard lock for
 * hash(normalizedMediaUrl + normalizedTitle + platform).
 * Blocks if already `posted` within 30 days OR currently `in_flight` (non-stale).
 */
export function acquireUploadGuardDuplicateLock(params: {
  ownerId: string;
  mediaUrl: string;
  alternateMediaUrls?: string[];
  title: string;
  platform: string;
  runId: string;
  exportId?: string;
  nowMs?: number;
}): {
  allowed: boolean;
  action: 'acquired' | 'blocked_duplicate' | 'blocked_in_flight';
  hashes: string[];
  primaryHash: string;
  platformLabel: string;
  platformSlug: string;
  notice?: string;
  record: UploadGuardFingerprintRecord;
} {
  const store = loadStore();
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const candidates = collectCandidateFingerprints({
    mediaUrl: params.mediaUrl,
    alternateMediaUrls: params.alternateMediaUrls,
    title: params.title,
    platform: params.platform,
  });
  const primary = candidates[0];
  const hashes = candidates.map((c) => c.hash);

  for (const fp of candidates) {
    const existing = store.uploadGuardFingerprints[fp.hash];
    if (!existing) continue;
    if (
      existing.status === 'posted' &&
      isWithinUploadGuardWindow(existing.postedAtIso || existing.updatedAtIso, nowMs)
    ) {
      return {
        allowed: false,
        action: 'blocked_duplicate',
        hashes,
        primaryHash: fp.hash,
        platformLabel: fp.platformLabel,
        platformSlug: fp.platformSlug,
        notice: formatUploadGuardDuplicateNotice(fp.platformLabel, 'posted'),
        record: existing,
      };
    }
    if (
      existing.status === 'in_flight' &&
      !isStaleIso(existing.lockedAtIso || existing.updatedAtIso, STALE_POST_LOCK_TTL_MS)
    ) {
      return {
        allowed: false,
        action: 'blocked_in_flight',
        hashes,
        primaryHash: fp.hash,
        platformLabel: fp.platformLabel,
        platformSlug: fp.platformSlug,
        notice: formatUploadGuardDuplicateNotice(fp.platformLabel, 'in_flight'),
        record: existing,
      };
    }
  }

  let primaryRecord: UploadGuardFingerprintRecord | null = null;
  for (const fp of candidates) {
    const rec: UploadGuardFingerprintRecord = {
      hash: fp.hash,
      ownerId: params.ownerId,
      platform: fp.platformLabel,
      platformSlug: fp.platformSlug,
      normalizedMediaUrl: fp.normalizedMediaUrl,
      rawMediaUrl: String(params.mediaUrl || '').slice(0, 500),
      normalizedTitle: fp.normalizedTitle,
      storyTitle: String(params.title || 'Untitled Story').trim().slice(0, 160),
      status: 'in_flight',
      runId: String(params.runId || '').slice(0, 128),
      exportId: params.exportId ? String(params.exportId).slice(0, 128) : undefined,
      lockedAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    store.uploadGuardFingerprints[fp.hash] = rec;
    if (!primaryRecord) primaryRecord = rec;
  }

  saveStore(store);
  return {
    allowed: true,
    action: 'acquired',
    hashes,
    primaryHash: primary.hash,
    platformLabel: primary.platformLabel,
    platformSlug: primary.platformSlug,
    record: primaryRecord!,
  };
}

/**
 * Updates the Upload Guard fingerprint record(s) after a webhook dispatch completes or fails.
 * Terminal lock: once `posted` within the 30-day window, never downgrades back to `failed`.
 */
export function markUploadGuardDuplicateOutcome(params: {
  hashes: string[];
  status: 'posted' | 'failed';
  postId?: string;
  errorMessage?: string;
  nowMs?: number;
}): void {
  if (!Array.isArray(params.hashes) || params.hashes.length === 0) return;
  const store = loadStore();
  const nowMs = typeof params.nowMs === 'number' ? params.nowMs : Date.now();
  const nowIso = new Date(nowMs).toISOString();
  let mutated = false;

  for (const hash of params.hashes) {
    const existing = store.uploadGuardFingerprints[hash];
    if (!existing) continue;
    if (
      existing.status === 'posted' &&
      isWithinUploadGuardWindow(existing.postedAtIso || existing.updatedAtIso, nowMs)
    ) {
      continue;
    }
    store.uploadGuardFingerprints[hash] = {
      ...existing,
      status: params.status,
      postId: params.postId ? String(params.postId).slice(0, 128) : existing.postId,
      errorMessage:
        params.status === 'failed'
          ? String(params.errorMessage || 'Upload dispatch failed').slice(0, 500)
          : undefined,
      postedAtIso: params.status === 'posted' ? nowIso : existing.postedAtIso,
      updatedAtIso: nowIso,
    };
    mutated = true;
  }

  if (mutated) {
    saveStore(store);
  }
}

/**
 * Removes specific Upload Guard fingerprint hashes (used for test cleanup only).
 */
export function clearUploadGuardFingerprints(hashes: string[]): void {
  if (!Array.isArray(hashes) || hashes.length === 0) return;
  const store = loadStore();
  let mutated = false;
  for (const h of hashes) {
    if (store.uploadGuardFingerprints[h]) {
      delete store.uploadGuardFingerprints[h];
      mutated = true;
    }
  }
  if (mutated) saveStore(store);
}



/**
 * Owner-authorized reset after verifying Make queue/posts contain no
 * duplicates. Converts prior export/platform/upload-guard outcomes for this
 * run/export to non-blocking reset tombstones (newer updatedAtIso, so durable
 * R2 merge cannot resurrect posted locks) and writes an audit posting log.
 * Does not send any webhook. A later re-send re-acquires all locks normally,
 * preserving duplicate protection after that one re-send.
 */
export function resetMakeDispatchLocks(params: {
  ownerId: string;
  runId: string;
  exportId?: string;
  storyTitle: string;
}): {
  exportRecordsReset: number;
  platformRecordsReset: number;
  uploadGuardRecordsReset: number;
  auditEntry: PostingLogEntry;
} {
  const store = loadStore();
  const nowIso = new Date().toISOString();
  const runId = String(params.runId || '').slice(0, 128);
  const exportKey = sanitizeStoryId(params.exportId || params.runId);
  const storyKey = sanitizeStoryId(params.runId);
  const message = MAKE_DISPATCH_RESET_MESSAGE;
  let exportRecordsReset = 0;
  let platformRecordsReset = 0;
  let uploadGuardRecordsReset = 0;

  for (const [key, record] of Object.entries(store.webhookExports)) {
    if (key === exportKey || record.exportId === exportKey || record.storyId === storyKey) {
      store.webhookExports[key] = {
        ...record,
        status: 'failed',
        errorMessage: message,
        lockedAtIso: undefined,
        postedAtIso: undefined,
        updatedAtIso: nowIso,
      };
      exportRecordsReset += 1;
    }
  }

  for (const [key, entry] of Object.entries(store.posts)) {
    if (entry.runId === runId || entry.exportId === exportKey || entry.storyId === storyKey) {
      store.posts[key] = {
        ...entry,
        status: 'failed',
        postId: undefined,
        errorMessage: message,
        lockedAtIso: undefined,
        postedAtIso: undefined,
        updatedAtIso: nowIso,
      };
      platformRecordsReset += 1;
    }
  }

  for (const [key, record] of Object.entries(store.uploadGuardFingerprints)) {
    if (record.runId === runId || record.exportId === exportKey || record.exportId === runId) {
      store.uploadGuardFingerprints[key] = {
        ...record,
        status: 'failed',
        postId: undefined,
        errorMessage: message,
        lockedAtIso: undefined,
        postedAtIso: undefined,
        updatedAtIso: nowIso,
      };
      uploadGuardRecordsReset += 1;
    }
  }

  const postDate = getUtcDateKey();
  const auditKey = buildPostingIdempotencyKey(
    `${storyKey}_make_reset_${Date.now()}`,
    'Make Dispatch Reset',
    postDate
  );
  const auditEntry: PostingLogEntry = {
    idempotencyKey: auditKey,
    ownerId: params.ownerId,
    channelId: 'owner-reset-make-dispatch',
    storyId: storyKey,
    exportId: exportKey,
    storyTitle: String(params.storyTitle || 'Untitled Story').trim().slice(0, 160),
    platform: 'Make Dispatch Reset',
    postDate,
    status: 'skipped',
    runId,
    attempts: 1,
    errorMessage: message,
    updatedAtIso: nowIso,
  };
  store.posts[auditKey] = auditEntry;
  saveStore(store);
  return { exportRecordsReset, platformRecordsReset, uploadGuardRecordsReset, auditEntry };
}
