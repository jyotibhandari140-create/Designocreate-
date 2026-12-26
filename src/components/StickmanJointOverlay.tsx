import React, { useRef, useState } from 'react';
import { Check, PersonStanding } from 'lucide-react';
import { evaluateLayer } from '../engine/animation';
import {
  STICKMAN_BONES,
  STICKMAN_JOINT_IDS,
  STICKMAN_JOINT_LABELS,
  evaluateStickmanPose,
  updatePoseJoint,
} from '../engine/stickman';
import type { StickmanJointId, StickmanLayer, StickmanPose } from '../engine/types';

interface StickmanJointOverlayProps {
  layer: StickmanLayer;
  currentTime: number;
  width: number;
  height: number;
  projectWorldPoint: (wx: number, wy: number, wz: number) => { x: number; y: number } | null;
  onUpdatePose: (layerId: string, nextPose: StickmanPose) => void;
  onExit: () => void;
}

export const StickmanJointOverlay: React.FC<StickmanJointOverlayProps> = ({
  layer,
  currentTime,
  width,
  height,
  projectWorldPoint,
  onUpdatePose,
  onExit,
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [draggingJoint, setDraggingJoint] = useState<StickmanJointId | null>(null);
  const [hoveredJoint, setHoveredJoint] = useState<StickmanJointId | null>(null);

  const evalState = evaluateLayer(layer, currentTime);
  const t = evalState.transform;
  const pose = evaluateStickmanPose(layer.content, currentTime);
  const scaleFactor = t.scale / 100;
  const halfW = (layer.content.width * scaleFactor) / 2;
  const halfH = (layer.content.height * scaleFactor) / 2;
  const rotRad = (t.rotation * Math.PI) / 180;
  const cosR = Math.cos(rotRad);
  const sinR = Math.sin(rotRad);

  const normToScreen = (nx: number, ny: number) => {
    const lx = (nx - 0.5) * 2 * halfW;
    const ly = (0.5 - ny) * 2 * halfH;
    const wx = t.x + lx * cosR - ly * sinR;
    const wy = t.y + lx * sinR + ly * cosR;
    return projectWorldPoint(wx, wy, t.z);
  };

  // Approximate inverse screen->normalized mapping using the projected quad corners
  const topLeft = normToScreen(0, 0);
  const topRight = normToScreen(1, 0);
  const bottomLeft = normToScreen(0, 1);

  const screenToNorm = (sx: number, sy: number) => {
    if (!topLeft || !topRight || !bottomLeft) return { x: 0.5, y: 0.5 };
    const ux = topRight.x - topLeft.x;
    const uy = topRight.y - topLeft.y;
    const vx = bottomLeft.x - topLeft.x;
    const vy = bottomLeft.y - topLeft.y;
    const det = ux * vy - uy * vx;
    if (Math.abs(det) < 1e-4) return { x: 0.5, y: 0.5 };
    const dx = sx - topLeft.x;
    const dy = sy - topLeft.y;
    const nx = (dx * vy - dy * vx) / det;
    const ny = (ux * dy - uy * dx) / det;
    return {
      x: Math.max(0.01, Math.min(0.99, nx)),
      y: Math.max(0.01, Math.min(0.99, ny)),
    };
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!draggingJoint || !svgRef.current) return;
    e.preventDefault();
    const rect = svgRef.current.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const norm = screenToNorm(sx, sy);
    onUpdatePose(layer.id, updatePoseJoint(pose, draggingJoint, norm.x, norm.y));
  };

  const activeJoint = draggingJoint ?? hoveredJoint;

  return (
    <div
      data-testid="stickman-joint-overlay"
      className="absolute inset-0 z-30 pointer-events-none"
    >
      {/* Floating toolbar */}
      <div className="pointer-events-auto absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-xl border border-[#23314C] bg-[#0B101C]/95 backdrop-blur-md shadow-xl">
        <PersonStanding className="w-4 h-4 text-[#23E2B8]" />
        <span className="text-xs font-semibold text-[#EEF2F7] whitespace-nowrap">
          {activeJoint ? STICKMAN_JOINT_LABELS[activeJoint] : 'Drag any joint'}
        </span>
        <button
          type="button"
          data-testid="stickman-joint-done-btn"
          onClick={onExit}
          className="h-7 px-3 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] text-[#090D16] text-[11px] font-bold inline-flex items-center gap-1"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          Done
        </button>
      </div>

      <svg
        ref={svgRef}
        width={width}
        height={height}
        className="w-full h-full pointer-events-auto touch-none"
        onPointerMove={handlePointerMove}
        onPointerUp={() => setDraggingJoint(null)}
        onPointerCancel={() => setDraggingJoint(null)}
      >
        {/* Dashed guide lines */}
        <g stroke="#23E2B8" strokeWidth={1.5} strokeDasharray="4 4" opacity={0.65}>
          {STICKMAN_BONES.map(([aId, bId]) => {
            const pa = normToScreen(pose[aId].x, pose[aId].y);
            const pb = normToScreen(pose[bId].x, pose[bId].y);
            if (!pa || !pb) return null;
            return (
              <line key={`${aId}-${bId}`} x1={pa.x} y1={pa.y} x2={pb.x} y2={pb.y} />
            );
          })}
        </g>

        {/* Joint handles */}
        {STICKMAN_JOINT_IDS.map((id) => {
          const p = normToScreen(pose[id].x, pose[id].y);
          if (!p) return null;
          const isActive = draggingJoint === id || hoveredJoint === id;
          return (
            <circle
              key={id}
              data-testid={`stage-joint-${id}`}
              cx={p.x}
              cy={p.y}
              r={isActive ? 9 : 7}
              fill={isActive ? '#FFFFFF' : '#F59E22'}
              stroke={isActive ? '#23E2B8' : '#090D16'}
              strokeWidth={2}
              className="cursor-grab active:cursor-grabbing"
              onPointerEnter={() => setHoveredJoint(id)}
              onPointerLeave={() => setHoveredJoint((h) => (h === id ? null : h))}
              onPointerDown={(e) => {
                e.stopPropagation();
                e.preventDefault();
                (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
                setDraggingJoint(id);
              }}
            />
          );
        })}
      </svg>
    </div>
  );
};
