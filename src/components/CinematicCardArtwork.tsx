import React, { useState } from 'react';
import glowingCharcoalImg from '../assets/images/glowing_charcoal_table_1797826623923.jpg';
import safeHomeImg from '../assets/images/safe_home_lesson_1797826678162.jpg';
import emergencyRushImg from '../assets/images/emergency_room_rush_1797826654013.jpg';
import style8kCinemaImg from '../assets/images/style_8k_cinema_1798179768286.jpg';
import styleDarkHistoryImg from '../assets/images/fresh_style_dark_fantasy_1798469956430.jpg';
import styleCyberAnimeImg from '../assets/images/fresh_style_anime_1798469955602.jpg';
import style3dCartoonImg from '../assets/images/style_3d_cartoon_1798179768721.jpg';
import styleBlockWorldImg from '../assets/images/fresh_style_toy_blocks_1798469956437.jpg';
import styleMythologyImg from '../assets/images/style_mythology_1798179768900.jpg';
import styleStorybookNatureImg from '../assets/images/fresh_style_storybook_1798469956800.jpg';
import styleHorrorThrillerImg from '../assets/images/fresh_style_suspense_1798469952518.jpg';
import styleViralPetsImg from '../assets/images/style_viral_pets_1798180999019.jpg';
import pixarKittenCubImg from '../assets/images/preview_scenes/pixar_scene_1_kitten_snow.jpg';
import transformCatImg from '../assets/images/transform_cat_1798179783384.jpg';
import transformDogImg from '../assets/images/transform_dog_1798179804822.jpg';
import transformPandaImg from '../assets/images/transform_panda_1798179784309.jpg';
import transformMonkeyImg from '../assets/images/transform_monkey_1798179803659.jpg';
import transformLionImg from '../assets/images/transform_lion_1798179782698.jpg';
import transformPenguinImg from '../assets/images/transform_penguin_1798179786923.jpg';
import transformElephantImg from '../assets/images/transform_elephant_1798179804893.jpg';
import transformFrogImg from '../assets/images/transform_frog_1798179804602.jpg';
import transformRabbitImg from '../assets/images/transform_rabbit_1798179804454.jpg';
import transformHorseImg from '../assets/images/transform_horse_1798179806883.jpg';
import transformSuperheroImg from '../assets/images/transform_superhero_1798179784057.jpg';
import transformSuperheroAnimalImg from '../assets/images/transform_superhero_animal_1798179804342.jpg';
import prankBreakingNewsImg from '../assets/images/prank_breaking_news_1798474248201.jpg';
import prankGiantPetImg from '../assets/images/prank_giant_pet_1798474249651.jpg';
import prankSkydivingCatImg from '../assets/images/prank_skydiving_cat_1798474248903.jpg';
import prankChefPuppyImg from '../assets/images/prank_chef_puppy_1798474250719.jpg';
import prankPaparazziWalkImg from '../assets/images/prank_paparazzi_walk_1798474252064.jpg';
import prankActionFigureImg from '../assets/images/prank_action_figure_1798474252114.jpg';
import photoDjCatImg from '../assets/images/photo_dj_cat_1798475590550.jpg';
import photoViralDanceImg from '../assets/images/photo_viral_dance_1798475591338.jpg';
import photoSpaceSelfieImg from '../assets/images/photo_space_selfie_1798475593162.jpg';
import photoRoyalCrownImg from '../assets/images/photo_royal_crown_1798475593574.jpg';
import type { TemplatePack } from '../data/templatePacks';
import type { WizardArtStyleId } from '../data/seriesWizardData';
import type { TransformTemplateId } from '../data/transformTemplates';

/**
 * Verified realistic local assets already bundled in this app (zero baked-in marketing text,
 * zero Pixar/cartoon presenters, zero external stock URLs, zero paid generation).
 */
export const CINEMATIC_ASSETS = {
  promoStudioGold: '/assets/promo/loopreel_promo_scene_1.jpg',
  promoHoloNight: '/assets/promo/loopreel_promo_scene_2.jpg',
  promoCreatorPortrait: '/assets/promo/loopreel_promo_scene_3.jpg',
  luxuryKeyhole: '/assets/branding/you_gotta_hear_this_keyhole.jpg',
  luxuryMic: '/assets/branding/you_gotta_hear_this_mic.jpg',
  charcoalEmbers: glowingCharcoalImg,
  emergencyNight: emergencyRushImg,
  wholesomeFamily: safeHomeImg,
} as const;

export const STORY_SCENE_BACKDROPS = [
  CINEMATIC_ASSETS.promoStudioGold,
  CINEMATIC_ASSETS.promoHoloNight,
  CINEMATIC_ASSETS.promoCreatorPortrait,
  CINEMATIC_ASSETS.charcoalEmbers,
] as const;

/** Subtle inline SVG film-grain data URI (zero network requests, compositor-friendly). */
const FILM_GRAIN_BG = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='120' height='120' filter='url(%23n)' opacity='0.55'/%3E%3C/svg%3E")`;

export const FilmGrainAndVignette: React.FC<{ grainOpacity?: number }> = ({
  grainOpacity = 0.08,
}) => (
  <>
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none mix-blend-overlay"
      style={{ backgroundImage: FILM_GRAIN_BG, opacity: grainOpacity }}
    />
    <div
      aria-hidden="true"
      className="absolute inset-0 pointer-events-none"
      style={{
        background:
          'radial-gradient(ellipse at center, transparent 36%, rgba(2,5,12,0.74) 100%)',
      }}
    />
  </>
);

/**
 * Reusable wrapper for photographic dark-cinema cards with lazy load, fixed cover fit,
 * measured bottom scrim, film grain, vignette, and graceful code fallback.
 */
