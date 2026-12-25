import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  ClipboardPaste,
  Copy,
  CopyPlus,
  Diamond,
  Film,
  FolderPlus,
  Image as ImageIcon,
  Layers,
  Music,
  Pencil,
  Scissors,
  Settings2,
  Sliders,
  Sparkles,
  Trash2,
  Type,
} from 'lucide-react';
import { formatTimecode } from '../engine/timelineMath';

export type TimelineContextMenuState =
  | {
      kind: 'clip';
      x: number;
      y: number;
      layerId: string;
      layerName: string;
      selectedCount: number;
      clickedTime: number;
    }
  | {
      kind: 'empty';
      x: number;
      y: number;
      clickedTime: number;
    };

export type TimelineMenuAction =
  | 'cut'
  | 'copy'
  | 'duplicate'
  | 'delete'
  | 'rename'
  | 'pasteAttributes'
  | 'properties'
  | 'pasteAtClick'
  | 'pasteAtPlayhead'
  | 'addImage'
  | 'addVideo'
  | 'addAudio'
  | 'addText'
  | 'addShape'
  | 'addComposition'
  | 'createGroup'
  | 'timelineSettings';

interface TimelineContextMenuProps {
  state: TimelineContextMenuState;
  playheadTime: number;
  fps: number;
  canPaste: boolean;
  canPasteAttributes: boolean;
  selectedCount: number;
  onAction: (action: TimelineMenuAction, clickedTime: number, layerId?: string) => void;
  onClose: () => void;
}

interface MenuItemSpec {
  id: TimelineMenuAction;
  label: string;
  shortcut?: string;
  icon: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
}

