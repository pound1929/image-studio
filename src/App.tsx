import React, { useEffect, useRef, useState } from 'react';
import {
  Layers,
  Sliders,
  Crop,
  Image as ImageIcon,
  Wrench,
  X,
  Download,
} from 'lucide-react';
import { HeaderBar } from './components/HeaderBar';
import { LeftSidebar } from './components/LeftSidebar';
import { CentralWorkspace } from './components/CentralWorkspace';
import { RightInspector } from './components/RightInspector';
import { ProfileModal } from './components/ProfileModal';
import { ExportModal } from './components/ExportModal';
import { SettingsModal } from './components/SettingsModal';
import { useStudioStore } from './store/useStudioStore';
import { ParticleCanvas } from './components/ParticleCanvas';
import { createBuiltInSampleAssets, decodeImageFile } from './modules/image-import';
import { AppMode, SourceImageAsset } from './types/studio';

export function App() {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [isDraggingOver, setIsDraggingOver] = useState(false);

  // Desktop collapsible panels
  const [showLeftPanel, setShowLeftPanel] = useState(true);
  const [showRightPanel, setShowRightPanel] = useState(true);

  // Mobile bottom sheet state ('none' | 'assets' | 'inspector')
  const [mobileSheet, setMobileSheet] = useState<'none' | 'assets' | 'inspector'>('none');
  const [sheetDragY, setSheetDragY] = useState(0);
  const [sheetClosing, setSheetClosing] = useState(false);
  const sheetTouchY = useRef<number | null>(null);

  const closeMobileSheet = () => {
    if (sheetClosing) return;
    setSheetClosing(true);
    window.setTimeout(() => {
      setMobileSheet('none');
      setSheetClosing(false);
      setSheetDragY(0);
    }, 180);
  };

  const {
    activeMode,
    setMode,
    assets,
    layers,
    addAssets,
    initializePersistence,
    undo,
    redo,
    setError,
    statusMessage,
  } = useStudioStore();

  // Spark burst celebration whenever an export succeeds (status = "Exported ...")
  const [celebrateKey, setCelebrateKey] = useState(0);
  const lastStatusRef = useRef(statusMessage);
  useEffect(() => {
    if (statusMessage === lastStatusRef.current) return;
    lastStatusRef.current = statusMessage;
    if (statusMessage && /^exported/i.test(statusMessage)) {
      setCelebrateKey((k) => k + 1);
    }
  }, [statusMessage]);

  // Initialize IndexedDB profiles/session and load starter sample images once
  useEffect(() => {
    let mounted = true;
    const boot = async () => {
      try {
        await initializePersistence();
      } catch {
        // Ignore IndexedDB initialization errors
      }
      if (mounted && useStudioStore.getState().assets.length === 0) {
        const samples = await createBuiltInSampleAssets();
        if (mounted && samples.length > 0) {
          addAssets(samples);
        }
      }
    };
    boot();
    return () => {
      mounted = false;
    };
  }, []);

  // Global keyboard shortcuts (Ctrl+Z, Ctrl+Y, Ctrl+O) and Clipboard Paste
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          redo();
        } else {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        fileInputRef.current?.click();
      }
    };

    const handlePaste = async (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      const files: File[] = [];
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const f = items[i].getAsFile();
          if (f) files.push(f);
        }
      }
      if (files.length > 0) {
        await processIncomingFiles(files);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('paste', handlePaste);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('paste', handlePaste);
    };
  }, [undo, redo]);

  const processIncomingFiles = async (files: FileList | File[]) => {
    const decoded: SourceImageAsset[] = [];
    const errors: string[] = [];

    for (const file of Array.from(files)) {
      try {
        const asset = await decodeImageFile(file);
        decoded.push(asset);
      } catch (err) {
        errors.push(err instanceof Error ? err.message : `Failed to load ${file.name}`);
      }
    }

    if (decoded.length > 0) {
      addAssets(decoded);
    }
    if (errors.length > 0) {
      setError(errors.join(' | '));
    }
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processIncomingFiles(e.dataTransfer.files);
    }
  };

  const handleMobileModeSelect = (mode: AppMode) => {
    setMode(mode);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer?.types?.includes('Files')) {
          e.preventDefault();
          if (!isDraggingOver) setIsDraggingOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node)) return;
        setIsDraggingOver(false);
      }}
      onDrop={handleDrop}
      className="h-[100dvh] w-screen flex flex-col bg-slate-950 text-slate-100 overflow-hidden relative"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            processIncomingFiles(e.target.files);
            e.target.value = '';
          }
        }}
        className="hidden"
      />

      {isDraggingOver && (
        <div className="fixed inset-0 z-50 bg-blue-600/25 flex items-center justify-center pointer-events-none animate-[fade-in_150ms_ease-out]">
          <svg className="absolute inset-2 w-[calc(100%-1rem)] h-[calc(100%-1rem)]" aria-hidden="true">
            <rect
              x="1"
              y="1"
              width="calc(100% - 2px)"
              height="calc(100% - 2px)"
              rx="12"
              fill="none"
              stroke="#60a5fa"
              strokeWidth="2"
              strokeDasharray="10 6"
              className="anim-march"
              style={{ animation: 'march-ants 0.7s linear infinite' }}
            />
          </svg>
          <div className="px-6 py-4 rounded-xl bg-slate-900/95 border border-blue-500 text-lg font-bold text-white shadow-2xl anim-sparkle-in" style={{ animation: 'sparkle-in 200ms ease-out' }}>
            Drop Images Here to Import at Native Resolution
          </div>
        </div>
      )}

      {/* Top Application Header */}
      <HeaderBar
        onOpenFilesClick={() => fileInputRef.current?.click()}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        onOpenExportModal={() => setExportModalOpen(true)}
        onOpenSettingsModal={() => setSettingsModalOpen(true)}
        showLeftPanel={showLeftPanel}
        onToggleLeftPanel={() => setShowLeftPanel((v) => !v)}
        showRightPanel={showRightPanel}
        onToggleRightPanel={() => setShowRightPanel((v) => !v)}
      />

      {/* Main Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {celebrateKey > 0 && (
          <ParticleCanvas
            key={celebrateKey}
            variant="burst"
            origin={{ x: 0.5, y: 0.45 }}
            onDone={() => setCelebrateKey(0)}
            className="z-20"
          />
        )}
        {/* Desktop Left Sidebar */}
        {showLeftPanel && (
          <div className="hidden md:flex h-full shrink-0">
            <LeftSidebar onOpenFilesClick={() => fileInputRef.current?.click()} />
          </div>
        )}

        {/* Central Canvas Workspace */}
        <CentralWorkspace />

        {/* Desktop Right Inspector */}
        {showRightPanel && (
          <div className="hidden md:flex h-full shrink-0">
            <RightInspector />
          </div>
        )}

        {/* Mobile Slide-Up Bottom Sheet Drawer for Assets/Layers or Controls */}
        {mobileSheet !== 'none' && (
          <div className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm flex flex-col justify-end animate-[fade-in_180ms_ease-out]">
            <div
              className="flex-1"
              onClick={closeMobileSheet}
            />
            <div
              key={mobileSheet}
              className="h-[68dvh] bg-slate-900 border-t border-slate-700 rounded-t-2xl shadow-2xl flex flex-col overflow-hidden animate-[sheet-up_220ms_ease-out] pb-[env(safe-area-inset-bottom)]"
              style={{
                transform: sheetClosing ? 'translateY(100%)' : `translateY(${sheetDragY}px)`,
                transition: sheetTouchY.current === null ? 'transform 180ms ease-out' : 'none',
              }}
            >
              <div
                className="shrink-0 cursor-grab touch-none"
                onTouchStart={(e) => {
                  sheetTouchY.current = e.touches[0].clientY;
                }}
                onTouchMove={(e) => {
                  if (sheetTouchY.current === null) return;
                  const dy = e.touches[0].clientY - sheetTouchY.current;
                  setSheetDragY(Math.max(0, dy));
                }}
                onTouchEnd={() => {
                  if (sheetDragY > 80) {
                    closeMobileSheet();
                  } else {
                    setSheetDragY(0);
                  }
                  sheetTouchY.current = null;
                }}
                onTouchCancel={() => {
                  setSheetDragY(0);
                  sheetTouchY.current = null;
                }}
              >
                <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-slate-600" />
                <div className="px-4 py-2.5 border-b border-slate-800 flex items-center justify-between bg-slate-950/80">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-blue-500" />
                    <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
                      {mobileSheet === 'assets'
                        ? `Assets (${assets.length}) & Layers (${layers.length})`
                        : `${activeMode.toUpperCase()} Mode Controls`}
                    </span>
                  </div>
                  <button
                    onClick={closeMobileSheet}
                    className="p-2 -m-1 rounded-lg bg-slate-800 text-slate-300 hover:text-white"
                    aria-label="Close Drawer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {mobileSheet === 'assets' ? (
                  <LeftSidebar
                    isMobileSheet
                    onOpenFilesClick={() => fileInputRef.current?.click()}
                  />
                ) : (
                  <RightInspector isMobileSheet />
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Dedicated Mobile App Bottom Navigation & Sheet Bar (< md screens) */}
      <nav
        aria-label="Mobile App Navigation"
        className="md:hidden border-t border-slate-800 bg-slate-900 px-2 flex items-center justify-around shrink-0 z-30 select-none h-[calc(3.5rem+env(safe-area-inset-bottom))] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]"
      >
        <button
          onClick={() => handleMobileModeSelect('edit')}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition active:scale-[0.96] ${
            activeMode === 'edit' && mobileSheet === 'none'
              ? 'text-blue-400 bg-blue-500/15'
              : 'text-slate-400'
          }`}
        >
          <Layers className="w-4 h-4" />
          <span>Edit</span>
        </button>

        <button
          onClick={() => handleMobileModeSelect('smart')}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition active:scale-[0.96] ${
            activeMode === 'smart' && mobileSheet === 'none'
              ? 'text-blue-400 bg-blue-500/15'
              : 'text-slate-400'
          }`}
        >
          <Sliders className="w-4 h-4" />
          <span>Smart</span>
        </button>

        <button
          onClick={() => handleMobileModeSelect('crop')}
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition active:scale-[0.96] ${
            activeMode === 'crop' && mobileSheet === 'none'
              ? 'text-blue-400 bg-blue-500/15'
              : 'text-slate-400'
          }`}
        >
          <Crop className="w-4 h-4" />
          <span>Crop/Merge</span>
        </button>

        <div className="h-6 w-px bg-slate-800" />

        <button
          onClick={() =>
            setMobileSheet((cur) => (cur === 'assets' ? 'none' : 'assets'))
          }
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition active:scale-[0.96] ${
            mobileSheet === 'assets'
              ? 'text-emerald-300 bg-emerald-500/20 border border-emerald-500/40'
              : 'text-slate-300'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Assets ({assets.length})</span>
        </button>

        <button
          onClick={() =>
            setMobileSheet((cur) => (cur === 'inspector' ? 'none' : 'inspector'))
          }
          className={`flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition active:scale-[0.96] ${
            mobileSheet === 'inspector'
              ? 'text-purple-300 bg-purple-500/20 border border-purple-500/40'
              : 'text-slate-300'
          }`}
        >
          <Wrench className="w-4 h-4" />
          <span>Adjust</span>
        </button>

        <button
          onClick={() => setExportModalOpen(true)}
          className="flex flex-col items-center justify-center gap-0.5 min-w-[52px] px-2.5 py-2 rounded-lg text-[10px] font-medium transition text-blue-300"
        >
          <Download className="w-4 h-4" />
          <span>Export</span>
        </button>
      </nav>

      <ProfileModal
        isOpen={profileModalOpen}
        onClose={() => setProfileModalOpen(false)}
      />

      <ExportModal
        isOpen={exportModalOpen}
        onClose={() => setExportModalOpen(false)}
      />

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
      />
    </div>
  );
}

export default App;
