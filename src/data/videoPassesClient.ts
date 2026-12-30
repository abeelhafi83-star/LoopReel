import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import type { VerifiedPurchaseConfirmation } from './purchaseFunnelClient';

export type VideoPassStatus = 'available' | 'reserved' | 'consumed';

export interface VideoPassItem {
  passId: string;
  userId: string;
  productType: 'single_ai_video_pass';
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

export interface VideoPassSummaryResponse {
  success: boolean;
  checkoutConfigured?: boolean;
  availableCount: number;
  reservedCount: number;
  consumedCount: number;
  passes: VideoPassItem[];
}

async function getRequiredAuthHeaders(): Promise<HeadersInit> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with Google first.');
  }
  const token = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${token}`,
  };
}

/**
 * Mirrors server-verified 40s True AI Video ($9.99) Single Pass records into
 * /users/{userId}/videoPasses/{passId} so Firestore stays aligned with
 * the authoritative server-side Stripe webhook ledger.
 */
export async function syncPassesToFirestoreMirror(
  user: User,
  passes: VideoPassItem[]
): Promise<void> {
  if (!user?.uid || !Array.isArray(passes) || passes.length === 0) return;

  for (const pass of passes) {
    if (!pass.passId || pass.userId !== user.uid) continue;
    try {
      const ref = doc(db, 'users', user.uid, 'videoPasses', pass.passId);
      const snap = await getDoc(ref);
      const safeSessionId = pass.stripeSessionId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 180);
      if (!safeSessionId || safeSessionId.length < 8) continue;

      if (!snap.exists()) {
        await setDoc(ref, {
          passId: pass.passId,
          ownerId: user.uid,
          productType: 'single_ai_video_pass',
          stripeSessionId: safeSessionId,
          amountTotalCents: 999,
          currency: 'usd',
          status: pass.status,
          maxDurationSec: 40,
          succeededSceneCount: Math.max(0, Math.min(50, Math.round(pass.succeededSceneCount || 0))),
          grantedAtIso: (pass.grantedAtIso || new Date().toISOString()).slice(0, 40),
          ...(pass.reservedProjectId
            ? { reservedProjectId: pass.reservedProjectId.slice(0, 128) }
            : {}),
          ...(pass.consumedProjectId
            ? { consumedProjectId: pass.consumedProjectId.slice(0, 128) }
            : {}),
          ...(pass.consumedAtIso ? { consumedAtIso: pass.consumedAtIso.slice(0, 40) } : {}),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existing = snap.data();
        if (existing?.status === 'consumed') continue; // terminal lock in rules
        const nextSucceeded = Math.max(
          Number(existing?.succeededSceneCount || 0),
          Math.max(0, Math.min(50, Math.round(pass.succeededSceneCount || 0)))
        );
        const nextStatus =
          nextSucceeded > 0 && pass.status === 'available' ? 'consumed' : pass.status;
        const needsUpdate =
          existing?.status !== nextStatus ||
          Number(existing?.succeededSceneCount || 0) !== nextSucceeded ||
          (pass.consumedProjectId || '') !== (existing?.consumedProjectId || '');

        if (needsUpdate) {
          await updateDoc(ref, {
            status: nextStatus,
            succeededSceneCount: nextSucceeded,
            ...(pass.reservedProjectId
              ? { reservedProjectId: pass.reservedProjectId.slice(0, 128) }
              : {}),
            ...(pass.consumedProjectId
              ? { consumedProjectId: pass.consumedProjectId.slice(0, 128) }
              : {}),
            ...(pass.consumedAtIso ? { consumedAtIso: pass.consumedAtIso.slice(0, 40) } : {}),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch {
      // Non-fatal mirror failure; server ledger remains authoritative
    }
  }
}

export async function fetchMyVideoPasses(user: User): Promise<VideoPassSummaryResponse> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/passes/me', { headers });
  const data = (await res.json().catch(() => ({}))) as VideoPassSummaryResponse & {
    error?: string;
  };
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Failed to load video passes (HTTP ${res.status})`);
  }
  void syncPassesToFirestoreMirror(user, data.passes || []);
  return data;
}

export async function startSingleAiVideoPassCheckout(): Promise<{
  sessionId: string;
  url: string;
}> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/stripe/create-checkout-session', {
    method: 'POST',
    headers,
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    success?: boolean;
    sessionId?: string;
    url?: string;
    error?: string;
  };
  if (!res.ok || !data.success || !data.url || !data.sessionId) {
    throw new Error(data.error || `Could not start Stripe Checkout (HTTP ${res.status})`);
  }
  return { sessionId: data.sessionId, url: data.url };
}

export async function verifySingleAiVideoCheckoutSession(
  user: User,
  sessionId: string
): Promise<{
  status: 'granted' | 'pending' | 'ignored';
  granted?: boolean;
  duplicate?: boolean;
  availableCount: number;
  reservedCount: number;
  consumedCount: number;
  passes: VideoPassItem[];
  purchase?: VerifiedPurchaseConfirmation | null;
}> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/stripe/verify-session', {
    method: 'POST',
    headers,
    body: JSON.stringify({ sessionId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Could not verify payment session (HTTP ${res.status})`);
  }
  void syncPassesToFirestoreMirror(user, data.passes || []);
  return data;
}

export async function reserveSingleAiVideoPass(params: {
  projectId: string;
  durationSec: number;
  passId?: string;
}): Promise<{
  pass: VideoPassItem;
  availableCount: number;
  passes: VideoPassItem[];
}> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/passes/reserve', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success || !data.pass) {
    throw new Error(data.error || `Could not reserve video pass (HTTP ${res.status})`);
  }
  return data;
}

export async function finalizeSingleAiVideoPass(params: {
  passId: string;
  projectId?: string;
}): Promise<{
  action: 'consumed' | 'restored' | 'already_consumed' | 'not_found';
  availableCount: number;
  passes: VideoPassItem[];
}> {
  const headers = await getRequiredAuthHeaders();
  const res = await fetch('/api/passes/finalize', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Could not finalize video pass (HTTP ${res.status})`);
  }
  return data;
}
