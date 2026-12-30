import crypto from 'crypto';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AutoPostPayload, RenderJob, RenderProgress } from './src/types/renderManifest.ts';
import { buildFFmpegScript } from './lib/ffmpegBuilder.ts';
import { alignCaptionWordsToWav, parseMp3DurationSec } from './lib/audioAlignment.ts';
import { runAlignmentGate } from './lib/alignmentQa.ts';
import { normalizeProviderWordTimings, tokenizeScript } from './lib/captionTiming.ts';
import { BRILLIANT_SYMPHONY_PATH } from './lib/brilliantSymphony.ts';
import { BRILLIANT_SYMPHONY_DATA_URI } from './lib/brilliantSymphonyData.ts';
import {
  buildCaptionWordsFromScript,
  checkSceneCharacterConsistency,
  generateAiGuideReply,
  generateGeminiTts,
  generateSceneImage,
  generateSceneVideo,
  generateVaultIdeas,
  generateViralStory,
} from './lib/geminiClient.ts';
import {
  RENDERS_DIR,
  extractVideoFrameAsDataUrl,
  renderRealMp4Job,
  resolveExistingRenderFile,
  resolveRenderFile,
  saveMediaBufferToRenders,
  normalizeVideoBufferTo1080x1920,
  verifyFfmpegExecutable,
} from './lib/realVideoRenderer.ts';
import {
  AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
  ensurePublicDirectMediaUrl,
  isDisallowedPlaceholderVideoUrl,
  validatePublicHttpsCoverUrl,
  validatePublicHttpsVideoUrl,
} from './lib/publicMediaUploader.ts';
import {
  SharedMediaUploadError,
  checkDeterministicR2Object,
  listR2RenderObjects,
  evaluatePermanentStorageEnv,
  fetchFromConfiguredGcs,
  fetchFromConfiguredS3,
  isMissingOrExpiredMediaUrl,
  isValidPermanentMediaUrl,
  listSharedMediaRecords,
  persistCompiledMediaToSharedStorage,
  relinkSharedMediaByRenderId,
  resolveSharedMediaRecord,
  flushSharedMediaManifestStore,
  initSharedMediaManifestStore,
  refreshSharedMediaManifestStore,
  upsertSharedMediaRecord,
  validateRenderId,
} from './lib/sharedMediaStore.ts';
import { validateExternalUrl } from './lib/urlSafety.ts';
import { getConfiguredCronSecrets, verifyCronSecretRequest } from './lib/cronAuth.ts';
import { evaluateLaneBPreflight, LaneBPreflightError } from './lib/laneBPreflight.ts';
import {
  applyAutopilotCaptionCta,
  AUTOPILOT_CAPTION_CTA,
  buildAutopilotShareCaption,
  buildHighStakesAnimalBondTemplateFromIdea,
  DailyCronSpendCapError,
  enforceZeroVeoImageMotionTemplate,
  evaluateDailyCronSpendCap,
  HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS,
  LANE_A_IMAGE_MOTION_TARGET_USD,
  LANE_A_TRUE_ANIMATION_TARGET_USD,
  MAX_DAILY_CRON_GEMINI_USD,
  PENDING_OWNER_APPROVAL_LABEL,
  PENDING_OWNER_APPROVAL_STATUS,
  pickNextHighStakesAnimalBondPreset,
  resolveLaneADailyPlan,
} from './lib/laneAPolicy.ts';
import { evaluateReadyMediaGate, isReadyQueueRecord } from './lib/mediaGate.ts';
import { matchRelinkCandidates } from './lib/r2Relink.ts';
import { executeAutopilotRun } from './lib/autopilotRunner.ts';
import type { AutopilotRunProgress, AutopilotRunRequest } from './lib/autopilotRunner.ts';
import {
  applyVisualStylePrompt,
  DEFAULT_VISUAL_STYLE_PRESET,
} from './src/data/visualStylePresetsCore.ts';
import {
  buildYouTubeShortMetadata,
  checkYouTubeUploadGuard,
  recordYouTubeUploadTimestamp,
} from './lib/youtubeGuard.ts';
import {
  fetchVerifiedUserCreditSnapshot,
  hasVerifiedOAuthIdentity,
  isVerifiedOwnerUser,
  OWNER_ADMIN_EMAIL,
  verifyFirebaseRequest,
  type VerifiedFirebaseUser,
} from './lib/firebaseAuthVerifier.ts';
import {
  flushAiUsageStores,
  getAutomatedDailyGeminiSpendUsd,
  getDailyGeminiSpendSummary,
  getOwnerQaDailyTrueAiSpendUsd,
  initAiUsageStores,
  readServerAiUsageSnapshot,
  recordServerAiUsageEvent,
  refreshAiUsageStores,
} from './lib/aiUsageLogger.ts';
import {
  estimateTrueAiClipUsd,
  evaluateOwnerQaDailyTrueAiCap,
  evaluateRealUserTrueAiGate,
  isOwnerOrQaUsageActor,
  TRUE_AI_CREDITS_PER_SCENE,
  type SpendActorCategory,
} from './lib/trueAiCostGuard.ts';
import {
  acknowledgeOwnerRuns,
  flushAutopilotSchedulerStore,
  getOwnerSchedulerSnapshot,
  initAutopilotSchedulerStore,
  processDueAutopilotChannels,
  refreshAutopilotSchedulerStore,
  removeOwnerSchedule,
  startAutopilotBackgroundScheduler,
  syncOwnerSchedules,
} from './lib/autopilotScheduler.ts';
import {
  SINGLE_AI_VIDEO_PASS_AMOUNT_CENTS,
  SINGLE_AI_VIDEO_PASS_CURRENCY,
  SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC,
  SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE,
  finalizePassOutcome,
  flushStripePassStore,
  getUserPassSummary,
  grantPassFromCheckoutSession,
  initStripePassStore,
  markPassSceneSucceeded,
  refreshStripePassStore,
  reservePassForVideo,
  verifyStripeWebhookSignature,
  type StripeCheckoutSessionLike,
} from './lib/stripePassStore.ts';
import {
  FOUNDING_CREATOR_COUPON_ID,
  FOUNDING_CREATOR_CURRENCY,
  FOUNDING_CREATOR_DISCOUNT_CENTS,
  FOUNDING_CREATOR_PAYMENT_LINK_URL,
  FOUNDING_CREATOR_PLAN_TIER,
  FOUNDING_CREATOR_PRODUCT_TYPE,
  FOUNDING_CREATOR_RENEWAL_CENTS,
  flushFoundingCreatorStore,
  getFoundingCreatorStatus,
  initFoundingCreatorStore,
  recordFoundingCreatorClaimFromSession,
  refreshFoundingCreatorStore,
  type ExtendedStripeSubscriptionSessionLike,
} from './lib/foundingCreatorStore.ts';
import {
  buildVerifiedPurchaseConfirmation,
  flushPurchaseFunnelStore,
  getOwnerRevenueSummary,
  getPurchaseFunnelSummary,
  getUserPurchaseSummary,
  initPurchaseFunnelStore,
  recordPurchaseFromCheckoutSession,
  recordPurchaseFromStripeWebhookEvent,
  refreshPurchaseFunnelStore,
} from './lib/purchaseFunnelStore.ts';
import {
  flushFreeTrialStore,
  getFreeTrialStatus,
  initFreeTrialStore,
  markFreeTrialUsed,
  refreshFreeTrialStore,
  releaseFreeTrialIfFailed,
  reserveFreeTrialExport,
} from './lib/freeTrialStore.ts';
import {
  cleanBrandingForEndCardContext,
  isAutopilotPromoHandle,
  outputDurationSec,
  resolveEndCardContext,
} from './lib/videoLayout.ts';
import {
  awardReferralForFreeTrialCompletion,
  claimReferral,
  flushGrowthCreditsStore,
  getBonusCredits,
  getGrowthMetrics,
  grantPromoCredits,
  initGrowthCreditsStore,
  refreshGrowthCreditsStore,
  registerReferrer,
} from './lib/growthCreditsStore.ts';
import {
  acquireExportWebhookLock,
  getExportWebhookRecord,
  getMakeDispatchEvidence,
  acquirePlatformPostLock,
  checkDailyChannelLimit,
  getUtcDateKey,
  hasStoryTitleRunToday,
  acquireUploadGuardDuplicateLock,
  checkUploadGuardDuplicateStatus,
  listPostingLogs,
  markDailyChannelGenerated,
  markExportWebhookOutcome,
  markPlatformPostOutcome,
  markUploadGuardDuplicateOutcome,
  flushPostingIdempotencyStore,
  initPostingIdempotencyStore,
  refreshPostingIdempotencyStore,
  recordSkippedInvalidVideoUrl,
  resetMakeDispatchLocks,
  releaseDailyChannelGenerationIfFailed,
  reserveDailyChannelGeneration,
  type PostingLogEntry,
} from './lib/postingIdempotencyStore.ts';
import {
  AUTOPILOT_LANES,
  DEFAULT_OWNER_CHANNEL_ID,
  appendAutopilotRunLog,
  findAutopilotRunByContentHash,
  findAutopilotRunByNormalizedTitle,
  normalizeStoryTitleForDedupe,
  updateAutopilotRunLog,
  buildDefaultDailyAutopilotConfig,
  evaluateAutopilotCreditGate,
  getDailyAutopilotConfig,
  getDateKeyInTimezone,
  getLaneCreditCost,
  getPresetsForConcreteLane,
  getPrimaryDailyAutopilotConfig,
  getStorageAndConnectionStatus,
  getVerifiedStorageAndConnectionStatus,
  flushAutopilotDailyStore,
  hasStoryTitleInAutopilotRuns,
  initAutopilotDailyStore,
  refreshAutopilotDailyStore,
  listAutopilotRunLogs,
  markAutopilotRunShared,
  reconcileMakeDispatchRun,
  pickNextVaultPresetForLane,
  removeAutopilotRunLog,
  saveDailyAutopilotConfig,
  type AutopilotLaneId,
  type AutopilotRunLogEntry,
  type ConcreteAutopilotLaneId,
} from './lib/autopilotDailyStore.ts';
import {
  APEX_CINEMA_PRESETS,
  APEX_CINEMA_STYLE_SUFFIX,
  VIRAL_SKIT_CREDITS_PER_SCENE,
  type ViralSkitTemplate,
} from './lib/viralSkitPresets.ts';
import {
  checkHookGeneratorRateLimit,
  generateViralHooks,
  normalizeHookPlatform,
  sanitizeHookInput,
} from './lib/viralHookGenerator.ts';
import {
  HOOK_GENERATOR_SEO,
  buildHookGeneratorJsonLd,
} from './src/data/hookGeneratorSeo.ts';
import {
  buildSafeTransformPrompt,
  getTransformTemplateById,
  MAX_CAPTION_TEXT_LENGTH,
  MAX_CUSTOM_PROMPT_LENGTH,
  MAX_REFERENCE_IMAGES,
  TRANSFORM_CLIP_DURATION_SEC,
  TRANSFORM_CREDIT_COST,
  validateTransformSafety,
} from './src/data/transformTemplates.ts';

function isQaTaggedRequest(req: Request): boolean {
  const qaHeader = String(req.headers['x-lr-qa'] || '').trim().toLowerCase();
  if (qaHeader === '1' || qaHeader === 'true') return true;
  const qaQuery = String(req.query?.lr_qa || req.query?.utm_source || '').trim().toLowerCase();
  if (qaQuery === '1' || qaQuery === 'muse_qa') return true;
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const bodyUtm = String(body.utmSource || body.utm_source || '').trim().toLowerCase();
  if (bodyUtm === 'muse_qa') return true;
  return false;
}

async function resolveUsageActor(
  req: Request
): Promise<{ userId: string; userLabel?: string; actorCategory: SpendActorCategory }> {
  const qaReq = isQaTaggedRequest(req);
  try {
    const verified = await verifyFirebaseRequest(req);
    if (!verified) {
      return {
        userId: qaReq ? 'qa_guest' : 'guest',
        actorCategory: 'owner_qa',
      };
    }
    if (isVerifiedOwnerUser(verified)) {
      return { userId: 'owner', userLabel: verified.email, actorCategory: 'owner_qa' };
    }
    const actorCategory: SpendActorCategory = isOwnerOrQaUsageActor({
      userId: verified.uid,
      email: verified.email,
      isQa: qaReq,
    })
      ? 'owner_qa'
      : 'real_user';
    return {
      userId: verified.uid,
      userLabel: verified.email || undefined,
      actorCategory,
    };
  } catch {
    return {
      userId: qaReq ? 'qa_guest' : 'guest',
      actorCategory: 'owner_qa',
    };
  }
}

/**
 * Verifies paid entitlement for non-owner users requesting True AI Video (Veo).
 * Guarantees 0 free True AI renders: requires a verified Single True AI Video Pass
 * OR a verified paid Stripe purchase in the server ledger with >= 25 paid credits.
 */
async function checkPaidTrueAiCreditsEntitlement(
  req: Request,
  verified: VerifiedFirebaseUser,
  requiredCredits = TRUE_AI_CREDITS_PER_SCENE
): Promise<{ hasPaidPlan: boolean; paidCreditsRemaining: number }> {
  await refreshPurchaseFunnelStore();
  const purchaseSummary = getUserPurchaseSummary(verified.uid);
  const hasPaidSubscriptionRecord = purchaseSummary.records.some(
    (rec) => rec.countsAsPaid && rec.productType !== 'single_ai_video_pass'
  );
  if (!hasPaidSubscriptionRecord) {
    return { hasPaidPlan: false, paidCreditsRemaining: 0 };
  }
  const creditSnap = await fetchVerifiedUserCreditSnapshot(req, verified);
  if (!creditSnap) {
    // Verified paid subscriber in Stripe ledger; if Firestore REST is temporarily unreachable,
    // require at least one active paid subscription tier allowance from Stripe record.
    const latestSub = purchaseSummary.records.find(
      (rec) => rec.countsAsPaid && rec.productType !== 'single_ai_video_pass'
    );
    const tierAllowance =
      latestSub?.planTier === 'agency_pro'
        ? 600
        : latestSub?.planTier === 'creator_daily'
          ? 150
          : latestSub?.planTier === 'starter'
            ? 30
            : 0;
    return {
      hasPaidPlan: tierAllowance >= requiredCredits,
      paidCreditsRemaining: tierAllowance,
    };
  }
  return {
    hasPaidPlan: true,
    paidCreditsRemaining: creditSnap.paidCreditsRemaining,
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

function resolveSafeAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to request host
    }
  }
  const reqOrigin = req.get('origin');
  if (reqOrigin) {
    try {
      const parsed = new URL(reqOrigin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.origin;
      }
    } catch {
      // Fall through to forwarded host
    }
  }
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim();
  const host = String(req.get('x-forwarded-host') || req.get('host') || 'localhost:3000')
    .split(',')[0]
    .trim();
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

// -----------------------------------------------------------------------------
// POST /api/stripe/webhook - MUST run BEFORE express.json() for raw signature check
// -----------------------------------------------------------------------------
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json', limit: '2mb' }),
  async (req: Request, res: Response) => {
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
    if (!webhookSecret) {
      return res.status(503).json({
        received: false,
        error: 'Stripe webhook secret is not configured on the server.',
      });
    }

    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from('');
    const sigHeader = req.get('stripe-signature');
    const check = verifyStripeWebhookSignature(rawBody, sigHeader, webhookSecret);
    if (!check.valid) {
      return res.status(400).json({
        received: false,
        error: check.reason || 'Invalid webhook signature.',
      });
    }

    let event: {
      id?: string;
      type?: string;
      livemode?: boolean;
      data?: { object?: StripeCheckoutSessionLike };
    };
    try {
      event = JSON.parse(rawBody.toString('utf-8'));
    } catch {
      return res.status(400).json({ received: false, error: 'Malformed webhook JSON payload.' });
    }

    // Explicit Purchase funnel event: signature-verified Stripe payment only.
    // Free/promo grants never reach this webhook and never create a Purchase.
    await refreshPurchaseFunnelStore();
    const purchaseOutcome = recordPurchaseFromStripeWebhookEvent(event, {
      ownerEmail: OWNER_ADMIN_EMAIL,
    });
    await flushPurchaseFunnelStore();
    if (purchaseOutcome.recorded && purchaseOutcome.record) {
      console.info(
        `[StripeWebhook] Recorded Purchase funnel event (${purchaseOutcome.record.planName} $${purchaseOutcome.record.amountUsd.toFixed(2)} USD).`
      );
    }

    if (event?.type !== 'checkout.session.completed') {
      return res.json({
        received: true,
        ignored: !purchaseOutcome.recorded && !purchaseOutcome.duplicate,
        type: event?.type || 'unknown',
        purchaseRecorded: purchaseOutcome.recorded,
        purchaseDuplicate: purchaseOutcome.duplicate,
        purchaseReason: purchaseOutcome.reason,
      });
    }

    const sessionObj = event.data?.object as ExtendedStripeSubscriptionSessionLike | undefined;
    if (!sessionObj) {
      return res.status(400).json({ received: false, error: 'Missing session object in event.' });
    }

    if (sessionObj?.metadata?.product_type === FOUNDING_CREATOR_PRODUCT_TYPE) {
      await refreshFoundingCreatorStore();
      const claimOutcome = recordFoundingCreatorClaimFromSession(sessionObj, event.id);
      await flushFoundingCreatorStore();
      if (claimOutcome.duplicate) {
        return res.json({
          received: true,
          duplicate: true,
          claimed: false,
          productType: FOUNDING_CREATOR_PRODUCT_TYPE,
          purchaseRecorded: purchaseOutcome.recorded,
          purchaseDuplicate: purchaseOutcome.duplicate,
          ...claimOutcome.status,
        });
      }
      if (claimOutcome.claimed) {
        console.info(
          `[StripeWebhook] Claimed Founding Creator spot (${claimOutcome.status.claimedSpots}/${claimOutcome.status.maxSpots}).`
        );
        return res.json({
          received: true,
          claimed: true,
          duplicate: false,
          productType: FOUNDING_CREATOR_PRODUCT_TYPE,
          purchaseRecorded: purchaseOutcome.recorded,
          purchaseDuplicate: purchaseOutcome.duplicate,
          ...claimOutcome.status,
        });
      }
      return res.json({
        received: true,
        claimed: false,
        soldOut: Boolean(claimOutcome.soldOut),
        ignored: true,
        reason: claimOutcome.reason || 'Session did not qualify for Founding Creator offer.',
        purchaseRecorded: purchaseOutcome.recorded,
        purchaseDuplicate: purchaseOutcome.duplicate,
        ...claimOutcome.status,
      });
    }

    await refreshStripePassStore();
    const outcome = grantPassFromCheckoutSession(sessionObj, event.id);
    await flushStripePassStore();
    if (outcome.duplicate) {
      console.info(
        `[StripeWebhook] Duplicate checkout.session.completed ignored (passId=${outcome.pass?.passId || 'existing'}).`
      );
      return res.json({
        received: true,
        duplicate: true,
        granted: false,
        passId: outcome.pass?.passId,
      });
    }

    if (outcome.granted && outcome.pass) {
      console.info(
        `[StripeWebhook] Granted 1 Single True AI Video Pass (passId=${outcome.pass.passId}).`
      );
      return res.json({
        received: true,
        granted: true,
        duplicate: false,
        purchaseRecorded: purchaseOutcome.recorded,
        purchaseDuplicate: purchaseOutcome.duplicate,
        passId: outcome.pass.passId,
      });
    }

    return res.json({
      received: true,
      granted: false,
      ignored: true,
      purchaseRecorded: purchaseOutcome.recorded,
      purchaseDuplicate: purchaseOutcome.duplicate,
      reason: outcome.reason || 'Session did not qualify for Single True AI Video Pass.',
    });
  }
);

// Owner MP4 import uploads the raw file body (metadata in headers) — parse
// before JSON so large MP4s are never JSON-decoded.
app.use(
  '/api/owner/import-mp4',
  express.raw({ type: ['video/mp4', 'application/octet-stream'], limit: '200mb' })
);

app.use(express.json({ limit: '50mb' }));

// Health check registered before any static files or SPA catch-all middleware
app.get('/api/health', (_req: Request, res: Response) => {
  const ffmpegStatus = verifyFfmpegExecutable();
  res.setHeader('Cache-Control', 'no-store');
  res.status(ffmpegStatus.ok ? 200 : 503).json({
    ok: ffmpegStatus.ok,
    ffmpeg: ffmpegStatus.ok,
  });
});

// Approved Brilliant Symphony (Option 3 orchestral): serve embedded bytes at
// the stable asset path so previews/defaults never play the stale bundled file.
let brilliantSymphonyBuffer: Buffer | null = null;
app.get(BRILLIANT_SYMPHONY_PATH, (_req: Request, res: Response) => {
  if (!brilliantSymphonyBuffer) {
    const match = BRILLIANT_SYMPHONY_DATA_URI.match(/^data:([^;]+);base64,(.+)$/);
    brilliantSymphonyBuffer = match ? Buffer.from(match[2], 'base64') : Buffer.alloc(0);
  }
  if (!brilliantSymphonyBuffer.length) {
    res.status(404).end();
    return;
  }
  res.setHeader('Content-Type', 'audio/mpeg');
  res.setHeader('Content-Length', String(brilliantSymphonyBuffer.length));
  res.setHeader('Cache-Control', 'public, max-age=86400');
  res.send(brilliantSymphonyBuffer);
});


// In-memory + disk-backed store for ongoing and completed render & autopilot jobs
// Persisting job state to disk ensures SSE disconnects or polling reconnects never lose terminal Completed/Failed payloads.
const JOB_STATE_DIR = path.join(RENDERS_DIR, '.job-state');
const SSE_HEARTBEAT_INTERVAL_MS = 8000;

