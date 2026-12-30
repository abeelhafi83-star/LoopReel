import type { TemplatePack } from './templatePacks';
import type { TransformTemplateId } from './transformTemplates';
import {
  JANITOR_GLOVE_STORY,
  LAMPO_TRAIN_DOG_STORY,
  LYNX_STRAY_KITTEN_STORY,
} from '../components/PreviewShell';

// 6 Brand-New Safe Family-Prank & Crazy-Animal Artworks (Funny & Pranks tab)
import prankBreakingNewsImg from '../assets/images/prank_breaking_news_1798474248201.jpg';
import prankGiantPetImg from '../assets/images/prank_giant_pet_1798474249651.jpg';
import prankSkydivingCatImg from '../assets/images/prank_skydiving_cat_1798474248903.jpg';
import prankChefPuppyImg from '../assets/images/prank_chef_puppy_1798474250719.jpg';
import prankPaparazziWalkImg from '../assets/images/prank_paparazzi_walk_1798474252064.jpg';
import prankActionFigureImg from '../assets/images/prank_action_figure_1798474252114.jpg';

// 6 Brand-New Exclusive Trending & Photo-Video Artworks
import photoDjCatImg from '../assets/images/photo_dj_cat_1798475590550.jpg';
import photoViralDanceImg from '../assets/images/photo_viral_dance_1798475591338.jpg';
import photoSpaceSelfieImg from '../assets/images/photo_space_selfie_1798475593162.jpg';
import photoRoyalCrownImg from '../assets/images/photo_royal_crown_1798475593574.jpg';
import trendingDragonImg from '../assets/images/trending_ancient_dragon_1798475592921.jpg';
import trendingDetectiveImg from '../assets/images/trending_midnight_detective_1798475593819.jpg';

// 6 Brand-New Diverse 3D Pixar, Mythology & Dark History Artworks
import pixarInventorRobotImg from '../assets/images/pixar_inventor_robot_1798478089120.jpg';
import pixarCloudAstronautImg from '../assets/images/pixar_cloud_astronaut_1798478087375.jpg';
import pixarDeepSubmarineImg from '../assets/images/pixar_deep_submarine_1798478089624.jpg';
import mythologyOlympusZeusImg from '../assets/images/mythology_olympus_zeus_1798478089647.jpg';
import mythologyEgyptAnubisImg from '../assets/images/mythology_egypt_anubis_1798478091792.jpg';
import historyVictorianAlleyImg from '../assets/images/history_victorian_alley_1798478092325.jpg';

// 6 Brand-New Business, Storytime, Motivation, Norse Mythology & Anime Artworks
import bizLuxuryPenthouseImg from '../assets/images/biz_luxury_penthouse_1798478419247.jpg';
import bizArtisanBurgerImg from '../assets/images/biz_artisan_burger_1798478420211.jpg';
import storyRedditMidnightImg from '../assets/images/story_reddit_midnight_1798478419444.jpg';
import cinemaDawnRunnerImg from '../assets/images/cinema_dawn_runner_1798478421934.jpg';
import mythNordicValkyrieImg from '../assets/images/myth_nordic_valkyrie_1798478422189.jpg';
import animeSakuraTrainImg from '../assets/images/anime_sakura_train_1798478420837.jpg';

// Featured Video Poster (dedicated, never reused in any gallery tab or style slider)
import lampoPosterImg from '../assets/images/preview_scenes/lampo_train_dog_poster.jpg';

// Unique Story & Transform Gallery Assets (strictly 1-to-1, zero cross-tab overlap)
import pixarScene2Img from '../assets/images/preview_scenes/pixar_scene_2_lynx_meets_kitten.jpg';
import pixarScene4Img from '../assets/images/preview_scenes/pixar_scene_4_lynx_sunset.jpg';
import suspenseDeepImg from '../assets/images/preview_scenes/suspense_scene_deep.jpg';
import altHorrorImg from '../assets/images/style_horror_thriller_1798179784021.jpg';
import altDarkHistoryImg from '../assets/images/style_dark_history_1798179767595.jpg';
import altCyberAnimeImg from '../assets/images/style_cyber_anime_1798179768552.jpg';
import altStorybookImg from '../assets/images/style_storybook_nature_1798179782838.jpg';
import altBlockWorldImg from '../assets/images/style_block_world_1798179768963.jpg';
import altPixelArtImg from '../assets/images/style_pixel_art_1798180998715.jpg';
import sceneCharcoalImg from '../assets/images/glowing_charcoal_table_1797826623923.jpg';
import sceneEmergencyImg from '../assets/images/emergency_room_rush_1797826654013.jpg';
import sceneFatherRushImg from '../assets/images/father_rushing_help_1797826634865.jpg';
import sceneSafeHomeImg from '../assets/images/safe_home_lesson_1797826678162.jpg';
import sceneDadDishesImg from '../assets/images/dad_washing_dishes_1797826613102.jpg';
import sceneDoctorChildImg from '../assets/images/doctor_treating_child_1797826665718.jpg';
import sceneToddlerHomeImg from '../assets/images/toddler_couch_safety_1797826594442.jpg';
import transformCatImg from '../assets/images/transform_cat_1798179783384.jpg';
import transformDogImg from '../assets/images/transform_dog_1798179804822.jpg';
import transformElephantImg from '../assets/images/transform_elephant_1798179804893.jpg';
import transformFrogImg from '../assets/images/transform_frog_1798179804602.jpg';
import transformHorseImg from '../assets/images/transform_horse_1798179806883.jpg';
import transformLionImg from '../assets/images/transform_lion_1798179782698.jpg';
import transformMonkeyImg from '../assets/images/transform_monkey_1798179803659.jpg';
import transformPandaImg from '../assets/images/transform_panda_1798179784309.jpg';
import transformPenguinImg from '../assets/images/transform_penguin_1798179786923.jpg';
import transformRabbitImg from '../assets/images/transform_rabbit_1798179804454.jpg';
import transformSuperheroImg from '../assets/images/transform_superhero_1798179784057.jpg';
import transformHeroAnimalImg from '../assets/images/transform_superhero_animal_1798179804342.jpg';

