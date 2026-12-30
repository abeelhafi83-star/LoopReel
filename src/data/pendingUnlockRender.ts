import type { InstantStoryPreview } from './templatePacks';
import type { RenderJob } from '../types/renderManifest';

/**
 * Versioned, expiring handoff for the guest PreviewCreated -> SignUp flow.
 *
 * The snapshot is intentionally a whitelist: script/preview, wizard choices,
 * and the exact RenderJob needed to render. It never stores passwords, API
 * keys, webhook URLs, storage credentials, or other user settings/secrets.
 * Both sessionStorage (same-tab OAuth redirect) and localStorage (popup /
 * reload / browser restart within the expiry window) are written when
 * available; the newest valid copy wins.
 */
export const PENDING_UNLOCK_RENDER_VERSION = 1;
export const PENDING_UNLOCK_RENDER_STORAGE_KEY = 'loopreel_pending_unlock_render_v1';
export const PENDING_UNLOCK_RENDER_TTL_MS = 24 * 60 * 60 * 1000;
export const PENDING_UNLOCK_RENDERING_STALE_MS = 15 * 60 * 1000;

export type PendingUnlockStatus =
  | 'awaiting_auth'
  | 'rendering'
  | 'failed'
  | 'blocked_free_trial_used';

export interface PendingUnlockWizardState {
  artStyleId?: string;
  voice?: string;
  captionStyleId?: string;
  musicId?: string;
  packId?: string;
}

export interface PendingUnlockRenderState {
  version: typeof PENDING_UNLOCK_RENDER_VERSION;
  id: string;
  status: PendingUnlockStatus;
  source: 'guest_baby_steps' | 'conversion_hero';
  createdAtMs: number;
  updatedAtMs: number;
  expiresAtMs: number;
  attemptCount: number;
  lastAttemptAtMs?: number;
  lastError?: string;
  claimedByUid?: string;
  preview: InstantStoryPreview;
  wizard: PendingUnlockWizardState;
  job: RenderJob;
  settings: {
    imageGenProvider?: 'gemini' | 'openai';
  };
}

export interface PendingUnlockStorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface PendingUnlockStorageSet {
  session?: PendingUnlockStorageLike | null;
  local?: PendingUnlockStorageLike | null;
}

function browserStorages(): PendingUnlockStorageSet {
  if (typeof window === 'undefined') return {};
  let session: PendingUnlockStorageLike | null = null;
  let local: PendingUnlockStorageLike | null = null;
  try {
    session = window.sessionStorage;
  } catch {
    session = null;
  }
  try {
    local = window.localStorage;
  } catch {
    local = null;
  }
  return { session, local };
}

function cleanString(value: unknown, maxLength: number): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : '';
}

function cleanOptionalString(value: unknown, maxLength: number): string | undefined {
  const clean = cleanString(value, maxLength).trim();
  return clean || undefined;
}

function cleanNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function sanitizeMediaUrl(value: unknown): string {
  const url = cleanString(value, 2_000_000).trim();
  if (!url) return '';
  // Very large inline media can exceed storage quotas and is regenerable for
  // image scenes. Keep normal HTTPS/local render URLs and modest data URLs.
  if (url.startsWith('data:') && url.length > 250_000) return '';
  if (/^(javascript|vbscript):/i.test(url)) return '';
  return url;
}

