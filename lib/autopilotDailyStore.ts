import path from 'path';
import {
  APEX_CINEMA_PRESETS,
  TRUE_ANIMAL_HERO_PRESETS,
  VIRAL_SKIT_CREDITS_PER_SCENE,
  VIRAL_SKIT_TEMPLATES,
  type ViralSkitTemplate,
} from './viralSkitPresets.ts';
import { validateExternalUrl } from './urlSafety.ts';
import { DurableJsonStore } from './durableStateStore.ts';
import {
  evaluatePermanentStorageEnv,
  getVerifiedPermanentStorageStatus,
  type PermanentStorageProvider,
  type StorageBadgeText,
} from './sharedMediaStore.ts';
import { getConfiguredCronSecrets } from './cronAuth.ts';

export type AutopilotLaneId = 'animal-heroes' | 'silent-skits' | 'smart-mix' | 'apex-cinema';
export type ConcreteAutopilotLaneId = 'animal-heroes' | 'silent-skits' | 'apex-cinema';

export interface AutopilotLaneMeta {
  id: AutopilotLaneId;
  code: 'A' | 'B' | 'C' | 'D';
  name: string;
  shortName: string;
  subtitle: string;
  details: string;
  creditCost: number;
  creditCostLabel: string;
  voiceoverEnabled: boolean;
  captionsEnabled: boolean;
  sfxEnabled: boolean;
  voiceName: 'Zephyr' | 'Fenrir' | 'Kore';
  captionStyle: 'purple-pill-karaoke' | 'hormozi-bold' | 'none';
  highlightColor: string;
  visualStyle: string;
  fullAnimatedVideo: boolean;
}

/**
 * Uses existing LoopReel Studio pricing (no plan price changes):
 * - Standard 60s image+motion story (10-12 scenes or 6-8 cinema scenes): 12 credits
 * - Silent Pet Skit True AI Video (2 scenes × 25 cr/scene): 50 credits
 */
export const AUTOPILOT_LANES: Record<AutopilotLaneId, AutopilotLaneMeta> = {
  'animal-heroes': {
    id: 'animal-heroes',
    code: 'A',
    name: 'True Animal Heroes (3D Pixar)',
    shortName: 'Animal Heroes',
    subtitle: '10–12 scenes · Warm storyteller VO · Purple Pill Karaoke',
    details:
      'Consistent 3D Pixar Character Anchor, "Did you know..." hook + emotional loop ending.',
    creditCost: 12,
    creditCostLabel: '12 credits / video',
    voiceoverEnabled: true,
    captionsEnabled: true,
    sfxEnabled: true,
    voiceName: 'Zephyr',
    captionStyle: 'purple-pill-karaoke',
    highlightColor: '#9333EA',
    visualStyle: '3D Pixar',
    fullAnimatedVideo: false,
  },
  'silent-skits': {
    id: 'silent-skits',
    code: 'B',
    name: 'Silent Pet Slapstick Skits (True AI Video)',
    shortName: 'Silent Pet Skits',
    subtitle: '2 scenes Setup + Payoff · 25 cr/scene · VO & Captions OFF',
    details:
      'Photorealistic Viral Pets True AI Video motion with AI SFX ON and zero spoken narration.',
    creditCost: VIRAL_SKIT_CREDITS_PER_SCENE * 2,
    creditCostLabel: '50 credits / video (2 × 25 cr)',
    voiceoverEnabled: false,
    captionsEnabled: false,
    sfxEnabled: true,
    voiceName: 'Kore',
    captionStyle: 'none',
    highlightColor: '#9333EA',
    visualStyle: 'Viral Pets',
    fullAnimatedVideo: true,
  },
  'smart-mix': {
    id: 'smart-mix',
    code: 'C',
    name: 'Smart Mix (Daily Rotation A / B / D)',
    shortName: 'Smart Mix',
    subtitle: 'Rotates daily: Animal Heroes → Silent Skits → Apex Cinema',
    details:
      'Keeps @the1storyteller4you fresh by alternating Pixar Heroes, Slapstick Skits, and Survival Trailers.',
    creditCost: 12,
    creditCostLabel: '12–50 credits (by active day lane)',
    voiceoverEnabled: true,
    captionsEnabled: true,
    sfxEnabled: true,
    voiceName: 'Zephyr',
    captionStyle: 'purple-pill-karaoke',
    highlightColor: '#9333EA',
    visualStyle: '3D Pixar',
    fullAnimatedVideo: false,
  },
  'apex-cinema': {
    id: 'apex-cinema',
    code: 'D',
    name: 'Apex Cinema Labs — Impossible Survival Trailers',
    shortName: 'Apex Cinema Labs',
    subtitle: 'IMAX 35mm anamorphic · 6–8 scenes · Deep narrator · Bass drop',
    details:
      'Cold open life-or-death → visceral escalation → climax title card with risers/impacts & bold high-contrast captions.',
    creditCost: 12,
    creditCostLabel: '12 credits / video',
    voiceoverEnabled: true,
    captionsEnabled: true,
    sfxEnabled: true,
    voiceName: 'Fenrir',
    captionStyle: 'purple-pill-karaoke',
    highlightColor: '#9333EA',
    visualStyle: '8K Photorealistic Cinema',
    fullAnimatedVideo: false,
  },
};

