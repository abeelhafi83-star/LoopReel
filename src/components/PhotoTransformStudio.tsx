import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  Download,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Loader2,
  Lock,
  LogIn,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Type,
  Upload,
  Video,
  Wand2,
} from 'lucide-react';
import {
  MAX_CAPTION_TEXT_LENGTH,
  MAX_CUSTOM_PROMPT_LENGTH,
  MAX_REFERENCE_IMAGES,
  TRANSFORM_CLIP_DURATION_SEC,
  TRANSFORM_CREDIT_COST,
  TRANSFORM_TEMPLATE_GROUPS,
  TRANSFORM_TEMPLATES,
  getTransformTemplatesByGroup,
  validateTransformSafety,
  type TransformTemplate,
  type TransformTemplateGroupId,
  type TransformTemplateId,
} from '../data/transformTemplates';
import { TransformTemplateArtwork } from './TransformTemplateArtwork';
import {
  processUploadedTransformFile,
  type ProcessedTransformMedia,
} from '../utils/transformMedia';
import {
  logTransformGenerateOnce,
  logTransformUploadOnce,
} from '../data/activityTracker';
import { recordAiUsageEvent } from '../data/aiUsageTracker';
import { buildDownloadMp4ProxyUrl, downloadMediaFile } from '../utils/downloadMedia';
import { buildSafeExportKey } from '../data/videoRatings';
import { PostExportRatingPrompt } from './PostExportRatingPrompt';
import { hasPaidOrPromoPlan, type PlanTier, type UserProfileDoc } from '../data/autopilotFirestore';
import type { CaptionWord, RenderJob } from '../types/renderManifest';

const TRANSFORM_PROGRESS_STEPS = [
  { key: 'validate', label: 'Checking safety & source' },
  { key: 'animate', label: 'Animating 9:16 AI clip' },
  { key: 'finalize', label: 'Finalizing vertical video' },
  { key: 'ready', label: 'Video ready' },
] as const;

type TransformGenState =
  | { status: 'idle' }
  | { status: 'running'; stepIndex: number; percent: number }
  | { status: 'done'; percent: 100 }
  | { status: 'error'; stepIndex: number; message: string };

interface TransformResult {
  projectId: string;
  videoUrl: string;
  durationSec: number;
  templateId: TransformTemplateId;
  templateLabel: string;
  captionsEnabled: boolean;
  captionText: string;
  passUsed: boolean;
  creditsCharged: number;
  width?: number;
  height?: number;
  referenceCount?: number;
}

export interface TransformHandoffData {
  templateId: TransformTemplateId;
  uploadedMedia: ProcessedTransformMedia | null;
  referenceImages?: ProcessedTransformMedia[];
  characterLock?: boolean;
  customPrompt: string;
  captionsEnabled: boolean;
  captionText: string;
  hasPermission: boolean;
}

