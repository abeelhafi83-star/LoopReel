/**
 * Clean native-storytelling video layout shared by FFmpeg, Remotion, the
 * server render routes, and Autopilot.
 *
 * Scenes never carry a permanent top attribution banner. Promotional
 * attribution, when eligible, is confined to a silent 2-second end card.
 */

export const VIDEO_LAYOUT_WIDTH = 1080;
export const VIDEO_LAYOUT_HEIGHT = 1920;

export const END_CARD_DURATION_SEC = 2.0;
export const END_CARD_LINE_1 = 'Made with LoopReel';
export const END_CARD_LINE_2 = 'Try 1 free at tryloopreel.com';
export const END_CARD_METADATA_MARKER = 'loopreel_endcard_v1';
export const AUTOPILOT_PROMO_HANDLE = '@the1storyteller4you';

/**
 * ASS alignment 2 anchors the caption block by its bottom edge. MarginV
 * 500 places that edge at y=1420 on a 1080x1920 canvas: center-lower,
 * below typical faces and above the Reels/TikTok description/action UI.
 * The larger right margin also keeps phrases clear of the right rail.
 */
export const CAPTION_SAFE_ZONE = {
  width: VIDEO_LAYOUT_WIDTH,
  height: VIDEO_LAYOUT_HEIGHT,
  assAlignment: 2,
  marginLeft: 120,
  marginRight: 170,
  marginVertical: 500,
  captionBottomY: VIDEO_LAYOUT_HEIGHT - 500,
  bottomUiTopY: 1460,
  faceZoneBottomY: 1180,
} as const;

export type EndCardContext =
  | 'free-trial'
  | 'autopilot-promo'
  | 'story-default'
  | 'paid-clean'
  | 'none';

export interface EndCardBrandingLike {
  showWatermark?: boolean;
  watermarkText?: string;
  showEndCard?: boolean;
  endCardContext?: EndCardContext;
  endCardApplied?: boolean;
  endCardVersion?: number;
}

export function isAutopilotPromoHandle(handle?: string | null): boolean {
  const normalized = String(handle || '').trim().toLowerCase();
  return normalized === AUTOPILOT_PROMO_HANDLE || normalized === AUTOPILOT_PROMO_HANDLE.slice(1);
}

/**
 * Server-side eligibility resolution. Paid/uncertain exports are clean by
 * default; only an explicitly reserved free trial or the owner's Autopilot
 * promo channel receives the end card.
 */
export function resolveEndCardContext(input: {
  freeTrialReserved?: boolean;
  autopilotPromo?: boolean;
  paidSubscriber?: boolean;
  /** Toggle: undefined = ON (Ibrahim story/daily default, incl. owner). */
  showEndCard?: boolean;
}): EndCardContext {
  if (input.freeTrialReserved) return 'free-trial';
  if (input.autopilotPromo) return 'autopilot-promo';
  if (input.showEndCard === false) return input.paidSubscriber ? 'paid-clean' : 'none';
  return 'story-default';
}

export function isEndCardEligibleContext(
  context?: EndCardContext | null
): context is 'free-trial' | 'autopilot-promo' | 'story-default' {
  return context === 'free-trial' || context === 'autopilot-promo' || context === 'story-default';
}

export function shouldAppendEndCard(
  branding?: EndCardBrandingLike | null
): boolean {
  return Boolean(
    branding &&
      branding.showEndCard !== false &&
      branding.endCardApplied !== true &&
      isEndCardEligibleContext(branding.endCardContext)
  );
}

export function cleanBrandingForEndCardContext(
  context: EndCardContext
): Required<
  Pick<
    EndCardBrandingLike,
    'showWatermark' | 'watermarkText' | 'showEndCard' | 'endCardContext' | 'endCardVersion'
  >
> & { endCardApplied: false } {
  return {
    // Deprecated fields are retained for old drafts/clients, but every
    // renderer ignores them: scenes are always clean at the top.
    showWatermark: false,
    watermarkText: '',
    showEndCard: isEndCardEligibleContext(context),
    endCardContext: context,
    endCardApplied: false,
    endCardVersion: 1,
  };
}

export function outputDurationSec(
  sceneDurationSec: number,
  branding?: EndCardBrandingLike | null
): number {
  const scenes = Math.max(0, Number(sceneDurationSec) || 0);
  return parseFloat(
    (scenes + (shouldAppendEndCard(branding) ? END_CARD_DURATION_SEC : 0)).toFixed(2)
  );
}

export function captionSafeZoneForPosition(_position?: string | null) {
  // Legacy top/center choices are intentionally normalized to the same
  // center-lower safe zone so old drafts cannot crowd faces or platform UI.
  return CAPTION_SAFE_ZONE;
}
