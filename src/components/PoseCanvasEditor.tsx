import React, { useEffect, useRef, useState } from 'react';
import {
  Eye,
  EyeOff,
  Grid3X3,
  Hand,
  Maximize2,
  MousePointer2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  STICKMAN_BONES,
  STICKMAN_JOINT_IDS,
  STICKMAN_JOINT_LABELS,
  updatePoseJoint,
} from '../engine/stickman';
import {
  hasPoseChanged,
  renderWarpedPhotoToCanvas,
  type PhotoWarpOptions,
} from '../engine/photoWarp';
import type { StickmanJointId, StickmanPose } from '../engine/types';

interface PoseCanvasEditorProps {
  pose: StickmanPose;
  /** Unchanged original rest pose used as the source geometry for photo warping */
  basePose?: StickmanPose;
  imageSrc?: string;
  imageAspect?: number; // width / height
  showPhoto?: boolean;
  photoOpacity?: number; // 0..100
  /** When true and imageSrc + basePose are provided, visibly warps the photo pixels in real time */
  enablePhotoWarp?: boolean;
  warpOptions?: PhotoWarpOptions;
  /** When true, temporarily displays the untouched original photo for side-by-side comparison */
  compareOriginal?: boolean;
  showMeshOverlay?: boolean;
  showSkeleton?: boolean;
  skeletonOpacity?: number; // 0..100
  strokeColor?: string;
  strokeWidth?: number;
  jointColor?: string;
  headFilled?: boolean;
  showLabels?: boolean;
  selectedJointId?: StickmanJointId | null;
  modeBadge?: string;
  modeBadgeTone?: 'emerald' | 'sky' | 'amber';
  title?: string;
  subtitle?: string;
  onSelectJoint?: (jointId: StickmanJointId) => void;
  onChangePose: (next: StickmanPose) => void;
  onCommitPose?: (next: StickmanPose) => void;
  testIdPrefix?: string;
  compact?: boolean;
}

