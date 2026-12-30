import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronRight,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  Gift,
  Globe,
  HardDrive,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  buildOwnerExclusionSets,
  deleteOwnerActivityEvent,
  fetchOwnerActivitySnapshot,
  isOwnerActivityEvent,
  isQaActivityEvent,
  isOwnerAdminEmail,
  type ActivityEventDoc,
  type ActivityEventType,
  type OwnerActivitySnapshot,
} from '../data/activityTracker';
import {
  listChannelRuns,
  listUserChannels,
  PLAN_CATALOG,
  type AutopilotRunDoc,
} from '../data/autopilotFirestore';
import {
  fetchOwnerCostSnapshot,
  type OwnerCostSnapshot,
} from '../data/aiUsageTracker';
import { OwnerCostsSection } from './OwnerCostsSection';
import { formatHonestCostUsd } from '../config/aiPricing';
import {
  evaluateDailyGeminiSpendAlerts,
  isOwnerOrQaUsageActor,
  MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  type SpendActorClassificationContext,
} from '../../lib/trueAiCostGuard';
import {
  fetchGrowthMetrics,
  grantCreatorPromoCredits,
  type GrowthMetrics,
} from '../data/growthClient';
import {
  computeExitFeedbackCounts,
  deleteOwnerExitFeedback,
  fetchOwnerExitFeedbackSnapshot,
  type ExitFeedbackSnapshot,
} from '../data/exitFeedback';
import { OwnerExitFeedbackSection } from './OwnerExitFeedbackSection';
import {
  fetchOwnerPurchaseFunnel,
  fetchOwnerRevenue,
  type OwnerPurchaseFunnelSummary,
  type OwnerRevenueSummary,
} from '../data/purchaseFunnelClient';
import { OwnerRevenueSection } from './OwnerRevenueSection';
import type { AutopilotRunLogRecord } from './AutopilotDailyControlCenter';
import {
  buildDownloadMp4ProxyUrl,
  checkMediaBatch,
  downloadMediaFile,
  formatBytesCompact,
  type MediaAvailabilityResult,
  MISSING_VIDEO_ERROR_MESSAGE,
  sanitizeMediaFilename,
} from '../utils/downloadMedia';
import { loadAllDraftsAsync } from '../data/draftsStorage';
import type { DraftProject } from '../types/renderManifest';
import {
  getLaneDisplayLabel,
  mergeAutopilotAndApexVideos,
  type UnifiedAutopilotVideoRecord,
} from '../utils/apexRunCatalog';

