import React, { useEffect, useRef, useState } from 'react';
import { Player, PlayerRef } from '@remotion/player';
import { FacelessVideo } from '../remotion/FacelessVideo';
import { AudioSettings } from './components/AudioSettings';
import { AutoPostModal } from './components/AutoPostModal';
import { CaptionsEditor } from './components/CaptionsEditor';
import { DraftsManagerModal } from './components/DraftsManagerModal';
import { FFmpegModal } from './components/FFmpegModal';
import { ManifestInspectorModal } from './components/ManifestInspectorModal';
import { PresetsModal } from './components/PresetsModal';
import { RenderModal } from './components/RenderModal';
import {
  calculateEstimatedVideoCost,
  ReviewQueue,
} from './components/ReviewQueue';
import { AnalyticsLoop } from './components/AnalyticsLoop';
import {
  DEFAULT_SETTINGS,
  loadSettingsFromStorage,
  saveSettingsToStorage,
  SettingsConnections,
} from './components/SettingsConnections';
import { StorageSettings } from './components/StorageSettings';
import { StoryPlayerModal } from './components/StoryPlayerModal';
import { loadActiveDraft, saveDraft } from './data/draftsStorage';
import { PRESET_JOBS } from './data/samplePresets';
import { RenderJob, UserSettings } from './types/renderManifest';
import { speakNarration, stopSpeech } from './utils/speechAudio';
import {
  AlertCircle,
  Camera,
  CheckCircle2,
  Clock,
  Code2,
  Coins,
  Cpu,
  DollarSign,
  Download,
  Eye,
  FileJson,
  Film,
  Flame,
  FolderOpen,
  Globe,
  Info,
  Layers,
  Link2,
  Mic,
  Music,
  Play,
  RotateCcw,
  Save,
  Send,
  Settings,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Terminal,
  TrendingUp,
  Type,
  Video,
  Volume2,
  X,
  Zap,
} from 'lucide-react';

interface ToastItem {
  id: string;
  message: string;
  type: 'success' | 'error' | 'info';
  timestamp: string;
}

