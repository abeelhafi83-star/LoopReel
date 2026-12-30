import { calculateAiUsageCostUsd } from '../src/config/aiPricing.ts';

/**
 * Hard daily spend cap ($7.00/day) across ALL Owner, QA, and Cron/Autopilot
 * True AI Video (Veo / gemini-omni-1.2-flash) calls combined.
 */
export const MAX_DAILY_OWNER_QA_TRUE_AI_USD = 7.0;

/**
 * Zero automatic retries on True AI Video calls — single attempt only so a
 * transient failure can never double-charge $12+.
 */
export const TRUE_AI_MAX_RETRIES = 0;

/**
 * Paid credit requirement per True AI Video scene for non-owner real users
 * (when not using a verified Single True AI Video Pass).
 */
export const TRUE_AI_CREDITS_PER_SCENE = 25;

export const OWNER_QA_TRUE_AI_CAP_MESSAGE =
  'Daily Owner/QA True AI cap ($7.00) reached. Try again tomorrow or use standard Image+Motion scenes.';

export const REAL_USER_TRUE_AI_PAID_ONLY_MESSAGE =
  'True AI Video requires a verified Single True AI Video Pass ($9.99) or an active paid plan with at least 25 credits/scene (0 free True AI renders).';

export const DAILY_GEMINI_ALERT_THRESHOLDS = {
  warningUsd: 5.0,
  ownerQaCapUsd: MAX_DAILY_OWNER_QA_TRUE_AI_USD,
  criticalUsd: 10.0,
} as const;

export const OWNER_ADMIN_EMAIL_LOWER = 'abeelhafi83@gmail.com';

export type SpendActorCategory = 'owner_qa' | 'real_user';

export interface SpendActorClassificationContext {
  /** Known owner Firebase UIDs (e.g. from users collection / auth.currentUser). */
  ownerUids?: ReadonlySet<string> | readonly string[] | null;
  /** Known owner emails or display names (case-insensitive). */
  ownerNames?: ReadonlySet<string> | readonly string[] | null;
  /** Known verified non-owner user UIDs (`isOwner === false`). */
  verifiedRealUserUids?: ReadonlySet<string> | readonly string[] | null;
}

export interface SpendActorClassificationInput extends SpendActorClassificationContext {
  userId?: string | null;
  userLabel?: string | null;
  email?: string | null;
  projectId?: string | null;
  source?: string | null;
  automationSource?: string | null;
  actorCategory?: SpendActorCategory | null;
  isOwner?: boolean;
  isQa?: boolean;
}

const QA_OR_SYSTEM_MARKER_RE =
  /(?:^|[\s._:/-])(muse_qa|lr_qa|qa_test|qa-test|qa_bot|qa_runner|qa_user|qa_guest|qa_session|owner_qa|test_user|test-user|smoke_test|e2e|playwright|puppeteer|autopilot|scheduler|cron|system|studio_preview|apex_cinema|lane_a|lane_b|lane_d)(?:$|[\s._:/-])/i;

const NON_VERIFIED_OR_SYSTEM_UIDS = new Set([
  '',
  'owner',
  'admin',
  'cron',
  'autopilot',
  'system',
  'scheduler',
  'qa',
  'test',
  'tester',
  'dev',
  'local',
  'preview',
  'studio_preview',
  'guest',
  'anonymous',
  'unknown',
  'unauthenticated',
]);

const NON_REAL_UID_PREFIXES = [
  'owner_',
  'owner-',
  'qa_',
  'qa-',
  'test_',
  'test-',
  'cron_',
  'cron-',
  'auto_',
  'auto-',
  'autopilot_',
  'system_',
  'dev_',
  'sim_',
  'mock_',
  'guest_',
  'anon_',
];

const AUTOMATED_PROJECT_PREFIXES = [
  'ap_',
  'auto_',
  'vault_',
  'cron_',
  'lane_',
  'apex_',
  'qa_',
  'test_',
  'owner_',
];

