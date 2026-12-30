import {
  buildOwnerExclusionSets,
  fetchOwnerActivitySnapshot,
  isOwnerActivityEvent,
  isOwnerAdminEmail,
  isQaActivityEvent,
  type ActivityDevice,
  type ActivityEventDoc,
  type ActivityEventType,
} from './activityTracker';
import { fetchOwnerExitFeedbackSnapshot } from './exitFeedback';

export interface FunnelCounts {
  visits: number;
  tryFreeClicked: number;
  previewCreated: number;
  signups: number;
  freeVideoStarted: number;
  videoExported: number;
  purchaseCompleted: number;
  transformUpload: number;
  transformGenerate: number;
  installClicks: number;
  appInstalled: number;
}

export interface FunnelStepDropoff {
  fromStep: string;
  toStep: string;
  fromCount: number;
  toCount: number;
  conversionPct: number;
  dropOffPct: number;
}

export interface TrafficSourceStat {
  source: string;
  visits: number;
  tryFree: number;
  previews: number;
  signups: number;
  exports: number;
}

export interface OwnerLumiAnalyticsSummary {
  generatedAtIso: string;
  snapshotNote: string;
  realEventsCount: number;
  excludedOwnerOrQaEvents: number;
  uniqueRealDevicesApprox: number;
  funnelAll: FunnelCounts;
  funnelLast7d: FunnelCounts;
  funnelLast24h: FunnelCounts;
  stepDropoffsAll: FunnelStepDropoff[];
  biggestDropoff?: FunnelStepDropoff;
  deviceBreakdown: {
    ios: number;
    android: number;
    desktop: number;
    mobilePct: number;
    standalonePwaVisits: number;
  };
  topSources: TrafficSourceStat[];
  topPaths: Array<{ path: string; visits: number }>;
  registeredRealUsers: {
    total: number;
    joinedLast7d: number;
    paidOrPro: number;
    usedAnyCredits: number;
    signedUpWithZeroExports: number;
  };
  exitFeedback: {
    totalResponses: number;
    last7dResponses: number;
    last24hResponses: number;
    feedbackRateVsNonSignupVisitsPct: number;
    countsByReason: Record<string, number>;
    countsByTrigger: Record<string, number>;
    freePreviewRatedCount: number;
    freePreviewAvgRating: number | null;
    recentComments: Array<{
      reason: string;
      trigger: string;
      text: string;
      ageLabel: string;
    }>;
  };
  partialWarnings?: string[];
}

const CACHE_TTL_MS = 60_000;
let cachedSummary: { key: string; expiresAt: number; data: OwnerLumiAnalyticsSummary } | null =
  null;

function countFunnelEvents(events: ActivityEventDoc[]): FunnelCounts {
  const counts: Record<ActivityEventType, number> = {
    page_visit: 0,
    try_free_clicked: 0,
    preview_created: 0,
    transform_upload: 0,
    transform_generate: 0,
    user_signup: 0,
    free_video_started: 0,
    video_exported: 0,
    purchase_completed: 0,
    install_click_android: 0,
    install_click_ios: 0,
    app_installed: 0,
  };
  for (const ev of events) {
    if (ev.eventType in counts) {
      counts[ev.eventType] += 1;
    }
  }
  return {
    visits: counts.page_visit,
    tryFreeClicked: counts.try_free_clicked,
    previewCreated: counts.preview_created,
    signups: counts.user_signup,
    freeVideoStarted: counts.free_video_started,
    videoExported: counts.video_exported,
    purchaseCompleted: counts.purchase_completed,
    transformUpload: counts.transform_upload,
    transformGenerate: counts.transform_generate,
    installClicks: counts.install_click_android + counts.install_click_ios,
    appInstalled: counts.app_installed,
  };
}

function pct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((numerator / denominator) * 1000) / 10));
}

function computeDropoffs(f: FunnelCounts): FunnelStepDropoff[] {
  const pairs: Array<[string, number, string, number]> = [
    ['App Visit', f.visits, 'Tapped Try Free', f.tryFreeClicked],
    ['Tapped Try Free', f.tryFreeClicked, 'Created Preview', f.previewCreated],
    ['Created Preview', f.previewCreated, 'Google Sign-Up', f.signups],
    ['Google Sign-Up', f.signups, 'Started Free Video Export', f.freeVideoStarted],
    ['Started Free Video Export', f.freeVideoStarted, 'Completed MP4 Export', f.videoExported],
    ['Completed MP4 Export', f.videoExported, 'Purchased Plan/Pass', f.purchaseCompleted],
  ];

  const out: FunnelStepDropoff[] = [];
  for (const [fromStep, fromCount, toStep, toCount] of pairs) {
    if (fromCount <= 0) continue;
    const conversionPct = pct(toCount, fromCount);
    out.push({
      fromStep,
      toStep,
      fromCount,
      toCount,
      conversionPct,
      dropOffPct: Math.max(0, Math.round((100 - conversionPct) * 10) / 10),
    });
  }
  return out;
}

