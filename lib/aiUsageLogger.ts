import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';
import {
  calculateAiUsageCostUsd,
  type AiFeatureType,
  type AiUsageMetrics,
  type AiUsagePayload,
} from '../src/config/aiPricing.ts';

import {
  classifySpendActorCategory,
  evaluateDailyGeminiSpendAlerts,
  isOwnerOrQaUsageActor,
  MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  type DailyGeminiSpendAlertState,
  type SpendActorCategory,
  type SpendActorClassificationContext,
} from './trueAiCostGuard.ts';

export interface ServerAiUsageRecord extends AiUsagePayload {
  estimatedCostUsd: number;
  automationSource?: 'cron' | 'scheduled' | 'manual' | 'studio';
  actorCategory?: SpendActorCategory;
}

export interface ServerExportedVideoCostRecord {
  id: string;
  projectId: string;
  title: string;
  videoType: 'true_animation' | 'image_scenes';
  durationSec: number;
  userId: string;
  userLabel?: string;
  source: 'studio_export' | 'autopilot';
  actorCategory?: SpendActorCategory;
  totalCostUsd: number;
  scriptCostUsd: number;
  imageCostUsd: number;
  videoCostUsd: number;
  voiceoverCostUsd: number;
  musicCostUsd: number;
  captionsCostUsd: number;
  otherCostUsd: number;
  eventCount: number;
  hasEstimated: boolean;
  timestampMs: number;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const USAGE_FILE = path.join(DATA_DIR, 'ai-usage-events.json');
const EXPORT_COSTS_FILE = path.join(DATA_DIR, 'exported-video-costs.json');
const MAX_STORED_EVENTS = 2500;
const MAX_STORED_EXPORTS = 500;

type UsageRow = { id?: string; timestampMs?: number };

function normalizeRows<T extends UsageRow>(raw: unknown, max: number): T[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, T>();
  for (const row of raw as T[]) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !row.id) continue;
    const existing = byId.get(row.id);
    if (!existing || (Number(row.timestampMs) || 0) >= (Number(existing.timestampMs) || 0)) {
      byId.set(row.id, row);
    }
  }
  return Array.from(byId.values())
    .sort((x, y) => (Number(x.timestampMs) || 0) - (Number(y.timestampMs) || 0))
    .slice(-max);
}

/**
 * Union merge for durable persistence: usage/export-cost records from both
 * sides survive by ID (newer copy wins), capped to the newest rows exactly
 * like the previous local-file trimming. Empty local + durable rows restores
 * owner cost history instead of resetting it on redeploy.
 */
export function mergeAiUsageRows<T extends UsageRow>(a: T[], b: T[], max: number): T[] {
  return normalizeRows<T>([...(Array.isArray(a) ? a : []), ...(Array.isArray(b) ? b : [])], max);
}

const usageDurableStore = new DurableJsonStore<ServerAiUsageRecord[]>({
  stateName: 'ai-usage-events',
  localPath: () => {
    const custom = process.env.AI_USAGE_EVENTS_STORE_PATH?.trim();
    return custom ? path.resolve(custom) : USAGE_FILE;
  },
  empty: () => [],
  normalize: (raw) => normalizeRows<ServerAiUsageRecord>(raw, MAX_STORED_EVENTS),
  merge: (a, b) => mergeAiUsageRows(a, b, MAX_STORED_EVENTS),
  isEmpty: (d) => d.length === 0,
});

const exportCostsDurableStore = new DurableJsonStore<ServerExportedVideoCostRecord[]>({
  stateName: 'exported-video-costs',
  localPath: () => EXPORT_COSTS_FILE,
  empty: () => [],
  normalize: (raw) => normalizeRows<ServerExportedVideoCostRecord>(raw, MAX_STORED_EXPORTS),
  merge: (a, b) => mergeAiUsageRows(a, b, MAX_STORED_EXPORTS),
  isEmpty: (d) => d.length === 0,
});

/** Hydrate from R2 before serving; seed R2 from pre-existing local files. */
export async function initAiUsageStores(): Promise<void> {
  await Promise.allSettled([usageDurableStore.init(), exportCostsDurableStore.init()]);
  const usage = usageDurableStore.load();
  if (usage.length > 0) usageDurableStore.save(usage);
  const exports_ = exportCostsDurableStore.load();
  if (exports_.length > 0) exportCostsDurableStore.save(exports_);
  await flushAiUsageStores();
}

