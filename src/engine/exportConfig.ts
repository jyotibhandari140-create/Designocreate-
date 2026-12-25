import {
  RESOLUTION_OPTIONS,
  getResolutionDimensions,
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
  patch: Partial<ExportSettings>;
}

export const EXPORT_RESOLUTIONS: readonly ResolutionPreset[] = [
  '360p',
  '480p',
  '720p',
  '1080p',
  '1440p',
  '4K',
] as const;

export const EXPORT_FPS_PRESETS: readonly number[] = [20, 24, 25, 30, 40, 50, 60] as const;

export const MIN_EXPORT_FPS = 20;
export const MAX_EXPORT_FPS = 60;

export const EXPORT_ASPECT_RATIOS: readonly { id: AspectRatio; label: string }[] = [
  { id: '16:9', label: '16:9' },
  { id: '9:16', label: '9:16' },
  { id: '1:1', label: '1:1' },
] as const;

export function getResolutionLabel(resolution: ResolutionPreset): string {
  return RESOLUTION_OPTIONS.find((r) => r.id === resolution)?.label ?? resolution;
}

export function getExportDimensions(
  aspectRatio: AspectRatio,
  resolution: ResolutionPreset,
): { width: number; height: number } {
  return getResolutionDimensions(aspectRatio, resolution);
}

export function clampExportFps(fps: number): number {
  if (!Number.isFinite(fps)) return 30;
  return Math.max(MIN_EXPORT_FPS, Math.min(MAX_EXPORT_FPS, Math.round(fps)));
}

export function validateExportFps(raw: string): { valid: boolean; value: number | null; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { valid: false, value: null, error: `Enter an FPS value between ${MIN_EXPORT_FPS} and ${MAX_EXPORT_FPS}.` };
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return { valid: false, value: null, error: 'FPS must be a whole number.' };
  }
  if (parsed < MIN_EXPORT_FPS || parsed > MAX_EXPORT_FPS) {
    return {
      valid: false,
      value: null,
      error: `FPS must be between ${MIN_EXPORT_FPS} and ${MAX_EXPORT_FPS}.`,
    };
  }
  return { valid: true, value: parsed };
}

/**
 * Computes a sensible target video bitrate scaled to pixel rate (width * height * fps).
 * Prevents under-bitrating 1440p / 4K60 or starving 360p.
 */
export function computeVideoBitrate(
  width: number,
  height: number,
  fps: number,
  format: ExportFormat,
): number {
  const safeW = Math.max(2, width);
  const safeH = Math.max(2, height);
  const safeFps = clampExportFps(fps);
  const pixelsPerSec = safeW * safeH * safeFps;
  // Slightly lower bpp at very high resolutions/frame rates (temporal efficiency)
  // MP4 H.264: ~0.095–0.14 bpp; VP9 WebM: ~0.075–0.11 bpp
  const baseBpp =
    pixelsPerSec >= 3840 * 2160 * 50
      ? 0.088
      : pixelsPerSec >= 3840 * 2160 * 24
        ? 0.1
        : pixelsPerSec >= 2560 * 1440 * 24
          ? 0.105
          : pixelsPerSec >= 1920 * 1080 * 24
            ? 0.115
            : 0.135;
  const formatFactor = format === 'webm' ? 0.82 : 1;
  const raw = Math.round((pixelsPerSec * baseBpp * formatFactor) / 100_000) * 100_000;
  return Math.max(1_000_000, Math.min(60_000_000, raw));
}

export function formatBitrateMbps(bitrate: number): string {
  return `${(bitrate / 1_000_000).toFixed(bitrate >= 10_000_000 ? 1 : 1)} Mbps`;
}

/**
 * Returns H.264 AVC codec strings ordered by level capacity matching the target pixel rate.
 * Crucial: 1440p & 4K require Level 5.0/5.1/5.2; older Level 4.0/4.2 strings fail isConfigSupported.
 */
