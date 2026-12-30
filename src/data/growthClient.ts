import type { User } from 'firebase/auth';

export interface ReferralStatus {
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

export interface GrowthMetrics {
  registeredReferrers: number;
  pendingReferrals: number;
  rewardedReferrals: number;
  capBlockedReferrals: number;
  referralCreditsGranted: number;
  promoGrants: number;
  promoCreditsGranted: number;
  totalBonusCreditsGranted: number;
  promoGrantedUserIds: string[];
  bonusCreditsByUserId?: Record<string, number>;
  recentPromoGrants: Array<{
    grantId: string;
    userId: string;
    credits: number;
    createdAtIso: string;
  }>;
}

const REF_STORAGE_KEY = 'loopreel_ref_uid';
const SAFE_REF_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

/**
 * Captures ?ref=<userId> on landing and keeps it until the visitor signs in.
 * Only a strict id shape is stored; the server re-validates everything and
 * only credits a registered referrer after the free-trial video completes.
 */
export function captureReferralFromUrl(): string | null {
  try {
    const ref = new URLSearchParams(window.location.search).get('ref')?.trim() || '';
    if (ref && SAFE_REF_PATTERN.test(ref)) {
      window.localStorage.setItem(REF_STORAGE_KEY, ref);
      return ref;
    }
  } catch {
    // Storage may be unavailable in in-app browsers; referral is best-effort.
  }
  return getStoredReferral();
}

export function getStoredReferral(): string | null {
  try {
    const ref = window.localStorage.getItem(REF_STORAGE_KEY)?.trim() || '';
    return ref && SAFE_REF_PATTERN.test(ref) ? ref : null;
  } catch {
    return null;
  }
}

export function clearStoredReferral(): void {
  try {
    window.localStorage.removeItem(REF_STORAGE_KEY);
  } catch {
    // ignore
  }
}

async function authHeaders(user: User): Promise<Record<string, string>> {
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

export async function fetchReferralStatus(user: User): Promise<ReferralStatus | null> {
  try {
    const res = await fetch('/api/referrals/me', { headers: await authHeaders(user) });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.referral ? (data.referral as ReferralStatus) : null;
  } catch {
    return null;
  }
}

/**
 * Claims a stored referral after sign-in. Returns true when the stored ref
 * can be cleared (claimed, duplicate, or terminally rejected). Network/server
 * errors keep the ref so a later sign-in can retry before the free trial.
 */
export async function claimStoredReferral(user: User): Promise<boolean> {
  const ref = getStoredReferral();
  if (!ref) return true;
  if (ref === user.uid) {
    clearStoredReferral();
    return true;
  }
  try {
    const res = await fetch('/api/referrals/claim', {
      method: 'POST',
      headers: await authHeaders(user),
      body: JSON.stringify({ ref }),
    });
    if (res.ok || res.status === 400 || res.status === 404 || res.status === 409) {
      clearStoredReferral();
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function grantCreatorPromoCredits(
  user: User,
  targetUserId: string,
  idempotencyKey: string
): Promise<{ ok: boolean; duplicate?: boolean; alreadyGranted?: boolean; bonusCredits?: number; error?: string }> {
  try {
    const res = await fetch('/api/owner/grant-promo-credits', {
      method: 'POST',
      headers: await authHeaders(user),
      body: JSON.stringify({ targetUserId, idempotencyKey }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { ok: false, error: data?.error || `Grant failed (HTTP ${res.status})` };
    }
    return {
      ok: true,
      duplicate: data?.duplicate === true,
      alreadyGranted: data?.alreadyGranted === true,
      bonusCredits: typeof data?.bonusCredits === 'number' ? data.bonusCredits : undefined,
    };
  } catch (err: any) {
    return { ok: false, error: err?.message || 'Grant failed. Check connection and retry.' };
  }
}

export async function fetchGrowthMetrics(user: User): Promise<GrowthMetrics | null> {
  try {
    const res = await fetch('/api/owner/growth-metrics', { headers: await authHeaders(user) });
    if (!res.ok) return null;
    const data = await res.json().catch(() => null);
    return data?.metrics ? (data.metrics as GrowthMetrics) : null;
  } catch {
    return null;
  }
}
