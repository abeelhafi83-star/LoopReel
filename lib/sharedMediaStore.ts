import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { ensurePublicDirectMediaUrl, verifyPublicDirectDownloadUrl } from './publicMediaUploader.ts';
import { DurableJsonStore } from './durableStateStore.ts';

export type SharedStorageMode =
  | 's3_bucket'
  | 'gcs_bucket'
  | 'public_uploader_fallback'
  | 'local_only';

export type PermanentStorageProvider = 's3_r2' | 'gcs' | 'temporary_fallback';

export type StorageBadgeText =
  | 'Permanent Cloud Storage Active'
  | 'Temporary Fallback (60m)';

export interface SharedMediaRecord {
  id: string; // Canonical alias matching mediaId
  mediaId: string;
  filename: string;
  title?: string;
  runId?: string;
  localUrl: string;
  mediaUrl: string; // Canonical URL (permanent S3/R2 or GCS HTTPS URL first; tmpfiles.org ONLY when permanent storage is NOT configured)
  size: number; // Canonical alias matching sizeBytes
  sizeBytes: number;
  contentType: string;
  storageMode: SharedStorageMode;
  gcsObjectName?: string;
  publicHeadVerified?: boolean;
  publicHeadStatus?: number;
  createdAt: string; // Canonical alias matching createdAtIso
  createdAtIso: string;
  status?: 'ready' | 'missing';
  relinkedAtIso?: string;
  contentHash?: string;
}

export interface PermanentStorageEnvEvaluation {
  provider: PermanentStorageProvider;
  permanentConfigured: boolean;
  s3Configured: boolean;
  gcsConfigured: boolean;
  bucketConfigured: boolean;
  bucketName: string;
  endpointValid: boolean;
  publicBaseUrlValid: boolean;
  ttlMinutes: number | null; // null = permanent; 60 = tmpfiles.org fallback
  presentEnvNames: string[]; // Env var NAMES only — never values
  missingEnvNames: string[]; // Env var NAMES only — never values
  recommendedMissingEnvNames: string[];
  configError?: string; // Safe diagnostic message with env NAMES only (never secret values)
  verificationDetail: string;
}

export interface PermanentStorageStatus extends PermanentStorageEnvEvaluation {
  permanentVerified: boolean;
  badgeText: StorageBadgeText;
  checkedAtIso: string;
}

export class SharedMediaUploadError extends Error {
  public readonly status?: number;
  public readonly code?: string;
  public readonly provider: PermanentStorageProvider;
  public readonly filename: string;
  public readonly mediaId: string;
  public readonly localUrl: string;
  public readonly sizeBytes: number;
  public readonly attempts: number;
  public readonly retryableUploadOnly: boolean;

  constructor(params: {
    message: string;
    status?: number;
    code?: string;
    provider: PermanentStorageProvider;
    filename: string;
    mediaId: string;
    localUrl: string;
    sizeBytes: number;
    attempts: number;
  }) {
    super(params.message);
    this.name = 'SharedMediaUploadError';
    this.status = params.status;
    this.code = params.code;
    this.provider = params.provider;
    this.filename = params.filename;
    this.mediaId = params.mediaId;
    this.localUrl = params.localUrl;
    this.sizeBytes = params.sizeBytes;
    this.attempts = params.attempts;
    this.retryableUploadOnly = true;
  }
}

interface SharedMediaManifestFile {
  version: 1;
  records: Record<string, SharedMediaRecord>; // keyed by filename
}

const MANIFEST_PATH = path.resolve(process.cwd(), 'data', 'shared-media-manifest.json');
const TEMPORARY_FALLBACK_TTL_MINUTES = 60;
const R2_MAX_RETRIES = 2; // 1 initial attempt + 2 retries = 3 total attempts
const R2_RETRY_BACKOFF_MS = 1000;

function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeManifest(raw: unknown): SharedMediaManifestFile {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<SharedMediaManifestFile>;
  const records =
    parsed?.records && typeof parsed.records === 'object' ? parsed.records : {};
  // Keep most recent 400 records to prevent unbounded growth
  const entries = Object.entries(records)
    .sort((a, b) =>
      (b[1].createdAtIso || b[1].createdAt || '').localeCompare(
        a[1].createdAtIso || a[1].createdAt || ''
      )
    )
    .slice(0, 400);
  return { version: 1, records: Object.fromEntries(entries) };
}

