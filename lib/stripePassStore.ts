import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';

export const SINGLE_AI_VIDEO_PASS_AMOUNT_CENTS = 999;
export const SINGLE_AI_VIDEO_PASS_CURRENCY = 'usd';
export const SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE = 'single_ai_video_pass';
export const SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC = 40;
const STALE_RESERVATION_TTL_MS = 15 * 60 * 1000;
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export type VideoPassStatus = 'available' | 'reserved' | 'consumed';

export interface VideoPassRecord {
  passId: string;
  userId: string;
  productType: typeof SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE;
  stripeSessionId: string;
  stripePaymentIntentId?: string;
  amountTotalCents: number;
  currency: string;
  status: VideoPassStatus;
  maxDurationSec: number;
  grantedAtIso: string;
  reservedAtIso?: string;
  reservedProjectId?: string;
  succeededSceneCount: number;
  consumedAtIso?: string;
  consumedProjectId?: string;
  lastEventId?: string;
  updatedAtIso?: string;
}

export interface SanitizedVideoPass {
  passId: string;
  userId: string;
  productType: typeof SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE;
  stripeSessionId: string;
  amountTotalCents: number;
  currency: string;
  status: VideoPassStatus;
  maxDurationSec: number;
  grantedAtIso: string;
  consumedAtIso?: string;
  consumedProjectId?: string;
  reservedProjectId?: string;
  succeededSceneCount: number;
}

export interface UserPassSummary {
  availableCount: number;
  reservedCount: number;
  consumedCount: number;
  passes: SanitizedVideoPass[];
}

export interface PassStoreData {
  version: 1;
  passes: Record<string, VideoPassRecord>;
  bySessionId: Record<string, string>;
  byPaymentIntentId: Record<string, string>;
}

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'ai-video-passes.json');

function createEmptyStore(): PassStoreData {
  return {
    version: 1,
    passes: {},
    bySessionId: {},
    byPaymentIntentId: {},
  };
}

function getStorePath(): string {
  const custom = process.env.STRIPE_PASS_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function passTimeMs(record: VideoPassRecord): number {
  const ms = Date.parse(
    record.updatedAtIso || record.consumedAtIso || record.reservedAtIso || record.grantedAtIso || ''
  );
  return Number.isFinite(ms) ? ms : 0;
}

function rebuildPassIndexes(store: PassStoreData): PassStoreData {
  const bySessionId: Record<string, string> = {};
  const byPaymentIntentId: Record<string, string> = {};
  for (const pass of Object.values(store.passes)) {
    if (pass.stripeSessionId) bySessionId[pass.stripeSessionId] = pass.passId;
    if (pass.stripePaymentIntentId) byPaymentIntentId[pass.stripePaymentIntentId] = pass.passId;
  }
  return { version: 1, passes: store.passes, bySessionId, byPaymentIntentId };
}

export function normalizePassStore(raw: unknown): PassStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<PassStoreData>;
  const passes: Record<string, VideoPassRecord> = {};
  if (parsed.passes && typeof parsed.passes === 'object') {
    for (const [passId, pass] of Object.entries(parsed.passes)) {
      if (!pass || typeof pass !== 'object') continue;
      if (pass.status !== 'available' && pass.status !== 'reserved' && pass.status !== 'consumed') {
        continue;
      }
      const id = pass.passId || passId;
      passes[id] = {
        ...pass,
        passId: id,
        succeededSceneCount: Math.max(0, Number(pass.succeededSceneCount) || 0),
      };
    }
  }
  return rebuildPassIndexes({
    version: 1,
    passes,
    bySessionId: {},
    byPaymentIntentId: {},
  });
}

function mergePassRecord(a: VideoPassRecord, b: VideoPassRecord): VideoPassRecord {
  const succeededSceneCount = Math.max(a.succeededSceneCount || 0, b.succeededSceneCount || 0);
  // Consumed is terminal and must never regress to available/reserved, even
  // if a stale instance later saves an older copy with a newer wall clock.
  if (a.status === 'consumed' || b.status === 'consumed') {
    const consumed = [a, b].filter((r) => r.status === 'consumed');
    consumed.sort((x, y) => passTimeMs(x) - passTimeMs(y));
    const first = consumed[0];
    const other = first === a ? b : a;
    return {
      ...other,
      ...first,
      status: 'consumed',
      succeededSceneCount,
      stripePaymentIntentId: first.stripePaymentIntentId || other.stripePaymentIntentId,
      consumedProjectId: first.consumedProjectId || other.consumedProjectId,
      reservedAtIso: undefined,
      reservedProjectId: undefined,
      updatedAtIso: first.updatedAtIso || first.consumedAtIso,
    };
  }
  const newer = passTimeMs(b) > passTimeMs(a) ? b : a;
  const older = newer === b ? a : b;
  const sameReservation =
    a.status === 'reserved' &&
    b.status === 'reserved' &&
    a.reservedProjectId === b.reservedProjectId &&
    a.reservedAtIso === b.reservedAtIso;
  return {
    ...older,
    ...newer,
    // Scene count belongs to one reservation: a fresh reservation/restore
    // (newer record) starts at its own count, never inheriting a stale
    // reservation's delivered clips. Same reservation only grows.
    succeededSceneCount: sameReservation
      ? succeededSceneCount
      : newer.succeededSceneCount || 0,
    stripePaymentIntentId: newer.stripePaymentIntentId || older.stripePaymentIntentId,
  };
}

