import React, { useMemo, useState } from 'react';
import { Check, Clapperboard, Loader2, Lock, Sparkles, Volume2, VolumeX, Zap } from 'lucide-react';
import {
  APEX_CINEMA_PRESETS,
  APEX_CINEMA_STYLE_SUFFIX,
  TRUE_ANIMAL_HERO_PRESETS,
  VIRAL_SKIT_CREDITS_PER_SCENE,
  VIRAL_SKIT_TEMPLATES,
  type ViralSkitTemplate,
} from '../../lib/viralSkitPresets';
import { getOptionalAuthHeaders, recordAiUsageEvent } from '../data/aiUsageTracker';
import { useAppLanguage } from '../data/i18n';
import { getVaultThumbnailForPreset } from '../data/vaultThumbnails';
import { localizeVaultPreset } from '../data/storyCardLocalizations';

export interface VaultIdeaItem {
  id: string;
  title: string;
  eraTag?: string;
  characterAnchor: string;
  hookLine: string;
  sfxPromptSummary: string;
  narrationPrompt?: string;
  scene1Prompt: string;
  scene1Sfx: string;
  scene2Prompt: string;
  scene2Sfx: string;
}

type VaultGeneratorMode = 'animal-hero' | 'silent-skit' | 'apex-cinema';

