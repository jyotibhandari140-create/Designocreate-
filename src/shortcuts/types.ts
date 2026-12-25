export type ShortcutCategory =
  | 'General'
  | 'Project'
  | 'Editing'
  | 'Timeline'
  | 'Layers'
  | 'Animation'
  | 'Graph Editor'
  | 'Pen Tool'
  | 'Camera'
  | 'Preview'
  | 'Export';

export const SHORTCUT_CATEGORIES: readonly ShortcutCategory[] = [
  'General',
  'Project',
  'Editing',
  'Timeline',
  'Layers',
  'Animation',
  'Graph Editor',
  'Pen Tool',
  'Camera',
  'Preview',
  'Export',
] as const;

export type ShortcutContext =
  | 'global'
  | 'home'
  | 'editor'
  | 'timeline'
  | 'graph'
  | 'pen'
  | 'preview';

export interface ShortcutDefinition {
  id: string;
  label: string;
  description: string;
  category: ShortcutCategory;
  context: ShortcutContext;
  defaultBinding: string; // e.g. 'Mod+Z', 'Shift+/', 'Space', 'P'
  altBindings?: readonly string[]; // additional built-in alias bindings (e.g. 'Ctrl+Y', 'Backspace')
  allowInModal?: boolean;
  allowInInput?: boolean;
}

export type ShortcutOverrides = Record<string, string>;

export interface ShortcutConflict {
  binding: string;
  shortcutIds: string[];
}

export interface ShortcutConfigFile {
  format: 'designocreate.shortcuts';
  schemaVersion: 1;
  bindings: ShortcutOverrides;
}
