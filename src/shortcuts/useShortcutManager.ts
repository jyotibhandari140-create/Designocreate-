import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SHORTCUT_DEFINITIONS, SHORTCUT_DEFINITION_MAP } from './defaults';
import {
  detectConflicts,
  formatBinding,
  getEffectiveBinding,
  isBrowserReserved,
  isEditableTarget,
  isMacPlatform,
  loadShortcutOverrides,
  matchShortcutEvent,
  normalizeBinding,
  saveShortcutOverrides,
  serializeShortcutConfig,
  validateShortcutConfig,
} from './registry';
import type { ShortcutContext, ShortcutOverrides } from './types';

export interface UseShortcutManagerOptions {
  activeContexts: ShortcutContext[];
  modalOpen: boolean;
  enabled?: boolean;
  onDispatch: (commandId: string, event: KeyboardEvent) => boolean | void;
}

export function useShortcutManager({
  activeContexts,
  modalOpen,
  enabled = true,
  onDispatch,
}: UseShortcutManagerOptions) {
  const [overrides, setOverrides] = useState<ShortcutOverrides>(() => loadShortcutOverrides());
  const isMac = useMemo(() => isMacPlatform(), []);

  const overridesRef = useRef(overrides);
  const contextsRef = useRef(activeContexts);
  const modalOpenRef = useRef(modalOpen);
  const enabledRef = useRef(enabled);
  const onDispatchRef = useRef(onDispatch);

  overridesRef.current = overrides;
  contextsRef.current = activeContexts;
  modalOpenRef.current = modalOpen;
  enabledRef.current = enabled;
  onDispatchRef.current = onDispatch;

  const conflicts = useMemo(
    () => detectConflicts(SHORTCUT_DEFINITIONS, overrides),
    [overrides],
  );

  // Single centralized keyboard event listener for the entire application
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!enabledRef.current) return;
      // Skip IME composition events so international text input is never interrupted
      if (e.isComposing || e.key === 'Process') return;

      const editingText = isEditableTarget(e.target);
      const contextSet = new Set<ShortcutContext>(contextsRef.current);

      const matched = matchShortcutEvent(
        e,
        SHORTCUT_DEFINITIONS,
        overridesRef.current,
        contextSet,
        {
          isMac,
          modalOpen: modalOpenRef.current,
          isEditingText: editingText,
        },
      );

      if (!matched) return;

      const handled = onDispatchRef.current(matched.id, e);
      if (handled !== false) {
        e.preventDefault();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isMac]);

  const setBinding = useCallback(
    (shortcutId: string, rawBinding: string): { ok: true } | { ok: false; error: string } => {
      const def = SHORTCUT_DEFINITION_MAP.get(shortcutId);
      if (!def) return { ok: false, error: 'Unknown shortcut action.' };
      const normalized = normalizeBinding(rawBinding);
      if (!normalized) return { ok: false, error: 'Invalid key combination.' };
      if (isBrowserReserved(normalized)) {
        return {
          ok: false,
          error: `${formatBinding(normalized, isMac)} is reserved by your browser and cannot be overridden.`,
        };
      }
      setOverrides((prev) => {
        const next: ShortcutOverrides = { ...prev };
        if (normalized === normalizeBinding(def.defaultBinding)) {
          delete next[shortcutId];
        } else {
          next[shortcutId] = normalized;
        }
        saveShortcutOverrides(next);
        return next;
      });
      return { ok: true };
    },
    [isMac],
  );

  const resetShortcut = useCallback((shortcutId: string) => {
    setOverrides((prev) => {
      if (!Object.prototype.hasOwnProperty.call(prev, shortcutId)) return prev;
      const next = { ...prev };
      delete next[shortcutId];
      saveShortcutOverrides(next);
      return next;
    });
  }, []);

  const resetAllShortcuts = useCallback(() => {
    setOverrides({});
    saveShortcutOverrides({});
  }, []);

  const exportConfigJson = useCallback(() => serializeShortcutConfig(overrides), [overrides]);

  const importConfigJson = useCallback(
    (jsonText: string): { ok: true; count: number } | { ok: false; error: string } => {
      let parsed: unknown;
      try {
        parsed = JSON.parse(jsonText);
      } catch {
        return { ok: false, error: 'Invalid JSON file.' };
      }
      const validIds = new Set(SHORTCUT_DEFINITIONS.map((d) => d.id));
      const res = validateShortcutConfig(parsed, validIds);
      if (!res.ok) return res;
      setOverrides(res.bindings);
      saveShortcutOverrides(res.bindings);
      return { ok: true, count: Object.keys(res.bindings).length };
    },
    [],
  );

  const getShortcutBinding = useCallback(
    (shortcutId: string): string => {
      const def = SHORTCUT_DEFINITION_MAP.get(shortcutId);
      if (!def) return '';
      return getEffectiveBinding(def, overrides);
    },
    [overrides],
  );

  const getShortcutLabel = useCallback(
    (shortcutId: string): string => {
      const raw = getShortcutBinding(shortcutId);
      return raw ? formatBinding(raw, isMac) : '';
    },
    [getShortcutBinding, isMac],
  );

  const getTooltip = useCallback(
    (title: string, shortcutId: string): string => {
      const label = getShortcutLabel(shortcutId);
      return label ? `${title} (${label})` : title;
    },
    [getShortcutLabel],
  );

  return {
    isMac,
    overrides,
    conflicts,
    setBinding,
    resetShortcut,
    resetAllShortcuts,
    exportConfigJson,
    importConfigJson,
    getShortcutBinding,
    getShortcutLabel,
    getTooltip,
  };
}