function sanitizeJobStateId(rawId: string): string | null {
  const cleaned = String(rawId || '').trim();
  if (!cleaned || !/^[a-zA-Z0-9._-]{1,128}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

function savePersistedJobState<T extends Record<string, any>>(
  kind: 'render' | 'autopilot',
  id: string,
  payload: T
): void {
  const safeId = sanitizeJobStateId(id);
  if (!safeId) return;
  try {
    fs.mkdirSync(JOB_STATE_DIR, { recursive: true });
    const targetPath = path.join(JOB_STATE_DIR, `${kind}_${safeId}.json`);
    const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(
      tmpPath,
      JSON.stringify({ ...payload, updatedAt: Date.now() }),
      'utf-8'
    );
    fs.renameSync(tmpPath, targetPath);
  } catch {
    // Non-fatal: in-memory map still holds latest state
  }
}

function loadPersistedJobState<T>(kind: 'render' | 'autopilot', id: string): T | null {
  const safeId = sanitizeJobStateId(id);
  if (!safeId) return null;
  try {
    const targetPath = path.join(JOB_STATE_DIR, `${kind}_${safeId}.json`);
    if (!fs.existsSync(targetPath)) return null;
    const raw = fs.readFileSync(targetPath, 'utf-8');
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

const activeJobs = new Map<string, RenderProgress>();
// Event listeners for SSE clients
const sseClients = new Map<string, Response[]>();

function setRenderJobState(jobId: string, progress: RenderProgress): void {
  activeJobs.set(jobId, progress);
  savePersistedJobState('render', jobId, progress);
}

function getRenderJobState(jobId: string): RenderProgress | undefined {
  const mem = activeJobs.get(jobId);
  if (mem) return mem;
  const persisted = loadPersistedJobState<RenderProgress>('render', jobId);
  if (persisted) {
    activeJobs.set(jobId, persisted);
    return persisted;
  }
  return undefined;
}

function notifySse(jobId: string, progress: RenderProgress) {
  const clients = sseClients.get(jobId);
  if (clients && clients.length > 0) {
    const data = `data: ${JSON.stringify(progress)}\n\n`;
    const isTerminal = progress.stage === 'Completed' || progress.stage === 'Failed';
    clients.forEach((res) => {
      try {
        res.write(data);
        if (isTerminal) {
          setTimeout(() => {
            try {
              res.end();
            } catch {
              // ignore
            }
          }, 250);
        }
      } catch {
        // client disconnected
      }
    });
  }
}

function formatApiError(err: any): { status: number; message: string } {
  const msg = String(err?.message || err || 'Unknown server error');
  if (msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID') || msg.includes('403')) {
    return {
      status: 403,
      message: `Gemini API key error: ${msg}. Please verify your API key in Settings > Secrets.`,
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: `Gemini API quota exceeded: ${msg}. Please ensure a billing-enabled API key is selected in Settings > Secrets.`,
    };
  }
  if (msg.includes('GEMINI_API_KEY is not configured')) {
    return { status: 400, message: msg };
  }
  return { status: 500, message: msg };
}

// -----------------------------------------------------------------------------
// Media Serving, Availability Checking & Hardened Download Endpoints
// -----------------------------------------------------------------------------
const PUBLIC_ASSETS_DIR = path.resolve(process.cwd(), 'public', 'assets');
const MISSING_MEDIA_MESSAGE = 'Video file missing — re-render needed';

function sanitizeDownloadFilename(rawName: unknown, fallbackName = 'loopreel_video.mp4'): string {
  const fallbackExt = path.extname(fallbackName).toLowerCase() || '.mp4';
  const raw = typeof rawName === 'string' ? rawName.trim() : '';
  if (!raw) return fallbackName;

  const base = path.basename(raw);
  const extMatch = path.extname(base).toLowerCase();
  const allowedExts = new Set(['.mp4', '.jpg', '.jpeg', '.png', '.wav', '.mp3', '.webm']);
  const ext = allowedExts.has(extMatch) ? extMatch : fallbackExt;
  const stem = (extMatch ? base.slice(0, -extMatch.length) : base)
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 88);

  return `${stem || 'loopreel_video'}${ext}`;
}

function getMimeTypeForExt(ext: string): string {
  const lower = ext.toLowerCase();
  if (lower === '.mp4') return 'video/mp4';
  if (lower === '.webm') return 'video/webm';
  if (lower === '.jpg' || lower === '.jpeg') return 'image/jpeg';
  if (lower === '.png') return 'image/png';
  if (lower === '.wav') return 'audio/wav';
  if (lower === '.mp3') return 'audio/mpeg';
  if (lower === '.m4a' || lower === '.mp4a' || lower === '.aac') return 'audio/mp4';
  return 'application/octet-stream';
}

function resolveSafeLocalMediaUrl(
  rawUrl: string,
  req: Request
): { filePath: string; originalFilename: string; sourceKind: 'renders' | 'assets' } | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return null;

  let pathnameOnly = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const reqHost = String(req.get('x-forwarded-host') || req.get('host') || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const configuredOrigin = process.env.APP_URL?.trim()
        ? (() => {
            try {
              return new URL(process.env.APP_URL.trim()).host.toLowerCase();
            } catch {
              return '';
            }
          })()
        : '';
      const hostLower = parsed.host.toLowerCase();
      if (
        hostLower === reqHost ||
        (configuredOrigin && hostLower === configuredOrigin) ||
        parsed.pathname.startsWith('/api/renders/')
      ) {
        pathnameOnly = parsed.pathname;
      } else {
        return null;
      }
    } catch {
      return null;
    }
  } else {
    pathnameOnly = trimmed.split('?')[0].split('#')[0];
  }

  if (pathnameOnly.startsWith('/api/renders/')) {
    const filename = decodeURIComponent(pathnameOnly.slice('/api/renders/'.length));
    const resolved = resolveExistingRenderFile(filename);
    if (!resolved) return null;
    return { filePath: resolved, originalFilename: filename, sourceKind: 'renders' };
  }

  if (pathnameOnly.startsWith('/assets/')) {
    const rel = decodeURIComponent(pathnameOnly.slice('/assets/'.length));
    if (!rel || rel.includes('\0') || rel.includes('..')) return null;
    const resolved = path.resolve(PUBLIC_ASSETS_DIR, rel);
    if (!resolved.startsWith(PUBLIC_ASSETS_DIR + path.sep)) return null;
    if (!fs.existsSync(resolved)) return null;
    return {
      filePath: resolved,
      originalFilename: path.basename(resolved),
      sourceKind: 'assets',
    };
  }

  return null;
}

function streamLocalFileWithRange(
  req: Request,
  res: Response,
  filePath: string,
  opts: { asAttachment: boolean; downloadFilename: string; cacheControl?: string }
) {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
  }

  if (!stat.isFile() || stat.size <= 0) {
    return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
  }

  const totalSize = stat.size;
  const contentType = getMimeTypeForExt(path.extname(filePath));
  const safeName = sanitizeDownloadFilename(opts.downloadFilename, path.basename(filePath));

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader(
    'Cache-Control',
    opts.cacheControl || (opts.asAttachment ? 'no-store' : 'public, max-age=86400')
  );
  res.setHeader(
    'Content-Disposition',
    opts.asAttachment ? `attachment; filename="${safeName}"` : `inline; filename="${safeName}"`
  );

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(totalSize));
    return res.status(200).end();
  }

  const rangeHeader = req.headers.range;
  if (typeof rangeHeader === 'string' && rangeHeader.startsWith('bytes=')) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      return res.status(416).end();
    }
    const startStr = match[1];
    const endStr = match[2];
    let start = startStr ? Number.parseInt(startStr, 10) : 0;
    let end = endStr ? Number.parseInt(endStr, 10) : totalSize - 1;

    if (!startStr && endStr) {
      // Suffix byte-range: bytes=-N
      const suffix = Number.parseInt(endStr, 10);
      start = Math.max(0, totalSize - suffix);
      end = totalSize - 1;
    }

    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end >= totalSize ||
      start > end
    ) {
      res.setHeader('Content-Range', `bytes */${totalSize}`);
      return res.status(416).end();
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${totalSize}`);
    res.setHeader('Content-Length', String(chunkSize));
    const stream = fs.createReadStream(filePath, { start, end });
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    return stream.pipe(res);
  }

  res.status(200);
  res.setHeader('Content-Length', String(totalSize));
  const stream = fs.createReadStream(filePath);
  stream.on('error', () => {
    if (!res.headersSent) res.status(500).end();
    else res.end();
  });
  return stream.pipe(res);
}

async function checkSingleMediaAvailability(
  rawUrl: string,
  req: Request
): Promise<{ available: boolean; sizeBytes?: number; contentType?: string; reason?: string }> {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) {
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }
  if (trimmed.startsWith('blob:')) {
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }
  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    const payloadLen = commaIdx >= 0 ? trimmed.length - commaIdx - 1 : 0;
    if (payloadLen > 32) {
      return { available: true, sizeBytes: Math.floor((payloadLen * 3) / 4), contentType: 'video/mp4' };
    }
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }

  // Local /api/renders/... or /assets/...
  if (trimmed.startsWith('/api/renders/') || trimmed.startsWith('/assets/')) {
    const local = resolveSafeLocalMediaUrl(trimmed, req);
    if (local) {
      try {
        const stat = fs.statSync(local.filePath);
        if (stat.isFile() && stat.size > 0) {
          return {
            available: true,
            sizeBytes: stat.size,
            contentType: getMimeTypeForExt(path.extname(local.filePath)),
          };
        }
      } catch {
        // fall through to shared storage check
      }
    }
    // Cross-domain shared storage fallback if local /tmp file is missing on this instance
    const sharedRec = resolveSharedMediaRecord(trimmed);
    if (sharedRec && sharedRec.mediaUrl && sharedRec.mediaUrl.startsWith('https://')) {
      return checkSingleMediaAvailability(sharedRec.mediaUrl, req);
    }
    const baseName = path.basename(trimmed.split('?')[0]);
    const cloudHead =
      (await fetchFromConfiguredS3(baseName, 'HEAD')) ||
      (await fetchFromConfiguredGcs(baseName, 'HEAD'));
    if (cloudHead && cloudHead.ok) {
      const len = Number.parseInt(cloudHead.headers.get('content-length') || '0', 10);
      if (len > 0) {
        return {
          available: true,
          sizeBytes: len,
          contentType: cloudHead.headers.get('content-type') || 'video/mp4',
        };
      }
    }
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }

  // Same-origin absolute URL to /api/renders or /assets
  const localFromAbs = resolveSafeLocalMediaUrl(trimmed, req);
  if (localFromAbs) {
    try {
      const stat = fs.statSync(localFromAbs.filePath);
      if (stat.isFile() && stat.size > 0) {
        return {
          available: true,
          sizeBytes: stat.size,
          contentType: getMimeTypeForExt(path.extname(localFromAbs.filePath)),
        };
      }
    } catch {
      // fall through
    }
    const sharedRec = resolveSharedMediaRecord(trimmed);
    if (sharedRec && sharedRec.mediaUrl && sharedRec.mediaUrl.startsWith('https://')) {
      return checkSingleMediaAvailability(sharedRec.mediaUrl, req);
    }
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }

  // External HTTPS media URL (strict SSRF validation)
  let parsed: URL;
  try {
    parsed = validateExternalUrl(trimmed);
  } catch {
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6500);
  try {
    let upstream = await fetch(parsed.toString(), {
      method: 'HEAD',
      redirect: 'follow',
      signal: controller.signal,
    });
    if (upstream.url) {
      validateExternalUrl(upstream.url);
    }
    if (upstream.status === 405 || upstream.status === 403 || upstream.status === 501) {
      upstream = await fetch(parsed.toString(), {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (upstream.url) {
        validateExternalUrl(upstream.url);
      }
    }
    if (!upstream.ok) {
      return { available: false, reason: MISSING_MEDIA_MESSAGE };
    }
    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
      return { available: false, reason: MISSING_MEDIA_MESSAGE };
    }
    const contentLengthHeader = upstream.headers.get('content-length');
    const contentRangeHeader = upstream.headers.get('content-range');
    let sizeBytes: number | undefined;
    if (contentRangeHeader) {
      const totalMatch = /\/(\d+)$/.exec(contentRangeHeader);
      if (totalMatch) sizeBytes = Number.parseInt(totalMatch[1], 10);
    }
    if (!sizeBytes && contentLengthHeader) {
      sizeBytes = Number.parseInt(contentLengthHeader, 10);
    }
    if (typeof sizeBytes === 'number' && sizeBytes <= 0) {
      return { available: false, reason: MISSING_MEDIA_MESSAGE };
    }
    return {
      available: true,
      sizeBytes,
      contentType: ct || 'video/mp4',
    };
  } catch {
    return { available: false, reason: MISSING_MEDIA_MESSAGE };
  } finally {
    clearTimeout(timer);
  }
}

// HEAD & GET /api/renders/:filename - Stream / Download Rendered MP4, Cover, WAV, Clips
// Falls back to cross-domain shared storage (S3/R2/GCS/public host) if file was rendered on another instance.
async function handleLocalOrSharedRenderRequest(req: Request, res: Response) {
  const filename = String(req.params.filename || '');
  const resolved = resolveExistingRenderFile(filename);
  const downloadName =
    typeof req.query.filename === 'string' && req.query.filename.trim()
      ? req.query.filename.trim()
      : filename;
  if (resolved) {
    return streamLocalFileWithRange(req, res, resolved, {
      asAttachment: req.query.download === '1',
      downloadFilename: downloadName,
    });
  }

  // Check shared media manifest or configured GCS bucket across instances/domains
  const sharedRec = resolveSharedMediaRecord(filename);
  if (sharedRec && sharedRec.mediaUrl && sharedRec.mediaUrl.startsWith('https://')) {
    req.query.id = sharedRec.mediaUrl;
    req.query.filename = downloadName;
    if (req.query.download !== '1') {
      req.query.inline = '1';
    }
    return handleDownloadMp4Proxy(req, res);
  }

  const gcsResp = await fetchFromConfiguredGcs(
    filename,
    req.method === 'HEAD' ? 'HEAD' : 'GET',
    typeof req.headers.range === 'string' ? req.headers.range : undefined
  );
  if (gcsResp && gcsResp.ok) {
    const safeName = sanitizeDownloadFilename(downloadName, filename);
    res.status(gcsResp.status === 206 && req.method !== 'HEAD' ? 206 : 200);
    res.setHeader('Content-Type', gcsResp.headers.get('content-type') || getMimeTypeForExt(path.extname(safeName)));
    res.setHeader(
      'Content-Disposition',
      `${req.query.download === '1' ? 'attachment' : 'inline'}; filename="${safeName}"`
    );
    res.setHeader('Accept-Ranges', 'bytes');
    const cl = gcsResp.headers.get('content-length');
    if (cl) res.setHeader('Content-Length', cl);
    const cr = gcsResp.headers.get('content-range');
    if (cr) res.setHeader('Content-Range', cr);
    if (req.method === 'HEAD') return res.end();
    const buf = Buffer.from(await gcsResp.arrayBuffer());
    return res.send(buf);
  }

  if (req.method === 'HEAD') {
    return res.status(404).end();
  }
  return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
}

app.head('/api/renders/:filename', (req: Request, res: Response) => {
  void handleLocalOrSharedRenderRequest(req, res);
});

app.get('/api/renders/:filename', (req: Request, res: Response) => {
  void handleLocalOrSharedRenderRequest(req, res);
});

// GET /api/media/check?url=... - Verify a media URL exists and is non-empty before preview/download
app.get('/api/media/check', async (req: Request, res: Response) => {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const result = await checkSingleMediaAvailability(rawUrl, req);
  return res.json({ success: true, url: rawUrl, ...result });
});

// POST /api/media/check-batch - Batch verify up to 30 media URLs in one round-trip
app.post('/api/media/check-batch', async (req: Request, res: Response) => {
  const urls: string[] = Array.isArray(req.body?.urls)
    ? req.body.urls
        .filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
        .slice(0, 30)
    : [];
  const uniqueUrls: string[] = Array.from(new Set(urls));
  const entries = await Promise.all(
    uniqueUrls.map(async (u) => [u, await checkSingleMediaAvailability(u, req)] as const)
  );
  return res.json({
    success: true,
    results: Object.fromEntries(entries),
  });
});

// POST /api/audio/upload - Upload custom background music (MP3 / WAV / M4A up to 10MB)
const MAX_CUSTOM_AUDIO_BYTES = 10 * 1024 * 1024;
app.post('/api/audio/upload', async (req: Request, res: Response) => {
  try {
    const rawFilename = String(req.body?.filename || '').trim();
    const rawDataUrl = String(req.body?.dataUrl || '').trim();
    if (!rawDataUrl.startsWith('data:')) {
      return res.status(400).json({ error: 'Invalid audio file data. Please upload MP3, WAV, or M4A.' });
    }
    const match = rawDataUrl.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) {
      return res.status(400).json({ error: 'Corrupt audio encoding. Please choose another MP3, WAV, or M4A file.' });
    }
    const mime = match[1].toLowerCase();
    const extFromName = path.extname(rawFilename).toLowerCase();
    let ext = '';
    if (extFromName === '.mp3' || mime.includes('mpeg') || mime.includes('mp3')) ext = '.mp3';
    else if (extFromName === '.wav' || mime.includes('wav')) ext = '.wav';
    else if (extFromName === '.m4a' || mime.includes('m4a') || mime.includes('mp4') || mime.includes('aac')) ext = '.m4a';
    if (!ext) {
      return res.status(400).json({ error: 'Unsupported format. Please upload an MP3, WAV, or M4A file.' });
    }
    const buf = Buffer.from(match[2], 'base64');
    if (buf.length === 0) {
      return res.status(400).json({ error: 'Uploaded audio file is empty.' });
    }
    if (buf.length > MAX_CUSTOM_AUDIO_BYTES) {
      return res.status(413).json({ error: 'File exceeds 10MB limit. Please upload a smaller MP3, WAV, or M4A file.' });
    }
    fs.mkdirSync(RENDERS_DIR, { recursive: true });
    const safeStem = path
      .basename(rawFilename, extFromName)
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 32) || 'track';
    const outName = `bgm_upload_${Date.now().toString(36)}_${safeStem}${ext}`;
    const outPath = path.join(RENDERS_DIR, outName);
    fs.writeFileSync(outPath, buf);
    return res.json({
      success: true,
      audioUrl: `/api/renders/${outName}`,
      filename: rawFilename || outName,
      sizeBytes: buf.length,
    });
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Audio upload failed.' });
  }
});

// HEAD & GET /api/media/download?url=...&filename=... - Robust attachment download with Range & SSRF protection
async function handleMediaDownload(req: Request, res: Response) {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
  const requestedFilename =
    typeof req.query.filename === 'string' && req.query.filename.trim()
      ? req.query.filename.trim()
      : 'loopreel_video.mp4';

  if (!rawUrl || rawUrl.startsWith('blob:') || rawUrl.startsWith('data:')) {
    return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
  }

  // 1) Local rendered file or public asset (strictly path-confined)
  let resolvedRemoteUrl = rawUrl;
  if (rawUrl.startsWith('/api/renders/') || rawUrl.startsWith('/assets/')) {
    const local = resolveSafeLocalMediaUrl(rawUrl, req);
    if (local) {
      return streamLocalFileWithRange(req, res, local.filePath, {
        asAttachment: true,
        downloadFilename: sanitizeDownloadFilename(requestedFilename, local.originalFilename),
      });
    }
    const sharedRec = resolveSharedMediaRecord(rawUrl);
    if (sharedRec && sharedRec.mediaUrl && sharedRec.mediaUrl.startsWith('https://')) {
      resolvedRemoteUrl = sharedRec.mediaUrl;
    } else {
      const cloudKey = path.basename(rawUrl.split('?')[0]);
      const cloudMethod = req.method === 'HEAD' ? 'HEAD' : 'GET';
      const cloudRange = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const cloudResp =
        (await fetchFromConfiguredS3(cloudKey, cloudMethod, cloudRange)) ||
        (await fetchFromConfiguredGcs(cloudKey, cloudMethod, cloudRange));
      if (cloudResp && cloudResp.ok) {
        const safeName = sanitizeDownloadFilename(requestedFilename, 'loopreel_video.mp4');
        const cl = cloudResp.headers.get('content-length');
        res.status(cloudResp.status === 206 && req.method !== 'HEAD' ? 206 : 200);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        if (cl) res.setHeader('Content-Length', cl);
        const cr = cloudResp.headers.get('content-range');
        if (cr) res.setHeader('Content-Range', cr);
        if (req.method === 'HEAD') return res.end();
        const buf = Buffer.from(await cloudResp.arrayBuffer());
        return res.send(buf);
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
  } else {
    const localFromAbs = resolveSafeLocalMediaUrl(rawUrl, req);
    if (localFromAbs) {
      return streamLocalFileWithRange(req, res, localFromAbs.filePath, {
        asAttachment: true,
        downloadFilename: sanitizeDownloadFilename(requestedFilename, localFromAbs.originalFilename),
      });
    }
  }

  // 2) Public external HTTPS media URL (strict SSRF validation + streaming proxy)
  let parsed: URL;
  try {
    parsed = validateExternalUrl(resolvedRemoteUrl);
  } catch (err: any) {
    return res.status(400).json({ error: err?.message || 'Invalid media URL.' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstreamHeaders: Record<string, string> = {};
    if (typeof req.headers.range === 'string' && req.headers.range.startsWith('bytes=')) {
      upstreamHeaders.Range = req.headers.range;
    }

    const upstream = await fetch(parsed.toString(), {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });

    if (upstream.url) {
      validateExternalUrl(upstream.url);
    }

    if (!upstream.ok) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json')) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const contentLength = upstream.headers.get('content-length');
    if (contentLength && Number.parseInt(contentLength, 10) <= 0) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const safeName = sanitizeDownloadFilename(requestedFilename, 'loopreel_video.mp4');
    const resolvedMime =
      ct && !ct.includes('octet-stream')
        ? ct.split(';')[0].trim()
        : getMimeTypeForExt(path.extname(safeName));

    res.status(upstream.status === 206 ? 206 : 200);
    res.setHeader('Content-Type', resolvedMime);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (contentLength) res.setHeader('Content-Length', contentLength);
    const contentRange = upstream.headers.get('content-range');
    if (contentRange) res.setHeader('Content-Range', contentRange);

    if (req.method === 'HEAD') {
      return res.end();
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length <= 0) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  } catch {
    if (!res.headersSent) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
    return res.end();
  } finally {
    clearTimeout(timer);
  }
}

app.head('/api/media/download', (req: Request, res: Response) => {
  void handleMediaDownload(req, res);
});

app.get('/api/media/download', (req: Request, res: Response) => {
  void handleMediaDownload(req, res);
});

// HEAD & GET /api/download-mp4?id=... - Dedicated mobile-safe MP4 proxy
// Enforces Content-Type: video/mp4, Content-Disposition: attachment; filename="loopreel-video.mp4"
// (or inline when ?inline=1 for "Open Video" / "Long-Press to Save"), Range support, and HEAD size > 0 verification.
async function handleDownloadMp4Proxy(req: Request, res: Response) {
  const rawId =
    typeof req.query.id === 'string' && req.query.id.trim()
      ? req.query.id.trim()
      : typeof req.query.url === 'string' && req.query.url.trim()
      ? req.query.url.trim()
      : '';
  const requestedFilename =
    typeof req.query.filename === 'string' && req.query.filename.trim()
      ? req.query.filename.trim()
      : 'loopreel-video.mp4';
  const asInline = req.query.inline === '1' || req.query.inline === 'true';

  if (!rawId || rawId.startsWith('blob:') || rawId.startsWith('data:')) {
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', '0');
      return res.status(404).end();
    }
    return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
  }

  let targetSource = rawId;

  // 1) Bare render file ID (e.g. "job_1234", "job_1234.mp4", "run_abc.mp4") — reject traversal
  if (!targetSource.startsWith('/') && !/^https?:\/\//i.test(targetSource)) {
    if (targetSource.includes('..') || targetSource.includes('/') || targetSource.includes('\\')) {
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
    const directFile =
      resolveExistingRenderFile(targetSource) ||
      (!path.extname(targetSource) ? resolveExistingRenderFile(`${targetSource}.mp4`) : null);
    if (directFile) {
      return streamLocalFileWithRange(req, res, directFile, {
        asAttachment: !asInline,
        downloadFilename: sanitizeDownloadFilename(requestedFilename, 'loopreel-video.mp4'),
        cacheControl: 'no-store',
      });
    }
    // Check shared cross-domain media manifest by mediaId, filename, or runId
    const sharedById = resolveSharedMediaRecord(targetSource);
    if (sharedById && sharedById.mediaUrl && sharedById.mediaUrl.startsWith('https://')) {
      targetSource = sharedById.mediaUrl;
    } else {
      // Check if id matches an Autopilot run log ID
      const matchedRun = listAutopilotRunLogs({ limit: 200 }).find((r) => r.id === targetSource);
      if (matchedRun?.mp4_url) {
        targetSource = matchedRun.mp4_url;
      } else {
        // Check configured permanent cloud bucket (Priority 1: S3/R2, Priority 2: GCS) directly by filename
        const cloudKey = targetSource.endsWith('.mp4') ? targetSource : `${targetSource}.mp4`;
        const cloudRange = typeof req.headers.range === 'string' ? req.headers.range : undefined;
        const cloudMethod = req.method === 'HEAD' ? 'HEAD' : 'GET';
        const cloudResp =
          (await fetchFromConfiguredS3(cloudKey, cloudMethod, cloudRange)) ||
          (await fetchFromConfiguredGcs(cloudKey, cloudMethod, cloudRange));
        if (cloudResp && cloudResp.ok) {
          const safeName = sanitizeDownloadFilename(requestedFilename, 'loopreel-video.mp4');
          const cl = cloudResp.headers.get('content-length');
          // Deterministic R2 hit: backfill manifest/run so queues unlock
          // permanently (0 credits, no re-render). Fire-and-forget.
          const relinkId = validateRenderId(targetSource);
          if (relinkId && cl && Number.parseInt(cl, 10) > 0) {
            void relinkSharedMediaByRenderId({ renderId: relinkId }).then((rec) => {
              if (!rec) return;
              const run = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find(
                (r) =>
                  r.id === relinkId ||
                  r.media_id === relinkId ||
                  r.retry_upload_filename === `${relinkId}.mp4`
              );
              if (run && isMissingOrExpiredMediaUrl(run.mp4_url)) {
                updateAutopilotRunLog(run.id, {
                  mp4_url: rec.mediaUrl,
                  media_id: rec.mediaId,
                  size_bytes: rec.sizeBytes,
                  downloadable: true,
                  media_status: 'ready',
                  status: 'completed',
                  error: undefined,
                });
              }
            }).catch(() => undefined);
          }
          if (cl && Number.parseInt(cl, 10) <= 0) {
            return req.method === 'HEAD'
              ? res.status(404).end()
              : res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
          }
          res.status(cloudResp.status === 206 && req.method !== 'HEAD' ? 206 : 200);
          res.setHeader('Content-Type', 'video/mp4');
          res.setHeader(
            'Content-Disposition',
            `${asInline ? 'inline' : 'attachment'}; filename="${safeName}"`
          );
          res.setHeader('Accept-Ranges', 'bytes');
          res.setHeader('X-Content-Type-Options', 'nosniff');
          res.setHeader('Cache-Control', 'no-store');
          if (cl) res.setHeader('Content-Length', cl);
          const cr = cloudResp.headers.get('content-range');
          if (cr) res.setHeader('Content-Range', cr);
          if (req.method === 'HEAD') return res.end();
          const buf = Buffer.from(await cloudResp.arrayBuffer());
          return res.send(buf);
        }

        if (req.method === 'HEAD') {
          res.setHeader('Content-Length', '0');
          return res.status(404).end();
        }
        return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
      }
    }
  }

  // 2) Local rendered file or public asset (strictly path-confined)
  const local = resolveSafeLocalMediaUrl(targetSource, req);
  if (local) {
    return streamLocalFileWithRange(req, res, local.filePath, {
      asAttachment: !asInline,
      downloadFilename: sanitizeDownloadFilename(requestedFilename, 'loopreel-video.mp4'),
      cacheControl: 'no-store',
    });
  }

  // Cross-domain fallback when targetSource is a relative /api/renders/<file> from another instance
  if (targetSource.startsWith('/')) {
    const sharedByPath = resolveSharedMediaRecord(targetSource);
    if (sharedByPath && sharedByPath.mediaUrl && sharedByPath.mediaUrl.startsWith('https://')) {
      targetSource = sharedByPath.mediaUrl;
    } else {
      const relKey = path.basename(targetSource.split('?')[0]);
      const relMethod = req.method === 'HEAD' ? 'HEAD' : 'GET';
      const relRange = typeof req.headers.range === 'string' ? req.headers.range : undefined;
      const gcsResp =
        (await fetchFromConfiguredS3(relKey, relMethod, relRange)) ||
        (await fetchFromConfiguredGcs(relKey, relMethod, relRange));
      if (gcsResp && gcsResp.ok) {
        const safeName = sanitizeDownloadFilename(requestedFilename, 'loopreel-video.mp4');
        const cl = gcsResp.headers.get('content-length');
        res.status(gcsResp.status === 206 && req.method !== 'HEAD' ? 206 : 200);
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          `${asInline ? 'inline' : 'attachment'}; filename="${safeName}"`
        );
        res.setHeader('Accept-Ranges', 'bytes');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-store');
        if (cl) res.setHeader('Content-Length', cl);
        const cr = gcsResp.headers.get('content-range');
        if (cr) res.setHeader('Content-Range', cr);
        if (req.method === 'HEAD') return res.end();
        const buf = Buffer.from(await gcsResp.arrayBuffer());
        return res.send(buf);
      }

      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
  }

  // 3) External public HTTPS MP4 URL (strict SSRF protection)
  let parsed: URL;
  try {
    parsed = validateExternalUrl(targetSource);
  } catch (err: any) {
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', '0');
      return res.status(400).end();
    }
    return res.status(400).json({ error: err?.message || 'Invalid video URL.' });
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30_000);
  try {
    const upstreamHeaders: Record<string, string> = {};
    if (typeof req.headers.range === 'string' && req.headers.range.startsWith('bytes=')) {
      upstreamHeaders.Range = req.headers.range;
    }

    let upstream = await fetch(parsed.toString(), {
      method: req.method === 'HEAD' ? 'HEAD' : 'GET',
      headers: upstreamHeaders,
      redirect: 'follow',
      signal: controller.signal,
    });

    if (upstream.url) {
      validateExternalUrl(upstream.url);
    }

    if (
      req.method === 'HEAD' &&
      (upstream.status === 405 || upstream.status === 403 || upstream.status === 501)
    ) {
      upstream = await fetch(parsed.toString(), {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (upstream.url) {
        validateExternalUrl(upstream.url);
      }
    }

    if (!upstream.ok) {
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const ct = (upstream.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json') || ct.includes('text/plain')) {
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const contentRange = upstream.headers.get('content-range');
    let totalBytes: number | undefined;
    if (contentRange) {
      const m = /\/(\d+)$/.exec(contentRange);
      if (m) totalBytes = Number.parseInt(m[1], 10);
    }
    const contentLengthHeader = upstream.headers.get('content-length');
    if (!totalBytes && contentLengthHeader) {
      totalBytes = Number.parseInt(contentLengthHeader, 10);
    }
    if (typeof totalBytes === 'number' && totalBytes <= 0) {
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }

    const safeName = sanitizeDownloadFilename(requestedFilename, 'loopreel-video.mp4');
    res.status(upstream.status === 206 && req.method !== 'HEAD' ? 206 : 200);
    res.setHeader('Content-Type', 'video/mp4');
    res.setHeader(
      'Content-Disposition',
      asInline ? `inline; filename="${safeName}"` : `attachment; filename="${safeName}"`
    );
    res.setHeader('Accept-Ranges', upstream.headers.get('accept-ranges') || 'bytes');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    if (typeof totalBytes === 'number' && totalBytes > 0) {
      res.setHeader('Content-Length', String(totalBytes));
    } else if (contentLengthHeader) {
      res.setHeader('Content-Length', contentLengthHeader);
    }
    if (contentRange && req.method !== 'HEAD') {
      res.setHeader('Content-Range', contentRange);
    }

    if (req.method === 'HEAD') {
      return res.end();
    }

    const buf = Buffer.from(await upstream.arrayBuffer());
    if (buf.length <= 0) {
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
    res.setHeader('Content-Length', String(buf.length));
    return res.send(buf);
  } catch {
    if (!res.headersSent) {
      if (req.method === 'HEAD') {
        res.setHeader('Content-Length', '0');
        return res.status(404).end();
      }
      return res.status(404).json({ error: MISSING_MEDIA_MESSAGE, missing: true });
    }
    return res.end();
  } finally {
    clearTimeout(timer);
  }
}

app.head('/api/download-mp4', (req: Request, res: Response) => {
  void handleDownloadMp4Proxy(req, res);
});

app.get('/api/download-mp4', (req: Request, res: Response) => {
  void handleDownloadMp4Proxy(req, res);
});

// -----------------------------------------------------------------------------
// POST /api/render - Real FFmpeg 9:16 (1080x1920, 30fps, H.264+AAC) MP4 Render
// -----------------------------------------------------------------------------
app.post('/api/render', async (req: Request, res: Response) => {
  const {
    job,
    engine = 'ffmpeg',
    useFreeTrial = false,
    freeMissingMediaRerender = false,
  }: {
    job: RenderJob;
    engine?: 'remotion' | 'ffmpeg';
    useFreeTrial?: boolean;
    freeMissingMediaRerender?: boolean;
  } = req.body;

  if (!job || !job.jobId || !Array.isArray(job.scenes) || job.scenes.length === 0) {
    return res.status(400).json({
      error: 'Invalid RenderJob manifest: jobId and at least 1 scene are required.',
    });
  }

  const totalDurationSec = job.scenes.reduce((sum, s) => sum + (Number(s.durationSec) || 3), 0);
  const totalFrames = Math.max(1, Math.round(totalDurationSec * (job.fps || 30)));

  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({
      error: 'Please sign up free with Google to compile or export MP4 videos.',
      requiresSignIn: true,
    });
  }

  const isOwnerVerified = isVerifiedOwnerUser(verified);
  let freeTrialUserId: string | null = null;
  // Client branding is never trusted. Scenes are clean; only a server-reserved
  // free trial gets the end card. Paid and uncertain exports default clean.
  let renderJob: RenderJob = {
    ...job,
    branding: cleanBrandingForEndCardContext(
      resolveEndCardContext({
        paidSubscriber: getUserPurchaseSummary(verified.uid).paidAccounts > 0,
        showEndCard: job.branding?.showEndCard,
      })
    ),
  };

  // Automatic alignment QA gate (every export, no manual steps):
  // check -> auto-repair -> re-check. Never export misaligned.
  {
    const gate = runAlignmentGate(renderJob);
    if (!gate.ok) {
      return res.status(422).json({
        error: `Alignment QA failed after auto-repair: ${gate.issues.map((i) => i.detail).join(' ')}`,
        alignmentIssues: gate.issues,
      });
    }
    renderJob = { ...gate.job, branding: renderJob.branding };
  }

  if (useFreeTrial && !isOwnerVerified && !freeMissingMediaRerender) {
    await refreshFreeTrialStore();
    const hasTrueAnimationScene = job.scenes.some((s) => s.mediaType === 'video');
    const reservation = reserveFreeTrialExport({
      userId: verified.uid,
      projectId: job.jobId,
      durationSec: totalDurationSec,
      hasTrueAnimationScene,
    });

    if (!reservation.ok) {
      return res.status(reservation.statusCode).json({
        error: reservation.error,
        freeTrialBlocked: true,
      });
    }

    await flushFreeTrialStore();
    freeTrialUserId = verified.uid;
    // Force the clean-scene + end-card treatment server-side so free-trial
    // exports cannot strip attribution or re-add a permanent top banner.
    renderJob = {
      ...renderJob,
      branding: cleanBrandingForEndCardContext(
        resolveEndCardContext({ freeTrialReserved: true })
      ),
    };
  }

  const outputDuration = outputDurationSec(totalDurationSec, renderJob.branding);
  const initialProgress: RenderProgress = {
    jobId: renderJob.jobId,
    stage: 'Preparing Assets',
    progress: 2,
    currentFrame: 0,
    totalFrames: Math.max(1, Math.round(outputDuration * (renderJob.fps || 30))),
    fps: renderJob.fps || 30,
    estimatedSecRemaining: Math.ceil(outputDuration * 0.8),
    elapsedSec: 0,
    durationSec: outputDuration,
    endCardContext: renderJob.branding?.endCardContext,
  };

  setRenderJobState(renderJob.jobId, initialProgress);

  res.status(202).json({
    status: 'accepted',
    jobId: renderJob.jobId,
    engine,
    totalFrames: initialProgress.totalFrames,
    durationSec: outputDuration,
    sceneDurationSec: totalDurationSec,
    endCardContext: renderJob.branding?.endCardContext,
    freeTrialApplied: Boolean(freeTrialUserId),
    message: freeTrialUserId
      ? 'Free trial 9:16 MP4 compilation started with clean scenes and a LoopReel end card.'
      : 'Real H.264 + AAC 1080x1920 MP4 compilation started with clean scenes.',
    streamUrl: `/api/render/stream/${encodeURIComponent(renderJob.jobId)}`,
    pollUrl: `/api/render/progress/${encodeURIComponent(renderJob.jobId)}`,
  });

  // Execute real FFmpeg rendering asynchronously and push updates via SSE
  renderRealMp4Job(renderJob, (progressUpdate) => {
    let emittedUpdate = progressUpdate;
      if (progressUpdate.stage === 'Completed' && progressUpdate.videoUrl) {
        if (freeTrialUserId) {
          markFreeTrialUsed({
            userId: freeTrialUserId,
            projectId: renderJob.jobId,
            durationSec: totalDurationSec,
          });
          void flushFreeTrialStore();
          // Referral reward: +50 to the referrer only now that the referred
          // user has completed their free trial video. Idempotent per
          // referred uid; identity is the server-verified Firebase user.
          void (async () => {
            try {
              await refreshGrowthCreditsStore();
              awardReferralForFreeTrialCompletion({
                referredUid: verified.uid,
                referredEmail: verified.email,
                projectId: renderJob.jobId,
              });
              await flushGrowthCreditsStore();
            } catch {
              // Referral awarding must never break a completed render.
            }
          })();
          emittedUpdate = { ...progressUpdate, freeTrialUsed: true };
        }
        // Automatically mirror Apex Cinema Labs / Studio MP4 exports into autopilot_runs so
        // Owner Dashboard & Autopilot Queue/History stay consistent across all creation paths.
        const titleLower = String(renderJob.title || '').toLowerCase();
        const isApexTitle =
          APEX_CINEMA_PRESETS.some(
            (p) => titleLower.includes(p.title.toLowerCase()) || p.title.toLowerCase().includes(titleLower)
          ) ||
          titleLower.includes('sub-zero') ||
          titleLower.includes('whiteout trench') ||
          titleLower.includes('apex');
        if (isApexTitle && verified) {
          const mirrorGate = evaluateReadyMediaGate({
            mp4Url: progressUpdate.videoUrl,
            sizeBytes: progressUpdate.fileSizeBytes,
            publicHeadVerified: progressUpdate.verifiedPublicHead,
            publicHeadStatus: progressUpdate.publicHeadStatus,
            persisted: Boolean(resolveSharedMediaRecord(progressUpdate.videoUrl || '')),
          });
          appendAutopilotRunLog({
            id: renderJob.jobId,
            ownerId: verified.uid,
            status: mirrorGate.ready ? 'completed' : 'missing_media',
            media_id: progressUpdate.mediaId,
            size_bytes: progressUpdate.fileSizeBytes,
            downloadable: mirrorGate.ready,
            media_status: mirrorGate.ready ? 'ready' : 'missing_media',
            error: mirrorGate.ready ? undefined : mirrorGate.reason,
            lane: 'apex-cinema',
            resolvedLane: 'apex-cinema',
            title: renderJob.title || 'Apex Cinema Video',
            topic: renderJob.description || renderJob.title || 'Apex Cinema Labs',
            mp4_url: progressUpdate.videoUrl,
            cover_url: progressUpdate.coverUrl || '',
            storage_mode:
              progressUpdate.storageMode === 's3_bucket' || progressUpdate.storageMode === 'gcs_bucket'
                ? 'storage_bucket'
                : 'local_renders_public_fallback',
            credits_used: mirrorGate.ready ? 12 : 0,
            duration_sec: progressUpdate.durationSec,
            end_card_context: progressUpdate.endCardContext,
            end_card_applied: Boolean(progressUpdate.endCardApplied),
            created_at: new Date().toISOString(),
            completed_at: mirrorGate.ready ? new Date().toISOString() : undefined,
            trigger: 'manual',
            share_caption: `${renderJob.title || 'Apex Cinema'} #ApexCinemaLabs #Shorts #TikTok`,
            shared_platforms: [],
            vault_source: 'preset',
          });
        }
      } else if (freeTrialUserId && progressUpdate.stage === 'Failed') {
        releaseFreeTrialIfFailed({ userId: freeTrialUserId });
      void flushFreeTrialStore();
        void flushFreeTrialStore();
      }
    setRenderJobState(renderJob.jobId, emittedUpdate);
    notifySse(renderJob.jobId, emittedUpdate);
  }).catch((err: any) => {
    if (freeTrialUserId) {
      releaseFreeTrialIfFailed({ userId: freeTrialUserId });
      void flushFreeTrialStore();
    }
    const existing = getRenderJobState(renderJob.jobId);
    const isUploadErr = err instanceof SharedMediaUploadError;
    const failed: RenderProgress = {
      jobId: renderJob.jobId,
      stage: 'Failed',
      progress: isUploadErr ? 96 : existing?.progress || 0,
      currentFrame: existing?.currentFrame || 0,
      totalFrames,
      fps: renderJob.fps || 30,
      durationSec: totalDurationSec,
      localVideoUrl: isUploadErr ? err.localUrl : existing?.localVideoUrl,
      mediaId: isUploadErr ? err.mediaId : existing?.mediaId,
      fileSizeBytes: isUploadErr ? err.sizeBytes : existing?.fileSizeBytes,
      uploadFailed: isUploadErr || existing?.uploadFailed,
      uploadError: isUploadErr ? err.message : existing?.uploadError,
      retryUploadFilename: isUploadErr ? err.filename : existing?.retryUploadFilename,
      error: err?.message || 'MP4 compilation failed.',
    };
    setRenderJobState(renderJob.jobId, failed);
    notifySse(renderJob.jobId, failed);
  });
});

// -----------------------------------------------------------------------------
// POST /api/media/retry-upload - Retry uploading an already-compiled MP4 to R2/shared storage
// WITHOUT re-generating scenes, images, or voiceover audio.
// -----------------------------------------------------------------------------
app.post('/api/media/retry-upload', async (req: Request, res: Response) => {
  const rawFilename =
    typeof req.body?.filename === 'string'
      ? path.basename(req.body.filename.trim().split('?')[0])
      : '';
  const jobId = typeof req.body?.jobId === 'string' ? req.body.jobId.trim().slice(0, 128) : '';
  const runId = typeof req.body?.runId === 'string' ? req.body.runId.trim().slice(0, 128) : '';
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 160) : undefined;
  const mediaId =
    typeof req.body?.mediaId === 'string' ? req.body.mediaId.trim().slice(0, 128) : undefined;

  if (!rawFilename || !/^[a-zA-Z0-9._-]+\.mp4$/i.test(rawFilename)) {
    return res.status(400).json({
      success: false,
      error: 'Valid compiled MP4 filename is required for Retry Upload Only.',
    });
  }

  const localFilePath = resolveExistingRenderFile(rawFilename);
  if (!localFilePath || !fs.existsSync(localFilePath)) {
    return res.status(404).json({
      success: false,
      missing: true,
      error: `Compiled local MP4 (${rawFilename}) was not found on disk — a re-render is needed.`,
    });
  }

  try {
    const persisted = await persistCompiledMediaToSharedStorage({
      localFilePath,
      filename: rawFilename,
      mediaKind: 'video',
      mediaId,
      title,
      runId: runId || jobId || undefined,
    });

    const retryGate = evaluateReadyMediaGate({
      mp4Url: persisted.mediaUrl,
      sizeBytes: persisted.sizeBytes,
      publicHeadVerified: persisted.publicHeadVerified,
      publicHeadStatus: persisted.publicHeadStatus,
      persisted: true,
    });
    if (!retryGate.ready) {
      if (runId) {
        const existingRun = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find((r) => r.id === runId);
        if (existingRun) {
          appendAutopilotRunLog({
            ...existingRun,
            status: 'upload_failed',
            media_status: 'upload_failed',
            downloadable: false,
            error: retryGate.reason,
          });
        }
      }
      return res.status(502).json({ success: false, uploadFailed: true, error: retryGate.reason });
    }
    await flushSharedMediaManifestStore();
    const fileSizeMb = parseFloat((persisted.sizeBytes / (1024 * 1024)).toFixed(2));
    if (jobId) {
      const prev = getRenderJobState(jobId);
      const completedState: RenderProgress = {
        ...(prev || {
          jobId,
          currentFrame: 0,
          totalFrames: 0,
          fps: 30,
        }),
        jobId,
        stage: 'Completed',
        progress: 100,
        videoUrl: persisted.mediaUrl,
        localVideoUrl: persisted.localUrl,
        mediaId: persisted.mediaId,
        fileSizeBytes: persisted.sizeBytes,
        fileSizeMb,
        storageMode: persisted.storageMode,
        verifiedPublicHead: Boolean(persisted.publicHeadVerified),
        publicHeadStatus: persisted.publicHeadStatus,
        uploadFailed: false,
        uploadError: undefined,
        error: undefined,
      };
      setRenderJobState(jobId, completedState);
      notifySse(jobId, completedState);
    }

    if (runId) {
      const existingRun = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find(
        (r) => r.id === runId
      );
      if (existingRun) {
        appendAutopilotRunLog({
          ...existingRun,
          status: 'completed',
          mp4_url: persisted.mediaUrl,
          media_id: persisted.mediaId,
          size_bytes: persisted.sizeBytes,
          downloadable: true,
          media_status: 'ready',
          storage_mode:
            persisted.storageMode === 's3_bucket' || persisted.storageMode === 'gcs_bucket'
              ? 'storage_bucket'
              : 'local_renders_public_fallback',
          error: undefined,
          completed_at: new Date().toISOString(),
        });
      }
    }

    return res.json({
      success: true,
      mediaId: persisted.mediaId,
      filename: persisted.filename,
      videoUrl: persisted.mediaUrl,
      mediaUrl: persisted.mediaUrl,
      localVideoUrl: persisted.localUrl,
      sizeBytes: persisted.sizeBytes,
      fileSizeMb,
      storageMode: persisted.storageMode,
      publicHeadVerified: Boolean(persisted.publicHeadVerified),
      publicHeadStatus: persisted.publicHeadStatus,
      record: persisted,
    });
  } catch (err: any) {
    const isUploadErr = err instanceof SharedMediaUploadError;
    const msg = String(err?.message || 'Retry upload failed.');
    return res.status(502).json({
      success: false,
      uploadFailed: true,
      retryUploadFilename: rawFilename,
      status: isUploadErr ? err.status : undefined,
      code: isUploadErr ? err.code : undefined,
      error: msg,
    });
  }
});

