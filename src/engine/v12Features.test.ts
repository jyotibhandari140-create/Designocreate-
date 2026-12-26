import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateLayerTransition,
  transitionTypeToShaderCode,
  TRANSITION_PRESETS,
} from './transitions';
import { computeMaskSample, DEFAULT_LAYER_MASK } from './masking';
import {
  autoGenerateCaptionsFromText,
  exportSrt,
  exportVtt,
  formatSrtTimestamp,
  getActiveCaption,
  getActiveWordIndex,
  parseSrt,
  parseSrtTimestamp,
} from './captions';
import {
  alignLayers,
  computeLayerBoundingBox,
  computeUnionBounds,
  getStageWorldBounds,
} from './alignMath';
import { filterRecipes, MOTION_RECIPES } from './recipes';
import { createShapeLayer, createStarterProject, createTextLayer } from './samples';
import { extendCompositionDurationNonDestructive } from './timelineMath';
import { getResolutionDimensions } from './types';

test('transitions: evaluation accurately handles in-point entrance, mid-span, and out-point exit', () => {
  const layer = createShapeLayer('roundedRect', {
    inPoint: 1.0,
    outPoint: 5.0,
    transition: {
      inType: 'fade',
      inDuration: 0.5,
      inEasing: 'linear',
      outType: 'slideLeft',
      outDuration: 0.5,
      outEasing: 'linear',
    },
  });

  // Entrance start (t = 1.0) -> progress 0
  const tStart = evaluateLayerTransition(layer, 1.0);
  assert.equal(tStart.active, true);
  assert.equal(tStart.phase, 'in');
  assert.equal(tStart.type, 'fade');
  assert.equal(tStart.progress, 0);

  // Entrance midpoint (t = 1.25) -> progress 0.5
  const tMid = evaluateLayerTransition(layer, 1.25);
  assert.equal(tMid.active, true);
  assert.equal(tMid.phase, 'in');
  assert.ok(Math.abs(tMid.progress - 0.5) < 0.05);

  // Normal lifespan (t = 3.0) -> inactive, progress 1.0
  const tNorm = evaluateLayerTransition(layer, 3.0);
  assert.equal(tNorm.active, false);
  assert.equal(tNorm.progress, 1.0);

  // Exit transition (t = 4.75) -> phase out, progress 0.5
  const tExit = evaluateLayerTransition(layer, 4.75);
  assert.equal(tExit.active, true);
  assert.equal(tExit.phase, 'out');
  assert.equal(tExit.type, 'slideLeft');
  assert.ok(Math.abs(tExit.progress - 0.5) < 0.05);

  // Shader codes are distinct positive integers for each transition type
  assert.equal(transitionTypeToShaderCode('none'), 0);
  assert.equal(transitionTypeToShaderCode('fade'), 1);
  assert.equal(transitionTypeToShaderCode('slideLeft'), 2);
  assert.ok(TRANSITION_PRESETS.length >= 10);
});

test('masking: analytical sampling respects bounds, feathering, and invert flag', () => {
  const mask = {
    ...DEFAULT_LAYER_MASK,
    enabled: true,
    type: 'rect' as const,
    x: 0,
    y: 0,
    width: 0.8,
    height: 0.8,
    feather: 0,
    expansion: 0,
    opacity: 100,
    invert: false,
  };

  // Center (0.5, 0.5) must have 100% mask coverage
  const center = computeMaskSample(0.5, 0.5, mask);
  assert.equal(center, 1.0);

  // Far corner (0.05, 0.05) must have 0% mask coverage
  const corner = computeMaskSample(0.05, 0.05, mask);
  assert.equal(corner, 0.0);

  // Inverted mask swaps coverage
  const invCenter = computeMaskSample(0.5, 0.5, { ...mask, invert: true });
  assert.equal(invCenter, 0.0);
  const invCorner = computeMaskSample(0.05, 0.05, { ...mask, invert: true });
  assert.equal(invCorner, 1.0);

  // Ellipse mask centers inside circle radius
  const ellipseMask = { ...mask, type: 'ellipse' as const, width: 0.5, height: 0.5 };
  assert.equal(computeMaskSample(0.5, 0.5, ellipseMask), 1.0);
  assert.equal(computeMaskSample(0.9, 0.9, ellipseMask), 0.0);
});

