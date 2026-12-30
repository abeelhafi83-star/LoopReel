import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Dices,
  Download,
  Film,
  Gift,
  ImagePlus,
  Layers,
  Loader2,
  Maximize2,
  MessageSquareText,
  Mic,
  Pause,
  PenLine,
  Play,
  RefreshCw,
  Search,
  Share2,
  Shield,
  Sparkles,
  Star,
  Type,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildInstantStoryPreview,
  DEFAULT_LOCKED_CAPTION_HIGHLIGHT,
  DEFAULT_LOCKED_CAPTION_LABEL,
  DEFAULT_LOCKED_CAPTION_STYLE,
  getTemplatePackById,
  isAnimalStoryText,
  loadPendingIdea,
  PREVIEW_CAPTION_OPTIONS,
  PREVIEW_VOICE_OPTIONS,
  purgeLegacyHomePreviewCache,
  refreshCuratedStoryBeats,
  savePendingIdea,
  type InstantStoryPreview,
  type TemplatePack,
} from '../data/templatePacks';
import { SceneImageWithFallback } from './SceneImageWithFallback';
import { logPreviewCreatedOnce, logTryFreeClickOnce } from '../data/activityTracker';
import { speakNarration, stopSpeech } from '../utils/speechAudio';
import type { AutopilotVoice } from '../data/autopilotFirestore';
import type { CaptionStyle } from '../types/renderManifest';
import type { TransformTemplateId } from '../data/transformTemplates';
import {
  markExitFeedbackTriggeredThisSession,
  markGuestPreviewSeen,
  submitGuestExitFeedback,
  type ExitFeedbackReason,
} from '../data/exitFeedback';
import { GuestUnlockCard, type GuestUnlockEmailCredentials } from './GuestUnlockCard';
import {
  auth,
  friendlyAuthError,
  sendEmailPasswordReset,
  shouldUseRedirectForOAuth,
} from '../firebase';
import type { BabyStepsLaunchConfig } from './GuestBabyStepsFlow';
import {
  JANITOR_GLOVE_STORY,
  LAMPO_TRAIN_DOG_STORY,
  LYNX_STRAY_KITTEN_STORY,
  StoryPreviewLightbox,
  getStoryPosterArtwork,
  isNonPetHumanStory,
  rankRealShowcase,
  sortRealShowcases,
  type PreviewShowcase,
} from './PreviewShell';
import { useAppLanguage, type AppLangCode } from '../data/i18n';
import { getWizardCopy } from '../data/wizardCopy';
import { buildViralCaptionPack } from '../utils/viralCaption';
import { copyTextToClipboard } from '../utils/clipboard';
import {
  FEATURED_SHOWCASE_ITEMS,
  filterGalleryCards,
  GALLERY_CATEGORIES,
  type FeaturedVideoShowcaseItem,
  type GalleryCategory,
  type VisualGalleryCard,
} from '../data/visualGallery';
import { localizeGalleryCard } from '../data/storyCardLocalizations';

import pixarScene1Img from '../assets/images/preview_scenes/pixar_scene_1_kitten_snow.jpg';
import pixarScene2Img from '../assets/images/preview_scenes/pixar_scene_2_lynx_meets_kitten.jpg';
import pixarScene3Img from '../assets/images/preview_scenes/pixar_scene_3_lynx_bond.jpg';
import pixarScene4Img from '../assets/images/preview_scenes/pixar_scene_4_lynx_sunset.jpg';
import lampoPosterImg from '../assets/images/preview_scenes/lampo_train_dog_poster.jpg';
import suspenseDeepImg from '../assets/images/preview_scenes/suspense_scene_deep.jpg';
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
} from '../data/styleThumbnails';
import stylePixarImg from '../assets/images/style_3d_cartoon_1798179768721.jpg';
import styleHorrorImg from '../assets/images/fresh_style_suspense_1798469952518.jpg';
import styleHorrorAltImg from '../assets/images/style_horror_thriller_1798179784021.jpg';
import stylePetImg from '../assets/images/style_viral_pets_1798180999019.jpg';
import sceneCinemaImg from '../assets/images/style_8k_cinema_1798179768286.jpg';
import sceneDarkImg from '../assets/images/fresh_style_dark_fantasy_1798469956430.jpg';
import sceneDarkHistoryAltImg from '../assets/images/style_dark_history_1798179767595.jpg';
import styleCyberAnimeImg from '../assets/images/fresh_style_anime_1798469955602.jpg';
import styleCyberAnimeAltImg from '../assets/images/style_cyber_anime_1798179768552.jpg';
import styleStorybookImg from '../assets/images/fresh_style_storybook_1798469956800.jpg';
import styleStorybookAltImg from '../assets/images/style_storybook_nature_1798179782838.jpg';
import styleMythologyImg from '../assets/images/style_mythology_1798179768900.jpg';
import styleBlockWorldImg from '../assets/images/fresh_style_toy_blocks_1798469956437.jpg';
import styleBlockWorldAltImg from '../assets/images/style_block_world_1798179768963.jpg';
import stylePixelArtImg from '../assets/images/fresh_style_pixel_art_1798469958128.jpg';
import stylePixelArtAltImg from '../assets/images/style_pixel_art_1798180998715.jpg';
import sceneCharcoalImg from '../assets/images/glowing_charcoal_table_1797826623923.jpg';
import sceneCatImg from '../assets/images/transform_cat_1798179783384.jpg';
import sceneDogImg from '../assets/images/transform_dog_1798179804822.jpg';
import sceneHeroHuskyImg from '../assets/images/transform_superhero_animal_1798179804342.jpg';
import pixarInventorRobotImg from '../assets/images/pixar_inventor_robot_1798478089120.jpg';
import pixarCloudAstronautImg from '../assets/images/pixar_cloud_astronaut_1798478087375.jpg';
import pixarDeepSubmarineImg from '../assets/images/pixar_deep_submarine_1798478089624.jpg';
import mythologyOlympusZeusImg from '../assets/images/mythology_olympus_zeus_1798478089647.jpg';
import mythNordicValkyrieImg from '../assets/images/myth_nordic_valkyrie_1798478422189.jpg';
import mythologyEgyptAnubisImg from '../assets/images/mythology_egypt_anubis_1798478091792.jpg';
import historyVictorianAlleyImg from '../assets/images/history_victorian_alley_1798478092325.jpg';
import animeSakuraTrainImg from '../assets/images/anime_sakura_train_1798478420837.jpg';
import cinemaDawnRunnerImg from '../assets/images/cinema_dawn_runner_1798478421934.jpg';
import bizLuxuryPenthouseImg from '../assets/images/biz_luxury_penthouse_1798478419247.jpg';
import storyRedditMidnightImg from '../assets/images/story_reddit_midnight_1798478419444.jpg';
import safeHomePosterImg from '../assets/images/safe_home_lesson_1797826678162.jpg';
import penguinPosterImg from '../assets/images/transform_penguin_1798179786923.jpg';

const SAVED_TEMPLATES_STORAGE_KEY = 'loopreel_saved_templates_v1';

type HomePreviewStyle =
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

/** 10 curated viral story hooks cycled by the Surprise Story dice pill */
const SURPRISE_STORY_HOOKS: Array<{
  idea: string;
  style: HomePreviewStyle;
  packId: TemplatePack['id'];
}> = [
  {
    idea: 'OFFICIALLY ADOPTED THE STRAY — the Leningrad Zoo lynx who refused to let a freezing stray kitten leave her enclosure',
    style: 'pixar',
    packId: 'true_story',
  },
  {
    idea: "Lampo: The Stray Dog Who Rode Italy's Express Trains Alone for 8 Years (1953–1961) — Every morning at 7:15 AM, a stray mutt boarded the train at Campiglia Marittima—and never missed his stop home",
    style: 'pixar',
    packId: 'true_story',
  },
  {
    idea: 'Mayor Stubbs, the orange tabby cat who accidentally became mayor of an Alaskan town for 20 years',
    style: 'pet',
    packId: 'true_story',
  },
  {
    idea: 'The quiet school janitor who kept every single lost winter glove for 20 years — until one graduation night',
    style: 'pixar',
    packId: 'true_story',
  },
  {
    idea: 'At 3:12 AM my baby monitor picked up a calm whisper from the empty hallway — then the front lock clicked open',
    style: 'suspense',
    packId: 'horror',
  },
  {
    idea: 'A stray dog walked 100 miles through snow to find the paramedic who shared half a sandwich with him',
    style: 'pixar',
    packId: 'true_story',
  },
  {
    idea: 'A cheeky tuxedo cat stages an elaborate kitchen heist for the birthday cake, then leaves one slice for the puppy',
    style: 'pet',
    packId: 'true_story',
  },
  {
    idea: 'A stranger quietly paid for her groceries, and at home she found a handwritten envelope taped under the milk',
    style: 'pixar',
    packId: 'true_story',
  },
  {
    idea: 'Every night at 11:47 PM our Ring camera caught an old lighthouse keeper knocking once on a door that no longer exists',
    style: 'suspense',
    packId: 'horror',
  },
  {
    idea: 'A rescue parrot learned one secret sentence from his former owner — and used it to reunite a family 8 years later',
    style: 'pet',
    packId: 'true_story',
  },
];

/** Verified 4-scene artwork matching Lynx story beats 1-to-1 */
const LYNX_SCENE_BACKDROPS: string[] = [
  pixarScene1Img,
  pixarScene2Img,
  pixarScene3Img,
  pixarScene4Img,
];

const STYLE_PRESET_LABEL: Record<HomePreviewStyle, string> = {
  pixar: '3D Animated Feature',
  suspense: 'Horror Thriller',
  pet: 'Viral Pets',
  cinema: 'Hyper-Realistic 8K Cinema',
  anime: 'Dark Cyberpunk Anime',
  dark_history: 'Dark Cinematic History',
  storybook: 'Storybook Nature',
  mythology: 'Mythology',
  blocks: 'Toy Block World',
  pixel: 'Pixel Art',
};

function resolveSafeHomeStyle(
  style: HomePreviewStyle,
  storyText?: string | null,
  packId?: TemplatePack['id']
): HomePreviewStyle {
  if (style === 'pet' && !isAnimalStoryText(storyText)) {
    return packId === 'horror' ? 'suspense' : 'cinema';
  }
  return style;
}

function resolveHomeStyleFromLabel(
  rawLabel?: string,
  packId?: TemplatePack['id'],
  storyText?: string | null
): HomePreviewStyle {
  const label = (rawLabel || '').toLowerCase();
  let resolved: HomePreviewStyle = 'pixar';
  if (label.includes('suspense') || label.includes('horror') || label.includes('thriller')) {
    resolved = 'suspense';
  } else if (label.includes('pet') || label.includes('cat') || label.includes('skit')) {
    resolved = 'pet';
  } else if (label.includes('realism') || label.includes('8k') || label.includes('cinema')) {
    resolved = 'cinema';
  } else if (label.includes('anime') || label.includes('cyber')) {
    resolved = 'anime';
  } else if (label.includes('dark') || label.includes('history') || label.includes('fantasy')) {
    resolved = 'dark_history';
  } else if (label.includes('storybook') || label.includes('ghibli') || label.includes('nature')) {
    resolved = 'storybook';
  } else if (label.includes('myth')) {
    resolved = 'mythology';
  } else if (label.includes('block') || label.includes('lego') || label.includes('toy')) {
    resolved = 'blocks';
  } else if (label.includes('pixel')) {
    resolved = 'pixel';
  } else if (packId === 'horror') {
    resolved = 'suspense';
  }
  return resolveSafeHomeStyle(resolved, storyText, packId);
}

const LYNX_FOUR_BEAT_NARRATION = [
  {
    label: 'Scene 1 · Hook',
    durationSec: 15,
    narration:
      'One freezing morning at the Leningrad Zoo, a tiny shivering stray kitten slipped through the iron bars right into the lynx enclosure.',
    visualPrompt:
      '3D Pixar wide shot of a tiny orange stray kitten in falling winter snow peeking through frosted iron zoo bars',
  },
  {
    label: 'Scene 2 · Tension',
    durationSec: 15,
    narration:
      'Zookeepers froze in terror as Linda, a full-grown wild lynx, stepped out of her den and locked eyes with the helpless kitten.',
    visualPrompt:
      '3D Pixar dramatic close-up of a large wild lynx gazing intently down at the tiny stray kitten in snowy pine trees',
  },
  {
    label: 'Scene 3 · Turning Point',
    durationSec: 15,
    narration:
      "One swipe would have ended it. Instead, the kitten trotted forward purring softly — and gently nudged the giant predator's cheek.",
    visualPrompt:
      '3D Pixar emotional warm sunlight shot of the kitten closing her eyes and nuzzling the smiling lynx cheek',
  },
  {
    label: 'Scene 4 · Forever Bond',
    durationSec: 15,
    narration:
      'From that winter morning on, Linda refused to let anyone separate them. The zoo officially adopted the stray — and they stayed best friends for life.',
    visualPrompt:
      '3D Pixar golden sunset finale of the lynx and stray kitten sitting side by side on a snowy rock overlooking the zoo',
  },
];

function applyLynxBeatsIfMatched(
  base: InstantStoryPreview,
  rawIdea: string
): InstantStoryPreview {
  if (!/lynx|leningrad|adopted the stray/i.test(rawIdea)) return base;
  return {
    ...base,
    title: LYNX_STRAY_KITTEN_STORY.title,
    totalDurationSec: 60,
    scenes: base.scenes.slice(0, 4).map((scene, idx) => {
      const beat = LYNX_FOUR_BEAT_NARRATION[idx];
      if (!beat) return scene;
      return {
        ...scene,
        index: idx,
        label: beat.label,
        durationSec: beat.durationSec,
        narration: beat.narration,
        visualPrompt: beat.visualPrompt,
        imageUrl: LYNX_SCENE_BACKDROPS[idx],
      };
    }),
  };
}

const HERO_CONVERSION_COPY: Record<
  AppLangCode,
  { headlineLead: string; headlineAccent: string; subtitle: string; ctaLabel: string }
> = {
  en: {
    headlineLead: 'Type one idea. Get a',
    headlineAccent: '60s Story Reel.',
    subtitle: 'Images, voice, captions. Free, no card.',
    ctaLabel: 'Make My Free 60s Story Reel',
  },
  es: {
    headlineLead: 'Escribe una idea. Obtén un',
    headlineAccent: 'Reel de Historia de 60s.',
    subtitle: 'Imágenes, voz, subtítulos. Gratis, sin tarjeta.',
    ctaLabel: 'Crear Mi Reel Gratis de 60s',
  },
  ar: {
    headlineLead: 'اكتب فكرة واحدة. احصل على',
    headlineAccent: 'ريل قصة 60 ثانية.',
    subtitle: 'صور، صوت، ترجمة. مجاناً، بدون بطاقة.',
    ctaLabel: 'اصنع ريل قصة 60 ثانية مجاناً',
  },
  fr: {
    headlineLead: 'Écrivez une idée. Obtenez un',
    headlineAccent: 'Story Reel de 60s.',
    subtitle: 'Images, voix, sous-titres. Gratuit, sans carte.',
    ctaLabel: 'Créer Mon Story Reel 60s Gratuit',
  },
  pt: {
    headlineLead: 'Digite uma ideia. Ganhe um',
    headlineAccent: 'Story Reel de 60s.',
    subtitle: 'Imagens, voz, legendas. Grátis, sem cartão.',
    ctaLabel: 'Criar Meu Story Reel 60s Grátis',
  },
  de: {
    headlineLead: 'Gib eine Idee ein. Hol dir ein',
    headlineAccent: '60s Story-Reel.',
    subtitle: 'Bilder, Stimme, Untertitel. Kostenlos, ohne Karte.',
    ctaLabel: 'Mein kostenloses 60s Story-Reel erstellen',
  },
  hi: {
    headlineLead: 'एक आइडिया लिखें। पाएं एक',
    headlineAccent: '60s स्टोरी रील।',
    subtitle: 'इमेज, वॉइस, कैप्शन। मुफ़्त, बिना कार्ड।',
    ctaLabel: 'मेरी मुफ़्त 60s स्टोरी रील बनाएं',
  },
  tr: {
    headlineLead: 'Bir fikir yaz. Al bir',
    headlineAccent: '60sn Hikâye Reel’i.',
    subtitle: 'Görseller, ses, altyazı. Ücretsiz, kartsız.',
    ctaLabel: 'Ücretsiz 60sn Hikâye Reel’imi Yap',
  },
  id: {
    headlineLead: 'Tulis satu ide. Dapatkan',
    headlineAccent: 'Story Reel 60 Detik.',
    subtitle: 'Gambar, suara, teks. Gratis, tanpa kartu.',
    ctaLabel: 'Buat Story Reel 60 Detik Gratis',
  },
  ja: {
    headlineLead: 'アイデアを1つ入力。',
    headlineAccent: '60秒のストーリーリールを作成。',
    subtitle: '画像、音声、字幕。無料、カード不要。',
    ctaLabel: '無料で60秒ストーリーリールを作成',
  },
};

function buildLynxStoryboardPreview(): InstantStoryPreview {
  const lynxBuilt = refreshCuratedStoryBeats(
    applyLynxBeatsIfMatched(
      buildInstantStoryPreview(
        LYNX_STRAY_KITTEN_STORY.title,
        getTemplatePackById('true_story')
      ),
      LYNX_STRAY_KITTEN_STORY.title
    )
  );
  return { ...lynxBuilt, visualStylePreset: STYLE_PRESET_LABEL.pixar };
}

function isLegacyBabyMonitorOrPixelSeed(saved: InstantStoryPreview | null): boolean {
  if (!saved) return false;
  const text = `${saved.title || ''} ${saved.idea || ''}`;
  const style = (saved.visualStylePreset || '').toLowerCase();
  if (/baby monitor|3:12\s*am.*(?:whisper|hallway)|front lock clicked open|ramen/i.test(text)) {
    return true;
  }
  if (
    saved.packId === 'horror' &&
    (style.includes('pixel') || style.includes('anime') || style.includes('cyber'))
  ) {
    return true;
  }
  return false;
}

