import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, SlidersHorizontal, Check } from 'lucide-react';
import type { TabletKeyboardPreference } from '../shortcuts/deviceKeyboard';

interface TabletKeyboardPopoverProps {
  tabletPreference: TabletKeyboardPreference;
  physicalKeyboardDetected: boolean;
  showShortcutsButton: boolean;
  onChangePreference: (next: TabletKeyboardPreference) => void;
  onOpenShortcuts?: () => void;
  compact?: boolean;
}

export const TabletKeyboardPopover: React.FC<TabletKeyboardPopoverProps> = ({
  tabletPreference,
  physicalKeyboardDetected,
  showShortcutsButton,
  onChangePreference,
  onOpenShortcuts,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('touchstart', handleOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('touchstart', handleOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [open]);

  const isManuallyEnabled = tabletPreference === 'enabled';

  return (
    <div ref={rootRef} className="relative inline-flex items-center">
      <button
        type="button"
        data-testid="tablet-input-settings-btn"
        aria-label="Tablet input settings"
        aria-expanded={open}
        title="Tablet Input Settings"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className={`${
          compact ? 'h-9 px-2.5' : 'h-9 px-3'
        } rounded-lg bg-[#121A2B] hover:bg-[#182338] border ${
          open || isManuallyEnabled
            ? 'border-[#23E2B8]/60 text-[#23E2B8]'
            : 'border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
        } text-xs font-medium inline-flex items-center gap-1.5 transition-colors shrink-0`}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        <span className="hidden sm:inline">Input</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Tablet external keyboard settings"
          data-testid="tablet-input-popover"
          onClick={(e) => e.stopPropagation()}
          className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-[#0E1422] border border-[#23314C] shadow-2xl shadow-black/70 p-3.5 z-50 space-y-3"
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold text-[#EEF2F7]">Tablet External Keyboard</h3>
              <p className="text-[11px] text-[#8FA2C2] mt-0.5 leading-snug">
                Supports Bluetooth and USB keyboards. Virtual keyboards are ignored.
              </p>
            </div>
          </div>

          {/* Live Detection Status */}
          <div className="px-2.5 py-2 rounded-lg bg-[#090D16] border border-[#1E2B44] flex items-center gap-2 text-[11px]">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                physicalKeyboardDetected ? 'bg-[#23E2B8]' : 'bg-[#64748B]'
              }`}
            />
            <span className="text-[#CBD5E1]">
              {physicalKeyboardDetected
                ? 'External hardware keyboard detected'
                : 'No external keyboard detected yet'}
            </span>
          </div>

          {/* Manual Switch */}
          <div className="flex items-center justify-between gap-3 pt-0.5">
            <span className="text-xs font-medium text-[#EEF2F7]">
              Show Keyboard Shortcuts
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={showShortcutsButton}
              data-testid="tablet-shortcuts-toggle"
              onClick={() => {
                if (showShortcutsButton) {
                  onChangePreference('disabled');
                } else {
                  onChangePreference('enabled');
                }
              }}
              className={`relative w-10 h-5.5 rounded-full transition-colors shrink-0 ${
                showShortcutsButton ? 'bg-[#23E2B8]' : 'bg-[#23314C]'
              }`}
            >
              <span
                className={`block w-4 h-4 rounded-full bg-[#090D16] transition-transform ${
                  showShortcutsButton ? 'translate-x-5' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Mode Selector */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#090D16] border border-[#1E2B44]">
            {(
              [
                { id: 'auto', label: 'Auto' },
                { id: 'enabled', label: 'Always On' },
                { id: 'disabled', label: 'Hidden' },
              ] as const
            ).map((opt) => {
              const active = tabletPreference === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`tablet-kb-mode-${opt.id}`}
                  onClick={() => onChangePreference(opt.id)}
                  className={`h-7 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 transition-colors ${
                    active
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {showShortcutsButton && onOpenShortcuts && (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onOpenShortcuts();
              }}
              className="w-full h-8 px-3 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/40 text-xs font-medium text-[#23E2B8] inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span>Open Keyboard Shortcuts</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
