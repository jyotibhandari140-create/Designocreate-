import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createGroupFromSelectionOrNew,
  duplicateLayersBeside,
  pasteAttributesToLayers,
  pasteLayersAtTime,
} from './layerOps';
import { createAudioLayer, createShapeLayer, createTextLayer } from './samples';
import { resolveAudioSampleTime } from './timelineMath';

test('pasteLayersAtTime places single clip at clicked time without overwriting existing clips', () => {
  const textA = createTextLayer({
    id: 'txt_a',
    name: 'Hero Title',
    inPoint: 1,
    outPoint: 4,
    keyframes: {
      x: [
        { id: 'kf_a1', time: 1, value: -2, easing: 'easeOut' },
        { id: 'kf_a2', time: 4, value: 2, easing: 'easeInOut' },
      ],
    },
  });
  const shapeB = createShapeLayer('ellipse', { id: 'shp_b', name: 'Existing Dot', inPoint: 6, outPoint: 9 });

  // Paste at 6.5s (overlaps time-wise with shapeB on purpose — must append cleanly, never overwrite)
  const firstPaste = pasteLayersAtTime([textA], 6.5, [textA, shapeB], { fps: 30, snap: true });
  assert.ok(firstPaste);
  assert.equal(firstPaste.layers.length, 3);
  assert.equal(firstPaste.pasted.length, 1);

  const pasted1 = firstPaste.pasted[0];
  assert.notEqual(pasted1.id, textA.id);
  assert.equal(pasted1.inPoint, 6.5);
  assert.equal(pasted1.outPoint, 9.5);
  assert.equal(pasted1.keyframes.x?.length, 2);
  assert.equal(pasted1.keyframes.x?.[0].time, 6.5);
  assert.equal(pasted1.keyframes.x?.[1].time, 9.5);
  assert.notEqual(pasted1.keyframes.x?.[0].id, 'kf_a1');

  // Repeated paste from same clipboard must still yield unique IDs and preserve existing layers
  const secondPaste = pasteLayersAtTime([textA], 10, firstPaste.layers, { fps: 30, snap: true });
  assert.ok(secondPaste);
  assert.equal(secondPaste.layers.length, 4);
  assert.notEqual(secondPaste.pasted[0].id, pasted1.id);
  assert.equal(secondPaste.pasted[0].inPoint, 10);
  assert.equal(secondPaste.pasted[0].outPoint, 13);
});

test('pasteLayersAtTime preserves relative offsets across multiple selected clips', () => {
  const clip1 = createTextLayer({ id: 't1', name: 'Clip 1', inPoint: 2, outPoint: 5 });
  const clip2 = createShapeLayer('rect', { id: 's2', name: 'Clip 2', inPoint: 4, outPoint: 8 });

  const res = pasteLayersAtTime([clip1, clip2], 10, [clip1, clip2], { fps: 30, snap: false });
  assert.ok(res);
  assert.equal(res.pasted[0].inPoint, 10);
  assert.equal(res.pasted[0].outPoint, 13);
  assert.equal(res.pasted[1].inPoint, 12);
  assert.equal(res.pasted[1].outPoint, 16);
});

test('duplicateLayersBeside places independent duplicate beside original without collision', () => {
  const orig = createTextLayer({
    id: 'orig_1',
    name: 'Banner',
    inPoint: 0,
    outPoint: 3,
    keyframes: {
      opacity: [
        { id: 'k1', time: 0, value: 0, easing: 'easeOut' },
        { id: 'k2', time: 1.5, value: 100, easing: 'easeInOut' },
      ],
    },
  });

  const first = duplicateLayersBeside([orig], ['orig_1']);
  assert.ok(first);
  assert.equal(first.layers.length, 2);
  const dup1 = first.duplicated[0];
  assert.notEqual(dup1.id, orig.id);
  assert.equal(dup1.inPoint, 3);
  assert.equal(dup1.outPoint, 6);
  assert.equal(dup1.keyframes.opacity?.[0].time, 3);
  assert.equal(dup1.keyframes.opacity?.[1].time, 4.5);
  assert.notEqual(dup1.keyframes.opacity?.[0].id, 'k1');

  // Duplicating orig_1 again advances past [3, 6] so it never stacks invisibly on top of dup1
  const second = duplicateLayersBeside(first.layers, ['orig_1']);
  assert.ok(second);
  assert.equal(second.layers.length, 3);
  const dup2 = second.duplicated[0];
  assert.notEqual(dup2.id, dup1.id);
  assert.equal(dup2.inPoint, 6);
  assert.equal(dup2.outPoint, 9);
});

