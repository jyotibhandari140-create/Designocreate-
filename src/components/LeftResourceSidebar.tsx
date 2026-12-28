import React, { useRef, useState } from 'react';
import {
  Box,
  Camera,
  Check,
  Film,
  FolderOpen,
  Image as ImageIcon,
  Layers,
  Mic,
  Music,
  Palette,
  PersonStanding,
  Plus,
  Search,
  Sparkles,
  Sun,
  Type,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { CAMERA_MOTION_PRESETS, EFFECT_PRESETS } from '../engine/actions';
import type { ApplyCameraMoveOptions } from '../engine/cameraMoves';
import { VISUAL_STYLE_PRESETS } from '../engine/director';
import {
  OBJECT_CATEGORIES,
  filterObjectsCatalog,
  objectSvgToDataUrl,
  type DesignObjectItem,
  type ObjectCategory,
} from '../engine/objectsCatalog';
import { SAMPLE_ASSETS } from '../engine/samples';
import {
  TEXT_FONT_OPTIONS,
  type AudioTrackRole,
  type CameraMoveId,
  type CameraRig,
  type Layer,
  type LayerEffects,
  type LightingAnimatableProperty,
  type LightingConfig,
  type ProjectAsset,
  type ProjectBackground,
  type ShapeKind,
} from '../engine/types';
import { BackgroundControls } from './BackgroundControls';
import { CameraMovesSection } from './CameraMovesSection';
import { LightingPanel } from './LightingPanel';
import { MediaLibraryPanel } from './MediaLibraryPanel';
import { PeoplePanel, type AddCharacterPayload } from './PeoplePanel';
import type { CharacterLibraryEntry } from '../engine/characters';

export type LeftSidebarSectionId =
  | 'style'
  | 'media'
  | 'samples'
  | 'background'
  | 'people'
  | 'objects'
  | 'text'
  | 'audio'
  | 'effects'
  | 'camera'
  | 'lighting'
  | 'layers';

export const ASSET_DND_MIME = 'application/x-designocreate-asset';

export interface DragAssetPayload {
  kind: 'sample-asset' | 'design-object' | 'text-preset' | 'shape';
  assetId?: string;
  objectId?: string;
  shapeKind?: ShapeKind;
  textPreset?: { label: string; fontSize: number; fontFamily?: string; color?: string };
}

interface LeftResourceSidebarProps {
  activeSection: LeftSidebarSectionId | null;
  drawerWidth: number;
  onSelectSection: (section: LeftSidebarSectionId | null) => void;
  layers: Layer[];
  assets: ProjectAsset[];
  background: ProjectBackground;
  lighting: LightingConfig | undefined;
  camera: CameraRig;
  duration: number;
  currentTime: number;
  selectedLayerId: string | null;
  selectedLayerIds: string[];
  selectedLayer: Layer | null;
  onApplyVisualStyle: (styleId: string) => void;
  onSelectLayer: (layerId: string, multi?: boolean) => void;
  onAddText: (preset?: { text?: string; fontSize?: number; fontFamily?: string; color?: string }) => void;
  onAddShape: (shape: ShapeKind) => void;
  onAddDesignObject: (item: DesignObjectItem) => void;
  onOpenPenTool: () => void;
  onAddSampleImage: (asset: ProjectAsset) => void;
  onUploadImage: (file: File) => void;
  onUploadVideo: (file: File) => void;
  onUploadAudio: (file: File, role?: AudioTrackRole) => void;
  onToggleVisibility: (layerId: string) => void;
  onToggleLock: (layerId: string) => void;
  onMoveLayerOrder: (layerId: string, dir: 'up' | 'down') => void;
  onReorderLayer: (layerId: string, targetSlot: number) => void;
  onDuplicateLayer: (layerId: string) => void;
  onDeleteLayer: (layerId: string) => void;
  onGroupSelected: () => void;
  onUngroupSelected: () => void;
  onChangeBackground: (bg: ProjectBackground, commit?: boolean) => void;
  onUploadBackgroundImage: (file: File) => void;
  onStartCreateSketch: () => void;
  onAddBlankStickman: () => void;
  onAddCharacterToShot: (payload: AddCharacterPayload) => void;
  onAttachCharacterFiles: (files: File[], targetEntry?: CharacterLibraryEntry) => void;
  sharedCharacterAssets?: readonly ProjectAsset[];
  characterLibraryError?: string | null;
  onImportCharacterJson?: (file: File) => void;
  onEditStickmanLayerJoints: (layerId: string) => void;
  onApplyEffectPreset: (effects: Partial<LayerEffects>) => void;
  onApplyCameraMove: (moveId: CameraMoveId, options?: ApplyCameraMoveOptions) => void;
  onApplyCameraPreset: (presetId: string) => void;
  onUpdateLighting: (patch: Partial<LightingConfig>, commit?: boolean) => void;
  onSetLightingKfValue: (prop: LightingAnimatableProperty, value: number, commit?: boolean) => void;
  onToggleLightingKeyframe: (prop: LightingAnimatableProperty) => void;
  onOpenSoundScript: () => void;
}

const RAIL_ITEMS: { id: LeftSidebarSectionId; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'style', label: 'Style', icon: Wand2 },
  { id: 'media', label: 'Media', icon: Plus },
  { id: 'samples', label: 'Samples', icon: Film },
  { id: 'background', label: 'Background', icon: Palette },
  { id: 'people', label: 'People', icon: PersonStanding },
  { id: 'objects', label: 'Objects', icon: Box },
  { id: 'text', label: 'Text', icon: Type },
  { id: 'audio', label: 'Audio', icon: Music },
  { id: 'effects', label: 'Effects', icon: Sparkles },
  { id: 'camera', label: 'Camera', icon: Camera },
  { id: 'lighting', label: 'Lighting', icon: Sun },
  { id: 'layers', label: 'Layers', icon: Layers },
];

