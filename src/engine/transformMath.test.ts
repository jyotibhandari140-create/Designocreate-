import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeCenteredAspectCrop,
  computeCroppedWorldSize,
  computeResizeFromEdgeDrag,
  computeRotationFromPointer,
  computeScaleFromCornerDrag,
  isFullCrop,
  normalizeCropRect,
  normalizeRotationDeg,
  updateCropRectByHandle,
} from './transformMath';

test('normalizeRotationDeg keeps angles within (-180, 180]', () => {
  assert.equal(normalizeRotationDeg(0), 0);
  assert.equal(normalizeRotationDeg(190), -170);
  assert.equal(normalizeRotationDeg(-200), 160);
  assert.equal(normalizeRotationDeg(360), 0);
});

test('computeScaleFromCornerDrag scales proportionally and respects min/max clamps', () => {
  assert.equal(
    computeScaleFromCornerDrag({ startScale: 100, startDistance: 100, currentDistance: 150 }),
    150,
  );
  assert.equal(
    computeScaleFromCornerDrag({ startScale: 100, startDistance: 100, currentDistance: 2 }),
    10,
  );
  assert.equal(
    computeScaleFromCornerDrag({ startScale: 200, startDistance: 50, currentDistance: 400 }),
    600,
  );
});

test('computeResizeFromEdgeDrag anchors the opposite edge for unrotated and rotated objects', () => {
  // Drag right edge +1 world unit at scale 100%, rotation 0 -> width increases by 1, center shifts +0.5
  const east = computeResizeFromEdgeDrag({
    handle: 'e',
    startX: 0,
    startY: 0,
    startWidth: 2,
    startHeight: 2,
    scalePercent: 100,
    rotationDeg: 0,
    pointerDeltaWorldX: 1,
    pointerDeltaWorldY: 0,
  });
  assert.deepEqual(east, { width: 3, height: 2, x: 0.5, y: 0 });

  // At 90° CCW rotation, local +X points world +Y. Dragging north/east accordingly anchors opposite edge.
  const eastRotated = computeResizeFromEdgeDrag({
    handle: 'e',
    startX: 0,
    startY: 0,
    startWidth: 2,
    startHeight: 2,
    scalePercent: 100,
    rotationDeg: 90,
    pointerDeltaWorldX: 0,
    pointerDeltaWorldY: 1,
  });
  assert.equal(eastRotated.width, 3);
  assert.equal(eastRotated.height, 2);
  assert.equal(Math.abs(eastRotated.x) < 0.01, true);
  assert.equal(eastRotated.y, 0.5);
});

test('computeRotationFromPointer converts screen drag to CCW world rotation and snaps on Shift', () => {
  // Top handle (0, -100) dragged clockwise to right (100, 0) -> -90 deg in CCW world space
  const cw90 = computeRotationFromPointer({
    centerX: 0,
    centerY: 0,
    startPointerX: 0,
    startPointerY: -100,
    currentPointerX: 100,
    currentPointerY: 0,
    startRotationDeg: 0,
  });
  assert.equal(cw90, -90);

  const snapped = computeRotationFromPointer({
    centerX: 0,
    centerY: 0,
    startPointerX: 0,
    startPointerY: -100,
    currentPointerX: 28,
    currentPointerY: -96,
    startRotationDeg: 0,
    snap15: true,
  });
  assert.equal(snapped, -15);
});

test('crop normalization, handle updates, aspect presets, and world sizing work accurately', () => {
  assert.equal(isFullCrop(undefined), true);
  assert.equal(isFullCrop({ x: 0, y: 0, width: 1, height: 1 }), true);
  assert.equal(isFullCrop({ x: 0.1, y: 0, width: 0.9, height: 1 }), false);

  const clamped = normalizeCropRect({ x: -0.2, y: 0.5, width: 2, height: 0.9 });
  assert.deepEqual(clamped, { x: 0, y: 0.5, width: 1, height: 0.5 });

  const moved = updateCropRectByHandle({
    startCrop: { x: 0.1, y: 0.1, width: 0.5, height: 0.5 },
    handle: 'move',
    dxNorm: 0.9,
    dyNorm: -0.5,
  });
  assert.deepEqual(moved, { x: 0.5, y: 0, width: 0.5, height: 0.5 });

  const resized = updateCropRectByHandle({
    startCrop: { x: 0.2, y: 0.2, width: 0.6, height: 0.6 },
    handle: 'nw',
    dxNorm: -0.1,
    dyNorm: 0.1,
  });
  assert.deepEqual(resized, { x: 0.1, y: 0.3, width: 0.7, height: 0.5 });

  const square = computeCenteredAspectCrop(1600, 900, 1);
  assert.equal(square.y, 0);
  assert.equal(square.height, 1);
  assert.equal(square.width, 0.5625);
  assert.equal(square.x, 0.2188);

  const nextSize = computeCroppedWorldSize({
    naturalWidth: 1600,
    naturalHeight: 900,
    crop: square,
    currentWidth: 4,
    currentHeight: 2.25,
  });
  assert.equal(nextSize.width, nextSize.height);
});
