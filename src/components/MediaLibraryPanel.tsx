import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Circle,
  Copy,
  Diamond,
  Eye,
  EyeOff,
  Film,
  Grid,
  GripVertical,
  Image as ImageIcon,
  Layers,
  Lock,
  Maximize2,
  Music,
  PenTool,
  PersonStanding,
  Plus,
  Search,
  Square,
  Star,
  Trash2,
  Type,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {
  OBJECT_CATEGORIES,
  addCustomObject,
  filterObjectsCatalog,
  getObjectAssetLabel,
  loadCustomObjects,
  objectSvgToDataUrl,
  removeCustomObject,
  saveCustomObjects,
  type DesignObjectItem,
  type ObjectCategory,
  type ObjectSource,
} from '../engine/objectsCatalog';
import { SAMPLE_ASSETS } from '../engine/samples';
import type { Layer, ProjectAsset, ProjectBackground, ShapeKind } from '../engine/types';
import { moduleRegistry } from '../modules/registry';

interface MediaLibraryPanelProps {
  layers: Layer[];
  assets: ProjectAsset[];
  background: ProjectBackground;
  selectedLayerId: string | null;
  selectedLayerIds?: readonly string[];
  defaultTab?: 'media' | 'layers';
  activeTab?: 'media' | 'layers';
  onChangeTab?: (tab: 'media' | 'layers') => void;
  onClose?: () => void;
  onSelectLayer: (layerId: string, multi?: boolean) => void;
  onGroupSelected?: () => void;
  onUngroupSelected?: () => void;
  onAddText: () => void;
  onAddShape: (shape: ShapeKind) => void;
  onAddDesignObject?: (item: DesignObjectItem) => void;
  onOpenPenTool?: () => void;
  getShortcutLabel?: (shortcutId: string) => string;
  onAddSampleImage: (asset: ProjectAsset) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo?: (file: File) => void;
  onUploadAudio?: (file: File) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onMoveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  onReorderLayer?: (layerId: string, targetDisplaySlot: number) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onChangeBackground?: (bg: ProjectBackground) => void;
  onUploadBackgroundImage?: (file: File) => void;
}

function shapeIcon(shape: ShapeKind) {
  switch (shape) {
    case 'ellipse':
    case 'ring':
      return <Circle className="w-4 h-4" />;
    case 'diamond':
      return <Diamond className="w-4 h-4" />;
    case 'star':
      return <Star className="w-4 h-4" />;
    default:
      return <Square className="w-4 h-4" />;
  }
}

