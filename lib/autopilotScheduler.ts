import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';
import { executeAutopilotRun } from './autopilotRunner.ts';
import type { AutopilotRunProgress, AutopilotRunRequest } from './autopilotRunner.ts';
import { DEFAULT_VISUAL_STYLE_PRESET } from '../src/data/visualStylePresetsCore.ts';
import { isAutopilotPromoHandle } from './videoLayout.ts';
import { validateExternalUrl } from './urlSafety.ts';
import { DEFAULT_YT_MAX_PER_DAY, DEFAULT_YT_MIN_SPACING_HOURS } from './youtubeGuard.ts';
import {
  checkDailyChannelLimit,
  getUtcDateKey,
  markDailyChannelGenerated,
  releaseDailyChannelGenerationIfFailed,
  reserveDailyChannelGeneration,
  type PostingLogEntry,
} from './postingIdempotencyStore.ts';
import {
  getAutomatedDailyGeminiSpendUsd,
  refreshAiUsageStores,
} from './aiUsageLogger.ts';
import {
  DailyCronSpendCapError,
  evaluateDailyCronSpendCap,
  PENDING_OWNER_APPROVAL_LABEL,
  PENDING_OWNER_APPROVAL_STATUS,
  pickNextHighStakesAnimalBondPreset,
  resolveLaneADailyPlan,
} from './laneAPolicy.ts';

export type SchedulerCadence = 'daily' | 'every_other_day' | 'three_per_week' | 'weekly';

export interface ScheduledAutopilotChannel {
  channelId: string;
  ownerId: string;
  channelName: string;
  niche: string;
  visualStyle: string;
  videoLength: '15s' | '30s' | '60s';
  voice: string;
  cadence: SchedulerCadence;
  postTimeUtc: string;
  platforms: string[];
  webhookUrl: string;
  autoPublish: boolean;
  isActive: boolean;
  nextRunAt: string;
  lastRunAt: string;
  recentTopics: string[];
  totalGenerated: number;
  creditsRemainingSnapshot: number;
  /** Server-derived only from verified owner Firebase token — never trusted from client body */
  unlimitedCredits?: boolean;
  youtubeMinSpacingHours: number;
  youtubeMaxPerDay: number;
  fullAnimatedVideo?: boolean;
  captionPosition?: 'top' | 'center' | 'bottom';
  originUrl: string;
  updatedAtIso: string;
}

export interface CompletedBackgroundRun {
  runId: string;
  ownerId: string;
  channelId: string;
  topic: string;
  title: string;
  script: string;
  sceneCount: number;
  durationSec: number;
  status: 'awaiting_approval' | 'published' | 'failed';
  videoUrl: string;
  coverUrl: string;
  voiceoverUrl: string;
  errorMessage: string;
  creditCost: number;
  completedAtIso: string;
  postingResults?: PostingLogEntry[];
  mediaUrl?: string;
  size?: number;
  sizeBytes?: number;
  mediaId?: string;
  mediaStatus?: 'ready' | 'missing_media' | 'upload_failed';
  readyStatus?: 'ready' | 'missing_media' | 'upload_failed';
  triggerSource?: 'scheduled';
  endCardApplied?: boolean;
  endCardContext?: string;
  approvalStatus?: typeof PENDING_OWNER_APPROVAL_STATUS;
  approvalLabel?: typeof PENDING_OWNER_APPROVAL_LABEL;
}

export interface SchedulerChannelTombstone {
  ownerId: string;
  channelId: string;
  deletedAtIso: string;
}

export interface SchedulerRunAckTombstone {
  ownerId: string;
  runId: string;
  acknowledgedAtIso: string;
}

