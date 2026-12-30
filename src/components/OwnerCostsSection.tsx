import React, { useMemo } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Clock,
  DollarSign,
  Film,
  Image as ImageIcon,
  Lock,
  ShieldAlert,
  Sparkles,
  User as UserIcon,
  Users,
} from 'lucide-react';
import {
  AI_FEATURE_LABELS,
  AI_FEATURE_ORDER,
  formatHonestCostUsd,
  type AiFeatureType,
} from '../config/aiPricing';
import type { OwnerCostSnapshot } from '../data/aiUsageTracker';
import {
  DAILY_GEMINI_ALERT_THRESHOLDS,
  MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  TRUE_AI_CREDITS_PER_SCENE,
  TRUE_AI_MAX_RETRIES,
  evaluateDailyGeminiSpendAlerts,
  isOwnerOrQaUsageActor,
  type SpendActorClassificationContext,
} from '../../lib/trueAiCostGuard';

interface OwnerCostsSectionProps {
  snapshot: OwnerCostSnapshot | null;
  classificationCtx?: SpendActorClassificationContext;
  loading: boolean;
  errorMsg: string | null;
}

const FEATURE_BAR_COLORS: Record<AiFeatureType, string> = {
  true_animation: 'bg-purple-400',
  image: 'bg-sky-400',
  voiceover: 'bg-emerald-400',
  script: 'bg-amber-400',
  music: 'bg-pink-400',
  captions: 'bg-cyan-400',
  other: 'bg-slate-400',
};

function formatDuration(sec: number): string {
  const safe = Math.max(0, Math.round(sec || 0));
  if (safe < 60) return `${safe}s`;
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
}

function formatRelative(ms: number): string {
  if (!ms) return 'Recently';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return new Date(ms).toLocaleDateString();
}

function formatUserBadge(userId: string, userLabel?: string): string {
  if (userLabel && userLabel.trim()) return userLabel.trim();
  if (userId === 'owner') return 'Owner';
  if (userId === 'guest') return 'Guest / Unverified';
  return `${userId.slice(0, 8)}…`;
}

interface ActorSpendTotals {
  todayCost: number;
  last7DaysCost: number;
  monthCost: number;
  totalTrackedCost: number;
  todayTrueAiCost: number;
  totalCalls: number;
  exportedVideosCount: number;
  todayEstimated: boolean;
  last7DaysEstimated: boolean;
  monthEstimated: boolean;
  todayTrueAiEstimated: boolean;
}

function emptyActorTotals(): ActorSpendTotals {
  return {
    todayCost: 0,
    last7DaysCost: 0,
    monthCost: 0,
    totalTrackedCost: 0,
    todayTrueAiCost: 0,
    totalCalls: 0,
    exportedVideosCount: 0,
    todayEstimated: false,
    last7DaysEstimated: false,
    monthEstimated: false,
    todayTrueAiEstimated: false,
  };
}

