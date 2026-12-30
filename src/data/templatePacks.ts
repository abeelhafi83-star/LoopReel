import type {
  CameraMotion,
  CaptionStyle,
  OverlayType,
  RenderJob,
  RenderScene,
} from '../types/renderManifest';
import type { AutopilotVoice } from './autopilotFirestore';
import { cleanBrandingForEndCardContext } from '../../lib/videoLayout';
import { resolveOrCreateCharacterLock } from '../utils/characterLock';

export const LEGACY_PENDING_IDEA_STORAGE_KEYS = [
  'loopreel_pending_idea_v1',
  'loopreel_home_preview_v1',
  'loopreel_home_preview_v2',
] as const;
export const PENDING_IDEA_STORAGE_KEY = 'loopreel_pending_idea_v2';

export const DEFAULT_LOCKED_CAPTION_STYLE: CaptionStyle = 'purple-pill-karaoke';
export const DEFAULT_LOCKED_CAPTION_LABEL = 'Purple Pill Karaoke';
export const DEFAULT_LOCKED_CAPTION_HIGHLIGHT = '#9333EA';

const ANIMAL_STORY_TEXT_RE =
  /\b(lynx|lince|cat|cats|kitten|kittens|tabby|gato|gatito|dog|dogs|puppy|puppies|pup|mutt|hound|husky|retriever|shepherd|collie|beagle|labrador|terrier|lampo|stubbs|pet|pets|mascota|mascotas|horse|stallion|pony|caballo|lion|le[oó]n|elephant|elefante|penguin|penguins|ping[uü]ino|dindim|monkey|chimp|ape|gorilla|mono|panda|rabbit|bunny|conejo|frog|toad|rana|wolf|lobo|fox|zorro|bear|oso|bird|parrot|loro|hamster|turtle|tortuga|animal|animals|perro|perrito|cachorro)\b|كلب|جرو|قطة|قط|وشق/i;

export function isAnimalStoryText(text?: string | null): boolean {
  return Boolean(text && ANIMAL_STORY_TEXT_RE.test(text));
}

export function sanitizeStylePresetForStory(
  visualStylePreset?: string | null,
  storyText?: string | null
): string {
  const raw = (visualStylePreset || '').trim();
  if (/pet/i.test(raw) && !isAnimalStoryText(storyText)) {
    return 'Hyper-Realistic 8K Cinema';
  }
  return raw || 'Hyper-Realistic 8K Cinema';
}

export function purgeLegacyHomePreviewCache(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    for (const legacyKey of LEGACY_PENDING_IDEA_STORAGE_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
  } catch {
    // Ignore storage errors
  }
}

export interface TemplatePack {
  id:
    | 'true_story'
    | 'reddit_story'
    | 'horror'
    | 'motivation'
    | 'real_estate'
    | 'restaurant_promo';
  name: string;
  tagline: string;
  idea: string;
  visualStylePreset: string;
  voice: AutopilotVoice;
  voiceLabel: string;
  captionStyle: CaptionStyle;
  captionLabel: string;
  highlightColor: string;
  hashtags: string[];
  overlay: OverlayType;
  hookLead: string;
  ctaLine: string;
}

export interface PreviewSceneItem {
  index: number;
  label: string;
  durationSec: number;
  narration: string;
  visualPrompt: string;
  cameraMotion: CameraMotion;
  overlay: OverlayType;
  /** Single source of truth for both main preview and scene thumbnail when present */
  imageUrl?: string;
}

export interface InstantStoryPreview {
  title: string;
  idea: string;
  packId: TemplatePack['id'];
  packName: string;
  visualStylePreset: string;
  voice: AutopilotVoice;
  voiceLabel: string;
  captionStyle: CaptionStyle;
  captionLabel: string;
  highlightColor: string;
  hashtags: string[];
  totalDurationSec: number;
  scenes: PreviewSceneItem[];
  createdAtMs: number;
}

export const PREVIEW_VOICE_OPTIONS: Array<{
  id: AutopilotVoice;
  label: string;
  rate: number;
  pitch: number;
}> = [
  { id: 'Charon', label: 'Charon (Deep Narrator)', rate: 0.94, pitch: 0.85 },
  { id: 'Puck', label: 'Puck (Conversational)', rate: 1.06, pitch: 1.06 },
  { id: 'Fenrir', label: 'Fenrir (Suspense)', rate: 0.9, pitch: 0.82 },
  { id: 'Kore', label: 'Kore (Clear & Strong)', rate: 1.02, pitch: 1.0 },
  { id: 'Zephyr', label: 'Zephyr (Warm Host)', rate: 0.98, pitch: 1.04 },
];

