import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LAYER_EFFECTS,
  DEFAULT_LIGHTING_CONFIG,
  countProjectKeyframes,
  evaluateCamera,
  evaluateLayer,
  evaluateLayerEffects,
  evaluateLighting,
  getLayerKeyframeTimes,
  getLightingKeyframeTimes,
  hasActiveLayerEffects,
  upsertKeyframe,
} from './animation';
import {
  ANIMATION_ACTIONS,
  CAMERA_MOTION_PRESETS,
  LIGHTING_PRESETS,
  applyAnimationActionToLayer,
  reverseLayerKeyframes,
} from './actions';
import {
  MOTION_PATH_PRESETS,
  createMotionPathPreset,
  reversePath,
  samplePathPointAndTangent,
} from './pathMath';
import { serializeProject, validateProject } from './project';
import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type CameraRig,
  type Layer,
  type LightingConfig,
  type Project,
} from './types';

function makeTestShapeLayer(overrides: Partial<Layer> = {}): Layer {
  return {
    id: 'layer_test_1',
    name: 'Test Shape',
    type: 'shape',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 6,
    transform: { x: 0, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
    keyframes: {},
    content: {
      shape: 'diamond',
      fill: '#23E2B8',
      stroke: '#FFFFFF',
      strokeWidth: 2,
      cornerRadius: 8,
      width: 2.4,
      height: 2.4,
      shadow: false,
    },
    ...overrides,
  } as Layer;
}

function makeBaseCamera(): CameraRig {
  return {
    x: 0,
    y: 0,
    z: 11.2,
    targetX: 0,
    targetY: 0,
    fov: 44,
    keyframes: {},
  };
}

test('evaluateLayerEffects returns neutral defaults and detects active effects', () => {
  const layer = makeTestShapeLayer();
  const fx = evaluateLayerEffects(layer, 0);
  assert.deepEqual(fx, DEFAULT_LAYER_EFFECTS);
  assert.equal(hasActiveLayerEffects(fx), false);

  const modified = makeTestShapeLayer({
    effects: { glow: 42, blur: 5 },
  });
  const evalMod = evaluateLayerEffects(modified, 0);
  assert.equal(evalMod.glow, 42);
  assert.equal(evalMod.blur, 5);
  assert.equal(hasActiveLayerEffects(evalMod), true);
});

test('evaluateLayerEffects interpolates effect keyframes and clamps ranges', () => {
  const layer = makeTestShapeLayer({
    effectKeyframes: {
      blur: [
        { id: 'k1', time: 0, value: 0, easing: 'linear' },
        { id: 'k2', time: 2, value: 12, easing: 'linear' },
      ],
      brightness: [
        { id: 'k3', time: 0, value: 999, easing: 'linear' },
      ],
      hueRotate: [
        { id: 'k4', time: 0, value: -500, easing: 'linear' },
      ],
    },
  });

  const mid = evaluateLayerEffects(layer, 1);
  assert.equal(mid.blur, 6);
  assert.equal(mid.brightness, 200);
  assert.equal(mid.hueRotate, -180);
  assert.deepEqual(getLayerKeyframeTimes(layer), [0, 0, 0, 2]);
});

test('evaluateLighting returns neutral defaults, interpolates keyframes, and clamps', () => {
  const def = evaluateLighting(undefined, 0);
  assert.equal(def.enabled, true);
  assert.equal(def.exposure, 1.0);
  assert.equal(def.keyIntensity, 0);
  assert.equal(def.rimIntensity, 0);
  assert.equal(def.spotlightEnabled, false);
  assert.deepEqual(getLightingKeyframeTimes(undefined), []);

  const lighting: LightingConfig = {
    ...DEFAULT_LIGHTING_CONFIG,
    keyframes: {
      keyIntensity: [
        { id: 'lk1', time: 0, value: 0, easing: 'linear' },
        { id: 'lk2', time: 4, value: 2, easing: 'linear' },
      ],
      exposure: [
        { id: 'lk3', time: 0, value: 0.1, easing: 'linear' },
      ],
    },
  };
  const mid = evaluateLighting(lighting, 2);
  assert.equal(mid.keyIntensity, 1);
  assert.equal(mid.exposure, 0.4);
  assert.deepEqual(getLightingKeyframeTimes(lighting), [0, 0, 4]);
});

test('evaluateCamera handles targetZ, roll, and deterministic handheld shake', () => {
  const steady = makeBaseCamera();
  const res0 = evaluateCamera(steady, 1.25);
  assert.equal(res0.targetZ, 0);
  assert.equal(res0.roll, 0);
  assert.equal(res0.shake, 0);
  assert.equal(res0.x, 0);
  assert.equal(res0.y, 0);

  const tilted: CameraRig = {
    ...steady,
    targetZ: 2.5,
    roll: -12,
    shake: 40,
  };
  const a1 = evaluateCamera(tilted, 1.5);
  const a2 = evaluateCamera(tilted, 1.5);
  const b = evaluateCamera(tilted, 2.3);
  assert.equal(a1.targetZ, 2.5);
  assert.deepEqual(a1, a2, 'shake must be deterministic for the same timestamp');
  assert.notEqual(a1.x, b.x);
  assert.notEqual(a1.roll, b.roll);

  // Clamping check
  const extreme: CameraRig = { ...steady, targetZ: 99, roll: 500, shake: 250 };
  const c = evaluateCamera(extreme, 0);
  assert.equal(c.targetZ, 8);
  assert.equal(c.shake, 100);
});

test('motion path math supports presets, endpoints, tangent angle, and reversePath', () => {
  assert.equal(MOTION_PATH_PRESETS.length, 6);
  for (const preset of MOTION_PATH_PRESETS) {
    const path = createMotionPathPreset(preset.id);
    assert.ok(path.points.length >= 2, `preset ${preset.id} has at least 2 points`);
    const start = samplePathPointAndTangent(path, 0);
    const mid = samplePathPointAndTangent(path, 0.5);
    const end = samplePathPointAndTangent(path, 1);
    assert.ok(Number.isFinite(start.x) && Number.isFinite(start.y));
    assert.ok(Number.isFinite(mid.angleDeg));
    assert.ok(Number.isFinite(end.x) && Number.isFinite(end.y));
    if (!path.closed) {
      const lastPt = path.points[path.points.length - 1];
      assert.ok(Math.abs(start.x - path.points[0].x) < 0.01);
      assert.ok(Math.abs(end.x - lastPt.x) < 0.01);
    }
  }

  const diag = createMotionPathPreset('diagonal');
  const rev = reversePath(diag);
  assert.equal(rev.points[0].x, diag.points[diag.points.length - 1].x);
  assert.equal(rev.points[0].y, diag.points[diag.points.length - 1].y);
});

test('evaluateLayer follows motionPath across once, loop, pingpong, and autoOrient', () => {
  const path = createMotionPathPreset('diagonal'); // (-4.2,-2) -> (4.2,2)
  const baseLayer = makeTestShapeLayer({
    motionPath: {
      enabled: true,
      showPath: true,
      path,
      progress: 0,
      autoOrient: true,
      orientOffset: 10,
      loopMode: 'once',
      speed: 1,
      keyframes: {
        progress: [
          { id: 'mp1', time: 0, value: 0, easing: 'linear' },
          { id: 'mp2', time: 2, value: 200, easing: 'linear' },
        ],
      },
    },
  });

  // once clamps at 100%
  const onceEnd = evaluateLayer(baseLayer, 2);
  assert.ok(Math.abs(onceEnd.transform.x - 4.2) < 0.05);
  assert.ok(onceEnd.transform.rotation !== 0);

  // loop wraps 150% -> 50%
  const loopLayer: Layer = {
    ...baseLayer,
    motionPath: { ...baseLayer.motionPath!, loopMode: 'loop' },
  };
  const loopMid = evaluateLayer(loopLayer, 1.5);
  assert.ok(Math.abs(loopMid.transform.x) < 0.25);

  // pingpong bounces 150% -> 50% and 200% -> 0%
  const pingLayer: Layer = {
    ...baseLayer,
    motionPath: { ...baseLayer.motionPath!, loopMode: 'pingpong' },
  };
  const pingEnd = evaluateLayer(pingLayer, 2);
  assert.ok(Math.abs(pingEnd.transform.x - -4.2) < 0.05);
});

test('applyAnimationActionToLayer creates keyframes for entrance/emphasis/exit actions and reverses', () => {
  assert.ok(ANIMATION_ACTIONS.length >= 20);
  const layer = makeTestShapeLayer();

  for (const id of ['popIn', 'blurReveal', 'glowPulse', 'spin360', 'fadeOut', 'blurExit']) {
    const updated = applyAnimationActionToLayer(layer, {
      actionId: id,
      startTime: 0.5,
      duration: 1.5,
      projectDuration: 6,
      intensity: 1,
      easing: 'easeInOut',
    });
    const times = getLayerKeyframeTimes(updated);
    assert.ok(times.length >= 2, `action ${id} should create at least 2 keyframes`);
  }

  const fade = applyAnimationActionToLayer(layer, {
    actionId: 'fadeOut',
    startTime: 0,
    duration: 2,
    projectDuration: 6,
    intensity: 1,
    easing: 'linear',
  });
  const reversed = reverseLayerKeyframes(fade);
  assert.equal(reversed.keyframes.opacity?.[0].time, 4);
  assert.equal(reversed.keyframes.opacity?.[1].time, 6);
});

test('camera and lighting presets are valid and populate expected values', () => {
  assert.equal(LIGHTING_PRESETS.length, 6);
  assert.equal(CAMERA_MOTION_PRESETS.length, 6);
  const cam = CAMERA_MOTION_PRESETS.find((p) => p.id === 'dutchTilt')!.apply(makeBaseCamera(), 6);
  assert.equal(cam.keyframes.roll?.length, 2);
  assert.equal(cam.keyframes.fov?.length, 2);

  const handheld = CAMERA_MOTION_PRESETS.find((p) => p.id === 'handheld')!.apply(makeBaseCamera(), 6);
  assert.ok((handheld.shake ?? 0) > 0);
});

test('validateProject preserves background, camera, and lighting fields and countProjectKeyframes totals all', () => {
  const project: Project = {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'proj_test',
    name: 'Test Project',
    createdAt: 1000,
    updatedAt: 2000,
    aspectRatio: '16:9',
    duration: 8,
    fps: 30,
    background: {
      type: 'radial',
      colorA: '#2D3A8C',
      colorB: '#0B1026',
      colorC: '#23E2B8',
      angle: 135,
      imageFit: 'cover',
      imageOpacity: 80,
      imageBlur: 4,
      overlayColor: '#000000',
      overlayOpacity: 25,
      vignette: 22,
    },
    camera: {
      ...makeBaseCamera(),
      targetZ: 1.5,
      roll: 5,
      shake: 12,
      keyframes: {
        z: upsertKeyframe([], 0, 11, 'linear', 8),
      },
    },
    lighting: {
      ...DEFAULT_LIGHTING_CONFIG,
      preset: 'dramatic',
      keyIntensity: 0.85,
      keyframes: {
        keyIntensity: upsertKeyframe([], 0, 0.85, 'linear', 8),
      },
    },
    layers: [
      makeTestShapeLayer({
        effectKeyframes: {
          glow: upsertKeyframe([], 0, 50, 'linear', 8),
        },
        motionPath: {
          enabled: true,
          showPath: true,
          path: createMotionPathPreset('arc'),
          progress: 0,
          autoOrient: false,
          orientOffset: 0,
          loopMode: 'once',
          speed: 1,
          keyframes: {
            progress: upsertKeyframe([], 0, 0, 'linear', 8),
          },
        },
      }),
    ],
    assets: [],
  };

  assert.equal(countProjectKeyframes(project), 4);

  const raw = JSON.parse(serializeProject(project));
  const res = validateProject(raw);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.project.background.type, 'radial');
    assert.equal(res.project.background.vignette, 22);
    assert.equal(res.project.background.colorC, '#23E2B8');
    assert.equal(res.project.camera.targetZ, 1.5);
    assert.equal(res.project.camera.roll, 5);
    assert.equal(res.project.camera.shake, 12);
    assert.equal(res.project.lighting?.preset, 'dramatic');
  }
});
