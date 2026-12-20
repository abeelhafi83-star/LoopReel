import React, { useState } from 'react';
import { GoogleGenAI } from '@google/genai';
import { generatePixarSvgDataUrl } from '../utils/pixarSvg';
import {
  CameraMotion,
  MediaType,
  OverlayType,
  RenderJob,
  RenderScene,
  TransitionType,
  UserSettings,
} from '../types/renderManifest';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Check,
  Copy,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Video as VideoIcon,
  Wand2,
} from 'lucide-react';

interface ReviewQueueProps {
  job: RenderJob;
  onChange: (updatedJob: RenderJob) => void;
  onSelectSceneForPreview?: (sceneIndex: number) => void;
  userSettings?: UserSettings;
  onShowToast?: (message: string, type?: 'success' | 'error' | 'info') => void;
}

const MOTION_OPTIONS: { value: CameraMotion; label: string; icon: string }[] = [
  { value: 'slow-zoom-in', label: 'Slow Zoom In (1.0 → 1.16x)', icon: '🔍' },
  { value: 'slow-zoom-out', label: 'Slow Zoom Out (1.16 → 1.0x)', icon: '🔎' },
  { value: 'pan-left', label: 'Cinematic Pan Left', icon: '⬅️' },
  { value: 'pan-right', label: 'Cinematic Pan Right', icon: '➡️' },
  { value: 'handheld', label: 'Handheld Organic Shake', icon: '📱' },
  { value: 'none', label: 'Static Lock (No Motion)', icon: '🔒' },
];

const OVERLAY_OPTIONS: { value: OverlayType; label: string; icon: string }[] = [
  { value: 'none', label: 'None (Clean)', icon: '✨' },
  { value: 'dust', label: 'Dust Particles', icon: '🌌' },
  { value: 'film-grain', label: 'Film Grain', icon: '🎞️' },
  { value: 'rain-snow', label: 'Rain / Snow', icon: '🌧️' },
  { value: 'light-leaks', label: 'Light Leaks', icon: '☀️' },
];

const TRANSITION_OPTIONS: { value: TransitionType; label: string }[] = [
  { value: 'cut', label: 'Hard Cut' },
  { value: 'crossfade', label: 'Crossfade Dissolve' },
  { value: 'whip-pan', label: 'Whip-Pan Blur' },
];

export function calculateEstimatedVideoCost(scenes: RenderScene[]): {
  totalCost: number;
  aiVideoCount: number;
  imageCount: number;
  breakdown: string;
} {
  const aiVideoCount = scenes.filter((s) => s.mediaType === 'video').length;
  const imageCount = scenes.filter((s) => s.mediaType === 'image').length;
  const ttsBase = 0.02;
  const imageCost = imageCount * 0.02;
  const videoCost = aiVideoCount * 0.25;
  const totalCost = parseFloat((ttsBase + imageCost + videoCost).toFixed(2));
  return {
    totalCost,
    aiVideoCount,
    imageCount,
    breakdown: `Voiceover TTS: $0.02 + ${imageCount}x Image ($${imageCost.toFixed(2)}) + ${aiVideoCount}x AI Video ($${videoCost.toFixed(2)})`,
  };
}

