import { applyEasing } from './easing';
import type {
  EasingType,
  StickmanJointId,
  StickmanJointPoint,
  StickmanLayerContent,
  StickmanPose,
  StickmanPoseKeyframe,
} from './types';

export type PersonSketchMode = 'photo-pose' | 'separate-stickman' | 'both';

export const STICKMAN_JOINT_IDS: readonly StickmanJointId[] = [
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
] as const;

export const STICKMAN_JOINT_LABELS: Record<StickmanJointId, string> = {
  head: 'Head',
  neck: 'Neck',
  leftShoulder: 'Left Shoulder',
  rightShoulder: 'Right Shoulder',
  leftElbow: 'Left Elbow',
  rightElbow: 'Right Elbow',
  leftHand: 'Left Hand',
  rightHand: 'Right Hand',
  leftHip: 'Left Hip',
  rightHip: 'Right Hip',
  leftKnee: 'Left Knee',
  rightKnee: 'Right Knee',
  leftFoot: 'Left Foot',
  rightFoot: 'Right Foot',
};

export const STICKMAN_JOINT_GROUPS: readonly {
  id: string;
  label: string;
  joints: readonly StickmanJointId[];
}[] = [
  { id: 'head', label: 'Head & Neck', joints: ['head', 'neck'] },
  {
    id: 'arms',
    label: 'Shoulders, Elbows & Hands',
    joints: ['leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand'],
  },
  {
    id: 'legs',
    label: 'Hips, Knees & Feet',
    joints: ['leftHip', 'rightHip', 'leftKnee', 'rightKnee', 'leftFoot', 'rightFoot'],
  },
] as const;

export const STICKMAN_BONES: readonly [StickmanJointId, StickmanJointId][] = [
  ['head', 'neck'],
  ['neck', 'leftShoulder'],
  ['neck', 'rightShoulder'],
  ['leftShoulder', 'leftElbow'],
  ['leftElbow', 'leftHand'],
  ['rightShoulder', 'rightElbow'],
  ['rightElbow', 'rightHand'],
  ['leftShoulder', 'leftHip'],
  ['rightShoulder', 'rightHip'],
  ['leftHip', 'rightHip'],
  ['leftHip', 'leftKnee'],
  ['leftKnee', 'leftFoot'],
  ['rightHip', 'rightKnee'],
  ['rightKnee', 'rightFoot'],
] as const;

export const DEFAULT_STICKMAN_POSE: StickmanPose = {
  head: { x: 0.5, y: 0.14, confidence: 1 },
  neck: { x: 0.5, y: 0.25, confidence: 1 },
  leftShoulder: { x: 0.39, y: 0.28, confidence: 1 },
  rightShoulder: { x: 0.61, y: 0.28, confidence: 1 },
  leftElbow: { x: 0.32, y: 0.43, confidence: 1 },
  rightElbow: { x: 0.68, y: 0.43, confidence: 1 },
  leftHand: { x: 0.28, y: 0.56, confidence: 1 },
  rightHand: { x: 0.72, y: 0.56, confidence: 1 },
  leftHip: { x: 0.43, y: 0.53, confidence: 1 },
  rightHip: { x: 0.57, y: 0.53, confidence: 1 },
  leftKnee: { x: 0.41, y: 0.73, confidence: 1 },
  rightKnee: { x: 0.59, y: 0.73, confidence: 1 },
  leftFoot: { x: 0.39, y: 0.91, confidence: 1 },
  rightFoot: { x: 0.61, y: 0.91, confidence: 1 },
};

export interface NormalizedLandmarkLike {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

function clamp01(v: number): number {
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0.01, Math.min(0.99, Math.round(v * 10000) / 10000));
}

function makeJoint(x: number, y: number, confidence = 1): StickmanJointPoint {
  return {
    x: clamp01(x),
    y: clamp01(y),
    confidence: Math.max(0, Math.min(1, Math.round(confidence * 100) / 100)),
  };
}

/**
 * Maps MediaPipe PoseLandmarker 33 normalized body landmarks into Designocreate's
 * 14 editable stickman joints. Left/right follow the viewer's perspective cleanly
 * from MediaPipe landmark indices (11/12 shoulders, 13/14 elbows, 15/16 wrists,
 * 23/24 hips, 25/26 knees, 27/28 ankles, 0 nose).
 */
