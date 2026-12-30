import React, { useEffect, useRef, useState } from 'react';
import {
  CameraMotion,
  OverlayType,
  RenderJob,
  RenderScene,
  TransitionType,
  UserSettings,
} from '../types/renderManifest';
import {
  DEFAULT_VISUAL_STYLE_PRESET,
  getVisualStyleSuffix,
} from '../data/visualStylePresets';
import { stripInternalPromptLeak } from '../data/templatePacks';
import { localizeStylePresetLabel, useAppLanguage } from '../data/i18n';
import {
  APEX_CINEMA_PRESETS,
  STRAY_ANIMAL_HERO_PRESET,
  TRUE_ANIMAL_HERO_PRESETS,
  type ViralSkitTemplate,
} from '../../lib/viralSkitPresets';
import { ViralStoryVault } from './ViralStoryVault';
import { SceneImageWithFallback } from './SceneImageWithFallback';
import {
  FEATURED_SHOWCASE_ITEMS,
  VISUAL_GALLERY_CARDS,
  type GalleryCategory,
  type GalleryStyleKey,
} from '../data/visualGallery';
import { localizeGalleryCard } from '../data/storyCardLocalizations';
import {
  DURATION_SCENE_TARGETS,
  getVaultThumbnailForPreset,
  syncJobDurationAndScenes,
  syncJobVisualArtwork,
} from '../data/vaultThumbnails';
import { getWizardCopy } from '../data/wizardCopy';

import { VIRAL_ART_STYLE_CARDS } from '../data/viralSkitStyleImages';
import {
  AI_VIDEO_CREDITS_PER_SCENE,
  canUseAiVideoAnimation,
  PlanTier,
  UserProfileDoc,
} from '../data/autopilotFirestore';
import { trackGenerateStory } from '../utils/metaPixel';
import { getOptionalAuthHeaders, recordAiUsageEvent } from '../data/aiUsageTracker';
import {
  finalizeSingleAiVideoPass,
  reserveSingleAiVideoPass,
} from '../data/videoPassesClient';
import {
  resolveOrCreateCharacterLock,
  shouldRegenerateSceneForConsistency,
} from '../utils/characterLock';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Video as VideoIcon,
  Wand2,
} from 'lucide-react';

export const CINEMA_TRAILER_PRESET_CHIP = {
  id: 'cinema-trailer',
  label: '🎬 Cinema Trailer Mode (Live Motion)',
  labelEs: '🎬 Modo Tráiler de Cine (Movimiento Real)',
  labelAr: '🎬 وضع إعلان السينما (حركة حقيقية)',
  prompt:
    'Trapped on a 1,500-ft concrete ocean tower during a Category 5 hurricane with one snapped cable between you and the Atlantic...',
  promptEs:
    'Atrapado en una torre de concreto de 450 metros en medio del océano durante un huracán categoría 5, con un solo cable roto entre tú y el Atlántico...',
  promptAr:
    'محاصر فوق برج خرساني بارتفاع 450 متراً وسط المحيط أثناء إعصار من الفئة الخامسة، مع كابل واحد مقطوع يفصلك عن الأطلسي...',
};

export const TRUE_ANIMAL_STORY_PRESET_CARD = {
  id: 'true-animal-story',
  title: 'True Animal Story',
  titleEs: 'Historia Real de Animales',
  titleAr: 'قصة حيوان حقيقية',
  subtitle: '3D Pixar • Voice + Captions',
  subtitleEs: '3D Pixar • Voz + Subtítulos',
  subtitleAr: '3D بيكسار • صوت + ترجمة',
  prompt:
    'The true story of Hachiko, the loyal Akita dog who walked to Shibuya train station every single afternoon for nine years waiting for his owner to come home.',
  promptEs:
    'La historia real de Hachiko, el fiel perro Akita que caminó a la estación de tren de Shibuya cada tarde durante nueve años esperando el regreso de su dueño.',
  promptAr:
    'القصة الحقيقية للكلب الوفي هاتشيكو الذي مشى إلى محطة شيبويا كل مساء طوال تسع سنوات بانتظار عودة صاحبه.',
};

export const SAMPLE_STORY_PROMPT_CHIPS: {
  id: string;
  label: string;
  labelEs: string;
  labelAr: string;
  prompt: string;
  promptEs: string;
  promptAr: string;
}[] = [
  {
    id: 'groceries',
    label: 'Stranger paid groceries',
    labelEs: 'Un extraño pagó sus compras',
    labelAr: 'غريب دفع ثمن مشترياتها',
    prompt: 'A stranger paid for her groceries, then she found the handwritten note inside the bag...',
    promptEs: 'Un extraño pagó sus compras del supermercado, y luego ella encontró una nota escrita a mano dentro de la bolsa...',
    promptAr: 'دفع غريب ثمن مشترياتها في المتجر، ثم وجدت رسالة بخط اليد داخل الكيس...',
  },
  {
    id: 'monitor',
    label: '3:12 AM baby monitor',
    labelEs: 'Monitor de bebé a las 3:12 AM',
    labelAr: 'جهاز مراقبة الطفل 3:12 فجراً',
    prompt: 'At 3:12 AM my baby monitor picked up a whisper from the hallway even though we live alone...',
    promptEs: 'A las 3:12 AM el monitor de mi bebé captó un susurro desde el pasillo aunque vivimos solos...',
    promptAr: 'في الساعة 3:12 فجراً التقط جهاز مراقبة الطفل همساً من الممر رغم أننا نعيش وحدنا...',
  },
  {
    id: 'lighthouse',
    label: '1893 lighthouse mystery',
    labelEs: 'Misterio del faro de 1893',
    labelAr: 'لغز منارة 1893',
    prompt: 'The forgotten 1893 lighthouse keeper who vanished without a trace while the lamp stayed lit...',
    promptEs: 'El olvidado farero de 1893 que desapareció sin dejar rastro mientras la lámpara seguía encendida...',
    promptAr: 'حارس المنارة المنسي عام 1893 الذي اختفى بلا أثر بينما بقي المصباح مضاءً...',
  },
];

type Step1StoryCategoryId = Exclude<GalleryCategory, 'saved'>;

const STEP1_STORY_CATEGORIES: { id: Step1StoryCategoryId; label: string; labelEs: string; labelAr: string }[] = [
  { id: 'all', label: 'Trending', labelEs: 'Tendencias', labelAr: 'الرائج' },
  { id: 'funny', label: 'Funny & Pranks', labelEs: 'Comedia y Bromas', labelAr: 'كوميديا ومقالب' },
  { id: 'photo_video', label: 'Photo Video', labelEs: 'Foto a Video', labelAr: 'فيديو من صورة' },
  { id: 'business', label: 'Business & Promos', labelEs: 'Negocios y Promos', labelAr: 'أعمال وإعلانات' },
  { id: 'storytime', label: 'Storytime', labelEs: 'Relatos', labelAr: 'قصص واقعية' },
  { id: 'pixar', label: '3D Pixar', labelEs: '3D Pixar', labelAr: '3D بيكسار' },
  { id: 'animals', label: 'Animal Heroes', labelEs: 'Héroes Animales', labelAr: 'أبطال الحيوانات' },
  { id: 'suspense', label: 'Suspense', labelEs: 'Suspenso', labelAr: 'تشويق' },
  { id: 'pets', label: 'Pets', labelEs: 'Mascotas', labelAr: 'حيوانات أليفة' },
  { id: 'cinema', label: 'Motivation & 8K', labelEs: 'Motivación y 8K', labelAr: 'تحفيز و8K' },
  { id: 'history', label: 'Dark History', labelEs: 'Historia Oscura', labelAr: 'تاريخ مظلم' },
  { id: 'anime', label: 'Anime', labelEs: 'Anime', labelAr: 'أنمي' },
  { id: 'mythology', label: 'Mythology', labelEs: 'Mitología', labelAr: 'أساطير' },
];

const GALLERY_STYLE_TO_PRESET: Record<
  GalleryStyleKey,
  { viralStyleId: string; visualStylePreset: string }
> = {
  pixar: { viralStyleId: '3d-pixar', visualStylePreset: '3D Pixar' },
  suspense: { viralStyleId: 'creepy-comic', visualStylePreset: 'Horror Thriller' },
  pet: { viralStyleId: 'viral-pets', visualStylePreset: 'Viral Pets' },
  cinema: { viralStyleId: 'realism', visualStylePreset: 'Hyper-Realistic 8K Cinema' },
  anime: { viralStyleId: 'anime', visualStylePreset: 'Dark Cyberpunk Anime' },
  dark_history: { viralStyleId: 'dark-fantasy', visualStylePreset: 'Dark Cinematic History' },
  storybook: { viralStyleId: 'ghibli', visualStylePreset: 'Storybook Nature' },
  mythology: { viralStyleId: 'mythology', visualStylePreset: 'Epic Mythology' },
  blocks: { viralStyleId: 'lego', visualStylePreset: 'Block World' },
  pixel: { viralStyleId: 'pixel-art', visualStylePreset: 'Retro Pixel Art' },
};

interface Step1PromptCardItem {
  id: string;
  title: string;
  titleEs?: string;
  titleAr?: string;
  hook: string;
  hookEs?: string;
  hookAr?: string;
  styleLabel: string;
  styleKey: GalleryStyleKey;
  img: string;
  idea: string;
  ideaEs?: string;
  ideaAr?: string;
  category: Step1StoryCategoryId;
}

const STEP1_EXTRA_TRENDING_CARDS: Step1PromptCardItem[] = [
  {
    id: 'featured-lampo-dog',
    title: 'Lampo: Train-Riding Stray Dog',
    titleEs: 'Lampo: El Perro Viajero en Tren',
    titleAr: 'لامبو: الكلب المسافر بالقطار',
    hook: FEATURED_SHOWCASE_ITEMS[2]?.hook || 'Every morning at 7:15 AM, Lampo boarded Italy’s express train alone—and never missed his stop home.',
    hookEs: 'Cada mañana a las 7:15 AM, Lampo subía solo al tren expreso de Italia y nunca perdía su parada de regreso.',
    hookAr: 'كل صباح الساعة 7:15 كان لامبو يركب قطار إيطاليا السريع وحده ولا يفوت محطة العودة أبداً.',
    styleLabel: 'True Story',
    styleKey: 'pixar',
    img: getVaultThumbnailForPreset('featured-lampo-dog'),
    idea: FEATURED_SHOWCASE_ITEMS[2]?.idea || 'Lampo: The Stray Dog Who Rode Italy’s Express Trains Alone for 8 Years (1953–1961)',
    ideaEs: 'La historia real de Lampo, el perro callejero que viajó solo en los trenes de Italia durante 8 años y siempre volvió a casa.',
    ideaAr: 'القصة الحقيقية لكلب لامبو الذي سافر وحيداً على قطارات إيطاليا السريعة لمدة 8 سنوات وعاد دائماً إلى بيته.',
    category: 'all',
  },
  {
    id: 'featured-janitor-glove',
    title: 'The Janitor',
    titleEs: 'El Conserje de los Guantes Perdidos',
    titleAr: 'العامل والقفازات الضائعة',
    hook: FEATURED_SHOWCASE_ITEMS[1]?.hook || 'He washed every lost mitten for 20 winters—until graduation night revealed why.',
    hookEs: 'Lavó cada guante perdido durante 20 inviernos, hasta que la noche de graduación reveló el motivo.',
    hookAr: 'غسل واحتفظ بكل قفاز مفقود طوال 20 شتاءً حتى كشفت ليلة التخرج السبب.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    img: getVaultThumbnailForPreset('featured-janitor-glove'),
    idea: FEATURED_SHOWCASE_ITEMS[1]?.idea || 'The Janitor Who Never Threw Away a Lost Glove',
    ideaEs: 'El conserje de la escuela que nunca tiró un guante perdido durante veinte inviernos.',
    ideaAr: 'العامل الذي لم يتخلّ أبداً عن قفاز ضائع طوال عشرين شتاءً.',
    category: 'all',
  },
  {
    id: 'child-safety-story',
    title: 'Child Safety Story',
    titleEs: 'Historia de Seguridad Infantil',
    titleAr: 'قصة سلامة الأطفال',
    hook: 'A calm parent safety lesson showing how a small living-room habit keeps toddlers safe at home.',
    hookEs: 'Una lección de seguridad para padres que muestra cómo un pequeño hábito protege a los niños en casa.',
    hookAr: 'درس هادئ للآباء يوضح كيف تحمي عادة بسيطة في المنزل الأطفال الصغار.',
    styleLabel: '3D Pixar',
    styleKey: 'pixar',
    img: getVaultThumbnailForPreset('child-safety-story'),
    idea: 'Child Safety Story: A heartwarming 3D Pixar parent awareness story about keeping hot items and everyday hazards safely out of a toddler’s reach at home.',
    ideaEs: 'Historia de Seguridad Infantil: Un relato cálido en 3D Pixar para padres sobre mantener objetos calientes y peligros cotidianos fuera del alcance de los niños pequeños en casa.',
    ideaAr: 'قصة سلامة الأطفال: قصة دافئة بأسلوب بيكسار ثلاثي الأبعاد حول إبعاد الأشياء الساخنة والمخاطر اليومية عن متناول الأطفال في المنزل.',
    category: 'all',
  },
];

