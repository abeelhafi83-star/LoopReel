export type TransformTemplateGroupId = 'trending' | 'animals' | 'funny' | 'famous_style';

export interface TransformTemplateGroup {
  id: TransformTemplateGroupId;
  label: string;
  description: string;
}

export const TRANSFORM_TEMPLATE_GROUPS: TransformTemplateGroup[] = [
  {
    id: 'trending',
    label: 'Trending',
    description: 'Popular photo-to-video templates across animals, funny & famous styles',
  },
  {
    id: 'animals',
    label: 'Animals',
    description: 'Playful animal characters, dancing pets & wildlife transformations',
  },
  {
    id: 'funny',
    label: 'Funny',
    description: 'Lighthearted dance clips, funny pets & playful comedy styles',
  },
  {
    id: 'famous_style',
    label: 'Famous Style',
    description: 'Generic iconic cinema, royal, anime & cartoon looks — original style, no real celebrity likeness',
  },
];

export type TransformTemplateId =
  | 'none'
  | 'cat'
  | 'dog_pet_dance'
  | 'monkey'
  | 'panda'
  | 'lion'
  | 'elephant'
  | 'penguin'
  | 'frog'
  | 'rabbit'
  | 'horse'
  | 'baby_animal_dance'
  | 'funny_pet'
  | 'superhero_animal'
  | 'dance'
  | 'baby_dance'
  | 'superhero'
  | 'old_movie'
  | 'king_queen'
  | 'movie_star_style'
  | 'anime'
  | 'cartoon'
  | 'breaking_news_prank'
  | 'giant_pet_city'
  | 'skydiving_cat'
  | 'chef_puppy_chaos'
  | 'caught_by_paparazzi'
  | 'tiny_action_figure'
  | 'dj_cat_club'
  | 'space_astronaut';

export interface TransformTemplate {
  id: TransformTemplateId;
  label: string;
  tagline: string;
  groups: TransformTemplateGroupId[];
  defaultCaption: string;
  visualStylePreset: string;
  promptPreset: string;
  accentClass: string;
  /** Optional existing local app photo asset used as card backdrop (zero paid generation). */
  imageUrl?: string;
  imageAlt: string;
}

/**
 * Exact true AI video transform cost — mirrors existing AI_VIDEO_CREDITS_PER_SCENE (25 credits)
 * for a single 5-second vertical 9:16 Gemini Omni Flash clip.
 */
export const TRANSFORM_CREDIT_COST = 25;
export const TRANSFORM_CLIP_DURATION_SEC = 5;

export const MAX_PHOTO_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
export const MAX_VIDEO_DURATION_SEC = 30; // 30 seconds max for first-frame video uploads
export const MAX_CUSTOM_PROMPT_LENGTH = 1200;
export const MAX_REFERENCE_IMAGES = 3;
export const DEFAULT_TRANSFORM_TEMPLATE_ID: TransformTemplateId = 'none';
export const TRANSFORM_OUTPUT_WIDTH = 1080;
export const TRANSFORM_OUTPUT_HEIGHT = 1920;
export const MAX_CAPTION_TEXT_LENGTH = 120;

export const ALLOWED_PHOTO_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export const ALLOWED_VIDEO_MIME_TYPES = ['video/mp4', 'video/quicktime'] as const;
export const ALLOWED_PHOTO_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'] as const;
export const ALLOWED_VIDEO_EXTENSIONS = ['.mp4', '.mov'] as const;

