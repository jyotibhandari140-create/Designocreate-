import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCompatibilitySuggestions,
  buildExportFilename,
  clampExportFps,
  computeMotionBlurSubtimes,
  computeVideoBitrate,
  getExportDimensions,
  getFrameTimingUs,
  getH264CodecCandidates,
  getVp9CodecCandidates,
  validateExportFps,
} from './exportConfig';

test('getExportDimensions returns even dimensions for every resolution and aspect ratio', () => {
  const ratios = ['16:9', '9:16', '1:1'] as const;
  const presets = ['360p', '480p', '720p', '1080p', '1440p', '4K'] as const;

  for (const r of ratios) {
    for (const p of presets) {
      const dims = getExportDimensions(r, p);
      assert.equal(dims.width % 2, 0, `${r} ${p} width ${dims.width} must be even`);
      assert.equal(dims.height % 2, 0, `${r} ${p} height ${dims.height} must be even`);
    }
  }

  assert.deepEqual(getExportDimensions('16:9', '480p'), { width: 854, height: 480 });
  assert.deepEqual(getExportDimensions('16:9', '4K'), { width: 3840, height: 2160 });
  assert.deepEqual(getExportDimensions('9:16', '4K'), { width: 2160, height: 3840 });
  assert.deepEqual(getExportDimensions('1:1', '4K'), { width: 2160, height: 2160 });
  assert.deepEqual(getExportDimensions('16:9', '1440p'), { width: 2560, height: 1440 });
  assert.deepEqual(getExportDimensions('16:9', '1080p'), { width: 1920, height: 1080 });
});

test('validateExportFps and clampExportFps enforce 20 to 60 range', () => {
  assert.equal(validateExportFps('20').valid, true);
  assert.equal(validateExportFps('45').value, 45);
  assert.equal(validateExportFps('60').valid, true);
  assert.equal(validateExportFps('19').valid, false);
  assert.equal(validateExportFps('61').valid, false);
  assert.equal(validateExportFps('29.5').valid, false);
  assert.equal(validateExportFps('').valid, false);
  assert.equal(clampExportFps(12), 20);
  assert.equal(clampExportFps(120), 60);
  assert.equal(clampExportFps(37.6), 38);
});

test('codec level candidates scale up to Level 5.2 for 4K 60 FPS', () => {
  const h4k60 = getH264CodecCandidates(3840, 2160, 60);
  assert.equal(h4k60[0], 'avc1.640034');

  const h4k30 = getH264CodecCandidates(3840, 2160, 30);
  assert.equal(h4k30[0], 'avc1.640033');

  const h1440p30 = getH264CodecCandidates(2560, 1440, 30);
  assert.equal(h1440p30[0], 'avc1.640032');

  const h1080p60 = getH264CodecCandidates(1920, 1080, 60);
  assert.equal(h1080p60[0], 'avc1.64002a');

  const v4k60 = getVp9CodecCandidates(3840, 2160, 60);
  assert.equal(v4k60[0], 'vp09.00.51.08');
});

test('computeVideoBitrate scales cleanly across resolutions and FPS', () => {
  const b360 = computeVideoBitrate(640, 360, 24, 'mp4');
  const b1080 = computeVideoBitrate(1920, 1080, 60, 'mp4');
  const b4k60 = computeVideoBitrate(3840, 2160, 60, 'mp4');
  assert.ok(b360 < b1080);
  assert.ok(b1080 < b4k60);
  assert.ok(b4k60 >= 30_000_000 && b4k60 <= 60_000_000);
});

test('getFrameTimingUs produces drift-free monotonic timestamps for non-divisor FPS', () => {
  let prevEnd = 0;
  for (let i = 0; i < 24; i++) {
    const t = getFrameTimingUs(i, 24);
    assert.equal(t.timestamp, prevEnd);
    assert.ok(t.duration > 0);
    prevEnd = t.timestamp + t.duration;
  }
  assert.equal(prevEnd, 1_000_000);

  let prevEnd60 = 0;
  for (let i = 0; i < 60; i++) {
    const t = getFrameTimingUs(i, 60);
    assert.equal(t.timestamp, prevEnd60);
    prevEnd60 = t.timestamp + t.duration;
  }
  assert.equal(prevEnd60, 1_000_000);
});

test('computeMotionBlurSubtimes spans the shutter interval clamped to project duration', () => {
  const times = computeMotionBlurSubtimes(0.5, 30, 2.0, 5, 180);
  assert.equal(times.length, 5);
  assert.ok(times[0] < 0.5 && times[4] > 0.5);
  const clampedStart = computeMotionBlurSubtimes(0, 30, 2.0, 4, 180);
  assert.equal(clampedStart[0], 0);
  const clampedEnd = computeMotionBlurSubtimes(2.0, 30, 2.0, 4, 180);
  assert.equal(clampedEnd[3], 2.0);
});

test('buildCompatibilitySuggestions returns concrete alternatives without mutating input', () => {
  const settings = {
    resolution: '4K' as const,
    fps: 60,
    aspectRatio: '16:9' as const,
    format: 'mp4' as const,
    smoothRendering: true,
    motionBlur: false,
  };
  const suggestions = buildCompatibilitySuggestions(settings, {
    selectedFormatSupported: false,
    otherFormatSupported: true,
    otherFormat: 'webm',
    exceedsMaxRenderSize: false,
    maxRenderSize: 4096,
  });
  assert.ok(suggestions.length >= 2);
  assert.equal(settings.resolution, '4K');
  assert.equal(settings.fps, 60);
  assert.equal(settings.format, 'mp4');
});

test('buildExportFilename reflects project name, resolution, fps, and format', () => {
  assert.equal(buildExportFilename('Hero Intro!', '4K', 60, 'mp4'), 'hero-intro-4k-60fps.mp4');
  assert.equal(buildExportFilename('Demo', '1440p', 45, 'webm'), 'demo-1440p-45fps.webm');
});
