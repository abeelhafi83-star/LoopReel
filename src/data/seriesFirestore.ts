import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  SeriesDraftState,
  WizardArtStyleId,
  WizardCadence,
  WizardCaptionCardId,
  WizardDurationOption,
  WizardHookModelId,
  WizardLanguageId,
  WizardMusicId,
  WizardSocialPlatform,
} from './seriesWizardData';
import type { AutopilotVoice } from './autopilotFirestore';

export const LOCAL_SERIES_STORAGE_KEY = 'loopreel_saved_series_v1';
export const WIZARD_PROGRESS_STORAGE_KEY = 'loopreel_wizard_draft_v1';

export interface SavedSeriesRecord extends SeriesDraftState {
  id: string;
  ownerId: string; // 'guest' for localStorage, or Firebase auth.uid
  storage: 'local' | 'firestore';
  status: 'planned';
  createdAtIso: string;
  updatedAtIso: string;
}

function sanitizeTime(raw: string): string {
  const clean = (raw || '').trim();
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(clean) ? clean : '18:00';
}

function sanitizeHttpsUrl(raw: string): string {
  const clean = (raw || '').trim().slice(0, 500);
  if (!clean) return '';
  return /^https:\/\/.+/i.test(clean) ? clean : '';
}

function sanitizePlatforms(platforms: WizardSocialPlatform[]): WizardSocialPlatform[] {
  const allowed: WizardSocialPlatform[] = ['YouTube Shorts', 'Instagram Reels', 'TikTok'];
  const unique = Array.from(new Set(platforms.filter((p) => allowed.includes(p))));
  return unique.slice(0, 3);
}

export function loadWizardDraftFromLocal(): SeriesDraftState | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(WIZARD_PROGRESS_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as SeriesDraftState;
  } catch {
    return null;
  }
}

