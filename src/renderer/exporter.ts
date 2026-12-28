import { ArrayBufferTarget as Mp4Target, Muxer as Mp4Muxer } from 'mp4-muxer';
import { ArrayBufferTarget as WebmTarget, Muxer as WebmMuxer } from 'webm-muxer';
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
  type ExportAlternative,
  type ExportFormat,
  type ExportSettings,
} from '../engine/exportConfig';
import { getEffectiveTrimRange } from '../engine/timelineMath';
import { getEffectiveLayerAudioGain } from '../engine/tracks';
import type { AudioLayer, Project, VideoLayer } from '../engine/types';
import { DesignocreateRenderer } from './sceneEngine';

export type { ExportAlternative, ExportFormat, ExportSettings };

export interface ExportCapabilities {
  width: number;
  height: number;
  fps: number;
  webCodecs: boolean;
  audioEncoder: boolean;
  maxRenderSize: number | null;
  exceedsMaxRenderSize: boolean;
  glReason: string | null;
  mp4Supported: boolean;
  mp4Codec: string | null;
  mp4Bitrate: number;
  mp4Reason: string | null;
  mp4AudioSupported: boolean;
  webmSupported: boolean;
  webmCodec: string | null;
  webmBitrate: number;
  webmReason: string | null;
  webmAudioSupported: boolean;
  mediaRecorderWebm: boolean;
  selectedSupported: boolean;
  selectedReason: string | null;
  suggestions: ExportAlternative[];
  recommendedFormat: ExportFormat;
}

export interface ExportProgress {
  frame: number;
  totalFrames: number;
  percent: number;
  phase: 'preparing' | 'rendering' | 'audio' | 'finalizing';
  encoderLabel: string;
  elapsedSeconds: number;
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  mimeType: string;
  width: number;
  height: number;
  fps: number;
  duration: number;
  totalFrames: number;
  bitrate: number;
  codec: string;
  encoderLabel: string;
  hasAudio: boolean;
  audioNote: string | null;
  smoothRendering: boolean;
  motionBlur: boolean;
  supersampled: boolean;
}

const AUDIO_SAMPLE_RATE = 48_000;
const AUDIO_CHANNELS = 2;
const AAC_BITRATE = 192_000;
const OPUS_BITRATE = 160_000;

let cachedMaxRenderSize: number | null | undefined = undefined;

function probeMaxWebGlRenderSize(): number | null {
  if (typeof document === 'undefined') return null;
  if (cachedMaxRenderSize !== undefined) return cachedMaxRenderSize;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (!gl) {
      cachedMaxRenderSize = null;
      return null;
    }
    const maxRb = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096);
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE) || 4096);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    cachedMaxRenderSize = Math.max(512, Math.min(maxRb, maxTex));
    return cachedMaxRenderSize;
  } catch {
    cachedMaxRenderSize = null;
    return null;
  }
}

async function pickSupportedVideoCodec(
  candidates: string[],
  width: number,
  height: number,
  fps: number,
  bitrate: number,
): Promise<{ codec: string | null; lastError: string | null }> {
  if (typeof VideoEncoder !== 'function') {
    return { codec: null, lastError: 'WebCodecs VideoEncoder is not available in this browser.' };
  }
  let lastError: string | null = null;
  for (const codec of candidates) {
    try {
      const check = await VideoEncoder.isConfigSupported({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });
      if (check.supported) {
        return { codec, lastError: null };
      }
      lastError = `Encoder rejected ${codec} at ${width}×${height} ${fps} FPS.`;
    } catch (err) {
      lastError = err instanceof Error ? err.message : `Codec check failed for ${codec}.`;
    }
  }
  return { codec: null, lastError };
}

async function checkAudioCodecSupported(format: ExportFormat): Promise<boolean> {
  if (typeof AudioEncoder !== 'function' || typeof AudioData !== 'function') return false;
  const codec = format === 'mp4' ? 'mp4a.40.2' : 'opus';
  const bitrate = format === 'mp4' ? AAC_BITRATE : OPUS_BITRATE;
  try {
    const res = await AudioEncoder.isConfigSupported({
      codec,
      sampleRate: AUDIO_SAMPLE_RATE,
      numberOfChannels: AUDIO_CHANNELS,
      bitrate,
    });
    return Boolean(res.supported);
  } catch {
    return false;
  }
}

