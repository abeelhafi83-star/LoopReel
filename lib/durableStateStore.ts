import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

/**
 * Durable JSON state persistence for LoopReel server stores.
 *
 * Problem: Cloud Run / AI Studio redeploys reset the container filesystem, so
 * local JSON files under data/ (Autopilot config + Ready Queue/history,
 * shared-media manifest, posting idempotency locks) were lost on every
 * publish — including the Make webhook destination and imported Ready records.
 *
 * Design:
 * - State is mirrored to the existing R2/S3 bucket (STORAGE_* env) as JSON
 *   objects under state/<name>-<hash>.json. The hash suffix is derived from
 *   the storage secret, so keys are not guessable from the public base URL.
 * - Payloads are AES-256-GCM encrypted with a key derived from the storage
 *   secret, because the bucket may have a public development URL. State can
 *   contain the Make webhook destination; it must never be readable publicly
 *   or returned to clients.
 * - Local file remains as cache/fallback (and the only store when R2 env is
 *   absent, e.g. local dev).
 * - Read-through: first load returns local cache immediately and hydrates
 *   from R2 in the background; server startup awaits hydrate before listen.
 * - Merge safeguards: hydrate UNION-merges local + R2 (newer record wins),
 *   writes are blocked until hydrate succeeds, and an empty state is never
 *   written over a known non-empty R2 state. A fresh redeploy with empty
 *   local files therefore restores R2 state instead of wiping it.
 * - Write-through: saves update cache + local file synchronously, then PUT
 *   to R2 asynchronously (serialized, debounced). Failures are logged with
 *   the state name only — never secret/webhook values — and retried on the
 *   next save.
 */

export interface DurableStateEnvelope<T> {
  version: 1;
  updatedAtIso: string;
  data: T;
}

interface EncryptedStateEnvelope {
  version: 2;
  encrypted: true;
  updatedAtIso: string;
  iv: string;
  tag: string;
  ciphertext: string;
}