function formatAgeLabel(ms: number, nowMs: number): string {
  if (!ms || ms <= 0) return 'recent';
  const diffHours = Math.max(0, Math.round((nowMs - ms) / (60 * 60 * 1000)));
  if (diffHours < 1) return '<1h ago';
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.round(diffHours / 24);
  return `${diffDays}d ago`;
}

/**
 * Fetches a compact, PII-free traffic, funnel, and exit-feedback summary from
 * owner-only Firestore collections for Lumi's Owner Advisor mode.
 * Cached for 60s to minimize Firestore reads across multi-turn chats.
 */
export async function fetchCompactOwnerAnalyticsForLumi(params?: {
  ownerUid?: string | null;
  ownerDisplayName?: string | null;
  forceRefresh?: boolean;
}): Promise<OwnerLumiAnalyticsSummary> {
  const cacheKey = `${params?.ownerUid || 'owner'}`;
  const nowMs = Date.now();
  if (
    !params?.forceRefresh &&
    cachedSummary &&
    cachedSummary.key === cacheKey &&
    cachedSummary.expiresAt > nowMs
  ) {
    return cachedSummary.data;
  }

  const warnings: string[] = [];
  const [activityRes, feedbackRes] = await Promise.allSettled([
    fetchOwnerActivitySnapshot(),
    fetchOwnerExitFeedbackSnapshot(),
  ]);

  const rawEvents = activityRes.status === 'fulfilled' ? activityRes.value.events : [];
  const rawUsers = activityRes.status === 'fulfilled' ? activityRes.value.users : [];
  if (activityRes.status === 'rejected') {
    warnings.push('Could not load activityEvents from Firestore');
  }

  const feedbackSnap = feedbackRes.status === 'fulfilled' ? feedbackRes.value : null;
  if (feedbackRes.status === 'rejected') {
    warnings.push('Could not load exitFeedback from Firestore');
  }

  const exclusionSets = buildOwnerExclusionSets(
    rawEvents,
    rawUsers,
    params?.ownerUid,
    params?.ownerDisplayName
  );

  const realEvents: ActivityEventDoc[] = [];
  let excludedOwnerOrQaEvents = 0;
  for (const ev of rawEvents) {
    if (isOwnerActivityEvent(ev, exclusionSets) || isQaActivityEvent(ev)) {
      excludedOwnerOrQaEvents += 1;
      continue;
    }
    realEvents.push(ev);
  }

  const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
  const cutoff7d = nowMs - 7 * 24 * 60 * 60 * 1000;

  const events24h = realEvents.filter((e) => e.createdAtMs >= cutoff24h);
  const events7d = realEvents.filter((e) => e.createdAtMs >= cutoff7d);

  const funnelAll = countFunnelEvents(realEvents);
  const funnelLast7d = countFunnelEvents(events7d);
  const funnelLast24h = countFunnelEvents(events24h);
  const stepDropoffsAll = computeDropoffs(funnelAll);

  // Highlight biggest real drop-off (prefer steps with >= 2 visitors entering)
  const significantDropoffs = stepDropoffsAll.filter((s) => s.fromCount >= 2);
  const biggestDropoff = (significantDropoffs.length > 0 ? significantDropoffs : stepDropoffsAll)
    .slice()
    .sort((a, b) => {
      const lostA = Math.max(0, a.fromCount - a.toCount);
      const lostB = Math.max(0, b.fromCount - b.toCount);
      if (lostB !== lostA) return lostB - lostA;
      return b.dropOffPct - a.dropOffPct;
    })[0];

  // Device & standalone PWA breakdown (prefer page_visit events; fall back to all real events)
  const visitEvents = realEvents.filter((e) => e.eventType === 'page_visit');
  const deviceBasis = visitEvents.length > 0 ? visitEvents : realEvents;
  const deviceCounts: Record<ActivityDevice, number> = { ios: 0, android: 0, desktop: 0 };
  let standalonePwaVisits = 0;
  for (const ev of deviceBasis) {
    deviceCounts[ev.device] = (deviceCounts[ev.device] || 0) + 1;
    if (ev.isStandalone) standalonePwaVisits += 1;
  }
  const totalDeviceCount = deviceCounts.ios + deviceCounts.android + deviceCounts.desktop;
  const mobilePct = pct(deviceCounts.ios + deviceCounts.android, totalDeviceCount);

  // Approximate unique devices/actors
  const uniqueActorKeys = new Set<string>();
  for (const ev of realEvents) {
    if (ev.deviceId) uniqueActorKeys.add(`d:${ev.deviceId}`);
    else if (ev.actorUid) uniqueActorKeys.add(`u:${ev.actorUid}`);
  }

  // Traffic sources breakdown
  const sourceMap = new Map<string, TrafficSourceStat>();
  for (const ev of realEvents) {
    const src = (ev.utmSource || ev.source || 'direct').trim().toLowerCase().slice(0, 48) || 'direct';
    let entry = sourceMap.get(src);
    if (!entry) {
      entry = { source: src, visits: 0, tryFree: 0, previews: 0, signups: 0, exports: 0 };
      sourceMap.set(src, entry);
    }
    if (ev.eventType === 'page_visit') entry.visits += 1;
    else if (ev.eventType === 'try_free_clicked') entry.tryFree += 1;
    else if (ev.eventType === 'preview_created') entry.previews += 1;
    else if (ev.eventType === 'user_signup') entry.signups += 1;
    else if (ev.eventType === 'video_exported') entry.exports += 1;
  }
  const topSources = Array.from(sourceMap.values())
    .sort((a, b) => b.visits + b.previews + b.signups - (a.visits + a.previews + a.signups))
    .slice(0, 8);

  // Top landing paths
  const pathCounts = new Map<string, number>();
  for (const ev of visitEvents) {
    const cleanPath = (ev.path || '/').split('?')[0] || '/';
    pathCounts.set(cleanPath, (pathCounts.get(cleanPath) || 0) + 1);
  }
  const topPaths = Array.from(pathCounts.entries())
    .map(([path, visits]) => ({ path, visits }))
    .sort((a, b) => b.visits - a.visits)
    .slice(0, 6);

  // Registered non-owner users breakdown
  const realUsers = rawUsers.filter((u) => !isOwnerAdminEmail(u.email));
  const exportedActorUids = new Set(
    realEvents
      .filter((e) => e.eventType === 'video_exported' && e.actorUid)
      .map((e) => e.actorUid as string)
  );
  const joinedLast7d = realUsers.filter((u) => u.createdAtMs >= cutoff7d).length;
  const paidOrPro = realUsers.filter(
    (u) =>
      u.planSource === 'paid' ||
      u.planSource === 'founding' ||
      (Boolean(u.planTier) && u.planSource !== 'free')
  ).length;
  const usedAnyCredits = realUsers.filter((u) => (u.creditsUsed || 0) > 0).length;
  const signedUpWithZeroExports = realUsers.filter(
    (u) => (u.creditsUsed || 0) <= 0 && !exportedActorUids.has(u.uid)
  ).length;

  // Exit feedback summary
  const fbItems = feedbackSnap?.items || [];
  const fbLast7d = fbItems.filter((item) => item.createdAtMs >= cutoff7d).length;
  const fbLast24h = fbItems.filter((item) => item.createdAtMs >= cutoff24h).length;
  const nonSignupVisits = Math.max(0, funnelAll.visits - funnelAll.signups);
  const feedbackRateVsNonSignupVisitsPct = pct(fbItems.length, nonSignupVisits);

  const recentComments = fbItems
    .filter((item) => typeof item.otherText === 'string' && item.otherText.trim().length > 0)
    .slice(0, 8)
    .map((item) => ({
      reason: item.reason,
      trigger: item.trigger,
      text: item.otherText!.trim().slice(0, 180),
      ageLabel: formatAgeLabel(item.createdAtMs, nowMs),
    }));

  const summary: OwnerLumiAnalyticsSummary = {
    generatedAtIso: new Date(nowMs).toISOString(),
    snapshotNote: `Based on latest up to 500 activityEvents, 200 users, and 200 exitFeedback entries (owner & QA traffic excluded).`,
    realEventsCount: realEvents.length,
    excludedOwnerOrQaEvents,
    uniqueRealDevicesApprox: uniqueActorKeys.size,
    funnelAll,
    funnelLast7d,
    funnelLast24h,
    stepDropoffsAll,
    biggestDropoff,
    deviceBreakdown: {
      ios: deviceCounts.ios,
      android: deviceCounts.android,
      desktop: deviceCounts.desktop,
      mobilePct,
      standalonePwaVisits,
    },
    topSources,
    topPaths,
    registeredRealUsers: {
      total: realUsers.length,
      joinedLast7d,
      paidOrPro,
      usedAnyCredits,
      signedUpWithZeroExports,
    },
    exitFeedback: {
      totalResponses: fbItems.length,
      last7dResponses: fbLast7d,
      last24hResponses: fbLast24h,
      feedbackRateVsNonSignupVisitsPct,
      countsByReason: feedbackSnap?.countsByReason || {},
      countsByTrigger: feedbackSnap?.countsByTrigger || {},
      freePreviewRatedCount: feedbackSnap?.freePreviewRatedCount || 0,
      freePreviewAvgRating: feedbackSnap?.freePreviewAvgRating ?? null,
      recentComments,
    },
    ...(warnings.length > 0 ? { partialWarnings: warnings } : {}),
  };

  cachedSummary = {
    key: cacheKey,
    expiresAt: nowMs + CACHE_TTL_MS,
    data: summary,
  };

  return summary;
}
