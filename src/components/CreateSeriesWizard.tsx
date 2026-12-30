import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  ExternalLink,
  Film,
  Globe,
  Link2,
  Loader2,
  Lock,
  LogIn,
  Mic,
  Music,
  Play,
  Save,
  Sparkles,
  Square,
  Type,
  Volume2,
  Wand2,
} from 'lucide-react';
import {
  ANIMATED_HOOK_CREDIT_COST,
  DEFAULT_SERIES_DRAFT,
  SERIES_TOTAL_STEPS,
  WIZARD_ART_STYLES,
  WIZARD_CAPTION_STYLES,
  WIZARD_DURATION_CHOICES,
  WIZARD_HOOK_MODELS,
  WIZARD_LANGUAGES,
  WIZARD_MUSIC_PRESETS,
  WIZARD_SOCIAL_PLATFORMS,
  WIZARD_VOICES,
  getWizardArtStyleById,
  getWizardCaptionCardById,
  getWizardLanguageById,
  getWizardMusicById,
  getWizardVoiceById,
  type SeriesDraftState,
  type WizardArtStyleOption,
  type WizardCadence,
  type WizardCaptionCardOption,
  type WizardSocialPlatform,
} from '../data/seriesWizardData';
import {
  loadWizardDraftFromLocal,
  saveLocalSeries,
  saveSeriesToFirestore,
  saveWizardDraftToLocal,
  type SavedSeriesRecord,
} from '../data/seriesFirestore';
import { TEMPLATE_PACKS, getTemplatePackById, type TemplatePack } from '../data/templatePacks';
import {
  playMusicFallbackCadence,
  speakNarration,
  stopMusicFallback,
  stopSpeech,
  unlockPreviewAudioContext,
} from '../utils/speechAudio';
import type { UserProfileDoc } from '../data/autopilotFirestore';
import type { UserSettings } from '../types/renderManifest';
import { ArtStyleCardArtwork, StoryNicheArtwork } from './CinematicCardArtwork';
import { useAppLanguage } from '../data/i18n';

