import React, { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Loader2, MessageSquare, Sparkles, X } from 'lucide-react';
import {
  consumePendingGuestExitFeedback,
  GUEST_FEEDBACK_ENGAGED_EVENT,
  GUEST_FEEDBACK_EXIT_INTENT_EVENT,
  GUEST_FEEDBACK_HANDLED_EVENT,
  GUEST_PREVIEW_SEEN_EVENT,
  hasExitFeedbackTriggeredThisSession,
  hasGuestFeedbackEngagement,
  markExitFeedbackTriggeredThisSession,
  markGuestFeedbackEngaged,
  markPendingGuestExitFeedback,
  submitGuestExitFeedback,
  type ExitFeedbackReason,
  type ExitFeedbackTrigger,
} from '../data/exitFeedback';
import {
  isMouseLeaveTopIntent,
  isMouseMoveTopIntent,
  shouldOpenMouseExitTop,
} from '../utils/exitIntent';

export interface GuestExitFeedbackModalProps {
  /** True when automatic guest exit-intent triggers should arm (authReady && !authUser && !isHookGeneratorRoute). */
  enabled: boolean;
  /** Opens the Leningrad Zoo Lynx & Stray Kitten story directly in Home. */
  onTryLynxStory?: () => void;
  /** Jumps straight into the Home free story prompt box. */
  onBuildFreeStory?: () => void;
}

type FeedbackChipId = 'browsing' | 'unsure_story' | 'thought_paid' | 'confusing';

interface FeedbackChipOption {
  id: FeedbackChipId;
  label: string;
  canonicalReason: ExitFeedbackReason;
}

const FEEDBACK_CHIPS: FeedbackChipOption[] = [
  {
    id: 'browsing',
    label: 'Just browsing / testing',
    canonicalReason: 'Just looking',
  },
  {
    id: 'unsure_story',
    label: 'Not sure what story to make',
    canonicalReason: 'Other',
  },
  {
    id: 'thought_paid',
    label: 'Thought I had to pay first',
    canonicalReason: 'Too expensive',
  },
  {
    id: 'confusing',
    label: 'Something felt confusing or slow',
    canonicalReason: 'Confusing',
  },
];

// Engagement gate only — never fire on first paint. Once engaged, real leave signals open once/session.
const MEANINGFUL_DWELL_MS = 6_000;
const INTERACTION_ENGAGEMENT_MIN_MS = 2_000;
const INTERACTION_ENGAGEMENT_COUNT = 2;
const CONVERSION_SUPPRESS_MS = 30_000;
const PREVIEW_PASSIVE_SUPPRESS_MS = 2_000;

