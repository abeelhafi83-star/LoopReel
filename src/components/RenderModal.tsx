import React, { useEffect, useRef, useState } from 'react';
import { Player } from '@remotion/player';
import { FacelessVideo } from '../../remotion/FacelessVideo';
import { RenderJob, RenderProgress } from '../types/renderManifest';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  buildDownloadMp4ProxyUrl,
  DEFAULT_MP4_DOWNLOAD_FILENAME,
  downloadMediaFile,
  headCheckMp4,
  sanitizeMediaFilename,
} from '../utils/downloadMedia';
import { watchServerJob } from '../utils/watchServerJob';
import { auth } from '../firebase';
import {
  FREE_TRIAL_MAX_DURATION_SEC,
} from '../data/freeTrialClient';
import { logFreeVideoStartedOnce } from '../data/activityTracker';
import { buildLoopReelShareText } from '../data/templatePacks';
import { buildSafeExportKey } from '../data/videoRatings';
import { PostExportRatingPrompt } from './PostExportRatingPrompt';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  Film,
  Gift,
  Image as ImageIcon,
  Loader2,
  Play,
  RefreshCw,
  Send,
  Share2,
  X,
} from 'lucide-react';
import type { FoundingCreatorStatus } from '../data/foundingCreatorClient';
import { useAppLanguage } from '../data/i18n';
import { useLocalizeRemotionPlayerAria } from '../utils/useLocalizeRemotionPlayerAria';

interface RenderModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: RenderJob;
  isSignedIn?: boolean;
  freeTrialEligible?: boolean;
  freeTrialUsed?: boolean;
  onSignInForFreeTrial?: () => void;
  onFreeTrialCompleted?: (info: { projectId: string; durationSec: number }) => void;
  onOpenPlans?: () => void;
  foundingStatus?: FoundingCreatorStatus | null;
  onClaimFoundingCreator?: () => void;
  onRenderComplete?: (result: { videoUrl: string; coverUrl: string; fileSizeMb?: number }) => void;
  onOpenAutoPost?: (videoUrl: string, coverUrl: string) => void;
}

