import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { evaluateEffectiveBackground, evaluateEffectiveCamera } from './animation';
import { resolveCreationWindowForSelection } from './director';
import { createBlankProject, createShapeLayer, createTextLayer } from './samples';
import { computeRangeVisualSignature, getRepresentativeTimeForRange } from './thumbnails';

describe('Timeline thumbnails & scene/shot isolation', () => {
  it('avoids zero-opacity fade-in frames when picking representative sample time', () => {
    const project = createBlankProject({ name: 'Fade Test', aspectRatio: '16:9', duration: 6 });
    const title = createTextLayer({
      name: 'Intro Title',
      inPoint: 0,
      outPoint: 6,
      keyframes: {
        opacity: [
          { id: 'kf1', time: 0, value: 0, easing: 'linear' },
          { id: 'kf2', time: 1.5, value: 100, easing: 'linear' },
        ],
      },
    });
    project.layers = [title];

    const rep = getRepresentativeTimeForRange(project, 0, 6);
    assert.ok(rep >= 1.5, `expected representative time >= 1.5s, got ${rep}`);
    assert.ok(rep < 6, `expected representative time < 6s, got ${rep}`);
  });

  it('isolates range visual signatures between scenes and shots', () => {
    const project = createBlankProject({ name: 'Multi Scene', aspectRatio: '16:9', duration: 10 });
    project.scenes = [
      { id: 'sc_1', name: 'Scene 1', startTime: 0, duration: 5, color: '#F59E22' },
      { id: 'sc_2', name: 'Scene 2', startTime: 5, duration: 5, color: '#23E2B8' },
    ];
    project.shots = [
      { id: 'sh_1', sceneId: 'sc_1', name: 'Shot 1', startTime: 0, duration: 5 },
      { id: 'sh_2', sceneId: 'sc_2', name: 'Shot 2', startTime: 5, duration: 5 },
    ];
    const shape1 = createShapeLayer('roundedRect', { inPoint: 0, outPoint: 5 });
    project.layers = [shape1];

    const sig1Before = computeRangeVisualSignature(project, 0, 5, 2.5);
    const sig2Before = computeRangeVisualSignature(project, 5, 5, 7.5);

    project.scenes[1].backgroundOverride = {
      type: 'solid',
      colorA: '#9A3412',
      colorB: '#9A3412',
      angle: 0,
    };

    const sig1After = computeRangeVisualSignature(project, 0, 5, 2.5);
    const sig2After = computeRangeVisualSignature(project, 5, 5, 7.5);

    assert.equal(sig1After, sig1Before);
    assert.notEqual(sig2After, sig2Before);
  });

  it('resolves shot -> scene -> project background override precedence and exact cut boundaries', () => {
    const project = createBlankProject({ name: 'Overrides', aspectRatio: '16:9', duration: 10 });
    project.background = { type: 'solid', colorA: '#111111', colorB: '#111111', angle: 0 };
    project.scenes = [
      {
        id: 'sc_1',
        name: 'Scene 1',
        startTime: 0,
        duration: 5,
        backgroundOverride: { type: 'solid', colorA: '#222222', colorB: '#222222', angle: 0 },
      },
      {
        id: 'sc_2',
        name: 'Scene 2',
        startTime: 5,
        duration: 5,
        backgroundOverride: { type: 'solid', colorA: '#333333', colorB: '#333333', angle: 0 },
      },
    ];
    project.shots = [
      {
        id: 'sh_1',
        sceneId: 'sc_1',
        name: 'Shot 1',
        startTime: 0,
        duration: 5,
        cameraOverride: { x: 2, zoom: 120 },
      },
      {
        id: 'sh_2',
        sceneId: 'sc_2',
        name: 'Shot 2',
        startTime: 5,
        duration: 5,
        backgroundOverride: { type: 'solid', colorA: '#444444', colorB: '#444444', angle: 0 },
        cameraOverride: { x: -3, zoom: 90 },
      },
    ];

    assert.equal(evaluateEffectiveBackground(project, 2.5).colorA, '#222222');
    assert.equal(evaluateEffectiveBackground(project, 5.0).colorA, '#444444');
    assert.equal(evaluateEffectiveCamera(project, 2.5).x, 2);
    assert.equal(evaluateEffectiveCamera(project, 5.0).x, -3);
  });

  it('scopes newly created layers to active scene/shot in multi-scene projects', () => {
    const scenes = [
      { id: 'sc_1', name: 'Scene 1', startTime: 0, duration: 4 },
      { id: 'sc_2', name: 'Scene 2', startTime: 4, duration: 6 },
    ];
    const shots = [
      { id: 'sh_1', sceneId: 'sc_1', name: 'Shot 1', startTime: 0, duration: 4 },
      { id: 'sh_2', sceneId: 'sc_2', name: 'Shot 2', startTime: 4, duration: 3 },
      { id: 'sh_3', sceneId: 'sc_2', name: 'Shot 3', startTime: 7, duration: 3 },
    ];

    const shotWin = resolveCreationWindowForSelection({
      projectDuration: 10,
      scenes,
      shots,
      activeSceneId: 'sc_2',
      activeShotId: 'sh_2',
      activeSelectionScope: 'shot',
    });
    assert.equal(shotWin.inPoint, 4);
    assert.equal(shotWin.outPoint, 7);
    assert.equal(shotWin.scopeKind, 'shot');

    const sceneWin = resolveCreationWindowForSelection({
      projectDuration: 10,
      scenes,
      shots,
      activeSceneId: 'sc_2',
      activeShotId: 'sh_2',
      activeSelectionScope: 'scene',
    });
    assert.equal(sceneWin.inPoint, 4);
    assert.equal(sceneWin.outPoint, 10);
    assert.equal(sceneWin.scopeKind, 'scene');

    const singleWin = resolveCreationWindowForSelection({
      projectDuration: 10,
      scenes: [scenes[0]],
      shots: [shots[0]],
      activeSceneId: 'sc_1',
      activeShotId: 'sh_1',
      activeSelectionScope: 'shot',
    });
    assert.equal(singleWin.inPoint, 0);
    assert.equal(singleWin.outPoint, 10);
    assert.equal(singleWin.scopeKind, 'project');
  });
});