export interface AutopilotDestinationsConfig {
  readyToPostQueue: boolean;
  tiktokDirect: boolean;
  youtubeShortsDirect: boolean;
  webhookAutoPublish: boolean;
}

export interface DailyAutopilotConfig {
  ownerId: string;
  handle: string;
  enabled: boolean;
  lane: AutopilotLaneId;
  scheduleTime: string; // HH:MM in configured timezone
  timezone: string; // Default America/New_York
  frequency: 1 | 2; // 1x/day or 2x/day
  destinations: AutopilotDestinationsConfig;
  webhookUrl: string;
  /** Set only on explicit clear (webhookUrl: null from client); merge uses
   * it to tell a deliberate clear apart from a stale empty config. */
  webhookClearedAtIso?: string;
  creditsAvailableSnapshot: number;
  lastPausedReason: string;
  smartMixCursor: number;
  usedTitles: string[];
  lastRunAtIso: string;
  updatedAtIso: string;
  /** Server-derived only from verified Firebase owner email — never set from untrusted client body */
  isOwnerAccount?: boolean;
}

export type AutopilotRunLogStatus =
  | 'completed'
  | 'missing_media'
  | 'upload_failed'
  | 'failed'
  | 'paused_low_credits'
  | 'blocked_spend_cap'
  | 'running'
  | 'skipped_duplicate';

export interface AutopilotRunLogEntry {
  id: string;
  ownerId: string;
  status: AutopilotRunLogStatus;
  approval_status?: 'pending_owner_approval' | 'approved' | 'posted';
  approval_label?: string;
  lane_a_mode?: 'true_animation' | 'image_motion';
  blueprint_id?: string;
  lane: AutopilotLaneId;
  resolvedLane: ConcreteAutopilotLaneId;
  title: string;
  topic: string;
  mp4_url: string;
  cover_url: string;
  media_id?: string;
  size_bytes?: number;
  downloadable?: boolean;
  dry_run?: boolean;
  retry_upload_filename?: string;
  storage_mode: 'storage_bucket' | 'local_renders_public_fallback';
  storage_provider?: PermanentStorageProvider;
  credits_used: number;
  duration_sec?: number;
  end_card_context?: 'free-trial' | 'autopilot-promo' | 'story-default' | 'paid-clean' | 'none';
  end_card_applied?: boolean;
  created_at: string;
  completed_at?: string;
  error?: string;
  trigger: 'cron' | 'manual';
  share_caption: string;
  shared_platforms: string[];
  vault_source: 'preset' | 'ai_idea_generator' | 'import';
  description?: string;
  hashtags?: string[];
  content_hash?: string;
  media_status?: 'ready' | 'missing' | 'missing_media' | 'upload_failed';
  media_url?: string;
  size?: number;
  trigger_source?: 'scheduled' | 'manual' | 'cron';
  imported?: boolean;
  make_dispatch_status?: 'sending' | 'sent' | 'failed' | 'unknown';
  make_sent_at?: string;
  make_dispatch_error?: string;
  make_dispatch_reset_at?: string;
  make_dispatch_reset_count?: number;
  /** Timestamp of the latest dispatch transition (send/reset/failure). */
  make_dispatch_updated_at?: string;
}

export interface AutopilotConnectionAndStorageStatus {
  storageMode: 'storage_bucket' | 'local_renders_public_fallback';
  storageProvider: PermanentStorageProvider;
  storageLabel: string;
  storageBadgeText: StorageBadgeText;
  storageBucketConfigured: boolean;
  permanentConfigured: boolean;
  permanentVerified: boolean;
  ttlMinutes: number | null;
  missingEnvNames: string[];
  presentEnvNames: string[];
  verificationDetail: string;
  tiktokDirectConnected: boolean;
  youtubeShortsDirectConnected: boolean;
  webhookConnected: boolean;
  cronSecretConfigured: boolean;
}

interface DailyAutopilotStoreFile {
  version: 1;
  configs: Record<string, DailyAutopilotConfig>;
  autopilot_runs: AutopilotRunLogEntry[];
}

export const DEFAULT_OWNER_CHANNEL_ID = 'daily_autopilot_the1storyteller4you';
export const DEFAULT_AUTOPILOT_HANDLE = '@the1storyteller4you';

const ALLOWED_TIMEZONES = new Set([
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'UTC',
  'Europe/London',
  'Europe/Paris',
  'Asia/Tokyo',
]);

