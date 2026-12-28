import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  Copy,
  FolderOpen,
  Globe,
  Keyboard,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  ShieldCheck,
  Smartphone,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  filterAndSortProjects,
  formatRelativeDate,
  formatResolutionSummary,
  type ProjectSortOption,
} from '../engine/projectMeta';
import type { AspectRatio, ResolutionPreset } from '../engine/types';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { getInstalledAppVersion } from '../services/updateManager';
import type { ProjectSummary } from '../storage/indexedDb';
import { BrandMark } from './BrandMark';
import { NewProjectModal } from './NewProjectModal';
import { TabletKeyboardPopover } from './TabletKeyboardPopover';
import type { TabletKeyboardPreference } from '../shortcuts/deviceKeyboard';

interface HomeScreenProps {
  projects: ProjectSummary[];
  loading: boolean;
  onCreateProject: (options: {
    name: string;
    aspectRatio: AspectRatio;
    resolution: ResolutionPreset;
  }) => void;
  onOpenProject: (id: string) => void;
  onRenameProject: (id: string, newName: string) => Promise<void>;
  onDuplicateProject: (id: string) => Promise<void>;
  onDeleteProject: (id: string) => Promise<void>;
  onImportProjectFile: (file: File) => Promise<void>;
  onOpenShortcuts?: () => void;
  onOpenUpdates?: () => void;
  onOpenWebsite?: () => void;
  showShortcutsButton?: boolean;
  showTabletKeyboardSetting?: boolean;
  tabletKeyboardPreference?: TabletKeyboardPreference;
  physicalKeyboardDetected?: boolean;
  onChangeTabletKeyboardPreference?: (next: TabletKeyboardPreference) => void;
  appVersion?: string;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  projects,
  loading,
  onCreateProject,
  onOpenProject,
  onRenameProject,
  onDuplicateProject,
  onDeleteProject,
  onImportProjectFile,
  onOpenShortcuts,
  onOpenUpdates,
  onOpenWebsite,
  showShortcutsButton = true,
  showTabletKeyboardSetting = false,
  tabletKeyboardPreference = 'auto',
  physicalKeyboardDetected = false,
  onChangeTabletKeyboardPreference,
  appVersion,
}) => {
  const displayVersion = appVersion ?? getInstalledAppVersion();
  const [showNewModal, setShowNewModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<ProjectSortOption>('updated');
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [renamingProject, setRenamingProject] = useState<ProjectSummary | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const importRef = useRef<HTMLInputElement>(null);
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  useEffect(() => {
    const closeMenu = () => setMenuOpenId(null);
    window.addEventListener('click', closeMenu);
    return () => window.removeEventListener('click', closeMenu);
  }, []);

  const visibleProjects = useMemo(
    () => filterAndSortProjects(projects, searchQuery, sortBy),
    [projects, searchQuery, sortBy],
  );

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingProject) return;
    const trimmed = renameValue.trim();
    if (trimmed) {
      await onRenameProject(renamingProject.id, trimmed);
    }
    setRenamingProject(null);
  };

  const handleImportChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setImportError(null);
    try {
      await onImportProjectFile(file);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Unable to open project file.');
    }
  };

  return (
    <div
      className="relative h-dvh w-full bg-[#080C15] text-[#EEF2F7] overflow-y-auto overflow-x-hidden scroll-smooth dc-home-scroll"
      data-testid="home-screen"
    >
      {/* Subtle Lightweight Animated Background */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div
          className="absolute inset-0 dc-gradient-bg opacity-90"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 60% 45% at 22% 18%, rgba(35,226,184,0.12), transparent 70%), radial-gradient(ellipse 55% 45% at 82% 24%, rgba(56,189,248,0.12), transparent 70%), radial-gradient(ellipse 50% 40% at 55% 88%, rgba(37,99,235,0.11), transparent 70%)',
          }}
        />
        {/* Floating geometric motion graphics accents */}
        <div className="absolute top-[14%] left-[7%] w-14 h-14 rounded-2xl border border-[#23E2B8]/20 bg-[#23E2B8]/[0.03] dc-drift-slow" />
        <div className="absolute top-[22%] right-[10%] w-9 h-9 rounded-lg border border-[#F59E22]/25 bg-[#F59E22]/[0.04] dc-drift-alt" />
        <div className="absolute bottom-[18%] left-[14%] w-20 h-20 rounded-full border border-[#38BDF8]/15 dc-drift-slow" />
        <div className="absolute bottom-[28%] right-[8%] w-12 h-12 rounded-xl border border-[#23E2B8]/15 dc-drift-alt" />
      </div>

      {/* Header */}
      <header className="relative z-30 shrink-0 h-16 px-5 md:px-10 max-w-6xl w-full mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <BrandMark size={30} />
          <span className="font-display font-semibold text-base tracking-tight text-[#EEF2F7]">
            Designocreate
          </span>
        </div>

        <div className="flex items-center gap-2">
          {!isOnline && (
            <span className="h-8 px-2.5 rounded-lg bg-[#F59E22]/15 border border-[#F59E22]/40 text-[#FDB44B] text-[11px] font-medium inline-flex items-center gap-1.5">
              <WifiOff className="w-3.5 h-3.5" />
              <span>Offline ready</span>
            </span>
          )}
          {onOpenShortcuts && showShortcutsButton && (
            <button
              type="button"
              data-testid="home-shortcuts-btn"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts settings"
              title="Keyboard Shortcuts (?)"
              className="h-9 px-3 rounded-lg bg-[#11192A]/90 hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1.5 transition-colors"
            >
              <Keyboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Shortcuts</span>
            </button>
          )}
          {showTabletKeyboardSetting && onChangeTabletKeyboardPreference && (
            <TabletKeyboardPopover
              tabletPreference={tabletKeyboardPreference}
              physicalKeyboardDetected={physicalKeyboardDetected}
              showShortcutsButton={showShortcutsButton}
              onChangePreference={onChangeTabletKeyboardPreference}
              onOpenShortcuts={onOpenShortcuts}
            />
          )}
          <button
            type="button"
            onClick={() => importRef.current?.click()}
            className="h-9 px-3 rounded-lg bg-[#11192A]/90 hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1] hover:text-[#EEF2F7] inline-flex items-center gap-1.5 transition-colors"
          >
            <Upload className="w-3.5 h-3.5 text-[#38BDF8]" />
            <span className="hidden sm:inline">Import File</span>
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportChange}
            className="hidden"
          />
          {onOpenWebsite && (
            <button
              type="button"
              data-testid="home-website-btn"
              onClick={onOpenWebsite}
              aria-label="Open downloads website"
              title="Downloads & Releases"
              className="h-9 px-3 rounded-lg bg-[#11192A]/90 hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#CBD5E1] hover:text-[#23E2B8] inline-flex items-center gap-1.5 transition-colors"
            >
              <Globe className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span className="hidden sm:inline">Downloads</span>
            </button>
          )}
          {onOpenUpdates && (
            <button
              type="button"
              data-testid="home-updates-btn"
              onClick={onOpenUpdates}
              aria-label="Software updates and version"
              title={`Software Updates v${displayVersion}`}
              className="h-9 px-2.5 rounded-lg bg-[#11192A]/90 hover:bg-[#182338] border border-[#23314C] text-xs font-medium text-[#93A3BD] hover:text-[#23E2B8] inline-flex items-center gap-1.5 transition-colors"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#23E2B8]" />
              <span className="hidden md:inline font-mono text-[11px]">v{displayVersion}</span>
            </button>
          )}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              className="h-9 px-3 rounded-lg bg-[#11192A]/90 hover:bg-[#182338] border border-[#23E2B8]/40 text-xs font-medium text-[#23E2B8] inline-flex items-center gap-1.5 transition-colors"
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Install App</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 w-full max-w-6xl mx-auto px-5 md:px-10 pt-8 pb-[max(5rem,calc(env(safe-area-inset-bottom)+3.5rem))] flex flex-col gap-12">
        {/* Welcome Hero Section */}
        <section className="text-center max-w-2xl mx-auto pt-4 md:pt-8 space-y-5">
          <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight text-[#EEF2F7] leading-[1.12] dc-fade-up">
            Welcome to{' '}
            <span className="bg-gradient-to-r from-[#23E2B8] via-[#38BDF8] to-[#60A5FA] bg-clip-text text-transparent">
              Designocreate
            </span>
          </h1>

          <p
            className="text-sm sm:text-base text-[#93A3BD] leading-relaxed dc-fade-up"
            style={{ animationDelay: '70ms' }}
          >
            Create. Animate. Design. Bring Your Imagination to Life.
          </p>

          <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3 dc-scale-in">
            <button
              type="button"
              onClick={() => setShowNewModal(true)}
              data-testid="home-new-project-btn"
              aria-label="+ New Project"
              className="group relative h-14 px-9 rounded-2xl bg-gradient-to-r from-[#23E2B8] via-[#26C6DA] to-[#3B82F6] text-[#070B14] font-display font-bold text-base tracking-tight inline-flex items-center justify-center gap-2.5 shadow-[0_14px_40px_-10px_rgba(35,226,184,0.48)] hover:shadow-[0_18px_46px_-8px_rgba(56,189,248,0.58)] hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.97] transition-all duration-200"
            >
              <Plus className="w-5 h-5 stroke-[2.8] transition-transform duration-200 group-hover:rotate-90" />
              <span>New Project</span>
            </button>
          </div>

          {importError && (
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#EF4444]/15 border border-[#EF4444]/40 text-xs text-[#FCA5A5]">
              <span>{importError}</span>
              <button
                type="button"
                onClick={() => setImportError(null)}
                aria-label="Dismiss error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>

        {/* Recent Projects Section */}
        <section className="space-y-5" aria-label="Recent Projects">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#1E2B44]">
            <div className="flex items-center gap-2.5">
              <h2 className="font-display font-semibold text-lg text-[#EEF2F7]">
                Recent Projects
              </h2>
              <span className="text-xs text-[#93A3BD] font-mono tabular-nums">
                ({projects.length})
              </span>
            </div>

            {projects.length > 0 && (
              <div className="flex items-center gap-2">
                <div className="relative flex-1 sm:flex-initial">
                  <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    aria-label="Search saved projects"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search projects..."
                    className="w-full sm:w-56 h-9 pl-8 pr-3 rounded-xl bg-[#0E1422] border border-[#23314C] text-xs text-[#EEF2F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#23E2B8] transition-colors"
                  />
                </div>
                <label className="relative inline-flex items-center shrink-0">
                  <ArrowUpDown className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 pointer-events-none" />
                  <select
                    aria-label="Sort projects"
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as ProjectSortOption)}
                    className="appearance-none h-9 pl-7 pr-7 rounded-xl bg-[#0E1422] border border-[#23314C] text-xs text-[#CBD5E1] focus:outline-none focus:border-[#23E2B8]"
                  >
                    <option value="updated">Last Modified</option>
                    <option value="name">Name (A–Z)</option>
                    <option value="created">Newest Created</option>
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#64748B] absolute right-2.5 pointer-events-none" />
                </label>
              </div>
            )}
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[0, 1, 2].map((i) => (
                <div
                  key={i}
                  className="h-56 rounded-2xl bg-[#11192A]/70 border border-[#23314C] animate-pulse"
                />
              ))}
            </div>
          ) : projects.length === 0 ? (
            <div
              className="rounded-2xl border border-dashed border-[#2A3B5C] bg-[#0E1422]/70 px-6 py-16 text-center space-y-4 dc-fade-up"
              data-testid="home-empty-state"
            >
              <div className="mx-auto w-14 h-14 rounded-2xl bg-[#182338] border border-[#23314C] flex items-center justify-center text-[#23E2B8]">
                <FolderOpen className="w-6 h-6" />
              </div>
              <p className="text-sm sm:text-base font-medium text-[#EEF2F7] max-w-md mx-auto">
                You haven&apos;t created any projects yet. Start your first creative project!
              </p>
              <button
                type="button"
                onClick={() => setShowNewModal(true)}
                className="h-10 px-5 rounded-xl bg-[#182338] hover:bg-[#223250] border border-[#23E2B8]/50 text-xs font-semibold text-[#23E2B8] inline-flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create First Project</span>
              </button>
            </div>
          ) : visibleProjects.length === 0 ? (
            <div className="rounded-2xl border border-[#23314C] bg-[#0E1422]/70 px-6 py-12 text-center space-y-2">
              <p className="text-sm text-[#EEF2F7] font-medium">
                No projects match &ldquo;{searchQuery}&rdquo;
              </p>
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-xs text-[#23E2B8] hover:underline font-medium"
              >
                Clear search
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {visibleProjects.map((proj, index) => {
                const isMenuOpen = menuOpenId === proj.id;
                const isConfirmingDelete = confirmDeleteId === proj.id;
                return (
                  <article
                    key={proj.id}
                    data-testid="project-card"
                    style={{ animationDelay: `${Math.min(index, 8) * 55}ms` }}
                    className="group relative rounded-2xl bg-[#101829]/95 border border-[#23314C] hover:border-[#23E2B8]/60 hover:-translate-y-1 transition-all duration-200 flex flex-col shadow-lg shadow-black/30 dc-fade-up"
                  >
                    {/* Preview / Thumbnail */}
                    <button
                      type="button"
                      onClick={() => onOpenProject(proj.id)}
                      className="relative aspect-[16/10] w-full rounded-t-2xl overflow-hidden bg-[#090D16] block text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#23E2B8]"
                    >
                      {proj.thumbnail ? (
                        <div
                          className="w-full h-full flex items-center justify-center bg-[#060A12]"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${proj.bgColorA}55, ${proj.bgColorB}55)`,
                          }}
                        >
                          <img
                            src={proj.thumbnail}
                            alt={`${proj.name} preview`}
                            className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        </div>
                      ) : (
                        <div
                          className="w-full h-full flex flex-col items-center justify-center p-4"
                          style={{
                            backgroundImage: `linear-gradient(135deg, ${proj.bgColorA}, ${proj.bgColorB})`,
                          }}
                        >
                          <div className="w-12 h-12 rounded-xl border border-[#23E2B8]/30 bg-[#090D16]/45 flex items-center justify-center mb-2">
                            <BrandMark size={26} />
                          </div>
                          <span className="font-display text-xs font-medium text-[#CBD5E1]/90 truncate max-w-full">
                            {proj.name}
                          </span>
                        </div>
                      )}

                      {/* Ratio & Resolution Tag */}
                      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#090D16]/85 border border-[#23314C] font-mono text-[10px] font-medium text-[#23E2B8] tabular-nums">
                        {proj.aspectRatio}
                        {proj.resolution ? ` · ${proj.resolution}` : ''}
                      </span>

                      <div className="absolute inset-0 bg-[#090D16]/0 group-hover:bg-[#090D16]/25 transition-colors flex items-center justify-center">
                        <span className="opacity-0 group-hover:opacity-100 transition-opacity px-3 py-1.5 rounded-lg bg-[#23E2B8] text-[#090D16] text-xs font-semibold shadow-md">
                          Open Project
                        </span>
                      </div>
                    </button>

                    {/* Card Details */}
                    <div className="p-3.5 flex items-start justify-between gap-2 flex-1">
                      <button
                        type="button"
                        onClick={() => onOpenProject(proj.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <h3 className="font-display font-semibold text-sm text-[#EEF2F7] truncate group-hover:text-[#23E2B8] transition-colors">
                          {proj.name}
                        </h3>
                        <p className="text-[11px] text-[#93A3BD] mt-1 font-mono tabular-nums truncate">
                          {formatRelativeDate(proj.updatedAt)} · {proj.layerCount} layer
                          {proj.layerCount === 1 ? '' : 's'}
                        </p>
                        {proj.resolution && (
                          <p className="text-[10px] text-[#6E82A3] mt-0.5 font-mono tabular-nums">
                            {formatResolutionSummary(proj.aspectRatio, proj.resolution)}
                          </p>
                        )}
                      </button>

                      {/* Three-Dot Context Menu */}
                      <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={`Project options for ${proj.name}`}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            setMenuOpenId(isMenuOpen ? null : proj.id);
                          }}
                          className="h-8 w-8 rounded-lg inline-flex items-center justify-center text-[#93A3BD] hover:text-[#EEF2F7] hover:bg-[#182338] transition-colors"
                        >
                          <MoreVertical className="w-4 h-4" />
                        </button>

                        {isMenuOpen && (
                          <div
                            role="menu"
                            className="absolute right-0 bottom-full mb-1.5 w-44 rounded-xl bg-[#141E33] border border-[#2A3C5E] shadow-2xl py-1 z-30"
                          >
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpenId(null);
                                onOpenProject(proj.id);
                              }}
                              className="w-full px-3 py-2 text-left text-xs text-[#EEF2F7] hover:bg-[#1E2C47] flex items-center gap-2"
                            >
                              <FolderOpen className="w-3.5 h-3.5 text-[#23E2B8]" />
                              <span>Open Project</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={() => {
                                setMenuOpenId(null);
                                setRenameValue(proj.name);
                                setRenamingProject(proj);
                              }}
                              className="w-full px-3 py-2 text-left text-xs text-[#EEF2F7] hover:bg-[#1E2C47] flex items-center gap-2"
                            >
                              <Pencil className="w-3.5 h-3.5 text-[#38BDF8]" />
                              <span>Rename</span>
                            </button>
                            <button
                              type="button"
                              role="menuitem"
                              onClick={async () => {
                                setMenuOpenId(null);
                                await onDuplicateProject(proj.id);
                              }}
                              className="w-full px-3 py-2 text-left text-xs text-[#EEF2F7] hover:bg-[#1E2C47] flex items-center gap-2"
                            >
                              <Copy className="w-3.5 h-3.5 text-[#F59E22]" />
                              <span>Duplicate</span>
                            </button>
                            <div className="my-1 border-t border-[#23314C]" />
                            {isConfirmingDelete ? (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={async () => {
                                  setMenuOpenId(null);
                                  setConfirmDeleteId(null);
                                  await onDeleteProject(proj.id);
                                }}
                                className="w-full px-3 py-2 text-left text-xs font-semibold text-[#FCA5A5] bg-[#EF4444]/20 hover:bg-[#EF4444]/30 flex items-center gap-2"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-[#EF4444]" />
                                <span>Confirm Delete</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => setConfirmDeleteId(proj.id)}
                                className="w-full px-3 py-2 text-left text-xs text-[#FCA5A5] hover:bg-[#EF4444]/15 flex items-center gap-2"
                              >
                                <Trash2 className="w-3.5 h-3.5 text-[#EF4444]" />
                                <span>Delete</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>

      {/* New Project Modal */}
      {showNewModal && (
        <NewProjectModal
          defaultName={`Project ${projects.length + 1}`}
          onClose={() => setShowNewModal(false)}
          onCreate={(opts) => {
            setShowNewModal(false);
            onCreateProject(opts);
          }}
        />
      )}

      {/* Rename Project Modal (no window.prompt) */}
      {renamingProject && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rename project"
          onClick={(e) => {
            if (e.target === e.currentTarget) setRenamingProject(null);
          }}
        >
          <form
            onSubmit={handleRenameSubmit}
            className="w-full max-w-sm rounded-2xl bg-[#11192A] border border-[#23314C] p-5 space-y-4 shadow-2xl"
          >
            <h2 className="font-display font-semibold text-base text-[#EEF2F7]">
              Rename Project
            </h2>
            <input
              type="text"
              autoFocus
              aria-label="Updated project name"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#090D16] border border-[#23314C] text-sm text-[#EEF2F7] focus:outline-none focus:border-[#23E2B8]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenamingProject(null)}
                className="h-9 px-3.5 rounded-lg text-xs font-medium text-[#CBD5E1] hover:bg-[#182338]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 px-4 rounded-lg bg-[#23E2B8] hover:bg-[#3CEBC4] text-[#090D16] text-xs font-semibold"
              >
                Save Name
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
