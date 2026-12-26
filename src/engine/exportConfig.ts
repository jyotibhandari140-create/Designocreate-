import {
  getResolutionDimensions,
  RESOLUTION_OPTIONS,
  type AspectRatio,
  type ResolutionPreset,
} from './types';

export type ExportFormat = 'mp4' | 'webm';

export interface ExportSettings {
  resolution: ResolutionPreset;
  fps: number;
  aspectRatio: AspectRatio;
  format: ExportFormat;
  smoothRendering: boolean;
  motionBlur: boolean;
}

export interface ExportAlternative {
  label: string;
  description: string;
  patch: Partial<Pick<ExportSettings, 'resolution' | 'fps' | 'aspectRatio' | 'format'>>;
}

export const MIN_EXPORT_FPS = 1;
export const MAX_EXPORT_FPS = 120;

export const EXPORT_RESOLUTIONS: readonly ResolutionPreset[] = RESOLUTION_OPTIONS.map((r) => r.id);

export const EXPORT_FPS_PRESETS: readonly number[] = [24, 25, 30, 48, 50, 60, 120];

export const EXPORT_ASPECT_RATIOS: readonly { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
];

export function clampExportFps(fps: number): number {
  if (!Number.isFinite(fps)) return 30;
  return Math.min(MAX_EXPORT_FPS, Math.max(MIN_EXPORT_FPS, Math.round(fps)));
}

export function validateExportFps(raw: string): {
  valid: boolean;
  value: number | null;
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {
      valid: false,
      value: null,
      error: `Enter a frame rate between ${MIN_EXPORT_FPS} and ${MAX_EXPORT_FPS} FPS.`,
    };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return {
      valid: false,
      value: null,
      error: 'Frame rate must be a whole number.',
    };
  }
  if (parsed < MIN_EXPORT_FPS || parsed > MAX_EXPORT_FPS) {
    return {
      valid: false,
      value: null,
      error: `Frame rate must be between ${MIN_EXPORT_FPS} and ${MAX_EXPORT_FPS} FPS.`,
    };
  }
  return { valid: true, value: parsed, error: null };
}

export function getExportDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset,
): { width: number; height: number } {
  return getResolutionDimensions(aspectRatio, resolution);
}

export function computeVideoBitrate(
  width: number,
  height: number,
  fps: number,
  format: ExportFormat,
): number {
  const pixels = Math.max(1, width * height);
  const fpsFactor = Math.max(0.5, Math.min(2.5, clampExportFps(fps) / 30));
  const bitsPerPixelAt30 = format === 'mp4' ? 4.2 : 3.4;
  const raw = Math.round(pixels * bitsPerPixelAt30 * fpsFactor);
  const minBps = 1_500_000;
  const maxBps = format === 'mp4' ? 45_000_000 : 38_000_000;
  return Math.min(maxBps, Math.max(minBps, raw));
}

export function formatBitrateMbps(bitrateBps: number): string {
  if (!Number.isFinite(bitrateBps) || bitrateBps <= 0) return '0.0 Mbps';
  return `${(bitrateBps / 1_000_000).toFixed(1)} Mbps`;
}

export function getH264CodecCandidates(width: number, height: number, fps: number): string[] {
  const macroblocks = Math.ceil(width / 16) * Math.ceil(height / 16);
  const mbPerSec = macroblocks * clampExportFps(fps);
  // High Profile first, then Main, then Baseline across Levels 5.2 / 5.1 / 4.2 / 4.0 / 3.1
  if (macroblocks > 8704 || mbPerSec > 522_240) {
    return [
      'avc1.640034', // High L5.2
      'avc1.640033', // High L5.1
      'avc1.4d0034', // Main L5.2
      'avc1.4d0033', // Main L5.1
      'avc1.42e033', // Constrained Baseline L5.1
    ];
  }
  return [
    'avc1.64002a', // High L4.2
    'avc1.640028', // High L4.0
    'avc1.640033', // High L5.1
    'avc1.4d002a', // Main L4.2
    'avc1.4d0028', // Main L4.0
    'avc1.42e01f', // Constrained Baseline L3.1
  ];
}