/**
 * Union merge for durable persistence: every granted pass survives, consumed
 * never regresses, succeeded scene count only grows, and session/payment
 * indexes are rebuilt from records. Empty local + durable state restores
 * entitlements instead of losing paid passes on redeploy.
 */
export function mergePassStoreData(a: PassStoreData, b: PassStoreData): PassStoreData {
  const left = normalizePassStore(a);
  const right = normalizePassStore(b);
  const passes: Record<string, VideoPassRecord> = { ...left.passes };
  for (const [passId, pass] of Object.entries(right.passes)) {
    passes[passId] = passes[passId] ? mergePassRecord(passes[passId], pass) : pass;
  }
  // Same Stripe session/payment intent under different pass IDs (split-brain
  // grant) collapses to one entitlement, keeping the most advanced state.
  const byIdentity = new Map<string, VideoPassRecord>();
  for (const pass of Object.values(passes)) {
    const identity = pass.stripeSessionId
      ? `session:${pass.stripeSessionId}`
      : pass.stripePaymentIntentId
      ? `pi:${pass.stripePaymentIntentId}`
      : `pass:${pass.passId}`;
    const existing = byIdentity.get(identity);
    byIdentity.set(identity, existing ? mergePassRecord(existing, pass) : pass);
  }
  const deduped: Record<string, VideoPassRecord> = {};
  for (const pass of byIdentity.values()) deduped[pass.passId] = pass;
  return rebuildPassIndexes({
    version: 1,
    passes: deduped,
    bySessionId: {},
    byPaymentIntentId: {},
  });
}

const durableStore = new DurableJsonStore<PassStoreData>({
  stateName: 'stripe-video-passes',
  localPath: getStorePath,
  empty: createEmptyStore,
  normalize: normalizePassStore,
  merge: mergePassStoreData,
  isEmpty: (d) => Object.keys(d.passes).length === 0,
});

/** Hydrate from R2 before serving; seed R2 from a pre-existing local file. */
export async function initStripePassStore(): Promise<void> {
  await durableStore.init();
  const current = durableStore.load();
  if (Object.keys(current.passes).length > 0) {
    durableStore.save(current);
    await durableStore.flushNow();
  }
}

export async function refreshStripePassStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushStripePassStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): PassStoreData {
  return durableStore.load();
}

function saveStore(store: PassStoreData): void {
  durableStore.save(store);
  // Critical entitlement write: write through immediately, not just debounced.
  void durableStore.flushNow();
}

function sanitizePass(record: VideoPassRecord): SanitizedVideoPass {
  return {
    passId: record.passId,
    userId: record.userId,
    productType: record.productType,
    stripeSessionId: record.stripeSessionId,
    amountTotalCents: record.amountTotalCents,
    currency: record.currency,
    status: record.status,
    maxDurationSec: record.maxDurationSec,
    grantedAtIso: record.grantedAtIso,
    consumedAtIso: record.consumedAtIso,
    consumedProjectId: record.consumedProjectId,
    reservedProjectId: record.reservedProjectId,
    succeededSceneCount: record.succeededSceneCount,
  };
}

function normalizeProjectId(raw?: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `proj_${Date.now().toString(36)}`;
}