test('pasteAttributesToLayers copies transforms and time-shifted keyframes without overwriting identity', () => {
  const src = createShapeLayer('roundedRect', {
    id: 'src_clip',
    name: 'Animated Box',
    inPoint: 2,
    outPoint: 6,
    blendMode: 'screen',
    transform: { x: 1.5, y: -0.8, z: 2.1, scale: 140, rotation: 22, opacity: 80 },
    keyframes: {
      rotation: [
        { id: 'rk1', time: 2, value: 0, easing: 'easeIn' },
        { id: 'rk2', time: 5, value: 45, easing: 'easeOut' },
      ],
    },
    content: {
      shape: 'roundedRect',
      fill: '#23E2B8',
      stroke: '',
      strokeWidth: 0,
      cornerRadius: 36,
      width: 4,
      height: 3,
      shadow: false,
    },
  });

  const target = createTextLayer({
    id: 'tgt_text',
    name: 'Keep My Name',
    inPoint: 10,
    outPoint: 15,
    content: {
      text: 'Keep My Copy',
      fontSize: 96,
      fontWeight: '700',
      color: '#FFFFFF',
      align: 'center',
      letterSpacing: 0,
      lineHeight: 1.1,
      backgroundColor: '',
      backgroundPadding: 16,
      shadow: true,
    },
  });

  const result = pasteAttributesToLayers(src, [src, target], ['tgt_text']);
  assert.equal(result.updatedCount, 1);
  const updated = result.layers[1];
  assert.equal(updated.id, 'tgt_text');
  assert.equal(updated.name, 'Keep My Name');
  assert.equal(updated.type, 'text');
  assert.equal(updated.inPoint, 10);
  assert.equal(updated.outPoint, 15);
  if (updated.type === 'text') {
    assert.equal(updated.content.text, 'Keep My Copy');
    assert.equal(updated.content.shadow, false);
  }
  assert.equal(updated.transform.scale, 140);
  assert.equal(updated.transform.rotation, 22);
  assert.equal(updated.blendMode, 'screen');
  assert.equal(updated.keyframes.rotation?.[0].time, 10);
  assert.equal(updated.keyframes.rotation?.[1].time, 13);
  assert.notEqual(updated.keyframes.rotation?.[0].id, 'rk1');
});

test('createGroupFromSelectionOrNew groups selected layers or creates a group container at clicked time', () => {
  const l1 = createTextLayer({ id: 'l1' });
  const l2 = createShapeLayer('ellipse', { id: 'l2' });

  const grouped = createGroupFromSelectionOrNew([l1, l2], ['l1', 'l2'], 2);
  assert.equal(grouped.groupedCount, 2);
  assert.ok(grouped.layers[0].groupId);
  assert.equal(grouped.layers[0].groupId, grouped.layers[1].groupId);

  const emptyGroup = createGroupFromSelectionOrNew([l1], [], 4.5, { fps: 30, snap: true });
  assert.ok(emptyGroup.createdLayerId);
  assert.equal(emptyGroup.layers.length, 2);
  const created = emptyGroup.layers[1];
  assert.equal(created.type, 'composition');
  assert.equal(created.inPoint, 4.5);
  assert.equal(created.outPoint, 9.5);
  assert.equal(created.groupId, emptyGroup.groupId);
});

test('resolveAudioSampleTime respects in/out range and trim window', () => {
  const audio = createAudioLayer(
    {
      id: 'aud_asset',
      name: 'Beat.wav',
      mimeType: 'audio/wav',
      src: 'data:audio/wav;base64,',
      width: 0,
      height: 0,
      duration: 10,
      source: 'upload',
      createdAt: 0,
    },
    10,
    {
      inPoint: 2,
      outPoint: 6,
      content: {
        assetId: 'aud_asset',
        src: 'data:audio/wav;base64,',
        sourceDuration: 10,
        trimStart: 1.5,
        trimEnd: 5.5,
        volume: 80,
        muted: false,
        peaks: [0.3, 0.7],
      },
    },
  );

  assert.equal(resolveAudioSampleTime(audio, 1.5).active, false);
  const mid = resolveAudioSampleTime(audio, 3.25);
  assert.equal(mid.active, true);
  assert.equal(mid.sourceTime, 2.75);
  assert.equal(resolveAudioSampleTime(audio, 6.2).active, false);
});
