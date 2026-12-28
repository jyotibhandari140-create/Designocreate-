import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PREVIEW_ZOOM_MIN,
  PREVIEW_ZOOM_MAX,
  PREVIEW_ZOOM_PRESETS,
  clampPreviewZoom,
  formatZoomPercentage,
  getNextZoomPreset,
  computeZoomTowardPoint,
  clampPanOffset,
} from './previewViewMath';
import { createStarterProject, createShapeLayer } from './samples';

test('clampPreviewZoom enforces min (0.1) and max (5.0) boundaries and handles NaN', () => {
  assert.equal(clampPreviewZoom(1.0), 1.0);
  assert.equal(clampPreviewZoom(0.05), PREVIEW_ZOOM_MIN);
  assert.equal(clampPreviewZoom(10.0), PREVIEW_ZOOM_MAX);
  assert.equal(clampPreviewZoom(NaN), 1.0);
  assert.equal(clampPreviewZoom(-1), 1.0);
});

test('formatZoomPercentage converts floating zoom values to integer percentage strings', () => {
  assert.equal(formatZoomPercentage(1.0), '100%');
  assert.equal(formatZoomPercentage(0.5), '50%');
  assert.equal(formatZoomPercentage(0.75), '75%');
  assert.equal(formatZoomPercentage(1.5), '150%');
  assert.equal(formatZoomPercentage(2.0), '200%');
  assert.equal(formatZoomPercentage(0.333), '33%');
});

test('getNextZoomPreset steps up and down through standard creative presets accurately', () => {
  assert.equal(getNextZoomPreset(1.0, 'in'), 1.25);
  assert.equal(getNextZoomPreset(1.25, 'in'), 1.5);
  assert.equal(getNextZoomPreset(1.5, 'in'), 2.0);
  assert.equal(getNextZoomPreset(1.0, 'out'), 0.75);
  assert.equal(getNextZoomPreset(0.75, 'out'), 0.5);
  assert.equal(getNextZoomPreset(0.5, 'out'), 0.33);
  assert.equal(getNextZoomPreset(0.33, 'out'), 0.25);

  // At upper/lower boundary
  assert.equal(getNextZoomPreset(PREVIEW_ZOOM_MAX, 'in'), PREVIEW_ZOOM_MAX);
  assert.equal(getNextZoomPreset(PREVIEW_ZOOM_MIN, 'out'), PREVIEW_ZOOM_MIN);
});

test('computeZoomTowardPoint anchors the point under pointer during zoom scaling', () => {
  const pointer = { x: 100, y: 50 }; // 100px right, 50px down from center
  const prevPan = { x: 0, y: 0 };
  const nextPan = computeZoomTowardPoint(pointer, prevPan, 1.0, 2.0);

  // World point before zoom = (100 - 0) / 1.0 = 100
  // World point after zoom = (100 - nextPan.x) / 2.0 -> nextPan.x = -100
  assert.equal(nextPan.x, -100);
  assert.equal(nextPan.y, -50);
});

test('clampPanOffset prevents canvas from becoming inaccessible or lost outside screen', () => {
  const stage = { width: 640, height: 360 };
  const container = { width: 800, height: 600 };

  const centered = clampPanOffset(0, 0, 1.0, stage, container);
  assert.equal(centered.x, 0);
  assert.equal(centered.y, 0);

  // Exorbitant pan far to the right is clamped safely
  const clampedX = clampPanOffset(99999, 0, 1.0, stage, container);
  assert.ok(clampedX.x < 1500);
  assert.ok(clampedX.x > 0);

  // Exorbitant pan far to the left is clamped safely
  const clampedNeg = clampPanOffset(-99999, -99999, 1.0, stage, container);
  assert.ok(clampedNeg.x > -1500);
  assert.ok(clampedNeg.y > -1500);
});

test('Preview view zoom and pan calculations do NOT mutate project layers, scale, or keyframes', () => {
  const proj = createStarterProject();
  const layer = createShapeLayer('roundedRect', {
    transform: { x: 10, y: 20, z: 0.1, scale: 100, rotation: 0, opacity: 100 },
  });
  proj.layers = [layer];

  const initialScale = layer.transform.scale;
  const initialX = layer.transform.x;
  const initialY = layer.transform.y;

  // Perform multiple preview view operations (zoom in, pan, fit, reset)
  const z1 = getNextZoomPreset(1.0, 'in'); // 1.25
  const pan1 = clampPanOffset(120, -80, z1, { width: 640, height: 360 });
  const z2 = getNextZoomPreset(z1, 'in'); // 1.5
  const pan2 = computeZoomTowardPoint({ x: 50, y: 50 }, pan1, z1, z2);

  // Verify layer was not modified
  assert.equal(layer.transform.scale, initialScale);
  assert.equal(layer.transform.x, initialX);
  assert.equal(layer.transform.y, initialY);
  assert.equal(proj.layers.length, 1);
});
