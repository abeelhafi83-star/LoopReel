import React from 'react';
import { AlertCircle, CheckCircle2, Loader2, RotateCcw } from 'lucide-react';
import { useAppLanguage } from '../data/i18n';

export const PREVIEW_PROGRESS_STEPS = [
  { key: 'story', label: 'Writing story', labelEs: 'Escribiendo historia' },
  { key: 'scenes', label: 'Creating scenes', labelEs: 'Creando escenas' },
  { key: 'voice', label: 'Adding voice', labelEs: 'Agregando voz' },
  { key: 'captions', label: 'Captions', labelEs: 'Subtítulos' },
] as const;

export type PreviewGenerationState =
  | { status: 'idle' }
  | { status: 'running'; stepIndex: number; percent: number }
  | { status: 'done'; percent: 100 }
  | { status: 'error'; stepIndex: number; message: string };

interface PreviewGenerationProgressProps {
  state: PreviewGenerationState;
  reducedMotion: boolean;
  onRetry?: () => void;
}

export const PreviewGenerationProgress: React.FC<PreviewGenerationProgressProps> = ({
  state,
  reducedMotion,
  onRetry,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  if (state.status === 'idle') return null;

  const isRunning = state.status === 'running';
  const isDone = state.status === 'done';
  const isError = state.status === 'error';
  const percent = isDone ? 100 : isRunning ? state.percent : Math.max(15, state.stepIndex * 25);

  return (
    <div
      data-testid="preview-generation-progress"
      data-status={state.status}
      role="status"
      aria-live="polite"
      className={`rounded-xl border p-3.5 space-y-2.5 text-left ${
        isError
          ? 'bg-rose-950/40 border-rose-500/40'
          : isDone
          ? 'bg-slate-950 border-emerald-500/35'
          : 'bg-slate-950 border-slate-700/90'
      }`}
    >
      <div className="flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 font-bold">
          {isRunning && (
            <>
              <Loader2
                className={`w-3.5 h-3.5 text-emerald-400 shrink-0 ${
                  reducedMotion ? '' : 'animate-spin'
                }`}
              />
              <span className="text-white">
                {(isEs
                  ? PREVIEW_PROGRESS_STEPS[state.stepIndex]?.labelEs
                  : PREVIEW_PROGRESS_STEPS[state.stepIndex]?.label) ||
                  (isEs ? 'Preparando vista previa' : 'Preparing preview')}
                ...
              </span>
            </>
          )}
          {isDone && (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="text-emerald-300">
                {isEs ? 'Vista previa lista' : 'Preview ready'}
              </span>
            </>
          )}
          {isError && (
            <>
              <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
              <span className="text-rose-200">{state.message}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isError && onRetry && (
            <button
              type="button"
              data-testid="preview-progress-retry-btn"
              onClick={onRetry}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isEs ? 'Reintentar' : 'Retry'}</span>
            </button>
          )}
          <span className="font-mono text-[11px] font-bold text-slate-300 tabular-nums">
            {percent}%
          </span>
        </div>
      </div>

      {/* Progress Track */}
      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
        <div
          className={`h-full rounded-full ${
            reducedMotion ? '' : 'transition-all duration-150 ease-out'
          } ${
            isError ? 'bg-rose-400' : isDone ? 'bg-emerald-400' : 'bg-gradient-to-r from-emerald-400 to-amber-300'
          }`}
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* 4 Staged Steps */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
        {PREVIEW_PROGRESS_STEPS.map((step, idx) => {
          const stepDone = isDone || (isRunning && idx < state.stepIndex) || (isError && idx < state.stepIndex);
          const stepActive = isRunning && idx === state.stepIndex;
          const stepFailed = isError && idx === state.stepIndex;
          return (
            <div
              key={step.key}
              data-testid={`preview-step-${step.key}`}
              data-step-state={stepFailed ? 'error' : stepDone ? 'done' : stepActive ? 'active' : 'pending'}
              className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold flex items-center gap-1.5 ${
                stepFailed
                  ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                  : stepDone
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : stepActive
                  ? 'bg-slate-900 border-amber-400/50 text-amber-200'
                  : 'bg-slate-900/50 border-slate-800 text-slate-500'
              }`}
            >
              {stepDone ? (
                <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0" />
              ) : stepFailed ? (
                <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
              ) : stepActive ? (
                <Loader2
                  className={`w-3 h-3 text-amber-300 shrink-0 ${
                    reducedMotion ? '' : 'animate-spin'
                  }`}
                />
              ) : (
                <span className="w-3 h-3 rounded-full border border-slate-700 shrink-0" />
              )}
              <span className="truncate">{isEs ? step.labelEs : step.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
