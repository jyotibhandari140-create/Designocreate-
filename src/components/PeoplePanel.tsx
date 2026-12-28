import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Columns2,
  Image as ImageIcon,
  Info,
  PersonStanding,
  Plus,
  ScanFace,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  CHARACTER_LIBRARY,
  filterCharacters,
  findMatchingCharacterAsset,
  mergeCharacterAssets,
  resolveCharacterDefaultPath,
  type CharacterLibraryEntry,
} from '../engine/characters';
import type { ProjectAsset, StickmanLayer } from '../engine/types';
import { POSE_DETECTION_INFO } from '../services/poseDetection';

export type PeoplePanelTab = 'character' | 'sketch';

export interface AddCharacterPayload {
  entry: CharacterLibraryEntry;
  src: string;
  width: number;
  height: number;
  assetId?: string;
}

interface PeoplePanelProps {
  stickmanLayers: StickmanLayer[];
  assets?: readonly ProjectAsset[];
  sharedAssets?: readonly ProjectAsset[];
  loadingError?: string | null;
  selectedLayerId: string | null;
  onClose?: () => void;
  onStartCreateSketch: (photo?: {
    name: string;
    src: string;
    width: number;
    height: number;
  }) => void;
  onAddBlankStickman: () => void;
  onAddCharacterToShot?: (payload: AddCharacterPayload) => void;
  onAttachCharacterFiles?: (files: File[], targetEntry?: CharacterLibraryEntry) => void;
  onImportCharacterJson?: (file: File) => void;
  onSelectLayer: (layerId: string) => void;
  onEditLayerJoints: (layerId: string) => void;
  hideHeader?: boolean;
}

