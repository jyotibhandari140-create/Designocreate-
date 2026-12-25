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
  Image as ImageIcon,
  Layers,
  Lock,
  Music,
  PenTool,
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
  onOpenPenTool?: () => void;
  getShortcutLabel?: (shortcutId: string) => string;
  onAddSampleImage: (asset: ProjectAsset) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo?: (file: File) => void;
  onUploadAudio?: (file: File) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onMoveLayerOrder: (layerId: string, direction: 'up' | 'down') => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onChangeBackground: (bg: ProjectBackground) => void;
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
  background,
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
  onOpenPenTool,
  getShortcutLabel,
  onAddSampleImage,
  onUploadImage,
  onUploadVideo,
  onUploadAudio,
  onToggleVisibility,
  onToggleLock,
  onMoveLayerOrder,
  onDuplicateLayer,
  onDeleteLayer,
  onChangeBackground,
}) => {
  const [internalTab, setInternalTab] = useState<'media' | 'layers'>(defaultTab);
  const [search, setSearch] = useState('');
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
      className={`h-full flex flex-col bg-[#0E1422] text-[#EEF2F7] select-none overflow-hidden relative ${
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
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="Search assets, shapes, and tools"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search text, shapes, artwork..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
            />
          </div>
        )}
      </div>

      {isDragOver && tab === 'media' && (
        <div className="pointer-events-none absolute inset-x-3 top-24 z-20 rounded-xl border border-dashed border-[#23E2B8] bg-[#091529]/95 px-3 py-4 text-center text-xs font-medium text-[#23E2B8]">
          Drop image or video to import &amp; add layer
        </div>
      )}

      {tab === 'media' ? (
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
          {/* Quick Layer Creation */}
          {showCreateSection && (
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

          {/* Vector Shapes (Auto-registered modules) */}
          {shapes.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-xs font-semibold text-[#93A3BD]">Vector Shapes</h2>
            <div className="grid grid-cols-3 gap-1.5">
              {shapes.map((mod) => (
                <button
                  key={mod.id}
                  type="button"
                  onClick={() => onAddShape(mod.shape)}
                  title={mod.description}
                  className="h-14 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 flex flex-col items-center justify-center gap-1 text-[11px] text-[#CBD5E1] transition-colors"
                >
                  <span style={{ color: mod.defaultFill }}>{shapeIcon(mod.shape)}</span>
                  <span className="truncate max-w-full px-1">
                    {mod.name.split(' ')[0]}
                  </span>
                </button>
              ))}
            </div>
          </section>
          )}

          {/* Uploaded local images */}
          {uploadedAssets.length > 0 && (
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

          {/* Built-in Offline Sample Artwork */}
          {filteredSamples.length > 0 && (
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

          {q && !showCreateSection && shapes.length === 0 && uploadedAssets.length === 0 && filteredSamples.length === 0 && (
            <div className="py-8 text-center text-xs text-[#93A3BD]">
              No items match &ldquo;{search}&rdquo;.
            </div>
          )}

          {/* Stage Backdrop */}
          <section className="space-y-2.5 pt-2 border-t border-[#23314C]">
            <h2 className="text-xs font-semibold text-[#93A3BD]">Stage Backdrop</h2>
            <div className="grid grid-cols-2 gap-1 p-1 bg-[#090D16] rounded-lg border border-[#23314C]">
              <button
                type="button"
                onClick={() => onChangeBackground({ ...background, type: 'gradient' })}
                className={`h-7 rounded text-[11px] font-medium transition-colors ${
                  background.type === 'gradient'
                    ? 'bg-[#182338] text-[#EEF2F7]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Gradient
              </button>
              <button
                type="button"
                onClick={() => onChangeBackground({ ...background, type: 'solid' })}
                className={`h-7 rounded text-[11px] font-medium transition-colors ${
                  background.type === 'solid'
                    ? 'bg-[#182338] text-[#EEF2F7]'
                    : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                Solid
              </button>
            </div>
            <div className="flex items-center gap-2">
              <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#121A2B] border border-[#23314C] text-[11px] text-[#CBD5E1]">
                <input
                  type="color"
                  value={background.colorA}
                  onChange={(e) => onChangeBackground({ ...background, colorA: e.target.value })}
                  className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                />
                <span>{background.type === 'gradient' ? 'Start' : 'Color'}</span>
              </label>
              {background.type === 'gradient' && (
                <label className="flex-1 flex items-center gap-2 px-2 py-1.5 rounded-lg bg-[#121A2B] border border-[#23314C] text-[11px] text-[#CBD5E1]">
                  <input
                    type="color"
                    value={background.colorB}
                    onChange={(e) => onChangeBackground({ ...background, colorB: e.target.value })}
                    className="w-5 h-5 rounded cursor-pointer bg-transparent border-0 p-0"
                  />
                  <span>End</span>
                </label>
              )}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-2 py-2 space-y-1">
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
              No layers yet. Open Add Media to insert text, shapes, or images.
            </div>
          ) : (
            displayLayers.map((layer, dispIndex) => {
              const isSelected =
                layer.id === selectedLayerId || Boolean(selectedLayerIds?.includes(layer.id));
              const isTop = dispIndex === 0;
              const isBottom = dispIndex === displayLayers.length - 1;
              return (
                <div
                  key={layer.id}
                  className={`group rounded-lg border px-2 py-1.5 flex items-center gap-2 transition-colors ${
                    isSelected
                      ? 'bg-[#182338] border-[#23E2B8]/70'
                      : 'bg-[#121A2B] border-transparent hover:border-[#23314C]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={(e) => onSelectLayer(layer.id, e.shiftKey || e.metaKey || e.ctrlKey)}
                    className="flex-1 min-w-0 flex items-center gap-2 text-left"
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
