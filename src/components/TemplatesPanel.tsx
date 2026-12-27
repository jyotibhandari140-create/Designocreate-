import React, { useState } from 'react';
import {
  FilePlus2,
  Layers,
  LayoutTemplate,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  TEMPLATE_CATEGORIES,
  filterTemplates,
  type ProjectTemplate,
  type TemplateCategory,
} from '../engine/templates';

export type TemplateApplyMode = 'new-project' | 'add-layers' | 'replace-current';

interface TemplatesPanelProps {
  onApplyTemplate: (template: ProjectTemplate, mode: TemplateApplyMode) => void;
  onClose?: () => void;
  hideHeader?: boolean;
}

const TemplateMiniPreview: React.FC<{ tpl: ProjectTemplate }> = ({ tpl }) => {
  const { bgStyle, accentColor, headline, subline, badge, shapeStyle } = tpl.preview;
  const aspectClass =
    tpl.aspectRatio === '9:16'
      ? 'aspect-[9/12] max-w-[110px] mx-auto'
      : tpl.aspectRatio === '1:1'
        ? 'aspect-square max-w-[128px] mx-auto'
        : 'aspect-[16/10] w-full';

  return (
    <div
      className={`relative rounded-lg overflow-hidden border border-white/10 shadow-inner flex flex-col justify-center items-center p-2 text-center ${aspectClass}`}
      style={{ background: bgStyle }}
    >
      {shapeStyle === 'diamond' && (
        <div
          aria-hidden="true"
          className="absolute w-14 h-14 border-2 opacity-35 rotate-45 rounded-sm"
          style={{ borderColor: accentColor }}
        />
      )}
      {shapeStyle === 'orb' && (
        <div
          aria-hidden="true"
          className="absolute w-16 h-16 rounded-full opacity-30 -top-3"
          style={{ backgroundColor: accentColor }}
        />
      )}
      {shapeStyle === 'card' && (
        <div
          aria-hidden="true"
          className="absolute inset-2 rounded-md border opacity-40"
          style={{ borderColor: accentColor }}
        />
      )}
      {shapeStyle === 'split' && (
        <div
          aria-hidden="true"
          className="absolute right-2 top-2 bottom-2 w-[38%] rounded border opacity-55"
          style={{ borderColor: accentColor, backgroundColor: 'rgba(15,23,42,0.55)' }}
        />
      )}
      {shapeStyle === 'lower-third' && (
        <div
          aria-hidden="true"
          className="absolute left-2 bottom-2 right-6 h-7 rounded bg-[#0E1422]/90 border border-white/15 flex items-center"
        >
          <div className="w-1 h-full rounded-l" style={{ backgroundColor: accentColor }} />
        </div>
      )}

      {badge && (
        <span
          className="relative z-10 px-1.5 py-0.5 mb-1 rounded text-[7px] font-extrabold tracking-wider text-[#090D16]"
          style={{ backgroundColor: accentColor }}
        >
          {badge}
        </span>
      )}
      <div
        className={`relative z-10 font-extrabold text-white leading-tight tracking-tight drop-shadow ${
          tpl.aspectRatio === '9:16' ? 'text-[10px]' : 'text-[11px]'
        } ${shapeStyle === 'lower-third' ? 'mt-auto self-start ml-3 mb-2 text-left text-[8px]' : ''}`}
      >
        {headline}
      </div>
      <div
        className={`relative z-10 text-[7px] font-medium opacity-85 truncate max-w-full ${
          shapeStyle === 'lower-third' ? 'hidden' : 'mt-0.5'
        }`}
        style={{ color: accentColor }}
      >
        {subline}
      </div>
      {shapeStyle === 'bars' && (
        <div
          aria-hidden="true"
          className="relative z-10 mt-1.5 h-0.5 w-8 rounded-full"
          style={{ backgroundColor: accentColor }}
        />
      )}
    </div>
  );
};

