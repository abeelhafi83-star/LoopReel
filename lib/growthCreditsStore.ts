import crypto from 'crypto';
import path from 'path';
import { DurableJsonStore } from './durableStateStore.ts';

/**
 * Growth credits ledger: referral rewards (+50) and owner promo grants (+100).
 *
 * Why a server ledger instead of writing Firestore user profiles?
 * - The server has no Firebase Admin credential; Firestore rules only let a
 *   user update their own profile (owner can list/get, not update others).
 * - Credit balance in the client is monthlyCredits - creditsUsed. Bonus
 *   credits therefore live here, server-verified and durable (encrypted R2
 *   via DurableJsonStore, same as free-trial/passes/founding), and the client
 *   effective balance is monthlyCredits + bonusCredits - creditsUsed.
 * - No client-supplied amount, referrer, or target balance is ever trusted:
 *   amounts are fixed constants, identities come from verified Firebase ID
 *   tokens in server.ts, and every grant is an immutable audit record.
 *
 * Referral rules:
 * - Referrer must have registered (loaded their referral card/status while
 *   signed in) before a claim can attribute to them.
 * - One attribution per referred uid AND per referred email hash; the first
 *   claim wins. Self-referral (same uid or same email) is rejected.
 * - Reward is granted only when the referred user completes the free-trial
 *   video (server render completion), never at signup/claim alone.
 * - Cap: at most REFERRAL_REWARD_CAP rewarded referrals per referrer
 *   (10 x 50 = 500 bonus credits max from referrals).
 * - Raw emails are never stored; only SHA-256 hashes of normalized emails.
 */

export const REFERRAL_REWARD_CREDITS = 50;
export const REFERRAL_REWARD_CAP = 10;
export const PROMO_GRANT_CREDITS = 100;

const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;
const SAFE_KEY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export interface ReferrerRecord {
  uid: string;
  emailHash: string;
  registeredAtIso: string;
  updatedAtIso: string;
}

export type ReferralAttributionStatus = 'pending' | 'rewarded' | 'cap_blocked';

export interface ReferralAttribution {
  referredUid: string;
  referredEmailHash: string;
  referrerUid: string;
  status: ReferralAttributionStatus;
  claimedAtIso: string;
  rewardedAtIso?: string;
  rewardCredits?: number;
  freeTrialProjectId?: string;
  updatedAtIso: string;
}

export interface BonusCreditGrant {
  grantId: string;
  userId: string;
  credits: number;
  source: 'referral' | 'owner_promo';
  idempotencyKey: string;
  actorUid?: string;
  referredUid?: string;
  createdAtIso: string;
}

export interface GrowthCreditsStoreData {
  version: 1;
  referrers: Record<string, ReferrerRecord>;
  attributions: Record<string, ReferralAttribution>;
  grants: Record<string, BonusCreditGrant>;
}

export interface ReferralStatusSummary {
  referralLink: string;
  rewardCredits: number;
  cap: number;
  pendingCount: number;
  rewardedCount: number;
  capBlockedCount: number;
  capRemaining: number;
  earnedCredits: number;
  bonusCredits: number;
}

export interface GrowthMetricsSummary {
  registeredReferrers: number;
  pendingReferrals: number;
  rewardedReferrals: number;
  capBlockedReferrals: number;
  referralCreditsGranted: number;
  promoGrants: number;
  promoCreditsGranted: number;
  totalBonusCreditsGranted: number;
  /** Every user id that has received their one lifetime promo grant. */
  promoGrantedUserIds: string[];
  bonusCreditsByUserId: Record<string, number>;
  recentPromoGrants: Array<{
    grantId: string;
    userId: string;
    credits: number;
    createdAtIso: string;
  }>;
}

const DEFAULT_STORE_PATH = path.resolve(process.cwd(), 'data', 'growth-credits.json');

function getStorePath(): string {
  const custom = process.env.GROWTH_CREDITS_STORE_PATH?.trim();
  return custom ? path.resolve(custom) : DEFAULT_STORE_PATH;
}

function emptyStore(): GrowthCreditsStoreData {
  return { version: 1, referrers: {}, attributions: {}, grants: {} };
}

export function hashEmail(email: string): string {
  return crypto
    .createHash('sha256')
    .update(`loopreel-email:${String(email || '').trim().toLowerCase()}`)
    .digest('hex');
}

export function isSafeGrowthUserId(uid: unknown): uid is string {
  return typeof uid === 'string' && SAFE_ID_PATTERN.test(uid);
}

