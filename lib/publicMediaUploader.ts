import fs from 'fs';
import path from 'path';
import { resolveExistingRenderFile } from './realVideoRenderer.ts';
import { validateExternalUrl } from './urlSafety.ts';

const PUBLIC_CANONICAL_DOMAIN = 'https://tryloopreel.com';

export const AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG = 'Autopilot skipped: no valid videoUrl';

const SIGNED_DOWNLOAD_QUERY_KEYS = [
  'x-amz-signature',
  'x-goog-signature',
  'signature',
  'googleaccessid',
  'sig',
  'token',
  'download',
  'dl',
  'response-content-disposition',
  'se',
  'sp',
];

/**
 * Checks if a URL is a forbidden placeholder, sample, or dummy video URL.
 * Specifically rejects the deprecated gtv-videos-bucket sample URL that caused
 * AccessDenied errors in Make.com.
 */
export function isDisallowedPlaceholderVideoUrl(url?: string): boolean {
  if (!url || typeof url !== 'string' || !url.trim()) return true;
  const lower = url.trim().toLowerCase();
  return (
    lower.includes('gtv-videos-bucket') ||
    lower.includes('forbiggerescapes') ||
    lower.includes('gtv-videos') ||
    lower.includes('sample/forbigger') ||
    lower.includes('dummy-video') ||
    lower.includes('placeholder.mp4')
  );
}

/**
 * Strictly validates that an exported videoUrl is a non-empty, public `https://` URL
 * ending with `.mp4` or a signed HTTPS download URL.
 * Rejects empty strings, `blob:`, `data:`, `http://`, relative paths, localhost/private hosts,
 * internal Cloud Run preview URLs (`*.run.app`), and sample/placeholder URLs.
 */
export interface VideoUrlValidationResult {
  valid: boolean;
  url: string;
  reason: string;
}

export function validatePublicHttpsVideoUrl(rawUrl?: unknown): VideoUrlValidationResult {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { valid: false, url: '', reason: 'Empty videoUrl' };
  }

  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('javascript:') ||
    trimmed.startsWith('/')
  ) {
    return { valid: false, url: '', reason: 'Non-public or local scheme is not allowed' };
  }

  if (!lower.startsWith('https://')) {
    return { valid: false, url: '', reason: 'videoUrl must start with https://' };
  }

  if (isDisallowedPlaceholderVideoUrl(trimmed)) {
    return { valid: false, url: '', reason: 'Placeholder/sample video URL is forbidden' };
  }

  let parsed: URL;
  try {
    parsed = validateExternalUrl(trimmed);
  } catch (err: any) {
    return { valid: false, url: '', reason: err?.message || 'Invalid or non-public URL' };
  }

  if (parsed.protocol !== 'https:') {
    return { valid: false, url: '', reason: 'videoUrl must use HTTPS' };
  }

  const host = parsed.hostname.toLowerCase();
  // Reject ephemeral/auth-gated AI Studio preview containers and single-label hostnames
  if (
    !host.includes('.') ||
    host.endsWith('.run.app') ||
    host.includes('viralloop-studio-video-rendering-pipeline.ai.studio')
  ) {
    return {
      valid: false,
      url: '',
      reason: 'Internal or non-public host is not reachable by Make.com',
    };
  }

  const pathnameLower = parsed.pathname.toLowerCase();
  const endsWithMp4 = pathnameLower.endsWith('.mp4');

  const queryKeysLower = Array.from(parsed.searchParams.keys()).map((k) => k.toLowerCase());
  const altMedia = (parsed.searchParams.get('alt') || '').toLowerCase() === 'media';
  const hasSignedParam =
    altMedia || queryKeysLower.some((k) => SIGNED_DOWNLOAD_QUERY_KEYS.includes(k));
  const hasDownloadPath =
    pathnameLower.includes('/dl/') ||
    pathnameLower.includes('/download/') ||
    pathnameLower.includes('/o/');

  if (!endsWithMp4 && !hasSignedParam && !hasDownloadPath) {
    return {
      valid: false,
      url: '',
      reason: 'videoUrl must end with .mp4 or be a signed HTTPS download URL',
    };
  }

  return { valid: true, url: parsed.toString(), reason: '' };
}

