import React, { useMemo, useState } from 'react';
import { copyTextToClipboard } from '../utils/clipboard';
import { buildFFmpegScript } from '../../lib/ffmpegBuilder';
import { RenderJob } from '../types/renderManifest';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode,
  Layers,
  Sparkles,
  Terminal,
  Workflow,
  X,
} from 'lucide-react';

interface FFmpegModalProps {
  job: RenderJob;
  isOpen: boolean;
  onClose: () => void;
}

export const FFmpegModal: React.FC<FFmpegModalProps> = ({
  job,
  isOpen,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<'cli' | 'bash' | 'ass' | 'n8n'>('cli');
  const [copied, setCopied] = useState<string | null>(null);

  const ffmpegData = useMemo(() => {
    return buildFFmpegScript(job);
  }, [job]);

  if (!isOpen) return null;

  const handleCopy = async (text: string, id: string) => {
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setCopied(id);
      setTimeout(() => setCopied(null), 2000);
    }
  };

  const handleDownloadBash = () => {
    const blob = new Blob([ffmpegData.bashScript], { type: 'text/x-sh' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `render_${job.jobId}.sh`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 bg-slate-950/60">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-400 border border-purple-500/20">
              <Terminal className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                Server-Side FFmpeg Fallback Pipeline Generator
              </h3>
              <p className="text-xs text-slate-400">
                Runnable command using zoompan, xfade, kinetic ASS subtitles burn-in, and amix audio ducking.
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

        {/* Navigation Tabs */}
        <div className="flex items-center justify-between px-6 py-2.5 bg-slate-950 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('cli')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'cli'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Terminal className="w-3.5 h-3.5" />
              CLI One-Liner
            </button>
            <button
              onClick={() => setActiveTab('bash')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'bash'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <FileCode className="w-3.5 h-3.5" />
              Bash Script (.sh)
            </button>
            <button
              onClick={() => setActiveTab('ass')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'ass'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Code2 className="w-3.5 h-3.5" />
              Kinetic Subtitles (.ass)
            </button>
            <button
              onClick={() => setActiveTab('n8n')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                activeTab === 'n8n'
                  ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Workflow className="w-3.5 h-3.5" />
              n8n Node JSON
            </button>
          </div>

          <div className="flex items-center gap-2">
            {activeTab === 'bash' && (
              <button
                onClick={handleDownloadBash}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Download className="w-3 h-3 text-purple-400" />
                Download .sh
              </button>
            )}

            <button
              onClick={() =>
                handleCopy(
                  activeTab === 'cli'
                    ? ffmpegData.command
                    : activeTab === 'bash'
                    ? ffmpegData.bashScript
                    : activeTab === 'ass'
                    ? ffmpegData.assSubtitles
                    : ffmpegData.n8nNodeJson,
                  activeTab
                )
              }
              className="px-2.5 py-1 bg-purple-600 hover:bg-purple-500 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 transition-colors shadow-sm"
            >
              {copied === activeTab ? (
                <>
                  <Check className="w-3 h-3 text-emerald-300" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  Copy to Clipboard
                </>
              )}
            </button>
          </div>
        </div>

        {/* Code Content Viewport */}
        <div className="p-6 overflow-y-auto flex-1 font-mono text-xs bg-slate-950/95 text-slate-200">
          {activeTab === 'cli' && (
            <div className="space-y-4">
              <div className="p-3 bg-purple-950/30 border border-purple-500/30 rounded-xl text-purple-200 font-sans text-xs">
                💡 <span className="font-bold">Self-Hosted VPS Execution:</span> Run this command directly on any Linux VPS or GPU server with FFmpeg 5.0+ installed. It utilizes hardware scaling and dual-channel audio mixing.
              </div>
              <pre className="p-4 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto whitespace-pre-wrap break-all leading-relaxed text-amber-300">
                {ffmpegData.command}
              </pre>
            </div>
          )}

          {activeTab === 'bash' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-300 font-sans text-xs">
                Includes automated temporary workspace creation, kinetic subtitle synthesis, vertical H.264 rendering, and 1.0s cover frame extraction.
              </div>
              <pre className="p-4 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto whitespace-pre leading-relaxed text-slate-200">
                {ffmpegData.bashScript}
              </pre>
            </div>
          )}

          {activeTab === 'ass' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-300 font-sans text-xs">
                Advanced SubStation Alpha format with <code>MarginV=520</code> safe zone positioning, <code>Impact</code> font styling, and <code>&H0024BFFB&</code> bright amber active word highlights.
              </div>
              <pre className="p-4 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto whitespace-pre leading-relaxed text-emerald-300">
                {ffmpegData.assSubtitles}
              </pre>
            </div>
          )}

          {activeTab === 'n8n' && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-900/80 border border-slate-800 rounded-xl text-slate-300 font-sans text-xs">
                Paste directly into any n8n workflow canvas using <kbd className="px-1.5 py-0.5 bg-slate-800 rounded text-amber-400">Ctrl + V</kbd> to add an Execute Command node.
              </div>
              <pre className="p-4 bg-slate-900 border border-slate-800 rounded-xl overflow-x-auto whitespace-pre leading-relaxed text-cyan-300">
                {ffmpegData.n8nNodeJson}
              </pre>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-slate-800 bg-slate-950 flex items-center justify-between text-xs text-slate-400 font-mono">
          <span>Resolution: {ffmpegData.summary.videoResolution}</span>
          <span>{ffmpegData.summary.audioConfig}</span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg font-sans font-semibold transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
