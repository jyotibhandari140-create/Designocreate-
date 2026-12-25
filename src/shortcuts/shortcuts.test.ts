import assert from 'node:assert/strict';
import test from 'node:test';
import { createHistory, redoHistory, undoHistory, pushHistory } from '../engine/history.ts';
import {
  cloneLayerWithNewId,
  findAdjacentKeyframeTime,
  groupLayers,
  splitLayerAtTime,
  ungroupLayers,
} from '../engine/layerOps.ts';
import { createShapeLayer, createStarterProject, createTextLayer } from '../engine/samples.ts';
import type { Layer } from '../engine/types.ts';
import { SHORTCUT_DEFINITIONS } from './defaults.ts';
import {
  detectConflicts,
  eventToBinding,
  formatBinding,
  isBrowserReserved,
  isEditableTarget,
  matchShortcutEvent,
  normalizeBinding,
  serializeShortcutConfig,
  validateShortcutConfig,
} from './registry.ts';
import type { ShortcutContext } from './types.ts';

test('normalizeBinding and eventToBinding handle Windows, Linux, and macOS modifiers', () => {
  assert.equal(normalizeBinding('cmd+shift+z'), 'Mod+Shift+Z');
  assert.equal(normalizeBinding('ctrl+z'), 'Ctrl+Z');
  assert.equal(normalizeBinding('space'), 'Space');
  assert.equal(normalizeBinding('shift+/'), 'Shift+/');

  assert.equal(eventToBinding({ key: 'z', ctrlKey: true }, false), 'Mod+Z');
  assert.equal(eventToBinding({ key: 'z', metaKey: true }, true), 'Mod+Z');
  assert.equal(eventToBinding({ key: 'Z', metaKey: true, shiftKey: true }, true), 'Mod+Shift+Z');
  assert.equal(eventToBinding({ key: 'y', ctrlKey: true }, false), 'Mod+Y');
  assert.equal(eventToBinding({ key: 'y', ctrlKey: true }, true), 'Ctrl+Y');
  assert.equal(eventToBinding({ key: '?', shiftKey: true, code: 'Slash' }, false), 'Shift+/');

  assert.equal(
    matchShortcutEvent(
      { key: 'y', ctrlKey: true },
      SHORTCUT_DEFINITIONS,
      {},
      new Set<ShortcutContext>(['global', 'editor']),
      { isMac: false },
    )?.id,
    'edit.redo',
  );
  assert.equal(
    matchShortcutEvent(
      { key: 'Z', metaKey: true, shiftKey: true },
      SHORTCUT_DEFINITIONS,
      {},
      new Set<ShortcutContext>(['global', 'editor']),
      { isMac: true },
    )?.id,
    'edit.redo',
  );

  assert.equal(formatBinding('Mod+Shift+Z', true), '⌘⇧Z');
  assert.equal(formatBinding('Mod+Shift+Z', false), 'Ctrl+Shift+Z');
  assert.equal(formatBinding('Shift+/', false), '?');
});

test('browser-reserved shortcuts are strictly protected', () => {
  assert.equal(isBrowserReserved('Mod+W'), true);
  assert.equal(isBrowserReserved('Mod+T'), true);
  assert.equal(isBrowserReserved('Mod+R'), true);
  assert.equal(isBrowserReserved('Mod+Z'), false);
  assert.equal(isBrowserReserved('Mod+S'), false);
  assert.equal(isBrowserReserved('Mod+B'), false);

  const match = matchShortcutEvent(
    { key: 'w', ctrlKey: true },
    SHORTCUT_DEFINITIONS,
    {},
    new Set<ShortcutContext>(['global', 'editor']),
    { isMac: false },
  );
  assert.equal(match, null);
});

test('default shortcut registry has zero overlapping conflicts', () => {
  const conflicts = detectConflicts(SHORTCUT_DEFINITIONS, {});
  assert.equal(
    conflicts.length,
    0,
    `Unexpected default conflicts: ${JSON.stringify(conflicts)}`,
  );
});

test('detectConflicts flags duplicate bindings in overlapping contexts', () => {
  const conflicts = detectConflicts(SHORTCUT_DEFINITIONS, {
    'tool.text': 'P', // collides with tool.pen default 'P' in editor context
  });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].binding, 'P');
  assert.ok(conflicts[0].shortcutIds.includes('tool.pen'));
  assert.ok(conflicts[0].shortcutIds.includes('tool.text'));
});

