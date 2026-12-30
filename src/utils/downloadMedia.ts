export const MISSING_VIDEO_ERROR_MESSAGE = 'Video file missing — re-render needed';
export const DEFAULT_MP4_DOWNLOAD_FILENAME = 'loopreel-video.mp4';

export interface MediaAvailabilityResult {
  available: boolean;
  sizeBytes?: number;
  contentType?: string;
  reason?: string;
}

/**
 * Turns any episode/project title or filename into a clean, safe download filename.
 */
export function sanitizeMediaFilename(
  titleOrFilename?: string | null,
  fallbackExt: 'mp4' | 'jpg' = 'mp4'
): string {
  const raw = String(titleOrFilename || '').trim();
  const ext = fallbackExt === 'jpg' ? '.jpg' : '.mp4';
  if (!raw) return fallbackExt === 'jpg' ? 'loopreel-cover.jpg' : DEFAULT_MP4_DOWNLOAD_FILENAME;

  const withoutExt = raw.replace(/\.(mp4|webm|jpg|jpeg|png)$/i, '');
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[_-]+|[_-]+$/g, '')
    .slice(0, 80);

  return `${slug || 'loopreel-video'}${ext}`;
}

export function formatBytesCompact(bytes?: number): string {
  if (!bytes || !Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

/**
 * Extracts a clean ID for /api/download-mp4?id=...
 * - "/api/renders/job_abc.mp4" -> "job_abc.mp4"
 * - Same-origin "https://host/api/renders/job_abc.mp4" -> "job_abc.mp4"
 * - Other local /assets/... or external https://... URLs -> preserved as-is
 */
export function extractDownloadMp4Id(urlOrId: string): string {
  const trimmed = String(urlOrId || '').trim();
  if (!trimmed) return '';

  if (trimmed.startsWith('/api/renders/')) {
    return decodeURIComponent(trimmed.slice('/api/renders/'.length).split('?')[0].split('#')[0]);
  }

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname.startsWith('/api/renders/')) {
        return decodeURIComponent(parsed.pathname.slice('/api/renders/'.length));
      }
    } catch {
      // fall through
    }
  }

  return trimmed;
}

/**
 * Builds the dedicated mobile-safe MP4 proxy URL:
 * /api/download-mp4?id=<id>
 * Default server headers:
 *   Content-Type: video/mp4
 *   Content-Disposition: attachment; filename="loopreel-video.mp4"
 * Pass { inline: true } for the "Open Video" ("Long-Press to Save") mobile fallback.
 */
export function buildDownloadMp4ProxyUrl(
  urlOrId: string,
  opts?: { filename?: string; inline?: boolean }
): string {
  const id = extractDownloadMp4Id(urlOrId);
  const params = new URLSearchParams({ id });
  if (opts?.filename && opts.filename.trim() && opts.filename.trim() !== DEFAULT_MP4_DOWNLOAD_FILENAME) {
    params.set('filename', sanitizeMediaFilename(opts.filename, 'mp4'));
  }
  if (opts?.inline) {
    params.set('inline', '1');
  }
  return `/api/download-mp4?${params.toString()}`;
}

/**
 * Builds the generic hardened server download URL (used for cover JPGs or arbitrary media).
 */
export function buildServerDownloadUrl(url: string, filename: string): string {
  const isJpg =
    filename.toLowerCase().endsWith('.jpg') || filename.toLowerCase().endsWith('.jpeg');
  if (!isJpg) {
    return buildDownloadMp4ProxyUrl(url, { filename });
  }
  const safeFilename = sanitizeMediaFilename(filename, 'jpg');
  const params = new URLSearchParams({
    url: url.trim(),
    filename: safeFilename,
  });
  return `/api/media/download?${params.toString()}`;
}

/**
 * Performs an authoritative HEAD request against /api/download-mp4?id=...
 * verifying HTTP 200 and Content-Length > 0 before enabling Download.
 * Also supports blob: and data: URLs safely in the browser.
 */
