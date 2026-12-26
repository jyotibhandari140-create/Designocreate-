import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_LAYER_EFFECTS } from './animation';
import {
  DEFAULT_COLOR_WHEEL,
  applyColorGradingToRgb,
  clampColorWheel,
  hasActiveColorGrading,
  isNeutralColorWheel,
  resetColorGradingPatch,
  wheelToRgbOffset,
} from './colorGrading';
import {
  DESIGN_OBJECTS_CATALOG,
  filterObjectsCatalog,
  objectSvgToDataUrl,
} from './objectsCatalog';
import { PROJECT_TEMPLATES, filterTemplates } from './templates';
import { validateProject } from './project';

test('color wheel clamping and neutrality checks stay inside unit circle', () => {
  const clamped = clampColorWheel({ x: 3, y: 4, lum: 5 });
  assert.ok(Math.hypot(clamped.x, clamped.y) <= 1.001);
  assert.equal(clamped.lum, 1);
  assert.equal(isNeutralColorWheel(DEFAULT_COLOR_WHEEL), true);
  assert.equal(isNeutralColorWheel(clamped), false);
});

test('wheelToRgbOffset returns zero-sum balanced tint offsets', () => {
  assert.deepEqual(wheelToRgbOffset(DEFAULT_COLOR_WHEEL), [0, 0, 0]);
  const off = wheelToRgbOffset({ x: 0.8, y: 0, lum: 0 });
  const sum = off[0] + off[1] + off[2];
  assert.ok(Math.abs(sum) < 1e-6);
  assert.ok(off[0] > 0.3, 'red direction should boost red channel');
});

test('applyColorGradingToRgb responds to exposure, temperature, vibrance, and 3-way wheels', () => {
  const base: [number, number, number] = [0.5, 0.5, 0.5];
  const neutral = applyColorGradingToRgb(base, DEFAULT_LAYER_EFFECTS);
  assert.ok(Math.abs(neutral[0] - 0.5) < 1e-5);

  const brighter = applyColorGradingToRgb(base, { ...DEFAULT_LAYER_EFFECTS, exposure: 50 });
  assert.ok(brighter[0] > 0.7);

  const warmer = applyColorGradingToRgb(base, { ...DEFAULT_LAYER_EFFECTS, temperature: 60 });
  assert.ok(warmer[0] > warmer[2]);

  const tinted = applyColorGradingToRgb([0.1, 0.1, 0.1], {
    ...DEFAULT_LAYER_EFFECTS,
    shadowsWheel: { x: 0.9, y: 0, lum: 0.2 },
  });
  assert.ok(tinted[0] > tinted[2]);
  assert.ok(tinted[0] > 0.15);

  const reset = resetColorGradingPatch();
  assert.equal(hasActiveColorGrading(reset), false);
});

test('objects catalog supports categories, search, and valid SVG data URLs', () => {
  assert.ok(DESIGN_OBJECTS_CATALOG.length >= 25);
  assert.ok(filterObjectsCatalog('', 'shapes').length >= 6);
  assert.ok(filterObjectsCatalog('', 'arrows').length >= 4);
  assert.ok(filterObjectsCatalog('', 'icons').length >= 6);
  assert.ok(filterObjectsCatalog('', 'stickers').length >= 3);
  assert.ok(filterObjectsCatalog('arrow', 'all').length >= 4);
  const url = objectSvgToDataUrl(DESIGN_OBJECTS_CATALOG[0].svg);
  assert.ok(url.startsWith('data:image/svg+xml'));
});

test('all starter templates build valid editable projects and filter by category/query', () => {
  assert.ok(PROJECT_TEMPLATES.length >= 8);
  assert.ok(filterTemplates('', 'social').length >= 2);
  assert.ok(filterTemplates('', 'presentations').length >= 2);
  assert.ok(filterTemplates('', 'promotions').length >= 2);
  assert.ok(filterTemplates('', 'motion').length >= 2);

  for (const tpl of PROJECT_TEMPLATES) {
    const proj = tpl.buildProject();
    assert.ok(proj.layers.length >= 3, `${tpl.id} should have multiple editable layers`);
    const validation = validateProject(proj);
    assert.equal(validation.ok, true, `${tpl.id} failed validation`);
  }
});