function collectionHas(
  col: ReadonlySet<string> | readonly string[] | null | undefined,
  value: string,
  caseInsensitive = false
): boolean {
  if (!col || !value) return false;
  const target = caseInsensitive ? value.toLowerCase() : value;
  if (col instanceof Set) {
    if (col.has(target)) return true;
    if (caseInsensitive) {
      for (const item of col) {
        if (String(item).trim().toLowerCase() === target) return true;
      }
    }
    return false;
  }
  if (Array.isArray(col)) {
    for (const item of col) {
      const normalized = caseInsensitive
        ? String(item).trim().toLowerCase()
        : String(item).trim();
      if (normalized === target) return true;
    }
  }
  return false;
}

function collectionSize(col: ReadonlySet<string> | readonly string[] | null | undefined): number {
  if (!col) return 0;
  return 'size' in col ? col.size : col.length;
}

/**
 * Classifies whether a Gemini API usage event or exported video belongs to
 * Owner / QA / Cron spend (`true`) vs. verified Real Users spend (`false`).
 *
 * Rows are classified under Real Users ONLY when they come from verified
 * non-owner user accounts (`isOwner === false` and not a QA/test/cron/system/guest run).
 * Historical records are always re-evaluated (never blindly trusting a stale `'real_user'` tag).
 */
export function isOwnerOrQaUsageActor(input: SpendActorClassificationInput): boolean {
  if (input.actorCategory === 'owner_qa') return true;
  if (input.isOwner === true || input.isQa === true) return true;

  const rawUid = String(input.userId || '').trim();
  const uidLower = rawUid.toLowerCase();

  // Unverified / guest / empty / system / owner / cron / QA UIDs are NEVER Real Users
  if (NON_VERIFIED_OR_SYSTEM_UIDS.has(uidLower)) {
    return true;
  }
  if (NON_REAL_UID_PREFIXES.some((prefix) => uidLower.startsWith(prefix))) {
    return true;
  }

  // Known Owner Firebase UIDs (reclassifies historical events logged under owner's raw UID)
  if (collectionHas(input.ownerUids, rawUid, false) || collectionHas(input.ownerUids, uidLower, true)) {
    return true;
  }

  const label = String(input.userLabel || '').trim().toLowerCase();
  const email = String(input.email || '').trim().toLowerCase();
  if (
    label === OWNER_ADMIN_EMAIL_LOWER ||
    email === OWNER_ADMIN_EMAIL_LOWER ||
    label.includes(OWNER_ADMIN_EMAIL_LOWER) ||
    email.includes(OWNER_ADMIN_EMAIL_LOWER)
  ) {
    return true;
  }
  if (
    (label && collectionHas(input.ownerNames, label, true)) ||
    (email && collectionHas(input.ownerNames, email, true))
  ) {
    return true;
  }

  if (
    QA_OR_SYSTEM_MARKER_RE.test(uidLower) ||
    QA_OR_SYSTEM_MARKER_RE.test(label) ||
    QA_OR_SYSTEM_MARKER_RE.test(email)
  ) {
    return true;
  }

  const src = String(input.source || '').trim().toLowerCase();
  if (src === 'autopilot' || src === 'cron' || src === 'scheduled' || src === 'studio_preview') {
    return true;
  }

  const autoSrc = String(input.automationSource || '').trim().toLowerCase();
  if (autoSrc === 'cron' || autoSrc === 'scheduled' || autoSrc === 'autopilot') {
    return true;
  }

  const pid = String(input.projectId || '').trim().toLowerCase();
  if (
    AUTOMATED_PROJECT_PREFIXES.some((prefix) => pid.startsWith(prefix)) ||
    QA_OR_SYSTEM_MARKER_RE.test(pid)
  ) {
    return true;
  }

  // If the caller supplied the verified non-owner user UID directory, require membership
  // unless the UID looks like a genuine Firebase Auth UID that wasn't in ownerUids.
  if (collectionSize(input.verifiedRealUserUids) > 0) {
    if (collectionHas(input.verifiedRealUserUids, rawUid, false)) {
      return false;
    }
    // Not in verified non-owner users directory: treat non-Firebase-UID strings as owner/QA/test
    const looksLikeFirebaseUid = /^[A-Za-z0-9]{20,40}$/.test(rawUid);
    if (!looksLikeFirebaseUid) {
      return true;
    }
  }

  return false;
}

