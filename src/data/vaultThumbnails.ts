/**
 * Client-only static Vite-bundled thumbnail registry for Viral Story Vault cards
 * and the Live Reel Preview strip ($0 runtime API cost — NEVER imported by server.ts).
 */
import vaultMayorStubbsImg from '../assets/images/vault_mayor_stubbs_1798584168527.jpg';
import { BRILLIANT_SYMPHONY_PATH } from '../../lib/brilliantSymphony';
import vaultWojtekBearImg from '../assets/images/vault_wojtek_bear_1798584169337.jpg';
import vaultSergeantStubbyImg from '../assets/images/vault_sergeant_stubby_1798584169312.jpg';
import vaultCherAmiImg from '../assets/images/vault_cher_ami_1798584169847.jpg';
import vaultTogoSledDogImg from '../assets/images/vault_togo_sled_dog_1798584171810.jpg';
import vaultHachikoImg from '../assets/images/vault_hachiko_1798584171036.jpg';

import lynxSunsetImg from '../assets/images/preview_scenes/pixar_scene_4_lynx_sunset.jpg';
import lynxKittenMeetImg from '../assets/images/preview_scenes/pixar_scene_2_lynx_meets_kitten.jpg';
import lynxScene1Img from '../assets/images/preview_scenes/pixar_scene_1_kitten_snow.jpg';
import lynxScene3Img from '../assets/images/preview_scenes/pixar_scene_3_lynx_bond.jpg';
import lampoDogImg from '../assets/images/preview_scenes/lampo_train_dog_poster.jpg';

import type { CaptionWord, RenderJob } from '../types/renderManifest';

import transformCatImg from '../assets/images/transform_cat_1798179783384.jpg';
import transformDogImg from '../assets/images/transform_dog_1798179804822.jpg';
import transformPandaImg from '../assets/images/transform_panda_1798179784309.jpg';
import prankChefPuppyImg from '../assets/images/prank_chef_puppy_1798474250719.jpg';
import prankPaparazziImg from '../assets/images/prank_paparazzi_walk_1798474252064.jpg';
import photoDjCatImg from '../assets/images/photo_dj_cat_1798475590550.jpg';
import trendingDragonImg from '../assets/images/trending_ancient_dragon_1798475592921.jpg';
import trendingDetectiveImg from '../assets/images/trending_midnight_detective_1798475593819.jpg';
import pixarCloudAstronautImg from '../assets/images/pixar_cloud_astronaut_1798478087375.jpg';
import pixarDeepSubmarineImg from '../assets/images/pixar_deep_submarine_1798478089624.jpg';
import cinemaDawnRunnerImg from '../assets/images/cinema_dawn_runner_1798478421934.jpg';
import storyRedditMidnightImg from '../assets/images/story_reddit_midnight_1798478419444.jpg';
import historyVictorianAlleyImg from '../assets/images/history_victorian_alley_1798478092325.jpg';
import suspenseDeepImg from '../assets/images/preview_scenes/suspense_scene_deep.jpg';
import sceneSafeHomeImg from '../assets/images/safe_home_lesson_1797826678162.jpg';
import sceneToddlerHomeImg from '../assets/images/toddler_couch_safety_1797826594442.jpg';
import janitorCoverImg from '../assets/images/style_storybook_nature_1798179782838.jpg';
import promptStrangerGroceriesImg from '../assets/images/prompt_stranger_groceries_1798585503650.jpg';
import promptBabyMonitorImg from '../assets/images/prompt_baby_monitor_1798585504006.jpg';
import promptLighthouse1893Img from '../assets/images/prompt_lighthouse_1893_1798585504649.jpg';
import animeSakuraTrainImg from '../assets/images/anime_sakura_train_1798478420837.jpg';

import {
  stylePixarThumb,
  styleSuspenseThumb,
  stylePetThumb,
  styleCinemaThumb,
  styleAnimeThumb,
  styleDarkFantasyThumb,
  styleStorybookThumb,
  styleMythologyThumb,
  styleBlocksThumb,
  stylePixelThumb,
} from './styleThumbnails';