const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'autopilot-daily-runs.json');

function getStorePath(): string {
  const custom = process.env.AUTOPILOT_DAILY_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function normalizeStore(raw: unknown): DailyAutopilotStoreFile {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<DailyAutopilotStoreFile>;
  return {
    version: 1,
    configs:
      parsed?.configs && typeof parsed.configs === 'object' ? parsed.configs : {},
    autopilot_runs: Array.isArray(parsed?.autopilot_runs)
      ? parsed.autopilot_runs.slice(0, 200)
      : [],
  };
}

function isoMs(value?: string): number {
  const ms = Date.parse(value || '');
  return Number.isFinite(ms) ? ms : 0;
}

function runFreshnessMs(run: AutopilotRunLogEntry): number {
  // Latest event wins. Previously reset_at was preferred over sent_at, so a
  // reset copy and the later sent copy (which retains reset_at) tied and the
  // reset tie-break re-enabled Send after a successful re-send.
  return Math.max(
    isoMs(run.make_sent_at),
    isoMs(run.make_dispatch_reset_at),
    isoMs(run.completed_at),
    isoMs(run.created_at)
  );
}

function dispatchEventMs(run: AutopilotRunLogEntry): number {
  if (run.make_dispatch_status === 'sent') {
    return Math.max(isoMs(run.make_sent_at), isoMs(run.make_dispatch_updated_at));
  }
  if (!run.make_dispatch_status && run.make_dispatch_reset_at) {
    return Math.max(
      isoMs(run.make_dispatch_reset_at),
      isoMs(run.make_dispatch_updated_at)
    );
  }
  if (run.make_dispatch_status) {
    return Math.max(isoMs(run.make_dispatch_updated_at), runFreshnessMs(run));
  }
  // A plain unsent copy has no dispatch event and must never override a
  // sent/reset copy merely because its run timestamps are newer.
  return 0;
}

export interface MakeDispatchEvidenceLike {
  sentAtIso?: string;
  resetAtIso?: string;
  latestOutcomeAtIso?: string;
}

/**
 * Reconcile a run's Make dispatch fields against durable posting evidence.
 *
 * Successful sends persist export/platform outcomes independently of the
 * run record. If publish/stale-instance merge loses make_dispatch_status,
 * posted evidence (or the shared Make/Buffer marker when no reset exists)
 * backfills sent. An explicit reset newer than that evidence wins and
 * clears stale sent/marker state; evidence newer than the reset (a real
 * re-send) wins again.
 */
export function reconcileMakeDispatchRun(
  run: AutopilotRunLogEntry,
  evidence: MakeDispatchEvidenceLike = {},
  nowIso = new Date().toISOString()
): { run: AutopilotRunLogEntry; changed: boolean; action: 'sent' | 'reset' | 'none' } {
  const shared = Array.isArray(run.shared_platforms) ? run.shared_platforms : [];
  const hasMarker = shared.includes('Make/Buffer');
  const resetAtIso =
    isoMs(evidence.resetAtIso) > isoMs(run.make_dispatch_reset_at)
      ? evidence.resetAtIso
      : run.make_dispatch_reset_at;
  const resetMs = isoMs(resetAtIso);
  const evidenceSentMs = isoMs(evidence.sentAtIso);
  const runSentMs = run.make_dispatch_status === 'sent' ? isoMs(run.make_sent_at) : 0;
  const timestampedSentMs = Math.max(evidenceSentMs, runSentMs);
  const markerOnlySent = hasMarker && timestampedSentMs === 0 && resetMs === 0;

  if (timestampedSentMs > resetMs || markerOnlySent) {
    const sentAtIso =
      evidenceSentMs >= runSentMs && evidence.sentAtIso
        ? evidence.sentAtIso
        : run.make_sent_at || run.completed_at || run.created_at || nowIso;
    const next: AutopilotRunLogEntry = {
      ...run,
      make_dispatch_status: 'sent',
      make_sent_at: sentAtIso,
      make_dispatch_error: undefined,
      make_dispatch_reset_at: resetAtIso,
      make_dispatch_updated_at:
        isoMs(run.make_dispatch_updated_at) >= isoMs(sentAtIso)
          ? run.make_dispatch_updated_at
          : sentAtIso,
      shared_platforms: Array.from(new Set([...shared, 'Make/Buffer'])),
    };
    const changed = JSON.stringify(next) !== JSON.stringify(run);
    return { run: next, changed, action: changed ? 'sent' : 'none' };
  }

  if (resetMs > 0 && timestampedSentMs <= resetMs) {
    const latestOutcomeMs = isoMs(evidence.latestOutcomeAtIso);
    const statusIsStaleSent = run.make_dispatch_status === 'sent';
    const statusPredatesReset =
      Boolean(run.make_dispatch_status) &&
      latestOutcomeMs <= resetMs &&
      isoMs(run.make_dispatch_updated_at) <= resetMs;
    const next: AutopilotRunLogEntry = {
      ...run,
      ...(statusIsStaleSent || statusPredatesReset
        ? {
            make_dispatch_status: undefined,
            make_sent_at: undefined,
            make_dispatch_error: undefined,
          }
        : {}),
      make_dispatch_reset_at: resetAtIso,
      make_dispatch_updated_at:
        statusIsStaleSent || statusPredatesReset || hasMarker || resetAtIso !== run.make_dispatch_reset_at
          ? isoMs(run.make_dispatch_updated_at) >= resetMs
            ? run.make_dispatch_updated_at
            : resetAtIso
          : run.make_dispatch_updated_at,
      shared_platforms: shared.filter((platform) => platform !== 'Make/Buffer'),
    };
    const changed = JSON.stringify(next) !== JSON.stringify(run);
    return { run: next, changed, action: changed ? 'reset' : 'none' };
  }

  return { run, changed: false, action: 'none' };
}

function pickNewerRun(a: AutopilotRunLogEntry, b: AutopilotRunLogEntry): AutopilotRunLogEntry {
  const da = dispatchEventMs(a);
  const db = dispatchEventMs(b);
  let winner: AutopilotRunLogEntry;
  if (da !== db) {
    winner = da > db ? a : b;
  } else {
    const fa = runFreshnessMs(a);
    const fb = runFreshnessMs(b);
    if (fa !== fb) {
      winner = fa > fb ? a : b;
    } else {
      // Same dispatch instant: terminal sent/unknown must not regress to a
      // reset/unsent copy. Reset only wins when its event is strictly newer.
      const score = (r: AutopilotRunLogEntry) =>
        (r.make_dispatch_status === 'sent' ? 8 : 0) +
        (r.make_dispatch_status === 'unknown' ? 7 : 0) +
        (r.make_dispatch_status === 'sending' ? 6 : 0) +
        (r.make_dispatch_status === 'failed' ? 5 : 0) +
        (r.make_dispatch_reset_at && !r.make_dispatch_status ? 4 : 0) +
        (r.mp4_url ? 2 : 0) +
        (r.status === 'completed' ? 1 : 0);
      winner = score(a) >= score(b) ? a : b;
    }
  }
  const loser = winner === a ? b : a;
  // Preserve union metadata without letting loser dispatch state override.
  return {
    ...loser,
    ...winner,
    mp4_url: winner.mp4_url || loser.mp4_url,
    cover_url: winner.cover_url || loser.cover_url,
    media_id: winner.media_id || loser.media_id,
    size_bytes: winner.size_bytes || loser.size_bytes,
    shared_platforms:
      winner.make_dispatch_status === 'sent'
        ? Array.from(new Set([...(loser.shared_platforms || []), ...(winner.shared_platforms || []), 'Make/Buffer']))
        : winner.shared_platforms,
    make_dispatch_reset_count: Math.max(
      winner.make_dispatch_reset_count || 0,
      loser.make_dispatch_reset_count || 0
    ) || undefined,
  };
}

function mergeDailyConfig(
  cfgA: DailyAutopilotConfig,
  cfgB: DailyAutopilotConfig
): DailyAutopilotConfig {
  const ta = Date.parse(cfgA.updatedAtIso || '') || 0;
  const tb = Date.parse(cfgB.updatedAtIso || '') || 0;
  const newer = tb > ta ? cfgB : cfgA;
  const older = newer === cfgB ? cfgA : cfgB;
  if (newer.webhookUrl || !older.webhookUrl) return newer;
  // Newer config has an empty webhook, older has one configured. A stale
  // instance that never saw the webhook must not wipe it with a masked
  // save; only an explicit clear (webhookClearedAtIso at/after the older
  // config's update) removes it.
  const clearedAt = Date.parse(newer.webhookClearedAtIso || '') || 0;
  const olderAt = Date.parse(older.updatedAtIso || '') || 0;
  if (clearedAt && clearedAt >= olderAt) return newer;
  return {
    ...newer,
    webhookUrl: older.webhookUrl,
    webhookClearedAtIso: undefined,
    destinations: {
      ...newer.destinations,
      webhookAutoPublish:
        newer.destinations.webhookAutoPublish || older.destinations.webhookAutoPublish,
    },
  };
}

/**
 * Union merge for durable persistence: configs by owner (newer updatedAtIso
 * wins, except a configured webhook is never lost to a stale empty one —
 * only an explicit clear removes it), runs by id (newer wins). Empty local
 * state merged with R2 state yields the R2 state — the redeploy safeguard.
 */
export function mergeAutopilotStoreData(
  a: DailyAutopilotStoreFile,
  b: DailyAutopilotStoreFile
): DailyAutopilotStoreFile {
  const configs: Record<string, DailyAutopilotConfig> = { ...a.configs };
  for (const [ownerId, cfgB] of Object.entries(b.configs)) {
    const cfgA = configs[ownerId];
    configs[ownerId] = cfgA ? mergeDailyConfig(cfgA, cfgB) : cfgB;
  }
  const runsById = new Map<string, AutopilotRunLogEntry>();
  for (const run of [...a.autopilot_runs, ...b.autopilot_runs]) {
    if (!run?.id) continue;
    const existing = runsById.get(run.id);
    runsById.set(run.id, existing ? pickNewerRun(existing, run) : run);
  }
  const autopilot_runs = Array.from(runsById.values())
    .sort((x, y) => runFreshnessMs(y) - runFreshnessMs(x))
    .slice(0, 200);
  return { version: 1, configs, autopilot_runs };
}

const durableStore = new DurableJsonStore<DailyAutopilotStoreFile>({
  stateName: 'autopilot-daily',
  localPath: getStorePath,
  empty: () => ({ version: 1, configs: {}, autopilot_runs: [] }),
  normalize: normalizeStore,
  merge: mergeAutopilotStoreData,
  isEmpty: (d) => Object.keys(d.configs).length === 0 && d.autopilot_runs.length === 0,
});

/** Hydrate config/runs from R2 before serving (server startup). */
export async function initAutopilotDailyStore(): Promise<void> {
  await durableStore.init();
}

/** Re-read R2 if cache is stale (another instance may have saved). */
export async function refreshAutopilotDailyStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

/** Wait for the R2 write-through of the latest save to settle. */
export async function flushAutopilotDailyStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): DailyAutopilotStoreFile {
  return durableStore.load();
}

