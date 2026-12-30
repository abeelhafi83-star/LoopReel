import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RenderJob } from '../types/renderManifest';
import { speakNarration, stopSpeech } from '../utils/speechAudio';
import { stripInternalPromptLeak } from '../data/templatePacks';
import { ChevronLeft, ChevronRight, Film, Pause, Play, Volume2, VolumeX, X } from 'lucide-react';

interface StoryPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  job: RenderJob;
}

export const StoryPlayerModal: React.FC<StoryPlayerModalProps> = ({ isOpen, onClose, job }) => {
  const [sceneIdx, setSceneIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [imgError, setImgError] = useState(false);
  const [retryCount, setRetryCount] = useState(0);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasRealVoiceover = Boolean(
    job.audio?.voiceoverUrl &&
      (job.audio.voiceoverUrl.startsWith('/api/renders/') ||
        job.audio.voiceoverUrl.startsWith('data:audio/'))
  );

  const fullScript = useMemo(() => {
    if (job.captions?.words?.length) {
      return job.captions.words.map((w) => w.word).join(' ');
    }
    return job.description || job.title;
  }, [job]);

  useEffect(() => {
    if (!isOpen) {
      stopSpeech();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      }
      setIsPlaying(false);
      setSceneIdx(0);
    }
  }, [isOpen]);

  useEffect(() => {
    setImgError(false);
    setRetryCount(0);
  }, [sceneIdx, job.jobId]);

  useEffect(() => {
    if (!isOpen || !isPlaying) return;
    const current = job.scenes[sceneIdx];
    const ms = Math.max(1500, (current?.durationSec || 4) * 1000);
    const timer = setTimeout(() => {
      if (sceneIdx < job.scenes.length - 1) {
        setSceneIdx((prev) => prev + 1);
      } else {
        setIsPlaying(false);
        stopSpeech();
      }
    }, ms);
    return () => clearTimeout(timer);
  }, [isOpen, isPlaying, sceneIdx, job.scenes]);

  if (!isOpen) return null;

  const currentScene = job.scenes[sceneIdx] || job.scenes[0];

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      audioRef.current?.pause();
      return;
    }

    setIsPlaying(true);
    if (isMuted) return;

    if (hasRealVoiceover && audioRef.current) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {
        speakNarration(fullScript, 1.0);
      });
    } else {
      // Only fall back to browser speech synthesis when no real WAV voiceover exists
      speakNarration(fullScript, 1.0);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-4">
      {hasRealVoiceover && (
        <audio ref={audioRef} src={job.audio.voiceoverUrl} muted={isMuted} />
      )}

      <div className="relative w-full max-w-[360px] flex flex-col items-center gap-3">
        <div className="w-full flex items-center justify-between text-xs text-slate-300">
          <span className="font-bold truncate pr-2">{job.title}</span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 hover:bg-slate-800 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 9:16 Cinema Frame */}
        <div className="w-full aspect-[9/16] rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 relative shadow-2xl flex items-center justify-center">
          {/* Progress bars at top */}
          <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
            {job.scenes.map((sc, idx) => (
              <div key={sc.id || idx} className="h-1 flex-1 rounded-full bg-white/25 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    idx <= sceneIdx ? 'bg-amber-400 w-full' : 'w-0'
                  }`}
                />
              </div>
            ))}
          </div>

          {!currentScene?.mediaUrl || imgError ? (
            <div className="w-full h-full bg-gradient-to-b from-[#0B0D14] via-[#141724] to-[#0B0D14] p-6 text-center flex flex-col items-center justify-center gap-3">
              <Film className="w-10 h-10 text-purple-400/70" />
              <div className="text-xs font-mono text-purple-300 font-bold tracking-wider">
                SCENE {sceneIdx + 1} / {job.scenes.length}
              </div>
              <p className="text-xs text-slate-200 leading-relaxed">
                {stripInternalPromptLeak(currentScene?.promptNotes) ||
                  'Scene visual ready to generate.'}
              </p>
            </div>
          ) : currentScene.mediaType === 'video' &&
            (currentScene.mediaUrl.endsWith('.mp4') ||
              currentScene.mediaUrl.includes('/api/renders/clip_')) ? (
            <video
              src={currentScene.mediaUrl}
              autoPlay
              loop
              muted
              playsInline
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <img
              key={`${currentScene.mediaUrl}-${retryCount}`}
              src={
                retryCount === 1 &&
                !currentScene.mediaUrl.startsWith('data:') &&
                !currentScene.mediaUrl.startsWith('blob:')
                  ? `${currentScene.mediaUrl}${currentScene.mediaUrl.includes('?') ? '&' : '?'}lr_retry=1`
                  : currentScene.mediaUrl
              }
              alt={`Scene ${sceneIdx + 1}`}
              onError={() => {
                if (retryCount < 1) {
                  setRetryCount(1);
                } else {
                  setImgError(true);
                }
              }}
              className="w-full h-full object-cover"
            />
          )}

          {/* Scene caption overlay (no black background box) */}
          {stripInternalPromptLeak(currentScene?.promptNotes) && (
            <div className="pointer-events-none absolute bottom-4 left-3 right-3 z-20 px-2 text-center">
              <div
                className="text-[10px] font-mono text-purple-200 font-bold mb-1 uppercase tracking-wider"
                style={{ textShadow: '0 2px 6px rgba(0,0,0,0.95)' }}
              >
                SCENE {sceneIdx + 1} OF {job.scenes.length} • {currentScene?.durationSec.toFixed(1)}s
              </div>
              <p
                className="text-sm font-black uppercase tracking-wide text-white line-clamp-3 leading-snug"
                style={{
                  textShadow: '0 2px 6px rgba(0,0,0,0.95), 0 0 12px rgba(0,0,0,0.8)',
                }}
              >
                {stripInternalPromptLeak(currentScene?.promptNotes)}
              </p>
            </div>
          )}
        </div>

        {/* Transport Controls */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSceneIdx((p) => Math.max(0, p - 1))}
            disabled={sceneIdx === 0}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 disabled:opacity-30 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleTogglePlay}
            className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
          >
            {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
            {isPlaying ? 'Pause Story' : 'Play Story'}
          </button>
          <button
            type="button"
            onClick={() => setSceneIdx((p) => Math.min(job.scenes.length - 1, p + 1))}
            disabled={sceneIdx >= job.scenes.length - 1}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 disabled:opacity-30 cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const next = !isMuted;
              setIsMuted(next);
              if (next) stopSpeech();
            }}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200 cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </div>
  );
};
