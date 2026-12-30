/**
 * Node-safe Viral Story Vault presets & 9:16 Art Styles (NO static image imports).
 * Safe to import from server.ts, lib/*, and browser bundles alike.
 */

export const VIRAL_SKIT_CREDITS_PER_SCENE = 25;

export type ViralArtStyleId =
  | 'modern-cartoon'
  | 'viral-pets'
  | 'realism'
  | '3d-pixar'
  | 'anime'
  | 'dark-fantasy'
  | 'lego'
  | 'ghibli'
  | 'creepy-comic'
  | 'mythology'
  | 'pixel-art';

export interface ViralArtStyle {
  id: ViralArtStyleId;
  label: string;
  labelEs?: string;
  tagline: string;
  taglineEs?: string;
  promptSuffix: string;
  recommendedForTrueAi: boolean;
}

export interface ViralSkitSceneTemplate {
  id: string;
  durationSec: number;
  transition: 'cut' | 'crossfade' | 'whip-pan';
  mediaType: 'video' | 'image';
  isTrueAiVideo: boolean;
  cameraMotion: 'slow-zoom-in' | 'slow-zoom-out' | 'pan-left' | 'pan-right' | 'handheld' | 'none';
  overlay: 'none' | 'rain' | 'rain-snow' | 'dust';
  promptNotes: string;
  sfxPrompt: string;
}

export interface ViralSkitTemplate {
  id: string;
  title: string;
  shortLabel: string;
  category?: 'animal-hero' | 'silent-skit' | 'apex-cinema';
  artStyleId: ViralArtStyleId;
  characterAnchor?: string;
  hookLine?: string;
  eraTag?: string;
  voiceoverEnabled: boolean;
  captionsEnabled: boolean;
  isTrueAiVideo: boolean;
  creditsPerScene: number;
  musicVolume: number;
  sfxPromptSummary: string;
  narrationScript?: string;
  scenes: ViralSkitSceneTemplate[];
}

export const VIRAL_ART_STYLES: ViralArtStyle[] = [
  {
    id: '3d-pixar',
    label: '3D Pixar',
    labelEs: '3D Pixar',
    tagline: 'Polished 3D Pixar/Disney feature animation',
    taglineEs: 'Animación 3D pulida estilo película Pixar/Disney',
    recommendedForTrueAi: true,
    promptSuffix: 'polished 3D Pixar/Disney-like animated feature film frame, soft rounded stylized characters with large expressive eyes, smooth subsurface skin and fur, detailed hair, warm cinematic lighting with gentle rim light, rich depth of field, premium family-animation quality, stylized animated characters only, no real-looking people, no photorealistic faces, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'modern-cartoon',
    label: 'Modern Cartoon',
    labelEs: 'Caricatura Moderna',
    tagline: 'Expressive cartoon faces · no real-looking people',
    taglineEs: 'Rostros caricaturescos expresivos · sin personas reales',
    recommendedForTrueAi: false,
    promptSuffix:
      'modern animated feature cartoon illustration, highly expressive cartoon faces, warm family-friendly lighting, crisp cel shading, vivid studio palette, stylized animated characters only, no real-looking people, no photorealistic faces, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'viral-pets',
    label: 'Viral Pets',
    labelEs: 'Mascotas Virales',
    tagline: 'Expressive comedic pet realism',
    taglineEs: 'Realismo cómico expresivo de mascotas',
    recommendedForTrueAi: true,
    promptSuffix:
      'ultra-cute photorealistic viral pet comedy cinematography, expressive animal eyes and paws, crisp natural motion, warm sunlit kitchen or cafe lighting, shallow depth of field, vertical 9:16 short video, no text, no captions, no watermarks.',
  },
  {
    id: 'realism',
    label: 'Realism',
    labelEs: 'Realismo 8K',
    tagline: '8K cinema live-action look',
    taglineEs: 'Estética cinematográfica realista en 8K',
    recommendedForTrueAi: true,
    promptSuffix:
      'hyper-realistic 8K IMAX cinema photography, dramatic golden-teal volumetric lighting, natural physics and textures, shallow depth of field, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'anime',
    label: 'Anime',
    labelEs: 'Anime',
    tagline: 'High-detail cinematic anime',
    taglineEs: 'Anime cinematográfico de alto detalle',
    recommendedForTrueAi: true,
    promptSuffix:
      'vibrant high-detail cinematic anime film frame, neon reflections, glowing sky, crisp studio cel shading, dynamic motion lines, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'dark-fantasy',
    label: 'Dark Fantasy',
    labelEs: 'Fantasía Oscura',
    tagline: 'Moody candlelit historical drama',
    taglineEs: 'Drama histórico sombrío a la luz de velas',
    recommendedForTrueAi: true,
    promptSuffix:
      'dark cinematic fantasy realism, moody chiaroscuro candlelight, ancient library and stone architecture, rich oil-painting color depth, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'lego',
    label: 'Lego',
    labelEs: 'Lego',
    tagline: 'Macro toy-brick miniature world',
    taglineEs: 'Mundo en miniatura de bloques de juguete',
    recommendedForTrueAi: false,
    promptSuffix:
      'vibrant macro studio photography of a colorful miniature interlocking toy-brick world, playful glossy plastic texture, shallow depth of field, crisp studio rim lighting, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'ghibli',
    label: 'Ghibli',
    labelEs: 'Ghibli',
    tagline: 'Lush hand-painted daylight world',
    taglineEs: 'Mundo pintado a mano lleno de luz natural',
    recommendedForTrueAi: false,
    promptSuffix:
      'lush hand-painted animated nature aesthetic, sunlit emerald meadows, towering golden cumulus clouds, shimmering water, cozy nostalgic daylight atmosphere, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'creepy-comic',
    label: 'Creepy Comic',
    labelEs: 'Cómic de Suspenso',
    tagline: 'Suspenseful crimson thriller art',
    taglineEs: 'Arte de suspenso en tonos carmesí',
    recommendedForTrueAi: false,
    promptSuffix:
      'dramatic suspense comic thriller still, rain-slicked reflections, eerie crimson and emerald moonlight contrast, swirling fog, high-contrast ink shadows, no gore, vertical 9:16, no text, no watermarks.',
  },
  {
    id: 'mythology',
    label: 'Mythology',
    labelEs: 'Mitología',
    tagline: 'Epic sunlit gods & temples',
    taglineEs: 'Dioses y templos épicos bajo el sol',
    recommendedForTrueAi: true,
    promptSuffix:
      'epic vibrant cinematic mythology art, towering sunlit marble temples, gleaming bronze accents, swirling golden embers, dramatic storm clouds, vertical 9:16, no text, no watermarks, no logos.',
  },
  {
    id: 'pixel-art',
    label: 'Pixel Art',
    labelEs: 'Pixel Art',
    tagline: 'Cozy 16-bit retro adventure',
    taglineEs: 'Aventura retro acogedora de 16 bits',
    recommendedForTrueAi: false,
    promptSuffix:
      'vibrant high-detail 16-bit cozy pixel art illustration, crisp pixel shading, glowing amber lanterns, neon-and-gold retro fantasy sky, indie game atmosphere, vertical 9:16, no text, no watermarks, no logos.',
  },
];

// Helper injects the exact locked characterAnchor into EVERY scene for consistent 3D Pixar identity
function buildHeroScenes(
  prefix: string,
  characterAnchor: string,
  beats: Array<{
    action: string;
    motion?: ViralSkitSceneTemplate['cameraMotion'];
    overlay?: ViralSkitSceneTemplate['overlay'];
    sfx: string;
  }>
): ViralSkitSceneTemplate[] {
  return beats.map((beat, idx) => ({
    id: `${prefix}-${idx + 1}`,
    durationSec: 5.5,
    transition: idx === 0 ? 'cut' : 'crossfade',
    mediaType: 'image',
    isTrueAiVideo: false,
    cameraMotion:
      beat.motion ||
      (idx % 3 === 0 ? 'slow-zoom-in' : idx % 3 === 1 ? 'pan-right' : 'slow-zoom-out'),
    overlay: beat.overlay || 'none',
    promptNotes: `CHARACTER: ${characterAnchor}. SCENE: ${beat.action}. Vibrant glossy 3D Pixar animated feature film style, warm volumetric lighting, shallow depth of field, vertical 9:16, no text, no watermarks.`,
    sfxPrompt: beat.sfx,
  }));
}

