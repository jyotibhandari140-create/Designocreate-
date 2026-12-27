import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LAYER_EFFECTS,
  DEFAULT_LIGHTING_CONFIG,
  evaluateCamera,
  evaluateLayerEffects,
  evaluateLighting,
  hasActiveLayerEffects,
} from './animation';
import { applyAnimationActionToLayer } from './actions';
import { CAMERA_MOVES, applyCameraMove, clearCameraMoveOnly } from './cameraMoves';
import { serializeProject, validateProject } from './project';
import {
  PROJECT_FILE_FORMAT,
  PROJECT_SCHEMA_VERSION,
  type CameraRig,
  type Layer,
  type Project,
} from './types';

function makeLayer(overrides: Partial<Layer> = {}): Layer {
  return {
    id: 'layer_v12_1',
    name: 'Hero Element',
    type: 'shape',
    visible: true,
    locked: false,
    inPoint: 0,
    outPoint: 6,
    transform: { x: 0, y: 0, z: 0, scale: 100, rotation: 0, opacity: 100 },
    keyframes: {},
    content: {
      shape: 'roundedRect',
      fill: '#23E2B8',
      stroke: '#FFFFFF',
      strokeWidth: 2,
      cornerRadius: 10,
      width: 3,
      height: 2,
      shadow: false,
    },
    ...overrides,
  } as Layer;
}

function makeCam(overrides: Partial<CameraRig> = {}): CameraRig {
  return {
    x: 0,
    y: 0,
    z: 10.6,
    rotX: 0,
    rotY: 0,
    targetX: 0,
    targetY: 0,
    targetZ: 0,
    fov: 45,
    zoom: 100,
    perspective: 100,
    focusDistance: 10.6,
    focusBlur: 0,
    roll: 0,
    shake: 0,
    keyframes: {},
    ...overrides,
  };
}

test('advanced layer effects evaluate defaults, clamp bounds, and animate keyframes', () => {
  const base = makeLayer();
  const defFx = evaluateLayerEffects(base, 0);
  assert.deepEqual(defFx, DEFAULT_LAYER_EFFECTS);
  assert.equal(hasActiveLayerEffects(defFx), false);

  const animated = makeLayer({
    effects: {
      motionBlur: 25,
      filmGrain: 40,
      chromaticAberration: 30,
      distortion: 50,
      distortionType: 'ripple',
      distortionScale: 12,
    },
    effectKeyframes: {
      motionBlur: [
        { id: 'mb1', time: 0, value: 0, easing: 'linear' },
        { id: 'mb2', time: 2, value: 80, easing: 'linear' },
      ],
      filmGrain: [
        { id: 'fg1', time: 0, value: 10, easing: 'linear' },
        { id: 'fg2', time: 2, value: 150, easing: 'linear' },
      ],
      chromaticAberration: [
        { id: 'ca1', time: 0, value: 20, easing: 'linear' },
        { id: 'ca2', time: 2, value: 60, easing: 'linear' },
      ],
      distortion: [
        { id: 'dt1', time: 0, value: 0, easing: 'linear' },
        { id: 'dt2', time: 2, value: 90, easing: 'linear' },
      ],
      exposure: [
        { id: 'ex1', time: 0, value: -50, easing: 'linear' },
        { id: 'ex2', time: 2, value: 50, easing: 'linear' },
      ],
    },
  });

  const mid = evaluateLayerEffects(animated, 1);
  assert.equal(mid.motionBlur, 40);
  assert.equal(mid.filmGrain, 80);
  assert.equal(mid.chromaticAberration, 40);
  assert.equal(mid.distortion, 45);
  assert.equal(mid.exposure, 0);
  assert.equal(mid.distortionType, 'ripple');
  assert.equal(mid.distortionScale, 12);
  assert.equal(hasActiveLayerEffects(mid), true);

  const clampedEnd = evaluateLayerEffects(animated, 2);
  assert.equal(clampedEnd.filmGrain, 100);
});

