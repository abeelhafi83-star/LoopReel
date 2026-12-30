import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { RenderCaptions } from '../src/types/renderManifest';
import { groupWordsIntoPhrases } from '../lib/captionPhrases';
import { CAPTION_SAFE_ZONE } from '../lib/videoLayout';

interface CaptionLayerProps {
  captions: RenderCaptions;
}

export const CaptionLayer: React.FC<CaptionLayerProps> = ({ captions }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (
    captions?.enabled === false ||
    captions?.captionsEnabled === false ||
    captions?.style === 'none' ||
    !captions?.words ||
    captions.words.length === 0
  ) {
    return null;
  }

  const currentSec = frame / fps;

  // Frame-0 Hook Title Card owns the first 1.0 second cleanly before switching to kinetic captions
  if (currentSec < 1.0) {
    return null;
  }

  const phrases = groupWordsIntoPhrases(captions.words);
  if (phrases.length === 0) return null;

  let activePhraseIdx = -1;
  let activeWordIdxInPhrase = 0;

  for (let pIdx = 0; pIdx < phrases.length; pIdx++) {
    const phrase = phrases[pIdx];
    const nextPhraseStart = phrases[pIdx + 1]?.startSec ?? phrase.endSec + 0.45;
    if (currentSec >= phrase.startSec && currentSec < Math.max(phrase.endSec + 0.15, nextPhraseStart)) {
      activePhraseIdx = pIdx;
      // Locate the currently spoken word inside this 3-5 word phrase
      for (let wIdx = 0; wIdx < phrase.words.length; wIdx++) {
        const w = phrase.words[wIdx];
        const nextWordStart = phrase.words[wIdx + 1]?.startSec ?? phrase.endSec + 0.25;
        if (currentSec >= w.startSec && currentSec <= Math.max(w.endSec + 0.08, nextWordStart)) {
          activeWordIdxInPhrase = wIdx;
          break;
        }
        if (currentSec >= w.startSec) {
          activeWordIdxInPhrase = wIdx;
        }
      }
      break;
    }
  }

  // If the first phrase starts before 1.0s and we just exited the 1.0s Hook Title Card, show it cleanly
  if (activePhraseIdx === -1 && currentSec >= 1.0 && currentSec <= phrases[0].endSec + 0.3) {
    activePhraseIdx = 0;
    activeWordIdxInPhrase = phrases[0].words.length - 1;
  }

  if (activePhraseIdx === -1) {
    return null;
  }

  const chunk = phrases[activePhraseIdx].words;
  const activeWord = chunk[activeWordIdxInPhrase] || chunk[0];

  const wordStartFrame = Math.round((activeWord?.startSec || 1.0) * fps);
  const popProgress = spring({
    frame: Math.max(0, frame - wordStartFrame),
    fps,
    config: { damping: 14, stiffness: 260, mass: 0.6 },
  });
  const activeScale = interpolate(popProgress, [0, 1], [0.94, 1.08]);

  // Legacy top/center/bottom values all normalize to the FFmpeg center-lower
  // safe zone: below faces, above Reels/TikTok bottom UI.
  const positionClass = 'justify-end';

  const highlightColor = captions.highlightColor || '#9333EA';
  const fontSize = Math.max(40, Math.min(86, captions.fontSize || 62));
  const style = captions.style || 'purple-pill-karaoke';

  return (
    <AbsoluteFill
      className={`pointer-events-none flex flex-col items-center ${positionClass}`}
      style={{
        paddingLeft: CAPTION_SAFE_ZONE.marginLeft,
        paddingRight: CAPTION_SAFE_ZONE.marginRight,
        paddingBottom: CAPTION_SAFE_ZONE.marginVertical,
      }}
    >
      <div className="flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 text-center max-w-[820px]">
        {chunk.map((w, idx) => {
          const isActive = idx === activeWordIdxInPhrase;

          const baseTextShadow =
            style === 'neon-glow'
              ? isActive
                ? `0 0 24px ${highlightColor}, 0 0 48px ${highlightColor}, 0 6px 14px rgba(0,0,0,0.95)`
                : '0 4px 12px rgba(0,0,0,0.95)'
              : style === 'clean-minimal'
              ? '0 4px 16px rgba(0,0,0,0.85)'
              : '0 8px 0 #000, -4px -4px 0 #000, 4px -4px 0 #000, -4px 4px 0 #000, 4px 4px 0 #000, 0 12px 24px rgba(0,0,0,0.9)';

          const isPurplePill = style === 'purple-pill-karaoke';
          const pillColor =
            highlightColor && highlightColor.toUpperCase() !== '#FACC15'
              ? highlightColor
              : '#9333EA';

          const bgBadge =
            style === 'comic-pop' && isActive
              ? {
                  backgroundColor: highlightColor,
                  color: '#020617',
                  padding: '2px 16px',
                  borderRadius: '16px',
                  textShadow: 'none',
                  boxShadow: '0 8px 0 rgba(0,0,0,0.9)',
                }
              : isPurplePill && isActive
              ? {
                  backgroundColor: pillColor,
                  color: '#FFFFFF',
                  padding: '4px 20px',
                  borderRadius: '9999px',
                  textShadow: '0 2px 6px rgba(0,0,0,0.45)',
                  boxShadow: `0 6px 22px ${pillColor}AA, 0 4px 0 rgba(0,0,0,0.55)`,
                }
              : {};

          return (
            <span
              key={`${activePhraseIdx}-${idx}-${w.word}`}
              className="font-caption-impact uppercase tracking-wide leading-tight inline-block"
              style={{
                fontSize: `${fontSize}px`,
                color:
                  isActive && style !== 'comic-pop' && !isPurplePill
                    ? highlightColor
                    : '#FFFFFF',
                transform: isActive && !isPurplePill ? `scale(${activeScale})` : 'scale(1)',
                textShadow: baseTextShadow,
                transition: 'color 80ms linear',
                ...bgBadge,
              }}
            >
              {w.word}
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
