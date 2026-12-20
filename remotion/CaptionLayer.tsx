import React, { useMemo } from 'react';
import { AbsoluteFill, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { CaptionStyle, CaptionWord } from './types';

interface CaptionLayerProps {
  words: CaptionWord[];
  style: CaptionStyle;
  showSafeZoneGuides?: boolean;
}

interface WordChunk {
  words: CaptionWord[];
  startSec: number;
  endSec: number;
}

export const CaptionLayer: React.FC<CaptionLayerProps> = ({
  words,
  style = 'bold-pop',
  showSafeZoneGuides = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentSec = frame / fps;

  // Group words into natural short phrases (3 to 4 words per chunk)
  const chunks = useMemo<WordChunk[]>(() => {
    if (!words || words.length === 0) return [];
    const result: WordChunk[] = [];
    const chunkSize = 3;
    for (let i = 0; i < words.length; i += chunkSize) {
      const slice = words.slice(i, i + chunkSize);
      result.push({
        words: slice,
        startSec: slice[0].startSec,
        endSec: slice[slice.length - 1].endSec + 0.25, // slight persistence
      });
    }
    return result;
  }, [words]);

  // Find the currently active chunk
  const currentChunk = useMemo(() => {
    return chunks.find(
      (c) => currentSec >= c.startSec - 0.05 && currentSec <= c.endSec
    );
  }, [chunks, currentSec]);

  if (!currentChunk && !showSafeZoneGuides) {
    return null;
  }

  // Safe zone guidelines:
  // In vertical 9:16 (1080x1920), top 200px is occupied by search/tabs;
  // bottom 480px-540px is occupied by caption text, music title, like/share icons on right.
  // The golden vertical position for kinetic captions is ~ 65% to 70% from top (bottom ~ 30%).
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {/* Optional Safe Zone Visualization Overlay for creators */}
      {showSafeZoneGuides && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            border: '2px dashed rgba(239, 68, 68, 0.4)',
            pointerEvents: 'none',
          }}
        >
          {/* Top header margin */}
          <div
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              height: '180px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              borderBottom: '1px dashed rgba(239, 68, 68, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#f87171',
              fontSize: '24px',
              fontWeight: 700,
              letterSpacing: '1px',
            }}
          >
            TOP SAFE MARGIN (SEARCH / TABS)
          </div>

          {/* Right rail margin (Like, Comment, Share icons) */}
          <div
            style={{
              position: 'absolute',
              right: 0,
              top: '180px',
              bottom: '480px',
              width: '160px',
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              borderLeft: '1px dashed rgba(239, 68, 68, 0.4)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              writingMode: 'vertical-rl',
              color: '#f87171',
              fontSize: '20px',
              fontWeight: 600,
            }}
          >
            RIGHT RAIL UI (ICONS)
          </div>

          {/* Bottom margin (Sound bar, TikTok text, profile) */}
          <div
            style={{
              position: 'absolute',
              bottom: 0,
              left: 0,
              right: 0,
              height: '480px',
              backgroundColor: 'rgba(239, 68, 68, 0.12)',
              borderTop: '1px dashed rgba(239, 68, 68, 0.5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#f87171',
              fontSize: '24px',
              fontWeight: 700,
            }}
          >
            BOTTOM SAFE MARGIN (CAPTIONS & SOUND BAR)
          </div>

          {/* Recommended Safe Center Box */}
          <div
            style={{
              position: 'absolute',
              bottom: '500px',
              left: '100px',
              right: '180px',
              height: '240px',
              border: '2px solid rgba(16, 185, 129, 0.6)',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              borderRadius: '16px',
              display: 'flex',
              alignItems: 'flex-start',
              padding: '12px',
              color: '#34d399',
              fontSize: '20px',
              fontWeight: 700,
            }}
          >
            OPTIMAL 9:16 CAPTION SAFE ZONE
          </div>
        </div>
      )}

      {/* Main Kinetic Captions Container */}
      {currentChunk && (
        <div
          style={{
            position: 'absolute',
            bottom: '510px', // safely above bottom UI safe zone
            left: '60px',
            right: '80px',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            alignItems: 'center',
            gap: style === 'minimal' ? '18px' : '24px',
            textAlign: 'center',
            zIndex: 50,
          }}
        >
          {style === 'minimal' ? (
            <div
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '16px',
                padding: '18px 36px',
                backgroundColor: 'rgba(0, 0, 0, 0.65)',
                backdropFilter: 'blur(16px)',
                borderRadius: '9999px',
                border: '1px solid rgba(255, 255, 255, 0.18)',
                boxShadow: '0 20px 40px rgba(0,0,0,0.5)',
              }}
            >
              {currentChunk.words.map((w, idx) => {
                const isActive = currentSec >= w.startSec && currentSec < w.endSec;
                return (
                  <span
                    key={idx}
                    style={{
                      fontFamily: 'system-ui, -apple-system, sans-serif',
                      fontSize: '44px',
                      fontWeight: isActive ? 800 : 500,
                      color: isActive ? '#fef08a' : '#e2e8f0',
                      textShadow: isActive ? '0 0 20px rgba(250, 204, 21, 0.8)' : 'none',
                      transition: 'all 0.1s ease',
                      transform: isActive ? 'scale(1.08)' : 'scale(1.0)',
                      display: 'inline-block',
                      margin: '4px 12px',
                    }}
                  >
                    {w.word}
                  </span>
                );
              })}
            </div>
          ) : style === 'karaoke' ? (
            <div
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '20px',
                padding: '16px 28px',
                backgroundColor: 'rgba(15, 23, 42, 0.75)',
                borderRadius: '24px',
                border: '2px solid rgba(245, 158, 11, 0.4)',
                boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.7)',
              }}
            >
              {currentChunk.words.map((w, idx) => {
                const isPassed = currentSec >= w.endSec;
                const isActive = currentSec >= w.startSec && currentSec < w.endSec;
                const wordStartFrame = Math.round(w.startSec * fps);
                const progressSinceStart = Math.max(0, frame - wordStartFrame);

                const popScale = isActive
                  ? spring({
                      frame: progressSinceStart,
                      fps,
                      config: { damping: 10, mass: 0.4, stiffness: 240 },
                    }) * 0.15 + 1.05
                  : 1.0;

                return (
                  <span
                    key={idx}
                    style={{
                      fontFamily: '"Impact", "Arial Black", sans-serif',
                      fontSize: '52px',
                      textTransform: 'uppercase',
                      letterSpacing: '1px',
                      color: isActive ? '#fbbf24' : isPassed ? '#fde68a' : '#94a3b8',
                      WebkitTextStroke: '2.5px #000000',
                      textShadow: isActive ? '0 0 25px #f59e0b, 0 6px 12px #000' : '0 4px 8px #000',
                      transform: `scale(${popScale})`,
                      display: 'inline-block',
                      margin: '4px 14px',
                    }}
                  >
                    {w.word}
                  </span>
                );
              })}
            </div>
          ) : (
            /* bold-pop: Hormozi/MrBeast viral kinetic caption style with proper word spacing */
            <div
              style={{
                display: 'inline-flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '24px',
                columnGap: '24px',
                rowGap: '12px',
              }}
            >
              {currentChunk.words.map((w, idx) => {
                const isActive = currentSec >= w.startSec && currentSec < w.endSec;
                const wordStartFrame = Math.round(w.startSec * fps);
                const framesSinceActive = Math.max(0, frame - wordStartFrame);

                // Spring scale pop when word triggers
                const springScale = isActive
                  ? spring({
                      frame: framesSinceActive,
                      fps,
                      config: { damping: 12, mass: 0.4, stiffness: 260 },
                    }) * 0.22 + 1.05
                  : 1.0;

                return (
                  <span
                    key={idx}
                    style={{
                      fontFamily: '"Impact", "Montserrat", "Arial Black", sans-serif',
                      fontSize: '56px',
                      fontWeight: 900,
                      textTransform: 'uppercase',
                      letterSpacing: '2px',
                      lineHeight: 1.1,
                      color: isActive ? '#fbbf24' : '#ffffff', // bright amber/yellow for active word
                      WebkitTextStroke: '4px #000000',
                      paintOrder: 'stroke fill',
                      textShadow: isActive
                        ? '0 0 30px #f59e0b, 0 0 15px #d97706, 0 8px 16px rgba(0,0,0,0.9)'
                        : '0 8px 16px rgba(0,0,0,0.95)',
                      transform: `scale(${springScale}) ${isActive ? 'rotate(-1.5deg)' : 'rotate(0deg)'}`,
                      display: 'inline-block',
                      margin: '6px 16px',
                      transformOrigin: 'center center',
                    }}
                  >
                    {w.word}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </AbsoluteFill>
  );
};
