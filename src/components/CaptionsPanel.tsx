import React, { useRef, useState } from 'react';
import {
  Download,
  Eye,
  EyeOff,
  FileText,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  autoGenerateCaptionsFromText,
  CAPTION_STYLE_PRESETS,
  DEFAULT_PROJECT_CAPTIONS,
  exportSrt,
  exportVtt,
  formatSrtTimestamp,
  parseSrt,
} from '../engine/captions';
import type { CaptionBlock, CaptionStylePreset, ProjectCaptions } from '../engine/types';

interface CaptionsPanelProps {
  captions?: ProjectCaptions;
  currentTime: number;
  projectDuration: number;
  onUpdateCaptions: (patch: Partial<ProjectCaptions>) => void;
  onSeek: (time: number) => void;
}

export const CaptionsPanel: React.FC<CaptionsPanelProps> = ({
  captions = DEFAULT_PROJECT_CAPTIONS,
  currentTime,
  projectDuration,
  onUpdateCaptions,
  onSeek,
}) => {
  const [autoScriptText, setAutoScriptText] = useState('');
  const [showAutoGenerator, setShowAutoGenerator] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const blocks = captions.blocks || [];

  const handleToggleEnabled = () => {
    onUpdateCaptions({ enabled: !captions.enabled });
  };

  const handleSelectPreset = (presetId: CaptionStylePreset) => {
    const preset = CAPTION_STYLE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    onUpdateCaptions({
      stylePreset: presetId,
      color: preset.styles.color,
      backgroundColor: preset.styles.backgroundColor,
      backgroundPadding: preset.styles.backgroundPadding,
      borderRadius: preset.styles.borderRadius,
    });
  };

  const handleAddAtPlayhead = () => {
    const start = Number(currentTime.toFixed(2));
    const end = Number(Math.min(projectDuration, start + 2.5).toFixed(2));
    const newBlock: CaptionBlock = {
      id: `cap_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      startTime: start,
      endTime: end > start ? end : start + 1.5,
      text: 'New subtitle text line',
    };
    const nextBlocks = [...blocks, newBlock].sort((a, b) => a.startTime - b.startTime);
    onUpdateCaptions({ blocks: nextBlocks, enabled: true });
  };

  const handleUpdateBlockText = (id: string, text: string) => {
    const nextBlocks = blocks.map((b) => (b.id === id ? { ...b, text } : b));
    onUpdateCaptions({ blocks: nextBlocks });
  };

  const handleUpdateBlockTimes = (id: string, startTime: number, endTime: number) => {
    const nextBlocks = blocks
      .map((b) => (b.id === id ? { ...b, startTime, endTime } : b))
      .sort((a, b) => a.startTime - b.startTime);
    onUpdateCaptions({ blocks: nextBlocks });
  };

  const handleDeleteBlock = (id: string) => {
    const nextBlocks = blocks.filter((b) => b.id !== id);
    onUpdateCaptions({ blocks: nextBlocks });
  };

  const handleAutoGenerate = () => {
    if (!autoScriptText.trim()) return;
    const generated = autoGenerateCaptionsFromText(autoScriptText, projectDuration);
    onUpdateCaptions({ blocks: generated, enabled: true });
    setShowAutoGenerator(false);
    setAutoScriptText('');
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      if (content) {
        const parsed = parseSrt(content);
        if (parsed.length > 0) {
          onUpdateCaptions({ blocks: parsed, enabled: true });
        }
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleExportSrt = () => {
    const srt = exportSrt(blocks);
    const blob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'captions.srt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportVtt = () => {
    const vtt = exportVtt(blocks);
    const blob = new Blob([vtt], { type: 'text/vtt;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'captions.vtt';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    onUpdateCaptions({ ...DEFAULT_PROJECT_CAPTIONS, blocks: [] });
  };

  return (
    <div data-testid="captions-panel" className="space-y-4">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".srt,.vtt,.txt"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Header & Toggle */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#EEF2F7]">
          <Subtitles className="w-3.5 h-3.5 text-[#23E2B8]" />
          <span>Captions & Subtitles</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            data-testid="captions-toggle-btn"
            onClick={handleToggleEnabled}
            className={`h-6 px-2 rounded text-[10px] font-medium transition-colors flex items-center gap-1 border ${
              captions.enabled
                ? 'bg-[#23E2B8]/15 border-[#23E2B8]/40 text-[#23E2B8]'
                : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
            }`}
          >
            {captions.enabled ? (
              <>
                <Eye className="w-3 h-3" />
                <span>Active</span>
              </>
            ) : (
              <>
                <EyeOff className="w-3 h-3" />
                <span>Hidden</span>
              </>
            )}
          </button>
          <button
            type="button"
            data-testid="captions-reset-btn"
            onClick={handleReset}
            title="Clear all captions"
            className="h-6 w-6 rounded bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#23E2B8] flex items-center justify-center transition-colors"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Style Presets */}
      <section className="space-y-2 p-3 rounded-xl bg-[#090D16] border border-[#23314C]">
        <span className="text-[11px] font-medium text-[#EEF2F7] block">Visual Typography Style</span>
        <div className="grid grid-cols-2 gap-1.5">
          {CAPTION_STYLE_PRESETS.map((preset) => {
            const active = captions.stylePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`caption-preset-${preset.id}`}
                onClick={() => handleSelectPreset(preset.id)}
                className={`p-2 rounded-lg border text-left transition-all ${
                  active
                    ? 'bg-[#23E2B8]/15 border-[#23E2B8] text-[#23E2B8]'
                    : 'bg-[#121A2B] border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
                }`}
              >
                <div className="text-[11px] font-semibold">{preset.label}</div>
                <div className="text-[9px] text-[#64748B] line-clamp-1">{preset.description}</div>
              </button>
            );
          })}
        </div>

        {/* Font size & position */}
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#1C263A]">
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Font Size</span>
              <span className="font-mono text-[#EEF2F7]">{captions.fontSize ?? 28}px</span>
            </div>
            <input
              type="range"
              min={16}
              max={64}
              step={1}
              value={captions.fontSize ?? 28}
              data-testid="caption-font-size-slider"
              onChange={(e) => onUpdateCaptions({ fontSize: parseInt(e.target.value, 10) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
          <div>
            <div className="flex justify-between text-[10px] text-[#93A3BD] mb-1">
              <span>Bottom Offset</span>
              <span className="font-mono text-[#EEF2F7]">{captions.positionY ?? 14}%</span>
            </div>
            <input
              type="range"
              min={4}
              max={50}
              step={1}
              value={captions.positionY ?? 14}
              data-testid="caption-position-slider"
              onChange={(e) => onUpdateCaptions({ positionY: parseInt(e.target.value, 10) })}
              className="w-full accent-[#23E2B8] bg-[#121A2B] h-1.5 rounded-lg appearance-none cursor-pointer"
            />
          </div>
        </div>

        <div className="pt-1">
          <label className="flex items-center gap-2 cursor-pointer select-none text-[10px] text-[#EEF2F7]">
            <input
              type="checkbox"
              checked={captions.highlightActiveWord ?? true}
              data-testid="caption-highlight-word-checkbox"
              onChange={(e) => onUpdateCaptions({ highlightActiveWord: e.target.checked })}
              className="w-3.5 h-3.5 rounded border-[#23314C] bg-[#121A2B] text-[#23E2B8] focus:ring-0 cursor-pointer"
            />
            <span>Highlight Active Spoken Word during playback</span>
          </label>
        </div>
      </section>

      {/* Action Buttons: Add at playhead, Auto-generate, Import/Export */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          data-testid="add-caption-at-playhead-btn"
          onClick={handleAddAtPlayhead}
          className="h-8 px-2.5 rounded-lg bg-[#23E2B8] hover:bg-[#1FD2AA] text-[#090D16] font-semibold text-[11px] flex items-center justify-center gap-1.5 transition-colors shadow-sm"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>Add at Playhead ({formatSrtTimestamp(currentTime).slice(3, 8)})</span>
        </button>

        <button
          type="button"
          data-testid="open-auto-caption-btn"
          onClick={() => setShowAutoGenerator(!showAutoGenerator)}
          className="h-8 px-2.5 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#38BDF8] text-[#EEF2F7] font-medium text-[11px] flex items-center justify-center gap-1.5 transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
          <span>Auto Split Script</span>
        </button>
      </div>

      {/* Auto Split Dialog/Drawer */}
      {showAutoGenerator && (
        <div className="p-3 rounded-xl bg-[#0A101D] border border-[#38BDF8]/40 space-y-2">
          <span className="text-[11px] font-medium text-[#EEF2F7] block">
            Paste Script / Voiceover Text
          </span>
          <textarea
            value={autoScriptText}
            onChange={(e) => setAutoScriptText(e.target.value)}
            placeholder="Paste your voiceover script or dialogue here... It will automatically be split into timed blocks across the composition."
            rows={3}
            className="w-full p-2 rounded-lg bg-[#121A2B] border border-[#23314C] text-xs text-[#EEF2F7] focus:outline-none focus:border-[#38BDF8]"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAutoGenerator(false)}
              className="h-7 px-3 rounded-lg text-[10px] text-[#93A3BD] hover:text-[#EEF2F7]"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="generate-captions-confirm-btn"
              onClick={handleAutoGenerate}
              className="h-7 px-3 rounded-lg bg-[#38BDF8] hover:bg-[#0284C7] text-[#090D16] text-[10px] font-semibold transition-colors"
            >
              Generate Subtitles
            </button>
          </div>
        </div>
      )}

      {/* Import & Export bar */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="import-srt-btn"
          onClick={() => fileInputRef.current?.click()}
          className="flex-1 h-7 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#93A3BD] text-[#93A3BD] hover:text-[#EEF2F7] text-[10px] flex items-center justify-center gap-1 transition-colors"
        >
          <Upload className="w-3 h-3" />
          <span>Import SRT / VTT</span>
        </button>
        <button
          type="button"
          data-testid="export-srt-btn"
          disabled={!blocks.length}
          onClick={handleExportSrt}
          className="h-7 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#93A3BD] text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-40 text-[10px] flex items-center justify-center gap-1 transition-colors"
        >
          <Download className="w-3 h-3" />
          <span>SRT</span>
        </button>
        <button
          type="button"
          data-testid="export-vtt-btn"
          disabled={!blocks.length}
          onClick={handleExportVtt}
          className="h-7 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] hover:border-[#93A3BD] text-[#93A3BD] hover:text-[#EEF2F7] disabled:opacity-40 text-[10px] flex items-center justify-center gap-1 transition-colors"
        >
          <Download className="w-3 h-3" />
          <span>VTT</span>
        </button>
      </div>

      {/* Subtitle Blocks List */}
      <section className="space-y-2">
        <div className="flex items-center justify-between text-[11px] text-[#93A3BD]">
          <span>Subtitle Blocks ({blocks.length})</span>
          <span className="text-[10px]">Click play to seek</span>
        </div>

        {blocks.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#090D16] border border-[#23314C] text-center space-y-1">
            <FileText className="w-5 h-5 text-[#64748B] mx-auto" />
            <p className="text-[11px] text-[#EEF2F7]">No subtitle lines yet</p>
            <p className="text-[10px] text-[#64748B]">
              Add a line at the playhead or import an SRT file.
            </p>
          </div>
        ) : (
          <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
            {blocks.map((b, idx) => {
              const isCurrent = currentTime >= b.startTime && currentTime <= b.endTime;
              return (
                <div
                  key={b.id}
                  data-testid={`caption-block-${idx}`}
                  className={`p-2.5 rounded-xl border transition-all ${
                    isCurrent
                      ? 'bg-[#23E2B8]/10 border-[#23E2B8]'
                      : 'bg-[#090D16] border-[#23314C] hover:border-[#384869]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <button
                      type="button"
                      data-testid={`caption-seek-${idx}`}
                      onClick={() => onSeek(b.startTime)}
                      className="text-[10px] font-mono text-[#38BDF8] hover:underline flex items-center gap-1"
                    >
                      <Play className="w-2.5 h-2.5 fill-current" />
                      <span>
                        {formatSrtTimestamp(b.startTime).slice(3, 8)} →{' '}
                        {formatSrtTimestamp(b.endTime).slice(3, 8)}
                      </span>
                    </button>
                    <button
                      type="button"
                      data-testid={`caption-delete-${idx}`}
                      onClick={() => handleDeleteBlock(b.id)}
                      className="text-[#64748B] hover:text-[#EF4444] transition-colors p-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <input
                    type="text"
                    value={b.text}
                    data-testid={`caption-input-${idx}`}
                    onChange={(e) => handleUpdateBlockText(b.id, e.target.value)}
                    className="w-full h-7 px-2 rounded-lg bg-[#121A2B] border border-[#23314C] text-[11px] text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