const DarkPhotoFrame: React.FC<{
  src: string;
  alt: string;
  imgClassName?: string;
  scrimClassName?: string;
  tintOverlayClass?: string;
  className?: string;
  grainOpacity?: number;
}> = ({
  src,
  alt,
  imgClassName = '',
  scrimClassName = 'from-black/92 via-black/35 to-black/15',
  tintOverlayClass = '',
  className = '',
  grainOpacity = 0.06,
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`relative w-full h-full overflow-hidden bg-gradient-to-br from-slate-900 via-slate-950 to-black ${className}`}
      >
        <FilmGrainAndVignette grainOpacity={0.1} />
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden bg-[#05070c] ${className}`}>
      <img
        src={src}
        alt={alt}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 ${imgClassName}`}
      />
      {tintOverlayClass && (
        <div
          aria-hidden="true"
          className={`absolute inset-0 pointer-events-none ${tintOverlayClass}`}
        />
      )}
      <FilmGrainAndVignette grainOpacity={grainOpacity} />
      <div
        aria-hidden="true"
        className={`absolute inset-0 bg-gradient-to-t ${scrimClassName} pointer-events-none`}
      />
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/* 1. STORY NICHE CARDS (6 niches — shared by Trending, Baby-Steps, Wizard)   */
/* -------------------------------------------------------------------------- */

export interface StoryNicheArtworkMeta {
  sourceType: 'asset' | 'code';
  sourceLabel: string;
}

export const STORY_NICHE_ARTWORK_SOURCES: Record<TemplatePack['id'], StoryNicheArtworkMeta> = {
  true_story: {
    sourceType: 'asset',
    sourceLabel: 'public/assets/branding/you_gotta_hear_this_keyhole.jpg',
  },
  reddit_story: {
    sourceType: 'asset',
    sourceLabel: 'public/assets/branding/you_gotta_hear_this_mic.jpg',
  },
  horror: {
    sourceType: 'asset',
    sourceLabel: 'src/assets/images/emergency_room_rush_1797826654013.jpg (midnight thriller grade)',
  },
  motivation: {
    sourceType: 'asset',
    sourceLabel: 'public/assets/promo/loopreel_promo_scene_3.jpg',
  },
  real_estate: {
    sourceType: 'code',
    sourceLabel: 'Atmospheric dusk penthouse architectural composition (CSS/SVG bokeh + warm LED cove)',
  },
  restaurant_promo: {
    sourceType: 'asset',
    sourceLabel: 'src/assets/images/glowing_charcoal_table_1797826623923.jpg',
  },
};

const RealEstateLoftScene: React.FC<{ alt: string }> = ({ alt }) => (
  <div
    role="img"
    aria-label={alt}
    className="relative w-full h-full overflow-hidden bg-[#05080f]"
  >
    <svg
      viewBox="0 0 240 160"
      preserveAspectRatio="xMidYMid slice"
      className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="re-dusk-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#050b16" />
          <stop offset="48%" stopColor="#0e2238" />
          <stop offset="78%" stopColor="#2b211a" />
          <stop offset="100%" stopColor="#0a0c12" />
        </linearGradient>
        <radialGradient id="re-warm-cove" cx="56%" cy="22%" r="60%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.46" />
          <stop offset="45%" stopColor="#b45309" stopOpacity="0.16" />
          <stop offset="100%" stopColor="#05080f" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="re-sunset-horizon" cx="35%" cy="68%" r="48%">
          <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#0ea5e9" stopOpacity="0.08" />
          <stop offset="100%" stopColor="#05080f" stopOpacity="0" />
        </radialGradient>
        <filter id="re-bokeh" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.6" />
        </filter>
        <filter id="re-glow-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4.5" />
        </filter>
        <linearGradient id="re-floor-sheen" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1e1b18" />
          <stop offset="30%" stopColor="#0c0d12" />
          <stop offset="100%" stopColor="#040508" />
        </linearGradient>
      </defs>

      {/* Twilight skyline sky & horizon amber haze */}
      <rect width="240" height="160" fill="url(#re-dusk-sky)" />
      <rect width="240" height="160" fill="url(#re-sunset-horizon)" />

      {/* Out-of-focus cityscape towers */}
      <g filter="url(#re-bokeh)" opacity="0.92">
        <rect x="0" y="64" width="24" height="62" fill="#07101c" />
        <rect x="28" y="42" width="26" height="84" fill="#060d18" />
        <rect x="58" y="60" width="20" height="66" fill="#091321" />
        <rect x="82" y="34" width="30" height="92" fill="#050b14" />
        <rect x="116" y="54" width="26" height="72" fill="#07101d" />
        <rect x="148" y="26" width="34" height="100" fill="#050a13" />
        <rect x="188" y="48" width="24" height="78" fill="#07101c" />
        <rect x="216" y="38" width="28" height="88" fill="#050b14" />
      </g>

      {/* Soft cinematic city light bokeh */}
      <g filter="url(#re-bokeh)">
        <circle cx="38" cy="58" r="2.5" fill="#fde68a" opacity="0.7" />
        <circle cx="44" cy="70" r="1.8" fill="#f59e0b" opacity="0.65" />
        <circle cx="94" cy="48" r="2.8" fill="#bae6fd" opacity="0.55" />
        <circle cx="102" cy="64" r="2.2" fill="#fcd34d" opacity="0.7" />
        <circle cx="128" cy="72" r="2.4" fill="#f59e0b" opacity="0.6" />
        <circle cx="160" cy="42" r="3" fill="#fde68a" opacity="0.78" />
        <circle cx="168" cy="60" r="2.2" fill="#38bdf8" opacity="0.5" />
        <circle cx="198" cy="66" r="2.6" fill="#fbbf24" opacity="0.72" />
        <circle cx="226" cy="52" r="2" fill="#fde68a" opacity="0.6" />
        <circle cx="16" cy="80" r="2.4" fill="#f59e0b" opacity="0.65" />
        <circle cx="70" cy="84" r="2.2" fill="#fde68a" opacity="0.58" />
        <circle cx="144" cy="86" r="3" fill="#fb923c" opacity="0.55" />
      </g>

      {/* Warm penthouse ceiling ambient wash */}
      <rect width="240" height="160" fill="url(#re-warm-cove)" />

      {/* Floor-to-ceiling black steel architectural mullions */}
      <rect x="0" y="0" width="240" height="14" fill="#04060a" />
      <rect x="74" y="14" width="4" height="104" fill="#06080c" />
      <rect x="164" y="14" width="4" height="104" fill="#06080c" />

      {/* Recessed warm LED ceiling cove */}
      <line x1="0" y1="14" x2="240" y2="14" stroke="#fde68a" strokeWidth="1.4" opacity="0.82" />
      <rect x="0" y="12" width="240" height="10" fill="#f59e0b" opacity="0.16" filter="url(#re-glow-soft)" />

      {/* Sleek horizontal brass pendant light + diffused bloom */}
      <line x1="118" y1="14" x2="118" y2="42" stroke="#1f2937" strokeWidth="0.9" />
      <line x1="158" y1="14" x2="158" y2="42" stroke="#1f2937" strokeWidth="0.9" />
      <ellipse cx="138" cy="48" rx="34" ry="14" fill="#fbbf24" opacity="0.22" filter="url(#re-glow-soft)" />
      <rect x="108" y="42" width="60" height="2.4" rx="1.2" fill="#fef3c7" opacity="0.92" />

      {/* Polished dark oak/marble floor with warm window sheen */}
      <rect x="0" y="114" width="240" height="46" fill="url(#re-floor-sheen)" />
      <ellipse cx="138" cy="118" rx="72" ry="8" fill="#f59e0b" opacity="0.15" filter="url(#re-glow-soft)" />
      {/* Dark cantilevered marble kitchen island edge catching light */}
      <rect x="52" y="102" width="128" height="22" fill="#0b0c10" />
      <line x1="52" y1="102" x2="180" y2="102" stroke="#fcd34d" strokeWidth="0.9" opacity="0.58" />
      {/* Low subtle sofa silhouette */}
      <path d="M12 126 L12 108 Q16 104 28 104 L46 104 L46 126 Z" fill="#07080b" />
      {/* Glass edge subtle sheen reflection */}
      <polygon points="18,14 58,14 34,114 0,114" fill="#ffffff" opacity="0.025" />
    </svg>
    <FilmGrainAndVignette grainOpacity={0.075} />
    <div
      aria-hidden="true"
      className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/22 to-black/15 pointer-events-none"
    />
  </div>
);

export const StoryNicheArtwork: React.FC<{
  packId: TemplatePack['id'];
  alt: string;
  className?: string;
}> = ({ packId, alt, className = '' }) => {
  switch (packId) {
    case 'true_story':
      return (
        <DarkPhotoFrame
          src={CINEMATIC_ASSETS.luxuryKeyhole}
          alt={alt}
          className={className}
          imgClassName="brightness-[0.94] contrast-[1.08] saturate-[1.04] object-center"
          scrimClassName="from-black/92 via-black/30 to-black/10"
        />
      );
    case 'reddit_story':
      return (
        <DarkPhotoFrame
          src={CINEMATIC_ASSETS.luxuryMic}
          alt={alt}
          className={className}
          imgClassName="brightness-[0.92] contrast-[1.08] saturate-[1.02] object-center"
          scrimClassName="from-black/92 via-black/30 to-black/15"
        />
      );
    case 'horror':
      return (
        <DarkPhotoFrame
          src={CINEMATIC_ASSETS.emergencyNight}
          alt={alt}
          className={className}
          imgClassName="object-[50%_24%] brightness-[0.82] contrast-[1.16] saturate-[0.92]"
          tintOverlayClass="bg-gradient-to-tr from-red-950/40 via-transparent to-cyan-950/35 mix-blend-color"
          grainOpacity={0.11}
          scrimClassName="from-black/94 via-black/32 to-black/18"
        />
      );
    case 'motivation':
      return (
        <DarkPhotoFrame
          src={CINEMATIC_ASSETS.promoCreatorPortrait}
          alt={alt}
          className={className}
          imgClassName="object-[50%_18%] brightness-[0.92] contrast-[1.1] saturate-[1.04]"
          scrimClassName="from-black/92 via-black/26 to-black/15"
        />
      );
    case 'real_estate':
      return (
        <div className={`w-full h-full ${className}`}>
          <RealEstateLoftScene alt={alt} />
        </div>
      );
    case 'restaurant_promo':
    default:
      return (
        <DarkPhotoFrame
          src={CINEMATIC_ASSETS.charcoalEmbers}
          alt={alt}
          className={className}
          imgClassName="brightness-[0.95] contrast-[1.12] saturate-[1.08] object-center"
          scrimClassName="from-black/92 via-black/25 to-black/15"
        />
      );
  }
};

/* -------------------------------------------------------------------------- */
/* 2. ART STYLE CARDS (10 styles — shared by Baby-Steps Step 3 & Wizard Step 4)*/
/* -------------------------------------------------------------------------- */

export const ART_STYLE_ARTWORK_SOURCES: Record<WizardArtStyleId, StoryNicheArtworkMeta> = {
  realism: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_1.jpg (natural cinema grade)' },
  dark_fantasy: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_2.jpg (obsidian-violet cropped grade)' },
  mythology: { sourceType: 'asset', sourceLabel: 'public/assets/branding/you_gotta_hear_this_keyhole.jpg (ancient bronze grade)' },
  painting: { sourceType: 'asset', sourceLabel: 'src/assets/images/glowing_charcoal_table_1797826623923.jpg (chiaroscuro grade)' },
  anime: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_2.jpg (electric cyan cinema grade)' },
  '3d_animation': { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_1.jpg (emerald-gold close crop)' },
  modern_cartoon: { sourceType: 'code', sourceLabel: 'Atmospheric neo-noir dusk skyline matte composition' },
  storybook: { sourceType: 'code', sourceLabel: 'Atmospheric twilight cedar forest & warm lantern glow' },
  toy_blocks: { sourceType: 'code', sourceLabel: 'Dark studio macro beveled obsidian & brushed-bronze blocks' },
  fantastic: { sourceType: 'code', sourceLabel: 'Ethereal alpine twilight aurora & mirror lake' },
};

const ModernCartoonCinemaScene: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#050810]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <linearGradient id="mc-neo-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#07111e" />
          <stop offset="52%" stopColor="#14293d" />
          <stop offset="100%" stopColor="#3b1d12" />
        </linearGradient>
        <radialGradient id="mc-glow-orb" cx="76%" cy="38%" r="44%">
          <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.62" />
          <stop offset="35%" stopColor="#ea580c" stopOpacity="0.24" />
          <stop offset="100%" stopColor="#07111e" stopOpacity="0" />
        </radialGradient>
        <filter id="mc-blur" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <filter id="mc-flare" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.5" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="url(#mc-neo-sky)" />
      <rect width="240" height="160" fill="url(#mc-glow-orb)" />
      {/* Atmospheric haze behind towers */}
      <ellipse cx="165" cy="92" rx="95" ry="26" fill="#fb923c" opacity="0.18" filter="url(#mc-blur)" />
      {/* Stylized anime/neo-noir city spires with glowing horizontal window strips */}
      <g fill="#080d17" opacity="0.92">
        <rect x="8" y="64" width="24" height="96" />
        <rect x="36" y="42" width="32" height="118" />
        <rect x="74" y="76" width="22" height="84" />
        <rect x="104" y="54" width="26" height="106" />
        <rect x="148" y="32" width="30" height="128" />
        <rect x="184" y="58" width="24" height="102" />
        <rect x="212" y="48" width="32" height="112" />
      </g>
      {/* Warm golden edge catchlights on right edges facing sunset */}
      <g stroke="#fbbf24" strokeWidth="1" opacity="0.62">
        <line x1="68" y1="42" x2="68" y2="118" />
        <line x1="130" y1="54" x2="130" y2="120" />
        <line x1="178" y1="32" x2="178" y2="122" />
      </g>
      {/* Crisp neon & warm window slits */}
      <g fill="#38bdf8" opacity="0.45">
        <rect x="42" y="56" width="18" height="1.5" />
        <rect x="42" y="68" width="12" height="1.5" />
        <rect x="190" y="72" width="14" height="1.5" />
        <rect x="14" y="80" width="12" height="1.5" />
      </g>
      <g fill="#fde68a" opacity="0.68">
        <rect x="154" y="48" width="18" height="1.8" />
        <rect x="154" y="64" width="14" height="1.5" />
        <rect x="110" y="68" width="14" height="1.6" />
        <rect x="220" y="66" width="14" height="1.6" />
      </g>
      {/* Anamorphic horizontal golden lens streak */}
      <line x1="0" y1="56" x2="240" y2="56" stroke="#fde68a" strokeWidth="2.4" opacity="0.22" filter="url(#mc-flare)" />
      {/* Rain-slicked foreground silhouette */}
      <rect x="0" y="124" width="240" height="36" fill="#04060b" opacity="0.92" />
      <ellipse cx="168" cy="128" rx="45" ry="6" fill="#f59e0b" opacity="0.16" filter="url(#mc-blur)" />
    </svg>
    <FilmGrainAndVignette grainOpacity={0.08} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/22 to-transparent pointer-events-none" />
  </div>
);

const StorybookCinemaScene: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#04070d]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <linearGradient id="sb-night-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#050b16" />
          <stop offset="56%" stopColor="#10202b" />
          <stop offset="100%" stopColor="#05080b" />
        </linearGradient>
        <radialGradient id="sb-moon-halo" cx="72%" cy="28%" r="42%">
          <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.4" />
          <stop offset="30%" stopColor="#38bdf8" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#050b16" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="sb-lantern-core" cx="50%" cy="66%" r="36%">
          <stop offset="0%" stopColor="#fde68a" stopOpacity="0.88" />
          <stop offset="28%" stopColor="#f59e0b" stopOpacity="0.45" />
          <stop offset="68%" stopColor="#92400e" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#04070d" stopOpacity="0" />
        </radialGradient>
        <filter id="sb-mist" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="5.5" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="url(#sb-night-sky)" />
      <rect width="240" height="160" fill="url(#sb-moon-halo)" />
      {/* Soft misty moon */}
      <circle cx="174" cy="36" r="10" fill="#e2e8f0" opacity="0.62" />
      {/* Atmospheric fog banks between tree trunks */}
      <ellipse cx="120" cy="94" rx="135" ry="22" fill="#1e3a4c" opacity="0.34" filter="url(#sb-mist)" />
      {/* Tall ancient cedar silhouettes creating depth */}
      <g fill="#060c11" opacity="0.82">
        <rect x="18" y="0" width="12" height="160" />
        <rect x="44" y="0" width="6" height="160" opacity="0.65" />
        <rect x="192" y="0" width="11" height="160" />
        <rect x="218" y="0" width="15" height="160" />
        <rect x="78" y="0" width="4" height="140" opacity="0.42" />
        <rect x="156" y="0" width="5" height="140" opacity="0.45" />
      </g>
      {/* Distant golden lantern mist wash */}
      <rect width="240" height="160" fill="url(#sb-lantern-core)" />
      {/* Glowing floating lanterns along forest trail */}
      <g>
        <circle cx="120" cy="104" r="3" fill="#fef3c7" opacity="0.95" />
        <circle cx="120" cy="104" r="12" fill="#f59e0b" opacity="0.28" filter="url(#sb-mist)" />
        <circle cx="96" cy="92" r="2" fill="#fde68a" opacity="0.72" />
        <circle cx="144" cy="86" r="2.2" fill="#fde68a" opacity="0.78" />
        <circle cx="108" cy="76" r="1.4" fill="#fcd34d" opacity="0.58" />
        <circle cx="136" cy="112" r="1.6" fill="#fef3c7" opacity="0.62" />
      </g>
      {/* Soft glowing firefly bokeh */}
      <g fill="#fde68a" opacity="0.48">
        <circle cx="64" cy="82" r="1.1" />
        <circle cx="168" cy="94" r="1" />
        <circle cx="88" cy="64" r="0.9" />
      </g>
      {/* Foreground mossy slope silhouette */}
      <path d="M0 132 Q72 118 144 128 T240 122 L240 160 L0 160 Z" fill="#030508" />
    </svg>
    <FilmGrainAndVignette grainOpacity={0.09} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/20 to-transparent pointer-events-none" />
  </div>
);

const ToyBlocksMacroScene: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#050609]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <radialGradient id="tb-studio-key" cx="54%" cy="32%" r="60%">
          <stop offset="0%" stopColor="#d97706" stopOpacity="0.34" />
          <stop offset="48%" stopColor="#0f766e" stopOpacity="0.14" />
          <stop offset="100%" stopColor="#050609" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="tb-metal-top" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#71717a" />
          <stop offset="50%" stopColor="#3f3f46" />
          <stop offset="100%" stopColor="#18181b" />
        </linearGradient>
        <linearGradient id="tb-gold-face" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#92400e" />
          <stop offset="100%" stopColor="#1c1917" />
        </linearGradient>
        <filter id="tb-soft" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="#050609" />
      <rect width="240" height="160" fill="url(#tb-studio-key)" />
      {/* Grounded soft ambient occlusion shadows */}
      <ellipse cx="116" cy="128" rx="68" ry="14" fill="#000" opacity="0.72" filter="url(#tb-soft)" />
      {/* Background matte obsidian monolith block */}
      <g>
        <polygon points="36,88 86,60 136,88 86,116" fill="#27272a" />
        <polygon points="36,88 86,116 86,152 36,124" fill="#111318" />
        <polygon points="86,116 136,88 136,124 86,152" fill="#090b0f" />
        <polyline points="36,88 86,60 136,88" fill="none" stroke="#52525b" strokeWidth="0.9" opacity="0.7" />
        <ellipse cx="86" cy="82" rx="11" ry="5.5" fill="#3f3f46" />
        <ellipse cx="86" cy="81" rx="11" ry="5.5" fill="#52525b" opacity="0.65" />
      </g>
      {/* Foreground sculptural brushed-bronze studio block */}
      <g>
        <polygon points="98,56 148,28 198,56 148,84" fill="url(#tb-metal-top)" />
        <polygon points="98,56 148,84 148,122 98,94" fill="url(#tb-gold-face)" />
        <polygon points="148,84 198,56 198,94 148,122" fill="#0c0a09" />
        {/* Crisp specular bevel edge highlight */}
        <polyline points="98,56 148,84 198,56" fill="none" stroke="#fde68a" strokeWidth="1.2" opacity="0.82" />
        <line x1="148" y1="84" x2="148" y2="122" stroke="#f59e0b" strokeWidth="0.8" opacity="0.45" />
        {/* Elevated cylindrical studs with lighting */}
        {[
          [148, 48],
          [128, 59],
          [168, 59],
          [148, 70],
        ].map(([cx, cy]) => (
          <g key={`${cx}-${cy}`}>
            <ellipse cx={cx} cy={cy + 2.5} rx="10" ry="5" fill="#09090b" opacity="0.8" />
            <ellipse cx={cx} cy={cy} rx="9.5" ry="4.5" fill="#52525b" />
            <ellipse cx={cx} cy={cy - 0.8} rx="9.5" ry="4.5" fill="none" stroke="#fde68a" strokeWidth="0.7" opacity="0.75" />
          </g>
        ))}
      </g>
    </svg>
    <FilmGrainAndVignette grainOpacity={0.09} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/18 to-transparent pointer-events-none" />
  </div>
);

const FantasticAuroraScene: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#03060c]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <linearGradient id="fa-night-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#040714" />
          <stop offset="56%" stopColor="#0a202d" />
          <stop offset="100%" stopColor="#03060c" />
        </linearGradient>
        <linearGradient id="fa-aurora-grad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#0d9488" stopOpacity="0" />
          <stop offset="30%" stopColor="#2dd4bf" stopOpacity="0.62" />
          <stop offset="62%" stopColor="#6366f1" stopOpacity="0.56" />
          <stop offset="100%" stopColor="#c084fc" stopOpacity="0" />
        </linearGradient>
        <filter id="fa-glow" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="6.5" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="url(#fa-night-sky)" />
      {/* Subtle crisp starfield */}
      <g fill="#f8fafc" opacity="0.55">
        <circle cx="28" cy="18" r="0.7" />
        <circle cx="64" cy="12" r="0.9" />
        <circle cx="116" cy="24" r="0.6" />
        <circle cx="158" cy="14" r="0.8" />
        <circle cx="204" cy="22" r="0.7" />
        <circle cx="222" cy="40" r="0.6" />
      </g>
      {/* Sweeping blurred aurora light curtains */}
      <g filter="url(#fa-glow)">
        <path d="M-20 66 Q58 8 134 52 T260 22" fill="none" stroke="url(#fa-aurora-grad)" strokeWidth="26" strokeLinecap="round" opacity="0.85" />
        <path d="M-10 48 Q84 22 146 62 T250 38" fill="none" stroke="#5eead4" strokeWidth="8" strokeLinecap="round" opacity="0.45" />
      </g>
      {/* Jagged alpine range */}
      <polygon points="0,104 28,78 52,92 86,58 118,86 150,50 184,82 214,64 240,94 240,108 0,108" fill="#04080f" />
      {/* Subtle snow rim catchlights on mountain ridges */}
      <polyline points="86,58 102,72 118,86" fill="none" stroke="#5eead4" strokeWidth="0.6" opacity="0.35" />
      <polyline points="150,50 166,66 184,82" fill="none" stroke="#a5b4fc" strokeWidth="0.6" opacity="0.35" />
      {/* Mirror obsidian lake with soft aurora reflection */}
      <rect x="0" y="108" width="240" height="52" fill="#03060c" />
      <ellipse cx="118" cy="126" rx="95" ry="18" fill="url(#fa-aurora-grad)" opacity="0.36" filter="url(#fa-glow)" />
      <g stroke="#2dd4bf" strokeWidth="0.5" opacity="0.24">
        <line x1="24" y1="118" x2="96" y2="118" />
        <line x1="118" y1="126" x2="196" y2="126" />
        <line x1="58" y1="136" x2="146" y2="136" />
      </g>
    </svg>
    <FilmGrainAndVignette grainOpacity={0.08} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/20 to-transparent pointer-events-none" />
  </div>
);

export const ArtStyleCardArtwork: React.FC<{
  styleId: WizardArtStyleId;
  alt: string;
  className?: string;
}> = ({ styleId, alt, className = '' }) => {
  switch (styleId) {
    case 'realism':
      return (
        <DarkPhotoFrame
          src={style8kCinemaImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.06] object-center"
          scrimClassName="from-black/55 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'dark_fantasy':
      return (
        <DarkPhotoFrame
          src={styleDarkHistoryImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.08] object-center"
          scrimClassName="from-black/55 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'mythology':
      return (
        <DarkPhotoFrame
          src={styleMythologyImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.08] object-center"
          scrimClassName="from-black/55 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'painting':
      return (
        <DarkPhotoFrame
          src={styleDarkHistoryImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.06] object-center"
          scrimClassName="from-black/55 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'anime':
      return (
        <DarkPhotoFrame
          src={styleCyberAnimeImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.08] object-center"
          scrimClassName="from-black/50 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case '3d_animation':
      return (
        <DarkPhotoFrame
          src={style3dCartoonImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.03] saturate-[1.08] object-center"
          scrimClassName="from-black/45 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'modern_cartoon':
      return (
        <DarkPhotoFrame
          src={style3dCartoonImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.05] saturate-[1.12] object-center"
          scrimClassName="from-black/45 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'storybook':
      return (
        <DarkPhotoFrame
          src={styleStorybookNatureImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.03] saturate-[1.08] object-center"
          scrimClassName="from-black/45 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'toy_blocks':
      return (
        <DarkPhotoFrame
          src={styleBlockWorldImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.04] saturate-[1.08] object-center"
          scrimClassName="from-black/45 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
    case 'fantastic':
    default:
      return (
        <DarkPhotoFrame
          src={styleMythologyImg}
          alt={alt}
          className={className}
          imgClassName="brightness-100 contrast-[1.05] saturate-[1.12] object-center"
          scrimClassName="from-black/45 via-transparent to-transparent"
          grainOpacity={0.02}
        />
      );
  }
};

/* -------------------------------------------------------------------------- */
/* 3. TRANSFORM TEMPLATE ARTWORK (ALL 22 — Backlit Wildlife & Dark Cinema)    */
/* -------------------------------------------------------------------------- */

export const TRANSFORM_ARTWORK_SOURCES: Record<TransformTemplateId, StoryNicheArtworkMeta> = {
  none: { sourceType: 'asset', sourceLabel: 'Original uploaded style preserved — no template transformation' },
  cat: { sourceType: 'code', sourceLabel: 'Dark studio backlit feline profile (blurred amber key light & eye glint)' },
  dog_pet_dance: { sourceType: 'code', sourceLabel: 'Dark studio backlit canine portrait (soft teal volumetric beam)' },
  panda: { sourceType: 'code', sourceLabel: 'Misty bamboo forest backlit panda silhouette (emerald rim bloom)' },
  monkey: { sourceType: 'code', sourceLabel: 'Rainforest canopy backlit primate silhouette (warm golden haze)' },
  lion: { sourceType: 'code', sourceLabel: 'Savanna twilight backlit lion mane profile (molten amber flare)' },
  penguin: { sourceType: 'code', sourceLabel: 'Antarctic aurora backlit emperor penguin silhouette (ice-blue mist)' },
  elephant: { sourceType: 'code', sourceLabel: 'Savanna sunset backlit elephant silhouette with rim-lit tusk' },
  frog: { sourceType: 'code', sourceLabel: 'Macro rainforest dark leaf silhouette (emerald dew bokeh)' },
  rabbit: { sourceType: 'code', sourceLabel: 'Moonlit meadow hare silhouette (silver-violet mist)' },
  horse: { sourceType: 'code', sourceLabel: 'Dramatic backlit stallion side profile (copper dust rim light)' },
  baby_animal_dance: { sourceType: 'code', sourceLabel: 'Woodland dusk cub silhouette (golden-teal rim bloom)' },
  funny_pet: { sourceType: 'code', sourceLabel: 'Editorial dark studio feline silhouette with amber rim sunglasses glint' },
  superhero_animal: { sourceType: 'code', sourceLabel: 'Rain-lit rooftop wolf-hound silhouette with cobalt cape & searchlights' },
  dance: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_3.jpg (stage club teal-violet grade)' },
  baby_dance: { sourceType: 'asset', sourceLabel: 'src/assets/images/safe_home_lesson_1797826678162.jpg (warm cinema grade)' },
  king_queen: { sourceType: 'asset', sourceLabel: 'public/assets/branding/you_gotta_hear_this_keyhole.jpg (royal gold grade)' },
  movie_star_style: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_3.jpg (premiere noir grade)' },
  superhero: { sourceType: 'code', sourceLabel: 'Rain-streaked twilight skyline hero silhouette with flowing cape' },
  anime: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_2.jpg (indigo cinema grade)' },
  cartoon: { sourceType: 'code', sourceLabel: 'Dark studio 3D subsurface-lit glass spheres render' },
  old_movie: { sourceType: 'asset', sourceLabel: 'public/assets/promo/loopreel_promo_scene_1.jpg (35mm silver-gelatin B&W)' },
  breaking_news_prank: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_breaking_news_1798474248201.jpg' },
  giant_pet_city: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_giant_pet_1798474249651.jpg' },
  skydiving_cat: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_skydiving_cat_1798474248903.jpg' },
  chef_puppy_chaos: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_chef_puppy_1798474250719.jpg' },
  caught_by_paparazzi: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_paparazzi_walk_1798474252064.jpg' },
  tiny_action_figure: { sourceType: 'asset', sourceLabel: 'src/assets/images/prank_action_figure_1798474252114.jpg' },
  dj_cat_club: { sourceType: 'asset', sourceLabel: 'src/assets/images/photo_dj_cat_1798475590550.jpg' },
  space_astronaut: { sourceType: 'asset', sourceLabel: 'src/assets/images/photo_space_selfie_1798475593162.jpg' },
};

interface WildlifeSpec {
  bgTop: string;
  bgBottom: string;
  glowColor: string;
  rimColor: string;
  glowX: string;
  glowY: string;
  silhouettePath: string;
  furDetailPath?: string;
  eyeGlints?: Array<[number, number, number]>;
  atmosphere: 'mist' | 'bamboo' | 'savanna' | 'polar' | 'rainforest' | 'skyline' | 'studio';
}

const WILDLIFE_SPECS: Partial<Record<TransformTemplateId, WildlifeSpec>> = {
  // Sleek side-3/4 feline profile with pointed ears, snout & subtle glowing amber eye glint
  cat: {
    bgTop: '#0b0806',
    bgBottom: '#030305',
    glowColor: '#d97706',
    rimColor: '#fde68a',
    glowX: '64%',
    glowY: '38%',
    atmosphere: 'studio',
    silhouettePath:
      'M74 160 C78 128 88 106 102 90 L96 66 L106 50 L114 34 L126 50 C134 48 142 50 148 54 L160 36 L160 58 C166 66 170 74 176 78 C178 82 174 88 168 90 C166 98 160 104 154 110 C160 124 166 142 168 160 Z',
    furDetailPath: 'M160 36 L160 58 C166 66 170 74 176 78 C178 82 174 88 168 90',
    eyeGlints: [[154, 70, 1.8]],
  },
  // Noble golden-retriever/shepherd side profile looking slightly upward toward teal beam
  dog_pet_dance: {
    bgTop: '#050c10',
    bgBottom: '#020407',
    glowColor: '#0d9488',
    rimColor: '#99f6e4',
    glowX: '68%',
    glowY: '34%',
    atmosphere: 'studio',
    silhouettePath:
      'M66 160 C70 130 82 104 98 86 L92 60 C92 48 102 42 110 48 L120 56 C132 52 144 54 152 62 L178 72 C186 76 184 86 176 88 L158 90 C158 98 152 106 146 112 C154 128 162 144 164 160 Z',
    furDetailPath: 'M120 56 C132 52 144 54 152 62 L178 72 C186 76 184 86 176 88',
    eyeGlints: [[148, 68, 1.6]],
  },
  // Giant panda side-3/4 hunched gracefully among misty emerald bamboo stalks
  panda: {
    bgTop: '#040a07',
    bgBottom: '#020403',
    glowColor: '#10b981',
    rimColor: '#d1fae5',
    glowX: '54%',
    glowY: '36%',
    atmosphere: 'bamboo',
    silhouettePath:
      'M48 160 C52 124 68 96 92 84 C88 74 88 64 94 56 C90 48 96 38 106 42 C110 44 114 48 116 50 C126 46 138 48 144 54 C148 48 156 46 162 52 C168 58 166 68 158 72 C162 80 162 90 156 96 C172 108 184 132 186 160 Z',
    furDetailPath: 'M144 54 C148 48 156 46 162 52 C168 58 166 68 158 72 C162 80 162 90 156 96',
    eyeGlints: [[138, 70, 1.4]],
  },
  // Perched jungle primate profile looking off right with curled tail sweeping behind
  monkey: {
    bgTop: '#0a0704',
    bgBottom: '#030201',
    glowColor: '#ca8a04',
    rimColor: '#fef08a',
    glowX: '62%',
    glowY: '38%',
    atmosphere: 'rainforest',
    silhouettePath:
      'M64 160 C68 128 82 102 102 86 C96 80 94 70 98 62 C100 50 112 42 126 44 C138 46 146 54 148 64 C156 68 160 76 154 84 C150 90 144 92 142 98 C154 114 164 136 168 160 Z',
    furDetailPath: 'M126 44 C138 46 146 54 148 64 C156 68 160 76 154 84',
    eyeGlints: [[138, 66, 1.5]],
  },
  // Majestic African lion in commanding profile with lush windswept mane silhouette
  lion: {
    bgTop: '#120803',
    bgBottom: '#040201',
    glowColor: '#ea580c',
    rimColor: '#fed7aa',
    glowX: '66%',
    glowY: '42%',
    atmosphere: 'savanna',
    silhouettePath:
      'M44 160 C52 128 60 100 72 80 C68 62 78 44 96 36 C108 30 122 30 132 34 L140 28 C144 30 144 38 142 42 L156 48 L170 60 L176 70 C176 76 170 80 162 80 L166 88 C162 94 152 94 146 92 C158 106 168 132 172 160 Z',
    furDetailPath: 'M132 34 L140 28 C144 30 144 38 142 42 L156 48 L170 60 L176 70 C176 76 170 80 162 80',
    eyeGlints: [[152, 60, 1.5]],
  },
  // Emperor penguin standing tall under Antarctic polar aurora with sharp beak contour
  penguin: {
    bgTop: '#030914',
    bgBottom: '#010308',
    glowColor: '#0284c7',
    rimColor: '#e0f2fe',
    glowX: '62%',
    glowY: '34%',
    atmosphere: 'polar',
    silhouettePath:
      'M78 160 C82 126 90 96 102 74 C104 54 114 40 126 38 C136 38 144 46 146 56 L166 64 L144 70 C150 96 160 126 162 160 Z',
    furDetailPath: 'M126 38 C136 38 144 46 146 56 L166 64 L144 70',
    eyeGlints: [[138, 52, 1.3]],
  },
  // Towering African elephant profile with swept trunk & bright rim-lit silhouette
  elephant: {
    bgTop: '#090705',
    bgBottom: '#020203',
    glowColor: '#b45309',
    rimColor: '#fde68a',
    glowX: '66%',
    glowY: '48%',
    atmosphere: 'savanna',
    silhouettePath:
      'M34 160 C38 114 54 74 80 54 C100 38 134 38 158 56 C174 68 184 88 186 112 C188 128 180 138 172 136 C166 134 168 122 174 118 C172 102 164 90 152 86 C152 110 148 136 142 160 L118 160 C118 136 122 120 120 106 Q104 102 90 108 C88 126 88 144 90 160 Z',
    furDetailPath: 'M158 56 C174 68 184 88 186 112 C188 128 180 138 172 136',
    eyeGlints: [[148, 68, 1.3]],
  },
  // Macro rainforest tree frog silhouette perched on wet dark leaf
  frog: {
    bgTop: '#030a05',
    bgBottom: '#010302',
    glowColor: '#65a30d',
    rimColor: '#ecfccb',
    glowX: '54%',
    glowY: '46%',
    atmosphere: 'rainforest',
    silhouettePath:
      'M58 140 C66 112 88 94 108 88 C108 74 118 66 128 70 C138 72 146 78 154 84 C166 90 176 104 182 126 L186 140 Z',
    furDetailPath: 'M108 88 C108 74 118 66 128 70 C138 72 146 78 154 84',
    eyeGlints: [[124, 77, 2.2]],
  },
  // Alert wild hare/rabbit silhouette against misty violet moonlit meadow
  rabbit: {
    bgTop: '#090714',
    bgBottom: '#030207',
    glowColor: '#7c3aed',
    rimColor: '#ede9fe',
    glowX: '62%',
    glowY: '36%',
    atmosphere: 'mist',
    silhouettePath:
      'M74 160 C80 126 94 100 112 84 C104 60 98 32 106 18 C112 16 118 34 122 58 L128 56 C128 32 136 16 142 22 C148 34 140 58 136 70 C148 72 162 78 164 88 C164 96 154 102 148 106 C158 122 166 142 170 160 Z',
    furDetailPath: 'M128 56 C128 32 136 16 142 22 C148 34 140 58 136 70 C148 72 162 78 164 88',
    eyeGlints: [[148, 80, 1.4]],
  },
  // Iconic dark stallion side profile with arched neck & flowing wind-blown mane
  horse: {
    bgTop: '#100704',
    bgBottom: '#030101',
    glowColor: '#c2410c',
    rimColor: '#ffedd5',
    glowX: '68%',
    glowY: '38%',
    atmosphere: 'savanna',
    silhouettePath:
      'M56 160 C62 128 74 96 92 74 L86 64 L102 58 L98 44 L116 42 L126 24 L136 32 L144 26 L146 40 C160 50 176 68 188 86 C192 94 186 104 176 104 C166 102 156 92 146 88 C142 96 142 104 144 112 C148 128 152 146 154 160 Z',
    furDetailPath: 'M126 24 L136 32 L144 26 L146 40 C160 50 176 68 188 86 C192 94 186 104 176 104',
    eyeGlints: [[148, 58, 1.4]],
  },
  // Woodland wolf/bear cub silhouette bathed in golden-teal twilight mist
  baby_animal_dance: {
    bgTop: '#040a0c',
    bgBottom: '#020405',
    glowColor: '#14b8a6',
    rimColor: '#fef3c7',
    glowX: '58%',
    glowY: '40%',
    atmosphere: 'mist',
    silhouettePath:
      'M66 160 C72 128 86 104 104 88 C98 76 100 64 106 56 L104 42 L116 50 C124 46 136 46 144 52 L156 42 L156 58 C164 66 166 78 158 88 C168 106 176 132 180 160 Z',
    furDetailPath: 'M116 50 C124 46 136 46 144 52 L156 42 L156 58',
    eyeGlints: [[146, 68, 1.5]],
  },
  // Sharp adult editorial cat silhouette catching glint off dark aviators
  funny_pet: {
    bgTop: '#090806',
    bgBottom: '#020203',
    glowColor: '#eab308',
    rimColor: '#fef9c3',
    glowX: '52%',
    glowY: '40%',
    atmosphere: 'studio',
    silhouettePath:
      'M74 160 C78 126 88 100 98 84 L92 50 C94 42 104 44 112 56 C120 52 132 52 140 56 L152 44 C158 44 160 54 156 84 C166 100 176 126 180 160 Z',
    furDetailPath: 'M98 72 L120 72 L118 82 L100 82 Z M132 72 L154 72 L152 82 L134 82 Z',
  },
  // Dramatic rooftop hound/wolf silhouette with sweeping midnight cape & blue city rim
  superhero_animal: {
    bgTop: '#030816',
    bgBottom: '#010308',
    glowColor: '#2563eb',
    rimColor: '#bae6fd',
    glowX: '52%',
    glowY: '36%',
    atmosphere: 'skyline',
    silhouettePath:
      'M22 160 L78 100 L96 76 L94 44 L108 54 C118 48 130 48 140 54 L152 40 L156 64 C168 72 174 80 166 88 L224 160 Z',
    furDetailPath: 'M94 44 L108 54 C118 48 130 48 140 54 L152 40 L156 64',
    eyeGlints: [[148, 66, 1.5]],
  },
};

const WildlifeSilhouetteCard: React.FC<{
  id: TransformTemplateId;
  spec: WildlifeSpec;
  alt: string;
}> = ({ id, spec, alt }) => {
  const gradId = `wl2-bg-${id}`;
  const glowId = `wl2-glow-${id}`;
  const blurId = `wl2-blur-${id}`;
  const rimBlurId = `wl2-rimblur-${id}`;
  const rimId = `wl2-rim-${id}`;

  return (
    <div
      role="img"
      aria-label={alt}
      className="relative w-full h-full overflow-hidden bg-[#030406]"
    >
      <svg
        viewBox="0 0 240 160"
        preserveAspectRatio="xMidYMid slice"
        className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={spec.bgTop} />
            <stop offset="100%" stopColor={spec.bgBottom} />
          </linearGradient>
          <radialGradient id={glowId} cx={spec.glowX} cy={spec.glowY} r="58%">
            <stop offset="0%" stopColor={spec.rimColor} stopOpacity="0.46" />
            <stop offset="28%" stopColor={spec.glowColor} stopOpacity="0.34" />
            <stop offset="68%" stopColor={spec.glowColor} stopOpacity="0.08" />
            <stop offset="100%" stopColor={spec.bgBottom} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={rimId} x1="0.2" y1="0" x2="1" y2="0.8">
            <stop offset="0%" stopColor={spec.rimColor} stopOpacity="0.18" />
            <stop offset="55%" stopColor={spec.rimColor} stopOpacity="0.92" />
            <stop offset="100%" stopColor={spec.glowColor} stopOpacity="0.38" />
          </linearGradient>
          <filter id={blurId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="5.5" />
          </filter>
          <filter id={rimBlurId} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="2.4" />
          </filter>
        </defs>

        <rect width="240" height="160" fill={`url(#${gradId})`} />
        <rect width="240" height="160" fill={`url(#${glowId})`} />

        {/* Atmospheric volumetric background planes */}
        {spec.atmosphere === 'bamboo' && (
          <g>
            <g fill="#061610" opacity="0.72" filter={`url(#${rimBlurId})`}>
              <rect x="20" y="0" width="12" height="160" />
              <rect x="50" y="0" width="5" height="160" />
              <rect x="190" y="0" width="10" height="160" />
              <rect x="216" y="0" width="7" height="160" />
            </g>
            <ellipse cx="120" cy="128" rx="130" ry="24" fill="#10b981" opacity="0.18" filter={`url(#${blurId})`} />
          </g>
        )}
        {spec.atmosphere === 'savanna' && (
          <g>
            <ellipse cx="148" cy="108" rx="130" ry="28" fill={spec.glowColor} opacity="0.32" filter={`url(#${blurId})`} />
            <rect x="0" y="132" width="240" height="28" fill="#030201" />
          </g>
        )}
        {spec.atmosphere === 'polar' && (
          <g>
            <path d="M-20 44 Q72 4 152 38 T260 16" fill="none" stroke="#38bdf8" strokeWidth="22" opacity="0.26" filter={`url(#${blurId})`} />
            <ellipse cx="120" cy="146" rx="145" ry="26" fill="#0c1f35" opacity="0.78" />
          </g>
        )}
        {spec.atmosphere === 'skyline' && (
          <g>
            <polygon points="104,0 144,0 202,160 54,160" fill="#60a5fa" opacity="0.08" filter={`url(#${blurId})`} />
            <g fill="#050a14" opacity="0.88">
              <rect x="6" y="68" width="26" height="92" />
              <rect x="38" y="90" width="20" height="70" />
              <rect x="178" y="84" width="24" height="76" />
              <rect x="206" y="60" width="32" height="100" />
            </g>
          </g>
        )}
        {spec.atmosphere === 'rainforest' && (
          <g>
            <ellipse cx="132" cy="128" rx="108" ry="22" fill={spec.glowColor} opacity="0.26" filter={`url(#${blurId})`} />
            <path d="M0 132 Q68 118 134 130 T240 124 L240 160 L0 160 Z" fill="#020503" />
          </g>
        )}

        {/* Out-of-focus cinematic dust / dew bokeh */}
        <g filter={`url(#${rimBlurId})`} fill={spec.rimColor} opacity="0.28">
          <circle cx="52" cy="54" r="3.2" />
          <circle cx="192" cy="46" r="4" />
          <circle cx="206" cy="84" r="2.6" />
          <circle cx="64" cy="96" r="2.8" />
        </g>

        {/* Soft volumetric halo rim behind the animal (replaces harsh cartoon outline!) */}
        <path
          d={spec.silhouettePath}
          fill={spec.rimColor}
          opacity="0.34"
          filter={`url(#${blurId})`}
        />

        {/* Deep photographic silhouette */}
        <path d={spec.silhouettePath} fill="#040507" />

        {/* Feathered directional backlight edge along the lit side ONLY */}
        {spec.furDetailPath && (
          <path
            d={spec.furDetailPath}
            fill={id === 'funny_pet' ? 'rgba(250,204,21,0.22)' : 'none'}
            stroke={`url(#${rimId})`}
            strokeWidth={id === 'funny_pet' ? '1.1' : '1.8'}
            strokeLinecap="round"
            opacity="0.92"
          />
        )}

        {/* Tiny natural catchlight glints in the eyes */}
        {spec.eyeGlints?.map(([cx, cy, r], idx) => (
          <g key={idx}>
            <circle cx={cx} cy={cy} r={r * 2.2} fill={spec.rimColor} opacity="0.24" filter={`url(#${rimBlurId})`} />
            <circle cx={cx} cy={cy} r={r} fill={spec.rimColor} opacity="0.9" />
          </g>
        ))}
      </svg>

      <FilmGrainAndVignette grainOpacity={0.1} />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-black/94 via-black/26 to-black/10 pointer-events-none"
      />
    </div>
  );
};

const SuperheroSkylineCard: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#03060e]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <linearGradient id="sh2-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#050b19" />
          <stop offset="54%" stopColor="#12274a" />
          <stop offset="100%" stopColor="#04070e" />
        </linearGradient>
        <radialGradient id="sh2-flare" cx="50%" cy="38%" r="52%">
          <stop offset="0%" stopColor="#7dd3fc" stopOpacity="0.46" />
          <stop offset="42%" stopColor="#2563eb" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#04070e" stopOpacity="0" />
        </radialGradient>
        <filter id="sh2-blur" x="-35%" y="-35%" width="170%" height="170%">
          <feGaussianBlur stdDeviation="4.5" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="url(#sh2-sky)" />
      <rect width="240" height="160" fill="url(#sh2-flare)" />
      {/* Rain-lit towering skyscrapers */}
      <g fill="#050912">
        <rect x="0" y="64" width="28" height="96" />
        <rect x="32" y="88" width="22" height="72" />
        <rect x="180" y="82" width="22" height="78" />
        <rect x="206" y="56" width="34" height="104" />
      </g>
      <g fill="#93c5fd" opacity="0.28">
        <rect x="8" y="82" width="12" height="1.5" />
        <rect x="214" y="72" width="16" height="1.5" />
        <rect x="214" y="88" width="12" height="1.5" />
      </g>
      {/* Volumetric searchlight beams crossing sky */}
      <polygon points="88,0 132,0 190,160 54,160" fill="#bae6fd" opacity="0.09" filter="url(#sh2-blur)" />
      {/* Soft rim halo behind heroic broad-shouldered figure & billowing cape */}
      <path
        d="M52 160 C68 134 80 110 92 86 C98 76 108 72 114 70 L114 54 C114 44 126 44 126 54 L126 70 C134 72 142 76 146 84 C162 110 176 134 198 160 Z"
        fill="#7dd3fc"
        opacity="0.34"
        filter="url(#sh2-blur)"
      />
      {/* Heroic figure with broad shoulders & dynamic wind-swept cape silhouette */}
      <path
        d="M36 160 C58 130 78 104 98 76 C104 70 110 68 114 66 L114 52 C114 44 126 44 126 52 L126 66 C132 68 138 72 142 78 C154 98 166 118 194 146 L210 160 Z"
        fill="#03050a"
      />
      {/* Crisp shoulder & collar rim catchlight */}
      <path
        d="M98 76 C104 70 110 68 114 66 L114 52 C114 44 126 44 126 52 L126 66 C132 68 138 72 142 78"
        fill="none"
        stroke="#bae6fd"
        strokeWidth="1.2"
        opacity="0.72"
      />
      {/* Rain-slicked ledge silhouette */}
      <rect x="44" y="138" width="152" height="22" fill="#020307" />
      <line x1="44" y1="138" x2="196" y2="138" stroke="#38bdf8" strokeWidth="0.6" opacity="0.3" />
    </svg>
    <FilmGrainAndVignette grainOpacity={0.095} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/94 via-black/22 to-transparent pointer-events-none" />
  </div>
);

