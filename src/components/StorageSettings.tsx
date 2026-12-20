import React from 'react';
import { RenderJob, StorageConfig } from '../types/renderManifest';
import { Cloud, Database, HardDrive, Key, Link2, ShieldCheck } from 'lucide-react';

interface StorageSettingsProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
}

export const StorageSettings: React.FC<StorageSettingsProps> = ({ job, onChange }) => {
  const storage = job.storageConfig || { provider: 'cloudflare-r2' };

  const updateStorage = (updates: Partial<StorageConfig>) => {
    onChange({
      ...job,
      storageConfig: {
        ...storage,
        ...updates,
      },
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-2 rounded-lg bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
            <Cloud className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Public Cloud Storage Destination</h4>
            <p className="text-xs text-slate-400">
              Where finished vertical 9:16 MP4s and 1.0s cover JPEGs are stored for publishing.
            </p>
          </div>
        </div>

        {/* Provider Radio Tabs */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <button
            type="button"
            onClick={() => updateStorage({ provider: 'cloudflare-r2' })}
            className={`p-3 rounded-xl border text-left text-xs transition-all ${
              storage.provider === 'cloudflare-r2'
                ? 'border-amber-500 bg-amber-500/10 text-white font-bold'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="font-bold text-slate-100 mb-0.5">Cloudflare R2</div>
            <div className="text-[10px] text-slate-400 font-normal">
              Zero egress fees, edge CDN delivery
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateStorage({ provider: 'aws-s3' })}
            className={`p-3 rounded-xl border text-left text-xs transition-all ${
              storage.provider === 'aws-s3'
                ? 'border-amber-500 bg-amber-500/10 text-white font-bold'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="font-bold text-slate-100 mb-0.5">Amazon S3</div>
            <div className="text-[10px] text-slate-400 font-normal">
              Enterprise bucket & CloudFront distribution
            </div>
          </button>

          <button
            type="button"
            onClick={() => updateStorage({ provider: 'supabase' })}
            className={`p-3 rounded-xl border text-left text-xs transition-all ${
              storage.provider === 'supabase'
                ? 'border-amber-500 bg-amber-500/10 text-white font-bold'
                : 'border-slate-800 bg-slate-950/60 text-slate-400 hover:border-slate-700'
            }`}
          >
            <div className="font-bold text-slate-100 mb-0.5">Supabase Storage</div>
            <div className="text-[10px] text-slate-400 font-normal">
              Open-source Postgres object store
            </div>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-[11px] font-mono font-bold text-slate-400 uppercase block mb-1">
              BUCKET NAME
            </label>
            <input
              type="text"
              value={storage.bucket || 'viralloop-rendered-mp4'}
              onChange={(e) => updateStorage({ bucket: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono"
            />
          </div>

          <div>
            <label className="text-[11px] font-mono font-bold text-slate-400 uppercase block mb-1">
              REGION / ENDPOINT
            </label>
            <input
              type="text"
              value={storage.region || 'auto (global edge)'}
              onChange={(e) => updateStorage({ region: e.target.value })}
              className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-3 py-1.5 text-xs text-slate-200 font-mono"
            />
          </div>
        </div>
      </div>

      {/* Auto-Post Webhook Endpoint */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
            <Link2 className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-bold text-white">Default Auto-Publish Webhook URL</h4>
            <p className="text-xs text-slate-400">
              Webhook called upon successful video completion (n8n, Make.com, Blotato, Zapier, Ayrshare).
            </p>
          </div>
        </div>

        <input
          type="text"
          value={job.webhookUrl || ''}
          onChange={(e) => onChange({ ...job, webhookUrl: e.target.value })}
          placeholder="https://n8n.yourcompany.com/webhook/viralloop-dispatch"
          className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 rounded-lg px-3 py-2 text-xs text-slate-200 font-mono"
        />
      </div>
    </div>
  );
};