export function classifySpendActorCategory(
  input: SpendActorClassificationInput
): SpendActorCategory {
  return isOwnerOrQaUsageActor(input) ? 'owner_qa' : 'real_user';
}

export function estimateTrueAiClipUsd(
  durationSec: number,
  model = 'gemini-omni-1.2-flash'
): number {
  const clamped = Math.max(3, Math.min(15, Math.round(Number(durationSec) || 8)));
  return Number(
    calculateAiUsageCostUsd({
      model,
      featureType: 'true_animation',
      usage: { videoSeconds: clamped },
    }).toFixed(6)
  );
}

export interface OwnerQaDailyCapEvaluation {
  allowed: boolean;
  spentTodayUsd: number;
  projectedCallUsd: number;
  projectedTotalUsd: number;
  capUsd: number;
  remainingUsd: number;
  error?: string;
}

/**
 * Strictly enforces the $7.00 daily Owner/QA True AI spend cap BEFORE any
 * True AI Video (Veo / gemini-omni-1.2-flash) API call is dispatched.
 */
export function evaluateOwnerQaDailyTrueAiCap(params: {
  spentTodayUsd: number;
  projectedCallUsd: number;
  capUsd?: number;
}): OwnerQaDailyCapEvaluation {
  const capUsd =
    typeof params.capUsd === 'number' && Number.isFinite(params.capUsd) && params.capUsd > 0
      ? Math.min(MAX_DAILY_OWNER_QA_TRUE_AI_USD, Number(params.capUsd.toFixed(2)))
      : MAX_DAILY_OWNER_QA_TRUE_AI_USD;
  const spentTodayUsd = Math.max(0, Number(Number(params.spentTodayUsd || 0).toFixed(4)));
  const projectedCallUsd = Math.max(0, Number(Number(params.projectedCallUsd || 0).toFixed(4)));
  const projectedTotalUsd = Number((spentTodayUsd + projectedCallUsd).toFixed(4));
  const remainingUsd = Math.max(0, Number((capUsd - spentTodayUsd).toFixed(4)));

  if (spentTodayUsd >= capUsd || projectedTotalUsd > capUsd + 0.0001) {
    return {
      allowed: false,
      spentTodayUsd,
      projectedCallUsd,
      projectedTotalUsd,
      capUsd,
      remainingUsd,
      error: OWNER_QA_TRUE_AI_CAP_MESSAGE,
    };
  }

  return {
    allowed: true,
    spentTodayUsd,
    projectedCallUsd,
    projectedTotalUsd,
    capUsd,
    remainingUsd,
  };
}

export interface RealUserTrueAiGateInput {
  isOwner: boolean;
  isAuthenticated: boolean;
  hasVerifiedVideoPass: boolean;
  hasVerifiedPaidPlan: boolean;
  paidCreditsRemaining: number;
  requiredCredits?: number;
}

export interface RealUserTrueAiGateResult {
  allowed: boolean;
  httpStatus: 200 | 401 | 402;
  entitlement: 'owner' | 'video_pass' | 'paid_credits' | 'blocked';
  error?: string;
}

/**
 * Strict server-side paid-only gate for non-owner / real users invoking True AI Video.
 * Guarantees 0 free True AI renders: requires either a verified Single True AI Video Pass
 * or a verified paid plan with sufficient paid credit balance (25 credits/scene).
 */
