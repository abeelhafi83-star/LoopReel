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
import { isCurrentDeviceFlaggedOwner, isOwnerAdminEmail } from './activityTracker';
import { isQaSessionActive } from './qaTraffic';
import {
  calculateAiUsageCostUsd,
  type AiFeatureType,
  type AiUsageMetrics,
  type AiUsagePayload,
} from '../config/aiPricing';
import {
  classifySpendActorCategory,
  evaluateDailyGeminiSpendAlerts,
  isOwnerOrQaUsageActor,
  MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  type DailyGeminiSpendAlertState,
  type SpendActorCategory,
  type SpendActorClassificationContext,
} from '../../lib/trueAiCostGuard';

export interface AiUsageEventDoc {
  id: string;
  featureType: AiFeatureType;
  model: string;
  userId: string;
  userLabel?: string;
  projectId?: string;
  actorCategory?: SpendActorCategory;
  automationSource?: string;
  inputTokens?: number;
  outputTokens?: number;
  imageCount?: number;
  videoSeconds?: number;
  audioSeconds?: number;
  estimated: boolean;
  estimatedCostUsd: number;
  createdAtMs: number;
}

export interface ExportedVideoCostDoc {
  id: string;
  projectId: string;
  title: string;
  videoType: 'true_animation' | 'image_scenes';
  durationSec: number;
  userId: string;
  userLabel?: string;
  actorCategory?: SpendActorCategory;
  automationSource?: string;
  source: 'studio_export' | 'autopilot';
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
  /** True ONLY when verified usageMetadata was recorded on all linked render calls. */
  hasVerifiedUsageMetadata: boolean;
  imageEstimated?: boolean;
  voiceoverEstimated?: boolean;
  videoEstimated?: boolean;
  otherEstimated?: boolean;
  createdAtMs: number;
}