export interface SchedulerStoreFile {
  version: 1;
  channels: Record<string, ScheduledAutopilotChannel>;
  pendingCompletedRuns: CompletedBackgroundRun[];
  deletedChannels?: Record<string, SchedulerChannelTombstone>;
  acknowledgedRuns?: Record<string, SchedulerRunAckTombstone>;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DEFAULT_STORE_PATH = path.join(DATA_DIR, 'autopilot-schedules.json');

function getStorePath(): string {
  const custom = process.env.AUTOPILOT_SCHEDULES_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}
const SCHEDULER_TICK_MS = 60_000;
const ALLOWED_PLATFORMS = new Set([
  'TikTok',
  'YouTube Shorts',
  'Instagram Reels',
  'Facebook Reels',
]);
const ALLOWED_VOICES = new Set(['Kore', 'Charon', 'Puck', 'Fenrir', 'Zephyr']);
const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

let store: SchedulerStoreFile = {
  version: 1,
  channels: {},
  pendingCompletedRuns: [],
  deletedChannels: {},
  acknowledgedRuns: {},
};

let schedulerInterval: NodeJS.Timeout | null = null;
let isTickRunning = false;
let lastTickAtIso: string | null = null;
const activeBackgroundRuns = new Map<string, AutopilotRunProgress>();

function channelKey(ownerId: string, channelId: string): string {
  return `${ownerId}::${channelId}`;
}

function computeCreditCost(
  length: '15s' | '30s' | '60s',
  fullAnimatedVideo = false
): number {
  if (fullAnimatedVideo) {
    return length === '60s' ? 144 : length === '30s' ? 90 : 54;
  }
  return length === '60s' ? 12 : length === '30s' ? 6 : 4;
}

function sanitizePostTime(raw: string): string {
  const trimmed = (raw || '').trim();
  return TIME_PATTERN.test(trimmed) ? trimmed : '14:00';
}

export function computeNextScheduledRunIso(
  cadence: SchedulerCadence,
  postTimeUtc: string,
  fromDate = new Date()
): string {
  const safeTime = sanitizePostTime(postTimeUtc);
  const [hh, mm] = safeTime.split(':').map(Number);
  const daysToAdd =
    cadence === 'daily'
      ? 1
      : cadence === 'every_other_day'
      ? 2
      : cadence === 'three_per_week'
      ? 2
      : 7;

  const next = new Date(
    Date.UTC(
      fromDate.getUTCFullYear(),
      fromDate.getUTCMonth(),
      fromDate.getUTCDate() + daysToAdd,
      hh,
      mm,
      0
    )
  );
  return next.toISOString();
}

function emptySchedulerStore(): SchedulerStoreFile {
  return {
    version: 1,
    channels: {},
    pendingCompletedRuns: [],
    deletedChannels: {},
    acknowledgedRuns: {},
  };
}

export function normalizeSchedulerStore(raw: unknown): SchedulerStoreFile {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<SchedulerStoreFile>;
  const channels: Record<string, ScheduledAutopilotChannel> = {};
  if (parsed.channels && typeof parsed.channels === 'object') {
    for (const [key, channel] of Object.entries(parsed.channels)) {
      if (!channel || typeof channel !== 'object' || !channel.ownerId || !channel.channelId) {
        continue;
      }
      channels[key] = {
        ...channel,
        recentTopics: Array.isArray(channel.recentTopics) ? channel.recentTopics : [],
        platforms: Array.isArray(channel.platforms) ? channel.platforms : [],
        totalGenerated: Math.max(0, Number(channel.totalGenerated) || 0),
      };
    }
  }
  const pendingCompletedRuns = (Array.isArray(parsed.pendingCompletedRuns)
    ? parsed.pendingCompletedRuns
    : []
  )
    .filter((run) => run && typeof run === 'object' && run.runId && run.ownerId)
    .slice(0, 200);
  const deletedChannels: Record<string, SchedulerChannelTombstone> = {};
  if (parsed.deletedChannels && typeof parsed.deletedChannels === 'object') {
    for (const [key, tombstone] of Object.entries(parsed.deletedChannels)) {
      if (tombstone?.ownerId && tombstone?.channelId && tombstone?.deletedAtIso) {
        deletedChannels[key] = tombstone;
      }
    }
  }
  const acknowledgedRuns: Record<string, SchedulerRunAckTombstone> = {};
  if (parsed.acknowledgedRuns && typeof parsed.acknowledgedRuns === 'object') {
    for (const [key, tombstone] of Object.entries(parsed.acknowledgedRuns)) {
      if (tombstone?.ownerId && tombstone?.runId && tombstone?.acknowledgedAtIso) {
        acknowledgedRuns[key] = tombstone;
      }
    }
  }
  return { version: 1, channels, pendingCompletedRuns, deletedChannels, acknowledgedRuns };
}

function timeMs(iso?: string): number {
  const ms = Date.parse(iso || '');
  return Number.isFinite(ms) ? ms : 0;
}

function mergeScheduledChannel(
  a: ScheduledAutopilotChannel,
  b: ScheduledAutopilotChannel
): ScheduledAutopilotChannel {
  const newer = timeMs(b.updatedAtIso) > timeMs(a.updatedAtIso) ? b : a;
  const older = newer === b ? a : b;
  const lastRunAt =
    timeMs(a.lastRunAt) >= timeMs(b.lastRunAt) ? a.lastRunAt : b.lastRunAt;
  return {
    ...older,
    ...newer,
    // A stale instance must not wipe a configured webhook or rewind run
    // memory/counters; explicit pause/active and schedule fields still come
    // from the newer record.
    webhookUrl: newer.webhookUrl || older.webhookUrl,
    lastRunAt,
    nextRunAt: lastRunAt === older.lastRunAt && timeMs(older.lastRunAt) > timeMs(newer.lastRunAt)
      ? older.nextRunAt
      : newer.nextRunAt,
    recentTopics: Array.from(
      new Set([...(newer.recentTopics || []), ...(older.recentTopics || [])])
    ).slice(0, 25),
    totalGenerated: Math.max(a.totalGenerated || 0, b.totalGenerated || 0),
  };
}

/**
 * Union merge for durable persistence: channels and pending completed runs
 * from both sides survive; deletion/ack tombstones remove only records at or
 * before the tombstone, so stale copies cannot resurrect deleted schedules
 * or acknowledged runs, while recreations after deletion survive. Empty
 * local + durable state restores schedules instead of resetting them.
 */
export function mergeSchedulerStoreData(
  a: SchedulerStoreFile,
  b: SchedulerStoreFile
): SchedulerStoreFile {
  const left = normalizeSchedulerStore(a);
  const right = normalizeSchedulerStore(b);

  const deletedChannels: Record<string, SchedulerChannelTombstone> = {
    ...left.deletedChannels,
  };
  for (const [key, tombstone] of Object.entries(right.deletedChannels || {})) {
    const existing = deletedChannels[key];
    if (!existing || timeMs(tombstone.deletedAtIso) > timeMs(existing.deletedAtIso)) {
      deletedChannels[key] = tombstone;
    }
  }
  const channels: Record<string, ScheduledAutopilotChannel> = { ...left.channels };
  for (const [key, channel] of Object.entries(right.channels)) {
    channels[key] = channels[key] ? mergeScheduledChannel(channels[key], channel) : channel;
  }
  for (const [key, channel] of Object.entries(channels)) {
    const tombstone = deletedChannels[key];
    if (tombstone && timeMs(tombstone.deletedAtIso) >= timeMs(channel.updatedAtIso)) {
      delete channels[key];
    }
  }

  const acknowledgedRuns: Record<string, SchedulerRunAckTombstone> = {
    ...left.acknowledgedRuns,
  };
  for (const [key, tombstone] of Object.entries(right.acknowledgedRuns || {})) {
    const existing = acknowledgedRuns[key];
    if (!existing || timeMs(tombstone.acknowledgedAtIso) > timeMs(existing.acknowledgedAtIso)) {
      acknowledgedRuns[key] = tombstone;
    }
  }
  const runsById = new Map<string, CompletedBackgroundRun>();
  for (const run of [...left.pendingCompletedRuns, ...right.pendingCompletedRuns]) {
    const existing = runsById.get(run.runId);
    if (!existing || timeMs(run.completedAtIso) >= timeMs(existing.completedAtIso)) {
      runsById.set(run.runId, run);
    }
  }
  const pendingCompletedRuns = Array.from(runsById.values())
    .filter((run) => {
      const tombstone = acknowledgedRuns[`${run.ownerId}::${run.runId}`];
      return !tombstone || timeMs(run.completedAtIso) > timeMs(tombstone.acknowledgedAtIso);
    })
    .sort((x, y) => timeMs(y.completedAtIso) - timeMs(x.completedAtIso))
    .slice(0, 200);

  return { version: 1, channels, pendingCompletedRuns, deletedChannels, acknowledgedRuns };
}

const durableStore = new DurableJsonStore<SchedulerStoreFile>({
  stateName: 'autopilot-schedules',
  localPath: getStorePath,
  empty: emptySchedulerStore,
  normalize: normalizeSchedulerStore,
  merge: mergeSchedulerStoreData,
  isEmpty: (d) =>
    Object.keys(d.channels).length === 0 &&
    d.pendingCompletedRuns.length === 0 &&
    Object.keys(d.deletedChannels || {}).length === 0 &&
    Object.keys(d.acknowledgedRuns || {}).length === 0,
});

/** Hydrate from R2 before serving; seed R2 from a pre-existing local file. */
export async function initAutopilotSchedulerStore(): Promise<void> {
  await durableStore.init();
  store = durableStore.load();
  if (
    Object.keys(store.channels).length > 0 ||
    store.pendingCompletedRuns.length > 0 ||
    Object.keys(store.deletedChannels || {}).length > 0 ||
    Object.keys(store.acknowledgedRuns || {}).length > 0
  ) {
    durableStore.save(store);
    await durableStore.flushNow();
    store = durableStore.load();
  }
}

export async function refreshAutopilotSchedulerStore(): Promise<void> {
  await durableStore.refreshIfStale();
  store = durableStore.load();
}

export async function flushAutopilotSchedulerStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): SchedulerStoreFile {
  store = durableStore.load();
  return store;
}

