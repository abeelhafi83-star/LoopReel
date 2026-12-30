import React, { useEffect, useState } from 'react';
import { ArrowRight, Pause, Play } from 'lucide-react';
import { CINEMATIC_ASSETS, FilmGrainAndVignette } from './CinematicCardArtwork';

export const HERO_DEMO_IDEA = 'A stranger paid for her groceries...';

interface DemoScene {
  id: string;
  imageUrl: string;
  alt: string;
  captionWords: string[];
  fallbackGradient: string;
  imgClassName: string;
}

const DEMO_SCENES: DemoScene[] = [
  {
    id: 'scene-1',
    imageUrl: CINEMATIC_ASSETS.promoStudioGold,
    alt: 'Vertical 9:16 story video opening scene with golden studio lighting',
    captionWords: ['A', 'STRANGER', 'PAID', 'FOR', 'HER', 'GROCERIES...'],
    fallbackGradient: 'from-amber-950 via-slate-950 to-black',
    imgClassName: 'contrast-[1.08] brightness-[0.9] saturate-[1.02] object-center',
  },
  {
    id: 'scene-2',
    imageUrl: CINEMATIC_ASSETS.promoHoloNight,
    alt: 'Vertical 9:16 story video second scene showing moody dramatic turning point',
    captionWords: ['SHE', 'NEVER', 'EXPECTED', 'WHAT', 'HAPPENED', 'NEXT.'],
    fallbackGradient: 'from-slate-900 via-slate-950 to-black',
    imgClassName: 'contrast-[1.12] brightness-[0.88] saturate-[1.05] object-center',
  },
  {
    id: 'scene-3',
    imageUrl: CINEMATIC_ASSETS.promoCreatorPortrait,
    alt: 'Vertical 9:16 story video payoff scene with warm cinematic portrait lighting',
    captionWords: ['3', 'YEARS', 'LATER,', 'HE', 'WALKED', 'BACK', 'IN.'],
    fallbackGradient: 'from-amber-950/80 via-slate-950 to-black',
    imgClassName: 'contrast-[1.08] brightness-[0.92] saturate-[1.02] object-top',
  },
];

interface HeroBeforeAfterDemoProps {
  onTryExampleIdea: (idea: string) => void;
}

