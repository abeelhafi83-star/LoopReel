import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  OffthreadVideo,
  useCurrentFrame,
  useVideoConfig,
  Video,
} from 'remotion';
import { AtmosphericOverlay } from './AtmosphericOverlay';
import { RenderScene } from './types';

interface SceneItemProps {
  scene: RenderScene;
  isFirst?: boolean;
  isLast?: boolean;
}

export const SceneItem: React.FC<SceneItemProps> = ({
  scene,
  isFirst = false,
  isLast = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sceneDurationFrames = Math.max(1, Math.round(scene.durationSec * fps));

  // Compute camera motion transform
  let transform = 'scale(1.0)';
  let transformOrigin = 'center center';

  switch (scene.cameraMotion) {
    case 'slow-zoom-in': {
      const scale = interpolate(frame, [0, sceneDurationFrames], [1.0, 1.16], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      transform = `scale(${scale})`;
      break;
    }
    case 'slow-zoom-out': {
      const scale = interpolate(frame, [0, sceneDurationFrames], [1.16, 1.0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      transform = `scale(${scale})`;
      break;
    }
    case 'pan-left': {
      const x = interpolate(frame, [0, sceneDurationFrames], [3, -5], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      transform = `scale(1.12) translateX(${x}%)`;
      break;
    }
    case 'pan-right': {
      const x = interpolate(frame, [0, sceneDurationFrames], [-5, 3], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      transform = `scale(1.12) translateX(${x}%)`;
      break;
    }
    case 'handheld': {
      const x = Math.sin(frame * 0.13) * 10 + Math.sin(frame * 0.06) * 5;
      const y = Math.cos(frame * 0.11) * 8 + Math.cos(frame * 0.05) * 4;
      const r = Math.sin(frame * 0.07) * 0.55;
      transform = `scale(1.07) translate(${x}px, ${y}px) rotate(${r}deg)`;
      break;
    }
    case 'none':
    default: {
      transform = 'scale(1.0)';
      break;
    }
  }

  // Handle transition effects
  let opacity = 1.0;
  let transitionTransform = '';
  const transitionFrames = 8;

  if (scene.transition === 'crossfade') {
    if (!isFirst && frame < transitionFrames) {
      opacity = interpolate(frame, [0, transitionFrames], [0, 1], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
    } else if (!isLast && frame > sceneDurationFrames - transitionFrames) {
      opacity = interpolate(
        frame,
        [sceneDurationFrames - transitionFrames, sceneDurationFrames],
        [1, 0],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
    }
  } else if (scene.transition === 'whip-pan') {
    if (!isFirst && frame < transitionFrames) {
      const whipIn = interpolate(frame, [0, transitionFrames], [50, 0], {
        extrapolateLeft: 'clamp',
        extrapolateRight: 'clamp',
      });
      transitionTransform = `translateX(${whipIn}px)`;
    } else if (!isLast && frame > sceneDurationFrames - transitionFrames) {
      const whipOut = interpolate(
        frame,
        [sceneDurationFrames - transitionFrames, sceneDurationFrames],
        [0, -50],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
      );
      transitionTransform = `translateX(${whipOut}px)`;
    }
  }

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090d16',
        overflow: 'hidden',
        opacity,
      }}
    >
      <div
        style={{
          width: '100%',
          height: '100%',
          transform: `${transform} ${transitionTransform}`,
          transformOrigin,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {scene.mediaType === 'video' ? (
          <Video
            src={scene.mediaUrl}
            muted
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        ) : (
          <Img
            src={scene.mediaUrl}
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}
      </div>

      {/* Atmospheric overlay on top of media */}
      <AtmosphericOverlay type={scene.overlay} />

      {/* Subtle vignette for cinematic look */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          boxShadow: 'inset 0 0 160px rgba(0, 0, 0, 0.65)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