export const GuestExitFeedbackModal: React.FC<GuestExitFeedbackModalProps> = ({
  enabled,
  onTryLynxStory,
  onBuildFreeStory,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [openedManually, setOpenedManually] = useState(false);
  const [engaged, setEngaged] = useState(() => hasGuestFeedbackEngagement());
  const [trigger, setTrigger] = useState<ExitFeedbackTrigger>('mouse_leave_top');
  const [selectedChip, setSelectedChip] = useState<FeedbackChipId | null>(null);
  const [commentText, setCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const guardPushedRef = useRef(false);
  const suppressNextPopRef = useRef(false);
  const hasTriggeredRef = useRef(false);
  const engagedRef = useRef(engaged);
  const suppressExitUntilRef = useRef(0);
  const suppressPassiveUntilRef = useRef(0);

  const setEngagedNow = useCallback(() => {
    engagedRef.current = true;
    setEngaged(true);
    markGuestFeedbackEngaged();
  }, []);

  const disarmBackGuardSilently = useCallback(() => {
    if (!guardPushedRef.current) return;
    guardPushedRef.current = false;
    if (typeof window !== 'undefined' && window.history.state?.__loopreelExitGuard === true) {
      suppressNextPopRef.current = true;
      window.history.back();
    }
  }, []);

  const resetSheetState = useCallback((source: ExitFeedbackTrigger, manual: boolean) => {
    setTrigger(source);
    setOpenedManually(manual);
    setSelectedChip(null);
    setCommentText('');
    setErrorMsg(null);
    setSubmitted(false);
    setSubmitting(false);
    setIsOpen(true);
  }, []);

  const openModalOnce = useCallback(
    (source: ExitFeedbackTrigger) => {
      if (
        !enabled ||
        !(engagedRef.current || hasGuestFeedbackEngagement()) ||
        hasTriggeredRef.current ||
        hasExitFeedbackTriggeredThisSession()
      ) {
        return;
      }
      engagedRef.current = true;
      hasTriggeredRef.current = true;
      markExitFeedbackTriggeredThisSession();
      consumePendingGuestExitFeedback();

      if (source !== 'back') {
        disarmBackGuardSilently();
      } else {
        guardPushedRef.current = false;
      }

      resetSheetState(source, false);
    },
    [enabled, disarmBackGuardSilently, resetSheetState]
  );

  // Manual trigger from More -> "Send Feedback" works anytime (guest or signed-in)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleManualOpen = () => {
      resetSheetState('flow_abandon', true);
    };
    window.addEventListener('loopreel:open-feedback', handleManualOpen);
    return () => window.removeEventListener('loopreel:open-feedback', handleManualOpen);
  }, [resetSheetState]);

  // Manual-only feedback sheet (opened from More -> "Send Feedback").
  // Automatic exit-intent, mouseleave, and Back-guard popups are disabled so the modal never covers buttons.
  useEffect(() => {
    if (!enabled) {
      disarmBackGuardSilently();
      if (!openedManually) {
        setIsOpen(false);
      }
    }
  }, [enabled, openedManually, disarmBackGuardSilently]);

  // Keep references to imported helpers unused-safe without changing exitFeedback exports.
  void GUEST_FEEDBACK_ENGAGED_EVENT;
  void GUEST_FEEDBACK_EXIT_INTENT_EVENT;
  void GUEST_FEEDBACK_HANDLED_EVENT;
  void GUEST_PREVIEW_SEEN_EVENT;
  void hasExitFeedbackTriggeredThisSession;
  void hasGuestFeedbackEngagement;
  void markExitFeedbackTriggeredThisSession;
  void markGuestFeedbackEngaged;
  void markPendingGuestExitFeedback;
  void consumePendingGuestExitFeedback;
  void isMouseLeaveTopIntent;
  void isMouseMoveTopIntent;
  void shouldOpenMouseExitTop;
  void MEANINGFUL_DWELL_MS;
  void INTERACTION_ENGAGEMENT_MIN_MS;
  void INTERACTION_ENGAGEMENT_COUNT;
  void CONVERSION_SUPPRESS_MS;
  void PREVIEW_PASSIVE_SUPPRESS_MS;
  void engaged;
  void setEngaged;
  void setEngagedNow;
  void openModalOnce;
  void suppressExitUntilRef;
  void suppressPassiveUntilRef;
  void suppressNextPopRef;

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

  const handleDismiss = () => {
    hasTriggeredRef.current = true;
    try {
      window.localStorage.setItem('loopreel_exit_fb_dismissed_at_v1', String(Date.now()));
    } catch {
      // ignore storage errors
    }
    setIsOpen(false);
  };

  // Single-tap immediate submit (no typing required, optional 1-line comment included if typed)
  const submitChip = async (chip: FeedbackChipOption) => {
    if (submitting) return;
    setSelectedChip(chip.id);
    setSubmitting(true);
    setErrorMsg(null);
    const trimmedNote = commentText.trim();
    const notePayload = trimmedNote ? `${chip.label} — ${trimmedNote}` : chip.label;

    try {
      await submitGuestExitFeedback({
        reason: chip.canonicalReason,
        otherText: notePayload,
        trigger,
      });
      setSubmitted(true);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Could not save feedback right now. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-feedback-title"
      data-testid="exit-feedback-modal"
      data-trigger={trigger}
      onClick={handleDismiss}
      className="fixed inset-0 z-[115] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up w-full max-w-md overflow-hidden rounded-3xl border border-[#262934] bg-[#171920] text-left shadow-2xl"
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#262934] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#262934] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
              <MessageSquare className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="exit-feedback-title"
                className="text-[18px] font-bold leading-snug text-[#F5F5F7]"
              >
                Quick 5-second question — what stopped you today?
              </h2>
              <p className="mt-0.5 text-sm text-[#9CA3AF]">
                1 tap — no typing required.
              </p>
            </div>
          </div>
          <button
            type="button"
            data-testid="exit-feedback-close-btn"
            onClick={handleDismiss}
            aria-label="Close feedback sheet"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        {submitted ? (
          <div data-testid="exit-feedback-thankyou" className="space-y-4 px-5 py-6 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#E06D53]/40 bg-[#E06D53]/15">
              <CheckCircle2 className="h-6 w-6 text-[#E06D53]" />
            </div>

            {selectedChip === 'unsure_story' ? (
              <div className="space-y-3">
                <p className="text-lg font-bold text-[#F5F5F7]">
                  Want a viral story ready to go?
                </p>
                <p className="text-sm text-[#9CA3AF]">
                  Start with our #1 crowd-favorite true story — ready to preview in 1 tap.
                </p>
                <button
                  type="button"
                  data-testid="exit-feedback-try-lynx-btn"
                  onClick={() => {
                    handleDismiss();
                    onTryLynxStory?.();
                  }}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-5 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 cursor-pointer"
                >
                  <Sparkles className="h-5 w-5" />
                  <span>Try the Stray Cat &amp; Lynx Story Free</span>
                </button>
              </div>
            ) : selectedChip === 'thought_paid' ? (
              <div className="space-y-3">
                <p className="text-lg font-bold text-[#F5F5F7]">
                  Your 1st full AI Story Reel is 100% free — no card
                </p>
                <p className="text-sm text-[#9CA3AF]">
                  Build and watch your complete 60s story storyboard right now at $0.00.
                </p>
                <button
                  type="button"
                  data-testid="exit-feedback-build-free-btn"
                  onClick={() => {
                    handleDismiss();
                    onBuildFreeStory?.();
                  }}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-5 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 cursor-pointer"
                >
                  <Sparkles className="h-5 w-5" />
                  <span>Build Free Story Reel</span>
                </button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <p className="text-lg font-bold text-[#F5F5F7]">Thank you for telling us!</p>
                <p className="text-sm text-[#9CA3AF]">
                  Every tap helps us make LoopReel calmer and faster.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={handleDismiss}
              className="min-h-[44px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-5 text-sm font-semibold text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="space-y-4 p-5">
            {/* 4 Single-Tap Chips */}
            <div className="space-y-2.5" role="group" aria-label="What stopped you today">
              {FEEDBACK_CHIPS.map((chip) => {
                const isBusyThis = submitting && selectedChip === chip.id;
                return (
                  <button
                    key={chip.id}
                    type="button"
                    data-testid={`exit-chip-${chip.id}`}
                    disabled={submitting}
                    onClick={() => void submitChip(chip)}
                    className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-3 text-left text-base font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/65 hover:bg-[#1E212B] active:scale-[0.99] disabled:opacity-60 cursor-pointer"
                  >
                    <span>{chip.label}</span>
                    {isBusyThis ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E06D53]" />
                    ) : (
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full border border-[#E06D53]/60" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Optional 1-line comment box */}
            <div className="space-y-1.5">
              <label
                htmlFor="exit-feedback-comment-input"
                className="block text-xs font-medium text-[#9CA3AF]"
              >
                Optional 1-line note (type before tapping an option above)
              </label>
              <input
                id="exit-feedback-comment-input"
                data-testid="exit-feedback-comment-input"
                type="text"
                maxLength={240}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Anything we should fix or add?"
                className="min-h-[48px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
            </div>

            {errorMsg && (
              <p
                role="alert"
                className="rounded-xl border border-[#E06D53]/40 bg-[#E06D53]/10 px-3 py-2 text-xs font-medium text-[#F5F5F7]"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="button"
              data-testid="exit-feedback-dismiss-btn"
              onClick={handleDismiss}
              className="min-h-[44px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-sm font-semibold text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
            >
              Skip for now
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
