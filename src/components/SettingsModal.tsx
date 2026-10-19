import React from 'react';
import {
  X,
  Settings,
  Keyboard,
  ShieldCheck,
  HardDrive,
  Monitor,
  Sliders,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    theme,
    toggleTheme,
    showGridOverlay,
    enableSnapping,
    mergeCropConfig,
    updateMergeConfig,
    linkedConfig,
    setLinkedConfig,
  } = useStudioStore();

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-[fade-in_180ms_ease-out]">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] animate-[modal-pop_200ms_ease-out]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                Studio Settings, Shortcuts & Privacy
              </h2>
              <p className="text-[11px] text-slate-400">
                Configure workspace behavior, snapping, rulers, and review keyboard shortcuts
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 -m-1 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 text-xs">
          {/* Workspace Preferences */}
          <div className="space-y-3">
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
              <Monitor className="w-3.5 h-3.5 text-blue-400" />
              <span>Workspace & Visual Guides</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              <label className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Dark Mode Theme</span>
                <input
                  type="checkbox"
                  checked={theme === 'dark'}
                  onChange={toggleTheme}
                />
              </label>

              <label className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Global Grid Overlay</span>
                <input
                  type="checkbox"
                  checked={showGridOverlay}
                  onChange={(e) =>
                    useStudioStore.setState({ showGridOverlay: e.target.checked })
                  }
                />
              </label>

              <label className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Edge & Center Snapping</span>
                <input
                  type="checkbox"
                  checked={enableSnapping}
                  onChange={(e) =>
                    useStudioStore.setState({ enableSnapping: e.target.checked })
                  }
                />
              </label>

              <label className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Merge Studio Pixel Rulers</span>
                <input
                  type="checkbox"
                  checked={mergeCropConfig.showRulers}
                  onChange={(e) =>
                    updateMergeConfig({ showRulers: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between">
              <span>Arrow Key Nudge Step Increment (Merge Crop)</span>
              <select
                value={mergeCropConfig.stepIncrement}
                onChange={(e) =>
                  updateMergeConfig({ stepIncrement: Number(e.target.value) })
                }
                className="px-2.5 py-1 rounded bg-slate-900 border border-slate-700 text-white"
              >
                <option value={1}>1 px (Fine Sub-Millimeter)</option>
                <option value={5}>5 px (Medium Step)</option>
                <option value={10}>10 px (Coarse Step)</option>
              </select>
            </div>
          </div>

          {/* Smart Adjustment Coupling Granular Controls */}
          <div className="space-y-2.5 pt-3 border-t border-slate-800">
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
              <Sliders className="w-3.5 h-3.5 text-purple-400" />
              <span>Linked Adjustment Coupling Rules</span>
            </div>

            <div className="space-y-1.5">
              <label className="flex items-center justify-between p-2 rounded bg-slate-800/40">
                <span>Couple Brightness & Exposure Automatically</span>
                <input
                  type="checkbox"
                  checked={linkedConfig.linkBrightnessExposure}
                  onChange={(e) =>
                    setLinkedConfig({ linkBrightnessExposure: e.target.checked })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-2 rounded bg-slate-800/40">
                <span>Preserve Highlight & Shadow Detail During Contrast Adjustments</span>
                <input
                  type="checkbox"
                  checked={linkedConfig.linkContrastHighlightsShadows}
                  onChange={(e) =>
                    setLinkedConfig({
                      linkContrastHighlightsShadows: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between p-2 rounded bg-slate-800/40">
                <span>Couple Temperature & Tint for White-Balance Compensation</span>
                <input
                  type="checkbox"
                  checked={linkedConfig.linkTemperatureTint}
                  onChange={(e) =>
                    setLinkedConfig({ linkTemperatureTint: e.target.checked })
                  }
                />
              </label>
            </div>
          </div>

          {/* Keyboard Shortcuts Reference (desktop only — no physical keyboard on mobile) */}
          <div className="space-y-2.5 pt-3 border-t border-slate-800 hidden md:block">
            <div className="flex items-center gap-1.5 font-semibold uppercase tracking-wider text-slate-400">
              <Keyboard className="w-3.5 h-3.5 text-emerald-400" />
              <span>Keyboard Shortcuts</span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-[11px]">
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Open Images</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Ctrl + O
                </kbd>
              </div>
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Paste from Clipboard</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Ctrl + V
                </kbd>
              </div>
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Undo Operation</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Ctrl + Z
                </kbd>
              </div>
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Redo Operation</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Ctrl + Y
                </kbd>
              </div>
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Nudge Active Image/Layer</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Arrow Keys
                </kbd>
              </div>
              <div className="p-2 rounded bg-slate-800/50 flex justify-between">
                <span className="text-slate-300">Fast Nudge (10× Step)</span>
                <kbd className="px-1.5 py-0.5 rounded bg-slate-950 text-blue-300 font-mono">
                  Shift + Arrows
                </kbd>
              </div>
            </div>
          </div>

          {/* Security & Privacy Notice */}
          <div className="p-3 rounded-lg bg-emerald-950/30 border border-emerald-700/40 space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-emerald-300">
              <ShieldCheck className="w-4 h-4" />
              <span>Local Browser Processing & Privacy</span>
            </div>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              All image decoding, pixel adjustments, document detection, perspective warping, and
              high-resolution exports execute 100% locally in your browser. Images are never uploaded
              to external servers.
            </p>
            <div className="flex items-center gap-1.5 text-[10px] text-slate-400 pt-1">
              <HardDrive className="w-3.5 h-3.5" />
              <span>
                Profiles and session preferences are stored locally in IndexedDB (ImageStudioDB).
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