/** Dedicated Featured cover image for "The Janitor Who Never Threw Away a Lost Glove" */
export const JANITOR_GLOVE_COVER_URL =
  'https://pub-8e3dcfb57500416a92e95b2679dd96c8.r2.dev/renders/lr_my4k3ivz_my4kb5w5_cover.jpg';

/** Neutral local fallback cover used when a story does not match a specific hero/pet preset */
export function getVaultFallbackCover(
  artStyleId?: string | null,
  category?: 'animal-hero' | 'silent-skit' | 'apex-cinema' | string
): string {
  if (artStyleId && STYLE_ID_TO_THUMB[artStyleId]) {
    return STYLE_ID_TO_THUMB[artStyleId];
  }
  if (category === 'apex-cinema') return styleCinemaThumb;
  if (category === 'silent-skit') return stylePetThumb;
  return styleStorybookThumb;
}

/** Static pre-generated 16:9 / high-res local covers keyed by Viral Story Vault & Step 1 preset ID */
export const VAULT_PRESET_THUMBNAILS: Record<string, string> = {
  // Tab A: 8 True Animal Heroes (3D Pixar)
  'hero-mayor-stubbs': vaultMayorStubbsImg,
  'mayor-stubbs-cat': vaultMayorStubbsImg,
  'hero-wojtek-bear': vaultWojtekBearImg,
  'hero-sergeant-stubby': vaultSergeantStubbyImg,
  'hero-cher-ami': vaultCherAmiImg,
  'hero-togo-sled-dog': vaultTogoSledDogImg,
  'hero-balto': vaultTogoSledDogImg,
  'hero-hachiko': vaultHachikoImg,
  'hero-laika': pixarCloudAstronautImg,
  'hero-unsinkable-sam': transformCatImg,
  'hero-barry-rescue-dog': lampoDogImg,
  'stray-animal-hero': lynxKittenMeetImg,

  // Tab B: 6 Silent Pet Skits
  'kitten-spaghetti-fail': stylePetThumb,
  'flour-bakery-disaster': prankChefPuppyImg,
  'dog-barista-foam-fail': transformDogImg,
  'cat-dj-turntable-fail': photoDjCatImg,
  'panda-sushi-chef': transformPandaImg,
  'golden-retriever-hair-salon': prankPaparazziImg,

  // Tab C: 4 Apex Cinema Impossible Survival Trailers
  'apex-sub-zero': styleCinemaThumb,
  'apex-mariana-storm': pixarDeepSubmarineImg,
  'apex-trapped-below-ice': cinemaDawnRunnerImg,
  'apex-atacama-72-hours': styleDarkFantasyThumb,

  // Step 1 Quick Story Prompts & Featured Stories
  'true-animal-story': vaultHachikoImg,
  'cinema-trailer': styleCinemaThumb,
  groceries: promptStrangerGroceriesImg,
  monitor: promptBabyMonitorImg,
  lighthouse: promptLighthouse1893Img,
  'child-safety-story': sceneToddlerHomeImg,
  'featured-lynx-kitten': lynxKittenMeetImg,
  'featured-janitor-glove': JANITOR_GLOVE_COVER_URL,
  'quiet-janitor': JANITOR_GLOVE_COVER_URL,
  'the-janitor': JANITOR_GLOVE_COVER_URL,
  'the-lost-glove-janitor': JANITOR_GLOVE_COVER_URL,
  'featured-lampo-dog': lampoDogImg,
  'last-sakura-express': animeSakuraTrainImg,
  'dj-cat-club': photoDjCatImg,
  'golden-sky-dragon': trendingDragonImg,
  'midnight-detective': trendingDetectiveImg,
  'lynx-snow-rescue': lynxSunsetImg,
};

const STYLE_ID_TO_THUMB: Record<string, string> = {
  '3d-pixar': stylePixarThumb,
  'viral-pets': stylePetThumb,
  realism: styleCinemaThumb,
  anime: styleAnimeThumb,
  'dark-fantasy': styleDarkFantasyThumb,
  ghibli: styleStorybookThumb,
  'creepy-comic': styleSuspenseThumb,
  mythology: styleMythologyThumb,
  lego: styleBlocksThumb,
  'pixel-art': stylePixelThumb,
};