export async function detectExportCapabilities(settings: ExportSettings): Promise<ExportCapabilities> {
  const dims = getExportDimensions(settings.aspectRatio, settings.resolution);
  const fps = clampExportFps(settings.fps);
  const hasWebCodecs = typeof window !== 'undefined' && typeof window.VideoEncoder === 'function';
  const hasAudioEncoder =
    typeof window !== 'undefined' &&
    typeof window.AudioEncoder === 'function' &&
    typeof window.AudioData === 'function';

  const maxRenderSize = probeMaxWebGlRenderSize();
  const maxRequestedDim = Math.max(dims.width, dims.height);
  const exceedsMaxRenderSize = maxRenderSize !== null && maxRequestedDim > maxRenderSize;
  const glReason = exceedsMaxRenderSize
    ? `This device's WebGL limit is ${maxRenderSize}px, which is smaller than ${dims.width}×${dims.height}.`
    : null;

  const mp4Bitrate = computeVideoBitrate(dims.width, dims.height, fps, 'mp4');
  const webmBitrate = computeVideoBitrate(dims.width, dims.height, fps, 'webm');

  const h264Candidates = getH264CodecCandidates(dims.width, dims.height, fps);
  const vp9Candidates = getVp9CodecCandidates(dims.width, dims.height, fps);

  const [mp4Probe, webmProbe, mp4AudioSupported, webmAudioSupported] = await Promise.all([
    exceedsMaxRenderSize
      ? Promise.resolve({ codec: null, lastError: glReason })
      : pickSupportedVideoCodec(h264Candidates, dims.width, dims.height, fps, mp4Bitrate),
    exceedsMaxRenderSize
      ? Promise.resolve({ codec: null, lastError: glReason })
      : pickSupportedVideoCodec(vp9Candidates, dims.width, dims.height, fps, webmBitrate),
    checkAudioCodecSupported('mp4'),
    checkAudioCodecSupported('webm'),
  ]);

  const mediaRecorderWebm =
    typeof window !== 'undefined' &&
    typeof window.MediaRecorder === 'function' &&
    (MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ||
      MediaRecorder.isTypeSupported('video/webm;codecs=vp8') ||
      MediaRecorder.isTypeSupported('video/webm'));

  const mp4Supported = Boolean(mp4Probe.codec) && !exceedsMaxRenderSize;
  const webmWebCodecsSupported = Boolean(webmProbe.codec) && !exceedsMaxRenderSize;
  const webmSupported = webmWebCodecsSupported || (mediaRecorderWebm && !exceedsMaxRenderSize);

  const mp4Reason = mp4Supported
    ? null
    : glReason ??
      (hasWebCodecs
        ? `H.264 MP4 encoding is unsupported at ${dims.width}×${dims.height} ${fps} FPS on this device (${mp4Probe.lastError ?? 'encoder level exceeded'}).`
        : 'WebCodecs MP4 encoding is not supported by this browser.');

  const webmReason = webmSupported
    ? null
    : glReason ??
      (hasWebCodecs
        ? `WebM VP9/VP8 encoding is unsupported at ${dims.width}×${dims.height} ${fps} FPS on this device (${webmProbe.lastError ?? 'encoder limit exceeded'}).`
        : 'Neither WebCodecs nor MediaRecorder WebM encoding is supported by this browser.');

  const selectedSupported = settings.format === 'mp4' ? mp4Supported : webmSupported;
  const selectedReason = settings.format === 'mp4' ? mp4Reason : webmReason;
  const otherFormat: ExportFormat = settings.format === 'mp4' ? 'webm' : 'mp4';
  const otherFormatSupported = otherFormat === 'mp4' ? mp4Supported : webmSupported;

  const suggestions = buildCompatibilitySuggestions(settings, {
    selectedFormatSupported: selectedSupported,
    otherFormatSupported,
    otherFormat,
    exceedsMaxRenderSize,
    maxRenderSize,
  });

  return {
    width: dims.width,
    height: dims.height,
    fps,
    webCodecs: hasWebCodecs,
    audioEncoder: hasAudioEncoder,
    maxRenderSize,
    exceedsMaxRenderSize,
    glReason,
    mp4Supported,
    mp4Codec: mp4Probe.codec,
    mp4Bitrate,
    mp4Reason,
    mp4AudioSupported,
    webmSupported,
    webmCodec: webmProbe.codec,
    webmBitrate,
    webmReason,
    webmAudioSupported,
    mediaRecorderWebm,
    selectedSupported,
    selectedReason,
    suggestions,
    recommendedFormat: mp4Supported ? 'mp4' : 'webm',
  };
}