export function getH264CodecCandidates(width: number, height: number, fps: number): string[] {
  const safeW = Math.max(2, width);
  const safeH = Math.max(2, height);
  const safeFps = clampExportFps(fps);
  const maxDim = Math.max(safeW, safeH);
  const pixels = safeW * safeH;
  const pxPerSec = pixels * safeFps;

  // Approximate H.264 max macroblock/pixel limits per level:
  // L5.2: 3840x2160@60 (530M px/s) -> 0x34
  // L5.1: 3840x2160@30 / 2560x1440@60 (251M px/s) -> 0x33
  // L5.0: 2560x1440@30 (150M px/s) -> 0x32
  // L4.2: 1920x1080@60 (133M px/s) -> 0x2a
  // L4.0: 1920x1080@30 / 1280x720@60 (62M px/s) -> 0x28
  // L3.1: 1280x720@30 (27M px/s) -> 0x1f
  const ordered: string[] = [];

  if (maxDim > 2560 || pixels > 2560 * 1440 || pxPerSec > 250_000_000) {
    if (pxPerSec > 260_000_000) {
      ordered.push('avc1.640034', 'avc1.4d0034', 'avc1.420034', 'avc1.640033', 'avc1.4d0033');
    } else {
      ordered.push('avc1.640033', 'avc1.640034', 'avc1.4d0033', 'avc1.4d0034', 'avc1.420033');
    }
  } else if (maxDim > 1920 || pixels > 1920 * 1080 || pxPerSec > 134_000_000) {
    if (pxPerSec > 150_000_000) {
      ordered.push('avc1.640033', 'avc1.640034', 'avc1.4d0033', 'avc1.640032', 'avc1.4d0032');
    } else {
      ordered.push('avc1.640032', 'avc1.640033', 'avc1.4d0032', 'avc1.4d0033', 'avc1.640034');
    }
  } else if (pxPerSec > 63_000_000) {
    ordered.push('avc1.64002a', 'avc1.4d002a', 'avc1.640032', 'avc1.640033', 'avc1.42002a');
  } else if (maxDim > 1280 || pxPerSec > 28_000_000) {
    ordered.push('avc1.640028', 'avc1.64002a', 'avc1.4d0028', 'avc1.4d002a', 'avc1.420028');
  } else {
    ordered.push('avc1.64001f', 'avc1.640028', 'avc1.4d001f', 'avc1.4d0028', 'avc1.42001f');
  }

  return Array.from(new Set(ordered));
}

/**
 * Returns VP9/VP8 codec strings ordered by level capacity matching the target pixel rate.
 */
export function getVp9CodecCandidates(width: number, height: number, fps: number): string[] {
  const safeW = Math.max(2, width);
  const safeH = Math.max(2, height);
  const safeFps = clampExportFps(fps);
  const maxDim = Math.max(safeW, safeH);
  const pixels = safeW * safeH;
  const pxPerSec = pixels * safeFps;

  const ordered: string[] = [];
  if (maxDim > 2560 || pixels > 2560 * 1440 || pxPerSec > 250_000_000) {
    ordered.push('vp09.00.51.08', 'vp09.00.52.08', 'vp09.00.50.08');
  } else if (maxDim > 1920 || pixels > 1920 * 1080 || pxPerSec > 134_000_000) {
    ordered.push('vp09.00.50.08', 'vp09.00.51.08', 'vp09.00.41.08');
  } else if (pxPerSec > 63_000_000) {
    ordered.push('vp09.00.41.08', 'vp09.00.50.08', 'vp09.00.40.08');
  } else if (maxDim > 1280 || pxPerSec > 28_000_000) {
    ordered.push('vp09.00.40.08', 'vp09.00.41.08', 'vp09.00.31.08');
  } else {
    ordered.push('vp09.00.31.08', 'vp09.00.30.08', 'vp09.00.10.08');
  }

  // Only include VP8 fallback as last resort — WebCodecs checks if size/fps are supported.
  ordered.push('vp8');
  return Array.from(new Set(ordered));
}

export function sanitizeExportFilename(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return cleaned || 'designocreate-export';
}