function cleanIso(value: unknown): string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : '';
}

export function normalizeGrowthCreditsStore(raw: unknown): GrowthCreditsStoreData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<GrowthCreditsStoreData>;
  const referrers: Record<string, ReferrerRecord> = {};
  if (parsed.referrers && typeof parsed.referrers === 'object') {
    for (const [uid, record] of Object.entries(parsed.referrers)) {
      if (!record || typeof record !== 'object' || !isSafeGrowthUserId(uid)) continue;
      if (typeof record.emailHash !== 'string' || !record.emailHash) continue;
      referrers[uid] = {
        uid,
        emailHash: record.emailHash,
        registeredAtIso: cleanIso(record.registeredAtIso) || cleanIso(record.updatedAtIso),
        updatedAtIso: cleanIso(record.updatedAtIso) || cleanIso(record.registeredAtIso),
      };
    }
  }
  const attributions: Record<string, ReferralAttribution> = {};
  if (parsed.attributions && typeof parsed.attributions === 'object') {
    for (const [referredUid, record] of Object.entries(parsed.attributions)) {
      if (!record || typeof record !== 'object' || !isSafeGrowthUserId(referredUid)) continue;
      if (!isSafeGrowthUserId(record.referrerUid)) continue;
      if (record.status !== 'pending' && record.status !== 'rewarded' && record.status !== 'cap_blocked') {
        continue;
      }
      attributions[referredUid] = {
        referredUid,
        referredEmailHash: String(record.referredEmailHash || ''),
        referrerUid: record.referrerUid,
        status: record.status,
        claimedAtIso: cleanIso(record.claimedAtIso),
        rewardedAtIso: cleanIso(record.rewardedAtIso) || undefined,
        rewardCredits:
          typeof record.rewardCredits === 'number' && Number.isFinite(record.rewardCredits)
            ? Math.max(0, Math.floor(record.rewardCredits))
            : undefined,
        freeTrialProjectId:
          typeof record.freeTrialProjectId === 'string'
            ? record.freeTrialProjectId.slice(0, 128)
            : undefined,
        updatedAtIso: cleanIso(record.updatedAtIso) || cleanIso(record.claimedAtIso),
      };
    }
  }
  const grants: Record<string, BonusCreditGrant> = {};
  if (parsed.grants && typeof parsed.grants === 'object') {
    for (const [grantId, record] of Object.entries(parsed.grants)) {
      if (!record || typeof record !== 'object' || !isSafeGrowthUserId(record.userId)) continue;
      if (record.source !== 'referral' && record.source !== 'owner_promo') continue;
      const credits = Math.floor(Number(record.credits) || 0);
      if (credits <= 0 || credits > 10000) continue;
      grants[grantId] = {
        grantId,
        userId: record.userId,
        credits,
        source: record.source,
        idempotencyKey: String(record.idempotencyKey || grantId).slice(0, 128),
        actorUid: isSafeGrowthUserId(record.actorUid) ? record.actorUid : undefined,
        referredUid: isSafeGrowthUserId(record.referredUid) ? record.referredUid : undefined,
        createdAtIso: cleanIso(record.createdAtIso),
      };
    }
  }
  return { version: 1, referrers, attributions, grants };
}

function attributionRank(status: ReferralAttributionStatus): number {
  return status === 'rewarded' ? 3 : status === 'cap_blocked' ? 2 : 1;
}

/**
 * Union merge for durable persistence. Rewarded attributions and grants are
 * terminal/audit records and never regress or disappear on redeploy; an
 * empty local store restores durable state instead of wiping it.
 */