export const PoseCanvasEditor: React.FC<PoseCanvasEditorProps> = ({
  pose,
  basePose,
  imageSrc,
  imageAspect = 4 / 5,
  showPhoto = true,
  photoOpacity = 100,
  enablePhotoWarp = false,
  warpOptions,
  compareOriginal = false,
  showMeshOverlay = false,
  showSkeleton = true,
  skeletonOpacity = 85,
  strokeColor = '#23E2B8',
  strokeWidth = 4,
  jointColor = '#F59E22',
  headFilled = false,
  showLabels = false,
  selectedJointId = null,
  modeBadge,
  modeBadgeTone = 'emerald',
  title,
  subtitle,
  onSelectJoint,
  onChangePose,
  onCommitPose,
  testIdPrefix = 'pose-editor',
  compact = false,
}) => {
  const viewportRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const warpCanvasRef = useRef<HTMLCanvasElement>(null);
  const loadedImgRef = useRef<HTMLImageElement | null>(null);

  const [imgReady, setImgReady] = useState(0);
  const [draggingJoint, setDraggingJoint] = useState<StickmanJointId | null>(null);
  const [hoveredJoint, setHoveredJoint] = useState<StickmanJointId | null>(null);

  // Zoom & Pan state (kept strictly inside the preview area so editing controls never obscure the person)
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [tool, setTool] = useState<'joint' | 'pan'>('joint');
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const [localSkeletonVisible, setLocalSkeletonVisible] = useState(true);
  const [localMeshVisible, setLocalMeshVisible] = useState(false);

  // Reset zoom/pan when source image changes
  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [imageSrc]);

  // Decode original untouched photo once for crisp real-time canvas warping
  useEffect(() => {
    if (!imageSrc) {
      loadedImgRef.current = null;
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = img;
      setImgReady((n) => n + 1);
    };
    img.src = imageSrc;
    return () => {
      cancelled = true;
    };
  }, [imageSrc]);

  const effectiveWarpActive = Boolean(
    enablePhotoWarp && imageSrc && showPhoto && basePose && !compareOriginal,
  );
  const poseIsModified = Boolean(basePose && hasPoseChanged(basePose, pose));
  const meshVisible = showMeshOverlay || localMeshVisible;
  const skeletonVisible = showSkeleton && localSkeletonVisible && !compareOriginal;

  // Render warped photo pixels onto canvas whenever pose, warp settings, or drag state changes
  useEffect(() => {
    const canvas = warpCanvasRef.current;
    const img = loadedImgRef.current;
    if (!canvas || !img || !imageSrc || !showPhoto || !enablePhotoWarp || !basePose) return;

    const iw = img.naturalWidth || 800;
    const ih = img.naturalHeight || 1000;
    // Fast preview resolution during drag; sharper resolution once released
    const maxDim = draggingJoint ? 680 : 1080;
    const scale = Math.min(1, maxDim / Math.max(iw, ih));
    const cw = Math.max(64, Math.round(iw * scale));
    const ch = Math.max(64, Math.round(ih * scale));

    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    if (compareOriginal) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, cw, ch);
        ctx.drawImage(img, 0, 0, iw, ih, 0, 0, cw, ch);
      }
      return;
    }

    const cols = draggingJoint ? 18 : 26;
    const rows = draggingJoint ? 22 : 32;
    renderWarpedPhotoToCanvas({
      canvas,
      img,
      basePose,
      targetPose: pose,
      options: warpOptions,
      cols,
      rows,
      showMesh: meshVisible,
    });
  }, [
    imageSrc,
    imgReady,
    showPhoto,
    enablePhotoWarp,
    basePose,
    pose,
    warpOptions?.strength,
    warpOptions?.falloffPower,
    warpOptions?.pinBorders,
    compareOriginal,
    draggingJoint,
    meshVisible,
  ]);

  const vw = 1000;
  const vh = Math.round(1000 / Math.max(0.4, Math.min(2.4, imageAspect)));

  const clampZoom = (z: number) => Math.max(0.5, Math.min(4, Math.round(z * 100) / 100));

  const clientToNormalized = (clientX: number, clientY: number) => {
    const svg = svgRef.current;
    if (!svg) return { x: 0.5, y: 0.5 };
    // getBoundingClientRect() reflects the exact live CSS zoom & pan transform
    const rect = svg.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0.5, y: 0.5 };
    const x = (clientX - rect.left) / rect.width;
    const y = (clientY - rect.top) / rect.height;
    return {
      x: Math.max(0.01, Math.min(0.99, x)),
      y: Math.max(0.01, Math.min(0.99, y)),
    };
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey && Math.abs(e.deltaY) < 4) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom((prev) => clampZoom(prev * factor));
  };

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (tool === 'pan' || e.button === 1) {
      e.preventDefault();
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      setIsPanning(true);
      panStartRef.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isPanning && panStartRef.current) {
      e.preventDefault();
      const dx = e.clientX - panStartRef.current.x;
      const dy = e.clientY - panStartRef.current.y;
      setPan({ x: panStartRef.current.px + dx, y: panStartRef.current.py + dy });
      return;
    }
    if (draggingJoint) {
      e.preventDefault();
      const { x, y } = clientToNormalized(e.clientX, e.clientY);
      onChangePose(updatePoseJoint(pose, draggingJoint, x, y));
    }
  };

  const handleViewportPointerUp = () => {
    if (isPanning) {
      setIsPanning(false);
      panStartRef.current = null;
    }
    if (draggingJoint) {
      setDraggingJoint(null);
      onCommitPose?.(pose);
    }
  };

  const handleJointPointerDown = (
    jointId: StickmanJointId,
    e: React.PointerEvent<SVGCircleElement>,
  ) => {
    if (tool === 'pan') return;
    e.stopPropagation();
    e.preventDefault();
    viewportRef.current?.setPointerCapture?.(e.pointerId);
    setDraggingJoint(jointId);
    onSelectJoint?.(jointId);
  };

  const activeLabelJoint = draggingJoint ?? hoveredJoint ?? selectedJointId;

  const headX = pose.head.x * vw;
  const headY = pose.head.y * vh;
  const neckX = pose.neck.x * vw;
  const neckY = pose.neck.y * vh;
  const headR = Math.max(20, Math.min(54, Math.hypot(headX - neckX, headY - neckY) * 0.58));

  const badgeStyles =
    modeBadgeTone === 'sky'
      ? 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#7DD3FC]'
      : modeBadgeTone === 'amber'
        ? 'border-[#F59E22]/40 bg-[#F59E22]/15 text-[#FDE68A]'
        : 'border-[#23E2B8]/40 bg-[#23E2B8]/15 text-[#6EE7B7]';

  // Use thinner, non-obstructive bone guides when layered over a real photo
  const boneStroke =
    imageSrc && showPhoto
      ? Math.max(2.5, strokeWidth * 1.15)
      : Math.max(5, strokeWidth * 2.1);

  return (
    <div
      data-testid={testIdPrefix}
      className="flex flex-col h-full min-h-0 rounded-xl border border-[#23314C] bg-[#080C14] overflow-hidden"
    >
      {/* Compact Header & Zoom/Pan Toolbar — NEVER sits over the photo */}
      <div className="px-2.5 py-1.5 border-b border-[#1E2B44] bg-[#0E1422] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              {title && (
                <span className="text-xs font-semibold text-[#EEF2F7] truncate">{title}</span>
              )}
              {modeBadge && (
                <span
                  data-testid={`${testIdPrefix}-badge`}
                  className={`px-1.5 py-0.5 rounded border text-[9px] font-bold tracking-wide uppercase whitespace-nowrap ${badgeStyles}`}
                >
                  {modeBadge}
                </span>
              )}
              {effectiveWarpActive && poseIsModified && (
                <span
                  data-testid={`${testIdPrefix}-warped-indicator`}
                  className="px-1.5 py-0.5 rounded bg-[#F59E22]/20 border border-[#F59E22]/40 text-[#FDE68A] text-[9px] font-bold uppercase whitespace-nowrap"
                >
                  Pose Modified
                </span>
              )}
              {compareOriginal && (
                <span className="px-1.5 py-0.5 rounded bg-white/15 border border-white/30 text-white text-[9px] font-bold uppercase whitespace-nowrap">
                  Original Photo
                </span>
              )}
            </div>
            {subtitle && !compact && (
              <div className="text-[10px] text-[#93A3BD] truncate">{subtitle}</div>
            )}
          </div>
        </div>

        {/* Dedicated Zoom / Pan / Overlay Controls (all outside the photo!) */}
        <div className="flex items-center gap-1 shrink-0">
          <div className="inline-flex items-center rounded-md border border-[#23314C] bg-[#0B101C] p-0.5">
            <button
              type="button"
              data-testid={`${testIdPrefix}-tool-joint`}
              onClick={() => setTool('joint')}
              title="Move Joints"
              aria-label="Move joints tool"
              aria-pressed={tool === 'joint'}
              className={`h-6 px-1.5 rounded inline-flex items-center gap-1 text-[10px] font-semibold transition-colors ${
                tool === 'joint'
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <MousePointer2 className="w-3 h-3" />
              <span className="hidden sm:inline">Joint</span>
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-tool-pan`}
              onClick={() => setTool('pan')}
              title="Pan View"
              aria-label="Pan view tool"
              aria-pressed={tool === 'pan'}
              className={`h-6 px-1.5 rounded inline-flex items-center gap-1 text-[10px] font-semibold transition-colors ${
                tool === 'pan'
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Hand className="w-3 h-3" />
              <span className="hidden sm:inline">Pan</span>
            </button>
          </div>

          <div className="inline-flex items-center rounded-md border border-[#23314C] bg-[#0B101C] p-0.5">
            <button
              type="button"
              data-testid={`${testIdPrefix}-zoom-out`}
              onClick={() => setZoom((z) => clampZoom(z / 1.25))}
              title="Zoom out"
              aria-label="Zoom out"
              className="w-6 h-6 rounded inline-flex items-center justify-center text-[#CBD5E1] hover:bg-[#182338]"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span
              data-testid={`${testIdPrefix}-zoom-label`}
              className="px-1.5 text-[10px] font-mono text-[#CBD5E1] min-w-[38px] text-center"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              data-testid={`${testIdPrefix}-zoom-in`}
              onClick={() => setZoom((z) => clampZoom(z * 1.25))}
              title="Zoom in"
              aria-label="Zoom in"
              className="w-6 h-6 rounded inline-flex items-center justify-center text-[#CBD5E1] hover:bg-[#182338]"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid={`${testIdPrefix}-zoom-reset`}
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              title="Reset zoom and pan"
              aria-label="Reset zoom and pan"
              className="w-6 h-6 rounded inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
            >
              <Maximize2 className="w-3 h-3" />
            </button>
          </div>

          {imageSrc && showPhoto && enablePhotoWarp && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-toggle-mesh`}
              onClick={() => setLocalMeshVisible((v) => !v)}
              title="Toggle warp mesh preview"
              aria-label="Toggle warp mesh preview"
              aria-pressed={meshVisible}
              className={`w-6 h-6 rounded border inline-flex items-center justify-center transition-colors ${
                meshVisible
                  ? 'border-[#23E2B8] bg-[#23E2B8]/15 text-[#23E2B8]'
                  : 'border-[#23314C] bg-[#0B101C] text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Grid3X3 className="w-3 h-3" />
            </button>
          )}

          {imageSrc && showPhoto && (
            <button
              type="button"
              data-testid={`${testIdPrefix}-toggle-skeleton`}
              onClick={() => setLocalSkeletonVisible((v) => !v)}
              title={localSkeletonVisible ? 'Hide skeleton overlay' : 'Show skeleton overlay'}
              aria-label={localSkeletonVisible ? 'Hide skeleton overlay' : 'Show skeleton overlay'}
              aria-pressed={localSkeletonVisible}
              className={`w-6 h-6 rounded border inline-flex items-center justify-center transition-colors ${
                localSkeletonVisible
                  ? 'border-[#23E2B8]/60 bg-[#23E2B8]/15 text-[#23E2B8]'
                  : 'border-[#23314C] bg-[#0B101C] text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {localSkeletonVisible ? (
                <Eye className="w-3 h-3" />
              ) : (
                <EyeOff className="w-3 h-3" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Dedicated Unobstructed Composition / Photo Preview Area */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onPointerDown={handleViewportPointerDown}
        onPointerMove={handleViewportPointerMove}
        onPointerUp={handleViewportPointerUp}
        onPointerCancel={handleViewportPointerUp}
        className={`relative flex-1 min-h-[260px] flex items-center justify-center p-2 sm:p-3 bg-[#05080F] overflow-hidden select-none touch-none ${
          tool === 'pan' ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : ''
        }`}
      >
        <div
          className="relative flex items-center justify-center w-full h-full"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: 'center center',
            willChange: 'transform',
          }}
        >
          <div
            className="relative rounded-lg overflow-hidden border border-[#1E2B44] shadow-2xl select-none touch-none"
            style={{
              aspectRatio: `${imageAspect}`,
              height: imageAspect < 1 ? '100%' : 'auto',
              width: imageAspect >= 1 ? '100%' : 'auto',
              maxHeight: '100%',
              maxWidth: '100%',
            }}
          >
            {/* Invisible sizing canvas keeps aspect-ratio box full-size reliably across browsers */}
            <svg
              viewBox={`0 0 ${vw} ${vh}`}
              aria-hidden="true"
              className="block h-full w-full pointer-events-none select-none opacity-0"
            />

            {/* Subtle grid behind standalone stickman character */}
            {(!imageSrc || !showPhoto) && (
              <div
                className="absolute inset-0"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(35,49,76,0.42) 1px, transparent 1px), linear-gradient(to bottom, rgba(35,49,76,0.42) 1px, transparent 1px)',
                  backgroundSize: '28px 28px',
                  backgroundColor: '#0B101C',
                }}
              />
            )}

            {/* Real-time Warped Photo Canvas (used in Photo Pose editing mode) */}
            {imageSrc && showPhoto && enablePhotoWarp && basePose && (
              <canvas
                ref={warpCanvasRef}
                data-testid={`${testIdPrefix}-warp-canvas`}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                style={{ opacity: photoOpacity / 100 }}
              />
            )}

            {/* Fallback static untouched photo when warp mode is off */}
            {imageSrc && showPhoto && (!enablePhotoWarp || !basePose) && (
              <img
                src={imageSrc}
                alt="Uploaded person reference"
                draggable={false}
                className="absolute inset-0 w-full h-full object-contain pointer-events-none select-none"
                style={{ opacity: photoOpacity / 100 }}
              />
            )}

            {/* Interactive SVG Skeleton Overlay (non-obstructive thin outline over photos!) */}
            <svg
              ref={svgRef}
              viewBox={`0 0 ${vw} ${vh}`}
              className={`absolute inset-0 w-full h-full touch-none ${
                skeletonVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
              }`}
              style={{
                opacity: skeletonVisible ? (imageSrc && showPhoto ? skeletonOpacity / 100 : 1) : 0,
              }}
            >
              {/* Bones */}
              <g
                stroke={strokeColor}
                strokeWidth={boneStroke}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={imageSrc && showPhoto ? '10 6' : undefined}
              >
                {STICKMAN_BONES.map(([fromId, toId]) => {
                  const a = pose[fromId];
                  const b = pose[toId];
                  return (
                    <line
                      key={`${fromId}-${toId}`}
                      x1={a.x * vw}
                      y1={a.y * vh}
                      x2={b.x * vw}
                      y2={b.y * vh}
                      opacity={imageSrc && showPhoto ? 0.85 : 0.96}
                    />
                  );
                })}
              </g>

              {/* Head circle — NEVER fills dark/opaque over a real person's face! */}
              <circle
                cx={headX}
                cy={headY}
                r={headR}
                fill={
                  imageSrc && showPhoto
                    ? 'transparent'
                    : headFilled
                      ? strokeColor
                      : 'rgba(9,13,22,0.55)'
                }
                stroke={strokeColor}
                strokeWidth={boneStroke}
                strokeDasharray={imageSrc && showPhoto ? '10 6' : undefined}
              />

              {/* Editable Joint Handles */}
              {STICKMAN_JOINT_IDS.map((jointId) => {
                const pt = pose[jointId];
                const cx = pt.x * vw;
                const cy = pt.y * vh;
                const isActive =
                  draggingJoint === jointId ||
                  hoveredJoint === jointId ||
                  selectedJointId === jointId;
                const radius =
                  imageSrc && showPhoto ? (isActive ? 17 : 12) : isActive ? 22 : 16;
                return (
                  <g key={jointId}>
                    {(showLabels || isActive) && !draggingJoint && (
                      <g pointerEvents="none">
                        <rect
                          x={cx + 20}
                          y={cy - 16}
                          width={STICKMAN_JOINT_LABELS[jointId].length * 13 + 18}
                          height={30}
                          rx={7}
                          fill="rgba(9,13,22,0.88)"
                          stroke="rgba(35,226,184,0.45)"
                          strokeWidth={2}
                        />
                        <text
                          x={cx + 29}
                          y={cy + 6}
                          fill="#EEF2F7"
                          fontSize="20"
                          fontWeight="600"
                          fontFamily="DM Sans, system-ui, sans-serif"
                        >
                          {STICKMAN_JOINT_LABELS[jointId]}
                        </text>
                      </g>
                    )}
                    {/* Transparent generous hit target for easy touch/mouse grabbing */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={28}
                      fill="transparent"
                      className={tool === 'pan' ? 'cursor-grab' : 'cursor-grab active:cursor-grabbing'}
                      onPointerEnter={() => setHoveredJoint(jointId)}
                      onPointerLeave={() => setHoveredJoint((h) => (h === jointId ? null : h))}
                      onPointerDown={(e) => handleJointPointerDown(jointId, e)}
                    />
                    {/* Crisp visible handle */}
                    <circle
                      data-testid={`${testIdPrefix}-joint-${jointId}`}
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill={isActive ? '#FFFFFF' : jointColor}
                      stroke={isActive ? '#23E2B8' : '#090D16'}
                      strokeWidth={isActive ? 5 : 3}
                      pointerEvents="none"
                      className="transition-[r] duration-75"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      </div>

      {/* Tiny bottom status strip OUTSIDE the photo area showing active joint coordinates */}
      <div className="px-3 py-1 border-t border-[#1E2B44] bg-[#0B101C] flex items-center justify-between gap-2 text-[10px] text-[#93A3BD] shrink-0">
        <span className="truncate">
          {tool === 'pan'
            ? 'Drag anywhere to pan · Use + / − or Ctrl+Scroll to zoom'
            : activeLabelJoint
              ? `${STICKMAN_JOINT_LABELS[activeLabelJoint]}: ${Math.round(pose[activeLabelJoint].x * 100)}%, ${Math.round(pose[activeLabelJoint].y * 100)}%`
              : 'Drag any joint dot to edit pose'}
        </span>
        <span className="font-mono text-[#64748B] shrink-0">
          {effectiveWarpActive
            ? poseIsModified
              ? 'Live 2D Mesh Warp'
              : 'Ready to warp'
            : showPhoto && imageSrc
              ? 'Reference photo'
              : 'Standalone rig'}
        </span>
      </div>
    </div>
  );
};
