import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CaptionWord,
  OverlayType,
  RenderJob,
  RenderScene,
} from '../types/renderManifest';
import { speakNarration, stopSpeech } from '../utils/speechAudio';
import {
  AlertCircle,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Film,
  Heart,
  Maximize2,
  MessageCircle,
  Mic,
  MoreVertical,
  Music,
  Pause,
  Play,
  RotateCcw,
  Send,
  Share2,
  Smartphone,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';

interface StoryPlayerModalProps {
  job: RenderJob;
  isOpen: boolean;
  onClose: () => void;
  onOpenRender: () => void;
}

export const StoryPlayerModal: React.FC<StoryPlayerModalProps> = ({
  job,
  isOpen,
  onClose,
  onOpenRender,
}) => {
  const { scenes, captions, audio } = job;
  const [isPlaying, setIsPlaying] = useState(true);
  const [currentSceneIndex, setCurrentSceneIndex] = useState(0);
  const [sceneElapsedTime, setSceneElapsedTime] = useState(0);
  const [isMuted, setIsMuted] = useState(false);
  const [showPlatformOverlay, setShowPlatformOverlay] = useState(true);

  const voiceAudioRef = useRef<HTMLAudioElement | null>(null);
  const bgmAudioRef = useRef<HTMLAudioElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const lastTimestampRef = useRef<number | null>(null);

  const totalDurationSec = useMemo(() => {
    return scenes.reduce((sum, s) => sum + s.durationSec, 0);
  }, [scenes]);

  const currentScene = scenes[currentSceneIndex] || scenes[0];

  // Calculate global elapsed time across all scenes
  const globalElapsedSec = useMemo(() => {
    let acc = 0;
    for (let i = 0; i < currentSceneIndex; i++) {
      acc += scenes[i].durationSec;
    }
    return acc + sceneElapsedTime;
  }, [scenes, currentSceneIndex, sceneElapsedTime]);

  // Group caption words into 3-word chunks
  const captionChunks = useMemo(() => {
    if (!captions.words || captions.words.length === 0) return [];
    const chunks: { words: CaptionWord[]; startSec: number; endSec: number }[] = [];
    for (let i = 0; i < captions.words.length; i += 3) {
      const slice = captions.words.slice(i, i + 3);
      chunks.push({
        words: slice,
        startSec: slice[0].startSec,
        endSec: slice[slice.length - 1].endSec + 0.3,
      });
    }
    return chunks;
  }, [captions.words]);

  // Find active caption chunk
  const activeChunk = useMemo(() => {
    return captionChunks.find(
      (c) => globalElapsedSec >= c.startSec - 0.05 && globalElapsedSec <= c.endSec
    );
  }, [captionChunks, globalElapsedSec]);

  // Playback Loop
  useEffect(() => {
    if (!isOpen) {
      setIsPlaying(false);
      stopSpeech();
      if (voiceAudioRef.current) voiceAudioRef.current.pause();
      if (bgmAudioRef.current) bgmAudioRef.current.pause();
      return;
    }

    setIsPlaying(true);
    setCurrentSceneIndex(0);
    setSceneElapsedTime(0);
    lastTimestampRef.current = null;

    stopSpeech();
    const script = captions.words?.map((w) => w.word).join(' ') || job.title;
    speakNarration(script, 1.05);

    if (voiceAudioRef.current) {
      voiceAudioRef.current.currentTime = 0;
      voiceAudioRef.current.play().catch(() => {});
    }
    if (bgmAudioRef.current) {
      bgmAudioRef.current.currentTime = 0;
      bgmAudioRef.current.volume = audio.musicVolume || 0.12;
      bgmAudioRef.current.play().catch(() => {});
    }
  }, [isOpen]);

  // Frame tick animation loop
  useEffect(() => {
    if (!isOpen || !isPlaying) {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      lastTimestampRef.current = null;
      return;
    }

    const tick = (now: number) => {
      if (lastTimestampRef.current !== null) {
        const deltaSec = (now - lastTimestampRef.current) / 1000;
        setSceneElapsedTime((prev) => {
          const next = prev + deltaSec;
          const currentDuration = currentScene.durationSec || 3.0;

          if (next >= currentDuration) {
            // Next scene
            if (currentSceneIndex < scenes.length - 1) {
              setCurrentSceneIndex((idx) => idx + 1);
              return 0;
            } else {
              // Loop back to start
              setCurrentSceneIndex(0);
              if (voiceAudioRef.current) voiceAudioRef.current.currentTime = 0;
              return 0;
            }
          }
          return next;
        });
      }
      lastTimestampRef.current = now;
      animationFrameRef.current = requestAnimationFrame(tick);
    };

    animationFrameRef.current = requestAnimationFrame(tick);

    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    };
  }, [isOpen, isPlaying, currentSceneIndex, currentScene, scenes.length]);

  // Audio mute/unmute sync
  useEffect(() => {
    if (voiceAudioRef.current) voiceAudioRef.current.muted = isMuted;
    if (bgmAudioRef.current) bgmAudioRef.current.muted = isMuted;
  }, [isMuted]);

  if (!isOpen) return null;

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      stopSpeech();
      voiceAudioRef.current?.pause();
      bgmAudioRef.current?.pause();
    } else {
      setIsPlaying(true);
      stopSpeech();
      const script = captions.words?.map((w) => w.word).join(' ') || job.title;
      speakNarration(script, 1.05);
      voiceAudioRef.current?.play().catch(() => {});
      bgmAudioRef.current?.play().catch(() => {});
    }
  };

  const nextScene = () => {
    if (currentSceneIndex < scenes.length - 1) {
      setCurrentSceneIndex((i) => i + 1);
      setSceneElapsedTime(0);
    }
  };

  const prevScene = () => {
    if (currentSceneIndex > 0) {
      setCurrentSceneIndex((i) => i - 1);
      setSceneElapsedTime(0);
    }
  };

  const sceneProgressPercent = Math.min(
    100,
    (sceneElapsedTime / (currentScene.durationSec || 1)) * 100
  );

  // Compute camera motion transform styles based on elapsed ratio
  const sceneProgressRatio = Math.min(1, sceneElapsedTime / (currentScene.durationSec || 1));
  let motionTransform = 'scale(1.0)';

  switch (currentScene.cameraMotion) {
    case 'slow-zoom-in': {
      const scale = 1.0 + sceneProgressRatio * 0.16;
      motionTransform = `scale(${scale.toFixed(4)})`;
      break;
    }
    case 'slow-zoom-out': {
      const scale = 1.16 - sceneProgressRatio * 0.16;
      motionTransform = `scale(${scale.toFixed(4)})`;
      break;
    }
    case 'pan-left': {
      const x = 3 - sceneProgressRatio * 8;
      motionTransform = `scale(1.12) translateX(${x.toFixed(2)}%)`;
      break;
    }
    case 'pan-right': {
      const x = -5 + sceneProgressRatio * 8;
      motionTransform = `scale(1.12) translateX(${x.toFixed(2)}%)`;
      break;
    }
    case 'handheld': {
      const x = Math.sin(sceneElapsedTime * 5) * 8 + Math.sin(sceneElapsedTime * 2.5) * 4;
      const y = Math.cos(sceneElapsedTime * 4.2) * 6 + Math.cos(sceneElapsedTime * 2) * 3;
      const r = Math.sin(sceneElapsedTime * 3) * 0.45;
      motionTransform = `scale(1.06) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${r.toFixed(2)}deg)`;
      break;
    }
    default:
      motionTransform = 'scale(1.0)';
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/90 backdrop-blur-xl animate-in fade-in duration-200">
      {/* Hidden Audio Elements */}
      {audio.voiceoverUrl && (
        <audio
          ref={voiceAudioRef}
          src={audio.voiceoverUrl}
          preload="auto"
        />
      )}
      {audio.backgroundMusicUrl && (
        <audio
          ref={bgmAudioRef}
          src={audio.backgroundMusicUrl}
          preload="auto"
          loop
        />
      )}

      {/* Main Container */}
      <div className="relative flex flex-col items-center max-w-full max-h-[96vh]">
        {/* Top Controls Bar */}
        <div className="w-full max-w-[380px] flex items-center justify-between px-2 mb-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="font-mono font-bold tracking-tight">
              STORY PLAYER (9:16)
            </span>
            <span className="text-[10px] font-mono text-amber-400 bg-amber-500/10 px-1.5 py-0.5 rounded border border-amber-500/20">
              {currentScene.cameraMotion}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setShowPlatformOverlay((v) => !v)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono transition-colors ${
                showPlatformOverlay
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  : 'bg-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              TikTok UI {showPlatformOverlay ? 'ON' : 'OFF'}
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Realistic Smartphone Frame (9:16 vertical) */}
        <div className="relative w-[340px] sm:w-[380px] aspect-[9/16] rounded-[42px] p-3 bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 border-4 border-slate-700/80 shadow-2xl overflow-hidden flex flex-col items-center justify-center">
          {/* Inner Bezel Screen */}
          <div className="relative w-full h-full rounded-[32px] overflow-hidden bg-black select-none">
            {/* 1. Dynamic Island / Top Speaker Notch */}
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 w-28 h-5 bg-black rounded-full z-40 flex items-center justify-end pr-3 border border-slate-800/80">
              <div className="w-2.5 h-2.5 rounded-full bg-slate-950 border border-slate-700 ring-1 ring-blue-500/20" />
            </div>

            {/* 2. Top Segmented Story Progress Bar (Instagram / TikTok style) */}
            <div className="absolute top-10 left-3 right-3 z-40 flex gap-1 items-center">
              {scenes.map((sc, i) => {
                const isPast = i < currentSceneIndex;
                const isCurrent = i === currentSceneIndex;
                const fillWidth = isPast
                  ? '100%'
                  : isCurrent
                  ? `${sceneProgressPercent}%`
                  : '0%';

                return (
                  <div
                    key={sc.id || i}
                    onClick={() => {
                      setCurrentSceneIndex(i);
                      setSceneElapsedTime(0);
                    }}
                    className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden cursor-pointer"
                  >
                    <div
                      className="h-full bg-amber-400 transition-all duration-75"
                      style={{ width: fillWidth }}
                    />
                  </div>
                );
              })}
            </div>

            {/* 3. Media Visual Layer with Camera Motion */}
            <div
              className="absolute inset-0 w-full h-full overflow-hidden"
              style={{
                transform: motionTransform,
                transformOrigin: 'center center',
                transition: currentScene.cameraMotion === 'handheld' ? 'none' : 'transform 0.08s linear',
              }}
            >
              {currentScene.mediaType === 'video' ? (
                <video
                  src={currentScene.mediaUrl}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={currentScene.mediaUrl}
                  alt={currentScene.promptNotes || 'Scene'}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            {/* 4. Atmospheric Overlay Layer */}
            {currentScene.overlay === 'dust' && (
              <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-70">
                <div className="relative w-full h-full">
                  {Array.from({ length: 14 }).map((_, i) => (
                    <div
                      key={i}
                      style={{
                        position: 'absolute',
                        left: `${(i * 17) % 90 + 5}%`,
                        top: `${(100 - ((sceneElapsedTime * 25 + i * 35) % 120))}%`,
                        width: `${3 + (i % 4) * 2}px`,
                        height: `${3 + (i % 4) * 2}px`,
                        borderRadius: '50%',
                        backgroundColor: '#fef08a',
                        boxShadow: '0 0 10px #f59e0b',
                        filter: 'blur(0.8px)',
                      }}
                    />
                  ))}
                </div>
              </div>
            )}

            {(currentScene.overlay === 'rain' || currentScene.overlay === 'rain-snow') && (
              <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-65">
                {Array.from({ length: 22 }).map((_, i) => (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      left: `${(i * 4.5) % 100}%`,
                      top: `${((sceneElapsedTime * 180 + i * 50) % 140) - 20}%`,
                      width: '1.5px',
                      height: '24px',
                      background: 'linear-gradient(to bottom, rgba(255,255,255,0), rgba(200,230,255,0.7))',
                      transform: 'rotate(-12deg)',
                    }}
                  />
                ))}
              </div>
            )}

            {currentScene.overlay === 'film-grain' && (
              <div className="absolute inset-0 pointer-events-none mix-blend-overlay opacity-25 bg-[radial-gradient(#fff_1px,transparent_1px)] [background-size:12px_12px]" />
            )}

            {currentScene.overlay === 'light-leaks' && (
              <div className="absolute inset-0 pointer-events-none mix-blend-screen opacity-60 bg-gradient-to-tr from-amber-500/30 via-transparent to-purple-500/30" />
            )}

            {/* Vignette Shadow */}
            <div className="absolute inset-0 pointer-events-none shadow-[inset_0_0_90px_rgba(0,0,0,0.7)]" />

            {/* 5. Mock TikTok / Instagram Reels UI Overlay */}
            {showPlatformOverlay && (
              <div className="absolute inset-0 pointer-events-none z-30 flex flex-col justify-between p-4 pt-16">
                {/* Right Action Rail (Heart, Comment, Share, Sound Disc) */}
                <div className="self-end flex flex-col items-center gap-4 mt-auto mb-20 pointer-events-auto">
                  <button className="flex flex-col items-center text-white/90 hover:text-white">
                    <div className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                      <Heart className="w-5 h-5 fill-rose-500 text-rose-500" />
                    </div>
                    <span className="text-[10px] font-bold mt-1">42.8K</span>
                  </button>

                  <button className="flex flex-col items-center text-white/90 hover:text-white">
                    <div className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                      <MessageCircle className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold mt-1">892</span>
                  </button>

                  <button className="flex flex-col items-center text-white/90 hover:text-white">
                    <div className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md flex items-center justify-center">
                      <Share2 className="w-5 h-5" />
                    </div>
                    <span className="text-[10px] font-bold mt-1">Share</span>
                  </button>

                  <div className="w-9 h-9 rounded-full bg-slate-900 border-2 border-white/60 flex items-center justify-center animate-spin [animation-duration:6s]">
                    <Music className="w-4 h-4 text-amber-400" />
                  </div>
                </div>

                {/* Bottom Username & Sound Marquee */}
                <div className="pointer-events-auto flex flex-col gap-1 text-white">
                  <div className="font-bold text-xs flex items-center gap-1.5 drop-shadow">
                    @loopreel_studio
                    <span className="w-3 h-3 rounded-full bg-amber-400 text-slate-950 font-bold text-[8px] flex items-center justify-center">
                      ✓
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-200 line-clamp-1 drop-shadow">
                    {job.title}
                  </p>
                  <div className="flex items-center gap-1 text-[10px] text-slate-300 font-mono">
                    <Music className="w-3 h-3 text-amber-400" />
                    <span>Original Narration • Ducked Phonk Beat</span>
                  </div>
                </div>
              </div>
            )}

            {/* 6. Dynamic Kinetic Captions in 9:16 Safe Zone (Above TikTok Bottom Bar) */}
            {activeChunk && (
              <div className="absolute bottom-28 left-4 right-14 z-40 flex flex-wrap items-center justify-center gap-3 text-center pointer-events-none">
                <div className="inline-flex flex-wrap items-center justify-center gap-3 px-4 py-2 bg-black/65 backdrop-blur-md rounded-2xl border border-white/10 shadow-2xl">
                  {activeChunk.words.map((w, idx) => {
                    const isActive =
                      globalElapsedSec >= w.startSec && globalElapsedSec < w.endSec;
                    return (
                      <span
                        key={idx}
                        className={`font-black uppercase tracking-wider text-sm transition-all duration-100 mx-2 inline-block ${
                          isActive
                            ? 'text-amber-400 scale-110 drop-shadow-[0_0_12px_rgba(251,191,36,0.9)]'
                            : 'text-white/90'
                        }`}
                        style={{
                          WebkitTextStroke: '2px black',
                          paintOrder: 'stroke fill',
                        }}
                      >
                        {w.word}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Center Tap-to-Pause Overlay */}
            <div
              onClick={togglePlay}
              className="absolute inset-0 z-20 cursor-pointer flex items-center justify-center"
            >
              {!isPlaying && (
                <div className="p-4 rounded-full bg-black/60 backdrop-blur-md text-amber-400 border border-white/20 shadow-2xl animate-in zoom-in-75 duration-150">
                  <Play className="w-8 h-8 fill-current ml-1" />
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Player Bottom Bar Controls */}
        <div className="w-full max-w-[380px] mt-3 flex items-center justify-between gap-2 px-2 text-xs">
          <div className="flex items-center gap-1">
            <button
              onClick={prevScene}
              disabled={currentSceneIndex === 0}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={togglePlay}
              className="p-1.5 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold flex items-center gap-1 cursor-pointer"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>
            <button
              onClick={nextScene}
              disabled={currentSceneIndex === scenes.length - 1}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              onClick={() => setIsMuted((m) => !m)}
              className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white cursor-pointer ml-1"
            >
              {isMuted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
            </button>
          </div>

          <button
            onClick={() => {
              onClose();
              onOpenRender();
            }}
            className="px-3.5 py-1.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black rounded-xl text-xs flex items-center gap-1.5 shadow-md cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 fill-current" />
            Render MP4
          </button>
        </div>
      </div>
    </div>
  );
};
