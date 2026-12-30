import React, { useEffect, useState } from 'react';
import {
  CalendarCheck2,
  CheckCircle2,
  Copy,
  Crown,
  Flame,
  Gift,
  Share2,
  Smartphone,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  claimStoredReferral,
  fetchReferralStatus,
  type ReferralStatus,
} from '../data/growthClient';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { copyTextToClipboard } from '../utils/clipboard';
import { logActivityEvent } from '../data/activityTracker';

interface RewardCenterModalProps {
  open: boolean;
  onClose: () => void;
  authUser: User | null;
  freeTrialUsed: boolean;
  onStartFreeVideo: () => void;
  onOpenSignIn: () => void;
  onOpenPricing: () => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}

interface DailyCheckInState {
  lastClaimDate: string | null;
  streak: number;
  totalCheckins: number;
}

const SAFE_REF_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const DAILY_CHECKIN_KEY = 'loopreel_daily_checkin_v1';
const DAILY_SHARE_KEY = 'loopreel_daily_share_date_v1';

function getLocalDateKey(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return getLocalDateKey(d);
}

function loadDailyCheckIn(): DailyCheckInState {
  if (typeof window === 'undefined') {
    return { lastClaimDate: null, streak: 0, totalCheckins: 0 };
  }
  try {
    const raw = window.localStorage.getItem(DAILY_CHECKIN_KEY);
    if (!raw) return { lastClaimDate: null, streak: 0, totalCheckins: 0 };
    const parsed = JSON.parse(raw) as Partial<DailyCheckInState>;
    return {
      lastClaimDate: typeof parsed.lastClaimDate === 'string' ? parsed.lastClaimDate : null,
      streak: typeof parsed.streak === 'number' && parsed.streak >= 0 ? parsed.streak : 0,
      totalCheckins:
        typeof parsed.totalCheckins === 'number' && parsed.totalCheckins >= 0
          ? parsed.totalCheckins
          : 0,
    };
  } catch {
    return { lastClaimDate: null, streak: 0, totalCheckins: 0 };
  }
}