// -----------------------------------------------------------------------------
// GET /api/render/stream/:jobId - Server-Sent Events (SSE) Real-Time Progress
// -----------------------------------------------------------------------------
app.get('/api/render/stream/:jobId', (req: Request, res: Response) => {
  const jobId = String(req.params.jobId || '');

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write('retry: 3000\n\n');

  if (!sseClients.has(jobId)) {
    sseClients.set(jobId, []);
  }
  sseClients.get(jobId)!.push(res);

  const current = getRenderJobState(jobId);
  if (current) {
    res.write(`data: ${JSON.stringify(current)}\n\n`);
    if (current.stage === 'Completed' || current.stage === 'Failed') {
      setTimeout(() => {
        try {
          res.end();
        } catch {
          // ignore
        }
      }, 150);
    }
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(`: keepalive ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, SSE_HEARTBEAT_INTERVAL_MS);

  req.on('close', () => {
    clearInterval(heartbeat);
    const list = sseClients.get(jobId);
    if (list) {
      sseClients.set(
        jobId,
        list.filter((client) => client !== res)
      );
    }
  });
});

// -----------------------------------------------------------------------------
// GET /api/render/progress/:jobId - Polling progress endpoint
// -----------------------------------------------------------------------------
app.get('/api/render/progress/:jobId', (req: Request, res: Response) => {
  const jobId = String(req.params.jobId || '');
  res.setHeader('Cache-Control', 'no-store');
  const progress = getRenderJobState(jobId);

  if (!progress) {
    return res.status(404).json({ error: `Render job ${jobId} not found.` });
  }

  return res.json(progress);
});

// -----------------------------------------------------------------------------
// POST /api/render/ffmpeg-preview - Generate FFmpeg CLI & Bash script
// -----------------------------------------------------------------------------
app.post('/api/render/ffmpeg-preview', (req: Request, res: Response) => {
  const { job }: { job: RenderJob } = req.body;
  if (!job) {
    return res.status(400).json({ error: 'RenderJob manifest required' });
  }
  try {
    const result = buildFFmpegScript(job);
    return res.json(result);
  } catch (err: any) {
    return res.status(500).json({ error: err.message || 'Failed to generate FFmpeg script' });
  }
});

// Safely converts data:image/* or local /api/renders/* media into a base64 image data URL
// (no remote fetch -> zero SSRF; strict filename confinement -> zero path traversal).
async function resolveLocalImageOrFrameDataUrl(
  rawUrl?: unknown
): Promise<string | undefined> {
  if (typeof rawUrl !== 'string') return undefined;
  const trimmed = rawUrl.trim();
  if (!trimmed) return undefined;
  if (trimmed.startsWith('data:image/')) {
    return trimmed.length <= 12_000_000 ? trimmed : undefined;
  }
  if (trimmed.startsWith('/api/renders/')) {
    const fname = path.basename(trimmed.replace('/api/renders/', '').split('?')[0]);
    const localPath = resolveExistingRenderFile(fname);
    if (!localPath || !fs.existsSync(localPath)) return undefined;
    const ext = path.extname(localPath).toLowerCase();
    if (ext === '.mp4' || ext === '.mov' || ext === '.webm') {
      return (await extractVideoFrameAsDataUrl(localPath, 0.5)) || undefined;
    }
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${fs.readFileSync(localPath).toString('base64')}`;
  }
  return undefined;
}

// -----------------------------------------------------------------------------
// POST /api/generate/image - Generate 9:16 Vertical Scene Image (Server-Side)
// -----------------------------------------------------------------------------
app.post('/api/generate/image', async (req: Request, res: Response) => {
  const {
    prompt = '',
    sceneIndex,
    apiKey = '',
    provider = 'gemini',
    visualStylePreset = DEFAULT_VISUAL_STYLE_PRESET,
    referenceImageDataUrl,
    referenceImageDataUrls,
    characterAnchor,
    seed,
    enforceAgeWardrobeGuard,
    correctionHint,
  }: {
    prompt?: string;
    sceneIndex?: number;
    apiKey?: string;
    provider?: string;
    visualStylePreset?: string;
    referenceImageDataUrl?: string;
    referenceImageDataUrls?: string[];
    characterAnchor?: string;
    seed?: number;
    enforceAgeWardrobeGuard?: boolean;
    correctionHint?: string;
  } = req.body || {};

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ success: false, error: 'Scene prompt is required.' });
  }

  const styledPrompt = applyVisualStylePrompt(prompt, visualStylePreset);

  // Optional OpenAI DALL-E 3 override if user configured an OpenAI key in Settings
  if (apiKey && typeof apiKey === 'string' && apiKey.startsWith('sk-') && provider === 'openai') {
    try {
      const openAiRes = await fetch('https://api.openai.com/v1/images/generations', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey.trim()}`,
        },
        body: JSON.stringify({
          model: 'dall-e-3',
          prompt: `9:16 vertical portrait: ${styledPrompt}`,
          n: 1,
          size: '1024x1792',
          response_format: 'b64_json',
        }),
      });

      if (openAiRes.ok) {
        const data = await openAiRes.json();
        const b64 = data.data?.[0]?.b64_json;
        if (b64) {
          return res.json({
            success: true,
            imageUrl: `data:image/png;base64,${b64}`,
            provider: 'openai-dalle3',
            prompt: styledPrompt,
            visualStylePreset,
            seedApplied: false,
          });
        }
      }
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        error: `OpenAI image generation failed: ${err?.message || 'Unknown error'}`,
      });
    }
  }

  try {
    const resolvedRef = await resolveLocalImageOrFrameDataUrl(referenceImageDataUrl);
    const resolvedRefs: string[] = [];
    if (Array.isArray(referenceImageDataUrls)) {
      for (const raw of referenceImageDataUrls.slice(0, 3)) {
        const resolved = await resolveLocalImageOrFrameDataUrl(raw);
        if (resolved) resolvedRefs.push(resolved);
      }
    }
    const result = await generateSceneImage(prompt, visualStylePreset, {
      referenceImageDataUrl: resolvedRef,
      referenceImageDataUrls: resolvedRefs.length > 0 ? resolvedRefs : undefined,
      characterAnchor: typeof characterAnchor === 'string' ? characterAnchor.trim() : undefined,
      seed: typeof seed === 'number' && Number.isFinite(seed) ? seed : undefined,
      enforceAgeWardrobeGuard:
        typeof enforceAgeWardrobeGuard === 'boolean' ? enforceAgeWardrobeGuard : true,
      sceneIndex: typeof sceneIndex === 'number' && Number.isFinite(sceneIndex) ? sceneIndex : undefined,
      correctionHint: typeof correctionHint === 'string' && correctionHint.trim() ? correctionHint.trim() : undefined,
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined,
    });
    let publicUrl = result.imageUrl;
    if (result.imageUrl.startsWith('data:')) {
      const match = result.imageUrl.match(/^data:image\/([a-zA-Z0-9.+]+);base64,(.+)$/);
      if (match) {
        const ext = match[1].toLowerCase().includes('png') ? 'png' : 'jpg';
        const buffer = Buffer.from(match[2], 'base64');
        const saved = saveMediaBufferToRenders(buffer, `scene_${req.body?.sceneIndex ?? 'img'}`, ext);
        publicUrl = saved.publicPath;
      }
    }
    return res.json({
      success: true,
      imageUrl: publicUrl,
      mimeType: result.mimeType,
      provider: result.provider,
      prompt: styledPrompt,
      visualStylePreset,
      seedApplied: result.seedApplied,
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

// -----------------------------------------------------------------------------
// POST /api/check-character-consistency - Pre-export Scene vs Scene 1 check
// -----------------------------------------------------------------------------
app.post('/api/check-character-consistency', async (req: Request, res: Response) => {
  const {
    referenceImageUrl,
    candidateImageUrl,
    characterAnchor,
    sceneIndex = 1,
    projectId,
  }: {
    referenceImageUrl?: string;
    candidateImageUrl?: string;
    characterAnchor?: string;
    sceneIndex?: number;
    projectId?: string;
  } = req.body || {};

  const refDataUrl = await resolveLocalImageOrFrameDataUrl(referenceImageUrl);
  const candDataUrl = await resolveLocalImageOrFrameDataUrl(candidateImageUrl);
  if (!refDataUrl || !candDataUrl) {
    return res.status(400).json({
      success: false,
      error: 'Both referenceImageUrl and candidateImageUrl must be valid local render paths or image data URLs.',
    });
  }

  try {
    const result = await checkSceneCharacterConsistency({
      referenceImageDataUrl: refDataUrl,
      candidateImageDataUrl: candDataUrl,
      characterAnchor: typeof characterAnchor === 'string' ? characterAnchor.trim() : undefined,
      sceneIndex: Math.max(0, Number.isFinite(Number(sceneIndex)) ? Number(sceneIndex) : 1),
    });

    let clientUsage;
    if (result.usageInfo) {
      const actor = await resolveUsageActor(req);
      const logged = recordServerAiUsageEvent({
        featureType: result.usageInfo.featureType,
        model: result.usageInfo.model,
        usage: result.usageInfo.usage,
        estimated: result.usageInfo.estimated,
        userId: actor.userId,
        userLabel: actor.userLabel,
        projectId: typeof projectId === 'string' ? projectId : undefined,
      });
      clientUsage = logged.clientUsage;
    }

    return res.json({
      success: true,
      consistent: result.consistent,
      score: result.score,
      reason: result.reason,
      driftFlags: result.driftFlags,
      aiUsage: clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

// -----------------------------------------------------------------------------
// POST /api/generate/video - Generate 5s 9:16 AI Video Clip via Gemini Omni Flash
// -----------------------------------------------------------------------------
app.post('/api/generate/video', async (req: Request, res: Response) => {
  await refreshStripePassStore();
  const {
    prompt = '',
    imageDataUrl,
    imageDataUrls,
    durationSec = 8,
    sceneId = 'clip',
    visualStylePreset,
    useVideoPass = false,
    passId,
    projectId,
    totalDurationSec,
    finalizePass = false,
    sfxPrompt,
    characterAnchor,
    seed,
    enforceAgeWardrobeGuard,
    sceneIndex,
    correctionHint,
  }: {
    prompt?: string;
    imageDataUrl?: string;
    imageDataUrls?: string[];
    durationSec?: number;
    sceneId?: string;
    visualStylePreset?: string;
    useVideoPass?: boolean;
    passId?: string;
    projectId?: string;
    totalDurationSec?: number;
    finalizePass?: boolean;
    sfxPrompt?: string;
    characterAnchor?: string;
    seed?: number;
    enforceAgeWardrobeGuard?: boolean;
    sceneIndex?: number;
    correctionHint?: string;
  } = req.body || {};

  if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ success: false, error: 'Scene prompt is required for video generation.' });
  }

  // 1. Strict server-side authentication gate: guests can NEVER invoke True AI Video (Veo)
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({
      success: false,
      error:
        'Sign in required. True AI Video requires a verified Single True AI Video Pass ($9.99) or paid plan (25 credits/scene).',
    });
  }

  const isOwner = isVerifiedOwnerUser(verified);
  const isQa = isQaTaggedRequest(req) || isOwnerOrQaUsageActor({ userId: verified.uid, email: verified.email });
  const clampedDurationSec = Math.max(3, Math.min(15, Math.round(Number(durationSec) || 8)));

  // 2. Hard $7.00 daily cap across ALL Owner, QA, and Cron/Autopilot True AI calls combined
  if (isOwner || isQa) {
    await refreshAiUsageStores();
    const { spentTodayUsd } = getOwnerQaDailyTrueAiSpendUsd();
    const capCheck = evaluateOwnerQaDailyTrueAiCap({
      spentTodayUsd,
      projectedCallUsd: estimateTrueAiClipUsd(clampedDurationSec),
    });
    if (!capCheck.allowed) {
      return res.status(429).json({
        success: false,
        capReached: true,
        spentTodayUsd: capCheck.spentTodayUsd,
        capUsd: capCheck.capUsd,
        error: capCheck.error,
      });
    }
  }

  let activePassId: string | undefined;
  const verifiedActorUid = verified.uid;
  const resolvedProjectId =
    typeof projectId === 'string' && projectId.trim()
      ? projectId.trim().slice(0, 120)
      : `clip_${sceneId}`;

  // 3. Strict paid-only gate for non-owner / real users (0 free True AI renders)
  if (!isOwner) {
    if (useVideoPass) {
      const durationCheck =
        typeof totalDurationSec === 'number' && Number.isFinite(totalDurationSec)
          ? totalDurationSec
          : clampedDurationSec;
      const reserve = reservePassForVideo({
        userId: verified.uid,
        projectId: resolvedProjectId,
        durationSec: durationCheck,
        passId: typeof passId === 'string' && passId.trim() ? passId.trim() : undefined,
      });
      if (!reserve.ok || !reserve.pass) {
        return res.status(402).json({
          success: false,
          error: reserve.error || 'No available Single True AI Video Pass.',
        });
      }
      activePassId = reserve.pass.passId;
    } else {
      const paidEntitlement = await checkPaidTrueAiCreditsEntitlement(
        req,
        verified,
        TRUE_AI_CREDITS_PER_SCENE
      );
      const gate = evaluateRealUserTrueAiGate({
        isOwner: false,
        isAuthenticated: true,
        hasVerifiedVideoPass: false,
        hasVerifiedPaidPlan: paidEntitlement.hasPaidPlan,
        paidCreditsRemaining: paidEntitlement.paidCreditsRemaining,
        requiredCredits: TRUE_AI_CREDITS_PER_SCENE,
      });
      if (!gate.allowed) {
        return res.status(gate.httpStatus).json({
          success: false,
          paidRequired: true,
          error: gate.error,
        });
      }
    }
  }

  const resolvedImageDataUrl = await resolveLocalImageOrFrameDataUrl(imageDataUrl);
  const resolvedImageDataUrls: string[] = [];
  if (Array.isArray(imageDataUrls)) {
    for (const raw of imageDataUrls.slice(0, 3)) {
      const resolved = await resolveLocalImageOrFrameDataUrl(raw);
      if (resolved) resolvedImageDataUrls.push(resolved);
    }
  }

  try {
    const result = await generateSceneVideo({
      prompt,
      imageDataUrl: resolvedImageDataUrl,
      imageDataUrls: resolvedImageDataUrls.length > 0 ? resolvedImageDataUrls : undefined,
      durationSec: clampedDurationSec,
      visualStylePreset: typeof visualStylePreset === 'string' ? visualStylePreset : undefined,
      sfxPrompt: typeof sfxPrompt === 'string' && sfxPrompt.trim() ? sfxPrompt.trim() : undefined,
      characterAnchor: typeof characterAnchor === 'string' ? characterAnchor.trim() : undefined,
      seed: typeof seed === 'number' && Number.isFinite(seed) ? seed : undefined,
      enforceAgeWardrobeGuard:
        typeof enforceAgeWardrobeGuard === 'boolean' ? enforceAgeWardrobeGuard : true,
      sceneIndex: typeof sceneIndex === 'number' && Number.isFinite(sceneIndex) ? sceneIndex : undefined,
      correctionHint: typeof correctionHint === 'string' && correctionHint.trim() ? correctionHint.trim() : undefined,
    });

    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: resolvedProjectId,
      actorCategory: actor.actorCategory,
    });

    let passOutcome: string | undefined;
    let passSummary;
    if (activePassId && verifiedActorUid) {
      markPassSceneSucceeded({
        userId: verifiedActorUid,
        passId: activePassId,
        projectId: resolvedProjectId,
      });
      if (finalizePass) {
        const finalized = finalizePassOutcome({
          userId: verifiedActorUid,
          passId: activePassId,
          projectId: resolvedProjectId,
        });
        passOutcome = finalized.action;
      }
      passSummary = getUserPassSummary(verifiedActorUid);
    }

    const saved = saveMediaBufferToRenders(result.videoBuffer, `clip_${sceneId}`, 'mp4');
    return res.json({
      success: true,
      videoUrl: saved.publicPath,
      durationSec: result.durationSec,
      provider: result.provider,
      seedApplied: result.seedApplied,
      fileSizeBytes: result.videoBuffer.length,
      aiUsage: logged.clientUsage,
      passUsed: Boolean(activePassId),
      passId: activePassId,
      passOutcome,
      creditsCharged: activePassId ? 0 : undefined,
      availablePasses: passSummary?.availableCount,
    });
  } catch (err: any) {
    let passRestored = false;
    if (activePassId && verifiedActorUid && finalizePass) {
      const finalized = finalizePassOutcome({
        userId: verifiedActorUid,
        passId: activePassId,
        projectId: resolvedProjectId,
      });
      passRestored = finalized.action === 'restored';
    } else if (activePassId && verifiedActorUid) {
      const summaryBefore = getUserPassSummary(verifiedActorUid);
      const matching = summaryBefore.passes.find((p) => p.passId === activePassId);
      if (matching && matching.succeededSceneCount === 0) {
        const finalized = finalizePassOutcome({
          userId: verifiedActorUid,
          passId: activePassId,
          projectId: resolvedProjectId,
        });
        passRestored = finalized.action === 'restored';
      }
    }
    const { status, message } = formatApiError(err);
    return res.status(status).json({
      success: false,
      error: message,
      passRestored,
      passId: activePassId,
    });
  }
});

// -----------------------------------------------------------------------------
// POST /api/transform/video - Authenticated Photo/First-Frame -> 9:16 AI Video
// -----------------------------------------------------------------------------
app.post('/api/transform/video', async (req: Request, res: Response) => {
  await refreshStripePassStore();
  // 1. Strict auth gate: guests can never trigger paid Gemini Omni Flash generation
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({
      success: false,
      error: 'Please sign in with Google to generate a Photo-to-Video Transform clip (25 credits).',
    });
  }

  const {
    templateId = '',
    imageDataUrl = '',
    imageDataUrls = [],
    characterLock = true,
    customPrompt = '',
    captionText = '',
    hasPermission = false,
    useVideoPass = false,
    passId,
    projectId,
  }: {
    templateId?: string;
    imageDataUrl?: string;
    imageDataUrls?: string[];
    characterLock?: boolean;
    customPrompt?: string;
    captionText?: string;
    hasPermission?: boolean;
    useVideoPass?: boolean;
    passId?: string;
    projectId?: string;
  } = req.body || {};

  // 2. Permission confirmation required
  if (hasPermission !== true) {
    return res.status(400).json({
      success: false,
      error: 'Please confirm that you own this photo/video or have permission to use it before generating.',
    });
  }

  // 3. Validate template allowlist
  const template = typeof templateId === 'string' ? getTransformTemplateById(templateId.trim()) : undefined;
  if (!template) {
    return res.status(400).json({
      success: false,
      error: 'Please select a valid Transform template.',
    });
  }

  // 4. Validate 1-3 uploaded reference images (photo or extracted first frames)
  const rawRefs = [
    ...(Array.isArray(imageDataUrls) ? imageDataUrls : []),
    ...(typeof imageDataUrl === 'string' && imageDataUrl.trim() ? [imageDataUrl] : []),
  ];
  const referenceImages = rawRefs
    .filter((v): v is string => typeof v === 'string' && Boolean(v.trim()))
    .map((v) => v.trim())
    .filter((v, i, arr) => arr.indexOf(v) === i);
  if (referenceImages.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Please upload a photo (JPG/PNG/WebP) or short video (MP4/MOV) first.',
    });
  }
  if (referenceImages.length > MAX_REFERENCE_IMAGES) {
    return res.status(400).json({
      success: false,
      error: `Please use at most ${MAX_REFERENCE_IMAGES} reference images.`,
    });
  }
  for (const ref of referenceImages) {
    if (!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(ref)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid reference image format. Only JPG, PNG, and WebP images are supported.',
      });
    }
    if (ref.length > 14_000_000) {
      return res.status(413).json({
        success: false,
        error: 'A reference image payload is too large. Please upload photos under 10 MB each.',
      });
    }
  }
  const trimmedImg = referenceImages[0];

  // 5. Strict safety check BEFORE reserving any pass or calling Gemini
  const cleanCustomPrompt =
    typeof customPrompt === 'string' ? customPrompt.trim().slice(0, MAX_CUSTOM_PROMPT_LENGTH) : '';
  const cleanCaptionText =
    typeof captionText === 'string' ? captionText.trim().slice(0, MAX_CAPTION_TEXT_LENGTH) : '';

  const safety = validateTransformSafety({
    customPrompt: cleanCustomPrompt,
    captionText: cleanCaptionText,
    templateId: template.id,
  });
  if (!safety.allowed) {
    return res.status(400).json({
      success: false,
      blockedBySafety: true,
      category: safety.category || 'unsafe',
      error:
        safety.reason ||
        'Prompt blocked by safety policy. No video was generated and no credits were charged.',
    });
  }

  const resolvedProjectId =
    typeof projectId === 'string' && projectId.trim()
      ? projectId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120)
      : `transform_${template.id}_${Date.now().toString(36)}`;

  const isOwner = isVerifiedOwnerUser(verified);
  const isQa =
    isQaTaggedRequest(req) || isOwnerOrQaUsageActor({ userId: verified.uid, email: verified.email });

  // 5b. Hard $7.00 daily cap across ALL Owner, QA, and Cron/Autopilot True AI calls combined
  if (isOwner || isQa) {
    await refreshAiUsageStores();
    const { spentTodayUsd } = getOwnerQaDailyTrueAiSpendUsd();
    const capCheck = evaluateOwnerQaDailyTrueAiCap({
      spentTodayUsd,
      projectedCallUsd: estimateTrueAiClipUsd(TRANSFORM_CLIP_DURATION_SEC),
    });
    if (!capCheck.allowed) {
      return res.status(429).json({
        success: false,
        capReached: true,
        spentTodayUsd: capCheck.spentTodayUsd,
        capUsd: capCheck.capUsd,
        error: capCheck.error,
      });
    }
  }

  // 6. Strict paid-only gate for non-owner / real users (0 free True AI renders)
  let activePassId: string | undefined;
  if (!isOwner) {
    if (useVideoPass) {
      const reserve = reservePassForVideo({
        userId: verified.uid,
        projectId: resolvedProjectId,
        durationSec: TRANSFORM_CLIP_DURATION_SEC,
        passId: typeof passId === 'string' && passId.trim() ? passId.trim() : undefined,
      });
      if (!reserve.ok || !reserve.pass) {
        return res.status(402).json({
          success: false,
          error: reserve.error || 'No available Single True AI Video Pass.',
        });
      }
      activePassId = reserve.pass.passId;
    } else {
      const paidEntitlement = await checkPaidTrueAiCreditsEntitlement(
        req,
        verified,
        TRANSFORM_CREDIT_COST
      );
      const gate = evaluateRealUserTrueAiGate({
        isOwner: false,
        isAuthenticated: true,
        hasVerifiedVideoPass: false,
        hasVerifiedPaidPlan: paidEntitlement.hasPaidPlan,
        paidCreditsRemaining: paidEntitlement.paidCreditsRemaining,
        requiredCredits: TRANSFORM_CREDIT_COST,
      });
      if (!gate.allowed) {
        return res.status(gate.httpStatus).json({
          success: false,
          paidRequired: true,
          error: gate.error,
        });
      }
    }
  }

  try {
    const safePrompt = buildSafeTransformPrompt(template, cleanCustomPrompt, {
      characterLock: characterLock !== false,
      referenceCount: referenceImages.length,
    });
    const result = await generateSceneVideo({
      prompt: safePrompt,
      imageDataUrls: referenceImages,
      durationSec: TRANSFORM_CLIP_DURATION_SEC,
      visualStylePreset: template.visualStylePreset,
      resolution: '1080p',
    });
    // Guarantee true 1080x1920 output file even if provider returns 720p.
    const normalized = await normalizeVideoBufferTo1080x1920(result.videoBuffer);

    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: resolvedProjectId,
      actorCategory: actor.actorCategory,
    });

    let passOutcome: string | undefined;
    let passSummary;
    if (activePassId) {
      markPassSceneSucceeded({
        userId: verified.uid,
        passId: activePassId,
        projectId: resolvedProjectId,
      });
      const finalized = finalizePassOutcome({
        userId: verified.uid,
        passId: activePassId,
        projectId: resolvedProjectId,
      });
      passOutcome = finalized.action;
      passSummary = getUserPassSummary(verified.uid);
    }

    const saved = saveMediaBufferToRenders(normalized.buffer, `transform_${template.id}`, 'mp4');
    return res.json({
      success: true,
      projectId: resolvedProjectId,
      videoUrl: saved.publicPath,
      durationSec: result.durationSec,
      templateId: template.id,
      templateLabel: template.label,
      provider: result.provider,
      fileSizeBytes: normalized.buffer.length,
      width: normalized.width,
      height: normalized.height,
      referenceCount: referenceImages.length,
      characterLock: characterLock !== false,
      aiUsage: logged.clientUsage,
      passUsed: Boolean(activePassId),
      passId: activePassId,
      passOutcome,
      creditsRequired: activePassId ? 0 : TRANSFORM_CREDIT_COST,
      freeTrialPreserved: true,
      dedicatedFreeStudioVideoToken: getFreeTrialStatus(verified.uid).dedicatedFreeStudioVideoToken,
      availablePasses: passSummary?.availableCount,
    });
  } catch (err: any) {
    let passRestored = false;
    if (activePassId) {
      const finalized = finalizePassOutcome({
        userId: verified.uid,
        passId: activePassId,
        projectId: resolvedProjectId,
      });
      passRestored = finalized.action === 'restored';
    }
    const { status, message } = formatApiError(err);
    return res.status(status).json({
      success: false,
      error: message,
      passRestored,
      passId: activePassId,
    });
  }
});

// -----------------------------------------------------------------------------
// POST /api/generate/voiceover - Real Spoken Voiceover (Gemini TTS / ElevenLabs)
// -----------------------------------------------------------------------------
app.post('/api/generate/voiceover', async (req: Request, res: Response) => {
  const {
    script = '',
    voiceId = '21m00Tcm4TlvDq8ikWAM',
    geminiVoice = 'Kore',
    voiceStyle = '',
    apiKey = '',
    speed = 1.0,
  }: {
    script?: string;
    voiceId?: string;
    geminiVoice?: string;
    voiceStyle?: string;
    apiKey?: string;
    speed?: number;
  } = req.body || {};

  if (!script || typeof script !== 'string' || !script.trim()) {
    return res.status(400).json({ success: false, error: 'Narration script is required.' });
  }

  // Optional ElevenLabs override when user configures their own ElevenLabs key
  if (apiKey && typeof apiKey === 'string' && apiKey.trim().length > 10) {
    const safeVoiceId = String(voiceId || '21m00Tcm4TlvDq8ikWAM').replace(/[^a-zA-Z0-9_-]/g, '');
    try {
      const elevenRes = await fetch(
        `https://api.elevenlabs.io/v1/text-to-speech/${safeVoiceId}/with-timestamps`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'xi-api-key': apiKey.trim(),
          },
          body: JSON.stringify({
            text: script.trim(),
            model_id: 'eleven_multilingual_v2',
            voice_settings: {
              stability: 0.5,
              similarity_boost: 0.75,
              speed: Math.max(0.7, Math.min(1.3, Number(speed) || 1.0)),
            },
          }),
        }
      );

      if (elevenRes.ok) {
        const payload: any = await elevenRes.json().catch(() => null);
        const mp3Buf = Buffer.from(String(payload?.audio_base64 || ''), 'base64');
        if (!mp3Buf.length) throw new Error('ElevenLabs returned no audio.');
        const saved = saveMediaBufferToRenders(mp3Buf, 'vo_eleven', 'mp3');
        // Actual duration from MP3 frames; real word timings from the
        // provider character alignment when present.
        const alignment = payload?.alignment || payload?.normalized_alignment;
        const charStarts: number[] = alignment?.character_start_times_seconds || [];
        const charEnds: number[] = alignment?.character_end_times_seconds || [];
        const actualDuration =
          parseMp3DurationSec(mp3Buf) ||
          (charEnds.length ? parseFloat(Math.max(...charEnds).toFixed(2)) : null) ||
          parseFloat(Math.max(2, tokenizeScript(script).length / 2.5).toFixed(2));
        let providerWords: Array<{ word: string; startSec: number; endSec: number }> | null = null;
        if (charStarts.length && charEnds.length) {
          providerWords = [];
          let charIdx = 0;
          for (const token of tokenizeScript(script)) {
            // Skip whitespace characters in the alignment stream.
            while (charIdx < charStarts.length && /\s/.test(String(alignment.characters?.[charIdx] ?? ' '))) charIdx++;
            const start = charStarts[charIdx];
            const end = charEnds[Math.min(charStarts.length - 1, charIdx + token.length - 1)];
            if (start === undefined || end === undefined) { providerWords = null; break; }
            providerWords.push({ word: token, startSec: start, endSec: end });
            charIdx += token.length;
          }
        }
        const estDuration = actualDuration;
        const words =
          normalizeProviderWordTimings(providerWords, script, actualDuration) ||
          buildCaptionWordsFromScript(script, actualDuration);
        return res.json({
          success: true,
          audioUrl: `data:audio/mpeg;base64,${mp3Buf.toString('base64')}`,
          fileUrl: saved.publicPath,
          durationSec: estDuration,
          words,
          provider: 'elevenlabs',
          voiceId: safeVoiceId,
        });
      }
      const errBody = await elevenRes.text().catch(() => '');
      return res.status(elevenRes.status).json({
        success: false,
        error: `ElevenLabs API error (${elevenRes.status}): ${errBody.slice(0, 200)}`,
      });
    } catch (err: any) {
      return res.status(502).json({
        success: false,
        error: `ElevenLabs connection failed: ${err?.message || 'Unknown error'}`,
      });
    }
  }

  // Primary server-side Gemini Text-to-Speech (gemini-3.8-flash-lite-tts)
  try {
    const result = await generateGeminiTts({
      script: script.trim(),
      voice: geminiVoice,
      style: voiceStyle,
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: typeof req.body?.projectId === 'string' ? req.body.projectId : undefined,
    });
    const saved = saveMediaBufferToRenders(result.wavBuffer, 'vo_gemini', 'wav');
    const words = alignCaptionWordsToWav(script.trim(), result.wavBuffer, result.durationSec);

    return res.json({
      success: true,
      audioUrl: saved.publicPath,
      durationSec: result.durationSec,
      words,
      voice: result.voice,
      provider: result.provider,
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

// -----------------------------------------------------------------------------
// POST /api/generate/story - AI Story, Script, Scene Prompts & Timed Captions
// -----------------------------------------------------------------------------
app.post('/api/generate/story', async (req: Request, res: Response) => {
  const {
    topic = '',
    length = '30s',
    visualStyle = '',
    storyFormat,
  }: {
    topic?: string;
    length?: '15s' | '30s' | '60s';
    visualStyle?: string;
    storyFormat?: 'default' | 'true-animal-story';
  } = req.body || {};

  if (!topic || typeof topic !== 'string' || !topic.trim()) {
    return res.status(400).json({ success: false, error: 'A story topic or premise is required.' });
  }

  const normalizedLength: '15s' | '30s' | '60s' =
    length === '15s' || length === '30s' || length === '60s' ? length : '30s';
  const normalizedFormat: 'default' | 'true-animal-story' =
    storyFormat === 'true-animal-story' ? 'true-animal-story' : 'default';

  try {
    const result = await generateViralStory({
      topic: topic.trim(),
      length: normalizedLength,
      visualStyle: typeof visualStyle === 'string' ? visualStyle : undefined,
      storyFormat: normalizedFormat,
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: result.job.jobId,
    });
    return res.json({
      success: true,
      job: result.job,
      script: result.script,
      reasoning: result.reasoning,
      provider: result.provider,
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

// -----------------------------------------------------------------------------
// POST /api/generate/vault-ideas - Generate 3 Fresh Animal Hero or Silent Skit Ideas
// -----------------------------------------------------------------------------
app.post('/api/generate/vault-ideas', async (req: Request, res: Response) => {
  const {
    mode = 'animal-hero',
    excludeTitles = [],
  }: {
    mode?: 'animal-hero' | 'silent-skit' | 'apex-cinema';
    excludeTitles?: string[];
  } = req.body || {};

  const normalizedMode: 'animal-hero' | 'silent-skit' | 'apex-cinema' =
    mode === 'silent-skit'
      ? 'silent-skit'
      : mode === 'apex-cinema'
      ? 'apex-cinema'
      : 'animal-hero';

  try {
    const result = await generateVaultIdeas({
      mode: normalizedMode,
      excludeTitles: Array.isArray(excludeTitles) ? excludeTitles : [],
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
    });
    return res.json({
      success: true,
      mode: normalizedMode,
      ideas: result.ideas,
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

// -----------------------------------------------------------------------------
// POST /api/generate/winning-idea - Gemini AI Scriptwriter from Winning Patterns
// -----------------------------------------------------------------------------
app.post('/api/generate/winning-idea', async (req: Request, res: Response) => {
  const {
    winningPatterns = [],
    targetTopic = 'AI & Future Technology Breakthroughs',
    length = '30s',
  }: {
    winningPatterns?: any[];
    targetTopic?: string;
    length?: '15s' | '30s' | '60s';
  } = req.body || {};

  const normalizedLength: '15s' | '30s' | '60s' =
    length === '15s' || length === '30s' || length === '60s' ? length : '30s';

  try {
    const result = await generateViralStory({
      topic: String(targetTopic || 'AI & Future Technology Breakthroughs'),
      length: normalizedLength,
      winningPatterns: Array.isArray(winningPatterns) ? winningPatterns : [],
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: result.job.jobId,
    });

    return res.json({
      success: true,
      job: result.job,
      script: result.script,
      reasoning: result.reasoning,
      provider: result.provider,
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
});

function extractClientIpKey(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    const first = fwd.split(',')[0].trim();
    if (first) return first;
  } else if (Array.isArray(fwd) && fwd.length > 0 && fwd[0]) {
    const first = fwd[0].split(',')[0].trim();
    if (first) return first;
  }
  return (req.ip || req.socket?.remoteAddress || 'unknown').trim();
}

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function injectHookGeneratorSeoHtml(html: string): string {
  const safeTitle = escapeHtmlAttr(HOOK_GENERATOR_SEO.title);
  const safeDesc = escapeHtmlAttr(HOOK_GENERATOR_SEO.description);
  const safeUrl = escapeHtmlAttr(HOOK_GENERATOR_SEO.canonicalUrl);
  const jsonLd = buildHookGeneratorJsonLd();

  let updated = html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<link\s+rel="canonical"[\s\S]*?\/>/i,
      `<link rel="canonical" href="${safeUrl}" />`
    );

  const extraHeadTags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${escapeHtmlAttr(HOOK_GENERATOR_SEO.siteName)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${safeTitle}" />`,
    `<meta name="twitter:description" content="${safeDesc}" />`,
    `<script type="application/ld+json" data-loopreel-seo="hook-generator">${jsonLd}</script>`,
  ].join('\n    ');

  updated = updated.replace('</head>', `    ${extraHeadTags}\n  </head>`);
  return updated;
}

function injectLegalSeoHtml(html: string, docType: 'privacy' | 'terms'): string {
  const isPrivacy = docType === 'privacy';
  const title = isPrivacy
    ? 'Privacy Policy — LoopReel Studio'
    : 'Terms of Service — LoopReel Studio';
  const description = isPrivacy
    ? 'LoopReel Studio (tryloopreel.com) Privacy Policy covering Google Sign-In, user-generated AI videos, Stripe billing, and data deletion.'
    : 'LoopReel Studio (tryloopreel.com) Terms of Service covering AI vertical video creation, accounts, Stripe billing, and our non-refundable digital credits/passes policy.';
  const canonicalUrl = isPrivacy
    ? 'https://tryloopreel.com/privacy'
    : 'https://tryloopreel.com/terms';

  const safeTitle = escapeHtmlAttr(title);
  const safeDesc = escapeHtmlAttr(description);
  const safeUrl = escapeHtmlAttr(canonicalUrl);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(
      /<meta\s+name="description"[\s\S]*?\/>/i,
      `<meta name="description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:title"[\s\S]*?\/>/i,
      `<meta property="og:title" content="${safeTitle}" />`
    )
    .replace(
      /<meta\s+property="og:description"[\s\S]*?\/>/i,
      `<meta property="og:description" content="${safeDesc}" />`
    )
    .replace(
      /<meta\s+property="og:url"[\s\S]*?\/>/i,
      `<meta property="og:url" content="${safeUrl}" />`
    )
    .replace(
      /<link\s+rel="canonical"[\s\S]*?\/>/i,
      `<link rel="canonical" href="${safeUrl}" />`
    );
}

// -----------------------------------------------------------------------------
// POST /api/public/hook-generator - Free Public Viral Hook Generator (Rate-Limited)
// -----------------------------------------------------------------------------
app.post('/api/public/hook-generator', async (req: Request, res: Response) => {
  const topic = sanitizeHookInput(req.body?.topic, 180);
  const niche = sanitizeHookInput(req.body?.niche, 60);
  const platform = normalizeHookPlatform(req.body?.platform);

  if (topic.length < 2) {
    return res.status(400).json({
      success: false,
      error: 'Please enter a topic or niche (at least 2 characters).',
    });
  }

  const clientIp = extractClientIpKey(req);
  const limit = checkHookGeneratorRateLimit(clientIp);
  if (!limit.allowed) {
    if (limit.retryAfterSec) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
    }
    return res.status(429).json({
      success: false,
      error: limit.reason || 'Rate limit reached. Please try again in a minute.',
      retryAfterSec: limit.retryAfterSec || 60,
    });
  }

  try {
    const result = await generateViralHooks({ topic, niche, platform });
    return res.json({
      success: true,
      ...result,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({
      success: false,
      error: message || 'Unable to generate viral hooks right now. Please try again.',
    });
  }
});

// -----------------------------------------------------------------------------
// GET /api/youtube/guard-status - Check YouTube Shorts 8h spacing & 2/day cap
// -----------------------------------------------------------------------------
app.get('/api/youtube/guard-status', (req: Request, res: Response) => {
  const minSpacingHours = Number(req.query.minSpacingHours) || 8;
  const maxPerDay = Number(req.query.maxPerDay) || 2;
  const guard = checkYouTubeUploadGuard({ minSpacingHours, maxPerDay });
  return res.json({ success: true, guard, ...guard });
});

// -----------------------------------------------------------------------------
// GET /api/upload-guard/check - 30-day duplicate/in-flight check by mediaUrl + title + platform
// -----------------------------------------------------------------------------
app.get('/api/upload-guard/check', (req: Request, res: Response) => {
  const mediaUrl = typeof req.query.mediaUrl === 'string' ? req.query.mediaUrl.trim() : '';
  const title = typeof req.query.title === 'string' ? req.query.title.trim() : '';
  const rawPlatforms = typeof req.query.platforms === 'string' ? req.query.platforms : '';
  const platforms = rawPlatforms
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const targetPlatforms =
    platforms.length > 0 ? platforms : ['TikTok', 'YouTube Shorts', 'Instagram Reels'];

  if (!mediaUrl && !title) {
    return res.json({ success: true, blockedAny: false, results: [], notices: [] });
  }

  const results = checkUploadGuardDuplicateStatus({
    mediaUrl,
    title,
    platforms: targetPlatforms,
  });
  const notices = results.filter((r) => r.blocked && r.notice).map((r) => r.notice as string);
  return res.json({
    success: true,
    blockedAny: notices.length > 0,
    results,
    notices,
  });
});

// -----------------------------------------------------------------------------
function extractSafeHttpSuccessUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return undefined;
  try {
    const parsed = new URL(trimmed);
    if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password) {
      return parsed.toString();
    }
  } catch {
    return undefined;
  }
  return undefined;
}

function extractPublishedPostUrlFromWebhookBody(rawText: string): string | undefined {
  if (!rawText || rawText.length > 32768) return undefined;
  const trimmed = rawText.trim();
  if (!trimmed.startsWith('{')) return undefined;
  try {
    const parsed = JSON.parse(trimmed) as Record<string, unknown>;
    const directCandidates = [
      parsed.publishedPostUrl,
      parsed.postUrl,
      parsed.post_url,
      parsed.publishedUrl,
      parsed.published_url,
      parsed.permalink,
      parsed.shareUrl,
      parsed.share_url,
      parsed.videoPostUrl,
      parsed.url,
    ];
    for (const c of directCandidates) {
      const safe = extractSafeHttpSuccessUrl(c);
      if (safe) return safe;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

// POST /api/webhook/auto-post - Send ONCE per Export ID with Strict HTTPS videoUrl, Made with AI Disclosure & 30-day Upload Guard
// -----------------------------------------------------------------------------
app.post('/api/webhook/auto-post', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user) {
    return res.status(401).json({
      success: false,
      webhookSent: false,
      error: 'Authentication required. Please sign in to dispatch posts.',
    });
  }
  const isOwnerCaller = isVerifiedOwnerUser(user);
  const owner = user;
  const payload = (req.body || {}) as AutoPostPayload & {
    aiDisclosureConfirmed?: boolean;
    madeWithAi?: boolean;
    aiGenerated?: boolean;
    aiDisclosureLabel?: string;
    webhookUrl?: string;
  };

  if (payload.aiDisclosureConfirmed === false) {
    return res.status(400).json({
      success: false,
      webhookSent: false,
      error:
        'Made with AI / AI-generated content disclosure confirmation is required before publishing to Instagram, Facebook, TikTok, or YouTube.',
    });
  }

  const targetPlatforms = Array.from(
    new Set(
      Array.isArray(payload.platforms) && payload.platforms.length > 0
        ? payload.platforms.filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
        : ['TikTok', 'YouTube Shorts', 'Instagram Reels', 'Facebook Reels']
    )
  );

  const storyId = String(payload.storyId || payload.exportId || payload.jobId || payload.title || 'story').trim();
  const exportId = String(payload.exportId || payload.jobId || storyId).trim();
  const channelId = String(payload.channelId || 'studio').trim();
  const postDate =
    payload.postDate && /^\d{4}-\d{2}-\d{2}$/.test(payload.postDate)
      ? payload.postDate
      : getUtcDateKey();
  const runId = String(payload.jobId || exportId || `post_${Date.now().toString(36)}`);
  const storyTitle = String(payload.title || 'Untold History Short').trim();

  const rawVideoUrl =
    typeof payload.videoUrl === 'string' && payload.videoUrl.trim()
      ? payload.videoUrl.trim()
      : typeof payload.video_url === 'string'
      ? payload.video_url.trim()
      : '';

  const skipWithWarning = (reasonDetail?: string) => {
    const skippedLogs = recordSkippedInvalidVideoUrl({
      ownerId: owner.uid,
      channelId,
      storyId,
      exportId,
      storyTitle,
      platforms: targetPlatforms,
      runId,
      dateKey: postDate,
    });
    console.warn(
      `[AutoPostWebhook] ${AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (exportId=${exportId}${
        reasonDetail ? `, reason=${reasonDetail}` : ''
      }). Webhook NOT sent.`
    );
    return res.status(400).json({
      success: false,
      skipped: true,
      webhookSent: false,
      warning: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
      error: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
      reason: reasonDetail || AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
      exportId,
      storyId,
      postDate,
      postingLogs: skippedLogs,
    });
  };

  // Strict pre-check BEFORE touching any external webhook: reject empty, blob:, data:, non-HTTPS, placeholders
  if (!rawVideoUrl || isDisallowedPlaceholderVideoUrl(rawVideoUrl)) {
    return skipWithWarning('Empty or placeholder videoUrl');
  }
  const rawLower = rawVideoUrl.toLowerCase();
  if (
    rawLower.startsWith('blob:') ||
    rawLower.startsWith('data:') ||
    rawLower.startsWith('file:') ||
    rawLower.startsWith('javascript:')
  ) {
    return skipWithWarning('blob:/data: URLs cannot be fetched by Make.com');
  }

  let customWebhookUrl =
    typeof payload.webhookUrl === 'string' ? payload.webhookUrl.trim() : '';
  if (!customWebhookUrl && isOwnerCaller) {
    await refreshAutopilotDailyStore().catch(() => {});
    customWebhookUrl =
      process.env.MAKE_WEBHOOK_URL?.trim() ||
      process.env.AUTOPILOT_WEBHOOK_URL?.trim() ||
      getDailyAutopilotConfig(owner.uid).webhookUrl?.trim() ||
      getPrimaryDailyAutopilotConfig().webhookUrl?.trim() ||
      '';
  }
  if (!customWebhookUrl) {
    return res.status(400).json({
      success: false,
      webhookSent: false,
      error:
        'No social automation webhook URL is connected yet. Add your Make.com, Zapier, or n8n HTTPS webhook URL in Connections (or paste it above) to auto-post to TikTok, Instagram, YouTube, and Facebook.',
    });
  }

  let safeUrl: URL;
  try {
    safeUrl = validateExternalUrl(customWebhookUrl);
  } catch (e: any) {
    return res.status(400).json({
      success: false,
      webhookSent: false,
      error: `Invalid webhook URL: ${e.message}`,
    });
  }

  // Resolve to a verified public https:// .mp4 or signed HTTPS download URL
  let publicVideoUrl = '';
  try {
    const resolved = await ensurePublicDirectMediaUrl(rawVideoUrl, undefined, {
      mediaKind: 'video',
    });
    const check = validatePublicHttpsVideoUrl(resolved);
    if (!check.valid) {
      return skipWithWarning(check.reason);
    }
    publicVideoUrl = check.url;
  } catch (err: any) {
    return skipWithWarning(err?.message || 'Unable to verify public HTTPS videoUrl');
  }

  // Optional coverUrl: only include if valid public HTTPS (never empty/relative/http)
  let publicCoverUrl: string | undefined;
  const rawCoverUrl =
    typeof payload.coverUrl === 'string' && payload.coverUrl.trim()
      ? payload.coverUrl.trim()
      : typeof payload.cover_url === 'string'
      ? payload.cover_url.trim()
      : '';
  if (rawCoverUrl) {
    try {
      const resolvedCover = await ensurePublicDirectMediaUrl(rawCoverUrl, undefined, {
        mediaKind: 'image',
      });
      publicCoverUrl = validatePublicHttpsCoverUrl(resolvedCover);
    } catch {
      publicCoverUrl = undefined;
    }
  }

  // Enforce YouTube Shorts metadata rules (<50 char title, #shorts, madeForKids: false)
  const ytMeta = buildYouTubeShortMetadata({
    title: storyTitle,
    description: payload.caption || storyTitle,
    hashtags: payload.hashtags,
  });

  const postTimestamp = new Date().toISOString();
  const scheduledTime = payload.scheduled_time || new Date(Date.now() + 10 * 60000).toISOString();
  const postingLogs: PostingLogEntry[] = [];
  const platformResults: Array<Record<string, unknown>> = [];
  const skippedDuplicates: string[] = [];
  const skippedLocked: string[] = [];
  const failedPlatforms: Array<{ platform: string; error: string }> = [];

  // Export-ID dedupe: send Make webhook AT MOST ONCE per exportId
  const exportLock = acquireExportWebhookLock({
    exportId,
    ownerId: owner.uid,
    channelId,
    storyId,
    storyTitle,
    platforms: targetPlatforms,
    dateKey: postDate,
  });

  if (exportLock.action === 'skip_duplicate') {
    const duplicateNotices: string[] = [];
    for (const platform of targetPlatforms) {
      const notice = `Already posted to ${platform} — duplicate blocked by Upload Guard`;
      duplicateNotices.push(notice);
      const lock = acquirePlatformPostLock({
        ownerId: owner.uid,
        channelId,
        storyId,
        storyTitle,
        platform,
        runId,
        dateKey: postDate,
      });
      skippedDuplicates.push(platform);
      postingLogs.push({ ...lock.entry, status: 'skipped_duplicate', errorMessage: notice });
      platformResults.push({
        platform,
        status: 'skipped_duplicate',
        duplicateBlocked: true,
        idempotencyKey: lock.idempotencyKey,
        exportId: exportLock.exportKey,
        reason: notice,
      });
    }
    const summary = duplicateNotices.join(' · ');
    return res.status(409).json({
      success: false,
      webhookSent: false,
      duplicateExport: true,
      duplicateBlocked: true,
      partialFailure: false,
      skippedAllDuplicates: true,
      exportId: exportLock.exportKey,
      postDate,
      storyId,
      blockedPlatforms: targetPlatforms,
      duplicateNotices,
      error: summary,
      message: summary,
      timestamp: postTimestamp,
      failedPlatforms,
      skippedDuplicates,
      skippedLocked,
      postingLogs,
      platforms: platformResults,
    });
  }

  if (exportLock.action === 'skip_locked') {
    const duplicateNotices = targetPlatforms.map(
      (p) => `Already posted to ${p} — duplicate blocked by Upload Guard (upload currently in-flight)`
    );
    const summary = duplicateNotices.join(' · ');
    return res.status(409).json({
      success: false,
      webhookSent: false,
      duplicateBlocked: true,
      exportId: exportLock.exportKey,
      blockedPlatforms: targetPlatforms,
      duplicateNotices,
      error: summary,
      message: summary,
    });
  }

  // Acquire per-platform 30-day Upload Guard + daily locks & filter already-posted or YouTube-spaced platforms
  const eligiblePlatforms: string[] = [];
  const uploadGuardHashesByPlatform = new Map<string, string[]>();
  const uploadGuardNotices: string[] = [];
  const blockedByUploadGuardPlatforms: string[] = [];

  for (const platform of targetPlatforms) {
    const isYouTube = platform.toLowerCase().includes('youtube');

    // 1. Strict 30-day Upload Guard: hash(normalized mediaUrl + normalized title + platform)
    const guardLock = acquireUploadGuardDuplicateLock({
      ownerId: owner.uid,
      mediaUrl: publicVideoUrl,
      alternateMediaUrls: rawVideoUrl && rawVideoUrl !== publicVideoUrl ? [rawVideoUrl] : [],
      title: storyTitle,
      platform,
      runId,
      exportId,
    });
    if (!guardLock.allowed) {
      const notice =
        guardLock.notice ||
        `Already posted to ${guardLock.platformLabel} — duplicate blocked by Upload Guard`;
      uploadGuardNotices.push(notice);
      blockedByUploadGuardPlatforms.push(guardLock.platformLabel);
      skippedDuplicates.push(guardLock.platformLabel);
      postingLogs.push({
        idempotencyKey: `ug_${guardLock.primaryHash.slice(0, 24)}`,
        ownerId: owner.uid,
        channelId,
        storyId,
        exportId: exportLock.exportKey,
        storyTitle,
        platform: guardLock.platformLabel,
        postDate,
        status: 'skipped_duplicate',
        runId,
        attempts: 1,
        errorMessage: notice,
        updatedAtIso: new Date().toISOString(),
      });
      platformResults.push({
        platform: guardLock.platformLabel,
        status: 'skipped_duplicate',
        duplicateBlocked: true,
        uploadGuardHash: guardLock.primaryHash,
        reason: notice,
      });
      continue;
    }
    uploadGuardHashesByPlatform.set(platform, guardLock.hashes);

    const lock = acquirePlatformPostLock({
      ownerId: owner.uid,
      channelId,
      storyId,
      storyTitle,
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
      const dupNotice = `Already posted to ${guardLock.platformLabel} — duplicate blocked by Upload Guard`;
      uploadGuardNotices.push(dupNotice);
      blockedByUploadGuardPlatforms.push(guardLock.platformLabel);
      skippedDuplicates.push(platform);
      postingLogs.push({ ...lock.entry, status: 'skipped_duplicate', errorMessage: dupNotice });
      platformResults.push({
        platform,
        status: 'skipped_duplicate',
        duplicateBlocked: true,
        idempotencyKey: lock.idempotencyKey,
        postId: lock.entry.postId,
        reason: dupNotice,
      });
      continue;
    }

    if (lock.action === 'skip_locked') {
      markUploadGuardDuplicateOutcome({
        hashes: guardLock.hashes,
        status: 'failed',
        errorMessage: 'Locked while another post is in progress.',
      });
      skippedLocked.push(platform);
      postingLogs.push(lock.entry);
      platformResults.push({
        platform,
        status: 'posting',
        idempotencyKey: lock.idempotencyKey,
        reason: 'Locked while another post is in progress.',
      });
      continue;
    }

    if (isYouTube) {
      const guard = checkYouTubeUploadGuard({
        minSpacingHours: payload.youtubeMinSpacingHours,
        maxPerDay: payload.youtubeMaxPerDay,
        scheduledTimeIso: payload.scheduled_time,
      });
      if (!guard.allowed) {
        const reason = guard.reason || 'YouTube upload spacing guard active.';
        markUploadGuardDuplicateOutcome({
          hashes: guardLock.hashes,
          status: 'failed',
          errorMessage: reason,
        });
        const failedEntry = markPlatformPostOutcome({
          ownerId: owner.uid,
          channelId,
          storyId,
          storyTitle,
          platform,
          runId,
          dateKey: postDate,
          status: 'failed',
          errorMessage: reason,
        });
        postingLogs.push(failedEntry);
        failedPlatforms.push({ platform, error: reason });
        platformResults.push({
          platform,
          status: 'failed',
          idempotencyKey: lock.idempotencyKey,
          error: reason,
        });
        continue;
      }
    }

    eligiblePlatforms.push(platform);
  }

  if (eligiblePlatforms.length === 0) {
    const duplicateSummary =
      uploadGuardNotices.length > 0
        ? uploadGuardNotices.join(' · ')
        : `Already posted to ${skippedDuplicates.join(', ')} — duplicate blocked by Upload Guard`;

    markExportWebhookOutcome({
      exportId,
      ownerId: owner.uid,
      channelId,
      storyId,
      storyTitle,
      platforms: targetPlatforms,
      dateKey: postDate,
      status: failedPlatforms.length > 0 ? 'failed' : 'skipped',
      videoUrl: publicVideoUrl,
      errorMessage:
        uploadGuardNotices.length > 0
          ? duplicateSummary
          : failedPlatforms.map((f) => `${f.platform}: ${f.error}`).join(' | ') || undefined,
    });
    const allFailed = skippedDuplicates.length === 0 && failedPlatforms.length > 0;
    if (allFailed) {
      return res.status(502).json({
        success: false,
        webhookSent: false,
        error: failedPlatforms.map((f) => `${f.platform}: ${f.error}`).join(' | '),
        exportId: exportLock.exportKey,
        postDate,
        storyId,
        failedPlatforms,
        skippedDuplicates,
        skippedLocked,
        postingLogs,
        platforms: platformResults,
      });
    }
    return res.status(409).json({
      success: false,
      webhookSent: false,
      duplicateBlocked: true,
      partialFailure: failedPlatforms.length > 0,
      skippedAllDuplicates: failedPlatforms.length === 0 && skippedDuplicates.length > 0,
      exportId: exportLock.exportKey,
      postDate,
      storyId,
      blockedPlatforms: blockedByUploadGuardPlatforms,
      duplicateNotices: uploadGuardNotices,
      error: duplicateSummary,
      message: duplicateSummary,
      timestamp: postTimestamp,
      failedPlatforms,
      skippedDuplicates,
      skippedLocked,
      postingLogs,
      platforms: platformResults,
    });
  }

  // Send ONE Make webhook POST for this export ID containing videoUrl, title, caption, hashtags & Made with AI disclosure
  const { webhookUrl: _omitAutoPostWebhookUrl, ...safeAutoPostPayload } = payload as AutoPostPayload & { webhookUrl?: string };
  const aiDisclosureLabel = String(payload.aiDisclosureLabel || 'Made with AI').trim() || 'Made with AI';
  const outgoingPayload: Record<string, unknown> = {
    ...safeAutoPostPayload,
    exportId: exportLock.exportKey,
    idempotency_key: exportLock.exportKey,
    story_id: storyId,
    post_date: postDate,
    channel_id: channelId,
    platform: eligiblePlatforms[0],
    platforms: eligiblePlatforms,
    videoUrl: publicVideoUrl,
    video_url: publicVideoUrl,
    title: ytMeta.title,
    caption: ytMeta.description,
    description: ytMeta.description,
    hashtags: Array.from(new Set([...(ytMeta.hashtags || []), '#AIgenerated'])),
    tags: Array.from(new Set([...(ytMeta.tags || []), 'AIgenerated', 'MadeWithAI'])),
    madeForKids: false,
    selfDeclaredMadeForKids: false,
    aiGenerated: true,
    madeWithAi: true,
    containsSyntheticMedia: true,
    aiDisclosureConfirmed: true,
    aiDisclosureLabel,
    platformAiDisclosure: {
      instagram: 'Add AI label enabled',
      facebook: 'AI info disclosure enabled',
      tiktok: 'AI-generated content toggle enabled',
      youtube: 'Altered or synthetic content disclosed',
    },
    youtube: {
      title: ytMeta.title,
      description: ytMeta.description,
      tags: Array.from(new Set([...(ytMeta.tags || []), 'AIgenerated', 'MadeWithAI'])),
      madeForKids: false,
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
      privacyStatus: 'public',
    },
  };
  if (publicCoverUrl) {
    outgoingPayload.coverUrl = publicCoverUrl;
    outgoingPayload.cover_url = publicCoverUrl;
  } else {
    delete outgoingPayload.coverUrl;
    delete outgoingPayload.cover_url;
  }

  let postedCount = 0;
  let webhookHttpStatus = 200;
  let webhookStatusText = 'OK';
  let publishedPostUrl: string | undefined;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    const response = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Idempotency-Key': exportLock.exportKey,
      },
      body: JSON.stringify(outgoingPayload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!response.ok) {
      const errText = `External webhook returned HTTP ${response.status} (${response.statusText})`;
      markExportWebhookOutcome({
        exportId,
        ownerId: owner.uid,
        channelId,
        storyId,
        storyTitle,
        platforms: eligiblePlatforms,
        dateKey: postDate,
        status: 'failed',
        videoUrl: publicVideoUrl,
        errorMessage: errText,
      });
      for (const platform of eligiblePlatforms) {
        markUploadGuardDuplicateOutcome({
          hashes: uploadGuardHashesByPlatform.get(platform) || [],
          status: 'failed',
          errorMessage: errText,
        });
        const failedEntry = markPlatformPostOutcome({
          ownerId: owner.uid,
          channelId,
          storyId,
          storyTitle,
          platform,
          runId,
          dateKey: postDate,
          status: 'failed',
          errorMessage: errText,
        });
        postingLogs.push(failedEntry);
        failedPlatforms.push({ platform, error: errText });
        platformResults.push({
          platform,
          status: 'failed',
          idempotencyKey: failedEntry.idempotencyKey,
          error: errText,
        });
      }
      return res.status(502).json({
        success: false,
        webhookSent: true,
        error: errText,
        exportId: exportLock.exportKey,
        postDate,
        storyId,
        failedPlatforms,
        skippedDuplicates,
        skippedLocked,
        postingLogs,
        platforms: platformResults,
      });
    }

    webhookHttpStatus = response.status;
    webhookStatusText = response.statusText || 'OK';
    const rawWebhookBody = await response.text().catch(() => '');
    publishedPostUrl = extractPublishedPostUrlFromWebhookBody(rawWebhookBody);

    markExportWebhookOutcome({
      exportId,
      ownerId: owner.uid,
      channelId,
      storyId,
      storyTitle,
      platforms: eligiblePlatforms,
      dateKey: postDate,
      status: 'posted',
      videoUrl: publicVideoUrl,
    });

    for (const platform of eligiblePlatforms) {
      const isYouTube = platform.toLowerCase().includes('youtube');
      const prefix = isYouTube
        ? 'yt'
        : platform.toLowerCase().includes('instagram')
        ? 'ig_reel'
        : platform.toLowerCase().includes('facebook')
        ? 'fb_reel'
        : 'tt';
      const postId = `${prefix}_${Date.now()}`;
      if (isYouTube) {
        recordYouTubeUploadTimestamp(payload.scheduled_time);
      }

      const postedEntry = markPlatformPostOutcome({
        ownerId: owner.uid,
        channelId,
        storyId,
        storyTitle,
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
      postingLogs.push(postedEntry);
      postedCount++;
      platformResults.push({
        platform,
        status: 'posted',
        scheduledTime,
        postId,
        idempotencyKey: postedEntry.idempotencyKey,
        exportId: exportLock.exportKey,
        aspectRatio: '9:16 (1080x1920)',
      });
    }
  } catch (e: any) {
    const errText = `Webhook delivery failed: ${e.message}`;
    markExportWebhookOutcome({
      exportId,
      ownerId: owner.uid,
      channelId,
      storyId,
      storyTitle,
      platforms: eligiblePlatforms,
      dateKey: postDate,
      status: 'failed',
      videoUrl: publicVideoUrl,
      errorMessage: errText,
    });
    for (const platform of eligiblePlatforms) {
      markUploadGuardDuplicateOutcome({
        hashes: uploadGuardHashesByPlatform.get(platform) || [],
        status: 'failed',
        errorMessage: errText,
      });
      const failedEntry = markPlatformPostOutcome({
        ownerId: owner.uid,
        channelId,
        storyId,
        storyTitle,
        platform,
        runId,
        dateKey: postDate,
        status: 'failed',
        errorMessage: errText,
      });
      postingLogs.push(failedEntry);
      failedPlatforms.push({ platform, error: errText });
      platformResults.push({
        platform,
        status: 'failed',
        idempotencyKey: failedEntry.idempotencyKey,
        error: errText,
      });
    }
    return res.status(502).json({
      success: false,
      webhookSent: false,
      error: errText,
      exportId: exportLock.exportKey,
      postDate,
      storyId,
      failedPlatforms,
      skippedDuplicates,
      skippedLocked,
      postingLogs,
      platforms: platformResults,
    });
  }

  const partialFailure = failedPlatforms.length > 0;
  const successUrl = publishedPostUrl || publicVideoUrl;
  return res.json({
    success: true,
    webhookSent: true,
    partialFailure,
    skippedAllDuplicates: false,
    exportId: exportLock.exportKey,
    postDate,
    storyId,
    videoUrl: publicVideoUrl,
    publishedPostUrl,
    successUrl,
    aiDisclosure: {
      confirmed: true,
      label: aiDisclosureLabel,
      platforms: eligiblePlatforms,
    },
    externalWebhook: {
      status: webhookHttpStatus,
      statusText: webhookStatusText,
    },
    blockedPlatforms: blockedByUploadGuardPlatforms,
    duplicateNotices: uploadGuardNotices,
    message: `Dispatched once (exportId=${exportLock.exportKey}) for ${eligiblePlatforms.join(', ')} with "${aiDisclosureLabel}" disclosure${
      uploadGuardNotices.length > 0 ? ` · ${uploadGuardNotices.join(' · ')}` : ''
    }.`,
    timestamp: postTimestamp,
    failedPlatforms,
    skippedDuplicates,
    skippedLocked,
    postingLogs,
    payloadEcho: {
      exportId: exportLock.exportKey,
      jobId: runId,
      storyId,
      postDate,
      title: ytMeta.title,
      caption: ytMeta.description,
      description: ytMeta.description,
      videoUrl: publicVideoUrl,
      video_url: publicVideoUrl,
      ...(publicCoverUrl ? { coverUrl: publicCoverUrl, cover_url: publicCoverUrl } : {}),
      duration_sec: payload.duration_sec,
      hashtags: Array.from(new Set([...(ytMeta.hashtags || []), '#AIgenerated'])),
      madeForKids: false,
      selfDeclaredMadeForKids: false,
      aiGenerated: true,
      madeWithAi: true,
      aiDisclosureLabel,
    },
    platforms: platformResults,
  });
});

// -----------------------------------------------------------------------------
// POST /api/webhook/test - Test Webhook Connection (Strict SSRF & Status Check)
// -----------------------------------------------------------------------------
app.post('/api/webhook/test', async (req: Request, res: Response) => {
  const owner = await requireVerifiedOwner(req, res);
  if (!owner) return;
  const { webhookUrl, samplePayload } = req.body || {};

  let safeUrl: URL;
  try {
    safeUrl = validateExternalUrl(webhookUrl);
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      error: err.message,
      message: `Invalid webhook URL: ${err.message}`,
    });
  }

  if (samplePayload && samplePayload.video_url) {
    if (isDisallowedPlaceholderVideoUrl(samplePayload.video_url)) {
      return res.status(400).json({
        success: false,
        error:
          'Invalid video_url: sample or placeholder URLs (such as gtv-videos-bucket/ForBiggerEscapes) are forbidden.',
      });
    }
  }

  let realTestVideoUrl = '';
  try {
    realTestVideoUrl = await ensurePublicDirectMediaUrl('/assets/promo/loopreel_promo_final.mp4');
  } catch {
    realTestVideoUrl = 'https://tryloopreel.com/assets/promo/loopreel_promo_final.mp4';
  }

  const testPayload = samplePayload || {
    event: 'loopreel.webhook.test',
    message: 'Test ping from LoopReel Studio with real verified 9:16 MP4 video',
    title: 'LoopReel Studio Test Short',
    caption: 'Verified 9:16 vertical video test dispatch from LoopReel Studio #shorts #loopreel',
    video_url: realTestVideoUrl,
    cover_url: 'https://tryloopreel.com/favicon.png',
    duration_sec: 24,
    timestamp: new Date().toISOString(),
    sample_platforms: ['TikTok', 'Instagram Reels', 'YouTube Shorts', 'Facebook Reels'],
  };

  const startTime = Date.now();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);

    const externalRes = await fetch(safeUrl.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'LoopReel-Studio-Webhook/1.0',
      },
      body: JSON.stringify(testPayload),
      signal: controller.signal,
    });
    clearTimeout(timeout);

    const latencyMs = Date.now() - startTime;
    const responseText = await externalRes.text().catch(() => '');

    return res.json({
      success: externalRes.ok,
      statusCode: externalRes.status,
      statusText: externalRes.statusText,
      latencyMs,
      responseExcerpt: responseText.slice(0, 300) || (externalRes.ok ? 'OK' : ''),
      message: externalRes.ok
        ? `Webhook reached successfully (HTTP ${externalRes.status} in ${latencyMs}ms)`
        : `Webhook returned HTTP ${externalRes.status} (${externalRes.statusText})`,
      timestamp: new Date().toISOString(),
    });
  } catch (err: any) {
    const latencyMs = Date.now() - startTime;
    const isAbort = err.name === 'AbortError';
    return res.json({
      success: false,
      latencyMs,
      error: isAbort
        ? 'Webhook request timed out after 6000ms.'
        : err.message || 'Network error connecting to webhook URL.',
      message: `Failed to reach webhook: ${isAbort ? 'Timeout' : err.message}`,
      timestamp: new Date().toISOString(),
    });
  }
});

// -----------------------------------------------------------------------------
// POST /api/webhook/publish-draft - Send Full Structured JSON Payload
// -----------------------------------------------------------------------------
app.post('/api/webhook/publish-draft', async (req: Request, res: Response) => {
  const owner = await requireVerifiedOwner(req, res);
  if (!owner) return;
  const { payload } = req.body || {};

  if (!payload || !payload.job_id) {
    return res.status(400).json({ success: false, error: 'Full structured payload with job_id required.' });
  }

  const timestamp = new Date().toISOString();
  let externalResult: any = null;

  if (payload.webhook_url && typeof payload.webhook_url === 'string' && payload.webhook_url.trim()) {
    let safeUrl: URL;
    try {
      safeUrl = validateExternalUrl(payload.webhook_url);
    } catch (err: any) {
      return res.status(400).json({
        success: false,
        error: `Invalid webhook URL: ${err.message}`,
      });
    }

    try {
      const rawDraftVideo =
        typeof payload.videoUrl === 'string' && payload.videoUrl.trim()
          ? payload.videoUrl.trim()
          : typeof payload.video_url === 'string'
          ? payload.video_url.trim()
          : '';
      const rawDraftLower = rawDraftVideo.toLowerCase();
      if (
        !rawDraftVideo ||
        isDisallowedPlaceholderVideoUrl(rawDraftVideo) ||
        rawDraftLower.startsWith('blob:') ||
        rawDraftLower.startsWith('data:') ||
        rawDraftLower.startsWith('file:') ||
        rawDraftLower.startsWith('javascript:') ||
        rawDraftLower.startsWith('http://')
      ) {
        console.warn(
          `[PublishDraftWebhook] Blocked: ${AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (job_id=${String(payload.job_id)}). Webhook NOT sent.`
        );
        recordSkippedInvalidVideoUrl({
          ownerId: owner.uid,
          channelId: 'publish-draft',
          storyId: String(payload.job_id),
          exportId: String(payload.exportId || payload.job_id),
          storyTitle: String(payload.title || 'LoopReel Video'),
          platforms: ['Webhook'],
          runId: String(payload.job_id),
        });
        return res.status(400).json({
          success: false,
          skipped: true,
          webhookSent: false,
          warning: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
          error: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
        });
      }

      const resolvedDraftVideo = await ensurePublicDirectMediaUrl(rawDraftVideo, undefined, {
        mediaKind: 'video',
      });
      const validCheck = validatePublicHttpsVideoUrl(resolvedDraftVideo);
      if (!validCheck.valid) {
        console.warn(
          `[PublishDraftWebhook] Blocked: ${validCheck.reason || AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (job_id=${String(payload.job_id)}). Webhook NOT sent.`
        );
        return res.status(400).json({
          success: false,
          skipped: true,
          webhookSent: false,
          warning: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
          error: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
          reason: validCheck.reason,
        });
      }

      // Once per export/queue item: a posted job_id can never re-send.
      const draftExportId = String(payload.exportId || payload.job_id);
      const draftLock = acquireExportWebhookLock({
        exportId: draftExportId,
        ownerId: 'owner',
        channelId: 'publish-draft',
        storyId: String(payload.job_id),
        storyTitle: String(payload.title || 'LoopReel Video'),
        platforms: ['Webhook'],
      });
      if (draftLock.action !== 'acquired') {
        console.warn(
          `[PublishDraftWebhook] Blocked duplicate send for exportId=${draftLock.exportKey} (${draftLock.action}). Webhook NOT sent.`
        );
        return res.status(409).json({
          success: false,
          skipped: true,
          webhookSent: false,
          duplicateBlocked: true,
          error: 'Already sent for this export — duplicate blocked by Upload Guard.',
        });
      }

      let publicCoverUrl: string | undefined;
      if (payload.cover_url || payload.coverUrl) {
        try {
          const resolvedCover = await ensurePublicDirectMediaUrl(
            payload.coverUrl || payload.cover_url,
            undefined,
            { mediaKind: 'image' }
          );
          publicCoverUrl = validatePublicHttpsCoverUrl(resolvedCover);
        } catch {
          publicCoverUrl = undefined;
        }
      }
      const { webhook_url: _omitWebhookUrl, ...safeDraftPayload } = payload;
      const outgoingPayload: Record<string, unknown> = {
        ...safeDraftPayload,
        exportId: String(payload.exportId || payload.job_id),
        videoUrl: validCheck.url,
        video_url: validCheck.url,
        title: payload.title || 'LoopReel Video',
        caption: payload.caption || payload.description || payload.title || '',
        hashtags: Array.isArray(payload.hashtags) ? payload.hashtags : [],
      };
      if (publicCoverUrl) {
        outgoingPayload.coverUrl = publicCoverUrl;
        outgoingPayload.cover_url = publicCoverUrl;
      } else {
        delete outgoingPayload.coverUrl;
        delete outgoingPayload.cover_url;
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      const extRes = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'LoopReel-Studio-Webhook/1.0',
        },
        body: JSON.stringify(outgoingPayload),
        signal: controller.signal,
      });
      clearTimeout(timeout);
      const text = await extRes.text().catch(() => '');
      externalResult = {
        success: extRes.ok,
        status: extRes.status,
        statusText: extRes.statusText,
        bodyExcerpt: text.slice(0, 200),
      };
      if (!extRes.ok) {
        markExportWebhookOutcome({
          exportId: draftExportId,
          ownerId: 'owner',
          channelId: 'publish-draft',
          storyId: String(payload.job_id),
          storyTitle: String(payload.title || 'LoopReel Video'),
          platforms: ['Webhook'],
          status: 'failed',
          videoUrl: validCheck.url,
          errorMessage: `Webhook returned HTTP ${extRes.status}`,
        });
        return res.status(502).json({
          success: false,
          webhookSent: true,
          error: `Webhook returned HTTP ${extRes.status} (${extRes.statusText})`,
          timestamp,
          externalResult,
        });
      }
      markExportWebhookOutcome({
        exportId: draftExportId,
        ownerId: 'owner',
        channelId: 'publish-draft',
        storyId: String(payload.job_id),
        storyTitle: String(payload.title || 'LoopReel Video'),
        platforms: ['Webhook'],
        status: 'posted',
        videoUrl: validCheck.url,
      });
    } catch (e: any) {
      return res.status(502).json({
        success: false,
        error: `Webhook delivery failed: ${e.message}`,
        timestamp,
      });
    }
  }

  return res.json({
    success: true,
    message: 'Structured JSON payload dispatched to webhook pipeline.',
    timestamp,
    job_id: payload.job_id,
    webhookConfigured: Boolean(payload.webhook_url),
    externalResult,
  });
});

// -----------------------------------------------------------------------------
// Autopilot Pipeline Store & Routes (/api/autopilot/*)
// -----------------------------------------------------------------------------
const activeAutopilotRuns = new Map<string, AutopilotRunProgress>();
const autopilotSseClients = new Map<string, Response[]>();

function setAutopilotRunState(runId: string, progress: AutopilotRunProgress): void {
  activeAutopilotRuns.set(runId, progress);
  savePersistedJobState('autopilot', runId, progress);
}

function getAutopilotRunState(runId: string): AutopilotRunProgress | undefined {
  const mem = activeAutopilotRuns.get(runId);
  if (mem) return mem;
  const persisted = loadPersistedJobState<AutopilotRunProgress>('autopilot', runId);
  if (persisted) {
    activeAutopilotRuns.set(runId, persisted);
    return persisted;
  }
  return undefined;
}

function notifyAutopilotSse(runId: string, progress: AutopilotRunProgress) {
  const clients = autopilotSseClients.get(runId);
  if (clients && clients.length > 0) {
    const payload = `data: ${JSON.stringify(progress)}\n\n`;
    const isTerminal = progress.stage === 'Completed' || progress.stage === 'Failed';
    clients.forEach((client) => {
      try {
        client.write(payload);
        if (isTerminal) {
          setTimeout(() => {
            try {
              client.end();
            } catch {
              // ignore
            }
          }, 250);
        }
      } catch {
        // client disconnected
      }
    });
  }
}

app.post('/api/autopilot/run', async (req: Request, res: Response) => {
  const owner = await requireVerifiedOwner(req, res);
  if (!owner) return;
  await refreshStripePassStore();
  const body = req.body || {};
  const actor = await resolveUsageActor(req);
  const customTopic =
    typeof body.customTopic === 'string' && body.customTopic.trim()
      ? body.customTopic.trim().slice(0, 500)
      : undefined;
  const rawNiche = typeof body.niche === 'string' ? body.niche.trim().slice(0, 400) : '';
  const niche = rawNiche || (customTopic ? customTopic.slice(0, 300) : '');
  const channelId =
    typeof body.channelId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.channelId)
      ? body.channelId
      : 'channel';
  const channelName =
    typeof body.channelName === 'string' ? body.channelName.trim().slice(0, 100) : 'Autopilot';
  const visualStyle =
    typeof body.visualStyle === 'string' && body.visualStyle.trim()
      ? body.visualStyle.trim().slice(0, 200)
      : DEFAULT_VISUAL_STYLE_PRESET;
  const videoLength: '15s' | '30s' | '60s' =
    body.videoLength === '15s' || body.videoLength === '30s' || body.videoLength === '60s'
      ? body.videoLength
      : '30s';
  const voice =
    typeof body.voice === 'string' &&
    ['Kore', 'Charon', 'Puck', 'Fenrir', 'Zephyr'].includes(body.voice)
      ? body.voice
      : 'Kore';
  const recentTopics = Array.isArray(body.recentTopics)
    ? body.recentTopics
        .filter((t: unknown) => typeof t === 'string')
        .map((t: string) => t.trim().slice(0, 240))
        .slice(0, 25)
    : [];
  const allowedPlatforms = new Set([
    'TikTok',
    'YouTube Shorts',
    'Instagram Reels',
    'Facebook Reels',
  ]);
  const platforms = Array.isArray(body.platforms)
    ? body.platforms.filter((p: unknown) => typeof p === 'string' && allowedPlatforms.has(p)).slice(0, 4)
    : ['TikTok', 'YouTube Shorts'];
  const webhookUrl =
    typeof body.webhookUrl === 'string' ? body.webhookUrl.trim().slice(0, 500) : '';
  const isRerender = Boolean(body.isRerender && customTopic);
  // Never auto-post to social media during a missing-media re-render
  const autoPublish = isRerender ? false : Boolean(body.autoPublish);

  if (!niche || niche.length < 4) {
    return res
      .status(400)
      .json({ success: false, error: 'Channel niche or custom topic (at least 4 characters) is required.' });
  }

  if (isRerender) {
    const verifiedRerender = await verifyFirebaseRequest(req);
    if (!verifiedRerender) {
      return res.status(401).json({
        success: false,
        error: 'Sign in with Google to re-render missing episode videos.',
      });
    }
  }

  if (autoPublish && webhookUrl) {
    try {
      validateExternalUrl(webhookUrl);
    } catch (err: any) {
      return res
        .status(400)
        .json({ success: false, error: `Invalid webhook URL: ${err.message}` });
    }
  }

  const useVideoPass = Boolean(body.useVideoPass);
  const runId = `run_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const todayKey = getUtcDateKey();

  // Enforce max 1 Autopilot video per day per channel BEFORE generating anything
  // (Bypassed only when explicitly re-rendering a missing/expired episode file)
  if (!isRerender) {
    const dailyLock = reserveDailyChannelGeneration({
      ownerId: actor.userId,
      channelId,
      runId,
      dateKey: todayKey,
    });
    if (!dailyLock.ok) {
      return res.status(429).json({
        success: false,
        error: dailyLock.reason,
        dailyLimitReached: true,
        postDate: dailyLock.postDate,
      });
    }
  }

  let reservedPassId: string | undefined;
  let passOwnerUid: string | undefined;

  if (useVideoPass) {
    const verified = await verifyFirebaseRequest(req);
    if (!verified) {
      releaseDailyChannelGenerationIfFailed({ ownerId: actor.userId, channelId, runId, dateKey: todayKey });
      return res.status(401).json({
        success: false,
        error: 'Sign in required to use a Single True AI Video Pass.',
      });
    }
    const maxLenSec = videoLength === '60s' ? 60 : videoLength === '30s' ? 30 : 15;
    const reserve = reservePassForVideo({
      userId: verified.uid,
      projectId: runId,
      durationSec: maxLenSec,
      passId: typeof body.passId === 'string' && body.passId.trim() ? body.passId.trim() : undefined,
    });
    if (!reserve.ok || !reserve.pass) {
      releaseDailyChannelGenerationIfFailed({ ownerId: actor.userId, channelId, runId, dateKey: todayKey });
      return res.status(402).json({
        success: false,
        error: reserve.error || 'No available 40s True AI Video Pass.',
      });
    }
    reservedPassId = reserve.pass.passId;
    passOwnerUid = verified.uid;
  }

  const originHeader = `${req.protocol}://${req.get('host') || 'localhost:3000'}`;

  const initial: AutopilotRunProgress = {
    runId,
    channelId,
    stage: 'Queued',
    detail: 'Starting automated episode pipeline (image scenes default, duplicate-safe)...',
    progress: 2,
    passId: reservedPassId,
  };
  setAutopilotRunState(runId, initial);

  res.status(202).json({
    success: true,
    runId,
    streamUrl: `/api/autopilot/stream/${encodeURIComponent(runId)}`,
    statusUrl: `/api/autopilot/status/${encodeURIComponent(runId)}`,
    passId: reservedPassId,
    freeRerender: isRerender,
  });

  const runReq: AutopilotRunRequest = {
    channelId,
    channelName,
    niche,
    visualStyle,
    videoLength,
    voice,
    recentTopics,
    platforms: platforms.length > 0 ? platforms : ['TikTok'],
    webhookUrl,
    autoPublish,
    originUrl: originHeader,
    youtubeMinSpacingHours:
      typeof body.youtubeMinSpacingHours === 'number' ? body.youtubeMinSpacingHours : undefined,
    youtubeMaxPerDay:
      typeof body.youtubeMaxPerDay === 'number' ? body.youtubeMaxPerDay : undefined,
    // Default strictly to image scenes unless user explicitly enables true animation (or uses a $9.99 pass)
    fullAnimatedVideo: useVideoPass ? true : body.fullAnimatedVideo === true,
    laneId: typeof body.lane === 'string' ? body.lane : typeof body.laneId === 'string' ? body.laneId : undefined,
    // Server-derived only: generic/paid Autopilot exports stay clean unless
    // this is the verified owner's @the1storyteller4you promo channel.
    autopilotPromoEndCard:
      actor.userId === 'owner' &&
      (isAutopilotPromoHandle(channelName) || channelId === DEFAULT_OWNER_CHANNEL_ID),
    triggerSource: 'manual',
    customTopic,
    userId: actor.userId,
    userLabel: actor.userLabel,
    reservedPassId,
    onTrueVideoClipSucceeded:
      reservedPassId && passOwnerUid
        ? () => {
            markPassSceneSucceeded({
              userId: passOwnerUid!,
              passId: reservedPassId!,
              projectId: runId,
            });
          }
        : undefined,
  };

  executeAutopilotRun(runId, runReq, (update) => {
    setAutopilotRunState(runId, update);
    notifyAutopilotSse(runId, update);
  })
    .then((completed) => {
      if (!isRerender && completed.mediaStatus === 'ready') {
        markDailyChannelGenerated({
          ownerId: actor.userId,
          channelId,
          runId,
          storyId: completed.job?.jobId || runId,
          dateKey: todayKey,
        });
      }

      if (reservedPassId && passOwnerUid) {
        const finalized = finalizePassOutcome({
          userId: passOwnerUid,
          passId: reservedPassId,
          projectId: runId,
        });
        const finalUpdate: AutopilotRunProgress = {
          ...completed,
          passUsed: finalized.action === 'consumed' || finalized.action === 'already_consumed',
          passRestored: finalized.action === 'restored',
          passId: reservedPassId,
        };
        setAutopilotRunState(runId, finalUpdate);
        notifyAutopilotSse(runId, finalUpdate);
      } else {
        setAutopilotRunState(runId, completed);
        notifyAutopilotSse(runId, completed);
      }
    })
    .catch((err: any) => {
      if (!isRerender) {
        releaseDailyChannelGenerationIfFailed({
          ownerId: actor.userId,
          channelId,
          runId,
          dateKey: todayKey,
        });
      }
      let passRestored = false;
      if (reservedPassId && passOwnerUid) {
        const finalized = finalizePassOutcome({
          userId: passOwnerUid,
          passId: reservedPassId,
          projectId: runId,
        });
        passRestored = finalized.action === 'restored';
      }
      const { message } = formatApiError(err);
      const failed: AutopilotRunProgress = {
        runId,
        channelId,
        stage: 'Failed',
        detail: message,
        progress: 0,
        error: message,
        passId: reservedPassId,
        passRestored,
      };
      setAutopilotRunState(runId, failed);
      notifyAutopilotSse(runId, failed);
    });
});

app.get('/api/autopilot/stream/:runId', (req: Request, res: Response) => {
  const runId = String(req.params.runId || '');
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  res.write('retry: 3000\n\n');

  if (!autopilotSseClients.has(runId)) {
    autopilotSseClients.set(runId, []);
  }
  autopilotSseClients.get(runId)!.push(res);

  const current = getAutopilotRunState(runId);
  if (current) {
    res.write(`data: ${JSON.stringify(current)}\n\n`);
    if (current.stage === 'Completed' || current.stage === 'Failed') {
      setTimeout(() => {
        try {
          res.end();
        } catch {
          // ignore
        }
      }, 150);
    }
  }

  const heartbeat = setInterval(() => {
    try {
      res.write(`: keepalive ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, SSE_HEARTBEAT_INTERVAL_MS);

  req.on('close', () => {
    clearInterval(heartbeat);
    const list = autopilotSseClients.get(runId);
    if (list) {
      autopilotSseClients.set(
        runId,
        list.filter((c) => c !== res)
      );
    }
  });
});

app.get('/api/autopilot/status/:runId', (req: Request, res: Response) => {
  const runId = String(req.params.runId || '');
  res.setHeader('Cache-Control', 'no-store');
  const status = getAutopilotRunState(runId);
  if (!status) {
    return res.status(404).json({ error: 'Autopilot run not found.' });
  }
  return res.json(status);
});

function isShowcaseMp4Available(videoUrl?: string): boolean {
  if (!videoUrl || typeof videoUrl !== 'string') return false;
  if (videoUrl.startsWith('/assets/')) {
    const rel = videoUrl.replace(/^\/+/, '');
    const inPublic = path.resolve(process.cwd(), 'public', rel);
    const inDist = path.resolve(process.cwd(), 'dist', rel);
    return fs.existsSync(inPublic) || fs.existsSync(inDist);
  }
  const mp4Name = path.basename(videoUrl);
  return Boolean(mp4Name && resolveExistingRenderFile(mp4Name));
}

app.get('/api/showcase/list', (_req: Request, res: Response) => {
  try {
    const list: any[] = [];
    const files = [
      { id: 'ai-promo', file: 'ai-video-promo-showcase.json', label: 'True AI Promo' },
      { id: 'child-safety', file: 'child-safety-showcase.json', label: 'Child Safety Story' },
      { id: 'promo', file: 'promo-showcase.json', label: 'App Promo & Guide' },
      { id: 'latest', file: 'latest-showcase.json', label: 'Latest Render' },
    ];

    for (const item of files) {
      const p = path.resolve(process.cwd(), 'data', item.file);
      if (fs.existsSync(p)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(p, 'utf-8'));
          const data = parsed?.showcase || parsed;
          const mp4Available = isShowcaseMp4Available(data?.videoUrl);
          const dedupeKey = data.title || data.videoUrl || item.id;
          if (!list.some((existing) => (existing.title || existing.videoUrl) === dedupeKey)) {
            list.push({
              id: item.id,
              label: item.label,
              title: data.title,
              durationSec: data.durationSec,
              fileSizeMb: data.fileSizeMb,
              videoUrl: mp4Available ? data.videoUrl : '',
              mp4Available,
              coverUrl: data.coverUrl,
              voiceoverUrl: data.voiceoverUrl,
              job: data.job,
            });
          }
        } catch {
          // Ignore invalid individual showcase files
        }
      }
    }

    return res.json({ success: true, showcases: list });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/showcase/latest', (req: Request, res: Response) => {
  try {
    const requestedId = String(req.query.id || '').trim();
    let targetFileName = 'ai-video-promo-showcase.json';

    if (requestedId === 'ai-promo') {
      targetFileName = 'ai-video-promo-showcase.json';
    } else if (requestedId === 'promo') {
      targetFileName = 'promo-showcase.json';
    } else if (requestedId === 'child-safety') {
      targetFileName = 'child-safety-showcase.json';
    } else if (requestedId === 'latest') {
      targetFileName = 'latest-showcase.json';
    } else if (!fs.existsSync(path.resolve(process.cwd(), 'data', targetFileName))) {
      targetFileName = fs.existsSync(path.resolve(process.cwd(), 'data', 'promo-showcase.json'))
        ? 'promo-showcase.json'
        : 'latest-showcase.json';
    }

    const showcasePath = path.resolve(process.cwd(), 'data', targetFileName);
    if (!fs.existsSync(showcasePath)) {
      return res.status(404).json({ success: false, error: 'No showcase video available yet.' });
    }
    const raw = fs.readFileSync(showcasePath, 'utf-8');
    const parsed = JSON.parse(raw);
    const data = parsed?.showcase || parsed;
    if (!isShowcaseMp4Available(data?.videoUrl)) {
      return res.status(404).json({ success: false, error: 'Showcase MP4 file no longer present.' });
    }
    return res.json({
      success: true,
      showcase: {
        id:
          requestedId ||
          (targetFileName.includes('ai-video-promo')
            ? 'ai-promo'
            : targetFileName.includes('child')
            ? 'child-safety'
            : 'promo'),
        title: data.title,
        topic: data.topic,
        durationSec: data.durationSec,
        fileSizeMb: data.fileSizeMb,
        videoUrl: data.videoUrl,
        coverUrl: data.coverUrl,
        voiceoverUrl: data.voiceoverUrl,
        job: data.job,
      },
    });
  } catch {
    return res.status(500).json({ success: false, error: 'Failed to load showcase video.' });
  }
});

function sanitizeClientOwnerAnalytics(raw: unknown): Record<string, unknown> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  try {
    const serialized = JSON.stringify(raw);
    if (!serialized || serialized.length > 8000) {
      return undefined;
    }
    return JSON.parse(serialized) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

async function buildVerifiedOwnerLumiInsights(
  clientAnalyticsRaw: unknown
): Promise<Record<string, unknown>> {
  const insights: Record<string, unknown> = {};

  const clientTraffic = sanitizeClientOwnerAnalytics(clientAnalyticsRaw);
  if (clientTraffic) {
    insights.firestoreTrafficAndExitFeedback = clientTraffic;
  }

  try {
    await refreshPurchaseFunnelStore();
    const funnel = getPurchaseFunnelSummary();
    const revenue = getOwnerRevenueSummary();
    insights.serverRevenueAndPurchases = {
      paidPurchasesAllTime: funnel.purchases,
      paidAccounts: funnel.paidAccounts,
      revenueUsdAllTime: funnel.revenueUsd,
      periods: revenue.periods,
      byProduct: revenue.byProduct.filter((p) => p.paidPurchases > 0 || p.grossCents > 0),
    };
  } catch {
    // Non-fatal: continue with other live stores
  }

  try {
    await refreshAiUsageStores();
    const snapshot = readServerAiUsageSnapshot();
    const autoDaily = getAutomatedDailyGeminiSpendUsd({ timezone: 'America/New_York' });
    const nowMs = Date.now();
    const cutoff24h = nowMs - 24 * 60 * 60 * 1000;
    const cutoff7d = nowMs - 7 * 24 * 60 * 60 * 1000;
    let spend24hUsd = 0;
    let spend7dUsd = 0;
    let spendAllTimeUsd = 0;
    for (const ev of snapshot.usageEvents) {
      const c = Number(ev.estimatedCostUsd || 0);
      if (!Number.isFinite(c)) continue;
      spendAllTimeUsd += c;
      if (ev.timestampMs >= cutoff7d) spend7dUsd += c;
      if (ev.timestampMs >= cutoff24h) spend24hUsd += c;
    }
    insights.serverAiSpend = {
      automatedDailySpendTodayUsd: Number(autoDaily.spentTodayUsd.toFixed(4)),
      automatedDailyCapUsd: MAX_DAILY_CRON_GEMINI_USD,
      automatedDailyRemainingUsd: Number(
        Math.max(0, MAX_DAILY_CRON_GEMINI_USD - autoDaily.spentTodayUsd).toFixed(4)
      ),
      totalSpendLast24hUsd: Number(spend24hUsd.toFixed(4)),
      totalSpendLast7dUsd: Number(spend7dUsd.toFixed(4)),
      totalSpendAllTimeUsd: Number(spendAllTimeUsd.toFixed(4)),
      loggedAiCallsCount: snapshot.usageEvents.length,
      exportedVideosTrackedCount: snapshot.exportedVideos.length,
    };
  } catch {
    // Non-fatal
  }

  try {
    const growth = getGrowthMetrics();
    insights.serverGrowthAndReferrals = {
      registeredReferrers: growth.registeredReferrers,
      pendingReferrals: growth.pendingReferrals,
      rewardedReferrals: growth.rewardedReferrals,
      promoGrants: growth.promoGrants,
      totalBonusCreditsGranted: growth.totalBonusCreditsGranted,
    };
  } catch {
    // Non-fatal
  }

  try {
    const runs = listAutopilotRunLogs({ includeAllForOwner: true, limit: 50 });
    const statusCounts: Record<string, number> = {};
    for (const r of runs) {
      const st = String(r.status || 'unknown');
      statusCounts[st] = (statusCounts[st] || 0) + 1;
    }
    insights.serverAutopilotQueue = {
      recentRunsCount: runs.length,
      countsByStatus: statusCounts,
      latestRuns: runs.slice(0, 4).map((r) => ({
        title: String(r.title || '').slice(0, 90),
        status: r.status,
        createdAt: r.created_at,
        error: r.error ? String(r.error).slice(0, 120) : undefined,
      })),
    };
  } catch {
    // Non-fatal
  }

  return insights;
}

// -----------------------------------------------------------------------------
// POST /api/ai/guide & POST /api/ai-assistant - Real Gemini Lumi Story Co-Pilot
// -----------------------------------------------------------------------------
async function handleAiGuideRequest(req: Request, res: Response) {
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const rawPrompt =
    typeof body.prompt === 'string' && body.prompt.trim()
      ? body.prompt
      : typeof body.message === 'string'
      ? body.message
      : '';
  const language = typeof body.language === 'string' ? body.language.trim().slice(0, 12) : undefined;
  const rawHistory = Array.isArray(body.history) ? body.history : [];
  const normalizedHistory: Array<{ role: 'user' | 'assistant'; text: string }> = rawHistory
    .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant'))
    .map((m: any) => ({
      role: m.role as 'user' | 'assistant',
      text: String(m.text ?? m.content ?? '').trim().slice(0, 800),
    }))
    .filter((m) => m.text.length > 0)
    .slice(-10);
  const context = body.context && typeof body.context === 'object' ? body.context : {};

  if (!rawPrompt || !rawPrompt.trim()) {
    return res.status(400).json({ success: false, error: 'Please enter a question or request.' });
  }

  try {
    // Strictly verify Firebase ID token before enabling Owner Analytics Advisor mode
    const verifiedUser = await verifyFirebaseRequest(req);
    const isVerifiedOwner = Boolean(verifiedUser && isVerifiedOwnerUser(verifiedUser));
    const ownerInsights = isVerifiedOwner
      ? await buildVerifiedOwnerLumiInsights(body.ownerAnalytics)
      : undefined;

    const result = await generateAiGuideReply({
      prompt: rawPrompt.trim().slice(0, 1500),
      language,
      history: normalizedHistory,
      context,
      isVerifiedOwner,
      ownerInsights,
    });
    const actor = await resolveUsageActor(req);
    const logged = recordServerAiUsageEvent({
      featureType: result.usageInfo.featureType,
      model: result.usageInfo.model,
      usage: result.usageInfo.usage,
      estimated: result.usageInfo.estimated,
      userId: actor.userId,
      userLabel: actor.userLabel,
      projectId: typeof body.projectId === 'string' ? body.projectId : undefined,
      automationSource: 'manual',
    });

    const actions: Array<{ type: string; label: string }> = [];
    if (result.suggestedAction === 'fix_story') {
      actions.push({ type: 'fix_story_mode', label: 'Switch to Story Mode' });
    } else if (result.suggestedAction === 'retry_render') {
      actions.push({ type: 'reset_stuck_render', label: 'Reset Stuck Render' });
    } else if (result.suggestedAction === 'fix_skit') {
      actions.push({ type: 'open_tab', label: 'Switch to Silent Skit Mode' });
    }

    return res.json({
      success: true,
      reply: result.reply,
      suggestedTopic: result.suggestedTopic,
      suggestedTopics: result.suggestedTopics,
      suggestedAction: result.suggestedAction,
      actions: actions.length > 0 ? actions : undefined,
      quickReplies: result.quickReplies,
      ...(isVerifiedOwner ? { ownerMode: true } : {}),
      aiUsage: logged.clientUsage,
    });
  } catch (err: any) {
    const { status, message } = formatApiError(err);
    return res.status(status).json({ success: false, error: message });
  }
}

app.post('/api/ai/guide', handleAiGuideRequest);
app.post('/api/ai-assistant', handleAiGuideRequest);

// -----------------------------------------------------------------------------
// GET /api/owner/ai-usage - Strictly Owner-Only Server AI Usage & Export Costs
// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// Stripe Checkout & Single True AI Video Pass Routes (Server-Side Verified)
// -----------------------------------------------------------------------------
app.get('/api/passes/me', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  await refreshStripePassStore();
  const summary = getUserPassSummary(verified.uid);
  await flushStripePassStore();
  return res.json({
    success: true,
    checkoutConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
    ...summary,
  });
});

app.post('/api/stripe/create-checkout-session', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({
      success: false,
      error: 'Please sign in with Google before purchasing a Single True AI Video Pass.',
    });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!stripeSecretKey) {
    return res.status(503).json({
      success: false,
      error:
        'Stripe Checkout is not configured yet. Add STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET in Settings > Secrets.',
    });
  }

  const appOrigin = resolveSafeAppOrigin(req);
  const priceId = process.env.STRIPE_SINGLE_VIDEO_PRICE_ID?.trim() || '';
  const form = new URLSearchParams();
  form.set('mode', 'payment');
  form.set(
    'success_url',
    `${appOrigin}/?payment=success&plan=single_video&session_id={CHECKOUT_SESSION_ID}`
  );
  form.set('cancel_url', `${appOrigin}/?payment=cancelled&plan=single_video`);
  form.set('client_reference_id', verified.uid);
  form.set('metadata[firebase_uid]', verified.uid);
  form.set('metadata[product_type]', SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE);
  form.set('payment_intent_data[metadata][firebase_uid]', verified.uid);
  form.set('payment_intent_data[metadata][product_type]', SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE);
  form.set('line_items[0][quantity]', '1');

  if (verified.email) {
    form.set('customer_email', verified.email);
  }

  if (priceId) {
    form.set('line_items[0][price]', priceId);
  } else {
    form.set('line_items[0][price_data][currency]', SINGLE_AI_VIDEO_PASS_CURRENCY);
    form.set(
      'line_items[0][price_data][unit_amount]',
      String(SINGLE_AI_VIDEO_PASS_AMOUNT_CENTS)
    );
    form.set(
      'line_items[0][price_data][product_data][name]',
      'Build a 40s True AI Video — $9.99'
    );
    form.set(
      'line_items[0][price_data][product_data][description]',
      'One 40s True AI Video with moving AI animation across scenes (up to 40 seconds max, 0 credits charged).'
    );
  }

  try {
    const stripeRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    });
    const data = (await stripeRes.json().catch(() => ({}))) as {
      id?: string;
      url?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok || !data.url || !data.id) {
      return res.status(502).json({
        success: false,
        error: data?.error?.message || `Stripe Checkout error (HTTP ${stripeRes.status}).`,
      });
    }
    return res.json({
      success: true,
      sessionId: data.id,
      url: data.url,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `Unable to reach Stripe Checkout: ${err?.message || 'network error'}.`,
    });
  }
});

app.post('/api/stripe/verify-session', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }

  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (!/^cs_[a-zA-Z0-9_]{8,180}$/.test(sessionId)) {
    return res.status(400).json({ success: false, error: 'Invalid Stripe session id.' });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!stripeSecretKey) {
    return res.status(503).json({
      success: false,
      error: 'Stripe secret key is not configured on the server.',
    });
  }

  try {
    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
      }
    );
    const session = (await stripeRes.json().catch(() => ({}))) as StripeCheckoutSessionLike & {
      error?: { message?: string };
    };
    if (!stripeRes.ok) {
      return res.status(404).json({
        success: false,
        error: session?.error?.message || 'Checkout session not found.',
      });
    }

    const sessionUid =
      typeof session?.metadata?.firebase_uid === 'string' && session.metadata.firebase_uid.trim()
        ? session.metadata.firebase_uid.trim()
        : typeof session?.client_reference_id === 'string'
        ? session.client_reference_id.trim()
        : '';

    if (sessionUid !== verified.uid) {
      return res.status(403).json({
        success: false,
        error: 'This checkout session belongs to a different account.',
      });
    }

    if (session.payment_status !== 'paid') {
      return res.json({
        success: true,
        status: 'pending',
        ...getUserPassSummary(verified.uid),
      });
    }

    await refreshPurchaseFunnelStore();
    const purchaseOutcome = recordPurchaseFromCheckoutSession(session, {
      ownerEmail: OWNER_ADMIN_EMAIL,
      sourceEventType: 'server_verified_checkout',
      verifiedUserId: verified.uid,
      verifiedUserEmail: verified.email,
    });
    await flushPurchaseFunnelStore();
    await refreshStripePassStore();
    const outcome = grantPassFromCheckoutSession(session);
    await flushStripePassStore();
    return res.json({
      success: true,
      status: outcome.granted || outcome.duplicate ? 'granted' : 'ignored',
      granted: outcome.granted,
      duplicate: outcome.duplicate,
      reason: outcome.reason,
      purchase: buildVerifiedPurchaseConfirmation(purchaseOutcome.record, {
        userId: verified.uid,
        isOwner: isVerifiedOwnerUser(verified),
      }),
      ...getUserPassSummary(verified.uid),
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `Could not verify Stripe session: ${err?.message || 'network error'}.`,
    });
  }
});

app.post('/api/passes/reserve', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : '';
  const durationSec = Number(req.body?.durationSec || 0);
  const passId = typeof req.body?.passId === 'string' ? req.body.passId.trim() : undefined;
  await refreshStripePassStore();
  const reserve = reservePassForVideo({
    userId: verified.uid,
    projectId: projectId || `proj_${Date.now().toString(36)}`,
    durationSec: durationSec > 0 ? durationSec : SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC,
    passId,
  });
  await flushStripePassStore();
  if (!reserve.ok || !reserve.pass) {
    return res.status(402).json({
      success: false,
      error: reserve.error || 'No available Single True AI Video Pass.',
    });
  }
  return res.json({
    success: true,
    pass: reserve.pass,
    alreadyReservedForProject: Boolean(reserve.alreadyReservedForProject),
    ...getUserPassSummary(verified.uid),
  });
});

app.post('/api/passes/finalize', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const passId = typeof req.body?.passId === 'string' ? req.body.passId.trim() : '';
  const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : undefined;
  if (!passId) {
    return res.status(400).json({ success: false, error: 'passId is required.' });
  }
  await refreshStripePassStore();
  const outcome = finalizePassOutcome({ userId: verified.uid, passId, projectId });
  await flushStripePassStore();
  return res.json({
    success: outcome.ok,
    action: outcome.action,
    pass: outcome.pass,
    ...getUserPassSummary(verified.uid),
  });
});

app.post('/api/passes/release', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const passId = typeof req.body?.passId === 'string' ? req.body.passId.trim() : '';
  const projectId = typeof req.body?.projectId === 'string' ? req.body.projectId.trim() : undefined;
  if (!passId) {
    return res.status(400).json({ success: false, error: 'passId is required.' });
  }
  await refreshStripePassStore();
  const outcome = finalizePassOutcome({ userId: verified.uid, passId, projectId });
  await flushStripePassStore();
  return res.json({
    success: outcome.ok,
    action: outcome.action,
    pass: outcome.pass,
    ...getUserPassSummary(verified.uid),
  });
});

// -----------------------------------------------------------------------------
// Founding Creator Offer ($14.49 first month, then $28.99/mo · First 100 only)
// -----------------------------------------------------------------------------
function sanitizeUtmValue(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_.\-]/g, '')
    .slice(0, maxLen);
}

async function ensureFoundingCreatorCoupon(stripeSecretKey: string): Promise<string> {
  const configuredCoupon = process.env.STRIPE_FOUNDING_COUPON_ID?.trim();
  if (configuredCoupon) return configuredCoupon;

  // Check if coupon already exists in this Stripe account/mode
  const getRes = await fetch(
    `https://api.stripe.com/v1/coupons/${encodeURIComponent(FOUNDING_CREATOR_COUPON_ID)}`,
    {
      headers: { Authorization: `Bearer ${stripeSecretKey}` },
    }
  );
  if (getRes.ok) {
    return FOUNDING_CREATOR_COUPON_ID;
  }

  // Create idempotently: 50% off ($14.50 off) first month only ($28.99 -> $14.49)
  const form = new URLSearchParams();
  form.set('id', FOUNDING_CREATOR_COUPON_ID);
  form.set('name', 'Founding Creator — 50% Off First Month ($14.49)');
  form.set('amount_off', String(FOUNDING_CREATOR_DISCOUNT_CENTS));
  form.set('currency', FOUNDING_CREATOR_CURRENCY);
  form.set('duration', 'once');

  const createRes = await fetch('https://api.stripe.com/v1/coupons', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${stripeSecretKey}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: form.toString(),
  });
  const data = (await createRes.json().catch(() => ({}))) as {
    id?: string;
    error?: { code?: string; message?: string };
  };
  if (createRes.ok && data.id) {
    return data.id;
  }
  if (data?.error?.code === 'resource_already_exists') {
    return FOUNDING_CREATOR_COUPON_ID;
  }
  throw new Error(
    data?.error?.message || `Unable to configure Founding Creator discount coupon (HTTP ${createRes.status}).`
  );
}

app.get('/api/founding-creator/status', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req).catch(() => null);
  await refreshFoundingCreatorStore();
  const status = getFoundingCreatorStatus(verified?.uid);
  return res.json({
    success: true,
    checkoutConfigured: true,
    ...status,
  });
});

app.post('/api/stripe/create-founding-checkout-session', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req).catch(() => null);

  await refreshFoundingCreatorStore();
  const currentStatus = getFoundingCreatorStatus(verified?.uid);
  if (currentStatus.userAlreadyClaimed) {
    return res.status(409).json({
      success: false,
      alreadyClaimed: true,
      error: 'Your account already has an active Founding Creator offer claimed.',
    });
  }
  if (currentStatus.soldOut) {
    return res.status(409).json({
      success: false,
      soldOut: true,
      error: 'All 100 Founding Creator spots have been claimed. Regular Creator Daily is $28.99/mo.',
    });
  }

  let checkoutUrl = FOUNDING_CREATOR_PAYMENT_LINK_URL;
  if (verified?.uid && /^[a-zA-Z0-9_-]{1,128}$/.test(verified.uid)) {
    try {
      const parsed = new URL(FOUNDING_CREATOR_PAYMENT_LINK_URL);
      parsed.searchParams.set('client_reference_id', verified.uid);
      checkoutUrl = parsed.toString();
    } catch {
      checkoutUrl = FOUNDING_CREATOR_PAYMENT_LINK_URL;
    }
  }

  return res.json({
    success: true,
    sessionId: 'founding_payment_link',
    url: checkoutUrl,
  });
});

app.post('/api/stripe/verify-founding-session', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }

  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (!/^cs_[a-zA-Z0-9_]{8,180}$/.test(sessionId)) {
    return res.status(400).json({ success: false, error: 'Invalid Stripe session id.' });
  }

  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!stripeSecretKey) {
    return res.status(503).json({
      success: false,
      error: 'Stripe secret key is not configured on the server.',
    });
  }

  try {
    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      {
        headers: {
          Authorization: `Bearer ${stripeSecretKey}`,
        },
      }
    );
    const session = (await stripeRes.json().catch(() => ({}))) as ExtendedStripeSubscriptionSessionLike & {
      error?: { message?: string };
    };
    if (!stripeRes.ok) {
      return res.status(404).json({
        success: false,
        error: session?.error?.message || 'Checkout session not found.',
      });
    }

    const sessionUid =
      typeof session?.metadata?.firebase_uid === 'string' && session.metadata.firebase_uid.trim()
        ? session.metadata.firebase_uid.trim()
        : typeof session?.client_reference_id === 'string'
        ? session.client_reference_id.trim()
        : '';

    if (sessionUid !== verified.uid) {
      return res.status(403).json({
        success: false,
        error: 'This checkout session belongs to a different account.',
      });
    }

    if (session.payment_status !== 'paid') {
      return res.json({
        success: true,
        status: 'pending',
        ...getFoundingCreatorStatus(verified.uid),
      });
    }

    await refreshPurchaseFunnelStore();
    const purchaseOutcome = recordPurchaseFromCheckoutSession(session, {
      ownerEmail: OWNER_ADMIN_EMAIL,
      sourceEventType: 'server_verified_checkout',
      verifiedUserId: verified.uid,
      verifiedUserEmail: verified.email,
    });
    await flushPurchaseFunnelStore();
    await refreshFoundingCreatorStore();
    const outcome = recordFoundingCreatorClaimFromSession(session);
    await flushFoundingCreatorStore();
    return res.json({
      success: true,
      status: outcome.claimed || outcome.duplicate ? 'claimed' : outcome.soldOut ? 'sold_out' : 'ignored',
      claimed: outcome.claimed,
      duplicate: outcome.duplicate,
      reason: outcome.reason,
      purchase: buildVerifiedPurchaseConfirmation(purchaseOutcome.record, {
        userId: verified.uid,
        isOwner: isVerifiedOwnerUser(verified),
      }),
      ...outcome.status,
      userAlreadyClaimed: getFoundingCreatorStatus(verified.uid).userAlreadyClaimed,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `Could not verify Founding Creator Stripe session: ${err?.message || 'network error'}.`,
    });
  }
});

// -----------------------------------------------------------------------------
// Generic Stripe Purchase verification + funnel summaries
// -----------------------------------------------------------------------------
app.post('/api/stripe/verify-purchase-session', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
  if (!/^cs_[a-zA-Z0-9_]{8,180}$/.test(sessionId)) {
    return res.status(400).json({ success: false, error: 'Invalid Stripe session id.' });
  }
  const stripeSecretKey = process.env.STRIPE_SECRET_KEY?.trim() || '';
  if (!stripeSecretKey) {
    return res.status(503).json({
      success: false,
      error: 'Stripe secret key is not configured on the server.',
    });
  }
  try {
    const stripeRes = await fetch(
      `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`,
      { headers: { Authorization: `Bearer ${stripeSecretKey}` } }
    );
    const session = (await stripeRes.json().catch(() => ({}))) as StripeCheckoutSessionLike & {
      customer_details?: { email?: string };
      customer_email?: string;
      error?: { message?: string };
    };
    if (!stripeRes.ok) {
      return res.status(404).json({
        success: false,
        error: session?.error?.message || 'Checkout session not found.',
      });
    }
    const sessionUid =
      typeof session?.metadata?.firebase_uid === 'string' && session.metadata.firebase_uid.trim()
        ? session.metadata.firebase_uid.trim()
        : typeof session?.client_reference_id === 'string'
          ? session.client_reference_id.trim()
          : '';
    const sessionEmail = String(
      session.customer_details?.email || session.customer_email || ''
    ).trim().toLowerCase();
    const verifiedEmail = verified.email.trim().toLowerCase();
    // Payment Links created before client_reference_id was attached can be
    // claimed only when Stripe's customer email matches the signed-in user.
    const belongsToUser =
      sessionUid === verified.uid || (!sessionUid && sessionEmail && sessionEmail === verifiedEmail);
    if (!belongsToUser) {
      return res.status(403).json({
        success: false,
        error: 'This checkout session belongs to a different account.',
      });
    }
    if (session.payment_status !== 'paid') {
      return res.json({ success: true, status: 'pending', purchase: null });
    }
    await refreshPurchaseFunnelStore();
    const purchaseOutcome = recordPurchaseFromCheckoutSession(session, {
      ownerEmail: OWNER_ADMIN_EMAIL,
      sourceEventType: 'server_verified_checkout',
      verifiedUserId: verified.uid,
      verifiedUserEmail: verified.email,
    });
    await flushPurchaseFunnelStore();
    return res.json({
      success: true,
      status: purchaseOutcome.record ? 'paid' : 'ignored',
      duplicate: purchaseOutcome.duplicate,
      reason: purchaseOutcome.reason,
      purchase: buildVerifiedPurchaseConfirmation(purchaseOutcome.record, {
        userId: verified.uid,
        isOwner: isVerifiedOwnerUser(verified),
      }),
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `Could not verify Stripe purchase session: ${err?.message || 'network error'}.`,
    });
  }
});

app.get('/api/stripe/my-purchases', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Sign in required.' });
  }
  await refreshPurchaseFunnelStore();
  const summary = getUserPurchaseSummary(verified.uid);
  await flushPurchaseFunnelStore();
  return res.json({ success: true, summary });
});

app.get('/api/owner/purchase-funnel', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!isVerifiedOwnerUser(verified)) {
    return res.status(403).json({ success: false, error: 'Owner access required.' });
  }
  await refreshPurchaseFunnelStore();
  const summary = getPurchaseFunnelSummary();
  await flushPurchaseFunnelStore();
  return res.json({ success: true, summary });
});

// Owner Revenue: read-only aggregation of the durable Stripe Purchase ledger
// (gross/refunds/net by ET period + product). No PII, card data, or secrets.
app.get('/api/owner/revenue', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!isVerifiedOwnerUser(verified)) {
    return res.status(403).json({ success: false, error: 'Owner access required.' });
  }
  await refreshPurchaseFunnelStore();
  const summary = getOwnerRevenueSummary();
  await flushPurchaseFunnelStore();
  return res.json({ success: true, summary });
});

// -----------------------------------------------------------------------------
// GET /api/free-trial/me - Check authenticated user's 1 free video trial status
// -----------------------------------------------------------------------------
app.get('/api/free-trial/me', async (req: Request, res: Response) => {
  const verified = await verifyFirebaseRequest(req);
  if (!verified) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  await refreshFreeTrialStore();
  const status = getFreeTrialStatus(verified.uid);
  await flushFreeTrialStore();
  return res.json({
    success: true,
    ...status,
  });
});

app.get('/api/owner/ai-usage', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (
    !user ||
    !user.emailVerified ||
    user.email.trim().toLowerCase() !== OWNER_ADMIN_EMAIL
  ) {
    return res.status(403).json({ success: false, error: 'Owner access required.' });
  }
  await refreshAiUsageStores();
  const ownerClassificationCtx = {
    ownerUids: [user.uid],
    ownerNames: [user.email, OWNER_ADMIN_EMAIL].filter(Boolean),
  };
  const snapshot = readServerAiUsageSnapshot(ownerClassificationCtx);
  const dailySpendSummary = getDailyGeminiSpendSummary({
    classificationCtx: ownerClassificationCtx,
  });
  await flushAiUsageStores();
  return res.json({
    success: true,
    ...snapshot,
    dailySpendSummary,
  });
});

// -----------------------------------------------------------------------------
// Server-Side Background Autopilot Scheduler Routes (Firebase Auth Protected)
// -----------------------------------------------------------------------------
app.post('/api/autopilot/schedules/sync', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;

  const body = req.body || {};
  if (!Array.isArray(body.channels)) {
    return res.status(400).json({ success: false, error: 'channels array is required.' });
  }

  const originHeader =
    process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;

  const ownerUnlimited = isVerifiedOwnerUser(user);

  await refreshAutopilotSchedulerStore();
  syncOwnerSchedules({
    ownerId: user.uid,
    channels: body.channels,
    creditsRemaining: Number(body.creditsRemaining ?? 0),
    unlimitedCredits: ownerUnlimited,
    youtubeMinSpacingHours:
      typeof body.youtubeMinSpacingHours === 'number' ? body.youtubeMinSpacingHours : undefined,
    youtubeMaxPerDay:
      typeof body.youtubeMaxPerDay === 'number' ? body.youtubeMaxPerDay : undefined,
    originUrl: originHeader,
  });

  await flushAutopilotSchedulerStore();
  return res.json({
    success: true,
    unlimitedCredits: ownerUnlimited,
    ...getOwnerSchedulerSnapshot(user.uid),
  });
});

app.get('/api/autopilot/schedules/status', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  await refreshAutopilotSchedulerStore();

  return res.json({
    success: true,
    ...getOwnerSchedulerSnapshot(user.uid),
  });
});

app.delete('/api/autopilot/schedules/:channelId', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;

  const channelId = String(req.params.channelId || '');
  if (!/^[a-zA-Z0-9_-]{2,128}$/.test(channelId)) {
    return res.status(400).json({ success: false, error: 'Invalid channel ID.' });
  }

  await refreshAutopilotSchedulerStore();
  const removed = removeOwnerSchedule(user.uid, channelId);
  await flushAutopilotSchedulerStore();
  return res.json({ success: true, removed });
});

app.post('/api/autopilot/schedules/ack-runs', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;

  const runIds = Array.isArray(req.body?.runIds) ? req.body.runIds : [];
  await refreshAutopilotSchedulerStore();
  const acknowledged = acknowledgeOwnerRuns(user.uid, runIds);
  await flushAutopilotSchedulerStore();
  return res.json({ success: true, acknowledged });
});

