import React from 'react';
import {
  Layers,
  Sliders,
  Crop,
  FolderOpen,
  Undo2,
  Redo2,
  Bookmark,
  Download,
  Sun,
  Moon,
  RotateCcw,
  SplitSquareHorizontal,
  ShieldCheck,
  Settings,
  PanelLeft,
  PanelRight,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { AppMode } from '../types/studio';

interface HeaderBarProps {
  onOpenFilesClick: () => void;
  onOpenProfileModal: () => void;
  onOpenExportModal: () => void;
  onOpenSettingsModal: () => void;
  showLeftPanel: boolean;
  onToggleLeftPanel: () => void;
  showRightPanel: boolean;
  onToggleRightPanel: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  onOpenFilesClick,
  onOpenProfileModal,
  onOpenExportModal,
  onOpenSettingsModal,
  showLeftPanel,
  onToggleLeftPanel,
  showRightPanel,
  onToggleRightPanel,
}) => {
  const {
    activeMode,
    setMode,
    theme,
    toggleTheme,
    past,
    future,
    undo,
    redo,
    revertProjectToOriginal,
    showCompare,
    setShowCompare,
    profiles,
    activeProfileId,
    assets,
  } = useStudioStore();

  const studioEmpty = assets.length === 0;

  const activeProfile = profiles.find((p) => p.id === activeProfileId);

  const modes: Array<{ id: AppMode; label: string; shortLabel: string; icon: React.ReactNode }> = [
    { id: 'edit', label: 'Edit Mode', shortLabel: 'Edit', icon: <Layers className="w-4 h-4" /> },
    { id: 'smart', label: 'Smart Enhance', shortLabel: 'Smart', icon: <Sliders className="w-4 h-4" /> },
    { id: 'crop', label: 'Crop & Align', shortLabel: 'Crop', icon: <Crop className="w-4 h-4" /> },
  ];

  return (
    <header className="h-12 md:h-14 border-b border-slate-800 bg-slate-900 text-slate-100 px-2.5 md:px-4 flex items-center justify-between gap-2 select-none shrink-0 z-30 overflow-x-auto">
      {/* Left: Brand, Sidebar Toggle & File Actions */}
      <div className="flex items-center gap-1.5 md:gap-2.5 min-w-0 shrink-0">
        <button
          onClick={onToggleLeftPanel}
          className={`hidden md:flex p-1.5 rounded-md border transition ${
            showLeftPanel
              ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
          }`}
          title="Toggle Left Assets & Layers Panel"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 pr-1.5 md:pr-2.5 md:border-r border-slate-800">
          <div className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm shadow-blue-500/30 font-bold text-white text-xs md:text-sm shrink-0">
            IS
          </div>
          <div className="min-w-0 hidden sm:block">
            <div className="font-semibold text-xs md:text-sm tracking-tight leading-none flex items-center gap-1">
              <span className="truncate">Image Studio</span>
              <span className="hidden sm:inline-block text-[9px] font-semibold px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                PRO
              </span>
            </div>
            <div className="hidden xl:flex text-[10px] text-slate-400 items-center gap-1 mt-0.5">
              <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
              <span className="truncate">Local Browser Pipeline</span>
            </div>
          </div>
        </div>

        <button
          onClick={onOpenFilesClick}
          className={`flex items-center gap-1.5 px-2.5 py-2 md:py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-100 border transition shrink-0 active:scale-[0.96] ${
            studioEmpty ? 'border-blue-500/60 anim-pulse-ring' : 'border-slate-700'
          }`}
          style={studioEmpty ? { animation: 'pulse-ring 1.8s ease-out infinite' } : undefined}
          title="Open or add images (Ctrl+O or Drag & Drop)"
        >
          <FolderOpen className="w-3.5 h-3.5 text-blue-400" />
          <span className="hidden sm:inline">Open</span>
        </button>

        <div className="flex items-center gap-0.5 bg-slate-800/80 p-0.5 rounded-md border border-slate-800 shrink-0">
          <button
            onClick={undo}
            disabled={past.length === 0}
            className="h-10 w-10 md:h-auto md:w-auto md:p-1.5 flex items-center justify-center rounded hover:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition"
            title={`Undo (Ctrl+Z) — ${past.length} steps`}
            aria-label="Undo"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={redo}
            disabled={future.length === 0}
            className="h-10 w-10 md:h-auto md:w-auto md:p-1.5 flex items-center justify-center rounded hover:bg-slate-700 disabled:opacity-35 disabled:pointer-events-none transition"
            title={`Redo (Ctrl+Y) — ${future.length} steps`}
            aria-label="Redo"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={revertProjectToOriginal}
            className="h-10 w-10 md:h-auto md:w-auto md:p-1.5 flex items-center justify-center rounded hover:bg-slate-700 text-amber-300 transition"
            title="Revert all changes back to untouched original source image"
            aria-label="Revert to Original"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Three Primary Modes (Desktop & Tablet) */}
      <nav
        aria-label="Editing Modes"
        className="hidden md:flex items-center bg-slate-950 p-1 rounded-lg border border-slate-800 gap-1 shrink-0"
      >
        {modes.map((m) => {
          const isActive = activeMode === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setMode(m.id)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition active:scale-[0.96] ${
                isActive
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900'
              }`}
            >
              {m.icon}
              <span className="hidden lg:inline">{m.label}</span>
              <span className="lg:hidden">{m.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Right: Compare, Profiles, Theme, Settings, Export & Inspector Toggle */}
      <div className="flex items-center gap-1.5 md:gap-2 shrink-0">
        <button
          onClick={() => setShowCompare(!showCompare)}
          className={`flex items-center gap-1.5 px-2 md:px-2.5 py-2 md:py-1.5 rounded-md text-xs font-medium border transition active:scale-[0.96] ${
            showCompare
              ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
              : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
          }`}
          title="Toggle Before / After Comparison View"
        >
          <SplitSquareHorizontal className="w-3.5 h-3.5" />
          <span className="hidden lg:inline">Compare</span>
        </button>

        <button
          onClick={onOpenProfileModal}
          className="flex items-center gap-1.5 px-2 md:px-2.5 py-2 md:py-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 border border-slate-700 transition"
          title="Save / Load / Import / Export Profiles"
        >
          <Bookmark className="w-3.5 h-3.5 text-purple-400" />
          <span className="hidden xl:inline max-w-[110px] truncate">
            {activeProfile ? activeProfile.name : 'Profiles'}
          </span>
        </button>

        <button
          onClick={toggleTheme}
          className="h-10 w-10 md:h-auto md:w-auto md:p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition flex items-center justify-center"
          title={`Switch to ${theme === 'dark' ? 'Light' : 'Dark'} Theme`}
          aria-label="Toggle Theme"
        >
          {theme === 'dark' ? (
            <Sun className="w-3.5 h-3.5 text-amber-400" />
          ) : (
            <Moon className="w-3.5 h-3.5 text-blue-300" />
          )}
        </button>

        <button
          onClick={onOpenSettingsModal}
          className="h-10 w-10 md:h-auto md:w-auto md:p-2 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 transition flex items-center justify-center"
          title="Studio Settings & Keyboard Shortcuts"
          aria-label="Settings"
        >
          <Settings className="w-3.5 h-3.5 text-slate-300" />
        </button>

        <button
          onClick={onOpenExportModal}
          className="hidden md:flex items-center gap-1.5 px-2.5 md:px-3.5 py-2 md:py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 text-xs font-semibold text-white shadow-sm shadow-blue-900/40 transition active:scale-[0.96]"
          title="Export High-Resolution Output or Batch ZIP"
        >
          <Download className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Export</span>
        </button>

        <button
          onClick={onToggleRightPanel}
          className={`hidden md:flex p-1.5 rounded-md border transition ${
            showRightPanel
              ? 'bg-blue-600/20 border-blue-500/40 text-blue-300'
              : 'bg-slate-800 border-slate-700 text-slate-400 hover:text-white'
          }`}
          title="Toggle Right Controls Inspector Panel"
        >
          <PanelRight className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
