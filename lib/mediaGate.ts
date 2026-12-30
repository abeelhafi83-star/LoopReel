export type GatedMediaStatus = 'ready' | 'missing_media' | 'upload_failed';

export interface MediaGateInput {
  mp4Url?: string | null;
  sizeBytes?: number | null;
  mediaStatus?: string | null;
  downloadable?: boolean | null;
  storageMode?: string | null;
  storageProvider?: string | null;
  publicHeadVerified?: boolean | null;
  publicHeadStatus?: number | null;
  persisted?: boolean | null;
  uploadFailed?: boolean | null;
}

export interface MediaGateResult {
  ready: boolean;
  status: GatedMediaStatus;
  reason: string;
}

export function isPermanentHttpsMediaUrl(raw?: string | null): boolean {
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

/**
 * Ready/completed requires all of: permanent HTTPS MP4, size > 0,
 * HEAD 200 evidence, and manifest/Firestore persistence. Anything else is
 * cost/history only (missing_media or upload_failed), never Ready Queue.
 */
export function evaluateReadyMediaGate(input: MediaGateInput): MediaGateResult {
  if (input.uploadFailed) {
    return { ready: false, status: 'upload_failed', reason: 'R2 upload failed; media is not Ready.' };
  }
  if (!isPermanentHttpsMediaUrl(input.mp4Url)) {
    return { ready: false, status: 'missing_media', reason: 'No permanent HTTPS MP4 URL.' };
  }
  if (!(Number(input.sizeBytes || 0) > 0)) {
    return { ready: false, status: 'missing_media', reason: 'MP4 size is missing or zero.' };
  }
  const headVerified =
    input.publicHeadVerified === true ||
    Number(input.publicHeadStatus || 0) === 200 ||
    input.mediaStatus === 'ready';
  if (!headVerified) {
    return { ready: false, status: 'missing_media', reason: 'MP4 HEAD 200 has not been verified.' };
  }
  if (input.persisted !== true) {
    return { ready: false, status: 'missing_media', reason: 'MP4 is not persisted in manifest/Firestore.' };
  }
  return { ready: true, status: 'ready', reason: 'Permanent MP4 HEAD-verified and persisted.' };
}

export function isReadyQueueRecord(record: MediaGateInput & {
  status?: string | null;
  sharedPlatforms?: string[] | null;
  shared_platforms?: string[] | null;
  dryRun?: boolean | null;
  dry_run?: boolean | null;
}): boolean {
  if (record.status !== 'completed' || record.dryRun || record.dry_run) return false;
  const shared = record.sharedPlatforms || record.shared_platforms || [];
  if (shared.length > 0) return false;
  return evaluateReadyMediaGate(record).ready;
}