function reapStaleReservations(store: PassStoreData): boolean {
  const now = Date.now();
  let changed = false;
  for (const pass of Object.values(store.passes)) {
    if (pass.status !== 'reserved') continue;
    const reservedMs = pass.reservedAtIso ? Date.parse(pass.reservedAtIso) : 0;
    if (!Number.isFinite(reservedMs) || now - reservedMs < STALE_RESERVATION_TTL_MS) continue;

    if (pass.succeededSceneCount > 0) {
      // At least one true-animation clip was already delivered; lock permanently
      pass.status = 'consumed';
      pass.consumedAtIso = new Date().toISOString();
      pass.updatedAtIso = pass.consumedAtIso;
      pass.consumedProjectId = pass.reservedProjectId || pass.consumedProjectId;
      delete pass.reservedAtIso;
      delete pass.reservedProjectId;
    } else {
      // Zero clips succeeded before timing out; safely restore pass to user
      pass.status = 'available';
      delete pass.reservedAtIso;
      delete pass.reservedProjectId;
      pass.updatedAtIso = new Date().toISOString();
    }
    changed = true;
  }
  return changed;
}

/**
 * Verifies Stripe's `Stripe-Signature` header against the exact raw request body
 * using HMAC-SHA256 and constant-time comparison with replay timestamp tolerance.
 */
export function verifyStripeWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined,
  webhookSecret: string,
  toleranceSec = 300
): { valid: boolean; reason?: string } {
  if (!webhookSecret || !webhookSecret.trim()) {
    return { valid: false, reason: 'Webhook secret not configured.' };
  }
  if (!signatureHeader || typeof signatureHeader !== 'string') {
    return { valid: false, reason: 'Missing Stripe-Signature header.' };
  }

  let timestamp = '';
  const signatures: string[] = [];

  for (const part of signatureHeader.split(',')) {
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) continue;
    const key = part.slice(0, eqIdx).trim();
    const val = part.slice(eqIdx + 1).trim();
    if (key === 't') {
      timestamp = val;
    } else if (key === 'v1' && val) {
      signatures.push(val);
    }
  }

  if (!timestamp || !/^\d+$/.test(timestamp) || signatures.length === 0) {
    return { valid: false, reason: 'Malformed Stripe-Signature header.' };
  }

  const tsSec = Number(timestamp);
  const nowSec = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(tsSec) || Math.abs(nowSec - tsSec) > toleranceSec) {
    return { valid: false, reason: 'Webhook signature timestamp outside tolerance.' };
  }

  const signedPayload = Buffer.concat([Buffer.from(`${timestamp}.`, 'utf-8'), rawBody]);
  const expectedHex = crypto
    .createHmac('sha256', webhookSecret.trim())
    .update(signedPayload)
    .digest('hex');
  const expectedBuf = Buffer.from(expectedHex, 'hex');

  for (const sigHex of signatures) {
    if (!/^[a-fA-F0-9]+$/.test(sigHex)) continue;
    const sigBuf = Buffer.from(sigHex, 'hex');
    if (sigBuf.length === expectedBuf.length && crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      return { valid: true };
    }
  }

  return { valid: false, reason: 'Webhook signature verification failed.' };
}

export interface StripeCheckoutSessionLike {
  id?: string;
  mode?: string;
  payment_status?: string;
  status?: string;
  amount_total?: number | null;
  currency?: string | null;
  payment_intent?: string | { id?: string } | null;
  client_reference_id?: string | null;
  metadata?: Record<string, string | undefined> | null;
}

export function derivePassIdFromSession(sessionId: string): string {
  const hash = crypto.createHash('sha256').update(sessionId).digest('hex').slice(0, 20);
  return `pass_${hash}`;
}

/**
 * Idempotently grants exactly one $9.99 Single True AI Video Pass from a verified
 * paid Stripe Checkout Session. Duplicate webhooks or verification retries with
 * the same session ID or payment_intent ID return `{ granted: false, duplicate: true }`.
 */