interface PhotoTransformStudioProps {
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  ownerUnlimited?: boolean;
  availableVideoPasses: number;
  initialTemplateId?: TransformTemplateId;
  initialHandoff?: TransformHandoffData | null;
  onSignIn: () => Promise<void>;
  onDeductCredits: (credits: number) => Promise<boolean>;
  onRefreshPasses: () => Promise<void>;
  onOpenUpgradeModal: (tier?: PlanTier) => void;
  onOpenPricing: () => void;
  onExportTransformJob: (transformJob: RenderJob) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function buildCaptionWordsFromShortText(text: string, durationSec: number): CaptionWord[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const safeDuration = Math.max(2, durationSec || TRANSFORM_CLIP_DURATION_SEC);
  const startOffset = 0.2;
  const usable = Math.max(1.2, safeDuration - 0.4);
  const step = usable / words.length;
  return words.map((word, idx) => {
    const startSec = Number((startOffset + idx * step).toFixed(2));
    const endSec = Number(Math.max(startSec + 0.12, startOffset + (idx + 0.92) * step).toFixed(2));
    return { word: word.toUpperCase(), startSec, endSec };
  });
}

export const PhotoTransformStudio: React.FC<PhotoTransformStudioProps> = ({
  authUser,
  userProfile,
  ownerUnlimited = false,
  availableVideoPasses,
  initialTemplateId,
  initialHandoff,
  onSignIn,
  onDeductCredits,
  onRefreshPasses,
  onOpenUpgradeModal,
  onOpenPricing,
  onExportTransformJob,
  onShowToast,
}) => {
  const [uploadedMedia, setUploadedMedia] = useState<ProcessedTransformMedia | null>(
    initialHandoff?.uploadedMedia ?? null
  );
  const [referenceImages, setReferenceImages] = useState<ProcessedTransformMedia[]>(
    initialHandoff?.referenceImages?.slice(0, MAX_REFERENCE_IMAGES) ||
      (initialHandoff?.uploadedMedia ? [initialHandoff.uploadedMedia] : [])
  );
  const [characterLock, setCharacterLock] = useState(initialHandoff?.characterLock ?? true);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [selectedTemplateId, setSelectedTemplateId] = useState<TransformTemplateId>(
    initialHandoff?.templateId || initialTemplateId || 'none'
  );
  const [activeGroup, setActiveGroup] = useState<TransformTemplateGroupId>(() => {
    const targetId = initialHandoff?.templateId || initialTemplateId || 'none';
    const initialTpl = TRANSFORM_TEMPLATES.find((t) => t.id === targetId);
    return initialTpl?.groups[0] || 'trending';
  });
  const [customPrompt, setCustomPrompt] = useState(initialHandoff?.customPrompt || '');
  const [captionsEnabled, setCaptionsEnabled] = useState(initialHandoff?.captionsEnabled ?? false);
  const [captionText, setCaptionText] = useState(initialHandoff?.captionText || '');
  const [hasPermission, setHasPermission] = useState(initialHandoff?.hasPermission ?? false);

  useEffect(() => {
    if (!initialHandoff) return;
    setSelectedTemplateId(initialHandoff.templateId);
    const tpl = TRANSFORM_TEMPLATES.find((t) => t.id === initialHandoff.templateId);
    if (tpl?.groups[0]) setActiveGroup(tpl.groups[0]);
    if (initialHandoff.uploadedMedia) setUploadedMedia(initialHandoff.uploadedMedia);
    if (initialHandoff.referenceImages?.length) setReferenceImages(initialHandoff.referenceImages.slice(0, MAX_REFERENCE_IMAGES));
    else if (initialHandoff.uploadedMedia) setReferenceImages([initialHandoff.uploadedMedia]);
    if (typeof initialHandoff.characterLock === 'boolean') setCharacterLock(initialHandoff.characterLock);
    if (initialHandoff.customPrompt) setCustomPrompt(initialHandoff.customPrompt);
    setCaptionsEnabled(initialHandoff.captionsEnabled);
    if (initialHandoff.captionText) setCaptionText(initialHandoff.captionText);
    if (initialHandoff.hasPermission) setHasPermission(true);
  }, [initialHandoff]);

  const [safetyError, setSafetyError] = useState<string | null>(null);
  const [gateNotice, setGateNotice] = useState<'none' | 'guest_signup' | 'insufficient_credits'>(
    'none'
  );
  const [genState, setGenState] = useState<TransformGenState>({ status: 'idle' });
  const [result, setResult] = useState<TransformResult | null>(null);
  const [directDownloading, setDirectDownloading] = useState(false);
  const [directDownloadCompletedKey, setDirectDownloadCompletedKey] = useState<string | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const progressTimerRef = useRef<number | null>(null);

  const selectedTemplate: TransformTemplate = useMemo(
    () =>
      TRANSFORM_TEMPLATES.find((t) => t.id === selectedTemplateId) || TRANSFORM_TEMPLATES[0],
    [selectedTemplateId]
  );

  const creditsRemaining = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : 0;

  const canRemoveWatermark = true; // Paid-credit Transform exports are always clean.

  const shouldUsePass =
    !ownerUnlimited &&
    Boolean(authUser) &&
    availableVideoPasses > 0 &&
    creditsRemaining < TRANSFORM_CREDIT_COST;

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      if (progressTimerRef.current) {
        window.clearInterval(progressTimerRef.current);
        progressTimerRef.current = null;
      }
    };
  }, []);

  // Clear guest gate automatically once signed in
  useEffect(() => {
    if (authUser && gateNotice === 'guest_signup') {
      setGateNotice('none');
    }
  }, [authUser, gateNotice]);

  // Sync external preselection (e.g., tapping a homepage Transform image card like Panda)
  useEffect(() => {
    if (!initialTemplateId) return;
    const match = TRANSFORM_TEMPLATES.find((t) => t.id === initialTemplateId);
    if (!match) return;
    setSelectedTemplateId(match.id);
    setSafetyError(null);
    setActiveGroup((prev) => (match.groups.includes(prev) ? prev : match.groups[0] || 'trending'));
  }, [initialTemplateId]);

  const clearProgressTimer = () => {
    if (progressTimerRef.current) {
      window.clearInterval(progressTimerRef.current);
      progressTimerRef.current = null;
    }
  };

  const handleFilesSelected = async (files: FileList | File[] | null | undefined) => {
    const list = files ? Array.from(files as any) as File[] : [];
    if (!list.length) return;
    setUploadError(null); setSafetyError(null); setGateNotice('none'); setIsReadingFile(true);
    try {
      const room = Math.max(0, MAX_REFERENCE_IMAGES - referenceImages.length);
      if (room === 0) throw new Error(`You can add up to ${MAX_REFERENCE_IMAGES} reference images. Remove one first.`);
      const processed: ProcessedTransformMedia[] = [];
      for (const file of list.slice(0, room)) processed.push(await processUploadedTransformFile(file));
      const next = [...referenceImages, ...processed].slice(0, MAX_REFERENCE_IMAGES);
      setReferenceImages(next);
      setUploadedMedia(next[0] || null);
      setResult(null); setGenState({ status: 'idle' }); setDirectDownloadCompletedKey(null);
      logTransformUploadOnce();
      onShowToast?.(`${next.length} reference image${next.length === 1 ? '' : 's'} ready — Character Lock ${characterLock ? 'ON' : 'OFF'}.`, 'success');
      if (list.length > room) setUploadError(`Only ${MAX_REFERENCE_IMAGES} reference images max — extra files were ignored.`);
    } catch (err: any) {
      setUploadError(err?.message || 'Could not process that file.');
    } finally {
      setIsReadingFile(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };
  const handleFileSelected = async (file: File | null | undefined) => {
    if (file) await handleFilesSelected([file]);
  };
  const handleRemoveReference = (idx: number) => {
    const next = referenceImages.filter((_, i) => i !== idx);
    setReferenceImages(next);
    setUploadedMedia(next[0] || null);
    setResult(null); setGenState({ status: 'idle' });
  };

  const handleRemoveUpload = () => {
    setReferenceImages([]);
    setUploadedMedia(null);
    setUploadError(null);
    setResult(null);
    setGenState({ status: 'idle' });
    setGateNotice('none');
    setDirectDownloadCompletedKey(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer?.files?.length) void handleFilesSelected(e.dataTransfer.files);
  };

  const effectiveCaptionText = (captionText.trim() || selectedTemplate.defaultCaption).slice(
    0,
    MAX_CAPTION_TEXT_LENGTH
  );

  const handleGenerate = async () => {
    setSafetyError(null);
    setGateNotice('none');

    if (!uploadedMedia) {
      setUploadError('Please upload a JPG/PNG/WebP photo or short MP4/MOV video first.');
      return;
    }

    if (!hasPermission) {
      setSafetyError(
        'Please check "I own this photo/video or have permission to use it" before generating.'
      );
      return;
    }

    // Run client-side safety check BEFORE auth/credit/API calls so disallowed prompts are refused immediately with zero cost
    const safety = validateTransformSafety({
      customPrompt,
      captionText: captionsEnabled ? effectiveCaptionText : '',
      templateId: selectedTemplate.id,
    });
    if (!safety.allowed) {
      setSafetyError(
        safety.reason ||
          'Prompt blocked by safety policy. No video was generated and no credits were charged.'
      );
      return;
    }

    // Paywall after effort: guests cannot run paid true AI video generation
    if (!authUser) {
      logTransformGenerateOnce('guest_gate');
      setGateNotice('guest_signup');
      return;
    }

    // Credit / pass check before starting any server generation (verified owner bypasses)
    if (!ownerUnlimited && !shouldUsePass && creditsRemaining < TRANSFORM_CREDIT_COST) {
      setGateNotice('insufficient_credits');
      return;
    }

    // Start real authenticated generation
    const projectId = `transform_${selectedTemplate.id}_${Date.now().toString(36)}`;
    logTransformGenerateOnce(projectId);
    setResult(null);
    setDirectDownloadCompletedKey(null);
    setGenState({ status: 'running', stepIndex: 0, percent: 12 });

    clearProgressTimer();
    const startedAt = Date.now();
    progressTimerRef.current = window.setInterval(() => {
      const elapsedSec = (Date.now() - startedAt) / 1000;
      if (elapsedSec < 3) {
        setGenState({ status: 'running', stepIndex: 0, percent: 18 });
      } else if (elapsedSec < 22) {
        const pct = Math.min(74, Math.round(22 + ((elapsedSec - 3) / 19) * 52));
        setGenState({ status: 'running', stepIndex: 1, percent: pct });
      } else {
        const pct = Math.min(92, Math.round(74 + ((elapsedSec - 22) / 35) * 18));
        setGenState({ status: 'running', stepIndex: 2, percent: pct });
      }
    }, 600);

    try {
      const token = await authUser.getIdToken();
      const res = await fetch('/api/transform/video', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          templateId: selectedTemplate.id,
          imageDataUrl: uploadedMedia.sourceDataUrl,
          imageDataUrls: referenceImages.map((r) => r.sourceDataUrl),
          characterLock,
          customPrompt: customPrompt.trim().slice(0, MAX_CUSTOM_PROMPT_LENGTH),
          captionText: captionsEnabled ? effectiveCaptionText : '',
          hasPermission: true,
          useVideoPass: shouldUsePass,
          projectId,
        }),
      });

      const data = await res.json().catch(() => ({}));
      clearProgressTimer();

      if (!res.ok || !data.success || !data.videoUrl) {
        if (data?.blockedBySafety) {
          setGenState({ status: 'idle' });
          setSafetyError(
            data.error ||
              'Prompt blocked by safety policy. No video was generated and no credits were charged.'
          );
          return;
        }
        if (data?.passRestored) {
          await onRefreshPasses();
        }
        throw new Error(data.error || `Transform generation failed (HTTP ${res.status}).`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, data.projectId || projectId);
      }

      let creditsCharged = 0;
      if (data.passUsed) {
        await onRefreshPasses();
      } else {
        const deducted = await onDeductCredits(TRANSFORM_CREDIT_COST);
        creditsCharged = deducted ? TRANSFORM_CREDIT_COST : 0;
      }

      const nextResult: TransformResult = {
        projectId: data.projectId || projectId,
        videoUrl: data.videoUrl,
        durationSec: Number(data.durationSec) || TRANSFORM_CLIP_DURATION_SEC,
        templateId: selectedTemplate.id,
        templateLabel: selectedTemplate.label,
        captionsEnabled,
        captionText: captionsEnabled ? effectiveCaptionText : '',
        passUsed: Boolean(data.passUsed),
        creditsCharged,
        width: Number(data.width) || 1080,
        height: Number(data.height) || 1920,
        referenceCount: Number(data.referenceCount) || referenceImages.length,
      };

      setResult(nextResult);
      setGenState({ status: 'done', percent: 100 });
      onShowToast?.(
        nextResult.passUsed
          ? `${selectedTemplate.label} 9:16 AI clip ready (1 Pass used • 0 credits)!`
          : `${selectedTemplate.label} 9:16 AI clip ready (-${TRANSFORM_CREDIT_COST} credits)!`,
        'success'
      );
    } catch (err: any) {
      clearProgressTimer();
      const msg =
        err?.message ||
        'Could not generate your Transform clip. No credits were charged — please retry.';
      setGenState({ status: 'error', stepIndex: 1, message: msg });
      onShowToast?.(msg, 'error');
    }
  };

  const buildRenderJobFromTransformResult = (res: TransformResult): RenderJob => {
    const words = res.captionsEnabled
      ? buildCaptionWordsFromShortText(res.captionText, res.durationSec)
      : [];
    return {
      jobId: res.projectId,
      title: `${res.templateLabel} Transform`,
      description: `Vertical 9:16 ${res.templateLabel} AI transform video created in LoopReel Studio.`,
      hashtags: ['#shorts', '#reels', '#tiktok', '#loopreel'],
      visualStylePreset: selectedTemplate.visualStylePreset,
      width: 1080,
      height: 1920,
      fps: 30,
      scenes: [
        {
          id: `tr-sc-1`,
          durationSec: res.durationSec,
          transition: 'cut',
          mediaType: 'video',
          mediaUrl: res.videoUrl,
          cameraMotion: 'none',
          overlay: 'none',
          promptNotes: `${res.templateLabel} AI Transform`,
        },
      ],
      audio: {
        voiceoverUrl: '',
        backgroundMusicUrl: '',
        musicVolume: 0,
      },
      captions: {
        enabled: res.captionsEnabled && words.length > 0,
        style: 'purple-pill-karaoke',
        position: 'bottom',
        fontSize: 64,
        highlightColor: '#9333EA',
        words,
      },
      branding: {
        showWatermark: false,
        watermarkText: '',
        showEndCard: false,
        endCardContext: 'paid-clean',
      },
    };
  };

  const handleDirectDownload = async () => {
    if (!result || !authUser) return;
    // Enforce watermark & captions rules: if watermark applies or captions are enabled, route through FFmpeg export
    if (!canRemoveWatermark || result.captionsEnabled) {
      onExportTransformJob(buildRenderJobFromTransformResult(result));
      return;
    }
    setDirectDownloading(true);
    try {
      const safeName = `loopreel_${result.templateId}_9x16.mp4`;
      await downloadMediaFile(result.videoUrl, safeName);
      setDirectDownloadCompletedKey(buildSafeExportKey(result.projectId, result.videoUrl));
      onShowToast?.(`Saved ${safeName} to your device!`, 'success');
    } catch (err: any) {
      onShowToast?.(err?.message || 'Could not download MP4 clip.', 'error');
    } finally {
      setDirectDownloading(false);
    }
  };

  const isRunning = genState.status === 'running';
  const canClickGenerate = Boolean(uploadedMedia) && hasPermission && !isRunning && !isReadingFile;

  return (
    <section
      id="transform-studio"
      data-testid="photo-transform-studio"
      aria-label="Transform Photo to Video"
      className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-5 min-w-0"
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="space-y-1 min-w-0">
          <div className="flex items-center gap-2 text-xs text-amber-300 font-semibold">
            <Wand2 className="w-4 h-4 shrink-0" />
            <span>Transform</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-slate-300">Photo to Video</span>
          </div>
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-white [text-wrap:balance]">
            Turn your photo into a 9:16 AI video
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            Upload a photo or short clip, pick a motion template, and animate it in vertical 9:16.
          </p>
        </div>

        <div className="shrink-0 text-left sm:text-right">
          <div className="text-xs font-mono font-bold text-amber-300 tabular-nums">
            {TRANSFORM_CREDIT_COST} credits · {TRANSFORM_CLIP_DURATION_SEC}s clip
          </div>
          <div className="text-[11px] text-slate-400">
            Upload &amp; preview free · Credits to generate
          </div>
        </div>
      </div>

      {/* Step 1: Upload Photo or Short Video */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">1. Upload up to 3 reference images</h3>
          <span className="text-[11px] text-slate-400">
            Stays on your device until you generate
          </span>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          data-testid="transform-file-input"
          multiple
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.jpg,.jpeg,.png,.webp,.mp4,.mov"
          className="sr-only"
          onChange={(e) => void handleFilesSelected(e.target.files)}
        />

        {!uploadedMedia ? (
          <div
            data-testid="transform-upload-zone"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            className={`w-full rounded-2xl border-2 border-dashed p-5 sm:p-7 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
              isDragging
                ? 'border-amber-400 bg-amber-500/10'
                : 'border-slate-700 hover:border-amber-400/70 bg-slate-950/70'
            }`}
          >
            <div className="flex flex-col items-center gap-2.5 max-w-md mx-auto">
              <div className="w-11 h-11 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center text-amber-300">
                {isReadingFile ? (
                  <Loader2 className={`w-5 h-5 ${reducedMotion ? '' : 'animate-spin'}`} />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">
                  {isReadingFile ? 'Processing your media...' : 'Tap to upload or drag & drop'}
                </p>
                <p className="text-xs text-slate-400">
                  Up to 3 references · Photos JPG/PNG/WebP max 10 MB each · Videos MP4/MOV max 25 MB, 30s (first frame)
                </p>
              </div>
              <p
                data-testid="transform-video-first-frame-note"
                className="text-xs font-medium text-amber-200/90 pt-1"
              >
                Video uploads use the first frame as the source image.
              </p>
            </div>
          </div>
        ) : (
          <div
            data-testid="transform-source-preview"
            className="rounded-2xl bg-slate-950 border border-slate-700/90 p-3.5 sm:p-4 flex flex-col sm:flex-row items-center sm:items-start gap-4"
          >
            <div className="w-[120px] sm:w-[132px] aspect-[9/16] rounded-xl overflow-hidden bg-black border border-slate-800 shrink-0 relative">
              <img
                src={uploadedMedia.sourceDataUrl}
                alt={`Uploaded source preview: ${uploadedMedia.fileName}`}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex-1 min-w-0 w-full space-y-2.5 text-center sm:text-left">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                  {uploadedMedia.kind === 'video' ? (
                    <Video className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>
                    {uploadedMedia.kind === 'video'
                      ? 'First frame extracted from video'
                      : 'Source photo ready'}
                  </span>
                </div>
                <p className="text-sm font-bold text-white truncate">{uploadedMedia.fileName}</p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2 text-[11px] text-slate-400 font-mono tabular-nums">
                  <span>
                    {uploadedMedia.width}×{uploadedMedia.height}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{(uploadedMedia.fileSizeBytes / 1024).toFixed(0)} KB</span>
                  {uploadedMedia.sourceDurationSec ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Source clip {uploadedMedia.sourceDurationSec}s</span>
                    </>
                  ) : null}
                </div>
                <p
                  data-testid="transform-video-first-frame-note"
                  className="text-[11px] text-slate-400 pt-0.5"
                >
                  Video uploads use the first frame as the source image.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
                <button
                  type="button"
                  data-testid="transform-replace-btn"
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Replace</span>
                </button>
                <button
                  type="button"
                  data-testid="transform-remove-btn"
                  onClick={handleRemoveUpload}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-rose-950/50 hover:bg-rose-950/80 border border-rose-500/40 text-xs font-bold text-rose-200 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {referenceImages.length > 0 && (
          <div data-testid="transform-reference-list" className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-200">Reference images {referenceImages.length}/{MAX_REFERENCE_IMAGES}</span>
              {referenceImages.length < MAX_REFERENCE_IMAGES && (
                <button type="button" data-testid="transform-add-reference-btn" onClick={() => fileInputRef.current?.click()} className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 border border-amber-400/40 text-xs font-bold text-amber-200 cursor-pointer">+ Add reference</button>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {referenceImages.map((ref, idx) => (
                <div key={`${ref.fileName}-${idx}`} className="relative w-20 aspect-[9/16] rounded-lg overflow-hidden border border-slate-700 bg-black">
                  <img src={ref.sourceDataUrl} alt={`Reference ${idx + 1}: ${ref.fileName}`} className="w-full h-full object-cover" />
                  <span className="absolute top-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-bold text-white">{idx + 1}</span>
                  <button type="button" aria-label={`Remove reference ${idx + 1}`} data-testid={`transform-remove-reference-${idx}`} onClick={() => handleRemoveReference(idx)} className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-950/90 border border-rose-400/50 text-rose-100 text-xs font-black cursor-pointer">×</button>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">Best results: close-up / one main character. Two-character action: add multi-reference images + keep Character Lock ON.</p>
          </div>
        )}

        {uploadError && (
          <div
            data-testid="transform-upload-error"
            role="alert"
            className="p-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{uploadError}</span>
          </div>
        )}
      </div>

      {/* Step 2: Pick a Transform Template (Grouped Visual Image Cards) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-white">2. Choose a transform template</h3>
          <span
            data-testid="transform-selected-label"
            className="text-xs font-semibold text-amber-300"
          >
            Selected: {selectedTemplate.label}
          </span>
        </div>

        {/* Category Tabs: Trending / Animals / Funny / Famous Style */}
        <div
          role="group"
          aria-label="Transform template groups"
          className="flex flex-wrap items-center gap-1.5"
        >
          {TRANSFORM_TEMPLATE_GROUPS.map((group) => {
            const isActive = group.id === activeGroup;
            const count = getTransformTemplatesByGroup(group.id).length;
            return (
              <button
                key={group.id}
                type="button"
                data-testid={`transform-group-${group.id}`}
                aria-pressed={isActive}
                onClick={() => setActiveGroup(group.id)}
                className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  isActive
                    ? 'bg-amber-400 text-slate-950 border-amber-300 shadow-sm'
                    : 'bg-slate-950/90 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                <span>{group.label}</span>
                <span
                  className={`text-[10px] font-mono tabular-nums ${
                    isActive ? 'text-slate-900/80' : 'text-slate-500'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <p className="text-[11px] text-slate-400 leading-snug">
          {TRANSFORM_TEMPLATE_GROUPS.find((g) => g.id === activeGroup)?.description}
        </p>

        <div
          data-testid="transform-template-grid"
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5"
        >
          {getTransformTemplatesByGroup(activeGroup).map((tpl) => {
            const isSelected = tpl.id === selectedTemplateId;
            return (
              <button
                key={tpl.id}
                type="button"
                data-testid={`transform-template-${tpl.id}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setSelectedTemplateId(tpl.id);
                  setSafetyError(null);
                }}
                className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 flex flex-col ${
                  isSelected
                    ? 'bg-amber-500/15 border-amber-400 ring-2 ring-amber-400/70 text-white shadow-md shadow-amber-500/15'
                    : 'bg-slate-950/90 border-slate-800 hover:border-slate-600 text-slate-200'
                }`}
              >
                {/* Visual Artwork Thumbnail */}
                <div className="relative w-full aspect-[4/3] overflow-hidden bg-slate-950 border-b border-slate-800/80">
                  <TransformTemplateArtwork template={tpl} />
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow-md ring-2 ring-slate-950"
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  )}
                </div>

                {/* Short Name + 1-Line Cue */}
                <div className="p-2.5 space-y-0.5">
                  <div className="text-xs sm:text-sm font-extrabold leading-tight truncate text-white">
                    {tpl.label}
                  </div>
                  <div className="text-[11px] text-slate-400 leading-snug line-clamp-1">
                    {tpl.tagline}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 3: Optional Custom Prompt + Captions Toggle */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="transform-custom-prompt"
              className="text-sm font-bold text-white"
            >
              3. Customize motion or setting{' '}
              <span className="text-xs font-normal text-slate-400">(optional)</span>
            </label>
            <span className="text-[11px] font-mono text-slate-500 tabular-nums">
              {customPrompt.length}/{MAX_CUSTOM_PROMPT_LENGTH}
            </span>
          </div>
          <textarea
            id="transform-custom-prompt"
            data-testid="transform-custom-prompt"
            rows={4}
            maxLength={MAX_CUSTOM_PROMPT_LENGTH}
            value={customPrompt}
            onChange={(e) => {
              setCustomPrompt(e.target.value);
              if (safetyError) setSafetyError(null);
            }}
            placeholder="Example: Add cozy golden sunset light and gentle camera push-in..."
            className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none resize-none"
          />
        </div>

        <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/30 p-3.5">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-bold text-white">Character Lock {characterLock ? 'ON' : 'OFF'}</div>
              <div className="text-[11px] text-slate-300">Preserve hair, ears, wings, tail, outfit &amp; identity — no added eyelashes/features, no swapping between characters.</div>
            </div>
            <input type="checkbox" data-testid="transform-character-lock-toggle" checked={characterLock} onChange={(e) => setCharacterLock(e.target.checked)} className="w-5 h-5 rounded accent-emerald-400 cursor-pointer shrink-0" />
          </label>
        </div>

        {/* Optional Captions Toggle */}
        <div className="rounded-xl bg-slate-950/80 border border-slate-800 p-3.5 space-y-2.5">
          <label className="flex items-center justify-between gap-3 cursor-pointer">
            <div className="flex items-center gap-2 min-w-0">
              <Type className="w-4 h-4 text-amber-300 shrink-0" />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold text-white">
                  Add kinetic captions
                </div>
                <div className="text-[11px] text-slate-400">
                  Optional bold vertical captions burned into your exported MP4
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              data-testid="transform-captions-toggle"
              checked={captionsEnabled}
              onChange={(e) => setCaptionsEnabled(e.target.checked)}
              className="w-5 h-5 rounded accent-amber-400 cursor-pointer shrink-0"
            />
          </label>

          {captionsEnabled && (
            <div className="pt-1">
              <label htmlFor="transform-caption-input" className="sr-only">
                Caption overlay text
              </label>
              <input
                id="transform-caption-input"
                data-testid="transform-caption-input"
                type="text"
                maxLength={MAX_CAPTION_TEXT_LENGTH}
                value={captionText}
                onChange={(e) => {
                  setCaptionText(e.target.value);
                  if (safetyError) setSafetyError(null);
                }}
                placeholder={selectedTemplate.defaultCaption}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 focus:border-amber-400 px-3 py-2 text-xs sm:text-sm text-white placeholder:text-slate-500 outline-none"
              />
            </div>
          )}
        </div>
      </div>

      {/* Step 4: Required Permission Checkbox & Safety Policy */}
      <div className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 space-y-2.5">
        <label className="flex items-start gap-2.5 cursor-pointer">
          <input
            type="checkbox"
            data-testid="transform-permission-checkbox"
            checked={hasPermission}
            onChange={(e) => {
              setHasPermission(e.target.checked);
              if (safetyError) setSafetyError(null);
            }}
            className="mt-0.5 w-4 h-4 rounded accent-emerald-400 cursor-pointer shrink-0"
          />
          <span className="text-xs sm:text-sm font-semibold text-slate-100 leading-snug">
            I own this photo/video or have permission to use it
          </span>
        </label>
        <div className="flex items-start gap-1.5 text-[11px] text-slate-400 leading-relaxed">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            Family-safe generation only. Celebrity or politician impersonation, sexual content,
            and unsafe depictions of minors are blocked automatically with no credit charge.
          </span>
        </div>
      </div>

      {/* Safety Refusal Alert */}
      {safetyError && (
        <div
          data-testid="transform-safety-error"
          role="alert"
          className="p-3.5 rounded-xl bg-rose-950/70 border border-rose-500/50 text-xs sm:text-sm text-rose-100 flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
          <span>{safetyError}</span>
        </div>
      )}

      {/* Credit Cost Summary Shown BEFORE Generate */}
      <div
        data-testid="transform-cost-summary"
        className="rounded-xl bg-slate-950/90 border border-amber-500/30 p-3.5 space-y-2"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <span className="font-bold text-white">
            Generation cost:{' '}
            <span className="text-amber-300 font-mono tabular-nums">
              {shouldUsePass
                ? '1 Single AI Video Pass (0 credits)'
                : `${TRANSFORM_CREDIT_COST} credits`}
            </span>{' '}
            for one {TRANSFORM_CLIP_DURATION_SEC}s 1080×1920 AI clip
          </span>
          {authUser && ownerUnlimited ? (
            <span className="text-xs font-mono font-bold text-emerald-300">
              Balance: ∞ Owner Unlimited
            </span>
          ) : authUser && userProfile ? (
            <span className="text-xs font-mono text-slate-300 tabular-nums">
              Balance: {creditsRemaining} cr
              {availableVideoPasses > 0
                ? ` · ${availableVideoPasses} pass${availableVideoPasses === 1 ? '' : 'es'}`
                : ''}
            </span>
          ) : (
            <span className="text-xs text-slate-400">No free true AI animation</span>
          )}
        </div>
        <div className="text-[11px] text-slate-400">
          Credits are deducted only after generation succeeds (0 credits charged if blocked or
          failed). Your 1 Free Studio Video trial is separate and is not used by Transform.{' '}
          {canRemoveWatermark
            ? 'Your plan exports watermark-free.'
            : 'Paid exports are clean with no watermark or end card.'}
        </div>
      </div>

      {/* Generate CTA */}
      <div className="space-y-2">
        <button
          type="button"
          data-testid="transform-generate-btn"
          disabled={!canClickGenerate}
          onClick={() => void handleGenerate()}
          className="w-full min-h-[50px] px-5 py-3 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-300 hover:from-amber-300 hover:to-emerald-200 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-amber-500/20 inline-flex items-center justify-center gap-2 cursor-pointer transition-all"
        >
          {isRunning ? (
            <>
              <Loader2 className={`w-4 h-4 ${reducedMotion ? '' : 'animate-spin'}`} />
              <span>Generating {selectedTemplate.label} 9:16 Video...</span>
            </>
          ) : !authUser ? (
            <>
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Generate {selectedTemplate.label} Video ({TRANSFORM_CREDIT_COST} credits)
              </span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4 shrink-0" />
              <span>
                {shouldUsePass
                  ? `Generate ${selectedTemplate.label} Video (Use 1 Pass)`
                  : `Generate ${selectedTemplate.label} Video (${TRANSFORM_CREDIT_COST} credits)`}
              </span>
            </>
          )}
        </button>

        {!uploadedMedia ? (
          <p className="text-center text-[11px] text-slate-400">
            Upload a photo or short video above to unlock Generate.
          </p>
        ) : !hasPermission ? (
          <p className="text-center text-[11px] text-amber-300/90">
            Check the permission confirmation box above to enable Generate.
          </p>
        ) : null}
      </div>

      {/* Guest Signup + Credits Paywall Gate (Zero API Calls, Zero Charge) */}
      {gateNotice === 'guest_signup' && (
        <div
          data-testid="transform-guest-paywall"
          role="region"
          aria-label="Sign up and credits required"
          className="rounded-2xl bg-slate-950 border border-amber-400/50 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <Lock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm sm:text-base font-black text-white">
                Sign up + {TRANSFORM_CREDIT_COST} credits required to generate
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Your photo and <strong className="text-white">{selectedTemplate.label}</strong>{' '}
                template are ready. True AI video animation uses{' '}
                <strong className="text-amber-300">{TRANSFORM_CREDIT_COST} credits</strong> per 5s
                clip (no free true AI animation). Sign in with Google, then use plan credits (from
                $14.99/mo) or Build a 40s True AI Video ($9.99).
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              data-testid="transform-paywall-signin-btn"
              onClick={() => void onSignIn()}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <LogIn className="w-4 h-4 shrink-0" />
              <span>Sign Up / Sign In with Google</span>
            </button>
            <button
              type="button"
              data-testid="transform-paywall-plans-btn"
              onClick={onOpenPricing}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-amber-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Crown className="w-4 h-4 shrink-0" />
              <span>View Plans &amp; 40s Pass ($9.99)</span>
            </button>
          </div>
        </div>
      )}

      {/* Signed-in Insufficient Credits Gate */}
      {!ownerUnlimited && gateNotice === 'insufficient_credits' && (
        <div
          data-testid="transform-insufficient-credits"
          role="region"
          aria-label="Not enough credits"
          className="rounded-2xl bg-slate-950 border border-amber-400/50 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <Crown className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm sm:text-base font-black text-white">
                Need {TRANSFORM_CREDIT_COST} credits to generate ({creditsRemaining} left)
              </h4>
              <p className="text-xs text-slate-300 leading-relaxed">
                Upgrade your plan for monthly AI video credits (Starter $14.99/mo · Creator Daily
                $28.99/mo · Agency Pro $58.99/mo) or Build a 40s True AI Video ($9.99).
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenUpgradeModal('creator_daily')}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Crown className="w-4 h-4 shrink-0" />
              <span>Upgrade Plan / Buy Credits</span>
            </button>
            <button
              type="button"
              onClick={onOpenPricing}
              className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <span>Compare Plans &amp; 40s Pass ($9.99)</span>
            </button>
          </div>
        </div>
      )}

      {/* Staged Progress Animation (Real State, Error + Retry, Reduced Motion) */}
      {genState.status !== 'idle' && (
        <div
          data-testid="transform-generation-progress"
          data-status={genState.status}
          role="status"
          aria-live="polite"
          className={`rounded-xl border p-3.5 space-y-2.5 ${
            genState.status === 'error'
              ? 'bg-rose-950/40 border-rose-500/40'
              : genState.status === 'done'
              ? 'bg-slate-950 border-emerald-500/40'
              : 'bg-slate-950 border-slate-700/90'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 font-bold min-w-0">
              {genState.status === 'running' && (
                <>
                  <Loader2
                    className={`w-3.5 h-3.5 text-amber-300 shrink-0 ${
                      reducedMotion ? '' : 'animate-spin'
                    }`}
                  />
                  <span className="text-white truncate">
                    {TRANSFORM_PROGRESS_STEPS[genState.stepIndex]?.label || 'Animating'}...
                  </span>
                </>
              )}
              {genState.status === 'done' && (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="text-emerald-300">9:16 AI video ready</span>
                </>
              )}
              {genState.status === 'error' && (
                <>
                  <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                  <span className="text-rose-200">{genState.message}</span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {genState.status === 'error' && (
                <button
                  type="button"
                  data-testid="transform-retry-btn"
                  onClick={() => void handleGenerate()}
                  className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Retry</span>
                </button>
              )}
              <span className="font-mono text-[11px] font-bold text-slate-300 tabular-nums">
                {genState.status === 'done'
                  ? '100%'
                  : genState.status === 'running'
                  ? `${genState.percent}%`
                  : 'Failed'}
              </span>
            </div>
          </div>

          <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full ${
                reducedMotion ? '' : 'transition-all duration-300 ease-out'
              } ${
                genState.status === 'error'
                  ? 'bg-rose-400'
                  : genState.status === 'done'
                  ? 'bg-emerald-400'
                  : 'bg-gradient-to-r from-amber-400 to-emerald-400'
              }`}
              style={{
                width:
                  genState.status === 'done'
                    ? '100%'
                    : genState.status === 'running'
                    ? `${genState.percent}%`
                    : '25%',
              }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {TRANSFORM_PROGRESS_STEPS.map((step, idx) => {
              const isDone =
                genState.status === 'done' ||
                (genState.status === 'running' && idx < genState.stepIndex) ||
                (genState.status === 'error' && idx < genState.stepIndex);
              const isActive = genState.status === 'running' && idx === genState.stepIndex;
              const isFailed = genState.status === 'error' && idx === genState.stepIndex;
              return (
                <div
                  key={step.key}
                  className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                    isFailed
                      ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                      : isDone
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : isActive
                      ? 'bg-slate-900 border-amber-400/50 text-amber-200'
                      : 'bg-slate-900/50 border-slate-800 text-slate-500'
                  }`}
                >
                  {isDone ? (
                    <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
                  ) : isFailed ? (
                    <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                  ) : isActive ? (
                    <Loader2
                      className={`w-3 h-3 text-amber-300 shrink-0 ${
                        reducedMotion ? '' : 'animate-spin'
                      }`}
                    />
                  ) : (
                    <span className="w-3 h-3 rounded-full border border-slate-700 shrink-0" />
                  )}
                  <span className="truncate">{step.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Result Preview Player + Export MP4 + Post-Export Rating Prompt */}
      {result && genState.status === 'done' && (
        <div
          data-testid="transform-result-player"
          className="rounded-2xl bg-slate-950 border border-emerald-500/40 p-4 sm:p-5 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                {result.templateLabel} 9:16 AI Video
              </h3>
              <p className="text-xs text-slate-400 font-mono tabular-nums">
                {result.durationSec}s · {result.width || 1080}×{result.height || 1920} ·{' '}
                {result.passUsed ? '1 Pass used' : `${result.creditsCharged} credits`}
              </p>
            </div>
          </div>

          <div className="flex flex-col md:flex-row items-center md:items-start gap-4">
            <div className="relative w-full max-w-[240px] aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl shrink-0">
              <video
                key={result.videoUrl}
                src={result.videoUrl}
                controls
                playsInline
                loop
                className="w-full h-full object-cover"
              />
              {result.captionsEnabled && result.captionText && (
                <div className="pointer-events-none absolute inset-x-3 bottom-12 text-center">
                  <div className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1">
                    {result.captionText
                      .trim()
                      .split(/\s+/)
                      .filter(Boolean)
                      .map((word, wIdx) => (
                        <span
                          key={`${word}-${wIdx}`}
                          className={`inline-block font-caption-impact text-base font-black uppercase tracking-wide text-white leading-tight ${
                            wIdx === 0 ? 'rounded-full bg-[#9333EA] px-2.5 py-0.5 shadow-md' : 'px-0.5 py-0.5'
                          }`}
                          style={{
                            textShadow:
                              wIdx === 0
                                ? '0 1px 4px rgba(0,0,0,0.45)'
                                : '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(0,0,0,0.75)',
                          }}
                        >
                          {word}
                        </span>
                      ))}
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 w-full space-y-3">
              <p className="text-xs text-slate-300 leading-relaxed">
                {result.captionsEnabled || !canRemoveWatermark
                  ? 'Export compiles a clean 1080×1920 H.264 MP4 with your captions.'
                  : 'Download your clean 1080×1920 MP4 directly (no watermark/end card) or open Export MP4 to add voiceover, music, or captions.'}
              </p>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  data-testid="transform-export-mp4-btn"
                  onClick={() => onExportTransformJob(buildRenderJobFromTransformResult(result))}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Film className="w-4 h-4 shrink-0" />
                  <span>Export 1080×1920 MP4</span>
                </button>

                {canRemoveWatermark && !result.captionsEnabled && (
                  <button
                    type="button"
                    data-testid="transform-download-direct-btn"
                    disabled={directDownloading}
                    onClick={() => void handleDirectDownload()}
                    className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer transition-colors disabled:opacity-50"
                  >
                    {directDownloading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Downloading MP4...</span>
                      </>
                    ) : (
                      <>
                        <Download className="w-4 h-4 shrink-0" />
                        <span>Download Direct MP4</span>
                      </>
                    )}
                  </button>
                )}

                {canRemoveWatermark && !result.captionsEnabled && result.videoUrl && (
                  <a
                    href={buildDownloadMp4ProxyUrl(result.videoUrl, { inline: true })}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="transform-open-video-fallback-btn"
                    className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                    <span>Open Video (Long-Press to Save)</span>
                  </a>
                )}
              </div>

              {/* Reuse existing PostExportRatingPrompt strictly AFTER successful download */}
              {directDownloadCompletedKey && (
                <PostExportRatingPrompt
                  visible={true}
                  exportKey={directDownloadCompletedKey}
                  videoTitle={`${result.templateLabel} Transform`}
                  isFreeTrial={false}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
