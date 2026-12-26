import assert from 'node:assert/strict';
import test from 'node:test';
import {
  clientXToTimelineTime,
  computeClipDragPatch,
  computeFitPxPerSec,
  computeKeyframeDragTime,
  computeScrubAutoScrollDelta,
  extendCompositionDurationNonDestructive,
  formatRulerTick,
  formatTimecode,
  getAdaptiveTickStep,
  partsToSeconds,
  resolveVideoSampleTime,
  secondsToParts,
  snapTimeToFrame,
} from './timelineMath';
import { createImageLayer, createStarterProject, createVideoLayer } from './samples';
import { validateProject } from './project';
import { splitLayerAtTime } from './layerOps';

test('frame snapping aligns to exact 24, 30, and 60 fps boundaries', () => {
  assert.equal(snapTimeToFrame(1.012, 30, true), 1);
  assert.equal(snapTimeToFrame(1.031, 30, true), 1.033);
  assert.equal(snapTimeToFrame(1.52, 24, true), 1.5);
  assert.equal(snapTimeToFrame(1.018, 60, true), 1.017);
  assert.equal(snapTimeToFrame(1.012, 30, false), 1.012);
});

test('MM:SS:FF conversion round-trips cleanly without frames === fps overflow', () => {
  const parts = secondsToParts(125.5, 30);
  assert.deepEqual(parts, { minutes: 2, seconds: 5, frames: 15 });
  assert.equal(formatTimecode(125.5, 30), '02:05:15');
  assert.equal(partsToSeconds(parts, 30), 125.5);

  const edge = secondsToParts(59.999, 30);
  assert.deepEqual(edge, { minutes: 1, seconds: 0, frames: 0 });
  assert.equal(formatTimecode(59.999, 30), '01:00:00');
});

test('image clip extends to 10s, 60s, and 600s without unnecessary caps', () => {
  const asset = {
    id: 'a1',
    name: 'Hero Photo',
    mimeType: 'image/png',
    src: 'data:image/png;base64,',
    width: 1920,
    height: 1080,
    source: 'upload' as const,
    createdAt: 0,
  };
  const layer = createImageLayer(asset, { inPoint: 0, outPoint: 8 });

  const to10 = computeClipDragPatch(layer, 'right', 2, {
    fps: 30,
    snap: true,
    compositionDuration: 8,
  });
  assert.equal(to10.outPoint, 10);
  assert.equal(to10.nextCompositionDuration, 10);

  const to60 = computeClipDragPatch(layer, 'right', 52, {
    fps: 30,
    snap: true,
    compositionDuration: 8,
  });
  assert.equal(to60.outPoint, 60);
  assert.equal(to60.nextCompositionDuration, 60);

  const to600 = computeClipDragPatch(layer, 'right', 592, {
    fps: 30,
    snap: true,
    compositionDuration: 60,
  });
  assert.equal(to600.outPoint, 600);
  assert.equal(to600.nextCompositionDuration, 600);
});

test('video clip trims strictly within original source duration in trim mode', () => {
  const asset = {
    id: 'v1',
    name: 'Clip',
    mimeType: 'video/mp4',
    src: 'blob:test',
    width: 1280,
    height: 720,
    duration: 10,
    source: 'upload' as const,
    createdAt: 0,
  };
  const video = createVideoLayer(asset, 10, {
    inPoint: 0,
    outPoint: 6,
    content: {
      ...createVideoLayer(asset, 10).content,
      sourceDuration: 10,
      trimStart: 2,
      trimEnd: 8,
      endBehavior: 'trim',
      playbackRate: 1,
    },
  });

  // Trying to drag right by +10s stops at sourceDuration (10s -> only +2s available)
  const extendRight = computeClipDragPatch(video, 'right', 10, {
    fps: 30,
    snap: true,
    compositionDuration: 12,
  });
  assert.equal(extendRight.outPoint, 8);
  assert.equal(extendRight.contentPatch?.trimEnd, 10);

  // Dragging left handle inward trims trimStart forward
  const trimLeft = computeClipDragPatch(video, 'left', 1.5, {
    fps: 30,
    snap: true,
    compositionDuration: 12,
  });
  assert.equal(trimLeft.inPoint, 1.5);
  assert.equal(trimLeft.contentPatch?.trimStart, 3.5);
});