function saveStore(data: DailyAutopilotStoreFile): void {
  durableStore.save(data);
}

export function buildDefaultDailyAutopilotConfig(ownerId = 'owner'): DailyAutopilotConfig {
  return {
    ownerId,
    handle: DEFAULT_AUTOPILOT_HANDLE,
    enabled: false,
    lane: 'smart-mix',
    scheduleTime: '09:00',
    timezone: 'America/New_York',
    frequency: 1,
    destinations: {
      readyToPostQueue: true,
      tiktokDirect: false,
      youtubeShortsDirect: false,
      webhookAutoPublish: false,
    },
    webhookUrl: '',
    creditsAvailableSnapshot: 150,
    lastPausedReason: '',
    smartMixCursor: 0,
    usedTitles: [],
    lastRunAtIso: '',
    updatedAtIso: new Date().toISOString(),
    isOwnerAccount: ownerId === 'owner',
  };
}

export function getDailyAutopilotConfig(ownerId = 'owner'): DailyAutopilotConfig {
  const store = loadStore();
  if (store.configs[ownerId]) {
    return store.configs[ownerId];
  }
  // If cron asks for 'owner', prefer any persisted owner config if one exists
  if (ownerId === 'owner') {
    const first = Object.values(store.configs)[0];
    if (first) return first;
  }
  return buildDefaultDailyAutopilotConfig(ownerId);
}

