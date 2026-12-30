import React, { useEffect, useState } from 'react';
import { DraftProject, RenderJob } from '../types/renderManifest';
import {
  deleteDraftAsync,
  duplicateDraftAsync,
  loadAllDraftsAsync,
  normalizeDraftTitleKey,
  setActiveDraftIdAsync,
} from '../data/draftsStorage';
import { PRESET_JOBS } from '../data/presets';
import { Copy, FolderOpen, Plus, Trash2, X } from 'lucide-react';
import { getStoryPosterArtwork, isPromoShowcase } from './PreviewShell';
import { useAppLanguage } from '../data/i18n';

interface DraftsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeJobId: string;
  isSignedIn?: boolean;
  onRequireSignIn?: () => void;
  onSelectJob: (job: RenderJob) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const DraftsManagerModal: React.FC<DraftsManagerModalProps> = ({
  isOpen,
  onClose,
  activeJobId,
  isSignedIn = false,
  onRequireSignIn,
  onSelectJob,
  onShowToast,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [drafts, setDrafts] = useState<DraftProject[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!isSignedIn) {
      setDrafts([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const list = await loadAllDraftsAsync();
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
    setDrafts(deduped);
    setLoading(false);
  };

  useEffect(() => {
    if (isOpen) {
      void refresh();
    }
  }, [isOpen, isSignedIn]);

  if (!isOpen) return null;

  const handleSelect = async (draft: DraftProject) => {
    await setActiveDraftIdAsync(draft.id);
    onSelectJob(draft.job);
    onShowToast?.(isEs ? `Proyecto "${draft.name}" cargado` : `Loaded project "${draft.name}"`, 'info');
    onClose();
  };

  const handleDuplicate = async (draft: DraftProject) => {
    const copy = await duplicateDraftAsync(draft);
    await refresh();
    onSelectJob(copy.job);
    onShowToast?.(isEs ? `"${draft.name}" duplicado` : `Duplicated "${draft.name}"`, 'success');
  };

  const handleDelete = async (id: string, name: string) => {
    await deleteDraftAsync(id);
    await refresh();
    onShowToast?.(isEs ? `Borrador "${name}" eliminado` : `Deleted draft "${name}"`, 'info');
  };

  const handleLoadPreset = (preset: RenderJob) => {
    const fresh: RenderJob = {
      ...structuredClone(preset),
      jobId: `${preset.jobId}-${Date.now().toString(36)}`,
    };
    onSelectJob(fresh);
    onShowToast?.(
      isEs
        ? `Nuevo proyecto iniciado desde "${preset.title}"`
        : `Started new project from preset "${preset.title}"`,
      'success'
    );
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                {isEs ? 'Proyectos Guardados del Estudio' : 'Saved Studio Projects'}
              </h3>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Las escenas en alta resolución y líneas de tiempo se guardan automáticamente en tu biblioteca.'
                  : 'High-resolution AI scenes and timelines are saved automatically to your studio library.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {/* Quick Presets */}
          <div>
            <h4 className="text-[11px] font-mono font-bold text-slate-400 uppercase mb-2">
              {isEs ? 'COMENZAR DESDE UNA PLANTILLA' : 'START FROM STORY TEMPLATE'}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {PRESET_JOBS.map((preset) => (
                <button
                  key={preset.jobId}
                  type="button"
                  onClick={() => handleLoadPreset(preset)}
                  className="p-3 rounded-xl bg-slate-950 border border-slate-800 hover:border-amber-500/50 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{preset.title}</div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      {preset.scenes.length} {isEs ? 'escenas' : 'scenes'} •{' '}
                      {preset.scenes.reduce((a, b) => a + b.durationSec, 0).toFixed(0)}s
                    </div>
                  </div>
                  <Plus className="w-4 h-4 text-amber-400 shrink-0" />
                </button>
              ))}
            </div>
          </div>

          {/* Saved Drafts (Signed-in only) */}
          <div>
            <h4 className="text-[11px] font-mono font-bold text-slate-400 uppercase mb-2">
              {isSignedIn
                ? isEs
                  ? `TUS PROYECTOS GUARDADOS (${drafts.length})`
                  : `YOUR SAVED PROJECTS (${drafts.length})`
                : isEs
                  ? 'TUS PROYECTOS GUARDADOS'
                  : 'YOUR SAVED PROJECTS'}
            </h4>

            {!isSignedIn ? (
              <div
                data-testid="drafts-signin-gate"
                className="p-6 text-center rounded-xl border border-amber-500/35 bg-slate-950/70 space-y-3"
              >
                <p className="text-xs sm:text-sm font-bold text-white">
                  {isEs
                    ? 'Inicia sesión para ver y administrar tus videos guardados'
                    : 'Sign in to view and manage your saved projects'}
                </p>
                <p className="text-xs text-slate-400">
                  {isEs
                    ? 'Las descargas, eliminaciones y biblioteca privada requieren una cuenta gratuita.'
                    : 'Downloads, project deletion, and private library access require a free account.'}
                </p>
                {onRequireSignIn && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onRequireSignIn();
                    }}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl bg-amber-400 hover:bg-amber-300 px-4 text-xs font-black text-slate-950 cursor-pointer"
                  >
                    {isEs ? 'Iniciar sesión gratis' : 'Sign in free'}
                  </button>
                )}
              </div>
            ) : loading ? (
              <div className="p-6 text-center text-xs text-slate-400">
                {isEs ? 'Cargando proyectos...' : 'Loading drafts...'}
              </div>
            ) : drafts.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-dashed border-slate-800 text-xs text-slate-400">
                {isEs
                  ? 'Tu proyecto activo se guarda automáticamente al editar escenas, generar imágenes o crear voz.'
                  : 'Your active project saves automatically as you edit scenes, generate visuals, or synthesize voiceovers.'}
              </div>
            ) : (
              <div className="space-y-2.5">
                {drafts.map((d) => {
                  const storyFallback = getStoryPosterArtwork(
                    d.name || d.job.title,
                    d.job.visualStylePreset
                  );
                  const firstImg =
                    (d.lastCoverUrl && !d.lastCoverUrl.includes('/assets/promo/') ? d.lastCoverUrl : '') ||
                    d.job.scenes.find((sc) => sc.mediaUrl && sc.mediaType === 'image')?.mediaUrl ||
                    storyFallback;
                  const totalSec = d.job.scenes.reduce((a, b) => a + b.durationSec, 0);
                  const isActive = d.id === activeJobId;

                  return (
                    <div
                      key={d.id}
                      className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                        isActive
                          ? 'border-amber-500/60 bg-amber-500/10'
                          : 'border-slate-800 bg-slate-950/70 hover:border-slate-700'
                      }`}
                    >
                      <div
                        onClick={() => handleSelect(d)}
                        className="flex items-center gap-3 min-w-0 flex-1 cursor-pointer"
                      >
                        <div className="w-10 h-16 rounded-lg overflow-hidden bg-slate-900 border border-slate-800 shrink-0 flex items-center justify-center">
                          <img
                            src={firstImg}
                            alt={d.name}
                            onError={(e) => {
                              const img = e.currentTarget;
                              if (img.src !== storyFallback) img.src = storyFallback;
                            }}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-white truncate">{d.name}</span>
                            {isActive && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 font-bold">
                                {isEs ? 'ACTIVO' : 'ACTIVE'}
                              </span>
                            )}
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">
                              {d.status}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono mt-0.5">
                            {d.job.scenes.length} {isEs ? 'escenas' : 'scenes'} • {totalSec.toFixed(1)}s •{' '}
                            {isEs ? 'Actualizado' : 'Updated'}{' '}
                            {new Date(d.updatedAt).toLocaleString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleDuplicate(d)}
                          title={isEs ? 'Duplicar' : 'Duplicate'}
                          className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
                        >
                          <Copy className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(d.id, d.name)}
                          title={isEs ? 'Eliminar' : 'Delete'}
                          className="p-2 rounded-lg text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
