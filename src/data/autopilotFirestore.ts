import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { normalizeAuthIdentity } from './authIdentity';

export type PlanTier = 'starter' | 'creator_daily' | 'agency_pro';
export type PlanSource = 'free' | 'paid' | 'founding' | 'promo' | 'owner';
export type AutopilotCadence = 'daily' | 'every_other_day' | 'three_per_week' | 'weekly';
export type AutopilotVoice = 'Kore' | 'Charon' | 'Puck' | 'Fenrir' | 'Zephyr';

export const AI_VIDEO_CREDITS_PER_SCENE = 25;

export function canUseAiVideoAnimation(planTier?: PlanTier | null): boolean {
  return planTier === 'starter' || planTier === 'creator_daily' || planTier === 'agency_pro';
}

export function hasPaidOrPromoPlan(
  profile?: Pick<UserProfileDoc, 'planTier' | 'planSource'> | null
): boolean {
  if (!profile) return false;
  if (profile.planSource === 'free') return false;
  return profile.planTier === 'creator_daily' || profile.planTier === 'agency_pro';
}

export function isFreeAccountProfile(
  profile?: Pick<UserProfileDoc, 'planTier' | 'planSource' | 'monthlyCredits'> | null
): boolean {
  if (!profile) return false;
  return profile.planSource === 'free' || (profile.planTier === 'starter' && profile.monthlyCredits === 0);
}

export const PLAN_CATALOG: Record<
  PlanTier,
  {
    name: string;
    priceLabel: string;
    monthlyCredits: number;
    maxChannels: number;
    tagline: string;
    visualEngineLabel: string;
    includesAiVideoAnimation: boolean;
  }
> = {
  starter: {
    name: 'Starter Pass',
    priceLabel: '$14.99/mo',
    monthlyCredits: 30,
    maxChannels: 1,
    tagline: '30 credits/mo • Images + Motion & Credit-Based AI Video • 1 channel',
    visualEngineLabel: 'Images + Motion • AI Video via Credits',
    includesAiVideoAnimation: true,
  },
  creator_daily: {
    name: 'Creator Daily',
    priceLabel: '$28.99/mo',
    monthlyCredits: 150,
    maxChannels: 3,
    tagline: '150 credits/mo • Daily posting • Images + Motion & AI Video • 3 channels',
    visualEngineLabel: 'Images + Motion • AI Video via Credits',
    includesAiVideoAnimation: true,
  },
  agency_pro: {
    name: 'Agency Pro',
    priceLabel: '$58.99/mo',
    monthlyCredits: 600,
    maxChannels: 10,
    tagline: '600 credits/mo • Up to 10 channels • Images + Motion & True AI Video (25 cr/scene)',
    visualEngineLabel: 'Images + Motion • True AI Video (25 cr/scene)',
    includesAiVideoAnimation: true,
  },
};

