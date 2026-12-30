import React, { useEffect, useState } from 'react';
import { Film } from 'lucide-react';
import { stripInternalPromptLeak } from '../data/templatePacks';

interface SceneImageWithFallbackProps {
  src?: string | null;
  alt: string;
  sceneNumber: number;
  totalScenes?: number;
  narration?: string;
  compact?: boolean;
  loading?: 'eager' | 'lazy';
  fetchPriority?: 'high' | 'low' | 'auto';
  draggable?: boolean;
  className?: string;
  imgClassName?: string;
  placeholderClassName?: string;
  sceneLabel?: string;
}

function appendRetryParam(url: string): string {
  if (!url || url.startsWith('data:') || url.startsWith('blob:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}lr_retry=1`;
}

/**
 * Single-source-of-truth scene image renderer for both main previews and scene thumbnails.
 * - Renders the exact `scene.imageUrl` passed in.
 * - On load failure, retries the SAME `scene.imageUrl` once.
 * - If no `scene.imageUrl` is present or retry fails, renders a dark obsidian placeholder
 *   card with that scene's narration text — NEVER substituting unrelated stock artwork.
 */
export const SceneImageWithFallback: React.FC<SceneImageWithFallbackProps> = ({
  src,
  alt,
  sceneNumber,
  totalScenes,
  narration,
  compact = false,
  loading = 'eager',
  fetchPriority = 'high',
  draggable = false,
  className,
  imgClassName = 'h-full w-full object-cover',
  placeholderClassName = 'h-full w-full',
  sceneLabel = 'Scene',
}) => {
  const resolvedImgClassName = className || imgClassName;
  const cleanSrc = (src || '').trim();
  const [retryCount, setRetryCount] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setRetryCount(0);
    setFailed(false);
  }, [cleanSrc]);

  const cleanNarration = stripInternalPromptLeak(narration) || '';

  if (!cleanSrc || failed) {
    if (compact) {
      return (
        <div
          role="img"
          aria-label={alt}
          data-testid={`scene-obsidian-placeholder-${sceneNumber}`}
          className={`flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0F1118] via-[#151824] to-[#0A0B10] px-1 py-1 text-center ${placeholderClassName}`}
        >
          <span className="text-[9px] font-extrabold uppercase tracking-wider text-purple-300">
            S{sceneNumber}
          </span>
          {cleanNarration ? (
            <span className="mt-0.5 line-clamp-2 text-[7px] leading-tight text-[#D1D5DB]/85">
              {cleanNarration}
            </span>
          ) : (
            <Film className="mt-0.5 h-3 w-3 text-[#9CA3AF]/60" />
          )}
        </div>
      );
    }

    return (
      <div
        role="img"
        aria-label={alt}
        data-testid={`scene-obsidian-placeholder-main-${sceneNumber}`}
        className={`relative flex flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#0B0D14] via-[#141724] to-[#090A0F] px-6 text-center ${placeholderClassName}`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_30%,rgba(147,51,234,0.16),transparent_65%)]"
        />
        <div className="relative z-10 flex max-w-[260px] flex-col items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-purple-400/30 bg-[#171923] shadow-lg">
            <Film className="h-5 w-5 text-purple-300" />
          </div>
          <span className="rounded-full border border-white/10 bg-[#171923]/90 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-purple-200">
            {sceneLabel} {sceneNumber}
            {totalScenes ? ` / ${totalScenes}` : ''}
          </span>
          {cleanNarration && (
            <p className="line-clamp-5 text-sm font-medium leading-relaxed text-[#E5E7EB]">
              “{cleanNarration}”
            </p>
          )}
        </div>
      </div>
    );
  }

  const effectiveSrc = retryCount > 0 ? appendRetryParam(cleanSrc) : cleanSrc;

  return (
    <img
      key={`${cleanSrc}::attempt-${retryCount}`}
      src={effectiveSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      fetchPriority={fetchPriority}
      draggable={draggable}
      onError={() => {
        if (retryCount === 0) {
          setRetryCount(1);
        } else {
          setFailed(true);
        }
      }}
      className={resolvedImgClassName}
    />
  );
};
