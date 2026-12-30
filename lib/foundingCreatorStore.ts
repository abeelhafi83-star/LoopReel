import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';
import type { StripeCheckoutSessionLike } from './stripePassStore.ts';

export const FOUNDING_CREATOR_MAX_SPOTS = 100;
export const FOUNDING_CREATOR_PRODUCT_TYPE = 'founding_creator';
export const FOUNDING_CREATOR_PLAN_TIER = 'creator_daily';
export const FOUNDING_CREATOR_MONTHLY_CREDITS = 150;
export const FOUNDING_CREATOR_FIRST_MONTH_CENTS = 1449;
export const FOUNDING_CREATOR_RENEWAL_CENTS = 2899;
export const FOUNDING_CREATOR_DISCOUNT_CENTS =
  FOUNDING_CREATOR_RENEWAL_CENTS - FOUNDING_CREATOR_FIRST_MONTH_CENTS; // 1450 (50% off / $14.50 off once)
export const FOUNDING_CREATOR_COUPON_ID = 'loopreel_founding_creator_1450_off';
export const FOUNDING_CREATOR_PAYMENT_LINK_URL =
  'https://buy.stripe.com/fZu6oHal1dm62NF9oVeUU03?prefilled_promo_code=FOUNDING1449';
export const FOUNDING_CREATOR_DEFAULT_PRICE_ID = '';
export const FOUNDING_CREATOR_CURRENCY = 'usd';

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export interface FoundingCreatorClaimRecord {
  claimId: string;
  userId: string;
  productType: typeof FOUNDING_CREATOR_PRODUCT_TYPE;
  planTier: typeof FOUNDING_CREATOR_PLAN_TIER;
  monthlyCredits: number;
  stripeSessionId: string;
  stripeSubscriptionId?: string;
  amountTotalCents: number;
  currency: string;
  claimedAtIso: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  lastEventId?: string;
}

export interface FoundingCreatorPublicStatus {
  maxSpots: number;
  claimedSpots: number;
  remainingSpots: number;
  soldOut: boolean;
  firstMonthUsd: number;
  renewalMonthlyUsd: number;
  monthlyCredits: number;
  planTier: typeof FOUNDING_CREATOR_PLAN_TIER;
}

export interface FoundingCreatorStoreData {
  version: 1;
  claims: Record<string, FoundingCreatorClaimRecord>;
  bySessionId: Record<string, string>;
  bySubscriptionId: Record<string, string>;
  byUserId: Record<string, string>;
}

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'founding-creator-claims.json');

function createEmptyStore(): FoundingCreatorStoreData {
  return {
    version: 1,
    claims: {},
    bySessionId: {},
    bySubscriptionId: {},
    byUserId: {},
  };
}

function getStorePath(): string {
  const custom = process.env.FOUNDING_CREATOR_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function rebuildFoundingIndexes(
  claims: Record<string, FoundingCreatorClaimRecord>
): FoundingCreatorStoreData {
  const bySessionId: Record<string, string> = {};
  const bySubscriptionId: Record<string, string> = {};
  const byUserId: Record<string, string> = {};
  const sorted = Object.values(claims).sort((x, y) =>
    String(x.claimedAtIso || '').localeCompare(String(y.claimedAtIso || ''))
  );
  for (const claim of sorted) {
    if (claim.stripeSessionId) bySessionId[claim.stripeSessionId] = claim.claimId;
    if (claim.stripeSubscriptionId) bySubscriptionId[claim.stripeSubscriptionId] = claim.claimId;
    if (claim.userId && !byUserId[claim.userId]) byUserId[claim.userId] = claim.claimId;
  }
  return { version: 1, claims, bySessionId, bySubscriptionId, byUserId };
}

export function normalizeFoundingCreatorStore(raw: unknown): FoundingCreatorStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<FoundingCreatorStoreData>;
  const claims: Record<string, FoundingCreatorClaimRecord> = {};
  if (parsed.claims && typeof parsed.claims === 'object') {
    for (const [claimId, claim] of Object.entries(parsed.claims)) {
      if (!claim || typeof claim !== 'object' || !claim.userId || !claim.stripeSessionId) continue;
      const id = claim.claimId || claimId;
      claims[id] = { ...claim, claimId: id };
    }
  }
  return rebuildFoundingIndexes(claims);
}

function mergeClaimRecords(
  a: FoundingCreatorClaimRecord,
  b: FoundingCreatorClaimRecord
): FoundingCreatorClaimRecord {
  const [first, other] =
    String(a.claimedAtIso || '') <= String(b.claimedAtIso || '') ? [a, b] : [b, a];
  return {
    ...other,
    ...first,
    stripeSubscriptionId: first.stripeSubscriptionId || other.stripeSubscriptionId,
    utmSource: first.utmSource || other.utmSource,
    utmMedium: first.utmMedium || other.utmMedium,
    utmCampaign: first.utmCampaign || other.utmCampaign,
    lastEventId: other.lastEventId || first.lastEventId,
  };
}