export function buildExportFilename(
  projectName: string,
  resolution: ResolutionPreset,
  fps: number,
  format: ExportFormat,
): string {
  const resSlug = resolution.toLowerCase();
  const safeFps = clampExportFps(fps);
  return `${sanitizeExportFilename(projectName)}-${resSlug}-${safeFps}fps.${format}`;
}

/**
 * Exact frame timestamp & duration in integer microseconds to guarantee zero timing drift
 * at any frame rate (20, 24, 25, 30, 40, 50, 60, or custom integer FPS).
 */
export function getFrameTimingUs(frameIndex: number, fps: number): { timestamp: number; duration: number } {
  const safeFps = clampExportFps(fps);
  const start = Math.round((frameIndex * 1_000_000) / safeFps);
  const end = Math.round(((frameIndex + 1) * 1_000_000) / safeFps);
  return { timestamp: start, duration: Math.max(1, end - start) };
}

/**
 * Temporal sub-frame sample times for true motion blur (180-degree shutter interval).
 */
export function computeMotionBlurSubtimes(
  frameTime: number,
  fps: number,
  duration: number,
  samples = 4,
  shutterAngleDeg = 180,
): number[] {
  const safeFps = clampExportFps(fps);
  const count = Math.max(1, Math.round(samples));
  if (count === 1) return [Math.max(0, Math.min(duration, frameTime))];
  const shutterDuration = (shutterAngleDeg / 360) / safeFps;
  const startOffset = -shutterDuration * 0.5;
  const times: number[] = [];
  for (let i = 0; i < count; i++) {
    const t = frameTime + startOffset + (shutterDuration * i) / (count - 1);
    times.push(Math.max(0, Math.min(duration, t)));
  }
  return times;
}

/**
 * Suggests concrete lower-demand alternatives when the user's selected settings are unsupported.
 * Never mutates settings silently.
 */
export function buildCompatibilitySuggestions(
  settings: ExportSettings,
  flags: {
    selectedFormatSupported: boolean;
    otherFormatSupported: boolean;
    otherFormat: ExportFormat;
    exceedsMaxRenderSize: boolean;
    maxRenderSize: number | null;
  },
): ExportAlternative[] {
  if (flags.selectedFormatSupported && !flags.exceedsMaxRenderSize) return [];

  const suggestions: ExportAlternative[] = [];
  const resIdx = EXPORT_RESOLUTIONS.indexOf(settings.resolution);

  if (!flags.exceedsMaxRenderSize && flags.otherFormatSupported) {
    suggestions.push({
      label: `Switch to ${flags.otherFormat.toUpperCase()}`,
      description: `Keep ${settings.resolution} at ${settings.fps} FPS using ${flags.otherFormat.toUpperCase()}.`,
      patch: { format: flags.otherFormat },
    });
  }

  if (!flags.exceedsMaxRenderSize && settings.fps > 30) {
    suggestions.push({
      label: `${settings.resolution} · 30 FPS`,
      description: 'Keep the same resolution with lower encoder pixel rate.',
      patch: { fps: 30 },
    });
  }

  if (resIdx > 0) {
    const fallbackRes: ResolutionPreset[] = [];
    for (let i = resIdx - 1; i >= 0; i--) {
      const candidate = EXPORT_RESOLUTIONS[i];
      if (!flags.exceedsMaxRenderSize || !flags.maxRenderSize) {
        fallbackRes.push(candidate);
      } else {
        const d = getExportDimensions(settings.aspectRatio, candidate);
        if (Math.max(d.width, d.height) <= flags.maxRenderSize) {
          fallbackRes.push(candidate);
        }
      }
      if (fallbackRes.length >= 2) break;
    }

    for (const candidate of fallbackRes) {
      suggestions.push({
        label: `${candidate} · ${settings.fps} FPS`,
        description: `Lower resolution to ${candidate} while keeping ${settings.fps} FPS.`,
        patch: { resolution: candidate },
      });
    }
  }

  if (suggestions.length === 0 && (settings.resolution !== '1080p' || settings.fps !== 30)) {
    suggestions.push({
      label: '1080p · 30 FPS',
      description: 'Widely supported Full HD preset.',
      patch: { resolution: '1080p', fps: 30 },
    });
  }

  return suggestions.slice(0, 3);
}