// -----------------------------------------------------------------------------
// GET /api/autopilot/posting-logs - Per-platform idempotent posting log & daily caps
// -----------------------------------------------------------------------------
app.get('/api/autopilot/posting-logs', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const channelId =
    typeof req.query.channelId === 'string' && req.query.channelId.trim()
      ? req.query.channelId.trim()
      : undefined;
  const isOwner = true;
  const ownerIds = [user.uid, 'owner', 'owner_abeelhafi83_daily'];
  const result = listPostingLogs({ ownerId: user.uid, ownerIds, channelId, limit: 80 });
  return res.json({
    success: true,
    todayDate: getUtcDateKey(),
    ...result,
  });
});

// Optional external Cloud Scheduler wakeup endpoint protected by CRON_SECRET / AUTOPILOT_CRON_SECRET
// Uses SHA-256 hashed constant-time comparison across all candidate headers so OIDC Bearer headers
// never shadow X-Cron-Secret / X-Autopilot-Cron-Secret.
function isValidCronSecretRequest(req: Request): boolean {
  return verifyCronSecretRequest(req).valid;
}

app.post('/api/autopilot/scheduler/cron', async (req: Request, res: Response) => {
  const cronAuth = verifyCronSecretRequest(req);
  if (!cronAuth.valid) {
    console.warn(
      `[CronAuth] 401 /api/autopilot/scheduler/cron configured=${cronAuth.configured} candidates=${cronAuth.candidateCount} hasAuth=${cronAuth.hasAuthHeader} hasCronHeader=${cronAuth.hasCronHeader}`
    );
    return res.status(401).json({ success: false, error: 'Unauthorized cron trigger.' });
  }
  const summary = await processDueAutopilotChannels();
  return res.json({ success: true, ...summary });
});

