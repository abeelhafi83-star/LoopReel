import type { User } from 'firebase/auth';

export interface VerifiedPurchaseConfirmation {
  eventId: string;
  value: number;
  currency: 'USD';
  planName: string;
  planTier?: 'starter' | 'creator_daily' | 'agency_pro';
  productType?: string;
  shouldTrackPixel: boolean;
  isOwner: boolean;
  isTest: boolean;
}

export interface OwnerPurchaseFunnelRecord {
  purchaseId: string;
  eventType: 'Purchase';
  sourceEventType: string;
  userId?: string;
  planTier?: 'starter' | 'creator_daily' | 'agency_pro';
  planName: string;
  productType?: string;
  amountCents: number;
  amountUsd: number;
  currency: 'USD';
  livemode: boolean;
  isOwner: boolean;
  isTest: boolean;
  countsAsPaid: boolean;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  createdAtIso: string;
}

export interface OwnerPurchaseFunnelSummary {
  purchases: number;
  paidAccounts: number;
  paidUserIds: string[];
  revenueUsd: number;
  unknownAccountPurchases: number;
  ownerOrTestPurchases: number;
  records: OwnerPurchaseFunnelRecord[];
}

async function authHeaders(user: User): Promise<HeadersInit> {
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
Authorization: `Bearer ${token}`,
  };
}

/**
 * Generic post-checkout verification for regular plans/payment links. The
 * server fetches the Stripe session itself; the browser never supplies an
 * amount or plan that the server trusts.
 */
export async function verifyGenericStripeCheckoutSession(
  user: User,
  sessionId: string
): Promise<{
  status: 'paid' | 'pending' | 'ignored';
  purchase?: VerifiedPurchaseConfirmation | null;
}> {
  const res = await fetch('/api/stripe/verify-purchase-session', {
    method: 'POST',
    headers: await authHeaders(user),
    body: JSON.stringify({ sessionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Could not verify payment session (HTTP ${res.status})`);
  }
  return data;
}

export async function fetchOwnerPurchaseFunnel(
  user: User
): Promise<OwnerPurchaseFunnelSummary> {
  const res = await fetch('/api/owner/purchase-funnel', {
    headers: await authHeaders(user),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.summary) {
    throw new Error(data.error || `Could not load Purchase funnel (HTTP ${res.status})`);
  }
  return data.summary as OwnerPurchaseFunnelSummary;
}

export async function fetchMyPurchaseFunnel(
  user: User
): Promise<OwnerPurchaseFunnelSummary> {
  const res = await fetch('/api/stripe/my-purchases', {
    headers: await authHeaders(user),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.summary) {
    throw new Error(data.error || `Could not load purchases (HTTP ${res.status})`);
  }
  return data.summary as OwnerPurchaseFunnelSummary;
}

/** Append only the Firebase uid as Stripe Payment Link client_reference_id. */
export function withStripeClientReferenceId(url: string, uid?: string | null): string {
  if (!uid || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return url;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'buy.stripe.com') return url;
    parsed.searchParams.set('client_reference_id', uid);
    return parsed.toString();
  } catch {
    return url;
  }
}

export interface OwnerRevenuePeriodTotals {
  grossCents: number;
  refundCents: number;
  netCents: number;
  grossUsd: number;
  refundsUsd: number;
  netUsd: number;
  paidPurchases: number;
  foundingClaims: number;
  foundingMaxSpots: number;
}

export interface OwnerRevenueSummary {
  generatedAtIso: string;
  timezone: 'America/New_York';
  periods: {
    today: OwnerRevenuePeriodTotals;
    last7Days: OwnerRevenuePeriodTotals;
    last30Days: OwnerRevenuePeriodTotals;
    allTime: OwnerRevenuePeriodTotals;
  };
  byProduct: Array<{
    key: string;
    label: string;
    grossCents: number;
    refundCents: number;
    netCents: number;
    netUsd: number;
    paidPurchases: number;
  }>;
  dailyLast30Days: Array<{
    dateEt: string;
    grossCents: number;
    refundCents: number;
    netCents: number;
    netUsd: number;
  }>;
  latestPurchases: Array<{
    purchaseId: string;
    createdAtIso: string;
    productKey: string;
    productLabel: string;
    planName: string;
    amountCents: number;
    amountUsd: number;
    refundedCents: number;
    status: 'paid' | 'partially_refunded' | 'refunded';
  }>;
  unmatchedRefunds: number;
}

export async function fetchOwnerRevenue(user: User): Promise<OwnerRevenueSummary> {
  const res = await fetch('/api/owner/revenue', {
    headers: await authHeaders(user),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.summary) {
    throw new Error(data.error || `Could not load Revenue (HTTP ${res.status})`);
  }
  return data.summary as OwnerRevenueSummary;
}