// ---------------------------------------------------------------------------
// Binary container metadata parsers (used to verify real exported MP4 / WebM)
// ---------------------------------------------------------------------------

export interface ParsedVideoMetadata {
  container: 'mp4' | 'webm' | 'unknown';
  width: number;
  height: number;
  durationSeconds: number;
  fps: number | null;
  frameCount: number | null;
  hasAudio: boolean;
  codecHint: string | null;
}

function readAscii(view: DataView, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(view.getUint8(offset + i));
  }
  return out;
}

function readUint64(view: DataView, offset: number): number {
  const hi = view.getUint32(offset, false);
  const lo = view.getUint32(offset + 4, false);
  return hi * 0x1_0000_0000 + lo;
}

interface BoxRange {
  type: string;
  start: number;
  contentStart: number;
  end: number;
}

function iterMp4Boxes(view: DataView, start: number, end: number): BoxRange[] {
  const boxes: BoxRange[] = [];
  let offset = start;
  while (offset + 8 <= end) {
    let size = view.getUint32(offset, false);
    const type = readAscii(view, offset + 4, 4);
    let headerSize = 8;
    if (size === 1) {
      if (offset + 16 > end) break;
      size = readUint64(view, offset + 8);
      headerSize = 16;
    } else if (size === 0) {
      size = end - offset;
    }
    if (size < headerSize || offset + size > end) break;
    boxes.push({ type, start: offset, contentStart: offset + headerSize, end: offset + size });
    offset += size;
  }
  return boxes;
}

function findNestedBox(view: DataView, start: number, end: number, path: string[]): BoxRange | null {
  let current = iterMp4Boxes(view, start, end);
  for (let i = 0; i < path.length; i++) {
    const match = current.find((b) => b.type === path[i]);
    if (!match) return null;
    if (i === path.length - 1) return match;
    current = iterMp4Boxes(view, match.contentStart, match.end);
  }
  return null;
}