export const RewardCenterModal: React.FC<RewardCenterModalProps> = ({
  open,
  onClose,
  authUser,
  freeTrialUsed,
  onStartFreeVideo,
  onOpenSignIn,
  onOpenPricing,
  onToast,
}) => {
  const { isInstallable, isInstalled, isInIframe, install } = usePWAInstall();
  const [referral, setReferral] = useState<ReferralStatus | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [checkIn, setCheckIn] = useState<DailyCheckInState>(() => loadDailyCheckIn());
  const [sharedToday, setSharedToday] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem(DAILY_SHARE_KEY) === getLocalDateKey();
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!open) return;
    setCheckIn(loadDailyCheckIn());
    try {
      setSharedToday(window.localStorage.getItem(DAILY_SHARE_KEY) === getLocalDateKey());
    } catch {
      // ignore
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open || !authUser) {
      setReferral(null);
      return;
    }
    let active = true;
    void fetchReferralStatus(authUser).then((status) => {
      if (active) setReferral(status);
    });
    return () => {
      active = false;
    };
  }, [open, authUser]);

  if (!open) return null;

  const todayKey = getLocalDateKey();
  const yesterdayKey = getYesterdayDateKey();
  const checkedInToday = checkIn.lastClaimDate === todayKey;
  const activeStreak =
    checkIn.lastClaimDate === todayKey || checkIn.lastClaimDate === yesterdayKey
      ? checkIn.streak
      : 0;

  const isIos =
    typeof navigator !== 'undefined' &&
    /iphone|ipad|ipod/i.test(navigator.userAgent || '');

  const handleDailyCheckIn = () => {
    if (checkedInToday) {
      onToast(`Day ${Math.max(1, activeStreak)} check-in already claimed today!`, 'info');
      return;
    }
    const nextStreak = checkIn.lastClaimDate === yesterdayKey ? checkIn.streak + 1 : 1;
    const updated: DailyCheckInState = {
      lastClaimDate: todayKey,
      streak: nextStreak,
      totalCheckins: checkIn.totalCheckins + 1,
    };
    setCheckIn(updated);
    try {
      window.localStorage.setItem(DAILY_CHECKIN_KEY, JSON.stringify(updated));
    } catch {
      // ignore storage failure
    }
    onToast(
      `Day ${nextStreak} check-in complete! Keep your streak alive tomorrow.`,
      'success'
    );
  };

  const handleCopyReferral = async () => {
    if (!authUser) {
      onClose();
      onOpenSignIn();
      return;
    }
    const link =
      referral?.referralLink ||
      `https://tryloopreel.com/?ref=${encodeURIComponent(authUser.uid)}`;
    const ok = await copyTextToClipboard(link);
    onToast(
      ok
        ? 'Invite link copied! Earn +50 credits when your friend completes their free video.'
        : 'Could not copy link — please try again.',
      ok ? 'success' : 'error'
    );
  };

  const handleShareApp = async () => {
    const shareUrl = authUser
      ? referral?.referralLink ||
        `https://tryloopreel.com/?ref=${encodeURIComponent(authUser.uid)}`
      : 'https://tryloopreel.com';
    const shareText =
      'Make viral photo pranks & 60-second vertical story videos with voiceover & captions — your 1st video is free.';

    const markShared = () => {
      setSharedToday(true);
      try {
        window.localStorage.setItem(DAILY_SHARE_KEY, todayKey);
      } catch {
        // ignore
      }
    };

    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({
          title: 'LoopReel Studio',
          text: shareText,
          url: shareUrl,
        });
        markShared();
        onToast('Thanks for sharing LoopReel today!', 'success');
        return;
      }
    } catch {
      // User dismissed share sheet or browser blocked it — fall through to copy
    }
    const ok = await copyTextToClipboard(`${shareText} ${shareUrl}`);
    if (ok) markShared();
    onToast(ok ? 'Share link copied!' : 'Copy failed.', ok ? 'success' : 'error');
  };

  const handleInstallApp = async () => {
    void logActivityEvent(isIos ? 'install_click_ios' : 'install_click_android');
    if (isInstalled) {
      onToast('LoopReel is already installed on your device!', 'info');
      return;
    }
    if (isInstallable && !isInIframe) {
      const accepted = await install();
      if (accepted) {
        void logActivityEvent('app_installed');
        onToast('LoopReel installed on your home screen!', 'success');
      }
      return;
    }
    if (isIos) {
      setShowIosGuide((v) => !v);
      return;
    }
    const targetUrl = isInIframe
      ? 'https://tryloopreel.com/?install=android'
      : 'https://tryloopreel.com';
    onToast(
      isInIframe
        ? 'Open tryloopreel.com in Chrome/Safari to install to your home screen.'
        : 'Tap your browser menu (⋮) → "Install app" or "Add to Home Screen".',
      'info'
    );
    if (isInIframe) {
      await copyTextToClipboard(targetUrl);
    }
  };

  const handleApplyReferralCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = codeInput.trim();
    if (!cleaned || !SAFE_REF_PATTERN.test(cleaned)) {
      onToast('Enter a valid invite code (letters, numbers, dashes).', 'error');
      return;
    }
    setCodeBusy(true);
    try {
      window.localStorage.setItem('loopreel_ref_uid', cleaned);
      if (authUser) {
        await claimStoredReferral(authUser);
        const refreshed = await fetchReferralStatus(authUser);
        if (refreshed) setReferral(refreshed);
        onToast('Invite code submitted!', 'success');
      } else {
        onToast('Code saved — sign in with Google to apply it.', 'info');
      }
      setCodeInput('');
    } catch {
      onToast('Could not save invite code.', 'error');
    } finally {
      setCodeBusy(false);
    }
  };

  return (
    <div
      data-testid="reward-center-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Rewards & Free Video"
      onClick={onClose}
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#171920] shadow-2xl sm:rounded-[28px]"
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#262934] sm:hidden" />

        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#262934] px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E06D53]/18 text-[#F28B74]">
              <Gift className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-lg font-bold text-[#F5F5F7] leading-tight">
                Reward Center
              </h2>
              <p className="text-xs text-[#9CA3AF]">
                {referral && referral.earnedCredits > 0
                  ? `${referral.earnedCredits} referral credits earned · ${activeStreak > 0 ? `Day ${activeStreak} streak` : 'Real perks'}`
                  : activeStreak > 0
                    ? `Day ${activeStreak} creator streak · Real perks`
                    : 'Daily streaks & real credit rewards'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close rewards"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Daily + One-Time Sections */}
        <div className="overflow-y-auto px-5 py-4 space-y-5 pb-[max(1.75rem,env(safe-area-inset-bottom))]">
          {/* SECTION 1: DAILY REWARDS */}
          <div className="space-y-2.5" data-testid="reward-section-daily">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
                Daily Rewards
              </h3>
              {activeStreak > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F28B74]">
                  <Flame className="h-3.5 w-3.5" />
                  <span>Day {activeStreak} Streak</span>
                </span>
              )}
            </div>

            {/* Daily Check-In */}
            <div className="flex items-center gap-3 rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E06D53]/16 text-[#F28B74]">
                <CalendarCheck2 className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F5F5F7]">
                  Daily Check-In
                </div>
                <div className="text-xs text-[#9CA3AF]">
                  {checkedInToday
                    ? `Checked in today · Day ${Math.max(1, activeStreak)} streak active`
                    : 'Tap daily to build your creator streak'}
                </div>
              </div>
              <button
                type="button"
                data-testid="reward-daily-checkin-btn"
                onClick={handleDailyCheckIn}
                className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  checkedInToday
                    ? 'border border-[#E06D53]/35 bg-[#E06D53]/12 text-[#F28B74]'
                    : 'bg-[#F5F5F7] text-[#0D0E12] hover:bg-white active:scale-95'
                }`}
              >
                {checkedInToday ? 'Claimed' : 'Check In'}
              </button>
            </div>

            {/* Daily Share */}
            <div className="flex items-center gap-3 rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1E212B] text-[#F28B74]">
                <Share2 className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F5F5F7]">
                  Share a Prank or Story
                </div>
                <div className="text-xs text-[#9CA3AF]">
                  {sharedToday
                    ? 'Shared today — send anytime to earn invite credits'
                    : 'Send LoopReel to friends or family group chats'}
                </div>
              </div>
              <button
                type="button"
                data-testid="reward-share-btn"
                onClick={() => void handleShareApp()}
                className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  sharedToday
                    ? 'border border-[#E06D53]/35 bg-[#E06D53]/12 text-[#F28B74]'
                    : 'border border-[#262934] bg-[#171920] text-[#F5F5F7] hover:border-[#E06D53]/50'
                }`}
              >
                {sharedToday ? 'Shared' : 'Share'}
              </button>
            </div>
          </div>

          {/* SECTION 2: ONE-TIME REWARDS */}
          <div className="space-y-2.5" data-testid="reward-section-onetime">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#9CA3AF]">
              One-Time Rewards
            </h3>

            {/* 1. Complete 1st Free 60s Story Reel */}
            <div className="flex items-center gap-3 rounded-2xl border border-[#E06D53]/40 bg-[#0D0E12] p-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#E86B4E] to-[#D97757] text-[#F5F5F7]">
                <Sparkles className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F5F5F7]">
                  Complete 1st Free 60s Story
                </div>
                <div className="text-xs text-[#9CA3AF]">
                  {freeTrialUsed
                    ? 'Completed — upgrade anytime for more credits'
                    : '$0.00 · Voiceover + captions · No card'}
                </div>
              </div>
              <button
                type="button"
                data-testid="reward-free-video-btn"
                onClick={() => {
                  onClose();
                  if (freeTrialUsed) {
                    onOpenPricing();
                  } else {
                    onStartFreeVideo();
                  }
                }}
                className={`min-h-[40px] shrink-0 rounded-xl px-3.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                  freeTrialUsed
                    ? 'border border-[#262934] bg-[#171920] text-[#F5F5F7] hover:border-[#E06D53]/50'
                    : 'bg-[#F5F5F7] text-[#0D0E12] hover:bg-white'
                }`}
              >
                {freeTrialUsed ? 'Plans' : 'Start'}
              </button>
            </div>

            {/* 2. Invite Friends (+50 real server credits) */}
            <div className="flex items-center gap-3 rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1E212B] text-[#F28B74]">
                <Users className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#F5F5F7]">
                  Invite Friends (+50 Credits)
                </div>
                <div className="text-xs text-[#9CA3AF]">
                  +50 real credits per friend who finishes their free video
                </div>
              </div>
              <button
                type="button"
                data-testid="reward-invite-btn"
                onClick={() => void handleCopyReferral()}
                className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl border border-[#E06D53]/45 bg-[#E06D53]/14 px-3 text-xs font-bold text-[#F5F5F7] transition hover:bg-[#E06D53]/25 cursor-pointer whitespace-nowrap"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>{authUser ? 'Copy' : 'Sign In'}</span>
              </button>
            </div>

            {/* 3. Install to Home Screen (real PWA) */}
            <div className="rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5 space-y-2.5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#1E212B] text-[#F28B74]">
                  <Smartphone className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-[#F5F5F7]">
                    Install LoopReel App
                  </div>
                  <div className="text-xs text-[#9CA3AF]">
                    {isInstalled
                      ? 'Installed on this device'
                      : '1-tap home screen icon for faster exports'}
                  </div>
                </div>
                {isInstalled ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F28B74]">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>Done</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid="reward-install-btn"
                    onClick={() => void handleInstallApp()}
                    className="min-h-[40px] shrink-0 rounded-xl bg-[#F5F5F7] px-3.5 text-xs font-bold text-[#0D0E12] transition hover:bg-white cursor-pointer whitespace-nowrap"
                  >
                    Install
                  </button>
                )}
              </div>
              {showIosGuide && (
                <p className="rounded-xl border border-[#262934] bg-[#171920] px-3 py-2 text-xs leading-relaxed text-[#D1D5DB]">
                  On iPhone/iPad: tap Safari’s <strong>Share</strong> icon, then choose{' '}
                  <strong>Add to Home Screen</strong>.
                </p>
              )}
            </div>

            {/* 4. Friend Invite Code Input */}
            <form
              onSubmit={handleApplyReferralCode}
              className="rounded-2xl border border-[#262934] bg-[#0D0E12] p-3.5 space-y-2"
            >
              <label
                htmlFor="reward-invite-code"
                className="block text-xs font-semibold text-[#9CA3AF]"
              >
                Have a friend’s invite code?
              </label>
              <div className="flex gap-2">
                <input
                  id="reward-invite-code"
                  type="text"
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="Paste invite code"
                  className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-[#262934] bg-[#171920] px-3 text-sm text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
                />
                <button
                  type="submit"
                  disabled={codeBusy}
                  className="min-h-[44px] shrink-0 rounded-xl border border-[#E06D53]/45 bg-[#E06D53]/14 px-4 text-xs font-bold text-[#F5F5F7] transition hover:bg-[#E06D53]/25 disabled:opacity-60 cursor-pointer"
                >
                  Apply
                </button>
              </div>
            </form>
          </div>

          {/* Upgrade Shortcut */}
          <button
            type="button"
            data-testid="reward-upgrade-btn"
            onClick={() => {
              onClose();
              onOpenPricing();
            }}
            className="flex min-h-[54px] w-full items-center justify-between gap-3 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-4 text-start text-[#F5F5F7] shadow-lg shadow-[#E06D53]/25 transition hover:brightness-105 cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <Crown className="h-5 w-5 shrink-0" />
              <div>
                <div className="text-sm font-bold leading-tight">
                  Upgrade for Monthly Credits
                </div>
                <div className="text-[11px] text-[#F5F5F7]/85">
                  No watermark · Photo Pranks &amp; 60s Stories · Priority HD
                </div>
              </div>
            </div>
            <span className="text-xs font-bold whitespace-nowrap">View Plans</span>
          </button>
        </div>
      </div>
    </div>
  );
};
