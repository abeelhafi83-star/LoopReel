import React from 'react';
import { PRESET_JOBS } from '../data/samplePresets';
import { RenderJob } from '../types/renderManifest';
import { Check, Flame, Sparkles, X } from 'lucide-react';

interface PresetsModalProps {
  currentJobId: string;
  isOpen: boolean;
  onClose: () => void;
  onSelectPreset: (job: RenderJob) => void;
}

export const PresetsModal: React.FC<PresetsModalProps> = ({
  currentJobId,
  isOpen,
  onClose,
  onSelectPreset,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-2xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Flame className="w-5 h-5 text-amber-400 fill-current" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                ViralLoop Tested Video Presets
              </h3>
              <p className="text-xs text-slate-400">
                Load ready-to-render templates with synced voiceover, music ducking, and kinetic captions.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* List */}
        <div className="p-6 overflow-y-auto flex-1 space-y-3">
          {PRESET_JOBS.map((preset) => {
            const isSelected = preset.jobId === currentJobId;
            const duration = preset.scenes.reduce((sum, s) => sum + s.durationSec, 0);

            return (
              <div
                key={preset.jobId}
                onClick={() => {
                  onSelectPreset(preset);
                  onClose();
                }}
                className={`p-4 rounded-xl border cursor-pointer transition-all flex items-start gap-4 ${
                  isSelected
                    ? 'border-amber-500 bg-amber-950/20 ring-1 ring-amber-500/40'
                    : 'border-slate-800 bg-slate-950/60 hover:border-slate-700 hover:bg-slate-900/60'
                }`}
              >
                {/* Thumbnail */}
                <img
                  src={preset.scenes[0]?.mediaUrl}
                  alt={preset.title}
                  className="w-16 h-24 rounded-lg object-cover border border-slate-800 shrink-0"
                />

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <h4 className="text-sm font-bold text-white truncate">
                      {preset.title}
                    </h4>
                    {isSelected && (
                      <span className="flex items-center gap-1 text-[11px] font-mono text-amber-400 font-bold">
                        <Check className="w-3.5 h-3.5" />
                        ACTIVE
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-400 line-clamp-2 mb-2">
                    {preset.description}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 text-[10px] font-mono text-slate-400">
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                      {preset.scenes.length} Scenes
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-amber-400 font-bold">
                      {duration.toFixed(1)}s Total
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-purple-300 capitalize">
                      {preset.captions.style} Captions
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-400">
                      {preset.captions.words.length} Words Synced
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
