import type { ShapeKind } from './types';

export type ObjectCategory =
  | 'all'
  | '3d'
  | 'desk'
  | 'devices'
  | 'furniture'
  | 'tech'
  | 'everyday'
  | 'shapes'
  | 'arrows'
  | 'icons'
  | 'stickers'
  | 'elements';

export type ObjectSource = 'default' | 'my-objects' | 'higgsfield' | 'in-shot';

export interface DesignObjectItem {
  id: string;
  name: string;
  category: Exclude<ObjectCategory, 'all'>;
  tags: readonly string[];
  description: string;
  source?: ObjectSource;
  /** Native ShapeLayer kind when item maps directly to editable vector ShapeLayer */
  shapeKind?: ShapeKind;
  /** Clean transparent SVG markup rendered as crisp high-res editable layer */
  svg: string;
  /** Preferred world units size */
  worldWidth: number;
  worldHeight: number;
  accent: string;
  /** True for user-saved custom objects stored locally in My Objects */
  isCustom?: boolean;
  /** Explicit asset format note: all built-in catalog items are flat 2D vector illustrations placed in 2.5D space */
  assetKind?: '2d-vector' | '2d-image';
}

export const MY_OBJECTS_STORAGE_KEY = 'designocreate_my_objects_v1';

export function getObjectAssetLabel(item: DesignObjectItem): '2D' {
  return item.assetKind === '2d-image' ? '2D' : '2D';
}

export function loadCustomObjects(
  storage: Pick<Storage, 'getItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): DesignObjectItem[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(MY_OBJECTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (x): x is DesignObjectItem =>
          Boolean(x && typeof x.id === 'string' && typeof x.name === 'string' && typeof x.svg === 'string'),
      )
      .map((x) => ({
        ...x,
        source: 'my-objects' as const,
        isCustom: true,
        assetKind: x.assetKind ?? '2d-image',
      }));
  } catch {
    return [];
  }
}

export function saveCustomObjects(
  items: readonly DesignObjectItem[],
  storage: Pick<Storage, 'setItem'> | undefined = typeof window !== 'undefined'
    ? window.localStorage
    : undefined,
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(MY_OBJECTS_STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
    return true;
  } catch {
    return false;
  }
}

export function addCustomObject(
  items: readonly DesignObjectItem[],
  next: DesignObjectItem,
): DesignObjectItem[] {
  const normalized: DesignObjectItem = {
    ...next,
    source: 'my-objects',
    isCustom: true,
    assetKind: next.assetKind ?? '2d-image',
  };
  return [normalized, ...items.filter((i) => i.id !== normalized.id)].slice(0, 40);
}

export function removeCustomObject(
  items: readonly DesignObjectItem[],
  id: string,
): DesignObjectItem[] {
  return items.filter((i) => i.id !== id);
}

export const OBJECT_CATEGORIES: readonly { id: ObjectCategory; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '3d', label: '3D Objects' },
  { id: 'desk', label: 'Desk Setup' },
  { id: 'devices', label: 'Devices' },
  { id: 'furniture', label: 'Furniture' },
  { id: 'tech', label: 'Tech' },
  { id: 'everyday', label: 'Everyday' },
  { id: 'shapes', label: 'Shapes' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'icons', label: 'Icons' },
  { id: 'stickers', label: 'Stickers' },
  { id: 'elements', label: 'Elements' },
];

function wrapSvg(viewBox: string, body: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${viewBox}" width="512" height="512">${body}</svg>`;
}