interface ConversionHeroProps {
  isSignedIn: boolean;
  isSignInModalOpen?: boolean;
  availableVideoPasses: number;
  incomingIdeaVersion?: number;
  onPrimaryFreeClick: () => void;
  onSyncPreviewToStudio: (preview: InstantStoryPreview) => void;
  onUsePreviewForFreeVideo: (
    preview: InstantStoryPreview,
    opts?: {
      skipTryFreeLog?: boolean;
      openAutoPostAfterRender?: boolean;
      unlockAuth?:
        | { method: 'google' | 'apple' }
        | ({ method: 'email' } & GuestUnlockEmailCredentials);
    }
  ) => void | Promise<void>;
  onOpenPricing: () => void;
  onOpenTransform: (templateId?: TransformTemplateId) => void;
  onOpenTrueAiVideo?: () => void;
  onOpenCreateSeries: () => void;
  onOpenHookGenerator?: () => void;
  onOpenRewards?: () => void;
  onOpenAutoPost?: () => void;
  onOpenCreateWizard?: (initialIdea?: string) => void;
  onStartBabySteps?: (config: BabyStepsLaunchConfig) => void;
  onToast?: (message: string, type?: 'success' | 'info' | 'error') => void;
  showcases?: PreviewShowcase[];
  externalIdea?: { text: string; version: number; styleLabel?: string } | null;
}

type BuildStage = 'idle' | 'step1' | 'step2' | 'step3' | 'done';

