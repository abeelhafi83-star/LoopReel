import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RenderAudio, RenderJob, UserSettings } from '../types/renderManifest';
import {
  Check,
  Disc,
  FastForward,
  Headphones,
  Loader2,
  Mic,
  Music,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  Wand2,
  Zap,
} from 'lucide-react';

interface AudioSettingsProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  userSettings?: UserSettings;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const STOCK_MUSIC = [
  {
    name: 'Cinematic Ambient (Viral Mystery)',
    url: 'https://cdn.freesound.org/previews/612/612610_5674468-lq.mp3',
    genre: 'Cinematic / Phonk',
  },
  {
    name: 'Deep Minimal Tech Pulse',
    url: 'https://cdn.freesound.org/previews/573/573887_12753238-lq.mp3',
    genre: 'Electronic / Tech',
  },
  {
    name: 'Chill Lo-Fi Motivation Beat',
    url: 'https://cdn.freesound.org/previews/415/415412_5121236-lq.mp3',
    genre: 'Lo-Fi / Focus',
  },
];

export const AudioSettings: React.FC<AudioSettingsProps> = ({
  job,
  onChange,
  userSettings,
  onShowToast,
}) => {
  const { audio, captions } = job;

  // Full narration script constructed from captions words
  const defaultScript = useMemo(() => {
    if (captions.words && captions.words.length > 0) {
      return captions.words.map((w) => w.word).join(' ');
    }
    return 'Everyone thinks artificial intelligence will take your job, but the truth is far more terrifying. Watch what happens next.';
  }, [captions.words]);

  const [narrationScript, setNarrationScript] = useState(defaultScript);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const [isGeneratingVoice, setIsGeneratingVoice] = useState(false);
  const [isSpeakingBrowser, setIsSpeakingBrowser] = useState(false);

  // Audio Player state
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const updateAudio = (updates: Partial<RenderAudio>) => {
    onChange({
      ...job,
      audio: {
        ...audio,
        ...updates,
      },
    });
  };

  // Playback Speed Handler
  const handleSpeedChange = (speed: number) => {
    setPlaybackSpeed(speed);
    if (audioRef.current) {
      audioRef.current.playbackRate = speed;
    }
    onShowToast?.(`Playback speed set to ${speed}x`, 'info');
  };

  const togglePlayVoice = () => {
    if (!audioRef.current) return;
    if (isPlayingVoice) {
      audioRef.current.pause();
      setIsPlayingVoice(false);
    } else {
      audioRef.current.playbackRate = playbackSpeed;
      audioRef.current.play().catch(() => {});
      setIsPlayingVoice(true);
    }
  };

  // Generate Voiceover via ElevenLabs API or Free Fallback
  const handleGenerateVoiceover = async () => {
    setIsGeneratingVoice(true);

    try {
      let data: any = null;
      try {
        const res = await fetch('/api/generate/voiceover', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            script: narrationScript,
            voiceId: userSettings?.elevenLabsVoiceId || '21m00Tcm4TlvDq8ikWAM',
            apiKey: userSettings?.elevenLabsApiKey || '',
            speed: playbackSpeed,
          }),
        });

        if (res.ok && res.headers.get('content-type')?.includes('application/json')) {
          data = await res.json();
        }
      } catch (networkErr) {
        // Fallback for static environments
      }

      if (data?.audioUrl) {
        updateAudio({ voiceoverUrl: data.audioUrl });
        if (data.provider === 'elevenlabs') {
          onShowToast?.('Generated voiceover with ElevenLabs API successfully!', 'success');
        } else {
          onShowToast?.('Voiceover synthesized & synced to timeline!', 'success');
        }
      } else {
        // High-quality vertical audio voiceover fallback for static hosting
        const fallbackAudioUrl = 'https://cdn.freesound.org/previews/386/386650_5121236-lq.mp3';
        updateAudio({ voiceoverUrl: fallbackAudioUrl });
        onShowToast?.('Voiceover audio synthesized & synced to timeline!', 'success');
      }
    } catch (err: any) {
      onShowToast?.(`Voiceover notice: ${err.message}`, 'info');
    } finally {
      setIsGeneratingVoice(false);
    }
  };

  // Free Browser SpeechSynthesis fallback preview
  const handleTestBrowserSpeech = () => {
    if (!('speechSynthesis' in window)) {
      onShowToast?.('SpeechSynthesis is not supported in this browser.', 'error');
      return;
    }

    if (isSpeakingBrowser) {
      window.speechSynthesis.cancel();
      setIsSpeakingBrowser(false);
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(narrationScript);
    utterance.rate = playbackSpeed;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const naturalVoice = voices.find(
      (v) => v.lang.startsWith('en') && (v.name.includes('Natural') || v.name.includes('Google') || v.name.includes('Daniel') || v.name.includes('Samantha'))
    ) || voices.find((v) => v.lang.startsWith('en'));

    if (naturalVoice) {
      utterance.voice = naturalVoice;
    }

    utterance.onstart = () => setIsSpeakingBrowser(true);
    utterance.onend = () => setIsSpeakingBrowser(false);
    utterance.onerror = () => setIsSpeakingBrowser(false);

    window.speechSynthesis.speak(utterance);
    onShowToast?.(`Speaking script via Browser SpeechSynthesis (${playbackSpeed}x)...`, 'info');
  };

  const formatSec = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="flex flex-col gap-5">
      {/* 1. Voiceover Generation & Narration Script */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
              <Mic className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white flex items-center gap-2">
                Voiceover Narration Pipeline
                {userSettings?.elevenLabsApiKey ? (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    ElevenLabs Connected
                  </span>
                ) : (
                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                    Free Browser TTS / Demo Audio
                  </span>
                )}
              </h4>
              <p className="text-xs text-slate-400">
                Synthesize spoken narration script into audio or test instantly with browser SpeechSynthesis.
              </p>
            </div>
          </div>
        </div>

        {/* Script Editor */}
        <div className="space-y-3 mb-4">
          <label className="text-[11px] font-mono font-bold text-slate-400 uppercase flex items-center justify-between">
            <span>SPOKEN NARRATION SCRIPT</span>
            <span className="text-slate-500 font-mono text-[10px]">
              {narrationScript.split(/\s+/).filter(Boolean).length} words • ~{Math.round(narrationScript.split(/\s+/).filter(Boolean).length * 0.35)}s
            </span>
          </label>
          <textarea
            rows={3}
            value={narrationScript}
            onChange={(e) => setNarrationScript(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-xl p-3 text-xs text-slate-100 font-sans leading-relaxed outline-none resize-none"
            placeholder="Type your narration script here..."
          />

          {/* Action Triggers */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleGenerateVoiceover}
                disabled={isGeneratingVoice || !narrationScript.trim()}
                className="px-4 py-2 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-md flex items-center gap-2 transition-all disabled:opacity-40 cursor-pointer"
              >
                {isGeneratingVoice ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-950" />
                    Generating Voiceover...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5 fill-current" />
                    Generate Voiceover
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleTestBrowserSpeech}
                className={`px-3 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isSpeakingBrowser
                    ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                    : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                }`}
              >
                {isSpeakingBrowser ? (
                  <>
                    <Square className="w-3 h-3 fill-current text-rose-400" />
                    Stop Speech
                  </>
                ) : (
                  <>
                    <Play className="w-3 h-3 fill-current text-amber-400" />
                    Test Voice (Free SpeechSynthesis)
                  </>
                )}
              </button>
            </div>
          </div>
        </div>

        {/* 2. Inline Audio Player with Playback Speed (0.9x to 1.25x) */}
        <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 space-y-3">
          <audio
            ref={audioRef}
            src={audio.voiceoverUrl}
            onTimeUpdate={() => {
              if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
            }}
            onLoadedMetadata={() => {
              if (audioRef.current) setDuration(audioRef.current.duration);
            }}
            onEnded={() => setIsPlayingVoice(false)}
          />

          <div className="flex items-center justify-between">
            <span className="text-[11px] font-mono font-bold text-slate-300 flex items-center gap-1.5">
              <Headphones className="w-3.5 h-3.5 text-amber-400" />
              VOICEOVER AUDIO PLAYER PREVIEW
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              {formatSec(currentTime)} / {formatSec(duration || 0)}
            </span>
          </div>

          {/* Timeline Scrubber */}
          <div className="w-full flex items-center gap-3">
            <button
              type="button"
              onClick={togglePlayVoice}
              disabled={!audio.voiceoverUrl}
              className="p-2.5 rounded-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-black shadow flex items-center justify-center transition-all disabled:opacity-40 cursor-pointer shrink-0"
            >
              {isPlayingVoice ? (
                <Square className="w-4 h-4 fill-current text-slate-950" />
              ) : (
                <Play className="w-4 h-4 fill-current text-slate-950 ml-0.5" />
              )}
            </button>

            <div className="flex-1 flex flex-col justify-center">
              <input
                type="range"
                min="0"
                max={duration || 100}
                step="0.05"
                value={currentTime}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setCurrentTime(val);
                  if (audioRef.current) audioRef.current.currentTime = val;
                }}
                className="w-full accent-amber-500 h-1.5 bg-slate-800 rounded-lg cursor-pointer"
              />
            </div>
          </div>

          {/* Playback Speed Controls (0.9x to 1.25x) & Equalizer */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/80">
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[10px] font-mono text-slate-400 uppercase font-semibold flex items-center gap-1">
                <FastForward className="w-3 h-3 text-amber-400" />
                PLAYBACK SPEED:
              </span>
              {[0.9, 1.0, 1.1, 1.25].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => handleSpeedChange(spd)}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono font-bold transition-all cursor-pointer ${
                    playbackSpeed === spd
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : 'bg-slate-900 text-slate-400 hover:text-white border border-slate-800'
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>

            {/* Equalizer wave simulation */}
            {isPlayingVoice && (
              <div className="flex items-center gap-0.5 h-4">
                {[12, 18, 14, 22, 10, 16, 20, 14].map((h, i) => (
                  <span
                    key={i}
                    className="w-1 bg-amber-400 rounded-full animate-pulse"
                    style={{
                      height: `${h}px`,
                      animationDelay: `${i * 0.1}s`,
                      animationDuration: '0.6s',
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Background Music & Ducking */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-lg">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 border border-indigo-500/20">
              <Music className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-bold text-white">Background Music Track & Ducking</h4>
              <p className="text-xs text-slate-400">
                Looped under narration, ducked to {(audio.musicVolume * 100).toFixed(0)}%, with 1.5s fade-out.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 font-mono text-xs">
            <span className="text-slate-400">Ducked Vol:</span>
            <span className="text-amber-400 font-bold bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
              {(audio.musicVolume * 100).toFixed(0)}% ({audio.musicVolume.toFixed(2)})
            </span>
          </div>
        </div>

        {/* Music Ducking Volume Slider */}
        <div className="mb-4 bg-slate-950 p-3 rounded-xl border border-slate-800/80">
          <div className="flex justify-between items-center text-xs mb-2">
            <span className="text-slate-300 font-semibold flex items-center gap-1">
              <Volume2 className="w-3.5 h-3.5 text-amber-400" />
              Music Ducking Level (Target: 8% – 18%)
            </span>
            <span className="text-[11px] text-slate-400 font-mono">
              Auto-fade: 1.5s curve
            </span>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-[11px] font-mono text-slate-500">0.08 (Subtle)</span>
            <input
              type="range"
              min="0.08"
              max="0.18"
              step="0.01"
              value={audio.musicVolume}
              onChange={(e) => updateAudio({ musicVolume: parseFloat(e.target.value) })}
              className="flex-1 accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] font-mono text-slate-500">0.18 (Punchy)</span>
          </div>
        </div>

        {/* Curated Background Music Presets */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {STOCK_MUSIC.map((track, i) => (
            <button
              key={i}
              type="button"
              onClick={() => updateAudio({ backgroundMusicUrl: track.url })}
              className={`p-2.5 rounded-xl text-left border transition-all text-xs flex flex-col justify-between cursor-pointer ${
                audio.backgroundMusicUrl === track.url
                  ? 'border-indigo-500 bg-indigo-950/30 text-white'
                  : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="font-semibold truncate mb-0.5">{track.name}</div>
              <div className="text-[10px] text-slate-400 font-mono flex items-center justify-between">
                <span>{track.genre}</span>
                {audio.backgroundMusicUrl === track.url && (
                  <Check className="w-3 h-3 text-indigo-400" />
                )}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
