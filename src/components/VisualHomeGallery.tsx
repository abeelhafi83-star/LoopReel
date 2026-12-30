import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  Download,
  Film,
  Gift,
  ImagePlus,
  Play,
  Share2,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { VisualGalleryItem } from '../data/visualGallery';
import { useAppLanguage } from '../data/i18n';

/**
 * Full-bleed vertical "Try an Example" bottom sheet (PixVerse-style visual-first launch).
 * Shows the story artwork or live looping video with zero form wall and 1 glowing CTA.
 */
export const TryExampleSheet: React.FC<{
  item: VisualGalleryItem | null;
  isSignedIn: boolean;
  onClose: () => void;
  onLaunchFree: (item: VisualGalleryItem) => void;
  onCustomizeIdea: (item: VisualGalleryItem) => void;
}> = ({ item, isSignedIn, onClose, onLaunchFree, onCustomizeIdea }) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [muted, setMuted] = useState(true);

  useEffect(() => {
    setMuted(true);
  }, [item?.id]);

  useEffect(() => {
    if (!item) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [item, onClose]);

  if (!item) return null;

  return (
    <div
      data-testid="try-example-sheet"
      role="dialog"
      aria-modal="true"
      aria-label={item.title}
      onClick={onClose}
      className="fixed inset-0 z-[105] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up relative flex w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#14161D] shadow-2xl sm:rounded-[28px]"
      >
        {/* Top Media Preview */}
        <div className="relative h-[46dvh] max-h-[420px] w-full overflow-hidden bg-[#0D0E12]">
          {item.videoUrl ? (
            <video
              src={item.videoUrl}
              poster={item.image}
              autoPlay
              loop
              muted={muted}
              playsInline
              controlsList="nodownload noplaybackrate"
              disablePictureInPicture
              className="h-full w-full object-cover object-center"
            />
          ) : (
            <img
              src={item.image}
              alt={item.title}
              className="lr-ken-burns h-full w-full object-cover object-center"
            />
          )}

          <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#14161D] via-[#14161D]/65 to-transparent" />

          {/* Top Controls */}
          <button
            type="button"
            onClick={onClose}
            aria-label={isEs ? 'Cerrar vista previa' : 'Close preview'}
            className="absolute left-3.5 top-3.5 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/75 text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>

          {item.videoUrl && (
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={
                muted
                  ? isEs
                    ? 'Activar sonido'
                    : 'Unmute preview audio'
                  : isEs
                    ? 'Silenciar sonido'
                    : 'Mute preview audio'
              }
              className="absolute right-3.5 top-3.5 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-white/15 bg-[#0D0E12]/75 px-3 text-xs font-semibold text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
            >
              {muted ? (
                <>
                  <VolumeX className="h-4 w-4 text-[#E06D53]" />
                  <span>{isEs ? 'Sonido' : 'Sound'}</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-4 w-4 text-[#E06D53]" />
                  <span>{isEs ? 'Activo' : 'On'}</span>
                </>
              )}
            </button>
          )}

          {/* Story Title Anchored Cleanly Over Scrim */}
          <div className="absolute inset-x-5 bottom-3 space-y-1">
            <p className="text-xs font-semibold tracking-wide text-[#F28B74]">
              {item.styleLabel} · {item.durationSec}s · Voiceover + Captions
            </p>
            <h2 className="text-2xl font-extrabold leading-tight tracking-tight text-[#F5F5F7]">
              {item.title}
            </h2>
          </div>
        </div>

        {/* Minimal Action Footer (zero form wall!) */}
        <div className="space-y-3 p-5 pt-3">
          <p className="text-sm leading-relaxed text-[#CBD5E1]">{item.hookLine}</p>

          <button
            type="button"
            data-testid="try-example-launch-btn"
            onClick={() => onLaunchFree(item)}
            className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-5 text-base font-bold text-[#F5F5F7] ring-1 ring-inset ring-white/25 shadow-[0_12px_28px_rgba(224,109,83,0.42)] transition hover:brightness-105 active:scale-[0.985] cursor-pointer"
          >
            <Sparkles className="h-5 w-5 shrink-0" />
            <span>
              {isSignedIn ? 'Build This 60s Story' : 'Try This Free 60s Video'}
            </span>
          </button>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <button
              type="button"
              data-testid="try-example-customize-btn"
              onClick={() => onCustomizeIdea(item)}
              className="flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#262934] bg-[#0D0E12] px-3 text-xs font-semibold text-[#E5E7EB] transition hover:border-[#E06D53]/55 cursor-pointer"
            >
              <span>Edit Idea First</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#9CA3AF]" />
            </button>
            <span className="text-[11px] font-medium text-[#9CA3AF] whitespace-nowrap">
              {isSignedIn ? 'Ready in studio' : 'No card needed'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * Clean LoopReel Reward & Install Sheet (inspired by the Reward Center screenshot,
 * wired to real actions: Free Video Pass, PWA Install, Share/Earn Credits, Upgrade).
 */
export const RewardCenterSheet: React.FC<{
  open: boolean;
  isSignedIn: boolean;
  onClose: () => void;
  onStartFreeVideo: () => void;
  onOpenPricing: () => void;
  onInstallApp: () => void;
  onShareLoopReel: () => void;
}> = ({
  open,
  isSignedIn,
  onClose,
  onStartFreeVideo,
  onOpenPricing,
  onInstallApp,
  onShareLoopReel,
}) => {
  if (!open) return null;

  const isStandalone =
    typeof window !== 'undefined' &&
    (window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as { standalone?: boolean }).standalone === true);

  return (
    <div
      data-testid="reward-center-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Free Video & Rewards"
      onClick={onClose}
      className="fixed inset-0 z-[108] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up w-full max-w-md overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#14161D] shadow-2xl sm:rounded-[28px]"
      >
        <div className="flex items-center justify-between border-b border-[#262934] bg-gradient-to-r from-[#23191B] via-[#171920] to-[#171920] px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#E06D53]/18 text-[#F28B74]">
              <Gift className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-[#F5F5F7]">Free Video &amp; Rewards</h2>
              <p className="text-xs text-[#9CA3AF]">
                Simple ways to create more for free
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rewards"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 p-5">
          {/* 1. Free 60s Story Reel */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/15 text-[#E06D53]">
                <Film className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">1 Free 60s Story Video</p>
                <p className="truncate text-xs text-[#9CA3AF]">
                  Voiceover + captions · no card needed
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onStartFreeVideo();
              }}
              className="shrink-0 min-h-[38px] rounded-xl bg-gradient-to-r from-[#E86B4E] to-[#D97757] px-3.5 text-xs font-bold text-[#F5F5F7] cursor-pointer hover:brightness-105"
            >
              Start
            </button>
          </div>

          {/* 2. Install App Shortcut (directly solves 0 PWA installs) */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/8 text-[#F5F5F7]">
                <Download className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">Install LoopReel App</p>
                <p className="truncate text-xs text-[#9CA3AF]">
                  {isStandalone ? 'Already installed on your device' : '1-tap Home Screen access'}
                </p>
              </div>
            </div>
            {isStandalone ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="h-4 w-4" />
                <span>Saved</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onInstallApp();
                }}
                className="shrink-0 min-h-[38px] rounded-xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#0D0E12] cursor-pointer hover:brightness-95"
              >
                Install
              </button>
            )}
          </div>

          {/* 3. Share LoopReel & Earn Referral Credits */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] p-3.5">
            <div className="flex items-center gap-3 min-w-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/8 text-[#F5F5F7]">
                <Share2 className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#F5F5F7]">Invite Friends · Earn +50 Credits</p>
                <p className="truncate text-xs text-[#9CA3AF]">
                  Share your link &amp; unlock bonus renders
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onShareLoopReel();
              }}
              className="shrink-0 min-h-[38px] rounded-xl border border-[#262934] bg-[#0D0E12] px-3.5 text-xs font-bold text-[#F5F5F7] cursor-pointer hover:border-[#E06D53]"
            >
              Share
            </button>
          </div>

          {/* 4. Upgrade Banner */}
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenPricing();
            }}
            className="mt-2 flex min-h-[54px] w-full items-center justify-between rounded-2xl border border-[#E06D53]/40 bg-gradient-to-r from-[#E06D53]/20 via-[#1C171B] to-[#171920] px-4 text-start transition hover:border-[#E06D53] cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <ImagePlus className="h-5 w-5 text-[#F28B74]" />
              <div>
                <p className="text-sm font-bold text-[#F5F5F7]">
                  {isSignedIn ? 'Unlock Unlimited Studio Power' : 'See Plans & Single Passes'}
                </p>
                <p className="text-xs text-[#9CA3AF]">
                  True AI Video · No End Card · 1080×1920 HD
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-[#F28B74]" />
          </button>
        </div>
      </div>
    </div>
  );
};

/** Small icon helper for tile rendering */
export const QuickTilePlayIcon: React.FC = () => (
  <Play className="h-3 w-3 fill-current" />
);