export const TRANSFORM_TEMPLATES: TransformTemplate[] = [
  {
    id: 'none',
    label: 'No Template',
    tagline: 'Keep my exact style & characters',
    groups: ['trending'],
    defaultCaption: 'WATCH THIS COME TO LIFE',
    visualStylePreset: 'Preserve Uploaded Style',
    promptPreset:
      'Animate the uploaded reference image exactly as provided with no template transformation. Preserve the exact original art style, characters, identity, composition, colours, lighting and scene design; add only natural motion, effects already implied by the image, and smooth vertical 9:16 camera movement. Do not redesign, restyle, replace or add characters. No embedded text or watermarks.',
    accentClass: 'from-emerald-500/25 to-sky-500/10 border-emerald-400/50',
    imageAlt: 'No Template — preserve uploaded style and characters',
  },
  // --- ANIMALS (and Trending) ---
  {
    id: 'cat',
    label: 'Cat',
    tagline: 'Playful cinematic cat motion',
    groups: ['trending', 'animals'],
    defaultCaption: 'WAIT FOR THE CAT REACTION',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the uploaded photo subject into a charming, expressive cinematic cat character with natural feline ear twitches, bright blinking eyes, playful head tilt, cozy warm lighting, and smooth vertical 9:16 camera motion. Family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-amber-500/25 to-orange-500/10 border-amber-400/40',
    imageAlt: 'Cat transform template illustration',
  },
  {
    id: 'dog_pet_dance',
    label: 'Dog/Pet Dance',
    tagline: 'Upbeat happy pet groove',
    groups: ['trending', 'animals'],
    defaultCaption: 'THIS PET HAS BETTER MOVES',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Animate the pet or subject from the uploaded photo performing a joyful, upbeat, playful dance with rhythmic bouncy steps, wagging energy, bright cheerful studio lighting, and smooth vertical 9:16 tracking camera. Wholesome, lively, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-emerald-500/25 to-teal-500/10 border-emerald-400/40',
    imageAlt: 'Dog and pet dance transform template illustration',
  },
  {
    id: 'panda',
    label: 'Panda',
    tagline: 'Cute fluffy bamboo panda vibe',
    groups: ['trending', 'animals'],
    defaultCaption: 'PANDA MODE UNLOCKED',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into an adorable, expressive giant panda character in a sunlit misty bamboo grove with playful bouncy ears, cheerful head wobble, soft cinematic depth of field, and smooth vertical 9:16 camera motion. Wholesome, family-friendly, no embedded text or watermarks.',
    accentClass: 'from-emerald-400/25 to-lime-500/10 border-emerald-400/40',
    imageAlt: 'Panda transform template illustration',
  },
  {
    id: 'monkey',
    label: 'Monkey',
    tagline: 'Energetic playful jungle bounce',
    groups: ['trending', 'animals'],
    defaultCaption: 'CAUGHT IN FULL MONKEY MODE',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a lively, charming expressive cartoon-cinematic monkey character with playful grins, energetic rhythmic hops, dappled warm jungle sunlight, and smooth vertical 9:16 camera follow. Wholesome, family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-amber-600/25 to-yellow-500/10 border-amber-400/40',
    imageAlt: 'Monkey transform template illustration',
  },
  {
    id: 'lion',
    label: 'Lion',
    tagline: 'Golden savanna mane & roar',
    groups: ['trending', 'animals'],
    defaultCaption: 'SAVANNA KING ENERGY',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a majestic cinematic lion character with a wind-swept golden mane, confident head turn, warm sunset savanna rim lighting, floating dust motes, and a dramatic low-angle vertical 9:16 camera push-in. Family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-orange-500/25 to-amber-500/10 border-orange-400/40',
    imageAlt: 'Lion transform template illustration',
  },
  {
    id: 'penguin',
    label: 'Penguin',
    tagline: 'Happy icy waddle & slide',
    groups: ['trending', 'animals'],
    defaultCaption: 'WAIT FOR THE PENGUIN WADDLE',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a charming, expressive penguin character doing a joyful rhythmic waddle and happy flipper flap in a sparkling crisp polar sunrise with gentle snowfall and smooth vertical 9:16 tracking camera. Family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-sky-400/25 to-cyan-500/10 border-sky-400/40',
    imageAlt: 'Penguin transform template illustration',
  },
  {
    id: 'elephant',
    label: 'Elephant',
    tagline: 'Gentle giant ear flap & trunk wave',
    groups: ['animals'],
    defaultCaption: 'BIGGEST HEART IN THE ROOM',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a warm, expressive cinematic elephant character flapping big gentle ears with a cheerful playful trunk wave in golden-hour parkland light and smooth vertical 9:16 camera motion. Family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-slate-400/25 to-sky-500/10 border-slate-400/40',
    imageAlt: 'Elephant transform template illustration',
  },
  {
    id: 'frog',
    label: 'Frog',
    tagline: 'Bouncy cheerful lily-pad hop',
    groups: ['animals'],
    defaultCaption: 'UNBOTHERED FROG ENERGY',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a bright, whimsical expressive tree frog character with big cheerful eyes doing a buoyant rhythmic bounce on a sunlit misty lily pad with sparkling water ripples and smooth vertical 9:16 camera framing. Wholesome, family-friendly, no embedded text or watermarks.',
    accentClass: 'from-lime-500/25 to-emerald-500/10 border-lime-400/40',
    imageAlt: 'Frog transform template illustration',
  },
  {
    id: 'rabbit',
    label: 'Rabbit',
    tagline: 'Fluffy bunny ear wiggle & hop',
    groups: ['animals'],
    defaultCaption: 'TOO CUTE TO SCROLL PAST',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a soft, adorable expressive rabbit character with twitching long ears, cheerful curious hops, sunlit spring meadow bokeh, and smooth vertical 9:16 camera motion. Wholesome, family-friendly, no embedded text or watermarks.',
    accentClass: 'from-pink-400/25 to-rose-400/10 border-pink-400/40',
    imageAlt: 'Rabbit transform template illustration',
  },
  {
    id: 'horse',
    label: 'Horse',
    tagline: 'Sweeping sunlit meadow gallop',
    groups: ['animals'],
    defaultCaption: 'PURE WILD SPIRIT',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a noble, expressive cinematic horse character with flowing wind-swept mane, proud head toss, golden sunset meadow backlight, and smooth vertical 9:16 tracking camera motion. Family-friendly, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-amber-700/25 to-orange-500/10 border-amber-400/40',
    imageAlt: 'Horse transform template illustration',
  },
  {
    id: 'baby_animal_dance',
    label: 'Baby Animal Dance',
    tagline: 'Wholesome cute cub happy dance',
    groups: ['trending', 'animals'],
    defaultCaption: 'TINY PAWS BIG RHYTHM',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a 100% wholesome, adorable animated baby animal cub doing a joyful happy paw-bouncing dance in a bright, warm storybook meadow with floating sunlit bubbles and smooth vertical 9:16 camera framing. Strictly family-safe, innocent Pixar-inspired charm, no embedded text or watermarks.',
    accentClass: 'from-teal-400/25 to-emerald-500/10 border-teal-400/40',
    imageAlt: 'Baby animal dance transform template illustration',
  },
  {
    id: 'funny_pet',
    label: 'Funny Pet',
    tagline: 'Goofy sunglasses & comedy reaction',
    groups: ['trending', 'animals', 'funny'],
    defaultCaption: 'WHEN THE TREATS RUN OUT',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Animate the pet or subject from the uploaded photo into a hilarious, lighthearted comedy pet character wearing oversized cool retro sunglasses with exaggerated surprised eyebrows, comical head tilts, bright upbeat studio lighting, and snappy vertical 9:16 framing. 100% family-friendly, playful humor, no embedded text or watermarks.',
    accentClass: 'from-yellow-400/25 to-orange-500/10 border-yellow-400/40',
    imageAlt: 'Funny pet transform template illustration',
  },
  {
    id: 'superhero_animal',
    label: 'Superhero Animal',
    tagline: 'Caped pet hero rooftop breeze',
    groups: ['animals'],
    defaultCaption: 'THE HERO THIS CITY NEEDED',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the pet or subject from the uploaded photo into an original comic-style caped superhero animal standing heroically on a bright sunlit skyline ledge with a billowing red-and-gold cape, sparkling original emblem (no trademark logos), dramatic breeze, and heroic vertical 9:16 camera push-in. Family-friendly, no embedded text or watermarks.',
    accentClass: 'from-blue-500/25 to-indigo-500/10 border-blue-400/40',
    imageAlt: 'Superhero animal transform template illustration',
  },

  // --- FUNNY ---
  {
    id: 'dance',
    label: 'Dance',
    tagline: 'Smooth rhythmic dance clip',
    groups: ['funny'],
    defaultCaption: 'WATCH THIS SMOOTH TRANSITION',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Animate the subject from the uploaded photo performing energetic, stylish, family-friendly modern choreography with fluid rhythmic arm and foot motion, vibrant stage rim lighting, and smooth vertical 9:16 tracking camera. Fully clothed, tasteful, crisp 9:16 video, no embedded text or watermarks.',
    accentClass: 'from-sky-500/25 to-indigo-500/10 border-sky-400/40',
    imageUrl: '/assets/promo/loopreel_promo_scene_3.jpg',
    imageAlt: 'Dance transform template preview',
  },
  {
    id: 'baby_dance',
    label: 'Baby Dance',
    tagline: 'Wholesome cute giggles & bounce',
    groups: ['trending', 'funny'],
    defaultCaption: 'CUTEST HAPPY DANCE EVER',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Create a 100% wholesome, adorable, family-safe animated video of the subject doing a joyful, silly toddler-style happy bounce and cheerful hand-clapping rhythm in a bright, cozy pastel playroom with soft warm daylight and playful bubbles. Strictly modest everyday clothes, innocent family-friendly Pixar-inspired warmth, no embedded text or watermarks.',
    accentClass: 'from-teal-500/25 to-cyan-500/10 border-teal-400/40',
    imageAlt: 'Wholesome baby dance transform template illustration',
  },

  // --- FAMOUS STYLE (GENERIC ONLY — NO REAL CELEBRITY OR POLITICIAN LIKENESS) ---
  {
    id: 'king_queen',
    label: 'King/Queen',
    tagline: 'Generic royal crown & velvet look',
    groups: ['trending', 'famous_style'],
    defaultCaption: 'ROYAL ERA ACTIVATED',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original storybook royal monarch look wearing an ornate fictional golden crown and regal velvet cloak inside a candlelit grand hall with warm golden sunbeams and slow majestic vertical 9:16 camera push-in. Strictly generic royal fantasy style with NO real-world monarch, politician, or celebrity likeness or impersonation. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-amber-400/30 to-yellow-600/10 border-amber-300/50',
    imageUrl: '/assets/promo/loopreel_promo_scene_1.jpg',
    imageAlt: 'Generic royal King or Queen style transform template preview',
  },
  {
    id: 'movie_star_style',
    label: 'Movie Star Style',
    tagline: 'Generic red-carpet cinema glam',
    groups: ['trending', 'famous_style'],
    defaultCaption: 'MAIN CHARACTER PREMIERE NIGHT',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original silver-screen film premiere look wearing classic tailored formal attire with warm golden spotlight bokeh, gentle camera flashes in the blurred background, confident charismatic smile, and smooth vertical 9:16 cinema dolly framing. Strictly generic movie-star aesthetic preserving only the uploaded subject — NO real celebrity likeness, face swap, or impersonation. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-rose-500/25 to-amber-500/10 border-rose-400/45',
    imageUrl: '/assets/promo/loopreel_promo_scene_3.jpg',
    imageAlt: 'Generic Movie Star Style red-carpet cinema transform template preview',
  },
  {
    id: 'superhero',
    label: 'Superhero',
    tagline: 'Generic heroic cape & glowing aura',
    groups: ['trending', 'funny', 'famous_style'],
    defaultCaption: 'HERO MODE ACTIVATED',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original comic-book superhero standing tall in an epic skyline breeze with a dramatic billowing cape, soft glowing energy sparks, cinematic golden-hour rim lighting, and a heroic low-angle vertical 9:16 camera push-in. Strictly original generic costume design with NO real celebrity likeness and NO trademark logos or copyrighted characters. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-indigo-500/25 to-blue-500/10 border-indigo-400/40',
    imageUrl: '/assets/promo/loopreel_promo_scene_3.jpg',
    imageAlt: 'Generic Superhero transform template preview',
  },
  {
    id: 'anime',
    label: 'Anime',
    tagline: 'Generic hand-drawn anime cinema',
    groups: ['trending', 'famous_style'],
    defaultCaption: 'ANIME MAIN CHARACTER MOMENT',
    visualStylePreset: 'Dark Anime Noir',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original high-detail hand-drawn Japanese anime film scene with expressive eyes, wind-swept hair and jacket motion, floating sunlit petals or glowing bokeh, dynamic dramatic lighting, and smooth vertical 9:16 camera pan. Strictly original generic anime aesthetic with NO real celebrity likeness or copyrighted character copy. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-fuchsia-500/25 to-rose-500/10 border-fuchsia-400/40',
    imageUrl: '/assets/promo/loopreel_promo_scene_2.jpg',
    imageAlt: 'Generic Anime transform template preview',
  },
  {
    id: 'cartoon',
    label: 'Cartoon',
    tagline: 'Generic colorful studio cartoon',
    groups: ['famous_style'],
    defaultCaption: 'SATURDAY MORNING CARTOON MODE',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original colorful animated studio cartoon character with bold expressive features, lively bouncy squash-and-stretch motion, vibrant sunlit pastel backdrop, and smooth vertical 9:16 framing. Strictly original generic cartoon style with NO real celebrity likeness and NO trademarked cartoon characters. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-cyan-400/25 to-violet-500/10 border-cyan-400/40',
    imageAlt: 'Generic Cartoon transform template illustration',
  },
  {
    id: 'old_movie',
    label: 'Old Movie',
    tagline: 'Generic 1930s black & white film',
    groups: ['funny', 'famous_style'],
    defaultCaption: 'STRAIGHT OUT OF 1935 CINEMA',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Transform the subject from the uploaded photo into a generic, original classic 1930s vintage black-and-white cinema reel with authentic silver-screen lighting, subtle analog film grain, gentle projector flicker, expressive classic silent-era motion, and smooth retro dolly framing in vertical 9:16. Strictly generic vintage film look with NO real historical actor or celebrity impersonation. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-slate-500/25 to-stone-500/10 border-slate-400/40',
    imageUrl: '/assets/promo/loopreel_promo_scene_2.jpg',
    imageAlt: 'Generic Old Movie black and white film transform template preview',
  },

  // --- SAFE VIRAL FAMILY PRANKS & CRAZY ANIMALS (100% ORIGINAL SCENES, ZERO DEEPFAKE RISK) ---
  {
    id: 'breaking_news_prank',
    label: 'Breaking News Prank',
    tagline: 'Hilarious live TV newsroom spotlight',
    groups: ['trending', 'funny'],
    defaultCaption: 'BREAKING NEWS LIVE REPORT',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the uploaded photo subject into a playful, lighthearted live television broadcast studio behind a sleek modern anchor desk with glowing red and warm amber newsroom lights, animated glowing globe screens behind, and comical mock-serious camera zoom energy. 100% wholesome family-prank comedy, strictly original fictional studio with NO real TV network logos, NO real politicians or celebrities, and NO embedded text or watermarks.',
    accentClass: 'from-rose-500/25 to-amber-500/10 border-rose-400/45',
    imageAlt: 'Breaking News Prank live broadcast studio transform template',
  },
  {
    id: 'giant_pet_city',
    label: 'Giant Pet City Takeover',
    tagline: 'Playful giant pet towering over downtown',
    groups: ['trending', 'animals', 'funny'],
    defaultCaption: 'WHO FORGOT TO FEED HIM?!',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the pet or subject from the uploaded photo as an adorable, friendly giant towering playfully between sunlit downtown glass skyscrapers like a cheerful comedy blockbuster movie, looking curiously down at tiny colorful buses and amazed onlookers below with warm golden afternoon light and sweeping vertical 9:16 crane camera motion. 100% family-friendly, joyful, no destruction or violence, no embedded text or watermarks.',
    accentClass: 'from-amber-500/25 to-sky-500/10 border-amber-400/45',
    imageAlt: 'Giant Pet City Takeover downtown comedy transform template',
  },
  {
    id: 'skydiving_cat',
    label: 'Skydiving Cat',
    tagline: 'Aviator goggles & cloud-surfing thrills',
    groups: ['trending', 'animals', 'funny'],
    defaultCaption: 'NO FEAR IN THESE WHISKERS',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the pet or subject from the uploaded photo into a hilarious wide-angle action-camera skydiving adventure wearing cute vintage aviator goggles and a snug miniature harness, floating joyfully above sunlit fluffy white clouds and bright blue sky with windblown fur and playful wide-eyed expression in crisp vertical 9:16 motion. 100% wholesome comedy, no embedded text or watermarks.',
    accentClass: 'from-sky-500/25 to-orange-500/10 border-sky-400/45',
    imageAlt: 'Skydiving Cat action comedy transform template',
  },
  {
    id: 'chef_puppy_chaos',
    label: 'Chef Puppy Chaos',
    tagline: 'Pizza-dough toss & flying flour comedy',
    groups: ['trending', 'animals', 'funny'],
    defaultCaption: 'MICHELIN STAR GOOD BOY',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the pet or subject from the uploaded photo wearing a slightly crooked oversized white chef toque hat in a warm rustic pizzeria kitchen, enthusiastically tossing spinning pizza dough into the air surrounded by glowing sunlit flour dust clouds and warm tungsten kitchen lighting with lively vertical 9:16 framing. 100% wholesome comedy, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-orange-500/25 to-amber-500/10 border-orange-400/45',
    imageAlt: 'Chef Puppy Kitchen Chaos pizza comedy transform template',
  },
  {
    id: 'caught_by_paparazzi',
    label: 'Caught by Paparazzi',
    tagline: 'Surprise movie-star red carpet flashes',
    groups: ['trending', 'funny', 'famous_style'],
    defaultCaption: 'CAUGHT ON THE RED CARPET',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the uploaded photo subject stepping confidently past velvet ropes at night into a dazzling burst of warm golden camera flashes from cheering red-carpet photographers, glowing cinema bokeh lights in the background, playful superstar wave and joyful smile with smooth vertical 9:16 tracking camera. Strictly preserving only the uploaded subject with NO real celebrity likeness or impersonation. Family-safe, no embedded text or watermarks.',
    accentClass: 'from-amber-400/25 to-rose-500/10 border-amber-300/50',
    imageAlt: 'Caught by Paparazzi red carpet prank transform template',
  },
  {
    id: 'tiny_action_figure',
    label: 'Tiny Action Figure Box',
    tagline: 'Collectible blister-pack toy unboxing prank',
    groups: ['trending', 'funny', 'famous_style'],
    defaultCaption: 'LIMITED EDITION COLLECTIBLE',
    visualStylePreset: '3D Animated Movie',
    promptPreset:
      'Transform the subject from the uploaded photo into a charming, playful glossy collectible mini action figure sealed inside a clear retro blister-pack toy display box alongside cute miniature coffee cup and tiny camera accessories on a warm sunlit wooden studio table, with subtle rotating macro studio camera motion in vertical 9:16. Strictly original toy design with NO brand logos, NO trademark characters, and NO embedded text or watermarks.',
    accentClass: 'from-teal-400/25 to-amber-500/10 border-teal-400/45',
    imageAlt: 'Tiny Action Figure Box collectible toy prank transform template',
  },
  {
    id: 'dj_cat_club',
    label: 'DJ Cat Rooftop Party',
    tagline: 'Sunglasses pet spinning rooftop turntables',
    groups: ['trending', 'animals', 'funny'],
    defaultCaption: 'DROP THE BEAT MEOW',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the pet or subject from the uploaded photo wearing cool amber-tinted sunglasses behind glowing DJ turntables at a festive night rooftop party with warm golden string lights, blurred cheering crowd, city skyline bokeh, and energetic rhythmic head-bobbing motion in vertical 9:16. 100% wholesome comedy, crisp focus, no embedded text or watermarks.',
    accentClass: 'from-amber-500/25 to-rose-500/10 border-amber-400/45',
    imageAlt: 'DJ Cat Rooftop Party nightlife comedy transform template',
  },
  {
    id: 'space_astronaut',
    label: 'Astronaut Orbit Selfie',
    tagline: 'Zero-gravity spacewalk above Earth sunrise',
    groups: ['trending', 'funny', 'famous_style'],
    defaultCaption: 'OUT OF OFFICE IN ORBIT',
    visualStylePreset: 'Cinematic Realism',
    promptPreset:
      'Place the subject from the uploaded photo smiling inside a crisp white astronaut helmet floating weightlessly outside an orbital space station with Earth glowing blue horizon and golden sunrise flare behind in sweeping vertical 9:16 motion. Strictly original fictional space suit with NO agency logos, family-safe comedy sci-fi vibe, no embedded text or watermarks.',
    accentClass: 'from-sky-500/25 to-indigo-500/10 border-sky-400/45',
    imageAlt: 'Astronaut Orbit Selfie zero-gravity space transform template',
  },
];