export function grantPassFromCheckoutSession(
  session: StripeCheckoutSessionLike,
  eventId?: string
): {
  granted: boolean;
  duplicate: boolean;
  reason?: string;
  pass?: SanitizedVideoPass;
} {
  const sessionId = typeof session?.id === 'string' ? session.id.trim() : '';
  if (!sessionId || sessionId.length > 200) {
    return { granted: false, duplicate: false, reason: 'Missing valid Stripe session id.' };
  }

  const productType = session?.metadata?.product_type || '';
  if (productType !== SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE) {
    return { granted: false, duplicate: false, reason: 'Session is not for single_ai_video_pass.' };
  }

  if (session?.mode !== 'payment') {
    return { granted: false, duplicate: false, reason: 'Checkout mode is not one-time payment.' };
  }

  if (session?.payment_status !== 'paid') {
    return { granted: false, duplicate: false, reason: 'Payment has not completed yet.' };
  }

  const currency = typeof session?.currency === 'string' ? session.currency.toLowerCase() : '';
  const amountTotal = typeof session?.amount_total === 'number' ? session.amount_total : -1;
  if (currency !== SINGLE_AI_VIDEO_PASS_CURRENCY || amountTotal !== SINGLE_AI_VIDEO_PASS_AMOUNT_CENTS) {
    return {
      granted: false,
      duplicate: false,
      reason: 'Amount or currency does not match $9.99 USD pass.',
    };
  }

  const rawUid =
    typeof session?.metadata?.firebase_uid === 'string' && session.metadata.firebase_uid.trim()
      ? session.metadata.firebase_uid.trim()
      : typeof session?.client_reference_id === 'string'
      ? session.client_reference_id.trim()
      : '';

  if (!SAFE_ID_PATTERN.test(rawUid)) {
    return { granted: false, duplicate: false, reason: 'Missing valid firebase_uid on session.' };
  }

  const paymentIntentId =
    typeof session?.payment_intent === 'string'
      ? session.payment_intent.trim()
      : typeof session?.payment_intent?.id === 'string'
      ? session.payment_intent.id.trim()
      : '';

  const store = loadStore();

  const existingBySession = store.bySessionId[sessionId];
  if (existingBySession && store.passes[existingBySession]) {
    return {
      granted: false,
      duplicate: true,
      pass: sanitizePass(store.passes[existingBySession]),
    };
  }

  if (paymentIntentId) {
    const existingByPi = store.byPaymentIntentId[paymentIntentId];
    if (existingByPi && store.passes[existingByPi]) {
      return {
        granted: false,
        duplicate: true,
        pass: sanitizePass(store.passes[existingByPi]),
      };
    }
  }

  const passId = derivePassIdFromSession(sessionId);
  if (store.passes[passId]) {
    return {
      granted: false,
      duplicate: true,
      pass: sanitizePass(store.passes[passId]),
    };
  }

  const record: VideoPassRecord = {
    passId,
    userId: rawUid,
    productType: SINGLE_AI_VIDEO_PASS_PRODUCT_TYPE,
    stripeSessionId: sessionId,
    stripePaymentIntentId: paymentIntentId || undefined,
    amountTotalCents: amountTotal,
    currency,
    status: 'available',
    maxDurationSec: SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC,
    grantedAtIso: new Date().toISOString(),
    succeededSceneCount: 0,
    lastEventId: typeof eventId === 'string' ? eventId.slice(0, 128) : undefined,
    updatedAtIso: new Date().toISOString(),
  };

  store.passes[passId] = record;
  store.bySessionId[sessionId] = passId;
  if (paymentIntentId) {
    store.byPaymentIntentId[paymentIntentId] = passId;
  }
  saveStore(store);

  return {
    granted: true,
    duplicate: false,
    pass: sanitizePass(record),
  };
}

export function getUserPassSummary(userId: string): UserPassSummary {
  const store = loadStore();
  if (reapStaleReservations(store)) {
    saveStore(store);
  }

  const userPasses = Object.values(store.passes)
    .filter((p) => p.userId === userId)
    .sort((a, b) => Date.parse(b.grantedAtIso) - Date.parse(a.grantedAtIso));

  let availableCount = 0;
  let reservedCount = 0;
  let consumedCount = 0;
  for (const p of userPasses) {
    if (p.status === 'available') availableCount++;
    else if (p.status === 'reserved') reservedCount++;
    else if (p.status === 'consumed') consumedCount++;
  }

  return {
    availableCount,
    reservedCount,
    consumedCount,
    passes: userPasses.map(sanitizePass),
  };
}

/**
 * Reserves one pass entitlement for a single True AI Video project (up to 40 seconds).
 * Multiple true-animation scenes within the SAME active reserved project share
 * that pass at 0 credits; consumed passes can never be reused.
 */
