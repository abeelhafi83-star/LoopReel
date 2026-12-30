export type CameraMotion =
  | 'slow-zoom-in'
  | 'slow-zoom-out'
  | 'pan-left'
  | 'pan-right'
  | 'handheld'
  | 'none';

export type OverlayType =
  | 'none'
  | 'dust'
  | 'film-grain'
  | 'rain'
  | 'rain-snow'
  | 'light-leaks';

export type TransitionType = 'cut' | 'crossfade' | 'whip-pan';

export type CaptionStyle =
  | 'none'
  | 'hormozi-bold'
  | 'purple-pill-karaoke'
  | 'bold-pop'
  | 'neon-glow'
  | 'clean-minimal'
  | 'karaoke-box'
  | 'comic-pop';

export interface StorageConfig {
  provider: 'r2' | 's3' | 'supabase' | 'local' | 'cloudflare-r2' | 'aws-s3';
  bucket?: string;
  bucketName?: string;
  region?: string;
  endpointUrl?: string;
  publicBaseUrl?: string;
  accessKeyId?: string;
  secretAccessKey?: string;
}

export type CaptionPosition = 'bottom' | 'center' | 'top';

export interface CaptionWord {
  word: string;
  startSec: number;
  endSec: number;
}

export interface RenderSceneConsistency {
  checked: boolean;
  consistent: boolean;
  score?: number;
  reason?: string;
  driftFlags?: string[];
  regenerated?: boolean;
  regenAttempts?: number;
}

export interface RenderCharacterLock {
  enabled: boolean;
  anchor: string;
  seed: number;
  referenceImageUrl?: string;
  ageWardrobeGuard?: string;
  lockedAt?: string;
}

export interface RenderScene {
  id: string;
  durationSec: number;
  transition: TransitionType;
  mediaType: 'image' | 'video';
  mediaUrl: string;
  cameraMotion: CameraMotion;
  overlay: OverlayType;
  promptNotes?: string;
  /** Exact spoken narration segment this scene must depict, in story order. */
  narration?: string;
  /** Aligned narration window (seconds) from timed caption words. */
  narrationStartSec?: number;
  narrationEndSec?: number;
  isTrueAiVideo?: boolean;
  sfxPrompt?: string;
  characterSeed?: number;
  characterConsistency?: RenderSceneConsistency;
  /** Preview cover only — must be replaced by a generated per-scene image before export. */
  previewArtworkOnly?: boolean;
}

export interface RenderAudio {
  voiceoverUrl: string;
  voiceoverEnabled?: boolean;
  voiceName?: string;
  backgroundMusicUrl: string;
  musicVolume: number; // 0 - 0.30 (0 = off, default 0.20 for symphony/upload under narration)
  sfxWhooshUrl?: string;
  sfxEnabled?: boolean;
}

export interface RenderCaptions {
  enabled?: boolean;
  captionsEnabled?: boolean;
  style: CaptionStyle;
  position?: CaptionPosition;
  fontSize?: number;
  highlightColor?: string;
  words: CaptionWord[];
}

export type EndCardContext =
  | 'free-trial'
  | 'autopilot-promo'
  | 'story-default'
  | 'paid-clean'
  | 'none';

export interface RenderBranding {
  /** Deprecated: scenes are always clean; renderers ignore top watermarks. */
  showWatermark?: boolean;
  watermarkText?: string;
  showEndCard?: boolean;
  endCardContext?: EndCardContext;
  endCardApplied?: boolean;
  endCardVersion?: number;
}

export interface RenderJob {
  jobId: string;
  title: string;
  description?: string;
  hashtags?: string[];
  tags?: string[];
  width: number;
  height: number;
  fps: number;
  scenes: RenderScene[];
  audio: RenderAudio;
  captions: RenderCaptions;
  branding?: RenderBranding;
  visualStylePreset?: string;
  viralStyleId?: string;
  skitMode?: boolean;
  storyFormat?: 'default' | 'true-animal-story';
  characterLock?: RenderCharacterLock;
  storageConfig?: StorageConfig;
  webhookUrl?: string;
}

export type RenderStage =
  | 'Idle'
  | 'Preparing Assets'
  | 'Encoding Scenes'
  | 'Compositing Captions & Audio'
  | 'Extracting Cover Frame'
  | 'Uploading to Cloud Storage'
  | 'Completed'
  | 'Failed';

export interface RenderProgress {
  jobId: string;
  stage: RenderStage;
  progress: number;
  currentFrame: number;
  totalFrames: number;
  fps: number;
  estimatedSecRemaining?: number;
  elapsedSec?: number;
  durationSec?: number;
  videoUrl?: string;
  localVideoUrl?: string;
  mediaId?: string;
  fileSizeBytes?: number;
  storageMode?: string;
  coverUrl?: string;
  fileSizeMb?: number;
  error?: string;
  uploadFailed?: boolean;
  uploadError?: string;
  retryUploadFilename?: string;
  verifiedPublicHead?: boolean;
  publicHeadStatus?: number;
  freeTrialUsed?: boolean;
  endCardApplied?: boolean;
  endCardContext?: EndCardContext;
}

export interface AutoPostPayload {
  jobId: string;
  exportId?: string;
  title: string;
  caption?: string;
  videoUrl?: string;
  video_url: string;
  coverUrl?: string;
  cover_url?: string;
  duration_sec?: number;
  hashtags?: string[];
  scheduled_time?: string;
  webhookUrl?: string;
  platforms?: string[];
  madeForKids?: boolean;
  selfDeclaredMadeForKids?: boolean;
  youtubeMinSpacingHours?: number;
  youtubeMaxPerDay?: number;
  channelId?: string;
  storyId?: string;
  postDate?: string;
  idempotencyKey?: string;
}

export interface UserSettings {
  webhookUrl: string;
  makeWebhookUrl?: string;
  elevenLabsApiKey?: string;
  elevenLabsVoiceId?: string;
  imageGenProvider?: 'gemini' | 'openai';
  imageGenApiKey?: string;
  defaultCaptionStyle?: CaptionStyle;
  defaultVisualStylePreset?: string;
  youtubeMinSpacingHours?: number;
  youtubeMaxPerDay?: number;
  stripeCheckoutUrl?: string;
  stripeStarterUrl?: string;
  stripeCreatorDailyUrl?: string;
  stripeAgencyProUrl?: string;
  stripeSingleAiVideoUrl?: string;
  stripePlanName?: string;
  stripePriceLabel?: string;
  publicAppUrl?: string;
  bioDestinationType?: 'app-landing' | 'direct-stripe';
  linkInBioDisplayMode?: 'direct-url' | 'profile-button';
}

export interface DraftProject {
  id: string;
  name: string;
  status: 'draft' | 'rendered' | 'published';
  updatedAt: string;
  createdAt: string;
  job: RenderJob;
  lastRenderUrl?: string;
  lastCoverUrl?: string;
}