export function mapLandmarksToPoseJoints(
  landmarks: readonly NormalizedLandmarkLike[],
): { pose: StickmanPose; averageConfidence: number } {
  if (!landmarks || landmarks.length < 29) {
    throw new Error('Pose detector returned fewer than 29 landmarks.');
  }

  const pick = (index: number, fallback: StickmanJointPoint): StickmanJointPoint => {
    const lm = landmarks[index];
    if (!lm || !Number.isFinite(lm.x) || !Number.isFinite(lm.y)) return fallback;
    return makeJoint(lm.x, lm.y, lm.visibility ?? 0.85);
  };

  const nose = pick(0, DEFAULT_STICKMAN_POSE.head);
  const leftShoulder = pick(12, DEFAULT_STICKMAN_POSE.leftShoulder);
  const rightShoulder = pick(11, DEFAULT_STICKMAN_POSE.rightShoulder);
  const leftElbow = pick(14, DEFAULT_STICKMAN_POSE.leftElbow);
  const rightElbow = pick(13, DEFAULT_STICKMAN_POSE.rightElbow);
  const leftHand = pick(16, DEFAULT_STICKMAN_POSE.leftHand);
  const rightHand = pick(15, DEFAULT_STICKMAN_POSE.rightHand);
  const leftHip = pick(24, DEFAULT_STICKMAN_POSE.leftHip);
  const rightHip = pick(23, DEFAULT_STICKMAN_POSE.rightHip);
  const leftKnee = pick(26, DEFAULT_STICKMAN_POSE.leftKnee);
  const rightKnee = pick(25, DEFAULT_STICKMAN_POSE.rightKnee);
  const leftFoot = pick(28, DEFAULT_STICKMAN_POSE.leftFoot);
  const rightFoot = pick(27, DEFAULT_STICKMAN_POSE.rightFoot);

  const neck = makeJoint(
    (leftShoulder.x + rightShoulder.x) / 2,
    (leftShoulder.y + rightShoulder.y) / 2,
    ((leftShoulder.confidence ?? 0.8) + (rightShoulder.confidence ?? 0.8)) / 2,
  );

  // Place head center slightly above nose toward crown using shoulder-to-nose proportion
  const headOffsetY = Math.max(0.015, Math.min(0.06, (neck.y - nose.y) * 0.25));
  const head = makeJoint(nose.x, nose.y - headOffsetY, nose.confidence ?? 0.9);

  const pose: StickmanPose = {
    head,
    neck,
    leftShoulder,
    rightShoulder,
    leftElbow,
    rightElbow,
    leftHand,
    rightHand,
    leftHip,
    rightHip,
    leftKnee,
    rightKnee,
    leftFoot,
    rightFoot,
  };

  const confidences = STICKMAN_JOINT_IDS.map((id) => pose[id].confidence ?? 0);
  const averageConfidence =
    Math.round((confidences.reduce((sum, c) => sum + c, 0) / confidences.length) * 100) / 100;

  return { pose, averageConfidence };
}

export function clonePose(pose: StickmanPose): StickmanPose {
  const next = {} as StickmanPose;
  for (const id of STICKMAN_JOINT_IDS) {
    const pt = pose[id] ?? DEFAULT_STICKMAN_POSE[id];
    next[id] = { x: pt.x, y: pt.y, confidence: pt.confidence };
  }
  return next;
}

export function updatePoseJoint(
  pose: StickmanPose,
  jointId: StickmanJointId,
  x: number,
  y: number,
): StickmanPose {
  return {
    ...pose,
    [jointId]: {
      ...pose[jointId],
      x: clamp01(x),
      y: clamp01(y),
      confidence: 1,
    },
  };
}

export function mirrorPoseHorizontally(pose: StickmanPose): StickmanPose {
  const swap = (a: StickmanJointId, b: StickmanJointId) => ({
    [a]: makeJoint(1 - pose[b].x, pose[b].y, pose[b].confidence ?? 1),
    [b]: makeJoint(1 - pose[a].x, pose[a].y, pose[a].confidence ?? 1),
  });
  return {
    head: makeJoint(1 - pose.head.x, pose.head.y, pose.head.confidence ?? 1),
    neck: makeJoint(1 - pose.neck.x, pose.neck.y, pose.neck.confidence ?? 1),
    ...swap('leftShoulder', 'rightShoulder'),
    ...swap('leftElbow', 'rightElbow'),
    ...swap('leftHand', 'rightHand'),
    ...swap('leftHip', 'rightHip'),
    ...swap('leftKnee', 'rightKnee'),
    ...swap('leftFoot', 'rightFoot'),
  } as StickmanPose;
}