// -----------------------------------------------------------------------------
// Daily Autopilot Control Center & Protected Cron Worker (/api/cron/autopilot)
// -----------------------------------------------------------------------------
// -----------------------------------------------------------------------------
// GET /api/account/entitlements - Server-Authoritative Owner Unlimited Check
// NEVER trusts client-supplied email/flags; verifies Firebase Auth ID token only.
// -----------------------------------------------------------------------------
app.get('/api/account/entitlements', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user) {
    return res.json({
      success: true,
      authenticated: false,
      isOwner: false,
      unlimitedCredits: false,
    });
  }
  const isOwner = isVerifiedOwnerUser(user);
  await refreshGrowthCreditsStore();
  return res.json({
    success: true,
    authenticated: true,
    isOwner,
    unlimitedCredits: isOwner,
    // Server-ledger bonus credits (referral +50 / owner promo +100).
    // Effective client balance = monthlyCredits + bonusCredits - creditsUsed.
    bonusCredits: getBonusCredits(user.uid),
  });
});

// -----------------------------------------------------------------------------
// Growth credits: referrals (+50) and owner promo grants (+100)
// Identity is always the server-verified Firebase user; amounts are fixed
// server constants. No client-supplied credit amount is ever trusted.
// -----------------------------------------------------------------------------
app.get('/api/referrals/me', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user || !hasVerifiedOAuthIdentity(user)) {
    return res.status(401).json({ success: false, error: 'Verified sign-in required.' });
  }
  await refreshGrowthCreditsStore();
  const referral = registerReferrer({ uid: user.uid, email: user.email || `uid:${user.uid}` });
  await flushGrowthCreditsStore();
  return res.json({ success: true, referral, bonusCredits: referral.bonusCredits });
});

