import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  interpolate,
  Series,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { CaptionLayer } from './CaptionLayer';
import { SceneItem } from './SceneItem';
import { RenderJob } from './types';

export interface FacelessVideoProps {
  job: RenderJob;
  showSafeZoneGuides?: boolean;
}

export const FacelessVideo: React.FC<FacelessVideoProps> = ({
  job,
  showSafeZoneGuides = false,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const { audio, captions, scenes } = job;
  const musicVolume = audio.musicVolume ?? 0.12;

  // Calculate total frames and scene start frames
  const sceneDurations = useMemo(() => {
    return scenes.map((s) => Math.max(1, Math.round(s.durationSec * fps)));
  }, [scenes, fps]);

  const totalFrames = durationInFrames || sceneDurations.reduce((a, b) => a + b, 0);

  // Transition points for SFX whooshes
  const transitionPoints = useMemo(() => {
    const points: number[] = [];
    let acc = 0;
    for (let i = 0; i < sceneDurations.length - 1; i++) {
      acc += sceneDurations[i];
      points.push(acc);
    }
    return points;
  }, [sceneDurations]);

  // Dynamic ducked music volume with 1.5s fade out at the end
  const fadeStartFrame = Math.max(0, totalFrames - Math.round(1.5 * fps));

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#090d16',
        width: 1080,
        height: 1920,
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      {/* 1. Scenes Sequence */}
      <Series>
        {scenes.map((scene, index) => {
          const durationFrames = sceneDurations[index];
          return (
            <Series.Sequence
              key={scene.id || index}
              durationInFrames={durationFrames}
            >
              <SceneItem
                scene={scene}
                isFirst={index === 0}
                isLast={index === scenes.length - 1}
              />
            </Series.Sequence>
          );
        })}
      </Series>

      {/* 2. Kinetic Captions Layer */}
      {captions && captions.words && captions.words.length > 0 && (
        <CaptionLayer
          words={captions.words}
          style={captions.style || 'bold-pop'}
          showSafeZoneGuides={showSafeZoneGuides}
        />
      )}

      {/* 3. Audio Tracks */}
      {/* Voiceover Track (Full volume 1.0) */}
      {audio.voiceoverUrl && (
        <Audio
          src={audio.voiceoverUrl}
          volume={1.0}
        />
      )}

      {/* Background Music Track (Ducked automatically to musicVolume, fade out last 1.5s) */}
      {audio.backgroundMusicUrl && (
        <Audio
          src={audio.backgroundMusicUrl}
          loop
          volume={(f) => {
            if (f >= fadeStartFrame) {
              return interpolate(f, [fadeStartFrame, totalFrames], [musicVolume, 0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              });
            }
            return musicVolume;
          }}
        />
      )}

      {/* Optional Transition Whoosh SFX */}
      {audio.sfxEnabled &&
        audio.sfxWhooshUrl &&
        transitionPoints.map((pointFrame, idx) => (
          <Audio
            key={`sfx-${idx}`}
            src={audio.sfxWhooshUrl!}
            startFrom={0}
            volume={0.65}
          />
        ))}
    </AbsoluteFill>
  );
};

export default FacelessVideo;
