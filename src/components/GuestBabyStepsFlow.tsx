import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Lock,
  Mic,
  Music,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Type,
  Upload,
  Volume2,
  Wand2,
  X,
} from 'lucide-react';
import {
  buildInstantStoryPreview,
  getTemplatePackById,
  savePendingIdea,
  TEMPLATE_PACKS,
  type InstantStoryPreview,
  type TemplatePack,
} from '../data/templatePacks';
import {
  MAX_CUSTOM_PROMPT_LENGTH,
  TRANSFORM_CLIP_DURATION_SEC,
  TRANSFORM_CREDIT_COST,
  TRANSFORM_TEMPLATE_GROUPS,
  TRANSFORM_TEMPLATES,
  getTransformTemplatesByGroup,
  validateTransformSafety,
  type TransformTemplate,
  type TransformTemplateGroupId,
  type TransformTemplateId,
} from '../data/transformTemplates';
import {
  WIZARD_ART_STYLES,
  WIZARD_CAPTION_STYLES,
  WIZARD_MUSIC_PRESETS,
  WIZARD_VOICES,
  getWizardArtStyleById,
  getWizardCaptionCardById,
  getWizardMusicById,
  type WizardArtStyleId,
  type WizardCaptionCardId,
  type WizardMusicId,
} from '../data/seriesWizardData';
import type { AutopilotVoice } from '../data/autopilotFirestore';
import {
  processUploadedTransformFile,
  type ProcessedTransformMedia,
} from '../utils/transformMedia';
import {
  playMusicFallbackCadence,
  speakNarration,
  stopMusicFallback,
  stopSpeech,
  unlockPreviewAudioContext,
} from '../utils/speechAudio';
import {
  logPreviewCreatedOnce,
  logTransformUploadOnce,
  logTryFreeClickOnce,
} from '../data/activityTracker';
import { TransformTemplateArtwork } from './TransformTemplateArtwork';
import {
  ArtStyleCardArtwork,
  StoryNicheArtwork,
} from './CinematicCardArtwork';
import { SceneImageWithFallback } from './SceneImageWithFallback';
import {
  PreviewGenerationProgress,
  type PreviewGenerationState,
} from './PreviewGenerationProgress';
import { GuestUnlockCard, type GuestUnlockEmailCredentials } from './GuestUnlockCard';
import { friendlyAuthError, sendEmailPasswordReset } from '../firebase';
import {
  hasGuestFeedbackEngagement,
  markGuestPreviewSeen,
  requestGuestExitFeedback,
} from '../data/exitFeedback';
import { useAppLanguage } from '../data/i18n';

export type BabyStepsMode = 'story' | 'transform';

export interface BabyStepsLaunchConfig {
  mode: BabyStepsMode;
  startStep?: 1 | 2;
  nicheId?: TemplatePack['id'];
  transformTemplateId?: TransformTemplateId;
  initialIdea?: string;
}

export interface BabyStepsSavePayload {
  mode: BabyStepsMode;
  unlockAuth?:
    | { method: 'google' | 'apple' }
    | ({ method: 'email' } & GuestUnlockEmailCredentials);
  preview?: InstantStoryPreview;
  artStyleId: WizardArtStyleId;
  voice: AutopilotVoice;
  captionStyleId: WizardCaptionCardId;
  musicId: WizardMusicId;
  transformTemplateId: TransformTemplateId;
  uploadedMedia: ProcessedTransformMedia | null;
  referenceImages?: ProcessedTransformMedia[];
  characterLock?: boolean;
  customPrompt: string;
  captionsEnabled: boolean;
  captionText: string;
  hasPermission: boolean;
}

interface GuestBabyStepsFlowProps {
  isSignedIn: boolean;
  launchConfig: BabyStepsLaunchConfig;
  onClose: () => void;
  onSyncStoryPreview: (preview: InstantStoryPreview) => void;
  onSaveVideo: (payload: BabyStepsSavePayload) => Promise<void> | void;
  onOpenPlansAfterEnd?: () => void;
}

const TOTAL_STEPS = 5;

const STEP_LABELS = [
  'Pick your style',
  'Idea or upload',
  'Look & sound',
  'Preview',
  'Save video',
] as const;

const STEP_LABELS_ES = [
  'Elige estilo',
  'Idea o foto',
  'Estilo y voz',
  'Vista previa',
  'Guardar video',
] as const;

const QUICK_DO_IDEAS: Array<{
  id: string;
  label: string;
  labelEs: string;
  text: string;
  textEs: string;
  packId: TemplatePack['id'];
}> = [
  {
    id: 'groceries',
    label: 'Stranger paid for groceries',
    labelEs: 'Un desconocido pagó sus compras',
    text: 'A stranger paid for her groceries, then she found the note tucked inside the bag...',
    textEs: 'Un desconocido pagó sus compras en la caja, y luego ella encontró una nota doblada dentro de la bolsa...',
    packId: 'true_story',
  },
  {
    id: 'baby_monitor',
    label: '3:12 AM baby monitor',
    labelEs: 'Monitor de bebé a las 3:12 AM',
    text: 'At 3:12 AM my baby monitor picked up a whisper from the hallway—even though we live alone',
    textEs: 'A las 3:12 AM mi monitor de bebé captó un susurro en el pasillo, aunque vivimos solos...',
    packId: 'horror',
  },
  {
    id: 'coworker',
    label: 'Coworker stole my deck',
    labelEs: 'Mi compañero robó mi presentación',
    text: 'My coworker kept taking credit for my slides, so I sent the CEO one hidden version',
    textEs: 'Mi compañero se llevaba todo el crédito por mis diapositivas, así que le envié al director una versión oculta...',
    packId: 'reddit_story',
  },
];

