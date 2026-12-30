import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BRILLIANT_SYMPHONY_PATH } from '../lib/brilliantSymphony';
import { Player, PlayerRef } from '@remotion/player';
import { FacelessVideo } from '../remotion/FacelessVideo';
import { DraftProject, RenderJob, UserSettings } from './types/renderManifest';
import { PRESET_JOBS } from './data/presets';
import { isNonPetHumanStory } from './components/PreviewShell';
import {
  loadActiveDraftAsync,
  loadAllDraftsAsync,
  normalizeDraftTitleKey,
  saveDraftAsync,
  updateDraftStatusAsync,
} from './data/draftsStorage';
import { loadUserSettings, saveUserSettings } from './data/settingsStorage';
const ReviewQueue = React.lazy(() => import('./components/ReviewQueue').then((m) => ({ default: m.ReviewQueue })));
const AudioSettings = React.lazy(() => import('./components/AudioSettings').then((m) => ({ default: m.AudioSettings })));
const CaptionsEditor = React.lazy(() => import('./components/CaptionsEditor').then((m) => ({ default: m.CaptionsEditor })));
const RenderModal = React.lazy(() => import('./components/RenderModal').then((m) => ({ default: m.RenderModal })));
const DraftsManagerModal = React.lazy(() => import('./components/DraftsManagerModal').then((m) => ({ default: m.DraftsManagerModal })));
const StoryPlayerModal = React.lazy(() => import('./components/StoryPlayerModal').then((m) => ({ default: m.StoryPlayerModal })));
const AutoPostModal = React.lazy(() => import('./components/AutoPostModal').then((m) => ({ default: m.AutoPostModal })));
import type { AutoPostConfirmation } from './components/AutoPostModal';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  authPersistenceReady,
  friendlyAuthError,
  getOAuthRedirectSignInResult,
  isOAuthPopupBlockedError,
  shouldUseRedirectForOAuth,
  signInOrCreateWithEmailPassword,
  signInWithApple,
  signInWithAppleRedirect,
  signInWithGoogle,
  signInWithGoogleRedirect,
  signOutUser,
} from './firebase';
import {
  canUseAiVideoAnimation,
  ensureUserProfile,
  hasPaidOrPromoPlan,
  PlanTier,
  recordUserCreditsUsed,
  updateUserPlanTier,
  UserProfileDoc,
} from './data/autopilotFirestore';
const SettingsConnections = React.lazy(() => import('./components/SettingsConnections').then((m) => ({ default: m.SettingsConnections })));
const AnalyticsLoop = React.lazy(() => import('./components/AnalyticsLoop').then((m) => ({ default: m.AnalyticsLoop })));
const AutopilotStudio = React.lazy(() => import('./components/AutopilotStudio').then((m) => ({ default: m.AutopilotStudio })));
const AiAssistantModal = React.lazy(() => import('./components/AiAssistantModal').then((m) => ({ default: m.AiAssistantModal })));
const BrandLogoModal = React.lazy(() => import('./components/BrandLogoModal').then((m) => ({ default: m.BrandLogoModal })));
import { speakNarration, stopSpeech } from './utils/speechAudio';
import {
  buildDownloadMp4ProxyUrl,
  DEFAULT_MP4_DOWNLOAD_FILENAME,
  downloadMediaFile,
  formatBytesCompact,
  headCheckMp4,
  MISSING_VIDEO_ERROR_MESSAGE,
} from './utils/downloadMedia';
import {
  BarChart3,
  Bot,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clapperboard,
  Download,
  Film,
  FolderOpen,
  ImagePlus,
  Layers,
  LayoutGrid,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Play,
  Rocket,
  Send,
  Settings,
  Sparkles,
  Type,
  AlertCircle,
  Video,
  ExternalLink,
  Crown,
  Activity,
  RefreshCw,
  Volume2,
  X,
} from 'lucide-react';
import { FullVideoProgressCard } from './components/FullVideoProgressCard';
import {
  runFullVideoPipeline,
  type FullVideoPipelineProgress,
} from './utils/runFullVideoPipeline';
import {
  CreatorStudioDrawer,
  type DrawerNavTarget,
} from './components/CreatorStudioDrawer';
const SubscriptionModal = React.lazy(() => import('./components/SubscriptionModal').then((m) => ({ default: m.SubscriptionModal })));
const RewardCenterModal = React.lazy(() => import('./components/RewardCenterModal').then((m) => ({ default: m.RewardCenterModal })));
const PricingPlansView = React.lazy(() => import('./components/PricingPlansView').then((m) => ({ default: m.PricingPlansView })));
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
const OwnerActivityDashboard = React.lazy(() => import('./components/OwnerActivityDashboard').then((m) => ({ default: m.OwnerActivityDashboard })));
import { ConversionHero } from './components/ConversionHero';
import { LiveReelPreviewStrip } from './components/LiveReelPreviewStrip';
import {
  buildDefaultLynx60sJob,
  DURATION_SCENE_TARGETS,
  ensureJobPreviewArtwork,
  getVaultThumbnailForPreset,
  syncJobDurationAndScenes,
  syncJobVisualArtwork,
} from './data/vaultThumbnails';
import { getWizardCopy } from './data/wizardCopy';
import {
  FreeStoryPassModal,
  InspireSection,
  LYNX_STRAY_KITTEN_STORY,
  LanguagePickerSheet,
  LoopReelSplash,
  MyVideosSection,
  PreviewBottomBar,
  PreviewMoreDrawer,
  isPromoShowcase,
  type PreviewSection,
} from './components/PreviewShell';
import { useAppLanguage } from './data/i18n';
import { FoundingCreatorBanner } from './components/FoundingCreatorBanner';
const HookGeneratorPage = React.lazy(() => import('./components/HookGeneratorPage').then((m) => ({ default: m.HookGeneratorPage })));
const LegalDocumentPage = React.lazy(() => import('./components/LegalDocumentPage').then((m) => ({ default: m.LegalDocumentPage })));
import { GuestExitFeedbackModal } from './components/GuestExitFeedbackModal';
import { SignInModal } from './components/SignInModal';
import { ENABLE_APPLE_SIGNIN } from './data/featureFlags';
import type { TransformHandoffData } from './components/PhotoTransformStudio';
import type { BabyStepsLaunchConfig, BabyStepsSavePayload } from './components/GuestBabyStepsFlow';
const PhotoTransformStudio = React.lazy(() => import('./components/PhotoTransformStudio').then((m) => ({ default: m.PhotoTransformStudio })));
const GuestBabyStepsFlow = React.lazy(() => import('./components/GuestBabyStepsFlow').then((m) => ({ default: m.GuestBabyStepsFlow })));
const CreateSeriesWizard = React.lazy(() => import('./components/CreateSeriesWizard').then((m) => ({ default: m.CreateSeriesWizard })));
const CreatorDashboard = React.lazy(() => import('./components/CreatorDashboard').then((m) => ({ default: m.CreatorDashboard })));
const ReadyToPostPack = React.lazy(() => import('./components/GrowthTools').then((m) => ({ default: m.ReadyToPostPack })));
const ReferralEarnCard = React.lazy(() => import('./components/GrowthTools').then((m) => ({ default: m.ReferralEarnCard })));
import { captureReferralFromUrl, claimStoredReferral } from './data/growthClient';
import type { TransformTemplateId } from './data/transformTemplates';
import type { ViralSkitTemplate } from '../lib/viralSkitPresets';
import type { SavedSeriesRecord } from './data/seriesFirestore';
import {
  getWizardArtStyleById,
  getWizardCaptionCardById,
  getWizardMusicById,
  type SeriesDraftState,
} from './data/seriesWizardData';
import {
  DEFAULT_FOUNDING_CREATOR_STATUS,
  fetchFoundingCreatorStatus,
  startFoundingCreatorCheckout,
  verifyFoundingCreatorCheckoutSession,
  type FoundingCreatorStatus,
} from './data/foundingCreatorClient';
import {
  buildInstantStoryPreview,
  buildRenderJobFromPreview,
  clearPendingIdea,
  getTemplatePackById,
  loadPendingIdea,
  savePendingIdea,
  type InstantStoryPreview,
  type TemplatePack,
} from './data/templatePacks';
import {
  isOwnerAdminEmail,
  logActivityEvent,
  logFreeVideoStartedOnce,
  logPreviewCreatedOnce,
  logPurchaseActivityOnce,
  logSessionVisitOnce,
  logSignupOnceForUser,
  logTryFreeClickOnce,
  markCurrentDeviceAsOwner,
} from './data/activityTracker';
import { trackExportVideo, trackVerifiedPurchase } from './utils/metaPixel';
import { outputDurationSec } from '../lib/videoLayout';
import { recordExportedVideoCost } from './data/aiUsageTracker';
import {
  fetchMyVideoPasses,
  startSingleAiVideoPassCheckout,
  verifySingleAiVideoCheckoutSession,
} from './data/videoPassesClient';
import {
  FreeTrialState,
  fetchFreeTrialStatus,
  recordFreeTrialUsedInFirestore,
} from './data/freeTrialClient';
import {
  claimPendingUnlockRender,
  clearPendingUnlockRender,
  createPendingUnlockRenderState,
  decidePendingUnlockRender,
  loadPendingUnlockRender,
  savePendingUnlockRender,
  updatePendingUnlockRender,
  type PendingUnlockRenderState,
} from './data/pendingUnlockRender';
import {
  verifyGenericStripeCheckoutSession,
  type VerifiedPurchaseConfirmation,
} from './data/purchaseFunnelClient';
import type { GuestUnlockEmailCredentials } from './components/GuestUnlockCard';
import { useLocalizeRemotionPlayerAria } from './utils/useLocalizeRemotionPlayerAria';

function localizeSampleShowcaseTitle(rawTitle: string | undefined, isEs: boolean): string {
  const raw = (rawTitle || '').trim();
  if (!raw) return isEs ? 'Video de ejemplo' : 'Example Video';
  if (!isEs) return raw;
  const lower = raw.toLowerCase();
  if (lower.includes('true ai promo') || lower === 'ai-promo') return 'Promo con IA Real';
  if (lower.includes('child safety')) return 'Historia de Seguridad Infantil';
  if (lower.includes('app promo')) return 'Promo y Guía de la App';
  if (lower.includes('lynx')) return 'Lince y Gatito';
  if (lower.includes('lampo')) return 'Lampo: Perro Viajero';
  if (lower.includes('stubbs')) return 'Alcalde Stubbs';
  if (lower.includes('mitten') || lower.includes('janitor')) return 'El Conserje y los Guantes';
  if (lower.includes('grocery') || lower.includes('grocer')) return 'Un Extraño Pagó las Compras';
  return raw;
}

type StudioTab =
  | 'scenes'
  | 'series'
  | 'transform'
  | 'dashboard'
  | 'autopilot'
  | 'audio'
  | 'captions'
  | 'analytics'
  | 'pricing'
  | 'connections'
  | 'settings'
  | 'owner';