export const TemplatesPanel: React.FC<TemplatesPanelProps> = ({
  onApplyTemplate,
  onClose,
  hideHeader = false,
}) => {
  const [category, setCategory] = useState<TemplateCategory>('all');
  const [query, setQuery] = useState('');
  const [pendingTemplate, setPendingTemplate] = useState<ProjectTemplate | null>(null);

  const items = filterTemplates(query, category);

  const handleChooseMode = (mode: TemplateApplyMode) => {
    if (!pendingTemplate) return;
    onApplyTemplate(pendingTemplate, mode);
    setPendingTemplate(null);
  };

  return (
    <div
      data-testid="templates-panel"
      className="h-full min-h-0 flex flex-col bg-[#0E1422] text-[#EEF2F7] overflow-hidden relative"
    >
      {/* Header */}
      {!hideHeader && (
        <div className="h-11 px-3 border-b border-[#23314C] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <LayoutTemplate className="w-4 h-4 text-[#23E2B8] shrink-0" />
            <span className="text-xs font-bold tracking-wide truncate">Templates</span>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Templates panel"
              className="w-7 h-7 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] inline-flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      )}

      {/* Search & Category Chips */}
      <div className="px-3 pt-2.5 pb-2 border-b border-[#1E2B44] space-y-2 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            data-testid="templates-search-input"
            aria-label="Search templates"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search templates..."
            className="w-full h-8 pl-8 pr-2.5 rounded-lg bg-[#090D16] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8]"
          />
        </div>
        <div className="flex gap-1 overflow-x-auto pb-0.5 no-scrollbar">
          {TEMPLATE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              data-testid={`templates-cat-${cat.id}`}
              aria-pressed={category === cat.id}
              onClick={() => setCategory(cat.id)}
              className={`h-6 px-2.5 rounded-md text-[10px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                category === cat.id
                  ? 'bg-[#23E2B8] text-[#090D16]'
                  : 'bg-[#121A2B] border border-[#23314C] text-[#93A3BD] hover:text-[#EEF2F7]'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* Template Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto dc-panel-scroll p-3 pb-6 space-y-3">
        {items.length === 0 ? (
          <div className="py-10 text-center text-xs text-[#93A3BD]">
            No templates match &ldquo;{query}&rdquo;.
          </div>
        ) : (
          items.map((tpl) => (
            <div
              key={tpl.id}
              data-testid={`template-card-${tpl.id}`}
              className="rounded-xl border border-[#23314C] bg-[#0B101C] hover:border-[#23E2B8]/55 p-2.5 space-y-2 transition-colors"
            >
              <TemplateMiniPreview tpl={tpl} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#EEF2F7] truncate">{tpl.name}</div>
                  <div className="text-[10px] text-[#93A3BD] line-clamp-2">{tpl.description}</div>
                </div>
                <span className="px-1.5 py-0.5 rounded bg-[#182338] text-[9px] font-mono text-[#CBD5E1] shrink-0">
                  {tpl.aspectRatio}
                </span>
              </div>
              <button
                type="button"
                data-testid={`template-apply-${tpl.id}`}
                onClick={() => setPendingTemplate(tpl)}
                className="w-full h-7 rounded-lg bg-[#182338] hover:bg-[#23E2B8] text-[#23E2B8] hover:text-[#090D16] border border-[#23E2B8]/40 text-[11px] font-bold transition-colors"
              >
                Use Template
              </button>
            </div>
          ))
        )}
      </div>

      {/* Safe Apply Confirmation Sheet (prevents accidentally overwriting existing projects!) */}
      {pendingTemplate && (
        <div
          data-testid="template-apply-dialog"
          className="absolute inset-0 z-30 bg-[#090D16]/92 backdrop-blur-sm p-3 flex flex-col justify-center"
        >
          <div className="rounded-xl border border-[#23314C] bg-[#0E1422] p-3.5 space-y-3 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#EEF2F7] truncate">
                  Apply &ldquo;{pendingTemplate.name}&rdquo;
                </div>
                <p className="text-[10px] text-[#93A3BD] mt-0.5">
                  Choose how to apply without losing your current work.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingTemplate(null)}
                aria-label="Cancel apply template"
                className="text-[#93A3BD] hover:text-[#EEF2F7]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                data-testid="template-mode-new-project"
                onClick={() => handleChooseMode('new-project')}
                className="w-full p-2.5 rounded-lg border border-[#23E2B8]/60 bg-[#23E2B8]/15 hover:bg-[#23E2B8]/25 text-left flex items-start gap-2.5 transition-colors"
              >
                <FilePlus2 className="w-4 h-4 text-[#23E2B8] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-bold text-[#EEF2F7]">
                    Create New Project (Safe)
                  </div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Saves current work and opens template in a fresh project.
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid="template-mode-add-layers"
                onClick={() => handleChooseMode('add-layers')}
                className="w-full p-2.5 rounded-lg border border-[#23314C] bg-[#121A2B] hover:border-[#38BDF8]/60 text-left flex items-start gap-2.5 transition-colors"
              >
                <Layers className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-bold text-[#EEF2F7]">
                    Add Layers to Current Project
                  </div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Keeps existing layers intact and appends template elements.
                  </div>
                </div>
              </button>

              <button
                type="button"
                data-testid="template-mode-replace"
                onClick={() => handleChooseMode('replace-current')}
                className="w-full p-2.5 rounded-lg border border-[#23314C] bg-[#121A2B] hover:border-[#F59E22]/60 text-left flex items-start gap-2.5 transition-colors"
              >
                <RefreshCw className="w-4 h-4 text-[#F59E22] shrink-0 mt-0.5" />
                <div>
                  <div className="text-[11px] font-bold text-[#EEF2F7]">
                    Replace Current (Undoable)
                  </div>
                  <div className="text-[10px] text-[#93A3BD]">
                    Replaces canvas layers; press Ctrl+Z anytime to restore.
                  </div>
                </div>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
