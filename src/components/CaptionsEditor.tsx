import React from 'react';
import {
  CaptionStyle,
  CaptionWord,
  RenderCaptions,
  RenderJob,
} from '../types/renderManifest';
import { Eye, EyeOff, Palette, Plus, Sparkles, Trash2, Type } from 'lucide-react';
import { useAppLanguage } from '../data/i18n';
import { getWizardCopy } from '../data/wizardCopy';

interface CaptionsEditorProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  currentPlaybackSec?: number;
  onSeekToSec?: (sec: number) => void;
}

const CAPTION_STYLES: {
  value: CaptionStyle;
  label: string;
  labelEs: string;
  labelAr: string;
  desc: string;
  descEs: string;
  descAr: string;
}[] = [
  {
    value: 'purple-pill-karaoke',
    label: 'Purple Pill Karaoke',
    labelEs: 'Píldora Morada Karaoke',
    labelAr: 'كاريوكي بالشريط البنفسجي',
    desc: 'Large bold uppercase white + bright purple pill on active word (no black box)',
    descEs: 'Mayúsculas blancas en negrita + píldora morada (sin recuadro negro)',
    descAr: 'خط أبيض عريض مع شريط بنفسجي للكلمة النشطة بدون خلفية سوداء',
  },
  {
    value: 'hormozi-bold',
    label: 'Bold Stroke',
    labelEs: 'Contorno Grueso',
    labelAr: 'حدود عريضة',
    desc: 'Heavy black stroke outline + bold uppercase pop',
    descEs: 'Contorno negro grueso + mayúsculas llamativas',
    descAr: 'إطار أسود سميك مع إبراز جريء للكلمة المنطوقة',
  },
  {
    value: 'bold-pop',
    label: 'Red Highlight',
    labelEs: 'Resaltado Rojo',
    labelAr: 'تمييز أحمر',
    desc: 'Bold white uppercase + bright red highlight on active word',
    descEs: 'Mayúsculas blancas + resaltado rojo en la palabra activa',
    descAr: 'خط أبيض عريض مع تمييز أحمر لامع للكلمة الحالية',
  },
  {
    value: 'neon-glow',
    label: 'Neon Glow',
    labelEs: 'Brillo Neón',
    labelAr: 'توهج نيون',
    desc: 'Electric bloom on active spoken word',
    descEs: 'Resplandor eléctrico en la palabra hablada',
    descAr: 'إضاءة نيون متوهجة حول الكلمة المنطوقة',
  },
  {
    value: 'karaoke-box',
    label: 'Karaoke Sync',
    labelEs: 'Sincronía Karaoke',
    labelAr: 'كاريوكي متزامن',
    desc: 'Crisp word-by-word highlight without background box',
    descEs: 'Resaltado palabra por palabra sin recuadro oscuro',
    descAr: 'تمييز واضح كلمة بكلمة بدون خلفية',
  },
  {
    value: 'comic-pop',
    label: 'Pop Promo',
    labelEs: 'Promo Pop',
    labelAr: 'بوب إعلاني',
    desc: 'Solid highlight badge behind active word',
    descEs: 'Insignia sólida detrás de la palabra activa',
    descAr: 'شارة ملونة واضحة خلف الكلمة النشطة',
  },
  {
    value: 'clean-minimal',
    label: 'Clean Minimal',
    labelEs: 'Minimalista Limpio',
    labelAr: 'بسيط وواضح',
    desc: 'Editorial drop-shadow sans look',
    descEs: 'Estilo editorial limpio con sombra sutil',
    descAr: 'تصميم بسيط وأنيق مع ظل خفيف',
  },
];

const HIGHLIGHT_SWATCHES = [
  '#9333EA',
  '#EF4444',
  '#FACC15',
  '#38BDF8',
  '#4ADE80',
  '#FB7185',
  '#F97316',
  '#FFFFFF',
];