export function getVp9CodecCandidates(width: number, height: number, fps: number): string[] {
  const pixelsPerSec = width * height * clampExportFps(fps);
  if (pixelsPerSec > 1920 * 1080 * 60) {
    return [
      'vp09.00.51.08', // Profile 0, Level 5.1, 8-bit
      'vp09.00.50.08',
      'vp09.00.41.08',
      'vp8',
    ];
  }
  return [
    'vp09.00.41.08', // Profile 0, Level 4.1, 8-bit
    'vp09.00.40.08',
    'vp09.00.50.08',
    'vp8',
  ];
}

export function getFrameTimingUs(
  frameIndex: number,
  fps: number,
): { timestamp: number; duration: number } {
  const safeFps = clampExportFps(fps);
  const startUs = Math.round((frameIndex * 1_000_000) / safeFps);
  const nextUs = Math.round(((frameIndex + 1) * 1_000_000) / safeFps);
  return {
    timestamp: startUs,
    duration: Math.max(1, nextUs - startUs),
  };
}

export function computeMotionBlurSubtimes(
  frameTime: number,
  fps: number,
  duration: number,
  sampleCount: number,
  shutterAngleDeg: number,
): number[] {
  const safeFps = clampExportFps(fps);
  const count = Math.max(1, Math.round(sampleCount));
  if (count === 1 || shutterAngleDeg <= 0) {
    return [Math.max(0, Math.min(duration, frameTime))];
  }
  const shutterWindow = (Math.min(360, shutterAngleDeg) / 360) * (1 / safeFps);
  const startOffset = -shutterWindow * 0.5;
  const step = shutterWindow / (count - 1);
  const result: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = frameTime + startOffset + i * step;
    result.push(Math.max(0, Math.min(duration, t)));
  }
  return result;
}

export function buildExportFilename(
  projectName: string,
  resolution: ResolutionPreset,
  fps: number,
  format: ExportFormat,
): string {
  const slug =
    projectName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'designocreate-project';
  return `${slug}-${resolution}-${clampExportFps(fps)}fps.${format}`;
}

export function buildCompatibilitySuggestions(
  settings: ExportSettings,
  capabilities: {
    selectedFormatSupported: boolean;
    otherFormatSupported: boolean;
    otherFormat: ExportFormat;
    exceedsMaxRenderSize: boolean;
    maxRenderSize: number | null;
  },
): ExportAlternative[] {
  if (capabilities.selectedFormatSupported) return [];

  const suggestions: ExportAlternative[] = [];

  if (capabilities.otherFormatSupported && !capabilities.exceedsMaxRenderSize) {
    suggestions.push({
      label: `Switch to ${capabilities.otherFormat.toUpperCase()}`,
      description: `Use ${capabilities.otherFormat.toUpperCase()} while keeping ${settings.resolution} at ${settings.fps} FPS.`,
      patch: { format: capabilities.otherFormat },
    });
  }

  const resOrder: ResolutionPreset[] = ['4K', '1440p', '1080p', '720p', '480p', '360p'];
  const currentIdx = resOrder.indexOf(settings.resolution);
  for (let i = Math.max(0, currentIdx + 1); i < resOrder.length; i++) {
    const candidateRes = resOrder[i];
    const dims = getExportDimensions(settings.aspectRatio, candidateRes);
    if (
      capabilities.maxRenderSize === null ||
      Math.max(dims.width, dims.height) <= capabilities.maxRenderSize
    ) {
      suggestions.push({
        label: `Try ${candidateRes}`,
        description: `Switch resolution to ${candidateRes} (${dims.width}×${dims.height}).`,
        patch: { resolution: candidateRes },
      });
      break;
    }
  }

  if (settings.fps > 30) {
    suggestions.push({
      label: 'Try 30 FPS',
      description: 'Lower frame rate to 30 FPS for broader encoder compatibility.',
      patch: { fps: 30 },
    });
  }

  if (settings.format === 'mp4') {
    suggestions.push({
      label: 'Try 720p WebM',
      description: 'Export 720p WebM with wide browser encoder support.',
      patch: { resolution: '720p', format: 'webm', fps: Math.min(30, settings.fps) },
    });
  }

  return suggestions.slice(0, 3);
}