const CartoonStudio3DCard: React.FC<{ alt: string }> = ({ alt }) => (
  <div role="img" aria-label={alt} className="relative w-full h-full overflow-hidden bg-[#05050a]">
    <svg viewBox="0 0 240 160" preserveAspectRatio="xMidYMid slice" className="w-full h-full transition-transform duration-500 ease-out group-hover:scale-105" aria-hidden="true">
      <defs>
        <radialGradient id="ct2-bg" cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#1e1b4b" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#0f172a" />
          <stop offset="100%" stopColor="#040407" />
        </radialGradient>
        <radialGradient id="ct2-glass" cx="32%" cy="28%" r="68%">
          <stop offset="0%" stopColor="#f5f3ff" stopOpacity="0.96" />
          <stop offset="22%" stopColor="#a78bfa" stopOpacity="0.88" />
          <stop offset="65%" stopColor="#4c1d95" stopOpacity="0.9" />
          <stop offset="100%" stopColor="#0f0a1f" />
        </radialGradient>
        <radialGradient id="ct2-amber" cx="34%" cy="30%" r="64%">
          <stop offset="0%" stopColor="#fef3c7" stopOpacity="0.94" />
          <stop offset="30%" stopColor="#f59e0b" stopOpacity="0.86" />
          <stop offset="72%" stopColor="#78350f" />
          <stop offset="100%" stopColor="#1c1917" />
        </radialGradient>
        <filter id="ct2-soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>
      <rect width="240" height="160" fill="url(#ct2-bg)" />
      {/* Studio bounce lights & soft shadows */}
      <ellipse cx="108" cy="116" rx="46" ry="12" fill="#000" opacity="0.72" filter="url(#ct2-soft)" />
      <ellipse cx="164" cy="118" rx="28" ry="8" fill="#000" opacity="0.68" filter="url(#ct2-soft)" />
      <ellipse cx="110" cy="118" rx="34" ry="7" fill="#7c3aed" opacity="0.28" filter="url(#ct2-soft)" />
      {/* Subsurface-lit glossy sculptural 3D render forms */}
      <circle cx="108" cy="76" r="34" fill="url(#ct2-glass)" />
      <ellipse cx="96" cy="58" rx="9" ry="5" fill="#fff" opacity="0.36" transform="rotate(-24 96 58)" />
      <circle cx="162" cy="96" r="19" fill="url(#ct2-amber)" />
      <ellipse cx="155" cy="86" rx="5" ry="3" fill="#fff" opacity="0.42" transform="rotate(-24 155 86)" />
      {/* Ambient studio bokeh */}
      <circle cx="52" cy="48" r="6" fill="#38bdf8" opacity="0.16" filter="url(#ct2-soft)" />
      <circle cx="196" cy="42" r="8" fill="#f59e0b" opacity="0.18" filter="url(#ct2-soft)" />
    </svg>
    <FilmGrainAndVignette grainOpacity={0.08} />
    <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-black/92 via-black/20 to-transparent pointer-events-none" />
  </div>
);

