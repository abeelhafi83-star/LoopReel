import type { AutopilotVoice } from './autopilotFirestore';
import { BRILLIANT_SYMPHONY_PATH } from '../../lib/brilliantSymphony';
import type { CaptionStyle, OverlayType } from '../types/renderManifest';
import { AI_VIDEO_CREDITS_PER_SCENE } from './autopilotFirestore';

export const SERIES_TOTAL_STEPS = 8;
export const ANIMATED_HOOK_CREDIT_COST = AI_VIDEO_CREDITS_PER_SCENE; // 25 credits for one 5s true AI video hook clip

export type WizardLanguageId = 'en-US' | 'es-ES' | 'fr-FR' | 'de-DE' | 'pt-BR' | 'ar-SA';

export interface WizardLanguageOption {
  id: WizardLanguageId;
  label: string;
  shortCode: string;
  sampleLine: string;
}

export const WIZARD_LANGUAGES: WizardLanguageOption[] = [
  {
    id: 'en-US',
    label: 'English',
    shortCode: 'EN',
    sampleLine: 'Nobody noticed the envelope under the seat until the train stopped.',
  },
  {
    id: 'es-ES',
    label: 'Spanish',
    shortCode: 'ES',
    sampleLine: 'Nadie noto el sobre debajo del asiento hasta que el tren se detuvo.',
  },
  {
    id: 'fr-FR',
    label: 'French',
    shortCode: 'FR',
    sampleLine: 'Personne na remarque lenveloppe sous le siege avant larret du train.',
  },
  {
    id: 'de-DE',
    label: 'German',
    shortCode: 'DE',
    sampleLine: 'Niemand bemerkte den Umschlag unter dem Sitz, bis der Zug anhielt.',
  },
  {
    id: 'pt-BR',
    label: 'Portuguese',
    shortCode: 'PT',
    sampleLine: 'Ninguem percebeu o envelope embaixo do banco ate o trem parar.',
  },
  {
    id: 'ar-SA',
    label: 'Arabic',
    shortCode: 'AR',
    sampleLine: 'Short story narration generated in Arabic.',
  },
];

export interface WizardVoiceOption {
  id: AutopilotVoice;
  name: string;
  tags: string[];
  description: string;
  rate: number;
  pitch: number;
  accentGradient: string;
}

/**
 * Strictly the 5 real Gemini TTS voices implemented in LoopReel (server.ts / AudioSettings.tsx).
 */
export const WIZARD_VOICES: WizardVoiceOption[] = [
  {
    id: 'Charon',
    name: 'Charon',
    tags: ['Deep', 'Cinematic'],
    description: 'Low, dramatic documentary voice built for mystery and true stories.',
    rate: 0.93,
    pitch: 0.84,
    accentGradient: 'from-slate-800 to-amber-950',
  },
  {
    id: 'Kore',
    name: 'Kore',
    tags: ['Clear', 'Strong'],
    description: 'Crisp, confident narrator ideal for motivation and fast hooks.',
    rate: 1.02,
    pitch: 1.0,
    accentGradient: 'from-slate-800 to-emerald-950',
  },
  {
    id: 'Puck',
    name: 'Puck',
    tags: ['Energetic', 'Conversational'],
    description: 'Upbeat, witty storytelling cadence for Reddit stories and twists.',
    rate: 1.07,
    pitch: 1.07,
    accentGradient: 'from-slate-800 to-sky-950',
  },
  {
    id: 'Fenrir',
    name: 'Fenrir',
    tags: ['Suspense', 'Bold'],
    description: 'Intense, gravelly tone built for late-night horror and thrillers.',
    rate: 0.89,
    pitch: 0.8,
    accentGradient: 'from-slate-800 to-rose-950',
  },
  {
    id: 'Zephyr',
    name: 'Zephyr',
    tags: ['Energetic', 'Warm'],
    description: 'Energetic, warm narrator (Riley style) built for heartwarming stories and twists.',
    rate: 1.04,
    pitch: 1.03,
    accentGradient: 'from-slate-800 to-teal-950',
  },
];

export type WizardMusicId =
  | 'none'
  | 'brilliant_symphony'
  | 'sad_piano'
  | 'hopeful_strings'
  | 'gentle_acoustic'
  | 'cinematic_ambient'
  | 'deep_tech'
  | 'lofi_beat'
  | 'custom_url';