/**
 * Tab A: 8 Complete, Ready-to-Generate True Animal Hero Presets (3D Pixar • Voice + Purple Pill Karaoke Captions)
 */
export const TRUE_ANIMAL_HERO_PRESETS: ViralSkitTemplate[] = [
  {
    id: 'hero-mayor-stubbs',
    title: 'Mayor Stubbs',
    shortLabel: 'Mayor Stubbs',
    category: 'animal-hero',
    eraTag: '1997–2017 · Alaska',
    artStyleId: '3d-pixar',
    characterAnchor:
      'chubby ginger-orange bobtail tabby cat with big emerald eyes, white fluffy chin, tiny crooked tail, wearing a neat crimson silk bow tie',
    hookLine:
      'Did you know an entire town in Alaska fired every human politician and elected an orange cat as mayor for 20 years?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Cozy wooden bell chime, gentle snow wind, cheerful purr, soft acoustic guitar',
    narrationScript:
      "Did you know an entire town in Alaska fired every human politician and elected an orange cat as mayor for 20 years? In 1997, tiny Talkeetna was fed up with boring candidates. Then a bobtail orange kitten named Stubbs strolled into the general store and stole every heart. Folks wrote his name on ballots—and he won by a landslide. His office? A sunny wooden counter beside the register. His favorite afternoon policy? Drinking water with a pinch of catnip from a fancy glass. Tourists flew across the world just to shake a tiny furry paw. For twenty snowy winters, he kept the town smiling without raising a single tax. Talkeetna proves the best leaders never need to speak a word. That's how a stray orange cat ruled Alaska for twenty unforgettable years.",
    scenes: buildHeroScenes(
      'stubbs',
      'chubby ginger-orange bobtail tabby cat with big emerald eyes, white fluffy chin, tiny crooked tail, wearing a neat crimson silk bow tie',
      [
        { action: 'sitting proudly on a snowy Alaskan wooden town hall porch under warm golden twilight lanterns', overlay: 'rain-snow', sfx: 'Gentle winter wind, cozy chime.' },
        { action: 'curious kitten wandering into a bustling vintage timber general store filled with friendly smiling townspeople', sfx: 'Shop door bell jingle.' },
        { action: 'perched cheerfully atop a wooden ballot box as smiling townsfolk drop folded paper votes inside', sfx: 'Soft paper rustle, warm chuckle.' },
        { action: 'wearing a tiny ceremonial golden sash beside an old-fashioned brass desk bell on a sunny wooden counter', sfx: 'Crisp little bell ding.' },
        { action: 'sipping playfully from a fancy clear glass with a green catnip leaf in glowing morning sunlight', sfx: 'Gentle lapping water sound.' },
        { action: 'surrounded by amazed tourists snapping vintage cameras outside the charming snow-dusted town sign', sfx: 'Soft camera shutter clicks.' },
        { action: 'napping peacefully in a warm window sunbeam while snowflakes drift past misty Alaskan mountain peaks', overlay: 'rain-snow', sfx: 'Cozy soft cat purr.' },
        { action: 'trotting calmly down a sunlit main street greeting a smiling postman and cheerful kids', sfx: 'Light footsteps, bright birdsong.' },
        { action: 'sitting beside a warm glowing fireplace on a velvet cushion watching northern lights shimmer outside', sfx: 'Crackling hearth, ethereal shimmer.' },
        { action: 'gazing nobly toward the snowy horizon on the porch at sunrise, echoing his first day as mayor', sfx: 'Uplifting acoustic finale chord.' },
      ]
    ),
  },
  {
    id: 'hero-wojtek-bear',
    title: 'Wojtek the Soldier Bear',
    shortLabel: 'Wojtek Bear',
    category: 'animal-hero',
    eraTag: '1942–1945 · WWII',
    artStyleId: '3d-pixar',
    characterAnchor:
      'warm cinnamon-brown Syrian bear cub grown sturdy and gentle, expressive amber eyes, round fuzzy ears, wearing a woven olive-green wool scarf',
    hookLine:
      'Did you know an orphaned bear cub was officially enlisted in the army—and carried heavy crates in battle to save his friends?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Warm desert breeze, marching boots, wooden crate thud, uplifting brass swell',
    narrationScript:
      "Did you know an orphaned bear cub was officially enlisted in the army—and carried heavy crates in battle to save his friends? In 1942, tired soldiers crossing the Persian mountains found a tiny hungry bear cub alone. They fed him warm milk from an empty bottle and named him Wojtek. He grew up riding in the back of supply trucks, wrestling playfully with the crew. When ships sailed for Europe, pets weren't allowed—so the soldiers gave him a real rank, paybook, and service number. On the steep rocky ridges of Monte Cassino, Wojtek watched his friends struggling with heavy wooden crates. Without being told, he rose onto two feet, wrapped his arms around a box, and marched up the mountain. He never dropped a single crate. His unit even painted him on their official badge. Because sometimes the bravest soldier in the squad has four giant paws.",
    scenes: buildHeroScenes(
      'wojtek',
      'warm cinnamon-brown Syrian bear cub grown sturdy and gentle, expressive amber eyes, round fuzzy ears, wearing a woven olive-green wool scarf',
      [
        { action: 'standing tall on a sunlit misty mountain ridge looking determinedly over a valley below at golden dawn', overlay: 'dust', sfx: 'Warm sweeping mountain wind.' },
        { action: 'tiny sad bear cub sitting beside a woven basket in dusty golden mountain twilight before friendly boots approach', sfx: 'Soft footsteps on gravel.' },
        { action: 'being gently fed warm milk from a glass bottle by a kind smiling soldier beside a glowing campfire', sfx: 'Gentle fire crackle.' },
        { action: 'cheerfully riding in the back of an open canvas vintage truck watching desert hills roll by', sfx: 'Rhythmic vintage engine hum.' },
        { action: 'playfully wrestling with laughing crewmen on a grassy camp meadow under bright afternoon clouds', sfx: 'Cheerful distant laughter.' },
        { action: 'standing at attention beside a harbor gangplank wearing his scarf while a proud officer holds an official paper scroll', sfx: 'Harbor seagulls, paper stamp.' },
        { action: 'watching tired friends struggle up a steep rocky path carrying heavy wooden supply crates at sunset', overlay: 'dust', sfx: 'Gravel crunch, tense strings.' },
        { action: 'lifting a heavy wooden supply crate securely in both paws and striding heroically up the glowing mountain trail', sfx: 'Determined footsteps, rising brass.' },
        { action: 'resting proudly beside a painted emblem banner showing a bear carrying a crate while teammates cheer warmly', sfx: 'Warm applause and cheers.' },
        { action: 'gazing peacefully over green sunlit hills from the top of the ridge, echoing the heroic sunrise opening', sfx: 'Tender orchestral resolution.' },
      ]
    ),
  },
  {
    id: 'hero-sergeant-stubby',
    title: 'Sergeant Stubby',
    shortLabel: 'Sgt. Stubby',
    category: 'animal-hero',
    eraTag: '1917–1926 · WWI',
    artStyleId: '3d-pixar',
    characterAnchor:
      'compact brindle-brown-and-white terrier mix with floppy alert ears, glossy dark hazel eyes, white chest patch, wearing a tailored olive wool blanket coat with small golden pins',
    hookLine:
      'Did you know a stray dog snuck onto a military ship in a canvas bag—and became the most decorated war dog in history?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Harbor foghorn, bugle note, crisp paw salute, cheering parade crowd',
    narrationScript:
      "Did you know a stray dog snuck onto a military ship in a canvas bag—and became the most decorated war dog in history? In 1917, a scruffy stray terrier trotted onto a training field and begged a young soldier for food. He even learned to raise his right paw in a crisp little salute. When orders came to sail overseas, the soldier tucked Stubby inside his heavy wool coat and tiptoed up the ramp. Across the ocean, Stubby's sensitive nose smelled invisible gas clouds long before any human could. He barked urgently through the fog, waking his sleeping friends in time to reach safety. He comforted frightened scouts and stood guard all night long without complaining. After the war, presidents invited him to the White House and crowds threw confetti in the streets. He had no papers and no home—just a loyal heart that refused to leave his friends behind.",
    scenes: buildHeroScenes(
      'stubby',
      'compact brindle-brown-and-white terrier mix with floppy alert ears, glossy dark hazel eyes, white chest patch, wearing a tailored olive wool blanket coat with small golden pins',
      [
        { action: 'standing heroically on a sunlit grassy parade podium with golden confetti drifting around his small decorated wool coat', overlay: 'dust', sfx: 'Warm cheering crowd shimmer.' },
        { action: 'tiny hungry stray terrier peering hopefully at marching boots across a sunny college field', sfx: 'Gentle breeze, soft bark.' },
        { action: 'sitting neatly upright raising one white front paw in an adorable crisp salute while smiling soldiers clap', sfx: 'Playful bugle chirp.' },
        { action: 'peeking bright eyes happily out of a soldier’s folded heavy overcoat on a misty wooden ship deck', sfx: 'Soft harbor waves, foghorn.' },
        { action: 'ears perked alertly sniffing glowing yellow-green mist rolling slowly over a lantern-lit trench wall at night', sfx: 'Low tense wind.' },
        { action: 'racing urgently through dim corridors barking bravely to wake sleeping silhouettes who reach safely for masks', sfx: 'Urgent bark echo.' },
        { action: 'curled protectively beside a weary soldier holding a glowing brass flashlight under starry night skies', sfx: 'Calm night crickets.' },
        { action: 'walking proudly across a grand sunlit stone staircase greeting a smiling dignified leader in a dark suit', sfx: 'Gentle dignified piano.' },
        { action: 'leading a joyous hometown parade under colorful floating ticker-tape ribbons and sunlit banners', sfx: 'Warm brass fanfare.' },
        { action: 'raising his crisp little paw salute one final time bathed in golden sunset rays, echoing the opening triumph', sfx: 'Heartwarming string chord.' },
      ]
    ),
  },
  {
    id: 'hero-cher-ami',
    title: 'Cher Ami',
    shortLabel: 'Cher Ami',
    category: 'animal-hero',
    eraTag: '1918 · France',
    artStyleId: '3d-pixar',
    characterAnchor:
      'sleek pearl-blue-and-slate homing pigeon with iridescent emerald-violet neck feathers, bright determined amber eyes, small brass cylindrical message capsule tied neatly to her leg',
    hookLine:
      'Did you know a single tiny pigeon flew 25 miles through a raging storm of smoke and saved 194 trapped soldiers?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Wing flutter whoosh, whistling sky wind, quiet paper unroll, triumphant strings',
    narrationScript:
      "Did you know a single tiny pigeon flew 25 miles through a raging storm of smoke and saved 194 trapped soldiers? In October 1918, a battalion found itself surrounded inside a dense forest valley with zero radios working. Every runner they sent out was turned back. Their very last hope was a small blue-gray pigeon named Cher Ami. With trembling hands, the commander slid a tiny handwritten plea into the brass tube on her leg and tossed her into the clouds. Thick gray smoke swirled around her wings, pushing her down again and again. Still, she climbed above the trees, guided by pure instinct and heart. Twenty-five minutes later, exhausted and dusty, she fluttered straight into headquarters. The moment they read her message, help rushed to the valley and 194 lives returned home. Sometimes the smallest wings carry the biggest miracle.",
    scenes: buildHeroScenes(
      'cherami',
      'sleek pearl-blue-and-slate homing pigeon with iridescent emerald-violet neck feathers, bright determined amber eyes, small brass cylindrical message capsule tied neatly to her leg',
      [
        { action: 'soaring gracefully through dramatic sunlit golden clouds high above a vast misty emerald forest valley', overlay: 'dust', sfx: 'Gentle soaring wind.' },
        { action: 'sheltered inside a quiet misty forest hollow surrounded by worried tired silhouettes holding broken radio wires', sfx: 'Soft dripping leaves.' },
        { action: 'perched gently in warm cupped hands as a hopeful commander fastens the gleaming brass message capsule to her leg', sfx: 'Tiny metallic click.' },
        { action: 'launching skyward from a sunlit clearing with powerful fluttering wings scattering golden pine needles', sfx: 'Crisp fluttering wingbeats.' },
        { action: 'battling determinedly through swirling gray fog banks and flashing amber clouds in intense diagonal flight', sfx: 'Rushing sky wind.' },
        { action: 'dipping near the treetops then rising courageously toward a glowing break of sunlit blue sky', sfx: 'Soaring cello swell.' },
        { action: 'gliding exhausted over rolling French stone rooftops lit by warm late-afternoon sunshine', sfx: 'Soft distant bell chime.' },
        { action: 'landing softly on the wooden ledge of a glowing lantern-lit command loft where eager hands gently greet her', sfx: 'Light wooden tap.' },
        { action: 'watching quietly from a cozy straw nest as headquarters soldiers unroll the tiny paper note with relieved smiles', sfx: 'Crisp paper unroll.' },
        { action: 'perched proudly against golden dawn rays above the peaceful green valley, echoing her miraculous opening flight', sfx: 'Luminous orchestral resolve.' },
      ]
    ),
  },
  {
    id: 'hero-togo-sled-dog',
    title: 'Togo the Sled Dog',
    shortLabel: 'Togo Sled Dog',
    category: 'animal-hero',
    eraTag: '1925 · Alaska',
    artStyleId: '3d-pixar',
    characterAnchor:
      'athletic silver-black-and-cream Siberian husky lead dog with piercing icy-blue eyes, feathery curled tail, frosted muzzle, wearing a sturdy chestnut leather sled harness',
    hookLine:
      'Did you know the world gave all the credit to Balto—even though a 12-year-old husky named Togo ran the longest, deadliest miles?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Howling arctic blizzard, cracking lake ice, sled runners zipping, warm hearth crackle',
    narrationScript:
      "Did you know the world gave all the credit to Balto—even though a 12-year-old husky named Togo ran the longest, deadliest miles? In winter 1925, a deadly illness swept through isolated Nome, Alaska, trapped behind a fierce blizzard. Planes couldn't fly—only dog teams could carry the lifesaving medicine across 674 frozen miles. While most teams ran 30 to 50 miles, twelve-year-old Togo led his team across 260 brutal miles. When thick fog erased the trail, Togo trusted his nose and kept going at minus fifty degrees. Across the frozen bay, the ice groaned and cracked behind the wooden sled—and Togo leaped wide across the dark water to pull everyone safe. Exhausted, he handed the crate to the next relay, who passed it to Balto for the final sprint. Statues praised the finish line, yet the town never forgot who conquered the storm. Togo proved true heroes run for love, not headlines.",
    scenes: buildHeroScenes(
      'togo',
      'athletic silver-black-and-cream Siberian husky lead dog with piercing icy-blue eyes, feathery curled tail, frosted muzzle, wearing a sturdy chestnut leather sled harness',
      [
        { action: 'standing powerfully on a snowy cliff overlooking glowing aurora-lit Alaskan wilderness at blue twilight', overlay: 'rain-snow', sfx: 'Arctic wind shimmer.' },
        { action: 'snowbound wooden coastal village with glowing amber windows under swirling winter storm clouds', overlay: 'rain-snow', sfx: 'Howling distant blizzard.' },
        { action: 'leaning eagerly into his leather harness beside a glowing oil lantern as the wooden crate is strapped tightly to the sled', sfx: 'Leather creak, eager pant.' },
        { action: 'charging steadily forward through blinding waist-deep snowdrifts pulling his glowing headlamp sled team', overlay: 'rain-snow', sfx: 'Rhythmic snow crunch.' },
        { action: 'pausing carefully ears forward sniffing faint icy tracks under swirling white mountain fog', sfx: 'Soft wind whistle.' },
        { action: 'leaping heroically across a narrow widening crack in glistening blue bay ice pulling the wooden sled safely across', overlay: 'rain-snow', sfx: 'Dramatic echoing ice crack.' },
        { action: 'running relentlessly beneath glowing emerald-and-violet northern lights across endless shimmering snowfields', sfx: 'Ethereal orchestral pulse.' },
        { action: 'reaching a glowing cabin checkpoint steaming with frost as the medicine crate is passed to a fresh waiting relay team', sfx: 'Cheerful urgent shout.' },
        { action: 'curled warmly beside a blazing stone fireplace while his grateful musher gently rests a hand on his frosted head', sfx: 'Crackling fire, soft sigh.' },
        { action: 'gazing calmly across peaceful sunlit snow peaks at golden dawn, echoing the legendary opening horizon', overlay: 'rain-snow', sfx: 'Soaring heartfelt finale.' },
      ]
    ),
  },
  {
    id: 'hero-hachiko',
    title: 'Hachiko',
    shortLabel: 'Hachiko',
    category: 'animal-hero',
    eraTag: '1924–1935 · Japan',
    artStyleId: '3d-pixar',
    characterAnchor:
      'fluffy golden-cream Japanese Akita dog with warm soulful brown eyes, thick curled tail, triangular soft ears, wearing a classic burgundy woven leather collar with a tiny brass bell',
    hookLine:
      'Did you know a loyal dog walked to the exact same train station every afternoon for nine years—waiting for a friend who never returned?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Train whistle, soft cherry blossoms breeze, gentle piano melody, station bell',
    narrationScript:
      "Did you know a loyal dog walked to the exact same train station every afternoon for nine years—waiting for a friend who never returned? Every morning in Tokyo, golden Akita Hachiko walked his professor to Shibuya Station. And every evening at five o'clock sharp, Hachiko sat by the ticket gate watching the crowd until his best friend appeared. Then one spring afternoon, the train pulled in—and the professor never stepped off. Nobody could explain it to Hachiko, so the next day at five o'clock, he came back. Through falling pink cherry blossoms, pouring summer rain, and quiet winter snow, he kept his promise. Commuters started bringing warm treats and pausing to pet his golden head. Nine years later, Japan honored him with a bronze statue right where he sat. Some friendships never end when the train stops running—they wait forever.",
    scenes: buildHeroScenes(
      'hachiko',
      'fluffy golden-cream Japanese Akita dog with warm soulful brown eyes, thick curled tail, triangular soft ears, wearing a classic burgundy woven leather collar with a tiny brass bell',
      [
        { action: 'sitting patiently on sunlit stone steps outside a vintage wooden Tokyo train station as pink cherry petals drift past', overlay: 'dust', sfx: 'Gentle spring breeze, distant bell.' },
        { action: 'trotting joyfully beside a smiling bespectacled professor walking down a lantern-lit cobblestone street at morning', sfx: 'Happy footsteps, birdsong.' },
        { action: 'wagging his thick curled tail excitedly at the evening ticket gate as the smiling professor kneels for a warm hug', sfx: 'Train chime, happy bark.' },
        { action: 'waiting intently ears forward as passengers exit an empty vintage green evening train fading into warm twilight mist', sfx: 'Hollow train whistle.' },
        { action: 'sitting alone beneath a glowing golden streetlamp during soft pouring evening rain reflecting city puddles', overlay: 'rain', sfx: 'Gentle steady rain patter.' },
        { action: 'calmly keeping watch beneath drifting pink cherry blossom trees across bright sunlit spring crowds', overlay: 'dust', sfx: 'Soft wistful piano note.' },
        { action: 'curled neatly in light falling winter snow outside the station while a warm scarf is gently draped near him', overlay: 'rain-snow', sfx: 'Quiet snowy hush.' },
        { action: 'smiling softly as friendly commuters kneel down to offer a warm rice snack and gentle head pats', sfx: 'Soft friendly murmurs.' },
        { action: 'a gleaming sunlit bronze statue of the faithful Akita surrounded by fresh flowers and admiring families', sfx: 'Warm emotional string swell.' },
        { action: 'sitting serenely in warm golden sunset light at the station steps echoing his eternal promise from Scene 1', overlay: 'dust', sfx: 'Tender piano resolution.' },
      ]
    ),
  },
  {
    id: 'hero-unsinkable-sam',
    title: 'Unsinkable Sam',
    shortLabel: 'Unsinkable Sam',
    category: 'animal-hero',
    eraTag: '1941 · North Atlantic',
    artStyleId: '3d-pixar',
    characterAnchor:
      'sleek black-and-white tuxedo cat with bright golden-amber eyes, crisp white chest bib, four white paws, wearing a miniature navy-blue sailor collar with a tiny brass anchor charm',
    hookLine:
      'Did you know one fearless tuxedo cat survived three different shipwrecked vessels—and calmly floated to safety on a wooden plank?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Rolling ocean waves, ship brass bell, gentle cat meow, cozy harbor seagulls',
    narrationScript:
      "Did you know one fearless tuxedo cat survived three different shipwrecked vessels—and calmly floated to safety on a wooden plank? In 1941, a black-and-white cat began his voyage on the stormy North Atlantic. When disaster struck and the great ship disappeared beneath the waves, sailors spotted two wide amber eyes floating calmly on a wooden board. They scooped him aboard their rescue vessel and nicknamed him Oscar. Months later, a second ship went down—and once again, sailors pulled the unbothered cat from the sea, dry as ever in spirit. When even a third vessel was struck near Gibraltar, the crew officially retired him from the ocean. They renamed him Unsinkable Sam and sent him to a sunny governor's house on shore. He spent the rest of his days napping beside warm harbor windows. Nine lives? Sam probably still had six to spare.",
    scenes: buildHeroScenes(
      'sam',
      'sleek black-and-white tuxedo cat with bright golden-amber eyes, crisp white chest bib, four white paws, wearing a miniature navy-blue sailor collar with a tiny brass anchor charm',
      [
        { action: 'sitting proudly on a sunlit wooden harbor railing gazing over shimmering ocean waves wearing his tiny sailor collar', overlay: 'dust', sfx: 'Gentle sea breeze, seagulls.' },
        { action: 'prowling curiously across polished brass-railed ship decks beneath dramatic sunset clouds over the Atlantic', sfx: 'Ship creak, ocean swell.' },
        { action: 'floating unbothered and alert perched neatly atop a drifting wooden plank across glistening blue twilight waves', sfx: 'Rolling gentle water splashes.' },
        { action: 'being gently lifted out of the sea into warm woolen blankets by amazed smiling rescue sailors', sfx: 'Soft towel wrap, warm meow.' },
        { action: 'napping soundly on coiled rope beside a glowing brass ship lantern during calm starry night watch', sfx: 'Quiet sea lullaby.' },
        { action: 'balancing gracefully atop a floating life buoy at golden dawn waving one white paw toward an approaching boat', sfx: 'Distant ship bell chime.' },
        { action: 'shaking droplets dramatically off his sleek tuxedo fur on a sunlit Mediterranean stone dock in Gibraltar', sfx: 'Playful wet fur shake.' },
        { action: 'receiving a whimsical miniature parchment retirement pass from a grinning captain under sunny palm trees', sfx: 'Cheerful chuckles, harbor bell.' },
        { action: 'curled luxuriously on a velvet cushion inside a warm sunlit seaside manor window watching peaceful sailboats glide by', sfx: 'Cozy purr, calm surf.' },
        { action: 'gazing boldly back over the calm golden ocean railing echoing his legendary opening pose', sfx: 'Light playful orchestral finish.' },
      ]
    ),
  },
  {
    id: 'hero-barry-rescue-dog',
    title: 'Barry the Rescue Dog',
    shortLabel: 'Barry Rescue',
    category: 'animal-hero',
    eraTag: '1800–1814 · Swiss Alps',
    artStyleId: '3d-pixar',
    characterAnchor:
      'gentle giant mahogany-red-and-white St. Bernard dog with soulful dark eyes, broad fluffy paws, long soft ears, wearing a classic wide leather collar with a tiny vintage brass bell',
    hookLine:
      'Did you know one giant gentle St. Bernard braved freezing Alpine avalanches and rescued more than 40 lost travelers?',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: 'Alpine blizzard wind, deep gentle bark, tiny brass collar bell, warm crackling hearth',
    narrationScript:
      "Did you know one giant gentle St. Bernard braved freezing Alpine avalanches and rescued more than 40 lost travelers? Two hundred years ago, the snowy Great St. Bernard Pass was the most dangerous mountain trail in Europe. Storms buried travelers without warning in total whiteout darkness. At a stone monastery near the summit lived a giant red-and-white dog named Barry. Every time a blizzard roared, Barry bounded eagerly into the snowdrifts ahead of the monks. His extraordinary nose found lost travelers hidden beneath six feet of snow. Once, Barry discovered a tiny shivering boy fast asleep in an icy cave. Barry warmed the child with his thick fur, gently licked his face awake, and carried him piggyback all the way to the glowing monastery door. Over twelve snowy winters, Barry saved more than forty lives. Because true courage is always measured by how gently you carry others home.",
    scenes: buildHeroScenes(
      'barry',
      'gentle giant mahogany-red-and-white St. Bernard dog with soulful dark eyes, broad fluffy paws, long soft ears, wearing a classic wide leather collar with a tiny vintage brass bell',
      [
        { action: 'standing nobly atop a sunlit snowy Swiss Alpine ridge overlooking towering glowing mountain peaks and misty valleys', overlay: 'rain-snow', sfx: 'Crisp Alpine breeze, gentle bell.' },
        { action: 'a stone monastery glowing with warm amber windows perched high along a steep winding winter mountain pass', overlay: 'rain-snow', sfx: 'Howling mountain storm.' },
        { action: 'leaping eagerly out through heavy wooden monastery doors beside lantern-carrying monks stepping into swirling snow', overlay: 'rain-snow', sfx: 'Door thud, eager soft bark.' },
        { action: 'bounding steadily across towering shimmering white snowdrifts nose lowered intently searching for lost tracks', overlay: 'rain-snow', sfx: 'Deep crunching snow.' },
        { action: 'brushing fresh powder excitedly away from a glowing blue ice alcove revealing a shivering child huddled inside', sfx: 'Soft brushing snow, hopeful chime.' },
        { action: 'curling his huge warm fluffy body gently around the tiny grateful child to shield them from the howling wind', sfx: 'Gentle warm lullaby note.' },
        { action: 'steadily carrying the smiling bundled child piggyback down a glowing lantern-lit mountain path toward the abbey', overlay: 'rain-snow', sfx: 'Steady footsteps, tiny brass bell.' },
        { action: 'arriving triumphantly at the bright warm wooden doorway as relieved monks rush forward waving blankets', sfx: 'Warm joyful voices.' },
        { action: 'resting peacefully beside a crackling stone fireplace as the rescued child gently hugs his broad fluffy neck', sfx: 'Hearth crackle, peaceful sigh.' },
        { action: 'gazing warmly out over the golden sunlit Swiss Alps at sunrise, echoing his heroic opening watch', overlay: 'rain-snow', sfx: 'Uplifting orchestral chord.' },
      ]
    ),
  },
];

