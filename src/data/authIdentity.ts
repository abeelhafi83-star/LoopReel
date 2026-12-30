export interface AuthIdentityInput {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  providerData?: Array<{ providerId?: string | null; email?: string | null; displayName?: string | null }> | null;
}

export interface NormalizedAuthIdentity {
  uid: string;
  email: string;
  displayName: string;
  providerIds: string[];
  isAppleRelayEmail: boolean;
  hasUsableEmail: boolean;
}

export function isAppleRelayEmail(email?: string | null): boolean {
  return /@privaterelay\.appleid\.com$/i.test(String(email || '').trim());
}

/**
 * Firebase uid is the primary identity. Apple Hide My Email relay addresses
 * are valid contact emails, and a missing email must never block profile,
 * free-trial, or Stripe flows (Stripe uses client_reference_id=<uid>).
 */
export function normalizeAuthIdentity(user: AuthIdentityInput): NormalizedAuthIdentity {
  const providerIds = Array.from(
    new Set((user.providerData || []).map((p) => String(p.providerId || '').trim()).filter(Boolean))
  );
  const providerEmail = (user.providerData || []).find((p) => p.email)?.email || '';
  const email = String(user.email || providerEmail || '').trim().slice(0, 200);
  const providerName = (user.providerData || []).find((p) => p.displayName)?.displayName || '';
  const emailName = email && !isAppleRelayEmail(email) ? email.split('@')[0] : '';
  const displayName = String(user.displayName || providerName || emailName || 'Creator')
    .trim()
    .slice(0, 120) || 'Creator';
  return {
    uid: String(user.uid || '').trim(),
    email,
    displayName,
    providerIds,
    isAppleRelayEmail: isAppleRelayEmail(email),
    hasUsableEmail: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
  };
}

export function shouldUseRedirectForOAuth(userAgent?: string | null): boolean {
  const ua = String(userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : ''));
  return /Instagram|FBAN|FBAV|FB_IAB|TikTok|musical_ly|BytedanceWebview|Line\//i.test(ua);
}

export function isMetaInAppBrowser(userAgent?: string | null): boolean {
  const ua = String(userAgent || (typeof navigator !== 'undefined' ? navigator.userAgent : ''));
  return /Instagram|FBAN|FBAV|FB_IAB/i.test(ua);
}
