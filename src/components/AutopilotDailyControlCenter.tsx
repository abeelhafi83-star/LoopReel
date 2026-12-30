import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clapperboard,
  Copy,
  Download,
  ExternalLink,
  Film,
  HardDrive,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Rocket,
  Save,
  Share2,
  ShieldAlert,
  Sparkles,
  Upload,
  VolumeX,
  Webhook,
  X,
  Zap,
} from 'lucide-react';
import {
  backfillReconciledEpisodeRun,
  listChannelRuns,
  listUserChannels,
  type AutopilotRunDoc,
  type UserProfileDoc,
} from '../data/autopilotFirestore';
import { isOwnerAdminEmail } from '../data/activityTracker';
import { ReadyToPostPack } from './GrowthTools';
import { fetchOwnerCostSnapshot } from '../data/aiUsageTracker';
import { loadAllDraftsAsync } from '../data/draftsStorage';
import type { DraftProject } from '../types/renderManifest';
import {
  mergeAutopilotAndApexVideos,
  type UnifiedAutopilotVideoRecord,
} from '../utils/apexRunCatalog';
import {
  buildDownloadMp4ProxyUrl,
  checkMediaBatch,
  downloadMediaFile,
  formatBytesCompact,
  type MediaAvailabilityResult,
  MISSING_VIDEO_ERROR_MESSAGE,
  sanitizeMediaFilename,
} from '../utils/downloadMedia';

export type DailyLaneId = 'animal-heroes' | 'silent-skits' | 'smart-mix' | 'apex-cinema';

interface DailyLaneMeta {
  id: DailyLaneId;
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
  voiceName: string;
  captionStyle: string;
  visualStyle: string;
  fullAnimatedVideo: boolean;
}

interface DailyDestinations {
  readyToPostQueue: boolean;
  tiktokDirect: boolean;
  youtubeShortsDirect: boolean;
  webhookAutoPublish: boolean;
}

interface DailyAutopilotConfigState {
  ownerId: string;
  handle: string;
  enabled: boolean;
  lane: DailyLaneId;
  scheduleTime: string;
  timezone: string;
  frequency: 1 | 2;
  destinations: DailyDestinations;
  /** Only holds a newly typed webhook; server never returns the saved one. */
  webhookUrl: string;
  webhookConfigured?: boolean;
  webhookUrlMasked?: string;
  creditsAvailableSnapshot: number;
  lastPausedReason: string;
  smartMixCursor: number;
  usedTitles: string[];
  lastRunAtIso: string;
  updatedAtIso: string;
}

interface ConnectionAndStorageStatus {
  storageMode: 'storage_bucket' | 'local_renders_public_fallback';
  storageProvider?: 's3_r2' | 'gcs' | 'temporary_fallback';
  storageLabel: string;
  storageBadgeText?: 'Permanent Cloud Storage Active' | 'Temporary Fallback (60m)';
  storageBucketConfigured: boolean;
  permanentConfigured?: boolean;
  permanentVerified?: boolean;
  ttlMinutes?: number | null;
  missingEnvNames?: string[];
  presentEnvNames?: string[];
  verificationDetail?: string;
  tiktokDirectConnected: boolean;
  youtubeShortsDirectConnected: boolean;
  webhookConnected: boolean;
  cronSecretConfigured: boolean;
}

export interface AutopilotRunLogRecord {
  id: string;
  ownerId: string;
  status: 'completed' | 'missing_media' | 'upload_failed' | 'failed' | 'paused_low_credits' | 'running' | 'skipped_duplicate';
  lane: DailyLaneId;
  resolvedLane: 'animal-heroes' | 'silent-skits' | 'apex-cinema';
  title: string;
  topic: string;
  mp4_url: string;
  cover_url: string;
  retry_upload_filename?: string;
  storage_mode: 'storage_bucket' | 'local_renders_public_fallback';
  credits_used: number;
  duration_sec?: number;
  end_card_context?: 'free-trial' | 'autopilot-promo' | 'story-default' | 'paid-clean' | 'none';
  end_card_applied?: boolean;
  created_at: string;
  completed_at?: string;
  error?: string;
  trigger: 'cron' | 'manual' | 'unknown';
  trigger_source?: 'scheduled' | 'manual' | 'cron';
  media_url?: string;
  size?: number;
  share_caption: string;
  shared_platforms: string[];
  vault_source: 'preset' | 'ai_idea_generator' | 'import';
  media_id?: string;
  size_bytes?: number;
  downloadable?: boolean;
  media_status?: 'ready' | 'missing' | 'missing_media' | 'upload_failed';
  description?: string;
  hashtags?: string[];
  imported?: boolean;
  make_dispatch_status?: 'sending' | 'sent' | 'failed' | 'unknown';
  make_sent_at?: string;
  make_dispatch_error?: string;
  make_dispatch_reset_at?: string;
  make_dispatch_reset_count?: number;
  make_dispatch_updated_at?: string;
}


interface CronDryRunResult {
  success: boolean;
  dryRun: true;
  authMethod: string;
  cronSecretConfigured: boolean;
  cronAuthReady: boolean;
  lane: DailyLaneId;
  laneCode: string;
  resolvedLane: string;
  laneName: string;
  nominalLaneCredits: number;
  paidCreditsUsed: number;
  webhookSent: boolean;
  queueMutation: boolean;
  topicPreview: { title: string; topic: string; vaultSource: string; vaultExhausted: boolean };
  destinations: Record<string, boolean>;
  schedule: { enabled: boolean; scheduleTime: string; timezone: string; frequency: number; handle: string; dateKey: string };
  creditsCheck: { ownerUnlimited: boolean; availableCredits: number | null; requiredCredits: number; allowed: boolean; creditsUsed: number };
  dedupe: { duplicateInAutopilotRuns: boolean; checkedPastRunsCount: number };
  uploadGuard: { blockedPlatforms: string[]; allowedPlatforms: string[] };
}