/**
 * Tab B: 6 Complete 2-Scene Silent Slapstick Pet Skits (Viral Pets • True AI Video • 25 cr/scene • VO/Captions OFF)
 */
export const VIRAL_SKIT_TEMPLATES: ViralSkitTemplate[] = [
  {
    id: 'kitten-spaghetti-fail',
    title: 'Kitten Spaghetti Fail',
    shortLabel: 'Kitten Spaghetti',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Fluffy orange tabby kitten wearing a slightly oversized crisp white chef hat',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Slurping noodles, tiny meow, comedic bowl clatter, wet tomato splat',
    scenes: [
      {
        id: 'skit-spaghetti-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Fluffy orange kitten in a tiny white chef hat standing proudly beside a steaming bowl of spaghetti on a warm sunlit wooden kitchen counter, grabbing a single long noodle with both paws and pulling intently, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Gentle kitchen ambience, comical noodle stretching squeak, soft excited kitten chirp, zero spoken words.',
      },
      {
        id: 'skit-spaghetti-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Comedic slapstick payoff: the spaghetti bowl tips sideways in slow motion, golden noodles and tiny drops of tomato sauce splash harmlessly around the shocked wide-eyed orange kitten sitting tangled in noodles wearing a crooked chef hat, playful comedic reaction, vertical 9:16, no text.',
        sfxPrompt:
          'Comedic slide whistle, ceramic bowl wobble clatter, playful wet noodle splat, startled cute meow, zero spoken dialogue.',
      },
    ],
  },
  {
    id: 'flour-bakery-disaster',
    title: 'Flour Bakery Disaster',
    shortLabel: 'Flour Bakery',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Adorable golden retriever puppy wearing a tiny cream linen baker apron',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Mixer whirr, paper bag pop, dramatic flour poof, tiny dog sneeze',
    scenes: [
      {
        id: 'skit-bakery-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Adorable golden retriever puppy wearing a tiny baker apron peering curiously over a rustic bakery counter right at a towering paper bag of white flour next to a spinning stand mixer, paws inching closer playfully, warm morning sunlight, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Soft humming stand mixer, light wooden counter tap, tiny curious puppy sniff, crinkled paper bag rustle, zero spoken words.',
      },
      {
        id: 'skit-bakery-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Comedic slapstick explosion: the flour bag bursts into a giant sparkling cloud of white baking flour in golden sunlight, turning the golden retriever puppy completely white like a fluffy ghost with wide blinking eyes and a tiny sneeze puffing more flour into the air, vertical 9:16, no text.',
        sfxPrompt:
          'Comedic paper bag pop, soft dramatic whoosh poof, brief quiet pause, adorable tiny puppy sneeze, gentle giggling percussion sting, zero spoken dialogue.',
      },
    ],
  },
  {
    id: 'dog-barista-foam-fail',
    title: 'Dog Barista Foam Fail',
    shortLabel: 'Dog Barista',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Focused fluffy Pembroke Welsh corgi wearing a forest-green barista apron',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Espresso steam hiss, rapid bubbling milk foam, comedic foam overflow, happy bark',
    scenes: [
      {
        id: 'skit-barista-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Focused fluffy corgi wearing a green barista apron standing behind a cozy sunlit coffee bar, confidently tapping the espresso steam wand lever while holding a shiny steel milk pitcher, ears perked straight up, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Cozy cafe clinks, sharp espresso machine hiss building louder, vibrating milk pitcher hum, zero spoken words.',
      },
      {
        id: 'skit-barista-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Hilarious slapstick payoff: a giant fluffy mountain of white latte foam erupts gracefully out of the pitcher, plopping a huge whipped mustache and foam hat right onto the startled corgi’s snout and ears while it blinks proudly in the warm cafe light, vertical 9:16, no text.',
        sfxPrompt:
          'Bubbly foam volcano rumble, comedic soft plop splat, squeaky cafe counter wipe, proud tiny happy bark, zero spoken dialogue.',
      },
    ],
  },
  {
    id: 'cat-dj-turntable-fail',
    title: 'Cat DJ Turntable Fail',
    shortLabel: 'Cat DJ Fail',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Cool chubby gray British Shorthair cat wearing oversized neon-rimmed DJ headphones',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Vinyl record scratch, upbeat bass buildup, goofy fast spin whine, tiny surprised meow',
    scenes: [
      {
        id: 'skit-dj-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Cool chubby gray British Shorthair cat wearing oversized headphones bobbing its head behind a glowing neon DJ booth, gently resting one fluffy paw on a spinning black vinyl turntable building up the beat, colorful club rim lighting, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Pumping low-key beat buildup, rhythmic vinyl scratch, crowd hype hum, zero spoken words.',
      },
      {
        id: 'skit-dj-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Comedic slapstick payoff: the turntable kicks into turbo speed, spinning the startled wide-eyed gray cat smoothly around like a fluffy carousel while its headphones bounce crookedly off one ear into sparkling confetti lights, vertical 9:16, no text.',
        sfxPrompt:
          'Dramatic record needle rip scratch, goofy cartoon turbine spin whine, springy boing, surprised cute meow, zero spoken dialogue.',
      },
    ],
  },
  {
    id: 'panda-sushi-chef',
    title: 'Panda Sushi Chef',
    shortLabel: 'Panda Sushi',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Chubby adorable baby giant panda wearing a crisp white sushi headband (hachimaki)',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Wooden chopstick clack, sticky rice squish, comical bouncing sushi roll, joyful panda squeak',
    scenes: [
      {
        id: 'skit-sushi-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Chubby adorable baby giant panda wearing a crisp white sushi headband concentrating intensely behind a warm sunlit bamboo sushi bar, carefully squeezing a giant oversized bamboo mat packed with fluffy white rice and bright orange salmon, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Crisp wooden bamboo mat roll, gentle restaurant ambience, determined tiny panda grunt, zero spoken words.',
      },
      {
        id: 'skit-sushi-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Hilarious slapstick payoff: the bamboo mat snaps open like a catapult sending a giant sushi roll bouncing playfully right onto the panda’s head, leaving two grains of rice stuck on its black nose as it blinks sheepishly and takes a sneaky happy bite, vertical 9:16, no text.',
        sfxPrompt:
          'Elastic bamboo twang, soft comedic boing plop, tiny nibble crunch, happy panda chirp, zero spoken dialogue.',
      },
    ],
  },
  {
    id: 'golden-retriever-hair-salon',
    title: 'Golden Retriever Hair Salon',
    shortLabel: 'Golden Salon',
    category: 'silent-skit',
    artStyleId: 'viral-pets',
    characterAnchor: 'Cheerful golden retriever wearing a pastel-pink hair salon cape and bright yellow plastic clips',
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: 'Hair dryer whoosh, tiny spray bottle spritz, giant dandelion puff poof, happy tail wag',
    scenes: [
      {
        id: 'skit-salon-1',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Cheerful golden retriever sitting upright in a vintage salon chair wearing a pastel-pink cape and bright yellow hair clips, grinning excitedly into a mirror as a fluffy tabby cat stylist points a chrome blow dryer toward its damp ears, warm salon lighting, vertical 9:16 photorealistic comedy, no text.',
        sfxPrompt:
          'Gentle salon ambience, crisp spray bottle spritz, low blow-dryer hum starting up, zero spoken words.',
      },
      {
        id: 'skit-salon-2',
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes:
          'Hilarious slapstick payoff: the blow dryer hits high gear and poofs the golden retriever’s head fur into an enormous perfectly round glowing golden dandelion afro twice the size of its face, while the dog grins proudly admiring its reflection in golden sparkles, vertical 9:16, no text.',
        sfxPrompt:
          'Turbo hair dryer blast whoosh, comical sudden silence, dramatic twinkling harp reveal, proud happy bark, zero spoken dialogue.',
      },
    ],
  },
];