/**
 * Resolves a guaranteed local static thumbnail URL ($0 runtime API cost)
 * for any Viral Story Vault preset, gallery story card, generated idea, or active wizard job.
 */
export function getVaultThumbnailForPreset(
  presetId?: string | null,
  title?: string | null,
  category?: 'animal-hero' | 'silent-skit' | 'apex-cinema' | string,
  artStyleId?: string | null
): string {
  const idKey = (presetId || '').trim().toLowerCase();
  if (idKey && VAULT_PRESET_THUMBNAILS[idKey]) {
    return VAULT_PRESET_THUMBNAILS[idKey];
  }

  const text = `${idKey} ${(title || '').toLowerCase()}`;
  // Human/specific non-cat stories FIRST so they can never fall back to Mayor Stubbs or Lynx
  if (
    text.includes('janitor') ||
    text.includes('glove') ||
    text.includes('mitten') ||
    text.includes('conserje') ||
    text.includes('guante') ||
    text.includes('قفاز') ||
    text.includes('العامل الذي لم يتخل')
  ) {
    return JANITOR_GLOVE_COVER_URL;
  }
  if (text.includes('sakura') || text.includes('cherry blossom')) return animeSakuraTrainImg;
  if (text.includes('child safety') || text.includes('seguridad infantil') || text.includes('toddler')) return sceneToddlerHomeImg;
  if (text.includes('safe home') || text.includes('quiet family')) return sceneSafeHomeImg;
  if (text.includes('baby monitor') || text.includes('3:12') || text.includes('whisper')) return promptBabyMonitorImg;
  if (text.includes('lighthouse') || text.includes('1893') || text.includes('faro')) return promptLighthouse1893Img;
  if (text.includes('groceries') || text.includes('compras') || text.includes('stranger paid')) return promptStrangerGroceriesImg;
  if (text.includes('reddit') || text.includes('midnight confession')) return storyRedditMidnightImg;
  if (text.includes('victorian') || text.includes('alley')) return historyVictorianAlleyImg;
  if (text.includes('midnight lantern') || text.includes('alibi') || text.includes('detective')) return trendingDetectiveImg;
  if (text.includes('sky dragon') || text.includes('dragon')) return trendingDragonImg;
  if (text.includes('suspense') || text.includes('horror')) return suspenseDeepImg;

  // Animal hero & pet stories
  if (text.includes('stubbs') || text.includes('mayor cat')) return vaultMayorStubbsImg;
  if (text.includes('wojtek') || text.includes('soldier bear') || text.includes('bear')) return vaultWojtekBearImg;
  if (text.includes('stubby') || text.includes('terrier')) return vaultSergeantStubbyImg;
  if (text.includes('cher ami') || text.includes('pigeon') || text.includes('bird')) return vaultCherAmiImg;
  if (text.includes('togo') || text.includes('balto') || text.includes('sled') || text.includes('husky')) return vaultTogoSledDogImg;
  if (text.includes('hachiko') || text.includes('akita') || text.includes('station')) return vaultHachikoImg;
  if (text.includes('laika') || text.includes('space') || text.includes('astronaut')) return pixarCloudAstronautImg;
  if (text.includes('unsinkable sam') || text.includes('sailor cat')) return transformCatImg;
  if (text.includes('barry') || text.includes('lampo') || text.includes('rescue dog')) return lampoDogImg;
  if (text.includes('lynx') || text.includes('leningrad') || text.includes('stray')) return lynxSunsetImg;
  if (text.includes('dj') && text.includes('cat')) return photoDjCatImg;
  if (text.includes('panda') || text.includes('sushi')) return transformPandaImg;
  if (text.includes('bakery') || text.includes('flour') || text.includes('chef')) return prankChefPuppyImg;
  if (text.includes('barista') || text.includes('dog')) return transformDogImg;
  if (text.includes('salon') || text.includes('retriever')) return prankPaparazziImg;
  if (text.includes('spaghetti') || text.includes('kitten') || text.includes('cat')) return stylePetThumb;
  if (text.includes('mariana') || text.includes('submarine') || text.includes('ocean') || text.includes('storm') || text.includes('hurricane')) return pixarDeepSubmarineImg;
  if (text.includes('ice') || text.includes('sub-zero') || text.includes('arctic')) return cinemaDawnRunnerImg;
  if (text.includes('atacama') || text.includes('desert')) return styleDarkFantasyThumb;

  return getVaultFallbackCover(artStyleId, category);
}

