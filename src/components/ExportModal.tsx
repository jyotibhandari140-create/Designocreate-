import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Film, Loader2, Sparkles, Volume2, VolumeX, X } from 'lucide-react';
import {
  EXPORT_ASPECT_RATIOS,
  EXPORT_FPS_PRESETS,
  EXPORT_RESOLUTIONS,
  MAX_EXPORT_FPS,
  MIN_EXPORT_FPS,
  clampExportFps,
  formatBitrateMbps,
  getExportDimensions,
  validateExportFps,
  type ExportAlternative,
  type ExportFormat,
  type ExportSettings,
} from '../engine/exportConfig';
import type { AspectRatio, Project, ResolutionPreset } from '../engine/types';
import {
  detectExportCapabilities,
  exportProject,
  type ExportCapabilities,
  type ExportProgress,
  type ExportResult,
} from '../renderer/exporter';

interface ExportModalProps {
  project: Project;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ project, onClose }) => {
  const initialRes: ResolutionPreset = project.resolution ?? '1080p';
  const initialFps = clampExportFps(project.fps || 30);

  const [resolution, setResolution] = useState<ResolutionPreset>(initialRes);
  const [fps, setFps] = useState<number>(initialFps);
  const [customFpsInput, setCustomFpsInput] = useState<string>(String(initialFps));
  const [fpsError, setFpsError] = useState<string | null>(null);
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>(project.aspectRatio);
  const [format, setFormat] = useState<ExportFormat>('mp4');
  const [smoothRendering, setSmoothRendering] = useState<boolean>(true);
  const [motionBlur, setMotionBlur] = useState<boolean>(false);

  const [capabilities, setCapabilities] = useState<ExportCapabilities | null>(null);
  const [checkingCaps, setCheckingCaps] = useState<boolean>(true);
  const [status, setStatus] = useState<'idle' | 'rendering' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [result, setResult] = useState<ExportResult | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  const dims = useMemo(
    () => getExportDimensions(aspectRatio, resolution),
    [aspectRatio, resolution],
  );
  const duration = Math.max(1 / fps, project.duration);
  const totalFrames = Math.max(1, Math.round(duration * fps));
  const hasActiveAudio = useMemo(
    () =>
      project.layers.some(
        (l) =>
          l.visible &&
          l.outPoint > l.inPoint &&
          ((l.type === 'audio' && !l.content.muted && Boolean(l.content.src)) ||
            (l.type === 'video' && !l.content.muted && Boolean(l.content.src))),
      ),
    [project.layers],
  );

  const settings: ExportSettings = useMemo(
    () => ({
      resolution,
      fps,
      aspectRatio,
      format,
      smoothRendering,
      motionBlur,
    }),
    [resolution, fps, aspectRatio, format, smoothRendering, motionBlur],
  );

  useEffect(() => {
    let active = true;
    setCheckingCaps(true);
    detectExportCapabilities(settings).then((caps) => {
      if (!active) return;
      setCapabilities(caps);
      setCheckingCaps(false);
    });
    return () => {
      active = false;
    };
  }, [settings]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleSelectFpsPreset = (preset: number) => {
    setFps(preset);
    setCustomFpsInput(String(preset));
    setFpsError(null);
  };

  const handleCustomFpsChange = (raw: string) => {
    setCustomFpsInput(raw);
    const check = validateExportFps(raw);
    if (check.valid && check.value !== null) {
      setFps(check.value);
      setFpsError(null);
    } else {
      setFpsError(check.error ?? `Enter ${MIN_EXPORT_FPS}–${MAX_EXPORT_FPS}.`);
    }
  };

  const handleCustomFpsBlur = () => {
    const check = validateExportFps(customFpsInput);
    if (!check.valid || check.value === null) {
      setCustomFpsInput(String(fps));
      setFpsError(null);
    }
  };

  const applyAlternative = (alt: ExportAlternative) => {
    if (alt.patch.resolution) setResolution(alt.patch.resolution);
    if (typeof alt.patch.fps === 'number') {
      const clamped = clampExportFps(alt.patch.fps);
      setFps(clamped);
      setCustomFpsInput(String(clamped));
      setFpsError(null);
    }
    if (alt.patch.aspectRatio) setAspectRatio(alt.patch.aspectRatio);
    if (alt.patch.format) setFormat(alt.patch.format);
    setErrorMsg(null);
  };

  const handleStart = async () => {
    if (fpsError || checkingCaps || !capabilities) return;
    if (!capabilities.selectedSupported) {
      setStatus('error');
      setErrorMsg(
        capabilities.selectedReason ??
          `Selected ${resolution} ${fps} FPS ${format.toUpperCase()} export is not supported on this device.`,
      );
      return;
    }

    setErrorMsg(null);
    setResult(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('rendering');
    setProgress({
      frame: 0,
      totalFrames,
      percent: 0,
      phase: 'preparing',
      encoderLabel: 'Preparing frames...',
      elapsedSeconds: 0,
    });

    try {
      const exported = await exportProject(
        project,
        settings,
        controller.signal,
        (p) => setProgress(p),
      );
      const url = URL.createObjectURL(exported.blob);
      setResult(exported);
      setPreviewUrl(url);
      setStatus('done');
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setStatus('idle');
        setProgress(null);
      } else {
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Export failed on this device.');
      }
    } finally {
      abortRef.current = null;
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleDownload = () => {
    if (!result || !previewUrl) return;
    const link = document.createElement('a');
    link.href = previewUrl;
    link.download = result.filename;
    link.click();
  };

  const activeBitrate =
    capabilities && (format === 'mp4' ? capabilities.mp4Bitrate : capabilities.webmBitrate);
  const activeCodec =
    capabilities && (format === 'mp4' ? capabilities.mp4Codec : capabilities.webmCodec);
  const is4k = resolution === '4K';
  const canExport =
    !checkingCaps &&
    Boolean(capabilities?.selectedSupported) &&
    !fpsError;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Export video"
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col rounded-2xl bg-[#121A2B] border border-[#23314C] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#23314C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <Film className="w-4 h-4 text-[#F59E22]" />
            <h2 className="font-display font-semibold text-base text-[#EEF2F7]">
              Export Video
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              if (status === 'rendering') handleCancel();
              onClose();
            }}
            aria-label="Close export modal"
            className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1">
          {/* Output Summary */}
          <div className="grid grid-cols-4 gap-2 text-center bg-[#090D16] border border-[#23314C] rounded-xl p-3">
            <div>
              <div className="text-[10px] text-[#93A3BD]">Resolution</div>
              <div
                data-testid="export-summary-dims"
                className="font-mono text-xs font-medium tabular-nums text-[#EEF2F7] mt-0.5"
              >
                {dims.width}×{dims.height}
              </div>
            </div>
            <div className="border-l border-[#23314C]">
              <div className="text-[10px] text-[#93A3BD]">Frame Rate</div>
              <div
                data-testid="export-summary-fps"
                className="font-mono text-xs font-medium tabular-nums text-[#EEF2F7] mt-0.5"
              >
                {fps} FPS
              </div>
            </div>
            <div className="border-l border-[#23314C]">
              <div className="text-[10px] text-[#93A3BD]">Frames</div>
              <div
                data-testid="export-summary-frames"
                className="font-mono text-xs font-medium tabular-nums text-[#EEF2F7] mt-0.5"
              >
                {totalFrames}
              </div>
            </div>
            <div className="border-l border-[#23314C]">
              <div className="text-[10px] text-[#93A3BD]">Bitrate</div>
              <div className="font-mono text-xs font-medium tabular-nums text-[#EEF2F7] mt-0.5">
                {activeBitrate ? formatBitrateMbps(activeBitrate) : '—'}
              </div>
            </div>
          </div>

          {/* Settings Form (shown when idle or error) */}
          {(status === 'idle' || status === 'error') && (
            <div className="space-y-4">
              {/* Resolution */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#93A3BD]">Resolution</span>
                  <span className="font-mono text-[11px] tabular-nums text-[#CBD5E1]">
                    {resolution} · {dims.width} × {dims.height}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {EXPORT_RESOLUTIONS.map((preset) => {
                    const active = resolution === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`export-res-${preset}`}
                        onClick={() => {
                          setResolution(preset);
                          setErrorMsg(null);
                          if (status === 'error') setStatus('idle');
                        }}
                        className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                          active
                            ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                            : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#3A4F73]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* FPS Presets + Custom FPS */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#93A3BD]">Frame Rate (FPS)</span>
                  <label className="flex items-center gap-1.5 text-[11px] text-[#93A3BD]">
                    <span>Custom ({MIN_EXPORT_FPS}–{MAX_EXPORT_FPS})</span>
                    <input
                      type="number"
                      min={MIN_EXPORT_FPS}
                      max={MAX_EXPORT_FPS}
                      step={1}
                      aria-label="Custom FPS"
                      data-testid="export-custom-fps"
                      value={customFpsInput}
                      onChange={(e) => handleCustomFpsChange(e.target.value)}
                      onBlur={handleCustomFpsBlur}
                      className={`w-16 h-7 px-2 rounded-md bg-[#090D16] border font-mono text-xs tabular-nums text-[#EEF2F7] focus:outline-none ${
                        fpsError ? 'border-[#EF4444]' : 'border-[#23314C] focus:border-[#23E2B8]'
                      }`}
                    />
                  </label>
                </div>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {EXPORT_FPS_PRESETS.map((preset) => {
                    const active = fps === preset && !fpsError;
                    return (
                      <button
                        key={preset}
                        type="button"
                        data-testid={`export-fps-${preset}`}
                        onClick={() => handleSelectFpsPreset(preset)}
                        className={`h-9 rounded-lg border text-xs font-mono font-medium tabular-nums transition-colors ${
                          active
                            ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                            : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#3A4F73]'
                        }`}
                      >
                        {preset}
                      </button>
                    );
                  })}
                </div>
                {fpsError && <p className="text-[11px] text-[#FCA5A5]">{fpsError}</p>}
              </div>

              {/* Aspect Ratio & Format */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#93A3BD]">Aspect Ratio</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {EXPORT_ASPECT_RATIOS.map((ar) => {
                      const active = aspectRatio === ar.id;
                      return (
                        <button
                          key={ar.id}
                          type="button"
                          data-testid={`export-aspect-${ar.id.replace(':', 'x')}`}
                          onClick={() => setAspectRatio(ar.id)}
                          className={`h-9 rounded-lg border text-xs font-mono font-medium transition-colors ${
                            active
                              ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                              : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#3A4F73]'
                          }`}
                        >
                          {ar.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-medium text-[#93A3BD]">Format</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="export-format-mp4"
                      onClick={() => {
                        setFormat('mp4');
                        setErrorMsg(null);
                        if (status === 'error') setStatus('idle');
                      }}
                      className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                        format === 'mp4'
                          ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                          : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#3A4F73]'
                      }`}
                    >
                      MP4 (H.264)
                    </button>
                    <button
                      type="button"
                      data-testid="export-format-webm"
                      onClick={() => {
                        setFormat('webm');
                        setErrorMsg(null);
                        if (status === 'error') setStatus('idle');
                      }}
                      className={`h-9 rounded-lg border text-xs font-semibold transition-colors ${
                        format === 'webm'
                          ? 'bg-[#182338] border-[#23E2B8] text-[#23E2B8]'
                          : 'bg-[#090D16] border-[#23314C] text-[#CBD5E1] hover:border-[#3A4F73]'
                      }`}
                    >
                      WebM
                    </button>
                  </div>
                </div>
              </div>

              {/* Rendering Quality Toggles */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  role="switch"
                  aria-checked={smoothRendering}
                  data-testid="export-toggle-smooth"
                  onClick={() => setSmoothRendering((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-colors ${
                    smoothRendering
                      ? 'bg-[#182338] border-[#23E2B8]/70'
                      : 'bg-[#090D16] border-[#23314C]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium text-[#EEF2F7] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-[#23E2B8]" />
                      Smooth Rendering
                    </div>
                    <div className="text-[11px] text-[#93A3BD] mt-0.5">
                      Anti-aliasing &amp; high-quality scaling
                    </div>
                  </div>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                      smoothRendering ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                        smoothRendering ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>

                <button
                  type="button"
                  role="switch"
                  aria-checked={motionBlur}
                  data-testid="export-toggle-motion-blur"
                  onClick={() => setMotionBlur((v) => !v)}
                  className={`flex items-center justify-between px-3 py-2.5 rounded-xl border text-left transition-colors ${
                    motionBlur
                      ? 'bg-[#182338] border-[#F59E22]/70'
                      : 'bg-[#090D16] border-[#23314C]'
                  }`}
                >
                  <div>
                    <div className="text-xs font-medium text-[#EEF2F7]">Motion Blur</div>
                    <div className="text-[11px] text-[#93A3BD] mt-0.5">
                      180° shutter sub-frame blend
                    </div>
                  </div>
                  <span
                    className={`w-9 h-5 rounded-full p-0.5 transition-colors shrink-0 ${
                      motionBlur ? 'bg-[#F59E22]' : 'bg-[#23314C]'
                    }`}
                  >
                    <span
                      className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                        motionBlur ? 'translate-x-4' : 'translate-x-0'
                      }`}
                    />
                  </span>
                </button>
              </div>
            </div>
          )}

          {/* Device Capability & Compatibility Check */}
          {status !== 'done' && (
            <div
              data-testid="export-capability-banner"
              className={`text-xs rounded-xl px-3.5 py-2.5 border space-y-2 ${
                checkingCaps
                  ? 'bg-[#0E1422] border-[#23314C] text-[#CBD5E1]'
                  : capabilities?.selectedSupported
                    ? 'bg-[#0E1B24] border-[#23E2B8]/35 text-[#CBD5E1]'
                    : 'bg-[#261A0E] border-[#F59E22]/50 text-[#FDE68A]'
              }`}
            >
              <div className="flex items-start gap-2">
                {checkingCaps ? (
                  <Loader2 className="w-4 h-4 text-[#93A3BD] shrink-0 mt-0.5 animate-spin" />
                ) : capabilities?.selectedSupported ? (
                  <CheckCircle2 className="w-4 h-4 text-[#23E2B8] shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
                )}
                <div className="space-y-1 flex-1 min-w-0">
                  {checkingCaps ? (
                    <div>Checking device encoder &amp; GPU capabilities for {resolution} {fps} FPS...</div>
                  ) : capabilities?.selectedSupported ? (
                    <>
                      <div className="text-[#EEF2F7]">
                        Ready: <span className="font-mono">{format.toUpperCase()}</span>{' '}
                        {activeCodec ? (
                          <span className="font-mono text-[#23E2B8]">({activeCodec})</span>
                        ) : (
                          <span className="text-[#F59E22]">(MediaRecorder fallback)</span>
                        )}{' '}
                        at {dims.width}×{dims.height}, {fps} FPS.
                      </div>
                      <div className="text-[11px] text-[#93A3BD] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                        <span className="inline-flex items-center gap-1">
                          {hasActiveAudio ? (
                            <Volume2 className="w-3 h-3 text-[#23E2B8]" />
                          ) : (
                            <VolumeX className="w-3 h-3 text-[#93A3BD]" />
                          )}
                          {hasActiveAudio
                            ? (format === 'mp4'
                                ? capabilities.mp4AudioSupported
                                  ? 'AAC audio sync enabled'
                                  : 'AAC unavailable (silent video)'
                                : capabilities.webmAudioSupported
                                  ? 'Opus audio sync enabled'
                                  : 'Opus unavailable (silent video)')
                            : 'No active audio tracks'}
                        </span>
                        {capabilities.maxRenderSize && (
                          <span>GPU max: {capabilities.maxRenderSize}px</span>
                        )}
                        {is4k && <span>Large export may take extra time on mobile GPUs</span>}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="font-medium text-[#FEF3C7]">
                        Not supported on this device at {resolution} · {fps} FPS ({format.toUpperCase()})
                      </div>
                      <div className="text-[11px] text-[#FDE68A]/90">
                        {capabilities?.selectedReason}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {!checkingCaps &&
                capabilities &&
                !capabilities.selectedSupported &&
                capabilities.suggestions.length > 0 && (
                  <div className="pt-1 border-t border-[#F59E22]/25 space-y-1.5">
                    <div className="text-[11px] text-[#FDE68A]/90">
                      Choose an alternative (quality is never lowered automatically):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {capabilities.suggestions.map((alt) => (
                        <button
                          key={alt.label}
                          type="button"
                          onClick={() => applyAlternative(alt)}
                          title={alt.description}
                          className="px-2.5 py-1 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#F59E22]/50 text-[11px] font-medium text-[#EEF2F7]"
                        >
                          {alt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
            </div>
          )}

          {/* Live Rendering Progress */}
          {status === 'rendering' && progress && (
            <div data-testid="export-progress" className="space-y-2.5 bg-[#090D16] border border-[#23314C] rounded-xl p-4">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#CBD5E1] font-medium">{progress.encoderLabel}</span>
                <span className="font-mono tabular-nums text-[#F59E22] font-semibold">
                  {progress.percent}%
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#121A2B] overflow-hidden border border-[#23314C]">
                <div
                  style={{ width: `${progress.percent}%` }}
                  className="h-full bg-[#F59E22] transition-all duration-100"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-[#93A3BD]">
                <span>
                  Frame {progress.frame} / {progress.totalFrames}
                </span>
                <span>{progress.elapsedSeconds.toFixed(1)}s elapsed</span>
              </div>
            </div>
          )}

          {/* Completed Preview */}
          {status === 'done' && result && previewUrl && (
            <div data-testid="export-complete" className="space-y-3">
              <video
                src={previewUrl}
                controls
                playsInline
                className="w-full max-h-60 rounded-lg bg-black border border-[#23314C]"
              />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#090D16] border border-[#23314C] rounded-xl p-3 text-center">
                <div>
                  <div className="text-[10px] text-[#93A3BD]">Output</div>
                  <div className="font-mono text-xs text-[#EEF2F7] mt-0.5">
                    {result.width}×{result.height}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#93A3BD]">Frame Rate</div>
                  <div className="font-mono text-xs text-[#EEF2F7] mt-0.5">
                    {result.fps} FPS
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#93A3BD]">Frames</div>
                  <div className="font-mono text-xs text-[#EEF2F7] mt-0.5">
                    {result.totalFrames}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-[#93A3BD]">Size</div>
                  <div className="font-mono text-xs text-[#23E2B8] mt-0.5">
                    {(result.blob.size / (1024 * 1024)).toFixed(2)} MB
                  </div>
                </div>
              </div>
              <div className="text-xs text-[#93A3BD] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {result.encoderLabel}
                  {result.supersampled ? ' · 1.5× SSAA' : ''}
                  {result.motionBlur ? ' · Motion Blur' : ''}
                </span>
                <span>{result.hasAudio ? 'Audio synced' : 'Video only'}</span>
              </div>
              {result.audioNote && (
                <div className="text-[11px] text-[#FDE68A] bg-[#261A0E] border border-[#F59E22]/40 rounded-lg px-3 py-2">
                  {result.audioNote}
                </div>
              )}
            </div>
          )}

          {status === 'error' && errorMsg && (
            <div className="rounded-lg bg-[#EF4444]/10 border border-[#EF4444]/40 p-3 text-xs text-[#FCA5A5]">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#23314C] bg-[#0E1422] flex items-center justify-end gap-2 shrink-0">
          {status === 'rendering' ? (
            <button
              type="button"
              data-testid="export-cancel-btn"
              onClick={handleCancel}
              className="h-9 px-4 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#EEF2F7]"
            >
              Cancel Export
            </button>
          ) : status === 'done' ? (
            <>
              <button
                type="button"
                onClick={() => setStatus('idle')}
                className="h-9 px-3 rounded-lg bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1]"
              >
                Export Again
              </button>
              <button
                type="button"
                onClick={handleDownload}
                className="h-9 px-4 rounded-lg bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download {result?.filename.endsWith('.mp4') ? 'MP4' : 'WebM'}</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 rounded-lg text-xs font-medium text-[#93A3BD] hover:text-[#EEF2F7]"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="export-start-btn"
                onClick={handleStart}
                disabled={!canExport}
                className="h-9 px-4 rounded-lg bg-[#F59E22] hover:bg-[#FFA938] disabled:opacity-40 text-[#090D16] text-xs font-semibold"
              >
                Export {resolution} · {fps} FPS
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
