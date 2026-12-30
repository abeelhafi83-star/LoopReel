import React, { useState } from 'react';
import { ArrowRight, Wand2 } from 'lucide-react';
import {
  TRANSFORM_TEMPLATE_GROUPS,
  getTransformTemplatesByGroup,
  type TransformTemplateGroupId,
  type TransformTemplateId,
} from '../data/transformTemplates';
import { TransformTemplateArtwork } from './TransformTemplateArtwork';

interface HomepageTransformGalleryProps {
  onSelectTemplate: (templateId: TransformTemplateId) => void;
}

export const HomepageTransformGallery: React.FC<HomepageTransformGalleryProps> = ({
  onSelectTemplate,
}) => {
  const [activeGroup, setActiveGroup] = useState<TransformTemplateGroupId>('trending');
  const visibleTemplates = getTransformTemplatesByGroup(activeGroup);

  return (
    <div
      data-testid="homepage-transform-gallery"
      className="w-full max-w-4xl text-left space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div className="space-y-0.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-300">
            <Wand2 className="w-3.5 h-3.5 shrink-0" />
            <span>Photo to Video · Transform Styles</span>
          </div>
          <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
            Pick a look to turn your photo into a 9:16 video
          </h2>
          <p className="text-xs text-slate-400">
            Tap any image card to open Transform with that style ready — upload &amp; preview free.
          </p>
        </div>

        {/* Category Filter Tabs */}
        <div
          role="group"
          aria-label="Transform style categories"
          className="flex flex-wrap items-center gap-1.5"
        >
          {TRANSFORM_TEMPLATE_GROUPS.map((group) => {
            const isActive = group.id === activeGroup;
            return (
              <button
                key={group.id}
                type="button"
                data-testid={`home-transform-group-${group.id}`}
                aria-pressed={isActive}
                onClick={() => setActiveGroup(group.id)}
                className={`min-h-[34px] px-2.5 py-1 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-amber-400 text-slate-950 border-amber-300'
                    : 'bg-slate-900/90 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                }`}
              >
                {group.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Visual Image-Card Grid (2 cols on mobile, 3-4 cols on tablet/desktop) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
        {visibleTemplates.map((tpl) => (
          <button
            key={tpl.id}
            type="button"
            data-testid={`home-transform-card-${tpl.id}`}
            onClick={() => onSelectTemplate(tpl.id)}
            className="group relative overflow-hidden rounded-xl border border-slate-800 hover:border-amber-400/80 bg-slate-900/90 text-left transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 flex flex-col"
          >
            <div className="relative w-full aspect-[4/3] overflow-hidden bg-slate-950 border-b border-slate-800/80">
              <TransformTemplateArtwork template={tpl} />
            </div>

            <div className="p-2.5 flex items-center justify-between gap-1.5 bg-slate-900/95">
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-black text-white truncate leading-tight">
                  {tpl.label}
                </div>
                <div className="text-[11px] text-slate-400 truncate leading-snug">
                  {tpl.tagline}
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-amber-300 shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};
