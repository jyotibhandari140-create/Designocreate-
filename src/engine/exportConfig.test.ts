import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCompatibilitySuggestions,
  buildExportFilename,
  clampExportFps,
  computeMotionBlurSubtimes,
  computeVideoBitrate,
  formatBitrateMbps,
  getExportDimensions,
  getFrameTimingUs,
  validateExportFps,
} from './exportConfig.ts';

test('exportConfig clamps and validates FPS correctly', () => {
  assert.equal(clampExportFps(0), 1);
  assert.equal(clampExportFps(240), 120);
  assert.equal(clampExportFps(60), 60);
  assert.equal(validateExportFps('30').valid, true);
  assert.equal(validateExportFps('30.5').valid, false);
  assert.equal(validateExportFps('0').valid, false);
  assert.equal(validateExportFps('121').valid, false);
});

test('exportConfig computes even export dimensions and bitrates', () => {
  assert.deepEqual(getExportDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
  assert.deepEqual(getExportDimensions('9:16', '720p'), { width: 720, height: 1280 });
  const bps = computeVideoBitrate(1920, 1080, 30, 'mp4');
  assert.ok(bps > 5_000_000);
  assert.match(formatBitrateMbps(bps), /Mbps$/);
});

test('exportConfig generates deterministic timestamps, motion blur subtimes, and filenames', () => {
  const t0 = getFrameTimingUs(0, 30);
  const t1 = getFrameTimingUs(1, 30);
  assert.equal(t0.timestamp, 0);
  assert.equal(t1.timestamp, t0.duration);

  const sub = computeMotionBlurSubtimes(0.5, 30, 5, 4, 180);
  assert.equal(sub.length, 4);
  assert.ok(sub[0] < sub[3]);

  assert.equal(
    buildExportFilename('My Motion Project!', '1080p', 60, 'mp4'),
    'my-motion-project-1080p-60fps.mp4',
  );
});

test('buildCompatibilitySuggestions returns actionable patches when unsupported', () => {
  const alts = buildCompatibilitySuggestions(
    {
      resolution: '4K',
      fps: 60,
      aspectRatio: '16:9',
      format: 'mp4',
      smoothRendering: true,
      motionBlur: false,
    },
    {
      selectedFormatSupported: false,
      otherFormatSupported: true,
      otherFormat: 'webm',
      exceedsMaxRenderSize: false,
      maxRenderSize: 4096,
    },
  );
  assert.ok(alts.length > 0);
  assert.equal(alts[0].patch.format, 'webm');
});