export function getPrimaryDailyAutopilotConfig(): DailyAutopilotConfig {
  const store = loadStore();
  const all = Object.values(store.configs);
  if (all.length === 0) {
    return buildDefaultDailyAutopilotConfig('owner');
  }
  const active = all.find((c) => c.enabled);
  if (active) return active;
  return all.sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))[0];
}

export function saveDailyAutopilotConfig(
  ownerId: string,
  patch: Partial<DailyAutopilotConfig>
): DailyAutopilotConfig {
  const store = loadStore();
  const current = store.configs[ownerId] || buildDefaultDailyAutopilotConfig(ownerId);

  const lane: AutopilotLaneId =
    patch.lane === 'animal-heroes' ||
    patch.lane === 'silent-skits' ||
    patch.lane === 'smart-mix' ||
    patch.lane === 'apex-cinema'
      ? patch.lane
      : current.lane;

  const scheduleTime =
    typeof patch.scheduleTime === 'string' && TIME_PATTERN.test(patch.scheduleTime.trim())
      ? patch.scheduleTime.trim()
      : current.scheduleTime;

  const timezone =
    typeof patch.timezone === 'string' && ALLOWED_TIMEZONES.has(patch.timezone.trim())
      ? patch.timezone.trim()
      : current.timezone;

  const frequency: 1 | 2 = patch.frequency === 2 ? 2 : patch.frequency === 1 ? 1 : current.frequency;

  let cleanWebhook =
    typeof patch.webhookUrl === 'string' ? patch.webhookUrl.trim().slice(0, 500) : current.webhookUrl;
  if (cleanWebhook) {
    try {
      validateExternalUrl(cleanWebhook);
    } catch {
      cleanWebhook = '';
    }
  }

  const conn = getStorageAndConnectionStatus(cleanWebhook);
  const incomingDest = patch.destinations || current.destinations;
  const destinations: AutopilotDestinationsConfig = {
    readyToPostQueue:
      typeof incomingDest.readyToPostQueue === 'boolean'
        ? incomingDest.readyToPostQueue
        : true,
    // Never allow fake direct API connections when env credentials are not present
    tiktokDirect: conn.tiktokDirectConnected && Boolean(incomingDest.tiktokDirect),
    youtubeShortsDirect:
      conn.youtubeShortsDirectConnected && Boolean(incomingDest.youtubeShortsDirect),
    webhookAutoPublish: Boolean(cleanWebhook) && Boolean(incomingDest.webhookAutoPublish),
  };

  const nextCredits =
    typeof patch.creditsAvailableSnapshot === 'number' && Number.isFinite(patch.creditsAvailableSnapshot)
      ? Math.max(0, Math.min(100000, Math.floor(patch.creditsAvailableSnapshot)))
      : current.creditsAvailableSnapshot;

  const nextEnabled =
    typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled;

  const next: DailyAutopilotConfig = {
    ...current,
    ownerId,
    handle:
      typeof patch.handle === 'string' && patch.handle.trim()
        ? patch.handle.trim().slice(0, 60)
        : current.handle || DEFAULT_AUTOPILOT_HANDLE,
    enabled: nextEnabled,
    lane,
    scheduleTime,
    timezone,
    frequency,
    destinations,
    webhookUrl: cleanWebhook,
    // Explicit clear only: patch.webhookUrl === '' (server maps client
    // null to ''). Omitted/undefined (masked save) keeps current state.
    webhookClearedAtIso: cleanWebhook
      ? undefined
      : patch.webhookUrl === ''
      ? new Date().toISOString()
      : current.webhookClearedAtIso,
    creditsAvailableSnapshot: nextCredits,
    lastPausedReason:
      typeof patch.lastPausedReason === 'string'
        ? patch.lastPausedReason.slice(0, 300)
        : nextEnabled
        ? ''
        : current.lastPausedReason,
    smartMixCursor:
      typeof patch.smartMixCursor === 'number' && Number.isFinite(patch.smartMixCursor)
        ? Math.max(0, Math.floor(patch.smartMixCursor))
        : current.smartMixCursor,
    usedTitles: Array.isArray(patch.usedTitles)
      ? Array.from(new Set(patch.usedTitles.map((t) => String(t).trim()).filter(Boolean))).slice(0, 120)
      : current.usedTitles,
    lastRunAtIso:
      typeof patch.lastRunAtIso === 'string' ? patch.lastRunAtIso : current.lastRunAtIso,
    updatedAtIso: new Date().toISOString(),
    isOwnerAccount:
      typeof patch.isOwnerAccount === 'boolean'
        ? patch.isOwnerAccount
        : current.isOwnerAccount ?? ownerId === 'owner',
  };

  store.configs[ownerId] = next;
  saveStore(store);
  return next;
}