export interface WizardMusicOption {
  id: WizardMusicId;
  label: string;
  mood: string;
  url: string;
  gradientClass: string;
}

/**
 * Matches the real background music presets in AudioSettings.tsx plus None and Custom URL.
 */
export const WIZARD_MUSIC_PRESETS: WizardMusicOption[] = [
  {
    id: 'brilliant_symphony',
    label: 'Brilliant Symphony Strings (Heart Touching)',
    mood: 'Symphony · True Stories',
    url: BRILLIANT_SYMPHONY_PATH,
    gradientClass: 'from-rose-950 to-slate-900',
  },
  {
    id: 'sad_piano',
    label: 'Sad Piano & Strings',
    mood: 'Sad · Piano',
    url: '/assets/music/sad-piano-strings.mp3',
    gradientClass: 'from-slate-900 to-indigo-950',
  },
  {
    id: 'hopeful_strings',
    label: 'Hopeful Strings Rise',
    mood: 'Hopeful · Uplifting',
    url: '/assets/music/hopeful-strings-rise.mp3',
    gradientClass: 'from-amber-950 to-rose-950',
  },
  {
    id: 'gentle_acoustic',
    label: 'Gentle Acoustic Heart',
    mood: 'Acoustic · Warm',
    url: '/assets/music/gentle-acoustic-heart.mp3',
    gradientClass: 'from-orange-950 to-slate-900',
  },
  {
    id: 'cinematic_ambient',
    label: 'Cinematic Ambient',
    mood: 'Mystery · Dramatic',
    url: '/assets/music/cinematic-ambient.mp3',
    gradientClass: 'from-amber-950 to-slate-900',
  },
  {
    id: 'deep_tech',
    label: 'Deep Minimal Pulse',
    mood: 'Modern · Tech',
    url: '/assets/music/minimal-tech-pulse.mp3',
    gradientClass: 'from-indigo-950 to-slate-900',
  },
  {
    id: 'lofi_beat',
    label: 'Chill Lo-Fi Beat',
    mood: 'Focus · Motivation',
    url: '/assets/music/chill-lofi-beat.mp3',
    gradientClass: 'from-emerald-950 to-slate-900',
  },
  {
    id: 'none',
    label: 'None / No Music',
    mood: 'Voiceover only',
    url: '',
    gradientClass: 'from-slate-900 to-slate-800',
  },
  {
    id: 'custom_url',
    label: 'Custom Audio URL',
    mood: 'Paste your https:// MP3/WAV',
    url: '',
    gradientClass: 'from-sky-950 to-slate-900',
  },
];

export type WizardArtStyleId =
  | 'modern_cartoon'
  | '3d_animation'
  | 'mythology'
  | 'storybook'
  | 'anime'
  | 'painting'
  | 'dark_fantasy'
  | 'toy_blocks'
  | 'realism'
  | 'fantastic';

export interface WizardArtStyleOption {
  id: WizardArtStyleId;
  label: string;
  shortDesc: string;
  mappedPresetName: string;
  promptSuffix: string;
  imageUrl?: string;
  imageFilterClass?: string;
  scrimClass: string;
}

/**
 * 10 generic, non-trademark visual art styles mapped to safe prompt suffixes and existing presets.
 */