interface ToastState {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ShowcaseItem {
  id: string;
  label: string;
  title: string;
  durationSec: number;
  fileSizeMb: number;
  videoUrl: string;
  mp4Available?: boolean;
  coverUrl?: string;
  voiceoverUrl?: string;
  job?: RenderJob;
}

export function App() {
  const { lang: appLang, option: activeLangOption, copy: appCopy, ui: appUi } = useAppLanguage();
  const isEs = appLang === 'es';
  const isAr = appLang === 'ar';
  const wc = useMemo(() => getWizardCopy(appLang), [appLang]);
  const [pathname, setPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [incomingIdeaVersion, setIncomingIdeaVersion] = useState(0);
  const [job, setJob] = useState<RenderJob>(() => buildDefaultLynx60sJob());
  const [draftHydrated, setDraftHydrated] = useState(false);
  const [activeTab, setActiveTab] = useState<StudioTab>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname === '/studio/autopilot' ||
        window.location.pathname === '/studio/autopilot/')
    ) {
      return 'autopilot';
    }
    return 'scenes';
  });
  const [creatorStep, setCreatorStep] = useState<1 | 2 | 3 | 4 | 5 | 6>(1);
  const [stepDirection, setStepDirection] = useState<'next' | 'prev'>('next');
  const [preferredStoryLength, setPreferredStoryLength] = useState<'15s' | '30s' | '60s'>('60s');
  const [storyLengthSyncVersion, setStoryLengthSyncVersion] = useState(0);
  const [step1DraftTopic, setStep1DraftTopic] = useState('');
  const [selectedStoryArtworkUrl, setSelectedStoryArtworkUrl] = useState<string | null>(null);
  const [step1EmptyError, setStep1EmptyError] = useState(false);
  const [step1EmptyErrorVersion, setStep1EmptyErrorVersion] = useState(0);
  const wizardScrollRef = useRef<HTMLElement | null>(null);
  const syncedStep1IdeaRef = useRef<string>('');
  const [isHamburgerOpen, setIsHamburgerOpen] = useState(false);
  const [previewSection, setPreviewSection] = useState<PreviewSection>('home');
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [isPreviewMoreOpen, setIsPreviewMoreOpen] = useState(false);
  const [externalIdea, setExternalIdea] = useState<{
    text: string;
    version: number;
    styleLabel?: string;
  } | null>(null);
  const [isSignInModalOpen, setIsSignInModalOpen] = useState(false);
  const [isFreePassModalOpen, setIsFreePassModalOpen] = useState(false);
  const [signInModalMode, setSignInModalMode] = useState<'default' | 'free-pass' | 'try-free' | 'export-mp4'>('default');
  const pendingExportAfterSignInRef = useRef(false);
  const [isSceneDrawerOpen, setIsSceneDrawerOpen] = useState(false);
  const [selectedTransformTemplateId, setSelectedTransformTemplateId] =
    useState<TransformTemplateId>('none');
  const [editingSeries, setEditingSeries] = useState<SavedSeriesRecord | null>(null);
  const [seriesVersion, setSeriesVersion] = useState(0);
  const [babyStepsConfig, setBabyStepsConfig] = useState<BabyStepsLaunchConfig | null>(null);
  const [guestShowAdvancedStudio, setGuestShowAdvancedStudio] = useState<boolean>(() => {
    if (
      typeof window !== 'undefined' &&
      (window.location.pathname === '/studio/autopilot' ||
        window.location.pathname === '/studio/autopilot/')
    ) {
      return true;
    }
    return false;
  });
  const [transformHandoff, setTransformHandoff] = useState<TransformHandoffData | null>(null);
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadUserSettings());

  // Showcase Video Switcher
  const [availableShowcases, setAvailableShowcases] = useState<ShowcaseItem[]>([]);
  const [selectedShowcaseId, setSelectedShowcaseId] = useState<string>('child-safety');

  // Firebase Auth & Cloud Subscriber Profile
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfileDoc | null>(null);
  const [serverOwnerUnlimited, setServerOwnerUnlimited] = useState<boolean>(false);
  const [availableVideoPasses, setAvailableVideoPasses] = useState<number>(0);
  // Server-ledger bonus credits (referral +50 / owner promo +100). Effective
  // balance = monthlyCredits + bonusCredits - creditsUsed everywhere below.
  const [bonusCredits, setBonusCredits] = useState<number>(0);

  const isVerifiedOwner = Boolean(
    authUser && authUser.emailVerified && isOwnerAdminEmail(authUser.email)
  );
  const ownerUnlimited = Boolean(isVerifiedOwner && serverOwnerUnlimited);
  const effectiveUserProfile = useMemo<UserProfileDoc | null>(
    () =>
      userProfile
        ? { ...userProfile, monthlyCredits: userProfile.monthlyCredits + bonusCredits }
        : null,
    [userProfile, bonusCredits]
  );
  const [freeTrialState, setFreeTrialState] = useState<FreeTrialState>({
    loaded: false,
    eligible: false,
    used: false,
  });
  const [isBuyingPass, setIsBuyingPass] = useState(false);
  const [foundingStatus, setFoundingStatus] = useState<FoundingCreatorStatus>(
    DEFAULT_FOUNDING_CREATOR_STATUS
  );
  const [isStartingFoundingCheckout, setIsStartingFoundingCheckout] = useState(false);
  const [passBanner, setPassBanner] = useState<{
    type: 'pending' | 'granted' | 'used' | 'info' | 'error';
    message: string;
  } | null>(null);
  const verifiedCheckoutRef = useRef<string | null>(null);
  const [pendingUnlockNotice, setPendingUnlockNotice] = useState<{
    type: 'rendering' | 'success' | 'error' | 'blocked' | 'waiting';
    message: string;
    pendingId?: string;
  } | null>(null);
  const pendingUnlockHandledRef = useRef<Set<string>>(new Set());
  const pendingUnlockInFlightRef = useRef<string | null>(null);
  const pendingUnlockRetryTimerRef = useRef<number | null>(null);
  const [activePreviewDraft, setActivePreviewDraft] = useState<InstantStoryPreview | null>(() =>
    loadPendingIdea()
  );

  // Modals
  const [isRenderModalOpen, setIsRenderModalOpen] = useState(false);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);
  const [isStoryModalOpen, setIsStoryModalOpen] = useState(false);
  const [downloadingMp4, setDownloadingMp4] = useState(false);
  const [isAiAssistantOpen, setIsAiAssistantOpen] = useState(false);
  const [isBrandLogoModalOpen, setIsBrandLogoModalOpen] = useState(false);
  const [guidedTopic, setGuidedTopic] = useState<string>('');
  const [isSubscriptionModalOpen, setIsSubscriptionModalOpen] = useState(false);
  const [isRewardCenterOpen, setIsRewardCenterOpen] = useState(false);
  const [subscriptionModalTier, setSubscriptionModalTier] = useState<PlanTier>('creator_daily');
  const [subscriptionModalNotice, setSubscriptionModalNotice] = useState<string | null>(null);
  const [lastAutoPostConfirmation, setLastAutoPostConfirmation] =
    useState<AutoPostConfirmation | null>(null);
  const generateFullVideoRef = useRef<
    | ((options?: {
        skipScenesAndVoiceover?: boolean;
        freeMissingMediaRerender?: boolean;
        jobOverride?: RenderJob;
        useFreeTrialOverride?: boolean;
        noCreditDeduction?: boolean;
        stayOnStep6?: boolean;
        openAutoPostWhenDone?: boolean;
      }) => Promise<boolean>)
    | null
  >(null);
  const pendingAutoPostAfterRenderRef = useRef<boolean>(false);
  const [autoPostState, setAutoPostState] = useState<{
    open: boolean;
    videoUrl: string;
    coverUrl: string;
  }>({ open: false, videoUrl: '', coverUrl: '' });

  // Last compiled MP4 URLs for quick auto-post & playback access (explicitly tracks sample demos vs real user renders)
  const [lastCompiled, setLastCompiled] = useState<{
    videoUrl: string;
    coverUrl: string;
    isSample?: boolean;
    sampleTitle?: string;
    jobId?: string;
  } | null>(null);
  const [compiledMediaCheck, setCompiledMediaCheck] = useState<{
    url: string;
    checking: boolean;
    available: boolean;
    sizeBytes?: number;
    reason?: string;
  }>({ url: '', checking: false, available: false });
  const [monitorMode, setMonitorMode] = useState<'remotion' | 'mp4'>('remotion');

  // Playback sync for CaptionsEditor & Step 5 auto-play video
  const playerRef = useRef<PlayerRef>(null);
  const step5PlayerWrapRef = useRef<HTMLDivElement>(null);
  useLocalizeRemotionPlayerAria(
    step5PlayerWrapRef,
    isEs,
    activeTab === 'scenes' && creatorStep === 5
  );
  const compiledVideoRef = useRef<HTMLVideoElement | null>(null);
  const [currentPlaybackSec, setCurrentPlaybackSec] = useState(0);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // One-click 3-stage full video generation pipeline (scenes -> voiceover -> MP4)
  const [isRunningPipeline, setIsRunningPipeline] = useState(false);
  const [pipelineProgress, setPipelineProgress] = useState<FullVideoPipelineProgress | null>(null);
  const [savedRenderedDrafts, setSavedRenderedDrafts] = useState<DraftProject[]>([]);
  const [savedUnrenderedDrafts, setSavedUnrenderedDrafts] = useState<DraftProject[]>([]);
  const [totalLibraryCount, setTotalLibraryCount] = useState<number>(0);
  const lastPipelineSkipRef = useRef(false);
  const pipelineAbortRef = useRef<AbortController | null>(null);

  // Toast notifications
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, type: 'success' | 'error' | 'info' = 'info') => {
      if (
        !auth.currentUser &&
        /missing or insufficient permissions|firebaseerror|permission[-_ ]?denied/i.test(message)
      ) {
        setSignInModalMode('try-free');
        setIsSignInModalOpen(true);
        return;
      }
      const cleanMessage = /missing or insufficient permissions|firebaseerror/i.test(message)
        ? 'Please sign in with Google to continue — your story stays saved.'
        : message;
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      setToast({ id: Date.now(), message: cleanMessage, type });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 4500);
    },
    []
  );

  const refreshUserProfile = useCallback(async (targetUser?: User | null) => {
    const active = targetUser !== undefined ? targetUser : auth.currentUser;
    if (!active) {
      setUserProfile(null);
      return;
    }
    try {
      const profile = await ensureUserProfile(active);
      setUserProfile(profile);
    } catch (err: any) {
      console.error('Profile sync failed:', err);
    }
  }, []);

  const openUpgradeModal = useCallback((tier: PlanTier = 'creator_daily') => {
    setSubscriptionModalTier(tier);
    setIsSubscriptionModalOpen(true);
  }, []);

  const handleOpenTransformSection = useCallback((templateId?: TransformTemplateId) => {
    if (templateId) {
      setSelectedTransformTemplateId(templateId);
    }
    setActiveTab('transform');
    window.setTimeout(() => {
      document
        .getElementById('transform-studio')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleOpenCreateSeriesWizard = useCallback((seriesToEdit: SavedSeriesRecord | null = null) => {
    setEditingSeries(seriesToEdit);
    setActiveTab('series');
    window.setTimeout(() => {
      document
        .getElementById('create-series-wizard')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleOpenDashboard = useCallback(() => {
    setActiveTab('dashboard');
    window.setTimeout(() => {
      document
        .getElementById('creator-dashboard')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, []);

  const handleLoadSeriesIntoStudio = useCallback(
    (draft: SeriesDraftState) => {
      const pack = getTemplatePackById(draft.nicheId);
      const artStyle = getWizardArtStyleById(draft.artStyleId);
      const captionCard = getWizardCaptionCardById(draft.captionStyleId);
      const musicPreset = getWizardMusicById(draft.musicId);
      const ideaText = draft.customIdea.trim() || pack.idea;

      const preview = buildInstantStoryPreview(ideaText, pack);

      const applyFreeEndCard = job.branding?.showEndCard !== false;
      const baseJob = buildRenderJobFromPreview(preview, job, applyFreeEndCard);

      const targetSec = parseInt(draft.duration, 10) || 30;
      const sceneCount = Math.max(1, baseJob.scenes.length);
      const perSceneSec = Math.max(3, Math.round((targetSec / sceneCount) * 10) / 10);

      const safeCustomMusicUrl =
        draft.musicId === 'custom_url' && /^https:\/\//i.test(draft.customMusicUrl.trim())
          ? draft.customMusicUrl.trim()
          : '';
      const resolvedMusicUrl =
        draft.musicId === 'none'
          ? ''
          : draft.musicId === 'custom_url'
          ? safeCustomMusicUrl
          : musicPreset.url;

      const configuredJob: RenderJob = {
        ...baseJob,
        title: draft.seriesName.trim() || baseJob.title,
        visualStylePreset: artStyle.label,
        scenes: baseJob.scenes.map((scene) => ({
          ...scene,
          durationSec: perSceneSec,
          transition: draft.glitchEffect ? 'whip-pan' : scene.transition,
          promptNotes: `${scene.promptNotes || ''} ${artStyle.promptSuffix}`.trim(),
        })),
        audio: {
          ...baseJob.audio,
          voiceName: draft.voice,
          backgroundMusicUrl: resolvedMusicUrl,
          musicVolume:
            draft.musicId === 'none'
              ? 0
              : draft.musicId === 'brilliant_symphony'
                ? 0.2
                : baseJob.audio.musicVolume || 0.2,
        },
        captions: {
          ...baseJob.captions,
          enabled: captionCard.mappedStyle !== 'none',
          captionsEnabled: captionCard.mappedStyle !== 'none',
          style: captionCard.mappedStyle,
          highlightColor: captionCard.highlightColor,
        },
      };

      setGuidedTopic(ideaText);
      setJob(configuredJob);
      setLastCompiled(null);
      setMonitorMode('remotion');
      setActiveTab('scenes');
      showToast(
        `Loaded "${configuredJob.title}" (${artStyle.label} · ${captionCard.label} · ${draft.voice}) into Studio!`,
        'success'
      );
    },
    [authUser, freeTrialState.eligible, job, showToast, userProfile?.planTier]
  );

  const refreshVideoPasses = useCallback(async (targetUser?: User | null) => {
    const active = targetUser !== undefined ? targetUser : auth.currentUser;
    if (!active) {
      setAvailableVideoPasses(0);
      return;
    }
    try {
      const summary = await fetchMyVideoPasses(active);
      setAvailableVideoPasses(summary.availableCount || 0);
    } catch {
      // Non-blocking if backend temporarily unavailable
    }
  }, []);

  const handleOpenCreateStoryWizard = useCallback((initialIdea?: string) => {
    const trimmed = (initialIdea || '').trim();
    const isLynxOrDefault =
      !trimmed || /lynx|leningrad|adopted the stray/i.test(trimmed);

    // Hero CTA ("Make My Free 60s Story Reel") strictly initializes duration to 60s
    // and pre-loads our bundled Leningrad Zoo Lynx & Stray Kitten story so Step 1 opens ready.
    setPreferredStoryLength('60s');
    setStoryLengthSyncVersion((v) => v + 1);
    setStep1EmptyError(false);

    if (isLynxOrDefault) {
      const lynxJob = buildDefaultLynx60sJob();
      setJob(lynxJob);
      // Do NOT treat the default preview strip's story as a filled user prompt —
      // keep Step 1 textarea strictly empty until the user types an idea or taps a card.
      setGuidedTopic('');
      setStep1DraftTopic('');
      setSelectedStoryArtworkUrl(null);
      setLastCompiled((prev) => (prev?.isSample ? null : prev));
      setMonitorMode('remotion');
    } else {
      setGuidedTopic(trimmed);
      setStep1DraftTopic(trimmed);
      setLastCompiled(null);
      setMonitorMode('remotion');
      setJob((prev) => {
        const withArtwork = ensureJobPreviewArtwork(prev);
        const targetCount = 10;
        const perSceneSec = 6;
        const nextScenes = Array.from({ length: targetCount }, (_, idx) => {
          const base = withArtwork.scenes[idx % withArtwork.scenes.length];
          return {
            ...base,
            id: withArtwork.scenes[idx]?.id || `sc-60s-${idx + 1}`,
            durationSec: perSceneSec,
          };
        });
        return {
          ...withArtwork,
          scenes: nextScenes,
        };
      });
    }

    setPreviewSection('home');
    setIsPreviewMoreOpen(false);
    setBabyStepsConfig(null);
    setGuestShowAdvancedStudio(true);
    setActiveTab('scenes');
    setCreatorStep(1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    window.setTimeout(() => {
      const promptEl = document.querySelector<HTMLTextAreaElement | HTMLInputElement>(
        '[data-testid="creator-step-1"] textarea, [data-testid="creator-step-1"] input[type="text"]'
      );
      promptEl?.focus({ preventScroll: true });
    }, 120);
  }, []);

  const handleStartBabySteps = useCallback((config: BabyStepsLaunchConfig) => {
    if (authUser) {
      handleOpenCreateStoryWizard(config.initialIdea);
      return;
    }
    setBabyStepsConfig(config);
    window.setTimeout(() => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }, 30);
  }, [authUser, handleOpenCreateStoryWizard]);

  const saveGuestUnlockSnapshot = useCallback(
    (input: {
      source: PendingUnlockRenderState['source'];
      preview: InstantStoryPreview;
      wizard: PendingUnlockRenderState['wizard'];
      job: RenderJob;
    }) => {
      savePendingIdea(input.preview);
      const pending = createPendingUnlockRenderState({
        ...input,
        imageGenProvider: userSettings.imageGenProvider,
      });
      savePendingUnlockRender(pending);
      return pending;
    },
    [userSettings.imageGenProvider]
  );

  /**
   * Sign in for the guest unlock card. The caller saves the exact wizard
   * snapshot first, so popup, redirect, and email/password all resume into
   * the same auto-render path. Returns null only when redirect navigation
   * has started.
   */
  const signInForGuestUnlock = useCallback(
    async (
      unlockAuth:
        | { method: 'google' | 'apple' }
        | ({ method: 'email' } & GuestUnlockEmailCredentials)
        | undefined
    ): Promise<User | null> => {
      const method = unlockAuth || { method: 'google' as const };
      const providerLabel = method.method === 'apple' ? 'Apple' : method.method === 'google' ? 'Google' : 'Email';
      if (method.method === 'apple' && !ENABLE_APPLE_SIGNIN) {
        throw new Error('Apple sign-in is not available yet. Continue with Google to unlock your free video.');
      }
      try {
        if (method.method !== 'email' && shouldUseRedirectForOAuth()) {
          // iOS Safari and IG/TikTok in-app browsers: redirect is more
          // reliable than popup. Snapshot was saved by caller first.
          if (method.method === 'apple') await signInWithAppleRedirect();
          else await signInWithGoogleRedirect();
          return null;
        }
        const cred =
          method.method === 'email'
            ? await signInOrCreateWithEmailPassword(method.email, method.password, method.mode)
            : method.method === 'apple'
              ? await signInWithApple()
              : await signInWithGoogle();
        logSignupOnceForUser(cred.user);
        await Promise.all([
          refreshUserProfile(cred.user),
          refreshVideoPasses(cred.user),
        ]);
        return cred.user;
      } catch (err: any) {
        if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') {
          return null;
        }
        if (method.method !== 'email' && isOAuthPopupBlockedError(err)) {
          showToast(
            `${providerLabel} popup was blocked — continuing with ${providerLabel} redirect. Your exact video choices are saved.`,
            'info'
          );
          if (method.method === 'apple') await signInWithAppleRedirect();
          else await signInWithGoogleRedirect();
          return null;
        }
        throw new Error(friendlyAuthError(err, providerLabel));
      }
    },
    [refreshUserProfile, refreshVideoPasses, showToast]
  );

  const handleBabyStepsSave = useCallback(
    async (payload: BabyStepsSavePayload) => {
      if (payload.mode === 'story' && payload.preview) {
        const artStyle = getWizardArtStyleById(payload.artStyleId);
        const captionCard = getWizardCaptionCardById(payload.captionStyleId);
        const musicPreset = getWizardMusicById(payload.musicId);
        const applyFreeEndCard = job.branding?.showEndCard !== false;
        const baseJob = buildRenderJobFromPreview(
          payload.preview,
          job,
          applyFreeEndCard
        );
        const configuredJob: RenderJob = {
          ...baseJob,
          visualStylePreset: artStyle.label,
          scenes: baseJob.scenes.map((scene) => ({
            ...scene,
            promptNotes: `${scene.promptNotes || ''} ${artStyle.promptSuffix}`.trim(),
          })),
          audio: {
            ...baseJob.audio,
            voiceName: payload.voice,
            backgroundMusicUrl: payload.musicId === 'none' ? '' : musicPreset.url,
            musicVolume:
              payload.musicId === 'none'
                ? 0
                : payload.musicId === 'brilliant_symphony'
                  ? 0.2
                  : baseJob.audio.musicVolume || 0.2,
          },
          captions: {
            ...baseJob.captions,
            enabled: captionCard.mappedStyle !== 'none',
            captionsEnabled: captionCard.mappedStyle !== 'none',
            style: captionCard.mappedStyle,
            highlightColor: captionCard.highlightColor,
          },
        };
        setGuidedTopic(payload.preview.idea);
        setJob(configuredJob);
        setLastCompiled(null);
        setMonitorMode('remotion');

        if (!authUser) {
          // Save the exact wizard state before any auth navigation. The
          // resume effect restores it and starts rendering once after
          // Google popup, Google redirect, or email/password sign-in.
          saveGuestUnlockSnapshot({
            source: 'guest_baby_steps',
            preview: payload.preview,
            wizard: {
              artStyleId: payload.artStyleId,
              voice: payload.voice,
              captionStyleId: payload.captionStyleId,
              musicId: payload.musicId,
              packId: payload.preview.packId,
            },
            job: configuredJob,
          });
          const signedInUser = await signInForGuestUnlock(payload.unlockAuth);
          if (!signedInUser) return; // Google redirect navigation started.
          setBabyStepsConfig(null);
          setGuestShowAdvancedStudio(true);
          setActiveTab('scenes');
          setCreatorStep(5);
          showToast('Signed in! Rendering your free video now — no need to re-enter anything.', 'success');
          return;
        }
        setBabyStepsConfig(null);
        setActiveTab('scenes');
        setIsRenderModalOpen(true);
        return;
      }

      // Transform path: preserve template, uploaded media, prompt, captions & permission across signup (zero charge!)
      setSelectedTransformTemplateId(payload.transformTemplateId);
      setTransformHandoff({
        templateId: payload.transformTemplateId,
        uploadedMedia: payload.uploadedMedia,
        referenceImages: payload.referenceImages,
        characterLock: payload.characterLock,
        customPrompt: payload.customPrompt,
        captionsEnabled: payload.captionsEnabled,
        captionText: payload.captionText,
        hasPermission: payload.hasPermission,
      });

      if (!authUser) {
        const cred = await signInWithGoogle();
        logSignupOnceForUser(cred?.user);
        await refreshUserProfile(cred?.user);
        await refreshVideoPasses(cred?.user);
        showToast('Signed in! Your photo & template are ready in Transform.', 'success');
      }
      setBabyStepsConfig(null);
      setGuestShowAdvancedStudio(true);
      setActiveTab('transform');
    },
    [
      authUser,
      freeTrialState.eligible,
      job,
      refreshUserProfile,
      refreshVideoPasses,
      saveGuestUnlockSnapshot,
      showToast,
      signInForGuestUnlock,
      userProfile,
    ]
  );

  const refreshFreeTrialStatus = useCallback(async (targetUser?: User | null): Promise<FreeTrialState> => {
    const active = targetUser !== undefined ? targetUser : auth.currentUser;
    if (!active) {
      const signedOutState: FreeTrialState = { loaded: true, eligible: false, used: false };
      setFreeTrialState(signedOutState);
      return signedOutState;
    }
    try {
      const state = await fetchFreeTrialStatus(active);
      setFreeTrialState(state);
      return state;
    } catch {
      const fallbackState: FreeTrialState = { loaded: true, eligible: false, used: false };
      setFreeTrialState(fallbackState);
      return fallbackState;
    }
  }, []);

  const handleTryFreeVideo = useCallback(async () => {
    logTryFreeClickOnce();
    const activeUser = auth.currentUser;
    if (!activeUser) {
      // Never surface raw Firebase permission errors to guests — open clean 1-Tap Google Sign-In modal.
      try {
        const pending = loadPendingIdea();
        if (pending) {
          saveGuestUnlockSnapshot({
            source: 'conversion_hero',
            preview: pending,
            wizard: { voice: pending.voice, packId: pending.packId },
            job: ensureJobPreviewArtwork(job),
          });
        }
      } catch {
        // Ignore storage errors
      }
      setSignInModalMode('try-free');
      setIsSignInModalOpen(true);
      return;
    }

    // A saved guest unlock resumes and auto-renders in the auth effect;
    // do not also open the generic render modal.
    if (loadPendingUnlockRender()) {
      setGuestShowAdvancedStudio(true);
      setActiveTab('scenes');
      setCreatorStep(5);
      return;
    }

    // Re-apply any saved guest preview so idea, scenes, voice & captions are never lost on signup
    const pending = loadPendingIdea();
    if (pending) {
      setGuidedTopic(pending.idea);
      setJob((prev) => buildRenderJobFromPreview(pending, prev, true));
    }

    const status = await refreshFreeTrialStatus(activeUser);
    if (status.used) {
      openPreviewTool('pricing');
      setPassBanner({
        type: 'info',
        message:
          'Your free 60s Story Reel trial has been used — choose a plan ($14.99 / $28.99 / $58.99) or Build a 40s True AI Video ($9.99) below.',
      });
      showToast('Your 1 free video trial has already been used. Pick a plan to keep creating!', 'info');
      return;
    }

    setJob((prev) => ({
      ...prev,
      branding: {
        showWatermark: false,
        watermarkText: '',
        showEndCard: true,
        endCardContext: 'free-trial',
        endCardVersion: 1,
      },
    }));
    logFreeVideoStartedOnce(job.jobId);
    setActiveTab('scenes');
    setIsRenderModalOpen(true);
    showToast(
      '1 free image-scene video ready! Up to 60s of clean scenes with motion, voiceover, captions & a silent 2s LoopReel end card.',
      'success'
    );
  }, [job, refreshFreeTrialStatus, saveGuestUnlockSnapshot, showToast]);

  const handleSyncPreviewToStudio = useCallback((preview: InstantStoryPreview) => {
    savePendingIdea(preview);
    setActivePreviewDraft(preview);
    setGuidedTopic(preview.idea);
    setJob((prev) => buildRenderJobFromPreview(preview, prev, true));
    setLastCompiled(null);
    setMonitorMode('remotion');
  }, []);

  const handleUsePreviewForFreeVideo = useCallback(
    async (
      preview: InstantStoryPreview,
      opts?: {
        skipTryFreeLog?: boolean;
        openAutoPostAfterRender?: boolean;
        unlockAuth?:
          | { method: 'google' | 'apple' }
          | ({ method: 'email' } & GuestUnlockEmailCredentials);
      }
    ) => {
      savePendingIdea(preview);
      setActivePreviewDraft(preview);
      setGuidedTopic(preview.idea);
      const previewJob = buildRenderJobFromPreview(preview, job, true);
      setJob(previewJob);

      const wantsAutoPost = Boolean(opts?.openAutoPostAfterRender);

      let activeUser = auth.currentUser;
      if (!activeUser) {
        if (!opts?.skipTryFreeLog) {
          logTryFreeClickOnce();
        }
        pendingAutoPostAfterRenderRef.current = wantsAutoPost;
        try {
          if (wantsAutoPost) {
            window.sessionStorage.setItem('loopreel_pending_autopost_v1', '1');
          } else {
            window.sessionStorage.removeItem('loopreel_pending_autopost_v1');
          }
        } catch {
          // ignore storage errors
        }
        saveGuestUnlockSnapshot({
          source: 'conversion_hero',
          preview,
          wizard: { voice: preview.voice, packId: preview.packId },
          job: previewJob,
        });
        const signedInUser = await signInForGuestUnlock(opts?.unlockAuth);
        if (!signedInUser) return; // Google redirect navigation started.
        activeUser = signedInUser;
        setGuestShowAdvancedStudio(true);
        setActiveTab('scenes');
        setCreatorStep(5);
        showToast('Signed in! Rendering your free video now — no need to re-enter anything.', 'success');
        return;
      }

      // Upload / Post ALWAYS opens the confirmation modal first without auto-rendering.
      // If a verified compiled MP4 already matches this story, attach it cleanly so Dispatch is ready.
      const normalizedJobTitle = (job.title || '').trim().toLowerCase();
      const normalizedPreviewTitle = (preview.title || '').trim().toLowerCase();
      const hasVerifiedCompiledMatch = Boolean(
        lastCompiled?.videoUrl &&
          !lastCompiled.isSample &&
          compiledMediaCheck.available &&
          compiledMediaCheck.url === lastCompiled.videoUrl &&
          (!normalizedPreviewTitle || normalizedJobTitle === normalizedPreviewTitle)
      );
      if (wantsAutoPost) {
        pendingAutoPostAfterRenderRef.current = false;
        setAutoPostState({
          open: true,
          videoUrl: hasVerifiedCompiledMatch ? lastCompiled!.videoUrl : '',
          coverUrl: hasVerifiedCompiledMatch ? lastCompiled!.coverUrl || '' : '',
        });
        return;
      }

      // Signed-in Download MP4 / Upload handoff:
      // 1) If free pass is already used (and no paid plan/pass/owner unlimited) -> open Pro & Credits modal right on screen (NO scroll to top).
      // 2) If 1 Free Video Pass is available (or paid/pass/owner) -> jump into Step 6 of 6 and immediately start real ffmpeg MP4 export.
      setGuidedTopic(preview.idea);
      setJob(previewJob);

      const status = await refreshFreeTrialStatus(activeUser);
      const hasPaidAccess =
        ownerUnlimited ||
        availableVideoPasses > 0 ||
        hasPaidOrPromoPlan(effectiveUserProfile);

      if (status.used && !hasPaidAccess) {
        pendingAutoPostAfterRenderRef.current = false;
        setSubscriptionModalNotice(
          'Your idea, scenes, voice & captions are saved! Pick a plan or pass to export your 1080×1920 MP4'
        );
        setSubscriptionModalTier('creator_daily');
        setIsSubscriptionModalOpen(true);
        return;
      }

      if (status.reserved) {
        pendingAutoPostAfterRenderRef.current = wantsAutoPost;
        setGuestShowAdvancedStudio(true);
        setActiveTab('scenes');
        setCreatorStep(6);
        showToast('Your free video is already rendering. Please wait for it to finish.', 'info');
        return;
      }

      pendingAutoPostAfterRenderRef.current = wantsAutoPost;
      try {
        if (wantsAutoPost) {
          window.sessionStorage.setItem('loopreel_pending_autopost_v1', '1');
        } else {
          window.sessionStorage.removeItem('loopreel_pending_autopost_v1');
        }
      } catch {
        // ignore storage errors
      }

      const useFreePassNow = !status.used && !ownerUnlimited;
      logFreeVideoStartedOnce(previewJob.jobId);
      setGuestShowAdvancedStudio(true);
      setActiveTab('scenes');
      setCreatorStep(6);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      if (generateFullVideoRef.current) {
        void generateFullVideoRef.current({
          jobOverride: previewJob,
          useFreeTrialOverride: useFreePassNow,
          noCreditDeduction: useFreePassNow,
          stayOnStep6: true,
          openAutoPostWhenDone: wantsAutoPost,
        });
      } else {
        setIsRenderModalOpen(true);
      }
    },
    [
      availableVideoPasses,
      compiledMediaCheck.available,
      compiledMediaCheck.url,
      effectiveUserProfile,
      job,
      lastCompiled,
      ownerUnlimited,
      refreshFreeTrialStatus,
      saveGuestUnlockSnapshot,
      showToast,
      signInForGuestUnlock,
    ]
  );

  const handleFreeTrialCompleted = useCallback(
    async (info: { projectId: string; durationSec: number }) => {
      const activeUser = auth.currentUser;
      const recorded = activeUser
        ? await recordFreeTrialUsedInFirestore(activeUser, info)
        : { usedAtIso: new Date().toISOString() };
      clearPendingIdea();
      setFreeTrialState({
        loaded: true,
        eligible: false,
        used: true,
        usedAtIso: recorded.usedAtIso,
      });
      setPassBanner({
        type: 'info',
        message:
          'Free 60s Story Reel exported! Ready for more? Choose a plan ($14.99 / $28.99 / $58.99) or Build a 40s True AI Video ($9.99).',
      });
    },
    []
  );

  const handleBuySingleAiVideoPass = useCallback(async () => {
    let activeUser = auth.currentUser;
    if (!activeUser) {
      try {
        const cred = await signInWithGoogle();
        activeUser = cred.user;
        logSignupOnceForUser(activeUser);
        await refreshUserProfile(activeUser);
      } catch (err: any) {
        showToast(
          isEs
            ? `Inicia sesión para crear un Video IA Real de 40s ($9.99) (${err?.message || 'cancelado'}).`
            : `Please sign in to Build a 40s True AI Video ($9.99) (${err?.message || 'cancelled'}).`,
          'error'
        );
        return;
      }
    }
    setIsBuyingPass(true);
    setPassBanner({
      type: 'pending',
      message: isEs
        ? 'Abriendo pago seguro de Stripe — Video IA Real de 40s ($9.99)...'
        : 'Opening Stripe Checkout — Build a 40s True AI Video ($9.99)...',
    });
    try {
      const session = await startSingleAiVideoPassCheckout();
      window.location.href = session.url;
    } catch (err: any) {
      const msg =
        err?.message ||
        (isEs ? 'No se pudo abrir el pago seguro de Stripe.' : 'Unable to start Stripe Checkout.');
      setPassBanner({ type: 'error', message: msg });
      showToast(msg, 'error');
      setIsBuyingPass(false);
    }
  }, [isEs, refreshUserProfile, showToast]);

  const refreshFoundingStatus = useCallback(async () => {
    try {
      const next = await fetchFoundingCreatorStatus();
      setFoundingStatus(next);
      return next;
    } catch {
      return DEFAULT_FOUNDING_CREATOR_STATUS;
    }
  }, []);

  const handleClaimFoundingCreator = useCallback(async () => {
    if (foundingStatus.userAlreadyClaimed) {
      showToast(
        isEs
          ? 'Tu cuenta ya tiene activa la oferta de Creador Fundador.'
          : 'Your account already has an active Founding Creator offer claimed.',
        'info'
      );
      return;
    }
    if (foundingStatus.soldOut) {
      showToast(
        isEs
          ? 'Se agotaron los 100 lugares de Creador Fundador. Creator Daily regular cuesta $28.99/mes.'
          : 'All 100 Founding Creator spots have been claimed. Regular Creator Daily is $28.99/mo.',
        'info'
      );
      return;
    }
    const activeUid = auth.currentUser?.uid || authUser?.uid || undefined;
    setIsStartingFoundingCheckout(true);
    setPassBanner({
      type: 'pending',
      message: isEs
        ? 'Abriendo pago seguro de Stripe para Creador Fundador ($14.49 el primer mes, luego $28.99/mes · cancela cuando quieras)...'
        : 'Opening Stripe Checkout for Founding Creator ($14.49 first month, then $28.99/mo · cancel anytime)...',
    });
    try {
      const session = await startFoundingCreatorCheckout(activeUid);
      window.location.href = session.url;
    } catch (err: any) {
      const msg =
        err?.message ||
        (isEs
          ? 'No se pudo abrir el pago seguro de Stripe para Creador Fundador.'
          : 'Unable to start Founding Creator Checkout.');
      setPassBanner({ type: 'error', message: msg });
      showToast(msg, 'error');
      setIsStartingFoundingCheckout(false);
      void refreshFoundingStatus();
    }
  }, [authUser?.uid, foundingStatus.soldOut, foundingStatus.userAlreadyClaimed, isEs, refreshFoundingStatus, showToast]);

  const refreshOwnerEntitlements = useCallback(async (targetUser?: User | null) => {
    const active = targetUser !== undefined ? targetUser : auth.currentUser;
    if (!active) {
      setServerOwnerUnlimited(false);
      return;
    }
    try {
      const token = await active.getIdToken();
      const res = await fetch('/api/account/entitlements', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => null);
      setServerOwnerUnlimited(
        Boolean(res.ok && data?.success && data?.isOwner === true && data?.unlimitedCredits === true)
      );
      setBonusCredits(
        res.ok && typeof data?.bonusCredits === 'number' ? Math.max(0, data.bonusCredits) : 0
      );
    } catch {
      setServerOwnerUnlimited(false);
    }
  }, []);

  const handleDeductCredits = useCallback(
    async (credits: number): Promise<boolean> => {
      if (!authUser || credits <= 0) return false;
      if (ownerUnlimited) {
        // Owner account (abeelhafi83@gmail.com) has server-verified unlimited credits: never deduct balance
        return true;
      }
      if (!userProfile) return false;
      try {
        await recordUserCreditsUsed(authUser.uid, userProfile.creditsUsed + credits);
        await refreshUserProfile(authUser);
        return true;
      } catch (err: any) {
        console.error('Credit deduction failed:', err);
        return false;
      }
    },
    [authUser, ownerUnlimited, userProfile, refreshUserProfile]
  );

  // Subscribe to Firebase Auth readiness
  useEffect(() => {
    // Check if visitor arrived from social bio with ?subscribe=1 or ?vip=1
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('subscribe') === '1' || params.get('subscribe') === 'true' || params.get('vip') === '1' || params.get('plan') === 'vip') {
        setIsSubscriptionModalOpen(true);
      }
    }

    // Capture ?ref=<userId> before sign-in so referral attribution survives
    // the Google sign-in redirect; claimed server-side after auth below.
    captureReferralFromUrl();

    // Log one lightweight page_visit per browser session for the Owner Activity Dashboard
    logSessionVisitOnce();

    // Purchase is never tracked from URL parameters. Post-checkout
    // verification below asks the server to fetch the Stripe session and
    // only then fires Meta Pixel with the server-confirmed value/eventID.

    // Wait for Firebase auth persistence initialization before inspecting
    // redirect sign-in state so reloads preserve the signed-in session.
    void (async () => {
      try {
        await authPersistenceReady;
        const cred = await getOAuthRedirectSignInResult();
        if (cred?.user) logSignupOnceForUser(cred.user);
      } catch (err) {
        showToast(friendlyAuthError(err), 'error');
      }
    })();

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      setAuthReady(true);
      if (u) {
        markCurrentDeviceAsOwner(u.email);
        logSignupOnceForUser(u);
        const pendingUnlock = loadPendingUnlockRender();
        const isFreshPendingUnlock = Boolean(
          pendingUnlock &&
            typeof pendingUnlock.createdAtMs === 'number' &&
            Date.now() - pendingUnlock.createdAtMs < 15 * 60 * 1000
        );
        const pending = isFreshPendingUnlock ? null : loadPendingIdea();
        if (pendingUnlock && isFreshPendingUnlock) {
          setGuidedTopic(pendingUnlock.preview.idea);
          setJob(pendingUnlock.job);
          setBabyStepsConfig(null);
          setGuestShowAdvancedStudio(true);
          setActiveTab('scenes');
          setCreatorStep(5);
        } else if (pending) {
          setGuidedTopic(pending.idea);
          setJob((prev) => buildRenderJobFromPreview(pending, prev, true));
          setIncomingIdeaVersion((v) => v + 1);
        }
        await Promise.all([
          refreshUserProfile(u),
          refreshOwnerEntitlements(u),
          refreshVideoPasses(u),
          refreshFreeTrialStatus(u),
          refreshFoundingStatus(),
        ]);
        // Attribute a stored referral link now that identity is verified.
        // Reward still requires free-trial completion (server-enforced).
        void claimStoredReferral(u);
        // Auto-resume Step 6 MP4 export after guest completes Google Sign-In (popup or redirect).
        let shouldResumeExport = pendingExportAfterSignInRef.current;
        try {
          if (window.sessionStorage.getItem('loopreel_pending_export_mp4_v1') === '1') {
            shouldResumeExport = true;
            window.sessionStorage.removeItem('loopreel_pending_export_mp4_v1');
          }
        } catch {
          // ignore storage errors
        }
        if (shouldResumeExport) {
          pendingExportAfterSignInRef.current = false;
          setGuestShowAdvancedStudio(true);
          setActiveTab('scenes');
          setCreatorStep(6);
          window.setTimeout(() => {
            const btn = document.querySelector<HTMLButtonElement>(
              '[data-testid="unified-export-1080p-btn"]'
            );
            if (btn && !btn.disabled) {
              btn.click();
            } else {
              void generateFullVideoRef.current?.({
                stayOnStep6: true,
              });
            }
          }, 260);
        }
      } else {
        setUserProfile(null);
        setServerOwnerUnlimited(false);
        setBonusCredits(0);
        setAvailableVideoPasses(0);
        setFreeTrialState({ loaded: true, eligible: false, used: false });
        setActiveTab((prev) =>
          prev === 'owner' || prev === 'connections' || prev === 'autopilot' ? 'scenes' : prev
        );
        void refreshFoundingStatus();
      }
    });
    return unsubscribe;
  }, [
    refreshUserProfile,
    refreshOwnerEntitlements,
    refreshVideoPasses,
    refreshFreeTrialStatus,
    refreshFoundingStatus,
    showToast,
  ]);

  // Verify returning $9.99 Single True AI Video Pass Stripe Checkout session
  useEffect(() => {
    if (!authReady || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const plan = params.get('plan');
    const sessionId = params.get('session_id') || '';

    const recordVerifiedPurchase = (purchase?: VerifiedPurchaseConfirmation | null) => {
      if (!purchase) return;
      trackVerifiedPurchase(purchase, { isOwner: isVerifiedOwner });
      if (purchase.shouldTrackPixel) {
        logPurchaseActivityOnce(purchase.eventId, {
          amountUsd: purchase.value,
          planName: purchase.planName,
        });
      }
    };
    const cleanCheckoutParams = () => {
      params.delete('session_id');
      params.delete('amount');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
    };

    if (payment === 'cancelled' && (plan === 'single_video' || plan === 'ai_video')) {
      setPassBanner({
        type: 'info',
        message: 'Checkout cancelled — you were not charged.',
      });
      setActiveTab('pricing');
      params.delete('payment');
      params.delete('plan');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
      return;
    }

    if (payment === 'cancelled' && plan === 'founding_creator') {
      setPassBanner({
        type: 'info',
        message: 'Founding Creator checkout cancelled — you were not charged and no spot was used.',
      });
      setActiveTab('pricing');
      params.delete('payment');
      params.delete('plan');
      const nextUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}`;
      window.history.replaceState({}, '', nextUrl);
      return;
    }

    if (
      payment === 'success' &&
      plan === 'founding_creator' &&
      sessionId.startsWith('cs_') &&
      verifiedCheckoutRef.current !== sessionId
    ) {
      if (!authUser) {
        setPassBanner({
          type: 'pending',
          message:
            'Founding Creator payment completed! Sign in with the Google account you used to activate Creator Daily (150 credits/mo).',
        });
        setActiveTab('pricing');
        return;
      }
      verifiedCheckoutRef.current = sessionId;
      setActiveTab('pricing');
      setPassBanner({
        type: 'pending',
        message:
          'Payment pending confirmation — verifying your Founding Creator subscription ($14.49 first month)...',
      });
      verifyFoundingCreatorCheckoutSession(sessionId)
        .then(async (res) => {
          setFoundingStatus((prev) => ({
            ...prev,
            maxSpots: res.maxSpots,
            claimedSpots: res.claimedSpots,
            remainingSpots: res.remainingSpots,
            soldOut: res.soldOut,
            userAlreadyClaimed: res.status === 'claimed' ? true : prev.userAlreadyClaimed,
          }));
          recordVerifiedPurchase(res.purchase);
          if (res.status === 'claimed') {
            await updateUserPlanTier(authUser.uid, 'creator_daily', 'founding').catch(() => {});
            await refreshUserProfile(authUser);
            const msg = `Welcome, Founding Creator! Creator Daily (150 credits/mo) is now active (${res.remainingSpots} of ${res.maxSpots} founding spots left).`;
            setPassBanner({ type: 'granted', message: msg });
            showToast(msg, 'success');
          } else if (res.status === 'pending') {
            setPassBanner({
              type: 'pending',
              message:
                'Payment pending — Stripe is still finalizing your Founding Creator subscription. It will activate automatically once confirmed.',
            });
          } else if (res.status === 'sold_out') {
            setPassBanner({
              type: 'info',
              message:
                'All 100 Founding Creator spots have been claimed. Please contact support@tryloopreel.com if you were charged.',
            });
          }
          cleanCheckoutParams();
        })
        .catch((err: any) => {
          verifiedCheckoutRef.current = null;
          setPassBanner({
            type: 'error',
            message:
              err?.message ||
              'Could not confirm your Founding Creator session yet. Refresh in a moment.',
          });
        });
      return;
    }

    if (
      payment === 'success' &&
      (plan === 'single_video' || plan === 'ai_video') &&
      sessionId.startsWith('cs_') &&
      verifiedCheckoutRef.current !== sessionId
    ) {
      if (!authUser) {
        setPassBanner({
          type: 'pending',
          message: isEs
            ? '¡Pago completado! Inicia sesión con la cuenta de Google que usaste para activar tu pase.'
            : 'Payment completed! Sign in with the Google account you used so we can activate your pass.',
        });
        setActiveTab('pricing');
        return;
      }
      verifiedCheckoutRef.current = sessionId;
      setActiveTab('pricing');
      setPassBanner({
        type: 'pending',
        message: isEs
          ? 'Pago pendiente de confirmación — verificando tu compra de Video IA Real de 40s ($9.99)...'
          : 'Payment pending confirmation — verifying your Build a 40s True AI Video ($9.99) purchase...',
      });
      verifySingleAiVideoCheckoutSession(authUser, sessionId)
        .then((res) => {
          setAvailableVideoPasses(res.availableCount || 0);
          recordVerifiedPurchase(res.purchase);
          if (res.status === 'granted') {
            const msg = isEs
              ? `¡Pase activado! Tienes ${res.availableCount} ${
                  res.availableCount === 1 ? 'pase' : 'pases'
                } de Video IA Real listos (0 créditos al usarlo).`
              : `Pass granted! You have ${res.availableCount} Single True AI Video ${
                  res.availableCount === 1 ? 'Pass' : 'Passes'
                } ready (0 credits charged when used).`;
            setPassBanner({ type: 'granted', message: msg });
            showToast(msg, 'success');
          } else if (res.status === 'pending') {
            setPassBanner({
              type: 'pending',
              message: isEs
                ? 'Pago pendiente — Stripe aún está finalizando tu pago. Tu pase aparecerá automáticamente al confirmarse.'
                : 'Payment pending — Stripe is still finalizing your payment. Your pass will appear automatically once confirmed.',
            });
          }
          cleanCheckoutParams();
        })
        .catch((err: any) => {
          verifiedCheckoutRef.current = null;
          setPassBanner({
            type: 'error',
            message:
              err?.message ||
              (isEs
                ? 'Aún no se pudo confirmar tu sesión de pago. Actualiza en un momento.'
                : 'Could not confirm your payment session yet. Refresh in a moment.'),
          });
        });
      return;
    }

    // Regular plans / Stripe Payment Links: verify generically on the
    // server. No amount or plan is trusted from the URL.
    if (
      payment === 'success' &&
      sessionId.startsWith('cs_') &&
      verifiedCheckoutRef.current !== sessionId
    ) {
      if (!authUser) {
        setPassBanner({
          type: 'pending',
          message:
            'Payment completed! Sign in with the account you used so we can verify and activate your plan.',
        });
        setActiveTab('pricing');
        return;
      }
      verifiedCheckoutRef.current = sessionId;
      setActiveTab('pricing');
      setPassBanner({
        type: 'pending',
        message: 'Payment pending confirmation — verifying your LoopReel purchase with Stripe...',
      });
      verifyGenericStripeCheckoutSession(authUser, sessionId)
        .then(async (res) => {
          recordVerifiedPurchase(res.purchase);
          if (res.status === 'paid' && res.purchase) {
            if (res.purchase.planTier) {
              await updateUserPlanTier(authUser.uid, res.purchase.planTier, 'paid').catch(() => {});
              await refreshUserProfile(authUser);
            }
            const msg = `${res.purchase.planName} is active. Thank you for supporting LoopReel!`;
            setPassBanner({ type: 'granted', message: msg });
            showToast(msg, 'success');
          } else if (res.status === 'pending') {
            setPassBanner({
              type: 'pending',
              message:
                'Payment pending — Stripe is still finalizing your purchase. It will activate automatically once confirmed.',
            });
          } else {
            setPassBanner({
              type: 'info',
              message: 'Stripe did not confirm a paid LoopReel purchase for this session yet.',
            });
          }
          cleanCheckoutParams();
        })
        .catch((err: any) => {
          verifiedCheckoutRef.current = null;
          setPassBanner({
            type: 'error',
            message: err?.message || 'Could not confirm your payment session yet. Refresh in a moment.',
          });
        });
    }
  }, [authReady, authUser, isVerifiedOwner, refreshUserProfile, showToast]);

  // 1. Restore active project from IndexedDB or load latest compiled showcase MP4 from server
  useEffect(() => {
    let cancelled = false;

    const hydrate = async () => {
      try {
        const [saved, listRes, showcaseRes] = await Promise.all([
          loadActiveDraftAsync().catch(() => null),
          fetch('/api/showcase/list')
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
          fetch('/api/showcase/latest')
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);

        if (cancelled) return;

        if (Array.isArray(listRes?.showcases) && listRes.showcases.length > 0) {
          setAvailableShowcases(listRes.showcases);
        }

        const showcase = showcaseRes?.success ? showcaseRes.showcase : null;
        const pendingIdea = loadPendingIdea();

        const isPromoUrl = (url?: string | null) => {
          if (!url) return true;
          const lower = url.toLowerCase();
          return lower.includes('/assets/promo/') || lower.includes('loopreel_promo');
        };

        if (pendingIdea) {
          setGuidedTopic(pendingIdea.idea);
          setJob((prev) => buildRenderJobFromPreview(pendingIdea, saved?.job || prev, true));
          setLastCompiled(null);
          setMonitorMode('remotion');
        } else if (saved?.job) {
          setJob(ensureJobPreviewArtwork(saved.job));
          if (saved.lastRenderUrl && !isPromoUrl(saved.lastRenderUrl)) {
            if (!cancelled) {
              setLastCompiled({
                videoUrl: saved.lastRenderUrl,
                coverUrl: saved.lastCoverUrl || '',
                isSample: false,
                jobId: saved.job.jobId,
              });
              setMonitorMode('mp4');
            }
          } else {
            setLastCompiled(null);
            setMonitorMode('remotion');
          }
        } else if (showcase?.videoUrl) {
          if (showcase.id) {
            setSelectedShowcaseId(showcase.id);
          }
          if (showcase.job) {
            setJob(ensureJobPreviewArtwork(showcase.job));
          }
          // Explicitly flag server showcase videos as sample previews — never user output
          setLastCompiled({
            videoUrl: showcase.videoUrl,
            coverUrl: showcase.coverUrl || '',
            isSample: true,
            sampleTitle: showcase.title || showcase.label || 'Example Demo',
          });
          setMonitorMode('mp4');
        }
      } finally {
        if (!cancelled) setDraftHydrated(true);
      }
    };

    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSelectShowcase = (sc: ShowcaseItem) => {
    setSelectedShowcaseId(sc.id);
    const matchedCover = getVaultThumbnailForPreset(sc.id, sc.title);
    const nextCover = (sc.coverUrl && !/^https?:\/\//i.test(sc.coverUrl) ? sc.coverUrl : '') || matchedCover;
    setSelectedStoryArtworkUrl(nextCover);
    if (sc.job) {
      setJob(syncJobVisualArtwork(sc.job, nextCover));
    }
    if (sc.videoUrl) {
      setLastCompiled({
        videoUrl: sc.videoUrl,
        coverUrl: sc.coverUrl || '',
        isSample: true,
        sampleTitle: sc.title || sc.label || 'Example Demo',
      });
      setMonitorMode('mp4');
      const localizedTitle = localizeSampleShowcaseTitle(sc.label || sc.title, isEs);
      showToast(
        isEs
          ? `Se cargó la vista previa de ejemplo "${localizedTitle}" (solo demo — no se puede exportar como tu video).`
          : `Loaded sample preview "${sc.title}" (demo only — cannot be exported as your video).`,
        'info'
      );
    } else {
      const localizedTitle = localizeSampleShowcaseTitle(sc.label || sc.title, isEs);
      setLastCompiled(null);
      setMonitorMode('remotion');
      showToast(
        isEs
          ? `Se cargó la vista previa de "${localizedTitle}".`
          : `Loaded "${sc.title}" storyboard preview.`,
        'info'
      );
    }
  };

  // 2. Auto-save changes to IndexedDB (debounced so large base64 images save smoothly)
  useEffect(() => {
    if (!draftHydrated) return;
    const handle = window.setTimeout(() => {
      saveDraftAsync(job, job.title).catch(() => {});
    }, 350);
    return () => window.clearTimeout(handle);
  }, [job, draftHydrated]);

  const fps = job.fps || 30;
  const previewJobWithFallbackMedia = useMemo(
    () => ensureJobPreviewArtwork(job),
    [job]
  );
  const storyDurationSec = useMemo(
    () => Math.round(job.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 0), 0)),
    [job.scenes]
  );
  const totalDurationSec = useMemo(
    () =>
      outputDurationSec(
        job.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 3), 0),
        job.branding
      ),
    [job.scenes, job.branding]
  );
  const totalFrames = Math.max(30, Math.round(totalDurationSec * fps));

  const hasRealVoiceover = Boolean(
    job.audio?.voiceoverUrl &&
      (job.audio.voiceoverUrl.startsWith('/api/renders/') ||
        job.audio.voiceoverUrl.startsWith('data:audio/'))
  );

  const fullNarrationText = useMemo(() => {
    if (job.captions?.words?.length) {
      return job.captions.words.map((w) => w.word).join(' ');
    }
    return job.description || job.title;
  }, [job.captions?.words, job.description, job.title]);

  // Attach Remotion Player event listeners cleanly:
  // - Track playback timestamp for CaptionsEditor
  // - Only trigger Browser SpeechSynthesis preview if NO real generated WAV audio is attached
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;

    const onFrameUpdate = (e: { detail: { frame: number } }) => {
      setCurrentPlaybackSec(e.detail.frame / fps);
    };

    const onPlay = () => {
      if (!hasRealVoiceover && fullNarrationText.trim()) {
        speakNarration(fullNarrationText, 1.0);
      }
    };

    const onPauseOrEnd = () => {
      stopSpeech();
    };

    player.addEventListener('frameupdate', onFrameUpdate as any);
    player.addEventListener('play', onPlay);
    player.addEventListener('pause', onPauseOrEnd);
    player.addEventListener('ended', onPauseOrEnd);

    return () => {
      player.removeEventListener('frameupdate', onFrameUpdate as any);
      player.removeEventListener('play', onPlay);
      player.removeEventListener('pause', onPauseOrEnd);
      player.removeEventListener('ended', onPauseOrEnd);
      stopSpeech();
    };
  }, [fps, hasRealVoiceover, fullNarrationText]);

  const handleSelectSceneForPreview = (sceneIdx: number) => {
    let startSec = 0;
    for (let i = 0; i < sceneIdx; i++) {
      startSec += Number(job.scenes[i]?.durationSec) || 3;
    }
    const targetFrame = Math.min(totalFrames - 1, Math.round(startSec * fps));
    playerRef.current?.seekTo(targetFrame);
    setCurrentPlaybackSec(startSec);
  };

  const handleSeekToSec = (sec: number) => {
    const targetFrame = Math.min(totalFrames - 1, Math.max(0, Math.round(sec * fps)));
    playerRef.current?.seekTo(targetFrame);
    setCurrentPlaybackSec(sec);
  };

  const handleSaveSettings = (updated: UserSettings) => {
    setUserSettings(updated);
    saveUserSettings(updated);
  };

  const isPromoOrSampleUrl = useCallback((url?: string | null): boolean => {
    if (!url || !url.trim()) return true;
    const lower = url.toLowerCase();
    return lower.includes('/assets/promo/') || lower.includes('loopreel_promo');
  }, []);

  const hasUserCompiledMp4 = Boolean(
    lastCompiled?.videoUrl &&
      !lastCompiled.isSample &&
      !isPromoOrSampleUrl(lastCompiled.videoUrl) &&
      pipelineProgress?.stage !== 'error'
  );

  // Authoritative HEAD size > 0 verification before enabling Download / Export
  useEffect(() => {
    const url = lastCompiled?.videoUrl?.trim() || '';
    if (!url || lastCompiled?.isSample || isPromoOrSampleUrl(url)) {
      setCompiledMediaCheck({ url: '', checking: false, available: false });
      return;
    }

    let cancelled = false;
    setCompiledMediaCheck({ url, checking: true, available: false });
    void headCheckMp4(url).then((result) => {
      if (cancelled) return;
      const valid = Boolean(result.available) && (result.sizeBytes === undefined || result.sizeBytes > 0);
      setCompiledMediaCheck({
        url,
        checking: false,
        available: valid,
        sizeBytes: result.sizeBytes,
        reason: valid ? undefined : result.reason || MISSING_VIDEO_ERROR_MESSAGE,
      });
    });

    return () => {
      cancelled = true;
    };
  }, [lastCompiled?.videoUrl, lastCompiled?.isSample, isPromoOrSampleUrl]);

  const isCompiledMp4Checking = Boolean(
    hasUserCompiledMp4 &&
      (compiledMediaCheck.checking || compiledMediaCheck.url !== lastCompiled?.videoUrl)
  );
  const isCompiledMp4Verified = Boolean(
    hasUserCompiledMp4 &&
      !isCompiledMp4Checking &&
      compiledMediaCheck.url === lastCompiled?.videoUrl &&
      compiledMediaCheck.available
  );
  const isCompiledMp4Missing = Boolean(
    hasUserCompiledMp4 &&
      !isCompiledMp4Checking &&
      compiledMediaCheck.url === lastCompiled?.videoUrl &&
      !compiledMediaCheck.available
  );

  const exportBlockedReason = useMemo(() => {
    if (!authUser || isCompiledMp4Verified) return '';
    if (isCompiledMp4Checking) {
      return 'Verifying your compiled MP4 file (HEAD size > 0 check)...';
    }
    if (isCompiledMp4Missing) {
      return compiledMediaCheck.reason || MISSING_VIDEO_ERROR_MESSAGE;
    }
    if (pipelineProgress?.stage === 'error') {
      return `Render didn't complete: ${
        pipelineProgress.error || pipelineProgress.detail || 'Tap Generate Video to try again or choose a plan.'
      }`;
    }
    if (isRunningPipeline) {
      return 'Your video is still rendering. Export 1080p MP4 will unlock automatically once compilation finishes.';
    }
    if (lastCompiled?.isSample || (lastCompiled?.videoUrl && isPromoOrSampleUrl(lastCompiled.videoUrl))) {
      return `You are viewing a sample demo ("${
        lastCompiled?.sampleTitle || 'Example Video'
      }"), not a compiled video of your project. Generate your video first to unlock Export 1080p MP4.`;
    }
    return 'No newly compiled MP4 is ready yet. Complete generation in Step 4 or Step 5 to unlock Export 1080p MP4.';
  }, [
    authUser,
    compiledMediaCheck.reason,
    isCompiledMp4Checking,
    isCompiledMp4Missing,
    isCompiledMp4Verified,
    isPromoOrSampleUrl,
    isRunningPipeline,
    lastCompiled,
    pipelineProgress,
  ]);

  const handleRenderComplete = (
    res: {
      videoUrl: string;
      coverUrl: string;
      fileSizeMb?: number;
    },
    completedJob: RenderJob = job
  ) => {
    if (!res.videoUrl || isPromoOrSampleUrl(res.videoUrl)) {
      setLastCompiled(null);
      setMonitorMode('remotion');
      showToast('Render did not produce a valid user MP4 video. Sample promos cannot be used as output.', 'error');
      return;
    }
    setLastCompiled({
      videoUrl: res.videoUrl,
      coverUrl: res.coverUrl,
      isSample: false,
      jobId: completedJob.jobId,
    });
    setMonitorMode('mp4');
    updateDraftStatusAsync(completedJob.jobId, 'rendered', res).catch(() => {});
    void logActivityEvent('video_exported');
    trackExportVideo({
      duration_seconds: completedJob.scenes.reduce(
        (sum, scene) => sum + (Number(scene.durationSec) || 0),
        0
      ),
      resolution: '1080x1920',
    });
    const videoType = completedJob.scenes.some((s) => s.mediaType === 'video')
      ? 'true_animation'
      : 'image_scenes';
    void recordExportedVideoCost({
      projectId: completedJob.jobId,
      title: completedJob.title || 'Untitled Video',
      videoType,
      durationSec: completedJob.scenes.reduce(
        (sum, scene) => sum + (Number(scene.durationSec) || 0),
        0
      ),
      source: 'studio_export',
    });
    showToast(
      `Compiled real H.264 MP4 (${res.fileSizeMb ?? ''} MB) ready for download!`,
      'success'
    );
  };

  // Auto-play compiled 9:16 MP4 with voiceover audio & captions immediately on Step 5
  useEffect(() => {
    if (creatorStep !== 5 || monitorMode !== 'mp4' || !lastCompiled?.videoUrl || lastCompiled.isSample) {
      setAutoplayBlocked(false);
      return;
    }
    const videoEl = compiledVideoRef.current;
    if (!videoEl) return;

    videoEl.muted = false;
    videoEl.volume = 1.0;
    const playPromise = videoEl.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          setAutoplayBlocked(false);
        })
        .catch(() => {
          // Browser blocked unmuted autoplay — surface crisp 1-tap play button with sound
          setAutoplayBlocked(true);
        });
    }
  }, [creatorStep, monitorMode, lastCompiled?.videoUrl, lastCompiled?.isSample]);

  // One-click full video pipeline: 1/3 Creating scenes -> 2/3 Recording voiceover -> 3/3 Rendering MP4
  const handleGenerateFullVideo = async (options?: {
    skipScenesAndVoiceover?: boolean;
    freeMissingMediaRerender?: boolean;
    jobOverride?: RenderJob;
    useFreeTrialOverride?: boolean;
    noCreditDeduction?: boolean;
    stayOnStep6?: boolean;
    openAutoPostWhenDone?: boolean;
  }): Promise<boolean> => {
    const activeUser = auth.currentUser || authUser;
    if (!activeUser) {
      try {
        const pending = loadPendingIdea();
        if (pending) {
          saveGuestUnlockSnapshot({
            source: 'conversion_hero',
            preview: pending,
            wizard: { voice: pending.voice, packId: pending.packId },
            job: ensureJobPreviewArtwork(options?.jobOverride || job),
          });
        }
      } catch {
        // Ignore storage errors
      }
      setSignInModalMode('export-mp4');
      setIsSignInModalOpen(true);
      return false;
    }
    if (isRunningPipeline) return false;
    if (options?.openAutoPostWhenDone) {
      pendingAutoPostAfterRenderRef.current = true;
    }

    const targetJob = options?.jobOverride || job;
    const skipScenesAndVoiceover = Boolean(options?.skipScenesAndVoiceover);
    const freeMissingMediaRerender = Boolean(options?.freeMissingMediaRerender);
    const hasTrueAiScenes = targetJob.scenes.some((s) =>
      Boolean(s.isTrueAiVideo || s.mediaType === 'video')
    );
    const hasPaidAccess =
      ownerUnlimited ||
      availableVideoPasses > 0 ||
      hasPaidOrPromoPlan(effectiveUserProfile);
    const hasTrueAiAccess =
      ownerUnlimited ||
      availableVideoPasses > 0 ||
      canUseAiVideoAnimation(effectiveUserProfile?.planTier);

    if (!freeMissingMediaRerender && !options?.noCreditDeduction) {
      if (freeTrialState.used && !hasPaidAccess) {
        pendingAutoPostAfterRenderRef.current = false;
        setPipelineProgress(null);
        setSubscriptionModalNotice(
          isEs
            ? 'Ya usaste tu 1 video gratis. Elige un plan o pase para generar y descargar tu MP4 1080×1920.'
            : 'Your 1 free video pass is already used — pick a plan or pass to generate & export your 1080×1920 MP4.'
        );
        setSubscriptionModalTier('creator_daily');
        setIsSubscriptionModalOpen(true);
        return false;
      }
      if (hasTrueAiScenes && !hasTrueAiAccess) {
        pendingAutoPostAfterRenderRef.current = false;
        setPipelineProgress(null);
        setSubscriptionModalNotice(
          isEs
            ? 'El Video IA Real requiere un plan o pase de 40s ($9.99), o cambia el Paso 3 a Imagen + Movimiento Gratis.'
            : 'True AI Video requires a plan or 40s True AI Pass ($9.99) — or switch Step 3 back to Free Image + Motion.'
        );
        setSubscriptionModalTier('creator_daily');
        setIsSubscriptionModalOpen(true);
        return false;
      }
    }
    lastPipelineSkipRef.current = skipScenesAndVoiceover;
    // Clear any previous/sample compiled MP4 so a failed render NEVER falls back to playing or exporting a demo video
    setLastCompiled(null);
    setCompiledMediaCheck({ url: '', checking: false, available: false });
    setMonitorMode('remotion');
    setAutoplayBlocked(false);
    setIsRunningPipeline(true);
    setPipelineProgress({
      stage: skipScenesAndVoiceover ? 'render' : 'scenes',
      stageIndex: skipScenesAndVoiceover ? 3 : 1,
      stageLabel: skipScenesAndVoiceover ? '3/3 Rendering MP4...' : '1/3 Creating scenes...',
      detail: freeMissingMediaRerender
        ? 'Re-rendering missing MP4 for FREE (0 extra credits deducted)...'
        : skipScenesAndVoiceover
        ? 'Re-compiling your updated scenes with camera motion & voiceover...'
        : 'Starting full 9:16 video pipeline (scenes + voiceover + captions -> MP4)...',
      percent: skipScenesAndVoiceover ? 66 : 4,
    });

    pipelineAbortRef.current?.abort();
    const controller = new AbortController();
    pipelineAbortRef.current = controller;

    const useFreeTrial =
      options?.useFreeTrialOverride ??
      (ownerUnlimited || freeMissingMediaRerender ? false : freeTrialState.eligible);
    try {
      const result = await runFullVideoPipeline({
        job: targetJob,
        userSettings,
        useFreeTrial,
        freeMissingMediaRerender,
        skipScenesAndVoiceover,
        signal: controller.signal,
        onJobUpdate: (updated) => {
          setJob(updated);
        },
        onProgress: (p) => {
          setPipelineProgress(p);
        },
        onDeductCredits:
          freeMissingMediaRerender || useFreeTrial || options?.noCreditDeduction
            ? async () => true
            : handleDeductCredits,
      });

      if (!result?.videoUrl || isPromoOrSampleUrl(result.videoUrl)) {
        throw new Error(
          'QUOTA_OR_PLAN_REQUIRED: Pick a plan or pass to generate your 1080×1920 MP4.'
        );
      }

      setJob(result.job);
      if (result.freeTrialUsed && useFreeTrial && !freeMissingMediaRerender) {
        handleFreeTrialCompleted({
          projectId: result.job.jobId,
          durationSec: result.job.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 3), 0),
        });
      }
      setCompiledMediaCheck({
        url: result.videoUrl,
        checking: false,
        available: true,
        sizeBytes: result.fileSizeMb ? Math.round(result.fileSizeMb * 1024 * 1024) : undefined,
      });
      handleRenderComplete(
        {
          videoUrl: result.videoUrl,
          coverUrl: result.coverUrl,
          fileSizeMb: result.fileSizeMb,
        },
        result.job
      );

      if (freeMissingMediaRerender) {
        showToast('Re-rendered MP4 successfully — FREE (0 extra credits deducted)!', 'success');
      }

      // Automatically advance to Step 6 (when launched directly from Download MP4) or Step 5
      setAutoplayBlocked(false);
      setCreatorStep(options?.stayOnStep6 ? 6 : 5);
      window.scrollTo({ top: 0, behavior: 'smooth' });

      const storedAutoPost =
        typeof window !== 'undefined' &&
        window.sessionStorage.getItem('loopreel_pending_autopost_v1') === '1';
      const shouldOpenAutoPost =
        !controller.signal.aborted &&
        (pendingAutoPostAfterRenderRef.current || Boolean(options?.openAutoPostWhenDone) || storedAutoPost);
      pendingAutoPostAfterRenderRef.current = false;
      if (typeof window !== 'undefined') {
        try {
          window.sessionStorage.removeItem('loopreel_pending_autopost_v1');
        } catch {
          // ignore
        }
      }
      if (shouldOpenAutoPost) {
        setAutoPostState({
          open: true,
          videoUrl: result.videoUrl,
          coverUrl: result.coverUrl || '',
        });
      }
      return true;
    } catch (err: any) {
      if (controller.signal.aborted) {
        return false;
      }
      const msg = err?.message || 'Failed to generate video. Please try again.';
      const isPlanOrCreditBlock =
        /quota_or_plan_required|check your credits|not enough credits|insufficient credits|free trial.*used|free video.*used|pass required|upgrade required|true ai.*pass|missing or insufficient permissions|permission[-_ ]?denied/i.test(
          msg
        );
      // Guarantee no stale or promo sample video can play or be exported after failure
      setLastCompiled(null);
      setCompiledMediaCheck({ url: '', checking: false, available: false });
      setMonitorMode('remotion');
      if (isPlanOrCreditBlock) {
        setPipelineProgress(null);
        setSubscriptionModalNotice(
          isEs
            ? 'Tu historia está guardada. Elige un plan o pase para generar y descargar tu MP4 1080×1920.'
            : 'Your story is saved! Pick a plan or pass to generate & export your 1080×1920 MP4.'
        );
        setSubscriptionModalTier('creator_daily');
        setIsSubscriptionModalOpen(true);
        return false;
      }
      setPipelineProgress({
        stage: 'error',
        stageIndex: 1,
        stageLabel: 'Generation paused',
        detail: msg,
        percent: 0,
        error: msg,
      });
      showToast(msg, 'error');
      return false;
    } finally {
      if (pipelineAbortRef.current === controller) {
        pipelineAbortRef.current = null;
        setIsRunningPipeline(false);
      }
    }
  };
  generateFullVideoRef.current = handleGenerateFullVideo;

  /**
   * Guest PreviewCreated resume: restore the exact saved wizard state after
   * sign-in and immediately render once. Storage claim + in-memory handled
   * set + server free-trial reservation prevent duplicate renders/credits.
   */
  const resumePendingUnlock = useCallback(
    async (forceRetry = false) => {
      const user = auth.currentUser || authUser;
      if (!user) return;
      const pending = loadPendingUnlockRender();
      if (!pending) return;
      const handledKey = `${pending.id}:${user.uid}`;
      if (!forceRetry && pendingUnlockHandledRef.current.has(handledKey)) return;
      if (pendingUnlockInFlightRef.current === handledKey) return;
      pendingUnlockHandledRef.current.add(handledKey);
      pendingUnlockInFlightRef.current = handledKey;

      // Restore first, before any async checks, so the user sees their exact
      // title/script/scenes/voice/captions instead of a blank studio.
      setGuidedTopic(pending.preview.idea);
      setJob(pending.job);
      setBabyStepsConfig(null);
      setGuestShowAdvancedStudio(true);
      setActiveTab('scenes');
      setCreatorStep(5);
      setLastCompiled(null);
      setMonitorMode('remotion');

      try {
        if (pending.status === 'failed' && !forceRetry) {
          setPendingUnlockNotice({
            type: 'error',
            pendingId: pending.id,
            message: `“${pending.preview.title}” is saved exactly as you left it. The last render did not finish — tap Retry Render when ready. No credits were deducted for the free attempt.`,
          });
          return;
        }
        if (pending.status === 'blocked_free_trial_used' && !forceRetry) {
          setPendingUnlockNotice({
            type: 'blocked',
            pendingId: pending.id,
            message: `“${pending.preview.title}” is saved, but this account already used its free 60s Story Reel. Choose a plan or Build a 40s True AI Video ($9.99).`,
          });
          return;
        }

        const [trialStatus, entitlement] = await Promise.all([
          refreshFreeTrialStatus(user),
          (async () => {
            try {
              const token = await user.getIdToken();
              const res = await fetch('/api/account/entitlements', {
                headers: { Authorization: `Bearer ${token}` },
              });
              const data = await res.json().catch(() => null);
              const unlimited = Boolean(
                res.ok && data?.success && data?.isOwner === true && data?.unlimitedCredits === true
              );
              setServerOwnerUnlimited(unlimited);
              if (typeof data?.bonusCredits === 'number') {
                setBonusCredits(Math.max(0, data.bonusCredits));
              }
              return unlimited;
            } catch {
              return ownerUnlimited;
            }
          })(),
        ]);

        const decision = decidePendingUnlockRender(pending, {
          uid: user.uid,
          freeTrialEligible: trialStatus.eligible,
          freeTrialUsed: trialStatus.used,
          freeTrialReserved: trialStatus.reserved,
          ownerUnlimited: entitlement,
        });

        if (decision.action === 'wait') {
          setPendingUnlockNotice({
            type: 'waiting',
            pendingId: pending.id,
            message:
              decision.reason === 'free_trial_reserved'
                ? `“${pending.preview.title}” is saved and your free render is already in progress. We will check again automatically; do not start a second render.`
                : `“${pending.preview.title}” is saved and already rendering. Please wait for the MP4 to finish.`,
          });
          if (decision.reason === 'free_trial_reserved') {
            if (pendingUnlockRetryTimerRef.current) {
              window.clearTimeout(pendingUnlockRetryTimerRef.current);
            }
            pendingUnlockRetryTimerRef.current = window.setTimeout(() => {
              pendingUnlockHandledRef.current.delete(handledKey);
              void resumePendingUnlock(true);
            }, 20_000);
          }
          return;
        }

        if (decision.action === 'blocked') {
          if (decision.reason === 'free_trial_used') {
            updatePendingUnlockRender({
              id: pending.id,
              status: 'blocked_free_trial_used',
              claimedByUid: user.uid,
            });
          }
          const message =
            decision.reason === 'free_trial_used'
              ? `“${pending.preview.title}” is saved exactly as you left it, but this account already used its free 60s Story Reel. Choose a plan or Build a 40s True AI Video ($9.99).`
              : decision.reason === 'true_animation_not_free'
                ? `“${pending.preview.title}” is saved, but true AI animation is not included in the free first video. Choose a plan or pass, or switch scenes to AI Images + Motion.`
                : decision.reason === 'over_free_duration'
                  ? `“${pending.preview.title}” is saved, but it is over the 45-second free-video limit. Shorten it or choose a plan to render.`
                  : `“${pending.preview.title}” is saved, but it cannot auto-render on this account yet. Your choices have not been lost.`;
          setPendingUnlockNotice({ type: 'blocked', pendingId: pending.id, message });
          if (decision.reason === 'free_trial_used') {
            setSubscriptionModalNotice(
              'Your idea, scenes, voice & captions are saved! Pick a plan or pass to export your 1080×1920 MP4'
            );
            setSubscriptionModalTier('creator_daily');
            setIsSubscriptionModalOpen(true);
          }
          return;
        }

        if (decision.action !== 'render') return;

        const claim = claimPendingUnlockRender(pending.id, user.uid);
        if (!claim.claimed || !claim.state) {
          setPendingUnlockNotice({
            type: 'waiting',
            pendingId: pending.id,
            message: `“${pending.preview.title}” is saved and already rendering in another tab or attempt. Please wait for it to finish.`,
          });
          return;
        }

        setPendingUnlockNotice({
          type: 'rendering',
          pendingId: pending.id,
          message: `Rendering “${pending.preview.title}” now (${pending.preview.scenes.length} scenes, 1080×1920). Your script, style, voice, captions, and music were restored exactly.`,
        });
        logFreeVideoStartedOnce(claim.state.job.jobId);
        const rendered = await handleGenerateFullVideo({
          jobOverride: claim.state.job,
          useFreeTrialOverride: decision.useFreeTrial,
          noCreditDeduction: true,
        });

        if (rendered) {
          clearPendingUnlockRender(pending.id);
          clearPendingIdea();
          setPendingUnlockNotice({
            type: 'success',
            message: `Your free 1080p MP4 for “${pending.preview.title}” is ready to download.`,
          });
          setCreatorStep(6);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          updatePendingUnlockRender({
            id: pending.id,
            status: 'failed',
            claimedByUid: user.uid,
            lastError: 'Render did not complete; exact wizard state retained for retry.',
          });
          setPendingUnlockNotice({
            type: 'error',
            pendingId: pending.id,
            message: `“${pending.preview.title}” did not finish rendering, but every choice is still saved. Tap Retry Render — the free attempt will not deduct credits.`,
          });
        }
      } finally {
        if (pendingUnlockInFlightRef.current === handledKey) {
          pendingUnlockInFlightRef.current = null;
        }
      }
    },
    [authUser, handleGenerateFullVideo, ownerUnlimited, refreshFreeTrialStatus]
  );

  useEffect(() => {
    if (!authReady || !authUser) return;
    void resumePendingUnlock(false);
  }, [authReady, authUser, resumePendingUnlock]);

  const retryPendingUnlock = useCallback(() => {
    const pending = loadPendingUnlockRender();
    if (pending && authUser) {
      pendingUnlockHandledRef.current.delete(`${pending.id}:${authUser.uid}`);
    }
    void resumePendingUnlock(true);
  }, [authUser, resumePendingUnlock]);

  const dismissPendingUnlock = useCallback(() => {
    const pending = loadPendingUnlockRender();
    if (pending) clearPendingUnlockRender(pending.id);
    setPendingUnlockNotice(null);
  }, []);

  // Sync browser back/forward navigation for public routes like /hook-generator and /studio/autopilot
  useEffect(() => {
    const onPopState = () => {
      const nextPath = window.location.pathname || '/';
      setPathname(nextPath);
      if (nextPath === '/studio/autopilot' || nextPath === '/studio/autopilot/') {
        setActiveTab('autopilot');
        setGuestShowAdvancedStudio(true);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Hydrate direct internal links like /?pack=horror or /?offer=founding
  useEffect(() => {
    if (pathname !== '/' && pathname !== '') return;
    const params = new URLSearchParams(window.location.search);
    const packParam = params.get('pack');
    const offerParam = params.get('offer');
    const templateParam = (params.get('template') || '').trim().toLowerCase();
    let urlChanged = false;

    if (templateParam === 'lynx') {
      setPreviewSection('home');
      setGuestShowAdvancedStudio(false);
    }

    if (packParam) {
      const pack = getTemplatePackById(packParam);
      const instant = buildInstantStoryPreview(pack.idea, pack);
      savePendingIdea(instant);
      setGuidedTopic(instant.idea);
      setIncomingIdeaVersion((v) => v + 1);
      setActiveTab('scenes');
      params.delete('pack');
      urlChanged = true;
    }

    if (offerParam === 'founding') {
      setActiveTab('pricing');
      params.delete('offer');
      urlChanged = true;
    }

    if (urlChanged) {
      const qs = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${qs ? `?${qs}` : ''}`);
    }
  }, [pathname]);

  const navigateWithUtm = useCallback((targetPath: string) => {
    const currentParams = new URLSearchParams(window.location.search);
    const preserved = new URLSearchParams();
    for (const key of [
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'utm_term',
      'ref',
      'source',
    ]) {
      const val = currentParams.get(key);
      if (val) preserved.set(key, val);
    }
    const qs = preserved.toString();
    const nextUrl = `${targetPath}${qs ? `?${qs}` : ''}`;
    if (window.location.pathname !== targetPath || window.location.search !== (qs ? `?${qs}` : '')) {
      window.history.pushState({}, '', nextUrl);
    }
    setPathname(targetPath);
  }, []);

  const handleMakeVideoFromHook = useCallback(
    (hookText: string, packId?: TemplatePack['id']) => {
      logTryFreeClickOnce();
      const pack = getTemplatePackById(packId);
      const instant = buildInstantStoryPreview(hookText, pack);
      savePendingIdea(instant);
      setGuidedTopic(instant.idea);
      setJob((prev) => buildRenderJobFromPreview(instant, prev, true));
      setIncomingIdeaVersion((v) => v + 1);
      setActiveTab('scenes');
      logPreviewCreatedOnce();
      navigateWithUtm('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      showToast('Hook loaded into your free video idea box!', 'success');
    },
    [navigateWithUtm, showToast]
  );

  const handleOpenTemplatePackFromHookPage = useCallback(
    (packId: TemplatePack['id']) => {
      logTryFreeClickOnce();
      const pack = getTemplatePackById(packId);
      const instant = buildInstantStoryPreview(pack.idea, pack);
      savePendingIdea(instant);
      setGuidedTopic(instant.idea);
      setJob((prev) => buildRenderJobFromPreview(instant, prev, true));
      setIncomingIdeaVersion((v) => v + 1);
      setActiveTab('scenes');
      logPreviewCreatedOnce();
      navigateWithUtm('/');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [navigateWithUtm]
  );

  const handleOpenFoundingFromHookPage = useCallback(() => {
    setGuestShowAdvancedStudio(true);
    setActiveTab('pricing');
    navigateWithUtm('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigateWithUtm]);

  const handleHeaderFreeCtaFromHookPage = useCallback(() => {
    logTryFreeClickOnce();
    setActiveTab('scenes');
    navigateWithUtm('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigateWithUtm]);

  const handleNavigateHomeFromHookPage = useCallback(() => {
    navigateWithUtm('/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [navigateWithUtm]);

  const normalizedPathname = pathname.replace(/\/+$/, '').toLowerCase() || '/';
  const isHookGeneratorRoute = normalizedPathname === '/hook-generator';
  const isPrivacyRoute = normalizedPathname === '/privacy';
  const isTermsRoute = normalizedPathname === '/terms';

  const visualReadyCount = job.scenes.filter((s) => Boolean(s.mediaUrl)).length;

  const CREATOR_STEPS: { num: 1 | 2 | 3 | 4 | 5 | 6; label: string }[] = [
    { num: 1, label: wc.steps[0] },
    { num: 2, label: wc.steps[1] },
    { num: 3, label: wc.steps[2] },
    { num: 4, label: wc.steps[3] },
    { num: 5, label: wc.steps[4] },
    { num: 6, label: wc.steps[5] },
  ];

  const isInCreatorWizard =
    activeTab === 'scenes' || activeTab === 'audio' || activeTab === 'captions';
  const showCreatorWizardChrome = Boolean(
    previewSection === 'home' &&
      !(!authUser && babyStepsConfig) &&
      guestShowAdvancedStudio &&
      isInCreatorWizard
  );
  const activeStepMeta =
    CREATOR_STEPS.find((s) => s.num === creatorStep) || CREATOR_STEPS[0];

  const handleUnifiedExport1080p = async () => {
    if (!authUser) {
      pendingExportAfterSignInRef.current = true;
      try {
        window.sessionStorage.setItem('loopreel_pending_export_mp4_v1', '1');
      } catch {
        // ignore storage errors
      }
      try {
        const pending = activePreviewDraft || loadPendingIdea();
        if (pending) {
          saveGuestUnlockSnapshot({
            source: 'conversion_hero',
            preview: pending,
            wizard: { voice: pending.voice, packId: pending.packId },
            job: ensureJobPreviewArtwork(job),
          });
        }
      } catch {
        // ignore storage errors
      }
      setSignInModalMode('export-mp4');
      setIsSignInModalOpen(true);
      return;
    }
    if (!isCompiledMp4Verified || !lastCompiled?.videoUrl) {
      showToast(
        exportBlockedReason ||
          'No newly compiled MP4 is ready yet. Complete generation before exporting.',
        'error'
      );
      return;
    }
    setDownloadingMp4(true);
    try {
      const res = await downloadMediaFile(
        lastCompiled.videoUrl,
        DEFAULT_MP4_DOWNLOAD_FILENAME,
        { useDefaultLoopreelName: true }
      );
      const sizeStr = formatBytesCompact(res.sizeBytes || compiledMediaCheck.sizeBytes);
      showToast(
        `Downloading ${res.filename}${sizeStr ? ` (${sizeStr})` : ''}! If blocked on mobile, tap "Open Video" below.`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || MISSING_VIDEO_ERROR_MESSAGE;
      if (msg.toLowerCase().includes('missing') || msg.toLowerCase().includes('re-render')) {
        setCompiledMediaCheck({
          url: lastCompiled.videoUrl,
          checking: false,
          available: false,
          reason: MISSING_VIDEO_ERROR_MESSAGE,
        });
      }
      showToast(msg, 'error');
    } finally {
      setDownloadingMp4(false);
    }
  };

  const goToCreatorStep = useCallback(
    (nextStep: 1 | 2 | 3 | 4 | 5 | 6): boolean => {
      if (
        creatorStep === 1 &&
        nextStep > 1 &&
        !job.skitMode &&
        step1DraftTopic.trim().length < 3
      ) {
        setStep1EmptyError(true);
        setStep1EmptyErrorVersion((v) => v + 1);
        showToast(wc.emptyIdeaError, 'info');
        return false;
      }
      // Bind the entered idea before showing Steps 2-6: rebuild title,
      // script/captions and scenes from it and clear any stale default
      // (e.g. Lynx) preview/summary. No paid API — instant local preview.
      if (creatorStep === 1 && nextStep > 1 && !job.skitMode) {
        const idea = step1DraftTopic.trim();
        if (idea.length >= 3 && idea !== syncedStep1IdeaRef.current) {
          syncedStep1IdeaRef.current = idea;
          const preview = buildInstantStoryPreview(
            idea,
            getTemplatePackById('true_story')
          );
          const rebuilt = buildRenderJobFromPreview(preview, job, job.branding?.showEndCard !== false);
          setGuidedTopic(idea);
          setSelectedStoryArtworkUrl(null);
          setLastCompiled(null);
          setJob(
            ensureJobPreviewArtwork({
              ...rebuilt,
              // Keep the user's current style choice; default is polished 3D Animated Feature.
              viralStyleId: job.viralStyleId || 'modern-cartoon',
              visualStylePreset: job.visualStylePreset || '3D Animated Feature',
              storyFormat: 'default',
              audio: {
                ...rebuilt.audio,
                voiceName: job.audio.voiceName || rebuilt.audio.voiceName,
                backgroundMusicUrl:
                  job.audio.backgroundMusicUrl || BRILLIANT_SYMPHONY_PATH,
                musicVolume: job.audio.musicVolume ?? 0.2,
                voiceoverUrl: '',
              },
              captions: {
                ...rebuilt.captions,
                style: job.captions.style || 'purple-pill-karaoke',
                highlightColor: job.captions.highlightColor || '#9333EA',
              },
            })
          );
          savePendingIdea({
            ...preview,
            visualStylePreset: job.visualStylePreset || '3D Animated Feature',
          });
        }
      }
      setCreatorStep((prev) => {
        if (nextStep !== prev) {
          setStepDirection(nextStep > prev ? 'next' : 'prev');
        }
        return nextStep;
      });
      if (wizardScrollRef.current) {
        wizardScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
      return true;
    },
    [authUser, creatorStep, freeTrialState.eligible, job, step1DraftTopic, showToast, wc.emptyIdeaError]
  );

  useEffect(() => {
    if (!isSceneDrawerOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsSceneDrawerOpen(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isSceneDrawerOpen]);

  const handleApplyCinemaTrailer = useCallback(
    (prompt: string) => {
      const cinemaCover = getVaultThumbnailForPreset('cinema-trailer', prompt, 'apex-cinema', 'realism');
      setStep1DraftTopic(prompt);
      setGuidedTopic(prompt);
      setSelectedStoryArtworkUrl(cinemaCover);
      setStep1EmptyError(false);
      setLastCompiled(null);
      setMonitorMode('remotion');
      setJob((prev) => {
        const lastIdx = prev.scenes.length - 1;
        const updatedScenes = prev.scenes.map((scene, idx) => ({
          ...scene,
          mediaUrl: cinemaCover,
          mediaType: idx === 0 || idx === lastIdx ? ('video' as const) : ('image' as const),
          durationSec: idx === 0 || idx === lastIdx ? Math.max(5.0, scene.durationSec) : scene.durationSec,
        }));
        return {
          ...prev,
          title: 'Cinema Trailer Mode',
          skitMode: false,
          storyFormat: 'default',
          viralStyleId: 'realism',
          visualStylePreset: 'Hyper-Realistic 8K Cinema',
          audio: {
            ...prev.audio,
            voiceoverEnabled: true,
            voiceName: 'Charon',
          },
          captions: {
            ...prev.captions,
            enabled: true,
            captionsEnabled: true,
            style: 'purple-pill-karaoke',
            highlightColor: '#9333EA',
          },
          scenes: updatedScenes,
        };
      });
      showToast(
        'Cinema Trailer Mode ready: 8K Cinema · Deep Trailer Voice · Bold Captions · Live Motion Hook & Climax (25 cr/scene).',
        'success'
      );
    },
    [showToast]
  );

  const handleApplyViralSkit = useCallback(
    (template: ViralSkitTemplate) => {
      const isSilentSkit =
        template.category === 'silent-skit' ||
        (!template.voiceoverEnabled && !template.captionsEnabled);
      const isApexCinema = template.category === 'apex-cinema';
      const isAnimalHero =
        !isSilentSkit &&
        !isApexCinema &&
        (template.category === 'animal-hero' ||
          (template.artStyleId === '3d-pixar' && template.voiceoverEnabled));
      const isHumanStory = isNonPetHumanStory(template.title) || /stranger|grocer|grocery|note|handwritten|family|dad|mother|doctor|emergency/i.test(template.narrationScript || template.title || '');
      const styleLabel = isHumanStory
        ? 'Cinematic Realism'
        : isApexCinema
        ? '8K Photorealistic Cinema'
        : template.artStyleId === '3d-pixar'
        ? '3D Pixar'
        : template.artStyleId === 'viral-pets'
        ? 'Viral Pets'
        : template.artStyleId;
      const prefilledPrompt =
        isAnimalHero || isApexCinema
          ? template.narrationScript || template.hookLine || template.scenes[0]?.promptNotes || template.title
          : template.narrationScript || template.scenes[0]?.promptNotes || template.title;
      const templateCover = getVaultThumbnailForPreset(
        template.id,
        template.title,
        template.category,
        template.artStyleId
      );
      setStep1DraftTopic(prefilledPrompt);
      setGuidedTopic(prefilledPrompt);
      setSelectedStoryArtworkUrl(templateCover);
      setStep1EmptyError(false);
      setLastCompiled(null);
      setMonitorMode('remotion');
      setJob((prev) => ({
        ...prev,
        title: template.title,
        description: isSilentSkit
          ? `Silent viral pet skit — ${template.sfxPromptSummary}`
          : template.narrationScript || template.hookLine || template.sfxPromptSummary,
        skitMode: isSilentSkit,
        storyFormat: isAnimalHero ? 'true-animal-story' : 'default',
        viralStyleId: template.artStyleId,
        visualStylePreset: styleLabel,
        audio: {
          ...prev.audio,
          voiceoverEnabled: template.voiceoverEnabled,
          voiceoverUrl: '',
          voiceName: isApexCinema
            ? 'Fenrir'
            : isAnimalHero
            ? 'Zephyr'
            : template.artStyleId === '3d-pixar'
            ? 'Kore'
            : prev.audio.voiceName,
          musicVolume: template.musicVolume,
          sfxEnabled: true,
        },
        captions: {
          ...prev.captions,
          enabled: template.captionsEnabled,
          captionsEnabled: template.captionsEnabled,
          style: 'purple-pill-karaoke' as const,
          highlightColor: '#9333EA',
          words: [],
        },
        scenes: template.scenes.map((scene, idx) => ({
          ...scene,
          id: `${template.id}-${idx + 1}`,
          mediaUrl: templateCover,
          mediaType: scene.mediaType,
          isTrueAiVideo: scene.isTrueAiVideo,
        })),
      }));
      showToast(
        isSilentSkit
          ? 'Skit Mode Active: Voiceover & captions auto-disabled'
          : isApexCinema
          ? `Apex Cinema Labs "${template.title}" loaded: IMAX 35mm · Fenrir narrator · Bold captions (0 credits spent)`
          : isAnimalHero
          ? `${template.title} loaded: 3D Pixar · Zephyr narrator · Purple Pill Karaoke · Character locked!`
          : `${template.title} loaded: ${styleLabel} style, narration & captions enabled!`,
        'success'
      );
    },
    [showToast]
  );

  const handleApplyTrueAnimalStory = useCallback(
    (prompt: string) => {
      const heroCover = getVaultThumbnailForPreset('true-animal-story', prompt, 'animal-hero', '3d-pixar');
      setPreferredStoryLength('60s');
      setStoryLengthSyncVersion((v) => v + 1);
      setStep1DraftTopic(prompt);
      setGuidedTopic(prompt);
      setSelectedStoryArtworkUrl(heroCover);
      setStep1EmptyError(false);
      setLastCompiled(null);
      setMonitorMode('remotion');
      setJob((prev) =>
        syncJobDurationAndScenes(
          syncJobVisualArtwork(
            {
              ...prev,
              title: 'True Animal Story',
              skitMode: false,
              storyFormat: 'true-animal-story',
              viralStyleId: '3d-pixar',
              visualStylePreset: '3D Pixar',
              audio: {
                ...prev.audio,
                voiceoverEnabled: true,
                voiceName: 'Zephyr',
              },
              captions: {
                ...prev.captions,
                enabled: true,
                captionsEnabled: true,
                style: 'purple-pill-karaoke',
                highlightColor: '#9333EA',
              },
            },
            heroCover
          ),
          '60s'
        )
      );
      showToast(
        'True Animal Story ready: 3D Pixar · Warm narrator · 60s · 10 scenes · Purple Pill Karaoke captions!',
        'success'
      );
    },
    [showToast]
  );

  // 1-click AI Helper auto-fixes
  const handleFixSilentSkit = useCallback(() => {
    setJob((prev) => ({
      ...prev,
      skitMode: true,
      storyFormat: 'default',
      viralStyleId: 'viral-pets',
      visualStylePreset: 'Viral Pets',
      audio: {
        ...prev.audio,
        voiceoverEnabled: false,
        voiceoverUrl: '',
        sfxEnabled: true,
      },
      captions: {
        ...prev.captions,
        enabled: false,
        captionsEnabled: false,
        words: [],
      },
      scenes: prev.scenes.map((scene) => ({
        ...scene,
        mediaType: 'video' as const,
        isTrueAiVideo: true,
        durationSec: Math.max(5.0, Number(scene.durationSec) || 5.0),
      })),
    }));
    showToast(
      'Silent Skit Mode fixed: VO & captions OFF, Viral Pets style, True AI Video ON!',
      'success'
    );
  }, [showToast]);

  const handleFixStoryMode = useCallback(() => {
    setJob((prev) => ({
      ...prev,
      skitMode: false,
      audio: {
        ...prev.audio,
        voiceoverEnabled: true,
      },
      captions: {
        ...prev.captions,
        enabled: true,
        captionsEnabled: true,
      },
    }));
    showToast('Story Mode fixed: Voiceover & dynamic captions enabled!', 'success');
  }, [showToast]);

  const handleResetStuckRender = useCallback(() => {
    pendingAutoPostAfterRenderRef.current = false;
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem('loopreel_pending_autopost_v1');
      } catch {
        // ignore
      }
    }
    pipelineAbortRef.current?.abort();
    pipelineAbortRef.current = null;
    setIsRunningPipeline(false);
    setPipelineProgress(null);
    setDownloadingMp4(false);
    showToast('Render cancelled — you are clear to try again!', 'info');
  }, [showToast]);

  const goPreviewHome = (focusPrompt = false) => {
    setPreviewSection('home');
    setIsPreviewMoreOpen(false);
    setBabyStepsConfig(null);
    setGuestShowAdvancedStudio(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (focusPrompt) {
      window.setTimeout(() => {
        const el = document.getElementById('homepage-idea-input') as HTMLTextAreaElement | null;
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        if (window.innerWidth >= 768 && !el.value.trim()) {
          el.focus();
        }
      }, 90);
    }
  };

  const openPreviewTool = (target: StudioTab) => {
    const safeTarget: StudioTab =
      !isVerifiedOwner && (target === 'owner' || target === 'connections' || target === 'autopilot')
        ? 'settings'
        : target;
    setPreviewSection('home');
    setIsPreviewMoreOpen(false);
    setBabyStepsConfig(null);
    setGuestShowAdvancedStudio(true);
    setActiveTab(safeTarget);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    let cancelled = false;
    loadAllDraftsAsync()
      .then((all) => {
        if (cancelled) return;
        const deduped: DraftProject[] = [];
        const seenUrls = new Set<string>();
        const seenTitles = new Set<string>();
        for (const d of all) {
          const title = d.name || d.job?.title || '';
          const url = (d.lastRenderUrl || '').trim();
          if (isPromoShowcase(title, url)) continue;
          const tKey = normalizeDraftTitleKey(title);
          if ((url && seenUrls.has(url)) || (tKey && seenTitles.has(tKey))) continue;
          if (url) seenUrls.add(url);
          if (tKey) seenTitles.add(tKey);
          deduped.push(d);
        }
        const rendered = deduped.filter((d) => Boolean((d.lastRenderUrl || '').trim()));
        const unrendered = deduped.filter((d) => !(d.lastRenderUrl || '').trim());
        setTotalLibraryCount(deduped.length);
        setSavedRenderedDrafts(rendered);
        setSavedUnrenderedDrafts(unrendered);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authUser, lastCompiled, previewSection]);

  const handleDrawerNavigate = (target: DrawerNavTarget) => {
    // Always exit My Videos / Inspire / More / Baby Steps and switch to Home workspace so drawer links open the target screen immediately.
    setPreviewSection('home');
    setIsPreviewMoreOpen(false);
    setBabyStepsConfig(null);
    setGuestShowAdvancedStudio(true);
    if (target === 'creator') {
      setActiveTab('scenes');
    } else if (target === 'owner' || target === 'connections' || target === 'autopilot') {
      setActiveTab(isVerifiedOwner ? target : 'settings');
    } else {
      setActiveTab(target);
    }
    if (wizardScrollRef.current) {
      wizardScrollRef.current.scrollTo({ top: 0, behavior: 'auto' });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (isPrivacyRoute || isTermsRoute) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#0D0E12]" />}>
        <LegalDocumentPage
          docType={isPrivacyRoute ? 'privacy' : 'terms'}
          onNavigateHome={handleNavigateHomeFromHookPage}
          onSwitchDoc={(next) => {
            navigateWithUtm(next === 'privacy' ? '/privacy' : '/terms');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      </React.Suspense>
    );
  }

  if (isHookGeneratorRoute) {
    return (
      <React.Suspense fallback={<div className="min-h-screen bg-[#0D0E12]" />}>
        <HookGeneratorPage
          foundingStatus={foundingStatus}
          onMakeVideoFromHook={handleMakeVideoFromHook}
          onOpenTemplatePack={handleOpenTemplatePackFromHookPage}
          onOpenFoundingOffer={handleOpenFoundingFromHookPage}
          onHeaderFreeCta={handleHeaderFreeCtaFromHookPage}
          onNavigateHome={handleNavigateHomeFromHookPage}
        />
      </React.Suspense>
    );
  }

  return (
    <div
      data-testid="app-root-shell"
      dir={activeLangOption.dir}
      className={
        showCreatorWizardChrome
          ? 'h-[100dvh] flex flex-col overflow-hidden overscroll-none select-none bg-[#0D0E12] text-[#F5F5F7]'
          : 'min-h-screen bg-[#0D0E12] text-[#F5F5F7] flex flex-col'
      }
    >
      <LoopReelSplash />

      {/* Compact 1-Line Top Header (Warm Obsidian + Terracotta-Coral) */}
      <header
        className={`${
          showCreatorWizardChrome ? 'shrink-0 z-30' : 'sticky top-0 z-30'
        } border-b border-[#262934] bg-[#0D0E12]/95 backdrop-blur-xl`}
      >
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-2 px-3 sm:px-6">
          {/* Left: LoopReel Infinity-Reel Logo + Compact Globe Language Picker */}
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              data-testid="header-brand-home"
              onClick={() => goPreviewHome(false)}
              className="flex min-h-[40px] shrink-0 items-center gap-2 cursor-pointer active:scale-95 transition-transform"
            >
              <img
                src="/assets/branding/app_icon_192.jpg"
                alt="LoopReel Studio"
                className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-[#E06D53]/50"
              />
              <span className="text-base font-bold tracking-tight text-[#F5F5F7] whitespace-nowrap">
                Loop<span className="text-[#E06D53]">Reel</span>
              </span>
            </button>

            <button
              type="button"
              data-testid="header-lang-picker-btn"
              aria-label={appCopy.header.language}
              onClick={() => setLangSheetOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-full border border-[#262934] bg-[#171920] px-2.5 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer whitespace-nowrap"
            >
              <span aria-hidden="true">🌐</span>
              <span>{activeLangOption.shortCode}</span>
            </button>
          </div>

          {/* Right: 1 Free Video Pill + Credits (if signed in) + Sign In / Account Pill */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              data-testid="header-free-video-pill"
              onClick={() => setIsFreePassModalOpen(true)}
              className="hidden sm:inline-flex min-h-[38px] items-center rounded-full border border-[#E06D53]/45 bg-[#E06D53]/14 px-2.5 sm:px-3 text-xs font-semibold text-[#F5F5F7] transition hover:bg-[#E06D53]/22 cursor-pointer whitespace-nowrap"
            >
              {appCopy.header.freeVideoPill}
            </button>

            {authReady && authUser && (ownerUnlimited || effectiveUserProfile) && (
              ownerUnlimited ? (
                <span
                  data-testid="header-owner-unlimited-badge"
                  className="hidden sm:inline-flex min-h-[34px] items-center rounded-full border border-[#262934] bg-[#171920] px-2.5 text-xs font-semibold text-[#E06D53] whitespace-nowrap"
                >
                  {appCopy.header.ownerUnlimited}
                </span>
              ) : (
                <span
                  data-testid="header-credits-pill"
                  className="hidden md:inline-flex min-h-[34px] items-center rounded-full border border-[#262934] bg-[#171920] px-2.5 text-xs font-semibold text-[#9CA3AF] tabular-nums whitespace-nowrap"
                >
                  {appCopy.header.crLeft(
                    Math.max(
                      0,
                      (effectiveUserProfile?.monthlyCredits || 0) -
                        (effectiveUserProfile?.creditsUsed || 0)
                    ),
                    effectiveUserProfile?.creditsUsed || 0
                  )}
                </span>
              )
            )}

            {authUser ? (
              <button
                type="button"
                data-testid="header-account-btn"
                onClick={() => setIsHamburgerOpen(true)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#262934] bg-[#171920] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:border-[#E06D53]/50 cursor-pointer whitespace-nowrap"
              >
                <span className="h-2 w-2 rounded-full bg-[#E06D53]" />
                <span>{appCopy.header.account}</span>
              </button>
            ) : (
              <button
                type="button"
                data-testid="header-sign-in-btn"
                onClick={() => {
                  setSignInModalMode('default');
                  setIsSignInModalOpen(true);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-gradient-to-r from-[#E06D53] to-[#D97757] px-3 text-xs font-semibold text-[#F5F5F7] transition hover:brightness-105 active:scale-95 cursor-pointer whitespace-nowrap"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{appCopy.header.signIn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Classic Editor Step Indicator (only when explicitly inside Classic Editor from More) */}
        {showCreatorWizardChrome && (
          <div
            data-testid="creator-wizard-progress"
            className="mx-auto max-w-5xl px-4 sm:px-6 pb-2.5 space-y-1.5"
          >
            <div className="flex items-center justify-between gap-3 text-xs font-semibold min-w-0">
              <span className="text-[#E06D53] tabular-nums shrink-0 whitespace-nowrap">
                {wc.stepOf(creatorStep)}
              </span>
              <span className="text-[#9CA3AF] truncate min-w-0 text-right">{activeStepMeta.label}</span>
            </div>
            <div className="grid grid-cols-6 gap-1.5" aria-hidden="true">
              {CREATOR_STEPS.map((s) => {
                const done = creatorStep > s.num;
                const active = creatorStep === s.num;
                return (
                  <div
                    key={s.num}
                    className={`h-1.5 rounded-full transition-all duration-300 ${
                      done
                        ? 'bg-[#E06D53]'
                        : active
                        ? 'bg-[#D97757]'
                        : 'bg-[#262934]'
                    }`}
                  />
                );
              })}
            </div>
          </div>
        )}
      </header>

      <LanguagePickerSheet
        open={langSheetOpen}
        onClose={() => setLangSheetOpen(false)}
      />

      <FreeStoryPassModal
        open={isFreePassModalOpen}
        isSignedIn={Boolean(authUser)}
        freeTrialUsed={freeTrialState.used}
        onClose={() => setIsFreePassModalOpen(false)}
        onBuildNow={() => goPreviewHome(true)}
        onSignInClaim={() => {
          setSignInModalMode('free-pass');
          setIsSignInModalOpen(true);
        }}
      />

      {/* Account / Studio Slide-Over Sheet */}
      <CreatorStudioDrawer
        isOpen={isHamburgerOpen}
        onClose={() => setIsHamburgerOpen(false)}
        activeTarget={isInCreatorWizard ? 'creator' : (activeTab as DrawerNavTarget)}
        projectTitle={job.title}
        onProjectTitleChange={(title) => setJob({ ...job, title })}
        isVerifiedOwner={isVerifiedOwner}
        ownerUnlimited={ownerUnlimited}
        authReady={authReady}
        authUser={authUser}
        userProfile={effectiveUserProfile}
        availableVideoPasses={availableVideoPasses}
        onNavigate={handleDrawerNavigate}
        onOpenVipModal={() => openUpgradeModal('creator_daily')}
        onOpenLogoModal={() => setIsBrandLogoModalOpen(true)}
        onOpenProjectsModal={() => setIsDraftsModalOpen(true)}
        onOpenAiGuide={() => setIsAiAssistantOpen(true)}
        onOpenCinemaView={() => setIsStoryModalOpen(true)}
        onSignIn={() => {
          setIsHamburgerOpen(false);
          setSignInModalMode('default');
          setIsSignInModalOpen(true);
        }}
        onSignOut={() =>
          signOutUser()
            .then(() => showToast('Signed out of your account.', 'info'))
            .catch(() => {})
        }
        onPwaInstalled={() => showToast('LoopReel Studio installed on your device!', 'success')}
      />

      <SignInModal
        open={isSignInModalOpen}
        contextMode={signInModalMode}
        onClose={() => {
          setIsSignInModalOpen(false);
          if (!auth.currentUser) {
            pendingExportAfterSignInRef.current = false;
            try {
              window.sessionStorage.removeItem('loopreel_pending_export_mp4_v1');
            } catch {
              // ignore storage errors
            }
          }
        }}
        onSignedIn={(provider) => {
          if (auth.currentUser) logSignupOnceForUser(auth.currentUser);
          const label =
            provider === 'apple' ? 'Apple' : provider === 'email' ? 'Email' : 'Google';
          showToast(`Signed in with ${label}!`, 'success');
        }}
        onError={(message) => showToast(message, 'error')}
      />

      {previewSection === 'inspire' ? (
        <InspireSection
          showcases={availableShowcases}
          onUseStory={(story) => {
            setExternalIdea({
              text: story.subtitle ? `${story.title} — ${story.subtitle}` : story.title,
              version: Date.now(),
              styleLabel: story.style || story.label,
            });
            goPreviewHome(true);
          }}
        />
      ) : previewSection === 'videos' ? (
        (() => {
          const videoList: Array<{
            title: string;
            videoUrl: string;
            coverUrl?: string;
            style?: string;
            durationSec?: number;
            caption: string;
          }> = [];
          const seenUrls = new Set<string>();
          const seenTitles = new Set<string>();
          if (lastCompiled?.videoUrl && !lastCompiled.isSample) {
            const title = job.title || 'My LoopReel Video';
            seenUrls.add(lastCompiled.videoUrl);
            const tKey = normalizeDraftTitleKey(title);
            if (tKey) seenTitles.add(tKey);
            videoList.push({
              title,
              videoUrl: lastCompiled.videoUrl,
              coverUrl: lastCompiled.coverUrl,
              style: job.visualStylePreset || '3d pixar story',
              caption: `${title} — made with LoopReel.`,
            });
          }
          for (const draft of savedRenderedDrafts) {
            const url = (draft.lastRenderUrl || '').trim();
            const title = draft.name || draft.job?.title || 'My LoopReel Video';
            const tKey = normalizeDraftTitleKey(title);
            if (!url || seenUrls.has(url) || (tKey && seenTitles.has(tKey))) continue;
            seenUrls.add(url);
            if (tKey) seenTitles.add(tKey);
            const dur = draft.job?.scenes?.reduce((sum, s) => sum + (s.durationSec || 0), 0);
            videoList.push({
              title,
              videoUrl: url,
              coverUrl: draft.lastCoverUrl,
              style: draft.job?.visualStylePreset || '3d pixar story',
              durationSec: dur || undefined,
              caption: `${title} — made with LoopReel.`,
            });
          }

          const mappedSavedDrafts: InstantStoryPreview[] = [];
          for (const draft of savedUnrenderedDrafts) {
            const title = draft.name || draft.job?.title || '';
            const tKey = normalizeDraftTitleKey(title);
            if (!title || (tKey && seenTitles.has(tKey))) continue;
            seenTitles.add(tKey);
            const scenes = draft.job?.scenes || [];
            const packId =
              /horror|suspense|thriller/i.test(draft.job?.visualStylePreset || '')
                ? 'horror'
                : 'true_story';
            const basePreview = buildInstantStoryPreview(title, getTemplatePackById(packId));
            const totalDurationSec =
              scenes.reduce((s, sc) => s + (Number(sc.durationSec) || 15), 0) ||
              basePreview.totalDurationSec;
            mappedSavedDrafts.push({
              ...basePreview,
              visualStylePreset:
                draft.job?.visualStylePreset || basePreview.visualStylePreset,
              captionStyle: draft.job?.captions?.style || basePreview.captionStyle,
              totalDurationSec,
              scenes:
                scenes.length > 0
                  ? scenes.map((sc, idx) => ({
                      index: idx,
                      label: `Scene ${idx + 1}`,
                      durationSec: Number(sc.durationSec) || 15,
                      narration: basePreview.scenes[idx]?.narration || title,
                      visualPrompt: sc.promptNotes || title,
                      cameraMotion: sc.cameraMotion || 'slow-zoom-in',
                      overlay: sc.overlay || 'none',
                      imageUrl: sc.mediaUrl || undefined,
                    }))
                  : basePreview.scenes,
            });
          }

          const rawLiveDraft =
            lastCompiled?.videoUrl && !lastCompiled.isSample
              ? null
              : activePreviewDraft || loadPendingIdea();
          const liveDraftTitleKey = normalizeDraftTitleKey(rawLiveDraft?.title);
          const effectiveDraft =
            rawLiveDraft && (!liveDraftTitleKey || !seenTitles.has(liveDraftTitleKey))
              ? rawLiveDraft
              : null;

          const uniqueCount =
            videoList.length +
            mappedSavedDrafts.length +
            (effectiveDraft ? 1 : 0);

          return (
            <MyVideosSection
              isSignedIn={Boolean(authUser)}
              totalLibraryCount={uniqueCount}
              draftPreview={effectiveDraft}
              savedDrafts={mappedSavedDrafts}
              videos={videoList}
              onCreate={() => {
                openPreviewTool('scenes');
                setCreatorStep(1);
              }}
              onOpenLibrary={() => openPreviewTool('dashboard')}
              onResumeDraft={(draft) => {
                savePendingIdea(draft);
                setActivePreviewDraft(draft);
                goPreviewHome(true);
              }}
              onExportDraft={(draft) => {
                if (!authUser) {
                  savePendingIdea(draft);
                  setActivePreviewDraft(draft);
                  setGuidedTopic(draft.idea);
                  const previewJob = buildRenderJobFromPreview(draft, job, true);
                  setJob(previewJob);
                  saveGuestUnlockSnapshot({
                    source: 'conversion_hero',
                    preview: draft,
                    wizard: { voice: draft.voice, packId: draft.packId },
                    job: previewJob,
                  });
                  setSignInModalMode('free-pass');
                  setIsSignInModalOpen(true);
                  return;
                }
                void handleUsePreviewForFreeVideo(draft);
              }}
              onRemix={(video) => {
                setExternalIdea({
                  text: video.title,
                  version: Date.now(),
                  styleLabel: video.style,
                });
                goPreviewHome(true);
              }}
              onRequireSignIn={() => {
                setSignInModalMode('default');
                setIsSignInModalOpen(true);
              }}
              onToast={showToast}
            />
          );
        })()
      ) : !authUser && babyStepsConfig ? (
        <div className="flex-1 w-full px-4 sm:px-6 py-5 sm:py-8">
          <React.Suspense fallback={<div className="py-16 text-center text-sm text-[#9CA3AF]">…</div>}>
            <GuestBabyStepsFlow
              isSignedIn={Boolean(authUser)}
              launchConfig={babyStepsConfig}
              onClose={() => setBabyStepsConfig(null)}
              onSyncStoryPreview={handleSyncPreviewToStudio}
              onSaveVideo={handleBabyStepsSave}
              onOpenPlansAfterEnd={() => {
                setBabyStepsConfig(null);
                setGuestShowAdvancedStudio(true);
                setActiveTab('pricing');
              }}
            />
          </React.Suspense>
        </div>
      ) : (
        <>
          {pendingUnlockNotice && authUser && (
            <div className="max-w-[1024px] w-full mx-auto px-4 sm:px-6 pt-4">
              <div
                data-testid="pending-unlock-notice"
                role={pendingUnlockNotice.type === 'error' ? 'alert' : 'status'}
                className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${
                  pendingUnlockNotice.type === 'success'
                    ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-100'
                    : pendingUnlockNotice.type === 'error' || pendingUnlockNotice.type === 'blocked'
                      ? 'bg-amber-950/70 border-amber-500/50 text-amber-100'
                      : 'bg-sky-950/70 border-sky-500/50 text-sky-100'
                }`}
              >
                <div className="flex-1 text-sm font-semibold leading-relaxed">
                  {pendingUnlockNotice.message}
                </div>
                <div className="flex flex-wrap gap-2 shrink-0">
                  {pendingUnlockNotice.type === 'error' && (
                    <button
                      type="button"
                      data-testid="pending-unlock-retry-btn"
                      onClick={retryPendingUnlock}
                      disabled={isRunningPipeline}
                      className="px-4 py-2 rounded-xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-60 text-slate-950 text-xs font-black cursor-pointer"
                    >
                      Retry Render
                    </button>
                  )}
                  {pendingUnlockNotice.type === 'blocked' && (
                    <button
                      type="button"
                      onClick={() => {
                        setGuestShowAdvancedStudio(true);
                        setActiveTab('pricing');
                      }}
                      className="px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black cursor-pointer"
                    >
                      View Plans
                    </button>
                  )}
                  {pendingUnlockNotice.type !== 'rendering' && (
                    <button
                      type="button"
                      onClick={dismissPendingUnlock}
                      className="px-3 py-2 rounded-xl border border-slate-600 text-slate-200 hover:bg-slate-800 text-xs font-bold cursor-pointer"
                    >
                      Dismiss
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Alive Visual-First Home & Create Studio (Zero Legacy Wizard) */}
          {!guestShowAdvancedStudio && (
            <ConversionHero
              isSignedIn={Boolean(authUser)}
              isSignInModalOpen={isSignInModalOpen}
              availableVideoPasses={availableVideoPasses}
              incomingIdeaVersion={incomingIdeaVersion}
              onPrimaryFreeClick={logTryFreeClickOnce}
              onSyncPreviewToStudio={handleSyncPreviewToStudio}
              onUsePreviewForFreeVideo={(preview, opts) =>
                handleUsePreviewForFreeVideo(preview, opts)
              }
              onOpenPricing={() => openPreviewTool('pricing')}
              onOpenTransform={(tplId) => {
                setPreviewSection('home');
                setGuestShowAdvancedStudio(true);
                handleOpenTransformSection(tplId);
              }}
              onOpenTrueAiVideo={() => {
                openPreviewTool('scenes');
                if (step1DraftTopic.trim().length < 3 && !job.skitMode) {
                  setCreatorStep(1);
                  setStep1EmptyError(true);
                  setStep1EmptyErrorVersion((v) => v + 1);
                  showToast(wc.emptyIdeaError, 'info');
                  return;
                }
                setCreatorStep(3);
              }}
              onOpenCreateSeries={() => {
                setGuestShowAdvancedStudio(true);
                handleOpenCreateSeriesWizard(null);
              }}
              onOpenRewards={() => setIsRewardCenterOpen(true)}
              onOpenAutoPost={() => {
                const hasVerifiedCompiled = Boolean(
                  lastCompiled?.videoUrl && !lastCompiled.isSample && compiledMediaCheck.available
                );
                pendingAutoPostAfterRenderRef.current = false;
                setAutoPostState({
                  open: true,
                  videoUrl: hasVerifiedCompiled ? lastCompiled!.videoUrl : '',
                  coverUrl: hasVerifiedCompiled ? lastCompiled!.coverUrl || '' : '',
                });
              }}
              onOpenCreateWizard={handleOpenCreateStoryWizard}
              onStartBabySteps={handleStartBabySteps}
              onToast={showToast}
              showcases={availableShowcases}
              externalIdea={externalIdea}
            />
          )}

          {/* Secondary Tools & Optional Classic Editor (accessible only via More or Quick Tools) */}
          {guestShowAdvancedStudio && (
            <main
              ref={wizardScrollRef}
              className={
                showCreatorWizardChrome
                  ? 'flex-1 min-h-0 overflow-y-auto overscroll-contain w-full max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-40 flex flex-col gap-4'
                  : 'flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 pt-5 pb-40 flex flex-col gap-5'
              }
            >
              {/* Clean Return-to-Studio Bar */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  data-testid="back-to-studio-btn"
                  onClick={() => goPreviewHome(false)}
                  className="min-h-[44px] px-4 py-2 rounded-2xl bg-[#171920] hover:border-[#E06D53]/50 border border-[#262934] text-[#F5F5F7] text-sm font-semibold flex items-center gap-2 cursor-pointer transition"
                >
                  <ChevronLeft className="w-4 h-4 text-[#E06D53]" />
                  <span>{appCopy.header.backToStudio}</span>
                </button>
              </div>

              <React.Suspense fallback={<div className="py-16 text-center text-sm text-[#9CA3AF]">…</div>}>
              {!isInCreatorWizard ? (
                <>

                  {activeTab === 'series' && (
                    <CreateSeriesWizard
                      authUser={authUser}
                      userProfile={effectiveUserProfile}
                      ownerUnlimited={ownerUnlimited}
                      isVerifiedOwner={isVerifiedOwner}
                      userSettings={userSettings}
                      availableVideoPasses={availableVideoPasses}
                      editingSeries={editingSeries}
                      onSignIn={async () => {
                        try {
                          const cred = await signInWithGoogle();
                          logSignupOnceForUser(cred?.user);
                          await refreshUserProfile(cred?.user);
                          await refreshVideoPasses(cred?.user);
                          showToast('Signed in with Google!', 'success');
                        } catch (err: any) {
                          showToast(`Sign-in failed: ${err?.message || 'cancelled'}`, 'error');
                        }
                      }}
                      onOpenPricing={() => setActiveTab('pricing')}
                      onOpenConnections={() =>
                        setActiveTab(isVerifiedOwner ? 'connections' : 'settings')
                      }
                      onOpenDashboard={handleOpenDashboard}
                      onSeriesSaved={() => {
                        setSeriesVersion((v) => v + 1);
                      }}
                      onLoadSeriesIntoStudio={handleLoadSeriesIntoStudio}
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'transform' && (
                    <PhotoTransformStudio
                      authUser={authUser}
                      userProfile={effectiveUserProfile}
                      ownerUnlimited={ownerUnlimited}
                      availableVideoPasses={availableVideoPasses}
                      initialTemplateId={selectedTransformTemplateId}
                      initialHandoff={transformHandoff}
                      onSignIn={async () => {
                        try {
                          const cred = await signInWithGoogle();
                          logSignupOnceForUser(cred?.user);
                          await refreshUserProfile(cred?.user);
                          await refreshVideoPasses(cred?.user);
                          showToast('Signed in with Google!', 'success');
                        } catch (err: any) {
                          showToast(`Sign-in failed: ${err?.message || 'cancelled'}`, 'error');
                        }
                      }}
                      onDeductCredits={handleDeductCredits}
                      onRefreshPasses={() => refreshVideoPasses(authUser)}
                      onOpenUpgradeModal={openUpgradeModal}
                      onOpenPricing={() => setActiveTab('pricing')}
                      onExportTransformJob={(transformJob) => {
                        setJob(transformJob);
                        setLastCompiled(null);
                        setMonitorMode('remotion');
                        setActiveTab('scenes');
                        setCreatorStep(6);
                      }}
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'dashboard' && (
                    <CreatorDashboard
                      authUser={authUser}
                      userProfile={effectiveUserProfile}
                      userSettings={userSettings}
                      isVerifiedOwner={isVerifiedOwner}
                      activeJob={job}
                      seriesVersion={seriesVersion}
                      onStartNewSeries={() => handleOpenCreateSeriesWizard(null)}
                      onEditSeries={(series) => handleOpenCreateSeriesWizard(series)}
                      onLoadSeriesIntoStudio={handleLoadSeriesIntoStudio}
                      onOpenDraftProject={(draft: DraftProject) => {
                        setJob(draft.job);
                        if (draft.lastRenderUrl && !isPromoOrSampleUrl(draft.lastRenderUrl)) {
                          setLastCompiled({
                            videoUrl: draft.lastRenderUrl,
                            coverUrl: draft.lastCoverUrl || '',
                            isSample: false,
                            jobId: draft.job.jobId,
                          });
                          setMonitorMode('mp4');
                        } else {
                          setLastCompiled(null);
                          setMonitorMode('remotion');
                        }
                        setActiveTab('scenes');
                        setCreatorStep(5);
                        showToast(`Opened "${draft.job.title}" in Studio.`, 'success');
                      }}
                      onRerenderDraftProject={(draft: DraftProject) => {
                        setJob(draft.job);
                        setActiveTab('scenes');
                        setCreatorStep(5);
                        void handleGenerateFullVideo({
                          jobOverride: draft.job,
                          freeMissingMediaRerender: Boolean(draft.lastRenderUrl),
                        });
                      }}
                      onOpenConnections={() =>
                        setActiveTab(isVerifiedOwner ? 'connections' : 'settings')
                      }
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'autopilot' && isVerifiedOwner && (
                    <AutopilotStudio
                      user={authUser}
                      authReady={authReady}
                      userProfile={effectiveUserProfile}
                      ownerUnlimited={ownerUnlimited}
                      onRefreshProfile={() => refreshUserProfile(authUser)}
                      userSettings={userSettings}
                      onOpenUpgradeModal={openUpgradeModal}
                      availableVideoPasses={availableVideoPasses}
                      onRefreshPasses={() => refreshVideoPasses(authUser)}
                      onPassNotice={setPassBanner}
                      onLoadEpisodeInStudio={(episodeJob) => {
                        setJob(episodeJob);
                        setActiveTab('scenes');
                        setCreatorStep(5);
                        showToast(`Loaded "${episodeJob.title}" into the Studio Editor!`, 'success');
                      }}
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'analytics' && (
                    <AnalyticsLoop
                      onLoadGeneratedJob={(nextJob) => {
                        setJob(nextJob);
                        setActiveTab('scenes');
                        setCreatorStep(5);
                      }}
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'pricing' && (
                    <PricingPlansView
                      authUid={authUser?.uid}
                      userSettings={userSettings}
                      userProfile={effectiveUserProfile}
                      ownerUnlimited={ownerUnlimited}
                      availableVideoPasses={availableVideoPasses}
                      freeTrialEligible={freeTrialState.eligible}
                      freeTrialUsed={freeTrialState.used}
                      onTryFreeVideo={handleTryFreeVideo}
                      passBanner={passBanner}
                      isBuyingPass={isBuyingPass}
                      onBuySingleAiVideoPass={handleBuySingleAiVideoPass}
                      foundingStatus={foundingStatus}
                      isStartingFoundingCheckout={isStartingFoundingCheckout}
                      onClaimFoundingCreator={() => void handleClaimFoundingCreator()}
                      onOpenModalWithTier={openUpgradeModal}
                    />
                  )}

                  {activeTab === 'connections' && isVerifiedOwner && (
                    <SettingsConnections
                      mode="connections"
                      settings={userSettings}
                      onSave={handleSaveSettings}
                      onShowToast={showToast}
                    />
                  )}

                  {(activeTab === 'settings' ||
                    (!isVerifiedOwner &&
                      (activeTab === 'owner' ||
                        activeTab === 'connections' ||
                        activeTab === 'autopilot'))) && (
                    <SettingsConnections
                      mode="settings"
                      settings={userSettings}
                      onSave={handleSaveSettings}
                      onShowToast={showToast}
                    />
                  )}

                  {activeTab === 'owner' && isVerifiedOwner && (
                    <OwnerActivityDashboard
                      user={authUser}
                      ownerUnlimited={ownerUnlimited}
                      onShowToast={showToast}
                    />
                  )}
                </>
              ) : (
                <>
                  {/* Desktop Clickable Step Navigation Strip */}
                  <nav
                    aria-label={wc.stepTabsLabel}
                    className="hidden sm:grid grid-cols-6 gap-1.5 p-1 bg-slate-900/75 border border-slate-800 rounded-2xl shrink-0"
                  >
                    {CREATOR_STEPS.map((s) => {
                      const active = creatorStep === s.num;
                      const done = creatorStep > s.num;
                      const blockedByEmptyStep1 =
                        creatorStep === 1 && s.num > 1 && !job.skitMode && step1DraftTopic.trim().length < 3;
                      return (
                        <button
                          key={s.num}
                          type="button"
                          data-testid={`wizard-step-tab-${s.num}`}
                          aria-disabled={blockedByEmptyStep1 ? 'true' : undefined}
                          onClick={() => {
                            goToCreatorStep(s.num);
                          }}
                          className={`min-h-[40px] px-2 py-1.5 rounded-xl text-[11px] font-bold transition-all active:scale-95 truncate ${
                            active
                              ? 'bg-amber-500 text-slate-950 shadow-sm cursor-pointer'
                              : done
                              ? 'bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25 cursor-pointer'
                              : blockedByEmptyStep1
                              ? 'text-slate-500 opacity-60 cursor-not-allowed'
                              : 'text-slate-400 hover:text-white hover:bg-slate-800/70 cursor-pointer'
                          }`}
                        >
                          {s.num}. {s.label}
                        </button>
                      );
                    })}
                  </nav>

                  {/* Expanded Vertical Live Reel Preview (Steps 1–4 expanded by default; Step 5 compact) */}
                  {showCreatorWizardChrome && creatorStep >= 1 && creatorStep <= 5 && (
                    <LiveReelPreviewStrip
                      job={job}
                      creatorStep={creatorStep}
                      totalDurationSec={storyDurationSec}
                      storyLength={preferredStoryLength}
                      compiledCoverUrl={!lastCompiled?.isSample ? lastCompiled?.coverUrl : null}
                      selectedStoryImageUrl={selectedStoryArtworkUrl}
                      step5Disabled={creatorStep === 1 && !job.skitMode && step1DraftTopic.trim().length < 3}
                      onExpandPreview={() => {
                        if (creatorStep !== 5) {
                          const allowed = goToCreatorStep(5);
                          if (!allowed) return;
                        }
                        window.setTimeout(() => {
                          const target = document.querySelector('[data-testid="step5-player-heading"]');
                          target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 90);
                      }}
                    />
                  )}

                  {/* Animated Step Viewport Container */}
                  <div
                    key={creatorStep}
                    className={
                      stepDirection === 'prev'
                        ? 'wizard-step-enter-prev space-y-4'
                        : 'wizard-step-enter-next space-y-4'
                    }
                  >
                  {/* STEP 1: Story Idea */}
                  {creatorStep === 1 && (
                    <div data-testid="creator-step-1" className="space-y-4">
                      <ReviewQueue
                        section="story"
                        isOwner={isVerifiedOwner}
                        ownerUnlimited={ownerUnlimited}
                        job={job}
                        onChange={setJob}
                        onSelectSceneForPreview={handleSelectSceneForPreview}
                        userSettings={userSettings}
                        userProfile={effectiveUserProfile}
                        onDeductCredits={handleDeductCredits}
                        onOpenUpgradeModal={openUpgradeModal}
                        guidedTopic={guidedTopic}
                        onShowToast={showToast}
                        availableVideoPasses={availableVideoPasses}
                        onRefreshPasses={() => refreshVideoPasses(authUser)}
                        onPassNotice={setPassBanner}
                        onStoryGenerated={() => goToCreatorStep(2)}
                        onApplyCinemaTrailer={handleApplyCinemaTrailer}
                        onApplyViralSkit={handleApplyViralSkit}
                        onApplyTrueAnimalStory={handleApplyTrueAnimalStory}
                        preferredStoryLength={preferredStoryLength}
                        onPreferredStoryLengthChange={setPreferredStoryLength}
                        storyLengthSyncVersion={storyLengthSyncVersion}
                        onStoryTopicChange={(nextTopic) => {
                          setStep1DraftTopic(nextTopic);
                          setGuidedTopic(nextTopic);
                          if (nextTopic.trim() !== syncedStep1IdeaRef.current) {
                            setSelectedStoryArtworkUrl(null);
                            setLastCompiled(null);
                          }
                          if (nextTopic.trim().length >= 3) {
                            setStep1EmptyError(false);
                          }
                        }}
                        onStyleOrStorySelected={(artworkUrl) => {
                          setLastCompiled(null);
                          setMonitorMode('remotion');
                          if (artworkUrl) {
                            setSelectedStoryArtworkUrl(artworkUrl);
                          }
                        }}
                        emptyIdeaError={step1EmptyError}
                        emptyIdeaErrorVersion={step1EmptyErrorVersion}
                        onClearEmptyIdeaError={() => setStep1EmptyError(false)}
                      />
                    </div>
                  )}

                  {/* STEP 2: Voice & Music */}
                  {creatorStep === 2 && (
                    <div data-testid="creator-step-2" className="space-y-4">
                      <AudioSettings
                        job={job}
                        onChange={setJob}
                        userSettings={userSettings}
                        onShowToast={showToast}
                        preferredStoryLength={preferredStoryLength}
                        onPreferredStoryLengthChange={setPreferredStoryLength}
                      />
                    </div>
                  )}

                  {/* STEP 3: 9:16 Art Style Horizontal Snap Carousel (10 Styles, Purple Active Ring, ⚡ True AI Badge) */}
                  {creatorStep === 3 && (
                    <div data-testid="creator-step-3" className="space-y-4">
                      <ReviewQueue
                        section="style"
                        isOwner={isVerifiedOwner}
                        ownerUnlimited={ownerUnlimited}
                        job={job}
                        onChange={setJob}
                        onSelectSceneForPreview={handleSelectSceneForPreview}
                        userSettings={userSettings}
                        userProfile={effectiveUserProfile}
                        onDeductCredits={handleDeductCredits}
                        onOpenUpgradeModal={openUpgradeModal}
                        guidedTopic={guidedTopic}
                        onShowToast={showToast}
                        availableVideoPasses={availableVideoPasses}
                        onRefreshPasses={() => refreshVideoPasses(authUser)}
                        onPassNotice={setPassBanner}
                        onStyleOrStorySelected={(artworkUrl) => {
                          setLastCompiled(null);
                          setMonitorMode('remotion');
                          if (artworkUrl) {
                            setSelectedStoryArtworkUrl(artworkUrl);
                          }
                        }}
                      />
                    </div>
                  )}

                  {/* STEP 4: Captions + One-Click Generate Video (3-stage full pipeline) */}
                  {creatorStep === 4 && (
                    <div data-testid="creator-step-4" className="space-y-4">
                      <CaptionsEditor
                        job={job}
                        onChange={setJob}
                        currentPlaybackSec={currentPlaybackSec}
                        onSeekToSec={handleSeekToSec}
                      />

                      {pipelineProgress && (
                        <FullVideoProgressCard
                          progress={pipelineProgress}
                          onRetry={() =>
                            void handleGenerateFullVideo({
                              skipScenesAndVoiceover: lastPipelineSkipRef.current,
                            })
                          }
                          onCancel={handleResetStuckRender}
                          onDismissError={() => setPipelineProgress(null)}
                        />
                      )}

                      <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-900 to-emerald-950/35 border border-emerald-500/35 shadow-xl space-y-3">
                        <div className="space-y-1">
                          <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                            <Film className="w-4 h-4 text-emerald-400 shrink-0" />
                            <span>
                              {authUser ? wc.step4ReadyTitle : wc.step4GuestTitle}
                            </span>
                          </h3>
                          <p className="text-xs text-slate-300 leading-relaxed">
                            {authUser ? wc.step4ReadyDesc : wc.step4GuestDesc}
                          </p>
                        </div>

                        <button
                          type="button"
                          data-testid="step4-generate-video-btn"
                          disabled={isRunningPipeline}
                          onClick={() => void handleGenerateFullVideo()}
                          className="w-full min-h-[52px] px-5 py-3 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all disabled:opacity-60"
                        >
                          {isRunningPipeline ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span>
                                {pipelineProgress?.stageLabel || wc.building}
                              </span>
                            </>
                          ) : authUser ? (
                            <>
                              <Sparkles className="w-5 h-5" />
                              <span>{wc.generateVideo}</span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-4 h-4" />
                              <span>{wc.step4GenerateGuestCta}</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  )}

                  {/* STEP 5: Preview & Polish (9:16 Video Player at Top + Collapsible Scene Drawer) */}
                  {creatorStep === 5 && (
                    <div data-testid="creator-step-5" className="flex flex-col gap-4">
                      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-xl flex flex-col items-center gap-4">
                        <div className="w-full flex flex-col sm:flex-row sm:items-center justify-between text-xs gap-1.5">
                          <div className="min-w-0">
                            <h2
                              data-testid="step5-player-heading"
                              className="text-sm sm:text-base font-bold text-white"
                            >
                              {isRunningPipeline
                                ? isEs
                                  ? 'Vista previa interactiva (Generando MP4 1080×1920 completo...)'
                                  : 'Storyboard Preview (Generating Full 1080×1920 MP4...)'
                                : monitorMode === 'mp4' && lastCompiled?.isSample
                                ? isEs
                                  ? `Vista previa de ejemplo (Solo demo): ${localizeSampleShowcaseTitle(lastCompiled.sampleTitle, true)}`
                                  : `Sample Preview (Demo Only): ${lastCompiled.sampleTitle || 'Example Video'}`
                                : monitorMode === 'mp4' && isCompiledMp4Missing
                                ? isEs
                                  ? 'Archivo MP4 no encontrado o vacío en el servidor'
                                  : MISSING_VIDEO_ERROR_MESSAGE
                                : monitorMode === 'mp4' && isCompiledMp4Verified
                                ? job.skitMode
                                  ? isEs
                                    ? `Sketch 9:16 reproducible (${job.scenes.length} escenas · SFX IA)`
                                    : `Playable 9:16 Silent Skit (${job.scenes.length} Scenes · AI SFX)`
                                  : isEs
                                  ? 'Video 9:16 reproducible (MP4 con voz y subtítulos)'
                                  : 'Playable 9:16 Video (MP4 with Voiceover & Captions)'
                                : monitorMode === 'mp4' && isCompiledMp4Checking
                                ? isEs
                                  ? 'Verificando MP4 9:16 compilado...'
                                  : 'Verifying Compiled 9:16 MP4...'
                                : !authUser
                                ? isEs
                                  ? 'Vista previa interactiva (Regístrate gratis para renderizar MP4 con voz)'
                                  : 'Interactive Storyboard Preview (Sign up free to render full MP4 with voiceover)'
                                : isEs
                                ? 'Vista previa interactiva'
                                : 'Interactive Storyboard Preview'}
                            </h2>
                          </div>
                          <span className="font-mono text-[11px] text-amber-400 font-bold tabular-nums shrink-0">
                            {totalDurationSec.toFixed(1)}s · {fps}fps
                            {isCompiledMp4Verified && compiledMediaCheck.sizeBytes
                              ? ` · ${formatBytesCompact(compiledMediaCheck.sizeBytes)}`
                              : ''}
                          </span>
                        </div>

                        {/* Explicit Sample Preview banner so demo videos are never mistaken for user output */}
                        {monitorMode === 'mp4' && lastCompiled?.isSample && (
                          <div
                            data-testid="step5-sample-preview-banner"
                            className="w-full p-2.5 rounded-xl bg-amber-500/12 border border-amber-500/45 flex items-center gap-2 text-xs text-amber-200"
                          >
                            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
                            <span>
                              {isEs ? (
                                <>
                                  <strong>Vista previa de ejemplo (Solo demo):</strong> Este es un video de demostración, no tu video compilado. Toca <strong>Generar MP4 9:16 completo</strong> abajo para renderizar tu propia historia.
                                </>
                              ) : (
                                <>
                                  <strong>Sample Preview (Demo Only):</strong> This is an example video, not your compiled output. Click <strong>Generate Full 9:16 MP4</strong> below to render your own story.
                                </>
                              )}
                            </span>
                          </div>
                        )}

                        {/* Friendly Missing/Zero Media Banner + FREE Re-Render */}
                        {monitorMode === 'mp4' && isCompiledMp4Missing && (
                          <div
                            data-testid="step5-missing-media-banner"
                            className="w-full p-3.5 rounded-xl bg-amber-950/45 border border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-100"
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <div className="space-y-0.5">
                                <div className="font-bold text-amber-200">
                                  {isEs
                                    ? 'Archivo MP4 no encontrado o vacío'
                                    : MISSING_VIDEO_ERROR_MESSAGE}
                                </div>
                                <p className="text-[11px] text-amber-100/85 leading-relaxed">
                                  {isEs ? (
                                    <>
                                      Este archivo MP4 falta o está vacío en el servidor. Vuelve a renderizarlo ahora mismo <strong>GRATIS (0 créditos extra)</strong> para restaurar la reproducción y descarga.
                                    </>
                                  ) : (
                                    <>
                                      This MP4 file is missing or empty on the server. Re-render it right now for <strong>FREE (0 extra credits deducted)</strong> to restore instant playback &amp; download.
                                    </>
                                  )}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid="step5-free-rerender-btn"
                              disabled={isRunningPipeline}
                              onClick={() =>
                                void handleGenerateFullVideo({ freeMissingMediaRerender: true })
                              }
                              className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap shadow disabled:opacity-60"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              <span>{isEs ? 'Re-renderizar (GRATIS)' : 'Re-Render (FREE)'}</span>
                            </button>
                          </div>
                        )}

                        {/* 9:16 Player Right at the Top */}
                        <div
                          ref={step5PlayerWrapRef}
                          className="relative w-full max-w-[320px] aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl"
                        >
                          {monitorMode === 'mp4' && lastCompiled?.videoUrl && isCompiledMp4Missing ? (
                            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center gap-3 bg-slate-950">
                              <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-400 flex items-center justify-center">
                                <AlertCircle className="w-6 h-6" />
                              </div>
                              <div className="space-y-1">
                                <p className="text-sm font-black text-white">
                                  {isEs
                                    ? 'Archivo MP4 no encontrado o vacío'
                                    : MISSING_VIDEO_ERROR_MESSAGE}
                                </p>
                                <p className="text-[11px] text-slate-400 leading-relaxed">
                                  {isEs
                                    ? 'No se encontró un MP4 reproducible (el archivo expiró o tiene 0 bytes). Toca abajo para re-renderizar GRATIS.'
                                    : 'No playable MP4 was found (file expired or 0 bytes). Click below to re-render for FREE.'}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={isRunningPipeline}
                                onClick={() =>
                                  void handleGenerateFullVideo({ freeMissingMediaRerender: true })
                                }
                                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
                              >
                                <RefreshCw className="w-3.5 h-3.5" />
                                <span>{isEs ? 'Re-renderizar (GRATIS)' : 'Re-Render (FREE)'}</span>
                              </button>
                            </div>
                          ) : monitorMode === 'mp4' && lastCompiled?.videoUrl ? (
                            <>
                              <video
                                ref={compiledVideoRef}
                                key={lastCompiled.videoUrl}
                                src={lastCompiled.videoUrl}
                                poster={lastCompiled.coverUrl || undefined}
                                controls
                                autoPlay={!lastCompiled.isSample}
                                controlsList={!authUser || lastCompiled.isSample ? 'nodownload' : undefined}
                                onContextMenu={!authUser || lastCompiled.isSample ? (e) => e.preventDefault() : undefined}
                                onPlay={() => setAutoplayBlocked(false)}
                                onError={() => {
                                  if (!lastCompiled.isSample && lastCompiled.videoUrl) {
                                    setCompiledMediaCheck({
                                      url: lastCompiled.videoUrl,
                                      checking: false,
                                      available: false,
                                      reason: MISSING_VIDEO_ERROR_MESSAGE,
                                    });
                                  }
                                }}
                                playsInline
                                preload="auto"
                                className="w-full h-full object-cover"
                              />
                              {lastCompiled.isSample && (
                                <div className="pointer-events-none absolute top-3 left-3 right-3 flex justify-center">
                                  <span className="px-2.5 py-1 rounded-full bg-amber-500/95 text-slate-950 font-black text-[10px] tracking-wide uppercase shadow-lg">
                                    {isEs ? 'Ejemplo · Solo demo' : 'Sample Preview · Demo Only'}
                                  </span>
                                </div>
                              )}
                              {autoplayBlocked && !lastCompiled.isSample && (
                                <button
                                  type="button"
                                  data-testid="tap-to-play-with-sound-btn"
                                  onClick={() => {
                                    const v = compiledVideoRef.current;
                                    if (!v) return;
                                    v.muted = false;
                                    v.volume = 1.0;
                                    v.play()
                                      .then(() => setAutoplayBlocked(false))
                                      .catch(() => {});
                                  }}
                                  className="absolute inset-0 bg-slate-950/55 backdrop-blur-[2px] flex flex-col items-center justify-center gap-2.5 text-white cursor-pointer transition-opacity"
                                >
                                  <span className="w-16 h-16 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow-2xl">
                                    <Play className="w-7 h-7 fill-current ml-0.5" />
                                  </span>
                                  <span className="px-3.5 py-1.5 rounded-xl bg-slate-950/90 border border-emerald-400/50 text-xs font-bold inline-flex items-center gap-1.5">
                                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                                    {isEs ? 'Toca para reproducir con sonido' : 'Tap to Play with Sound'}
                                  </span>
                                </button>
                              )}
                            </>
                          ) : (
                            <Player
                              ref={playerRef}
                              component={FacelessVideo}
                              inputProps={{ job: previewJobWithFallbackMedia }}
                              durationInFrames={totalFrames}
                              compositionWidth={1080}
                              compositionHeight={1920}
                              fps={fps}
                              numberOfSharedAudioTags={12}
                              controls
                              loop
                              style={{ width: '100%', height: '100%' }}
                            />
                          )}
                        </div>

                        {isCompiledMp4Verified && authUser && lastCompiled?.videoUrl && (
                          <div className="w-full max-w-[340px] flex flex-col gap-2">
                            <button
                              type="button"
                              data-testid="step5-download-mp4-btn"
                              disabled={downloadingMp4}
                              onClick={() => void handleUnifiedExport1080p()}
                              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow cursor-pointer disabled:opacity-60"
                            >
                              {downloadingMp4 ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Download className="w-4 h-4" />
                              )}
                              <span>
                                {isEs ? 'Descargar MP4' : 'Download MP4'}
                                {compiledMediaCheck.sizeBytes
                                  ? ` (${formatBytesCompact(compiledMediaCheck.sizeBytes)})`
                                  : ''}
                              </span>
                            </button>
                            <a
                              data-testid="step5-open-video-fallback-btn"
                              href={buildDownloadMp4ProxyUrl(lastCompiled.videoUrl, { inline: true })}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={
                                isEs
                                  ? 'Opción móvil: abre el video y mantén presionado para guardar'
                                  : 'Mobile fallback: open video and Long-Press to Save'
                              }
                              className="w-full min-h-[38px] px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>
                                {isEs
                                  ? 'Abrir video (Mantén presionado para guardar)'
                                  : 'Open Video (Long-Press to Save)'}
                              </span>
                            </a>
                          </div>
                        )}

                        {!hasUserCompiledMp4 && (
                          <div className="w-full max-w-[340px] flex flex-col gap-2">
                            <button
                              type="button"
                              data-testid="step5-generate-full-mp4-btn"
                              disabled={isRunningPipeline}
                              onClick={() => void handleGenerateFullVideo()}
                              className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 text-slate-950 text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow cursor-pointer disabled:opacity-60"
                            >
                              {isRunningPipeline ? (
                                <>
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                  <span>
                                    {pipelineProgress?.stageLabel ||
                                      (isEs ? 'Renderizando MP4...' : 'Rendering MP4...')}
                                  </span>
                                </>
                              ) : authUser ? (
                                <>
                                  <Sparkles className="w-4 h-4" />
                                  <span>
                                    {isEs ? 'Generar MP4 9:16 completo' : 'Generate Full 9:16 MP4'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <Lock className="w-4 h-4" />
                                  <span>
                                    {isEs
                                      ? 'Regístrate gratis para renderizar MP4 con voz'
                                      : 'Sign Up Free to Render MP4 with Voiceover'}
                                  </span>
                                </>
                              )}
                            </button>
                          </div>
                        )}

                        {pipelineProgress && (
                          <div className="w-full">
                            <FullVideoProgressCard
                              progress={pipelineProgress}
                              onRetry={() =>
                                void handleGenerateFullVideo({
                                  skipScenesAndVoiceover: lastPipelineSkipRef.current,
                                })
                              }
                              onCancel={handleResetStuckRender}
                              onDismissError={() => setPipelineProgress(null)}
                            />
                          </div>
                        )}

                        {lastCompiled && (
                          <div className="w-full max-w-[320px] grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-950 border border-slate-800 text-[11px] font-bold">
                            <button
                              type="button"
                              onClick={() => setMonitorMode('mp4')}
                              className={`min-h-[36px] py-1.5 rounded-lg transition-all cursor-pointer ${
                                monitorMode === 'mp4'
                                  ? lastCompiled.isSample
                                    ? 'bg-amber-500 text-slate-950 shadow'
                                    : 'bg-emerald-500 text-slate-950 shadow'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              {lastCompiled.isSample
                                ? isEs
                                  ? 'Demo de ejemplo'
                                  : 'Sample Demo'
                                : isEs
                                ? 'MP4 compilado'
                                : 'Compiled MP4'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setMonitorMode('remotion')}
                              className={`min-h-[36px] py-1.5 rounded-lg transition-all cursor-pointer ${
                                monitorMode === 'remotion'
                                  ? 'bg-amber-500 text-slate-950 shadow'
                                  : 'text-slate-400 hover:text-white'
                              }`}
                            >
                              {isEs ? 'Guion gráfico' : 'Storyboard'}
                            </button>
                          </div>
                        )}

                        {/* Compact Readiness Strip */}
                        <div className="w-full grid grid-cols-3 gap-2 text-center text-[11px] font-mono tabular-nums">
                          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-slate-500 text-[10px]">
                              {isEs ? 'Visuales' : 'Visuals'}
                            </div>
                            <div
                              className={`font-bold ${
                                visualReadyCount === job.scenes.length
                                  ? 'text-emerald-400'
                                  : 'text-amber-400'
                              }`}
                            >
                              {visualReadyCount}/{job.scenes.length}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-slate-500 text-[10px]">
                              {isEs ? 'Voz en off' : 'Voiceover'}
                            </div>
                            <div
                              className={`font-bold ${
                                hasRealVoiceover ? 'text-emerald-400' : 'text-slate-400'
                              }`}
                            >
                              {hasRealVoiceover
                                ? isEs
                                  ? 'Listo'
                                  : 'Ready'
                                : isEs
                                ? 'Vista previa'
                                : 'Preview'}
                            </div>
                          </div>
                          <div className="p-2.5 rounded-xl bg-slate-950 border border-slate-800">
                            <div className="text-slate-500 text-[10px]">
                              {isEs ? 'Subtítulos' : 'Captions'}
                            </div>
                            <div className="font-bold text-amber-400">
                              {job.captions.words.length}
                              {isEs ? 'p' : 'w'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Trigger button for native slide-up 'Fix or Upgrade Individual Scenes' Bottom Sheet */}
                      <button
                        type="button"
                        data-testid="toggle-scene-drawer-btn"
                        aria-expanded={isSceneDrawerOpen}
                        onClick={() => setIsSceneDrawerOpen(true)}
                        className="w-full min-h-[58px] px-4 sm:px-5 py-3.5 bg-slate-900/90 hover:bg-slate-800/80 border border-slate-800 hover:border-amber-500/40 rounded-2xl flex items-center justify-between gap-3 text-left transition-all active:scale-95 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                          <div className="min-w-0">
                            <span className="block text-sm font-bold text-white truncate">
                              {isEs
                                ? 'Corregir o mejorar escenas individuales'
                                : 'Fix or Upgrade Individual Scenes'}
                            </span>
                            <span className="block text-xs text-slate-400 truncate">
                              {isEs
                                ? `${job.scenes.length} escenas · Editar descripciones, regenerar o mejorar (25 cr/escena)`
                                : `${job.scenes.length} scenes · Edit prompts, regenerate, or upgrade (25 cr/scene)`}
                            </span>
                          </div>
                        </div>
                        <ChevronUp className="w-5 h-5 text-amber-400 shrink-0" />
                      </button>

                      {/* Native Slide-Up Bottom Sheet rendered at root level outside animated container */}

                      {/* Optional Story Library switcher tucked cleanly below */}
                      {availableShowcases.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-slate-900/70 border border-slate-800 space-y-2">
                          <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                            <Video className="w-3.5 h-3.5 text-amber-400" />
                            {isEs
                              ? 'Cargar un video de ejemplo (solo vista previa)'
                              : 'Load an example video (sample preview only)'}
                          </span>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {availableShowcases.slice(0, 3).map((sc) => {
                              const rawLabel = sc.label || sc.title;
                              const localizedShowcaseLabel = localizeSampleShowcaseTitle(
                                rawLabel,
                                isEs
                              );
                              return (
                                <button
                                  key={sc.id}
                                  type="button"
                                  onClick={() => handleSelectShowcase(sc)}
                                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                                    selectedShowcaseId === sc.id
                                      ? 'bg-amber-500/20 border-amber-500/70 text-amber-200'
                                      : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                                  }`}
                                >
                                  <span className="block font-bold truncate">
                                    {localizedShowcaseLabel}
                                  </span>
                                  <span className="block text-[10px] text-slate-500 font-mono">
                                    {sc.durationSec ? `${sc.durationSec.toFixed(0)}s` : 'MP4'}
                                  </span>
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedShowcaseId('lightbulb');
                                setJob(structuredClone(PRESET_JOBS[0]));
                                setMonitorMode('remotion');
                                showToast(
                                  isEs
                                    ? '¡Se cargó "La Última Bombilla" en la vista previa!'
                                    : 'Loaded "The Last Lightbulb" into preview!',
                                  'info'
                                );
                              }}
                              className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                                selectedShowcaseId === 'lightbulb' && monitorMode === 'remotion'
                                  ? 'bg-amber-500/20 border-amber-500/70 text-amber-200'
                                  : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                              }`}
                            >
                              <span className="block font-bold truncate">
                                {isEs ? "La Bombilla '99" : "Lightbulb '99"}
                              </span>
                              <span className="block text-[10px] text-slate-500 font-mono">
                                {isEs ? 'Preajuste' : 'Preset'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* STEP 6: Export & Post (Founding Creator $14.49 Offer + ONE Unified Export 1080p MP4 Button) */}
                  {creatorStep === 6 && (
                    <div data-testid="creator-step-6" className="flex flex-col gap-5">
                      {pipelineProgress && (
                        <FullVideoProgressCard
                          progress={pipelineProgress}
                          onRetry={() =>
                            void handleGenerateFullVideo({
                              skipScenesAndVoiceover: lastPipelineSkipRef.current,
                              stayOnStep6: true,
                            })
                          }
                          onCancel={handleResetStuckRender}
                          onDismissError={() => setPipelineProgress(null)}
                        />
                      )}

                      <FoundingCreatorBanner
                        status={foundingStatus}
                        isStartingCheckout={isStartingFoundingCheckout}
                        onClaimOffer={() => void handleClaimFoundingCreator()}
                        variant="pricing"
                      />

                      <div className="p-5 sm:p-6 bg-slate-900/90 border border-slate-800 rounded-2xl shadow-xl space-y-4">
                        <div className="space-y-1">
                          <h2 className="text-lg font-bold text-white tracking-tight">
                            {wc.step6ExportHeading}
                          </h2>
                          <p className="text-xs text-slate-400">
                            {job.title || (isEs ? 'Historia sin título' : 'Untitled story')} ·{' '}
                            {!job.skitMode
                              ? `${DURATION_SCENE_TARGETS[preferredStoryLength].sceneCount} ${wc.scenesLong} · ${DURATION_SCENE_TARGETS[preferredStoryLength].durationSec}s`
                              : `${job.scenes.length} ${wc.scenesLong} · ${Math.round(storyDurationSec)}s`}{' '}
                            · 1080×1920 9:16
                          </p>
                        </div>

                        {/* ONE Unified Export 1080p MP4 Button (HEAD size > 0 verified, proxy /api/download-mp4?id=) */}
                        <button
                          type="button"
                          data-testid="unified-export-1080p-btn"
                          disabled={
                            downloadingMp4 ||
                            (Boolean(authUser) && !isCompiledMp4Verified)
                          }
                          onClick={() => void handleUnifiedExport1080p()}
                          className="w-full min-h-[54px] px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-400 disabled:border disabled:border-slate-700 disabled:shadow-none text-slate-950 font-black text-sm sm:text-base shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
                        >
                          {downloadingMp4 ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span>{isEs ? 'Iniciando descarga MP4...' : 'Starting MP4 Download...'}</span>
                            </>
                          ) : authUser && isCompiledMp4Checking ? (
                            <>
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span>{isEs ? 'Verificando archivo MP4...' : 'Verifying MP4 File...'}</span>
                            </>
                          ) : authUser ? (
                            <>
                              <Download className="w-5 h-5" />
                              <span>
                                {isEs ? 'Exportar MP4 1080p' : 'Export 1080p MP4'}
                                {isCompiledMp4Verified && compiledMediaCheck.sizeBytes
                                  ? ` (${formatBytesCompact(compiledMediaCheck.sizeBytes)})`
                                  : ''}
                              </span>
                            </>
                          ) : (
                            <>
                              <Lock className="w-5 h-5" />
                              <span>{isEs ? 'Exportar MP4 1080p' : 'Export 1080p MP4'}</span>
                            </>
                          )}
                        </button>

                        {/* Mobile Fallback: Open Video + Long-Press to Save instructions */}
                        {authUser && isCompiledMp4Verified && lastCompiled?.videoUrl ? (
                          <div
                            data-testid="step6-mobile-fallback-box"
                            className="p-3.5 rounded-xl bg-slate-950/90 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 text-xs text-slate-300 min-w-0">
                              <div className="font-bold text-white">
                                {isEs ? '¿Descarga bloqueada en móvil?' : 'Mobile download blocked?'}
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {isEs ? (
                                  <>
                                    Toca <strong>Abrir Video</strong> y mantén presionado para guardar <span className="font-mono text-slate-300">loopreel-video.mp4</span> directamente en tu teléfono.
                                  </>
                                ) : (
                                  <>
                                    Tap <strong>Open Video</strong>, then <strong>Long-Press to Save</strong> (or tap Share → Save Video) to save <span className="font-mono text-slate-300">loopreel-video.mp4</span> directly to your phone.
                                  </>
                                )}
                              </p>
                            </div>
                            <a
                              data-testid="step6-open-video-fallback-btn"
                              href={buildDownloadMp4ProxyUrl(lastCompiled.videoUrl, { inline: true })}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                              <span>{isEs ? 'Abrir Video (Mantén para guardar)' : 'Open Video (Long-Press to Save)'}</span>
                            </a>
                          </div>
                        ) : !isCompiledMp4Missing ? (
                          <div
                            data-testid="step6-mobile-fallback-pending"
                            className="p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                          >
                            <div className="space-y-0.5 text-xs text-slate-300 min-w-0">
                              <div className="font-bold text-slate-200 flex items-center gap-1.5">
                                <ExternalLink className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>
                                  {isEs
                                    ? 'Abrir Video (Disponible tras renderizar)'
                                    : 'Open Video (Long-Press to Save) — Available After Render'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-400 leading-relaxed">
                                {isAr
                                  ? authUser
                                    ? 'لا يوجد ملف MP4 مجمّع لهذا المشروع بعد. أنشئ الفيديو 9:16 في الخطوة 4 أو 5 لفتح تصدير 1080p MP4.'
                                    : 'سجّل الدخول مجاناً وأنشئ فيديو 9:16 لفتح تصدير 1080p MP4.'
                                  : isEs
                                  ? authUser
                                    ? 'Aún no hay un MP4 compilado para este proyecto. Genera tu video 9:16 en el Paso 4 o 5 para desbloquear Exportar MP4 1080p.'
                                    : 'Inicia sesión gratis y genera tu MP4 9:16 para desbloquear Exportar MP4 1080p.'
                                  : authUser
                                    ? 'No compiled MP4 yet for this project. Generate your 9:16 video in Step 4 or Step 5 to unlock 1-tap Export 1080p MP4 and the mobile Open Video (Long-Press to Save) fallback.'
                                    : 'Sign in free and generate your 9:16 MP4 to unlock both 1-tap Export 1080p MP4 and the mobile Open Video (Long-Press to Save) fallback.'}
                              </p>
                            </div>
                            {authUser && (
                              <button
                                type="button"
                                onClick={() => goToCreatorStep(5)}
                                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-amber-300 font-bold text-xs shrink-0 whitespace-nowrap cursor-pointer"
                              >
                                {isAr ? 'الانتقال للخطوة 5' : isEs ? 'Ir al Paso 5' : 'Go to Step 5'}
                              </button>
                            )}
                          </div>
                        ) : null}

                        {authUser && isCompiledMp4Verified && (
                          <ReadyToPostPack
                            input={{
                              title: job.title,
                              description: job.description,
                              style: `${job.visualStylePreset || ''} ${job.viralStyleId || ''} ${job.storyFormat || ''}`,
                              durationSec: totalDurationSec,
                              hasVoiceover: job.audio?.voiceoverEnabled !== false,
                              hasCaptions:
                                job.captions?.enabled !== false &&
                                job.captions?.captionsEnabled !== false,
                              silent: Boolean(job.skitMode),
                              hashtags: job.hashtags,
                            }}
                            showToast={(msg) => showToast(msg, 'info')}
                          />
                        )}

                        {authUser && (
                          <ReferralEarnCard
                            user={authUser}
                            compact
                            showToast={(msg) => showToast(msg, 'info')}
                            onBonusCredits={setBonusCredits}
                          />
                        )}

                        {/* Friendly Missing/Zero MP4 Banner + FREE Re-Render button */}
                        {authUser && isCompiledMp4Missing && (
                          <div
                            data-testid="step6-missing-media-banner"
                            className="p-4 rounded-xl bg-amber-950/40 border border-amber-500/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-amber-100"
                          >
                            <div className="flex items-start gap-2.5 min-w-0">
                              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                              <div className="space-y-1">
                                <div className="font-black text-amber-200">
                                  {MISSING_VIDEO_ERROR_MESSAGE}
                                </div>
                                <p className="text-[11px] text-amber-100/85 leading-relaxed">
                                  {isEs ? (
                                    <>
                                      Nuestro servidor detectó que falta este video. Toca <strong>Re-renderizar</strong> para reconstruir tu MP4 1080×1920 <strong>GRATIS (0 créditos extra)</strong>.
                                    </>
                                  ) : (
                                    <>
                                      Our server check found this video file is missing or 0 bytes. Click <strong>Re-Render</strong> to rebuild your 1080×1920 MP4 for <strong>FREE (0 extra credits deducted)</strong>.
                                    </>
                                  )}
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              data-testid="step6-free-rerender-btn"
                              disabled={isRunningPipeline}
                              onClick={() =>
                                void handleGenerateFullVideo({ freeMissingMediaRerender: true })
                              }
                              className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap shadow disabled:opacity-60"
                            >
                              {isRunningPipeline ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                              )}
                              <span>{isEs ? 'Re-renderizar (GRATIS)' : 'Re-Render (FREE)'}</span>
                            </button>
                          </div>
                        )}

                        {authUser && !isCompiledMp4Verified && !isCompiledMp4Missing && exportBlockedReason && (
                          <div
                            data-testid="step6-export-blocked-notice"
                            className="p-3.5 rounded-xl bg-rose-950/35 border border-rose-500/45 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-rose-100"
                          >
                            <div className="flex items-start gap-2 min-w-0">
                              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                              <span className="leading-relaxed">{exportBlockedReason}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => goToCreatorStep(5)}
                              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300 font-bold whitespace-nowrap cursor-pointer shrink-0"
                            >
                              {wc.step5BackToStep5}
                            </button>
                          </div>
                        )}

                        {!authUser && (
                          <p className="text-center text-xs text-slate-400">
                            {isEs
                              ? 'Inicia sesión gratis con Google para desbloquear tu descarga MP4 1080×1920.'
                              : 'Free Google sign-in unlocks your 1080×1920 MP4 download & export.'}
                          </p>
                        )}

                        {authUser && isCompiledMp4Verified && (
                          <div className="flex items-center justify-center">
                            <button
                              type="button"
                              onClick={() => setIsRenderModalOpen(true)}
                              className="text-xs text-slate-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer"
                            >
                              {isEs ? 'Recompilar video con los últimos cambios' : 'Re-compile video with latest edits'}
                            </button>
                          </div>
                        )}

                        {lastAutoPostConfirmation && (
                          <div
                            data-testid="step6-autopost-confirmation-banner"
                            className="p-3.5 rounded-xl bg-emerald-950/50 border border-emerald-500/45 text-emerald-100 text-xs space-y-2"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-start gap-2 min-w-0">
                                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                <div className="space-y-0.5 min-w-0">
                                  <div className="font-black text-emerald-200">
                                    {isEs
                                      ? '¡Publicación enviada correctamente!'
                                      : 'Post Dispatched Successfully!'}
                                  </div>
                                  <p className="text-[11px] text-emerald-100/90 leading-snug">
                                    {lastAutoPostConfirmation.message}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/40 text-indigo-200 font-bold">
                                      {lastAutoPostConfirmation.aiDisclosureLabel}
                                    </span>
                                    {lastAutoPostConfirmation.platforms.length > 0 && (
                                      <span className="text-emerald-200/80">
                                        {lastAutoPostConfirmation.platforms.join(' · ')}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                aria-label={isEs ? 'Cerrar confirmación' : 'Dismiss confirmation'}
                                onClick={() => setLastAutoPostConfirmation(null)}
                                className="p-1 rounded-lg text-emerald-300/70 hover:text-white hover:bg-emerald-900/50 cursor-pointer shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            {lastAutoPostConfirmation.successUrl && (
                              <a
                                data-testid="step6-autopost-success-link"
                                href={lastAutoPostConfirmation.successUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full min-h-[38px] px-3 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                              >
                                <ExternalLink className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                <span>
                                  {lastAutoPostConfirmation.hasPublishedPostUrl
                                    ? isEs
                                      ? 'Abrir publicación en vivo'
                                      : 'Open Published Post'
                                    : isEs
                                      ? 'Abrir enlace del video MP4'
                                      : 'Open Published Video MP4 Link'}
                                </span>
                              </a>
                            )}
                          </div>
                        )}

                        <div className="pt-3 border-t border-slate-800/80 flex flex-col sm:flex-row gap-2.5">
                          <button
                            type="button"
                            disabled={Boolean(authUser) && !isCompiledMp4Verified}
                            onClick={() => {
                              if (!authUser) {
                                void handleTryFreeVideo();
                                return;
                              }
                              if (!isCompiledMp4Verified || !lastCompiled?.videoUrl) {
                                showToast(
                                  exportBlockedReason ||
                                    (isAr
                                      ? 'قم بإنشاء ملف MP4 قبل النشر التلقائي.'
                                      : isEs
                                      ? 'Renderiza tu MP4 antes de autopublicar.'
                                      : 'Render your MP4 before auto-posting.'),
                                  'error'
                                );
                                return;
                              }
                              setAutoPostState({
                                open: true,
                                videoUrl: lastCompiled.videoUrl,
                                coverUrl: lastCompiled.coverUrl || '',
                              });
                            }}
                            className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed shadow"
                          >
                            {authUser ? <Send className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                            <span>
                              {authUser
                                ? wc.step6AutoPostCta
                                : isAr
                                  ? 'سجّل مجاناً للنشر التلقائي'
                                  : isEs
                                  ? 'Regístrate Gratis para Autopublicar'
                                  : 'Sign Up Free to Auto-Post'}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setActiveTab('pricing')}
                            className="min-h-[48px] px-4 py-3 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-200 border border-slate-800 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer"
                          >
                            <Crown className="w-4 h-4 text-amber-400" />
                            <span>{isEs ? 'Ver Planes' : 'View Plans'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                  </div>
                </>
              )}
              </React.Suspense>
            </main>
          )}
        </>
      )}

      {/* Fixed Bottom Thumb-Zone Footer: ← Back and Continue > */}
      {showCreatorWizardChrome && (
        <div
          data-testid="creator-sticky-footer"
          className="shrink-0 z-[45] border-t border-slate-800/90 bg-slate-950/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
        >
          <div className="max-w-[1024px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
            <button
              type="button"
              data-testid="creator-back-btn"
              onClick={() => {
                if (creatorStep > 1) {
                  goToCreatorStep((creatorStep - 1) as 1 | 2 | 3 | 4 | 5 | 6);
                } else if (!authUser) {
                  setGuestShowAdvancedStudio(false);
                }
              }}
              disabled={creatorStep === 1 && Boolean(authUser)}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-200 text-sm font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed transition-all active:scale-95"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>{wc.back}</span>
            </button>

            {creatorStep === 4 && authUser && !hasUserCompiledMp4 ? (
              <button
                type="button"
                data-testid="creator-footer-generate-video-btn"
                disabled={isRunningPipeline}
                onClick={() => void handleGenerateFullVideo()}
                className="min-h-[44px] flex-1 sm:flex-none sm:min-w-[200px] px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-300 hover:from-emerald-300 hover:to-teal-200 text-slate-950 text-sm font-black flex items-center justify-center gap-1.5 cursor-pointer shadow-md transition-all active:scale-95 disabled:opacity-60"
              >
                {isRunningPipeline ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span className="truncate">
                      {pipelineProgress?.stageIndex || 1}/3 {wc.building}
                    </span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span className="truncate">{wc.generateVideo}</span>
                  </>
                )}
              </button>
            ) : creatorStep < 6 ? (
              <button
                type="button"
                data-testid="creator-continue-btn"
                aria-disabled={creatorStep === 1 && !job.skitMode && step1DraftTopic.trim().length < 3 ? 'true' : undefined}
                onClick={() => {
                  if (
                    creatorStep === 1 &&
                    !job.skitMode &&
                    step1DraftTopic.trim().length < 3
                  ) {
                    setStep1EmptyError(true);
                    setStep1EmptyErrorVersion((v) => v + 1);
                    showToast(wc.emptyIdeaError, 'info');
                    return;
                  }
                  goToCreatorStep(Math.min(6, creatorStep + 1) as 1 | 2 | 3 | 4 | 5 | 6);
                }}
                className={`min-h-[44px] flex-1 sm:flex-none sm:min-w-[180px] px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-400 text-slate-950 text-sm font-bold flex items-center justify-center gap-1.5 shadow-md shadow-amber-500/15 transition-all active:scale-95 ${
                  creatorStep === 1 && !job.skitMode && step1DraftTopic.trim().length < 3
                    ? 'opacity-55 cursor-not-allowed'
                    : 'hover:from-amber-400 hover:to-amber-300 cursor-pointer'
                }`}
              >
                <span className="truncate">{wc.continue}</span>
                <ChevronRight className="w-4 h-4 shrink-0" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="creator-footer-export-btn"
                disabled={downloadingMp4 || (Boolean(authUser) && !isCompiledMp4Verified)}
                onClick={() => void handleUnifiedExport1080p()}
                title={authUser && !isCompiledMp4Verified ? exportBlockedReason : undefined}
                className="min-h-[44px] flex-1 sm:flex-none sm:min-w-[190px] px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-emerald-400 hover:from-emerald-400 hover:to-emerald-300 disabled:from-slate-800 disabled:to-slate-800 disabled:text-slate-500 disabled:border disabled:border-slate-700 text-slate-950 text-sm font-bold flex items-center justify-center gap-1.5 cursor-pointer disabled:cursor-not-allowed shadow-md transition-all active:scale-95"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span className="truncate">{wc.exportMp4}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Studio Footer (hidden inside locked native 6-step creator viewport) */}
      {!showCreatorWizardChrome && (
      <footer className="border-t border-[#262934] bg-[#0D0E12] mt-6 pb-[calc(env(safe-area-inset-bottom)+13rem)] sm:pb-6">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-[#9CA3AF]">
          <span className="inline-flex items-center gap-2">
            <img
              src="/assets/branding/app_icon_192.jpg"
              alt="LoopReel Studio logo"
              className="w-6 h-6 rounded-md object-cover ring-1 ring-[#E06D53]/50"
            />
            <span>
              LoopReel Studio ·{' '}
              <a
                href="https://tryloopreel.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#F5F5F7] hover:text-[#F28B74] transition-colors"
              >
                tryloopreel.com
              </a>
            </span>
          </span>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/privacy"
              data-testid="footer-privacy-link"
              onClick={(e) => {
                e.preventDefault();
                navigateWithUtm('/privacy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#F28B74] transition-colors"
            >
              {appUi.footerPrivacy}
            </a>
            <span aria-hidden="true" className="text-[#262934]">·</span>
            <a
              href="/terms"
              data-testid="footer-terms-link"
              onClick={(e) => {
                e.preventDefault();
                navigateWithUtm('/terms');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#F28B74] transition-colors"
            >
              {appUi.footerTerms}
            </a>
            <span aria-hidden="true" className="text-[#262934]">·</span>
            <a
              href="/hook-generator"
              onClick={(e) => {
                e.preventDefault();
                navigateWithUtm('/hook-generator');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#F28B74] transition-colors"
            >
              {appUi.footerHooks}
            </a>
            <span aria-hidden="true" className="text-[#262934]">·</span>
            <a
              href="mailto:support@tryloopreel.com"
              className="hover:text-[#F28B74] transition-colors"
            >
              support@tryloopreel.com
            </a>
            <span aria-hidden="true" className="text-[#262934]">·</span>
            <button
              type="button"
              data-testid="footer-plans-passes-btn"
              onClick={() => {
                openPreviewTool('pricing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#F28B74] transition-colors cursor-pointer"
            >
              {appUi.footerPlans}
            </button>
          </div>
        </div>
      </footer>
      )}

      {/* Step 5 Native Slide-Up Bottom Sheet (root-level so fixed overlay fills full viewport) */}
      {isSceneDrawerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center"
          role="dialog"
          aria-modal="true"
          aria-label={
            isEs ? 'Corregir o mejorar escenas individuales' : 'Fix or Upgrade Individual Scenes'
          }
          data-testid="scene-drawer-content"
        >
          <button
            type="button"
            aria-label={isEs ? 'Cerrar panel de escenas' : 'Close scenes sheet'}
            onClick={() => setIsSceneDrawerOpen(false)}
            className="fixed inset-0 bg-black/70 backdrop-blur-sm cursor-pointer backdrop-fade-in"
          />
          <div className="relative z-10 w-full max-w-[720px] max-h-[86dvh] bg-slate-950 border-t border-x border-slate-800 rounded-t-3xl shadow-2xl flex flex-col sheet-slide-up">
            {/* Drag Handle */}
            <div
              aria-hidden="true"
              data-testid="scene-sheet-drag-handle"
              className="w-12 h-1.5 rounded-full bg-slate-700 mx-auto mt-2.5 mb-1 shrink-0"
            />
            {/* Sheet Header */}
            <div className="px-4 sm:px-5 py-3 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold text-white truncate">
                  {isEs
                    ? 'Corregir o mejorar escenas individuales'
                    : 'Fix or Upgrade Individual Scenes'}
                </h3>
                <p className="text-[11px] text-slate-400 truncate">
                  {isEs
                    ? `${job.scenes.length} escenas · Video IA Real cuesta 25 cr/escena`
                    : `${job.scenes.length} scenes · True AI Video is 25 cr/scene`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSceneDrawerOpen(false)}
                data-testid="close-scene-sheet-btn"
                aria-label={isEs ? 'Cerrar panel de escenas' : 'Close scenes sheet'}
                className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-300 flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto overscroll-contain p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] space-y-4">
              {authUser && (
                <button
                  type="button"
                  data-testid="drawer-rerender-mp4-btn"
                  disabled={isRunningPipeline}
                  onClick={() => {
                    setIsSceneDrawerOpen(false);
                    void handleGenerateFullVideo({ skipScenesAndVoiceover: true });
                  }}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/50 text-[#F8FAFC] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-95 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isRunningPipeline ? 'animate-spin' : ''}`} />
                  <span>
                    {isEs
                      ? 'Re-renderizar MP4 con escenas actualizadas'
                      : 'Re-render MP4 with Updated Scenes'}
                  </span>
                </button>
              )}
              <ReviewQueue
                section="scenes"
                isOwner={isVerifiedOwner}
                ownerUnlimited={ownerUnlimited}
                job={job}
                onChange={setJob}
                onSelectSceneForPreview={(idx) => {
                  handleSelectSceneForPreview(idx);
                  setIsSceneDrawerOpen(false);
                }}
                userSettings={userSettings}
                userProfile={effectiveUserProfile}
                onDeductCredits={handleDeductCredits}
                onOpenUpgradeModal={openUpgradeModal}
                guidedTopic={guidedTopic}
                onShowToast={showToast}
                availableVideoPasses={availableVideoPasses}
                onRefreshPasses={() => refreshVideoPasses(authUser)}
                onPassNotice={setPassBanner}
              />
            </div>
          </div>
        </div>
      )}

      {/* Keep ONLY one bottom navigation bar visible at a time (hide PreviewBottomBar inside Create wizard so its raised Create button never overlaps Continue > / Export MP4) */}
      {!showCreatorWizardChrome && (
        <>
          <div aria-hidden="true" className="h-[calc(74px+env(safe-area-inset-bottom))] shrink-0" />
          <PreviewBottomBar
            section={previewSection}
            moreOpen={isPreviewMoreOpen}
            onHome={() => goPreviewHome(false)}
            onInspire={() => {
              setPreviewSection('inspire');
              setIsPreviewMoreOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onCreate={() => handleOpenCreateStoryWizard()}
            onVideos={() => {
              setPreviewSection('videos');
              setIsPreviewMoreOpen(false);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onMore={() => setIsPreviewMoreOpen(true)}
          />
        </>
      )}
      <PreviewMoreDrawer
        open={isPreviewMoreOpen}
        isVerifiedOwner={isVerifiedOwner}
        onClose={() => setIsPreviewMoreOpen(false)}
        onPricing={() => openPreviewTool('pricing')}
        onTransform={() => {
          setPreviewSection('home');
          setBabyStepsConfig(null);
          setGuestShowAdvancedStudio(true);
          handleOpenTransformSection();
        }}
        onTrueAiVideo={() => {
          openPreviewTool('scenes');
          if (step1DraftTopic.trim().length < 3 && !job.skitMode) {
            setCreatorStep(1);
            setStep1EmptyError(true);
            setStep1EmptyErrorVersion((v) => v + 1);
            showToast(wc.emptyIdeaError, 'info');
            return;
          }
          setCreatorStep(3);
        }}
        onInvite={() => setIsRewardCenterOpen(true)}
        onAutopilot={() => openPreviewTool(isVerifiedOwner ? 'owner' : 'settings')}
        onClassicEditor={() => {
          openPreviewTool('scenes');
          setCreatorStep(1);
        }}
        onSettings={() => openPreviewTool('settings')}
        onConnections={() => openPreviewTool(isVerifiedOwner ? 'connections' : 'settings')}
        onResetLumiPosition={() => showToast(appCopy.lumi.resetToast, 'info')}
      />

      {/* Modals */}
      <React.Suspense fallback={null}>
      {isRenderModalOpen && (
      <RenderModal
        isOpen={isRenderModalOpen}
        onClose={() => setIsRenderModalOpen(false)}
        job={job}
        isSignedIn={Boolean(authUser)}
        freeTrialEligible={freeTrialState.eligible}
        freeTrialUsed={freeTrialState.used}
        onSignInForFreeTrial={handleTryFreeVideo}
        onFreeTrialCompleted={handleFreeTrialCompleted}
        onOpenPlans={() => {
          setIsRenderModalOpen(false);
          openPreviewTool('pricing');
        }}
        foundingStatus={foundingStatus}
        onClaimFoundingCreator={() => void handleClaimFoundingCreator()}
        onRenderComplete={handleRenderComplete}
        onOpenAutoPost={(videoUrl, coverUrl) => {
          setIsRenderModalOpen(false);
          setAutoPostState({ open: true, videoUrl, coverUrl });
        }}
      />
      )}

      {isDraftsModalOpen && (
      <DraftsManagerModal
        isOpen={isDraftsModalOpen}
        onClose={() => setIsDraftsModalOpen(false)}
        activeJobId={job.jobId}
        onSelectJob={(nextJob) => {
          setJob(nextJob);
          setLastCompiled(null);
        }}
        onShowToast={showToast}
      />
      )}

      {isStoryModalOpen && (
      <StoryPlayerModal
        isOpen={isStoryModalOpen}
        onClose={() => setIsStoryModalOpen(false)}
        job={job}
      />
      )}

      <AiAssistantModal
        isOpen={isAiAssistantOpen}
        onOpen={() => setIsAiAssistantOpen(true)}
        onClose={() => setIsAiAssistantOpen(false)}
        onToast={showToast}
        aboveBottomNav
        inWizard={showCreatorWizardChrome}
        authUser={authUser}
        isVerifiedOwner={isVerifiedOwner}
        context={{
          currentTitle: job.title,
          sceneCount: job.scenes.length,
          hasWebhook: Boolean(userSettings.webhookUrl?.trim()),
          hasVoiceover: hasRealVoiceover,
          activeTab,
          activeStep: showCreatorWizardChrome ? creatorStep : undefined,
          activeStepLabel: showCreatorWizardChrome ? activeStepMeta?.label : undefined,
          skitMode: Boolean(job.skitMode),
          voiceoverEnabled: job.audio?.voiceoverEnabled !== false,
          captionsEnabled:
            job.captions?.enabled !== false && job.captions?.captionsEnabled !== false,
          artStyle: job.visualStylePreset,
          viralStyleId: job.viralStyleId,
          promptText: guidedTopic || job.scenes[0]?.promptNotes || job.title,
          isRunningPipeline,
          renderError: pipelineProgress?.stage === 'error' ? pipelineProgress.error || pipelineProgress.detail : undefined,
          lastAudioError: undefined,
        }}
        onSelectTopic={(topic) => {
          setGuidedTopic(topic);
          setExternalIdea({
            text: topic,
            version: Date.now(),
          });
          if (!guestShowAdvancedStudio) {
            goPreviewHome(true);
          }
          if (job.skitMode && job.scenes.length > 0) {
            setJob((prev) => ({
              ...prev,
              scenes: prev.scenes.map((s, idx) =>
                idx === 0 ? { ...s, promptNotes: topic } : s
              ),
            }));
          }
          setIsAiAssistantOpen(false);
          if (guestShowAdvancedStudio) {
            setActiveTab('scenes');
            goToCreatorStep(1);
          }
          showToast('Viral hook loaded into Story Studio!', 'success');
        }}
        onFixSilentSkit={handleFixSilentSkit}
        onFixStoryMode={handleFixStoryMode}
        onResetRender={handleResetStuckRender}
        onShowToast={showToast}
      />

      {autoPostState.open && (
      <AutoPostModal
        isOpen={autoPostState.open}
        onClose={() => setAutoPostState((s) => ({ ...s, open: false }))}
        job={job}
        videoUrl={
          autoPostState.videoUrl ||
          (lastCompiled && !lastCompiled.isSample ? lastCompiled.videoUrl : '')
        }
        coverUrl={
          autoPostState.coverUrl ||
          (lastCompiled && !lastCompiled.isSample ? lastCompiled.coverUrl : '')
        }
        userSettings={userSettings}
        isSignedIn={Boolean(authUser)}
        isVerifiedOwner={isVerifiedOwner}
        isRendering={isRunningPipeline}
        renderProgress={pipelineProgress}
        onCancelRender={handleResetStuckRender}
        onSignInForFreeTrial={() => {
          setAutoPostState((s) => ({ ...s, open: false }));
          void handleTryFreeVideo();
        }}
        onRenderFirst={() => {
          void handleGenerateFullVideo({ stayOnStep6: true });
        }}
        onPublished={(confirmation) => {
          if (confirmation) {
            setLastAutoPostConfirmation(confirmation);
          }
          updateDraftStatusAsync(job.jobId, 'published').catch(() => {});
        }}
        onShowToast={showToast}
      />
      )}

      {isSubscriptionModalOpen && (
      <SubscriptionModal
        authUid={authUser?.uid}
        isOpen={isSubscriptionModalOpen}
        onClose={() => {
          setIsSubscriptionModalOpen(false);
          setSubscriptionModalNotice(null);
        }}
        initialPlanId={subscriptionModalTier}
        stripeCheckoutUrl={userSettings.stripeCheckoutUrl}
        stripeStarterUrl={userSettings.stripeStarterUrl}
        stripeCreatorDailyUrl={userSettings.stripeCreatorDailyUrl}
        stripeAgencyProUrl={userSettings.stripeAgencyProUrl}
        stripeSingleAiVideoUrl={userSettings.stripeSingleAiVideoUrl}
        planName={userSettings.stripePlanName}
        availableVideoPasses={availableVideoPasses}
        freeTrialUsed={freeTrialState.used}
        customNotice={subscriptionModalNotice}
        onTryFreeVideo={handleTryFreeVideo}
        isBuyingPass={isBuyingPass}
        onBuySingleAiVideoPass={handleBuySingleAiVideoPass}
        foundingStatus={foundingStatus}
        onClaimFoundingCreator={() => void handleClaimFoundingCreator()}
      />
      )}

      {isRewardCenterOpen && (
      <RewardCenterModal
        open={isRewardCenterOpen}
        onClose={() => setIsRewardCenterOpen(false)}
        authUser={authUser}
        freeTrialUsed={freeTrialState.used}
        onStartFreeVideo={() => {
          setGuestShowAdvancedStudio(false);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onOpenSignIn={() => void handleTryFreeVideo()}
        onOpenPricing={() => {
          setSubscriptionModalTier('creator_daily');
          setIsSubscriptionModalOpen(true);
        }}
        onToast={showToast}
      />
      )}

      {isBrandLogoModalOpen && (
      <BrandLogoModal
        isOpen={isBrandLogoModalOpen}
        onClose={() => setIsBrandLogoModalOpen(false)}
        onShowToast={showToast}
      />
      )}
      </React.Suspense>

      {/* Toast Notification (top below header on mobile to never overlap Continue >, Export MP4, Lumi, or cards) */}
      {toast && (
        <div
          key={toast.id}
          role="status"
          data-testid="app-toast"
          className={`fixed top-[calc(env(safe-area-inset-top)+68px)] left-3 right-3 sm:left-auto sm:right-6 sm:w-full sm:max-w-md z-[90] px-4 py-3 rounded-2xl border shadow-2xl text-xs font-semibold flex items-center gap-2.5 backdrop-blur-md ${
            toast.type === 'error'
              ? 'bg-[#171920]/95 border-[#E06D53]/60 text-[#F5F5F7]'
              : 'bg-[#171920]/95 border-[#262934] text-[#F5F5F7]'
          }`}
        >
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#E06D53] shrink-0" />
          ) : toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#E06D53] shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#E06D53] shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
      <GuestExitFeedbackModal
        enabled={authReady && !authUser && !isHookGeneratorRoute && !isPrivacyRoute && !isTermsRoute}
        onTryLynxStory={() => {
          setExternalIdea({
            text: LYNX_STRAY_KITTEN_STORY.title,
            version: Date.now(),
            styleLabel: LYNX_STRAY_KITTEN_STORY.label,
          });
          goPreviewHome(true);
        }}
        onBuildFreeStory={() => goPreviewHome(true)}
      />
      <OfflineIndicator />
    </div>
  );
}

export default App;
