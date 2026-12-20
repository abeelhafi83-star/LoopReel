import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
import { OverlayType } from './types';

interface AtmosphericOverlayProps {
  type: OverlayType;
}

export const AtmosphericOverlay: React.FC<AtmosphericOverlayProps> = ({ type }) => {
  const frame = useCurrentFrame();

  if (type === 'none') {
    return null;
  }

  if (type === 'dust') {
    // 16 floating bokeh dust motes drifting upward with gentle pulsation
    const motes = Array.from({ length: 18 }).map((_, i) => {
      const seed = i * 137.5;
      const xBase = (seed % 90) + 5;
      const speed = 0.8 + ((i * 37) % 15) * 0.1;
      const size = 3 + (i % 5) * 3;
      const yPos = 110 - ((frame * speed * 0.6 + (i * 45)) % 130);
      const sway = Math.sin((frame * 0.04) + i) * 12;
      const opacity = 0.25 + 0.35 * Math.sin((frame * 0.05) + i * 2);

      return (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: `${xBase + sway}%`,
            top: `${yPos}%`,
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: '50%',
            backgroundColor: '#fed7aa',
            opacity: Math.max(0, opacity),
            boxShadow: `0 0 ${size * 2}px #fbbf24`,
            filter: 'blur(1px)',
            pointerEvents: 'none',
          }}
        />
      );
    });

    return (
      <AbsoluteFill style={{ mixBlendMode: 'screen', pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          {motes}
        </div>
      </AbsoluteFill>
    );
  }

  if (type === 'film-grain') {
    // Procedural flickering film grain using SVG feTurbulence
    const baseFreq = 0.75 + (frame % 4) * 0.03;
    const flickerOpacity = 0.18 + ((frame * 17) % 10) * 0.015;

    return (
      <AbsoluteFill style={{ mixBlendMode: 'overlay', pointerEvents: 'none', opacity: flickerOpacity }}>
        <svg
          width="100%"
          height="100%"
          xmlns="http://www.w3.org/2000/svg"
          style={{ width: '100%', height: '100%' }}
        >
          <filter id="film-grain-filter">
            <feTurbulence
              type="fractalNoise"
              baseFrequency={baseFreq}
              numOctaves={3}
              stitchTiles="stitch"
            />
            <feColorMatrix type="saturate" values="0" />
          </filter>
          <rect width="100%" height="100%" filter="url(#film-grain-filter)" />
        </svg>
      </AbsoluteFill>
    );
  }

  if (type === 'rain' || type === 'rain-snow') {
    // Slanted fast falling raindrops + drifting white snowflakes
    const drops = Array.from({ length: 28 }).map((_, i) => {
      const x = (i * 3.6) % 100;
      const speed = 18 + (i % 6) * 4;
      const y = ((frame * speed + (i * 70)) % 140) - 20;
      const length = 25 + (i % 4) * 15;
      const opacity = 0.2 + (i % 5) * 0.12;

      return (
        <div
          key={`drop-${i}`}
          style={{
            position: 'absolute',
            left: `${x}%`,
            top: `${y}%`,
            width: '1.5px',
            height: `${length}px`,
            background: 'linear-gradient(to bottom, rgba(255,255,255,0), rgba(200,230,255,0.7))',
            transform: 'rotate(-12deg)',
            opacity,
            pointerEvents: 'none',
          }}
        />
      );
    });

    // Snowflakes drifting with gentle lateral sway
    const flakes = Array.from({ length: 16 }).map((_, i) => {
      const xBase = (i * 6.2) % 95 + 2;
      const speed = 1.2 + (i % 4) * 0.5;
      const y = ((frame * speed * 0.7 + i * 50) % 120) - 10;
      const sway = Math.sin((frame * 0.05) + i * 1.5) * 15;
      const size = 3 + (i % 4) * 2.5;
      const opacity = 0.35 + (i % 3) * 0.2;

      return (
        <div
          key={`flake-${i}`}
          style={{
            position: 'absolute',
            left: `${xBase + sway}%`,
            top: `${y}%`,
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: '50%',
            backgroundColor: '#ffffff',
            opacity,
            boxShadow: '0 0 6px rgba(255, 255, 255, 0.8)',
            filter: 'blur(0.8px)',
            pointerEvents: 'none',
          }}
        />
      );
    });

    return (
      <AbsoluteFill style={{ mixBlendMode: 'screen', pointerEvents: 'none' }}>
        <div style={{ position: 'relative', width: '100%', height: '100%' }}>
          {drops}
          {flakes}
        </div>
      </AbsoluteFill>
    );
  }

  if (type === 'light-leaks') {
    // Anamorphic warm amber and magenta light sweeps
    const phase = frame * 0.035;
    const xPos1 = 40 + Math.sin(phase) * 35;
    const yPos1 = 30 + Math.cos(phase * 0.8) * 25;
    const xPos2 = 60 + Math.cos(phase * 1.2) * 30;
    const yPos2 = 70 + Math.sin(phase * 0.7) * 20;

    return (
      <AbsoluteFill style={{ mixBlendMode: 'screen', pointerEvents: 'none', opacity: 0.55 }}>
        <div
          style={{
            position: 'absolute',
            width: '100%',
            height: '100%',
            background: `
              radial-gradient(circle at ${xPos1}% ${yPos1}%, rgba(245, 158, 11, 0.45) 0%, rgba(239, 68, 68, 0.15) 45%, transparent 70%),
              radial-gradient(circle at ${xPos2}% ${yPos2}%, rgba(168, 85, 247, 0.35) 0%, rgba(59, 130, 246, 0.1) 45%, transparent 65%)
            `,
          }}
        />
      </AbsoluteFill>
    );
  }

  return null;
};