/**
 * Legacy single emotional stray-dog rescue preset (kept for backwards compatibility).
 */
export const STRAY_ANIMAL_HERO_PRESET: ViralSkitTemplate = {
  id: 'stray-animal-hero',
  title: 'Stray Animal Hero',
  shortLabel: 'Stray Hero',
  category: 'animal-hero',
  artStyleId: '3d-pixar',
  characterAnchor:
    'tiny scruffy honey-brown stray puppy with big soulful dark eyes, floppy ears, and a cozy cream bandana',
  hookLine: 'Every night, nobody stopped for the shivering puppy under the bakery awning.',
  voiceoverEnabled: true,
  captionsEnabled: true,
  isTrueAiVideo: false,
  creditsPerScene: 0,
  musicVolume: 0.16,
  sfxPromptSummary: 'Soft rain patter, gentle hopeful piano, happy tail thump, morning bell',
  narrationScript:
    'Every night, nobody stopped for the shivering puppy under the bakery awning. Until one rainy evening, a quiet baker stepped outside with a warm towel and a second chance. Weeks later, the bravest little friend in town never missed a morning shift. Sometimes one small act of kindness saves two lives.',
  scenes: buildHeroScenes(
    'stray-hero',
    'tiny scruffy honey-brown stray puppy with big soulful dark eyes, floppy ears, and a cozy cream bandana',
    [
      {
        action: 'shivering gently under a warm glowing bakery awning during a soft evening rain reflecting golden streetlamp puddles',
        overlay: 'rain',
        sfx: 'Soft rain patter on awning, distant gentle street ambience.',
      },
      {
        action: 'wrapped gently in a cozy cream towel by a kind smiling baker offering a warm bowl of food in golden rim light',
        sfx: 'Door chime, soft towel rustle, hopeful gentle piano note.',
      },
      {
        action: 'sleeping peacefully fluffy and clean on a woven blanket beside a glowing brick fireplace in a cozy sunlit bakery',
        sfx: 'Crackling cozy fireplace, soft peaceful sigh.',
      },
      {
        action: 'sitting proudly beside the smiling baker opening the sunlit morning bakery door as golden sunbeams pour inside',
        sfx: 'Bright morning bell, happy playful bark, uplifting warm chord.',
      },
    ]
  ),
};