interface R2StateConfig {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

function readEnvVal(names: string[]): string {
  for (const name of names) {
    const val = (process.env[name] || '').trim();
    if (val) return val;
  }
  return '';
}

function getR2StateConfig(): R2StateConfig | null {
  const bucket = readEnvVal(['STORAGE_BUCKET', 'STORAGE_BUCKET_NAME', 'S3_BUCKET', 'AWS_S3_BUCKET']);
  const endpoint = readEnvVal(['STORAGE_ENDPOINT', 'S3_ENDPOINT', 'R2_ENDPOINT']);
  const region = readEnvVal(['STORAGE_REGION', 'S3_REGION', 'AWS_REGION']) || 'auto';
  const accessKeyId = readEnvVal([
    'STORAGE_ACCESS_KEY_ID',
    'S3_ACCESS_KEY_ID',
    'AWS_ACCESS_KEY_ID',
    'R2_ACCESS_KEY_ID',
  ]);
  const secretAccessKey = readEnvVal([
    'STORAGE_SECRET_ACCESS_KEY',
    'S3_SECRET_ACCESS_KEY',
    'AWS_SECRET_ACCESS_KEY',
    'R2_SECRET_ACCESS_KEY',
  ]);
  if (!bucket || !accessKeyId || !secretAccessKey) return null;
  // Reject glued "NAME=value" paste errors the same way sharedMediaStore does.
  if (bucket.includes('=') || endpoint.includes('=') || region.includes('=')) return null;
  if (endpoint) {
    try {
      if (new URL(endpoint).protocol !== 'https:') return null;
    } catch {
      return null;
    }
  }
  return { bucket, endpoint, region, accessKeyId, secretAccessKey };
}

export function isDurableStateR2Configured(): boolean {
  return getR2StateConfig() !== null;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, msg: string): Buffer {
  return crypto.createHmac('sha256', key).update(msg, 'utf8').digest();
}

/** Unguessable deterministic object key: state/<name>-<secret-derived hash>.json */
function buildStateObjectKey(cfg: R2StateConfig, stateName: string): string {
  const suffix = sha256Hex(`loopreel-state-key:${cfg.secretAccessKey}:${stateName}`).slice(0, 24);
  return `state/${stateName}-${suffix}.json`;
}

function buildObjectUrl(cfg: R2StateConfig, objectKey: string): string {
  const encodedKey = objectKey.split('/').map(encodeURIComponent).join('/');
  if (cfg.endpoint) {
    const base = cfg.endpoint.replace(/\/+$/, '');
    const endsWithBucket =
      base.endsWith(`/${cfg.bucket}`) || base.endsWith(`/${encodeURIComponent(cfg.bucket)}`);
    return endsWithBucket
      ? `${base}/${encodedKey}`
      : `${base}/${encodeURIComponent(cfg.bucket)}/${encodedKey}`;
  }
  return `https://${cfg.bucket}.s3.${cfg.region || 'us-east-1'}.amazonaws.com/${encodedKey}`;
}

function signHeaders(params: {
  cfg: R2StateConfig;
  method: 'GET' | 'PUT';
  url: string;
  payloadHash: string;
  contentType?: string;
  contentLength?: number;
}): Record<string, string> {
  const parsed = new URL(params.url);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = parsed.hostname.toLowerCase().includes('r2.cloudflarestorage.com')
    ? 'auto'
    : params.cfg.region || 'auto';

  const headerPairs: Array<[string, string]> = [];
  if (typeof params.contentLength === 'number') {
    headerPairs.push(['content-length', String(params.contentLength)]);
  }
  if (params.contentType) headerPairs.push(['content-type', params.contentType]);
  headerPairs.push(['host', parsed.host]);
  headerPairs.push(['x-amz-content-sha256', params.payloadHash]);
  headerPairs.push(['x-amz-date', amzDate]);
  headerPairs.sort((a, b) => a[0].localeCompare(b[0]));

  const canonicalHeaders = headerPairs.map(([k, v]) => `${k}:${v}\n`).join('');
  const signedHeaders = headerPairs.map(([k]) => k).join(';');
  const canonicalRequest = [
    params.method,
    parsed.pathname,
    '',
    canonicalHeaders,
    signedHeaders,
    params.payloadHash,
  ].join('\n');
  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');
  const kDate = hmacSha256(`AWS4${params.cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign, 'utf8').digest('hex');

  const out: Record<string, string> = {
    'x-amz-content-sha256': params.payloadHash,
    'x-amz-date': amzDate,
    Authorization:
      `AWS4-HMAC-SHA256 Credential=${params.cfg.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
  if (params.contentType) out['Content-Type'] = params.contentType;
  if (typeof params.contentLength === 'number') out['Content-Length'] = String(params.contentLength);
  return out;
}

function encryptionKey(cfg: R2StateConfig): Buffer {
  return crypto.createHash('sha256').update(`loopreel-state-enc:${cfg.secretAccessKey}`).digest();
}

function encryptEnvelope<T>(cfg: R2StateConfig, envelope: DurableStateEnvelope<T>): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', encryptionKey(cfg), iv);
  const plaintext = Buffer.from(JSON.stringify(envelope), 'utf-8');
  const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const out: EncryptedStateEnvelope = {
    version: 2,
    encrypted: true,
    updatedAtIso: envelope.updatedAtIso,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
  };
  return JSON.stringify(out);
}

function decryptEnvelope<T>(cfg: R2StateConfig, raw: string): DurableStateEnvelope<T> {
  const parsed = JSON.parse(raw) as Partial<EncryptedStateEnvelope> & Partial<DurableStateEnvelope<T>>;
  if (parsed?.encrypted && parsed.iv && parsed.tag && parsed.ciphertext) {
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      encryptionKey(cfg),
      Buffer.from(parsed.iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(parsed.tag, 'base64'));
    const plaintext = Buffer.concat([
      decipher.update(Buffer.from(parsed.ciphertext, 'base64')),
      decipher.final(),
    ]);
    return JSON.parse(plaintext.toString('utf-8')) as DurableStateEnvelope<T>;
  }
  // Tolerate a plaintext envelope (manual seeding / future migration).
  if (parsed && typeof parsed === 'object' && 'data' in parsed) {
    return parsed as DurableStateEnvelope<T>;
  }
  throw new Error('Unrecognized durable state envelope');
}

export interface DurableJsonStoreOptions<T> {
  /** Logical name, e.g. 'autopilot-daily'. Used in the R2 key and logs. */
  stateName: string;
  localPath: () => string;
  empty: () => T;
  normalize: (raw: unknown) => T;
  /** Union merge: must keep records from both sides, newer record wins. */
  merge: (a: T, b: T) => T;
  isEmpty: (data: T) => boolean;
}

export class DurableJsonStore<T> {
  private readonly opts: DurableJsonStoreOptions<T>;
  private cache: T | null = null;
  private hydrated = false;
  private hydratePromise: Promise<void> | null = null;
  private lastHydrateAttemptMs = 0;
  private lastHydrateSuccessMs = 0;
  private dirty = false;
  private r2KnownNonEmpty = false;
  private r2Blocked = false; // decrypt failure etc: never overwrite unknown R2 state
  private writeChain: Promise<void> = Promise.resolve();
  private flushTimer: NodeJS.Timeout | null = null;

  constructor(opts: DurableJsonStoreOptions<T>) {
    this.opts = opts;
  }

  private clone(data: T): T {
    return JSON.parse(JSON.stringify(data)) as T;
  }

  private readLocal(): T {
    try {
      const p = this.opts.localPath();
      if (!fs.existsSync(p)) return this.opts.empty();
      return this.opts.normalize(JSON.parse(fs.readFileSync(p, 'utf-8')));
    } catch {
      return this.opts.empty();
    }
  }

  private writeLocal(data: T): void {
    try {
      const p = this.opts.localPath();
      fs.mkdirSync(path.dirname(p), { recursive: true });
      const tmp = `${p}.tmp.${process.pid}.${Date.now()}`;
      fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
      fs.renameSync(tmp, p);
    } catch {
      // Local cache is best-effort; R2 is the durable copy.
    }
  }

  /** Synchronous load: local/cache immediately, R2 hydrate in background. */
  load(): T {
    if (this.cache === null) {
      this.cache = this.readLocal();
      void this.hydrate();
    }
    return this.clone(this.cache);
  }

  /** Synchronous save: cache + local now, R2 write-through async. */
  save(data: T): void {
    this.cache = this.clone(this.opts.normalize(data));
    this.writeLocal(this.cache);
    this.dirty = true;
    if (!this.hydrated) {
      // Never PUT before we know what R2 holds; hydrate merges first.
      void this.hydrate();
      return;
    }
    this.scheduleFlush();
  }

  /** Await R2 hydrate (server startup). Bounded so boot never hangs. */
  async init(timeoutMs = 10_000): Promise<void> {
    if (this.cache === null) this.cache = this.readLocal();
    await Promise.race([
      this.hydrate(),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  }

  /**
   * Re-read R2 and union-merge when the cache is stale. Cloud Run runs
   * multiple instances: without this, an instance that hydrated before
   * another instance saved (e.g. the Make webhook) serves stale empty
   * state forever and its next save can overwrite the newer R2 state.
   */
  async refreshIfStale(maxAgeMs = 5_000): Promise<void> {
    if (this.cache === null) this.cache = this.readLocal();
    if (!this.hydrated) return this.hydrate();
    if (Date.now() - this.lastHydrateSuccessMs < maxAgeMs) return;
    return this.hydrate(true);
  }

  /** Test/ops helper: wait for pending write-through to settle. */
  async flushNow(): Promise<void> {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    this.enqueueFlush();
    await this.writeChain;
  }

  private scheduleFlush(): void {
    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.enqueueFlush();
    }, 250);
    if (typeof this.flushTimer.unref === 'function') this.flushTimer.unref();
  }

  private enqueueFlush(): void {
    this.writeChain = this.writeChain.then(() => this.flushToR2()).catch(() => undefined);
  }

  private async hydrate(force = false): Promise<void> {
    if (this.hydrated && !force) return;
    if (this.hydratePromise) return this.hydratePromise;
    // Throttle retries after failures (R2 outage): at most every 30s.
    // Forced refreshes (stale-cache revalidation) bypass the failure
    // throttle but still coalesce through hydratePromise.
    const now = Date.now();
    if (!force && this.lastHydrateAttemptMs && now - this.lastHydrateAttemptMs < 30_000) return;
    this.lastHydrateAttemptMs = now;

    this.hydratePromise = (async () => {
      const cfg = getR2StateConfig();
      if (!cfg) {
        // Local-only mode (dev / no storage env): local file is authoritative.
        this.hydrated = true;
        this.lastHydrateSuccessMs = Date.now();
        this.dirty = false;
        return;
      }
      try {
        const objectKey = buildStateObjectKey(cfg, this.opts.stateName);
        const url = buildObjectUrl(cfg, objectKey);
        const headers = signHeaders({
          cfg,
          method: 'GET',
          url,
          payloadHash: sha256Hex(''),
        });
        const res = await fetch(url, {
          method: 'GET',
          headers,
          signal: AbortSignal.timeout(15_000),
        });
        if (res.status === 404) {
          // No R2 state yet: local (possibly empty) is the seed. First real
          // save creates the object; empty seed is not written (see flush).
          this.hydrated = true;
          this.lastHydrateSuccessMs = Date.now();
          if (this.dirty && this.cache && !this.opts.isEmpty(this.cache)) {
            this.scheduleFlush();
          } else {
            this.dirty = false;
          }
          return;
        }
        if (!res.ok) {
          throw new Error(`R2 state GET failed (HTTP ${res.status})`);
        }
        const raw = await res.text();
        let envelope: DurableStateEnvelope<T>;
        try {
          envelope = decryptEnvelope<T>(cfg, raw);
        } catch {
          // State exists but cannot be read (e.g. secret rotated). Block all
          // overwrites so we never destroy the only durable copy.
          this.r2Blocked = true;
          this.r2KnownNonEmpty = true;
          this.hydrated = true;
          console.warn(
            `[durableState:${this.opts.stateName}] Existing R2 state could not be decrypted; ` +
              'writes blocked to avoid overwriting it. Check STORAGE_SECRET_ACCESS_KEY rotation.'
          );
          return;
        }
        const remote = this.opts.normalize(envelope.data);
        this.r2KnownNonEmpty = !this.opts.isEmpty(remote);
        const local = this.cache ?? this.readLocal();
        const merged = this.opts.normalize(this.opts.merge(local, remote));
        this.cache = merged;
        this.writeLocal(merged);
        this.hydrated = true;
        this.lastHydrateSuccessMs = Date.now();
        // Write back when local contributed records R2 lacked, or a save
        // raced hydration. Union merge makes this safe.
        if (this.dirty || JSON.stringify(merged) !== JSON.stringify(remote)) {
          this.dirty = true;
          this.scheduleFlush();
        } else {
          this.dirty = false;
        }
      } catch (err: any) {
        console.warn(
          `[durableState:${this.opts.stateName}] R2 hydrate failed, using local cache: ${err?.message || err}`
        );
        // hydrated stays false: saves keep retrying hydrate before any PUT,
        // so an R2 outage cannot cause an empty-local overwrite later.
      } finally {
        this.hydratePromise = null;
      }
    })();
    return this.hydratePromise;
  }

  private async flushToR2(): Promise<void> {
    if (!this.dirty || !this.hydrated || this.cache === null) return;
    const cfg = getR2StateConfig();
    if (!cfg) {
      this.dirty = false;
      return;
    }
    if (this.r2Blocked) return; // keep dirty; operator action required
    if (this.opts.isEmpty(this.cache)) {
      // Critical safeguard: never overwrite durable state with empty local
      // state (fresh redeploy). Empty state is also not worth seeding.
      if (this.r2KnownNonEmpty) {
        console.warn(
          `[durableState:${this.opts.stateName}] Refusing to overwrite non-empty R2 state with empty local state.`
        );
      }
      this.dirty = false;
      return;
    }
    const snapshot = this.clone(this.cache);
    try {
      const envelope: DurableStateEnvelope<T> = {
        version: 1,
        updatedAtIso: new Date().toISOString(),
        data: snapshot,
      };
      const body = Buffer.from(encryptEnvelope(cfg, envelope), 'utf-8');
      const objectKey = buildStateObjectKey(cfg, this.opts.stateName);
      const url = buildObjectUrl(cfg, objectKey);
      const headers = signHeaders({
        cfg,
        method: 'PUT',
        url,
        payloadHash: sha256Hex(body),
        contentType: 'application/json',
        contentLength: body.byteLength,
      });
      headers['Cache-Control'] = 'no-store';
      const res = await fetch(url, {
        method: 'PUT',
        headers,
        body: new Uint8Array(body),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        throw new Error(`R2 state PUT failed (HTTP ${res.status})`);
      }
      this.r2KnownNonEmpty = true;
      this.lastHydrateSuccessMs = Date.now();
      // Only clear dirty if no newer save landed while PUT was in flight.
      if (this.cache && JSON.stringify(this.cache) === JSON.stringify(snapshot)) {
        this.dirty = false;
      } else {
        this.scheduleFlush();
      }
    } catch (err: any) {
      console.warn(
        `[durableState:${this.opts.stateName}] R2 write-through failed, will retry on next save: ${err?.message || err}`
      );
      // dirty stays true; next save/flush retries.
    }
  }
}
