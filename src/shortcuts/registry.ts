import type {
  ShortcutConfigFile,
  ShortcutConflict,
  ShortcutContext,
  ShortcutDefinition,
  ShortcutOverrides,
} from './types';

export const SHORTCUT_STORAGE_KEY = 'designocreate.shortcuts.v1';

// Browser-reserved shortcuts we must never hijack or allow users to bind
const BROWSER_RESERVED_BINDINGS = new Set([
  'Mod+W',
  'Mod+T',
  'Mod+R',
  'Mod+Shift+T',
  'Mod+Shift+W',
  'Mod+Shift+N',
  'Mod+Q',
  'Mod+Tab',
  'Ctrl+W',
  'Ctrl+T',
  'Ctrl+R',
  'Ctrl+Tab',
  'F5',
  'F11',
  'F12',
]);

const MODIFIER_ONLY_KEYS = new Set(['Control', 'Meta', 'Shift', 'Alt', 'AltGraph', 'CapsLock']);

const CONTEXT_PRIORITY: Record<ShortcutContext, number> = {
  pen: 50,
  graph: 40,
  timeline: 30,
  preview: 20,
  editor: 15,
  home: 15,
  global: 10,
};

export function isMacPlatform(nav?: { platform?: string; userAgent?: string }): boolean {
  const source = nav ?? (typeof navigator !== 'undefined' ? navigator : undefined);
  if (!source) return false;
  return /mac|iphone|ipad|ipod/i.test(`${source.platform ?? ''} ${source.userAgent ?? ''}`);
}

export function normalizeKeyToken(rawKey: string): string {
  if (rawKey === ' ') return 'Space';
  const lower = rawKey.toLowerCase();
  if (lower === 'spacebar' || lower === 'space') return 'Space';
  if (lower === 'esc' || lower === 'escape') return 'Escape';
  if (lower === 'del' || lower === 'delete') return 'Delete';
  if (lower === 'backspace') return 'Backspace';
  if (lower === 'enter' || lower === 'return') return 'Enter';
  if (lower === 'tab') return 'Tab';
  if (lower === 'home') return 'Home';
  if (lower === 'end') return 'End';
  if (lower === 'arrowleft' || lower === 'left') return 'ArrowLeft';
  if (lower === 'arrowright' || lower === 'right') return 'ArrowRight';
  if (lower === 'arrowup' || lower === 'up') return 'ArrowUp';
  if (lower === 'arrowdown' || lower === 'down') return 'ArrowDown';
  if (lower === '?') return '/';
  if (/^f([1-9]|1[0-2])$/i.test(rawKey)) return rawKey.toUpperCase();
  if (rawKey.length === 1) return rawKey.toUpperCase();
  return rawKey;
}

export function normalizeBinding(raw: string): string {
  const parts = raw
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length === 0) return '';

  let hasMod = false;
  let hasCtrl = false;
  let hasAlt = false;
  let hasShift = false;
  let keyToken = '';

  // Handle literal "+" key (e.g. raw === "+" or "Shift++")
  if (raw.trim() === '+') {
    return '+';
  }

  for (const part of parts) {
    const low = part.toLowerCase();
    if (low === 'mod' || low === 'cmd' || low === 'meta' || low === 'command') {
      hasMod = true;
    } else if (low === 'ctrl' || low === 'control') {
      hasCtrl = true;
    } else if (low === 'alt' || low === 'opt' || low === 'option') {
      hasAlt = true;
    } else if (low === 'shift') {
      hasShift = true;
    } else {
      keyToken = normalizeKeyToken(part);
    }
  }

  if (!keyToken) return '';

  const out: string[] = [];
  if (hasMod) out.push('Mod');
  if (hasCtrl && !hasMod) out.push('Ctrl');
  if (hasAlt) out.push('Alt');
  if (hasShift) out.push('Shift');
  out.push(keyToken);
  return out.join('+');
}

export interface KeyEventLike {
  key: string;
  code?: string;
  metaKey?: boolean;
  ctrlKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}