app.post('/api/referrals/claim', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user || !hasVerifiedOAuthIdentity(user)) {
    return res.status(401).json({ success: false, error: 'Verified sign-in required.' });
  }
  const ref = typeof req.body?.ref === 'string' ? req.body.ref : '';
  await Promise.all([refreshGrowthCreditsStore(), refreshFreeTrialStore()]);
  // A claim after the free trial is already used can never earn: the reward
  // requires signup attribution before free-trial completion.
  const trial = getFreeTrialStatus(user.uid);
  if (trial.used) {
    return res.status(409).json({
      success: false,
      error: 'Referral must be claimed before the free trial video is generated.',
      reason: 'free_trial_already_used',
    });
  }
  const result = claimReferral({
    referrerUid: ref,
    referredUid: user.uid,
    referredEmail: user.email || `uid:${user.uid}`,
  });
  await flushGrowthCreditsStore();
  if (result.ok === false) {
    return res.status(result.statusCode).json({ success: false, error: result.error, reason: result.reason });
  }
  return res.json({ success: true, status: result.status, duplicate: result.duplicate });
});

app.post('/api/owner/grant-promo-credits', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user || !isVerifiedOwnerUser(user)) {
    return res.status(403).json({ success: false, error: 'Owner access required.' });
  }
  await refreshGrowthCreditsStore();
  const result = grantPromoCredits({
    targetUserId: typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : '',
    actorUid: user.uid,
    idempotencyKey: typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey : '',
  });
  await flushGrowthCreditsStore();
  if (result.ok === false) {
    return res.status(result.statusCode).json({ success: false, error: result.error });
  }
  return res.json({
    success: true,
    duplicate: result.duplicate,
    alreadyGranted: result.alreadyGranted,
    credits: result.grant.credits,
    grantId: result.grant.grantId,
    bonusCredits: result.bonusCredits,
  });
});

app.get('/api/owner/growth-metrics', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user || !isVerifiedOwnerUser(user)) {
    return res.status(403).json({ success: false, error: 'Owner access required.' });
  }
  await refreshGrowthCreditsStore();
  return res.json({ success: true, metrics: getGrowthMetrics() });
});


/**
 * Client-safe Autopilot config: the Make webhook destination is server-side
 * only (persisted in encrypted R2 state). Clients get Configured boolean +
 * masked host, never the full webhook URL.
 */
function toClientSafeDailyConfig<T extends { webhookUrl?: string }>(config: T) {
  const webhookUrl = (config.webhookUrl || '').trim();
  let webhookUrlMasked = '';
  if (webhookUrl) {
    try {
      webhookUrlMasked = `${new URL(webhookUrl).host}/••••••••`;
    } catch {
      webhookUrlMasked = '••••••••';
    }
  }
  return {
    ...config,
    webhookUrl: '',
    webhookConfigured: Boolean(webhookUrl),
    webhookUrlMasked,
  };
}

app.get('/api/autopilot/daily-config', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const isOwner = true;
  // Another Cloud Run instance may have saved since this one hydrated.
  await refreshAutopilotDailyStore();
  const rawConfig = getDailyAutopilotConfig(user.uid);
  const config = { ...rawConfig, lastPausedReason: '', isOwnerAccount: true };
  const conn = await getVerifiedStorageAndConnectionStatus(config.webhookUrl);
  return res.json({
    success: true,
    authenticated: true,
    isOwner,
    ownerUnlimited: isOwner,
    config: toClientSafeDailyConfig(config),
    lanes: AUTOPILOT_LANES,
    status: conn,
  });
});

app.post('/api/autopilot/daily-config', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const isOwner = true;
  const body = req.body || {};
  // Omitted/empty webhookUrl keeps the existing server-side destination
  // (clients never receive it back); explicit null clears it.
  const webhookUrl =
    body.webhookUrl === null
      ? ''
      : typeof body.webhookUrl === 'string' && body.webhookUrl.trim()
      ? body.webhookUrl.trim()
      : undefined;
  if (webhookUrl) {
    try {
      validateExternalUrl(webhookUrl);
    } catch (err: any) {
      return res.status(400).json({ success: false, error: `Invalid webhook URL: ${err.message}` });
    }
  }

  // Merge latest R2 state first so a stale instance cannot overwrite a
  // webhook another instance just saved.
  await refreshAutopilotDailyStore();
  const saved = saveDailyAutopilotConfig(user.uid, {
    handle: typeof body.handle === 'string' ? body.handle : undefined,
    enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    lane: body.lane as AutopilotLaneId | undefined,
    scheduleTime: typeof body.scheduleTime === 'string' ? body.scheduleTime : undefined,
    timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
    frequency: body.frequency === 2 ? 2 : body.frequency === 1 ? 1 : undefined,
    destinations:
      body.destinations && typeof body.destinations === 'object' ? body.destinations : undefined,
    webhookUrl,
    creditsAvailableSnapshot:
      typeof body.creditsAvailableSnapshot === 'number'
        ? body.creditsAvailableSnapshot
        : undefined,
    // Strictly server-derived — client body cannot spoof owner status
    isOwnerAccount: isOwner,
    lastPausedReason: '',
  });

  // Persist to R2 before responding so a reload on another instance sees
  // this save (bounded: flush failures keep dirty state for retry).
  await Promise.race([
    flushAutopilotDailyStore(),
    new Promise<void>((resolve) => setTimeout(resolve, 5_000)),
  ]);
  // Response must reflect the just-saved webhook, never a stale merge.
  const savedForResponse =
    webhookUrl && !saved.webhookUrl ? { ...saved, webhookUrl } : saved;

  return res.json({
    success: true,
    isOwner,
    ownerUnlimited: isOwner,
    config: toClientSafeDailyConfig(savedForResponse),
    lanes: AUTOPILOT_LANES,
    status: await getVerifiedStorageAndConnectionStatus(savedForResponse.webhookUrl),
  });
});

app.get('/api/autopilot/runs', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const isOwner = true;
  await refreshOwnerDurableStores();
  await reconcileOwnerMakeDispatchRuns();
  const rawRuns = listAutopilotRunLogs({
    ownerId: user.uid,
    includeAllForOwner: isOwner,
    limit: 60,
  });

  // Auto-backfill/migrate any run pointing to a local /api/renders/<file> whose shared manifest
  // has a canonical cross-domain HTTPS mediaUrl.
  const runs = rawRuns.map((r) => {
    const shared =
      resolveSharedMediaRecord(r.mp4_url || '') ||
      resolveSharedMediaRecord(r.media_id || '') ||
      resolveSharedMediaRecord(r.id);
    const mapped = shared && shared.mediaUrl && shared.mediaUrl.startsWith('https://')
      ? {
          ...r,
          mp4_url: shared.mediaUrl,
          media_id: r.media_id || shared.mediaId,
          size_bytes: r.size_bytes || shared.sizeBytes,
          media_status: shared.status === 'ready' || shared.publicHeadStatus === 200 ? 'ready' as const : r.media_status,
          downloadable: Boolean(shared.sizeBytes > 0 && (shared.status === 'ready' || shared.publicHeadStatus === 200)),
        }
      : r;
    if (mapped.status === 'completed') {
      const gate = evaluateReadyMediaGate({
        mp4Url: mapped.mp4_url,
        sizeBytes: mapped.size_bytes,
        mediaStatus: mapped.media_status,
        downloadable: mapped.downloadable,
        persisted: Boolean(shared),
      });
      if (!gate.ready) {
        return {
          ...mapped,
          status: gate.status,
          media_status: gate.status,
          downloadable: false,
          error: mapped.error || gate.reason,
        };
      }
      return { ...mapped, media_status: 'ready' as const, downloadable: true };
    }
    return mapped;
  });

  const config = getDailyAutopilotConfig(user.uid);
  const readyToPostQueue = runs.filter((r) =>
    isReadyQueueRecord({
      status: r.status,
      dry_run: r.dry_run,
      shared_platforms: r.shared_platforms,
      mp4Url: r.mp4_url,
      sizeBytes: r.size_bytes,
      mediaStatus: r.media_status,
      downloadable: r.downloadable,
      persisted: true,
    })
  );
  const storageStatus = await getVerifiedStorageAndConnectionStatus(config.webhookUrl);
  return res.json({
    success: true,
    isOwner,
    ownerUnlimited: isOwner,
    runs,
    readyToPostQueue,
    sharedMediaCount: listSharedMediaRecords(100).length,
    lastPausedReason: '',
    storageStatus,
  });
});

app.post('/api/autopilot/runs/:runId/shared', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const runId = String(req.params.runId || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(runId)) {
    return res.status(400).json({ success: false, error: 'Invalid runId.' });
  }
  const platform = typeof req.body?.platform === 'string' ? req.body.platform.trim() : 'TikTok';
  const updated = markAutopilotRunShared(runId, user.uid, platform, true);
  if (!updated) {
    return res.status(404).json({ success: false, error: 'Autopilot run not found.' });
  }
  return res.json({ success: true, run: updated });
});

// -----------------------------------------------------------------------------
// Owner-only R2 relink + MP4 import (2026-12-25 fix). Server verifies the
// Firebase ID token belongs to the workspace owner; client flags are ignored.
// -----------------------------------------------------------------------------
async function requireVerifiedOwner(req: Request, res: Response) {
  const user = await verifyFirebaseRequest(req);
  if (!user) {
    res.status(401).json({ success: false, error: 'Sign in required.' });
    return null;
  }
  if (!isVerifiedOwnerUser(user)) {
    res.status(403).json({ success: false, error: 'Owner access required.' });
    return null;
  }
  return user;
}

async function refreshOwnerDurableStores(): Promise<void> {
  await Promise.all([
    refreshAutopilotDailyStore(),
    refreshPostingIdempotencyStore(),
    refreshSharedMediaManifestStore(),
  ]);
}

async function flushOwnerDurableStores(): Promise<void> {
  await Promise.race([
    Promise.all([
      flushAutopilotDailyStore(),
      flushPostingIdempotencyStore(),
      flushSharedMediaManifestStore(),
    ]),
    new Promise<void>((resolve) => setTimeout(resolve, 5000)),
  ]);
}

/**
 * Backfill already-sent Make dispatch state from durable export/platform
 * evidence. This repairs runs whose make_dispatch_status was lost across a
 * publish/stale-instance merge, while respecting a newer explicit reset.
 * Persists and flushes only when a run actually changes.
 */
async function reconcileOwnerMakeDispatchRuns(): Promise<number> {
  const runs = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 });
  let changed = 0;
  for (const run of runs) {
    if (run.status !== 'completed' || run.dry_run) continue;
    const reconciled = reconcileMakeDispatchRun(run, getMakeDispatchEvidence(run.id));
    if (!reconciled.changed) continue;
    updateAutopilotRunLog(run.id, {
      make_dispatch_status: reconciled.run.make_dispatch_status,
      make_sent_at: reconciled.run.make_sent_at,
      make_dispatch_error: reconciled.run.make_dispatch_error,
      make_dispatch_reset_at: reconciled.run.make_dispatch_reset_at,
      make_dispatch_updated_at: reconciled.run.make_dispatch_updated_at,
      shared_platforms: reconciled.run.shared_platforms,
    });
    changed += 1;
  }
  if (changed > 0) {
    await flushOwnerDurableStores();
    console.info(`[MakeDispatchReconcile] backfilled ${changed} run(s) from posting evidence.`);
  }
  return changed;
}

interface RelinkCandidate {
  id: string;
  title: string;
  mp4Url: string;
  mediaId?: string;
  retryUploadFilename?: string;
  mediaAvailable?: boolean;
  sharedPlatforms?: string[];
  serverRunId?: string;
  guesses?: string[];
  manifestReady?: boolean;
  createdAtIso?: string;
  completedAtIso?: string;
  sizeBytes?: number;
}

// POST /api/owner/relink-r2-episodes - Sync / Relink R2 Episodes (0 credits).
// Owner-only. Scans renders/*.mp4 in R2 (signed ListObjectsV2), matches
// server/Firestore/export candidates by exact ID, filename/title, or unique
// time+size, HEAD-verifies, then persists manifest + server run. Dry-run
// reports counts without any mutation. No public object URLs in response/logs.
app.post('/api/owner/relink-r2-episodes', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  const dryRun = req.body?.dryRun === true || req.body?.dry_run === true;
  await refreshOwnerDurableStores();
  if (!dryRun) await reconcileOwnerMakeDispatchRuns();

  const candidates = new Map<string, RelinkCandidate>();
  const extractGuesses = (c: RelinkCandidate): string[] => {
    const out = new Set<string>();
    const add = (v?: string) => { if (v && String(v).trim()) out.add(String(v).trim()); };
    add(c.retryUploadFilename); add(c.mediaId); add(c.id); add(c.serverRunId);
    for (const g of c.guesses || []) add(g);
    const rawUrl = String(c.mp4Url || '').trim();
    if (rawUrl) {
      add(rawUrl);
      try {
        const parsed = new URL(rawUrl, 'https://tryloopreel.com');
        add(parsed.searchParams.get('id') || undefined);
        add(parsed.searchParams.get('mediaId') || undefined);
        add(parsed.searchParams.get('filename') || undefined);
        for (const seg of parsed.pathname.split('/').filter(Boolean)) add(decodeURIComponent(seg));
      } catch { /* basename guess already added */ }
    }
    return Array.from(out);
  };
  const addCandidate = (c: RelinkCandidate) => {
    const titleKey = normalizeStoryTitleForDedupe(c.title);
    const key = c.serverRunId || c.id || titleKey;
    if (!key) return;
    let existing = candidates.get(key);
    if (!existing && titleKey) {
      existing = Array.from(candidates.values()).find(
        (x) => normalizeStoryTitleForDedupe(x.title) === titleKey
      );
    }
    if (!existing) {
      candidates.set(key, { ...c, guesses: extractGuesses(c) });
      return;
    }
    existing.guesses = Array.from(new Set([...(existing.guesses || []), ...extractGuesses(c)]));
    if (!existing.mp4Url && c.mp4Url) existing.mp4Url = c.mp4Url;
    if (!existing.mediaId && c.mediaId) existing.mediaId = c.mediaId;
    if (!existing.retryUploadFilename && c.retryUploadFilename) existing.retryUploadFilename = c.retryUploadFilename;
    if (!existing.serverRunId && c.serverRunId) existing.serverRunId = c.serverRunId;
    if (!existing.createdAtIso && c.createdAtIso) existing.createdAtIso = c.createdAtIso;
    if (!existing.completedAtIso && c.completedAtIso) existing.completedAtIso = c.completedAtIso;
    if (!existing.sizeBytes && c.sizeBytes) existing.sizeBytes = c.sizeBytes;
    if (c.mediaAvailable === false) existing.mediaAvailable = false;
    if (c.manifestReady) existing.manifestReady = true;
    if ((!existing.sharedPlatforms || existing.sharedPlatforms.length === 0) && c.sharedPlatforms) {
      existing.sharedPlatforms = c.sharedPlatforms;
    }
  };

  for (const run of listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 })) {
    if (run.dry_run) continue;
    addCandidate({
      id: run.id,
      title: run.title,
      mp4Url: run.mp4_url || '',
      mediaId: run.media_id,
      retryUploadFilename: run.retry_upload_filename,
      sharedPlatforms: run.shared_platforms,
      serverRunId: run.id,
      createdAtIso: run.created_at,
      completedAtIso: run.completed_at,
      sizeBytes: run.size_bytes,
      mediaAvailable: run.status === 'completed' && run.media_status === 'ready' ? true : undefined,
      manifestReady: run.status === 'completed' && run.media_status === 'ready',
    });
  }
  for (const rec of listSharedMediaRecords(200)) {
    const ready = isValidPermanentMediaUrl(rec.mediaUrl) && Number(rec.sizeBytes || rec.size || 0) > 0 &&
      (rec.status === 'ready' || rec.publicHeadStatus === 200);
    addCandidate({
      id: rec.runId || rec.mediaId,
      title: rec.title || rec.filename,
      mp4Url: rec.mediaUrl || '',
      mediaId: rec.mediaId,
      retryUploadFilename: rec.filename,
      guesses: [rec.id, rec.mediaId, rec.runId, rec.filename, rec.localUrl].filter(Boolean) as string[],
      manifestReady: ready,
      mediaAvailable: ready ? true : false,
      createdAtIso: rec.createdAtIso || rec.createdAt,
      sizeBytes: rec.sizeBytes || rec.size,
    });
  }
  const clientCandidates = Array.isArray(req.body?.candidates) ? req.body.candidates.slice(0, 100) : [];
  for (const raw of clientCandidates) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String(raw.id || '').trim().slice(0, 128);
    const title = String(raw.title || '').trim().slice(0, 160);
    if (!id && !title) continue;
    addCandidate({
      id,
      title: title || id,
      mp4Url: typeof raw.mp4_url === 'string' ? raw.mp4_url.trim().slice(0, 1000) : '',
      mediaId: typeof raw.media_id === 'string' ? raw.media_id.trim().slice(0, 128) : undefined,
      retryUploadFilename: typeof raw.retry_upload_filename === 'string'
        ? raw.retry_upload_filename.trim().slice(0, 200) : undefined,
      mediaAvailable: typeof raw.mediaAvailable === 'boolean' ? raw.mediaAvailable : undefined,
      sharedPlatforms: Array.isArray(raw.shared_platforms)
        ? raw.shared_platforms.filter((p: unknown) => typeof p === 'string').slice(0, 10) : undefined,
      createdAtIso: typeof raw.created_at === 'string' ? raw.created_at.slice(0, 40) : undefined,
      completedAtIso: typeof raw.completed_at === 'string' ? raw.completed_at.slice(0, 40) : undefined,
      sizeBytes: typeof raw.size_bytes === 'number' && raw.size_bytes > 0 ? raw.size_bytes : undefined,
    });
  }

  const serverRuns = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 });
  const serverRunIds = new Set(serverRuns.map((r) => r.id));
  const serverRunTitles = new Set(serverRuns.map((r) => normalizeStoryTitleForDedupe(r.title)));
  const missingCandidates: RelinkCandidate[] = [];
  let alreadyReadyCount = 0;
  for (const candidate of candidates.values()) {
    const orphanReadyManifest =
      Boolean(candidate.manifestReady) && !candidate.serverRunId &&
      !serverRunIds.has(candidate.id) &&
      !serverRunTitles.has(normalizeStoryTitleForDedupe(candidate.title));
    const deterministicPath =
      /\/renders\/|download-mp4/i.test(candidate.mp4Url || '') &&
      candidate.mediaAvailable !== true &&
      !(candidate.manifestReady && candidate.serverRunId && isValidPermanentMediaUrl(candidate.mp4Url));
    const looksMissing =
      orphanReadyManifest || deterministicPath ||
      isMissingOrExpiredMediaUrl(candidate.mp4Url) || candidate.mediaAvailable === false;
    if (!looksMissing) {
      alreadyReadyCount += 1;
      continue;
    }
    missingCandidates.push(candidate);
  }

  const listed = await listR2RenderObjects({ maxObjects: 2000 });
  const objects = listed.objects.filter((object) => object.sizeBytes > 0);
  const matching = matchRelinkCandidates(missingCandidates, objects);
  const matchedCandidateIds = new Set(matching.matches.map((m) => m.candidate.id));
  const matchedObjectKeys = new Set(matching.matches.map((m) => m.object.objectKey));

  const relinked: Array<{ id: string; title: string; sizeBytes: number; matchReason: string }> = [];
  const wouldRelink: Array<{ id: string; title: string; sizeBytes: number; matchReason: string }> = [];
  const headFailed: Array<{ id: string; title: string }> = [];

  for (const match of matching.matches) {
    const candidate = match.candidate as RelinkCandidate;
    if (dryRun) {
      const head = await checkDeterministicR2Object(match.object.renderId).catch(() => null);
      if (!head || head.sizeBytes <= 0) {
        headFailed.push({ id: candidate.id, title: candidate.title });
        continue;
      }
      wouldRelink.push({ id: candidate.id, title: candidate.title, sizeBytes: head.sizeBytes, matchReason: match.reason });
      continue;
    }
    const record = await relinkSharedMediaByRenderId({
      renderId: match.object.renderId,
      title: candidate.title,
      runId: candidate.serverRunId || candidate.id || undefined,
    });
    if (!record || record.sizeBytes <= 0) {
      headFailed.push({ id: candidate.id, title: candidate.title });
      continue;
    }
    await flushSharedMediaManifestStore();
    const patch: Partial<AutopilotRunLogEntry> = {
      mp4_url: record.mediaUrl,
      media_id: record.mediaId,
      size_bytes: record.sizeBytes,
      downloadable: true,
      media_status: 'ready',
      status: 'completed',
      storage_mode: 'storage_bucket',
      storage_provider: 's3_r2',
      error: undefined,
      completed_at: candidate.completedAtIso || new Date().toISOString(),
    };
    const updated = candidate.serverRunId ? updateAutopilotRunLog(candidate.serverRunId, patch) : null;
    if (!updated) {
      const runId = validateRenderId(candidate.id) || `relink_${record.mediaId}`;
      const existingRun = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find((r) => r.id === runId);
      if (existingRun) {
        updateAutopilotRunLog(runId, patch);
      } else {
        const nowIso = new Date().toISOString();
        appendAutopilotRunLog({
          id: runId,
          ownerId: user.uid,
          status: 'completed',
          lane: 'smart-mix',
          resolvedLane: 'animal-heroes',
          title: candidate.title,
          topic: candidate.title,
          mp4_url: record.mediaUrl,
          cover_url: '',
          media_id: record.mediaId,
          size_bytes: record.sizeBytes,
          downloadable: true,
          media_status: 'ready',
          storage_mode: 'storage_bucket',
          storage_provider: 's3_r2',
          credits_used: 0,
          created_at: candidate.createdAtIso || nowIso,
          completed_at: candidate.completedAtIso || nowIso,
          trigger: 'manual',
          share_caption: candidate.title,
          shared_platforms: candidate.sharedPlatforms || [],
          vault_source: 'preset',
        });
      }
    }
    relinked.push({ id: candidate.id, title: candidate.title, sizeBytes: record.sizeBytes, matchReason: match.reason });
  }

  // Fallback exact-ID HEAD guesses when listing is unavailable/empty
  // (e.g. lr_<id>.mp4 known from a candidate). Still HEAD-verified.
  if (objects.length === 0) {
    for (const candidate of missingCandidates) {
      if (matchedCandidateIds.has(candidate.id)) continue;
      for (const guess of extractGuesses(candidate)) {
        const renderId = validateRenderId(guess);
        if (!renderId) continue;
        if (dryRun) {
          const head = await checkDeterministicR2Object(renderId).catch(() => null);
          if (head && head.sizeBytes > 0) {
            wouldRelink.push({ id: candidate.id, title: candidate.title, sizeBytes: head.sizeBytes, matchReason: 'exact_id' });
            matchedCandidateIds.add(candidate.id);
            break;
          }
          continue;
        }
        const record = await relinkSharedMediaByRenderId({
          renderId,
          title: candidate.title,
          runId: candidate.serverRunId || candidate.id || undefined,
        });
        if (record && record.sizeBytes > 0) {
          await flushSharedMediaManifestStore();
          const runId = candidate.serverRunId || validateRenderId(candidate.id) || `relink_${record.mediaId}`;
          const patch: Partial<AutopilotRunLogEntry> = {
            mp4_url: record.mediaUrl, media_id: record.mediaId, size_bytes: record.sizeBytes,
            downloadable: true, media_status: 'ready', status: 'completed',
            storage_mode: 'storage_bucket', storage_provider: 's3_r2', error: undefined,
            completed_at: candidate.completedAtIso || new Date().toISOString(),
          };
          if (!updateAutopilotRunLog(runId, patch)) {
            const nowIso = new Date().toISOString();
            appendAutopilotRunLog({
              id: runId, ownerId: user.uid, status: 'completed', lane: 'smart-mix',
              resolvedLane: 'animal-heroes', title: candidate.title, topic: candidate.title,
              mp4_url: record.mediaUrl, cover_url: '', media_id: record.mediaId,
              size_bytes: record.sizeBytes, downloadable: true, media_status: 'ready',
              storage_mode: 'storage_bucket', storage_provider: 's3_r2', credits_used: 0,
              created_at: candidate.createdAtIso || nowIso,
              completed_at: candidate.completedAtIso || nowIso, trigger: 'manual',
              share_caption: candidate.title, shared_platforms: candidate.sharedPlatforms || [],
              vault_source: 'preset',
            });
          }
          relinked.push({ id: candidate.id, title: candidate.title, sizeBytes: record.sizeBytes, matchReason: 'exact_id' });
          matchedCandidateIds.add(candidate.id);
          break;
        }
      }
    }
  }

  // Manifest-only backfill for unmatched R2 objects (no Ready run created
  // for unknown titles). HEAD-verified, idempotent, bounded.
  let orphanObjects = 0;
  let manifestBackfilled = 0;
  for (const object of objects) {
    if (matchedObjectKeys.has(object.objectKey)) continue;
    orphanObjects += 1;
    if (dryRun || manifestBackfilled >= 100) continue;
    const existing = resolveSharedMediaRecord(object.filename);
    if (existing && existing.status === 'ready' && existing.sizeBytes > 0) continue;
    const record = await relinkSharedMediaByRenderId({ renderId: object.renderId });
    if (record && record.sizeBytes > 0) manifestBackfilled += 1;
  }

  const successfulIds = new Set([...relinked, ...wouldRelink].map((r) => r.id));
  const stillMissing = missingCandidates
    .filter((c) => !successfulIds.has(c.id))
    .map((c) => ({ id: c.id, title: c.title }));

  if (!dryRun) {
    await flushSharedMediaManifestStore();
    await flushAutopilotDailyStore();
  }
  console.info(
    `[RelinkR2] dryRun=${dryRun} objects=${objects.length} scanned=${missingCandidates.length} relinked=${relinked.length} wouldRelink=${wouldRelink.length} stillMissing=${stillMissing.length} ambiguous=${matching.ambiguousCandidateIds.length} headFailed=${headFailed.length} manifestBackfilled=${manifestBackfilled} (0 credits, no re-render)`
  );
  return res.json({
    success: true,
    dryRun,
    scanned: missingCandidates.length,
    scannedCandidates: missingCandidates.length,
    scannedObjects: objects.length,
    listTruncated: listed.truncated,
    listError: listed.error,
    alreadyReadyCount,
    matchedCount: matching.matches.length,
    relinkedCount: relinked.length,
    wouldRelinkCount: wouldRelink.length,
    stillMissingCount: stillMissing.length,
    ambiguousCount: matching.ambiguousCandidateIds.length,
    headFailedCount: headFailed.length,
    orphanObjects,
    manifestBackfilled,
    relinked,
    wouldRelink,
    stillMissing,
    ambiguousCandidateIds: matching.ambiguousCandidateIds,
    headFailed,
    creditsUsed: 0,
  });
});