export const OwnerCostsSection: React.FC<OwnerCostsSectionProps> = ({
  snapshot,
  classificationCtx,
  loading,
  errorMsg,
}) => {
  const analytics = useMemo(() => {
    const events = snapshot?.usageEvents || [];
    const exports = snapshot?.exportedVideos || [];

    const now = new Date();
    const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const last7DaysMs = Date.now() - 7 * 24 * 60 * 60 * 1000;
    const startOfMonthMs = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    let todayCost = 0;
    let last7DaysCost = 0;
    let monthCost = 0;
    let todayEstimated = false;
    let last7DaysEstimated = false;
    let monthEstimated = false;
    let estimatedEventsCount = 0;

    const ownerQa = emptyActorTotals();
    const realUsers = emptyActorTotals();

    const byFeature: Record<AiFeatureType, number> = {
      script: 0,
      image: 0,
      true_animation: 0,
      voiceover: 0,
      music: 0,
      captions: 0,
      other: 0,
    };

    const featureEstimated: Record<AiFeatureType, boolean> = {
      script: false,
      image: false,
      true_animation: false,
      voiceover: false,
      music: false,
      captions: false,
      other: false,
    };

    const callsByFeature: Record<AiFeatureType, number> = {
      script: 0,
      image: 0,
      true_animation: 0,
      voiceover: 0,
      music: 0,
      captions: 0,
      other: 0,
    };

    for (const ev of events) {
      const cost = Number(ev.estimatedCostUsd || 0);
      const isEst = Boolean(ev.estimated);
      if (isEst) {
        estimatedEventsCount += 1;
        if (cost > 0) featureEstimated[ev.featureType] = true;
      }
      byFeature[ev.featureType] = (byFeature[ev.featureType] || 0) + cost;
      callsByFeature[ev.featureType] = (callsByFeature[ev.featureType] || 0) + 1;

      const isOwnerQa = isOwnerOrQaUsageActor({
        userId: ev.userId,
        userLabel: ev.userLabel,
        projectId: ev.projectId,
        automationSource: ev.automationSource,
        actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...classificationCtx,
      });
      const bucket = isOwnerQa ? ownerQa : realUsers;
      bucket.totalCalls += 1;
      bucket.totalTrackedCost += cost;

      if (ev.createdAtMs >= startOfTodayMs) {
        todayCost += cost;
        bucket.todayCost += cost;
        if (isEst && cost > 0) {
          todayEstimated = true;
          bucket.todayEstimated = true;
        }
        if (ev.featureType === 'true_animation') {
          bucket.todayTrueAiCost += cost;
          if (isEst && cost > 0) bucket.todayTrueAiEstimated = true;
        }
      }
      if (ev.createdAtMs >= last7DaysMs) {
        last7DaysCost += cost;
        bucket.last7DaysCost += cost;
        if (isEst && cost > 0) {
          last7DaysEstimated = true;
          bucket.last7DaysEstimated = true;
        }
      }
      if (ev.createdAtMs >= startOfMonthMs) {
        monthCost += cost;
        bucket.monthCost += cost;
        if (isEst && cost > 0) {
          monthEstimated = true;
          bucket.monthEstimated = true;
        }
      }
    }

    for (const exp of exports) {
      const isOwnerQa = isOwnerOrQaUsageActor({
        userId: exp.userId,
        userLabel: exp.userLabel,
        projectId: exp.projectId,
        source: exp.source,
        automationSource: exp.automationSource,
        actorCategory: exp.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...classificationCtx,
      });
      if (isOwnerQa) {
        ownerQa.exportedVideosCount += 1;
      } else {
        realUsers.exportedVideosCount += 1;
      }
    }

    // Reconcile today's numbers with server dailySpendSummary so server-side caps are authoritative
    const summary = snapshot?.dailySpendSummary;
    if (summary) {
      ownerQa.todayCost = Math.max(ownerQa.todayCost, Number(summary.ownerQaTotalDailyUsd || 0));
      ownerQa.todayTrueAiCost = Math.max(
        ownerQa.todayTrueAiCost,
        Number(summary.ownerQaTrueAiDailyUsd || 0)
      );
      realUsers.todayCost = Math.max(
        realUsers.todayCost,
        Number(summary.realUsersTotalDailyUsd || 0)
      );
      realUsers.todayTrueAiCost = Math.max(
        realUsers.todayTrueAiCost,
        Number(summary.realUsersTrueAiDailyUsd || 0)
      );
      todayCost = Math.max(
        ownerQa.todayCost + realUsers.todayCost,
        Number(summary.totalDailyUsd || 0)
      );
      if (summary.hasEstimatedOwnerQaDaily) ownerQa.todayEstimated = true;
      if (summary.hasEstimatedOwnerQaTrueAiDaily) ownerQa.todayTrueAiEstimated = true;
      if (summary.hasEstimatedRealUsersDaily) realUsers.todayEstimated = true;
      if (summary.hasEstimatedTotalDaily) todayEstimated = true;
    }

    const totalAllFeatureCost = Object.values(byFeature).reduce((s, n) => s + n, 0);
    const totalAllFeatureEstimated = Object.values(featureEstimated).some(Boolean);
    const maxFeatureCost = Math.max(0.0001, ...Object.values(byFeature));

    const trueAnimVideos = exports.filter((v) => v.videoType === 'true_animation');
    const imageSceneVideos = exports.filter((v) => v.videoType === 'image_scenes');

    const avgTrueAnimCost =
      trueAnimVideos.length > 0
        ? trueAnimVideos.reduce((s, v) => s + Number(v.totalCostUsd || 0), 0) /
          trueAnimVideos.length
        : 0;
    const avgTrueAnimEstimated = trueAnimVideos.some((v) => v.hasEstimated);

    const avgImageSceneCost =
      imageSceneVideos.length > 0
        ? imageSceneVideos.reduce((s, v) => s + Number(v.totalCostUsd || 0), 0) /
          imageSceneVideos.length
        : 0;
    const avgImageSceneEstimated = imageSceneVideos.some((v) => v.hasEstimated);

    const avgExportedCost =
      exports.length > 0
        ? exports.reduce((s, v) => s + Number(v.totalCostUsd || 0), 0) / exports.length
        : 0;
    const avgExportedEstimated = exports.some((v) => v.hasEstimated);

    const ownerQaCapUsd = summary?.ownerQaTrueAiCapUsd || MAX_DAILY_OWNER_QA_TRUE_AI_USD;
    const dailyAlerts = evaluateDailyGeminiSpendAlerts({
      totalDailyUsd: todayCost,
      ownerQaTrueAiDailyUsd: ownerQa.todayTrueAiCost,
      ownerQaTotalDailyUsd: ownerQa.todayCost,
      realUsersTotalDailyUsd: realUsers.todayCost,
    });

    return {
      todayCost,
      last7DaysCost,
      monthCost,
      todayEstimated,
      last7DaysEstimated,
      monthEstimated,
      ownerQa,
      realUsers,
      ownerQaCapUsd,
      dailyAlerts,
      estimatedEventsCount,
      totalEvents: events.length,
      byFeature,
      featureEstimated,
      callsByFeature,
      totalAllFeatureCost,
      totalAllFeatureEstimated,
      maxFeatureCost,
      exports,
      trueAnimCount: trueAnimVideos.length,
      imageSceneCount: imageSceneVideos.length,
      avgTrueAnimCost,
      avgTrueAnimEstimated,
      avgImageSceneCost,
      avgImageSceneEstimated,
      avgExportedCost,
      avgExportedEstimated,
    };
  }, [snapshot, classificationCtx]);

  const ownerQaCapPct = Math.min(
    100,
    Math.round((analytics.ownerQa.todayTrueAiCost / Math.max(0.01, analytics.ownerQaCapUsd)) * 100)
  );
  const ownerQaCapBlocked = analytics.dailyAlerts.ownerQaCapReached;
  const dailyThresholdPct = Math.min(
    100,
    Math.round((analytics.todayCost / DAILY_GEMINI_ALERT_THRESHOLDS.criticalUsd) * 100)
  );

  return (
    <section
      id="owner-costs-section"
      className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
            <DollarSign className="w-4.5 h-4.5 text-amber-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-white">Costs — Gemini API Spend</h3>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                OWNER ONLY
              </span>
              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                Veo Retries: {TRUE_AI_MAX_RETRIES} (Single Attempt)
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Per-video Gemini/API breakdown (Images + TTS + Veo = total) split into Owner / QA /
              Cron vs. verified Real Users. <span className="font-mono text-slate-300">$X.XX</span>{' '}
              = verified <span className="font-mono text-slate-300">usageMetadata</span> ·{' '}
              <span className="font-mono text-amber-300">$X.XX est.</span> = calculated unit-cost
              fallback.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-400">
          {analytics.estimatedEventsCount > 0 && (
            <span
              className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/30 text-amber-300 font-semibold flex items-center gap-1"
              title="Some Gemini endpoints did not return usageMetadata and used calculated unit-cost estimates"
            >
              <AlertTriangle className="w-3 h-3" />
              {analytics.estimatedEventsCount} est. call
              {analytics.estimatedEventsCount === 1 ? '' : 's'}
            </span>
          )}
          <span className="font-mono text-slate-500">
            {analytics.totalEvents} tracked call{analytics.totalEvents === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          Could not load Gemini cost records: {errorMsg}
        </div>
      )}

      {/* Tiered Daily Gemini Spend Threshold Tracker ($5 / $7 Owner-QA-Cron Veo Cap / $10) */}
      <div
        data-testid="owner-daily-spend-threshold-tracker"
        className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-2.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert
              className={`w-4 h-4 ${
                analytics.dailyAlerts.criticalReached
                  ? 'text-red-400'
                  : analytics.dailyAlerts.ownerQaCapReached
                    ? 'text-orange-400'
                    : analytics.dailyAlerts.warningReached
                      ? 'text-amber-400'
                      : 'text-emerald-400'
              }`}
            />
            <span className="text-xs font-black text-white">
              Daily Gemini Spend Alerts ($5 Combined / $7 Owner-QA-Cron Veo Cap / $10 Combined)
            </span>
          </div>
          <span className="font-mono text-xs font-black text-amber-300 tabular-nums">
            Today: {formatHonestCostUsd(analytics.todayCost, analytics.todayEstimated)} / $10.00
          </span>
        </div>

        <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
          <div
            className={`h-full rounded-full transition-all ${
              analytics.dailyAlerts.criticalReached
                ? 'bg-red-500'
                : analytics.dailyAlerts.ownerQaCapReached
                  ? 'bg-orange-400'
                  : analytics.dailyAlerts.warningReached
                    ? 'bg-amber-400'
                    : 'bg-emerald-400'
            }`}
            style={{ width: `${analytics.todayCost > 0 ? Math.max(3, dailyThresholdPct) : 0}%` }}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
          <div
            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1 ${
              analytics.dailyAlerts.warningReached
                ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-400'
            }`}
          >
            <span className="font-bold">$5.00 Warning (Combined)</span>
            <span className="font-mono font-black text-[10px]">
              {analytics.dailyAlerts.warningReached ? 'TRIGGERED' : 'CLEAR'}
            </span>
          </div>

          <div
            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1 ${
              analytics.dailyAlerts.ownerQaCapReached
                ? 'bg-orange-500/15 border-orange-500/55 text-orange-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-400'
            }`}
            title="Triggers ONLY when Owner + QA + Cron True AI (Veo) spend reaches >= $7.00"
          >
            <span className="font-bold">$7.00 Owner/QA/Cron Veo Cap</span>
            <span className="font-mono font-black text-[10px]">
              {analytics.dailyAlerts.ownerQaCapReached ? 'CAP REACHED' : 'UNDER CAP'}
            </span>
          </div>

          <div
            className={`px-2.5 py-1.5 rounded-lg border flex items-center justify-between gap-1 ${
              analytics.dailyAlerts.criticalReached
                ? 'bg-red-500/20 border-red-500/60 text-red-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-400'
            }`}
          >
            <span className="font-bold">$10.00 Critical (Combined)</span>
            <span className="font-mono font-black text-[10px]">
              {analytics.dailyAlerts.criticalReached ? 'CRITICAL' : 'CLEAR'}
            </span>
          </div>
        </div>
      </div>

      {/* Owner / QA / Cron Spend vs. Real Users Spend Split */}
      <div
        data-testid="owner-costs-actor-split"
        className="grid grid-cols-1 lg:grid-cols-2 gap-3"
      >
        {/* Owner / QA / Cron Spend Column */}
        <div
          data-testid="owner-qa-spend-card"
          className="bg-slate-950/85 border border-amber-500/35 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <UserIcon className="w-4 h-4 text-amber-400" />
              <h4 className="text-xs font-black uppercase tracking-wider text-amber-200">
                Owner / QA / Cron Spend
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              {analytics.ownerQa.totalCalls} calls · {analytics.ownerQa.exportedVideosCount} exports
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">Today</div>
              <div className="text-sm font-black text-amber-300 tabular-nums">
                {formatHonestCostUsd(analytics.ownerQa.todayCost, analytics.ownerQa.todayEstimated)}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">Last 7 Days</div>
              <div className="text-sm font-black text-white tabular-nums">
                {formatHonestCostUsd(
                  analytics.ownerQa.last7DaysCost,
                  analytics.ownerQa.last7DaysEstimated
                )}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">This Month</div>
              <div className="text-sm font-black text-emerald-300 tabular-nums">
                {formatHonestCostUsd(analytics.ownerQa.monthCost, analytics.ownerQa.monthEstimated)}
              </div>
            </div>
          </div>

          {/* Hard $7.00/day Owner/QA/Cron True AI Cap Progress */}
          <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
            <div className="flex items-center justify-between text-[11px] gap-2">
              <span className="font-semibold text-slate-300">
                Owner / QA / Cron True AI (Veo) Cap Today
              </span>
              <span
                className={`font-mono font-black tabular-nums ${
                  ownerQaCapBlocked ? 'text-red-300' : 'text-amber-300'
                }`}
              >
                {formatHonestCostUsd(
                  analytics.ownerQa.todayTrueAiCost,
                  analytics.ownerQa.todayTrueAiEstimated
                )}{' '}
                / ${analytics.ownerQaCapUsd.toFixed(2)}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
              <div
                className={`h-full rounded-full transition-all ${
                  ownerQaCapBlocked
                    ? 'bg-red-500'
                    : ownerQaCapPct >= 70
                      ? 'bg-orange-400'
                      : 'bg-purple-400'
                }`}
                style={{
                  width: `${analytics.ownerQa.todayTrueAiCost > 0 ? Math.max(4, ownerQaCapPct) : 0}%`,
                }}
              />
            </div>
            <div className="text-[10px] text-slate-400 flex items-center justify-between gap-2">
              <span>Owner accounts, QA/test runs, guest/unverified &amp; Cron/Autopilot</span>
              <span
                className={`font-mono font-bold ${
                  ownerQaCapBlocked ? 'text-red-300' : 'text-emerald-300'
                }`}
              >
                {ownerQaCapBlocked ? 'HARD-BLOCKED' : 'CAP GUARD ON'}
              </span>
            </div>
          </div>
        </div>

        {/* Real Users Spend Column */}
        <div
          data-testid="real-users-spend-card"
          className="bg-slate-950/85 border border-emerald-500/35 rounded-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-emerald-400" />
              <h4 className="text-xs font-black uppercase tracking-wider text-emerald-200">
                Real Users Spend
              </h4>
            </div>
            <span className="text-[10px] font-mono text-slate-400">
              {analytics.realUsers.totalCalls} calls · {analytics.realUsers.exportedVideosCount}{' '}
              exports
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">Today</div>
              <div className="text-sm font-black text-emerald-300 tabular-nums">
                {formatHonestCostUsd(
                  analytics.realUsers.todayCost,
                  analytics.realUsers.todayEstimated
                )}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">Last 7 Days</div>
              <div className="text-sm font-black text-white tabular-nums">
                {formatHonestCostUsd(
                  analytics.realUsers.last7DaysCost,
                  analytics.realUsers.last7DaysEstimated
                )}
              </div>
            </div>
            <div className="bg-slate-900/80 border border-slate-800 rounded-lg p-2.5">
              <div className="text-[10px] text-slate-400 font-semibold">This Month</div>
              <div className="text-sm font-black text-emerald-300 tabular-nums">
                {formatHonestCostUsd(
                  analytics.realUsers.monthCost,
                  analytics.realUsers.monthEstimated
                )}
              </div>
            </div>
          </div>

          <div className="pt-1 border-t border-slate-800/80 flex items-start justify-between gap-2 text-[11px]">
            <div className="flex items-start gap-1.5 text-slate-300">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold text-emerald-200">
                  Verified Non-Owner Accounts Only (0 Free True AI Renders)
                </div>
                <div className="text-[10px] text-slate-400">
                  Requires verified Single True AI Video Pass ($9.99) or paid subscription with ≥
                  {TRUE_AI_CREDITS_PER_SCENE} paid credits/scene.
                </div>
              </div>
            </div>
            <span className="font-mono font-bold text-emerald-300 shrink-0 tabular-nums">
              Veo today:{' '}
              {formatHonestCostUsd(
                analytics.realUsers.todayTrueAiCost,
                analytics.realUsers.todayTrueAiEstimated
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Combined Period Totals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">Combined Today</div>
          <div className="text-lg font-black text-amber-300 tabular-nums">
            {formatHonestCostUsd(analytics.todayCost, analytics.todayEstimated)}
          </div>
          <div className="text-[10px] text-slate-500">
            Owner/QA/Cron{' '}
            {formatHonestCostUsd(analytics.ownerQa.todayCost, analytics.ownerQa.todayEstimated)} +
            Real Users{' '}
            {formatHonestCostUsd(analytics.realUsers.todayCost, analytics.realUsers.todayEstimated)}
          </div>
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">Combined Last 7 Days</div>
          <div className="text-lg font-black text-white tabular-nums">
            {formatHonestCostUsd(analytics.last7DaysCost, analytics.last7DaysEstimated)}
          </div>
          <div className="text-[10px] text-slate-500">
            Owner/QA/Cron{' '}
            {formatHonestCostUsd(
              analytics.ownerQa.last7DaysCost,
              analytics.ownerQa.last7DaysEstimated
            )}{' '}
            + Real Users{' '}
            {formatHonestCostUsd(
              analytics.realUsers.last7DaysCost,
              analytics.realUsers.last7DaysEstimated
            )}
          </div>
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="text-[11px] font-semibold text-slate-400">Combined This Month</div>
          <div className="text-lg font-black text-emerald-300 tabular-nums">
            {formatHonestCostUsd(analytics.monthCost, analytics.monthEstimated)}
          </div>
          <div className="text-[10px] text-slate-500">
            Owner/QA/Cron{' '}
            {formatHonestCostUsd(analytics.ownerQa.monthCost, analytics.ownerQa.monthEstimated)} +
            Real Users{' '}
            {formatHonestCostUsd(analytics.realUsers.monthCost, analytics.realUsers.monthEstimated)}
          </div>
        </div>
      </div>

      {/* Per-Video Averages */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-purple-500/10 border border-purple-500/30 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-purple-200">
            <span>Avg True-Animation Video</span>
            <Sparkles className="w-3.5 h-3.5 text-purple-300" />
          </div>
          <div className="text-lg font-black text-white tabular-nums">
            {analytics.trueAnimCount > 0
              ? formatHonestCostUsd(analytics.avgTrueAnimCost, analytics.avgTrueAnimEstimated)
              : '—'}
          </div>
          <div className="text-[10px] text-purple-200/75">
            {analytics.trueAnimCount} exported video{analytics.trueAnimCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-sky-500/10 border border-sky-500/30 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-sky-200">
            <span>Avg Image-Scene Video</span>
            <ImageIcon className="w-3.5 h-3.5 text-sky-300" />
          </div>
          <div className="text-lg font-black text-white tabular-nums">
            {analytics.imageSceneCount > 0
              ? formatHonestCostUsd(analytics.avgImageSceneCost, analytics.avgImageSceneEstimated)
              : '—'}
          </div>
          <div className="text-[10px] text-sky-200/75">
            {analytics.imageSceneCount} exported video{analytics.imageSceneCount === 1 ? '' : 's'}
          </div>
        </div>

        <div className="bg-slate-950/80 border border-slate-800 rounded-xl p-3.5 space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold text-slate-300">
            <span>Avg Cost / Exported Video</span>
            <Film className="w-3.5 h-3.5 text-amber-400" />
          </div>
          <div className="text-lg font-black text-white tabular-nums">
            {analytics.exports.length > 0
              ? formatHonestCostUsd(analytics.avgExportedCost, analytics.avgExportedEstimated)
              : '—'}
          </div>
          <div className="text-[10px] text-slate-500">
            {analytics.exports.length} exported video{analytics.exports.length === 1 ? '' : 's'}{' '}
            total
          </div>
        </div>
      </div>

      {/* Breakdown by Feature Type */}
      <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-amber-400" />
            Cost by Feature Type
          </h4>
          <span className="text-[11px] font-mono text-slate-400">
            Total tracked:{' '}
            {formatHonestCostUsd(analytics.totalAllFeatureCost, analytics.totalAllFeatureEstimated)}
          </span>
        </div>

        <div className="space-y-2.5">
          {AI_FEATURE_ORDER.map((feat) => {
            const cost = analytics.byFeature[feat] || 0;
            const calls = analytics.callsByFeature[feat] || 0;
            const isFeatEstimated = Boolean(analytics.featureEstimated[feat]);
            const pct =
              analytics.totalAllFeatureCost > 0
                ? Math.round((cost / analytics.maxFeatureCost) * 100)
                : 0;
            return (
              <div key={feat} className="space-y-1">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-semibold text-slate-200 flex items-center gap-2">
                    <span>{AI_FEATURE_LABELS[feat]}</span>
                    <span className="text-[10px] font-mono text-slate-500">
                      {calls} call{calls === 1 ? '' : 's'}
                    </span>
                  </span>
                  <span className="font-mono font-bold text-amber-300 tabular-nums">
                    {formatHonestCostUsd(cost, isFeatEstimated)}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                  <div
                    className={`h-full ${FEATURE_BAR_COLORS[feat]} rounded-full transition-all`}
                    style={{ width: `${cost > 0 ? Math.max(4, pct) : 0}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* All Historical & Completed Exports Per-Video Cost Breakdown Table (No Row Cap) */}
      <div
        data-testid="owner-exported-videos-cost-table"
        className="bg-slate-950/60 border border-slate-800 rounded-xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-purple-400" />
            Per-Video Gemini / API Cost Breakdown ({analytics.exports.length})
          </h4>
          <div className="flex items-center gap-2 text-[10px] font-mono">
            <span className="text-slate-400">
              Showing all {analytics.exports.length} of {analytics.exports.length} exports
            </span>
            {loading && <span className="text-slate-500">Syncing…</span>}
          </div>
        </div>

        {analytics.exports.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            No exported video cost records yet. As soon as a Studio MP4 export or Autopilot run
            completes, its per-video breakdown (Images + TTS + Veo = total) will appear here.
          </p>
        ) : (
          <div className="overflow-x-auto max-h-[640px] overflow-y-auto pr-1">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 bg-slate-950 z-10">
                <tr className="border-b border-slate-800 text-[10px] uppercase font-mono text-slate-400">
                  <th className="py-2 pr-3">Video</th>
                  <th className="py-2 pr-3">Type</th>
                  <th className="py-2 pr-3">Bucket</th>
                  <th className="py-2 pr-3">Cost Breakdown (Img + TTS + Veo)</th>
                  <th className="py-2 pr-3">Duration</th>
                  <th className="py-2 pr-3">When</th>
                  <th className="py-2 text-right">Total Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {analytics.exports.map((video) => {
                  const isTrueAnim = video.videoType === 'true_animation';
                  const isOwnerQa = isOwnerOrQaUsageActor({
                    userId: video.userId,
                    userLabel: video.userLabel,
                    projectId: video.projectId,
                    source: video.source,
                    automationSource: video.automationSource,
                    actorCategory: video.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
                    ...classificationCtx,
                  });
                  const imgCost = Number(video.imageCostUsd || 0);
                  const ttsCost = Number(video.voiceoverCostUsd || 0);
                  const veoCost = Number(video.videoCostUsd || 0);
                  const otherExtra =
                    Number(video.scriptCostUsd || 0) +
                    Number(video.musicCostUsd || 0) +
                    Number(video.captionsCostUsd || 0) +
                    Number(video.otherCostUsd || 0);
                  const computedTotal =
                    Number(video.totalCostUsd || 0) > 0
                      ? Number(video.totalCostUsd)
                      : imgCost + ttsCost + veoCost + otherExtra;
                  const rowIsEstimated =
                    video.hasEstimated || !video.hasVerifiedUsageMetadata || video.eventCount === 0;
                  const imgEst = video.imageEstimated ?? rowIsEstimated;
                  const ttsEst = video.voiceoverEstimated ?? rowIsEstimated;
                  const veoEst = video.videoEstimated ?? rowIsEstimated;
                  const otherEst = video.otherEstimated ?? rowIsEstimated;

                  return (
                    <tr key={video.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 max-w-[220px]">
                        <div className="font-bold text-white truncate">{video.title}</div>
                        <div className="text-[10px] text-slate-500 font-mono truncate flex items-center gap-1.5">
                          <span>
                            {video.eventCount} call{video.eventCount === 1 ? '' : 's'}
                            {video.source === 'autopilot' ? ' • Autopilot' : ' • Studio Export'}
                          </span>
                          <span
                            className={`px-1 py-0.2 rounded border text-[9px] font-bold ${
                              rowIsEstimated
                                ? 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                            }`}
                          >
                            {rowIsEstimated ? 'est.' : 'usageMetadata'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                            isTrueAnim
                              ? 'bg-purple-500/15 text-purple-300 border-purple-500/40'
                              : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                          }`}
                        >
                          {isTrueAnim ? 'True AI (Veo)' : 'Image Scenes'}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <div className="flex flex-col gap-0.5">
                          <span
                            className={`inline-flex w-fit px-1.5 py-0.5 rounded border text-[10px] font-mono font-bold ${
                              isOwnerQa
                                ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                            }`}
                          >
                            {isOwnerQa ? 'Owner / QA / Cron' : 'Real User'}
                          </span>
                          <span className="text-[10px] text-slate-400 truncate max-w-[130px]">
                            {formatUserBadge(video.userId, video.userLabel)}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                        <span className="text-sky-300">
                          Img {formatHonestCostUsd(imgCost, imgEst)}
                        </span>
                        <span className="text-slate-600 mx-1">+</span>
                        <span className="text-emerald-300">
                          TTS {formatHonestCostUsd(ttsCost, ttsEst)}
                        </span>
                        <span className="text-slate-600 mx-1">+</span>
                        <span className="text-purple-300">
                          Veo {formatHonestCostUsd(veoCost, veoEst)}
                        </span>
                        {otherExtra > 0.00001 && (
                          <>
                            <span className="text-slate-600 mx-1">+</span>
                            <span className="text-amber-300/90">
                              Other {formatHonestCostUsd(otherExtra, otherEst)}
                            </span>
                          </>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3 h-3 text-slate-500" />
                          {formatDuration(video.durationSec)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">
                        {formatRelative(video.createdAtMs)}
                      </td>
                      <td className="py-2.5 text-right font-mono font-black text-amber-300 tabular-nums whitespace-nowrap">
                        {formatHonestCostUsd(computedTotal, rowIsEstimated)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pricing TODO Disclaimer */}
      <p className="text-[11px] text-slate-500 leading-relaxed">
        Tip: Model rates for <span className="font-mono text-slate-400">gemini-helium</span>,{' '}
        <span className="font-mono text-slate-400">gemini-3.1-flash-lite-image</span>,{' '}
        <span className="font-mono text-slate-400">gemini-omni-1.2-flash</span>, and{' '}
        <span className="font-mono text-slate-400">gemini-3.8-flash-lite-tts</span> are marked{' '}
        <span className="font-mono text-amber-400">TODO</span> in{' '}
        <span className="font-mono text-slate-300">src/config/aiPricing.ts</span> so you can swap
        in exact SKU rates from your Google billing invoice at any time.
      </p>
    </section>
  );
};