export const ReviewQueue: React.FC<ReviewQueueProps> = ({
  job,
  onChange,
  onSelectSceneForPreview,
  userSettings,
  onShowToast,
}) => {
  const { scenes } = job;
  const costInfo = calculateEstimatedVideoCost(scenes);

  const [generatingIdx, setGeneratingIdx] = useState<number | null>(null);
  const [isGeneratingAll, setIsGeneratingAll] = useState(false);

  const updateScene = (index: number, updates: Partial<RenderScene>) => {
    const updatedScenes = [...scenes];
    updatedScenes[index] = { ...updatedScenes[index], ...updates };
    onChange({ ...job, scenes: updatedScenes });
  };

  const addScene = () => {
    const newId = `sc-${Date.now().toString(36)}`;
    const promptText = 'Cinematic vertical composition with atmospheric depth';
    const newScene: RenderScene = {
      id: newId,
      durationSec: 3.2,
      transition: 'crossfade',
      mediaType: 'image',
      mediaUrl: generatePixarSvgDataUrl(promptText, scenes.length),
      cameraMotion: 'slow-zoom-in',
      overlay: 'dust',
      promptNotes: promptText,
    };
    onChange({ ...job, scenes: [...scenes, newScene] });
  };

  const duplicateScene = (index: number) => {
    const target = scenes[index];
    const clone: RenderScene = {
      ...target,
      id: `sc-${Date.now().toString(36)}`,
    };
    const next = [...scenes];
    next.splice(index + 1, 0, clone);
    onChange({ ...job, scenes: next });
  };

  const removeScene = (index: number) => {
    if (scenes.length <= 1) return;
    const next = scenes.filter((_, i) => i !== index);
    onChange({ ...job, scenes: next });
  };

  const moveScene = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= scenes.length) return;
    const next = [...scenes];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    onChange({ ...job, scenes: next });
  };

  // Generate Image for a single scene using imagen-3.0-generate-002 and import.meta.env.VITE_GEMINI_API_KEY
  const handleGenerateImageForScene = async (index: number) => {
    const targetScene = scenes[index];
    setGeneratingIdx(index);

    const prompt = targetScene.promptNotes || `${job.title} scene ${index + 1}`;

    try {
      const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
      if (!apiKey) {
        throw new Error('VITE_GEMINI_API_KEY is not configured in environment or Secrets.');
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const response = await ai.interactions.create({
        model: 'imagen-3.0-generate-002',
        input: `3D Pixar-style cinematic vertical 9:16 short-form viral visual: ${prompt}. Highly detailed, 8k resolution, dramatic cinematic lighting, no text overlays.`,
        response_format: {
          type: 'image',
          mime_type: 'image/jpeg',
        },
        store: false,
      });

      const outputImg = response.output_image;
      if (!outputImg || !outputImg.data) {
        throw new Error('Imagen API returned no image data in the response.');
      }

      const mime = outputImg.mime_type || 'image/jpeg';
      const base64Url = `data:${mime};base64,${outputImg.data}`;

      updateScene(index, { mediaUrl: base64Url });
      onShowToast?.(`Generated real AI image for Scene ${index + 1} via imagen-3.0-generate-002!`, 'success');
    } catch (err: any) {
      console.error('Exact Image Generation Error:', err);
      onShowToast?.(`Image generation failed: ${err.message || err}`, 'error');
    } finally {
      setGeneratingIdx(null);
    }
  };

  // Generate All Images sequentially using imagen-3.0-generate-002
  const handleGenerateAllImages = async () => {
    setIsGeneratingAll(true);
    onShowToast?.(`Generating vertical AI visuals for all ${scenes.length} scenes using imagen-3.0-generate-002...`, 'info');

    const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
    if (!apiKey) {
      setIsGeneratingAll(false);
      setGeneratingIdx(null);
      onShowToast?.('Batch generation failed: VITE_GEMINI_API_KEY is not configured.', 'error');
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const updated = [...scenes];
      for (let i = 0; i < scenes.length; i++) {
        setGeneratingIdx(i);
        const prompt = scenes[i].promptNotes || `${job.title} scene ${i + 1}`;

        const response = await ai.interactions.create({
          model: 'imagen-3.0-generate-002',
          input: `3D Pixar-style cinematic vertical 9:16 short-form viral visual: ${prompt}. Highly detailed, 8k resolution, dramatic cinematic lighting, no text overlays.`,
          response_format: {
            type: 'image',
            mime_type: 'image/jpeg',
          },
          store: false,
        });

        const outputImg = response.output_image;
        if (!outputImg || !outputImg.data) {
          throw new Error(`Scene ${i + 1} failed: Imagen API returned no image data.`);
        }

        const mime = outputImg.mime_type || 'image/jpeg';
        const base64Url = `data:${mime};base64,${outputImg.data}`;
        updated[i] = { ...updated[i], mediaUrl: base64Url };
      }

      onChange({ ...job, scenes: updated });
      onShowToast?.(`All ${scenes.length} scene AI images generated successfully!`, 'success');
    } catch (err: any) {
      console.error('Exact Batch Image Generation Error:', err);
      onShowToast?.(`Batch image generation failed: ${err.message || err}`, 'error');
    } finally {
      setIsGeneratingAll(false);
      setGeneratingIdx(null);
    }
  };

  const totalDuration = scenes.reduce((sum, s) => sum + s.durationSec, 0);
  const avgSceneDuration = (totalDuration / (scenes.length || 1)).toFixed(1);

  return (
    <div className="flex flex-col gap-4">
      {/* Review Queue Header Stats */}
      <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-900/80 border border-slate-800 rounded-xl text-xs">
        <div className="flex flex-wrap items-center gap-4">
          <div>
            <span className="text-slate-400 block font-mono">APPROVED SCENES</span>
            <span className="text-sm font-bold text-white flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-amber-400" />
              {scenes.length} Clips
            </span>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <span className="text-slate-400 block font-mono">TOTAL DURATION</span>
            <span className="text-sm font-bold text-amber-400 font-mono">
              {totalDuration.toFixed(1)}s ({(totalDuration * 30).toFixed(0)} frames)
            </span>
          </div>
          <div className="h-7 w-px bg-slate-800" />
          <div>
            <span className="text-slate-400 block font-mono">ESTIMATED COST</span>
            <span
              title={costInfo.breakdown}
              className="text-sm font-bold text-emerald-400 font-mono flex items-center gap-1"
            >
              ${costInfo.totalCost.toFixed(2)}
              <span className="text-[10px] font-normal text-slate-400">
                ({costInfo.aiVideoCount} AI Video, {costInfo.imageCount} Static)
              </span>
            </span>
          </div>
        </div>

        {/* Action Buttons: Generate All Images + Add Approved Scene */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleGenerateAllImages}
            disabled={isGeneratingAll}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-lg transition-colors shadow-sm cursor-pointer disabled:opacity-40"
          >
            {isGeneratingAll ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating All...
              </>
            ) : (
              <>
                <Wand2 className="w-3.5 h-3.5" />
                Generate All Images
              </>
            )}
          </button>

          <button
            type="button"
            onClick={addScene}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg transition-colors shadow-sm cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Scene
          </button>
        </div>
      </div>

      {/* Scene Cards List */}
      <div className="flex flex-col gap-3.5">
        {scenes.map((scene, idx) => {
          const isThisGenerating = generatingIdx === idx;

          return (
            <div
              key={scene.id || idx}
              className={`group relative bg-slate-900/90 border rounded-2xl p-4 transition-all shadow-md ${
                scene.mediaType === 'video'
                  ? 'border-purple-500/40 bg-gradient-to-r from-purple-950/20 via-slate-900 to-slate-900'
                  : 'border-slate-800 hover:border-slate-700'
              }`}
            >
              {/* Top row: Clip index, motion upgrade toggle, & action buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center justify-center w-6 h-6 rounded-md bg-amber-500/20 text-amber-400 font-mono font-bold text-xs border border-amber-500/30">
                    {idx + 1}
                  </span>

                  {/* Motion Upgrade Toggle: Static Image + Camera Motion vs AI Video Clip (5s Image-to-Video) */}
                  <div className="flex items-center bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
                    <button
                      type="button"
                      onClick={() => updateScene(idx, { mediaType: 'image' })}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                        scene.mediaType === 'image'
                          ? 'bg-amber-500 text-slate-950 font-bold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      <span>Static Image + Camera Motion</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        updateScene(idx, {
                          mediaType: 'video',
                          durationSec: Math.max(5.0, scene.durationSec),
                        });
                      }}
                      className={`flex items-center gap-1.5 px-3 py-1 rounded-lg font-medium transition-all cursor-pointer ${
                        scene.mediaType === 'video'
                          ? 'bg-gradient-to-r from-purple-500 to-indigo-500 text-white font-bold shadow-sm'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <VideoIcon className="w-3.5 h-3.5 text-purple-300" />
                      <span>AI Video Clip (5s Image-to-Video)</span>
                      <span className="text-[10px] font-mono px-1.5 py-0.2 bg-purple-950/80 text-purple-200 rounded border border-purple-400/30">
                        +$0.25
                      </span>
                    </button>
                  </div>
                </div>

                {/* Clip Actions */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    title="Move Up"
                    disabled={idx === 0}
                    onClick={() => moveScene(idx, 'up')}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Move Down"
                    disabled={idx === scenes.length - 1}
                    onClick={() => moveScene(idx, 'down')}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 disabled:opacity-25 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Duplicate Scene"
                    onClick={() => duplicateScene(idx)}
                    className="p-1 rounded text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Delete Scene"
                    disabled={scenes.length <= 1}
                    onClick={() => removeScene(idx)}
                    className="p-1 rounded text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 disabled:opacity-25 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Middle row: 9:16 Vertical Preview + Parameters */}
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5 items-start">
                {/* 9:16 Vertical Preview Container inside each card */}
                <div
                  onClick={() => onSelectSceneForPreview?.(idx)}
                  className="sm:col-span-3 aspect-[9/16] relative rounded-xl overflow-hidden bg-slate-950 border border-slate-800 cursor-pointer group/thumb hover:border-amber-500/60 transition-all shadow-inner flex items-center justify-center"
                >
                  {isThisGenerating ? (
                    <div className="flex flex-col items-center justify-center gap-2 p-2 text-center">
                      <Loader2 className="w-6 h-6 text-amber-400 animate-spin" />
                      <span className="text-[10px] font-mono text-amber-300 font-bold">
                        Generating AI 9:16...
                      </span>
                    </div>
                  ) : scene.mediaType === 'video' ? (
                    <video
                      src={scene.mediaUrl}
                      muted
                      loop
                      autoPlay
                      playsInline
                      className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <img
                      src={scene.mediaUrl}
                      alt={`Scene ${idx + 1}`}
                      className="w-full h-full object-cover group-hover/thumb:scale-105 transition-transform duration-300"
                    />
                  )}

                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex flex-col justify-end p-2 text-white pointer-events-none">
                    <span className="text-[10px] font-mono text-amber-300 font-bold">
                      {scene.durationSec.toFixed(1)}s
                    </span>
                    <span className="text-[10px] text-slate-300 truncate">
                      {scene.cameraMotion}
                    </span>
                  </div>
                </div>

                {/* Form Controls */}
                <div className="sm:col-span-9 flex flex-col gap-2.5">
                  {/* AI Generation Prompt Notes & "Generate Image" Button */}
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[11px] font-semibold text-slate-300 flex items-center gap-1.5">
                        <Wand2 className="w-3.5 h-3.5 text-amber-400" />
                        <span>AI GENERATION PROMPT / NARRATION HOOK</span>
                      </label>

                      {/* "Generate Image" button on every scene card */}
                      <button
                        type="button"
                        onClick={() => handleGenerateImageForScene(idx)}
                        disabled={isThisGenerating}
                        className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-all shadow-sm cursor-pointer disabled:opacity-40"
                      >
                        {isThisGenerating ? (
                          <>
                            <Loader2 className="w-3 h-3 animate-spin text-slate-950" />
                            <span>Generating...</span>
                          </>
                        ) : (
                          <>
                            <Sparkles className="w-3 h-3 fill-current" />
                            <span>Generate Image</span>
                          </>
                        )}
                      </button>
                    </div>

                    <input
                      type="text"
                      value={scene.promptNotes || ''}
                      onChange={(e) => updateScene(idx, { promptNotes: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                      placeholder="Describe what visual to generate for this scene (e.g. Glowing cybernetic neural network)..."
                    />
                  </div>

                  {/* Asset Source URL */}
                  <div>
                    <label className="text-[10px] font-mono text-slate-400 mb-0.5 block">
                      ASSET URL (1080x1920 VERTICAL)
                    </label>
                    <input
                      type="text"
                      value={scene.mediaUrl}
                      onChange={(e) => updateScene(idx, { mediaUrl: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 rounded-lg px-2.5 py-1 text-[11px] text-slate-300 font-mono"
                      placeholder="https://... image or video URL"
                    />
                  </div>

                  {/* Duration & Transition Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center justify-between">
                        <span>DURATION (SEC)</span>
                        <span className="font-mono text-amber-400 font-bold">
                          {scene.durationSec}s
                        </span>
                      </label>
                      <input
                        type="range"
                        min="1.0"
                        max="10.0"
                        step="0.1"
                        value={scene.durationSec}
                        onChange={(e) =>
                          updateScene(idx, { durationSec: parseFloat(e.target.value) })
                        }
                        className="w-full accent-amber-500 cursor-pointer h-1.5 bg-slate-800 rounded-lg"
                      />
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 block">
                        TRANSITION IN
                      </label>
                      <select
                        value={scene.transition}
                        onChange={(e) =>
                          updateScene(idx, {
                            transition: e.target.value as TransitionType,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2.5 py-1 text-xs text-slate-200"
                      >
                        {TRANSITION_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Camera Motion & Atmospheric Overlay Grid */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <Camera className="w-3 h-3 text-amber-400" />
                        CAMERA MOTION
                      </label>
                      <select
                        value={scene.cameraMotion}
                        onChange={(e) =>
                          updateScene(idx, {
                            cameraMotion: e.target.value as CameraMotion,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-slate-200"
                      >
                        {MOTION_OPTIONS.map((m) => (
                          <option key={m.value} value={m.value}>
                            {m.icon} {m.label}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-purple-400" />
                        ATMOSPHERIC OVERLAY
                      </label>
                      <select
                        value={scene.overlay}
                        onChange={(e) =>
                          updateScene(idx, {
                            overlay: e.target.value as OverlayType,
                          })
                        }
                        className="w-full bg-slate-950 border border-slate-800 focus:border-amber-500 rounded-lg px-2 py-1 text-xs text-slate-200"
                      >
                        {OVERLAY_OPTIONS.map((ov) => (
                          <option key={ov.value} value={ov.value}>
                            {ov.icon} {ov.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
