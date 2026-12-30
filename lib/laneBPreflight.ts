import { calculateAiUsageCostUsd } from '../src/config/aiPricing.ts';

export const LANE_B_MAX_SCENES = 2;
export const LANE_B_MAX_TOTAL_SECONDS = 12;
export const LANE_B_MAX_ESTIMATED_USD = 2.25;
export const LANE_B_TRUE_VIDEO_MODEL = 'gemini-omni-1.2-flash';

export interface LaneBSceneLike {
  durationSec?: number | null;
}

export interface LaneBPreflightResult {
  ok: boolean;
  sceneCount: number;
  requestedClipSeconds: number[];
  totalSeconds: number;
  estimatedUsd: number;
  maxScenes: number;
  maxTotalSeconds: number;
  maxEstimatedUsd: number;
  error?: string;
}

export class LaneBPreflightError extends Error {
  readonly code = 'LANE_B_PREFLIGHT_CAP_EXCEEDED';
  readonly result: LaneBPreflightResult;
  constructor(result: LaneBPreflightResult) {
    super(result.error || 'Lane B preflight cap exceeded. No True AI Video API call was made.');
    this.name = 'LaneBPreflightError';
    this.result = result;
  }
}

/** Runner requests 6-10s clips; preflight must price that exact request. */
export function laneBRequestedClipSeconds(durationSec?: number | null): number {
  const raw = Number(durationSec);
  const planned = Number.isFinite(raw) && raw > 0 ? raw : 8;
  return Math.max(6, Math.min(10, Math.round(planned)));
}

export function evaluateLaneBPreflight(
  scenes: LaneBSceneLike[],
  options: { estimatedUsdOverride?: number } = {}
): LaneBPreflightResult {
  const safeScenes = Array.isArray(scenes) ? scenes : [];
  const requestedClipSeconds = safeScenes.map((scene) => laneBRequestedClipSeconds(scene?.durationSec));
  const totalSeconds = requestedClipSeconds.reduce((sum, sec) => sum + sec, 0);
  const estimatedUsd = Number(
    (
      typeof options.estimatedUsdOverride === 'number' && Number.isFinite(options.estimatedUsdOverride)
        ? Math.max(0, options.estimatedUsdOverride)
        : calculateAiUsageCostUsd({
            model: LANE_B_TRUE_VIDEO_MODEL,
            featureType: 'true_animation',
            usage: { videoSeconds: totalSeconds },
          })
    ).toFixed(6)
  );
  const base = {
    sceneCount: safeScenes.length,
    requestedClipSeconds,
    totalSeconds,
    estimatedUsd,
    maxScenes: LANE_B_MAX_SCENES,
    maxTotalSeconds: LANE_B_MAX_TOTAL_SECONDS,
    maxEstimatedUsd: LANE_B_MAX_ESTIMATED_USD,
  };
  if (safeScenes.length === 0) {
    return { ...base, ok: false, error: 'Lane B preflight blocked: no scenes planned. No True AI Video API call was made.' };
  }
  if (safeScenes.length > LANE_B_MAX_SCENES) {
    return {
      ...base,
      ok: false,
      error: `Lane B preflight blocked: ${safeScenes.length} scenes exceeds maxScenes=${LANE_B_MAX_SCENES}. No True AI Video API call was made.`,
    };
  }
  if (totalSeconds > LANE_B_MAX_TOTAL_SECONDS) {
    return {
      ...base,
      ok: false,
      error: `Lane B preflight blocked: ${totalSeconds}s exceeds maxTotalSeconds=${LANE_B_MAX_TOTAL_SECONDS}. No True AI Video API call was made.`,
    };
  }
  if (estimatedUsd > LANE_B_MAX_ESTIMATED_USD) {
    return {
      ...base,
      ok: false,
      error: `Lane B preflight blocked: estimated $${estimatedUsd.toFixed(3)} exceeds maxEstimatedUsd=$${LANE_B_MAX_ESTIMATED_USD.toFixed(2)}. No True AI Video API call was made.`,
    };
  }
  return { ...base, ok: true };
}

export function assertLaneBPreflight(
  scenes: LaneBSceneLike[],
  options: { estimatedUsdOverride?: number } = {}
): LaneBPreflightResult {
  const result = evaluateLaneBPreflight(scenes, options);
  if (!result.ok) throw new LaneBPreflightError(result);
  return result;
}

export function isLaneBRequest(input: {
  laneId?: string | null;
  resolvedLane?: string | null;
  presetCategory?: string | null;
  fullAnimatedVideo?: boolean;
  voiceoverEnabled?: boolean;
  captionsEnabled?: boolean;
}): boolean {
  if (input.laneId === 'silent-skits' || input.resolvedLane === 'silent-skits') return true;
  if (input.presetCategory === 'silent-skit') return true;
  return Boolean(input.fullAnimatedVideo && input.voiceoverEnabled === false && input.captionsEnabled === false);
}