export interface UserProfileDoc {
  uid: string;
  displayName: string;
  email: string;
  planTier: PlanTier;
  /**
   * How the current tier was obtained. Legacy profiles may omit this; a
   * legacy Creator/Agency tier is treated as promo/default entitlement for
   * watermark purposes, never as proof of payment. Paid-account reporting
   * comes from the server Stripe Purchase ledger.
   */
  planSource?: PlanSource;
  monthlyCredits: number;
  creditsUsed: number;
  defaultWebhookUrl?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AutopilotChannelDoc {
  id: string;
  ownerId: string;
  channelName: string;
  niche: string;
  visualStyle: string;
  videoLength: '15s' | '30s' | '60s';
  voice: AutopilotVoice;
  cadence: AutopilotCadence;
  postTimeUtc: string;
  platforms: string[];
  webhookUrl?: string;
  autoPublish: boolean;
  isActive: boolean;
  nextRunAt: string;
  lastRunAt?: string;
  recentTopics: string[];
  totalGenerated: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AutopilotRunDoc {
  id: string;
  ownerId: string;
  channelId: string;
  topic: string;
  title: string;
  script: string;
  sceneCount: number;
  durationSec: number;
  status: 'awaiting_approval' | 'published' | 'failed' | 'ready';
  videoUrl: string;
  mediaUrl?: string;
  size?: number;
  triggerSource?: 'scheduled' | 'manual' | 'cron';
  coverUrl: string;
  voiceoverUrl?: string;
  platforms: string[];
  errorMessage?: string;
  /** Reconciliation metadata copied from the authoritative server Ready/History run. */
  mediaId?: string;
  serverRunId?: string;
  sizeBytes?: number;
  mediaStatus?: 'ready' | 'missing';
  reconciledAtIso?: string;
  /** Display-only doc synthesized from a server Ready/History run absent in Firestore. */
  synthesizedFromServer?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

const ALLOWED_PLATFORMS = new Set([
  'TikTok',
  'YouTube Shorts',
  'Instagram Reels',
  'Facebook Reels',
]);

const TIME_PATTERN = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;

export function sanitizePostTime(raw: string): string {
  const trimmed = (raw || '').trim();
  return TIME_PATTERN.test(trimmed) ? trimmed : '14:00';
}

export function sanitizePlatforms(raw: string[]): string[] {
  const clean = Array.from(new Set((raw || []).filter((p) => ALLOWED_PLATFORMS.has(p)))).slice(
    0,
    4
  );
  return clean.length > 0 ? clean : ['TikTok', 'YouTube Shorts'];
}

export function computeNextRunIso(
  cadence: AutopilotCadence,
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

export function computeCreditsForVideoLength(
  length: '15s' | '30s' | '60s',
  fullAnimatedVideo = false
): number {
  if (fullAnimatedVideo) {
    return length === '60s' ? 144 : length === '30s' ? 90 : 54;
  }
  return length === '60s' ? 12 : length === '30s' ? 6 : 4;
}

export async function ensureUserProfile(user: User): Promise<UserProfileDoc> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfileDoc;
    }

    // New accounts start free. They must not inherit Creator Daily/150
    // credits by default: that made free/promo users look like paid
    // accounts and gave away paid-plan entitlement before any purchase.
    const identity = normalizeAuthIdentity(user);
    const newProfile: UserProfileDoc = {
      uid: identity.uid,
      displayName: identity.displayName,
      // Apple relay email is accepted; empty email is allowed because uid is primary.
      email: identity.email,
      planTier: 'starter',
      planSource: 'free',
      monthlyCredits: 0,
      creditsUsed: 0,
      defaultWebhookUrl: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, newProfile);
      return newProfile;
    } catch {
      // Compatibility fallback while older Firestore rules are still live:
      // starter/30 is the old rule-valid shape. Dashboard paid counts still
      // come only from Stripe purchases, so this cannot fabricate a sale.
      const { planSource: _planSource, ...legacyProfile } = newProfile;
      const fallbackProfile: UserProfileDoc = {
        ...legacyProfile,
        monthlyCredits: PLAN_CATALOG.starter.monthlyCredits,
      };
      await setDoc(ref, fallbackProfile);
      return fallbackProfile;
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserPlanTier(
  uid: string,
  planTier: PlanTier,
  planSource?: PlanSource
): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    try {
      await updateDoc(ref, {
        planTier,
        ...(planSource ? { planSource } : {}),
        monthlyCredits: PLAN_CATALOG[planTier].monthlyCredits,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      if (!planSource) throw error;
      // Older rules may not allow planSource yet; preserve the entitlement
      // update and rely on the Stripe ledger for paid reporting.
      await updateDoc(ref, {
        planTier,
        monthlyCredits: PLAN_CATALOG[planTier].monthlyCredits,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function recordUserCreditsUsed(uid: string, nextCreditsUsed: number): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);
  try {
    await updateDoc(ref, {
      creditsUsed: Math.max(0, Math.min(10000, Math.round(nextCreditsUsed))),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserChannels(uid: string): Promise<AutopilotChannelDoc[]> {
  const path = `users/${uid}/channels`;
  try {
    const q = query(
      collection(db, 'users', uid, 'channels'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AutopilotChannelDoc, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createAutopilotChannel(
  uid: string,
  input: {
    channelName: string;
    niche: string;
    visualStyle: string;
    videoLength: '15s' | '30s' | '60s';
    voice: AutopilotVoice;
    cadence: AutopilotCadence;
    postTimeUtc: string;
    platforms: string[];
    webhookUrl?: string;
    autoPublish: boolean;
  }
): Promise<AutopilotChannelDoc> {
  const channelId = `ch_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `users/${uid}/channels/${channelId}`;
  const safeTime = sanitizePostTime(input.postTimeUtc);

  const payload = {
    ownerId: uid,
    channelName: input.channelName.trim().slice(0, 100),
    niche: input.niche.trim().slice(0, 400),
    visualStyle: input.visualStyle.trim().slice(0, 200),
    videoLength: input.videoLength,
    voice: input.voice,
    cadence: input.cadence,
    postTimeUtc: safeTime,
    platforms: sanitizePlatforms(input.platforms),
    webhookUrl: (input.webhookUrl || '').trim().slice(0, 500),
    autoPublish: Boolean(input.autoPublish),
    isActive: true,
    nextRunAt: computeNextRunIso(input.cadence, safeTime),
    lastRunAt: '',
    recentTopics: [] as string[],
    totalGenerated: 0,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'channels', channelId), payload);
    return { id: channelId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleChannelActive(
  uid: string,
  channelId: string,
  isActive: boolean
): Promise<void> {
  const path = `users/${uid}/channels/${channelId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'channels', channelId), {
      isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateChannelScheduleConfig(
  uid: string,
  channelId: string,
  input: {
    channelName: string;
    niche: string;
    visualStyle: string;
    videoLength: '15s' | '30s' | '60s';
    voice: AutopilotVoice;
    cadence: AutopilotCadence;
    postTimeUtc: string;
    platforms: string[];
    webhookUrl?: string;
    autoPublish: boolean;
    isActive: boolean;
  }
): Promise<void> {
  const path = `users/${uid}/channels/${channelId}`;
  const safeTime = sanitizePostTime(input.postTimeUtc);
  try {
    await updateDoc(doc(db, 'users', uid, 'channels', channelId), {
      channelName: input.channelName.trim().slice(0, 100),
      niche: input.niche.trim().slice(0, 400),
      visualStyle: input.visualStyle.trim().slice(0, 200),
      videoLength: input.videoLength,
      voice: input.voice,
      cadence: input.cadence,
      postTimeUtc: safeTime,
      platforms: sanitizePlatforms(input.platforms),
      webhookUrl: (input.webhookUrl || '').trim().slice(0, 500),
      autoPublish: Boolean(input.autoPublish),
      isActive: Boolean(input.isActive),
      nextRunAt: computeNextRunIso(input.cadence, safeTime),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteAutopilotChannel(uid: string, channelId: string): Promise<void> {
  const path = `users/${uid}/channels/${channelId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'channels', channelId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordCompletedAutopilotRun(
  uid: string,
  channel: AutopilotChannelDoc,
  result: {
    runId: string;
    topic: string;
    title: string;
    script: string;
    sceneCount: number;
    durationSec: number;
    status: 'awaiting_approval' | 'published' | 'failed' | 'ready';
    videoUrl: string;
    mediaUrl?: string;
    size?: number;
    sizeBytes?: number;
    mediaId?: string;
    mediaStatus?: 'ready' | 'missing';
    triggerSource?: 'scheduled' | 'manual' | 'cron';
    coverUrl: string;
    voiceoverUrl?: string;
    errorMessage?: string;
  }
): Promise<AutopilotRunDoc> {
  const safeRunId = result.runId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120) || `run_${Date.now()}`;
  const runPath = `users/${uid}/channels/${channel.id}/runs/${safeRunId}`;
  const chanPath = `users/${uid}/channels/${channel.id}`;

  const runPayload = {
    ownerId: uid,
    channelId: channel.id,
    topic: result.topic.trim().slice(0, 240) || 'Untitled Topic',
    title: result.title.trim().slice(0, 160) || 'Untitled Episode',
    script: result.script.trim().slice(0, 3000),
    sceneCount: Math.max(1, Math.min(20, Math.round(result.sceneCount || 5))),
    durationSec: Math.max(1, Math.min(180, Number(result.durationSec) || 30)),
    status: result.status,
    videoUrl: (result.videoUrl || '').slice(0, 500),
    ...(result.mediaUrl ? { mediaUrl: result.mediaUrl.slice(0, 500) } : {}),
    ...(result.size && result.size > 0 ? { size: Math.round(result.size) } : {}),
    ...(result.sizeBytes && result.sizeBytes > 0 ? { sizeBytes: Math.round(result.sizeBytes) } : {}),
    ...(result.mediaId ? { mediaId: result.mediaId.slice(0, 128) } : {}),
    ...(result.mediaStatus ? { mediaStatus: result.mediaStatus } : {}),
    ...(result.triggerSource ? { triggerSource: result.triggerSource } : {}),
    coverUrl: (result.coverUrl || '').slice(0, 500),
    voiceoverUrl: (result.voiceoverUrl || '').slice(0, 500),
    platforms: sanitizePlatforms(channel.platforms),
    errorMessage: (result.errorMessage || '').slice(0, 500),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'channels', channel.id, 'runs', safeRunId), runPayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, runPath);
  }

  // Advance schedule and append new topic to bounded non-repeating memory (max 25)
  const nextTopics = [
    result.topic.trim().slice(0, 240),
    ...(channel.recentTopics || []).filter((t) => t !== result.topic.trim()),
  ].slice(0, 25);

  const nowIso = new Date().toISOString();
  const nextRunIso = computeNextRunIso(channel.cadence, channel.postTimeUtc, new Date());

  try {
    await updateDoc(doc(db, 'users', uid, 'channels', channel.id), {
      nextRunAt: nextRunIso,
      lastRunAt: nowIso,
      recentTopics: nextTopics,
      totalGenerated: (channel.totalGenerated || 0) + 1,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, chanPath);
  }

  return { id: safeRunId, ...runPayload };
}

export async function listChannelRuns(
  uid: string,
  channelId: string
): Promise<AutopilotRunDoc[]> {
  const path = `users/${uid}/channels/${channelId}/runs`;
  try {
    const q = query(
      collection(db, 'users', uid, 'channels', channelId, 'runs'),
      where('ownerId', '==', uid),
      where('channelId', '==', channelId),
      orderBy('createdAt', 'desc'),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AutopilotRunDoc, 'id'>) }));
  } catch (error: any) {
    // Fallback without orderBy if composite index isn't built yet
    if (String(error?.message || '').includes('index')) {
      try {
        const fallbackQ = query(
          collection(db, 'users', uid, 'channels', channelId, 'runs'),
          where('ownerId', '==', uid),
          where('channelId', '==', channelId),
          limit(20)
        );
        const snap = await getDocs(fallbackQ);
        return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AutopilotRunDoc, 'id'>) }));
      } catch (innerErr) {
        handleFirestoreError(innerErr, OperationType.LIST, path);
      }
    }
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

/**
 * Durably repairs a stale Firestore Episode Queue record from an authoritative
 * server Ready/History MP4. Display reconciliation does not depend on this
 * write succeeding (older deployed Firestore rules may reject it), so callers
 * should treat failures as non-fatal.
 */
export async function backfillReconciledEpisodeRun(
  uid: string,
  channelId: string,
  run: AutopilotRunDoc
): Promise<void> {
  const videoUrl = String(run.videoUrl || '').trim();
  if (
    videoUrl.length > 500 ||
    (!videoUrl.startsWith('https://') && !videoUrl.startsWith('/api/download-mp4'))
  ) {
    return;
  }
  await updateDoc(doc(db, 'users', uid, 'channels', channelId, 'runs', run.id), {
    status: run.status === 'published' ? 'published' : 'awaiting_approval',
    videoUrl,
    coverUrl: String(run.coverUrl || '').trim().slice(0, 500),
    errorMessage: '',
    ...(run.mediaId ? { mediaId: String(run.mediaId).slice(0, 128) } : {}),
    ...(run.serverRunId ? { serverRunId: String(run.serverRunId).slice(0, 128) } : {}),
    ...(typeof run.sizeBytes === 'number' && run.sizeBytes > 0
      ? { sizeBytes: Math.round(run.sizeBytes) }
      : {}),
    mediaStatus: 'ready',
    reconciledAtIso: String(run.reconciledAtIso || new Date().toISOString()).slice(0, 40),
    updatedAt: serverTimestamp(),
  });
}

export async function markRunStatus(
  uid: string,
  channelId: string,
  runId: string,
  status: 'published' | 'failed',
  errorMessage = ''
): Promise<void> {
  const path = `users/${uid}/channels/${channelId}/runs/${runId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'channels', channelId, 'runs', runId), {
      status,
      errorMessage: errorMessage.slice(0, 500),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export type PostingLogStatus =
  | 'posting'
  | 'posted'
  | 'failed'
  | 'skipped_duplicate'
  | 'skipped';

export interface PostingLogDoc {
  idempotencyKey: string;
  ownerId: string;
  channelId: string;
  storyId: string;
  storyTitle: string;
  platform: string;
  postDate: string;
  status: PostingLogStatus;
  runId: string;
  attempts: number;
  postId?: string;
  errorMessage?: string;
  postedAtIso?: string;
  updatedAtIso?: string;
}

export function buildClientUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function sanitizeFirestoreId(raw: string, fallback = 'item', maxLen = 64): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, maxLen);
  return cleaned || fallback;
}

export async function syncPostingLogEntryToFirestore(
  uid: string,
  entry: PostingLogDoc
): Promise<void> {
  if (!uid || !entry?.idempotencyKey) return;
  const safeLogId = entry.idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  const safeChannelId = entry.channelId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'channel';
  const safeStoryId = entry.storyId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'story';
  const allowedPlatform = ALLOWED_PLATFORMS.has(entry.platform) ? entry.platform : 'TikTok';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(entry.postDate)
    ? entry.postDate
    : buildClientUtcDateKey();

  const ref = doc(db, 'users', uid, 'postingLogs', safeLogId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        idempotencyKey: safeLogId,
        ownerId: uid,
        channelId: safeChannelId,
        storyId: safeStoryId,
        storyTitle: (entry.storyTitle || 'Untitled Story').slice(0, 160),
        platform: allowedPlatform,
        postDate: safeDate,
        status: entry.status,
        runId: (entry.runId || '').slice(0, 128),
        attempts: Math.max(1, Math.min(50, Math.round(entry.attempts || 1))),
        ...(entry.postId ? { postId: entry.postId.slice(0, 128) } : {}),
        ...(entry.errorMessage ? { errorMessage: entry.errorMessage.slice(0, 500) } : {}),
        ...(entry.postedAtIso ? { postedAtIso: entry.postedAtIso.slice(0, 40) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing?.status === 'posted') return; // terminal lock in rules
      const nextAttempts = Math.max(
        Number(existing?.attempts || 1),
        Math.max(1, Math.min(50, Math.round(entry.attempts || 1)))
      );
      await updateDoc(ref, {
        status: entry.status,
        runId: (entry.runId || existing?.runId || '').slice(0, 128),
        attempts: nextAttempts,
        ...(entry.postId ? { postId: entry.postId.slice(0, 128) } : {}),
        ...(entry.errorMessage !== undefined
          ? { errorMessage: entry.errorMessage.slice(0, 500) }
          : {}),
        ...(entry.postedAtIso ? { postedAtIso: entry.postedAtIso.slice(0, 40) } : {}),
        updatedAt: serverTimestamp(),
      });
    }
  } catch {
    // Non-fatal mirror error; server idempotency store remains authoritative
  }
}

export async function listChannelPostingLogsFromFirestore(
  uid: string,
  channelId?: string
): Promise<PostingLogDoc[]> {
  try {
    const baseRef = collection(db, 'users', uid, 'postingLogs');
    const q = channelId
      ? query(
          baseRef,
          where('ownerId', '==', uid),
          where('channelId', '==', channelId),
          limit(50)
        )
      : query(baseRef, where('ownerId', '==', uid), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PostingLogDoc);
  } catch {
    return [];
  }
}