test('all 20 camera moves exist with exact requested names and generate real 3D trajectories', () => {
  assert.equal(CAMERA_MOVES.length, 20);
  const expectedNames = [
    'None (Still)',
    'Dolly Zoom',
    'Wide',
    'Medium',
    'Close-up',
    'Layer Stack',
    'Layer Stack from Below',
    'Layer Drift',
    'Scroll Up, Leaving',
    'Scroll Up, Arriving',
    'Scroll Down, Leaving',
    'Scroll Down, Arriving',
    'Scroll a Page, Then Push In',
    'Scroll Down and Push In',
    'Creep and Drift',
    'Breathing Idle',
    'Handheld Documentary',
    'Slow Roll',
    'Shake with a Slow Push',
    'Parallax Orbit',
  ];
  assert.deepEqual(
    CAMERA_MOVES.map((m) => m.label),
    expectedNames,
  );

  for (const def of CAMERA_MOVES) {
    const cam = applyCameraMove(makeCam(), def.id, 6, { intensity: 1.1, speed: 1 });
    assert.equal(cam.cameraMove?.moveId, def.id);
    const s0 = evaluateCamera(cam, 0);
    const sMid = evaluateCamera(cam, 3);
    const s1 = evaluateCamera(cam, 6);
    assert.ok(Number.isFinite(s0.x) && Number.isFinite(s0.z) && Number.isFinite(s0.fov));
    assert.ok(Number.isFinite(sMid.x) && Number.isFinite(sMid.z) && Number.isFinite(sMid.fov));
    assert.ok(Number.isFinite(s1.x) && Number.isFinite(s1.z) && Number.isFinite(s1.fov));
    if (def.id !== 'none') {
      assert.ok(
        (cam.cameraMove?.affectedProps?.length ?? 0) >= 1,
        `Move ${def.id} must affect camera tracks`,
      );
    }
  }
});

test('Dolly Zoom inversely coordinates Z distance and FOV while Parallax Orbit arcs around target in 3D', () => {
  const dolly = applyCameraMove(makeCam({ z: 10.6, fov: 45 }), 'dollyZoom', 6, { direction: 'in' });
  const d0 = evaluateCamera(dolly, 0);
  const d1 = evaluateCamera(dolly, 6);
  assert.ok(d1.z < d0.z, 'Dolly zoom in moves camera closer');
  assert.ok(d1.fov > d0.fov, 'Dolly zoom in widens FOV to compensate framing');

  const orbit = applyCameraMove(makeCam({ x: 0, z: 10.6, targetX: 0, targetZ: 0 }), 'parallaxOrbit', 6);
  const o0 = evaluateCamera(orbit, 0);
  const oMid = evaluateCamera(orbit, 3);
  const o1 = evaluateCamera(orbit, 6);
  assert.ok(o0.x < 0 && o1.x > 0, 'Parallax Orbit sweeps across X horizontally');
  assert.ok(oMid.z > o0.z || oMid.y > o0.y, 'Parallax Orbit changes 3D radial/vertical coordinates');
  assert.equal(o0.targetX, 0);
});

test('None (Still) disables ONLY the active camera move and preserves manual framing settings', () => {
  const baseCam = makeCam({ zoom: 135, focusDistance: 8.5, focusBlur: 32, perspective: 120 });
  const withMove = applyCameraMove(baseCam, 'slowRoll', 6, { intensity: 1.2 });
  assert.ok((withMove.keyframes.roll?.length ?? 0) > 0);
  assert.ok((withMove.keyframes.z?.length ?? 0) > 0);

  const cleared = clearCameraMoveOnly(withMove);
  assert.equal(cleared.cameraMove?.moveId, 'none');
  assert.equal(cleared.keyframes.roll, undefined);
  assert.equal(cleared.keyframes.z, undefined);
  assert.equal(cleared.zoom, 135);
  assert.equal(cleared.focusDistance, 8.5);
  assert.equal(cleared.focusBlur, 32);
  assert.equal(cleared.perspective, 120);
});