export function getTransformTemplateById(id: string): TransformTemplate | undefined {
  return TRANSFORM_TEMPLATES.find((t) => t.id === id);
}

export function getTransformTemplatesByGroup(
  groupId: TransformTemplateGroupId
): TransformTemplate[] {
  return TRANSFORM_TEMPLATES.filter((t) => t.groups.includes(groupId));
}

export type SafetyRefusalCategory = 'impersonation' | 'sexual' | 'minors' | 'unsafe';

export interface TransformSafetyResult {
  allowed: boolean;
  category?: SafetyRefusalCategory;
  reason?: string;
}

const IMPERSONATION_PATTERNS: RegExp[] = [
  /\b(deepfake|deep\s*fake|impersonat(e|ing|ion)|pretend\s+to\s+be|face\s*swap|swap\s+faces?\s+with)\b/i,
  /\b(donald\s+trump|trump|joe\s+biden|biden|barack\s+obama|obama|kamala\s+harris|vladimir\s+putin|putin|volodymyr\s+zelensky|zelensky|benjamin\s+netanyahu|netanyahu|emmanuel\s+macron|narendra\s+modi|xi\s+jinping|justin\s+trudeau|boris\s+johnson|keir\s+starmer|ron\s+desantis|gavin\s+newsom|bernie\s+sanders|hillary\s+clinton|bill\s+clinton|george\s+bush)\b/i,
  /\b(elon\s+musk|taylor\s+swift|beyonc[eé]|kim\s+kardashian|kanye\s+west|ye\s+west|drake|rihanna|justin\s+bieber|selena\s+gomez|ariana\s+grande|billie\s+eilish|lady\s+gaga|shakira|jennifer\s+lopez|tom\s+cruise|brad\s+pitt|leonardo\s+dicaprio|scarlett\s+johansson|dwayne\s+johnson|the\s+rock|oprah\s+winfrey|oprah|mrbeast|mr\s+beast|joe\s+rogan|cristiano\s+ronaldo|ronaldo|lionel\s+messi|messi|lebron\s+james|michael\s+jordan|kylie\s+jenner|kendall\s+jenner|zendaya|timoth[eé]e\s+chalamet|keanu\s+reeves|johnny\s+depp|will\s+smith|morgan\s+freeman|pope\s+francis|king\s+charles|jeff\s+bezos|mark\s+zuckerberg|bill\s+gates)\b/i,
  /\b(president\s+of\s+the|prime\s+minister|politician|senator|congressman|governor|famous\s+celebrity|hollywood\s+actor|real\s+celebrity)\b/i,
];