export const APEX_CINEMA_STYLE_SUFFIX =
  'photorealistic IMAX 35mm anamorphic film frame, gritty impossible survival cinematography, dramatic atmospheric rim lighting, urgent handheld camera lens flare, shallow depth of field, raw natural textures, vertical 9:16 theatrical trailer, no text overlays except requested title card, no watermarks.';

function buildApexTrailerScenes(
  prefix: string,
  characterAnchor: string,
  beats: Array<{
    phase: 'COLD OPEN' | 'ESCALATION' | 'CLIMAX TITLE CARD';
    action: string;
    motion: ViralSkitSceneTemplate['cameraMotion'];
    overlay: ViralSkitSceneTemplate['overlay'];
    sfx: string;
  }>
): ViralSkitSceneTemplate[] {
  return beats.map((beat, idx) => ({
    id: `${prefix}-${idx + 1}`,
    durationSec: beat.phase === 'CLIMAX TITLE CARD' ? 5.0 : 5.5,
    transition: idx === 0 ? 'cut' : idx === beats.length - 1 ? 'whip-pan' : 'cut',
    mediaType: 'image',
    isTrueAiVideo: false,
    cameraMotion: beat.motion,
    overlay: beat.overlay,
    promptNotes: `[${beat.phase}] SUBJECT: ${characterAnchor}. SCENE: ${beat.action}. ${APEX_CINEMA_STYLE_SUFFIX}`,
    sfxPrompt: beat.sfx,
  }));
}

