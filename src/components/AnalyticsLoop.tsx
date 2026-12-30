import React, { useEffect, useState } from 'react';
import { DraftProject, RenderJob } from '../types/renderManifest';
import { loadAllDraftsAsync } from '../data/draftsStorage';
import { AlertCircle, BarChart3, Clock, Loader2, Sparkles, TrendingUp } from 'lucide-react';
import { getOptionalAuthHeaders, recordAiUsageEvent } from '../data/aiUsageTracker';

interface AnalyticsLoopProps {
  onLoadGeneratedJob: (job: RenderJob) => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const WINNING_PATTERNS = [
  {
    title: '0–2s Mystery Hook + Visual Contrast',
    retention: '78% avg 3s hold',
    detail: 'Open on a single warm focal point inside a vast dark futuristic environment.',
  },
  {
    title: 'Escalating Rule-of-Three Beats',
    retention: '64% completion',
    detail: 'Establish a repeatable mystery pattern before breaking it on Scene 3.',
  },
  {
    title: 'Emotional Macro Reveal + Wide Payoff',
    retention: '2.4x replay rate',
    detail: 'Cut from an intimate macro close-up to a sweeping aerial reveal on the final line.',
  },
];

export const AnalyticsLoop: React.FC<AnalyticsLoopProps> = ({
  onLoadGeneratedJob,
  onShowToast,
}) => {
  const [drafts, setDrafts] = useState<DraftProject[]>([]);
  const [targetTopic, setTargetTopic] = useState('');
  const [length, setLength] = useState<'15s' | '30s' | '60s'>('30s');
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastReasoning, setLastReasoning] = useState<string | null>(null);

  useEffect(() => {
    loadAllDraftsAsync().then(setDrafts).catch(() => {});
  }, []);

  const handleGenerateNextWinner = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsGenerating(true);
    setError(null);
    setLastReasoning(null);

    try {
      const headers = await getOptionalAuthHeaders();
      const res = await fetch('/api/generate/winning-idea', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          winningPatterns: WINNING_PATTERNS,
          targetTopic:
            targetTopic.trim() || 'An unforgettable sci-fi mystery hidden in everyday life',
          length,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success || !data.job) {
        throw new Error(data.error || `Failed to generate next winning concept (HTTP ${res.status})`);
      }

      if (data.aiUsage) {
        void recordAiUsageEvent(data.aiUsage, data.job.jobId);
      }

      if (data.reasoning) setLastReasoning(data.reasoning);
      onLoadGeneratedJob(data.job);
      onShowToast?.(
        `Loaded new ${length} winning concept "${data.job.title}" (${data.job.scenes.length} scenes)!`,
        'success'
      );
    } catch (err: any) {
      const msg = err?.message || 'Failed to generate next idea.';
      setError(msg);
      onShowToast?.(`Idea generation failed: ${msg}`, 'error');
    } finally {
      setIsGenerating(false);
    }
  };

  const renderedCount = drafts.filter(
    (d) => d.status === 'rendered' || d.status === 'published'
  ).length;

  return (
    <div className="flex flex-col gap-5">
      {/* Studio Output Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400 uppercase">SAVED PROJECTS</div>
          <div className="text-2xl font-black text-white mt-1 font-mono">{drafts.length}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400 uppercase">COMPILED MP4S</div>
          <div className="text-2xl font-black text-emerald-400 mt-1 font-mono">{renderedCount}</div>
        </div>
        <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800">
          <div className="text-[10px] font-mono text-slate-400 uppercase">TOP RETENTION HOOK</div>
          <div className="text-sm font-bold text-amber-400 mt-2">Visual Contrast + Twist</div>
        </div>
      </div>

      {/* Proven Story Patterns */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-amber-400" />
          <h4 className="text-sm font-bold text-white">High-Retention Structural Patterns</h4>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {WINNING_PATTERNS.map((p, i) => (
            <div key={i} className="p-3.5 rounded-xl bg-slate-950 border border-slate-800">
              <div className="text-xs font-bold text-white">{p.title}</div>
              <div className="text-[11px] font-mono text-emerald-400 mt-0.5">{p.retention}</div>
              <p className="text-[11px] text-slate-400 mt-1.5 leading-relaxed">{p.detail}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Generate Next Idea From Winners */}
      <form
        onSubmit={handleGenerateNextWinner}
        className="bg-gradient-to-br from-slate-900 to-indigo-950/30 border border-indigo-500/30 rounded-2xl p-5 space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Generate Next Idea From Winners</h4>
              <p className="text-xs text-slate-400">
                Uses Gemini AI to synthesize a brand-new storyboard modeled on your highest-retention
                beats.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
            <Clock className="w-3.5 h-3.5 text-indigo-400 ml-1.5 mr-0.5" />
            {(['15s', '30s', '60s'] as const).map((len) => (
              <button
                key={len}
                type="button"
                onClick={() => setLength(len)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold cursor-pointer ${
                  length === len
                    ? 'bg-indigo-500 text-white'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {len}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={targetTopic}
            onChange={(e) => setTargetTopic(e.target.value)}
            placeholder="Optional niche or theme (e.g. Lost underwater library, Martian signal, AI ethics)..."
            className="flex-1 bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl px-3 py-2 text-xs text-slate-100 outline-none"
          />
          <button
            type="submit"
            disabled={isGenerating}
            className="px-4 py-2 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white font-bold text-xs flex items-center justify-center gap-1.5 shrink-0 cursor-pointer disabled:opacity-50"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating {length} Concept...
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Generate Next Winner
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {lastReasoning && (
          <div className="p-3 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-indigo-200 text-xs">
            <strong className="text-indigo-300">Creative Angle:</strong> {lastReasoning}
          </div>
        )}
      </form>
    </div>
  );
};