/** Local offline fallback for the Janitor Glove cover image if R2 fails to load */
export const JANITOR_LOCAL_FALLBACK_IMG = janitorCoverImg;

/** Guaranteed static bundled Lynx & Stray Kitten cover image ($0 runtime API cost) */
export const DEFAULT_LYNX_COVER_IMG = lynxKittenMeetImg;

/** Guaranteed 4-beat static bundled Lynx & Stray Kitten scene artwork ($0 runtime API cost) */
export const LYNX_SCENE_STATIC_IMAGES: readonly string[] = [
  lynxScene1Img,
  lynxKittenMeetImg,
  lynxScene3Img,
  lynxSunsetImg,
];

export const DEFAULT_LYNX_TITLE = 'Leningrad Zoo Lynx & Stray Kitten';
export const DEFAULT_LYNX_IDEA =
  'OFFICIALLY ADOPTED THE STRAY — the Leningrad Zoo lynx who refused to let a freezing stray kitten leave her enclosure';

const DEFAULT_LYNX_SCRIPT =
  'One freezing morning at the Leningrad Zoo, a tiny shivering stray kitten slipped through the iron bars right into the lynx enclosure. Zookeepers froze in terror as Linda, a full-grown wild lynx, stepped out of her den and locked eyes with the helpless kitten. One swipe would have ended it. Instead, the kitten trotted forward purring softly — and gently nudged the giant predator’s cheek. From that winter morning on, Linda refused to let anyone separate them. The zoo officially adopted the stray — and they stayed best friends for life.';

function makeLynxCaptionWords(script: string, totalDurationSec: number): CaptionWord[] {
  const tokens = script.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const available = Math.max(1, totalDurationSec - 0.5);
  const weights = tokens.map((w) => Math.max(2, w.replace(/[^a-zA-Z0-9]/g, '').length) + (/[.!?…—]$/.test(w) ? 3 : /[,;:]$/.test(w) ? 1.5 : 0));
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  let cursor = 0.2;
  return tokens.map((w, idx) => {
    const slice = (weights[idx] / totalWeight) * available;
    const startSec = parseFloat(cursor.toFixed(2));
    const endSec = parseFloat(Math.max(startSec + 0.08, cursor + slice * 0.92).toFixed(2));
    cursor += slice;
    return { word: w.toUpperCase(), startSec, endSec };
  });
}

/** Exact duration-to-scene count contract shared across Step 1, Step 2, and Live Reel Preview */
export const DURATION_SCENE_TARGETS: Record<
  '15s' | '30s' | '60s',
  { durationSec: number; sceneCount: number }
> = {
  '15s': { durationSec: 15, sceneCount: 4 },
  '30s': { durationSec: 30, sceneCount: 6 },
  '60s': { durationSec: 60, sceneCount: 10 },
};

/** Max spoken word budget matched to natural Gemini TTS pacing (~2.4 words/sec) */
const DURATION_WORD_BUDGETS: Record<'15s' | '30s' | '60s', number> = {
  '15s': 36,
  '30s': 72,
  '60s': 156,
};

/**
 * Resizes/scales a RenderJob's scenes AND captions timeline to strictly match the selected length:
 * 15s -> 4 Scenes (<=36 words), 30s -> 6 Scenes (<=72 words), 60s -> 10 Scenes (<=156 words).
 */
