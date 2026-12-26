import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_STICKMAN_POSE, clonePose, updatePoseJoint } from './stickman';
import {
  buildControlPairs,
  computeDeformedMesh,
  deformPointMLS,
  getMaxJointShift,
  hasPoseChanged,
} from './photoWarp';

test('hasPoseChanged and getMaxJointShift detect untouched vs moved pose', () => {
  const base = clonePose(DEFAULT_STICKMAN_POSE);
  assert.equal(hasPoseChanged(base, base), false);
  assert.equal(getMaxJointShift(base, base), 0);

  const moved = updatePoseJoint(base, 'rightHand', base.rightHand.x + 0.12, base.rightHand.y - 0.15);
  assert.equal(hasPoseChanged(base, moved), true);
  assert.ok(getMaxJointShift(base, moved) > 0.18);
});

test('deformPointMLS is identity when target pose matches base pose', () => {
  const base = clonePose(DEFAULT_STICKMAN_POSE);
  const pairs = buildControlPairs(base, base, { strength: 1, pinBorders: true });
  for (const [x, y] of [
    [0.5, 0.5],
    [0.3, 0.25],
    [0.72, 0.56],
    [0.41, 0.73],
  ]) {
    const out = deformPointMLS(x, y, pairs, 1.25, true);
    assert.ok(Math.abs(out.x - x) < 1e-4, `expected x near ${x}, got ${out.x}`);
    assert.ok(Math.abs(out.y - y) < 1e-4, `expected y near ${y}, got ${out.y}`);
  }
});

test('moving a joint visibly warps nearby photo pixels in the same direction while keeping borders pinned', () => {
  const base = clonePose(DEFAULT_STICKMAN_POSE);
  const moved = updatePoseJoint(base, 'rightHand', base.rightHand.x + 0.1, base.rightHand.y - 0.16);
  const pairs = buildControlPairs(base, moved, { strength: 1, pinBorders: true });

  // Point right at the rightHand moves directly to the new joint position
  const atHand = deformPointMLS(base.rightHand.x, base.rightHand.y, pairs, 1.25, true);
  assert.ok(Math.abs(atHand.x - moved.rightHand.x) < 1e-3);
  assert.ok(Math.abs(atHand.y - moved.rightHand.y) < 1e-3);

  // Nearby sleeve pixel follows strongly upward and rightward
  const nearHand = deformPointMLS(base.rightHand.x - 0.02, base.rightHand.y - 0.02, pairs, 1.25, true);
  assert.ok(nearHand.x > base.rightHand.x - 0.02 + 0.04);
  assert.ok(nearHand.y < base.rightHand.y - 0.02 - 0.06);

  // Far-away opposite foot barely moves
  const atLeftFoot = deformPointMLS(base.leftFoot.x, base.leftFoot.y, pairs, 1.25, true);
  assert.ok(Math.hypot(atLeftFoot.x - base.leftFoot.x, atLeftFoot.y - base.leftFoot.y) < 0.02);

  // Border corners remain strictly pinned
  const corner = deformPointMLS(0, 0, pairs, 1.25, true);
  assert.equal(corner.x, 0);
  assert.equal(corner.y, 0);
  const rightEdge = deformPointMLS(1, 0.5, pairs, 1.25, true);
  assert.equal(rightEdge.x, 1);
  assert.equal(rightEdge.y, 0.5);
});

test('computeDeformedMesh builds valid topology and never produces NaN', () => {
  const base = clonePose(DEFAULT_STICKMAN_POSE);
  // Intentionally place two joints at identical coords to verify numerical stability
  let extreme = updatePoseJoint(base, 'leftHand', base.leftElbow.x, base.leftElbow.y);
  extreme = updatePoseJoint(extreme, 'head', base.head.x + 0.08, base.head.y + 0.04);

  const mesh = computeDeformedMesh(12, 16, base, extreme, { strength: 1.0, pinBorders: true });
  assert.equal(mesh.srcVertices.length, 13 * 17);
  assert.equal(mesh.dstVertices.length, 13 * 17);
  assert.equal(mesh.triangles.length, 12 * 16 * 6);

  for (const pt of mesh.dstVertices) {
    assert.ok(Number.isFinite(pt.x) && Number.isFinite(pt.y));
  }
});

test('strength = 0 produces exact unwarped identity mesh', () => {
  const base = clonePose(DEFAULT_STICKMAN_POSE);
  const moved = updatePoseJoint(base, 'leftHand', 0.1, 0.1);
  const mesh = computeDeformedMesh(8, 8, base, moved, { strength: 0, pinBorders: true });
  for (let i = 0; i < mesh.srcVertices.length; i++) {
    assert.equal(mesh.dstVertices[i].x, mesh.srcVertices[i].x);
    assert.equal(mesh.dstVertices[i].y, mesh.srcVertices[i].y);
  }
});
