import assert from 'node:assert/strict';
import test from 'node:test';
import { countProjectKeyframes, getLayerKeyframeTimes } from './animation';
import {
  DEFAULT_STICKMAN_POSE,
  STICKMAN_BONES,
  STICKMAN_JOINT_IDS,
  buildPoseAnimationKeyframes,
  clonePose,
  createDefaultStickmanContent,
  evaluateStickmanPose,
  interpolatePose,
  mapLandmarksToPoseJoints,
  mirrorPoseHorizontally,
  removePoseKeyframe,
  updatePoseJoint,
  upsertPoseKeyframe,
} from './stickman';
import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type Project,
  type StickmanLayer,
} from './types';

test('stickman rig includes all 14 core joints and valid bone connections', () => {
  assert.equal(STICKMAN_JOINT_IDS.length, 14);
  for (const id of [
    'head',
    'neck',
    'leftShoulder',
    'rightShoulder',
    'leftElbow',
    'rightElbow',
    'leftHand',
    'rightHand',
    'leftHip',
    'rightHip',
    'leftKnee',
    'rightKnee',
    'leftFoot',
    'rightFoot',
  ]) {
    assert.ok(STICKMAN_JOINT_IDS.includes(id as typeof STICKMAN_JOINT_IDS[number]));
    assert.ok(DEFAULT_STICKMAN_POSE[id as typeof STICKMAN_JOINT_IDS[number]]);
  }
  for (const [a, b] of STICKMAN_BONES) {
    assert.ok(STICKMAN_JOINT_IDS.includes(a));
    assert.ok(STICKMAN_JOINT_IDS.includes(b));
  }
});

test('mapLandmarksToPoseJoints maps MediaPipe 33 landmarks to 14 clamped joints with confidence', () => {
  const landmarks = Array.from({ length: 33 }, (_, i) => ({
    x: 0.5,
    y: 0.1 + (i / 33) * 0.7,
    visibility: 0.9,
  }));
  // Set specific recognizable positions
  landmarks[0] = { x: 0.5, y: 0.18, visibility: 0.98 }; // nose
  landmarks[12] = { x: 0.36, y: 0.30, visibility: 0.95 }; // right shoulder in MediaPipe (viewer left)
  landmarks[11] = { x: 0.64, y: 0.30, visibility: 0.95 }; // left shoulder in MediaPipe (viewer right)
  landmarks[16] = { x: 0.22, y: 0.52, visibility: 0.85 }; // viewer left hand
  landmarks[15] = { x: 0.78, y: 0.44, visibility: 0.88 }; // viewer right hand
  landmarks[28] = { x: 0.42, y: 0.92, visibility: 0.80 }; // viewer left ankle
  landmarks[27] = { x: 0.58, y: 0.92, visibility: 0.82 }; // viewer right ankle

  const mapped = mapLandmarksToPoseJoints(landmarks);
  assert.equal(mapped.pose.leftShoulder.x, 0.36);
  assert.equal(mapped.pose.rightShoulder.x, 0.64);
  assert.equal(mapped.pose.neck.x, 0.5);
  assert.equal(mapped.pose.neck.y, 0.3);
  assert.ok(mapped.pose.head.y < 0.18, 'head crown is adjusted slightly above nose');
  assert.equal(mapped.pose.leftHand.x, 0.22);
  assert.equal(mapped.pose.rightHand.x, 0.78);
  assert.ok(mapped.averageConfidence > 0.8 && mapped.averageConfidence <= 1);

  assert.throws(() => mapLandmarksToPoseJoints([]));
});

test('updatePoseJoint, mirrorPoseHorizontally, and interpolatePose work cleanly', () => {
  const edited = updatePoseJoint(DEFAULT_STICKMAN_POSE, 'rightHand', 0.9, 0.2);
  assert.equal(edited.rightHand.x, 0.9);
  assert.equal(edited.rightHand.y, 0.2);
  assert.equal(DEFAULT_STICKMAN_POSE.rightHand.x, 0.72, 'original pose must remain immutable');

  const mirrored = mirrorPoseHorizontally(edited);
  assert.ok(Math.abs(mirrored.leftHand.x - 0.1) < 0.001);
  assert.equal(mirrored.leftHand.y, 0.2);

  const mid = interpolatePose(DEFAULT_STICKMAN_POSE, edited, 0.5);
  assert.ok(Math.abs(mid.rightHand.x - 0.81) < 0.001);
  assert.ok(Math.abs(mid.rightHand.y - 0.38) < 0.001);
});

test('pose keyframes interpolate during evaluation and count toward timeline keyframes', () => {
  const poseA = clonePose(DEFAULT_STICKMAN_POSE);
  const poseB = updatePoseJoint(poseA, 'rightHand', 0.88, 0.16);
  let kfs = upsertPoseKeyframe([], 0, poseA, 'linear', 6);
  kfs = upsertPoseKeyframe(kfs, 2, poseB, 'linear', 6);
  assert.equal(kfs.length, 2);

  const midPose = evaluateStickmanPose({ pose: poseA, poseKeyframes: kfs }, 1);
  assert.ok(Math.abs(midPose.rightHand.x - 0.8) < 0.01);
  assert.ok(Math.abs(midPose.rightHand.y - 0.36) < 0.01);

  const afterRemove = removePoseKeyframe(kfs, kfs[0].id);
  assert.equal(afterRemove.length, 1);

  const layer: StickmanLayer = {
    id: 'stick_1',
    name: 'Stickman 1',
    type: 'stickman',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 6,
    transform: { x: 0, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
    keyframes: {},
    content: createDefaultStickmanContent(poseA, { poseKeyframes: kfs }),
  };

  assert.deepEqual(getLayerKeyframeTimes(layer), [0, 2]);
  const proj: Project = {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'p1',
    name: 'Test',
    createdAt: 1,
    updatedAt: 1,
    aspectRatio: '16:9',
    duration: 6,
    fps: 30,
    background: { type: 'solid', colorA: '#090D16', colorB: '#090D16', angle: 0 },
    camera: { x: 0, y: 0, z: 11, targetX: 0, targetY: 0, fov: 44, keyframes: {} },
    layers: [layer],
    assets: [],
  };
  assert.equal(countProjectKeyframes(proj), 2);
});

test('buildPoseAnimationKeyframes generates editable keyframes for every preset and clears on reset', () => {
  for (const preset of ['wave', 'walk', 'jump', 'cheer', 'dance'] as const) {
    const kfs = buildPoseAnimationKeyframes(DEFAULT_STICKMAN_POSE, preset, 0.5, 6);
    assert.ok(kfs.length >= 4, `preset ${preset} should generate >= 4 pose keyframes`);
    assert.ok(kfs[0].time >= 0.5);
  }
  assert.deepEqual(buildPoseAnimationKeyframes(DEFAULT_STICKMAN_POSE, 'reset', 0, 6), []);
});
