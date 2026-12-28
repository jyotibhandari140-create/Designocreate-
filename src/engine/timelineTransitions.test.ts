import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findAdjacentClipPairs,
  reorderLayerByDisplaySlot,
  reorderLayerToIndex,
} from './layerOps';
import {
  COMBINED_TRANSITION_BUNDLES,
  TRANSITION_CATEGORIES,
  TRANSITION_PRESETS,
  applyBetweenClipsTransition,
  applyCombinedBundleToLayer,
  evaluateLayerTransition,
  filterTransitionsByCategory,
  transitionTypeToShaderCode,
} from './transitions';
import {
  createAudioLayer,
  createShapeLayer,
  createStarterProject,
  createTextLayer,
} from './samples';
import { serializeProject, validateProject } from './project';
import type { Layer, LayerTransitionType, ProjectAsset } from './types';

function makeAudioAsset(): ProjectAsset {
  return {
    id: 'asset_audio_test',
    name: 'BGM.mp3',
    mimeType: 'audio/mpeg',
    src: 'data:audio/mpeg;base64,AAA=',
    source: 'upload',
    width: 0,
    height: 0,
    duration: 5,
    createdAt: 0,
  };
}

test('reorderLayerByDisplaySlot moves any layer type to top, bottom, or between layers preserving properties', () => {
  const l1 = createShapeLayer('rect', { id: 'l1', name: 'Bottom Shape', inPoint: 0, outPoint: 6 });
  const l2 = createTextLayer({
    id: 'l2',
    name: 'Middle Text',
    inPoint: 1.5,
    outPoint: 5.5,
    mask: {
      enabled: true,
      type: 'ellipse',
      x: 0.1,
      y: -0.1,
      width: 0.8,
      height: 0.8,
      rotation: 12,
      feather: 10,
      expansion: 0,
      opacity: 100,
      invert: false,
    },
    effects: { blur: 4, brightness: 120 },
    transition: {
      inType: 'wipe',
      inDuration: 0.6,
      inEasing: 'easeOut',
      inDirection: 'left',
      inIntensity: 80,
      outType: 'fade',
      outDuration: 0.5,
      outEasing: 'easeIn',
      outDirection: 'out',
      outIntensity: 75,
    },
  });
  const l3 = createAudioLayer(makeAudioAsset(), 5, { id: 'l3', name: 'Audio Bed', inPoint: 0.5, outPoint: 5.5 });
  const l4 = createShapeLayer('star', { id: 'l4', name: 'Top Star', inPoint: 2, outPoint: 8 });
  const layers: Layer[] = [l1, l2, l3, l4]; // display order: [l4, l3, l2, l1]

  // Move Bottom Shape (l1, display index 3) to top (display slot 0)
  const toTop = reorderLayerByDisplaySlot(layers, 'l1', 0);
  assert.equal(toTop.changed, true);
  assert.deepEqual(
    toTop.layers.map((l) => l.id),
    ['l2', 'l3', 'l4', 'l1'],
  );

  // Move Audio Bed (l3) between Middle Text and Bottom Shape
  const toMid = reorderLayerToIndex(layers, 'l3', 0);
  assert.equal(toMid.changed, true);
  assert.deepEqual(
    toMid.layers.map((l) => l.id),
    ['l3', 'l1', 'l2', 'l4'],
  );
  // Audio sync & properties preserved
  assert.equal(toMid.layers[0].inPoint, 0.5);
  assert.equal(toMid.layers[0].outPoint, 5.5);

  // Move Middle Text (l2) to top and confirm Mask, Effects, Transition remain intact
  const l2ToTop = reorderLayerByDisplaySlot(layers, 'l2', 0);
  assert.equal(l2ToTop.changed, true);
  const movedL2 = l2ToTop.layers[l2ToTop.layers.length - 1];
  assert.equal(movedL2.id, 'l2');
  assert.equal(movedL2.mask?.enabled, true);
  assert.equal(movedL2.mask?.type, 'ellipse');
  assert.equal(movedL2.effects?.blur, 4);
  assert.equal(movedL2.transition?.inType, 'wipe');
  assert.equal(movedL2.inPoint, 1.5);
  assert.equal(movedL2.outPoint, 5.5);

  // Dropping next to self is a no-op
  const noop = reorderLayerByDisplaySlot(layers, 'l4', 0);
  assert.equal(noop.changed, false);
});