export interface DailyGeminiSpendSummarySnapshot {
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

export interface OwnerCostSnapshot {
  usageEvents: AiUsageEventDoc[];
  exportedVideos: ExportedVideoCostDoc[];
  dailySpendSummary: DailyGeminiSpendSummarySnapshot;
  fetchedAtMs: number;
}

// In-memory session cache so guest/client exports can always sum exact usage
// events for the active project even when normal users cannot read /aiUsageEvents.
const sessionUsageByProject = new Map<string, AiUsagePayload[]>();

function sanitizeId(raw?: string | null): string | undefined {
  if (!raw || typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  return cleaned.length > 0 ? cleaned : undefined;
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
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const parsed = Date.parse(val);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function hasRecordedUsageMetrics(usage: AiUsageMetrics): boolean {
  return (
    Number(usage.inputTokens || 0) > 0 ||
    Number(usage.outputTokens || 0) > 0 ||
    Number(usage.imageCount || 0) > 0 ||
    Number(usage.videoSeconds || 0) > 0 ||
    Number(usage.audioSeconds || 0) > 0
  );
}

function resolveCurrentActor(): { userId: string; userLabel?: string } {
  const user = auth.currentUser;
  const label = (user?.displayName || user?.email || '').trim().slice(0, 80) || undefined;
  if (isQaSessionActive()) {
    return { userId: 'qa_session', userLabel: label || 'muse_qa' };
  }
  if ((user?.emailVerified && isOwnerAdminEmail(user.email)) || isCurrentDeviceFlaggedOwner()) {
    return { userId: 'owner', userLabel: label };
  }
  if (!user?.uid) return { userId: 'guest' };
  return { userId: sanitizeId(user.uid) || 'guest', userLabel: label };
}

/**
 * Returns optional Firebase Auth headers so the server can attribute Gemini
 * usage events accurately without blocking guests.
 */
export async function getOptionalAuthHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  try {
    const user = auth.currentUser;
    if (user) {
      const token = await user.getIdToken();
      if (token) headers.Authorization = `Bearer ${token}`;
    }
  } catch {
    // Non-fatal: server will record usage as guest
  }
  return headers;
}

/**
 * Records a successful Gemini API usage event into the owner-only append-only
 * Firestore collection /aiUsageEvents/{eventId} and keeps an in-memory map for
 * summing per-video export costs. Never called for failed API responses.
 */
export async function recordAiUsageEvent(
  aiUsage: AiUsagePayload | null | undefined,
  projectIdOverride?: string | null
): Promise<void> {
  if (!aiUsage || !aiUsage.id || !aiUsage.model || !aiUsage.featureType) return;

  const eventId = sanitizeId(aiUsage.id);
  if (!eventId) return;

  const safeProjectId = sanitizeId(projectIdOverride || aiUsage.projectId);
  const actor = resolveCurrentActor();

  const normalizedPayload: AiUsagePayload = {
    ...aiUsage,
    id: eventId,
    projectId: safeProjectId,
    userId: actor.userId,
    userLabel: actor.userLabel,
  };

  if (safeProjectId) {
    const prev = sessionUsageByProject.get(safeProjectId) || [];
    if (!prev.some((item) => item.id === eventId)) {
      prev.push(normalizedPayload);
      sessionUsageByProject.set(safeProjectId, prev);
    }
  }

  try {
    const usage: AiUsageMetrics = aiUsage.usage || {};
    const estimatedCostUsd = calculateAiUsageCostUsd({
      model: aiUsage.model,
      featureType: aiUsage.featureType,
      usage,
    });

    const docData: Record<string, unknown> = {
      featureType: aiUsage.featureType,
      model: String(aiUsage.model).trim().slice(0, 80),
      userId: actor.userId,
      estimated: Boolean(aiUsage.estimated),
      estimatedCostUsd: Math.min(1000, Math.max(0, Number(estimatedCostUsd.toFixed(8)))),
      createdAt: serverTimestamp(),
    };

    if (actor.userLabel) docData.userLabel = actor.userLabel;
    if (safeProjectId) docData.projectId = safeProjectId;
    if (Number(usage.inputTokens) > 0) docData.inputTokens = Number(usage.inputTokens);
    if (Number(usage.outputTokens) > 0) docData.outputTokens = Number(usage.outputTokens);
    if (Number(usage.imageCount) > 0) docData.imageCount = Number(usage.imageCount);
    if (Number(usage.videoSeconds) > 0) docData.videoSeconds = Number(usage.videoSeconds);
    if (Number(usage.audioSeconds) > 0) docData.audioSeconds = Number(usage.audioSeconds);

    await setDoc(doc(db, 'aiUsageEvents', eventId), docData);
  } catch {
    // Fail silently so cost logging never disrupts video creation for users
  }
}

/**
 * Syncs an array of usage events (e.g. from an Autopilot run) into Firestore.
 */
export async function recordAiUsageBatch(
  events: AiUsagePayload[] | null | undefined,
  projectIdOverride?: string | null
): Promise<void> {
  if (!Array.isArray(events) || events.length === 0) return;
  for (const ev of events) {
    await recordAiUsageEvent(ev, projectIdOverride);
  }
}

/**
 * Attaches the summed Gemini API cost of all usage events for a project when
 * an MP4 export finishes. Writes strictly to owner-only /exportedVideoCosts/{exportId}.
 */
export async function recordExportedVideoCost(params: {
  projectId: string;
  title: string;
  videoType: 'true_animation' | 'image_scenes';
  durationSec: number;
  source?: 'studio_export' | 'autopilot';
  usageEvents?: AiUsagePayload[];
}): Promise<void> {
  const safeProjectId = sanitizeId(params.projectId) || `proj_${Date.now().toString(36)}`;
  const actor = resolveCurrentActor();

  const cachedEvents = sessionUsageByProject.get(safeProjectId) || [];
  const mergedMap = new Map<string, AiUsagePayload>();
  for (const ev of cachedEvents) {
    mergedMap.set(ev.id, ev);
  }
  if (Array.isArray(params.usageEvents)) {
    for (const ev of params.usageEvents) {
      if (ev?.id) mergedMap.set(ev.id, ev);
    }
  }
  const events = Array.from(mergedMap.values());

  const breakdown: Record<AiFeatureType, number> = {
    script: 0,
    image: 0,
    true_animation: 0,
    voiceover: 0,
    music: 0,
    captions: 0,
    other: 0,
  };

  let hasEstimated = events.length === 0;
  for (const ev of events) {
    const cost = calculateAiUsageCostUsd({
      model: ev.model,
      featureType: ev.featureType,
      usage: ev.usage || {},
    });
    breakdown[ev.featureType] = (breakdown[ev.featureType] || 0) + cost;
    if (ev.estimated || !hasRecordedUsageMetrics(ev.usage || {})) {
      hasEstimated = true;
    }
  }

  const totalCostUsd = Object.values(breakdown).reduce((sum, n) => sum + n, 0);
  const clampUsd = (n: number) => Math.min(1000, Math.max(0, Number(n.toFixed(6))));

  const exportId = `exp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

  try {
    const payload: Record<string, unknown> = {
      projectId: safeProjectId,
      title: String(params.title || 'Untitled Video').trim().slice(0, 160) || 'Untitled Video',
      videoType: params.videoType,
      durationSec: Math.min(3600, Math.max(0, Number(Number(params.durationSec || 0).toFixed(2)))),
      userId: actor.userId,
      source: params.source || 'studio_export',
      totalCostUsd: clampUsd(totalCostUsd),
      scriptCostUsd: clampUsd(breakdown.script),
      imageCostUsd: clampUsd(breakdown.image),
      videoCostUsd: clampUsd(breakdown.true_animation),
      voiceoverCostUsd: clampUsd(breakdown.voiceover),
      musicCostUsd: clampUsd(breakdown.music),
      captionsCostUsd: clampUsd(breakdown.captions),
      otherCostUsd: clampUsd(breakdown.other),
      eventCount: Math.min(500, events.length),
      hasEstimated,
      createdAt: serverTimestamp(),
    };
    if (actor.userLabel) payload.userLabel = actor.userLabel;

    await setDoc(doc(db, 'exportedVideoCosts', exportId), payload);
  } catch {
    // Never interrupt export UX if blocked or offline
  }
}

/**
 * Fetches owner-only Gemini usage events and exported video cost summaries by
 * merging Firestore owner collections with the owner-authenticated server log
 * (so background Autopilot runs are always included even if no browser was open).
 * Recalculates every USD cost dynamically from src/config/aiPricing.ts.
 */
export async function fetchOwnerCostSnapshot(
  classificationCtx?: SpendActorClassificationContext
): Promise<OwnerCostSnapshot> {
  const usageMap = new Map<string, AiUsageEventDoc>();
  const exportMap = new Map<string, ExportedVideoCostDoc>();
  let serverDailySummary: DailyGeminiSpendSummarySnapshot | null = null;

  const ownerUids = new Set<string>();
  const ownerNames = new Set<string>();
  if (auth.currentUser?.uid && isOwnerAdminEmail(auth.currentUser.email)) {
    ownerUids.add(auth.currentUser.uid);
    if (auth.currentUser.email) ownerNames.add(auth.currentUser.email.trim().toLowerCase());
    if (auth.currentUser.displayName) {
      ownerNames.add(auth.currentUser.displayName.trim().toLowerCase());
    }
  }
  if (classificationCtx?.ownerUids) {
    for (const uid of classificationCtx.ownerUids) ownerUids.add(uid);
  }
  if (classificationCtx?.ownerNames) {
    for (const name of classificationCtx.ownerNames) ownerNames.add(name.trim().toLowerCase());
  }
  const mergedClassificationCtx: SpendActorClassificationContext = {
    ownerUids,
    ownerNames,
    verifiedRealUserUids: classificationCtx?.verifiedRealUserUids,
  };

  // 1) Read from owner-only Firestore collections (bounded limits large enough to include all historical exports)
  try {
    const usageSnap = await getDocs(
      query(collection(db, 'aiUsageEvents'), orderBy('createdAt', 'desc'), limit(2000))
    );
    for (const d of usageSnap.docs) {
      const data = d.data();
      const featureType = (data.featureType || 'other') as AiFeatureType;
      const model = String(data.model || 'unknown');
      const usage: AiUsageMetrics = {
        inputTokens: typeof data.inputTokens === 'number' ? data.inputTokens : undefined,
        outputTokens: typeof data.outputTokens === 'number' ? data.outputTokens : undefined,
        imageCount: typeof data.imageCount === 'number' ? data.imageCount : undefined,
        videoSeconds: typeof data.videoSeconds === 'number' ? data.videoSeconds : undefined,
        audioSeconds: typeof data.audioSeconds === 'number' ? data.audioSeconds : undefined,
      };
      const recalc = calculateAiUsageCostUsd({ model, featureType, usage });
      const userId = String(data.userId || 'guest');
      const userLabel = typeof data.userLabel === 'string' ? data.userLabel : undefined;
      const projectId = typeof data.projectId === 'string' ? data.projectId : undefined;
      const automationSource =
        typeof data.automationSource === 'string' ? data.automationSource : undefined;
      const actorCategory = classifySpendActorCategory({
        userId,
        userLabel,
        projectId,
        automationSource,
        actorCategory: data.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...mergedClassificationCtx,
      });
      const isEstimated =
        data.estimated === undefined ? true : Boolean(data.estimated) || !hasRecordedUsageMetrics(usage);
      usageMap.set(d.id, {
        id: d.id,
        featureType,
        model,
        userId,
        userLabel,
        projectId,
        actorCategory,
        automationSource,
        ...usage,
        estimated: isEstimated,
        estimatedCostUsd: recalc,
        createdAtMs: toEpochMs(data.createdAt),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'aiUsageEvents');
  }

  try {
    const expSnap = await getDocs(
      query(collection(db, 'exportedVideoCosts'), orderBy('createdAt', 'desc'), limit(500))
    );
    for (const d of expSnap.docs) {
      const data = d.data();
      const userId = String(data.userId || 'guest');
      const userLabel = typeof data.userLabel === 'string' ? data.userLabel : undefined;
      const projectId = String(data.projectId || '');
      const source: 'studio_export' | 'autopilot' =
        data.source === 'autopilot' ? 'autopilot' : 'studio_export';
      const automationSource =
        typeof data.automationSource === 'string'
          ? data.automationSource
          : source === 'autopilot'
            ? 'cron'
            : undefined;
      const actorCategory = classifySpendActorCategory({
        userId,
        userLabel,
        projectId,
        source,
        automationSource,
        actorCategory: data.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...mergedClassificationCtx,
      });
      const eventCount = Number(data.eventCount || 0);
      // Treat missing/legacy hasEstimated or zero-event records honestly as estimated (unit-cost fallback)
      const hasEstimated =
        data.hasEstimated === false && eventCount > 0 ? false : true;
      exportMap.set(d.id, {
        id: d.id,
        projectId,
        title: String(data.title || 'Untitled Video'),
        videoType: data.videoType === 'true_animation' ? 'true_animation' : 'image_scenes',
        durationSec: Number(data.durationSec || 0),
        userId,
        userLabel,
        actorCategory,
        automationSource,
        source,
        totalCostUsd: Number(data.totalCostUsd || 0),
        scriptCostUsd: Number(data.scriptCostUsd || 0),
        imageCostUsd: Number(data.imageCostUsd || 0),
        videoCostUsd: Number(data.videoCostUsd || 0),
        voiceoverCostUsd: Number(data.voiceoverCostUsd || 0),
        musicCostUsd: Number(data.musicCostUsd || 0),
        captionsCostUsd: Number(data.captionsCostUsd || 0),
        otherCostUsd: Number(data.otherCostUsd || 0),
        eventCount,
        hasEstimated,
        hasVerifiedUsageMetadata: !hasEstimated,
        imageEstimated: hasEstimated,
        voiceoverEstimated: hasEstimated,
        videoEstimated: hasEstimated,
        otherEstimated: hasEstimated,
        createdAtMs: toEpochMs(data.createdAt),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'exportedVideoCosts');
  }

  // 2) Merge owner-only server log (captures background Autopilot & server-only runs)
  try {
    const user = auth.currentUser;
    if (user && user.emailVerified && isOwnerAdminEmail(user.email)) {
      const token = await user.getIdToken();
      const res = await fetch('/api/owner/ai-usage', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = (await res.json()) as {
          usageEvents?: Array<
            AiUsagePayload & {
              estimatedCostUsd?: number;
              actorCategory?: SpendActorCategory;
              automationSource?: string;
            }
          >;
          exportedVideos?: Array<Record<string, unknown>>;
          dailySpendSummary?: DailyGeminiSpendSummarySnapshot;
        };
        if (json.dailySpendSummary && typeof json.dailySpendSummary === 'object') {
          serverDailySummary = json.dailySpendSummary;
        }
        for (const ev of json.usageEvents || []) {
          if (!ev?.id) continue;
          const existing = usageMap.get(ev.id);
          const usage = ev.usage || {};
          const recalc = calculateAiUsageCostUsd({
            model: ev.model,
            featureType: ev.featureType,
            usage,
          });
          const userId = ev.userId || existing?.userId || 'guest';
          const userLabel = ev.userLabel || existing?.userLabel;
          const projectId = ev.projectId || existing?.projectId;
          const automationSource = ev.automationSource || existing?.automationSource;
          const actorCategory = classifySpendActorCategory({
            userId,
            userLabel,
            projectId,
            automationSource,
            actorCategory:
              ev.actorCategory === 'owner_qa' || existing?.actorCategory === 'owner_qa'
                ? 'owner_qa'
                : undefined,
            ...mergedClassificationCtx,
          });
          if (existing) {
            usageMap.set(ev.id, {
              ...existing,
              actorCategory,
              automationSource,
            });
            continue;
          }
          const isEstimated = Boolean(ev.estimated) || !hasRecordedUsageMetrics(usage);
          usageMap.set(ev.id, {
            id: ev.id,
            featureType: ev.featureType,
            model: ev.model,
            userId,
            userLabel,
            projectId,
            actorCategory,
            automationSource,
            ...usage,
            estimated: isEstimated,
            estimatedCostUsd: recalc,
            createdAtMs: Number(ev.timestampMs || 0),
          });
        }
        for (const exp of json.exportedVideos || []) {
          const id = String(exp.id || '');
          const projId = String(exp.projectId || '').trim();
          if (!id) continue;
          // Only deduplicate autopilot rows when projectId is a real unique non-placeholder ID
          const hasRealProjectId = Boolean(projId && projId !== 'unknown_project');
          const alreadyHasProject =
            hasRealProjectId &&
            Array.from(exportMap.values()).some(
              (existing) => existing.source === 'autopilot' && existing.projectId === projId
            );
          if (exportMap.has(id) || alreadyHasProject) continue;
          const userId = String(exp.userId || 'owner');
          const userLabel = typeof exp.userLabel === 'string' ? exp.userLabel : undefined;
          const source: 'studio_export' | 'autopilot' =
            exp.source === 'autopilot' ? 'autopilot' : 'studio_export';
          const automationSource =
            typeof exp.automationSource === 'string'
              ? exp.automationSource
              : source === 'autopilot'
                ? 'cron'
                : undefined;
          const actorCategory = classifySpendActorCategory({
            userId,
            userLabel,
            projectId: projId,
            source,
            automationSource,
            actorCategory: exp.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
            ...mergedClassificationCtx,
          });
          const eventCount = Number(exp.eventCount || 0);
          const hasEstimated = exp.hasEstimated === false && eventCount > 0 ? false : true;
          exportMap.set(id, {
            id,
            projectId: projId,
            title: String(exp.title || 'Untitled Video'),
            videoType: exp.videoType === 'true_animation' ? 'true_animation' : 'image_scenes',
            durationSec: Number(exp.durationSec || 0),
            userId,
            userLabel,
            actorCategory,
            automationSource,
            source,
            totalCostUsd: Number(exp.totalCostUsd || 0),
            scriptCostUsd: Number(exp.scriptCostUsd || 0),
            imageCostUsd: Number(exp.imageCostUsd || 0),
            videoCostUsd: Number(exp.videoCostUsd || 0),
            voiceoverCostUsd: Number(exp.voiceoverCostUsd || 0),
            musicCostUsd: Number(exp.musicCostUsd || 0),
            captionsCostUsd: Number(exp.captionsCostUsd || 0),
            otherCostUsd: Number(exp.otherCostUsd || 0),
            eventCount,
            hasEstimated,
            hasVerifiedUsageMetadata: !hasEstimated,
            imageEstimated: hasEstimated,
            voiceoverEstimated: hasEstimated,
            videoEstimated: hasEstimated,
            otherEstimated: hasEstimated,
            createdAtMs: Number(exp.timestampMs || 0),
          });
        }
      }
    }
  } catch {
    // Non-fatal: Firestore data still displays
  }

  const usageEvents = Array.from(usageMap.values()).sort(
    (a, b) => b.createdAtMs - a.createdAtMs
  );

  // Dynamically recompute export totals and honest usageMetadata flags from linked usage events
  const usageByProject = new Map<string, AiUsageEventDoc[]>();
  for (const ev of usageEvents) {
    if (!ev.projectId) continue;
    const arr = usageByProject.get(ev.projectId) || [];
    arr.push(ev);
    usageByProject.set(ev.projectId, arr);
  }

  const exportedVideos = Array.from(exportMap.values())
    .map((exp) => {
      const linked = exp.projectId ? usageByProject.get(exp.projectId) : undefined;
      if (!linked || linked.length === 0) return exp;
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
      let imageEstimated = false;
      let voiceoverEstimated = false;
      let videoEstimated = false;
      let otherEstimated = false;

      let anyOwnerQa = isOwnerOrQaUsageActor({
        userId: exp.userId,
        userLabel: exp.userLabel,
        projectId: exp.projectId,
        source: exp.source,
        automationSource: exp.automationSource,
        actorCategory: exp.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...mergedClassificationCtx,
      });
      for (const ev of linked) {
        breakdown[ev.featureType] = (breakdown[ev.featureType] || 0) + ev.estimatedCostUsd;
        if (ev.estimated) {
          hasEstimated = true;
          if (ev.featureType === 'image') imageEstimated = true;
          else if (ev.featureType === 'voiceover') voiceoverEstimated = true;
          else if (ev.featureType === 'true_animation') videoEstimated = true;
          else otherEstimated = true;
        }
        if (
          isOwnerOrQaUsageActor({
            userId: ev.userId,
            userLabel: ev.userLabel,
            projectId: ev.projectId,
            automationSource: ev.automationSource,
            actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
            ...mergedClassificationCtx,
          })
        ) {
          anyOwnerQa = true;
        }
      }
      const total = Object.values(breakdown).reduce((sum, n) => sum + n, 0);
      return {
        ...exp,
        actorCategory: (anyOwnerQa ? 'owner_qa' : 'real_user') as SpendActorCategory,
        totalCostUsd: total,
        scriptCostUsd: breakdown.script,
        imageCostUsd: breakdown.image,
        videoCostUsd: breakdown.true_animation,
        voiceoverCostUsd: breakdown.voiceover,
        musicCostUsd: breakdown.music,
        captionsCostUsd: breakdown.captions,
        otherCostUsd: breakdown.other,
        eventCount: linked.length,
        hasEstimated,
        hasVerifiedUsageMetadata: !hasEstimated && linked.length > 0,
        imageEstimated,
        voiceoverEstimated,
        videoEstimated,
        otherEstimated,
      };
    })
    .sort((a, b) => b.createdAtMs - a.createdAtMs);

  // Reconcile daily Gemini spend summary across merged Firestore + Server logs
  const now = new Date();
  const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  let mergedOwnerQaTotalDailyUsd = 0;
  let mergedOwnerQaTrueAiDailyUsd = 0;
  let mergedRealUsersTotalDailyUsd = 0;
  let mergedRealUsersTrueAiDailyUsd = 0;
  let hasEstOwnerQa = Boolean(serverDailySummary?.hasEstimatedOwnerQaDaily);
  let hasEstOwnerQaTrueAi = Boolean(serverDailySummary?.hasEstimatedOwnerQaTrueAiDaily);
  let hasEstRealUsers = Boolean(serverDailySummary?.hasEstimatedRealUsersDaily);

  for (const ev of usageEvents) {
    if (ev.createdAtMs < startOfTodayMs) continue;
    const cost = Math.max(0, Number(ev.estimatedCostUsd || 0));
    const isOwnerQa = isOwnerOrQaUsageActor({
      userId: ev.userId,
      userLabel: ev.userLabel,
      projectId: ev.projectId,
      automationSource: ev.automationSource,
      actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
      ...mergedClassificationCtx,
    });
    if (isOwnerQa) {
      mergedOwnerQaTotalDailyUsd += cost;
      if (ev.estimated && cost > 0) hasEstOwnerQa = true;
      if (ev.featureType === 'true_animation') {
        mergedOwnerQaTrueAiDailyUsd += cost;
        if (ev.estimated && cost > 0) hasEstOwnerQaTrueAi = true;
      }
    } else {
      mergedRealUsersTotalDailyUsd += cost;
      if (ev.estimated && cost > 0) hasEstRealUsers = true;
      if (ev.featureType === 'true_animation') mergedRealUsersTrueAiDailyUsd += cost;
    }
  }

  const ownerQaTotalDailyUsd = Number(
    Math.max(mergedOwnerQaTotalDailyUsd, Number(serverDailySummary?.ownerQaTotalDailyUsd || 0)).toFixed(6)
  );
  const ownerQaTrueAiDailyUsd = Number(
    Math.max(mergedOwnerQaTrueAiDailyUsd, Number(serverDailySummary?.ownerQaTrueAiDailyUsd || 0)).toFixed(6)
  );
  const realUsersTotalDailyUsd = Number(
    Math.max(mergedRealUsersTotalDailyUsd, Number(serverDailySummary?.realUsersTotalDailyUsd || 0)).toFixed(6)
  );
  const realUsersTrueAiDailyUsd = Number(
    Math.max(mergedRealUsersTrueAiDailyUsd, Number(serverDailySummary?.realUsersTrueAiDailyUsd || 0)).toFixed(6)
  );
  const totalDailyUsd = Number(
    Math.max(
      ownerQaTotalDailyUsd + realUsersTotalDailyUsd,
      Number(serverDailySummary?.totalDailyUsd || 0)
    ).toFixed(6)
  );

  const dailySpendSummary: DailyGeminiSpendSummarySnapshot = {
    dateKey:
      serverDailySummary?.dateKey ||
      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`,
    timezone: serverDailySummary?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    totalDailyUsd,
    ownerQaTotalDailyUsd,
    ownerQaTrueAiDailyUsd,
    realUsersTotalDailyUsd,
    realUsersTrueAiDailyUsd,
    ownerQaTrueAiCapUsd: serverDailySummary?.ownerQaTrueAiCapUsd || MAX_DAILY_OWNER_QA_TRUE_AI_USD,
    hasEstimatedTotalDaily: hasEstOwnerQa || hasEstRealUsers || Boolean(serverDailySummary?.hasEstimatedTotalDaily),
    hasEstimatedOwnerQaDaily: hasEstOwnerQa,
    hasEstimatedOwnerQaTrueAiDaily: hasEstOwnerQaTrueAi,
    hasEstimatedRealUsersDaily: hasEstRealUsers,
    alerts: evaluateDailyGeminiSpendAlerts({
      totalDailyUsd,
      ownerQaTrueAiDailyUsd,
      ownerQaTotalDailyUsd,
      realUsersTotalDailyUsd,
    }),
  };

  return {
    usageEvents,
    exportedVideos,
    dailySpendSummary,
    fetchedAtMs: Date.now(),
  };
}
