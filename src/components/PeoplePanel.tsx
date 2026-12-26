import React, { useRef } from 'react';
import {
  Columns2,
  Info,
  PersonStanding,
  Plus,
  ScanFace,
  Upload,
  X,
} from 'lucide-react';
import type { StickmanLayer } from '../engine/types';
import { POSE_DETECTION_INFO } from '../services/poseDetection';

interface PeoplePanelProps {
  stickmanLayers: StickmanLayer[];
  selectedLayerId: string | null;
  onClose?: () => void;
  onStartCreateSketch: (photo?: {
    name: string;
    src: string;
    width: number;
    height: number;
  }) => void;
  onAddBlankStickman: () => void;
  onSelectLayer: (layerId: string) => void;
  onEditLayerJoints: (layerId: string) => void;
  hideHeader?: boolean;
}

export const PeoplePanel: React.FC<PeoplePanelProps> = ({
  stickmanLayers,
  selectedLayerId,
  onClose,
  onStartCreateSketch,
  onAddBlankStickman,
  onSelectLayer,
  onEditLayerJoints,
  hideHeader = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFilePick = (file: File) => {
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

  return (
    <div
      data-testid="people-panel"
      className="h-full flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden"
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

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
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
            onClick={() => fileInputRef.current?.click()}
            className="w-full h-9 rounded-lg bg-[#23E2B8] hover:bg-[#3CEEC7] text-[#090D16] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 stroke-[2.5]" />
            Upload Person Photo
          </button>
          <input
            ref={fileInputRef}
            data-testid="people-file-input"
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFilePick(file);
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
                  Option A · Edit Photo Pose
                </div>
                <div className="text-[10px] text-[#93A3BD]">
                  Visibly warp the person’s pose in the photo using editable joints.
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2.5">
              <PersonStanding className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-[#EEF2F7]">
                  Option B · Separate Stickman
                </div>
                <div className="text-[10px] text-[#93A3BD]">
                  Standalone animated character independent from the photo.
                </div>
              </div>
            </div>
            <div className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2.5">
              <Columns2 className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
              <div>
                <div className="text-[11px] font-semibold text-[#EEF2F7]">Option C · Both</div>
                <div className="text-[10px] text-[#93A3BD]">
                  Photo pose rig and independent stickman character together.
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Quick Blank Stickman Character */}
        <section className="pt-2 border-t border-[#1E2B44] space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#93A3BD]">
              Characters ({stickmanLayers.length})
            </span>
            <button
              type="button"
              data-testid="people-add-blank-stickman-btn"
              onClick={onAddBlankStickman}
              className="h-6 px-2 rounded bg-[#141E33] hover:bg-[#1C2A45] border border-[#23314C] text-[#23E2B8] text-[10px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              Blank Rig
            </button>
          </div>

          {stickmanLayers.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#23314C] p-3 text-center text-[11px] text-[#64748B]">
              No stickman characters in this scene yet. Upload a photo above or add a blank rig.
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
                        <div className="text-xs font-medium text-[#EEF2F7] truncate">{sl.name}</div>
                        <div className="text-[10px] text-[#93A3BD]">
                          {sl.content.role === 'photo-overlay'
                            ? 'Photo Pose Rig'
                            : 'Stickman Character'}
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

        {/* Honest Library / AI Disclosure */}
        <section className="rounded-lg border border-[#1E2B44] bg-[#0B101C] p-2.5 flex items-start gap-2 text-[10px] text-[#93A3BD]">
          <Info className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 mt-0.5" />
          <div className="space-y-0.5 leading-relaxed">
            <div className="font-semibold text-[#CBD5E1]">Local Pose Detection</div>
            <div>
              Uses <span className="font-mono text-[#23E2B8]">{POSE_DETECTION_INFO.library}</span>{' '}
              ({POSE_DETECTION_INFO.model}). Runs locally via WebAssembly in your browser.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