export default function App() {
  // Try loading active draft or fallback to first preset
  const [job, setJob] = useState<RenderJob>(() => {
    const active = loadActiveDraft();
    return active ? active.job : PRESET_JOBS[0];
  });

  const [activeTab, setActiveTab] = useState<'queue' | 'audio' | 'captions' | 'analytics' | 'storage' | 'settings'>('queue');
  const [showSafeZoneGuides, setShowSafeZoneGuides] = useState(true);

  // User Settings (stored in localStorage)
  const [userSettings, setUserSettings] = useState<UserSettings>(() => loadSettingsFromStorage());

  // Toasts
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(5)}`;
    const newToast: ToastItem = {
      id,
      message,
      type,
      timestamp: new Date().toLocaleTimeString(),
    };
    setToasts((prev) => [...prev, newToast]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  };

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Modals state
  const [isRenderModalOpen, setIsRenderModalOpen] = useState(false);
  const [isFFmpegModalOpen, setIsFFmpegModalOpen] = useState(false);
  const [isManifestModalOpen, setIsManifestModalOpen] = useState(false);
  const [isPresetsModalOpen, setIsPresetsModalOpen] = useState(false);
  const [isStoryPlayerOpen, setIsStoryPlayerOpen] = useState(false);
  const [isDraftsModalOpen, setIsDraftsModalOpen] = useState(false);

  const [autoPostData, setAutoPostData] = useState<{ videoUrl: string; coverUrl: string } | null>(
    null
  );

  const playerRef = useRef<PlayerRef>(null);
  const [currentPlaybackSec, setCurrentPlaybackSec] = useState(0);

  // Auto-save draft debounced
  useEffect(() => {
    const timer = setTimeout(() => {
      saveDraft(job, job.title);
    }, 1500);
    return () => clearTimeout(timer);
  }, [job]);

  // Calculate duration & frames
  const totalDurationSec = job.scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const totalFrames = Math.max(1, Math.round(totalDurationSec * job.fps));

  // Live Estimated Cost Calculation
  const costInfo = calculateEstimatedVideoCost(job.scenes);

  // Jump to specific scene in Remotion player
  const handleJumpToScene = (sceneIndex: number) => {
    let accSec = 0;
    for (let i = 0; i < sceneIndex; i++) {
      accSec += job.scenes[i].durationSec;
    }
    const frame = Math.round(accSec * job.fps);
    if (playerRef.current) {
      playerRef.current.seekTo(frame);
    }
  };

  // Synchronize Live Remotion Monitor (9:16) Play/Pause with SpeechSynthesis
  useEffect(() => {
    let cleanupListeners: (() => void) | null = null;

    const setupPlayerEvents = () => {
      const player = playerRef.current;
      if (!player) return;

      const scriptText =
        job.captions.words && job.captions.words.length > 0
          ? job.captions.words.map((w) => w.word).join(' ')
          : job.title || 'Welcome to LoopReel Studio';

      const onPlay = () => {
        stopSpeech();
        speakNarration(scriptText, 1.05);
      };

      const onPause = () => {
        stopSpeech();
      };

      const onSeeked = () => {
        stopSpeech();
      };

      const onEnded = () => {
        stopSpeech();
      };

      player.addEventListener('play', onPlay);
      player.addEventListener('pause', onPause);
      player.addEventListener('seeked', onSeeked);
      player.addEventListener('ended', onEnded);

      cleanupListeners = () => {
        player.removeEventListener('play', onPlay);
        player.removeEventListener('pause', onPause);
        player.removeEventListener('seeked', onSeeked);
        player.removeEventListener('ended', onEnded);
        stopSpeech();
      };
    };

    setupPlayerEvents();
    const timeout = setTimeout(setupPlayerEvents, 300);

    return () => {
      clearTimeout(timeout);
      cleanupListeners?.();
      stopSpeech();
    };
  }, [job]);

  const openAutoPostFromRender = (videoUrl: string, coverUrl: string) => {
    setAutoPostData({ videoUrl, coverUrl });
  };

  const openPublishDraftsDirectly = () => {
    setAutoPostData({
      videoUrl: 'https://pub-r2.viralloop.studio/renders/video_916_draft.mp4',
      coverUrl: job.scenes[0]?.mediaUrl || 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe',
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-amber-500/30 selection:text-amber-200 overflow-x-hidden max-w-[100vw] w-full">
      {/* Top Application Header */}
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur-md sticky top-0 z-40 overflow-x-hidden w-full">
        <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4 overflow-x-hidden">
          {/* Logo & Branding */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 flex items-center justify-center shadow-lg shadow-amber-500/20 text-slate-950 font-black">
              <Film className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-black tracking-tight text-white flex items-center gap-1.5">
                  LoopReel <span className="text-amber-400">Studio</span>
                </h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 font-bold uppercase tracking-wider">
                  Live Visual & Voice Pipeline
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                AI Scene Imagery • ElevenLabs TTS • 9:16 Phone Frame Player • Auto-Publishing
              </p>
            </div>
          </div>

          {/* Center: Live "Estimated Cost per Video" Badge */}
          <div
            title={costInfo.breakdown}
            className="hidden md:flex items-center gap-3 px-3 py-1.5 rounded-xl bg-slate-950/80 border border-slate-800 shadow-sm"
          >
            <div className="flex items-center gap-1.5">
              <Coins className="w-4 h-4 text-emerald-400" />
              <span className="text-[11px] font-mono text-slate-400 font-bold">EST. COST:</span>
              <span className="text-xs font-black font-mono text-emerald-400">
                ${costInfo.totalCost.toFixed(2)}
              </span>
            </div>
            <div className="h-4 w-px bg-slate-800" />
            <div className="text-[10px] font-mono text-slate-400 flex items-center gap-1.5">
              <span className="px-1.5 py-0.2 rounded bg-purple-950/60 text-purple-300 border border-purple-800/40">
                {costInfo.aiVideoCount} AI Video ({costInfo.aiVideoCount * 5}s)
              </span>
              <span className="px-1.5 py-0.2 rounded bg-slate-900 text-slate-300 border border-slate-800">
                {costInfo.imageCount} Static
              </span>
            </div>
          </div>

          {/* Quick Header Navigation & Action CTAs */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Drafts Modal Button */}
            <button
              onClick={() => setIsDraftsModalOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors flex items-center gap-1.5 cursor-pointer"
              title="Open My Drafts Manager"
            >
              <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
              <span>My Drafts</span>
            </button>

            {/* Preview Full Story Button */}
            <button
              onClick={() => setIsStoryPlayerOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-950/60 hover:bg-indigo-900/60 text-indigo-300 border border-indigo-500/40 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
              <span className="hidden sm:inline">Preview Full Story</span>
            </button>

            {/* Presets */}
            <button
              onClick={() => setIsPresetsModalOpen(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700/80 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Flame className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Presets</span>
            </button>

            {/* Publish Drafts */}
            <button
              onClick={openPublishDraftsDirectly}
              className="px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-500/40 transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden sm:inline">Publish</span>
            </button>

            {/* Primary Action Button: Render Final 9:16 MP4 */}
            <button
              onClick={() => setIsRenderModalOpen(true)}
              className="px-3.5 sm:px-4 py-2 rounded-xl text-xs font-black bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 transition-all shadow-md shadow-amber-500/20 flex items-center gap-1.5 cursor-pointer ml-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-slate-950 fill-current" />
              Render 9:16 MP4
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto p-3 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start overflow-x-hidden">
        {/* Left Column (7 cols): Studio Controls & Review Queue */}
        <div className="lg:col-span-7 flex flex-col gap-4">
          {/* Job Title & Specs Bar */}
          <div className="p-4 bg-slate-900 border border-slate-800 rounded-2xl flex flex-col gap-2 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono text-slate-400 uppercase tracking-wider font-bold">
                ACTIVE STORY PROJECT: {job.jobId}
              </span>
              <div className="flex items-center gap-2 text-[10px] font-mono text-slate-400">
                <span className="text-amber-400 font-bold">1080x1920 (9:16)</span>
                <span>•</span>
                <span>30 FPS</span>
                <span>•</span>
                <span className="text-emerald-400 font-bold font-mono">
                  ${costInfo.totalCost.toFixed(2)} Est. Cost
                </span>
              </div>
            </div>
            <input
              type="text"
              value={job.title}
              onChange={(e) => setJob({ ...job, title: e.target.value })}
              className="text-lg font-bold text-white bg-transparent border-b border-transparent hover:border-slate-800 focus:border-amber-400 outline-none pb-0.5"
              placeholder="Enter viral video title..."
            />
          </div>

          {/* Module Tabs Navigation */}
          <div className="flex flex-wrap items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 text-xs shadow-sm">
            <button
              onClick={() => setActiveTab('queue')}
              className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'queue'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              Review Queue ({job.scenes.length})
            </button>

            <button
              onClick={() => setActiveTab('audio')}
              className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'audio'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Volume2 className="w-3.5 h-3.5" />
              Voiceover & Audio
            </button>

            <button
              onClick={() => setActiveTab('captions')}
              className={`flex-1 min-w-[110px] py-2 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'captions'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              Kinetic Captions
            </button>

            <button
              onClick={() => setActiveTab('analytics')}
              className={`flex-1 min-w-[125px] py-2 px-2.5 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'analytics'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              Analytics & Loop
            </button>

            <button
              onClick={() => setActiveTab('settings')}
              className={`flex-1 min-w-[120px] py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings & Connections
            </button>

            <button
              onClick={() => setActiveTab('storage')}
              className={`py-2 px-3 rounded-lg font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === 'storage'
                  ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Storage
            </button>
          </div>

          {/* Tab Views */}
          <div className="transition-all">
            {activeTab === 'queue' && (
              <ReviewQueue
                job={job}
                onChange={setJob}
                onSelectSceneForPreview={handleJumpToScene}
                userSettings={userSettings}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'audio' && (
              <AudioSettings
                job={job}
                onChange={setJob}
                userSettings={userSettings}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'captions' && (
              <CaptionsEditor
                job={job}
                onChange={setJob}
                currentTimeSec={currentPlaybackSec}
              />
            )}

            {activeTab === 'analytics' && (
              <AnalyticsLoop
                currentJob={job}
                onLoadWinningIdea={(newJob) => {
                  setJob(newJob);
                  setActiveTab('queue');
                  showToast(`Loaded winning idea: "${newJob.title}" into Review Queue!`, 'success');
                }}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'settings' && (
              <SettingsConnections
                settings={userSettings}
                onUpdateSettings={(newSettings) => {
                  setUserSettings(newSettings);
                  setJob((prev) => ({ ...prev, webhookUrl: newSettings.webhookUrl }));
                }}
                onShowToast={showToast}
              />
            )}

            {activeTab === 'storage' && (
              <StorageSettings job={job} onChange={setJob} />
            )}
          </div>
        </div>

        {/* Right Column (5 cols): Remotion Live Player Monitor */}
        <div className="lg:col-span-5 flex flex-col gap-4 sticky top-20">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-xl flex flex-col gap-3">
            {/* Monitor Header */}
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                <span className="font-bold text-slate-200 font-mono">
                  LIVE REMOTION MONITOR (9:16)
                </span>
              </div>

              {/* Safe Zone Toggle & Full Story Trigger */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsStoryPlayerOpen(true)}
                  className="px-2 py-0.5 rounded text-[11px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-500/40 hover:bg-indigo-500/30 flex items-center gap-1 cursor-pointer"
                >
                  <Smartphone className="w-3 h-3" />
                  Phone Frame
                </button>

                <button
                  type="button"
                  onClick={() => setShowSafeZoneGuides((prev) => !prev)}
                  className={`flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono transition-colors cursor-pointer ${
                    showSafeZoneGuides
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30 font-bold'
                      : 'bg-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  Safe Zones {showSafeZoneGuides ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {/* Remotion Player Container strictly 9:16 */}
            <div className="w-full max-w-[340px] mx-auto aspect-[9/16] rounded-2xl overflow-hidden bg-black border border-slate-800 shadow-2xl relative flex items-center justify-center">
              <Player
                ref={playerRef}
                component={FacelessVideo}
                inputProps={{
                  job,
                  showSafeZoneGuides,
                }}
                durationInFrames={totalFrames}
                fps={job.fps}
                compositionWidth={job.width}
                compositionHeight={job.height}
                style={{
                  width: '100%',
                  height: '100%',
                }}
                controls
                autoPlay={false}
                loop
              />
            </div>

            {/* Scene Quick-Jumper Pill Bar */}
            <div className="bg-slate-950 p-2 rounded-xl border border-slate-800/80 flex items-center justify-between gap-1 text-[11px] font-mono">
              <span className="text-slate-500 text-[10px] pl-1 font-bold">JUMP:</span>
              <div className="flex items-center gap-1 overflow-x-auto">
                {job.scenes.map((s, idx) => (
                  <button
                    key={s.id || idx}
                    type="button"
                    onClick={() => handleJumpToScene(idx)}
                    className="px-2 py-0.5 rounded bg-slate-900 hover:bg-amber-500/20 hover:text-amber-300 border border-slate-800 text-slate-300 text-[10px] transition-colors cursor-pointer"
                  >
                    Scene {idx + 1}
                  </button>
                ))}
              </div>
            </div>

            {/* Actions: Render Final 9:16 MP4 + Preview Full Story */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsStoryPlayerOpen(true)}
                className="py-3 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-all border border-slate-700 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Smartphone className="w-3.5 h-3.5 text-indigo-400" />
                Preview Full Story
              </button>

              <button
                type="button"
                onClick={() => setIsRenderModalOpen(true)}
                className="py-3 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs rounded-xl transition-all shadow-md flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5 text-slate-950 fill-current" />
                Render 9:16 MP4
              </button>
            </div>

            {/* Quick specs footnote */}
            <div className="grid grid-cols-3 gap-2 text-center text-[10px] font-mono text-slate-400 pt-1">
              <div className="bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                <span className="text-slate-500 block">TOTAL DURATION</span>
                <span className="text-amber-400 font-bold">{totalDurationSec.toFixed(1)}s</span>
              </div>
              <div className="bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                <span className="text-slate-500 block">EST. COST</span>
                <span className="text-emerald-400 font-bold">
                  ${costInfo.totalCost.toFixed(2)}
                </span>
              </div>
              <div className="bg-slate-950/60 p-1.5 rounded border border-slate-800/60">
                <span className="text-slate-500 block">SUBTITLE STYLE</span>
                <span className="text-slate-200 font-bold capitalize">
                  {job.captions.style}
                </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Global Toast Notifications Stack */}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2 max-w-md w-full pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-xl border shadow-2xl flex items-start justify-between gap-3 animate-in slide-in-from-bottom-2 duration-300 ${
              toast.type === 'success'
                ? 'bg-slate-900/95 border-emerald-500/40 text-emerald-200'
                : toast.type === 'error'
                ? 'bg-slate-900/95 border-rose-500/40 text-rose-200'
                : 'bg-slate-900/95 border-amber-500/40 text-amber-200'
            }`}
          >
            <div className="flex items-start gap-2.5">
              {toast.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : toast.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              )}
              <div className="text-xs">
                <div className="font-semibold">{toast.message}</div>
                <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                  Timestamp: {toast.timestamp}
                </div>
              </div>
            </div>

            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-500 hover:text-slate-300 p-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      {/* Modals */}
      <RenderModal
        job={job}
        isOpen={isRenderModalOpen}
        onClose={() => setIsRenderModalOpen(false)}
        onOpenAutoPost={openAutoPostFromRender}
        onOpenFFmpeg={() => {
          setIsRenderModalOpen(false);
          setIsFFmpegModalOpen(true);
        }}
      />

      <FFmpegModal
        job={job}
        isOpen={isFFmpegModalOpen}
        onClose={() => setIsFFmpegModalOpen(false)}
      />

      <ManifestInspectorModal
        job={job}
        isOpen={isManifestModalOpen}
        onClose={() => setIsManifestModalOpen(false)}
        onLoadJob={setJob}
      />

      <PresetsModal
        currentJobId={job.jobId}
        isOpen={isPresetsModalOpen}
        onClose={() => setIsPresetsModalOpen(false)}
        onSelectPreset={setJob}
      />

      <StoryPlayerModal
        job={job}
        isOpen={isStoryPlayerOpen}
        onClose={() => setIsStoryPlayerOpen(false)}
        onOpenRender={() => {
          setIsStoryPlayerOpen(false);
          setIsRenderModalOpen(true);
        }}
      />

      <DraftsManagerModal
        currentJob={job}
        isOpen={isDraftsModalOpen}
        onClose={() => setIsDraftsModalOpen(false)}
        onLoadDraft={setJob}
        onShowToast={showToast}
      />

      {autoPostData && (
        <AutoPostModal
          job={job}
          videoUrl={autoPostData.videoUrl}
          coverUrl={autoPostData.coverUrl}
          isOpen={true}
          defaultWebhookUrl={userSettings.webhookUrl}
          onClose={() => setAutoPostData(null)}
          onShowToast={showToast}
        />
      )}
    </div>
  );
}
