import React, { useMemo } from 'react';
import {
  CheckCircle2,
  Download,
  Gift,
  Share2,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface RewardsHubModalProps {
  isOpen: boolean;
  isSignedIn: boolean;
  onClose: () => void;
  onStartFreeVideo: () => void;
  onOpenInstallApp: () => void;
  onOpenReferral: () => void;
  onOpenPricing: () => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'error') => void;
}

export const RewardsHubModal: React.FC<RewardsHubModalProps> = ({
  isOpen,
  isSignedIn,
  onClose,
  onStartFreeVideo,
  onOpenInstallApp,
  onOpenReferral,
  onOpenPricing,
  onToast,
}) => {
  const isStandalone = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia?.('(display-mode: standalone)').matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone)
    );
  }, [isOpen]);

  if (!isOpen) return null;

  const handleShare = async () => {
    const shareUrl = 'https://tryloopreel.com';
    const text =
      'Make a 60-second vertical story video with AI scenes, voiceover, and captions—your first one is free on LoopReel.';
    try {
      if (navigator.share) {
        await navigator.share({ title: 'LoopReel Studio', text, url: shareUrl });
        return;
      }
    } catch {
      // User dismissed share sheet; fall back to copy
    }
    const ok = await copyTextToClipboard(`${text} ${shareUrl}`);
    onToast?.(ok ? 'LoopReel link copied to share!' : 'Copy failed', ok ? 'success' : 'error');
  };

  return (
    <div
      data-testid="rewards-hub-modal"
      className="fixed inset-0 z-[115] flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Free Video and Rewards"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up flex max-h-[88dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#14161D] shadow-2xl sm:rounded-[28px]"
      >
        {/* Header */}
        <div className="relative flex items-center justify-between border-b border-[#262934] bg-gradient-to-br from-[#2B1B18] via-[#171920] to-[#14161D] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E86B4E] to-[#D97757] text-[#F5F5F7] shadow-lg shadow-[#E06D53]/30">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F5F5F7]">Free Video &amp; Perks</h2>
              <p className="text-xs text-[#9CA3AF]">Simple ways to unlock more reels</p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close rewards"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 overflow-y-auto p-4 sm:p-5">
          {/* 1. First Free 60s Story Reel */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E06D53]/40 bg-[#1B1617] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/18 text-[#F28B74]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">1 Free 60s Story Reel</p>
                <p className="text-xs text-[#9CA3AF]">No credit card required</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartFreeVideo();
              }}
              className="shrink-0 rounded-full bg-gradient-to-r from-[#E86B4E] to-[#D97757] px-4 py-2 text-xs font-bold text-[#F5F5F7] shadow-md shadow-[#E06D53]/25 transition hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              {isSignedIn ? 'Create' : 'Try Free'}
            </button>
          </div>

          {/* 2. Install App to Home Screen */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D0E12] text-[#F28B74]">
                {isStandalone ? (
                  <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                ) : (
                  <Download className="h-5 w-5" />
                )}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">Add LoopReel to Home Screen</p>
                <p className="text-xs text-[#9CA3AF]">
                  {isStandalone ? 'Already installed on this device' : '1-tap app access anytime'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={isStandalone}
              onClick={() => {
                onClose();
                onOpenInstallApp();
              }}
              className="shrink-0 rounded-full border border-[#262934] bg-[#F5F5F7] px-4 py-2 text-xs font-bold text-[#0D0E12] transition hover:brightness-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              {isStandalone ? 'Added' : 'Install'}
            </button>
          </div>

          {/* 3. Refer a Creator */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D0E12] text-[#F28B74]">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">Invite a Creator</p>
                <p className="text-xs text-[#9CA3AF]">+50 bonus credits when they export</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReferral();
              }}
              className="shrink-0 rounded-full border border-[#262934] bg-[#0D0E12] px-4 py-2 text-xs font-bold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer whitespace-nowrap"
            >
              Invite
            </button>
          </div>

          {/* 4. Share LoopReel */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#0D0E12] text-[#F28B74]">
                <Share2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">Share with a Friend</p>
                <p className="text-xs text-[#9CA3AF]">Send a quick link to try free</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void handleShare()}
              className="shrink-0 rounded-full border border-[#262934] bg-[#0D0E12] px-4 py-2 text-xs font-bold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer whitespace-nowrap"
            >
              Share
            </button>
          </div>

          {/* Upgrade Footer */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPricing();
            }}
            className="mt-1 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E06D53]/35 bg-[#0D0E12] px-4 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53] cursor-pointer"
          >
            <span>See Plans &amp; Single Video Pass</span>
          </button>
        </div>
      </div>
    </div>
  );
};
