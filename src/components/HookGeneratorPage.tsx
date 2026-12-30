import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Copy,
  Film,
  Loader2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import {
  HOOK_GENERATOR_FAQS,
  HOOK_GENERATOR_SEO,
  buildHookGeneratorJsonLd,
} from '../data/hookGeneratorSeo';
import { TEMPLATE_PACKS, type TemplatePack } from '../data/templatePacks';
import type { FoundingCreatorStatus } from '../data/foundingCreatorClient';
import { copyTextToClipboard } from '../utils/clipboard';

export interface GeneratedHookItem {
  hook: string;
  angle: string;
  visualCue: string;
}

type HookPlatform = 'all' | 'tiktok' | 'shorts' | 'reels';

interface HookGeneratorPageProps {
  foundingStatus: FoundingCreatorStatus;
  onMakeVideoFromHook: (hookText: string, packId?: TemplatePack['id']) => void;
  onOpenTemplatePack: (packId: TemplatePack['id']) => void;
  onOpenFoundingOffer: () => void;
  onHeaderFreeCta: () => void;
  onNavigateHome: () => void;
}

interface NicheOption {
  label: string;
  packId?: TemplatePack['id'];
  sampleTopic: string;
}

const NICHE_OPTIONS: NicheOption[] = [
  {
    label: 'True Story',
    packId: 'true_story',
    sampleTopic: 'The loyal dog who waited 9 years at the same train station',
  },
  {
    label: 'Reddit Story',
    packId: 'reddit_story',
    sampleTopic: 'My boss took credit for my work until the live client demo',
  },
  {
    label: 'Horror',
    packId: 'horror',
    sampleTopic: 'Strange whisper heard on a baby monitor at 3 AM in an empty house',
  },
  {
    label: 'Motivation',
    packId: 'motivation',
    sampleTopic: '5 quiet morning habits that rebuild confidence in 30 days',
  },
  {
    label: 'Real Estate',
    packId: 'real_estate',
    sampleTopic: 'Modern 3-bedroom loft tour with rooftop skyline views',
  },
  {
    label: 'Restaurant Promo',
    packId: 'restaurant_promo',
    sampleTopic: 'Wood-fired sourdough pizza drizzled with hot honey',
  },
  {
    label: 'Personal Finance',
    sampleTopic: '3 silent paycheck mistakes keeping people broke in their 30s',
  },
  {
    label: 'Fitness',
    sampleTopic: 'Walking 10,000 steps a day for 30 days without changing diet',
  },
];

const PLATFORM_OPTIONS: Array<{ id: HookPlatform; label: string }> = [
  { id: 'all', label: 'All Vertical' },
  { id: 'tiktok', label: 'TikTok' },
  { id: 'shorts', label: 'YouTube Shorts' },
  { id: 'reels', label: 'Instagram Reels' },
];

const HOMEPAGE_DEFAULT_TITLE = 'LoopReel Studio — AI Vertical Video & FFmpeg MP4 Studio';
const HOMEPAGE_DEFAULT_DESC =
  'AI-powered 9:16 vertical short-form video studio with Gemini story scriptwriting, 9:16 image & 5s video clip generation, Gemini TTS voiceovers, live Remotion preview, kinetic captions, and real server-side FFmpeg H.264 MP4 rendering.';

function setMetaTag(selector: string, attrName: 'content' | 'href', value: string) {
  const el = document.head.querySelector(selector);
  if (el) {
    el.setAttribute(attrName, value);
  }
}

function inferPackIdFromNiche(niche: string, topic: string): TemplatePack['id'] | undefined {
  const matchedOption = NICHE_OPTIONS.find(
    (opt) => opt.label.toLowerCase() === niche.trim().toLowerCase()
  );
  if (matchedOption?.packId) return matchedOption.packId;

  const combined = `${niche} ${topic}`.toLowerCase();
  if (/(horror|scary|creepy|haunted|ghost|3 am|nightmare)/.test(combined)) return 'horror';
  if (/(reddit|aita|coworker|confession|revenge|storytime)/.test(combined)) return 'reddit_story';
  if (/(real estate|house|home tour|loft|apartment|realtor|listing|property)/.test(combined))
    return 'real_estate';
  if (/(restaurant|pizza|burger|food|cafe|bakery|chef|menu|dish)/.test(combined))
    return 'restaurant_promo';
  if (/(motivat|habit|discipline|mindset|confidence|gym|fitness|success|finance)/.test(combined))
    return 'motivation';
  return 'true_story';
}