export type GalleryStyleKey =
  | 'pixar'
  | 'suspense'
  | 'pet'
  | 'cinema'
  | 'anime'
  | 'dark_history'
  | 'storybook'
  | 'mythology'
  | 'blocks'
  | 'pixel';

export type GalleryCategory =
  | 'all'
  | 'funny'
  | 'photo_video'
  | 'business'
  | 'storytime'
  | 'saved'
  | 'animals'
  | 'pixar'
  | 'suspense'
  | 'pets'
  | 'cinema'
  | 'history'
  | 'anime'
  | 'mythology';

export type GalleryCardMode = 'story' | 'photo_transform';

export interface GalleryCategoryTab {
  id: GalleryCategory;
  label: string;
}

export const GALLERY_CATEGORIES: GalleryCategoryTab[] = [
  { id: 'all', label: 'Trending' },
  { id: 'funny', label: 'Funny & Pranks' },
  { id: 'photo_video', label: 'Photo Video' },
  { id: 'business', label: 'Business & Promos' },
  { id: 'storytime', label: 'Storytime' },
  { id: 'saved', label: 'Saved' },
  { id: 'pixar', label: '3D Pixar' },
  { id: 'animals', label: 'Animals' },
  { id: 'suspense', label: 'Suspense' },
  { id: 'pets', label: 'Pets' },
  { id: 'cinema', label: '8K Cinema' },
  { id: 'history', label: 'Dark History' },
  { id: 'anime', label: 'Anime' },
  { id: 'mythology', label: 'Mythology' },
];

export interface VisualGalleryCard {
  id: string;
  title: string;
  hook: string;
  styleLabel: string;
  styleKey: GalleryStyleKey;
  packId: TemplatePack['id'];
  mode: GalleryCardMode;
  transformTemplateId?: TransformTemplateId;
  /** Strictly single exclusive category per card so switching tabs NEVER shows repeated photos */
  categories: [Exclude<GalleryCategory, 'saved'>];
  img: string;
  fallbackImg?: string;
  videoUrl?: string;
  idea: string;
  keywords?: string[];
  tall?: boolean;
  formatLabel: string;
}

export interface FeaturedVideoShowcaseItem {
  id: string;
  title: string;
  hook: string;
  styleLabel: string;
  styleKey: GalleryStyleKey;
  packId: TemplatePack['id'];
  formatLabel: string;
  img: string;
  fallbackImg: string;
  videoUrl: string;
  idea: string;
}

export interface VisualGalleryItem {
  id: string;
  title: string;
  image: string;
  videoUrl?: string;
  styleLabel: string;
  durationSec: number;
  hookLine: string;
  styleKey?: GalleryStyleKey;
  packId?: TemplatePack['id'];
  idea?: string;
}

/**
 * 3-Card Featured Real-Video Strip (verified looping MP4 showcases with dedicated poster images).
 */
export const FEATURED_SHOWCASE_ITEMS: FeaturedVideoShowcaseItem[] = [
  {
    id: 'featured-lynx-kitten',
    title: 'Lynx & Stray Kitten',
    hook: 'A freezing stray kitten slipped into a zoo lynx enclosure—and the predator adopted her for life.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    formatLabel: 'Real 60s Reel',
    img: pixarScene2Img,
    fallbackImg: pixarScene2Img,
    videoUrl: LYNX_STRAY_KITTEN_STORY.videoUrl,
    idea: LYNX_STRAY_KITTEN_STORY.title,
  },
  {
    id: 'featured-janitor-glove',
    title: 'The Lost Glove Janitor',
    hook: 'He washed every lost mitten for 20 winters—until graduation night revealed why.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    formatLabel: 'Real 60s Reel',
    img: JANITOR_GLOVE_STORY.coverUrl,
    fallbackImg: JANITOR_GLOVE_STORY.fallbackCoverUrl,
    videoUrl: JANITOR_GLOVE_STORY.videoUrl,
    idea: JANITOR_GLOVE_STORY.title,
  },
  {
    id: 'featured-lampo-dog',
    title: 'Train-Riding Stray Dog',
    hook: 'Every morning at 7:15 AM, Lampo boarded Italy’s express train alone—and never missed his stop home.',
    styleLabel: 'True Story',
    styleKey: 'pixar',
    packId: 'true_story',
    formatLabel: 'Real 60s Reel',
    img: lampoPosterImg,
    fallbackImg: lampoPosterImg,
    videoUrl: '',
    idea: `${LAMPO_TRAIN_DOG_STORY.title} — ${LAMPO_TRAIN_DOG_STORY.subtitle}`,
  },
];

/**
 * 52 Exclusive Templates across 13 Tabs (+ Saved):
 * Every card belongs to EXACTLY ONE tab and uses a 100% unique image.
 * Covers every LoopReel workflow: 60s Stories, Photo Video, Family Pranks, Real Estate & Restaurant Promos,
 * Reddit Storytime, 3D Pixar, Animals, Suspense, Pets, Motivation/8K Cinema, Dark History, Anime, and Mythology.
 */
