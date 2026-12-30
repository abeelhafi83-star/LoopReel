import React from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { TEMPLATE_PACKS, type TemplatePack } from '../data/templatePacks';
import { StoryNicheArtwork } from './CinematicCardArtwork';

interface TrendingTemplateGalleryProps {
  selectedPackId: TemplatePack['id'];
  onSelectTemplate: (pack: TemplatePack) => void;
}

const TEMPLATE_COPY: Record<
  TemplatePack['id'],
  {
    displayNiche: string;
    oneLineHook: string;
  }
> = {
  true_story: {
    displayNiche: 'True Story',
    oneLineHook: 'The stray dog who waited 9 years at the same train station for his owner.',
  },
  reddit_story: {
    displayNiche: 'Reddit Story',
    oneLineHook: 'My coworker stole credit for my deck, so I sent the CEO one hidden slide.',
  },
  horror: {
    displayNiche: 'Horror',
    oneLineHook: 'At 3:12 AM my baby monitor picked up a whisper—even though we live alone.',
  },
  motivation: {
    displayNiche: 'Motivation',
    oneLineHook: 'Five tiny morning habits that quietly rebuild your confidence in 30 days.',
  },
  real_estate: {
    displayNiche: 'Real Estate',
    oneLineHook: 'Inside a sunlit modern 3-bedroom loft with floor-to-ceiling city views.',
  },
  restaurant_promo: {
    displayNiche: 'Restaurant',
    oneLineHook: 'Wood-fired sourdough pizza finished with hot honey and fresh basil.',
  },
};

export const TrendingTemplateGallery: React.FC<TrendingTemplateGalleryProps> = ({
  selectedPackId,
  onSelectTemplate,
}) => {
  return (
    <div
      data-testid="trending-template-gallery"
      className="w-full max-w-4xl text-left space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1">
        <div>
          <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
            Trending templates · Popular story styles
          </h2>
          <p className="text-xs text-slate-400">
            Tap any story style card to launch a free instant preview — no signup required.
          </p>
        </div>
        <span className="text-[11px] text-slate-400">
          6 vertical 9:16 styles · Scenes + voice + captions
        </span>
      </div>

      {/* Visual Image-Card Grid: 2 cols on mobile (390px), 3 cols on desktop */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
        {TEMPLATE_PACKS.map((pack) => {
          const visual = TEMPLATE_COPY[pack.id];
          const isSelected = pack.id === selectedPackId;

          return (
            <button
              key={pack.id}
              type="button"
              data-testid={`template-pack-${pack.id}`}
              aria-pressed={isSelected}
              onClick={() => onSelectTemplate(pack)}
              className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                isSelected
                  ? 'bg-[#090d14] border-emerald-400 ring-2 ring-emerald-400/50 shadow-lg shadow-emerald-500/10'
                  : 'bg-[#090c12] border-slate-800/90 hover:border-slate-600'
              }`}
            >
              {/* Dark Cinematic Artwork (Existing Realistic Assets + Architectural Code Scenes) */}
              <div className="relative w-full aspect-[16/10] bg-[#06080d] overflow-hidden border-b border-slate-800/80">
                <StoryNicheArtwork
                  packId={pack.id}
                  alt={`${visual.displayNiche} cinematic 9:16 story template preview`}
                />
                {isSelected && (
                  <span
                    aria-hidden="true"
                    className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow-md ring-2 ring-black/80"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                  </span>
                )}
                <div className="absolute bottom-2 inset-x-2.5 flex items-end justify-between gap-1.5">
                  <span className="text-xs sm:text-sm font-black text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)] truncate">
                    {visual.displayNiche}
                  </span>
                  <span className="text-[10px] font-mono font-bold text-amber-300/95 drop-shadow shrink-0">
                    9:16
                  </span>
                </div>
              </div>

              {/* Hook + Free Preview Cue */}
              <div className="flex-1 p-2.5 sm:p-3 flex flex-col justify-between gap-1.5">
                <p className="text-[11px] sm:text-xs text-slate-300 leading-snug line-clamp-2">
                  &ldquo;{visual.oneLineHook}&rdquo;
                </p>

                <div className="flex items-center justify-between text-[11px] font-bold text-emerald-300 pt-0.5">
                  <span>Preview free</span>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