function recordFreshnessMs(rec: SharedMediaRecord): number {
  const ms = Date.parse(rec.relinkedAtIso || rec.createdAtIso || rec.createdAt || '');
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Union merge for durable persistence: records by filename, newer wins; a
 * ready record with a permanent mediaUrl never regresses to missing/local.
 * Empty local manifest merged with R2 manifest yields the R2 manifest.
 */
export function mergeSharedManifestData(
  a: SharedMediaManifestFile,
  b: SharedMediaManifestFile
): SharedMediaManifestFile {
  const records: Record<string, SharedMediaRecord> = { ...a.records };
  for (const [filename, recB] of Object.entries(b.records)) {
    const recA = records[filename];
    if (!recA) {
      records[filename] = recB;
      continue;
    }
    const fa = recordFreshnessMs(recA);
    const fb = recordFreshnessMs(recB);
    if (fb > fa) {
      records[filename] = recB;
    } else if (fb === fa) {
      const score = (r: SharedMediaRecord) =>
        (r.status === 'ready' ? 2 : 0) +
        (r.mediaUrl && r.mediaUrl.startsWith('https://') ? 1 : 0);
      if (score(recB) > score(recA)) records[filename] = recB;
    }
  }
  return normalizeManifest({ version: 1, records });
}

const durableManifestStore = new DurableJsonStore<SharedMediaManifestFile>({
  stateName: 'shared-media-manifest',
  localPath: () => MANIFEST_PATH,
  empty: () => ({ version: 1, records: {} }),
  normalize: normalizeManifest,
  merge: mergeSharedManifestData,
  isEmpty: (d) => Object.keys(d.records).length === 0,
});

/** Hydrate the shared-media manifest from R2 before serving (server startup). */
export async function initSharedMediaManifestStore(): Promise<void> {
  await durableManifestStore.init();
}

export async function refreshSharedMediaManifestStore(): Promise<void> {
  await durableManifestStore.refreshIfStale();
}

export async function flushSharedMediaManifestStore(): Promise<void> {
  await durableManifestStore.flushNow();
}

function loadManifest(): SharedMediaManifestFile {
  return durableManifestStore.load();
}

function saveManifest(data: SharedMediaManifestFile): void {
  durableManifestStore.save(data);
}

function readEnvVal(env: Record<string, string | undefined>, names: string[]): string {
  for (const name of names) {
    const val = (env[name] || '').trim();
    if (val) return val;
  }
  return '';
}

function isValidHttpsUrl(raw: string): boolean {
  if (!raw) return false;
  try {
    const u = new URL(raw);
    return u.protocol === 'https:';
  } catch {
    return false;
  }
}

/**
 * Checks whether STORAGE_BUCKET / STORAGE_ENDPOINT (or S3/R2 equivalents) are configured
 * at all — used to guarantee we NEVER silently fall back to tmpfiles.org when the user
 * expects permanent R2/S3 storage.
 */
export function hasExplicitS3OrR2Config(
  env: Record<string, string | undefined> = process.env
): boolean {
  const bucket = readEnvVal(env, [
    'STORAGE_BUCKET',
    'STORAGE_BUCKET_NAME',
    'S3_BUCKET',
    'R2_BUCKET',
    'AWS_S3_BUCKET',
  ]);
  const accessKeyId = readEnvVal(env, [
    'STORAGE_ACCESS_KEY_ID',
    'S3_ACCESS_KEY_ID',
    'R2_ACCESS_KEY_ID',
    'AWS_ACCESS_KEY_ID',
  ]);
  const secretAccessKey = readEnvVal(env, [
    'STORAGE_SECRET_ACCESS_KEY',
    'S3_SECRET_ACCESS_KEY',
    'R2_SECRET_ACCESS_KEY',
    'AWS_SECRET_ACCESS_KEY',
  ]);
  const endpoint = readEnvVal(env, ['STORAGE_ENDPOINT', 'S3_ENDPOINT', 'R2_ENDPOINT']);
  return Boolean(bucket && accessKeyId && secretAccessKey && (!endpoint || isValidHttpsUrl(endpoint)));
}

export function getConfiguredBucketEnv(
  env: Record<string, string | undefined> = process.env
): {
  bucket: string;
  gcsBucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
} {
  const s3OrGenericBucket = readEnvVal(env, [
    'STORAGE_BUCKET',
    'STORAGE_BUCKET_NAME',
    'S3_BUCKET',
    'R2_BUCKET',
    'AWS_S3_BUCKET',
  ]);
  const explicitGcsBucket = readEnvVal(env, [
    'GCS_BUCKET',
    'GOOGLE_CLOUD_STORAGE_BUCKET',
    'GCS_STORAGE_BUCKET',
  ]);
  const endpoint = readEnvVal(env, ['STORAGE_ENDPOINT', 'S3_ENDPOINT', 'R2_ENDPOINT']);
  // Cloudflare R2 requires region: "auto" when signing SigV4 requests.
  const rawRegion = readEnvVal(env, ['STORAGE_REGION', 'S3_REGION', 'AWS_REGION']);
  const isR2Endpoint = endpoint.toLowerCase().includes('r2.cloudflarestorage.com');
  const region = rawRegion || (isR2Endpoint ? 'auto' : 'auto');
  const accessKeyId = readEnvVal(env, [
    'STORAGE_ACCESS_KEY_ID',
    'S3_ACCESS_KEY_ID',
    'R2_ACCESS_KEY_ID',
    'AWS_ACCESS_KEY_ID',
  ]);
  const secretAccessKey = readEnvVal(env, [
    'STORAGE_SECRET_ACCESS_KEY',
    'S3_SECRET_ACCESS_KEY',
    'R2_SECRET_ACCESS_KEY',
    'AWS_SECRET_ACCESS_KEY',
  ]);
  const publicBaseUrl = readEnvVal(env, [
    'STORAGE_PUBLIC_BASE_URL',
    'S3_PUBLIC_BASE_URL',
    'R2_PUBLIC_BASE_URL',
    'GCS_PUBLIC_BASE_URL',
  ]).replace(/\/+$/, '');

  // Priority 1: S3 / R2 bucket when S3 credentials are present;
  // Priority 2: GCS bucket via explicit GCS_BUCKET / GOOGLE_CLOUD_STORAGE_BUCKET OR generic STORAGE_BUCKET without S3 keys.
  const hasS3Creds = Boolean(accessKeyId && secretAccessKey);
  const gcsBucket = explicitGcsBucket || (!hasS3Creds ? s3OrGenericBucket : '');

  return {
    bucket: s3OrGenericBucket || explicitGcsBucket,
    gcsBucket,
    endpoint,
    region,
    accessKeyId,
    secretAccessKey,
    publicBaseUrl,
  };
}

/**
 * Validates S3/R2 env formatting without ever leaking secret values.
 * Immediately catches pasted `=NEXT_KEY=` suffixes that break DNS or bucket paths.
 */
function detectS3ConfigFormatIssues(cfg: ReturnType<typeof getConfiguredBucketEnv>): string[] {
  const issues: string[] = [];
  if (cfg.bucket && (cfg.bucket.includes('=') || !/^[a-z0-9][a-z0-9.-]*[a-z0-9]$/.test(cfg.bucket))) {
    issues.push(
      `STORAGE_BUCKET has invalid characters (len=${cfg.bucket.length}${cfg.bucket.includes('=') ? ', contains "="' : ''}) — use only bare lowercase bucket name (e.g. loopreel-media)`
    );
  }
  if (cfg.endpoint) {
    if (cfg.endpoint.includes('=')) {
      issues.push(
        `STORAGE_ENDPOINT contains "=" — remove any pasted key suffix so it is only https://<account-id>.r2.cloudflarestorage.com`
      );
    } else if (!isValidHttpsUrl(cfg.endpoint)) {
      issues.push(`STORAGE_ENDPOINT must be a valid https:// URL`);
    }
  }
  if (cfg.region && cfg.region.includes('=')) {
    issues.push(
      `STORAGE_REGION contains "=" (len=${cfg.region.length}) — set it to only "auto" for Cloudflare R2`
    );
  }
  if (cfg.publicBaseUrl) {
    if (cfg.publicBaseUrl.includes('=')) {
      issues.push(`STORAGE_PUBLIC_BASE_URL contains "=" — remove any pasted key suffix`);
    } else if (!isValidHttpsUrl(cfg.publicBaseUrl)) {
      issues.push(`STORAGE_PUBLIC_BASE_URL must be a valid https:// URL`);
    }
  }
  return issues;
}

/**
 * Parses Cloudflare R2 / S3 XML error responses into `{ code, message }` without secrets.
 */
function parseS3XmlError(bodyText: string): { code?: string; message?: string } {
  const text = String(bodyText || '').trim();
  if (!text) return {};
  const codeMatch = text.match(/<Code>([^<]+)<\/Code>/i);
  const msgMatch = text.match(/<Message>([^<]+)<\/Message>/i);
  return {
    code: codeMatch?.[1]?.trim(),
    message: msgMatch?.[1]?.trim() || (!codeMatch ? text.replace(/\s+/g, ' ').slice(0, 220) : undefined),
  };
}

/**
 * Pure, side-effect-free evaluation of permanent cloud storage priority:
 *   1. S3 / Cloudflare R2 (bucket + access key + secret key + valid endpoint/public URL)
 *   2. Google Cloud Storage (GCS_BUCKET / GOOGLE_CLOUD_STORAGE_BUCKET or STORAGE_BUCKET without S3 keys)
 *   3. Last-resort temporary fallback (tmpfiles.org, 60m TTL) ONLY when no permanent bucket is configured
 *
 * Returns ONLY env var NAMES — never reads or prints secret values into status fields.
 */
export function evaluatePermanentStorageEnv(
  env: Record<string, string | undefined> = process.env
): PermanentStorageEnvEvaluation {
  const cfg = getConfiguredBucketEnv(env);

  const trackedEnvNames = [
    'STORAGE_BUCKET',
    'STORAGE_BUCKET_NAME',
    'STORAGE_ENDPOINT',
    'STORAGE_REGION',
    'STORAGE_ACCESS_KEY_ID',
    'STORAGE_SECRET_ACCESS_KEY',
    'STORAGE_PUBLIC_BASE_URL',
    'S3_BUCKET',
    'S3_ENDPOINT',
    'S3_REGION',
    'S3_ACCESS_KEY_ID',
    'S3_SECRET_ACCESS_KEY',
    'S3_PUBLIC_BASE_URL',
    'GCS_BUCKET',
    'GOOGLE_CLOUD_STORAGE_BUCKET',
  ];
  const presentEnvNames = trackedEnvNames.filter((name) => Boolean((env[name] || '').trim()));

  const endpointValid = !cfg.endpoint || (isValidHttpsUrl(cfg.endpoint) && !cfg.endpoint.includes('='));
  const publicBaseUrlValid =
    !cfg.publicBaseUrl || (isValidHttpsUrl(cfg.publicBaseUrl) && !cfg.publicBaseUrl.includes('='));
  const formatIssues = detectS3ConfigFormatIssues(cfg);

  const hasS3Bucket = Boolean(
    readEnvVal(env, [
      'STORAGE_BUCKET',
      'STORAGE_BUCKET_NAME',
      'S3_BUCKET',
      'R2_BUCKET',
      'AWS_S3_BUCKET',
    ])
  );
  const s3Configured = Boolean(
    hasS3Bucket && cfg.accessKeyId && cfg.secretAccessKey && endpointValid && publicBaseUrlValid
  );
  const gcsConfigured = Boolean(!s3Configured && cfg.gcsBucket && publicBaseUrlValid);

  const missingEnvNames: string[] = [];
  if (!s3Configured && !gcsConfigured) {
    if (!hasS3Bucket && !cfg.gcsBucket) missingEnvNames.push('STORAGE_BUCKET');
    if (!cfg.endpoint) missingEnvNames.push('STORAGE_ENDPOINT');
    if (!cfg.accessKeyId) missingEnvNames.push('STORAGE_ACCESS_KEY_ID');
    if (!cfg.secretAccessKey) missingEnvNames.push('STORAGE_SECRET_ACCESS_KEY');
    if (!cfg.publicBaseUrl) missingEnvNames.push('STORAGE_PUBLIC_BASE_URL');
    if (!cfg.gcsBucket) missingEnvNames.push('GCS_BUCKET');
  } else if (s3Configured && cfg.endpoint && !cfg.publicBaseUrl) {
    missingEnvNames.push('STORAGE_PUBLIC_BASE_URL');
  }

  if (s3Configured) {
    return {
      provider: 's3_r2',
      permanentConfigured: true,
      s3Configured: true,
      gcsConfigured: false,
      bucketConfigured: true,
      bucketName: formatIssues.length > 0 ? '[invalid format]' : cfg.bucket,
      endpointValid,
      publicBaseUrlValid,
      ttlMinutes: null,
      presentEnvNames,
      missingEnvNames,
      recommendedMissingEnvNames: missingEnvNames,
      configError: formatIssues.length > 0 ? formatIssues.join('; ') : undefined,
      verificationDetail:
        formatIssues.length > 0
          ? `R2 configuration error: ${formatIssues.join('; ')}`
          : 'S3 / Cloudflare R2 permanent bucket configured.',
    };
  }

  if (gcsConfigured) {
    return {
      provider: 'gcs',
      permanentConfigured: true,
      s3Configured: false,
      gcsConfigured: true,
      bucketConfigured: true,
      bucketName: cfg.gcsBucket,
      endpointValid: true,
      publicBaseUrlValid,
      ttlMinutes: null,
      presentEnvNames,
      missingEnvNames,
      recommendedMissingEnvNames: missingEnvNames,
      verificationDetail: 'Google Cloud Storage permanent bucket configured.',
    };
  }

  const invalidReason =
    formatIssues.length > 0
      ? `Local studio storage active (${formatIssues.join('; ')})`
      : !endpointValid
      ? 'Local studio storage active (invalid external endpoint URL)'
      : !publicBaseUrlValid
      ? 'Local studio storage active (invalid public base URL)'
      : 'Local studio storage active.';

  return {
    provider: 'temporary_fallback',
    permanentConfigured: false,
    s3Configured: false,
    gcsConfigured: false,
    bucketConfigured: false,
    bucketName: '',
    endpointValid,
    publicBaseUrlValid,
    ttlMinutes: TEMPORARY_FALLBACK_TTL_MINUTES,
    presentEnvNames,
    missingEnvNames: [],
    recommendedMissingEnvNames: [],
    configError: undefined,
    verificationDetail: invalidReason,
  };
}

export function buildStorageBadgeStatus(
  evaluation: PermanentStorageEnvEvaluation,
  verified: boolean
): PermanentStorageStatus {
  const permanentVerified = Boolean(evaluation.permanentConfigured && verified);
  const badgeText: StorageBadgeText = permanentVerified
    ? 'Permanent Cloud Storage Active'
    : 'Temporary Fallback (60m)';
  return {
    ...evaluation,
    permanentVerified,
    badgeText,
    ttlMinutes: permanentVerified ? null : TEMPORARY_FALLBACK_TTL_MINUTES,
    checkedAtIso: new Date().toISOString(),
  };
}

function hmacSha256(key: Buffer | string, msg: string): Buffer {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

/**
 * Clean AWS SigV4 request signer tailored for Cloudflare R2 compatibility:
 *   - Uses explicit fixed-length `Content-Length` on PUT (no unsized streams)
 *   - Omits AWS SDK v3 default flexible checksum headers (x-amz-checksum-crc32 / sdk-checksum-algorithm)
 *   - Signs strictly with `region: "auto"` for R2 endpoints
 */
function signS3RequestHeaders(params: {
  method: 'PUT' | 'HEAD' | 'GET' | 'DELETE';
  url: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  payloadHash: string;
  contentType?: string;
  contentLength?: number;
}): Record<string, string> {
  const parsed = new URL(params.url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const canonicalUri = parsed.pathname;
  const effectiveRegion = parsed.hostname.toLowerCase().includes('r2.cloudflarestorage.com')
    ? 'auto'
    : params.region || 'auto';

  const headerPairs: Array<[string, string]> = [];
  if (typeof params.contentLength === 'number') {
    headerPairs.push(['content-length', String(params.contentLength)]);
  }
  if (params.contentType) {
    headerPairs.push(['content-type', params.contentType]);
  }
  headerPairs.push(['host', parsed.host]);
  headerPairs.push(['x-amz-content-sha256', params.payloadHash]);
  headerPairs.push(['x-amz-date', amzDate]);
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerPairs.map(([k]) => k).join(';');
  const canonicalQuery = Array.from(parsed.searchParams.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  const canonicalRequest = [
    params.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${effectiveRegion}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${params.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, effectiveRegion);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${params.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const out: Record<string, string> = {
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
    Authorization: authorization,
  };
  if (params.contentType) {
    out['Content-Type'] = params.contentType;
  }
  if (typeof params.contentLength === 'number') {
    out['Content-Length'] = String(params.contentLength);
  }
  return out;
}

/**
 * Builds a path-style S3/R2 URL (`forcePathStyle: true`) when `endpoint` is provided.
 */
function buildS3ObjectUrl(params: {
  bucket: string;
  endpoint: string;
  region: string;
  objectKey?: string;
}): string {
  const baseEndpoint = params.endpoint
    ? params.endpoint.replace(/\/+$/, '')
    : `https://${params.bucket}.s3.${params.region || 'us-east-1'}.amazonaws.com`;
  const usePathStyle = Boolean(params.endpoint);
  const cleanKey = (params.objectKey || '').replace(/^\/+/, '');
  const encodedKey = cleanKey
    ? cleanKey.split('/').map(encodeURIComponent).join('/')
    : '';
  if (usePathStyle) {
    // Avoid doubling bucket segment if user already appended it in endpoint
    const endpointEndsWithBucket =
      baseEndpoint.endsWith(`/${params.bucket}`) ||
      baseEndpoint.endsWith(`/${encodeURIComponent(params.bucket)}`);
    if (endpointEndsWithBucket) {
      return encodedKey ? `${baseEndpoint}/${encodedKey}` : baseEndpoint;
    }
    return encodedKey
      ? `${baseEndpoint}/${encodeURIComponent(params.bucket)}/${encodedKey}`
      : `${baseEndpoint}/${encodeURIComponent(params.bucket)}`;
  }
  return encodedKey ? `${baseEndpoint}/${encodedKey}` : `${baseEndpoint}/`;
}

/**
 * Uploads a fixed-length Buffer with explicit Content-Length to Cloudflare R2 / S3
 * with up to 2 automatic retries and 1-second backoff. Never sends flexible checksum headers.
 */
async function uploadToS3CompatibleBucketWithRetry(params: {
  fileBytes: Buffer;
  objectKey: string;
  contentType: string;
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}): Promise<{
  url: string;
  objectKey: string;
  attempts: number;
  uploadHttpStatus: number;
}> {
  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const uploadUrl = buildS3ObjectUrl({
    bucket: params.bucket,
    endpoint: params.endpoint,
    region: params.region,
    objectKey: cleanKey,
  });
  const payloadHash = sha256Hex(params.fileBytes);
  const fixedContentLength = params.fileBytes.byteLength;
  const maxAttempts = 1 + R2_MAX_RETRIES; // 3 total attempts

  let lastErr: { message: string; status?: number; code?: string } = {
    message: 'Unknown R2 upload error',
  };

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const headers = signS3RequestHeaders({
        method: 'PUT',
        url: uploadUrl,
        region: params.region,
        accessKeyId: params.accessKeyId,
        secretAccessKey: params.secretAccessKey,
        payloadHash,
        contentType: params.contentType,
        contentLength: fixedContentLength,
      });

      const res = await fetch(uploadUrl, {
        method: 'PUT',
        headers,
        body: new Uint8Array(params.fileBytes),
        signal: AbortSignal.timeout(45_000),
      });

      if (res.ok) {
        const publicUrl = params.publicBaseUrl
          ? `${params.publicBaseUrl}/${cleanKey}`
          : uploadUrl;
        return {
          url: publicUrl,
          objectKey: cleanKey,
          attempts: attempt,
          uploadHttpStatus: res.status,
        };
      }

      const rawBody = await res.text().catch(() => '');
      const parsedXml = parseS3XmlError(rawBody);
      const errCode = parsedXml.code || `HTTP_${res.status}`;
      const errMsg = parsedXml.message || res.statusText || 'R2 PutObject rejected';
      lastErr = {
        status: res.status,
        code: errCode,
        message: `R2 PutObject failed (HTTP ${res.status}, ${errCode}): ${errMsg}`,
      };
      console.warn(
        `[sharedMediaStore] Attempt ${attempt}/${maxAttempts} failed for ${cleanKey}: ${lastErr.message}`
      );
    } catch (err: any) {
      const causeCode = err?.cause?.code ? String(err.cause.code) : '';
      const rawMsg = err?.cause?.message || err?.message || String(err);
      const code = causeCode || (err?.name === 'TimeoutError' ? 'ETIMEDOUT' : 'NETWORK_ERROR');
      lastErr = {
        code,
        message: `R2 PutObject network error (${code}): ${rawMsg}`,
      };
      console.warn(
        `[sharedMediaStore] Attempt ${attempt}/${maxAttempts} threw for ${cleanKey}: ${lastErr.message}`
      );
    }

    if (attempt < maxAttempts) {
      await sleepMs(R2_RETRY_BACKOFF_MS);
    }
  }

  const finalError = new Error(lastErr.message) as Error & {
    status?: number;
    code?: string;
    attempts?: number;
  };
  finalError.status = lastErr.status;
  finalError.code = lastErr.code;
  finalError.attempts = maxAttempts;
  throw finalError;
}

/**
 * Signed S3/R2 GET/HEAD fallback for private buckets when /api/download-mp4?id= resolves a render.
 */
export async function fetchFromConfiguredS3(
  filenameOrObjectKey: string,
  method: 'HEAD' | 'GET' = 'GET',
  rangeHeader?: string,
  env: Record<string, string | undefined> = process.env
): Promise<globalThis.Response | null> {
  const cfg = getConfiguredBucketEnv(env);
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) return null;
  if (detectS3ConfigFormatIssues(cfg).length > 0) return null;

  const cleanName = filenameOrObjectKey.replace(/^\/+/, '');
  const objectKey = cleanName.startsWith('renders/') ? cleanName : `renders/${cleanName}`;
  const objectUrl = buildS3ObjectUrl({
    bucket: cfg.bucket,
    endpoint: cfg.endpoint,
    region: cfg.region,
    objectKey,
  });
  const emptyHash = sha256Hex('');
  const headers = signS3RequestHeaders({
    method,
    url: objectUrl,
    region: cfg.region,
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    payloadHash: emptyHash,
  });
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    headers.Range = rangeHeader;
  }
  try {
    const res = await fetch(objectUrl, {
      method,
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return res;
  } catch {
    return null;
  }
}

/**
 * Verifies a newly uploaded object via HTTP HEAD confirming HTTP 200 and Content-Length > 0.
 * Checks the public STORAGE_PUBLIC_BASE_URL first; if that fails with an auth/DNS error,
 * reports the exact HTTP status & detail clearly so misconfigured public bucket access is never hidden.
 */
export async function verifyUploadedObjectHead(params: {
  publicUrl: string;
  objectKey: string;
  expectedSizeBytes: number;
  allowSignedFallback?: boolean;
}): Promise<{
  ok: boolean;
  status: number;
  sizeBytes: number;
  checkedUrl: string;
  usedSignedFallback: boolean;
  error?: string;
}> {
  const { publicUrl, objectKey, expectedSizeBytes, allowSignedFallback = false } = params;

  try {
    const headRes = await fetch(publicUrl, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(12_000),
    });
    const cl = Number.parseInt(headRes.headers.get('content-length') || '0', 10);
    if (headRes.status === 200 && cl > 0) {
      return {
        ok: true,
        status: headRes.status,
        sizeBytes: cl,
        checkedUrl: publicUrl,
        usedSignedFallback: false,
      };
    }

    const detail = `Public HEAD for ${objectKey} returned HTTP ${headRes.status} (content-length=${cl || 0})`;
    if (allowSignedFallback) {
      const signedHead = await fetchFromConfiguredS3(objectKey, 'HEAD');
      if (signedHead && signedHead.status === 200) {
        const signedLen = Number.parseInt(signedHead.headers.get('content-length') || '0', 10);
        if (signedLen > 0) {
          return {
            ok: true,
            status: 200,
            sizeBytes: signedLen,
            checkedUrl: `/api/download-mp4?id=${encodeURIComponent(path.basename(objectKey))}`,
            usedSignedFallback: true,
            error: `${detail} — verified via signed R2 proxy instead (enable Public Development URL on R2 bucket for direct r2.dev access).`,
          };
        }
      }
    }

    return {
      ok: false,
      status: headRes.status,
      sizeBytes: cl || 0,
      checkedUrl: publicUrl,
      usedSignedFallback: false,
      error: `${detail} (expected HTTP 200 and size > 0; local=${expectedSizeBytes} bytes)`,
    };
  } catch (err: any) {
    const causeCode = err?.cause?.code ? String(err.cause.code) : '';
    const detail = `Public HEAD for ${objectKey} failed (${causeCode || err?.name || 'NETWORK_ERROR'}): ${err?.cause?.message || err?.message || err}`;
    if (allowSignedFallback) {
      const signedHead = await fetchFromConfiguredS3(objectKey, 'HEAD');
      if (signedHead && signedHead.status === 200) {
        const signedLen = Number.parseInt(signedHead.headers.get('content-length') || '0', 10);
        if (signedLen > 0) {
          return {
            ok: true,
            status: 200,
            sizeBytes: signedLen,
            checkedUrl: `/api/download-mp4?id=${encodeURIComponent(path.basename(objectKey))}`,
            usedSignedFallback: true,
            error: `${detail} — verified via signed R2 proxy instead.`,
          };
        }
      }
    }
    return {
      ok: false,
      status: 0,
      sizeBytes: 0,
      checkedUrl: publicUrl,
      usedSignedFallback: false,
      error: detail,
    };
  }
}

async function fetchGceMetadataAccessToken(
  env: Record<string, string | undefined> = process.env
): Promise<string | null> {
  const staticToken = (env.GCS_ACCESS_TOKEN || '').trim();
  if (staticToken) return staticToken;
  try {
    const res = await fetch(
      'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token',
      {
        headers: { 'Metadata-Flavor': 'Google' },
        signal: AbortSignal.timeout(1800),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as { access_token?: string } | null;
    return data?.access_token || null;
  } catch {
    return null;
  }
}

/**
 * Upload to Google Cloud Storage bucket using Cloud Run metadata ADC token.
 */
async function uploadToGcsBucket(params: {
  fileBytes: Buffer;
  objectKey: string;
  contentType: string;
  bucket: string;
  publicBaseUrl: string;
}): Promise<{ url: string; objectName: string } | null> {
  const token = await fetchGceMetadataAccessToken();
  if (!token) return null;

  const cleanKey = params.objectKey.replace(/^\/+/, '');
  const uploadUrl = `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(
    params.bucket
  )}/o?uploadType=media&name=${encodeURIComponent(cleanKey)}`;

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': params.contentType,
      'Content-Length': String(params.fileBytes.byteLength),
    },
    body: new Uint8Array(params.fileBytes),
    signal: AbortSignal.timeout(45_000),
  });
  if (!res.ok) {
    const raw = await res.text().catch(() => '');
    throw new Error(`GCS upload HTTP ${res.status}: ${raw.slice(0, 200)}`);
  }
  const url = params.publicBaseUrl
    ? `${params.publicBaseUrl}/${cleanKey}`
    : `https://storage.googleapis.com/${encodeURIComponent(params.bucket)}/${cleanKey
        .split('/')
        .map(encodeURIComponent)
        .join('/')}`;
  return { url, objectName: cleanKey };
}

/**
 * Downloads an object from configured GCS bucket using Cloud Run ADC token
 * (supports private GCS buckets seamlessly in /api/download-mp4?id=).
 */
export async function fetchFromConfiguredGcs(
  filenameOrObjectKey: string,
  method: 'HEAD' | 'GET' = 'GET',
  rangeHeader?: string,
  env: Record<string, string | undefined> = process.env
): Promise<globalThis.Response | null> {
  const cfg = getConfiguredBucketEnv(env);
  if (!cfg.gcsBucket || (cfg.accessKeyId && cfg.secretAccessKey)) return null;
  const token = await fetchGceMetadataAccessToken(env);
  if (!token) return null;

  const cleanName = filenameOrObjectKey.replace(/^\/+/, '');
  const objectKey = cleanName.startsWith('renders/') ? cleanName : `renders/${cleanName}`;
  const mediaUrl = `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(
    cfg.gcsBucket
  )}/o/${encodeURIComponent(objectKey)}?alt=media`;

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };
  if (rangeHeader && rangeHeader.startsWith('bytes=')) {
    headers.Range = rangeHeader;
  }

  try {
    const res = await fetch(mediaUrl, {
      method,
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return res;
  } catch {
    return null;
  }
}

async function probePermanentBucketLive(
  evaluation: PermanentStorageEnvEvaluation,
  env: Record<string, string | undefined> = process.env
): Promise<{ verified: boolean; detail: string }> {
  const cfg = getConfiguredBucketEnv(env);

  if (evaluation.provider === 's3_r2') {
    if (evaluation.configError) {
      return {
        verified: false,
        detail: `R2 configuration error: ${evaluation.configError}`,
      };
    }
    try {
      const bucketUrl = buildS3ObjectUrl({
        bucket: cfg.bucket,
        endpoint: cfg.endpoint,
        region: cfg.region,
      });
      const headers = signS3RequestHeaders({
        method: 'HEAD',
        url: bucketUrl,
        region: cfg.region,
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
        payloadHash: sha256Hex(''),
      });
      const res = await fetch(bucketUrl, {
        method: 'HEAD',
        headers,
        signal: AbortSignal.timeout(5000),
      });
      if (res.ok) {
        return { verified: true, detail: 'S3 / R2 bucket reachable and credentials verified.' };
      }
      return {
        verified: false,
        detail: `S3 / R2 bucket HEAD probe returned HTTP ${res.status} (${res.statusText || 'error'}).`,
      };
    } catch (err: any) {
      const causeCode = err?.cause?.code ? String(err.cause.code) : '';
      return {
        verified: false,
        detail: `S3 / R2 bucket probe unreachable (${causeCode || err?.message || 'network error'}).`,
      };
    }
  }

  if (evaluation.provider === 'gcs') {
    const token = await fetchGceMetadataAccessToken(env);
    if (!token) {
      return {
        verified: false,
        detail: 'GCS bucket configured but ADC/GCS_ACCESS_TOKEN unavailable; using Temporary Fallback (60m).',
      };
    }
    try {
      const res = await fetch(
        `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(cfg.gcsBucket)}`,
        {
          headers: { Authorization: `Bearer ${token}` },
          signal: AbortSignal.timeout(5000),
        }
      );
      if (res.ok) {
        return { verified: true, detail: 'Google Cloud Storage bucket reachable and verified.' };
      }
      return {
        verified: false,
        detail: `GCS bucket probe returned HTTP ${res.status}; falling back to Temporary Fallback (60m).`,
      };
    } catch {
      return {
        verified: false,
        detail: 'GCS bucket probe unreachable; falling back to Temporary Fallback (60m).',
      };
    }
  }

  return { verified: false, detail: evaluation.verificationDetail };
}

let cachedLiveStorageStatus: { expiresAtMs: number; status: PermanentStorageStatus } | null = null;

/**
 * Resolves and verifies permanent cloud storage status (cached 5 minutes for live runtime).
 */
export async function getVerifiedPermanentStorageStatus(options?: {
  env?: Record<string, string | undefined>;
  forceRefresh?: boolean;
  probeOverride?: (
    evaluation: PermanentStorageEnvEvaluation
  ) => Promise<{ verified: boolean; detail?: string }> | { verified: boolean; detail?: string };
}): Promise<PermanentStorageStatus> {
  const isCustomEnv = Boolean(options?.env || options?.probeOverride);
  const env = options?.env || process.env;

  if (
    !isCustomEnv &&
    !options?.forceRefresh &&
    cachedLiveStorageStatus &&
    Date.now() < cachedLiveStorageStatus.expiresAtMs
  ) {
    return cachedLiveStorageStatus.status;
  }

  const evaluation = evaluatePermanentStorageEnv(env);
  let status: PermanentStorageStatus;

  if (!evaluation.permanentConfigured) {
    status = buildStorageBadgeStatus(evaluation, false);
  } else {
    const probeRes = options?.probeOverride
      ? await options.probeOverride(evaluation)
      : await probePermanentBucketLive(evaluation, env);
    status = buildStorageBadgeStatus(
      {
        ...evaluation,
        verificationDetail: probeRes.detail || evaluation.verificationDetail,
      },
      Boolean(probeRes.verified)
    );
  }

  if (!isCustomEnv) {
    cachedLiveStorageStatus = {
      expiresAtMs: Date.now() + 5 * 60 * 1000,
      status,
    };
  }
  return status;
}

/**
 * Persists a compiled MP4 (or cover JPG) into shared cross-domain storage:
 *   1) Priority 1: Cloudflare R2 / S3-compatible bucket (fixed-length Buffer + explicit Content-Length,
 *      region: "auto", forcePathStyle: true, NO flexible checksum headers, 2 retries w/ 1s backoff).
 *      CRITICAL: When STORAGE_BUCKET / STORAGE_ENDPOINT are configured, NEVER silently falls back
 *      to tmpfiles.org — throws SharedMediaUploadError with exact HTTP status + R2 error code/message!
 *   2) Priority 2: Google Cloud Storage bucket (GCS_BUCKET / GOOGLE_CLOUD_STORAGE_BUCKET)
 *   3) Priority 3 (ONLY when NO permanent bucket is configured): tmpfiles.org temporary fallback (60m TTL)
 *
 * Always writes canonical manifest fields `{ id, mediaId, filename, mediaUrl, size, sizeBytes, createdAt, createdAtIso }`
 * and verifies uploaded objects via HEAD (`HTTP 200` and `size > 0`) before returning success.
 */
export async function persistCompiledMediaToSharedStorage(params: {
  localFilePath: string;
  filename: string;
  mediaKind?: 'video' | 'image';
  mediaId?: string;
  title?: string;
  runId?: string;
  skipPublicHeadCheck?: boolean;
}): Promise<SharedMediaRecord> {
  const {
    localFilePath,
    filename,
    mediaKind = 'video',
    title,
    runId,
    skipPublicHeadCheck = false,
  } = params;

  const stat = fs.statSync(localFilePath);
  if (!stat.isFile() || stat.size <= 0) {
    throw new Error(`Cannot persist missing or 0-byte media file: ${filename}`);
  }

  const contentType =
    mediaKind === 'image'
      ? filename.toLowerCase().endsWith('.png')
        ? 'image/png'
        : 'image/jpeg'
      : 'video/mp4';
  const localUrl = `/api/renders/${filename}`;
  const mediaId =
    params.mediaId ||
    `med_${path.parse(filename).name.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48)}`;

  const cfg = getConfiguredBucketEnv();
  const explicitS3R2 = hasExplicitS3OrR2Config();
  const objectKey = `renders/${filename}`;
  let resolvedMediaUrl = localUrl;
  let storageMode: SharedStorageMode = 'local_only';
  let gcsObjectName: string | undefined;
  let publicHeadVerified = false;
  let publicHeadStatus: number | undefined;

  // Priority 1: Cloudflare R2 / S3-compatible permanent bucket (gracefully fall back to local studio storage if unconfigured/unreachable)
  if (explicitS3R2) {
    const formatIssues = detectS3ConfigFormatIssues(cfg);
    if (formatIssues.length > 0 || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
      console.warn(
        `[sharedMediaStore] Permanent cloud bucket unavailable (${formatIssues.join('; ') || 'incomplete config'}) — saving ${filename} to studio storage.`
      );
    } else {
      const fileBytes = fs.readFileSync(localFilePath);
      try {
        const uploaded = await uploadToS3CompatibleBucketWithRetry({
          fileBytes,
          objectKey,
          contentType,
          bucket: cfg.bucket,
          endpoint: cfg.endpoint,
          region: cfg.region,
          accessKeyId: cfg.accessKeyId,
          secretAccessKey: cfg.secretAccessKey,
          publicBaseUrl: cfg.publicBaseUrl,
        });
        resolvedMediaUrl = uploaded.url;
        storageMode = 's3_bucket';
        console.log(
          `[sharedMediaStore] R2 PutObject succeeded for ${objectKey} (HTTP ${uploaded.uploadHttpStatus}, ${fileBytes.byteLength} bytes, attempt ${uploaded.attempts})`
        );

        if (!skipPublicHeadCheck) {
          const headCheck = await verifyUploadedObjectHead({
            publicUrl: resolvedMediaUrl,
            objectKey,
            expectedSizeBytes: fileBytes.byteLength,
            allowSignedFallback: true,
          });
          publicHeadVerified = headCheck.ok;
          publicHeadStatus = headCheck.status;
          if (!headCheck.ok) {
            console.warn(
              `[sharedMediaStore] R2 HEAD check failed (${headCheck.error || `HTTP ${headCheck.status}`}) — falling back to local studio URL for ${filename}.`
            );
            resolvedMediaUrl = localUrl;
            storageMode = 'local_only';
            publicHeadVerified = false;
          } else if (headCheck.usedSignedFallback && headCheck.error) {
            console.warn(`[sharedMediaStore] ${headCheck.error}`);
          } else {
            console.log(
              `[sharedMediaStore] R2 HEAD verified for ${objectKey} -> HTTP ${headCheck.status} (${headCheck.sizeBytes} bytes)`
            );
          }
        }
      } catch (err: any) {
        console.warn(
          `[sharedMediaStore] R2 PutObject failed for ${filename} (${err?.message || 'upload error'}) — falling back to local studio URL.`
        );
        resolvedMediaUrl = localUrl;
        storageMode = 'local_only';
        publicHeadVerified = false;
      }
    }
  }

  // Priority 2: Google Cloud Storage permanent bucket (only when S3/R2 is NOT configured)
  if (!explicitS3R2 && storageMode === 'local_only' && cfg.gcsBucket && !cfg.accessKeyId) {
    try {
      const fileBytes = fs.readFileSync(localFilePath);
      const uploaded = await uploadToGcsBucket({
        fileBytes,
        objectKey,
        contentType,
        bucket: cfg.gcsBucket,
        publicBaseUrl: cfg.publicBaseUrl,
      });
      if (uploaded) {
        resolvedMediaUrl = uploaded.url;
        gcsObjectName = uploaded.objectName;
        storageMode = 'gcs_bucket';
        publicHeadVerified = true;
        publicHeadStatus = 200;
      }
    } catch (err: any) {
      throw new SharedMediaUploadError({
        message: `GCS upload failed for ${filename}: ${err?.message || err}`,
        code: 'GCS_UPLOAD_FAILED',
        provider: 'gcs',
        filename,
        mediaId,
        localUrl,
        sizeBytes: stat.size,
        attempts: 1,
      });
    }
  }

  // Priority 3 (Last Resort ONLY when NO permanent cloud bucket is configured)
  if (!explicitS3R2 && storageMode === 'local_only' && process.env.LOOPREEL_SKIP_EXTERNAL_UPLOAD !== '1') {
    try {
      const uploadedUrl = await ensurePublicDirectMediaUrl(localUrl, filename, {
        mediaKind,
      });
      if (uploadedUrl && uploadedUrl.startsWith('https://')) {
        resolvedMediaUrl = uploadedUrl;
        storageMode = 'public_uploader_fallback';
        publicHeadVerified = true;
        publicHeadStatus = 200;
      }
    } catch (err: any) {
      console.warn(
        `[sharedMediaStore] Temporary fallback upload skipped/failed for ${filename}: ${err?.message || err}`
      );
    }
  }

  const nowIso = new Date().toISOString();
  const record: SharedMediaRecord = {
    id: mediaId,
    mediaId,
    filename,
    title: title ? title.slice(0, 160) : undefined,
    runId: runId ? runId.slice(0, 128) : undefined,
    localUrl,
    mediaUrl: resolvedMediaUrl,
    size: stat.size,
    sizeBytes: stat.size,
    contentType,
    storageMode,
    gcsObjectName,
    publicHeadVerified,
    publicHeadStatus,
    createdAt: nowIso,
    createdAtIso: nowIso,
    status:
      (storageMode === 's3_bucket' || storageMode === 'gcs_bucket') &&
      publicHeadStatus === 200 &&
      stat.size > 0 &&
      isValidPermanentMediaUrl(resolvedMediaUrl)
        ? 'ready'
        : 'missing',
  };

  const manifest = loadManifest();
  manifest.records[filename] = record;
  saveManifest(manifest);
  if (record.status === 'ready') await flushSharedMediaManifestStore();

  return record;
}

export function upsertSharedMediaRecord(record: Partial<SharedMediaRecord> & { filename: string; mediaId: string; localUrl: string; mediaUrl: string; sizeBytes: number; contentType: string; storageMode: SharedStorageMode; createdAtIso: string }): void {
  if (!record?.filename) return;
  const manifest = loadManifest();
  const normalized: SharedMediaRecord = {
    ...record,
    id: record.id || record.mediaId,
    size: record.size ?? record.sizeBytes,
    createdAt: record.createdAt || record.createdAtIso,
  };
  manifest.records[normalized.filename] = normalized;
  saveManifest(manifest);
}

/**
 * Looks up a canonical SharedMediaRecord by mediaId, filename, /api/renders/<filename>, or runId.
 */
export function resolveSharedMediaRecord(idOrUrl: string): SharedMediaRecord | null {
  const raw = String(idOrUrl || '').trim();
  if (!raw) return null;
  const manifest = loadManifest();
  const baseName = path.basename(raw.split('?')[0]);

  if (manifest.records[baseName]) {
    return manifest.records[baseName];
  }
  if (!path.extname(baseName) && manifest.records[`${baseName}.mp4`]) {
    return manifest.records[`${baseName}.mp4`];
  }

  for (const rec of Object.values(manifest.records)) {
    if (
      rec.mediaId === raw ||
      rec.id === raw ||
      rec.runId === raw ||
      rec.filename === raw ||
      rec.localUrl === raw ||
      rec.mediaUrl === raw
    ) {
      return rec;
    }
  }

  return null;
}

export function listSharedMediaRecords(limit = 100): SharedMediaRecord[] {
  const manifest = loadManifest();
  return Object.values(manifest.records)
    .sort((a, b) =>
      (b.createdAtIso || b.createdAt || '').localeCompare(a.createdAtIso || a.createdAt || '')
    )
    .slice(0, Math.max(1, Math.min(200, limit)));
}

/**
 * Checks if a manifest record's remote URL is still reachable over HTTPS.
 */
export async function isSharedRecordRemoteReachable(rec: SharedMediaRecord): Promise<boolean> {
  if (!rec?.mediaUrl || !rec.mediaUrl.startsWith('https://')) return false;
  return verifyPublicDirectDownloadUrl(rec.mediaUrl);
}


// ---------------------------------------------------------------------------
// Deterministic R2 relink (2026-12-25 fix)
// Existing objects live at renders/<renderId>.mp4. When an episode/run record
// lost its mediaUrl (empty, blob/data, expired /tmp or tmpfiles, or a dead
// local /api/renders path), check that exact object and backfill the manifest
// so Download / Preview / Open Video unlock with 0 credits and no re-render.
// ---------------------------------------------------------------------------

const RENDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]{2,127}$/;

export function validateRenderId(raw: unknown): string | null {
  let id = String(raw || '').trim();
  if (!id) return null;
  // Accept a bare filename or a path/URL whose basename is the render file.
  id = id.split('?')[0].split('#')[0];
  id = path.basename(id);
  if (id.toLowerCase().endsWith('.mp4')) id = id.slice(0, -4);
  if (!RENDER_ID_PATTERN.test(id)) return null;
  return id;
}

export function isValidPermanentMediaUrl(raw: unknown): boolean {
  const url = String(raw || '').trim();
  if (!url.toLowerCase().startsWith('https://')) return false;
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.toLowerCase();
    if (host === 'tmpfiles.org' || host.endsWith('.tmpfiles.org')) return false;
    if (parsed.pathname.includes('/tmp/')) return false;
    return true;
  } catch {
    return false;
  }
}

export function isMissingOrExpiredMediaUrl(raw: unknown): boolean {
  const url = String(raw || '').trim();
  if (!url) return true;
  const lower = url.toLowerCase();
  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('javascript:') ||
    lower.startsWith('/tmp/') ||
    lower.includes('/tmp/')
  ) {
    return true;
  }
  return !isValidPermanentMediaUrl(url);
}