export const CaptionStylePreviewBadge: React.FC<{
  style: CaptionStyle;
  highlightColor?: string;
  isEs?: boolean;
  compact?: boolean;
}> = ({ style, highlightColor = '#FACC15', isEs = false, compact = false }) => {
  const { lang } = useAppLanguage();
  const isAr = lang === 'ar';
  const wc = getWizardCopy(lang);
  const words: [string, string, string] = isAr
    ? ['هل', 'كنت', 'تعلم؟']
    : isEs
    ? ['¿SABÍAS', 'QUÉ', 'PASÓ?']
    : ['DID', 'YOU', 'KNOW?'];
  const sizeClass = compact ? 'text-[9px]' : 'text-[11px]';

  if (style === 'none') {
    return (
      <span className="inline-flex items-center rounded-md border border-slate-700 bg-slate-900 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
        {wc.captionsOffLabel}
      </span>
    );
  }

  if (style === 'purple-pill-karaoke') {
    return (
      <span className={`inline-flex items-center gap-1 font-black uppercase tracking-wide text-white ${sizeClass}`}>
        <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">{words[0]}</span>
        <span className="px-1.5 py-0.5 rounded-full bg-purple-600 text-white shadow-sm shadow-purple-500/60">
          {words[1]}
        </span>
        <span className="drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">{words[2]}</span>
      </span>
    );
  }

  if (style === 'hormozi-bold') {
    const color = highlightColor && highlightColor !== '#9333EA' ? highlightColor : '#FACC15';
    return (
      <span className={`inline-flex items-center gap-1 font-black uppercase tracking-tight text-white ${sizeClass}`}>
        <span className="drop-shadow-[0_2px_0_rgba(0,0,0,0.95)]">{words[0]}</span>
        <span
          className="drop-shadow-[0_2px_0_rgba(0,0,0,0.95)] scale-105"
          style={{ color }}
        >
          {words[1]}
        </span>
        <span className="drop-shadow-[0_2px_0_rgba(0,0,0,0.95)]">{words[2]}</span>
      </span>
    );
  }

  if (style === 'bold-pop') {
    const redColor =
      highlightColor && highlightColor !== '#9333EA' && highlightColor !== '#FACC15'
        ? highlightColor
        : '#EF4444';
    return (
      <span className={`inline-flex items-center gap-1 font-extrabold uppercase tracking-wide text-white ${sizeClass}`}>
        <span>{words[0]}</span>
        <span
          className="px-1 rounded font-black"
          style={{ color: redColor, textShadow: '0 2px 8px rgba(0,0,0,0.85)' }}
        >
          {words[1]}
        </span>
        <span>{words[2]}</span>
      </span>
    );
  }

  if (style === 'neon-glow') {
    const glow = highlightColor && highlightColor !== '#FFFFFF' ? highlightColor : '#38BDF8';
    return (
      <span className={`inline-flex items-center gap-1 font-black uppercase tracking-wider text-slate-100 ${sizeClass}`}>
        <span>{words[0]}</span>
        <span
          style={{
            color: glow,
            textShadow: `0 0 8px ${glow}, 0 0 14px ${glow}`,
          }}
        >
          {words[1]}
        </span>
        <span>{words[2]}</span>
      </span>
    );
  }

  if (style === 'karaoke-box') {
    return (
      <span className={`inline-flex items-center gap-1 font-bold uppercase tracking-wide text-slate-300 ${sizeClass}`}>
        <span className="opacity-70">{words[0]}</span>
        <span
          className="font-black underline decoration-2 underline-offset-2"
          style={{ color: highlightColor || '#4ADE80' }}
        >
          {words[1]}
        </span>
        <span className="opacity-70">{words[2]}</span>
      </span>
    );
  }

  if (style === 'comic-pop') {
    const bg = highlightColor && highlightColor !== '#FFFFFF' ? highlightColor : '#F97316';
    return (
      <span className={`inline-flex items-center gap-1 font-black uppercase tracking-tight text-white ${sizeClass}`}>
        <span>{words[0]}</span>
        <span
          className="px-1.5 py-0.5 rounded-md text-slate-950 font-black shadow"
          style={{ backgroundColor: bg }}
        >
          {words[1]}
        </span>
        <span>{words[2]}</span>
      </span>
    );
  }

  return (
    <span className={`inline-flex items-center gap-1 font-semibold tracking-normal text-slate-100 drop-shadow-[0_1px_3px_rgba(0,0,0,0.9)] ${sizeClass}`}>
      <span>{isAr ? 'هل' : isEs ? '¿Sabías' : 'Did'}</span>
      <span className="font-bold text-white">{isAr ? 'كنت' : isEs ? 'qué' : 'you'}</span>
      <span>{isAr ? 'تعلم؟' : isEs ? 'pasó?' : 'know?'}</span>
    </span>
  );
};

