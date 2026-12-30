import React, { useEffect, useState } from 'react';
import { Loader2, Mail, Sparkles, X } from 'lucide-react';
import {
  auth,
  friendlyAuthError,
  isOAuthPopupBlockedError,
  sendEmailPasswordReset,
  shouldUseRedirectForOAuth,
  signInOrCreateWithEmailPassword,
  signInWithApple,
  signInWithAppleRedirect,
  signInWithGoogle,
  signInWithGoogleRedirect,
} from '../firebase';
import { isMetaInAppBrowser } from '../data/authIdentity';
import { ENABLE_APPLE_SIGNIN } from '../data/featureFlags';
import { useAppLanguage } from '../data/i18n';

export function AppleLogo({ className = 'h-5 w-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
      <path d="M17.05 12.54c-.03-2.89 2.36-4.27 2.47-4.34-1.35-1.97-3.44-2.24-4.18-2.27-1.78-.18-3.47 1.05-4.37 1.05-.9 0-2.29-1.02-3.77-1-1.94.03-3.72 1.13-4.72 2.86-2.01 3.49-.51 8.66 1.45 11.5.96 1.39 2.1 2.94 3.6 2.88 1.45-.06 2-.93 3.74-.93s2.24.93 3.77.9c1.56-.02 2.55-1.41 3.5-2.8 1.1-1.61 1.55-3.17 1.58-3.25-.04-.02-3.02-1.16-3.07-4.6ZM14.16 4.06c.8-.97 1.34-2.31 1.19-3.65-1.15.05-2.55.77-3.38 1.74-.74.86-1.39 2.23-1.22 3.55 1.29.1 2.6-.65 3.41-1.64Z" />
    </svg>
  );
}

