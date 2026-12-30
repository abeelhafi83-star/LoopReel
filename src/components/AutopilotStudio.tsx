import React, { useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AutopilotCadence,
  AutopilotChannelDoc,
  AutopilotRunDoc,
  AutopilotVoice,
  backfillReconciledEpisodeRun,
  buildClientUtcDateKey,
  canUseAiVideoAnimation,
  computeCreditsForVideoLength,
  createAutopilotChannel,
  deleteAutopilotChannel,
  listChannelPostingLogsFromFirestore,
  listChannelRuns,
  listUserChannels,
  markRunStatus,
  PLAN_CATALOG,
  PlanTier,
  PostingLogDoc,
  recordCompletedAutopilotRun,
  recordUserCreditsUsed,
  syncPostingLogEntryToFirestore,
  toggleChannelActive,
  updateChannelScheduleConfig,
  updateUserPlanTier,
  UserProfileDoc,
} from '../data/autopilotFirestore';
import { RenderJob, UserSettings } from '../types/renderManifest';
import {
  DEFAULT_VISUAL_STYLE_PRESET,
  VISUAL_STYLE_PRESETS,
} from '../data/visualStylePresets';
import { signInWithGoogle } from '../firebase';
import {
  buildDownloadMp4ProxyUrl,
  checkMediaBatch,
  downloadMediaFile,
  formatBytesCompact,
  headCheckMp4,
  type MediaAvailabilityResult,
  MISSING_VIDEO_ERROR_MESSAGE,
  sanitizeMediaFilename,
} from '../utils/downloadMedia';
import { watchServerJob } from '../utils/watchServerJob';
import {
  reconcileEpisodeQueue,
  type ServerReadyRunLike,
} from '../utils/episodeQueueReconcile';
import {
  getOptionalAuthHeaders,
  recordAiUsageBatch,
  recordExportedVideoCost,
} from '../data/aiUsageTracker';
import { logSignupOnceForUser } from '../data/activityTracker';
import { AutopilotDailyControlCenter } from './AutopilotDailyControlCenter';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  Clock,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  Film,
  Globe,
  Image as ImageIcon,
  Loader2,
  Lock,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Rocket,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Video,
  Zap,
} from 'lucide-react';

interface AutopilotStudioProps {
  user: User | null;
  authReady: boolean;
  userProfile: UserProfileDoc | null;
  onRefreshProfile: () => Promise<void>;
  userSettings: UserSettings;
  onLoadEpisodeInStudio: (job: RenderJob) => void;
  onOpenUpgradeModal?: (tier: PlanTier) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  availableVideoPasses?: number;
  onRefreshPasses?: () => Promise<void>;
  onPassNotice?: (notice: { type: 'pending' | 'granted' | 'used' | 'info' | 'error'; message: string }) => void;
  ownerUnlimited?: boolean;
}

const CADENCE_OPTIONS: { value: AutopilotCadence; label: string; desc: string }[] = [
  { value: 'daily', label: 'Every Day', desc: '1 new video every 24h' },
  { value: 'every_other_day', label: 'Every Other Day', desc: '1 new video every 48h' },
  { value: 'three_per_week', label: '3× Per Week', desc: 'Mon / Wed / Fri cadence' },
  { value: 'weekly', label: 'Weekly', desc: '1 flagship video/week' },
];

const ALL_PLATFORMS = ['TikTok', 'YouTube Shorts', 'Instagram Reels', 'Facebook Reels'];

const NICHE_IDEAS = [
  '🔥 Viral Multi-Genre Mix (Rotates daily: Dark History, True Survival, Space, Ancient Mysteries & Psychology)',
  'Untold dark history mysteries, true cautionary tales & gripping human experiences',
  'Mind-blowing forgotten history & unsolved ancient mysteries that shock viewers',
  'Deep true crime & miraculous survival stories with life lessons',
  'Deep space anomalies, bizarre science & unexplained cosmic phenomena',
  'Daily 30-second Stoic psychology & ambition lessons for modern creators',
];

const VOICES: AutopilotVoice[] = ['Kore', 'Charon', 'Puck', 'Fenrir', 'Zephyr'];

interface LiveRunState {
  channelId: string;
  runId: string;
  stage: string;
  detail: string;
  progress: number;
  topic?: string;
  reconnectingNote?: string;
}

interface PendingAutopilotSession {
  uid: string;
  runId: string;
  channelId: string;
  streamUrl: string;
  statusUrl: string;
  mode: 'manual' | 'rerender';
  cost: number;
  brokenRunId?: string;
  brokenRunTitle?: string;
  brokenRunTopic?: string;
  brokenRunScript?: string;
  brokenRunSceneCount?: number;
  brokenRunDurationSec?: number;
  brokenRunStatus?: string;
  startedAt: number;
}

const PENDING_AUTOPILOT_STORAGE_KEY = 'loopreel_pending_autopilot_run_v1';

