import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronRight,
  Clapperboard,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Film,
  Gift,
  Home,
  ImagePlus,
  Info,
  Link2,
  Maximize2,
  MessageSquare,
  MessageSquareText,
  MoreHorizontal,
  Play,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Video,
  X,
} from 'lucide-react';
import { APP_LANGUAGES, type AppLangCode, localizeStylePresetLabel, useAppLanguage } from '../data/i18n';
import {
  isAnimalStoryText,
  refreshCuratedStoryBeats,
  type InstantStoryPreview,
} from '../data/templatePacks';
import { SceneImageWithFallback } from './SceneImageWithFallback';
import { buildViralCaptionPack } from '../utils/viralCaption';
import { copyTextToClipboard } from '../utils/clipboard';
import { normalizeDraftTitleKey } from '../data/draftsStorage';
import { checkMediaBatch, type MediaAvailabilityResult } from '../utils/downloadMedia';

import lynxFallbackImg from '../assets/images/preview_scenes/pixar_scene_4_lynx_sunset.jpg';
import lampoPosterImg from '../assets/images/preview_scenes/lampo_train_dog_poster.jpg';
import stubbsPosterImg from '../assets/images/transform_cat_1798179783384.jpg';
import penguinPosterImg from '../assets/images/transform_penguin_1798179786923.jpg';
import dogTransformPosterImg from '../assets/images/transform_dog_1798179804822.jpg';
import lionPosterImg from '../assets/images/transform_lion_1798179782698.jpg';
import elephantPosterImg from '../assets/images/transform_elephant_1798179804893.jpg';
import monkeyPosterImg from '../assets/images/transform_monkey_1798179803659.jpg';
import pandaPosterImg from '../assets/images/transform_panda_1798179784309.jpg';
import rabbitPosterImg from '../assets/images/transform_rabbit_1798179804454.jpg';
import frogPosterImg from '../assets/images/transform_frog_1798179804602.jpg';
import horsePosterImg from '../assets/images/transform_horse_1798179806883.jpg';
import dragonPosterImg from '../assets/images/trending_ancient_dragon_1798475592921.jpg';
import detectivePosterImg from '../assets/images/trending_midnight_detective_1798475593819.jpg';
import robotPosterImg from '../assets/images/pixar_inventor_robot_1798478089120.jpg';
import astronautPosterImg from '../assets/images/pixar_cloud_astronaut_1798478087375.jpg';
import submarinePosterImg from '../assets/images/pixar_deep_submarine_1798478089624.jpg';
import janitorFallbackImg from '../assets/images/style_3d_cartoon_1798179768721.jpg';
import oneSecondPosterImg from '../assets/images/style_8k_cinema_1798179768286.jpg';
import styleHorrorPosterImg from '../assets/images/fresh_style_suspense_1798469952518.jpg';
import stylePetPosterImg from '../assets/images/style_viral_pets_1798180999019.jpg';
import styleDarkHistoryPosterImg from '../assets/images/fresh_style_dark_fantasy_1798469956430.jpg';
import styleCyberAnimePosterImg from '../assets/images/fresh_style_anime_1798469955602.jpg';
import styleStorybookPosterImg from '../assets/images/fresh_style_storybook_1798469956800.jpg';
import styleMythologyPosterImg from '../assets/images/style_mythology_1798179768900.jpg';
import styleBlockWorldPosterImg from '../assets/images/fresh_style_toy_blocks_1798469956437.jpg';
import stylePixelArtPosterImg from '../assets/images/fresh_style_pixel_art_1798469958128.jpg';
import safeHomePosterImg from '../assets/images/safe_home_lesson_1797826678162.jpg';
import midnightDinerPosterImg from '../assets/images/story_reddit_midnight_1798478419444.jpg';
import doctorChildPosterImg from '../assets/images/doctor_treating_child_1797826665718.jpg';
import erRushPosterImg from '../assets/images/emergency_room_rush_1797826654013.jpg';

export type PreviewSection = 'home' | 'inspire' | 'videos';

export interface PreviewShowcase {
  id: string;
  title: string;
  subtitle?: string;
  label?: string;
  videoUrl?: string;
  coverUrl?: string;
  style?: string;
  durationSec?: number;
}

export interface PreviewVideoItem {
  title: string;
  videoUrl: string;
  coverUrl?: string;
  caption: string;
  pinnedComment?: string;
  style?: string;
  durationSec?: number;
}

export const LYNX_STRAY_KITTEN_STORY = {
  id: 'lynx-kitten',
  label: 'True Animal Hero',
  title: 'OFFICIALLY ADOPTED THE STRAY — the Leningrad Zoo lynx and the stray kitten',
  subtitle: 'A freezing stray kitten slipped inside a zoo lynx enclosure—and the predator refused to let her go',
  videoUrl: '/assets/renders/lynx_adopts_kitten_clean.mp4',
  coverUrl: lynxFallbackImg,
  fallbackCoverUrl: lynxFallbackImg,
  style: 'pixar' as const,
};

export const LAMPO_TRAIN_DOG_STORY = {
  id: 'lampo-train-dog',
  label: 'True Animal Hero',
  title: "Lampo: The Stray Dog Who Rode Italy's Express Trains Alone for 8 Years (1953–1961)",
  subtitle: 'Every morning at 7:15 AM, a stray mutt boarded the train at Campiglia Marittima—and never missed his stop home',
  coverUrl: lampoPosterImg,
  fallbackCoverUrl: lampoPosterImg,
  style: 'pixar' as const,
};

export const JANITOR_GLOVE_STORY = {
  id: 'quiet-janitor',
  label: '3D Pixar Story',
  title: 'The Janitor Who Never Threw Away a Lost Glove',
  subtitle: 'For 20 winters he washed and saved every single lost mitten—until graduation night revealed why',
  videoUrl: 'https://pub-8e3dcfb57500416a92e95b2679dd96c8.r2.dev/renders/lr_my4k3ivz_my4kb5w5.mp4',
  coverUrl: 'https://pub-8e3dcfb57500416a92e95b2679dd96c8.r2.dev/renders/lr_my4k3ivz_my4kb5w5_cover.jpg',
  fallbackCoverUrl: janitorFallbackImg,
  style: 'pixar' as const,
};

export const NON_REFUNDABLE_POLICY_LINE =
  'All digital plans, credit packs, and single passes are non-refundable once purchased/activated; cancel anytime to stop future renewals.';

const SPLASH_SESSION_KEY = 'loopreel_splash_played_v3';

export function isPromoShowcase(title = '', videoUrl = ''): boolean {
  const text = `${title} ${videoUrl}`.toLowerCase();
  return /automate your viral shorts|how to automate your shorts|app promo|promo|loopreel_promo|ad_spot|marketing_reel/i.test(
    text
  );
}

export function rankRealShowcase(title = ''): number {
  if (/lynx|adopted the stray|leningrad|stray cat adopts/i.test(title)) return 0;
  if (/lampo|campiglia|express trains/i.test(title)) return 1;
  if (/stubbs/i.test(title)) return 2;
  if (/janitor|lost glove/i.test(title)) return 3;
  if (/one second/i.test(title)) return 4;
  if (isPromoShowcase(title)) return 99;
  return 10;
}

const ANIMAL_TITLE_RE =
  /\b(lynx|cat|cats|kitten|dog|dogs|puppy|mutt|lampo|stubbs|pet|pets|horse|stallion|lion|elephant|penguin|monkey|panda|rabbit|bunny|frog|wolf|dragon|animal|fox|bear|bird)\b/i;
const HUMAN_STORY_TITLE_RE =
  /\b(stranger|grocer|groceries|note|handwritten|wallet|waitress|cashier|neighbor|mom|dad|father|mother|grandma|grandpa|teacher|husband|wife|baby|child|kid|toddler|girl|boy|friend|wedding|bakery|coffee|diner|doctor|hospital|kitchen|sink|couch|sofa|janitor|glove|mitten)\b/i;

export function isNonPetHumanStory(title = ''): boolean {
  return HUMAN_STORY_TITLE_RE.test(title) && !ANIMAL_TITLE_RE.test(title);
}

