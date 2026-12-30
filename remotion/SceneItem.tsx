import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Img,
  Video,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { RenderScene } from '../src/types/renderManifest';
import { stripInternalPromptLeak } from '../src/data/templatePacks';

interface SceneItemProps {
  scene: RenderScene;
  sceneIndex: number;
  durationInFrames: number;
}

export const SceneItem: React.FC<SceneItemProps> = ({
  scene,
  sceneIndex,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const progress = Math.min(1, Math.max(0, frame / Math.max(1, durationInFrames)));
  const [mediaError, setMediaError] = useState(false);

  useEffect(() => {
    setMediaError(false);
  }, [scene.mediaUrl]);

  // Camera motion transforms
  let scale = 1.0;
  let translateX = 0;
  let translateY = 0;

  switch (scene.cameraMotion) {
    case 'slow-zoom-in':
      scale = interpolate(progress, [0, 1], [1.0, 1.16]);
      break;
    case 'slow-zoom-out':
      scale = interpolate(progress, [0, 1], [1.16, 1.0]);
      break;
    case 'pan-left':
      scale = 1.14;
      translateX = interpolate(progress, [0, 1], [45, -45]);
      break;
    case 'pan-right':
      scale = 1.14;
      translateX = interpolate(progress, [0, 1], [-45, 45]);
      break;
    case 'handheld':
      scale = 1.08;
      translateX = Math.sin(frame / (fps * 0.45)) * 12;
      translateY = Math.cos(frame / (fps * 0.55)) * 9;
      break;
    case 'none':
    default:
      scale = 1.0;
      break;
  }

  // Smooth transition-in opacity / whip-pan entrance
  const transitionFrames = Math.min(12, Math.floor(durationInFrames / 3));
  let entryOpacity = 1;
  let entrySlideX = 0;

  if (sceneIndex > 0 && scene.transition === 'crossfade') {
    entryOpacity = interpolate(frame, [0, transitionFrames], [0.15, 1], {
      extrapolateRight: 'clamp',
    });
  } else if (sceneIndex > 0 && scene.transition === 'whip-pan') {
    entrySlideX = interpolate(frame, [0, transitionFrames], [180, 0], {
      extrapolateRight: 'clamp',
    });
    entryOpacity = interpolate(frame, [0, Math.max(4, transitionFrames / 2)], [0.3, 1], {
      extrapolateRight: 'clamp',
    });
  }

  const hasMedia = Boolean(scene.mediaUrl && scene.mediaUrl.trim().length > 0);
  const isPlayableVideo =
    hasMedia &&
    scene.mediaType === 'video' &&
    (scene.mediaUrl.endsWith('.mp4') ||
      scene.mediaUrl.startsWith('data:video/') ||
      scene.mediaUrl.includes('/api/renders/clip_'));
  const placeholderNarration =
    stripInternalPromptLeak(scene.promptNotes) || 'Scene visual pending';

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#0B0D14',
        opacity: entryOpacity,
        overflow: 'hidden',
      }}
    >
      {/* Visual Layer */}
      <AbsoluteFill
        style={{
          transform: `translate3d(${translateX + entrySlideX}px, ${translateY}px, 0) scale(${scale})`,
          transformOrigin: 'center center',
        }}
      >
        {!hasMedia || mediaError ? (
          <AbsoluteFill
            style={{
              background:
                'linear-gradient(160deg, #0B0D14 0%, #151824 55%, #0D0F18 100%)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '96px 72px',
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: '0.16em',
                textTransform: 'uppercase',
                color: '#A78BFA',
                marginBottom: 24,
              }}
            >
              SCENE {sceneIndex + 1}
            </div>
            <div
              style={{
                fontSize: 42,
                fontWeight: 700,
                lineHeight: 1.35,
                color: '#F5F5F7',
                maxWidth: 880,
              }}
            >
              {placeholderNarration}
            </div>
          </AbsoluteFill>
        ) : isPlayableVideo ? (
          <Video
            src={scene.mediaUrl}
            muted
            loop
            onError={() => setMediaError(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <Img
            src={scene.mediaUrl}
            maxRetries={1}
            onError={() => setMediaError(true)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        )}
      </AbsoluteFill>

      {/* Atmospheric Overlays */}
      {(scene.overlay === 'rain' || scene.overlay === 'rain-snow') && (
        <AbsoluteFill
          style={{
            backgroundImage:
              'repeating-linear-gradient(108deg, rgba(186,230,253,0.12) 0px, rgba(186,230,253,0.12) 2px, transparent 2px, transparent 28px)',
            backgroundPosition: `${(frame * 6) % 120}px ${(frame * 26) % 240}px`,
            opacity: 0.45,
            pointerEvents: 'none',
          }}
        />
      )}

      {scene.overlay === 'dust' && (
        <AbsoluteFill
          style={{
            backgroundImage:
              'radial-gradient(circle at 20% 30%, rgba(251,191,36,0.22) 0, transparent 14%), radial-gradient(circle at 75% 65%, rgba(253,224,71,0.18) 0, transparent 18%), radial-gradient(circle at 50% 80%, rgba(255,255,255,0.1) 0, transparent 12%)',
            transform: `translateY(${Math.sin(frame / 25) * 18}px)`,
            opacity: 0.55,
            pointerEvents: 'none',
          }}
        />
      )}

      {scene.overlay === 'light-leaks' && (
        <AbsoluteFill
          style={{
            background:
              'linear-gradient(125deg, rgba(251,146,60,0.28) 0%, transparent 45%, rgba(250,204,21,0.18) 100%)',
            opacity: 0.4 + Math.sin(frame / 18) * 0.2,
            mixBlendMode: 'screen',
            pointerEvents: 'none',
          }}
        />
      )}

      {scene.overlay === 'film-grain' && (
        <AbsoluteFill
          style={{
            backgroundImage:
              'radial-gradient(rgba(255,255,255,0.08) 1px, transparent 0)',
            backgroundSize: '6px 6px',
            backgroundPosition: `${(frame * 13) % 12}px ${(frame * 7) % 12}px`,
            opacity: 0.35,
            pointerEvents: 'none',
          }}
        />
      )}

      {/* Subtle Cinematic Bottom & Top Vignette for Caption Readability */}
      <AbsoluteFill
        style={{
          background:
            'linear-gradient(180deg, rgba(2,6,23,0.35) 0%, transparent 22%, transparent 62%, rgba(2,6,23,0.72) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};
