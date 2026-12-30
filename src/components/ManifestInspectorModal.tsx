import React, { useState } from 'react';
import { RenderJob } from '../types/renderManifest';
import { Check, Copy, Download, FileJson, Sparkles, X } from 'lucide-react';
import { copyTextToClipboard } from '../utils/clipboard';

interface ManifestInspectorModalProps {
  job: RenderJob;
  isOpen: boolean;
  onClose: () => void;
  onLoadJob: (newJob: RenderJob) => void;
}

export const ManifestInspectorModal: React.FC<ManifestInspectorModalProps> = ({
  job,
  isOpen,
  onClose,
  onLoadJob,
}) => {
  const [copied, setCopied] = useState(false);
  const [jsonText, setJsonText] = useState(JSON.stringify(job, null, 2));
  const [parseError, setParseError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(JSON.stringify(job, null, 2));
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleApply = () => {
    try {
      const parsed = JSON.parse(jsonText);
      if (!parsed.jobId || !parsed.scenes) {
        throw new Error('Manifest must contain jobId and scenes array.');
      }
      onLoadJob(parsed);
      setParseError(null);
      onClose();
    } catch (err: any) {
      setParseError(err.message || 'Invalid JSON manifest.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <FileJson className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Shared Render Manifest (TypeScript JSON Schema)
              </h3>
              <p className="text-xs text-slate-400">
                Strict RenderJob payload passed to Remotion renderMedia() and FFmpeg pipeline.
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

        {/* Content */}
        <div className="p-6 overflow-y-auto flex-1 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono text-slate-400">
              Editable JSON payload with scenes, audio, and kinetic caption timestamps:
            </span>
            <button
              onClick={handleCopy}
              className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  Copy JSON
                </>
              )}
            </button>
          </div>

          <textarea
            rows={18}
            value={jsonText}
            onChange={(e) => setJsonText(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl p-4 font-mono text-xs text-amber-300 leading-relaxed outline-none resize-none"
          />

          {parseError && (
            <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-300">
              {parseError}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-800 bg-slate-950 flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold text-slate-400 hover:text-white transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-xl transition-colors shadow-sm"
          >
            Update & Apply Manifest
          </button>
        </div>
      </div>
    </div>
  );
};
