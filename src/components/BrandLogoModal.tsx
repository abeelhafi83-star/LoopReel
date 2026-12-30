import React, { useState } from 'react';
import { Check, Download, Sparkles, X } from 'lucide-react';

interface BrandLogoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const LOGO_OPTIONS = [
  {
    id: 'loopreel',
    name: 'LoopReel Studio Official (Unified)',
    desc: 'Golden 3D infinity loop intertwined with a cinema film reel and play arrow in a black circular emblem. Unified emblem for your app and your TikTok, Instagram & YouTube channels.',
    url: '/assets/branding/loopreel_official_logo.jpg',
    filename: 'LoopReel_Studio_Brand_Logo.jpg',
  },
  {
    id: 'mic',
    name: 'Storyteller Mic & Soundwaves',
    desc: 'Vintage condenser microphone with acoustic megaphone rays and warm amber cinema lighting.',
    url: '/assets/branding/you_gotta_hear_this_mic.jpg',
    filename: 'YouGottaHearThis_Mic_Avatar.jpg',
  },
  {
    id: 'keyhole',
    name: 'Untold Story Keyhole',
    desc: 'Glowing golden vintage keyhole radiating amber light beams and acoustic ripples into the dark.',
    url: '/assets/branding/you_gotta_hear_this_keyhole.jpg',
    filename: 'YouGottaHearThis_Keyhole_Avatar.jpg',
  },
];

export const BrandLogoModal: React.FC<BrandLogoModalProps> = ({
  isOpen,
  onClose,
  onShowToast,
}) => {
  const [selectedId, setSelectedId] = useState<string>('loopreel');

  const handleDownload = async (url: string, filename: string) => {
    try {
      const res = await fetch(url);
      const blob = await res.blob();
      const blobUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
      onShowToast?.(`Saved ${filename}!`, 'success');
    } catch {
      const fallbackLink = document.createElement('a');
      fallbackLink.href = url;
      fallbackLink.target = '_blank';
      fallbackLink.rel = 'noopener noreferrer';
      document.body.appendChild(fallbackLink);
      fallbackLink.click();
      document.body.removeChild(fallbackLink);
    }
  };

  if (!isOpen) return null;

  const activeOption = LOGO_OPTIONS.find((o) => o.id === selectedId) || LOGO_OPTIONS[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
        {/* Header */}
        <div className="p-4 bg-slate-950 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                Channel Logo & Brand Kit
                <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                  LoopReel Studio
                </span>
              </h3>
              <p className="text-[11px] text-slate-400">
                1:1 circular profile avatars for TikTok, Instagram & YouTube
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
            aria-label="Close brand kit"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* Concept Tabs */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-slate-950 border border-slate-800">
            {LOGO_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSelectedId(opt.id)}
                className={`py-2 px-2 rounded-lg text-[11px] font-bold transition-all cursor-pointer truncate ${
                  selectedId === opt.id
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {opt.name.split(':')[0]}
              </button>
            ))}
          </div>

          {/* Active Concept Display */}
          <div className="flex flex-col items-center p-4 rounded-xl bg-slate-950 border border-slate-800/80 text-center">
            <div className="relative mb-3">
              <img
                src={activeOption.url}
                alt={activeOption.name}
                className="w-40 h-40 sm:w-48 sm:h-48 rounded-full object-cover ring-4 ring-amber-400/80 shadow-2xl shadow-amber-500/25"
              />
              <span className="absolute bottom-1 right-2 px-2 py-0.5 rounded-full bg-slate-900/90 border border-amber-500/40 text-[10px] font-mono text-amber-300 font-bold">
                1:1 Circle
              </span>
            </div>
            <h4 className="text-sm font-bold text-white mb-1">{activeOption.name}</h4>
            <p className="text-xs text-slate-400 max-w-sm leading-relaxed mb-3">
              {activeOption.desc}
            </p>

            {/* Social Platform Mockup Badges */}
            <div className="w-full grid grid-cols-3 gap-2 py-2 border-t border-slate-800/80 text-[11px]">
              <div className="flex flex-col items-center gap-1">
                <img
                  src={activeOption.url}
                  alt="TikTok"
                  className="w-8 h-8 rounded-full ring-1 ring-amber-400 object-cover"
                />
                <span className="text-[10px] text-slate-300 font-medium">TikTok</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <img
                  src={activeOption.url}
                  alt="Instagram"
                  className="w-8 h-8 rounded-full ring-1 ring-amber-400 object-cover"
                />
                <span className="text-[10px] text-slate-300 font-medium">Instagram</span>
              </div>
              <div className="flex flex-col items-center gap-1">
                <img
                  src={activeOption.url}
                  alt="YouTube"
                  className="w-8 h-8 rounded-full ring-1 ring-amber-400 object-cover"
                />
                <span className="text-[10px] text-slate-300 font-medium">YouTube</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleDownload(activeOption.url, activeOption.filename)}
              className="mt-3 w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 cursor-pointer transition-all"
            >
              <Download className="w-4 h-4" />
              Download JPG to Phone Photos
            </button>
            <p className="text-[10px] text-slate-500 mt-2">
              Tip: You can also tap and hold (long-press) the circle image above and tap <strong className="text-slate-300">"Save Image"</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