function persistStore(): void {
  durableStore.save(store);
  store = durableStore.load();
  void durableStore.flushNow();
}

export interface ChannelSyncInput {
  id: string;
  channelName: string;
  niche: string;
  visualStyle?: string;
  videoLength?: string;
  voice?: string;
  cadence?: string;
  postTimeUtc?: string;
  platforms?: unknown;
  webhookUrl?: string;
  autoPublish?: boolean;
  isActive?: boolean;
  nextRunAt?: string;
  lastRunAt?: string;
  recentTopics?: unknown;
  totalGenerated?: number;
  fullAnimatedVideo?: boolean;
  captionPosition?: 'top' | 'center' | 'bottom';
}

/**
 * Replaces/updates the server-side scheduled channels belonging strictly to `ownerId`.
 * Validates every field and blocks internal/private webhook URLs before persisting.
 */
export function syncOwnerSchedules(params: {
  ownerId: string;
  channels: ChannelSyncInput[];
  creditsRemaining: number;
  unlimitedCredits?: boolean;
  youtubeMinSpacingHours?: number;
  youtubeMaxPerDay?: number;
  originUrl: string;
}): ScheduledAutopilotChannel[] {
  const { ownerId, channels, creditsRemaining, originUrl } = params;
  const unlimitedCredits = Boolean(params.unlimitedCredits);
  const minSpacing = Math.max(
    1,
    Math.min(48, Number(params.youtubeMinSpacingHours) || DEFAULT_YT_MIN_SPACING_HOURS)
  );
  const maxPerDay = Math.max(
    1,
    Math.min(10, Number(params.youtubeMaxPerDay) || DEFAULT_YT_MAX_PER_DAY)
  );
  const safeCredits = Math.max(0, Math.min(100000, Math.floor(Number(creditsRemaining) || 0)));

  loadStore();
  const incomingIds = new Set<string>();
  const nowIso = new Date().toISOString();

  for (const raw of (channels || []).slice(0, 25)) {
    if (!raw || typeof raw.id !== 'string' || !/^[a-zA-Z0-9_-]{2,128}$/.test(raw.id)) {
      continue;
    }

    const niche = typeof raw.niche === 'string' ? raw.niche.trim().slice(0, 400) : '';
    const channelName =
      typeof raw.channelName === 'string' ? raw.channelName.trim().slice(0, 100) : '';
    if (niche.length < 4 || channelName.length < 2) {
      continue;
    }

    const cadence: SchedulerCadence =
      raw.cadence === 'daily' ||
      raw.cadence === 'every_other_day' ||
      raw.cadence === 'three_per_week' ||
      raw.cadence === 'weekly'
        ? raw.cadence
        : 'daily';

    const videoLength: '15s' | '30s' | '60s' =
      raw.videoLength === '15s' || raw.videoLength === '30s' || raw.videoLength === '60s'
        ? raw.videoLength
        : '30s';

    const voice =
      typeof raw.voice === 'string' && ALLOWED_VOICES.has(raw.voice) ? raw.voice : 'Kore';

    const platforms = Array.isArray(raw.platforms)
      ? Array.from(
          new Set(
            raw.platforms.filter(
              (p): p is string => typeof p === 'string' && ALLOWED_PLATFORMS.has(p)
            )
          )
        ).slice(0, 4)
      : ['TikTok', 'YouTube Shorts'];

    let cleanWebhook = typeof raw.webhookUrl === 'string' ? raw.webhookUrl.trim().slice(0, 500) : '';
    if (cleanWebhook) {
      try {
        validateExternalUrl(cleanWebhook);
      } catch {
        // Strip unsafe or private webhook URLs so background jobs never target internal hosts
        cleanWebhook = '';
      }
    }

    const key = channelKey(ownerId, raw.id);
    const existing = store.channels[key];

    const parsedNextMs = raw.nextRunAt ? Date.parse(raw.nextRunAt) : NaN;
    const safePostTime = sanitizePostTime(raw.postTimeUtc || '14:00');
    let nextRunAt = Number.isFinite(parsedNextMs)
      ? new Date(parsedNextMs).toISOString()
      : computeNextScheduledRunIso(cadence, safePostTime);

    // If the server already ran this channel more recently than the client's Firestore snapshot,
    // preserve the server's newer nextRunAt and topic memory until client catches up.
    const existingLastMs = existing?.lastRunAt ? Date.parse(existing.lastRunAt) : 0;
    const incomingLastMs = raw.lastRunAt ? Date.parse(raw.lastRunAt) : 0;
    const serverIsNewer =
      existing && Number.isFinite(existingLastMs) && existingLastMs > (incomingLastMs || 0);

    if (serverIsNewer && existing.nextRunAt) {
      nextRunAt = existing.nextRunAt;
    }

    const incomingTopics = Array.isArray(raw.recentTopics)
      ? raw.recentTopics
          .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
          .map((t) => t.trim().slice(0, 240))
      : [];

    const mergedTopics = Array.from(
      new Set([...(serverIsNewer ? existing.recentTopics : []), ...incomingTopics])
    ).slice(0, 25);

    const record: ScheduledAutopilotChannel = {
      channelId: raw.id,
      ownerId,
      channelName,
      niche,
      visualStyle:
        typeof raw.visualStyle === 'string' && raw.visualStyle.trim()
          ? raw.visualStyle.trim().slice(0, 200)
          : DEFAULT_VISUAL_STYLE_PRESET,
      videoLength,
      voice,
      cadence,
      postTimeUtc: safePostTime,
      platforms: platforms.length > 0 ? platforms : ['TikTok', 'YouTube Shorts'],
      webhookUrl: cleanWebhook,
      autoPublish: Boolean(raw.autoPublish),
      isActive: Boolean(raw.isActive),
      nextRunAt,
      lastRunAt: serverIsNewer ? existing.lastRunAt : raw.lastRunAt || existing?.lastRunAt || '',
      recentTopics: mergedTopics,
      totalGenerated: Math.max(
        Number(raw.totalGenerated) || 0,
        existing?.totalGenerated || 0
      ),
      creditsRemainingSnapshot: safeCredits,
      unlimitedCredits,
      youtubeMinSpacingHours: minSpacing,
      youtubeMaxPerDay: maxPerDay,
      fullAnimatedVideo:
        typeof raw.fullAnimatedVideo === 'boolean'
          ? raw.fullAnimatedVideo
          : existing?.fullAnimatedVideo ?? false,
      captionPosition:
        raw.captionPosition === 'top' ||
        raw.captionPosition === 'center' ||
        raw.captionPosition === 'bottom'
          ? raw.captionPosition
          : existing?.captionPosition ?? 'bottom',
      originUrl: originUrl || existing?.originUrl || process.env.APP_URL || '',
      updatedAtIso: nowIso,
    };

    const priorTombstone = store.deletedChannels?.[key];
    if (priorTombstone && timeMs(priorTombstone.deletedAtIso) >= timeMs(record.updatedAtIso)) {
      record.updatedAtIso = new Date(timeMs(priorTombstone.deletedAtIso) + 1).toISOString();
    }
    if (store.deletedChannels?.[key]) {
      store.deletedChannels = { ...store.deletedChannels };
      delete store.deletedChannels[key];
    }
    store.channels[key] = record;
    incomingIds.add(raw.id);
  }

  // Remove channels for this owner that no longer exist in their workspace.
  // Tombstones stop a stale instance/durable copy resurrecting them; a later
  // sync recreates with a newer updatedAtIso and wins over the tombstone.
  store.deletedChannels = { ...(store.deletedChannels || {}) };
  for (const [k, entry] of Object.entries(store.channels)) {
    if (entry.ownerId === ownerId && !incomingIds.has(entry.channelId)) {
      delete store.channels[k];
      store.deletedChannels[k] = { ownerId, channelId: entry.channelId, deletedAtIso: nowIso };
    }
  }

  persistStore();
  return listOwnerSchedules(ownerId);
}

