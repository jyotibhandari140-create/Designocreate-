import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Crop,
  Grid3X3,
  RotateCcw,
  Trash2,
  Type,
  ZoomIn,
} from 'lucide-react';
import type { Layer } from '../engine/types';

export interface StageContextMenuProps {
  x: number;
  y: number;
  hitLayer: Layer | null;
  canPaste: boolean;
  showGrid: boolean;
  onEditText?: () => void;
  onCrop?: (layerId: string) => void;
  onDuplicate?: (layerId: string) => void;
  onCopy?: (layerId: string) => void;
  onPaste?: () => void;
  onDelete?: (layerId: string) => void;
  onResetCamera: () => void;
  onResetZoom: () => void;
  onToggleGrid: () => void;
  onClose: () => void;
}

export const StageContextMenu: React.FC<StageContextMenuProps> = ({
  x,
  y,
  hitLayer,
  canPaste,
  showGrid,
  onEditText,
  onCrop,
  onDuplicate,
  onCopy,
  onPaste,
  onDelete,
  onResetCamera,
  onResetZoom,
  onToggleGrid,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const maxX = Math.max(8, window.innerWidth - width - 10);
    const maxY = Math.max(8, window.innerHeight - height - 10);
    setPos({
      left: Math.max(8, Math.min(x, maxX)),
      top: Math.max(8, Math.min(y, maxY)),
    });
  }, [x, y, hitLayer?.id]);

  useEffect(() => {
    const handlePointerDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    const handleBlur = () => onClose();

    window.addEventListener('pointerdown', handlePointerDown, true);
    window.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('blur', handleBlur);
    };
  }, [onClose]);

  const supportsCrop = Boolean(hitLayer && (hitLayer.type === 'image' || hitLayer.type === 'video'));

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={hitLayer ? `${hitLayer.name} actions` : 'Stage actions'}
      data-testid="stage-context-menu"
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-50 w-52 rounded-xl bg-[#101829]/95 backdrop-blur-md border border-[#23314C] shadow-2xl shadow-black/60 p-1.5 text-xs text-[#EEF2F7]"
    >
      {hitLayer ? (
        <>
          <div className="px-2.5 py-1.5 mb-1 border-b border-[#23314C]/80 flex items-center justify-between gap-2">
            <span className="font-semibold text-[#EEF2F7] truncate">{hitLayer.name}</span>
            <span className="text-[10px] uppercase tracking-wider text-[#93A3BD] shrink-0">
              {hitLayer.type}
            </span>
          </div>

          {hitLayer.type === 'text' && onEditText && (
            <button
              type="button"
              role="menuitem"
              disabled={hitLayer.locked}
              data-testid="stage-menu-edit-text"
              onClick={() => {
                if (hitLayer.locked) return;
                onClose();
                onEditText();
              }}
              className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent flex items-center gap-2.5 text-left text-[#23E2B8] transition-colors"
            >
              <Type className="w-3.5 h-3.5 shrink-0" />
              <span>Edit Text</span>
            </button>
          )}

          {supportsCrop && onCrop && (
            <button
              type="button"
              role="menuitem"
              disabled={hitLayer.locked}
              data-testid="stage-menu-crop"
              onClick={() => {
                if (hitLayer.locked) return;
                onClose();
                onCrop(hitLayer.id);
              }}
              className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent flex items-center gap-2.5 text-left text-[#23E2B8] transition-colors"
            >
              <Crop className="w-3.5 h-3.5 shrink-0" />
              <span>Crop</span>
            </button>
          )}

          {onDuplicate && (
            <button
              type="button"
              role="menuitem"
              data-testid="stage-menu-duplicate"
              onClick={() => {
                onClose();
                onDuplicate(hitLayer.id);
              }}
              className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left transition-colors"
            >
              <CopyPlus className="w-3.5 h-3.5 text-[#93A3BD] shrink-0" />
              <span>Duplicate</span>
            </button>
          )}

          {onCopy && (
            <button
              type="button"
              role="menuitem"
              data-testid="stage-menu-copy"
              onClick={() => {
                onClose();
                onCopy(hitLayer.id);
              }}
              className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left transition-colors"
            >
              <Copy className="w-3.5 h-3.5 text-[#93A3BD] shrink-0" />
              <span>Copy</span>
            </button>
          )}

          {onPaste && (
            <button
              type="button"
              role="menuitem"
              disabled={!canPaste}
              data-testid="stage-menu-paste"
              onClick={() => {
                if (!canPaste) return;
                onClose();
                onPaste();
              }}
              className="w-full min-h-[34px] px-2.5 rounded-lg flex items-center gap-2.5 text-left transition-colors disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#182338] disabled:hover:bg-transparent"
            >
              <ClipboardPaste className="w-3.5 h-3.5 text-[#93A3BD] shrink-0" />
              <span>Paste</span>
            </button>
          )}

          {onDelete && (
            <>
              <div className="my-1 border-t border-[#23314C]/80" />
              <button
                type="button"
                role="menuitem"
                data-testid="stage-menu-delete"
                onClick={() => {
                  onClose();
                  onDelete(hitLayer.id);
                }}
                className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#EF4444]/15 flex items-center gap-2.5 text-left text-[#F87171] transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete</span>
              </button>
            </>
          )}
        </>
      ) : (
        <>
          {canPaste && onPaste && (
            <>
              <button
                type="button"
                role="menuitem"
                data-testid="stage-menu-paste"
                onClick={() => {
                  onClose();
                  onPaste();
                }}
                className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left text-[#23E2B8] transition-colors"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span>Paste</span>
              </button>
              <div className="my-1 border-t border-[#23314C]/80" />
            </>
          )}

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onResetCamera();
            }}
            className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5 text-[#23E2B8] shrink-0" />
            <span>Reset Camera</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onResetZoom();
            }}
            className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5 text-[#93A3BD] shrink-0" />
            <span>Reset View Zoom</span>
          </button>

          <button
            type="button"
            role="menuitem"
            onClick={() => {
              onClose();
              onToggleGrid();
            }}
            className="w-full min-h-[34px] px-2.5 rounded-lg hover:bg-[#182338] flex items-center gap-2.5 text-left transition-colors"
          >
            <Grid3X3 className="w-3.5 h-3.5 text-[#93A3BD] shrink-0" />
            <span>{showGrid ? 'Hide Grid' : 'Show Grid'}</span>
          </button>
        </>
      )}
    </div>
  );
};
