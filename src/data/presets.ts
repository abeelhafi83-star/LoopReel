import { CaptionWord, RenderJob } from '../types/renderManifest';

function makeWords(script: string, totalDurationSec: number): CaptionWord[] {
  const tokens = script.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const startOffset = 0.15;
  const available = Math.max(1, totalDurationSec - 0.35);
  const weights = tokens.map((w) => {
    const cleanLen = Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length);
    const pause = /[.!?…—]$/.test(w) ? 3.2 : /[,;:]$/.test(w) ? 1.6 : 0;
    return cleanLen + pause;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = startOffset;
  return tokens.map((w, idx) => {
    const slice = (weights[idx] / totalWeight) * available;
    const startSec = parseFloat(cursor.toFixed(2));
    const endSec = parseFloat(Math.max(startSec + 0.08, cursor + slice * 0.92).toFixed(2));
    cursor += slice;
    return {
      word: w.toUpperCase(),
      startSec,
      endSec,
    };
  });
}

const LIGHTBULB_SCRIPT =
  'In the year 2099, the entire city ran on artificial light—except for one stubborn old streetlamp on Fifth Avenue. Every night, engineers tried to replace it. Every night, it flickered back on by itself. Until one rainy Tuesday, a young electrician climbed the ladder and looked inside the glass. There was no bulb. Just a single tiny firefly, refusing to go dark. And as the city blacked out beneath her… that one little corner stayed bright.';

const DEEP_SEA_SCRIPT =
  'Three miles beneath the Pacific Ocean, sunlight has not touched the floor in four billion years. Yet the abyss is never truly dark. Over seventy-six percent of deep-sea creatures manufacture their own neon glow from pure chemistry. Some use it as a glowing lure to hunt. Others flash blinding blue fireworks to escape predators. Down where humanity has barely visited, nature built the brightest light show on Earth.';

export const PRESET_JOBS: RenderJob[] = [
  {
    jobId: 'last-lightbulb-2099',
    title: 'The Last Lightbulb in the City',
    description: LIGHTBULB_SCRIPT,
    hashtags: ['#storytime', '#cyberpunk', '#3danimation', '#shorts', '#cinematic'],
    width: 1080,
    height: 1920,
    fps: 30,
    scenes: [
      {
        id: 'sc-light-1',
        durationSec: 5.5,
        transition: 'cut',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-in',
        overlay: 'rain',
        promptNotes:
          '3D animated Pixar-style cinematic wide shot of a towering futuristic neon cyberpunk city at night, rain falling softly, but one single warm golden vintage streetlamp glowing stubbornly on a quiet cobblestone corner, moody cinematic lighting, 9:16 vertical',
      },
      {
        id: 'sc-light-2',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'pan-right',
        overlay: 'rain',
        promptNotes:
          '3D animated Pixar-style, two confused futuristic engineers in glowing visors standing beneath an old golden streetlamp holding holographic clipboards, looking up in frustration as the lamp flickers brightly, volumetric fog, 9:16 vertical',
      },
      {
        id: 'sc-light-3',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-in',
        overlay: 'rain',
        promptNotes:
          '3D animated Pixar-style, close-up over-the-shoulder shot of a determined young female electrician in a yellow raincoat climbing a tall wet metal ladder toward a glowing vintage streetlamp in the pouring rain, warm rim lighting, 9:16 vertical',
      },
      {
        id: 'sc-light-4',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-in',
        overlay: 'dust',
        promptNotes:
          '3D animated Pixar-style, extreme macro close-up looking through raindrops on antique glass into a hollow streetlamp housing, revealing no bulb or wires—only a single tiny luminous golden firefly hovering peacefully inside, magical shallow depth of field, 9:16 vertical',
      },
      {
        id: 'sc-light-5',
        durationSec: 6.0,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-out',
        overlay: 'light-leaks',
        promptNotes:
          '3D animated Pixar-style, sweeping aerial shot looking down over a massive futuristic city as every neon skyscraper suddenly plunges into total blackout darkness, leaving only one warm glowing golden pool of light on the rainy street corner below, cinematic contrast, 9:16 vertical',
      },
    ],
    audio: {
      voiceoverUrl: '',
      backgroundMusicUrl: '/assets/music/cinematic-ambient.mp3',
      musicVolume: 0.12,
    },
    captions: {
      enabled: true,
      style: 'purple-pill-karaoke',
      position: 'bottom',
      fontSize: 64,
      highlightColor: '#9333EA',
      words: makeWords(LIGHTBULB_SCRIPT, 28.0),
    },
  },
  {
    jobId: 'deep-sea-bioluminescence',
    title: 'The Hidden Neon World Beneath the Pacific',
    description: DEEP_SEA_SCRIPT,
    hashtags: ['#ocean', '#science', '#bioluminescence', '#shorts', '#nature'],
    width: 1080,
    height: 1920,
    fps: 30,
    scenes: [
      {
        id: 'sc-sea-1',
        durationSec: 5.5,
        transition: 'cut',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-in',
        overlay: 'dust',
        promptNotes:
          'Hyper-realistic 8K underwater cinema wide shot descending into the pitch-black Mariana Trench, faint bioluminescent blue particles floating like stars in the abyss, dramatic volumetric light, 9:16 vertical',
      },
      {
        id: 'sc-sea-2',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'pan-left',
        overlay: 'dust',
        promptNotes:
          'Hyper-realistic 8K macro underwater photography of a translucent deep-sea jellyfish pulsing with electric cyan and magenta bioluminescence against velvety midnight black ocean water, 9:16 vertical',
      },
      {
        id: 'sc-sea-3',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-in',
        overlay: 'film-grain',
        promptNotes:
          'Dramatic cinematic underwater close-up of a deep-sea anglerfish with an ethereal glowing golden-blue lantern dangling in front of crystalline teeth, atmospheric marine snow, 9:16 vertical',
      },
      {
        id: 'sc-sea-4',
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        mediaUrl: '',
        cameraMotion: 'slow-zoom-out',
        overlay: 'light-leaks',
        promptNotes:
          'Breathtaking wide underwater shot of a glowing cloud of bioluminescent blue plankton swirling around a deep-sea explorer submersible with golden headlights illuminating the abyss, 9:16 vertical',
      },
    ],
    audio: {
      voiceoverUrl: '',
      backgroundMusicUrl: '/assets/music/minimal-tech-pulse.mp3',
      musicVolume: 0.12,
    },
    captions: {
      enabled: true,
      style: 'purple-pill-karaoke',
      position: 'bottom',
      fontSize: 64,
      highlightColor: '#9333EA',
      words: makeWords(DEEP_SEA_SCRIPT, 22.0),
    },
  },
];
