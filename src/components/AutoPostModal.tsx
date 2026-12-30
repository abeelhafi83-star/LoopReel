import React, { useEffect, useState } from 'react';
import { RenderJob, UserSettings } from '../types/renderManifest';
import {
  buildYouTubeShortMetadata,
  trimYouTubeShortTitle,
  YOUTUBE_REQUIRED_HASHTAGS,
} from '../../lib/youtubeGuard';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  Globe,
  Info,
  Loader2,
  Send,
  ShieldCheck,
  X,
  Zap,
  Film,
  Sparkles,
} from 'lucide-react';
import { getOptionalAuthHeaders } from '../data/aiUsageTracker';
import { useAppLanguage } from '../data/i18n';
import type { FullVideoPipelineProgress } from '../utils/runFullVideoPipeline';

export interface AutoPostConfirmation {
  successUrl: string | null;
  hasPublishedPostUrl: boolean;
  platforms: string[];
  message: string;
  aiDisclosureLabel: string;
  dispatchedAtIso: string;
}

interface AutoPostModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: RenderJob;
  videoUrl: string;
  coverUrl?: string;
  userSettings: UserSettings;
  isSignedIn?: boolean;
  isVerifiedOwner?: boolean;
  isRendering?: boolean;
  renderProgress?: FullVideoPipelineProgress | null;
  onCancelRender?: () => void;
  onSignInForFreeTrial?: () => void;
  onRenderFirst?: () => void;
  onPublished?: (confirmation?: AutoPostConfirmation) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

interface GuardStatus {
  allowed: boolean;
  reason?: string;
  nextEligibleAtIso?: string;
  uploadsLast24h: number;
  minSpacingHours: number;
  maxPerDay: number;
}

const PLATFORMS = ['Instagram Reels', 'Facebook Reels', 'TikTok', 'YouTube Shorts'];

const PLATFORM_STUDIO_LINKS: Record<string, { label: string; labelEs: string; url: string; aiHint: string; aiHintEs: string }> = {
  'Instagram Reels': {
    label: 'Open Instagram',
    labelEs: 'Abrir Instagram',
    url: 'https://www.instagram.com/',
    aiHint: 'Turn on "Add AI label" under More options',
    aiHintEs: 'Activa "Agregar etiqueta de IA" en Más opciones',
  },
  'Facebook Reels': {
    label: 'Open Facebook',
    labelEs: 'Abrir Facebook',
    url: 'https://business.facebook.com/',
    aiHint: 'Enable "AI info" disclosure before publishing',
    aiHintEs: 'Activa la etiqueta "Info de IA" antes de publicar',
  },
  TikTok: {
    label: 'Open TikTok Studio',
    labelEs: 'Abrir TikTok Studio',
    url: 'https://www.tiktok.com/tiktokstudio/upload',
    aiHint: 'Toggle "AI-generated content" ON in More options',
    aiHintEs: 'Activa "Contenido generado por IA" en Más opciones',
  },
  'YouTube Shorts': {
    label: 'Open YouTube Studio',
    labelEs: 'Abrir YouTube Studio',
    url: 'https://studio.youtube.com/',
    aiHint: 'Select "Yes" for Altered or synthetic content',
    aiHintEs: 'Marca "Sí" en Contenido alterado o sintético',
  },
};

function sanitizeClickableUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/api/renders/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