export function eventToBinding(e: KeyEventLike, mac = isMacPlatform()): string {
  if (MODIFIER_ONLY_KEYS.has(e.key)) return '';

  const useMod = mac ? Boolean(e.metaKey) : Boolean(e.ctrlKey || e.metaKey);
  const explicitCtrl = mac ? Boolean(e.ctrlKey) : false;
  const hasAlt = Boolean(e.altKey);

  // Normalize key token
  let keyToken = normalizeKeyToken(e.key);
  let hasShift = Boolean(e.shiftKey);

  // Preserve "?" cleanly as Shift+/ when pressed via slash key
  if (e.key === '?' || (e.code === 'Slash' && hasShift)) {
    keyToken = '/';
    hasShift = true;
  }

  // On US keyboards pressing Shift+'=' emits '+'; keep as '+' so zoom-in works seamlessly
  if (e.key === '+') {
    return hasAlt || useMod ? `${useMod ? 'Mod+' : ''}${hasAlt ? 'Alt+' : ''}+` : '+';
  }

  // Prevent Shift+Arrow from losing Shift, while allowing plain punctuation like '[' and ']' cleanly
  const out: string[] = [];
  if (useMod) out.push('Mod');
  if (explicitCtrl && !useMod) out.push('Ctrl');
  if (hasAlt) out.push('Alt');
  if (hasShift) out.push('Shift');
  out.push(keyToken);
  return out.join('+');
}

export function isBrowserReserved(binding: string): boolean {
  const norm = normalizeBinding(binding);
  return BROWSER_RESERVED_BINDINGS.has(norm);
}

