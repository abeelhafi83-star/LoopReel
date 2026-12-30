/**
 * Pure exit-feedback counting for the Owner drawer (no Firebase imports, so
 * it is unit-testable in Node). Types mirror exitFeedback.ts.
 */
export type ExitFeedbackReasonLike =
  | 'Too expensive'
  | 'Confusing'
  | 'Quality bad'
  | 'Just looking'
  | 'Other';

export type ExitFeedbackTriggerLike =
  | 'free_preview'
  | 'inline_home'
  | 'mouse_leave_top'
  | 'back'
  | 'visibility_hidden'
  | 'pagehide_return'
  | 'preview_close'
  | 'export_abandon'
  | 'flow_abandon'
  | 'idle_20s'
  | 'idle_45s';

export interface ExitFeedbackCountable {
  reason?: ExitFeedbackReasonLike | '' | null;
  trigger: ExitFeedbackTriggerLike;
  rating?: number | null;
}

export function computeExitFeedbackCounts(
  items: ExitFeedbackCountable[]
): {
  totalCount: number;
  countsByReason: Record<ExitFeedbackReasonLike, number>;
  countsByTrigger: Record<ExitFeedbackTriggerLike, number>;
  freePreviewRatedCount: number;
  freePreviewAvgRating: number | null;
} {
  const countsByReason: Record<ExitFeedbackReasonLike, number> = {
    'Too expensive': 0,
    Confusing: 0,
    'Quality bad': 0,
    'Just looking': 0,
    Other: 0,
  };
  const countsByTrigger: Record<ExitFeedbackTriggerLike, number> = {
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

  let ratingSum = 0;
  let freePreviewRatedCount = 0;

  for (const item of items) {
    if (item.reason && item.reason in countsByReason) {
      countsByReason[item.reason as ExitFeedbackReasonLike] += 1;
    }
    if (item.trigger in countsByTrigger) {
      countsByTrigger[item.trigger] += 1;
    }
    if (
      item.trigger === 'free_preview' &&
      typeof item.rating === 'number' &&
      item.rating >= 1 &&
      item.rating <= 5
    ) {
      ratingSum += item.rating;
      freePreviewRatedCount += 1;
    }
  }

  return {
    totalCount: items.length,
    countsByReason,
    countsByTrigger,
    freePreviewRatedCount,
    freePreviewAvgRating:
      freePreviewRatedCount > 0 ? Math.round((ratingSum / freePreviewRatedCount) * 10) / 10 : null,
  };
}