export function getStorageAndConnectionStatus(
  webhookUrl?: string,
  options?: {
    env?: Record<string, string | undefined>;
    permanentVerifiedOverride?: boolean;
  }
): AutopilotConnectionAndStorageStatus {
  const env = options?.env || process.env;
  const evalRes = evaluatePermanentStorageEnv(env);
  const permanentVerified =
    typeof options?.permanentVerifiedOverride === 'boolean'
      ? evalRes.permanentConfigured && options.permanentVerifiedOverride
      : false;
  const storageBadgeText: StorageBadgeText = permanentVerified
    ? 'Permanent Cloud Storage Active'
    : 'Temporary Fallback (60m)';
  const tiktokDirectConnected = Boolean((env.TIKTOK_ACCESS_TOKEN || '').trim());
  const youtubeShortsDirectConnected = Boolean((env.YOUTUBE_OAUTH_REFRESH_TOKEN || '').trim());
  const webhookConnected = Boolean((webhookUrl || '').trim());
  const cronSecretConfigured = getConfiguredCronSecrets(env).length > 0;

  return {
    storageMode: evalRes.permanentConfigured
      ? 'storage_bucket'
      : 'local_renders_public_fallback',
    storageProvider: evalRes.provider,
    storageLabel: permanentVerified
      ? `Permanent Cloud Storage Active (${evalRes.provider === 's3_r2' ? 'S3/R2' : 'GCS'})`
      : evalRes.permanentConfigured
      ? 'Temporary Fallback (60m) — bucket verification pending'
      : 'Local Studio Storage Active',
    storageBadgeText,
    storageBucketConfigured: evalRes.bucketConfigured,
    permanentConfigured: evalRes.permanentConfigured,
    permanentVerified,
    ttlMinutes: permanentVerified ? null : 60,
    missingEnvNames: [],
    presentEnvNames: evalRes.presentEnvNames,
    verificationDetail: evalRes.verificationDetail,
    tiktokDirectConnected,
    youtubeShortsDirectConnected,
    webhookConnected,
    cronSecretConfigured,
  };
}