interface CreateSeriesWizardProps {
  authUser: User | null;
  userProfile: UserProfileDoc | null;
  userSettings: UserSettings;
  availableVideoPasses: number;
  editingSeries?: SavedSeriesRecord | null;
  ownerUnlimited?: boolean;
  isVerifiedOwner?: boolean;
  onSignIn: () => Promise<void>;
  onOpenPricing: () => void;
  onOpenConnections: () => void;
  onOpenDashboard: () => void;
  onSeriesSaved: (saved: SavedSeriesRecord) => void;
  onLoadSeriesIntoStudio: (draft: SeriesDraftState) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const STEP_META: Array<{ num: number; shortLabel: string; title: string; subtitle: string }> = [
  {
    num: 1,
    shortLabel: 'Niche',
    title: 'Pick your niche & story idea',
    subtitle: 'Choose a visual story style card and add your own topic or tap a DO example.',
  },
  {
    num: 2,
    shortLabel: 'Voice',
    title: 'Choose language & narrator voice',
    subtitle: 'All 5 real LoopReel Gemini voices with instant free browser voice preview.',
  },
  {
    num: 3,
    shortLabel: 'Music',
    title: 'Select background music',
    subtitle: 'Pick a curated loop, paste a custom https:// audio URL, or keep narration clean.',
  },
  {
    num: 4,
    shortLabel: 'Art Style',
    title: 'Choose your visual art style',
    subtitle: 'Locks a consistent look across every scene of your series.',
  },
  {
    num: 5,
    shortLabel: 'Captions',
    title: 'Choose your kinetic caption style',
    subtitle: 'Live preview shown directly on each card — synced word-by-word on export.',
  },
  {
    num: 6,
    shortLabel: 'Effects',
    title: 'Optional visual effects & animated hook',
    subtitle: 'Keep effects free for fast drafting, or add a 5s True AI Video hook (25 credits).',
  },
  {
    num: 7,
    shortLabel: 'Connect',
    title: 'Target social platforms (optional)',
    subtitle: 'Shows your real LoopReel Connections status — skip anytime and export MP4 directly.',
  },
  {
    num: 8,
    shortLabel: 'Series',
    title: 'Series details, schedule & summary',
    subtitle: 'Save your series plan to your calendar and review costs before generating.',
  },
];

const STEP_META_ES: Array<{ num: number; shortLabel: string; title: string; subtitle: string }> = [
  {
    num: 1,
    shortLabel: 'Nicho',
    title: 'De qué trata tu video (Nicho e idea)',
    subtitle: 'Elige un estilo visual de historia y escribe tu tema o toca un ejemplo.',
  },
  {
    num: 2,
    shortLabel: 'Voz',
    title: 'Voz y Subtítulos (Idioma y narrador)',
    subtitle: 'Las 5 voces reales de LoopReel con vista previa gratis en el navegador.',
  },
  {
    num: 3,
    shortLabel: 'Música',
    title: 'Música de fondo',
    subtitle: 'Elige una pista, pega una URL https:// de audio o mantén solo la narración.',
  },
  {
    num: 4,
    shortLabel: 'Estilo',
    title: 'Estilo Visual y Efectos (Estilo artístico)',
    subtitle: 'Mantiene un estilo visual coherente en todas las escenas de tu serie.',
  },
  {
    num: 5,
    shortLabel: 'Subtítulos',
    title: 'Revisión y edición de subtítulos cinéticos',
    subtitle: 'Vista previa en vivo — sincronizados palabra por palabra al exportar.',
  },
  {
    num: 6,
    shortLabel: 'Efectos',
    title: 'Efectos visuales y gancho animado opcional',
    subtitle: 'Mantén los efectos gratis o añade un gancho IA real de 5s (25 créditos).',
  },
  {
    num: 7,
    shortLabel: 'Redes',
    title: 'Plataformas de publicación (opcional)',
    subtitle: 'Elige las plataformas destino para tu serie u omite y exporta MP4 directo.',
  },
  {
    num: 8,
    shortLabel: 'Serie',
    title: 'Detalles, programación y resumen de serie',
    subtitle: 'Guarda tu plan en el calendario y revisa los costos antes de generar.',
  },
];

const VOICE_DESC_ES: Record<string, string> = {
  Charon: 'Voz documental profunda y dramática, ideal para misterio e historias reales.',
  Kore: 'Narrador nítido y seguro, ideal para motivación y ganchos rápidos.',
  Puck: 'Ritmo alegre y conversacional para historias de Reddit y giros divertidos.',
  Fenrir: 'Tono intenso y áspero para terror nocturno y thrillers.',
  Zephyr: 'Tono de anfitrión amigable y relajado para guías y relatos inspiradores.',
};

const MUSIC_MOOD_ES: Record<string, string> = {
  none: 'Solo voz en off',
  cinematic_ambient: 'Misterio · Dramático',
  deep_tech: 'Moderno · Tecnológico',
  lofi_beat: 'Enfoque · Motivación',
  custom_url: 'Pega tu MP3/WAV https://',
};

const ART_STYLE_DESC_ES: Record<string, string> = {
  modern_cartoon: 'Líneas limpias y color vívido',
  '3d_animation': 'Estilo de cine 3D suave',
  mythology: 'Leyendas antiguas y luz dorada',
  storybook: 'Ilustración en acuarela cálida',
  anime: 'Estilo anime japonés dibujado a mano',
  painting: 'Textura de pintura al óleo de galería',
  dark_fantasy: 'Sombras de claroscuro melancólicas',
  toy_blocks: 'Mundo en miniatura de bloques de juguete',
  realism: 'Fotografía de cine 8K hiperrealista',
  fantastic: 'Mundos surrealistas y luminosos',
};

const NICHE_LABELS: Record<TemplatePack['id'], string> = {
  true_story: 'True Story',
  reddit_story: 'Reddit Story',
  horror: 'Horror',
  motivation: 'Motivation',
  real_estate: 'Real Estate',
  restaurant_promo: 'Restaurant',
};

const NICHE_LABELS_ES: Record<TemplatePack['id'], string> = {
  true_story: 'Historia Real',
  reddit_story: 'Historia Reddit',
  horror: 'Terror / Suspenso',
  motivation: 'Motivación',
  real_estate: 'Bienes Raíces',
  restaurant_promo: 'Restaurante',
};

const WIZARD_DO_EXAMPLES: Array<{ id: string; text: string; nicheId: TemplatePack['id'] }> = [
  {
    id: 'groceries_note',
    text: 'A stranger paid for her groceries, then she found the handwritten note inside the bag...',
    nicheId: 'true_story',
  },
  {
    id: 'midnight_whisper',
    text: 'At 3:12 AM my baby monitor picked up a whisper from the hallway, even though we live alone...',
    nicheId: 'horror',
  },
];

function renderArtStyleArtwork(style: WizardArtStyleOption): React.ReactNode {
  return (
    <ArtStyleCardArtwork
      styleId={style.id}
      alt={`${style.label} cinematic art style preview`}
    />
  );
}

function renderLiveCaptionPreview(opt: WizardCaptionCardOption): React.ReactNode {
  const words = ['WAIT', 'FOR', 'THE', 'TWIST'];
  const activeIdx = 3;

  return (
    <div
      className={`relative w-full aspect-[16/10] bg-gradient-to-b ${opt.backdropClass} flex flex-col items-center justify-center px-2.5 text-center overflow-hidden border-b border-slate-800/80`}
    >
      <div className="flex flex-wrap items-center justify-center gap-1 leading-tight">
        {words.map((w, idx) => {
          const isActive = idx === activeIdx;
          if (opt.id === 'purple_pill') {
            return (
              <span
                key={w}
                className={`font-caption-impact text-sm sm:text-base tracking-wide uppercase text-white inline-block ${
                  isActive ? 'px-2 py-0.5 rounded-full shadow-md' : 'px-0.5 py-0.5'
                }`}
                style={{
                  backgroundColor: isActive ? opt.highlightColor || '#9333EA' : 'transparent',
                  textShadow: isActive ? '0 1px 4px rgba(0,0,0,0.45)' : '0 2px 4px rgba(0,0,0,0.9)',
                }}
              >
                {w}
              </span>
            );
          }
          if (opt.id === 'bold_stroke') {
            return (
              <span
                key={w}
                className="font-caption-impact text-sm sm:text-base tracking-wide uppercase"
                style={{
                  color: isActive ? opt.highlightColor : '#FFFFFF',
                  textShadow:
                    '-1.5px -1.5px 0 #000, 1.5px -1.5px 0 #000, -1.5px 1.5px 0 #000, 1.5px 1.5px 0 #000',
                }}
              >
                {w}
              </span>
            );
          }
          if (opt.id === 'red_highlight') {
            return (
              <span
                key={w}
                className={`font-black text-xs sm:text-sm uppercase tracking-tight ${
                  isActive ? 'px-1.5 py-0.5 rounded bg-red-600 text-white shadow' : 'text-white'
                }`}
              >
                {w}
              </span>
            );
          }
          if (opt.id === 'sleek') {
            return (
              <span
                key={w}
                className={`text-xs sm:text-sm tracking-wide ${
                  isActive ? 'font-bold text-white underline decoration-amber-400 underline-offset-4' : 'font-medium text-slate-300'
                }`}
              >
                {w.toLowerCase()}
              </span>
            );
          }
          if (opt.id === 'karaoke') {
            return (
              <span
                key={w}
                className={`px-1.5 py-0.5 rounded text-xs font-extrabold uppercase ${
                  isActive
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-black/60 text-slate-200'
                }`}
              >
                {w}
              </span>
            );
          }
          if (opt.id === 'majestic') {
            return (
              <span
                key={w}
                className="font-serif font-bold text-xs sm:text-sm tracking-widest uppercase"
                style={{
                  color: isActive ? '#FDE68A' : '#E2E8F0',
                  textShadow: isActive ? '0 0 12px rgba(245,158,11,0.85)' : '0 1px 4px #000',
                }}
              >
                {w}
              </span>
            );
          }
          // beast
          return (
            <span
              key={w}
              className={`font-caption-impact text-sm sm:text-base uppercase px-1 rounded ${
                isActive ? 'bg-orange-500 text-slate-950 -rotate-2 inline-block shadow' : 'text-white'
              }`}
            >
              {w}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export const CreateSeriesWizard: React.FC<CreateSeriesWizardProps> = ({
  authUser,
  userProfile,
  userSettings,
  availableVideoPasses,
  editingSeries,
  ownerUnlimited = false,
  isVerifiedOwner = false,
  onSignIn,
  onOpenPricing,
  onOpenConnections,
  onOpenDashboard,
  onSeriesSaved,
  onLoadSeriesIntoStudio,
  onShowToast,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const [step, setStep] = useState<number>(1);
  const [draft, setDraft] = useState<SeriesDraftState>(() => {
    if (editingSeries) return { ...DEFAULT_SERIES_DRAFT, ...editingSeries };
    const stored = loadWizardDraftFromLocal();
    return stored ? { ...DEFAULT_SERIES_DRAFT, ...stored } : DEFAULT_SERIES_DRAFT;
  });

  // Voice & Music preview states
  const [playingVoiceId, setPlayingVoiceId] = useState<string | null>(null);
  const [voicePreviewStatus, setVoicePreviewStatus] = useState<string | null>(null);
  const [playingMusicId, setPlayingMusicId] = useState<string | null>(null);
  const [musicPreviewStatus, setMusicPreviewStatus] = useState<string | null>(null);
  const musicAudioRef = useRef<HTMLAudioElement | null>(null);

  // Save & Generate states
  const [isSavingSeries, setIsSavingSeries] = useState(false);
  const [savedNotice, setSavedNotice] = useState<SavedSeriesRecord | null>(null);
  const [showGuestGenerateGate, setShowGuestGenerateGate] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  // Sync if user opens an existing series for editing from Dashboard
  useEffect(() => {
    if (editingSeries) {
      setDraft({ ...DEFAULT_SERIES_DRAFT, ...editingSeries });
      setStep(1);
      setSavedNotice(null);
      setShowGuestGenerateGate(false);
    }
  }, [editingSeries]);

  // Persist wizard selections automatically across steps & refreshes
  useEffect(() => {
    saveWizardDraftToLocal(draft);
  }, [draft]);

  // Clean up audio previews on unmount
  useEffect(() => {
    return () => {
      stopSpeech();
      if (musicAudioRef.current) {
        musicAudioRef.current.pause();
        musicAudioRef.current = null;
      }
    };
  }, []);

  const hasConnectedWebhook = Boolean(
    userSettings.webhookUrl?.trim() || userProfile?.defaultWebhookUrl?.trim()
  );
  const activePack = getTemplatePackById(draft.nicheId);
  const activeVoice = getWizardVoiceById(draft.voice);
  const activeLanguage = getWizardLanguageById(draft.language);
  const activeMusic = getWizardMusicById(draft.musicId);
  const activeArtStyle = getWizardArtStyleById(draft.artStyleId);
  const activeCaption = getWizardCaptionCardById(draft.captionStyleId);

  const creditsRemaining = userProfile
    ? Math.max(0, userProfile.monthlyCredits - userProfile.creditsUsed)
    : 0;

  const estimatedHookCredits = draft.animatedHookEnabled ? ANIMATED_HOOK_CREDIT_COST : 0;

  const updateDraft = <K extends keyof SeriesDraftState>(key: K, value: SeriesDraftState[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setSaveError(null);
  };

  const handleToggleVoicePreview = (voiceId: SeriesDraftState['voice']) => {
    setVoicePreviewStatus(null);
    unlockPreviewAudioContext();
    if (playingVoiceId === voiceId) {
      stopSpeech();
      setPlayingVoiceId(null);
      return;
    }

    const v = getWizardVoiceById(voiceId);
    const sampleLine =
      draft.customIdea.trim() ||
      activeLanguage.sampleLine ||
      activePack.hookLead ||
      `Hi, I am ${v.name}. This is your LoopReel series narrator voice.`;
    setPlayingVoiceId(voiceId);

    speakNarration(
      sampleLine,
      v.rate,
      () => setPlayingVoiceId(voiceId),
      () => setPlayingVoiceId(null),
      () => {
        setPlayingVoiceId(null);
        setVoicePreviewStatus(
          'Browser voice preview is unavailable in this browser. Real Gemini TTS audio generates on export.'
        );
      },
      v.pitch
    );
  };

  const handleToggleMusicPreview = (musicId: SeriesDraftState['musicId'], url: string) => {
    setMusicPreviewStatus(null);
    unlockPreviewAudioContext();
    stopSpeech();
    setPlayingVoiceId(null);
    stopMusicFallback();
    if (musicAudioRef.current) {
      musicAudioRef.current.pause();
      musicAudioRef.current = null;
    }
    if (playingMusicId === musicId) {
      setPlayingMusicId(null);
      return;
    }
    const triggerFallback = () => {
      const ok = playMusicFallbackCadence(musicId, () => setPlayingMusicId(null));
      if (!ok) {
        setPlayingMusicId(null);
        setMusicPreviewStatus('Music track selected — soundtrack mixes automatically on export.');
      }
    };
    if (!url) {
      setPlayingMusicId(musicId);
      triggerFallback();
      return;
    }

    try {
      const audio = new Audio(url);
      audio.volume = 0.35;
      musicAudioRef.current = audio;
      setPlayingMusicId(musicId);
      audio.onended = () => setPlayingMusicId(null);
      audio.onerror = () => triggerFallback();
      audio.play().catch(() => triggerFallback());
    } catch {
      triggerFallback();
    }
  };

  const handleTogglePlatform = (platform: WizardSocialPlatform) => {
    setDraft((prev) => {
      const exists = prev.platforms.includes(platform);
      const next = exists
        ? prev.platforms.filter((p) => p !== platform)
        : [...prev.platforms, platform];
      return { ...prev, platforms: next };
    });
  };

  const handleSaveSeries = async () => {
    setIsSavingSeries(true);
    setSaveError(null);
    const cleanName =
      draft.seriesName.trim() || `${activePack.name} · ${activeArtStyle.label} Series`;
    const readyDraft: SeriesDraftState = { ...draft, seriesName: cleanName };

    try {
      let saved: SavedSeriesRecord;
      if (authUser) {
        saved = await saveSeriesToFirestore(authUser.uid, readyDraft);
        onShowToast?.(`Saved "${saved.seriesName}" to your LoopReel cloud account!`, 'success');
      } else {
        saved = saveLocalSeries(readyDraft);
        onShowToast?.(
          `Saved "${saved.seriesName}" locally — sign up anytime to sync to your cloud calendar.`,
          'success'
        );
      }
      setDraft((prev) => ({ ...prev, id: saved.id, seriesName: saved.seriesName }));
      setSavedNotice(saved);
      onSeriesSaved(saved);
    } catch (err: any) {
      const msg = err?.message || 'Could not save series configuration.';
      setSaveError(msg);
      onShowToast?.(msg, 'error');
    } finally {
      setIsSavingSeries(false);
    }
  };

  const handleGenerateEpisode = () => {
    const cleanName =
      draft.seriesName.trim() || `${activePack.name} · ${activeArtStyle.label} Series`;
    const readyDraft: SeriesDraftState = { ...draft, seriesName: cleanName };

    // Always preserve locally before gate or studio handoff
    saveWizardDraftToLocal(readyDraft);

    if (!authUser) {
      // Guest gate: show exact upfront credit cost without calling any paid API
      setShowGuestGenerateGate(true);
      return;
    }

    onLoadSeriesIntoStudio(readyDraft);
  };

  const stepsMeta = isEs ? STEP_META_ES : STEP_META;
  const currentMeta = stepsMeta[step - 1] || stepsMeta[0];
  const progressPercent = Math.round((step / SERIES_TOTAL_STEPS) * 100);

  const summaryRows = useMemo(
    () => [
      { label: isEs ? 'Nicho' : 'Niche', value: activePack.name },
      { label: isEs ? 'Idea' : 'Idea', value: draft.customIdea.trim() || activePack.idea },
      {
        label: isEs ? 'Idioma y Voz' : 'Language & Voice',
        value: `${activeLanguage.label} · ${activeVoice.name} (${activeVoice.tags.join(', ')})`,
      },
      {
        label: isEs ? 'Música' : 'Music',
        value:
          draft.musicId === 'custom_url'
            ? draft.customMusicUrl.trim() || (isEs ? 'URL personalizada' : 'Custom URL (not entered)')
            : activeMusic.label,
      },
      { label: isEs ? 'Estilo Visual' : 'Art Style', value: activeArtStyle.label },
      { label: isEs ? 'Subtítulos' : 'Captions', value: activeCaption.label },
      {
        label: isEs ? 'Efectos' : 'Effects',
        value: [
          draft.glitchEffect ? (isEs ? 'Glitch SÍ (0 cr)' : 'Glitch ON (0 cr)') : (isEs ? 'Glitch NO' : 'Glitch OFF'),
          draft.animatedHookEnabled
            ? `${isEs ? 'Gancho Animado 5s SÍ' : '5s Animated Hook ON'} (${ANIMATED_HOOK_CREDIT_COST} cr)`
            : isEs ? 'Gancho Animado 5s NO' : '5s Animated Hook OFF',
        ].join(' · '),
      },
      {
        label: isEs ? 'Serie predeterminada' : 'Series Preset',
        value:
          draft.seriesName.trim() || 'Wholesome History: Moments That Melt You',
      },
      {
        label: isEs ? 'Horario (Planificado)' : 'Schedule (Planned)',
        value: `${draft.duration === '60s' ? '60–70s' : draft.duration} · ${draft.cadence.replace(/_/g, ' ')} @ ${draft.publishTime === '22:30' ? '10:30 PM' : draft.publishTime} local · ${
          isEs ? 'Cola Lista · Pendiente de Aprobación' : 'Ready Queue · Pending Owner Approval'
        }`,
      },
      {
        label: isEs ? 'Tarjeta final' : 'End Card',
        value: isEs
          ? 'Silencio 2s: Made with LoopReel · Try 1 free at tryloopreel.com'
          : 'Silent 2s after narration: Made with LoopReel · Try 1 free at tryloopreel.com',
      },
    ],
    [
      isEs,
      activePack,
      draft,
      activeLanguage,
      activeVoice,
      activeMusic,
      activeArtStyle,
      activeCaption,
    ]
  );

  return (
    <section
      id="create-series-wizard"
      data-testid="create-series-wizard"
      aria-label="Guided 8-Step Create Series Wizard"
      className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-5 min-w-0"
    >
      {/* Header & Progress Bar */}
      <div className="space-y-3 pb-4 border-b border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
            <Wand2 className="w-4 h-4 shrink-0" />
            <span>{isEs ? 'Crear Serie' : 'Create Series'}</span>
            <span aria-hidden="true" className="text-slate-600">·</span>
            <span data-testid="wizard-step-indicator" className="font-mono tabular-nums text-white">
              {isEs ? `Paso ${step}/${SERIES_TOTAL_STEPS}` : `Step ${step}/${SERIES_TOTAL_STEPS}`}
            </span>
          </div>

          <div className="text-[11px] text-slate-400">
            {authUser
              ? isEs ? 'Constructor de series sincronizado' : 'Cloud-synced series builder'
              : isEs ? 'Pasos 1–5 gratis · Regístrate para exportar' : 'Steps 1–5 free · Signup to generate & export'}
          </div>
        </div>

        {/* Visual Progress Bar */}
        <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-200"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Clickable Step Selector Strip */}
        <div className="flex flex-wrap items-center gap-1">
          {stepsMeta.map((s) => {
            const isCurrent = s.num === step;
            const isPast = s.num < step;
            return (
              <button
                key={s.num}
                type="button"
                data-testid={`wizard-step-pill-${s.num}`}
                onClick={() => setStep(s.num)}
                className={`px-2 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap tabular-nums ${
                  isCurrent
                    ? 'bg-amber-400 text-slate-950'
                    : isPast
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-500/25'
                    : 'bg-slate-950 text-slate-400 border border-slate-800 hover:text-white'
                }`}
              >
                {s.num}. {s.shortLabel}
              </button>
            );
          })}
        </div>

        <div className="pt-1">
          <h2 className="text-lg sm:text-xl font-black tracking-tight text-white [text-wrap:balance]">
            {currentMeta.title}
          </h2>
          <p className="text-xs sm:text-sm text-slate-400">{currentMeta.subtitle}</p>
        </div>
      </div>

      {/* STEP 1: Niche & Idea */}
      {step === 1 && (
        <div data-testid="wizard-step-1" className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {TEMPLATE_PACKS.map((pack) => {
              const shortName = (isEs ? NICHE_LABELS_ES[pack.id] : NICHE_LABELS[pack.id]) || NICHE_LABELS[pack.id];
              const isSelected = draft.nicheId === pack.id;
              return (
                <button
                  key={pack.id}
                  type="button"
                  data-testid={`wizard-niche-${pack.id}`}
                  aria-pressed={isSelected}
                  onClick={() => updateDraft('nicheId', pack.id)}
                  className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isSelected
                      ? 'border-amber-400 ring-2 ring-amber-400/60 bg-amber-500/10'
                      : 'border-slate-800 hover:border-slate-600 bg-[#090c12]'
                  }`}
                >
                  <div className="relative w-full aspect-[16/10] bg-[#06080d] overflow-hidden">
                    <StoryNicheArtwork
                      packId={pack.id}
                      alt={`${shortName} cinematic niche visual card`}
                    />
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow ring-2 ring-black/80"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                    <span className="absolute bottom-1.5 left-2 text-xs font-black text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)]">
                      {shortName}
                    </span>
                  </div>
                  <div className="p-2 text-[11px] text-slate-400 truncate">{pack.tagline}</div>
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="wizard-custom-idea" className="text-xs font-bold text-white block">
              {isEs ? 'Idea de episodio o serie personalizada' : 'Custom episode or series idea'}{' '}
              <span className="font-normal text-slate-400">
                {isEs ? '(opcional — usa el valor predeterminado del nicho si se deja en blanco)' : '(optional — uses niche default if blank)'}
              </span>
            </label>
            <textarea
              id="wizard-custom-idea"
              data-testid="wizard-custom-idea-input"
              rows={2}
              maxLength={400}
              value={draft.customIdea}
              onChange={(e) => updateDraft('customIdea', e.target.value)}
              placeholder={activePack.idea}
              className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none resize-none"
            />
          </div>

          {/* DO / DON'T Prompt Guide */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-950 border border-emerald-500/25 p-3 space-y-2">
              <div className="font-black text-emerald-300">
                {isEs ? 'HACER · Momento de historia específico' : 'DO · Specific story moment'}
              </div>
              <div className="space-y-1.5">
                {WIZARD_DO_EXAMPLES.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      updateDraft('nicheId', ex.nicheId);
                      updateDraft('customIdea', ex.text);
                    }}
                    className="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-800 text-[11px] text-slate-200 cursor-pointer"
                  >
                    &ldquo;{ex.text}&rdquo;
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-slate-950 border border-rose-500/25 p-3 space-y-1.5">
              <div className="font-black text-rose-300">
                {isEs ? 'NO HACER · Prompts vagos' : "DON'T · Vague prompts"}
              </div>
              <p className="text-slate-300">
                &ldquo;{isEs ? 'haz un video genial' : 'make a cool video'}&rdquo; · &ldquo;{isEs ? 'mi producto es genial' : 'my product is great'}&rdquo;
              </p>
              <p className="text-[11px] text-slate-400">
                {isEs ? 'Incluye a quién le sucedió, el punto de giro y el desenlace.' : 'Include who it happened to, the turning point, and the payoff.'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: Language & Voice */}
      {step === 2 && (
        <div data-testid="wizard-step-2" className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
              <Globe className="w-3.5 h-3.5 text-amber-300" />
              <span>{isEs ? 'Idioma' : 'Language'}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {WIZARD_LANGUAGES.map((lang) => {
                const isSelected = draft.language === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    data-testid={`wizard-lang-${lang.id}`}
                    aria-pressed={isSelected}
                    onClick={() => updateDraft('language', lang.id)}
                    className={`relative p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between gap-2 ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/60 text-white'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-mono font-bold text-amber-300">
                        {lang.shortCode}
                      </div>
                      <div className="text-xs font-bold truncate">{lang.label}</div>
                    </div>
                    {isSelected && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Mic className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  {isEs
                    ? 'Voz del Narrador (5 voces reales de LoopReel Gemini)'
                    : 'Narrator Voice (5 real LoopReel Gemini voices)'}
                </span>
              </div>
              <span className="text-[11px] text-slate-400">
                {isEs ? 'Muestra gratuita en navegador · 0 créditos' : 'Free browser sample · 0 credits'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {WIZARD_VOICES.map((voice) => {
                const isSelected = draft.voice === voice.id;
                const isPlaying = playingVoiceId === voice.id;
                return (
                  <div
                    key={voice.id}
                    className={`relative rounded-xl border overflow-hidden transition-all flex flex-col justify-between ${
                      isSelected
                        ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-950'
                        : 'border-slate-800 hover:border-slate-600 bg-slate-950/90'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid={`wizard-voice-${voice.id}`}
                      aria-pressed={isSelected}
                      onClick={() => updateDraft('voice', voice.id)}
                      className="w-full text-left cursor-pointer focus-visible:outline-none"
                    >
                      <div
                        className={`h-14 px-3 py-2 bg-gradient-to-r ${voice.accentGradient} flex items-center justify-between border-b border-slate-800/80`}
                      >
                        <div>
                          <div className="text-sm font-black text-white">{voice.name}</div>
                          <div className="text-[11px] text-amber-200/90">
                            {voice.tags.join(' · ')}
                          </div>
                        </div>
                        {isSelected && (
                          <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </span>
                        )}
                      </div>
                      <p className="p-2.5 text-[11px] text-slate-400 leading-snug">
                        {isEs ? (VOICE_DESC_ES[voice.id] || voice.description) : voice.description}
                      </p>
                    </button>

                    <div className="px-2.5 pb-2.5">
                      <button
                        type="button"
                        data-testid={`wizard-voice-preview-${voice.id}`}
                        onClick={() => handleToggleVoicePreview(voice.id)}
                        className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          isPlaying
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-sky-300'
                        }`}
                      >
                        {isPlaying ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>{isEs ? 'Detener' : 'Stop Preview'}</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>{isEs ? 'Reproducir' : 'Play Preview'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {voicePreviewStatus && (
              <p
                data-testid="wizard-voice-preview-note"
                className="text-xs text-amber-300/90 flex items-center gap-1.5"
              >
                <Volume2 className="w-3.5 h-3.5 shrink-0" />
                <span>{voicePreviewStatus}</span>
              </p>
            )}
          </div>
        </div>
      )}

      {/* STEP 3: Music */}
      {step === 3 && (
        <div data-testid="wizard-step-3" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {WIZARD_MUSIC_PRESETS.map((track) => {
              const isSelected = draft.musicId === track.id;
              const isPlaying = playingMusicId === track.id;
              const canPlay = Boolean(track.url);
              return (
                <div
                  key={track.id}
                  className={`rounded-xl border overflow-hidden transition-all flex flex-col justify-between ${
                    isSelected
                      ? 'border-amber-400 ring-2 ring-amber-400/50 bg-slate-950'
                      : 'border-slate-800 hover:border-slate-600 bg-slate-950/90'
                  }`}
                >
                  <button
                    type="button"
                    data-testid={`wizard-music-${track.id}`}
                    aria-pressed={isSelected}
                    onClick={() => updateDraft('musicId', track.id)}
                    className="w-full text-left cursor-pointer"
                  >
                    <div
                      className={`h-16 px-3 py-2.5 bg-gradient-to-br ${track.gradientClass} flex items-center justify-between border-b border-slate-800/80`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Music className="w-4 h-4 text-amber-300 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-black text-white truncate">
                            {track.label}
                          </div>
                          <div className="text-[11px] text-slate-300 truncate">{track.mood}</div>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>

                  <div className="p-2.5">
                    {canPlay ? (
                      <button
                        type="button"
                        data-testid={`wizard-music-preview-${track.id}`}
                        onClick={() => handleToggleMusicPreview(track.id, track.url)}
                        className={`w-full min-h-[34px] px-2.5 py-1.5 rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          isPlaying
                            ? 'bg-rose-500 text-white'
                            : 'bg-slate-900 hover:bg-slate-800 border border-slate-700 text-amber-300'
                        }`}
                      >
                        {isPlaying ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Stop Track</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Preview Track</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <div className="text-[11px] text-slate-400 text-center py-1">
                        {track.id === 'none'
                          ? 'Clean voiceover · No music track'
                          : 'Enter https:// MP3/WAV URL below'}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {draft.musicId === 'custom_url' && (
            <div className="space-y-1.5">
              <label htmlFor="wizard-custom-music-url" className="text-xs font-bold text-white block">
                Custom Background Music URL (https://)
              </label>
              <input
                id="wizard-custom-music-url"
                data-testid="wizard-custom-music-input"
                type="url"
                value={draft.customMusicUrl}
                onChange={(e) => updateDraft('customMusicUrl', e.target.value)}
                placeholder="https://example.com/my-loop-track.mp3"
                className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
              />
            </div>
          )}

          {musicPreviewStatus && (
            <p
              data-testid="wizard-music-preview-note"
              className="text-xs text-amber-300/90 flex items-center gap-1.5"
            >
              <Volume2 className="w-3.5 h-3.5 shrink-0" />
              <span>{musicPreviewStatus}</span>
            </p>
          )}
        </div>
      )}

      {/* STEP 4: Art Style Visual Image Cards */}
      {step === 4 && (
        <div data-testid="wizard-step-4" className="space-y-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            {WIZARD_ART_STYLES.map((style) => {
              const isSelected = draft.artStyleId === style.id;
              return (
                <button
                  key={style.id}
                  type="button"
                  data-testid={`wizard-art-${style.id}`}
                  aria-pressed={isSelected}
                  onClick={() => updateDraft('artStyleId', style.id)}
                  className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                    isSelected
                      ? 'border-amber-400 ring-2 ring-amber-400/65 bg-amber-500/10'
                      : 'border-slate-800 hover:border-slate-600 bg-slate-950/90'
                  }`}
                >
                  <div className="relative w-full aspect-[4/3] overflow-hidden border-b border-slate-800/80">
                    {renderArtStyleArtwork(style)}
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow ring-2 ring-slate-950"
                      >
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="p-2 space-y-0.5">
                    <div className="text-xs font-extrabold text-white truncate">{style.label}</div>
                    <div className="text-[10px] text-slate-400 truncate">
                      {isEs ? (ART_STYLE_DESC_ES[style.id] || style.shortDesc) : style.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] text-slate-400">
            {isEs ? 'Estilo visual seleccionado:' : 'Selected visual style:'}{' '}
            <span className="text-slate-200 font-semibold">{activeArtStyle.label}</span>
          </p>
        </div>
      )}

      {/* STEP 5: Caption Style Visual Cards with Live Preview */}
      {step === 5 && (
        <div data-testid="wizard-step-5" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {WIZARD_CAPTION_STYLES.map((cap) => {
            const isSelected = draft.captionStyleId === cap.id;
            return (
              <button
                key={cap.id}
                type="button"
                data-testid={`wizard-caption-${cap.id}`}
                aria-pressed={isSelected}
                onClick={() => updateDraft('captionStyleId', cap.id)}
                className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer flex flex-col focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 ${
                  isSelected
                    ? 'border-amber-400 ring-2 ring-amber-400/65 bg-amber-500/10'
                    : 'border-slate-800 hover:border-slate-600 bg-slate-950/90'
                }`}
              >
                <div className="relative w-full">
                  {renderLiveCaptionPreview(cap)}
                  {isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shadow ring-2 ring-slate-950"
                    >
                      <Check className="w-3 h-3 stroke-[3]" />
                    </span>
                  )}
                </div>
                <div className="p-2.5 space-y-0.5">
                  <div className="text-xs sm:text-sm font-extrabold text-white truncate flex items-center gap-1.5">
                    <Type className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                    <span>{isEs ? cap.labelEs : cap.label}</span>
                  </div>
                  <div className="text-[11px] text-slate-400 truncate">
                    {isEs ? cap.subtitleEs : cap.subtitle}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* STEP 6: Effects & Premium 5s Animated Hook */}
      {step === 6 && (
        <div data-testid="wizard-step-6" className="space-y-3">
          {/* Glitch Toggle */}
          <label className="flex items-start justify-between gap-3 p-4 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <div className="space-y-1 min-w-0">
              <div className="text-sm font-black text-white">
                {isEs ? 'Efecto de transición Glitch' : 'Glitch Transition Effect'}{' '}
                <span className="text-xs font-mono text-emerald-300">
                  {isEs ? '· 0 créditos' : '· 0 credits'}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {isEs
                  ? 'Agrega cortes rápidos de cámara para suspenso y giros dramáticos.'
                  : 'Adds snappy whip-pan scene cuts for high-tempo suspense and plot twists.'}
              </p>
            </div>
            <input
              type="checkbox"
              data-testid="wizard-effect-glitch"
              checked={draft.glitchEffect}
              onChange={(e) => updateDraft('glitchEffect', e.target.checked)}
              className="mt-1 w-5 h-5 accent-amber-400 cursor-pointer shrink-0"
            />
          </label>

          {/* Animated Hook 5s True AI Video Toggle */}
          <div className="p-4 rounded-xl bg-slate-950 border border-amber-500/35 space-y-3">
            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div className="space-y-1 min-w-0">
                <div className="text-sm font-black text-white flex flex-wrap items-center gap-2">
                  <span>{isEs ? 'Gancho animado (Video IA real de 5s)' : 'Animated Hook (5s True AI Video)'}</span>
                  <span
                    data-testid="wizard-animated-hook-cost"
                    className="text-xs font-mono font-bold text-amber-300 tabular-nums"
                  >
                    {ANIMATED_HOOK_CREDIT_COST} {isEs ? 'créditos / clip' : 'credits / clip'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {isEs
                    ? `Desactivado por defecto. Convierte el gancho de la Escena 1 en auténtico video vertical IA de 9:16 y 5 segundos (usa ${ANIMATED_HOOK_CREDIT_COST} créditos o 1 Pase de Video IA de $9.99). Los créditos solo se cobran si la generación es exitosa.`
                    : `Off by default. Turns your opening Scene 1 hook into true 5-second vertical 9:16 AI video motion (uses ${ANIMATED_HOOK_CREDIT_COST} credits or 1 $9.99 Single AI Video Pass). Credits are charged only after generation succeeds.`}
                </p>
              </div>
              <input
                type="checkbox"
                data-testid="wizard-effect-animated-hook"
                checked={draft.animatedHookEnabled}
                onChange={(e) => updateDraft('animatedHookEnabled', e.target.checked)}
                className="mt-1 w-5 h-5 accent-amber-400 cursor-pointer shrink-0"
              />
            </label>

            {draft.animatedHookEnabled && (
              <div className="pt-2 border-t border-slate-800 space-y-2">
                <div className="text-xs font-bold text-slate-200">
                  {isEs ? 'Modelo de video IA real' : 'True AI Video Model'}
                </div>
                <div className="grid grid-cols-1 gap-2">
                  {WIZARD_HOOK_MODELS.map((m) => {
                    const isSelected = draft.animatedHookModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => updateDraft('animatedHookModel', m.id)}
                        className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-400 text-white'
                            : 'bg-slate-900 border-slate-800 text-slate-300'
                        }`}
                      >
                        <div>
                          <div className="text-xs font-extrabold">{m.label}</div>
                          <div className="text-[11px] text-slate-400">{m.note}</div>
                        </div>
                        <span className="text-xs font-mono font-bold text-amber-300 shrink-0 tabular-nums">
                          {m.credits} cr
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STEP 7: Connect Social Accounts (Owner Only Status + Skippable Platform Targets) */}
      {step === 7 && (
        <div data-testid="wizard-step-7" className="space-y-4">
          {isVerifiedOwner && (
            <div
              data-testid="wizard-connection-status-banner"
              className={`p-3.5 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                hasConnectedWebhook
                  ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-100'
                  : 'bg-slate-950 border-slate-800 text-slate-300'
              }`}
            >
              <div className="flex items-start gap-2 min-w-0">
                <Link2
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    hasConnectedWebhook ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                />
                <div>
                  <div className="font-bold text-white">
                    {hasConnectedWebhook
                      ? (isEs ? 'Webhook de Make.com / Buffer configurado' : 'Make.com / Buffer Webhook Configured')
                      : (isEs ? 'Ningún webhook de publicación conectado aún' : 'No publishing webhook connected yet')}
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {hasConnectedWebhook
                      ? (isEs ? 'Tu webhook guardado en Conexiones está listo para envío manual o por Autopilot.' : 'Your saved webhook in Connections is ready for manual or Autopilot dispatch.')
                      : (isEs ? 'Selecciona plataformas destino para tu plan de serie o vincula Make.com/Buffer en Conexiones en cualquier momento.' : 'Select target platforms for your series plan, or link Make.com/Buffer in Connections anytime.')}
                  </p>
                </div>
              </div>

              <button
                type="button"
                data-testid="wizard-open-connections-btn"
                onClick={onOpenConnections}
                className="min-h-[38px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-amber-200 text-xs font-bold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>
                  {hasConnectedWebhook
                    ? (isEs ? 'Administrar Conexiones' : 'Manage Connections')
                    : (isEs ? 'Configurar Conexiones' : 'Setup Connections')}
                </span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {WIZARD_SOCIAL_PLATFORMS.map((p) => {
              const isSelected = draft.platforms.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  data-testid={`wizard-platform-${p.shortName.toLowerCase()}`}
                  aria-pressed={isSelected}
                  onClick={() => handleTogglePlatform(p.id)}
                  className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer bg-gradient-to-br ${
                    p.accentClass
                  } ${
                    isSelected ? 'ring-2 ring-amber-400 border-amber-400' : 'opacity-80 hover:opacity-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-black text-white">{p.id}</span>
                    {isSelected && (
                      <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400 mt-1">{p.aspectNote}</div>
                  {isVerifiedOwner ? (
                    <div className="text-[11px] font-semibold mt-2 text-slate-300">
                      Status:{' '}
                      <span className={hasConnectedWebhook ? 'text-emerald-300' : 'text-amber-300'}>
                        {hasConnectedWebhook ? 'Webhook Ready' : 'Not connected'}
                      </span>
                    </div>
                  ) : (
                    <div className="text-[11px] font-semibold mt-2 text-slate-300">
                      {isSelected
                        ? isEs ? 'Incluido en el plan' : 'Included in plan'
                        : isEs ? 'Toca para seleccionar' : 'Tap to select'}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 8: Series Details, Schedule Preference & Full Summary */}
      {step === 8 && (
        <div data-testid="wizard-step-8" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="wizard-series-name" className="text-xs font-bold text-white block">
                {isEs ? 'Nombre de la serie' : 'Series Name'}
              </label>
              <input
                id="wizard-series-name"
                data-testid="wizard-series-name-input"
                type="text"
                maxLength={100}
                value={draft.seriesName}
                onChange={(e) => updateDraft('seriesName', e.target.value)}
                placeholder={`${activePack.name} · ${activeArtStyle.label} Series`}
                className="w-full rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="wizard-publish-time" className="text-xs font-bold text-white block">
                {isEs ? 'Hora de publicación planificada' : 'Planned Publish Time'}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="wizard-publish-time"
                  data-testid="wizard-publish-time-input"
                  type="time"
                  value={draft.publishTime}
                  onChange={(e) => updateDraft('publishTime', e.target.value)}
                  className="flex-1 rounded-xl bg-slate-950 border border-slate-700 focus:border-amber-400 px-3.5 py-2.5 text-sm font-mono text-white outline-none"
                />
                <div className="flex items-center gap-1">
                  {(['daily', 'three_per_week', 'weekly'] as WizardCadence[]).map((cad) => (
                    <button
                      key={cad}
                      type="button"
                      aria-pressed={draft.cadence === cad}
                      onClick={() => updateDraft('cadence', cad)}
                      className={`px-2.5 py-2 rounded-xl border text-[11px] font-bold cursor-pointer whitespace-nowrap ${
                        draft.cadence === cad
                          ? 'bg-amber-400 text-slate-950 border-amber-300'
                          : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      {cad === 'daily'
                        ? (isEs ? 'Diario' : 'Daily')
                        : cad === 'three_per_week'
                          ? '3×/sem'
                          : (isEs ? 'Semanal' : 'Weekly')}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Duration Choice Cards */}
          <div className="space-y-1.5">
            <div className="text-xs font-bold text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-300" />
              <span>{isEs ? 'Duración del episodio' : 'Episode Duration'}</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {WIZARD_DURATION_CHOICES.map((d) => {
                const isSelected = draft.duration === d.id;
                return (
                  <button
                    key={d.id}
                    type="button"
                    data-testid={`wizard-duration-${d.id}`}
                    aria-pressed={isSelected}
                    onClick={() => updateDraft('duration', d.id)}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-500/15 border-amber-400 ring-1 ring-amber-400/60 text-white'
                        : 'bg-slate-950 border-slate-800 hover:border-slate-600 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-black tabular-nums">{d.label}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-amber-300" />}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {d.scenesEstimate} · {d.wordsEstimate}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6-Hour Review Preference */}
          <label className="flex items-start gap-2.5 p-3.5 rounded-xl bg-slate-950 border border-slate-800 cursor-pointer">
            <input
              type="checkbox"
              data-testid="wizard-6h-review-checkbox"
              checked={draft.generateSixHoursBefore}
              onChange={(e) => updateDraft('generateSixHoursBefore', e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-emerald-400 cursor-pointer shrink-0"
            />
            <div className="text-xs">
              <div className="font-bold text-white">
                {isEs
                  ? 'Generar antes de publicar · Cola Lista (Pendiente de Aprobación)'
                  : 'Generate before publish · Ready Queue · Pending Owner Approval'}{' '}
                <span className="font-normal text-slate-400">
                  {isEs ? '(cero publicación automática sin aprobación)' : '(zero auto-posting without approval)'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {isEs
                  ? 'Guarda tu espacio planificado (predeterminado 10:30 PM local) en el calendario. LoopReel nunca publica automáticamente sin tu aprobación.'
                  : 'Saves your planned slot (default 10:30 PM local) to the Dashboard Calendar. LoopReel never auto-posts without owner approval.'}
              </p>
            </div>
          </label>

          {/* Complete Summary Before Save / Generate */}
          <div
            data-testid="wizard-summary-card"
            className="rounded-xl bg-slate-950 border border-amber-500/35 p-4 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-black text-white">
                {isEs ? 'Resumen de la Serie' : 'Series Summary'}
              </h3>
              <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                {estimatedHookCredits > 0
                  ? isEs
                    ? `Costo: ${estimatedHookCredits} créditos (Gancho animado 5s)`
                    : `Cost: ${estimatedHookCredits} credits (5s Animated Hook)`
                  : isEs
                    ? 'Costo: 1 Video Gratis o créditos del plan'
                    : 'Cost: 1 Free Image-Scene Video (or plan credits)'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              {summaryRows.map((row) => (
                <div key={row.label} className="border-t border-slate-800/80 pt-1.5 min-w-0">
                  <div className="text-[10px] font-mono uppercase text-slate-400">{row.label}</div>
                  <div className="text-slate-100 font-semibold truncate" title={row.value}>
                    {row.value}
                  </div>
                </div>
              ))}
            </div>

            {saveError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-rose-950/60 border border-rose-500/40 text-xs text-rose-200 flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>{saveError}</span>
              </div>
            )}

            {savedNotice && (
              <div
                data-testid="wizard-series-saved-banner"
                className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/40 text-xs text-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span>
                    {isEs ? 'Guardado' : 'Saved'} <strong>{savedNotice.seriesName}</strong>{' '}
                    {savedNotice.storage === 'firestore'
                      ? isEs ? 'en tu cuenta.' : 'to your cloud account.'
                      : isEs ? 'localmente.' : 'locally (sign up to sync across devices).'}
                  </span>
                </div>
                <button
                  type="button"
                  data-testid="wizard-view-dashboard-btn"
                  onClick={onOpenDashboard}
                  className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs inline-flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  <Calendar className="w-3.5 h-3.5" />
                  <span>{isEs ? 'Abrir Panel' : 'Open Dashboard'}</span>
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-1">
              <button
                type="button"
                data-testid="wizard-save-series-btn"
                disabled={isSavingSeries}
                onClick={() => void handleSaveSeries()}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSavingSeries ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 text-amber-300" />
                )}
                <span>
                  {authUser
                    ? isEs ? 'Guardar Serie en Cuenta' : 'Save Series to Cloud'
                    : isEs ? 'Guardar Serie Localmente' : 'Save Series Locally'}
                </span>
              </button>

              <button
                type="button"
                data-testid="wizard-generate-episode-btn"
                onClick={handleGenerateEpisode}
                className="flex-1 min-h-[46px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 via-amber-300 to-emerald-300 hover:from-amber-300 hover:to-emerald-200 text-slate-950 font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-lg shadow-amber-500/20"
              >
                {!authUser ? (
                  <Lock className="w-4 h-4 shrink-0" />
                ) : (
                  <Sparkles className="w-4 h-4 shrink-0" />
                )}
                <span>
                  {authUser
                    ? isEs ? 'Cargar y Generar en Estudio' : 'Load & Generate in Studio'
                    : estimatedHookCredits > 0
                      ? isEs
                        ? `Generar Episodio (${estimatedHookCredits} créditos)`
                        : `Generate Episode (${estimatedHookCredits} credits)`
                      : isEs
                        ? 'Regístrate Gratis para Generar'
                        : 'Sign Up Free to Generate'}
                </span>
              </button>
            </div>
          </div>

          {/* Guest Signup + Credit Cost Gate (Zero Paid API Calls) */}
          {showGuestGenerateGate && !authUser && (
            <div
              data-testid="wizard-guest-generate-gate"
              role="region"
              aria-label="Sign up required to generate episode"
              className="rounded-2xl bg-slate-950 border border-amber-400/55 p-4 space-y-3"
            >
              <div className="flex items-start gap-2.5">
                <Lock className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h4 className="text-sm font-black text-white">
                    Sign up to generate &amp; export your series episode
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Your 8-step series setup is saved automatically.{' '}
                    {estimatedHookCredits > 0 ? (
                      <>
                        Because <strong className="text-white">Animated Hook (5s)</strong> is ON,
                        generating the animated hook requires{' '}
                        <strong className="text-amber-300">{estimatedHookCredits} credits</strong>{' '}
                        (plan credits from $14.99/mo or Build a 40s True AI Video — $9.99). Turn it
                        OFF for your 1 free clean image-scene video with a silent 2s end card.
                      </>
                    ) : (
                      <>
                        Your first image-scene video (up to 60–70s of clean scenes + silent 2s end card) is{' '}
                        <strong className="text-emerald-300">FREE</strong> after signing in — no
                        card required.
                      </>
                    )}
                  </p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <button
                  type="button"
                  data-testid="wizard-gate-signin-btn"
                  onClick={() => void onSignIn()}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogIn className="w-4 h-4 shrink-0" />
                  <span>Sign Up / Sign In with Google</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenPricing}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-amber-400/40 text-amber-200 font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Crown className="w-4 h-4 shrink-0" />
                  <span>
                    View Plans &amp; 40s Pass ($9.99)
                    {availableVideoPasses > 0 ? ` (${availableVideoPasses} ready)` : ''}
                  </span>
                </button>
              </div>

              {authUser && (ownerUnlimited || userProfile) && (
                <div
                  className={`text-[11px] font-mono ${
                    ownerUnlimited ? 'text-emerald-300 font-bold' : 'text-slate-400'
                  }`}
                >
                  Balance: {ownerUnlimited ? '∞ Owner Unlimited' : `${creditsRemaining} credits`}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Footer Navigation: Back / Skip / Next */}
      <div className="pt-4 border-t border-slate-800 flex items-center justify-between gap-2">
        <button
          type="button"
          data-testid="wizard-back-btn"
          disabled={step <= 1}
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs sm:text-sm font-bold text-slate-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isEs ? 'Atrás' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-2">
          {step === 7 && (
            <button
              type="button"
              data-testid="wizard-skip-connect-btn"
              onClick={() => setStep(8)}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-slate-300 cursor-pointer whitespace-nowrap"
            >
              {isEs ? 'Omitir por ahora' : 'Skip for now'}
            </button>
          )}

          {step < SERIES_TOTAL_STEPS ? (
            <button
              type="button"
              data-testid="wizard-next-btn"
              onClick={() => setStep((s) => Math.min(SERIES_TOTAL_STEPS, s + 1))}
              className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <span>{isEs ? 'Siguiente' : 'Next'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenDashboard}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-700 text-xs font-bold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Film className="w-3.5 h-3.5" />
              <span>{isEs ? 'Panel' : 'Dashboard'}</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
