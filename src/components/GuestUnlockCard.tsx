import React, { useState } from 'react';
import { ChevronDown, Loader2, Lock, Mail } from 'lucide-react';
import { ContinueWithAppleButton } from './SignInModal';
import { ENABLE_APPLE_SIGNIN } from '../data/featureFlags';
import { isMetaInAppBrowser } from '../data/authIdentity';
import { useAppLanguage } from '../data/i18n';

export type GuestUnlockAuthMethod = 'google' | 'apple' | 'email';

export interface GuestUnlockEmailCredentials {
  email: string;
  password: string;
  mode: 'sign-in' | 'create-account';
}

interface GuestUnlockCardProps {
  title: string;
  sceneCount: number;
  durationSec?: number;
  busy?: boolean;
  error?: string | null;
  onGoogle: () => void | Promise<void>;
  onApple?: () => void | Promise<void>;
  onEmail: (credentials: GuestUnlockEmailCredentials) => void | Promise<void>;
  onPasswordReset?: (email: string) => void | Promise<void>;
  className?: string;
}

export const GUEST_UNLOCK_MICROCOPY =
  '✓ 1 Free Story Reel  •  ✓ No Credit Card Required  •  ✓ Images + Voice + Captions';

export const GuestUnlockCard: React.FC<GuestUnlockCardProps> = ({
  title,
  sceneCount,
  durationSec,
  busy = false,
  error,
  onGoogle,
  onApple,
  onEmail,
  onPasswordReset,
  className = '',
}) => {
  const { copy, ui, lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [emailOpen, setEmailOpen] = useState(true);
  const inMetaBrowser = isMetaInAppBrowser();
  const [emailMode, setEmailMode] = useState<'sign-in' | 'create-account'>('create-account');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [resetNotice, setResetNotice] = useState<string | null>(null);

  const submitEmail = async (event: React.FormEvent) => {
    event.preventDefault();
    setLocalError(null);
    setResetNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError(ui.unlockInvalidEmail);
      return;
    }
    if (password.length < 6) {
      setLocalError(ui.unlockShortPassword);
      return;
    }
    await onEmail({ email: email.trim(), password, mode: emailMode });
  };

  const handlePasswordReset = async () => {
    setLocalError(null);
    setResetNotice(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setLocalError(ui.unlockResetHint);
      return;
    }
    if (!onPasswordReset) return;
    await onPasswordReset(email.trim());
    setResetNotice(ui.unlockResetSent);
  };

  return (
    <div
      data-testid="guest-unlock-card"
      className={`rounded-3xl border border-[#262934] bg-[#171920] p-5 shadow-2xl ${className}`}
    >
      <div className="space-y-1.5 text-start pr-8">
        <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#E06D53]">
          <Lock className="h-3.5 w-3.5" />
          <span>{copy.auth.unlockTitle}</span>
        </div>
        <h3 className="text-[19px] font-bold leading-snug text-[#F5F5F7]">
          {ui.unlockHeadline}
        </h3>
        <p className="text-xs leading-relaxed text-[#D1D5DB]">
          {ui.unlockDesc}
        </p>
        <p className="text-xs font-medium text-[#9CA3AF]">
          {title} · {sceneCount}{' '}
          {isEs
            ? `escena${sceneCount === 1 ? '' : 's'}`
            : `scene${sceneCount === 1 ? '' : 's'}`}
          {durationSec ? ` · ${Math.round(durationSec)}s` : ''}
        </p>
      </div>

      <button
        type="button"
        data-testid="guest-unlock-google-btn"
        disabled={busy}
        onClick={() => void onGoogle()}
        className="mt-4 flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 py-3 text-center text-base font-semibold leading-tight text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {busy ? (
          <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-black text-[#0D0E12]"
          >
            G
          </span>
        )}
        <span>{copy.auth.unlockCta}</span>
      </button>

      {ENABLE_APPLE_SIGNIN && onApple && (
        <ContinueWithAppleButton
          busy={busy}
          onClick={onApple}
          label="Continue with Apple"
          testId="guest-unlock-apple-btn"
          className="mt-2.5"
        />
      )}

      <p className="mt-3 text-center text-xs font-medium leading-relaxed text-[#9CA3AF]">
        {copy.auth.unlockMicrocopy}
      </p>

      {(error || localError) && (
        <p
          role="alert"
          data-testid="guest-unlock-error"
          className="mt-3 rounded-2xl border border-[#E06D53]/40 bg-[#E06D53]/12 px-3.5 py-2.5 text-sm font-medium text-[#F5F5F7]"
        >
          {error || localError}
        </p>
      )}
      {resetNotice && (
        <p
          role="status"
          className="mt-3 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3.5 py-2.5 text-sm text-[#F5F5F7]"
        >
          {resetNotice}
        </p>
      )}

      <div className="mt-4 border-t border-[#262934] pt-3">
        {inMetaBrowser && (
          <p
            data-testid="guest-unlock-meta-browser-note"
            className="mb-2 rounded-xl border border-[#E06D53]/30 bg-[#E06D53]/10 px-3 py-2 text-xs font-medium leading-snug text-[#F5F5F7]"
          >
            {isEs
              ? '¿Usas el navegador de Facebook o Instagram? Entrar con correo funciona mejor aquí.'
              : 'Using Facebook or Instagram browser? Email sign-in works best here.'}
          </p>
        )}
        <button
          type="button"
          data-testid="guest-unlock-email-toggle"
          aria-expanded={emailOpen}
          disabled={busy}
          onClick={() => setEmailOpen((open) => !open)}
          className="flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 py-1.5 text-sm font-medium text-[#D1D5DB] transition hover:bg-[#0D0E12] hover:text-[#F5F5F7] disabled:opacity-60"
        >
          <Mail className="h-4 w-4 text-[#E06D53]" />
          <span>{copy.auth.useEmail}</span>
          <ChevronDown
            className={`h-4 w-4 transition-transform ${emailOpen ? 'rotate-180' : ''}`}
          />
        </button>

        {emailOpen && (
          <form onSubmit={(event) => void submitEmail(event)} className="mt-2.5 space-y-2.5">
            <div
              className="grid grid-cols-2 gap-1 rounded-2xl border border-[#262934] bg-[#0D0E12] p-1"
              role="group"
              aria-label="Email account mode"
            >
              <button
                type="button"
                aria-pressed={emailMode === 'create-account'}
                onClick={() => setEmailMode('create-account')}
                className={`min-h-[42px] rounded-xl px-2 text-sm font-semibold cursor-pointer transition ${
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
                className={`min-h-[42px] rounded-xl px-2 text-sm font-semibold cursor-pointer transition ${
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
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder={ui.unlockEmailPlaceholder}
                className="min-h-[48px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-2.5 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
            </label>
            <label className="block text-start">
              <span className="sr-only">{ui.unlockPasswordPlaceholder}</span>
              <input
                type="password"
                autoComplete={emailMode === 'create-account' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder={ui.unlockPasswordPlaceholder}
                className="min-h-[48px] w-full rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-2.5 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 focus:border-[#E06D53]"
              />
            </label>
            <button
              type="submit"
              data-testid="guest-unlock-email-btn"
              disabled={busy}
              className="min-h-[48px] w-full cursor-pointer rounded-2xl border border-[#262934] bg-[#1E212B] px-4 py-2.5 text-base font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy
                ? ui.unlockBusyLabel
                : emailMode === 'create-account'
                  ? copy.auth.createAccount
                  : copy.auth.signIn}
            </button>
            {emailMode === 'sign-in' && onPasswordReset && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void handlePasswordReset()}
                className="w-full cursor-pointer py-1 text-sm font-medium text-[#9CA3AF] underline underline-offset-4 hover:text-[#F5F5F7] disabled:opacity-60"
              >
                {ui.unlockForgotPassword}
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
};
