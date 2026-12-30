import { DraftProject, RenderJob } from '../types/renderManifest';

const DB_NAME = 'loopreel_studio_db';
const DB_VERSION = 1;
const DRAFTS_STORE = 'drafts';
const META_STORE = 'meta';
const ACTIVE_ID_KEY = 'active_draft_id';

// Legacy localStorage keys for seamless one-time migration
const LEGACY_DRAFTS_KEY = 'loopreel_saved_drafts_v1';
const LEGACY_ACTIVE_KEY = 'loopreel_active_draft_id_v1';

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('IndexedDB unavailable'));
  }
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(DRAFTS_STORE)) {
          db.createObjectStore(DRAFTS_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
    });
  }
  return dbPromise;
}

async function migrateLegacyLocalStorageOnce(): Promise<void> {
  if (typeof localStorage === 'undefined') return;
  try {
    const raw = localStorage.getItem(LEGACY_DRAFTS_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      const db = await openDb();
      const tx = db.transaction([DRAFTS_STORE, META_STORE], 'readwrite');
      const store = tx.objectStore(DRAFTS_STORE);
      for (const item of parsed) {
        if (item?.id && item?.job) {
          store.put(item);
        }
      }
      const legacyActive = localStorage.getItem(LEGACY_ACTIVE_KEY);
      if (legacyActive) {
        tx.objectStore(META_STORE).put({ key: ACTIVE_ID_KEY, value: legacyActive });
      }
      await new Promise<void>((res, rej) => {
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    }
    localStorage.removeItem(LEGACY_DRAFTS_KEY);
    localStorage.removeItem(LEGACY_ACTIVE_KEY);
  } catch {
    // ignore migration errors
  }
}

export function normalizeDraftTitleKey(name?: string): string {
  return (name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

export function dedupeDraftProjects(list: DraftProject[]): {
  deduped: DraftProject[];
  obsoleteIds: string[];
} {
  const sorted = [...list].sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );
  const seenRenderUrls = new Set<string>();
  const seenTitleKeys = new Set<string>();
  const deduped: DraftProject[] = [];
  const obsoleteIds: string[] = [];

  // Pass 1: Keep at most 1 (newest) rendered MP4 project per unique normalized title
  for (const item of sorted) {
    if (!item?.id || !item?.job || !Array.isArray(item.job.scenes) || item.job.scenes.length === 0) {
      if (item?.id) obsoleteIds.push(item.id);
      continue;
    }
    const renderUrl = (item.lastRenderUrl || '').trim();
    if (!renderUrl) continue;
    const titleKey = normalizeDraftTitleKey(item.name || item.job.title) || item.id;
    if (seenRenderUrls.has(renderUrl) || seenTitleKeys.has(titleKey)) {
      obsoleteIds.push(item.id);
      continue;
    }
    seenRenderUrls.add(renderUrl);
    seenTitleKeys.add(titleKey);
    deduped.push(item);
  }

  // Pass 2: Keep at most 1 (newest) unrendered draft per title, skipping titles already rendered
  for (const item of sorted) {
    if (!item?.id || !item?.job || !Array.isArray(item.job.scenes) || item.job.scenes.length === 0) {
      continue;
    }
    const renderUrl = (item.lastRenderUrl || '').trim();
    if (renderUrl) continue;
    const titleKey = normalizeDraftTitleKey(item.name || item.job.title) || item.id;
    if (seenTitleKeys.has(titleKey)) {
      obsoleteIds.push(item.id);
      continue;
    }
    seenTitleKeys.add(titleKey);
    deduped.push(item);
  }

  deduped.sort(
    (a, b) => new Date(b.updatedAt || 0).getTime() - new Date(a.updatedAt || 0).getTime()
  );

  return { deduped, obsoleteIds };
}

export async function loadAllDraftsAsync(): Promise<DraftProject[]> {
  try {
    await migrateLegacyLocalStorageOnce();
    const db = await openDb();
    const rawList = await new Promise<DraftProject[]>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as DraftProject[]) || []);
      req.onerror = () => reject(req.error);
    });
    const { deduped, obsoleteIds } = dedupeDraftProjects(rawList);
    if (obsoleteIds.length > 0) {
      try {
        const pruneTx = db.transaction(DRAFTS_STORE, 'readwrite');
        const store = pruneTx.objectStore(DRAFTS_STORE);
        for (const badId of obsoleteIds) {
          store.delete(badId);
        }
      } catch {
        // non-fatal cleanup failure
      }
    }
    return deduped;
  } catch {
    return [];
  }
}