export function getStoryPosterArtwork(title = '', stylePreset = ''): string {
  if (/dindim|penguin|ping[uü]ino|fisherman.*penguin|oil.*penguin/i.test(title)) {
    return penguinPosterImg;
  }
  if (/lynx|lince|adopted the stray|leningrad|stray cat adopts/i.test(title)) return lynxFallbackImg;
  if (/lampo|campiglia|express trains/i.test(title)) return lampoPosterImg;
  if (/\b(dog|dogs|mutt|puppy|puppies|hound|husky|retriever|shepherd|perro|perrito)\b/i.test(title)) {
    return /train|station|italy/i.test(title) ? lampoPosterImg : dogTransformPosterImg;
  }
  if (/stubbs|\b(cat|cats|kitten|kittens|tabby|gato|gatito)\b/i.test(title)) return stubbsPosterImg;
  if (/\b(lion|simba|le[oó]n)\b/i.test(title)) return lionPosterImg;
  if (/\b(elephant|elefante)\b/i.test(title)) return elephantPosterImg;
  if (/\b(monkey|chimp|ape|gorilla|mono)\b/i.test(title)) return monkeyPosterImg;
  if (/\b(panda)\b/i.test(title)) return pandaPosterImg;
  if (/\b(rabbit|bunny|conejo)\b/i.test(title)) return rabbitPosterImg;
  if (/\b(frog|toad|rana|sapo)\b/i.test(title)) return frogPosterImg;
  if (/\b(horse|stallion|mustang|pony|caballo)\b/i.test(title)) return horsePosterImg;
  if (/\b(dragon|drag[oó]n)\b/i.test(title)) return dragonPosterImg;
  if (/\b(detective|noir|mystery|misterio)\b/i.test(title)) return detectivePosterImg;
  if (/\b(robot|inventor|mech)\b/i.test(title)) return robotPosterImg;
  if (/\b(astronaut|space|rocket|espacio)\b/i.test(title)) return astronautPosterImg;
  if (/\b(submarine|submarino|deep sea)\b/i.test(title)) return submarinePosterImg;
  if (/janitor|conserje|glove|mitten|guante/i.test(title)) return janitorFallbackImg;
  if (/diner|midnight.*confession/i.test(title)) return midnightDinerPosterImg;
  if (/doctor|pediatric|checkup/i.test(title)) return doctorChildPosterImg;
  if (/\ber\b|emergency/i.test(title)) return erRushPosterImg;
  if (/stranger|grocer|handwritten note|wallet|waitress|cashier|safe|family|dad|father|mom|mother|toddler|couch|sofa/i.test(title)) {
    return safeHomePosterImg;
  }
  if (/one second|changed everything|safety/i.test(title)) return oneSecondPosterImg;
  const style = stylePreset.toLowerCase();
  if (style.includes('horror') || style.includes('suspense') || style.includes('thriller')) {
    return styleHorrorPosterImg;
  }
  if ((style.includes('pet') || style.includes('skit')) && !isNonPetHumanStory(title)) {
    return stylePetPosterImg;
  }
  if (style.includes('8k') || style.includes('cinema') || style.includes('realism')) {
    return oneSecondPosterImg;
  }
  if (style.includes('anime') || style.includes('cyber')) return styleCyberAnimePosterImg;
  if (style.includes('dark') || style.includes('history')) return styleDarkHistoryPosterImg;
  if (style.includes('storybook') || style.includes('nature') || style.includes('ghibli')) {
    return styleStorybookPosterImg;
  }
  if (style.includes('myth')) return styleMythologyPosterImg;
  if (style.includes('block') || style.includes('toy') || style.includes('lego')) {
    return styleBlockWorldPosterImg;
  }
  if (style.includes('pixel')) return stylePixelArtPosterImg;
  return isNonPetHumanStory(title) ? safeHomePosterImg : janitorFallbackImg;
}

export function sortRealShowcases<T extends { title?: string; videoUrl?: string }>(items: T[]): T[] {
  return items
    .filter((item) => !isPromoShowcase(item.title, item.videoUrl))
    .sort((a, b) => rankRealShowcase(a.title) - rankRealShowcase(b.title));
}

/** Crisp pure-SVG LoopReel infinity-reel mark for header & splash */
export const LoopReelBrandMark: React.FC<{ className?: string }> = ({ className = 'w-8 h-8' }) => (
  <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={className}>
    <defs>
      <linearGradient id="lrBrandGrad" x1="4" y1="12" x2="44" y2="36" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#E06D53" />
        <stop offset="100%" stopColor="#D97757" />
      </linearGradient>
    </defs>
    <rect width="48" height="48" rx="13" fill="#171920" stroke="#262934" strokeWidth="1.5" />
    <path
      d="M15.2 16.5C10.9 16.5 8 19.8 8 24C8 28.2 10.9 31.5 15.2 31.5C20 31.5 22.8 26.8 24 24C25.2 21.2 28 16.5 32.8 16.5C37.1 16.5 40 19.8 40 24C40 28.2 37.1 31.5 32.8 31.5C28 31.5 25.2 26.8 24 24C22.8 21.2 20 16.5 15.2 16.5Z"
      stroke="url(#lrBrandGrad)"
      strokeWidth="3.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <circle cx="24" cy="24" r="6.2" fill="#0D0E12" stroke="#E06D53" strokeWidth="1.5" />
    <path d="M22.3 21.1L27.2 24L22.3 26.9V21.1Z" fill="#F5F5F7" />
  </svg>
);

/**
 * Visible 1.6s animated "Loop + Reel" opening splash.
 * Triggers strictly AFTER React hydration via useEffect so it is never hidden behind iframe load.
 * Plays once per session, dismisses immediately on tap, and replays on demand via 'loopreel:replay-intro'.
 */
