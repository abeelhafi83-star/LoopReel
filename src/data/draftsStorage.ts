import { PlatformSpecificCaptions, RenderJob, RenderScene } from '../types/renderManifest';

export type DraftStatus = 'draft' | 'ready' | 'published';
export type SocialPlatform = 'TikTok' | 'Instagram Reels' | 'YouTube Shorts' | 'Facebook Reels';

export interface ProjectDraft {
  id: string;
  name: string;
  updatedAt: string;
  createdAt: string;
  status: DraftStatus;
  job: RenderJob;
  platformCaptions?: PlatformSpecificCaptions;
  hook?: string;
}

export interface PerformanceLog {
  id: string;
  draftId: string;
  videoTitle: string;
  platform: SocialPlatform;
  views: number;
  likes: number;
  retentionPct: number; // e.g. 84.2%
  shares?: number;
  hook: string;
  topic: string;
  loggedAt: string;
  cost: number;
}

const DRAFTS_STORAGE_KEY = 'loopreel_saved_drafts_v1';
const ACTIVE_DRAFT_KEY = 'loopreel_active_draft_v1';
const PERFORMANCE_STORAGE_KEY = 'loopreel_performance_logs_v1';

// Seed sample performance logs for winning formula detection
const SEED_PERFORMANCE_LOGS: PerformanceLog[] = [
  {
    id: 'log-1',
    draftId: 'job-ai-paradox',
    videoTitle: 'The AI Paradox That Changes Everything',
    platform: 'TikTok',
    views: 482500,
    likes: 54200,
    retentionPct: 84.5,
    shares: 8900,
    hook: 'Everyone thinks AI will take your job, but the truth is far more terrifying.',
    topic: 'Artificial Intelligence & Future Paradoxes',
    loggedAt: new Date(Date.now() - 3 * 86400000).toISOString(),
    cost: 0.29,
  },
  {
    id: 'log-2',
    draftId: 'job-ai-paradox',
    videoTitle: 'The AI Paradox That Changes Everything',
    platform: 'YouTube Shorts',
    views: 312000,
    likes: 29800,
    retentionPct: 81.2,
    shares: 4300,
    hook: 'Everyone thinks AI will take your job, but the truth is far more terrifying.',
    topic: 'Artificial Intelligence & Future Paradoxes',
    loggedAt: new Date(Date.now() - 2 * 86400000).toISOString(),
    cost: 0.29,
  },
  {
    id: 'log-3',
    draftId: 'job-stoic-grit',
    videoTitle: 'The Stoic Mindset Most Men Never Master',
    platform: 'Instagram Reels',
    views: 294000,
    likes: 38400,
    retentionPct: 76.8,
    shares: 12400,
    hook: 'You have power over your mind, not outside events. Realize this.',
    topic: 'Stoic Philosophy & High-Performance Mindset',
    loggedAt: new Date(Date.now() - 5 * 86400000).toISOString(),
    cost: 0.06,
  },
  {
    id: 'log-4',
    draftId: 'job-space-mystery',
    videoTitle: 'The Coldest Place in the Known Universe',
    platform: 'Facebook Reels',
    views: 145000,
    likes: 14200,
    retentionPct: 72.4,
    shares: 2100,
    hook: 'Deep inside the Boomerang Nebula, physics reaches absolute zero.',
    topic: 'Cosmic Mysteries & Deep Space Anomalies',
    loggedAt: new Date(Date.now() - 7 * 86400000).toISOString(),
    cost: 0.06,
  },
  {
    id: 'log-5',
    draftId: 'job-stoic-grit',
    videoTitle: 'The Stoic Mindset Most Men Never Master',
    platform: 'TikTok',
    views: 620000,
    likes: 71000,
    retentionPct: 88.6,
    shares: 18200,
    hook: 'You have power over your mind, not outside events. Realize this.',
    topic: 'Stoic Philosophy & High-Performance Mindset',
    loggedAt: new Date(Date.now() - 1 * 86400000).toISOString(),
    cost: 0.06,
  },
];

