import React, { useState } from 'react';
import {
  Check,
  Download,
  Eye,
  FolderOpen,
  Home,
  Keyboard,
  Loader2,
  Minimize2,
  Redo2,
  Save,
  Smartphone,
  Undo2,
  X,
  ShieldCheck,
} from 'lucide-react';
import { ASPECT_RATIO_PRESETS, type AspectRatio } from '../engine/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';
import { TabletKeyboardPopover } from './TabletKeyboardPopover';
import type { TabletKeyboardPreference } from '../shortcuts/deviceKeyboard';

interface TopBarProps {
  projectName: string;
  aspectRatio: AspectRatio;
  canUndo: boolean;
  canRedo: boolean;
  saveState: 'saved' | 'saving' | 'unsaved';
  returningHome?: boolean;
  isPreviewActive?: boolean;
  onGoHome: () => void;
  onRename: (name: string) => void;
  onChangeRatio: (ratio: AspectRatio) => void;
  onUndo: () => void;
  onRedo: () => void;
  onSaveNow: () => void;
  onTogglePreview?: () => void;
  onOpenProjects: () => void;
  onOpenShortcuts: () => void;
  onOpenExport: () => void;
  onOpenUpdates?: () => void;
  getTooltip?: (label: string, shortcutId: string) => string;
  showShortcutsButton?: boolean;
  showTabletKeyboardSetting?: boolean;
  tabletKeyboardPreference?: TabletKeyboardPreference;
  physicalKeyboardDetected?: boolean;
  onChangeTabletKeyboardPreference?: (next: TabletKeyboardPreference) => void;
}

const RATIOS: AspectRatio[] = ['16:9', '9:16', '1:1'];

