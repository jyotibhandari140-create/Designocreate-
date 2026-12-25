import test from 'node:test';
import assert from 'node:assert/strict';
import { createStarterProject } from './samples';
import { serializeProject, validateProject } from './project';
import { PROJECT_FILE_FORMAT, PROJECT_SCHEMA_VERSION } from './types';
import { moduleRegistry, validateJsonPreset } from '../modules/registry';
import '../modules/builtins';

test('starter project validates and round-trips through JSON serialization', () => {
  const starter = createStarterProject();
  assert.equal(starter.format, PROJECT_FILE_FORMAT);
  assert.equal(starter.schemaVersion, PROJECT_SCHEMA_VERSION);
  assert.ok(starter.layers.length >= 6);

  const raw = JSON.parse(serializeProject(starter));
  const validated = validateProject(raw);
  assert.equal(validated.ok, true);
  if (validated.ok) {
    assert.equal(validated.project.name, starter.name);
    assert.equal(validated.project.layers.length, starter.layers.length);
    assert.equal(validated.project.aspectRatio, '16:9');
  }
});

test('validateProject rejects invalid or newer schema files', () => {
  assert.equal(validateProject(null).ok, false);
  assert.equal(validateProject({ format: 'wrong' }).ok, false);
  assert.equal(
    validateProject({
      format: PROJECT_FILE_FORMAT,
      schemaVersion: PROJECT_SCHEMA_VERSION + 10,
      layers: [],
    }).ok,
    false,
  );
});

test('built-in modules auto-register shapes, easings, and exporters', () => {
  const shapes = moduleRegistry.getByKind('shape');
  const easings = moduleRegistry.getByKind('easing');
  const exporters = moduleRegistry.getByKind('exporter');

  assert.ok(shapes.length >= 6);
  assert.ok(easings.length >= 5);
  assert.ok(exporters.some((e) => e.container === 'mp4'));
  assert.ok(exporters.some((e) => e.container === 'webm'));
});

test('validateJsonPreset accepts valid preset JSON and rejects invalid files', () => {
  const okRes = validateJsonPreset({
    format: 'designocreate.preset',
    schemaVersion: 1,
    id: 'pop_in',
    name: 'Pop In',
    description: 'Smooth scale pop entrance',
    category: 'motion',
    layerPatch: {
      keyframes: {
        scale: [
          { id: 'k1', time: 0, value: 60, easing: 'easeOut' },
          { id: 'k2', time: 0.5, value: 100, easing: 'easeOut' },
        ],
      },
    },
  });
  assert.equal(okRes.ok, true);

  assert.equal(validateJsonPreset({ name: 'bad' }).ok, false);
  assert.equal(
    validateJsonPreset({
      format: 'designocreate.preset',
      schemaVersion: 1,
      id: 'x',
      name: 'x',
      category: 'script',
    }).ok,
    false,
  );
});