export const CinematicTransformCardVisual: React.FC<{
  id: TransformTemplateId;
  alt: string;
  className?: string;
}> = ({ id, alt, className = '' }) => {
  const map: Record<TransformTemplateId, { src: string; imgClass?: string; grain?: number }> = {
    none: { src: CINEMATIC_ASSETS.promoCreatorPortrait, imgClass: 'object-[50%_22%]' },
    cat: { src: transformCatImg, imgClass: 'object-[50%_30%]' },
    dog_pet_dance: { src: transformDogImg, imgClass: 'object-[50%_26%]' },
    panda: { src: transformPandaImg, imgClass: 'object-[50%_38%]' },
    monkey: { src: transformMonkeyImg, imgClass: 'object-[50%_36%]' },
    lion: { src: transformLionImg, imgClass: 'object-[50%_28%]' },
    penguin: { src: transformPenguinImg, imgClass: 'object-[50%_24%]' },
    elephant: { src: transformElephantImg, imgClass: 'object-[50%_46%]' },
    frog: { src: transformFrogImg, imgClass: 'object-[50%_34%]' },
    rabbit: { src: transformRabbitImg, imgClass: 'object-[50%_42%]' },
    horse: { src: transformHorseImg, imgClass: 'object-[50%_38%]' },
    baby_animal_dance: { src: pixarKittenCubImg, imgClass: 'object-[50%_28%]' },
    funny_pet: { src: styleViralPetsImg, imgClass: 'object-[50%_30%]' },
    superhero_animal: { src: transformSuperheroAnimalImg, imgClass: 'object-[50%_26%]' },
    superhero: { src: transformSuperheroImg, imgClass: 'object-[50%_24%]' },
    anime: { src: styleCyberAnimeImg, imgClass: 'object-[50%_38%]' },
    cartoon: { src: style3dCartoonImg, imgClass: 'object-[50%_34%]' },
    king_queen: { src: photoRoyalCrownImg, imgClass: 'object-[50%_24%]' },
    movie_star_style: { src: CINEMATIC_ASSETS.promoCreatorPortrait, imgClass: 'object-[50%_18%] saturate-[1.08]' },
    dance: { src: photoViralDanceImg, imgClass: 'object-[50%_22%]' },
    baby_dance: { src: CINEMATIC_ASSETS.wholesomeFamily, imgClass: 'object-[50%_24%] saturate-[1.05]' },
    old_movie: { src: styleDarkHistoryImg, imgClass: 'grayscale contrast-[1.18] brightness-[0.95]', grain: 0.1 },
    breaking_news_prank: { src: prankBreakingNewsImg, imgClass: 'object-[50%_22%]' },
    giant_pet_city: { src: prankGiantPetImg, imgClass: 'object-[50%_28%]' },
    skydiving_cat: { src: prankSkydivingCatImg, imgClass: 'object-[50%_30%]' },
    chef_puppy_chaos: { src: prankChefPuppyImg, imgClass: 'object-[50%_34%]' },
    caught_by_paparazzi: { src: prankPaparazziWalkImg, imgClass: 'object-[50%_24%]' },
    tiny_action_figure: { src: prankActionFigureImg, imgClass: 'object-[50%_35%]' },
    dj_cat_club: { src: photoDjCatImg, imgClass: 'object-[50%_30%]' },
    space_astronaut: { src: photoSpaceSelfieImg, imgClass: 'object-[50%_26%]' },
  };

  const entry = map[id] || map.cat;
  return (
    <DarkPhotoFrame
      src={entry.src}
      alt={alt}
      className={className}
      imgClassName={`brightness-100 contrast-[1.04] saturate-[1.06] ${entry.imgClass || 'object-center'}`}
      grainOpacity={entry.grain ?? 0.02}
      scrimClassName="from-black/60 via-transparent to-transparent"
    />
  );
};