export function removeOwnerSchedule(ownerId: string, channelId: string): boolean {
  loadStore();
  const key = channelKey(ownerId, channelId);
  const existed = Boolean(store.channels[key]);
  delete store.channels[key];
  store.deletedChannels = {
    ...(store.deletedChannels || {}),
    [key]: { ownerId, channelId, deletedAtIso: new Date().toISOString() },
  };
  persistStore();
  return existed;
}

export function listOwnerSchedules(ownerId: string): ScheduledAutopilotChannel[] {
  loadStore();
  return Object.values(store.channels).filter((c) => c.ownerId === ownerId);
}

export function getOwnerSchedulerSnapshot(ownerId: string) {
  loadStore();
  const schedules = listOwnerSchedules(ownerId);
  const ownedChannelIds = new Set(schedules.map((s) => s.channelId));
  const activeRuns = Array.from(activeBackgroundRuns.values()).filter((r) =>
    ownedChannelIds.has(r.channelId)
  );
  const pendingCompletedRuns = store.pendingCompletedRuns.filter((r) => r.ownerId === ownerId);

  return {
    schedulerRunning: schedulerInterval !== null,
    tickIntervalSec: Math.round(SCHEDULER_TICK_MS / 1000),
    lastTickAtIso,
    armedChannelsCount: schedules.filter((s) => s.isActive).length,
    schedules,
    activeRuns,
    pendingCompletedRuns,
  };
}