function getActiveAudioSources(project: Project): Array<AudioLayer | VideoLayer> {
  return project.layers.filter((layer): layer is AudioLayer | VideoLayer => {
    if (!layer.visible) return false;
    if (layer.outPoint <= layer.inPoint) return false;
    if (layer.type === 'audio') {
      return !layer.content.muted && Boolean(layer.content.src);
    }
    if (layer.type === 'video') {
      return !layer.content.muted && Boolean(layer.content.src);
    }
    return false;
  });
}

async function decodeSourceBuffer(
  offlineCtx: OfflineAudioContext,
  src: string,
): Promise<AudioBuffer | null> {
  try {
    const resp = await fetch(src);
    if (!resp.ok) return null;
    const raw = await resp.arrayBuffer();
    if (raw.byteLength === 0) return null;
    return await offlineCtx.decodeAudioData(raw.slice(0));
  } catch {
    return null;
  }
}

async function mixProjectAudio(
  project: Project,
  duration: number,
  signal: AbortSignal,
): Promise<{ buffer: AudioBuffer | null; hadSources: boolean; note: string | null }> {
  const sources = getActiveAudioSources(project);
  if (sources.length === 0) {
    return { buffer: null, hadSources: false, note: null };
  }
  if (typeof OfflineAudioContext !== 'function') {
    return {
      buffer: null,
      hadSources: true,
      note: 'AudioTrack skipped: OfflineAudioContext is unavailable in this browser.',
    };
  }

  const totalFrames = Math.max(1, Math.ceil(duration * AUDIO_SAMPLE_RATE));
  const offline = new OfflineAudioContext(AUDIO_CHANNELS, totalFrames, AUDIO_SAMPLE_RATE);
  let scheduledCount = 0;

  for (const layer of sources) {
    if (signal.aborted) {
      throw new DOMException('Export cancelled', 'AbortError');
    }
    const decoded = await decodeSourceBuffer(offline, layer.content.src);
    if (!decoded) continue;

    const trimRange = getEffectiveTrimRange(layer.content);
    const clipStart = Math.max(0, layer.inPoint);
    const clipEnd = Math.min(duration, layer.outPoint);
    const clipDur = clipEnd - clipStart;
    if (clipDur <= 0.001) continue;

    const safeStart = Math.max(0, Math.min(decoded.duration, trimRange.trimStart));
    const safeEnd = Math.max(safeStart, Math.min(decoded.duration, trimRange.trimEnd));
    const usableSrcLen = safeEnd - safeStart;
    if (usableSrcLen <= 0.001) continue;

    const gainNode = offline.createGain();
    const volume = getEffectiveLayerAudioGain(layer, project.tracks, project.audioSettings);
    if (volume <= 0.001) continue;
    gainNode.gain.value = volume;
    gainNode.connect(offline.destination);

    if (layer.type === 'video') {
      const rate = Math.max(0.25, Math.min(4, layer.content.playbackRate || 1));
      const loopSegmentCompDur = usableSrcLen / rate;
      if (layer.content.endBehavior === 'loop' && clipDur > loopSegmentCompDur) {
        let cursor = clipStart;
        while (cursor < clipEnd - 0.001) {
          const segDur = Math.min(loopSegmentCompDur, clipEnd - cursor);
          const node = offline.createBufferSource();
          node.buffer = decoded;
          node.playbackRate.value = rate;
          node.connect(gainNode);
          node.start(cursor, safeStart, segDur * rate);
          cursor += segDur;
          scheduledCount++;
        }
      } else {
        const playDur = Math.min(clipDur, loopSegmentCompDur);
        const node = offline.createBufferSource();
        node.buffer = decoded;
        node.playbackRate.value = rate;
        node.connect(gainNode);
        node.start(clipStart, safeStart, playDur * rate);
        scheduledCount++;
      }
    } else {
      const playDur = Math.min(clipDur, usableSrcLen);
      const node = offline.createBufferSource();
      node.buffer = decoded;
      node.connect(gainNode);
      node.start(clipStart, safeStart, playDur);
      scheduledCount++;
    }
  }

  if (scheduledCount === 0) {
    return {
      buffer: null,
      hadSources: true,
      note: 'No decodable audio tracks were found in active clips.',
    };
  }

  const rendered = await offline.startRendering();
  return { buffer: rendered, hadSources: true, note: null };
}

