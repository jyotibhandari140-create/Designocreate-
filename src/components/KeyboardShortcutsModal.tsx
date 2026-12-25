import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Download,
  Keyboard,
  RotateCcw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import { SHORTCUT_DEFINITIONS, SHORTCUT_DEFINITION_MAP } from '../shortcuts/defaults';
import {
  eventToBinding,
  formatBinding,
  getEffectiveBinding,
  isBrowserReserved,
  normalizeBinding,
} from '../shortcuts/registry';
import {
  SHORTCUT_CATEGORIES,
  type ShortcutCategory,
  type ShortcutConflict,
  type ShortcutOverrides,
} from '../shortcuts/types';
import type { TabletKeyboardPreference } from '../shortcuts/deviceKeyboard';

interface KeyboardShortcutsModalProps {
  isMac: boolean;
  overrides: ShortcutOverrides;
  conflicts: ShortcutConflict[];
  initialTab?: 'settings' | 'reference';
  showTabletKeyboardSetting?: boolean;
  tabletKeyboardPreference?: TabletKeyboardPreference;
  physicalKeyboardDetected?: boolean;
  onChangeTabletKeyboardPreference?: (next: TabletKeyboardPreference) => void;
  onClose: () => void;
  onSetBinding: (id: string, binding: string) => { ok: true } | { ok: false; error: string };
  onResetShortcut: (id: string) => void;
  onResetAll: () => void;
  onExportJson: () => string;
  onImportJson: (text: string) => { ok: true; count: number } | { ok: false; error: string };
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  isMac,
  overrides,
  conflicts,
  initialTab = 'settings',
  showTabletKeyboardSetting = false,
  tabletKeyboardPreference = 'auto',
  physicalKeyboardDetected = false,
  onChangeTabletKeyboardPreference,
  onClose,
  onSetBinding,
  onResetShortcut,
  onResetAll,
  onExportJson,
  onImportJson,
}) => {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<ShortcutCategory | 'All'>('All');
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'error' | 'ok'; text: string } | null>(null);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [viewTab, setViewTab] = useState<'settings' | 'reference'>(initialTab);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Build quick lookup of conflicting shortcut IDs
  const conflictMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const c of conflicts) {
      for (const id of c.shortcutIds) {
        const others = c.shortcutIds
          .filter((oid) => oid !== id)
          .map((oid) => SHORTCUT_DEFINITION_MAP.get(oid)?.label ?? oid);
        map.set(id, [...(map.get(id) ?? []), ...others]);
      }
    }
    return map;
  }, [conflicts]);

  // Capture key combination directly when rebinding a shortcut
  useEffect(() => {
    if (!recordingId) return;
    const onCapture = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingId(null);
        setFeedback(null);
        return;
      }

      const binding = eventToBinding(e, isMac);
      if (!binding) return;

      if (isBrowserReserved(binding)) {
        setFeedback({
          kind: 'error',
          text: `${formatBinding(binding, isMac)} is reserved by the browser and cannot be assigned.`,
        });
        setRecordingId(null);
        return;
      }

      const res = onSetBinding(recordingId, binding);
      if (!res.ok) {
        setFeedback({ kind: 'error', text: res.error });
      } else {
        const label = SHORTCUT_DEFINITION_MAP.get(recordingId)?.label ?? 'Shortcut';
        setFeedback({
          kind: 'ok',
          text: `Updated "${label}" to ${formatBinding(binding, isMac)}.`,
        });
      }
      setRecordingId(null);
    };

    window.addEventListener('keydown', onCapture, true);
    return () => window.removeEventListener('keydown', onCapture, true);
  }, [recordingId, isMac, onSetBinding]);

  const filteredDefs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SHORTCUT_DEFINITIONS.filter((def) => {
      if (activeCategory !== 'All' && def.category !== activeCategory) return false;
      if (!q) return true;
      const binding = getEffectiveBinding(def, overrides);
      const formatted = formatBinding(binding, isMac).toLowerCase();
      return (
        def.label.toLowerCase().includes(q) ||
        def.description.toLowerCase().includes(q) ||
        def.category.toLowerCase().includes(q) ||
        binding.toLowerCase().includes(q) ||
        formatted.includes(q)
      );
    });
  }, [search, activeCategory, overrides, isMac]);

  const grouped = useMemo(() => {
    const out: { category: ShortcutCategory; items: typeof filteredDefs }[] = [];
    for (const cat of SHORTCUT_CATEGORIES) {
      const items = filteredDefs.filter((d) => d.category === cat);
      if (items.length > 0) out.push({ category: cat, items });
    }
    return out;
  }, [filteredDefs]);

  const handleExport = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'designocreate-shortcuts.json';
    a.click();
    URL.revokeObjectURL(url);
    setFeedback({ kind: 'ok', text: 'Exported keyboard shortcuts configuration.' });
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    const text = await file.text();
    const res = onImportJson(text);
    if (!res.ok) {
      setFeedback({ kind: 'error', text: res.error });
    } else {
      setFeedback({ kind: 'ok', text: `Imported ${res.count} custom shortcut(s).` });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Keyboard shortcuts settings and reference"
      data-testid="shortcuts-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !recordingId) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[88dvh] rounded-2xl bg-[#101829] border border-[#23314C] shadow-2xl shadow-black/70 flex flex-col overflow-hidden dc-modal-in">
        {/* Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-[#23314C] bg-[#0B111E] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#182338] border border-[#23E2B8]/40 flex items-center justify-center text-[#23E2B8] shrink-0">
              <Keyboard className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-semibold text-base text-[#EEF2F7] leading-tight truncate">
                Settings · Keyboard Shortcuts
              </h2>
              <p className="text-[11px] text-[#93A3BD] truncate">
                Saved globally in your browser · {isMac ? 'macOS (⌘)' : 'Windows / Linux (Ctrl)'} layout
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center p-0.5 rounded-lg bg-[#090D16] border border-[#23314C]">
              <button
                type="button"
                onClick={() => setViewTab('settings')}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors ${
                  viewTab === 'settings'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Customize
              </button>
              <button
                type="button"
                onClick={() => {
                  setRecordingId(null);
                  setViewTab('reference');
                }}
                className={`h-7 px-2.5 rounded-md text-xs font-medium transition-colors ${
                  viewTab === 'reference'
                    ? 'bg-[#182338] text-[#23E2B8]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Cheat Sheet
              </button>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close keyboard shortcuts"
              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showTabletKeyboardSetting && onChangeTabletKeyboardPreference && (
          <div
            data-testid="shortcuts-modal-tablet-bar"
            className="shrink-0 px-5 py-2.5 border-b border-[#1E2B44] bg-[#0D1424] flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2 text-[#CBD5E1]">
              <span
                className={`w-2 h-2 rounded-full ${
                  physicalKeyboardDetected ? 'bg-[#23E2B8]' : 'bg-[#64748B]'
                }`}
              />
              <span>
                Tablet Shortcuts Button:{' '}
                <strong className="text-[#EEF2F7]">
                  {physicalKeyboardDetected
                    ? 'External USB / Bluetooth keyboard detected'
                    : 'Manual override active'}
                </strong>
              </span>
            </div>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090D16] border border-[#23314C]">
              {(
                [
                  { id: 'auto', label: 'Auto-detect' },
                  { id: 'enabled', label: 'Always Show' },
                  { id: 'disabled', label: 'Hide Button' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeTabletKeyboardPreference(opt.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors ${
                    tabletKeyboardPreference === opt.id
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Search & Toolbar */}
        <div className="shrink-0 px-5 py-3 border-b border-[#1E2B44] bg-[#0E1422] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search shortcuts by action or key"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search action or key (e.g. Pen, Split, Ctrl+Z)..."
              className="w-full h-9 pl-8 pr-3 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="h-8 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5"
            >
              <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>Import</span>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={handleExport}
              className="h-8 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#CBD5E1] inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span>Export</span>
            </button>
            {confirmResetAll ? (
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmResetAll(false);
                  setFeedback({ kind: 'ok', text: 'All shortcuts reset to default.' });
                }}
                className="h-8 px-2.5 rounded-lg bg-[#EF4444]/20 hover:bg-[#EF4444]/30 border border-[#EF4444]/50 text-xs font-semibold text-[#FCA5A5] inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Confirm Reset All</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetAll(true)}
                disabled={Object.keys(overrides).length === 0}
                className="h-8 px-2.5 rounded-lg bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-xs font-medium text-[#CBD5E1] disabled:opacity-40 inline-flex items-center gap-1.5"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset All</span>
              </button>
            )}
          </div>
        </div>

        {/* Conflict Warning Banner */}
        {conflicts.length > 0 && (
          <div
            role="alert"
            data-testid="shortcut-conflict-banner"
            className="shrink-0 mx-5 mt-3 px-3.5 py-2.5 rounded-xl bg-[#F59E22]/15 border border-[#F59E22]/50 text-xs text-[#FDB44B] flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#F59E22]" />
            <div className="space-y-0.5">
              <strong className="font-semibold text-[#FEF08A]">
                {conflicts.length} shortcut conflict{conflicts.length === 1 ? '' : 's'} detected:
              </strong>
              <div>
                {conflicts
                  .map(
                    (c) =>
                      `${formatBinding(c.binding, isMac)} (${c.shortcutIds
                        .map((id) => SHORTCUT_DEFINITION_MAP.get(id)?.label ?? id)
                        .join(' & ')})`,
                  )
                  .join(' · ')}
              </div>
            </div>
          </div>
        )}

        {/* Action Feedback */}
        {feedback && (
          <div
            role="status"
            className={`shrink-0 mx-5 mt-3 px-3.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 ${
              feedback.kind === 'error'
                ? 'bg-[#EF4444]/15 border border-[#EF4444]/40 text-[#FCA5A5]'
                : 'bg-[#23E2B8]/12 border border-[#23E2B8]/35 text-[#23E2B8]'
            }`}
          >
            <span>{feedback.text}</span>
            <button type="button" onClick={() => setFeedback(null)} aria-label="Dismiss message">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Category Filter Strip */}
        <div className="shrink-0 px-5 pt-3 pb-2 flex items-center gap-1.5 overflow-x-auto border-b border-[#1A253B]">
          {(['All', ...SHORTCUT_CATEGORIES] as const).map((cat) => {
            const active = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-6">
          {grouped.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#93A3BD]">
              No shortcuts match &ldquo;{search}&rdquo;.
            </div>
          ) : viewTab === 'reference' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {grouped.map(({ category, items }) => (
                <section
                  key={category}
                  className="rounded-xl bg-[#0C1220] border border-[#1E2B44] p-3.5 space-y-2"
                >
                  <h3 className="font-display font-semibold text-xs text-[#23E2B8] uppercase tracking-wider">
                    {category}
                  </h3>
                  <div className="divide-y divide-[#182238]">
                    {items.map((def) => {
                      const binding = getEffectiveBinding(def, overrides);
                      const hasConflict = conflictMap.has(def.id);
                      return (
                        <div
                          key={def.id}
                          className="py-1.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <span className="text-[#CBD5E1] truncate">{def.label}</span>
                          <kbd
                            className={`shrink-0 px-2 py-0.5 rounded font-mono text-[11px] border ${
                              hasConflict
                                ? 'bg-[#F59E22]/20 border-[#F59E22]/60 text-[#FEF08A]'
                                : 'bg-[#141E33] border-[#2B3D5E] text-[#EEF2F7]'
                            }`}
                          >
                            {formatBinding(binding, isMac)}
                          </kbd>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          ) : (
            grouped.map(({ category, items }) => (
              <section key={category} className="space-y-2">
                <h3 className="font-display font-semibold text-xs text-[#23E2B8] uppercase tracking-wider flex items-center gap-2">
                  <span>{category}</span>
                  <span className="text-[#64748B] font-mono font-normal">({items.length})</span>
                </h3>
                <div className="rounded-xl bg-[#0C1220] border border-[#1E2B44] divide-y divide-[#182238]">
                  {items.map((def) => {
                    const effective = getEffectiveBinding(def, overrides);
                    const isCustom =
                      Object.prototype.hasOwnProperty.call(overrides, def.id) &&
                      normalizeBinding(overrides[def.id]) !== normalizeBinding(def.defaultBinding);
                    const isRecording = recordingId === def.id;
                    const conflictingNames = conflictMap.get(def.id);

                    return (
                      <div
                        key={def.id}
                        data-testid={`shortcut-row-${def.id}`}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                          conflictingNames ? 'bg-[#F59E22]/[0.06]' : 'hover:bg-[#111A2E]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-medium text-[#EEF2F7]">{def.label}</span>
                            {isCustom && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#23E2B8]/15 text-[#23E2B8]">
                                Custom
                              </span>
                            )}
                            {conflictingNames && (
                              <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[#F59E22]/20 text-[#FDB44B] inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Conflicts with {conflictingNames[0]}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-[#8194B2] mt-0.5 truncate">
                            {def.description}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            data-testid={`shortcut-bind-${def.id}`}
                            aria-label={`Change shortcut for ${def.label}`}
                            onClick={() => {
                              setFeedback(null);
                              setRecordingId(isRecording ? null : def.id);
                            }}
                            className={`h-8 min-w-[84px] px-2.5 rounded-lg border font-mono text-[11px] font-medium transition-all ${
                              isRecording
                                ? 'bg-[#23E2B8]/20 border-[#23E2B8] text-[#23E2B8] ring-2 ring-[#23E2B8]/30'
                                : conflictingNames
                                  ? 'bg-[#F59E22]/15 border-[#F59E22] text-[#FEF08A] hover:bg-[#F59E22]/25'
                                  : 'bg-[#141E33] border-[#2A3C5E] text-[#EEF2F7] hover:border-[#23E2B8]/70'
                            }`}
                          >
                            {isRecording ? 'Press keys...' : formatBinding(effective, isMac)}
                          </button>

                          {isCustom && (
                            <button
                              type="button"
                              onClick={() => {
                                onResetShortcut(def.id);
                                setFeedback({
                                  kind: 'ok',
                                  text: `Reset "${def.label}" to ${formatBinding(def.defaultBinding, isMac)}.`,
                                });
                              }}
                              aria-label={`Reset ${def.label} shortcut to default`}
                              title={`Reset to ${formatBinding(def.defaultBinding, isMac)}`}
                              className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            ))
          )}
        </div>

        {/* Footer Tip */}
        <div className="shrink-0 px-5 py-2.5 border-t border-[#1E2B44] bg-[#0B111E] flex items-center justify-between gap-3 text-[11px] text-[#93A3BD]">
          <span>
            {viewTab === 'settings'
              ? 'Click any shortcut key badge and press a new combination. Press Esc to cancel.'
              : `Press ${formatBinding('Shift+/', isMac)} anytime to open this reference.`}
          </span>
          <span className="font-mono text-[#64748B] shrink-0">
            {SHORTCUT_DEFINITIONS.length} actions
          </span>
        </div>
      </div>
    </div>
  );
};