export function evaluateRealUserTrueAiGate(
  input: RealUserTrueAiGateInput
): RealUserTrueAiGateResult {
  if (input.isOwner) {
    return { allowed: true, httpStatus: 200, entitlement: 'owner' };
  }
  if (!input.isAuthenticated) {
    return {
      allowed: false,
      httpStatus: 401,
      entitlement: 'blocked',
      error:
        'Sign in required. True AI Video requires a verified Single True AI Video Pass ($9.99) or paid plan (25 credits/scene).',
    };
  }
  if (input.hasVerifiedVideoPass) {
    return { allowed: true, httpStatus: 200, entitlement: 'video_pass' };
  }
  const required = Math.max(1, Math.round(input.requiredCredits ?? TRUE_AI_CREDITS_PER_SCENE));
  const remaining = Number.isFinite(input.paidCreditsRemaining) ? input.paidCreditsRemaining : 0;
  if (input.hasVerifiedPaidPlan && remaining >= required) {
    return { allowed: true, httpStatus: 200, entitlement: 'paid_credits' };
  }
  return {
    allowed: false,
    httpStatus: 402,
    entitlement: 'blocked',
    error: REAL_USER_TRUE_AI_PAID_ONLY_MESSAGE,
  };
}

export type DailySpendAlertLevel = 'none' | 'warning' | 'cap_reached' | 'critical';

export interface DailyGeminiSpendAlertTier {
  tier: 'warning' | 'cap_reached' | 'critical';
  thresholdUsd: number;
  triggeredByBucket: string;
  title: string;
  detail: string;
}

export interface DailyGeminiSpendAlertState {
  level: DailySpendAlertLevel;
  totalDailyUsd: number;
  ownerQaTotalDailyUsd: number;
  ownerQaTrueAiDailyUsd: number;
  realUsersTotalDailyUsd: number;
  warningReached: boolean;
  ownerQaCapReached: boolean;
  criticalReached: boolean;
  activeTiers: DailyGeminiSpendAlertTier[];
}

function describeCombinedTriggerBucket(
  thresholdUsd: number,
  ownerQaTotalDailyUsd: number,
  realUsersTotalDailyUsd: number
): string {
  const ownerCrossed = ownerQaTotalDailyUsd >= thresholdUsd;
  const realCrossed = realUsersTotalDailyUsd >= thresholdUsd;
  if (ownerCrossed && realCrossed) {
    return `Owner / QA / Cron ($${ownerQaTotalDailyUsd.toFixed(2)}) & Real Users ($${realUsersTotalDailyUsd.toFixed(2)})`;
  }
  if (ownerCrossed) {
    return `Owner / QA / Cron ($${ownerQaTotalDailyUsd.toFixed(2)})`;
  }
  if (realCrossed) {
    return `Real Users ($${realUsersTotalDailyUsd.toFixed(2)})`;
  }
  return `Total Combined Spend (Owner/QA/Cron $${ownerQaTotalDailyUsd.toFixed(2)} + Real Users $${realUsersTotalDailyUsd.toFixed(2)})`;
}

/**
 * Computes tiered daily Gemini spend alert banners for the Owner Dashboard:
 * - `$5.00` Warning: triggered by Total Combined Daily Gemini spend >= $5.00 (labels triggering bucket).
 * - `$7.00` Cap Reached: triggered STRICTLY when Owner + QA + Cron True AI (`Veo`) spend >= $7.00
 *   (NEVER triggered by total combined spend, paid customer usage, or standard image renders).
 * - `$10.00` Critical: triggered by Total Combined Daily Gemini spend >= $10.00 (labels triggering bucket).
 */