export const WIZARD_ART_STYLES: WizardArtStyleOption[] = [
  {
    id: '3d_animation',
    label: '3D Pixar / Disney',
    shortDesc: 'Polished 3D feature-film look · expressive characters',
    mappedPresetName: '3D Animated Feature',
    promptSuffix: 'polished 3D Pixar/Disney-like animated feature film frame, soft rounded stylized characters with large expressive eyes, smooth subsurface skin and fur, detailed hair, warm cinematic lighting with gentle rim light, rich depth of field, premium family-animation quality, stylized animated characters only, no real-looking people, no photorealistic faces, vertical 9:16, no text, no watermarks, no logos.',
    imageUrl: '/assets/promo/loopreel_promo_scene_1.jpg',
    imageFilterClass: 'saturate-140 brightness-105',
    scrimClass: 'from-slate-950/90 via-sky-950/35 to-transparent',
  },
  {
    id: 'modern_cartoon',
    label: 'Modern Cartoon',
    shortDesc: 'Expressive animated cartoon faces · no real-looking people',
    mappedPresetName: 'Modern Cartoon',
    promptSuffix:
      'modern animated feature cartoon illustration, highly expressive cartoon faces, warm family-friendly lighting, crisp cel shading, vivid studio palette, stylized animated characters only, no real-looking people, no photorealistic faces, no text, no watermarks, no logos.',
    scrimClass: 'from-slate-950/90 via-cyan-950/35 to-transparent',
  },
  {
    id: 'mythology',
    label: 'Mythology',
    shortDesc: 'Ancient legends & golden light',
    mappedPresetName: 'Dark Cinematic History',
    promptSuffix:
      'epic ancient mythology scene, sculpted stone temples, warm torchlight and golden clouds, dramatic historical realism, no text, no watermarks.',
    imageUrl: '/assets/promo/loopreel_promo_scene_1.jpg',
    imageFilterClass: 'sepia-[.5] contrast-115 brightness-90',
    scrimClass: 'from-slate-950/90 via-amber-950/40 to-transparent',
  },
  {
    id: 'storybook',
    label: 'Storybook',
    shortDesc: 'Warm watercolor illustration',
    mappedPresetName: 'Painterly Fantasy Art',
    promptSuffix:
      'hand-painted illustrated storybook scene, gentle watercolor wash, cozy warm sunlight, soft ink detail, no text, no watermarks, no logos.',
    scrimClass: 'from-slate-950/85 via-amber-950/30 to-transparent',
  },
  {
    id: 'anime',
    label: 'Anime',
    shortDesc: 'Hand-drawn Japanese anime look',
    mappedPresetName: 'Dark Cyberpunk Anime',
    promptSuffix:
      'high-detail hand-drawn Japanese anime cinema frame, expressive dramatic lighting, crisp linework, atmospheric depth, no text, no watermarks.',
    imageUrl: '/assets/promo/loopreel_promo_scene_2.jpg',
    imageFilterClass: 'contrast-115 saturate-118 brightness-90',
    scrimClass: 'from-black/92 via-indigo-950/35 to-transparent',
  },
  {
    id: 'painting',
    label: 'Painting',
    shortDesc: 'Gallery oil-brush texture',
    mappedPresetName: 'Painterly Fantasy Art',
    promptSuffix:
      'classical fine-art oil painting aesthetic, rich visible brushwork, dramatic volumetric light, museum-grade texture, no text, no watermarks.',
    imageUrl: '/assets/promo/loopreel_promo_scene_3.jpg',
    imageFilterClass: 'saturate-110 contrast-110 sepia-[.15]',
    scrimClass: 'from-black/92 via-slate-950/35 to-transparent',
  },
  {
    id: 'dark_fantasy',
    label: 'Dark Fantasy',
    shortDesc: 'Moody chiaroscuro shadows',
    mappedPresetName: 'Dark Cinematic History',
    promptSuffix:
      'atmospheric dark fantasy cinema frame, dramatic moonlight shadows, mist and embers, moody chiaroscuro lighting, no text, no watermarks.',
    imageUrl: '/assets/promo/loopreel_promo_scene_2.jpg',
    imageFilterClass: 'contrast-120 brightness-84 saturate-85',
    scrimClass: 'from-black/95 via-slate-950/40 to-transparent',
  },
  {
    id: 'toy_blocks',
    label: 'Toy Blocks',
    shortDesc: 'Miniature interlocking brick world',
    mappedPresetName: '3D Animated Feature',
    promptSuffix:
      'miniature glossy interlocking plastic toy blocks diorama, playful tilt-shift macro photography, bright studio lighting, no logos, no brand marks, no text.',
    scrimClass: 'from-black/92 via-amber-950/25 to-transparent',
  },
  {
    id: 'realism',
    label: 'Realism',
    shortDesc: 'Hyper-realistic 8K cinema',
    mappedPresetName: 'Hyper-Realistic 8K Cinema',
    promptSuffix:
      'hyper-realistic 8K cinema photography, dramatic chiaroscuro lighting, shallow depth of field, natural film grain, no text, no watermarks.',
    imageUrl: '/assets/promo/loopreel_promo_scene_1.jpg',
    imageFilterClass: 'contrast-110 saturate-102 brightness-92',
    scrimClass: 'from-black/92 via-slate-950/25 to-transparent',
  },
  {
    id: 'fantastic',
    label: 'Fantastic',
    shortDesc: 'Surreal luminous wonderlands',
    mappedPresetName: 'Painterly Fantasy Art',
    promptSuffix:
      'luminous fantastical world concept art, floating glowing lanterns, aurora skies, richly detailed atmospheric glow, no text, no watermarks.',
    scrimClass: 'from-slate-950/90 via-emerald-950/30 to-transparent',
  },
];