export async function headCheckMp4(url?: string | null): Promise<MediaAvailabilityResult> {
  const trimmed = String(url || '').trim();
  if (!trimmed) {
    return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
  }

  if (trimmed.startsWith('blob:')) {
    try {
      const res = await fetch(trimmed);
      if (!res.ok) return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
      const blob = await res.blob();
      if (blob.size <= 0) return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
      return {
        available: true,
        sizeBytes: blob.size,
        contentType: blob.type || 'video/mp4',
      };
    } catch {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }
  }

  if (trimmed.startsWith('data:')) {
    const commaIdx = trimmed.indexOf(',');
    const payloadLen = commaIdx >= 0 ? trimmed.length - commaIdx - 1 : 0;
    if (payloadLen <= 32) {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }
    return {
      available: true,
      sizeBytes: Math.floor((payloadLen * 3) / 4),
      contentType: 'video/mp4',
    };
  }

  try {
    const proxyUrl = buildDownloadMp4ProxyUrl(trimmed);
    const res = await fetch(proxyUrl, {
      method: 'HEAD',
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (!res.ok) {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }

    const ct = (res.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json')) {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }

    const contentLengthHeader = res.headers.get('content-length');
    const sizeBytes = contentLengthHeader ? Number.parseInt(contentLengthHeader, 10) : NaN;
    if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
      // Fallback to /api/media/check if upstream proxy stripped Content-Length
      const fallback = await checkMediaAvailable(trimmed);
      if (fallback.available && (!fallback.sizeBytes || fallback.sizeBytes > 0)) {
        return fallback;
      }
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }

    return {
      available: true,
      sizeBytes,
      contentType: ct || 'video/mp4',
    };
  } catch {
    return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
  }
}

/**
 * Verifies that a media URL actually exists and resolves to a non-empty playable file.
 */
export async function checkMediaAvailable(url?: string | null): Promise<MediaAvailabilityResult> {
  const trimmed = String(url || '').trim();
  if (!trimmed) {
    return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
  }

  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    return headCheckMp4(trimmed);
  }

  try {
    const res = await fetch(`/api/media/check?url=${encodeURIComponent(trimmed)}`, {
      method: 'GET',
      credentials: 'same-origin',
      cache: 'no-store',
    });
    const data = await res.json().catch(() => null);
    if (!res.ok || !data?.success) {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }
    const sizeBytes = typeof data.sizeBytes === 'number' ? data.sizeBytes : undefined;
    if (typeof sizeBytes === 'number' && sizeBytes <= 0) {
      return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
    }
    return {
      available: Boolean(data.available),
      sizeBytes,
      contentType: typeof data.contentType === 'string' ? data.contentType : undefined,
      reason: data.available ? undefined : data.reason || MISSING_VIDEO_ERROR_MESSAGE,
    };
  } catch {
    return { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
  }
}

/**
 * Verifies a batch of media URLs in one round-trip (plus local checks for blob:/data:).
 */
export async function checkMediaBatch(
  urls: Array<string | null | undefined>
): Promise<Record<string, MediaAvailabilityResult>> {
  const unique = Array.from(
    new Set(urls.map((u) => String(u || '').trim()).filter(Boolean))
  );
  const results: Record<string, MediaAvailabilityResult> = {};
  const serverUrls: string[] = [];

  for (const u of unique) {
    if (u.startsWith('blob:') || u.startsWith('data:')) {
      results[u] = await headCheckMp4(u);
    } else {
      serverUrls.push(u);
    }
  }

  if (serverUrls.length > 0) {
    try {
      const res = await fetch('/api/media/check-batch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ urls: serverUrls.slice(0, 30) }),
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data?.success && data.results && typeof data.results === 'object') {
        for (const u of serverUrls) {
          const item = data.results[u];
          const sizeBytes = typeof item?.sizeBytes === 'number' ? item.sizeBytes : undefined;
          const ok = Boolean(item?.available) && (sizeBytes === undefined || sizeBytes > 0);
          results[u] = ok
            ? {
                available: true,
                sizeBytes,
                contentType: typeof item.contentType === 'string' ? item.contentType : undefined,
              }
            : { available: false, reason: item?.reason || MISSING_VIDEO_ERROR_MESSAGE };
        }
      } else {
        for (const u of serverUrls) {
          results[u] = { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
        }
      }
    } catch {
      for (const u of serverUrls) {
        results[u] = { available: false, reason: MISSING_VIDEO_ERROR_MESSAGE };
      }
    }
  }

  return results;
}

export function isLikelyMobileDevice(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android|iPhone|iPad|iPod|Mobile|CriOS|FxiOS/i.test(ua);
}

/**
 * Downloads a verified media file (MP4 video or JPG cover).
 * - For MP4s on server/public URLs: performs HEAD check size > 0 first against /api/download-mp4?id=...
 *   Then triggers direct native browser attachment download via /api/download-mp4?id=...
 *   (Content-Type: video/mp4 + Content-Disposition: attachment; filename="loopreel-video.mp4" or custom filename).
 * - For blob:/data: URLs or JPG covers: validates non-empty blob before saving.
 * Never silently downloads an empty/HTML/404 response — throws a clear error instead.
 */
export async function downloadMediaFile(
  url: string,
  filenameOrTitle?: string,
  options?: { useDefaultLoopreelName?: boolean }
): Promise<{ filename: string; sizeBytes: number; proxyUrl?: string }> {
  const trimmed = String(url || '').trim();
  if (!trimmed) {
    throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
  }

  const rawName = String(filenameOrTitle || '').trim();
  const isJpg = rawName.toLowerCase().endsWith('.jpg') || rawName.toLowerCase().endsWith('.jpeg');
  const safeFilename = options?.useDefaultLoopreelName
    ? DEFAULT_MP4_DOWNLOAD_FILENAME
    : isJpg
    ? sanitizeMediaFilename(rawName, 'jpg')
    : rawName
    ? sanitizeMediaFilename(rawName, 'mp4')
    : DEFAULT_MP4_DOWNLOAD_FILENAME;

  // Browser-local blob: or data: URLs
  if (trimmed.startsWith('blob:') || trimmed.startsWith('data:')) {
    let response: Response;
    try {
      response = await fetch(trimmed);
    } catch {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }
    if (!response.ok) {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }
    const rawBlob = await response.blob();
    if (!rawBlob || rawBlob.size <= 0) {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }
    const mimeType =
      rawBlob.type && !rawBlob.type.includes('text/html') && !rawBlob.type.includes('application/json')
        ? rawBlob.type
        : isJpg
        ? 'image/jpeg'
        : 'video/mp4';
    const typedBlob = new Blob([rawBlob], { type: mimeType });
    const blobUrl = URL.createObjectURL(typedBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = safeFilename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 45_000);
    return { filename: safeFilename, sizeBytes: typedBlob.size };
  }

  // MP4 download via dedicated /api/download-mp4?id=... proxy
  if (!isJpg) {
    const proxyUrl = buildDownloadMp4ProxyUrl(trimmed, {
      filename: options?.useDefaultLoopreelName ? undefined : safeFilename,
    });

    // Authoritative HEAD check verifying HTTP 200 and Content-Length > 0 before triggering download
    const headRes = await fetch(proxyUrl, {
      method: 'HEAD',
      credentials: 'same-origin',
      cache: 'no-store',
    });

    if (!headRes.ok) {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }
    const ct = (headRes.headers.get('content-type') || '').toLowerCase();
    if (ct.includes('text/html') || ct.includes('application/json')) {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }
    const lenHeader = headRes.headers.get('content-length');
    const sizeBytes = lenHeader ? Number.parseInt(lenHeader, 10) : 0;
    if (lenHeader && (!Number.isFinite(sizeBytes) || sizeBytes <= 0)) {
      throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
    }

    // Trigger native browser download directly from /api/download-mp4?id=...
    // (Server sets Content-Type: video/mp4 & Content-Disposition: attachment; filename="...")
    // This works cleanly on iOS Safari, Android Chrome, and Desktop without buffering large MP4s in JS RAM.
    const link = document.createElement('a');
    link.href = proxyUrl;
    link.download = safeFilename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    return { filename: safeFilename, sizeBytes: sizeBytes > 0 ? sizeBytes : 0, proxyUrl };
  }

  // Cover JPG download via /api/media/download
  const fetchUrl = buildServerDownloadUrl(trimmed, safeFilename);
  const response = await fetch(fetchUrl, {
    method: 'GET',
    credentials: 'same-origin',
  });

  if (!response.ok) {
    const errJson = await response.json().catch(() => null);
    throw new Error(errJson?.error || MISSING_VIDEO_ERROR_MESSAGE);
  }
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (contentType.includes('text/html') || contentType.includes('application/json')) {
    throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
  }
  const rawBlob = await response.blob();
  if (!rawBlob || rawBlob.size <= 0) {
    throw new Error(MISSING_VIDEO_ERROR_MESSAGE);
  }
  const typedBlob = new Blob([rawBlob], { type: 'image/jpeg' });
  const blobUrl = URL.createObjectURL(typedBlob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = safeFilename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 45_000);
  return { filename: safeFilename, sizeBytes: typedBlob.size };
}