export function syncJobDurationAndScenes(
  job: RenderJob,
  length: '15s' | '30s' | '60s'
): RenderJob {
  const { durationSec, sceneCount } = DURATION_SCENE_TARGETS[length];
  const maxWords = DURATION_WORD_BUDGETS[length];
  const perSceneSec = parseFloat((durationSec / sceneCount).toFixed(2));
  const lastSceneSec = parseFloat(
    Math.max(1, durationSec - perSceneSec * (sceneCount - 1)).toFixed(2)
  );
  const baseScenes = job.scenes.length > 0 ? job.scenes : buildDefaultLynx60sJob(job).scenes;
  const matchedFallback = getVaultThumbnailForPreset(
    undefined,
    job.title,
    job.skitMode ? 'silent-skit' : job.storyFormat === 'true-animal-story' ? 'animal-hero' : undefined,
    job.viralStyleId
  );
  const fallbackArt =
    baseScenes.find((s) => s.mediaUrl && s.mediaUrl.trim().length > 0)?.mediaUrl ||
    matchedFallback;

  const nextScenes = Array.from({ length: sceneCount }, (_, idx) => {
    const existing = baseScenes[idx];
    const seed = existing || baseScenes[idx % baseScenes.length];
    return {
      ...seed,
      id: existing?.id || `sc-${length}-${idx + 1}`,
      durationSec: idx === sceneCount - 1 ? lastSceneSec : perSceneSec,
      mediaUrl: seed.mediaUrl && seed.mediaUrl.trim().length > 0 ? seed.mediaUrl : fallbackArt,
    };
  });

  const existingWords = Array.isArray(job.captions?.words) ? job.captions.words : [];
  let nextWords = existingWords;
  let wordsTrimmed = false;

  if (existingWords.length > 0) {
    let slice = existingWords.slice(0, maxWords);
    if (existingWords.length > maxWords) {
      wordsTrimmed = true;
      // Prefer ending cleanly at sentence punctuation inside the last third of the budget
      let punctIdx = -1;
      for (let i = slice.length - 1; i >= Math.floor(maxWords * 0.65); i--) {
        if (/[.!?…]$/.test(slice[i].word)) {
          punctIdx = i;
          break;
        }
      }
      if (punctIdx >= 0) {
        slice = slice.slice(0, punctIdx + 1);
      }
    }
    const available = Math.max(1, durationSec - 0.5);
    const weights = slice.map(
      (w) =>
        Math.max(2, w.word.replace(/[^a-zA-Z0-9\u0600-\u06FF]/g, '').length) +
        (/[.!?…—]$/.test(w.word) ? 3 : /[,;:]$/.test(w.word) ? 1.5 : 0)
    );
    const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
    let cursor = 0.2;
    nextWords = slice.map((w, idx) => {
      const seg = (weights[idx] / totalWeight) * available;
      const startSec = parseFloat(cursor.toFixed(2));
      const endSec = parseFloat(Math.max(startSec + 0.08, cursor + seg * 0.92).toFixed(2));
      cursor += seg;
      return { ...w, startSec, endSec };
    });
  }

  return {
    ...job,
    scenes: nextScenes,
    audio: wordsTrimmed
      ? {
          ...job.audio,
          voiceoverUrl: '',
        }
      : job.audio,
    captions: {
      ...job.captions,
      words: nextWords,
    },
  };
}

/**
 * Immediately synchronizes every Scene 1–N preview image to the selected story/style artwork
 * so old story covers (like Lynx or Last Sakura Express) never linger after selection.
 */
export function syncJobVisualArtwork(job: RenderJob, artworkUrl: string): RenderJob {
  const cleanUrl = (artworkUrl || '').trim();
  if (!cleanUrl) return job;
  return {
    ...job,
    scenes: job.scenes.map((scene) => ({
      ...scene,
      mediaType: 'image' as const,
      mediaUrl: cleanUrl,
    })),
  };
}

/**
 * Builds a complete, ready-to-preview 60s Leningrad Zoo Lynx & Stray Kitten RenderJob
 * with 10 scenes x 6s = 60s and bundled static artwork ($0 runtime API cost, zero black frames).
 */