function decodeImportHeader(req: Request, name: string, maxLen: number): string {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value) return '';
  try {
    return decodeURIComponent(String(value)).trim().slice(0, maxLen);
  } catch {
    return String(value).trim().slice(0, maxLen);
  }
}

// POST /api/owner/import-mp4 - Import MP4 to Ready Queue (owner-only, 0 credits).
// Raw MP4 body; title/caption/description/hashtags in x-loopreel-* headers.
app.post('/api/owner/import-mp4', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;

  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.startsWith('video/mp4')) {
    return res.status(415).json({
      success: false,
      error: 'Import requires an MP4 file (Content-Type video/mp4).',
    });
  }
  const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  const MAX_IMPORT_BYTES = 200 * 1024 * 1024;
  if (body.length <= 0) {
    return res.status(400).json({ success: false, error: 'MP4 file is empty.' });
  }
  if (body.length > MAX_IMPORT_BYTES) {
    return res.status(413).json({ success: false, error: 'MP4 exceeds the 200 MB import limit.' });
  }
  // ISO-BMFF signature: bytes 4-8 must be the ftyp box type.
  if (body.length < 12 || body.subarray(4, 8).toString('ascii') !== 'ftyp') {
    return res.status(415).json({
      success: false,
      error: 'File is not a valid MP4 (missing ftyp signature).',
    });
  }

  const title = decodeImportHeader(req, 'x-loopreel-title', 160) || 'Imported Video';
  const caption = decodeImportHeader(req, 'x-loopreel-caption', 1000);
  const description = decodeImportHeader(req, 'x-loopreel-description', 2000);
  const hashtags = decodeImportHeader(req, 'x-loopreel-hashtags', 500)
    .split(/[\s,]+/)
    .map((h) => h.trim())
    .filter(Boolean)
    .map((h) => (h.startsWith('#') ? h : `#${h}`))
    .slice(0, 20);

  const contentHash = crypto.createHash('sha256').update(body).digest('hex');
  const duplicateByHash = findAutopilotRunByContentHash(contentHash);
  if (duplicateByHash) {
    return res.status(409).json({
      success: false,
      duplicate: true,
      error: `Already in Ready Queue: "${duplicateByHash.title}" (same file).`,
      existingRunId: duplicateByHash.id,
    });
  }
  const duplicateByTitle = findAutopilotRunByNormalizedTitle(title);
  if (duplicateByTitle && isValidPermanentMediaUrl(duplicateByTitle.mp4_url)) {
    return res.status(409).json({
      success: false,
      duplicate: true,
      error: `Already in Ready Queue: "${duplicateByTitle.title}" (same title).`,
      existingRunId: duplicateByTitle.id,
    });
  }

  const storageEval = evaluatePermanentStorageEnv();
  if (storageEval.provider !== 's3_r2' || !storageEval.permanentConfigured) {
    return res.status(503).json({
      success: false,
      error:
        'Permanent R2 storage is not configured on the server, so the import was not saved to temporary storage.',
    });
  }

  const renderId = `import_${contentHash.slice(0, 24)}`;
  const filename = `${renderId}.mp4`;
  fs.mkdirSync(RENDERS_DIR, { recursive: true });
  const localFilePath = path.join(RENDERS_DIR, filename);
  fs.writeFileSync(localFilePath, body);

  let persisted;
  try {
    persisted = await persistCompiledMediaToSharedStorage({
      localFilePath,
      filename,
      mediaKind: 'video',
      mediaId: renderId,
      title,
      runId: renderId,
    });
  } catch (err: any) {
    return res.status(502).json({
      success: false,
      error: `R2 upload failed: ${err?.message || 'unknown storage error'}`,
    });
  }
  const importGate = evaluateReadyMediaGate({
    mp4Url: persisted.mediaUrl,
    sizeBytes: persisted.sizeBytes,
    publicHeadVerified: persisted.publicHeadVerified,
    publicHeadStatus: persisted.publicHeadStatus,
    persisted: true,
  });
  if (!importGate.ready) {
    return res.status(502).json({ success: false, uploadFailed: true, error: importGate.reason });
  }
  upsertSharedMediaRecord({ ...persisted, status: 'ready', contentHash });
  await flushSharedMediaManifestStore();

  const nowIso = new Date().toISOString();
  const shareCaption =
    caption ||
    [description || title, hashtags.join(' ')].filter(Boolean).join('\n');
  const run = appendAutopilotRunLog({
    id: renderId,
    ownerId: user.uid,
    status: 'completed',
    lane: 'smart-mix',
    resolvedLane: 'animal-heroes',
    title,
    topic: title,
    mp4_url: persisted.mediaUrl,
    cover_url: '',
    media_id: persisted.mediaId,
    size_bytes: persisted.sizeBytes,
    downloadable: true,
    media_status: 'ready',
    storage_mode: 'storage_bucket',
    storage_provider: 's3_r2',
    credits_used: 0,
    created_at: nowIso,
    completed_at: nowIso,
    trigger: 'manual',
    share_caption: shareCaption,
    description: description || undefined,
    hashtags,
    content_hash: contentHash,
    imported: true,
    shared_platforms: [],
    vault_source: 'import',
  });

  console.info(`[ImportMp4] "${title}" imported to Ready Queue (${persisted.sizeBytes} bytes, 0 credits)`);
  return res.status(201).json({
    success: true,
    creditsUsed: 0,
    run: {
      id: run.id,
      title: run.title,
      sizeBytes: persisted.sizeBytes,
      status: 'ready',
      downloadable: true,
    },
  });
});


// POST /api/owner/send-to-make - Explicit owner dispatch of a Ready/History
// record to the saved Make/Buffer webhook. Webhook URL stays server-side.
app.post('/api/owner/send-to-make', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  await refreshOwnerDurableStores();
  await reconcileOwnerMakeDispatchRuns();

  const runId = String(req.body?.runId || req.body?.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(runId)) {
    return res.status(400).json({ success: false, error: 'Valid runId is required.' });
  }

  const run = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find(
    (r) => r.id === runId
  );
  if (!run) {
    return res.status(404).json({
      success: false,
      error: 'Ready record not found on the server. Refresh the queue and try again.',
    });
  }
  if (run.status !== 'completed' || run.dry_run) {
    return res.status(409).json({
      success: false,
      error: 'Only completed Ready/History MP4 records can be sent to Make/Buffer.',
    });
  }
  const makeGate = evaluateReadyMediaGate({
    mp4Url: run.mp4_url,
    sizeBytes: run.size_bytes,
    mediaStatus: run.media_status,
    downloadable: run.downloadable,
    persisted: Boolean(resolveSharedMediaRecord(run.mp4_url || '') || resolveSharedMediaRecord(run.media_id || '') || resolveSharedMediaRecord(run.id)),
  });
  if (!makeGate.ready) {
    return res.status(409).json({
      success: false,
      webhookSent: false,
      error: `Media gate blocked Make dispatch: ${makeGate.reason}`,
    });
  }
  if (run.make_dispatch_status === 'sent') {
    return res.status(409).json({
      success: false,
      alreadySent: true,
      error: 'Already sent to Make/Buffer — duplicate blocked.',
      runId: run.id,
      sentAt: run.make_sent_at,
    });
  }
  if (run.make_dispatch_status === 'sending' || run.make_dispatch_status === 'unknown') {
    return res.status(409).json({
      success: false,
      alreadySent: run.make_dispatch_status === 'unknown',
      dispatchStatus: run.make_dispatch_status,
      error:
        run.make_dispatch_status === 'unknown'
          ? 'Previous Make dispatch outcome is unknown — check the Make queue before any retry. Duplicate blocked.'
          : 'Make dispatch is already in progress — duplicate blocked.',
      runId: run.id,
    });
  }

  const rawVideoUrl = String(run.mp4_url || '').trim();
  if (!rawVideoUrl || isDisallowedPlaceholderVideoUrl(rawVideoUrl)) {
    return res.status(400).json({
      success: false,
      webhookSent: false,
      error: AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
    });
  }
  let publicVideoUrl = '';
  try {
    const resolved = await ensurePublicDirectMediaUrl(rawVideoUrl, undefined, {
      mediaKind: 'video',
    });
    const check = validatePublicHttpsVideoUrl(resolved);
    if (!check.valid) {
      return res.status(400).json({
        success: false,
        webhookSent: false,
        error: check.reason || AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG,
      });
    }
    publicVideoUrl = check.url;
  } catch (err: any) {
    return res.status(400).json({
      success: false,
      webhookSent: false,
      error: err?.message || 'Unable to verify public HTTPS videoUrl.',
    });
  }

  // Server-side webhook resolution only: env override, then saved Autopilot
  // destination for this owner, then primary saved destination. The value is
  // never returned, logged, or included in the outgoing payload.
  const webhookCandidate =
    process.env.MAKE_WEBHOOK_URL?.trim() ||
    process.env.AUTOPILOT_WEBHOOK_URL?.trim() ||
    getDailyAutopilotConfig(user.uid).webhookUrl?.trim() ||
    getPrimaryDailyAutopilotConfig().webhookUrl?.trim() ||
    '';
  if (!webhookCandidate) {
    return res.status(409).json({
      success: false,
      webhookSent: false,
      configured: false,
      error:
        'Make/Buffer destination is not configured on the server. Save it in Autopilot destinations first.',
    });
  }
  let safeWebhookUrl: URL;
  try {
    safeWebhookUrl = validateExternalUrl(webhookCandidate);
  } catch {
    return res.status(409).json({
      success: false,
      webhookSent: false,
      configured: false,
      error: 'Saved Make/Buffer destination is invalid. Re-save it in Autopilot destinations.',
    });
  }

  const platforms = ['YouTube Shorts', 'Instagram Reels', 'TikTok', 'Pinterest', 'Facebook'];
  const title = String(run.title || 'LoopReel Video').trim().slice(0, 160);
  const hashtags = Array.isArray(run.hashtags) ? run.hashtags.filter(Boolean).slice(0, 20) : [];
  const caption = applyAutopilotCaptionCta(
    String(run.share_caption || run.description || title).trim()
  ).slice(0, 2000);
  const description = applyAutopilotCaptionCta(
    String(run.description || caption).trim()
  ).slice(0, 3000);
  const exportId = run.id;

  const priorExport = getExportWebhookRecord(exportId);
  if (priorExport?.status === 'posted') {
    updateAutopilotRunLog(run.id, {
      make_dispatch_status: 'sent',
      make_sent_at: priorExport.postedAtIso || priorExport.updatedAtIso,
      make_dispatch_error: undefined,
      make_dispatch_updated_at: priorExport.postedAtIso || priorExport.updatedAtIso,
      shared_platforms: Array.from(
        new Set([...(run.shared_platforms || []), 'Make/Buffer'])
      ),
    });
    await flushOwnerDurableStores();
    return res.status(409).json({
      success: false,
      alreadySent: true,
      error: 'Already sent to Make/Buffer — duplicate blocked.',
      runId: run.id,
      sentAt: priorExport.postedAtIso || priorExport.updatedAtIso,
    });
  }

  const lock = acquireExportWebhookLock({
    exportId,
    ownerId: user.uid,
    channelId: 'owner-send-to-make',
    storyId: run.id,
    storyTitle: title,
    platforms,
  });
  if (lock.action !== 'acquired') {
    return res.status(409).json({
      success: false,
      alreadySent: lock.action === 'skip_duplicate',
      dispatchStatus: lock.action === 'skip_duplicate' ? 'sent' : 'sending',
      error:
        lock.action === 'skip_duplicate'
          ? 'Already sent to Make/Buffer — duplicate blocked.'
          : 'Make dispatch is already in progress — duplicate blocked.',
      runId: run.id,
      sentAt: lock.record.postedAtIso,
    });
  }

  updateAutopilotRunLog(run.id, {
    make_dispatch_status: 'sending',
    make_dispatch_error: undefined,
    make_dispatch_updated_at: new Date().toISOString(),
  });

  const ytMeta = buildYouTubeShortMetadata({ title, description, hashtags });
  const payload: Record<string, unknown> = {
    event: 'loopreel.ready.send_to_make',
    exportId: lock.exportKey,
    idempotency_key: lock.exportKey,
    job_id: run.id,
    story_id: run.id,
    run_id: run.id,
    title,
    caption,
    description,
    hashtags,
    tags: ytMeta.tags,
    videoUrl: publicVideoUrl,
    video_url: publicVideoUrl,
    platform: platforms[0],
    platforms,
    target_platforms: platforms,
    madeForKids: false,
    selfDeclaredMadeForKids: false,
    aiGenerated: true,
    madeWithAi: true,
    containsSyntheticMedia: true,
    aiDisclosureConfirmed: true,
    aiDisclosureLabel: 'Made with AI',
    youtube: {
      title: ytMeta.title,
      description: ytMeta.description,
      tags: Array.from(new Set([...(ytMeta.tags || []), 'AIgenerated', 'MadeWithAI'])),
      madeForKids: false,
      selfDeclaredMadeForKids: false,
      containsSyntheticMedia: true,
      privacyStatus: 'public',
    },
    timestamp: new Date().toISOString(),
  };
  if (run.cover_url?.startsWith('https://')) {
    payload.coverUrl = run.cover_url;
    payload.cover_url = run.cover_url;
  }

  const markOutcome = (
    status: 'posted' | 'failed',
    errorMessage?: string
  ) => {
    markExportWebhookOutcome({
      exportId,
      ownerId: user.uid,
      channelId: 'owner-send-to-make',
      storyId: run.id,
      storyTitle: title,
      platforms,
      status,
      videoUrl: publicVideoUrl,
      errorMessage,
    });
    for (const platform of platforms) {
      markPlatformPostOutcome({
        ownerId: user.uid,
        channelId: 'owner-send-to-make',
        storyId: run.id,
        storyTitle: title,
        platform,
        runId: run.id,
        status,
        errorMessage,
      });
    }
  };

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    let response: Awaited<ReturnType<typeof fetch>>;
    try {
      response = await fetch(safeWebhookUrl.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': lock.exportKey,
          'User-Agent': 'LoopReel-Studio-Webhook/1.0',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timeout);
    }
    // Safely inspect response for a published post URL without logging/returning raw body.
    const rawMakeBody = await response.text().catch(() => '');
    const publishedPostUrl = extractPublishedPostUrlFromWebhookBody(rawMakeBody);

    if (!response.ok) {
      const error = `Make webhook returned HTTP ${response.status}.`;
      markOutcome('failed', error);
      updateAutopilotRunLog(run.id, {
        make_dispatch_status: 'failed',
        make_dispatch_error: error,
        make_dispatch_updated_at: new Date().toISOString(),
      });
      return res.status(502).json({
        success: false,
        webhookSent: true,
        dispatchStatus: 'failed',
        error,
        runId: run.id,
      });
    }

    const sentAt = new Date().toISOString();
    markOutcome('posted');
    updateAutopilotRunLog(run.id, {
      make_dispatch_status: 'sent',
      make_sent_at: sentAt,
      make_dispatch_error: undefined,
      make_dispatch_updated_at: sentAt,
      shared_platforms: Array.from(
        new Set([...(run.shared_platforms || []), 'Make/Buffer'])
      ),
    });
    await flushOwnerDurableStores();
    console.info(`[SendToMake] run=${run.id} dispatched once to Make/Buffer.`);
    return res.json({
      success: true,
      webhookSent: true,
      dispatchStatus: 'sent',
      message: 'Sent to Make/Buffer once with "Made with AI" disclosure. Duplicate sends are now blocked.',
      runId: run.id,
      title,
      platforms,
      sentAt,
      videoUrl: publicVideoUrl,
      publishedPostUrl,
      successUrl: publishedPostUrl || publicVideoUrl,
      aiDisclosureLabel: 'Made with AI',
    });
  } catch (err: any) {
    // Timeout/network failure is ambiguous: Make may have received it.
    const error = 'Make dispatch outcome unknown — check the Make queue before any retry.';
    markOutcome('failed', error);
    updateAutopilotRunLog(run.id, {
      make_dispatch_status: 'unknown',
      make_dispatch_error: error,
      make_dispatch_updated_at: new Date().toISOString(),
    });
    console.warn(`[SendToMake] run=${run.id} outcome unknown; duplicate retry blocked.`);
    return res.status(502).json({
      success: false,
      webhookSent: false,
      outcomeUnknown: true,
      dispatchStatus: 'unknown',
      error,
      runId: run.id,
    });
  }
});


// POST /api/owner/reset-make-dispatch - Owner-only reset after verifying
// Make queue/posts contain no duplicates. Clears dispatch/lock outcomes so
// exactly one re-send is allowed; does not send webhook or charge credits.
app.post('/api/owner/reset-make-dispatch', async (req: Request, res: Response) => {
  const user = await requireVerifiedOwner(req, res);
  if (!user) return;
  await refreshOwnerDurableStores();
  await reconcileOwnerMakeDispatchRuns();
  if (req.body?.confirmVerifiedNoDuplicates !== true) {
    return res.status(400).json({
      success: false,
      error:
        'Confirm you verified the Make queue and destination posts contain no duplicates before resetting.',
    });
  }
  const runId = String(req.body?.runId || req.body?.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{3,128}$/.test(runId)) {
    return res.status(400).json({ success: false, error: 'Valid runId is required.' });
  }
  const run = listAutopilotRunLogs({ includeAllForOwner: true, limit: 200 }).find(
    (r) => r.id === runId
  );
  if (!run) {
    return res.status(404).json({ success: false, error: 'Ready/History record not found.' });
  }
  if (run.status !== 'completed' || run.dry_run) {
    return res.status(409).json({
      success: false,
      error: 'Only completed Ready/History records can reset Make dispatch.',
    });
  }
  if (!['sent', 'unknown', 'failed'].includes(String(run.make_dispatch_status || ''))) {
    return res.status(409).json({
      success: false,
      error: 'Make dispatch is not in a sent, unknown, or failed state to reset.',
      dispatchStatus: run.make_dispatch_status || null,
    });
  }
  const resetAt = new Date().toISOString();
  const locks = resetMakeDispatchLocks({
    ownerId: user.uid,
    runId: run.id,
    exportId: run.id,
    storyTitle: run.title,
  });
  const updated = updateAutopilotRunLog(run.id, {
    make_dispatch_status: undefined,
    make_dispatch_error: undefined,
    make_sent_at: undefined,
    make_dispatch_reset_at: resetAt,
    make_dispatch_updated_at: resetAt,
    make_dispatch_reset_count: (run.make_dispatch_reset_count || 0) + 1,
    shared_platforms: (run.shared_platforms || []).filter((p) => p !== 'Make/Buffer'),
  });
  await flushOwnerDurableStores();
  console.info(`[ResetMakeDispatch] run=${run.id} reset by owner; one re-send allowed.`);
  return res.json({
    success: true,
    webhookSent: false,
    creditsUsed: 0,
    runId: run.id,
    title: run.title,
    resetAt,
    resetCount: updated?.make_dispatch_reset_count || 1,
    exportRecordsReset: locks.exportRecordsReset,
    platformRecordsReset: locks.platformRecordsReset,
    uploadGuardRecordsReset: locks.uploadGuardRecordsReset,
    auditLogged: true,
    message:
      'Make dispatch reset. One re-send is allowed; duplicate protection resumes after re-send.',
  });
});

function buildTemplateFromGeneratedVaultIdea(
  lane: ConcreteAutopilotLaneId,
  idea: {
    id: string;
    title: string;
    eraTag?: string;
    characterAnchor: string;
    hookLine: string;
    sfxPromptSummary: string;
    narrationPrompt?: string;
    scene1Prompt: string;
    scene1Sfx: string;
    scene2Prompt: string;
    scene2Sfx: string;
  }
): ViralSkitTemplate {
  if (lane === 'silent-skits') {
    return {
      id: idea.id,
      title: idea.title,
      shortLabel: idea.title.slice(0, 18),
      category: 'silent-skit',
      eraTag: idea.eraTag || 'Silent Slapstick · 2 Scenes',
      artStyleId: 'viral-pets',
      characterAnchor: idea.characterAnchor,
      hookLine: idea.hookLine,
      voiceoverEnabled: false,
      captionsEnabled: false,
      isTrueAiVideo: true,
      creditsPerScene: VIRAL_SKIT_CREDITS_PER_SCENE,
      musicVolume: 0.14,
      sfxPromptSummary: idea.sfxPromptSummary,
      scenes: [
        {
          id: `${idea.id}-1`,
          durationSec: 5.0,
          transition: 'cut',
          mediaType: 'video',
          isTrueAiVideo: true,
          cameraMotion: 'handheld',
          overlay: 'none',
          promptNotes: `CHARACTER: ${idea.characterAnchor}. SCENE: ${idea.scene1Prompt} Vertical 9:16 photorealistic comedy, no text.`,
          sfxPrompt: idea.scene1Sfx,
        },
        {
          id: `${idea.id}-2`,
          durationSec: 5.0,
          transition: 'cut',
          mediaType: 'video',
          isTrueAiVideo: true,
          cameraMotion: 'handheld',
          overlay: 'none',
          promptNotes: `CHARACTER: ${idea.characterAnchor}. SCENE: ${idea.scene2Prompt} Vertical 9:16 photorealistic slapstick payoff, no text.`,
          sfxPrompt: idea.scene2Sfx,
        },
      ],
    };
  }
  if (lane === 'apex-cinema') {
    return {
      id: idea.id,
      title: idea.title,
      shortLabel: idea.title.slice(0, 18),
      category: 'apex-cinema',
      eraTag: idea.eraTag || 'Impossible Survival · IMAX 35mm',
      artStyleId: 'realism',
      characterAnchor: idea.characterAnchor,
      hookLine: idea.hookLine,
      voiceoverEnabled: true,
      captionsEnabled: true,
      isTrueAiVideo: false,
      creditsPerScene: 0,
      musicVolume: 0.22,
      sfxPromptSummary: idea.sfxPromptSummary,
      narrationScript: `${idea.hookLine} ${idea.narrationPrompt || ''}`.trim(),
      scenes: [
        {
          id: `${idea.id}-1`,
          durationSec: 5.5,
          transition: 'cut',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'handheld',
          overlay: 'dust',
          promptNotes: `[COLD OPEN] SUBJECT: ${idea.characterAnchor}. SCENE: ${idea.scene1Prompt}. ${APEX_CINEMA_STYLE_SUFFIX}`,
          sfxPrompt: idea.scene1Sfx,
        },
        {
          id: `${idea.id}-2`,
          durationSec: 5.5,
          transition: 'whip-pan',
          mediaType: 'image',
          isTrueAiVideo: false,
          cameraMotion: 'slow-zoom-in',
          overlay: 'dust',
          promptNotes: `[CLIMAX TITLE CARD] SUBJECT: ${idea.characterAnchor}. SCENE: ${idea.scene2Prompt}. ${APEX_CINEMA_STYLE_SUFFIX}`,
          sfxPrompt: idea.scene2Sfx,
        },
      ],
    };
  }
  return {
    id: idea.id,
    title: idea.title,
    shortLabel: idea.title.slice(0, 18),
    category: 'animal-hero',
    eraTag: idea.eraTag || 'True Animal Hero',
    artStyleId: '3d-pixar',
    characterAnchor: idea.characterAnchor,
    hookLine: idea.hookLine,
    voiceoverEnabled: true,
    captionsEnabled: true,
    isTrueAiVideo: false,
    creditsPerScene: 0,
    musicVolume: 0.14,
    sfxPromptSummary: idea.sfxPromptSummary,
    narrationScript: `${idea.hookLine} ${idea.narrationPrompt || ''}`.trim(),
    scenes: [
      {
        id: `${idea.id}-1`,
        durationSec: 5.5,
        transition: 'cut',
        mediaType: 'image',
        isTrueAiVideo: false,
        cameraMotion: 'slow-zoom-in',
        overlay: 'none',
        promptNotes: `CHARACTER: ${idea.characterAnchor}. SCENE: ${idea.scene1Prompt}. Vibrant glossy 3D Pixar animated feature film style, vertical 9:16, no text.`,
        sfxPrompt: idea.scene1Sfx,
      },
      {
        id: `${idea.id}-2`,
        durationSec: 5.5,
        transition: 'crossfade',
        mediaType: 'image',
        isTrueAiVideo: false,
        cameraMotion: 'pan-right',
        overlay: 'none',
        promptNotes: `CHARACTER: ${idea.characterAnchor}. SCENE: ${idea.scene2Prompt}. Vibrant glossy 3D Pixar animated feature film style, vertical 9:16, no text.`,
        sfxPrompt: idea.scene2Sfx,
      },
    ],
  };
}

function normalizeRequestedAutopilotLane(
  rawLane: unknown,
  fallback: AutopilotLaneId
): AutopilotLaneId {
  const s = String(rawLane || '').trim().toLowerCase();
  if (s === 'a' || s === 'animal-heroes') return 'animal-heroes';
  if (s === 'b' || s === 'silent-skits') return 'silent-skits';
  if (s === 'c' || s === 'smart-mix') return 'smart-mix';
  if (s === 'd' || s === 'apex-cinema') return 'apex-cinema';
  return fallback;
}


function isCronSecretConfigured(): boolean {
  return getConfiguredCronSecrets().length > 0;
}

/**
 * Pure cron dry-run preview shared by external cron auth and the owner-only
 * test endpoint. It performs lane/topic/dedupe/guard/credit selection only:
 * no render, post, webhook, spend, queue/history/config mutation.
 */
async function buildCronDryRunPreview(params: {
  config: ReturnType<typeof getDailyAutopilotConfig>;
  ownerId: string;
  requestedLane: AutopilotLaneId;
  authMethod: 'cron_secret' | 'owner_firebase_token';
  ownerUnlimited: boolean;
  availableCredits?: number;
}) {
  const { config, ownerId, requestedLane } = params;
  const timezone = config.timezone || 'America/New_York';
  const storageConn = await getVerifiedStorageAndConnectionStatus(config.webhookUrl);
  const { resolvedLane, credits: nominalLaneCredits } = getLaneCreditCost(
    requestedLane,
    config.smartMixCursor
  );
  const laneMeta = AUTOPILOT_LANES[resolvedLane];
  const laneAPlan = resolvedLane === 'animal-heroes' ? resolveLaneADailyPlan({ timezone }) : null;
  const pastRunTitles = listAutopilotRunLogs({ ownerId, includeAllForOwner: true, limit: 200 })
    .filter((r) => !r.dry_run && (r.status === 'completed' || r.status === 'running'))
    .map((r) => r.title);
  const allUsedTitles = Array.from(new Set([...(config.usedTitles || []), ...pastRunTitles]));
  const vaultPick =
    laneAPlan?.mode === 'true_animation'
      ? pickNextHighStakesAnimalBondPreset(allUsedTitles)
      : pickNextVaultPresetForLane({ lane: resolvedLane, usedTitles: allUsedTitles });
  const selectedTitle =
    vaultPick.preset?.title || `[Dry-Run Fixture] ${laneMeta.shortName} Episode`;
  const selectedTopic =
    vaultPick.preset?.hookLine || vaultPick.preset?.sfxPromptSummary || laneMeta.name;
  const isDuplicateTitle = hasStoryTitleInAutopilotRuns({
    ownerId,
    includeAllForOwner: true,
    title: selectedTitle,
  });
  const targetPlatforms = ['TikTok', 'YouTube Shorts', 'Instagram Reels'];
  const guardChecks = checkUploadGuardDuplicateStatus({
    mediaUrl: `/api/renders/dryrun-preview-${resolvedLane}.mp4`,
    title: selectedTitle,
    platforms: targetPlatforms,
  });
  const availableCredits =
    typeof params.availableCredits === 'number' && Number.isFinite(params.availableCredits)
      ? Math.max(0, Math.floor(params.availableCredits))
      : config.creditsAvailableSnapshot;
  const creditGate = evaluateAutopilotCreditGate({
    ownerUnlimited: params.ownerUnlimited,
    availableCredits,
    requiredCredits: nominalLaneCredits,
  });
  await refreshAiUsageStores();
  const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone });
  const projectedRunUsd = laneAPlan
    ? laneAPlan.targetCostUsd
    : laneMeta.fullAnimatedVideo
    ? LANE_A_TRUE_ANIMATION_TARGET_USD
    : LANE_A_IMAGE_MOTION_TARGET_USD;
  const spendCap = evaluateDailyCronSpendCap({ spentTodayUsd, projectedRunUsd });
  const destinations = {
    readyToPostQueue: true,
    tiktokDirect: false,
    tiktokDirectConnected: storageConn.tiktokDirectConnected,
    youtubeShortsDirect: false,
    youtubeShortsDirectConnected: storageConn.youtubeShortsDirectConnected,
    webhookAutoPublish: false,
    webhookConfigured: Boolean((config.webhookUrl || '').trim()),
    webhookConnected: storageConn.webhookConnected,
  };
  return {
    success: true,
    dryRun: true,
    authMethod: params.authMethod,
    cronSecretConfigured: isCronSecretConfigured(),
    cronAuthReady: isCronSecretConfigured(),
    paidCreditsUsed: 0,
    nominalLaneCredits,
    paidApiCalls: 0,
    webhookSent: false,
    autoPostBlocked: true,
    approvalPolicy: PENDING_OWNER_APPROVAL_LABEL,
    captionCta: AUTOPILOT_CAPTION_CTA,
    renderStarted: false,
    postStarted: false,
    queueMutation: false,
    historyMutation: false,
    configMutation: false,
    lane: requestedLane,
    laneCode: laneMeta.code,
    resolvedLane,
    laneName: laneMeta.name,
    laneAPlan,
    spendCap,
    topicPreview: {
      title: selectedTitle,
      topic: selectedTopic,
      vaultSource: vaultPick.preset ? 'preset' : 'ai_idea_generator',
      vaultExhausted: vaultPick.vaultExhausted,
    },
    dedupe: {
      checkedPastRunsCount: pastRunTitles.length,
      checkedUsedTitlesCount: allUsedTitles.length,
      vaultExhausted: vaultPick.vaultExhausted,
      selectedTitle,
      duplicateInAutopilotRuns: isDuplicateTitle,
    },
    uploadGuard: {
      windowDays: 30,
      checkedPlatforms: targetPlatforms,
      blockedPlatforms: guardChecks.filter((g) => g.blocked).map((g) => g.platformLabel),
      allowedPlatforms: guardChecks.filter((g) => !g.blocked).map((g) => g.platformLabel),
      notices: guardChecks.filter((g) => g.blocked && g.notice).map((g) => g.notice),
    },
    destinations,
    schedule: {
      enabled: Boolean(config.enabled),
      scheduleTime: config.scheduleTime,
      timezone,
      frequency: laneAPlan?.mode === 'true_animation' ? 1 : config.frequency === 2 ? 2 : 1,
      handle: config.handle,
      dateKey: getDateKeyInTimezone(timezone),
    },
    creditsCheck: {
      ownerUnlimited: params.ownerUnlimited,
      availableCredits: params.ownerUnlimited ? null : availableCredits,
      requiredCredits: nominalLaneCredits,
      allowed: creditGate.allowed,
      wouldDeduct: creditGate.shouldDeduct,
      wouldPauseLowCredits: creditGate.shouldPauseLowCredits,
      creditsUsed: 0,
    },
    queueWriteVerified: false,
    historyWriteVerified: false,
    persistedDryRun: false,
    storageStatus: storageConn,
  };
}

