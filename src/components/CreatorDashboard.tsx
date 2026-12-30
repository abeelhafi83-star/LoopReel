import React, { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Film,
  Link2,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { DraftProject, RenderJob, UserSettings } from '../types/renderManifest';
import {
  buildDownloadMp4ProxyUrl,
  checkMediaBatch,
  downloadMediaFile,
  formatBytesCompact,
  type MediaAvailabilityResult,
  MISSING_VIDEO_ERROR_MESSAGE,
  sanitizeMediaFilename,
} from '../utils/downloadMedia';
import type { UserProfileDoc } from '../data/autopilotFirestore';
import { deleteDraftAsync, loadAllDraftsAsync, normalizeDraftTitleKey } from '../data/draftsStorage';
import {
  deleteLocalSeries,
  deleteSeriesFromFirestore,
  listUserSeriesFromFirestore,
  loadLocalSavedSeries,
  type SavedSeriesRecord,
} from '../data/seriesFirestore';
import {
  CREATOR_GUIDES,
  WIZARD_SOCIAL_PLATFORMS,
  getWizardArtStyleById,
  getWizardCaptionCardById,
  type SeriesDraftState,
} from '../data/seriesWizardData';
import { getTemplatePackById } from '../data/templatePacks';
import { ReferralEarnCard } from './GrowthTools';
import { getStoryPosterArtwork, isPromoShowcase } from './PreviewShell';
import { useAppLanguage } from '../data/i18n';

interface CreatorDashboardProps {
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  userSettings: UserSettings;
  activeJob: RenderJob;
  seriesVersion: number;
  isVerifiedOwner?: boolean;
  onStartNewSeries: () => void;
  onEditSeries: (series: SavedSeriesRecord) => void;
  onLoadSeriesIntoStudio: (draft: SeriesDraftState) => void;
  onOpenDraftProject: (draft: DraftProject) => void;
  onRerenderDraftProject?: (draft: DraftProject) => void;
  onOpenConnections: () => void;
  onRequireSignIn?: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const DAY_NAMES_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const DAY_NAMES_ES = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'] as const;

function doesCadenceRunOnDayOffset(cadence: SavedSeriesRecord['cadence'], dayOffset: number): boolean {
  if (cadence === 'daily') return true;
  if (cadence === 'three_per_week') return dayOffset === 0 || dayOffset === 2 || dayOffset === 4;
  return dayOffset === 0; // weekly
}

export const CreatorDashboard: React.FC<CreatorDashboardProps> = ({
  authUser,
  userProfile,
  userSettings,
  activeJob,
  seriesVersion,
  isVerifiedOwner = false,
  onStartNewSeries,
  onEditSeries,
  onLoadSeriesIntoStudio,
  onOpenDraftProject,
  onRerenderDraftProject,
  onOpenConnections,
  onRequireSignIn,
  onShowToast,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const dayNames = isEs ? DAY_NAMES_ES : DAY_NAMES_EN;
  const [projects, setProjects] = useState<DraftProject[]>([]);
  const [loadingProjects, setLoadingProjects] = useState(true);
  const [mediaStatusMap, setMediaStatusMap] = useState<Record<string, MediaAvailabilityResult>>({});
  const [downloadingProjectId, setDownloadingProjectId] = useState<string | null>(null);
  const [showAllProjects, setShowAllProjects] = useState(false);
  const [failedThumbUrls, setFailedThumbUrls] = useState<Record<string, true>>({});

  const [seriesList, setSeriesList] = useState<SavedSeriesRecord[]>([]);
  const [loadingSeries, setLoadingSeries] = useState(true);
  const [expandedGuideId, setExpandedGuideId] = useState<string | null>(CREATOR_GUIDES[0].id);

  useEffect(() => {
    const urls = projects
      .map((p) => p.lastRenderUrl)
      .filter((u): u is string => Boolean(u && u.trim() && !u.includes('/assets/promo/')));
    if (urls.length === 0) {
      setMediaStatusMap({});
      return;
    }
    let cancelled = false;
    void checkMediaBatch(urls).then((res) => {
      if (!cancelled) setMediaStatusMap(res);
    });
    return () => {
      cancelled = true;
    };
  }, [projects]);

  // Load saved studio projects ONLY for signed-in creators
  useEffect(() => {
    if (!authUser) {
      setProjects([]);
      setLoadingProjects(false);
      return;
    }
    let mounted = true;
    setLoadingProjects(true);
    loadAllDraftsAsync()
      .then((list) => {
        if (!mounted) return;
        const seenUrls = new Set<string>();
        const seenTitles = new Set<string>();
        const deduped: DraftProject[] = [];
        for (const d of list) {
          const title = d.name || d.job?.title || '';
          const renderUrl = (d.lastRenderUrl || '').trim();
          if (isPromoShowcase(title, renderUrl)) continue;
          const tKey = normalizeDraftTitleKey(title);
          if ((renderUrl && seenUrls.has(renderUrl)) || (tKey && seenTitles.has(tKey))) continue;
          if (renderUrl) seenUrls.add(renderUrl);
          if (tKey) seenTitles.add(tKey);
          deduped.push(d);
        }
        setProjects(deduped);
      })
      .finally(() => {
        if (mounted) setLoadingProjects(false);
      });
    return () => {
      mounted = false;
    };
  }, [authUser, activeJob.jobId, seriesVersion]);

  // Load saved Series from Firestore (signed-in) + localStorage (guest/local)
  useEffect(() => {
    let mounted = true;
    const loadSeries = async () => {
      setLoadingSeries(true);
      const localItems = loadLocalSavedSeries();
      if (!authUser) {
        if (mounted) {
          setSeriesList(localItems);
          setLoadingSeries(false);
        }
        return;
      }
      try {
        const cloudItems = await listUserSeriesFromFirestore(authUser.uid);
        if (mounted) {
          const seen = new Set(cloudItems.map((s) => s.id));
          setSeriesList([...cloudItems, ...localItems.filter((l) => !seen.has(l.id))]);
        }
      } catch {
        if (mounted) setSeriesList(localItems);
      } finally {
        if (mounted) setLoadingSeries(false);
      }
    };
    void loadSeries();
    return () => {
      mounted = false;
    };
  }, [authUser, seriesVersion]);

  const hasConnectedWebhook = Boolean(
    userSettings.webhookUrl?.trim() || userProfile?.defaultWebhookUrl?.trim()
  );

  // Build upcoming 7-day planned calendar grid
  const calendarDays = useMemo(() => {
    const today = new Date();
    return Array.from({ length: 7 }, (_, offset) => {
      const d = new Date(today);
      d.setDate(today.getDate() + offset);
      const scheduled = seriesList.filter((s) => doesCadenceRunOnDayOffset(s.cadence, offset));
      return {
        offset,
        dayLabel: dayNames[d.getDay()],
        dateNum: d.getDate(),
        isToday: offset === 0,
        scheduled,
      };
    });
  }, [dayNames, seriesList]);

  const handleDeleteSeries = async (item: SavedSeriesRecord) => {
    try {
      if (item.storage === 'firestore' && authUser) {
        await deleteSeriesFromFirestore(authUser.uid, item.id);
      } else {
        deleteLocalSeries(item.id);
      }
      setSeriesList((prev) => prev.filter((s) => s.id !== item.id));
      onShowToast?.(`Removed "${item.seriesName}" from your planned calendar.`, 'info');
    } catch (err: any) {
      onShowToast?.(err?.message || 'Could not remove series.', 'error');
    }
  };

  return (
    <section
      id="creator-dashboard"
      data-testid="creator-dashboard"
      aria-label="Creator Dashboard"
      className="space-y-5 min-w-0"
    >
      {/* Dashboard Top Header */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-white">
            {isEs ? 'Panel de Creador' : 'Creator Dashboard'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">
            {isEs
              ? 'Tus shorts guardados, calendario de series y guías rápidas.'
              : isVerifiedOwner
                ? 'Your saved shorts, planned series calendar, real account connections, and quick guides.'
                : 'Your saved shorts, planned series calendar, and quick guides.'}
          </p>
        </div>
        <button
          type="button"
          data-testid="dashboard-create-series-btn"
          onClick={onStartNewSeries}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{isEs ? 'Crear Nueva Serie' : 'Create New Series'}</span>
        </button>
      </div>

      {authUser && (
        <ReferralEarnCard
          user={authUser}
          showToast={(msg) => onShowToast?.(msg, 'info')}
        />
      )}

      {/* 1. Generated Shorts Thumbnails (Existing Real Projects) */}
      <div
        data-testid="dashboard-shorts-section"
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 className="text-sm sm:text-base font-black text-white">
              {isEs ? 'Tus Shorts y Proyectos Guardados' : 'Your Shorts & Saved Projects'}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span data-testid="dashboard-saved-count" className="text-xs font-mono text-slate-400 tabular-nums">
              {projects.length} {isEs ? 'guardados' : 'saved'}
            </span>
            {projects.length > 8 && (
              <button
                type="button"
                onClick={() => setShowAllProjects((v) => !v)}
                className="text-xs font-bold text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                {showAllProjects
                  ? isEs
                    ? 'Ver menos'
                    : 'Show fewer'
                  : isEs
                    ? `Ver todos (${projects.length})`
                    : `Show all (${projects.length})`}
              </button>
            )}
          </div>
        </div>

        {!authUser ? (
          <div
            data-testid="dashboard-signin-gate"
            className="rounded-xl bg-slate-950 border border-amber-500/35 p-5 text-center space-y-2.5"
          >
            <p className="text-xs sm:text-sm font-bold text-white">
              {isEs
                ? 'Inicia sesión para ver tus videos y descargas'
                : 'Sign in to access saved videos & downloads'}
            </p>
            <p className="text-xs text-slate-400">
              {isEs
                ? 'Solo los usuarios autenticados pueden ver, descargar o eliminar proyectos guardados.'
                : 'Only signed-in creators can view, download, or delete saved projects.'}
            </p>
            {onRequireSignIn && (
              <button
                type="button"
                onClick={onRequireSignIn}
                className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-300 px-4 text-xs font-black text-slate-950 cursor-pointer"
              >
                {isEs ? 'Iniciar sesión gratis' : 'Sign in free'}
              </button>
            )}
          </div>
        ) : loadingProjects ? (
          <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
            <span>{isEs ? 'Cargando tus proyectos...' : 'Loading your projects...'}</span>
          </div>
        ) : projects.length === 0 ? (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-5 text-center space-y-2">
            <p className="text-xs sm:text-sm font-bold text-white">
              {isEs ? 'Aún no hay shorts guardados' : 'No saved shorts yet'}
            </p>
            <p className="text-xs text-slate-400">
              {isEs
                ? 'Inicia una vista previa gratis o usa el asistente Crear Serie para generar tu primer video vertical 9:16.'
                : 'Start a free story preview or use the 8-step Create Series wizard to create your first vertical 9:16 video.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {(showAllProjects ? projects : projects.slice(0, 8)).map((proj) => {
              const fallbackPoster = getStoryPosterArtwork(
                proj.name || proj.job.title,
                proj.job.visualStylePreset
              );
              const renderUrl =
                proj.lastRenderUrl && !proj.lastRenderUrl.includes('/assets/promo/')
                  ? proj.lastRenderUrl.trim()
                  : '';
              const statusEntry = renderUrl ? mediaStatusMap[renderUrl] : undefined;
              const isMp4Ready = Boolean(renderUrl && statusEntry?.available);
              const isMp4Missing = Boolean(renderUrl && statusEntry && !statusEntry.available);
              const isUsableThumbUrl = (candidate?: string): candidate is string => {
                const u = (candidate || '').trim();
                if (!u || u.includes('/assets/promo/') || failedThumbUrls[u]) return false;
                if (isMp4Missing && u.includes('/api/renders/')) return false;
                return true;
              };
              const rawSceneThumb = proj.job.scenes.find(
                (s) => s.mediaType === 'image' && isUsableThumbUrl(s.mediaUrl)
              )?.mediaUrl;
              const thumbUrl =
                (isUsableThumbUrl(proj.lastCoverUrl) ? proj.lastCoverUrl : '') ||
                rawSceneThumb ||
                fallbackPoster;
              const totalSec = proj.job.scenes.reduce((sum, s) => sum + (s.durationSec || 0), 0);
              const sizeLabel = formatBytesCompact(statusEntry?.sizeBytes);

              return (
                <div
                  key={proj.id}
                  data-testid={`dashboard-short-card-${proj.id}`}
                  className="group relative overflow-hidden rounded-xl border border-slate-800 hover:border-amber-400/70 bg-slate-950 text-left flex flex-col transition-all"
                >
                  <button
                    type="button"
                    aria-label={`Remove ${proj.name}`}
                    onClick={async (e) => {
                      e.stopPropagation();
                      await deleteDraftAsync(proj.id);
                      setProjects((prev) => prev.filter((p) => p.id !== proj.id));
                      onShowToast?.(`Removed "${proj.name}" from Library.`, 'info');
                    }}
                    className="absolute right-2 top-2 z-20 p-1.5 rounded-lg bg-slate-950/80 hover:bg-rose-950 border border-slate-700/80 hover:border-rose-500/50 text-slate-300 hover:text-rose-200 opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDraftProject(proj)}
                    className="text-left flex flex-col cursor-pointer flex-1"
                  >
                    <div className="relative w-full aspect-[9/14] bg-slate-900 overflow-hidden border-b border-slate-800/80">
                      <img
                        src={thumbUrl}
                        alt={`${proj.name} vertical short thumbnail`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        onError={() => {
                          if (thumbUrl && thumbUrl !== fallbackPoster) {
                            setFailedThumbUrls((prev) => ({ ...prev, [thumbUrl]: true }));
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-transparent"
                      />
                      <div className="absolute bottom-2 inset-x-2 flex items-center justify-between text-[10px] font-mono text-slate-200 tabular-nums">
                        <span
                          className={`font-bold ${
                            isMp4Missing
                              ? 'text-amber-300'
                              : isMp4Ready
                              ? 'text-emerald-300'
                              : 'capitalize text-slate-300'
                          }`}
                        >
                          {isMp4Missing
                            ? isEs
                              ? 'Falta MP4'
                              : 'Missing MP4'
                            : isMp4Ready
                              ? sizeLabel || (isEs ? 'MP4 listo' : 'MP4 Ready')
                              : proj.status}
                        </span>
                        <span>{Math.round(totalSec)}s</span>
                      </div>
                    </div>
                    <div className="p-2.5 space-y-0.5">
                      <div className="text-xs font-extrabold text-white truncate">{proj.name}</div>
                      <div className="text-[11px] text-slate-400 tabular-nums">
                        {proj.job.scenes.length} {isEs ? 'escenas' : 'scenes'} ·{' '}
                        {isEs ? 'Abrir en Estudio' : 'Open in Studio'}
                      </div>
                    </div>
                  </button>

                  {isMp4Ready && renderUrl && (
                    <div className="px-2.5 pb-2.5 space-y-1.5">
                      <button
                        type="button"
                        disabled={downloadingProjectId === proj.id}
                        onClick={async () => {
                          setDownloadingProjectId(proj.id);
                          try {
                            const res = await downloadMediaFile(
                              renderUrl,
                              sanitizeMediaFilename(proj.name, 'mp4')
                            );
                            onShowToast?.(`Downloading ${res.filename}!`, 'success');
                          } catch (err: any) {
                            const msg = err?.message || MISSING_VIDEO_ERROR_MESSAGE;
                            if (msg.toLowerCase().includes('missing')) {
                              setMediaStatusMap((prev) => ({
                                ...prev,
                                [renderUrl]: { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE },
                              }));
                            }
                            onShowToast?.(msg, 'error');
                          } finally {
                            setDownloadingProjectId(null);
                          }
                        }}
                        className="w-full py-1.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        {downloadingProjectId === proj.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>{isEs ? 'Descargar MP4' : 'Download MP4'}</span>
                      </button>
                      <a
                        data-testid={`dashboard-open-video-${proj.id}`}
                        href={buildDownloadMp4ProxyUrl(renderUrl, { inline: true })}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Mobile fallback: open video and Long-Press to Save"
                        className="w-full py-1 px-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[10px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">
                          {isEs ? 'Abrir video (mantén pulsado)' : 'Open Video (Long-Press to Save)'}
                        </span>
                      </a>
                    </div>
                  )}

                  {isMp4Missing && (
                    <div className="px-2.5 pb-2.5 space-y-1">
                      <div className="text-[10px] text-amber-300 flex items-center gap-1 font-semibold">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span className="truncate">{MISSING_VIDEO_ERROR_MESSAGE}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onRerenderDraftProject
                            ? onRerenderDraftProject(proj)
                            : onOpenDraftProject(proj)
                        }
                        className="w-full py-1.5 px-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-black inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>{isEs ? 'Re-renderizar (GRATIS)' : 'Re-Render (FREE)'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Scheduled Series Calendar (Stored Planned Data — Honest Non-Auto-Posting Label) */}
      <div
        data-testid="dashboard-calendar-section"
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Calendar className="w-4 h-4 text-emerald-400 shrink-0" />
              <h3 className="text-sm sm:text-base font-black text-white">
                {isEs ? 'Calendario de Series Planificadas' : 'Planned Series Calendar'}
              </h3>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {isEs
                ? 'Espacios guardados en tu asistente de series. Abre cualquier serie en el Estudio para generar y revisar antes de publicar.'
                : 'Planned slots saved from your Create Series wizard. Does not auto-post automatically — open any series in Studio to generate & review before publishing.'}
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums shrink-0">
            {seriesList.length} {isEs ? 'series planificadas' : 'planned series'}
          </span>
        </div>

        {/* 7-Day Upcoming Strip */}
        <div
          data-testid="dashboard-calendar-grid"
          className="grid grid-cols-2 sm:grid-cols-7 gap-2"
        >
          {calendarDays.map((day) => (
            <div
              key={day.offset}
              className={`rounded-xl border p-2.5 space-y-1.5 min-h-[88px] ${
                day.isToday
                  ? 'bg-amber-500/10 border-amber-400/50'
                  : 'bg-slate-950 border-slate-800'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                <span className={day.isToday ? 'font-black text-amber-300' : 'text-slate-400'}>
                  {day.dayLabel}
                </span>
                <span className="font-bold text-white">{day.dateNum}</span>
              </div>

              {day.scheduled.length === 0 ? (
                <div className="text-[10px] text-slate-500 pt-1">
                  {isEs ? 'Disponible' : 'Open slot'}
                </div>
              ) : (
                <div className="space-y-1">
                  {day.scheduled.slice(0, 2).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onLoadSeriesIntoStudio(s)}
                      className="w-full text-left px-1.5 py-1 rounded bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-[10px] cursor-pointer"
                    >
                      <div className="font-bold text-emerald-300 truncate">{s.seriesName}</div>
                      <div className="text-slate-400 font-mono tabular-nums">{s.publishTime}</div>
                    </button>
                  ))}
                  {day.scheduled.length > 2 && (
                    <div className="text-[10px] text-slate-400 font-mono">
                      +{day.scheduled.length - 2} {isEs ? 'más' : 'more'}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Saved Series List */}
        {loadingSeries ? (
          <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
            <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
            <span>{isEs ? 'Cargando series planificadas...' : 'Loading planned series...'}</span>
          </div>
        ) : seriesList.length === 0 ? (
          <div className="rounded-xl bg-slate-950 border border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold text-white">
                {isEs ? 'Aún no hay series guardadas' : 'No planned series saved yet'}
              </div>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Completa el asistente de 8 pasos para llenar tu calendario semanal.'
                  : 'Complete the 8-step Create Series wizard to populate your weekly calendar.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onStartNewSeries}
              className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>{isEs ? 'Iniciar Asistente de Series' : 'Start Series Wizard'}</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            {seriesList.map((ser) => {
              const pack = getTemplatePackById(ser.nicheId);
              const art = getWizardArtStyleById(ser.artStyleId);
              const cap = getWizardCaptionCardById(ser.captionStyleId);
              return (
                <div
                  key={ser.id}
                  data-testid={`dashboard-series-row-${ser.id}`}
                  className="rounded-xl bg-slate-950 border border-slate-800 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-sm font-black text-white truncate">
                        {ser.seriesName}
                      </span>
                      <span className="text-[11px] font-semibold text-amber-300">
                        {isEs ? 'Planificada' : 'Planned'} ({ser.storage === 'firestore' ? (isEs ? 'Nube' : 'Cloud') : 'Local'})
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-400">
                      <span>{pack.name}</span>
                      <span aria-hidden="true">·</span>
                      <span>{art.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{cap.label}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {ser.duration} · {ser.cadence.replace(/_/g, ' ')} @ {ser.publishTime}
                      </span>
                      {ser.generateSixHoursBefore && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-300 inline-flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            {isEs ? 'Revisar 6h antes' : 'Review 6h prior'}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadSeriesIntoStudio(ser)}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs cursor-pointer whitespace-nowrap"
                    >
                      {isEs ? 'Abrir en Estudio' : 'Open in Studio'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditSeries(ser)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{isEs ? 'Editar' : 'Edit'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSeries(ser)}
                      className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-rose-950/50 hover:bg-rose-950/80 border border-rose-500/35 text-rose-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      aria-label={`Delete ${ser.seriesName}`}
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

      {/* 3. Connected Accounts Status (Owner Only) */}
      {isVerifiedOwner && (
      <div
        data-testid="dashboard-connections-section"
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Link2 className="w-4 h-4 text-sky-400 shrink-0" />
            <h3 className="text-sm sm:text-base font-black text-white">
              {isEs ? 'Cuentas Conectadas' : 'Connected Accounts'}
            </h3>
          </div>
          <button
            type="button"
            data-testid="dashboard-open-connections-btn"
            onClick={onOpenConnections}
            className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>{isEs ? 'Abrir Conexiones' : 'Open Connections Setup'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {WIZARD_SOCIAL_PLATFORMS.map((p) => (
            <div
              key={p.id}
              className="rounded-xl bg-slate-950 border border-slate-800 p-3 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white truncate">{p.id}</div>
                <div className="text-[11px] text-slate-400">Via Make.com / Buffer webhook</div>
              </div>
              <span
                className={`text-xs font-bold shrink-0 ${
                  hasConnectedWebhook ? 'text-emerald-300' : 'text-amber-300'
                }`}
              >
                {hasConnectedWebhook
                  ? isEs
                    ? 'Webhook listo'
                    : 'Webhook Ready'
                  : isEs
                    ? 'No conectado'
                    : 'Not connected'}
              </span>
            </div>
          ))}
        </div>
      </div>
      )}

      {/* 4. Creator Guides (Honest Text Playbooks + Styled Walkthrough Cards, No Fake Views) */}
      <div
        data-testid="dashboard-guides-section"
        className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
          <h3 className="text-sm sm:text-base font-black text-white">
            {isEs ? 'Guías de Creador' : 'Creator Guides'}
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {CREATOR_GUIDES.map((guide) => {
            const isExpanded = expandedGuideId === guide.id;
            return (
              <div
                key={guide.id}
                data-testid={`dashboard-guide-${guide.id}`}
                className="rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex flex-col"
              >
                {/* Placeholder Walkthrough Card (Honest Label, Zero Fake View Counts) */}
                <div className="relative w-full aspect-[16/9] bg-slate-900 overflow-hidden border-b border-slate-800">
                  <img
                    src={guide.thumbnailUrl}
                    alt={`${guide.title} guide preview`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className={`w-full h-full object-cover ${guide.thumbnailFilterClass}`}
                  />
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/40 to-transparent"
                  />
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="w-9 h-9 rounded-full bg-slate-950/80 border border-white/25 text-amber-300 flex items-center justify-center">
                      <Play className="w-4 h-4 fill-current ml-0.5" />
                    </span>
                  </div>
                  <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[10px] font-semibold text-slate-200">
                    <span className="text-amber-300">{guide.category}</span>
                    <span>{isEs ? 'Guía rápida' : 'Quick Guide'}</span>
                  </div>
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <h4 className="text-xs sm:text-sm font-black text-white leading-snug">
                      {guide.title}
                    </h4>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{guide.summary}</p>
                  </div>

                  {isExpanded && (
                    <ol className="pt-2 border-t border-slate-800 space-y-1.5 text-[11px] text-slate-300 list-decimal list-inside">
                      {guide.steps.map((st, idx) => (
                        <li key={idx} className="leading-snug">
                          {st}
                        </li>
                      ))}
                    </ol>
                  )}

                  <button
                    type="button"
                    onClick={() => setExpandedGuideId(isExpanded ? null : guide.id)}
                    className="text-xs font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer pt-1"
                  >
                    <span>
                      {isExpanded
                        ? isEs
                          ? 'Ocultar pasos'
                          : 'Hide steps'
                        : isEs
                          ? 'Leer paso a paso'
                          : 'Read step-by-step'}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