export const CaptionsEditor: React.FC<CaptionsEditorProps> = ({
  job,
  onChange,
  currentPlaybackSec = 0,
  onSeekToSec,
}) => {
  const { captions } = job;
  const { lang } = useAppLanguage();
  const isEs = lang === 'es';
  const isAr = lang === 'ar';
  const wc = React.useMemo(() => getWizardCopy(lang), [lang]);
  const endCardContext = job.branding?.endCardContext;

  const updateCaptions = (updates: Partial<RenderCaptions>) => {
    onChange({
      ...job,
      captions: {
        ...captions,
        ...updates,
      },
    });
  };

  const updateWord = (index: number, patch: Partial<CaptionWord>) => {
    const next = [...captions.words];
    next[index] = { ...next[index], ...patch };
    updateCaptions({ words: next });
  };

  const removeWord = (index: number) => {
    updateCaptions({ words: captions.words.filter((_, i) => i !== index) });
  };

  const addWord = () => {
    const lastEnd =
      captions.words.length > 0 ? captions.words[captions.words.length - 1].endSec : 0;
    updateCaptions({
      words: [
        ...captions.words,
        {
          word: 'NEW',
          startSec: parseFloat((lastEnd + 0.05).toFixed(2)),
          endSec: parseFloat((lastEnd + 0.45).toFixed(2)),
        },
      ],
    });
  };

  const captionsOn =
    captions.enabled !== false &&
    captions.captionsEnabled !== false &&
    captions.style !== 'none';

  return (
    <div className="flex flex-col gap-5">
      {!captionsOn && (
        <div
          data-testid="captions-skit-mode-banner"
          className="px-4 py-3 rounded-2xl bg-purple-500/15 border border-purple-400/40 text-purple-200 text-xs font-semibold flex flex-wrap items-center justify-between gap-2"
        >
          <span>
            {isEs
              ? 'Modo Sketch / Limpio activo: subtítulos desactivados.'
              : 'Skit / Clean Mode Active: Captions disabled.'}
          </span>
          <button
            type="button"
            onClick={() =>
              updateCaptions({
                enabled: true,
                captionsEnabled: true,
                style: captions.style === 'none' ? 'purple-pill-karaoke' : captions.style,
                ...(captions.style === 'none' ? { highlightColor: '#9333EA' } : {}),
              })
            }
            className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-400 text-white text-[11px] font-bold cursor-pointer active:scale-95 transition-transform"
          >
            {isAr ? 'إعادة تفعيل الترجمة' : isEs ? 'Reactivar subtítulos' : 'Re-enable Captions'}
          </button>
        </div>
      )}

      {/* Style & Appearance Controls */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 sm:p-5 shadow-lg space-y-4">
        <div
          data-testid="captions-editor-header"
          className="flex flex-wrap items-start sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <div className="p-2 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 shrink-0">
              <Type className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h4 className="text-sm font-bold text-white leading-snug">
                {wc.step4HeaderTitle}
              </h4>
              <p className="text-xs text-slate-400 leading-relaxed">
                {wc.step4HeaderDesc}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              updateCaptions({
                enabled: !captionsOn,
                captionsEnabled: !captionsOn,
                style:
                  !captionsOn && captions.style === 'none'
                    ? 'purple-pill-karaoke'
                    : captions.style,
                ...(!captionsOn && captions.style === 'none'
                  ? { highlightColor: '#9333EA' }
                  : {}),
              })
            }
            className={`shrink-0 whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition-colors cursor-pointer ${
              captionsOn
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {captionsOn ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
            {captionsOn ? wc.step4CaptionsOn : wc.step4CaptionsOff}
          </button>
        </div>

        {/* Horizontal Swipeable Visual Caption Style Cards */}
        <div
          data-testid="caption-style-carousel"
          className="flex flex-row flex-nowrap overflow-x-auto gap-3 pb-2 snap-x snap-mandatory [-webkit-overflow-scrolling:touch] no-scrollbar"
        >
          {CAPTION_STYLES.map((st) => {
            const isActive = captions.style === st.value;
            const isPurplePill = st.value === 'purple-pill-karaoke';
            return (
              <button
                key={st.value}
                type="button"
                data-testid={`caption-style-card-${st.value}`}
                onClick={() =>
                  updateCaptions(
                    isPurplePill
                      ? { style: st.value, highlightColor: '#9333EA' }
                      : st.value === 'bold-pop'
                        ? { style: st.value, highlightColor: '#EF4444' }
                        : { style: st.value }
                  )
                }
                className={`w-[160px] min-w-[156px] max-w-[168px] shrink-0 snap-start p-2.5 rounded-2xl border text-left transition-all cursor-pointer active:scale-[0.98] flex flex-col justify-between gap-2 ${
                  isActive
                    ? isPurplePill
                      ? 'border-purple-400 bg-purple-500/15 text-white shadow-md ring-2 ring-purple-400/50'
                      : 'border-amber-400 bg-amber-500/15 text-white shadow-md ring-2 ring-amber-400/40'
                    : 'border-slate-800 bg-slate-950/85 text-slate-300 hover:border-slate-600'
                }`}
              >
                {/* Visual Font & Color Preview Badge */}
                <div
                  data-testid={`caption-preview-badge-${st.value}`}
                  className="w-full h-12 rounded-xl bg-gradient-to-br from-slate-900 via-[#121625] to-slate-950 border border-white/10 flex items-center justify-center px-2 overflow-hidden shadow-inner"
                >
                  <CaptionStylePreviewBadge
                    style={st.value}
                    highlightColor={captions.highlightColor}
                    isEs={isEs}
                  />
                </div>

                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="text-xs font-extrabold text-white truncate">
                      {isAr ? st.labelAr : isEs ? st.labelEs : st.label}
                    </div>
                    {isPurplePill && (
                      <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-purple-600 text-white shrink-0">
                        {isAr ? 'افتراضي' : isEs ? 'Predet.' : 'Default'}
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                    {isAr ? st.descAr : isEs ? st.descEs : st.desc}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Position, Font Size, Highlight Color */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase block mb-1.5">
              {isAr ? 'الموضع العمودي' : isEs ? 'POSICIÓN VERTICAL' : 'VERTICAL POSITION'}
            </label>
            <div className="px-3 py-2 rounded-xl bg-slate-950 border border-emerald-500/30 text-[11px] font-mono font-bold uppercase text-emerald-300">
              {isAr
                ? 'منطقة آمنة أسفل الوسط'
                : isEs
                ? 'Zona segura centro-inferior'
                : 'Center-lower safe zone'}
            </div>
            <p className="text-[10px] text-slate-400 mt-1">
              {isAr
                ? 'ثابتة أسفل الوجوه وأعلى أزرار TikTok وReels وShorts السفلية.'
                : isEs
                ? 'Fijo debajo de rostros y encima de la interfaz inferior de TikTok, Reels y Shorts.'
                : 'Fixed below faces and above TikTok, Reels & Shorts bottom UI.'}
            </p>
          </div>

          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase flex items-center justify-between mb-1.5">
              <span>{isAr ? 'حجم الخط' : isEs ? 'TAMAÑO DE FUENTE' : 'FONT SIZE'}</span>
              <span className="text-amber-400">{captions.fontSize}px</span>
            </label>
            <input
              type="range"
              min="44"
              max="88"
              step="2"
              value={captions.fontSize}
              onChange={(e) => updateCaptions({ fontSize: Number(e.target.value) })}
              className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer mt-2"
            />
          </div>

          <div>
            <label className="text-[10px] font-mono font-bold text-slate-400 uppercase flex items-center gap-1 mb-1.5">
              <Palette className="w-3 h-3 text-amber-400" />
              {isAr ? 'لون التمييز' : isEs ? 'COLOR DE RESALTADO' : 'HIGHLIGHT COLOR'}
            </label>
            <div className="flex items-center gap-2 mt-1">
              {HIGHLIGHT_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => updateCaptions({ highlightColor: hex })}
                  className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                    captions.highlightColor === hex
                      ? 'border-white scale-110'
                      : 'border-slate-700 hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-800 flex items-start gap-2.5">
          <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-white">
              {isAr
                ? 'مشاهد نظيفة — بدون شريط علوي'
                : isEs
                ? 'Escenas limpias — sin banner superior'
                : 'Clean scenes — no top banner'}
            </div>
            <label className="flex items-center gap-2 mt-2 text-[11px] font-bold text-white cursor-pointer">
              <input
                type="checkbox"
                checked={job.branding?.showEndCard !== false}
                onChange={(e) =>
                  onChange({
                    ...job,
                    branding: {
                      ...job.branding,
                      showEndCard: e.target.checked,
                      endCardContext: e.target.checked ? 'story-default' : 'paid-clean',
                    },
                  })
                }
              />
              Ending message (silent 2s end card) — on by default
            </label>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {job.branding?.showEndCard !== false
                ? isAr
                  ? 'تتم إضافة بطاقة نهاية أنيقة لـ LoopReel لمدة 1.5 ثانية بعد القصة.'
                  : isEs
                  ? 'Se añade una tarjeta final elegante de LoopReel de 1.5 segundos al terminar la historia.'
                  : 'Silent 2s end card right after narration: Made with LoopReel · Try 1 free at tryloopreel.com.'
                : isAr
                ? 'تبقى التصديرات المدفوعة نظيفة 100% بدون علامة مائية أو بطاقة نهاية.'
                : isEs
                ? 'Las exportaciones de pago se mantienen 100% limpias sin marca de agua ni tarjeta final.'
                : 'Ending message off — clean export with no end card (paid clean option).'}
            </p>
          </div>
        </div>
      </div>

      {/* Word-by-Word Timing Editor */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h4 className="text-sm font-bold text-white">
              {isAr
                ? `توقيت الكلمات (${captions.words.length} كلمة)`
                : isEs
                ? `Línea de tiempo palabra por palabra (${captions.words.length} palabras)`
                : `Timed Word Timeline (${captions.words.length} words)`}
            </h4>
            <p className="text-xs text-slate-400">
              {isAr
                ? 'اضغط على أي وقت للانتقال مباشرة إلى تلك الكلمة في المعاينة.'
                : isEs
                ? 'Toca cualquier marca de tiempo para saltar la vista previa a esa palabra.'
                : 'Click any timestamp pill to jump the Remotion preview directly to that word.'}
            </p>
          </div>
          <button
            type="button"
            onClick={addWord}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 text-xs font-bold flex items-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {isAr ? 'إضافة كلمة' : isEs ? 'Añadir palabra' : 'Add Word'}
          </button>
        </div>

        <div className="max-h-[380px] overflow-y-auto pr-1 space-y-1.5">
          {captions.words.map((w, idx) => {
            const isCurrent =
              currentPlaybackSec >= w.startSec && currentPlaybackSec <= w.endSec + 0.05;
            return (
              <div
                key={idx}
                className={`grid grid-cols-12 gap-2 items-center p-2 rounded-xl border text-xs transition-colors ${
                  isCurrent
                    ? 'bg-amber-500/15 border-amber-500/50'
                    : 'bg-slate-950/70 border-slate-800/80 hover:border-slate-700'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSeekToSec?.(w.startSec)}
                  className="col-span-2 text-left font-mono text-[10px] text-amber-400 hover:underline cursor-pointer"
                >
                  #{idx + 1} ({w.startSec.toFixed(1)}s)
                </button>
                <input
                  type="text"
                  value={w.word}
                  onChange={(e) => updateWord(idx, { word: e.target.value })}
                  className="col-span-5 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 text-slate-100 font-semibold outline-none focus:border-amber-500"
                />
                <input
                  type="number"
                  step="0.05"
                  value={w.startSec}
                  onChange={(e) =>
                    updateWord(idx, { startSec: parseFloat(e.target.value) || 0 })
                  }
                  className="col-span-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 font-mono text-slate-300 text-[11px]"
                />
                <input
                  type="number"
                  step="0.05"
                  value={w.endSec}
                  onChange={(e) =>
                    updateWord(idx, { endSec: parseFloat(e.target.value) || 0 })
                  }
                  className="col-span-2 bg-slate-900 border border-slate-800 rounded-lg px-2 py-1 font-mono text-slate-300 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => removeWord(idx)}
                  className="col-span-1 p-1 text-rose-400 hover:bg-rose-950/40 rounded-lg flex justify-center cursor-pointer"
                  title="Remove word"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
