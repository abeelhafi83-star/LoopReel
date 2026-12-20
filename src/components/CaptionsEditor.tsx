import React, { useState } from 'react';
import { CaptionStyle, CaptionWord, RenderJob } from '../types/renderManifest';
import {
  Check,
  Clock,
  Flame,
  Minus,
  Plus,
  RotateCcw,
  Sparkles,
  Type,
  Wand2,
} from 'lucide-react';

interface CaptionsEditorProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  currentTimeSec?: number;
}

const STYLES_LIST: {
  id: CaptionStyle;
  title: string;
  badge: string;
  description: string;
  previewClass: string;
}[] = [
  {
    id: 'bold-pop',
    title: 'Bold Pop (MrBeast / Hormozi)',
    badge: 'VIRAL CHOICE',
    description: 'Heavy bold font, impact stroke, bright amber active-word spring pop.',
    previewClass: 'font-black uppercase tracking-wider text-amber-400 drop-shadow-md',
  },
  {
    id: 'minimal',
    title: 'Minimal Frosted Pill',
    badge: 'CLEAN TECH',
    description: 'Modern sans-serif typography housed in a frosted glass pill container.',
    previewClass: 'font-medium tracking-normal text-white',
  },
  {
    id: 'karaoke',
    title: 'Karaoke Golden Wipe',
    badge: 'HIGH RETENTION',
    description: 'Dynamic word-by-word reveal that wipes from muted slate to vibrant gold.',
    previewClass: 'font-bold uppercase tracking-wide text-amber-300',
  },
];

