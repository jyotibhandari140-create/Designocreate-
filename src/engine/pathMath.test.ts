import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePathBounds,
  createPathPoint,
  createSampleWavePath,
  deletePathPoint,
  movePathHandle,
  movePathPoint,
  normalizePathToLocal,
  pathToSvgD,
  splitPathSegment,
  togglePathClosed,
} from './pathMath';
import { evaluateCubicBezier, OVERSHOOT_BEZIER } from './easing';
import { evaluateTrack, updateKeyframeBezier, updateKeyframePoint } from './animation';
import type { Keyframe } from './types';

test('evaluateCubicBezier handles linear, ease curves, and overshoot', () => {
  assert.equal(evaluateCubicBezier(0, 0, 1, 1, 0), 0);
  assert.ok(Math.abs(evaluateCubicBezier(0, 0, 1, 1, 0.5) - 0.5) < 1e-4);
  assert.equal(evaluateCubicBezier(0, 0, 1, 1, 1), 1);

  const [x1, y1, x2, y2] = OVERSHOOT_BEZIER;
  const peak = Math.max(
    evaluateCubicBezier(x1, y1, x2, y2, 0.5),
    evaluateCubicBezier(x1, y1, x2, y2, 0.65),
    evaluateCubicBezier(x1, y1, x2, y2, 0.8),
  );
  assert.ok(peak > 1.0, 'overshoot bezier should exceed 1.0 before settling');
});

test('evaluateTrack uses custom keyframe bezier handles and point edits', () => {
  let track: Keyframe[] = [
    { id: 'k1', time: 0, value: 0, easing: 'linear' },
    { id: 'k2', time: 2, value: 100, easing: 'linear' },
  ];
  track = updateKeyframeBezier(track, 'k1', [0, 0.9, 0.2, 1]);
  assert.equal(track[0].easing, 'bezier');
  const midVal = evaluateTrack(track, 1, 0);
  assert.ok(midVal > 80, `expected fast ease-out value > 80, got ${midVal}`);

  track = updateKeyframePoint(track, 'k2', 3, 200, 8);
  assert.equal(track[1].time, 3);
  assert.equal(track[1].value, 200);
});

test('path bounds, normalization, handle mirroring, and splitting preserve geometry', () => {
  const path = {
    closed: true,
    points: [
      createPathPoint(2, 1, 0, 0, 0.5, 0.5),
      createPathPoint(6, 1, -0.5, 0.5, 0, 0),
      createPathPoint(6, 5),
      createPathPoint(2, 5),
    ],
  };

  const bounds = computePathBounds(path);
  assert.ok(bounds.centerX > 3.9 && bounds.centerX < 4.1);
  assert.ok(bounds.centerY > 2.9 && bounds.centerY < 3.1);

  const normalized = normalizePathToLocal(path);
  assert.ok(Math.abs(normalized.centerX - 4) < 0.05);
  assert.ok(normalized.localPath.points[0].x < 0);

  const moved = movePathPoint(path, path.points[0].id, 1, 2);
  assert.equal(moved.points[0].x, 1);
  assert.equal(moved.points[0].y, 2);

  const mirrored = movePathHandle(path, path.points[0].id, 'out', 1.2, -0.4, true);
  assert.equal(mirrored.points[0].inX, -1.2);
  assert.equal(mirrored.points[0].inY, 0.4);

  const broken = movePathHandle(path, path.points[0].id, 'out', 1.2, -0.4, false);
  assert.equal(broken.points[0].inX, 0);

  const split = splitPathSegment(createSampleWavePath(), 0);
  assert.equal(split.path.points.length, 5);
  assert.ok(split.newPointId.length > 0);

  const toggled = togglePathClosed(split.path);
  assert.equal(toggled.closed, false);

  const deleted = deletePathPoint(split.path, split.newPointId);
  assert.equal(deleted.points.length, 4);

  const d = pathToSvgD(createSampleWavePath(), (x, y) => ({ x: x * 10, y: -y * 10 }));
  assert.ok(d.startsWith('M '));
  assert.ok(d.includes(' C '));
  assert.ok(d.endsWith(' Z'));
});