export const PREVIEW_CAPTION_OPTIONS: Array<{
  style: CaptionStyle;
  label: string;
  labelEs: string;
  highlightColor: string;
}> = [
  {
    style: 'purple-pill-karaoke',
    label: 'Purple Pill Karaoke',
    labelEs: 'Karaoke Púrpura',
    highlightColor: '#9333EA',
  },
  {
    style: 'none',
    label: 'Off (No Captions)',
    labelEs: 'Desactivados (Sin subtítulos)',
    highlightColor: 'transparent',
  },
  {
    style: 'hormozi-bold',
    label: 'Bold Stroke',
    labelEs: 'Contorno Grueso',
    highlightColor: '#f59e0b',
  },
  {
    style: 'bold-pop',
    label: 'Red Highlight',
    labelEs: 'Resaltado Rojo',
    highlightColor: '#EF4444',
  },
  {
    style: 'neon-glow',
    label: 'Neon Glow',
    labelEs: 'Brillo Neón',
    highlightColor: '#f43f5e',
  },
  {
    style: 'karaoke-box',
    label: 'Karaoke Box',
    labelEs: 'Caja Karaoke',
    highlightColor: '#10b981',
  },
  {
    style: 'clean-minimal',
    label: 'Clean Minimal',
    labelEs: 'Minimalista',
    highlightColor: '#f8fafc',
  },
  {
    style: 'comic-pop',
    label: 'Pop Promo',
    labelEs: 'Promo Pop',
    highlightColor: '#fb923c',
  },
];

export function getPreviewCaptionOption(style?: CaptionStyle | string | null, lang?: string) {
  const found =
    PREVIEW_CAPTION_OPTIONS.find((opt) => opt.style === style) || PREVIEW_CAPTION_OPTIONS[0];
  const isEs = lang === 'es';
  return {
    ...found,
    localizedLabel: isEs ? found.labelEs : found.label,
  };
}

/**
 * Strips internal AI image-generation style suffixes and pipeline boilerplate before rendering scene text in UI inputs or captions.
 */
export function stripInternalPromptLeak(text?: string | null): string {
  const raw = String(text || '').trim();
  if (!raw) return '';
  let cleaned = raw
    .replace(/\[(?:COLD OPEN|CLIMAX TITLE CARD|HOOK|PAYOFF|SCENE \d+)\]\s*/gi, '')
    .replace(
      /^(?:Opening vertical 9:16 hook shot illustrating|Establishing vertical 9:16 cinematic scene depicting|High-contrast climax vertical 9:16 frame visualizing|Memorable closing vertical 9:16 shot tying together)\s*:\s*/i,
      ''
    )
    .replace(
      /\b(?:Dark Cinematic History|Hyper-Realistic 8K Cinema|Dark Cyberpunk Anime|3D Pixar|Comic Pop|Bold Impact|Neon Glow)\b\.?/gi,
      ''
    )
    .replace(
      /\b(?:vertical 9:16|no text|no watermarks?|no captions?|no brand logos?|no logos?|no cartoon or 3D Pixar style|with space for captions|Dramatic eye-catching framing|Strong depth, rich atmosphere|Emotional focus, dynamic lighting|Clean focal composition)\b[,.]?\s*/gi,
      ''
    )
    .replace(
      /\b(?:Vibrant glossy 3D Pixar animated feature film style|clean modern 2D cartoon illustration|3D animated cinematic film frame|epic ancient mythology scene|hand-painted illustrated storybook scene|high-detail hand-drawn Japanese anime cinema frame|classical fine-art oil painting aesthetic|atmospheric dark fantasy cinema frame|hyper-realistic 8K cinema photography|luminous fantastical world concept art|Photorealistic viral pet comedy slapstick payoff|Photorealistic viral pet comedy|warm volumetric lighting|expressive moody rim lighting|rich subsurface scattering|moody chiaroscuro lighting|shallow depth of field|natural film grain)[^.]*\.?/gi,
      ''
    )
    .replace(/\s{2,}/g, ' ')
    .replace(/^[\s.,:-]+|[\s.,:-]+$/g, '')
    .trim();
  return cleaned;
}

