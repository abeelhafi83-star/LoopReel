import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Star, X } from 'lucide-react';
import {
  hasExportRatingHandled,
  markExportRatingHandled,
  submitPostExportRating,
} from '../data/videoRatings';

interface PostExportRatingPromptProps {
  /** Must strictly be true ONLY after a successful MP4 export/download */
  visible: boolean;
  exportKey: string;
  videoTitle: string;
  isFreeTrial: boolean;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

export const PostExportRatingPrompt: React.FC<PostExportRatingPromptProps> = ({
  visible,
  exportKey,
  videoTitle,
  isFreeTrial,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [rating, setRating] = useState<number>(0); // Never pre-filled
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset per distinct exportKey and honor once-per-export guard
  useEffect(() => {
    if (!exportKey) return;
    const alreadyHandled = hasExportRatingHandled(exportKey);
    setDismissed(alreadyHandled);
    setRating(0);
    setHoverRating(0);
    setComment('');
    setSubmitted(false);
    setErrorMsg(null);
  }, [exportKey]);

  if (!visible || !exportKey || dismissed) return null;

  const activeStars = hoverRating || rating;

  const handleDismiss = () => {
    markExportRatingHandled(exportKey);
    setDismissed(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rating < 1 || rating > 5 || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await submitPostExportRating({
        exportKey,
        rating,
        comment,
        videoTitle,
        isFreeTrial,
      });
      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save your rating right now. You can dismiss or retry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      data-testid="post-export-rating-prompt"
      className="p-4 rounded-xl bg-slate-950 border border-slate-700/90 space-y-3 text-left"
    >
      {submitted ? (
        <div
          data-testid="post-export-rating-thankyou"
          className="flex items-center justify-between gap-3 py-1"
        >
          <div className="flex items-center gap-2 text-xs text-emerald-300 font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>Thanks for rating your video — your feedback helps us improve LoopReel.</span>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="text-xs font-semibold text-slate-400 hover:text-white cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4
                data-testid="post-export-rating-title"
                className="text-sm font-black text-white leading-tight"
              >
                How was your video?
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Quick optional rating for this export (1–5 stars)
              </p>
            </div>
            <button
              type="button"
              data-testid="post-export-rating-close"
              onClick={handleDismiss}
              aria-label="Dismiss video rating prompt"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1–5 Un-prefilled Interactive Stars */}
          <div
            role="radiogroup"
            aria-label="Rate your exported video from 1 to 5 stars"
            className="flex items-center gap-1.5"
            onMouseLeave={() => setHoverRating(0)}
          >
            {STAR_VALUES.map((val) => {
              const filled = val <= activeStars;
              return (
                <button
                  key={val}
                  type="button"
                  role="radio"
                  aria-checked={rating === val}
                  aria-label={`Rate ${val} ${val === 1 ? 'star' : 'stars'}`}
                  data-testid={`rating-star-${val}`}
                  onMouseEnter={() => setHoverRating(val)}
                  onClick={() => {
                    setRating(val);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  className="min-w-[40px] min-h-[40px] rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
                >
                  <Star
                    className={`w-5 h-5 transition-colors ${
                      filled ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                    }`}
                  />
                </button>
              );
            })}
            {rating > 0 && (
              <span className="ml-2 text-xs font-mono font-bold text-amber-300 tabular-nums">
                {rating}/5
              </span>
            )}
          </div>

          {/* Optional Feedback Text */}
          <div className="space-y-1">
            <label htmlFor="post-export-rating-comment" className="sr-only">
              Optional feedback on your video
            </label>
            <textarea
              id="post-export-rating-comment"
              data-testid="post-export-rating-comment"
              rows={2}
              maxLength={500}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Optional: what worked well or what could be better?"
              className="w-full rounded-lg bg-slate-900 border border-slate-800 focus:border-amber-400 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none resize-none"
            />
          </div>

          {errorMsg && (
            <p
              role="alert"
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] text-rose-200"
            >
              {errorMsg}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              data-testid="post-export-rating-dismiss"
              onClick={handleDismiss}
              className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 text-xs font-bold cursor-pointer transition-colors"
            >
              Dismiss
            </button>
            <button
              type="submit"
              data-testid="post-export-rating-submit"
              disabled={rating < 1 || submitting}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 disabled:cursor-not-allowed text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>Submit Rating</span>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