export function acknowledgeOwnerRuns(ownerId: string, runIds: string[]): number {
  const target = new Set(runIds.filter((id) => typeof id === 'string'));
  if (target.size === 0) return 0;

  loadStore();
  const before = store.pendingCompletedRuns.length;
  store.pendingCompletedRuns = store.pendingCompletedRuns.filter(
    (r) => !(r.ownerId === ownerId && target.has(r.runId))
  );
  const removed = before - store.pendingCompletedRuns.length;
  const acknowledgedAtIso = new Date().toISOString();
  store.acknowledgedRuns = { ...(store.acknowledgedRuns || {}) };
  for (const runId of target) {
    store.acknowledgedRuns[`${ownerId}::${runId}`] = {
      ownerId,
      runId,
      acknowledgedAtIso,
    };
  }
  persistStore();
  return removed;
}

async function runSingleScheduledChannel(schedule: ScheduledAutopilotChannel): Promise<void> {
  const key = channelKey(schedule.ownerId, schedule.channelId);
  // Lane A Weekly Schedule (America/New_York):
  // - Tue & Fri: 1 True AI Animation (~$6.01, 40s max video, single attempt, NO auto-retry)
  //   using High-Stakes Unlikely Animal Bond (3D Pixar True Story) blueprint.
  // - Mon/Wed/Thu/Sat/Sun: 1 standard 3D Pixar AI Images + Smooth Camera Motion
  //   (~$0.16, 0 True AI / Veo clips).
  const laneAPlan = resolveLaneADailyPlan({ timezone: 'America/New_York' });
  const useTrueAnimation = laneAPlan.fullAnimatedVideo;
  const cost = computeCreditCost(schedule.videoLength, useTrueAnimation);

  if (!schedule.unlimitedCredits && schedule.creditsRemainingSnapshot < cost) {
    return;
  }

  const todayKey = getUtcDateKey();
  if (schedule.lastRunAt && schedule.lastRunAt.slice(0, 10) === todayKey) {
    console.info(
      `[AutopilotScheduler] Skipping "${schedule.channelName}" — already ran today (${todayKey}).`
    );
    return;
  }

  // Hard Daily Automated Spend Cap ($7.00/day MAX_DAILY_CRON_GEMINI_USD)
  await refreshAiUsageStores();
  const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone: laneAPlan.timezone });
  const spendCheck = evaluateDailyCronSpendCap({
    spentTodayUsd,
    projectedRunUsd: laneAPlan.targetCostUsd,
  });
  if (!spendCheck.allowed) {
    console.warn(
      `[AutopilotScheduler] Blocked "${schedule.channelName}" — ${spendCheck.reason}`
    );
    loadStore();
    const latestRecord = store.channels[key];
    if (latestRecord) {
      latestRecord.nextRunAt = computeNextScheduledRunIso(
        schedule.cadence,
        schedule.postTimeUtc,
        new Date()
      );
      latestRecord.updatedAtIso = new Date().toISOString();
      persistStore();
    }
    return;
  }

  const runId = `auto_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const dailyLock = reserveDailyChannelGeneration({
    ownerId: schedule.ownerId,
    channelId: schedule.channelId,
    runId,
    dateKey: todayKey,
    maxPerDay: 1,
  });
  if (!dailyLock.ok) {
    console.info(`[AutopilotScheduler] Skipping "${schedule.channelName}" — ${dailyLock.reason}`);
    return;
  }

  // On Tue/Fri True Animation days, select an unused High-Stakes Unlikely Animal Bond
  // (3D Pixar True Story) blueprint preset (5 scenes x 8s = 40s ~= $6.01 target).
  const bondPresetPick = useTrueAnimation
    ? pickNextHighStakesAnimalBondPreset(schedule.recentTopics || [])
    : null;

  const req: AutopilotRunRequest = {
    channelId: schedule.channelId,
    channelName: schedule.channelName,
    niche: useTrueAnimation ? laneAPlan.blueprintLabel : schedule.niche,
    visualStyle: laneAPlan.visualStyle || schedule.visualStyle || DEFAULT_VISUAL_STYLE_PRESET,
    videoLength: useTrueAnimation ? '60s' : schedule.videoLength,
    voice: schedule.voice,
    recentTopics: schedule.recentTopics || [],
    platforms: schedule.platforms,
    // Zero Auto-Posting: NEVER auto-post directly from background scheduler.
    // Every generated video lands in Ready Queue as Pending Owner Approval.
    webhookUrl: '',
    autoPublish: false,
    originUrl: schedule.originUrl || process.env.APP_URL || '',
    youtubeMinSpacingHours: schedule.youtubeMinSpacingHours,
    youtubeMaxPerDay: schedule.youtubeMaxPerDay,
    fullAnimatedVideo: useTrueAnimation,
    maxTrueAnimationVideoSeconds: laneAPlan.maxTrueAnimationVideoSeconds,
    enforceDailyCronSpendCap: true,
    automationTimezone: laneAPlan.timezone,
    laneId: 'animal-heroes',
    storyFormat: 'true-animal-story',
    ...(bondPresetPick?.preset ? { presetTemplate: bondPresetPick.preset } : {}),
    captionPosition: 'bottom',
    // Owner promo channel gets the 1.5s end-card in the shared FFmpeg
    // finalizer; non-owner scheduled channels stay clean.
    autopilotPromoEndCard: Boolean(schedule.unlimitedCredits) &&
      (isAutopilotPromoHandle(schedule.channelName) || schedule.channelName.trim().length > 0),
    triggerSource: 'scheduled',
    userId: schedule.ownerId,
    userLabel: schedule.channelName,
  };

  console.log(
    `[AutopilotScheduler] Triggering scheduled episode (${runId}) for "${schedule.channelName}" [mode=${laneAPlan.mode}, weekday=${laneAPlan.weekday}, target=$${laneAPlan.targetCostUsd.toFixed(2)}, approval=${PENDING_OWNER_APPROVAL_LABEL}]...`
  );

  activeBackgroundRuns.set(key, {
    runId,
    channelId: schedule.channelId,
    stage: 'Queued',
    detail: `Scheduled run starting for "${schedule.channelName}"...`,
    progress: 2,
  });

  try {
    const finalProgress = await executeAutopilotRun(runId, req, (update) => {
      activeBackgroundRuns.set(key, update);
    });

    const now = new Date();
    const nowIso = now.toISOString();
    const nextRunIso = computeNextScheduledRunIso(schedule.cadence, schedule.postTimeUtc, now);
    const cleanTopic = (finalProgress.topic || schedule.niche).trim().slice(0, 240);

    loadStore();
    const latestRecord = store.channels[key];
    if (latestRecord) {
      latestRecord.lastRunAt = nowIso;
      latestRecord.nextRunAt = nextRunIso;
      latestRecord.totalGenerated = (latestRecord.totalGenerated || 0) + 1;
      latestRecord.recentTopics = [
        cleanTopic,
        ...(latestRecord.recentTopics || []).filter((t) => t !== cleanTopic),
      ].slice(0, 25);
      if (!latestRecord.unlimitedCredits) {
        latestRecord.creditsRemainingSnapshot = Math.max(
          0,
          (latestRecord.creditsRemainingSnapshot || 0) - cost
        );
      }
      latestRecord.updatedAtIso = nowIso;
    }

    markDailyChannelGenerated({
      ownerId: schedule.ownerId,
      channelId: schedule.channelId,
      runId,
      storyId: finalProgress.job?.jobId || runId,
      dateKey: todayKey,
    });

    store.pendingCompletedRuns.unshift({
      runId,
      ownerId: schedule.ownerId,
      channelId: schedule.channelId,
      topic: cleanTopic,
      title: (finalProgress.title || schedule.channelName).trim().slice(0, 160),
      script: (finalProgress.script || '').trim().slice(0, 3000),
      sceneCount: finalProgress.sceneCount || 5,
      durationSec: finalProgress.durationSec || 30,
      // Always Pending Owner Approval (never auto-published)
      status: finalProgress.mediaStatus === 'ready' ? 'awaiting_approval' : 'failed',
      approvalStatus:
        finalProgress.mediaStatus === 'ready' ? PENDING_OWNER_APPROVAL_STATUS : undefined,
      approvalLabel:
        finalProgress.mediaStatus === 'ready' ? PENDING_OWNER_APPROVAL_LABEL : undefined,
      videoUrl: finalProgress.videoUrl || '',
      coverUrl: finalProgress.coverUrl || '',
      voiceoverUrl: finalProgress.voiceoverUrl || '',
      errorMessage: finalProgress.error || '',
      creditCost: cost,
      completedAtIso: nowIso,
      postingResults: finalProgress.postingResults || [],
      mediaUrl: finalProgress.mediaUrl || finalProgress.videoUrl || '',
      size: finalProgress.size || finalProgress.sizeBytes,
      sizeBytes: finalProgress.sizeBytes || finalProgress.size,
      mediaId: finalProgress.mediaId,
      mediaStatus: finalProgress.mediaStatus,
      readyStatus: finalProgress.status || finalProgress.mediaStatus,
      triggerSource: 'scheduled',
      endCardApplied: Boolean(finalProgress.endCardApplied),
      endCardContext: finalProgress.endCardContext,
    });
    store.pendingCompletedRuns = store.pendingCompletedRuns.slice(0, 200);
    persistStore();

    console.log(
      `[AutopilotScheduler] Completed (${runId}) "${finalProgress.title}" -> status=awaiting_approval (${PENDING_OWNER_APPROVAL_LABEL}), nextRunAt=${nextRunIso}`
    );
  } catch (err: any) {
    const isSpendCapBlocked = err instanceof DailyCronSpendCapError;
    const blockSameDayRetry = useTrueAnimation || isSpendCapBlocked || !laneAPlan.allowAutoRetry;

    // Strict single-attempt guardrail: NEVER release the daily generation lock or
    // auto-retry on the same day for Tue/Fri True AI Animation or spend-cap blocks
    // (prevents accidental $12+ / $18+ double-charge retry loops).
    if (!blockSameDayRetry) {
      releaseDailyChannelGenerationIfFailed({
        ownerId: schedule.ownerId,
        channelId: schedule.channelId,
        runId,
        dateKey: todayKey,
      });
    }
    const errMsg = String(err?.message || 'Background Autopilot execution failed').slice(0, 400);
    console.error(
      `[AutopilotScheduler] Run ${runId} failed (singleAttemptLocked=${blockSameDayRetry}):`,
      errMsg
    );

    const now = new Date();
    const nowIso = now.toISOString();
    loadStore();
    const latestRecord = store.channels[key];
    if (latestRecord) {
      if (blockSameDayRetry) {
        // Advance straight to the next scheduled day — zero automatic same-day retries
        latestRecord.lastRunAt = nowIso;
        latestRecord.nextRunAt = computeNextScheduledRunIso(
          schedule.cadence,
          schedule.postTimeUtc,
          now
        );
      } else {
        latestRecord.nextRunAt = new Date(Date.now() + 30 * 60_000).toISOString();
      }
      latestRecord.updatedAtIso = nowIso;
    }

    store.pendingCompletedRuns.unshift({
      runId,
      ownerId: schedule.ownerId,
      channelId: schedule.channelId,
      topic: schedule.niche.slice(0, 240),
      title: `${schedule.channelName} (Failed Run)`.slice(0, 160),
      script: '',
      sceneCount: 1,
      durationSec: 30,
      status: 'failed',
      videoUrl: '',
      coverUrl: '',
      voiceoverUrl: '',
      errorMessage: errMsg,
      creditCost: 0,
      completedAtIso: nowIso,
    });
    store.pendingCompletedRuns = store.pendingCompletedRuns.slice(0, 200);
    persistStore();
  } finally {
    activeBackgroundRuns.delete(key);
  }
}

/**
 * Checks all armed channels and runs the next due episode sequentially.
 * Safe to invoke both from the internal 60-second timer and an external Cloud Scheduler ping.
 */
export async function processDueAutopilotChannels(): Promise<{
  checked: number;
  triggered: number;
  skippedBusy: boolean;
}> {
  lastTickAtIso = new Date().toISOString();

  if (isTickRunning) {
    return { checked: 0, triggered: 0, skippedBusy: true };
  }

  isTickRunning = true;
  await refreshAutopilotSchedulerStore();
  let checked = 0;
  let triggered = 0;

  try {
    const nowMs = Date.now();
    const todayKey = getUtcDateKey();
    const candidates = Object.values(store.channels)
      .filter((ch) => {
        if (!ch.isActive) return false;
        if (ch.lastRunAt && ch.lastRunAt.slice(0, 10) === todayKey) return false;
        const limitCheck = checkDailyChannelLimit({
          ownerId: ch.ownerId,
          channelId: ch.channelId,
          dateKey: todayKey,
        });
        if (!limitCheck.allowed) return false;
        const dueMs = Date.parse(ch.nextRunAt);
        if (!Number.isFinite(dueMs) || dueMs > nowMs) return false;
        const cost = computeCreditCost(ch.videoLength, Boolean(ch.fullAnimatedVideo));
        return Boolean(ch.unlimitedCredits) || ch.creditsRemainingSnapshot >= cost;
      })
      .sort((a, b) => Date.parse(a.nextRunAt) - Date.parse(b.nextRunAt));

    checked = Object.keys(store.channels).length;

    // Run at most 1 due episode per tick to keep CPU/memory and Gemini API usage smooth
    const nextChannel = candidates[0];
    if (nextChannel) {
      await runSingleScheduledChannel(nextChannel);
      triggered = 1;
    }
  } finally {
    isTickRunning = false;
  }
  await flushAutopilotSchedulerStore();

  return { checked, triggered, skippedBusy: false };
}

/**
 * Starts the built-in background Autopilot scheduler loop on server boot.
 */
export function startAutopilotBackgroundScheduler(): void {
  loadStore();

  if (schedulerInterval) return;

  schedulerInterval = setInterval(() => {
    processDueAutopilotChannels().catch((err) => {
      console.error('[AutopilotScheduler] Tick error:', err);
    });
  }, SCHEDULER_TICK_MS);

  // Run an initial check 15 seconds after server startup so overdue episodes resume promptly
  setTimeout(() => {
    processDueAutopilotChannels().catch((err) => {
      console.error('[AutopilotScheduler] Startup check error:', err);
    });
  }, 15_000);

  console.log(
    `[AutopilotScheduler] Background scheduler started (interval=${SCHEDULER_TICK_MS / 1000}s, loaded=${Object.keys(store.channels).length} channel(s))`
  );
}