export function reservePassForVideo(params: {
  userId: string;
  projectId: string;
  durationSec?: number;
  passId?: string;
}): {
  ok: boolean;
  error?: string;
  pass?: SanitizedVideoPass;
  alreadyReservedForProject?: boolean;
} {
  const durationSec = Number(params.durationSec || 0);
  if (durationSec > SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC + 0.5) {
    return {
      ok: false,
      error: `Single Pass covers a True AI Video up to ${SINGLE_AI_VIDEO_PASS_MAX_DURATION_SEC} seconds ($9.99).`,
    };
  }

  const projectId = normalizeProjectId(params.projectId);
  const store = loadStore();
  const reaped = reapStaleReservations(store);

  // If a specific passId was requested, verify ownership and status strictly
  if (params.passId) {
    const target = store.passes[params.passId];
    if (!target || target.userId !== params.userId) {
      if (reaped) saveStore(store);
      return { ok: false, error: 'Video pass not found for this account.' };
    }
    if (target.status === 'consumed') {
      if (reaped) saveStore(store);
      return { ok: false, error: 'This video pass has already been used and cannot be reused.' };
    }
    if (target.status === 'reserved') {
      if (target.reservedProjectId === projectId) {
        if (reaped) saveStore(store);
        return {
          ok: true,
          pass: sanitizePass(target),
          alreadyReservedForProject: true,
        };
      }
      if (reaped) saveStore(store);
      return { ok: false, error: 'This video pass is already reserved for another video.' };
    }
    target.status = 'reserved';
    target.reservedAtIso = new Date().toISOString();
    target.reservedProjectId = projectId;
    target.succeededSceneCount = 0;
    target.updatedAtIso = target.reservedAtIso;
    saveStore(store);
    return { ok: true, pass: sanitizePass(target), alreadyReservedForProject: false };
  }

  // Reuse an active reservation bound to this exact project
  const existingForProject = Object.values(store.passes).find(
    (p) =>
      p.userId === params.userId &&
      p.status === 'reserved' &&
      p.reservedProjectId === projectId
  );
  if (existingForProject) {
    if (reaped) saveStore(store);
    return {
      ok: true,
      pass: sanitizePass(existingForProject),
      alreadyReservedForProject: true,
    };
  }

  // Find oldest available pass for user
  const availablePass = Object.values(store.passes)
    .filter((p) => p.userId === params.userId && p.status === 'available')
    .sort((a, b) => Date.parse(a.grantedAtIso) - Date.parse(b.grantedAtIso))[0];

  if (!availablePass) {
    if (reaped) saveStore(store);
    return {
      ok: false,
      error: 'No available Single True AI Video Pass found for this account.',
    };
  }

  availablePass.status = 'reserved';
  availablePass.reservedAtIso = new Date().toISOString();
  availablePass.reservedProjectId = projectId;
  availablePass.succeededSceneCount = 0;
  availablePass.updatedAtIso = availablePass.reservedAtIso;
  saveStore(store);

  return { ok: true, pass: sanitizePass(availablePass), alreadyReservedForProject: false };
}

/**
 * Records that a real true-animation clip succeeded under this reserved pass.
 * Once succeededSceneCount >= 1, failure rollback can no longer restore the pass.
 */
export function markPassSceneSucceeded(params: {
  userId: string;
  passId: string;
  projectId: string;
}): SanitizedVideoPass | null {
  const projectId = normalizeProjectId(params.projectId);
  const store = loadStore();
  const target = store.passes[params.passId];
  if (!target || target.userId !== params.userId) return null;
  if (target.status !== 'reserved') return null;
  if (target.reservedProjectId && target.reservedProjectId !== projectId) return null;

  target.succeededSceneCount = (target.succeededSceneCount || 0) + 1;
  target.updatedAtIso = new Date().toISOString();
  saveStore(store);
  return sanitizePass(target);
}

/**
 * Finalizes a reserved pass as permanently `consumed` if at least one true-animation
 * clip succeeded; otherwise restores it cleanly back to `available`.
 */
export function finalizePassOutcome(params: {
  userId: string;
  passId: string;
  projectId?: string;
}): {
  ok: boolean;
  action: 'consumed' | 'restored' | 'already_consumed' | 'not_found';
  pass?: SanitizedVideoPass;
} {
  const store = loadStore();
  const target = store.passes[params.passId];
  if (!target || target.userId !== params.userId) {
    return { ok: false, action: 'not_found' };
  }
  if (target.status === 'consumed') {
    return { ok: true, action: 'already_consumed', pass: sanitizePass(target) };
  }
  if (params.projectId && target.reservedProjectId) {
    const reqProject = normalizeProjectId(params.projectId);
    if (target.reservedProjectId !== reqProject) {
      return { ok: false, action: 'not_found' };
    }
  }

  if (target.succeededSceneCount > 0) {
    target.status = 'consumed';
    target.consumedAtIso = new Date().toISOString();
    target.updatedAtIso = target.consumedAtIso;
    target.consumedProjectId = target.reservedProjectId || normalizeProjectId(params.projectId);
    delete target.reservedAtIso;
    delete target.reservedProjectId;
    saveStore(store);
    return { ok: true, action: 'consumed', pass: sanitizePass(target) };
  }

  // Zero clips succeeded — restore the pass safely
  target.status = 'available';
  delete target.reservedAtIso;
  delete target.reservedProjectId;
  target.succeededSceneCount = 0;
  target.updatedAtIso = new Date().toISOString();
  saveStore(store);
  return { ok: true, action: 'restored', pass: sanitizePass(target) };
}