export const GuestBabyStepsFlow: React.FC<GuestBabyStepsFlowProps> = ({
  isSignedIn,
  launchConfig,
  onClose,
  onSyncStoryPreview,
  onSaveVideo,
  onOpenPlansAfterEnd,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const stepLabels = isEs ? STEP_LABELS_ES : STEP_LABELS;
  const initialPack = getTemplatePackById(launchConfig.nicheId || 'true_story');
  const [step, setStep] = useState<number>(launchConfig.startStep || 1);
  const [mode, setMode] = useState<BabyStepsMode>(launchConfig.mode || 'story');

  // Step 1 & 2 Story state (defaults preselected so Continue always works)
  const [selectedNicheId, setSelectedNicheId] = useState<TemplatePack['id']>(initialPack.id);
  const [storyIdea, setStoryIdea] = useState<string>(
    launchConfig.initialIdea?.trim() || initialPack.idea
  );

  // Step 1 & 2 Transform state
  const [transformGroup, setTransformGroup] = useState<TransformTemplateGroupId>(() => {
    const t = TRANSFORM_TEMPLATES.find((x) => x.id === (launchConfig.transformTemplateId || 'none'));
    return t?.groups[0] || 'trending';
  });
  const [selectedTransformId, setSelectedTransformId] = useState<TransformTemplateId>(
    launchConfig.transformTemplateId || 'none'
  );
  const [uploadedMedia, setUploadedMedia] = useState<ProcessedTransformMedia | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState('');
  const [hasPermission, setHasPermission] = useState(false);
  const [transformCaptionsEnabled, setTransformCaptionsEnabled] = useState(true);
  const [transformCaptionText, setTransformCaptionText] = useState('');
  const [safetyError, setSafetyError] = useState<string | null>(null);

  // Step 3 Style + Voice + Caption + Music (all defaults preselected)
  const [artStyleId, setArtStyleId] = useState<WizardArtStyleId>('modern_cartoon');
  const [voice, setVoice] = useState<AutopilotVoice>(initialPack.voice);
  const [captionStyleId, setCaptionStyleId] = useState<WizardCaptionCardId>('purple_pill');
  const [musicId, setMusicId] = useState<WizardMusicId>('brilliant_symphony');
  const [playingVoiceId, setPlayingVoiceId] = useState<AutopilotVoice | null>(null);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const [playingMusicId, setPlayingMusicId] = useState<WizardMusicId | null>(null);
  const [musicHint, setMusicHint] = useState<string | null>(null);

  // Step 4 Preview state
  const [genState, setGenState] = useState<PreviewGenerationState>({ status: 'idle' });
  const [storyPreview, setStoryPreview] = useState<InstantStoryPreview | null>(null);
  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [activeWordIdx, setActiveWordIdx] = useState(0);
  const [isPlayingPreviewVoice, setIsPlayingPreviewVoice] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  // Step 5 Save state
  const [isSaving, setIsSaving] = useState(false);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageTimersRef = useRef<number[]>([]);
  const containerRef = useRef<HTMLElement | null>(null);

  const selectedPack = useMemo(() => getTemplatePackById(selectedNicheId), [selectedNicheId]);
  const selectedTransform: TransformTemplate = useMemo(
    () =>
      TRANSFORM_TEMPLATES.find((t) => t.id === selectedTransformId) || TRANSFORM_TEMPLATES[0],
    [selectedTransformId]
  );
  const selectedArtStyle = useMemo(() => getWizardArtStyleById(artStyleId), [artStyleId]);
  const selectedCaptionCard = useMemo(
    () => getWizardCaptionCardById(captionStyleId),
    [captionStyleId]
  );
  const selectedMusic = useMemo(() => getWizardMusicById(musicId), [musicId]);
  const visibleTransformTemplates = useMemo(
    () => getTransformTemplatesByGroup(transformGroup),
    [transformGroup]
  );

  // Reduced motion listener
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const sync = () => setReducedMotion(mq.matches);
    sync();
    mq.addEventListener?.('change', sync);
    return () => mq.removeEventListener?.('change', sync);
  }, []);

  // Cleanup audio / speech / timers on unmount
  const clearStageTimers = useCallback(() => {
    for (const id of stageTimersRef.current) window.clearTimeout(id);
    stageTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearStageTimers();
      stopSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [clearStageTimers]);

  // Sync external launch config updates
  useEffect(() => {
    setMode(launchConfig.mode || 'story');
    setStep(launchConfig.startStep || 1);
    if (launchConfig.nicheId) {
      const p = getTemplatePackById(launchConfig.nicheId);
      setSelectedNicheId(p.id);
      setVoice(p.voice);
      setStoryIdea(launchConfig.initialIdea?.trim() || p.idea);
    } else if (launchConfig.initialIdea?.trim()) {
      setStoryIdea(launchConfig.initialIdea.trim());
    }
    if (launchConfig.transformTemplateId) {
      setSelectedTransformId(launchConfig.transformTemplateId);
      const t = TRANSFORM_TEMPLATES.find((x) => x.id === launchConfig.transformTemplateId);
      if (t?.groups[0]) setTransformGroup(t.groups[0]);
    }
    setGenState({ status: 'idle' });
    setSaveNotice(null);
  }, [launchConfig]);

  // Scroll smoothly to top of flow card when step changes
  const scrollToFlowTop = useCallback(() => {
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // Build preview with exciting staged progress when entering Step 4
  const runPreviewStageBuild = useCallback(() => {
    clearStageTimers();
    stopSpeech();
    setIsPlayingPreviewVoice(false);
    setActiveSceneIdx(0);
    setActiveWordIdx(0);
    logTryFreeClickOnce();

    if (mode === 'story') {
      const effectiveIdea = storyIdea.trim() || selectedPack.idea;
      const built = buildInstantStoryPreview(effectiveIdea, selectedPack);
      const customized: InstantStoryPreview = {
        ...built,
        visualStylePreset: selectedArtStyle.label,
        voice,
        voiceLabel: `${voice} (${WIZARD_VOICES.find((v) => v.id === voice)?.tags.join(' · ') || 'Narrator'})`,
        captionStyle: selectedCaptionCard.mappedStyle,
        captionLabel: selectedCaptionCard.label,
        highlightColor: selectedCaptionCard.highlightColor,
      };

      if (reducedMotion) {
        setStoryPreview(customized);
        savePendingIdea(customized);
        onSyncStoryPreview(customized);
        logPreviewCreatedOnce();
        setGenState({ status: 'done', percent: 100 });
        return;
      }

      setGenState({ status: 'running', stepIndex: 0, percent: 20 });
      stageTimersRef.current = [
        window.setTimeout(() => setGenState({ status: 'running', stepIndex: 1, percent: 50 }), 240),
        window.setTimeout(() => setGenState({ status: 'running', stepIndex: 2, percent: 78 }), 520),
        window.setTimeout(() => setGenState({ status: 'running', stepIndex: 3, percent: 94 }), 760),
        window.setTimeout(() => {
          setStoryPreview(customized);
          savePendingIdea(customized);
          onSyncStoryPreview(customized);
          logPreviewCreatedOnce();
          setGenState({ status: 'done', percent: 100 });
        }, 980),
      ];
    } else {
      // Transform instant style preview (ZERO paid API generation — true AI clip runs only after Step 5 Save & confirm)
      if (reducedMotion) {
        logPreviewCreatedOnce();
        setGenState({ status: 'done', percent: 100 });
        return;
      }

      setGenState({ status: 'running', stepIndex: 0, percent: 24 });
      stageTimersRef.current = [
        window.setTimeout(() => setGenState({ status: 'running', stepIndex: 1, percent: 56 }), 240),
        window.setTimeout(() => setGenState({ status: 'running', stepIndex: 2, percent: 82 }), 520),
        window.setTimeout(() => {
          logPreviewCreatedOnce();
          setGenState({ status: 'done', percent: 100 });
        }, 840),
      ];
    }
  }, [
    clearStageTimers,
    mode,
    onSyncStoryPreview,
    reducedMotion,
    selectedArtStyle.label,
    selectedCaptionCard.highlightColor,
    selectedCaptionCard.label,
    selectedCaptionCard.mappedStyle,
    selectedPack,
    storyIdea,
    voice,
  ]);

  useEffect(() => {
    if (step === 4) {
      runPreviewStageBuild();
    }
  }, [step, runPreviewStageBuild]);

  // Animate 9:16 preview scene & kinetic captions on Step 4 when ready
  const previewReady = genState.status === 'done' && (mode === 'transform' || Boolean(storyPreview));

  // Preview ready only arms exit feedback; it must not open popup/card.
  useEffect(() => {
    if (!isSignedIn && step === 4 && previewReady) markGuestPreviewSeen();
  }, [isSignedIn, step, previewReady]);

  useEffect(() => {
    if (step !== 4 || !previewReady || reducedMotion) return;
    const wordTimer = window.setInterval(() => {
      setActiveWordIdx((w) => w + 1);
    }, 380);
    const sceneTimer =
      mode === 'story' && storyPreview
        ? window.setInterval(() => {
            setActiveSceneIdx((idx) => (idx + 1) % Math.max(1, storyPreview.scenes.length));
            setActiveWordIdx(0);
          }, 3400)
        : null;

    return () => {
      window.clearInterval(wordTimer);
      if (sceneTimer !== null) window.clearInterval(sceneTimer);
    };
  }, [step, previewReady, reducedMotion, mode, storyPreview]);

  // Voice preview handler (free browser speech + WebAudio cadence fallback, zero paid cost)
  const handlePreviewVoice = (voiceId: AutopilotVoice) => {
    setVoiceHint(null);
    stopMusicFallback();
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingMusicId(null);
    }
    if (playingVoiceId === voiceId) {
      stopSpeech();
      setPlayingVoiceId(null);
      return;
    }
    const meta = WIZARD_VOICES.find((v) => v.id === voiceId);
    const sampleLine =
      storyIdea.trim().slice(0, 120) ||
      'Nobody noticed the note tucked inside the grocery bag until she got home.';
    setPlayingVoiceId(voiceId);
    speakNarration(
      sampleLine,
      meta?.rate || 1,
      () => setPlayingVoiceId(voiceId),
      () => setPlayingVoiceId(null),
      () => {
        setPlayingVoiceId(null);
        setVoiceHint('Audio preview ready — full studio voice renders on export.');
      },
      meta?.pitch || 1
    );
  };

  // Music preview handler (existing stock audio + WebAudio fallback, zero paid cost)
  const handlePreviewMusic = (presetId: WizardMusicId) => {
    setMusicHint(null);
    unlockPreviewAudioContext();
    stopSpeech();
    setPlayingVoiceId(null);
    stopMusicFallback();
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (playingMusicId === presetId) {
      setPlayingMusicId(null);
      return;
    }
    const triggerFallback = () => {
      const ok = playMusicFallbackCadence(presetId, () => setPlayingMusicId(null));
      if (!ok) {
        setPlayingMusicId(null);
        setMusicHint('Music selection saved — full soundtrack mixes automatically on export.');
      }
    };
    const preset = getWizardMusicById(presetId);
    if (!preset.url) {
      setPlayingMusicId(presetId);
      triggerFallback();
      return;
    }
    try {
      const audio = new Audio(preset.url);
      audio.volume = 0.35;
      audioRef.current = audio;
      setPlayingMusicId(presetId);
      audio.onended = () => setPlayingMusicId(null);
      audio.onerror = () => triggerFallback();
      audio.play().catch(() => triggerFallback());
    } catch {
      triggerFallback();
    }
  };

  const handleFileSelected = async (file: File | null | undefined) => {
    if (!file) return;
    setUploadError(null);
    setSafetyError(null);
    setIsReadingFile(true);
    try {
      const processed = await processUploadedTransformFile(file);
      setUploadedMedia(processed);
      logTransformUploadOnce();
    } catch (err: any) {
      setUploadError(err?.message || 'Could not load that file. Please try JPG, PNG, WebP, MP4, or MOV.');
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleContinue = () => {
    setSafetyError(null);
    setSaveNotice(null);

    if (step === 2 && mode === 'transform' && customPrompt.trim()) {
      const safety = validateTransformSafety({
        templateId: selectedTransformId,
        customPrompt,
        captionText: transformCaptionText,
      });
      if (!safety.allowed) {
        setSafetyError(safety.reason || 'Please adjust your custom prompt to keep it family-friendly and generic.');
        return;
      }
    }

    if (step < TOTAL_STEPS) {
      stopSpeech();
      setPlayingVoiceId(null);
      if (audioRef.current) {
        audioRef.current.pause();
        setPlayingMusicId(null);
      }
      setStep((s) => Math.min(TOTAL_STEPS, s + 1));
      scrollToFlowTop();
    }
  };

  const handleCloseFlow = () => {
    if (!isSignedIn && (previewReady || step >= 4)) {
      requestGuestExitFeedback('preview_close');
    } else if (!isSignedIn && hasGuestFeedbackEngagement()) {
      requestGuestExitFeedback('flow_abandon');
    }
    onClose();
  };

  const handleBack = () => {
    // Leaving Preview (step 4) or Save/export (step 5) is an immediate
    // exit-intent signal; optional feedback opens right away, once per session.
    if (!isSignedIn && step >= 4) {
      requestGuestExitFeedback(step === 5 ? 'export_abandon' : 'preview_close');
    }
    setSafetyError(null);
    setSaveNotice(null);
    stopSpeech();
    setPlayingVoiceId(null);
    if (audioRef.current) {
      audioRef.current.pause();
      setPlayingMusicId(null);
    }
    if (step > 1) {
      setStep((s) => Math.max(1, s - 1));
      scrollToFlowTop();
    } else {
      handleCloseFlow();
    }
  };

  const handleToggleStep4Voice = () => {
    if (!storyPreview) return;
    if (isPlayingPreviewVoice) {
      stopSpeech();
      setIsPlayingPreviewVoice(false);
      return;
    }
    const meta = WIZARD_VOICES.find((v) => v.id === voice);
    const line =
      storyPreview.scenes[activeSceneIdx]?.narration ||
      storyPreview.scenes[0]?.narration ||
      storyPreview.idea;
    setIsPlayingPreviewVoice(true);
    speakNarration(
      line,
      meta?.rate || 1,
      () => setIsPlayingPreviewVoice(true),
      () => setIsPlayingPreviewVoice(false),
      () => setIsPlayingPreviewVoice(false),
      meta?.pitch || 1
    );
  };

  const handleSaveMyVideo = async (
    unlockAuth?: BabyStepsSavePayload['unlockAuth']
  ) => {
    setSafetyError(null);
    setSaveNotice(null);

    if (mode === 'transform') {
      const safety = validateTransformSafety({
        templateId: selectedTransformId,
        customPrompt,
        captionText: transformCaptionText,
      });
      if (!safety.allowed) {
        setSafetyError(safety.reason || 'Please adjust your prompt before continuing.');
        return;
      }
      if (uploadedMedia && !hasPermission) {
        setSafetyError('Please confirm you own or have permission to use this uploaded photo/video.');
        return;
      }
    }

    setIsSaving(true);
    try {
      await onSaveVideo({
        mode,
        unlockAuth,
        preview: storyPreview || undefined,
        artStyleId,
        voice,
        captionStyleId,
        musicId,
        transformTemplateId: selectedTransformId,
        uploadedMedia,
        referenceImages: uploadedMedia ? [uploadedMedia] : [],
        characterLock: true,
        customPrompt,
        captionsEnabled: transformCaptionsEnabled,
        captionText: transformCaptionText || selectedTransform.defaultCaption,
        hasPermission,
      });
    } catch (err: any) {
      setSaveNotice(err?.message || 'Sign-in was cancelled. Your preview is still saved right here.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleUnlockWithGoogle = async () => {
    await handleSaveMyVideo({ method: 'google' });
  };

  const handleUnlockWithApple = async () => {
    await handleSaveMyVideo({ method: 'apple' });
  };

  const handleUnlockWithEmail = async (credentials: GuestUnlockEmailCredentials) => {
    await handleSaveMyVideo({ method: 'email', ...credentials });
  };

  const handleUnlockPasswordReset = async (email: string) => {
    try {
      await sendEmailPasswordReset(email);
    } catch (err: any) {
      setSaveNotice(friendlyAuthError(err));
      throw err;
    }
  };

  // Words for live Step 4 kinetic caption display
  const activeCaptionWords = useMemo(() => {
    if (mode === 'transform') {
      const txt = (transformCaptionText.trim() || selectedTransform.defaultCaption).toUpperCase();
      return txt.split(/\s+/).filter(Boolean).slice(0, 7);
    }
    const narration =
      storyPreview?.scenes[activeSceneIdx]?.narration ||
      storyIdea.trim() ||
      selectedPack.idea;
    return narration.split(/\s+/).filter(Boolean).slice(0, 8);
  }, [mode, transformCaptionText, selectedTransform.defaultCaption, storyPreview, activeSceneIdx, storyIdea, selectedPack.idea]);

  const highlightedIdx =
    activeCaptionWords.length > 0 ? activeWordIdx % activeCaptionWords.length : 0;

  return (
    <section
      ref={containerRef}
      id="guest-baby-steps-flow"
      data-testid="guest-baby-steps-flow"
      aria-label={isEs ? 'Creador guiado de video en 5 pasos' : 'Guided 5-step video creator'}
      className="w-full max-w-3xl mx-auto rounded-3xl bg-slate-900/95 border border-slate-700/90 shadow-2xl overflow-hidden text-left"
    >
      {/* Top Progress Bar: Step n/5 + Progress Dots + Always-Available Close */}
      <div className="px-4 sm:px-6 py-4 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex items-center gap-2">
            <span
              data-testid="baby-steps-indicator"
              className="text-xs font-mono font-black text-emerald-300 tabular-nums"
            >
              {isEs ? `Paso ${step}/${TOTAL_STEPS}` : `Step ${step}/${TOTAL_STEPS}`}
            </span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span className="text-xs font-bold text-white truncate">
              {stepLabels[step - 1]}
            </span>
          </div>

          {/* 5 Progress Dots */}
          <div
            data-testid="baby-steps-dots"
            className="flex items-center gap-1.5"
            aria-label={isEs ? `Paso ${step} de ${TOTAL_STEPS}` : `Step ${step} of ${TOTAL_STEPS}`}
          >
            {stepLabels.map((label, idx) => {
              const num = idx + 1;
              const isCurrent = num === step;
              const isDone = num < step;
              return (
                <button
                  key={label}
                  type="button"
                  data-testid={`baby-steps-dot-${num}`}
                  aria-label={`${isEs ? 'Ir al paso' : 'Go to Step'} ${num}: ${label}`}
                  aria-current={isCurrent ? 'step' : undefined}
                  onClick={() => {
                    if (num <= step || num <= 3) setStep(num);
                  }}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    isCurrent
                      ? 'w-7 bg-emerald-400'
                      : isDone
                      ? 'w-3 bg-emerald-500/60 hover:bg-emerald-400/80'
                      : 'w-2.5 bg-slate-700 hover:bg-slate-600'
                  }`}
                />
              );
            })}
          </div>
        </div>

        <button
          type="button"
          data-testid="baby-steps-close-btn"
          onClick={handleCloseFlow}
          aria-label={isEs ? 'Cerrar' : 'Close guided flow'}
          className="min-w-[40px] min-h-[40px] px-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-300 hover:text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer transition-colors shrink-0"
        >
          <X className="w-4 h-4" />
          <span className="hidden sm:inline">{isEs ? 'Cerrar' : 'Close'}</span>
        </button>
      </div>

      {/* Step Body */}
      <div className="p-4 sm:p-6 space-y-5">
        {/* ================= STEP 1/5: PICK ================= */}
        {step === 1 && (
          <div data-testid="baby-steps-step-1" className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {isEs ? '¿Qué quieres crear?' : 'What do you want to make?'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {isEs
                  ? 'Toca cualquier tarjeta — ya hay un estilo popular preseleccionado.'
                  : 'Tap any card to choose — a popular style is already picked so you can jump right in.'}
              </p>
            </div>

            {/* Clean Mode Switcher: Story Video vs Photo Transform */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-2xl bg-slate-950 border border-slate-800">
              <button
                type="button"
                data-testid="baby-steps-mode-story"
                aria-pressed={mode === 'story'}
                onClick={() => setMode('story')}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'story'
                    ? 'bg-emerald-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Film className="w-4 h-4 shrink-0" />
                <span>{isEs ? 'Video de Historia' : 'Story Video'}</span>
              </button>
              <button
                type="button"
                data-testid="baby-steps-mode-transform"
                aria-pressed={mode === 'transform'}
                onClick={() => setMode('transform')}
                className={`min-h-[44px] px-3 py-2 rounded-xl text-xs sm:text-sm font-black inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'transform'
                    ? 'bg-amber-400 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-900'
                }`}
              >
                <Sparkles className="w-4 h-4 shrink-0" />
                <span>{isEs ? 'Transformar Foto' : 'Photo Transform'}</span>
              </button>
            </div>

            {mode === 'story' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {TEMPLATE_PACKS.map((pack) => {
                  const isSelected = selectedNicheId === pack.id;
                  return (
                    <button
                      key={pack.id}
                      type="button"
                      data-testid={`baby-steps-niche-${pack.id}`}
                      aria-pressed={isSelected}
                      onClick={() => {
                        setSelectedNicheId(pack.id);
                        setVoice(pack.voice);
                        setStoryIdea(pack.idea);
                      }}
                      className={`group relative overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                        isSelected
                          ? 'border-emerald-400 ring-2 ring-emerald-400/50 shadow-lg shadow-emerald-500/15'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="relative aspect-[4/3] w-full bg-[#06080d] overflow-hidden">
                        <StoryNicheArtwork
                          packId={pack.id}
                          alt={`${pack.name} cinematic story style preview`}
                        />
                        {isSelected && (
                          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow ring-2 ring-black/75">
                            <Check className="w-3.5 h-3.5 stroke-[3]" />
                          </span>
                        )}
                        <div className="absolute inset-x-2.5 bottom-2.5">
                          <div className="text-xs sm:text-sm font-black text-white leading-tight drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">
                            {pack.name}
                          </div>
                          <div className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">
                            {pack.tagline}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                {/* Transform Group Tabs: Trending / Animals / Funny / Famous Style */}
                <div className="flex flex-wrap gap-1.5">
                  {TRANSFORM_TEMPLATE_GROUPS.map((g) => {
                    const active = transformGroup === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        data-testid={`baby-steps-transform-group-${g.id}`}
                        aria-pressed={active}
                        onClick={() => setTransformGroup(g.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                            : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600 hover:text-white'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 max-h-[340px] overflow-y-auto pr-0.5">
                  {visibleTransformTemplates.map((tpl) => {
                    const isSelected = selectedTransformId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        data-testid={`baby-steps-transform-${tpl.id}`}
                        aria-pressed={isSelected}
                        onClick={() => setSelectedTransformId(tpl.id)}
                        className={`group relative overflow-hidden rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-amber-400 ring-2 ring-amber-400/50 shadow-lg shadow-amber-500/15'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="relative aspect-[4/3] w-full bg-slate-950 overflow-hidden">
                          <TransformTemplateArtwork template={tpl} className="w-full h-full" />
                          <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-slate-950/35 to-transparent" />
                          {isSelected && (
                            <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </span>
                          )}
                          <div className="absolute inset-x-2.5 bottom-2">
                            <div className="text-xs sm:text-sm font-black text-white leading-tight truncate">
                              {tpl.label}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= STEP 2/5: IDEA OR UPLOAD ================= */}
        {step === 2 && (
          <div data-testid="baby-steps-step-2" className="space-y-4">
            {mode === 'story' ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                      {isEs
                        ? `¿Cuál es tu idea para ${selectedPack.name}?`
                        : `What\u2019s your ${selectedPack.name} idea?`}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-300">
                      {isEs
                        ? 'Escribe tu idea en 1 frase o usa uno de nuestros ejemplos listos abajo.'
                        : 'Type a 1-sentence story idea or keep our ready example below.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="baby-steps-one-tap-btn"
                    onClick={() => {
                      const pick = QUICK_DO_IDEAS[0];
                      setSelectedNicheId(pick.packId);
                      setStoryIdea(isEs ? pick.textEs : pick.text);
                    }}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    <span>{isEs ? 'Ejemplo en 1 toque' : '1-Tap Example'}</span>
                  </button>
                </div>

                <textarea
                  data-testid="baby-steps-idea-input"
                  rows={3}
                  maxLength={320}
                  value={storyIdea}
                  onChange={(e) => setStoryIdea(e.target.value)}
                  placeholder={
                    isEs
                      ? 'Ejemplo: Un desconocido pagó sus compras, y luego encontró una nota doblada dentro...'
                      : 'Example: A stranger paid for her groceries, then she found a folded note inside...'
                  }
                  className="w-full rounded-2xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-4 py-3 text-sm text-white placeholder:text-slate-500 outline-none resize-none"
                />

                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                    {isEs ? 'Ejemplos recomendados (toca para usar)' : 'DO examples (tap to use)'}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {QUICK_DO_IDEAS.map((ex) => (
                      <button
                        key={ex.id}
                        type="button"
                        data-testid={`baby-steps-do-${ex.id}`}
                        onClick={() => {
                          setSelectedNicheId(ex.packId);
                          setStoryIdea(isEs ? ex.textEs : ex.text);
                        }}
                        className="p-3 rounded-xl bg-slate-950 hover:bg-slate-800/80 border border-slate-800 hover:border-emerald-400/60 text-left space-y-1 cursor-pointer transition-colors"
                      >
                        <div className="text-xs font-bold text-white">
                          {isEs ? ex.labelEs : ex.label}
                        </div>
                        <div className="text-[11px] text-slate-400 line-clamp-2">
                          {isEs ? ex.textEs : ex.text}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="space-y-1">
                  <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    {isEs ? 'Sube tu foto o video corto' : 'Upload your photo or short video'}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-300">
                    {isEs ? (
                      <>
                        Estilo seleccionado:{' '}
                        <span className="font-bold text-amber-300">{selectedTransform.label}</span> · Permanece en tu dispositivo hasta que elijas generar.
                      </>
                    ) : (
                      <>
                        Selected look:{' '}
                        <span className="font-bold text-amber-300">{selectedTransform.label}</span> · Stays on your device until you choose to generate.
                      </>
                    )}
                  </p>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,.jpg,.jpeg,.png,.webp,.mp4,.mov"
                  data-testid="baby-steps-file-input"
                  className="hidden"
                  onChange={(e) => {
                    void handleFileSelected(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                />

                {!uploadedMedia ? (
                  <button
                    type="button"
                    data-testid="baby-steps-upload-zone"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={isReadingFile}
                    className="w-full rounded-2xl border-2 border-dashed border-slate-700 hover:border-amber-400/70 bg-slate-950/90 p-6 flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer transition-colors"
                  >
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center">
                      {isReadingFile ? (
                        <Loader2 className="w-6 h-6 text-amber-300 animate-spin" />
                      ) : (
                        <Upload className="w-6 h-6 text-amber-300" />
                      )}
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-sm font-black text-white">
                        {isReadingFile
                          ? isEs
                            ? 'Preparando imagen...'
                            : 'Preparing image...'
                          : isEs
                          ? 'Toca para subir Foto o Video'
                          : 'Tap to upload Photo or Video'}
                      </div>
                      <div className="text-xs text-slate-400">
                        {isEs
                          ? 'JPG, PNG, WebP (hasta 10MB) o MP4, MOV (hasta 25MB)'
                          : 'JPG, PNG, WebP (up to 10MB) or MP4, MOV (up to 25MB)'}
                      </div>
                      <div className="text-[11px] font-medium text-amber-300/90 pt-0.5">
                        {isEs
                          ? 'Los videos usan el primer fotograma como imagen base.'
                          : 'Video uploads use the first frame as the source image.'}
                      </div>
                    </div>
                  </button>
                ) : (
                  <div
                    data-testid="baby-steps-uploaded-preview"
                    className="rounded-2xl bg-slate-950 border border-slate-800 p-3.5 flex items-center gap-3.5"
                  >
                    <img
                      src={uploadedMedia.sourceDataUrl}
                      alt={isEs ? 'Vista previa del archivo subido' : 'Uploaded source preview'}
                      className="w-20 h-24 rounded-xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="text-xs font-bold text-white truncate">
                        {uploadedMedia.fileName}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {uploadedMedia.kind === 'video'
                          ? isEs
                            ? 'Primer fotograma extraído en tu dispositivo'
                            : 'Video first frame extracted on your device'
                          : isEs
                          ? 'Foto lista para vista previa'
                          : 'Photo ready for preview'}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isEs ? 'Reemplazar' : 'Replace'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setUploadedMedia(null)}
                          className="min-h-[34px] px-3 py-1 rounded-lg bg-slate-900 hover:bg-rose-950/60 border border-slate-700 text-xs font-bold text-rose-300 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{isEs ? 'Eliminar' : 'Remove'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {uploadError && (
                  <p role="alert" className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                    {uploadError}
                  </p>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="baby-steps-transform-prompt" className="block text-xs font-bold text-slate-300">
                      {isEs ? 'Detalle extra opcional' : 'Optional extra detail'}
                    </label>
                    <span className="text-[11px] font-mono text-slate-500">{customPrompt.length}/{MAX_CUSTOM_PROMPT_LENGTH}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isEs
                      ? 'Sin plantilla conserva tu estilo exacto. Mejor resultado: primer plano con un personaje principal; para dos personajes usa multi-referencia + Bloqueo de Personaje.'
                      : 'No Template keeps your exact style. Best: close-up / one main character; two-character action works best with multi-reference + Character Lock in Transform.'}
                  </p>
                  <input
                    id="baby-steps-transform-prompt"
                    data-testid="baby-steps-transform-prompt"
                    type="text"
                    maxLength={MAX_CUSTOM_PROMPT_LENGTH}
                    value={customPrompt}
                    onChange={(e) => {
                      setCustomPrompt(e.target.value);
                      if (safetyError) setSafetyError(null);
                    }}
                    placeholder={
                      isEs
                        ? 'Opcional: ej. luz dorada cálida, sonrisa natural'
                        : 'Optional: e.g. warm golden lighting, playful smile'
                    }
                    className="w-full min-h-[44px] rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2 text-sm text-white placeholder:text-slate-500 outline-none"
                  />
                </div>

                {/* Permission checkbox */}
                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="baby-steps-permission-checkbox"
                    checked={hasPermission}
                    onChange={(e) => {
                      setHasPermission(e.target.checked);
                      if (safetyError) setSafetyError(null);
                    }}
                    className="mt-0.5 w-4 h-4 rounded accent-emerald-400 shrink-0"
                  />
                  <span className="text-xs text-slate-300 leading-relaxed">
                    {isEs
                      ? 'Soy propietario de esta foto/video o tengo permiso de todas las personas que aparecen (sin celebridades reales, políticos ni contenido inapropiado).'
                      : 'I own this photo/video or have permission from everyone shown (no real celebrities, politicians, or unsafe content).'}
                  </span>
                </label>

                {!uploadedMedia && (
                  <p className="text-[11px] text-slate-400">
                    {isEs ? (
                      <>
                        ¿No tienes una foto a mano ahora? Toca <span className="text-white font-semibold">Continuar</span> para previsualizar el estilo {selectedTransform.label} primero — puedes subirla antes de generar.
                      </>
                    ) : (
                      <>
                        No photo handy right now? Tap <span className="text-white font-semibold">Continue</span> to preview the {selectedTransform.label} style first — you can upload anytime before generating.
                      </>
                    )}
                  </p>
                )}

                {safetyError && (
                  <p role="alert" className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{safetyError}</span>
                  </p>
                )}
              </>
            )}
          </div>
        )}

        {/* ================= STEP 3/5: STYLE + VOICE + CAPTION + MUSIC ================= */}
        {step === 3 && (
          <div data-testid="baby-steps-step-3" className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {mode === 'story'
                  ? isEs ? 'Elige estilo visual, voz y subtítulos' : 'Pick your look, voice & captions'
                  : isEs ? 'Elige subtítulos y música' : 'Pick your captions & music'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {isEs
                  ? 'Todo está preseleccionado — toca Continuar o personaliza cualquier opción.'
                  : 'Everything is already preselected — tap Continue or customize any card.'}
              </p>
            </div>

            {mode === 'story' && (
              <>
                {/* Art Style Visual Image Cards */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-amber-300" />
                      {isEs ? 'Estilo Visual' : 'Art Style'}
                    </span>
                    <span className="text-[11px] text-emerald-300">{selectedArtStyle.label}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                    {WIZARD_ART_STYLES.map((style) => {
                      const isSelected = artStyleId === style.id;
                      return (
                        <button
                          key={style.id}
                          type="button"
                          data-testid={`baby-steps-art-${style.id}`}
                          aria-pressed={isSelected}
                          onClick={() => setArtStyleId(style.id)}
                          className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                              : 'border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div className="relative aspect-[4/3] w-full bg-[#06080d] overflow-hidden">
                            <ArtStyleCardArtwork
                              styleId={style.id}
                              alt={`${style.label} cinematic art style preview`}
                            />
                            {isSelected && (
                              <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-emerald-400 text-slate-950 flex items-center justify-center shadow ring-2 ring-black/75">
                                <Check className="w-3 h-3 stroke-[3]" />
                              </span>
                            )}
                            <span className="absolute inset-x-2 bottom-1.5 text-[11px] font-black text-white leading-tight truncate drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                              {style.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Real Voices (5 Gemini Voices with free preview) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                    <span className="inline-flex items-center gap-1.5">
                      <Mic className="w-3.5 h-3.5 text-sky-300" />
                      {isEs ? 'Voz del narrador (5 voces reales)' : 'Narrator Voice (5 real voices)'}
                    </span>
                    <span className="text-[11px] text-sky-300">{voice}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {WIZARD_VOICES.map((v) => {
                      const isSelected = voice === v.id;
                      const isPlaying = playingVoiceId === v.id;
                      return (
                        <div
                          key={v.id}
                          className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 transition-colors ${
                            isSelected
                              ? 'bg-sky-500/10 border-sky-400'
                              : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            data-testid={`baby-steps-voice-${v.id}`}
                            aria-pressed={isSelected}
                            onClick={() => setVoice(v.id)}
                            className="flex-1 min-w-0 text-left cursor-pointer"
                          >
                            <div className="text-xs font-black text-white flex items-center gap-1.5">
                              <span>{v.name}</span>
                              <span className="text-[10px] font-semibold text-slate-400">
                                {v.tags.join(' · ')}
                              </span>
                            </div>
                          </button>
                          <button
                            type="button"
                            data-testid={`baby-steps-voice-preview-${v.id}`}
                            onClick={() => handlePreviewVoice(v.id)}
                            className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
                              isPlaying
                                ? 'bg-rose-500 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300'
                            }`}
                          >
                            {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                            <span>{isPlaying ? (isEs ? 'Parar' : 'Stop') : (isEs ? 'Escuchar' : 'Preview')}</span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {voiceHint && <p className="text-[11px] text-sky-300/90">{voiceHint}</p>}
                </div>
              </>
            )}

            {/* Caption Style Visual Image Cards (Live preview on each card) */}
            <div className="space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Type className="w-3.5 h-3.5 text-emerald-300" />
                  {isEs ? 'Estilo de Subtítulos' : 'Caption Style'}
                </span>
                {mode === 'transform' ? (
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-300 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="baby-steps-transform-captions-toggle"
                      checked={transformCaptionsEnabled}
                      onChange={(e) => setTransformCaptionsEnabled(e.target.checked)}
                      className="accent-emerald-400"
                    />
                    <span>{isEs ? 'Mostrar subtítulos' : 'Show caption'}</span>
                  </label>
                ) : (
                  <span className="text-[11px] text-emerald-300">
                    {isEs ? selectedCaptionCard.labelEs : selectedCaptionCard.label}
                  </span>
                )}
              </div>

              {(mode === 'story' || transformCaptionsEnabled) && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {WIZARD_CAPTION_STYLES.map((cap) => {
                    const isSelected = captionStyleId === cap.id;
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        data-testid={`baby-steps-caption-${cap.id}`}
                        aria-pressed={isSelected}
                        onClick={() => setCaptionStyleId(cap.id)}
                        className={`rounded-xl border p-2.5 text-left space-y-1.5 bg-gradient-to-br ${cap.backdropClass} transition-all cursor-pointer ${
                          isSelected
                            ? 'border-emerald-400 ring-2 ring-emerald-400/50'
                            : 'border-slate-800 hover:border-slate-600'
                        }`}
                      >
                        <div className="h-10 rounded-lg bg-slate-950/75 border border-slate-800/80 flex items-center justify-center px-2">
                          {cap.mappedStyle === 'purple-pill-karaoke' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-black tracking-wide uppercase text-white">
                              <span>{isEs ? 'MIRA' : 'WATCH'}</span>
                              <span
                                className="px-2 py-0.5 rounded-full text-white"
                                style={{ backgroundColor: cap.highlightColor || '#9333EA' }}
                              >
                                {isEs ? 'ESTO' : 'THIS'}
                              </span>
                            </span>
                          ) : (
                            <span
                              className="text-xs font-black tracking-wide uppercase"
                              style={{ color: cap.highlightColor }}
                            >
                              {isEs ? 'MIRA ESTO' : 'WATCH THIS'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-black text-white truncate">
                            {isEs ? cap.labelEs : cap.label}
                          </span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {mode === 'transform' && transformCaptionsEnabled && (
                <input
                  type="text"
                  maxLength={100}
                  value={transformCaptionText}
                  onChange={(e) => setTransformCaptionText(e.target.value)}
                  placeholder={
                    isEs
                      ? `Texto de subtítulo (predeterminado: ${selectedTransform.defaultCaption})`
                      : `Caption text (default: ${selectedTransform.defaultCaption})`
                  }
                  className="w-full min-h-[40px] rounded-xl bg-slate-950 border border-slate-700 focus:border-emerald-400 px-3 py-2 text-xs text-white placeholder:text-slate-500 outline-none"
                />
              )}
            </div>

            {/* Music Preset Cards */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Music className="w-3.5 h-3.5 text-purple-300" />
                  {isEs ? 'Música de fondo' : 'Background Music'}
                </span>
                <span className="text-[11px] text-purple-300">{selectedMusic.label}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {WIZARD_MUSIC_PRESETS.filter((m) => m.id !== 'custom_url').map((track) => {
                  const isSelected = musicId === track.id;
                  const isPlaying = playingMusicId === track.id;
                  return (
                    <div
                      key={track.id}
                      className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 bg-gradient-to-br ${track.gradientClass} transition-colors ${
                        isSelected ? 'border-purple-400' : 'border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <button
                        type="button"
                        data-testid={`baby-steps-music-${track.id}`}
                        aria-pressed={isSelected}
                        onClick={() => setMusicId(track.id)}
                        className="flex-1 min-w-0 text-left cursor-pointer"
                      >
                        <div className="text-xs font-black text-white truncate">{track.label}</div>
                        <div className="text-[10px] text-slate-400 truncate">{track.mood}</div>
                      </button>
                      {track.url && (
                        <button
                          type="button"
                          onClick={() => handlePreviewMusic(track.id)}
                          aria-label={
                            isEs ? `Escuchar muestra de ${track.label}` : `Preview ${track.label}`
                          }
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-pointer ${
                            isPlaying
                              ? 'bg-rose-500 text-white'
                              : 'bg-slate-950/80 border border-slate-700 text-purple-300 hover:text-white'
                          }`}
                        >
                          {isPlaying ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
              {musicHint && <p className="text-[11px] text-purple-300/90">{musicHint}</p>}
            </div>
          </div>
        )}

        {/* ================= STEP 4/5: PREVIEW + NON-BLOCKING FEEDBACK ================= */}
        {step === 4 && (
          <div data-testid="baby-steps-step-4" className="space-y-4">
            <PreviewGenerationProgress
              state={genState}
              reducedMotion={reducedMotion}
              onRetry={runPreviewStageBuild}
            />

            {previewReady && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-xs font-bold text-emerald-300 inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>
                        {mode === 'story'
                          ? isSignedIn
                            ? isEs
                              ? 'Vista previa interactiva'
                              : 'Interactive Storyboard Preview'
                            : isEs
                              ? 'Vista previa creada · Tus elecciones están guardadas'
                              : 'Preview Created · Your choices are saved'
                          : isEs
                            ? `Vista previa interactiva ${selectedTransform.label} (Regístrate gratis para generar)`
                            : `${selectedTransform.label} Interactive Preview (Sign up free to generate full AI video)`}
                      </span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-black text-white leading-tight">
                      {mode === 'story' ? storyPreview?.title : `${selectedTransform.label} ${isEs ? 'Transformación' : 'Photo Transform'}`}
                    </h2>
                  </div>
                  {mode === 'story' && (
                    <button
                      type="button"
                      data-testid="baby-steps-play-voice-btn"
                      onClick={handleToggleStep4Voice}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-black inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isPlayingPreviewVoice
                          ? 'bg-rose-500 text-white'
                          : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                      }`}
                    >
                      {isPlayingPreviewVoice ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>{isEs ? 'Parar Voz' : 'Stop Voice'}</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>{isEs ? 'Escuchar Voz' : 'Play Voice'}</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Vertical 9:16 Animated Preview Card */}
                <div className="flex flex-col lg:flex-row items-center lg:items-start gap-4">
                  <div
                    data-testid="baby-steps-preview-player"
                    className={`relative w-full aspect-[9/16] rounded-2xl overflow-hidden border-2 border-emerald-400/50 bg-slate-950 shadow-2xl shrink-0 ${
                      !isSignedIn && mode === 'story' ? 'max-w-[340px]' : 'max-w-[230px]'
                    }`}
                  >
                    {mode === 'story' ? (
                      <SceneImageWithFallback
                        src={storyPreview?.scenes[activeSceneIdx]?.imageUrl}
                        alt={`Scene ${activeSceneIdx + 1} preview`}
                        sceneNumber={activeSceneIdx + 1}
                        narration={storyPreview?.scenes[activeSceneIdx]?.narration}
                        loading="lazy"
                        className={`w-full h-full object-cover transition-transform duration-1000 ${
                          reducedMotion ? '' : 'scale-105'
                        }`}
                      />
                    ) : uploadedMedia ? (
                      <img
                        src={uploadedMedia.sourceDataUrl}
                        alt="Uploaded transform preview"
                        className={`w-full h-full object-cover transition-transform duration-1000 ${
                          reducedMotion ? '' : 'scale-105'
                        }`}
                      />
                    ) : (
                      <TransformTemplateArtwork template={selectedTransform} className="w-full h-full" />
                    )}

                    <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-transparent to-slate-950/50" />

                    {/* Top scene badge */}
                    <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between text-[10px] font-mono font-bold text-white">
                      <span className="px-2 py-0.5 rounded-md bg-slate-950/75 border border-white/15">
                        {mode === 'story'
                          ? `${isEs ? 'Escena' : 'Scene'} ${activeSceneIdx + 1}/${storyPreview?.scenes.length || 4}`
                          : selectedTransform.label}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-slate-950/75 border border-white/15">
                        9:16
                      </span>
                    </div>

                    {/* Live Animated Kinetic Captions Overlay (no background box) */}
                    {selectedCaptionCard.mappedStyle !== 'none' &&
                      ((mode === 'story' && isSignedIn) ||
                        (mode === 'transform' && transformCaptionsEnabled)) && (
                      <div className="absolute inset-x-2.5 bottom-6 text-center pointer-events-none">
                        <div className="inline-flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-1">
                          {activeCaptionWords.map((word, idx) => {
                            const isHot = idx === highlightedIdx;
                            const isPurplePill =
                              selectedCaptionCard.mappedStyle === 'purple-pill-karaoke';
                            return (
                              <span
                                key={`${word}-${idx}`}
                                className={
                                  isPurplePill
                                    ? `inline-block text-base font-black uppercase tracking-wide text-white leading-tight ${
                                        isHot ? 'rounded-full px-2.5 py-0.5 shadow-md' : 'px-0.5 py-0.5'
                                      }`
                                    : `text-base font-black uppercase tracking-wide leading-tight ${
                                        isHot ? '' : 'text-white'
                                      }`
                                }
                                style={
                                  isHot
                                    ? isPurplePill
                                      ? {
                                          backgroundColor: '#9333EA',
                                          color: '#FFFFFF',
                                          textShadow: '0 1px 4px rgba(0,0,0,0.45)',
                                        }
                                      : {
                                          color: selectedCaptionCard.highlightColor,
                                          textShadow:
                                            '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(0,0,0,0.75)',
                                        }
                                    : {
                                        color: '#FFFFFF',
                                        textShadow:
                                          '0 2px 6px rgba(0,0,0,0.95), 0 0 10px rgba(0,0,0,0.75)',
                                      }
                                }
                              >
                                {word}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    )}
                    {!isSignedIn && mode === 'story' && storyPreview && (
                      <div className="absolute inset-x-2 bottom-2 z-20">
                        <GuestUnlockCard
                          title={storyPreview.title}
                          sceneCount={storyPreview.scenes.length}
                          durationSec={storyPreview.totalDurationSec}
                          busy={isSaving}
                          error={saveNotice}
                          onGoogle={handleUnlockWithGoogle}
                          onApple={handleUnlockWithApple}
                          onEmail={handleUnlockWithEmail}
                          onPasswordReset={handleUnlockPasswordReset}
                        />
                      </div>
                    )}
                  </div>

                  {/* Scene Breakdown / Transform Summary beside player */}
                  <div className="w-full flex-1 min-w-0 space-y-2.5">
                    {mode === 'story' && storyPreview ? (
                      <div className="space-y-2">
                        {storyPreview.scenes.map((sc) => {
                          const active = sc.index === activeSceneIdx;
                          return (
                            <button
                              key={sc.index}
                              type="button"
                              onClick={() => {
                                setActiveSceneIdx(sc.index);
                                setActiveWordIdx(0);
                              }}
                              className={`w-full p-2.5 rounded-xl border text-left transition-colors cursor-pointer flex items-center gap-3 ${
                                active
                                  ? 'bg-emerald-500/10 border-emerald-400/70'
                                  : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                              }`}
                            >
                              <div className="w-10 aspect-[9/16] rounded-lg overflow-hidden border border-slate-800 shrink-0 bg-[#0B0D14]">
                                <SceneImageWithFallback
                                  src={sc.imageUrl}
                                  alt={`Scene ${sc.index + 1} thumbnail`}
                                  sceneNumber={sc.index + 1}
                                  narration={sc.narration}
                                  compact
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2 text-[11px]">
                                  <span className="font-bold text-amber-300 truncate">{sc.label}</span>
                                  <span className="font-mono text-slate-400 shrink-0">{sc.durationSec}s</span>
                                </div>
                                <p className="text-xs text-slate-200 line-clamp-2 mt-0.5">
                                  &ldquo;{sc.narration}&rdquo;
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-slate-950 border border-slate-800 space-y-2 text-xs text-slate-300">
                        <div className="font-black text-white text-sm">
                          {selectedTransform.label} · {TRANSFORM_CLIP_DURATION_SEC}s{' '}
                          {isEs ? 'Clip vertical' : 'Vertical Clip'}
                        </div>
                        <p className="text-slate-400 leading-relaxed">
                          {isEs
                            ? `Esta es una vista previa instantánea del estilo. Tu clip animado 9:16 con IA real se genera solo después de guardar, iniciar sesión y confirmar (${TRANSFORM_CREDIT_COST} créditos).`
                            : `This is an instant style preview. Your true AI animated 9:16 clip generates only after you save, sign in, and confirm (${TRANSFORM_CREDIT_COST} credits).`}
                        </p>
                        <div className="flex flex-wrap gap-1.5 pt-1 text-[11px]">
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-200">
                            {uploadedMedia
                              ? `${isEs ? 'Origen' : 'Source'}: ${uploadedMedia.fileName}`
                              : isEs
                              ? 'Vista previa de ejemplo'
                              : 'Sample preview'}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-slate-900 border border-slate-800 text-slate-200">
                            {isEs ? 'Música' : 'Music'}: {selectedMusic.label}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= STEP 5/5: SAVE MY VIDEO ================= */}
        {step === 5 && (
          <div data-testid="baby-steps-step-5" className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                {isEs ? 'Listo para guardar tu video' : 'Ready to save your video'}
              </h2>
              <p className="text-xs sm:text-sm text-slate-300">
                {isEs
                  ? 'Todo lo que elegiste se conserva — no tienes que volver a escribir nada.'
                  : 'Everything you picked is preserved — nothing needs to be retyped.'}
              </p>
            </div>

            {!isSignedIn && mode === 'story' && storyPreview && (
              <GuestUnlockCard
                title={storyPreview.title}
                sceneCount={storyPreview.scenes.length}
                durationSec={storyPreview.totalDurationSec}
                busy={isSaving}
                error={saveNotice}
                onGoogle={handleUnlockWithGoogle}
                          onApple={handleUnlockWithApple}
                onEmail={handleUnlockWithEmail}
                onPasswordReset={handleUnlockPasswordReset}
              />
            )}

            {/* Summary Box */}
            <div
              data-testid="baby-steps-save-summary"
              className="rounded-2xl bg-slate-950 border border-slate-800 p-4 space-y-2.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-400">{isEs ? 'Tipo' : 'Type'}</span>
                <span className="font-bold text-white">
                  {mode === 'story'
                    ? isEs
                      ? `Historia · ${selectedPack.name}`
                      : `${selectedPack.name} Story`
                    : isEs
                    ? `Transformación · ${selectedTransform.label}`
                    : `${selectedTransform.label} Transform`}
                </span>
              </div>
              {mode === 'story' ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">{isEs ? 'Estilo y Voz' : 'Look & Voice'}</span>
                    <span className="font-semibold text-slate-200">
                      {selectedArtStyle.label} · {voice}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">{isEs ? 'Subtítulos y Música' : 'Captions & Music'}</span>
                    <span className="font-semibold text-slate-200">
                      {isEs ? selectedCaptionCard.labelEs : selectedCaptionCard.label} · {selectedMusic.label}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-800 flex items-center gap-2 text-emerald-300 font-semibold">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>
                      {isEs
                        ? '1 exportación MP4 limpia gratis incluida · Sin tarjeta · Sin cargos ocultos'
                        : '1 free clean MP4 export with silent 2s end card included · No card required · No hidden charges'}
                    </span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-400">{isEs ? 'Origen' : 'Source'}</span>
                    <span className="font-semibold text-slate-200 truncate max-w-[200px]">
                      {uploadedMedia ? uploadedMedia.fileName : (isEs ? 'Subir en la siguiente pantalla' : 'Upload on next screen')}
                    </span>
                  </div>
                  <div
                    data-testid="baby-steps-transform-cost-notice"
                    className="pt-2 border-t border-slate-800 space-y-1 text-amber-200"
                  >
                    <div className="font-black flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
                      <span>
                        {isEs
                          ? `Costo de Video IA Real: ${TRANSFORM_CREDIT_COST} créditos (un clip ${TRANSFORM_CLIP_DURATION_SEC}s 9:16)`
                          : `True AI video cost: ${TRANSFORM_CREDIT_COST} credits (one ${TRANSFORM_CLIP_DURATION_SEC}s 9:16 clip)`}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      {isEs
                        ? 'Registrarse es gratis — no se cobran créditos ni tarjeta hasta que confirmes.'
                        : 'No free true AI animation. Signing in is free — no credits or card are charged until you confirm & generation succeeds.'}
                    </p>
                  </div>
                </>
              )}
            </div>

            {mode === 'transform' && uploadedMedia && !hasPermission && (
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-950 border border-amber-500/40 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasPermission}
                  onChange={(e) => {
                    setHasPermission(e.target.checked);
                    if (safetyError) setSafetyError(null);
                  }}
                  className="mt-0.5 w-4 h-4 rounded accent-emerald-400 shrink-0"
                />
                <span className="text-xs text-amber-100">
                  {isEs
                    ? 'Soy dueño de esta foto/video o tengo permiso de las personas mostradas.'
                    : 'I own this uploaded photo/video or have permission from everyone shown.'}
                </span>
              </label>
            )}

            {safetyError && (
              <p role="alert" className="px-3 py-2 rounded-xl bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200">
                {safetyError}
              </p>
            )}

            {saveNotice && (isSignedIn || mode === 'transform') && (
              <p role="status" className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-slate-200">
                {saveNotice}
              </p>
            )}

            {/* ONE Big Primary Button: Save my video (guest story uses unlock card above) */}
            {(isSignedIn || mode === 'transform') && (
            <button
              type="button"
              data-testid="baby-steps-save-btn"
              disabled={isSaving}
              onClick={() => void handleSaveMyVideo()}
              className="w-full min-h-[56px] px-6 py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 via-emerald-300 to-teal-300 hover:from-emerald-300 hover:via-emerald-200 hover:to-teal-200 disabled:opacity-60 text-slate-950 font-black text-lg tracking-tight shadow-xl shadow-emerald-500/30 inline-flex items-center justify-center gap-2 cursor-pointer transition-transform active:scale-[0.99]"
            >
              {isSaving ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>{isEs ? 'Abriendo Google...' : 'Opening Google Sign-In...'}</span>
                </>
              ) : (
                <>
                  {!isSignedIn && <Lock className="w-4 h-4 shrink-0" />}
                  <span>{isEs ? 'Guardar mi video' : 'Save my video'}</span>
                  <ArrowRight className="w-5 h-5 shrink-0" />
                </>
              )}
            </button>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400 pt-1">
              <span>
                {isSignedIn
                  ? isEs ? 'Listo en tu cuenta' : 'Ready in your account'
                  : isEs ? 'Continuar con Google · Cuenta gratis' : 'Continue with Google · Free account'}
              </span>
              {onOpenPlansAfterEnd && (
                <button
                  type="button"
                  data-testid="baby-steps-view-plans-link"
                  onClick={onOpenPlansAfterEnd}
                  className="text-slate-300 hover:text-amber-300 underline underline-offset-4 cursor-pointer"
                >
                  {isEs ? 'Ver planes y oferta Founding' : 'View plans & Founding offer'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Footer Back / Continue Navigation (Steps 1–4; Step 5 keeps Back + Cancel) */}
        <div className="pt-3 border-t border-slate-800 flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="baby-steps-back-btn"
            onClick={handleBack}
            className="min-h-[48px] px-4 sm:px-5 py-2.5 rounded-2xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>{step === 1 ? (isEs ? 'Cancelar' : 'Cancel') : (isEs ? 'Atrás' : 'Back')}</span>
          </button>

          {step < TOTAL_STEPS && !(!isSignedIn && mode === 'story' && step === 4) && (
            <button
              type="button"
              data-testid="baby-steps-continue-btn"
              disabled={step === 4 && !previewReady}
              onClick={handleContinue}
              className="flex-1 sm:flex-none sm:min-w-[200px] min-h-[48px] px-6 py-2.5 rounded-2xl bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 text-slate-950 font-black text-sm sm:text-base inline-flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 cursor-pointer transition-colors"
            >
              <span>
                {step === 4
                  ? isEs ? 'Continuar para guardar' : 'Continue to Save'
                  : isEs ? 'Continuar' : 'Continue'}
              </span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          )}
        </div>

        {/* No feedback card/popup on preview: opens only on exit/back/close/abandon. */}
      </div>
    </section>
  );
};