test('matchShortcutEvent respects context priority and custom rebinding', () => {
  const penContexts = new Set<ShortcutContext>(['global', 'editor', 'pen']);
  const matchDel = matchShortcutEvent(
    { key: 'Backspace' },
    SHORTCUT_DEFINITIONS,
    {},
    penContexts,
    { isMac: false },
  );
  assert.equal(matchDel?.id, 'pen.undoPoint');

  const graphContexts = new Set<ShortcutContext>(['global', 'editor', 'graph']);
  const matchEase = matchShortcutEvent(
    { key: '3' },
    SHORTCUT_DEFINITIONS,
    {},
    graphContexts,
    { isMac: false },
  );
  assert.equal(matchEase?.id, 'graph.easeOut');

  // Rebind Pen Tool from P to Q
  const custom = { 'tool.pen': 'Q' };
  const editorContexts = new Set<ShortcutContext>(['global', 'editor']);
  assert.equal(
    matchShortcutEvent({ key: 'p' }, SHORTCUT_DEFINITIONS, custom, editorContexts, { isMac: false }),
    null,
  );
  assert.equal(
    matchShortcutEvent({ key: 'q' }, SHORTCUT_DEFINITIONS, custom, editorContexts, { isMac: false })?.id,
    'tool.pen',
  );
});

test('isEditableTarget protects text inputs while allowing checkboxes and sliders', () => {
  const mockTarget = (obj: Record<string, unknown>) => obj as unknown as EventTarget;
  assert.equal(isEditableTarget(mockTarget({ tagName: 'INPUT', type: 'text' })), true);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'INPUT', type: 'search' })), true);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'TEXTAREA' })), true);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'SELECT' })), true);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'DIV', isContentEditable: true })), true);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'INPUT', type: 'range' })), false);
  assert.equal(isEditableTarget(mockTarget({ tagName: 'INPUT', type: 'checkbox' })), false);
});

test('shortcut config JSON round-trips and drops invalid/reserved entries', () => {
  const json = serializeShortcutConfig({ 'tool.pen': 'Q' });
  const valid = validateShortcutConfig(JSON.parse(json), new Set(['tool.pen']));
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.bindings['tool.pen'], 'Q');
  }

  const filtered = validateShortcutConfig(
    { format: 'designocreate.shortcuts', schemaVersion: 1, bindings: { 'tool.pen': 'Mod+W' } },
    new Set(['tool.pen']),
  );
  assert.equal(filtered.ok, true);
  if (filtered.ok) {
    assert.equal(filtered.bindings['tool.pen'], undefined);
  }
});

test('splitLayerAtTime, cloneLayerWithNewId, group/ungroup, and undo/redo work cleanly', () => {
  const textLayer = createTextLayer({
    inPoint: 0,
    outPoint: 6,
    keyframes: {
      x: [
        { id: 'k1', time: 1, value: -2, easing: 'linear' },
        { id: 'k2', time: 4, value: 2, easing: 'easeOut' },
      ],
    },
  });
  const shapeLayer = createShapeLayer('ellipse', { inPoint: 0, outPoint: 6 });

  const split = splitLayerAtTime([textLayer, shapeLayer], textLayer.id, 3);
  assert.ok(split);
  assert.equal(split.layers.length, 3);
  assert.equal(split.layers[0].outPoint, 3);
  assert.equal(split.layers[1].inPoint, 3);
  assert.equal(split.layers[0].keyframes.x?.length, 1);
  assert.equal(split.layers[1].keyframes.x?.length, 1);
  assert.notEqual(split.layers[0].id, split.layers[1].id);

  // Too close to edge returns null
  assert.equal(splitLayerAtTime([textLayer], textLayer.id, 0.02), null);

  const cloned = cloneLayerWithNewId(textLayer);
  assert.notEqual(cloned.id, textLayer.id);
  assert.notEqual(cloned.keyframes.x?.[0].id, textLayer.keyframes.x?.[0].id);

  // Grouping & ungrouping with history undo/redo
  let hist = createHistory<Layer[]>([textLayer, shapeLayer]);
  const grouped = groupLayers(hist.present, [textLayer.id, shapeLayer.id]);
  assert.ok(grouped);
  hist = pushHistory(hist, grouped.layers);
  assert.equal(hist.present[0].groupId, grouped.groupId);
  assert.equal(hist.present[1].groupId, grouped.groupId);

  const ungrouped = ungroupLayers(hist.present, [textLayer.id]);
  assert.equal(ungrouped.ungroupedCount, 2);
  assert.equal(ungrouped.layers[0].groupId, undefined);
  hist = pushHistory(hist, ungrouped.layers);

  hist = undoHistory(hist);
  assert.equal(hist.present[0].groupId, grouped.groupId);
  hist = redoHistory(hist);
  assert.equal(hist.present[0].groupId, undefined);
});

test('findAdjacentKeyframeTime locates previous and next keyframes cleanly', () => {
  const proj = createStarterProject();
  const layer = proj.layers[0];
  layer.keyframes.x = [
    { id: 'a', time: 0.5, value: 0, easing: 'linear' },
    { id: 'b', time: 2.0, value: 1, easing: 'linear' },
    { id: 'c', time: 4.5, value: 2, easing: 'linear' },
  ];
  assert.equal(findAdjacentKeyframeTime(proj, layer.id, 1.0, 1), 2.0);
  assert.equal(findAdjacentKeyframeTime(proj, layer.id, 2.0, -1), 0.5);
  assert.equal(findAdjacentKeyframeTime(proj, layer.id, 4.5, 1), null);
});