export type WizardCaptionCardId =
  | 'none'
  | 'purple_pill'
  | 'bold_stroke'
  | 'red_highlight'
  | 'sleek'
  | 'karaoke'
  | 'majestic'
  | 'beast';

export interface WizardCaptionCardOption {
  id: WizardCaptionCardId;
  label: string;
  labelEs: string;
  subtitle: string;
  subtitleEs: string;
  mappedStyle: CaptionStyle;
  highlightColor: string;
  backdropClass: string;
}

/**
 * 7 visual caption style cards matching Home's exact names and LoopReel's RenderCaptions styles.
 */
export const WIZARD_CAPTION_STYLES: WizardCaptionCardOption[] = [
  {
    id: 'none',
    label: 'Off (No Captions)',
    labelEs: 'Desactivados (Sin subtítulos)',
    subtitle: 'Clean visuals without text overlay',
    subtitleEs: 'Video limpio sin texto en pantalla',
    mappedStyle: 'none',
    highlightColor: 'transparent',
    backdropClass: 'from-[#0f1117] via-[#090b10] to-[#040507]',
  },
  {
    id: 'purple_pill',
    label: 'Purple Pill Karaoke',
    labelEs: 'Píldora Morada',
    subtitle: 'Large bold white · Purple pill · No black box',
    subtitleEs: 'Blanco negrita · Píldora morada · Sin caja negra',
    mappedStyle: 'purple-pill-karaoke',
    highlightColor: '#9333EA',
    backdropClass: 'from-[#160b24] via-[#0b0712] to-[#040507]',
  },
  {
    id: 'bold_stroke',
    label: 'Bold Stroke',
    labelEs: 'Contorno Grueso',
    subtitle: 'Heavy black outline · Bold uppercase pop',
    subtitleEs: 'Contorno grueso · Mayúsculas con impacto',
    mappedStyle: 'hormozi-bold',
    highlightColor: '#f59e0b',
    backdropClass: 'from-[#0d1118] via-[#090c11] to-[#040507]',
  },
  {
    id: 'red_highlight',
    label: 'Red Highlight',
    labelEs: 'Resaltado Rojo',
    subtitle: 'Bold white · Bright red active word',
    subtitleEs: 'Blanco negrita · Palabra activa en rojo',
    mappedStyle: 'bold-pop',
    highlightColor: '#EF4444',
    backdropClass: 'from-[#160b0f] via-[#0b0709] to-[#040507]',
  },
  {
    id: 'majestic',
    label: 'Neon Glow',
    labelEs: 'Brillo Neón',
    subtitle: 'Electric neon rose glow',
    subtitleEs: 'Resplandor neón eléctrico',
    mappedStyle: 'neon-glow',
    highlightColor: '#f43f5e',
    backdropClass: 'from-[#161108] via-[#0a0907] to-[#040507]',
  },
  {
    id: 'karaoke',
    label: 'Karaoke Box',
    labelEs: 'Caja Karaoke',
    subtitle: 'Dark plate · Word sync',
    subtitleEs: 'Caja oscura · Sincronización',
    mappedStyle: 'karaoke-box',
    highlightColor: '#10b981',
    backdropClass: 'from-[#081513] via-[#070b0d] to-[#040507]',
  },
  {
    id: 'sleek',
    label: 'Clean Minimal',
    labelEs: 'Minimalista',
    subtitle: 'Minimal editorial shadow',
    subtitleEs: 'Sombra editorial minimalista',
    mappedStyle: 'clean-minimal',
    highlightColor: '#f8fafc',
    backdropClass: 'from-[#11151d] via-[#090c11] to-[#040507]',
  },
  {
    id: 'beast',
    label: 'Pop Promo',
    labelEs: 'Promo Pop',
    subtitle: 'High-impact solid badge',
    subtitleEs: 'Insignia sólida de impacto',
    mappedStyle: 'comic-pop',
    highlightColor: '#fb923c',
    backdropClass: 'from-[#170e08] via-[#0a0807] to-[#040507]',
  },
];

