import crypto from 'crypto';
import type { Request } from 'express';

export interface CronAuthCheckResult {
  valid: boolean;
  configured: boolean;
  matchedSource?: string;
  candidateCount: number;
  hasAuthHeader: boolean;
  hasCronHeader: boolean;
}

/**
 * Normalizes a secret string by trimming whitespace/CR/LF and stripping a single
 * pair of matching outer quotes ("..." or '...') commonly introduced by .env
 * files or secret managers.
 */
export function normalizeCronSecretValue(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  let s = raw.trim();
  if (
    s.length >= 2 &&
    ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'")))
  ) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

/**
 * Collects all configured server-side cron secrets from environment variables.
 * Supports CRON_SECRET, AUTOPILOT_CRON_SECRET, CLOUD_SCHEDULER_SECRET, and SCHEDULER_CRON_SECRET.
 */
export function getConfiguredCronSecrets(
  env: Record<string, string | undefined> = process.env
): string[] {
  const candidates = [
    env.CRON_SECRET,
    env.AUTOPILOT_CRON_SECRET,
    env.CLOUD_SCHEDULER_SECRET,
    env.SCHEDULER_CRON_SECRET,
  ]
    .map((v) => normalizeCronSecretValue(v))
    .filter(Boolean);
  return Array.from(new Set(candidates));
}

function readHeaderValues(
  headers: Record<string, string | string[] | undefined>,
  name: string
): string[] {
  const val = headers[name.toLowerCase()];
  if (!val) return [];
  return (Array.isArray(val) ? val : [val])
    .map((v) => String(v || '').trim())
    .filter(Boolean);
}

/**
 * Extracts ALL candidate cron tokens from an incoming request without
 * short-circuiting. This prevents Cloud Run / Cloud Scheduler OIDC
 * `Authorization: Bearer <oidc_jwt>` headers from shadowing a valid
 * `X-Cron-Secret` or `X-Autopilot-Cron-Secret` header.
 */
export function extractCronCandidateTokens(
  req: Pick<Request, 'headers' | 'body'>
): Array<{ source: string; token: string }> {
  const headers = (req.headers || {}) as Record<string, string | string[] | undefined>;
  const found: Array<{ source: string; token: string }> = [];
  const seen = new Set<string>();

  const push = (source: string, raw: unknown) => {
    const normalized = normalizeCronSecretValue(raw);
    if (!normalized) return;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      found.push({ source, token: normalized });
    }
    if (/^Bearer\s+/i.test(normalized)) {
      const stripped = normalizeCronSecretValue(normalized.replace(/^Bearer\s+/i, ''));
      if (stripped && !seen.has(stripped)) {
        seen.add(stripped);
        found.push({ source: `${source}:bearer`, token: stripped });
      }
    }
  };

  // Explicit cron / scheduler headers first (survive Cloud Run OIDC Authorization headers)
  const cronHeaders = [
    'x-cron-secret',
    'x-autopilot-cron-secret',
    'x-scheduler-secret',
    'x-loopreel-cron-secret',
    'x-api-key',
  ];
  for (const h of cronHeaders) {
    for (const v of readHeaderValues(headers, h)) {
      push(h, v);
    }
  }

  // Standard Authorization & GCP forwarded authorization headers
  for (const h of ['authorization', 'x-forwarded-authorization']) {
    for (const v of readHeaderValues(headers, h)) {
      push(h, v);
    }
  }

  // Optional JSON POST body secret field (never in URL query logs)
  const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : null;
  if (body) {
    push('body.cronSecret', body.cronSecret);
    push('body.cron_secret', body.cron_secret);
    push('body.secret', body.secret);
  }

  return found;
}

/**
 * Constant-time SHA-256 comparison across every candidate token and every
 * configured CRON_SECRET / AUTOPILOT_CRON_SECRET so neither secret bytes nor
 * secret length leak via timing.
 */
export function verifyCronSecretRequest(
  req: Pick<Request, 'headers' | 'body'>,
  env: Record<string, string | undefined> = process.env
): CronAuthCheckResult {
  const headers = (req.headers || {}) as Record<string, string | string[] | undefined>;
  const hasAuthHeader = Boolean(headers.authorization || headers['x-forwarded-authorization']);
  const hasCronHeader = Boolean(
    headers['x-cron-secret'] ||
      headers['x-autopilot-cron-secret'] ||
      headers['x-scheduler-secret'] ||
      headers['x-loopreel-cron-secret']
  );

  const expectedSecrets = getConfiguredCronSecrets(env);
  if (expectedSecrets.length === 0) {
    return {
      valid: false,
      configured: false,
      candidateCount: 0,
      hasAuthHeader,
      hasCronHeader,
    };
  }

  const candidates = extractCronCandidateTokens(req);
  if (candidates.length === 0) {
    return {
      valid: false,
      configured: true,
      candidateCount: 0,
      hasAuthHeader,
      hasCronHeader,
    };
  }

  const expectedHashes = expectedSecrets.map((secret) =>
    crypto.createHash('sha256').update(secret, 'utf-8').digest()
  );

  let matchedSource: string | undefined;
  for (const candidate of candidates) {
    const providedHash = crypto.createHash('sha256').update(candidate.token, 'utf-8').digest();
    for (const expectedHash of expectedHashes) {
      if (crypto.timingSafeEqual(providedHash, expectedHash) && !matchedSource) {
        matchedSource = candidate.source;
      }
    }
  }

  return {
    valid: Boolean(matchedSource),
    configured: true,
    matchedSource,
    candidateCount: candidates.length,
    hasAuthHeader,
    hasCronHeader,
  };
}
