/**
 * Pure desktop mouse exit-top intent detection for the guest feedback popup.
 *
 * Why not mouseleave alone: moving the cursor to the very top of the
 * viewport (clientY 0) is still INSIDE the page, so no mouseout/mouseleave
 * fires until the cursor actually leaves the window — and with a fast flick
 * the last in-page event can land well below y=8. So we accept three signals:
 *  1. mouseout/mouseleave to outside the window (relatedTarget === null)
 *     with clientY in the top strip (generous threshold for fast exits).
 *  2. mousemove crossing INTO the top strip from below (deliberate move
 *     toward browser chrome / tab bar / address bar).
 *  3. mousemove already inside the top strip still moving up.
 */

/** clientY at/below this on a leave-to-outside event counts as exit-top. */
export const MOUSE_LEAVE_TOP_MAX_Y = 32;
/** clientY at/below this on mousemove counts as reaching the top edge. */
export const MOUSE_MOVE_TOP_MAX_Y = 10;

export interface MouseLeaveTopInput {
  clientY: number;
  /** True when relatedTarget is null (cursor left the window entirely). */
  relatedTargetIsNull: boolean;
}

export function isMouseLeaveTopIntent({ clientY, relatedTargetIsNull }: MouseLeaveTopInput): boolean {
  return relatedTargetIsNull && clientY <= MOUSE_LEAVE_TOP_MAX_Y;
}

export interface MouseMoveTopInput {
  clientY: number;
  /** Previous mousemove clientY, or null if this is the first tracked move. */
  previousClientY: number | null;
  /** MouseEvent.movementY (negative = moving up); 0 when unavailable. */
  movementY: number;
}

export function isMouseMoveTopIntent({
  clientY,
  previousClientY,
  movementY,
}: MouseMoveTopInput): boolean {
  if (clientY > MOUSE_MOVE_TOP_MAX_Y) return false;
  // Crossed into the top strip from below.
  if (previousClientY !== null && previousClientY > MOUSE_MOVE_TOP_MAX_Y) return true;
  // Already in the strip and still heading up/out.
  if (movementY < 0) return true;
  // First tracked move lands on the top edge (e.g. cursor teleported /
  // re-entered at the top after preview): treat as exit intent. The
  // engagement gate upstream prevents this firing on first page load.
  if (previousClientY === null) return true;
  // Moving down into/within the strip (entering the page from chrome).
  return false;
}

export interface MouseExitTopDecisionInput {
  intent: boolean;
  engaged: boolean;
  alreadyTriggered: boolean;
  /**
   * Brief post-preview guard against synthetic passive signals
   * (visibility/pagehide). A deliberate mouse-to-top gesture must NOT be
   * blocked by it — that was the "mouse to top did nothing" bug.
   */
  passiveSuppressed: boolean;
  /**
   * Post signup/download/export click guard. Also must not block a
   * deliberate mouse-to-top leave gesture; it only guards passive
   * visibility/pagehide signals from auth redirects/downloads/pickers.
   */
  conversionSuppressed: boolean;
}

export function shouldOpenMouseExitTop({
  intent,
  engaged,
  alreadyTriggered,
}: MouseExitTopDecisionInput): boolean {
  return intent && engaged && !alreadyTriggered;
}
