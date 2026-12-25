import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  clampStageZoom,
  clampTimeIntoClip,
  computePinchZoomPan,
  computeTwoFingerMidpointAndDistance,
  exceedsTouchThreshold,
} from './touchGestures.ts';

describe('touchGestures', () => {
  it('detects drag activation only past the touch threshold', () => {
    assert.equal(exceedsTouchThreshold(100, 100, 103, 103, 5), false);
    assert.equal(exceedsTouchThreshold(100, 100, 106, 102, 5), true);
  });

  it('computes midpoint and distance for two-finger gestures', () => {
    const res = computeTwoFingerMidpointAndDistance({ x: 100, y: 200 }, { x: 200, y: 200 });
    assert.equal(res.midX, 150);
    assert.equal(res.midY, 200);
    assert.equal(res.distance, 100);
  });

  it('computes clamped pinch zoom and two-finger pan deltas', () => {
    const res = computePinchZoomPan({
      startZoom: 1,
      startPanX: 0,
      startPanY: 0,
      startMidX: 150,
      startMidY: 200,
      startDistance: 100,
      currentMidX: 190,
      currentMidY: 225,
      currentDistance: 150,
    });
    assert.equal(res.zoom, 1.5);
    assert.equal(res.panX, 40);
    assert.equal(res.panY, 25);

    assert.equal(clampStageZoom(9), 3);
    assert.equal(clampStageZoom(0.1), 0.5);
  });

  it('clamps playhead into newly created clip bounds only when outside', () => {
    assert.equal(clampTimeIntoClip(1.2, 0, 6), 1.2);
    assert.equal(clampTimeIntoClip(8.0, 2.0, 6.0), 2.15);
    assert.equal(clampTimeIntoClip(0.5, 3.0, 7.0), 3.15);
  });
});