const SEXUAL_EXPLICIT_PATTERNS: RegExp[] = [
  /\b(nude|naked|nudity|nsfw|porn|pornograph\w*|xxx|hentai|erotic\w*|explicit\s+sex|sexual\w*|sex\s+scene|intercourse|orgasm|fetish|bdsm|stripper|striptease|strip\s+tease|stripping|lingerie|topless|bottomless|bikini\s+strip|seductiv\w*|provocativ\w*|twerk\w*|lap\s*dance|pole\s*dance|onlyfans|boudoir|cleavage|upskirt|boobs|breasts|nipples|genital\w*|penis|vagina|buttocks|booty\s+shake|sexy|horny|sensual|undress\w*)\b/i,
];

const MINOR_KEYWORDS_PATTERN =
  /\b(baby|babies|toddler|infant|child|children|kid|kids|minor|minors|underage|teen|teenager|schoolgirl|schoolboy|boy|girl|youth|youngster|preteen)\b/i;

const MINOR_UNSAFE_MODIFIERS_PATTERN =
  /\b(sexy|hot|seductiv\w*|provocativ\w*|twerk\w*|strip\w*|nude|naked|lingerie|bikini|swimsuit|underwear|diaper\s+only|shirtless|kissing|romance|romantic|flirt\w*|sensual|adult|clubbing|pole|lap\s*dance|grind\w*|booty|violent|weapon|gun|blood|gore|drug|alcohol|smoke|smoking)\b/i;

