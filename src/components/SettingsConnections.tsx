import React, { useState } from 'react';
import { UserSettings } from '../types/renderManifest';
import {
  DEFAULT_VISUAL_STYLE_PRESET,
  getVisualStyleSuffix,
  VISUAL_STYLE_PRESETS,
} from '../data/visualStylePresets';
import { copyTextToClipboard } from '../utils/clipboard';
import { DEFAULT_STRIPE_LINKS } from '../data/settingsStorage';
import { NON_REFUNDABLE_POLICY_LINE } from './PreviewShell';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Save,
  ShieldCheck,
  Webhook,
  Copy,
  ExternalLink,
  Sparkles,
  CreditCard,
  Link2,
  HelpCircle,
  ArrowRight,
  Check,
  Download,
  QrCode,
  Settings as SettingsIcon,
  Languages,
} from 'lucide-react';
import { APP_LANGUAGES, useAppLanguage } from '../data/i18n';
import { getOptionalAuthHeaders } from '../data/aiUsageTracker';

interface SettingsConnectionsProps {
  settings: UserSettings;
  onSave: (updated: UserSettings) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  mode?: 'settings' | 'connections' | 'all';
}

export const SettingsConnections: React.FC<SettingsConnectionsProps> = ({
  settings,
  onSave,
  onShowToast,
  mode = 'all',
}) => {
  const { lang, changeLanguage } = useAppLanguage();
  const isEs = lang === 'es';
  const showConnections = mode === 'connections' || mode === 'all';
  const showSettings = mode === 'settings' || mode === 'all';
  const [draft, setDraft] = useState<UserSettings>({
    ...settings,
    defaultVisualStylePreset: settings.defaultVisualStylePreset || DEFAULT_VISUAL_STYLE_PRESET,
    youtubeMinSpacingHours: settings.youtubeMinSpacingHours ?? 8,
    youtubeMaxPerDay: settings.youtubeMaxPerDay ?? 2,
    stripeCheckoutUrl: settings.stripeCheckoutUrl || DEFAULT_STRIPE_LINKS.creator_daily,
    stripeStarterUrl: settings.stripeStarterUrl || DEFAULT_STRIPE_LINKS.starter,
    stripeCreatorDailyUrl: settings.stripeCreatorDailyUrl || DEFAULT_STRIPE_LINKS.creator_daily,
    stripeAgencyProUrl: settings.stripeAgencyProUrl || DEFAULT_STRIPE_LINKS.agency_pro,
    stripeSingleAiVideoUrl: settings.stripeSingleAiVideoUrl || DEFAULT_STRIPE_LINKS.single_ai_video,
    stripePlanName:
      !settings.stripePlanName || /vip\s+storyteller\s+club/i.test(settings.stripePlanName)
        ? 'LoopReel Pro'
        : settings.stripePlanName,
    publicAppUrl: settings.publicAppUrl || 'https://tryloopreel.com',
    bioDestinationType: settings.bioDestinationType || 'app-landing',
    linkInBioDisplayMode: settings.linkInBioDisplayMode || 'profile-button',
  });
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    detail?: string;
  } | null>(null);

  const [copiedPlatform, setCopiedPlatform] = useState<string | null>(null);
  const [copiedUrlType, setCopiedUrlType] = useState<string | null>(null);
  const [showStripeGuide, setShowStripeGuide] = useState(false);
  const [showWebhookGuide, setShowWebhookGuide] = useState(false);
  const [tiktokUnder1k, setTiktokUnder1k] = useState(true);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...draft,
      defaultVisualStylePreset: draft.defaultVisualStylePreset || DEFAULT_VISUAL_STYLE_PRESET,
      youtubeMinSpacingHours: Math.max(1, Math.min(48, Number(draft.youtubeMinSpacingHours) || 8)),
      youtubeMaxPerDay: Math.max(1, Math.min(10, Number(draft.youtubeMaxPerDay) || 2)),
      stripeCheckoutUrl: draft.stripeCheckoutUrl?.trim() || DEFAULT_STRIPE_LINKS.creator_daily,
      stripeStarterUrl: draft.stripeStarterUrl?.trim() || DEFAULT_STRIPE_LINKS.starter,
      stripeCreatorDailyUrl:
        draft.stripeCreatorDailyUrl?.trim() || DEFAULT_STRIPE_LINKS.creator_daily,
      stripeAgencyProUrl: draft.stripeAgencyProUrl?.trim() || DEFAULT_STRIPE_LINKS.agency_pro,
      stripeSingleAiVideoUrl:
        draft.stripeSingleAiVideoUrl?.trim() || DEFAULT_STRIPE_LINKS.single_ai_video,
      stripePlanName:
        !draft.stripePlanName?.trim() || /vip\s+storyteller\s+club/i.test(draft.stripePlanName)
          ? 'LoopReel Pro'
          : draft.stripePlanName.trim(),
      publicAppUrl: draft.publicAppUrl?.trim() || 'https://tryloopreel.com',
      bioDestinationType: draft.bioDestinationType || 'app-landing',
      linkInBioDisplayMode: draft.linkInBioDisplayMode || 'profile-button',
    });
    onShowToast?.(
      mode === 'connections'
        ? isEs
          ? 'Ajustes de conexiones guardados.'
          : 'Saved connection & auto-post settings.'
        : isEs
          ? 'Configuración del estudio guardada.'
          : 'Saved studio settings.',
      'success'
    );
  };

  // Honest webhook test — never fakes 200 OK if server returns error or target rejects request
  const handleTestWebhook = async () => {
    if (!draft.webhookUrl?.trim()) {
      setTestResult({ ok: false, message: 'Enter a public https:// webhook URL first.' });
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/webhook/test', {
        method: 'POST',
        headers,
        body: JSON.stringify({ webhookUrl: draft.webhookUrl.trim() }),
      });

      const data = await res.json().catch(() => null);
      if (!data) {
        throw new Error(`Unexpected server response (HTTP ${res.status})`);
      }

      if (res.ok && data.success) {
        setTestResult({
          ok: true,
          message: data.message || `Webhook reached (HTTP ${data.statusCode})`,
          detail: data.responseExcerpt,
        });
        onShowToast?.('Webhook connection verified!', 'success');
      } else {
        const errMsg = data.message || data.error || `Webhook failed (HTTP ${res.status})`;
        setTestResult({
          ok: false,
          message: errMsg,
          detail: data.responseExcerpt,
        });
        onShowToast?.(errMsg, 'error');
      }
    } catch (err: any) {
      const msg = err?.message || 'Network error while testing webhook.';
      setTestResult({ ok: false, message: msg });
      onShowToast?.(msg, 'error');
    } finally {
      setTesting(false);
    }
  };

  const handleCopyBio = async (text: string, platformName: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopiedPlatform(platformName);
      onShowToast?.(`Copied ${platformName} bio to clipboard!`, 'success');
      setTimeout(() => setCopiedPlatform(null), 2500);
    } else {
      onShowToast?.('Select the bio text above to copy manually.', 'info');
    }
  };

  const handleCopyUrl = async (url: string, label: string) => {
    if (!url) {
      onShowToast?.(`Please set a valid ${label} first.`, 'info');
      return;
    }
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedUrlType(label);
      onShowToast?.(`Copied ${label} to clipboard! Paste into your profile Website / Links setting.`, 'success');
      setTimeout(() => setCopiedUrlType(null), 2500);
    } else {
      onShowToast?.('Select the URL field above to copy manually.', 'info');
    }
  };

  const rawStripeUrl = draft.stripeCheckoutUrl?.trim() || DEFAULT_STRIPE_LINKS.creator_daily;
  const rawAppUrl = draft.publicAppUrl?.trim() || 'https://tryloopreel.com';
  const cleanAppDisplayUrl = rawAppUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
  const destinationType = draft.bioDestinationType || 'app-landing';
  const displayMode = draft.linkInBioDisplayMode || 'profile-button';

  const activeDestinationUrl = destinationType === 'app-landing' ? rawAppUrl : rawStripeUrl;

  // Dynamic Bios based on destination choice (TikTok <= 160 chars, IG <= 150 chars)
  let TIKTOK_BIO = '';
  let INSTAGRAM_BIO = '';
  let YOUTUBE_BIO = '';

  if (destinationType === 'app-landing') {
    TIKTOK_BIO = tiktokUnder1k
      ? `🎬 Daily untold true stories & lessons\n✨ Powered by LoopReel AI\n🚀 Tap Instagram icon below or visit:\n👇 ${cleanAppDisplayUrl}`
      : `🎬 Daily untold true stories & lessons\n✨ Powered by LoopReel AI\n🚀 Create your own viral videos with LoopReel Pro:\n👇 ${cleanAppDisplayUrl}`;
    INSTAGRAM_BIO = `🎬 Daily untold true stories & life lessons\n✨ Powered by LoopReel AI\n🚀 Create your own viral Shorts & Reels\n👇 Try it free: ${cleanAppDisplayUrl}`;
    YOUTUBE_BIO = `Welcome to @the1storyteller4you — home of gripping untold stories, cautionary life lessons, and cinematic 60-second vertical films posted daily.\n\n✨ Every Short is crafted with LoopReel Studio — our AI vertical video engine.\n🚀 Want to create your own automated Shorts, Reels & TikToks?\n👇 Launch LoopReel Studio here: ${rawAppUrl}\n\n🔔 Subscribe so you never miss the next story!`;
  } else {
    // Direct Stripe checkout mode
    if (displayMode === 'profile-button') {
      TIKTOK_BIO = tiktokUnder1k
        ? `🎬 Daily untold true stories & lessons\n✨ Powered by LoopReel AI\n🚀 Tap Instagram icon below for LoopReel Pro!`
        : `🎬 Daily untold true stories & lessons\n✨ Powered by LoopReel AI\n🚀 Tap below to start LoopReel Pro!`;
      INSTAGRAM_BIO = `🎬 Daily untold true stories & life lessons\n✨ Powered by LoopReel AI\n🚀 Create your own viral Shorts & Reels\n👇 Tap link in bio for LoopReel Pro!`;
    } else {
      const cleanShortUrl = rawStripeUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
      TIKTOK_BIO = tiktokUnder1k
        ? `🎬 Daily untold true stories & lessons\n✨ Get LoopReel Pro via Instagram button or visit:\n👇 ${cleanShortUrl}`
        : `🎬 Daily untold true stories & lessons\n✨ Powered by LoopReel AI\n🚀 Start LoopReel Pro:\n👇 ${cleanShortUrl}`;
      INSTAGRAM_BIO = `🎬 Daily untold true stories & life lessons\n✨ Powered by LoopReel AI\n👇 Start LoopReel Pro:\n${rawStripeUrl}`;
    }
    YOUTUBE_BIO = `Welcome to @the1storyteller4you — home of gripping untold stories, cautionary life lessons, and cinematic 60-second vertical films posted daily.\n\n✨ Every Short is crafted with LoopReel Studio.\n🚀 Start LoopReel Pro: ${rawStripeUrl}\n\n🔔 Subscribe so you never miss the next story!`;
  }

  const isTikTokOverLimit = TIKTOK_BIO.length > 160;
  const isInstagramOverLimit = INSTAGRAM_BIO.length > 150;

  const activeStyleSuffix = getVisualStyleSuffix(draft.defaultVisualStylePreset);

  return (
    <form
      onSubmit={handleSave}
      data-testid={mode === 'connections' ? 'connections-screen' : mode === 'settings' ? 'settings-screen' : 'settings-connections-screen'}
      className="flex flex-col gap-5"
    >
      {/* Clear Screen Header so Settings and Connections are unmistakably distinct */}
      <div className="rounded-3xl border border-[#262934] bg-[#171920] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/30">
            {mode === 'connections' ? <Link2 className="w-5 h-5" /> : <SettingsIcon className="w-5 h-5" />}
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#F5F5F7]">
              {mode === 'connections'
                ? isEs
                  ? 'Conexiones y Webhooks'
                  : 'Connections & Webhooks'
                : mode === 'settings'
                  ? isEs
                    ? 'Configuración del Estudio'
                    : 'Studio Settings'
                  : isEs
                    ? 'Configuración y Conexiones'
                    : 'Settings & Connections'}
            </h2>
            <p className="text-xs text-[#9CA3AF]">
              {mode === 'connections'
                ? isEs
                  ? 'Conecta Make.com, Zapier, n8n, bios sociales y tu enlace oficial de la app.'
                  : 'Connect Make.com, Zapier, n8n webhooks, social bios, and your official app & subscription links.'
                : mode === 'settings'
                  ? isEs
                    ? 'Idioma de la app, estilo visual predeterminado, reglas de publicación y términos legales.'
                    : 'App language, default visual style, upload guardrails, and legal terms.'
                  : isEs
                    ? 'Administra preferencias del estudio, conexiones, bios y enlaces.'
                    : 'Manage studio preferences, webhook connections, social bios, and billing links.'}
            </p>
          </div>
        </div>
        <button
          type="submit"
          className="min-h-[42px] px-4 py-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-semibold text-xs flex items-center justify-center gap-1.5 shadow cursor-pointer shrink-0"
        >
          <Save className="w-3.5 h-3.5" />
          {mode === 'connections'
            ? isEs
              ? 'Guardar conexiones'
              : 'Save Connections'
            : isEs
              ? 'Guardar configuración'
              : 'Save Settings'}
        </button>
      </div>

      {/* Language Selector (Settings mode) */}
      {showSettings && (
        <div
          data-testid="settings-language-card"
          className="bg-[#171920] border border-[#262934] rounded-3xl p-5 shadow-lg space-y-3"
        >
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/30">
              <Languages className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-[#F5F5F7]">
                {isEs ? 'Idioma de la aplicación' : 'App Language'}
              </h4>
              <p className="text-xs text-[#9CA3AF]">
                {isEs
                  ? 'Elige el idioma para botones, planes y herramientas.'
                  : 'Choose your preferred language across tabs, plans, and studio controls.'}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {APP_LANGUAGES.map((opt) => {
              const active = lang === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  data-testid={`settings-lang-btn-${opt.code}`}
                  onClick={() => changeLanguage(opt.code)}
                  className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 cursor-pointer transition-all ${
                    active
                      ? 'bg-[#E06D53]/18 border-[#E06D53] text-[#F5F5F7]'
                      : 'bg-[#0D0E12] border-[#262934] text-[#9CA3AF] hover:text-[#F5F5F7] hover:border-[#3A3F50]'
                  }`}
                >
                  <span className="truncate">{opt.nativeName}</span>
                  <span className="text-[10px] font-mono opacity-80">{opt.shortCode}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Stripe & App Link Hub (Connections mode only) */}
      {showConnections && (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-violet-500/15 text-violet-400 border border-violet-500/30">
              <CreditCard className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-bold text-white">
                  App Link & Stripe Subscription Hub
                </h4>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-violet-500/20 text-violet-300 font-bold border border-violet-500/30">
                  Monetize Visitors
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Send social media visitors to your app so they can experience the stories, then subscribe to VIP membership inside.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStripeGuide(!showStripeGuide)}
              className="text-xs text-slate-300 hover:text-amber-400 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800/80 hover:bg-slate-800 border border-slate-700/80 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
              <span>{showStripeGuide ? 'Hide Info' : 'How Funnel Works'}</span>
            </button>
            <a
              href={rawAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-amber-300 hover:text-amber-200 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 transition-colors"
            >
              <span>View App Live</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        {/* Funnel explanation guide */}
        {showStripeGuide && (
          <div className="p-4 rounded-xl bg-violet-950/30 border border-violet-500/30 text-xs space-y-2.5 text-slate-200">
            <div className="font-bold text-amber-300 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              How your high-converting app funnel works:
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-300 pl-1">
              <li>
                Followers on TikTok, Instagram, or YouTube tap the link in your bio and land directly on your <strong className="text-white">LoopReel Studio web app</strong>.
              </li>
              <li>
                They watch your daily 60-second animated story shorts and see the interactive storytelling creation tools.
              </li>
              <li>
                When ready to create or unlock unlimited generations, they click the glowing <strong className="text-amber-300">"VIP Plans (From $14.99/mo)"</strong> button in the top header.
              </li>
              <li>
                The Stripe subscription modal opens and processes their payment smoothly with 256-bit encryption!
              </li>
            </ol>
          </div>
        )}

        {/* Bio Destination Chooser */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/90 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <span className="text-xs font-bold text-white block">Bio Destination Link</span>
              <span className="text-[11px] text-slate-400">
                Where should followers land when clicking your bio link?
              </span>
            </div>

            <div className="flex items-center p-1 bg-slate-900 border border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setDraft({ ...draft, bioDestinationType: 'app-landing' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  destinationType === 'app-landing'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                🌐 Link to App (Pay Inside)
              </button>
              <button
                type="button"
                onClick={() => setDraft({ ...draft, bioDestinationType: 'direct-stripe' })}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                  destinationType === 'direct-stripe'
                    ? 'bg-amber-500 text-slate-950 shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                💳 Direct Stripe Checkout
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
          {/* Public App URL Field */}
          <div className="space-y-1.5 p-3 rounded-xl bg-slate-950 border border-slate-800/80">
            <label className="text-[11px] font-mono font-bold text-amber-400 uppercase flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-amber-400" />
                PUBLIC APP URL (FOR BIOS)
              </span>
              <span className="text-[10px] font-sans font-medium text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3" /> Live
              </span>
            </label>
            <input
              type="url"
              value={draft.publicAppUrl || ''}
              onChange={(e) => setDraft({ ...draft, publicAppUrl: e.target.value })}
              className="w-full bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
            />
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400">Put this in your profile's Website field.</span>
              <button
                type="button"
                onClick={() => handleCopyUrl(rawAppUrl, 'App Link')}
                className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
              >
                {copiedUrlType === 'App Link' ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                Copy App Link
              </button>
            </div>
          </div>

          {/* Stripe Checkout URL Field */}
          <div className="space-y-1.5 p-3 rounded-xl bg-slate-950 border border-slate-800/80">
            <label className="text-[11px] font-mono font-bold text-violet-400 uppercase flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Link2 className="w-3.5 h-3.5 text-violet-400" />
                STRIPE CHECKOUT URL (INSIDE APP)
              </span>
              <span className="text-[10px] font-sans font-medium text-emerald-400 flex items-center gap-1">
                <Check className="w-3 h-3" /> Plans Active
              </span>
            </label>
            <input
              type="url"
              value={draft.stripeCheckoutUrl || ''}
              onChange={(e) => setDraft({ ...draft, stripeCheckoutUrl: e.target.value })}
              className="w-full bg-slate-900 border border-slate-800 focus:border-violet-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
            />
            <div className="flex items-center justify-between pt-1">
              <span className="text-[11px] text-slate-400">Default checkout link for VIP plans.</span>
              <button
                type="button"
                onClick={() => handleCopyUrl(rawStripeUrl, 'Stripe Checkout Link')}
                className="px-2.5 py-1 rounded-lg bg-violet-500/15 hover:bg-violet-500/25 text-violet-300 font-bold text-[11px] flex items-center gap-1 cursor-pointer transition-colors"
              >
                {copiedUrlType === 'Stripe Checkout Link' ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                Copy Stripe Link
              </button>
            </div>
          </div>
        </div>

        {/* Official LoopReel Share QR Code */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/25 flex flex-col sm:flex-row items-center gap-4">
          <div className="p-2 rounded-xl bg-white shadow-lg shrink-0">
            <img
              src="/assets/aistudio/QqcliLNgcogoKQ5_Untitled_2026-12-21_f8217584.png"
              alt="Scan to open LoopReel Studio at tryloopreel.com"
              className="w-24 h-24 sm:w-28 sm:h-28 object-contain rounded-lg"
            />
          </div>
          <div className="flex-1 text-center sm:text-left space-y-1.5 min-w-0">
            <div className="text-[11px] font-mono font-bold text-amber-400 uppercase flex items-center justify-center sm:justify-start gap-1.5">
              <QrCode className="w-3.5 h-3.5" />
              Official App QR Code
            </div>
            <p className="text-xs font-bold text-white truncate">https://tryloopreel.com</p>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Add this scannable QR code to your video outros, business cards, or stories to send viewers straight to LoopReel Studio.
            </p>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-1">
              <a
                href="/assets/aistudio/QqcliLNgcogoKQ5_Untitled_2026-12-21_f8217584.png"
                download="LoopReel-QR-Code.png"
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3.5 h-3.5" />
                Download QR PNG
              </a>
              <button
                type="button"
                onClick={() => handleCopyUrl('https://tryloopreel.com', 'LoopReel Link')}
                className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-[11px] flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                {copiedUrlType === 'LoopReel Link' ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                Copy tryloopreel.com
              </button>
            </div>
          </div>
        </div>

        {/* Optional Per-Tier Stripe Payment Links */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/80 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-mono font-bold text-slate-300 uppercase">
              OPTIONAL PER-TIER STRIPE PAYMENT LINKS
            </span>
            <span className="text-[10px] text-slate-400">
              Leave blank to fall back to your default Stripe link above
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div>
              <label className="text-[10px] font-mono text-slate-400 block mb-1">
                Starter Pass ($14.99/mo)
              </label>
              <input
                type="url"
                value={draft.stripeStarterUrl || ''}
                onChange={(e) => setDraft({ ...draft, stripeStarterUrl: e.target.value })}
                placeholder="https://buy.stripe.com/..."
                className="w-full bg-slate-900 border border-slate-800 focus:border-violet-500 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 font-mono outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-amber-400 block mb-1">
                Creator Daily ($28.99/mo)
              </label>
              <input
                type="url"
                value={draft.stripeCreatorDailyUrl || ''}
                onChange={(e) => setDraft({ ...draft, stripeCreatorDailyUrl: e.target.value })}
                placeholder="https://buy.stripe.com/..."
                className="w-full bg-slate-900 border border-slate-800 focus:border-amber-500 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 font-mono outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-slate-400 block mb-1">
                Agency Pro ($58.99/mo)
              </label>
              <input
                type="url"
                value={draft.stripeAgencyProUrl || ''}
                onChange={(e) => setDraft({ ...draft, stripeAgencyProUrl: e.target.value })}
                placeholder="https://buy.stripe.com/..."
                className="w-full bg-slate-900 border border-slate-800 focus:border-violet-500 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 font-mono outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] font-mono text-purple-300 block mb-1">
                Build a 40s True AI Video ($9.99 One-Time)
              </label>
              <input
                type="url"
                value={draft.stripeSingleAiVideoUrl || ''}
                onChange={(e) => setDraft({ ...draft, stripeSingleAiVideoUrl: e.target.value })}
                placeholder="https://buy.stripe.com/..."
                className="w-full bg-slate-900 border border-slate-800 focus:border-purple-400 rounded-xl px-2.5 py-1.5 text-[11px] text-slate-100 font-mono outline-none"
              />
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Social Media Bios & Channel Kit */}
      {showConnections && (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">
                Social Media Bios & Brand Kit (You Gotta Hear This • @the1storyteller4you)
              </h4>
              <p className="text-xs text-slate-400">
                Official channel avatar logo and optimized bios pointing to your app with in-app VIP subscription.
              </p>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-xs font-mono text-amber-400">
            <span>Destination: {destinationType === 'app-landing' ? 'App Landing' : 'Stripe Direct'}</span>
          </div>
        </div>

        {/* Channel Avatar & Branding Banner */}
        <div className="p-3.5 rounded-xl bg-slate-950 border border-amber-500/25 flex flex-col sm:flex-row items-center gap-4">
          <div className="relative shrink-0">
            <img
              src="/assets/branding/loopreel_official_logo.jpg"
              alt="LoopReel Studio unified official brand logo"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-2 ring-amber-400/80 shadow-xl shadow-amber-500/20"
            />
            <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-full bg-slate-900 border border-amber-500/40 text-[9px] font-mono text-amber-300 font-bold">
              1:1 HD
            </span>
          </div>
          <div className="flex-1 text-center sm:text-left space-y-1 min-w-0">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <span className="text-xs font-bold text-white">Unified Brand Logo: LoopReel Studio</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/30">
                For App, TikTok, IG & YouTube
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Golden 3D infinity loop intertwined with a cinema film reel and play arrow on a moody obsidian pedestal. Single unified emblem for your app and all 3 social profiles.
            </p>
            <div className="pt-1 flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch('/assets/branding/loopreel_official_logo.jpg');
                    const blob = await res.blob();
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = 'LoopReel_Studio_Brand_Logo.jpg';
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                    onShowToast?.('Downloaded LoopReel Studio Brand Logo!', 'success');
                  } catch {
                    const fallbackLink = document.createElement('a');
                    fallbackLink.href = '/assets/branding/loopreel_official_logo.jpg';
                    fallbackLink.target = '_blank';
                    fallbackLink.rel = 'noopener noreferrer';
                    document.body.appendChild(fallbackLink);
                    fallbackLink.click();
                    document.body.removeChild(fallbackLink);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Download Brand Avatar (HD JPG)
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5 pt-1">
          {/* TikTok Bio Card */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/90 flex flex-col justify-between gap-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>📱</span> TikTok Bio
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    isTikTokOverLimit
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {TIKTOK_BIO.length} / 160 chars
                </span>
              </div>

              {/* Follower threshold toggle */}
              <div className="flex items-center p-0.5 bg-slate-900 border border-slate-800 rounded-lg text-[10px] font-bold">
                <button
                  type="button"
                  onClick={() => setTiktokUnder1k(true)}
                  className={`flex-1 py-1 rounded-md transition-all cursor-pointer ${
                    tiktokUnder1k
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  &lt; 1,000 Followers
                </button>
                <button
                  type="button"
                  onClick={() => setTiktokUnder1k(false)}
                  className={`flex-1 py-1 rounded-md transition-all cursor-pointer ${
                    !tiktokUnder1k
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  1,000+ Followers
                </button>
              </div>

              <pre className="text-xs text-slate-200 font-sans whitespace-pre-wrap bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/60 leading-relaxed min-h-20">
                {TIKTOK_BIO}
              </pre>

              {tiktokUnder1k && (
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200/90 space-y-1">
                  <div className="font-bold text-amber-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    How to get clicks with &lt; 1,000 followers:
                  </div>
                  <ul className="list-disc list-inside text-[10px] text-slate-300 space-y-1 pt-0.5 leading-relaxed">
                    <li>
                      <strong className="text-white">Instagram Bridge (0 Followers Required):</strong> In TikTok, tap <span className="text-amber-300">Edit profile &gt; Social &gt; Instagram</span> and connect <span className="text-amber-300">@the1storyteller4you</span>. A clickable Instagram button appears on your TikTok profile where viewers tap straight to your active link!
                    </li>
                    <li>
                      <strong className="text-white">Easy Short Link:</strong> Your bio displays <span className="text-amber-300 font-mono">{cleanAppDisplayUrl}</span> directly so viewers can easily remember or type it.
                    </li>
                  </ul>
                </div>
              )}

              {isTikTokOverLimit && (
                <p className="text-[11px] text-rose-400 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  Exceeds 160 chars! Switch destination above.
                </p>
              )}
            </div>
            <div className="space-y-2 pt-1 border-t border-slate-800/60 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <a
                  href="https://www.tiktok.com/@the1storyteller4you"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                  Open TikTok <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyBio(TIKTOK_BIO, 'TikTok')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold flex items-center gap-1 transition-all cursor-pointer"
                >
                  {copiedPlatform === 'TikTok' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Bio
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopyUrl(activeDestinationUrl, 'Profile Link')}
                className="w-full py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Link2 className="w-3 h-3 text-amber-400" />
                {tiktokUnder1k ? 'Copy Link (tryloopreel.com)' : 'Copy Link for TikTok Website Field'}
              </button>
            </div>
          </div>

          {/* Instagram Bio Card */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/90 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>📸</span> Instagram Bio
                </span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full font-bold ${
                    isInstagramOverLimit
                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                      : 'bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {INSTAGRAM_BIO.length} / 150 chars
                </span>
              </div>
              <pre className="text-xs text-slate-200 font-sans whitespace-pre-wrap bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/60 leading-relaxed min-h-20">
                {INSTAGRAM_BIO}
              </pre>
            </div>
            <div className="space-y-2 pt-1 border-t border-slate-800/60 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <a
                  href="https://www.instagram.com/the1storyteller4you"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                  Open Instagram <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyBio(INSTAGRAM_BIO, 'Instagram')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold flex items-center gap-1 transition-all cursor-pointer"
                >
                  {copiedPlatform === 'Instagram' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Bio
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopyUrl(activeDestinationUrl, 'Profile Link')}
                className="w-full py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Link2 className="w-3 h-3 text-amber-400" /> Copy Link for Instagram External Links
              </button>
            </div>
          </div>

          {/* YouTube Channel Description Card */}
          <div className="p-3.5 rounded-xl bg-slate-950 border border-slate-800/90 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <span>▶️</span> YouTube About
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300 font-bold">
                  {YOUTUBE_BIO.length} chars
                </span>
              </div>
              <pre className="text-xs text-slate-200 font-sans whitespace-pre-wrap bg-slate-900/80 p-2.5 rounded-lg border border-slate-800/60 leading-relaxed max-h-24 overflow-y-auto min-h-20">
                {YOUTUBE_BIO}
              </pre>
            </div>
            <div className="space-y-2 pt-1 border-t border-slate-800/60 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <a
                  href="https://youtube.com/@the1storyteller4you"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
                >
                  Open YouTube <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyBio(YOUTUBE_BIO, 'YouTube')}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 font-bold flex items-center gap-1 transition-all cursor-pointer"
                >
                  {copiedPlatform === 'YouTube' ? (
                    <>
                      <CheckCircle2 className="w-3 h-3 text-emerald-400" /> Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" /> Copy Bio
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => handleCopyUrl(activeDestinationUrl, 'Profile Link')}
                className="w-full py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-[10px] flex items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Link2 className="w-3 h-3 text-amber-400" /> Copy Link for YouTube Banner Links
              </button>
            </div>
          </div>
        </div>
      </div>
      )}

      {/* Default Visual Style Preset Lock */}
      {showSettings && (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">
              {isEs ? 'Estilo visual predeterminado' : 'Default Visual Style'}
            </h4>
            <p className="text-xs text-slate-400">
              {isEs
                ? 'Se aplica a tus nuevas historias para mantener un aspecto coherente y sin marcas de agua.'
                : 'Applied to new stories to keep your Shorts visually consistent and watermark-free.'}
            </p>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-[11px] font-mono font-bold text-slate-400 uppercase block">
            {isEs ? 'ESTILO VISUAL' : 'VISUAL STYLE PRESET'}
          </label>
          <select
            value={draft.defaultVisualStylePreset || DEFAULT_VISUAL_STYLE_PRESET}
            onChange={(e) => setDraft({ ...draft, defaultVisualStylePreset: e.target.value })}
            className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none"
          >
            {VISUAL_STYLE_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      )}

      {/* Auto-Post Webhook & YouTube Shorts Upload Guard */}
      {showConnections && (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-indigo-500/15 text-indigo-400 border border-indigo-500/30">
              <Webhook className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">
                Auto-Post Webhook & YouTube Shorts Upload Guard
              </h4>
              <p className="text-xs text-slate-400">
                Connect Make.com, n8n, or Zapier and enforce YouTube Shorts spacing, title limits,
                tags, and Made-for-Kids compliance before upload.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowWebhookGuide(!showWebhookGuide)}
            className="text-xs text-indigo-300 hover:text-indigo-200 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 transition-colors cursor-pointer self-start sm:self-center shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5" />
            <span>{showWebhookGuide ? 'Hide Setup Guide' : '3-Step Make.com Setup'}</span>
          </button>
        </div>

        {showWebhookGuide && (
          <div className="p-4 rounded-xl bg-indigo-950/30 border border-indigo-500/30 text-xs space-y-2 text-slate-200">
            <div className="font-bold text-indigo-300">
              Link @the1storyteller4you for daily auto-posting in 3 steps:
            </div>
            <ol className="list-decimal list-inside space-y-1.5 text-slate-300">
              <li>
                Open <strong className="text-white">Make.com</strong> (or Zapier / n8n), create a new scenario, and add a <strong className="text-white">Custom Webhook</strong> trigger.
              </li>
              <li>
                Paste the generated <code className="text-indigo-300">https://hook...</code> URL below, click <strong className="text-white">Send Test Ping</strong>, and click <strong className="text-white">Save</strong>.
              </li>
              <li>
                Add TikTok, Instagram Reels, and YouTube Shorts modules after the webhook and map <code className="text-amber-300">video_url</code>, <code className="text-amber-300">title</code>, and <code className="text-amber-300">caption</code>.
              </li>
            </ol>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-indigo-400" />
            PRIMARY WEBHOOK ENDPOINT (HTTPS)
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={draft.webhookUrl}
              onChange={(e) => setDraft({ ...draft, webhookUrl: e.target.value })}
              placeholder="https://hook.us1.make.com/your-webhook-id"
              className="flex-1 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
            />
            <button
              type="button"
              onClick={handleTestWebhook}
              disabled={testing}
              className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-xs border border-slate-700 flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-40"
            >
              {testing ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Testing...
                </>
              ) : (
                'Send Test Ping'
              )}
            </button>
          </div>
        </div>

        {testResult && (
          <div
            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
              testResult.ok
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200'
                : 'bg-rose-950/40 border-rose-500/40 text-rose-200'
            }`}
          >
            {testResult.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="min-w-0">
              <div className="font-bold">{testResult.message}</div>
              {testResult.detail && (
                <div className="font-mono text-[11px] opacity-80 mt-1 break-all">
                  {testResult.detail}
                </div>
              )}
            </div>
          </div>
        )}

        {showConnections && (
        <div className="pt-3 border-t border-slate-800 space-y-2">
          <div className="flex justify-end">
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-semibold text-sm flex items-center gap-2 shadow cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {isEs ? 'Guardar conexiones y webhooks' : 'Save Connections & Webhooks'}
            </button>
          </div>
        </div>
        )}
      </div>
      )}

      {/* YouTube Shorts Upload Spacing & Compliance Rules (Settings mode) */}
      {showSettings && (
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            {isEs
              ? 'Protección y metadatos automáticos de YouTube Shorts'
              : 'YouTube Shorts Upload Guard & Automatic Metadata'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1.5 mb-1">
                <Clock className="w-3.5 h-3.5 text-amber-400" />
                {isEs ? 'ESPACIADO MÍNIMO (HORAS)' : 'MIN UPLOAD SPACING (HOURS)'}
              </label>
              <input
                type="number"
                min={1}
                max={48}
                value={draft.youtubeMinSpacingHours ?? 8}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    youtubeMinSpacingHours: Math.max(1, Math.min(48, Number(e.target.value) || 8)),
                  })
                }
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {isEs
                  ? 'Predeterminado: 8 horas entre subidas de YouTube Shorts.'
                  : 'Default: 8 hours between YouTube Shorts uploads.'}
              </p>
            </div>

            <div>
              <label className="text-[11px] font-mono font-bold text-slate-400 uppercase block mb-1">
                {isEs ? 'MÁXIMO DE SHORTS AL DÍA' : 'MAX YOUTUBE SHORTS PER DAY'}
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={draft.youtubeMaxPerDay ?? 2}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    youtubeMaxPerDay: Math.max(1, Math.min(10, Number(e.target.value) || 2)),
                  })
                }
                className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl px-3 py-2 text-xs text-slate-100 font-mono outline-none"
              />
              <p className="text-[11px] text-slate-400 mt-1">
                {isEs
                  ? 'Predeterminado: 2 Shorts por ventana móvil de 24 horas.'
                  : 'Default: 2 Shorts per rolling 24-hour window.'}
              </p>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-[11px] text-slate-300 space-y-1">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
              <span className="text-emerald-400">
                {isEs ? 'Límite de título: < 50 car.' : 'Title Trim: < 50 chars'}
              </span>
              <span className="text-amber-300">
                {isEs
                  ? 'Etiquetas auto: #shorts #history #untoldstories'
                  : 'Auto-Tags: #shorts #history #untoldstories'}
              </span>
              <span className="text-sky-300">
                {isEs
                  ? 'Audiencia: Público general · No creado para niños'
                  : 'Audience: General audience · Not made for kids'}
              </span>
            </div>
          </div>
        </div>
        <div className="flex justify-end pt-2 border-t border-slate-800/80">
          <button
            type="submit"
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] hover:brightness-105 text-[#F5F5F7] font-semibold text-sm flex items-center gap-2 shadow cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {isEs ? 'Guardar configuración del estudio' : 'Save Studio Settings'}
          </button>
        </div>
      </div>
      )}

      {/* Legal, Billing & Refund Policy */}
      {showSettings && (
      <div
        data-testid="settings-legal-refund-policy"
        className="bg-[#171920] border border-[#262934] rounded-3xl p-5 shadow-lg space-y-2.5"
      >
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/30">
            <ShieldCheck className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-base font-bold text-[#F5F5F7]">
              {isEs ? 'Política legal, facturación y reembolsos' : 'Legal, Billing & Refund Policy'}
            </h4>
            <p className="text-xs text-[#9CA3AF]">
              {isEs
                ? 'Condiciones claras para planes, paquetes de créditos y pases individuales.'
                : 'Transparent billing terms for LoopReel Studio plans, credit packs, and single passes.'}
            </p>
          </div>
        </div>
        <p className="rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 py-3 text-sm leading-relaxed text-[#F5F5F7]">
          {isEs
            ? 'Todas las ventas son finales. Las compras de crédito único, suscripciones, pases y complementos de True AI Video no son reembolsables una vez procesadas.'
            : NON_REFUNDABLE_POLICY_LINE}
        </p>
        <p className="text-xs text-[#9CA3AF]">
          {isEs ? '¿Preguntas sobre tu cuenta o facturación? Escribe a ' : 'Questions about your account or billing? Email '}
          <a
            href="mailto:support@tryloopreel.com"
            className="text-[#E06D53] underline underline-offset-2"
          >
            support@tryloopreel.com
          </a>
          .
        </p>
      </div>
      )}
    </form>
  );
};