export async function setActiveDraftIdAsync(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readwrite');
      tx.objectStore(META_STORE).put({ key: ACTIVE_ID_KEY, value: id });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function getActiveDraftIdAsync(): Promise<string | null> {
  try {
    await migrateLegacyLocalStorageOnce();
    const db = await openDb();
    return await new Promise<string | null>((resolve, reject) => {
      const tx = db.transaction(META_STORE, 'readonly');
      const req = tx.objectStore(META_STORE).get(ACTIVE_ID_KEY);
      req.onsuccess = () => resolve(req.result?.value || null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function loadActiveDraftAsync(): Promise<DraftProject | null> {
  try {
    const activeId = await getActiveDraftIdAsync();
    const drafts = await loadAllDraftsAsync();
    if (activeId) {
      const found = drafts.find((d) => d.id === activeId);
      if (found) return found;
    }
    return drafts[0] || null;
  } catch {
    return null;
  }
}

export async function saveDraftAsync(
  job: RenderJob,
  name?: string,
  extra?: Partial<Pick<DraftProject, 'status' | 'lastRenderUrl' | 'lastCoverUrl'>>
): Promise<DraftProject> {
  const now = new Date().toISOString();
  const id = job.jobId;
  const db = await openDb();

  const existing = await new Promise<DraftProject | undefined>((resolve) => {
    const tx = db.transaction(DRAFTS_STORE, 'readonly');
    const req = tx.objectStore(DRAFTS_STORE).get(id);
    req.onsuccess = () => resolve(req.result as DraftProject | undefined);
    req.onerror = () => resolve(undefined);
  });

  const resolvedName = name || job.title || existing?.name || 'Untitled Project';
  const resolvedRenderUrl = extra?.lastRenderUrl ?? existing?.lastRenderUrl;
  const duplicateDraftIdsToRemove: string[] = [];

  const titleKey = normalizeDraftTitleKey(resolvedName);
  if (titleKey) {
    const allDrafts = await new Promise<DraftProject[]>((resolve) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).getAll();
      req.onsuccess = () => resolve((req.result as DraftProject[]) || []);
      req.onerror = () => resolve([]);
    });
    for (const other of allDrafts) {
      if (!other?.id || other.id === id) continue;
      if (normalizeDraftTitleKey(other.name || other.job?.title) !== titleKey) continue;
      // Remove older unrendered drafts matching this title, OR older renders when saving a fresh render URL
      if (!(other.lastRenderUrl || '').trim() || Boolean(resolvedRenderUrl)) {
        duplicateDraftIdsToRemove.push(other.id);
      }
    }
  }

  const record: DraftProject = {
    id,
    name: resolvedName,
    status: extra?.status || existing?.status || 'draft',
    createdAt: existing?.createdAt || now,
    updatedAt: now,
    job,
    lastRenderUrl: resolvedRenderUrl,
    lastCoverUrl: extra?.lastCoverUrl ?? existing?.lastCoverUrl,
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction([DRAFTS_STORE, META_STORE], 'readwrite');
    const draftsStore = tx.objectStore(DRAFTS_STORE);
    for (const dupId of duplicateDraftIdsToRemove) {
      draftsStore.delete(dupId);
    }
    draftsStore.put(record);
    tx.objectStore(META_STORE).put({ key: ACTIVE_ID_KEY, value: id });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });

  return record;
}

export async function deleteDraftAsync(id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(DRAFTS_STORE, 'readwrite');
      tx.objectStore(DRAFTS_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function duplicateDraftAsync(draft: DraftProject): Promise<DraftProject> {
  const newJobId = `lr_${Date.now().toString(36)}`;
  const clonedJob: RenderJob = {
    ...structuredClone(draft.job),
    jobId: newJobId,
    title: `${draft.job.title} (Copy)`,
  };
  return saveDraftAsync(clonedJob, clonedJob.title, { status: 'draft' });
}

export async function updateDraftStatusAsync(
  id: string,
  status: DraftProject['status'],
  renderUrls?: { videoUrl?: string; coverUrl?: string }
): Promise<void> {
  try {
    const db = await openDb();
    const existing = await new Promise<DraftProject | undefined>((resolve) => {
      const tx = db.transaction(DRAFTS_STORE, 'readonly');
      const req = tx.objectStore(DRAFTS_STORE).get(id);
      req.onsuccess = () => resolve(req.result as DraftProject | undefined);
      req.onerror = () => resolve(undefined);
    });
    if (!existing) return;
    await saveDraftAsync(existing.job, existing.name, {
      status,
      lastRenderUrl: renderUrls?.videoUrl ?? existing.lastRenderUrl,
      lastCoverUrl: renderUrls?.coverUrl ?? existing.lastCoverUrl,
    });
  } catch {
    // ignore
  }
}