export function parseMp4Metadata(bytes: Uint8Array): ParsedVideoMetadata {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const moov = iterMp4Boxes(view, 0, view.byteLength).find((b) => b.type === 'moov');
  if (!moov) {
    return {
      container: 'unknown',
      width: 0,
      height: 0,
      durationSeconds: 0,
      fps: null,
      frameCount: null,
      hasAudio: false,
      codecHint: null,
    };
  }

  let width = 0;
  let height = 0;
  let durationSeconds = 0;
  let fps: number | null = null;
  let frameCount: number | null = null;
  let hasAudio = false;
  let codecHint: string | null = null;

  const moovChildren = iterMp4Boxes(view, moov.contentStart, moov.end);
  const mvhd = moovChildren.find((b) => b.type === 'mvhd');
  if (mvhd) {
    const version = view.getUint8(mvhd.contentStart);
    if (version === 1) {
      const timescale = view.getUint32(mvhd.contentStart + 20, false);
      const dur = readUint64(view, mvhd.contentStart + 24);
      if (timescale > 0) durationSeconds = dur / timescale;
    } else {
      const timescale = view.getUint32(mvhd.contentStart + 12, false);
      const dur = view.getUint32(mvhd.contentStart + 16, false);
      if (timescale > 0) durationSeconds = dur / timescale;
    }
  }

  for (const trak of moovChildren.filter((b) => b.type === 'trak')) {
    const hdlr = findNestedBox(view, trak.contentStart, trak.end, ['mdia', 'hdlr']);
    const handlerType = hdlr && hdlr.end >= hdlr.contentStart + 12
      ? readAscii(view, hdlr.contentStart + 8, 4)
      : '';

    if (handlerType === 'soun') {
      hasAudio = true;
      continue;
    }

    if (handlerType === 'vide') {
      const tkhd = findNestedBox(view, trak.contentStart, trak.end, ['tkhd']);
      if (tkhd) {
        const version = view.getUint8(tkhd.contentStart);
        const wOff = version === 1 ? tkhd.contentStart + 88 : tkhd.contentStart + 76;
        if (wOff + 8 <= tkhd.end) {
          width = Math.round(view.getUint32(wOff, false) / 65536);
          height = Math.round(view.getUint32(wOff + 4, false) / 65536);
        }
      }

      let trackTimescale = 0;
      let trackDuration = 0;
      const mdhd = findNestedBox(view, trak.contentStart, trak.end, ['mdia', 'mdhd']);
      if (mdhd) {
        const version = view.getUint8(mdhd.contentStart);
        if (version === 1) {
          trackTimescale = view.getUint32(mdhd.contentStart + 20, false);
          trackDuration = readUint64(view, mdhd.contentStart + 24);
        } else {
          trackTimescale = view.getUint32(mdhd.contentStart + 12, false);
          trackDuration = view.getUint32(mdhd.contentStart + 16, false);
        }
        if (trackTimescale > 0 && durationSeconds === 0) {
          durationSeconds = trackDuration / trackTimescale;
        }
      }

      const stts = findNestedBox(view, trak.contentStart, trak.end, ['mdia', 'minf', 'stbl', 'stts']);
      if (stts && stts.contentStart + 8 <= stts.end) {
        const entryCount = view.getUint32(stts.contentStart + 4, false);
        let samples = 0;
        let totalDelta = 0;
        let pos = stts.contentStart + 8;
        for (let i = 0; i < entryCount && pos + 8 <= stts.end; i++) {
          const count = view.getUint32(pos, false);
          const delta = view.getUint32(pos + 4, false);
          samples += count;
          totalDelta += count * delta;
          pos += 8;
        }
        frameCount = samples;
        if (trackTimescale > 0 && totalDelta > 0 && samples > 0) {
          fps = Number(((samples * trackTimescale) / totalDelta).toFixed(3));
        }
      }

      const stsd = findNestedBox(view, trak.contentStart, trak.end, ['mdia', 'minf', 'stbl', 'stsd']);
      if (stsd && stsd.contentStart + 16 <= stsd.end) {
        const sampleEntry = iterMp4Boxes(view, stsd.contentStart + 8, stsd.end)[0];
        if (sampleEntry) {
          codecHint = sampleEntry.type;
          // Try extracting avcC profile/compat/level
          if (sampleEntry.type === 'avc1' && sampleEntry.contentStart + 78 <= sampleEntry.end) {
            const avcC = iterMp4Boxes(view, sampleEntry.contentStart + 78, sampleEntry.end).find(
              (b) => b.type === 'avcC',
            );
            if (avcC && avcC.contentStart + 4 <= avcC.end) {
              const p = view.getUint8(avcC.contentStart + 1).toString(16).padStart(2, '0');
              const c = view.getUint8(avcC.contentStart + 2).toString(16).padStart(2, '0');
              const l = view.getUint8(avcC.contentStart + 3).toString(16).padStart(2, '0');
              codecHint = `avc1.${p}${c}${l}`;
            }
          }
        }
      }
    }
  }

  return {
    container: 'mp4',
    width,
    height,
    durationSeconds: Number(durationSeconds.toFixed(4)),
    fps,
    frameCount,
    hasAudio,
    codecHint,
  };
}

function readEbmlVint(bytes: Uint8Array, offset: number, keepMarker: boolean): { value: number; length: number } | null {
  if (offset >= bytes.length) return null;
  const first = bytes[offset];
  if (first === 0) return null;
  let mask = 0x80;
  let length = 1;
  while (length <= 8 && (first & mask) === 0) {
    mask >>= 1;
    length++;
  }
  if (length > 8 || offset + length > bytes.length) return null;
  let value = keepMarker ? first : first & ~mask;
  for (let i = 1; i < length; i++) {
    value = value * 256 + bytes[offset + i];
  }
  return { value, length };
}

function readEbmlUint(bytes: Uint8Array, offset: number, size: number): number {
  let val = 0;
  for (let i = 0; i < size && offset + i < bytes.length; i++) {
    val = val * 256 + bytes[offset + i];
  }
  return val;
}