export const TopBar: React.FC<TopBarProps> = ({
  projectName,
  aspectRatio,
  canUndo,
  canRedo,
  saveState,
  returningHome = false,
  isPreviewActive = false,
  onGoHome,
  onRename,
  onChangeRatio,
  onUndo,
  onRedo,
  onSaveNow,
  onTogglePreview,
  onOpenProjects,
  onOpenShortcuts,
  onOpenExport,
  onOpenUpdates,
  getTooltip,
  showShortcutsButton = true,
  showTabletKeyboardSetting = false,
  tabletKeyboardPreference = 'auto',
  physicalKeyboardDetected = false,
  onChangeTabletKeyboardPreference,
}) => {
  const tip = (label: string, id: string) => (getTooltip ? getTooltip(label, id) : label);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  return (
    <>
      <header
        data-testid="editor-topbar"
        className="shrink-0 bg-[#0E1422] border-b border-[#23314C] pt-[env(safe-area-inset-top)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)] z-30"
      >
        {/* Mobile-Only Compact Top Toolbar (< 768px) */}
        <div
          data-testid="mobile-topbar"
          className="flex md:hidden h-12 px-1.5 sm:px-3 items-center gap-1 sm:gap-2 min-w-0"
        >
          <button
            type="button"
            onClick={onGoHome}
            disabled={returningHome}
            aria-label="Save and return to Home Screen"
            data-testid="mobile-topbar-home"
            className="h-9 w-8 sm:w-auto sm:px-2.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#EEF2F7] inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors"
          >
            {returningHome ? (
              <Loader2 className="w-3.5 h-3.5 text-[#23E2B8] animate-spin" />
            ) : (
              <Home className="w-3.5 h-3.5 text-[#23E2B8]" />
            )}
            <span className="hidden sm:inline">{returningHome ? 'Saving' : 'Home'}</span>
          </button>

          <input
            type="text"
            aria-label="Project name"
            data-testid="mobile-project-name-input"
            value={projectName}
            onChange={(e) => onRename(e.target.value)}
            className="bg-[#121A2B]/65 hover:bg-[#162033] focus:bg-[#162033] text-[#EEF2F7] text-xs sm:text-sm font-medium px-2 h-9 rounded-lg border border-transparent focus:border-[#23E2B8] focus:outline-none min-w-[44px] flex-1 truncate transition-colors"
          />

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            data-testid="mobile-topbar-undo"
            className="h-9 w-8 sm:w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 transition-colors"
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            data-testid="mobile-topbar-redo"
            className="h-9 w-8 sm:w-9 shrink-0 inline-flex items-center justify-center rounded-lg text-[#CBD5E1] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 transition-colors"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onSaveNow}
            aria-label={
              saveState === 'saving'
                ? 'Saving project'
                : saveState === 'saved'
                  ? 'Project saved'
                  : 'Save unsaved changes'
            }
            data-testid="mobile-topbar-save"
            title={
              saveState === 'saving'
                ? 'Saving…'
                : saveState === 'saved'
                  ? 'Saved locally'
                  : 'Tap to save'
            }
            className="h-9 w-8 sm:w-auto sm:px-2.5 shrink-0 rounded-lg bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] inline-flex items-center justify-center gap-1.5 text-xs font-medium text-[#EEF2F7] transition-colors relative"
          >
            {saveState === 'saving' ? (
              <Loader2 className="w-3.5 h-3.5 text-[#23E2B8] animate-spin" />
            ) : saveState === 'saved' ? (
              <Check className="w-3.5 h-3.5 text-[#23E2B8]" />
            ) : (
              <Save className="w-3.5 h-3.5 text-[#F59E22]" />
            )}
            <span className="hidden sm:inline">
              {saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Saved' : 'Save'}
            </span>
          </button>

          <button
            type="button"
            onClick={onTogglePreview}
            aria-label={isPreviewActive ? 'Exit full preview' : 'Preview composition'}
            aria-pressed={isPreviewActive}
            data-testid="mobile-topbar-preview"
            title="Preview"
            className={`h-9 w-8 sm:w-auto sm:px-2.5 shrink-0 rounded-lg border inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors ${
              isPreviewActive
                ? 'bg-[#23E2B8] text-[#090D16] border-[#23E2B8]'
                : 'bg-[#121A2B] text-[#EEF2F7] border-[#23314C] hover:bg-[#182338]'
            }`}
          >
            {isPreviewActive ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Eye className="w-3.5 h-3.5 text-[#23E2B8]" />
            )}
            <span className="hidden sm:inline">{isPreviewActive ? 'Exit' : 'Preview'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenExport}
            aria-label="Export video"
            data-testid="mobile-topbar-export"
            className="inline-flex items-center justify-center gap-1 h-9 px-2 sm:px-3 rounded-lg text-[11px] sm:text-xs font-semibold bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>Export</span>
          </button>
        </div>

        {/* Full Desktop & Tablet Top Toolbar (>= 768px) */}
        <div
          data-testid="desktop-topbar"
          className="hidden md:flex h-14 px-2.5 lg:px-3 xl:px-4 items-center justify-between gap-2 xl:gap-4"
        >
          {/* Left: Home + Brand + Editable Project Name */}
          <div className="flex items-center gap-1.5 lg:gap-2 min-w-0">
            <button
              type="button"
              onClick={onGoHome}
              disabled={returningHome}
              aria-label="Save and return to Home Screen"
              title={tip('Save & return Home', 'project.home')}
              data-testid="topbar-home-btn"
              className="h-9 px-2.5 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 text-xs font-medium text-[#EEF2F7] inline-flex items-center gap-1.5 shrink-0 disabled:opacity-60 transition-colors"
            >
              {returningHome ? (
                <Loader2 className="w-3.5 h-3.5 text-[#23E2B8] animate-spin" />
              ) : (
                <Home className="w-3.5 h-3.5 text-[#23E2B8]" />
              )}
              <span className="hidden lg:inline">{returningHome ? 'Saving' : 'Home'}</span>
            </button>
            <div className="flex items-center gap-2 shrink-0 pl-0.5 lg:pl-1">
              <BrandMark size={24} />
              <span className="hidden lg:inline font-display font-semibold tracking-tight text-[15px] text-[#EEF2F7] whitespace-nowrap">
                Designocreate
              </span>
            </div>
            <span className="hidden lg:inline text-[#3B4E70] select-none" aria-hidden="true">
              /
            </span>
            <input
              type="text"
              aria-label="Desktop project name"
              value={projectName}
              onChange={(e) => onRename(e.target.value)}
              className="bg-transparent hover:bg-[#162033] focus:bg-[#162033] text-[#EEF2F7] text-sm font-medium px-2 py-1 rounded-md border border-transparent focus:border-[#23E2B8] focus:outline-none min-w-0 w-28 lg:w-32 xl:w-52 truncate transition-colors"
            />
          </div>

          {/* Center: Aspect Ratio Switcher (Desktop) */}
          <div
            role="group"
            aria-label="Aspect ratio"
            className="flex items-center gap-1 p-1 bg-[#090D16] border border-[#23314C] rounded-lg shrink-0"
          >
            {RATIOS.map((ratio) => {
              const active = aspectRatio === ratio;
              return (
                <button
                  key={ratio}
                  type="button"
                  onClick={() => onChangeRatio(ratio)}
                  aria-pressed={active}
                  className={`px-2 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-[#182338] text-[#23E2B8]'
                      : 'text-[#93A3BD] hover:text-[#EEF2F7]'
                  }`}
                >
                  {ASPECT_RATIO_PRESETS[ratio].shortLabel}
                </button>
              );
            })}
          </div>

          {/* Right: History, Save/Load, Install, Primary Export */}
          <div className="flex items-center gap-1.5 xl:gap-2 shrink-0">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Undo"
                title={tip('Undo', 'edit.undo')}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Undo2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Redo"
                title={tip('Redo', 'edit.redo')}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Redo2 className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={onSaveNow}
              aria-label="Save project locally"
              title={tip(
                saveState === 'saving'
                  ? 'Saving to browser storage...'
                  : saveState === 'saved'
                    ? 'Saved locally in IndexedDB'
                    : 'Save project',
                'project.save',
              )}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-lg text-xs font-medium text-[#EEF2F7] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] whitespace-nowrap transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span className="hidden lg:inline">{saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProjects}
              aria-label="Open projects manager"
              title={tip('Projects & Files', 'project.open')}
              className="inline-flex items-center gap-1.5 h-9 px-2.5 xl:px-3 rounded-lg text-xs font-medium text-[#EEF2F7] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] whitespace-nowrap transition-colors"
            >
              <FolderOpen className="w-4 h-4 text-[#93A3BD]" />
              <span className="hidden lg:inline">Projects</span>
            </button>

            {showShortcutsButton && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                data-testid="topbar-shortcuts-btn"
                aria-label="Keyboard shortcuts settings"
                title={tip('Keyboard Shortcuts', 'general.shortcutsHelp')}
                className="h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#23E2B8] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] transition-colors shrink-0"
              >
                <Keyboard className="w-4 h-4" />
              </button>
            )}

            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                aria-label="Software updates and version"
                title="Software Updates & Version v1.0.0"
                className="h-9 px-2.5 rounded-lg text-xs font-medium text-[#93A3BD] hover:text-[#23E2B8] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] inline-flex items-center gap-1.5 transition-colors shrink-0"
              >
                <ShieldCheck className="w-4 h-4 text-[#23E2B8]" />
                <span className="hidden xl:inline font-mono text-[11px]">v1.0.0</span>
              </button>
            )}

            {showTabletKeyboardSetting && onChangeTabletKeyboardPreference && (
              <TabletKeyboardPopover
                compact
                tabletPreference={tabletKeyboardPreference}
                physicalKeyboardDetected={physicalKeyboardDetected}
                showShortcutsButton={showShortcutsButton}
                onChangePreference={onChangeTabletKeyboardPreference}
                onOpenShortcuts={onOpenShortcuts}
              />
            )}

            {!isInstalled && isInstallable && (
              <button
                type="button"
                onClick={install}
                aria-label="Install Designocreate app"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium text-[#23E2B8] bg-[#121A2B] border border-[#23E2B8]/40 hover:bg-[#182338] whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}

            {!isInstalled && !isInstallable && isIOS && (
              <button
                type="button"
                onClick={() => setShowIOSGuide(true)}
                aria-label="How to install on iOS"
                className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg text-xs font-medium text-[#23E2B8] bg-[#121A2B] border border-[#23E2B8]/40 hover:bg-[#182338] whitespace-nowrap transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenExport}
              title={tip('Export Video', 'export.open')}
              className="inline-flex items-center gap-1.5 h-9 px-3 xl:px-3.5 rounded-lg text-xs font-semibold bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </header>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install Designocreate on iOS"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#121A2B] border border-[#23314C] p-5 text-[#EEF2F7]">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display font-semibold text-base">Install on iPhone or iPad</h2>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-[#93A3BD] leading-relaxed">
              1. Tap the <strong className="text-[#EEF2F7]">Share</strong> button in Safari.
              <br />
              2. Scroll down and tap{' '}
              <strong className="text-[#EEF2F7]">Add to Home Screen</strong>.
            </p>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="mt-4 w-full h-10 rounded-lg bg-[#23E2B8] text-[#090D16] font-semibold text-sm hover:bg-[#3CEBC4] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