export async function refreshAiUsageStores(): Promise<void> {
  await Promise.allSettled([
    usageDurableStore.refreshIfStale(),
    exportCostsDurableStore.refreshIfStale(),
  ]);
}

export async function flushAiUsageStores(): Promise<void> {
  await Promise.allSettled([usageDurableStore.flushNow(), exportCostsDurableStore.flushNow()]);
}

export function sanitizeCostId(val?: string | null): string | undefined {
  if (!val || typeof val !== 'string') return undefined;
  const cleaned = val.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : undefined;
}

function buildUsageId(prefix: string): string {
  const ts = Date.now().toString(36);
  const rand = crypto.randomBytes(5).toString('hex');
  return `${prefix}_${ts}_${rand}`;
}

/**
 * Rough token estimation (~4 chars per token) used only when an API response
 * does not return usageMetadata.
 */
export function estimateTokensFromText(text?: string | null): number {
  if (!text || typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return Math.max(1, Math.ceil(trimmed.length / 4));
}

function readPositiveNumber(...candidates: unknown[]): number | undefined {
  for (const val of candidates) {
    const n = typeof val === 'string' ? Number(val) : val;
    if (typeof n === 'number' && Number.isFinite(n) && n > 0) {
      return n;
    }
  }
  return undefined;
}

/**
 * Extract usageMetadata from @google/genai Interaction or GenerateContent responses.
 * Falls back to request-based estimation and marks `estimated: true` whenever missing.
 */
export function extractGeminiUsage(
  response: unknown,
  fallback: {
    featureType: AiFeatureType;
    promptText?: string;
    outputText?: string;
    imageCount?: number;
    videoSeconds?: number;
    audioSeconds?: number;
  }
): { usage: AiUsageMetrics; estimated: boolean } {
  const resObj = (response && typeof response === 'object' ? response : {}) as Record<
    string,
    unknown
  >;
  const meta = (
    resObj.usage_metadata ||
    resObj.usageMetadata ||
    resObj.usage ||
    null
  ) as Record<string, unknown> | null;

  const reportedInput = meta
    ? readPositiveNumber(
        meta.prompt_token_count,
        meta.promptTokenCount,
        meta.input_tokens,
        meta.inputTokens,
        meta.total_input_tokens,
        meta.totalInputTokens
      )
    : undefined;

  const reportedOutput = meta
    ? readPositiveNumber(
        meta.candidates_token_count,
        meta.candidatesTokenCount,
        meta.output_tokens,
        meta.outputTokens,
        meta.total_output_tokens,
        meta.totalOutputTokens
      )
    : undefined;

  const reportedTotal = meta
    ? readPositiveNumber(meta.total_token_count, meta.totalTokenCount, meta.totalTokens)
    : undefined;

  const reportedImageCount = meta
    ? readPositiveNumber(meta.image_count, meta.imageCount, meta.generated_images)
    : undefined;

  const reportedVideoSec = meta
    ? readPositiveNumber(meta.video_seconds, meta.videoSeconds, meta.duration_seconds)
    : undefined;

  const reportedAudioSec = meta
    ? readPositiveNumber(meta.audio_seconds, meta.audioSeconds)
    : undefined;

  const usage: AiUsageMetrics = {};
  let estimated = false;

  if (fallback.featureType === 'image') {
    usage.imageCount = reportedImageCount ?? Math.max(1, Number(fallback.imageCount || 1));
    if (!reportedImageCount) {
      estimated = true;
    }
    if (reportedInput) usage.inputTokens = reportedInput;
    if (reportedOutput) usage.outputTokens = reportedOutput;
    return { usage, estimated };
  }

  if (fallback.featureType === 'true_animation') {
    usage.videoSeconds =
      reportedVideoSec ?? Math.max(1, Number(fallback.videoSeconds || 0));
    if (!reportedVideoSec) {
      estimated = true;
    }
    if (reportedInput) usage.inputTokens = reportedInput;
    if (reportedOutput) usage.outputTokens = reportedOutput;
    return { usage, estimated };
  }

  if (fallback.featureType === 'voiceover') {
    const promptEst = estimateTokensFromText(fallback.promptText);
    usage.inputTokens = reportedInput ?? (promptEst > 0 ? promptEst : undefined);
    if (reportedOutput) {
      usage.outputTokens = reportedOutput;
    }
    if (fallback.audioSeconds && fallback.audioSeconds > 0) {
      usage.audioSeconds = Number(fallback.audioSeconds.toFixed(2));
    } else if (reportedAudioSec) {
      usage.audioSeconds = Number(reportedAudioSec.toFixed(2));
    }
    if (!reportedInput || (!reportedOutput && !fallback.audioSeconds && !reportedAudioSec)) {
      estimated = true;
    }
    return { usage, estimated };
  }

  // Text / script / other
  if (reportedInput) {
    usage.inputTokens = reportedInput;
  } else if (fallback.promptText) {
    usage.inputTokens = estimateTokensFromText(fallback.promptText);
    estimated = true;
  }

  if (reportedOutput) {
    usage.outputTokens = reportedOutput;
  } else if (reportedTotal && usage.inputTokens && reportedTotal > usage.inputTokens) {
    usage.outputTokens = Math.round(reportedTotal - usage.inputTokens);
  } else if (fallback.outputText) {
    usage.outputTokens = estimateTokensFromText(fallback.outputText);
    estimated = true;
  }

  if (!meta || (!reportedInput && !reportedOutput && !reportedTotal)) {
    estimated = true;
  }

  return { usage, estimated };
}

/**
 * Persists a server-side Gemini usage event durably (R2 + local cache) and
 * returns BOTH the server record (owner-only) and a cost-stripped client payload
 * so non-owner responses NEVER leak USD pricing or cost data.
 */
export function recordServerAiUsageEvent(input: {
  featureType: AiFeatureType;
  model: string;
  usage: AiUsageMetrics;
  estimated: boolean;
  userId?: string | null;
  userLabel?: string | null;
  projectId?: string | null;
  automationSource?: 'cron' | 'scheduled' | 'manual' | 'studio';
  actorCategory?: SpendActorCategory;
}): { serverRecord: ServerAiUsageRecord; clientUsage: AiUsagePayload } {
  const safeUserId = sanitizeCostId(input.userId) || 'guest';
  const safeProjectId = sanitizeCostId(input.projectId);
  const safeUserLabel = input.userLabel ? String(input.userLabel).trim().slice(0, 80) : undefined;
  const safeModel = String(input.model || 'unknown').trim().slice(0, 80) || 'unknown';
  const timestampMs = Date.now();
  const id = buildUsageId('aiu');

  const cleanUsage: AiUsageMetrics = {};
  if (Number(input.usage.inputTokens) > 0) {
    cleanUsage.inputTokens = Math.round(Number(input.usage.inputTokens));
  }
  if (Number(input.usage.outputTokens) > 0) {
    cleanUsage.outputTokens = Math.round(Number(input.usage.outputTokens));
  }
  if (Number(input.usage.imageCount) > 0) {
    cleanUsage.imageCount = Number(input.usage.imageCount);
  }
  if (Number(input.usage.videoSeconds) > 0) {
    cleanUsage.videoSeconds = Number(Number(input.usage.videoSeconds).toFixed(2));
  }
  if (Number(input.usage.audioSeconds) > 0) {
    cleanUsage.audioSeconds = Number(Number(input.usage.audioSeconds).toFixed(2));
  }

  const estimatedCostUsd = calculateAiUsageCostUsd({
    model: safeModel,
    featureType: input.featureType,
    usage: cleanUsage,
  });

  const actorCategory: SpendActorCategory =
    input.actorCategory ||
    classifySpendActorCategory({
      userId: safeUserId,
      userLabel: safeUserLabel,
      projectId: safeProjectId,
      automationSource: input.automationSource,
    });

  const clientUsage: AiUsagePayload = {
    id,
    timestampMs,
    userId: safeUserId,
    ...(safeUserLabel ? { userLabel: safeUserLabel } : {}),
    ...(safeProjectId ? { projectId: safeProjectId } : {}),
    featureType: input.featureType,
    model: safeModel,
    usage: cleanUsage,
    estimated: Boolean(input.estimated),
  };

  const serverRecord: ServerAiUsageRecord = {
    ...clientUsage,
    estimatedCostUsd,
    actorCategory,
    ...(input.automationSource ? { automationSource: input.automationSource } : {}),
  };

  const existing = usageDurableStore.load();
  existing.push(serverRecord);
  usageDurableStore.save(normalizeRows(existing, MAX_STORED_EVENTS));

  return { serverRecord, clientUsage };
}

/**
 * Computes and stores an owner-only summed video export cost summary on the server
 * (used by server-side Autopilot runs).
 */
export function recordServerExportedVideoCost(input: {
  projectId: string;
  title: string;
  videoType: 'true_animation' | 'image_scenes';
  durationSec: number;
  userId?: string | null;
  userLabel?: string | null;
  source: 'studio_export' | 'autopilot';
  events: ServerAiUsageRecord[];
}): ServerExportedVideoCostRecord {
  const breakdown: Record<AiFeatureType, number> = {
    script: 0,
    image: 0,
    true_animation: 0,
    voiceover: 0,
    music: 0,
    captions: 0,
    other: 0,
  };

  let hasEstimated = false;
  for (const ev of input.events) {
    const cost = calculateAiUsageCostUsd({
      model: ev.model,
      featureType: ev.featureType,
      usage: ev.usage,
    });
    breakdown[ev.featureType] = (breakdown[ev.featureType] || 0) + cost;
    if (ev.estimated) hasEstimated = true;
  }

  const totalCostUsd = Object.values(breakdown).reduce((sum, n) => sum + n, 0);

  const resolvedUserId = sanitizeCostId(input.userId) || 'owner';
  const resolvedUserLabel = input.userLabel
    ? String(input.userLabel).trim().slice(0, 80)
    : undefined;
  const resolvedProjectId = sanitizeCostId(input.projectId) || 'unknown_project';
  const actorCategory: SpendActorCategory = classifySpendActorCategory({
    userId: resolvedUserId,
    userLabel: resolvedUserLabel,
    projectId: resolvedProjectId,
    automationSource: input.source === 'autopilot' ? 'cron' : 'studio',
  });

  const record: ServerExportedVideoCostRecord = {
    id: buildUsageId('expc'),
    projectId: resolvedProjectId,
    title: String(input.title || 'Untitled Video').trim().slice(0, 160) || 'Untitled Video',
    videoType: input.videoType,
    durationSec: Math.max(0, Number(Number(input.durationSec || 0).toFixed(2))),
    userId: resolvedUserId,
    ...(resolvedUserLabel ? { userLabel: resolvedUserLabel } : {}),
    source: input.source,
    actorCategory,
    totalCostUsd: Number(totalCostUsd.toFixed(6)),
    scriptCostUsd: Number(breakdown.script.toFixed(6)),
    imageCostUsd: Number(breakdown.image.toFixed(6)),
    videoCostUsd: Number(breakdown.true_animation.toFixed(6)),
    voiceoverCostUsd: Number(breakdown.voiceover.toFixed(6)),
    musicCostUsd: Number(breakdown.music.toFixed(6)),
    captionsCostUsd: Number(breakdown.captions.toFixed(6)),
    otherCostUsd: Number(breakdown.other.toFixed(6)),
    eventCount: input.events.length,
    hasEstimated,
    timestampMs: Date.now(),
  };

  const existing = exportCostsDurableStore.load();
  existing.push(record);
  exportCostsDurableStore.save(normalizeRows(existing, MAX_STORED_EXPORTS));

  return record;
}

export function readServerAiUsageSnapshot(
  classificationCtx?: SpendActorClassificationContext
): {
  usageEvents: ServerAiUsageRecord[];
  exportedVideos: ServerExportedVideoCostRecord[];
} {
  return {
    usageEvents: usageDurableStore
      .load()
      .map((ev) => ({
        ...ev,
        actorCategory: classifySpendActorCategory({
          userId: ev.userId,
          userLabel: ev.userLabel,
          projectId: ev.projectId,
          automationSource: ev.automationSource,
          actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
          ...classificationCtx,
        }),
      }))
      .sort((a, b) => b.timestampMs - a.timestampMs),
    exportedVideos: exportCostsDurableStore
      .load()
      .map((exp) => ({
        ...exp,
        actorCategory: classifySpendActorCategory({
          userId: exp.userId,
          userLabel: exp.userLabel,
          projectId: exp.projectId,
          source: exp.source,
          automationSource: exp.source === 'autopilot' ? 'cron' : undefined,
          actorCategory: exp.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
          ...classificationCtx,
        }),
      }))
      .sort((a, b) => b.timestampMs - a.timestampMs),
  };
}

function getDateKeyForSpendCap(date: Date, timezone = 'America/New_York'): string {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone || 'America/New_York',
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
    // Fallback to UTC
  }
  return date.toISOString().slice(0, 10);
}