export function interpolatePose(a: StickmanPose, b: StickmanPose, t: number): StickmanPose {
  const u = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const out = {} as StickmanPose;
  for (const id of STICKMAN_JOINT_IDS) {
    const pa = a[id] ?? DEFAULT_STICKMAN_POSE[id];
    const pb = b[id] ?? DEFAULT_STICKMAN_POSE[id];
    out[id] = {
      x: pa.x + (pb.x - pa.x) * u,
      y: pa.y + (pb.y - pa.y) * u,
      confidence: Math.max(pa.confidence ?? 1, pb.confidence ?? 1),
    };
  }
  return out;
}

export function sortPoseKeyframes(keyframes: readonly StickmanPoseKeyframe[]): StickmanPoseKeyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time);
}

export function evaluateStickmanPose(
  content: Pick<StickmanLayerContent, 'pose' | 'poseKeyframes'>,
  time: number,
): StickmanPose {
  const frames = content.poseKeyframes;
  if (!frames || frames.length === 0) {
    return content.pose ?? DEFAULT_STICKMAN_POSE;
  }

  const sorted = sortPoseKeyframes(frames);
  if (time <= sorted[0].time) {
    return sorted[0].pose;
  }
  const last = sorted[sorted.length - 1];
  if (time >= last.time) {
    return last.pose;
  }

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const span = b.time - a.time;
      if (span <= 1e-6) return b.pose;
      const rawT = (time - a.time) / span;
      const eased = applyEasing(a.easing, rawT);
      return interpolatePose(a.pose, b.pose, eased);
    }
  }
  return content.pose ?? DEFAULT_STICKMAN_POSE;
}