export function getSavedDrafts(): ProjectDraft[] {
  try {
    const raw = localStorage.getItem(DRAFTS_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load drafts from localStorage:', e);
  }
  return [];
}

export function saveDraft(
  job: RenderJob,
  name?: string,
  platformCaptions?: PlatformSpecificCaptions,
  status: DraftStatus = 'draft'
): ProjectDraft {
  const drafts = getSavedDrafts();
  const existingIdx = drafts.findIndex((d) => d.id === job.jobId);
  const now = new Date().toISOString();

  const draft: ProjectDraft = {
    id: job.jobId,
    name: name || job.title || 'Untitled Viral Reel',
    updatedAt: now,
    createdAt: existingIdx >= 0 ? drafts[existingIdx].createdAt : now,
    status: existingIdx >= 0 && status === 'draft' ? drafts[existingIdx].status || 'draft' : status,
    job: { ...job },
    platformCaptions,
  };

  if (existingIdx >= 0) {
    drafts[existingIdx] = draft;
  } else {
    drafts.unshift(draft);
  }

  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    localStorage.setItem(ACTIVE_DRAFT_KEY, JSON.stringify(draft));
  } catch (e) {
    console.error('Failed to save draft to localStorage:', e);
  }

  return draft;
}

export function updateDraftStatus(id: string, status: DraftStatus): void {
  const drafts = getSavedDrafts();
  const target = drafts.find((d) => d.id === id);
  if (target) {
    target.status = status;
    target.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
    } catch (e) {
      console.error('Failed to update draft status:', e);
    }
  }
}

export function duplicateDraft(id: string): ProjectDraft | null {
  const drafts = getSavedDrafts();
  const target = drafts.find((d) => d.id === id);
  if (!target) return null;

  const newId = `draft-${Date.now().toString(36)}`;
  const now = new Date().toISOString();
  const clone: ProjectDraft = {
    ...target,
    id: newId,
    name: `${target.name} (Copy)`,
    status: 'draft',
    createdAt: now,
    updatedAt: now,
    job: {
      ...target.job,
      jobId: newId,
      title: `${target.job.title} (Copy)`,
    },
  };

  drafts.unshift(clone);
  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch (e) {
    console.error('Failed to duplicate draft:', e);
  }

  return clone;
}

export function deleteDraft(id: string): void {
  const drafts = getSavedDrafts().filter((d) => d.id !== id);
  try {
    localStorage.setItem(DRAFTS_STORAGE_KEY, JSON.stringify(drafts));
  } catch (e) {
    console.error('Failed to delete draft from localStorage:', e);
  }
}

export function loadActiveDraft(): ProjectDraft | null {
  try {
    const raw = localStorage.getItem(ACTIVE_DRAFT_KEY);
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to load active draft from localStorage:', e);
  }
  return null;
}

// -----------------------------------------------------------------------------
// Performance Logging & Winning Formula Store
// -----------------------------------------------------------------------------
export function getPerformanceLogs(): PerformanceLog[] {
  try {
    const raw = localStorage.getItem(PERFORMANCE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw);
    } else {
      // Seed initial logs for rich dashboard visual
      localStorage.setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify(SEED_PERFORMANCE_LOGS));
      return SEED_PERFORMANCE_LOGS;
    }
  } catch (e) {
    console.error('Failed to load performance logs from localStorage:', e);
  }
  return SEED_PERFORMANCE_LOGS;
}

export function logPerformance(data: Omit<PerformanceLog, 'id' | 'loggedAt'>): PerformanceLog {
  const logs = getPerformanceLogs();
  const newLog: PerformanceLog = {
    ...data,
    id: `log-${Date.now().toString(36)}`,
    loggedAt: new Date().toISOString(),
  };

  logs.unshift(newLog);
  try {
    localStorage.setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error('Failed to save performance log to localStorage:', e);
  }

  return newLog;
}

export function deletePerformanceLog(id: string): void {
  const logs = getPerformanceLogs().filter((l) => l.id !== id);
  try {
    localStorage.setItem(PERFORMANCE_STORAGE_KEY, JSON.stringify(logs));
  } catch (e) {
    console.error('Failed to delete performance log:', e);
  }
}