export function sanitizePendingUnlockJob(job: RenderJob): RenderJob {
  const scenes = (Array.isArray(job?.scenes) ? job.scenes : []).slice(0, 12).map((scene, idx) => ({
    id: cleanString(scene?.id, 128) || `scene_${idx + 1}`,
    durationSec: cleanNumber(scene?.durationSec, 5, 0.5, 60),
    transition: (['cut', 'crossfade', 'whip-pan'].includes(scene?.transition)
      ? scene.transition
      : idx === 0
        ? 'cut'
        : 'crossfade') as RenderJob['scenes'][number]['transition'],
    mediaType: scene?.mediaType === 'video' ? ('video' as const) : ('image' as const),
    mediaUrl: sanitizeMediaUrl(scene?.mediaUrl),
    cameraMotion: ([
      'slow-zoom-in',
      'slow-zoom-out',
      'pan-left',
      'pan-right',
      'handheld',
      'none',
    ].includes(scene?.cameraMotion)
      ? scene.cameraMotion
      : 'slow-zoom-in') as RenderJob['scenes'][number]['cameraMotion'],
    overlay: (['none', 'dust', 'film-grain', 'rain', 'rain-snow', 'light-leaks'].includes(
      scene?.overlay
    )
      ? scene.overlay
      : 'none') as RenderJob['scenes'][number]['overlay'],
    promptNotes: cleanOptionalString(scene?.promptNotes, 2_000),
    isTrueAiVideo: scene?.isTrueAiVideo === true ? true : undefined,
    sfxPrompt: cleanOptionalString(scene?.sfxPrompt, 1_000),
  }));

  return {
    jobId: cleanString(job?.jobId, 128) || `unlock_${Date.now().toString(36)}`,
    title: cleanString(job?.title, 240) || 'Your LoopReel Video',
    description: cleanOptionalString(job?.description, 4_000),
    hashtags: Array.isArray(job?.hashtags)
      ? job.hashtags.map((tag) => cleanString(tag, 80)).filter(Boolean).slice(0, 20)
      : undefined,
    tags: Array.isArray(job?.tags)
      ? job.tags.map((tag) => cleanString(tag, 80)).filter(Boolean).slice(0, 20)
      : undefined,
    // The unlock promise is an instant 1080p MP4: 1080x1920 vertical.
    width: 1080,
    height: 1920,
    fps: 30,
    scenes,
    audio: {
      voiceoverUrl: sanitizeMediaUrl(job?.audio?.voiceoverUrl),
      voiceoverEnabled: job?.audio?.voiceoverEnabled !== false,
      voiceName: cleanOptionalString(job?.audio?.voiceName, 80),
      backgroundMusicUrl: sanitizeMediaUrl(job?.audio?.backgroundMusicUrl),
      musicVolume: cleanNumber(job?.audio?.musicVolume, 0.14, 0, 1),
      sfxWhooshUrl: sanitizeMediaUrl(job?.audio?.sfxWhooshUrl) || undefined,
      sfxEnabled: job?.audio?.sfxEnabled === true ? true : undefined,
    },
    captions: {
      enabled: job?.captions?.enabled !== false,
      captionsEnabled: job?.captions?.captionsEnabled !== false,
      style: job?.captions?.style || 'purple-pill-karaoke',
      position: 'bottom',
      fontSize:
        typeof job?.captions?.fontSize === 'number'
          ? cleanNumber(job.captions.fontSize, 48, 12, 120)
          : undefined,
      highlightColor: cleanOptionalString(job?.captions?.highlightColor, 32) || '#9333EA',
      words: (Array.isArray(job?.captions?.words) ? job.captions.words : [])
        .slice(0, 600)
        .map((word) => ({
          word: cleanString(word?.word, 80),
          startSec: cleanNumber(word?.startSec, 0, 0, 600),
          endSec: cleanNumber(word?.endSec, 0, 0, 600),
        }))
        .filter((word) => word.word),
    },
    branding: {
      showWatermark: false,
      watermarkText: '',
      showEndCard: true,
      endCardContext: 'free-trial',
      endCardVersion: 1,
    },
    visualStylePreset: cleanOptionalString(job?.visualStylePreset, 160),
    viralStyleId: cleanOptionalString(job?.viralStyleId, 80),
    skitMode: job?.skitMode === true ? true : undefined,
    storyFormat: job?.storyFormat === 'true-animal-story' ? 'true-animal-story' : 'default',
    // Deliberately omitted: storageConfig and webhookUrl (credentials/destinations).
  };
}