interface AutopilotDailyControlCenterProps {
  user: User | null;
  userProfile: UserProfileDoc | null;
  ownerUnlimited?: boolean;
  defaultWebhookUrl?: string;
  onRefreshProfile?: () => Promise<void>;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const DEFAULT_LANES: Record<DailyLaneId, DailyLaneMeta> = {
  'animal-heroes': {
    id: 'animal-heroes',
    code: 'A',
    name: 'Wholesome History: Moments That Melt You',
    shortName: 'Wholesome History',
    subtitle: '60–70s · 3D Pixar/Disney · Zephyr Warm VO · Purple Pill · Symphony 20%',
    details:
      'Locked expressive cartoon character, "Did you know...?" 2s hook, fast emotional beats, surprise return ending & silent 2s end card. Ready Queue · Pending Owner Approval.',
    creditCost: 12,
    creditCostLabel: '12 credits / video',
    voiceoverEnabled: true,
    captionsEnabled: true,
    sfxEnabled: true,
    voiceName: 'Zephyr',
    captionStyle: 'purple-pill-karaoke',
    visualStyle: '3D Animated Feature',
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
    creditCost: 50,
    creditCostLabel: '50 credits / video (2 × 25 cr)',
    voiceoverEnabled: false,
    captionsEnabled: false,
    sfxEnabled: true,
    voiceName: 'Kore',
    captionStyle: 'none',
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
      'Cold open life-or-death → visceral escalation → climax title card with tension risers & bold high-contrast captions.',
    creditCost: 12,
    creditCostLabel: '12 credits / video',
    voiceoverEnabled: true,
    captionsEnabled: true,
    sfxEnabled: true,
    voiceName: 'Fenrir',
    captionStyle: 'purple-pill-karaoke',
    visualStyle: '8K Photorealistic Cinema',
    fullAnimatedVideo: false,
  },
};

const DEFAULT_CONFIG: DailyAutopilotConfigState = {
  ownerId: 'preview',
  handle: '@the1storyteller4you',
  enabled: false,
  lane: 'smart-mix',
  scheduleTime: '22:30',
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
  updatedAtIso: '',
};

const TIMEZONE_OPTIONS = [
  { value: 'America/New_York', label: 'Eastern Time (America/New_York)' },
  { value: 'America/Chicago', label: 'Central Time (America/Chicago)' },
  { value: 'America/Denver', label: 'Mountain Time (America/Denver)' },
  { value: 'America/Los_Angeles', label: 'Pacific Time (America/Los_Angeles)' },
  { value: 'UTC', label: 'UTC' },
  { value: 'Europe/London', label: 'London (Europe/London)' },
  { value: 'Europe/Paris', label: 'Paris (Europe/Paris)' },
  { value: 'Asia/Tokyo', label: 'Tokyo (Asia/Tokyo)' },
];

const LANE_ORDER: DailyLaneId[] = [
  'animal-heroes',
  'silent-skits',
  'smart-mix',
  'apex-cinema',
];

function resolvePreviewConcreteLane(
  lane: DailyLaneId,
  smartMixCursor: number
): 'animal-heroes' | 'silent-skits' | 'apex-cinema' {
  if (lane !== 'smart-mix') return lane;
  const rot: Array<'animal-heroes' | 'silent-skits' | 'apex-cinema'> = [
    'animal-heroes',
    'silent-skits',
    'apex-cinema',
  ];
  const dayIdx = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
  return rot[(dayIdx + smartMixCursor) % rot.length];
}

function formatRunDate(iso?: string): string {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AutopilotDailyControlCenter: React.FC<AutopilotDailyControlCenterProps> = ({
  user,
  userProfile,
  ownerUnlimited = false,
  defaultWebhookUrl = '',
  onRefreshProfile,
  onShowToast,
}) => {
  const [config, setConfig] = useState<DailyAutopilotConfigState>(DEFAULT_CONFIG);
  const [lanes, setLanes] = useState<Record<DailyLaneId, DailyLaneMeta>>(DEFAULT_LANES);
  const [status, setStatus] = useState<ConnectionAndStorageStatus>({
    storageMode: 'local_renders_public_fallback',
    storageProvider: 'temporary_fallback',
    storageLabel: 'Local Studio Storage Active',
    storageBadgeText: 'Temporary Fallback (60m)',
    storageBucketConfigured: false,
    permanentConfigured: false,
    permanentVerified: false,
    ttlMinutes: 60,
    missingEnvNames: [],
    tiktokDirectConnected: false,
    youtubeShortsDirectConnected: false,
    webhookConnected: false,
    cronSecretConfigured: false,
  });
  const [runs, setRuns] = useState<UnifiedAutopilotVideoRecord[]>([]);
  const [readyQueue, setReadyQueue] = useState<UnifiedAutopilotVideoRecord[]>([]);
  const [serverOwnerUnlimited, setServerOwnerUnlimited] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [showRunConfirmModal, setShowRunConfirmModal] = useState(false);
  const [runningManual, setRunningManual] = useState(false);
  const [previewRun, setPreviewRun] = useState<UnifiedAutopilotVideoRecord | null>(null);
  const [copiedRunId, setCopiedRunId] = useState<string | null>(null);
  const [mediaStatusMap, setMediaStatusMap] = useState<Record<string, MediaAvailabilityResult>>({});
  const [checkingMedia, setCheckingMedia] = useState(false);
  const [downloadingRunId, setDownloadingRunId] = useState<string | null>(null);
  const [rerenderingRunId, setRerenderingRunId] = useState<string | null>(null);
  const [retryingUploadRunId, setRetryingUploadRunId] = useState<string | null>(null);
  const [retryUploadFilenameMap, setRetryUploadFilenameMap] = useState<Record<string, string>>({});
  const [rerenderErrorMap, setRerenderErrorMap] = useState<Record<string, string>>({});
  const [syncingRelink, setSyncingRelink] = useState(false);
  const [relinkResult, setRelinkResult] = useState<{ dryRun: boolean; scanned: number; scannedObjects: number; relinkedCount: number; wouldRelinkCount: number; stillMissingCount: number; ambiguousCount: number; headFailedCount: number; stillMissingTitles: string[] } | null>(null);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importTitle, setImportTitle] = useState('');
  const [importCaption, setImportCaption] = useState('');
  const [importDescription, setImportDescription] = useState('');
  const [importHashtags, setImportHashtags] = useState('');
  const [importingMp4, setImportingMp4] = useState(false);
  const [sendingMakeRunId, setSendingMakeRunId] = useState<string | null>(null);
  const [confirmMakeRunId, setConfirmMakeRunId] = useState<string | null>(null);
  const [resettingMakeRunId, setResettingMakeRunId] = useState<string | null>(null);
  const [confirmResetMakeRunId, setConfirmResetMakeRunId] = useState<string | null>(null);
  const [testingCronDryRun, setTestingCronDryRun] = useState(false);
  const [cronDryRunResult, setCronDryRunResult] = useState<CronDryRunResult | null>(null);
  const [cronDryRunError, setCronDryRunError] = useState('');

  const isOwner = Boolean(user && user.emailVerified && isOwnerAdminEmail(user.email));
  const effectiveOwnerUnlimited = Boolean(isOwner && (ownerUnlimited || serverOwnerUnlimited));
  const creditsRemaining = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : config.creditsAvailableSnapshot;

  const activeConcreteLane = useMemo(
    () => resolvePreviewConcreteLane(config.lane, config.smartMixCursor || 0),
    [config.lane, config.smartMixCursor]
  );
  const activeLaneMeta = lanes[activeConcreteLane] || DEFAULT_LANES[activeConcreteLane];
  const nextRunCreditCost = activeLaneMeta.creditCost;
  const isLowCredits = effectiveOwnerUnlimited
    ? false
    : Boolean(user && creditsRemaining < nextRunCreditCost);

  const loadDailyState = useCallback(async () => {
    setLoading(true);
    try {
      const headers: Record<string, string> = {};
      if (user) {
        const token = await user.getIdToken().catch(() => '');
        if (token) headers.Authorization = `Bearer ${token}`;
      } else {
        setServerOwnerUnlimited(false);
      }

      const cfgRes = await fetch('/api/autopilot/daily-config', { headers });
      const cfgData = await cfgRes.json().catch(() => null);
      if (cfgRes.ok && cfgData?.success) {
        setServerOwnerUnlimited(Boolean(cfgData.ownerUnlimited && cfgData.isOwner));
        if (cfgData.lanes) setLanes(cfgData.lanes);
        if (cfgData.status) setStatus(cfgData.status);
        if (cfgData.config) {
          setConfig({
            ...DEFAULT_CONFIG,
            ...cfgData.config,
            webhookUrl: cfgData.config.webhookUrl || '',
          });
          setHasUnsavedChanges(false);
        }
      }

      if (user && headers.Authorization) {
        const [runsRes, ownerCostSnap, channelRunsList, localDrafts] = await Promise.all([
          fetch('/api/autopilot/runs', { headers }).catch(() => null),
          isOwner ? fetchOwnerCostSnapshot().catch(() => null) : Promise.resolve(null),
          (async () => {
            try {
              const chs = await listUserChannels(user.uid);
              const collected: Array<AutopilotRunDoc & { channelName?: string }> = [];
              await Promise.all(
                chs.slice(0, 6).map(async (ch) => {
                  const list = await listChannelRuns(user.uid, ch.id).catch(() => []);
                  for (const item of list) {
                    collected.push({ ...item, channelName: ch.channelName });
                  }
                })
              );
              return collected;
            } catch {
              return [] as Array<AutopilotRunDoc & { channelName?: string }>;
            }
          })(),
          loadAllDraftsAsync().catch(() => [] as DraftProject[]),
        ]);
        const runsData = runsRes ? await runsRes.json().catch(() => null) : null;
        if (runsRes?.ok && runsData?.success) {
          if (typeof runsData.ownerUnlimited === 'boolean') {
            setServerOwnerUnlimited(Boolean(runsData.ownerUnlimited && runsData.isOwner));
          }
          if (runsData.storageStatus) setStatus(runsData.storageStatus);
        }

        const serverRuns: AutopilotRunLogRecord[] = Array.isArray(runsData?.runs)
          ? runsData.runs
          : [];
        const mergedAll = mergeAutopilotAndApexVideos({
          serverRuns,
          exportedVideos: ownerCostSnap?.exportedVideos || [],
          channelRuns: channelRunsList,
          drafts: localDrafts,
        });
        setRuns(mergedAll);
        setReadyQueue(
          mergedAll.filter(
            (r) =>
              r.status === 'completed' &&
              /^https:\/\//i.test(r.mp4_url || '') &&
              !/tmpfiles\.org/i.test(r.mp4_url || '') &&
              Number(r.size_bytes || 0) > 0 &&
              (r.media_status === 'ready' || r.downloadable === true) &&
              (!Array.isArray(r.shared_platforms) || r.shared_platforms.length === 0)
          )
        );
        return { mergedAll, channelRunsList };
      } else {
        setRuns([]);
        setReadyQueue([]);
      }
    } catch {
      // Non-fatal load failure; defaults remain visible
    } finally {
      setLoading(false);
    }
  }, [user, isOwner, defaultWebhookUrl]);

  useEffect(() => {
    void loadDailyState();
  }, [loadDailyState]);

  // Verify every MP4 URL in Ready-to-Post Queue & Runs History (HEAD / size > 0)
  useEffect(() => {
    const urls = [...readyQueue, ...runs]
      .map((r) => r.mp4_url)
      .filter((u): u is string => Boolean(u && u.trim()));
    if (urls.length === 0) {
      setMediaStatusMap({});
      setCheckingMedia(false);
      return;
    }
    let cancelled = false;
    setCheckingMedia(true);
    void checkMediaBatch(urls)
      .then((results) => {
        if (!cancelled) setMediaStatusMap(results);
      })
      .finally(() => {
        if (!cancelled) setCheckingMedia(false);
      });
    return () => {
      cancelled = true;
    };
  }, [readyQueue, runs]);

  const handleDownloadRunMp4 = async (run: AutopilotRunLogRecord) => {
    const mp4Url = (run.mp4_url || '').trim();
    if (!mp4Url) {
      onShowToast?.(MISSING_VIDEO_ERROR_MESSAGE, 'error');
      return;
    }
    setDownloadingRunId(run.id);
    try {
      const safeFilename = sanitizeMediaFilename(run.title || run.id, 'mp4');
      const res = await downloadMediaFile(mp4Url, safeFilename);
      const sz = formatBytesCompact(res.sizeBytes || mediaStatusMap[mp4Url]?.sizeBytes);
      onShowToast?.(
        `Downloading ${res.filename}${sz ? ` (${sz})` : ''}!`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || MISSING_VIDEO_ERROR_MESSAGE;
      if (msg.toLowerCase().includes('missing') || msg.toLowerCase().includes('re-render')) {
        setMediaStatusMap((prev) => ({
          ...prev,
          [mp4Url]: { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE },
        }));
      }
      onShowToast?.(msg, 'error');
    } finally {
      setDownloadingRunId(null);
    }
  };

  // If a long synchronous /api/cron/autopilot request drops at the proxy while the server finishes
  // encoding FFmpeg, poll /api/autopilot/runs for up to 90s to detect the newly persisted MP4.
  const pollForCompletedDailyRun = async (
    token: string,
    startedAtMs: number,
    previousRunIds: Set<string>,
    rerenderTargetId?: string,
    previousMp4Url?: string
  ): Promise<AutopilotRunLogRecord | null> => {
    const deadline = Date.now() + 90_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const checkRes = await fetch('/api/autopilot/runs', {
          cache: 'no-store',
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!checkRes.ok) continue;
        const checkData = await checkRes.json().catch(() => null);
        const list: AutopilotRunLogRecord[] = Array.isArray(checkData?.runs) ? checkData.runs : [];
        if (rerenderTargetId) {
          const updated = list.find((r) => r.id === rerenderTargetId);
          if (
            updated &&
            updated.mp4_url &&
            updated.mp4_url !== previousMp4Url &&
            updated.status !== 'failed'
          ) {
            return updated;
          }
        }
        const newer = list.find((r) => {
          if (previousRunIds.has(r.id)) return false;
          const created = Date.parse(r.created_at || '');
          return !Number.isNaN(created) && created >= startedAtMs - 10_000;
        });
        if (newer) return newer;
      } catch {
        // transient network blip; keep polling until deadline
      }
    }
    return null;
  };

  const handleRerenderDailyRun = async (run: AutopilotRunLogRecord) => {
    if (!user || !isOwner) {
      onShowToast?.('Only the verified workspace owner can re-render Autopilot episodes.', 'error');
      return;
    }
    if (rerenderingRunId || runningManual) return;
    setRerenderingRunId(run.id);
    setRerenderErrorMap((prev) => {
      if (!prev[run.id]) return prev;
      const next = { ...prev };
      delete next[run.id];
      return next;
    });
    const startedAtMs = Date.now();
    const previousIds = new Set(runs.map((r) => r.id));
    let token = '';
    try {
      token = await user.getIdToken();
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
          creditsAvailable: creditsRemaining,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        if (res.status >= 502 && res.status <= 504 && token) {
          onShowToast?.('Re-render still finishing on server — syncing status...', 'info');
          const recovered = await pollForCompletedDailyRun(
            token,
            startedAtMs,
            previousIds,
            run.id,
            run.mp4_url
          );
          if (recovered && recovered.status !== 'failed') {
            onShowToast?.(
              `Re-rendered "${recovered.title}" for FREE (0 extra credits) — ready to preview & download!`,
              'success'
            );
            setPreviewRun(null);
            await Promise.all([loadDailyState(), onRefreshProfile?.()]);
            return;
          }
        }
        if (data.retryUploadFilename) {
          setRetryUploadFilenameMap((prev) => ({
            ...prev,
            [run.id]: String(data.retryUploadFilename),
          }));
        }
        throw new Error(data.error || `Re-render failed (HTTP ${res.status}).`);
      }
      onShowToast?.(
        `Re-rendered "${data.run?.title || run.title}" for FREE (0 extra credits) — ready to preview & download!`,
        'success'
      );
      setPreviewRun(null);
      await Promise.all([loadDailyState(), onRefreshProfile?.()]);
    } catch (err: any) {
      // If fetch threw a network/connection drop while server kept rendering, poll before failing
      if (token && err instanceof TypeError) {
        onShowToast?.('Connection paused while finishing MP4 — polling server status...', 'info');
        const recovered = await pollForCompletedDailyRun(
          token,
          startedAtMs,
          previousIds,
          run.id,
          run.mp4_url
        );
        if (recovered && recovered.status !== 'failed') {
          onShowToast?.(
            `Re-rendered "${recovered.title}" for FREE (0 extra credits) — ready to preview & download!`,
            'success'
          );
          setPreviewRun(null);
          await Promise.all([loadDailyState(), onRefreshProfile?.()]);
          return;
        }
      }
      const errMsg = err?.message || 'Re-render failed on the server. Please click Retry.';
      setRerenderErrorMap((prev) => ({ ...prev, [run.id]: errMsg }));
      onShowToast?.(errMsg, 'error');
    } finally {
      setRerenderingRunId(null);
    }
  };