function readEbmlFloat(bytes: Uint8Array, offset: number, size: number): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, size);
  if (size === 4) return view.getFloat32(0, false);
  if (size === 8) return view.getFloat64(0, false);
  return 0;
}

export function parseWebmMetadata(bytes: Uint8Array): ParsedVideoMetadata {
  const result: ParsedVideoMetadata = {
    container: 'unknown',
    width: 0,
    height: 0,
    durationSeconds: 0,
    fps: null,
    frameCount: null,
    hasAudio: false,
    codecHint: null,
  };
  if (bytes.length < 4 || bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf || bytes[3] !== 0xa3) {
    return result;
  }
  result.container = 'webm';

  let timecodeScale = 1_000_000;
  let rawDuration = 0;
  let currentTrackType = 0;
  let currentCodec = '';
  let defaultDurationNs = 0;
  let clusterBlocks = 0;

  const walk = (start: number, end: number, depth: number) => {
    if (depth > 6) return;
    let pos = start;
    while (pos < end) {
      const id = readEbmlVint(bytes, pos, true);
      if (!id) break;
      const sz = readEbmlVint(bytes, pos + id.length, false);
      if (!sz) break;
      const contentStart = pos + id.length + sz.length;
      const isUnknownSize = sz.value === Math.pow(2, 7 * sz.length) - 1;
      const contentEnd = isUnknownSize ? end : Math.min(end, contentStart + sz.value);

      switch (id.value) {
        case 0x18538067: // Segment
        case 0x1549a966: // Info
        case 0x1654ae6b: // Tracks
        case 0xae: // TrackEntry
        case 0xe0: // Video
        case 0x1f43b675: // Cluster
          if (id.value === 0xae) {
            currentTrackType = 0;
            currentCodec = '';
            defaultDurationNs = 0;
          }
          walk(contentStart, contentEnd, depth + 1);
          break;
        case 0x2ad7b1: // TimecodeScale
          timecodeScale = readEbmlUint(bytes, contentStart, contentEnd - contentStart);
          break;
        case 0x4489: // Duration
          rawDuration = readEbmlFloat(bytes, contentStart, contentEnd - contentStart);
          break;
        case 0x83: // TrackType (1 = video, 2 = audio)
          currentTrackType = readEbmlUint(bytes, contentStart, contentEnd - contentStart);
          if (currentTrackType === 2) result.hasAudio = true;
          break;
        case 0x86: // CodecID
          currentCodec = new TextDecoder().decode(bytes.subarray(contentStart, contentEnd));
          if (currentTrackType === 1 || (!result.codecHint && currentCodec.startsWith('V_'))) {
            result.codecHint = currentCodec;
          }
          break;
        case 0x23e383: // DefaultDuration (ns per frame)
          defaultDurationNs = readEbmlUint(bytes, contentStart, contentEnd - contentStart);
          if (currentTrackType === 1 && defaultDurationNs > 0) {
            result.fps = Number((1_000_000_000 / defaultDurationNs).toFixed(3));
          }
          break;
        case 0xb0: // PixelWidth
          result.width = readEbmlUint(bytes, contentStart, contentEnd - contentStart);
          break;
        case 0xba: // PixelHeight
          result.height = readEbmlUint(bytes, contentStart, contentEnd - contentStart);
          break;
        case 0xa3: // SimpleBlock
          if (bytes[contentStart] === 0x81) {
            clusterBlocks++;
          }
          break;
        default:
          break;
      }

      if (contentEnd <= pos) break;
      pos = contentEnd;
    }
  };

  walk(0, bytes.length, 0);
  if (rawDuration > 0 && timecodeScale > 0) {
    result.durationSeconds = Number(((rawDuration * timecodeScale) / 1_000_000_000).toFixed(4));
  }
  if (clusterBlocks > 0) {
    result.frameCount = clusterBlocks;
    if (!result.fps && result.durationSeconds > 0) {
      result.fps = Number((clusterBlocks / result.durationSeconds).toFixed(3));
    }
  }
  return result;
}