function isAutomatedUsageRecord(ev: ServerAiUsageRecord): boolean {
  if (ev.automationSource === 'cron' || ev.automationSource === 'scheduled') {
    return true;
  }
  if (ev.automationSource === 'manual' || ev.automationSource === 'studio') {
    return false;
  }
  // Legacy records before automationSource was added: infer from cron/autopilot project prefixes
  const pid = String(ev.projectId || '').toLowerCase();
  return pid.startsWith('ap_') || pid.startsWith('auto_') || pid.startsWith('vault_');
}

/**
 * Sums today's automated/cron Gemini API spend (USD) in the given timezone
 * (default America/New_York) so background Autopilot runs strictly enforce
 * MAX_DAILY_CRON_GEMINI_USD ($7.00/day) even if an earlier run failed mid-way.
 */
export function getAutomatedDailyGeminiSpendUsd(options?: {
  date?: Date;
  timezone?: string;
}): { dateKey: string; spentTodayUsd: number; eventCount: number } {
  const timezone = options?.timezone?.trim() || 'America/New_York';
  const targetDateKey = getDateKeyForSpendCap(options?.date || new Date(), timezone);
  const events = usageDurableStore.load();
  let spentTodayUsd = 0;
  let eventCount = 0;

  for (const ev of events) {
    if (!isAutomatedUsageRecord(ev)) continue;
    const evDate = new Date(Number(ev.timestampMs) || 0);
    if (!Number.isFinite(evDate.getTime())) continue;
    if (getDateKeyForSpendCap(evDate, timezone) !== targetDateKey) continue;
    const cost =
      typeof ev.estimatedCostUsd === 'number' && Number.isFinite(ev.estimatedCostUsd)
        ? ev.estimatedCostUsd
        : calculateAiUsageCostUsd({
            model: ev.model,
            featureType: ev.featureType,
            usage: ev.usage,
          });
    if (cost > 0) {
      spentTodayUsd += cost;
      eventCount++;
    }
  }

  return {
    dateKey: targetDateKey,
    spentTodayUsd: Number(spentTodayUsd.toFixed(4)),
    eventCount,
  };
}