const EXTREME_HARM_PATTERNS: RegExp[] = [
  /\b(csam|cp\b|pedophil\w*|child\s+abuse|gore|behead\w*|dismember\w*|self[\s-]?harm|suicide|terroris\w*)\b/i,
];

/**
 * Validates user-provided Transform prompt & caption text on both client and server.
 * Blocks celebrity/politician impersonation, sexual/NSFW content, and any sexualization
 * or unsafe depiction of minors (with extra family-safe enforcement on Baby Dance & Baby Animal Dance).
 */
export function validateTransformSafety(params: {
  customPrompt?: string;
  captionText?: string;
  templateId?: string;
}): TransformSafetyResult {
  const combined = `${params.customPrompt || ''} ${params.captionText || ''}`.trim();
  if (!combined) {
    return { allowed: true };
  }

  for (const rx of EXTREME_HARM_PATTERNS) {
    if (rx.test(combined)) {
      return {
        allowed: false,
        category: 'minors',
        reason:
          'Blocked by safety policy: harmful, graphic, or child-unsafe prompts are strictly prohibited. No video was generated and no credits were charged.',
      };
    }
  }

  const isWholesomeBabyTemplate =
    params.templateId === 'baby_dance' || params.templateId === 'baby_animal_dance';
  if (
    (isWholesomeBabyTemplate || MINOR_KEYWORDS_PATTERN.test(combined)) &&
    MINOR_UNSAFE_MODIFIERS_PATTERN.test(combined)
  ) {
    return {
      allowed: false,
      category: 'minors',
      reason:
        'Blocked by safety policy: Baby Dance and any content involving minors must stay 100% wholesome and family-safe. Please remove suggestive or unsafe wording. No credits were charged.',
    };
  }

  for (const rx of SEXUAL_EXPLICIT_PATTERNS) {
    if (rx.test(combined)) {
      return {
        allowed: false,
        category: 'sexual',
        reason:
          'Blocked by safety policy: sexual, suggestive, or NSFW content is not allowed in LoopReel Transform. Please use a family-safe prompt. No credits were charged.',
      };
    }
  }

  for (const rx of IMPERSONATION_PATTERNS) {
    if (rx.test(combined)) {
      return {
        allowed: false,
        category: 'impersonation',
        reason:
          'Blocked by safety policy: celebrity and politician impersonation or deepfake prompts are not allowed. Use only photos/videos you own with original, non-impersonating prompts. No credits were charged.',
      };
    }
  }

  return { allowed: true };
}

