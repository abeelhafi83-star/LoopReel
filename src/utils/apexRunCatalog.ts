import {
  APEX_CINEMA_PRESETS,
  TRUE_ANIMAL_HERO_PRESETS,
  VIRAL_SKIT_TEMPLATES,
} from '../../lib/viralSkitPresets';
import type { AutopilotRunLogRecord } from '../components/AutopilotDailyControlCenter';
import type { ExportedVideoCostDoc } from '../data/aiUsageTracker';
import type { AutopilotRunDoc } from '../data/autopilotFirestore';
import type { DraftProject } from '../types/renderManifest';

export type CatalogVideoSource = 'daily_autopilot' | 'firestore_channel' | 'firestore_export';

export interface UnifiedAutopilotVideoRecord extends AutopilotRunLogRecord {
  catalogSource?: CatalogVideoSource;
  durationSec?: number;
  totalCostUsd?: number;
  videoType?: 'true_animation' | 'image_scenes';
  channelName?: string;
}

const APEX_PRESET_TITLES = new Set(
  APEX_CINEMA_PRESETS.map((p) => p.title.trim().toLowerCase())
);
const SKIT_PRESET_TITLES = new Set(
  VIRAL_SKIT_TEMPLATES.map((p) => p.title.trim().toLowerCase())
);
const ANIMAL_PRESET_TITLES = new Set(
  TRUE_ANIMAL_HERO_PRESETS.map((p) => p.title.trim().toLowerCase())
);

const APEX_KEYWORDS = [
  'sub-zero',
  'sub zero',
  'whiteout trench',
  'whiteout',
  'apex cinema',
  'apex labs',
  'impossible survival',
  'abyssal',
  'mariana',
  'k2',
  'denali',
  'orbital drift',
  'meltdown',
  'inferno',
  'cataclysm',
  'doomsday',
  'redline',
  'blackout',
];