export const MediaLibraryPanel: React.FC<MediaLibraryPanelProps> = ({
  layers,
  assets,
  selectedLayerId,
  selectedLayerIds,
  defaultTab = 'media',
  activeTab,
  onChangeTab,
  onClose,
  onSelectLayer,
  onGroupSelected,
  onUngroupSelected,
  onAddText,
  onAddShape,
  onAddDesignObject,
  onOpenPenTool,
  getShortcutLabel,
  onAddSampleImage,
  onUploadImage,
  onUploadVideo,
  onUploadAudio,
  onToggleVisibility,
  onToggleLock,
  onMoveLayerOrder,
  onReorderLayer,
  onDuplicateLayer,
  onDeleteLayer,
}) => {
  const [internalTab, setInternalTab] = useState<'media' | 'layers'>(defaultTab);
  const [search, setSearch] = useState('');
  const [objectCategory, setObjectCategory] = useState<ObjectCategory>('all');
  const [stackDrag, setStackDrag] = useState<{
    layerId: string;
    fromDisplayIdx: number;
    insertionSlot: number;
  } | null>(null);
  const stackRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const stackReorderRef = useRef<{
    pointerId: number;
    layerId: string;
    fromDisplayIdx: number;
    startY: number;
    activated: boolean;
    insertionSlot: number;
  } | null>(null);
  const suppressStackClickRef = useRef(false);
  const [objectSource, setObjectSource] = useState<ObjectSource>('default');
  const [pictureSize, setPictureSize] = useState<'small' | 'big'>('small');
  const [customObjects, setCustomObjects] = useState<DesignObjectItem[]>(() => loadCustomObjects());
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const customObjectInputRef = useRef<HTMLInputElement>(null);

  const tab = activeTab ?? internalTab;
  const setTab = (next: 'media' | 'layers') => {
    setInternalTab(next);
    onChangeTab?.(next);
  };

  const q = search.trim().toLowerCase();
  const allShapes = moduleRegistry.getByKind('shape');
  const shapes = q
    ? allShapes.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.shape.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q),
      )
    : allShapes;

  const filteredObjects = filterObjectsCatalog(search, objectCategory, objectSource, customObjects);
  const inShotLayers = layers.filter(
    (l) => l.type === 'image' || l.type === 'shape' || l.type === 'composition',
  );

  // Show front-most layers at top of the list (reverse of draw order)
  const displayLayers = [...layers].reverse();
  const uploadedAssets = assets.filter(
    (a) => a.source === 'upload' && (!q || a.name.toLowerCase().includes(q)),
  );
  const filteredSamples = q
    ? SAMPLE_ASSETS.filter((a) => a.name.toLowerCase().includes(q))
    : SAMPLE_ASSETS;
  const showCreateSection =
    !q ||
    'text title copy'.includes(q) ||
    'import image upload photo video clip mp4 webm'.includes(q) ||
    'pen tool draw vector path bezier'.includes(q);

  const dispatchUploadedFile = (file: File) => {
    const isAudio =
      file.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(file.name);
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(file.name);
    if (isAudio && onUploadAudio) {
      onUploadAudio(file);
    } else if (isVideo && onUploadVideo) {
      onUploadVideo(file);
    } else {
      onUploadImage(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      dispatchUploadedFile(file);
      e.target.value = '';
    }
  };

  const handleCustomObjectUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        const customItem: DesignObjectItem = {
          id: `custom-${Date.now()}`,
          name: file.name.replace(/\.[^/.]+$/, ''),
          category: 'elements',
          tags: ['custom', 'user', 'uploaded', '2d'],
          description: 'Custom user-imported 2D object (saved in My Objects)',
          source: 'my-objects',
          isCustom: true,
          assetKind: '2d-image',
          svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="512" height="512"><image href="${result}" width="120" height="120" preserveAspectRatio="xMidYMid meet"/></svg>`,
          worldWidth: 3.0,
          worldHeight: 3.0,
          accent: '#23E2B8',
        };
        setCustomObjects((prev) => {
          const next = addCustomObject(prev, customItem);
          saveCustomObjects(next);
          return next;
        });
        onAddDesignObject?.(customItem);
      };
      reader.readAsDataURL(file);
      e.target.value = '';
    }
  };

  const handleRemoveCustomObject = (id: string) => {
    setCustomObjects((prev) => {
      const next = removeCustomObject(prev, id);
      saveCustomObjects(next);
      return next;
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = Array.from(e.dataTransfer.files).find(
      (f) =>
        f.type.startsWith('image/') ||
        f.type.startsWith('video/') ||
        f.type.startsWith('audio/') ||
        /\.(mp4|webm|mov|m4v|ogv|mp3|wav|ogg|m4a|aac)$/i.test(f.name),
    );
    if (file) {
      dispatchUploadedFile(file);
    }
  };

  return (
    <aside
      aria-label="Media and layers"
      data-testid="media-library-panel"
      onDragOver={(e) => {
        if (tab === 'media') {
          e.preventDefault();
          setIsDragOver(true);
        }
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className={`h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] select-none overflow-hidden relative ${
        isDragOver ? 'ring-2 ring-inset ring-[#23E2B8]' : ''
      }`}
    >
      {/* Panel header & tabs */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[#23314C] shrink-0 space-y-2">
        <div className="flex items-center gap-1.5">
          <div className="flex-1 grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
            <button
              type="button"
              onClick={() => setTab('media')}
              aria-pressed={tab === 'media'}
              className={`h-7 px-1.5 rounded-md text-[11px] xl:text-xs font-medium inline-flex items-center justify-center gap-1 xl:gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'media'
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>Add Media</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('layers')}
              aria-pressed={tab === 'layers'}
              className={`h-7 px-1.5 rounded-md text-[11px] xl:text-xs font-medium inline-flex items-center justify-center gap-1 xl:gap-1.5 whitespace-nowrap transition-colors ${
                tab === 'layers'
                  ? 'bg-[#182338] text-[#23E2B8]'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>Layers ({layers.length})</span>
            </button>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sidebar panel"
              className="h-8 w-8 shrink-0 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {tab === 'media' && (
          <div className="space-y-1.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                aria-label="Search objects"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search Objects (3D, desk, devices...)"
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
              />
            </div>

            {/* Objects Source Tabs & Controls */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-1">
                {(['default', 'my-objects', 'higgsfield', 'in-shot'] as ObjectSource[]).map((src) => {
                  const active = objectSource === src;
                  const label =
                    src === 'default'
                      ? 'Default'
                      : src === 'my-objects'
                      ? `My Objects${customObjects.length ? ` (${customObjects.length})` : ''}`
                      : src === 'higgsfield'
                      ? 'Higgsfield'
                      : `In This Shot (${inShotLayers.length})`;
                  return (
                    <button
                      key={src}
                      type="button"
                      data-testid={`object-source-${src}`}
                      aria-pressed={active}
                      onClick={() => setObjectSource(src)}
                      className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/60'
                          : 'text-[#93A3BD] hover:text-[#EEF2F7] bg-[#121A2B] border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  data-testid="object-size-toggle"
                  onClick={() => setPictureSize(pictureSize === 'small' ? 'big' : 'small')}
                  title="Toggle Small / Big picture size"
                  className="h-6 px-2 rounded bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[10px] text-[#93A3BD] hover:text-[#EEF2F7] inline-flex items-center gap-1"
                >
                  {pictureSize === 'small' ? <Grid className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                  <span>{pictureSize === 'small' ? 'Small' : 'Big'}</span>
                </button>
                <button
                  type="button"
                  data-testid="object-add-own-btn"
                  onClick={() => customObjectInputRef.current?.click()}
                  title="Add Your Own custom object (saves to My Objects)"
                  className="h-6 px-2 rounded bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-[10px] font-medium text-[#23E2B8] inline-flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Your Own</span>
                </button>
                <input
                  ref={customObjectInputRef}
                  data-testid="object-add-own-input"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  onChange={handleCustomObjectUpload}
                  className="hidden"
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {isDragOver && tab === 'media' && (
        <div className="pointer-events-none absolute inset-x-3 top-28 z-20 rounded-xl border border-dashed border-[#23E2B8] bg-[#091529]/95 px-3 py-4 text-center text-xs font-medium text-[#23E2B8]">
          Drop image or video to import &amp; add layer
        </div>
      )}

      {tab === 'media' ? (
        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-5">
          {/* Quick Layer Creation */}
          {showCreateSection && objectSource !== 'in-shot' && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Create Layer</h2>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onAddText}
                  aria-label="Add Text"
                  title={getShortcutLabel ? `Add Text (${getShortcutLabel('tool.text')})` : 'Add Text'}
                  className="h-10 px-2.5 rounded-lg bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Type className="w-4 h-4 text-[#23E2B8] shrink-0" />
                  <span>Text</span>
                  {getShortcutLabel?.('tool.text') && (
                    <kbd className="hidden sm:inline px-1 py-0.5 rounded bg-[#090D16] border border-[#2B3D5E] font-mono text-[9px] text-[#93A3BD] leading-none">
                      {getShortcutLabel('tool.text')}
                    </kbd>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Import image or video"
                  className="h-10 px-3 rounded-lg bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-xs font-medium inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#F59E22] shrink-0" />
                  <span>Import</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml,video/mp4,video/webm,video/quicktime,audio/mpeg,audio/wav,audio/ogg,audio/mp4,.mp4,.webm,.mov,.mp3,.wav,.ogg,.m4a"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </div>
              {onOpenPenTool && (
                <button
                  type="button"
                  onClick={onOpenPenTool}
                  title={getShortcutLabel ? `Pen Tool (${getShortcutLabel('tool.pen')})` : 'Pen Tool'}
                  className="w-full h-9 px-3 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/70 text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-between gap-2 whitespace-nowrap transition-colors"
                >
                  <span className="inline-flex items-center gap-2">
                    <PenTool className="w-3.5 h-3.5 text-[#23E2B8] shrink-0" />
                    <span>Pen Tool · Draw Path</span>
                  </span>
                  {getShortcutLabel?.('tool.pen') && (
                    <kbd className="px-1.5 py-0.5 rounded bg-[#090D16] border border-[#2B3D5E] font-mono text-[9px] text-[#93A3BD]">
                      {getShortcutLabel('tool.pen')}
                    </kbd>
                  )}
                </button>
              )}
            </section>
          )}

          {/* Professional Searchable Object Library */}
          <section data-testid="add-media-objects-section" className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[#93A3BD]">
                {objectSource === 'in-shot' ? 'Objects In This Shot' : 'Professional Objects Library'}
              </h2>
              <span className="text-[10px] font-mono text-[#64748B]">
                {objectSource === 'in-shot' ? inShotLayers.length : filteredObjects.length}
              </span>
            </div>

            {objectSource !== 'in-shot' && objectSource !== 'my-objects' && (
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1 pb-0.5">
                  {OBJECT_CATEGORIES.map((cat) => {
                    const active = objectCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        data-testid={`object-cat-${cat.id}`}
                        aria-pressed={active}
                        onClick={() => setObjectCategory(cat.id)}
                        className={`shrink-0 h-6 px-2 rounded-md text-[10px] font-medium border transition-colors ${
                          active
                            ? 'bg-[#182338] border-[#23E2B8]/70 text-[#23E2B8]'
                            : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                        }`}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
                {(objectCategory === '3d' || objectSource === 'higgsfield') && (
                  <p className="text-[9.5px] leading-snug text-[#8194B2] bg-[#0B101C] border border-[#1E2B44] rounded-md px-2 py-1">
                    2D shaded vector illustrations placed in 2.5D depth space (no .glb 3D mesh files bundled).
                  </p>
                )}
              </div>
            )}

            {objectSource === 'in-shot' ? (
              inShotLayers.length > 0 ? (
                <div className="grid grid-cols-2 gap-2">
                  {inShotLayers.map((layer) => (
                    <div
                      key={layer.id}
                      className="p-2 rounded-lg bg-[#121A2B] border border-[#23314C] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-[#CBD5E1] font-medium">{layer.name}</span>
                      <button
                        type="button"
                        onClick={() => onSelectLayer(layer.id)}
                        className="px-2 py-1 rounded bg-[#182338] hover:bg-[#23E2B8] hover:text-[#090D16] text-[#23E2B8] text-[10px] font-semibold transition-colors"
                      >
                        Select
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="py-4 text-center text-xs text-[#64748B]">No objects currently in this shot.</p>
              )
            ) : filteredObjects.length > 0 ? (
              <div className={pictureSize === 'small' ? 'grid grid-cols-3 gap-1.5' : 'grid grid-cols-2 gap-2'}>
                {filteredObjects.map((item) => (
                  <div
                    key={item.id}
                    data-testid={`object-item-${item.id}`}
                    className={`group relative rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/70 flex flex-col items-center justify-between p-1.5 transition-all ${
                      pictureSize === 'small' ? 'h-20' : 'h-28'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (onAddDesignObject) {
                          onAddDesignObject(item);
                        } else if (item.shapeKind) {
                          onAddShape(item.shapeKind);
                        }
                      }}
                      className="w-full flex-1 flex flex-col items-center justify-center gap-1"
                      title={item.description}
                    >
                      <img
                        src={objectSvgToDataUrl(item.svg)}
                        alt={item.name}
                        className={`${
                          pictureSize === 'small' ? 'w-8 h-8' : 'w-14 h-14'
                        } object-contain group-hover:scale-105 transition-transform duration-150 pointer-events-none`}
                        loading="lazy"
                      />
                      <span className="text-[10px] text-[#CBD5E1] truncate max-w-full leading-none font-medium">
                        {item.name}
                      </span>
                    </button>
                    <span
                      title="Flat 2D vector/image asset placed in 2.5D depth space"
                      className="absolute left-1 top-1 px-1 py-0.5 rounded bg-[#090D16]/85 border border-[#F59E22]/35 text-[8px] font-bold uppercase text-[#F59E22] leading-none pointer-events-none"
                    >
                      {getObjectAssetLabel(item)}
                    </span>
                    {item.isCustom && (
                      <button
                        type="button"
                        data-testid={`object-delete-${item.id}`}
                        onClick={() => handleRemoveCustomObject(item.id)}
                        title={`Remove ${item.name} from My Objects`}
                        aria-label={`Remove ${item.name} from My Objects`}
                        className="absolute left-1 bottom-1 w-4 h-4 rounded bg-[#090D16]/85 border border-[#23314C] text-[#93A3BD] hover:text-[#EF4444] flex items-center justify-center"
                      >
                        <Trash2 className="w-2.5 h-2.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      data-testid={`object-add-${item.id}`}
                      onClick={() => {
                        if (onAddDesignObject) {
                          onAddDesignObject(item);
                        } else if (item.shapeKind) {
                          onAddShape(item.shapeKind);
                        }
                      }}
                      title={`Add ${item.name} to Shot`}
                      className="absolute right-1 top-1 w-5 h-5 rounded bg-[#182338] group-hover:bg-[#23E2B8] text-[#23E2B8] group-hover:text-[#090D16] border border-[#23314C] flex items-center justify-center text-xs font-bold transition-colors shadow"
                    >
                      +
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="py-4 text-[11px] text-[#64748B] text-center">
                {objectSource === 'my-objects'
                  ? 'No saved custom objects yet. Click "Add Your Own" above to import and save one.'
                  : `No objects match in ${OBJECT_CATEGORIES.find((c) => c.id === objectCategory)?.label}.`}
              </p>
            )}

            {/* Extra native module shapes not already listed */}
            {objectSource !== 'in-shot' &&
              (objectCategory === 'all' || objectCategory === 'shapes') &&
              shapes.filter(
                (m) => !['rect', 'roundedRect', 'ellipse', 'diamond', 'star', 'ring'].includes(m.shape),
              ).length > 0 && (
              <div className="grid grid-cols-3 gap-1.5 pt-1">
                {shapes
                  .filter(
                    (m) => !['rect', 'roundedRect', 'ellipse', 'diamond', 'star', 'ring'].includes(m.shape),
                  )
                  .map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => onAddShape(mod.shape)}
                      title={mod.description}
                      className="h-16 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 flex flex-col items-center justify-center gap-1 text-[10px] text-[#CBD5E1] transition-colors p-1"
                    >
                      <span style={{ color: mod.defaultFill }}>{shapeIcon(mod.shape)}</span>
                      <span className="truncate max-w-full px-1">
                        {mod.name.split(' ')[0]}
                      </span>
                    </button>
                  ))}
              </div>
            )}
          </section>

          {/* Uploaded local images */}
          {uploadedAssets.length > 0 && objectSource !== 'in-shot' && (
            <section className="space-y-2">
              <h2 className="text-xs font-semibold text-[#93A3BD]">Your Imports</h2>
              <div className="grid grid-cols-2 gap-2">
                {uploadedAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onAddSampleImage(asset)}
                    className="group rounded-lg overflow-hidden bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-left transition-colors"
                  >
                    <div className="aspect-[16/10] bg-[#090D16] overflow-hidden relative flex items-center justify-center">
                      {asset.mimeType.startsWith('video/') ? (
                        <div className="flex flex-col items-center gap-1 text-[#A78BFA]">
                          <Film className="w-5 h-5" />
                          {asset.duration !== undefined && (
                            <span className="font-mono text-[9px] tabular-nums text-[#CBD5E1]">
                              {asset.duration.toFixed(1)}s
                            </span>
                          )}
                        </div>
                      ) : asset.mimeType.startsWith('audio/') ? (
                        <div className="flex flex-col items-center gap-1 text-[#34D399]">
                          <Music className="w-5 h-5" />
                          {asset.duration !== undefined && (
                            <span className="font-mono text-[9px] tabular-nums text-[#CBD5E1]">
                              {asset.duration.toFixed(1)}s
                            </span>
                          )}
                        </div>
                      ) : (
                        <img
                          src={asset.src}
                          alt={asset.name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                      )}
                    </div>
                    <div className="px-2 py-1.5 text-[11px] text-[#CBD5E1] truncate">
                      {asset.name}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Built-In Offline Sample Artwork */}
          {filteredSamples.length > 0 && objectSource !== 'in-shot' && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-[#93A3BD]">Built-In Artwork</h2>
            <div className="grid grid-cols-2 gap-2">
              {filteredSamples.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  onClick={() => onAddSampleImage(asset)}
                  className="group rounded-lg overflow-hidden bg-[#121A2B] border border-[#23314C] hover:border-[#23E2B8] text-left transition-colors"
                >
                  <div className="aspect-[4/3] bg-[#090D16] overflow-hidden">
                    <img
                      src={asset.src}
                      alt={asset.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-200"
                    />
                  </div>
                  <div className="px-2 py-1.5 text-[11px] text-[#CBD5E1] truncate">
                    {asset.name}
                  </div>
                </button>
              ))}
            </div>
          </section>
          )}
        </div>
      ) : (
        <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-2 py-2 pb-6 space-y-1">
          {((selectedLayerIds?.length ?? 0) >= 2 ||
            layers.some((l) => l.groupId && (l.id === selectedLayerId || selectedLayerIds?.includes(l.id)))) &&
            (onGroupSelected || onUngroupSelected) && (
              <div className="flex items-center gap-1.5 pb-1.5 mb-1 border-b border-[#1E2B44]">
                {(selectedLayerIds?.length ?? 0) >= 2 && onGroupSelected && (
                  <button
                    type="button"
                    onClick={onGroupSelected}
                    title={getShortcutLabel ? `Group (${getShortcutLabel('layer.group')})` : 'Group'}
                    className="flex-1 h-7 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] font-medium text-[#23E2B8]"
                  >
                    Group ({selectedLayerIds?.length})
                  </button>
                )}
                {layers.some((l) => l.groupId && (l.id === selectedLayerId || selectedLayerIds?.includes(l.id))) &&
                  onUngroupSelected && (
                    <button
                      type="button"
                      onClick={onUngroupSelected}
                      title={getShortcutLabel ? `Ungroup (${getShortcutLabel('layer.ungroup')})` : 'Ungroup'}
                      className="flex-1 h-7 rounded-md bg-[#182338] hover:bg-[#223250] border border-[#23314C] text-[11px] font-medium text-[#F59E22]"
                    >
                      Ungroup
                    </button>
                  )}
              </div>
            )}
          {displayLayers.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#93A3BD]">
              No layers yet. Open Add Media to insert text, shapes, or objects.
            </div>
          ) : (
            displayLayers.map((layer, dispIndex) => {
              const isSelected =
                layer.id === selectedLayerId || Boolean(selectedLayerIds?.includes(layer.id));
              const isTop = dispIndex === 0;
              const isBottom = dispIndex === displayLayers.length - 1;
              const isDragged = stackDrag?.layerId === layer.id;
              const showInsertTop =
                stackDrag !== null &&
                stackDrag.insertionSlot === dispIndex &&
                stackDrag.fromDisplayIdx !== dispIndex &&
                stackDrag.fromDisplayIdx !== dispIndex - 1;
              const showInsertBottom =
                stackDrag !== null &&
                dispIndex === displayLayers.length - 1 &&
                stackDrag.insertionSlot === displayLayers.length &&
                stackDrag.fromDisplayIdx !== displayLayers.length - 1;

              const beginStackDrag = (e: React.PointerEvent<HTMLElement>, immediate: boolean) => {
                if (!onReorderLayer) return;
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                const pointerId = e.pointerId;
                const captureEl = e.currentTarget;
                stackReorderRef.current = {
                  pointerId,
                  layerId: layer.id,
                  fromDisplayIdx: dispIndex,
                  startY: e.clientY,
                  activated: immediate,
                  insertionSlot: dispIndex,
                };
                if (immediate) {
                  setStackDrag({
                    layerId: layer.id,
                    fromDisplayIdx: dispIndex,
                    insertionSlot: dispIndex,
                  });
                }
                try {
                  captureEl.setPointerCapture(pointerId);
                } catch {
                  // ignore
                }
                const computeSlot = (cy: number) => {
                  for (let i = 0; i < displayLayers.length; i++) {
                    const rowEl = stackRowRefs.current[displayLayers[i].id];
                    if (!rowEl) continue;
                    const rect = rowEl.getBoundingClientRect();
                    if (cy < rect.top + rect.height * 0.5) return i;
                  }
                  return displayLayers.length;
                };
                const handleMove = (ev: PointerEvent) => {
                  if (ev.pointerId !== pointerId) return;
                  const drag = stackReorderRef.current;
                  if (!drag) return;
                  if (!drag.activated) {
                    if (Math.abs(ev.clientY - drag.startY) < 6) return;
                    drag.activated = true;
                    suppressStackClickRef.current = true;
                  }
                  if (ev.pointerType === 'touch' && ev.cancelable) ev.preventDefault();
                  const slot = computeSlot(ev.clientY);
                  drag.insertionSlot = slot;
                  setStackDrag({
                    layerId: drag.layerId,
                    fromDisplayIdx: drag.fromDisplayIdx,
                    insertionSlot: slot,
                  });
                };
                const finish = (ev: PointerEvent) => {
                  if (ev.pointerId !== pointerId) return;
                  window.removeEventListener('pointermove', handleMove);
                  window.removeEventListener('pointerup', finish);
                  window.removeEventListener('pointercancel', finish);
                  const drag = stackReorderRef.current;
                  stackReorderRef.current = null;
                  setStackDrag(null);
                  if (drag?.activated) {
                    onReorderLayer(drag.layerId, drag.insertionSlot);
                    window.setTimeout(() => {
                      suppressStackClickRef.current = false;
                    }, 120);
                  }
                };
                window.addEventListener('pointermove', handleMove, { passive: false });
                window.addEventListener('pointerup', finish);
                window.addEventListener('pointercancel', finish);
              };

              return (
                <div
                  key={layer.id}
                  ref={(el) => {
                    stackRowRefs.current[layer.id] = el;
                  }}
                  data-testid={`stack-layer-row-${layer.id}`}
                  className={`relative group rounded-lg border px-1.5 py-1.5 flex items-center gap-1.5 transition-colors ${
                    isDragged
                      ? 'opacity-45 bg-[#1B2A46] border-[#23E2B8]'
                      : isSelected
                        ? 'bg-[#182338] border-[#23E2B8]/70'
                        : 'bg-[#121A2B] border-transparent hover:border-[#23314C]'
                  }`}
                >
                  {showInsertTop && (
                    <div
                      data-testid="stack-reorder-insertion-indicator"
                      aria-hidden="true"
                      className="absolute left-0 right-0 -top-[2px] h-[3px] bg-[#23E2B8] z-30 pointer-events-none"
                    />
                  )}
                  {showInsertBottom && (
                    <div
                      data-testid="stack-reorder-insertion-indicator"
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[2px] h-[3px] bg-[#23E2B8] z-30 pointer-events-none"
                    />
                  )}
                  {onReorderLayer && (
                    <button
                      type="button"
                      data-testid={`stack-row-handle-${layer.id}`}
                      aria-label={`Drag to reorder ${layer.name}`}
                      onPointerDown={(e) => beginStackDrag(e, true)}
                      className="p-0.5 rounded text-[#5E708F] hover:text-[#23E2B8] cursor-grab active:cursor-grabbing touch-none select-none shrink-0"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onPointerDown={(e) => beginStackDrag(e, false)}
                    onClick={(e) => {
                      if (suppressStackClickRef.current) return;
                      onSelectLayer(layer.id, e.shiftKey || e.metaKey || e.ctrlKey);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left touch-none select-none"
                  >
                    <span className="text-[#93A3BD] shrink-0">
                      {layer.type === 'text' ? (
                        <Type className="w-3.5 h-3.5 text-[#23E2B8]" />
                      ) : layer.type === 'shape' ? (
                        <Diamond className="w-3.5 h-3.5 text-[#F59E22]" />
                      ) : layer.type === 'video' ? (
                        <Film className="w-3.5 h-3.5 text-[#A78BFA]" />
                      ) : layer.type === 'audio' ? (
                        <Music className="w-3.5 h-3.5 text-[#34D399]" />
                      ) : layer.type === 'composition' ? (
                        <Layers className="w-3.5 h-3.5 text-[#38BDF8]" />
                      ) : layer.type === 'stickman' ? (
                        <PersonStanding className="w-3.5 h-3.5 text-[#23E2B8]" />
                      ) : (
                        <ImageIcon className="w-3.5 h-3.5 text-[#7DD3FC]" />
                      )}
                    </span>
                    <span className="text-xs font-medium text-[#EEF2F7] truncate">
                      {layer.name}
                    </span>
                    {layer.groupId && (
                      <span
                        title="Grouped layer"
                        className="shrink-0 px-1 py-0.2 rounded bg-[#23E2B8]/15 text-[#23E2B8] font-mono text-[9px]"
                      >
                        GRP
                      </span>
                    )}
                  </button>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onMoveLayerOrder(layer.id, 'up')}
                      disabled={isTop}
                      aria-label={`Bring ${layer.name} forward`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16] disabled:opacity-25"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveLayerOrder(layer.id, 'down')}
                      disabled={isBottom}
                      aria-label={`Send ${layer.name} backward`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16] disabled:opacity-25"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleVisibility(layer.id)}
                      aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16]"
                    >
                      {layer.visible ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 text-[#F59E22]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleLock(layer.id)}
                      aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16]"
                    >
                      {layer.locked ? (
                        <Lock className="w-3.5 h-3.5 text-[#F59E22]" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateLayer(layer.id)}
                      aria-label={`Duplicate ${layer.name}`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#090D16]"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteLayer(layer.id)}
                      aria-label={`Delete ${layer.name}`}
                      className="p-1 rounded text-[#93A3BD] hover:text-[#EF4444] hover:bg-[#090D16]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </aside>
  );
};