export async function getVerifiedStorageAndConnectionStatus(
  webhookUrl?: string,
  options?: {
    env?: Record<string, string | undefined>;
    forceRefresh?: boolean;
  }
): Promise<AutopilotConnectionAndStorageStatus> {
  const verifiedStatus = await getVerifiedPermanentStorageStatus({
    env: options?.env,
    forceRefresh: options?.forceRefresh,
  });
  const base = getStorageAndConnectionStatus(webhookUrl, {
    env: options?.env,
    permanentVerifiedOverride: verifiedStatus.permanentVerified,
  });
  return {
    ...base,
    storageProvider: verifiedStatus.provider,
    storageBadgeText: verifiedStatus.badgeText,
    permanentConfigured: verifiedStatus.permanentConfigured,
    permanentVerified: verifiedStatus.permanentVerified,
    ttlMinutes: verifiedStatus.ttlMinutes,
    missingEnvNames: [],
    presentEnvNames: verifiedStatus.presentEnvNames,
    verificationDetail: verifiedStatus.verificationDetail,
    storageLabel: verifiedStatus.permanentVerified
      ? 'Permanent Cloud Storage Active'
      : 'Local Studio Storage Active',
  };
}

/**
 * Resolves Smart Mix (C) to today's concrete lane (A -> B -> D rotation).
 */
export function resolveConcreteLane(
  lane: AutopilotLaneId,
  smartMixCursor = 0
): ConcreteAutopilotLaneId {
  if (lane !== 'smart-mix') return lane;
  const rotation: ConcreteAutopilotLaneId[] = [
    'animal-heroes',
    'silent-skits',
    'apex-cinema',
  ];
  const dayIndex = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  return rotation[(dayIndex + smartMixCursor) % rotation.length];
}

export function getLaneCreditCost(
  lane: AutopilotLaneId,
  smartMixCursor = 0
): { resolvedLane: ConcreteAutopilotLaneId; credits: number } {
  const resolvedLane = resolveConcreteLane(lane, smartMixCursor);
  return {
    resolvedLane,
    credits: AUTOPILOT_LANES[resolvedLane].creditCost,
  };
}

/**
 * Authoritative credit gate for Daily Autopilot runs.
 * - Verified Owner (`abeelhafi83@gmail.com`): ALWAYS allowed regardless of 0 balance,
 *   never auto-pauses with `paused_low_credits`, logs nominal `credits_used`, does NOT deduct.
 * - Non-Owner / Guest: enforces normal credit balance check and deducts on completion.
 */
export function evaluateAutopilotCreditGate(params: {
  ownerUnlimited: boolean;
  availableCredits: number;
  requiredCredits: number;
}): {
  allowed: boolean;
  ownerUnlimited: boolean;
  shouldDeduct: boolean;
  shouldPauseLowCredits: boolean;
  nominalCreditsUsed: number;
  nextCredits: number;
} {
  const safeAvailable = Math.max(0, Math.floor(Number(params.availableCredits) || 0));
  const safeRequired = Math.max(0, Math.floor(Number(params.requiredCredits) || 0));

  if (params.ownerUnlimited) {
    return {
      allowed: true,
      ownerUnlimited: true,
      shouldDeduct: false,
      shouldPauseLowCredits: false,
      nominalCreditsUsed: safeRequired,
      nextCredits: safeAvailable,
    };
  }

  if (safeAvailable < safeRequired) {
    return {
      allowed: false,
      ownerUnlimited: false,
      shouldDeduct: false,
      shouldPauseLowCredits: true,
      nominalCreditsUsed: 0,
      nextCredits: safeAvailable,
    };
  }

  return {
    allowed: true,
    ownerUnlimited: false,
    shouldDeduct: true,
    shouldPauseLowCredits: false,
    nominalCreditsUsed: safeRequired,
    nextCredits: Math.max(0, safeAvailable - safeRequired),
  };
}

export function getPresetsForConcreteLane(lane: ConcreteAutopilotLaneId): ViralSkitTemplate[] {
  if (lane === 'animal-heroes') return TRUE_ANIMAL_HERO_PRESETS;
  if (lane === 'silent-skits') return VIRAL_SKIT_TEMPLATES;
  return APEX_CINEMA_PRESETS;
}