/**
 * Union merge for durable persistence: every paid claim survives, duplicates
 * for the same session/subscription/user collapse to the earliest claim, and
 * indexes are rebuilt from records. Empty local + durable state restores the
 * claimed-spot count instead of reopening sold spots after redeploy.
 */
export function mergeFoundingCreatorStoreData(
  a: FoundingCreatorStoreData,
  b: FoundingCreatorStoreData
): FoundingCreatorStoreData {
  const all = [
    ...Object.values(normalizeFoundingCreatorStore(a).claims),
    ...Object.values(normalizeFoundingCreatorStore(b).claims),
  ];
  // Union-find over claimId/session/subscription/user identity.
  const parent = all.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (i: number, j: number) => {
    parent[find(i)] = find(j);
  };
  const seen = new Map<string, number>();
  all.forEach((claim, i) => {
    const keys = [
      `claim:${claim.claimId}`,
      claim.stripeSessionId ? `session:${claim.stripeSessionId}` : '',
      claim.stripeSubscriptionId ? `sub:${claim.stripeSubscriptionId}` : '',
      claim.userId ? `user:${claim.userId}` : '',
    ].filter(Boolean);
    for (const key of keys) {
      const prior = seen.get(key);
      if (prior === undefined) seen.set(key, i);
      else union(i, prior);
    }
  });
  const groups = new Map<number, FoundingCreatorClaimRecord>();
  all.forEach((claim, i) => {
    const root = find(i);
    const existing = groups.get(root);
    groups.set(root, existing ? mergeClaimRecords(existing, claim) : claim);
  });
  const claims: Record<string, FoundingCreatorClaimRecord> = {};
  for (const claim of groups.values()) claims[claim.claimId] = claim;
  return rebuildFoundingIndexes(claims);
}

const durableStore = new DurableJsonStore<FoundingCreatorStoreData>({
  stateName: 'founding-creator-claims',
  localPath: getStorePath,
  empty: createEmptyStore,
  normalize: normalizeFoundingCreatorStore,
  merge: mergeFoundingCreatorStoreData,
  isEmpty: (d) => Object.keys(d.claims).length === 0,
});

/** Hydrate from R2 before serving; seed R2 from a pre-existing local file. */
export async function initFoundingCreatorStore(): Promise<void> {
  await durableStore.init();
  const current = durableStore.load();
  if (Object.keys(current.claims).length > 0) {
    durableStore.save(current);
    await durableStore.flushNow();
  }
}

export async function refreshFoundingCreatorStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushFoundingCreatorStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): FoundingCreatorStoreData {
  return durableStore.load();
}

function saveStore(store: FoundingCreatorStoreData): void {
  durableStore.save(store);
  // Critical claim write: write through immediately, not just debounced.
  void durableStore.flushNow();
}

function deriveClaimId(sessionId: string): string {
  const hash = crypto.createHash('sha256').update(sessionId).digest('hex').slice(0, 20);
  return `fc_${hash}`;
}

export interface ExtendedStripeSubscriptionSessionLike extends StripeCheckoutSessionLike {
  subscription?: string | { id?: string } | null;
}

/**
 * Returns aggregate Founding Creator availability with ZERO PII exposed.
 */
export function getFoundingCreatorStatus(userId?: string): FoundingCreatorPublicStatus & {
  userAlreadyClaimed: boolean;
} {
  const store = loadStore();
  const claimedSpots = Object.keys(store.claims).length;
  const remainingSpots = Math.max(0, FOUNDING_CREATOR_MAX_SPOTS - claimedSpots);
  const userAlreadyClaimed = Boolean(userId && store.byUserId[userId]);
  return {
    maxSpots: FOUNDING_CREATOR_MAX_SPOTS,
    claimedSpots,
    remainingSpots,
    soldOut: claimedSpots >= FOUNDING_CREATOR_MAX_SPOTS,
    firstMonthUsd: FOUNDING_CREATOR_FIRST_MONTH_CENTS / 100,
    renewalMonthlyUsd: FOUNDING_CREATOR_RENEWAL_CENTS / 100,
    monthlyCredits: FOUNDING_CREATOR_MONTHLY_CREDITS,
    planTier: FOUNDING_CREATOR_PLAN_TIER,
    userAlreadyClaimed,
  };
}

/**
 * Idempotently records a Founding Creator spot ONLY from a verified paid
 * Stripe subscription Checkout Session ($14.49 first month USD, Creator Daily benefits).
 * Enforces 1 spot per account and hard cap of 100 total spots.
 */
