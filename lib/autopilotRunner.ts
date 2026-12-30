import fs from 'fs';
import path from 'path';
import type { CaptionStyle, RenderJob } from '../src/types/renderManifest.ts';
import type { ViralSkitTemplate } from './viralSkitPresets.ts';
import {
  buildCaptionWordsFromScript,
  checkSceneCharacterConsistency,
  generateAutopilotTopicAndStory,
  generateGeminiTts,
  generateSceneImage,
  generateSceneVideo,
  generateViralStory,
} from './geminiClient.ts';
import { alignCaptionWordsToWav } from './audioAlignment.ts';
import { alignScenesToNarration } from './captionTiming.ts';
import { runAlignmentGate } from './alignmentQa.ts';
import {
  extractVideoFrameAsDataUrl,
  renderRealMp4Job,
  resolveExistingRenderFile,
  saveMediaBufferToRenders,
} from './realVideoRenderer.ts';
import {
  resolveOrCreateCharacterLock,
  shouldRegenerateSceneForConsistency,
  summarizeCharacterConsistency,
} from '../src/utils/characterLock.ts';
import {
  AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
  ensurePublicDirectMediaUrl,
  validatePublicHttpsCoverUrl,
  validatePublicHttpsVideoUrl,
} from './publicMediaUploader.ts';
import {
  checkDeterministicR2Object,
  flushSharedMediaManifestStore,
  resolveSharedMediaRecord,
  upsertSharedMediaRecord,
} from './sharedMediaStore.ts';
import { assertLaneBPreflight, isLaneBRequest } from './laneBPreflight.ts';
import { evaluateReadyMediaGate, type GatedMediaStatus } from './mediaGate.ts';
import { validateExternalUrl } from './urlSafety.ts';
import {
  cleanBrandingForEndCardContext,
  outputDurationSec,
  resolveEndCardContext,
  type EndCardContext,
} from './videoLayout.ts';
import {
  buildYouTubeShortMetadata,
  checkYouTubeUploadGuard,
  recordYouTubeUploadTimestamp,
} from './youtubeGuard.ts';
import {
  getAutomatedDailyGeminiSpendUsd,
  getOwnerQaDailyTrueAiSpendUsd,
  recordServerAiUsageEvent,
  recordServerExportedVideoCost,
  refreshAiUsageStores,
  type ServerAiUsageRecord,
} from './aiUsageLogger.ts';
import {
  estimateTrueAiClipUsd,
  evaluateOwnerQaDailyTrueAiCap,
} from './trueAiCostGuard.ts';
import {
  DailyCronSpendCapError,
  evaluateDailyCronSpendCap,
  LANE_A_IMAGE_MOTION_TARGET_USD,
  LANE_A_TRUE_ANIMATION_TARGET_USD,
  PENDING_OWNER_APPROVAL_LABEL,
  PENDING_OWNER_APPROVAL_STATUS,
} from './laneAPolicy.ts';
import type { AiUsagePayload } from '../src/config/aiPricing.ts';
import {
  acquireExportWebhookLock,
  acquirePlatformPostLock,
  acquireUploadGuardDuplicateLock,
  getUtcDateKey,
  markExportWebhookOutcome,
  markPlatformPostOutcome,
  markUploadGuardDuplicateOutcome,
  recordSkippedInvalidVideoUrl,
  type PostingLogEntry,
} from './postingIdempotencyStore.ts';

export interface AutopilotRunRequest {
  channelId: string;
  channelName: string;
  niche: string;
  visualStyle: string;
  videoLength: '15s' | '30s' | '60s';
  voice: string;
  recentTopics: string[];
  platforms: string[];
  webhookUrl?: string;
  autoPublish: boolean;
  originUrl?: string;
  youtubeMinSpacingHours?: number;
  youtubeMaxPerDay?: number;
  fullAnimatedVideo?: boolean;
  laneId?: string;
  captionPosition?: 'top' | 'center' | 'bottom';
  showWatermark?: boolean;
  /** Server-derived owner promo flag; never trust a client-supplied value. */
  autopilotPromoEndCard?: boolean;
  triggerSource?: 'scheduled' | 'manual' | 'cron';
  customTopic?: string;
  userId?: string;
  userLabel?: string;
  reservedPassId?: string;
  onTrueVideoClipSucceeded?: () => void;
  presetTemplate?: ViralSkitTemplate;
  voiceoverEnabled?: boolean;
  captionsEnabled?: boolean;
  captionStyle?: CaptionStyle;
  highlightColor?: string;
  storyFormat?: 'default' | 'true-animal-story';
  ttsStyleHint?: string;
  /** Optional per-run ceiling on total True AI Video seconds (e.g., 40s for ~$6.01 Tue/Fri Lane A). */
  maxTrueAnimationVideoSeconds?: number;
  /** Enforces MAX_DAILY_CRON_GEMINI_USD ($7.00/day) before and during automated/cron runs. */
  enforceDailyCronSpendCap?: boolean;
  /** Timezone used for daily automated spend cap accounting (default America/New_York). */
  automationTimezone?: string;
}

export interface AutopilotRunProgress {
  runId: string;
  channelId: string;
  stage:
    | 'Queued'
    | 'Picking Fresh Topic'
    | 'Generating 9:16 Visuals'
    | 'Synthesizing Voiceover'
    | 'Compiling 1080x1920 MP4'
    | 'Auto-Publishing'
    | 'Completed'
    | 'Failed';
  detail: string;
  progress: number;
  topic?: string;
  title?: string;
  script?: string;
  sceneCount?: number;
  durationSec?: number;
  videoUrl?: string;
  coverUrl?: string;
  voiceoverUrl?: string;
  fileSizeMb?: number;
  publishStatus?: 'awaiting_approval' | 'published' | 'failed';
  approvalStatus?: typeof PENDING_OWNER_APPROVAL_STATUS;
  approvalLabel?: typeof PENDING_OWNER_APPROVAL_LABEL;
  mediaStatus?: GatedMediaStatus;
  endCardApplied?: boolean;
  endCardContext?: EndCardContext;
  mediaId?: string;
  sizeBytes?: number;
  mediaUrl?: string;
  size?: number;
  status?: 'ready' | 'missing_media' | 'upload_failed';
  triggerSource?: 'scheduled' | 'manual' | 'cron';
  job?: RenderJob;
  error?: string;
  aiUsageEvents?: AiUsagePayload[];
  passUsed?: boolean;
  passId?: string;
  passRestored?: boolean;
  postingResults?: PostingLogEntry[];
}

// Shared cooldown across Autopilot runs so an exhausted Tier-1 daily quota
// does not keep firing failing Gemini Omni requests on every scene or retry.
let aiVideoCooldownUntilMs = 0;
let aiVideoCooldownNoticeLogged = false;

function isAiVideoRateLimitError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('resource_exhausted') ||
    msg.includes('rate limit') ||
    msg.includes('quota')
  );
}