export function normalizeStoryTitleForDedupe(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function pickNextVaultPresetForLane(params: {
  lane: ConcreteAutopilotLaneId;
  usedTitles: string[];
}): { preset: ViralSkitTemplate | null; vaultExhausted: boolean; allExcludedTitles: string[] } {
  const presets = getPresetsForConcreteLane(params.lane);
  const usedNorm = new Set(
    params.usedTitles.map((t) => normalizeStoryTitleForDedupe(t)).filter(Boolean)
  );
  const unused = presets.find((p) => !usedNorm.has(normalizeStoryTitleForDedupe(p.title)));
  const allExcludedTitles = Array.from(
    new Set([...params.usedTitles, ...presets.map((p) => p.title)])
  );
  return {
    preset: unused || null,
    vaultExhausted: !unused,
    allExcludedTitles,
  };
}

export function hasStoryTitleInAutopilotRuns(params: {
  ownerId?: string;
  includeAllForOwner?: boolean;
  title: string;
}): boolean {
  const norm = normalizeStoryTitleForDedupe(params.title);
  if (!norm) return false;
  const runs = listAutopilotRunLogs({
    ownerId: params.ownerId,
    includeAllForOwner: params.includeAllForOwner ?? true,
    limit: 200,
  });
  return runs.some(
    (r) =>
      !r.dry_run &&
      (r.status === 'completed' || r.status === 'running') &&
      normalizeStoryTitleForDedupe(r.title) === norm
  );
}

export function appendAutopilotRunLog(entry: AutopilotRunLogEntry): AutopilotRunLogEntry {
  const store = loadStore();
  store.autopilot_runs = [
    entry,
    ...store.autopilot_runs.filter((r) => r.id !== entry.id),
  ].slice(0, 200);
  saveStore(store);
  return entry;
}

export function removeAutopilotRunLog(runId: string): boolean {
  const store = loadStore();
  const before = store.autopilot_runs.length;
  store.autopilot_runs = store.autopilot_runs.filter((r) => r.id !== runId);
  if (store.autopilot_runs.length !== before) {
    saveStore(store);
    return true;
  }
  return false;
}

export function listAutopilotRunLogs(params?: {
  ownerId?: string;
  includeAllForOwner?: boolean;
  limit?: number;
}): AutopilotRunLogEntry[] {
  const store = loadStore();
  const max = Math.max(1, Math.min(200, params?.limit || 60));
  return store.autopilot_runs
    .filter((r) => {
      if (params?.includeAllForOwner) return true;
      if (!params?.ownerId) return true;
      return r.ownerId === params.ownerId || r.ownerId === 'owner';
    })
    .slice(0, max);
}

export function markAutopilotRunShared(
  runId: string,
  ownerId: string,
  platform: string,
  isOwnerAdmin = false
): AutopilotRunLogEntry | null {
  const store = loadStore();
  const idx = store.autopilot_runs.findIndex(
    (r) => r.id === runId && (isOwnerAdmin || r.ownerId === ownerId || r.ownerId === 'owner')
  );
  if (idx === -1) return null;
  const cleanPlatform = String(platform || 'TikTok').trim().slice(0, 40);
  const existing = store.autopilot_runs[idx];
  const updated: AutopilotRunLogEntry = {
    ...existing,
    shared_platforms: Array.from(new Set([...(existing.shared_platforms || []), cleanPlatform])),
  };
  store.autopilot_runs[idx] = updated;
  saveStore(store);
  return updated;
}

export function getDateKeyInTimezone(timezone = 'America/New_York', date = new Date()): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: ALLOWED_TIMEZONES.has(timezone) ? timezone : 'America/New_York',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    const parts = fmt.formatToParts(date);
    const y = parts.find((p) => p.type === 'year')?.value;
    const m = parts.find((p) => p.type === 'month')?.value;
    const d = parts.find((p) => p.type === 'day')?.value;
    if (y && m && d) return `${y}-${m}-${d}`;
  } catch {
    // Fallback to UTC date
  }
  return date.toISOString().slice(0, 10);
}


export function updateAutopilotRunLog(
  runId: string,
  patch: Partial<AutopilotRunLogEntry>
): AutopilotRunLogEntry | null {
  const store = loadStore();
  const idx = store.autopilot_runs.findIndex((r) => r.id === runId);
  if (idx === -1) return null;
  const updated: AutopilotRunLogEntry = { ...store.autopilot_runs[idx], ...patch, id: runId };
  store.autopilot_runs[idx] = updated;
  saveStore(store);
  return updated;
}

export function findAutopilotRunByContentHash(contentHash: string): AutopilotRunLogEntry | null {
  const hash = String(contentHash || '').trim().toLowerCase();
  if (!hash) return null;
  return loadStore().autopilot_runs.find((r) => (r.content_hash || '').toLowerCase() === hash) || null;
}

export function findAutopilotRunByNormalizedTitle(title: string): AutopilotRunLogEntry | null {
  const norm = normalizeStoryTitleForDedupe(title);
  if (!norm) return null;
  return (
    loadStore().autopilot_runs.find(
      (r) => !r.dry_run && normalizeStoryTitleForDedupe(r.title) === norm
    ) || null
  );
}