export function upsertPoseKeyframe(
  keyframes: readonly StickmanPoseKeyframe[] | undefined,
  time: number,
  pose: StickmanPose,
  easing: EasingType = 'easeInOut',
  duration = 60,
): StickmanPoseKeyframe[] {
  const safeTime = Math.round(Math.max(0, Math.min(Math.max(0.1, duration), time)) * 1000) / 1000;
  const list = keyframes ? [...keyframes] : [];
  const matchIdx = list.findIndex((kf) => Math.abs(kf.time - safeTime) <= 0.04);
  if (matchIdx >= 0) {
    list[matchIdx] = {
      ...list[matchIdx],
      time: safeTime,
      pose: clonePose(pose),
      easing,
    };
    return sortPoseKeyframes(list);
  }
  list.push({
    id: `pkf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    time: safeTime,
    pose: clonePose(pose),
    easing,
  });
  return sortPoseKeyframes(list);
}

export function removePoseKeyframe(
  keyframes: readonly StickmanPoseKeyframe[] | undefined,
  keyframeId: string,
): StickmanPoseKeyframe[] {
  if (!keyframes) return [];
  return keyframes.filter((kf) => kf.id !== keyframeId);
}

export function computePoseSignature(pose: StickmanPose): string {
  return STICKMAN_JOINT_IDS.map((id) => {
    const pt = pose[id] ?? DEFAULT_STICKMAN_POSE[id];
    return `${Math.round(pt.x * 1000)},${Math.round(pt.y * 1000)}`;
  }).join(';');
}

export type StickmanPresetId = 'wave' | 'walk' | 'jump' | 'cheer' | 'dance' | 'reset';

export const STICKMAN_ANIMATION_PRESETS: readonly {
  id: StickmanPresetId;
  label: string;
  description: string;
}[] = [
  { id: 'wave', label: 'Wave', description: 'Friendly right-hand wave loop' },
  { id: 'walk', label: 'Walk', description: 'Natural swinging stride cycle' },
  { id: 'jump', label: 'Jump', description: 'Crouch, leap, and land' },
  { id: 'cheer', label: 'Cheer', description: 'Raise both arms overhead' },
  { id: 'dance', label: 'Dance', description: 'Energetic side-to-side groove' },
  { id: 'reset', label: 'Rest Pose', description: 'Clear motion to base pose' },
] as const;

function offsetJoint(
  pose: StickmanPose,
  jointId: StickmanJointId,
  dx: number,
  dy: number,
): StickmanJointPoint {
  const base = pose[jointId] ?? DEFAULT_STICKMAN_POSE[jointId];
  return makeJoint(base.x + dx, base.y + dy, base.confidence ?? 1);
}

/**
 * Generates real editable pose keyframes starting from the character's current base pose.
 */
export function buildPoseAnimationKeyframes(
  basePose: StickmanPose,
  preset: StickmanPresetId,
  startTime: number,
  projectDuration: number,
): StickmanPoseKeyframe[] {
  if (preset === 'reset') {
    return [];
  }

  const t0 = Math.max(0, Math.min(Math.max(0, projectDuration - 0.5), startTime));
  const dur = Math.min(2.4, Math.max(0.8, projectDuration - t0));
  const p = clonePose(basePose);

  const poseAt = (mutator: (pose: StickmanPose) => void): StickmanPose => {
    const next = clonePose(p);
    mutator(next);
    return next;
  };

  let steps: [number, StickmanPose][] = [];

  if (preset === 'wave') {
    const waveUpA = poseAt((s) => {
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.14, s.rightShoulder.y - 0.08);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.24, s.rightShoulder.y - 0.21);
    });
    const waveUpB = poseAt((s) => {
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.14, s.rightShoulder.y - 0.08);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.12, s.rightShoulder.y - 0.23);
    });
    steps = [
      [0, p],
      [0.2, waveUpA],
      [0.4, waveUpB],
      [0.6, waveUpA],
      [0.8, waveUpB],
      [1, p],
    ];
  } else if (preset === 'walk') {
    const strideA = poseAt((s) => {
      s.leftHand = offsetJoint(p, 'leftHand', -0.1, -0.05);
      s.rightHand = offsetJoint(p, 'rightHand', 0.1, -0.04);
      s.leftKnee = offsetJoint(p, 'leftKnee', 0.09, -0.04);
      s.leftFoot = offsetJoint(p, 'leftFoot', 0.14, -0.02);
      s.rightKnee = offsetJoint(p, 'rightKnee', -0.07, 0);
      s.rightFoot = offsetJoint(p, 'rightFoot', -0.13, 0);
    });
    const strideB = poseAt((s) => {
      s.leftHand = offsetJoint(p, 'leftHand', 0.1, -0.04);
      s.rightHand = offsetJoint(p, 'rightHand', -0.1, -0.05);
      s.leftKnee = offsetJoint(p, 'leftKnee', -0.07, 0);
      s.leftFoot = offsetJoint(p, 'leftFoot', -0.13, 0);
      s.rightKnee = offsetJoint(p, 'rightKnee', 0.09, -0.04);
      s.rightFoot = offsetJoint(p, 'rightFoot', 0.14, -0.02);
    });
    steps = [
      [0, strideA],
      [0.25, strideB],
      [0.5, strideA],
      [0.75, strideB],
      [1, strideA],
    ];
  } else if (preset === 'jump') {
    const crouch = poseAt((s) => {
      for (const id of ['head', 'neck', 'leftShoulder', 'rightShoulder', 'leftElbow', 'rightElbow', 'leftHand', 'rightHand', 'leftHip', 'rightHip'] as StickmanJointId[]) {
        s[id] = offsetJoint(p, id, 0, 0.08);
      }
      s.leftKnee = offsetJoint(p, 'leftKnee', -0.06, 0.02);
      s.rightKnee = offsetJoint(p, 'rightKnee', 0.06, 0.02);
    });
    const apex = poseAt((s) => {
      for (const id of STICKMAN_JOINT_IDS) {
        s[id] = offsetJoint(p, id, 0, -0.12);
      }
      s.leftElbow = makeJoint(p.leftShoulder.x - 0.12, p.leftShoulder.y - 0.2);
      s.leftHand = makeJoint(p.leftShoulder.x - 0.16, p.leftShoulder.y - 0.34);
      s.rightElbow = makeJoint(p.rightShoulder.x + 0.12, p.rightShoulder.y - 0.2);
      s.rightHand = makeJoint(p.rightShoulder.x + 0.16, p.rightShoulder.y - 0.34);
      s.leftKnee = offsetJoint(p, 'leftKnee', -0.08, -0.18);
      s.rightKnee = offsetJoint(p, 'rightKnee', 0.08, -0.18);
    });
    steps = [
      [0, p],
      [0.22, crouch],
      [0.5, apex],
      [0.82, crouch],
      [1, p],
    ];
  } else if (preset === 'cheer') {
    const armsUp = poseAt((s) => {
      s.leftElbow = makeJoint(s.leftShoulder.x - 0.1, s.leftShoulder.y - 0.11);
      s.leftHand = makeJoint(s.leftShoulder.x - 0.12, s.leftShoulder.y - 0.23);
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.1, s.rightShoulder.y - 0.11);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.12, s.rightShoulder.y - 0.23);
    });
    const armsHigh = poseAt((s) => {
      s.head = offsetJoint(p, 'head', 0, -0.02);
      s.leftElbow = makeJoint(s.leftShoulder.x - 0.06, s.leftShoulder.y - 0.14);
      s.leftHand = makeJoint(s.leftShoulder.x - 0.04, s.leftShoulder.y - 0.26);
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.06, s.rightShoulder.y - 0.14);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.04, s.rightShoulder.y - 0.26);
    });
    steps = [
      [0, p],
      [0.3, armsUp],
      [0.65, armsHigh],
      [1, armsUp],
    ];
  } else {
    // dance
    const leftGroove = poseAt((s) => {
      s.head = offsetJoint(p, 'head', -0.04, 0.01);
      s.neck = offsetJoint(p, 'neck', -0.03, 0.01);
      s.leftElbow = makeJoint(s.leftShoulder.x - 0.14, s.leftShoulder.y - 0.06);
      s.leftHand = makeJoint(s.leftShoulder.x - 0.2, s.leftShoulder.y - 0.18);
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.1, s.rightShoulder.y + 0.08);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.16, s.rightShoulder.y - 0.02);
      s.leftHip = offsetJoint(p, 'leftHip', 0.03, 0.02);
      s.rightHip = offsetJoint(p, 'rightHip', 0.03, 0.02);
      s.leftKnee = offsetJoint(p, 'leftKnee', -0.04, -0.02);
    });
    const rightGroove = poseAt((s) => {
      s.head = offsetJoint(p, 'head', 0.04, 0.01);
      s.neck = offsetJoint(p, 'neck', 0.03, 0.01);
      s.rightElbow = makeJoint(s.rightShoulder.x + 0.14, s.rightShoulder.y - 0.06);
      s.rightHand = makeJoint(s.rightShoulder.x + 0.2, s.rightShoulder.y - 0.18);
      s.leftElbow = makeJoint(s.leftShoulder.x - 0.1, s.leftShoulder.y + 0.08);
      s.leftHand = makeJoint(s.leftShoulder.x - 0.16, s.leftShoulder.y - 0.02);
      s.leftHip = offsetJoint(p, 'leftHip', -0.03, 0.02);
      s.rightHip = offsetJoint(p, 'rightHip', -0.03, 0.02);
      s.rightKnee = offsetJoint(p, 'rightKnee', 0.04, -0.02);
    });
    steps = [
      [0, p],
      [0.25, leftGroove],
      [0.5, rightGroove],
      [0.75, leftGroove],
      [1, p],
    ];
  }

  let out: StickmanPoseKeyframe[] = [];
  for (const [frac, pose] of steps) {
    out = upsertPoseKeyframe(out, t0 + frac * dur, pose, 'easeInOut', projectDuration);
  }
  return out;
}

export function createDefaultStickmanContent(
  pose: StickmanPose,
  overrides: Partial<StickmanLayerContent> = {},
): StickmanLayerContent {
  return {
    pose: clonePose(pose),
    poseKeyframes: [],
    width: 4.5,
    height: 5.5,
    strokeColor: '#23E2B8',
    strokeWidth: 8,
    jointColor: '#F59E22',
    jointRadius: 8,
    headRadius: 28,
    headFilled: false,
    showJoints: true,
    showLabels: false,
    shadow: true,
    detectionSource: 'mediapipe',
    ...overrides,
  };
}
