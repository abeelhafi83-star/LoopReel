import { User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';

export const FREE_TRIAL_MAX_DURATION_SEC = 60;
export const FREE_TRIAL_END_CARD_CONTEXT = 'free-trial' as const;
/** Deprecated: free scenes are clean; attribution is the end card only. */
export const FREE_TRIAL_WATERMARK_TEXT = '';

export interface FreeTrialState {
  loaded: boolean;
  eligible: boolean;
  used: boolean;
  reserved?: boolean;
  usedAtIso?: string;
}

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `trial_${Date.now().toString(36)}`;
}

/**
 * Checks both the authoritative server-side ledger and the immutable Firestore
 * /freeTrialUsage/{uid} record. If either says the free trial has been used,
 * the user is treated as used (cannot reuse).
 */
export async function fetchFreeTrialStatus(user: User): Promise<FreeTrialState> {
  if (!user?.uid) {
    return { loaded: true, eligible: false, used: false };
  }

  let serverUsed = false;
  let serverReserved = false;
  let serverEligible = true;
  let serverUsedAtIso: string | undefined;

  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/free-trial/me', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      if (data?.used === true || data?.status === 'used') {
        serverUsed = true;
        serverEligible = false;
        serverUsedAtIso = typeof data.usedAtIso === 'string' ? data.usedAtIso : undefined;
      } else if (data?.status === 'reserved') {
        serverReserved = true;
        serverEligible = false;
      } else if (data?.eligible === false) {
        serverEligible = false;
      }
    }
  } catch {
    // Fall back to Firestore check if backend is momentarily unreachable
  }

  let firestoreUsed = false;
  let firestoreUsedAtIso: string | undefined;
  try {
    const ref = doc(db, 'freeTrialUsage', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const d = snap.data();
      if (d?.used === true) {
        firestoreUsed = true;
        firestoreUsedAtIso = typeof d.usedAtIso === 'string' ? d.usedAtIso : undefined;
      }
    }
  } catch {
    // Non-fatal read error; server ledger remains authoritative
  }

  if (serverUsed || firestoreUsed) {
    return {
      loaded: true,
      eligible: false,
      used: true,
      usedAtIso: serverUsedAtIso || firestoreUsedAtIso,
    };
  }

  return {
    loaded: true,
    eligible: serverEligible,
    used: false,
    reserved: serverReserved,
  };
}

/**
 * Persists the immutable one-time free trial completion record in Firestore at
 * /freeTrialUsage/{uid}. Security rules forbid updating or deleting this doc.
 */
export async function recordFreeTrialUsedInFirestore(
  user: User,
  params: { projectId: string; durationSec: number }
): Promise<{ usedAtIso: string }> {
  const usedAtIso = new Date().toISOString();
  if (!user?.uid) return { usedAtIso };

  const safeProjectId = sanitizeDocId(params.projectId);
  const clampedDuration = Math.min(
    FREE_TRIAL_MAX_DURATION_SEC,
    Math.max(0.1, Number(params.durationSec) || 1)
  );

  try {
    const ref = doc(db, 'freeTrialUsage', user.uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const existingIso = snap.data()?.usedAtIso;
      return { usedAtIso: typeof existingIso === 'string' ? existingIso : usedAtIso };
    }

    await setDoc(ref, {
      userId: user.uid,
      used: true,
      projectId: safeProjectId,
      durationSec: parseFloat(clampedDuration.toFixed(1)),
      watermarked: false,
      endCardApplied: true,
      endCardContext: FREE_TRIAL_END_CARD_CONTEXT,
      usedAtIso,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Server ledger already permanently recorded the usage; ignore duplicate/permission races
  }

  return { usedAtIso };
}
