import React, { useEffect, useRef } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Check,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
} from 'lucide-react';
import type { TextLayer } from '../engine/types';

interface ExpandableTextEditorProps {
  layer: TextLayer;
  collapsed: boolean;
  autoFocus?: boolean;
  onToggleCollapse: () => void;
  onDone: () => void;
  onChange: (patch: Record<string, unknown>, commit?: boolean) => void;
}

export const ExpandableTextEditor: React.FC<ExpandableTextEditorProps> = ({
  layer,
  collapsed,
  autoFocus = false,
  onToggleCollapse,
  onDone,
  onChange,
}) => {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const c = layer.content;

  useEffect(() => {
    if (collapsed) return;
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const nextH = Math.min(200, Math.max(68, el.scrollHeight));
    el.style.height = `${nextH}px`;
  }, [c.text, collapsed]);

  useEffect(() => {
    if (!autoFocus || collapsed) return;
    const timer = window.setTimeout(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus({ preventScroll: true });
        const len = el.value.length;
        el.setSelectionRange(len, len);
      }
    }, 40);
    return () => window.clearTimeout(timer);
  }, [autoFocus, collapsed, layer.id]);

  if (collapsed) {
    return (
      <div
        data-testid="expandable-text-editor"
        data-collapsed="true"
        className="rounded-xl bg-[#121A2B] border border-[#23314C] p-2.5 flex items-center justify-between gap-2"
      >
        <button
          type="button"
          onClick={onToggleCollapse}
          data-testid="expandable-text-collapse-btn"
          aria-expanded="false"
          className="flex-1 min-w-0 min-h-[40px] px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-left flex items-center justify-between gap-2"
        >
          <span className="text-xs text-[#EEF2F7] truncate">
            {c.text.trim() ? c.text : 'Tap to edit text…'}
          </span>
          <span className="shrink-0 inline-flex items-center gap-1 text-[11px] font-medium text-[#23E2B8]">
            <ChevronUp className="w-3.5 h-3.5" />
            Expand
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            onChange({ text: c.text }, true);
            onDone();
          }}
          data-testid="expandable-text-done-btn"
          className="min-h-[40px] px-3.5 rounded-lg bg-[#23E2B8] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1 shrink-0"
        >
          <Check className="w-3.5 h-3.5 stroke-[2.5]" />
          Done
        </button>
      </div>
    );
  }

  return (
    <div
      data-testid="expandable-text-editor"
      data-collapsed="false"
      className="rounded-xl bg-[#121A2B] border border-[#23E2B8]/40 p-3 space-y-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[#EEF2F7] truncate">
          Editing · {layer.name}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onToggleCollapse}
            data-testid="expandable-text-collapse-btn"
            aria-expanded="true"
            className="h-9 px-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#EEF2F7] inline-flex items-center gap-1"
          >
            <ChevronDown className="w-3.5 h-3.5" />
            Collapse
          </button>
          <button
            type="button"
            onClick={() => {
              onChange({ text: c.text }, true);
              onDone();
            }}
            data-testid="expandable-text-done-btn"
            className="h-9 px-3.5 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-semibold inline-flex items-center gap-1"
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            Done
          </button>
        </div>
      </div>

      <textarea
        ref={textareaRef}
        rows={2}
        aria-label="Multiline text editor"
        data-testid="expandable-text-textarea"
        value={c.text}
        disabled={layer.locked}
        placeholder="Type headline or multiline caption…"
        onChange={(e) => onChange({ text: e.target.value }, false)}
        onBlur={() => onChange({ text: c.text }, true)}
        className="w-full min-h-[68px] max-h-[200px] p-2.5 rounded-lg bg-[#090D16] border border-[#23314C] focus:border-[#23E2B8] focus:outline-none text-sm text-[#EEF2F7] leading-snug resize-none overflow-y-auto"
      />

      {/* Quick Typography Row */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#090D16] border border-[#23314C]">
          {([
            ['left', AlignLeft],
            ['center', AlignCenter],
            ['right', AlignRight],
          ] as const).map(([align, Icon]) => (
            <button
              key={align}
              type="button"
              onClick={() => onChange({ align }, true)}
              aria-label={`Align ${align}`}
              aria-pressed={c.align === align}
              className={`h-8 w-8 rounded inline-flex items-center justify-center transition-colors ${
                c.align === align
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Icon className="w-4 h-4" />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#090D16] border border-[#23314C] p-1">
          <button
            type="button"
            aria-label="Decrease font size"
            onClick={() => onChange({ fontSize: Math.max(24, c.fontSize - 8) }, true)}
            className="h-8 w-8 rounded inline-flex items-center justify-center text-[#CBD5E1] hover:bg-[#182338]"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-xs tabular-nums text-[#EEF2F7] px-1.5 min-w-[38px] text-center">
            {c.fontSize}px
          </span>
          <button
            type="button"
            aria-label="Increase font size"
            onClick={() => onChange({ fontSize: Math.min(200, c.fontSize + 8) }, true)}
            className="h-8 w-8 rounded inline-flex items-center justify-center text-[#CBD5E1] hover:bg-[#182338]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <label
            className="h-9 px-2 rounded-lg bg-[#090D16] border border-[#23314C] inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1]"
            title="Text color"
          >
            <input
              type="color"
              aria-label="Text color"
              value={c.color}
              onChange={(e) => onChange({ color: e.target.value }, true)}
              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
            />
            <span>Ink</span>
          </label>
          <label
            className="h-9 px-2 rounded-lg bg-[#090D16] border border-[#23314C] inline-flex items-center gap-1.5 text-[11px] text-[#CBD5E1]"
            title="Backdrop fill"
          >
            <input
              type="color"
              aria-label="Text backing color"
              value={c.backgroundColor || '#09132B'}
              onChange={(e) => onChange({ backgroundColor: e.target.value }, true)}
              className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
            />
            <span>Box</span>
          </label>
          {c.backgroundColor && (
            <button
              type="button"
              onClick={() => onChange({ backgroundColor: '' }, true)}
              className="h-9 px-2 rounded-lg bg-[#090D16] border border-[#23314C] text-[11px] text-[#93A3BD]"
            >
              Clear
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
