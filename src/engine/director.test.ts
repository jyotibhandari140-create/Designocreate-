import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateEffectiveCamera,
  evaluateLayerHierarchy,
  focalLengthMmToFov,
  fovToFocalLengthMm,
} from './animation';
import {
  applyVisualStylePresetToProject,
  createScene,
  createScriptEntry,
  createShot,
  deleteScene,
  deleteShot,
  DIRECTOR_WORKFLOW_STEPS,
  duplicateScene,
  duplicateShot,
  ensureProjectDirectorData,
  reorderScenes,
  reorderShots,
  syncScriptToCaptions,
  updateShot,
} from './director';
import { createBlankProject, createShapeLayer } from './samples';

test('Scene and Shot CRUD maintain valid sequential timelines and preview/export duration sync', () => {
  const project = createBlankProject({ name: 'Director Story', aspectRatio: '16:9', duration: 6 });
  const init = ensureProjectDirectorData(project);
  assert.equal(init.scenes.length, 1);
  assert.equal(init.shots.length, 1);
  assert.equal(DIRECTOR_WORKFLOW_STEPS.length, 15);

  const s2 = createScene(init.scenes, init.shots, { name: 'Scene 2 — Climax', duration: 4 });
  assert.equal(s2.scenes.length, 2);
  assert.equal(s2.scenes[1].startTime, 6);
  assert.equal(s2.totalDuration, 10);

  const sh2 = createShot(s2.scenes, s2.shots, s2.createdScene.id, {
    name: 'Tight Close-up',
    duration: 2.5,
    cameraOverride: { fov: 28, z: 7.2 },
  });
  assert.equal(sh2.shots.length, 3);
  assert.equal(sh2.createdShot.cameraOverride?.fov, 28);

  const dupShot = duplicateShot(sh2.scenes, sh2.shots, sh2.createdShot.id);
  assert.equal(dupShot.shots.length, 4);

  const updShot = updateShot(dupShot.scenes, dupShot.shots, sh2.createdShot.id, { name: 'Hero Macro' });
  assert.ok(updShot.shots.some((s) => s.name === 'Hero Macro'));

  const reorderedShots = reorderShots(updShot.scenes, updShot.shots, sh2.createdShot.id, 1);
  assert.equal(reorderedShots.length, updShot.shots.length);

  const dupScene = duplicateScene(updShot.scenes, reorderedShots, s2.createdScene.id);
  assert.equal(dupScene.scenes.length, 3);

  const reorderedScenes = reorderScenes(dupScene.scenes, dupScene.shots, dupScene.duplicatedScene!.id, 0);
  assert.equal(reorderedScenes.scenes[0].startTime, 0);

  const delSh = deleteShot(reorderedScenes.scenes, reorderedScenes.shots, sh2.createdShot.id);
  assert.equal(delSh.removed, true);

  const delSc = deleteScene(delSh.scenes, delSh.shots, s2.createdScene.id);
  assert.equal(delSc.removed, true);
});

test('Script lines sync accurately to captions and Style presets apply real stage & lighting settings', () => {
  const project = createBlankProject({ name: 'Script Test', aspectRatio: '16:9', duration: 8 });
  const lines = createScriptEntry([], {
    speaker: 'Host',
    text: 'Welcome to the 2.5D motion stage.',
    startTime: 0.5,
    endTime: 3.5,
    role: 'voice',
  });
  const captions = syncScriptToCaptions(lines, project.captions);
  assert.equal(captions.enabled, true);
  assert.equal(captions.blocks.length, 1);
  assert.equal(captions.blocks[0].text, 'Welcome to the 2.5D motion stage.');

  const styled = applyVisualStylePresetToProject(project, 'style-golden-documentary');
  assert.equal(styled.lighting?.preset, 'warmSunset');
  assert.equal(styled.world?.depthFog, 18);
});

test('Parent-child hierarchy transforms, focal length conversion, and shot camera overrides work accurately', () => {
  const parent = createShapeLayer('rect', {
    name: 'Parent Rig',
    inPoint: 0,
    outPoint: 6,
    transform: {
      x: 2,
      y: 1,
      z: 0.5,
      scale: 150,
      rotation: 90,
      opacity: 80,
    },
  });
  parent.rotationX = 10;

  const child = createShapeLayer('ellipse', {
    name: 'Child Badge',
    inPoint: 0,
    outPoint: 6,
    transform: {
      x: 1,
      y: 0,
      z: 0.25,
      scale: 50,
      rotation: 15,
      opacity: 50,
    },
  });
  child.parentId = parent.id;
  child.rotationY = -20;

  const evaluated = evaluateLayerHierarchy(child, [parent, child], 2);
  // Child (1, 0) rotated 90 deg and scaled 1.5 around parent (2, 1) -> (2, 2.5)
  assert.ok(Math.abs(evaluated.transform.x - 2) < 1e-3);
  assert.ok(Math.abs(evaluated.transform.y - 2.5) < 1e-3);
  assert.equal(evaluated.transform.z, 0.75);
  assert.equal(evaluated.transform.scale, 75);
  assert.equal(evaluated.transform.rotation, 105);
  assert.equal(evaluated.transform.opacity, 40);
  assert.equal(evaluated.rotationX, 10);
  assert.equal(evaluated.rotationY, -20);
  assert.equal(evaluated.visibleAtTime, true);

  // Focal length <-> FOV conversion symmetry
  const fov = focalLengthMmToFov(35);
  const backMm = fovToFocalLengthMm(fov);
  assert.ok(Math.abs(backMm - 35) < 0.5);

  // Shot camera override during active shot window
  const proj = createBlankProject({ name: 'Cam Shot', aspectRatio: '16:9', duration: 8 });
  proj.shots = [
    {
      id: 'sh1',
      sceneId: 'scene_1',
      name: 'Shot 1',
      startTime: 0,
      duration: 3,
      cameraOverride: { fov: 32, rotY: 12 },
    },
    {
      id: 'sh2',
      sceneId: 'scene_1',
      name: 'Shot 2',
      startTime: 3,
      duration: 5,
      cameraOverride: { fov: 65 },
    },
  ];
  const camAt1 = evaluateEffectiveCamera(proj, 1.5);
  const camAt4 = evaluateEffectiveCamera(proj, 4.5);
  assert.equal(camAt1.fov, 32);
  assert.equal(camAt1.rotY, 12);
  assert.equal(camAt4.fov, 65);
});