export function buildDefaultLynx60sJob(existing?: RenderJob): RenderJob {
  const totalDurationSec = 60;
  const scenePrompts = [
    'One freezing morning at the Leningrad Zoo, a tiny shivering stray kitten slipped through the iron bars.',
    'Snow drifted silently across the courtyard as the kitten huddled near the lynx enclosure.',
    'Zookeepers froze in terror as Linda, a full-grown wild lynx, stepped out of her den.',
    'Linda locked eyes with the helpless shivering kitten — one swipe would have ended everything.',
    'Instead of attacking, the tiny kitten trotted forward purring softly through the frost.',
    'With gentle trust, the kitten nudged the giant predator’s warm cheek in the snow.',
    'Linda tilted her head, blinked slowly, and pulled the stray close to shield it from the wind.',
    'From that winter morning on, Linda refused to let anyone separate them at feeding time.',
    'The zookeepers saw the impossible bond and officially adopted the little stray into her den.',
    'Side by side every winter and sunset since, the wild lynx and stray kitten stayed best friends for life.',
  ];
  const cameraMotions = [
    'slow-zoom-in',
    'pan-right',
    'slow-zoom-in',
    'pan-left',
    'slow-zoom-in',
    'pan-right',
    'slow-zoom-out',
    'pan-left',
    'slow-zoom-in',
    'slow-zoom-out',
  ] as const;

  return {
    jobId: existing?.jobId || `lynx-60s-${Date.now().toString(36)}`,
    title: DEFAULT_LYNX_TITLE,
    description: DEFAULT_LYNX_SCRIPT,
    hashtags: ['#truestory', '#animalheroes', '#3danimation', '#lynx', '#shorts'],
    width: 1080,
    height: 1920,
    fps: 30,
    skitMode: false,
    storyFormat: 'true-animal-story',
    viralStyleId: '3d-pixar',
    visualStylePreset: '3D Animated Feature',
    scenes: scenePrompts.map((promptNotes, idx) => ({
      id: `sc-lynx-${idx + 1}`,
      durationSec: 6,
      transition: idx === 0 ? 'cut' : 'crossfade',
      mediaType: 'image',
      mediaUrl: LYNX_SCENE_STATIC_IMAGES[idx % LYNX_SCENE_STATIC_IMAGES.length],
      cameraMotion: cameraMotions[idx],
      overlay: idx < 4 ? 'rain-snow' : idx < 8 ? 'dust' : 'light-leaks',
      promptNotes,
    })),
    audio: {
      voiceoverEnabled: true,
      voiceoverUrl: '',
      voiceName: 'Zephyr',
      backgroundMusicUrl:
        existing?.audio?.backgroundMusicUrl !== undefined
          ? existing.audio.backgroundMusicUrl
          : BRILLIANT_SYMPHONY_PATH,
      musicVolume: existing?.audio?.musicVolume ?? 0.2,
    },
    captions: {
      enabled: true,
      captionsEnabled: true,
      style: 'purple-pill-karaoke',
      position: 'bottom',
      fontSize: 64,
      highlightColor: '#9333EA',
      words: makeLynxCaptionWords(DEFAULT_LYNX_SCRIPT, totalDurationSec),
    },
    branding: existing?.branding,
  };
}

/**
 * Ensures every scene in a RenderJob has a valid non-empty mediaUrl for client-side preview
 * so new guests with empty localStorage never see black/blank frames.
 */
export function ensureJobPreviewArtwork(job: RenderJob): RenderJob {
  const hasAnyMissing = job.scenes.some(
    (scene) => !scene.mediaUrl || scene.mediaUrl.trim().length === 0
  );
  if (!hasAnyMissing) return job;
  const isLynx = /lynx|leningrad|stray kitten/i.test(job.title || '');
  const category = job.skitMode
    ? 'silent-skit'
    : job.storyFormat === 'true-animal-story'
    ? 'animal-hero'
    : undefined;
  const matchedCover = getVaultThumbnailForPreset(undefined, job.title, category, job.viralStyleId);
  return {
    ...job,
    scenes: job.scenes.map((scene, idx) => {
      if (scene.mediaUrl && scene.mediaUrl.trim().length > 0) return scene;
      return {
        ...scene,
        previewArtworkOnly: true,
        mediaType: 'image',
        mediaUrl: isLynx
          ? LYNX_SCENE_STATIC_IMAGES[idx % LYNX_SCENE_STATIC_IMAGES.length]
          : matchedCover,
      };
    }),
  };
}