export const TimelineContextMenu: React.FC<TimelineContextMenuProps> = ({
  state,
  playheadTime,
  fps,
  canPaste,
  canPasteAttributes,
  selectedCount,
  onAction,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number }>({
    left: state.x,
    top: state.y,
  });

  const isMac =
    typeof navigator !== 'undefined' && /Mac|iPhone|iPad/i.test(navigator.platform);
  const mod = isMac ? '⌘' : 'Ctrl+';

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const width = el.offsetWidth;
    const height = el.offsetHeight;
    const maxX = Math.max(8, window.innerWidth - width - 10);
    const maxY = Math.max(8, window.innerHeight - height - 10);
    setPos({
      left: Math.max(8, Math.min(state.x, maxX)),
      top: Math.max(8, Math.min(state.y, maxY)),
    });
  }, [state.x, state.y, state.kind]);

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

  const groups: MenuItemSpec[][] =
    state.kind === 'clip'
      ? [
          [
            {
              id: 'cut',
              label: 'Cut Clip',
              shortcut: `${mod}X`,
              icon: <Scissors className="w-3.5 h-3.5 text-[#F59E22]" />,
            },
            {
              id: 'copy',
              label: 'Copy Clip',
              shortcut: `${mod}C`,
              icon: <Copy className="w-3.5 h-3.5 text-[#7DD3FC]" />,
            },
            {
              id: 'duplicate',
              label: 'Duplicate Clip',
              shortcut: `${mod}D`,
              icon: <CopyPlus className="w-3.5 h-3.5 text-[#23E2B8]" />,
            },
            {
              id: 'delete',
              label: 'Delete Clip',
              shortcut: 'Del',
              danger: true,
              icon: <Trash2 className="w-3.5 h-3.5 text-[#EF4444]" />,
            },
          ],
          [
            {
              id: 'rename',
              label: 'Rename Clip',
              shortcut: 'F2',
              icon: <Pencil className="w-3.5 h-3.5 text-[#CBD5E1]" />,
            },
            {
              id: 'pasteAttributes',
              label: 'Paste Attributes',
              disabled: !canPasteAttributes,
              icon: <Sparkles className="w-3.5 h-3.5 text-[#A78BFA]" />,
            },
          ],
          [
            {
              id: 'properties',
              label: 'Properties',
              icon: <Sliders className="w-3.5 h-3.5 text-[#23E2B8]" />,
            },
          ],
        ]
      : [
          [
            {
              id: 'pasteAtClick',
              label: 'Paste Clip',
              shortcut: `${mod}V`,
              disabled: !canPaste,
              icon: <ClipboardPaste className="w-3.5 h-3.5 text-[#23E2B8]" />,
            },
            {
              id: 'pasteAtPlayhead',
              label: 'Paste at Playhead',
              disabled: !canPaste,
              icon: <ClipboardPaste className="w-3.5 h-3.5 text-[#F59E22]" />,
            },
          ],
          [
            {
              id: 'addImage',
              label: 'Add Image',
              icon: <ImageIcon className="w-3.5 h-3.5 text-[#7DD3FC]" />,
            },
            {
              id: 'addVideo',
              label: 'Add Video',
              icon: <Film className="w-3.5 h-3.5 text-[#A78BFA]" />,
            },
            {
              id: 'addAudio',
              label: 'Add Audio',
              icon: <Music className="w-3.5 h-3.5 text-[#34D399]" />,
            },
            {
              id: 'addText',
              label: 'Add Text',
              icon: <Type className="w-3.5 h-3.5 text-[#23E2B8]" />,
            },
            {
              id: 'addShape',
              label: 'Add Shape',
              icon: <Diamond className="w-3.5 h-3.5 text-[#F59E22]" />,
            },
            {
              id: 'addComposition',
              label: 'Add Composition',
              icon: <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />,
            },
          ],
          [
            {
              id: 'createGroup',
              label: 'Create New Group',
              icon: <FolderPlus className="w-3.5 h-3.5 text-[#23E2B8]" />,
            },
            {
              id: 'timelineSettings',
              label: 'Timeline Settings',
              icon: <Settings2 className="w-3.5 h-3.5 text-[#CBD5E1]" />,
            },
          ],
        ];

  const headerSubtitle =
    state.kind === 'clip'
      ? state.selectedCount > 1
        ? `${state.selectedCount} clips selected`
        : state.layerName
      : `${formatTimecode(state.clickedTime, fps)} · PH ${formatTimecode(playheadTime, fps)}`;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={state.kind === 'clip' ? 'Clip context menu' : 'Timeline context menu'}
      data-testid="timeline-context-menu"
      data-menu-kind={state.kind}
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-[70] min-w-[264px] max-w-[92vw] max-h-[calc(100dvh-16px)] overflow-y-auto rounded-xl bg-[#0B111E]/98 border border-[#2B3D5E] shadow-[0_20px_50px_rgba(0,0,0,0.72)] backdrop-blur-md py-1.5 text-[#EEF2F7] select-none dc-modal-in"
    >
      <div className="px-3 py-1.5 border-b border-[#1D2A42] flex items-center justify-between gap-2">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7D91B2] shrink-0">
          {state.kind === 'clip' ? 'Clip Actions' : 'Timeline'}
        </span>
        <span className="text-[10px] font-mono tabular-nums text-[#93A3BD] truncate max-w-[175px]">
          {headerSubtitle}
        </span>
      </div>

      <div className="py-1">
        {groups.map((group, gIdx) => (
          <React.Fragment key={gIdx}>
            {gIdx > 0 && <div className="my-1 border-t border-[#1D2A42]" />}
            {group.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                data-testid={`ctx-${item.id}`}
                disabled={item.disabled}
                onClick={() => {
                  if (item.disabled) return;
                  onAction(
                    item.id,
                    state.clickedTime,
                    state.kind === 'clip' ? state.layerId : undefined,
                  );
                  onClose();
                }}
                className={`w-full px-3 py-1.5 text-left text-xs flex items-center justify-between gap-3 transition-colors disabled:opacity-35 disabled:pointer-events-none ${
                  item.danger
                    ? 'text-[#FCA5A5] hover:bg-[#3A1620] hover:text-[#FEE2E2]'
                    : 'text-[#DCE5F2] hover:bg-[#192742] hover:text-[#FFFFFF]'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <span className="shrink-0">{item.icon}</span>
                  <span className="truncate font-medium">
                    {item.label}
                    {item.id === 'createGroup' && state.kind === 'empty' && selectedCount > 0
                      ? ` (${selectedCount})`
                      : ''}
                  </span>
                </span>
                {item.shortcut && (
                  <kbd className="shrink-0 px-1.5 py-0.5 rounded bg-[#090D16] border border-[#23314C] font-mono text-[10px] text-[#8EA1BF] leading-none">
                    {item.shortcut}
                  </kbd>
                )}
              </button>
            ))}
          </React.Fragment>
        ))}
      </div>
    </div>
  );
};