export function sanitizePendingUnlockPreview(
  preview: InstantStoryPreview
): InstantStoryPreview {
  const scenes = (Array.isArray(preview?.scenes) ? preview.scenes : [])
    .slice(0, 12)
    .map((scene, idx) => ({
      index: idx,
      label: cleanString(scene?.label, 160) || `Scene ${idx + 1}`,
      durationSec: cleanNumber(scene?.durationSec, 5, 0.5, 60),
      narration: cleanString(scene?.narration, 2_000),
      visualPrompt: cleanString(scene?.visualPrompt, 2_000),
      cameraMotion: scene?.cameraMotion || 'slow-zoom-in',
      overlay: scene?.overlay || 'none',
      imageUrl: sanitizeMediaUrl(scene?.imageUrl) || undefined,
    }));
  return {
    title: cleanString(preview?.title, 240) || 'Your LoopReel Video',
    idea: cleanString(preview?.idea, 4_000),
    packId: preview?.packId || 'true_story',
    packName: cleanString(preview?.packName, 120),
    visualStylePreset: cleanString(preview?.visualStylePreset, 160),
    voice: preview?.voice || 'Kore',
    voiceLabel: cleanString(preview?.voiceLabel, 160),
    captionStyle: preview?.captionStyle || 'purple-pill-karaoke',
    captionLabel: cleanString(preview?.captionLabel, 120),
    highlightColor: cleanString(preview?.highlightColor, 32) || '#9333EA',
    hashtags: Array.isArray(preview?.hashtags)
      ? preview.hashtags.map((tag) => cleanString(tag, 80)).filter(Boolean).slice(0, 20)
      : [],
    totalDurationSec: cleanNumber(
      preview?.totalDurationSec,
      scenes.reduce((sum, scene) => sum + scene.durationSec, 0),
      0,
      600
    ),
    scenes,
    createdAtMs: cleanNumber(preview?.createdAtMs, Date.now(), 0, Number.MAX_SAFE_INTEGER),
  };
}

export function createPendingUnlockRenderState(input: {
  source: PendingUnlockRenderState['source'];
  preview: InstantStoryPreview;
  wizard?: PendingUnlockWizardState;
  job: RenderJob;
  imageGenProvider?: 'gemini' | 'openai';
  nowMs?: number;
  id?: string;
}): PendingUnlockRenderState {
  const now = input.nowMs ?? Date.now();
  const preview = sanitizePendingUnlockPreview(input.preview);
  const job = sanitizePendingUnlockJob(input.job);
  return {
    version: PENDING_UNLOCK_RENDER_VERSION,
    id:
      cleanOptionalString(input.id, 128) ||
      `unlock_${now.toString(36)}_${Math.random().toString(36).slice(2, 10)}`,
    status: 'awaiting_auth',
    source: input.source,
    createdAtMs: now,
    updatedAtMs: now,
    expiresAtMs: now + PENDING_UNLOCK_RENDER_TTL_MS,
    attemptCount: 0,
    preview,
    wizard: {
      artStyleId: cleanOptionalString(input.wizard?.artStyleId, 80),
      voice: cleanOptionalString(input.wizard?.voice, 80) || preview.voice,
      captionStyleId: cleanOptionalString(input.wizard?.captionStyleId, 80),
      musicId: cleanOptionalString(input.wizard?.musicId, 80),
      packId: cleanOptionalString(input.wizard?.packId, 80) || preview.packId,
    },
    job,
    settings: {
      imageGenProvider:
        input.imageGenProvider === 'openai' || input.imageGenProvider === 'gemini'
          ? input.imageGenProvider
          : undefined,
    },
  };
}