export const AutoPostModal: React.FC<AutoPostModalProps> = ({
  isOpen,
  onClose,
  job,
  videoUrl,
  coverUrl,
  userSettings,
  isSignedIn = false,
  isVerifiedOwner = false,
  isRendering = false,
  renderProgress = null,
  onCancelRender,
  onSignInForFreeTrial,
  onRenderFirst,
  onPublished,
  onShowToast,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const minSpacingHours = userSettings.youtubeMinSpacingHours ?? 8;
  const maxPerDay = userSettings.youtubeMaxPerDay ?? 2;

  const initialMeta = buildYouTubeShortMetadata({
    title: job.title,
    description: `${job.title}\n\n${(job.hashtags || YOUTUBE_REQUIRED_HASHTAGS).join(' ')}`,
    hashtags: job.hashtags,
  });

  const [caption, setCaption] = useState(initialMeta.description);
  const [webhookUrl, setWebhookUrl] = useState(userSettings.webhookUrl || '');
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>(PLATFORMS);
  const [aiDisclosureConfirmed, setAiDisclosureConfirmed] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nextEligibleAtIso, setNextEligibleAtIso] = useState<string | null>(null);
  const [guardStatus, setGuardStatus] = useState<GuardStatus | null>(null);
  const [duplicateGuardNotices, setDuplicateGuardNotices] = useState<string[]>([]);
  const [blockedPlatforms, setBlockedPlatforms] = useState<string[]>([]);
  const [result, setResult] = useState<any | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const refreshedMeta = buildYouTubeShortMetadata({
      title: job.title,
      description: `${job.title}\n\n${(job.hashtags || YOUTUBE_REQUIRED_HASHTAGS).join(' ')}`,
      hashtags: job.hashtags,
    });
    setCaption(refreshedMeta.description);
    setWebhookUrl(userSettings.webhookUrl || '');
    setAiDisclosureConfirmed(false);
    setCopiedLink(false);
    setCopiedCaption(false);
    setError(null);
    setNextEligibleAtIso(null);
    setDuplicateGuardNotices([]);
    setBlockedPlatforms([]);
    setResult(null);

    fetch(
      `/api/youtube/guard-status?minSpacingHours=${encodeURIComponent(
        String(minSpacingHours)
      )}&maxPerDay=${encodeURIComponent(String(maxPerDay))}`
    )
      .then((r) => r.json())
      .then((data) => {
        if (data?.success && data.guard) {
          setGuardStatus(data.guard);
          if (!data.guard.allowed && data.guard.nextEligibleAtIso) {
            setNextEligibleAtIso(data.guard.nextEligibleAtIso);
          }
        }
      })
      .catch(() => {
        // Non-fatal guard preview fetch failure
      });

    if (videoUrl || job.title) {
      fetch(
        `/api/upload-guard/check?mediaUrl=${encodeURIComponent(videoUrl || '')}&title=${encodeURIComponent(
          refreshedMeta.title || job.title || ''
        )}&platforms=${encodeURIComponent(PLATFORMS.join(','))}`
      )
        .then((r) => r.json())
        .then((data) => {
          if (data?.success && Array.isArray(data.results)) {
            const blocked = data.results
              .filter((r: { blocked?: boolean }) => r.blocked)
              .map((r: { platformLabel?: string; platform?: string }) => r.platformLabel || r.platform || '');
            setBlockedPlatforms(blocked.filter(Boolean));
            if (Array.isArray(data.notices)) {
              setDuplicateGuardNotices(data.notices);
            }
          }
        })
        .catch(() => {
          // Non-fatal pre-check failure
        });
    }
  }, [isOpen, job.jobId, job.title, videoUrl, minSpacingHours, maxPerDay, userSettings.webhookUrl]);

  if (!isOpen) return null;

  const totalDurationSec = job.scenes.reduce((s, sc) => s + sc.durationSec, 0);
  const safeShortTitle = trimYouTubeShortTitle(job.title);
  const includesYouTube = selectedPlatforms.some((p) => p.toLowerCase().includes('youtube'));

  const resolvedAbsoluteVideoUrl = (() => {
    const trimmed = (videoUrl || '').trim();
    if (!trimmed || /^blob:|^data:/i.test(trimmed)) return '';
    return trimmed.startsWith('/') ? `${window.location.origin}${trimmed}` : trimmed;
  })();

  const togglePlatform = (name: string) => {
    setSelectedPlatforms((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const buildCaptionWithAiNote = () => {
    const trimmed = caption.trim();
    if (/(made with ai|ai-generated|hecho con ia|#aigenerated)/i.test(trimmed)) {
      return trimmed;
    }
    const suffix = isEs ? 'Made with AI · #AIgenerated' : 'Made with AI · #AIgenerated';
    return trimmed ? `${trimmed}\n\n${suffix}` : suffix;
  };

  const handleCopyCaptionAndDisclosure = async () => {
    try {
      await navigator.clipboard.writeText(buildCaptionWithAiNote());
      setCopiedCaption(true);
      onShowToast?.(
        isEs
          ? 'Descripción con etiqueta "Made with AI" copiada.'
          : 'Caption with "Made with AI" disclosure copied.',
        'success'
      );
      setTimeout(() => setCopiedCaption(false), 2200);
    } catch {
      onShowToast?.(
        isEs ? 'No se pudo copiar al portapapeles.' : 'Could not copy to clipboard.',
        'error'
      );
    }
  };

  const handleCopySuccessUrl = async (urlToCopy: string) => {
    try {
      await navigator.clipboard.writeText(urlToCopy);
      setCopiedLink(true);
      onShowToast?.(
        isEs ? 'Enlace del video copiado.' : 'Published video link copied.',
        'success'
      );
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      onShowToast?.(
        isEs ? 'No se pudo copiar el enlace.' : 'Could not copy link.',
        'error'
      );
    }
  };

  const handleDispatch = async (scheduledTimeIso?: string, overridePlatforms?: string[]) => {
    if (!isSignedIn) {
      if (onSignInForFreeTrial) {
        onSignInForFreeTrial();
        return;
      }
      setError(
        isEs
          ? 'Inicia sesión gratis con Google para publicar tu video.'
          : 'Please sign up free with Google to use Upload / Post.'
      );
      return;
    }

    if (!aiDisclosureConfirmed) {
      setError(
        isEs
          ? 'Marca la casilla "Made with AI / Contenido generado por IA" antes de publicar en Instagram, Facebook, TikTok o YouTube.'
          : 'Please confirm the "Made with AI / AI-generated content" disclosure label before dispatching to Instagram, Facebook, TikTok, or YouTube.'
      );
      return;
    }

    const trimmedVideo = (videoUrl || '').trim();
    if (!trimmedVideo || /^blob:|^data:/i.test(trimmedVideo)) {
      setError(
        isEs
          ? 'Primero compila tu MP4 HD antes de publicar.'
          : 'Compile a real public MP4 first before uploading or posting.'
      );
      return;
    }
    if (
      trimmedVideo.toLowerCase().includes('gtv-videos-bucket') ||
      trimmedVideo.toLowerCase().includes('forbiggerescapes') ||
      trimmedVideo.toLowerCase().includes('sample')
    ) {
      setError(
        isEs
          ? 'No se pueden publicar videos de ejemplo. Compila primero tu MP4 real.'
          : 'Sample or placeholder video URLs are forbidden. Please compile a real MP4 video first.'
      );
      return;
    }

    const activePlatforms = overridePlatforms && overridePlatforms.length > 0 ? overridePlatforms : selectedPlatforms;
    if (activePlatforms.length === 0) {
      setError(
        isEs
          ? 'Selecciona al menos una plataforma de destino.'
          : 'Select at least one destination platform.'
      );
      return;
    }

    const trimmedWebhook = webhookUrl.trim();
    const absoluteVideoUrl = trimmedVideo.startsWith('/')
      ? `${window.location.origin}${trimmedVideo}`
      : trimmedVideo;

    // Non-owner without an external webhook: complete direct ready-to-post confirmation
    // with caption copied + Made with AI disclosure + clickable video link & platform upload links.
    if (!trimmedWebhook && !isVerifiedOwner) {
      const captionWithAi = buildCaptionWithAiNote();
      try {
        await navigator.clipboard.writeText(captionWithAi);
      } catch {
        // Ignore clipboard permission errors
      }
      const directResult = {
        success: true,
        directPublish: true,
        videoUrl: absoluteVideoUrl,
        successUrl: absoluteVideoUrl,
        platforms: activePlatforms.map((p) => ({ platform: p, status: 'ready_to_upload' })),
        aiDisclosure: { confirmed: true, label: 'Made with AI' },
        message: isEs
          ? `Listo para publicar en ${activePlatforms.join(', ')} con etiqueta "Made with AI". Tu descripción se copió al portapapeles.`
          : `Ready to publish to ${activePlatforms.join(', ')} with the "Made with AI" label. Your caption has been copied to your clipboard.`,
      };
      setError(null);
      setResult(directResult);
      onPublished?.();
      onShowToast?.(
        isEs
          ? 'Video listo para publicar con etiqueta "Made with AI" y enlace activo.'
          : 'Post package ready with "Made with AI" disclosure & clickable video link!',
        'success'
      );
      return;
    }

    setIsSending(true);
    setError(null);
    setResult(null);

    const trimmedCover = (coverUrl || '').trim();
    const absoluteCoverUrl =
      trimmedCover && !/^blob:|^data:/i.test(trimmedCover)
        ? trimmedCover.startsWith('/')
          ? `${window.location.origin}${trimmedCover}`
          : trimmedCover
        : '';

    const finalCaption = buildCaptionWithAiNote();

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/webhook/auto-post', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          jobId: job.jobId,
          exportId: job.jobId,
          title: safeShortTitle,
          caption: finalCaption,
          videoUrl: absoluteVideoUrl,
          video_url: absoluteVideoUrl,
          coverUrl: absoluteCoverUrl || undefined,
          cover_url: absoluteCoverUrl || undefined,
          duration_sec: parseFloat(totalDurationSec.toFixed(1)),
          hashtags: Array.from(new Set([...(job.hashtags || []), ...YOUTUBE_REQUIRED_HASHTAGS, '#AIgenerated'])),
          platforms: activePlatforms,
          scheduled_time: scheduledTimeIso || undefined,
          madeForKids: false,
          selfDeclaredMadeForKids: false,
          aiGenerated: true,
          madeWithAi: true,
          containsSyntheticMedia: true,
          aiDisclosureConfirmed: true,
          aiDisclosureLabel: 'Made with AI',
          youtubeMinSpacingHours: minSpacingHours,
          youtubeMaxPerDay: maxPerDay,
          webhookUrl: trimmedWebhook || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (Array.isArray(data.duplicateNotices) && data.duplicateNotices.length > 0) {
        setDuplicateGuardNotices(data.duplicateNotices);
      }
      if (Array.isArray(data.blockedPlatforms) && data.blockedPlatforms.length > 0) {
        setBlockedPlatforms((prev) => Array.from(new Set([...prev, ...data.blockedPlatforms])));
      }
      if (data.duplicateBlocked && !data.webhookSent) {
        const noticeText =
          (Array.isArray(data.duplicateNotices) && data.duplicateNotices.join(' · ')) ||
          data.error ||
          data.message ||
          `Already posted to ${activePlatforms.join(', ')} — duplicate blocked by Upload Guard`;
        setError(noticeText);
        onShowToast?.(noticeText, 'info');
        return;
      }
      if (data.skipped && data.warning) {
        throw new Error(data.warning);
      }
      if (!res.ok || !data.success) {
        if (data.nextEligibleAtIso) {
          setNextEligibleAtIso(data.nextEligibleAtIso);
        }
        throw new Error(data.error || `Upload / Post dispatch failed (HTTP ${res.status})`);
      }

      const resolvedSuccessUrl =
        data.publishedPostUrl ||
        data.successUrl ||
        data.videoUrl ||
        data.payloadEcho?.videoUrl ||
        absoluteVideoUrl;
      const safeDispatchedUrl = sanitizeClickableUrl(resolvedSuccessUrl);
      const hasLivePostUrl = Boolean(sanitizeClickableUrl(data.publishedPostUrl));

      setResult({
        ...data,
        successUrl: resolvedSuccessUrl,
      });
      setNextEligibleAtIso(null);
      onPublished?.({
        successUrl: safeDispatchedUrl,
        hasPublishedPostUrl: hasLivePostUrl,
        platforms: activePlatforms,
        message:
          data.message ||
          (isEs
            ? 'Publicación enviada con etiqueta "Made with AI".'
            : 'Post dispatched with "Made with AI" disclosure.'),
        aiDisclosureLabel: 'Made with AI',
        dispatchedAtIso: new Date().toISOString(),
      });
      onShowToast?.(
        data.duplicateExport
          ? `Already posted to ${activePlatforms.join(', ')} — duplicate blocked by Upload Guard`
          : scheduledTimeIso
          ? isEs
            ? '¡Programado para el próximo horario seguro de YouTube Shorts!'
            : 'Scheduled for next safe YouTube Shorts slot!'
          : isEs
            ? '¡Publicación enviada con etiqueta "Made with AI"!'
            : 'Dispatched with "Made with AI" disclosure!',
        'success'
      );
    } catch (err: any) {
      setError(err?.message || 'Failed to dispatch post.');
      onShowToast?.(`Upload / Post failed: ${err?.message}`, 'error');
    } finally {
      setIsSending(false);
    }
  };

  const safeSuccessUrl = sanitizeClickableUrl(
    result?.publishedPostUrl || result?.successUrl || result?.videoUrl || resolvedAbsoluteVideoUrl
  );
  const hasPublishedPostUrl = Boolean(sanitizeClickableUrl(result?.publishedPostUrl));

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Send className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white">
                {isEs ? 'Subir y Publicar Video' : 'Upload / Post Video'}
              </h3>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Envía tu MP4 9:16 con declaración "Made with AI" a tus redes conectadas.'
                  : 'Dispatch your compiled 9:16 MP4 with "Made with AI" disclosure to your social platforms.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? 'Cerrar' : 'Close'}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {/* Live Render Progress + Cancel Render inside Upload/Post Modal */}
          {(isRendering || (renderProgress && renderProgress.stage !== 'completed')) && (
            <div
              data-testid="autopost-render-progress"
              className={`p-3.5 rounded-xl border space-y-2.5 text-xs ${
                renderProgress?.stage === 'error'
                  ? 'bg-rose-950/40 border-rose-500/45 text-rose-200'
                  : 'bg-amber-950/35 border-amber-500/45 text-amber-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {renderProgress?.stage === 'error' ? (
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div className="font-bold truncate">
                      {renderProgress?.stage === 'error'
                        ? isEs
                          ? 'Renderizado detenido'
                          : 'Render stopped'
                        : renderProgress?.stageLabel ||
                          (isEs ? 'Compilando MP4 1080p...' : 'Compiling 1080p MP4...')}
                    </div>
                    {renderProgress?.detail && (
                      <div className="text-[11px] opacity-80 truncate">{renderProgress.detail}</div>
                    )}
                  </div>
                </div>
                <span className="font-mono font-bold text-amber-300 shrink-0">
                  {Math.round(renderProgress?.percent ?? 8)}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-950 overflow-hidden border border-slate-800">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    renderProgress?.stage === 'error'
                      ? 'bg-rose-500'
                      : 'bg-gradient-to-r from-amber-400 to-emerald-400'
                  }`}
                  style={{ width: `${Math.max(5, Math.min(100, renderProgress?.percent ?? 8))}%` }}
                />
              </div>
              {onCancelRender && (
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    data-testid="autopost-cancel-render-btn"
                    onClick={onCancelRender}
                    className="px-3 py-1.5 rounded-lg bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    {isEs ? 'Cancelar renderizado' : 'Cancel Render'}
                  </button>
                </div>
              )}
            </div>
          )}

          {!videoUrl && !isRendering && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-start gap-2 flex-1 min-w-[200px]">
                <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  {isEs
                    ? '¿Quieres compilar tu MP4 HD ahora antes de publicar? Nada se renderiza hasta que lo confirmes.'
                    : 'Ready to compile your HD MP4 before posting? Nothing renders until you confirm.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  data-testid="autopost-cancel-btn"
                  onClick={onClose}
                  className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs cursor-pointer"
                >
                  {isEs ? 'Cancelar' : 'Cancel'}
                </button>
                {onRenderFirst && (
                  <button
                    type="button"
                    data-testid="autopost-render-first-btn"
                    onClick={onRenderFirst}
                    className="px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1.5"
                  >
                    <Film className="w-3.5 h-3.5" />
                    {isEs ? 'Renderizar MP4 primero' : 'Render MP4 First'}
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="text-[11px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
              {isEs ? 'PLATAFORMAS DE DESTINO' : 'TARGET PLATFORMS'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {PLATFORMS.map((p) => {
                const active = selectedPlatforms.includes(p);
                const isBlocked = blockedPlatforms.includes(p);
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => togglePlatform(p)}
                    className={`px-3 py-2 rounded-xl border text-xs font-bold text-left transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                      isBlocked
                        ? 'border-amber-500/50 bg-amber-950/30 text-amber-200'
                        : active
                        ? 'border-indigo-500 bg-indigo-500/15 text-white'
                        : 'border-slate-800 bg-slate-950 text-slate-400'
                    }`}
                  >
                    <span className="truncate">{p}</span>
                    {isBlocked && (
                      <span className="text-[9px] font-mono uppercase px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                        {isEs ? 'Publicado' : 'Posted'}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            {duplicateGuardNotices.length > 0 && (
              <div
                data-testid="upload-guard-duplicate-notice"
                className="mt-2.5 p-3 rounded-xl bg-amber-950/50 border border-amber-500/50 text-amber-200 text-xs space-y-1"
              >
                <div className="font-bold text-amber-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>
                    {isEs
                      ? 'Protección — Subida duplicada bloqueada (30 días)'
                      : 'Upload Guard — Duplicate Upload Blocked (30-Day Window)'}
                  </span>
                </div>
                {duplicateGuardNotices.map((msg, idx) => (
                  <p key={idx} className="text-[11px] leading-snug text-amber-100">
                    {msg}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Required Made with AI / AI-Generated Content Disclosure Box */}
          <div
            data-testid="ai-disclosure-panel"
            className="p-3.5 rounded-xl bg-indigo-950/35 border border-indigo-500/40 space-y-2.5 text-xs"
          >
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-indigo-300 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-indigo-200">
                  {isEs
                    ? 'Etiqueta obligatoria: "Made with AI" / Contenido generado por IA'
                    : 'Required Social Disclosure: "Made with AI" / AI-Generated Content'}
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  {isEs
                    ? 'Las plataformas exigen declarar contenido generado con IA. LoopReel envía metadatos "Made with AI" en el paquete y debes verificar la etiqueta en cada app:'
                    : 'Social platforms require disclosing AI-generated videos. LoopReel attaches "Made with AI" metadata to every dispatch — also keep the native AI label enabled on each platform:'}
                </p>
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1 text-[11px] text-indigo-100/90 pt-0.5">
                  {selectedPlatforms.map((platform) => {
                    const info = PLATFORM_STUDIO_LINKS[platform];
                    if (!info) return null;
                    return (
                      <li key={platform} className="bg-slate-950/70 border border-indigo-500/20 rounded-lg px-2 py-1">
                        <strong className="text-white">{platform}:</strong>{' '}
                        {isEs ? info.aiHintEs : info.aiHint}
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
            <label className="flex items-start gap-2.5 pt-1 border-t border-indigo-500/25 cursor-pointer select-none">
              <input
                type="checkbox"
                data-testid="ai-disclosure-checkbox"
                checked={aiDisclosureConfirmed}
                onChange={(e) => {
                  setAiDisclosureConfirmed(e.target.checked);
                  if (e.target.checked && error?.toLowerCase().includes('made with ai')) {
                    setError(null);
                  }
                }}
                className="mt-0.5 h-4 w-4 rounded accent-indigo-500 shrink-0 cursor-pointer"
              />
              <span className="text-[11px] font-semibold text-white leading-snug">
                {isEs
                  ? 'Confirmo que este video incluirá la etiqueta "Made with AI" / contenido generado por IA al publicarse en Instagram, Facebook, TikTok y YouTube.'
                  : 'I confirm this video will include the "Made with AI" / AI-generated content disclosure label on Instagram, Facebook, TikTok, and YouTube.'}
              </span>
            </label>
          </div>

          {/* YouTube Shorts Upload Guard & Metadata Compliance Summary */}
          {includesYouTube && (
            <div className="p-3.5 rounded-xl bg-slate-950 border border-emerald-500/30 space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-emerald-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  {isEs
                    ? 'Protección previa de YouTube Shorts activa'
                    : 'YouTube Shorts Pre-Upload Guard Active'}
                </span>
                {guardStatus && (
                  <span className="text-[10px] font-mono text-slate-400">
                    {guardStatus.uploadsLast24h}/{guardStatus.maxPerDay}{' '}
                    {isEs ? 'en 24h' : 'in 24h'} • {guardStatus.minSpacingHours}h{' '}
                    {isEs ? 'espaciado' : 'spacing'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 gap-1 text-[11px] font-mono text-slate-300">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {isEs ? 'Título' : 'Title'}: <strong className="text-white">{safeShortTitle}</strong>
                  </span>
                  <span className="text-emerald-400 shrink-0">
                    {safeShortTitle.length}/49 {isEs ? 'car.' : 'chars'}
                  </span>
                </div>
                <div className="text-amber-300">
                  {isEs ? 'Etiquetas' : 'Required Tags'}: {YOUTUBE_REQUIRED_HASHTAGS.join(' ')} #AIgenerated
                </div>
                <div className="text-sky-300">
                  {isEs
                    ? 'Audiencia: Público general · Declaración IA incluida'
                    : 'Audience: General audience · Altered/synthetic AI flag included'}
                </div>
              </div>

              {guardStatus && !guardStatus.allowed && guardStatus.reason && (
                <div className="p-2.5 rounded-lg bg-amber-950/40 border border-amber-500/40 text-amber-200 text-[11px] space-y-2">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-300">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{guardStatus.reason}</span>
                  </div>
                  <p className="text-slate-300 text-[10px]">
                    {isEs
                      ? '¿Quieres publicar ahora? Puedes omitir la espera de YouTube y publicar en TikTok, Instagram Reels y Facebook.'
                      : 'Want to post right now? You can bypass the YouTube cooldown and publish directly to TikTok, Instagram Reels & Facebook.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPlatforms((prev) =>
                        prev.filter((p) => !p.toLowerCase().includes('youtube'))
                      );
                    }}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11px] inline-flex items-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Zap className="w-3 h-3 text-amber-300" />
                    {isEs
                      ? 'Quitar YouTube y enviar a TikTok / Instagram ahora'
                      : 'Uncheck YouTube & Send to TikTok / Instagram Now'}
                  </button>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <label className="text-[11px] font-mono font-bold text-slate-400 uppercase">
                {isEs ? 'DESCRIPCIÓN Y HASHTAGS' : 'POST CAPTION & HASHTAGS'}
              </label>
              <button
                type="button"
                onClick={() => void handleCopyCaptionAndDisclosure()}
                className="text-[11px] font-semibold text-indigo-300 hover:text-indigo-200 inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedCaption ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                <span>
                  {copiedCaption
                    ? isEs
                      ? 'Copiado'
                      : 'Copied'
                    : isEs
                      ? 'Copiar con etiqueta IA'
                      : 'Copy with AI Label'}
                </span>
              </button>
            </div>
            <textarea
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl p-3 text-xs text-slate-100 outline-none"
            />
          </div>

          {isSignedIn && (
            <div>
              <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1.5 mb-1">
                <Globe className="w-3.5 h-3.5 text-indigo-400" />
                {isEs
                  ? 'URL DE WEBHOOK DE AUTOMATIZACIÓN (OPCIONAL · MAKE / ZAPIER / N8N)'
                  : 'SOCIAL AUTOMATION WEBHOOK URL (OPTIONAL · MAKE.COM / ZAPIER / N8N)'}
              </label>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://hook.us1.make.com/your-scenario-webhook"
                className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
              />
              {!webhookUrl.trim() && (
                <p className="text-[11px] text-slate-400 mt-1.5">
                  {isVerifiedOwner
                    ? isEs
                      ? 'Si lo dejas vacío, se usará automáticamente el webhook Make/Buffer guardado en el servidor.'
                      : 'Leave blank to use your saved server-side Make/Buffer webhook automatically, or paste a custom webhook URL above.'
                    : isEs
                      ? 'Opcional: pega tu webhook de Make/Zapier/n8n para envío automático, o continúa directo para obtener tu enlace de video y accesos a redes.'
                      : 'Optional: paste your Make/Zapier/n8n webhook for automated dispatch, or continue directly to get your video link & platform upload links.'}
                </p>
              )}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div
              data-testid="autopost-success-card"
              className="p-4 rounded-xl bg-emerald-950/45 border border-emerald-500/50 text-emerald-100 text-xs space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold flex items-center gap-1.5 text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {result.directPublish
                      ? isEs
                        ? 'Paquete de publicación listo · Made with AI incluido'
                        : 'Post Package Ready · Made with AI Label Included'
                      : isEs
                        ? 'Enviado con éxito · Made with AI incluido'
                        : 'Dispatched Successfully · Made with AI Label Included'}
                  </span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
                  Made with AI
                </span>
              </div>

              <p className="text-slate-200 leading-relaxed">{result.message}</p>

              {result.externalWebhook && (
                <p className="font-mono text-[11px] text-emerald-300">
                  Webhook HTTP {result.externalWebhook.status} ({result.externalWebhook.statusText})
                </p>
              )}

              {safeSuccessUrl && (
                <div className="p-2.5 rounded-lg bg-slate-950/80 border border-emerald-500/30 flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-mono uppercase text-emerald-300">
                      {hasPublishedPostUrl
                        ? isEs
                          ? 'Enlace de publicación en vivo'
                          : 'Published Post Link'
                        : isEs
                          ? 'Enlace del video MP4 listo'
                          : 'Compiled Video Link'}
                    </div>
                    <a
                      href={safeSuccessUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-testid="autopost-success-link"
                      className="text-xs font-bold text-white hover:text-emerald-300 underline underline-offset-2 inline-flex items-center gap-1.5 break-all"
                    >
                      <span className="truncate max-w-[320px]">
                        {hasPublishedPostUrl
                          ? isEs
                            ? 'Abrir publicación en vivo'
                            : 'Open Published Post'
                          : isEs
                            ? 'Abrir video MP4 compilado'
                            : 'Open Compiled Video MP4'}
                      </span>
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    </a>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySuccessUrl(safeSuccessUrl)}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-400/40 text-emerald-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    {copiedLink ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedLink ? (isEs ? 'Copiado' : 'Copied') : isEs ? 'Copiar enlace' : 'Copy Link'}</span>
                  </button>
                </div>
              )}

              {/* Direct Platform Links to Verify Post & AI Label */}
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {selectedPlatforms.map((platform) => {
                  const info = PLATFORM_STUDIO_LINKS[platform];
                  if (!info) return null;
                  return (
                    <a
                      key={platform}
                      href={info.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1 rounded-lg bg-slate-950 hover:bg-slate-900 border border-slate-700 hover:border-emerald-400/50 text-[11px] font-semibold text-slate-200 inline-flex items-center gap-1 transition-colors"
                    >
                      <span>{isEs ? info.labelEs : info.label}</span>
                      <ExternalLink className="w-3 h-3 text-emerald-400" />
                    </a>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2">
            {!isSignedIn ? (
              <button
                type="button"
                onClick={() => onSignInForFreeTrial?.()}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 hover:from-emerald-400 hover:to-teal-300 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
              >
                <Gift className="w-4 h-4" />
                {isEs ? 'Regístrate gratis para publicar automáticamente' : 'Sign Up Free to Upload & Post Your Video'}
              </button>
            ) : isRendering ? (
              onCancelRender ? (
                <button
                  type="button"
                  data-testid="autopost-cancel-render-primary-btn"
                  onClick={onCancelRender}
                  className="w-full py-2.5 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-500/50 text-rose-100 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  {isEs ? 'Cancelar renderizado de MP4' : 'Cancel Render'}
                </button>
              ) : null
            ) : !videoUrl && onRenderFirst ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  data-testid="autopost-cancel-primary-btn"
                  onClick={onClose}
                  className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  {isEs ? 'Cancelar' : 'Cancel'}
                </button>
                <button
                  type="button"
                  data-testid="autopost-render-first-primary-btn"
                  onClick={onRenderFirst}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 font-black text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg"
                >
                  <Sparkles className="w-4 h-4" />
                  {isEs ? 'Renderizar MP4 primero' : 'Render MP4 First'}
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="autopost-cancel-footer-btn"
                  onClick={onClose}
                  className="sm:w-1/3 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                >
                  <X className="w-4 h-4" />
                  {isEs ? 'Cerrar' : 'Close'}
                </button>
                <button
                  type="button"
                  data-testid="autopost-dispatch-btn"
                  onClick={() => handleDispatch()}
                  disabled={
                    isSending ||
                    !videoUrl ||
                    selectedPlatforms.length === 0
                  }
                  className="sm:flex-1 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-40 cursor-pointer"
                >
                  {isSending ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      {isEs ? 'Enviando...' : 'Dispatching...'}
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      {webhookUrl.trim() || isVerifiedOwner
                        ? isEs
                          ? `Publicar en ${selectedPlatforms.length} plataformas`
                          : `Dispatch to ${selectedPlatforms.length} Platforms`
                        : isEs
                          ? `Preparar publicación (${selectedPlatforms.length} plataformas)`
                          : `Prepare Post & Get Link (${selectedPlatforms.length} Platforms)`}
                    </>
                  )}
                </button>
              </div>
            )}

            {isSignedIn && (isVerifiedOwner || Boolean(webhookUrl.trim())) && includesYouTube && nextEligibleAtIso && (
              <div className="flex flex-col gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const withoutYt = selectedPlatforms.filter((p) => !p.toLowerCase().includes('youtube'));
                    setSelectedPlatforms(withoutYt);
                    handleDispatch(undefined, withoutYt);
                  }}
                  disabled={isSending || !videoUrl}
                  className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-40 cursor-pointer shadow-sm"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  {isEs
                    ? 'Enviar sin YouTube (Publicar en TikTok e IG ahora)'
                    : 'Send without YouTube (Post to TikTok & IG Now)'}
                </button>

                <button
                  type="button"
                  onClick={() => handleDispatch(nextEligibleAtIso)}
                  disabled={isSending || !videoUrl || selectedPlatforms.length === 0}
                  className="w-full py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs flex items-center justify-center gap-2 transition-all disabled:opacity-40 cursor-pointer border border-amber-500/30"
                >
                  <CalendarClock className="w-3.5 h-3.5" />
                  {isEs ? 'O programar YouTube para' : 'Or Schedule YouTube for'}{' '}
                  {new Date(nextEligibleAtIso).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