export const LeftResourceSidebar: React.FC<LeftResourceSidebarProps> = ({
  activeSection,
  drawerWidth,
  onSelectSection,
  layers,
  assets,
  background,
  lighting,
  camera,
  duration,
  currentTime,
  selectedLayerId,
  selectedLayerIds,
  selectedLayer,
  onApplyVisualStyle,
  onSelectLayer,
  onAddText,
  onAddShape,
  onAddDesignObject,
  onOpenPenTool,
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
  onGroupSelected,
  onUngroupSelected,
  onChangeBackground,
  onUploadBackgroundImage,
  onStartCreateSketch,
  onAddBlankStickman,
  onAddCharacterToShot,
  onAttachCharacterFiles,
  sharedCharacterAssets,
  characterLibraryError,
  onImportCharacterJson,
  onEditStickmanLayerJoints,
  onApplyEffectPreset,
  onApplyCameraMove,
  onApplyCameraPreset,
  onUpdateLighting,
  onSetLightingKfValue,
  onToggleLightingKeyframe,
  onOpenSoundScript,
}) => {
  const [objectCategory, setObjectCategory] = useState<ObjectCategory>('all');
  const [objectSearch, setObjectSearch] = useState('');
  const [activeStyleId, setActiveStyleId] = useState<string>('style-teal-noir');
  const [audioImportRole, setAudioImportRole] = useState<AudioTrackRole>('voice');
  const mediaFilesInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const audioUploadRef = useRef<HTMLInputElement>(null);

  const importManyFiles = (files: FileList | null) => {
    if (!files) return;
    Array.from(files).forEach((f) => {
      if (f.type.startsWith('video/') || /\.(mp4|webm|mov|m4v|ogv)$/i.test(f.name)) {
        onUploadVideo(f);
      } else if (f.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(f.name)) {
        onUploadAudio(f, 'voice');
      } else if (f.type.startsWith('image/') || /\.(png|jpe?g|webp|svg|gif)$/i.test(f.name)) {
        onUploadImage(f);
      }
    });
  };

  const setDragPayload = (e: React.DragEvent, payload: DragAssetPayload) => {
    e.dataTransfer.setData(ASSET_DND_MIME, JSON.stringify(payload));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const uploadedMedia = assets.filter((a) => a.source === 'upload');
  const filteredObjects = filterObjectsCatalog(objectSearch, objectCategory, 'default', []);

  return (
    <>
      <aside
        aria-label="Primary editor sidebar"
        data-testid="primary-editor-rail"
        className="hidden md:flex w-[74px] h-full min-h-0 shrink-0 bg-[#0B101C] border-r border-[#23314C] flex-col items-center py-2 pb-3 gap-1 overflow-y-auto overflow-x-hidden dc-rail-scroll z-20"
      >
        {RAIL_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`sidebar-${item.id}-btn`}
              aria-label={item.label}
              aria-pressed={active}
              onClick={() => onSelectSection(active ? null : item.id)}
              className={`shrink-0 w-[64px] py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active
                  ? 'bg-[#182338] text-[#23E2B8] border border-[#23E2B8]/50'
                  : 'text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#141E33] border border-transparent'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[9.5px] font-medium leading-tight">{item.label}</span>
            </button>
          );
        })}
      </aside>

      {activeSection !== null && (
        <div
          style={{ width: `${drawerWidth}px` }}
          className="hidden md:flex h-full min-h-0 shrink-0 border-r border-[#23314C] bg-[#0E1422] flex-col overflow-hidden z-10"
        >
          {activeSection === 'media' || activeSection === 'layers' ? (
            <div className="flex-1 min-h-0 flex flex-col">
              {activeSection === 'media' && (
                <div className="px-3 pt-2.5 pb-2 border-b border-[#1E2B44] bg-[#0B101C] space-y-2 shrink-0">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      data-testid="sidebar-import-files-btn"
                      onClick={() => mediaFilesInputRef.current?.click()}
                      className="h-8 px-2 rounded-lg bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-[11px] font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#23E2B8]" />
                      <span>Import Media</span>
                    </button>
                    <button
                      type="button"
                      data-testid="sidebar-import-folder-btn"
                      onClick={() => folderInputRef.current?.click()}
                      className="h-8 px-2 rounded-lg bg-[#182338] hover:bg-[#1F2D47] border border-[#23314C] text-[11px] font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5"
                    >
                      <FolderOpen className="w-3.5 h-3.5 text-[#F59E22]" />
                      <span>Import Folder</span>
                    </button>
                  </div>
                  <input
                    ref={mediaFilesInputRef}
                    type="file"
                    multiple
                    accept="image/*,video/*,audio/*,.mp4,.webm,.mov,.mp3,.wav,.ogg,.m4a"
                    onChange={(e) => {
                      importManyFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  <input
                    ref={folderInputRef}
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    onChange={(e) => {
                      importManyFiles(e.target.files);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                  {uploadedMedia.length > 0 && (
                    <div className="text-[10px] text-[#93A3BD] flex items-center justify-between">
                      <span>Drag any thumbnail onto Stage or Timeline</span>
                      <span className="font-mono text-[#23E2B8]">{uploadedMedia.length}</span>
                    </div>
                  )}
                </div>
              )}
              <div className="flex-1 min-h-0 overflow-hidden">
                <MediaLibraryPanel
                  activeTab={activeSection === 'layers' ? 'layers' : 'media'}
                  onChangeTab={(next) => onSelectSection(next)}
                  onClose={() => onSelectSection(null)}
                  layers={layers}
                  assets={assets}
                  background={background}
                  selectedLayerId={selectedLayerId}
                  selectedLayerIds={selectedLayerIds}
                  onSelectLayer={onSelectLayer}
                  onGroupSelected={onGroupSelected}
                  onUngroupSelected={onUngroupSelected}
                  onAddText={() => onAddText()}
                  onAddShape={onAddShape}
                  onAddDesignObject={onAddDesignObject}
                  onOpenPenTool={onOpenPenTool}
                  onAddSampleImage={onAddSampleImage}
                  onUploadImage={onUploadImage}
                  onUploadVideo={onUploadVideo}
                  onUploadAudio={(f) => onUploadAudio(f, 'voice')}
                  onToggleVisibility={onToggleVisibility}
                  onToggleLock={onToggleLock}
                  onMoveLayerOrder={onMoveLayerOrder}
                  onReorderLayer={onReorderLayer}
                  onDuplicateLayer={onDuplicateLayer}
                  onDeleteLayer={onDeleteLayer}
                />
              </div>
            </div>
          ) : activeSection === 'style' ? (
            <DrawerShell title="Style & Mood" icon={Wand2} onClose={() => onSelectSection(null)}>
              <p className="text-[11px] text-[#93A3BD] leading-relaxed">
                Apply a cohesive studio palette updating Backdrop, Lighting Rig, and World Atmospheric Depth together.
              </p>
              <div className="space-y-2.5">
                {VISUAL_STYLE_PRESETS.map((preset) => {
                  const selected = activeStyleId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`style-preset-${preset.id}`}
                      onClick={() => {
                        setActiveStyleId(preset.id);
                        onApplyVisualStyle(preset.id);
                      }}
                      className={`w-full p-3 rounded-xl border text-left transition-all ${
                        selected
                          ? 'bg-[#152338] border-[#23E2B8]'
                          : 'bg-[#101829] border-[#23314C] hover:border-[#23E2B8]/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                            style={{ backgroundColor: preset.badgeColor }}
                          />
                          <span className="text-xs font-bold text-[#EEF2F7]">{preset.name}</span>
                        </div>
                        {selected && <Check className="w-3.5 h-3.5 text-[#23E2B8]" />}
                      </div>
                      <p className="text-[11px] text-[#93A3BD] mt-1 leading-snug">
                        {preset.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </DrawerShell>
          ) : activeSection === 'samples' ? (
            <DrawerShell title="Sample Assets" icon={Film} onClose={() => onSelectSection(null)}>
              <p className="text-[11px] text-[#93A3BD]">
                Click to add or drag any sample card onto the Preview Stage or Timeline.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {SAMPLE_ASSETS.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    draggable
                    onDragStart={(e) => setDragPayload(e, { kind: 'sample-asset', assetId: asset.id })}
                    onClick={() => onAddSampleImage(asset)}
                    className="group rounded-xl overflow-hidden bg-[#101829] border border-[#23314C] hover:border-[#23E2B8] text-left transition-colors"
                  >
                    <div className="aspect-[4/3] bg-[#090D16] overflow-hidden">
                      <img
                        src={asset.src}
                        alt={asset.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform pointer-events-none"
                      />
                    </div>
                    <div className="px-2 py-1.5 text-[11px] font-medium text-[#CBD5E1] truncate">
                      {asset.name}
                    </div>
                  </button>
                ))}
              </div>
            </DrawerShell>
          ) : activeSection === 'background' ? (
            <DrawerShell title="Background" icon={Palette} onClose={() => onSelectSection(null)}>
              <BackgroundControls
                background={background}
                assets={assets}
                onChange={onChangeBackground}
                onUploadBackgroundImage={onUploadBackgroundImage}
              />
            </DrawerShell>
          ) : activeSection === 'people' ? (
            <PeoplePanel
              stickmanLayers={layers.filter((l): l is Extract<Layer, { type: 'stickman' }> => l.type === 'stickman')}
              assets={assets}
              sharedAssets={sharedCharacterAssets}
              loadingError={characterLibraryError}
              selectedLayerId={selectedLayerId}
              onClose={() => onSelectSection(null)}
              onStartCreateSketch={onStartCreateSketch}
              onAddBlankStickman={onAddBlankStickman}
              onAddCharacterToShot={onAddCharacterToShot}
              onAttachCharacterFiles={onAttachCharacterFiles}
              onImportCharacterJson={onImportCharacterJson}
              onSelectLayer={(id) => onSelectLayer(id)}
              onEditLayerJoints={onEditStickmanLayerJoints}
            />
          ) : activeSection === 'objects' ? (
            <DrawerShell title="Objects & Shapes" icon={Box} onClose={() => onSelectSection(null)}>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  placeholder="Search shapes & 2.5D objects..."
                  value={objectSearch}
                  onChange={(e) => setObjectSearch(e.target.value)}
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                />
              </div>
              <div className="flex flex-wrap gap-1">
                {OBJECT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setObjectCategory(cat.id)}
                    className={`h-6 px-2 rounded text-[10px] font-medium border ${
                      objectCategory === cat.id
                        ? 'bg-[#182338] border-[#23E2B8]/70 text-[#23E2B8]'
                        : 'bg-[#101829] border-[#23314C] text-[#93A3BD]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {filteredObjects.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    draggable
                    onDragStart={(e) => setDragPayload(e, { kind: 'design-object', objectId: item.id })}
                    onClick={() => onAddDesignObject(item)}
                    className="h-20 rounded-lg bg-[#101829] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8] p-1.5 flex flex-col items-center justify-center gap-1 transition-colors"
                  >
                    <img
                      src={objectSvgToDataUrl(item.svg)}
                      alt={item.name}
                      className="w-9 h-9 object-contain pointer-events-none"
                    />
                    <span className="text-[10px] text-[#CBD5E1] truncate max-w-full">{item.name}</span>
                  </button>
                ))}
              </div>
            </DrawerShell>
          ) : activeSection === 'text' ? (
            <DrawerShell title="Typography & Titles" icon={Type} onClose={() => onSelectSection(null)}>
              <button
                type="button"
                onClick={() => onAddText()}
                className="w-full h-9 rounded-lg bg-[#23E2B8] hover:bg-[#49EBCA] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Add Headline Layer</span>
              </button>
              <div className="space-y-2">
                {TEXT_FONT_OPTIONS.slice(0, 6).map((fontOpt, i) => {
                  const preset = {
                    text: i === 0 ? 'BIG CINEMA TITLE' : i === 1 ? 'Modern Subheadline' : `${fontOpt.label} Callout`,
                    fontSize: i === 0 ? 96 : i === 1 ? 64 : 74,
                    fontFamily: fontOpt.id,
                    color: i % 2 === 0 ? '#FFFFFF' : '#23E2B8',
                  };
                  return (
                    <button
                      key={fontOpt.id}
                      type="button"
                      draggable
                      onDragStart={(e) =>
                        setDragPayload(e, {
                          kind: 'text-preset',
                          textPreset: { label: preset.text, fontSize: preset.fontSize, fontFamily: fontOpt.id, color: preset.color },
                        })
                      }
                      onClick={() => onAddText(preset)}
                      className="w-full p-2.5 rounded-xl bg-[#101829] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8] text-left transition-colors"
                    >
                      <div className="text-xs font-bold" style={{ color: preset.color }}>
                        {preset.text}
                      </div>
                      <div className="text-[10px] text-[#93A3BD] mt-0.5">
                        {fontOpt.label} · {preset.fontSize}px
                      </div>
                    </button>
                  );
                })}
              </div>
            </DrawerShell>
          ) : activeSection === 'audio' ? (
            <DrawerShell title="Audio Library & Import" icon={Music} onClose={() => onSelectSection(null)}>
              <input
                ref={audioUploadRef}
                type="file"
                accept="audio/*,.mp3,.wav,.ogg,.m4a"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onUploadAudio(f, audioImportRole);
                  e.target.value = '';
                }}
                className="hidden"
              />
              <div className="grid grid-cols-3 gap-1.5">
                {(['voice', 'music', 'sfx'] as AudioTrackRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setAudioImportRole(r);
                      audioUploadRef.current?.click();
                    }}
                    className="h-16 rounded-xl bg-[#101829] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8] flex flex-col items-center justify-center gap-1 text-[10px] font-semibold uppercase text-[#EEF2F7]"
                  >
                    {r === 'voice' ? <Mic className="w-4 h-4 text-[#23E2B8]" /> : <Music className="w-4 h-4 text-[#38BDF8]" />}
                    <span>+ {r}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={onOpenSoundScript}
                className="w-full h-9 rounded-lg bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] border border-[#23E2B8]/40 text-xs font-semibold transition-colors"
              >
                Open Full Sound &amp; Script Mixer
              </button>
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-[#93A3BD] block">
                  Project Audio Assets ({assets.filter((a) => a.mimeType.startsWith('audio/')).length})
                </span>
                {assets
                  .filter((a) => a.mimeType.startsWith('audio/'))
                  .map((a) => (
                    <button
                      key={a.id}
                      type="button"
                      draggable
                      onDragStart={(e) => setDragPayload(e, { kind: 'sample-asset', assetId: a.id })}
                      onClick={() => onAddSampleImage(a)}
                      className="w-full p-2 rounded-lg bg-[#101829] border border-[#23314C] hover:border-[#23E2B8] flex items-center justify-between text-xs"
                    >
                      <span className="truncate text-[#EEF2F7]">{a.name}</span>
                      <span className="font-mono text-[10px] text-[#23E2B8]">+ Track</span>
                    </button>
                  ))}
              </div>
            </DrawerShell>
          ) : activeSection === 'effects' ? (
            <DrawerShell title="Visual Effects" icon={Sparkles} onClose={() => onSelectSection(null)}>
              <p className="text-[11px] text-[#93A3BD]">
                {selectedLayer
                  ? `Apply look preset to "${selectedLayer.name}":`
                  : 'Select a visual layer on stage or timeline first.'}
              </p>
              <div className="grid grid-cols-2 gap-2">
                {EFFECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={!selectedLayer || selectedLayer.type === 'audio'}
                    onClick={() => onApplyEffectPreset(preset.effects)}
                    className="h-12 px-2.5 rounded-xl bg-[#101829] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8] text-xs font-semibold text-[#EEF2F7] disabled:opacity-40 transition-colors"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </DrawerShell>
          ) : activeSection === 'camera' ? (
            <DrawerShell title="Camera Directing" icon={Camera} onClose={() => onSelectSection(null)}>
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-[#93A3BD] block">
                  Motion Presets
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {CAMERA_MOTION_PRESETS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onApplyCameraPreset(preset.id)}
                      className="h-8 px-2 rounded-lg bg-[#101829] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8] text-[11px] font-medium text-[#EEF2F7] truncate"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
              <CameraMovesSection
                camera={camera}
                duration={duration}
                onApplyCameraMove={onApplyCameraMove}
              />
            </DrawerShell>
          ) : (
            <DrawerShell title="Stage Lighting" icon={Sun} onClose={() => onSelectSection(null)}>
              <LightingPanel
                lighting={lighting}
                currentTime={currentTime}
                onUpdateLighting={onUpdateLighting}
                onSetLightingKfValue={onSetLightingKfValue}
                onToggleLightingKeyframe={onToggleLightingKeyframe}
              />
            </DrawerShell>
          )}
        </div>
      )}
    </>
  );
};

const DrawerShell: React.FC<{
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  onClose: () => void;
  children: React.ReactNode;
}> = ({ title, icon: Icon, onClose, children }) => (
  <aside
    aria-label={title}
    className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
  >
    <div className="px-3 py-2.5 border-b border-[#23314C] shrink-0 flex items-center justify-between">
      <div className="flex items-center gap-2 min-w-0">
        <Icon className="w-4 h-4 text-[#23E2B8] shrink-0" />
        <h2 className="text-xs font-semibold text-[#EEF2F7] truncate">{title}</h2>
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label={`Close ${title} panel`}
        className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
    <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll px-3 py-3 pb-6 space-y-3">
      {children}
    </div>
  </aside>
);