export function normalizePendingUnlockRenderState(
  raw: unknown,
  nowMs = Date.now()
): PendingUnlockRenderState | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<PendingUnlockRenderState>;
  if (candidate.version !== PENDING_UNLOCK_RENDER_VERSION) return null;
  if (!candidate.id || !candidate.preview || !candidate.job) return null;
  const expiresAtMs = Number(candidate.expiresAtMs || 0);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) return null;
  const preview = sanitizePendingUnlockPreview(candidate.preview as InstantStoryPreview);
  const job = sanitizePendingUnlockJob(candidate.job as RenderJob);
  if (!preview.idea || preview.scenes.length === 0 || job.scenes.length === 0) return null;
  const status: PendingUnlockStatus = [
    'awaiting_auth',
    'rendering',
    'failed',
    'blocked_free_trial_used',
  ].includes(candidate.status || '')
    ? (candidate.status as PendingUnlockStatus)
    : 'awaiting_auth';
  return {
    version: PENDING_UNLOCK_RENDER_VERSION,
    id: cleanString(candidate.id, 128),
    status,
    source: candidate.source === 'conversion_hero' ? 'conversion_hero' : 'guest_baby_steps',
    createdAtMs: cleanNumber(candidate.createdAtMs, nowMs, 0, Number.MAX_SAFE_INTEGER),
    updatedAtMs: cleanNumber(candidate.updatedAtMs, nowMs, 0, Number.MAX_SAFE_INTEGER),
    expiresAtMs,
    attemptCount: Math.max(0, Math.floor(Number(candidate.attemptCount) || 0)),
    lastAttemptAtMs:
      typeof candidate.lastAttemptAtMs === 'number' ? candidate.lastAttemptAtMs : undefined,
    lastError: cleanOptionalString(candidate.lastError, 500),
    claimedByUid: cleanOptionalString(candidate.claimedByUid, 128),
    preview,
    wizard: {
      artStyleId: cleanOptionalString(candidate.wizard?.artStyleId, 80),
      voice: cleanOptionalString(candidate.wizard?.voice, 80),
      captionStyleId: cleanOptionalString(candidate.wizard?.captionStyleId, 80),
      musicId: cleanOptionalString(candidate.wizard?.musicId, 80),
      packId: cleanOptionalString(candidate.wizard?.packId, 80),
    },
    job,
    settings: {
      imageGenProvider:
        candidate.settings?.imageGenProvider === 'openai' ||
        candidate.settings?.imageGenProvider === 'gemini'
          ? candidate.settings.imageGenProvider
          : undefined,
    },
  };
}

function writeToStorages(
  state: PendingUnlockRenderState,
  storages: PendingUnlockStorageSet
): boolean {
  const serialized = JSON.stringify(state);
  let wrote = false;
  for (const storage of [storages.session, storages.local]) {
    if (!storage) continue;
    try {
      storage.setItem(PENDING_UNLOCK_RENDER_STORAGE_KEY, serialized);
      wrote = true;
    } catch {
      // One storage may be unavailable/quota-limited; the other is enough.
    }
  }
  return wrote;
}

export function savePendingUnlockRender(
  state: PendingUnlockRenderState,
  storages: PendingUnlockStorageSet = browserStorages()
): PendingUnlockRenderState {
  const normalized = normalizePendingUnlockRenderState(state, state.createdAtMs);
  const next = normalized || state;
  writeToStorages(next, storages);
  return next;
}

export function loadPendingUnlockRender(
  storages: PendingUnlockStorageSet = browserStorages(),
  nowMs = Date.now()
): PendingUnlockRenderState | null {
  const candidates: PendingUnlockRenderState[] = [];
  for (const storage of [storages.session, storages.local]) {
    if (!storage) continue;
    try {
      const raw = storage.getItem(PENDING_UNLOCK_RENDER_STORAGE_KEY);
      if (!raw) continue;
      const parsed = normalizePendingUnlockRenderState(JSON.parse(raw), nowMs);
      if (parsed) candidates.push(parsed);
      else storage.removeItem(PENDING_UNLOCK_RENDER_STORAGE_KEY);
    } catch {
      try {
        storage.removeItem(PENDING_UNLOCK_RENDER_STORAGE_KEY);
      } catch {
        // Ignore restricted storage.
      }
    }
  }
  candidates.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  return candidates[0] || null;
}

export function updatePendingUnlockRender(
  patch: Partial<PendingUnlockRenderState>,
  storages: PendingUnlockStorageSet = browserStorages(),
  nowMs = Date.now()
): PendingUnlockRenderState | null {
  const current = loadPendingUnlockRender(storages, nowMs);
  if (!current) return null;
  if (patch.id && patch.id !== current.id) return current;
  const next: PendingUnlockRenderState = {
    ...current,
    ...patch,
    id: current.id,
    version: PENDING_UNLOCK_RENDER_VERSION,
    updatedAtMs: nowMs,
    // A failed attempt gets a fresh retry window without losing the wizard.
    expiresAtMs:
      patch.status === 'failed' || patch.status === 'blocked_free_trial_used'
        ? Math.max(current.expiresAtMs, nowMs + PENDING_UNLOCK_RENDER_TTL_MS)
        : current.expiresAtMs,
  };
  writeToStorages(next, storages);
  return next;
}