interface ReviewQueueProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  onSelectSceneForPreview?: (sceneIndex: number) => void;
  userSettings?: UserSettings;
  userProfile?: UserProfileDoc | null;
  onDeductCredits?: (credits: number) => Promise<boolean>;
  onOpenUpgradeModal?: (tier: PlanTier) => void;
  guidedTopic?: string;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
  availableVideoPasses?: number;
  onRefreshPasses?: () => Promise<void>;
  onPassNotice?: (notice: { type: 'pending' | 'granted' | 'used' | 'info' | 'error'; message: string }) => void;
  /** Controls which wizard section renders ('full' keeps legacy layout). */
  section?: 'full' | 'story' | 'style' | 'scenes';
  /** Owner-only flag gating internal API cost estimates ($0.02/$0.25/etc.). */
  isOwner?: boolean;
  /** Server-verified owner unlimited credits entitlement (abeelhafi83@gmail.com only). */
  ownerUnlimited?: boolean;
  onStoryGenerated?: () => void;
  /** Optional 1-tap callback to apply Cinema Trailer / Impossible Survival preset. */
  onApplyCinemaTrailer?: (prompt: string) => void;
  /** Optional 1-tap callback to apply a silent slapstick viral pet skit template. */
  onApplyViralSkit?: (template: ViralSkitTemplate) => void;
  /** Optional 1-tap callback to apply the True Animal Story (3D Pixar, 10-12 scenes, Voice + Captions) format. */
  onApplyTrueAnimalStory?: (prompt: string) => void;
  /** Optional externally requested default story length (e.g. '60s' from Hero CTA). */
  preferredStoryLength?: '15s' | '30s' | '60s';
  /** Syncs manual Step 1 duration pill changes (15s/30s/60s) back to App.tsx. */
  onPreferredStoryLengthChange?: (length: '15s' | '30s' | '60s') => void;
  /** Monotonic version counter to re-apply preferredStoryLength when wizard launches. */
  storyLengthSyncVersion?: number;
  /** Syncs the live Step 1 textarea value up to App.tsx so Continue > validates accurately. */
  onStoryTopicChange?: (topic: string) => void;
  /** True when user tried advancing from Step 1 with an empty/whitespace idea. */
  emptyIdeaError?: boolean;
  /** Incremented on every blocked Continue > press to re-focus/scroll prompt box. */
  emptyIdeaErrorVersion?: number;
  /** Clears emptyIdeaError as soon as the user types or selects a story card. */
  onClearEmptyIdeaError?: () => void;
  /** Clears any stale compiled cover URL when the user picks a new story card or visual style. */
  onStyleOrStorySelected?: (artworkUrl?: string) => void;
}

const MOTION_OPTIONS: { value: CameraMotion; label: string; labelEs: string; icon: string }[] = [
  { value: 'slow-zoom-in', label: 'Slow Zoom In (1.0 → 1.16x)', labelEs: 'Acercamiento lento (1.0 → 1.16x)', icon: '🔍' },
  { value: 'slow-zoom-out', label: 'Slow Zoom Out (1.16 → 1.0x)', labelEs: 'Alejamiento lento (1.16 → 1.0x)', icon: '🔎' },
  { value: 'pan-left', label: 'Cinematic Pan Left', labelEs: 'Paneo cinematográfico izquierdo', icon: '⬅️' },
  { value: 'pan-right', label: 'Cinematic Pan Right', labelEs: 'Paneo cinematográfico derecho', icon: '➡️' },
  { value: 'handheld', label: 'Handheld Organic Shake', labelEs: 'Cámara en mano orgánica', icon: '📱' },
  { value: 'none', label: 'Static Lock (No Motion)', labelEs: 'Estático (sin movimiento)', icon: '🔒' },
];

const OVERLAY_OPTIONS: { value: OverlayType; label: string; labelEs: string; icon: string }[] = [
  { value: 'none', label: 'None (Clean)', labelEs: 'Ninguna (Limpio)', icon: '✨' },
  { value: 'dust', label: 'Dust Particles', labelEs: 'Partículas de polvo', icon: '🌌' },
  { value: 'film-grain', label: 'Film Grain', labelEs: 'Grano de cine', icon: '🎞️' },
  { value: 'rain', label: 'Rain / Fog', labelEs: 'Lluvia / Niebla', icon: '🌧️' },
  { value: 'light-leaks', label: 'Light Leaks', labelEs: 'Destellos de luz', icon: '☀️' },
];

const TRANSITION_OPTIONS: { value: TransitionType; label: string; labelEs: string }[] = [
  { value: 'cut', label: 'Hard Cut', labelEs: 'Corte directo' },
  { value: 'crossfade', label: 'Crossfade Dissolve', labelEs: 'Fundido cruzado' },
  { value: 'whip-pan', label: 'Whip-Pan Blur', labelEs: 'Barrido rápido' },
];

// Visual Style Presets imported from ../data/visualStylePresets (defaults to polished 3D Animated Feature)