interface ViralStoryVaultProps {
  activeJobTitle?: string;
  skitMode: boolean;
  storyFormat?: 'default' | 'true-animal-story';
  onSelectPreset: (template: ViralSkitTemplate, isFreshIdea?: boolean) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

function injectCharacterAnchor(anchor: string, scenePrompt: string): string {
  const cleanAnchor = anchor.trim();
  const cleanScene = scenePrompt.trim();
  if (!cleanAnchor) return cleanScene;
  if (cleanScene.toLowerCase().includes(cleanAnchor.toLowerCase().slice(0, 24))) {
    return cleanScene;
  }
  return `CHARACTER: ${cleanAnchor}. SCENE: ${cleanScene}`;
}

function convertIdeaToTemplate(
  idea: VaultIdeaItem,
  mode: VaultGeneratorMode
): ViralSkitTemplate {
  const scene1Notes = injectCharacterAnchor(idea.characterAnchor, idea.scene1Prompt);
  const scene2Notes = injectCharacterAnchor(idea.characterAnchor, idea.scene2Prompt);

  if (mode === 'animal-hero') {
    const narrationSeed = [
      idea.hookLine,
      idea.narrationPrompt || '',
      `CHARACTER: ${idea.characterAnchor}.`,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    return {
      id: idea.id,
      title: idea.title,
      shortLabel: idea.title.slice(0, 18),
      category: 'animal-hero',
      eraTag: idea.eraTag || 'True Animal Hero',
      artStyleId: '3d-pixar',
      characterAnchor: idea.characterAnchor,
      hookLine: idea.hookLine,
      voiceoverEnabled: true,
      captionsEnabled: true,
      isTrueAiVideo: false,
      creditsPerScene: 0,
      musicVolume: 0.14,
      sfxPromptSummary: idea.sfxPromptSummary,
      narrationScript: narrationSeed,
      scenes: [
        {
          id: `${idea.id}-1`,
          durationSec: 5.5,
          transition: 'cut',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'slow-zoom-in',
          overlay: 'none',
          promptNotes: `${scene1Notes} Vibrant glossy 3D Pixar animated feature film style, warm volumetric lighting, vertical 9:16, no text, no watermarks.`,
          sfxPrompt: idea.scene1Sfx,
        },
        {
          id: `${idea.id}-2`,
          durationSec: 5.5,
          transition: 'crossfade',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'pan-right',
          overlay: 'none',
          promptNotes: `${scene2Notes} Vibrant glossy 3D Pixar animated feature film style, warm volumetric lighting, vertical 9:16, no text, no watermarks.`,
          sfxPrompt: idea.scene2Sfx,
        },
      ],
    };
  }

  if (mode === 'apex-cinema') {
    const narrationSeed = [idea.hookLine, idea.narrationPrompt || '']
      .filter(Boolean)
      .join(' ')
      .trim();

    return {
      id: idea.id,
      title: idea.title,
      shortLabel: idea.title.slice(0, 18),
      category: 'apex-cinema',
      eraTag: idea.eraTag || 'Impossible Survival · IMAX 35mm',
      artStyleId: 'realism',
      characterAnchor: idea.characterAnchor,
      hookLine: idea.hookLine,
      voiceoverEnabled: true,
      captionsEnabled: true,
      isTrueAiVideo: false,
      creditsPerScene: 0,
      musicVolume: 0.22,
      sfxPromptSummary: idea.sfxPromptSummary,
      narrationScript: narrationSeed,
      scenes: [
        {
          id: `${idea.id}-1`,
          durationSec: 5.5,
          transition: 'cut',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'handheld',
          overlay: 'dust',
          promptNotes: `[COLD OPEN] ${scene1Notes} ${APEX_CINEMA_STYLE_SUFFIX}`,
          sfxPrompt: idea.scene1Sfx,
        },
        {
          id: `${idea.id}-2`,
          durationSec: 5.5,
          transition: 'whip-pan',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'slow-zoom-in',
          overlay: 'dust',
          promptNotes: `[CLIMAX TITLE CARD] ${scene2Notes} ${APEX_CINEMA_STYLE_SUFFIX}`,
          sfxPrompt: idea.scene2Sfx,
        },
      ],
    };
  }

  return {
    id: idea.id,
    title: idea.title,
    shortLabel: idea.title.slice(0, 18),
    category: 'silent-skit',
    eraTag: idea.eraTag || 'Silent Slapstick · 2 Scenes',
    artStyleId: 'viral-pets',
    characterAnchor: idea.characterAnchor,
    hookLine: idea.hookLine,
    voiceoverEnabled: false,
    captionsEnabled: false,
    isTrueAiVideo: true,
    creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
    musicVolume: 0.14,
    sfxPromptSummary: idea.sfxPromptSummary,
    scenes: [
      {
        id: `${idea.id}-1`,
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes: `${scene1Notes} Photorealistic viral pet comedy, vertical 9:16, no text, no captions.`,
        sfxPrompt: idea.scene1Sfx,
      },
      {
        id: `${idea.id}-2`,
        durationSec: 5.0,
        transition: 'cut',
        mediaType: 'video',
        isTrueAiVideo: true,
        cameraMotion: 'handheld',
        overlay: 'none',
        promptNotes: `${scene2Notes} Photorealistic viral pet comedy slapstick payoff, vertical 9:16, no text, no captions.`,
        sfxPrompt: idea.scene2Sfx,
      },
    ],
  };
}

export const ViralStoryVault: React.FC<ViralStoryVaultProps> = ({
  activeJobTitle,
  skitMode,
  storyFormat,
  onSelectPreset,
  onShowToast,
}) => {
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isAr = lang === 'ar';
  const isApexActiveTitle = APEX_CINEMA_PRESETS.some((p) => p.title === activeJobTitle);
  const [activeTab, setActiveTab] = useState<'heroes' | 'skits' | 'apex'>(
    skitMode ? 'skits' : isApexActiveTitle ? 'apex' : 'heroes'
  );
  const [generatorMode, setGeneratorMode] = useState<VaultGeneratorMode>(
    skitMode ? 'silent-skit' : isApexActiveTitle ? 'apex-cinema' : 'animal-hero'
  );
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedIdeas, setGeneratedIdeas] = useState<
    Array<{ item: VaultIdeaItem; mode: VaultGeneratorMode }>
  >([]);
  const [genError, setGenError] = useState<string | null>(null);

  const allExistingTitles = useMemo(() => {
    const set = new Set<string>();
    TRUE_ANIMAL_HERO_PRESETS.forEach((p) => set.add(p.title));
    VIRAL_SKIT_TEMPLATES.forEach((p) => set.add(p.title));
    APEX_CINEMA_PRESETS.forEach((p) => set.add(p.title));
    generatedIdeas.forEach((g) => set.add(g.item.title));
    return Array.from(set);
  }, [generatedIdeas]);

  const handleTabSwitch = (tab: 'heroes' | 'skits' | 'apex') => {
    setActiveTab(tab);
    setGeneratorMode(
      tab === 'heroes' ? 'animal-hero' : tab === 'apex' ? 'apex-cinema' : 'silent-skit'
    );
  };

  const handleGenerateIdeas = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    setGenError(null);
    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/vault-ideas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...headers,
        },
        body: JSON.stringify({
          mode: generatorMode,
          excludeTitles: allExistingTitles,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success || !Array.isArray(data.ideas)) {
        throw new Error(data?.error || 'Could not generate fresh ideas right now.');
      }
      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage);
      }
      setGeneratedIdeas(
        data.ideas.slice(0, 3).map((item: VaultIdeaItem) => ({
          item,
          mode: generatorMode,
        }))
      );
      onShowToast?.(
        generatorMode === 'animal-hero'
          ? 'Generated 3 fresh True Animal Hero ideas!'
          : generatorMode === 'apex-cinema'
          ? 'Generated 3 fresh Apex Cinema Survival Trailer ideas!'
          : 'Generated 3 fresh Silent Pet Skit ideas!',
        'success'
      );
    } catch (err: any) {
      const message = err?.message || 'Idea generator hit a hiccup. Try again!';
      setGenError(message);
      onShowToast?.(message, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div
      data-testid="viral-story-vault"
      className="space-y-3 rounded-2xl bg-slate-950/75 border border-purple-500/25 p-3"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-400" />
          {isAr ? 'خزنة القصص الفيروسية' : isEs ? 'Bóveda de Historias Virales' : 'Viral Story Vault'}
        </span>
        <span className="text-[10px] font-mono text-slate-400">
          {TRUE_ANIMAL_HERO_PRESETS.length} {isAr ? 'أبطال' : isEs ? 'Héroes' : 'Heroes'} · {VIRAL_SKIT_TEMPLATES.length}{' '}
          {isAr ? 'مشاهد' : isEs ? 'Skits' : 'Skits'} · {APEX_CINEMA_PRESETS.length} Apex
        </span>
      </div>

      {/* Browsable 3-Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800">
        <button
          type="button"
          data-testid="vault-tab-heroes"
          onClick={() => handleTabSwitch('heroes')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1 ${
            activeTab === 'heroes'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <span>🐾</span>
          <span className="truncate">{isAr ? 'أبطال الحيوانات' : isEs ? 'Héroes Animales' : 'Animal Heroes'}</span>
        </button>
        <button
          type="button"
          data-testid="vault-tab-skits"
          onClick={() => handleTabSwitch('skits')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1 ${
            activeTab === 'skits'
              ? 'bg-purple-600 text-white shadow-md shadow-purple-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Zap className="w-3 h-3 shrink-0" />
          <span className="truncate">{isAr ? 'مقالب الحيوانات' : isEs ? 'Skits de Mascotas' : 'Pet Skits'}</span>
        </button>
        <button
          type="button"
          data-testid="vault-tab-apex"
          onClick={() => handleTabSwitch('apex')}
          className={`min-h-[40px] px-2 py-2 rounded-lg text-[10px] sm:text-[11px] font-bold transition-all active:scale-95 cursor-pointer flex items-center justify-center gap-1 ${
            activeTab === 'apex'
              ? 'bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950 shadow-md shadow-amber-500/25'
              : 'text-amber-300/80 hover:text-amber-200'
          }`}
        >
          <Clapperboard className="w-3 h-3 shrink-0" />
          <span className="truncate">{isAr ? 'سينما أبيكس' : isEs ? 'Cine Apex' : 'Apex Cinema'}</span>
        </button>
      </div>

      {/* Tab A: 8 True Animal Heroes (3D Pixar) */}
      {activeTab === 'heroes' && (
        <div
          data-testid="vault-heroes-list"
          className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
        >
          {TRUE_ANIMAL_HERO_PRESETS.map((hero) => {
            const isActive =
              !skitMode &&
              storyFormat === 'true-animal-story' &&
              activeJobTitle === hero.title;
            const thumbUrl = getVaultThumbnailForPreset(
              hero.id,
              hero.title,
              'animal-hero',
              hero.artStyleId
            );
            const locHero = localizeVaultPreset(hero, lang);
            return (
              <button
                key={hero.id}
                type="button"
                data-testid={`vault-preset-${hero.id}`}
                onClick={() => onSelectPreset(hero, false)}
                className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                  isActive
                    ? 'bg-gradient-to-b from-purple-950/80 to-slate-900 border-[#E06D53] ring-2 ring-[#E06D53]/60 text-white shadow-[0_0_24px_rgba(224,109,83,0.32),0_0_16px_rgba(168,85,247,0.28)]'
                    : 'bg-slate-900/95 border-slate-800 hover:border-purple-400/70 text-slate-200'
                }`}
              >
                {/* Pre-generated 16:9 3D Pixar Cover Thumbnail ($0 runtime API cost) */}
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={thumbUrl}
                    alt={locHero.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    data-testid={`vault-thumb-${hero.id}`}
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                  {hero.eraTag && (
                    <span className="absolute left-2 bottom-1.5 rounded-md bg-slate-950/80 border border-white/10 px-1.5 py-0.5 text-[9px] font-mono font-bold text-purple-200 backdrop-blur-sm">
                      {hero.eraTag}
                    </span>
                  )}
                  {isActive && (
                    <span className="absolute right-2 top-2 w-5 h-5 rounded-full bg-gradient-to-r from-[#E06D53] to-purple-500 text-white flex items-center justify-center shadow-md">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>

                <div className="p-3 space-y-1 flex-1 flex flex-col justify-between">
                  <div className="space-y-1">
                    <span className="block text-xs font-extrabold text-white leading-tight">
                      {locHero.title}
                    </span>
                    <p className="text-[11px] text-slate-300/95 line-clamp-2 leading-snug">
                      {locHero.hookLine}
                    </p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab B: 6 Silent Pet Skits (True AI) */}
      {activeTab === 'skits' && (
        <div
          data-testid="vault-skits-list"
          className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
        >
          {VIRAL_SKIT_TEMPLATES.map((skit) => {
            const isActive = skitMode && activeJobTitle === skit.title;
            const totalSec = Math.round(
              skit.scenes.reduce((sum, s) => sum + s.durationSec, 0)
            );
            const thumbUrl = getVaultThumbnailForPreset(
              skit.id,
              skit.title,
              'silent-skit',
              skit.artStyleId
            );
            const locSkit = localizeVaultPreset(skit, lang);
            return (
              <button
                key={skit.id}
                type="button"
                data-testid={`vault-preset-${skit.id}`}
                onClick={() => onSelectPreset(skit, false)}
                className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                  isActive
                    ? 'bg-gradient-to-b from-purple-950/80 to-slate-900 border-[#E06D53] ring-2 ring-[#E06D53]/60 text-white shadow-[0_0_24px_rgba(224,109,83,0.32),0_0_16px_rgba(168,85,247,0.28)]'
                    : 'bg-slate-900/95 border-purple-500/25 hover:border-purple-400/75 text-slate-200'
                }`}
              >
                {/* Pre-generated 16:9 Pet Skit Cover Thumbnail */}
                <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                  <img
                    src={thumbUrl}
                    alt={locSkit.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    data-testid={`vault-thumb-${skit.id}`}
                    className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                  />
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                  {isActive ? (
                    <span className="absolute right-2 top-2 w-5 h-5 rounded-full bg-gradient-to-r from-[#E06D53] to-purple-500 text-white flex items-center justify-center shadow-md">
                      <Check className="w-3 h-3" />
                    </span>
                  ) : (
                    <span className="absolute right-2 top-2 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-950/80 text-purple-200 border border-purple-400/40 backdrop-blur-sm">
                      ⚡ AI
                    </span>
                  )}
                </div>

                <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                  <div className="space-y-1">
                    <span className="block text-xs font-extrabold text-white leading-tight">
                      {locSkit.title}
                    </span>
                    <p className="text-[11px] text-slate-300/90 line-clamp-2 leading-snug">
                      {locSkit.hookLine}
                    </p>
                  </div>

                  <div className="pt-1.5 border-t border-slate-800/80">
                    <div className="flex items-center justify-between text-[10px] font-mono text-purple-200/90">
                      <span className="inline-flex items-center gap-1">
                        <VolumeX className="w-2.5 h-2.5" />
                        {skit.scenes.length} {isAr ? 'مشاهد' : isEs ? 'escenas' : 'scenes'} · {totalSec}s
                      </span>
                      <span className="text-amber-300">
                        {skit.creditsPerScene} {isAr ? 'ر/مشهد' : isEs ? 'cr/esc' : 'cr/sc'}
                      </span>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Tab C: Apex Cinema Labs — Impossible Survival Trailers (4 Presets) */}
      {activeTab === 'apex' && (
        <div className="space-y-2" data-testid="vault-apex-section">
          <div className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500/15 via-rose-500/10 to-slate-900 border border-amber-500/30 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-black text-amber-200 tracking-tight truncate">
                {isAr
                  ? 'مختبر سينما أبيكس — إعلان نجاة مستحيل'
                  : isEs
                  ? 'Apex Cinema Labs — Tráiler de Supervivencia Imposible'
                  : 'Apex Cinema Labs — Impossible Survival Trailer'}
              </div>
              <p className="text-[10px] text-slate-300 truncate">
                {isAr
                  ? 'IMAX 35mm · 6–8 مشاهد · راوٍ عميق · مؤثرات توتر · ترجمة بارزة'
                  : isEs
                  ? 'IMAX 35mm anamórfico · 6–8 escenas · Narrador profundo · SFX de tensión · Subtítulos llamativos'
                  : 'IMAX 35mm anamorphic · 6–8 scenes · Deep narrator · Tension risers + bass drop · Bold captions'}
              </p>
            </div>
            <span className="shrink-0 text-[9px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
              {isAr ? 'بدون إنفاق تلقائي' : isEs ? 'Sin gasto automático' : 'No auto-spend'}
            </span>
          </div>

          <div
            data-testid="vault-apex-list"
            className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
          >
            {APEX_CINEMA_PRESETS.map((apex) => {
              const isActive = !skitMode && activeJobTitle === apex.title;
              const thumbUrl = getVaultThumbnailForPreset(
                apex.id,
                apex.title,
                'apex-cinema',
                apex.artStyleId
              );
              const locApex = localizeVaultPreset(apex, lang);
              return (
                <button
                  key={apex.id}
                  type="button"
                  data-testid={`vault-preset-${apex.id}`}
                  onClick={() => onSelectPreset(apex, false)}
                  className={`group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col ${
                    isActive
                      ? 'bg-gradient-to-b from-amber-950/65 to-slate-900 border-[#E06D53] ring-2 ring-[#E06D53]/60 text-white shadow-[0_0_24px_rgba(224,109,83,0.34),0_0_16px_rgba(245,158,11,0.28)]'
                      : 'bg-slate-900/95 border-amber-500/25 hover:border-amber-400/75 text-slate-200'
                  }`}
                >
                  {/* Pre-generated 16:9 Apex Cinema Cover Thumbnail */}
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                    <img
                      src={thumbUrl}
                      alt={locApex.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      data-testid={`vault-thumb-${apex.id}`}
                      className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-slate-950/90 via-slate-950/35 to-transparent" />
                    {apex.eraTag && (
                      <span className="absolute left-2 bottom-1.5 rounded-md bg-slate-950/80 border border-amber-400/25 px-1.5 py-0.5 text-[9px] font-mono font-bold text-amber-200 backdrop-blur-sm">
                        {apex.eraTag}
                      </span>
                    )}
                    {isActive ? (
                      <span className="absolute right-2 top-2 w-5 h-5 rounded-full bg-gradient-to-r from-[#E06D53] to-amber-400 text-slate-950 flex items-center justify-center shadow-md">
                        <Check className="w-3 h-3" />
                      </span>
                    ) : (
                      <span className="absolute right-2 top-2 text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-950/80 text-amber-300 border border-amber-500/40 backdrop-blur-sm">
                        IMAX 9:16
                      </span>
                    )}
                  </div>

                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <div className="space-y-1">
                      <span className="block text-xs font-extrabold text-white leading-tight">
                        {locApex.title}
                      </span>
                      <p className="text-[11px] text-slate-300/95 line-clamp-2 leading-snug">
                        {locApex.hookLine}
                      </p>
                    </div>

                    <div className="space-y-1 pt-1.5 border-t border-slate-800/80">
                      <div className="text-[10px] text-rose-300/90 truncate">
                        SFX: {apex.sfxPromptSummary}
                      </div>
                      <div className="flex items-center justify-between text-[10px] font-mono text-amber-200/90">
                        <span className="inline-flex items-center gap-1">
                          <Volume2 className="w-2.5 h-2.5" />
                          {apex.scenes.length} {isAr ? 'مشاهد' : isEs ? 'escenas' : 'scenes'} ·{' '}
                          {isAr ? 'صوت فنرير' : isEs ? 'Voz Fenrir' : 'Fenrir VO'}
                        </span>
                        <span className="text-amber-300">{isAr ? 'ترجمة' : isEs ? 'Subtítulos' : 'Bold Cap'}</span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* ✨ Generate 3 Fresh Ideas Section */}
      <div className="pt-2.5 border-t border-slate-800/90 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-0.5 rounded-lg border border-slate-800">
            <button
              type="button"
              data-testid="vault-mode-hero"
              onClick={() => setGeneratorMode('animal-hero')}
              className={`px-2 py-1.5 rounded-md text-[10px] font-bold transition-all active:scale-95 cursor-pointer ${
                generatorMode === 'animal-hero'
                  ? 'bg-purple-500/30 text-purple-100 border border-purple-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {isAr ? 'قصة حيوان حقيقية' : isEs ? 'Historia Animal Real' : 'True Animal Story'}
            </button>
            <button
              type="button"
              data-testid="vault-mode-skit"
              onClick={() => setGeneratorMode('silent-skit')}
              className={`px-2 py-1.5 rounded-md text-[10px] font-bold transition-all active:scale-95 cursor-pointer ${
                generatorMode === 'silent-skit'
                  ? 'bg-purple-500/30 text-purple-100 border border-purple-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {isAr ? 'مقلب صامت' : isEs ? 'Skit de Mascotas' : 'Silent Pet Skit'}
            </button>
            <button
              type="button"
              data-testid="vault-mode-apex"
              onClick={() => setGeneratorMode('apex-cinema')}
              className={`px-2 py-1.5 rounded-md text-[10px] font-bold transition-all active:scale-95 cursor-pointer ${
                generatorMode === 'apex-cinema'
                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50'
                  : 'text-slate-400 hover:text-white border border-transparent'
              }`}
            >
              {isAr ? 'إعلان أبيكس' : isEs ? 'Tráiler Apex' : 'Apex Trailer'}
            </button>
          </div>

          <button
            type="button"
            data-testid="vault-generate-ideas-btn"
            disabled={isGenerating}
            onClick={handleGenerateIdeas}
            className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 disabled:opacity-60 text-white text-xs font-bold shadow-md shadow-purple-600/25 flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isAr ? 'جارٍ الإنشاء...' : isEs ? 'Generando...' : 'Generating...'}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>{isAr ? '✨ ابتكار 3 أفكار جديدة' : isEs ? '✨ Generar 3 ideas nuevas' : '✨ Generate 3 Fresh Ideas'}</span>
              </>
            )}
          </button>
        </div>

        {genError && (
          <p className="text-[11px] text-rose-300 bg-rose-500/10 border border-rose-500/30 rounded-lg px-2.5 py-1.5">
            {genError}
          </p>
        )}

        {generatedIdeas.length > 0 && (
          <div
            data-testid="vault-generated-ideas-carousel"
            className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-1.5 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
          >
            {generatedIdeas.map(({ item, mode }, idx) => {
              const badge =
                mode === 'animal-hero'
                  ? isAr
                    ? 'بطل 3D'
                    : isEs
                    ? 'Héroe 3D'
                    : '3D Hero'
                  : mode === 'apex-cinema'
                  ? isAr
                    ? 'إعلان IMAX'
                    : isEs
                    ? 'Tráiler IMAX'
                    : 'IMAX Trailer'
                  : isAr
                  ? 'ذكاء مشهدين'
                  : isEs
                  ? 'IA 2 Escenas'
                  : '2-Scene AI';
              const thumbUrl = getVaultThumbnailForPreset(item.id, item.title, mode);
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`vault-generated-idea-${idx}`}
                  onClick={() => onSelectPreset(convertIdeaToTemplate(item, mode), true)}
                  className="group w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start overflow-hidden rounded-xl bg-slate-900/95 border border-fuchsia-500/40 hover:border-[#E06D53] text-left transition-all active:scale-[0.98] cursor-pointer flex flex-col"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                    <img
                      src={thumbUrl}
                      alt={item.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-center transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                    <span className="absolute right-1.5 top-1.5 text-[9px] font-mono px-1.5 py-0.5 rounded bg-slate-950/85 text-fuchsia-200 border border-fuchsia-400/35">
                      {badge}
                    </span>
                  </div>
                  <div className="p-2.5 space-y-1">
                    <span className="block text-[11px] font-extrabold text-white truncate">
                      {item.title}
                    </span>
                    <p className="text-[10px] text-slate-300 line-clamp-2 leading-snug">
                      {item.hookLine}
                    </p>
                    <span className="block text-[9px] font-bold text-purple-300">
                      {isAr ? 'اضغط للتحميل في الخطوة 1 ←' : isEs ? 'Toca para cargar en el Paso 1 →' : 'Tap to load into Step 1 →'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