export function mergeGrowthCreditsStoreData(
  a: GrowthCreditsStoreData,
  b: GrowthCreditsStoreData
): GrowthCreditsStoreData {
  const left = normalizeGrowthCreditsStore(a);
  const right = normalizeGrowthCreditsStore(b);

  const referrers: Record<string, ReferrerRecord> = { ...left.referrers };
  for (const [uid, record] of Object.entries(right.referrers)) {
    const existing = referrers[uid];
    if (!existing || Date.parse(record.updatedAtIso) > Date.parse(existing.updatedAtIso)) {
      referrers[uid] = {
        ...record,
        registeredAtIso:
          existing && Date.parse(existing.registeredAtIso) < Date.parse(record.registeredAtIso)
            ? existing.registeredAtIso
            : record.registeredAtIso,
      };
    }
  }

  const attributions: Record<string, ReferralAttribution> = { ...left.attributions };
  for (const [referredUid, record] of Object.entries(right.attributions)) {
    const existing = attributions[referredUid];
    if (!existing) {
      attributions[referredUid] = record;
      continue;
    }
    // First attribution wins for referrer identity; status only moves forward.
    const winner =
      attributionRank(record.status) > attributionRank(existing.status) ? record : existing;
    const firstClaimed =
      Date.parse(record.claimedAtIso) < Date.parse(existing.claimedAtIso) ? record : existing;
    attributions[referredUid] = {
      ...winner,
      referrerUid: firstClaimed.referrerUid,
      referredEmailHash: firstClaimed.referredEmailHash || winner.referredEmailHash,
      claimedAtIso: firstClaimed.claimedAtIso,
      updatedAtIso:
        Date.parse(record.updatedAtIso) > Date.parse(existing.updatedAtIso)
          ? record.updatedAtIso
          : existing.updatedAtIso,
    };
  }

  const grants: Record<string, BonusCreditGrant> = { ...left.grants };
  for (const [grantId, record] of Object.entries(right.grants)) {
    const existing = grants[grantId];
    if (!existing || Date.parse(record.createdAtIso) < Date.parse(existing.createdAtIso)) {
      grants[grantId] = record;
    }
  }

  return { version: 1, referrers, attributions, grants };
}

const durableStore = new DurableJsonStore<GrowthCreditsStoreData>({
  stateName: 'growth-credits',
  localPath: getStorePath,
  empty: emptyStore,
  normalize: normalizeGrowthCreditsStore,
  merge: mergeGrowthCreditsStoreData,
  isEmpty: (d) =>
    Object.keys(d.referrers).length === 0 &&
    Object.keys(d.attributions).length === 0 &&
    Object.keys(d.grants).length === 0,
});

export async function initGrowthCreditsStore(): Promise<void> {
  await durableStore.init();
  const current = durableStore.load();
  if (
    Object.keys(current.referrers).length > 0 ||
    Object.keys(current.attributions).length > 0 ||
    Object.keys(current.grants).length > 0
  ) {
    durableStore.save(current);
    await durableStore.flushNow();
  }
}

export async function refreshGrowthCreditsStore(): Promise<void> {
  await durableStore.refreshIfStale();
}

export async function flushGrowthCreditsStore(): Promise<void> {
  await durableStore.flushNow();
}

function loadStore(): GrowthCreditsStoreData {
  return durableStore.load();
}

function saveStore(store: GrowthCreditsStoreData): void {
  durableStore.save(store);
  // Credit grants are entitlements: write through immediately.
  void durableStore.flushNow();
}

export function getBonusCredits(userId: string): number {
  if (!isSafeGrowthUserId(userId)) return 0;
  return Object.values(loadStore().grants)
    .filter((g) => g.userId === userId)
    .reduce((sum, g) => sum + g.credits, 0);
}

export function registerReferrer(params: { uid: string; email: string }): ReferralStatusSummary {
  const nowIso = new Date().toISOString();
  const store = loadStore();
  const existing = store.referrers[params.uid];
  store.referrers[params.uid] = {
    uid: params.uid,
    emailHash: hashEmail(params.email),
    registeredAtIso: existing?.registeredAtIso || nowIso,
    updatedAtIso: nowIso,
  };
  saveStore(store);
  return getReferralStatus(params.uid);
}

export function getReferralStatus(uid: string): ReferralStatusSummary {
  const store = loadStore();
  const mine = Object.values(store.attributions).filter((a) => a.referrerUid === uid);
  const rewardedCount = mine.filter((a) => a.status === 'rewarded').length;
  return {
    referralLink: `https://tryloopreel.com/?ref=${encodeURIComponent(uid)}`,
    rewardCredits: REFERRAL_REWARD_CREDITS,
    cap: REFERRAL_REWARD_CAP,
    pendingCount: mine.filter((a) => a.status === 'pending').length,
    rewardedCount,
    capBlockedCount: mine.filter((a) => a.status === 'cap_blocked').length,
    capRemaining: Math.max(0, REFERRAL_REWARD_CAP - rewardedCount),
    earnedCredits: rewardedCount * REFERRAL_REWARD_CREDITS,
    bonusCredits: getBonusCredits(uid),
  };
}

export type ClaimReferralResult =
  | { ok: true; status: 'pending' | 'already_attributed'; duplicate: boolean }
  | {
      ok: false;
      statusCode: number;
      error: string;
      reason: 'invalid_ref' | 'self_referral' | 'unknown_referrer' | 'duplicate_email';
    };