export const HookGeneratorPage: React.FC<HookGeneratorPageProps> = ({
  foundingStatus,
  onMakeVideoFromHook,
  onOpenTemplatePack,
  onOpenFoundingOffer,
  onHeaderFreeCta,
  onNavigateHome,
}) => {
  const [topic, setTopic] = useState('');
  const [selectedNiche, setSelectedNiche] = useState<string>('');
  const [platform, setPlatform] = useState<HookPlatform>('all');
  const [hooks, setHooks] = useState<GeneratedHookItem[]>([]);
  const [resultTopic, setResultTopic] = useState('');
  const [resultPlatform, setResultPlatform] = useState<HookPlatform>('all');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const topicInputRef = useRef<HTMLInputElement | null>(null);

  // Sync page-level SEO metadata & JSON-LD structured data on mount/unmount
  useEffect(() => {
    document.title = HOOK_GENERATOR_SEO.title;
    setMetaTag('meta[name="description"]', 'content', HOOK_GENERATOR_SEO.description);
    setMetaTag('meta[property="og:title"]', 'content', HOOK_GENERATOR_SEO.title);
    setMetaTag('meta[property="og:description"]', 'content', HOOK_GENERATOR_SEO.description);
    setMetaTag('meta[property="og:url"]', 'content', HOOK_GENERATOR_SEO.canonicalUrl);
    setMetaTag('link[rel="canonical"]', 'href', HOOK_GENERATOR_SEO.canonicalUrl);

    let injectedScript: HTMLScriptElement | null = null;
    const existingLd = document.head.querySelector('script[data-loopreel-seo="hook-generator"]');
    if (!existingLd) {
      injectedScript = document.createElement('script');
      injectedScript.type = 'application/ld+json';
      injectedScript.setAttribute('data-loopreel-seo', 'hook-generator');
      injectedScript.textContent = buildHookGeneratorJsonLd();
      document.head.appendChild(injectedScript);
    }

    return () => {
      document.title = HOMEPAGE_DEFAULT_TITLE;
      setMetaTag('meta[name="description"]', 'content', HOMEPAGE_DEFAULT_DESC);
      setMetaTag('meta[property="og:title"]', 'content', HOMEPAGE_DEFAULT_TITLE);
      setMetaTag(
        'meta[property="og:description"]',
        'content',
        'Create 9:16 vertical short-form videos with Gemini AI storyboards, real voiceovers, kinetic captions, and FFmpeg MP4 export.'
      );
      setMetaTag('meta[property="og:url"]', 'content', 'https://tryloopreel.com/');
      setMetaTag('link[rel="canonical"]', 'href', 'https://tryloopreel.com/');
      if (injectedScript && injectedScript.parentNode) {
        injectedScript.parentNode.removeChild(injectedScript);
      }
    };
  }, []);

  const runGeneration = async (targetTopic: string, targetNiche: string, targetPlatform: HookPlatform) => {
    const cleanTopic = targetTopic.trim();
    if (cleanTopic.length < 2) {
      setErrorMsg('Enter a topic or pick a niche above to generate 10 free hooks.');
      topicInputRef.current?.focus();
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setCopiedIndex(null);

    try {
      const resp = await fetch('/api/public/hook-generator', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          topic: cleanTopic,
          niche: targetNiche,
          platform: targetPlatform,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.success || !Array.isArray(data.hooks)) {
        throw new Error(
          data?.error ||
            (resp.status === 429
              ? 'Too many requests right now. Please wait a moment and try again.'
              : 'Could not generate hooks right now. Please try again.')
        );
      }
      setHooks(data.hooks);
      setResultTopic(data.topic || cleanTopic);
      setResultPlatform(targetPlatform);
      window.setTimeout(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to generate hooks right now. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runGeneration(topic, selectedNiche, platform);
  };

  const handleSelectNiche = (opt: NicheOption) => {
    const isDeselect = selectedNiche === opt.label;
    const nextNiche = isDeselect ? '' : opt.label;
    setSelectedNiche(nextNiche);
    setErrorMsg(null);
    if (!isDeselect && !topic.trim()) {
      setTopic(opt.sampleTopic);
    }
  };

  const handleCopyHook = async (hookText: string, index: number) => {
    const ok = await copyTextToClipboard(hookText);
    if (ok) {
      setCopiedIndex(index);
      window.setTimeout(() => {
        setCopiedIndex((prev) => (prev === index ? null : prev));
      }, 1800);
    }
  };

  const matchedPackId = inferPackIdFromNiche(selectedNiche, resultTopic || topic);
  const resultPlatformLabel =
    PLATFORM_OPTIONS.find((p) => p.id === resultPlatform)?.label || 'All Vertical';

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Clean 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onNavigateHome();
            }}
            className="flex items-center gap-2.5 shrink-0 group"
          >
            <div className="w-8 h-8 rounded-lg overflow-hidden ring-1 ring-amber-400/50 bg-slate-900">
              <img
                src="/assets/branding/app_icon_192.jpg"
                alt="LoopReel Studio"
                className="w-full h-full object-cover"
              />
            </div>
            <span className="text-sm font-black tracking-tight text-white whitespace-nowrap">
              LoopReel Studio
            </span>
          </a>

          <nav
            aria-label="Hook Generator sections"
            className="hidden md:flex items-center gap-6 text-xs font-semibold text-slate-300"
          >
            <a href="#generator" className="hover:text-white transition-colors whitespace-nowrap">
              Hook Generator
            </a>
            <a href="#templates" className="hover:text-white transition-colors whitespace-nowrap">
              Template Packs
            </a>
            <a href="#founding" className="hover:text-white transition-colors whitespace-nowrap">
              Founding Offer
            </a>
            <a href="#faq" className="hover:text-white transition-colors whitespace-nowrap">
              FAQ
            </a>
          </nav>

          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              onHeaderFreeCta();
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <span>Create Free Video</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </a>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero & Interactive Hook Generator */}
        <section
          id="generator"
          className="border-b border-slate-800/80 bg-gradient-to-b from-slate-950 via-slate-950 to-slate-900/50"
        >
          <div className="max-w-4xl mx-auto px-4 sm:px-6 pt-10 pb-12 sm:pt-14 sm:pb-16">
            <div className="text-center max-w-2xl mx-auto space-y-3 mb-8 sm:mb-10">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-300">
                Free Tool · Shorts · Reels · TikTok
              </p>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight text-white leading-[1.08] [text-wrap:balance]">
                Free Viral Hook Generator for Shorts, Reels &amp; TikTok
              </h1>
              <p className="text-base sm:text-lg text-slate-300 leading-relaxed">
                Enter any topic or niche to get 10 scroll-stopping first-3-second hooks instantly.
                No signup required.
              </p>
            </div>

            {/* Generator Form Surface */}
            <form
              onSubmit={handleSubmit}
              className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-2xl space-y-5"
            >
              <div className="space-y-2">
                <label
                  htmlFor="hook-topic-input"
                  className="block text-sm font-bold text-white"
                >
                  What is your video about?
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    id="hook-topic-input"
                    ref={topicInputRef}
                    type="text"
                    maxLength={180}
                    value={topic}
                    onChange={(e) => {
                      setTopic(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="e.g., hidden real estate red flags, 3 AM true horror, wood-fired pizza promo..."
                    className="flex-1 min-h-[52px] rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="min-h-[52px] px-6 py-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 disabled:cursor-not-allowed text-slate-950 font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors whitespace-nowrap"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Writing 10 Hooks...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-4 h-4" />
                        <span>Generate 10 Free Hooks</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                  <span>
                    Instant first-3-second spoken openers · Click any hook to turn it into a free
                    vertical video
                  </span>
                  <span className="font-mono tabular-nums text-slate-500">
                    {topic.length}/180
                  </span>
                </div>
              </div>

              {/* Niche Selector & Platform Segmented Control */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-1">
                <div className="md:col-span-8 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">
                    Pick a niche (optional — also fills a sample topic if blank):
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {NICHE_OPTIONS.map((opt) => {
                      const active = selectedNiche === opt.label;
                      return (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => handleSelectNiche(opt)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="md:col-span-4 space-y-2">
                  <div className="text-xs font-semibold text-slate-300">Platform focus:</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PLATFORM_OPTIONS.map((opt) => {
                      const active = platform === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setPlatform(opt.id)}
                          className={`min-h-[38px] px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                            active
                              ? 'bg-slate-100 border-slate-100 text-slate-950'
                              : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="px-4 py-3 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs sm:text-sm font-medium text-rose-200"
                >
                  {errorMsg}
                </div>
              )}
            </form>

            {/* Generated 10 Hooks Results */}
            {hooks.length > 0 && (
              <div ref={resultsRef} className="mt-8 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-2 border-b border-slate-800">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-white">
                      10 Viral First-3-Second Hooks
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-400 mt-0.5">
                      Topic: <span className="text-slate-200 font-medium">{resultTopic}</span> ·{' '}
                      {resultPlatformLabel} · Ready for 9:16 vertical video
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void runGeneration(topic || resultTopic, selectedNiche, platform)}
                    disabled={loading}
                    className="text-xs font-bold text-amber-300 hover:text-amber-200 underline underline-offset-4 cursor-pointer self-start sm:self-auto"
                  >
                    Regenerate hooks
                  </button>
                </div>

                <ol className="space-y-3">
                  {hooks.map((item, idx) => {
                    const num = String(idx + 1).padStart(2, '0');
                    const isCopied = copiedIndex === idx;
                    return (
                      <li
                        key={`${idx}-${item.hook.slice(0, 24)}`}
                        className="bg-slate-900/80 border border-slate-800 hover:border-slate-700 rounded-2xl p-4 sm:p-5 transition-colors"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                          <div className="space-y-1.5 min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                              <span className="font-mono font-bold text-amber-300 tabular-nums">
                                {num}.
                              </span>
                              <span className="font-semibold text-slate-300">{item.angle}</span>
                              <span aria-hidden="true">·</span>
                              <span>First 3s opener</span>
                            </div>
                            <p className="text-base sm:text-lg font-bold text-white leading-snug">
                              “{item.hook}”
                            </p>
                            <p className="text-xs text-slate-400 leading-relaxed">
                              Opening shot: {item.visualCue}
                            </p>
                          </div>

                          <div className="flex sm:flex-col items-stretch sm:items-end gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onMakeVideoFromHook(item.hook, matchedPackId)}
                              className="flex-1 sm:flex-initial min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              <Film className="w-4 h-4 shrink-0" />
                              <span>Make this video FREE</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyHook(item.hook, idx)}
                              className="min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap"
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-300">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
          </div>
        </section>

        {/* Internal Links to the 6 1-Click Template Packs */}
        <section id="templates" className="border-b border-slate-800/80 py-14 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-emerald-300">
                1-Click Template Packs
              </p>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white [text-wrap:balance]">
                Turn your hook into a full vertical video in 1 click
              </h2>
              <p className="text-sm sm:text-base text-slate-400">
                Each pack pre-fills the story format, visual style, AI voiceover, and kinetic
                captions—try your first video free before upgrading.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {TEMPLATE_PACKS.map((pack) => (
                <a
                  key={pack.id}
                  href={`/?pack=${encodeURIComponent(pack.id)}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenTemplatePack(pack.id);
                  }}
                  className="group bg-slate-900/70 hover:bg-slate-900 border border-slate-800 hover:border-emerald-400/50 rounded-2xl p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="space-y-2">
                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="text-base font-black text-white group-hover:text-emerald-300 transition-colors">
                        {pack.name}
                      </h3>
                      <span className="text-xs text-slate-400">{pack.tagline}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">
                      “{pack.idea}”
                    </p>
                    <p className="text-[11px] text-slate-500 pt-1">
                      {pack.visualStylePreset} · {pack.voiceLabel} · {pack.captionLabel}
                    </p>
                  </div>
                  <div className="text-xs font-bold text-emerald-300 group-hover:text-emerald-200 inline-flex items-center gap-1">
                    <span>Use {pack.name} pack free</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </a>
              ))}
            </div>
          </div>
        </section>

        {/* Internal Link to Founding Creator Offer */}
        <section id="founding" className="border-b border-slate-800/80 py-14 sm:py-16">
          <div className="max-w-5xl mx-auto px-4 sm:px-6">
            <div className="bg-slate-900/90 border border-amber-500/35 rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-amber-300 tabular-nums">
                  {foundingStatus.soldOut
                    ? `All ${foundingStatus.maxSpots} Founding Creator spots claimed`
                    : `Founding Creator Offer · ${foundingStatus.remainingSpots} of ${foundingStatus.maxSpots} spots remaining`}
                </p>
                <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white [text-wrap:balance]">
                  Founding Creator — 50% off first month (${foundingStatus.firstMonthUsd.toFixed(2)}), then ${foundingStatus.renewalMonthlyUsd.toFixed(2)}/month.
                </h2>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
                  First {foundingStatus.maxSpots} subscribers only. Full Creator Daily benefits ({foundingStatus.monthlyCredits} monthly credits) for{' '}
                  ${foundingStatus.firstMonthUsd.toFixed(2)} your first month, then normal ${foundingStatus.renewalMonthlyUsd.toFixed(2)}/month renewal. Cancel anytime.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row md:flex-col gap-2.5 shrink-0">
                <a
                  href="/?offer=founding"
                  onClick={(e) => {
                    e.preventDefault();
                    onOpenFoundingOffer();
                  }}
                  className="min-h-[48px] px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {foundingStatus.soldOut ? 'View Creator Plans' : 'See Founding Creator Offer'}
                  </span>
                </a>
                <a
                  href="/"
                  onClick={(e) => {
                    e.preventDefault();
                    onHeaderFreeCta();
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-slate-200 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <span>Or try 1 video FREE first</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ Section (matches FAQPage JSON-LD word-for-word) */}
        <section id="faq" className="py-14 sm:py-16">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="space-y-2">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">FAQ</p>
              <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                Frequently asked questions about viral hooks
              </h2>
            </div>

            <div className="divide-y divide-slate-800 border-y border-slate-800">
              {HOOK_GENERATOR_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <div key={item.question} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                      aria-expanded={isOpen}
                      className="w-full min-h-[44px] flex items-center justify-between gap-4 text-left cursor-pointer group"
                    >
                      <span className="text-sm sm:text-base font-bold text-white group-hover:text-emerald-300 transition-colors">
                        {item.question}
                      </span>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180 text-emerald-300' : ''
                        }`}
                      />
                    </button>
                    <p
                      className={`mt-2 text-sm text-slate-300 leading-relaxed pr-6 ${
                        isOpen ? 'block' : 'hidden'
                      }`}
                    >
                      {item.answer}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-800/80 bg-slate-950">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-400">
          <span className="inline-flex items-center gap-2">
            <img
              src="/assets/branding/app_icon_192.jpg"
              alt="LoopReel Studio logo"
              className="w-6 h-6 rounded-md object-cover ring-1 ring-amber-400/50"
            />
            <span>
              LoopReel Studio ·{' '}
            <a
              href="https://tryloopreel.com"
              className="text-slate-300 hover:text-amber-300 transition-colors"
            >
              tryloopreel.com
              </a>
            </span>
          </span>
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome();
              }}
              className="hover:text-amber-300 transition-colors"
            >
              Video Studio Home
            </a>
            <a
              href="/?offer=founding"
              onClick={(e) => {
                e.preventDefault();
                onOpenFoundingOffer();
              }}
              className="hover:text-amber-300 transition-colors"
            >
              Founding Creator &amp; Plans
            </a>
            <a
              href="mailto:support@tryloopreel.com"
              className="hover:text-amber-300 transition-colors"
            >
              support@tryloopreel.com
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
