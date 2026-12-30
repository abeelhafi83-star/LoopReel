import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Request } from 'express';

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  providerIds: string[];
}

/** Apple/Google OAuth identity is verified even when email is relay/missing. */
export function hasVerifiedOAuthIdentity(user: VerifiedFirebaseUser | null | undefined): boolean {
  if (!user?.uid) return false;
  if (user.emailVerified) return true;
  return (user.providerIds || []).some((id) => id === 'apple.com' || id === 'google.com');
}

export const OWNER_ADMIN_EMAIL = 'abeelhafi83@gmail.com';

/**
 * Authoritative server-side owner check.
 * NEVER trusts client-supplied emails or flags — strictly verifies the
 * Firebase Auth ID token account returned by Google Identity Toolkit.
 */
export function isVerifiedOwnerUser(
  user: VerifiedFirebaseUser | null | undefined
): boolean {
  if (!user || !user.emailVerified || typeof user.email !== 'string') {
    return false;
  }
  return user.email.trim().toLowerCase() === OWNER_ADMIN_EMAIL;
}

interface CachedTokenEntry {
  user: VerifiedFirebaseUser;
  expiresAtMs: number;
}

const TOKEN_CACHE_TTL_MS = 2 * 60 * 1000;
const tokenCache = new Map<string, CachedTokenEntry>();

interface FirebaseAppletConfig {
  apiKey: string;
  projectId: string;
  firestoreDatabaseId: string;
}

let cachedFirebaseConfig: FirebaseAppletConfig | null = null;

function getFirebaseAppletConfig(): FirebaseAppletConfig {
  if (cachedFirebaseConfig !== null) return cachedFirebaseConfig;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw);
    cachedFirebaseConfig = {
      apiKey: typeof parsed?.apiKey === 'string' ? parsed.apiKey.trim() : '',
      projectId: typeof parsed?.projectId === 'string' ? parsed.projectId.trim() : '',
      firestoreDatabaseId:
        typeof parsed?.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
          ? parsed.firestoreDatabaseId.trim()
          : '(default)',
    };
  } catch {
    cachedFirebaseConfig = { apiKey: '', projectId: '', firestoreDatabaseId: '(default)' };
  }
  return cachedFirebaseConfig;
}

function getFirebaseWebApiKey(): string {
  return getFirebaseAppletConfig().apiKey;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Verifies a Firebase Auth ID token sent via `Authorization: Bearer <idToken>`
 * against Google Identity Toolkit (`accounts:lookup`) for this Firebase project.
 */
export async function verifyFirebaseRequest(req: Request): Promise<VerifiedFirebaseUser | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 20 || idToken.length > 8192) {
    return null;
  }

  const now = Date.now();
  const cacheKey = hashToken(idToken);
  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAtMs > now) {
    return cached.user;
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: controller.signal,
      }
    );

    if (!res.ok) {
      tokenCache.delete(cacheKey);
      return null;
    }

    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
        providerUserInfo?: Array<{ providerId?: string; email?: string }>;
      }>;
    };
    const account = data?.users?.[0];
    if (!account?.localId || account.disabled) {
      return null;
    }

    const providerIds = Array.from(
      new Set(
        (account.providerUserInfo || [])
          .map((provider) => String(provider.providerId || '').trim())
          .filter(Boolean)
      )
    );
    const providerEmail = (account.providerUserInfo || []).find((provider) => provider.email)?.email;
    const verified: VerifiedFirebaseUser = {
      uid: String(account.localId),
      email: typeof account.email === 'string' && account.email ? account.email : providerEmail || '',
      emailVerified: Boolean(account.emailVerified),
      providerIds,
    };

    // Prune cache occasionally to prevent unbounded growth
    if (tokenCache.size > 500) {
      for (const [k, entry] of tokenCache.entries()) {
        if (entry.expiresAtMs <= now) tokenCache.delete(k);
      }
    }

    tokenCache.set(cacheKey, {
      user: verified,
      expiresAtMs: now + TOKEN_CACHE_TTL_MS,
    });

    return verified;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export interface VerifiedUserCreditSnapshot {
  planTier: string;
  planSource: string;
  monthlyCredits: number;
  creditsUsed: number;
  paidCreditsRemaining: number;
}

function readFirestoreIntField(field: unknown): number {
  if (!field || typeof field !== 'object') return 0;
  const f = field as { integerValue?: string | number; doubleValue?: number };
  if (f.integerValue !== undefined) {
    const n = Number(f.integerValue);
    return Number.isFinite(n) ? Math.max(0, Math.round(n)) : 0;
  }
  if (typeof f.doubleValue === 'number' && Number.isFinite(f.doubleValue)) {
    return Math.max(0, Math.round(f.doubleValue));
  }
  return 0;
}

function readFirestoreStringField(field: unknown): string {
  if (!field || typeof field !== 'object') return '';
  const f = field as { stringValue?: string };
  return typeof f.stringValue === 'string' ? f.stringValue.trim() : '';
}

const PAID_PLAN_MAX_MONTHLY_CREDITS: Record<string, number> = {
  starter: 30,
  creator_daily: 150,
  agency_pro: 600,
};

/**
 * Reads the authenticated user's own `users/{uid}` Firestore profile via REST
 * using their verified Bearer ID token to inspect remaining paid plan credits.
 * Never trusts client request body values.
 */
export async function fetchVerifiedUserCreditSnapshot(
  req: Request,
  verified: VerifiedFirebaseUser
): Promise<VerifiedUserCreditSnapshot | null> {
  const authHeader = req.headers.authorization;
  if (typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  const cfg = getFirebaseAppletConfig();
  if (!idToken || !cfg.projectId || !verified.uid) {
    return null;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      cfg.projectId
    )}/databases/${encodeURIComponent(
      cfg.firestoreDatabaseId
    )}/documents/users/${encodeURIComponent(verified.uid)}`;
    const res = await fetch(url, {
      method: 'GET',
      headers: { Authorization: `Bearer ${idToken}` },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const doc = (await res.json().catch(() => null)) as {
      fields?: Record<string, unknown>;
    } | null;
    if (!doc?.fields) return null;

    const planTier = readFirestoreStringField(doc.fields.planTier) || 'starter';
    const planSource = readFirestoreStringField(doc.fields.planSource) || 'free';
    const rawMonthly = readFirestoreIntField(doc.fields.monthlyCredits);
    const creditsUsed = readFirestoreIntField(doc.fields.creditsUsed);
    const tierCap = PAID_PLAN_MAX_MONTHLY_CREDITS[planTier] ?? 0;
    const cappedMonthly = planSource === 'free' ? 0 : Math.min(rawMonthly, tierCap);
    const paidCreditsRemaining = Math.max(0, cappedMonthly - creditsUsed);

    return {
      planTier,
      planSource,
      monthlyCredits: cappedMonthly,
      creditsUsed,
      paidCreditsRemaining,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