export function claimReferral(params: {
  referrerUid: string;
  referredUid: string;
  referredEmail: string;
}): ClaimReferralResult {
  const referrerUid = String(params.referrerUid || '').trim();
  if (!isSafeGrowthUserId(referrerUid) || !isSafeGrowthUserId(params.referredUid)) {
    return { ok: false, statusCode: 400, error: 'Invalid referral link.', reason: 'invalid_ref' };
  }
  const referredEmailHash = hashEmail(params.referredEmail);
  if (referrerUid === params.referredUid) {
    return {
      ok: false,
      statusCode: 400,
      error: 'You cannot refer yourself.',
      reason: 'self_referral',
    };
  }
  const store = loadStore();
  const referrer = store.referrers[referrerUid];
  if (!referrer) {
    return {
      ok: false,
      statusCode: 404,
      error: 'Referral link not recognized.',
      reason: 'unknown_referrer',
    };
  }
  if (referrer.emailHash === referredEmailHash) {
    return {
      ok: false,
      statusCode: 400,
      error: 'You cannot refer yourself.',
      reason: 'self_referral',
    };
  }
  const existing = store.attributions[params.referredUid];
  if (existing) {
    return { ok: true, status: 'already_attributed', duplicate: true };
  }
  const emailAlreadyAttributed = Object.values(store.attributions).some(
    (a) => a.referredEmailHash === referredEmailHash
  );
  if (emailAlreadyAttributed) {
    return {
      ok: false,
      statusCode: 409,
      error: 'This account email has already been referred.',
      reason: 'duplicate_email',
    };
  }
  const nowIso = new Date().toISOString();
  store.attributions[params.referredUid] = {
    referredUid: params.referredUid,
    referredEmailHash,
    referrerUid,
    status: 'pending',
    claimedAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  saveStore(store);
  return { ok: true, status: 'pending', duplicate: false };
}

export type AwardReferralResult =
  | { ok: true; status: 'rewarded' | 'already_rewarded'; credits: number; referrerUid: string }
  | { ok: false; status: 'no_attribution' | 'email_mismatch' | 'cap_blocked'; credits: 0 };

/**
 * Called only from the server free-trial completion path. Idempotent: the
 * grant id is deterministic per referred uid, so repeat completions/retries
 * can never double-award.
 */
export function awardReferralForFreeTrialCompletion(params: {
  referredUid: string;
  referredEmail: string;
  projectId?: string;
}): AwardReferralResult {
  if (!isSafeGrowthUserId(params.referredUid)) {
    return { ok: false, status: 'no_attribution', credits: 0 };
  }
  const store = loadStore();
  const attribution = store.attributions[params.referredUid];
  if (!attribution) return { ok: false, status: 'no_attribution', credits: 0 };
  if (attribution.referredEmailHash !== hashEmail(params.referredEmail)) {
    return { ok: false, status: 'email_mismatch', credits: 0 };
  }
  const grantId = `referral_${params.referredUid}`;
  if (attribution.status === 'rewarded' || store.grants[grantId]) {
    return {
      ok: true,
      status: 'already_rewarded',
      credits: store.grants[grantId]?.credits || REFERRAL_REWARD_CREDITS,
      referrerUid: attribution.referrerUid,
    };
  }
  const rewardedCount = Object.values(store.attributions).filter(
    (a) => a.referrerUid === attribution.referrerUid && a.status === 'rewarded'
  ).length;
  const nowIso = new Date().toISOString();
  if (rewardedCount >= REFERRAL_REWARD_CAP) {
    attribution.status = 'cap_blocked';
    attribution.updatedAtIso = nowIso;
    attribution.freeTrialProjectId = params.projectId?.slice(0, 128);
    saveStore(store);
    return { ok: false, status: 'cap_blocked', credits: 0 };
  }
  store.grants[grantId] = {
    grantId,
    userId: attribution.referrerUid,
    credits: REFERRAL_REWARD_CREDITS,
    source: 'referral',
    idempotencyKey: grantId,
    referredUid: params.referredUid,
    createdAtIso: nowIso,
  };
  attribution.status = 'rewarded';
  attribution.rewardedAtIso = nowIso;
  attribution.rewardCredits = REFERRAL_REWARD_CREDITS;
  attribution.freeTrialProjectId = params.projectId?.slice(0, 128);
  attribution.updatedAtIso = nowIso;
  saveStore(store);
  return {
    ok: true,
    status: 'rewarded',
    credits: REFERRAL_REWARD_CREDITS,
    referrerUid: attribution.referrerUid,
  };
}

export type GrantPromoResult =
  | {
      ok: true;
      duplicate: boolean;
      /** True when this creator already used their one lifetime promo grant. */
      alreadyGranted: boolean;
      grant: BonusCreditGrant;
      bonusCredits: number;
    }
  | { ok: false; statusCode: number; error: string };

export function grantPromoCredits(params: {
  targetUserId: string;
  actorUid: string;
  idempotencyKey: string;
}): GrantPromoResult {
  if (!isSafeGrowthUserId(params.targetUserId)) {
    return { ok: false, statusCode: 400, error: 'Invalid target user.' };
  }
  if (!isSafeGrowthUserId(params.actorUid)) {
    return { ok: false, statusCode: 403, error: 'Owner access required.' };
  }
  if (params.targetUserId === params.actorUid) {
    return { ok: false, statusCode: 400, error: 'Promo credits cannot be granted to the owner account.' };
  }
  const key = String(params.idempotencyKey || '').trim();
  if (!SAFE_KEY_PATTERN.test(key)) {
    return { ok: false, statusCode: 400, error: 'A valid idempotency key is required.' };
  }
  const grantId = `promo_${crypto.createHash('sha256').update(key).digest('hex').slice(0, 32)}`;
  const store = loadStore();
  const existing = store.grants[grantId];
  if (existing) {
    if (existing.userId !== params.targetUserId || existing.source !== 'owner_promo') {
      return {
        ok: false,
        statusCode: 409,
        error: 'Idempotency key already used for a different grant.',
      };
    }
    return {
      ok: true,
      duplicate: true,
      alreadyGranted: true,
      grant: existing,
      bonusCredits: getBonusCredits(params.targetUserId),
    };
  }
  // Hard cap: exactly ONE +100 promo grant per creator, lifetime. Any prior
  // owner_promo grant for this user blocks a new one, whatever key is sent.
  const priorPromo = Object.values(store.grants).find(
    (g) => g.source === 'owner_promo' && g.userId === params.targetUserId
  );
  if (priorPromo) {
    return {
      ok: true,
      duplicate: true,
      alreadyGranted: true,
      grant: priorPromo,
      bonusCredits: getBonusCredits(params.targetUserId),
    };
  }
  const grant: BonusCreditGrant = {
    grantId,
    userId: params.targetUserId,
    credits: PROMO_GRANT_CREDITS,
    source: 'owner_promo',
    idempotencyKey: key,
    actorUid: params.actorUid,
    createdAtIso: new Date().toISOString(),
  };
  store.grants[grantId] = grant;
  saveStore(store);
  return { ok: true, duplicate: false, alreadyGranted: false, grant, bonusCredits: getBonusCredits(params.targetUserId) };
}

export function getGrowthMetrics(): GrowthMetricsSummary {
  const store = loadStore();
  const attributions = Object.values(store.attributions);
  const grants = Object.values(store.grants);
  const referralGrants = grants.filter((g) => g.source === 'referral');
  const promoGrants = grants
    .filter((g) => g.source === 'owner_promo')
    .sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
  return {
    registeredReferrers: Object.keys(store.referrers).length,
    pendingReferrals: attributions.filter((a) => a.status === 'pending').length,
    rewardedReferrals: attributions.filter((a) => a.status === 'rewarded').length,
    capBlockedReferrals: attributions.filter((a) => a.status === 'cap_blocked').length,
    referralCreditsGranted: referralGrants.reduce((sum, g) => sum + g.credits, 0),
    promoGrants: promoGrants.length,
    promoCreditsGranted: promoGrants.reduce((sum, g) => sum + g.credits, 0),
    totalBonusCreditsGranted: grants.reduce((sum, g) => sum + g.credits, 0),
    promoGrantedUserIds: Array.from(new Set(promoGrants.map((g) => g.userId))).sort(),
    bonusCreditsByUserId: grants.reduce<Record<string, number>>((acc, g) => {
      acc[g.userId] = (acc[g.userId] || 0) + g.credits;
      return acc;
    }, {}),
    recentPromoGrants: promoGrants.slice(0, 10).map((g) => ({
      grantId: g.grantId,
      userId: g.userId,
      credits: g.credits,
      createdAtIso: g.createdAtIso,
    })),
  };
}