test('video loop, freeze last frame, and playback speed sample accurately', () => {
  const asset = {
    id: 'v2',
    name: 'Loop Clip',
    mimeType: 'video/webm',
    src: 'blob:loop',
    width: 1280,
    height: 720,
    duration: 4,
    source: 'upload' as const,
    createdAt: 0,
  };
  const base = createVideoLayer(asset, 4, { inPoint: 1, outPoint: 20 });

  // Loop mode at 1x over [0..4]
  const loopLayer = {
    ...base,
    content: { ...base.content, trimStart: 0, trimEnd: 4, endBehavior: 'loop' as const, playbackRate: 1 },
  };
  assert.equal(resolveVideoSampleTime(loopLayer, 0.5).active, false);
  assert.equal(resolveVideoSampleTime(loopLayer, 2.5).sourceTime, 1.5);
  const looped = resolveVideoSampleTime(loopLayer, 6.25);
  assert.equal(looped.active, true);
  assert.equal(looped.isLoopWrapped, true);
  assert.equal(looped.loopCount, 1);
  assert.equal(looped.sourceTime, 1.25);

  // Freeze last frame at 2x speed (4s source plays in 2s comp time)
  const freezeLayer = {
    ...base,
    content: { ...base.content, trimStart: 0, trimEnd: 4, endBehavior: 'freeze' as const, playbackRate: 2 },
  };
  const mid = resolveVideoSampleTime(freezeLayer, 2);
  assert.equal(mid.sourceTime, 2);
  assert.equal(mid.isFrozen, false);

  const frozen = resolveVideoSampleTime(freezeLayer, 10);
  assert.equal(frozen.active, true);
  assert.equal(frozen.isFrozen, true);
  assert.equal(frozen.sourceTime, 4);

  // Loop/freeze allow extending well beyond source duration
  const longPatch = computeClipDragPatch(loopLayer, 'right', 100, {
    fps: 30,
    snap: true,
    compositionDuration: 20,
  });
  assert.equal(longPatch.outPoint, 120);
  assert.equal(longPatch.nextCompositionDuration, 120);
});

test('extending composition duration never deletes or retimes existing keyframes', () => {
  const starter = createStarterProject();
  const beforeKeyframes = structuredClone(starter.layers.map((l) => l.keyframes));
  const beforeCamKeys = structuredClone(starter.camera.keyframes);
  const beforeOuts = starter.layers.map((l) => l.outPoint);

  const extended = extendCompositionDurationNonDestructive(starter, 120);
  assert.equal(extended.duration, 120);
  assert.deepEqual(extended.layers.map((l) => l.keyframes), beforeKeyframes);
  assert.deepEqual(extended.camera.keyframes, beforeCamKeys);
  assert.deepEqual(extended.layers.map((l) => l.outPoint), beforeOuts);

  // validateProject accepts multi-minute compositions (no 300s cap)
  const validated = validateProject({ ...extended, duration: 900 });
  assert.equal(validated.ok, true);
  if (validated.ok) assert.equal(validated.project.duration, 900);
});

test('adaptive ruler ticks stay readable on long 60s and 600s timelines', () => {
  const fit600 = computeFitPxPerSec(1000, 600);
  assert.ok(fit600 < 2 && fit600 >= 0.5);
  const step600 = getAdaptiveTickStep(fit600, 600);
  assert.ok(step600.major >= 30);
  assert.equal(formatRulerTick(120), '2:00');
  assert.equal(formatRulerTick(15), '15s');
});

test('splitting a video layer advances second half trimStart by playbackRate', () => {
  const asset = {
    id: 'v3',
    name: 'Split Clip',
    mimeType: 'video/mp4',
    src: 'blob:split',
    width: 1280,
    height: 720,
    duration: 12,
    source: 'upload' as const,
    createdAt: 0,
  };
  const v = createVideoLayer(asset, 12, {
    inPoint: 1,
    outPoint: 7,
    content: {
      ...createVideoLayer(asset, 12).content,
      trimStart: 1,
      trimEnd: 10,
      playbackRate: 1.5,
      endBehavior: 'trim',
    },
  });
  const res = splitLayerAtTime([v], v.id, 3);
  assert.ok(res);
  const [first, second] = res.layers;
  assert.equal(first.type, 'video');
  assert.equal(second.type, 'video');
  if (first.type === 'video' && second.type === 'video') {
    assert.equal(first.outPoint, 3);
    assert.equal(first.content.trimEnd, 4);
    assert.equal(second.inPoint, 3);
    assert.equal(second.content.trimStart, 4);
  }
});

