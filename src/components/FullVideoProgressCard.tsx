import React from 'react';
import { AlertCircle, CheckCircle2, Film, Loader2, Mic, RefreshCw, Sparkles, X } from 'lucide-react';
import type { FullVideoPipelineProgress } from '../utils/runFullVideoPipeline';
import { useAppLanguage } from '../data/i18n';

interface FullVideoProgressCardProps {
  progress: FullVideoPipelineProgress;
  onRetry?: () => void;
  onCancel?: () => void;
  onDismissError?: () => void;
}

const STAGES: Array<{
  idx: 1 | 2 | 3;
  label: string;
  labelEs: string;
  shortLabel: string;
  shortLabelEs: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { idx: 1, label: '1/3 Creating scenes', labelEs: '1/3 Creando escenas', shortLabel: 'Scenes', shortLabelEs: 'Escenas', icon: Sparkles },
  { idx: 2, label: '2/3 Recording voiceover', labelEs: '2/3 Grabando voz en off', shortLabel: 'Voiceover', shortLabelEs: 'Voz en off', icon: Mic },
  { idx: 3, label: '3/3 Rendering MP4', labelEs: '3/3 Renderizando MP4', shortLabel: 'MP4 Video', shortLabelEs: 'Video MP4', icon: Film },
];

export const FullVideoProgressCard: React.FC<FullVideoProgressCardProps> = ({
  progress,
  onRetry,
  onCancel,
  onDismissError,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isError = progress.stage === 'error';
  const isDone = progress.stage === 'completed';

  const localizedStageLabel = isEs
    ? progress.stage === 'completed'
      ? 'Video MP4 listo'
      : progress.stageIndex === 1
      ? '1/3 Creando escenas'
      : progress.stageIndex === 2
      ? '2/3 Grabando voz en off'
      : progress.stageIndex === 3
      ? '3/3 Renderizando MP4'
      : progress.stageLabel
    : progress.stageLabel;

  return (
    <div
      data-testid="full-video-pipeline-progress"
      role="status"
      aria-live="polite"
      className={`rounded-2xl border p-4 sm:p-5 space-y-4 shadow-xl transition-colors ${
        isError
          ? 'bg-rose-950/35 border-rose-500/50'
          : isDone
          ? 'bg-emerald-950/30 border-emerald-500/50'
          : 'bg-slate-900/95 border-amber-500/45'
      }`}
    >
      {/* Header status row */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {isError ? (
            <AlertCircle className="w-5 h-5 text-rose-400 shrink-0" />
          ) : isDone ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <Loader2 className="w-5 h-5 text-amber-400 animate-spin shrink-0" />
          )}
          <div className="min-w-0">
            <div className="text-sm sm:text-base font-black text-white truncate">
              {isError
                ? (isEs ? 'Generación de video pausada' : 'Video generation paused')
                : localizedStageLabel}
            </div>
            <p
              className={`text-xs mt-0.5 ${
                isError ? 'text-rose-200/90' : 'text-slate-300'
              }`}
            >
              {isError ? progress.error || progress.detail : progress.detail}
            </p>
          </div>
        </div>
        <span className="font-mono text-xs font-black text-amber-300 tabular-nums shrink-0">
          {Math.round(progress.percent)}%
        </span>
      </div>

      {/* Smooth progress bar */}
      <div className="h-2.5 w-full rounded-full bg-slate-950 overflow-hidden border border-slate-800">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            isError
              ? 'bg-rose-500'
              : isDone
              ? 'bg-emerald-400'
              : 'bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-300'
          }`}
          style={{ width: `${Math.max(4, Math.min(100, progress.percent))}%` }}
        />
      </div>

      {/* 3-Stage Step Chips */}
      <div className="grid grid-cols-3 gap-2">
        {STAGES.map((st) => {
          const Icon = st.icon;
          const active = !isError && !isDone && progress.stageIndex === st.idx;
          const completed = isDone || progress.stageIndex > st.idx;
          return (
            <div
              key={st.idx}
              className={`rounded-xl border px-2.5 py-2 flex items-center gap-1.5 text-[11px] font-bold transition-colors ${
                completed
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                  : active
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-200'
                  : 'bg-slate-950/70 border-slate-800 text-slate-500'
              }`}
            >
              {completed ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              ) : active ? (
                <Loader2 className="w-3.5 h-3.5 text-amber-300 animate-spin shrink-0" />
              ) : (
                <Icon className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate sm:hidden">{st.idx}/3 {isEs ? st.shortLabelEs : st.shortLabel}</span>
              <span className="truncate hidden sm:inline">{isEs ? st.labelEs : st.label}</span>
            </div>
          );
        })}
      </div>

      {/* Active Cancel action while rendering */}
      {!isError && !isDone && onCancel && (
        <div className="flex items-center justify-end pt-1">
          <button
            type="button"
            data-testid="cancel-full-video-pipeline-btn"
            onClick={onCancel}
            className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-rose-950/60 border border-slate-700 hover:border-rose-500/60 text-slate-200 hover:text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>{isEs ? 'Cancelar render' : 'Cancel Render'}</span>
          </button>
        </div>
      )}

      {/* Retry actions on error */}
      {isError && (onRetry || onDismissError) && (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          {onRetry && (
            <button
              type="button"
              data-testid="retry-full-video-pipeline-btn"
              onClick={onRetry}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isEs ? 'Reintentar generación' : 'Retry Generation'}</span>
            </button>
          )}
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
            >
              {isEs ? 'Cerrar' : 'Dismiss'}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
