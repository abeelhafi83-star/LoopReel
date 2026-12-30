import { auth } from '../firebase';
import { DEFAULT_STRIPE_LINKS } from './settingsStorage';
import {
  withStripeClientReferenceId,
  type VerifiedPurchaseConfirmation,
} from './purchaseFunnelClient';

export interface FoundingCreatorStatus {
  maxSpots: number;
  claimedSpots: number;
  remainingSpots: number;
  soldOut: boolean;
  firstMonthUsd: number;
  renewalMonthlyUsd: number;
  monthlyCredits: number;
  planTier: 'creator_daily';
  checkoutConfigured: boolean;
  userAlreadyClaimed?: boolean;
}

export const DEFAULT_FOUNDING_CREATOR_STATUS: FoundingCreatorStatus = {
  maxSpots: 100,
  claimedSpots: 0,
  remainingSpots: 100,
  soldOut: false,
  firstMonthUsd: 14.49,
  renewalMonthlyUsd: 28.99,
  monthlyCredits: 150,
  planTier: 'creator_daily',
  checkoutConfigured: true,
  userAlreadyClaimed: false,
};

async function getRequiredAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first to claim a Founding Creator spot.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

export async function fetchFoundingCreatorStatus(): Promise<FoundingCreatorStatus> {
  const headers: Record<string, string> = {};
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Public aggregate status still loads cleanly without auth
    }
  }
  const res = await fetch('/api/founding-creator/status', { headers });
  const data = (await res.json().catch(() => ({}))) as Partial<FoundingCreatorStatus> & {
    success?: boolean;
  };
  if (!res.ok || !data.success) {
    return DEFAULT_FOUNDING_CREATOR_STATUS;
  }
  return {
    maxSpots: typeof data.maxSpots === 'number' ? data.maxSpots : 100,
    claimedSpots: typeof data.claimedSpots === 'number' ? data.claimedSpots : 0,
    remainingSpots: typeof data.remainingSpots === 'number' ? data.remainingSpots : 100,
    soldOut: Boolean(data.soldOut),
    firstMonthUsd: typeof data.firstMonthUsd === 'number' ? data.firstMonthUsd : 14.49,
    renewalMonthlyUsd:
      typeof data.renewalMonthlyUsd === 'number' ? data.renewalMonthlyUsd : 28.99,
    monthlyCredits: typeof data.monthlyCredits === 'number' ? data.monthlyCredits : 150,
    planTier: 'creator_daily',
    checkoutConfigured: Boolean(data.checkoutConfigured),
    userAlreadyClaimed: Boolean(data.userAlreadyClaimed),
  };
}

export async function startFoundingCreatorCheckout(
  uidOverride?: string | null
): Promise<{
  sessionId: string;
  url: string;
}> {
  const uid = uidOverride || auth.currentUser?.uid || undefined;
  const url = withStripeClientReferenceId(DEFAULT_STRIPE_LINKS.founding_creator, uid);
  return { sessionId: 'founding_payment_link', url };
}

export async function verifyFoundingCreatorCheckoutSession(sessionId: string): Promise<{
  status: 'claimed' | 'pending' | 'sold_out' | 'ignored';
  claimed?: boolean;
  duplicate?: boolean;
  maxSpots: number;
  claimedSpots: number;
  remainingSpots: number;
  soldOut: boolean;
  purchase?: VerifiedPurchaseConfirmation | null;
}> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/stripe/verify-founding-session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(
      data.error || `Could not verify Founding Creator payment session (HTTP ${res.status})`
    );
  }
  return data;
}