export function recordFoundingCreatorClaimFromSession(
  session: ExtendedStripeSubscriptionSessionLike,
  eventId?: string
): {
  claimed: boolean;
  duplicate: boolean;
  soldOut?: boolean;
  reason?: string;
  status: FoundingCreatorPublicStatus;
} {
  const sessionId = typeof session?.id === 'string' ? session.id.trim() : '';
  if (!sessionId || sessionId.length > 200) {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Missing valid Stripe session id.',
      status: getFoundingCreatorStatus(),
    };
  }

  const productType = session?.metadata?.product_type || '';
  if (productType !== FOUNDING_CREATOR_PRODUCT_TYPE) {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Session is not for founding_creator.',
      status: getFoundingCreatorStatus(),
    };
  }

  if (session?.mode !== 'subscription') {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Checkout mode is not subscription.',
      status: getFoundingCreatorStatus(),
    };
  }

  if (session?.payment_status !== 'paid') {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Subscription payment has not completed yet.',
      status: getFoundingCreatorStatus(),
    };
  }

  const currency = typeof session?.currency === 'string' ? session.currency.toLowerCase() : '';
  const amountTotal = typeof session?.amount_total === 'number' ? session.amount_total : -1;
  // Require genuine paid first-month charge ($14.49 USD — 50% off Creator Daily).
  if (
    currency !== FOUNDING_CREATOR_CURRENCY ||
    amountTotal !== FOUNDING_CREATOR_FIRST_MONTH_CENTS
  ) {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Amount or currency does not match $14.49 USD Founding Creator first month.',
      status: getFoundingCreatorStatus(),
    };
  }

  const rawUid =
    typeof session?.metadata?.firebase_uid === 'string' && session.metadata.firebase_uid.trim()
      ? session.metadata.firebase_uid.trim()
      : typeof session?.client_reference_id === 'string'
      ? session.client_reference_id.trim()
      : '';

  if (!SAFE_ID_PATTERN.test(rawUid)) {
    return {
      claimed: false,
      duplicate: false,
      reason: 'Missing valid firebase_uid on session.',
      status: getFoundingCreatorStatus(),
    };
  }

  const subscriptionId =
    typeof session?.subscription === 'string'
      ? session.subscription.trim()
      : typeof session?.subscription?.id === 'string'
      ? session.subscription.id.trim()
      : '';

  const store = loadStore();

  const existingBySession = store.bySessionId[sessionId];
  if (existingBySession && store.claims[existingBySession]) {
    return {
      claimed: false,
      duplicate: true,
      status: getFoundingCreatorStatus(),
    };
  }

  if (subscriptionId) {
    const existingBySub = store.bySubscriptionId[subscriptionId];
    if (existingBySub && store.claims[existingBySub]) {
      return {
        claimed: false,
        duplicate: true,
        status: getFoundingCreatorStatus(),
      };
    }
  }

  const existingByUser = store.byUserId[rawUid];
  if (existingByUser && store.claims[existingByUser]) {
    return {
      claimed: false,
      duplicate: true,
      status: getFoundingCreatorStatus(),
    };
  }

  const currentCount = Object.keys(store.claims).length;
  if (currentCount >= FOUNDING_CREATOR_MAX_SPOTS) {
    return {
      claimed: false,
      duplicate: false,
      soldOut: true,
      reason: 'All 100 Founding Creator spots have already been claimed.',
      status: getFoundingCreatorStatus(),
    };
  }

  const claimId = deriveClaimId(sessionId);
  const record: FoundingCreatorClaimRecord = {
    claimId,
    userId: rawUid,
    productType: FOUNDING_CREATOR_PRODUCT_TYPE,
    planTier: FOUNDING_CREATOR_PLAN_TIER,
    monthlyCredits: FOUNDING_CREATOR_MONTHLY_CREDITS,
    stripeSessionId: sessionId,
    stripeSubscriptionId: subscriptionId || undefined,
    amountTotalCents: amountTotal,
    currency,
    claimedAtIso: new Date().toISOString(),
    utmSource: session?.metadata?.utm_source?.slice(0, 60) || undefined,
    utmMedium: session?.metadata?.utm_medium?.slice(0, 60) || undefined,
    utmCampaign: session?.metadata?.utm_campaign?.slice(0, 100) || undefined,
    lastEventId: typeof eventId === 'string' ? eventId.slice(0, 128) : undefined,
  };

  store.claims[claimId] = record;
  store.bySessionId[sessionId] = claimId;
  store.byUserId[rawUid] = claimId;
  if (subscriptionId) {
    store.bySubscriptionId[subscriptionId] = claimId;
  }
  saveStore(store);

  const nextStatus = getFoundingCreatorStatus();
  return {
    claimed: true,
    duplicate: false,
    status: nextStatus,
  };
}