export function wizardCaptionIdFromCaptionStyle(style?: CaptionStyle | string | null): WizardCaptionCardId {
  const s = String(style || '').trim();
  const match = WIZARD_CAPTION_STYLES.find((c) => c.mappedStyle === s || c.id === s);
  return match ? match.id : 'purple_pill';
}

export type WizardDurationOption = '15s' | '30s' | '40s' | '60s';

export const WIZARD_DURATION_CHOICES: Array<{
  id: WizardDurationOption;
  label: string;
  scenesEstimate: string;
  wordsEstimate: string;
  overlayHint: OverlayType;
}> = [
  { id: '15s', label: '15 sec', scenesEstimate: '4 scenes', wordsEstimate: '~38 words', overlayHint: 'dust' },
  { id: '30s', label: '30 sec', scenesEstimate: '6 scenes', wordsEstimate: '~75 words', overlayHint: 'film-grain' },
  { id: '40s', label: '40 sec', scenesEstimate: '8 scenes', wordsEstimate: '~100 words', overlayHint: 'film-grain' },
  { id: '60s', label: '60–70 sec', scenesEstimate: '10 scenes', wordsEstimate: '~145–165 words', overlayHint: 'light-leaks' },
];

export type WizardSocialPlatform = 'YouTube Shorts' | 'Instagram Reels' | 'TikTok';

export const WIZARD_SOCIAL_PLATFORMS: Array<{
  id: WizardSocialPlatform;
  shortName: string;
  aspectNote: string;
  accentClass: string;
}> = [
  {
    id: 'YouTube Shorts',
    shortName: 'YouTube',
    aspectNote: '9:16 vertical · up to 60s',
    accentClass: 'from-rose-950/70 to-slate-950 border-rose-500/35',
  },
  {
    id: 'Instagram Reels',
    shortName: 'Instagram',
    aspectNote: '9:16 vertical · Reels',
    accentClass: 'from-fuchsia-950/60 to-slate-950 border-fuchsia-500/35',
  },
  {
    id: 'TikTok',
    shortName: 'TikTok',
    aspectNote: '9:16 vertical · Shorts',
    accentClass: 'from-cyan-950/60 to-slate-950 border-cyan-500/35',
  },
];

export type WizardCadence = 'daily' | 'three_per_week' | 'weekly';

export type WizardHookModelId = 'gemini-omni-flash';

export const WIZARD_HOOK_MODELS: Array<{
  id: WizardHookModelId;
  label: string;
  credits: number;
  note: string;
}> = [
  {
    id: 'gemini-omni-flash',
    label: 'Gemini Omni Flash (9:16 5s)',
    credits: ANIMATED_HOOK_CREDIT_COST,
    note: 'Active LoopReel true AI video pipeline · 25 credits per 5s hook clip',
  },
];

export interface SeriesDraftState {
  id?: string;
  nicheId: 'true_story' | 'reddit_story' | 'horror' | 'motivation' | 'real_estate' | 'restaurant_promo';
  customIdea: string;
  language: WizardLanguageId;
  voice: AutopilotVoice;
  musicId: WizardMusicId;
  customMusicUrl: string;
  artStyleId: WizardArtStyleId;
  captionStyleId: WizardCaptionCardId;
  glitchEffect: boolean;
  animatedHookEnabled: boolean;
  animatedHookModel: WizardHookModelId;
  platforms: WizardSocialPlatform[];
  seriesName: string;
  duration: WizardDurationOption;
  cadence: WizardCadence;
  publishTime: string; // HH:MM
  generateSixHoursBefore: boolean;
}

