import { getOptionalAuthHeaders, recordAiUsageEvent } from '../data/aiUsageTracker';
import { BRILLIANT_SYMPHONY_PATH } from '../../lib/brilliantSymphony';
import {
  alignScenesToNarration,
  buildExactSegmentPrompt,
  estimateCaptionWords,
  resolveSceneSegments,
} from '../../lib/captionTiming';
import { runAlignmentGate, sceneMediaMatchesSegment } from '../../lib/alignmentQa';
import type { CameraMotion, CaptionWord, RenderJob, RenderProgress, UserSettings } from '../types/renderManifest';
import { headCheckMp4, MISSING_VIDEO_ERROR_MESSAGE } from './downloadMedia';
import { watchServerJob } from './watchServerJob';
import {
  resolveOrCreateCharacterLock,
  shouldRegenerateSceneForConsistency,
} from './characterLock';

export type FullVideoPipelineStage = 'scenes' | 'voiceover' | 'render' | 'completed' | 'error';

export interface FullVideoPipelineProgress {
  stage: FullVideoPipelineStage;
  stageIndex: 1 | 2 | 3;
  stageLabel: string;
  detail: string;
  /** Overall 0–100 progress across all 3 stages */
  percent: number;
  error?: string;
}

export interface RunFullVideoPipelineOptions {
  job: RenderJob;
  userSettings?: UserSettings;
  useFreeTrial?: boolean;
  freeMissingMediaRerender?: boolean;
  forceRegenerateScenes?: boolean;
  forceRegenerateVoiceover?: boolean;
  skipScenesAndVoiceover?: boolean;
  onJobUpdate: (updated: RenderJob) => void;
  onProgress: (progress: FullVideoPipelineProgress) => void;
  onDeductCredits?: (credits: number) => Promise<boolean>;
  signal?: AbortSignal;
}

export interface RunFullVideoPipelineResult {
  job: RenderJob;
  videoUrl: string;
  coverUrl: string;
  fileSizeMb?: number;
  freeTrialUsed?: boolean;
}

const DEFAULT_CAMERA_MOTIONS: CameraMotion[] = [
  'slow-zoom-in',
  'pan-right',
  'slow-zoom-out',
  'pan-left',
];

export function hasRealAudioTrackUrl(url?: string | null): boolean {
  if (!url) return false;
  return url.startsWith('/api/renders/') || url.startsWith('data:audio/');
}

function isPlaceholderSceneVisual(
  scene: { mediaUrl?: string | null; previewArtworkOnly?: boolean },
  duplicateUrls: Set<string>
): boolean {
  const url = (scene.mediaUrl || '').trim();
  if (!url) return true;
  if (scene.previewArtworkOnly) return true; // preview cover, not a scene image
  if (duplicateUrls.has(url)) return true; // same stuck image reused across scenes
  return false;
}

function buildFallbackCaptionWords(script: string, durationSec: number): CaptionWord[] {
  return estimateCaptionWords(script, durationSec);
}

function ensureCameraMotion(job: RenderJob): RenderJob {
  const nextScenes = job.scenes.map((scene, idx) => {
    if (scene.mediaType === 'video') return scene;
    const motion =
      scene.cameraMotion && scene.cameraMotion !== 'none'
        ? scene.cameraMotion
        : DEFAULT_CAMERA_MOTIONS[idx % DEFAULT_CAMERA_MOTIONS.length];
    return { ...scene, cameraMotion: motion };
  });
  return { ...job, scenes: nextScenes };
}

/**
 * Runs the real end-to-end LoopReel video pipeline sequentially:
 *   1/3 Creating scenes...     (POST /api/generate/image for scenes missing visuals)
 *   2/3 Recording voiceover... (POST /api/generate/voiceover if no real audio track yet)
 *   3/3 Rendering MP4...       (Applies camera motion + POST /api/render + SSE/poll)
 */