export const TEMPLATE_PACKS: TemplatePack[] = [
  {
    id: 'true_story',
    name: 'True Story',
    tagline: 'Gripping real-life history',
    idea: 'The stray dog who waited 9 years at the same train station every evening for his owner to return',
    visualStylePreset: '3D Animated Feature',
    voice: 'Charon',
    voiceLabel: 'Charon (Deep Narrator)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#truestory', '#untoldstories', '#shorts', '#history'],
    overlay: 'film-grain',
    hookLead: 'Did you know? Most people walk right past this true story—until they hear how it ends.',
    ctaLine: 'Follow for another unbelievable true story tomorrow.',
  },
  {
    id: 'reddit_story',
    name: 'Reddit Story',
    tagline: 'Viral thread confession',
    idea: 'My coworker kept taking credit for my presentations, so I sent the CEO the version with one tiny mistake',
    visualStylePreset: 'Hyper-Realistic 8K Cinema',
    voice: 'Puck',
    voiceLabel: 'Puck (Conversational)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#redditstories', '#storytime', '#shorts', '#plottwist'],
    overlay: 'dust',
    hookLead: 'Wait until you hear what happened when the slide hit the big screen.',
    ctaLine: 'Would you have done the same? Drop your verdict below.',
  },
  {
    id: 'horror',
    name: 'Horror',
    tagline: 'Late-night suspense',
    idea: 'At 3:12 AM my baby monitor picked up a whisper from the hallway—even though we live alone',
    visualStylePreset: 'Dark Cyberpunk Anime',
    voice: 'Fenrir',
    voiceLabel: 'Fenrir (Suspense)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#horror', '#scarystories', '#creepy', '#shorts'],
    overlay: 'rain',
    hookLead: 'Turn your brightness up and watch closely before the lights go out.',
    ctaLine: 'Do not watch this alone tonight—share with a friend.',
  },
  {
    id: 'motivation',
    name: 'Motivation',
    tagline: 'Punchy daily mindset',
    idea: 'Stop waiting for Monday. Five tiny morning habits that quietly rebuild your confidence in 30 days',
    visualStylePreset: 'Hyper-Realistic 8K Cinema',
    voice: 'Kore',
    voiceLabel: 'Kore (Clear & Strong)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#motivation', '#mindset', '#discipline', '#shorts'],
    overlay: 'light-leaks',
    hookLead: 'Nobody is coming to fix your schedule—here is how you flip it today.',
    ctaLine: 'Save this and check back in 30 days.',
  },
  {
    id: 'real_estate',
    name: 'Real Estate',
    tagline: 'Listing tour reel',
    idea: 'Inside a sunlit modern 3-bedroom loft with floor-to-ceiling windows, chef kitchen, and rooftop patio',
    visualStylePreset: 'Hyper-Realistic 8K Cinema',
    voice: 'Zephyr',
    voiceLabel: 'Zephyr (Warm Host)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#realestate', '#hometour', '#luxuryhomes', '#shorts'],
    overlay: 'light-leaks',
    hookLead: 'Wait until you see the view waiting behind this front door.',
    ctaLine: 'Comment "TOUR" for price, square footage, and private showing.',
  },
  {
    id: 'restaurant_promo',
    name: 'Restaurant Promo',
    tagline: 'Mouthwatering food reel',
    idea: 'Hand-stretched wood-fired sourdough pizza topped with hot honey, fresh basil, and bubbling mozzarella',
    visualStylePreset: '3D Animated Feature',
    voice: 'Kore',
    voiceLabel: 'Kore (Upbeat Host)',
    captionStyle: 'purple-pill-karaoke',
    captionLabel: 'Purple Pill Karaoke',
    highlightColor: '#9333EA',
    hashtags: ['#foodie', '#restaurant', '#pizzalover', '#shorts'],
    overlay: 'dust',
    hookLead: 'If you are hungry right now, you are going to want to stop scrolling.',
    ctaLine: 'Tag who you are bringing this weekend and book your table.',
  },
];

export function getTemplatePackById(id?: string): TemplatePack {
  return TEMPLATE_PACKS.find((p) => p.id === id) || TEMPLATE_PACKS[0];
}