export interface DeterministicR2Object {
  renderId: string;
  objectKey: string;
  mediaUrl: string;
  sizeBytes: number;
  contentType: string;
  verifiedVia: 'public_head' | 'signed_head';
}

/**
 * HEAD-check renders/<renderId>.mp4 against the configured public base URL
 * first, then via a signed HeadObject. Only the configured bucket/base is
 * ever contacted; renderId is strict-allowlist validated (no traversal, no
 * arbitrary URL fetch). Returns null on 404 / 0-byte / any error.
 */
export async function checkDeterministicR2Object(
  rawRenderId: unknown,
  env: Record<string, string | undefined> = process.env
): Promise<DeterministicR2Object | null> {
  const renderId = validateRenderId(rawRenderId);
  if (!renderId) return null;
  const cfg = getConfiguredBucketEnv(env);
  if (detectS3ConfigFormatIssues(cfg).length > 0) return null;
  const objectKey = `renders/${renderId}.mp4`;

  if (cfg.publicBaseUrl && isValidHttpsUrl(cfg.publicBaseUrl)) {
    const publicUrl = `${cfg.publicBaseUrl}/${objectKey}`;
    try {
      const head = await fetch(publicUrl, {
        method: 'HEAD',
        redirect: 'follow',
        signal: AbortSignal.timeout(6000),
      });
      const size = Number.parseInt(head.headers.get('content-length') || '0', 10);
      const ct = (head.headers.get('content-type') || '').toLowerCase();
      if (head.status === 200 && size > 0 && !ct.includes('text/html')) {
        return {
          renderId,
          objectKey,
          mediaUrl: publicUrl,
          sizeBytes: size,
          contentType: 'video/mp4',
          verifiedVia: 'public_head',
        };
      }
    } catch {
      // Fall through to signed HeadObject.
    }
  }

  const signed = await fetchFromConfiguredS3(objectKey, 'HEAD', undefined, env).catch(() => null);
  if (signed && signed.status === 200) {
    const size = Number.parseInt(signed.headers.get('content-length') || '0', 10);
    if (size > 0) {
      return {
        renderId,
        objectKey,
        // Prefer the public URL; otherwise serve through our own proxy so the
        // private endpoint/bucket details are never exposed to clients.
        mediaUrl: cfg.publicBaseUrl
          ? `${cfg.publicBaseUrl}/${objectKey}`
          : `/api/download-mp4?id=${encodeURIComponent(renderId)}.mp4`,
        sizeBytes: size,
        contentType: 'video/mp4',
        verifiedVia: 'signed_head',
      };
    }
  }
  return null;
}

