import assert from 'node:assert/strict';
import {
  isMouseLeaveTopIntent,
  isMouseMoveTopIntent,
  shouldOpenMouseExitTop,
} from '../src/utils/exitIntent';

// --- mouseleave/mouseout to outside the window ---
assert.equal(isMouseLeaveTopIntent({ clientY: 0, relatedTargetIsNull: true }), true);
assert.equal(isMouseLeaveTopIntent({ clientY: -5, relatedTargetIsNull: true }), true);
// Fast flick: last in-page event can be well below the old y<=8 threshold.
assert.equal(isMouseLeaveTopIntent({ clientY: 20, relatedTargetIsNull: true }), true);
assert.equal(isMouseLeaveTopIntent({ clientY: 32, relatedTargetIsNull: true }), true);
// Leaving through the bottom/side lower down is not exit-top.
assert.equal(isMouseLeaveTopIntent({ clientY: 400, relatedTargetIsNull: true }), false);
// Moving between elements inside the page is never exit intent.
assert.equal(isMouseLeaveTopIntent({ clientY: 0, relatedTargetIsNull: false }), false);
assert.equal(isMouseLeaveTopIntent({ clientY: 4, relatedTargetIsNull: false }), false);

// --- mousemove reaching the top edge (still inside viewport: no mouseleave) ---
// Crossing into the top strip from below.
assert.equal(
  isMouseMoveTopIntent({ clientY: 0, previousClientY: 300, movementY: -300 }),
  true
);
assert.equal(
  isMouseMoveTopIntent({ clientY: 8, previousClientY: 40, movementY: 0 }),
  true
);
// Already in the strip, still moving up/out.
assert.equal(
  isMouseMoveTopIntent({ clientY: 2, previousClientY: 6, movementY: -4 }),
  true
);
// First tracked move lands on the top edge.
assert.equal(
  isMouseMoveTopIntent({ clientY: 0, previousClientY: null, movementY: 0 }),
  true
);
// Normal in-page movement below the strip.
assert.equal(
  isMouseMoveTopIntent({ clientY: 60, previousClientY: 300, movementY: -240 }),
  false
);
assert.equal(
  isMouseMoveTopIntent({ clientY: 11, previousClientY: 300, movementY: -289 }),
  false
);
// Entering the page downward from browser chrome must not fire.
assert.equal(
  isMouseMoveTopIntent({ clientY: 6, previousClientY: 2, movementY: 4 }),
  false
);
assert.equal(
  isMouseMoveTopIntent({ clientY: 10, previousClientY: 10, movementY: 0 }),
  false
);

// --- open decision: suppression must not block deliberate mouse exit-top ---
const base = {
  intent: true,
  engaged: true,
  alreadyTriggered: false,
  passiveSuppressed: false,
  conversionSuppressed: false,
};
assert.equal(shouldOpenMouseExitTop(base), true);
// Regression: 2s post-preview passive guard blocked mouse-to-top.
assert.equal(shouldOpenMouseExitTop({ ...base, passiveSuppressed: true }), true);
// Regression: 30s conversion-click guard blocked mouse-to-top.
assert.equal(shouldOpenMouseExitTop({ ...base, conversionSuppressed: true }), true);
assert.equal(
  shouldOpenMouseExitTop({ ...base, passiveSuppressed: true, conversionSuppressed: true }),
  true
);
// Engagement gate + once-per-session still enforced.
assert.equal(shouldOpenMouseExitTop({ ...base, engaged: false }), false);
assert.equal(shouldOpenMouseExitTop({ ...base, alreadyTriggered: true }), false);
assert.equal(shouldOpenMouseExitTop({ ...base, intent: false }), false);

console.log('test-exit-intent: ALL PASS');
