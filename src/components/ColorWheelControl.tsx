import React, { useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { DEFAULT_COLOR_WHEEL, clampColorWheel, isNeutralColorWheel } from '../engine/colorGrading';
import type { ColorWheelValue } from '../engine/types';

interface ColorWheelControlProps {
  label: string;
  value: ColorWheelValue;
  size?: number;
  testIdPrefix?: string;
  onChange: (next: ColorWheelValue, commit?: boolean) => void;
}

export const ColorWheelControl: React.FC<ColorWheelControlProps> = ({
  label,
  value,
  size = 86,
  testIdPrefix,
  onChange,
}) => {
  const wheelRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState(false);

  const safeVal = clampColorWheel(value);
  const isNeutral = isNeutralColorWheel(safeVal);

  const pointToWheel = (clientX: number, clientY: number): ColorWheelValue => {
    const el = wheelRef.current;
    if (!el) return safeVal;
    const rect = el.getBoundingClientRect();
    const r = Math.max(1, rect.width / 2);
    const nx = (clientX - (rect.left + rect.width / 2)) / r;
    const ny = (clientY - (rect.top + rect.height / 2)) / r;
    return clampColorWheel({ x: nx, y: ny, lum: safeVal.lum });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    setDragging(true);
    onChange(pointToWheel(e.clientX, e.clientY), false);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    e.preventDefault();
    onChange(pointToWheel(e.clientX, e.clientY), false);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    setDragging(false);
    onChange(pointToWheel(e.clientX, e.clientY), true);
  };

  // Match puck coordinates strictly inside unit circle
  const puckLeft = 50 + safeVal.x * 46;
  const puckTop = 50 + safeVal.y * 46;
  const satPct = Math.round(Math.min(1, Math.hypot(safeVal.x, safeVal.y)) * 100);

  return (
    <div
      data-testid={testIdPrefix}
      className="flex flex-col items-center gap-1.5 rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2"
    >
      <div className="w-full text-center">
        <span className="text-[10px] font-semibold tracking-tight text-[#CBD5E1] whitespace-nowrap">
          {label}
        </span>
      </div>

      {/* Interactive Circular Color Wheel (matches wheelToRgbOffset angle!) */}
      <div
        ref={wheelRef}
        role="slider"
        tabIndex={0}
        aria-label={`${label} color wheel`}
        aria-valuetext={`${satPct}% tint, lum ${Math.round(safeVal.lum * 100)}%`}
        data-testid={testIdPrefix ? `${testIdPrefix}-disc` : undefined}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onDoubleClick={() => onChange({ ...DEFAULT_COLOR_WHEEL }, true)}
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background:
            'radial-gradient(circle, rgba(255,255,255,0.92) 0%, rgba(255,255,255,0.18) 46%, rgba(0,0,0,0) 76%), conic-gradient(from 90deg, #ff0000, #ffff00, #00ff00, #00ffff, #0000ff, #ff00ff, #ff0000)',
        }}
        className="relative rounded-full border border-[#334155] shadow-inner cursor-crosshair touch-none select-none shrink-0"
      >
        {/* Subtle neutral crosshair */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1 bottom-1 w-px -translate-x-1/2 bg-black/25"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1 right-1 h-px -translate-y-1/2 bg-black/25"
        />
        {/* Draggable Puck */}
        <div
          aria-hidden="true"
          style={{ left: `${puckLeft}%`, top: `${puckTop}%` }}
          className={`pointer-events-none absolute w-3.5 h-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 shadow-md transition-transform ${
            dragging
              ? 'border-[#23E2B8] bg-white scale-110'
              : 'border-white bg-[#090D16]/75'
          }`}
        />
      </div>

      {/* Dedicated Luminance Bar (Lift / Gamma / Gain) */}
      <div className="w-full space-y-0.5">
        <input
          type="range"
          min={-100}
          max={100}
          step={1}
          value={Math.round(safeVal.lum * 100)}
          aria-label={`${label} luminance`}
          data-testid={testIdPrefix ? `${testIdPrefix}-lum` : undefined}
          onChange={(e) =>
            onChange({ ...safeVal, lum: Number(e.target.value) / 100 }, false)
          }
          onPointerUp={(e) =>
            onChange(
              { ...safeVal, lum: Number((e.target as HTMLInputElement).value) / 100 },
              true,
            )
          }
          className="w-full h-1.5 rounded-lg appearance-none bg-gradient-to-r from-[#090D16] via-[#64748B] to-[#F8FAFC] accent-[#23E2B8] cursor-pointer"
        />
        <div className="flex items-center justify-between text-[9px] font-mono tabular-nums text-[#93A3BD]">
          <span>{satPct}%</span>
          <button
            type="button"
            data-testid={testIdPrefix ? `${testIdPrefix}-reset` : undefined}
            disabled={isNeutral}
            onClick={() => onChange({ ...DEFAULT_COLOR_WHEEL }, true)}
            title={`Reset ${label}`}
            aria-label={`Reset ${label} color wheel`}
            className="w-4 h-4 rounded inline-flex items-center justify-center text-[#64748B] hover:text-[#23E2B8] disabled:opacity-30 transition-colors"
          >
            <RotateCcw className="w-2.5 h-2.5" />
          </button>
          <span>{safeVal.lum >= 0 ? `+${Math.round(safeVal.lum * 100)}` : Math.round(safeVal.lum * 100)}</span>
        </div>
      </div>
    </div>
  );
};