function buildShortTitle(rawIdea: string, packName: string): string {
  const clean = rawIdea.replace(/\s+/g, ' ').trim();
  if (!clean) return `${packName} Short`;
  const firstClause = clean.split(/[.!?\n]/)[0].trim();
  if (firstClause.length <= 54) return firstClause;
  const slice = firstClause.slice(0, 52);
  const lastSpace = slice.lastIndexOf(' ');
  return `${(lastSpace > 20 ? slice.slice(0, lastSpace) : slice).replace(/[,:;\-\s]+$/, '')}...`;
}

function ensureSentenceEnd(text: string): string {
  const trimmed = text.replace(/\s+/g, ' ').trim().replace(/[,:;\-–—]+$/, '').trim();
  if (!trimmed) return '';
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function looksSpanish(text: string): boolean {
  return /[áéíóúñ¿¡]|\b(el|la|los|las|un|una|que|para|por|con|sin|perro|gato|historia|callejero|invierno|estaci[oó]n)\b/i.test(
    text
  );
}

function looksArabic(text: string): boolean {
  return /[\u0600-\u06FF]/.test(text);
}

function splitIdeaDetail(
  rawIdea: string,
  pack: TemplatePack
): {
  setupLine: string;
  turningPointLine: string;
  coreVisual: string;
  detailVisual: string;
} {
  const clean = rawIdea.replace(/\s+/g, ' ').trim();
  const isEs = looksSpanish(clean);
  const isAr = looksArabic(clean);

  // Only split on complete sentence boundaries (avoid short fragment leftovers)
  const sentenceParts = clean
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 16);
  if (sentenceParts.length >= 2) {
    const first = ensureSentenceEnd(sentenceParts[0]);
    const rest = ensureSentenceEnd(sentenceParts.slice(1).join(' '));
    return {
      setupLine: first,
      turningPointLine: rest,
      coreVisual: sentenceParts[0],
      detailVisual: sentenceParts.slice(1).join(' '),
    };
  }

  // Only split on explicit em-dash / hyphen between two full independent clauses (never fragments like "even though..." or "until...")
  const dashSplit = clean.match(/^(.{24,}?)\s+(?:—|–|-)\s+(.{24,})$/);
  if (
    dashSplit &&
    !/^(even though|until|because|although|unless|while|before|after|so|but|and then)\b/i.test(
      dashSplit[2].trim()
    )
  ) {
    const firstClause = dashSplit[1].trim().replace(/[,:;\-–—]+$/, '');
    const secondClause = dashSplit[2].trim().replace(/^[,\-–—\s]+/, '');
    const capSecond = secondClause.charAt(0).toUpperCase() + secondClause.slice(1);
    return {
      setupLine: ensureSentenceEnd(firstClause),
      turningPointLine: ensureSentenceEnd(capSecond),
      coreVisual: firstClause,
      detailVisual: secondClause,
    };
  }

  // Keep the complete idea intact as one natural sentence and match fallback by pack/language
  const complete = ensureSentenceEnd(clean);
  if (isAr) {
    return {
      setupLine: complete,
      turningPointLine:
        'لم يتوقع أحد ما حدث بعد ذلك، حتى غيّرت اللحظة الأخيرة كل شيء إلى الأبد.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }
  if (isEs) {
    return {
      setupLine: complete,
      turningPointLine:
        'Nadie esperaba lo que pasó después, hasta que el momento final lo cambió todo para siempre.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }

  if (pack.id === 'real_estate') {
    return {
      setupLine: complete,
      turningPointLine:
        'From natural morning light to every custom finish, this space feels effortless the second you walk inside.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }
  if (pack.id === 'restaurant_promo') {
    return {
      setupLine: complete,
      turningPointLine:
        'Made fresh to order every single day, the first bite instantly shows why locals keep coming back.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }
  if (pack.id === 'horror') {
    return {
      setupLine: complete,
      turningPointLine:
        'At first I blamed the wind—until the silence broke a second time, closer than before.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }
  if (pack.id === 'motivation') {
    return {
      setupLine: complete,
      turningPointLine:
        'Small consistent steps beat sudden bursts of willpower every time—and thirty days from now you will feel the shift.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }
  if (pack.id === 'reddit_story') {
    return {
      setupLine: complete,
      turningPointLine:
        'Nobody saw the twist coming until the room went completely quiet and the truth landed on everyone at once.',
      coreVisual: clean,
      detailVisual: clean,
    };
  }

  return {
    setupLine: complete,
    turningPointLine:
      'Everyone who witnessed it remembered that moment long after—until the ending revealed why it mattered so much.',
    coreVisual: clean,
    detailVisual: clean,
  };
}

function getCuratedStoryScenes(idea: string): [string, string, string, string] | null {
  const lower = idea.toLowerCase();
  if (/lampo|campiglia|italy'?s express trains/i.test(lower)) {
    return [
      'Most people walk right past a stray dog at a train station—until they hear about Lampo.',
      'In 1953, a scruffy stray wandered onto the platform at Campiglia Marittima and memorized Italy’s express train timetable by heart.',
      'Every morning at 7:15 AM, he rode alone to walk the stationmaster’s daughter to school—and caught the evening express straight back home.',
      'For eight years Lampo never missed a single stop. Follow for another unbelievable true story tomorrow.',
    ];
  }
  if (/stray dog.*9 years|waited 9 years.*train station/i.test(lower)) {
    return [
      'Most people walk right past this true story—until they hear how it ends.',
      'Every single evening for nine years, a loyal stray dog waited on the exact same train station platform for his owner to return.',
      'Rain, snow, or summer heat, he never left his post—until commuters realized he was keeping a promise nobody else could break.',
      'Nine years of pure loyalty made the whole world remember his name. Follow for another true story tomorrow.',
    ];
  }
  if (/stray dog.*100 miles|walked 100 miles/i.test(lower)) {
    return [
      'Most people walk right past a shivering stray—until one act of kindness travels 100 miles.',
      'After a paramedic shared half a warm sandwich during a blizzard, the stray dog quietly memorized his scent and followed the road west.',
      'Weeks later, frostbitten paws scratched at the ambulance bay door—he had crossed 100 miles of snow just to find the one person who stopped.',
      'That night he never slept in the cold again. Follow for another unbelievable true story tomorrow.',
    ];
  }
  if (/كلب.*(100|ضال|محطة|شتاء|قطار)/.test(idea)) {
    return [
      'يمر معظم الناس بجانب كلب ضال دون التفات—حتى يسمعون هذه القصة الحقيقية.',
      'سار كلب ضال مئة ميل وسط الثلوج ليجد الشخص الوحيد الذي أوقف سيارته لمساعدته في العاصفة.',
      'وبعد أسابيع وصل بأقدام متجمدة إلى بابه ولم يفارقه أبداً بعد تلك الليلة.',
      'الوفاء الحقيقي لا ينسى المعروف. تابعنا لقصة حقيقية جديدة غداً.',
    ];
  }
  if (/perro callejero.*(100 millas|estaci[oó]n|invierno)/i.test(lower)) {
    return [
      'Casi todos pasan de largo frente a un perro callejero—hasta que conocen esta historia real.',
      'Un perro callejero caminó cien millas entre la nieve siguiendo el rastro de la única persona que lo ayudó en medio de la tormenta.',
      'Días después, con las patas heladas, llegó justo frente a su puerta y no se volvió a apartar jamás.',
      'La lealtad verdadera nunca olvida un buen gesto. Síguenos para otra historia real mañana.',
    ];
  }
  if (/mayor stubbs|cat who ran a town|orange tabby.*mayor/i.test(lower)) {
    return [
      'In one tiny Alaskan town, nobody trusted the politicians—so they elected an orange tabby kitten.',
      'After residents wrote Stubbs in on the ballot, the fluffy stray charmed visitors at the general store every single afternoon.',
      'He held office for twenty unforgettable years, drinking catnip water from a wine glass and turning the town into a tourist magnet.',
      'Sometimes the best leader only asks for chin scratches. Follow for another true story tomorrow.',
    ];
  }
  if (/stranger.*paid.*grocer/i.test(lower)) {
    return [
      'A stranger quietly paid for her groceries before her card could even decline.',
      'She turned to thank him, but he had already slipped out into the rainy parking lot without saying a word.',
      'When she unpacked the bags at home, a folded handwritten note slid out from beneath the bread.',
      'Inside were five words that stayed with her for life: pass it on when you can.',
    ];
  }
  if (/janitor.*glove|kept every.*lost.*glove/i.test(lower)) {
    return [
      'For twenty winters, nobody noticed why the school janitor quietly washed every single lost mitten.',
      'Instead of throwing unclaimed gloves into a dusty bin, he labeled each pair by date and stored them neatly inside his basement closet.',
      'On graduation night, a student spotted the tiny blue mitten she lost in kindergarten—and realized he had been guarding their childhood memories all along.',
      'Kindness rarely asks for applause. Follow for another unforgettable true story tomorrow.',
    ];
  }
  if (/coworker.*taking credit.*presentations/i.test(lower)) {
    return [
      'Wait until you hear what happened when the slide hit the big screen.',
      'For months, my coworker kept presenting my research decks as his own and taking every bit of credit in front of leadership.',
      'Before the quarterly review, I emailed him a polished deck with one subtle math error—and kept the real version ready for the CEO.',
      'Would you have done the same? Drop your verdict below.',
    ];
  }
  if (/baby monitor.*whisper|3:12 am.*baby monitor/i.test(lower)) {
    return [
      'Turn your brightness up and watch closely before the lights go out.',
      'At 3:12 AM, my baby monitor crackled awake with a calm whisper coming straight from the empty hallway.',
      'We live completely alone—and two seconds later, the front door deadbolt clicked open from the inside.',
      'Do not watch this alone tonight—share with a friend.',
    ];
  }
  if (/stop waiting for monday.*five tiny morning habits/i.test(lower)) {
    return [
      'Nobody is coming to fix your schedule—here is how you flip it today.',
      'Stop waiting for Monday. Five tiny morning habits quietly rebuild your confidence in thirty days.',
      'Drink water before your phone, walk ten minutes in daylight, and finish one meaningful task before noon.',
      'Save this and check back in 30 days.',
    ];
  }
  if (/sunlit modern 3-bedroom loft/i.test(lower)) {
    return [
      'Wait until you see the view waiting behind this front door.',
      'Step inside a sunlit modern three-bedroom loft framed by floor-to-ceiling windows and warm oak floors.',
      'A custom chef kitchen opens right onto a private rooftop patio built for sunset dinners above the city skyline.',
      'Comment "TOUR" for price, square footage, and private showing.',
    ];
  }
  if (/wood-fired sourdough pizza/i.test(lower)) {
    return [
      'If you are hungry right now, you are going to want to stop scrolling.',
      'Every crust starts as hand-stretched sourdough baked inside our blistering wood-fired brick oven until golden and airy.',
      'We finish it fresh out of the flame with bubbling mozzarella, torn sweet basil, and a slow drizzle of hot honey.',
      'Tag who you are bringing this weekend and book your table.',
    ];
  }
  return null;
}

/**
 * Re-applies clean curated 4-beat narration to a saved preview if it matches a known story,
 * ensuring stale localStorage entries never keep old cut or mixed narration lines.
 */
export function refreshCuratedStoryBeats(preview: InstantStoryPreview): InstantStoryPreview {
  const curated = getCuratedStoryScenes(`${preview.title} ${preview.idea}`);
  if (!curated || !Array.isArray(preview.scenes) || preview.scenes.length !== 4) {
    return preview;
  }
  const durations = [12, 16, 18, 14];
  return {
    ...preview,
    totalDurationSec: 60,
    scenes: preview.scenes.map((scene, idx) => ({
      ...scene,
      index: idx,
      durationSec: durations[idx] ?? scene.durationSec,
      narration: curated[idx],
    })),
  };
}

/**
 * Generates an instant zero-latency outline & scene preview before signup so visitors
 * immediately see their idea structured as a vertical 9:16 60-second story video.
 */
export function buildInstantStoryPreview(
  rawIdea: string,
  pack: TemplatePack
): InstantStoryPreview {
  const idea = (rawIdea || pack.idea).trim();
  const title = buildShortTitle(idea, pack.name);
  const { setupLine, turningPointLine, coreVisual, detailVisual } = splitIdeaDetail(idea, pack);
  const curated = getCuratedStoryScenes(idea);
  const isEs = looksSpanish(idea);
  const isAr = looksArabic(idea);
  const hookFallback = isAr
    ? 'يمر معظم الناس بجانب هذه القصة—حتى يسمعون كيف تنتهي.'
    : isEs
      ? 'La mayoría pasa de largo frente a esta historia—hasta que descubre cómo termina.'
      : pack.hookLead;
  const ctaFallback = isAr
    ? 'تابعنا لقصة حقيقية لا تُنسى غداً.'
    : isEs
      ? 'Síguenos para descubrir otra historia inolvidable mañana.'
      : pack.ctaLine;

  const motions: CameraMotion[] = ['slow-zoom-in', 'pan-right', 'handheld', 'slow-zoom-out'];
  const scenes: PreviewSceneItem[] = [
    {
      index: 0,
      label: isAr
        ? 'المشهد 1 · الافتتاحية'
        : isEs
          ? 'Escena 1 · Gancho inicial'
          : 'Scene 1 · Scroll-Stopping Hook',
      durationSec: 12,
      narration: curated ? curated[0] : hookFallback,
      visualPrompt: `${coreVisual}`,
      cameraMotion: motions[0],
      overlay: pack.overlay,
    },
    {
      index: 1,
      label: isAr ? 'المشهد 2 · القصة' : isEs ? 'Escena 2 · Historia' : 'Scene 2 · Setup',
      durationSec: 16,
      narration: curated ? curated[1] : setupLine,
      visualPrompt: `${coreVisual}`,
      cameraMotion: motions[1],
      overlay: pack.overlay,
    },
    {
      index: 2,
      label: isAr ? 'المشهد 3 · نقطة التحول' : isEs ? 'Escena 3 · Giro clave' : 'Scene 3 · Turning Point',
      durationSec: 18,
      narration: curated ? curated[2] : turningPointLine,
      visualPrompt: `${detailVisual}`,
      cameraMotion: motions[2],
      overlay: pack.overlay,
    },
    {
      index: 3,
      label: isAr
        ? 'المشهد 4 · النهاية'
        : isEs
          ? 'Escena 4 · Final y llamado'
          : 'Scene 4 · Payoff & Call to Action',
      durationSec: 14,
      narration: curated ? curated[3] : ctaFallback,
      visualPrompt: `${idea}`,
      cameraMotion: motions[3],
      overlay: pack.overlay,
    },
  ];

  const totalDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  return {
    title,
    idea,
    packId: pack.id,
    packName: pack.name,
    visualStylePreset: pack.visualStylePreset,
    voice: pack.voice,
    voiceLabel: pack.voiceLabel,
    captionStyle: pack.captionStyle,
    captionLabel: pack.captionLabel,
    highlightColor: pack.highlightColor,
    hashtags: pack.hashtags,
    totalDurationSec,
    scenes,
    createdAtMs: Date.now(),
  };
}

/**
 * Converts an instant preview into a ready-to-generate RenderJob (preserving
 * existing style/caption choices so users never retype their idea).
 */
export function buildRenderJobFromPreview(
  preview: InstantStoryPreview,
  existingJob: RenderJob,
  applyFreeEndCard = true
): RenderJob {
  // 8 scenes (each beat split in two) so the image changes every ~7s and
  // matches the exact spoken line — never one stuck cover image.
  const scenes: RenderScene[] = preview.scenes.flatMap((s, idx) => {
    const tokens = s.narration.split(/\s+/).filter(Boolean);
    const mid = Math.max(1, Math.ceil(tokens.length / 2));
    const halves = [tokens.slice(0, mid).join(' '), tokens.slice(mid).join(' ')].filter(Boolean);
    return halves.map((line, h) => ({
      id: `preview_sc_${idx * 2 + h + 1}_${Date.now().toString(36)}`,
      durationSec: parseFloat((s.durationSec / halves.length).toFixed(2)),
      transition: idx === 0 && h === 0 ? ('cut' as const) : ('crossfade' as const),
      mediaType: 'image' as const,
      mediaUrl: '', // generated per-scene in pipeline; preview cover is previewArtworkOnly
      cameraMotion: s.cameraMotion,
      overlay: s.overlay,
      promptNotes: `Scene ${idx * 2 + h + 1}: show exactly this moment: "${line}" Setting: ${s.visualPrompt}. Same locked character, polished 3D Pixar/Disney-like animated feature style, large expressive eyes, no real-looking people, NO text, NO words, NO captions in the image.`,
    }));
  });

  // Build timed caption words directly from the preview narration
  const words: RenderJob['captions']['words'] = [];
  let cursor = 0;
  for (const sc of preview.scenes) {
    const tokens = sc.narration.split(/\s+/).filter(Boolean);
    const step = tokens.length > 0 ? sc.durationSec / tokens.length : sc.durationSec;
    for (const token of tokens) {
      words.push({
        word: token.replace(/["']/g, ''),
        startSec: parseFloat(cursor.toFixed(2)),
        endSec: parseFloat((cursor + step).toFixed(2)),
      });
      cursor += step;
    }
  }

  const jobId = `idea_${Date.now().toString(36)}`;
  const isAnimalStory =
    /cat|kitten|dog|puppy|lynx|wolf|bear|bird|lion|fox|horse|panda|corgi|pet|animal/i.test(
      `${preview.title} ${preview.idea}`
    );
  const characterLock = resolveOrCreateCharacterLock(existingJob.characterLock, {
    jobId,
    title: preview.title,
    scene1Prompt: scenes[0]?.promptNotes,
    isAnimal: isAnimalStory,
  });
  const lockedScenes = scenes.map((sc) => ({
    ...sc,
    characterSeed: characterLock.seed,
  }));

  return {
    ...existingJob,
    jobId,
    title: preview.title,
    description: `${preview.idea}\n\nMade with LoopReel — https://tryloopreel.com`,
    hashtags: preview.hashtags,
    visualStylePreset: preview.visualStylePreset,
    characterLock,
    scenes: lockedScenes,
    audio: {
      ...existingJob.audio,
      voiceName: preview.voice,
    },
    captions: {
      ...existingJob.captions,
      enabled: preview.captionStyle !== 'none',
      captionsEnabled: preview.captionStyle !== 'none',
      style: preview.captionStyle,
      highlightColor: preview.highlightColor,
      words,
    },
    branding: cleanBrandingForEndCardContext(
      applyFreeEndCard ? 'story-default' : 'none'
    ),
  };
}

function upgradeLegacyPreviewDuration(preview: InstantStoryPreview): InstantStoryPreview {
  if (!Array.isArray(preview.scenes) || preview.scenes.length !== 4) {
    return preview;
  }
  const currentSum = preview.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 0), 0);
  if (currentSum > 33 && preview.totalDurationSec > 33) {
    return preview;
  }
  const allEqual = preview.scenes.every(
    (s) => Math.round(Number(s.durationSec) || 0) === Math.round(Number(preview.scenes[0].durationSec) || 0)
  );
  const upgradedDurations = allEqual ? [15, 15, 15, 15] : [12, 16, 18, 14];
  const scenes = preview.scenes.map((s, idx) => ({
    ...s,
    durationSec: upgradedDurations[idx] ?? 15,
  }));
  return {
    ...preview,
    scenes,
    totalDurationSec: 60,
  };
}

export function savePendingIdea(preview: InstantStoryPreview): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      purgeLegacyHomePreviewCache();
      const sanitized: InstantStoryPreview = {
        ...upgradeLegacyPreviewDuration(preview),
        visualStylePreset: sanitizeStylePresetForStory(
          preview.visualStylePreset,
          `${preview.title} ${preview.idea}`
        ),
      };
      window.localStorage.setItem(PENDING_IDEA_STORAGE_KEY, JSON.stringify(sanitized));
    }
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function loadPendingIdea(): InstantStoryPreview | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    purgeLegacyHomePreviewCache();
    const raw = window.localStorage.getItem(PENDING_IDEA_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InstantStoryPreview;
    if (!parsed?.idea || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return null;
    }
    const upgraded = upgradeLegacyPreviewDuration(parsed);
    const storyText = `${upgraded.title} ${upgraded.idea} ${upgraded.scenes
      .map((s) => s.narration)
      .join(' ')}`;
    const repaired: InstantStoryPreview = {
      ...upgraded,
      visualStylePreset: sanitizeStylePresetForStory(upgraded.visualStylePreset, storyText),
      captionStyle: upgraded.captionStyle || DEFAULT_LOCKED_CAPTION_STYLE,
      captionLabel: upgraded.captionLabel || DEFAULT_LOCKED_CAPTION_LABEL,
      highlightColor:
        upgraded.captionStyle === 'purple-pill-karaoke' || !upgraded.captionStyle
          ? DEFAULT_LOCKED_CAPTION_HIGHLIGHT
          : upgraded.highlightColor || DEFAULT_LOCKED_CAPTION_HIGHLIGHT,
    };
    if (repaired !== parsed) {
      window.localStorage.setItem(PENDING_IDEA_STORAGE_KEY, JSON.stringify(repaired));
    }
    return repaired;
  } catch {
    return null;
  }
}

export function clearPendingIdea(): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      purgeLegacyHomePreviewCache();
      window.localStorage.removeItem(PENDING_IDEA_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors
  }
}

export function buildLoopReelShareText(title?: string): string {
  const cleanTitle = (title || 'my new vertical story video').trim();
  return `I just turned "${cleanTitle}" into a vertical story video with LoopReel! Make yours free at https://tryloopreel.com #LoopReel #Shorts`;
}