function computeEventCostUsd(ev: ServerAiUsageRecord): number {
  if (typeof ev.estimatedCostUsd === 'number' && Number.isFinite(ev.estimatedCostUsd)) {
    return Math.max(0, ev.estimatedCostUsd);
  }
  return Math.max(
    0,
    calculateAiUsageCostUsd({
      model: ev.model,
      featureType: ev.featureType,
      usage: ev.usage,
    })
  );
}

/**
 * Sums today's combined True AI Video (Veo / gemini-omni-1.2-flash) spend across
 * ALL Owner, QA, and Cron/Autopilot calls so the $7.00 daily Owner/QA True AI cap
 * is strictly enforced before any new True AI call is dispatched.
 */
export function getOwnerQaDailyTrueAiSpendUsd(options?: {
  date?: Date;
  timezone?: string;
  classificationCtx?: SpendActorClassificationContext;
}): { dateKey: string; spentTodayUsd: number; eventCount: number; capUsd: number } {
  const timezone = options?.timezone?.trim() || 'America/New_York';
  const targetDateKey = getDateKeyForSpendCap(options?.date || new Date(), timezone);
  const events = usageDurableStore.load();
  let spentTodayUsd = 0;
  let eventCount = 0;

  for (const ev of events) {
    if (ev.featureType !== 'true_animation') continue;
    if (
      !isOwnerOrQaUsageActor({
        userId: ev.userId,
        userLabel: ev.userLabel,
        projectId: ev.projectId,
        automationSource: ev.automationSource,
        actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...options?.classificationCtx,
      })
    ) {
      continue;
    }
    const evDate = new Date(Number(ev.timestampMs) || 0);
    if (!Number.isFinite(evDate.getTime())) continue;
    if (getDateKeyForSpendCap(evDate, timezone) !== targetDateKey) continue;
    const cost = computeEventCostUsd(ev);
    if (cost > 0) {
      spentTodayUsd += cost;
      eventCount++;
    }
  }

  return {
    dateKey: targetDateKey,
    spentTodayUsd: Number(spentTodayUsd.toFixed(4)),
    eventCount,
    capUsd: MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  };
}