test('evaluateCamera and validateProject preserve rotX, rotY, zoom, perspective, focusDistance, focusBlur, cameraMove', () => {
  const cam = makeCam({
    rotX: 12,
    rotY: -18,
    zoom: 160,
    perspective: 140,
    focusDistance: 9.2,
    focusBlur: 45,
    cameraMove: {
      moveId: 'layerDrift',
      direction: 'right',
      intensity: 1,
      speed: 1,
      startTime: 0,
      endTime: 6,
      affectedProps: ['x', 'y'],
    },
  });
  const evalC = evaluateCamera(cam, 1);
  assert.equal(evalC.rotX, 12);
  assert.equal(evalC.rotY, -18);
  assert.equal(evalC.zoom, 160);
  assert.equal(evalC.perspective, 140);
  assert.equal(evalC.focusDistance, 9.2);
  assert.equal(evalC.focusBlur, 45);

  const proj: Project = {
    format: PROJECT_FILE_FORMAT,
    schemaVersion: PROJECT_SCHEMA_VERSION,
    id: 'p_v12',
    name: 'V12 Test',
    createdAt: 1,
    updatedAt: 2,
    aspectRatio: '16:9',
    duration: 6,
    fps: 30,
    background: { type: 'solid', colorA: '#071126', colorB: '#071126', angle: 0 },
    camera: cam,
    lighting: {
      ...DEFAULT_LIGHTING_CONFIG,
      shadowEnabled: true,
      shadowIntensity: 70,
      shadowBlur: 40,
      shadowDistance: 55,
      keyPosX: 6,
      keyPosY: 4,
      keyPosZ: 12,
      useKeyPosition: true,
    },
    layers: [],
    assets: [],
  };
  const roundtrip = validateProject(JSON.parse(serializeProject(proj)));
  assert.equal(roundtrip.ok, true);
  if (roundtrip.ok) {
    assert.equal(roundtrip.project.camera.rotX, 12);
    assert.equal(roundtrip.project.camera.rotY, -18);
    assert.equal(roundtrip.project.camera.zoom, 160);
    assert.equal(roundtrip.project.camera.perspective, 140);
    assert.equal(roundtrip.project.camera.focusDistance, 9.2);
    assert.equal(roundtrip.project.camera.focusBlur, 45);
    assert.equal(roundtrip.project.camera.cameraMove?.moveId, 'layerDrift');
    assert.equal(roundtrip.project.lighting?.shadowEnabled, true);
    assert.equal(roundtrip.project.lighting?.shadowIntensity, 70);
  }
});

test('evaluateLighting evaluates shadow intensity, angles, and positions', () => {
  const lit = evaluateLighting(
    {
      ...DEFAULT_LIGHTING_CONFIG,
      shadowEnabled: true,
      keyframes: {
        shadowIntensity: [
          { id: 'sh1', time: 0, value: 20, easing: 'linear' },
          { id: 'sh2', time: 4, value: 80, easing: 'linear' },
        ],
        keyAngleX: [
          { id: 'kx1', time: 0, value: -40, easing: 'linear' },
          { id: 'kx2', time: 4, value: 40, easing: 'linear' },
        ],
      },
    },
    2,
  );
  assert.equal(lit.shadowEnabled, true);
  assert.equal(lit.shadowIntensity, 50);
  assert.equal(lit.keyAngleX, 0);
});

test('applyAnimationActionToLayer supports optional motionBlur trail keyframes', () => {
  const base = makeLayer();
  const res = applyAnimationActionToLayer(base, {
    actionId: 'slideLeft',
    startTime: 0,
    duration: 1.0,
    projectDuration: 6,
    intensity: 1,
    easing: 'easeInOut',
    motionBlur: true,
  });
  assert.ok((res.effectKeyframes?.motionBlur?.length ?? 0) >= 2);
});

test('Camera Moves speed scales timing (>1) and travel distance (<1) accurately', () => {
  const base = makeCam({ z: 10.6, fov: 45 });
  const fast = applyCameraMove(base, 'dollyZoom', 6, { direction: 'in', intensity: 1, speed: 2 });
  const normal = applyCameraMove(base, 'dollyZoom', 6, { direction: 'in', intensity: 1, speed: 1 });
  const slow = applyCameraMove(base, 'dollyZoom', 6, { direction: 'in', intensity: 1, speed: 0.5 });

  assert.equal(fast.cameraMove?.endTime, 3);
  assert.equal(normal.cameraMove?.endTime, 6);
  assert.equal(slow.cameraMove?.endTime, 6);

  const normalTravel = Math.abs(evaluateCamera(normal, 6).z - evaluateCamera(normal, 0).z);
  const slowTravel = Math.abs(evaluateCamera(slow, 6).z - evaluateCamera(slow, 0).z);
  assert.ok(slowTravel < normalTravel * 0.65, `Slow travel (${slowTravel}) should be less than normal (${normalTravel})`);
});

test('clearCameraMoveOnly restores pre-existing manual camera keyframes even across multiple moves', () => {
  const base = makeCam({
    z: 10.6,
    keyframes: {
      z: [
        { id: 'mz1', time: 0, value: 12, easing: 'linear' },
        { id: 'mz2', time: 6, value: 8, easing: 'linear' },
      ],
      fov: [
        { id: 'mf1', time: 0, value: 42, easing: 'linear' },
      ],
    },
  });
  const m1 = applyCameraMove(base, 'dollyZoom', 6, { direction: 'in' });
  const m2 = applyCameraMove(m1, 'slowRoll', 6, { direction: 'left' });
  const cleared = clearCameraMoveOnly(m2);

  assert.equal(cleared.cameraMove?.moveId, 'none');
  assert.deepEqual(
    cleared.keyframes.z?.map((k) => [k.time, k.value]),
    [
      [0, 12],
      [6, 8],
    ],
  );
  assert.deepEqual(
    cleared.keyframes.fov?.map((k) => [k.time, k.value]),
    [[0, 42]],
  );
  assert.equal(cleared.keyframes.roll, undefined);
});