export async function runFullVideoPipeline(
  opts: RunFullVideoPipelineOptions
): Promise<RunFullVideoPipelineResult> {
  const {
    userSettings,
    useFreeTrial = false,
    freeMissingMediaRerender = false,
    forceRegenerateScenes = false,
    forceRegenerateVoiceover = false,
    skipScenesAndVoiceover = false,
    onJobUpdate,
    onProgress,
    signal,
  } = opts;

  let currentJob: RenderJob = structuredClone(opts.job);

  // Check abort helper
  const throwIfAborted = () => {
    if (signal?.aborted) {
      throw new Error('Generation cancelled.');
    }
  };

  // Ensure immutable Character Lock (verbatim anchor + deterministic seed + age/wardrobe guard)
  const characterLock = resolveOrCreateCharacterLock(currentJob.characterLock, {
    jobId: currentJob.jobId,
    title: currentJob.title,
    scene1Prompt: currentJob.scenes[0]?.promptNotes,
    isAnimal: currentJob.storyFormat === 'true-animal-story',
    referenceImageUrl:
      currentJob.characterLock?.referenceImageUrl ||
      currentJob.scenes[0]?.mediaUrl ||
      undefined,
  });
  currentJob = {
    ...currentJob,
    characterLock,
    scenes: currentJob.scenes.map((sc) => ({
      ...sc,
      characterSeed: characterLock.seed,
    })),
  };
  let scene1RefUrl = characterLock.referenceImageUrl || currentJob.scenes[0]?.mediaUrl || '';
  onJobUpdate(currentJob);

  // =========================================================================
  // STAGE 1/3: Creating scenes (0% -> 35%) — Scene 1 ALWAYS generated first
  // =========================================================================
  if (!skipScenesAndVoiceover) {
    const urlCounts = new Map<string, number>();
    for (const s of currentJob.scenes) {
      const u = (s.mediaUrl || '').trim();
      if (u) urlCounts.set(u, (urlCounts.get(u) || 0) + 1);
    }
    const duplicateUrls = new Set(
      [...urlCounts.entries()].filter(([, n]) => n > 1).map(([u]) => u)
    );
    const scenesNeedingVisuals = currentJob.scenes
      .map((s, idx) => ({ scene: s, idx }))
      .filter(({ scene }) => {
        if (forceRegenerateScenes) return scene.mediaType !== 'video';
        return scene.mediaType !== 'video' && isPlaceholderSceneVisual(scene, duplicateUrls);
      })
      .sort((a, b) => a.idx - b.idx);

    const activeVisualStyle =
      currentJob.visualStylePreset || 'Hyper-Realistic 8K Cinema';

    // Stamp each scene with its exact narration segment (in order) and
    // quote it in the image prompt, so images match the spoken line.
    {
      const scriptForSegments = currentJob.captions?.words?.length
        ? currentJob.captions.words.map((w) => w.word).join(' ')
        : currentJob.description || '';
      const segments = resolveSceneSegments(currentJob.scenes, scriptForSegments);
      if (segments.length === currentJob.scenes.length && segments.some(Boolean)) {
        currentJob = {
          ...currentJob,
          scenes: currentJob.scenes.map((scene, idx) => ({
            ...scene,
            // Media generated for a different spoken segment is cleared
            // so it auto-regenerates for the exact segment — no manual fix.
            ...(segments[idx] && !sceneMediaMatchesSegment(scene, segments[idx])
              ? { mediaUrl: '', previewArtworkOnly: false }
              : {}),
            narration: segments[idx] || scene.narration,
            promptNotes: buildExactSegmentPrompt(
              segments[idx] || '',
              scene.promptNotes || '',
              idx
            ),
          })),
        };
        onJobUpdate(currentJob);
      }
    }

    if (scenesNeedingVisuals.length > 0) {
      onProgress({
        stage: 'scenes',
        stageIndex: 1,
        stageLabel: '1/3 Creating scenes...',
        detail: `Generating vertical 9:16 visuals for ${scenesNeedingVisuals.length} scene${
          scenesNeedingVisuals.length === 1 ? '' : 's'
        } (Character Lock active)...`,
        percent: 5,
      });

      for (let k = 0; k < scenesNeedingVisuals.length; k++) {
        throwIfAborted();
        const { scene, idx } = scenesNeedingVisuals[k];
        const stagePct = Math.round(5 + (k / scenesNeedingVisuals.length) * 26);

        onProgress({
          stage: 'scenes',
          stageIndex: 1,
          stageLabel: '1/3 Creating scenes...',
          detail:
            idx === 0
              ? `Creating scene 1 of ${currentJob.scenes.length} (locking character reference)...`
              : `Creating scene ${idx + 1} of ${currentJob.scenes.length} (locked to Scene 1)...`,
          percent: stagePct,
        });

        const prompt =
          scene.promptNotes?.trim() || `${currentJob.title || 'Story video'} scene ${idx + 1}`;
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/generate/image', {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify({
            prompt,
            sceneIndex: idx,
            projectId: currentJob.jobId,
            visualStylePreset: activeVisualStyle,
            apiKey: userSettings?.imageGenApiKey || '',
            provider: userSettings?.imageGenProvider || 'gemini',
            referenceImageDataUrl: idx > 0 && scene1RefUrl ? scene1RefUrl : undefined,
            characterAnchor: characterLock.anchor,
            seed: characterLock.seed,
            enforceAgeWardrobeGuard: true,
          }),
        });

        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.imageUrl) {
          throw new Error(
            data.error || `Failed to create scene ${idx + 1} visual (HTTP ${res.status})`
          );
        }

        if (data.aiUsage) {
          void recordAiUsageEvent(data.aiUsage, currentJob.jobId);
        }

        if (idx === 0 || !scene1RefUrl) {
          scene1RefUrl = data.imageUrl;
          characterLock.referenceImageUrl = data.imageUrl;
        }

        const updatedScenes = [...currentJob.scenes];
        updatedScenes[idx] = {
          ...updatedScenes[idx],
          mediaType: 'image',
          mediaUrl: data.imageUrl,
          previewArtworkOnly: false,
          characterSeed: characterLock.seed,
          cameraMotion:
            updatedScenes[idx].cameraMotion && updatedScenes[idx].cameraMotion !== 'none'
              ? updatedScenes[idx].cameraMotion
              : DEFAULT_CAMERA_MOTIONS[idx % DEFAULT_CAMERA_MOTIONS.length],
        };
        currentJob = {
          ...currentJob,
          characterLock: { ...characterLock },
          scenes: updatedScenes,
        };
        onJobUpdate(currentJob);
      }
    } else {
      onProgress({
        stage: 'scenes',
        stageIndex: 1,
        stageLabel: '1/3 Creating scenes...',
        detail: `All ${currentJob.scenes.length} scene visuals are ready — checking character lock.`,
        percent: 30,
      });
    }

    const { onDeductCredits } = opts;
    const isVoiceoverDisabled = currentJob.audio?.voiceoverEnabled === false;
    const isCaptionsDisabled =
      currentJob.captions?.enabled === false || currentJob.captions?.captionsEnabled === false;

    // For True AI Video scenes missing a compiled clip URL (or forced regen), generate Scene 1 first then Scenes 2..N sequentially with Scene 1 ref + anchor + seed + guard
    const videoScenesNeedingClip = currentJob.scenes
      .map((s, idx) => ({ scene: s, idx }))
      .filter(({ scene }) => {
        const isVideoScene = Boolean(scene.isTrueAiVideo || scene.mediaType === 'video');
        if (!isVideoScene) return false;
        return forceRegenerateScenes || !scene.mediaUrl?.trim();
      })
      .sort((a, b) => a.idx - b.idx);

    if (videoScenesNeedingClip.length > 0) {
      const activeVideoStyle =
        currentJob.viralStyleId || currentJob.visualStylePreset || 'viral-pets';
      for (let k = 0; k < videoScenesNeedingClip.length; k++) {
        throwIfAborted();
        const { scene, idx } = videoScenesNeedingClip[k];
        onProgress({
          stage: 'scenes',
          stageIndex: 1,
          stageLabel: '1/3 Creating scenes...',
          detail: `Generating True AI Video scene ${idx + 1} of ${currentJob.scenes.length} (25 cr/scene${
            idx > 0 && scene1RefUrl ? ' · Character Lock' : ''
          }${scene.sfxPrompt ? ' · AI SFX' : ''})...`,
          percent: Math.round(5 + (k / Math.max(1, videoScenesNeedingClip.length)) * 26),
        });
        const headers = await getOptionalAuthHeaders();
        const res = await fetch('/api/generate/video', {
          method: 'POST',
          headers,
          signal,
          body: JSON.stringify({
            prompt:
              scene.promptNotes?.trim() || `${currentJob.title || 'Viral pet skit'} scene ${idx + 1}`,
            projectId: currentJob.jobId,
            visualStylePreset: activeVideoStyle,
            durationSec: Math.max(5, Math.min(10, Math.round(scene.durationSec || 5))),
            sceneId: scene.id || `s${idx + 1}`,
            sfxPrompt: scene.sfxPrompt,
            imageDataUrls: idx > 0 && scene1RefUrl ? [scene1RefUrl] : undefined,
            characterAnchor: characterLock.anchor,
            seed: characterLock.seed,
            enforceAgeWardrobeGuard: true,
            sceneIndex: idx,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success || !data.videoUrl) {
          throw new Error(
            data.error || `True AI Video failed for scene ${idx + 1} of ${currentJob.scenes.length} (HTTP ${res.status})`
          );
        }
        if (data.aiUsage) {
          void recordAiUsageEvent(data.aiUsage, currentJob.jobId);
        }
        if (idx === 0 || !scene1RefUrl) {
          scene1RefUrl = data.videoUrl;
          characterLock.referenceImageUrl = data.videoUrl;
        }
        const updatedScenes = [...currentJob.scenes];
        updatedScenes[idx] = {
          ...updatedScenes[idx],
          mediaType: 'video',
          isTrueAiVideo: true,
          mediaUrl: data.videoUrl,
          characterSeed: characterLock.seed,
          durationSec: Math.max(1, Number(data.durationSec) || updatedScenes[idx].durationSec || 5),
        };
        currentJob = {
          ...currentJob,
          characterLock: { ...characterLock },
          scenes: updatedScenes,
        };
        onJobUpdate(currentJob);
        if (!freeMissingMediaRerender) {
          await onDeductCredits?.(25);
        }
      }
    }

    // Pre-export Consistency Check (Scenes 2..N vs Scene 1; regenerate odd scene ONCE max)
    if (
      scene1RefUrl &&
      (scene1RefUrl.startsWith('/api/renders/') || scene1RefUrl.startsWith('data:image/')) &&
      currentJob.scenes.length > 1
    ) {
      onProgress({
        stage: 'scenes',
        stageIndex: 1,
        stageLabel: '1/3 Checking character lock...',
        detail: 'Verifying character consistency against Scene 1 before export...',
        percent: 32,
      });

      for (let idx = 1; idx < currentJob.scenes.length; idx++) {
        throwIfAborted();
        const scene = currentJob.scenes[idx];
        const candidateUrl = scene.mediaUrl || '';
        if (
          !candidateUrl ||
          (!candidateUrl.startsWith('/api/renders/') && !candidateUrl.startsWith('data:image/'))
        ) {
          continue;
        }
        if (scene.characterConsistency?.checked && (scene.characterConsistency.regenAttempts || 0) >= 1) {
          continue;
        }

        try {
          const headers = await getOptionalAuthHeaders();
          const checkRes = await fetch('/api/check-character-consistency', {
            method: 'POST',
            headers,
            signal,
            body: JSON.stringify({
              referenceImageUrl: scene1RefUrl,
              candidateImageUrl: candidateUrl,
              characterAnchor: characterLock.anchor,
              sceneIndex: idx,
              projectId: currentJob.jobId,
            }),
          });
          if (!checkRes.ok) continue;
          const checkData = await checkRes.json().catch(() => null);
          if (!checkData?.success) continue;
          if (checkData.aiUsage) {
            void recordAiUsageEvent(checkData.aiUsage, currentJob.jobId);
          }

          const prevAttempts = scene.characterConsistency?.regenAttempts || 0;
          if (
            scene.mediaType === 'image' &&
            shouldRegenerateSceneForConsistency(checkData, prevAttempts)
          ) {
            const driftNote = [checkData.reason, ...(checkData.driftFlags || [])]
              .filter(Boolean)
              .join('; ');
            onProgress({
              stage: 'scenes',
              stageIndex: 1,
              stageLabel: '1/3 Fixing character drift...',
              detail: `Regenerating scene ${idx + 1} once to match Scene 1 character...`,
              percent: 34,
            });
            const regenPrompt =
              scene.promptNotes?.trim() || `${currentJob.title || 'Story video'} scene ${idx + 1}`;
            const regenRes = await fetch('/api/generate/image', {
              method: 'POST',
              headers,
              signal,
              body: JSON.stringify({
                prompt: regenPrompt,
                sceneIndex: idx,
                projectId: currentJob.jobId,
                visualStylePreset: activeVisualStyle,
                apiKey: userSettings?.imageGenApiKey || '',
                provider: userSettings?.imageGenProvider || 'gemini',
                referenceImageDataUrl: scene1RefUrl,
                characterAnchor: characterLock.anchor,
                seed: characterLock.seed,
                enforceAgeWardrobeGuard: true,
                correctionHint: driftNote,
              }),
            });
            const regenData = await regenRes.json().catch(() => ({}));
            if (regenRes.ok && regenData.success && regenData.imageUrl) {
              if (regenData.aiUsage) {
                void recordAiUsageEvent(regenData.aiUsage, currentJob.jobId);
              }
              const updatedScenes = [...currentJob.scenes];
              updatedScenes[idx] = {
                ...updatedScenes[idx],
                mediaType: 'image',
                mediaUrl: regenData.imageUrl,
                previewArtworkOnly: false,
                characterSeed: characterLock.seed,
                characterConsistency: {
                  checked: true,
                  consistent: false,
                  score: checkData.score,
                  reason: checkData.reason,
                  driftFlags: checkData.driftFlags,
                  regenerated: true,
                  regenAttempts: 1,
                },
              };
              currentJob = { ...currentJob, scenes: updatedScenes };
              onJobUpdate(currentJob);
              continue;
            }
          }

          const updatedScenes = [...currentJob.scenes];
          updatedScenes[idx] = {
            ...updatedScenes[idx],
            characterConsistency: {
              checked: true,
              consistent: Boolean(checkData.consistent),
              score: checkData.score,
              reason: checkData.reason,
              driftFlags: checkData.driftFlags,
              regenerated: false,
              regenAttempts: prevAttempts,
            },
          };
          currentJob = { ...currentJob, scenes: updatedScenes };
          onJobUpdate(currentJob);
        } catch {
          // Never block export if the consistency check request fails transiently
        }
      }
    }

    // Verify all scenes in a Viral Skit have a generated mediaUrl before stitching
    if (currentJob.skitMode) {
      const missingIdx = currentJob.scenes.findIndex((s) => !s.mediaUrl?.trim());
      if (missingIdx !== -1) {
        throw new Error(
          `Scene ${missingIdx + 1} of ${currentJob.scenes.length} is missing its video clip — please retry generation so the full skit plays.`
        );
      }
    }

    currentJob = ensureCameraMotion(currentJob);
    onJobUpdate(currentJob);

    // =========================================================================
    // STAGE 2/3: Recording voiceover (skipped in Silent Skit Mode — 35% -> 62%)
    // =========================================================================
    throwIfAborted();
    if (isVoiceoverDisabled) {
      onProgress({
        stage: 'voiceover',
        stageIndex: 2,
        stageLabel: '2/3 Silent Skit Mode...',
        detail: 'Voiceover skipped — keeping AI sound effects.',
        percent: 60,
      });
    } else {
      const needsVoiceover =
        forceRegenerateVoiceover || !hasRealAudioTrackUrl(currentJob.audio?.voiceoverUrl);

      if (needsVoiceover) {
        const sceneNotesNarration = currentJob.scenes
          .map((s) => s.promptNotes?.trim())
          .filter(Boolean)
          .join('. ')
          .slice(0, 600);
        const narrationScript = currentJob.captions?.words?.length
          ? currentJob.captions.words.map((w) => w.word).join(' ').trim()
          : (currentJob.description || sceneNotesNarration || currentJob.title || '').trim();

        if (narrationScript) {
          onProgress({
            stage: 'voiceover',
            stageIndex: 2,
            stageLabel: '2/3 Recording voiceover...',
            detail: `Synthesizing spoken narration with ${currentJob.audio?.voiceName || 'Kore'}...`,
            percent: 42,
          });

          const headers = await getOptionalAuthHeaders();
          const res = await fetch('/api/generate/voiceover', {
            method: 'POST',
            headers,
            signal,
            body: JSON.stringify({
              script: narrationScript,
              projectId: currentJob.jobId,
              geminiVoice: currentJob.audio?.voiceName || 'Kore',
              voiceStyle: 'Engaging, cinematic short-form storyteller with crisp pacing',
              voiceId: userSettings?.elevenLabsVoiceId || '21m00Tcm4TlvDq8ikWAM',
              apiKey: userSettings?.elevenLabsApiKey || '',
              speed: 1.0,
            }),
          });

          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.success || !data.audioUrl) {
            throw new Error(
              data.error || `Voiceover generation failed (HTTP ${res.status})`
            );
          }

          if (data.aiUsage) {
            void recordAiUsageEvent(data.aiUsage, currentJob.jobId);
          }

          const totalSceneDuration = currentJob.scenes.reduce(
            (sum, s) => sum + (Number(s.durationSec) || 3),
            0
          );
          const nextDuration = Number(data.durationSec) || totalSceneDuration;
          const syncedWords: CaptionWord[] = isCaptionsDisabled
            ? []
            : Array.isArray(data.words) && data.words.length > 0
            ? data.words
            : buildFallbackCaptionWords(narrationScript, nextDuration);

          // Scene cuts at narration segment boundaries from the timed
          // caption words — never uniform scaling of equal slices.
          const nextScenes = isCaptionsDisabled
            ? currentJob.scenes
            : alignScenesToNarration(
                currentJob.scenes,
                syncedWords,
                narrationScript,
                { tailSec: 0.3 }
              );

          currentJob = {
            ...currentJob,
            scenes: nextScenes,
            audio: {
              ...currentJob.audio,
              voiceoverUrl: data.audioUrl,
            },
            captions: {
              ...currentJob.captions,
              words: syncedWords,
            },
          };
          onJobUpdate(currentJob);
        }
      } else {
        onProgress({
          stage: 'voiceover',
          stageIndex: 2,
          stageLabel: '2/3 Recording voiceover...',
          detail: 'Voiceover audio track already attached and synced.',
          percent: 60,
        });
      }
    }
  } else {
    currentJob = ensureCameraMotion(currentJob);
    onJobUpdate(currentJob);
  }

  // =========================================================================
  // STAGE 3/3: Compiling 9:16 MP4 with camera motion + voiceover + captions (62% -> 100%)
  // =========================================================================
  throwIfAborted();
  const silentSkitRender =
    currentJob.audio?.voiceoverEnabled === false &&
    (currentJob.captions?.enabled === false || currentJob.captions?.captionsEnabled === false);
  const totalRenderSec = Math.round(
    currentJob.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 5), 0)
  );
  onProgress({
    stage: 'render',
    stageIndex: 3,
    stageLabel: '3/3 Rendering MP4...',
    detail: silentSkitRender
      ? `Stitching all ${currentJob.scenes.length} silent skit scenes (~${totalRenderSec}s) with AI sound effects...`
      : 'Applying camera motion, voiceover audio, and captions...',
    percent: 66,
  });

  // Align scene cuts to narration segment boundaries (existing
  // voiceover case) and trim any dead tail after the final word.
  if (currentJob.captions?.words?.length) {
    const scriptForAlign = currentJob.captions.words.map((w) => w.word).join(' ');
    currentJob = {
      ...currentJob,
      scenes: alignScenesToNarration(
        currentJob.scenes,
        currentJob.captions.words,
        scriptForAlign,
        { tailSec: 0.3 }
      ),
    };
    onJobUpdate(currentJob);
  }
  // Automatic alignment QA gate: check, auto-repair, re-check.
  // Never export a misaligned video.
  {
    const gate = runAlignmentGate(currentJob);
    currentJob = gate.job;
    onJobUpdate(currentJob);
    if (!gate.ok) {
      throw new Error(
        `Alignment QA failed after auto-repair: ${gate.issues.map((i) => i.detail).join(' ')}`
      );
    }
  }
  const endCardOn = useFreeTrial || currentJob.branding?.showEndCard !== false;
  const payloadJob: RenderJob = {
    ...currentJob,
    audio: {
      ...currentJob.audio,
      // Symphony default actually mixed in unless user chose None (volume 0).
      backgroundMusicUrl:
        currentJob.audio?.backgroundMusicUrl?.trim() ||
        ((currentJob.audio?.musicVolume ?? 0.2) > 0
          ? BRILLIANT_SYMPHONY_PATH
          : ''),
      musicVolume: currentJob.audio?.musicVolume ?? 0.2,
    },
    branding: {
      showWatermark: false,
      watermarkText: '',
      showEndCard: endCardOn,
      endCardContext: useFreeTrial ? 'free-trial' : endCardOn ? 'story-default' : 'paid-clean',
      endCardVersion: 1,
    },
  };

  const headers = await getOptionalAuthHeaders();
  const renderRes = await fetch('/api/render', {
    method: 'POST',
    headers,
    signal,
    body: JSON.stringify({
      job: payloadJob,
      engine: 'ffmpeg',
      useFreeTrial,
      freeMissingMediaRerender,
    }),
  });

  const renderData = await renderRes.json().catch(() => ({}));
  if (!renderRes.ok) {
    throw new Error(renderData.error || `Server rejected render (HTTP ${renderRes.status})`);
  }

  const streamUrl =
    renderData.streamUrl || `/api/render/stream/${encodeURIComponent(currentJob.jobId)}`;
  const pollUrl =
    renderData.pollUrl || `/api/render/progress/${encodeURIComponent(currentJob.jobId)}`;

  const finalUpdate = await watchServerJob<RenderProgress>({
    streamUrl,
    statusUrl: pollUrl,
    signal,
    isCompleted: (update) => update?.stage === 'Completed' && Boolean(update?.videoUrl),
    isFailed: (update) => update?.stage === 'Failed',
    getErrorMessage: (update) => update?.error || 'FFmpeg MP4 compilation failed.',
    onUpdate: (update) => {
      const stagePct = Math.max(0, Math.min(100, Number(update.progress) || 0));
      const overallPct = Math.min(99, Math.round(66 + (stagePct / 100) * 33));
      onProgress({
        stage: 'render',
        stageIndex: 3,
        stageLabel: '3/3 Rendering MP4...',
        detail:
          update.stage && update.stage !== 'Completed'
            ? `${update.stage}${stagePct > 0 ? ` (${Math.round(stagePct)}%)` : '...'}`
            : 'Finalizing 9:16 H.264 MP4...',
        percent: overallPct,
      });
    },
    onReconnecting: (note) => {
      onProgress({
        stage: 'render',
        stageIndex: 3,
        stageLabel: '3/3 Rendering MP4...',
        detail: note,
        percent: 90,
      });
    },
  });

  const compiledUrl = finalUpdate.videoUrl || '';
  const headVerification = await headCheckMp4(compiledUrl);
  if (!headVerification.available || (typeof headVerification.sizeBytes === 'number' && headVerification.sizeBytes <= 0)) {
    throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
  }

  onProgress({
    stage: 'completed',
    stageIndex: 3,
    stageLabel: 'Video ready!',
    detail: silentSkitRender
      ? 'Compiled 9:16 silent skit MP4 with AI sound effects (no voiceover or captions).'
      : 'Compiled 9:16 MP4 with voiceover audio and captions.',
    percent: 100,
  });

  return {
    job: currentJob,
    videoUrl: compiledUrl,
    coverUrl: finalUpdate.coverUrl || '',
    fileSizeMb:
      finalUpdate.fileSizeMb ??
      (headVerification.sizeBytes
        ? Number((headVerification.sizeBytes / (1024 * 1024)).toFixed(2))
        : undefined),
    freeTrialUsed: Boolean(finalUpdate.freeTrialUsed || renderData.freeTrialApplied),
  };
}
