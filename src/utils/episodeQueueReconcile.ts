import type { AutopilotRunDoc } from '../data/autopilotFirestore';

export interface ServerReadyRunLike {
  id: string;
  story_id?: string;
  title: string;
  topic?: string;
  description?: string;
  share_caption?: string;
  status?: string;
  dry_run?: boolean;
  mp4_url?: string;
  cover_url?: string;
  media_id?: string;
  size_bytes?: number;
  downloadable?: boolean;
  media_status?: 'ready' | 'missing' | string;
  shared_platforms?: string[];
  make_dispatch_status?: 'sending' | 'sent' | 'failed' | 'unknown' | string;
  completed_at?: string;
  created_at?: string;
}

export interface EpisodeQueueReconcileResult {
  runs: AutopilotRunDoc[];
  backfills: AutopilotRunDoc[];
  hiddenDuplicateIds: string[];
  reconciledIds: string[];
  synthesizedIds: string[];
}

export function normalizeEpisodeTitleKey(raw: string): string {
  return String(raw || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/(\d),(?=\d)/g, '$1')
    .replace(/&/g, ' and ')
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

const GENERIC_SEGMENTS = new Set([
  'api', 'download-mp4', 'renders', 'render', 'media', 'video', 'videos',
  'mp4', 'mov', 'webm', 'tryloopreel.com', 'www.tryloopreel.com',
]);

function cleanId(raw: unknown): string {
  return String(raw || '').trim().replace(/\.(mp4|mov|webm)$/i, '');
}

/** Strong identity only: explicit IDs, query id/mediaId, or final filename stem.
 * Generic path segments (api/download-mp4/renders) must never match — they
 * caused Night Bus media to attach to an Underground City episode. */
export function extractMediaIdentityKeys(values: Array<unknown>): Set<string> {
  const out = new Set<string>();
  const add = (raw: unknown) => {
    const value = cleanId(raw).toLowerCase();
    if (value && !GENERIC_SEGMENTS.has(value) && value.length >= 4) out.add(value);
  };
  for (const raw of values) {
    const value = String(raw || '').trim();
    if (!value) continue;
    if (!value.includes('/') && !value.includes('?')) { add(value); continue; }
    try {
      const parsed = new URL(value, 'https://tryloopreel.com');
      add(parsed.searchParams.get('id'));
      add(parsed.searchParams.get('mediaId'));
      add(parsed.searchParams.get('media_id'));
      add(parsed.searchParams.get('filename'));
      const segments = parsed.pathname.split('/').filter(Boolean);
      const last = segments[segments.length - 1];
      // Filename stem only when it looks like an ID, not a title slug alone:
      // require a digit or underscore (render/media IDs have both typically).
      if (last && /[\d_]/.test(cleanId(last))) add(decodeURIComponent(last));
    } catch { add(value); }
  }
  return out;
}

function isReadyServerRun(run: ServerReadyRunLike): boolean {
  const url = String(run.mp4_url || '').trim();
  const hasSize = run.size_bytes !== undefined && run.size_bytes !== null;
  const size = Number(run.size_bytes || 0);
  return Boolean(run && !run.dry_run && run.status === 'completed' &&
    run.downloadable !== false && run.media_status !== 'missing' &&
    (url.startsWith('https://') || url.startsWith('/api/download-mp4')) &&
    (!hasSize || (Number.isFinite(size) && size > 0)));
}

function serverRunRank(run: ServerReadyRunLike): number {
  const sent = run.make_dispatch_status === 'sent' || (run.shared_platforms || []).length > 0;
  const time = Date.parse(run.completed_at || run.created_at || '') || 0;
  return (sent ? 1_000_000_000_000_000 : 0) + time;
}

function episodeIdentityKeys(run: AutopilotRunDoc): Set<string> {
  return extractMediaIdentityKeys([run.id, run.serverRunId, run.mediaId, run.videoUrl]);
}
function serverIdentityKeys(run: ServerReadyRunLike): Set<string> {
  return extractMediaIdentityKeys([run.id, run.story_id, run.media_id, run.mp4_url]);
}
function hasDisplayableVideo(run: AutopilotRunDoc): boolean {
  const url = String(run.videoUrl || '').trim();
  return Boolean(url && run.mediaStatus !== 'missing' &&
    (url.startsWith('https://') || url.startsWith('http://') ||
     url.startsWith('/api/download-mp4') || url.startsWith('/api/renders/')));
}
function isSent(run: ServerReadyRunLike): boolean {
  return run.make_dispatch_status === 'sent' || (run.shared_platforms || []).length > 0;
}

export function reconcileEpisodeQueue(
  episodeRuns: AutopilotRunDoc[],
  serverRuns: ServerReadyRunLike[],
  nowIso = new Date().toISOString(),
  context: { ownerId?: string; channelId?: string } = {}
): EpisodeQueueReconcileResult {
  // Dedupe Ready+History copies of same server run, best-ranked first.
  const seenServer = new Set<string>();
  const readyServerRuns = (serverRuns || []).filter(isReadyServerRun)
    .sort((a, b) => serverRunRank(b) - serverRunRank(a))
    .filter((run) => {
      const key = cleanId(run.id).toLowerCase();
      if (!key || seenServer.has(key)) return false;
      seenServer.add(key); return true;
    });

  const byIdentity = new Map<string, ServerReadyRunLike>();
  for (const run of readyServerRuns)
    for (const key of serverIdentityKeys(run))
      if (!byIdentity.has(key)) byIdentity.set(key, run);

  // Title fallback only when unambiguous on BOTH sides.
  const serverTitleCounts = new Map<string, number>();
  const episodeTitleCounts = new Map<string, number>();
  for (const r of readyServerRuns) {
    const k = normalizeEpisodeTitleKey(r.title || r.topic || '');
    if (k) serverTitleCounts.set(k, (serverTitleCounts.get(k) || 0) + 1);
  }
  for (const e of episodeRuns || []) {
    const k = normalizeEpisodeTitleKey(e.title || e.topic);
    if (k) episodeTitleCounts.set(k, (episodeTitleCounts.get(k) || 0) + 1);
  }
  const byUnambiguousTitle = new Map<string, ServerReadyRunLike>();
  for (const run of readyServerRuns) {
    const k = normalizeEpisodeTitleKey(run.title || run.topic || '');
    if (k && serverTitleCounts.get(k) === 1 && episodeTitleCounts.get(k) === 1)
      byUnambiguousTitle.set(k, run);
  }

  const consumed = new Set<string>();
  const backfills: AutopilotRunDoc[] = [];
  const reconciledIds: string[] = [];

  const applyMatch = (episode: AutopilotRunDoc, match: ServerReadyRunLike): AutopilotRunDoc => {
    consumed.add(cleanId(match.id).toLowerCase());
    const next: AutopilotRunDoc = {
      ...episode,
      // Server title is authoritative on identity match (fixes Night Bus
      // shown as Underground City); topic likewise when present.
      title: match.title || episode.title,
      topic: match.topic || episode.topic,
      status: episode.status === 'published' || isSent(match) ? 'published' : 'awaiting_approval',
      videoUrl: String(match.mp4_url || '').trim(),
      coverUrl: String(match.cover_url || episode.coverUrl || '').trim(),
      errorMessage: '',
      mediaId: match.media_id || episode.mediaId,
      serverRunId: match.id,
      sizeBytes: typeof match.size_bytes === 'number' && match.size_bytes > 0
        ? match.size_bytes : episode.sizeBytes,
      mediaStatus: 'ready',
      reconciledAtIso: episode.reconciledAtIso || nowIso,
    };
    const changed = (Object.keys(next) as Array<keyof AutopilotRunDoc>)
      .some((k) => next[k] !== episode[k]);
    if (changed) { backfills.push(next); reconciledIds.push(episode.id); }
    return next;
  };

  // Pass 1: identity matches. Pass 2: unambiguous title, unconsumed only,
  // and episode must carry no conflicting identity of its own.
  const matched = new Map<string, ServerReadyRunLike>();
  for (const episode of episodeRuns || []) {
    for (const key of episodeIdentityKeys(episode)) {
      const m = byIdentity.get(key);
      if (m && !consumed.has(cleanId(m.id).toLowerCase())) {
        matched.set(episode.id, m);
        consumed.add(cleanId(m.id).toLowerCase());
        break;
      }
    }
  }
  for (const episode of episodeRuns || []) {
    if (matched.has(episode.id)) continue;
    const ownIdentity = extractMediaIdentityKeys([episode.serverRunId, episode.mediaId]);
    if (ownIdentity.size > 0) continue; // points elsewhere; don't guess by title
    const m = byUnambiguousTitle.get(normalizeEpisodeTitleKey(episode.title || episode.topic));
    if (m && !consumed.has(cleanId(m.id).toLowerCase())) {
      matched.set(episode.id, m);
      consumed.add(cleanId(m.id).toLowerCase());
    }
  }
  consumed.clear();
  const reconciled = (episodeRuns || []).map((episode) => {
    const m = matched.get(episode.id);
    return m ? applyMatch(episode, m) : episode;
  });

  // Synthesize server Ready/History runs absent from Firestore Episode Queue
  // (Whiteout/133/Sub-Zero). serverRunId set => UI shows Ready in Autopilot
  // Queue, no duplicate Approve path; sent => published.
  const synthesizedIds: string[] = [];
  const synthesized: AutopilotRunDoc[] = [];
  for (const run of readyServerRuns) {
    if (consumed.has(cleanId(run.id).toLowerCase())) continue;
    const doc: AutopilotRunDoc = {
      id: `server:${run.id}`,
      ownerId: context.ownerId || '',
      channelId: context.channelId || '',
      topic: run.topic || run.title || '',
      title: run.title || run.topic || 'Untitled',
      script: run.description || run.share_caption || '',
      sceneCount: 0,
      durationSec: 0,
      status: isSent(run) ? 'published' : 'awaiting_approval',
      videoUrl: String(run.mp4_url || '').trim(),
      coverUrl: String(run.cover_url || '').trim(),
      platforms: isSent(run) ? (run.shared_platforms?.length ? run.shared_platforms : ['Make/Buffer']) : [],
      errorMessage: '',
      mediaId: run.media_id,
      serverRunId: run.id,
      sizeBytes: typeof run.size_bytes === 'number' && run.size_bytes > 0 ? run.size_bytes : undefined,
      mediaStatus: 'ready',
      reconciledAtIso: nowIso,
      synthesizedFromServer: true,
      createdAt: run.completed_at || run.created_at,
    };
    synthesized.push(doc);
    synthesizedIds.push(doc.id);
  }

  const all = [...reconciled, ...synthesized];
  // Hide stale missing duplicates only when a displayable sibling shares
  // server/media identity or exact normalized title.
  const groupKey = (run: AutopilotRunDoc) =>
    normalizeEpisodeTitleKey(run.title || run.topic) ||
    cleanId(run.serverRunId || run.mediaId || run.id).toLowerCase();
  const groups = new Map<string, AutopilotRunDoc[]>();
  for (const run of all) {
    const key = groupKey(run);
    if (key) groups.set(key, [...(groups.get(key) || []), run]);
  }
  const hiddenDuplicateIds: string[] = [];
  const isReadySibling = (run: AutopilotRunDoc) =>
    run.status !== 'failed' && hasDisplayableVideo(run) &&
    (run.mediaStatus === 'ready' || !run.errorMessage);
  const visible = all.filter((run) => {
    const group = groups.get(groupKey(run)) || [];
    const hasReadySibling = group.some((s) => s.id !== run.id && isReadySibling(s));
    // A replaced/failed duplicate must not display beside its Ready sibling,
    // even if the stale record still carries an old videoUrl (that made
    // Underground appear twice: Ready + Failed/Replaced). Genuine failed or
    // missing records with no Ready sibling remain visible for Re-Render FREE.
    const isReplacedFailed = run.status === 'failed' &&
      (/replaced/i.test(run.errorMessage || '') || hasReadySibling);
    if (hasReadySibling && (isReplacedFailed || !hasDisplayableVideo(run))) {
      hiddenDuplicateIds.push(run.id);
      return false;
    }
    return true;
  });

  return { runs: visible, backfills, hiddenDuplicateIds, reconciledIds, synthesizedIds };
}
