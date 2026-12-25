import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateCamera,
  evaluateLayer,
  evaluateTrack,
  formatTimecode,
  getStageDimensions,
  moveKeyframe,
  removeKeyframe,
  upsertKeyframe,
} from './animation';
import { createHistory, pushHistory, redoHistory, undoHistory } from './history';
import { applyEasing } from './easing';
import { createShapeLayer, createStarterProject } from './samples';

test('easing functions hit exact endpoints and respect curve shapes', () => {
  assert.equal(applyEasing('linear', 0), 0);
  assert.equal(applyEasing('linear', 0.5), 0.5);
  assert.equal(applyEasing('linear', 1), 1);

  assert.equal(applyEasing('easeIn', 0), 0);
  assert.equal(applyEasing('easeIn', 1), 1);
  assert.ok(applyEasing('easeIn', 0.5) < 0.5);

  assert.equal(applyEasing('easeOut', 0), 0);
  assert.equal(applyEasing('easeOut', 1), 1);
  assert.ok(applyEasing('easeOut', 0.5) > 0.5);

  assert.equal(applyEasing('easeInOut', 0.5), 0.5);
  assert.ok(applyEasing('easeInOut', 0.25) < 0.25);
  assert.ok(applyEasing('easeInOut', 0.75) > 0.75);

  assert.equal(applyEasing('hold', 0.2), 0);
  assert.equal(applyEasing('hold', 0.99), 0);
  assert.equal(applyEasing('hold', 1), 1);
});

test('evaluateTrack interpolates, clamps outside bounds, and falls back when empty', () => {
  assert.equal(evaluateTrack([], 2, 42), 42);
  const track = [
    { id: 'a', time: 1, value: 0, easing: 'linear' as const },
    { id: 'b', time: 3, value: 100, easing: 'linear' as const },
  ];
  assert.equal(evaluateTrack(track, 0, 10), 0);
  assert.equal(evaluateTrack(track, 2, 10), 50);
  assert.equal(evaluateTrack(track, 5, 10), 100);
});

test('keyframe upsert, move, and remove maintain sorted order', () => {
  let track = upsertKeyframe([], 3, 20, 'linear', 10);
  track = upsertKeyframe(track, 1, 0, 'easeOut', 10);
  assert.equal(track.length, 2);
  assert.equal(track[0].time, 1);
  assert.equal(track[1].time, 3);

  // Upserting close to an existing keyframe updates it instead of duplicating
  track = upsertKeyframe(track, 1.01, 5, 'easeIn', 10);
  assert.equal(track.length, 2);
  assert.equal(track[0].value, 5);
  assert.equal(track[0].easing, 'easeIn');

  const moved = moveKeyframe(track, track[0].id, 5, 10);
  assert.equal(moved[0].time, 3);
  assert.equal(moved[1].time, 5);

  const removed = removeKeyframe(moved, moved[0].id);
  assert.equal(removed.length, 1);
  assert.equal(removed[0].time, 5);
});

test('evaluateLayer and evaluateCamera respect visibility window and clamps', () => {
  const layer = createShapeLayer('diamond', {
    inPoint: 1,
    outPoint: 4,
    transform: { x: 0, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
    keyframes: {
      z: [
        { id: 'z0', time: 1, value: -2, easing: 'linear' },
        { id: 'z1', time: 3, value: 2, easing: 'linear' },
      ],
      opacity: [
        { id: 'o0', time: 1, value: -10, easing: 'linear' },
        { id: 'o1', time: 3, value: 140, easing: 'linear' },
      ],
    },
  });

  const before = evaluateLayer(layer, 0.5);
  assert.equal(before.visibleAtTime, false);
  const mid = evaluateLayer(layer, 2);
  assert.equal(mid.visibleAtTime, true);
  assert.equal(mid.transform.z, 0);
  assert.equal(mid.transform.opacity, 65);
  const end = evaluateLayer(layer, 3);
  assert.equal(end.transform.opacity, 100);
  const after = evaluateLayer(layer, 4.5);
  assert.equal(after.visibleAtTime, false);

  const starter = createStarterProject();
  const camStart = evaluateCamera(starter.camera, 0);
  const camEnd = evaluateCamera(starter.camera, 8);
  assert.ok(camStart.z > camEnd.z);
});

test('stage dimensions preserve exact 720p aspect ratios without distortion', () => {
  const wide = getStageDimensions('16:9');
  assert.equal(wide.width, 1280);
  assert.equal(wide.height, 720);
  assert.ok(Math.abs(wide.width / wide.height - wide.worldWidth / wide.worldHeight) < 1e-6);

  const tall = getStageDimensions('9:16');
  assert.equal(tall.width, 720);
  assert.equal(tall.height, 1280);
  assert.ok(Math.abs(tall.width / tall.height - tall.worldWidth / tall.worldHeight) < 1e-6);

  const sq = getStageDimensions('1:1');
  assert.equal(sq.width, 720);
  assert.equal(sq.height, 720);
  assert.equal(sq.worldWidth / sq.worldHeight, 1);
});

test('history stack undo and redo work cleanly', () => {
  let stack = createHistory(1);
  stack = pushHistory(stack, 2);
  stack = pushHistory(stack, 3);
  assert.equal(stack.present, 3);

  stack = undoHistory(stack);
  assert.equal(stack.present, 2);
  stack = undoHistory(stack);
  assert.equal(stack.present, 1);
  stack = redoHistory(stack);
  assert.equal(stack.present, 2);

  // Pushing clears redo branch
  stack = pushHistory(stack, 99);
  assert.equal(stack.future.length, 0);
  assert.equal(stack.present, 99);
});

test('formatTimecode produces zero-padded MM:SS:FF strings', () => {
  assert.equal(formatTimecode(0, 30), '00:00:00');
  assert.equal(formatTimecode(2.5, 30), '00:02:15');
  assert.equal(formatTimecode(65, 30), '01:05:00');
});
