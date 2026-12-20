import React from 'react';
import { Composition } from 'remotion';
import { FacelessVideo } from './FacelessVideo';
import { RenderJob } from './types';

// Default sample job for preview/testing
export const sampleRenderJob: RenderJob = {
  jobId: 'viral-job-001',
  title: 'The AI Paradox That Changes Everything',
  fps: 30,
  width: 1080,
  height: 1920,
  audio: {
    voiceoverUrl: 'https://cdn.freesound.org/previews/386/386650_5121236-lq.mp3',
    backgroundMusicUrl: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
    musicVolume: 0.12,
    sfxWhooshUrl: 'https://cdn.freesound.org/previews/608/608645_11861866-lq.mp3',
    sfxEnabled: true,
  },
  captions: {
    style: 'bold-pop',
    words: [
      { word: 'EVERYONE', startSec: 0.1, endSec: 0.6 },
      { word: 'THINKS', startSec: 0.65, endSec: 1.1 },
      { word: 'AI', startSec: 1.15, endSec: 1.5 },
      { word: 'WILL', startSec: 1.55, endSec: 1.9 },
      { word: 'TAKE', startSec: 1.95, endSec: 2.3 },
      { word: 'YOUR', startSec: 2.35, endSec: 2.7 },
      { word: 'JOB.', startSec: 2.75, endSec: 3.3 },
      { word: 'BUT', startSec: 3.4, endSec: 3.7 },
      { word: 'THE', startSec: 3.75, endSec: 4.0 },
      { word: 'TRUTH', startSec: 4.05, endSec: 4.6 },
      { word: 'IS', startSec: 4.65, endSec: 4.9 },
      { word: 'FAR', startSec: 4.95, endSec: 5.4 },
      { word: 'MORE', startSec: 5.45, endSec: 5.9 },
      { word: 'TERRIFYING.', startSec: 5.95, endSec: 6.8 },
      { word: 'WATCH', startSec: 7.0, endSec: 7.5 },
      { word: 'WHAT', startSec: 7.55, endSec: 7.9 },
      { word: 'HAPPENS', startSec: 7.95, endSec: 8.5 },
      { word: 'NEXT.', startSec: 8.55, endSec: 9.3 },
    ],
  },
  scenes: [
    {
      id: 'scene-1',
      durationSec: 3.3,
      transition: 'cut',
      mediaType: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1080&q=80',
      cameraMotion: 'slow-zoom-in',
      overlay: 'dust',
      promptNotes: 'Dark futuristic glowing neural network corridor',
    },
    {
      id: 'scene-2',
      durationSec: 3.5,
      transition: 'crossfade',
      mediaType: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1620712943543-bcc4688e7485?auto=format&fit=crop&w=1080&q=80',
      cameraMotion: 'handheld',
      overlay: 'film-grain',
      promptNotes: 'Cybernetic human silhouette looking at holographic data streams',
    },
    {
      id: 'scene-3',
      durationSec: 3.2,
      transition: 'whip-pan',
      mediaType: 'image',
      mediaUrl: 'https://images.unsplash.com/photo-1634017839464-5c339ebe3cb4?auto=format&fit=crop&w=1080&q=80',
      cameraMotion: 'pan-left',
      overlay: 'light-leaks',
      promptNotes: 'Vibrant neon abstract hyper-dimensional geometry',
    },
  ],
};

export const RemotionRoot: React.FC = () => {
  const totalDurationSec = sampleRenderJob.scenes.reduce((acc, s) => acc + s.durationSec, 0);
  const totalFrames = Math.round(totalDurationSec * sampleRenderJob.fps);

  return (
    <Composition
      id="FacelessVideo"
      component={FacelessVideo}
      durationInFrames={totalFrames}
      fps={sampleRenderJob.fps}
      width={sampleRenderJob.width}
      height={sampleRenderJob.height}
      defaultProps={{
        job: sampleRenderJob,
        showSafeZoneGuides: false,
      }}
    />
  );
};