export function formatBinding(binding: string, mac = isMacPlatform()): string {
  if (!binding) return 'Unbound';
  if (binding === 'Shift+/') return mac ? '⇧/' : '?';
  const parts = binding.split('+');
  const mapToken = (tok: string) => {
    switch (tok) {
      case 'Mod':
        return mac ? '⌘' : 'Ctrl';
      case 'Ctrl':
        return mac ? '⌃' : 'Ctrl';
      case 'Alt':
        return mac ? '⌥' : 'Alt';
      case 'Shift':
        return mac ? '⇧' : 'Shift';
      case 'ArrowLeft':
        return '←';
      case 'ArrowRight':
        return '→';
      case 'ArrowUp':
        return '↑';
      case 'ArrowDown':
        return '↓';
      case 'Backspace':
        return mac ? '⌫' : 'Bksp';
      case 'Delete':
        return 'Del';
      case 'Escape':
        return 'Esc';
      case 'Enter':
        return mac ? '↵' : 'Enter';
      case 'Space':
        return 'Space';
      case '=':
        return '+';
      default:
        return tok;
    }
  };
  const formatted = parts.map(mapToken);
  return mac ? formatted.join('') : formatted.join('+');
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    type?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = el.tagName?.toUpperCase();
  if (el.isContentEditable) return true;
  if (el.getAttribute?.('role') === 'textbox') return true;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const inputType = (el.type ?? 'text').toLowerCase();
    // Non-text inputs shouldn't block shortcuts like Space or Ctrl+Z
    if (
      inputType === 'button' ||
      inputType === 'checkbox' ||
      inputType === 'radio' ||
      inputType === 'range' ||
      inputType === 'color' ||
      inputType === 'submit' ||
      inputType === 'reset'
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export function getEffectiveBinding(
  def: ShortcutDefinition,
  overrides: ShortcutOverrides,
): string {
  if (Object.prototype.hasOwnProperty.call(overrides, def.id)) {
    return overrides[def.id];
  }
  return def.defaultBinding;
}

function contextsOverlap(a: ShortcutContext, b: ShortcutContext): boolean {
  if (a === b) return true;
  if (a === 'global' || b === 'global') return true;
  // Sub-editor contexts overlap with 'editor'
  const editorFamily = new Set<ShortcutContext>(['editor', 'timeline', 'graph', 'pen', 'preview']);
  if (a === 'editor' && editorFamily.has(b)) return true;
  if (b === 'editor' && editorFamily.has(a)) return true;
  return false;
}

export function detectConflicts(
  definitions: readonly ShortcutDefinition[],
  overrides: ShortcutOverrides,
): ShortcutConflict[] {
  const byBinding = new Map<string, ShortcutDefinition[]>();

  for (const def of definitions) {
    const primary = normalizeBinding(getEffectiveBinding(def, overrides));
    if (!primary) continue;
    const list = byBinding.get(primary) ?? [];
    list.push(def);
    byBinding.set(primary, list);
  }

  const conflicts: ShortcutConflict[] = [];
  for (const [binding, defs] of byBinding.entries()) {
    if (defs.length < 2) continue;
    const overlappingIds = new Set<string>();
    for (let i = 0; i < defs.length; i++) {
      for (let j = i + 1; j < defs.length; j++) {
        if (contextsOverlap(defs[i].context, defs[j].context)) {
          overlappingIds.add(defs[i].id);
          overlappingIds.add(defs[j].id);
        }
      }
    }
    if (overlappingIds.size >= 2) {
      conflicts.push({ binding, shortcutIds: [...overlappingIds] });
    }
  }

  return conflicts;
}

export function matchShortcutEvent(
  event: KeyEventLike,
  definitions: readonly ShortcutDefinition[],
  overrides: ShortcutOverrides,
  activeContexts: ReadonlySet<ShortcutContext>,
  options: { isMac?: boolean; modalOpen?: boolean; isEditingText?: boolean } = {},
): ShortcutDefinition | null {
  const binding = eventToBinding(event, options.isMac);
  if (!binding) return null;
  if (isBrowserReserved(binding)) return null;

  const candidates: ShortcutDefinition[] = [];
  for (const def of definitions) {
    if (!activeContexts.has(def.context)) continue;
    if (options.modalOpen && !def.allowInModal) continue;
    if (options.isEditingText && !def.allowInInput) continue;

    const effective = normalizeBinding(getEffectiveBinding(def, overrides));
    const hasCustom = Object.prototype.hasOwnProperty.call(overrides, def.id);
    const alts = hasCustom
      ? []
      : (def.altBindings ?? []).map((raw) => {
          const norm = normalizeBinding(raw);
          if (!options.isMac && norm.startsWith('Ctrl+')) {
            return `Mod+${norm.slice(5)}`;
          }
          return norm;
        });

    if (effective === binding || alts.includes(binding)) {
      candidates.push(def);
    }
  }

  if (candidates.length === 0) return null;

  // Higher-priority active context wins (pen > graph > timeline > preview > editor > global)
  candidates.sort((a, b) => CONTEXT_PRIORITY[b.context] - CONTEXT_PRIORITY[a.context]);
  return candidates[0];
}

export function loadShortcutOverrides(): ShortcutOverrides {
  try {
    if (typeof localStorage === 'undefined') return {};
    const raw = localStorage.getItem(SHORTCUT_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    const out: ShortcutOverrides = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === 'string') {
        const norm = normalizeBinding(v);
        if (norm && !isBrowserReserved(norm)) {
          out[k] = norm;
        }
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveShortcutOverrides(overrides: ShortcutOverrides): void {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SHORTCUT_STORAGE_KEY, JSON.stringify(overrides));
  } catch {
    // Ignore storage quota errors
  }
}

export function serializeShortcutConfig(overrides: ShortcutOverrides): string {
  const payload: ShortcutConfigFile = {
    format: 'designocreate.shortcuts',
    schemaVersion: 1,
    bindings: overrides,
  };
  return JSON.stringify(payload, null, 2);
}

export function validateShortcutConfig(
  raw: unknown,
  validIds?: ReadonlySet<string>,
): { ok: true; bindings: ShortcutOverrides } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Shortcut config must be a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (obj.format !== 'designocreate.shortcuts') {
    return { ok: false, error: 'Unrecognized shortcut configuration file.' };
  }
  if (!obj.bindings || typeof obj.bindings !== 'object') {
    return { ok: false, error: 'Shortcut config is missing a bindings object.' };
  }
  const bindings: ShortcutOverrides = {};
  for (const [id, val] of Object.entries(obj.bindings as Record<string, unknown>)) {
    if (validIds && !validIds.has(id)) continue;
    if (typeof val !== 'string') continue;
    const norm = normalizeBinding(val);
    if (!norm || isBrowserReserved(norm)) continue;
    bindings[id] = norm;
  }
  return { ok: true, bindings };
}