export function calculateEstimatedVideoCost(scenes: RenderScene[]): {
  totalCost: number;
  aiVideoCount: number;
  imageCount: number;
  breakdown: string;
} {
  const aiVideoCount = scenes.filter((s) => s.mediaType === 'video').length;
  const imageCount = scenes.filter((s) => s.mediaType === 'image').length;
  const ttsBase = 0.02;
  const imageCost = imageCount * 0.02;
  const videoCost = aiVideoCount * 0.25;
  const totalCost = parseFloat((ttsBase + imageCost + videoCost).toFixed(2));
  return {
    totalCost,
    aiVideoCount,
    imageCount,
    breakdown: `Voiceover TTS: $0.02 + ${imageCount}x Image ($${imageCost.toFixed(2)}) + ${aiVideoCount}x AI Video ($${videoCost.toFixed(2)})`,
  };
}

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  job,
  onChange,
  onSelectSceneForPreview,
  userSettings,
  userProfile,
  onDeductCredits,
  onOpenUpgradeModal,
  guidedTopic,
  onShowToast,
  availableVideoPasses = 0,
  onRefreshPasses,
  onPassNotice,
  section = 'full',
  isOwner = false,
  ownerUnlimited = false,
  onStoryGenerated,
  onApplyCinemaTrailer,
  onApplyViralSkit,
  onApplyTrueAnimalStory,
  preferredStoryLength = '60s',
  onPreferredStoryLengthChange,
  storyLengthSyncVersion = 0,
  onStoryTopicChange,
  emptyIdeaError = false,
  emptyIdeaErrorVersion = 0,
  onClearEmptyIdeaError,
  onStyleOrStorySelected,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isAr = lang === 'ar';
  const wc = React.useMemo(() => getWizardCopy(lang), [lang]);
  const aiVideoUnlocked =
    ownerUnlimited || canUseAiVideoAnimation(userProfile?.planTier) || availableVideoPasses > 0;
  const creditsRemaining = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : 0;
  const { scenes } = job;
  const costInfo = calculateEstimatedVideoCost(scenes);
  const [preferVideoPass, setPreferVideoPass] = useState(false);
  const [trueAiMode, setTrueAiMode] = useState(false);
  const styleCarouselRef = useRef<HTMLDivElement | null>(null);

  const scrollStyleCarousel = (direction: 'prev' | 'next') => {
    const el = styleCarouselRef.current;
    if (!el) return;
    el.scrollBy({ left: direction === 'next' ? 240 : -240, behavior: 'smooth' });
  };

  const shouldUsePassForCost = (creditCost: number) =>
    !ownerUnlimited &&
    availableVideoPasses > 0 &&
    (preferVideoPass || creditsRemaining < creditCost);

  // AI Story Generator & Visual Style Lock state
  const [storyTopic, setStoryTopic] = useState('');
  const [storyLength, setStoryLength] = useState<'15s' | '30s' | '60s'>(preferredStoryLength);
  const [localEmptyIdeaError, setLocalEmptyIdeaError] = useState(false);
  const storyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [step1Category, setStep1Category] = useState<Step1StoryCategoryId>('all');
  const activeVisualStyle =
    job.viralStyleId ||
    job.visualStylePreset ||
    userSettings?.defaultVisualStylePreset ||
    DEFAULT_VISUAL_STYLE_PRESET;
  const activeStyleSuffix = getVisualStyleSuffix(activeVisualStyle);
  const [isGeneratingStory, setIsGeneratingStory] = useState(false);
  const showEmptyIdeaWarning = Boolean(emptyIdeaError || localEmptyIdeaError);

  useEffect(() => {
    setStoryLength(preferredStoryLength);
  }, [preferredStoryLength, storyLengthSyncVersion]);

  useEffect(() => {
    if (!emptyIdeaError || emptyIdeaErrorVersion <= 0) return;
    setLocalEmptyIdeaError(true);
    const el = storyTextareaRef.current;
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => el.focus({ preventScroll: true }), 120);
    }
  }, [emptyIdeaError, emptyIdeaErrorVersion]);

  const step1CategoryCards: Step1PromptCardItem[] = React.useMemo(() => {
    const galleryMatches: Step1PromptCardItem[] = VISUAL_GALLERY_CARDS.filter((card) =>
      card.categories.includes(step1Category)
    ).map((card) => {
      const localVaultThumb = getVaultThumbnailForPreset(card.id, card.title, undefined, card.styleKey);
      const isRemoteR2 = typeof card.img === 'string' && /^https?:\/\//i.test(card.img);
      const loc = localizeGalleryCard(card, lang);
      return {
        id: card.id,
        title: card.title,
        hook: card.hook,
        titleEs: lang === 'es' ? loc.title : undefined,
        hookEs: lang === 'es' ? loc.hook : undefined,
        titleAr: lang === 'ar' ? loc.title : undefined,
        hookAr: lang === 'ar' ? loc.hook : undefined,
        styleLabel: localizeStylePresetLabel(card.styleLabel, lang),
        styleKey: card.styleKey,
        img:
          card.id === 'featured-janitor-glove'
            ? localVaultThumb
            : isRemoteR2
            ? localVaultThumb
            : card.img || localVaultThumb,
        idea: card.idea,
        category: step1Category,
      };
    });
    if (step1Category === 'all') {
      const seenIds = new Set(galleryMatches.map((c) => c.id));
      const extras = STEP1_EXTRA_TRENDING_CARDS.filter((c) => !seenIds.has(c.id));
      return [...galleryMatches, ...extras];
    }
    return galleryMatches;
  }, [step1Category, lang]);

  const handleSelectStep1PromptCard = (card: Step1PromptCardItem) => {
    const nextPrompt = isAr && card.ideaAr ? card.ideaAr : isEs && card.ideaEs ? card.ideaEs : card.idea;
    const nextTitle = isAr && card.titleAr ? card.titleAr : isEs && card.titleEs ? card.titleEs : card.title;
    const mappedStyle = GALLERY_STYLE_TO_PRESET[card.styleKey] || GALLERY_STYLE_TO_PRESET.pixar;
    const isJanitorCard =
      card.id === 'featured-janitor-glove' || /janitor|glove|mitten/i.test(`${card.id} ${card.title}`);
    const resolvedCardCover = isJanitorCard
      ? getVaultThumbnailForPreset('featured-janitor-glove', nextTitle)
      : (card.img && !/^https?:\/\//i.test(card.img) ? card.img : '') ||
        getVaultThumbnailForPreset(card.id, nextTitle, undefined, mappedStyle.viralStyleId);
    setStoryTopic(nextPrompt);
    onStoryTopicChange?.(nextPrompt);
    setLocalEmptyIdeaError(false);
    onClearEmptyIdeaError?.();
    onStyleOrStorySelected?.(resolvedCardCover);
    const updatedJob = syncJobVisualArtwork(
      {
        ...job,
        title: nextTitle,
        skitMode: false,
        storyFormat: card.styleKey === 'pixar' && card.category === 'animals' ? 'true-animal-story' : 'default',
        viralStyleId: mappedStyle.viralStyleId,
        visualStylePreset: mappedStyle.visualStylePreset,
        audio: { ...job.audio, voiceoverEnabled: true },
        captions: {
          ...job.captions,
          enabled: true,
          captionsEnabled: true,
        },
      },
      resolvedCardCover
    );
    onChange(updatedJob);
  };

  useEffect(() => {
    if (guidedTopic === undefined) return;
    // Never trim controlled input text here — trimming strips trailing spaces on every keystroke!
    if (guidedTopic.trim()) {
      setStoryTopic((prev) => (prev === guidedTopic ? prev : guidedTopic));
      setLocalEmptyIdeaError(false);
    } else if (!storyTopic.trim()) {
      setStoryTopic('');
    }
  }, [guidedTopic]);

  const handleVisualStyleChange = (presetId: string, label?: string) => {
    const matchedCard = VIRAL_ART_STYLE_CARDS.find((c) => c.id === presetId);
    const baseScenes = trueAiMode
      ? job.scenes
      : job.scenes.map((scene) => ({
          ...scene,
          mediaType: 'image' as const,
          isTrueAiVideo: false,
        }));
    const updatedScenes = matchedCard?.imageUrl
      ? baseScenes.map((scene) => ({
          ...scene,
          mediaUrl: matchedCard.imageUrl,
          mediaType: trueAiMode ? scene.mediaType : ('image' as const),
          isTrueAiVideo: trueAiMode ? scene.isTrueAiVideo : false,
        }))
      : baseScenes;
    onStyleOrStorySelected?.(matchedCard?.imageUrl);
    onChange({
      ...job,
      viralStyleId: presetId,
      visualStylePreset: label || presetId,
      scenes: updatedScenes,
    });
  };

  const handleToggleTrueAiMode = (nextEnabled: boolean) => {
    setTrueAiMode(nextEnabled);
    onChange({
      ...job,
      scenes: job.scenes.map((scene) => ({
        ...scene,
        mediaType: nextEnabled ? scene.mediaType : ('image' as const),
        isTrueAiVideo: nextEnabled,
      })),
    });
  };

  // Per-scene image / video generation state
  const [generatingImgIdx, setGeneratingImgIdx] = useState<number | null>(null);
  const [generatingVidIdx, setGeneratingVidIdx] = useState<number | null>(null);
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);
  const [isAnimatingAll, setIsAnimatingAll] = useState(false);
  const [sceneErrors, setSceneErrors] = useState<Record<number, string>>({});

  const updateScene = (index: number, updates: Partial<RenderScene>) => {
    const updatedScenes = [...scenes];
    updatedScenes[index] = { ...updatedScenes[index], ...updates };
    onChange({ ...job, scenes: updatedScenes });
  };

  const addScene = () => {
    const newId = `sc-${Date.now().toString(36)}`;
    const newScene: RenderScene = {
      id: newId,
      durationSec: 4.0,
      transition: 'crossfade',
      mediaType: 'image',
      mediaUrl: '',
      cameraMotion: 'slow-zoom-in',
      overlay: 'dust',
      promptNotes: 'Story scene subject and action',
    };
    onChange({ ...job, scenes: [...scenes, newScene] });
  };

  const duplicateScene = (index: number) => {
    const target = scenes[index];
    const clone: RenderScene = {
      ...target,
      id: `sc-${Date.now().toString(36)}`,
    };
    const next = [...scenes];
    next.splice(index + 1, 0, clone);
    onChange({ ...job, scenes: next });
  };

  const removeScene = (index: number) => {
    if (scenes.length <= 1) return;
    const next = scenes.filter((_, i) => i !== index);
    onChange({ ...job, scenes: next });
  };

  const moveScene = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    const next = [...scenes];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    onChange({ ...job, scenes: next });
  };

  // Generate complete AI Story (script, scene prompts, motions, timed captions) via server-side Gemini
  const handleGenerateStory = async (e: React.FormEvent) => {
    e.preventDefault();

    // In Skit Mode, keep all selected template scenes (Setup + Slapstick Payoff) intact instead of overwriting with a 30s narrated story
    if (job.skitMode) {
      const skitCount = Math.max(1, scenes.length);
      const skitSeconds = Math.max(
        1,
        Math.round(scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 5), 0))
      );
      const trimmedTopic = storyTopic.trim();
      if (trimmedTopic && scenes.length > 0 && scenes[0].promptNotes !== trimmedTopic) {
        const nextScenes = scenes.map((s, idx) =>
          idx === 0 ? { ...s, promptNotes: trimmedTopic } : s
        );
        onChange({ ...job, scenes: nextScenes });
      }
      onShowToast?.(
        `Ready! ${skitCount}-scene silent skit (${skitSeconds}s total) — continue to generate all ${skitCount} scenes.`,
        'success'
      );
      onStoryGenerated?.();
      return;
    }

    const trimmedTopic = storyTopic.trim();
    if (trimmedTopic.length < 3) {
      setLocalEmptyIdeaError(true);
      onShowToast?.(wc.emptyIdeaError, 'info');
      const el = storyTextareaRef.current;
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus({ preventScroll: true });
      }
      return;
    }

    const topic = trimmedTopic;
    const isTrueAnimalStory = job.storyFormat === 'true-animal-story';
    const effectiveLength = storyLength;
    const effectiveVisualStyle = isTrueAnimalStory ? '3D Pixar' : activeVisualStyle;
    setIsGeneratingStory(true);
    setSceneErrors({});

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/story', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          topic,
          length: effectiveLength,
          visualStyle: effectiveVisualStyle,
          storyFormat: isTrueAnimalStory ? 'true-animal-story' : 'default',
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.job) {
        throw new Error(data.error || `Story generation failed (HTTP ${res.status})`);
      }

      void recordAiUsageEvent(data.aiUsage, data.job.jobId);

      const durSec = effectiveLength === '15s' ? 15 : effectiveLength === '60s' ? 60 : 30;
      trackGenerateStory({
        duration_seconds: durSec,
        style_preset: data.job.visualStylePreset || effectiveVisualStyle,
      });

      const rawGeneratedJob = isTrueAnimalStory
        ? {
            ...data.job,
            storyFormat: 'true-animal-story' as const,
            skitMode: false,
            viralStyleId: '3d-pixar',
            visualStylePreset: '3D Pixar',
            audio: {
              ...data.job.audio,
              voiceoverEnabled: true,
              voiceName: 'Zephyr',
            },
            captions: {
              ...data.job.captions,
              enabled: true,
              captionsEnabled: true,
              style: 'purple-pill-karaoke' as const,
              highlightColor: '#9333EA',
            },
          }
        : {
            ...data.job,
            storyFormat: 'default' as const,
            visualStylePreset: data.job.visualStylePreset || effectiveVisualStyle,
          };
      const matchedArtwork = getVaultThumbnailForPreset(
        undefined,
        rawGeneratedJob.title || topic,
        isTrueAnimalStory ? 'animal-hero' : undefined,
        rawGeneratedJob.viralStyleId
      );
      const hasExistingMedia = rawGeneratedJob.scenes.some(
        (s: RenderScene) => typeof s.mediaUrl === 'string' && s.mediaUrl.trim().length > 0
      );
      const syncedJob = syncJobDurationAndScenes(
        hasExistingMedia ? rawGeneratedJob : syncJobVisualArtwork(rawGeneratedJob, matchedArtwork),
        effectiveLength
      );
      onStyleOrStorySelected?.(hasExistingMedia ? undefined : matchedArtwork);
      onChange(syncedJob);
      onShowToast?.(
        isTrueAnimalStory
          ? `Created "${syncedJob.title}" (${syncedJob.scenes.length} 3D Pixar scenes, ${effectiveLength} ready)!`
          : `Generated ${effectiveLength} AI story "${syncedJob.title}" (${syncedJob.scenes.length} scenes, ${syncedJob.captions.words.length} synced words)!`,
        'success'
      );
      onStoryGenerated?.();
    } catch (err: any) {
      onShowToast?.(`Story generation failed: ${err.message}`, 'error');
    } finally {
      setIsGeneratingStory(false);
    }
  };

  // Resolve or freeze Character Lock for this Story Studio job (never rewrites existing anchor)
  const ensureStoryCharacterLock = (targetJob: RenderJob = job) => {
    const lock = resolveOrCreateCharacterLock(targetJob.characterLock, {
      jobId: targetJob.jobId,
      title: targetJob.title,
      scene1Prompt: targetJob.scenes[0]?.promptNotes,
      isAnimal: targetJob.storyFormat === 'true-animal-story',
      referenceImageUrl:
        targetJob.characterLock?.referenceImageUrl ||
        targetJob.scenes[0]?.mediaUrl ||
        undefined,
    });
    return lock;
  };

  // Generate Image for a single scene via server-side Gemini Image Generation
  const handleGenerateImageForScene = async (index: number) => {
    const targetScene = scenes[index];
    const lock = ensureStoryCharacterLock(job);
    const refUrl =
      index > 0 ? lock.referenceImageUrl || scenes[0]?.mediaUrl || undefined : undefined;
    setGeneratingImgIdx(index);
    setSceneErrors((prev) => {
      const copy = { ...prev };
      delete copy[index];
      return copy;
    });

    const prompt = targetScene.promptNotes?.trim() || `${job.title} scene ${index + 1}`;

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt,
          sceneIndex: index,
          projectId: job.jobId,
          visualStylePreset: activeVisualStyle,
          apiKey: userSettings?.imageGenApiKey || '',
          provider: userSettings?.imageGenProvider || 'gemini',
          referenceImageDataUrl: refUrl,
          characterAnchor: lock.anchor,
          seed: lock.seed,
          enforceAgeWardrobeGuard: true,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.imageUrl) {
        throw new Error(data.error || `Image generation failed (HTTP ${res.status})`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, job.jobId);
      }

      const nextLock =
        index === 0 || !lock.referenceImageUrl
          ? { ...lock, referenceImageUrl: data.imageUrl }
          : lock;
      const nextScenes = scenes.map((s, i) =>
        i === index
          ? { ...s, mediaType: 'image' as const, mediaUrl: data.imageUrl, characterSeed: lock.seed }
          : s
      );
      onChange({ ...job, characterLock: nextLock, scenes: nextScenes });
      onShowToast?.(
        index === 0
          ? `Generated Scene 1 & locked character reference!`
          : `Generated 9:16 AI image for Scene ${index + 1} (locked to Scene 1)!`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Image generation failed';
      setSceneErrors((prev) => ({ ...prev, [index]: msg }));
      onShowToast?.(`Scene ${index + 1} failed: ${msg}`, 'error');
    } finally {
      setGeneratingImgIdx(null);
    }
  };

  // Generate 5s 9:16 AI Video Clip via server-side Gemini Omni Flash (25 credits/scene or 1 Pass = 0 cr)
  const handleGenerateVideoForScene = async (index: number) => {
    if (!aiVideoUnlocked) {
      onShowToast?.(
        `Sign in with a VIP Plan (${AI_VIDEO_CREDITS_PER_SCENE} credits/scene) or Build a 40s True AI Video ($9.99) to animate scenes.`,
        'info'
      );
      onOpenUpgradeModal?.('creator_daily');
      return;
    }

    const usePass = shouldUsePassForCost(AI_VIDEO_CREDITS_PER_SCENE);
    const clipDuration = Math.max(5, Math.min(10, Math.round(scenes[index].durationSec || 8)));
    const totalSceneDur = scenes.reduce((sum, s) => sum + (s.durationSec || 6), 0);
    if (usePass && (clipDuration > 40 || totalSceneDur > 40.5)) {
      onShowToast?.(
        `Your video is ${Math.round(totalSceneDur)}s. Single Pass covers a 40s True AI Video max ($9.99) — shorten scenes or use credits.`,
        'error'
      );
      return;
    }

    if (!ownerUnlimited && !usePass && userProfile && creditsRemaining < AI_VIDEO_CREDITS_PER_SCENE) {
      onShowToast?.(
        `Not enough credits (${creditsRemaining} left, need ${AI_VIDEO_CREDITS_PER_SCENE} credits per AI video scene). Upgrade or Build a 40s True AI Video ($9.99).`,
        'error'
      );
      onOpenUpgradeModal?.('agency_pro');
      return;
    }

    const targetScene = scenes[index];
    const lock = ensureStoryCharacterLock(job);
    const scene1Ref = lock.referenceImageUrl || scenes[0]?.mediaUrl || '';
    const ownStill =
      targetScene.mediaType === 'image' &&
      (targetScene.mediaUrl?.startsWith('data:image/') ||
        targetScene.mediaUrl?.startsWith('/api/renders/'))
        ? targetScene.mediaUrl
        : undefined;
    const refList = [
      ...(index > 0 && scene1Ref ? [scene1Ref] : []),
      ...(ownStill ? [ownStill] : []),
    ].filter((v, i, arr) => v && arr.indexOf(v) === i);

    setGeneratingVidIdx(index);
    setSceneErrors((prev) => {
      const copy = { ...prev };
      delete copy[index];
      return copy;
    });

    const prompt = targetScene.promptNotes?.trim() || `${job.title} scene ${index + 1}`;
    onShowToast?.(
      usePass
        ? `Generating 5s 9:16 AI video clip for Scene ${index + 1} using 1 Pass (0 credits • 40s max)...`
        : `Generating 5s 9:16 AI video clip for Scene ${index + 1} (${AI_VIDEO_CREDITS_PER_SCENE} credits • 30–60s)...`,
      'info'
    );

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/video', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          prompt,
          projectId: job.jobId,
          visualStylePreset: activeVisualStyle,
          useVideoPass: usePass,
          finalizePass: usePass,
          totalDurationSec: clipDuration,
          imageDataUrl: ownStill,
          imageDataUrls: refList.length > 0 ? refList : undefined,
          durationSec: clipDuration,
          sceneId: targetScene.id || `s${index + 1}`,
          sfxPrompt: targetScene.sfxPrompt,
          characterAnchor: lock.anchor,
          seed: lock.seed,
          enforceAgeWardrobeGuard: true,
          sceneIndex: index,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.videoUrl) {
        if (data?.passRestored) {
          onShowToast?.(
            `Generation failed before any clip succeeded — your pass was restored. (${data.error || `HTTP ${res.status}`})`,
            'error'
          );
          await onRefreshPasses?.();
          throw new Error(data.error || `Video generation failed (HTTP ${res.status})`);
        }
        throw new Error(data.error || `Video generation failed (HTTP ${res.status})`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, job.jobId);
      }

      const nextLock =
        index === 0 || !lock.referenceImageUrl
          ? { ...lock, referenceImageUrl: data.videoUrl }
          : lock;
      const nextScenes = scenes.map((s, i) =>
        i === index
          ? {
              ...s,
              mediaType: 'video' as const,
              mediaUrl: data.videoUrl,
              durationSec: data.durationSec || 5.0,
              characterSeed: lock.seed,
            }
          : s
      );
      onChange({ ...job, characterLock: nextLock, scenes: nextScenes });
      if (data.passUsed) {
        await onRefreshPasses?.();
        const usedMsg = `Pass used for Scene ${index + 1} — 0 credits charged!`;
        onPassNotice?.({ type: 'used', message: usedMsg });
        onShowToast?.(usedMsg, 'success');
      } else {
        await onDeductCredits?.(AI_VIDEO_CREDITS_PER_SCENE);
        onShowToast?.(
          ownerUnlimited
            ? `Generated 5s 9:16 AI video clip for Scene ${index + 1} (∞ Owner Unlimited)!`
            : `Generated 5s 9:16 AI video clip for Scene ${index + 1} (-${AI_VIDEO_CREDITS_PER_SCENE} credits)!`,
          'success'
        );
      }
    } catch (err: any) {
      const msg = err?.message || 'AI video generation failed';
      setSceneErrors((prev) => ({ ...prev, [index]: msg }));
      onShowToast?.(`Scene ${index + 1} video failed: ${msg}`, 'error');
    } finally {
      setGeneratingVidIdx(null);
    }
  };

  // Generate All Images sequentially: Scene 1 first -> lock reference -> Scenes 2..N -> consistency check (max 1 retry)
  const handleGenerateAllImages = async () => {
    setIsGeneratingAll(true);
    setSceneErrors({});
    const lock = ensureStoryCharacterLock(job);
    let scene1RefUrl = '';
    onShowToast?.(
      `Generating Scene 1 first to lock character, then remaining ${Math.max(0, scenes.length - 1)} scenes...`,
      'info'
    );

    const updated = scenes.map((s) => ({ ...s, characterSeed: lock.seed }));
    let successCount = 0;

    for (let i = 0; i < updated.length; i++) {
      setGeneratingImgIdx(i);
      const prompt = updated[i].promptNotes?.trim() || `${job.title} scene ${i + 1}`;

      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/generate/image', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt,
            sceneIndex: i,
            projectId: job.jobId,
            visualStylePreset: activeVisualStyle,
            apiKey: userSettings?.imageGenApiKey || '',
            provider: userSettings?.imageGenProvider || 'gemini',
            referenceImageDataUrl: i > 0 && scene1RefUrl ? scene1RefUrl : undefined,
            characterAnchor: lock.anchor,
            seed: lock.seed,
            enforceAgeWardrobeGuard: true,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.imageUrl) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (data.aiUsage) {
          void recordAiUsageEvent(data.aiUsage, job.jobId);
        }

        if (i === 0 || !scene1RefUrl) {
          scene1RefUrl = data.imageUrl;
          lock.referenceImageUrl = data.imageUrl;
        }

        updated[i] = {
          ...updated[i],
          mediaType: 'image',
          mediaUrl: data.imageUrl,
          characterSeed: lock.seed,
        };
        successCount++;
        // Update live as each scene completes so the user sees images appear immediately
        onChange({ ...job, characterLock: { ...lock }, scenes: [...updated] });
      } catch (err: any) {
        const msg = err?.message || 'Generation failed';
        setSceneErrors((prev) => ({ ...prev, [i]: msg }));
        onShowToast?.(`Scene ${i + 1} error: ${msg}`, 'error');
      }
    }

    // Pre-export consistency check across Scenes 2..N against Scene 1 (max 1 regen per odd scene)
    let fixedCount = 0;
    if (scene1RefUrl && updated.length > 1) {
      for (let i = 1; i < updated.length; i++) {
        const candidateUrl = updated[i].mediaUrl || '';
        if (!candidateUrl || updated[i].mediaType !== 'image') continue;
        try {
          const headers = await getOptionalAuthHeaders();
          const checkRes = await fetch('/api/check-character-consistency', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              referenceImageUrl: scene1RefUrl,
              candidateImageUrl: candidateUrl,
              characterAnchor: lock.anchor,
              sceneIndex: i,
              projectId: job.jobId,
            }),
          });
          if (!checkRes.ok) continue;
          const checkData = await checkRes.json().catch(() => null);
          if (!checkData?.success) continue;
          if (checkData.aiUsage) {
            void recordAiUsageEvent(checkData.aiUsage, job.jobId);
          }

          const prevAttempts = updated[i].characterConsistency?.regenAttempts || 0;
          if (shouldRegenerateSceneForConsistency(checkData, prevAttempts)) {
            setGeneratingImgIdx(i);
            const driftNote = [checkData.reason, ...(checkData.driftFlags || [])]
              .filter(Boolean)
              .join('; ');
            const regenRes = await fetch('/api/generate/image', {
              method: 'POST',
              headers,
              body: JSON.stringify({
                prompt: updated[i].promptNotes?.trim() || `${job.title} scene ${i + 1}`,
                sceneIndex: i,
                projectId: job.jobId,
                visualStylePreset: activeVisualStyle,
                apiKey: userSettings?.imageGenApiKey || '',
                provider: userSettings?.imageGenProvider || 'gemini',
                referenceImageDataUrl: scene1RefUrl,
                characterAnchor: lock.anchor,
                seed: lock.seed,
                enforceAgeWardrobeGuard: true,
                correctionHint: driftNote,
              }),
            });
            const regenData = await regenRes.json().catch(() => ({}));
            if (regenRes.ok && regenData.success && regenData.imageUrl) {
              if (regenData.aiUsage) {
                void recordAiUsageEvent(regenData.aiUsage, job.jobId);
              }
              updated[i] = {
                ...updated[i],
                mediaType: 'image',
                mediaUrl: regenData.imageUrl,
                characterSeed: lock.seed,
                characterConsistency: {
                  checked: true,
                  consistent: false,
                  score: checkData.score,
                  reason: checkData.reason,
                  driftFlags: checkData.driftFlags,
                  regenerated: true,
                  regenAttempts: 1,
                },
              };
              fixedCount++;
              onChange({ ...job, characterLock: { ...lock }, scenes: [...updated] });
              continue;
            }
          }

          updated[i] = {
            ...updated[i],
            characterConsistency: {
              checked: true,
              consistent: Boolean(checkData.consistent),
              score: checkData.score,
              reason: checkData.reason,
              driftFlags: checkData.driftFlags,
              regenerated: false,
              regenAttempts: prevAttempts,
            },
          };
          onChange({ ...job, characterLock: { ...lock }, scenes: [...updated] });
        } catch {
          // Keep original scene if consistency check fails transiently
        }
      }
    }

    setIsGeneratingAll(false);
    setGeneratingImgIdx(null);
    if (successCount > 0) {
      onShowToast?.(
        fixedCount > 0
          ? `Generated ${successCount}/${updated.length} scenes (Character Lock fixed ${fixedCount} odd scene${fixedCount === 1 ? '' : 's'})!`
          : `Generated ${successCount} of ${updated.length} Character-Locked 9:16 AI images!`,
        successCount === updated.length ? 'success' : 'info'
      );
    }
  };

  // Animate All Scenes into real moving AI 9:16 video clips (25 credits/scene or 1 Pass = 0 cr up to 40s)
  const handleAnimateAllScenes = async () => {
    if (!aiVideoUnlocked) {
      onShowToast?.(
        `Sign in with a VIP Plan (${AI_VIDEO_CREDITS_PER_SCENE} cr/scene) or Build a 40s True AI Video ($9.99) to animate all scenes.`,
        'info'
      );
      onOpenUpgradeModal?.('creator_daily');
      return;
    }

    const totalCreditsNeeded = scenes.length * AI_VIDEO_CREDITS_PER_SCENE;
    const usePass = shouldUsePassForCost(totalCreditsNeeded);
    const estTotalDur = scenes.reduce((sum, s) => sum + (s.durationSec || 6), 0);

    if (usePass && estTotalDur > 40.5) {
      onShowToast?.(
        `Your video is ${Math.round(estTotalDur)}s. Single Pass covers a 40s True AI Video max ($9.99) — shorten scenes or use credits.`,
        'error'
      );
      return;
    }

    if (!ownerUnlimited && !usePass && userProfile && creditsRemaining < totalCreditsNeeded) {
      onShowToast?.(
        `Animating all ${scenes.length} scenes needs ${totalCreditsNeeded} credits (${creditsRemaining} left). Animate Scene 1 only, upgrade, or Build a 40s True AI Video ($9.99).`,
        'error'
      );
      onOpenUpgradeModal?.('agency_pro');
      return;
    }

    let reservedPassId: string | undefined;
    if (usePass) {
      try {
        const reserved = await reserveSingleAiVideoPass({
          projectId: job.jobId,
          durationSec: Math.min(40, Math.max(1, estTotalDur)),
        });
        reservedPassId = reserved.pass.passId;
      } catch (err: any) {
        onShowToast?.(err?.message || 'Could not reserve your 40s True AI Video Pass.', 'error');
        return;
      }
    }

    const lock = ensureStoryCharacterLock(job);
    let scene1RefUrl = lock.referenceImageUrl || scenes[0]?.mediaUrl || '';

    setIsAnimatingAll(true);
    setSceneErrors({});
    onShowToast?.(
      usePass
        ? `Animating all ${scenes.length} scenes using 1 Pass (Character Lock ON • ~1–2 min)...`
        : `Animating all ${scenes.length} scenes into real AI 9:16 motion video clips (${totalCreditsNeeded} credits • Character Lock ON)...`,
      'info'
    );

    const updated = scenes.map((s) => ({ ...s, characterSeed: lock.seed }));
    let successCount = 0;

    for (let i = 0; i < updated.length; i++) {
      setGeneratingVidIdx(i);
      const targetScene = updated[i];
      const prompt = targetScene.promptNotes?.trim() || `${job.title} scene ${i + 1}`;
      const ownStill =
        targetScene.mediaType === 'image' &&
        (targetScene.mediaUrl?.startsWith('data:image/') ||
          targetScene.mediaUrl?.startsWith('/api/renders/'))
          ? targetScene.mediaUrl
          : undefined;
      const refList = [
        ...(i > 0 && scene1RefUrl ? [scene1RefUrl] : []),
        ...(ownStill ? [ownStill] : []),
      ].filter((v, idx, arr) => v && arr.indexOf(v) === idx);

      try {
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/generate/video', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            prompt,
            projectId: job.jobId,
            visualStylePreset: activeVisualStyle,
            useVideoPass: Boolean(reservedPassId),
            passId: reservedPassId,
            finalizePass: false,
            totalDurationSec: Math.min(60, Math.max(1, estTotalDur)),
            imageDataUrl: ownStill,
            imageDataUrls: refList.length > 0 ? refList : undefined,
            durationSec: Math.max(6, Math.min(10, Math.round(targetScene.durationSec || 8))),
            sceneId: targetScene.id || `s${i + 1}`,
            sfxPrompt: targetScene.sfxPrompt,
            characterAnchor: lock.anchor,
            seed: lock.seed,
            enforceAgeWardrobeGuard: true,
            sceneIndex: i,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.videoUrl) {
          throw new Error(data.error || `HTTP ${res.status}`);
        }

        if (data.aiUsage) {
          void recordAiUsageEvent(data.aiUsage, job.jobId);
        }

        if (i === 0 || !scene1RefUrl) {
          scene1RefUrl = data.videoUrl;
          lock.referenceImageUrl = data.videoUrl;
        }

        updated[i] = {
          ...updated[i],
          mediaType: 'video',
          mediaUrl: data.videoUrl,
          durationSec: data.durationSec || updated[i].durationSec,
          characterSeed: lock.seed,
        };
        successCount++;
        onChange({ ...job, characterLock: { ...lock }, scenes: [...updated] });
      } catch (err: any) {
        const msg = err?.message || 'AI video animation failed';
        setSceneErrors((prev) => ({ ...prev, [i]: msg }));
        onShowToast?.(`Scene ${i + 1} animation error: ${msg}`, 'error');
      }
    }

    setIsAnimatingAll(false);
    setGeneratingVidIdx(null);

    if (reservedPassId) {
      try {
        const finalized = await finalizeSingleAiVideoPass({
          passId: reservedPassId,
          projectId: job.jobId,
        });
        await onRefreshPasses?.();
        if (finalized.action === 'consumed' || finalized.action === 'already_consumed') {
          const usedMsg = `Pass used — animated ${successCount} of ${updated.length} scenes with 0 credits charged!`;
          onPassNotice?.({ type: 'used', message: usedMsg });
          onShowToast?.(usedMsg, 'success');
        } else {
          const restoredMsg =
            'Generation failed before any true-animation clip succeeded — your pass was restored.';
          onPassNotice?.({ type: 'info', message: restoredMsg });
          onShowToast?.(restoredMsg, 'info');
        }
      } catch {
        await onRefreshPasses?.();
      }
      return;
    }

    if (successCount > 0) {
      const creditsSpent = successCount * AI_VIDEO_CREDITS_PER_SCENE;
      await onDeductCredits?.(creditsSpent);
      onShowToast?.(
        `Animated ${successCount} of ${updated.length} scenes into real AI video clips (-${creditsSpent} credits)!`,
        successCount === updated.length ? 'success' : 'info'
      );
    }
  };

  const totalDuration = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  const showStory = section === 'full' || section === 'story';
  const showStyle = section === 'full' || section === 'style';
  const showScenes = section === 'full' || section === 'scenes';

  return (
    <div className="flex flex-col gap-4">
      {/* Step 1: Story Idea & Script Generator */}
      {showStory && (
        <form
          onSubmit={handleGenerateStory}
          className="p-4 sm:p-5 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-md space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="space-y-0.5">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {wc.step1Title}
              </h2>
              <p className="text-xs text-slate-400">
                {wc.step1Subtitle}
              </p>
            </div>

            {/* Video Length Selector (shows actual skit scene count & duration when Skit Mode is active) */}
            {job.skitMode ? (
              <div
                data-testid="skit-duration-pill"
                className="flex items-center gap-1.5 bg-purple-500/15 px-3 py-2 rounded-xl border border-purple-400/50 text-purple-100 shrink-0"
              >
                <Clock className="w-3.5 h-3.5 text-purple-300" />
                <span className="text-xs font-mono font-bold whitespace-nowrap tabular-nums">
                  {scenes.length}{' '}
                  {scenes.length === 1 ? wc.sceneSingular : wc.scenesLong}{' '}
                  • {Math.max(1, Math.round(totalDuration))}s
                </span>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800 shrink-0">
                  <Clock className="w-3.5 h-3.5 text-amber-400 ml-1.5 mr-0.5" />
                  {(['15s', '30s', '60s'] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      data-testid={`story-length-btn-${len}`}
                      aria-pressed={storyLength === len}
                      onClick={() => {
                        setStoryLength(len);
                        onPreferredStoryLengthChange?.(len);
                        onStyleOrStorySelected?.();
                        onChange(syncJobDurationAndScenes(job, len));
                      }}
                      className={`min-h-[36px] px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all active:scale-95 cursor-pointer ${
                        storyLength === len
                          ? 'bg-amber-500 text-slate-950 shadow-sm'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {len}
                    </button>
                  ))}
                </div>
                <span
                  data-testid="step1-duration-scene-badge"
                  className="px-2.5 py-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-[11px] font-bold text-amber-200 whitespace-nowrap tabular-nums"
                >
                  {DURATION_SCENE_TARGETS[storyLength].durationSec}s · {DURATION_SCENE_TARGETS[storyLength].sceneCount} {wc.scenesLong}
                </span>
              </div>
            )}
          </div>

          {/* Interactive Viral Story Vault (Tab A: 8 True Animal Heroes • Tab B: 6 Silent Pet Skits • Generate 3 Fresh Ideas) */}
          <div
            data-testid="step1-story-cards-highlight"
            className={`space-y-2 rounded-2xl transition-all ${
              showEmptyIdeaWarning
                ? 'p-2 ring-2 ring-[#E06D53]/80 bg-[#E06D53]/5'
                : ''
            }`}
          >
            <ViralStoryVault
              activeJobTitle={job.title}
              skitMode={Boolean(job.skitMode)}
              storyFormat={job.storyFormat}
              onSelectPreset={(tpl) => {
                const seedPrompt =
                  tpl.category === 'animal-hero' || tpl.category === 'apex-cinema'
                    ? tpl.narrationScript || tpl.hookLine || tpl.scenes[0]?.promptNotes || tpl.title
                    : tpl.scenes[0]?.promptNotes || tpl.title;
                setStoryTopic(seedPrompt);
                onStoryTopicChange?.(seedPrompt);
                setLocalEmptyIdeaError(false);
                onClearEmptyIdeaError?.();
                onApplyViralSkit?.(tpl);
              }}
              onShowToast={onShowToast}
            />

            {job.skitMode && (
              <div
                data-testid="skit-mode-banner"
                className="px-3.5 py-2.5 rounded-xl bg-purple-500/15 border border-purple-400/40 text-purple-200 text-xs font-semibold flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-purple-300 shrink-0" />
                <span>
                  {isAr
                    ? 'وضع المشهد الكوميدي مفعل: التعليق الصوتي والترجمة متوقفان تلقائياً'
                    : isEs
                    ? 'Modo Skit Activo: Voz en off y subtítulos desactivados automáticamente'
                    : 'Skit Mode Active: Voiceover & captions auto-disabled'}
                </span>
              </div>
            )}

            {!job.skitMode && job.title === STRAY_ANIMAL_HERO_PRESET.title && (
              <div
                data-testid="stray-hero-mode-banner"
                className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-100 text-xs font-semibold flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {isAr
                    ? 'بطل الحيوانات الضالة جاهز: نمط 3D بيكسار مع الصوت والترجمة'
                    : isEs
                    ? 'Héroe Animal Callejero listo: estilo 3D Pixar, narración y subtítulos activados'
                    : 'Stray Animal Hero Ready: 3D Pixar style, narration & captions enabled'}
                </span>
              </div>
            )}

            {!job.skitMode &&
              job.storyFormat === 'true-animal-story' &&
              TRUE_ANIMAL_HERO_PRESETS.some((h) => h.title === job.title) && (
                <div
                  data-testid="hero-vault-locked-banner"
                  className="px-3.5 py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-400/40 text-emerald-100 text-xs font-semibold flex items-center gap-2"
                >
                  <Check className="w-4 h-4 text-emerald-300 shrink-0" />
                  <span>
                    {isAr
                      ? `تم تحميل ${job.title}: 3D بيكسار · شخصية مثبتة · ترجمة كاريوكي بنفسجية`
                      : isEs
                      ? `${job.title} cargado: 3D Pixar · Personaje fijado · Karaoke Píldora Morada activo`
                      : `${job.title} Loaded: 3D Pixar · Locked Character Anchor · Purple Pill Karaoke ON`}
                  </span>
                </div>
              )}

            {!job.skitMode && APEX_CINEMA_PRESETS.some((a) => a.title === job.title) && (
              <div
                data-testid="apex-cinema-loaded-banner"
                className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-400/45 text-amber-100 text-xs font-semibold flex items-center gap-2"
              >
                <Check className="w-4 h-4 text-amber-300 shrink-0" />
                <span>
                  {isAr
                    ? `مختبر سينما أبيكس جاهز (${job.title}): IMAX 35mm · صوت فنرير العميق · ترجمة بارزة`
                    : isEs
                    ? `Apex Cinema Labs listo (${job.title}): IMAX 35mm Anamórfico · Narrador Fenrir · Subtítulos llamativos · SFX de impacto`
                    : `Apex Cinema Labs Ready (${job.title}): IMAX 35mm Anamorphic · Fenrir Deep Narrator · Bold Captions · Risers & Bass-Drop SFX`}
                </span>
              </div>
            )}
          </div>

          {/* Existing 13 Story Categories & Visual Prompt Cards (Horizontal Swipeable, $0 API cost) */}
          <div
            data-testid="step1-category-browser"
            className="space-y-2.5 rounded-2xl bg-slate-950/75 border border-slate-800/90 p-3"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#F28B74]">
                {wc.step1CategoriesHeading}
              </span>
              <span className="text-[10px] font-mono text-slate-400">
                {step1CategoryCards.length} {wc.step1CardsWord}
              </span>
            </div>

            <div
              data-testid="step1-category-tabs"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar"
            >
              {STEP1_STORY_CATEGORIES.map((cat) => {
                const active = step1Category === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    data-testid={`step1-cat-${cat.id}`}
                    onClick={() => setStep1Category(cat.id)}
                    className={`min-h-[34px] shrink-0 rounded-full px-3 text-[11px] font-bold whitespace-nowrap transition-all active:scale-95 cursor-pointer ${
                      active
                        ? 'bg-[#E06D53] text-white shadow-sm shadow-[#E06D53]/30'
                        : 'bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
                    }`}
                  >
                    {isAr ? cat.labelAr : isEs ? cat.labelEs : cat.label}
                  </button>
                );
              })}
            </div>

            <div
              data-testid="step1-category-cards-carousel"
              className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
            >
              {step1CategoryCards.map((card) => {
                const locFallback = localizeGalleryCard(card, lang);
                const cardTitle = isAr && card.titleAr ? card.titleAr : isEs && card.titleEs ? card.titleEs : locFallback.title;
                const cardHook = isAr && card.hookAr ? card.hookAr : isEs && card.hookEs ? card.hookEs : locFallback.hook;
                const isSelected =
                  storyTopic.trim() === card.idea.trim() ||
                  (card.ideaEs ? storyTopic.trim() === card.ideaEs.trim() : false) ||
                  (card.ideaAr ? storyTopic.trim() === card.ideaAr.trim() : false) ||
                  job.title === card.title ||
                  job.title === cardTitle;
                return (
                  <button
                    key={card.id}
                    type="button"
                    data-testid={`step1-story-card-${card.id}`}
                    onClick={() => handleSelectStep1PromptCard(card)}
                    className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                      isSelected
                        ? 'bg-gradient-to-b from-purple-950/75 to-slate-900 border-[#E06D53] ring-2 ring-[#E06D53]/60 text-white shadow-[0_0_20px_rgba(224,109,83,0.3)]'
                        : 'bg-slate-900/95 border-slate-800 hover:border-purple-400/70 text-slate-200'
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                      <img
                        src={card.img}
                        alt={cardTitle}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                      />
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                      <span className="absolute left-2 bottom-1.5 rounded-md bg-slate-950/80 border border-white/10 px-1.5 py-0.5 text-[9px] font-mono font-bold text-slate-200 backdrop-blur-sm">
                        {card.styleLabel}
                      </span>
                      {isSelected && (
                        <span className="absolute right-2 top-2 w-5 h-5 rounded-full bg-gradient-to-r from-[#E06D53] to-purple-500 text-white flex items-center justify-center shadow-md">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="p-2.5 space-y-1 flex-1">
                      <span className="block text-xs font-extrabold text-white leading-tight truncate">
                        {cardTitle}
                      </span>
                      <p className="text-[11px] text-slate-300/90 line-clamp-2 leading-snug">
                        {cardHook}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Horizontal Swipeable Visual Cards for Existing Featured & Quick Story Prompts ($0 API cost) */}
          <div
            data-testid="sample-prompt-chips"
            className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
          >
            {/* Featured 1-Tap Preset Card: True Animal Story */}
            <button
              type="button"
              data-testid="true-animal-story-preset-btn"
              onClick={() => {
                const nextPrompt = isAr
                  ? TRUE_ANIMAL_STORY_PRESET_CARD.promptAr
                  : isEs
                  ? TRUE_ANIMAL_STORY_PRESET_CARD.promptEs
                  : TRUE_ANIMAL_STORY_PRESET_CARD.prompt;
                setStoryTopic(nextPrompt);
                onStoryTopicChange?.(nextPrompt);
                setLocalEmptyIdeaError(false);
                onClearEmptyIdeaError?.();
                setStoryLength('60s');
                onPreferredStoryLengthChange?.('60s');
                onApplyTrueAnimalStory?.(nextPrompt);
              }}
              className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                job.storyFormat === 'true-animal-story'
                  ? 'bg-gradient-to-b from-purple-950/80 to-slate-900 border-purple-400 ring-2 ring-purple-400/50 text-white shadow-lg shadow-purple-500/20'
                  : 'bg-slate-900/95 border-purple-500/35 hover:border-purple-400 text-slate-200'
              }`}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                <img
                  src={getVaultThumbnailForPreset('true-animal-story')}
                  alt={isAr ? TRUE_ANIMAL_STORY_PRESET_CARD.titleAr : isEs ? TRUE_ANIMAL_STORY_PRESET_CARD.titleEs : TRUE_ANIMAL_STORY_PRESET_CARD.title}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-slate-950/90 to-transparent" />
                <span className="absolute left-2 top-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-purple-600/90 text-white">
                  {isAr ? 'تنسيق فيروسي' : isEs ? 'Formato Viral' : 'Viral Format'}
                </span>
              </div>
              <div className="p-2.5 space-y-0.5">
                <span className="block text-xs font-black text-purple-200 truncate">
                  🐾 {isAr ? TRUE_ANIMAL_STORY_PRESET_CARD.titleAr : isEs ? TRUE_ANIMAL_STORY_PRESET_CARD.titleEs : TRUE_ANIMAL_STORY_PRESET_CARD.title}
                </span>
                <span className="block text-[10px] text-slate-300 line-clamp-2 leading-snug">
                  {isAr ? TRUE_ANIMAL_STORY_PRESET_CARD.subtitleAr : isEs ? TRUE_ANIMAL_STORY_PRESET_CARD.subtitleEs : TRUE_ANIMAL_STORY_PRESET_CARD.subtitle}{' '}
                  · {DURATION_SCENE_TARGETS[storyLength].durationSec}s · {DURATION_SCENE_TARGETS[storyLength].sceneCount} {wc.scenesLong}
                </span>
              </div>
            </button>

            {/* Featured 1-Tap Preset Card: Cinema Trailer Mode */}
            <button
              type="button"
              data-testid="cinema-trailer-preset-btn"
              onClick={() => {
                const nextPrompt = isAr
                  ? CINEMA_TRAILER_PRESET_CHIP.promptAr
                  : isEs
                  ? CINEMA_TRAILER_PRESET_CHIP.promptEs
                  : CINEMA_TRAILER_PRESET_CHIP.prompt;
                setStoryTopic(nextPrompt);
                onStoryTopicChange?.(nextPrompt);
                setLocalEmptyIdeaError(false);
                onClearEmptyIdeaError?.();
                onApplyCinemaTrailer?.(nextPrompt);
              }}
              className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                storyTopic.trim() === CINEMA_TRAILER_PRESET_CHIP.prompt.trim() ||
                storyTopic.trim() === CINEMA_TRAILER_PRESET_CHIP.promptEs.trim() ||
                storyTopic.trim() === CINEMA_TRAILER_PRESET_CHIP.promptAr.trim()
                  ? 'bg-gradient-to-b from-amber-950/70 to-slate-900 border-amber-400 ring-2 ring-amber-400/50 text-white shadow-lg shadow-amber-500/20'
                  : 'bg-slate-900/95 border-amber-500/35 hover:border-amber-400 text-slate-200'
              }`}
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                <img
                  src={getVaultThumbnailForPreset('cinema-trailer')}
                  alt={isAr ? CINEMA_TRAILER_PRESET_CHIP.labelAr : isEs ? CINEMA_TRAILER_PRESET_CHIP.labelEs : CINEMA_TRAILER_PRESET_CHIP.label}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-9 bg-gradient-to-t from-slate-950/90 to-transparent" />
                <span className="absolute left-2 top-2 text-[9px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-amber-500/90 text-slate-950">
                  8K IMAX
                </span>
              </div>
              <div className="p-2.5 space-y-0.5">
                <span className="block text-xs font-black text-amber-300 truncate">
                  {isAr ? CINEMA_TRAILER_PRESET_CHIP.labelAr : isEs ? CINEMA_TRAILER_PRESET_CHIP.labelEs : CINEMA_TRAILER_PRESET_CHIP.label}
                </span>
                <span className="block text-[10px] text-slate-300 line-clamp-2 leading-snug">
                  {isAr
                    ? 'سينما 8K · صوت عميق · ترجمة بارزة'
                    : isEs
                    ? 'Cine 8K · Voz profunda · Subtítulos llamativos'
                    : '8K Cinema · Deep Trailer Voice · Bold Captions'}
                </span>
              </div>
            </button>

            {/* 3 Quick Sample Prompt Visual Cards */}
            {SAMPLE_STORY_PROMPT_CHIPS.map((chip) => {
              const localizedPrompt = isAr ? chip.promptAr : isEs ? chip.promptEs : chip.prompt;
              const localizedLabel = isAr ? chip.labelAr : isEs ? chip.labelEs : chip.label;
              const isMatch =
                storyTopic.trim() === chip.prompt.trim() ||
                storyTopic.trim() === chip.promptEs.trim() ||
                storyTopic.trim() === chip.promptAr.trim();
              return (
                <button
                  key={chip.id}
                  type="button"
                  data-testid={`sample-prompt-chip-${chip.id}`}
                  onClick={() => {
                    const chipCover = getVaultThumbnailForPreset(chip.id, localizedLabel);
                    setStoryTopic(localizedPrompt);
                    onStoryTopicChange?.(localizedPrompt);
                    setLocalEmptyIdeaError(false);
                    onClearEmptyIdeaError?.();
                    onStyleOrStorySelected?.(chipCover);
                    onChange(
                      syncJobVisualArtwork(
                        {
                          ...job,
                          title: localizedLabel,
                          skitMode: false,
                          storyFormat: 'default',
                          audio: { ...job.audio, voiceoverEnabled: true },
                          captions: {
                            ...job.captions,
                            enabled: true,
                            captionsEnabled: true,
                          },
                        },
                        chipCover
                      )
                    );
                  }}
                  className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                    isMatch
                      ? 'bg-amber-950/50 border-[#E06D53] ring-2 ring-[#E06D53]/55 text-white shadow-md'
                      : 'bg-slate-900/95 border-slate-800 hover:border-slate-600 text-slate-200'
                  }`}
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                    <img
                      src={getVaultThumbnailForPreset(chip.id, localizedLabel)}
                      alt={localizedLabel}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-slate-950/90 to-transparent" />
                  </div>
                  <div className="p-2.5 space-y-0.5">
                    <span className="block text-xs font-extrabold text-white truncate">
                      {localizedLabel}
                    </span>
                    <span className="block text-[10px] text-slate-300 line-clamp-2 leading-snug">
                      {localizedPrompt}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {job.storyFormat === 'true-animal-story' && (
            <div
              data-testid="true-animal-story-banner"
              className="px-3.5 py-2.5 rounded-xl bg-purple-500/15 border border-purple-400/40 text-purple-100 text-xs font-semibold flex items-center gap-2"
            >
              <Check className="w-4 h-4 text-purple-300 shrink-0" />
              <span>
                {isAr
                  ? 'قصة الحيوان الحقيقية مفعلة: 3D بيكسار، راوٍ دافئ، بطل ثابت وترجمة كاريوكي بنفسجية'
                  : isEs
                  ? 'Historia Real de Animales activa: 3D Pixar, narrador cálido, héroe consistente y subtítulos Karaoke Píldora Morada'
                  : 'True Animal Story Active: 3D Pixar, warm narrator, consistent hero & Purple Pill Karaoke captions'}
              </span>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <textarea
                ref={storyTextareaRef}
                rows={4}
                data-testid="wizard-story-topic-input"
                value={storyTopic}
                aria-invalid={showEmptyIdeaWarning ? 'true' : undefined}
                onChange={(e) => {
                  const val = e.target.value;
                  setStoryTopic(val);
                  onStoryTopicChange?.(val);
                  if (val.trim().length >= 3) {
                    setLocalEmptyIdeaError(false);
                    onClearEmptyIdeaError?.();
                  } else if (!val.trim() && job.skitMode) {
                    // Clearing the prompt exits stale skitMode so empty-idea validation applies strictly
                    onChange({ ...job, skitMode: false });
                  }
                }}
                placeholder={wc.step1Placeholder}
                className={`flex-1 bg-slate-950 rounded-xl px-3.5 py-3 text-sm text-slate-100 outline-none resize-none leading-relaxed transition-all border ${
                  showEmptyIdeaWarning
                    ? 'border-[#E06D53] ring-2 ring-[#E06D53]/45 focus:border-[#E06D53]'
                    : 'border-slate-800 focus:border-amber-500'
                }`}
              />
            </div>

            {showEmptyIdeaWarning && (
              <p
                role="alert"
                data-testid="step1-empty-idea-error"
                className="flex items-center gap-2 rounded-xl border border-[#E06D53]/55 bg-[#E06D53]/12 px-3 py-2 text-xs font-semibold text-[#F5F5F7]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 text-[#E06D53]" />
                <span>{wc.emptyIdeaError}</span>
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={isGeneratingStory}
            aria-disabled={!job.skitMode && storyTopic.trim().length < 3 ? 'true' : undefined}
            data-testid="wizard-generate-story-btn"
            className={`w-full min-h-[48px] px-5 py-3 font-bold text-sm rounded-xl shadow-lg flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 ${
              !job.skitMode && storyTopic.trim().length < 3
                ? 'opacity-60 cursor-not-allowed'
                : 'cursor-pointer'
            } ${
              job.skitMode || job.storyFormat === 'true-animal-story'
                ? 'bg-gradient-to-r from-purple-500 to-indigo-400 hover:from-purple-400 hover:to-indigo-300 text-white shadow-purple-500/20'
                : 'bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 shadow-amber-500/15'
            }`}
          >
            {isGeneratingStory ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {job.storyFormat === 'true-animal-story' && storyLength === '60s'
                  ? wc.step1WritingAnimal
                  : wc.step1Writing(storyLength)}
              </>
            ) : job.skitMode ? (
              <>
                <Sparkles className="w-4 h-4" />
                {wc.step1GenerateSkitBtn(scenes.length)}
              </>
            ) : job.storyFormat === 'true-animal-story' && storyLength === '60s' ? (
              <>
                <Wand2 className="w-4 h-4" />
                {wc.step1GenerateAnimalBtn}
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" />
                {wc.step1GenerateBtn(storyLength, DURATION_SCENE_TARGETS[storyLength].sceneCount)}
              </>
            )}
          </button>
        </form>
      )}

      {/* Step 3: Native Horizontal Snap-Scrolling 9:16 Art Style Carousel (10 Styles, Purple Active Ring, ⚡ True AI Badge) */}
      {showStyle && (
        <div className="py-4 sm:py-5 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-md space-y-3 overflow-hidden">
          <div className="px-4 sm:px-5 flex items-start justify-between gap-2">
            <div className="space-y-0.5 min-w-0">
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">
                {wc.step3Title}
              </h2>
              <p className="text-xs text-slate-400">
                {wc.step3Subtitle}{' '}
                <span className="text-purple-300 font-semibold">
                  {(() => {
                    const matched = VIRAL_ART_STYLE_CARDS.find(
                      (c) => c.id === job.viralStyleId || c.label === activeVisualStyle
                    );
                    if (!matched) {
                      return localizeStylePresetLabel(activeVisualStyle, lang);
                    }
                    return isAr
                      ? localizeStylePresetLabel(matched.label, 'ar')
                      : isEs
                      ? matched.labelEs || matched.label
                      : matched.label;
                  })()}
                </span>
              </p>
            </div>
            <div className="hidden sm:flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                aria-label={isAr ? 'تمرير الأنماط لليسار' : isEs ? 'Desplazar estilos a la izquierda' : 'Scroll styles left'}
                onClick={() => scrollStyleCarousel('prev')}
                className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={isAr ? 'تمرير الأنماط لليمين' : isEs ? 'Desplazar estilos a la derecha' : 'Scroll styles right'}
                onClick={() => scrollStyleCarousel('next')}
                className="w-9 h-9 rounded-xl bg-slate-950 border border-slate-800 hover:border-slate-600 text-slate-300 flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div
            data-testid="step3-motion-mode-bar"
            className="mx-4 sm:mx-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/85 px-3 py-2.5"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                {trueAiMode ? (
                  <>
                    <Sparkles className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                    <span>{wc.step3TrueAiEnabledTitle}</span>
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{wc.step3FreeMotionTitle}</span>
                  </>
                )}
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                {trueAiMode
                  ? wc.step3TrueAiEnabledDesc(AI_VIDEO_CREDITS_PER_SCENE)
                  : wc.step3FreeMotionDesc}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={trueAiMode}
              data-testid="step3-true-ai-toggle"
              onClick={() => handleToggleTrueAiMode(!trueAiMode)}
              className={`shrink-0 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-[11px] font-bold transition-colors cursor-pointer ${
                trueAiMode
                  ? 'border-purple-400/70 bg-purple-500/20 text-purple-100'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-purple-400/50'
              }`}
            >
              <span>{wc.step3TrueAiToggle}</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-4 w-7 items-center rounded-full transition-colors ${
                  trueAiMode ? 'bg-purple-500' : 'bg-slate-700'
                }`}
              >
                <span
                  className={`inline-block h-3 w-3 rounded-full bg-white shadow transition-transform ${
                    trueAiMode ? 'translate-x-3.5' : 'translate-x-0.5'
                  }`}
                />
              </span>
            </button>
          </div>

          <div
            ref={styleCarouselRef}
            data-testid="visual-style-preset-grid"
            role="group"
            aria-label={isAr ? 'معرض الأنماط البصرية' : isEs ? 'Carrusel de estilos visuales' : 'Visual Style Preset Carousel'}
            className="flex flex-row flex-nowrap overflow-x-auto gap-3 px-4 py-4 snap-x snap-mandatory scroll-smooth [-webkit-overflow-scrolling:touch] no-scrollbar"
          >
            {VIRAL_ART_STYLE_CARDS.map((card) => {
              const isSelected =
                job.viralStyleId === card.id ||
                (!job.viralStyleId &&
                  (activeVisualStyle.toLowerCase() === card.id ||
                    activeVisualStyle.toLowerCase() === card.label.toLowerCase()));
              const displayLabel = isAr
                ? localizeStylePresetLabel(card.label, 'ar')
                : isEs
                ? card.labelEs || card.label
                : card.label;
              const displayTagline = isEs ? card.taglineEs || card.tagline : card.tagline;
              return (
                <button
                  key={card.id}
                  type="button"
                  data-testid={`visual-style-card-${card.id}`}
                  aria-pressed={isSelected}
                  onClick={() => handleVisualStyleChange(card.id, card.label)}
                  className="group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start flex flex-col gap-2.5 text-left active:scale-95 transition-transform cursor-pointer focus-visible:outline-none"
                >
                  <div
                    className={`relative aspect-[9/16] w-full rounded-2xl overflow-hidden bg-slate-950 transition-all duration-200 ${
                      isSelected
                        ? 'ring-2 ring-purple-500 scale-105 shadow-xl shadow-purple-500/30'
                        : 'ring-1 ring-slate-800 opacity-85 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={card.imageUrl}
                      alt={
                        isEs
                          ? `Vista previa estilo 9:16 de ${displayLabel}`
                          : `${card.label} 9:16 art style preview`
                      }
                      loading="eager"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    {trueAiMode && card.recommendedForTrueAi ? (
                      <span
                        data-testid={`true-ai-badge-${card.id}`}
                        className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-slate-950/85 backdrop-blur-sm border border-purple-400/50 text-[10px] font-bold text-purple-200 tracking-tight shadow"
                      >
                        {wc.step3TrueAiBadge}
                      </span>
                    ) : (
                      <span
                        data-testid={`free-motion-badge-${card.id}`}
                        className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-full bg-slate-950/80 backdrop-blur-sm border border-emerald-400/45 text-[10px] font-bold text-emerald-200 tracking-tight shadow"
                      >
                        {wc.step3FreeMotionBadge}
                      </span>
                    )}
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full bg-purple-500 text-white flex items-center justify-center shadow-md ring-2 ring-slate-950"
                      >
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="px-1 text-center space-y-0.5">
                    <span
                      className={`block text-sm font-bold leading-tight ${
                        isSelected ? 'text-purple-300' : 'text-white'
                      }`}
                    >
                      {displayLabel}
                    </span>
                    <span className="block text-[11px] text-slate-400 truncate">
                      {displayTagline}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

        </div>
      )}

      {/* Step 5 Scene Controls */}
      {showScenes && (
      <>
      {/* Review Queue Header Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-slate-400 block text-[11px]">{isAr ? 'المشاهد' : isEs ? 'Escenas' : 'Scenes'}</span>
            <span className="text-sm font-bold text-white flex items-center gap-1.5 tabular-nums">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              {scenes.length} {isAr ? 'مقاطع' : isEs ? 'Clips' : 'Clips'}
            </span>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <span className="text-slate-400 block text-[11px]">{isAr ? 'المدة' : isEs ? 'Duración' : 'Duration'}</span>
            <span className="text-sm font-bold text-amber-400 font-mono tabular-nums">
              {totalDuration.toFixed(1)}s
            </span>
          </div>
          {isOwner && (
            <>
              <div className="h-7 w-px bg-slate-800" />
              <div data-testid="owner-only-cost-estimate">
                <span className="text-emerald-400/80 block text-[11px]">
                  {isEs ? 'Est. API Propietario' : 'Owner API Est.'}
                </span>
                <span
                  title={costInfo.breakdown}
                  className="text-sm font-bold text-emerald-400 font-mono tabular-nums flex items-center gap-1"
                >
                  ${costInfo.totalCost.toFixed(2)}
                  <span className="text-[10px] font-normal text-slate-400">
                    ({costInfo.aiVideoCount} {isEs ? 'Video' : 'Video'}, {costInfo.imageCount} {isEs ? 'Estáticas' : 'Static'})
                  </span>
                </span>
              </div>
            </>
          )}
        </div>

        {/* Action Buttons: Animate All Scenes (AI Video) + Generate All Images + Add Scene */}
        <div className="flex flex-wrap items-center gap-2">
          {availableVideoPasses > 0 && (
            <button
              type="button"
              onClick={() => setPreferVideoPass((p) => !p)}
              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                shouldUsePassForCost(scenes.length * AI_VIDEO_CREDITS_PER_SCENE)
                  ? 'bg-emerald-500/20 text-emerald-200 border-emerald-400/50'
                  : 'bg-slate-900 text-purple-200 border-purple-500/30 hover:border-purple-400/60'
              }`}
            >
              {shouldUsePassForCost(scenes.length * AI_VIDEO_CREDITS_PER_SCENE)
                ? (isEs ? `Usando pase (${availableVideoPasses} rest. • 0 cr)` : `Using Pass (${availableVideoPasses} left • 0 cr)`)
                : (isEs ? `Usar 1 pase (${availableVideoPasses} rest.)` : `Use 1 Pass (${availableVideoPasses} left)`)}
            </button>
          )}
          <button
            type="button"
            onClick={handleAnimateAllScenes}
            disabled={isAnimatingAll || isGeneratingAll || generatingVidIdx !== null}
            className={`flex items-center gap-1.5 px-3 py-1.5 font-bold rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-40 ${
              aiVideoUnlocked
                ? 'bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white'
                : 'bg-slate-900 hover:bg-slate-800 text-purple-200 border border-purple-500/40'
            }`}
          >
              {isAnimatingAll ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {isAr ? 'جارٍ تحريك الكل...' : isEs ? 'Animando todo...' : 'Animating All...'}
              </>
            ) : aiVideoUnlocked ? (
              <>
                <VideoIcon className="w-3.5 h-3.5" />
                <span>{isAr ? 'تحريك الكل (فيديو AI)' : isEs ? 'Animar todo (Video IA)' : 'Animate All (AI Video)'}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-black/30 text-purple-100">
                  {shouldUsePassForCost(scenes.length * AI_VIDEO_CREDITS_PER_SCENE)
                    ? (isAr ? 'بطاقة 1 • 0 رصيد' : isEs ? '1 Pase • 0 cr' : '1 Pass • 0 cr')
                    : `${scenes.length * AI_VIDEO_CREDITS_PER_SCENE} cr`}
                </span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5 text-purple-300" />
                <span>{isAr ? 'تحريك الكل (فيديو AI)' : isEs ? 'Animar todo (Video IA)' : 'Animate All (AI Video)'}</span>
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-200">
                  {isAr
                    ? `${AI_VIDEO_CREDITS_PER_SCENE} ر/مشهد • بطاقة $9.99`
                    : isEs
                    ? `${AI_VIDEO_CREDITS_PER_SCENE} cr/escena • Pase $9.99`
                    : `${AI_VIDEO_CREDITS_PER_SCENE} cr/scene • $9.99 Pass`}
                </span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleGenerateAllImages}
            disabled={isGeneratingAll || isAnimatingAll || generatingVidIdx !== null}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 font-bold rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-40"
          >
            {isGeneratingAll ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {isAr ? 'جارٍ توليد الصور...' : isEs ? 'Generando imágenes...' : 'Generating Images...'}
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                {isAr ? 'توليد جميع الصور' : isEs ? 'Generar todas las imágenes' : 'Generate All Images'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={addScene}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {isAr ? 'إضافة مشهد' : isEs ? 'Añadir escena' : 'Add Scene'}
          </button>
        </div>
      </div>

      {/* Scene Cards List */}
      <div className="flex flex-col gap-3.5">
        {scenes.map((scene, idx) => {
          const isThisGeneratingImg = generatingImgIdx === idx;
          const isThisGeneratingVid = generatingVidIdx === idx;
          const isBusy = isThisGeneratingImg || isThisGeneratingVid;
          const sceneError = sceneErrors[idx];

          return (
            <div
              key={scene.id || idx}
              className={`group relative bg-slate-900/90 border rounded-2xl p-4 transition-all shadow-md ${
                scene.mediaType === 'video'
                  ? 'border-purple-500/40 bg-gradient-to-r from-purple-950/20 via-slate-900 to-slate-900'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Top row: Clip index, motion upgrade toggle, & action buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-md bg-amber-500/20 text-amber-400 font-mono font-bold text-xs border border-amber-500/30">
                    {idx + 1}
                  </span>

                  {/* Motion Upgrade Toggle: Static Image + Camera Motion vs AI Video Clip (5s Image-to-Video) */}
                  <div className="flex flex-wrap items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => updateScene(idx, { mediaType: 'image' })}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                        scene.mediaType === 'image'
                          ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>{isEs ? 'Imagen estática + Movimiento de cámara' : 'Static Image + Camera Motion'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        if (!aiVideoUnlocked) {
                          onShowToast?.(
                            `True AI Video Clips use ${AI_VIDEO_CREDITS_PER_SCENE} credits/scene on any plan — sign in or Build a 40s True AI Video ($9.99).`,
                            'info'
                          );
                          onOpenUpgradeModal?.('creator_daily');
                          return;
                        }
                        updateScene(idx, {
                          mediaType: 'video',
                          durationSec: Math.max(5.0, scene.durationSec),
                        });
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                        scene.mediaType === 'video'
                          ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white font-bold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {aiVideoUnlocked ? (
                        <VideoIcon className="w-3.5 h-3.5 text-purple-300" />
                      ) : (
                        <Lock className="w-3 h-3 text-purple-300" />
                      )}
                      <span>{isEs ? 'Clip de Video IA (5s)' : 'AI Video Clip (5s)'}</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 bg-purple-950/80 text-purple-200 rounded border border-purple-400/30">
                        {aiVideoUnlocked
                          ? `${AI_VIDEO_CREDITS_PER_SCENE} cr`
                          : isEs
                          ? `${AI_VIDEO_CREDITS_PER_SCENE} cr / Pase`
                          : `${AI_VIDEO_CREDITS_PER_SCENE} cr / Pass`}
                      </span>
                    </button>
                  </div>
                </div>

                {/* Clip Actions */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title={isEs ? 'Mover arriba' : 'Move Up'}
                    disabled={idx === 0}
                    onClick={() => moveScene(idx, 'up')}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isEs ? 'Mover abajo' : 'Move Down'}
                    disabled={idx === scenes.length - 1}
                    onClick={() => moveScene(idx, 'down')}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isEs ? 'Duplicar escena' : 'Duplicate Scene'}
                    onClick={() => duplicateScene(idx)}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title={isEs ? 'Eliminar escena' : 'Delete Scene'}
                    disabled={scenes.length <= 1}
                    onClick={() => removeScene(idx)}
                    className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 disabled:opacity-25 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Middle row: 9:16 Vertical Preview + Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
                {/* 9:16 Vertical Preview Container inside each card */}
                <div
                  onClick={() => onSelectSceneForPreview?.(idx)}
                  className="sm:col-span-3 aspect-[9/16] relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 cursor-pointer group/thumb hover:border-amber-500/60 transition-all shadow-inner flex items-center justify-center"
                >
                  {isBusy ? (
                    <div className="flex flex-col items-center justify-center gap-2 p-2 text-center">
                      <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                      <span className="text-[10px] font-mono text-amber-300 font-bold">
                        {isThisGeneratingVid
                          ? (isEs ? 'Generando video IA de 5s...' : 'Generating 5s AI Video...')
                          : (isEs ? 'Generando IA 9:16...' : 'Generating AI 9:16...')}
                      </span>
                    </div>
                  ) : (
                    <SceneImageWithFallback
                      src={scene.mediaUrl}
                      alt={`Scene ${idx + 1} 9:16 preview`}
                      sceneNumber={idx + 1}
                      narration={stripInternalPromptLeak(scene.promptNotes)}
                      compact
                      className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                    />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2 text-white pointer-events-none">
                    <span className="text-[10px] font-mono text-amber-300 font-bold">
                      {scene.durationSec.toFixed(1)}s
                    </span>
                    <span className="text-[10px] text-slate-300 truncate">
                      {scene.mediaType === 'video'
                        ? (isEs ? 'Clip de Video IA' : 'AI Video Clip')
                        : scene.cameraMotion}
                    </span>
                  </div>
                </div>

                {/* Form Controls */}
                <div className="sm:col-span-9 flex flex-col gap-2.5">
                  {/* Inline Error Display (never silently masked) */}
                  {sceneError && (
                    <div className="p-2.5 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                      <span className="break-words">{sceneError}</span>
                    </div>
                  )}

                  {/* Scene description & Action Buttons */}
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                      <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isEs ? 'DESCRIPCIÓN DE LA ESCENA' : 'SCENE DESCRIPTION'}</span>
                      </label>

                      <div className="flex items-center gap-1.5">
                        {/* Generate Image button */}
                        <button
                          type="button"
                          onClick={() => handleGenerateImageForScene(idx)}
                          disabled={isBusy}
                          className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer disabled:opacity-40"
                        >
                          {isThisGeneratingImg ? (
                            <>
                              <Loader2 className="w-3 h-3 animate-spin text-slate-950" />
                              <span>{isEs ? 'Generando...' : 'Generating...'}</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-3 h-3 fill-current" />
                              <span>{isEs ? 'Generar imagen' : 'Generate Image'}</span>
                            </>
                          )}
                        </button>

                        {/* Generate 5s AI Video button (when video mode selected) */}
                        {scene.mediaType === 'video' && (
                          <button
                            type="button"
                            onClick={() => handleGenerateVideoForScene(idx)}
                            disabled={isBusy}
                            className="px-2.5 py-1 bg-gradient-to-r from-purple-500 to-indigo-500 hover:from-purple-400 hover:to-indigo-400 text-white font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer disabled:opacity-40"
                          >
                            {isThisGeneratingVid ? (
                              <>
                                <Loader2 className="w-3 h-3 animate-spin" />
                                <span>{isEs ? 'Generando video...' : 'Generating Video...'}</span>
                              </>
                            ) : (
                              <>
                                {aiVideoUnlocked ? (
                                  <VideoIcon className="w-3.5 h-3.5" />
                                ) : (
                                  <Lock className="w-3.5 h-3.5" />
                                )}
                                <span>
                                  {aiVideoUnlocked
                                    ? shouldUsePassForCost(AI_VIDEO_CREDITS_PER_SCENE)
                                      ? (isEs ? 'Generar video 5s (1 Pase • 0 cr)' : 'Generate 5s Video (1 Pass • 0 cr)')
                                      : (isEs ? `Generar video 5s (${AI_VIDEO_CREDITS_PER_SCENE} cr)` : `Generate 5s Video (${AI_VIDEO_CREDITS_PER_SCENE} cr)`)
                                    : (isEs ? `Desbloquear video IA (${AI_VIDEO_CREDITS_PER_SCENE} cr / $9.99)` : `Unlock AI Video (${AI_VIDEO_CREDITS_PER_SCENE} cr / $9.99)`)}
                                </span>
                              </>
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    <textarea
                      rows={2}
                      value={stripInternalPromptLeak(scene.promptNotes)}
                      onChange={(e) => updateScene(idx, { promptNotes: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 resize-none outline-none"
                      placeholder={
                        isEs
                          ? 'Describe qué sucede visualmente en esta escena...'
                          : 'Describe what appears in this scene...'
                      }
                    />
                  </div>

                  {/* Asset Source URL input intentionally removed from creator view */}

                  {/* Duration & Transition Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center justify-between">
                        <span>{isEs ? 'DURACIÓN (SEG)' : 'DURATION (SEC)'}</span>
                        <span className="font-mono text-amber-400 font-bold">
                          {scene.durationSec.toFixed(1)}s
                        </span>
                      </label>
                      <input
                        type="range"
                        min="1.0"
                        max="10.0"
                        step="0.1"
                        value={scene.durationSec}
                        onChange={(e) =>
                          updateScene(idx, {
                            durationSec: parseFloat(parseFloat(e.target.value).toFixed(1)),
                          })
                        }
                        className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 block">
                        {isAr ? 'انتقال الدخول' : isEs ? 'TRANSICIÓN DE ENTRADA' : 'TRANSITION IN'}
                      </label>
                      <select
                        value={scene.transition}
                        onChange={(e) =>
                          updateScene(idx, {
                            transition: e.target.value as TransitionType,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1 text-xs text-slate-200"
                      >
                        {TRANSITION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {isEs ? opt.labelEs : opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Camera Motion & Atmospheric Overlay Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <Camera className="w-3 h-3 text-amber-400" />
                        {isAr ? 'حركة الكاميرا' : isEs ? 'MOVIMIENTO DE CÁMARA' : 'CAMERA MOTION'}
                      </label>
                      <select
                        value={scene.cameraMotion}
                        onChange={(e) =>
                          updateScene(idx, {
                            cameraMotion: e.target.value as CameraMotion,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-slate-200"
                      >
                        {MOTION_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.icon} {isEs ? m.labelEs : m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-400" />
                        {isAr ? 'تأثير الجو' : isEs ? 'CAPA ATMOSFÉRICA' : 'ATMOSPHERIC OVERLAY'}
                      </label>
                      <select
                        value={scene.overlay === 'rain-snow' ? 'rain' : scene.overlay}
                        onChange={(e) =>
                          updateScene(idx, {
                            overlay: e.target.value as OverlayType,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-slate-200"
                      >
                        {OVERLAY_OPTIONS.map((ov) => (
                          <option key={ov.value} value={ov.value}>
                            {ov.icon} {isEs ? ov.labelEs : ov.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      </>
      )}
    </div>
  );
};
