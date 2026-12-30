import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquare, Star, X } from 'lucide-react';
import {
  EXIT_FEEDBACK_REASONS,
  GUEST_FEEDBACK_HANDLED_EVENT,
  hasExitFeedbackTriggeredThisSession,
  markExitFeedbackTriggeredThisSession,
  markGuestPreviewSeen,
  setFreePreviewFeedbackCardOpen,
  submitGuestExitFeedback,
  type ExitFeedbackReason,
} from '../data/exitFeedback';

interface FreePreviewFeedbackCardProps {
  /** Strictly true ONLY for guests (!isSignedIn) after a free preview has completed (never on load) */
  visible: boolean;
}

const STAR_VALUES = [1, 2, 3, 4, 5] as const;

export const FreePreviewFeedbackCard: React.FC<FreePreviewFeedbackCardProps> = ({ visible }) => {
  const [eligible, setEligible] = useState<boolean>(false);
  const [dismissed, setDismissed] = useState<boolean>(false);
  const [rating, setRating] = useState<number>(0);
  const [hoveredStar, setHoveredStar] = useState<number>(0);
  const [selectedReason, setSelectedReason] = useState<ExitFeedbackReason | null>(null);
  const [otherText, setOtherText] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [submitted, setSubmitted] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittedRef = useRef<boolean>(false);

  // Activate strictly only via explicit opt-in; never auto-render after preview
  useEffect(() => {
    if (!visible) return;
    markGuestPreviewSeen();
  }, [visible]);

  // Keep shared open-state synced so the exit popup never stacks on top while this card is open
  const isShown = visible && eligible && !dismissed;
  useEffect(() => {
    setFreePreviewFeedbackCardOpen(isShown && !submitted);
    return () => {
      setFreePreviewFeedbackCardOpen(false);
    };
  }, [isShown, submitted]);

  // If another guest feedback prompt (e.g. exit popup) fired in the same session, hide this card unless already submitted
  useEffect(() => {
    const handleOtherFeedback = () => {
      if (!submittedRef.current) {
        setDismissed(true);
      }
    };
    window.addEventListener(GUEST_FEEDBACK_HANDLED_EVENT, handleOtherFeedback);
    return () => window.removeEventListener(GUEST_FEEDBACK_HANDLED_EVENT, handleOtherFeedback);
  }, []);

  if (!isShown) return null;

  const canSubmit = (rating >= 1 && rating <= 5) || selectedReason !== null;

  const handleDismiss = () => {
    setFreePreviewFeedbackCardOpen(false);
    setDismissed(true);
    markExitFeedbackTriggeredThisSession();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canSubmit || submitting) return;

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await submitGuestExitFeedback({
        trigger: 'free_preview',
        rating: rating >= 1 && rating <= 5 ? rating : null,
        reason: selectedReason || '',
        otherText: selectedReason === 'Other' ? otherText : '',
      });
      submittedRef.current = true;
      setSubmitted(true);
      setFreePreviewFeedbackCardOpen(false);
      markExitFeedbackTriggeredThisSession();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save feedback right now. You can dismiss or try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <aside
      aria-label="Free preview feedback"
      data-testid="free-preview-feedback-card"
      data-trigger="free_preview"
      className="mt-2 rounded-xl bg-slate-950/90 border border-slate-700/80 p-3.5 sm:p-4 text-left shadow-lg"
    >
      {submitted ? (
        <div
          data-testid="free-preview-feedback-thankyou"
          className="flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-full bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-bold text-white">
                Thanks for sharing your feedback!
              </p>
              <p className="text-[11px] text-slate-400">
                Your note helps us improve LoopReel&rsquo;s free preview.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="free-preview-feedback-close-btn"
            onClick={() => setDismissed(true)}
            aria-label="Close thank you note"
            className="min-w-[32px] min-h-[32px] rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Header */}
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-400/30 flex items-center justify-center shrink-0">
                <MessageSquare className="w-3.5 h-3.5 text-amber-300" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs sm:text-sm font-black text-white leading-tight">
                  How was your free preview?
                </h3>
                <p className="text-[11px] text-slate-400">
                  Optional · No signup needed
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="free-preview-feedback-close-btn"
              onClick={handleDismiss}
              aria-label="Dismiss preview feedback"
              className="min-w-[32px] min-h-[32px] rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Optional 1-5 Star Rating */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1" role="group" aria-label="Rate free preview from 1 to 5 stars">
              {STAR_VALUES.map((star) => {
                const active = star <= (hoveredStar || rating);
                return (
                  <button
                    key={star}
                    type="button"
                    data-testid={`free-preview-star-${star}`}
                    aria-label={`${star} star${star === 1 ? '' : 's'}`}
                    aria-pressed={rating === star}
                    onMouseEnter={() => setHoveredStar(star)}
                    onMouseLeave={() => setHoveredStar(0)}
                    onClick={() => {
                      setRating((prev) => (prev === star ? 0 : star));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 flex items-center justify-center cursor-pointer transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 transition-colors ${
                        active ? 'text-amber-400 fill-amber-400' : 'text-slate-600'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
            {rating > 0 && (
              <span className="text-[11px] font-bold text-amber-300 tabular-nums">
                {rating}/5
              </span>
            )}
          </div>

          {/* Optional "Why not sign up / export?" quick options */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-300">
              Why not sign up / export? <span className="text-slate-500 font-normal">(optional)</span>
            </p>
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Why not sign up or export">
              {EXIT_FEEDBACK_REASONS.map((reason) => {
                const isSelected = selectedReason === reason;
                const slug = reason.toLowerCase().replace(/\s+/g, '-');
                return (
                  <button
                    key={reason}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    data-testid={`free-preview-reason-${slug}`}
                    onClick={() => {
                      setSelectedReason((prev) => (prev === reason ? null : reason));
                      if (errorMsg) setErrorMsg(null);
                    }}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-emerald-500/15 border-emerald-400 text-emerald-200'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                    }`}
                  >
                    {reason}
                  </button>
                );
              })}
            </div>
          </div>

          {selectedReason === 'Other' && (
            <div className="space-y-1">
              <label
                htmlFor="free-preview-other-input"
                className="block text-[11px] font-semibold text-slate-300"
              >
                Tell us more (optional)
              </label>
              <textarea
                id="free-preview-other-input"
                data-testid="free-preview-other-input"
                rows={2}
                maxLength={500}
                value={otherText}
                onChange={(e) => setOtherText(e.target.value)}
                placeholder="What would make you want to export?"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none resize-none"
              />
              <div className="text-right text-[10px] font-mono tabular-nums text-slate-500">
                {otherText.length}/500
              </div>
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="px-2.5 py-1.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-[11px] font-medium text-rose-200"
            >
              {errorMsg}
            </p>
          )}

          {/* Actions — note: using button type="button" onClick so it never collides with parent ConversionHero <form> */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              data-testid="free-preview-feedback-dismiss-btn"
              onClick={handleDismiss}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-white text-xs font-semibold cursor-pointer transition-colors"
            >
              Not now
            </button>
            <button
              type="button"
              data-testid="free-preview-feedback-submit-btn"
              disabled={!canSubmit || submitting}
              onClick={(e) => void handleSubmit(e)}
              className="min-h-[36px] px-4 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Sending...</span>
                </>
              ) : (
                <span>Send Feedback</span>
              )}
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};