async function encodeAudioBufferToMuxer(
  audioBuffer: AudioBuffer,
  format: ExportFormat,
  addChunk: (chunk: EncodedAudioChunk, meta?: EncodedAudioChunkMetadata) => void,
  signal: AbortSignal,
): Promise<void> {
  const codec = format === 'mp4' ? 'mp4a.40.2' : 'opus';
  const bitrate = format === 'mp4' ? AAC_BITRATE : OPUS_BITRATE;
  let audioError: Error | null = null;

  const encoder = new AudioEncoder({
    output: (chunk, meta) => addChunk(chunk, meta),
    error: (err) => {
      audioError = err instanceof Error ? err : new Error(String(err));
    },
  });

  encoder.configure({
    codec,
    sampleRate: audioBuffer.sampleRate,
    numberOfChannels: audioBuffer.numberOfChannels,
    bitrate,
  });

  const chunkFrames = 1024;
  const totalFrames = audioBuffer.length;
  const channels = audioBuffer.numberOfChannels;
  const channelData: Float32Array[] = [];
  for (let c = 0; c < channels; c++) {
    channelData.push(audioBuffer.getChannelData(c));
  }

  try {
    for (let offset = 0; offset < totalFrames; offset += chunkFrames) {
      if (signal.aborted) {
        encoder.close();
        throw new DOMException('Export cancelled', 'AbortError');
      }
      if (audioError) throw audioError;

      const count = Math.min(chunkFrames, totalFrames - offset);
      const planar = new Float32Array(count * channels);
      for (let c = 0; c < channels; c++) {
        planar.set(channelData[c].subarray(offset, offset + count), c * count);
      }

      const audioData = new AudioData({
        format: 'f32-planar',
        sampleRate: audioBuffer.sampleRate,
        numberOfFrames: count,
        numberOfChannels: channels,
        timestamp: Math.round((offset * 1_000_000) / audioBuffer.sampleRate),
        data: planar,
      });

      encoder.encode(audioData);
      audioData.close();

      if (encoder.encodeQueueSize > 16) {
        await new Promise<void>((resolve) => {
          const check = () => {
            if (signal.aborted || encoder.encodeQueueSize <= 8) resolve();
            else setTimeout(check, 2);
          };
          check();
        });
      }
    }

    await encoder.flush();
    if (audioError) throw audioError;
  } finally {
    if (encoder.state !== 'closed') {
      encoder.close();
    }
  }
}

async function waitForQueueCapacity(encoder: VideoEncoder, signal: AbortSignal): Promise<void> {
  if (encoder.encodeQueueSize <= 8) return;
  await new Promise<void>((resolve) => {
    const check = () => {
      if (signal.aborted || encoder.state === 'closed' || encoder.encodeQueueSize <= 4) {
        resolve();
      } else {
        setTimeout(check, 4);
      }
    };
    check();
  });
}

function getSupersampleScale(
  width: number,
  height: number,
  smoothRendering: boolean,
  maxRenderSize: number,
): number {
  if (!smoothRendering) return 1;
  // Supersample 1.5x for <=1080p when within GPU limits; keep 1440p/4K native to protect memory.
  if (Math.max(width, height) <= 1920 && Math.max(width, height) * 1.5 <= maxRenderSize) {
    return 1.5;
  }
  return 1;
}