export const VISUAL_GALLERY_CARDS: VisualGalleryCard[] = [
  // ======================== 1. TRENDING (6 EXCLUSIVE CARDS) ========================
  {
    id: 'dj-cat-club',
    title: 'DJ Cat Rooftop Party',
    hook: 'Put your pet in sunglasses spinning glowing turntables at a rooftop dance party.',
    styleLabel: 'Viral Pet Clip',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'dj_cat_club',
    categories: ['all'],
    img: photoDjCatImg,
    fallbackImg: photoDjCatImg,
    idea: 'Cool tuxedo cat wearing sunglasses spinning DJ turntables at a rooftop party',
    keywords: ['dj', 'cat', 'party', 'club', 'funny', 'pet', 'music', 'photo'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'golden-sky-dragon',
    title: 'The Last Sky Dragon',
    hook: 'When the mountain bells rang after a thousand years, the golden cloud dragon woke.',
    styleLabel: 'Epic Fantasy',
    styleKey: 'mythology',
    packId: 'true_story',
    mode: 'story',
    categories: ['all'],
    img: trendingDragonImg,
    fallbackImg: trendingDragonImg,
    idea: 'A golden sky dragon wakes after a thousand years above misty mountain waterfalls to protect one hidden village',
    keywords: ['dragon', 'fantasy', 'mythology', 'magic', 'epic', 'mountain'],
    tall: false,
    formatLabel: '60s Story · Epic',
  },
  {
    id: 'midnight-detective',
    title: 'Midnight Lantern Alibi',
    hook: 'Every footprint on the rainy cobblestone street stopped right beneath the third lamp.',
    styleLabel: 'Noir Thriller',
    styleKey: 'suspense',
    packId: 'horror',
    mode: 'story',
    categories: ['all'],
    img: trendingDetectiveImg,
    fallbackImg: trendingDetectiveImg,
    idea: 'A midnight detective follows glowing brass lantern clues down a foggy cobblestone alley to solve a 40-year-old mystery',
    keywords: ['detective', 'noir', 'mystery', 'thriller', 'suspense', 'midnight'],
    tall: true,
    formatLabel: '60s Story · Noir',
  },
  {
    id: 'lynx-snow-rescue',
    title: 'Frozen Kitten & Wild Lynx',
    hook: 'A tiny shivering kitten slipped inside the lynx cage—and changed the whole zoo forever.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    mode: 'story',
    categories: ['all'],
    img: pixarScene4Img,
    fallbackImg: pixarScene2Img,
    videoUrl: LYNX_STRAY_KITTEN_STORY.videoUrl,
    idea: LYNX_STRAY_KITTEN_STORY.title,
    keywords: ['lynx', 'kitten', 'zoo', 'snow', 'pixar', 'true story', 'heartwarming'],
    tall: false,
    formatLabel: '60s Story · Free',
  },

  // ======================== 2. FUNNY & PRANKS (6 EXCLUSIVE CARDS) ========================
  {
    id: 'breaking-news-prank',
    title: 'Breaking News Prank',
    hook: 'Put a friend, sibling, or pet on live breaking news TV for a harmless group-chat laugh.',
    styleLabel: 'Family Prank',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'breaking_news_prank',
    categories: ['funny'],
    img: prankBreakingNewsImg,
    fallbackImg: prankBreakingNewsImg,
    idea: 'Breaking news live broadcast prank starring my uploaded photo',
    keywords: ['prank', 'news', 'tv', 'family', 'funny', 'meme', 'selfie', 'photo'],
    tall: true,
    formatLabel: 'Photo Prank · 1-Tap',
  },
  {
    id: 'giant-pet-city',
    title: 'Giant Pet City Takeover',
    hook: 'Turn any dog, cat, or friend into a friendly giant peeking between downtown skyscrapers.',
    styleLabel: 'City Prank',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'giant_pet_city',
    categories: ['funny'],
    img: prankGiantPetImg,
    fallbackImg: prankGiantPetImg,
    idea: 'Giant friendly golden retriever peeking between downtown skyscrapers',
    keywords: ['giant', 'pet', 'dog', 'city', 'prank', 'funny', 'animal', 'photo'],
    tall: false,
    formatLabel: 'Photo Prank · 1-Tap',
  },
  {
    id: 'skydiving-cat',
    title: 'Skydiving Cat',
    hook: 'Strap tiny aviator goggles onto any pet or selfie for a wild skydiving comedy clip.',
    styleLabel: 'Crazy Animals',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'skydiving_cat',
    categories: ['funny'],
    img: prankSkydivingCatImg,
    fallbackImg: prankSkydivingCatImg,
    idea: 'Fluffy tabby cat wearing aviator goggles skydiving above sunlit clouds',
    keywords: ['cat', 'skydive', 'skydiving', 'animal', 'funny', 'crazy', 'pet', 'photo'],
    tall: true,
    formatLabel: 'Photo Prank · 1-Tap',
  },
  {
    id: 'chef-puppy-chaos',
    title: 'Chef Puppy Kitchen Chaos',
    hook: 'Drop your pet or friend into a warm pizzeria tossing spinning dough through flying flour.',
    styleLabel: 'Kitchen Comedy',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'chef_puppy_chaos',
    categories: ['funny'],
    img: prankChefPuppyImg,
    fallbackImg: prankChefPuppyImg,
    idea: 'Golden retriever puppy wearing a chef hat tossing pizza dough in flour clouds',
    keywords: ['chef', 'puppy', 'dog', 'pizza', 'kitchen', 'funny', 'cooking', 'pet'],
    tall: false,
    formatLabel: 'Photo Prank · 1-Tap',
  },
  {
    id: 'caught-by-paparazzi',
    title: 'Caught by Paparazzi',
    hook: 'Step past velvet ropes into flashing red-carpet cameras—instant celebrity prank for any selfie.',
    styleLabel: 'Selfie Prank',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'caught_by_paparazzi',
    categories: ['funny'],
    img: prankPaparazziWalkImg,
    fallbackImg: prankPaparazziWalkImg,
    idea: 'Red carpet paparazzi camera flash walk prank starring my uploaded selfie',
    keywords: ['paparazzi', 'red carpet', 'celebrity', 'glam', 'selfie', 'prank', 'funny'],
    tall: true,
    formatLabel: 'Photo Prank · 1-Tap',
  },
  {
    id: 'tiny-action-figure',
    title: 'Tiny Action Figure Box',
    hook: 'Seal any friend or pet inside a collectible glossy toy blister pack with mini accessories.',
    styleLabel: 'Toy Box Prank',
    styleKey: 'blocks',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'tiny_action_figure',
    categories: ['funny'],
    img: prankActionFigureImg,
    fallbackImg: prankActionFigureImg,
    idea: 'Collectible mini action figure sealed in a retro toy blister box prank',
    keywords: ['toy', 'action figure', 'box', 'collectible', 'prank', 'selfie', 'funny'],
    tall: false,
    formatLabel: 'Photo Prank · 1-Tap',
  },

  // ======================== 3. PHOTO VIDEO (6 EXCLUSIVE CARDS) ========================
  {
    id: 'viral-loft-dance',
    title: 'Sunlit Viral Dance Spin',
    hook: 'Animate any selfie into an upbeat sunlit loft dance clip with smooth tracking motion.',
    styleLabel: 'Dance Clip',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'dance',
    categories: ['photo_video'],
    img: photoViralDanceImg,
    fallbackImg: photoViralDanceImg,
    idea: 'Upbeat joyful sunlit loft dance spin starring my uploaded photo',
    keywords: ['dance', 'viral', 'selfie', 'spin', 'music', 'photo', 'trend'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'orbital-space-selfie',
    title: 'Astronaut Orbit Selfie',
    hook: 'Launch your friend or family selfie into zero-gravity orbit above a glowing blue Earth.',
    styleLabel: 'Space Adventure',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'space_astronaut',
    categories: ['photo_video'],
    img: photoSpaceSelfieImg,
    fallbackImg: photoSpaceSelfieImg,
    idea: 'Cheerful astronaut floating in zero-gravity orbit above Earth sunrise',
    keywords: ['space', 'astronaut', 'orbit', 'selfie', 'sci-fi', 'photo', 'funny'],
    tall: false,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'royal-throne-crown',
    title: 'Royal Crown Portrait',
    hook: 'Transform any portrait into a majestic golden-hour monarch in a candlelit grand hall.',
    styleLabel: 'Royal Cinema',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'king_queen',
    categories: ['photo_video'],
    img: photoRoyalCrownImg,
    fallbackImg: photoRoyalCrownImg,
    idea: 'Royal golden crown and crimson velvet portrait in a candlelit palace hall',
    keywords: ['king', 'queen', 'royal', 'crown', 'portrait', 'selfie', 'photo'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'superhero-crash-landing',
    title: 'Superhero Rooftop Drop',
    hook: 'Turn any selfie into a caped skyline hero crouching on a neon rooftop under storm lightning.',
    styleLabel: 'Hero Photo',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'superhero',
    categories: ['photo_video'],
    img: transformSuperheroImg,
    fallbackImg: transformSuperheroImg,
    idea: 'Caped original superhero crouching on a rain-slicked neon city rooftop beneath dramatic lightning clouds',
    keywords: ['superhero', 'cape', 'hero', 'selfie', 'photo', 'epic'],
    tall: false,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'super-pet-hero',
    title: 'Caped Hero Husky',
    hook: 'Give your dog or cat a billowing superhero cape overlooking a dramatic city skyline.',
    styleLabel: 'Pet Hero',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'superhero_animal',
    categories: ['photo_video'],
    img: transformHeroAnimalImg,
    fallbackImg: transformHeroAnimalImg,
    idea: 'Caped superhero dog standing bravely on a glowing sunset rooftop',
    keywords: ['husky', 'dog', 'superhero', 'pet', 'cape', 'photo'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'funny-frog-vibe',
    title: 'Unbothered Frog Bounce',
    hook: 'Transform a friend into a bright red-eyed tree frog clinging to a rain-kissed leaf among orchids.',
    styleLabel: 'Meme Transform',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'frog',
    categories: ['photo_video'],
    img: transformFrogImg,
    fallbackImg: transformFrogImg,
    idea: 'Vibrant red-eyed green tree frog perched calmly on a rain-kissed leaf surrounded by purple orchids',
    keywords: ['frog', 'meme', 'funny', 'leaf', 'orchid', 'animal', 'photo'],
    tall: false,
    formatLabel: 'Photo Video · 1-Tap',
  },

  // ======================== 3B. BUSINESS & PROMOS (3 EXCLUSIVE CARDS) ========================
  {
    id: 'luxury-penthouse-tour',
    title: 'Sunset Penthouse Tour',
    hook: 'Step onto a glass-edge infinity terrace overlooking the glowing skyline—built for real estate reels.',
    styleLabel: 'Real Estate 8K',
    styleKey: 'cinema',
    packId: 'real_estate',
    mode: 'story',
    categories: ['business'],
    img: bizLuxuryPenthouseImg,
    fallbackImg: bizLuxuryPenthouseImg,
    idea: 'A luxury 60-second real estate listing walkthrough of a sunset glass penthouse with an infinity pool overlooking the city skyline',
    keywords: ['real estate', 'luxury', 'penthouse', 'property', 'house', 'tour', 'business', 'listing'],
    tall: true,
    formatLabel: '60s Reel · Real Estate',
  },
  {
    id: 'woodfire-smash-burger',
    title: 'Wood-Fire Smash Burger',
    hook: 'Melting cheddar, toasted brioche, and rising oak-fire embers—a mouthwatering restaurant promo.',
    styleLabel: 'Food Promo',
    styleKey: 'cinema',
    packId: 'restaurant_promo',
    mode: 'story',
    categories: ['business'],
    img: bizArtisanBurgerImg,
    fallbackImg: bizArtisanBurgerImg,
    idea: 'A sizzling 60-second local restaurant promo showcasing a handcrafted wood-fired double smash burger and weekend chef special',
    keywords: ['restaurant', 'burger', 'food', 'cafe', 'promo', 'business', 'ad', 'local'],
    tall: false,
    formatLabel: '60s Reel · Restaurant',
  },
  {
    id: 'golden-product-launch',
    title: 'Golden Product Launch Ad',
    hook: 'Turn any brand offer, app, or online shop into a sleek 60-second vertical launch commercial.',
    styleLabel: 'Brand Promo',
    styleKey: 'cinema',
    packId: 'motivation',
    mode: 'story',
    categories: ['business'],
    img: '/assets/promo/loopreel_promo_scene_1.jpg',
    fallbackImg: bizLuxuryPenthouseImg,
    idea: 'A high-converting 60-second product launch commercial highlighting one bold problem, an effortless solution, and a clear weekend offer',
    keywords: ['brand', 'product', 'launch', 'business', 'commercial', 'marketing', 'promo', 'ad'],
    tall: true,
    formatLabel: '60s Reel · Product Ad',
  },

  // ======================== 3C. STORYTIME (3 EXCLUSIVE CARDS) ========================
  {
    id: 'midnight-diner-confession',
    title: 'Midnight Diner Confession',
    hook: 'I parked outside the rainy 24-hour diner at 1 AM—and overheard the truth nobody told me.',
    styleLabel: 'Reddit Storytime',
    styleKey: 'cinema',
    packId: 'reddit_story',
    mode: 'story',
    categories: ['storytime'],
    img: storyRedditMidnightImg,
    fallbackImg: storyRedditMidnightImg,
    idea: 'At 1 AM outside a rainy neon midnight diner, a stranger sat at my counter and revealed a 10-year secret that changed everything',
    keywords: ['reddit', 'storytime', 'confession', 'diner', 'midnight', 'plot twist', 'drama'],
    tall: true,
    formatLabel: '60s Story · Reddit',
  },
  {
    id: 'er-doctor-promise',
    title: "The Pediatrician's Promise",
    hook: 'Fifteen years after one warm checkup with her teddy bear, the same little girl walked back in wearing scrubs.',
    styleLabel: 'True Medical Story',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['storytime'],
    img: sceneDoctorChildImg,
    fallbackImg: sceneDoctorChildImg,
    idea: 'A kind pediatrician calms a frightened little girl holding her teddy bear—and fifteen years later she returns as a fellow doctor',
    keywords: ['doctor', 'hospital', 'medical', 'storytime', 'heartwarming', 'true story', 'emotional'],
    tall: false,
    formatLabel: '60s Story · True',
  },
  {
    id: 'note-under-cushion',
    title: 'The Couch Jump Rule',
    hook: 'Every parent swears they have one ironclad living-room rule—until Saturday morning laughter breaks it.',
    styleLabel: 'Family Moment',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['storytime'],
    img: sceneToddlerHomeImg,
    fallbackImg: sceneToddlerHomeImg,
    idea: 'A joyful toddler turns the sunlit living room couch into her favorite trampoline while her parents laugh and turn it into a safe Saturday tradition',
    keywords: ['family', 'toddler', 'couch', 'sofa', 'parenting', 'heartwarming', 'home'],
    tall: true,
    formatLabel: '60s Story · Family',
  },

  // ======================== 4. ANIMALS (4 EXCLUSIVE CARDS) ========================
  {
    id: 'lion-who-remembered',
    title: 'The Lion Who Remembered',
    hook: 'Seven years after the rescue, the wild lion heard one whistle across the valley.',
    styleLabel: 'Wild Rescue',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['animals'],
    img: transformLionImg,
    fallbackImg: transformLionImg,
    idea: 'Seven years after two brothers released a rescued lion cub, he recognized their whistle and ran straight into their arms',
    keywords: ['lion', 'rescue', 'savanna', 'emotional', 'animals'],
    tall: true,
    formatLabel: '60s Story · Wild',
  },
  {
    id: 'gentle-giant-promise',
    title: 'The Elephant Never Forgot',
    hook: 'Twelve years later, the herd walked 14 miles straight to their rescuer’s front porch.',
    styleLabel: 'True Wildlife',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['animals'],
    img: transformElephantImg,
    fallbackImg: transformElephantImg,
    idea: 'Twelve years after a conservationist saved an elephant herd, they walked 14 miles back to stand quietly outside his porch',
    keywords: ['elephant', 'herd', 'true story', 'emotional', 'animals'],
    tall: false,
    formatLabel: '60s Story · Wild',
  },
  {
    id: 'penguin-5000-miles',
    title: 'The Penguin Who Returned',
    hook: 'Every year he swam 5,000 miles back just to greet the fisherman who saved him.',
    styleLabel: 'Ocean Journey',
    styleKey: 'pixar',
    packId: 'true_story',
    mode: 'story',
    categories: ['animals'],
    img: transformPenguinImg,
    fallbackImg: transformPenguinImg,
    idea: 'A tiny penguin rescued from an oil slick swims five thousand miles back every single year to visit his rescuer',
    keywords: ['penguin', 'ocean', 'true story', 'heartwarming', 'animals'],
    tall: true,
    formatLabel: '60s Story · True',
  },
  {
    id: 'cheeky-monkey-bounce',
    title: 'Jungle Monkey Mode',
    hook: 'Bring a playful jungle monkey scene to life with bouncy sunlit rainforest motion.',
    styleLabel: 'Animal Transform',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'monkey',
    categories: ['animals'],
    img: transformMonkeyImg,
    fallbackImg: transformMonkeyImg,
    idea: 'Playful expressive jungle monkey bouncing through dappled warm sunlight',
    keywords: ['monkey', 'jungle', 'prank', 'funny', 'animal', 'photo'],
    tall: false,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'wild-ridge-stallion',
    title: 'Wild Horse of the Ridge',
    hook: 'No fence ever held the wild stallion—until the winter storm trapped the lost foal.',
    styleLabel: 'Wild Spirit',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['animals'],
    img: transformHorseImg,
    fallbackImg: transformHorseImg,
    idea: 'A wild stallion leads a lost foal safely through a coastal storm back to the valley before dawn',
    keywords: ['horse', 'stallion', 'animals', 'wildlife', 'ocean', 'epic'],
    tall: true,
    formatLabel: '60s Story · Wild',
  },

  // ======================== 5. 3D PIXAR (4 DIVERSE NON-CAT WORLDS) ========================
  {
    id: 'pixar-inventor-robot',
    title: 'The Clockwork Attic Buddy',
    hook: 'She built a palm-sized brass robot in her attic—then one midnight spark woke him up.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    mode: 'story',
    categories: ['pixar'],
    img: pixarInventorRobotImg,
    fallbackImg: pixarInventorRobotImg,
    idea: 'A young girl inventor builds a tiny glowing brass clockwork robot in her candlelit attic and discovers it has a heart of its own',
    keywords: ['pixar', 'robot', 'inventor', '3d', 'workshop', 'heartwarming', 'magic'],
    tall: true,
    formatLabel: '60s Story · Pixar',
  },
  {
    id: 'pixar-cloud-astronaut',
    title: 'Boy Above the Cloud Treehouse',
    hook: 'Every sunset his cardboard helmet lifted him straight to the floating treehouse in the sky.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    mode: 'story',
    categories: ['pixar'],
    img: pixarCloudAstronautImg,
    fallbackImg: pixarCloudAstronautImg,
    idea: 'A daydreaming kid puts on a glowing brass helmet and floats up into sunset clouds to visit a magical floating treehouse island',
    keywords: ['pixar', 'astronaut', 'clouds', 'treehouse', 'adventure', '3d', 'dream'],
    tall: false,
    formatLabel: '60s Story · Pixar',
  },
  {
    id: 'pixar-deep-submarine',
    title: 'The Secret Coral Reef Sub',
    hook: 'Two hundred feet below the harbor, a baby sea turtle knocked right on his submarine glass.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    packId: 'true_story',
    mode: 'story',
    categories: ['pixar'],
    img: pixarDeepSubmarineImg,
    fallbackImg: pixarDeepSubmarineImg,
    idea: 'A brave young explorer in a tiny yellow submarine dives into a glowing turquoise reef and befriends a baby sea turtle',
    keywords: ['pixar', 'submarine', 'ocean', 'turtle', 'jellyfish', 'underwater', '3d'],
    tall: false,
    formatLabel: '60s Story · Pixar',
  },
  {
    id: 'tiny-block-rescue',
    title: 'Tiny Block Fire Rescue',
    hook: 'One brave brick-sized knight climbs the tallest tower in the playroom kingdom.',
    styleLabel: 'Toy Blocks',
    styleKey: 'blocks',
    packId: 'true_story',
    mode: 'story',
    categories: ['pixar'],
    img: altBlockWorldImg,
    fallbackImg: altBlockWorldImg,
    idea: 'A miniature toy block hero builds a bridge out of spare bricks to save the floating playroom castle before bedtime',
    keywords: ['blocks', 'toy', 'lego', 'castle', 'rescue', '3d'],
    tall: true,
    formatLabel: '60s Story · Blocks',
  },

  // ======================== 6. SUSPENSE (4 EXCLUSIVE CARDS) ========================
  {
    id: 'baby-monitor-whisper',
    title: '3:12 AM Baby Monitor',
    hook: 'The monitor picked up a calm whisper from the empty hallway—then the lock clicked.',
    styleLabel: 'Suspense',
    styleKey: 'suspense',
    packId: 'horror',
    mode: 'story',
    categories: ['suspense'],
    img: altHorrorImg,
    fallbackImg: suspenseDeepImg,
    idea: 'At 3:12 AM my baby monitor picked up a calm whisper from the empty hallway — then the front lock clicked open',
    keywords: ['horror', 'suspense', 'baby monitor', 'scary', 'thriller', '3am'],
    tall: true,
    formatLabel: '60s Story · Chill',
  },
  {
    id: 'deep-corridor-knock',
    title: 'Below the Abyssal Trench',
    hook: 'Our deep-sea camera froze two miles down—when a shadow larger than the submarine drifted past the canyon walls.',
    styleLabel: 'Deep Suspense',
    styleKey: 'suspense',
    packId: 'horror',
    mode: 'story',
    categories: ['suspense'],
    img: suspenseDeepImg,
    fallbackImg: suspenseDeepImg,
    idea: 'Two miles beneath the ocean surface, a research camera captures a colossal shadowy creature gliding silently through a narrow underwater rock canyon',
    keywords: ['ocean', 'deep sea', 'trench', 'abyss', 'whale', 'suspense', 'mystery', 'thriller'],
    tall: false,
    formatLabel: '60s Story · Chill',
  },
  {
    id: 'emergency-second-chance',
    title: 'The 2 AM ER Dash',
    hook: 'One sudden fever in the middle of the night turned a quiet Tuesday into a rain-soaked race through Emergency doors.',
    styleLabel: 'Real Tension',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['suspense'],
    img: sceneEmergencyImg,
    fallbackImg: sceneEmergencyImg,
    idea: 'A terrified father carries his crying toddler through pouring rain straight to the hospital emergency room at 2 AM—and never forgets the nurse who stayed',
    keywords: ['father', 'hospital', 'emergency', 'er', 'emotional', 'rescue', 'true story'],
    tall: true,
    formatLabel: '60s Story · Drama',
  },
  {
    id: 'father-midnight-rush',
    title: 'Split-Second Living Room Save',
    hook: 'One startled shout across the living room turned an ordinary evening into a parent’s fastest reaction ever.',
    styleLabel: 'True Drama',
    styleKey: 'suspense',
    packId: 'true_story',
    mode: 'story',
    categories: ['suspense'],
    img: sceneFatherRushImg,
    fallbackImg: sceneFatherRushImg,
    idea: 'A father hears a sudden crash in the living room and lunges across the toys in one split second to catch his toddler before disaster strikes',
    keywords: ['family', 'rush', 'dramatic', 'suspense', 'true story', 'father'],
    tall: false,
    formatLabel: '60s Story · Drama',
  },

  // ======================== 7. PETS (3 EXCLUSIVE CARDS) ========================
  {
    id: 'dancing-pet-groove',
    title: 'Happy Pet Dance Groove',
    hook: 'Make your dog or pet bust out an upbeat bouncy studio dance routine in one tap.',
    styleLabel: 'Pet Dance',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'dog_pet_dance',
    categories: ['pets'],
    img: transformDogImg,
    fallbackImg: transformDogImg,
    idea: 'Happy golden dog performing an upbeat joyful dance in studio lighting',
    keywords: ['dog', 'dance', 'pet', 'funny', 'groove', 'viral', 'photo'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'midnight-bamboo-thief',
    title: 'Midnight Bamboo Thief',
    hook: 'Security cams caught the zoo’s smallest panda unlocking the snack gate every Friday.',
    styleLabel: 'Funny Pets',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'story',
    categories: ['pets'],
    img: transformPandaImg,
    fallbackImg: transformPandaImg,
    idea: 'A clever baby panda figures out how to open the bamboo pantry latch every Friday night and shares treats with the whole group',
    keywords: ['panda', 'bamboo', 'funny', 'zoo', 'heist'],
    tall: false,
    formatLabel: '60s Story · Funny',
  },
  {
    id: 'bunny-ear-wiggle',
    title: 'Fluffy Bunny Hop',
    hook: 'Turn any cute selfie or pet into a spring-meadow fluffy rabbit with twitching ears.',
    styleLabel: 'Cute Pet Clip',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'photo_transform',
    transformTemplateId: 'rabbit',
    categories: ['pets'],
    img: transformRabbitImg,
    fallbackImg: transformRabbitImg,
    idea: 'Adorable fluffy rabbit hopping cheerfully in a sunlit spring meadow',
    keywords: ['rabbit', 'bunny', 'cute', 'pet', 'photo', 'animal'],
    tall: true,
    formatLabel: 'Photo Video · 1-Tap',
  },
  {
    id: 'mayor-stubbs-cat',
    title: 'Mayor Stubbs the Cat',
    hook: 'An Alaskan town wrote in an orange tabby kitten—and re-elected him for 20 years.',
    styleLabel: 'True Pet Story',
    styleKey: 'pet',
    packId: 'true_story',
    mode: 'story',
    categories: ['pets'],
    img: transformCatImg,
    fallbackImg: transformCatImg,
    idea: 'Mayor Stubbs, the orange tabby cat who accidentally became mayor of an Alaskan town for 20 years',
    keywords: ['cat', 'mayor', 'stubbs', 'true story', 'funny', 'alaska', 'pets'],
    tall: false,
    formatLabel: '60s Story · True',
  },

  // ======================== 8. 8K CINEMA (3 EXCLUSIVE CARDS) ========================
  {
    id: 'dawn-cliff-sprint',
    title: '5 AM Coastal Cliff Sprint',
    hook: 'While the whole city stayed asleep, one relentless daily habit changed his entire year.',
    styleLabel: 'Motivation 8K',
    styleKey: 'cinema',
    packId: 'motivation',
    mode: 'story',
    categories: ['cinema'],
    img: cinemaDawnRunnerImg,
    fallbackImg: cinemaDawnRunnerImg,
    idea: 'Every morning at 5 AM before sunrise, an underdog runner trained alone on the coastal cliffs until nobody could match his discipline',
    keywords: ['motivation', 'discipline', 'running', 'sunrise', 'fitness', 'cinema', '8k', 'success'],
    tall: true,
    formatLabel: '60s Story · Motivation',
  },
  {
    id: 'kitchen-sink-promise',
    title: 'The Night I Snapped at the Sink',
    hook: 'After a double shift and a mountain of dishes, one honest outburst changed how our whole family talked.',
    styleLabel: 'Family Drama',
    styleKey: 'cinema',
    packId: 'reddit_story',
    mode: 'story',
    categories: ['cinema'],
    img: sceneDadDishesImg,
    fallbackImg: sceneDadDishesImg,
    idea: 'An exhausted father finally loses his patience standing over a sink full of dishes—until an honest late-night talk teaches the whole family to show up for each other',
    keywords: ['dad', 'father', 'family', 'drama', 'kitchen', 'sink', 'storytime', 'honest'],
    tall: false,
    formatLabel: '60s Story · Drama',
  },
  {
    id: 'safe-home-story',
    title: 'The Quiet Family Promise',
    hook: 'Every Sunday morning he set one extra mug on the counter—and never missed a week.',
    styleLabel: 'Heartfelt 8K',
    styleKey: 'cinema',
    packId: 'true_story',
    mode: 'story',
    categories: ['cinema'],
    img: sceneSafeHomeImg,
    fallbackImg: sceneSafeHomeImg,
    idea: 'A quiet family tradition kept alive for twenty years turned an ordinary Sunday morning into an unforgettable reunion',
    keywords: ['family', 'heartwarming', 'home', 'cinema', 'true story'],
    tall: true,
    formatLabel: '60s Story · 8K',
  },

  // ======================== 9. DARK HISTORY (3 EXCLUSIVE CARDS) ========================
  {
    id: 'vanished-lighthouse',
    title: "The Harbor Scholar's Ledger",
    hook: 'Every rainy night he updated the harbor map by candlelight—searching for one ship missing since 1924.',
    styleLabel: 'Dark History',
    styleKey: 'dark_history',
    packId: 'horror',
    mode: 'story',
    categories: ['history'],
    img: altDarkHistoryImg,
    fallbackImg: altDarkHistoryImg,
    idea: 'In a candlelit Gothic harbor library during a storm, an old scholar discovers a forgotten 1924 shipping ledger pointing straight to the dock outside his window',
    keywords: ['library', 'scholar', 'harbor', 'history', 'mystery', 'dark', 'candlelight'],
    tall: true,
    formatLabel: '60s Story · History',
  },
  {
    id: 'charcoal-family-secret',
    title: 'Two Glowing Coals on the Table',
    hook: 'Nobody noticed the smoking embers left on the glass coffee table until the air turned thick with smoke.',
    styleLabel: 'Home Warning',
    styleKey: 'dark_history',
    packId: 'horror',
    mode: 'story',
    categories: ['history'],
    img: sceneCharcoalImg,
    fallbackImg: sceneCharcoalImg,
    idea: 'Two unattended glowing charcoal cubes sit smoking on a glass living-room coffee table—a tense cautionary tale about how seconds prevent disaster',
    keywords: ['charcoal', 'smoke', 'warning', 'safety', 'table', 'ember', 'suspense'],
    tall: false,
    formatLabel: '60s Story · Tension',
  },
  {
    id: 'victorian-gaslamp-1888',
    title: 'The 1888 Gaslamp Mystery',
    hook: 'Every foggy night in East London, one silent figure vanished beneath the stone arch.',
    styleLabel: 'Dark History',
    styleKey: 'dark_history',
    packId: 'horror',
    mode: 'story',
    categories: ['history'],
    img: historyVictorianAlleyImg,
    fallbackImg: historyVictorianAlleyImg,
    idea: 'In foggy 1888 Victorian London, a lone detective tracks an impossible vanishing footprints mystery beneath a flickering brass gaslamp',
    keywords: ['victorian', 'london', '1888', 'gaslamp', 'history', 'mystery', 'fog'],
    tall: true,
    formatLabel: '60s Story · History',
  },

  // ======================== 10. ANIME (4 AUTHENTIC ANIME & ILLUSTRATED CARDS) ========================
  {
    id: 'last-sakura-express',
    title: 'Last Sakura Express',
    hook: 'Every April at 6:12 PM, the twilight bridge train paused for ten seconds in falling petals.',
    styleLabel: 'Sakura Anime',
    styleKey: 'anime',
    packId: 'true_story',
    mode: 'story',
    categories: ['anime'],
    img: animeSakuraTrainImg,
    fallbackImg: animeSakuraTrainImg,
    idea: 'Every spring at sunset, a twilight Japanese commuter train crosses a cherry-blossom bridge carrying two old friends who promised to meet again',
    keywords: ['anime', 'sakura', 'train', 'japan', 'cherry blossom', 'sunset', 'cozy', 'romance'],
    tall: true,
    formatLabel: '60s Story · Anime',
  },
  {
    id: 'neon-rain-courier',
    title: 'Neon Rain Courier',
    hook: 'One last sealed drive across Sector 9 before the midnight curfew siren stops forever.',
    styleLabel: 'Cyber Anime',
    styleKey: 'anime',
    packId: 'true_story',
    mode: 'story',
    categories: ['anime'],
    img: altCyberAnimeImg,
    fallbackImg: altCyberAnimeImg,
    idea: 'A lone bike courier races through neon rain to deliver one sealed memory drive before the city shuts down at midnight',
    keywords: ['anime', 'cyberpunk', 'neon', 'rain', 'courier', 'sci-fi'],
    tall: false,
    formatLabel: '60s Story · Anime',
  },
  {
    id: 'whispering-lantern-woods',
    title: 'The Sunlit Valley Bridge',
    hook: 'Past the wildflower meadow and wooden footbridge lay the quietest valley anyone ever remembered.',
    styleLabel: 'Storybook Nature',
    styleKey: 'storybook',
    packId: 'true_story',
    mode: 'story',
    categories: ['anime'],
    img: altStorybookImg,
    fallbackImg: altStorybookImg,
    idea: 'A young traveler crosses a sunlit wooden footbridge through an Alpine wildflower valley beneath towering painted clouds to reach home before dusk',
    keywords: ['storybook', 'meadow', 'valley', 'bridge', 'flowers', 'cozy', 'nature', 'anime'],
    tall: true,
    formatLabel: '60s Story · Cozy',
  },
  {
    id: 'last-coin-arcade',
    title: 'Pixel Knight of the Aurora',
    hook: 'Standing high above the glowing rune village, one small cat knight vowed to guard the night sky.',
    styleLabel: 'Pixel Fantasy',
    styleKey: 'pixel',
    packId: 'true_story',
    mode: 'story',
    categories: ['anime'],
    img: altPixelArtImg,
    fallbackImg: altPixelArtImg,
    idea: 'Under shimmering northern lights, a tiny armored pixel-art cat knight watches over a glowing medieval town carved with ancient runes',
    keywords: ['pixel', 'cat', 'knight', 'aurora', 'fantasy', 'retro', 'village'],
    tall: false,
    formatLabel: '60s Story · Pixel',
  },

  // ======================== 11. MYTHOLOGY (3 EPIC MYTHOLOGY CARDS) ========================
  {
    id: 'olympus-thunder-trial',
    title: 'Thunder of Mount Olympus',
    hook: 'When the marble gates above the clouds cracked open, lightning answered across the sea.',
    styleLabel: 'Greek Myth',
    styleKey: 'mythology',
    packId: 'true_story',
    mode: 'story',
    categories: ['mythology'],
    img: mythologyOlympusZeusImg,
    fallbackImg: mythologyOlympusZeusImg,
    idea: 'High atop storm-lit Mount Olympus, an ancient Greek legend awakens when a mortal dares climb past the clouds to ask the sky god for mercy',
    keywords: ['olympus', 'zeus', 'greek', 'mythology', 'lightning', 'temple', 'epic'],
    tall: true,
    formatLabel: '60s Story · Myth',
  },
  {
    id: 'frost-wolf-fjords',
    title: 'Frost Wolf of the Fjords',
    hook: 'Under emerald northern lights, the silver guardian wolf awoke beside the glowing runestones.',
    styleLabel: 'Norse Myth',
    styleKey: 'mythology',
    packId: 'true_story',
    mode: 'story',
    categories: ['mythology'],
    img: mythNordicValkyrieImg,
    fallbackImg: mythNordicValkyrieImg,
    idea: 'Beneath the glowing emerald aurora of a Viking fjord, a legendary Norse frost wolf guards ancient runestones and guides a lost ship home',
    keywords: ['norse', 'viking', 'wolf', 'fenrir', 'aurora', 'mythology', 'runes', 'legend'],
    tall: false,
    formatLabel: '60s Story · Norse',
  },
  {
    id: 'anubis-twilight-gate',
    title: 'Guardian of the Golden Gate',
    hook: 'For four thousand years the torches before the pyramids never went out once.',
    styleLabel: 'Egyptian Myth',
    styleKey: 'mythology',
    packId: 'true_story',
    mode: 'story',
    categories: ['mythology'],
    img: mythologyEgyptAnubisImg,
    fallbackImg: mythologyEgyptAnubisImg,
    idea: 'Beneath the starry desert sky, the ancient legend of Anubis guarding the hidden golden chamber beneath the Great Pyramids comes alive',
    keywords: ['anubis', 'egypt', 'pyramids', 'mythology', 'ancient', 'pharaoh', 'legend'],
    tall: true,
    formatLabel: '60s Story · Myth',
  },
];

export function filterGalleryCards(
  category: GalleryCategory,
  options?: {
    searchQuery?: string;
    savedIds?: Set<string> | string[];
  }
): VisualGalleryCard[] {
  const savedSet =
    options?.savedIds instanceof Set
      ? options.savedIds
      : new Set<string>(options?.savedIds || []);
  const q = (options?.searchQuery || '').trim().toLowerCase();

  // When searching, search across ALL 44 templates across every tab so nothing is hidden
  if (q) {
    const base =
      category === 'saved'
        ? VISUAL_GALLERY_CARDS.filter((card) => savedSet.has(card.id))
        : VISUAL_GALLERY_CARDS;
    return base.filter((card) => {
      const haystack = [
        card.title,
        card.hook,
        card.styleLabel,
        card.formatLabel,
        card.idea,
        ...(card.keywords || []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }

  if (category === 'saved') {
    return VISUAL_GALLERY_CARDS.filter((card) => savedSet.has(card.id));
  }

  // Strictly exclusive per-tab filtering: zero cards repeat when switching tabs!
  return VISUAL_GALLERY_CARDS.filter((card) => card.categories.includes(category));
}