function parseRetryDelayMs(message: string): number {
  const match = message.match(/retry in\s+(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?/i);
  if (match && (match[1] || match[2] || match[3])) {
    const hours = Number(match[1] || 0);
    const mins = Number(match[2] || 0);
    const secs = Number(match[3] || 0);
    const parsedMs = (hours * 3600 + mins * 60 + secs) * 1000;
    if (Number.isFinite(parsedMs) && parsedMs > 0) {
      // Cap at 6h so a manual tier upgrade takes effect without waiting a full day
      return Math.min(Math.max(parsedMs, 60_000), 6 * 60 * 60 * 1000);
    }
  }
  const isDaily = /per day|daily/i.test(message);
  return isDaily ? 60 * 60 * 1000 : 2 * 60 * 1000;
}

/**
 * Executes the complete hands-free Autopilot pipeline on the server:
 * 1. Fresh non-repeating topic + full storyboard (Gemini)
 * 2. Vertical 9:16 artwork for every scene (Gemini Image)
 * 3. Real spoken WAV voiceover + synced kinetic captions (Gemini TTS)
 * 4. Real 1080x1920 H.264+AAC MP4 + 1.0s cover JPG (FFmpeg)
 * 5. Optional automatic webhook dispatch to TikTok/Shorts/Reels/FB
 */
export async function executeAutopilotRun(
  runId: string,
  req: AutopilotRunRequest,
  onProgress: (update: AutopilotRunProgress) => void
): Promise<AutopilotRunProgress> {
  const emit = (patch: Partial<AutopilotRunProgress>) => {
    const next: AutopilotRunProgress = {
      runId,
      channelId: req.channelId,
      stage: patch.stage || 'Queued',
      detail: patch.detail || '',
      progress: Math.max(0, Math.min(100, Math.round(patch.progress ?? 0))),
      ...patch,
    };
    onProgress(next);
    return next;
  };

  const serverUsageRecords: ServerAiUsageRecord[] = [];
  const clientUsagePayloads: AiUsagePayload[] = [];
  const costUserId = req.userId || 'owner';
  const costUserLabel = req.userLabel || req.channelName || undefined;
  const isAutomatedTrigger = req.triggerSource === 'scheduled' || req.triggerSource === 'cron';
  const shouldEnforceDailySpendCap = isAutomatedTrigger || req.enforceDailyCronSpendCap === true;
  const spendCapTimezone = req.automationTimezone || 'America/New_York';
  const usageAutomationSource: 'cron' | 'scheduled' | 'manual' =
    req.triggerSource === 'cron'
      ? 'cron'
      : req.triggerSource === 'scheduled'
      ? 'scheduled'
      : 'manual';

  // Hard daily automated Gemini spend guardrail ($7.00/day MAX_DAILY_CRON_GEMINI_USD)
  // Checked BEFORE making any paid Gemini text/image/video/TTS call.
  if (shouldEnforceDailySpendCap) {
    await refreshAiUsageStores();
    const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone: spendCapTimezone });
    const projectedRunUsd = req.fullAnimatedVideo
      ? LANE_A_TRUE_ANIMATION_TARGET_USD
      : LANE_A_IMAGE_MOTION_TARGET_USD;
    const spendCheck = evaluateDailyCronSpendCap({
      spentTodayUsd,
      projectedRunUsd,
    });
    if (!spendCheck.allowed) {
      throw new DailyCronSpendCapError(spendCheck);
    }
  }

  const trackUsage = (
    info: {
      featureType: AiUsagePayload['featureType'];
      model: string;
      usage: AiUsagePayload['usage'];
      estimated: boolean;
    },
    projectId: string
  ) => {
    const logged = recordServerAiUsageEvent({
      featureType: info.featureType,
      model: info.model,
      usage: info.usage,
      estimated: info.estimated,
      userId: costUserId,
      userLabel: costUserLabel,
      projectId,
      automationSource: usageAutomationSource,
    });
    serverUsageRecords.push(logged.serverRecord);
    clientUsagePayloads.push(logged.clientUsage);
  };

  // Step 1: Pick a brand-new topic + write script & scene plan (or use locked Vault preset)
  let topic: string;
  let job: RenderJob;
  let script: string;

  if (req.presetTemplate) {
    const tpl = req.presetTemplate;
    const isSilent =
      req.voiceoverEnabled === false || (!tpl.voiceoverEnabled && !tpl.captionsEnabled);
    topic = tpl.title;
    script = isSilent ? '' : (tpl.narrationScript || tpl.hookLine || tpl.title).trim();
    emit({
      stage: 'Picking Fresh Topic',
      detail: `Loaded Viral Story Vault preset "${tpl.title}" (${tpl.scenes.length} scenes)...`,
      progress: 10,
      topic,
      title: tpl.title,
      script,
      sceneCount: tpl.scenes.length,
    });
    job = {
      jobId: `vault_${tpl.id}_${Date.now().toString(36)}`,
      title: tpl.title,
      description: isSilent
        ? `Silent viral pet skit — ${tpl.sfxPromptSummary}`
        : tpl.hookLine || tpl.narrationScript || tpl.title,
      hashtags:
        tpl.category === 'apex-cinema'
          ? ['#survival', '#cinema', '#trailer', '#shorts', '#thriller']
          : tpl.category === 'silent-skit'
          ? ['#pets', '#funnyanimals', '#viralpets', '#shorts', '#comedy']
          : ['#animalhero', '#truestory', '#pixar', '#shorts', '#heartwarming'],
      fps: 30,
      width: 1080,
      height: 1920,
      skitMode: isSilent,
      storyFormat: tpl.category === 'animal-hero' ? 'true-animal-story' : 'default',
      viralStyleId: tpl.artStyleId,
      visualStylePreset: req.visualStyle,
      scenes: tpl.scenes.map((sc, idx) => ({
        ...sc,
        id: `${tpl.id}_${idx + 1}`,
        mediaUrl: '',
      })),
      audio: {
        voiceoverEnabled: !isSilent,
        voiceoverUrl: '',
        backgroundMusicUrl: '',
        voiceName: req.voice,
        musicVolume: tpl.musicVolume ?? 0.16,
        sfxEnabled: true,
      },
      captions: {
        enabled: !isSilent && req.captionsEnabled !== false && tpl.captionsEnabled,
        captionsEnabled: !isSilent && req.captionsEnabled !== false && tpl.captionsEnabled,
        style: req.captionStyle || 'purple-pill-karaoke',
        highlightColor: req.highlightColor || '#9333EA',
        position: 'bottom',
        words: [],
      },
    };
  } else if (req.customTopic && req.customTopic.trim()) {
    topic = req.customTopic.trim();
    emit({
      stage: 'Picking Fresh Topic',
      detail: `Writing 9:16 script for custom topic: "${topic.slice(0, 48)}..."`,
      progress: 8,
    });

    const storyRes = await generateViralStory({
      topic,
      length: req.videoLength,
      visualStyle: req.visualStyle,
      storyFormat: req.storyFormat,
    });
    job = storyRes.job;
    script = storyRes.script;
    trackUsage(storyRes.usageInfo, job.jobId || runId);
  } else {
    emit({
      stage: 'Picking Fresh Topic',
      detail: `Scanning "${req.niche}" and avoiding ${req.recentTopics.length} past topics...`,
      progress: 6,
    });

    const autoRes = await generateAutopilotTopicAndStory({
      niche: req.niche,
      length: req.videoLength,
      visualStyle: req.visualStyle,
      recentTopics: req.recentTopics,
    });
    topic = autoRes.topic;
    job = autoRes.job;
    script = autoRes.script;
    for (const u of autoRes.usageInfos) {
      trackUsage(u, job.jobId || runId);
    }
  }

  const laneB = isLaneBRequest({
    laneId: req.laneId,
    presetCategory: req.presetTemplate?.category,
    fullAnimatedVideo: req.fullAnimatedVideo,
    voiceoverEnabled: req.voiceoverEnabled,
    captionsEnabled: req.captionsEnabled,
  });
  if (laneB) {
    // Hard cap before any True AI Video API call. Owner-unlimited credits
    // do not bypass scene/seconds/USD limits.
    assertLaneBPreflight(job.scenes);
  }

  emit({
    stage: 'Generating 9:16 Visuals',
    detail: `Topic locked: "${topic}" — generating ${job.scenes.length} vertical scenes...`,
    progress: 14,
    topic,
    title: job.title,
    script,
    sceneCount: job.scenes.length,
  });

  // Lock immutable Character Anchor + deterministic seed across every scene (never rewritten per scene)
  const characterLock = resolveOrCreateCharacterLock(job.characterLock, {
    jobId: job.jobId || runId,
    title: job.title,
    rawAnchor: req.presetTemplate?.characterAnchor,
    scene1Prompt: job.scenes[0]?.promptNotes,
    isAnimal:
      job.storyFormat === 'true-animal-story' ||
      req.presetTemplate?.category === 'animal-hero',
  });
  job.characterLock = characterLock;
  job.scenes = job.scenes.map((sc) => ({
    ...sc,
    characterSeed: characterLock.seed,
  }));

  // Saved Scene 1 reference data URL passed as multimodal image input to Scenes 2..N
  let scene1RefDataUrl: string | undefined;

  const readLocalRenderAsDataUrl = async (publicPath: string): Promise<string | null> => {
    if (!publicPath) return null;
    if (publicPath.startsWith('data:image/')) return publicPath;
    if (!publicPath.startsWith('/api/renders/')) return null;
    const fname = path.basename(publicPath.replace('/api/renders/', '').split('?')[0]);
    const localPath = resolveExistingRenderFile(fname);
    if (!localPath || !fs.existsSync(localPath)) return null;
    const ext = path.extname(localPath).toLowerCase();
    if (ext === '.mp4' || ext === '.mov' || ext === '.webm') {
      return extractVideoFrameAsDataUrl(localPath, 0.5);
    }
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(localPath).toString('base64')}`;
  };

  // Helper to render a 9:16 static artwork scene for camera-motion compilation
  const renderArtworkScene = async (
    i: number,
    basePrompt: string,
    clipDur: number,
    correctionHint?: string
  ) => {
    const img = await generateSceneImage(basePrompt, req.visualStyle, {
      referenceImageDataUrl: i > 0 ? scene1RefDataUrl : undefined,
      characterAnchor: characterLock.anchor,
      seed: characterLock.seed,
      enforceAgeWardrobeGuard: true,
      sceneIndex: i,
      correctionHint,
    });
    trackUsage(img.usageInfo, job.jobId || runId);
    let mediaUrl = img.imageUrl;
    if (img.imageUrl.startsWith('data:')) {
      const match = img.imageUrl.match(/^data:image\/([a-zA-Z0-9.+]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].toLowerCase().includes('png') ? 'png' : 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const saved = saveMediaBufferToRenders(buffer, `auto_img_${runId}_s${i + 1}`, ext);
        mediaUrl = saved.publicPath;
      }
      if (i === 0 && !scene1RefDataUrl) {
        scene1RefDataUrl = img.imageUrl;
        characterLock.referenceImageUrl = mediaUrl;
        job.characterLock = { ...characterLock };
      }
    }
    return {
      i,
      mediaType: 'image' as const,
      publicPath: mediaUrl,
      durationSec: clipDur,
      dataUrl: img.imageUrl.startsWith('data:image/') ? img.imageUrl : undefined,
    };
  };

  // Step 2: Generate 9:16 visuals — either full animated AI video clips or static artwork
  const nowMs = Date.now();
  let useAiVideo = Boolean(req.fullAnimatedVideo) && nowMs >= aiVideoCooldownUntilMs;

  if (req.fullAnimatedVideo && !useAiVideo) {
    if (!aiVideoCooldownNoticeLogged) {
      const waitMins = Math.max(1, Math.ceil((aiVideoCooldownUntilMs - nowMs) / 60_000));
      console.info(
        `[AutopilotRunner] Gemini Omni video quota paused (~${waitMins}m remaining); using 9:16 animated artwork fallback.`
      );
      aiVideoCooldownNoticeLogged = true;
    }
    emit({
      stage: 'Generating 9:16 Visuals',
      detail: 'AI video daily limit reached — rendering 9:16 animated artwork with smooth motion...',
      progress: 16,
      topic,
      title: job.title,
      script,
      sceneCount: job.scenes.length,
    });
  }

  let usedTrueVideoSeconds = 0;
  const maxTrueVideoSeconds =
    typeof req.maxTrueAnimationVideoSeconds === 'number' &&
    Number.isFinite(req.maxTrueAnimationVideoSeconds) &&
    req.maxTrueAnimationVideoSeconds >= 0
      ? req.maxTrueAnimationVideoSeconds
      : undefined;

  if (useAiVideo) {
    let quotaHitLoggedForRun = false;

    const handleSceneAiVideo = async (i: number, correctionHint?: string) => {
      const sc = job.scenes[i];
      const clipDur = Math.max(6, Math.min(10, Math.round(sc.durationSec || 8)));
      const basePrompt = sc.promptNotes || `${job.title} cinematic scene ${i + 1}`;

      if (!useAiVideo || Date.now() < aiVideoCooldownUntilMs) {
        return renderArtworkScene(i, basePrompt, clipDur, correctionHint);
      }

      // Enforce per-run True AI Animation seconds budget (e.g. 40s ~= $6.01 target on Tue/Fri)
      if (maxTrueVideoSeconds !== undefined && usedTrueVideoSeconds + clipDur > maxTrueVideoSeconds) {
        useAiVideo = false;
        console.info(
          `[AutopilotRunner] Reached True AI video budget (${usedTrueVideoSeconds}s / ${maxTrueVideoSeconds}s); rendering remaining scenes as 9:16 artwork.`
        );
        return renderArtworkScene(i, basePrompt, clipDur, correctionHint);
      }

      // Enforce hard $7.00/day combined Owner/QA/Cron True AI cap before EVERY individual Veo clip
      {
        const { spentTodayUsd: ownerQaTrueAiToday } = getOwnerQaDailyTrueAiSpendUsd({
          timezone: spendCapTimezone,
        });
        const ownerQaCapCheck = evaluateOwnerQaDailyTrueAiCap({
          spentTodayUsd: ownerQaTrueAiToday,
          projectedCallUsd: estimateTrueAiClipUsd(clipDur),
        });
        if (!ownerQaCapCheck.allowed) {
          useAiVideo = false;
          console.warn(
            `[AutopilotRunner] ${ownerQaCapCheck.error} Switching remaining scenes to 9:16 artwork.`
          );
          return renderArtworkScene(i, basePrompt, clipDur, correctionHint);
        }
      }

      // Enforce hard $7.00/day automated Gemini spend cap before every individual paid video clip
      if (shouldEnforceDailySpendCap) {
        const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone: spendCapTimezone });
        const clipSpendCheck = evaluateDailyCronSpendCap({
          spentTodayUsd,
          projectedRunUsd: Number((clipDur * 0.15).toFixed(4)),
        });
        if (!clipSpendCheck.allowed) {
          useAiVideo = false;
          console.warn(
            `[AutopilotRunner] ${clipSpendCheck.reason} Switching remaining scenes to 9:16 artwork.`
          );
          return renderArtworkScene(i, basePrompt, clipDur, correctionHint);
        }
      }

      try {
        const vid = await generateSceneVideo({
          prompt: basePrompt,
          imageDataUrls: i > 0 && scene1RefDataUrl ? [scene1RefDataUrl] : undefined,
          durationSec: clipDur,
          visualStylePreset: req.visualStyle,
          characterAnchor: characterLock.anchor,
          seed: characterLock.seed,
          enforceAgeWardrobeGuard: true,
          sceneIndex: i,
          correctionHint,
        });
        usedTrueVideoSeconds += Math.max(clipDur, Math.round(vid.durationSec || clipDur));
        trackUsage(vid.usageInfo, job.jobId || runId);
        const savedClip = saveMediaBufferToRenders(
          vid.videoBuffer,
          `auto_vid_${runId}_s${i + 1}`,
          'mp4'
        );
        req.onTrueVideoClipSucceeded?.();
        return {
          i,
          mediaType: 'video' as const,
          publicPath: savedClip.publicPath,
          durationSec: vid.durationSec,
          filePath: savedClip.filePath,
        };
      } catch (vidErr: any) {
        const errMsg = String(vidErr?.message || 'error');
        if (isAiVideoRateLimitError(vidErr)) {
          useAiVideo = false;
          const delayMs = parseRetryDelayMs(errMsg);
          aiVideoCooldownUntilMs = Date.now() + delayMs;
          aiVideoCooldownNoticeLogged = true;
          if (!quotaHitLoggedForRun) {
            quotaHitLoggedForRun = true;
            console.info(
              `[AutopilotRunner] Gemini Omni video quota reached (${errMsg}); switching remaining scenes to 9:16 animated artwork.`
            );
          }
        } else {
          console.info(
            `[AutopilotRunner] Scene ${i + 1} AI video unavailable (${errMsg}); using 9:16 animated artwork.`
          );
        }
        return renderArtworkScene(i, basePrompt, clipDur, correctionHint);
      }
    };

    // Always generate Scene 1 first and lock its visual reference before generating Scenes 2..N
    if (job.scenes.length > 0) {
      emit({
        stage: 'Generating 9:16 Visuals',
        detail: `Animating real AI 9:16 motion video for scene 1 of ${job.scenes.length} (Character Lock ref)...`,
        progress: 15,
        topic,
        title: job.title,
        script,
        sceneCount: job.scenes.length,
      });
      const firstRes = await handleSceneAiVideo(0);
      job.scenes[firstRes.i] = {
        ...job.scenes[firstRes.i],
        mediaType: firstRes.mediaType,
        mediaUrl: firstRes.publicPath,
        durationSec: firstRes.durationSec,
        characterSeed: characterLock.seed,
      };
      if (!scene1RefDataUrl) {
        if ('dataUrl' in firstRes && firstRes.dataUrl) {
          scene1RefDataUrl = firstRes.dataUrl;
          characterLock.referenceImageUrl = firstRes.publicPath;
        } else if (firstRes.mediaType === 'video' && 'filePath' in firstRes && firstRes.filePath) {
          const extracted = await extractVideoFrameAsDataUrl(firstRes.filePath, 0.5);
          if (extracted) {
            scene1RefDataUrl = extracted;
            const refMatch = extracted.match(/^data:image\/jpeg;base64,(.+)$/);
            if (refMatch) {
              const savedRef = saveMediaBufferToRenders(
                Buffer.from(refMatch[1], 'base64'),
                `auto_charref_${runId}_s1`,
                'jpg'
              );
              characterLock.referenceImageUrl = savedRef.publicPath;
            }
          }
        }
        job.characterLock = { ...characterLock };
      }
    }

    // Run sequentially when spend/seconds budget is active so no 2 parallel clips can race past $7.00/day
    const batchSize = shouldEnforceDailySpendCap || maxTrueVideoSeconds !== undefined ? 1 : 2;
    for (let start = 1; start < job.scenes.length; start += batchSize) {
      const batchIndices = [];
      for (let j = start; j < Math.min(start + batchSize, job.scenes.length); j++) {
        batchIndices.push(j);
      }

      const pct = 15 + Math.round((start / Math.max(1, job.scenes.length)) * 42);
      emit({
        stage: 'Generating 9:16 Visuals',
        detail: useAiVideo
          ? `Animating real AI 9:16 motion video for scenes ${batchIndices
              .map((idx) => idx + 1)
              .join(' & ')} of ${job.scenes.length} (locked to Scene 1)...`
          : `Rendering 9:16 animated artwork for scenes ${batchIndices
              .map((idx) => idx + 1)
              .join(' & ')} of ${job.scenes.length} (locked to Scene 1)...`,
        progress: pct,
        topic,
        title: job.title,
        script,
        sceneCount: job.scenes.length,
      });

      const results = await Promise.all(batchIndices.map((i) => handleSceneAiVideo(i)));
      for (const res of results) {
        job.scenes[res.i] = {
          ...job.scenes[res.i],
          mediaType: res.mediaType,
          mediaUrl: res.publicPath,
          durationSec: res.durationSec,
          characterSeed: characterLock.seed,
        };
      }
    }
  } else {
    // Generate Scene 1 first and lock its visual reference, then pass it to Scenes 2..N sequentially
    for (let i = 0; i < job.scenes.length; i++) {
      const sc = job.scenes[i];
      const pct = 15 + Math.round((i / Math.max(1, job.scenes.length)) * 42);
      emit({
        stage: 'Generating 9:16 Visuals',
        detail:
          i === 0
            ? `Rendering Scene 1 of ${job.scenes.length} (locking character reference)...`
            : `Rendering AI 9:16 artwork for scene ${i + 1} of ${job.scenes.length} (locked to Scene 1)...`,
        progress: pct,
        topic,
        title: job.title,
        script,
        sceneCount: job.scenes.length,
      });

      const rendered = await renderArtworkScene(
        i,
        sc.promptNotes || `${job.title} scene ${i + 1}`,
        sc.durationSec
      );
      job.scenes[i] = {
        ...sc,
        mediaType: 'image',
        mediaUrl: rendered.publicPath,
        characterSeed: characterLock.seed,
      };
    }
  }

  // Step 2.5: Pre-export Character Consistency Check (compare Scenes 2..N vs Scene 1; regen odd scene ONCE max)
  if (scene1RefDataUrl && job.scenes.length > 1) {
    emit({
      stage: 'Generating 9:16 Visuals',
      detail: 'Checking character consistency against Scene 1 reference...',
      progress: 59,
      topic,
      title: job.title,
      script,
      sceneCount: job.scenes.length,
    });

    for (let i = 1; i < job.scenes.length; i++) {
      const sc = job.scenes[i];
      if (!sc.mediaUrl) continue;

      if (shouldEnforceDailySpendCap) {
        const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone: spendCapTimezone });
        const checkCap = evaluateDailyCronSpendCap({ spentTodayUsd, projectedRunUsd: 0.05 });
        if (!checkCap.allowed) {
          console.info(`[AutopilotRunner] Skipping remaining consistency checks due to daily spend cap.`);
          break;
        }
      }

      const candidateDataUrl = await readLocalRenderAsDataUrl(sc.mediaUrl);
      if (!candidateDataUrl) continue;

      const check = await checkSceneCharacterConsistency({
        referenceImageDataUrl: scene1RefDataUrl,
        candidateImageDataUrl: candidateDataUrl,
        characterAnchor: characterLock.anchor,
        sceneIndex: i,
      });
      if (check.usageInfo) {
        trackUsage(check.usageInfo, job.jobId || runId);
      }

      const prevAttempts = sc.characterConsistency?.regenAttempts || 0;
      if (shouldRegenerateSceneForConsistency(check, prevAttempts)) {
        const driftNote = [
          check.reason,
          ...(check.driftFlags || []),
        ]
          .filter(Boolean)
          .join('; ');
        let allowRegen = true;
        if (shouldEnforceDailySpendCap) {
          const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone: spendCapTimezone });
          const regenCap = evaluateDailyCronSpendCap({ spentTodayUsd, projectedRunUsd: 0.06 });
          allowRegen = regenCap.allowed;
        }

        if (allowRegen) {
          emit({
            stage: 'Generating 9:16 Visuals',
            detail: `Fixing character drift in scene ${i + 1} (retry 1/1)...`,
            progress: 61,
            topic,
            title: job.title,
            script,
            sceneCount: job.scenes.length,
          });
          console.info(
            `[AutopilotRunner] Consistency check flagged scene ${i + 1} (score ${check.score}): ${driftNote}. Regenerating once.`
          );
          try {
            const regenPrompt = sc.promptNotes || `${job.title} scene ${i + 1}`;
            // Zero automatic retries on True AI Video (maxRetries = 0): consistency drift
            // fixes NEVER fire a second Veo / Gemini Omni video call — artwork only.
            const canRegenVideo = false;

            if (canRegenVideo) {
              const regenClipDur = Math.max(4, Math.min(10, Math.round(sc.durationSec || 8)));
              const vid = await generateSceneVideo({
                prompt: regenPrompt,
                imageDataUrls: [scene1RefDataUrl],
                durationSec: regenClipDur,
                visualStylePreset: req.visualStyle,
                characterAnchor: characterLock.anchor,
                seed: characterLock.seed,
                enforceAgeWardrobeGuard: true,
                sceneIndex: i,
                correctionHint: driftNote,
              });
              usedTrueVideoSeconds += Math.max(regenClipDur, Math.round(vid.durationSec || regenClipDur));
              trackUsage(vid.usageInfo, job.jobId || runId);
              const savedClip = saveMediaBufferToRenders(
                vid.videoBuffer,
                `auto_vid_${runId}_s${i + 1}_fix1`,
                'mp4'
              );
              job.scenes[i] = {
                ...sc,
                mediaType: 'video',
                mediaUrl: savedClip.publicPath,
                durationSec: vid.durationSec,
                characterSeed: characterLock.seed,
                characterConsistency: {
                  checked: true,
                  consistent: false,
                  score: check.score,
                  reason: check.reason,
                  driftFlags: check.driftFlags,
                  regenerated: true,
                  regenAttempts: 1,
                },
              };
            } else {
              const regenArt = await renderArtworkScene(i, regenPrompt, sc.durationSec, driftNote);
              job.scenes[i] = {
                ...sc,
                mediaType: 'image',
                mediaUrl: regenArt.publicPath,
                characterSeed: characterLock.seed,
                characterConsistency: {
                  checked: true,
                  consistent: false,
                  score: check.score,
                  reason: check.reason,
                  driftFlags: check.driftFlags,
                  regenerated: true,
                  regenAttempts: 1,
                },
              };
            }
            continue;
          } catch (regenErr: any) {
            console.warn(
              `[AutopilotRunner] Scene ${i + 1} consistency regen failed (${regenErr?.message || regenErr}); keeping original.`
            );
          }
        }
      }

      job.scenes[i] = {
        ...sc,
        characterConsistency: {
          checked: true,
          consistent: check.consistent,
          score: check.score,
          reason: check.reason,
          driftFlags: check.driftFlags,
          regenerated: false,
          regenAttempts: prevAttempts,
        },
      };
    }

    const summary = summarizeCharacterConsistency(job.scenes);
    console.info(
      `[AutopilotRunner] Character Lock summary for "${job.title}": checked=${summary.totalChecked}, consistent=${summary.consistentCount}, flagged=${summary.flaggedCount}, regenerated=${summary.regeneratedCount}, seed=${characterLock.seed}`
    );
  }

  // Step 3: Synthesize real spoken WAV voiceover via Gemini TTS (skipped for Silent Skit Mode)
  const shouldSpeak = req.voiceoverEnabled !== false && !job.skitMode && Boolean(script.trim());
  const shouldBurnCaptions =
    shouldSpeak && req.captionsEnabled !== false && job.captions?.enabled !== false;
  let voiceoverPublicPath = '';

  if (shouldSpeak) {
    emit({
      stage: 'Synthesizing Voiceover',
      detail: `Generating real WAV narration with Gemini voice "${req.voice}"...`,
      progress: 64,
      topic,
      title: job.title,
      script,
      sceneCount: job.scenes.length,
    });

    const tts = await generateGeminiTts({
      script,
      voice: req.voice,
      style:
        req.ttsStyleHint ||
        'Engaging, cinematic short-form storyteller with crisp pacing',
    });
    trackUsage(tts.usageInfo, job.jobId || runId);

    const savedVo = saveMediaBufferToRenders(tts.wavBuffer, `auto_vo_${runId}`, 'wav');
    voiceoverPublicPath = savedVo.publicPath;
    job.audio.voiceoverEnabled = true;
    job.audio.voiceoverUrl = voiceoverPublicPath;
    job.captions.enabled = shouldBurnCaptions;
    job.captions.captionsEnabled = shouldBurnCaptions;
    if (req.captionStyle) job.captions.style = req.captionStyle;
    if (req.highlightColor) job.captions.highlightColor = req.highlightColor;
    job.captions.position = 'bottom';
    job.captions.words = shouldBurnCaptions
      ? alignCaptionWordsToWav(script, tts.wavBuffer, tts.durationSec)
      : [];

    // Scene cuts at narration segment boundaries from timed words.
    if (shouldBurnCaptions && job.captions.words.length) {
      job.scenes = alignScenesToNarration(job.scenes, job.captions.words, script, {
        tailSec: 0.3,
      });
    }
  } else {
    emit({
      stage: 'Synthesizing Voiceover',
      detail: 'Silent Skit Mode active — skipping voiceover & captions, preserving AI SFX...',
      progress: 68,
      topic,
      title: job.title,
      script: '',
      sceneCount: job.scenes.length,
    });
    job.audio.voiceoverEnabled = false;
    job.audio.voiceoverUrl = '';
    job.audio.sfxEnabled = true;
    job.captions.enabled = false;
    job.captions.captionsEnabled = false;
    job.captions.words = [];
  }

  // Automatic alignment QA gate before compile: auto-repair, never
  // export misaligned.
  {
    const gate = runAlignmentGate(job);
    if (!gate.ok) {
      throw new Error(
        `Alignment QA failed after auto-repair: ${gate.issues.map((i) => i.detail).join(' ')}`
      );
    }
    Object.assign(job, gate.job);
  }

  const endCardContext = resolveEndCardContext({
    autopilotPromo: req.autopilotPromoEndCard === true,
  });
  job.branding = cleanBrandingForEndCardContext(endCardContext);
  job.captions.position = 'bottom';

  const sceneDurationSec = parseFloat(
    job.scenes.reduce((sum, s) => sum + s.durationSec, 0).toFixed(2)
  );
  const finalDurationSec = outputDurationSec(sceneDurationSec, job.branding);

  // Step 4: Compile real 1080x1920 H.264 + AAC MP4 and 1.0s cover JPG with FFmpeg
  emit({
    stage: 'Compiling 1080x1920 MP4',
    detail: shouldBurnCaptions
      ? `Encoding ${finalDurationSec}s vertical H.264 MP4 with burned-in kinetic captions...`
      : `Encoding ${finalDurationSec}s silent slapstick 1080x1920 H.264 MP4 with AI SFX...`,
    progress: 75,
    topic,
    title: job.title,
    script,
    sceneCount: job.scenes.length,
    durationSec: finalDurationSec,
    voiceoverUrl: voiceoverPublicPath,
  });

  const compiled = await renderRealMp4Job(job, (renderProg) => {
    const mappedPct = 75 + Math.round((renderProg.progress / 100) * 18);
    emit({
      stage: 'Compiling 1080x1920 MP4',
      detail: `${renderProg.stage} (${renderProg.progress}%)...`,
      progress: mappedPct,
      topic,
      title: job.title,
      script,
      sceneCount: job.scenes.length,
      durationSec: finalDurationSec,
      voiceoverUrl: voiceoverPublicPath,
    });
  });

  const videoUrl = compiled.videoUrl || '';
  const coverUrl = compiled.coverUrl || '';
  if (!videoUrl) {
    throw new Error('MP4 compilation finished without a valid videoUrl.');
  }
  const localRef = compiled.localVideoUrl || (videoUrl.startsWith('/api/renders/') ? videoUrl : '');
  const compiledFilename = localRef ? path.basename(localRef.split('?')[0]) : path.basename(videoUrl.split('?')[0]);
  const verifiedCompiledPath = localRef ? resolveExistingRenderFile(compiledFilename) : null;
  if (localRef && verifiedCompiledPath) {
    const verifiedCompiledStat = fs.statSync(verifiedCompiledPath);
    if (!verifiedCompiledStat.isFile() || verifiedCompiledStat.size <= 0) {
      throw new Error(`Compiled MP4 file (${compiledFilename}) is empty (0 bytes) after render.`);
    }
    // Index by both filename and runId so /api/download-mp4?id=<runId> resolves across domains
    const existingRec = resolveSharedMediaRecord(compiledFilename);
    const nowIso = new Date().toISOString();
    const resolvedMediaId = compiled.mediaId || existingRec?.mediaId || `med_${runId}`;
    upsertSharedMediaRecord({
      id: resolvedMediaId,
      mediaId: resolvedMediaId,
      filename: compiledFilename,
      title: job.title,
      runId,
      localUrl: `/api/renders/${compiledFilename}`,
      mediaUrl: videoUrl,
      size: verifiedCompiledStat.size,
      sizeBytes: verifiedCompiledStat.size,
      contentType: 'video/mp4',
      storageMode: (compiled.storageMode as any) || existingRec?.storageMode || 'local_only',
      gcsObjectName: existingRec?.gcsObjectName,
      publicHeadVerified: Boolean(compiled.verifiedPublicHead ?? existingRec?.publicHeadVerified),
      publicHeadStatus: compiled.publicHeadStatus ?? existingRec?.publicHeadStatus,
      createdAt: nowIso,
      createdAtIso: nowIso,
    });
  } else if (!videoUrl.startsWith('https://')) {
    throw new Error(`Compiled MP4 file (${compiledFilename}) was not found on disk after render.`);
  }
  // Ready gate: completed/Ready only after permanent R2 MP4 HEAD 200,
  // size > 0, and manifest persistence flush.
  let mediaGate = evaluateReadyMediaGate({
    mp4Url: videoUrl,
    sizeBytes: compiled.fileSizeMb ? Math.round(compiled.fileSizeMb * 1024 * 1024) : 0,
    publicHeadVerified: Boolean(compiled.verifiedPublicHead),
    publicHeadStatus: compiled.publicHeadStatus,
    persisted: false,
  });
  let gatedMediaId = compiled.mediaId || resolveSharedMediaRecord(compiledFilename)?.mediaId;
  let gatedSizeBytes = 0;
  let deterministic = compiledFilename ? await checkDeterministicR2Object(compiledFilename).catch(() => null) : null;
  if (!deterministic && compiledFilename) {
    // One retry: a transient HEAD timeout must not demote a verified upload.
    deterministic = await checkDeterministicR2Object(compiledFilename).catch(() => null);
  }
  if (!deterministic && mediaGate.ready === false && /^https:\/\//i.test(videoUrl) &&
      (compiled.verifiedPublicHead || compiled.publicHeadStatus === 200)) {
    // persistCompiledMediaToSharedStorage already awaited R2 upload + HEAD 200
    // before returning; flush manifest persistence and promote to Ready.
    const sizeBytes = compiled.fileSizeMb ? Math.round(compiled.fileSizeMb * 1024 * 1024) : 0;
    if (sizeBytes > 0) {
      await flushSharedMediaManifestStore();
      gatedSizeBytes = sizeBytes;
      mediaGate = evaluateReadyMediaGate({
        mp4Url: videoUrl, sizeBytes, publicHeadStatus: 200, persisted: true,
      });
    }
  }
  if (deterministic && deterministic.sizeBytes > 0) {
    const nowIso = new Date().toISOString();
    gatedMediaId = deterministic.renderId;
    gatedSizeBytes = deterministic.sizeBytes;
    upsertSharedMediaRecord({
      id: deterministic.renderId,
      mediaId: deterministic.renderId,
      filename: compiledFilename,
      title: job.title,
      runId,
      localUrl: `/api/renders/${compiledFilename}`,
      mediaUrl: deterministic.mediaUrl,
      size: deterministic.sizeBytes,
      sizeBytes: deterministic.sizeBytes,
      contentType: 'video/mp4',
      storageMode: 's3_bucket',
      publicHeadVerified: deterministic.verifiedVia === 'public_head',
      publicHeadStatus: 200,
      createdAt: resolveSharedMediaRecord(compiledFilename)?.createdAt || nowIso,
      createdAtIso: resolveSharedMediaRecord(compiledFilename)?.createdAtIso || nowIso,
      status: 'ready',
      relinkedAtIso: nowIso,
    });
    await flushSharedMediaManifestStore();
    mediaGate = evaluateReadyMediaGate({
      mp4Url: deterministic.mediaUrl,
      sizeBytes: deterministic.sizeBytes,
      publicHeadStatus: 200,
      persisted: true,
    });
  }
  const gatedVideoUrl = mediaGate.ready && deterministic ? deterministic.mediaUrl : videoUrl;

  let publishStatus: 'awaiting_approval' | 'published' | 'failed' = 'awaiting_approval';
  let publishError: string | undefined;

  // Step 5: Zero Auto-Posting Guardrail — automated/cron/scheduled runs NEVER auto-post
  // directly to Instagram, Facebook, TikTok, or YouTube; every generated autopilot video
  // lands in the Owner Dashboard Ready Queue as "Pending Owner Approval" until clicked.
  const postingResults: PostingLogEntry[] = [];
  const storyId = job.jobId || runId;
  const exportId = job.jobId || runId;
  const postDate = getUtcDateKey();
  const effectiveAutoPublish = isAutomatedTrigger ? false : Boolean(req.autoPublish);

  if (mediaGate.ready && effectiveAutoPublish && req.webhookUrl && req.webhookUrl.trim()) {
    const uniquePlatforms = Array.from(new Set(req.platforms.filter(Boolean)));
    const targetPlatforms = uniquePlatforms.length > 0 ? uniquePlatforms : ['TikTok'];

    // Resolve and strictly validate exported videoUrl as a non-empty public https:// .mp4 or signed download
    let validatedVideoUrl = '';
    let invalidReason = '';
    try {
      const resolvedUrl = await ensurePublicDirectMediaUrl(gatedVideoUrl, undefined, {
        mediaKind: 'video',
      });
      const check = validatePublicHttpsVideoUrl(resolvedUrl);
      if (check.valid) {
        validatedVideoUrl = check.url;
      } else {
        invalidReason = check.reason;
      }
    } catch (err: any) {
      invalidReason = err?.message || 'Empty or invalid videoUrl';
    }

    if (!validatedVideoUrl) {
      const skippedEntries = recordSkippedInvalidVideoUrl({
        ownerId: costUserId,
        channelId: req.channelId,
        storyId,
        exportId,
        storyTitle: job.title,
        platforms: targetPlatforms,
        runId,
        dateKey: postDate,
      });
      postingResults.push(...skippedEntries);
      publishStatus = 'awaiting_approval';
      publishError = AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG;
      console.warn(
        `[AutopilotRunner] ${AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (exportId=${exportId}, reason=${invalidReason}). Make webhook NOT sent.`
      );
    } else {
      emit({
        stage: 'Auto-Publishing',
        detail: `Validating & dispatching compiled MP4 once (exportId=${exportId}, duplicate-safe)...`,
        progress: 95,
        topic,
        title: job.title,
        script,
        sceneCount: job.scenes.length,
        durationSec: finalDurationSec,
        videoUrl,
        coverUrl,
        voiceoverUrl: voiceoverPublicPath,
        fileSizeMb: compiled.fileSizeMb,
      });

      const failedMessages: string[] = [];
      let postedOrSkippedCount = 0;

      try {
        const safeUrl = validateExternalUrl(req.webhookUrl);

        // Optional coverUrl: only include if it resolves to a valid public HTTPS URL
        let safeCoverUrl: string | undefined;
        if (coverUrl) {
          try {
            const resolvedCover = await ensurePublicDirectMediaUrl(coverUrl, undefined, {
              mediaKind: 'image',
            });
            safeCoverUrl = validatePublicHttpsCoverUrl(resolvedCover);
          } catch {
            safeCoverUrl = undefined;
          }
        }

        const ytMeta = buildYouTubeShortMetadata({
          title: job.title,
          description: job.description || topic,
          hashtags: job.hashtags,
        });

        // Dedupe strictly ONCE per export ID
        const exportLock = acquireExportWebhookLock({
          exportId,
          ownerId: costUserId,
          channelId: req.channelId,
          storyId,
          storyTitle: job.title,
          platforms: targetPlatforms,
          dateKey: postDate,
        });

        if (exportLock.action === 'skip_duplicate') {
          for (const platform of targetPlatforms) {
            const lock = acquirePlatformPostLock({
              ownerId: costUserId,
              channelId: req.channelId,
              storyId,
              storyTitle: job.title,
              platform,
              runId,
              dateKey: postDate,
            });
            postingResults.push({ ...lock.entry, status: 'skipped_duplicate' });
          }
          postedOrSkippedCount = targetPlatforms.length;
        } else if (exportLock.action === 'skip_locked') {
          failedMessages.push('Webhook already in progress for this exportId (locked).');
        } else {
          // Acquire per-platform 30-day Upload Guard + daily locks & filter already-posted or YouTube-guarded platforms
          const eligiblePlatforms: string[] = [];
          const uploadGuardHashesByPlatform = new Map<string, string[]>();
          const uploadGuardDuplicateNotices: string[] = [];

          for (const platform of targetPlatforms) {
            const isYouTube = platform.toLowerCase().includes('youtube');

            // 1. Strict 30-day Upload Guard hash(mediaUrl + normalized title + platform)
            const guardLock = acquireUploadGuardDuplicateLock({
              ownerId: costUserId,
              mediaUrl: validatedVideoUrl,
              alternateMediaUrls: gatedVideoUrl && gatedVideoUrl !== validatedVideoUrl ? [gatedVideoUrl] : [],
              title: job.title,
              platform,
              runId,
              exportId,
            });
            if (!guardLock.allowed) {
              const dupNotice =
                guardLock.notice ||
                `Already posted to ${guardLock.platformLabel} — duplicate blocked by Upload Guard`;
              uploadGuardDuplicateNotices.push(dupNotice);
              postingResults.push({
                idempotencyKey: `ug_${guardLock.primaryHash.slice(0, 24)}`,
                ownerId: costUserId,
                channelId: req.channelId,
                storyId,
                exportId,
                storyTitle: job.title,
                platform: guardLock.platformLabel,
                postDate,
                status: 'skipped_duplicate',
                runId,
                attempts: 1,
                errorMessage: dupNotice,
                updatedAtIso: new Date().toISOString(),
              });
              postedOrSkippedCount++;
              console.warn(`[AutopilotRunner][UploadGuard] ${dupNotice}`);
              continue;
            }
            uploadGuardHashesByPlatform.set(platform, guardLock.hashes);

            const lock = acquirePlatformPostLock({
              ownerId: costUserId,
              channelId: req.channelId,
              storyId,
              storyTitle: job.title,
              platform,
              runId,
              dateKey: postDate,
            });

            if (lock.action === 'skip_duplicate') {
              markUploadGuardDuplicateOutcome({
                hashes: guardLock.hashes,
                status: 'failed',
                errorMessage: 'Skipped via daily idempotency key',
              });
              postingResults.push({ ...lock.entry, status: 'skipped_duplicate' });
              postedOrSkippedCount++;
              continue;
            }
            if (lock.action === 'skip_locked') {
              markUploadGuardDuplicateOutcome({
                hashes: guardLock.hashes,
                status: 'failed',
                errorMessage: 'Platform already locked',
              });
              postingResults.push(lock.entry);
              failedMessages.push(`${platform}: already posting (locked)`);
              continue;
            }
            if (isYouTube) {
              const ytGuard = checkYouTubeUploadGuard({
                minSpacingHours: req.youtubeMinSpacingHours,
                maxPerDay: req.youtubeMaxPerDay,
              });
              if (!ytGuard.allowed) {
                markUploadGuardDuplicateOutcome({
                  hashes: guardLock.hashes,
                  status: 'failed',
                  errorMessage: ytGuard.reason || 'YouTube upload spacing guard active.',
                });
                const failedEntry = markPlatformPostOutcome({
                  ownerId: costUserId,
                  channelId: req.channelId,
                  storyId,
                  storyTitle: job.title,
                  platform,
                  runId,
                  dateKey: postDate,
                  status: 'failed',
                  errorMessage: ytGuard.reason || 'YouTube upload spacing guard active.',
                });
                postingResults.push(failedEntry);
                failedMessages.push(`${platform}: ${ytGuard.reason}`);
                continue;
              }
            }
            eligiblePlatforms.push(platform);
          }

          if (eligiblePlatforms.length === 0) {
            const combinedNotice =
              uploadGuardDuplicateNotices.length > 0
                ? uploadGuardDuplicateNotices.join(' · ')
                : failedMessages.join(' | ');
            if (uploadGuardDuplicateNotices.length > 0 && failedMessages.length === 0) {
              publishError = combinedNotice;
            }
            markExportWebhookOutcome({
              exportId,
              ownerId: costUserId,
              channelId: req.channelId,
              storyId,
              storyTitle: job.title,
              platforms: targetPlatforms,
              dateKey: postDate,
              status: failedMessages.length > 0 ? 'failed' : 'skipped',
              videoUrl: validatedVideoUrl,
              errorMessage: combinedNotice || undefined,
            });
          } else {
            const webhookBody: Record<string, unknown> = {
              event: 'loopreel.autopilot.published',
              exportId: exportLock.exportKey,
              idempotency_key: exportLock.exportKey,
              story_id: storyId,
              post_date: postDate,
              channel_id: req.channelId,
              channel_name: req.channelName,
              platform: eligiblePlatforms[0],
              platforms: eligiblePlatforms,
              topic,
              title: ytMeta.title,
              caption: ytMeta.description,
              description: ytMeta.description,
              videoUrl: validatedVideoUrl,
              video_url: validatedVideoUrl,
              duration_sec: finalDurationSec,
              hashtags: ytMeta.hashtags,
              tags: ytMeta.tags,
              madeForKids: false,
              selfDeclaredMadeForKids: false,
              youtube: {
                title: ytMeta.title,
                description: ytMeta.description,
                tags: ytMeta.tags,
                madeForKids: false,
                selfDeclaredMadeForKids: false,
              },
              generated_at: new Date().toISOString(),
            };
            if (safeCoverUrl) {
              webhookBody.coverUrl = safeCoverUrl;
              webhookBody.cover_url = safeCoverUrl;
            }

            try {
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 20000);
              const hookRes = await fetch(safeUrl.toString(), {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'User-Agent': 'LoopReel-Studio-Autopilot/1.0',
                  'Idempotency-Key': exportLock.exportKey,
                },
                body: JSON.stringify(webhookBody),
                signal: controller.signal,
              });
              clearTimeout(timeout);

              if (hookRes.ok) {
                markExportWebhookOutcome({
                  exportId,
                  ownerId: costUserId,
                  channelId: req.channelId,
                  storyId,
                  storyTitle: job.title,
                  platforms: eligiblePlatforms,
                  dateKey: postDate,
                  status: 'posted',
                  videoUrl: validatedVideoUrl,
                });
                for (const platform of eligiblePlatforms) {
                  if (platform.toLowerCase().includes('youtube')) {
                    recordYouTubeUploadTimestamp();
                  }
                  const postId = `${platform.toLowerCase().replace(/[^a-z0-9]+/g, '_')}_${Date.now()}`;
                  const postedEntry = markPlatformPostOutcome({
                    ownerId: costUserId,
                    channelId: req.channelId,
                    storyId,
                    storyTitle: job.title,
                    platform,
                    runId,
                    dateKey: postDate,
                    status: 'posted',
                    postId,
                  });
                  markUploadGuardDuplicateOutcome({
                    hashes: uploadGuardHashesByPlatform.get(platform) || [],
                    status: 'posted',
                    postId,
                  });
                  postingResults.push(postedEntry);
                  postedOrSkippedCount++;
                }
              } else {
                const errText = `Webhook returned HTTP ${hookRes.status}.`;
                markExportWebhookOutcome({
                  exportId,
                  ownerId: costUserId,
                  channelId: req.channelId,
                  storyId,
                  storyTitle: job.title,
                  platforms: eligiblePlatforms,
                  dateKey: postDate,
                  status: 'failed',
                  videoUrl: validatedVideoUrl,
                  errorMessage: errText,
                });
                for (const platform of eligiblePlatforms) {
                  markUploadGuardDuplicateOutcome({
                    hashes: uploadGuardHashesByPlatform.get(platform) || [],
                    status: 'failed',
                    errorMessage: errText,
                  });
                  const failedEntry = markPlatformPostOutcome({
                    ownerId: costUserId,
                    channelId: req.channelId,
                    storyId,
                    storyTitle: job.title,
                    platform,
                    runId,
                    dateKey: postDate,
                    status: 'failed',
                    errorMessage: errText,
                  });
                  postingResults.push(failedEntry);
                }
                failedMessages.push(errText);
              }
            } catch (err: any) {
              const errText = `Webhook error (${err?.message || 'network failure'}).`;
              markExportWebhookOutcome({
                exportId,
                ownerId: costUserId,
                channelId: req.channelId,
                storyId,
                storyTitle: job.title,
                platforms: eligiblePlatforms,
                dateKey: postDate,
                status: 'failed',
                videoUrl: validatedVideoUrl,
                errorMessage: errText,
              });
              for (const platform of eligiblePlatforms) {
                markUploadGuardDuplicateOutcome({
                  hashes: uploadGuardHashesByPlatform.get(platform) || [],
                  status: 'failed',
                  errorMessage: errText,
                });
                const failedEntry = markPlatformPostOutcome({
                  ownerId: costUserId,
                  channelId: req.channelId,
                  storyId,
                  storyTitle: job.title,
                  platform,
                  runId,
                  dateKey: postDate,
                  status: 'failed',
                  errorMessage: errText,
                });
                postingResults.push(failedEntry);
              }
              failedMessages.push(errText);
            }
          }
        }
      } catch (err: any) {
        const errText = `Webhook preparation error (${err?.message || 'failure'})`;
        for (const platform of targetPlatforms) {
          const failedEntry = markPlatformPostOutcome({
            ownerId: costUserId,
            channelId: req.channelId,
            storyId,
            storyTitle: job.title,
            platform,
            runId,
            dateKey: postDate,
            status: 'failed',
            errorMessage: errText,
          });
          postingResults.push(failedEntry);
        }
        failedMessages.push(errText);
      }

      if (failedMessages.length === 0 && postedOrSkippedCount > 0) {
        publishStatus = 'published';
      } else {
        publishStatus = 'awaiting_approval';
        publishError = `Webhook skipped or failed: ${failedMessages.join(' | ')}`;
      }
    }
  }

  try {
    const showcasePath = path.join(process.cwd(), 'data', 'latest-showcase.json');
    fs.mkdirSync(path.dirname(showcasePath), { recursive: true });
    fs.writeFileSync(
      showcasePath,
      JSON.stringify(
        {
          success: true,
          showcase: {
            title: job.title,
            topic,
            durationSec: finalDurationSec,
            fileSizeMb: compiled.fileSizeMb,
            videoUrl: gatedVideoUrl,
            coverUrl,
            voiceoverUrl: voiceoverPublicPath,
            job,
          },
        },
        null,
        2
      )
    );
  } catch {
    // Non-critical cache
  }

  const hadTrueVideoClip = job.scenes.some((s) => s.mediaType === 'video');
  const videoType = hadTrueVideoClip ? 'true_animation' : 'image_scenes';
  recordServerExportedVideoCost({
    projectId: job.jobId || runId,
    title: job.title,
    videoType,
    durationSec: finalDurationSec,
    userId: costUserId,
    userLabel: costUserLabel,
    source: 'autopilot',
    events: serverUsageRecords,
  });

  return emit({
    stage: mediaGate.ready ? 'Completed' : 'Failed',
    detail: !mediaGate.ready
      ? `Episode "${job.title}" compiled but media gate failed: ${mediaGate.reason} Not added to Ready Queue.`
      : publishStatus === 'published'
        ? `Episode "${job.title}" compiled (${compiled.fileSizeMb} MB) & auto-dispatched!`
        : `Episode "${job.title}" compiled (${compiled.fileSizeMb} MB) and ready in your queue!`,
    progress: 100,
    topic,
    title: job.title,
    script,
    sceneCount: job.scenes.length,
    durationSec: finalDurationSec,
    videoUrl: gatedVideoUrl,
    coverUrl,
    voiceoverUrl: voiceoverPublicPath,
    fileSizeMb: compiled.fileSizeMb,
    publishStatus: mediaGate.ready ? publishStatus : 'failed',
    approvalStatus:
      mediaGate.ready && publishStatus !== 'published'
        ? PENDING_OWNER_APPROVAL_STATUS
        : undefined,
    approvalLabel:
      mediaGate.ready && publishStatus !== 'published'
        ? PENDING_OWNER_APPROVAL_LABEL
        : undefined,
    mediaStatus: mediaGate.status,
    endCardApplied: Boolean(compiled.endCardApplied),
    endCardContext,
    mediaId: gatedMediaId,
    sizeBytes: gatedSizeBytes || undefined,
    mediaUrl: gatedVideoUrl,
    size: gatedSizeBytes || undefined,
    status: mediaGate.status,
    triggerSource: req.triggerSource || 'manual',
    job,
    error: mediaGate.ready ? publishError : mediaGate.reason,
    aiUsageEvents: clientUsagePayloads,
    passUsed: Boolean(req.reservedPassId && hadTrueVideoClip),
    passId: req.reservedPassId,
    passRestored: Boolean(req.reservedPassId && !hadTrueVideoClip),
    postingResults,
  });
}
