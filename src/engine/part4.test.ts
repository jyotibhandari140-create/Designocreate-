import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LIGHTING_CONFIG,
  computeShadowOffset,
  evaluateLighting,
} from './animation';
import {
  DESIGN_OBJECTS_CATALOG,
  MY_OBJECTS_STORAGE_KEY,
  addCustomObject,
  filterObjectsCatalog,
  getObjectAssetLabel,
  loadCustomObjects,
  removeCustomObject,
  saveCustomObjects,
  type DesignObjectItem,
} from './objectsCatalog';
import {
  LIGHTING_ANIMATABLE_PROPS,
  LIGHTING_PROPERTY_LABELS,
  type LightingConfig,
} from './types';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    dump: () => map,
  };
}

test('Part 4 required objects exist in Objects catalog and are honestly labeled 2D', () => {
  const requiredNames = [
    'Sapphire Cube',
    'Gold Sphere',
    'Keyboard',
    'Mouse',
    'Desk',
    'Wooden Desk',
    'Old Monitor',
    'Old TV',
    'TV',
    'Monitor',
    'Phone',
    'Phone with Camera Bar',
    'Slim Laptop',
    'Work Laptop',
    'Gaming Laptop',
  ];

  const names = DESIGN_OBJECTS_CATALOG.map((i) => i.name);
  for (const req of requiredNames) {
    assert.ok(names.includes(req), `Missing required object: ${req}`);
  }
  assert.ok(
    DESIGN_OBJECTS_CATALOG.some((i) => i.name.includes('3D Words')),
    'Missing 3D Words object',
  );
  assert.ok(filterObjectsCatalog('', '3d').length >= 5, 'Should have 3D category shapes');
  assert.ok(filterObjectsCatalog('', 'desk').length >= 8, 'Should have desk setup items');
  assert.ok(filterObjectsCatalog('', 'devices').length >= 5, 'Should have device items');
  assert.ok(filterObjectsCatalog('', 'furniture').length >= 3, 'Should have furniture items');
  assert.ok(filterObjectsCatalog('', 'tech').length >= 4, 'Should have tech items');
  assert.ok(filterObjectsCatalog('', 'everyday').length >= 3, 'Should have everyday items');

  for (const item of DESIGN_OBJECTS_CATALOG) {
    assert.equal(getObjectAssetLabel(item), '2D');
  }
});

test('My Objects persistence saves, searches, and removes custom user objects', () => {
  const storage = makeMemoryStorage();
  const sample: DesignObjectItem = {
    id: 'custom-test-1',
    name: 'My Rocket Sticker',
    category: 'elements',
    tags: ['custom', 'rocket'],
    description: 'Custom test object',
    svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>',
    worldWidth: 3,
    worldHeight: 3,
    accent: '#23E2B8',
  };

  const added = addCustomObject([], sample);
  assert.equal(added.length, 1);
  assert.equal(added[0].source, 'my-objects');
  assert.equal(added[0].isCustom, true);

  assert.equal(saveCustomObjects(added, storage), true);
  assert.ok(storage.dump().has(MY_OBJECTS_STORAGE_KEY));

  const reloaded = loadCustomObjects(storage);
  assert.equal(reloaded.length, 1);
  assert.equal(reloaded[0].name, 'My Rocket Sticker');

  const found = filterObjectsCatalog('rocket', 'all', 'my-objects', reloaded);
  assert.equal(found.length, 1);
  assert.equal(filterObjectsCatalog('missing', 'all', 'my-objects', reloaded).length, 0);

  const removed = removeCustomObject(reloaded, sample.id);
  assert.equal(removed.length, 0);
  saveCustomObjects(removed, storage);
  assert.equal(loadCustomObjects(storage).length, 0);
});

test('Shadows config evaluates angle, size, blur, distance, and opacity keyframes', () => {
  for (const prop of [
    'shadowIntensity',
    'shadowBlur',
    'shadowDistance',
    'shadowAngle',
    'shadowSize',
  ] as const) {
    assert.ok(LIGHTING_ANIMATABLE_PROPS.includes(prop), `${prop} should be animatable`);
    assert.ok(LIGHTING_PROPERTY_LABELS[prop], `${prop} should have a label`);
  }

  const lighting: LightingConfig = {
    ...DEFAULT_LIGHTING_CONFIG,
    shadowEnabled: true,
    shadowIntensity: 60,
    shadowBlur: 20,
    shadowDistance: 40,
    shadowAngle: 0,
    shadowSize: 100,
    useCustomShadowAngle: true,
    keyframes: {
      shadowIntensity: [
        { id: 'k1', time: 0, value: 20, easing: 'linear' },
        { id: 'k2', time: 2, value: 80, easing: 'linear' },
      ],
      shadowBlur: [
        { id: 'k3', time: 0, value: 10, easing: 'linear' },
        { id: 'k4', time: 2, value: 90, easing: 'linear' },
      ],
      shadowDistance: [
        { id: 'k5', time: 0, value: 10, easing: 'linear' },
        { id: 'k6', time: 2, value: 70, easing: 'linear' },
      ],
      shadowAngle: [
        { id: 'k7', time: 0, value: 0, easing: 'linear' },
        { id: 'k8', time: 2, value: 180, easing: 'linear' },
      ],
      shadowSize: [
        { id: 'k9', time: 0, value: 80, easing: 'linear' },
        { id: 'k10', time: 2, value: 160, easing: 'linear' },
      ],
    },
  };

  const mid = evaluateLighting(lighting, 1);
  assert.equal(Math.round(mid.shadowIntensity), 50);
  assert.equal(Math.round(mid.shadowBlur), 50);
  assert.equal(Math.round(mid.shadowDistance), 40);
  assert.equal(Math.round(mid.shadowAngle), 90);
  assert.equal(Math.round(mid.shadowSize), 120);

  // At 0 deg -> +X, 90 deg -> -Y, 180 deg -> -X
  const right = computeShadowOffset({ ...mid, shadowAngle: 0, shadowSize: 100 }, 0, 0, 0);
  const down = computeShadowOffset({ ...mid, shadowAngle: 90, shadowSize: 150 }, 0, 0, 0);
  assert.ok(right.offsetX > 0.1 && Math.abs(right.offsetY) < 0.01);
  assert.ok(Math.abs(down.offsetX) < 0.01 && down.offsetY < -0.1);
  assert.ok(down.scaleMul > right.scaleMul, 'larger shadowSize must increase scale multiplier');
});