export const ConversionHero: React.FC<ConversionHeroProps> = ({
  isSignedIn,
  isSignInModalOpen = false,
  incomingIdeaVersion = 0,
  onPrimaryFreeClick,
  onSyncPreviewToStudio,
  onUsePreviewForFreeVideo,
  onOpenPricing,
  onOpenTransform,
  onOpenTrueAiVideo,
  onOpenCreateSeries,
  onOpenHookGenerator,
  onOpenRewards,
  onOpenAutoPost,
  onOpenCreateWizard,
  onStartBabySteps,
  onToast,
  showcases = [],
  externalIdea = null,
}) => {
  const { copy, ui, lang } = useAppLanguage();
  const wc = useMemo(() => getWizardCopy(lang), [lang]);

  const [selectedPackId, setSelectedPackId] = useState<TemplatePack['id']>('true_story');
  const [previewStyle, setPreviewStyle] = useState<HomePreviewStyle>('pixar');
  const [studioTab, setStudioTab] = useState<'story' | 'tools'>('story');
  const [toolsCategory, setToolsCategory] = useState<'all' | 'video' | 'photo' | 'audio'>('all');
  const [activeGalleryCategory, setActiveGalleryCategory] = useState<GalleryCategory>('all');
  const [selectedGalleryCard, setSelectedGalleryCard] = useState<VisualGalleryCard | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showStickyBar, setShowStickyBar] = useState(false);
  const [primaryCtaInView, setPrimaryCtaInView] = useState(true);
  const [featuredInView, setFeaturedInView] = useState(true);
  const [savedTemplateIds, setSavedTemplateIds] = useState<string[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(SAVED_TEMPLATES_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  });
  const [customComposerOpen, setCustomComposerOpen] = useState(false);
  const [shortcutsExpanded, setShortcutsExpanded] = useState(false);
  const [templatesExpanded, setTemplatesExpanded] = useState(false);
  const [ideaInput, setIdeaInput] = useState('');
  const [surpriseIdx, setSurpriseIdx] = useState(0);
  const [typedPlaceholder, setTypedPlaceholder] = useState('');
  const [reducedMotion, setReducedMotion] = useState(false);

  const [buildStage, setBuildStage] = useState<BuildStage>('idle');
  const [preview, setPreview] = useState<InstantStoryPreview | null>(() => {
    if (typeof window !== 'undefined') {
      const tpl = (new URLSearchParams(window.location.search).get('template') || '')
        .trim()
        .toLowerCase();
      if (tpl === 'lynx') {
        return buildLynxStoryboardPreview();
      }
    }
    const saved = loadPendingIdea();
    if (saved && !isLegacyBabyMonitorOrPixelSeed(saved)) {
      return refreshCuratedStoryBeats(applyLynxBeatsIfMatched(saved, saved.idea));
    }
    return buildLynxStoryboardPreview();
  });
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [isPlayingPreview, setIsPlayingPreview] = useState(false);
  const [activeCaptionWordIdx, setActiveCaptionWordIdx] = useState(0);
  const [showVoiceCaptionTray, setShowVoiceCaptionTray] = useState(false);
  const [previewHeroImg, setPreviewHeroImg] = useState<string | null>(null);

  // Tap-to-unmute state for the top looping Lynx hero video
  const [heroVideoMuted, setHeroVideoMuted] = useState(true);

  // Fullscreen vertical lightbox for Quick Start story cards
  const [expandedQuickStory, setExpandedQuickStory] = useState<
    (PreviewShowcase & {
      idea: string;
      storyStyle: 'pixar' | 'suspense' | 'pet';
      packId: TemplatePack['id'];
    }) | null
  >(null);

  // Sign-Up Gate modal — opens ONLY when guest clicks Download MP4 / Upload / Export Full Video
  const [gateModalOpen, setGateModalOpen] = useState(false);
  const [gateIntent, setGateIntent] = useState<'download' | 'upload_post'>('download');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [unlockError, setUnlockError] = useState<string | null>(null);

  // Active Anti-Screen-Recording privacy blur curtain (unauthenticated previews only)
  const [privacyShieldActive, setPrivacyShieldActive] = useState(false);

  // Looping hero reel frame index (gives real animated motion on Home hero card even without external MP4)
  const [heroReelFrameIdx, setHeroReelFrameIdx] = useState(0);

  // Lightweight mobile-friendly inline 1-tap feedback bar state
  const [inlineFbBusy, setInlineFbBusy] = useState(false);
  const [inlineFbChoice, setInlineFbChoice] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.sessionStorage.getItem('loopreel_inline_fb_done_v1');
    } catch {
      return null;
    }
  });
  const [inlineFbNote, setInlineFbNote] = useState('');
  const [inlineFbDismissed, setInlineFbDismissed] = useState(false);
  const [copiedCaption, setCopiedCaption] = useState(false);
  const [copiedComment, setCopiedComment] = useState(false);
  const [isRemixing, setIsRemixing] = useState(false);
  const [isStoryAudioMuted, setIsStoryAudioMuted] = useState(false);
  const [playingSampleVoiceId, setPlayingSampleVoiceId] = useState<AutopilotVoice | null>(null);

  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const actionGridRef = useRef<HTMLDivElement | null>(null);
  const heroFirstScreenRef = useRef<HTMLDivElement | null>(null);
  const primaryCtaRef = useRef<HTMLButtonElement | null>(null);
  const featuredStripRef = useRef<HTMLDivElement | null>(null);
  const featuredVideoRefs = useRef<Array<HTMLVideoElement | null>>([]);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const ideaInputRef = useRef<HTMLTextAreaElement | null>(null);
  const previewCardRef = useRef<HTMLDivElement | null>(null);
  const voiceCaptionTrayRef = useRef<HTMLDivElement | null>(null);
  const stageTimersRef = useRef<number[]>([]);
  const playbackTimerRef = useRef<number | null>(null);
  const genSeqRef = useRef<number>(0);
  const deepLinkHandledRef = useRef<boolean>(false);
  const isStoryAudioMutedRef = useRef<boolean>(false);
  const activeVoiceRef = useRef<AutopilotVoice>(preview?.voice || 'Charon');
  const activeSceneIdxRef = useRef<number>(0);
  const isPlayingPreviewRef = useRef<boolean>(false);
  const captionPrefRef = useRef<{
    captionStyle: CaptionStyle;
    captionLabel: string;
    highlightColor: string;
  } | null>(
    preview?.captionStyle === 'none'
      ? {
          captionStyle: preview.captionStyle,
          captionLabel: preview.captionLabel,
          highlightColor: preview.highlightColor,
        }
      : null
  );
  const voicePrefRef = useRef<{
    voice: AutopilotVoice;
    voiceLabel: string;
  } | null>(null);

  const activePack = getTemplatePackById(selectedPackId);

  const clearStageTimers = useCallback(() => {
    for (const id of stageTimersRef.current) {
      window.clearTimeout(id);
    }
    stageTimersRef.current = [];
  }, []);

  const muteHeroVideo = useCallback(() => {
    setHeroVideoMuted(true);
    if (heroVideoRef.current) {
      heroVideoRef.current.muted = true;
    }
  }, []);

  const toggleHeroAudio = useCallback(() => {
    setHeroVideoMuted((prev) => {
      const next = !prev;
      const vid = heroVideoRef.current;
      if (vid) {
        vid.muted = next;
        if (!next) {
          stopSpeech();
          void vid.play().catch(() => {});
        }
      }
      return next;
    });
  }, []);

  const stopPreviewPlayback = useCallback(() => {
    stopSpeech();
    if (playbackTimerRef.current) {
      window.clearInterval(playbackTimerRef.current);
      playbackTimerRef.current = null;
    }
    isPlayingPreviewRef.current = false;
    setIsPlayingPreview(false);
    setPlayingSampleVoiceId(null);
  }, []);

  useEffect(() => {
    if (preview?.voice) {
      activeVoiceRef.current = preview.voice;
    }
  }, [preview?.voice]);

  useEffect(() => {
    activeSceneIdxRef.current = activeSceneIdx;
  }, [activeSceneIdx]);

  useEffect(() => {
    isPlayingPreviewRef.current = isPlayingPreview;
  }, [isPlayingPreview]);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  useEffect(() => {
    return () => {
      stopPreviewPlayback();
      clearStageTimers();
    };
  }, [stopPreviewPlayback, clearStageTimers]);

  // Smooth looping story reel beat for the top Lynx & Stray Kitten hero card
  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setHeroReelFrameIdx((prev) => (prev + 1) % 3);
    }, 3200);
    return () => window.clearInterval(id);
  }, [reducedMotion]);

  // Persist bookmarked template IDs
  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_TEMPLATES_STORAGE_KEY, JSON.stringify(savedTemplateIds));
    } catch {
      // ignore storage quota / private mode errors
    }
  }, [savedTemplateIds]);

  // Show compact sticky bar ONLY once user scrolls past the 2x2 action grid
  useEffect(() => {
    const el = actionGridRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0.05 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Track the main hero CTA button itself so the sticky bottom CTA ONLY appears once
  // the main button has scrolled completely off the top of the viewport (zero duplicate CTAs).
  useEffect(() => {
    const el = primaryCtaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setPrimaryCtaInView(entry.isIntersecting || entry.boundingClientRect.top >= 0);
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [buildStage]);

  // Pause Featured strip videos whenever scrolled offscreen to keep mobile 60fps
  useEffect(() => {
    const el = featuredStripRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setFeaturedInView(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    featuredVideoRefs.current.forEach((vid) => {
      if (!vid) return;
      if (featuredInView && !reducedMotion && !selectedGalleryCard) {
        void vid.play().catch(() => {});
      } else {
        vid.pause();
      }
    });
  }, [featuredInView, reducedMotion, selectedGalleryCard]);

  // Close Full-Screen Template Preview on Escape
  useEffect(() => {
    if (!selectedGalleryCard) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedGalleryCard(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selectedGalleryCard]);

  // Close sign-up gate automatically if user signs in
  useEffect(() => {
    if (isSignedIn) {
      setGateModalOpen(false);
      setUnlockBusy(false);
      setPrivacyShieldActive(false);
    }
  }, [isSignedIn]);

  // Reset spinner whenever guest unlock modal closes
  useEffect(() => {
    if (!gateModalOpen) {
      setUnlockBusy(false);
    }
  }, [gateModalOpen]);

  // Active anti-capture deterrence listeners on unauthenticated preview
  // NOTE: Intentionally excludes window `blur` so mobile keyboards, address bars, and sign-in sheets
  // never trigger a false-positive blur curtain over the user's preview.
  useEffect(() => {
    if (isSignedIn || !preview) {
      setPrivacyShieldActive(false);
      return;
    }

    let resetTimer: number | null = null;
    const triggerTemporaryShield = () => {
      setPrivacyShieldActive(true);
      if (resetTimer) window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        if (!document.hidden) {
          setPrivacyShieldActive(false);
        }
      }, 2400);
    };

    const onVisibilityChange = () => {
      setPrivacyShieldActive(document.hidden);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      const isPrintScreen = e.key === 'PrintScreen';
      const isMacShot =
        (e.metaKey || e.ctrlKey) && e.shiftKey && ['3', '4', '5', 's', 'S'].includes(e.key);
      if (isPrintScreen || isMacShot) {
        triggerTemporaryShield();
      }
    };

    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      if (resetTimer) window.clearTimeout(resetTimer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isSignedIn, preview]);

  // Sync external remix idea (from Inspire or My Videos) and rebuild storyboard immediately
  useEffect(() => {
    if (!externalIdea?.text) return;
    const resolvedStyle = resolveHomeStyleFromLabel(
      externalIdea.styleLabel,
      undefined,
      externalIdea.text
    );
    const nextPackId: TemplatePack['id'] = resolvedStyle === 'suspense' ? 'horror' : 'true_story';
    setStudioTab('story');
    setCustomComposerOpen(true);
    setIdeaInput(externalIdea.text);
    setPreviewStyle(resolvedStyle);
    setSelectedPackId(nextPackId);
    launchBuild(externalIdea.text, getTemplatePackById(nextPackId), resolvedStyle, null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [externalIdea]);

  // Deep link ?template=lynx — auto-open built Lynx Quick Start preview, ready to tap Make (zero paid calls)
  useEffect(() => {
    purgeLegacyHomePreviewCache();
    if (typeof window === 'undefined' || deepLinkHandledRef.current) return;
    const params = new URLSearchParams(window.location.search);
    const templateParam = (params.get('template') || '').trim().toLowerCase();
    if (templateParam !== 'lynx') return;

    deepLinkHandledRef.current = true;
    const lynxPreview = buildLynxStoryboardPreview();

    setSelectedPackId('true_story');
    setPreviewStyle('pixar');
    setIdeaInput(LYNX_STRAY_KITTEN_STORY.title);
    setPreviewHeroImg(pixarScene4Img);
    setPreview(lynxPreview);
    setBuildStage('done');
    setShortcutsExpanded(false);
    setTemplatesExpanded(false);
    setCustomComposerOpen(false);
    setActiveSceneIdx(0);
    setActiveCaptionWordIdx(0);
    savePendingIdea(lynxPreview);
    onSyncPreviewToStudio(lynxPreview);
    if (!isSignedIn) markGuestPreviewSeen();

    window.setTimeout(() => {
      previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Restore saved pending preview across reloads (unless overridden by ?template=lynx)
  useEffect(() => {
    purgeLegacyHomePreviewCache();
    if (typeof window !== 'undefined') {
      const tpl = (new URLSearchParams(window.location.search).get('template') || '')
        .trim()
        .toLowerCase();
      if (tpl === 'lynx' && incomingIdeaVersion === 0) return;
    }
    const saved = loadPendingIdea();
    if (!saved || (incomingIdeaVersion === 0 && isLegacyBabyMonitorOrPixelSeed(saved))) {
      const lynxPreview = buildLynxStoryboardPreview();
      setSelectedPackId('true_story');
      setPreviewStyle('pixar');
      setPreviewHeroImg(pixarScene4Img);
      setIdeaInput('');
      setPreview(lynxPreview);
      setShortcutsExpanded(false);
      setTemplatesExpanded(false);
      setCustomComposerOpen(false);
      if (incomingIdeaVersion === 0 && isLegacyBabyMonitorOrPixelSeed(saved)) {
        savePendingIdea(lynxPreview);
        onSyncPreviewToStudio(lynxPreview);
      }
      return;
    }
    const safeStyle = resolveHomeStyleFromLabel(
      saved.visualStylePreset,
      saved.packId,
      `${saved.title} ${saved.idea}`
    );
    setSelectedPackId(saved.packId);
    setIdeaInput(saved.idea);
    setPreviewStyle(safeStyle);
    setPreview(
      refreshCuratedStoryBeats(
        applyLynxBeatsIfMatched(
          {
            ...saved,
            visualStylePreset: STYLE_PRESET_LABEL[safeStyle],
          },
          saved.idea
        )
      )
    );
    setActiveSceneIdx(0);
    setActiveCaptionWordIdx(0);
    if (incomingIdeaVersion > 0) {
      setShortcutsExpanded(true);
      window.setTimeout(() => {
        ideaInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 80);
    } else {
      setShortcutsExpanded(false);
      setTemplatesExpanded(false);
      setCustomComposerOpen(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingIdeaVersion]);

  // Smooth auto-typing placeholder in active language
  useEffect(() => {
    const examples = copy.home.placeholderExamples;
    if (reducedMotion) {
      setTypedPlaceholder(examples[0]);
      return;
    }
    let exampleIdx = 0;
    let charIdx = 0;
    let deleting = false;
    let timer = 0;

    const tick = () => {
      const current = examples[exampleIdx] || examples[0];
      if (!deleting) {
        charIdx += 1;
        setTypedPlaceholder(current.slice(0, charIdx));
        if (charIdx >= current.length) {
          deleting = true;
          timer = window.setTimeout(tick, 1800);
          return;
        }
        timer = window.setTimeout(tick, 32);
      } else {
        charIdx -= 3;
        setTypedPlaceholder(current.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          deleting = false;
          exampleIdx = (exampleIdx + 1) % examples.length;
          timer = window.setTimeout(tick, 280);
          return;
        }
        timer = window.setTimeout(tick, 15);
      }
    };
    timer = window.setTimeout(tick, 240);
    return () => window.clearTimeout(timer);
  }, [copy.home.placeholderExamples, reducedMotion]);

  // Real showcases (promo filtered out, ranked Lynx -> Lampo -> Stubbs -> Janitor)
  const orderedShowcases = useMemo(() => sortRealShowcases(showcases), [showcases]);

  // #1 Featured Hero Story is ALWAYS Leningrad Zoo Lynx & Stray Kitten bound to its verified R2 .mp4 + cover
  const heroStory = useMemo(() => {
    const lynxMatch = orderedShowcases.find((item) => rankRealShowcase(item.title) === 0);
    return {
      title:
        lang === 'es'
          ? 'Adoptó oficialmente al gatito callejero — el lince del zoológico de Leningrado'
          : lang === 'ar'
            ? 'تبنّت القطة الضالة رسمياً — وشق حديقة لينينغراد والقطة الصغيرة'
            : LYNX_STRAY_KITTEN_STORY.title,
      label: LYNX_STRAY_KITTEN_STORY.label,
      videoUrl: LYNX_STRAY_KITTEN_STORY.videoUrl || lynxMatch?.videoUrl || '',
      coverUrl: LYNX_STRAY_KITTEN_STORY.coverUrl || lynxMatch?.coverUrl || pixarScene4Img,
    };
  }, [orderedShowcases, lang]);

  const heroReelFrames = useMemo(
    () => [
      {
        img: pixarScene1Img,
        caption:
          lang === 'ar'
            ? 'تسللت قطة صغيرة متجمدة إلى قفص الوشق…'
            : lang === 'es'
              ? 'Un gatito helado se coló dentro del recinto del lince…'
              : 'A freezing stray kitten slipped inside the lynx enclosure…',
      },
      {
        img: pixarScene2Img,
        caption:
          lang === 'ar'
            ? 'هرع حراس الحديقة خشية وقوع الأسوأ…'
            : lang === 'es'
              ? 'Los cuidadores corrieron temiendo lo peor…'
              : 'Zookeepers rushed over, fearing the worst…',
      },
      {
        img: pixarScene3Img,
        caption:
          lang === 'ar'
            ? 'ضمّتها الوشق إليها — وتبنّت القطة الصغيرة رسمياً.'
            : lang === 'es'
              ? 'El lince la acercó — y adoptó oficialmente al gatito callejero.'
              : 'The lynx pulled her close — and officially adopted the stray.',
      },
    ],
    [lang]
  );

  const quickStarts = useMemo(() => {
    const localized =
      lang === 'es'
        ? {
            heroLabel: 'Héroe Animal Real',
            pixarLabel: 'Historia 3D Pixar',
            lynxTitle: 'Adoptó oficialmente al gatito callejero — el lince del zoológico de Leningrado',
            lynxSub: 'Un gatito helado entró al recinto de un lince—y el depredador se negó a soltarlo',
            lampoTitle: 'Lampo: El perro callejero que viajó solo en tren por Italia 8 años (1953–1961)',
            lampoSub: 'Cada mañana a las 7:15 AM subía al tren en Campiglia Marittima—y nunca perdía su parada',
            stubbsTitle: 'Alcalde Stubbs, el gato que gobernó un pueblo durante 20 años',
            stubbsSub: 'Los vecinos de Talkeetna eligieron a un gatito naranja y lo reelegían cada año',
            janitorTitle: 'El conserje que nunca tiró un guante perdido',
            janitorSub: 'Durante 20 inviernos lavó y guardó cada guante perdido—hasta la noche de graduación',
          }
        : lang === 'ar'
          ? {
              heroLabel: 'بطل حيواني حقيقي',
              pixarLabel: 'قصة 3D بيكسار',
              lynxTitle: 'تبنّت القطة الضالة رسمياً — وشق حديقة لينينغراد والقطة الصغيرة',
              lynxSub: 'تسللت قطة صغيرة متجمدة إلى قفص الوشق—فرفضت الوشق تركها تغادر',
              lampoTitle: 'لامبو: الكلب الضال الذي ركب قطارات إيطاليا وحده لثماني سنوات (1953–1961)',
              lampoSub: 'كل صباح الساعة 7:15 كان يركب القطار السريع في إيطاليا ولا يفوّت محطته أبداً',
              stubbsTitle: 'العمدة ستابس، القطة التي أدارت بلدة في ألاسكا 20 عاماً',
              stubbsSub: 'صوّت سكان تالكيتنا لقط برتقالي وظل عمدتهم لعقدين كاملين',
              janitorTitle: 'العامل الذي لم يتخلّ أبداً عن قفاز ضائع',
              janitorSub: 'طوال 20 شتاءً غسل واحتفظ بكل قفاز مفقود حتى ليلة التخرج',
            }
          : null;

    const curated = [
      {
        id: 'quick-0',
        label: localized?.heroLabel || LYNX_STRAY_KITTEN_STORY.label,
        title: localized?.lynxTitle || LYNX_STRAY_KITTEN_STORY.title,
        subtitle: localized?.lynxSub || LYNX_STRAY_KITTEN_STORY.subtitle,
        idea: LYNX_STRAY_KITTEN_STORY.title,
        videoUrl: LYNX_STRAY_KITTEN_STORY.videoUrl,
        coverUrl: pixarScene4Img,
        fallbackImg: pixarScene4Img,
        style: 'pixar' as const,
      },
      {
        id: 'quick-1',
        label: localized?.heroLabel || LAMPO_TRAIN_DOG_STORY.label,
        title: localized?.lampoTitle || LAMPO_TRAIN_DOG_STORY.title,
        subtitle: localized?.lampoSub || LAMPO_TRAIN_DOG_STORY.subtitle,
        idea: `${LAMPO_TRAIN_DOG_STORY.title} — ${LAMPO_TRAIN_DOG_STORY.subtitle}`,
        videoUrl: undefined,
        coverUrl: lampoPosterImg,
        fallbackImg: lampoPosterImg,
        style: 'pixar' as const,
      },
      {
        id: 'quick-2',
        label: localized?.heroLabel || 'True Animal Hero',
        title: localized?.stubbsTitle || 'Mayor Stubbs, the cat who ran a town for 20 years',
        subtitle:
          localized?.stubbsSub ||
          'Talkeetna residents wrote in an orange tabby kitten—and kept him as mayor for two decades',
        idea: 'Mayor Stubbs, the cat who ran a town for 20 years',
        videoUrl: undefined,
        coverUrl: sceneCatImg,
        fallbackImg: sceneCatImg,
        style: 'pet' as const,
      },
      {
        id: 'quick-3',
        label: localized?.pixarLabel || JANITOR_GLOVE_STORY.label,
        title: localized?.janitorTitle || JANITOR_GLOVE_STORY.title,
        subtitle: localized?.janitorSub || JANITOR_GLOVE_STORY.subtitle,
        idea: JANITOR_GLOVE_STORY.title,
        videoUrl: JANITOR_GLOVE_STORY.videoUrl,
        coverUrl: stylePixarImg,
        fallbackImg: stylePixarImg,
        style: 'pixar' as const,
      },
    ];

    return curated.map((item, idx) => {
      const match = orderedShowcases.find((sc) => rankRealShowcase(sc.title) === idx);
      return {
        ...item,
        videoUrl: item.videoUrl || match?.videoUrl || undefined,
        coverUrl: item.coverUrl || item.fallbackImg,
        packId: 'true_story' as TemplatePack['id'],
      };
    });
  }, [orderedShowcases, lang]);

  const activeScene = useMemo(() => {
    if (!preview || preview.scenes.length === 0) return null;
    return preview.scenes[activeSceneIdx] || preview.scenes[0];
  }, [preview, activeSceneIdx]);

  const activeCaptionWords = useMemo(() => {
    if (!activeScene) return [];
    return activeScene.narration.split(/\s+/).filter(Boolean);
  }, [activeScene]);

  const previewStoryText = useMemo(() => {
    if (!preview) return ideaInput;
    return `${preview.title} ${preview.idea} ${preview.scenes.map((s) => s.narration).join(' ')}`;
  }, [preview, ideaInput]);

  const effectivePreviewStyle = useMemo(
    () => resolveSafeHomeStyle(previewStyle, previewStoryText, preview?.packId),
    [previewStyle, previewStoryText, preview?.packId]
  );

  // Single source of truth: every scene resolves to one exact `scene.imageUrl` used by BOTH main preview and thumbnail.
  // Never substitute unrelated stock (bridge/water/dad/pets) when a story has no matching scene asset yet.
  const resolvedPreviewScenes = useMemo(() => {
    if (!preview) return [];
    const isLynxStory = Boolean(
      previewStoryText && /lynx|leningrad|adopted the stray/i.test(previewStoryText)
    );
    return preview.scenes.map((scene, idx) => {
      const explicitUrl = (scene.imageUrl || '').trim();
      const matchedUrl = explicitUrl || (isLynxStory ? LYNX_SCENE_BACKDROPS[idx] || '' : '');
      return {
        ...scene,
        imageUrl: matchedUrl,
      };
    });
  }, [preview, previewStoryText]);

  const activeResolvedScene = useMemo(() => {
    if (resolvedPreviewScenes.length === 0) return null;
    return resolvedPreviewScenes[activeSceneIdx] || resolvedPreviewScenes[0];
  }, [resolvedPreviewScenes, activeSceneIdx]);

  const startAnimatedPreview = useCallback(
    (targetPreview: InstantStoryPreview, startScene = 0) => {
      stopPreviewPlayback();
      const scenes = targetPreview.scenes;
      if (!scenes.length) return;

      activeVoiceRef.current = targetPreview.voice;
      activeSceneIdxRef.current = startScene;
      isPlayingPreviewRef.current = true;
      setIsPlayingPreview(true);
      setActiveSceneIdx(startScene);
      setActiveCaptionWordIdx(0);

      let currentScene = startScene;
      let wordCursor = 0;

      const speakCurrentScene = (idx: number) => {
        if (isStoryAudioMutedRef.current) return;
        const line = scenes[idx]?.narration;
        if (!line) return;
        const voiceMeta =
          PREVIEW_VOICE_OPTIONS.find((v) => v.id === activeVoiceRef.current) ||
          PREVIEW_VOICE_OPTIONS[0];
        speakNarration(
          line,
          voiceMeta.rate,
          undefined,
          undefined,
          undefined,
          voiceMeta.pitch
        );
      };

      if (heroVideoRef.current) {
        heroVideoRef.current.muted = true;
      }
      setHeroVideoMuted(true);
      speakCurrentScene(currentScene);

      playbackTimerRef.current = window.setInterval(() => {
        const words = (scenes[currentScene]?.narration || '').split(/\s+/).filter(Boolean);
        wordCursor += 1;
        if (wordCursor < words.length) {
          setActiveCaptionWordIdx(wordCursor);
        } else {
          // Advance to next scene seamlessly (looping storyboard)
          currentScene = (currentScene + 1) % scenes.length;
          wordCursor = 0;
          activeSceneIdxRef.current = currentScene;
          setActiveSceneIdx(currentScene);
          setActiveCaptionWordIdx(0);
          speakCurrentScene(currentScene);
        }
      }, 330);
    },
    [stopPreviewPlayback]
  );

  const handleToggleStoryAudioMute = useCallback(() => {
    const nextMuted = !isStoryAudioMutedRef.current;
    isStoryAudioMutedRef.current = nextMuted;
    setIsStoryAudioMuted(nextMuted);
    if (nextMuted) {
      stopSpeech();
      setPlayingSampleVoiceId(null);
    } else if (isPlayingPreviewRef.current && preview) {
      const line = preview.scenes[activeSceneIdxRef.current]?.narration || preview.scenes[0]?.narration;
      const meta =
        PREVIEW_VOICE_OPTIONS.find((v) => v.id === activeVoiceRef.current) ||
        PREVIEW_VOICE_OPTIONS[0];
      if (line) {
        speakNarration(line, meta.rate, undefined, undefined, undefined, meta.pitch);
      }
    }
  }, [preview]);

  const playVoiceSample = useCallback(
    (voiceId: AutopilotVoice) => {
      const meta = PREVIEW_VOICE_OPTIONS.find((v) => v.id === voiceId) || PREVIEW_VOICE_OPTIONS[0];
      if (playingSampleVoiceId === voiceId) {
        stopSpeech();
        setPlayingSampleVoiceId(null);
        return;
      }
      if (isStoryAudioMutedRef.current) {
        isStoryAudioMutedRef.current = false;
        setIsStoryAudioMuted(false);
      }
      const shortName = meta.label.split(' ')[0];
      const sampleText =
        lang === 'es'
          ? `Hola, soy ${shortName}. Así sonará tu historia en LoopReel.`
          : `Hi, I am ${shortName}. This is how your LoopReel story will sound.`;
      setPlayingSampleVoiceId(voiceId);
      speakNarration(
        sampleText,
        meta.rate,
        () => setPlayingSampleVoiceId(voiceId),
        () => setPlayingSampleVoiceId((cur) => (cur === voiceId ? null : cur)),
        () => setPlayingSampleVoiceId((cur) => (cur === voiceId ? null : cur)),
        meta.pitch
      );
    },
    [lang, playingSampleVoiceId]
  );

  const launchBuild = (
    rawIdea: string,
    pack: TemplatePack,
    styleOverride?: HomePreviewStyle,
    heroImgOverride?: string | null
  ) => {
    clearStageTimers();
    stopPreviewPlayback();
    muteHeroVideo();
    const seq = ++genSeqRef.current;

    if (heroImgOverride !== undefined) {
      setPreviewHeroImg(heroImgOverride);
    } else {
      setPreviewHeroImg(null);
    }

    const styleKey = resolveSafeHomeStyle(styleOverride || previewStyle, rawIdea, pack.id);
    if (styleKey !== previewStyle) {
      setPreviewStyle(styleKey);
    }
    const builtRaw = refreshCuratedStoryBeats(
      applyLynxBeatsIfMatched(buildInstantStoryPreview(rawIdea, pack), rawIdea)
    );
    const built: InstantStoryPreview = {
      ...builtRaw,
      visualStylePreset: STYLE_PRESET_LABEL[styleKey],
      captionStyle: builtRaw.captionStyle || DEFAULT_LOCKED_CAPTION_STYLE,
      captionLabel: builtRaw.captionLabel || DEFAULT_LOCKED_CAPTION_LABEL,
      highlightColor: builtRaw.highlightColor || DEFAULT_LOCKED_CAPTION_HIGHLIGHT,
      ...(voicePrefRef.current ? voicePrefRef.current : {}),
      ...(captionPrefRef.current ? captionPrefRef.current : {}),
    };
    onPrimaryFreeClick();
    logTryFreeClickOnce();

    const finish = () => {
      setBuildStage('done');
      setPreview(built);
      setActiveSceneIdx(0);
      setActiveCaptionWordIdx(0);
      savePendingIdea(built);
      onSyncPreviewToStudio(built);
      logPreviewCreatedOnce();
      if (!isSignedIn) markGuestPreviewSeen();

      window.setTimeout(() => {
        previewCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        startAnimatedPreview(built, 0);
      }, 80);
    };

    if (reducedMotion) {
      finish();
      return;
    }

    setBuildStage('step1');
    const t1 = window.setTimeout(() => {
      if (genSeqRef.current !== seq) return;
      setBuildStage('step2');
    }, 320);
    const t2 = window.setTimeout(() => {
      if (genSeqRef.current !== seq) return;
      setBuildStage('step3');
    }, 660);
    const t3 = window.setTimeout(() => {
      if (genSeqRef.current !== seq) return;
      finish();
    }, 1000);

    stageTimersRef.current = [t1, t2, t3];
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleaned = ideaInput.trim();
    if (!cleaned) {
      const sample = SURPRISE_STORY_HOOKS[surpriseIdx % SURPRISE_STORY_HOOKS.length];
      setIdeaInput(sample.idea);
      setPreviewStyle(sample.style);
      setSelectedPackId(sample.packId);
      setSurpriseIdx((n) => (n + 1) % SURPRISE_STORY_HOOKS.length);
      launchBuild(sample.idea, getTemplatePackById(sample.packId), sample.style, null);
      return;
    }
    launchBuild(cleaned, activePack, previewStyle, null);
  };

  const handleSurpriseStory = () => {
    const next = SURPRISE_STORY_HOOKS[surpriseIdx % SURPRISE_STORY_HOOKS.length];
    setSurpriseIdx((n) => (n + 1) % SURPRISE_STORY_HOOKS.length);
    setIdeaInput(next.idea);
    setPreviewStyle(next.style);
    setSelectedPackId(next.packId);
    ideaInputRef.current?.focus();
  };

  const handleUseStoryIdea = (
    text: string,
    style: HomePreviewStyle = 'pixar',
    packId: TemplatePack['id'] = 'true_story'
  ) => {
    setStudioTab('story');
    setCustomComposerOpen(true);
    setPreviewStyle(style);
    setSelectedPackId(packId);
    setIdeaInput(text);
    launchBuild(text, getTemplatePackById(packId), style, null);
  };

  const handleVoiceChange = (voiceId: AutopilotVoice) => {
    const meta = PREVIEW_VOICE_OPTIONS.find((v) => v.id === voiceId) || PREVIEW_VOICE_OPTIONS[0];
    activeVoiceRef.current = meta.id;
    voicePrefRef.current = { voice: meta.id, voiceLabel: meta.label };
    setPreview((prev) => {
      if (!prev) return prev;
      const updated = { ...prev, voice: meta.id, voiceLabel: meta.label };
      savePendingIdea(updated);
      onSyncPreviewToStudio(updated);
      return updated;
    });

    if (isStoryAudioMutedRef.current) {
      isStoryAudioMutedRef.current = false;
      setIsStoryAudioMuted(false);
    }

    const shortName = meta.label.split(' ')[0];
    const spokenText =
      isPlayingPreviewRef.current && preview?.scenes[activeSceneIdxRef.current]?.narration
        ? preview.scenes[activeSceneIdxRef.current].narration
        : lang === 'es'
          ? `Esta es la voz de ${shortName}.`
          : `This is ${shortName} voice.`;

    setPlayingSampleVoiceId(meta.id);
    speakNarration(
      spokenText,
      meta.rate,
      () => setPlayingSampleVoiceId(meta.id),
      () => setPlayingSampleVoiceId((cur) => (cur === meta.id ? null : cur)),
      () => setPlayingSampleVoiceId((cur) => (cur === meta.id ? null : cur)),
      meta.pitch
    );
  };

  const handleCaptionStyleChange = (style: CaptionStyle) => {
    const meta =
      PREVIEW_CAPTION_OPTIONS.find((c) => c.style === style) || PREVIEW_CAPTION_OPTIONS[0];
    const localizedLabel =
      meta.style === 'none'
        ? lang === 'es'
          ? 'Desactivados (Sin subtítulos)'
          : meta.label
        : meta.label;
    captionPrefRef.current = {
      captionStyle: meta.style,
      captionLabel: localizedLabel,
      highlightColor: meta.highlightColor,
    };
    setPreview((prev) => {
      if (!prev) return prev;
      const updated = {
        ...prev,
        captionStyle: meta.style,
        captionLabel: localizedLabel,
        highlightColor: meta.highlightColor,
      };
      savePendingIdea(updated);
      onSyncPreviewToStudio(updated);
      return updated;
    });
  };

  const handleCopyViralCaption = async () => {
    if (!preview) return;
    const pack = buildViralCaptionPack({
      title: preview.title,
      topic: preview.idea,
      style: preview.visualStylePreset,
      durationSec: preview.totalDurationSec,
      hasVoiceover: true,
    });
    const ok = await copyTextToClipboard(pack.captionWithHashtags);
    if (ok) {
      setCopiedCaption(true);
      window.setTimeout(() => setCopiedCaption(false), 2200);
    }
    onToast?.(
      ok ? copy.home.copiedToast : lang === 'es' ? 'Error al copiar' : 'Copy failed',
      ok ? 'success' : 'error'
    );
  };

  const handleCopyPinnedComment = async () => {
    if (!preview) return;
    const pack = buildViralCaptionPack({
      title: preview.title,
      topic: preview.idea,
      style: preview.visualStylePreset,
      durationSec: preview.totalDurationSec,
      hasVoiceover: true,
    });
    const ok = await copyTextToClipboard(pack.pinnedComment);
    if (ok) {
      setCopiedComment(true);
      window.setTimeout(() => setCopiedComment(false), 2200);
    }
    onToast?.(
      ok ? copy.home.pinnedCopiedToast : lang === 'es' ? 'Error al copiar' : 'Copy failed',
      ok ? 'success' : 'error'
    );
  };

  const handleRemix = () => {
    if (!preview || isBuilding) return;
    setIsRemixing(true);
    // Cycle to the next curated viral story hook from SURPRISE_STORY_HOOKS
    const nextHook = SURPRISE_STORY_HOOKS[surpriseIdx % SURPRISE_STORY_HOOKS.length];
    setSurpriseIdx((n) => (n + 1) % SURPRISE_STORY_HOOKS.length);
    setIdeaInput(nextHook.idea);
    setPreviewStyle(nextHook.style);
    setSelectedPackId(nextHook.packId);
    launchBuild(nextHook.idea, getTemplatePackById(nextHook.packId), nextHook.style, null);
    onToast?.(
      lang === 'es' ? '¡Historia mezclada con escenas nuevas! ✨' : 'Story remixed with fresh scenes! ✨',
      'success'
    );
    window.setTimeout(() => setIsRemixing(false), 1200);
  };

  // Sign-Up Gate ONLY at Download / Upload / Export
  const handleFinalExportAction = async () => {
    stopPreviewPlayback();
    const targetPreview =
      preview || buildInstantStoryPreview(ideaInput.trim() || activePack.idea, activePack);
    if (!preview) {
      setPreview(targetPreview);
    }
    savePendingIdea(targetPreview);
    if (!isSignedIn) {
      setGateIntent('download');
      setUnlockError(null);
      setGateModalOpen(true);
      return;
    }
    await onUsePreviewForFreeVideo(targetPreview, {
      skipTryFreeLog: false,
      openAutoPostAfterRender: false,
    });
  };

  // Upload / Post button renders compiled MP4 first (if not yet compiled), then opens Auto-Post social modal
  const handleUploadPostAction = async () => {
    stopPreviewPlayback();
    const targetPreview =
      preview || buildInstantStoryPreview(ideaInput.trim() || activePack.idea, activePack);
    if (!preview) {
      setPreview(targetPreview);
    }
    savePendingIdea(targetPreview);
    if (!isSignedIn) {
      setGateIntent('upload_post');
      setUnlockError(null);
      setGateModalOpen(true);
      return;
    }
    await onUsePreviewForFreeVideo(targetPreview, {
      skipTryFreeLog: false,
      openAutoPostAfterRender: true,
    });
  };

  // Primary Single-CTA handler (above-fold hero button + scrolled sticky mobile button)
  const handlePrimaryFreeReelCta = () => {
    onPrimaryFreeClick();
    logTryFreeClickOnce();
    muteHeroVideo();
    stopPreviewPlayback();
    if (onOpenCreateWizard) {
      onOpenCreateWizard(ideaInput.trim() || undefined);
      return;
    }
    if (onStartBabySteps) {
      onStartBabySteps({
        mode: 'story',
        startStep: 1,
        initialIdea: ideaInput.trim() || undefined,
      });
      return;
    }
    void handleFinalExportAction();
  };

  const handleGuestGateUnlock = async (
    unlockAuth:
      | { method: 'google' | 'apple' }
      | ({ method: 'email' } & GuestUnlockEmailCredentials)
  ) => {
    if (!preview) return;
    setUnlockBusy(true);
    setUnlockError(null);
    let settled = false;
    let focusTimer: number | null = null;
    const isPopup = unlockAuth.method === 'google' || unlockAuth.method === 'apple';

    const clearResetWatchers = () => {
      if (focusTimer) {
        window.clearTimeout(focusTimer);
        focusTimer = null;
      }
      window.clearTimeout(maxTimer);
      window.removeEventListener('focus', onWindowFocus);
    };

    const resetStuckSpinner = () => {
      if (settled || auth.currentUser) return;
      settled = true;
      clearResetWatchers();
      setUnlockBusy(false);
      setUnlockError(ui.signInClosedRetry);
    };

    const onWindowFocus = () => {
      if (!isPopup || settled) return;
      if (focusTimer) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(resetStuckSpinner, 8000);
    };

    const maxTimer = window.setTimeout(resetStuckSpinner, 35000);
    if (isPopup && !shouldUseRedirectForOAuth()) {
      window.addEventListener('focus', onWindowFocus);
    }

    try {
      await onUsePreviewForFreeVideo(preview, {
        skipTryFreeLog: false,
        openAutoPostAfterRender: gateIntent === 'upload_post',
        unlockAuth,
      });
      settled = true;
      clearResetWatchers();
      setUnlockError(null);
      setGateModalOpen(false);
    } catch (err: any) {
      if (!settled) {
        settled = true;
        clearResetWatchers();
        setUnlockError(friendlyAuthError(err, unlockAuth.method === 'email' ? 'Email' : unlockAuth.method === 'apple' ? 'Apple' : 'Google'));
      }
    } finally {
      clearResetWatchers();
      setUnlockBusy(false);
    }
  };

  const handleUnlockPasswordReset = async (email: string) => {
    try {
      await sendEmailPasswordReset(email);
    } catch (err: any) {
      setUnlockError(friendlyAuthError(err));
      throw err;
    }
  };

  const isBuilding = buildStage === 'step1' || buildStage === 'step2' || buildStage === 'step3';

  const visibleCaptionWords = useMemo(() => {
    const words = activeCaptionWords;
    if (!words.length) return [];
    const start = Math.max(0, Math.min(activeCaptionWordIdx - 2, Math.max(0, words.length - 6)));
    return words.slice(start, start + 6).map((word, idx) => ({
      word,
      globalIdx: start + idx,
    }));
  }, [activeCaptionWords, activeCaptionWordIdx]);

  const styleOptions: Array<{
    id: HomePreviewStyle;
    label: string;
    img: string;
    fallbackImg: string;
    packId: TemplatePack['id'];
  }> = [
    {
      id: 'pixar',
      label: copy.home.stylePixar,
      img: stylePixarThumb,
      fallbackImg: stylePixarImg,
      packId: 'true_story',
    },
    {
      id: 'suspense',
      label: copy.home.styleSuspense,
      img: styleSuspenseThumb,
      fallbackImg: styleHorrorImg,
      packId: 'horror',
    },
    {
      id: 'pet',
      label: copy.home.stylePet,
      img: stylePetThumb,
      fallbackImg: stylePetImg,
      packId: 'true_story',
    },
    {
      id: 'cinema',
      label: ui.styles.cinema,
      img: styleCinemaThumb,
      fallbackImg: sceneCinemaImg,
      packId: 'true_story',
    },
    {
      id: 'anime',
      label: ui.styles.anime,
      img: styleAnimeThumb,
      fallbackImg: styleCyberAnimeImg,
      packId: 'true_story',
    },
    {
      id: 'dark_history',
      label: ui.styles.dark_history,
      img: styleDarkFantasyThumb,
      fallbackImg: sceneDarkImg,
      packId: 'horror',
    },
    {
      id: 'storybook',
      label: ui.styles.storybook,
      img: styleStorybookThumb,
      fallbackImg: styleStorybookImg,
      packId: 'true_story',
    },
    {
      id: 'mythology',
      label: ui.styles.mythology,
      img: styleMythologyThumb,
      fallbackImg: styleMythologyImg,
      packId: 'true_story',
    },
    {
      id: 'blocks',
      label: ui.styles.blocks,
      img: styleBlocksThumb,
      fallbackImg: styleBlockWorldImg,
      packId: 'true_story',
    },
    {
      id: 'pixel',
      label: ui.styles.pixel,
      img: stylePixelThumb,
      fallbackImg: stylePixelArtImg,
      packId: 'true_story',
    },
  ];

  const featuredShowcases = useMemo(() => {
    const localizedById: Record<
      string,
      { title: string; formatLabel: string; styleLabel: string }
    > =
      lang === 'es'
        ? {
            'featured-lynx-kitten': {
              title: 'Lince y Gatito Callejero',
              formatLabel: 'Reel Real 60s',
              styleLabel: '3D Pixar',
            },
            'featured-janitor-glove': {
              title: 'El Conserje del Guante Perdido',
              formatLabel: 'Reel Real 60s',
              styleLabel: '3D Pixar',
            },
            'featured-lampo-dog': {
              title: 'El Perro Que Viajaba en Tren',
              formatLabel: 'Reel Real 60s',
              styleLabel: 'Historia Real',
            },
          }
        : lang === 'ar'
          ? {
              'featured-lynx-kitten': {
                title: 'الوشق والقطة الضالة',
                formatLabel: 'فيديو حقيقي 60ث',
                styleLabel: '3D بيكسار',
              },
              'featured-janitor-glove': {
                title: 'عامل المدرسة والقفاز المفقود',
                formatLabel: 'فيديو حقيقي 60ث',
                styleLabel: '3D بيكسار',
              },
              'featured-lampo-dog': {
                title: 'الكلب الذي ركب القطار وحده',
                formatLabel: 'فيديو حقيقي 60ث',
                styleLabel: 'قصة حقيقية',
              },
            }
          : {};
    return FEATURED_SHOWCASE_ITEMS.map((item, idx) => {
      const matched = orderedShowcases.find((sc) => rankRealShowcase(sc.title) === idx);
      const loc = localizedById[item.id];
      return {
        ...item,
        ...(loc ? loc : {}),
        videoUrl: item.videoUrl || matched?.videoUrl || '',
      };
    });
  }, [orderedShowcases, lang]);

  const savedSet = useMemo(() => new Set(savedTemplateIds), [savedTemplateIds]);

  const toggleSaveTemplate = useCallback(
    (cardId: string, cardTitle?: string) => {
      setSavedTemplateIds((prev) => {
        const exists = prev.includes(cardId);
        const next = exists ? prev.filter((id) => id !== cardId) : [cardId, ...prev];
        const msg = exists
          ? lang === 'es'
            ? 'Eliminado de plantillas guardadas'
            : lang === 'ar'
              ? 'تمت الإزالة من المحفوظات'
              : 'Removed from Saved templates'
          : lang === 'es'
            ? `Guardado${cardTitle ? ` "${cardTitle}"` : ''} en Favoritos`
            : lang === 'ar'
              ? `تم الحفظ${cardTitle ? ` "${cardTitle}"` : ''} في المفضلة`
              : `Saved${cardTitle ? ` "${cardTitle}"` : ''} to Favorites`;
        onToast?.(msg, 'info');
        return next;
      });
    },
    [onToast, lang]
  );

  const handleShareTemplate = useCallback(
    async (card: { id: string; title: string; hook: string }) => {
      const shareUrl =
        typeof window !== 'undefined'
          ? `${window.location.origin}/?template=${encodeURIComponent(card.id)}`
          : 'https://tryloopreel.com';
      const shareText = `${card.title} — Try this LoopReel template: ${card.hook}`;
      try {
        if (typeof navigator !== 'undefined' && navigator.share) {
          await navigator.share({
            title: `${card.title} · LoopReel`,
            text: shareText,
            url: shareUrl,
          });
          onToast?.(
            lang === 'es'
              ? '¡Plantilla compartida!'
              : lang === 'ar'
                ? 'تمت مشاركة القالب!'
                : 'Shared template!',
            'success'
          );
          return;
        }
      } catch {
        // user dismissed native sheet — fall back to clipboard
      }
      const ok = await copyTextToClipboard(`${shareText} ${shareUrl}`);
      onToast?.(
        ok
          ? lang === 'es'
            ? '¡Enlace de plantilla copiado!'
            : lang === 'ar'
              ? 'تم نسخ رابط القالب!'
              : 'Template link copied!'
          : lang === 'es'
            ? 'No se pudo copiar el enlace'
            : lang === 'ar'
              ? 'تعذّر نسخ الرابط'
              : 'Could not copy link',
        ok ? 'success' : 'error'
      );
    },
    [onToast, lang]
  );

  const openFeaturedInPreview = useCallback((item: FeaturedVideoShowcaseItem) => {
    muteHeroVideo();
    stopPreviewPlayback();
    setSelectedGalleryCard({
      id: item.id,
      title: item.title,
      hook: item.hook,
      styleLabel: item.styleLabel,
      styleKey: item.styleKey,
      packId: item.packId,
      mode: 'story',
      categories: ['all'],
      img: item.img,
      fallbackImg: item.fallbackImg,
      videoUrl: item.videoUrl,
      idea: item.idea,
      formatLabel: item.formatLabel,
    });
  }, [muteHeroVideo, stopPreviewPlayback]);

  const filteredGalleryCards = useMemo(
    () =>
      filterGalleryCards(activeGalleryCategory, {
        searchQuery,
        savedIds: savedSet,
      }).map((card) => {
        const loc = localizeGalleryCard(card, lang);
        return {
          ...card,
          title: loc.title,
          hook: loc.hook,
        };
      }),
    [activeGalleryCategory, searchQuery, savedSet, lang]
  );

  const handleUseGalleryCard = (card: VisualGalleryCard) => {
    setSelectedGalleryCard(null);
    if (card.mode === 'photo_transform' && card.transformTemplateId) {
      muteHeroVideo();
      stopPreviewPlayback();
      onOpenTransform(card.transformTemplateId);
      return;
    }
    setStudioTab('story');
    setIdeaInput(card.idea);
    setPreviewStyle(card.styleKey);
    setSelectedPackId(card.packId);
    launchBuild(card.idea, getTemplatePackById(card.packId), card.styleKey, card.img);
  };

  return (
    <section
      aria-label="LoopReel Story Studio"
      data-testid="alive-home-studio"
      className="relative w-full bg-[#0D0E12]"
    >
      {/* Desktop-only Compact Sticky Action Bar (mobile uses the single sticky bottom CTA) */}
      {showStickyBar && (
        <div
          data-testid="sticky-scroll-action-bar"
          className="hidden sm:block sticky top-[56px] z-30 border-b border-[#262934] bg-[#0D0E12]/92 backdrop-blur-md"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-1.5 overflow-x-auto px-3.5 py-1.5 no-scrollbar sm:px-6">
            <button
              type="button"
              onClick={() => {
                setShortcutsExpanded(true);
                setStudioTab('story');
                setCustomComposerOpen(true);
                window.setTimeout(() => window.scrollTo({ top: 0, behavior: 'smooth' }), 40);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E86B4E] to-[#D97757] px-3 text-xs font-bold text-[#F5F5F7] transition hover:brightness-105 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{ui.tileStoryTitle}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenTransform()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#262934] bg-[#171920] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 cursor-pointer whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5 text-[#F28B74]" />
              <span>{ui.tilePhotoTitle}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenCreateSeries()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#262934] bg-[#171920] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 cursor-pointer whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 text-[#F28B74]" />
              <span>{ui.stickySeriesLabel}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setShortcutsExpanded(true);
                setStudioTab('tools');
                setCustomComposerOpen(true);
              }}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-full border border-[#262934] bg-[#171920] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 cursor-pointer whitespace-nowrap"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#F28B74]" />
              <span>{ui.tileToolsTitle}</span>
            </button>
            <button
              type="button"
              aria-label={wc.searchTemplates}
              onClick={() => {
                setTemplatesExpanded(true);
                window.setTimeout(() => {
                  searchInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  searchInputRef.current?.focus();
                }, 120);
              }}
              className="ml-auto inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#171920] text-[#F5F5F7] transition hover:border-[#E06D53]/60 cursor-pointer"
            >
              <Search className="h-4 w-4 text-[#F28B74]" />
            </button>
          </div>
        </div>
      )}

      <div
        className={`mx-auto flex w-full max-w-5xl flex-col gap-4 px-3.5 pt-1.5 sm:gap-5 sm:px-6 sm:pb-24 sm:pt-5 ${
          !primaryCtaInView && !isBuilding ? 'pb-[calc(env(safe-area-inset-bottom)+15rem)]' : 'pb-[calc(env(safe-area-inset-bottom)+9rem)]'
        }`}
      >
        {/* 1. Single Vertical 9:16 First-Screen Hero (ONE moving vertical Story Reel preview with live captions + Headline + Subtitle + CTA directly underneath — ZERO duplicate preview or wasted black space) */}
        <div
          ref={heroFirstScreenRef}
          data-testid="mobile-first-screen-hero"
          className="flex flex-col items-center gap-2.5 sm:grid sm:grid-cols-12 sm:items-center sm:gap-8"
        >
          {/* ONE Moving Vertical (9:16) Story Reel Player */}
          <div className="flex w-full justify-center sm:col-span-5">
            <div
              data-testid="hero-live-story-card"
              onContextMenu={(e) => {
                if (!isSignedIn) e.preventDefault();
              }}
              className={`relative mx-auto h-[380px] w-[232px] overflow-hidden rounded-[26px] border border-[#262934] bg-[#171920] shadow-[0_20px_54px_rgba(0,0,0,0.58)] sm:h-[448px] sm:w-[264px] lg:h-[488px] lg:w-[288px] ${
                !isSignedIn ? 'lr-protected' : ''
              }`}
            >
              <div
                data-testid="animated-storyboard-stage"
                className="relative h-full w-full"
              >
                {/* Animated scene artwork */}
                <div
                  className={`h-full w-full ${
                    !isSignedIn && privacyShieldActive ? 'lr-protected-blur' : ''
                  }`}
                >
                  <SceneImageWithFallback
                    src={
                      activeResolvedScene?.imageUrl ||
                      heroReelFrames[heroReelFrameIdx]?.img ||
                      heroStory.coverUrl ||
                      pixarScene4Img
                    }
                    alt={`${ui.stylePresetLabels[effectivePreviewStyle]} ${copy.home.sceneLabel} ${activeSceneIdx + 1}`}
                    sceneNumber={activeSceneIdx + 1}
                    totalScenes={resolvedPreviewScenes.length || 4}
                    narration={activeResolvedScene?.narration}
                    sceneLabel={copy.home.sceneLabel}
                    loading="eager"
                    fetchPriority="high"
                    draggable={false}
                    imgClassName={`h-full w-full object-cover object-center ${
                      !reducedMotion ? 'lr-ken-burns' : ''
                    }`}
                    placeholderClassName="h-full w-full"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E12]/90 via-[#0D0E12]/20 to-[#0D0E12]/35" />

                  {/* Top Scene Progress Bars */}
                  <div
                    className="pointer-events-none absolute inset-x-3 top-2.5 grid gap-1.5"
                    style={{
                      gridTemplateColumns: `repeat(${preview?.scenes.length || 4}, minmax(0, 1fr))`,
                    }}
                  >
                    {(preview?.scenes || [0, 1, 2, 3].map((index) => ({ index }))).map((scene) => (
                      <div
                        key={scene.index}
                        className="h-1 overflow-hidden rounded-full bg-white/25 backdrop-blur-sm"
                      >
                        <div
                          className={`h-full rounded-full bg-[#E06D53] transition-all duration-300 ${
                            scene.index < activeSceneIdx
                              ? 'w-full'
                              : scene.index === activeSceneIdx
                                ? 'w-2/3'
                                : 'w-0'
                          }`}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Compact Scene & Style Pill + Honest Preview Label */}
                  <div className="pointer-events-none absolute inset-x-3 top-5 flex flex-col items-start gap-1">
                    <div
                      data-testid="storyboard-scene-pill"
                      className="rounded-full border border-white/15 bg-[#0D0E12]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[#F5F5F7] backdrop-blur-md"
                    >
                      {ui.stylePresetLabels[effectivePreviewStyle]} · {copy.home.sceneLabel}{' '}
                      {activeSceneIdx + 1}/{preview?.scenes.length || 4}
                    </div>
                    <span
                      data-testid="hero-honest-label"
                      className="px-1 text-[10px] font-extrabold uppercase tracking-wider text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
                    >
                      {wc.freePreviewBadge}
                    </span>
                    <span
                      data-testid="hero-format-sublabel"
                      className="hidden sm:inline px-1 text-[10px] font-semibold text-[#F28B74] drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]"
                    >
                      {wc.heroFormatSublabel}
                    </span>
                  </div>

                  {/* Crisp Bold Live Karaoke Captions (no black box) */}
                  {preview && preview.captionStyle !== 'none' && (() => {
                    const effectiveCaptionStyle =
                      preview.captionStyle || DEFAULT_LOCKED_CAPTION_STYLE;
                    const isPurplePill = effectiveCaptionStyle === 'purple-pill-karaoke';
                    const readableShadow =
                      '0 2px 6px rgba(0,0,0,0.95), 0 0 12px rgba(0,0,0,0.75)';
                    return (
                      <div className="pointer-events-none absolute inset-x-3 bottom-16 text-center">
                        <div
                          data-testid="storyboard-caption-box"
                          data-caption-style={effectiveCaptionStyle}
                          className="inline-block px-1 transition-all"
                        >
                          <p
                            data-testid="storyboard-live-caption"
                            className={`flex flex-wrap items-center justify-center gap-x-1 gap-y-1 leading-tight text-white ${
                              isPurplePill
                                ? 'text-[17px] sm:text-xl font-black uppercase tracking-wide'
                                : effectiveCaptionStyle === 'clean-minimal'
                                  ? 'text-sm sm:text-base font-semibold tracking-normal'
                                  : effectiveCaptionStyle === 'hormozi-bold' ||
                                      effectiveCaptionStyle === 'comic-pop'
                                    ? 'text-base sm:text-lg font-black uppercase tracking-wide'
                                    : 'text-base sm:text-lg font-bold uppercase'
                            }`}
                          >
                            {visibleCaptionWords.map(({ word, globalIdx }, wordPos) => {
                              const highlighted = globalIdx === activeCaptionWordIdx;
                              const accentHex = isPurplePill
                                ? '#9333EA'
                                : preview.highlightColor || '#9333EA';
                              const activeWordStyle: React.CSSProperties = highlighted
                                ? isPurplePill
                                  ? {
                                      backgroundColor: '#9333EA',
                                      color: '#FFFFFF',
                                      borderRadius: '9999px',
                                      padding: '2px 10px',
                                      textShadow: '0 1px 4px rgba(0,0,0,0.45)',
                                      boxShadow: '0 4px 14px rgba(147,51,234,0.55)',
                                    }
                                  : effectiveCaptionStyle === 'neon-glow'
                                    ? {
                                        color: '#FFFFFF',
                                        textShadow: `0 0 12px ${accentHex}, 0 0 24px ${accentHex}, 0 2px 6px rgba(0,0,0,0.95)`,
                                      }
                                    : effectiveCaptionStyle === 'clean-minimal'
                                      ? {
                                          color: accentHex,
                                          textShadow: readableShadow,
                                          textDecoration: 'underline',
                                          textUnderlineOffset: '4px',
                                        }
                                      : effectiveCaptionStyle === 'comic-pop'
                                        ? {
                                            backgroundColor: accentHex,
                                            color: '#020617',
                                          }
                                        : {
                                            backgroundColor: accentHex,
                                            color:
                                              accentHex.toLowerCase() === '#f59e0b' ||
                                              accentHex.toLowerCase() === '#38bdf8' ||
                                              accentHex.toLowerCase() === '#10b981' ||
                                              accentHex.toLowerCase() === '#fb923c'
                                                ? '#090D16'
                                                : '#FFFFFF',
                                          }
                                : {
                                    color: '#FFFFFF',
                                    textShadow: readableShadow,
                                  };
                              return (
                                <React.Fragment key={`${globalIdx}-${word}`}>
                                  {wordPos > 0 ? ' ' : ''}
                                  <span
                                    style={activeWordStyle}
                                    className={`inline-block transition-colors ${
                                      isPurplePill
                                        ? 'rounded-full px-1.5 py-0.5 font-black text-white'
                                        : `rounded px-1 py-0.5 ${
                                            highlighted ? 'font-black' : 'text-white'
                                          }`
                                    }`}
                                  >
                                    {word}
                                  </span>
                                </React.Fragment>
                              );
                            })}
                          </p>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Compact Play / Pause & Voice Mute Bar */}
                  {preview && (
                    <div className="absolute inset-x-3 bottom-3 flex items-center justify-between gap-2">
                      <button
                        type="button"
                        data-testid="storyboard-play-toggle"
                        onClick={() => {
                          if (isPlayingPreview) {
                            stopPreviewPlayback();
                          } else {
                            startAnimatedPreview(preview, activeSceneIdx);
                          }
                        }}
                        className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#171920]/88 border border-[#262934] px-3 text-xs sm:text-sm font-semibold text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
                      >
                        {isPlayingPreview ? (
                          <>
                            <Pause className="h-3.5 w-3.5 text-[#E06D53]" />
                            <span>{copy.home.pausePreview}</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5 text-[#E06D53]" />
                            <span>{copy.home.playPreview}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        data-testid="storyboard-audio-toggle"
                        aria-pressed={isStoryAudioMuted}
                        aria-label={
                          isStoryAudioMuted
                            ? lang === 'es'
                              ? 'Activar voz'
                              : 'Unmute voice'
                            : lang === 'es'
                              ? 'Silenciar voz'
                              : 'Mute voice'
                        }
                        onClick={handleToggleStoryAudioMute}
                        className={`flex min-h-[40px] min-w-[40px] items-center justify-center gap-1 rounded-xl border px-2.5 text-xs font-semibold backdrop-blur-md transition cursor-pointer ${
                          isStoryAudioMuted
                            ? 'border-rose-500/50 bg-rose-950/75 text-rose-200'
                            : 'border-[#262934] bg-[#171920]/88 text-[#F5F5F7] hover:border-[#E06D53]'
                        }`}
                      >
                        {isStoryAudioMuted ? (
                          <VolumeX className="h-4 w-4 text-rose-300" />
                        ) : (
                          <Volume2 className="h-4 w-4 text-[#E06D53]" />
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {/* Diagonal Watermark Overlay — ONLY when unauthenticated */}
                {!isSignedIn && (
                  <div
                    aria-hidden="true"
                    data-testid="guest-preview-watermark"
                    className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
                  >
                    <span className="-rotate-12 select-none whitespace-nowrap text-[11px] font-bold tracking-[0.18em] text-[#F5F5F7]/25">
                      {copy.home.watermarkOverlay}
                    </span>
                  </div>
                )}

                {/* Automatic Privacy Blur Curtain */}
                {!isSignedIn && privacyShieldActive && (
                  <div
                    data-testid="privacy-blur-curtain"
                    className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#0D0E12]/80 px-5 text-center backdrop-blur-md"
                  >
                    <Shield className="mb-2 h-7 w-7 text-[#E06D53]" />
                    <p className="text-sm font-bold text-[#F5F5F7]">
                      {copy.home.privacyBlurTitle}
                    </p>
                    <p className="mt-1 text-xs text-[#9CA3AF]">{copy.home.privacyBlurSub}</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 2. Headline + Subtitle + Full-Width Orange CTA Directly Underneath (fits cleanly above the fold on mobile) */}
          {(() => {
            const heroCopy = HERO_CONVERSION_COPY[lang] || HERO_CONVERSION_COPY.en;
            return (
              <div className="flex w-full flex-col justify-center gap-2.5 sm:col-span-7 sm:gap-4">
                <div className="min-w-0 text-center sm:text-start">
                  <h1
                    data-testid="home-hero-headline"
                    className="text-[24px] font-extrabold leading-[1.1] tracking-tight text-[#F5F5F7] [text-wrap:balance] sm:text-[36px]"
                  >
                    {heroCopy.headlineLead}{' '}
                    <span className="inline-block font-extrabold text-[#F28B74]">
                      {heroCopy.headlineAccent}
                    </span>
                  </h1>
                  <p
                    data-testid="home-hero-subtitle"
                    className="mt-1 text-[13.5px] font-medium text-[#9CA3AF] sm:mt-2 sm:text-[16px]"
                  >
                    {heroCopy.subtitle}
                  </p>
                </div>

                {/* Full-Width Orange Primary CTA right under headline */}
                {!isBuilding && (
                  <div className="w-full">
                    <button
                      ref={primaryCtaRef}
                      type="button"
                      data-testid="hero-primary-free-cta"
                      onClick={handlePrimaryFreeReelCta}
                      disabled={isBuilding}
                      className="group relative flex min-h-[54px] w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-5 py-3 text-[16.5px] font-extrabold tracking-tight text-[#F5F5F7] ring-1 ring-inset ring-white/25 shadow-[0_14px_34px_rgba(224,109,83,0.45)] transition hover:brightness-105 active:scale-[0.985] disabled:opacity-70 cursor-pointer sm:min-h-[58px] sm:text-[17px]"
                    >
                      <Sparkles className="h-5 w-5 shrink-0" />
                      <span>{heroCopy.ctaLabel}</span>
                      <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    </button>
                  </div>
                )}
              </div>
            );
          })()}
        </div>

        {/* 3. Calm In-Place 3-Step Progress Card */}
        {isBuilding && (
          <div
            data-testid="calm-build-progress"
            role="status"
            aria-live="polite"
            className="rounded-3xl border border-[#262934] bg-[#171920] p-5 space-y-4"
          >
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0D0E12]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#E06D53] to-[#D97757] transition-all duration-300"
                style={{
                  width: buildStage === 'step1' ? '34%' : buildStage === 'step2' ? '68%' : '94%',
                }}
              />
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {[
                { key: 'step1', label: copy.home.progressStep1 },
                { key: 'step2', label: copy.home.progressStep2 },
                { key: 'step3', label: copy.home.progressStep3 },
              ].map((s, idx) => {
                const currentIdx = buildStage === 'step1' ? 0 : buildStage === 'step2' ? 1 : 2;
                const done = idx < currentIdx;
                const active = idx === currentIdx;
                return (
                  <div
                    key={s.key}
                    className={`flex items-center gap-2.5 rounded-2xl border px-3.5 py-3 text-sm font-semibold ${
                      done
                        ? 'border-[#E06D53]/40 bg-[#E06D53]/12 text-[#F5F5F7]'
                        : active
                          ? 'border-[#E06D53] bg-[#0D0E12] text-[#F5F5F7]'
                          : 'border-[#262934] bg-[#0D0E12]/50 text-[#9CA3AF]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#E06D53]" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#E06D53]" />
                    ) : (
                      <span className="h-4 w-4 shrink-0 rounded-full border border-[#262934]" />
                    )}
                    <span className="truncate">{s.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 4. Scene 1–4 Thumbnails, Voice/Caption Customizer & Download MP4 / Upload / Post Controls (neatly below hero CTA — zero duplicate vertical preview) */}
        {preview && !isBuilding && (
          <div
            ref={previewCardRef}
            data-testid="instant-preview-card"
            onContextMenu={(e) => {
              if (!isSignedIn) e.preventDefault();
            }}
            className={`rounded-3xl border border-[#262934] bg-[#171920] p-4 sm:p-6 space-y-4 ${
              !isSignedIn ? 'lr-protected' : ''
            }`}
          >
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div
                  data-testid="storyboard-honest-label"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E06D53]"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>
                    {wc.freePreviewBadge} · {preview.totalDurationSec}s
                  </span>
                </div>
                <p
                  className="mt-0.5 text-[11px] font-medium text-[#9CA3AF]"
                  data-testid="storyboard-format-sublabel"
                >
                  {wc.heroFormatSublabel}
                </p>
                <h2 className="mt-0.5 text-[18px] sm:text-[20px] font-bold leading-snug text-[#F5F5F7]">
                  {preview.title}
                </h2>
              </div>

              <button
                type="button"
                data-testid="storyboard-voice-captions-btn"
                aria-expanded={showVoiceCaptionTray}
                onClick={() => {
                  setShowVoiceCaptionTray((v) => {
                    const next = !v;
                    if (next && typeof window !== 'undefined' && window.innerWidth >= 640) {
                      window.setTimeout(() => {
                        voiceCaptionTrayRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        });
                      }, 60);
                    }
                    return next;
                  });
                }}
                className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-sm font-semibold transition cursor-pointer ${
                  showVoiceCaptionTray
                    ? 'border-[#E06D53] bg-[#E06D53]/18 text-[#F5F5F7] ring-1 ring-[#E06D53]/45 shadow-[0_0_12px_rgba(224,109,83,0.3)]'
                    : 'border-[#262934] bg-[#0D0E12] text-[#F5F5F7] hover:border-[#E06D53]/50'
                }`}
              >
                <Volume2 className="h-4 w-4 text-[#E06D53]" />
                <span>
                  {copy.home.voiceLabel} · {copy.home.captionsLabel}
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform duration-200 ${
                    showVoiceCaptionTray ? 'rotate-180 text-[#E06D53]' : 'text-[#9CA3AF]'
                  }`}
                />
              </button>
            </div>

            {/* Informational guest status banner */}
            {!isSignedIn && (
              <div
                data-testid="preview-top-unlock-banner"
                className="rounded-2xl border border-[#E06D53]/35 bg-gradient-to-r from-[#E06D53]/12 via-[#171920] to-[#0D0E12] px-3.5 py-2.5"
              >
                <p className="text-sm font-bold text-[#F5F5F7]">
                  {ui.previewBannerTitle}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#D1D5DB]">
                  {ui.previewBannerSub}
                </p>
              </div>
            )}

            {/* Scene 1–4 Thumbnails, Voice/Caption Controls & Complete Post-Ready Export Kit (no duplicate vertical player) */}
            <div className="space-y-4">
              <div className="flex flex-col justify-between gap-4">
                {/* Single-source-of-truth 4-Scene Selector Cards (each thumbnail updates the single vertical preview above) */}
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  {resolvedPreviewScenes.map((scene) => {
                    const selected = scene.index === activeSceneIdx;
                    return (
                      <button
                        key={`${effectivePreviewStyle}-${scene.index}`}
                        type="button"
                        data-testid={`storyboard-scene-card-${scene.index}`}
                        onClick={() => {
                          setActiveSceneIdx(scene.index);
                          setActiveCaptionWordIdx(0);
                          if (isPlayingPreview) {
                            startAnimatedPreview(preview, scene.index);
                          }
                        }}
                        className={`flex items-start gap-2.5 rounded-2xl border p-2.5 text-start transition cursor-pointer ${
                          selected
                            ? 'border-[#E06D53] bg-[#0D0E12] ring-1 ring-[#E06D53]/35'
                            : 'border-[#262934] bg-[#0D0E12]/60 hover:border-[#E06D53]/45'
                        }`}
                      >
                        <div className="h-14 w-11 shrink-0 overflow-hidden rounded-xl border border-[#262934] bg-[#0F1118]">
                          <SceneImageWithFallback
                            src={scene.imageUrl}
                            alt={`${ui.stylePresetLabels[effectivePreviewStyle]} ${copy.home.sceneLabel} ${scene.index + 1}`}
                            sceneNumber={scene.index + 1}
                            totalScenes={resolvedPreviewScenes.length}
                            narration={scene.narration}
                            compact
                            loading="eager"
                            fetchPriority="high"
                            draggable={false}
                            imgClassName="h-full w-full object-cover"
                            placeholderClassName="h-full w-full"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="text-[#E06D53]">
                              {copy.home.sceneLabel} {scene.index + 1}/{resolvedPreviewScenes.length}
                            </span>
                            <span className="text-[#9CA3AF] tabular-nums">{scene.durationSec}s</span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs leading-snug text-[#F5F5F7]">
                            “{scene.narration}”
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Expandable Voice & Caption Customizer (Desktop Inline) */}
                {showVoiceCaptionTray && (
                  <div
                    ref={voiceCaptionTrayRef}
                    data-testid="voice-caption-tray-desktop"
                    className="hidden sm:block space-y-3 rounded-2xl border border-[#262934] bg-[#0D0E12] p-4"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF]">
                          <Mic className="h-3.5 w-3.5 text-[#E06D53]" />
                          <span>
                            {copy.home.voiceLabel}: {preview.voiceLabel}
                          </span>
                        </div>
                        <button
                          type="button"
                          data-testid="desktop-voice-mute-toggle"
                          onClick={handleToggleStoryAudioMute}
                          className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                            isStoryAudioMuted
                              ? 'border-rose-500/50 bg-rose-950/60 text-rose-200'
                              : 'border-[#262934] bg-[#171920] text-[#F5F5F7] hover:border-[#E06D53]/50'
                          }`}
                        >
                          {isStoryAudioMuted ? (
                            <>
                              <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                              <span>{wc.unmuteVoice}</span>
                            </>
                          ) : (
                            <>
                              <Volume2 className="h-3.5 w-3.5 text-[#E06D53]" />
                              <span>{wc.muteVoice}</span>
                            </>
                          )}
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PREVIEW_VOICE_OPTIONS.map((v) => {
                          const selected = preview.voice === v.id;
                          const sampling = playingSampleVoiceId === v.id;
                          return (
                            <div
                              key={v.id}
                              className={`inline-flex items-center overflow-hidden rounded-xl border transition ${
                                selected
                                  ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7]'
                                  : 'border-[#262934] bg-[#171920] text-[#9CA3AF]'
                              }`}
                            >
                              <button
                                type="button"
                                data-testid={`desktop-voice-option-${v.id}`}
                                onClick={() => handleVoiceChange(v.id)}
                                className="min-h-[38px] px-3 text-xs font-semibold hover:text-[#F5F5F7] cursor-pointer"
                              >
                                {v.id}
                              </button>
                              <button
                                type="button"
                                data-testid={`desktop-voice-sample-${v.id}`}
                                aria-label={
                                  lang === 'es'
                                    ? `Escuchar muestra de ${v.id}`
                                    : `Sample ${v.id} voice`
                                }
                                onClick={() => playVoiceSample(v.id)}
                                className={`flex min-h-[38px] items-center gap-1 border-l border-[#262934] px-2 text-[11px] font-semibold transition cursor-pointer ${
                                  sampling
                                    ? 'bg-[#E06D53] text-white'
                                    : 'text-[#F28B74] hover:bg-[#262934]/60'
                                }`}
                              >
                                <Volume2 className="h-3.5 w-3.5" />
                                <span>
                                  {sampling
                                    ? lang === 'es'
                                      ? 'Parar'
                                      : 'Stop'
                                    : lang === 'es'
                                      ? 'Probar'
                                      : 'Sample'}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF]">
                        <Type className="h-3.5 w-3.5 text-[#E06D53]" />
                        <span>
                          {copy.home.captionsLabel}: {preview.captionLabel}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {PREVIEW_CAPTION_OPTIONS.map((opt) => (
                          <button
                            key={opt.style}
                            type="button"
                            data-testid={`desktop-caption-option-${opt.style}`}
                            onClick={() => handleCaptionStyleChange(opt.style)}
                            className={`min-h-[38px] rounded-xl border px-3 text-xs font-semibold transition cursor-pointer ${
                              preview.captionStyle === opt.style
                                ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7]'
                                : 'border-[#262934] bg-[#171920] text-[#9CA3AF] hover:text-[#F5F5F7]'
                            }`}
                          >
                            {lang === 'es' ? opt.labelEs : opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Complete Post-Ready Kit Actions (Sign-Up Gate fires ONLY on Download / Upload / Export) */}
                <div className="space-y-2.5">
                  {!isSignedIn && (
                    <p
                      data-testid="preview-download-mp4-hint"
                      className="text-center text-sm font-medium text-[#F1F5F9]"
                    >
                      {copy.home.downloadMp4Hint}
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <button
                      type="button"
                      data-testid="preview-download-mp4-btn"
                      onClick={() => void handleFinalExportAction()}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E06D53] to-[#D97757] px-4 text-base font-semibold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/20 transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
                    >
                      <Download className="h-5 w-5 shrink-0" />
                      <span>{copy.home.downloadMp4}</span>
                    </button>

                    <button
                      type="button"
                      data-testid="preview-upload-post-btn"
                      onClick={() => void handleUploadPostAction()}
                      className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-[#E06D53]/45 bg-[#E06D53]/12 px-4 text-base font-semibold text-[#F5F5F7] transition hover:bg-[#E06D53]/20 active:scale-[0.98] cursor-pointer"
                    >
                      <Upload className="h-5 w-5 shrink-0 text-[#E06D53]" />
                      <span>{copy.home.uploadPost}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      data-testid="preview-copy-caption-btn"
                      onClick={() => void handleCopyViralCaption()}
                      className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap ${
                        copiedCaption
                          ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300 ring-1 ring-emerald-500/40'
                          : 'border-[#262934] bg-[#0D0E12] text-[#F5F5F7] hover:border-[#E06D53]/45'
                      }`}
                    >
                      {copiedCaption ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <Copy className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                      )}
                      <span>
                        {lang === 'es'
                          ? copiedCaption
                            ? '¡Copiado!'
                            : ui.captionShort
                          : copiedCaption ? 'Copied!' : ui.captionShort}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="preview-copy-pinned-btn"
                      onClick={() => void handleCopyPinnedComment()}
                      className={`flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border px-2 text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer whitespace-nowrap ${
                        copiedComment
                          ? 'border-emerald-500/60 bg-emerald-950/40 text-emerald-300 ring-1 ring-emerald-500/40'
                          : 'border-[#262934] bg-[#0D0E12] text-[#F5F5F7] hover:border-[#E06D53]/45'
                      }`}
                    >
                      {copiedComment ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                      ) : (
                        <MessageSquareText className="h-4 w-4 shrink-0 text-[#9CA3AF]" />
                      )}
                      <span>
                        {lang === 'es'
                          ? copiedComment
                            ? '¡Copiado!'
                            : ui.commentShort
                          : copiedComment ? 'Copied!' : ui.commentShort}
                      </span>
                    </button>

                    <button
                      type="button"
                      data-testid="preview-remix-btn"
                      onClick={handleRemix}
                      disabled={isBuilding}
                      className="flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-[#262934] bg-[#0D0E12] px-2 text-xs sm:text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 active:scale-95 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`h-4 w-4 shrink-0 text-[#E06D53] ${
                          isRemixing || isBuilding ? 'animate-spin' : ''
                        }`}
                      />
                      <span>{isRemixing ? wc.remixing : copy.home.remix}</span>
                    </button>
                  </div>
                  {/* Honest Paid Upgrade Link After Preview */}
                  <button
                    type="button"
                    data-testid="true-ai-upsell-banner"
                    onClick={onOpenPricing}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-[#E06D53]/35 bg-[#E06D53]/10 px-4 py-2.5 text-start transition hover:border-[#E06D53]/65 hover:bg-[#E06D53]/16 active:scale-[0.99] cursor-pointer"
                  >
                    <span className="text-sm font-semibold text-[#F5F5F7]">
                      {wc.trueAiUpsellLabel}
                    </span>
                    <ChevronRight className="h-4 w-4 shrink-0 text-[#F28B74]" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 5. Collapsed Below Preview: 2x2 Quick Action Shortcuts & Custom Composer */}
        <div className="space-y-3 pt-1">
          <button
            type="button"
            data-testid="toggle-shortcuts-drawer"
            aria-expanded={shortcutsExpanded}
            onClick={() => setShortcutsExpanded((v) => !v)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] px-4 text-start transition hover:border-[#E06D53]/50 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Wand2 className="h-4 w-4 shrink-0 text-[#F28B74]" />
              <span className="truncate text-sm font-bold text-[#F5F5F7] sm:text-base">
                {lang === 'es' ? 'Más formas de crear' : 'More ways to create'}
              </span>
            </div>
            <ChevronRight
              className={`h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform ${
                shortcutsExpanded ? 'rotate-90 text-[#F28B74]' : ''
              }`}
            />
          </button>

          {shortcutsExpanded && (
            <div className="space-y-3">
              {/* 2x2 Quick Action Tiles */}
              <div ref={actionGridRef} data-testid="visual-action-grid" className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                data-testid="tile-create-story"
                onClick={() => {
                  setStudioTab('story');
                  setCustomComposerOpen(true);
                  window.setTimeout(() => {
                    document.getElementById('homepage-idea-input')?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'center',
                    });
                  }, 60);
                }}
                className="group flex min-h-[68px] items-center justify-between gap-2.5 rounded-2xl border border-[#E06D53]/45 bg-gradient-to-br from-[#21171A] via-[#171920] to-[#171920] px-3.5 py-3 text-start transition hover:border-[#E06D53] active:scale-[0.98] cursor-pointer sm:min-h-[76px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/18 text-[#F28B74] ring-1 ring-[#E06D53]/30">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#F5F5F7] sm:text-[15px]">
                      {ui.tileStoryTitle}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] font-medium text-[#F28B74]">
                      {ui.tileStorySub}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]/60 transition group-hover:translate-x-0.5 group-hover:text-[#F28B74]" />
              </button>

              <button
                type="button"
                data-testid="tile-photo-video"
                onClick={() => onOpenTransform()}
                className="group flex min-h-[68px] items-center justify-between gap-2.5 rounded-2xl border border-[#262934] bg-[#171920] px-3.5 py-3 text-start transition hover:border-[#E06D53]/55 active:scale-[0.98] cursor-pointer sm:min-h-[76px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300 ring-1 ring-amber-400/25">
                    <ImagePlus className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#F5F5F7] sm:text-[15px]">
                      {ui.tilePhotoTitle}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] font-medium text-[#9CA3AF]">
                      {ui.tilePhotoSub}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]/60 transition group-hover:translate-x-0.5 group-hover:text-[#F5F5F7]" />
              </button>

              <button
                type="button"
                data-testid="tile-auto-series"
                onClick={() => onOpenCreateSeries()}
                className="group flex min-h-[68px] items-center justify-between gap-2.5 rounded-2xl border border-[#262934] bg-[#171920] px-3.5 py-3 text-start transition hover:border-[#E06D53]/55 active:scale-[0.98] cursor-pointer sm:min-h-[76px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/25">
                    <Layers className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#F5F5F7] sm:text-[15px]">
                      {ui.tileSeriesTitle}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] font-medium text-[#9CA3AF]">
                      {ui.tileSeriesSub}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]/60 transition group-hover:translate-x-0.5 group-hover:text-[#F5F5F7]" />
              </button>

              <button
                type="button"
                data-testid="tile-more-tools"
                onClick={() => {
                  if (onOpenHookGenerator && studioTab === 'tools') {
                    onOpenHookGenerator();
                    return;
                  }
                  setStudioTab((prev) => (prev === 'tools' ? 'story' : 'tools'));
                  setCustomComposerOpen(true);
                }}
                className="group flex min-h-[68px] items-center justify-between gap-2.5 rounded-2xl border border-[#262934] bg-[#171920] px-3.5 py-3 text-start transition hover:border-[#E06D53]/55 active:scale-[0.98] cursor-pointer sm:min-h-[76px]"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-400/25">
                    <Wand2 className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <span className="block truncate text-sm font-bold text-[#F5F5F7] sm:text-[15px]">
                      {ui.tileToolsTitle}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] font-medium text-[#9CA3AF]">
                      {ui.tileToolsSub}
                    </span>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-[#9CA3AF]/60 transition group-hover:translate-x-0.5 group-hover:text-[#F5F5F7]" />
              </button>
            </div>

            {/* Slim 1-Line Launch / Type Bar + Try Free button (hidden after preview so Download MP4 is sole main CTA) */}
            {!preview && (
              <div data-testid="bottom-idea-input-bar" className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="open-custom-composer-btn"
                  onClick={() => {
                    setStudioTab('story');
                    setCustomComposerOpen((v) => !v);
                  }}
                  className="flex min-h-[48px] min-w-0 flex-1 items-center gap-2.5 rounded-2xl border border-[#262934] bg-[#171920] px-3.5 text-start text-sm text-[#9CA3AF] transition hover:border-[#E06D53]/55 cursor-pointer"
                >
                  <PenLine className="h-4 w-4 shrink-0 text-[#E06D53]" />
                  <span className="truncate">
                    {ideaInput.trim() || ui.writeIdeaPlaceholder}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="home-surprise-inline-btn"
                  title={copy.home.surpriseStory}
                  aria-label={copy.home.surpriseStory}
                  onClick={() => {
                    const next = SURPRISE_STORY_HOOKS[surpriseIdx % SURPRISE_STORY_HOOKS.length];
                    setSurpriseIdx((n) => (n + 1) % SURPRISE_STORY_HOOKS.length);
                    setStudioTab('story');
                    setCustomComposerOpen(true);
                    setIdeaInput(next.idea);
                    setPreviewStyle(next.style);
                    setSelectedPackId(next.packId);
                    launchBuild(next.idea, getTemplatePackById(next.packId), next.style, null);
                  }}
                  className="flex h-[48px] w-[48px] shrink-0 items-center justify-center rounded-2xl border border-[#E06D53]/45 bg-[#171920] text-[#E06D53] transition hover:border-[#E06D53] hover:bg-[#E06D53]/12 active:scale-95 cursor-pointer"
                >
                  <Dices className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  data-testid="hero-quick-free-btn"
                  onClick={() => handleSubmit()}
                  disabled={isBuilding}
                  className="flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl bg-gradient-to-r from-[#E86B4E] to-[#D97757] px-4 text-sm font-bold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/30 ring-1 ring-inset ring-white/20 transition hover:brightness-105 active:scale-95 disabled:opacity-70 cursor-pointer whitespace-nowrap"
                >
                  {isBuilding ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  <span>{ui.tryFreeShort}</span>
                </button>
              </div>
            )}

            {/* Collapsible Studio Panel (only expands when user wants to type or browse Quick Tools!) */}
            {customComposerOpen && studioTab === 'tools' ? (
              <div
                data-testid="quick-tools-panel"
                className="space-y-3 rounded-3xl border border-[#262934] bg-[#171920] p-4 sm:p-5"
              >
                {/* Clean Category Filter Strip */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
                  {(
                    [
                      { id: 'all', label: ui.toolsPopular },
                      { id: 'video', label: ui.toolsVideo },
                      { id: 'photo', label: ui.toolsPhoto },
                      { id: 'audio', label: ui.toolsAudio },
                    ] as const
                  ).map((cat) => {
                    const active = toolsCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => setToolsCategory(cat.id)}
                        className={`min-h-[38px] shrink-0 rounded-full px-3.5 text-sm font-semibold transition cursor-pointer ${
                          active
                            ? 'bg-[#F5F5F7] text-[#0D0E12]'
                            : 'border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>

                {/* Rich Artwork Tool Rows */}
                <div className="space-y-2">
                  {[
                    {
                      id: 'story-reel',
                      category: 'video' as const,
                      title: copy.home.tabStory,
                      sub: copy.home.subtitle,
                      thumb: pixarScene4Img,
                      icon: Sparkles,
                      onClick: () => {
                        setStudioTab('story');
                        window.setTimeout(() => ideaInputRef.current?.focus(), 60);
                      },
                    },
                    {
                      id: 'transform',
                      category: 'photo' as const,
                      title: copy.home.toolTransformTitle,
                      sub: copy.home.toolTransformSub,
                      thumb: sceneCatImg,
                      icon: ImagePlus,
                      onClick: () => onOpenTransform(),
                    },
                    {
                      id: 'true-ai',
                      category: 'video' as const,
                      title: copy.home.toolTrueAiTitle,
                      sub: copy.home.toolTrueAiSub,
                      thumb: sceneCinemaImg,
                      icon: Film,
                      onClick: () => (onOpenTrueAiVideo ? onOpenTrueAiVideo() : onOpenPricing()),
                    },
                    {
                      id: 'voice',
                      category: 'audio' as const,
                      title: copy.home.toolVoiceTitle,
                      sub: copy.home.toolVoiceSub,
                      thumb: stylePixarImg,
                      icon: Mic,
                      onClick: () => {
                        setStudioTab('story');
                        setShowVoiceCaptionTray(true);
                        if (!preview) {
                          handleSubmit();
                        } else {
                          window.setTimeout(() => {
                            previewCardRef.current?.scrollIntoView({
                              behavior: 'smooth',
                              block: 'start',
                            });
                          }, 80);
                        }
                      },
                    },
                  ]
                    .filter((t) => toolsCategory === 'all' || t.category === toolsCategory)
                    .map((tool) => {
                      const ToolIcon = tool.icon;
                      return (
                        <button
                          key={tool.id}
                          type="button"
                          data-testid={`quick-tool-${tool.id}`}
                          onClick={tool.onClick}
                          className="group flex min-h-[66px] w-full items-center gap-3.5 rounded-2xl border border-[#262934] bg-[#0D0E12] p-2.5 pr-4 text-start transition hover:border-[#E06D53]/55 cursor-pointer"
                        >
                          <img
                            src={tool.thumb}
                            alt=""
                            className="h-12 w-12 shrink-0 rounded-xl object-cover border border-[#262934] transition group-hover:scale-[1.03]"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="block text-base font-semibold text-[#F5F5F7]">
                              {tool.title}
                            </span>
                            <span className="block truncate text-sm text-[#9CA3AF]">
                              {tool.sub}
                            </span>
                          </span>
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#171920] text-[#E06D53]">
                            <ToolIcon className="h-4 w-4" />
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : customComposerOpen && !preview ? (
              /* Interactive Prompt Card (opens cleanly when user taps 60s Story or Write your own idea) */
              <form
                onSubmit={handleSubmit}
                className="space-y-3.5 rounded-3xl border border-[#262934] bg-[#171920] p-3.5 sm:space-y-4 sm:p-5"
              >
                {/* 1-Tap Viral Starter Chips (zero-typing instant preview triggers for cold visitors) */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="homepage-idea-input"
                      className="block text-xs sm:text-sm font-semibold text-[#9CA3AF]"
                    >
                      {copy.home.promptLabel}
                    </label>
                    <span className="text-[11px] font-medium text-[#9CA3AF]/80">
                      {ui.orTapIdea}
                    </span>
                  </div>

                  <div
                    data-testid="quick-idea-chips"
                    className="flex gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
                  >
                    {(
                      [
                        {
                          id: 'lynx',
                          label: ui.chipLynx,
                          idea: SURPRISE_STORY_HOOKS[0].idea,
                          style: 'pixar' as HomePreviewStyle,
                          packId: 'true_story' as TemplatePack['id'],
                        },
                        {
                          id: 'monitor',
                          label: ui.chipMonitor,
                          idea: SURPRISE_STORY_HOOKS[4].idea,
                          style: 'suspense' as HomePreviewStyle,
                          packId: 'horror' as TemplatePack['id'],
                        },
                        {
                          id: 'cat',
                          label: ui.chipCat,
                          idea: SURPRISE_STORY_HOOKS[6].idea,
                          style: 'pet' as HomePreviewStyle,
                          packId: 'true_story' as TemplatePack['id'],
                        },
                      ] as const
                    ).map((chip) => (
                      <button
                        key={chip.id}
                        type="button"
                        data-testid={`starter-chip-${chip.id}`}
                        onClick={() => {
                          setIdeaInput(chip.idea);
                          setPreviewStyle(chip.style);
                          setSelectedPackId(chip.packId);
                          launchBuild(chip.idea, getTemplatePackById(chip.packId), chip.style);
                        }}
                        className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-xl border border-[#262934] bg-[#0D0E12] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 hover:bg-[#1E212B] active:scale-95 cursor-pointer whitespace-nowrap"
                      >
                        <Play className="h-3 w-3 text-[#E06D53] fill-current" />
                        <span>{chip.label}</span>
                      </button>
                    ))}
                  </div>

                  <div className="rounded-2xl border border-[#262934] bg-[#0D0E12] transition-colors focus-within:border-[#E06D53]">
                    <textarea
                      id="homepage-idea-input"
                      ref={ideaInputRef}
                      rows={2}
                      value={ideaInput}
                      onChange={(e) => setIdeaInput(e.target.value)}
                      placeholder={typedPlaceholder || copy.home.placeholderExamples[0]}
                      className="min-h-[58px] w-full resize-none bg-transparent px-3.5 pt-2.5 pb-1.5 text-base text-[#F5F5F7] outline-none placeholder:text-[#9CA3AF]/60 sm:min-h-[76px] sm:px-4 sm:pt-3.5 sm:pb-2"
                    />
                    <div className="flex items-center justify-between gap-2 border-t border-[#262934]/70 px-3 py-1.5 sm:py-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          data-testid="surprise-story-btn"
                          onClick={handleSurpriseStory}
                          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E06D53]/40 bg-[#E06D53]/12 px-3 text-xs sm:text-sm font-semibold text-[#F5F5F7] transition hover:bg-[#E06D53]/20 active:scale-95 cursor-pointer"
                        >
                          <Dices className="h-4 w-4 text-[#E06D53]" />
                          <span>{copy.home.surpriseStory}</span>
                        </button>
                        {ideaInput.trim().length > 0 && (
                          <button
                            type="button"
                            data-testid="clear-idea-btn"
                            aria-label={copy.home.clear}
                            onClick={() => {
                              setIdeaInput('');
                              ideaInputRef.current?.focus();
                            }}
                            className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-[#262934] bg-[#171920] px-3 text-xs sm:text-sm font-semibold text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
                          >
                            <span>{copy.home.clear}</span>
                            <X className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="submit"
                        data-testid="prompt-quick-send-btn"
                        aria-label={copy.home.createCta}
                        disabled={isBuilding}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#E86B4E] to-[#D97757] text-[#F5F5F7] shadow-md shadow-[#E06D53]/30 transition hover:brightness-105 active:scale-95 disabled:opacity-60 cursor-pointer sm:h-10 sm:w-10"
                      >
                        {isBuilding ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <ArrowUp className="h-5 w-5" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Dominant Focal Primary Free Video CTA (tactile, unmistakable, zero-typing friendly) */}
                <div className="space-y-1.5">
                  <button
                    type="submit"
                    data-testid="hero-create-free-btn"
                    disabled={isBuilding}
                    className="group relative flex min-h-[58px] w-full items-center justify-center gap-2.5 overflow-hidden rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-5 py-3.5 text-[17px] font-bold tracking-tight text-[#F5F5F7] ring-1 ring-inset ring-white/25 shadow-[0_12px_32px_rgba(224,109,83,0.42)] transition hover:brightness-105 active:scale-[0.985] disabled:opacity-70 cursor-pointer sm:min-h-[60px] sm:text-lg"
                  >
                    {isBuilding ? (
                      <Loader2 className="h-5 w-5 animate-spin shrink-0" />
                    ) : (
                      <Sparkles className="h-5 w-5 shrink-0" />
                    )}
                    <span>{copy.home.createCta}</span>
                    {!isBuilding && (
                      <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                    )}
                  </button>
                  <p className="text-center text-xs font-medium text-[#9CA3AF] sm:text-sm">
                    {copy.home.createSubcopy}
                  </p>
                </div>

                {/* Swipeable Visual Style Artwork Cards (all 10 studio looks) */}
                <div className="space-y-2 pt-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-semibold text-[#9CA3AF]">
                      {copy.home.styleHeading}
                    </span>
                    <span className="text-xs font-medium text-[#9CA3AF]/80 sm:hidden">
                      {ui.looksSwipeMobile}
                    </span>
                    <span className="hidden text-xs font-medium text-[#9CA3AF]/80 sm:inline">
                      {ui.looksDesktop}
                    </span>
                  </div>
                  <div
                    className="flex snap-x gap-2.5 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-5 sm:overflow-visible"
                    role="radiogroup"
                    aria-label={copy.home.styleHeading}
                  >
                    {styleOptions.map((style) => {
                      const active = previewStyle === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`style-card-${style.id}`}
                          onClick={() => {
                            const safeClickedStyle = resolveSafeHomeStyle(
                              style.id,
                              previewStoryText,
                              style.packId
                            );
                            setPreviewStyle(safeClickedStyle);
                            setSelectedPackId(style.packId);
                            setPreviewHeroImg(null);
                            setPreview((prev) => {
                              if (!prev) return prev;
                              const updated: InstantStoryPreview = {
                                ...prev,
                                packId: style.packId,
                                visualStylePreset: STYLE_PRESET_LABEL[safeClickedStyle],
                              };
                              savePendingIdea(updated);
                              onSyncPreviewToStudio(updated);
                              return updated;
                            });
                          }}
                          className={`group relative w-[108px] shrink-0 snap-start overflow-hidden rounded-2xl border text-start transition active:scale-[0.98] cursor-pointer sm:w-auto ${
                            active
                              ? 'border-[#E06D53] ring-2 ring-[#E06D53]/40 bg-[#0D0E12]'
                              : 'border-[#262934] bg-[#0D0E12] hover:border-[#E06D53]/45'
                          }`}
                        >
                          <div className="relative h-[80px] w-full overflow-hidden bg-[#1C1F2B] sm:h-[86px]">
                            <img
                              src={style.img}
                              alt={style.label}
                              loading="eager"
                              decoding="async"
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.retried) {
                                  img.dataset.retried = '1';
                                  img.src = style.fallbackImg;
                                } else if (img.dataset.retried === '1') {
                                  img.dataset.retried = '2';
                                  img.src = pixarScene4Img;
                                }
                              }}
                              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                            />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0D0E12]/90 via-transparent to-transparent" />
                            {active && (
                              <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#E06D53] text-[#F5F5F7]">
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </span>
                            )}
                          </div>
                          <span
                            className={`block truncate px-2.5 py-1.5 text-xs sm:py-2 sm:text-[13px] font-semibold ${
                              active ? 'text-[#F5F5F7]' : 'text-[#9CA3AF]'
                            }`}
                          >
                            {style.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </form>
            ) : null}
              {onOpenRewards && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    data-testid="home-rewards-btn"
                    onClick={onOpenRewards}
                    aria-label={lang === 'es' ? 'Video gratis y recompensas' : 'Free Video and Perks'}
                    className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#E06D53]/40 bg-[#171920] px-3.5 text-xs font-bold text-[#F5F5F7] transition hover:border-[#E06D53] cursor-pointer whitespace-nowrap"
                  >
                    <Gift className="h-4 w-4 text-[#F28B74]" />
                    <span>{ui.perksLabel}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* 6. Collapsed Below Preview: 52 Templates, Featured Reels & Quick Start Stories */}
        <div className="space-y-3">
          <button
            type="button"
            data-testid="toggle-templates-drawer"
            aria-expanded={templatesExpanded}
            onClick={() => setTemplatesExpanded((v) => !v)}
            className="flex min-h-[52px] w-full items-center justify-between gap-3 rounded-2xl border border-[#262934] bg-[#171920] px-4 text-start transition hover:border-[#E06D53]/50 cursor-pointer"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <Layers className="h-4 w-4 shrink-0 text-[#F28B74]" />
              <span className="truncate text-sm font-bold text-[#F5F5F7] sm:text-base">
                {lang === 'es' ? 'Explorar 52 plantillas e historias' : 'Browse 52 templates & stories'}
              </span>
            </div>
            <ChevronRight
              className={`h-4 w-4 shrink-0 text-[#9CA3AF] transition-transform ${
                templatesExpanded ? 'rotate-90 text-[#F28B74]' : ''
              }`}
            />
          </button>

          {templatesExpanded && (
            <div className="space-y-5">
              {/* Featured 3-Card Real Looping Video Strip */}
              <div
                ref={featuredStripRef}
                data-testid="featured-video-strip"
                className="space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-[17px] font-bold tracking-tight text-[#F5F5F7] sm:text-lg">
                    {ui.featuredTitle}
            </h2>
            <span className="text-xs font-medium text-[#9CA3AF]">
              {ui.featuredSub}
            </span>
          </div>

          <div className="flex snap-x gap-2.5 overflow-x-auto pb-1 no-scrollbar sm:grid sm:grid-cols-3 sm:gap-3.5 sm:overflow-visible">
            {featuredShowcases.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`featured-card-${item.id}`}
                onClick={() => openFeaturedInPreview(item)}
                className="group relative aspect-[9/12] w-[42vw] max-w-[196px] shrink-0 snap-start overflow-hidden rounded-2xl border border-[#262934] bg-[#1C1F2B] text-start transition hover:border-[#E06D53]/65 active:scale-[0.98] cursor-pointer sm:w-auto sm:max-w-none"
              >
                <img
                  src={item.img}
                  alt={item.title}
                  loading="eager"
                  decoding="async"
                  fetchPriority="high"
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    const fb = item.fallbackImg || pixarScene4Img;
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-[#0D0E12] via-[#0D0E12]/70 to-transparent" />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#0D0E12]/75 text-[#F5F5F7] backdrop-blur-md"
                >
                  <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
                </span>
                <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5">
                  <p className="truncate text-[10px] font-semibold text-[#F28B74]">
                    {item.formatLabel} · {item.styleLabel}
                  </p>
                  <p className="mt-0.5 line-clamp-2 text-[13px] font-bold leading-tight text-[#F5F5F7] sm:text-sm">
                    {item.title}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* 2.1 Live Search + Category Filter Tabs + Mixed 30-Template 2-Column Gallery */}
        <div data-testid="visual-gallery-section" className="space-y-3">
          {/* Live Search Input */}
          <div className="relative mr-14 flex items-center sm:mr-0">
            <Search className="pointer-events-none absolute left-3.5 h-4 w-4 text-[#9CA3AF]" />
            <input
              ref={searchInputRef}
              type="search"
              data-testid="template-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={ui.searchPlaceholder}
              aria-label={ui.searchPlaceholder}
              className="min-h-[44px] w-full rounded-2xl border border-[#262934] bg-[#171920] pl-10 pr-10 text-sm text-[#F5F5F7] outline-none transition placeholder:text-[#9CA3AF]/70 focus:border-[#E06D53]"
            />
            {searchQuery.trim().length > 0 && (
              <button
                type="button"
                aria-label={copy.home.clear}
                onClick={() => {
                  setSearchQuery('');
                  searchInputRef.current?.focus();
                }}
                className="absolute right-2 flex h-8 w-8 items-center justify-center rounded-full text-[#9CA3AF] hover:bg-[#0D0E12] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
            {GALLERY_CATEGORIES.map((cat) => {
              const active = activeGalleryCategory === cat.id;
              const isSavedTab = cat.id === 'saved';
              const localizedCatLabel = ui.categories[cat.id] || cat.label;
              return (
                <button
                  key={cat.id}
                  type="button"
                  data-testid={`gallery-cat-${cat.id}`}
                  onClick={() => setActiveGalleryCategory(cat.id)}
                  className={`inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap sm:text-sm ${
                    active
                      ? 'bg-[#F5F5F7] text-[#0D0E12]'
                      : 'border border-[#262934] bg-[#171920] text-[#9CA3AF] hover:text-[#F5F5F7]'
                  }`}
                >
                  {isSavedTab && (
                    <Star
                      className={`h-3.5 w-3.5 ${
                        active
                          ? 'fill-[#0D0E12] text-[#0D0E12]'
                          : savedTemplateIds.length > 0
                            ? 'fill-[#E06D53] text-[#E06D53]'
                            : 'text-[#9CA3AF]'
                      }`}
                    />
                  )}
                  <span>
                    {isSavedTab && savedTemplateIds.length > 0
                      ? `${localizedCatLabel} (${savedTemplateIds.length})`
                      : localizedCatLabel}
                  </span>
                </button>
              );
            })}
          </div>

          {filteredGalleryCards.length === 0 ? (
            <div
              data-testid="gallery-empty-state"
              className="flex flex-col items-center justify-center gap-2.5 rounded-3xl border border-[#262934] bg-[#171920] px-5 py-10 text-center"
            >
              <Star className="h-6 w-6 text-[#E06D53]" />
              <p className="text-sm font-bold text-[#F5F5F7]">
                {activeGalleryCategory === 'saved'
                  ? ui.emptySavedTitle
                  : ui.emptySearchTitle}
              </p>
              <p className="max-w-xs text-xs text-[#9CA3AF]">
                {activeGalleryCategory === 'saved'
                  ? ui.emptySavedSub
                  : ui.emptySearchSub}
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setActiveGalleryCategory('all');
                }}
                className="mt-1 inline-flex min-h-[40px] items-center rounded-full bg-[#F5F5F7] px-4 text-xs font-bold text-[#0D0E12] transition hover:bg-white cursor-pointer"
              >
                {ui.browseTrendingBtn}
              </button>
            </div>
          ) : (
            <div
              data-testid="visual-gallery-grid"
              className="grid grid-cols-2 gap-2.5 sm:gap-3.5 md:grid-cols-3 lg:grid-cols-4"
            >
              {filteredGalleryCards.map((card) => {
                const isSaved = savedSet.has(card.id);
                return (
                  <article
                    key={card.id}
                    data-testid={`gallery-card-${card.id}`}
                    className={`group relative overflow-hidden rounded-2xl border border-[#262934] bg-[#171920] ${
                      card.tall ? 'aspect-[9/13]' : 'aspect-[9/11]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-label={lang === 'es' ? `Vista previa de ${card.title}` : `Preview ${card.title}`}
                      onClick={() => setSelectedGalleryCard(card)}
                      className="block h-full w-full text-start cursor-pointer"
                    >
                      <img
                        src={card.img}
                        alt={card.title}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(e) => {
                          const img = e.currentTarget;
                          const fb = card.fallbackImg || pixarScene4Img;
                          if (img.src !== fb) img.src = fb;
                        }}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-[#0D0E12] via-[#0D0E12]/70 to-transparent" />
                    </button>

                    {/* Clean Bookmark Star Toggle (top-right, generous 36px hit target) */}
                    <button
                      type="button"
                      data-testid={`gallery-save-${card.id}`}
                      aria-label={
                        lang === 'es'
                          ? isSaved
                            ? `Quitar ${card.title} de Guardados`
                            : `Guardar ${card.title}`
                          : isSaved
                            ? `Remove ${card.title} from Saved`
                            : `Save ${card.title}`
                      }
                      aria-pressed={isSaved}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleSaveTemplate(card.id, card.title);
                      }}
                      className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-[#0D0E12]/72 text-[#F5F5F7] backdrop-blur-md transition hover:bg-[#0D0E12]/90 active:scale-90 cursor-pointer"
                    >
                      <Star
                        className={`h-4 w-4 ${
                          isSaved ? 'fill-[#E06D53] text-[#E06D53]' : 'text-[#F5F5F7]/85'
                        }`}
                      />
                    </button>

                    <div className="pointer-events-none absolute inset-x-2.5 bottom-2.5 flex items-end justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[10px] font-semibold text-[#F28B74]">
                          {card.formatLabel}
                        </p>
                        <h3 className="line-clamp-2 text-[13px] font-bold leading-tight text-[#F5F5F7] sm:text-sm">
                          {card.title}
                        </h3>
                      </div>
                      <button
                        type="button"
                        data-testid={`gallery-use-${card.id}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUseGalleryCard(card);
                        }}
                        className="pointer-events-auto flex min-h-[34px] shrink-0 items-center rounded-full bg-[#F5F5F7] px-3 text-xs font-bold text-[#0D0E12] shadow-md transition hover:bg-[#E06D53] hover:text-[#F5F5F7] active:scale-95 cursor-pointer whitespace-nowrap"
                      >
                        {ui.useBtn}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* 5. Quick Start Real Vertical Stories Strip (never promo) */}
        <div data-testid="quick-start-strip" className="space-y-3 pt-1">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-[20px] font-bold text-[#F5F5F7]">{copy.home.quickStartHeading}</h2>
            <span className="text-sm font-medium text-[#9CA3AF]">{copy.home.quickStartHint}</span>
          </div>

          <div className="flex snap-x gap-3.5 overflow-x-auto pb-2 no-scrollbar">
            {quickStarts.map((item) => {
              const cardLabel = item.id === 'quick-0' ? `#1 · ${item.label}` : item.label;
              return (
                <article
                  key={item.id}
                  className="flex w-[80vw] max-w-[300px] shrink-0 snap-start flex-col overflow-hidden rounded-3xl border border-[#262934] bg-[#171920] sm:w-[270px]"
                >
                  <div className="group relative aspect-[9/11] w-full overflow-hidden bg-[#0D0E12]">
                    <button
                      type="button"
                      data-testid={`quick-expand-${item.id}`}
                      aria-label={lang === 'es' ? `Ver ${item.title} en pantalla completa` : `Watch ${item.title} fullscreen`}
                      onClick={() => {
                        muteHeroVideo();
                        stopPreviewPlayback();
                        setExpandedQuickStory({
                          id: item.id,
                          label: cardLabel,
                          title: item.title,
                          subtitle: item.subtitle,
                          videoUrl: item.videoUrl,
                          coverUrl: item.coverUrl || item.fallbackImg,
                          idea: item.idea,
                          storyStyle: item.style,
                          packId: item.packId,
                        });
                      }}
                      className="relative block h-full w-full text-start cursor-pointer"
                    >
                      <img
                        src={item.coverUrl || item.fallbackImg}
                        alt={item.title}
                        loading="eager"
                        decoding="async"
                        fetchPriority="high"
                        onError={(e) => {
                          const img = e.currentTarget;
                          const fb = item.fallbackImg || getStoryPosterArtwork(item.title);
                          if (img.src !== fb) img.src = fb;
                        }}
                        className="h-full w-full bg-[#1C1F2B] object-cover transition duration-300 group-hover:scale-[1.03]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0D0E12]/85 to-transparent" />
                      <span className="pointer-events-none absolute left-3 top-3 rounded-full border border-[#262934] bg-[#0D0E12]/80 px-2.5 py-1 text-xs font-semibold text-[#F5F5F7] backdrop-blur-md">
                        {cardLabel}
                      </span>
                      <span className="pointer-events-none absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/78 text-[#F5F5F7] backdrop-blur-md transition group-hover:border-[#E06D53]">
                        <Maximize2 className="h-4 w-4" />
                      </span>
                      {item.videoUrl && (
                        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/20 bg-[#0D0E12]/75 text-[#F5F5F7] shadow-xl backdrop-blur-md transition group-hover:scale-105 group-hover:bg-[#E06D53]">
                            <Play className="ml-0.5 h-5 w-5 fill-current" />
                          </span>
                        </span>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
                    <div className="space-y-1.5">
                      <p className="line-clamp-3 text-base font-semibold leading-snug text-[#F5F5F7]">
                        {item.title}
                      </p>
                      {item.subtitle && (
                        <p className="line-clamp-2 text-xs leading-relaxed text-[#9CA3AF]">
                          {item.subtitle}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      data-testid={`quick-remix-${item.id}`}
                      onClick={() => handleUseStoryIdea(item.idea, item.style, item.packId)}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-base font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/60 active:scale-[0.98] cursor-pointer"
                    >
                      <RefreshCw className="h-4 w-4 text-[#E06D53]" />
                      <span>{copy.home.remixThisStory}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
            </div>
          )}
        </div>

        {/* Quiet Manual Feedback Link — bottom-only after preview, never shown above fold or covering buttons */}
        {preview && !isBuilding && (
          <div className="flex justify-center pt-1">
            <button
              type="button"
              data-testid="home-manual-feedback-link"
              onClick={() => window.dispatchEvent(new CustomEvent('loopreel:open-feedback'))}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium text-[#9CA3AF] transition hover:text-[#F5F5F7] cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-[#E06D53]" />
              <span>{ui.feedbackPrompt}</span>
            </button>
          </div>
        )}
      </div>

      {/* Sticky Bottom Mobile CTA — ONLY renders after the main hero CTA has completely scrolled off the top of the viewport (zero duplicate CTAs) */}
      {!primaryCtaInView && !isBuilding && !isSignInModalOpen && !gateModalOpen && !expandedQuickStory && !selectedGalleryCard && (
        <div
          data-testid="sticky-mobile-free-cta-wrap"
          className="pointer-events-none fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+104px)] z-[45] px-3.5 sm:hidden"
        >
          <button
            type="button"
            data-testid="sticky-mobile-free-cta"
            onClick={handlePrimaryFreeReelCta}
            disabled={isBuilding}
            className="pointer-events-auto flex min-h-[60px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-5 py-3 text-center text-[17px] font-extrabold leading-tight tracking-tight text-[#F5F5F7] ring-1 ring-inset ring-white/25 shadow-[0_14px_36px_rgba(224,109,83,0.52)] transition hover:brightness-105 active:scale-[0.985] disabled:opacity-70 cursor-pointer"
          >
            {isBuilding ? (
              <Loader2 className="h-5 w-5 animate-spin shrink-0" />
            ) : (
              <Sparkles className="h-5 w-5 shrink-0" />
            )}
            <span>{(HERO_CONVERSION_COPY[lang] || HERO_CONVERSION_COPY.en).ctaLabel}</span>
            <ChevronRight className="h-5 w-5 shrink-0" />
          </button>
        </div>
      )}

      {/* Upgraded Full-Screen Template Preview Modal (Share, Star Favorites & 1-Tap Use Template) */}
      {selectedGalleryCard && (
        <div
          data-testid="gallery-try-sheet"
          className="fixed inset-0 z-[112] flex items-end justify-center bg-black/85 p-0 backdrop-blur-md sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={selectedGalleryCard.title}
          onClick={() => setSelectedGalleryCard(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="lr-sheet-up flex max-h-[94dvh] w-full max-w-sm flex-col overflow-hidden rounded-t-[28px] border border-[#262934] bg-[#14161D] shadow-2xl sm:rounded-[28px]"
          >
            <div className="relative aspect-[9/12] w-full overflow-hidden bg-[#0D0E12]">
              {selectedGalleryCard.videoUrl ? (
                <video
                  src={selectedGalleryCard.videoUrl}
                  poster={selectedGalleryCard.img}
                  autoPlay
                  loop
                  playsInline
                  controls
                  controlsList="nodownload noplaybackrate"
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src={selectedGalleryCard.img}
                  alt={selectedGalleryCard.title}
                  referrerPolicy="no-referrer"
                  onError={(e) => {
                    const img = e.currentTarget;
                    const fb = selectedGalleryCard.fallbackImg || pixarScene4Img;
                    if (img.src !== fb) img.src = fb;
                  }}
                  className="lr-ken-burns h-full w-full object-cover"
                />
              )}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-[#14161D] via-[#14161D]/60 to-transparent" />

              {/* Top Overlay Actions: Close, Share, Bookmark Star */}
              <div className="absolute inset-x-3.5 top-3.5 flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-label={lang === 'es' ? 'Cerrar vista previa' : 'Close preview'}
                  onClick={() => setSelectedGalleryCard(null)}
                  className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/80 text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-testid="preview-modal-share-btn"
                    aria-label={lang === 'es' ? `Compartir ${selectedGalleryCard.title}` : `Share ${selectedGalleryCard.title}`}
                    onClick={() => void handleShareTemplate(selectedGalleryCard)}
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/80 text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
                  >
                    <Share2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    data-testid="preview-modal-save-btn"
                    aria-label={
                      savedSet.has(selectedGalleryCard.id)
                        ? lang === 'es'
                          ? 'Quitar de guardados'
                          : lang === 'ar'
                            ? 'إزالة من المحفوظات'
                            : 'Remove from Saved'
                        : lang === 'es'
                          ? 'Guardar plantilla'
                          : lang === 'ar'
                            ? 'حفظ القالب'
                            : 'Save template'
                    }
                    aria-pressed={savedSet.has(selectedGalleryCard.id)}
                    onClick={() =>
                      toggleSaveTemplate(selectedGalleryCard.id, selectedGalleryCard.title)
                    }
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-[#0D0E12]/80 text-[#F5F5F7] backdrop-blur-md transition hover:border-[#E06D53] cursor-pointer"
                  >
                    <Star
                      className={`h-4 w-4 ${
                        savedSet.has(selectedGalleryCard.id)
                          ? 'fill-[#E06D53] text-[#E06D53]'
                          : 'text-[#F5F5F7]'
                      }`}
                    />
                  </button>
                </div>
              </div>

              <div className="pointer-events-none absolute inset-x-4 bottom-3">
                <span className="text-xs font-semibold text-[#F28B74]">
                  {selectedGalleryCard.formatLabel} · {selectedGalleryCard.styleLabel}
                </span>
                <h2 className="mt-0.5 text-xl font-extrabold leading-tight text-[#F5F5F7]">
                  {selectedGalleryCard.title}
                </h2>
              </div>
            </div>

            <div className="space-y-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:p-5">
              <p className="text-sm leading-relaxed text-[#D1D5DB]">
                {selectedGalleryCard.hook}
              </p>
              <button
                type="button"
                data-testid="gallery-sheet-try-btn"
                onClick={() => handleUseGalleryCard(selectedGalleryCard)}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#E86B4E] via-[#E06D53] to-[#D97A4A] px-5 text-base font-bold text-[#F5F5F7] shadow-[0_10px_28px_rgba(224,109,83,0.4)] ring-1 ring-inset ring-white/20 transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
              >
                {selectedGalleryCard.mode === 'photo_transform' ? (
                  <>
                    <ImagePlus className="h-5 w-5 shrink-0" />
                    <span>{ui.galleryUsePhoto}</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="h-5 w-5 shrink-0" />
                    <span>{ui.galleryMakeFree}</span>
                  </>
                )}
              </button>
              {selectedGalleryCard.mode === 'story' && !isSignedIn && (
                <p className="text-center text-xs font-medium text-[#9CA3AF]">
                  {ui.galleryFreeNote}
                </p>
              )}
              {selectedGalleryCard.mode === 'story' && (
                <button
                  type="button"
                  onClick={() => {
                    const card = selectedGalleryCard;
                    setSelectedGalleryCard(null);
                    setIdeaInput(card.idea);
                    setPreviewStyle(card.styleKey);
                    setSelectedPackId(card.packId);
                    setStudioTab('story');
                    setCustomComposerOpen(true);
                    window.setTimeout(() => {
                      document.getElementById('homepage-idea-input')?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'center',
                      });
                    }, 80);
                  }}
                  className="flex min-h-[44px] w-full items-center justify-center rounded-2xl border border-[#262934] bg-[#0D0E12] px-4 text-sm font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/45 cursor-pointer"
                >
                  {ui.galleryCustomizeFirst}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Tap-to-Expand Fullscreen Vertical Story Lightbox for Quick Start cards */}
      <StoryPreviewLightbox
        story={expandedQuickStory}
        ctaLabel={copy.home.remixThisStory}
        onClose={() => setExpandedQuickStory(null)}
        onUseStory={() => {
          if (!expandedQuickStory) return;
          handleUseStoryIdea(
            expandedQuickStory.idea,
            expandedQuickStory.storyStyle,
            expandedQuickStory.packId
          );
        }}
      />

      {/* Sign-Up Gate Modal — Opens ONLY when guest clicks Download / Upload / Export */}
      {gateModalOpen && preview && !isSignedIn && (
        <div
          className="fixed inset-0 z-[110] flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          onClick={() => setGateModalOpen(false)}
        >
          <div className="lr-sheet-up relative w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              aria-label={copy.lumi.close}
              onClick={() => setGateModalOpen(false)}
              className="absolute right-4 top-4 z-10 flex h-10 w-10 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
            <GuestUnlockCard
              title={preview.title}
              sceneCount={preview.scenes.length}
              durationSec={preview.totalDurationSec}
              busy={unlockBusy}
              error={unlockError}
              onGoogle={() => handleGuestGateUnlock({ method: 'google' })}
              onApple={() => handleGuestGateUnlock({ method: 'apple' })}
              onEmail={(credentials) =>
                handleGuestGateUnlock({ method: 'email', ...credentials })
              }
              onPasswordReset={handleUnlockPasswordReset}
            />
          </div>
        </div>
      )}

      {/* Voice & Caption Drawer (Mobile Slide-Up Bottom Sheet — opens immediately in-viewport when tapping Voice · Captions on phone) */}
      {showVoiceCaptionTray && preview && (
        <div
          data-testid="voice-caption-drawer-mobile"
          className="fixed inset-0 z-[105] flex items-end justify-center bg-black/75 backdrop-blur-sm sm:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={`${copy.home.voiceLabel} · ${copy.home.captionsLabel}`}
          onClick={() => setShowVoiceCaptionTray(false)}
        >
          <div
            className="lr-sheet-up flex max-h-[85dvh] w-full flex-col overflow-y-auto rounded-t-3xl border-t border-[#262934] bg-[#171920] p-5 pb-8 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer drag handle */}
            <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#262934]" />

            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#262934] pb-3 mb-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E06D53]/15 text-[#E06D53]">
                  <Volume2 className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-base font-bold text-[#F5F5F7]">
                    {copy.home.voiceLabel} · {copy.home.captionsLabel}
                  </h3>
                  <p className="truncate text-xs font-medium text-[#9CA3AF]">
                    {preview.voiceLabel} · {preview.captionLabel}
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label={copy.lumi.close}
                onClick={() => setShowVoiceCaptionTray(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Voice Options */}
            <div className="space-y-2 mb-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF]">
                  <Mic className="h-3.5 w-3.5 text-[#E06D53]" />
                  <span>{copy.home.voiceLabel}</span>
                </div>
                <button
                  type="button"
                  data-testid="mobile-voice-mute-toggle"
                  onClick={handleToggleStoryAudioMute}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                    isStoryAudioMuted
                      ? 'border-rose-500/50 bg-rose-950/60 text-rose-200'
                      : 'border-[#262934] bg-[#0D0E12] text-[#F5F5F7]'
                  }`}
                >
                  {isStoryAudioMuted ? (
                    <>
                      <VolumeX className="h-3.5 w-3.5 text-rose-300" />
                      <span>{lang === 'es' ? 'Activar voz' : 'Unmute voice'}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="h-3.5 w-3.5 text-[#E06D53]" />
                      <span>{lang === 'es' ? 'Silenciar voz' : 'Mute voice'}</span>
                    </>
                  )}
                </button>
              </div>
              <div className="grid grid-cols-1 gap-2">
                {PREVIEW_VOICE_OPTIONS.map((v) => {
                  const isSelected = preview.voice === v.id;
                  const sampling = playingSampleVoiceId === v.id;
                  return (
                    <div
                      key={v.id}
                      className={`flex min-h-[46px] items-center justify-between overflow-hidden rounded-xl border transition ${
                        isSelected
                          ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7] ring-1 ring-[#E06D53]/40'
                          : 'border-[#262934] bg-[#0D0E12] text-[#9CA3AF]'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`mobile-voice-option-${v.id}`}
                        onClick={() => handleVoiceChange(v.id)}
                        className="flex flex-1 min-h-[46px] items-center gap-2.5 px-3.5 py-2.5 text-start cursor-pointer"
                      >
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            isSelected ? 'text-[#E06D53]' : 'text-[#262934]'
                          }`}
                        />
                        <span className="text-sm font-semibold">{v.label}</span>
                      </button>
                      <button
                        type="button"
                        data-testid={`mobile-voice-sample-${v.id}`}
                        onClick={() => playVoiceSample(v.id)}
                        className={`flex min-h-[46px] items-center gap-1.5 border-l border-[#262934] px-3 text-xs font-semibold transition cursor-pointer ${
                          sampling
                            ? 'bg-[#E06D53] text-white'
                            : 'text-[#F28B74] hover:bg-[#171920]'
                        }`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>
                          {sampling
                            ? lang === 'es'
                              ? 'Parar'
                              : 'Stop'
                            : lang === 'es'
                              ? 'Probar'
                              : 'Sample'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Caption Style Options */}
            <div className="space-y-2 mb-5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9CA3AF]">
                <Type className="h-3.5 w-3.5 text-[#E06D53]" />
                <span>{copy.home.captionsLabel}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PREVIEW_CAPTION_OPTIONS.map((opt) => {
                  const isSelected = preview.captionStyle === opt.style;
                  return (
                    <button
                      key={opt.style}
                      type="button"
                      data-testid={`mobile-caption-option-${opt.style}`}
                      onClick={() => handleCaptionStyleChange(opt.style)}
                      className={`flex min-h-[44px] items-center justify-between rounded-xl border p-2.5 text-start transition cursor-pointer ${
                        isSelected
                          ? 'border-[#E06D53] bg-[#E06D53]/15 text-[#F5F5F7] ring-1 ring-[#E06D53]/40'
                          : 'border-[#262934] bg-[#0D0E12] text-[#9CA3AF] hover:text-[#F5F5F7]'
                      }`}
                    >
                      <span className="truncate text-xs font-semibold">
                        {lang === 'es' ? opt.labelEs : opt.label}
                      </span>
                      {isSelected && (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#E06D53]" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Done CTA */}
            <button
              type="button"
              data-testid="mobile-voice-done-btn"
              onClick={() => setShowVoiceCaptionTray(false)}
              className="flex min-h-[48px] w-full items-center justify-center rounded-xl bg-gradient-to-r from-[#E06D53] to-[#D97757] text-sm font-bold text-[#F5F5F7] shadow-lg shadow-[#E06D53]/25 transition hover:brightness-105 active:scale-[0.98] cursor-pointer"
            >
              {lang === 'es' ? 'Listo' : 'Done'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