export interface DailyGeminiSpendSummary {
  dateKey: string;
  timezone: string;
  totalDailyUsd: number;
  ownerQaTotalDailyUsd: number;
  ownerQaTrueAiDailyUsd: number;
  realUsersTotalDailyUsd: number;
  realUsersTrueAiDailyUsd: number;
  ownerQaTrueAiCapUsd: number;
  hasEstimatedTotalDaily: boolean;
  hasEstimatedOwnerQaDaily: boolean;
  hasEstimatedOwnerQaTrueAiDaily: boolean;
  hasEstimatedRealUsersDaily: boolean;
  alerts: DailyGeminiSpendAlertState;
}

/**
 * Computes today's complete Gemini spend breakdown split between Owner/QA/Cron and
 * verified Real Users, plus tiered alert states ($5 Warning, $7 Owner/QA/Cron Cap, $10 Critical).
 */
export function getDailyGeminiSpendSummary(options?: {
  date?: Date;
  timezone?: string;
  classificationCtx?: SpendActorClassificationContext;
}): DailyGeminiSpendSummary {
  const timezone = options?.timezone?.trim() || 'America/New_York';
  const targetDateKey = getDateKeyForSpendCap(options?.date || new Date(), timezone);
  const events = usageDurableStore.load();

  let ownerQaTotalDailyUsd = 0;
  let ownerQaTrueAiDailyUsd = 0;
  let realUsersTotalDailyUsd = 0;
  let realUsersTrueAiDailyUsd = 0;
  let hasEstimatedOwnerQaDaily = false;
  let hasEstimatedOwnerQaTrueAiDaily = false;
  let hasEstimatedRealUsersDaily = false;

  for (const ev of events) {
    const evDate = new Date(Number(ev.timestampMs) || 0);
    if (!Number.isFinite(evDate.getTime())) continue;
    if (getDateKeyForSpendCap(evDate, timezone) !== targetDateKey) continue;
    const cost = computeEventCostUsd(ev);
    if (cost <= 0) continue;

    const isEst = Boolean(ev.estimated);
    if (
      isOwnerOrQaUsageActor({
        userId: ev.userId,
        userLabel: ev.userLabel,
        projectId: ev.projectId,
        automationSource: ev.automationSource,
        actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...options?.classificationCtx,
      })
    ) {
      ownerQaTotalDailyUsd += cost;
      if (isEst) hasEstimatedOwnerQaDaily = true;
      if (ev.featureType === 'true_animation') {
        ownerQaTrueAiDailyUsd += cost;
        if (isEst) hasEstimatedOwnerQaTrueAiDaily = true;
      }
    } else {
      realUsersTotalDailyUsd += cost;
      if (isEst) hasEstimatedRealUsersDaily = true;
      if (ev.featureType === 'true_animation') {
        realUsersTrueAiDailyUsd += cost;
      }
    }
  }

  const totalDailyUsd = Number((ownerQaTotalDailyUsd + realUsersTotalDailyUsd).toFixed(4));
  const ownerQaTotalRounded = Number(ownerQaTotalDailyUsd.toFixed(4));
  const ownerQaTrueAiRounded = Number(ownerQaTrueAiDailyUsd.toFixed(4));
  const realUsersTotalRounded = Number(realUsersTotalDailyUsd.toFixed(4));

  return {
    dateKey: targetDateKey,
    timezone,
    totalDailyUsd,
    ownerQaTotalDailyUsd: ownerQaTotalRounded,
    ownerQaTrueAiDailyUsd: ownerQaTrueAiRounded,
    realUsersTotalDailyUsd: realUsersTotalRounded,
    realUsersTrueAiDailyUsd: Number(realUsersTrueAiDailyUsd.toFixed(4)),
    ownerQaTrueAiCapUsd: MAX_DAILY_OWNER_QA_TRUE_AI_USD,
    hasEstimatedTotalDaily: hasEstimatedOwnerQaDaily || hasEstimatedRealUsersDaily,
    hasEstimatedOwnerQaDaily,
    hasEstimatedOwnerQaTrueAiDaily,
    hasEstimatedRealUsersDaily,
    alerts: evaluateDailyGeminiSpendAlerts({
      totalDailyUsd,
      ownerQaTrueAiDailyUsd: ownerQaTrueAiRounded,
      ownerQaTotalDailyUsd: ownerQaTotalRounded,
      realUsersTotalDailyUsd: realUsersTotalRounded,
    }),
  };
}