/**
 * Validates an optional public HTTPS cover/thumbnail URL so Make.com never receives
 * empty, relative, `http://`, `blob:`, or `data:` cover URLs.
 */
export function validatePublicHttpsCoverUrl(rawUrl?: unknown): string | undefined {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return undefined;
  const trimmed = rawUrl.trim();
  const lower = trimmed.toLowerCase();
  if (!lower.startsWith('https://') || lower.startsWith('blob:') || lower.startsWith('data:')) {
    return undefined;
  }
  try {
    const parsed = validateExternalUrl(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (
      parsed.protocol !== 'https:' ||
      !host.includes('.') ||
      host.endsWith('.run.app') ||
      host.includes('viralloop-studio-video-rendering-pipeline.ai.studio')
    ) {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

/**
 * Verifies that a generated or provided public media URL returns HTTP 200/206
 * over HTTPS with real binary content and is NOT an internal HTML challenge (__cookie_check.html).
 */
export async function verifyPublicDirectDownloadUrl(url: string): Promise<boolean> {
  if (!url || typeof url !== 'string' || !url.toLowerCase().startsWith('https://')) {
    return false;
  }
  if (isDisallowedPlaceholderVideoUrl(url)) {
    return false;
  }
  try {
    const res = await fetch(url, {
      method: 'HEAD',
      signal: AbortSignal.timeout(6000),
      headers: {
        'User-Agent': 'LoopReel-Studio-Verifier/1.0',
      },
    });
    if (!res.ok) return false;
    const ctype = (res.headers.get('content-type') || '').toLowerCase();
    // Reject HTML error pages or cookie checks masquerading as 200 OK
    if (ctype.includes('text/html') || ctype.includes('application/json')) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensures a media asset (MP4 video or JPG cover) is hosted on a 100% publicly
 * accessible HTTPS direct download URL without AI Studio internal auth or cookie checks
 * (__cookie_check.html), so external automation tools (Make.com, Instagram, Buffer,
 * TikTok, YouTube) can download the raw binary directly.
 */
export async function ensurePublicDirectMediaUrl(
  inputUrlOrPath: string,
  preferredFilename?: string,
  options?: { mediaKind?: 'video' | 'image'; skipRemoteHeadCheck?: boolean }
): Promise<string> {
  const mediaKind = options?.mediaKind || 'video';
  if (!inputUrlOrPath || typeof inputUrlOrPath !== 'string' || !inputUrlOrPath.trim()) {
    throw new Error(AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG);
  }

  const trimmed = inputUrlOrPath.trim();
  const lower = trimmed.toLowerCase();

  if (
    lower.startsWith('blob:') ||
    lower.startsWith('data:') ||
    lower.startsWith('file:') ||
    lower.startsWith('javascript:')
  ) {
    throw new Error(AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG);
  }

  // Explicitly block broken sample/placeholder URLs
  if (isDisallowedPlaceholderVideoUrl(trimmed)) {
    throw new Error(AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG);
  }

  // If already an external third-party public HTTPS URL (e.g. tmpfiles, s3, r2, firebase storage, etc.)
  // and NOT our internal dev Cloud Run container, localhost, or tryloopreel.com local proxy
  if (
    lower.startsWith('https://') &&
    !lower.includes('.run.app') &&
    !lower.includes('localhost') &&
    !lower.includes('127.0.0.1') &&
    !lower.includes('tryloopreel.com') &&
    !lower.includes('viralloop-studio-video-rendering-pipeline.ai.studio')
  ) {
    if (mediaKind === 'video') {
      const check = validatePublicHttpsVideoUrl(trimmed);
      if (!check.valid) {
        throw new Error(`${AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (${check.reason})`);
      }
      if (!options?.skipRemoteHeadCheck) {
        const reachable = await verifyPublicDirectDownloadUrl(check.url);
        if (!reachable) {
          throw new Error(`${AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG} (external URL not reachable)`);
        }
      }
      return check.url;
    } else {
      const validCover = validatePublicHttpsCoverUrl(trimmed);
      if (!validCover) {
        throw new Error('Cover URL is not a valid public HTTPS URL.');
      }
      return validCover;
    }
  }

  // Only attempt local file resolution for genuine render/asset paths (never arbitrary invalid strings)
  const isLocalRenderLike =
    trimmed.startsWith('/api/renders/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.includes('/api/renders/') ||
    trimmed.includes('/assets/promo/');

  if (!isLocalRenderLike) {
    throw new Error(AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG);
  }

  // Extract the filename from /api/renders/xyz.mp4 or URL
  let filename = preferredFilename || '';
  if (!filename) {
    const urlWithoutQuery = trimmed.split('?')[0];
    filename = path.basename(urlWithoutQuery);
  }

  // Resolve local file on disk
  let resolvedLocalPath = resolveExistingRenderFile(filename);
  if (!resolvedLocalPath) {
    const candidates = [
      path.resolve(process.cwd(), 'public/assets/promo', filename),
      path.resolve(process.cwd(), 'dist/assets/promo', filename),
      path.resolve(process.cwd(), 'public', filename),
      path.resolve(process.cwd(), 'public/assets/renders', filename),
    ];
    for (const cand of candidates) {
      if (fs.existsSync(cand)) {
        resolvedLocalPath = cand;
        break;
      }
    }
  }

  // If we have a local file on disk, upload it to a public HTTPS host
  if (resolvedLocalPath && fs.existsSync(resolvedLocalPath)) {
    try {
      const fileBytes = fs.readFileSync(resolvedLocalPath);
      const ext = path.extname(resolvedLocalPath).toLowerCase();
      const mimeType =
        ext === '.mp4'
          ? 'video/mp4'
          : ext === '.jpg' || ext === '.jpeg'
          ? 'image/jpeg'
          : ext === '.png'
          ? 'image/png'
          : ext === '.wav'
          ? 'audio/wav'
          : 'application/octet-stream';

      const blob = new Blob([fileBytes], { type: mimeType });
      const formData = new FormData();
      formData.append('file', blob, filename);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 45000);

      const uploadRes = await fetch('https://tmpfiles.org/api/v1/upload', {
        method: 'POST',
        body: formData,
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (uploadRes.ok) {
        const uploadJson = (await uploadRes.json().catch(() => null)) as any;
        if (uploadJson?.status === 'success' && uploadJson?.data?.url) {
          const landingPageUrl = String(uploadJson.data.url).replace(/^http:\/\//i, 'https://');
          const pageRes = await fetch(landingPageUrl, { signal: AbortSignal.timeout(8000) });
          if (pageRes.ok) {
            const pageHtml = await pageRes.text();
            const match = pageHtml.match(/href="([^"]*tmpfiles\.org\/dl\/[^"]+)"/i);
            if (match && match[1]) {
              // Always enforce HTTPS so Make.com never throws "Enter a valid HTTPS URL"
              const directDlLink = match[1].replace(/^http:\/\//i, 'https://');
              const isDirectOk = await verifyPublicDirectDownloadUrl(directDlLink);
              if (isDirectOk) {
                if (mediaKind === 'video') {
                  const check = validatePublicHttpsVideoUrl(directDlLink);
                  if (check.valid) {
                    console.log(
                      `[publicMediaUploader] Verified direct HTTPS download URL for ${filename} (${(fileBytes.length / (1024 * 1024)).toFixed(2)} MB) -> ${check.url}`
                    );
                    return check.url;
                  }
                } else {
                  return directDlLink;
                }
              }
            }
          }
        }
      }
    } catch (uploadErr: any) {
      console.warn(
        `[publicMediaUploader] Direct host upload for ${filename} failed: ${uploadErr.message}. Checking canonical domain.`
      );
    }
  }

  // Fallback to canonical public production domain ONLY if verified publicly reachable over HTTPS
  if (filename) {
    const canonicalUrl = `${PUBLIC_CANONICAL_DOMAIN}/api/renders/${encodeURIComponent(filename)}`;
    if (mediaKind === 'video') {
      const check = validatePublicHttpsVideoUrl(canonicalUrl);
      if (check.valid && (await verifyPublicDirectDownloadUrl(check.url))) {
        return check.url;
      }
    } else if (await verifyPublicDirectDownloadUrl(canonicalUrl)) {
      return canonicalUrl;
    }
  }

  throw new Error(AUTOPILOT_SKIPPED_NO_VIDEO_URL_MSG);
}
