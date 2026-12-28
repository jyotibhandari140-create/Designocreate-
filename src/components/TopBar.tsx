import React from 'react';
import {
  BookOpen,
  Check,
  Clapperboard,
  Download,
  Eye,
  FileText,
  Film,
  FolderOpen,
  Home,
  Image as ImageIcon,
  Keyboard,
  Laptop,
  LayoutGrid,
  LayoutTemplate,
  Loader2,
  Minimize2,
  Redo2,
  Save,
  Settings,
  ShieldCheck,
  Undo2,
} from 'lucide-react';
import { ASPECT_RATIO_PRESETS, type AspectRatio } from '../engine/types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getInstalledAppVersion } from '../services/updateManager';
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
  directorModeEnabled?: boolean;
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
  updateAvailableDot?: boolean;
  onOpenSoundScript?: () => void;
  onOpenSceneManager?: () => void;
  onOpenThumbnail?: () => void;
  onOpenStoryboard?: () => void;
  onOpenLearn?: () => void;
  onOpenDirectorMode?: () => void;
  onOpenTemplates?: () => void;
  onOpenProjectSettings?: () => void;
  getTooltip?: (label: string, shortcutId: string) => string;
  showShortcutsButton?: boolean;
  showTabletKeyboardSetting?: boolean;
  tabletKeyboardPreference?: TabletKeyboardPreference;
  physicalKeyboardDetected?: boolean;
  onChangeTabletKeyboardPreference?: (next: TabletKeyboardPreference) => void;
  appVersion?: string;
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
  directorModeEnabled = false,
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
  updateAvailableDot = false,
  onOpenSoundScript,
  onOpenSceneManager,
  onOpenThumbnail,
  onOpenStoryboard,
  onOpenLearn,
  onOpenDirectorMode,
  onOpenTemplates,
  onOpenProjectSettings,
  getTooltip,
  showShortcutsButton = true,
  showTabletKeyboardSetting = false,
  tabletKeyboardPreference = 'auto',
  physicalKeyboardDetected = false,
  onChangeTabletKeyboardPreference,
  appVersion,
}) => {
  const displayVersion = appVersion ?? getInstalledAppVersion();
  const tip = (label: string, id: string) => (getTooltip ? getTooltip(label, id) : label);
  const { isInstallable, isInstalled, install } = usePWAInstall();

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
          className="hidden md:flex h-12 px-2 lg:px-3 items-center justify-between gap-2 min-w-0"
        >
          {/* Left: Home + Brand + Editable Project Name */}
          <div className="flex items-center gap-1 lg:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onGoHome}
              disabled={returningHome}
              aria-label="Save and return to Home Screen"
              title={tip('Save & return Home', 'project.home')}
              data-testid="topbar-home-btn"
              className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] hover:border-[#23E2B8]/60 text-[11px] font-medium text-[#EEF2F7] inline-flex items-center gap-1 shrink-0 disabled:opacity-60 transition-colors"
            >
              {returningHome ? (
                <Loader2 className="w-3.5 h-3.5 text-[#23E2B8] animate-spin" />
              ) : (
                <Home className="w-3.5 h-3.5 text-[#23E2B8]" />
              )}
              <span className="hidden 2xl:inline">{returningHome ? 'Saving' : 'Home'}</span>
            </button>
            <div className="flex items-center gap-1.5 shrink-0 pl-0.5">
              <BrandMark size={22} />
              <span className="hidden 2xl:inline font-display font-semibold tracking-tight text-sm text-[#EEF2F7] whitespace-nowrap">
                Designocreate
              </span>
            </div>
            <input
              type="text"
              aria-label="Desktop project name"
              value={projectName}
              onChange={(e) => onRename(e.target.value)}
              className="bg-transparent hover:bg-[#162033] focus:bg-[#162033] text-[#EEF2F7] text-xs font-medium px-2 py-1 rounded-md border border-transparent focus:border-[#23E2B8] focus:outline-none min-w-0 w-20 lg:w-24 xl:w-28 truncate transition-colors"
            />
          </div>

          {/* Center: Director Navigation + Aspect Ratio */}
          <div className="flex items-center gap-1 min-w-0 flex-1 justify-start xl:justify-center overflow-x-auto no-scrollbar">
            {onOpenSoundScript && (
              <button
                type="button"
                data-testid="topbar-sound-script-btn"
                onClick={onOpenSoundScript}
                title="Sound & Script Studio"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <FileText className="w-3.5 h-3.5 text-[#23E2B8]" />
                <span>Sound &amp; Script</span>
              </button>
            )}
            {onOpenSceneManager && (
              <button
                type="button"
                data-testid="topbar-scene-btn"
                onClick={onOpenSceneManager}
                title="Scenes & Shots Breakdown"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <Film className="w-3.5 h-3.5 text-[#F59E22]" />
                <span>Scene</span>
              </button>
            )}
            {onOpenThumbnail && (
              <button
                type="button"
                data-testid="topbar-thumbnail-btn"
                onClick={onOpenThumbnail}
                title="Thumbnail Capture Studio"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap transition-colors"
              >
                <ImageIcon className="w-3.5 h-3.5 text-[#38BDF8]" />
                <span className="hidden 2xl:inline">Thumbnail</span>
              </button>
            )}
            {onOpenStoryboard && (
              <button
                type="button"
                data-testid="topbar-storyboard-btn"
                onClick={onOpenStoryboard}
                title="Storyboard Strip & Shot Order"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <LayoutGrid className="w-3.5 h-3.5 text-[#F59E22]" />
                <span>Storyboard</span>
              </button>
            )}
            {onOpenLearn && (
              <button
                type="button"
                data-testid="topbar-learn-btn"
                onClick={onOpenLearn}
                title="Learn Designocreate Workflow"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <BookOpen className="w-3.5 h-3.5 text-[#93A3BD]" />
                <span className="hidden 2xl:inline">Learn</span>
              </button>
            )}
            {onOpenDirectorMode && (
              <button
                type="button"
                data-testid="topbar-director-mode-btn"
                onClick={onOpenDirectorMode}
                aria-pressed={directorModeEnabled}
                title="Director Mode (Basic / Pro 15-step workflow)"
                className={`h-8 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                  directorModeEnabled
                    ? 'bg-[#23E2B8]/15 border-[#23E2B8] text-[#23E2B8]'
                    : 'bg-[#121A2B] hover:bg-[#182338] border-[#23314C] text-[#EEF2F7]'
                }`}
              >
                <Clapperboard className="w-3.5 h-3.5 text-[#23E2B8]" />
                <span>Director Mode</span>
              </button>
            )}

            {/* Aspect Ratio Switcher */}
            <div
              role="group"
              aria-label="Aspect ratio"
              data-testid="topbar-aspect-ratio"
              className="flex items-center gap-0.5 p-0.5 bg-[#090D16] border border-[#23314C] rounded-lg shrink-0"
            >
              {RATIOS.map((ratio) => {
                const active = aspectRatio === ratio;
                return (
                  <button
                    key={ratio}
                    type="button"
                    onClick={() => onChangeRatio(ratio)}
                    aria-pressed={active}
                    className={`px-1.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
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

            {onOpenTemplates && (
              <button
                type="button"
                data-testid="topbar-templates-btn"
                onClick={onOpenTemplates}
                title="Editable Templates"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <LayoutTemplate className="w-3.5 h-3.5 text-[#23E2B8]" />
                <span className="hidden xl:inline">Templates</span>
              </button>
            )}
            {onOpenProjectSettings && (
              <button
                type="button"
                data-testid="topbar-project-settings-btn"
                onClick={onOpenProjectSettings}
                title="Project Settings"
                className="h-8 px-2 rounded-lg bg-[#121A2B] hover:bg-[#182338] border border-[#23314C] text-[11px] font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
              >
                <Settings className="w-3.5 h-3.5 text-[#93A3BD]" />
                <span className="hidden 2xl:inline">Settings</span>
              </button>
            )}
          </div>

          {/* Right: History, Save/Load, Shortcuts, Primary Export */}
          <div className="flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={onUndo}
                disabled={!canUndo}
                aria-label="Undo"
                title={tip('Undo', 'edit.undo')}
                className="h-8 w-7 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onRedo}
                disabled={!canRedo}
                aria-label="Redo"
                title={tip('Redo', 'edit.redo')}
                className="h-8 w-7 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] disabled:opacity-35 disabled:hover:bg-transparent transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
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
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-medium text-[#EEF2F7] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] whitespace-nowrap transition-colors"
            >
              <Save className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span className="hidden 2xl:inline">{saveState === 'saving' ? 'Saving' : saveState === 'saved' ? 'Saved' : 'Save'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProjects}
              aria-label="Open projects manager"
              title={tip('Projects & Files', 'project.open')}
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-medium text-[#EEF2F7] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] whitespace-nowrap transition-colors"
            >
              <FolderOpen className="w-3.5 h-3.5 text-[#93A3BD]" />
              <span className="hidden 2xl:inline">Projects</span>
            </button>

            {showShortcutsButton && (
              <button
                type="button"
                onClick={onOpenShortcuts}
                data-testid="topbar-shortcuts-btn"
                aria-label="Keyboard shortcuts settings"
                title={tip('Keyboard Shortcuts', 'general.shortcutsHelp')}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-[#93A3BD] hover:text-[#23E2B8] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] transition-colors shrink-0"
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>
            )}

            {onOpenUpdates && (
              <button
                type="button"
                onClick={onOpenUpdates}
                data-testid="topbar-updates-btn"
                aria-label="Software updates and version"
                title={
                  updateAvailableDot
                    ? `Software Updates (v${displayVersion}) — Update available`
                    : `Software Updates & Version v${displayVersion}`
                }
                className="relative h-8 px-2 rounded-lg text-[11px] font-medium text-[#93A3BD] hover:text-[#23E2B8] bg-[#121A2B] border border-[#23314C] hover:bg-[#182338] inline-flex items-center gap-1 transition-colors shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-[#23E2B8]" />
                <span className="hidden 2xl:inline font-mono text-[10px]">v{displayVersion}</span>
                {updateAvailableDot && (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1.5 rounded-full bg-[#23E2B8] shrink-0"
                  />
                )}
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
                aria-label="Install Designocreate desktop app"
                className="inline-flex items-center gap-1 h-8 px-2 rounded-lg text-[11px] font-medium text-[#23E2B8] bg-[#121A2B] border border-[#23E2B8]/40 hover:bg-[#182338] whitespace-nowrap transition-colors"
              >
                <Laptop className="w-3.5 h-3.5" />
                <span>Install</span>
              </button>
            )}

            <button
              type="button"
              data-testid="topbar-export-btn"
              onClick={onOpenExport}
              title={tip('Export Video', 'export.open')}
              className="inline-flex items-center gap-1 h-8 px-2.5 lg:px-3 rounded-lg text-xs font-semibold bg-[#F59E22] hover:bg-[#FFA938] text-[#090D16] whitespace-nowrap shrink-0 transition-colors"
            >
              <Download className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>Export</span>
            </button>
          </div>
        </div>
      </header>
    </>
  );
};