export async function exportProject(
  project: Project,
  settings: ExportSettings,
  signal: AbortSignal,
  onProgress: (progress: ExportProgress) => void,
): Promise<ExportResult> {
  const fps = clampExportFps(settings.fps);
  const dims = getExportDimensions(settings.aspectRatio, settings.resolution);
  const width = dims.width;
  const height = dims.height;
  const duration = Math.max(1 / fps, project.duration);
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const startedAt = performance.now();

  const caps = await detectExportCapabilities({ ...settings, fps });
  if (!caps.selectedSupported) {
    throw new Error(
      caps.selectedReason ??
        `${settings.format.toUpperCase()} export at ${width}×${height} ${fps} FPS is not supported on this device.`,
    );
  }

  onProgress({
    frame: 0,
    totalFrames,
    percent: 0,
    phase: 'preparing',
    encoderLabel: 'Initializing renderer...',
    elapsedSeconds: 0,
  });

  // Render on an offscreen WebGL canvas. When Smooth Rendering is enabled on <=1080p,
  // supersample at 1.5x and downscale cleanly to exact target dimensions.
  const initialMaxRender = caps.maxRenderSize ?? 4096;
  const ssScale = getSupersampleScale(width, height, settings.smoothRendering, initialMaxRender);
  const renderWidth = Math.round((width * ssScale) / 2) * 2;
  const renderHeight = Math.round((height * ssScale) / 2) * 2;
  const supersampled = renderWidth !== width || renderHeight !== height;

  const webglCanvas = document.createElement('canvas');
  webglCanvas.width = renderWidth;
  webglCanvas.height = renderHeight;

  // Output / compositing canvas holds exact target pixel dimensions for VideoFrame.
  const needsCompositeCanvas = supersampled || settings.motionBlur;
  const outputCanvas = needsCompositeCanvas ? document.createElement('canvas') : webglCanvas;
  if (needsCompositeCanvas) {
    outputCanvas.width = width;
    outputCanvas.height = height;
  }
  const outputCtx = needsCompositeCanvas ? outputCanvas.getContext('2d') : null;
  if (outputCtx) {
    outputCtx.imageSmoothingEnabled = settings.smoothRendering;
    outputCtx.imageSmoothingQuality = settings.smoothRendering ? 'high' : 'medium';
  }

  const renderer = new DesignocreateRenderer({
    canvas: webglCanvas,
    exportMode: true,
    antialias: settings.smoothRendering,
  });

  const maxRenderActual = renderer.getMaxRenderSize();
  if (Math.max(width, height) > maxRenderActual) {
    renderer.dispose();
    throw new Error(
      `This device's WebGL limit is ${maxRenderActual}px, which cannot render ${width}×${height}. Try a lower resolution.`,
    );
  }

  renderer.setSize(renderWidth, renderHeight);
  await renderer.preloadAssets(project);

  const hasVideo = project.layers.some((l) => l.type === 'video' && l.visible);
  const renderOverride = { width: renderWidth, height: renderHeight, aspectRatio: settings.aspectRatio };

  const renderFrameToOutput = async (frameTime: number): Promise<void> => {
    if (!settings.motionBlur) {
      if (hasVideo) await renderer.seekVideosForTime(project, frameTime);
      renderer.renderImmediate(project, frameTime, renderOverride);
      if (supersampled && outputCtx) {
        outputCtx.clearRect(0, 0, width, height);
        outputCtx.drawImage(webglCanvas, 0, 0, width, height);
      }
      return;
    }

    if (!outputCtx) return;
    // Real temporal motion blur: 180° shutter accumulation across 4 sub-frames (3 at 4K to protect time/RAM)
    const sampleCount = width >= 3840 ? 3 : 4;
    const subtimes = computeMotionBlurSubtimes(frameTime, fps, duration, sampleCount, 180);
    outputCtx.save();
    outputCtx.globalAlpha = 1;
    outputCtx.clearRect(0, 0, width, height);
    for (let s = 0; s < subtimes.length; s++) {
      const t = subtimes[s];
      if (hasVideo) await renderer.seekVideosForTime(project, t);
      renderer.renderImmediate(project, t, renderOverride);
      outputCtx.globalAlpha = s === 0 ? 1 : 1 / (s + 1);
      outputCtx.drawImage(webglCanvas, 0, 0, width, height);
    }
    outputCtx.restore();
  };

  try {
    // Prepare mixed audio track if the project has active unmuted audio/video layers.
    let audioBuffer: AudioBuffer | null = null;
    let audioNote: string | null = null;
    const canMuxAudio =
      settings.format === 'mp4' ? caps.mp4AudioSupported : caps.webmAudioSupported;

    const mixedAudio = await mixProjectAudio(project, duration, signal);
    if (mixedAudio.buffer && canMuxAudio) {
      audioBuffer = mixedAudio.buffer;
    } else if (mixedAudio.buffer && !canMuxAudio) {
      audioNote = `Audio encoder (${settings.format === 'mp4' ? 'AAC' : 'Opus'}) is unavailable in this browser; exported video is silent.`;
    } else if (mixedAudio.note) {
      audioNote = mixedAudio.note;
    }

    // 1. WebCodecs MP4 (H.264 + optional AAC) — never silently falls back to WebM or lower quality.
    if (settings.format === 'mp4') {
      const codec = caps.mp4Codec;
      if (!codec) {
        throw new Error(caps.mp4Reason ?? 'H.264 MP4 encoding is unsupported for the selected settings.');
      }

      const bitrate = caps.mp4Bitrate;
      const target = new Mp4Target();
      const muxer = new Mp4Muxer({
        target,
        video: { codec: 'avc', width, height, frameRate: fps },
        audio: audioBuffer
          ? {
              codec: 'aac',
              numberOfChannels: audioBuffer.numberOfChannels,
              sampleRate: audioBuffer.sampleRate,
            }
          : undefined,
        fastStart: 'in-memory',
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => {
          encoderError = e instanceof Error ? e : new Error(String(e));
        },
      });

      encoder.configure({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      const keyframeInterval = Math.max(1, fps * 2);
      const label = `WebCodecs MP4 (${codec})`;

      try {
        for (let i = 0; i < totalFrames; i++) {
          if (signal.aborted) {
            throw new DOMException('Export cancelled', 'AbortError');
          }
          if (encoderError) throw encoderError;

          const frameTime = i / fps;
          await renderFrameToOutput(frameTime);

          const timing = getFrameTimingUs(i, fps);
          const frame = new VideoFrame(outputCanvas, {
            timestamp: timing.timestamp,
            duration: timing.duration,
          });
          encoder.encode(frame, { keyFrame: i % keyframeInterval === 0 });
          frame.close();

          await waitForQueueCapacity(encoder, signal);

          onProgress({
            frame: i + 1,
            totalFrames,
            percent: Math.round(((i + 1) / totalFrames) * (audioBuffer ? 88 : 96)),
            phase: 'rendering',
            encoderLabel: label,
            elapsedSeconds: (performance.now() - startedAt) / 1000,
          });

          if (i % (width >= 2560 ? 1 : 2) === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
        }

        await encoder.flush();
        if (encoderError) throw encoderError;
      } finally {
        if (encoder.state !== 'closed') encoder.close();
      }

      let hasAudio = false;
      if (audioBuffer) {
        onProgress({
          frame: totalFrames,
          totalFrames,
          percent: 92,
          phase: 'audio',
          encoderLabel: 'Encoding AAC audio...',
          elapsedSeconds: (performance.now() - startedAt) / 1000,
        });
        await encodeAudioBufferToMuxer(
          audioBuffer,
          'mp4',
          (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          signal,
        );
        hasAudio = true;
      }

      onProgress({
        frame: totalFrames,
        totalFrames,
        percent: 98,
        phase: 'finalizing',
        encoderLabel: 'Finalizing MP4 container...',
        elapsedSeconds: (performance.now() - startedAt) / 1000,
      });

      muxer.finalize();
      const blob = new Blob([target.buffer], { type: 'video/mp4' });
      return {
        blob,
        filename: buildExportFilename(project.name, settings.resolution, fps, 'mp4'),
        mimeType: 'video/mp4',
        width,
        height,
        fps,
        duration,
        totalFrames,
        bitrate,
        codec,
        encoderLabel: `WebCodecs MP4 (H.264 · ${codec})`,
        hasAudio,
        audioNote,
        smoothRendering: settings.smoothRendering,
        motionBlur: settings.motionBlur,
        supersampled,
      };
    }

    // 2. WebCodecs WebM (VP9 / VP8 + optional Opus)
    if (caps.webmCodec) {
      const codec = caps.webmCodec;
      const muxerCodec = codec.startsWith('vp09') ? 'V_VP9' : 'V_VP8';
      const bitrate = caps.webmBitrate;
      const target = new WebmTarget();
      const muxer = new WebmMuxer({
        target,
        video: { codec: muxerCodec, width, height, frameRate: fps },
        audio: audioBuffer
          ? {
              codec: 'A_OPUS',
              numberOfChannels: audioBuffer.numberOfChannels,
              sampleRate: audioBuffer.sampleRate,
            }
          : undefined,
      });

      let encoderError: Error | null = null;
      const encoder = new VideoEncoder({
        output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
        error: (e) => {
          encoderError = e instanceof Error ? e : new Error(String(e));
        },
      });

      encoder.configure({
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
      });

      const keyframeInterval = Math.max(1, fps * 2);
      const shortCodec = muxerCodec === 'V_VP9' ? 'VP9' : 'VP8';
      const label = `WebCodecs WebM (${shortCodec})`;

      try {
        for (let i = 0; i < totalFrames; i++) {
          if (signal.aborted) {
            throw new DOMException('Export cancelled', 'AbortError');
          }
          if (encoderError) throw encoderError;

          const frameTime = i / fps;
          await renderFrameToOutput(frameTime);

          const timing = getFrameTimingUs(i, fps);
          const frame = new VideoFrame(outputCanvas, {
            timestamp: timing.timestamp,
            duration: timing.duration,
          });
          encoder.encode(frame, { keyFrame: i % keyframeInterval === 0 });
          frame.close();

          await waitForQueueCapacity(encoder, signal);

          onProgress({
            frame: i + 1,
            totalFrames,
            percent: Math.round(((i + 1) / totalFrames) * (audioBuffer ? 88 : 96)),
            phase: 'rendering',
            encoderLabel: label,
            elapsedSeconds: (performance.now() - startedAt) / 1000,
          });

          if (i % (width >= 2560 ? 1 : 2) === 0) {
            await new Promise((resolve) => setTimeout(resolve, 0));
          }
        }

        await encoder.flush();
        if (encoderError) throw encoderError;
      } finally {
        if (encoder.state !== 'closed') encoder.close();
      }

      let hasAudio = false;
      if (audioBuffer) {
        onProgress({
          frame: totalFrames,
          totalFrames,
          percent: 92,
          phase: 'audio',
          encoderLabel: 'Encoding Opus audio...',
          elapsedSeconds: (performance.now() - startedAt) / 1000,
        });
        await encodeAudioBufferToMuxer(
          audioBuffer,
          'webm',
          (chunk, meta) => muxer.addAudioChunk(chunk, meta),
          signal,
        );
        hasAudio = true;
      }

      onProgress({
        frame: totalFrames,
        totalFrames,
        percent: 98,
        phase: 'finalizing',
        encoderLabel: 'Finalizing WebM container...',
        elapsedSeconds: (performance.now() - startedAt) / 1000,
      });

      muxer.finalize();
      const blob = new Blob([target.buffer], { type: 'video/webm' });
      return {
        blob,
        filename: buildExportFilename(project.name, settings.resolution, fps, 'webm'),
        mimeType: 'video/webm',
        width,
        height,
        fps,
        duration,
        totalFrames,
        bitrate,
        codec,
        encoderLabel: `WebCodecs WebM (${shortCodec})`,
        hasAudio,
        audioNote,
        smoothRendering: settings.smoothRendering,
        motionBlur: settings.motionBlur,
        supersampled,
      };
    }

    // 3. Explicit WebM MediaRecorder fallback (only when user chose WebM and WebCodecs VP9/VP8 unavailable).
    if (typeof MediaRecorder !== 'function' || typeof outputCanvas.captureStream !== 'function') {
      throw new Error('This browser supports neither WebCodecs nor MediaRecorder WebM export.');
    }

    const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
      ? 'video/webm;codecs=vp9'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8')
        ? 'video/webm;codecs=vp8'
        : 'video/webm';

    const stream = outputCanvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: caps.webmBitrate,
    });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: 'video/webm' }));
      recorder.onerror = () => reject(new Error('MediaRecorder failed during export.'));
    });

    recorder.start();
    const frameMs = 1000 / fps;
    for (let i = 0; i < totalFrames; i++) {
      if (signal.aborted) {
        recorder.stop();
        stream.getTracks().forEach((t) => t.stop());
        throw new DOMException('Export cancelled', 'AbortError');
      }
      await renderFrameToOutput(i / fps);
      onProgress({
        frame: i + 1,
        totalFrames,
        percent: Math.round(((i + 1) / totalFrames) * 100),
        phase: 'rendering',
        encoderLabel: 'MediaRecorder WebM (Fallback)',
        elapsedSeconds: (performance.now() - startedAt) / 1000,
      });
      await new Promise((resolve) => setTimeout(resolve, frameMs));
    }

    recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    const blob = await donePromise;

    return {
      blob,
      filename: buildExportFilename(project.name, settings.resolution, fps, 'webm'),
      mimeType: 'video/webm',
      width,
      height,
      fps,
      duration,
      totalFrames,
      bitrate: caps.webmBitrate,
      codec: mimeType,
      encoderLabel: 'MediaRecorder WebM (Fallback)',
      hasAudio: false,
      audioNote: audioBuffer
        ? 'MediaRecorder fallback exports video only without muxed audio.'
        : audioNote,
      smoothRendering: settings.smoothRendering,
      motionBlur: settings.motionBlur,
      supersampled,
    };
  } finally {
    renderer.dispose();
  }
}