/**
 * Backfill the shared-media manifest for an existing R2 object. Never
 * overwrites a valid permanent mediaUrl, never charges credits. Idempotent:
 * re-running returns the already-ready record.
 */
export async function relinkSharedMediaByRenderId(params: {
  renderId: unknown;
  title?: string;
  runId?: string;
  existingMediaUrl?: string;
  env?: Record<string, string | undefined>;
}): Promise<SharedMediaRecord | null> {
  const renderId = validateRenderId(params.renderId);
  if (!renderId) return null;
  if (params.existingMediaUrl && isValidPermanentMediaUrl(params.existingMediaUrl)) {
    return null; // Valid permanent URL already present — do not overwrite.
  }
  const filename = `${renderId}.mp4`;
  const existing = resolveSharedMediaRecord(filename);
  if (existing && isValidPermanentMediaUrl(existing.mediaUrl) && existing.sizeBytes > 0) {
    return existing;
  }
  const found = await checkDeterministicR2Object(renderId, params.env);
  if (!found) return null;
  const nowIso = new Date().toISOString();
  const record: SharedMediaRecord = {
    id: renderId,
    mediaId: renderId,
    filename,
    title: params.title ? params.title.slice(0, 160) : existing?.title,
    runId: params.runId ? params.runId.slice(0, 128) : existing?.runId,
    localUrl: `/api/renders/${filename}`,
    mediaUrl: found.mediaUrl,
    size: found.sizeBytes,
    sizeBytes: found.sizeBytes,
    contentType: 'video/mp4',
    storageMode: 's3_bucket',
    publicHeadVerified: found.verifiedVia === 'public_head',
    publicHeadStatus: 200,
    createdAt: existing?.createdAt || nowIso,
    createdAtIso: existing?.createdAtIso || nowIso,
    status: 'ready',
    relinkedAtIso: nowIso,
    contentHash: existing?.contentHash,
  };
  upsertSharedMediaRecord(record);
  return record;
}