export function evaluateDailyGeminiSpendAlerts(params: {
  totalDailyUsd: number;
  ownerQaTrueAiDailyUsd: number;
  ownerQaTotalDailyUsd?: number;
  realUsersTotalDailyUsd?: number;
}): DailyGeminiSpendAlertState {
  const totalDailyUsd = Math.max(0, Number(Number(params.totalDailyUsd || 0).toFixed(4)));
  const ownerQaTrueAiDailyUsd = Math.max(
    0,
    Number(Number(params.ownerQaTrueAiDailyUsd || 0).toFixed(4))
  );
  const ownerQaTotalDailyUsd = Math.max(
    ownerQaTrueAiDailyUsd,
    Number(Number(params.ownerQaTotalDailyUsd ?? ownerQaTrueAiDailyUsd).toFixed(4))
  );
  const realUsersTotalDailyUsd = Math.max(
    0,
    Number(
      Number(
        params.realUsersTotalDailyUsd ?? Math.max(0, totalDailyUsd - ownerQaTotalDailyUsd)
      ).toFixed(4)
    )
  );

  const warningReached = totalDailyUsd >= DAILY_GEMINI_ALERT_THRESHOLDS.warningUsd;
  // STRICTLY scoped to Owner + QA + Cron True AI (Veo) spend >= $7.00
  const ownerQaCapReached =
    ownerQaTrueAiDailyUsd >= DAILY_GEMINI_ALERT_THRESHOLDS.ownerQaCapUsd;
  const criticalReached = totalDailyUsd >= DAILY_GEMINI_ALERT_THRESHOLDS.criticalUsd;

  const activeTiers: DailyGeminiSpendAlertTier[] = [];

  if (criticalReached) {
    const bucket = describeCombinedTriggerBucket(
      DAILY_GEMINI_ALERT_THRESHOLDS.criticalUsd,
      ownerQaTotalDailyUsd,
      realUsersTotalDailyUsd
    );
    activeTiers.push({
      tier: 'critical',
      thresholdUsd: DAILY_GEMINI_ALERT_THRESHOLDS.criticalUsd,
      triggeredByBucket: bucket,
      title: 'Critical Daily Threshold ($10.00) Exceeded — Total Combined Spend',
      detail: `Triggered by ${bucket}. Total daily Gemini spend reached $${totalDailyUsd.toFixed(2)} (threshold: $10.00). Audit active renders immediately.`,
    });
  }

  if (ownerQaCapReached) {
    const bucket = `Owner / QA / Cron True AI (Veo) ($${ownerQaTrueAiDailyUsd.toFixed(2)})`;
    activeTiers.push({
      tier: 'cap_reached',
      thresholdUsd: DAILY_GEMINI_ALERT_THRESHOLDS.ownerQaCapUsd,
      triggeredByBucket: bucket,
      title: 'Owner / QA / Cron True AI Cap ($7.00) Reached',
      detail: `Triggered by ${bucket}. Owner / QA / Cron True AI (Veo) spend is $${ownerQaTrueAiDailyUsd.toFixed(2)} / $7.00 today — further Owner / QA / Cron True AI calls are hard-blocked until tomorrow.`,
    });
  }

  if (warningReached) {
    const bucket = describeCombinedTriggerBucket(
      DAILY_GEMINI_ALERT_THRESHOLDS.warningUsd,
      ownerQaTotalDailyUsd,
      realUsersTotalDailyUsd
    );
    activeTiers.push({
      tier: 'warning',
      thresholdUsd: DAILY_GEMINI_ALERT_THRESHOLDS.warningUsd,
      triggeredByBucket: bucket,
      title: 'Daily Gemini Spend Warning ($5.00) — Total Combined Spend',
      detail: `Triggered by ${bucket}. Total daily Gemini spend reached $${totalDailyUsd.toFixed(2)} (crossed $5.00 warning threshold).`,
    });
  }

  const level: DailySpendAlertLevel = criticalReached
    ? 'critical'
    : ownerQaCapReached
      ? 'cap_reached'
      : warningReached
        ? 'warning'
        : 'none';

  return {
    level,
    totalDailyUsd,
    ownerQaTotalDailyUsd,
    ownerQaTrueAiDailyUsd,
    realUsersTotalDailyUsd,
    warningReached,
    ownerQaCapReached,
    criticalReached,
    activeTiers,
  };
}
