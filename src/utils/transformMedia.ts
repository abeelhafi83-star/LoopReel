import {
  ALLOWED_PHOTO_EXTENSIONS,
  ALLOWED_PHOTO_MIME_TYPES,
  ALLOWED_VIDEO_EXTENSIONS,
  ALLOWED_VIDEO_MIME_TYPES,
  MAX_PHOTO_SIZE_BYTES,
  MAX_VIDEO_DURATION_SEC,
  MAX_VIDEO_SIZE_BYTES,
} from '../data/transformTemplates';

export interface ProcessedTransformMedia {
  kind: 'image' | 'video';
  sourceDataUrl: string;
  fileName: string;
  fileSizeBytes: number;
  width: number;
  height: number;
  sourceDurationSec?: number;
}

export interface FileValidationResult {
  ok: boolean;
  kind?: 'image' | 'video';
  error?: string;
}

function getLowerExtension(fileName: string): string {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

/**
 * Validates file type (JPG/PNG/WebP photo or MP4/MOV video) and file size limits
 * before reading or decoding on the client.
 */
export function validateUploadedTransformFile(file: File): FileValidationResult {
  if (!file) {
    return { ok: false, error: 'Please select a photo or short video file.' };
  }

  const mime = (file.type || '').toLowerCase().trim();
  const ext = getLowerExtension(file.name || '');

  const isPhotoMime = (ALLOWED_PHOTO_MIME_TYPES as readonly string[]).includes(mime);
  const isPhotoExt = (ALLOWED_PHOTO_EXTENSIONS as readonly string[]).includes(ext);
  const isVideoMime = (ALLOWED_VIDEO_MIME_TYPES as readonly string[]).includes(mime);
  const isVideoExt = (ALLOWED_VIDEO_EXTENSIONS as readonly string[]).includes(ext);

  if (isPhotoMime || (!mime && isPhotoExt)) {
    if (file.size <= 0) {
      return { ok: false, error: 'That photo file appears to be empty.' };
    }
    if (file.size > MAX_PHOTO_SIZE_BYTES) {
      return {
        ok: false,
        error: `Photo is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum photo size is 10 MB.`,
      };
    }
    return { ok: true, kind: 'image' };
  }

  if (isVideoMime || (!mime && isVideoExt)) {
    if (file.size <= 0) {
      return { ok: false, error: 'That video file appears to be empty.' };
    }
    if (file.size > MAX_VIDEO_SIZE_BYTES) {
      return {
        ok: false,
        error: `Video is too large (${(file.size / (1024 * 1024)).toFixed(1)} MB). Maximum short video size is 25 MB.`,
      };
    }
    return { ok: true, kind: 'video' };
  }

  return {
    ok: false,
    error:
      'Unsupported file type. Please upload a JPG, PNG, or WebP photo (up to 10 MB), or an MP4 or MOV short video (up to 25 MB, 30s max).',
  };
}

function drawScaledToCanvas(
  source: CanvasImageSource,
  naturalW: number,
  naturalH: number,
  maxDimension = 1280
): { dataUrl: string; width: number; height: number } {
  const safeW = Math.max(1, Math.round(naturalW || 720));
  const safeH = Math.max(1, Math.round(naturalH || 1280));
  const scale = Math.min(1, maxDimension / Math.max(safeW, safeH));
  const targetW = Math.max(1, Math.round(safeW * scale));
  const targetH = Math.max(1, Math.round(safeH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable for image processing.');
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return { dataUrl, width: targetW, height: targetH };
}

/**
 * Decodes an uploaded JPG/PNG/WebP photo client-side and normalizes it to a compact JPEG data URL.
 */
export async function processImageFileClientSide(file: File): Promise<ProcessedTransformMedia> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode that image. Please try another JPG, PNG, or WebP file.'));
      el.src = objectUrl;
    });

    const drawn = drawScaledToCanvas(img, img.naturalWidth, img.naturalHeight, 1280);
    return {
      kind: 'image',
      sourceDataUrl: drawn.dataUrl,
      fileName: file.name,
      fileSizeBytes: file.size,
      width: drawn.width,
      height: drawn.height,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

/**
 * Extracts the first decoded frame from a short MP4/MOV video purely client-side via <video> + <canvas>.
 * The video never leaves the browser; only the extracted JPEG first frame is kept in local state.
 */
export async function extractFirstFrameFromVideoFile(file: File): Promise<ProcessedTransformMedia> {
  const objectUrl = URL.createObjectURL(file);
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';

  try {
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(new Error('Timed out reading video metadata. Please try a shorter MP4 or MOV clip.'));
      }, 10000);

      const cleanup = () => {
        window.clearTimeout(timeoutId);
        video.onloadedmetadata = null;
        video.onerror = null;
      };

      video.onloadedmetadata = () => {
        cleanup();
        resolve();
      };
      video.onerror = () => {
        cleanup();
        reject(new Error('Could not read that video file. Please upload a standard MP4 or MOV clip.'));
      };
      video.src = objectUrl;
    });

    const durationSec = Number.isFinite(video.duration) ? video.duration : 0;
    if (durationSec > MAX_VIDEO_DURATION_SEC + 0.5) {
      throw new Error(
        `Video is too long (${Math.round(durationSec)}s). Please upload a short video up to ${MAX_VIDEO_DURATION_SEC} seconds.`
      );
    }

    // Ensure the first video frame is decoded before drawing onto canvas
    await new Promise<void>((resolve, reject) => {
      const timeoutId = window.setTimeout(() => {
        reject(new Error('Could not extract the first frame from that video. Please try another MP4/MOV or a photo.'));
      }, 8000);

      const finish = () => {
        window.clearTimeout(timeoutId);
        video.onloadeddata = null;
        video.onseeked = null;
        video.onerror = null;
        resolve();
      };

      video.onerror = () => {
        window.clearTimeout(timeoutId);
        reject(new Error('Failed to decode the first frame of this video.'));
      };

      if (video.readyState >= 2) {
        finish();
        return;
      }

      video.onloadeddata = () => {
        try {
          const targetSeek = durationSec > 0.2 ? 0.05 : 0;
          if (targetSeek > 0 && Math.abs(video.currentTime - targetSeek) > 0.01) {
            video.onseeked = finish;
            video.currentTime = targetSeek;
          } else {
            finish();
          }
        } catch {
          finish();
        }
      };
    });

    if (!video.videoWidth || !video.videoHeight) {
      throw new Error('This video has no readable visual frame. Please try an MP4/MOV video or JPG/PNG photo.');
    }

    const drawn = drawScaledToCanvas(video, video.videoWidth, video.videoHeight, 1280);
    return {
      kind: 'video',
      sourceDataUrl: drawn.dataUrl,
      fileName: file.name,
      fileSizeBytes: file.size,
      width: drawn.width,
      height: drawn.height,
      sourceDurationSec: durationSec > 0 ? Number(durationSec.toFixed(1)) : undefined,
    };
  } finally {
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(objectUrl);
  }
}

export async function processUploadedTransformFile(file: File): Promise<ProcessedTransformMedia> {
  const check = validateUploadedTransformFile(file);
  if (!check.ok || !check.kind) {
    throw new Error(check.error || 'Unsupported file.');
  }
  if (check.kind === 'video') {
    return extractFirstFrameFromVideoFile(file);
  }
  return processImageFileClientSide(file);
}