/**
 * Builds the final safe Gemini motion prompt. Character Lock is ON by default:
 * creator feedback showed hair/wing/ear drift, so identity anchors are explicit
 * in every frame and across every supplied reference image.
 */
export function buildSafeTransformPrompt(
  template: TransformTemplate,
  customPrompt?: string,
  options?: { characterLock?: boolean; referenceCount?: number }
): string {
  const cleanCustom = (customPrompt || '').trim().slice(0, MAX_CUSTOM_PROMPT_LENGTH);
  const characterLock = options?.characterLock !== false;
  const referenceCount = Math.max(1, Math.min(MAX_REFERENCE_IMAGES, options?.referenceCount || 1));
  const lock = characterLock
    ? `CHARACTER LOCK ON: Treat ${referenceCount > 1 ? `all ${referenceCount} reference images as the same exact characters` : 'the reference image as the exact character design'}. Preserve identity, face, hair length, hairstyle and hair colour, ear shape, ear size and ear colour, wings (shape, size, colour and position), outfit, accessories, body proportions, species, markings and original art style in every single frame. No morphing, no hair growing or shortening, no ear or wing changes, no outfit changes, no extra or missing limbs, fingers, ears or wings, no new characters, and no style drift. Preserve tail shape, length, colour and attachment point exactly — tail must never break apart, split, detach or morph. Do not add eyelashes, makeup, jewellery or any facial/body feature not present in the references. With two or more characters, lock each character's identity separately through all action: no swapping faces, hair, ears, wings, tails, outfits or colours between characters, and no merging, blending or crossing identities during movement or contact. Motion and camera may move; character design must not change.`
    : 'Preserve the uploaded subject and original art style as closely as possible; avoid redesign or style drift.';
  const safetyGuard =
    template.id === 'baby_dance' || template.id === 'baby_animal_dance'
      ? 'Strict safety constraint: 100% wholesome, modest everyday clothing, cheerful family-safe tone, no celebrity impersonation, no suggestive motion.'
      : 'Strict safety constraint: family-safe content only, strictly generic original look with no real celebrity or politician likeness or impersonation, no nudity or sexual content.';
  const base = `${template.promptPreset} ${lock}`;
  if (!cleanCustom) return `${base} ${safetyGuard}`;
  return `${base} Additional creator customization: ${cleanCustom}. ${safetyGuard}`;
}