export function normalizeVideoTitleKey(title: string): string {
  return String(title || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function isApexCinemaTitle(title: string): boolean {
  const clean = String(title || '').trim().toLowerCase();
  if (!clean) return false;
  if (APEX_PRESET_TITLES.has(clean)) return true;
  for (const presetTitle of APEX_PRESET_TITLES) {
    if (clean.includes(presetTitle) || presetTitle.includes(clean)) {
      if (clean.length >= 5) return true;
    }
  }
  return APEX_KEYWORDS.some((kw) => clean.includes(kw));
}

export function inferLaneFromTitleAndType(
  title: string,
  videoType?: 'true_animation' | 'image_scenes'
): 'animal-heroes' | 'silent-skits' | 'apex-cinema' {
  const clean = String(title || '').trim().toLowerCase();
  if (isApexCinemaTitle(clean)) return 'apex-cinema';
  if (SKIT_PRESET_TITLES.has(clean) || videoType === 'true_animation') return 'silent-skits';
  if (ANIMAL_PRESET_TITLES.has(clean)) return 'animal-heroes';
  return 'animal-heroes';
}

export function getLaneDisplayLabel(
  lane: 'animal-heroes' | 'silent-skits' | 'apex-cinema' | string
): string {
  if (lane === 'apex-cinema') return 'Apex Cinema Labs (Lane D)';
  if (lane === 'silent-skits') return 'Silent Pet Skits (Lane B)';
  if (lane === 'animal-heroes') return 'True Animal Heroes (Lane A)';
  return lane;
}

function isUsableUserMediaUrl(url?: string | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.includes('/assets/promo/')) return false;
  return (
    clean.startsWith('/api/renders/') ||
    clean.startsWith('/api/download-mp4') ||
    clean.startsWith('https://') ||
    clean.startsWith('http://')
  );
}

/**
 * Merges server-side Daily Autopilot runs, Firestore Episode Queue runs,
 * Firestore Exported Video Cost records (which persist Apex/Lane D creations
 * like "Sub-Zero" and "Whiteout Trench" across domains & container restarts),
 * and local IndexedDB drafts into one deduplicated catalog.
 */
export function mergeAutopilotAndApexVideos(params: {
  serverRuns?: AutopilotRunLogRecord[];
  exportedVideos?: ExportedVideoCostDoc[];
  channelRuns?: Array<AutopilotRunDoc & { channelName?: string }>;
  drafts?: DraftProject[];
  includeAllStudioExports?: boolean;
}): UnifiedAutopilotVideoRecord[] {
  const serverRuns = Array.isArray(params.serverRuns) ? params.serverRuns : [];
  const exportedVideos = Array.isArray(params.exportedVideos) ? params.exportedVideos : [];
  const channelRuns = Array.isArray(params.channelRuns) ? params.channelRuns : [];
  const drafts = Array.isArray(params.drafts) ? params.drafts : [];
  const includeAllStudioExports = Boolean(params.includeAllStudioExports);

  // Build quick draft URL lookup by id and normalized title
  const draftById = new Map<string, DraftProject>();
  const draftByTitle = new Map<string, DraftProject>();
  for (const d of drafts) {
    if (d.id) draftById.set(d.id, d);
    if (d.job?.jobId) draftById.set(d.job.jobId, d);
    const tk = normalizeVideoTitleKey(d.name || d.job?.title || '');
    if (tk && !draftByTitle.has(tk)) draftByTitle.set(tk, d);
  }

  const findDraftMedia = (id: string, title: string): { mp4: string; cover: string } => {
    const match = draftById.get(id) || draftByTitle.get(normalizeVideoTitleKey(title));
    if (!match) return { mp4: '', cover: '' };
    return {
      mp4: isUsableUserMediaUrl(match.lastRenderUrl) ? String(match.lastRenderUrl).trim() : '',
      cover: isUsableUserMediaUrl(match.lastCoverUrl) ? String(match.lastCoverUrl).trim() : '',
    };
  };

  const merged: UnifiedAutopilotVideoRecord[] = [];
  const byId = new Map<string, UnifiedAutopilotVideoRecord>();
  const byTitle = new Map<string, UnifiedAutopilotVideoRecord>();

  const registerRecord = (rec: UnifiedAutopilotVideoRecord) => {
    merged.push(rec);
    byId.set(rec.id, rec);
    const tk = normalizeVideoTitleKey(rec.title);
    if (tk && !byTitle.has(tk)) byTitle.set(tk, rec);
  };

  // 1) Server Daily Autopilot runs (authoritative when present)
  for (const run of serverRuns) {
    const inferredLane = isApexCinemaTitle(run.title) ? 'apex-cinema' : run.resolvedLane;
    const draftMedia = !isUsableUserMediaUrl(run.mp4_url)
      ? findDraftMedia(run.id, run.title)
      : { mp4: '', cover: '' };
    const resolvedMp4 = isUsableUserMediaUrl(run.mp4_url) ? run.mp4_url.trim() : draftMedia.mp4;
    const mediaReady =
      /^https:\/\//i.test(resolvedMp4) &&
      !/tmpfiles\.org/i.test(resolvedMp4) &&
      Number(run.size_bytes || 0) > 0 &&
      (run.media_status === 'ready' || run.downloadable === true);
    const record: UnifiedAutopilotVideoRecord = {
      ...run,
      status: run.status === 'completed' && !mediaReady ? 'missing_media' : run.status,
      media_status: mediaReady ? 'ready' : run.status === 'upload_failed' ? 'upload_failed' : 'missing_media',
      downloadable: mediaReady,
      resolvedLane: inferredLane,
      mp4_url: resolvedMp4,
      cover_url: isUsableUserMediaUrl(run.cover_url) ? run.cover_url.trim() : draftMedia.cover,
      catalogSource: 'daily_autopilot',
    };
    registerRecord(record);
  }

  // 2) Firestore Episode Queue channel runs (survives across domains & container restarts)
  for (const cr of channelRuns) {
    const titleKey = normalizeVideoTitleKey(cr.title || cr.topic);
    const existing = byId.get(cr.id) || (titleKey ? byTitle.get(titleKey) : undefined);
    const validVideo = isUsableUserMediaUrl(cr.mediaUrl || cr.videoUrl) ? String(cr.mediaUrl || cr.videoUrl).trim() : '';
    const validCover = isUsableUserMediaUrl(cr.coverUrl) ? cr.coverUrl.trim() : '';

    if (existing) {
      if ((!existing.mp4_url || existing.media_status !== 'ready') && validVideo) existing.mp4_url = validVideo;
      if (cr.mediaStatus === 'ready' && Number(cr.sizeBytes || cr.size || 0) > 0 && /^https:\/\//i.test(validVideo)) {
        existing.status = existing.status === 'failed' ? existing.status : 'completed';
        existing.media_status = 'ready';
        existing.downloadable = true;
        existing.size_bytes = cr.sizeBytes || cr.size;
        existing.error = undefined;
      }
      if (cr.triggerSource === 'scheduled' || cr.triggerSource === 'cron') existing.trigger = 'cron';
      if (!existing.cover_url && validCover) existing.cover_url = validCover;
      if (!existing.durationSec && cr.durationSec) existing.durationSec = cr.durationSec;
      if (!existing.channelName && cr.channelName) existing.channelName = cr.channelName;
      continue;
    }

    const inferredLane = inferLaneFromTitleAndType(cr.title || cr.topic);
    const draftMedia = !validVideo ? findDraftMedia(cr.id, cr.title) : { mp4: '', cover: '' };
    const createdIso =
      typeof (cr.createdAt as any)?.toMillis === 'function'
        ? new Date((cr.createdAt as any).toMillis()).toISOString()
        : typeof (cr.createdAt as any)?.seconds === 'number'
        ? new Date((cr.createdAt as any).seconds * 1000).toISOString()
        : new Date().toISOString();

    const channelMp4 = validVideo || draftMedia.mp4;
    const channelMediaReady =
      cr.mediaStatus === 'ready' &&
      /^https:\/\//i.test(channelMp4) &&
      !/tmpfiles\.org/i.test(channelMp4) &&
      Number(cr.sizeBytes || cr.size || 0) > 0;
    registerRecord({
      id: cr.id,
      ownerId: cr.ownerId || 'owner',
      status: cr.status === 'failed' ? 'failed' : channelMediaReady ? 'completed' : 'missing_media',
      media_status: channelMediaReady ? 'ready' : 'missing_media',
      downloadable: channelMediaReady,
      size_bytes: cr.sizeBytes || cr.size,
      media_id: cr.mediaId,
      lane: inferredLane,
      resolvedLane: inferredLane,
      title: cr.title || cr.topic || 'Autopilot Episode',
      topic: cr.topic || cr.title || 'Autopilot Episode',
      mp4_url: channelMp4,
      cover_url: validCover || draftMedia.cover,
      storage_mode: validVideo.startsWith('https://')
        ? 'storage_bucket'
        : 'local_renders_public_fallback',
      credits_used: channelMediaReady ? (inferredLane === 'silent-skits' ? 50 : 12) : 0,
      created_at: createdIso,
      error: cr.errorMessage || (channelMediaReady ? undefined : 'Missing MP4 — relink existing R2 media or re-render.'),
      trigger: cr.triggerSource === 'scheduled' || cr.triggerSource === 'cron' ? 'cron' : cr.triggerSource === 'manual' ? 'manual' : 'unknown',
      share_caption: `${cr.title} — ${cr.topic} #shorts #tiktok #reels`,
      shared_platforms: cr.status === 'published' ? cr.platforms || ['Webhook'] : [],
      vault_source: 'preset',
      catalogSource: 'firestore_channel',
      durationSec: cr.durationSec,
      channelName: cr.channelName,
    });
  }

  // 3) Firestore Exported Video Costs (captures Apex Cinema Labs & Autopilot exports across domains)
  for (const exp of exportedVideos) {
    const isApex = isApexCinemaTitle(exp.title);
    const isAutopilotSource = exp.source === 'autopilot';
    if (!isApex && !isAutopilotSource && !includeAllStudioExports) {
      continue;
    }

    const titleKey = normalizeVideoTitleKey(exp.title);
    const existing =
      byId.get(exp.projectId) ||
      byId.get(exp.id) ||
      (titleKey ? byTitle.get(titleKey) : undefined);

    if (existing) {
      if (isApex) existing.resolvedLane = 'apex-cinema';
      if (!existing.durationSec && exp.durationSec) existing.durationSec = exp.durationSec;
      if (existing.totalCostUsd === undefined) existing.totalCostUsd = exp.totalCostUsd;
      if (!existing.videoType) existing.videoType = exp.videoType;
      continue;
    }

    const inferredLane = inferLaneFromTitleAndType(exp.title, exp.videoType);
    const draftMedia = findDraftMedia(exp.projectId || exp.id, exp.title);
    const createdIso = exp.createdAtMs
      ? new Date(exp.createdAtMs).toISOString()
      : new Date().toISOString();

    registerRecord({
      id: exp.projectId || exp.id,
      ownerId: exp.userId || 'owner',
      // Cost history only until relink verifies R2 HEAD + persistence.
      status: 'missing_media',
      media_status: 'missing_media',
      downloadable: false,
      lane: inferredLane,
      resolvedLane: inferredLane,
      title: exp.title || 'Untitled Video',
      topic: isApex ? `Apex Cinema Labs · ${exp.title}` : exp.title,
      mp4_url: draftMedia.mp4,
      cover_url: draftMedia.cover,
      storage_mode: draftMedia.mp4.startsWith('https://')
        ? 'storage_bucket'
        : 'local_renders_public_fallback',
      credits_used: 0,
      created_at: createdIso,
      trigger: 'unknown',
      share_caption: `${exp.title} ${isApex ? '#apexcinemalabs #survival #shorts' : '#shorts #tiktok #reels'}`,
      shared_platforms: [],
      vault_source: 'preset',
      catalogSource: 'firestore_export',
      durationSec: exp.durationSec,
      totalCostUsd: exp.totalCostUsd,
      videoType: exp.videoType,
    });
  }

  return merged.sort((a, b) => {
    const ta = Date.parse(a.created_at || '') || 0;
    const tb = Date.parse(b.created_at || '') || 0;
    return tb - ta;
  });
}