  const handleSyncRelinkR2 = async (dryRun = false) => {
    if (!user || !isOwner || syncingRelink) return;
    setSyncingRelink(true);
    try {
      const token = await user.getIdToken();
      const seen = new Set<string>();
      const candidates = [...readyQueue, ...runs]
        .filter((r) => {
          if (seen.has(r.id)) return false;
          seen.add(r.id);
          return true;
        })
        .map((r) => ({
          id: r.id,
          title: r.title,
          mp4_url: r.mp4_url || '',
          media_id: r.media_id,
          retry_upload_filename: r.retry_upload_filename,
          shared_platforms: r.shared_platforms || [],
          created_at: r.created_at,
          completed_at: r.completed_at,
          size_bytes: r.size_bytes,
          mediaAvailable: r.mp4_url ? mediaStatusMap[r.mp4_url]?.available : false,
        }));
      const res = await fetch('/api/owner/relink-r2-episodes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ candidates, dryRun }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Relink failed (HTTP ${res.status}).`);
      }
      setRelinkResult({
        dryRun: Boolean(data.dryRun),
        scanned: Number(data.scanned || 0),
        scannedObjects: Number(data.scannedObjects || 0),
        relinkedCount: Number(data.relinkedCount || 0),
        wouldRelinkCount: Number(data.wouldRelinkCount || 0),
        stillMissingCount: Number(data.stillMissingCount || 0),
        ambiguousCount: Number(data.ambiguousCount || 0),
        headFailedCount: Number(data.headFailedCount || 0),
        stillMissingTitles: Array.isArray(data.stillMissing) ? data.stillMissing.map((x: any) => String(x.title || x.id || '')).filter(Boolean).slice(0, 8) : [],
      });
      onShowToast?.(
        dryRun
          ? `R2 dry-run: ${data.scannedObjects} objects, would relink ${data.wouldRelinkCount}, still missing ${data.stillMissingCount} (0 credits, no changes).`
          : `Sync / Relink R2: scanned ${data.scanned}, relinked ${data.relinkedCount}, still missing ${data.stillMissingCount} (0 credits).`,
        (dryRun ? data.wouldRelinkCount : data.relinkedCount) > 0 ? 'success' : 'info'
      );
      if (!dryRun) {
        const loaded = await loadDailyState();
        // Persist relinked media into Firestore Episode Queue records too.
        const relinkedIds = new Set((Array.isArray(data.relinked) ? data.relinked : []).map((x: any) => String(x.id || '')));
        const relinkedTitles = new Set((Array.isArray(data.relinked) ? data.relinked : []).map((x: any) => String(x.title || '').trim().toLowerCase()));
        if (loaded && user) {
          for (const channelRun of loaded.channelRunsList) {
            if (!relinkedIds.has(channelRun.id) && !relinkedTitles.has(String(channelRun.title || '').trim().toLowerCase())) continue;
            const serverRecord = loaded.mergedAll.find(
              (r) => r.id === channelRun.id || r.title.trim().toLowerCase() === String(channelRun.title || '').trim().toLowerCase()
            );
            if (!serverRecord?.mp4_url) continue;
            await backfillReconciledEpisodeRun(user.uid, channelRun.channelId, {
              ...channelRun,
              videoUrl: serverRecord.mp4_url,
              coverUrl: serverRecord.cover_url || channelRun.coverUrl || '',
              mediaId: serverRecord.media_id,
              serverRunId: serverRecord.id,
              sizeBytes: serverRecord.size_bytes,
              mediaStatus: 'ready',
              reconciledAtIso: new Date().toISOString(),
            }).catch(() => undefined);
          }
        }
      }
    } catch (err: any) {
      onShowToast?.(err?.message || 'Relink failed.', 'error');
    } finally {
      setSyncingRelink(false);
    }
  };

  const handleImportMp4 = async () => {
    if (!user || !isOwner || importingMp4) return;
    if (!importFile) {
      onShowToast?.('Choose an MP4 file to import first.', 'error');
      return;
    }
    if (importFile.type && importFile.type !== 'video/mp4') {
      onShowToast?.('Import requires an MP4 file.', 'error');
      return;
    }
    setImportingMp4(true);
    try {
      const token = await user.getIdToken();
      const title = importTitle.trim() || importFile.name.replace(/\.mp4$/i, '');
      const res = await fetch('/api/owner/import-mp4', {
        method: 'POST',
        headers: {
          'Content-Type': 'video/mp4',
          Authorization: `Bearer ${token}`,
          'x-loopreel-title': encodeURIComponent(title),
          'x-loopreel-caption': encodeURIComponent(importCaption.trim()),
          'x-loopreel-description': encodeURIComponent(importDescription.trim()),
          'x-loopreel-hashtags': encodeURIComponent(importHashtags.trim()),
        },
        body: importFile,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Import failed (HTTP ${res.status}).`);
      }
      onShowToast?.(`Imported "${data.run?.title || title}" to Ready Queue (0 credits).`, 'success');
      setImportFile(null);
      setImportTitle('');
      setImportCaption('');
      setImportDescription('');
      setImportHashtags('');
      await loadDailyState();
    } catch (err: any) {
      onShowToast?.(err?.message || 'Import failed.', 'error');
    } finally {
      setImportingMp4(false);
    }
  };

  const handleRetryUploadOnlyRun = async (run: AutopilotRunLogRecord, filename: string) => {
    if (!filename || retryingUploadRunId) return;
    setRetryingUploadRunId(run.id);
    try {
      const res = await fetch('/api/media/retry-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename,
          runId: run.id,
          title: run.title,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Retry upload failed (HTTP ${res.status}).`);
      }
      setRerenderErrorMap((prev) => {
        const next = { ...prev };
        delete next[run.id];
        return next;
      });
      setRetryUploadFilenameMap((prev) => {
        const next = { ...prev };
        delete next[run.id];
        return next;
      });
      onShowToast?.(
        `Uploaded "${run.title}" to permanent cloud storage — ready to download!`,
        'success'
      );
      await loadDailyState();
    } catch (err: any) {
      const msg = err?.message || 'Retry upload failed.';
      setRerenderErrorMap((prev) => ({ ...prev, [run.id]: msg }));
      onShowToast?.(msg, 'error');
    } finally {
      setRetryingUploadRunId(null);
    }
  };

