import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, Film, Mic, Sparkles, Square, Type, Volume2 } from 'lucide-react';
import {
  APEX_CINEMA_PRESETS,
  STRAY_ANIMAL_HERO_PRESET,
  TRUE_ANIMAL_HERO_PRESETS,
  VIRAL_ART_STYLES,
  VIRAL_SKIT_TEMPLATES,
} from '../../lib/viralSkitPresets';
import { localizeStylePresetLabel, useAppLanguage } from '../data/i18n';
import { localizeGalleryCard, localizeVaultPreset } from '../data/storyCardLocalizations';
import { VISUAL_GALLERY_CARDS } from '../data/visualGallery';
import { getWizardCopy } from '../data/wizardCopy';
import {
  DEFAULT_LYNX_COVER_IMG,
  DURATION_SCENE_TARGETS,
  JANITOR_LOCAL_FALLBACK_IMG,
  getVaultFallbackCover,
  getVaultThumbnailForPreset,
} from '../data/vaultThumbnails';
import type { CaptionStyle, RenderJob } from '../types/renderManifest';
import { speakNarration, stopSpeech, unlockPreviewAudioContext } from '../utils/speechAudio';
import { CaptionStylePreviewBadge } from './CaptionsEditor';

interface LiveReelPreviewStripProps {
  job: RenderJob;
  creatorStep: 1 | 2 | 3 | 4 | 5 | 6;
  totalDurationSec: number;
  storyLength?: '15s' | '30s' | '60s';
  compiledCoverUrl?: string | null;
  selectedStoryImageUrl?: string | null;
  step5Disabled?: boolean;
  onExpandPreview: () => void;
}

const VOICE_DISPLAY_MAP: Record<string, { en: string; es: string; ar: string; rate: number; pitch: number }> = {
  Charon: { en: 'Charon Deep', es: 'Charon Profundo', ar: 'شارون عميق', rate: 0.94, pitch: 0.82 },
  Fenrir: { en: 'Fenrir Bold', es: 'Fenrir Intenso', ar: 'فنرير جريء', rate: 0.98, pitch: 0.88 },
  Kore: { en: 'Kore Crisp', es: 'Kore Nítida', ar: 'كوري واضح', rate: 1.0, pitch: 1.05 },
  Puck: { en: 'Puck Playful', es: 'Puck Enérgico', ar: 'باك حيوي', rate: 1.08, pitch: 1.12 },
  Aoede: { en: 'Aoede Smooth', es: 'Aoede Suave', ar: 'آيود ناعم', rate: 1.0, pitch: 1.04 },
  Zephyr: { en: 'Zephyr Warm (Riley style)', es: 'Zephyr Cálida', ar: 'زيفير دافئ', rate: 1.04, pitch: 1.03 },
};

const CAPTION_DISPLAY_MAP: Record<CaptionStyle, { en: string; es: string; ar: string }> = {
  'purple-pill-karaoke': { en: 'Purple Pill', es: 'Píldora Morada', ar: 'شريط بنفسجي' },
  'hormozi-bold': { en: 'Bold Stroke', es: 'Contorno Grueso', ar: 'خط عريض' },
  'bold-pop': { en: 'Red Highlight', es: 'Resaltado Rojo', ar: 'تمييز أحمر' },
  'neon-glow': { en: 'Neon Glow', es: 'Brillo Neón', ar: 'توهج نيون' },
  'clean-minimal': { en: 'Clean Minimal', es: 'Minimalista', ar: 'بسيط وواضح' },
  'karaoke-box': { en: 'Karaoke Sync', es: 'Karaoke', ar: 'كاريوكي متزامن' },
  'comic-pop': { en: 'Pop Promo', es: 'Promo Pop', ar: 'بوب إعلاني' },
  none: { en: 'Captions Off', es: 'Sin Subtítulos', ar: 'بدون ترجمة' },
};

