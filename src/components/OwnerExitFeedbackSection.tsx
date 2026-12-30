import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Loader2,
  MessageSquare,
  RefreshCw,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
  EXIT_FEEDBACK_REASONS,
  EXIT_FEEDBACK_TRIGGERS,
  type ExitFeedbackReason,
  type ExitFeedbackSnapshot,
  type ExitFeedbackTrigger,
} from '../data/exitFeedback';

interface OwnerExitFeedbackSectionProps {
  snapshot: ExitFeedbackSnapshot | null;
  loading: boolean;
  errorMsg: string | null;
  onDeleteItem?: (feedbackId: string) => Promise<void> | void;
  onRefresh?: () => void;
}

const REASON_ACCENT: Record<
  ExitFeedbackReason,
  { badgeClass: string; barClass: string; textClass: string }
> = {
  'Too expensive': {
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
    barClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
  Confusing: {
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
    barClass: 'bg-sky-400',
    textClass: 'text-sky-300',
  },
  'Quality bad': {
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    barClass: 'bg-rose-400',
    textClass: 'text-rose-300',
  },
  'Just looking': {
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    barClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
  },
  Other: {
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40',
    barClass: 'bg-purple-400',
    textClass: 'text-purple-300',
  },
};

const TRIGGER_META: Record<
  ExitFeedbackTrigger,
  { label: string; shortLabel: string; badgeClass: string; iconColor: string }
> = {
  free_preview: {
    label: 'Free preview',
    shortLabel: 'Free preview',
    badgeClass: 'bg-emerald-500/15 text-emerald-200 border-emerald-500/40',
    iconColor: 'text-emerald-300',
  },
  inline_home: {
    label: 'Home 1-tap bar',
    shortLabel: 'Home 1-tap',
    badgeClass: 'bg-teal-500/15 text-teal-200 border-teal-500/40',
    iconColor: 'text-teal-300',
  },
  visibility_hidden: {
    label: 'Tab/app hidden',
    shortLabel: 'Visibility',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
    iconColor: 'text-amber-300',
  },
  pagehide_return: {
    label: 'Pagehide return',
    shortLabel: 'Pagehide',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
    iconColor: 'text-amber-300',
  },
  preview_close: {
    label: 'Preview closed/back',
    shortLabel: 'Preview close',
    badgeClass: 'bg-rose-500/15 text-rose-200 border-rose-500/35',
    iconColor: 'text-rose-300',
  },
  export_abandon: {
    label: 'Export step abandoned',
    shortLabel: 'Export abandon',
    badgeClass: 'bg-rose-500/15 text-rose-200 border-rose-500/35',
    iconColor: 'text-rose-300',
  },
  flow_abandon: {
    label: 'Flow closed',
    shortLabel: 'Flow abandon',
    badgeClass: 'bg-orange-500/15 text-orange-200 border-orange-500/35',
    iconColor: 'text-orange-300',
  },
  idle_20s: {
    label: 'Idle 20s (legacy)',
    shortLabel: 'Idle 20s (legacy)',
    badgeClass: 'bg-amber-500/15 text-amber-200 border-amber-500/35',
    iconColor: 'text-amber-300',
  },
  mouse_leave_top: {
    label: 'Mouse leave top',
    shortLabel: 'Mouse leave',
    badgeClass: 'bg-purple-500/15 text-purple-200 border-purple-500/35',
    iconColor: 'text-purple-300',
  },
  back: {
    label: 'Back button',
    shortLabel: 'Back button',
    badgeClass: 'bg-sky-500/15 text-sky-200 border-sky-500/35',
    iconColor: 'text-sky-300',
  },
  idle_45s: {
    label: 'Idle 45s (legacy)',
    shortLabel: 'Idle 45s (legacy)',
    badgeClass: 'bg-slate-800 text-slate-300 border-slate-700',
    iconColor: 'text-slate-400',
  },
};

function renderTriggerIcon(trigger: ExitFeedbackTrigger, className: string) {
  switch (trigger) {
    case 'free_preview':
    case 'inline_home':
      return <Sparkles className={className} />;
    case 'mouse_leave_top':
      return <ArrowUpRight className={className} />;
    case 'back':
    case 'preview_close':
    case 'export_abandon':
    case 'flow_abandon':
      return <ArrowLeft className={className} />;
    case 'idle_20s':
    case 'idle_45s':
    default:
      return <Clock className={className} />;
  }
}

function formatDateTime(ms: number): string {
  if (!ms) return 'Just now';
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

function formatRelative(ms: number): string {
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

export const OwnerExitFeedbackSection: React.FC<OwnerExitFeedbackSectionProps> = ({
  snapshot,
  loading,
  errorMsg,
  onDeleteItem,
  onRefresh,
}) => {
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const totalCount = snapshot?.totalCount ?? 0;
  const countsByReason: Record<ExitFeedbackReason, number> = snapshot?.countsByReason ?? {
    'Too expensive': 0,
    Confusing: 0,
    'Quality bad': 0,
    'Just looking': 0,
    Other: 0,
  };
  const countsByTrigger: Record<ExitFeedbackTrigger, number> = snapshot?.countsByTrigger ?? {
    free_preview: 0,
    inline_home: 0,
    mouse_leave_top: 0,
    back: 0,
    visibility_hidden: 0,
    pagehide_return: 0,
    preview_close: 0,
    export_abandon: 0,
    flow_abandon: 0,
    idle_20s: 0,
    idle_45s: 0,
  };
  const freePreviewRatedCount = snapshot?.freePreviewRatedCount ?? 0;
  const freePreviewAvgRating = snapshot?.freePreviewAvgRating ?? null;
  const items = snapshot?.items ?? [];

  return (
    <section
      id="owner-exit-feedback-section"
      data-testid="owner-exit-feedback-section"
      className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
            <MessageSquare className="w-4 h-4 text-amber-300" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-sm font-black text-white">Exit &amp; Free-Preview Feedback</h3>
              <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700">
                GUEST PREVIEW ONLY
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Non-blocking post-preview feedback card (free_preview) + immediate exit popup after engagement (mouse-leave top, Back, tab/app hidden, pagehide return, preview/export close; legacy idle triggers retained for history).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div
            data-testid="exit-feedback-total-count"
            className="px-3 py-1.5 rounded-xl bg-slate-950 border border-slate-800 text-xs font-bold text-slate-200 tabular-nums"
          >
            Total: <span className="text-amber-300 font-black">{totalCount}</span>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="px-2.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 disabled:opacity-60 border border-slate-700 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          )}
        </div>
      </div>

      {/* Error State */}
      {errorMsg && (
        <div
          role="alert"
          data-testid="exit-feedback-error"
          className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/35 flex items-center justify-between gap-3 text-xs text-rose-200"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>Could not load exit feedback: {errorMsg}</span>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-100 font-bold shrink-0 cursor-pointer"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {/* Loading State (initial) */}
      {loading && !snapshot && !errorMsg ? (
        <div
          data-testid="exit-feedback-loading"
          className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400"
        >
          <Loader2 className="w-4 h-4 animate-spin text-amber-300" />
          <span>Loading guest exit &amp; preview feedback…</span>
        </div>
      ) : (
        <>
          {/* Counts by Trigger (free_preview distinctly tracked alongside exit triggers) */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Counts by Trigger
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {EXIT_FEEDBACK_TRIGGERS.map((trig) => {
                const count = countsByTrigger[trig] ?? 0;
                const meta = TRIGGER_META[trig];
                return (
                  <div
                    key={trig}
                    data-testid={`exit-feedback-trigger-count-${trig}`}
                    className="p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between gap-1"
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                      {renderTriggerIcon(trig, `w-3.5 h-3.5 shrink-0 ${meta.iconColor}`)}
                      <span className="truncate">{meta.shortLabel}</span>
                    </div>
                    <div className="flex items-baseline justify-between gap-1">
                      <span className="text-xl font-black text-white tabular-nums">{count}</span>
                      {trig === 'free_preview' && freePreviewAvgRating !== null && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-300 tabular-nums">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {freePreviewAvgRating}/5 ({freePreviewRatedCount})
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Counts Summary: Total + Per Reason */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            <div className="p-3 rounded-xl bg-slate-950/90 border border-amber-500/30 flex flex-col justify-between gap-1.5">
              <span className="text-[11px] font-bold text-amber-300">Total Responses</span>
              <div className="text-2xl font-black text-white tabular-nums">{totalCount}</div>
              <span className="text-[10px] text-slate-400">Latest 200 loaded</span>
            </div>

            {EXIT_FEEDBACK_REASONS.map((reason) => {
              const count = countsByReason[reason] ?? 0;
              const pct = totalCount > 0 ? Math.round((count / totalCount) * 100) : 0;
              const accent = REASON_ACCENT[reason];
              const slug = reason.toLowerCase().replace(/\s+/g, '-');
              return (
                <div
                  key={reason}
                  data-testid={`exit-feedback-count-${slug}`}
                  className="p-3 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col justify-between gap-1.5"
                >
                  <span className={`text-[11px] font-bold truncate ${accent.textClass}`}>
                    {reason}
                  </span>
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="text-2xl font-black text-white tabular-nums">{count}</span>
                    <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                      {pct}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden border border-slate-800">
                    <div
                      className={`h-full ${accent.barClass} rounded-full transition-all`}
                      style={{ width: `${count === 0 ? 0 : Math.max(8, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          {/* Recent Responses List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-400">
              <span>Recent Responses ({items.length})</span>
              {snapshot?.fetchedAtMs ? (
                <span className="font-normal normal-case text-slate-500">
                  Updated {formatRelative(snapshot.fetchedAtMs)}
                </span>
              ) : null}
            </div>

            {items.length === 0 ? (
              <div
                data-testid="exit-feedback-empty"
                className="p-5 rounded-xl bg-slate-950/70 border border-slate-800/80 text-center text-xs text-slate-400"
              >
                No guest feedback responses yet. Responses from the post-free-preview card and the
                &ldquo;Why leaving?&rdquo; exit popup will appear here with trigger, rating, reason, comment, and date.
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80 rounded-xl bg-slate-950/70 border border-slate-800 max-h-96 overflow-y-auto">
                {items.map((item) => {
                  const accent = item.reason ? REASON_ACCENT[item.reason] || REASON_ACCENT.Other : null;
                  const trigMeta = TRIGGER_META[item.trigger] || TRIGGER_META.idle_45s;
                  return (
                    <div
                      key={item.id}
                      data-testid="exit-feedback-row"
                      data-trigger={item.trigger}
                      className="p-3.5 flex items-start justify-between gap-3 text-xs hover:bg-slate-900/60 transition-colors"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          {item.reason && accent ? (
                            <span
                              className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${accent.badgeClass}`}
                            >
                              {item.reason}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded-md border border-slate-700 bg-slate-900 text-[11px] font-bold text-slate-300">
                              Star rating only
                            </span>
                          )}

                          {typeof item.rating === 'number' && item.rating >= 1 && item.rating <= 5 && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-[11px] font-black text-amber-300 tabular-nums">
                              <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                              <span>{item.rating}/5</span>
                            </span>
                          )}

                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold ${trigMeta.badgeClass}`}
                          >
                            {renderTriggerIcon(item.trigger, `w-3 h-3 ${trigMeta.iconColor}`)}
                            <span>{trigMeta.label}</span>
                          </span>

                        </div>

                        {item.otherText && (
                          <p className="text-xs text-slate-200 bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-2 whitespace-pre-wrap break-words">
                            &ldquo;{item.otherText}&rdquo;
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                          <span className="tabular-nums">{formatDateTime(item.createdAtMs)}</span>
                          <span>·</span>
                          <span>{formatRelative(item.createdAtMs)}</span>
                        </div>
                      </div>

                      {onDeleteItem &&
                        (confirmingDeleteId === item.id ? (
                          <span className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmingDeleteId(null);
                                void onDeleteItem(item.id);
                              }}
                              className="px-2 py-1 rounded-lg bg-rose-500/20 border border-rose-500/50 text-rose-200 text-[11px] font-bold cursor-pointer"
                            >
                              Confirm delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmingDeleteId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 border border-slate-700 text-slate-300 text-[11px] font-bold cursor-pointer"
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmingDeleteId(item.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer shrink-0 transition-colors"
                            title="Delete feedback entry"
                            aria-label="Delete feedback entry"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        ))}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