  const persistConfig = async (
    nextConfig: DailyAutopilotConfigState,
    toastMessage?: string
  ) => {
    if (!user) {
      onShowToast?.('Sign in with Google below to save Daily Autopilot settings.', 'info');
      return;
    }
    setSaving(true);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/autopilot/daily-config', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          handle: nextConfig.handle,
          enabled: nextConfig.enabled,
          lane: nextConfig.lane,
          scheduleTime: nextConfig.scheduleTime,
          timezone: nextConfig.timezone,
          frequency: nextConfig.frequency,
          destinations: nextConfig.destinations,
          ...(nextConfig.webhookUrl.trim()
            ? { webhookUrl: nextConfig.webhookUrl.trim() }
            : {}),
          creditsAvailableSnapshot: creditsRemaining,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || `Failed to save Autopilot settings (HTTP ${res.status})`);
      }
      setConfig({
        ...data.config,
        // Server masks the webhook URL; if the user just typed one and the
        // save succeeded, keep the Configured badge even if a stale
        // instance answered without webhookConfigured.
        webhookConfigured:
          Boolean(data.config?.webhookConfigured) ||
          Boolean(nextConfig.webhookUrl.trim()),
        webhookUrl: '',
      });
      if (typeof data.ownerUnlimited === 'boolean') {
        setServerOwnerUnlimited(Boolean(data.ownerUnlimited && data.isOwner));
      }
      if (data.status) setStatus(data.status);
      setHasUnsavedChanges(false);
      onShowToast?.(toastMessage || 'Daily Autopilot settings saved!', 'success');
    } catch (err: any) {
      onShowToast?.(err?.message || 'Could not save Daily Autopilot settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleEnabled = async () => {
    const nextEnabled = !config.enabled;
    const nextConfig: DailyAutopilotConfigState = {
      ...config,
      enabled: nextEnabled,
      lastPausedReason: nextEnabled ? '' : config.lastPausedReason,
    };
    setConfig(nextConfig);
    if (user) {
      await persistConfig(
        nextConfig,
        nextEnabled
          ? `Autopilot ACTIVE for ${nextConfig.handle} (${nextConfig.scheduleTime} ${nextConfig.timezone}).`
          : 'Autopilot paused. Scheduled cron runs will skip until resumed.'
      );
    } else {
      setHasUnsavedChanges(true);
      onShowToast?.('Sign in with Google to activate cloud Daily Autopilot.', 'info');
    }
  };

  const handleConfirmedRunNow = async () => {
    if (!user || !isOwner) {
      onShowToast?.(
        'Only the verified workspace owner can trigger manual Autopilot runs.',
        'error'
      );
      setShowRunConfirmModal(false);
      return;
    }
    if (!effectiveOwnerUnlimited && isLowCredits) {
      onShowToast?.(
        `Insufficient credits (${creditsRemaining} available, need ${nextRunCreditCost} cr).`,
        'error'
      );
      setShowRunConfirmModal(false);
      return;
    }

    setRunningManual(true);
    const startedAtMs = Date.now();
    const previousIds = new Set(runs.map((r) => r.id));
    let token = '';
    try {
      token = await user.getIdToken();
      const res = await fetch('/api/cron/autopilot', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          manualRun: true,
          lane: config.lane,
          creditsAvailable: creditsRemaining,
        }),
      });
      const data = await res.json().catch(() => ({}));
      setShowRunConfirmModal(false);

      if (!res.ok || !data.success) {
        if (res.status >= 502 && res.status <= 504 && token) {
          onShowToast?.('Autopilot render still finishing on server — polling Ready Queue...', 'info');
          const recovered = await pollForCompletedDailyRun(token, startedAtMs, previousIds);
          if (recovered && recovered.status !== 'failed') {
            onShowToast?.(
              `Autopilot rendered "${recovered.title}" — added to Ready-to-Post Queue!`,
              'success'
            );
            await Promise.all([loadDailyState(), onRefreshProfile?.()]);
            return;
          }
        }
        if (data.paused) {
          onShowToast?.(data.error || 'Autopilot auto-paused due to low credits.', 'error');
        } else {
          onShowToast?.(data.error || `Autopilot run failed (HTTP ${res.status}).`, 'error');
        }
        await loadDailyState();
        return;
      }

      onShowToast?.(
        data.unlimitedCredits
          ? `Autopilot rendered "${data.run?.title || 'Episode'}" (${data.run?.credits_used || 0} cr nominal · ∞ Owner Unlimited) — added to Ready-to-Post Queue!`
          : `Autopilot rendered "${data.run?.title || 'Episode'}" (${data.run?.credits_used || 0} cr) — added to Ready-to-Post Queue!`,
        'success'
      );
      await Promise.all([loadDailyState(), onRefreshProfile?.()]);
    } catch (err: any) {
      setShowRunConfirmModal(false);
      if (token && err instanceof TypeError) {
        onShowToast?.('Connection paused while finishing MP4 — polling Ready Queue...', 'info');
        const recovered = await pollForCompletedDailyRun(token, startedAtMs, previousIds);
        if (recovered && recovered.status !== 'failed') {
          onShowToast?.(
            `Autopilot rendered "${recovered.title}" — added to Ready-to-Post Queue!`,
            'success'
          );
          await Promise.all([loadDailyState(), onRefreshProfile?.()]);
          return;
        }
      }
      onShowToast?.(err?.message || 'Autopilot run failed.', 'error');
    } finally {
      setRunningManual(false);
    }
  };



  const handleTestCronDryRun = async () => {
    if (!user || !isOwner || testingCronDryRun) return;
    setTestingCronDryRun(true);
    setCronDryRunError('');
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/owner/cron-dry-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ lane: config.lane, creditsAvailable: creditsRemaining }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || data.dryRun !== true) {
        throw new Error(data.error || `Cron dry-run failed (HTTP ${res.status}).`);
      }
      setCronDryRunResult(data as CronDryRunResult);
      onShowToast?.('Cron dry-run PASS — no render, post, spend, or queue change.', 'success');
    } catch (err: any) {
      setCronDryRunResult(null);
      setCronDryRunError(err?.message || 'Cron dry-run failed.');
      onShowToast?.(err?.message || 'Cron dry-run failed.', 'error');
    } finally {
      setTestingCronDryRun(false);
    }
  };

  const handleSendToMake = async (run: AutopilotRunLogRecord) => {
    if (!user || !isOwner || sendingMakeRunId) return;
    if (run.make_dispatch_status === 'sent' || run.make_dispatch_status === 'unknown') return;
    if (confirmMakeRunId !== run.id) {
      setConfirmMakeRunId(run.id);
      onShowToast?.(`Tap Confirm Send to dispatch "${run.title}" to Make/Buffer once.`, 'info');
      return;
    }
    setSendingMakeRunId(run.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/owner/send-to-make', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ runId: run.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Send to Make failed (HTTP ${res.status}).`);
      }
      onShowToast?.(`Sent "${run.title}" to Make/Buffer once. Duplicate sends are blocked.`, 'success');
      setConfirmMakeRunId(null);
      await loadDailyState();
    } catch (err: any) {
      onShowToast?.(err?.message || 'Send to Make/Buffer failed.', 'error');
      setConfirmMakeRunId(null);
      await loadDailyState().catch(() => undefined);
    } finally {
      setSendingMakeRunId(null);
    }
  };


  const handleResetMakeDispatch = async (run: AutopilotRunLogRecord) => {
    if (!user || !isOwner || resettingMakeRunId) return;
    if (!['sent', 'unknown', 'failed'].includes(String(run.make_dispatch_status || ''))) return;
    if (confirmResetMakeRunId !== run.id) {
      setConfirmResetMakeRunId(run.id);
      onShowToast?.(
        `Warning: only reset "${run.title}" after verifying the Make queue and destination posts contain no duplicates. Tap Confirm Reset to allow one re-send.`,
        'info'
      );
      return;
    }
    setResettingMakeRunId(run.id);
    try {
      const token = await user.getIdToken();
      const res = await fetch('/api/owner/reset-make-dispatch', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ runId: run.id, confirmVerifiedNoDuplicates: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Reset Make dispatch failed (HTTP ${res.status}).`);
      }
      onShowToast?.(
        `Make dispatch reset for "${run.title}". One re-send is allowed; duplicate protection resumes after re-send.`,
        'success'
      );
      setConfirmResetMakeRunId(null);
      setConfirmMakeRunId(null);
      await loadDailyState();
    } catch (err: any) {
      onShowToast?.(err?.message || 'Reset Make dispatch failed.', 'error');
      setConfirmResetMakeRunId(null);
      await loadDailyState().catch(() => undefined);
    } finally {
      setResettingMakeRunId(null);
    }
  };

  const renderSendToMakeButton = (run: AutopilotRunLogRecord, isMissing: boolean, isVerifying: boolean) => {
    if (!isOwner || run.status !== 'completed') return null;
    const sent = run.make_dispatch_status === 'sent';
    const unknown = run.make_dispatch_status === 'unknown';
    const sending = sendingMakeRunId === run.id || run.make_dispatch_status === 'sending';
    const confirming = confirmMakeRunId === run.id;
    const disabled = isMissing || isVerifying || sent || unknown || sending || Boolean(sendingMakeRunId);
    const canReset = ['sent', 'unknown', 'failed'].includes(String(run.make_dispatch_status || ''));
    const resetting = resettingMakeRunId === run.id;
    const confirmingReset = confirmResetMakeRunId === run.id;
    return (
      <>
      <button
        type="button"
        data-testid={`send-to-make-btn-${run.id}`}
        disabled={disabled}
        title={
          sent
            ? 'Already sent to Make/Buffer — duplicate blocked'
            : unknown
            ? 'Previous dispatch outcome unknown — check Make queue'
            : 'Dispatch this Ready MP4 to the saved Make/Buffer webhook once'
        }
        onClick={() => void handleSendToMake(run)}
        className="px-2.5 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
      >
        {sending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Webhook className="w-3 h-3" />}
        <span>
          {sent
            ? 'Sent to Make'
            : unknown
            ? 'Make Status Unknown'
            : sending
            ? 'Sending...'
            : confirming
            ? 'Confirm Send to Make'
            : run.make_dispatch_status === 'failed'
            ? 'Retry Send to Make/Buffer'
            : 'Send to Make/Buffer'}
        </span>
      </button>
      {canReset && (
        <button
          type="button"
          data-testid={`reset-make-dispatch-btn-${run.id}`}
          disabled={resetting || Boolean(resettingMakeRunId) || sending}
          title="Only reset after verifying Make queue and destination posts contain no duplicates"
          onClick={() => void handleResetMakeDispatch(run)}
          className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 disabled:opacity-50 text-amber-300 border border-amber-500/40 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
        >
          {resetting ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
          <span>{resetting ? 'Resetting...' : confirmingReset ? 'Confirm Reset — No Duplicates Verified' : 'Reset Make Dispatch'}</span>
        </button>
      )}
      </>
    );
  };

  const handleOneTapShare = async (
    run: AutopilotRunLogRecord,
    platform: 'TikTok' | 'Reels' | 'Shorts'
  ) => {
    const caption =
      run.share_caption ||
      `${run.title} — ${run.topic} #shorts #tiktok #reels`;
    try {
      await navigator.clipboard.writeText(caption);
      setCopiedRunId(`${run.id}_${platform}`);
      setTimeout(() => setCopiedRunId(null), 2000);
    } catch {
      // Clipboard fallback ignored
    }

    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && run.mp4_url) {
      try {
        const absUrl = run.mp4_url.startsWith('/')
          ? `${window.location.origin}${run.mp4_url}`
          : run.mp4_url;
        await navigator.share({
          title: run.title,
          text: caption,
          url: absUrl,
        });
      } catch {
        // User canceled native share sheet; caption is already copied
      }
    }

    if (user) {
      try {
        const token = await user.getIdToken();
        const res = await fetch(`/api/autopilot/runs/${encodeURIComponent(run.id)}/shared`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ platform }),
        });
        if (res.ok) {
          await loadDailyState();
        }
      } catch {
        // Non-fatal
      }
    }

    onShowToast?.(
      `Caption copied for ${platform}! Upload or paste directly into ${platform} (${run.title}).`,
      'success'
    );
  };

  const updateField = <K extends keyof DailyAutopilotConfigState>(
    key: K,
    value: DailyAutopilotConfigState[K]
  ) => {
    setConfig((prev) => ({ ...prev, [key]: value }));
    setHasUnsavedChanges(true);
  };

  const updateDestination = (key: keyof DailyDestinations, value: boolean) => {
    setConfig((prev) => ({
      ...prev,
      destinations: { ...prev.destinations, [key]: value },
    }));
    setHasUnsavedChanges(true);
  };

  return (
    <section
      data-testid="autopilot-daily-control-center"
      className="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-5 shadow-xl overflow-x-hidden"
    >
      {/* Header + Enable/Pause Toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
            <Rocket className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                Daily Autopilot Pipeline
              </h2>
              <span className="text-[11px] font-mono font-bold px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 border border-purple-500/35">
                {config.handle || '@the1storyteller4you'}
              </span>
              <span
                className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-md border ${
                  config.enabled
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : 'bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                {config.enabled ? 'ACTIVE' : 'PAUSED'}
              </span>
              {effectiveOwnerUnlimited && (
                <span
                  data-testid="autopilot-owner-unlimited-badge"
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                >
                  ∞ Owner Unlimited
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Automated daily 9:16 production across True Animal Heroes, Silent Pet Skits, Smart Mix,
              and Apex Cinema Labs.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          <button
            type="button"
            data-testid="autopilot-enable-toggle"
            disabled={saving}
            onClick={() => void handleToggleEnabled()}
            className={`px-3.5 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-60 ${
              config.enabled
                ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 border-amber-400'
            }`}
          >
            {config.enabled ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Pause Autopilot</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current" />
                <span>Enable Autopilot</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void loadDailyState()}
            disabled={loading}
            className="p-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
            title="Refresh Autopilot status"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Low-Credit Auto-Pause Alert (never shown for verified owner unlimited account) */}
      {!effectiveOwnerUnlimited && config.lastPausedReason && (
        <div
          data-testid="autopilot-paused-banner"
          className="p-3.5 rounded-xl bg-red-950/40 border border-red-500/45 flex items-start gap-2.5 text-xs text-red-100"
        >
          <ShieldAlert className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <div className="font-black text-red-300">Autopilot Auto-Paused (Low Credits)</div>
            <p className="text-[11px] text-red-200/90">{config.lastPausedReason}</p>
          </div>
        </div>
      )}

      {/* 1) Content Lane Selector (4 clear cards: A, B, C, D) */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Clapperboard className="w-3.5 h-3.5 text-amber-400" />
            1. Content Lane
          </h3>
          <span className="text-[11px] text-slate-400">
            Existing plan pricing unchanged · Deduped from Viral Story Vault
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {LANE_ORDER.map((laneId) => {
            const meta = lanes[laneId] || DEFAULT_LANES[laneId];
            const selected = config.lane === laneId;
            const isApex = laneId === 'apex-cinema';
            const isSilent = laneId === 'silent-skits';
            const isMix = laneId === 'smart-mix';

            return (
              <button
                key={laneId}
                type="button"
                data-testid={`autopilot-lane-${laneId}`}
                onClick={() => updateField('lane', laneId)}
                className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                  selected
                    ? isApex
                      ? 'bg-amber-500/12 border-amber-400 ring-1 ring-amber-400/50'
                      : isSilent
                      ? 'bg-purple-500/12 border-purple-400 ring-1 ring-purple-400/50'
                      : 'bg-emerald-500/10 border-emerald-400 ring-1 ring-emerald-400/40'
                    : 'bg-slate-950/80 border-slate-800 hover:border-slate-600'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${
                          isApex
                            ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                            : isSilent
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/40'
                            : isMix
                            ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                            : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        }`}
                      >
                        {meta.code}
                      </span>
                      <span className="text-xs sm:text-sm font-black text-white leading-snug">
                        {meta.name}
                      </span>
                    </div>
                    {selected && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    )}
                  </div>

                  <p className="text-[11px] font-semibold text-slate-300">{meta.subtitle}</p>
                  <p className="text-[11px] text-slate-400 leading-relaxed">{meta.details}</p>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80">
                  <span className="text-[11px] font-mono font-bold text-amber-300">
                    {meta.creditCostLabel}
                  </span>
                  <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-400">
                    {!meta.voiceoverEnabled && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-purple-300">
                        <VolumeX className="w-3 h-3" /> Silent + SFX
                      </span>
                    )}
                    {meta.voiceoverEnabled && (
                      <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-slate-300">
                        {meta.voiceName} VO
                      </span>
                    )}
                    {meta.fullAnimatedVideo && (
                      <span className="px-1.5 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-purple-300">
                        True AI
                      </span>
                    )}
                    {isApex && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/35 text-amber-300">
                        IMAX 35mm
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2) Schedule Picker & 3) Destination Toggles */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Schedule Picker */}
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-amber-400" />
              2. Schedule & Cadence
            </h3>
            <span className="text-[10px] font-mono text-slate-500">Idempotency Protected</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                Daily Post Time
              </label>
              <input
                type="time"
                data-testid="autopilot-schedule-time"
                value={config.scheduleTime}
                onChange={(e) => updateField('scheduleTime', e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                Timezone
              </label>
              <select
                data-testid="autopilot-schedule-timezone"
                value={config.timezone}
                onChange={(e) => updateField('timezone', e.target.value)}
                className="w-full bg-slate-900 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
              >
                {TIMEZONE_OPTIONS.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
              Daily Frequency
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="autopilot-frequency-1"
                onClick={() => updateField('frequency', 1)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  config.frequency === 1
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                1× / Day (Recommended)
              </button>
              <button
                type="button"
                data-testid="autopilot-frequency-2"
                onClick={() => updateField('frequency', 2)}
                className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                  config.frequency === 2
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                2× / Day (High Volume)
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1.5">
              Respects 1/day/channel idempotency by default (or 2/day when explicitly selected). Never
              duplicates the same story/platform/date.
            </p>
          </div>
        </div>

        {/* Destination Toggles */}
        <div className="p-4 rounded-xl bg-slate-950/80 border border-slate-800 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
              <Share2 className="w-3.5 h-3.5 text-emerald-400" />
              3. Publishing Destinations
            </h3>
            <span className="text-[10px] font-mono text-slate-500">Honest Status</span>
          </div>

    
      {(cronDryRunResult || cronDryRunError) && (
        <div data-testid="cron-dry-run-result" className={`p-3.5 rounded-xl border text-[11px] space-y-1.5 ${cronDryRunError ? 'bg-red-500/10 border-red-500/35 text-red-200' : 'bg-sky-500/10 border-sky-500/35 text-sky-100'}`}>
          {cronDryRunError ? (
            <div className="font-bold">Cron Dry-Run FAIL: {cronDryRunError}</div>
          ) : cronDryRunResult && (
            <>
              <div className="font-black flex items-center gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" /> Cron Dry-Run PASS · dryRun: true · 0 credits · no render/post/queue mutation</div>
              <div>Lane {cronDryRunResult.laneCode} · {cronDryRunResult.laneName} → resolved {cronDryRunResult.resolvedLane}</div>
              <div>Topic preview: <strong>{cronDryRunResult.topicPreview.title}</strong> — {cronDryRunResult.topicPreview.topic}</div>
              <div>Schedule: {cronDryRunResult.schedule.enabled ? 'Active' : 'Paused'} · {cronDryRunResult.schedule.scheduleTime} {cronDryRunResult.schedule.timezone} · {cronDryRunResult.schedule.frequency}x/day · {cronDryRunResult.schedule.handle}</div>
              <div>Destinations: Ready Queue {cronDryRunResult.destinations.readyToPostQueue ? 'ON' : 'OFF'} · Make/Buffer {cronDryRunResult.destinations.webhookConfigured ? 'Configured' : 'Not configured'}{cronDryRunResult.destinations.webhookAutoPublish ? ' + Auto-Publish ON' : ''} · TikTok Direct {cronDryRunResult.destinations.tiktokDirectConnected ? 'Connected' : 'Not connected'} · YouTube Direct {cronDryRunResult.destinations.youtubeShortsDirectConnected ? 'Connected' : 'Not connected'}</div>
              <div>Credits check: {cronDryRunResult.creditsCheck.ownerUnlimited ? '∞ Owner Unlimited' : `${cronDryRunResult.creditsCheck.availableCredits} available`} · requires {cronDryRunResult.creditsCheck.requiredCredits} cr nominal · allowed {cronDryRunResult.creditsCheck.allowed ? 'YES' : 'NO'} · used 0</div>
              <div>Cron secret configured: {cronDryRunResult.cronSecretConfigured ? 'YES' : 'NO'} · Auth: {cronDryRunResult.authMethod} · Duplicate title: {cronDryRunResult.dedupe.duplicateInAutopilotRuns ? 'YES' : 'NO'} · Upload Guard blocked: {cronDryRunResult.uploadGuard.blockedPlatforms.join(', ') || 'none'}</div>
            </>
          )}
        </div>
      )}

      {/* Ready-to-Post Queue */}
          <label className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-900/90 border border-slate-800 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs font-bold text-white flex items-center gap-1.5 flex-wrap">
                <span>Ready-to-Post Queue</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  Default ON
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                Saves rendered MP4 + caption for 1-tap TikTok, Reels & Shorts sharing.
              </p>
            </div>
            <input
              type="checkbox"
              checked={config.destinations.readyToPostQueue}
              onChange={(e) => updateDestination('readyToPostQueue', e.target.checked)}
              className="mt-1 accent-emerald-500 w-4 h-4 shrink-0"
            />
          </label>

          {/* TikTok Direct API (Honest Connection State) */}
          <div className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5 flex-wrap">
                <span>TikTok Direct API</span>
                <span
                  data-testid="tiktok-direct-status"
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    status.tiktokDirectConnected
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {status.tiktokDirectConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {status.tiktokDirectConnected
                  ? 'Direct TikTok publishing credentials detected.'
                  : 'Requires TIKTOK_ACCESS_TOKEN in server environment. Use Ready-to-Post Queue meanwhile.'}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!status.tiktokDirectConnected}
              checked={status.tiktokDirectConnected && config.destinations.tiktokDirect}
              onChange={(e) => updateDestination('tiktokDirect', e.target.checked)}
              className="mt-1 accent-amber-500 w-4 h-4 shrink-0 disabled:opacity-40"
            />
          </div>

          {/* YouTube Shorts Direct API (Honest Connection State) */}
          <div className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5 flex-wrap">
                <span>YouTube Shorts Direct API</span>
                <span
                  data-testid="youtube-direct-status"
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    status.youtubeShortsDirectConnected
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border-slate-700'
                  }`}
                >
                  {status.youtubeShortsDirectConnected ? 'Connected' : 'Not Connected'}
                </span>
              </div>
              <p className="text-[11px] text-slate-500">
                {status.youtubeShortsDirectConnected
                  ? 'Direct YouTube Shorts OAuth credentials detected.'
                  : 'Requires YOUTUBE_OAUTH_REFRESH_TOKEN in server environment.'}
              </p>
            </div>
            <input
              type="checkbox"
              disabled={!status.youtubeShortsDirectConnected}
              checked={
                status.youtubeShortsDirectConnected && config.destinations.youtubeShortsDirect
              }
              onChange={(e) => updateDestination('youtubeShortsDirect', e.target.checked)}
              className="mt-1 accent-amber-500 w-4 h-4 shrink-0 disabled:opacity-40"
            />
          </div>

          {/* Existing Make / Buffer Webhook Auto-Publish */}
          <div className="p-2.5 rounded-xl bg-slate-900/60 border border-slate-800/80 space-y-2">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5 flex-wrap">
                  <Webhook className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>Make / Buffer Webhook</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                      config.webhookConfigured || config.webhookUrl.trim()
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                        : 'bg-slate-800 text-slate-400 border-slate-700'
                    }`}
                  >
                    {config.webhookConfigured || config.webhookUrl.trim()
                      ? 'Configured'
                      : 'Not Connected'}
                  </span>
                </div>
              </div>
              <input
                type="checkbox"
                disabled={!(config.webhookConfigured || config.webhookUrl.trim())}
                checked={
                  Boolean(config.webhookConfigured || config.webhookUrl.trim()) &&
                  config.destinations.webhookAutoPublish
                }
                onChange={(e) => updateDestination('webhookAutoPublish', e.target.checked)}
                className="mt-0.5 accent-amber-500 w-4 h-4 shrink-0 disabled:opacity-40"
              />
            </div>
            <input
              type="url"
              value={config.webhookUrl}
              onChange={(e) => updateField('webhookUrl', e.target.value)}
              placeholder={
                config.webhookConfigured
                  ? `Configured (${config.webhookUrlMasked || 'saved'}) — paste a new URL to replace`
                  : 'Optional: https://hook.us1.make.com/...'
              }
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-[11px] text-white placeholder:text-slate-600 outline-none"
            />
          </div>
        </div>
      </div>

      {/* Storage Status + Action Bar (Save Settings & ⚡ Run Autopilot Now) */}
      <div className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 flex-wrap">
            <HardDrive
              className={`w-3.5 h-3.5 shrink-0 ${
                status.permanentVerified ? 'text-emerald-400' : 'text-amber-400'
              }`}
            />
            <span
              data-testid="autopilot-storage-label"
              className={`font-mono px-1.5 py-0.5 rounded border text-[10px] font-bold ${
                status.permanentVerified
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/35'
              }`}
            >
              {status.permanentVerified
                ? 'Permanent Cloud Storage Active'
                : 'Local Studio Storage Active'}
            </span>
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-2 flex-wrap">
            <span>
              Next run cost:{' '}
              <strong className="text-amber-300 font-mono">
                {nextRunCreditCost} credits
              </strong>{' '}
              ({activeLaneMeta.shortName})
            </span>
            {user && (
              <>
                <span className="text-slate-600">·</span>
                {effectiveOwnerUnlimited ? (
                  <span
                    data-testid="autopilot-credits-status"
                    className="text-emerald-300 font-bold"
                  >
                    ∞ Owner Unlimited (0 deducted)
                  </span>
                ) : (
                  <span
                    data-testid="autopilot-credits-status"
                    className={isLowCredits ? 'text-red-300 font-bold' : 'text-emerald-300'}
                  >
                    {creditsRemaining} credits remaining
                  </span>
                )}
              </>
            )}
          </div>
          {!effectiveOwnerUnlimited && isLowCredits && (
            <div className="text-[11px] text-red-300 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>
                Low credits: need {nextRunCreditCost} cr for {activeLaneMeta.shortName}. Autopilot
                will auto-pause safely without spending.
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={saving || !user}
            onClick={() => void persistConfig(config)}
            className={`px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-all cursor-pointer disabled:opacity-50 ${
              hasUnsavedChanges
                ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-emerald-400'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{hasUnsavedChanges ? 'Save Settings' : 'Saved'}</span>
          </button>


          {isOwner && (
            <button
              type="button"
              data-testid="cron-dry-run-btn"
              disabled={testingCronDryRun || runningManual}
              onClick={() => void handleTestCronDryRun()}
              title="Owner-only: test cron lane/topic/destinations/credits with no render, post, spend, or queue change"
              className="px-3.5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center gap-1.5 border border-sky-300/60 cursor-pointer disabled:cursor-not-allowed"
            >
              {testingCronDryRun ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CalendarClock className="w-3.5 h-3.5" />}
              <span>Test Cron Dry-Run</span>
            </button>
          )}

          <button
            type="button"
            data-testid="autopilot-run-now-btn"
            disabled={runningManual || !user || !isOwner || isLowCredits}
            onClick={() => setShowRunConfirmModal(true)}
            title={
              !user
                ? 'Sign in with your owner account to run Autopilot'
                : !isOwner
                ? 'Restricted to workspace owner'
                : effectiveOwnerUnlimited
                ? `Run ${activeLaneMeta.name} (${nextRunCreditCost} cr nominal · ∞ Owner Unlimited)`
                : isLowCredits
                ? `Low credits: needs ${nextRunCreditCost} cr`
                : `Run ${activeLaneMeta.name} (${nextRunCreditCost} credits)`
            }
            className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:border-slate-700 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg border border-amber-300/60 cursor-pointer disabled:cursor-not-allowed transition-all"
          >
            {runningManual ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Zap className="w-3.5 h-3.5 fill-current" />
            )}
            <span>⚡ Run Autopilot Now</span>
          </button>
        </div>
      </div>

      {/* Ready-to-Post Queue */}
      <div
        data-testid="autopilot-ready-queue"
        className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-3"
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            Ready-to-Post Queue ({readyQueue.length})
          </h3>
          <span className="text-[11px] text-slate-400">
            1-tap TikTok, Reels & Shorts share + MP4 download
          </span>
        </div>

        {isOwner && (
          <div className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="sync-relink-r2-btn"
                disabled={syncingRelink}
                onClick={() => void handleSyncRelinkR2()}
                className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
              >
                {syncingRelink ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                Relink Existing R2 MP4s (0 credits)
              </button>
              <button
                type="button"
                data-testid="sync-relink-r2-dry-run-btn"
                disabled={syncingRelink}
                onClick={() => void handleSyncRelinkR2(true)}
                className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-100 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer border border-slate-600"
              >
                Dry-Run R2 Scan
              </button>
              <span className="text-[10px] text-slate-400">0 credits · no re-render · HEAD-verified · fixes Missing MP4 records already in R2</span>
            </div>
            {relinkResult && (
              <div data-testid="sync-relink-r2-result" className="text-[11px] font-bold text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-lg px-2.5 py-1.5">
                {relinkResult.dryRun ? 'R2 dry-run' : 'Sync / Relink R2'}: {relinkResult.scannedObjects} R2 objects · scanned {relinkResult.scanned} · {relinkResult.dryRun ? `would relink ${relinkResult.wouldRelinkCount}` : `relinked ${relinkResult.relinkedCount}`} · still missing {relinkResult.stillMissingCount} · ambiguous {relinkResult.ambiguousCount} · HEAD failed {relinkResult.headFailedCount} (0 credits)
                {relinkResult.stillMissingTitles.length > 0 && (
                  <span className="block font-normal text-slate-300">Still missing: {relinkResult.stillMissingTitles.join(', ')}</span>
                )}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="file"
                accept="video/mp4,.mp4"
                data-testid="import-mp4-file"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="text-[11px] text-slate-300 file:mr-2 file:px-2 file:py-1 file:rounded file:border-0 file:bg-slate-800 file:text-slate-200"
              />
              <input value={importTitle} onChange={(e) => setImportTitle(e.target.value)} placeholder="Title" className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white" />
              <input value={importCaption} onChange={(e) => setImportCaption(e.target.value)} placeholder="Caption" className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white" />
              <input value={importHashtags} onChange={(e) => setImportHashtags(e.target.value)} placeholder="Hashtags (space separated)" className="px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white" />
              <textarea value={importDescription} onChange={(e) => setImportDescription(e.target.value)} placeholder="Description" rows={2} className="sm:col-span-2 px-2 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-[11px] text-white" />
            </div>
            <button
              type="button"
              data-testid="import-mp4-btn"
              disabled={importingMp4 || !importFile}
              onClick={() => void handleImportMp4()}
              className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
            >
              {importingMp4 ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
              Import MP4 to Ready Queue (0 credits)
            </button>
          </div>
        )}

        {readyQueue.length === 0 ? (
          <p className="text-xs text-slate-500">
            {user
              ? 'No unshared videos waiting in the Ready-to-Post Queue yet. Completed Autopilot MP4s appear here with 1-tap share buttons.'
              : 'Sign in with Google to view your rendered Ready-to-Post Queue and Autopilot run history.'}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {readyQueue.map((run) => {
              const mp4Url = (run.mp4_url || '').trim();
              const statusEntry = mp4Url ? mediaStatusMap[mp4Url] : undefined;
              const isVerifying = Boolean(mp4Url && checkingMedia && !statusEntry);
              const isMissing = !mp4Url || Boolean(statusEntry && !statusEntry.available);
              const sizeLabel = formatBytesCompact(statusEntry?.sizeBytes);
              const isRerenderingThis = rerenderingRunId === run.id;

              return (
                <div
                  key={run.id}
                  data-testid={`ready-queue-card-${run.id}`}
                  className="p-3 rounded-xl bg-slate-900 border border-slate-800 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-black text-white truncate">{run.title}</div>
                      <div className="text-[10px] text-slate-400 font-mono">
                        {lanes[run.resolvedLane]?.shortName || run.resolvedLane} · {run.credits_used} cr
                        · {formatRunDate(run.created_at)}
                        {sizeLabel ? ` · ${sizeLabel}` : ''}
                      </div>
                    </div>
                    {isMissing ? (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/35 shrink-0">
                        Missing MP4
                      </span>
                    ) : (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 shrink-0">
                        Ready
                      </span>
                    )}
                  </div>

                  {rerenderErrorMap[run.id] && (
                    <div
                      data-testid={`daily-rerender-error-${run.id}`}
                      className="p-2 rounded-lg bg-rose-950/50 border border-rose-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-rose-100"
                    >
                      <span className="font-semibold break-words">
                        {retryUploadFilenameMap[run.id] || run.retry_upload_filename
                          ? `Upload failed: ${rerenderErrorMap[run.id]}`
                          : `Re-render failed: ${rerenderErrorMap[run.id]}`}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(retryUploadFilenameMap[run.id] || run.retry_upload_filename) && (
                          <button
                            type="button"
                            data-testid={`daily-retry-upload-btn-${run.id}`}
                            disabled={retryingUploadRunId === run.id}
                            onClick={() =>
                              void handleRetryUploadOnlyRun(
                                run,
                                retryUploadFilenameMap[run.id] || run.retry_upload_filename || ''
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                          >
                            {retryingUploadRunId === run.id ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3 h-3" />
                            )}
                            <span>Retry Upload Only</span>
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={Boolean(rerenderingRunId) || runningManual}
                          onClick={() => void handleRerenderDailyRun(run)}
                          className="px-2.5 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>Retry (FREE)</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {isMissing && !rerenderErrorMap[run.id] && (
                    <div className="p-2 rounded-lg bg-amber-950/40 border border-amber-500/40 flex items-center justify-between gap-2 text-[11px] text-amber-200">
                      <span className="font-semibold">{MISSING_VIDEO_ERROR_MESSAGE}</span>
                      <button
                        type="button"
                        data-testid={`daily-rerender-btn-${run.id}`}
                        disabled={Boolean(rerenderingRunId) || runningManual}
                        onClick={() => void handleRerenderDailyRun(run)}
                        className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] inline-flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        {isRerenderingThis ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        <span>{isRerenderingThis ? 'Re-Rendering...' : 'Re-Render (FREE)'}</span>
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    {mp4Url && (
                      <>
                        <button
                          type="button"
                          disabled={isMissing || isVerifying}
                          onClick={() => setPreviewRun(run)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                        >
                          <Play className="w-3 h-3" /> Preview
                        </button>
                        <button
                          type="button"
                          disabled={isMissing || isVerifying || downloadingRunId === run.id}
                          title={isMissing ? MISSING_VIDEO_ERROR_MESSAGE : undefined}
                          onClick={() => void handleDownloadRunMp4(run)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-slate-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                        >
                          {downloadingRunId === run.id || isVerifying ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <Download className="w-3 h-3" />
                          )}
                          <span>{sizeLabel ? `MP4 (${sizeLabel})` : 'MP4'}</span>
                        </button>
                        {!isMissing && !isVerifying && (
                          <a
                            data-testid={`ready-queue-open-video-${run.id}`}
                            href={buildDownloadMp4ProxyUrl(mp4Url, { inline: true })}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="Mobile fallback: open video and Long-Press to Save"
                            className="px-2.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open Video (Long-Press)</span>
                          </a>
                        )}
                      </>
                    )}
                    {(['TikTok', 'Reels', 'Shorts'] as const).map((plat) => {
                      const isCopied = copiedRunId === `${run.id}_${plat}`;
                      return (
                        <button
                          key={plat}
                          type="button"
                          onClick={() => void handleOneTapShare(run, plat)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/35 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3 h-3 text-emerald-400" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{plat}</span>
                        </button>
                      );
                    })}
                    {renderSendToMakeButton(run, isMissing, isVerifying)}
                  </div>
                  {!isMissing && mp4Url && (
                    <ReadyToPostPack
                      compact
                      input={{
                        title: run.title,
                        description: run.description || run.topic,
                        lane: run.resolvedLane,
                        style: lanes[run.resolvedLane]?.name || run.resolvedLane,
                        hasVoiceover: lanes[run.resolvedLane]?.voiceoverEnabled,
                        hasCaptions: lanes[run.resolvedLane]?.captionsEnabled,
                        silent: run.resolvedLane === 'silent-skits',
                        hashtags: run.hashtags,
                        durationSec: run.duration_sec,
                      }}
                      showToast={(msg) => onShowToast?.(msg, 'info')}
                    />
                  )}
                  {run.make_dispatch_error && (
                    <p className="text-[11px] text-amber-300">{run.make_dispatch_error}</p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Autopilot Runs History (autopilot_runs) */}
      <div
        data-testid="autopilot-runs-history"
        className="p-4 rounded-xl bg-slate-950/75 border border-slate-800 space-y-2.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
            <Film className="w-3.5 h-3.5 text-purple-400" />
            Autopilot Runs History ({runs.length})
          </h3>
          <span className="text-[10px] font-mono text-slate-500">autopilot_runs log</span>
        </div>

        {runs.length === 0 ? (
          <p className="text-xs text-slate-500">
            Every cron and manual run is logged here with lane, title, status, credit usage, and
            download/share links.
          </p>
        ) : (
          <div className="divide-y divide-slate-800/70 max-h-64 overflow-y-auto pr-1">
            {runs.slice(0, 20).map((run) => {
              const statusStyle =
                run.status === 'completed'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                  : run.status === 'paused_low_credits'
                  ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                  : run.status === 'failed'
                  ? 'bg-red-500/15 text-red-300 border-red-500/35'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/35';

              const mp4Url = (run.mp4_url || '').trim();
              const statusEntry = mp4Url ? mediaStatusMap[mp4Url] : undefined;
              const isVerifying = Boolean(mp4Url && checkingMedia && !statusEntry);
              const isMissing =
                run.status === 'missing_media' ||
                run.status === 'upload_failed' ||
                (run.status === 'completed' &&
                  (!mp4Url || Boolean(statusEntry && !statusEntry.available)));
              const sizeLabel = formatBytesCompact(statusEntry?.sizeBytes);
              const isRerenderingThis = rerenderingRunId === run.id;

              return (
                <div
                  key={run.id}
                  data-testid={`runs-history-row-${run.id}`}
                  className="py-2.5 space-y-2 text-xs"
                >
                 <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${statusStyle}`}
                      >
                        {run.status}
                      </span>
                      <span className="font-bold text-white truncate">{run.title}</span>
                      <span className="text-[10px] font-mono text-slate-400">
                        {lanes[run.resolvedLane]?.shortName || run.resolvedLane} · {run.credits_used}{' '}
                        cr{sizeLabel ? ` · ${sizeLabel}` : ''}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap">
                      <span>{formatRunDate(run.created_at)}</span>
                      <span>· {run.trigger === 'cron' || run.trigger_source === 'scheduled' || run.trigger_source === 'cron' ? 'Scheduled' : run.trigger === 'manual' || run.trigger_source === 'manual' ? 'Manual Run' : 'Scheduled'}</span>
                      {run.make_dispatch_status === 'sent' && (
                        <span className="text-emerald-400">· Sent to Make/Buffer</span>
                      )}
                      {run.shared_platforms?.length > 0 && (
                        <span className="text-emerald-400">
                          · Shared: {run.shared_platforms.join(', ')}
                        </span>
                      )}
                      {isMissing && (
                        <span className="text-amber-300 font-semibold">
                          · {MISSING_VIDEO_ERROR_MESSAGE}
                        </span>
                      )}
                      {run.error && <span className="text-red-300">· {run.error}</span>}
                    </div>
                  </div>

                  {(mp4Url || isMissing) && (
                    <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                      {isMissing ? (
                        <button
                          type="button"
                          disabled={Boolean(rerenderingRunId) || runningManual}
                          onClick={() => void handleRerenderDailyRun(run)}
                          className="px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          {isRerenderingThis ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          <span>{isRerenderingThis ? 'Re-Rendering...' : 'Re-Render (FREE)'}</span>
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            disabled={isVerifying}
                            onClick={() => setPreviewRun(run)}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            Preview
                          </button>
                          <button
                            type="button"
                            disabled={isVerifying || downloadingRunId === run.id}
                            onClick={() => void handleDownloadRunMp4(run)}
                            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            {downloadingRunId === run.id ? 'Saving...' : 'Download'}
                          </button>
                          {!isVerifying && (
                            <a
                              data-testid={`runs-history-open-video-${run.id}`}
                              href={buildDownloadMp4ProxyUrl(mp4Url, { inline: true })}
                              target="_blank"
                              rel="noopener noreferrer"
                              title="Mobile fallback: open video and Long-Press to Save"
                              className="px-2 py-1 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[11px] font-bold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>Open Video (Long-Press)</span>
                            </a>
                          )}
                        </>
                      )}
                      {renderSendToMakeButton(run, isMissing, isVerifying)}
                      <button
                        type="button"
                        onClick={() => void handleOneTapShare(run, 'TikTok')}
                        className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 text-[11px] font-bold cursor-pointer"
                      >
                        Share
                      </button>
                    </div>
                  )}
                 </div>
                 {run.status === 'completed' && !isMissing && mp4Url && (
                   <ReadyToPostPack
                     compact
                     input={{
                       title: run.title,
                       description: run.description || run.topic,
                       lane: run.resolvedLane,
                       style: lanes[run.resolvedLane]?.name || run.resolvedLane,
                       hasVoiceover: lanes[run.resolvedLane]?.voiceoverEnabled,
                       hasCaptions: lanes[run.resolvedLane]?.captionsEnabled,
                       silent: run.resolvedLane === 'silent-skits',
                       hashtags: run.hashtags,
                       durationSec: run.duration_sec,
                     }}
                     showToast={(msg) => onShowToast?.(msg, 'info')}
                   />
                 )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Confirmation Modal for ⚡ Run Autopilot Now */}
      {showRunConfirmModal && (
        <div
          data-testid="autopilot-run-confirm-modal"
          className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !runningManual && setShowRunConfirmModal(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-slate-900 border border-amber-500/45 shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-400 flex items-center justify-center shrink-0">
                  <Zap className="w-4 h-4 fill-current" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-white">Confirm Manual Autopilot Run</h4>
                  <p className="text-[11px] text-slate-400">
                    Review lane & exact credit cost before generating.
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={runningManual}
                onClick={() => setShowRunConfirmModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                aria-label="Close confirmation modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Selected Mode</span>
                <span className="font-bold text-white text-right">
                  {lanes[config.lane]?.name || config.lane}
                </span>
              </div>
              {config.lane === 'smart-mix' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-400">Today&apos;s Active Rotation</span>
                  <span className="font-bold text-sky-300 text-right">{activeLaneMeta.name}</span>
                </div>
              )}
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">
                  {effectiveOwnerUnlimited ? 'Nominal Credit Cost' : 'Exact Credit Cost'}
                </span>
                <span className="font-mono font-black text-amber-300">
                  {nextRunCreditCost} credits
                  {effectiveOwnerUnlimited ? ' (0 deducted)' : ''}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Your Credits Remaining</span>
                {effectiveOwnerUnlimited ? (
                  <span className="font-mono font-bold text-emerald-300">
                    ∞ Owner Unlimited
                  </span>
                ) : (
                  <span
                    className={`font-mono font-bold ${
                      isLowCredits ? 'text-red-400' : 'text-emerald-300'
                    }`}
                  >
                    {creditsRemaining} credits
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">Destination</span>
                <span className="text-slate-200 text-right">
                  Ready-to-Post Queue
                  {config.destinations.webhookAutoPublish && config.webhookUrl
                    ? ' + Webhook'
                    : ''}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={runningManual}
                onClick={() => setShowRunConfirmModal(false)}
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={runningManual || isLowCredits}
                onClick={() => void handleConfirmedRunNow()}
                className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                {runningManual ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Rendering MP4…</span>
                  </>
                ) : (
                  <>
                    <Zap className="w-3.5 h-3.5 fill-current" />
                    <span>
                      {effectiveOwnerUnlimited
                        ? 'Confirm & Run (∞ Owner Unlimited)'
                        : `Confirm & Spend ${nextRunCreditCost} cr`}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Inline MP4 Preview Modal */}
      {previewRun && previewRun.mp4_url && (() => {
        const previewStatus = mediaStatusMap[previewRun.mp4_url];
        const previewMissing = Boolean(previewStatus && !previewStatus.available);
        return (
          <div
            className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setPreviewRun(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-4 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-black text-white truncate">{previewRun.title}</div>
                  <div className="text-[10px] text-slate-400">
                    {lanes[previewRun.resolvedLane]?.shortName || previewRun.resolvedLane} · 9:16 MP4
                    {previewStatus?.sizeBytes ? ` · ${formatBytesCompact(previewStatus.sizeBytes)}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewRun(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {previewMissing ? (
                <div className="w-full aspect-[9/16] rounded-xl bg-slate-950 border border-amber-500/45 p-5 flex flex-col items-center justify-center text-center gap-3">
                  <AlertTriangle className="w-8 h-8 text-amber-400" />
                  <p className="text-xs font-black text-amber-200">{MISSING_VIDEO_ERROR_MESSAGE}</p>
                  <p className="text-[11px] text-slate-400">
                    Re-render this episode for FREE (0 extra credits) to restore playback and MP4 download.
                  </p>
                  <button
                    type="button"
                    disabled={Boolean(rerenderingRunId) || runningManual}
                    onClick={() => void handleRerenderDailyRun(previewRun)}
                    className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Re-Render (FREE)</span>
                  </button>
                </div>
              ) : (
                <video
                  src={previewRun.mp4_url}
                  poster={previewRun.cover_url || undefined}
                  controls
                  playsInline
                  onError={() => {
                    setMediaStatusMap((prev) => ({
                      ...prev,
                      [previewRun.mp4_url]: {
                        available: false,
                        reason: MISSING_VIDEO_ERROR_MESSAGE,
                      },
                    }));
                  }}
                  className="w-full aspect-[9/16] rounded-xl bg-black object-contain border border-slate-800"
                />
              )}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  disabled={previewMissing || downloadingRunId === previewRun.id}
                  onClick={() => void handleDownloadRunMp4(previewRun)}
                  className="flex-1 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                >
                  <Download className="w-3.5 h-3.5" /> Download MP4
                </button>
                <button
                  type="button"
                  onClick={() => void handleOneTapShare(previewRun, 'TikTok')}
                  className="flex-1 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" /> 1-Tap Share
                </button>
              </div>
              {!previewMissing && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-800 text-[10px] text-slate-400">
                  <span>Mobile blocked? Long-Press to Save:</span>
                  <a
                    href={buildDownloadMp4ProxyUrl(previewRun.mp4_url, { inline: true })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-amber-300 hover:text-amber-200 font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <ExternalLink className="w-3 h-3" /> Open Video
                  </a>
                </div>
              )}
            </div>
          </div>
        );
      })()}
    </section>
  );
};