export const RenderModal: React.FC<RenderModalProps> = ({
  isOpen,
  onClose,
  job,
  isSignedIn = false,
  freeTrialEligible = false,
  freeTrialUsed = false,
  onSignInForFreeTrial,
  onFreeTrialCompleted,
  onOpenPlans,
  foundingStatus = null,
  onClaimFoundingCreator,
  onRenderComplete,
  onOpenAutoPost,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [downloadingAsset, setDownloadingAsset] = useState<'mp4' | 'cover' | null>(null);
  const [progress, setProgress] = useState<RenderProgress | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [retryingUploadOnly, setRetryingUploadOnly] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [copiedShare, setCopiedShare] = useState(false);
  const [exportedAsFreeTrial, setExportedAsFreeTrial] = useState(false);

  const watchAbortRef = useRef<AbortController | null>(null);
  const freeTrialAttemptRef = useRef(false);
  const freeTrialRecordedRef = useRef(false);
  const previewPlayerWrapRef = useRef<HTMLDivElement | null>(null);
  useLocalizeRemotionPlayerAria(previewPlayerWrapRef, isEs, isOpen);

  const sceneDurationSec = job.scenes.reduce((s, sc) => s + (Number(sc.durationSec) || 3), 0);
  const totalDurationSec = sceneDurationSec + (freeTrialEligible ? 1.5 : 0);
  const totalFrames = Math.max(30, Math.round(totalDurationSec * (job.fps || 30)));
  const hasTrueAnimationScene = job.scenes.some((s) => s.mediaType === 'video');
  const exceedsFreeDuration = sceneDurationSec > FREE_TRIAL_MAX_DURATION_SEC + 0.5;
  const canExportFreeNow = freeTrialEligible && !hasTrueAnimationScene && !exceedsFreeDuration;
  const previewJob: RenderJob =
    freeTrialEligible && !hasTrueAnimationScene && !exceedsFreeDuration
      ? {
          ...job,
          branding: {
            showWatermark: false,
            watermarkText: '',
            showEndCard: true,
            endCardContext: 'free-trial',
            endCardVersion: 1,
          },
        }
      : job;

  useEffect(() => {
    if (!isOpen) {
      watchAbortRef.current?.abort();
      watchAbortRef.current = null;
      return;
    }

    return () => {
      watchAbortRef.current?.abort();
      watchAbortRef.current = null;
    };
  }, [isOpen, job]);

  if (!isOpen) return null;

  const startRealRender = async (opts?: { useFreeTrial?: boolean }) => {
    const user = auth.currentUser;
    if (!isSignedIn || !user) {
      if (onSignInForFreeTrial) {
        onSignInForFreeTrial();
        return;
      }
      setRenderError('Please sign up free with Google to compile or export MP4 videos.');
      return;
    }

    const useFreeTrial = Boolean(opts?.useFreeTrial);
    freeTrialAttemptRef.current = useFreeTrial;
    freeTrialRecordedRef.current = false;
    setExportedAsFreeTrial(false);
    setIsRendering(true);
    setRenderError(null);
    setProgress({
      jobId: job.jobId,
      stage: 'Preparing Assets',
      progress: 3,
      currentFrame: 0,
      totalFrames,
      fps: job.fps || 30,
      durationSec: totalDurationSec,
    });

    watchAbortRef.current?.abort();
    watchAbortRef.current = null;

    try {
      const token = await user.getIdToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      };
      let payloadJob: RenderJob = job;

      if (useFreeTrial) {
        payloadJob = {
          ...job,
          branding: {
            showWatermark: false,
            watermarkText: '',
            showEndCard: true,
            endCardContext: 'free-trial',
            endCardVersion: 1,
          },
        };
      }

      const res = await fetch('/api/render', {
        method: 'POST',
        headers,
        body: JSON.stringify({ job: payloadJob, engine: 'ffmpeg', useFreeTrial }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Server rejected render (HTTP ${res.status})`);
      }

      if (useFreeTrial || freeTrialEligible) {
        logFreeVideoStartedOnce(job.jobId);
      }

      const handleCompletedUpdate = (update: RenderProgress) => {
        if ((update.freeTrialUsed || freeTrialAttemptRef.current) && !freeTrialRecordedRef.current) {
          freeTrialRecordedRef.current = true;
          setExportedAsFreeTrial(true);
          onFreeTrialCompleted?.({
            projectId: job.jobId,
            durationSec: totalDurationSec,
          });
        }
        onRenderComplete?.({
          videoUrl: update.videoUrl || '',
          coverUrl: update.coverUrl || '',
          fileSizeMb: update.fileSizeMb,
        });
      };

      const streamUrl = data.streamUrl || `/api/render/stream/${encodeURIComponent(job.jobId)}`;
      const pollUrl = data.pollUrl || `/api/render/progress/${encodeURIComponent(job.jobId)}`;

      watchAbortRef.current?.abort();
      const controller = new AbortController();
      watchAbortRef.current = controller;

      const completed = await watchServerJob<RenderProgress>({
        streamUrl,
        statusUrl: pollUrl,
        signal: controller.signal,
        isCompleted: (u) => u?.stage === 'Completed' && Boolean(u?.videoUrl),
        isFailed: (u) => u?.stage === 'Failed',
        getErrorMessage: (u) => u?.error || 'FFmpeg video compilation failed.',
        onUpdate: (update) => {
          setProgress(update);
        },
        onReconnecting: () => {
          setProgress((prev) =>
            prev
              ? { ...prev, stage: prev.stage || 'Compositing Captions & Audio' }
              : {
                  jobId: job.jobId,
                  stage: 'Compositing Captions & Audio',
                  progress: 88,
                  currentFrame: 0,
                  totalFrames,
                  fps: job.fps || 30,
                  durationSec: totalDurationSec,
                }
          );
        },
      });

      const head = await headCheckMp4(completed.videoUrl || '');
      if (!head.available || (typeof head.sizeBytes === 'number' && head.sizeBytes <= 0)) {
        throw new Error(
          head.reason || 'Compiled MP4 could not be verified on server (0 bytes or missing). Please retry.'
        );
      }

      setProgress(completed);
      setIsRendering(false);
      handleCompletedUpdate(completed);
    } catch (err: any) {
      if (watchAbortRef.current?.signal.aborted) return;
      freeTrialAttemptRef.current = false;
      setIsRendering(false);
      setRenderError(err?.message || 'Failed to start server-side MP4 render.');
    }
  };

  const handleRetryUploadOnly = async () => {
    const filename =
      progress?.retryUploadFilename ||
      (progress?.localVideoUrl
        ? progress.localVideoUrl.split('/').pop()?.split('?')[0] || ''
        : '');
    if (!filename || retryingUploadOnly) return;
    setRetryingUploadOnly(true);
    setRenderError(null);
    setProgress((prev) =>
      prev
        ? { ...prev, stage: 'Uploading to Cloud Storage', progress: 96, error: undefined }
        : prev
    );
    try {
      const res = await fetch('/api/media/retry-upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename,
          jobId: job.jobId,
          mediaId: progress?.mediaId,
          title: job.title,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        throw new Error(data.error || `Retry upload failed (HTTP ${res.status}).`);
      }
      const completed: RenderProgress = {
        ...(progress || {
          jobId: job.jobId,
          currentFrame: totalFrames,
          totalFrames,
          fps: job.fps || 30,
          durationSec: totalDurationSec,
        }),
        stage: 'Completed',
        progress: 100,
        videoUrl: data.videoUrl || data.mediaUrl,
        localVideoUrl: data.localVideoUrl || progress?.localVideoUrl,
        mediaId: data.mediaId || progress?.mediaId,
        fileSizeBytes: data.sizeBytes ?? progress?.fileSizeBytes,
        fileSizeMb: data.fileSizeMb ?? progress?.fileSizeMb,
        storageMode: data.storageMode,
        verifiedPublicHead: Boolean(data.publicHeadVerified),
        publicHeadStatus: data.publicHeadStatus,
        uploadFailed: false,
        uploadError: undefined,
        error: undefined,
      };
      setProgress(completed);
      onRenderComplete?.({
        videoUrl: completed.videoUrl || '',
        coverUrl: completed.coverUrl || '',
        fileSizeMb: completed.fileSizeMb,
      });
    } catch (err: any) {
      const msg = err?.message || 'Retry upload failed.';
      setRenderError(msg);
      setProgress((prev) =>
        prev
          ? {
              ...prev,
              stage: 'Failed',
              progress: 96,
              uploadFailed: true,
              uploadError: msg,
              retryUploadFilename: filename,
              error: msg,
            }
          : prev
      );
    } finally {
      setRetryingUploadOnly(false);
    }
  };

  const isCompleted = progress?.stage === 'Completed' && Boolean(progress.videoUrl);

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-4xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isEs ? `Exportar Video MP4 9:16 — ${job.title}` : `Export 9:16 MP4 Video — ${job.title}`}
              </h3>
              <p className="text-xs text-slate-400 font-mono">
                1080×1920 • {job.fps || 30}fps • {totalDurationSec.toFixed(1)}s • HD MP4
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex-1">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Left: 9:16 Video Preview (Actual rendered MP4 once completed, otherwise live Remotion player) */}
              <div className="md:col-span-5 flex flex-col items-center">
                <div
                  ref={previewPlayerWrapRef}
                  className="w-full max-w-[270px] aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 shadow-xl relative"
                >
                  {isCompleted && progress?.videoUrl ? (
                    <video
                      src={progress.videoUrl}
                      controls
                      playsInline
                      className="w-full h-full object-cover bg-black"
                    />
                  ) : (
                    <Player
                      component={FacelessVideo}
                      inputProps={{ job: previewJob }}
                      durationInFrames={totalFrames}
                      compositionWidth={1080}
                      compositionHeight={1920}
                      fps={job.fps || 30}
                      numberOfSharedAudioTags={12}
                      controls
                      style={{ width: '100%', height: '100%' }}
                    />
                  )}
                </div>
                <span className="text-[11px] font-mono text-slate-400 mt-2">
                  {isCompleted
                    ? isEs
                      ? 'Reproduciendo tu MP4 listo'
                      : 'Playing Final Compiled MP4'
                    : isEs
                      ? 'Vista previa antes de exportar'
                      : 'Pre-Export Story Preview'}
                </span>
              </div>

              {/* Right: Export Controls & Real Progress */}
              <div className="md:col-span-7 flex flex-col gap-4">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isEs ? 'Escenas' : 'Scenes'}</span>
                    <span className="font-mono text-white font-bold">
                      {job.scenes.length} {isEs ? 'clips' : 'clips'} ({job.scenes.filter((s) => s.mediaUrl).length}{' '}
                      {isEs ? 'con imagen' : 'with visuals'})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isEs ? 'Voz en off' : 'Voiceover Track'}</span>
                    <span className="font-mono font-bold text-emerald-400">
                      {job.audio.voiceoverUrl
                        ? isEs
                          ? 'Incluida (Audio HD)'
                          : 'Included (HD Audio)'
                        : isEs
                          ? 'Solo música de fondo'
                          : 'Music Track Only'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isEs ? 'Subtítulos dinámicos' : 'Kinetic Subtitles'}</span>
                    <span className="font-mono text-amber-400 font-bold">
                      {job.captions.enabled
                        ? isEs
                          ? `${job.captions.words.length} palabras sincronizadas`
                          : `${job.captions.words.length} timed words`
                        : isEs
                          ? 'Desactivados'
                          : 'Off'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">{isEs ? 'Formato de salida' : 'Output Format'}</span>
                    <span className="font-mono text-slate-200">
                      1080×1920 • {isEs ? 'Vertical HD MP4' : 'Vertical HD MP4'}
                    </span>
                  </div>
                </div>

                {renderError && (
                  <div
                    data-testid="render-error-banner"
                    className="p-3.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex flex-col gap-2.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-bold text-rose-300 mb-0.5">
                          {progress?.uploadFailed
                            ? 'Cloud Storage Upload Error (MP4 Already Compiled)'
                            : 'Compilation Error'}
                        </div>
                        <p className="break-words">{renderError}</p>
                      </div>
                    </div>
                    {(progress?.uploadFailed || progress?.retryUploadFilename) && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          data-testid="retry-upload-only-btn"
                          disabled={retryingUploadOnly || isRendering}
                          onClick={() => void handleRetryUploadOnly()}
                          className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {retryingUploadOnly ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {retryingUploadOnly ? 'Retrying Upload...' : 'Retry Upload Only'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}

                {progress && (
                  <div className="p-4 rounded-xl bg-slate-950 border border-slate-800 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white flex items-center gap-2">
                        {isRendering ? (
                          <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        ) : null}
                        {progress.stage}
                      </span>
                      <span className="font-mono font-bold text-amber-400">
                        {progress.progress}%
                      </span>
                    </div>

                    <div className="w-full h-2.5 bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isCompleted
                            ? 'bg-emerald-500'
                            : progress.stage === 'Failed'
                            ? 'bg-rose-500'
                            : 'bg-gradient-to-r from-amber-500 to-amber-300'
                        }`}
                        style={{ width: `${progress.progress}%` }}
                      />
                    </div>

                    <div className="flex flex-wrap justify-between text-[11px] font-mono text-slate-400">
                      <span>
                        Frame {progress.currentFrame} / {progress.totalFrames}
                      </span>
                      <span>
                        Elapsed: {progress.elapsedSec ?? 0}s
                        {progress.fileSizeMb ? ` • ${progress.fileSizeMb} MB` : ''}
                      </span>
                    </div>
                  </div>
                )}

                {/* Free Trial Status & Actions */}
                {!isCompleted && !isSignedIn && onSignInForFreeTrial && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-0.5 text-xs">
                      <div className="font-black text-emerald-300 flex items-center gap-1.5">
                        <Gift className="w-4 h-4" />
                        Try 1 video free (up to 45s)
                      </div>
                      <p className="text-[11px] text-slate-300">
                        Clean image scenes with motion, voiceover, captions & a silent 2s LoopReel end card. No true AI animation included.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onSignInForFreeTrial}
                      className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs shrink-0 cursor-pointer"
                    >
                      Try 1 video free
                    </button>
                  </div>
                )}

                {!isCompleted && isSignedIn && freeTrialEligible && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/40 border border-emerald-500/40 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-black text-emerald-300 flex items-center gap-1.5">
                        <Gift className="w-4 h-4" />
                        1 Free Video Ready
                      </span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-200 border border-emerald-500/30">
                        Up to {FREE_TRIAL_MAX_DURATION_SEC}s scenes • Clean + end card
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Export 1 image-scene video free with clean scenes, cinematic camera motion, voiceover, captions, and a 1.5-second LoopReel end card. True AI animation is not included in the free trial.
                    </p>
                    {(hasTrueAnimationScene || exceedsFreeDuration) && (
                      <div className="p-2 rounded-lg bg-amber-950/50 border border-amber-500/35 text-[11px] text-amber-200">
                        {hasTrueAnimationScene
                          ? 'This project includes a True AI Video scene. Switch all scenes to AI Images + Camera Motion for your free 60s Story Reel, or pick a plan / Build a 40s True AI Video ($9.99).'
                          : `This video has ${sceneDurationSec.toFixed(1)}s of scenes. Shorten scenes to ${FREE_TRIAL_MAX_DURATION_SEC}s or less to use your free video, or upgrade to a plan.`}
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => startRealRender({ useFreeTrial: true })}
                      disabled={isRendering || !canExportFreeNow}
                      className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow transition-all cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      Export My 1 Free Video ({FREE_TRIAL_MAX_DURATION_SEC}s max)
                    </button>
                  </div>
                )}

                {!isCompleted && isSignedIn && freeTrialUsed && !freeTrialEligible && (
                  <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <div className="space-y-0.5">
                      <div className="font-bold text-amber-300">Free trial used</div>
                      <p className="text-[11px] text-slate-300">
                        Plans start at $14.99 / $28.99 / $58.99 mo, or Build a 40s True AI Video ($9.99).
                      </p>
                    </div>
                    {onOpenPlans && (
                      <button
                        type="button"
                        onClick={onOpenPlans}
                        className="px-3.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 font-bold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                      >
                        <Crown className="w-3.5 h-3.5" />
                        View Plans
                      </button>
                    )}
                  </div>
                )}

                {/* Primary Actions */}
                {!isCompleted ? (
                  !isSignedIn && onSignInForFreeTrial ? (
                    <button
                      type="button"
                      onClick={onSignInForFreeTrial}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all cursor-pointer"
                    >
                      <Gift className="w-4 h-4" />
                      {isEs ? 'Regístrate gratis para exportar 1 video gratis' : 'Sign Up Free to Export My 1 Free Video'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => startRealRender()}
                      disabled={isRendering}
                      className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-sm shadow-lg flex items-center justify-center gap-2 transition-all disabled:opacity-50 cursor-pointer"
                    >
                      {isRendering ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {isEs ? 'Compilando MP4 1080×1920...' : 'Compiling Real 1080×1920 MP4 on Server...'}
                        </>
                      ) : (
                        <>
                          <Play className="w-4 h-4 fill-current" />
                          {isEs ? 'Compilar MP4 HD + Portada' : 'Compile Real MP4 + Cover Frame'}
                        </>
                      )}
                    </button>
                  )
                ) : (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        disabled={downloadingAsset === 'mp4'}
                        onClick={async () => {
                          if (!isSignedIn) {
                            onSignInForFreeTrial?.();
                            return;
                          }
                          if (!progress.videoUrl) return;
                          setDownloadingAsset('mp4');
                          try {
                            await downloadMediaFile(
                              progress.videoUrl,
                              DEFAULT_MP4_DOWNLOAD_FILENAME,
                              { useDefaultLoopreelName: true }
                            );
                          } catch (err: any) {
                            setRenderError(err?.message || 'Failed to download MP4.');
                          } finally {
                            setDownloadingAsset(null);
                          }
                        }}
                        className="py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow transition-colors cursor-pointer disabled:opacity-60"
                      >
                        {downloadingAsset === 'mp4' ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Download className="w-4 h-4" />
                        )}
                        {downloadingAsset === 'mp4'
                          ? 'Saving MP4...'
                          : `Download MP4 (${progress.fileSizeMb} MB)`}
                      </button>

                      {progress.coverUrl && (
                        <button
                          type="button"
                          disabled={downloadingAsset === 'cover'}
                          onClick={async () => {
                            if (!progress.coverUrl) return;
                            setDownloadingAsset('cover');
                            try {
                              await downloadMediaFile(
                                progress.coverUrl,
                                sanitizeMediaFilename(`${job.title || job.jobId}_cover`, 'jpg')
                              );
                            } catch (err: any) {
                              setRenderError(err?.message || 'Failed to download Cover JPG.');
                            } finally {
                              setDownloadingAsset(null);
                            }
                          }}
                          className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs border border-slate-700 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          {downloadingAsset === 'cover' ? (
                            <Loader2 className="w-4 h-4 animate-spin text-amber-400" />
                          ) : (
                            <ImageIcon className="w-4 h-4 text-amber-400" />
                          )}
                          {downloadingAsset === 'cover' ? 'Saving JPG...' : 'Download 1.0s Cover JPG'}
                        </button>
                      )}
                    </div>

                    {progress.videoUrl && (
                      <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between gap-2 text-[11px] text-slate-400">
                        <span>Mobile blocked? Tap Open Video, then Long-Press to Save.</span>
                        <a
                          href={buildDownloadMp4ProxyUrl(progress.videoUrl, { inline: true })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold whitespace-nowrap shrink-0"
                        >
                          Open Video
                        </a>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {onOpenAutoPost && progress.videoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenAutoPost(progress.videoUrl!, progress.coverUrl || '')
                          }
                          className="py-2.5 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Dispatch to 4-Platform Auto-Post
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => startRealRender()}
                        className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-semibold text-xs border border-slate-700 cursor-pointer"
                      >
                        Re-Compile MP4
                      </button>
                    </div>

                    {/* Prefilled Share Panel with https://tryloopreel.com */}
                    {(() => {
                      const shareText = buildLoopReelShareText(job.title);
                      const encodedText = encodeURIComponent(shareText);
                      const encodedUrl = encodeURIComponent('https://tryloopreel.com');
                      return (
                        <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                              <Share2 className="w-3.5 h-3.5" />
                              Share your video (prefilled caption)
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono">
                              tryloopreel.com
                            </span>
                          </div>
                          <div className="p-2 rounded-lg bg-slate-900 border border-slate-800 text-[11px] text-slate-200 leading-relaxed">
                            {shareText}
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await copyTextToClipboard(shareText);
                                setCopiedShare(true);
                                setTimeout(() => setCopiedShare(false), 2000);
                              }}
                              className="px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex items-center gap-1.5 cursor-pointer"
                            >
                              {copiedShare ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Copied!
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  Copy Caption
                                </>
                              )}
                            </button>
                            <a
                              href={`https://twitter.com/intent/tweet?text=${encodedText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-white font-bold text-[11px] border border-slate-700"
                            >
                              Share to X
                            </a>
                            <a
                              href={`https://wa.me/?text=${encodedText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-[11px] border border-slate-700"
                            >
                              WhatsApp
                            </a>
                            <a
                              href={`https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}&quote=${encodedText}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-300 font-bold text-[11px] border border-slate-700"
                            >
                              Facebook
                            </a>
                            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator
                                    .share({
                                      title: job.title || 'LoopReel Story Video',
                                      text: shareText,
                                      url: 'https://tryloopreel.com',
                                    })
                                    .catch(() => {});
                                }}
                                className="px-3 py-2 rounded-lg bg-indigo-600/80 hover:bg-indigo-500 text-white font-bold text-[11px] cursor-pointer"
                              >
                                More Apps
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    {/* Post-Export Rating Prompt (strictly ONLY after successful export/download, once per export) */}
                    <PostExportRatingPrompt
                      visible={isCompleted}
                      exportKey={buildSafeExportKey(job.jobId, progress?.videoUrl)}
                      videoTitle={job.title}
                      isFreeTrial={exportedAsFreeTrial}
                    />

                    {(exportedAsFreeTrial || (isSignedIn && freeTrialUsed)) && onOpenPlans && (() => {
                      const canClaimFounding = Boolean(
                        foundingStatus &&
                          !foundingStatus.soldOut &&
                          !foundingStatus.userAlreadyClaimed &&
                          foundingStatus.remainingSpots > 0 &&
                          onClaimFoundingCreator
                      );
                      return (
                        <div
                          data-testid="post-export-founding-card"
                          className="p-3.5 rounded-xl bg-gradient-to-r from-amber-950/60 via-slate-950 to-emerald-950/50 border border-amber-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="font-black text-emerald-300">
                              {canClaimFounding && foundingStatus
                                ? `50% OFF Month 1 · ${foundingStatus.remainingSpots} of ${foundingStatus.maxSpots} Founding Spots Left`
                                : exportedAsFreeTrial
                                  ? 'Free video exported! Upgrade for more'
                                  : 'Ready for your next video?'}
                            </div>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {canClaimFounding && foundingStatus ? (
                                <>
                                  Get <strong className="text-white">Creator Daily</strong> ({foundingStatus.monthlyCredits} credits/mo, clean exports) for{' '}
                                  <span className="line-through text-slate-400">${foundingStatus.renewalMonthlyUsd.toFixed(2)}</span>{' '}
                                  <strong className="text-emerald-300">${foundingStatus.firstMonthUsd.toFixed(2)} first month</strong> · or Build a 40s True AI Video ($9.99).
                                </>
                              ) : (
                                'Plans $14.99 / $28.99 / $58.99 mo (clean exports, no end card) or Build a 40s True AI Video ($9.99).'
                              )}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (canClaimFounding && onClaimFoundingCreator) {
                                onClose();
                                onClaimFoundingCreator();
                              } else {
                                onOpenPlans();
                              }
                            }}
                            className="px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-300 hover:brightness-105 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
                          >
                            <Crown className="w-3.5 h-3.5" />
                            <span>
                              {canClaimFounding && foundingStatus
                                ? `Claim 50% Off ($${foundingStatus.firstMonthUsd.toFixed(2)})`
                                : 'Upgrade for More Videos'}
                            </span>
                          </button>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            </div>
        </div>
      </div>
    </div>
  );
};