export const LoopReelSplash: React.FC = () => {
  const { copy } = useAppLanguage();
  const [phase, setPhase] = useState<'hidden' | 'showing' | 'fading'>('hidden');
  const [playNonce, setPlayNonce] = useState(0);
  const fadeTimerRef = useRef<number | null>(null);
  const doneTimerRef = useRef<number | null>(null);

  const clearTimers = () => {
    if (fadeTimerRef.current) {
      window.clearTimeout(fadeTimerRef.current);
      fadeTimerRef.current = null;
    }
    if (doneTimerRef.current) {
      window.clearTimeout(doneTimerRef.current);
      doneTimerRef.current = null;
    }
  };

  const dismissNow = () => {
    clearTimers();
    setPhase('fading');
    doneTimerRef.current = window.setTimeout(() => {
      setPhase('hidden');
    }, 220);
  };

  const startPlayback = () => {
    clearTimers();
    setPlayNonce((n) => n + 1);
    setPhase('showing');
    fadeTimerRef.current = window.setTimeout(() => {
      setPhase('fading');
    }, 1320);
    doneTimerRef.current = window.setTimeout(() => {
      setPhase('hidden');
    }, 1600);
  };

  // Skip auto-blocking splash on first arrival so mobile ad/direct visitors see the hero & Free Video CTA at 0ms.
  // Users can still replay the animated intro anytime via More -> Replay Intro ('loopreel:replay-intro').
  useEffect(() => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore storage errors
    }
    return () => clearTimers();
  }, []);

  useEffect(() => {
    const onReplay = () => {
      startPlayback();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && phase === 'showing') {
        dismissNow();
      }
    };
    window.addEventListener('loopreel:replay-intro', onReplay);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('loopreel:replay-intro', onReplay);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [phase]);

  if (phase === 'hidden') return null;

  return (
    <button
      key={playNonce}
      type="button"
      data-testid="loopreel-opening-splash"
      aria-label="LoopReel Studio intro — tap to enter"
      onClick={dismissNow}
      className={`fixed inset-0 z-[120] flex flex-col items-center justify-center bg-[#0D0E12] px-6 text-center transition-opacity duration-300 cursor-pointer ${
        phase === 'fading' ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="relative flex flex-col items-center">
        <div
          aria-hidden="true"
          className="lr-splash-glow pointer-events-none absolute -top-6 h-40 w-56 rounded-full bg-[#E06D53]/25 blur-3xl"
        />

        <svg viewBox="0 0 220 110" className="relative h-28 w-56 sm:h-32 sm:w-64" fill="none">
          <defs>
            <linearGradient id="lrSplashStroke" x1="16" y1="30" x2="204" y2="80" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#E06D53" />
              <stop offset="50%" stopColor="#E78469" />
              <stop offset="100%" stopColor="#D97757" />
            </linearGradient>
            <filter id="lrSplashSoftGlow" x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="3.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          <path
            d="M58 24C35 24 22 38 22 55C22 72 35 86 58 86C84 86 99 68 110 55C121 42 136 24 162 24C185 24 198 38 198 55C198 72 185 86 162 86C136 86 121 68 110 55C99 42 84 24 58 24Z"
            stroke="#262934"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          <path
            d="M58 24C35 24 22 38 22 55C22 72 35 86 58 86C84 86 99 68 110 55C121 42 136 24 162 24C185 24 198 38 198 55C198 72 185 86 162 86C136 86 121 68 110 55C99 42 84 24 58 24Z"
            stroke="url(#lrSplashStroke)"
            strokeWidth="7"
            strokeLinecap="round"
            strokeLinejoin="round"
            filter="url(#lrSplashSoftGlow)"
            className="lr-splash-loop"
          />

          <g className="lr-splash-emblem">
            <circle cx="110" cy="55" r="22" fill="#171920" stroke="#E06D53" strokeWidth="2.4" />
            <circle cx="110" cy="55" r="16" stroke="#262934" strokeWidth="1.2" strokeDasharray="3 3" />
            <path d="M105 46.5L119 55L105 63.5V46.5Z" fill="#F5F5F7" />
          </g>
        </svg>

        <div className="lr-splash-wordmark mt-4 space-y-1.5">
          <div className="text-[28px] font-black tracking-tight text-[#F5F5F7]">
            Loop<span className="text-[#E06D53]">Reel</span>
          </div>
          <p className="text-base font-medium text-[#9CA3AF]">{copy.splashTagline}</p>
        </div>
      </div>
    </button>
  );
};

/**
 * Exciting, 100% honest, actionable "Your 1 Free 60s AI Story Reel Pass" modal
 * triggered by the top-right `1 Free Video` pill.
 */
export const FreeStoryPassModal: React.FC<{
  open: boolean;
  isSignedIn: boolean;
  freeTrialUsed?: boolean;
  onClose: () => void;
  onBuildNow: () => void;
  onSignInClaim: () => void;
}> = ({ open, isSignedIn, freeTrialUsed = false, onClose, onBuildNow, onSignInClaim }) => {
  const { copy, lang } = useAppLanguage();
  const isEs = lang === 'es';

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid="free-story-pass-modal"
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={isEs ? 'Tu Pase de 1 Reel IA Gratis de 60s' : 'Your 1 Free 60s AI Story Reel Pass'}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up relative w-full max-w-md rounded-3xl border border-[#262934] bg-[#171920] p-6 shadow-2xl space-y-4"
      >
        <button
          type="button"
          aria-label={copy.lumi.close}
          onClick={onClose}
          className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#E06D53]/45 bg-[#E06D53]/14 px-3 py-1 text-xs font-semibold text-[#E06D53]">
          <Sparkles className="h-3.5 w-3.5" />
          <span>{isEs ? '$0.00 · Sin Tarjeta Requerida' : '$0.00 · No Credit Card Required'}</span>
        </div>

        <h2 className="pr-8 text-[22px] font-bold leading-snug text-[#F5F5F7]">
          {isEs ? 'Tu Pase de 1 Reel IA Gratis de 60s' : 'Your 1 Free 60s AI Story Reel Pass'}
        </h2>

        {/* Included Free Card */}
        <div className="rounded-2xl border border-[#E06D53]/35 bg-[#0D0E12] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-bold text-[#F5F5F7]">
              {isEs ? 'Incluido Gratis ($0.00, sin tarjeta)' : 'Included Free ($0.00, no card required)'}
            </span>
            <span className="rounded-full bg-[#E06D53]/18 px-2.5 py-0.5 text-xs font-semibold text-[#E06D53]">
              {isEs ? (freeTrialUsed ? 'Usado' : 'Listo') : freeTrialUsed ? 'Used' : 'Ready'}
            </span>
          </div>
          <p className="text-sm leading-relaxed text-[#F5F5F7]">
            {isEs ? (
              <>
                1 <strong>Reel IA de 60s 1080×1920</strong> completo —{' '}
                <span className="text-[#9CA3AF]">
                  Escenas IA + Movimiento de Cámara Suave + Voz IA + Subtítulos Llamativos
                </span>{' '}
                (nuestro motor viral exacto).
              </>
            ) : (
              <>
                1 complete <strong>60s 1080×1920 AI Story Reel</strong> —{' '}
                <span className="text-[#9CA3AF]">
                  AI Story Scenes + Smooth Camera Motion + AI Voiceover + Bold Captions
                </span>{' '}
                (our exact viral story engine).
              </>
            )}
          </p>
          <ul className="space-y-1.5 pt-1 text-sm text-[#9CA3AF]">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E06D53]" />
              <span>
                {isEs
                  ? 'Crea y mira la vista previa animada gratis primero'
                  : 'Build & watch your moving storyboard preview free first'}
              </span>
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E06D53]" />
              <span>
                {isEs
                  ? 'Inicia sesión gratis solo al tocar Descargar MP4 o Subir / Publicar'
                  : 'Sign in free only when you tap Download MP4 or Upload / Post'}
              </span>
            </li>
          </ul>
        </div>

        {/* Transparent Note */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#262934] bg-[#0D0E12]/70 px-3.5 py-3 text-xs leading-relaxed text-[#9CA3AF]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#E06D53]" />
          <p>
            {isEs ? (
              <>
                <strong className="text-[#F5F5F7]">Nota transparente:</strong> Video IA Real
                (animación IA completa a 25 cr/escena) es aparte y está disponible en planes de pago o
                con Video IA Real 40s ($9.99).
              </>
            ) : (
              <>
                <strong className="text-[#F5F5F7]">Transparent Note:</strong> True AI Video
                (full-motion AI animation at 25 cr/scene) is separate and available on paid plans or
                Build a 40s True AI Video ($9.99).
              </>
            )}
          </p>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            data-testid="free-pass-build-now-btn"
            onClick={() => {
              onClose();
              onBuildNow();
            }}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-5 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
          >
            <Sparkles className="h-5 w-5" />
            <span>{isEs ? 'Crear Mi Reel Gratis Ahora' : 'Build My Free Story Reel Now'}</span>
          </button>

          {!isSignedIn && (
            <button
              type="button"
              data-testid="free-pass-signin-claim-btn"
              onClick={() => {
                onClose();
                onSignInClaim();
              }}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-5 text-base font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer"
            >
              <span>{isEs ? 'Iniciar Sesión / Reclamar Pase' : 'Sign In / Claim Pass'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

/** Clean scrollable Language Picker bottom sheet */
export const LanguagePickerSheet: React.FC<{
  open: boolean;
  onClose: () => void;
}> = ({ open, onClose }) => {
  const { lang, copy, changeLanguage } = useAppLanguage();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      data-testid="language-picker-sheet"
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.header.language}
      onClick={onClose}
    >
      <div
        className="lr-sheet-up flex max-h-[82dvh] w-full max-w-lg flex-col rounded-t-[28px] border border-[#262934] bg-[#171920] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#262934] sm:hidden" />
        <div className="flex items-start justify-between gap-3 border-b border-[#262934] px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-[20px] font-bold text-[#F5F5F7]">{copy.header.language}</h2>
            <p className="mt-0.5 text-sm text-[#9CA3AF]">{copy.header.languageSub}</p>
          </div>
          <button
            type="button"
            aria-label={copy.lumi.close}
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-3 py-2 pb-8">
          {APP_LANGUAGES.map((item) => {
            const active = item.code === lang;
            return (
              <button
                key={item.code}
                type="button"
                data-testid={`lang-option-${item.code}`}
                onClick={() => {
                  changeLanguage(item.code as AppLangCode);
                  onClose();
                }}
                className={`mb-1 flex min-h-[56px] w-full items-center justify-between rounded-2xl px-4 text-start transition cursor-pointer ${
                  active
                    ? 'border border-[#E06D53]/50 bg-[#E06D53]/12 text-[#F5F5F7]'
                    : 'border border-transparent text-[#F5F5F7] hover:bg-[#1E212B]'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl text-xs font-bold tracking-wider ${
                      active
                        ? 'bg-[#E06D53] text-[#0D0E12]'
                        : 'border border-[#262934] bg-[#0D0E12] text-[#9CA3AF]'
                    }`}
                  >
                    {item.shortCode}
                  </span>
                  <div>
                    <div className="text-base font-semibold text-[#F5F5F7]">{item.nativeName}</div>
                    {item.nativeName !== item.name && (
                      <div className="text-xs text-[#9CA3AF]">{item.name}</div>
                    )}
                  </div>
                </div>
                {active && <Check className="h-5 w-5 shrink-0 text-[#E06D53]" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/** 5-Slot Bottom Thumb Bar: Home | Inspire | Raised Center Create Orb | My Videos | More */
export const PreviewBottomBar: React.FC<{
  section: PreviewSection;
  moreOpen: boolean;
  onHome: () => void;
  onInspire: () => void;
  onCreate: () => void;
  onVideos: () => void;
  onMore: () => void;
}> = ({ section, moreOpen, onHome, onInspire, onCreate, onVideos, onMore }) => {
  const { copy, lang } = useAppLanguage();

  const itemClass = (active: boolean) =>
    `flex min-h-[52px] flex-col items-center justify-center gap-1 rounded-2xl px-1 text-[11px] font-semibold transition cursor-pointer ${
      active ? 'text-[#E06D53]' : 'text-[#9CA3AF] hover:text-[#F5F5F7]'
    }`;

  return (
    <nav
      aria-label={lang === 'ar' ? 'التنقل الرئيسي' : lang === 'es' ? 'Navegación principal' : 'Primary navigation'}
      data-testid="preview-bottom-bar"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[#262934] bg-[#0D0E12]/95 px-2 pb-[calc(env(safe-area-inset-bottom)+8px)] pt-1.5 backdrop-blur-xl"
    >
      <div className="mx-auto grid max-w-xl grid-cols-5 items-end gap-1">
        <button
          type="button"
          data-testid="nav-home"
          onClick={onHome}
          aria-current={section === 'home' && !moreOpen ? 'page' : undefined}
          className={itemClass(section === 'home' && !moreOpen)}
        >
          <Home className="h-5 w-5" />
          <span className="truncate">{copy.tabs.home}</span>
        </button>

        <button
          type="button"
          data-testid="nav-inspire"
          onClick={onInspire}
          aria-current={section === 'inspire' && !moreOpen ? 'page' : undefined}
          className={itemClass(section === 'inspire' && !moreOpen)}
        >
          <Sparkles className="h-5 w-5" />
          <span className="truncate">{copy.tabs.inspire}</span>
        </button>

        <button
          type="button"
          data-testid="nav-create"
          onClick={onCreate}
          className="group -mt-6 flex flex-col items-center justify-center gap-1 text-[11px] font-bold text-[#F5F5F7] cursor-pointer"
        >
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-gradient-to-br from-[#E06D53] to-[#D97757] text-[#F5F5F7] shadow-[0_10px_28px_rgba(224,109,83,0.42)] ring-4 ring-[#0D0E12] transition group-hover:brightness-105 group-active:scale-95">
            <Clapperboard className="h-6 w-6" />
          </span>
          <span className="truncate text-[#F5F5F7]">{copy.tabs.create}</span>
        </button>

        <button
          type="button"
          data-testid="nav-videos"
          onClick={onVideos}
          aria-current={section === 'videos' && !moreOpen ? 'page' : undefined}
          className={itemClass(section === 'videos' && !moreOpen)}
        >
          <Video className="h-5 w-5" />
          <span className="truncate">{copy.tabs.videos}</span>
        </button>

        <button
          type="button"
          data-testid="nav-more"
          onClick={onMore}
          aria-expanded={moreOpen}
          className={itemClass(moreOpen)}
        >
          <MoreHorizontal className="h-5 w-5" />
          <span className="truncate">{copy.tabs.more}</span>
        </button>
      </div>
    </nav>
  );
};

/** Setra-style spacious More Bottom Sheet */
export const PreviewMoreDrawer: React.FC<{
  open: boolean;
  isVerifiedOwner: boolean;
  onClose: () => void;
  onPricing: () => void;
  onTransform: () => void;
  onTrueAiVideo: () => void;
  onInvite: () => void;
  onAutopilot: () => void;
  onClassicEditor: () => void;
  onSettings: () => void;
  onConnections: () => void;
  onSendFeedback?: () => void;
  onResetLumiPosition?: () => void;
}> = ({
  open,
  isVerifiedOwner,
  onClose,
  onPricing,
  onTransform,
  onTrueAiVideo,
  onInvite,
  onAutopilot,
  onClassicEditor,
  onSettings,
  onConnections,
  onSendFeedback,
  onResetLumiPosition,
}) => {
  const { copy, lang } = useAppLanguage();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const openLumi = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('loopreel:open-lumi'));
  };

  const resetLumi = (e: React.MouseEvent) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('loopreel:reset-lumi-pos'));
    onResetLumiPosition?.();
    onClose();
  };

  const openFeedback = () => {
    onClose();
    if (onSendFeedback) {
      onSendFeedback();
    } else {
      window.dispatchEvent(new CustomEvent('loopreel:open-feedback'));
    }
  };

  const replayIntro = () => {
    onClose();
    window.dispatchEvent(new CustomEvent('loopreel:replay-intro'));
  };

  const rows = [
    {
      id: 'pricing',
      icon: Crown,
      label: copy.more.proCreditsTitle,
      detail: copy.more.proCreditsSub,
      onClick: onPricing,
    },
    {
      id: 'transform',
      icon: ImagePlus,
      label: copy.more.transformTitle,
      detail: copy.more.transformSub,
      onClick: onTransform,
    },
    {
      id: 'true-ai',
      icon: Film,
      label: copy.more.trueAiTitle,
      detail: copy.more.trueAiSub,
      onClick: onTrueAiVideo,
    },
    {
      id: 'invite',
      icon: Gift,
      label: copy.more.inviteTitle,
      detail: copy.more.inviteSub,
      onClick: onInvite,
    },
    ...(isVerifiedOwner
      ? [
          {
            id: 'autopilot',
            icon: Sparkles,
            label: copy.more.autopilotTitle,
            detail: copy.more.autopilotSub,
            onClick: onAutopilot,
          },
        ]
      : []),
  ];

  return (
    <div
      data-testid="preview-more-drawer"
      className="fixed inset-0 z-[95] flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.more.title}
      onClick={onClose}
    >
      <div
        className="lr-sheet-up flex max-h-[86dvh] w-full max-w-xl flex-col rounded-t-[28px] border border-[#262934] bg-[#171920] shadow-2xl sm:rounded-[28px]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mt-3 h-1 w-10 rounded-full bg-[#262934] sm:hidden" />
        <div className="flex items-center justify-between border-b border-[#262934] px-5 py-4">
          <h2 className="text-[22px] font-bold text-[#F5F5F7]">{copy.more.title}</h2>
          <button
            type="button"
            aria-label={copy.lumi.close}
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-1.5 overflow-y-auto p-4 pb-10">
          {rows.map((row) => {
            const Icon = row.icon;
            return (
              <button
                key={row.id}
                type="button"
                data-testid={`more-row-${row.id}`}
                onClick={() => {
                  onClose();
                  row.onClick();
                }}
                className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-[#F5F5F7]">{row.label}</span>
                  <span className="block text-sm text-[#9CA3AF]">{row.detail}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
              </button>
            );
          })}

          {/* Ask Lumi + Reset Lumi Position */}
          <div className="rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 p-1">
            <button
              type="button"
              data-testid="more-row-ask-lumi"
              onClick={openLumi}
              className="flex min-h-[58px] w-full items-center gap-3.5 rounded-xl px-3 py-2.5 text-start transition hover:bg-[#1E212B] cursor-pointer"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
                <Sparkles className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-[#F5F5F7]">
                  {copy.more.askLumiTitle}
                </span>
                <span className="block text-sm text-[#9CA3AF]">{copy.more.askLumiSub}</span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
            </button>
            <div className="border-t border-[#262934]/70 px-3 py-2">
              <button
                type="button"
                data-testid="more-reset-lumi-pos"
                onClick={resetLumi}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#262934] bg-[#171920] px-3.5 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer"
              >
                <RotateCcw className="h-4 w-4 text-[#E06D53]" />
                <span>{copy.more.resetLumiPos}</span>
              </button>
            </div>
          </div>

          {/* Send Feedback */}
          <button
            type="button"
            data-testid="more-row-send-feedback"
            onClick={openFeedback}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
              <MessageSquare className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[#F5F5F7]">
                {copy.more.sendFeedbackTitle}
              </span>
              <span className="block text-sm text-[#9CA3AF]">{copy.more.sendFeedbackSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
          </button>

          {/* Optional Classic Editor */}
          <button
            type="button"
            data-testid="more-row-classic-editor"
            onClick={() => {
              onClose();
              onClassicEditor();
            }}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E212B] text-[#9CA3AF]">
              <SlidersHorizontal className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[#F5F5F7]">
                {copy.more.classicEditorTitle}
              </span>
              <span className="block text-sm text-[#9CA3AF]">{copy.more.classicEditorSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
          </button>

          {/* Connections & Webhooks (Owner only) */}
          {isVerifiedOwner && (
            <button
              type="button"
              data-testid="more-row-connections"
              onClick={() => {
                onClose();
                onConnections();
              }}
              className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
                <Link2 className="h-5 w-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-base font-semibold text-[#F5F5F7]">
                  {lang === 'es' ? 'Conexiones y Webhooks' : 'Connections & Webhooks'}
                </span>
                <span className="block text-sm text-[#9CA3AF]">
                  {lang === 'es'
                    ? 'TikTok, YouTube, Instagram, Make y Zapier'
                    : 'TikTok, YouTube, Instagram, Make & Zapier'}
                </span>
              </span>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
            </button>
          )}

          {/* Settings & Legal */}
          <button
            type="button"
            data-testid="more-row-settings"
            onClick={() => {
              onClose();
              onSettings();
            }}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E212B] text-[#9CA3AF]">
              <Settings className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[#F5F5F7]">
                {copy.more.settingsTitle}
              </span>
              <span className="block text-sm text-[#9CA3AF]">{copy.more.settingsSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
          </button>

          {/* Replay Intro */}
          <button
            type="button"
            data-testid="more-row-replay-intro"
            onClick={replayIntro}
            className="flex min-h-[60px] w-full items-center gap-3.5 rounded-2xl border border-[#262934]/80 bg-[#0D0E12]/60 px-4 py-3 text-start transition hover:border-[#E06D53]/45 hover:bg-[#1E212B] cursor-pointer"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/14 text-[#E06D53]">
              <Play className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-[#F5F5F7]">
                {copy.more.replayIntroTitle}
              </span>
              <span className="block text-sm text-[#9CA3AF]">{copy.more.replayIntroSub}</span>
            </span>
            <ChevronRight className="h-5 w-5 shrink-0 text-[#9CA3AF]" />
          </button>
        </div>
      </div>
    </div>
  );
};

/** Fullscreen / centered vertical story preview lightbox for Quick Start & Inspire cards */
export const StoryPreviewLightbox: React.FC<{
  story: PreviewShowcase | null;
  ctaLabel: string;
  onClose: () => void;
  onUseStory: (story: PreviewShowcase) => void;
}> = ({ story, ctaLabel, onClose, onUseStory }) => {
  const { copy } = useAppLanguage();
  const lightboxVideoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    if (!story) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [story, onClose]);

  useEffect(() => {
    if (!story?.videoUrl) return;
    const vid = lightboxVideoRef.current;
    if (!vid) return;
    const playPromise = vid.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        // Strict iOS Safari / mobile autoplay policy fallback: retry muted so playback never freezes
        vid.muted = true;
        void vid.play().catch(() => {});
      });
    }
  }, [story?.videoUrl]);

  if (!story) return null;

  const fallbackArtwork = getStoryPosterArtwork(story.title);
  const posterSrc = story.coverUrl || fallbackArtwork;

  return (
    <div
      data-testid="story-preview-lightbox"
      className="fixed inset-0 z-[115] flex items-end justify-center bg-black/88 p-2 backdrop-blur-md sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={story.title}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="lr-sheet-up relative flex max-h-[94dvh] w-full max-w-[420px] flex-col overflow-hidden rounded-[28px] border border-[#262934] bg-[#171920] shadow-2xl"
      >
        {/* Vertical 9:16 Media Stage */}
        <div className="relative aspect-[9/14] max-h-[66dvh] w-full overflow-hidden bg-[#0D0E12]">
          {story.videoUrl ? (
            <video
              ref={lightboxVideoRef}
              key={story.videoUrl}
              src={story.videoUrl}
              poster={posterSrc}
              autoPlay
              controls
              playsInline
              controlsList="nodownload"
              disablePictureInPicture
              onContextMenu={(e) => e.preventDefault()}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={posterSrc}
              alt={story.title}
              onError={(e) => {
                const img = e.currentTarget;
                if (img.src !== fallbackArtwork) img.src = fallbackArtwork;
              }}
              className="lr-ken-burns h-full w-full object-cover"
            />
          )}

          {/* Top overlay bar: badge + close */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 bg-gradient-to-b from-[#0D0E12]/80 to-transparent p-3.5">
            {story.label ? (
              <span className="rounded-full border border-[#262934] bg-[#0D0E12]/85 px-3 py-1 text-xs font-semibold text-[#F5F5F7] backdrop-blur-md">
                {story.label}
              </span>
            ) : (
              <span />
            )}
            <button
              type="button"
              data-testid="lightbox-close-btn"
              aria-label={copy.lumi.close}
              onClick={onClose}
              className="pointer-events-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/85 text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Bottom Info + Floating Remix CTA */}
        <div className="space-y-3.5 p-4 sm:p-5">
          <div className="space-y-1">
            <h2 className="line-clamp-2 text-[18px] font-bold leading-snug text-[#F5F5F7]">
              {story.title}
            </h2>
            {story.subtitle && (
              <p className="line-clamp-2 text-sm leading-relaxed text-[#9CA3AF]">
                {story.subtitle}
              </p>
            )}
          </div>

          <button
            type="button"
            data-testid="lightbox-remix-btn"
            onClick={() => {
              onClose();
              onUseStory(story);
            }}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-5 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/25 transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
          >
            <Sparkles className="h-5 w-5 shrink-0" />
            <span>{ctaLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

/** Inspire Tab: Lynx & Stray Kitten ALWAYS Card #1, full-bleed 3D Pixar posters on every card */
export const InspireSection: React.FC<{
  showcases: PreviewShowcase[];
  onUseStory: (story: PreviewShowcase) => void;
}> = ({ showcases, onUseStory }) => {
  const { copy, lang } = useAppLanguage();
  const [expandedStory, setExpandedStory] = useState<PreviewShowcase | null>(null);

  const items = useMemo(() => {
    const localized =
      lang === 'es'
        ? {
            heroLabel: 'Héroe Animal Real',
            pixarLabel: 'Historia 3D Pixar',
            lynxTitle: 'Adoptó oficialmente al gatito callejero — el lince del zoológico de Leningrado',
            lynxSub: 'Un gatito helado entró al recinto de un lince—y el depredador se negó a soltarlo',
            lampoTitle: 'Lampo: El perro callejero que viajó solo en tren por Italia 8 años (1953–1961)',
            lampoSub: 'Cada mañana a las 7:15 AM subía al tren en Campiglia Marittima—y nunca perdía su parada',
            stubbsTitle: 'Alcalde Stubbs, el gato que gobernó un pueblo durante 20 años',
            stubbsSub: 'Los vecinos de Talkeetna, Alaska, eligieron a un gatito naranja y lo reelegían cada año',
            janitorTitle: 'El conserje que nunca tiró un guante perdido',
            janitorSub: 'Durante 20 inviernos lavó y guardó cada guante perdido—hasta la noche de graduación',
          }
        : lang === 'ar'
          ? {
              heroLabel: 'بطل حيواني حقيقي',
              pixarLabel: 'قصة 3D بيكسار',
              lynxTitle: 'تبنّت القطة الضالة رسمياً — وشق حديقة لينينغراد والقطة الصغيرة',
              lynxSub: 'تسللت قطة صغيرة متجمدة إلى قفص الوشق—فرفضت الوشق تركها تغادر',
              lampoTitle: 'لامبو: الكلب الضال الذي ركب قطارات إيطاليا وحده لثماني سنوات (1953–1961)',
              lampoSub: 'كل صباح الساعة 7:15 كان يركب القطار السريع في إيطاليا ولا يفوّت محطته أبداً',
              stubbsTitle: 'العمدة ستابس، القطة التي أدارت بلدة في ألاسكا 20 عاماً',
              stubbsSub: 'صوّت سكان تالكيتنا لقط برتقالي وظل عمدتهم لعقدين كاملين',
              janitorTitle: 'العامل الذي لم يتخلّ أبداً عن قفاز ضائع',
              janitorSub: 'طوال 20 شتاءً غسل واحتفظ بكل قفاز مفقود حتى ليلة التخرج',
            }
          : null;

    const curatedStories: PreviewShowcase[] = [
      {
        id: LYNX_STRAY_KITTEN_STORY.id,
        label: localized?.heroLabel || LYNX_STRAY_KITTEN_STORY.label,
        title: localized?.lynxTitle || LYNX_STRAY_KITTEN_STORY.title,
        subtitle: localized?.lynxSub || LYNX_STRAY_KITTEN_STORY.subtitle,
        videoUrl: LYNX_STRAY_KITTEN_STORY.videoUrl,
        coverUrl: LYNX_STRAY_KITTEN_STORY.coverUrl,
        style: '3d pixar',
      },
      {
        id: LAMPO_TRAIN_DOG_STORY.id,
        label: localized?.heroLabel || LAMPO_TRAIN_DOG_STORY.label,
        title: localized?.lampoTitle || LAMPO_TRAIN_DOG_STORY.title,
        subtitle: localized?.lampoSub || LAMPO_TRAIN_DOG_STORY.subtitle,
        coverUrl: LAMPO_TRAIN_DOG_STORY.coverUrl,
        style: '3d pixar',
      },
      {
        id: 'mayor-stubbs',
        label: localized?.heroLabel || 'True Animal Hero',
        title: localized?.stubbsTitle || 'Mayor Stubbs, the cat who ran a town for 20 years',
        subtitle:
          localized?.stubbsSub ||
          'Residents of Talkeetna, Alaska wrote in an orange tabby kitten—and re-elected him for two decades',
        coverUrl: stubbsPosterImg,
        style: 'pet skit',
      },
      {
        id: JANITOR_GLOVE_STORY.id,
        label: localized?.pixarLabel || JANITOR_GLOVE_STORY.label,
        title: localized?.janitorTitle || JANITOR_GLOVE_STORY.title,
        subtitle: localized?.janitorSub || JANITOR_GLOVE_STORY.subtitle,
        videoUrl: JANITOR_GLOVE_STORY.videoUrl,
        coverUrl: JANITOR_GLOVE_STORY.coverUrl,
        style: '3d pixar',
      },
    ];

    const real = sortRealShowcases(showcases);
    const merged: PreviewShowcase[] = curatedStories.map((story) => {
      const rank = rankRealShowcase(story.title);
      const match = real.find((item) => rankRealShowcase(item.title) === rank);
      return {
        id: story.id,
        label: story.label,
        title: story.title,
        subtitle: story.subtitle,
        videoUrl: story.videoUrl || match?.videoUrl || undefined,
        coverUrl: story.coverUrl || match?.coverUrl || getStoryPosterArtwork(story.title),
        style: story.style || match?.style,
      };
    });

    for (const extra of real) {
      const rank = rankRealShowcase(extra.title);
      if (rank >= 4) {
        merged.push({
          ...extra,
          coverUrl: extra.coverUrl || getStoryPosterArtwork(extra.title),
        });
      }
    }

    return merged;
  }, [showcases, lang]);

  return (
    <section
      data-testid="inspire-section"
      className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6"
    >
      <div className="mb-5 space-y-1">
        <h1 className="text-[24px] font-bold tracking-tight text-[#F5F5F7]">{copy.inspire.title}</h1>
        <p className="text-base text-[#9CA3AF]">{copy.inspire.subtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item, idx) => {
          const fallbackArtwork = getStoryPosterArtwork(item.title);
          const posterSrc = item.coverUrl || fallbackArtwork;
          const cardLabel = idx === 0 && item.label ? `#1 · ${item.label}` : item.label;
          return (
            <article
              key={item.id}
              data-testid={`inspire-card-${idx}`}
              className="flex flex-col overflow-hidden rounded-3xl border border-[#262934] bg-[#171920]"
            >
              <div className="group relative aspect-[9/12] w-full overflow-hidden bg-[#0D0E12]">
                <button
                  type="button"
                  data-testid={`inspire-expand-${item.id}`}
                  aria-label={lang === 'es' ? `Ver ${item.title} en pantalla completa` : `Watch ${item.title} fullscreen`}
                  onClick={() => setExpandedStory({ ...item, label: cardLabel })}
                  className="relative block h-full w-full text-start cursor-pointer"
                >
                  <img
                    src={posterSrc}
                    alt={item.title}
                    onError={(e) => {
                      const img = e.currentTarget;
                      if (img.src !== fallbackArtwork) img.src = fallbackArtwork;
                    }}
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D0E12]/85 to-transparent" />
                  {cardLabel && (
                    <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-[#262934] bg-[#0D0E12]/80 px-3 py-1 text-xs font-semibold text-[#F5F5F7] backdrop-blur-md">
                      {cardLabel}
                    </span>
                  )}
                  <span className="pointer-events-none absolute right-3 top-3 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/78 text-[#F5F5F7] backdrop-blur-md transition group-hover:border-[#E06D53]">
                    <Maximize2 className="h-4 w-4" />
                  </span>
                  {item.videoUrl && (
                    <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                      <span className="flex h-14 w-14 items-center justify-center rounded-full border border-white/20 bg-[#0D0E12]/75 text-[#F5F5F7] shadow-xl backdrop-blur-md transition group-hover:scale-105 group-hover:bg-[#E06D53]">
                        <Play className="ml-0.5 h-6 w-6 fill-current" />
                      </span>
                    </span>
                  )}
                </button>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div className="space-y-1.5">
                  <h2 className="line-clamp-3 text-base font-semibold leading-snug text-[#F5F5F7]">
                    {item.title}
                  </h2>
                  {item.subtitle && (
                    <p className="line-clamp-2 text-sm leading-relaxed text-[#9CA3AF]">
                      {item.subtitle}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  data-testid={`inspire-use-${item.id}`}
                  onClick={() => onUseStory(item)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 text-base font-semibold text-[#F5F5F7] transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
                >
                  <Sparkles className="h-4 w-4 shrink-0" />
                  <span>{copy.inspire.useThisStory}</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <StoryPreviewLightbox
        story={expandedStory}
        ctaLabel={copy.inspire.useThisStory}
        onClose={() => setExpandedStory(null)}
        onUseStory={onUseStory}
      />
    </section>
  );
};

/** My Videos Tab: Complete Post-Ready Kit with 5 working 1-tap actions */
const SafePosterVideo: React.FC<{
  src: string;
  coverUrl?: string;
  title: string;
  style?: string;
  isSignedIn: boolean;
  autoPlay?: boolean;
  forceBroken?: boolean;
  className?: string;
}> = ({
  src,
  coverUrl,
  title,
  style,
  isSignedIn,
  autoPlay = false,
  forceBroken = false,
  className,
}) => {
  const fallbackPoster = getStoryPosterArtwork(title, style);
  const [posterUrl, setPosterUrl] = useState<string>(() => coverUrl || fallbackPoster);
  const [videoError, setVideoError] = useState(false);

  useEffect(() => {
    setVideoError(false);
    const candidate = (coverUrl || '').trim();
    if (
      !candidate ||
      candidate.includes('/assets/promo/') ||
      (forceBroken && candidate.includes('/api/renders/'))
    ) {
      setPosterUrl(fallbackPoster);
      return;
    }
    setPosterUrl(candidate);
    let cancelled = false;
    const probe = new Image();
    probe.onerror = () => {
      if (!cancelled) setPosterUrl(fallbackPoster);
    };
    probe.src = candidate;
    return () => {
      cancelled = true;
    };
  }, [coverUrl, fallbackPoster, forceBroken, src]);

  if (forceBroken || videoError || !src) {
    return (
      <img
        src={posterUrl || fallbackPoster}
        alt={title}
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src !== fallbackPoster) img.src = fallbackPoster;
        }}
        className={className}
      />
    );
  }

  return (
    <div className="relative h-full w-full overflow-hidden">
      <img
        src={posterUrl || fallbackPoster}
        alt=""
        aria-hidden="true"
        onError={(e) => {
          const img = e.currentTarget;
          if (img.src !== fallbackPoster) img.src = fallbackPoster;
        }}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
      <video
        src={src}
        poster={posterUrl}
        controls
        autoPlay={autoPlay}
        playsInline
        preload="metadata"
        onError={() => setVideoError(true)}
        controlsList={!isSignedIn ? 'nodownload noplaybackrate' : undefined}
        disablePictureInPicture={!isSignedIn}
        className={`relative z-10 ${className || ''}`}
      />
    </div>
  );
};

export const MyVideosSection: React.FC<{
  videos: PreviewVideoItem[];
  draftPreview?: InstantStoryPreview | null;
  savedDrafts?: InstantStoryPreview[];
  totalLibraryCount?: number;
  isSignedIn: boolean;
  onCreate: () => void;
  onOpenLibrary: () => void;
  onRemix: (video: PreviewVideoItem) => void;
  onResumeDraft?: (draft: InstantStoryPreview) => void;
  onExportDraft?: (draft: InstantStoryPreview) => void;
  onRequireSignIn: (video: PreviewVideoItem) => void;
  onToast: (message: string, type?: 'success' | 'info' | 'error') => void;
}> = ({
  videos,
  draftPreview,
  savedDrafts = [],
  totalLibraryCount,
  isSignedIn,
  onCreate,
  onOpenLibrary,
  onRemix,
  onResumeDraft,
  onExportDraft,
  onRequireSignIn,
  onToast,
}) => {
  const { copy, ui, lang } = useAppLanguage();
  const [openModalVideo, setOpenModalVideo] = useState<PreviewVideoItem | null>(null);
  const [mediaStatusMap, setMediaStatusMap] = useState<Record<string, MediaAvailabilityResult>>({});

  const visibleVideos = useMemo(() => {
    const seenUrls = new Set<string>();
    const seenTitles = new Set<string>();
    const deduped: PreviewVideoItem[] = [];
    for (const v of videos) {
      if (isPromoShowcase(v.title, v.videoUrl)) continue;
      const urlKey = (v.videoUrl || '').trim();
      const titleKey = normalizeDraftTitleKey(v.title);
      if ((urlKey && seenUrls.has(urlKey)) || (titleKey && seenTitles.has(titleKey))) {
        continue;
      }
      if (urlKey) seenUrls.add(urlKey);
      if (titleKey) seenTitles.add(titleKey);
      deduped.push(v);
    }
    return deduped;
  }, [videos]);

  useEffect(() => {
    const urls = visibleVideos
      .map((v) => (v.videoUrl || '').trim())
      .filter((u) => Boolean(u && !u.includes('/assets/promo/')));
    if (urls.length === 0) {
      setMediaStatusMap({});
      return;
    }
    let cancelled = false;
    void checkMediaBatch(urls).then((res) => {
      if (!cancelled) setMediaStatusMap(res);
    });
    return () => {
      cancelled = true;
    };
  }, [visibleVideos]);

  const visibleDrafts = useMemo(() => {
    const renderedTitles = new Set(
      visibleVideos.map((v) => normalizeDraftTitleKey(v.title)).filter(Boolean)
    );
    const seenDraftTitles = new Set<string>();
    const list: InstantStoryPreview[] = [];
    const candidates = [draftPreview, ...savedDrafts].filter(
      (d): d is InstantStoryPreview => Boolean(d && d.title)
    );
    for (const d of candidates) {
      if (isPromoShowcase(d.title)) continue;
      const tKey = normalizeDraftTitleKey(d.title);
      if (tKey && (renderedTitles.has(tKey) || seenDraftTitles.has(tKey))) continue;
      if (tKey) seenDraftTitles.add(tKey);
      list.push(d);
    }
    return list;
  }, [draftPreview, savedDrafts, visibleVideos]);

  const displayedTotal = isSignedIn ? visibleVideos.length + visibleDrafts.length : 0;
  const resolvedLibraryCount = isSignedIn
    ? typeof totalLibraryCount === 'number'
      ? totalLibraryCount
      : displayedTotal
    : 0;

  const handleCopyCaption = async (video: PreviewVideoItem) => {
    const pack = buildViralCaptionPack({
      title: video.title,
      style: video.style || '3d pixar story',
      durationSec: video.durationSec || 45,
      hasVoiceover: true,
    });
    const ok = await copyTextToClipboard(pack.captionWithHashtags);
    onToast(
      ok ? copy.videos.copiedToast : lang === 'es' ? 'Error al copiar' : 'Copy failed',
      ok ? 'success' : 'error'
    );
  };

  const handleCopyPinned = async (video: PreviewVideoItem) => {
    const pack = buildViralCaptionPack({
      title: video.title,
      style: video.style || '3d pixar story',
      durationSec: video.durationSec || 45,
      hasVoiceover: true,
    });
    const text = video.pinnedComment?.trim() || pack.pinnedComment;
    const ok = await copyTextToClipboard(text);
    onToast(
      ok ? copy.videos.pinnedCopiedToast : lang === 'es' ? 'Error al copiar' : 'Copy failed',
      ok ? 'success' : 'error'
    );
  };

  const handleDownload = (video: PreviewVideoItem) => {
    if (!isSignedIn) {
      onToast(copy.videos.signInToDownloadToast, 'info');
      onRequireSignIn(video);
      return;
    }
    const anchor = document.createElement('a');
    anchor.href = `/api/download-mp4?url=${encodeURIComponent(video.videoUrl)}&filename=${encodeURIComponent(
      `${video.title.slice(0, 40).replace(/[^a-z0-9]+/gi, '_') || 'loopreel_video'}.mp4`
    )}`;
    anchor.download = `${video.title.slice(0, 40).replace(/[^a-z0-9]+/gi, '_') || 'loopreel_video'}.mp4`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  const countLabel = useMemo(() => {
    if (!isSignedIn) {
      return lang === 'ar'
        ? 'يتطلب تسجيل الدخول'
        : lang === 'es'
          ? 'Inicia sesión'
          : 'Sign in required';
    }
    const totalWord =
      displayedTotal === 1 ? 'video' : 'videos';
    if (displayedTotal === 0) {
      return lang === 'es' ? '0 videos' : '0 videos';
    }
    const parts: string[] = [];
    if (visibleVideos.length > 0) {
      parts.push(`${visibleVideos.length} ${visibleVideos.length === 1 ? 'MP4' : 'MP4s'}`);
    }
    if (visibleDrafts.length > 0) {
      parts.push(
        lang === 'es'
          ? `${visibleDrafts.length} ${visibleDrafts.length === 1 ? 'borrador' : 'borradores'}`
          : `${visibleDrafts.length} ${visibleDrafts.length === 1 ? 'draft' : 'drafts'}`
      );
    }
    return `${displayedTotal} ${totalWord} (${parts.join(' · ')})`;
  }, [displayedTotal, isSignedIn, lang, visibleDrafts.length, visibleVideos.length]);

  const guestTriggerVideo: PreviewVideoItem = useMemo(
    () => ({
      title: 'My Videos',
      videoUrl: '',
      style: '3d pixar story',
      caption: '',
    }),
    []
  );

  return (
    <section
      data-testid="my-videos-section"
      className="mx-auto w-full max-w-5xl px-4 pb-32 pt-5 sm:px-6"
    >
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[24px] font-bold tracking-tight text-[#F5F5F7]">
              {copy.videos.title}
            </h1>
            <span
              data-testid="my-videos-count-badge"
              className="rounded-full border border-[#262934] bg-[#171920] px-2.5 py-0.5 text-xs font-semibold text-[#F28B74] tabular-nums"
            >
              {countLabel}
            </span>
          </div>
          <p className="text-base text-[#9CA3AF]">{copy.videos.subtitle}</p>
        </div>
        {isSignedIn && (
          <button
            type="button"
            data-testid="my-videos-full-library-btn"
            onClick={onOpenLibrary}
            className="min-h-[48px] rounded-2xl border border-[#262934] bg-[#171920] px-4 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer"
          >
            {copy.videos.fullLibrary} ({resolvedLibraryCount})
          </button>
        )}
      </div>

      {!isSignedIn ? (
        <div
          data-testid="my-videos-signin-gate"
          className="rounded-3xl border border-[#E06D53]/35 bg-[#171920] p-7 sm:p-9 text-center space-y-4"
        >
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E06D53]/15 text-[#E06D53] border border-[#E06D53]/30">
            <Video className="h-6 w-6" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="text-[20px] font-bold text-[#F5F5F7]">
              {lang === 'ar'
                ? 'سجّل الدخول للوصول إلى فيديوهاتك'
                : lang === 'es'
                  ? 'Inicia sesión para ver Mis Videos'
                  : 'Sign in to access My Videos'}
            </h2>
            <p className="text-sm sm:text-base text-[#9CA3AF]">
              {lang === 'ar'
                ? 'سجّل الدخول مجاناً بجوجل أو البريد الإلكتروني لحفظ مسوداتك وتنزيل ملفات MP4 وإدارة مكتبتك.'
                : lang === 'es'
                  ? 'Inicia sesión gratis con Google o correo para ver tus videos guardados, descargar en MP4 y administrar tu biblioteca. Sin tarjeta.'
                  : 'Sign in free with Google or email to view your saved videos, unlock MP4 downloads, and manage your library. No card required.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              data-testid="my-videos-signin-cta"
              onClick={() => onRequireSignIn(guestTriggerVideo)}
              className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-6 text-base font-semibold text-[#F5F5F7] transition hover:brightness-105 cursor-pointer"
            >
              <span>{copy.header.signIn}</span>
            </button>
            <button
              type="button"
              data-testid="my-videos-create-cta"
              onClick={onCreate}
              className="w-full sm:w-auto inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-5 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
            >
              <Sparkles className="h-4 w-4 text-[#E06D53]" />
              <span>{copy.videos.createFirstCta}</span>
            </button>
          </div>
        </div>
      ) : displayedTotal === 0 ? (
        <div className="rounded-3xl border border-[#262934] bg-[#171920] p-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E06D53]/14 text-[#E06D53]">
            <Video className="h-6 w-6" />
          </div>
          <h2 className="text-[20px] font-bold text-[#F5F5F7]">{copy.videos.emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-base text-[#9CA3AF]">{copy.videos.emptyBody}</p>
          <button
            type="button"
            onClick={onCreate}
            className="mt-5 inline-flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-6 text-base font-semibold text-[#F5F5F7] transition hover:brightness-105 cursor-pointer"
          >
            <Sparkles className="h-5 w-5" />
            <span>{copy.videos.createFirstCta}</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          {visibleDrafts.map((draftItem, dIdx) => {
            const cleanDraft = refreshCuratedStoryBeats(draftItem);
            const draftStoryText = `${cleanDraft.title || ''} ${cleanDraft.idea || ''} ${cleanDraft.scenes?.[0]?.narration || ''}`;
            const hidePetBadge =
              /pet/i.test(cleanDraft.visualStylePreset || '') &&
              !isAnimalStoryText(draftStoryText);
            const isVerifiedLynxDraft = /lynx|lince|adopted the stray|leningrad/i.test(
              draftStoryText
            );
            const draftThumb =
              cleanDraft.scenes?.[0]?.imageUrl?.trim() ||
              (isVerifiedLynxDraft ? lynxFallbackImg : '');
            return (
            <article
              key={`${normalizeDraftTitleKey(cleanDraft.title) || 'draft'}-${dIdx}`}
              data-testid="my-videos-draft-card"
              className="flex flex-col overflow-hidden rounded-3xl border border-[#E06D53]/45 bg-[#171920]"
            >
              <div className="relative aspect-[9/12] w-full overflow-hidden bg-[#1C1F2B]">
                <SceneImageWithFallback
                  src={draftThumb}
                  alt={cleanDraft.title}
                  sceneNumber={1}
                  narration={cleanDraft.scenes[0]?.narration || cleanDraft.title}
                  loading="eager"
                  className="h-full w-full object-cover"
                />
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E12] via-[#0D0E12]/35 to-transparent" />
                <div className="absolute left-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full border border-[#E06D53]/50 bg-[#0D0E12]/85 px-3 py-1 text-xs font-semibold text-[#F5F5F7] backdrop-blur-md">
                  <Sparkles className="h-3.5 w-3.5 text-[#E06D53]" />
                  <span>
                    {cleanDraft.totalDurationSec || 60}s {ui.draftBadgeSuffix} ·{' '}
                    {cleanDraft.scenes.length} {copy.home.sceneLabel}s
                  </span>
                </div>
                <div className="absolute inset-x-4 bottom-4 space-y-1">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#F28B74]">
                    {hidePetBadge
                      ? lang === 'ar'
                        ? 'قصة حقيقية'
                        : lang === 'es'
                          ? 'Historia Real'
                          : 'True Story'
                      : localizeStylePresetLabel(cleanDraft.visualStylePreset, lang)}
                  </div>
                  {cleanDraft.scenes[0]?.narration && (
                    <p className="line-clamp-2 text-sm leading-snug text-[#F5F5F7]/90">
                      “{cleanDraft.scenes[0].narration}”
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <div className="space-y-1">
                  <h2 className="line-clamp-2 text-lg font-bold leading-snug text-[#F5F5F7]">
                    {cleanDraft.title}
                  </h2>
                  <p className="text-xs text-[#9CA3AF]">
                    {ui.draftSubcopy}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid="my-videos-draft-export"
                    onClick={() => onExportDraft?.(cleanDraft)}
                    className="col-span-2 flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 text-sm sm:text-base font-semibold text-[#F5F5F7] transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>
                      {isSignedIn
                        ? ui.draftExportSignedIn
                        : ui.draftExportGuest}
                    </span>
                  </button>

                  <button
                    type="button"
                    data-testid="my-videos-draft-resume"
                    onClick={() => onResumeDraft?.(cleanDraft)}
                    className="col-span-2 flex min-h-[46px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                  >
                    <Play className="h-4 w-4 shrink-0 text-[#E06D53]" />
                    <span>{ui.draftOpenEdit}</span>
                  </button>
                </div>
              </div>
            </article>
            );
          })}
          {visibleVideos.map((video, index) => (
            <article
              key={`${video.videoUrl}-${index}`}
              className="flex flex-col overflow-hidden rounded-3xl border border-[#262934] bg-[#171920]"
            >
              <div
                className={`relative aspect-[9/12] w-full bg-[#0D0E12] ${!isSignedIn ? 'lr-protected' : ''}`}
                onContextMenu={(e) => {
                  if (!isSignedIn) e.preventDefault();
                }}
              >
                <SafePosterVideo
                  src={video.videoUrl}
                  coverUrl={video.coverUrl}
                  title={video.title}
                  style={video.style}
                  isSignedIn={isSignedIn}
                  forceBroken={Boolean(
                    video.videoUrl &&
                      mediaStatusMap[video.videoUrl] &&
                      !mediaStatusMap[video.videoUrl].available
                  )}
                  className="h-full w-full object-cover"
                />
                {!isSignedIn && (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                  >
                    <span className="-rotate-12 select-none text-center text-xs font-bold tracking-[0.18em] text-[#F5F5F7]/25">
                      {copy.home.watermarkOverlay}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-5">
                <h2 className="line-clamp-2 text-lg font-bold leading-snug text-[#F5F5F7]">
                  {video.title}
                </h2>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    data-testid={`my-video-download-${index}`}
                    onClick={() => handleDownload(video)}
                    className="col-span-2 flex min-h-[50px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 text-base font-semibold text-[#F5F5F7] transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
                  >
                    <Download className="h-4 w-4 shrink-0" />
                    <span>{copy.videos.downloadMp4}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`my-video-open-${index}`}
                    onClick={() => setOpenModalVideo(video)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                  >
                    <ExternalLink className="h-4 w-4 shrink-0 text-[#E06D53]" />
                    <span className="truncate">{copy.videos.openVideo}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`my-video-remix-${index}`}
                    onClick={() => onRemix(video)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                  >
                    <RefreshCw className="h-4 w-4 shrink-0 text-[#E06D53]" />
                    <span className="truncate">{copy.videos.remix}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`my-video-caption-${index}`}
                    onClick={() => void handleCopyCaption(video)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                  >
                    <Copy className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                    <span className="truncate">{copy.videos.copyViralCaption}</span>
                  </button>

                  <button
                    type="button"
                    data-testid={`my-video-pinned-${index}`}
                    onClick={() => void handleCopyPinned(video)}
                    className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-3 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                  >
                    <MessageSquareText className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                    <span className="truncate">{copy.videos.copyPinnedComment}</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {openModalVideo && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center bg-black/85 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => setOpenModalVideo(null)}
        >
          <div
            className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#262934] bg-[#171920] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-[#262934] px-4 py-3">
              <p className="truncate text-base font-semibold text-[#F5F5F7]">
                {openModalVideo.title}
              </p>
              <button
                type="button"
                aria-label={copy.lumi.close}
                onClick={() => setOpenModalVideo(null)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div
              className={`relative aspect-[9/14] max-h-[72dvh] w-full bg-[#0D0E12] ${
                !isSignedIn ? 'lr-protected' : ''
              }`}
              onContextMenu={(e) => {
                if (!isSignedIn) e.preventDefault();
              }}
            >
              <SafePosterVideo
                src={openModalVideo.videoUrl}
                coverUrl={openModalVideo.coverUrl}
                title={openModalVideo.title}
                style={openModalVideo.style}
                isSignedIn={isSignedIn}
                autoPlay
                forceBroken={Boolean(
                  openModalVideo.videoUrl &&
                    mediaStatusMap[openModalVideo.videoUrl] &&
                    !mediaStatusMap[openModalVideo.videoUrl].available
                )}
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