interface OwnerActivityDashboardProps {
  user: User | null;
  ownerUnlimited?: boolean;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

type FeedFilter = 'all' | 'visits' | 'signups' | 'free_video' | 'installs' | 'exports' | 'purchases';

const SHARE_LINKS = [
  { label: 'Universal Link (TikTok & Bio)', url: 'https://tryloopreel.com' },
  {
    label: 'iOS Direct Install Link',
    url: 'https://tryloopreel.com/?install=ios',
  },
  {
    label: 'Android Direct Install Link',
    url: 'https://tryloopreel.com/?install=android',
  },
];

const EVENT_META: Record<ActivityEventType, { label: string; colorClass: string }> = {
  page_visit: {
    label: 'App Visit',
    colorClass: 'bg-slate-800 text-slate-200 border-slate-700',
  },
  try_free_clicked: {
    label: 'TryFreeClick',
    colorClass: 'bg-teal-500/15 text-teal-300 border-teal-500/40',
  },
  preview_created: {
    label: 'PreviewCreated',
    colorClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40',
  },
  transform_upload: {
    label: 'TransformUpload',
    colorClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
  },
  transform_generate: {
    label: 'TransformGenerate',
    colorClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40',
  },
  user_signup: {
    label: 'SignUp',
    colorClass: 'bg-sky-500/20 text-sky-200 border-sky-400/50',
  },
  free_video_started: {
    label: 'Free Video Started',
    colorClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50',
  },
  video_exported: {
    label: 'MP4 Exported',
    colorClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
  },
  purchase_completed: {
    label: 'Purchase',
    colorClass: 'bg-amber-500/20 text-amber-200 border-amber-400/50',
  },
  install_click_android: {
    label: 'Android Install Tap',
    colorClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
  },
  install_click_ios: {
    label: 'iOS Install Tap',
    colorClass: 'bg-sky-500/15 text-sky-300 border-sky-400/40',
  },
  app_installed: {
    label: 'App Installed',
    colorClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
  },
};

function formatRelativeTime(ms: number): string {
  if (!ms) return 'Just now';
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

function formatFullDateTime(ms: number): string {
  if (!ms) return 'Recently';
  try {
    return new Date(ms).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Recently';
  }
}

function formatSourceLabel(source: string): string {
  const map: Record<string, string> = {
    tiktok: 'TikTok',
    instagram: 'Instagram',
    youtube: 'YouTube',
    bitly: 'Bitly Link',
    facebook: 'Facebook',
    x_twitter: 'X / Twitter',
    google: 'Google',
    ios_install_link: 'iOS Install Link',
    android_install_link: 'Android Install Link',
    installed_app: 'Installed App',
    studio_preview: 'Studio Preview',
    direct: 'Direct / Bio Link',
  };
  return map[source] || source;
}

function formatUtmSummary(ev: ActivityEventDoc): string {
  const parts: string[] = [];
  if (ev.utmSource) parts.push(`src:${ev.utmSource}`);
  if (ev.utmMedium) parts.push(`med:${ev.utmMedium}`);
  if (ev.utmCampaign) parts.push(`camp:${ev.utmCampaign}`);
  return parts.join(' / ');
}

export function formatOwnerCreditBalance(u: { monthlyCredits: number; creditsUsed: number }, bonusCredits = 0): string {
  const remaining = Math.max(0, (u.monthlyCredits || 0) + (bonusCredits || 0) - (u.creditsUsed || 0));
  return `${remaining} cr left (${u.creditsUsed || 0} used)`;
}
function calcPct(numerator: number, denominator: number): string {
  if (!denominator || denominator <= 0) return '0%';
  const raw = (numerator / denominator) * 100;
  if (raw > 0 && raw < 1) return '<1%';
  return `${Math.round(raw)}%`;
}

export const OwnerActivityDashboard: React.FC<OwnerActivityDashboardProps> = ({
  user,
  ownerUnlimited = false,
  onShowToast,
}) => {
  const [snapshot, setSnapshot] = useState<OwnerActivitySnapshot | null>(null);
  const [costSnapshot, setCostSnapshot] = useState<OwnerCostSnapshot | null>(null);
  const [costErrorMsg, setCostErrorMsg] = useState<string | null>(null);
  const [exitFeedbackSnapshot, setExitFeedbackSnapshot] = useState<ExitFeedbackSnapshot | null>(
    null
  );
  const [exitFeedbackErrorMsg, setExitFeedbackErrorMsg] = useState<string | null>(null);
  const [showExitFeedbackDrawer, setShowExitFeedbackDrawer] = useState(false);
  const [exitFeedbackLoading, setExitFeedbackLoading] = useState(false);
  const [purchaseFunnelSummary, setPurchaseFunnelSummary] =
    useState<OwnerPurchaseFunnelSummary | null>(null);
  const [purchaseFunnelErrorMsg, setPurchaseFunnelErrorMsg] = useState<string | null>(null);
  const [revenueSummary, setRevenueSummary] = useState<OwnerRevenueSummary | null>(null);
  const [revenueErrorMsg, setRevenueErrorMsg] = useState<string | null>(null);
  const [autopilotWarnings, setAutopilotWarnings] = useState<
    Array<{
      idempotencyKey: string;
      storyTitle: string;
      postDate: string;
      errorMessage?: string;
      updatedAtIso?: string;
    }>
  >([]);
  const [dailyAutopilotRuns, setDailyAutopilotRuns] = useState<AutopilotRunLogRecord[]>([]);
  const [testingCronDryRun, setTestingCronDryRun] = useState(false);
  const [cronDryRunOutcome, setCronDryRunOutcome] = useState<{
    httpStatus: number;
    schedulerHttpStatus: number;
    schedulerStatusLabel: string;
    schedulerAuthPassed: boolean;
    cronSecretConfigured: boolean;
    dryRun: boolean;
    paidApiCalls: number;
    laneCode?: string;
    laneName?: string;
    resolvedLane?: string;
    approvalPolicy?: string;
    autoPostBlocked?: boolean;
    laneAPlan?: {
      weekday?: string;
      mode?: string;
      targetCostUsd?: number;
      trueAiClips?: number;
    } | null;
    spendCap?: {
      allowed?: boolean;
      spentTodayUsd?: number;
      projectedRunUsd?: number;
      capUsd?: number;
    } | null;
    topicTitle?: string;
    error?: string;
    checkedAtIso: string;
  } | null>(null);
  const [ownerChannelRuns, setOwnerChannelRuns] = useState<
    Array<AutopilotRunDoc & { channelName?: string }>
  >([]);
  const [localDrafts, setLocalDrafts] = useState<DraftProject[]>([]);
  const [dailyPausedReason, setDailyPausedReason] = useState<string>('');
  const [storageStatus, setStorageStatus] = useState<{
    storageMode: 'storage_bucket' | 'local_renders_public_fallback';
    storageProvider?: 's3_r2' | 'gcs' | 'temporary_fallback';
    storageBadgeText?: 'Permanent Cloud Storage Active' | 'Temporary Fallback (60m)';
    permanentConfigured?: boolean;
    permanentVerified?: boolean;
    ttlMinutes?: number | null;
    missingEnvNames?: string[];
    presentEnvNames?: string[];
    verificationDetail?: string;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Default ON so the owner always sees real customers first
  const [excludeOwner, setExcludeOwner] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [showUsersModal, setShowUsersModal] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [runMediaMap, setRunMediaMap] = useState<Record<string, MediaAvailabilityResult>>({});
  const [downloadingRunId, setDownloadingRunId] = useState<string | null>(null);
  const [rerenderingRunId, setRerenderingRunId] = useState<string | null>(null);
  const [syncingRelink, setSyncingRelink] = useState(false);
  const [growthMetrics, setGrowthMetrics] = useState<GrowthMetrics | null>(null);
  const [confirmPromoUid, setConfirmPromoUid] = useState<string | null>(null);
  const [grantingPromoUid, setGrantingPromoUid] = useState<string | null>(null);
  const promoGrantKeysRef = useRef<Record<string, string>>({});
  const [locallyGrantedPromoUids, setLocallyGrantedPromoUids] = useState<Record<string, boolean>>({});
  const [relinkResult, setRelinkResult] = useState<{ scanned: number; relinkedCount: number; stillMissingCount: number; stillMissingTitles: string[] } | null>(null);

  const feedSectionRef = useRef<HTMLDivElement | null>(null);

  const unifiedAutopilotAndApexRuns: UnifiedAutopilotVideoRecord[] = useMemo(
    () =>
      mergeAutopilotAndApexVideos({
        serverRuns: dailyAutopilotRuns,
        exportedVideos: costSnapshot?.exportedVideos || [],
        channelRuns: ownerChannelRuns,
        drafts: localDrafts,
      }),
    [dailyAutopilotRuns, costSnapshot?.exportedVideos, ownerChannelRuns, localDrafts]
  );

  useEffect(() => {
    const urls = unifiedAutopilotAndApexRuns
      .map((r) => r.mp4_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    if (urls.length === 0) {
      setRunMediaMap({});
      return;
    }
    let cancelled = false;
    void checkMediaBatch(urls).then((res) => {
      if (!cancelled) setRunMediaMap(res);
    });
    return () => {
      cancelled = true;
    };
  }, [unifiedAutopilotAndApexRuns]);

  const isOwner = Boolean(user && user.emailVerified && isOwnerAdminEmail(user.email));

  const loadData = useCallback(async () => {
    if (!isOwner || !user) return;
    setLoading(true);
    setErrorMsg(null);
    setCostErrorMsg(null);
    setExitFeedbackErrorMsg(null);
    try {
      const idToken = await user.getIdToken().catch(() => '');
      const [
        activityRes,
        costRes,
        postingRes,
        exitFeedbackRes,
        dailyRunsRes,
        channelRunsRes,
        draftsRes,
        growthRes,
        purchaseRes,
        revenueRes,
      ] = await Promise.allSettled([
        fetchOwnerActivitySnapshot(),
        fetchOwnerCostSnapshot(),
        idToken
          ? fetch('/api/autopilot/posting-logs', {
              headers: { Authorization: `Bearer ${idToken}` },
            }).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
        fetchOwnerExitFeedbackSnapshot(),
        idToken
          ? fetch('/api/autopilot/runs', {
              headers: { Authorization: `Bearer ${idToken}` },
            }).then((r) => (r.ok ? r.json() : null))
          : Promise.resolve(null),
        (async () => {
          const chs = await listUserChannels(user.uid);
          const allRuns: Array<AutopilotRunDoc & { channelName?: string }> = [];
          await Promise.all(
            chs.slice(0, 6).map(async (ch) => {
              const list = await listChannelRuns(user.uid, ch.id).catch(() => []);
              for (const r of list) {
                allRuns.push({ ...r, channelName: ch.channelName });
              }
            })
          );
          return allRuns;
        })(),
        loadAllDraftsAsync().catch(() => [] as DraftProject[]),
        fetchGrowthMetrics(user),
        fetchOwnerPurchaseFunnel(user),
        fetchOwnerRevenue(user),
      ]);
      if (activityRes.status === 'fulfilled') {
        setSnapshot(activityRes.value);
      } else {
        const msg =
          activityRes.reason instanceof Error
            ? activityRes.reason.message
            : 'Unable to load owner activity.';
        setErrorMsg(msg);
      }
      if (costRes.status === 'fulfilled') {
        setCostSnapshot(costRes.value);
      } else {
        const msg =
          costRes.reason instanceof Error
            ? costRes.reason.message
            : 'Unable to load AI cost tracking.';
        setCostErrorMsg(msg);
      }
      if (postingRes.status === 'fulfilled' && Array.isArray(postingRes.value?.warnings)) {
        setAutopilotWarnings(postingRes.value.warnings);
      }
      if (dailyRunsRes.status === 'fulfilled' && dailyRunsRes.value?.success) {
        setDailyAutopilotRuns(
          Array.isArray(dailyRunsRes.value.runs) ? dailyRunsRes.value.runs : []
        );
        setDailyPausedReason(
          typeof dailyRunsRes.value.lastPausedReason === 'string'
            ? dailyRunsRes.value.lastPausedReason
            : ''
        );
        if (dailyRunsRes.value.storageStatus) {
          setStorageStatus(dailyRunsRes.value.storageStatus);
        }
      }
      if (channelRunsRes.status === 'fulfilled' && Array.isArray(channelRunsRes.value)) {
        setOwnerChannelRuns(channelRunsRes.value);
      }
      if (draftsRes.status === 'fulfilled' && Array.isArray(draftsRes.value)) {
        setLocalDrafts(draftsRes.value);
      }
      if (growthRes.status === 'fulfilled' && growthRes.value) {
        setGrowthMetrics(growthRes.value);
      }
      if (purchaseRes.status === 'fulfilled') {
        setPurchaseFunnelSummary(purchaseRes.value);
        setPurchaseFunnelErrorMsg(null);
      } else {
        // Never fall back to planTier/activity guesses for paid counts.
        setPurchaseFunnelSummary(null);
        setPurchaseFunnelErrorMsg(
          purchaseRes.reason instanceof Error
            ? purchaseRes.reason.message
            : 'Purchase ledger unavailable.'
        );
      }
      if (revenueRes.status === 'fulfilled') {
        setRevenueSummary(revenueRes.value);
        setRevenueErrorMsg(null);
      } else {
        setRevenueSummary(null);
        setRevenueErrorMsg(
          revenueRes.reason instanceof Error
            ? revenueRes.reason.message
            : 'Revenue ledger unavailable.'
        );
      }
      if (exitFeedbackRes.status === 'fulfilled') {
        setExitFeedbackSnapshot(exitFeedbackRes.value);
      } else {
        const msg =
          exitFeedbackRes.reason instanceof Error
            ? exitFeedbackRes.reason.message
            : 'Unable to load guest exit feedback.';
        setExitFeedbackErrorMsg(msg);
      }
    } finally {
      setLoading(false);
    }
  }, [isOwner, user]);


  const handleGrantPromoCredits = async (targetUid: string, displayName: string) => {
    if (!user || !isOwner || grantingPromoUid) return;
    if (confirmPromoUid !== targetUid) {
      // Stable idempotency key per confirm attempt: a double-tap/retry of the
      // same grant can never credit +100 twice.
      promoGrantKeysRef.current[targetUid] =
        `promo-${targetUid}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      setConfirmPromoUid(targetUid);
      return;
    }
    setGrantingPromoUid(targetUid);
    try {
      const result = await grantCreatorPromoCredits(
        user,
        targetUid,
        promoGrantKeysRef.current[targetUid] || `promo-${targetUid}-${Date.now().toString(36)}`
      );
      if (!result.ok) throw new Error(result.error || 'Promo grant failed.');
      setLocallyGrantedPromoUids((prev) => ({ ...prev, [targetUid]: true }));
      onShowToast?.(
        result.alreadyGranted
          ? `${displayName} already received their one lifetime +100 promo grant (no double grant).`
          : `Granted +100 Creator Promo Credits to ${displayName} (one per creator, lifetime).`,
        'success'
      );
      delete promoGrantKeysRef.current[targetUid];
      setConfirmPromoUid(null);
      const metrics = await fetchGrowthMetrics(user);
      if (metrics) setGrowthMetrics(metrics);
    } catch (err: any) {
      onShowToast?.(err?.message || 'Promo grant failed. Tap again to retry safely.', 'error');
    } finally {
      setGrantingPromoUid(null);
    }
  };

  const renderPromoGrantButton = (targetUid: string, displayName: string, isYou: boolean) => {
    if (isYou) return null;
    const alreadyGranted =
      locallyGrantedPromoUids[targetUid] === true ||
      (growthMetrics?.promoGrantedUserIds || []).includes(targetUid);
    if (alreadyGranted) {
      return (
        <button
          type="button"
          data-testid={`grant-promo-credits-${targetUid}`}
          disabled
          title="One +100 promo grant per creator, lifetime — already granted"
          className="px-2.5 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 shrink-0 cursor-not-allowed bg-slate-800 text-slate-400 border border-slate-700"
        >
          <Check className="w-3.5 h-3.5 text-emerald-400" />
          <span>Promo Already Granted (+100 cr)</span>
        </button>
      );
    }
    const confirming = confirmPromoUid === targetUid;
    const granting = grantingPromoUid === targetUid;
    return (
      <button
        type="button"
        data-testid={`grant-promo-credits-${targetUid}`}
        disabled={granting}
        onClick={() => void handleGrantPromoCredits(targetUid, displayName)}
        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-black inline-flex items-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50 ${
          confirming
            ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
            : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/35'
        }`}
      >
        {granting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Gift className="w-3.5 h-3.5" />}
        <span>
          {granting
            ? 'Granting…'
            : confirming
            ? 'Confirm +100 Credits'
            : 'Grant Creator Promo Credits (+100 cr)'}
        </span>
      </button>
    );
  };

  const handleSyncRelinkR2 = async () => {
    if (!user || !isOwner || syncingRelink) return;
    setSyncingRelink(true);
    try {
      const token = await user.getIdToken();
      const candidates = unifiedAutopilotAndApexRuns.map((r) => ({
        id: r.id,
        title: r.title,
        mp4_url: r.mp4_url || '',
        media_id: r.media_id,
        retry_upload_filename: r.retry_upload_filename,
        shared_platforms: r.shared_platforms || [],
        mediaAvailable: r.mp4_url ? runMediaMap[r.mp4_url]?.available : false,
      }));
      const res = await fetch('/api/owner/relink-r2-episodes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ candidates }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) throw new Error(data.error || `Relink failed (HTTP ${res.status}).`);
      setRelinkResult({
        scanned: Number(data.scanned || 0),
        relinkedCount: Number(data.relinkedCount || 0),
        stillMissingCount: Number(data.stillMissingCount || 0),
        stillMissingTitles: Array.isArray(data.stillMissing) ? data.stillMissing.map((x: any) => String(x.title || x.id || '')).filter(Boolean).slice(0, 8) : [],
      });
      onShowToast?.(
        `Sync / Relink R2: scanned ${data.scanned}, relinked ${data.relinkedCount}, still missing ${data.stillMissingCount} (0 credits).`,
        data.relinkedCount > 0 ? 'success' : 'info'
      );
      await loadData();
    } catch (err: any) {
      onShowToast?.(err?.message || 'Relink failed.', 'error');
    } finally {
      setSyncingRelink(false);
    }
  };

  const handleOwnerRerenderRun = async (run: UnifiedAutopilotVideoRecord) => {
    if (!user || !isOwner || rerenderingRunId) return;
    setRerenderingRunId(run.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/cron/autopilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          manualRun: true,
          lane: run.resolvedLane,
          rerenderRunId: run.id,
          fixedTitle: run.title,
          fixedTopic: run.topic || run.title,
          skipAutoPublish: true,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Re-render failed (HTTP ${res.status}).`);
      }
      onShowToast?.(
        `Re-rendered "${data.run?.title || run.title}" for FREE (0 extra credits) — ready to download!`,
        'success'
      );
      await loadData();
    } catch (err: any) {
      onShowToast?.(err?.message || 'Re-render failed. Please try again.', 'error');
    } finally {
      setRerenderingRunId(null);
    }
  };

  const handleCronDryRunLaneA = async () => {
    if (!user || !isOwner || testingCronDryRun) return;
    setTestingCronDryRun(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/owner/cron-dry-run', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ lane: 'animal-heroes' }),
      });
      const data = await res.json().catch(() => ({}));
      const httpStatus = res.status;
      const schedulerHttpStatus =
        typeof data.schedulerHttpStatus === 'number'
          ? data.schedulerHttpStatus
          : res.ok && data.cronSecretConfigured
            ? 200
            : 401;
      const schedulerAuthPassed = Boolean(
        res.ok && data.success && data.dryRun === true && schedulerHttpStatus === 200
      );
      setCronDryRunOutcome({
        httpStatus,
        schedulerHttpStatus,
        schedulerStatusLabel:
          data.schedulerStatusLabel ||
          (schedulerHttpStatus === 200 ? '200 OK' : `HTTP ${schedulerHttpStatus}`),
        schedulerAuthPassed,
        cronSecretConfigured: Boolean(data.cronSecretConfigured),
        dryRun: data.dryRun === true,
        paidApiCalls: typeof data.paidApiCalls === 'number' ? data.paidApiCalls : 0,
        laneCode: data.laneCode,
        laneName: data.laneName,
        resolvedLane: data.resolvedLane,
        approvalPolicy: data.approvalPolicy || 'Pending Owner Approval',
        autoPostBlocked: data.autoPostBlocked !== false,
        laneAPlan: data.laneAPlan || null,
        spendCap: data.spendCap || null,
        topicTitle: data.topicPreview?.title,
        error: !res.ok || !data.success ? data.error || `HTTP ${httpStatus}` : data.schedulerAuthError,
        checkedAtIso: new Date().toISOString(),
      });
      onShowToast?.(
        schedulerAuthPassed
          ? `Cron Dry-Run (Lane A): HTTP ${httpStatus} OK · Scheduler auth 200 OK ($0 API cost).`
          : `Cron Dry-Run (Lane A): HTTP ${httpStatus} · Scheduler status ${schedulerHttpStatus}.`,
        schedulerAuthPassed ? 'success' : 'error'
      );
    } catch (err: any) {
      const msg = err?.message || 'Cron dry-run request failed.';
      setCronDryRunOutcome({
        httpStatus: 0,
        schedulerHttpStatus: 401,
        schedulerStatusLabel: 'Request Failed',
        schedulerAuthPassed: false,
        cronSecretConfigured: false,
        dryRun: true,
        paidApiCalls: 0,
        error: msg,
        checkedAtIso: new Date().toISOString(),
      });
      onShowToast?.(msg, 'error');
    } finally {
      setTestingCronDryRun(false);
    }
  };

  useEffect(() => {
    if (isOwner) {
      void loadData();
    }
  }, [isOwner, loadData]);

  const ownerSets = useMemo(() => {
    return buildOwnerExclusionSets(
      snapshot?.events || [],
      snapshot?.users || [],
      user?.uid,
      user?.displayName
    );
  }, [snapshot, user?.uid, user?.displayName]);

  const costClassificationCtx: SpendActorClassificationContext = useMemo(() => {
    const verifiedRealUserUids = new Set<string>();
    for (const u of snapshot?.users || []) {
      if (!u.uid) continue;
      if (isOwnerAdminEmail(u.email) || ownerSets.ownerUids.has(u.uid)) continue;
      verifiedRealUserUids.add(u.uid);
    }
    return {
      ownerUids: ownerSets.ownerUids,
      ownerNames: ownerSets.ownerNames,
      verifiedRealUserUids,
    };
  }, [snapshot?.users, ownerSets]);

  const topDailySpendSummary = useMemo(() => {
    const events = costSnapshot?.usageEvents || [];
    const serverSummary = costSnapshot?.dailySpendSummary;
    const now = new Date();
    const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    let ownerQaTotalDailyUsd = 0;
    let ownerQaTrueAiDailyUsd = 0;
    let realUsersTotalDailyUsd = 0;
    let hasEstimatedTotalDaily = Boolean(serverSummary?.hasEstimatedTotalDaily);
    let hasEstimatedOwnerQaTrueAiDaily = Boolean(serverSummary?.hasEstimatedOwnerQaTrueAiDaily);

    for (const ev of events) {
      if (ev.createdAtMs < startOfTodayMs) continue;
      const cost = Math.max(0, Number(ev.estimatedCostUsd || 0));
      if (cost <= 0) continue;
      if (ev.estimated) hasEstimatedTotalDaily = true;
      const isOwnerQa = isOwnerOrQaUsageActor({
        userId: ev.userId,
        userLabel: ev.userLabel,
        projectId: ev.projectId,
        automationSource: ev.automationSource,
        actorCategory: ev.actorCategory === 'owner_qa' ? 'owner_qa' : undefined,
        ...costClassificationCtx,
      });
      if (isOwnerQa) {
        ownerQaTotalDailyUsd += cost;
        if (ev.featureType === 'true_animation') {
          ownerQaTrueAiDailyUsd += cost;
          if (ev.estimated) hasEstimatedOwnerQaTrueAiDaily = true;
        }
      } else {
        realUsersTotalDailyUsd += cost;
      }
    }

    ownerQaTotalDailyUsd = Math.max(
      ownerQaTotalDailyUsd,
      Number(serverSummary?.ownerQaTotalDailyUsd || 0)
    );
    ownerQaTrueAiDailyUsd = Math.max(
      ownerQaTrueAiDailyUsd,
      Number(serverSummary?.ownerQaTrueAiDailyUsd || 0)
    );
    realUsersTotalDailyUsd = Math.max(
      realUsersTotalDailyUsd,
      Number(serverSummary?.realUsersTotalDailyUsd || 0)
    );
    const totalDailyUsd = Math.max(
      ownerQaTotalDailyUsd + realUsersTotalDailyUsd,
      Number(serverSummary?.totalDailyUsd || 0)
    );

    return {
      totalDailyUsd,
      ownerQaTotalDailyUsd,
      ownerQaTrueAiDailyUsd,
      realUsersTotalDailyUsd,
      ownerQaTrueAiCapUsd: serverSummary?.ownerQaTrueAiCapUsd ?? MAX_DAILY_OWNER_QA_TRUE_AI_USD,
      hasEstimatedTotalDaily,
      hasEstimatedOwnerQaTrueAiDaily,
      alerts: evaluateDailyGeminiSpendAlerts({
        totalDailyUsd,
        ownerQaTrueAiDailyUsd,
        ownerQaTotalDailyUsd,
        realUsersTotalDailyUsd,
      }),
    };
  }, [costSnapshot, costClassificationCtx]);

  const excludedOwnerEventCount = useMemo(() => {
    return (snapshot?.events || []).filter((ev) => isOwnerActivityEvent(ev, ownerSets)).length;
  }, [snapshot, ownerSets]);

  // Muse QA automated runs (utm_source=muse_qa / lr_qa=1) are analytics-only
  // exclusions under Exclude Owner; normal ad UTM traffic is unaffected.
  const qaExcludedEventCount = useMemo(() => {
    return (snapshot?.events || []).filter((ev) => isQaActivityEvent(ev)).length;
  }, [snapshot]);

  const filteredEvents: ActivityEventDoc[] = useMemo(() => {
    const all = snapshot?.events || [];
    if (!excludeOwner) return all;
    return all.filter((ev) => !isOwnerActivityEvent(ev, ownerSets) && !isQaActivityEvent(ev));
  }, [snapshot, excludeOwner, ownerSets]);

  const scopedUsers = useMemo(() => {
    const allUsers = snapshot?.users || [];
    if (!excludeOwner) return allUsers;
    return allUsers.filter((u) => !isOwnerAdminEmail(u.email) && u.uid !== user?.uid);
  }, [snapshot, excludeOwner, user?.uid]);

  const visibleFeedEvents = useMemo(() => {
    if (feedFilter === 'all') return filteredEvents;
    if (feedFilter === 'visits') {
      return filteredEvents.filter((ev) => ev.eventType === 'page_visit');
    }
    if (feedFilter === 'signups') {
      return filteredEvents.filter((ev) => ev.eventType === 'user_signup');
    }
    if (feedFilter === 'free_video') {
      return filteredEvents.filter(
        (ev) =>
          ev.eventType === 'free_video_started' ||
          ev.eventType === 'try_free_clicked' ||
          ev.eventType === 'preview_created'
      );
    }
    if (feedFilter === 'installs') {
      return filteredEvents.filter(
        (ev) =>
          ev.eventType === 'install_click_android' ||
          ev.eventType === 'install_click_ios' ||
          ev.eventType === 'app_installed'
      );
    }
    if (feedFilter === 'purchases') {
      return filteredEvents.filter((ev) => ev.eventType === 'purchase_completed');
    }
    return filteredEvents.filter((ev) => ev.eventType === 'video_exported');
  }, [filteredEvents, feedFilter]);

  const filteredUsersForModal = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return scopedUsers;
    return scopedUsers.filter(
      (u) =>
        (u.displayName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.planTier || '').toLowerCase().includes(q)
    );
  }, [scopedUsers, userSearch]);

  const stats = useMemo(() => {
    const now = Date.now();
    const oneDayMs = 24 * 60 * 60 * 1000;

    let totalVisits = 0;
    let visits24h = 0;
    let tryFreeClicks = 0;
    let previewsCreated = 0;
    let signupEvents = 0;
    let freeVideosStarted = 0;
    let androidTaps = 0;
    let iosTaps = 0;
    let completedInstalls = 0;
    let videoExports = 0;
    // Purchase counts come only from the server Stripe ledger below;
    // client activity purchase_completed events are a feed mirror only.

    const sourceCounts: Record<string, number> = {};
    const campaignCounts: Record<string, { label: string; count: number; medium?: string }> = {};
    const deviceCounts: Record<'android' | 'ios' | 'desktop', number> = {
      android: 0,
      ios: 0,
      desktop: 0,
    };

    for (const ev of filteredEvents) {
      if (ev.eventType === 'page_visit') {
        totalVisits += 1;
        if (ev.createdAtMs && now - ev.createdAtMs <= oneDayMs) {
          visits24h += 1;
        }
        const effectiveSource = ev.utmSource || ev.source || 'direct';
        sourceCounts[effectiveSource] = (sourceCounts[effectiveSource] || 0) + 1;
        deviceCounts[ev.device] = (deviceCounts[ev.device] || 0) + 1;

        if (ev.utmCampaign || ev.utmMedium) {
          const campKey = `${ev.utmSource || ev.source || 'direct'}|${ev.utmMedium || ''}|${ev.utmCampaign || ''}`;
          if (!campaignCounts[campKey]) {
            campaignCounts[campKey] = {
              label: `${ev.utmSource || ev.source || 'direct'}${ev.utmCampaign ? ` · ${ev.utmCampaign}` : ''}`,
              medium: ev.utmMedium,
              count: 0,
            };
          }
          campaignCounts[campKey].count += 1;
        }
      } else if (ev.eventType === 'try_free_clicked') {
        tryFreeClicks += 1;
      } else if (ev.eventType === 'preview_created') {
        previewsCreated += 1;
      } else if (ev.eventType === 'user_signup') {
        signupEvents += 1;
      } else if (ev.eventType === 'free_video_started') {
        freeVideosStarted += 1;
      } else if (ev.eventType === 'install_click_android') {
        androidTaps += 1;
      } else if (ev.eventType === 'install_click_ios') {
        iosTaps += 1;
      } else if (ev.eventType === 'app_installed') {
        completedInstalls += 1;
      } else if (ev.eventType === 'video_exported') {
        videoExports += 1;
      }
    }

    const topSources = Object.entries(sourceCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);

    const topCampaigns = Object.values(campaignCounts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const totalUsers = scopedUsers.length;
    const paidUserIds = new Set(purchaseFunnelSummary?.paidUserIds || []);
    const paidUsers = purchaseFunnelSummary?.paidAccounts ?? 0;
    // Creator/Agency entitlement without a Stripe Purchase = promo/default
    // (e.g. Apex free month, legacy default) — never counted as paid.
    const promoDefaultUsers = scopedUsers.filter(
      (u) =>
        (u.planTier === 'creator_daily' || u.planTier === 'agency_pro') &&
        !paidUserIds.has(u.uid) &&
        !isOwnerAdminEmail(u.email)
    ).length;
    const purchases = purchaseFunnelSummary?.purchases ?? 0;
    const purchaseRevenueUsd = purchaseFunnelSummary?.revenueUsd ?? 0;
    const unknownAccountPurchases = purchaseFunnelSummary?.unknownAccountPurchases ?? 0;

    return {
      totalVisits,
      visits24h,
      tryFreeClicks,
      previewsCreated,
      signupEvents,
      freeVideosStarted,
      androidTaps,
      iosTaps,
      totalInstallTaps: androidTaps + iosTaps,
      completedInstalls,
      videoExports,
      purchases,
      purchaseRevenueUsd,
      topSources,
      topCampaigns,
      deviceCounts,
      totalUsers,
      paidUsers,
      promoDefaultUsers,
      unknownAccountPurchases,
    };
  }, [filteredEvents, scopedUsers, purchaseFunnelSummary]);

  const funnelSteps = useMemo(() => {
    const raw = [
      { key: 'visit', label: 'Visit', count: stats.totalVisits, barClass: 'bg-slate-400' },
      { key: 'try_free', label: 'TryFreeClick', count: stats.tryFreeClicks, barClass: 'bg-teal-400' },
      { key: 'preview', label: 'PreviewCreated', count: stats.previewsCreated, barClass: 'bg-indigo-400' },
      { key: 'signup', label: 'SignUp', count: stats.signupEvents, barClass: 'bg-sky-400' },
      { key: 'free_video', label: 'FreeVideoStarted', count: stats.freeVideosStarted, barClass: 'bg-emerald-400' },
      { key: 'exported', label: 'Exported', count: stats.videoExports, barClass: 'bg-purple-400' },
      { key: 'purchased', label: 'Purchase', count: stats.purchases, barClass: 'bg-amber-400' },
    ];
    const visitBaseline = Math.max(1, stats.totalVisits);
    return raw.map((step, idx) => {
      const prevCount = idx === 0 ? step.count : raw[idx - 1].count;
      return {
        ...step,
        ofVisitsPct: stats.totalVisits > 0 ? calcPct(step.count, stats.totalVisits) : '0%',
        fromPrevPct: idx === 0 ? '100%' : calcPct(step.count, prevCount),
        barWidthPct:
          step.count === 0
            ? 0
            : Math.max(6, Math.min(100, Math.round((step.count / visitBaseline) * 100))),
      };
    });
  }, [stats]);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(text);
      onShowToast?.(`Copied ${label}!`, 'success');
      setTimeout(() => setCopiedKey((prev) => (prev === text ? null : prev)), 2000);
    } catch {
      onShowToast?.('Could not copy automatically.', 'error');
    }
  };

  const handleDeleteEvent = async (eventId: string) => {
    try {
      await deleteOwnerActivityEvent(eventId);
      setSnapshot((prev) =>
        prev ? { ...prev, events: prev.events.filter((e) => e.id !== eventId) } : prev
      );
      onShowToast?.('Removed activity event.', 'info');
    } catch {
      onShowToast?.('Failed to delete event.', 'error');
    }
  };

  const refreshExitFeedback = useCallback(async () => {
    setExitFeedbackLoading(true);
    try {
      setExitFeedbackSnapshot(await fetchOwnerExitFeedbackSnapshot());
      setExitFeedbackErrorMsg(null);
    } catch (err) {
      setExitFeedbackErrorMsg(
        err instanceof Error ? err.message : 'Unable to load guest exit feedback.'
      );
    } finally {
      setExitFeedbackLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!showExitFeedbackDrawer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExitFeedbackDrawer(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showExitFeedbackDrawer]);

  const handleDeleteExitFeedback = async (feedbackId: string) => {
    try {
      await deleteOwnerExitFeedback(feedbackId);
      setExitFeedbackSnapshot((prev) => {
        if (!prev) return prev;
        const remaining = prev.items.filter((item) => item.id !== feedbackId);
        const { totalCount, countsByReason } = computeExitFeedbackCounts(remaining);
        return {
          ...prev,
          items: remaining,
          totalCount,
          countsByReason,
        };
      });
      onShowToast?.('Removed exit feedback entry.', 'info');
    } catch {
      onShowToast?.('Failed to delete exit feedback entry.', 'error');
    }
  };

  const handleFilterClick = (target: FeedFilter) => {
    setFeedFilter((prev) => (prev === target ? 'all' : target));
    setTimeout(() => {
      feedSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 50);
  };

  const planAccountLabel = (u: { uid: string; email?: string; planTier: string; planSource?: string }) => {
    const name = (PLAN_CATALOG as Record<string, { name: string }>)[u.planTier]?.name || u.planTier;
    if (isOwnerAdminEmail(u.email)) return `${name} · Owner`;
    if ((purchaseFunnelSummary?.paidUserIds || []).includes(u.uid)) return `${name} · Paid`;
    if (u.planSource === 'founding') return `${name} · Founding`;
    if (u.planTier === 'creator_daily' || u.planTier === 'agency_pro')
      return `${name} · Promo/default`;
    return `${name} · Free`;
  };

  if (!isOwner) {
    return (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6 text-center space-y-2">
        <ShieldCheck className="w-8 h-8 text-amber-400 mx-auto" />
        <h3 className="text-sm font-black text-white">Owner Access Only</h3>
        <p className="text-xs text-slate-400">
          Sign in with your verified owner account to view live LoopReel Studio activity.
        </p>
      </div>
    );
  }

  const maxSourceCount = Math.max(1, stats.topSources[0]?.[1] || 1);
  const totalDeviceVisits = Math.max(
    1,
    stats.deviceCounts.android + stats.deviceCounts.ios + stats.deviceCounts.desktop
  );

  return (
    <div className="space-y-4">
      {/* Header Bar */}
      <div className="bg-slate-900/90 border border-emerald-500/30 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center shrink-0">
            <Activity className="w-5 h-5 text-emerald-400" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base font-black text-white">Owner Activity Dashboard</h2>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                PRIVATE
              </span>
              {ownerUnlimited && (
                <span
                  data-testid="owner-dashboard-unlimited-badge"
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                >
                  ∞ Owner Unlimited
                </span>
              )}
              {(() => {
                const isPermanentActive = Boolean(storageStatus?.permanentVerified);
                const badgeText = isPermanentActive
                  ? 'Permanent Cloud Storage Active'
                  : 'Local Studio Storage Active';
                return (
                  <span
                    data-testid="owner-storage-status-badge"
                    title={storageStatus?.verificationDetail || badgeText}
                    className={`inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                      isPermanentActive
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                        : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                    }`}
                  >
                    <HardDrive className="w-3 h-3 shrink-0" />
                    <span>{badgeText}</span>
                  </span>
                );
              })()}
            </div>
            <p className="text-xs text-slate-400">
              {excludeOwner
                ? `Showing real customers only (${excludedOwnerEventCount} owner/preview event${excludedOwnerEventCount === 1 ? '' : 's'} hidden · ${qaExcludedEventCount} Muse QA event${qaExcludedEventCount === 1 ? '' : 's'} excluded).`
                : `Showing all activity including owner (${excludedOwnerEventCount} owner/preview event${excludedOwnerEventCount === 1 ? '' : 's'} · ${qaExcludedEventCount} Muse QA event${qaExcludedEventCount === 1 ? '' : 's'}).`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Segmented Exclude Owner / Show All Toggle */}
          <div
            className="inline-flex items-center p-0.5 rounded-xl bg-slate-950 border border-slate-700"
            role="group"
            aria-label="Owner activity filter"
          >
            <button
              type="button"
              onClick={() => setExcludeOwner(true)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                excludeOwner
                  ? 'bg-emerald-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <EyeOff className="w-3.5 h-3.5" />
              <span>Exclude Owner</span>
            </button>
            <button
              type="button"
              onClick={() => setExcludeOwner(false)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                !excludeOwner
                  ? 'bg-amber-500 text-slate-950 shadow-sm'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Show All</span>
            </button>
          </div>

          <button
            type="button"
            data-testid="owner-exit-feedback-open-btn"
            onClick={() => {
              setShowExitFeedbackDrawer(true);
              void refreshExitFeedback();
            }}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
            <span>Exit Feedback ({exitFeedbackSnapshot?.totalCount ?? 0})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              document
                .getElementById('owner-costs-section')
                ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <DollarSign className="w-3.5 h-3.5" />
            <span>Costs</span>
          </button>

          <button
            type="button"
            data-testid="owner-cron-dry-run-btn"
            onClick={() => void handleCronDryRunLaneA()}
            disabled={testingCronDryRun}
            className="px-3 py-1.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 disabled:opacity-60 text-sky-200 border border-sky-400/45 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
            title="Validate Lane A Cloud Scheduler auth & payload ($0 API cost, dry-run only)"
          >
            {testingCronDryRun ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-300" />
            ) : (
              <ShieldCheck className="w-3.5 h-3.5 text-sky-300" />
            )}
            <span>{testingCronDryRun ? 'Testing Lane A…' : 'Cron Dry-Run (Lane A)'}</span>
          </button>

          <button
            type="button"
            onClick={() => void loadData()}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-60 text-slate-950 text-xs font-black flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing…' : 'Refresh Live'}</span>
          </button>
        </div>
      </div>

      {/* Tiered Daily Gemini Spend Alert Banners ($5 Warning / $7 Owner/QA/Cron Cap / $10 Critical) */}
      {topDailySpendSummary.alerts.activeTiers.length > 0 && (
        <div
          data-testid="owner-daily-gemini-spend-alerts"
          className="space-y-2"
          role="alert"
          aria-live="polite"
        >
          {topDailySpendSummary.alerts.activeTiers.map((tierItem) => {
            const isCritical = tierItem.tier === 'critical';
            const isCap = tierItem.tier === 'cap_reached';
            const containerClasses = isCritical
              ? 'bg-red-950/70 border-red-500/75 text-red-100'
              : isCap
                ? 'bg-orange-950/60 border-orange-500/70 text-orange-100'
                : 'bg-amber-950/55 border-amber-500/65 text-amber-100';
            const badgeClasses = isCritical
              ? 'bg-red-500/25 text-red-200 border-red-400/60'
              : isCap
                ? 'bg-orange-500/25 text-orange-200 border-orange-400/60'
                : 'bg-amber-500/25 text-amber-200 border-amber-400/60';
            const iconColor = isCritical
              ? 'text-red-400'
              : isCap
                ? 'text-orange-400'
                : 'text-amber-400';

            return (
              <div
                key={tierItem.tier}
                data-testid={`owner-spend-alert-${tierItem.tier}`}
                className={`p-3.5 rounded-2xl border flex flex-wrap items-start justify-between gap-3 text-xs ${containerClasses}`}
              >
                <div className="flex items-start gap-2.5 min-w-0 flex-1">
                  <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-md border font-mono font-black text-[10px] uppercase ${badgeClasses}`}
                      >
                        ${tierItem.thresholdUsd.toFixed(0)} Alert
                      </span>
                      <span className="font-black text-white">{tierItem.title}</span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-950/70 border border-slate-700/80 font-mono text-[10px] text-slate-200">
                        Bucket: {tierItem.triggeredByBucket}
                      </span>
                    </div>
                    <p className="text-[11px] opacity-90 leading-relaxed">{tierItem.detail}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <span className="px-2 py-1 rounded-lg bg-slate-950/75 border border-slate-700/80 font-mono text-[10px] text-slate-200 tabular-nums">
                    Today{' '}
                    {formatHonestCostUsd(
                      topDailySpendSummary.totalDailyUsd,
                      topDailySpendSummary.hasEstimatedTotalDaily
                    )}{' '}
                    · Owner/QA/Cron Veo{' '}
                    {formatHonestCostUsd(
                      topDailySpendSummary.ownerQaTrueAiDailyUsd,
                      topDailySpendSummary.hasEstimatedOwnerQaTrueAiDaily
                    )}{' '}
                    / ${topDailySpendSummary.ownerQaTrueAiCapUsd.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      document
                        .getElementById('owner-costs-section')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className="px-2.5 py-1 rounded-lg bg-slate-950/85 hover:bg-slate-900 border border-slate-700 text-[11px] font-bold text-white cursor-pointer transition-colors"
                  >
                    Inspect Costs
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {cronDryRunOutcome && (
        <div
          data-testid="owner-cron-dry-run-result"
          className={`p-3.5 rounded-2xl border text-xs space-y-2 ${
            cronDryRunOutcome.schedulerAuthPassed
              ? 'bg-emerald-950/35 border-emerald-500/45 text-emerald-100'
              : 'bg-red-950/40 border-red-500/45 text-red-100'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                data-testid="owner-cron-dry-run-status-badge"
                className={`px-2 py-0.5 rounded-md font-mono font-black text-[11px] border ${
                  cronDryRunOutcome.schedulerHttpStatus === 200
                    ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                    : 'bg-red-500/20 text-red-200 border-red-400/50'
                }`}
              >
                HTTP {cronDryRunOutcome.schedulerHttpStatus === 200 ? '200 OK' : `${cronDryRunOutcome.schedulerHttpStatus}`}
              </span>
              <span className="font-black text-white">
                Cron Dry-Run (Lane A) · {cronDryRunOutcome.schedulerStatusLabel}
              </span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-950/80 border border-slate-700 text-slate-300">
                $0 API cost · {cronDryRunOutcome.paidApiCalls} paid calls · dryRun: {String(cronDryRunOutcome.dryRun)}
              </span>
            </div>
            <button
              type="button"
              aria-label="Dismiss Cron Dry-Run result"
              onClick={() => setCronDryRunOutcome(null)}
              className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-[11px]">
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-2">
              <div className="text-[10px] font-mono text-slate-400">API / SCHEDULER AUTH</div>
              <div className="font-bold text-white">
                Endpoint HTTP {cronDryRunOutcome.httpStatus} · CRON_SECRET{' '}
                {cronDryRunOutcome.cronSecretConfigured ? 'Configured' : 'Missing'}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-2">
              <div className="text-[10px] font-mono text-slate-400">LANE A DAILY PLAN</div>
              <div className="font-bold text-white">
                {cronDryRunOutcome.laneAPlan?.weekday || 'Today'} ·{' '}
                {cronDryRunOutcome.laneAPlan?.mode === 'true_animation'
                  ? `True AI (~$${(cronDryRunOutcome.laneAPlan.targetCostUsd ?? 6.01).toFixed(2)})`
                  : `3D Pixar Image+Motion (~$${(cronDryRunOutcome.laneAPlan?.targetCostUsd ?? 0.16).toFixed(2)})`}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-2">
              <div className="text-[10px] font-mono text-slate-400">DAILY GEMINI CAP</div>
              <div className="font-bold text-white">
                ${(cronDryRunOutcome.spendCap?.spentTodayUsd ?? 0).toFixed(2)} / $
                {(cronDryRunOutcome.spendCap?.capUsd ?? 7).toFixed(2)} cap (
                {cronDryRunOutcome.spendCap?.allowed === false ? 'Blocked' : 'Allowed'})
              </div>
            </div>
            <div className="rounded-xl bg-slate-950/75 border border-slate-800 px-2.5 py-2">
              <div className="text-[10px] font-mono text-slate-400">POSTING GUARD</div>
              <div className="font-bold text-emerald-300">
                {cronDryRunOutcome.approvalPolicy || 'Pending Owner Approval'}
              </div>
            </div>
          </div>
          {cronDryRunOutcome.topicTitle && (
            <div className="text-[11px] text-slate-300">
              Next Lane A preview: <strong className="text-white">{cronDryRunOutcome.topicTitle}</strong>
            </div>
          )}
          {cronDryRunOutcome.error && (
            <div className="text-[11px] text-red-200 font-semibold">
              Detail: {cronDryRunOutcome.error}
            </div>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
          Could not load live activity: {errorMsg}
        </div>
      )}

      {!ownerUnlimited && dailyPausedReason && (
        <div className="p-3.5 rounded-2xl bg-red-950/45 border border-red-500/50 flex items-start gap-2.5 text-xs text-red-100">
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-black text-red-300">
              Daily Autopilot Auto-Paused (Low Credits)
            </div>
            <p className="text-[11px] text-red-200/90">{dailyPausedReason}</p>
          </div>
        </div>
      )}

      {autopilotWarnings.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-950/45 border border-amber-500/50 flex items-start gap-2.5 text-xs text-amber-100">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-black text-amber-300">
              Autopilot Warning ({autopilotWarnings.length}):{' '}
              {autopilotWarnings[0]?.errorMessage || 'Autopilot skipped: no valid videoUrl'}
            </div>
            <p className="text-[11px] text-amber-200/90">
              Make webhook was skipped so no invalid HTTPS URL errors occurred. Latest episode:{' '}
              <strong>{autopilotWarnings[0]?.storyTitle || 'Untitled'}</strong> (
              {autopilotWarnings[0]?.postDate || 'recent'}). Check the Autopilot Posting Log for
              details.
            </p>
          </div>
        </div>
      )}

      {/* Dedicated Revenue (above Purchases KPI / Founding / Promo) */}
      <OwnerRevenueSection summary={revenueSummary} loading={loading} errorMsg={revenueErrorMsg} />

      {/* 6 Customer KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        <button
          type="button"
          onClick={() => handleFilterClick('visits')}
          className={`text-left bg-slate-900/90 border rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all hover:border-amber-500/60 ${
            feedFilter === 'visits'
              ? 'border-amber-400 ring-1 ring-amber-400/50 bg-amber-500/5'
              : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
            <span>{excludeOwner ? 'Real Visits' : 'All Visits'}</span>
            <Globe className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">{stats.totalVisits}</div>
          <div className="text-[11px] text-emerald-400 font-semibold flex items-center justify-between">
            <span>{stats.visits24h} in 24h</span>
            <ChevronRight className="w-3 h-3 text-slate-500" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowUsersModal(true);
            void loadData();
          }}
          className="text-left bg-slate-900/90 border border-sky-500/45 hover:border-sky-400 hover:bg-sky-500/10 rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all group"
          title="Tap to see registered accounts"
        >
          <div className="flex items-center justify-between text-sky-300 text-[11px] font-bold">
            <span>{excludeOwner ? 'Real Signups' : 'All Signups'}</span>
            <Users className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">{stats.totalUsers}</div>
          <div className="text-[11px] text-sky-300 font-semibold flex items-center justify-between">
            <span className="truncate">{stats.signupEvents} events</span>
            <ChevronRight className="w-3 h-3 text-sky-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleFilterClick('free_video')}
          className={`text-left bg-slate-900/90 border rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all hover:border-emerald-500/60 ${
            feedFilter === 'free_video'
              ? 'border-emerald-400 ring-1 ring-emerald-400/50 bg-emerald-500/5'
              : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold gap-1">
            <span className="truncate">Free Videos Started</span>
            <Gift className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">
            {stats.freeVideosStarted}
          </div>
          <div className="text-[11px] text-teal-300 font-semibold flex items-center justify-between">
            <span>{stats.tryFreeClicks} Try clicks</span>
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleFilterClick('exports')}
          className={`text-left bg-slate-900/90 border rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all hover:border-purple-500/60 ${
            feedFilter === 'exports'
              ? 'border-purple-400 ring-1 ring-purple-400/50 bg-purple-500/5'
              : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
            <span className="truncate">Videos Exported</span>
            <Film className="w-3.5 h-3.5 text-purple-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">{stats.videoExports}</div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span>MP4 renders</span>
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleFilterClick('installs')}
          className={`text-left bg-slate-900/90 border rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all hover:border-emerald-500/60 ${
            feedFilter === 'installs'
              ? 'border-emerald-400 ring-1 ring-emerald-400/50 bg-emerald-500/5'
              : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400 text-[11px] font-semibold">
            <span>Install Taps</span>
            <Download className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">
            {stats.totalInstallTaps}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center justify-between">
            <span className="truncate">
              <span className="text-emerald-300 font-bold">{stats.androidTaps}</span>A ·{' '}
              <span className="text-sky-300 font-bold">{stats.iosTaps}</span>i ·{' '}
              {stats.completedInstalls} done
            </span>
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          </div>
        </button>

        <button
          type="button"
          onClick={() => handleFilterClick('purchases')}
          className={`text-left bg-slate-900/90 border rounded-2xl p-3.5 space-y-1 cursor-pointer transition-all hover:border-amber-500/60 ${
            feedFilter === 'purchases'
              ? 'border-amber-400 ring-1 ring-amber-400/50 bg-amber-500/5'
              : 'border-slate-800'
          }`}
        >
          <div className="flex items-center justify-between text-amber-300 text-[11px] font-bold">
            <span>Purchases</span>
            <CreditCard className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          </div>
          <div className="text-2xl font-black text-white tabular-nums">{stats.purchases}</div>
          <div className="text-[11px] text-amber-300 font-semibold flex items-center justify-between">
            <span className="tabular-nums truncate">
              {purchaseFunnelErrorMsg
                ? 'ledger unavailable'
                : `$${stats.purchaseRevenueUsd.toFixed(2)} · ${stats.paidUsers} paid accts · ${stats.promoDefaultUsers} promo/default${stats.unknownAccountPurchases ? ` · ${stats.unknownAccountPurchases} unknown acct` : ''}`}
            </span>
            <ChevronRight className="w-3 h-3 text-slate-500 shrink-0" />
          </div>
        </button>
      </div>

      {/* Conversion Funnel */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
            Conversion Funnel ({excludeOwner ? 'Real Customers Only' : 'All Activity'})
          </h3>
          <span className="text-[11px] text-slate-400">
            Visit → TryFreeClick → PreviewCreated → SignUp → FreeVideoStarted → Exported → Purchase
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
          {funnelSteps.map((step, idx) => (
            <div
              key={step.key}
              className="relative p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between gap-2"
            >
              <div className="flex items-start justify-between gap-1">
                <span className="text-[11px] font-bold text-slate-300 leading-tight">
                  {idx + 1}. {step.label}
                </span>
                {idx < funnelSteps.length - 1 && (
                  <ArrowRight className="hidden lg:block w-3 h-3 text-slate-600 shrink-0 mt-0.5" />
                )}
              </div>

              <div>
                <div className="text-xl font-black text-white tabular-nums">{step.count}</div>
                <div className="text-[10px] text-slate-400 tabular-nums space-x-1.5">
                  <span className="text-emerald-300 font-semibold">{step.ofVisitsPct}</span>
                  <span>of visits</span>
                  {idx > 0 && (
                    <>
                      <span className="text-slate-600">·</span>
                      <span className="text-sky-300 font-semibold">{step.fromPrevPct}</span>
                      <span>step</span>
                    </>
                  )}
                </div>
              </div>

              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                <div
                  className={`h-full ${step.barClass} rounded-full transition-all`}
                  style={{ width: `${step.barWidthPct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Traffic Sources, UTM Campaigns & Devices Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            Where {excludeOwner ? 'Real Visitors' : 'Visitors'} Came From
          </h3>
          {stats.topSources.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {excludeOwner
                ? 'No real customer visits recorded yet. Owner and studio preview visits are hidden.'
                : 'No visits recorded yet. Share your links on TikTok, Instagram, and YouTube to see traffic sources appear here!'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {stats.topSources.map(([source, count]) => (
                <div key={source} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">
                      {formatSourceLabel(source)}
                    </span>
                    <span className="font-mono text-amber-300 font-bold tabular-nums">{count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 rounded-full"
                      style={{
                        width: `${Math.max(8, Math.round((count / maxSourceCount) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {stats.topCampaigns.length > 0 && (
            <div className="pt-2.5 border-t border-slate-800/80 space-y-1.5">
              <div className="text-[10px] font-mono font-bold uppercase text-slate-400">
                Top UTM Campaigns
              </div>
              {stats.topCampaigns.map((camp) => (
                <div
                  key={`${camp.label}_${camp.medium || ''}`}
                  className="flex items-center justify-between text-[11px] gap-2"
                >
                  <span className="text-slate-300 truncate">
                    {camp.label}
                    {camp.medium ? (
                      <span className="text-slate-500"> · {camp.medium}</span>
                    ) : null}
                  </span>
                  <span className="font-mono text-emerald-300 font-bold tabular-nums shrink-0">
                    {camp.count}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
            {excludeOwner ? 'Real Visitor Devices' : 'Visitor Devices'}
          </h3>
          <div className="space-y-2.5">
            {(
              [
                {
                  key: 'android',
                  label: 'Android Phones',
                  count: stats.deviceCounts.android,
                  barClass: 'bg-emerald-400',
                },
                {
                  key: 'ios',
                  label: 'iPhone / iPad (iOS)',
                  count: stats.deviceCounts.ios,
                  barClass: 'bg-sky-400',
                },
                {
                  key: 'desktop',
                  label: 'Desktop / Laptop',
                  count: stats.deviceCounts.desktop,
                  barClass: 'bg-amber-400',
                },
              ] as const
            ).map((row) => {
              const pct =
                stats.totalVisits > 0 ? Math.round((row.count / totalDeviceVisits) * 100) : 0;
              return (
                <div key={row.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-200">{row.label}</span>
                    <span className="font-mono text-slate-300 font-bold tabular-nums">
                      {row.count} <span className="text-slate-500">({pct}%)</span>
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                    <div
                      className={`h-full ${row.barClass} rounded-full`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {growthMetrics && (
        <div
          data-testid="growth-metrics"
          className="bg-slate-900/90 border border-emerald-500/25 rounded-2xl p-4 space-y-2"
        >
          <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <Gift className="w-3.5 h-3.5" /> Referrals &amp; Promo Credits
          </h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-slate-950 px-2 py-2">
              <div className="text-sm font-black text-white">{growthMetrics.pendingReferrals}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Pending referrals</div>
            </div>
            <div className="rounded-xl bg-slate-950 px-2 py-2">
              <div className="text-sm font-black text-emerald-300">{growthMetrics.rewardedReferrals}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Rewarded (+50 each)</div>
            </div>
            <div className="rounded-xl bg-slate-950 px-2 py-2">
              <div className="text-sm font-black text-white">{growthMetrics.promoGrants}</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Promo grants (+100)</div>
            </div>
            <div className="rounded-xl bg-slate-950 px-2 py-2">
              <div className="text-sm font-black text-white">{growthMetrics.totalBonusCreditsGranted} cr</div>
              <div className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Bonus credits issued</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400">
            Referral cap: 10 rewarded friends per referrer. Reward pays only after the friend
            completes their free trial video. Promo cap: exactly one +100 grant per creator,
            lifetime.
          </p>
        </div>
      )}

      {/* Registered Accounts Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            {excludeOwner ? 'Real Customer Accounts' : 'Registered Accounts'} ({scopedUsers.length})
          </h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setShowUsersModal(true)}
              className="text-[11px] font-bold text-sky-300 hover:text-sky-200 cursor-pointer"
            >
              Open Full Directory →
            </button>
            <a
              href="https://console.firebase.google.com/project/gen-lang-client-0953779836/authentication/users"
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1"
            >
              <span>Firebase Console</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>

        {scopedUsers.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            {excludeOwner
              ? 'No external customer accounts yet. Toggle "Show All" to view your owner account.'
              : 'No signed-in user accounts recorded yet.'}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-800 text-[10px] uppercase font-mono text-slate-400">
                  <th className="py-2 pr-3">User</th>
                  <th className="py-2 pr-3">Plan</th>
                  <th className="py-2 pr-3">Remaining cr (Used cr)</th>
                  <th className="py-2 pr-3">Joined</th>
                  <th className="py-2 text-right">Promo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70">
                {scopedUsers.map((u) => {
                  const isYou = isOwnerAdminEmail(u.email);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-white">{u.displayName}</span>
                          {isYou && (
                            <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              OWNER
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-400">{u.email}</div>
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold text-[11px]">
                          {planAccountLabel(u)}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-300 tabular-nums">
                        {isYou ? (
                          <span className="text-emerald-300 font-bold">∞ Owner Unlimited</span>
                        ) : (
                          formatOwnerCreditBalance(u, growthMetrics?.bonusCreditsByUserId?.[u.uid] || 0)
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap">
                        {formatRelativeTime(u.createdAtMs)}
                      </td>
                      <td className="py-2.5 text-right">
                        {renderPromoGrantButton(u.uid, u.displayName || 'creator', isYou)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Live Recent Activity Feed */}
      <div
        ref={feedSectionRef}
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-emerald-400" />
              Live Activity Feed ({visibleFeedEvents.length})
            </h3>
            {feedFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setFeedFilter('all')}
                className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 border border-amber-500/40 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
              >
                <span>Filter: {feedFilter.replace('_', ' ')}</span>
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
          {snapshot?.fetchedAtMs ? (
            <span className="text-[11px] text-slate-500">
              Updated {formatRelativeTime(snapshot.fetchedAtMs)}
            </span>
          ) : null}
        </div>

        {visibleFeedEvents.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            {excludeOwner
              ? 'No real customer activity matches this view yet. Toggle "Show All" to inspect your own test visits.'
              : 'Waiting for live events — visits, funnel actions, exports, and purchases appear here in real time.'}
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto pr-1">
            {visibleFeedEvents.slice(0, 60).map((ev) => {
              const meta = EVENT_META[ev.eventType] || EVENT_META.page_visit;
              const isOwnerEv = isOwnerActivityEvent(ev, ownerSets);
              const utmSummary = formatUtmSummary(ev);
              return (
                <div
                  key={ev.id}
                  className="py-2.5 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold shrink-0 ${meta.colorClass}`}
                    >
                      {meta.label}
                    </span>
                    {!excludeOwner && isOwnerEv && (
                      <span className="text-[10px] font-mono font-bold text-emerald-300">
                        [OWNER]
                      </span>
                    )}
                    {!excludeOwner && isQaActivityEvent(ev) && (
                      <span className="text-[10px] font-mono font-bold text-fuchsia-300">
                        [MUSE QA]
                      </span>
                    )}
                    <span className="text-slate-300 font-semibold capitalize">{ev.device}</span>
                    <span className="text-slate-600">·</span>
                    <span className="text-slate-400 truncate">
                      {formatSourceLabel(ev.utmSource || ev.source)}
                    </span>
                    {utmSummary && (
                      <span className="text-[10px] font-mono text-slate-500 truncate max-w-[200px]">
                        {utmSummary}
                      </span>
                    )}
                    {ev.eventType === 'purchase_completed' && typeof ev.amountUsd === 'number' && (
                      <span className="text-amber-300 font-mono font-bold tabular-nums">
                        ${ev.amountUsd.toFixed(2)}
                        {ev.planName ? ` (${ev.planName})` : ''}
                      </span>
                    )}
                    {ev.actorName && (
                      <>
                        <span className="text-slate-600">·</span>
                        <span className="text-amber-300/90 font-medium truncate max-w-[160px]">
                          {ev.actorName}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-slate-500 font-mono tabular-nums">
                      {formatRelativeTime(ev.createdAtMs)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleDeleteEvent(ev.id)}
                      className="p-1 rounded-md text-slate-500 hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
                      title="Delete event"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Owner-Only Gemini API Costs Section */}
      <OwnerCostsSection
        snapshot={costSnapshot}
        classificationCtx={costClassificationCtx}
        loading={loading}
        errorMsg={costErrorMsg}
      />

      {/* Daily Autopilot & Apex Cinema Labs Videos (@the1storyteller4you) */}
      <div
        data-testid="owner-autopilot-apex-videos"
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-amber-400" />
            Autopilot &amp; Apex Cinema Videos ({unifiedAutopilotAndApexRuns.length})
          </h3>
          <span className="text-[10px] font-mono text-slate-500">
            @the1storyteller4you · Daily Runs + Apex Lane D + Episode Queue
          </span>
          <button
            type="button"
            data-testid="owner-sync-relink-r2-btn"
            disabled={syncingRelink}
            onClick={() => void handleSyncRelinkR2()}
            className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            {syncingRelink ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
            Sync / Relink R2 Episodes
          </button>
        </div>
        {relinkResult && (
          <div data-testid="owner-sync-relink-r2-result" className="text-[11px] font-bold text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
            Sync / Relink R2: scanned {relinkResult.scanned} · relinked {relinkResult.relinkedCount} · still missing {relinkResult.stillMissingCount} (0 credits)
            {relinkResult.stillMissingTitles.length > 0 && (
              <span className="block font-normal text-slate-300">Still missing: {relinkResult.stillMissingTitles.join(', ')}</span>
            )}
          </div>
        )}

        {unifiedAutopilotAndApexRuns.length === 0 ? (
          <p className="text-xs text-slate-500">
            No Autopilot or Apex Cinema Labs videos logged yet. Configure lanes and schedule in the
            Autopilot tab.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-80 overflow-y-auto pr-1">
            {unifiedAutopilotAndApexRuns.slice(0, 20).map((run) => {
              const mp4Url = (run.mp4_url || '').trim();
              const statusEntry = mp4Url ? runMediaMap[mp4Url] : undefined;
              const isVerifiedReady = Boolean(mp4Url && statusEntry?.available);
              const isMissing =
                run.status === 'completed' &&
                (!mp4Url || Boolean(statusEntry && !statusEntry.available));
              const sizeLabel = formatBytesCompact(statusEntry?.sizeBytes);
              const isApex = run.resolvedLane === 'apex-cinema';
              const isRerenderingThis = rerenderingRunId === run.id;

              return (
                <div
                  key={run.id}
                  data-testid={`owner-video-row-${run.id}`}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                          isVerifiedReady
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : isMissing
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                            : run.status === 'completed'
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                            : run.status === 'paused_low_credits'
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                            : 'bg-red-500/15 text-red-300 border-red-500/35'
                        }`}
                      >
                        {isVerifiedReady ? 'ready' : isMissing ? 'missing mp4' : run.status}
                      </span>
                      <span className="font-bold text-white truncate">{run.title}</span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                          isApex
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                            : 'bg-slate-800 text-slate-300 border-slate-700'
                        }`}
                      >
                        {getLaneDisplayLabel(run.resolvedLane)}
                      </span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {run.durationSec ? `${Math.round(run.durationSec)}s · ` : ''}
                        {run.credits_used} cr
                        {typeof run.totalCostUsd === 'number' && run.totalCostUsd > 0
                          ? ` · $${run.totalCostUsd.toFixed(3)}`
                          : ''}
                        {sizeLabel ? ` · ${sizeLabel}` : ''}
                      </span>
                    </div>
                    {isMissing && (
                      <div className="text-[11px] text-amber-300 font-semibold mt-0.5">
                        {MISSING_VIDEO_ERROR_MESSAGE} — click Re-Render (FREE) to restore MP4 across all domains.
                      </div>
                    )}
                    {run.error && <div className="text-[11px] text-red-300 mt-0.5">{run.error}</div>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                    {isVerifiedReady && mp4Url && (
                      <>
                        <button
                          type="button"
                          disabled={downloadingRunId === run.id}
                          onClick={async () => {
                            setDownloadingRunId(run.id);
                            try {
                              const res = await downloadMediaFile(
                                mp4Url,
                                sanitizeMediaFilename(run.title || run.id, 'mp4')
                              );
                              onShowToast?.(`Downloading ${res.filename}!`, 'success');
                            } catch (err: any) {
                              const msg = err?.message || MISSING_VIDEO_ERROR_MESSAGE;
                              if (msg.toLowerCase().includes('missing')) {
                                setRunMediaMap((prev) => ({
                                  ...prev,
                                  [mp4Url]: {
                                    available: false,
                                    reason: MISSING_VIDEO_ERROR_MESSAGE,
                                  },
                                }));
                              }
                              onShowToast?.(msg, 'error');
                            } finally {
                              setDownloadingRunId(null);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                        >
                          {downloadingRunId === run.id ? 'Saving...' : 'Download MP4'}
                        </button>
                        <a
                          data-testid={`owner-open-video-${run.id}`}
                          href={buildDownloadMp4ProxyUrl(mp4Url, { inline: true })}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Mobile fallback: open video and Long-Press to Save"
                          className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span>Open Video (Long-Press)</span>
                        </a>
                      </>
                    )}
                    {isMissing && (
                      <button
                        type="button"
                        data-testid={`owner-rerender-btn-${run.id}`}
                        disabled={Boolean(rerenderingRunId)}
                        onClick={() => void handleOwnerRerenderRun(run)}
                        className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {isRerenderingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>{isRerenderingThis ? 'Re-Rendering...' : 'Re-Render (FREE)'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void handleCopy(
                          run.share_caption || `${run.title} #shorts`,
                          'Autopilot caption'
                        )
                      }
                      className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold cursor-pointer"
                    >
                      Copy Caption
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Share Links Strip */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 space-y-2.5">
        <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
          Your Tracked Share Links
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {SHARE_LINKS.map((item) => {
            const copied = copiedKey === item.url;
            return (
              <button
                key={item.url}
                type="button"
                onClick={() => void handleCopy(item.url, item.label)}
                className="p-2.5 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 text-left flex items-center justify-between gap-2 cursor-pointer transition-colors"
              >
                <div className="min-w-0">
                  <div className="text-[11px] font-bold text-white truncate">{item.label}</div>
                  <div className="text-[10px] text-slate-400 font-mono truncate">{item.url}</div>
                </div>
                {copied ? (
                  <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <Copy className="w-4 h-4 text-slate-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Who Signed Up Interactive Modal */}
      {showExitFeedbackDrawer && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-slate-950/80 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setShowExitFeedbackDrawer(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Exit Feedback"
            data-testid="owner-exit-feedback-drawer"
            className="w-full max-w-3xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-slate-950 border border-slate-700 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-4 py-3 bg-slate-950/95 border-b border-slate-800">
              <h3 className="text-sm font-black text-white">
                Exit Feedback ({exitFeedbackSnapshot?.totalCount ?? 0})
              </h3>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void refreshExitFeedback()}
                  disabled={exitFeedbackLoading}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${exitFeedbackLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
                <button
                  type="button"
                  aria-label="Close exit feedback"
                  onClick={() => setShowExitFeedbackDrawer(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-3 sm:p-4">
              <OwnerExitFeedbackSection
                snapshot={exitFeedbackSnapshot}
                loading={exitFeedbackLoading}
                errorMsg={exitFeedbackErrorMsg}
                onDeleteItem={handleDeleteExitFeedback}
                onRefresh={() => void refreshExitFeedback()}
              />
            </div>
          </div>
        </div>
      )}

      {showUsersModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowUsersModal(false)}
        >
          <div
            className="w-full max-w-xl max-h-[85vh] rounded-2xl bg-slate-900 border border-sky-500/40 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 border border-sky-500/40 flex items-center justify-center shrink-0">
                  <Users className="w-4.5 h-4.5 text-sky-400" />
                </div>
                <div>
                  <h3 className="text-sm font-black text-white">
                    {excludeOwner ? 'Real Customer Signups' : 'Who Signed Up'} ({scopedUsers.length})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    {excludeOwner
                      ? 'Owner account hidden (switch to Show All to include it)'
                      : 'Every account registered in LoopReel Studio'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void loadData()}
                  disabled={loading}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowUsersModal(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                  aria-label="Close signed up users modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-3 border-b border-slate-800 bg-slate-950/60">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search by name, email, or plan..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-500/60"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {loading && scopedUsers.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Loading signed-up users…
                </div>
              ) : filteredUsersForModal.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-600 mx-auto" />
                  <p className="text-xs font-bold text-slate-300">
                    {userSearch.trim()
                      ? 'No users match your search.'
                      : excludeOwner
                      ? 'No external customer accounts yet.'
                      : 'No signed-up users yet.'}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    As soon as someone taps Sign In with Google in LoopReel, they appear here
                    instantly.
                  </p>
                </div>
              ) : (
                filteredUsersForModal.map((u) => {
                  const isYou = isOwnerAdminEmail(u.email);
                  const emailCopied = copiedKey === u.email;
                  return (
                    <div
                      key={u.uid}
                      className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-black text-white truncate">
                            {u.displayName || 'LoopReel User'}
                          </span>
                          {isYou && (
                            <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              YOU (OWNER)
                            </span>
                          )}
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                            {planAccountLabel(u)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 flex items-center gap-1.5 break-all">
                          <Mail className="w-3 h-3 text-slate-500 shrink-0" />
                          <span>{u.email}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          Joined {formatFullDateTime(u.createdAtMs)} ({formatRelativeTime(u.createdAtMs)})
                          {' • '}
                          {isYou ? (
                            <span className="text-emerald-300 font-bold">∞ Owner Unlimited</span>
                          ) : (
                            formatOwnerCreditBalance(u, growthMetrics?.bonusCreditsByUserId?.[u.uid] || 0)
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col gap-1.5 shrink-0 self-start sm:self-center">
                        {renderPromoGrantButton(u.uid, u.displayName || 'creator', isYou)}
                      <button
                        type="button"
                        onClick={() => void handleCopy(u.email, u.email)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-center"
                      >
                        {emailCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            <span>Copy Email</span>
                          </>
                        )}
                      </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="p-3 border-t border-slate-800 flex items-center justify-between gap-2 bg-slate-950/60">
              <a
                href="https://console.firebase.google.com/project/gen-lang-client-0953779836/authentication/users"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[11px] font-bold text-amber-300 hover:text-amber-200 flex items-center gap-1"
              >
                <span>Open Firebase Auth Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <button
                type="button"
                onClick={() => setShowUsersModal(false)}
                className="px-4 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
