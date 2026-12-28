import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDepthPixelBuffer } from './depthMap';

test('computeDepthPixelBuffer maps luminance, horizon, and bias deterministically while preserving alpha', () => {
  // 2x2 RGBA buffer: dark corner vs bright lower-center pixel
  const rgba = new Uint8ClampedArray([
    10, 10, 10, 255,   240, 240, 240, 200,
    20, 20, 20, 128,   255, 255, 255, 255,
  ]);
  const baseDepth = computeDepthPixelBuffer(rgba, 2, 2, 0);
  assert.equal(baseDepth.length, 16);
  // Bright bottom-right pixel should have higher depth value than dark top-left pixel
  assert.ok(baseDepth[12] > baseDepth[0]);
  // Alpha channel must remain untouched
  assert.equal(baseDepth[3], 255);
  assert.equal(baseDepth[7], 200);
  assert.equal(baseDepth[11], 128);

  const positiveBias = computeDepthPixelBuffer(rgba, 2, 2, 0.5);
  assert.ok(positiveBias[0] > baseDepth[0]);
});