export const HeroBeforeAfterDemo: React.FC<HeroBeforeAfterDemoProps> = ({
  onTryExampleIdea,
}) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [wordIdx, setWordIdx] = useState(1);
  const [isPaused, setIsPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Cycle scenes automatically when motion is allowed and not paused
  useEffect(() => {
    if (reducedMotion || isPaused) return;
    const timer = window.setInterval(() => {
      setSceneIdx((prev) => (prev + 1) % DEMO_SCENES.length);
      setWordIdx(0);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [reducedMotion, isPaused]);

  // Step active caption word highlight in sync with current scene
  useEffect(() => {
    if (reducedMotion || isPaused) return;
    const wordsCount = DEMO_SCENES[sceneIdx].captionWords.length;
    const timer = window.setInterval(() => {
      setWordIdx((prev) => (prev + 1) % wordsCount);
    }, 440);
    return () => window.clearInterval(timer);
  }, [sceneIdx, reducedMotion, isPaused]);

  const activeScene = DEMO_SCENES[sceneIdx];

  return (
    <div
      data-testid="hero-before-after-demo"
      className="w-full max-w-[540px] mx-auto flex items-center justify-center gap-2 sm:gap-4"
    >
      {/* BEFORE: Typed Idea Box */}
      <div className="flex-1 min-w-0 flex flex-col gap-1.5 text-left">
        <span className="text-[11px] font-bold tracking-[0.14em] text-slate-400">
          BEFORE
        </span>
        <button
          type="button"
          data-testid="hero-before-box"
          onClick={() => onTryExampleIdea(HERO_DEMO_IDEA)}
          className="group w-full min-h-[146px] sm:min-h-[188px] rounded-2xl bg-slate-900/95 border border-slate-700/90 hover:border-emerald-400/70 p-3 sm:p-4 flex flex-col justify-between text-left cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          aria-label="Try example idea: A stranger paid for her groceries..."
        >
          <div className="space-y-1.5">
            <div className="text-[10px] sm:text-[11px] font-semibold text-slate-400">
              Your typed idea
            </div>
            <p className="text-sm sm:text-base font-semibold text-white leading-snug">
              &ldquo;{HERO_DEMO_IDEA}&rdquo;
              <span
                aria-hidden="true"
                className="hero-typing-caret inline-block w-[2px] h-3.5 sm:h-4 ml-0.5 align-middle bg-emerald-400"
              />
            </p>
          </div>
          <div className="pt-2 border-t border-slate-800/90 flex items-center justify-between gap-1 text-[10px] sm:text-[11px] text-emerald-300 font-semibold">
            <span className="truncate">1 line of text</span>
            <span className="shrink-0 group-hover:translate-x-0.5 transition-transform">
              Try it →
            </span>
          </div>
        </button>
      </div>

      {/* Clear Arrow Between BEFORE and AFTER */}
      <div
        data-testid="hero-before-after-arrow"
        className="shrink-0 flex flex-col items-center justify-center pt-5 text-emerald-300"
        aria-hidden="true"
      >
        <div className="w-7 h-7 sm:w-9 sm:h-9 rounded-full bg-slate-900 border border-emerald-500/40 flex items-center justify-center">
          <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5" />
        </div>
      </div>

      {/* AFTER: Vertical 9:16 Animated Story Video Preview with Captions */}
      <div className="w-[132px] sm:w-[168px] lg:w-[190px] shrink-0 flex flex-col gap-1.5 text-left">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[11px] font-bold tracking-[0.14em] text-emerald-300">
            AFTER
          </span>
          <span className="text-[10px] font-mono tabular-nums text-slate-400">9:16</span>
        </div>

        <button
          type="button"
          data-testid="hero-after-preview"
          onClick={() => setIsPaused((prev) => !prev)}
          aria-label={isPaused ? 'Resume story video preview' : 'Pause story video preview'}
          className="relative w-full aspect-[9/16] rounded-2xl overflow-hidden bg-slate-900 border border-slate-700/90 hover:border-emerald-400/70 shadow-2xl shadow-black/60 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 text-left group"
        >
          {/* Scene Layers (Existing Local Promo Assets, Zero API Calls) */}
          {DEMO_SCENES.map((scene, idx) => {
            const isActive = idx === sceneIdx;
            const imgFailed = Boolean(failedImages[scene.id]);
            return (
              <div
                key={scene.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-opacity duration-500 ${
                  isActive ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {imgFailed ? (
                  <div
                    className={`w-full h-full bg-gradient-to-b ${scene.fallbackGradient}`}
                  />
                ) : (
                  <img
                    src={scene.imageUrl}
                    alt={scene.alt}
                    referrerPolicy="no-referrer"
                    loading={idx === 0 ? 'eager' : 'lazy'}
                    decoding="async"
                    onError={() =>
                      setFailedImages((prev) => ({ ...prev, [scene.id]: true }))
                    }
                    className={`w-full h-full object-cover ${scene.imgClassName} ${
                      isActive && !isPaused && !reducedMotion ? 'hero-ken-burns' : ''
                    }`}
                  />
                )}
              </div>
            );
          })}

          {/* Subtle Film Grain + Radial Lens Vignette + Measured Contrast Scrim */}
          <FilmGrainAndVignette grainOpacity={0.075} />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/28 to-black/32 pointer-events-none"
          />

          {/* Top 3-Scene Story Timeline Bar */}
          <div
            aria-hidden="true"
            className="absolute top-2 inset-x-2 flex items-center gap-1 pointer-events-none"
          >
            {DEMO_SCENES.map((scene, idx) => (
              <div
                key={scene.id}
                className="flex-1 h-[3px] rounded-full bg-white/25 overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-opacity duration-300 ${
                    idx <= sceneIdx ? 'bg-amber-300 opacity-100' : 'opacity-0'
                  }`}
                />
              </div>
            ))}
          </div>

          {/* Subtle Pause/Play Affordance on Pause or Hover */}
          <div
            className={`absolute top-4 right-2 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center transition-opacity ${
              isPaused ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
            }`}
          >
            {isPaused ? (
              <Play className="w-3 h-3 fill-current" />
            ) : (
              <Pause className="w-3 h-3" />
            )}
          </div>

          {/* Vertical Kinetic Captions Overlay */}
          <div
            data-testid="hero-after-captions"
            className="absolute inset-x-2 bottom-2.5 sm:bottom-3.5 text-center pointer-events-none"
          >
            <p className="font-caption-impact flex flex-wrap items-center justify-center gap-x-1 gap-y-0.5 text-[13px] sm:text-[15px] lg:text-[17px] leading-[1.12] tracking-wide uppercase drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
              {activeScene.captionWords.map((word, idx) => {
                const highlighted = !reducedMotion && idx === wordIdx;
                return (
                  <React.Fragment key={`${activeScene.id}-${idx}-${word}`}>
                    {idx > 0 ? ' ' : ''}
                    <span
                      className={`inline-block px-[2px] rounded-sm transition-colors duration-150 ${
                        highlighted ? 'bg-amber-300 text-slate-950' : 'text-white'
                      }`}
                    >
                      {word}
                    </span>
                  </React.Fragment>
                );
              })}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
};