export const PeoplePanel: React.FC<PeoplePanelProps> = ({
  stickmanLayers,
  assets = [],
  sharedAssets = [],
  loadingError = null,
  selectedLayerId,
  onClose,
  onStartCreateSketch,
  onAddBlankStickman,
  onAddCharacterToShot,
  onAttachCharacterFiles,
  onImportCharacterJson,
  onSelectLayer,
  onEditLayerJoints,
  hideHeader = false,
}) => {
  const [activeTab, setActiveTab] = useState<PeoplePanelTab>('character');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCharId, setSelectedCharId] = useState<string>(CHARACTER_LIBRARY[0].id);
  const [staticAvailable, setStaticAvailable] = useState<Record<string, boolean>>({});
  const [staticDims, setStaticDims] = useState<Record<string, { w: number; h: number }>>({});
  const [attachTarget, setAttachTarget] = useState<CharacterLibraryEntry | null>(null);

  const sketchFileInputRef = useRef<HTMLInputElement>(null);
  const charImportInputRef = useRef<HTMLInputElement>(null);
  const singleAttachInputRef = useRef<HTMLInputElement>(null);
  const jsonImportInputRef = useRef<HTMLInputElement>(null);

  const combinedAssets = useMemo(
    () => mergeCharacterAssets(sharedAssets, assets, { preferIncoming: true }),
    [sharedAssets, assets],
  );

  const filteredCharacters = useMemo(
    () => filterCharacters(CHARACTER_LIBRARY, searchQuery),
    [searchQuery],
  );

  const resolveCharacter = (entry: CharacterLibraryEntry) => {
    const projectAsset = findMatchingCharacterAsset(entry, assets);
    if (projectAsset) {
      return {
        available: true,
        sourceType: 'uploaded' as const,
        src: projectAsset.src,
        width: projectAsset.width || 600,
        height: projectAsset.height || 800,
        assetId: projectAsset.id,
      };
    }
    const libraryAsset = findMatchingCharacterAsset(entry, combinedAssets);
    if (libraryAsset) {
      return {
        available: true,
        sourceType: 'library' as const,
        src: libraryAsset.src,
        width: libraryAsset.width || 600,
        height: libraryAsset.height || 800,
        assetId: libraryAsset.id,
      };
    }
    const status = staticAvailable[entry.id];
    const dims = staticDims[entry.id];
    return {
      available: status === true,
      sourceType: status === true ? ('static' as const) : ('missing' as const),
      src: resolveCharacterDefaultPath(entry),
      width: dims?.w || 600,
      height: dims?.h || 800,
      assetId: undefined,
    };
  };

  const selectedEntry =
    CHARACTER_LIBRARY.find((c) => c.id === selectedCharId) ?? CHARACTER_LIBRARY[0];
  const selectedResolved = resolveCharacter(selectedEntry);

  const availableCount = CHARACTER_LIBRARY.filter((e) => resolveCharacter(e).available).length;

  const handleSketchFilePick = (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || '');
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        onStartCreateSketch({
          name: file.name.replace(/\.[^.]+$/, '') || 'Person Photo',
          src,
          width: img.naturalWidth || 800,
          height: img.naturalHeight || 1000,
        });
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  const triggerSingleAttach = (entry: CharacterLibraryEntry) => {
    setAttachTarget(entry);
    singleAttachInputRef.current?.click();
  };

  const handleAddEntry = (entry: CharacterLibraryEntry) => {
    const info = resolveCharacter(entry);
    if (!info.available || !onAddCharacterToShot) return;
    onAddCharacterToShot({
      entry,
      src: info.src,
      width: info.width,
      height: info.height,
      assetId: info.assetId,
    });
  };

  return (
    <div
      data-testid="people-panel"
      className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
    >
      {/* Header */}
      {!hideHeader && (
        <div className="h-11 px-3 border-b border-[#23314C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <PersonStanding className="w-4 h-4 text-[#23E2B8] shrink-0" />
            <span className="text-xs font-bold tracking-wide truncate">People</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close People panel"
              className="w-7 h-7 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* EXACTLY TWO TABS: Character | Create Person Sketch */}
      <div className="px-2.5 pt-2.5 pb-2 border-b border-[#23314C] shrink-0">
        <div
          role="tablist"
          aria-label="People panel tabs"
          className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border border-[#23314C] bg-[#090D16]"
        >
          <button
            type="button"
            role="tab"
            data-testid="people-tab-character"
            aria-selected={activeTab === 'character'}
            onClick={() => setActiveTab('character')}
            className={`min-h-[34px] py-1 px-1.5 rounded-md text-[10.5px] leading-tight font-semibold inline-flex items-center justify-center gap-1 transition-colors text-center ${
              activeTab === 'character'
                ? 'bg-[#182338] text-[#23E2B8] shadow-sm'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5 shrink-0" />
            <span>Character</span>
          </button>
          <button
            type="button"
            role="tab"
            data-testid="people-tab-sketch"
            aria-selected={activeTab === 'sketch'}
            onClick={() => setActiveTab('sketch')}
            className={`min-h-[34px] py-1 px-1.5 rounded-md text-[10.5px] leading-tight font-semibold inline-flex items-center justify-center gap-1 transition-colors text-center ${
              activeTab === 'sketch'
                ? 'bg-[#182338] text-[#23E2B8] shadow-sm'
                : 'text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            <ScanFace className="w-3.5 h-3.5 shrink-0" />
            <span>Create Person Sketch</span>
          </button>
        </div>
      </div>

      {/* Hidden inputs for importing real character image files */}
      <input
        ref={charImportInputRef}
        data-testid="character-import-input"
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files ? Array.from(e.target.files) : [];
          if (files.length > 0 && onAttachCharacterFiles) {
            onAttachCharacterFiles(files);
          }
          e.target.value = '';
        }}
      />
      <input
        ref={singleAttachInputRef}
        data-testid="character-attach-single-input"
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && attachTarget && onAttachCharacterFiles) {
            onAttachCharacterFiles([file], attachTarget);
          }
          setAttachTarget(null);
          e.target.value = '';
        }}
      />
      <input
        ref={jsonImportInputRef}
        data-testid="character-import-json-input"
        type="file"
        accept=".json,application/json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && onImportCharacterJson) {
            onImportCharacterJson(file);
          }
          e.target.value = '';
        }}
      />

      {/* TAB 1: Character Library + Editable 2D Rigs */}
      {activeTab === 'character' && (
        <div
          role="tabpanel"
          data-testid="people-panel-character-tab"
          className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-3 pb-6 space-y-3.5"
        >
          {/* Search + Import Real Files */}
          <div className="space-y-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                data-testid="character-search-input"
                aria-label="Search characters"
                placeholder="Search 18 characters or filename…"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-[11px] text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
              />
            </div>

            <div className="flex items-center justify-between gap-2 text-[10px] flex-wrap">
              <span className="text-[#93A3BD]">
                <span className="font-semibold text-[#EEF2F7]">{availableCount}</span> /{' '}
                {CHARACTER_LIBRARY.length} 2D images loaded
              </span>
              <div className="flex items-center gap-1">
                {onAttachCharacterFiles && (
                  <button
                    type="button"
                    data-testid="character-import-files-btn"
                    onClick={() => charImportInputRef.current?.click()}
                    className="h-6 px-2 rounded border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#23E2B8] font-semibold inline-flex items-center gap-1"
                  >
                    <Upload className="w-3 h-3" />
                    Import JPGs
                  </button>
                )}
                {onImportCharacterJson && (
                  <button
                    type="button"
                    data-testid="character-import-json-btn"
                    onClick={() => jsonImportInputRef.current?.click()}
                    title="Optional: import a character pack or project JSON backup"
                    className="h-6 px-2 rounded border border-[#23314C] bg-[#0E1422] hover:bg-[#182338] text-[#93A3BD] hover:text-[#EEF2F7] font-medium inline-flex items-center gap-1"
                  >
                    JSON
                  </button>
                )}
              </div>
            </div>

            {loadingError && (
              <div
                role="alert"
                data-testid="people-error-banner"
                className="rounded-lg border border-[#F59E22]/50 bg-[#F59E22]/10 px-2.5 py-2 text-[10px] text-[#FDE68A] flex items-start gap-1.5 leading-snug"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-[#F59E22] shrink-0 mt-0.5" />
                <span>{loadingError}</span>
              </div>
            )}
          </div>

          {/* Selected Character Preview Card */}
          <section
            data-testid="character-preview-card"
            className="rounded-xl border border-[#23314C] bg-[#0B101C] p-2.5 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <div className="w-16 h-20 rounded-lg border border-[#1E2B44] bg-[#060910] overflow-hidden shrink-0 flex items-center justify-center">
                {selectedResolved.available ? (
                  <img
                    src={selectedResolved.src}
                    alt={selectedEntry.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center text-[#64748B] px-1 text-center">
                    <AlertTriangle className="w-4 h-4 text-[#F59E22] mb-1" />
                    <span className="text-[8px] font-medium leading-tight">No file</span>
                  </div>
                )}
              </div>

              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <div className="text-xs font-bold text-[#EEF2F7] truncate">
                    {selectedEntry.name}
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-[#182338] border border-[#23314C] text-[9px] font-semibold text-[#93A3BD] whitespace-nowrap shrink-0">
                    2D Image
                  </span>
                </div>
                <div className="text-[10px] font-mono text-[#64748B] truncate">
                  {selectedEntry.filename}
                </div>
                <div className="text-[10px] text-[#93A3BD] leading-snug">
                  {selectedResolved.available
                    ? 'Flat 2D image layer — saved locally across all projects.'
                    : 'No local image stored for this character yet. Upload an image file to save it across all projects.'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {selectedResolved.available ? (
                <button
                  type="button"
                  data-testid="character-preview-add-btn"
                  disabled={!onAddCharacterToShot}
                  onClick={() => handleAddEntry(selectedEntry)}
                  className="flex-1 h-8 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] disabled:opacity-40 text-[#090D16] text-[11px] font-bold inline-flex items-center justify-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                  Add to Shot
                </button>
              ) : (
                <button
                  type="button"
                  data-testid="character-preview-attach-btn"
                  disabled={!onAttachCharacterFiles}
                  onClick={() => triggerSingleAttach(selectedEntry)}
                  className="flex-1 h-8 rounded-lg border border-[#F59E22]/50 bg-[#F59E22]/15 hover:bg-[#F59E22]/25 text-[#FDE68A] text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Attach {selectedEntry.name} JPG
                </button>
              )}
              {selectedResolved.available && onAttachCharacterFiles && (
                <button
                  type="button"
                  onClick={() => triggerSingleAttach(selectedEntry)}
                  className="h-8 px-2.5 rounded-lg border border-[#23314C] bg-[#141E33] hover:bg-[#1C2A45] text-[#CBD5E1] text-[10px] font-medium"
                  title="Replace image file"
                >
                  Replace
                </button>
              )}
            </div>
          </section>

          {/* Searchable 18-Character Thumbnail Grid */}
          <section className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#93A3BD]">
                Character Library ({filteredCharacters.length})
              </span>
              <span className="text-[9px] text-[#64748B]">2D Image Assets</span>
            </div>

            {filteredCharacters.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#23314C] p-4 text-center text-[11px] text-[#64748B]">
                No characters match &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              <div
                data-testid="character-grid"
                className="grid grid-cols-2 gap-1.5"
              >
                {filteredCharacters.map((entry) => {
                  const info = resolveCharacter(entry);
                  const isSelected = selectedEntry.id === entry.id;
                  const probeStatic = info.sourceType === 'missing' && staticAvailable[entry.id] === undefined;
                  return (
                    <div
                      key={entry.id}
                      data-testid={`character-card-${entry.id}`}
                      className={`rounded-lg border overflow-hidden transition-colors ${
                        isSelected
                          ? 'border-[#23E2B8] bg-[#132531]'
                          : 'border-[#1E2B44] bg-[#0B101C] hover:border-[#334155]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedCharId(entry.id)}
                        className="w-full text-left block"
                      >
                        <div className="relative h-20 bg-[#060910] flex items-center justify-center overflow-hidden border-b border-[#1E2B44]">
                          {info.sourceType === 'uploaded' || info.sourceType === 'library' || info.sourceType === 'static' ? (
                            <img
                              src={info.src}
                              alt={entry.name}
                              className="w-full h-full object-contain p-1"
                            />
                          ) : (
                            <>
                              {probeStatic && (
                                <img
                                  src={resolveCharacterDefaultPath(entry)}
                                  alt=""
                                  aria-hidden="true"
                                  className="hidden"
                                  onLoad={(e) => {
                                    const el = e.currentTarget;
                                    setStaticAvailable((prev) =>
                                      prev[entry.id] === true ? prev : { ...prev, [entry.id]: true },
                                    );
                                    setStaticDims((prev) => ({
                                      ...prev,
                                      [entry.id]: {
                                        w: el.naturalWidth || 600,
                                        h: el.naturalHeight || 800,
                                      },
                                    }));
                                  }}
                                  onError={() => {
                                    setStaticAvailable((prev) =>
                                      prev[entry.id] === false ? prev : { ...prev, [entry.id]: false },
                                    );
                                  }}
                                />
                              )}
                              <div className="flex flex-col items-center justify-center px-1.5 text-center gap-0.5">
                                <ImageIcon className="w-4 h-4 text-[#475569]" />
                                <span className="text-[9px] text-[#64748B] font-medium">
                                  Missing JPG
                                </span>
                              </div>
                            </>
                          )}
                          <span
                            className={`absolute top-1 right-1 px-1 py-0.5 rounded text-[8px] font-bold uppercase ${
                              info.available
                                ? 'bg-[#090D16]/80 text-[#23E2B8] border border-[#23E2B8]/35'
                                : 'bg-[#090D16]/85 text-[#F59E22] border border-[#F59E22]/30'
                            }`}
                          >
                            2D
                          </span>
                        </div>

                        <div className="px-2 py-1.5 space-y-0.5">
                          <div className="text-[11px] font-semibold text-[#EEF2F7] truncate">
                            {entry.name}
                          </div>
                          <div className="text-[9px] font-mono text-[#64748B] truncate">
                            {entry.filename}
                          </div>
                        </div>
                      </button>

                      <div className="px-1.5 pb-1.5">
                        {info.available ? (
                          <button
                            type="button"
                            data-testid={`character-add-${entry.id}`}
                            disabled={!onAddCharacterToShot}
                            onClick={() => handleAddEntry(entry)}
                            className="w-full h-6 rounded bg-[#182338] hover:bg-[#23E2B8] hover:text-[#090D16] text-[#23E2B8] text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors"
                          >
                            <Plus className="w-3 h-3" />
                            Add to Shot
                          </button>
                        ) : (
                          <button
                            type="button"
                            data-testid={`character-attach-${entry.id}`}
                            disabled={!onAttachCharacterFiles}
                            onClick={() => triggerSingleAttach(entry)}
                            className="w-full h-6 rounded border border-[#23314C] bg-[#0E1422] hover:border-[#F59E22]/60 text-[#CBD5E1] text-[9px] font-semibold inline-flex items-center justify-center gap-1 transition-colors"
                          >
                            <Upload className="w-2.5 h-2.5" />
                            Attach File
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Honest Artwork Disclosure */}
            <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2 text-[10px] text-[#93A3BD]">
              <Info className="w-3.5 h-3.5 text-[#F59E22] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                Character artwork is stored locally in your app library and persists across
                projects. JSON import is completely optional for restoring backups.
              </div>
            </div>
          </section>

          {/* Distinct Section: Real Editable 2D Rigs (Stickmen) */}
          <section className="pt-2.5 border-t border-[#1E2B44] space-y-2">
            <div className="flex items-center justify-between">
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[#93A3BD]">
                  Editable 2D Rigs ({stickmanLayers.length})
                </div>
                <div className="text-[9px] text-[#64748B]">Joint-editable stickman layers</div>
              </div>
              <button
                type="button"
                data-testid="people-add-blank-stickman-btn"
                onClick={onAddBlankStickman}
                className="h-6 px-2 rounded bg-[#141E33] hover:bg-[#1C2A45] border border-[#23314C] text-[#23E2B8] text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
              >
                <Plus className="w-3 h-3" />
                Blank Rig
              </button>
            </div>

            {stickmanLayers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#23314C] p-3 text-center text-[11px] text-[#64748B]">
                No editable stickman rigs in this shot yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {stickmanLayers.map((sl) => {
                  const isSelected = sl.id === selectedLayerId;
                  return (
                    <div
                      key={sl.id}
                      className={`rounded-lg border p-2 flex items-center justify-between gap-2 transition-colors ${
                        isSelected
                          ? 'border-[#23E2B8] bg-[#132531]'
                          : 'border-[#1E2B44] bg-[#0B101C] hover:border-[#334155]'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => onSelectLayer(sl.id)}
                        className="flex-1 min-w-0 text-left flex items-center gap-2"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sl.content.strokeColor }}
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[#EEF2F7] truncate">
                            {sl.name}
                          </div>
                          <div className="text-[10px] text-[#93A3BD]">
                            {sl.content.role === 'photo-overlay'
                              ? 'Photo Pose Rig (2D)'
                              : 'Editable 2D Rig'}
                            {(sl.content.poseKeyframes?.length ?? 0) > 0
                              ? ` · ${sl.content.poseKeyframes!.length} pose keys`
                              : ''}
                          </div>
                        </div>
                      </button>
                      <button
                        type="button"
                        onClick={() => onEditLayerJoints(sl.id)}
                        className="h-6 px-2 rounded bg-[#182338] hover:bg-[#223250] text-[10px] font-semibold text-[#23E2B8] shrink-0"
                      >
                        Joints
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: Create Person Sketch */}
      {activeTab === 'sketch' && (
        <div
          role="tabpanel"
          data-testid="people-panel-sketch-tab"
          className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-3 pb-6 space-y-4"
        >
          {/* Hero Feature Card: Create a Person Sketch */}
          <section className="rounded-xl border border-[#23E2B8]/35 bg-gradient-to-b from-[#132531] to-[#0E1826] p-3.5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-[#EEF2F7]">Create a Person Sketch</h2>
              <p className="text-[11px] text-[#93A3BD] mt-0.5 leading-relaxed">
                Upload a person’s photo to detect their body pose and edit joints directly on the
                photo, create a separate stickman character, or both.
              </p>
            </div>

            <button
              type="button"
              data-testid="people-upload-photo-btn"
              onClick={() => sketchFileInputRef.current?.click()}
              className="w-full h-9 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Upload className="w-3.5 h-3.5 stroke-[2.5]" />
              Upload Person Photo
            </button>
            <input
              ref={sketchFileInputRef}
              data-testid="people-file-input"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleSketchFilePick(file);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              data-testid="people-open-wizard-btn"
              onClick={() => onStartCreateSketch()}
              className="w-full h-8 rounded-lg border border-[#23314C] bg-[#0E1422] hover:bg-[#182338] text-[#CBD5E1] text-[11px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              Open Sketch Studio
            </button>
          </section>

          {/* Preview of the 3 Available Modes */}
          <section className="space-y-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#93A3BD]">
              3 Editing Modes
            </div>
            <div className="space-y-1.5">
              <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2.5">
                <ScanFace className="w-4 h-4 text-[#23E2B8] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-semibold text-[#EEF2F7]">
                    Mode A · Edit Photo Pose
                  </div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Visibly warp the person’s pose in the photo using editable joints (2D MLS mesh
                    deformation).
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2.5">
                <PersonStanding className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-semibold text-[#EEF2F7]">
                    Mode B · Separate Stickman
                  </div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Standalone animated character independent from the photo.
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2.5">
                <Columns2 className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-semibold text-[#EEF2F7]">Mode C · Both</div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Photo pose warp editor and independent stickman character together.
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Honest Library / Network Requirement Disclosure */}
          <section className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2 text-[10px] text-[#93A3BD]">
            <Info className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
            <div className="space-y-0.5 leading-relaxed">
              <div className="font-semibold text-[#CBD5E1]">Pose Detection Requirements</div>
              <div>
                Uses <span className="font-mono text-[#23E2B8]">{POSE_DETECTION_INFO.library}</span>{' '}
                ({POSE_DETECTION_INFO.model}). Inference runs locally in your browser via
                WebAssembly (photos are never uploaded), but downloading the WASM runtime &amp;
                model requires internet/CDN access on first load. A{' '}
                <strong className="text-[#CBD5E1]">Manual Skeleton</strong> fallback is always
                available offline.
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