function savePendingAutopilotSession(session: PendingAutopilotSession | null): void {
  try {
    if (!session) {
      window.sessionStorage.removeItem(PENDING_AUTOPILOT_STORAGE_KEY);
    } else {
      window.sessionStorage.setItem(PENDING_AUTOPILOT_STORAGE_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage errors
  }
}

function loadPendingAutopilotSession(uid: string): PendingAutopilotSession | null {
  try {
    const raw = window.sessionStorage.getItem(PENDING_AUTOPILOT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingAutopilotSession;
    if (!parsed || parsed.uid !== uid || !parsed.runId || !parsed.statusUrl) return null;
    // Expire stale pending entries after 15 minutes
    if (Date.now() - (parsed.startedAt || 0) > 15 * 60 * 1000) {
      window.sessionStorage.removeItem(PENDING_AUTOPILOT_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export const AutopilotStudio: React.FC<AutopilotStudioProps> = ({
  user,
  authReady,
  userProfile,
  onRefreshProfile,
  userSettings,
  onLoadEpisodeInStudio,
  onOpenUpgradeModal,
  onShowToast,
  availableVideoPasses = 0,
  onRefreshPasses,
  onPassNotice,
  ownerUnlimited = false,
}) => {
  const [channels, setChannels] = useState<AutopilotChannelDoc[]>([]);
  const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
  const [runs, setRuns] = useState<AutopilotRunDoc[]>([]);
  const [loadingChannels, setLoadingChannels] = useState(false);
  const [loadingRuns, setLoadingRuns] = useState(false);
  const [useFullAiVideo, setUseFullAiVideo] = useState(false);

  const aiVideoUnlocked =
    ownerUnlimited || canUseAiVideoAnimation(userProfile?.planTier) || availableVideoPasses > 0;

  // Create/Edit form state
  const [showForm, setShowForm] = useState(false);
  const [editingChannelId, setEditingChannelId] = useState<string | null>(null);
  const [channelName, setChannelName] = useState('');
  const [niche, setNiche] = useState(NICHE_IDEAS[0]);
  const [visualStyle, setVisualStyle] = useState(
    userSettings.defaultVisualStylePreset || DEFAULT_VISUAL_STYLE_PRESET
  );
  const [videoLength, setVideoLength] = useState<'15s' | '30s' | '60s'>('30s');
  const [voice, setVoice] = useState<AutopilotVoice>('Kore');
  const [cadence, setCadence] = useState<AutopilotCadence>('daily');
  const [postTimeUtc, setPostTimeUtc] = useState('14:00');
  const [platforms, setPlatforms] = useState<string[]>(['TikTok', 'YouTube Shorts']);
  const [webhookUrl, setWebhookUrl] = useState(userSettings.webhookUrl || '');
  const [autoPublish, setAutoPublish] = useState(false);
  const [savingForm, setSavingForm] = useState(false);

  // Live Autopilot execution (manual SSE or server background run)
  const [liveRun, setLiveRun] = useState<LiveRunState | null>(null);
  const [backgroundLiveRun, setBackgroundLiveRun] = useState<LiveRunState | null>(null);
  const [armedChannelsCount, setArmedChannelsCount] = useState<number>(0);
  const [lastCompletedJobMap, setLastCompletedJobMap] = useState<Record<string, RenderJob>>({});
  const [approvingRunId, setApprovingRunId] = useState<string | null>(null);
  const [retryingLogKey, setRetryingLogKey] = useState<string | null>(null);
  const [postingLogs, setPostingLogs] = useState<PostingLogDoc[]>([]);
  const [postingWarnings, setPostingWarnings] = useState<PostingLogDoc[]>([]);
  const [dailyLockedChannelIds, setDailyLockedChannelIds] = useState<string[]>([]);
  const [switchingPlan, setSwitchingPlan] = useState<PlanTier | null>(null);
  const [mediaStatusMap, setMediaStatusMap] = useState<Record<string, MediaAvailabilityResult>>({});
  const [checkingMedia, setCheckingMedia] = useState(false);
  const [downloadingRunId, setDownloadingRunId] = useState<string | null>(null);
  const [rerenderingRunId, setRerenderingRunId] = useState<string | null>(null);
  const [rerenderErrorMap, setRerenderErrorMap] = useState<Record<string, string>>({});
  const [lastRunError, setLastRunError] = useState<string | null>(null);
  const watchAbortRef = useRef<AbortController | null>(null);
  const resumedSessionRunIdRef = useRef<string | null>(null);
  const importingBgRunsRef = useRef(false);
  const episodeBackfillSignaturesRef = useRef<Set<string>>(new Set());

  // Authoritative server existence + size > 0 verification for every Episode Queue MP4
  useEffect(() => {
    const urls = runs.map((r) => r.videoUrl).filter((u): u is string => Boolean(u && u.trim()));
    if (urls.length === 0) {
      setMediaStatusMap({});
      setCheckingMedia(false);
      return;
    }
    let cancelled = false;
    setCheckingMedia(true);
    void checkMediaBatch(urls)
      .then((results) => {
        if (!cancelled) {
          setMediaStatusMap(results);
        }
      })
      .finally(() => {
        if (!cancelled) setCheckingMedia(false);
      });
    return () => {
      cancelled = true;
    };
  }, [runs]);

  const uid = user?.uid;
  const todayUtcDate = buildClientUtcDateKey();

  const refreshPostingLogs = async (targetChannelId?: string | null) => {
    if (!uid || !user) {
      setPostingLogs([]);
      setPostingWarnings([]);
      setDailyLockedChannelIds([]);
      return;
    }
    try {
      const idToken = await user.getIdToken();
      const chId = targetChannelId !== undefined ? targetChannelId : selectedChannelId;
      const url = chId
        ? `/api/autopilot/posting-logs?channelId=${encodeURIComponent(chId)}`
        : '/api/autopilot/posting-logs';
      const [serverRes, fsLogs] = await Promise.all([
        fetch(url, { headers: { Authorization: `Bearer ${idToken}` } })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
        listChannelPostingLogsFromFirestore(uid, chId || undefined),
      ]);

      const merged = new Map<string, PostingLogDoc>();
      for (const l of fsLogs) {
        if (l?.idempotencyKey) merged.set(l.idempotencyKey, l);
      }
      if (Array.isArray(serverRes?.logs)) {
        for (const l of serverRes.logs as PostingLogDoc[]) {
          if (l?.idempotencyKey) merged.set(l.idempotencyKey, l);
        }
      }
      const sortedLogs = Array.from(merged.values()).sort((a, b) =>
        (b.updatedAtIso || b.postDate || '').localeCompare(a.updatedAtIso || a.postDate || '')
      );
      setPostingLogs(sortedLogs);

      const serverWarnings = Array.isArray(serverRes?.warnings)
        ? (serverRes.warnings as PostingLogDoc[])
        : [];
      const mergedWarnings = new Map<string, PostingLogDoc>();
      for (const w of [...serverWarnings, ...sortedLogs.filter((l) => l.status === 'skipped')]) {
        if (w?.idempotencyKey) mergedWarnings.set(w.idempotencyKey, w);
      }
      setPostingWarnings(
        Array.from(mergedWarnings.values()).sort((a, b) =>
          (b.updatedAtIso || b.postDate || '').localeCompare(a.updatedAtIso || a.postDate || '')
        )
      );

      if (Array.isArray(serverRes?.dailyChannels)) {
        setDailyLockedChannelIds(
          serverRes.dailyChannels.map((d: { channelId: string }) => d.channelId).filter(Boolean)
        );
      }
    } catch {
      // Non-fatal log load failure
    }
  };

  /**
   * Episode Queue lives in Firestore, while Ready-to-Post/History lives in
   * the durable server run store. Reconcile the two on every load so a stale
   * Firestore missing/failed duplicate cannot contradict a Ready MP4.
   * Genuine missing records with no server Ready match stay untouched.
   */
  const loadEpisodeRuns = async (channelId: string): Promise<AutopilotRunDoc[]> => {
    if (!uid || !user) return [];
    const [episodeRuns, serverRuns] = await Promise.all([
      listChannelRuns(uid, channelId),
      user
        .getIdToken()
        .then((idToken) =>
          fetch('/api/autopilot/runs', {
            headers: { Authorization: `Bearer ${idToken}` },
          })
        )
        .then(async (res) => {
          if (!res.ok) return [] as ServerReadyRunLike[];
          const data = await res.json().catch(() => null);
          const history = Array.isArray(data?.runs) ? data.runs : [];
          const ready = Array.isArray(data?.readyToPostQueue)
            ? data.readyToPostQueue
            : [];
          return [...ready, ...history] as ServerReadyRunLike[];
        })
        .catch(() => [] as ServerReadyRunLike[]),
    ]);

    const reconciled = reconcileEpisodeQueue(
      episodeRuns,
      serverRuns,
      new Date().toISOString(),
      { ownerId: uid, channelId }
    );
    for (const backfill of reconciled.backfills) {
      const signature = [
        channelId,
        backfill.id,
        backfill.serverRunId || '',
        backfill.videoUrl,
        backfill.status,
      ].join(':');
      if (episodeBackfillSignaturesRef.current.has(signature)) continue;
      episodeBackfillSignaturesRef.current.add(signature);
      void backfillReconciledEpisodeRun(uid, channelId, backfill).catch(() => {
        // Display is already reconciled; deployed Firestore rules may lag.
      });
    }
    return reconciled.runs;
  };

  const importBackgroundRuns = async (
    pendingRuns: Array<{
      runId: string;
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
      postingResults?: PostingLogDoc[];
      mediaUrl?: string;
      size?: number;
      sizeBytes?: number;
      mediaId?: string;
      mediaStatus?: 'ready' | 'missing_media' | 'upload_failed';
      readyStatus?: 'ready' | 'missing_media' | 'upload_failed';
      triggerSource?: 'scheduled';
    }>,
    channelList: AutopilotChannelDoc[],
    idToken: string
  ) => {
    if (!uid || !userProfile || pendingRuns.length === 0 || importingBgRunsRef.current) return;
    importingBgRunsRef.current = true;

    try {
      const ackIds: string[] = [];
      let totalCost = 0;

      for (const bgRun of pendingRuns) {
        const ch = channelList.find((c) => c.id === bgRun.channelId);
        if (!ch) {
          ackIds.push(bgRun.runId);
          continue;
        }
        await recordCompletedAutopilotRun(uid, ch, {
          runId: bgRun.runId,
          topic: bgRun.topic,
          title: bgRun.title,
          script: bgRun.script,
          sceneCount: bgRun.sceneCount,
          durationSec: bgRun.durationSec,
          status: bgRun.mediaStatus === 'ready' && bgRun.status !== 'published' ? 'ready' : bgRun.status,
          videoUrl: bgRun.mediaUrl || bgRun.videoUrl,
          mediaUrl: bgRun.mediaUrl || bgRun.videoUrl,
          size: bgRun.size || bgRun.sizeBytes,
          sizeBytes: bgRun.sizeBytes || bgRun.size,
          mediaId: bgRun.mediaId,
          mediaStatus: bgRun.mediaStatus === 'ready' ? 'ready' : bgRun.mediaStatus ? 'missing' : undefined,
          triggerSource: bgRun.triggerSource || 'scheduled',
          coverUrl: bgRun.coverUrl,
          voiceoverUrl: bgRun.voiceoverUrl,
          errorMessage: bgRun.errorMessage,
        });
        totalCost += Number(bgRun.creditCost) || 0;
        if (Array.isArray(bgRun.postingResults)) {
          for (const entry of bgRun.postingResults) {
            void syncPostingLogEntryToFirestore(uid, entry);
          }
        }
        ackIds.push(bgRun.runId);
      }

      if (totalCost > 0 && !ownerUnlimited) {
        await recordUserCreditsUsed(uid, userProfile.creditsUsed + totalCost);
      }

      if (ackIds.length > 0) {
        await fetch('/api/autopilot/schedules/ack-runs', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ runIds: ackIds }),
        });

        await Promise.all([onRefreshProfile(), refreshChannels()]);
        if (selectedChannelId) {
          const refreshedRuns = await loadEpisodeRuns(selectedChannelId);
          setRuns(refreshedRuns);
        }

        onShowToast?.(
          `Synced ${ackIds.length} automatic background episode(s) generated on schedule!`,
          'success'
        );
      }
    } catch {
      // Non-fatal; will retry on next poll
    } finally {
      importingBgRunsRef.current = false;
    }
  };

  const refreshChannels = async () => {
    if (!uid) return;
    setLoadingChannels(true);
    try {
      const list = await listUserChannels(uid);
      setChannels(list);
      if (list.length > 0 && (!selectedChannelId || !list.some((c) => c.id === selectedChannelId))) {
        setSelectedChannelId(list[0].id);
      } else if (list.length === 0) {
        setSelectedChannelId(null);
        setRuns([]);
      }
    } catch (err: any) {
      onShowToast?.(`Failed to load channels: ${err.message}`, 'error');
    } finally {
      setLoadingChannels(false);
    }
  };

  useEffect(() => {
    if (!authReady || !uid) {
      setChannels([]);
      setRuns([]);
      return;
    }
    refreshChannels();
  }, [authReady, uid]);

  useEffect(() => {
    if (!authReady || !uid || !selectedChannelId) {
      setRuns([]);
      return;
    }
    setLoadingRuns(true);
    loadEpisodeRuns(selectedChannelId)
      .then(setRuns)
      .catch((err: any) => onShowToast?.(`Failed to load episode queue: ${err.message}`, 'error'))
      .finally(() => setLoadingRuns(false));
    void refreshPostingLogs(selectedChannelId);
  }, [authReady, uid, selectedChannelId]);

  useEffect(() => {
    return () => {
      watchAbortRef.current?.abort();
      watchAbortRef.current = null;
    };
  }, []);

  const selectedChannel = useMemo(
    () => channels.find((c) => c.id === selectedChannelId) || null,
    [channels, selectedChannelId]
  );

  const dueChannels = useMemo(() => {
    const now = Date.now();
    return channels.filter((c) => c.isActive && new Date(c.nextRunAt).getTime() <= now);
  }, [channels]);

  const creditsRemaining = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : 0;

  // Automatically sync active schedules to the server-side background scheduler
  useEffect(() => {
    if (!authReady || !user || !uid || !userProfile || loadingChannels) return;
    let cancelled = false;

    const syncSchedulesToServer = async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/autopilot/schedules/sync', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            channels: channels.map((ch) => ({
              ...ch,
              webhookUrl: ch.webhookUrl || userSettings.webhookUrl || '',
              fullAnimatedVideo: false,
            })),
            creditsRemaining,
            youtubeMinSpacingHours: userSettings.youtubeMinSpacingHours ?? 8,
            youtubeMaxPerDay: userSettings.youtubeMaxPerDay ?? 2,
          }),
        });

        const data = await res.json().catch(() => null);
        if (cancelled || !res.ok || !data?.success) return;

        setArmedChannelsCount(Number(data.armedChannelsCount) || 0);
        const bgActive = Array.isArray(data.activeRuns) ? data.activeRuns[0] : null;
        setBackgroundLiveRun(bgActive || null);

        if (Array.isArray(data.pendingCompletedRuns) && data.pendingCompletedRuns.length > 0) {
          await importBackgroundRuns(data.pendingCompletedRuns, channels, idToken);
        }
      } catch {
        // Non-fatal sync failure
      }
    };

    syncSchedulesToServer();
    return () => {
      cancelled = true;
    };
  }, [
    authReady,
    user,
    uid,
    userProfile?.creditsUsed,
    userProfile?.monthlyCredits,
    channels,
    loadingChannels,
    userSettings.webhookUrl,
    userSettings.youtubeMinSpacingHours,
    userSettings.youtubeMaxPerDay,
  ]);

  // Poll server-side background scheduler every 15s for live scheduled runs & completions
  useEffect(() => {
    if (!authReady || !user || !uid || !userProfile) return;
    let cancelled = false;

    const pollStatus = async () => {
      try {
        const idToken = await user.getIdToken();
        const res = await fetch('/api/autopilot/schedules/status', {
          headers: { Authorization: `Bearer ${idToken}` },
        });
        const data = await res.json().catch(() => null);
        if (cancelled || !res.ok || !data?.success) return;

        setArmedChannelsCount(Number(data.armedChannelsCount) || 0);
        const bgActive = Array.isArray(data.activeRuns) ? data.activeRuns[0] : null;
        setBackgroundLiveRun(bgActive || null);

        if (Array.isArray(data.pendingCompletedRuns) && data.pendingCompletedRuns.length > 0) {
          await importBackgroundRuns(data.pendingCompletedRuns, channels, idToken);
        }
      } catch {
        // ignore transient poll error
      }
    };

    const timer = setInterval(pollStatus, 15_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [authReady, user, uid, userProfile, channels, selectedChannelId]);

  const openCreateForm = () => {
    setEditingChannelId(null);
    setChannelName('');
    setNiche(NICHE_IDEAS[0]);
    setVisualStyle(userSettings.defaultVisualStylePreset || DEFAULT_VISUAL_STYLE_PRESET);
    setVideoLength('30s');
    setVoice('Kore');
    setCadence('daily');
    setPostTimeUtc('14:00');
    setPlatforms(['TikTok', 'YouTube Shorts']);
    const defaultHook = userSettings.webhookUrl || userProfile?.defaultWebhookUrl || '';
    setWebhookUrl(defaultHook);
    setAutoPublish(Boolean(defaultHook));
    setShowForm(true);
  };

  const openEditForm = (ch: AutopilotChannelDoc) => {
    setEditingChannelId(ch.id);
    setChannelName(ch.channelName);
    setNiche(ch.niche);
    setVisualStyle(ch.visualStyle);
    setVideoLength(ch.videoLength);
    setVoice(ch.voice);
    setCadence(ch.cadence);
    setPostTimeUtc(ch.postTimeUtc);
    setPlatforms(ch.platforms);
    setWebhookUrl(ch.webhookUrl || '');
    setAutoPublish(ch.autoPublish);
    setShowForm(true);
  };

  const handleSaveChannel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid || !userProfile) return;

    const cleanName = channelName.trim();
    const cleanNiche = niche.trim();
    if (cleanName.length < 2 || cleanNiche.length < 4) {
      onShowToast?.('Enter a channel name (2+ chars) and niche description (4+ chars).', 'error');
      return;
    }

    const planMax = PLAN_CATALOG[userProfile.planTier].maxChannels;
    if (!editingChannelId && channels.length >= planMax) {
      onShowToast?.(
        `Your ${PLAN_CATALOG[userProfile.planTier].name} plan supports up to ${planMax} Autopilot channel(s). Upgrade your plan above to add more.`,
        'error'
      );
      return;
    }

    setSavingForm(true);
    try {
      if (editingChannelId) {
        const existing = channels.find((c) => c.id === editingChannelId);
        await updateChannelScheduleConfig(uid, editingChannelId, {
          channelName: cleanName,
          niche: cleanNiche,
          visualStyle,
          videoLength,
          voice,
          cadence,
          postTimeUtc,
          platforms,
          webhookUrl,
          autoPublish,
          isActive: existing?.isActive ?? true,
        });
        onShowToast?.(`Updated Autopilot schedule for "${cleanName}"!`, 'success');
      } else {
        const created = await createAutopilotChannel(uid, {
          channelName: cleanName,
          niche: cleanNiche,
          visualStyle,
          videoLength,
          voice,
          cadence,
          postTimeUtc,
          platforms,
          webhookUrl,
          autoPublish,
        });
        setSelectedChannelId(created.id);
        onShowToast?.(`Activated Autopilot channel "${cleanName}"!`, 'success');
      }
      setShowForm(false);
      await refreshChannels();
    } catch (err: any) {
      onShowToast?.(`Failed to save channel: ${err.message}`, 'error');
    } finally {
      setSavingForm(false);
    }
  };

  const isChannelLimitedToday = (channel: AutopilotChannelDoc): boolean =>
    dailyLockedChannelIds.includes(channel.id) ||
    Boolean(channel.lastRunAt && channel.lastRunAt.slice(0, 10) === todayUtcDate);

  const watchAndFinalizeAutopilotRun = async (
    channel: AutopilotChannelDoc,
    pending: PendingAutopilotSession
  ) => {
    if (!uid) return;

    watchAbortRef.current?.abort();
    const controller = new AbortController();
    watchAbortRef.current = controller;
    savePendingAutopilotSession(pending);

    const topicFallback = pending.brokenRunTopic || pending.brokenRunTitle || channel.niche;
    if (pending.mode === 'rerender' && pending.brokenRunId) {
      setRerenderingRunId(pending.brokenRunId);
      setRerenderErrorMap((prev) => {
        if (!prev[pending.brokenRunId!]) return prev;
        const next = { ...prev };
        delete next[pending.brokenRunId!];
        return next;
      });
    } else {
      setLastRunError(null);
    }

    try {
      const completed = await watchServerJob<any>({
        streamUrl: pending.streamUrl,
        statusUrl: pending.statusUrl,
        signal: controller.signal,
        isCompleted: (u) => u?.stage === 'Completed',
        isFailed: (u) => u?.stage === 'Failed',
        getErrorMessage: (u) => u?.error || u?.detail || 'Autopilot render failed on the server.',
        onUpdate: (update) => {
          setLiveRun({
            channelId: channel.id,
            runId: update.runId || pending.runId,
            stage: update.stage || 'Compiling 1080x1920 MP4',
            detail: update.detail || 'Compiling 9:16 MP4 on server...',
            progress: typeof update.progress === 'number' ? update.progress : 10,
            topic: update.topic || topicFallback,
            reconnectingNote: undefined,
          });
        },
        onReconnecting: (note) => {
          setLiveRun((prev) =>
            prev
              ? {
                  ...prev,
                  reconnectingNote: note,
                }
              : {
                  channelId: channel.id,
                  runId: pending.runId,
                  stage: 'Reconnecting',
                  detail: note,
                  progress: 85,
                  topic: topicFallback,
                  reconnectingNote: note,
                }
          );
        },
      });

      const compiledVideoUrl = String(completed.videoUrl || '').trim();
      if (!compiledVideoUrl) {
        throw new Error(
          'Server finished rendering without returning a valid MP4 file URL. Please click Retry.'
        );
      }

      // Verify HEAD /api/download-mp4?id= size > 0 BEFORE persisting & enabling Download
      const headCheck = await headCheckMp4(compiledVideoUrl);
      if (
        !headCheck.available ||
        (typeof headCheck.sizeBytes === 'number' && headCheck.sizeBytes <= 0)
      ) {
        throw new Error(
          headCheck.reason ||
            'Compiled MP4 could not be verified on the server (0 bytes or missing). Please click Retry.'
        );
      }

      if (pending.mode === 'rerender') {
        const savedRun = await recordCompletedAutopilotRun(uid, channel, {
          runId: completed.runId || pending.runId,
          topic: completed.topic || topicFallback,
          title: pending.brokenRunTitle || completed.title || channel.channelName,
          script: completed.script || pending.brokenRunScript || '',
          sceneCount: completed.sceneCount || pending.brokenRunSceneCount || 5,
          durationSec: completed.durationSec || pending.brokenRunDurationSec || 30,
          status: 'awaiting_approval',
          videoUrl: compiledVideoUrl,
          coverUrl: completed.coverUrl || '',
          voiceoverUrl: completed.voiceoverUrl || '',
          errorMessage: '',
        });

        // Mark old missing awaiting_approval run as replaced (respecting firestore.rules)
        if (pending.brokenRunId && pending.brokenRunStatus === 'awaiting_approval') {
          await markRunStatus(
            uid,
            channel.id,
            pending.brokenRunId,
            'failed',
            'Replaced by re-rendered MP4 above.'
          ).catch(() => {});
        }

        if (completed.job) {
          setLastCompletedJobMap((prev) => ({ ...prev, [savedRun.id]: completed.job }));
        }

        // Pre-populate verified media status so Preview & Download enable immediately
        setMediaStatusMap((prev) => ({
          ...prev,
          [compiledVideoUrl]: {
            available: true,
            sizeBytes: headCheck.sizeBytes,
            contentType: headCheck.contentType || 'video/mp4',
          },
        }));

        // FREE missing-media re-render: 0 extra credits deducted!
        savePendingAutopilotSession(null);
        const updatedRuns = await loadEpisodeRuns(channel.id);
        setRuns(updatedRuns);
        setLiveRun(null);
        setRerenderingRunId(null);

        onShowToast?.(
          `Re-rendered "${savedRun.title}" for FREE (0 extra credits) — Preview & Download MP4 ready!`,
          'success'
        );
        return;
      }

      // Standard manual Autopilot channel generation
      const savedRun = await recordCompletedAutopilotRun(uid, channel, {
        runId: completed.runId || pending.runId,
        topic: completed.topic || channel.niche,
        title: completed.title || channel.channelName,
        script: completed.script || '',
        sceneCount: completed.sceneCount || 5,
        durationSec: completed.durationSec || 30,
        status: completed.publishStatus || 'awaiting_approval',
        videoUrl: compiledVideoUrl,
        coverUrl: completed.coverUrl || '',
        voiceoverUrl: completed.voiceoverUrl || '',
        errorMessage: completed.error || '',
      });

      if (completed.passUsed) {
        await onRefreshPasses?.();
        const usedMsg = `Pass used for "${savedRun.title}" — 0 credits charged!`;
        onPassNotice?.({ type: 'used', message: usedMsg });
        onShowToast?.(usedMsg, 'success');
      } else {
        if (completed.passRestored) {
          await onRefreshPasses?.();
          onPassNotice?.({
            type: 'info',
            message:
              'No AI video clips could be generated (quota fallback to animated artwork) — your Single True AI Video Pass was restored.',
          });
        }
        if (!ownerUnlimited && userProfile && pending.cost > 0) {
          await recordUserCreditsUsed(uid, userProfile.creditsUsed + pending.cost);
        }
      }

      if (Array.isArray(completed.aiUsageEvents) && completed.aiUsageEvents.length > 0) {
        const projId = completed.job?.jobId || completed.runId || pending.runId;
        void recordAiUsageBatch(completed.aiUsageEvents, projId);
        const videoType = completed.job?.scenes?.some((s: any) => s.mediaType === 'video')
          ? 'true_animation'
          : 'image_scenes';
        void recordExportedVideoCost({
          projectId: projId,
          title: completed.title || channel.channelName,
          videoType,
          durationSec: Number(completed.durationSec || 30),
          source: 'autopilot',
          usageEvents: completed.aiUsageEvents,
        });
      }
      if (completed.job) {
        setLastCompletedJobMap((prev) => ({ ...prev, [savedRun.id]: completed.job }));
      }
      if (Array.isArray(completed.postingResults) && completed.postingResults.length > 0) {
        for (const entry of completed.postingResults as PostingLogDoc[]) {
          void syncPostingLogEntryToFirestore(uid, entry);
        }
      }

      setMediaStatusMap((prev) => ({
        ...prev,
        [compiledVideoUrl]: {
          available: true,
          sizeBytes: headCheck.sizeBytes,
          contentType: headCheck.contentType || 'video/mp4',
        },
      }));

      savePendingAutopilotSession(null);
      await Promise.all([onRefreshProfile(), refreshChannels(), refreshPostingLogs(channel.id)]);
      const updatedRuns = await loadEpisodeRuns(channel.id);
      setRuns(updatedRuns);
      setLiveRun(null);

      if (!completed.passUsed) {
        onShowToast?.(
          completed.publishStatus === 'published'
            ? `Autopilot compiled & auto-published "${savedRun.title}"!`
            : `Autopilot compiled "${savedRun.title}" — ready for review & download!`,
          'success'
        );
      }
    } catch (err: any) {
      if (controller.signal.aborted) {
        return;
      }
      savePendingAutopilotSession(null);
      const errMsg = err?.message || 'Render failed on the server. Please click Retry.';
      setLiveRun(null);
      if (pending.mode === 'rerender') {
        setRerenderingRunId(null);
        if (pending.brokenRunId) {
          setRerenderErrorMap((prev) => ({
            ...prev,
            [pending.brokenRunId!]: errMsg,
          }));
        }
        onShowToast?.(`Re-render failed: ${errMsg}`, 'error');
      } else {
        setLastRunError(errMsg);
        onShowToast?.(`Autopilot failed: ${errMsg}`, 'error');
      }
    } finally {
      if (watchAbortRef.current === controller) {
        watchAbortRef.current = null;
      }
    }
  };

  // Auto-resume an in-flight render/re-render if the user reloaded or switched tabs mid-compile
  useEffect(() => {
    if (!authReady || !uid || channels.length === 0 || liveRun || rerenderingRunId) return;
    const pending = loadPendingAutopilotSession(uid);
    if (!pending || resumedSessionRunIdRef.current === pending.runId) return;
    const matchedChannel = channels.find((c) => c.id === pending.channelId);
    if (!matchedChannel) return;

    resumedSessionRunIdRef.current = pending.runId;
    setSelectedChannelId(matchedChannel.id);
    setLiveRun({
      channelId: matchedChannel.id,
      runId: pending.runId,
      stage: 'Resuming Render',
      detail: 'Reconnecting to your active server MP4 render...',
      progress: 50,
      topic: pending.brokenRunTopic || matchedChannel.niche,
      reconnectingNote: 'Checking server render progress...',
    });
    void watchAndFinalizeAutopilotRun(matchedChannel, pending);
  }, [authReady, uid, channels, liveRun, rerenderingRunId]);

  const handleRunChannelNow = async (channel: AutopilotChannelDoc) => {
    if (!uid || !userProfile) return;

    if (isChannelLimitedToday(channel)) {
      onShowToast?.(
        `Daily limit reached: "${channel.channelName}" already generated 1 Autopilot video today (${todayUtcDate}). Try again tomorrow (UTC).`,
        'info'
      );
      return;
    }

    const runFullAiVideo = useFullAiVideo && aiVideoUnlocked;
    const cost = computeCreditsForVideoLength(channel.videoLength, runFullAiVideo);
    const usePassForRun =
      !ownerUnlimited && runFullAiVideo && availableVideoPasses > 0 && creditsRemaining < cost;

    if (usePassForRun && channel.videoLength === '60s') {
      onShowToast?.(
        'Single Pass covers a 40s True AI Video max ($9.99). Switch length to 30s or 15s, or use credits.',
        'error'
      );
      return;
    }

    if (!ownerUnlimited && !usePassForRun && creditsRemaining < cost) {
      onShowToast?.(
        `Not enough credits (${creditsRemaining} left, need ${cost} for a ${channel.videoLength} ${
          runFullAiVideo ? 'True AI Video' : 'AI Images + Motion'
        } episode). Switch to Images + Motion, upgrade, or Build a 40s True AI Video ($9.99).`,
        'error'
      );
      if (runFullAiVideo) {
        onOpenUpgradeModal?.('agency_pro');
      }
      return;
    }

    watchAbortRef.current?.abort();
    setLastRunError(null);
    setSelectedChannelId(channel.id);
    setLiveRun({
      channelId: channel.id,
      runId: 'starting',
      stage: 'Queued',
      detail: `Starting hands-free ${channel.videoLength} ${
        usePassForRun
          ? 'AI Video (1 Pass • 0 cr)'
          : runFullAiVideo
          ? 'AI Video'
          : 'AI Images + Motion'
      } episode for "${channel.channelName}"...`,
      progress: 3,
    });

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/autopilot/run', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channelId: channel.id,
          channelName: channel.channelName,
          niche: channel.niche,
          visualStyle: channel.visualStyle,
          videoLength: channel.videoLength,
          voice: channel.voice,
          recentTopics: channel.recentTopics || [],
          platforms: channel.platforms,
          webhookUrl: channel.webhookUrl || userSettings.webhookUrl || '',
          autoPublish: channel.autoPublish,
          fullAnimatedVideo: runFullAiVideo,
          useVideoPass: usePassForRun,
          youtubeMinSpacingHours: userSettings.youtubeMinSpacingHours ?? 8,
          youtubeMaxPerDay: userSettings.youtubeMaxPerDay ?? 2,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.runId) {
        throw new Error(data.error || `Server rejected Autopilot run (HTTP ${res.status})`);
      }

      const pending: PendingAutopilotSession = {
        uid,
        runId: data.runId,
        channelId: channel.id,
        streamUrl: data.streamUrl || `/api/autopilot/stream/${encodeURIComponent(data.runId)}`,
        statusUrl: data.statusUrl || `/api/autopilot/status/${encodeURIComponent(data.runId)}`,
        mode: 'manual',
        cost,
        startedAt: Date.now(),
      };
      resumedSessionRunIdRef.current = data.runId;
      await watchAndFinalizeAutopilotRun(channel, pending);
    } catch (err: any) {
      setLiveRun(null);
      const errMsg = err?.message || 'Failed to start Autopilot episode generation.';
      setLastRunError(errMsg);
      onShowToast?.(`Autopilot error: ${errMsg}`, 'error');
    }
  };

  // FREE re-render for any Episode Queue item whose MP4 file is missing or 0 bytes (0 extra credits, never auto-posts)
  const handleRerenderEpisode = async (
    channel: AutopilotChannelDoc,
    brokenRun: AutopilotRunDoc
  ) => {
    if (!uid) {
      onShowToast?.('Sign in with Google to re-render missing episode videos.', 'info');
      return;
    }
    if (liveRun || rerenderingRunId) return;

    const topicToRender = (brokenRun.topic || brokenRun.title || channel.niche).trim();
    watchAbortRef.current?.abort();
    setRerenderingRunId(brokenRun.id);
    setRerenderErrorMap((prev) => {
      if (!prev[brokenRun.id]) return prev;
      const next = { ...prev };
      delete next[brokenRun.id];
      return next;
    });
    setLiveRun({
      channelId: channel.id,
      runId: 'rerendering',
      stage: 'Queued',
      detail: `Re-rendering "${brokenRun.title}" for FREE (0 extra credits)...`,
      progress: 4,
      topic: topicToRender,
    });

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/autopilot/run', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          channelId: channel.id,
          channelName: channel.channelName,
          niche: channel.niche,
          customTopic: topicToRender,
          isRerender: true,
          rerenderRunId: brokenRun.id,
          visualStyle: channel.visualStyle,
          videoLength: channel.videoLength,
          voice: channel.voice,
          recentTopics: (channel.recentTopics || []).filter(
            (t) => t.toLowerCase() !== topicToRender.toLowerCase()
          ),
          platforms: channel.platforms,
          webhookUrl: '',
          autoPublish: false,
          fullAnimatedVideo: false,
          useVideoPass: false,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.runId) {
        throw new Error(data.error || `Server rejected re-render (HTTP ${res.status})`);
      }

      const pending: PendingAutopilotSession = {
        uid,
        runId: data.runId,
        channelId: channel.id,
        streamUrl: data.streamUrl || `/api/autopilot/stream/${encodeURIComponent(data.runId)}`,
        statusUrl: data.statusUrl || `/api/autopilot/status/${encodeURIComponent(data.runId)}`,
        mode: 'rerender',
        cost: 0,
        brokenRunId: brokenRun.id,
        brokenRunTitle: brokenRun.title,
        brokenRunTopic: topicToRender,
        brokenRunScript: brokenRun.script,
        brokenRunSceneCount: brokenRun.sceneCount,
        brokenRunDurationSec: brokenRun.durationSec,
        brokenRunStatus: brokenRun.status,
        startedAt: Date.now(),
      };
      resumedSessionRunIdRef.current = data.runId;
      await watchAndFinalizeAutopilotRun(channel, pending);
    } catch (err: any) {
      setLiveRun(null);
      setRerenderingRunId(null);
      const errMsg = err?.message || 'Failed to start episode re-render.';
      setRerenderErrorMap((prev) => ({
        ...prev,
        [brokenRun.id]: errMsg,
      }));
      onShowToast?.(`Re-render error: ${errMsg}`, 'error');
    }
  };

  const handleApproveAndPublishRun = async (
    run: AutopilotRunDoc,
    overridePlatforms?: string[],
    opts?: { storyId?: string; postDate?: string; retryLogKey?: string }
  ) => {
    if (!uid || !selectedChannel) return;
    const hook = selectedChannel.webhookUrl?.trim() || userSettings.webhookUrl?.trim() || '';
    const rawVideoUrl = typeof run.videoUrl === 'string' ? run.videoUrl.trim() : '';

    const activePlatforms =
      overridePlatforms && overridePlatforms.length > 0 ? overridePlatforms : run.platforms;
    const storyId = opts?.storyId || run.id;
    const postDate = opts?.postDate || todayUtcDate;

    // Client-side pre-check against already-posted/locked logs for this story+platform+date
    const eligiblePlatforms = activePlatforms.filter((platform) => {
      const match = postingLogs.find(
        (l) =>
          (l.storyId === storyId || l.runId === run.id) &&
          l.platform === platform &&
          l.postDate === postDate
      );
      return !match || match.status === 'failed' || match.status === 'skipped';
    });

    if (eligiblePlatforms.length === 0) {
      onShowToast?.(
        `Duplicate prevented: "${run.title}" already posted (or locked) today on ${activePlatforms.join(', ')}.`,
        'info'
      );
      return;
    }

    if (opts?.retryLogKey) setRetryingLogKey(opts.retryLogKey);
    else setApprovingRunId(run.id);

    try {
      const absVideo = rawVideoUrl.startsWith('/')
        ? `${window.location.origin}${rawVideoUrl}`
        : rawVideoUrl;
      const rawCoverUrl = typeof run.coverUrl === 'string' ? run.coverUrl.trim() : '';
      const absCover = rawCoverUrl.startsWith('/')
        ? `${window.location.origin}${rawCoverUrl}`
        : rawCoverUrl;
      const headers = await getOptionalAuthHeaders();

      const res = await fetch('/api/webhook/auto-post', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jobId: run.id,
          exportId: run.id,
          storyId,
          channelId: selectedChannel.id,
          postDate,
          title: run.title,
          caption: `${run.title}\n\n${run.topic}`,
          hashtags: ['#shorts', '#untoldstories'],
          videoUrl: absVideo,
          video_url: absVideo,
          coverUrl: absCover,
          cover_url: absCover,
          duration_sec: run.durationSec,
          platforms: eligiblePlatforms,
          madeForKids: false,
          selfDeclaredMadeForKids: false,
          youtubeMinSpacingHours: userSettings.youtubeMinSpacingHours ?? 8,
          youtubeMaxPerDay: userSettings.youtubeMaxPerDay ?? 2,
          webhookUrl: hook || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.postingLogs)) {
        for (const entry of data.postingLogs as PostingLogDoc[]) {
          void syncPostingLogEntryToFirestore(uid, entry);
        }
      }
      await refreshPostingLogs(selectedChannel.id);

      if (data.duplicateBlocked && !data.webhookSent) {
        const noticeText =
          (Array.isArray(data.duplicateNotices) && data.duplicateNotices.join(' · ')) ||
          data.error ||
          data.message ||
          `Already posted to ${eligiblePlatforms.join(', ')} — duplicate blocked by Upload Guard`;
        onShowToast?.(noticeText, 'info');
        return;
      }

      if (data.skipped && data.warning) {
        onShowToast?.(data.warning, 'error');
        return;
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || `Publish webhook failed (HTTP ${res.status})`);
      }

      if (data.partialFailure && Array.isArray(data.failedPlatforms) && data.failedPlatforms.length > 0) {
        onShowToast?.(
          data.message ||
            `Partial publish — retry only failed platform(s): ${data.failedPlatforms
              .map((f: { platform: string }) => f.platform)
              .join(', ')}`,
          'info'
        );
      } else {
        await markRunStatus(uid, selectedChannel.id, run.id, 'published');
        const nextRuns = await loadEpisodeRuns(selectedChannel.id);
        setRuns(nextRuns);
        onShowToast?.(
          data.message || `Approved & dispatched "${run.title}" to ${eligiblePlatforms.join(', ')}!`,
          'success'
        );
      }
    } catch (err: any) {
      onShowToast?.(`Publish failed: ${err.message}`, 'error');
    } finally {
      setApprovingRunId(null);
      setRetryingLogKey(null);
    }
  };

  const handleSwitchPlan = async (tier: PlanTier) => {
    if (!uid) return;
    setSwitchingPlan(tier);
    try {
      await updateUserPlanTier(uid, tier);
      await onRefreshProfile();
      onShowToast?.(`Switched workspace plan to ${PLAN_CATALOG[tier].name}!`, 'success');
    } catch (err: any) {
      onShowToast?.(`Plan update failed: ${err.message}`, 'error');
    } finally {
      setSwitchingPlan(null);
    }
  };

  const togglePlatform = (p: string) => {
    setPlatforms((prev) =>
      prev.includes(p) ? (prev.length > 1 ? prev.filter((x) => x !== p) : prev) : [...prev, p]
    );
  };

  // Sign-In Gate
  if (!authReady) {
    return (
      <div className="p-10 rounded-2xl bg-slate-900/80 border border-slate-800 flex items-center justify-center gap-2 text-xs text-slate-400">
        <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
        Connecting your cloud workspace...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="flex flex-col gap-5">
        <AutopilotDailyControlCenter
          user={null}
          userProfile={null}
          ownerUnlimited={false}
          defaultWebhookUrl={userSettings.webhookUrl || ''}
          onRefreshProfile={onRefreshProfile}
          onShowToast={onShowToast}
        />

        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-amber-950/25 border border-amber-500/30 rounded-2xl p-8 text-center space-y-5 shadow-xl">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-400 flex items-center justify-center">
            <Rocket className="w-7 h-7" />
          </div>
          <div className="max-w-lg mx-auto space-y-2">
            <h3 className="text-xl font-black text-white">Hands-Free Channel Autopilot</h3>
            <p className="text-sm text-slate-300 leading-relaxed">
              Sign in with Google to save automated channels in the cloud, choose your posting
              cadence (every day, every other day, or 3×/week), track monthly credits, and let Gemini
              invent fresh non-repeating topics, render 9:16 MP4s, and dispatch them to social media.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 max-w-2xl mx-auto text-left">
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs font-bold text-amber-400 mb-1">1. Pick Cadence & Niche</div>
              <p className="text-[11px] text-slate-400">
                Daily, every other day, or weekly. Past 25 topics are remembered so nothing repeats.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs font-bold text-emerald-400 mb-1">2. Auto-Compile 9:16 MP4</div>
              <p className="text-[11px] text-slate-400">
                Script, 9:16 visuals, Gemini WAV voiceover, captions & FFmpeg MP4 built end-to-end.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800">
              <div className="text-xs font-bold text-indigo-400 mb-1">3. Approve or Auto-Post</div>
              <p className="text-[11px] text-slate-400">
                Hold in a 1-click approval queue or auto-publish to TikTok, Shorts & Reels via webhook.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              signInWithGoogle()
                .then((cred) => {
                  logSignupOnceForUser(cred?.user);
                })
                .catch((err) => onShowToast?.(`Sign-in failed: ${err.message}`, 'error'))
            }
            className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-sm shadow-lg inline-flex items-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4 fill-current" />
            Sign in with Google to Enable Autopilot
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Daily Autopilot Pipeline Control Center (@the1storyteller4you) */}
      <AutopilotDailyControlCenter
        user={user}
        userProfile={userProfile}
        ownerUnlimited={ownerUnlimited}
        defaultWebhookUrl={userSettings.webhookUrl || userProfile?.defaultWebhookUrl || ''}
        onRefreshProfile={onRefreshProfile}
        onShowToast={onShowToast}
      />

      {/* Subscription Tier & Credits Meter */}
      {userProfile && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 shadow-lg space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                <Crown className="w-4 h-4" />
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2 flex-wrap">
                  {PLAN_CATALOG[userProfile.planTier].name} Plan
                  {ownerUnlimited ? (
                    <span
                      data-testid="autopilot-plan-unlimited-badge"
                      className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/40"
                    >
                      ∞ Owner Unlimited
                    </span>
                  ) : (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      {creditsRemaining} / {userProfile.monthlyCredits} credits left
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-400">
                  {channels.length} of {PLAN_CATALOG[userProfile.planTier].maxChannels} channels •{' '}
                  <span className="text-slate-200 font-semibold">
                    {PLAN_CATALOG[userProfile.planTier].visualEngineLabel}
                  </span>{' '}
                  • Standard: 4/6/12 cr{aiVideoUnlocked ? ' • AI Video: 54/90/144 cr' : ''}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(PLAN_CATALOG) as PlanTier[]).map((tier) => {
                const active = userProfile.planTier === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    disabled={switchingPlan !== null || active}
                    onClick={() => handleSwitchPlan(tier)}
                    className={`px-2.5 py-1.5 rounded-xl text-[11px] font-mono font-bold border transition-all cursor-pointer disabled:cursor-default ${
                      active
                        ? 'bg-amber-500 text-slate-950 border-amber-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    {switchingPlan === tier ? '...' : `${PLAN_CATALOG[tier].name} (${PLAN_CATALOG[tier].priceLabel})`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="w-full h-2 bg-slate-950 rounded-full overflow-hidden border border-slate-800">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all"
              style={{
                width: ownerUnlimited
                  ? '100%'
                  : `${Math.min(
                      100,
                      Math.round(
                        ((userProfile.monthlyCredits - creditsRemaining) /
                          Math.max(1, userProfile.monthlyCredits)) *
                          100
                      )
                    )}%`,
              }}
            />
          </div>

          {/* Video Render Engine Selector (Protects Margins by Plan Tier) */}
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[11px] font-mono font-bold text-slate-400 uppercase">
              Episode Render Engine:
            </span>
            <div className="flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setUseFullAiVideo(false)}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  !useFullAiVideo || !aiVideoUnlocked
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>AI Images + Motion (4–12 cr)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!aiVideoUnlocked) {
                    onShowToast?.(
                      'Sign in with any VIP Plan or Build a 40s True AI Video ($9.99) to run Full AI Video episodes.',
                      'info'
                    );
                    onOpenUpgradeModal?.('creator_daily');
                    return;
                  }
                  setUseFullAiVideo(true);
                }}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                  useFullAiVideo && aiVideoUnlocked
                    ? 'bg-gradient-to-r from-indigo-500 to-purple-500 text-white shadow-sm'
                    : 'text-purple-200/80 hover:text-white'
                }`}
              >
                {aiVideoUnlocked ? (
                  <Video className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3 h-3 text-purple-300" />
                )}
                <span>
                  {availableVideoPasses > 0
                    ? `Full AI Video (1 Pass = 0 cr • 40s max • ${availableVideoPasses} left)`
                    : 'Full AI Video (54–144 cr)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Owner Warning Banner when Autopilot skipped webhook due to invalid/empty videoUrl */}
      {postingWarnings.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-950/45 border border-amber-500/50 flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-amber-100">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-black text-amber-300">
                Owner Warning: Autopilot skipped {postingWarnings.length} webhook
                {postingWarnings.length === 1 ? '' : 's'} (no valid public HTTPS videoUrl)
              </div>
              <p className="text-[11px] text-amber-200/90">
                {postingWarnings[0]?.errorMessage || 'Autopilot skipped: no valid videoUrl'} — Make
                webhook was NOT called so no invalid URL errors occur. Latest:{' '}
                <strong>{postingWarnings[0]?.storyTitle || 'Episode'}</strong> (
                {postingWarnings[0]?.postDate || todayUtcDate}).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void refreshPostingLogs(selectedChannelId)}
            className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold text-xs cursor-pointer shrink-0"
          >
            Refresh Log
          </button>
        </div>
      )}

      {/* Due Channels Alert Banner */}
      {dueChannels.length > 0 && !liveRun && !backgroundLiveRun && (
        <div className="p-3.5 rounded-2xl bg-emerald-950/40 border border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-emerald-200">
            <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>
              <strong>{dueChannels.length} channel(s) due right now</strong> — the background
              scheduler picks these up automatically within 60s, or you can trigger one now.
            </span>
          </div>
          <button
            type="button"
            onClick={() => handleRunChannelNow(dueChannels[0])}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs cursor-pointer"
          >
            Run Now ({dueChannels[0].channelName})
          </button>
        </div>
      )}

      {/* Live Autopilot Run Progress Bar (manual or background scheduled) */}
      {(liveRun || backgroundLiveRun) && (
        <div
          data-testid="autopilot-live-progress"
          className="p-4 rounded-2xl bg-slate-900 border border-amber-500/50 shadow-xl space-y-2.5"
        >
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-amber-300 flex items-center gap-2">
              <Loader2 className="w-4 h-4 animate-spin" />
              {backgroundLiveRun && !liveRun ? '[Scheduled Auto-Run] ' : ''}
              {(liveRun || backgroundLiveRun)!.stage}
            </span>
            <span className="font-mono font-bold text-amber-400">
              {(liveRun || backgroundLiveRun)!.progress}%
            </span>
          </div>
          <div className="w-full h-2.5 bg-slate-950 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-amber-500 to-amber-300 transition-all duration-300"
              style={{ width: `${(liveRun || backgroundLiveRun)!.progress}%` }}
            />
          </div>
          <p className="text-xs text-slate-300">{(liveRun || backgroundLiveRun)!.detail}</p>
          {liveRun?.reconnectingNote && (
            <p className="text-[11px] font-mono text-emerald-300 flex items-center gap-1.5">
              <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
              <span>{liveRun.reconnectingNote}</span>
            </p>
          )}
        </div>
      )}

      {lastRunError && !liveRun && (
        <div
          data-testid="autopilot-last-run-error"
          className="p-3.5 rounded-2xl bg-rose-950/45 border border-rose-500/45 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-100"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-rose-200">Episode generation failed:</strong> {lastRunError}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setLastRunError(null)}
            className="px-2.5 py-1 rounded-lg bg-slate-900 border border-rose-500/40 text-[11px] font-semibold text-rose-200 hover:bg-slate-800 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Channels Header & Create Button */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Calendar className="w-4 h-4 text-amber-400" />
            Your Automated Channels ({channels.length})
            {armedChannelsCount > 0 && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                {armedChannelsCount} Armed on Server
              </span>
            )}
          </h3>
          <p className="text-xs text-slate-400">
            Active channels generate and auto-publish on schedule even when your browser is closed.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateForm}
          className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          New Autopilot Channel
        </button>
      </div>

      {/* Create / Edit Channel Form */}
      {showForm && (
        <form
          onSubmit={handleSaveChannel}
          className="bg-slate-900 border border-amber-500/40 rounded-2xl p-5 space-y-4 shadow-xl"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-white">
              {editingChannelId ? 'Edit Autopilot Channel' : 'Create Hands-Free Autopilot Channel'}
            </h4>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="text-xs text-slate-400 hover:text-white cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                CHANNEL NAME
              </label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={channelName}
                onChange={(e) => setChannelName(e.target.value)}
                placeholder="e.g. Midnight Sci-Fi Shorts"
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white outline-none"
              />
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                POSTING TIME (UTC)
              </label>
              <input
                type="time"
                value={postTimeUtc}
                onChange={(e) => setPostTimeUtc(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
              />
            </div>
          </div>

          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
              NICHE & TOPIC DIRECTION (AI INVENTS NEW EPISODES AUTOMATICALLY)
            </label>
            <textarea
              rows={2}
              required
              minLength={4}
              maxLength={400}
              value={niche}
              onChange={(e) => setNiche(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl p-2.5 text-xs text-white outline-none"
            />
            <div className="flex flex-wrap gap-1.5 mt-1.5">
              {NICHE_IDEAS.map((idea) => (
                <button
                  key={idea}
                  type="button"
                  onClick={() => setNiche(idea)}
                  className="text-[10px] px-2 py-1 rounded-lg bg-slate-950 border border-slate-800 hover:border-amber-500/50 text-slate-300 cursor-pointer"
                >
                  {idea.slice(0, 38)}...
                </button>
              ))}
            </div>
          </div>

          {/* Cadence Cards */}
          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
              AUTOMATIC SCHEDULE CADENCE
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {CADENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCadence(opt.value)}
                  className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                    cadence === opt.value
                      ? 'border-amber-500 bg-amber-500/15 text-white'
                      : 'border-slate-800 bg-slate-950 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  <div className="text-xs font-bold">{opt.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{opt.desc}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Length, Voice, Style */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                VIDEO LENGTH
              </label>
              <div className="flex gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                {(['15s', '30s', '60s'] as const).map((len) => (
                  <button
                    key={len}
                    type="button"
                    onClick={() => setVideoLength(len)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-mono font-bold cursor-pointer ${
                      videoLength === len
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {len}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                GEMINI NARRATOR VOICE
              </label>
              <select
                value={voice}
                onChange={(e) => setVoice(e.target.value as AutopilotVoice)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                {VOICES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1">
                VISUAL STYLE PRESET
              </label>
              <select
                value={visualStyle}
                onChange={(e) => setVisualStyle(e.target.value)}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white"
              >
                {VISUAL_STYLE_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.id}>
                    {preset.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Target Platforms & Webhook */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
                TARGET SOCIAL PLATFORMS
              </label>
              <div className="flex flex-wrap gap-1.5">
                {ALL_PLATFORMS.map((p) => {
                  const active = platforms.includes(p);
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => togglePlatform(p)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                        active
                          ? 'border-indigo-500 bg-indigo-500/20 text-white'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-[10px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1 mb-1">
                <Globe className="w-3 h-3 text-indigo-400" />
                AUTO-POST WEBHOOK URL (MAKE.COM / N8N / AYRSHARE)
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hook.us1.make.com/..."
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-white font-mono outline-none"
              />
            </div>
          </div>

          {/* Auto-Publish vs Approval Mode */}
          <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={autoPublish}
              onChange={(e) => setAutoPublish(e.target.checked)}
              className="accent-amber-500 w-4 h-4"
            />
            <div className="text-xs">
              <span className="font-bold text-white block">
                100% Hands-Free Auto-Publish Immediately
              </span>
              <span className="text-[11px] text-slate-400">
                When checked, compiled MP4s dispatch automatically to your webhook right after
                rendering. Uncheck to hold episodes for 1-click review & approval.
              </span>
            </div>
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              disabled={savingForm}
              className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {savingForm ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Rocket className="w-3.5 h-3.5" />}
              {editingChannelId ? 'Save Schedule' : 'Activate Autopilot Channel'}
            </button>
          </div>
        </form>
      )}

      {/* Channel Cards */}
      {loadingChannels ? (
        <div className="p-8 text-center text-xs text-slate-400">Loading your channels...</div>
      ) : channels.length === 0 ? (
        <div className="p-8 rounded-2xl border border-dashed border-slate-800 text-center space-y-2">
          <p className="text-sm font-bold text-white">No Autopilot Channels Yet</p>
          <p className="text-xs text-slate-400">
            Create your first channel above to schedule automatic daily or every-other-day vertical
            videos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {channels.map((ch) => {
            const isSelected = ch.id === selectedChannelId;
            const isDue = ch.isActive && new Date(ch.nextRunAt).getTime() <= Date.now();
            const isRunningThis = liveRun?.channelId === ch.id;
            const cadenceLabel =
              CADENCE_OPTIONS.find((o) => o.value === ch.cadence)?.label || ch.cadence;

            return (
              <div
                key={ch.id}
                onClick={() => setSelectedChannelId(ch.id)}
                className={`p-4 rounded-2xl border transition-all cursor-pointer space-y-3 ${
                  isSelected
                    ? 'bg-slate-900 border-amber-500/60 shadow-lg'
                    : 'bg-slate-900/70 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white truncate">
                        {ch.channelName}
                      </span>
                      <span
                        className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-bold ${
                          ch.isActive
                            ? isDue
                              ? 'bg-emerald-500 text-slate-950'
                              : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {ch.isActive ? (isDue ? 'DUE NOW' : 'ACTIVE') : 'PAUSED'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2 mt-1">{ch.niche}</p>
                  </div>

                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      title={ch.isActive ? 'Pause schedule' : 'Resume schedule'}
                      onClick={() =>
                        toggleChannelActive(uid, ch.id, !ch.isActive)
                          .then(refreshChannels)
                          .catch((err) => onShowToast?.(err.message, 'error'))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    >
                      {ch.isActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      type="button"
                      title="Edit schedule"
                      onClick={() => openEditForm(ch)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      title="Delete channel"
                      onClick={() =>
                        deleteAutopilotChannel(uid, ch.id)
                          .then(async () => {
                            if (user) {
                              const idToken = await user.getIdToken().catch(() => '');
                              if (idToken) {
                                await fetch(
                                  `/api/autopilot/schedules/${encodeURIComponent(ch.id)}`,
                                  {
                                    method: 'DELETE',
                                    headers: { Authorization: `Bearer ${idToken}` },
                                  }
                                ).catch(() => {});
                              }
                            }
                            onShowToast?.(`Deleted "${ch.channelName}"`, 'info');
                            return refreshChannels();
                          })
                          .catch((err) => onShowToast?.(err.message, 'error'))
                      }
                      className="p-1.5 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-slate-300">
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-amber-300">
                    {cadenceLabel} @ {ch.postTimeUtc} UTC
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {ch.videoLength} • {ch.voice}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800">
                    {ch.autoPublish ? 'Auto-Post ON' : 'Approval Queue'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-950 border border-slate-800 text-emerald-300">
                    Image scenes default
                  </span>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-800/80 text-[11px]">
                  <span className="text-slate-400 font-mono flex items-center gap-1">
                    <Clock className="w-3 h-3 text-amber-400" />
                    Next: {new Date(ch.nextRunAt).toLocaleDateString()} • {ch.totalGenerated} built
                  </span>

                  <button
                    type="button"
                    disabled={liveRun !== null || isChannelLimitedToday(ch)}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRunChannelNow(ch);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                    title={
                      isChannelLimitedToday(ch)
                        ? 'Daily limit reached: max 1 Autopilot video per day per channel.'
                        : 'Generate 1 episode for today'
                    }
                  >
                    {isRunningThis ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Running...
                      </>
                    ) : isChannelLimitedToday(ch) ? (
                      <>
                        <CheckCircle2 className="w-3 h-3" />
                        1/1 Built Today
                      </>
                    ) : (
                      <>
                        <Sparkles className="w-3 h-3 fill-current" />
                        Generate Episode Now
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Episode Approval Queue & History for Selected Channel */}
      {selectedChannel && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <Film className="w-4 h-4 text-amber-400" />
                Episode Queue — {selectedChannel.channelName}
              </h4>
              <p className="text-xs text-slate-400">
                {selectedChannel.recentTopics?.length || 0} past topics memorized (AI never repeats
                them).
              </p>
            </div>
          </div>

          {loadingRuns ? (
            <div className="p-6 text-center text-xs text-slate-400">Loading episodes...</div>
          ) : runs.length === 0 ? (
            <div className="p-6 rounded-xl bg-slate-950 border border-slate-800 text-center text-xs text-slate-400">
              No episodes compiled for this channel yet. Click <strong>Generate Episode Now</strong>{' '}
              above to run the full automated pipeline (topic → script → 9:16 images → Gemini WAV →
              FFmpeg MP4).
            </div>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => {
                const videoUrl = (run.videoUrl || '').trim();
                const mediaStatus = videoUrl ? mediaStatusMap[videoUrl] : undefined;
                const isVerifying = Boolean(videoUrl && checkingMedia && !mediaStatus);
                const isMissingMedia =
                  !videoUrl || Boolean(mediaStatus && !mediaStatus.available);
                const isVerifiedPlayable = Boolean(videoUrl && mediaStatus?.available);
                const sizeLabel = formatBytesCompact(
                  mediaStatus?.sizeBytes || run.sizeBytes
                );
                const isRerenderingThis = rerenderingRunId === run.id;

                return (
                  <div
                    key={run.id}
                    data-testid={`episode-queue-card-${run.id}`}
                    className="p-3.5 rounded-xl bg-slate-950 border border-slate-800 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center"
                  >
                    {/* Video Preview */}
                    <div className="sm:col-span-3 aspect-[9/16] max-h-[200px] mx-auto w-full max-w-[115px] rounded-xl overflow-hidden bg-black border border-slate-800">
                      {isMissingMedia ? (
                        <div
                          data-testid={`episode-missing-media-${run.id}`}
                          className="w-full h-full flex flex-col items-center justify-center p-2 text-center gap-1.5 bg-slate-900/90 text-amber-300"
                        >
                          <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                          <span className="text-[10px] font-bold leading-tight">
                            Video file missing
                          </span>
                        </div>
                      ) : videoUrl ? (
                        <video
                          src={videoUrl}
                          poster={run.coverUrl || undefined}
                          controls
                          playsInline
                          preload="metadata"
                          onError={() => {
                            setMediaStatusMap((prev) => ({
                              ...prev,
                              [videoUrl]: {
                                available: false,
                                reason: MISSING_VIDEO_ERROR_MESSAGE,
                              },
                            }));
                          }}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-slate-600">
                          <Film className="w-6 h-6" />
                        </div>
                      )}
                    </div>

                    {/* Episode Details & Actions */}
                    <div className="sm:col-span-9 space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-white">{run.title}</span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase ${
                            run.status === 'published'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                              : run.status === 'failed'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                          }`}
                        >
                          {run.status === 'awaiting_approval' ? 'Awaiting Approval' : run.status}
                        </span>
                        {(run.mediaStatus === 'ready' || isVerifiedPlayable) && (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded font-bold uppercase bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                            Ready
                          </span>
                        )}
                        <span className="text-[10px] font-mono text-slate-400">
                          {run.sceneCount} scenes • {run.durationSec}s
                          {sizeLabel ? ` • ${sizeLabel}` : ''}
                        </span>
                      </div>

                      <p className="text-[11px] text-amber-300/90 font-medium">
                        Topic: {run.topic}
                      </p>
                      <p className="text-xs text-slate-400 line-clamp-2">{run.script}</p>

                      {rerenderErrorMap[run.id] && (
                        <div
                          data-testid={`episode-rerender-error-${run.id}`}
                          className="p-2.5 rounded-lg bg-rose-950/55 border border-rose-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-rose-100"
                        >
                          <div className="flex items-start gap-1.5 min-w-0">
                            <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-rose-200">Re-render failed:</strong>{' '}
                              {rerenderErrorMap[run.id]}
                            </span>
                          </div>
                          <button
                            type="button"
                            data-testid={`episode-retry-rerender-btn-${run.id}`}
                            disabled={Boolean(liveRun) || Boolean(rerenderingRunId)}
                            onClick={() => void handleRerenderEpisode(selectedChannel, run)}
                            className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Retry Re-Render (FREE)</span>
                          </button>
                        </div>
                      )}

                      {isMissingMedia && !rerenderErrorMap[run.id] && (
                        <div
                          data-testid={`episode-missing-banner-${run.id}`}
                          className="p-2.5 rounded-lg bg-amber-950/45 border border-amber-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-amber-100"
                        >
                          <div className="flex items-start gap-1.5 min-w-0">
                            <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>
                              <strong className="text-amber-200">{MISSING_VIDEO_ERROR_MESSAGE}</strong>{' '}
                              — re-render for <strong>FREE (0 extra credits)</strong> to restore playback &amp; MP4 download.
                            </span>
                          </div>
                          <button
                            type="button"
                            data-testid={`episode-rerender-btn-${run.id}`}
                            disabled={Boolean(liveRun) || Boolean(rerenderingRunId)}
                            onClick={() => void handleRerenderEpisode(selectedChannel, run)}
                            className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap disabled:opacity-50"
                          >
                            {isRerenderingThis ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <RefreshCw className="w-3.5 h-3.5" />
                            )}
                            <span>{isRerenderingThis ? 'Re-Rendering...' : 'Re-Render (FREE)'}</span>
                          </button>
                        </div>
                      )}

                      {run.errorMessage && (
                        <div className="p-2.5 rounded-lg bg-rose-950/40 border border-rose-500/30 text-rose-200 text-[11px] space-y-1">
                          <div className="flex items-center gap-1.5 text-rose-300 font-semibold">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{run.errorMessage}</span>
                          </div>
                          {run.errorMessage.toLowerCase().includes('youtube') && (
                            <p className="text-amber-200 text-[10px]">
                              💡 YouTube requires spacing between Shorts. You can publish to TikTok, Instagram & Facebook right now without waiting!
                            </p>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {videoUrl && (
                          <>
                            <button
                              type="button"
                              data-testid={`episode-download-btn-${run.id}`}
                              disabled={
                                isMissingMedia ||
                                isVerifying ||
                                downloadingRunId === run.id
                              }
                              title={
                                isMissingMedia
                                  ? MISSING_VIDEO_ERROR_MESSAGE
                                  : isVerifying
                                  ? 'Verifying MP4 file...'
                                  : undefined
                              }
                              onClick={async () => {
                                if (!isVerifiedPlayable) {
                                  onShowToast?.(MISSING_VIDEO_ERROR_MESSAGE, 'error');
                                  return;
                                }
                                setDownloadingRunId(run.id);
                                try {
                                  const cleanFilename = sanitizeMediaFilename(
                                    run.title || run.id,
                                    'mp4'
                                  );
                                  const res = await downloadMediaFile(videoUrl, cleanFilename);
                                  const sz = formatBytesCompact(
                                    res.sizeBytes || mediaStatus?.sizeBytes
                                  );
                                  onShowToast?.(
                                    `Downloading ${res.filename}${sz ? ` (${sz})` : ''}!`,
                                    'success'
                                  );
                                } catch (err: any) {
                                  const msg = err?.message || MISSING_VIDEO_ERROR_MESSAGE;
                                  if (
                                    msg.toLowerCase().includes('missing') ||
                                    msg.toLowerCase().includes('re-render')
                                  ) {
                                    setMediaStatusMap((prev) => ({
                                      ...prev,
                                      [videoUrl]: {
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
                              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:bg-slate-900 disabled:text-slate-500 disabled:border-slate-800 text-emerald-300 text-xs font-bold flex items-center gap-1.5 border border-emerald-500/30 cursor-pointer disabled:cursor-not-allowed"
                            >
                              {downloadingRunId === run.id || isVerifying ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>
                                {isVerifying
                                  ? 'Checking MP4...'
                                  : downloadingRunId === run.id
                                  ? 'Downloading...'
                                  : sizeLabel
                                  ? `Download MP4 (${sizeLabel})`
                                  : 'Download MP4'}
                              </span>
                            </button>

                            {isVerifiedPlayable && (
                              <a
                                data-testid={`episode-open-video-btn-${run.id}`}
                                href={buildDownloadMp4ProxyUrl(videoUrl, { inline: true })}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Mobile fallback: open video and Long-Press to Save"
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-amber-300 hover:text-amber-200 text-xs font-bold flex items-center gap-1 border border-slate-700"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Open Video (Long-Press to Save)</span>
                              </a>
                            )}
                          </>
                        )}

                        {run.status === 'awaiting_approval' &&
                          !isMissingMedia &&
                          run.serverRunId && (
                            <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              Ready in Autopilot Queue — post from there to avoid duplicates
                            </span>
                          )}

                        {run.status === 'awaiting_approval' &&
                          !isMissingMedia &&
                          !run.serverRunId && (
                          <>
                            {run.platforms.some((p) => p.toLowerCase().includes('youtube')) && (
                              <button
                                type="button"
                                disabled={approvingRunId === run.id}
                                onClick={() =>
                                  handleApproveAndPublishRun(
                                    run,
                                    run.platforms.filter((p) => !p.toLowerCase().includes('youtube'))
                                  )
                                }
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40 shadow-sm"
                                title="Publish immediately to TikTok, Instagram Reels, and Facebook without waiting for YouTube"
                              >
                                {approvingRunId === run.id ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Zap className="w-3.5 h-3.5 text-amber-300" />
                                )}
                                Publish without YouTube (TikTok & IG)
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={approvingRunId === run.id}
                              onClick={() => handleApproveAndPublishRun(run)}
                              className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                            >
                              {approvingRunId === run.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Send className="w-3.5 h-3.5" />
                              )}
                              Approve All ({run.platforms.length})
                            </button>
                          </>
                        )}

                        {run.status === 'published' && (
                          <span className="text-[11px] text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Dispatched to {run.platforms.join(', ')}
                          </span>
                        )}

                        {lastCompletedJobMap[run.id] && (
                          <button
                            type="button"
                            onClick={() => onLoadEpisodeInStudio(lastCompletedJobMap[run.id])}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1.5 border border-slate-700 cursor-pointer"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Open in Editor
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Per-Platform Posting Log (Duplicate Prevention & Failed-Only Retry) */}
      {selectedChannel && (
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Posting Log — Duplicate Protection Active
              </h4>
              <p className="text-xs text-slate-400">
                Each story posts once per platform per day (key:{' '}
                <code className="font-mono text-[10px] text-slate-300">storyId+platform+date</code>
                ). Max 1 Autopilot video/day/channel.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void refreshPostingLogs(selectedChannel.id)}
              className="px-3 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-[11px] font-bold text-slate-300 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" />
              Refresh Log
            </button>
          </div>

          {postingLogs.length === 0 ? (
            <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 text-xs text-slate-400 text-center">
              No platform posts recorded for this channel yet. Every dispatch will appear here with
              its idempotency key and status.
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {postingLogs.map((entry) => {
                const matchingRun = runs.find(
                  (r) => r.id === entry.runId || r.id === entry.storyId
                );
                const statusClass =
                  entry.status === 'posted'
                    ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                    : entry.status === 'skipped_duplicate'
                    ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                    : entry.status === 'skipped'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                    : entry.status === 'posting'
                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    : 'bg-rose-500/15 text-rose-300 border-rose-500/35';

                return (
                  <div
                    key={entry.idempotencyKey}
                    className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-white truncate max-w-[240px]">
                          {entry.storyTitle}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-indigo-300">
                          {entry.platform}
                        </span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded border font-bold uppercase ${statusClass}`}>
                          {entry.status.replace('_', ' ')}
                        </span>
                        <span className="text-[10px] font-mono text-slate-500">
                          {entry.postDate} • #{entry.attempts}
                        </span>
                      </div>
                      <div className="text-[10px] font-mono text-slate-500 truncate max-w-[440px]">
                        key: {entry.idempotencyKey}
                      </div>
                      {entry.errorMessage &&
                        (entry.status === 'failed' || entry.status === 'skipped') && (
                          <div
                            className={`text-[11px] ${
                              entry.status === 'skipped' ? 'text-amber-300 font-semibold' : 'text-rose-300'
                            }`}
                          >
                            {entry.errorMessage}
                          </div>
                        )}
                    </div>

                    {entry.status === 'failed' && matchingRun && (
                      <button
                        type="button"
                        disabled={retryingLogKey === entry.idempotencyKey}
                        onClick={() =>
                          handleApproveAndPublishRun(matchingRun, [entry.platform], {
                            storyId: entry.storyId,
                            postDate: entry.postDate,
                            retryLogKey: entry.idempotencyKey,
                          })
                        }
                        className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        {retryingLogKey === entry.idempotencyKey ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3 h-3" />
                        )}
                        Retry {entry.platform} Only
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
