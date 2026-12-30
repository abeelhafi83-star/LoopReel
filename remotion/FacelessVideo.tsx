import React, { useEffect, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  Sequence,
  Series,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { RenderJob } from '../src/types/renderManifest';
import { SceneItem } from './SceneItem';
import { CaptionLayer } from './CaptionLayer';
import {
  END_CARD_DURATION_SEC,
  END_CARD_LINE_1,
  END_CARD_LINE_2,
  shouldAppendEndCard,
} from '../lib/videoLayout';

export interface FacelessVideoProps {
  job: RenderJob;
}

const FrameZeroHookCard: React.FC<{ title: string; durationInFrames: number }> = ({
  title,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const fadeOutStart = Math.max(1, durationInFrames - 5);
  const opacity = interpolate(frame, [fadeOutStart, durationInFrames], [1, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const scale = interpolate(frame, [0, durationInFrames], [1.0, 1.03], {
    extrapolateRight: 'clamp',
  });

  const cleanTitle = (title || 'Untold Story').trim();

  return (
    <AbsoluteFill
      style={{
        opacity,
        background:
          'radial-gradient(circle at center, rgba(2,6,23,0.72) 0%, rgba(2,6,23,0.45) 70%, rgba(2,6,23,0.78) 100%)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '0 84px',
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          transform: `scale(${scale})`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '24px',
          backgroundColor: 'rgba(2, 6, 23, 0.65)',
          border: '2px solid rgba(250, 204, 21, 0.55)',
          borderRadius: '32px',
          padding: '44px 52px',
          boxShadow: '0 24px 64px rgba(0,0,0,0.85)',
        }}
      >
        <div
          style={{
            width: '120px',
            height: '6px',
            borderRadius: '9999px',
            backgroundColor: '#FACC15',
          }}
        />
        <div
          className="font-caption-impact uppercase tracking-wide"
          style={{
            fontSize: cleanTitle.length > 34 ? '72px' : '86px',
            lineHeight: 1.08,
            color: '#FFFFFF',
            textShadow:
              '0 8px 0 #000, -4px -4px 0 #000, 4px -4px 0 #000, -4px 4px 0 #000, 4px 4px 0 #000, 0 14px 30px rgba(0,0,0,0.95)',
          }}
        >
          {cleanTitle}
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const FacelessVideo: React.FC<FacelessVideoProps> = ({ job }) => {
  const { fps, durationInFrames } = useVideoConfig();
  const { scenes, audio, captions } = job;
  const [voError, setVoError] = useState(false);
  const [bgmError, setBgmError] = useState(false);

  useEffect(() => {
    setVoError(false);
  }, [audio?.voiceoverUrl]);

  useEffect(() => {
    setBgmError(false);
  }, [audio?.backgroundMusicUrl]);

  // Compute exact frame offsets for transition SFX cues
  const transitionFrames: number[] = [];
  let runningFrame = 0;
  scenes.forEach((scene, idx) => {
    const durFrames = Math.max(1, Math.round((Number(scene.durationSec) || 3) * fps));
    if (idx > 0 && scene.transition === 'whip-pan') {
      transitionFrames.push(runningFrame);
    }
    runningFrame += durFrames;
  });

  const captionsAllowed = captions?.enabled !== false && captions?.captionsEnabled !== false;
  const hasVoiceover = Boolean(
    audio?.voiceoverEnabled !== false &&
      audio?.voiceoverUrl &&
      (audio.voiceoverUrl.startsWith('/api/renders/') ||
        audio.voiceoverUrl.startsWith('data:audio/') ||
        audio.voiceoverUrl.startsWith('https://'))
  );

  const hasBgm = Boolean(audio?.backgroundMusicUrl && audio.backgroundMusicUrl.trim());
  const bgmVolumeBase = Math.max(0.05, Math.min(0.4, audio?.musicVolume ?? 0.12));
  const fadeOutFrames = Math.min(Math.round(fps * 1.5), Math.max(1, durationInFrames - 1));
  const hookDurationFrames = Math.min(durationInFrames, Math.max(1, Math.round(fps * 1.0)));
  const sceneDurationFrames = scenes.reduce(
    (sum, scene) => sum + Math.max(1, Math.round((Number(scene.durationSec) || 3) * fps)),
    0
  );
  const endCardFrames = Math.round(END_CARD_DURATION_SEC * fps);
  const showEndCard =
    shouldAppendEndCard(job.branding) &&
    durationInFrames >= sceneDurationFrames + endCardFrames;

  return (
    <AbsoluteFill style={{ backgroundColor: '#020617' }}>
      {/* Visual Scene Sequence */}
      <Series>
        {scenes.map((scene, idx) => {
          const durFrames = Math.max(1, Math.round((Number(scene.durationSec) || 3) * fps));
          return (
            <Series.Sequence key={scene.id || idx} durationInFrames={durFrames}>
              <SceneItem scene={scene} sceneIndex={idx} durationInFrames={durFrames} />
            </Series.Sequence>
          );
        })}
      </Series>

      {/* Frame-0 Hook Title Card (skipped when captions disabled in Silent Skit Mode) */}
      {captionsAllowed && job.title && (
        <Sequence from={0} durationInFrames={hookDurationFrames}>
          <FrameZeroHookCard title={job.title} durationInFrames={hookDurationFrames} />
        </Sequence>
      )}

      {/* Kinetic Whole-Phrase Captions (begins cleanly at 1.0s; skipped when disabled) */}
      {captionsAllowed && <CaptionLayer captions={captions} />}

      {showEndCard && (
        <Sequence from={sceneDurationFrames} durationInFrames={endCardFrames}>
          <AbsoluteFill
            style={{
              backgroundColor: '#020617',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '0 70px',
            }}
          >
            <div
              style={{
                width: '940px',
                height: '620px',
                border: '2px solid rgba(255,255,255,0.18)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                gap: '42px',
              }}
            >
              <div style={{ width: '200px', height: '8px', backgroundColor: '#FACC15' }} />
              <div style={{ fontSize: '64px', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.15 }}>
                {END_CARD_LINE_1}
              </div>
              <div style={{ fontSize: '54px', fontWeight: 800, color: '#FACC15', lineHeight: 1.15 }}>
                {END_CARD_LINE_2}
              </div>
            </div>
          </AbsoluteFill>
        </Sequence>
      )}

      {/* Real Generated Voiceover Track */}
      {hasVoiceover && !voError && (
        <Audio
          src={audio.voiceoverUrl}
          volume={1.0}
          onError={() => setVoError(true)}
        />
      )}

      {/* Ducked Background Music with Smooth 1.5s Fade-Out */}
      {hasBgm && !bgmError && (
        <Audio
          src={audio.backgroundMusicUrl}
          loop
          onError={() => setBgmError(true)}
          volume={(f) =>
            interpolate(
              f,
              [Math.max(0, durationInFrames - fadeOutFrames), durationInFrames],
              [bgmVolumeBase, 0],
              { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
            )
          }
        />
      )}

      {/* Scene Transition Whoosh SFX — properly sequenced at exact cut frames */}
      {audio?.sfxWhooshUrl &&
        transitionFrames.map((pointFrame, i) => {
          const sfxDuration = Math.min(
            Math.round(fps * 0.9),
            Math.max(1, durationInFrames - pointFrame)
          );
          return (
            <Sequence
              key={`whoosh-${i}-${pointFrame}`}
              from={pointFrame}
              durationInFrames={sfxDuration}
            >
              <Audio src={audio.sfxWhooshUrl} volume={0.35} onError={() => {}} />
            </Sequence>
          );
        })}
    </AbsoluteFill>
  );
};