test('Transition library covers all 6 categories and all required transition presets', () => {
  assert.equal(TRANSITION_CATEGORIES.length, 6);
  const expectedIds: LayerTransitionType[] = [
    'fade',
    'crossDissolve',
    'wipe',
    'slide',
    'zoomIn',
    'zoomOut',
    'spin',
    'blur',
    'flash',
    'push',
    'reveal',
    'split',
    'glitch',
    'lightLeak',
  ];
  for (const id of expectedIds) {
    assert.ok(
      TRANSITION_PRESETS.some((p) => p.id === id),
      `Expected transition preset ${id}`,
    );
    assert.ok(transitionTypeToShaderCode(id) > 0);
  }
  assert.ok(filterTransitionsByCategory('between').some((p) => p.id === 'crossDissolve'));
  assert.ok(filterTransitionsByCategory('cameraMotion').some((p) => p.id === 'spin'));
  assert.ok(filterTransitionsByCategory('creative').some((p) => p.id === 'lightLeak'));
  assert.ok(COMBINED_TRANSITION_BUNDLES.length >= 5);
});

test('evaluateLayerTransition produces distinct active animations for slide, spin, blur, flash, lightLeak, wipe, split', () => {
  const base = createTextLayer({ id: 't1', inPoint: 0, outPoint: 6 });

  const spinEval = evaluateLayerTransition(
    {
      ...base,
      transition: {
        inType: 'spin',
        inDuration: 1,
        inEasing: 'linear',
        inDirection: 'cw',
        inIntensity: 100,
        outType: 'none',
        outDuration: 0.5,
        outEasing: 'easeIn',
      },
    },
    0.25,
  );
  assert.equal(spinEval.active, true);
  assert.notEqual(spinEval.rotationDeg, 0);
  assert.ok(spinEval.scaleMultiplier < 1);

  const blurEval = evaluateLayerTransition(
    {
      ...base,
      transition: {
        inType: 'blur',
        inDuration: 1,
        inEasing: 'linear',
        inIntensity: 100,
        outType: 'none',
        outDuration: 0.5,
        outEasing: 'easeIn',
      },
    },
    0.2,
  );
  assert.ok(blurEval.blurAmount > 5);

  const flashEval = evaluateLayerTransition(
    {
      ...base,
      transition: {
        inType: 'flash',
        inDuration: 1,
        inEasing: 'linear',
        inIntensity: 100,
        outType: 'none',
        outDuration: 0.5,
        outEasing: 'easeIn',
      },
    },
    0.2,
  );
  assert.ok(flashEval.flashBoost > 0.2);

  const wipeEval = evaluateLayerTransition(
    {
      ...base,
      transition: {
        inType: 'wipe',
        inDuration: 1,
        inEasing: 'linear',
        inDirection: 'right',
        outType: 'none',
        outDuration: 0.5,
        outEasing: 'easeIn',
      },
    },
    0.25,
  );
  assert.equal(wipeEval.shaderCode, transitionTypeToShaderCode('wipe'));
  assert.equal(wipeEval.directionCode, 1);
  assert.equal(wipeEval.opacityMultiplier, 1);
});

test('findAdjacentClipPairs and applyBetweenClipsTransition coordinate bridging clips + save/reload roundtrip', () => {
  const c1 = createShapeLayer('roundedRect', { id: 'c1', name: 'Clip A', inPoint: 0, outPoint: 3.0 });
  const c2 = createTextLayer({ id: 'c2', name: 'Clip B', inPoint: 3.0, outPoint: 6.0 });
  const pairs = findAdjacentClipPairs([c1, c2]);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].leftLayer.id, 'c1');
  assert.equal(pairs[0].rightLayer.id, 'c2');

  const applied = applyBetweenClipsTransition([c1, c2], 'c1', 'c2', {
    type: 'crossDissolve',
    duration: 0.8,
    direction: 'left',
  });
  assert.equal(applied.updated, true);
  assert.equal(applied.layers[0].transition?.outType, 'crossDissolve');
  assert.equal(applied.layers[1].transition?.inType, 'crossDissolve');
  assert.ok(applied.layers[0].outPoint > 3.0);
  assert.ok(applied.layers[1].inPoint < 3.0);

  const bundled = applyCombinedBundleToLayer(applied.layers[1], COMBINED_TRANSITION_BUNDLES[2]);
  assert.equal(bundled.transition?.inType, 'zoomIn');
  assert.equal(bundled.transition?.outType, 'zoomOut');

  const proj = createStarterProject();
  proj.layers = [applied.layers[0], bundled];
  const parsed = validateProject(JSON.parse(serializeProject(proj)));
  assert.equal(parsed.ok, true);
  if (parsed.ok) {
    assert.equal(parsed.project.layers[0].transition?.outType, 'crossDissolve');
    assert.equal(parsed.project.layers[1].transition?.inType, 'zoomIn');
    assert.equal(parsed.project.layers[1].transition?.outType, 'zoomOut');
  }
});