export const LiveReelPreviewStrip: React.FC<LiveReelPreviewStripProps> = ({
  job,
  creatorStep,
  totalDurationSec,
  storyLength,
  compiledCoverUrl,
  selectedStoryImageUrl,
  step5Disabled = false,
  onExpandPreview,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isAr = lang === 'ar';
  const wc = useMemo(() => getWizardCopy(lang), [lang]);
  const [isSamplingVoice, setIsSamplingVoice] = useState(false);
  const [imgErrored, setImgErrored] = useState(false);

  useEffect(() => {
    return () => {
      stopSpeech();
    };
  }, []);

  const isLynxTitle = /lynx|leningrad|stray kitten/i.test(job.title || '');
  const isJanitorTitle = /janitor|glove|mitten|conserje|guante|قفاز|العامل الذي لم يتخل/i.test(job.title || '');

  const matchedStoryCover = useMemo(() => {
    const category = job.skitMode
      ? 'silent-skit'
      : job.storyFormat === 'true-animal-story'
      ? 'animal-hero'
      : undefined;
    return getVaultThumbnailForPreset(undefined, job.title, category, job.viralStyleId);
  }, [job.skitMode, job.storyFormat, job.title, job.viralStyleId]);

  const neutralFallbackCover = useMemo(() => {
    if (isLynxTitle) return DEFAULT_LYNX_COVER_IMG;
    if (isJanitorTitle) return JANITOR_LOCAL_FALLBACK_IMG;
    return getVaultFallbackCover(job.viralStyleId, job.skitMode ? 'silent-skit' : undefined);
  }, [isJanitorTitle, isLynxTitle, job.skitMode, job.viralStyleId]);

  const thumbnailSrc = useMemo(() => {
    const cleanCover = (compiledCoverUrl || '').trim();
    if (cleanCover && !cleanCover.toLowerCase().endsWith('.mp4')) {
      return cleanCover;
    }

    const firstRenderedImage = job.scenes.find(
      (s) =>
        s.mediaType !== 'video' &&
        typeof s.mediaUrl === 'string' &&
        s.mediaUrl.trim().length > 0 &&
        !s.mediaUrl.toLowerCase().endsWith('.mp4')
    )?.mediaUrl;
    const isCustomAsset = Boolean(
      firstRenderedImage &&
        (firstRenderedImage.startsWith('data:image/') ||
          firstRenderedImage.startsWith('/api/renders/'))
    );
    if (isCustomAsset && firstRenderedImage) {
      return firstRenderedImage;
    }

    // Explicit story title matches (Janitor, Stubbs, Wojtek, Lampo, Sakura, etc.) must
    // ALWAYS beat a stale selectedStoryImageUrl carried over from a previous story.
    const explicitSelected = (selectedStoryImageUrl || '').trim();
    const isExplicitStoryTitle =
      isJanitorTitle ||
      /stubbs|wojtek|stubby|cher ami|togo|balto|hachiko|laika|lampo|sakura|baby monitor|lighthouse|groceries|stranger paid|dragon|detective|child safety/i.test(
        job.title || ''
      );
    if (isExplicitStoryTitle && matchedStoryCover) {
      return matchedStoryCover;
    }

    if (explicitSelected && !explicitSelected.toLowerCase().endsWith('.mp4')) {
      return explicitSelected;
    }

    if (matchedStoryCover && (!isLynxTitle || !firstRenderedImage)) {
      return matchedStoryCover;
    }

    return isLynxTitle
      ? firstRenderedImage || DEFAULT_LYNX_COVER_IMG
      : matchedStoryCover || neutralFallbackCover;
  }, [compiledCoverUrl, isJanitorTitle, isLynxTitle, job.scenes, job.title, matchedStoryCover, neutralFallbackCover, selectedStoryImageUrl]);

  useEffect(() => {
    setImgErrored(false);
  }, [thumbnailSrc]);

  const effectiveThumbnailSrc =
    imgErrored || !thumbnailSrc ? neutralFallbackCover : thumbnailSrc;

  const styleLabel = useMemo(() => {
    const matched = VIRAL_ART_STYLES.find((s) => s.id === job.viralStyleId);
    if (matched) {
      if (isEs) return matched.labelEs || matched.label;
      if (isAr) return localizeStylePresetLabel(matched.label, 'ar');
      return matched.label;
    }
    if (job.visualStylePreset) {
      return localizeStylePresetLabel(job.visualStylePreset, lang);
    }
    return isAr ? 'بيكسار ثلاثي الأبعاد' : '3D Pixar';
  }, [isAr, isEs, job.viralStyleId, job.visualStylePreset, lang]);

  const isVoiceSilent = Boolean(job.skitMode || job.audio?.voiceoverEnabled === false);
  const rawVoiceName = (job.audio?.voiceName || 'Charon').trim();
  const activeVoiceMeta = VOICE_DISPLAY_MAP[rawVoiceName] || VOICE_DISPLAY_MAP.Charon;

  const voiceLabel = useMemo(() => {
    if (isVoiceSilent) {
      return wc.silentSfxLabel;
    }
    const mapped = VOICE_DISPLAY_MAP[rawVoiceName];
    if (mapped) return isAr ? mapped.ar : isEs ? mapped.es : mapped.en;
    return rawVoiceName || (isAr ? 'راوي دافئ' : isEs ? 'Narrador Cálido' : 'Warm Narrator');
  }, [isAr, isEs, isVoiceSilent, rawVoiceName, wc.silentSfxLabel]);

  const captionsOff = Boolean(
    job.skitMode ||
      job.captions?.enabled === false ||
      job.captions?.captionsEnabled === false ||
      job.captions?.style === 'none'
  );

  const activeCaptionStyle: CaptionStyle = captionsOff
    ? 'none'
    : ((job.captions?.style || 'purple-pill-karaoke') as CaptionStyle);

  const captionLabel = useMemo(() => {
    if (captionsOff) return wc.captionsOffLabel;
    const mapped = CAPTION_DISPLAY_MAP[activeCaptionStyle];
    if (mapped) return isAr ? mapped.ar : isEs ? mapped.es : mapped.en;
    return isAr ? 'ترجمة بارزة' : isEs ? 'Subtítulos Activos' : 'Bold Captions';
  }, [activeCaptionStyle, captionsOff, isAr, isEs, wc.captionsOffLabel]);

  const activeTarget = storyLength ? DURATION_SCENE_TARGETS[storyLength] : null;
  const sceneCount = activeTarget ? activeTarget.sceneCount : Math.max(1, job.scenes.length);
  const exactFromCount = sceneCount === 4 ? 15 : sceneCount === 6 ? 30 : sceneCount === 10 ? 60 : sceneCount * 6;
  const roundedSec = activeTarget
    ? activeTarget.durationSec
    : Math.max(5, Math.round(totalDurationSec > 0 ? totalDurationSec : exactFromCount));

  const localizedStoryTitle = useMemo(() => {
    const raw = (job.title || '').trim();
    if (!raw) {
      return isAr
        ? 'ريل قصتك العمودي 9:16'
        : isEs
        ? 'Tu Reel de Historia 9:16'
        : 'Your 9:16 Story Reel';
    }
    if (lang === 'en') {
      return raw;
    }

    const norm = raw.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

    const galleryMatch = VISUAL_GALLERY_CARDS.find((card) => {
      const cardNorm = card.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return cardNorm === norm || card.id === norm;
    });
    if (galleryMatch) {
      return localizeGalleryCard(galleryMatch, lang).title;
    }

    const allVaultPresets = [
      ...TRUE_ANIMAL_HERO_PRESETS,
      ...VIRAL_SKIT_TEMPLATES,
      ...APEX_CINEMA_PRESETS,
      STRAY_ANIMAL_HERO_PRESET,
    ];
    const vaultMatch = allVaultPresets.find((preset) => {
      const pNorm = preset.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return pNorm === norm || preset.id === norm;
    });
    if (vaultMatch) {
      return localizeVaultPreset(vaultMatch, lang).title;
    }

    if (/lynx|leningrad|stray kitten|frozen kitten/.test(norm)) {
      return localizeGalleryCard({ id: 'lynx-snow-rescue', title: raw, hook: '' }, lang).title;
    }
    if (/janitor|lost glove|never threw away/.test(norm)) {
      return localizeGalleryCard({ id: 'featured-janitor-glove', title: raw, hook: '' }, lang).title;
    }
    if (/lampo|train riding stray dog|express train/.test(norm)) {
      return localizeGalleryCard({ id: 'featured-lampo-dog', title: raw, hook: '' }, lang).title;
    }
    if (/child safety story/.test(norm)) {
      return localizeGalleryCard({ id: 'child-safety-story', title: raw, hook: '' }, lang).title;
    }
    if (/^true animal story$/.test(norm)) {
      const trueStoryMap: Partial<Record<Exclude<typeof lang, 'en'>, string>> = {
        es: 'Historia Real de Animales',
        ar: 'قصة حيوانات حقيقية',
        fr: 'Histoire Vraie d’Animaux',
        pt: 'História Real de Animais',
        de: 'Wahre Tiergeschichte',
        hi: 'सच्ची पशु कहानी',
        tr: 'Gerçek Hayvan Hikayesi',
        id: 'Kisah Nyata Hewan',
        ja: '実話アニマルストーリー',
      };
      return trueStoryMap[lang] || raw;
    }
    if (/mayor stubbs/.test(norm)) {
      return localizeGalleryCard({ id: 'mayor-stubbs-cat', title: raw, hook: '' }, lang).title;
    }
    if (/last sakura express/.test(norm)) {
      return localizeGalleryCard({ id: 'last-sakura-express', title: raw, hook: '' }, lang).title;
    }

    const partialVault = allVaultPresets.find((preset) => {
      const pNorm = preset.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      return pNorm.length >= 6 && norm.includes(pNorm);
    });
    if (partialVault) {
      return localizeVaultPreset(partialVault, lang).title;
    }

    return raw;
  }, [isAr, isEs, job.title, lang]);

  const handleToggleVoiceSample = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isVoiceSilent) return;
    unlockPreviewAudioContext();

    if (isSamplingVoice) {
      stopSpeech();
      setIsSamplingVoice(false);
      return;
    }

    stopSpeech();
    const firstWords =
      job.captions?.words?.slice(0, 14).map((w) => w.word).join(' ').trim() || '';
    const sampleLine =
      firstWords ||
      (isAr
        ? `مرحباً، أنا ${rawVoiceName}. هكذا سيبدو صوت قصتك: ${localizedStoryTitle}.`
        : isEs
        ? `Hola, soy ${rawVoiceName}. Así sonará tu historia: ${localizedStoryTitle}.`
        : `Hi, I am ${rawVoiceName}. Here is how your story ${localizedStoryTitle} will sound.`);

    setIsSamplingVoice(true);
    speakNarration(
      sampleLine,
      activeVoiceMeta.rate,
      () => setIsSamplingVoice(true),
      () => setIsSamplingVoice(false),
      () => setIsSamplingVoice(false),
      activeVoiceMeta.pitch
    );
  };

  // Steps 1–4: Expanded Vertical 9:16 Live Reel Preview shown by default (no collapsed bar)
  if (creatorStep >= 1 && creatorStep <= 4) {
    return (
      <section
        data-testid="wizard-live-reel-preview-strip"
        data-expanded="true"
        aria-label={isAr ? 'معاينة عمودية مباشرة للريل' : isEs ? 'Vista previa vertical en vivo del Reel' : 'Live Vertical Reel Preview'}
        className="w-full rounded-2xl border border-[#2A2E3F] bg-gradient-to-br from-[#141722] via-[#121520] to-[#0E1017] p-3 sm:p-4 shadow-[0_12px_32px_rgba(0,0,0,0.42)]"
      >
        <div className="flex flex-row items-stretch gap-3.5 sm:gap-4">
          {/* Crisp Vertical 9:16 Preview Card (114×202px mobile, 126×220px desktop) */}
          <button
            type="button"
            onClick={onExpandPreview}
            aria-disabled={step5Disabled ? 'true' : undefined}
            aria-label={
              isAr
                ? 'افتح المعاينة الكاملة في الخطوة 5'
                : isEs
                ? 'Abrir vista previa completa en el Paso 5'
                : 'Open full preview in Step 5'
            }
            data-testid="live-reel-vertical-card"
            className={`group relative w-[114px] min-w-[110px] max-w-[130px] h-[202px] sm:w-[124px] sm:h-[220px] shrink-0 overflow-hidden rounded-2xl border bg-gradient-to-br from-[#1E2233] via-[#141722] to-[#0D0E12] shadow-[0_10px_28px_rgba(0,0,0,0.55)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E06D53] ${
              step5Disabled ? 'border-slate-700/80 cursor-not-allowed' : 'border-white/15 cursor-pointer'
            }`}
          >
            <img
              key={effectiveThumbnailSrc}
              src={effectiveThumbnailSrc}
              alt={localizedStoryTitle}
              referrerPolicy="no-referrer"
              onError={() => {
                if (!imgErrored) setImgErrored(true);
              }}
              className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-105"
            />

            {/* Subtle top & bottom gradient scrims for legibility */}
            <div className="pointer-events-none absolute inset-x-0 top-0 h-12 bg-gradient-to-b from-black/70 to-transparent" />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/90 via-black/45 to-transparent" />

            {/* Top 9:16 Badge */}
            <div className="absolute top-2 inset-x-2 flex items-center justify-between gap-1">
              <span
                data-testid="live-reel-aspect-badge"
                className="inline-flex items-center gap-1 rounded-md bg-[#0D0E12]/80 border border-white/15 px-1.5 py-0.5 text-[9px] font-black tracking-tight text-[#F28B74] backdrop-blur-sm"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                9:16
              </span>
              <span className="rounded-md bg-[#0D0E12]/75 px-1.5 py-0.5 text-[9px] font-bold text-slate-200 tabular-nums backdrop-blur-sm">
                {roundedSec}s
              </span>
            </div>

            {/* Live Rendered Caption Overlay on top of the preview image */}
            <div
              data-testid="live-reel-caption-preview"
              className="absolute inset-x-1.5 bottom-4 flex flex-col items-center justify-center text-center pointer-events-none"
            >
              <div className="max-w-full rounded-lg bg-black/45 px-1.5 py-1 backdrop-blur-[2px]">
                <CaptionStylePreviewBadge
                  style={activeCaptionStyle}
                  highlightColor={job.captions?.highlightColor}
                  isEs={isEs}
                  compact
                />
              </div>
            </div>
          </button>

          {/* Right Column: Title, Live Spec Pills & 1-Tap Listen Button */}
          <div className="min-w-0 flex-1 flex flex-col justify-between gap-2.5 py-0.5">
            <div className="space-y-1">
              <div className="flex items-center justify-between gap-2 min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#F28B74] truncate min-w-0">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                  <span className="truncate">{wc.livePreview}</span>
                </span>
                <button
                  type="button"
                  data-testid="live-reel-step5-shortcut-desktop"
                  aria-disabled={step5Disabled ? 'true' : undefined}
                  onClick={onExpandPreview}
                  aria-label={wc.step5Player}
                  className={`hidden sm:inline-flex shrink-0 items-center gap-0.5 text-[11px] font-bold transition-colors ${
                    step5Disabled
                      ? 'text-slate-500 cursor-not-allowed'
                      : 'text-slate-300 hover:text-[#F28B74] cursor-pointer'
                  }`}
                >
                  <span>{wc.step5Player}</span>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#F5F5F7] leading-snug line-clamp-2">
                {localizedStoryTitle}
              </h3>
            </div>

            {/* Live Spec Pills (Duration, Art Style, Voice, Captions) */}
            <div
              data-testid="live-reel-specs-row"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold tabular-nums ${
                  creatorStep === 1
                    ? 'border-[#E06D53]/70 bg-[#E06D53]/18 text-[#F5F5F7]'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                <Film className="h-3 w-3 text-[#E06D53] shrink-0" />
                <span>{roundedSec}s · {sceneCount} {wc.scenesLong}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold ${
                  creatorStep === 3
                    ? 'border-purple-400/75 bg-purple-500/20 text-purple-100'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                <Sparkles className="h-3 w-3 text-purple-400 shrink-0" />
                <span className="truncate max-w-[120px]">{styleLabel}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold ${
                  creatorStep === 2
                    ? 'border-sky-400/70 bg-sky-500/18 text-sky-100'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                <Mic className="h-3 w-3 text-sky-400 shrink-0" />
                <span className="truncate max-w-[110px]">{voiceLabel}</span>
              </span>

              <span
                className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] sm:text-[11px] font-bold ${
                  creatorStep === 4
                    ? 'border-amber-400/75 bg-amber-500/20 text-amber-100'
                    : 'border-slate-700/80 bg-slate-900/90 text-slate-200'
                }`}
              >
                <Type className="h-3 w-3 text-amber-400 shrink-0" />
                <span className="truncate max-w-[110px]">{captionLabel}</span>
              </span>
            </div>

            {/* Primary Action Row: Listen Voice Sample + Optional Open Step 5 */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="live-reel-voice-sample-btn"
                disabled={isVoiceSilent}
                onClick={handleToggleVoiceSample}
                aria-label={
                  isSamplingVoice
                    ? isAr
                      ? 'إيقاف عينة الصوت'
                      : isEs
                      ? 'Detener muestra de voz'
                      : 'Stop voice sample'
                    : isAr
                    ? 'الاستماع لعينة الصوت'
                    : isEs
                    ? 'Escuchar muestra de voz'
                    : 'Listen to voice sample'
                }
                className={`min-h-[36px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
                  isVoiceSilent
                    ? 'border-slate-800 bg-slate-900/60 text-slate-500 cursor-not-allowed'
                    : isSamplingVoice
                    ? 'border-amber-400 bg-amber-500 text-slate-950 cursor-pointer shadow-sm'
                    : 'border-amber-500/45 bg-amber-500/15 text-amber-200 hover:border-amber-400 hover:bg-amber-500/25 cursor-pointer'
                }`}
              >
                {isSamplingVoice ? (
                  <>
                    <Square className="h-3.5 w-3.5 fill-current shrink-0" />
                    <span>{wc.stop}</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="h-3.5 w-3.5 shrink-0" />
                    <span>{wc.listenVoice}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                data-testid="live-reel-step5-shortcut-mobile"
                aria-disabled={step5Disabled ? 'true' : undefined}
                onClick={onExpandPreview}
                aria-label={wc.step5Player}
                className={`sm:hidden min-h-[36px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-0.5 active:scale-95 ${
                  step5Disabled
                    ? 'border-slate-700/70 bg-slate-900/70 text-slate-500 cursor-not-allowed'
                    : 'border-[#E06D53]/40 bg-[#E06D53]/12 text-[#F28B74] cursor-pointer'
                }`}
              >
                <span>{wc.step5Short}</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Step 5: Compact horizontal bar (since full 9:16 video player renders directly below)
  return (
    <div
      data-testid="wizard-live-reel-preview-strip"
      className="w-full flex items-center gap-2.5 rounded-2xl border border-[#2A2E3F] bg-[#141722]/95 px-2.5 py-2 shadow-[0_8px_24px_rgba(0,0,0,0.35)]"
    >
      <button
        type="button"
        onClick={onExpandPreview}
        aria-label={isAr ? 'التركيز على مشغل الريل' : isEs ? 'Enfocar reproductor del Reel' : 'Focus Reel player'}
        className="group min-w-0 flex-1 flex items-center gap-3 text-left cursor-pointer"
      >
        <div className="relative h-12 w-8 shrink-0 overflow-hidden rounded-lg border border-white/15 bg-gradient-to-br from-[#1E2233] via-[#141722] to-[#0D0E12]">
          <img
            key={effectiveThumbnailSrc}
            src={effectiveThumbnailSrc}
            alt={localizedStoryTitle}
            referrerPolicy="no-referrer"
            onError={() => {
              if (!imgErrored) setImgErrored(true);
            }}
            className="h-full w-full object-cover object-center"
          />
          <span
            data-testid="live-reel-aspect-badge"
            className="absolute bottom-0.5 inset-x-0.5 rounded bg-[#0D0E12]/85 py-[1px] text-center text-[7px] font-black text-[#F28B74]"
          >
            9:16
          </span>
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#F28B74]">
              {wc.livePreview}
            </span>
            <span
              data-testid="live-reel-caption-preview"
              className="inline-flex items-center rounded bg-[#0D0E12]/90 border border-white/10 px-1.5 py-0.5"
            >
              <CaptionStylePreviewBadge
                style={activeCaptionStyle}
                highlightColor={job.captions?.highlightColor}
                isEs={isEs}
                compact
              />
            </span>
          </div>
          <div data-testid="live-reel-specs-row" className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-300 font-semibold">
            <span>{roundedSec}s · {sceneCount} {wc.scenesLong}</span>
            <span>·</span>
            <span>{styleLabel}</span>
            <span>·</span>
            <span>{voiceLabel}</span>
            <span>·</span>
            <span>{captionLabel}</span>
          </div>
        </div>
      </button>

      <button
        type="button"
        data-testid="live-reel-voice-sample-btn"
        disabled={isVoiceSilent}
        onClick={handleToggleVoiceSample}
        aria-label={
          isSamplingVoice
            ? isAr
              ? 'إيقاف عينة الصوت'
              : isEs
              ? 'Detener muestra de voz'
              : 'Stop voice sample'
            : isAr
            ? 'الاستماع لعينة الصوت'
            : isEs
            ? 'Escuchar muestra de voz'
            : 'Listen to voice sample'
        }
        className={`shrink-0 min-h-[34px] px-2.5 py-1.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all active:scale-95 ${
          isVoiceSilent
            ? 'border-slate-800 bg-slate-900/60 text-slate-500 cursor-not-allowed'
            : isSamplingVoice
            ? 'border-amber-400 bg-amber-500 text-slate-950 cursor-pointer'
            : 'border-amber-500/40 bg-amber-500/10 text-amber-200 hover:border-amber-400 cursor-pointer'
        }`}
      >
        {isSamplingVoice ? (
          <>
            <Square className="h-3 w-3 fill-current shrink-0" />
            <span className="hidden sm:inline">{wc.stop}</span>
          </>
        ) : (
          <>
            <Volume2 className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">{wc.listen}</span>
          </>
        )}
      </button>
    </div>
  );
};