export const ContinueWithAppleButton: React.FC<{
  busy?: boolean;
  onClick: () => void | Promise<void>;
  label?: string;
  testId?: string;
  className?: string;
}> = ({
  busy = false,
  onClick,
  label = 'Continue with Apple',
  testId = 'continue-with-apple-btn',
  className = '',
}) => (
  <button
    type="button"
    data-testid={testId}
    disabled={busy}
    onClick={() => void onClick()}
    className={`flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-black px-4 py-3 text-center text-base font-semibold leading-tight text-white ring-1 ring-[#262934] transition hover:bg-neutral-900 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
  >
    {busy ? (
      <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
    ) : (
      <AppleLogo className="h-5 w-5 shrink-0" />
    )}
    <span>{label}</span>
  </button>
);

interface SignInModalProps {
  open: boolean;
  onClose: () => void;
  onSignedIn?: (provider: 'google' | 'apple' | 'email') => void;
  onError?: (message: string) => void;
  contextMode?: 'default' | 'free-pass' | 'try-free' | 'export-mp4';
}

/** Calm Warm Obsidian + Terracotta-Coral Sign-In / Free Pass Modal */
export const SignInModal: React.FC<SignInModalProps> = ({
  open,
  onClose,
  onSignedIn,
  onError,
  contextMode = 'default',
}) => {
  const { copy, ui, lang } = useAppLanguage();
  const isEs = lang === 'es';
  const sanitizeModalError = (raw: string) => {
    if (/missing or insufficient permissions|firebaseerror|permission[-_ ]?denied/i.test(raw)) {
      return contextMode === 'export-mp4'
        ? isEs
          ? 'Inicia sesión gratis con Google para generar y descargar tu MP4 1080×1920 — sin tarjeta.'
          : 'Sign in free with Google to generate & download your 1080×1920 MP4 — no card required'
        : isEs
          ? 'Inicia sesión gratis con Google para generar y guardar tu Reel de 60s — sin tarjeta.'
          : 'Sign in free with Google to generate & save your 60s Story Reel — no card required';
    }
    return raw;
  };
  const modalTitle =
    contextMode === 'export-mp4'
      ? isEs
        ? 'Genera y descarga tu MP4 1080×1920'
        : 'Generate & Download Your 1080×1920 MP4'
      : contextMode === 'try-free'
        ? isEs
          ? 'Guarda y Genera tu Reel de 60s'
          : 'Save & Generate Your 60s Reel'
        : contextMode === 'free-pass'
          ? copy.auth.freePassTitle
          : copy.auth.signInTitle;
  const modalSubtitle =
    contextMode === 'export-mp4'
      ? isEs
        ? 'Inicia sesión gratis con Google para generar y descargar tu MP4 1080×1920 — sin tarjeta.'
        : 'Sign in free with Google to generate & download your 1080×1920 MP4 — no card required'
      : contextMode === 'try-free'
        ? isEs
          ? 'Inicia sesión gratis con Google para generar y guardar tu Reel de 60s — sin tarjeta.'
          : 'Sign in free with Google to generate & save your 60s Story Reel — no card required'
        : contextMode === 'free-pass'
          ? copy.auth.freePassBody
          : copy.auth.signInSubtitle;
  const [busy, setBusy] = useState<'google' | 'apple' | 'email' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);
  const [emailMode, setEmailMode] = useState<'sign-in' | 'create-account'>('create-account');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const inMetaBrowser = isMetaInAppBrowser();

  useEffect(() => {
    if (!open) {
      setBusy(null);
      return;
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const run = async (provider: 'google' | 'apple') => {
    if (provider === 'apple' && !ENABLE_APPLE_SIGNIN) return;
    const label = provider === 'apple' ? 'Apple' : 'Google';
    setBusy(provider);
    setError(null);

    let settled = false;
    let focusTimer: number | null = null;
    const clearWatchers = () => {
      if (focusTimer) {
        window.clearTimeout(focusTimer);
        focusTimer = null;
      }
      window.clearTimeout(maxTimer);
      window.removeEventListener('focus', onWindowFocus);
    };
    const resetStuckSpinner = () => {
      if (settled || auth.currentUser) return;
      settled = true;
      clearWatchers();
      setBusy(null);
      setError(ui.signInClosedRetry);
    };
    const onWindowFocus = () => {
      if (settled) return;
      if (focusTimer) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(resetStuckSpinner, 8000);
    };
    const maxTimer = window.setTimeout(resetStuckSpinner, 35000);
    if (!shouldUseRedirectForOAuth()) {
      window.addEventListener('focus', onWindowFocus);
    }

    try {
      if (shouldUseRedirectForOAuth()) {
        clearWatchers();
        if (provider === 'apple') await signInWithAppleRedirect();
        else await signInWithGoogleRedirect();
        return;
      }
      if (provider === 'apple') await signInWithApple();
      else await signInWithGoogle();
      settled = true;
      clearWatchers();
      setError(null);
      onSignedIn?.(provider);
      onClose();
    } catch (err: any) {
      if (settled) return;
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
        settled = true;
        clearWatchers();
        setBusy(null);
        return;
      }
      if (isOAuthPopupBlockedError(err)) {
        try {
          clearWatchers();
          if (provider === 'apple') await signInWithAppleRedirect();
          else await signInWithGoogleRedirect();
          return;
        } catch (redirectErr: any) {
          settled = true;
          const message = sanitizeModalError(friendlyAuthError(redirectErr, label));
          setError(message);
          onError?.(message);
          return;
        }
      }
      settled = true;
      const message = sanitizeModalError(friendlyAuthError(err, label));
      setError(message);
      onError?.(message);
    } finally {
      clearWatchers();
      setBusy(null);
    }
  };

  const submitEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setResetNotice(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError(ui.unlockInvalidEmail);
      return;
    }
    if (password.length < 6) {
      setError(ui.unlockShortPassword);
      return;
    }
    setBusy('email');
    try {
      await signInOrCreateWithEmailPassword(trimmed, password, emailMode);
      onSignedIn?.('email');
      onClose();
    } catch (err: any) {
      const message = sanitizeModalError(friendlyAuthError(err, 'Email'));
      setError(message);
      onError?.(message);
    } finally {
      setBusy(null);
    }
  };

  const handlePasswordReset = async () => {
    setError(null);
    setResetNotice(null);
    const trimmed = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setError(ui.unlockResetHint);
      return;
    }
    setBusy('email');
    try {
      await sendEmailPasswordReset(trimmed);
      setResetNotice(ui.unlockResetSent);
    } catch (err: any) {
      setError(friendlyAuthError(err, 'Email'));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      onClick={onClose}
    >
      <div
        data-testid="sign-in-modal"
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up relative w-full max-w-md rounded-3xl border border-[#262934] bg-[#171920] p-6 shadow-2xl"
      >
        <button
          type="button"
          aria-label={copy.lumi.close}
          onClick={onClose}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="mb-3 inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#E06D53]/15 text-[#E06D53]">
          <Sparkles className="h-5 w-5" />
        </div>

        <h2 className="pr-10 text-[22px] font-bold text-[#F5F5F7]">
          {modalTitle}
        </h2>
        <p className="mt-1.5 text-base leading-relaxed text-[#9CA3AF]">
          {modalSubtitle}
        </p>

        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            data-testid="sign-in-google-btn"
            disabled={Boolean(busy)}
            onClick={() => void run('google')}
            className="flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 py-3 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy === 'google' ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-black text-[#0D0E12]"
              >
                G
              </span>
            )}
            <span>{copy.auth.continueGoogle}</span>
          </button>

          {ENABLE_APPLE_SIGNIN && (
            <ContinueWithAppleButton
              busy={busy === 'apple'}
              onClick={() => run('apple')}
              testId="sign-in-apple-btn"
            />
          )}
        </div>

        <p className="mt-3 text-center text-xs font-medium text-[#9CA3AF]">
          {copy.auth.unlockMicrocopy}
        </p>

        <div
          data-testid="sign-in-email-section"
          className="mt-4 border-t border-[#262934] pt-4"
        >
          <div className="mb-2.5 flex items-center gap-1.5 text-sm font-semibold text-[#F5F5F7]">
            <Mail className="h-4 w-4 text-[#E06D53]" />
            <span>{copy.auth.useEmail}</span>
          </div>
          {inMetaBrowser && (
            <p
              data-testid="sign-in-meta-browser-note"
              className="mb-2.5 rounded-xl border border-[#E06D53]/30 bg-[#E06D53]/10 px-3 py-2 text-xs font-medium leading-snug text-[#F5F5F7]"
            >
              Using Facebook or Instagram browser? Email sign-in works best here.
            </p>
          )}
          <form onSubmit={(event) => void submitEmail(event)} className="space-y-2.5">
            <div
              className="grid grid-cols-2 gap-1 rounded-2xl border border-[#262934] bg-[#0D0E12] p-1"
              role="group"
              aria-label="Email account mode"
            >
              <button
                type="button"
                aria-pressed={emailMode === 'create-account'}
                onClick={() => setEmailMode('create-account')}
                className={`min-h-[40px] rounded-xl px-2 text-sm font-semibold cursor-pointer transition ${
                  emailMode === 'create-account'
                    ? 'bg-[#E06D53] text-[#F5F5F7]'
                    : 'text-[#9CA3AF] hover:text-[#F5F5F7]'
                }`}
              >
                {copy.auth.createAccount}
              </button>
              <button
                type="button"
                aria-pressed={emailMode === 'sign-in'}
                onClick={() => setEmailMode('sign-in')}
                className={`min-h-[40px] rounded-xl px-2 text-sm font-semibold cursor-pointer transition ${
                  emailMode === 'sign-in'
                    ? 'bg-[#E06D53] text-[#F5F5F7]'
                    : 'text-[#9CA3AF] hover:text-[#F5F5F7]'
                }`}
              >
                {copy.auth.signIn}
              </button>
            </div>
            <label className="block text-start">
              <span className="sr-only">{ui.unlockEmailPlaceholder}</span>
              <input
                type="email"
                data-testid="sign-in-email-input"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={ui.unlockEmailPlaceholder}
                className="min-h-[46px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-2.5 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
            </label>
            <label className="block text-start">
              <span className="sr-only">{ui.unlockPasswordPlaceholder}</span>
              <input
                type="password"
                data-testid="sign-in-password-input"
                autoComplete={emailMode === 'create-account' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={ui.unlockPasswordPlaceholder}
                className="min-h-[46px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-2.5 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
            </label>
            <button
              type="submit"
              data-testid="sign-in-email-submit-btn"
              disabled={Boolean(busy)}
              className="min-h-[48px] w-full cursor-pointer rounded-2xl border border-[#262934] bg-[#1E212B] px-4 py-2.5 text-base font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy === 'email'
                ? ui.unlockBusyLabel
                : emailMode === 'create-account'
                  ? copy.auth.createAccount
                  : copy.auth.signIn}
            </button>
            {emailMode === 'sign-in' && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void handlePasswordReset()}
                className="w-full cursor-pointer py-1 text-sm font-medium text-[#9CA3AF] underline underline-offset-4 hover:text-[#F5F5F7] disabled:opacity-60"
              >
                {ui.unlockForgotPassword}
              </button>
            )}
          </form>
        </div>

        {resetNotice && (
          <p
            role="status"
            className="mt-3 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F5F5F7]"
          >
            {resetNotice}
          </p>
        )}

        {error && (
          <p
            role="alert"
            className="mt-3 rounded-2xl border border-[#E06D53]/40 bg-[#E06D53]/10 px-3.5 py-2.5 text-sm font-medium text-[#F5F5F7]"
          >
            {error}
          </p>
        )}
      </div>
    </div>
  );
};