test('Dolly Zoom and Parallax Orbit interpolate smoothly without segment stop-start pulsing and respect targetZ', () => {
  const base = makeCam({ z: 12, targetZ: 2, fov: 45 });
  const dz = applyCameraMove(base, 'dollyZoom', 6, { direction: 'in', intensity: 1, speed: 1 });
  const dzSteps: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i * 0.5;
    dzSteps.push(Math.abs(evaluateCamera(dz, t + 0.5).z - evaluateCamera(dz, t).z));
  }
  for (let i = 1; i < 6; i++) {
    assert.ok(dzSteps[i] >= dzSteps[i - 1] - 0.001, `Dolly Zoom must smoothly accelerate in first half (${dzSteps.join(', ')})`);
  }
  for (let i = 6; i < dzSteps.length; i++) {
    assert.ok(dzSteps[i] <= dzSteps[i - 1] + 0.001, `Dolly Zoom must smoothly decelerate in second half (${dzSteps.join(', ')})`);
  }

  const ratios = [0, 1.5, 3, 4.5, 6].map((t) => {
    const c = evaluateCamera(dz, t);
    return Math.tan((c.fov * Math.PI) / 360) * (c.z - c.targetZ);
  });
  for (const r of ratios) {
    assert.ok(Math.abs(r - ratios[0]) < 0.25, `Dolly Zoom framing at targetZ should remain constant (${r} vs ${ratios[0]})`);
  }

  const po = applyCameraMove(makeCam({ x: 0, z: 10.6, targetX: 0, targetZ: 0 }), 'parallaxOrbit', 6, {
    direction: 'right',
  });
  const poSteps: number[] = [];
  for (let i = 0; i < 12; i++) {
    const t = i * 0.5;
    poSteps.push(evaluateCamera(po, t + 0.5).x - evaluateCamera(po, t).x);
  }
  assert.ok(poSteps.every((d) => d > 0), 'Parallax Orbit right moves monotonically +X');
  for (let i = 1; i < 6; i++) {
    assert.ok(poSteps[i] >= poSteps[i - 1] - 0.001, `Parallax Orbit must smoothly accelerate in first half (${poSteps.join(', ')})`);
  }
  for (let i = 6; i < poSteps.length; i++) {
    assert.ok(poSteps[i] <= poSteps[i - 1] + 0.001, `Parallax Orbit must smoothly decelerate in second half (${poSteps.join(', ')})`);
  }
});

test('directional Camera Moves produce distinct trajectories for supported directions', () => {
  const base = makeCam({ x: 0, y: 0, z: 10.6, fov: 45 });
  const lsIn = evaluateCamera(applyCameraMove(base, 'layerStack', 6, { direction: 'in' }), 0);
  const lsOut = evaluateCamera(applyCameraMove(base, 'layerStack', 6, { direction: 'out' }), 0);
  assert.ok(lsIn.z > lsOut.z, 'layerStack in starts farther than out');

  const lsbUp = evaluateCamera(applyCameraMove(base, 'layerStackBelow', 6, { direction: 'up' }), 0);
  const lsbDown = evaluateCamera(applyCameraMove(base, 'layerStackBelow', 6, { direction: 'down' }), 0);
  assert.ok(lsbUp.y < lsbDown.y, 'layerStackBelow up starts lower than down');

  const ldRight = evaluateCamera(applyCameraMove(base, 'layerDrift', 6, { direction: 'right' }), 0);
  const ldUp = evaluateCamera(applyCameraMove(base, 'layerDrift', 6, { direction: 'up' }), 0);
  assert.ok(ldRight.x < ldUp.x, 'layerDrift right sweeps X differently from vertical up');
  assert.ok(ldUp.y < ldRight.y, 'layerDrift up starts lower on Y than horizontal right');

  const cdLeft = evaluateCamera(applyCameraMove(base, 'creepAndDrift', 6, { direction: 'left' }), 0);
  const cdDown = evaluateCamera(applyCameraMove(base, 'creepAndDrift', 6, { direction: 'down' }), 0);
  assert.ok(cdLeft.x !== cdDown.x && cdLeft.y !== cdDown.y);
});