export const CaptionsEditor: React.FC<CaptionsEditorProps> = ({
  job,
  onChange,
  currentTimeSec = 0,
}) => {
  const { captions, scenes } = job;
  const [quickInput, setQuickInput] = useState('');

  const updateCaptions = (updates: Partial<typeof captions>) => {
    onChange({
      ...job,
      captions: {
        ...captions,
        ...updates,
      },
    });
  };

  const updateWord = (index: number, updates: Partial<CaptionWord>) => {
    const updated = [...captions.words];
    updated[index] = { ...updated[index], ...updates };
    updateCaptions({ words: updated });
  };

  const removeWord = (index: number) => {
    const updated = captions.words.filter((_, i) => i !== index);
    updateCaptions({ words: updated });
  };

  const addWord = () => {
    const lastWord = captions.words[captions.words.length - 1];
    const startSec = lastWord ? parseFloat((lastWord.endSec + 0.1).toFixed(2)) : 0.2;
    const endSec = parseFloat((startSec + 0.4).toFixed(2));
    const newWord: CaptionWord = {
      word: 'NEW',
      startSec,
      endSec,
    };
    updateCaptions({ words: [...captions.words, newWord] });
  };

  // Auto-distribute script words evenly across the total video duration
  const autoDistributeFromScript = () => {
    if (!quickInput.trim()) return;
    const rawWords = quickInput.trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) return;

    const totalDuration = scenes.reduce((sum, s) => sum + s.durationSec, 0);
    const availableDuration = Math.max(1, totalDuration - 0.5);
    const durationPerWord = availableDuration / rawWords.length;

    const newWords: CaptionWord[] = rawWords.map((w, i) => {
      const start = parseFloat((0.2 + i * durationPerWord).toFixed(2));
      const end = parseFloat((start + durationPerWord * 0.88).toFixed(2));
      return {
        word: w.toUpperCase(),
        startSec: start,
        endSec: end,
      };
    });

    updateCaptions({ words: newWords });
    setQuickInput('');
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Caption Style Selector */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Type className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Kinetic Subtitle Preset</h4>
              <p className="text-xs text-slate-400">
                Positions text safely in the 9:16 vertical safe zone (above TikTok bottom UI).
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {STYLES_LIST.map((styleItem) => {
            const isSelected = captions.style === styleItem.id;
            return (
              <button
                key={styleItem.id}
                type="button"
                onClick={() => updateCaptions({ style: styleItem.id })}
                className={`p-3 rounded-xl border text-left transition-all relative flex flex-col justify-between ${
                  isSelected
                    ? 'border-amber-500 bg-amber-950/20 ring-1 ring-amber-500/40 text-white'
                    : 'border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 mb-2">
                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-bold">
                    {styleItem.badge}
                  </span>
                  {isSelected && <Check className="w-4 h-4 text-amber-400" />}
                </div>

                <div className="text-xs font-bold text-slate-100 mb-1">
                  {styleItem.title}
                </div>
                <p className="text-[11px] text-slate-400 mb-3 leading-snug">
                  {styleItem.description}
                </p>

                {/* Mini Visual Preview Pill */}
                <div className="bg-slate-950 p-2 rounded-lg border border-slate-800/80 text-center">
                  <span className={styleItem.previewClass}>
                    {styleItem.id === 'bold-pop'
                      ? 'WATCH THIS'
                      : styleItem.id === 'minimal'
                      ? 'Watch this'
                      : 'WATCH THIS'}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Quick Paste & Auto-Align Helper */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <h4 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <Wand2 className="w-3.5 h-3.5 text-amber-400" />
          Quick Paste Voiceover Script (Auto-Align Timestamps)
        </h4>
        <div className="flex gap-2">
          <input
            type="text"
            value={quickInput}
            onChange={(e) => setQuickInput(e.target.value)}
            placeholder="Paste raw script words here (e.g. AI is advancing faster than human comprehension)..."
            className="flex-1 bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-slate-200"
          />
          <button
            type="button"
            onClick={autoDistributeFromScript}
            disabled={!quickInput.trim()}
            className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg transition-colors disabled:opacity-40 flex items-center gap-1 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Auto-Sync
          </button>
        </div>
      </div>

      {/* Word Timestamps Table */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono font-bold text-slate-400">
              SYNCHRONIZED WORD TIMESTAMPS ({captions.words.length} WORDS)
            </span>
          </div>

          <button
            type="button"
            onClick={addWord}
            className="flex items-center gap-1 px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Word
          </button>
        </div>

        {/* Scrollable Word List */}
        <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
          {captions.words.map((w, idx) => {
            const isActive = currentTimeSec >= w.startSec && currentTimeSec < w.endSec;
            return (
              <div
                key={idx}
                className={`flex items-center gap-2 p-2 rounded-lg border transition-all text-xs ${
                  isActive
                    ? 'border-amber-500 bg-amber-500/15 ring-1 ring-amber-500/30'
                    : 'border-slate-800/80 bg-slate-950/60'
                }`}
              >
                <span className="font-mono text-[10px] text-slate-500 w-5">
                  #{idx + 1}
                </span>

                <input
                  type="text"
                  value={w.word}
                  onChange={(e) => updateWord(idx, { word: e.target.value })}
                  className="flex-1 bg-transparent border-b border-transparent hover:border-slate-700 focus:border-amber-400 text-slate-100 font-bold px-1 py-0.5 outline-none font-mono"
                />

                <div className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                  <span className="text-slate-500">In:</span>
                  <input
                    type="number"
                    step="0.05"
                    value={w.startSec}
                    onChange={(e) =>
                      updateWord(idx, { startSec: parseFloat(e.target.value) || 0 })
                    }
                    className="w-14 bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-center text-slate-200"
                  />
                  <span className="text-slate-500">Out:</span>
                  <input
                    type="number"
                    step="0.05"
                    value={w.endSec}
                    onChange={(e) =>
                      updateWord(idx, { endSec: parseFloat(e.target.value) || 0 })
                    }
                    className="w-14 bg-slate-900 border border-slate-800 rounded px-1.5 py-0.5 text-center text-slate-200"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => removeWord(idx)}
                  className="p-1 text-slate-500 hover:text-rose-400 transition-colors"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