async function handleCronAutopilotRequest(req: Request, res: Response) {
  const cronAuth = verifyCronSecretRequest(req);
  const isCronAuthed = cronAuth.valid;
  let manualOwnerUid: string | null = null;

  if (!isCronAuthed) {
    const user = await verifyFirebaseRequest(req);
    if (!user) {
      console.warn(
        `[CronAuth] 401 ${req.method} ${req.path} configured=${cronAuth.configured} candidates=${cronAuth.candidateCount} hasAuth=${cronAuth.hasAuthHeader} hasCronHeader=${cronAuth.hasCronHeader}`
      );
      return res.status(401).json({
        success: false,
        error: 'Unauthorized. Valid CRON_SECRET / AUTOPILOT_CRON_SECRET header or owner authentication required.',
      });
    }
    const isOwner =
      user.emailVerified && user.email.toLowerCase() === OWNER_ADMIN_EMAIL.toLowerCase();
    if (!isOwner) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden. Manual Autopilot cron execution is restricted to the workspace owner.',
      });
    }
    manualOwnerUid = user.uid;
  }

  await refreshAutopilotDailyStore().catch(() => {});

  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const isDryRun =
    req.query.dryRun === '1' ||
    req.query.dryRun === 'true' ||
    body.dryRun === true ||
    body.dryRun === '1' ||
    body.dryRun === 'true';
  const isManualTrigger = Boolean(manualOwnerUid || body.manualRun);
  const config = manualOwnerUid
    ? getDailyAutopilotConfig(manualOwnerUid)
    : getPrimaryDailyAutopilotConfig();
  const ownerId = manualOwnerUid || config.ownerId || 'owner';
  const storageConn = await getVerifiedStorageAndConnectionStatus(config.webhookUrl);

  // Override lane if explicitly provided via query, body, or /api/cron/lane-a route
  const routeDefaultLane: AutopilotLaneId = req.path.includes('/lane-a')
    ? 'animal-heroes'
    : config.lane;
  const requestedLane: AutopilotLaneId = normalizeRequestedAutopilotLane(
    req.query.lane ?? body.lane,
    routeDefaultLane
  );

  // DRY-RUN MODE: pure preview, zero render/post/spend/queue mutation.
  if (isDryRun) {
    const preview = await buildCronDryRunPreview({
      config,
      ownerId,
      requestedLane,
      authMethod: isCronAuthed ? 'cron_secret' : 'owner_firebase_token',
      ownerUnlimited: Boolean(
        manualOwnerUid || (isCronAuthed && (config.isOwnerAccount || ownerId === 'owner'))
      ),
      availableCredits:
        typeof body.creditsAvailable === 'number' ? body.creditsAvailable : undefined,
    });
    return res.json(preview);
  }

  if (!isManualTrigger && !config.enabled) {
    return res.json({
      success: true,
      skipped: true,
      reason: 'Autopilot is currently paused.',
      configEnabled: false,
    });
  }

  const rerenderRunId =
    manualOwnerUid &&
    typeof body.rerenderRunId === 'string' &&
    /^[a-zA-Z0-9_-]{3,120}$/.test(body.rerenderRunId.trim())
      ? body.rerenderRunId.trim()
      : '';
  const isOwnerRerender = Boolean(manualOwnerUid && rerenderRunId);
  const fixedTitle =
    isOwnerRerender && typeof body.fixedTitle === 'string'
      ? body.fixedTitle.trim().slice(0, 160)
      : '';
  const fixedTopic =
    isOwnerRerender && typeof body.fixedTopic === 'string'
      ? body.fixedTopic.trim().slice(0, 260)
      : '';

  const timezone = config.timezone || 'America/New_York';
  const dateKey = getDateKeyInTimezone(timezone);

  const { resolvedLane, credits: requiredCredits } = getLaneCreditCost(
    requestedLane,
    config.smartMixCursor
  );
  const laneMeta = AUTOPILOT_LANES[resolvedLane];
  // Lane A Weekly Schedule:
  // - Tue & Fri: 1 True AI Animation (~$6.01, strict single-attempt cap, NO auto-retry)
  //   using High-Stakes Unlikely Animal Bond (3D Pixar True Story) blueprint.
  // - Mon/Wed/Thu/Sat/Sun: 1 standard 3D Pixar AI Images + Smooth Camera Motion
  //   (~$0.16, 0 True AI / Veo clips).
  const laneAPlan = resolvedLane === 'animal-heroes' ? resolveLaneADailyPlan({ timezone }) : null;
  const effectiveFullAnimatedVideo = laneAPlan
    ? laneAPlan.fullAnimatedVideo
    : Boolean(laneMeta.fullAnimatedVideo);
  const maxTrueAnimationVideoSeconds = laneAPlan
    ? laneAPlan.maxTrueAnimationVideoSeconds
    : undefined;
  const projectedRunUsd = laneAPlan
    ? laneAPlan.targetCostUsd
    : effectiveFullAnimatedVideo
    ? LANE_A_TRUE_ANIMATION_TARGET_USD
    : LANE_A_IMAGE_MOTION_TARGET_USD;

  // Strict single-attempt cap on Tue/Fri True AI Animation (never allow 2x/day on True Animation)
  const maxPerDay: 1 | 2 =
    effectiveFullAnimatedVideo || laneAPlan?.mode === 'true_animation'
      ? 1
      : config.frequency === 2
      ? 2
      : 1;

  // Hard Daily Automated Spend Cap ($7.00/day MAX_DAILY_CRON_GEMINI_USD)
  // Checked BEFORE any paid Gemini text/image/video/TTS API call.
  if (!isManualTrigger) {
    await refreshAiUsageStores();
    const { spentTodayUsd } = getAutomatedDailyGeminiSpendUsd({ timezone });
    const spendCheck = evaluateDailyCronSpendCap({
      spentTodayUsd,
      projectedRunUsd,
    });
    if (!spendCheck.allowed) {
      const blockedRun = appendAutopilotRunLog({
        id: `ap_cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        ownerId,
        status: 'blocked_spend_cap',
        approval_status: PENDING_OWNER_APPROVAL_STATUS,
        approval_label: PENDING_OWNER_APPROVAL_LABEL,
        lane_a_mode: laneAPlan?.mode,
        blueprint_id: laneAPlan?.blueprintId,
        lane: requestedLane,
        resolvedLane,
        title: `Blocked — Daily Spend Cap ($${MAX_DAILY_CRON_GEMINI_USD.toFixed(2)}/day)`,
        topic: laneAPlan?.blueprintLabel || laneMeta.name,
        mp4_url: '',
        cover_url: '',
        storage_mode: storageConn.storageMode,
        storage_provider: storageConn.storageProvider,
        credits_used: 0,
        created_at: new Date().toISOString(),
        completed_at: new Date().toISOString(),
        error: spendCheck.reason,
        trigger: 'cron',
        trigger_source: 'scheduled',
        share_caption: '',
        shared_platforms: [],
        vault_source: 'preset',
      });
      console.warn(`[CronAutopilot] Blocked by daily spend cap: ${spendCheck.reason}`);
      return res.status(200).json({
        success: false,
        skipped: true,
        spendCapBlocked: true,
        capUsd: spendCheck.capUsd,
        spentTodayUsd: spendCheck.spentTodayUsd,
        projectedRunUsd: spendCheck.projectedRunUsd,
        error: spendCheck.reason,
        run: blockedRun,
      });
    }
  }

  // Enforce daily frequency limit (1x/day default; strict 1x/day single-attempt on True AI Animation)
  // Bypassed only when verified owner explicitly re-renders a missing/expired MP4 run
  if (!isOwnerRerender) {
    const limitCheck = checkDailyChannelLimit({
      ownerId,
      channelId: DEFAULT_OWNER_CHANNEL_ID,
      dateKey,
      maxPerDay,
    });
    if (!limitCheck.allowed) {
      return res.status(isManualTrigger ? 429 : 200).json({
        success: !isManualTrigger,
        skipped: true,
        dailyLimitReached: true,
        error: limitCheck.reason,
        completedToday: limitCheck.completedCount,
        maxPerDay,
        dateKey,
      });
    }
  }

  const availableCredits =
    typeof body.creditsAvailable === 'number' && Number.isFinite(body.creditsAvailable)
      ? Math.max(0, Math.floor(body.creditsAvailable))
      : config.creditsAvailableSnapshot;

  // Authoritative server-side owner unlimited check:
  // - Manual run: manualOwnerUid is ONLY populated when Firebase ID token email === abeelhafi83@gmail.com (verified)
  // - Cron run: requires valid CRON_SECRET + server-persisted owner account flag (never trusted from request body)
  const ownerUnlimited = Boolean(
    manualOwnerUid || (isCronAuthed && (config.isOwnerAccount || ownerId === 'owner'))
  );

  const creditGate = evaluateAutopilotCreditGate({
    ownerUnlimited,
    availableCredits,
    requiredCredits,
  });

  // Strict credit check BEFORE generating anything (bypassed ONLY for verified owner unlimited):
  if (!creditGate.allowed) {
    const pauseMsg = `Autopilot paused automatically: insufficient credits for ${laneMeta.name} (needs ${requiredCredits} cr, ${availableCredits} cr available).`;
    saveDailyAutopilotConfig(ownerId, {
      enabled: false,
      creditsAvailableSnapshot: availableCredits,
      lastPausedReason: pauseMsg,
    });
    const pausedRun: AutopilotRunLogEntry = appendAutopilotRunLog({
      id: `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      ownerId,
      status: 'paused_low_credits',
      lane: requestedLane,
      resolvedLane,
      title: `Paused — Low Credits (${laneMeta.shortName})`,
      topic: laneMeta.name,
      mp4_url: '',
      cover_url: '',
      storage_mode: storageConn.storageMode,
      storage_provider: storageConn.storageProvider,
      credits_used: 0,
      created_at: new Date().toISOString(),
      error: pauseMsg,
      trigger: isManualTrigger ? 'manual' : 'cron',
      share_caption: '',
      shared_platforms: [],
      vault_source: 'preset',
    });
    return res.status(isManualTrigger ? 402 : 200).json({
      success: false,
      paused: true,
      reason: 'low_credits',
      error: pauseMsg,
      run: pausedRun,
    });
  }

  // Pick deduplicated topic from Viral Story Vault against autopilot_runs + config.usedTitles
  const pastRunTitles = listAutopilotRunLogs({ ownerId, includeAllForOwner: true, limit: 200 })
    .filter((r) => !r.dry_run && (r.status === 'completed' || r.status === 'running'))
    .map((r) => r.title);
  const allUsedTitles = Array.from(new Set([...(config.usedTitles || []), ...pastRunTitles]));

  let selectedTemplate: ViralSkitTemplate | null = null;
  let vaultSource: 'preset' | 'ai_idea_generator' = 'preset';
  const useHighStakesBondBlueprint = laneAPlan?.mode === 'true_animation';

  if (isOwnerRerender && fixedTitle) {
    const lanePresets = useHighStakesBondBlueprint
      ? [...HIGH_STAKES_UNLIKELY_ANIMAL_BOND_PRESETS, ...getPresetsForConcreteLane(resolvedLane)]
      : getPresetsForConcreteLane(resolvedLane);
    const exactPreset = lanePresets.find(
      (p) => p.title.trim().toLowerCase() === fixedTitle.toLowerCase()
    );
    if (exactPreset) {
      selectedTemplate = exactPreset;
    } else {
      const rerenderIdea = {
        id: `rerender_${Date.now().toString(36)}`,
        title: fixedTitle,
        hookLine: fixedTopic || fixedTitle,
        characterAnchor: fixedTitle,
        sfxPromptSummary: 'Cinematic atmosphere, dramatic riser, deep bass impact',
        narrationPrompt: fixedTopic || fixedTitle,
        scene1Prompt: fixedTopic || fixedTitle,
        scene1Sfx: 'Dramatic tension riser and ambient atmosphere',
        scene2Prompt: `Climactic emotional reveal for ${fixedTitle}`,
        scene2Sfx: 'Deep bass impact and resonant cinematic swell',
      };
      selectedTemplate = useHighStakesBondBlueprint
        ? buildHighStakesAnimalBondTemplateFromIdea(rerenderIdea)
        : buildTemplateFromGeneratedVaultIdea(resolvedLane, rerenderIdea);
    }
  } else if (useHighStakesBondBlueprint) {
    // Tue & Fri Lane A: High-Stakes Unlikely Animal Bond (3D Pixar True Story) blueprint (~$6.01, 5x8s=40s)
    const bondPick = pickNextHighStakesAnimalBondPreset(allUsedTitles);
    selectedTemplate = bondPick.preset;
    if (!selectedTemplate) {
      vaultSource = 'ai_idea_generator';
      const generated = await generateVaultIdeas({
        mode: 'animal-hero',
        blueprint: 'high-stakes-unlikely-animal-bond',
        excludeTitles: bondPick.allExcludedTitles,
      });
      const firstIdea = generated.ideas[0];
      if (!firstIdea) {
        return res.status(500).json({
          success: false,
          error: 'High-Stakes Unlikely Animal Bond vault exhausted and AI Idea Generator returned no concepts.',
        });
      }
      selectedTemplate = buildHighStakesAnimalBondTemplateFromIdea(firstIdea);
    }
  } else {
    const vaultPick = pickNextVaultPresetForLane({
      lane: resolvedLane,
      usedTitles: allUsedTitles,
    });
    selectedTemplate = vaultPick.preset;

    if (!selectedTemplate) {
      vaultSource = 'ai_idea_generator';
      const ideaMode =
        resolvedLane === 'animal-heroes'
          ? 'animal-hero'
          : resolvedLane === 'silent-skits'
          ? 'silent-skit'
          : 'apex-cinema';
      const generated = await generateVaultIdeas({
        mode: ideaMode,
        excludeTitles: vaultPick.allExcludedTitles,
      });
      const firstIdea = generated.ideas[0];
      if (!firstIdea) {
        return res.status(500).json({
          success: false,
          error: 'Vault exhausted and AI Idea Generator returned no concepts.',
        });
      }
      selectedTemplate = buildTemplateFromGeneratedVaultIdea(resolvedLane, firstIdea);
    }
  }

  // On Mon/Wed/Thu/Sat/Sun Lane A Image-Motion days, guarantee strictly 0 True AI / Veo clips
  if (laneAPlan?.mode === 'image_motion' && selectedTemplate) {
    selectedTemplate = enforceZeroVeoImageMotionTemplate(selectedTemplate);
  }

  // Dedupe guard: never repeat the same story title in autopilot_runs or today's schedule (unless owner re-render)
  if (
    !isOwnerRerender &&
    (hasStoryTitleRunToday({
      ownerId,
      channelId: DEFAULT_OWNER_CHANNEL_ID,
      storyTitle: selectedTemplate.title,
      dateKey,
    }) ||
      hasStoryTitleInAutopilotRuns({
        ownerId,
        includeAllForOwner: true,
        title: selectedTemplate.title,
      }))
  ) {
    return res.status(409).json({
      success: false,
      skipped: true,
      error: `Story "${selectedTemplate.title}" already exists in Autopilot history. Skipped duplicate.`,
    });
  }

  if (resolvedLane === 'silent-skits') {
    const preflight = evaluateLaneBPreflight(selectedTemplate.scenes);
    if (!preflight.ok) {
      return res.status(422).json({
        success: false,
        error: preflight.error,
        code: 'LANE_B_PREFLIGHT_CAP_EXCEEDED',
        preflight,
        creditsUsed: 0,
      });
    }
  }

  const runId = isOwnerRerender
    ? rerenderRunId
    : `ap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

  if (!isOwnerRerender) {
    const reservation = reserveDailyChannelGeneration({
      ownerId,
      channelId: DEFAULT_OWNER_CHANNEL_ID,
      runId,
      dateKey,
      maxPerDay,
      storyTitle: selectedTemplate.title,
    });
    if (!reservation.ok) {
      return res.status(429).json({
        success: false,
        skipped: true,
        error: reservation.reason,
      });
    }
  }

  const createdAt = new Date().toISOString();
  appendAutopilotRunLog({
    id: runId,
    ownerId,
    status: 'running',
    approval_status: PENDING_OWNER_APPROVAL_STATUS,
    approval_label: PENDING_OWNER_APPROVAL_LABEL,
    lane_a_mode: laneAPlan?.mode,
    blueprint_id: laneAPlan?.blueprintId,
    lane: requestedLane,
    resolvedLane,
    title: selectedTemplate.title,
    topic: selectedTemplate.hookLine || selectedTemplate.title,
    mp4_url: '',
    cover_url: '',
    storage_mode: storageConn.storageMode,
    storage_provider: storageConn.storageProvider,
    credits_used: 0,
    created_at: createdAt,
    trigger: isManualTrigger ? 'manual' : 'cron',
    share_caption: '',
    shared_platforms: [],
    vault_source: vaultSource,
  });

  try {
    // ZERO AUTO-POSTING GUARDRAIL:
    // Every generated autopilot video is saved into the Owner Dashboard Ready Queue
    // as "Pending Owner Approval" — NEVER auto-post directly to Instagram, Facebook,
    // TikTok, or YouTube without an explicit owner click (/api/owner/send-to-make).
    const shouldWebhookPublish = false;
    const originHeader =
      process.env.APP_URL || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;

    const runResult = await executeAutopilotRun(
      runId,
      {
        channelId: DEFAULT_OWNER_CHANNEL_ID,
        channelName: config.handle || '@the1storyteller4you',
        niche: laneAPlan ? laneAPlan.blueprintLabel : laneMeta.name,
        visualStyle: laneAPlan ? laneAPlan.visualStyle : laneMeta.visualStyle,
        videoLength: resolvedLane === 'silent-skits' ? '15s' : '60s',
        voice: laneMeta.voiceName,
        recentTopics: allUsedTitles.slice(0, 25),
        platforms: ['TikTok', 'YouTube Shorts', 'Instagram Reels'],
        webhookUrl: '',
        autoPublish: shouldWebhookPublish,
        originUrl: originHeader,
        fullAnimatedVideo: effectiveFullAnimatedVideo,
        maxTrueAnimationVideoSeconds,
        enforceDailyCronSpendCap: !isManualTrigger,
        automationTimezone: timezone,
        laneId: resolvedLane,
        captionPosition: 'bottom',
        showWatermark: false,
        autopilotPromoEndCard:
          ownerUnlimited &&
          (isAutopilotPromoHandle(config.handle) || !config.handle),
        triggerSource: isManualTrigger ? 'manual' : 'scheduled',
        userId: ownerId,
        userLabel: config.handle || '@the1storyteller4you',
        presetTemplate: selectedTemplate,
        voiceoverEnabled: laneMeta.voiceoverEnabled,
        captionsEnabled: laneMeta.captionsEnabled,
        captionStyle:
          laneMeta.captionStyle === 'none' ? undefined : laneMeta.captionStyle,
        highlightColor: laneMeta.highlightColor,
        storyFormat: resolvedLane === 'animal-heroes' ? 'true-animal-story' : 'default',
        ttsStyleHint:
          resolvedLane === 'apex-cinema'
            ? 'Deep gravelly Hollywood movie-trailer narrator, intense dramatic pauses, high stakes'
            : 'Warm, heartwarming viral storyteller with expressive pacing and curiosity hook',
      },
      (update) => {
        setAutopilotRunState(runId, update);
      }
    );

    // Resolve canonical permanent MP4 metadata (never overwrite permanent S3/R2 or GCS URL with temporary fallback)
    let finalMp4Url = runResult.videoUrl || '';
    const sharedMedia =
      (finalMp4Url ? resolveSharedMediaRecord(finalMp4Url) : null) ||
      resolveSharedMediaRecord(runId);
    if (sharedMedia && sharedMedia.mediaUrl && sharedMedia.mediaUrl.startsWith('https://')) {
      finalMp4Url = sharedMedia.mediaUrl;
    } else if (finalMp4Url && !finalMp4Url.startsWith('https://')) {
      try {
        finalMp4Url = await ensurePublicDirectMediaUrl(finalMp4Url, undefined, {
          mediaKind: 'video',
        });
      } catch {
        // Keep local /api/renders URL if external upload fails
      }
    }

    const hashtags =
      resolvedLane === 'apex-cinema'
        ? '#ApexCinemaLabs #ImpossibleSurvival #ThrillerTrailer #Shorts #TikTok'
        : resolvedLane === 'silent-skits'
        ? '#ViralPets #FunnyAnimals #PetComedy #Shorts #Reels'
        : '#TrueAnimalStory #AnimalHeroes #3DPixar #Heartwarming #Shorts';
    const shareCaption = buildAutopilotShareCaption({
      title: selectedTemplate.title,
      hookLine: selectedTemplate.hookLine || selectedTemplate.sfxPromptSummary,
      hashtags,
    });

    const mediaReady = runResult.mediaStatus === 'ready';
    if (!isOwnerRerender && mediaReady) {
      markDailyChannelGenerated({
        ownerId,
        channelId: DEFAULT_OWNER_CHANNEL_ID,
        runId,
        storyId: runResult.job?.jobId || runId,
        storyTitle: selectedTemplate.title,
        dateKey,
      });
    }

    // Log nominal credits_used for analytics, but DO NOT deduct balance for verified owner unlimited
    saveDailyAutopilotConfig(ownerId, {
      ...(mediaReady && creditGate.shouldDeduct ? { creditsAvailableSnapshot: creditGate.nextCredits } : {}),
      ...(ownerUnlimited ? { isOwnerAccount: true } : {}),
      smartMixCursor:
        !isOwnerRerender && requestedLane === 'smart-mix'
          ? config.smartMixCursor + 1
          : config.smartMixCursor,
      usedTitles: [selectedTemplate.title, ...allUsedTitles].slice(0, 120),
      lastRunAtIso: new Date().toISOString(),
      lastPausedReason: '',
    });

    const completedRun = appendAutopilotRunLog({
      id: runId,
      ownerId,
      status: mediaReady ? 'completed' : runResult.mediaStatus === 'upload_failed' ? 'upload_failed' : 'missing_media',
      approval_status: PENDING_OWNER_APPROVAL_STATUS,
      approval_label: PENDING_OWNER_APPROVAL_LABEL,
      lane_a_mode: laneAPlan?.mode,
      blueprint_id: laneAPlan?.blueprintId,
      lane: requestedLane,
      resolvedLane,
      title: selectedTemplate.title,
      topic: selectedTemplate.hookLine || selectedTemplate.title,
      mp4_url: finalMp4Url,
      media_url: finalMp4Url,
      cover_url: runResult.coverUrl || '',
      media_id: runResult.mediaId || sharedMedia?.mediaId,
      size: runResult.size || runResult.sizeBytes || sharedMedia?.sizeBytes,
      size_bytes: runResult.sizeBytes || sharedMedia?.sizeBytes,
      trigger_source: isManualTrigger ? 'manual' : 'scheduled',
      downloadable: mediaReady,
      media_status: mediaReady ? 'ready' : runResult.mediaStatus === 'upload_failed' ? 'upload_failed' : 'missing_media',
      storage_mode: storageConn.storageMode,
      storage_provider: storageConn.storageProvider,
      credits_used: isOwnerRerender || !mediaReady ? 0 : creditGate.nominalCreditsUsed,
      duration_sec: runResult.durationSec,
      end_card_context: runResult.endCardContext,
      end_card_applied: Boolean(runResult.endCardApplied),
      created_at: createdAt,
      completed_at: new Date().toISOString(),
      trigger: isManualTrigger ? 'manual' : 'cron',
      share_caption: shareCaption,
      shared_platforms: [],
      vault_source: vaultSource,
      ...(runResult.error ? { error: runResult.error } : {}),
    });

    return res.json({
      success: mediaReady,
      ...(mediaReady ? {} : { error: runResult.error || 'Media gate failed: MP4 is not Ready.', mediaGateFailed: true }),
      run: completedRun,
      approvalStatus: PENDING_OWNER_APPROVAL_STATUS,
      approvalLabel: PENDING_OWNER_APPROVAL_LABEL,
      laneAPlan,
      unlimitedCredits: ownerUnlimited,
      freeRerender: isOwnerRerender,
      creditsRemaining: ownerUnlimited ? null : mediaReady ? creditGate.nextCredits : availableCredits,
      storageMode: storageConn.storageMode,
      storageStatus: storageConn,
    });
  } catch (err: any) {
    const isSpendCapErr = err instanceof DailyCronSpendCapError;
    // Strict single-attempt guardrail: NEVER release the daily generation lock on
    // automated Tue/Fri True AI Animation failure or spend-cap blocks so an automatic
    // cron retry can NEVER double-charge $12+ in a single day.
    const keepDailyLock =
      !isManualTrigger && (effectiveFullAnimatedVideo || isSpendCapErr);
    if (!keepDailyLock) {
      releaseDailyChannelGenerationIfFailed({
        ownerId,
        channelId: DEFAULT_OWNER_CHANNEL_ID,
        runId,
        dateKey,
      });
    }
    const errMsg = String(err?.message || 'Autopilot pipeline failed').slice(0, 400);
    const isUploadErr = err instanceof SharedMediaUploadError;
    const retryUploadFilename = isUploadErr ? err.filename : undefined;
    const failedRun = appendAutopilotRunLog({
      id: runId,
      ownerId,
      status: isSpendCapErr ? 'blocked_spend_cap' : 'failed',
      approval_status: PENDING_OWNER_APPROVAL_STATUS,
      approval_label: PENDING_OWNER_APPROVAL_LABEL,
      lane_a_mode: laneAPlan?.mode,
      blueprint_id: laneAPlan?.blueprintId,
      lane: requestedLane,
      resolvedLane,
      title: selectedTemplate.title,
      topic: selectedTemplate.hookLine || selectedTemplate.title,
      mp4_url: '',
      cover_url: '',
      media_id: isUploadErr ? err.mediaId : undefined,
      size_bytes: isUploadErr ? err.sizeBytes : undefined,
      retry_upload_filename: retryUploadFilename,
      storage_mode: storageConn.storageMode,
      storage_provider: storageConn.storageProvider,
      credits_used: 0,
      created_at: createdAt,
      completed_at: new Date().toISOString(),
      error: errMsg,
      trigger: isManualTrigger ? 'manual' : 'cron',
      share_caption: '',
      shared_platforms: [],
      vault_source: vaultSource,
    });
    return res
      .status(isSpendCapErr ? 200 : err instanceof LaneBPreflightError ? 422 : 500)
      .json({
        success: false,
        error: errMsg,
        code: isSpendCapErr
          ? err.code
          : err instanceof LaneBPreflightError
          ? err.code
          : undefined,
        spendCapBlocked: isSpendCapErr,
        singleAttemptLocked: keepDailyLock,
        preflight: err instanceof LaneBPreflightError ? err.result : undefined,
        uploadFailed: isUploadErr,
        retryUploadFilename,
        run: failedRun,
      });
  }
}


app.get('/api/cron/autopilot', handleCronAutopilotRequest);
app.post('/api/cron/autopilot', handleCronAutopilotRequest);
app.get('/api/cron/lane-a', handleCronAutopilotRequest);
app.post('/api/cron/lane-a', handleCronAutopilotRequest);
app.get('/api/cron/daily', handleCronAutopilotRequest);
app.post('/api/cron/daily', handleCronAutopilotRequest);

// Owner-only Cron Dry-Run test: Firebase owner auth, internal cron preview,
// CRON_SECRET is never read into the response or exposed to the client.
app.post('/api/owner/cron-dry-run', async (req: Request, res: Response) => {
  const user = await verifyFirebaseRequest(req);
  if (!user) {
    return res.status(401).json({ success: false, httpStatus: 401, error: 'Authentication required.' });
  }
  if (!isVerifiedOwnerUser(user)) {
    return res.status(403).json({
      success: false,
      httpStatus: 403,
      error: 'Forbidden. Cron dry-run test is restricted to the verified workspace owner.',
    });
  }
  await refreshAutopilotDailyStore();
  const config = getDailyAutopilotConfig(user.uid);
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, any>;
  const requestedLane = normalizeRequestedAutopilotLane(body.lane, config.lane);
  const preview = await buildCronDryRunPreview({
    config,
    ownerId: user.uid,
    requestedLane,
    authMethod: 'owner_firebase_token',
    ownerUnlimited: true,
    availableCredits:
      typeof body.creditsAvailable === 'number' ? body.creditsAvailable : undefined,
  });
  // Verify live Lane A Cloud Scheduler token readiness server-side (CRON_SECRET never leaves the server)
  const configuredSecrets = getConfiguredCronSecrets();
  const schedulerCheck =
    configuredSecrets.length > 0
      ? verifyCronSecretRequest({
          headers: { authorization: `Bearer ${configuredSecrets[0]}` },
          body: {},
        })
      : { valid: false, configured: false };
  const schedulerAuthorized = Boolean(schedulerCheck.valid);
  const schedulerHttpStatus = schedulerAuthorized ? 200 : 401;
  return res.json({
    ...preview,
    ownerOnly: true,
    httpStatus: 200,
    schedulerEndpoint: '/api/cron/lane-a',
    schedulerHttpStatus,
    schedulerStatusLabel: schedulerAuthorized
      ? '200 OK'
      : '401 Unauthorized (CRON_SECRET missing)',
    schedulerAuthPassed: schedulerAuthorized,
    ...(schedulerAuthorized
      ? {}
      : { schedulerAuthError: 'CRON_SECRET is not configured on the server.' }),
  });
});

// -----------------------------------------------------------------------------
// Public SEO Endpoints: /sitemap.xml & /robots.txt (Excluded from SPA Fallback)
// -----------------------------------------------------------------------------
const PUBLIC_SITEMAP_BASE_URL = 'https://tryloopreel.com';
const PUBLIC_TEMPLATE_PACK_IDS = [
  'true_story',
  'reddit_story',
  'horror',
  'motivation',
  'real_estate',
  'restaurant_promo',
] as const;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildPublicSitemapXml(): string {
  const entries: Array<{ loc: string; changefreq: string; priority: string }> = [
    { loc: `${PUBLIC_SITEMAP_BASE_URL}/`, changefreq: 'daily', priority: '1.0' },
    { loc: `${PUBLIC_SITEMAP_BASE_URL}/hook-generator`, changefreq: 'weekly', priority: '0.9' },
    { loc: `${PUBLIC_SITEMAP_BASE_URL}/?offer=founding`, changefreq: 'daily', priority: '0.8' },
    ...PUBLIC_TEMPLATE_PACK_IDS.map((packId) => ({
      loc: `${PUBLIC_SITEMAP_BASE_URL}/?pack=${packId}`,
      changefreq: 'weekly',
      priority: '0.8',
    })),
  ];

  const urlsXml = entries
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <changefreq>${entry.changefreq}</changefreq>\n    <priority>${entry.priority}</priority>\n  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>\n`;
}

function buildPublicRobotsTxt(): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    '',
    `Sitemap: ${PUBLIC_SITEMAP_BASE_URL}/sitemap.xml`,
    '',
  ].join('\n');
}

app.get('/sitemap.xml', (_req: Request, res: Response) => {
  res
    .status(200)
    .set({
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    })
    .send(buildPublicSitemapXml());
});

app.get('/robots.txt', (_req: Request, res: Response) => {
  res
    .status(200)
    .set({
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600',
    })
    .send(buildPublicRobotsTxt());
});

// -----------------------------------------------------------------------------
// Vite Dev / Static Production Handler
// -----------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  // Durable persistence: hydrate Autopilot config/runs, shared-media manifest,
  // posting locks, schedules, AI usage/costs, free-trial usage, Stripe passes
  // and Founding Creator claims from R2 before serving, so a redeploy with
  // empty local data/ restores state instead of wiping it. Each init also
  // seeds R2 from a pre-existing local file on first migration.
  await Promise.allSettled([
    initAutopilotDailyStore(),
    initSharedMediaManifestStore(),
    initPostingIdempotencyStore(),
    initAutopilotSchedulerStore(),
    initAiUsageStores(),
    initFreeTrialStore(),
    initStripePassStore(),
    initFoundingCreatorStore(),
    initPurchaseFunnelStore(),
    initGrowthCreditsStore(),
  ]);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
        watch: {
          ignored: [
            '**/data/**',
            '**/public/assets/aistudio/**',
            '**/tmp/**',
            '**/renders/**',
          ],
        },
      },
      appType: 'spa',
    });

    // HMR/WebSockets are disabled in this preview runtime; serve a clean zero-WebSocket
    // /@vite/client shim so CSS & React modules load normally with zero WebSocket console errors.
    app.get('/@vite/client', (_req: Request, res: Response) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  }
  style.textContent = content;
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    // Self-destroying dev SW on BOTH /dev-sw.js and /sw.js so any browser that
    // previously installed vite-plugin-pwa's service worker automatically unregisters
    // it, clears stale precached index.html, and reloads with fresh dev assets.
    app.get(['/dev-sw.js', '/sw.js'], (_req: Request, res: Response) => {
      res
        .status(200)
        .set({
          'Content-Type': 'application/javascript; charset=utf-8',
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        })
        .send(`
self.addEventListener('install', () => {
  self.skipWaiting();
});
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch {}
    try {
      await self.registration.unregister();
    } catch {}
    try {
      const clients = await self.clients.matchAll({ type: 'window' });
      for (const client of clients) {
        client.navigate(client.url);
      }
    } catch {}
  })());
});
`);
    });

    // Prevent stale browser/proxy caching of dev HTML entry points
    app.use((req: Request, res: Response, next) => {
      if (req.method === 'GET' && (req.path === '/' || req.path.endsWith('.html'))) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
      }
      next();
    });

    app.get(['/hook-generator', '/hook-generator/'], async (req: Request, res: Response, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const seoHtml = injectHookGeneratorSeoHtml(rawHtml);
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.get(['/privacy', '/privacy/'], async (req: Request, res: Response, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const seoHtml = injectLegalSeoHtml(rawHtml, 'privacy');
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.get(['/terms', '/terms/'], async (req: Request, res: Response, next) => {
      try {
        const indexPath = path.resolve(__dirname, 'index.html');
        const rawHtml = fs.readFileSync(indexPath, 'utf-8');
        const seoHtml = injectLegalSeoHtml(rawHtml, 'terms');
        const transformed = await vite.transformIndexHtml(req.originalUrl, seoHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(transformed);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.get(['/hook-generator', '/hook-generator/'], (_req: Request, res: Response) => {
      const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
        const seoHtml = injectHookGeneratorSeoHtml(rawHtml);
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(seoHtml);
      } catch {
        res.sendFile(distIndexPath);
      }
    });

    app.get(['/privacy', '/privacy/'], (_req: Request, res: Response) => {
      const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
        const seoHtml = injectLegalSeoHtml(rawHtml, 'privacy');
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(seoHtml);
      } catch {
        res.sendFile(distIndexPath);
      }
    });

    app.get(['/terms', '/terms/'], (_req: Request, res: Response) => {
      const distIndexPath = path.resolve(__dirname, 'dist', 'index.html');
      try {
        const rawHtml = fs.readFileSync(distIndexPath, 'utf-8');
        const seoHtml = injectLegalSeoHtml(rawHtml, 'terms');
        res.status(200).set({ 'Content-Type': 'text/html; charset=utf-8' }).send(seoHtml);
      } catch {
        res.sendFile(distIndexPath);
      }
    });

    app.use(
      '/assets',
      express.static(path.resolve(__dirname, 'dist', 'assets'), {
        maxAge: '365d',
        immutable: true,
        etag: true,
      })
    );
    app.use(
      express.static(path.resolve(__dirname, 'dist'), {
        maxAge: '1h',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache, must-revalidate');
          }
        },
      })
    );
    app.get('*', (req: Request, res: Response, next) => {
      const p = req.path.toLowerCase();
      if (p.startsWith('/api/')) {
        return res.status(404).json({ ok: false, error: 'API route not found' });
      }
      if (
        p.startsWith('/assets/') ||
        /\.(?:jpg|jpeg|png|webp|gif|svg|ico|mp4|webm|mov|mp3|wav|js|mjs|css|woff|woff2|ttf|map|json)$/i.test(
          p
        )
      ) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(404).type('text/plain').send('Not found');
      }
      if (p === '/sitemap.xml' || p === '/robots.txt') {
        return next();
      }
      res.setHeader('Cache-Control', 'no-cache, must-revalidate');
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  const httpServer = app.listen(port, '0.0.0.0', () => {
    console.log(`LoopReel Video Rendering Engine listening on http://0.0.0.0:${port}`);
    startAutopilotBackgroundScheduler();
  });

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    console.error('[Server] HTTP server error:', err.message);
    if (err.code === 'EADDRINUSE') {
      process.exit(1);
    }
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled promise rejection:', reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception:', err);
});

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