export function saveWizardDraftToLocal(draft: SeriesDraftState): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(WIZARD_PROGRESS_STORAGE_KEY, JSON.stringify(draft));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function loadLocalSavedSeries(): SavedSeriesRecord[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(LOCAL_SERIES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as SavedSeriesRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveLocalSeries(draft: SeriesDraftState): SavedSeriesRecord {
  const existing = loadLocalSavedSeries();
  const nowIso = new Date().toISOString();
  const id = draft.id || `ser_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const record: SavedSeriesRecord = {
    ...draft,
    id,
    ownerId: 'guest',
    storage: 'local',
    status: 'planned',
    seriesName: (draft.seriesName || '').trim().slice(0, 100) || 'My LoopReel Series',
    customIdea: (draft.customIdea || '').trim().slice(0, 400),
    customMusicUrl: sanitizeHttpsUrl(draft.customMusicUrl),
    platforms: sanitizePlatforms(draft.platforms),
    publishTime: sanitizeTime(draft.publishTime),
    createdAtIso: existing.find((s) => s.id === id)?.createdAtIso || nowIso,
    updatedAtIso: nowIso,
  };

  const next = [record, ...existing.filter((s) => s.id !== id)].slice(0, 25);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_SERIES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore quota errors
  }
  return record;
}

export function deleteLocalSeries(seriesId: string): void {
  const next = loadLocalSavedSeries().filter((s) => s.id !== seriesId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(LOCAL_SERIES_STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Ignore
  }
}

export async function saveSeriesToFirestore(
  userId: string,
  draft: SeriesDraftState
): Promise<SavedSeriesRecord> {
  const seriesId =
    draft.id && /^[a-zA-Z0-9_-]{3,128}$/.test(draft.id)
      ? draft.id
      : `ser_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `users/${userId}/series/${seriesId}`;
  const ref = doc(db, 'users', userId, 'series', seriesId);
  const nowIso = new Date().toISOString();

  const cleanSeriesName = (draft.seriesName || '').trim().slice(0, 100) || 'My LoopReel Series';
  const cleanIdea = (draft.customIdea || '').trim().slice(0, 400);
  const cleanMusicUrl = sanitizeHttpsUrl(draft.customMusicUrl);
  const cleanPlatforms = sanitizePlatforms(draft.platforms);
  const cleanPublishTime = sanitizeTime(draft.publishTime);

  const payload = {
    seriesId,
    ownerId: userId,
    seriesName: cleanSeriesName,
    nicheId: draft.nicheId,
    customIdea: cleanIdea,
    language: draft.language,
    voice: draft.voice,
    musicId: draft.musicId,
    customMusicUrl: cleanMusicUrl,
    artStyleId: draft.artStyleId,
    captionStyleId: draft.captionStyleId,
    glitchEffect: Boolean(draft.glitchEffect),
    animatedHookEnabled: Boolean(draft.animatedHookEnabled),
    animatedHookModel: draft.animatedHookModel || 'gemini-omni-flash',
    platforms: cleanPlatforms,
    duration: draft.duration,
    cadence: draft.cadence,
    publishTime: cleanPublishTime,
    generateSixHoursBefore: Boolean(draft.generateSixHoursBefore),
    status: 'planned',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const { seriesId: _s, ownerId: _o, status: _st, createdAt: _c, ...updateFields } = payload;
      await updateDoc(ref, updateFields);
    } else {
      await setDoc(ref, payload);
    }
    return {
      ...draft,
      id: seriesId,
      ownerId: userId,
      storage: 'firestore',
      status: 'planned',
      seriesName: cleanSeriesName,
      customIdea: cleanIdea,
      customMusicUrl: cleanMusicUrl,
      platforms: cleanPlatforms,
      publishTime: cleanPublishTime,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function listUserSeriesFromFirestore(userId: string): Promise<SavedSeriesRecord[]> {
  const path = `users/${userId}/series`;
  try {
    const q = query(
      collection(db, 'users', userId, 'series'),
      orderBy('updatedAt', 'desc'),
      limit(30)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, any>;
      const createdAtIso =
        typeof data.createdAt?.toDate === 'function'
          ? data.createdAt.toDate().toISOString()
          : new Date().toISOString();
      const updatedAtIso =
        typeof data.updatedAt?.toDate === 'function'
          ? data.updatedAt.toDate().toISOString()
          : createdAtIso;
      return {
        id: d.id,
        ownerId: String(data.ownerId || userId),
        storage: 'firestore',
        status: 'planned',
        seriesName: String(data.seriesName || 'Untitled Series'),
        nicheId: (data.nicheId || 'true_story') as SeriesDraftState['nicheId'],
        customIdea: String(data.customIdea || ''),
        language: (data.language || 'en-US') as WizardLanguageId,
        voice: (data.voice || 'Charon') as AutopilotVoice,
        musicId: (data.musicId || 'cinematic_ambient') as WizardMusicId,
        customMusicUrl: String(data.customMusicUrl || ''),
        artStyleId: (data.artStyleId || 'dark_fantasy') as WizardArtStyleId,
        captionStyleId: (data.captionStyleId || 'purple_pill') as WizardCaptionCardId,
        glitchEffect: Boolean(data.glitchEffect),
        animatedHookEnabled: Boolean(data.animatedHookEnabled),
        animatedHookModel: (data.animatedHookModel || 'gemini-omni-flash') as WizardHookModelId,
        platforms: Array.isArray(data.platforms) ? (data.platforms as WizardSocialPlatform[]) : [],
        duration: (data.duration || '30s') as WizardDurationOption,
        cadence: (data.cadence || 'daily') as WizardCadence,
        publishTime: sanitizeTime(String(data.publishTime || '18:00')),
        generateSixHoursBefore: Boolean(data.generateSixHoursBefore),
        createdAtIso,
        updatedAtIso,
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function deleteSeriesFromFirestore(userId: string, seriesId: string): Promise<void> {
  const path = `users/${userId}/series/${seriesId}`;
  try {
    await deleteDoc(doc(db, 'users', userId, 'series', seriesId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    throw err;
  }
}
