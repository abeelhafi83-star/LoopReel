/**
 * Shared Render Manifest (TypeScript JSON Schema)
 * Strict RenderJob payload generated from the ViralLoop Review Queue.
 */

export type TransitionType = 'cut' | 'crossfade' | 'whip-pan';
export type MediaType = 'image' | 'video';
export type CameraMotion =
  | 'slow-zoom-in'
  | 'slow-zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'handheld'
  | 'none';
export type OverlayType = 'none' | 'dust' | 'film-grain' | 'rain' | 'rain-snow' | 'light-leaks';
export type CaptionStyle = 'bold-pop' | 'minimal' | 'karaoke';

export interface CaptionWord {
  word: string;
  startSec: number;
  endSec: number;
}

export interface RenderCaptions {
  style: CaptionStyle;
  words: CaptionWord[];
}

export interface RenderAudio {
  voiceoverUrl: string;
  backgroundMusicUrl: string;
  musicVolume: number; // 0.08 – 0.18
  sfxWhooshUrl?: string;
  sfxEnabled?: boolean;
}

export interface RenderScene {
  id: string;
  durationSec: number;
  transition: TransitionType;
  mediaType: MediaType;
  mediaUrl: string;
  cameraMotion: CameraMotion;
  overlay: OverlayType;
  promptNotes?: string;
}

export interface StorageConfig {
  provider: 'cloudflare-r2' | 'aws-s3' | 'supabase';
  bucket?: string;
  region?: string;
}

export interface RenderJob {
  jobId: string;
  title: string;
  fps: number; // strictly 30
  width: number; // strictly 1080
  height: number; // strictly 1920
  audio: RenderAudio;
  captions: RenderCaptions;
  scenes: RenderScene[];
  storageConfig?: StorageConfig;
  webhookUrl?: string;
  tags?: string[];
  description?: string;
}

export type RenderStage =
  | 'Idle'
  | 'Preparing Assets'
  | 'Compositing Scenes'
  | 'Encoding MP4'
  | 'Extracting Cover'
  | 'Uploading'
  | 'Completed'
  | 'Failed';

export interface RenderProgress {
  jobId: string;
  stage: RenderStage;
  progress: number; // 0 - 100
  currentFrame?: number;
  totalFrames?: number;
  fps?: number;
  estimatedSecRemaining?: number;
  elapsedSec?: number;
  videoUrl?: string;
  coverUrl?: string;
  durationSec?: number;
  fileSizeBytes?: number;
  error?: string;
}

export interface AutoPostPayload {
  platform: 'all' | 'tiktok' | 'youtube_shorts' | 'instagram_reels' | 'facebook_reels';
  jobId: string;
  video_url: string;
  cover_url: string;
  title: string;
  caption: string;
  hashtags: string[];
  scheduled_time?: string;
  duration_sec: number;
}

export interface UserSettings {
  webhookUrl: string;
  imageGenApiKey: string;
  imageGenProvider: 'fal-ai' | 'midjourney' | 'openai' | 'replicate' | 'custom';
  elevenLabsApiKey: string;
  elevenLabsVoiceId: string;
}

export interface PlatformSpecificCaptions {
  tiktok: string;
  instagram_reels: string;
  youtube_shorts: {
    title: string;
    description: string;
    tags: string[];
  };
  facebook_reels: string;
}

export interface FullPublishPayload {
  job_id: string;
  title: string;
  video_url: string;
  cover_url: string;
  duration_sec: number;
  scenes: RenderScene[];
  platform_specific_captions: PlatformSpecificCaptions;
  webhook_url: string;
  timestamp: string;
}