test('clientXToTimelineTime maps pointer coordinates with scroll offset and frame snap', () => {
  const t = clientXToTimelineTime({
    clientX: 300,
    scrollerLeft: 20,
    scrollLeft: 96,
    labelColWidth: 112,
    pxPerSec: 96,
    duration: 12,
    fps: 30,
    snap: true,
  });
  // trackOffsetX = 300 - 20 + 96 - 112 = 264 -> 264 / 96 = 2.75s -> snap @30fps = 2.767 (83/30 = 2.7666...)
  assert.equal(t, 2.767);

  // Clamps to [0, duration]
  assert.equal(
    clientXToTimelineTime({
      clientX: 50,
      scrollerLeft: 20,
      scrollLeft: 0,
      labelColWidth: 112,
      pxPerSec: 96,
      duration: 12,
      fps: 30,
      snap: true,
    }),
    0,
  );
  assert.equal(
    clientXToTimelineTime({
      clientX: 3000,
      scrollerLeft: 20,
      scrollLeft: 0,
      labelColWidth: 112,
      pxPerSec: 96,
      duration: 12,
      fps: 30,
      snap: true,
    }),
    12,
  );
});

test('computeKeyframeDragTime accounts for horizontal auto-scroll during drag', () => {
  const moved = computeKeyframeDragTime({
    startClientX: 200,
    currentClientX: 248,
    startScrollLeft: 0,
    currentScrollLeft: 48,
    originTime: 2,
    pxPerSec: 96,
    duration: 10,
    fps: 30,
    snap: false,
  });
  // dx = (248 - 200) + (48 - 0) = 96px -> +1.0s => 3.0s
  assert.equal(moved, 3);
});

test('computeScrubAutoScrollDelta triggers only near left/right timeline track edges', () => {
  assert.equal(
    computeScrubAutoScrollDelta({
      clientX: 380,
      scrollerLeft: 0,
      scrollerRight: 390,
      labelColWidth: 112,
      scrollLeft: 0,
    }),
    12.6,
  );
  assert.equal(
    computeScrubAutoScrollDelta({
      clientX: 120,
      scrollerLeft: 0,
      scrollerRight: 390,
      labelColWidth: 112,
      scrollLeft: 40,
    }),
    -9.6,
  );
  assert.equal(
    computeScrubAutoScrollDelta({
      clientX: 240,
      scrollerLeft: 0,
      scrollerRight: 390,
      labelColWidth: 112,
      scrollLeft: 40,
    }),
    0,
  );
});

test('computeTimelinePinchZoom scales pxPerSec within bounds and anchors midpoint time', async () => {
  const { computeTimelinePinchZoom } = await import('./timelineMath');
  // Midpoint at clientX=304 => trackMidPx = 304 - 0 + 0 - 112 = 192px => time=2.0s @ 96px/s
  const zoomed = computeTimelinePinchZoom({
    startPxPerSec: 96,
    startScrollLeft: 0,
    startDistance: 100,
    currentDistance: 150,
    midClientX: 304,
    scrollerLeft: 0,
    labelColWidth: 112,
  });
  assert.equal(zoomed.pxPerSec, 144);
  // 2.0s * 144 - (304 - 0 - 112) = 288 - 192 = 96
  assert.equal(zoomed.scrollLeft, 96);

  const clampedMax = computeTimelinePinchZoom({
    startPxPerSec: 200,
    startScrollLeft: 0,
    startDistance: 100,
    currentDistance: 300,
    midClientX: 250,
    scrollerLeft: 0,
    labelColWidth: 112,
  });
  assert.equal(clampedMax.pxPerSec, 240);
});