test('captions: SRT and VTT round-trip parsing, active word lookup, and auto-chunking', () => {
  const srtSample = `1
00:00:01,000 --> 00:00:03,500
Welcome to Designocreate studio.

2
00:00:04,000 --> 00:00:06,800
Create dynamic 2.5D motion.
`;

  const parsed = parseSrt(srtSample);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].startTime, 1.0);
  assert.equal(parsed[0].endTime, 3.5);
  assert.equal(parsed[0].text, 'Welcome to Designocreate studio.');
  assert.equal(parsed[1].startTime, 4.0);
  assert.equal(parsed[1].endTime, 6.8);

  // Export SRT & VTT
  const exportedSrt = exportSrt(parsed);
  assert.ok(exportedSrt.includes('00:00:01,000 --> 00:00:03,500'));
  const exportedVtt = exportVtt(parsed);
  assert.ok(exportedVtt.startsWith('WEBVTT'));
  assert.ok(exportedVtt.includes('00:00:01.000 --> 00:00:03.500'));

  // Active caption lookup
  const captionsState = {
    enabled: true,
    blocks: parsed,
    stylePreset: 'boxed' as const,
    fontSize: 28,
    color: '#FFF',
    backgroundColor: '#000',
    backgroundPadding: 8,
    borderRadius: 8,
    positionY: 15,
    highlightActiveWord: true,
  };
  assert.equal(getActiveCaption(captionsState, 2.0)?.text, 'Welcome to Designocreate studio.');
  assert.equal(getActiveCaption(captionsState, 3.8), null);

  // Active word index calculation
  const wordIdx = getActiveWordIndex(parsed[0], 1.2);
  assert.ok(wordIdx >= 0 && wordIdx < 4);

  // Auto-generate from raw text
  const auto = autoGenerateCaptionsFromText('One two three four five six seven eight nine ten', 10, 5);
  assert.equal(auto.length, 2);
  assert.equal(auto[0].startTime, 0);
  assert.equal(auto[0].text, 'One two three four five');
});

test('alignMath: single-layer canvas alignment and multi-layer distribution calculate correctly', () => {
  const stage = getStageWorldBounds('16:9');
  assert.ok(stage.width > 12 && stage.height > 6);

  const l1 = createShapeLayer('roundedRect', {
    transform: { x: 1, y: 1, z: 0, scale: 100, rotation: 0, opacity: 100 },
    content: {
      shape: 'roundedRect',
      width: 4,
      height: 2,
      fill: '#FFF',
      stroke: '',
      strokeWidth: 0,
      cornerRadius: 0,
      shadow: false,
    },
  });

  // Align Center to canvas
  const centered = alignLayers([l1], [l1.id], 'center', '16:9');
  assert.equal(centered[0].transform.x, 0);

  // Align Middle to canvas
  const middled = alignLayers([l1], [l1.id], 'middle', '16:9');
  assert.equal(middled[0].transform.y, 0);

  // Flip horizontal negates rotation
  const rotated = { ...l1, transform: { ...l1.transform, rotation: 45 } };
  const flipped = alignLayers([rotated], [rotated.id], 'flipH', '16:9');
  assert.equal(flipped[0].transform.rotation, -45);

  // Horizontal distribution across 3 items
  const a = { ...l1, id: 'a', transform: { ...l1.transform, x: 0 } };
  const b = { ...l1, id: 'b', transform: { ...l1.transform, x: 1 } };
  const c = { ...l1, id: 'c', transform: { ...l1.transform, x: 4 } };
  const distributed = alignLayers([a, b, c], ['a', 'b', 'c'], 'distributeH', '16:9');
  const bNew = distributed.find((l) => l.id === 'b')!;
  assert.equal(bNew.transform.x, 2);
});

test('recipes: catalog provides recipes across all categories and applies keyframes cleanly', () => {
  assert.ok(MOTION_RECIPES.length >= 6);
  const kinetic = filterRecipes('', 'kinetic');
  assert.ok(kinetic.length >= 2);

  const textLayer = createTextLayer({ inPoint: 0, outPoint: 6 });
  const recipe = MOTION_RECIPES.find((r) => r.id === 'recipe-kinetic-pop')!;
  const applied = recipe.applyToLayer(textLayer, 6);

  assert.ok(applied.keyframes.scale?.length && applied.keyframes.scale.length >= 3);
  assert.ok(applied.keyframes.opacity?.length && applied.keyframes.opacity.length >= 2);
  assert.equal(applied.effects?.glowColor, '#23E2B8');
});

test('adjustShot: resolution dimensions and non-destructive duration adjustments preserve layer keyframes', () => {
  assert.deepEqual(getResolutionDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getResolutionDimensions('9:16', '720p'), { width: 720, height: 1280 });
  assert.deepEqual(getResolutionDimensions('1:1', '4K'), { width: 2160, height: 2160 });

  const starter = createStarterProject();
  const originalFirstLayerOut = starter.layers[0]?.outPoint;
  const originalKeyframeCount = starter.layers[0]?.keyframes.x?.length ?? 0;
  const extended = extendCompositionDurationNonDestructive(starter, 45);
  assert.equal(extended.duration, 45);
  assert.equal(extended.layers[0]?.outPoint, originalFirstLayerOut);
  assert.equal(extended.layers[0]?.keyframes.x?.length ?? 0, originalKeyframeCount);
});