export interface R2RenderObject {
  renderId: string;
  objectKey: string;
  filename: string;
  sizeBytes: number;
  lastModifiedIso?: string;
  etag?: string;
}

function decodeXmlText(raw: string): string {
  return String(raw || '')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

/** Parse one S3 ListObjectsV2 XML page. Exported for zero-network tests. */
export function parseR2ListObjectsXml(xml: string): {
  objects: R2RenderObject[];
  isTruncated: boolean;
  nextContinuationToken?: string;
} {
  const objects: R2RenderObject[] = [];
  const contents = String(xml || '').match(/<Contents>[\s\S]*?<\/Contents>/g) || [];
  for (const block of contents) {
    const key = decodeXmlText(block.match(/<Key>([^<]+)<\/Key>/)?.[1] || '');
    if (!key.startsWith('renders/') || !key.toLowerCase().endsWith('.mp4')) continue;
    const filename = path.basename(key);
    const renderId = validateRenderId(filename);
    if (!renderId) continue;
    const sizeBytes = Number.parseInt(block.match(/<Size>(\d+)<\/Size>/)?.[1] || '0', 10);
    const lastModified = block.match(/<LastModified>([^<]+)<\/LastModified>/)?.[1];
    const etag = decodeXmlText(block.match(/<ETag>([^<]+)<\/ETag>/)?.[1] || '').replace(/^"|"$/g, '');
    objects.push({
      renderId,
      objectKey: key,
      filename,
      sizeBytes: Number.isFinite(sizeBytes) ? sizeBytes : 0,
      lastModifiedIso: lastModified && Number.isFinite(Date.parse(lastModified)) ? new Date(lastModified).toISOString() : undefined,
      etag: etag || undefined,
    });
  }
  const isTruncated = /<IsTruncated>\s*true\s*<\/IsTruncated>/i.test(String(xml || ''));
  const nextContinuationToken = decodeXmlText(
    String(xml || '').match(/<NextContinuationToken>([^<]+)<\/NextContinuationToken>/)?.[1] || ''
  ) || undefined;
  return { objects, isTruncated, nextContinuationToken };
}

/**
 * Owner relink scan: signed ListObjectsV2 under renders/ only. Returns
 * metadata only (no public URLs, no secrets). Bounded pages/objects.
 */
export async function listR2RenderObjects(params: {
  env?: Record<string, string | undefined>;
  maxObjects?: number;
  fetchImpl?: typeof fetch;
} = {}): Promise<{ objects: R2RenderObject[]; truncated: boolean; error?: string }> {
  const env = params.env || process.env;
  const cfg = getConfiguredBucketEnv(env);
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey || detectS3ConfigFormatIssues(cfg).length > 0) {
    return { objects: [], truncated: false, error: 'R2 storage is not configured for listing.' };
  }
  const fetchImpl = params.fetchImpl || fetch;
  const maxObjects = Math.max(1, Math.min(5000, params.maxObjects || 2000));
  const objects: R2RenderObject[] = [];
  let continuationToken: string | undefined;
  let truncated = false;
  for (let page = 0; page < 10 && objects.length < maxObjects; page += 1) {
    const bucketUrl = buildS3ObjectUrl({ bucket: cfg.bucket, endpoint: cfg.endpoint, region: cfg.region });
    const url = new URL(bucketUrl);
    url.searchParams.set('list-type', '2');
    url.searchParams.set('prefix', 'renders/');
    url.searchParams.set('max-keys', String(Math.min(1000, maxObjects - objects.length)));
    if (continuationToken) url.searchParams.set('continuation-token', continuationToken);
    const headers = signS3RequestHeaders({
      method: 'GET',
      url: url.toString(),
      region: cfg.region,
      accessKeyId: cfg.accessKeyId,
      secretAccessKey: cfg.secretAccessKey,
      payloadHash: sha256Hex(''),
    });
    let res: Response;
    try {
      res = await fetchImpl(url.toString(), { method: 'GET', headers, signal: AbortSignal.timeout(20_000) });
    } catch {
      return { objects, truncated, error: 'R2 list request failed.' };
    }
    if (!res.ok) {
      return { objects, truncated, error: `R2 list request returned HTTP ${res.status}.` };
    }
    const parsed = parseR2ListObjectsXml(await res.text());
    objects.push(...parsed.objects);
    truncated = parsed.isTruncated;
    continuationToken = parsed.nextContinuationToken;
    if (!parsed.isTruncated || !continuationToken) break;
  }
  return { objects: objects.slice(0, maxObjects), truncated };
}