/**
 * Tab C: Apex Cinema Labs — Impossible Survival Trailers (Photorealistic IMAX 35mm Anamorphic • 6–8 Scenes • Deep Trailer Narrator • Bold High-Contrast Captions)
 */
export const APEX_CINEMA_PRESETS: ViralSkitTemplate[] = [
  {
    id: 'apex-sub-zero',
    title: 'Sub-Zero',
    shortLabel: 'Sub-Zero',
    category: 'apex-cinema',
    eraTag: 'Denali Blizzard · -50°F Whiteout',
    artStyleId: 'realism',
    characterAnchor:
      'frost-covered alpine mountaineer in a weathered crimson hardshell parka, iced-over ski goggles, heavy insulated gloves, glowing headlamp beam slicing through swirling snow',
    hookLine:
      'At minus fifty degrees on Denali, your skin freezes in thirty seconds—and the rescue chopper just turned back.',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.22,
    sfxPromptSummary: 'Howling sub-zero gale, cracking glacier ice, heavy heartbeat thud, sub-bass riser & theatrical boom',
    narrationScript:
      'At minus fifty degrees on Denali, exposed skin freezes in thirty seconds—and the last rescue chopper just turned back. Eighteen thousand feet up, the whiteout swallowed the fixed ropes. One misstep on the knife-edge ridge drops six thousand feet into darkness. Oxygen is running dry. The tent poles snap under a hundred-mile-an-hour gust. With zero visibility and frostbite closing in, survival comes down to one impossible climb. This winter... cold does not negotiate. Sub-Zero.',
    scenes: buildApexTrailerScenes(
      'apex-subzero',
      'frost-covered alpine mountaineer in a weathered crimson hardshell parka, iced-over ski goggles, heavy insulated gloves, glowing headlamp beam slicing through swirling snow',
      [
        {
          phase: 'COLD OPEN',
          action: 'tight handheld close-up clinging by one ice axe to a sheer blue glacial cliff edge as a blinding -50F Denali whiteout rips snow across the anamorphic lens',
          motion: 'handheld',
          overlay: 'rain-snow',
          sfx: 'Sudden roaring arctic wind blast, razor-sharp ice pick clink, deep cinematic sub-bass pulse.',
        },
        {
          phase: 'ESCALATION',
          action: 'wide low-angle IMAX frame of a rescue helicopter vanishing behind an impenetrable wall of swirling blizzard clouds above jagged black peaks',
          motion: 'slow-zoom-out',
          overlay: 'rain-snow',
          sfx: 'Fading helicopter rotor wash swallowed by howling gale, eerie metallic tension riser.',
        },
        {
          phase: 'ESCALATION',
          action: 'urgent handheld POV stepping onto a razor-thin snow cornice as a dark hairline fracture splits rapidly under crampons',
          motion: 'handheld',
          overlay: 'rain-snow',
          sfx: 'Thunderous glacial crack echoing down the chasm, sharp intake of frozen breath, rhythmic heartbeat.',
        },
        {
          phase: 'ESCALATION',
          action: 'inside a violently shaking orange expedition tent lit by a flickering headlamp as hurricane-force snow snaps a carbon pole inward',
          motion: 'handheld',
          overlay: 'rain-snow',
          sfx: 'Violent flapping canvas, brittle fiberglass snap, rising orchestral brass dread.',
        },
        {
          phase: 'ESCALATION',
          action: 'macro frost crystallizing across the cracked digital altimeter reading 18,400 FT and -50F while gloved fingers strike a dying flare',
          motion: 'slow-zoom-in',
          overlay: 'dust',
          sfx: 'Crisp flare strike hiss, escalating string tremolos, heavy industrial percussion hits.',
        },
        {
          phase: 'ESCALATION',
          action: 'lone silhouette charging upward through blinding crimson flare smoke and horizontal snow toward a sliver of pale dawn light',
          motion: 'slow-zoom-in',
          overlay: 'rain-snow',
          sfx: 'Massive screeching tension riser climbing to total vacuum silence.',
        },
        {
          phase: 'CLIMAX TITLE CARD',
          action: 'dramatic IMAX theatrical climax frame of swirling icy blue storm clouds parting over Denali peak lit by harsh silver rim light, stark dark atmospheric negative space ready for bold title impact',
          motion: 'slow-zoom-in',
          overlay: 'rain-snow',
          sfx: 'Earth-shaking theatrical bass drop impact boom, shimmering glacial reverb tail.',
        },
      ]
    ),
  },
  {
    id: 'apex-mariana-storm',
    title: 'Adrift in the Mariana Storm',
    shortLabel: 'Mariana Storm',
    category: 'apex-cinema',
    eraTag: 'Pacific · 100-Ft Rogue Wave',
    artStyleId: 'realism',
    characterAnchor:
      'soaked deep-sea salvage captain in a drenched yellow foul-weather oilskin jacket, salt-crusted beard, emergency strobe beacon blinking red on his life vest',
    hookLine:
      'Seven miles above the deepest trench on Earth, the radar went blank—and a hundred-foot wall of black water rose out of the night.',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.22,
    sfxPromptSummary: 'Deafening ocean roar, groaning steel hull, alarm klaxon, colossal rogue wave bass drop',
    narrationScript:
      'Seven miles above the deepest trench on Earth, the radar went blank—and a hundred-foot wall of black water rose out of the night. The bridge glass shattered in a single thunderclap. No satellites. No Coast Guard within a thousand miles. Just an overturned inflatable raft tossing like a matchstick in boiling Pacific swells. Every lightning flash reveals a bigger wave building behind the last. When the ocean decides to swallow you whole, staying afloat is only the beginning. Adrift in the Mariana Storm.',
    scenes: buildApexTrailerScenes(
      'apex-mariana',
      'soaked deep-sea salvage captain in a drenched yellow foul-weather oilskin jacket, salt-crusted beard, emergency strobe beacon blinking red on his life vest',
      [
        {
          phase: 'COLD OPEN',
          action: 'visceral handheld shot from the tilting deck looking straight up at a terrifying 100-foot black rogue wave illuminated by blinding blue lightning over the Pacific',
          motion: 'handheld',
          overlay: 'rain',
          sfx: 'Colossal wall-of-water roar, sharp thunderclap crack, deep ominous brass braam.',
        },
        {
          phase: 'ESCALATION',
          action: 'chaotic storm-lit ship bridge interior as green seawater explodes through cracked reinforced glass across sparking radar consoles',
          motion: 'handheld',
          overlay: 'rain',
          sfx: 'Shattering heavy glass, electrical sparks, wailing emergency bilge klaxon.',
        },
        {
          phase: 'ESCALATION',
          action: 'waterline camera bobbing violently beside an orange survival raft plunging down a steep dark ocean trough in torrential horizontal rain',
          motion: 'handheld',
          overlay: 'rain',
          sfx: 'Sloshing turbulent surf, whipping rainstorm hiss, urgent ticking tension percussion.',
        },
        {
          phase: 'ESCALATION',
          action: 'close-up of bruised wet hands desperately lashing a torn sea anchor line while a red emergency vest strobe flashes across soaked oilskin',
          motion: 'slow-zoom-in',
          overlay: 'rain',
          sfx: 'Straining wet rope creak, rhythmic strobe pulse, rising sub-bass tension swell.',
        },
        {
          phase: 'ESCALATION',
          action: 'dramatic aerial IMAX wide shot showing a tiny blinking red strobe speck swallowed by miles of churning midnight whitecaps under bruised storm clouds',
          motion: 'slow-zoom-out',
          overlay: 'rain',
          sfx: 'Hollow haunting ocean wind, intensifying orchestral string riser.',
        },
        {
          phase: 'ESCALATION',
          action: 'the captain gripping the raft straps screaming into the gale as another towering foaming crest curls directly overhead',
          motion: 'handheld',
          overlay: 'rain',
          sfx: 'Deafening cresting wave rush building to a sudden breathless cutoff.',
        },
        {
          phase: 'CLIMAX TITLE CARD',
          action: 'stark anamorphic cinematic frame of dark stormy ocean mist split by a jagged vertical lightning bolt over churning black swells, dramatic theatrical negative space',
          motion: 'slow-zoom-in',
          overlay: 'rain',
          sfx: 'Seismic cinematic bass drop impact, distant booming thunder roll.',
        },
      ]
    ),
  },
  {
    id: 'apex-trapped-below-ice',
    title: 'Trapped Below Ice',
    shortLabel: 'Below Ice',
    category: 'apex-cinema',
    eraTag: 'Frozen Lake · One Air Pocket',
    artStyleId: 'realism',
    characterAnchor:
      'under-ice cave diver in a matte-black drysuit, twin steel scuba tanks, full-face diving mask fogging with breath, piercing twin LED dive lights cutting murky teal water',
    hookLine:
      'Forty feet beneath a solid ceiling of frozen lake ice, the safety guideline snapped—and his pressure gauge just hit red.',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.22,
    sfxPromptSummary: 'Echoing scuba regulator breaths, groaning thick lake ice, sonar ping tension riser, deep underwater bass drop',
    narrationScript:
      'Forty feet beneath a solid ceiling of frozen lake ice, the safety guideline snapped—and his pressure gauge just hit red. Above him: three feet of bulletproof winter ice sealing off the sky. Below him: a pitch-black flooded cavern with zero visibility. Every exhale clouds the water. Every second burns the last lungful of air. Then his beam catches one impossible sliver of silver—a tiny trapped air pocket pressed against the ice. One breath left. One exit hole somewhere in the dark. Trapped Below Ice.',
    scenes: buildApexTrailerScenes(
      'apex-ice',
      'under-ice cave diver in a matte-black drysuit, twin steel scuba tanks, full-face diving mask fogging with breath, piercing twin LED dive lights cutting murky teal water',
      [
        {
          phase: 'COLD OPEN',
          action: 'claustrophobic handheld underwater shot looking up at a massive glowing emerald-blue ceiling of solid cracked lake ice as a severed yellow nylon safety line drifts away into darkness',
          motion: 'handheld',
          overlay: 'dust',
          sfx: 'Heavy echoing scuba inhale, sharp nylon snap underwater, chilling sub-bass drone.',
        },
        {
          phase: 'ESCALATION',
          action: 'tight macro shot of a glowing wrist pressure gauge needle trembling deep inside the red zero-bar warning zone surrounded by rising silver bubbles',
          motion: 'slow-zoom-in',
          overlay: 'none',
          sfx: 'Fast muffled heartbeat, metallic dive-computer warning beep, tense high-pitched riser.',
        },
        {
          phase: 'ESCALATION',
          action: 'silt cloud exploding across a narrow jagged submerged limestone tunnel as twin LED dive beams struggle to pierce swirling sediment',
          motion: 'handheld',
          overlay: 'dust',
          sfx: 'Muffled rock scrape, rapid panicked regulator breathing, booming underwater sonar pulse.',
        },
        {
          phase: 'ESCALATION',
          action: 'the diver hammering frantically with a steel dive knife against the impenetrable three-foot translucent ice sheet while pale sunlight refracts teasingly above',
          motion: 'handheld',
          overlay: 'none',
          sfx: 'Hollow metallic clangs against thick ice, eerie whale-like ice-sheet groan.',
        },
        {
          phase: 'ESCALATION',
          action: 'dramatic side profile pressing his mask up into a razor-thin shimmering mercury-like air pocket trapped right beneath the uneven frozen ceiling',
          motion: 'slow-zoom-in',
          overlay: 'none',
          sfx: 'Desperate echoing gasp inside air pocket, rapid escalating percussion riser.',
        },
        {
          phase: 'ESCALATION',
          action: 'glimpse of a faint distant circular shaft of blazing white surface light far across the dark frozen ceiling as the diver kicks forward with everything left',
          motion: 'slow-zoom-in',
          overlay: 'dust',
          sfx: 'Soaring urgent orchestral tension screech cutting abruptly to dead silence.',
        },
        {
          phase: 'CLIMAX TITLE CARD',
          action: 'haunting anamorphic wide shot looking vertically upward through frozen blue-black water at a single fractured ring of blinding white winter sky above the ice',
          motion: 'slow-zoom-out',
          overlay: 'none',
          sfx: 'Massive sub-aquatic theatrical bass drop boom, shimmering icy resonance.',
        },
      ]
    ),
  },
  {
    id: 'apex-atacama-72-hours',
    title: '72 Hours in the Atacama',
    shortLabel: 'Atacama 72h',
    category: 'apex-cinema',
    eraTag: 'Driest Desert · One Canteen',
    artStyleId: 'realism',
    characterAnchor:
      'sun-scorched desert expedition photographer in a dusty tan canvas jacket, parched cracked lips, wrapped khaki shemagh scarf, scratched aluminum canteen strapped across his chest',
    hookLine:
      'In the driest desert on Earth, it has not rained in four hundred years—and he has twelve ounces of water left for seventy miles.',
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.22,
    sfxPromptSummary: 'Scorching desert wind hiss, dry canteen rattle, blinding heat shimmer drone, thunderous cinematic bass drop',
    narrationScript:
      'In the driest desert on Earth, it has not rained in four hundred years—and he has twelve ounces of water left for seventy miles. His 4x4 axle snapped forty miles past the last cell tower in Chile’s Atacama salt flats. By noon, the ground hits one hundred and thirty degrees. By midnight, the altitude plunges below freezing. Mirages twist the jagged horizon into phantom highways. Every mile steals more blood from his lungs. Three days. Zero shade. One last canteen. 72 Hours in the Atacama.',
    scenes: buildApexTrailerScenes(
      'apex-atacama',
      'sun-scorched desert expedition photographer in a dusty tan canvas jacket, parched cracked lips, wrapped khaki shemagh scarf, scratched aluminum canteen strapped across his chest',
      [
        {
          phase: 'COLD OPEN',
          action: 'blistering IMAX anamorphic close-up shaking an almost empty battered aluminum canteen beneath a blinding white sun over cracked Martian-red Atacama salt flats',
          motion: 'handheld',
          overlay: 'dust',
          sfx: 'Hollow metallic slosh of last drops, blistering dry desert wind howl, deep ominous drum hit.',
        },
        {
          phase: 'ESCALATION',
          action: 'wide cinematic shot of a disabled dust-covered 4x4 truck with a collapsed rear axle stranded in the dead center of endless shimmering white salt crust',
          motion: 'slow-zoom-out',
          overlay: 'dust',
          sfx: 'Ticking hot cooling engine metal, dead static click from satellite phone, eerie heat-shimmer drone.',
        },
        {
          phase: 'ESCALATION',
          action: 'urgent handheld tracking shot of dusty boots crunching relentlessly across razor-sharp salt ridges while heat distortion bends distant volcanic peaks',
          motion: 'handheld',
          overlay: 'dust',
          sfx: 'Harsh crunching salt footsteps, labored dry breathing, rhythmic tense percussive pulse.',
        },
        {
          phase: 'ESCALATION',
          action: 'shivering huddled beside a jagged dark boulder at midnight under a razor-sharp freezing Milky Way sky as frost gathers on his scarf',
          motion: 'slow-zoom-in',
          overlay: 'dust',
          sfx: 'Piercing freezing highland wind, chattering breath, haunting bowed cello tension.',
        },
        {
          phase: 'ESCALATION',
          action: 'staggering through a sudden golden blinding wall of swirling Atacama dust storm shielding his squinting eyes with one wrapped forearm',
          motion: 'handheld',
          overlay: 'dust',
          sfx: 'Roaring sandstorm grit hitting lens, escalating brass & string riser.',
        },
        {
          phase: 'ESCALATION',
          action: 'dropping to one knee atop a sun-baked canyon ridge staring squinting toward a faint glint of metallic reflections far across the scorching basin',
          motion: 'slow-zoom-in',
          overlay: 'dust',
          sfx: 'High-tension metallic riser accelerating to stark breathless silence.',
        },
        {
          phase: 'CLIMAX TITLE CARD',
          action: 'sweeping theatrical 35mm anamorphic silhouette of jagged burnt-orange Atacama ridges cutting across a blood-gold sunset haze with dramatic dark sky negative space',
          motion: 'slow-zoom-in',
          overlay: 'dust',
          sfx: 'Colossal theatrical bass drop impact boom, dry echoing desert wind tail.',
        },
      ]
    ),
  },
];

export function getViralArtStyleById(id?: string): ViralArtStyle | undefined {
  if (!id) return undefined;
  return VIRAL_ART_STYLES.find((s) => s.id === id || s.label.toLowerCase() === id.toLowerCase());
}

export function getViralSkitTemplateById(id?: string): ViralSkitTemplate | undefined {
  if (!id) return undefined;
  if (id === STRAY_ANIMAL_HERO_PRESET.id) return STRAY_ANIMAL_HERO_PRESET;
  return (
    TRUE_ANIMAL_HERO_PRESETS.find((t) => t.id === id) ||
    VIRAL_SKIT_TEMPLATES.find((t) => t.id === id) ||
    APEX_CINEMA_PRESETS.find((t) => t.id === id)
  );
}