export function objectSvgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DESIGN_OBJECTS_CATALOG: readonly DesignObjectItem[] = [
  // ── 1. 3D Objects ─────────────────────────────────────────────────────────
  {
    id: '3d-word-art',
    name: '3D Words "ART"',
    category: '3d',
    tags: ['3d', 'word', 'art', 'typography', 'isometric'],
    description: 'Extruded 3D isometric typography art',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 4.2,
    worldHeight: 2.2,
    svg: wrapSvg(
      '0 0 180 100',
      `<g transform="translate(10,10)"><path d="M20 70 L40 20 L60 70 Z M30 50 H50" fill="none" stroke="#090D16" stroke-width="8"/><polygon points="20,70 30,50 40,20 60,70" fill="#38BDF8" stroke="#FFFFFF" stroke-width="3"/><path d="M75 20 H95 V70 H75 Z" fill="#23E2B8" stroke="#FFFFFF" stroke-width="3"/><path d="M110 20 L135 70 L160 20" fill="none" stroke="#F59E22" stroke-width="10" stroke-linecap="round"/></g>`,
    ),
  },
  {
    id: '3d-sapphire-cube',
    name: 'Sapphire Cube',
    category: '3d',
    tags: ['3d', 'cube', 'sapphire', 'geometric', 'crystal'],
    description: 'Faceted 3D isometric sapphire cube',
    source: 'default',
    accent: '#3B82F6',
    worldWidth: 3.2,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 120 120',
      `<polygon points="60,12 104,36 60,60 16,36" fill="#60A5FA" stroke="#FFFFFF" stroke-width="2"/><polygon points="16,38 60,60 60,108 16,84" fill="#2563EB" stroke="#FFFFFF" stroke-width="2"/><polygon points="104,38 60,60 60,108 104,84" fill="#1D4ED8" stroke="#FFFFFF" stroke-width="2"/>`,
    ),
  },
  {
    id: '3d-gold-sphere',
    name: 'Gold Sphere',
    category: '3d',
    tags: ['3d', 'sphere', 'gold', 'orb', 'metal'],
    description: 'Polished 3D shaded golden orb',
    source: 'default',
    accent: '#FACC15',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 120 120',
      `<defs><radialGradient id="gs" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#FEF08A"/><stop offset="45%" stop-color="#EAB308"/><stop offset="100%" stop-color="#854D0E"/></radialGradient></defs><circle cx="60" cy="60" r="46" fill="url(#gs)" stroke="#FEF08A" stroke-width="3"/>`,
    ),
  },
  {
    id: '3d-pyramid',
    name: '3D Pyramid',
    category: '3d',
    tags: ['3d', 'pyramid', 'triangle', 'geometric', 'monument'],
    description: 'Classic 3D shaded geometric pyramid',
    source: 'default',
    accent: '#F59E22',
    worldWidth: 3.2,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 120 120',
      `<polygon points="60,12 110,96 60,82" fill="#D97706" stroke="#FFFFFF" stroke-width="2"/><polygon points="60,12 10,96 60,82" fill="#F59E22" stroke="#FFFFFF" stroke-width="2"/><polygon points="10,96 110,96 60,82" fill="#B45309" stroke="#FFFFFF" stroke-width="2"/>`,
    ),
  },
  {
    id: '3d-torus',
    name: '3D Torus Ring',
    category: '3d',
    tags: ['3d', 'torus', 'ring', 'donut', 'abstract'],
    description: 'Smooth 3D extruded torus ring',
    source: 'default',
    accent: '#A78BFA',
    worldWidth: 3.4,
    worldHeight: 3.4,
    svg: wrapSvg(
      '0 0 120 120',
      `<ellipse cx="60" cy="60" rx="44" ry="26" fill="none" stroke="#8B5CF6" stroke-width="22"/><ellipse cx="60" cy="60" rx="44" ry="26" fill="none" stroke="#C4B5FD" stroke-width="4"/>`,
    ),
  },
  {
    id: '3d-cylinder',
    name: '3D Cylinder',
    category: '3d',
    tags: ['3d', 'cylinder', 'can', 'drum', 'geometric'],
    description: 'Extruded 3D cylindrical container',
    source: 'default',
    accent: '#23E2B8',
    worldWidth: 2.8,
    worldHeight: 3.4,
    svg: wrapSvg(
      '0 0 120 120',
      `<ellipse cx="60" cy="28" rx="38" ry="16" fill="#5EEAD4" stroke="#FFFFFF" stroke-width="2"/><path d="M22 28 v64 c0 9 17 16 38 16 s38-7 38-16 V28 Z" fill="#0D9488" stroke="#FFFFFF" stroke-width="2"/><ellipse cx="60" cy="28" rx="26" ry="10" fill="#99F6E4"/>`,
    ),
  },

  // ── 2. Desk Setup ─────────────────────────────────────────────────────────
  {
    id: 'desk-keyboard',
    name: 'Keyboard',
    category: 'desk',
    tags: ['desk', 'keyboard', 'typing', 'computer', 'setup'],
    description: 'Mechanical keyboard with glowing keycaps',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 4.4,
    worldHeight: 2.0,
    svg: wrapSvg(
      '0 0 160 80',
      `<rect x="8" y="14" width="144" height="52" rx="10" fill="#1E293B" stroke="#334155" stroke-width="4"/><g fill="#38BDF8"><rect x="18" y="24" width="10" height="10" rx="2"/><rect x="32" y="24" width="10" height="10" rx="2"/><rect x="46" y="24" width="10" height="10" rx="2"/><rect x="60" y="24" width="10" height="10" rx="2"/><rect x="74" y="24" width="10" height="10" rx="2"/><rect x="88" y="24" width="10" height="10" rx="2"/><rect x="102" y="24" width="10" height="10" rx="2"/><rect x="116" y="24" width="10" height="10" rx="2"/><rect x="130" y="24" width="12" height="10" rx="2"/></g><g fill="#64748B"><rect x="18" y="38" width="14" height="10" rx="2"/><rect x="34" y="38" width="10" height="10" rx="2"/><rect x="46" y="38" width="10" height="10" rx="2"/><rect x="58" y="38" width="10" height="10" rx="2"/><rect x="70" y="38" width="10" height="10" rx="2"/><rect x="82" y="38" width="10" height="10" rx="2"/><rect x="94" y="38" width="10" height="10" rx="2"/><rect x="106" y="38" width="36" height="10" rx="2"/></g><rect x="18" y="52" width="124" height="8" rx="2" fill="#23E2B8"/>`,
    ),
  },
  {
    id: 'desk-mouse',
    name: 'Mouse',
    category: 'desk',
    tags: ['desk', 'mouse', 'click', 'computer', 'wireless'],
    description: 'Ergonomic wireless computer mouse',
    source: 'default',
    accent: '#23E2B8',
    worldWidth: 2.2,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 100 120',
      `<rect x="22" y="10" width="56" height="100" rx="28" fill="#1E293B" stroke="#334155" stroke-width="4"/><line x1="50" y1="10" x2="50" y2="52" stroke="#334155" stroke-width="3"/><rect x="44" y="22" width="12" height="24" rx="6" fill="#23E2B8"/>`,
    ),
  },
  {
    id: 'desk-executive',
    name: 'Desk',
    category: 'desk',
    tags: ['desk', 'table', 'office', 'workspace', 'furniture'],
    description: 'Modern executive office desk',
    source: 'default',
    accent: '#D97706',
    worldWidth: 5.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 180 120',
      `<rect x="10" y="30" width="160" height="18" rx="4" fill="#B45309" stroke="#D97706" stroke-width="3"/><rect x="20" y="48" width="14" height="62" rx="4" fill="#78350F"/><rect x="146" y="48" width="14" height="62" rx="4" fill="#78350F"/>`,
    ),
  },
  {
    id: 'desk-wooden',
    name: 'Wooden Desk',
    category: 'desk',
    tags: ['desk', 'wooden', 'table', 'warm', 'workspace'],
    description: 'Warm natural grain wooden workstation desk',
    source: 'default',
    accent: '#92400E',
    worldWidth: 5.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 180 120',
      `<rect x="10" y="26" width="160" height="22" rx="6" fill="#D97706" stroke="#92400E" stroke-width="4"/><path d="M26 48 L22 108 H36 L40 48 Z" fill="#92400E"/><path d="M154 48 L158 108 H144 L140 48 Z" fill="#92400E"/>`,
    ),
  },
  {
    id: 'desk-monitor',
    name: 'Monitor',
    category: 'desk',
    tags: ['desk', 'monitor', 'screen', 'display', 'computer'],
    description: 'Ultra-wide curved professional desktop monitor',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 4.6,
    worldHeight: 3.4,
    svg: wrapSvg(
      '0 0 160 120',
      `<rect x="12" y="14" width="136" height="80" rx="8" fill="#090D16" stroke="#334155" stroke-width="5"/><rect x="20" y="22" width="120" height="64" rx="4" fill="#1E293B"/><path d="M64 94 h32 l8 12 h-48 z" fill="#64748B"/><rect x="74" y="80" width="12" height="14" fill="#475569"/>`,
    ),
  },
  {
    id: 'desk-old-monitor',
    name: 'Old Monitor',
    category: 'desk',
    tags: ['desk', 'monitor', 'crt', 'vintage', 'retro'],
    description: 'Vintage beige CRT desktop computer terminal',
    source: 'default',
    accent: '#F59E22',
    worldWidth: 3.6,
    worldHeight: 3.6,
    svg: wrapSvg(
      '0 0 120 120',
      `<rect x="14" y="14" width="92" height="74" rx="14" fill="#E2E8F0" stroke="#CBD5E1" stroke-width="4"/><rect x="24" y="24" width="72" height="50" rx="8" fill="#0F172A"/><rect x="44" y="88" width="32" height="18" rx="4" fill="#CBD5E1"/>`,
    ),
  },
  {
    id: 'desk-old-tv',
    name: 'Old TV',
    category: 'desk',
    tags: ['desk', 'tv', 'vintage', 'retro', 'wooden'],
    description: 'Retro wood-frame CRT television set',
    source: 'default',
    accent: '#D97706',
    worldWidth: 4.0,
    worldHeight: 3.4,
    svg: wrapSvg(
      '0 0 140 120',
      `<rect x="10" y="16" width="120" height="88" rx="12" fill="#B45309" stroke="#78350F" stroke-width="4"/><circle cx="106" cy="40" r="10" fill="#78350F"/><circle cx="106" cy="70" r="10" fill="#78350F"/><rect x="22" y="24" width="68" height="72" rx="30" fill="#090D16" stroke="#78350F" stroke-width="3"/>`,
    ),
  },
  {
    id: 'desk-tv',
    name: 'TV',
    category: 'desk',
    tags: ['desk', 'tv', 'screen', 'display', 'entertainment'],
    description: 'Modern thin-bezel flat screen television',
    source: 'default',
    accent: '#60A5FA',
    worldWidth: 4.8,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 160 110',
      `<rect x="8" y="10" width="144" height="82" rx="6" fill="#0F172A" stroke="#334155" stroke-width="6"/><rect x="16" y="18" width="128" height="66" rx="2" fill="#1E293B"/><path d="M50 92 h60 l-8 8 h-44 z" fill="#64748B"/>`,
    ),
  },

  // ── 3. Devices ────────────────────────────────────────────────────────────
  {
    id: 'device-phone',
    name: 'Phone',
    category: 'devices',
    tags: ['device', 'phone', 'mobile', 'smartphone', 'ios'],
    description: 'Sleek modern smartphone with OLED screen',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 2.2,
    worldHeight: 4.2,
    svg: wrapSvg(
      '0 0 100 160',
      `<rect x="12" y="8" width="76" height="144" rx="22" fill="#1E293B" stroke="#475569" stroke-width="4"/><rect x="18" y="18" width="64" height="124" rx="14" fill="#0F172A"/><rect x="38" y="14" width="24" height="8" rx="4" fill="#334155"/><circle cx="50" cy="140" r="4" fill="#64748B"/>`,
    ),
  },
  {
    id: 'device-phone-camera',
    name: 'Phone with Camera Bar',
    category: 'devices',
    tags: ['device', 'phone', 'mobile', 'camera', 'flagship'],
    description: 'Flagship smartphone featuring rear camera bar',
    source: 'default',
    accent: '#23E2B8',
    worldWidth: 2.2,
    worldHeight: 4.2,
    svg: wrapSvg(
      '0 0 100 160',
      `<rect x="12" y="8" width="76" height="144" rx="22" fill="#0F172A" stroke="#23E2B8" stroke-width="3"/><rect x="18" y="16" width="64" height="128" rx="14" fill="#1E293B"/><rect x="22" y="24" width="56" height="14" rx="7" fill="#334155"/><circle cx="36" cy="31" r="4" fill="#23E2B8"/><circle cx="52" cy="31" r="3" fill="#38BDF8"/>`,
    ),
  },
  {
    id: 'device-slim-laptop',
    name: 'Slim Laptop',
    category: 'devices',
    tags: ['device', 'laptop', 'ultrabook', 'computer', 'macbook'],
    description: 'Lightweight aluminum slim ultrabook laptop',
    source: 'default',
    accent: '#94A3B8',
    worldWidth: 4.4,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 160 120',
      `<rect x="20" y="18" width="120" height="76" rx="8" fill="#1E293B" stroke="#64748B" stroke-width="4"/><rect x="26" y="24" width="108" height="64" rx="4" fill="#0F172A"/><path d="M10 100 h140 l-8 -6 h-124 z" fill="#475569"/><rect x="70" y="95" width="20" height="3" rx="1.5" fill="#94A3B8"/>`,
    ),
  },
  {
    id: 'device-work-laptop',
    name: 'Work Laptop',
    category: 'devices',
    tags: ['device', 'laptop', 'work', 'pro', 'computer'],
    description: 'Professional enterprise workstation laptop',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 4.4,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 160 120',
      `<rect x="18" y="16" width="124" height="78" rx="6" fill="#0F172A" stroke="#38BDF8" stroke-width="4"/><rect x="24" y="22" width="112" height="64" rx="3" fill="#1E293B"/><path d="M12 98 h136 l-6 -6 h-124 z" fill="#334155"/>`,
    ),
  },
  {
    id: 'device-gaming-laptop',
    name: 'Gaming Laptop',
    category: 'devices',
    tags: ['device', 'laptop', 'gaming', 'rgb', 'computer'],
    description: 'High-performance RGB gaming laptop',
    source: 'default',
    accent: '#F43F5E',
    worldWidth: 4.4,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 160 120',
      `<rect x="18" y="16" width="124" height="78" rx="8" fill="#18181B" stroke="#F43F5E" stroke-width="4"/><rect x="24" y="22" width="112" height="64" rx="4" fill="#090D16"/><path d="M12 98 h136 l-6 -6 h-124 z" fill="#27272A"/><rect x="40" y="94" width="80" height="2" rx="1" fill="#F43F5E"/>`,
    ),
  },
  {
    id: 'device-tablet',
    name: 'Tablet',
    category: 'devices',
    tags: ['device', 'tablet', 'ipad', 'screen', 'mobile'],
    description: 'Thin bezel creative touch tablet device',
    source: 'default',
    accent: '#A78BFA',
    worldWidth: 3.6,
    worldHeight: 4.4,
    svg: wrapSvg(
      '0 0 120 150',
      `<rect x="10" y="10" width="100" height="130" rx="16" fill="#1E293B" stroke="#7C3AED" stroke-width="4"/><rect x="16" y="16" width="88" height="118" rx="10" fill="#0F172A"/><circle cx="60" cy="142" r="3" fill="#7C3AED"/>`,
    ),
  },
  {
    id: 'device-smartwatch',
    name: 'Smartwatch',
    category: 'devices',
    tags: ['device', 'watch', 'smartwatch', 'wearable', 'fitness'],
    description: 'Fitness smartwatch with OLED dial',
    source: 'default',
    accent: '#23E2B8',
    worldWidth: 2.6,
    worldHeight: 3.6,
    svg: wrapSvg(
      '0 0 100 140',
      `<rect x="36" y="8" width="28" height="124" rx="10" fill="#334155"/><rect x="24" y="32" width="52" height="76" rx="20" fill="#0F172A" stroke="#23E2B8" stroke-width="4"/><circle cx="60" cy="70" r="4" fill="#23E2B8"/>`,
    ),
  },

  // ── 4. Furniture & Office Accessories & Decor & Tech ─────────────────────
  {
    id: 'furn-office-chair',
    name: 'Office Chair',
    category: 'furniture',
    tags: ['furniture', 'chair', 'office', 'ergonomic', 'seat'],
    description: 'Ergonomic mesh rolling office desk chair',
    source: 'default',
    accent: '#64748B',
    worldWidth: 3.2,
    worldHeight: 4.2,
    svg: wrapSvg(
      '0 0 120 150',
      `<rect x="34" y="12" width="52" height="64" rx="22" fill="#334155" stroke="#475569" stroke-width="3"/><rect x="28" y="78" width="64" height="28" rx="10" fill="#1E293B" stroke="#475569" stroke-width="3"/><rect x="56" y="106" width="8" height="26" fill="#64748B"/><path d="M20 138 h80 l-14 -6 h-52 z" fill="#475569"/>`,
    ),
  },
  {
    id: 'furn-sofa',
    name: 'Lounge Sofa',
    category: 'furniture',
    tags: ['furniture', 'sofa', 'couch', 'lounge', 'living'],
    description: 'Comfortable modern living room lounge sofa',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 5.2,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 180 110',
      `<rect x="12" y="36" width="156" height="60" rx="18" fill="#38BDF8" stroke="#0284C7" stroke-width="3"/><rect x="12" y="18" width="156" height="34" rx="14" fill="#0ea5e9"/><rect x="6" y="52" width="16" height="46" rx="8" fill="#0284C7"/><rect x="158" y="52" width="16" height="46" rx="8" fill="#0284C7"/>`,
    ),
  },
  {
    id: 'furn-bookshelf',
    name: 'Bookshelf',
    category: 'furniture',
    tags: ['furniture', 'shelf', 'books', 'storage', 'office'],
    description: 'Minimalist wooden multi-tier bookshelf',
    source: 'default',
    accent: '#D97706',
    worldWidth: 3.4,
    worldHeight: 4.6,
    svg: wrapSvg(
      '0 0 120 160',
      `<rect x="12" y="10" width="96" height="140" rx="4" fill="none" stroke="#B45309" stroke-width="6"/><line x1="12" y1="50" x2="108" y2="50" stroke="#B45309" stroke-width="4"/><line x1="12" y1="90" x2="108" y2="90" stroke="#B45309" stroke-width="4"/><line x1="12" y1="130" x2="108" y2="130" stroke="#B45309" stroke-width="4"/><rect x="22" y="24" width="14" height="24" rx="2" fill="#EF4444"/><rect x="40" y="26" width="10" height="22" rx="2" fill="#3B82F6"/><rect x="24" y="66" width="28" height="22" rx="2" fill="#10B981"/>`,
    ),
  },
  {
    id: 'furn-plant',
    name: 'Plant Pot',
    category: 'furniture',
    tags: ['plant', 'nature', 'decor', 'green', 'succulent'],
    description: 'Decorative potted indoor succulent plant',
    source: 'default',
    accent: '#10B981',
    worldWidth: 2.6,
    worldHeight: 3.4,
    svg: wrapSvg(
      '0 0 120 140',
      `<path d="M38 96 L46 130 H74 L82 96 Z" fill="#F59E22" stroke="#D97706" stroke-width="3"/><circle cx="60" cy="62" r="32" fill="#10B981"/><circle cx="44" cy="50" r="20" fill="#34D399"/><circle cx="76" cy="52" r="22" fill="#059669"/>`,
    ),
  },
  {
    id: 'furn-lamp',
    name: 'Desk Lamp',
    category: 'tech',
    tags: ['lamp', 'lighting', 'desk', 'accessory', 'light'],
    description: 'Adjustable modern LED workspace desk lamp',
    source: 'default',
    accent: '#FACC15',
    worldWidth: 2.8,
    worldHeight: 3.8,
    svg: wrapSvg(
      '0 0 120 140',
      `<ellipse cx="60" cy="126" rx="30" ry="10" fill="#64748B"/><path d="M60 120 L40 60 L60 30" fill="none" stroke="#94A3B8" stroke-width="8" stroke-linecap="round"/><path d="M30 30 L70 20 L60 44 Z" fill="#FACC15"/>`,
    ),
  },
  {
    id: 'furn-mug',
    name: 'Coffee Mug',
    category: 'everyday',
    tags: ['mug', 'coffee', 'cup', 'drink', 'desk'],
    description: 'Ceramic coffee mug for workspace fuel',
    source: 'default',
    accent: '#EC4899',
    worldWidth: 2.4,
    worldHeight: 2.6,
    svg: wrapSvg(
      '0 0 120 120',
      `<rect x="30" y="32" width="52" height="70" rx="8" fill="#F472B6" stroke="#DB2777" stroke-width="4"/><path d="M82 46 h12 c8 0, 14 6, 14 14 v12 c0 8, -6 14, -14 14 h-12" fill="none" stroke="#DB2777" stroke-width="6" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'tech-headphones',
    name: 'Headphones',
    category: 'tech',
    tags: ['headphones', 'audio', 'music', 'tech', 'wireless'],
    description: 'Over-ear premium wireless studio headphones',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 3.4,
    worldHeight: 3.6,
    svg: wrapSvg(
      '0 0 120 120',
      `<path d="M22 80 V50 C22 28, 98 28, 98 50 V80" fill="none" stroke="#38BDF8" stroke-width="12" stroke-linecap="round"/><rect x="12" y="66" width="22" height="38" rx="10" fill="#0F172A" stroke="#38BDF8" stroke-width="4"/><rect x="86" y="66" width="22" height="38" rx="10" fill="#0F172A" stroke="#38BDF8" stroke-width="4"/>`,
    ),
  },
  {
    id: 'tech-mic',
    name: 'Microphone',
    category: 'tech',
    tags: ['microphone', 'podcast', 'audio', 'studio', 'tech'],
    description: 'Professional vintage studio podcast microphone',
    source: 'default',
    accent: '#F59E22',
    worldWidth: 2.6,
    worldHeight: 4.0,
    svg: wrapSvg(
      '0 0 100 150',
      `<rect x="32" y="14" width="36" height="56" rx="18" fill="#334155" stroke="#F59E22" stroke-width="4"/><path d="M24 36 C24 64, 76 64, 76 36" fill="none" stroke="#94A3B8" stroke-width="6"/><path d="M50 70 V100" stroke="#94A3B8" stroke-width="6"/><ellipse cx="50" cy="116" rx="24" ry="10" fill="#64748B"/>`,
    ),
  },
  {
    id: 'tech-camera',
    name: 'DSLR Camera',
    category: 'tech',
    tags: ['camera', 'photo', 'dslr', 'lens', 'photography'],
    description: 'Professional DSLR camera with interchangeable lens',
    source: 'default',
    accent: '#94A3B8',
    worldWidth: 3.8,
    worldHeight: 2.8,
    svg: wrapSvg(
      '0 0 140 100',
      `<rect x="22" y="28" width="96" height="60" rx="12" fill="#1E293B" stroke="#475569" stroke-width="4"/><circle cx="70" cy="58" r="22" fill="#0F172A" stroke="#38BDF8" stroke-width="5"/><circle cx="70" cy="58" r="12" fill="#1E293B"/><rect x="42" y="16" width="24" height="14" rx="4" fill="#334155"/>`,
    ),
  },
  {
    id: 'tech-controller',
    name: 'Game Controller',
    category: 'tech',
    tags: ['controller', 'gaming', 'gamepad', 'play', 'console'],
    description: 'Wireless ergonomic dual-stick game controller',
    source: 'default',
    accent: '#A78BFA',
    worldWidth: 4.0,
    worldHeight: 2.6,
    svg: wrapSvg(
      '0 0 160 100',
      `<path d="M26 30 C26 20, 134 20, 134 30 L146 64 C152 82, 126 88, 114 74 L98 56 H62 L46 74 C34 88, 8 82, 14 64 Z" fill="#1E293B" stroke="#7C3AED" stroke-width="4"/><circle cx="48" cy="50" r="12" fill="#334155"/><circle cx="112" cy="50" r="8" fill="#F43F5E"/><circle cx="132" cy="42" r="8" fill="#38BDF8"/>`,
    ),
  },
  {
    id: 'everyday-backpack',
    name: 'Backpack',
    category: 'everyday',
    tags: ['backpack', 'bag', 'travel', 'everyday', 'accessory'],
    description: 'Durable travel and laptop everyday backpack',
    source: 'default',
    accent: '#F59E22',
    worldWidth: 3.2,
    worldHeight: 3.8,
    svg: wrapSvg(
      '0 0 120 140',
      `<path d="M30 36 C30 20, 90 20, 90 36 V120 H30 Z" fill="#D97706" stroke="#B45309" stroke-width="4"/><path d="M42 36 C42 26, 78 26, 78 36 V48 H42 Z" fill="#92400E"/><rect x="40" y="70" width="40" height="38" rx="8" fill="#B45309"/>`,
    ),
  },
  {
    id: 'everyday-notebook',
    name: 'Notebook & Pen',
    category: 'everyday',
    tags: ['notebook', 'pen', 'writing', 'study', 'stationery'],
    description: 'Spiral notebook and executive writing pen',
    source: 'default',
    accent: '#38BDF8',
    worldWidth: 3.2,
    worldHeight: 3.2,
    svg: wrapSvg(
      '0 0 120 120',
      `<rect x="24" y="16" width="76" height="92" rx="6" fill="#0284C7" stroke="#0369A1" stroke-width="3"/><line x1="24" y1="16" x2="24" y2="108" stroke="#E2E8F0" stroke-width="6" stroke-dasharray="8 8"/><line x1="40" y1="40" x2="84" y2="40" stroke="#BAE6FD" stroke-width="4" stroke-linecap="round"/><line x1="40" y1="60" x2="84" y2="60" stroke="#BAE6FD" stroke-width="4" stroke-linecap="round"/>`,
    ),
  },
  {
    id: 'everyday-glasses',
    name: 'Glasses',
    category: 'everyday',
    tags: ['glasses', 'sunglasses', 'accessory', 'fashion'],
    description: 'Stylish designer eyewear frames',
    source: 'default',
    accent: '#FACC15',
    worldWidth: 4.2,
    worldHeight: 2.0,
    svg: wrapSvg(
      '0 0 160 80',
      `<path d="M12 28 H74 C78 28, 82 32, 82 36 V52 C82 62, 70 68, 56 64 C42 60, 32 46, 32 40" fill="none" stroke="#FACC15" stroke-width="8" stroke-linecap="round"/><path d="M86 28 H148 C148 40, 138 60, 124 64 C110 68, 98 62, 98 52 V36 C98 32, 102 28, 106 28" fill="none" stroke="#FACC15" stroke-width="8" stroke-linecap="round"/><line x1="74" y1="32" x2="86" y2="32" stroke="#FACC15" stroke-width="8"/>`,
    ),
  },

  // ── Basic Shapes ──────────────────────────────────────────────────────────
  {
    id: 'shape-rect',
    name: 'Rectangle',
    category: 'shapes',
    tags: ['box', 'square', 'card', 'frame', 'basic'],
    description: 'Editable vector rectangle',
    shapeKind: 'roundedRect',
    accent: '#23E2B8',
    worldWidth: 4.0,
    worldHeight: 2.6,
    svg: wrapSvg('0 0 120 120', `<rect x="14" y="24" width="92" height="72" rx="10" fill="#23E2B8"/>`),
  },
  {
    id: 'shape-circle',
    name: 'Circle',
    category: 'shapes',
    tags: ['ellipse', 'dot', 'round', 'ball', 'basic'],
    description: 'Editable vector circle',
    shapeKind: 'ellipse',
    accent: '#38BDF8',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg('0 0 120 120', `<circle cx="60" cy="60" r="44" fill="#38BDF8"/>`),
  },
  {
    id: 'shape-diamond',
    name: 'Diamond',
    category: 'shapes',
    tags: ['rhombus', 'gem', 'polygon', 'basic'],
    description: 'Editable vector diamond',
    shapeKind: 'diamond',
    accent: '#F59E22',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg('0 0 120 120', `<polygon points="60,12 108,60 60,108 12,60" fill="#F59E22"/>`),
  },
  {
    id: 'shape-star',
    name: 'Star',
    category: 'shapes',
    tags: ['rating', 'spark', 'polygon', 'award'],
    description: 'Editable 5-point star',
    shapeKind: 'star',
    accent: '#FACC15',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 120 120',
      `<polygon points="60,12 73,44 108,46 81,69 89,103 60,84 31,103 39,69 12,46 47,44" fill="#FACC15"/>`,
    ),
  },
  {
    id: 'shape-ring',
    name: 'Ring',
    category: 'shapes',
    tags: ['donut', 'circle', 'outline', 'halo'],
    description: 'Editable hollow ring',
    shapeKind: 'ring',
    accent: '#A78BFA',
    worldWidth: 3.2,
    worldHeight: 3.2,
    svg: wrapSvg('0 0 120 120', `<circle cx="60" cy="60" r="40" fill="none" stroke="#A78BFA" stroke-width="14"/>`),
  },
  {
    id: 'shape-triangle',
    name: 'Triangle',
    category: 'shapes',
    tags: ['polygon', 'pyramid', 'play', 'delta'],
    description: 'Sharp equilateral triangle',
    accent: '#F43F5E',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg('0 0 120 120', `<polygon points="60,14 108,100 12,100" fill="#F43F5E"/>`),
  },

  // ── Arrows & Lines ────────────────────────────────────────────────────────
  {
    id: 'arrow-right',
    name: 'Right Arrow',
    category: 'arrows',
    tags: ['pointer', 'next', 'direction', 'line'],
    description: 'Bold directional right arrow',
    accent: '#23E2B8',
    worldWidth: 3.6,
    worldHeight: 2.0,
    svg: wrapSvg('0 0 120 120', `<path d="M12 52h66V30l30 30-30 30V68H12z" fill="#23E2B8"/>`),
  },
  {
    id: 'arrow-left',
    name: 'Left Arrow',
    category: 'arrows',
    tags: ['pointer', 'back', 'previous', 'direction'],
    description: 'Bold directional left arrow',
    accent: '#38BDF8',
    worldWidth: 3.6,
    worldHeight: 2.0,
    svg: wrapSvg('0 0 120 120', `<path d="M108 52H42V30L12 60l30 30V68h66z" fill="#38BDF8"/>`),
  },
  {
    id: 'arrow-curved',
    name: 'Curved Arrow',
    category: 'arrows',
    tags: ['arc', 'callout', 'pointer', 'swoosh'],
    description: 'Handy curved callout arrow',
    accent: '#FACC15',
    worldWidth: 3.2,
    worldHeight: 2.8,
    svg: wrapSvg(
      '0 0 120 120',
      `<path d="M18 92C22 46 52 28 96 34" fill="none" stroke="#FACC15" stroke-width="11" stroke-linecap="round"/><polygon points="106,36 82,18 80,50" fill="#FACC15"/>`,
    ),
  },
  {
    id: 'arrow-double',
    name: 'Double Arrow',
    category: 'arrows',
    tags: ['both', 'swap', 'range', 'line'],
    description: 'Two-way horizontal arrow',
    accent: '#F59E22',
    worldWidth: 4.0,
    worldHeight: 1.8,
    svg: wrapSvg(
      '0 0 120 120',
      `<path d="M10 60l24-24v16h52V36l24 24-24 24V68H34v16z" fill="#F59E22"/>`,
    ),
  },

  // ── Icons & Symbols ───────────────────────────────────────────────────────
  {
    id: 'icon-sparkle',
    name: 'Sparkle',
    category: 'icons',
    tags: ['magic', 'shine', 'twinkle', 'glitter'],
    description: 'Crisp four-point sparkle symbol',
    accent: '#FDE047',
    worldWidth: 2.5,
    worldHeight: 2.5,
    svg: wrapSvg('0 0 120 120', `<path d="M60 10 L72 48 L110 60 L72 72 L60 110 L48 72 L10 60 L48 48 Z" fill="#FDE047"/>`),
  },
  {
    id: 'icon-bolt',
    name: 'Lightning',
    category: 'icons',
    tags: ['flash', 'energy', 'power', 'sale'],
    description: 'High-energy lightning bolt',
    accent: '#F59E22',
    worldWidth: 2.4,
    worldHeight: 2.8,
    svg: wrapSvg('0 0 120 120', `<polygon points="68,8 22,68 58,68 48,112 98,50 62,50" fill="#F59E22"/>`),
  },
  {
    id: 'icon-check-badge',
    name: 'Check Badge',
    category: 'icons',
    tags: ['verified', 'done', 'approved', 'trust'],
    description: 'Verified checkmark emblem',
    accent: '#23E2B8',
    worldWidth: 2.6,
    worldHeight: 2.6,
    svg: wrapSvg(
      '0 0 120 120',
      `<circle cx="60" cy="60" r="46" fill="#23E2B8"/><path d="M38 62l15 15 30-32" fill="none" stroke="#090D16" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  },
  {
    id: 'icon-crown',
    name: 'Crown',
    category: 'icons',
    tags: ['vip', 'king', 'winner', 'top'],
    description: 'Premium golden crown',
    accent: '#FACC15',
    worldWidth: 2.8,
    worldHeight: 2.4,
    svg: wrapSvg(
      '0 0 120 120',
      `<polygon points="14,88 18,32 42,56 60,22 78,56 102,32 106,88" fill="#FACC15"/><rect x="14" y="88" width="92" height="14" rx="4" fill="#F59E22"/>`,
    ),
  },
  {
    id: 'icon-chat',
    name: 'Chat Bubble',
    category: 'icons',
    tags: ['speech', 'comment', 'message', 'quote'],
    description: 'Rounded speech bubble',
    accent: '#38BDF8',
    worldWidth: 3.0,
    worldHeight: 2.6,
    svg: wrapSvg(
      '0 0 120 120',
      `<path d="M18 24h84a12 12 0 0 1 12 12v44a12 12 0 0 1-12 12H48l-22 18V92h-8A12 12 0 0 1 6 80V36a12 12 0 0 1 12-12z" fill="#38BDF8"/>`,
    ),
  },
  {
    id: 'icon-play',
    name: 'Play Button',
    category: 'icons',
    tags: ['video', 'media', 'youtube', 'reel'],
    description: 'Bold play media emblem',
    accent: '#F43F5E',
    worldWidth: 2.8,
    worldHeight: 2.8,
    svg: wrapSvg(
      '0 0 120 120',
      `<circle cx="60" cy="60" r="46" fill="#F43F5E"/><polygon points="48,36 86,60 48,84" fill="#FFFFFF"/>`,
    ),
  },

  // ── Stickers ──────────────────────────────────────────────────────────────
  {
    id: 'sticker-new',
    name: 'NEW Badge',
    category: 'stickers',
    tags: ['label', 'promo', 'tag', 'stamp', 'sticker'],
    description: 'Bold promotional NEW sticker',
    accent: '#F59E22',
    worldWidth: 3.0,
    worldHeight: 1.5,
    svg: wrapSvg(
      '0 0 160 80',
      `<rect x="6" y="10" width="148" height="60" rx="16" fill="#F59E22" stroke="#FFFFFF" stroke-width="5"/><text x="80" y="51" font-family="Arial,sans-serif" font-weight="900" font-size="34" fill="#090D16" text-anchor="middle" letter-spacing="4">NEW</text>`,
    ),
  },
  {
    id: 'sticker-sale',
    name: 'SALE Stamp',
    category: 'stickers',
    tags: ['discount', 'promo', 'offer', 'sticker'],
    description: 'High-contrast SALE promo seal',
    accent: '#EF4444',
    worldWidth: 3.0,
    worldHeight: 1.5,
    svg: wrapSvg(
      '0 0 160 80',
      `<rect x="6" y="10" width="148" height="60" rx="30" fill="#EF4444" stroke="#FFFFFF" stroke-width="5"/><text x="80" y="51" font-family="Arial,sans-serif" font-weight="900" font-size="32" fill="#FFFFFF" text-anchor="middle" letter-spacing="4">SALE</text>`,
    ),
  },
  {
    id: 'sticker-starburst',
    name: 'Starburst Seal',
    category: 'stickers',
    tags: ['burst', 'seal', 'award', 'decorative'],
    description: 'Multi-point promotional starburst',
    accent: '#FACC15',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 120 120',
      `<polygon points="60,4 72,22 93,14 91,36 112,42 98,60 112,78 91,84 93,106 72,98 60,116 48,98 27,106 29,84 8,78 22,60 8,42 29,36 27,14 48,22" fill="#FACC15" stroke="#F59E22" stroke-width="3"/>`,
    ),
  },

  // ── Elements ──────────────────────────────────────────────────────────────
  {
    id: 'elem-orb',
    name: 'Gradient Orb',
    category: 'elements',
    tags: ['glow', 'sphere', '3d', 'abstract'],
    description: 'Smooth luminous gradient sphere',
    accent: '#A78BFA',
    worldWidth: 3.0,
    worldHeight: 3.0,
    svg: wrapSvg(
      '0 0 120 120',
      `<defs><radialGradient id="g" cx="35%" cy="32%" r="68%"><stop offset="0%" stop-color="#23E2B8"/><stop offset="55%" stop-color="#38BDF8"/><stop offset="100%" stop-color="#7C3AED"/></radialGradient></defs><circle cx="60" cy="60" r="46" fill="url(#g)"/>`,
    ),
  },
];

export function filterObjectsCatalog(
  query: string,
  category: ObjectCategory,
  source: ObjectSource = 'default',
  customObjects: readonly DesignObjectItem[] = [],
): DesignObjectItem[] {
  const q = query.trim().toLowerCase();
  const pool: readonly DesignObjectItem[] =
    source === 'my-objects'
      ? customObjects
      : source === 'higgsfield'
        ? DESIGN_OBJECTS_CATALOG.filter((i) => i.category === '3d' || i.category === 'elements')
        : DESIGN_OBJECTS_CATALOG;

  return pool.filter((item) => {
    if (source !== 'my-objects' && category !== 'all' && item.category !== category) return false;
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.category.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.tags.some((t) => t.toLowerCase().includes(q))
    );
  });
}