export function clearPendingUnlockRender(
  id?: string,
  storages: PendingUnlockStorageSet = browserStorages()
): void {
  if (id) {
    const current = loadPendingUnlockRender(storages);
    if (current && current.id !== id) return;
  }
  for (const storage of [storages.session, storages.local]) {
    try {
      storage?.removeItem(PENDING_UNLOCK_RENDER_STORAGE_KEY);
    } catch {
      // Ignore restricted storage.
    }
  }
}

/**
 * Claims the single automatic render attempt. A second tab/effect/auth event
 * for the same pending id sees `rendering` and does not start a duplicate.
 * Failed attempts may claim again; a rendering claim older than the stale
 * window may be retried after a reload/crash (the server free-trial
 * reservation remains the authoritative duplicate guard).
 */
export function claimPendingUnlockRender(
  id: string,
  uid: string,
  storages: PendingUnlockStorageSet = browserStorages(),
  nowMs = Date.now()
): { claimed: boolean; state: PendingUnlockRenderState | null; reason?: string } {
  const current = loadPendingUnlockRender(storages, nowMs);
  if (!current || current.id !== id) {
    return { claimed: false, state: current, reason: 'missing' };
  }
  if (current.claimedByUid && current.claimedByUid !== uid) {
    return { claimed: false, state: current, reason: 'claimed_by_other_user' };
  }
  if (
    current.status === 'rendering' &&
    current.lastAttemptAtMs &&
    nowMs - current.lastAttemptAtMs < PENDING_UNLOCK_RENDERING_STALE_MS
  ) {
    return { claimed: false, state: current, reason: 'already_rendering' };
  }
  const next: PendingUnlockRenderState = {
    ...current,
    status: 'rendering',
    claimedByUid: uid,
    attemptCount: current.attemptCount + 1,
    lastAttemptAtMs: nowMs,
    lastError: undefined,
    updatedAtMs: nowMs,
  };
  writeToStorages(next, storages);
  return { claimed: true, state: next };
}

export type PendingUnlockDecision =
  | { action: 'render'; useFreeTrial: boolean }
  | { action: 'wait'; reason: string }
  | { action: 'blocked'; reason: string }
  | { action: 'none'; reason: string };

export function decidePendingUnlockRender(
  state: PendingUnlockRenderState | null,
  input: {
    uid?: string | null;
    freeTrialEligible: boolean;
    freeTrialUsed: boolean;
    freeTrialReserved?: boolean;
    ownerUnlimited?: boolean;
    nowMs?: number;
  }
): PendingUnlockDecision {
  if (!state) return { action: 'none', reason: 'missing' };
  const now = input.nowMs ?? Date.now();
  if (state.expiresAtMs <= now) return { action: 'none', reason: 'expired' };
  if (!input.uid) return { action: 'wait', reason: 'awaiting_auth' };
  if (state.claimedByUid && state.claimedByUid !== input.uid) {
    return { action: 'blocked', reason: 'claimed_by_other_user' };
  }
  if (
    state.status === 'rendering' &&
    state.lastAttemptAtMs &&
    now - state.lastAttemptAtMs < PENDING_UNLOCK_RENDERING_STALE_MS
  ) {
    return { action: 'wait', reason: 'already_rendering' };
  }
  const totalDurationSec = state.job.scenes.reduce(
    (sum, scene) => sum + (Number(scene.durationSec) || 0),
    0
  );
  const hasTrueAnimation = state.job.scenes.some(
    (scene) => scene.isTrueAiVideo || scene.mediaType === 'video'
  );
  if (input.ownerUnlimited) return { action: 'render', useFreeTrial: false };
  if (hasTrueAnimation) return { action: 'blocked', reason: 'true_animation_not_free' };
  if (totalDurationSec > 60.5) return { action: 'blocked', reason: 'over_free_duration' };
  if (input.freeTrialUsed) return { action: 'blocked', reason: 'free_trial_used' };
  if (input.freeTrialReserved) return { action: 'wait', reason: 'free_trial_reserved' };
  if (!input.freeTrialEligible) return { action: 'blocked', reason: 'free_trial_not_eligible' };
  return { action: 'render', useFreeTrial: true };
}