export const DEFAULT_SERIES_DRAFT: SeriesDraftState = {
  nicheId: 'true_story',
  customIdea: '',
  language: 'en-US',
  voice: 'Zephyr',
  musicId: 'brilliant_symphony',
  customMusicUrl: '',
  artStyleId: '3d_animation',
  captionStyleId: 'purple_pill',
  glitchEffect: false,
  animatedHookEnabled: false,
  animatedHookModel: 'gemini-omni-flash',
  platforms: ['YouTube Shorts'],
  seriesName: 'Wholesome History: Moments That Melt You',
  duration: '60s',
  cadence: 'daily',
  publishTime: '22:30',
  generateSixHoursBefore: true,
};

export interface CreatorGuideItem {
  id: string;
  category: string;
  title: string;
  summary: string;
  steps: string[];
  thumbnailUrl: string;
  thumbnailFilterClass: string;
}

/**
 * Honest built-in creator guides (no fake view counts or fabricated video hosting claims).
 */
export const CREATOR_GUIDES: CreatorGuideItem[] = [
  {
    id: 'hook-first-3s',
    category: 'Storytelling',
    title: 'How to write a 3-second hook that stops the scroll',
    summary: 'Open with a concrete moment, person, or unexpected contradiction instead of a vague topic.',
    steps: [
      'Start mid-action ("At 3:12 AM my baby monitor picked up a whisper...") rather than "In this video I will tell you...".',
      'Keep your opening line under 12 words so captions land clearly above the fold.',
      'Pair the hook with a contrasting visual scene and crisp Purple Pill Karaoke, Bold Stroke, or Red Highlight captions.',
    ],
    thumbnailUrl: '/assets/promo/loopreel_promo_scene_1.jpg',
    thumbnailFilterClass: 'contrast-110 saturate-110',
  },
  {
    id: 'consistent-art-style',
    category: 'Visuals',
    title: 'Locking one art style across every episode of a series',
    summary: 'Audiences recognize your channel faster when color lighting, framing, and typography stay consistent.',
    steps: [
      'Pick one Art Style card (such as Dark Fantasy, Realism, or Storybook) for the whole series.',
      'Use the same narrator voice (Charon, Kore, Puck, Fenrir, or Zephyr) across episodes.',
      'Keep Animated Hook (25 cr) off for rapid drafting, then turn it on for flagship episodes when ready.',
    ],
    thumbnailUrl: '/assets/promo/loopreel_promo_scene_2.jpg',
    thumbnailFilterClass: 'saturate-125 brightness-95',
  },
  {
    id: 'review-before-publish',
    category: 'Workflow',
    title: 'Planning your weekly series & 6-hour review buffer',
    summary: 'Keep a repeatable schedule in your Series Calendar while reviewing every video before it goes live.',
    steps: [
      'Save your series configuration with your target publish time and "Generate 6h before publish for review" enabled.',
      'Open any planned slot from your Dashboard Calendar to load all style, voice, and caption settings directly into Studio.',
      'Connect your Make.com or Buffer webhook in Connections whenever you are ready to dispatch finished MP4s.',
    ],
    thumbnailUrl: '/assets/promo/loopreel_promo_scene_3.jpg',
    thumbnailFilterClass: 'contrast-105 saturate-115',
  },
];

export function getWizardArtStyleById(id: string): WizardArtStyleOption {
  return WIZARD_ART_STYLES.find((s) => s.id === id) || WIZARD_ART_STYLES[0];
}

export function getWizardCaptionCardById(id: string): WizardCaptionCardOption {
  return (
    WIZARD_CAPTION_STYLES.find((c) => c.id === id) ||
    WIZARD_CAPTION_STYLES.find((c) => c.id === 'purple_pill') ||
    WIZARD_CAPTION_STYLES[0]
  );
}

export function getWizardMusicById(id: string): WizardMusicOption {
  return WIZARD_MUSIC_PRESETS.find((m) => m.id === id) || WIZARD_MUSIC_PRESETS[0];
}

export function getWizardVoiceById(id: string): WizardVoiceOption {
  return WIZARD_VOICES.find((v) => v.id === id) || WIZARD_VOICES[0];
}

export function getWizardLanguageById(id: string): WizardLanguageOption {
  return WIZARD_LANGUAGES.find((l) => l.id === id) || WIZARD_LANGUAGES[0];
}
