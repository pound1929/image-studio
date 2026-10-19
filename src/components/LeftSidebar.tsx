import React from 'react';
import {
  Image as ImageIcon,
  Layers,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
  Plus,
  CheckSquare,
  Square,
  Frame,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

interface LeftSidebarProps {
  onOpenFilesClick: () => void;
  isMobileSheet?: boolean;
}

export const LeftSidebar: React.FC<LeftSidebarProps> = ({
  onOpenFilesClick,
  isMobileSheet = false,
}) => {
  const {
    activeMode,
    activeCropSubMode,
    assets,
    activeAssetId,
    selectAsset,
    selectedBatchIds,
    toggleBatchSelect,
    selectAllBatch,
    layers,
    activeLayerId,
    selectLayer,
    updateLayer,
    reorderLayer,
    duplicateLayer,
    removeLayer,
    addImageLayerFromAsset,
    mergeCropConfig,
    setMergeImageA,
    setMergeImageB,
  } = useStudioStore();

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <aside
      className={`${
        isMobileSheet
          ? 'w-full h-full'
          : 'w-64 lg:w-72 border-r border-slate-800 h-full'
      } bg-slate-900/95 text-slate-200 flex flex-col shrink-0 select-none overflow-hidden`}
    >
      {/* Section 1: Source Images Queue */}
      <div className="p-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-blue-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Source Assets ({assets.length})
          </span>
        </div>
        <div className="flex items-center gap-1">
          {activeMode === 'crop' && activeCropSubMode !== 'merge' && (
            <button
              onClick={() => selectAllBatch(selectedBatchIds.length < assets.length)}
              className={`text-[11px] px-2 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 transition ${isMobileSheet ? 'py-1.5' : 'py-0.5'}`}
            >
              {selectedBatchIds.length === assets.length ? 'None' : 'All'}
            </button>
          )}
          <button
            onClick={onOpenFilesClick}
            className={`flex items-center gap-1 text-[11px] px-2 rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 transition ${isMobileSheet ? 'py-1.5' : 'py-0.5'}`}
          >
            <Plus className="w-3 h-3" />
            <span>Add</span>
          </button>
        </div>
      </div>

      <div className="p-2.5 space-y-2 overflow-y-auto max-h-[48%] border-b border-slate-800">
        {assets.map((asset) => {
          const isSelected = asset.id === activeAssetId;
          const isBatchChecked = selectedBatchIds.includes(asset.id);
          const isMergeA = mergeCropConfig.imageAId === asset.id;
          const isMergeB = mergeCropConfig.imageBId === asset.id;

          return (
            <div
              key={asset.id}
              onClick={() => selectAsset(asset.id)}
              className={`group p-2 rounded-lg border transition cursor-pointer flex flex-col gap-2 ${
                isSelected
                  ? 'bg-blue-600/15 border-blue-500/60'
                  : 'bg-slate-800/50 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="flex items-center gap-2.5">
                {activeMode === 'crop' && activeCropSubMode !== 'merge' && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleBatchSelect(asset.id);
                    }}
                    className={`text-slate-400 hover:text-blue-400 ${isMobileSheet ? 'p-2' : ''}`}
                    title="Select for Batch Processing"
                  >
                    {isBatchChecked ? (
                      <CheckSquare className="w-4 h-4 text-blue-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>
                )}

                <img
                  src={asset.dataUrl}
                  alt={asset.name}
                  className="w-12 h-12 rounded object-cover bg-slate-950 border border-slate-700 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium text-slate-100 truncate">{asset.name}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    {asset.width} × {asset.height} px
                  </div>
                  <div className="text-[10px] text-slate-500">{formatSize(asset.fileSize)} • Native</div>
                </div>
              </div>

              {/* Contextual quick actions per mode */}
              {activeMode === 'edit' && (
                <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-800/80">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      addImageLayerFromAsset(asset.id);
                    }}
                    className={`text-[11px] px-2 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 flex items-center gap-1 transition ${isMobileSheet ? 'py-2' : 'py-0.5'}`}
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add as Layer</span>
                  </button>
                </div>
              )}

              {activeMode === 'crop' && activeCropSubMode === 'merge' && (
                <div className="flex items-center gap-1.5 pt-1 border-t border-slate-800/80">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMergeImageA(asset.id);
                    }}
                    className={`flex-1 text-[11px] ${isMobileSheet ? 'py-2' : 'py-1'} rounded font-medium flex items-center justify-center gap-1 transition ${
                      isMergeA
                        ? 'bg-emerald-600 text-white'
                        : 'bg-emerald-950/40 hover:bg-emerald-900/40 text-emerald-300 border border-emerald-800/50'
                    }`}
                  >
                    <Frame className="w-3 h-3" />
                    <span>{isMergeA ? 'Image A (Base)' : 'Set Image A'}</span>
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setMergeImageB(asset.id);
                    }}
                    className={`flex-1 text-[11px] ${isMobileSheet ? 'py-2' : 'py-1'} rounded font-medium flex items-center justify-center gap-1 transition ${
                      isMergeB
                        ? 'bg-purple-600 text-white'
                        : 'bg-purple-950/40 hover:bg-purple-900/40 text-purple-300 border border-purple-800/50'
                    }`}
                  >
                    <Layers className="w-3 h-3" />
                    <span>{isMergeB ? 'Image B (Overlay)' : 'Set Image B'}</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Section 2: Layer Stack (Edit & Smart Mode) or Merge Summary */}
      <div className="p-3 border-b border-slate-800 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-purple-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            {activeMode === 'crop' && activeCropSubMode === 'merge'
              ? 'Merge Asset Roles'
              : `Composition Layers (${layers.length})`}
          </span>
        </div>
      </div>

      <div className="flex-1 p-2.5 overflow-y-auto space-y-1.5">
        {activeMode === 'crop' && activeCropSubMode === 'merge' ? (
          <div className="space-y-2 text-xs">
            <div className="p-2.5 rounded-lg bg-emerald-950/30 border border-emerald-700/40">
              <div className="font-semibold text-emerald-300 flex items-center justify-between">
                <span>Image A (Base Frame)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20">Reference</span>
              </div>
              {(() => {
                const a = assets.find((x) => x.id === mergeCropConfig.imageAId);
                return a ? (
                  <div className="mt-1 text-slate-300 text-[11px]">
                    <div>{a.name}</div>
                    <div className="text-slate-400">
                      Source: {a.width} × {a.height} px • Pos: ({mergeCropConfig.transformA.x},{' '}
                      {mergeCropConfig.transformA.y})
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 text-slate-400">Select an asset above as Image A</div>
                );
              })()}
            </div>

            <div className="p-2.5 rounded-lg bg-purple-950/30 border border-purple-700/40">
              <div className="font-semibold text-purple-300 flex items-center justify-between">
                <span>Image B (Secondary)</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20">Movable</span>
              </div>
              {(() => {
                const b = assets.find((x) => x.id === mergeCropConfig.imageBId);
                return b ? (
                  <div className="mt-1 text-slate-300 text-[11px]">
                    <div>{b.name}</div>
                    <div className="text-slate-400">
                      Source: {b.width} × {b.height} px • Pos: ({mergeCropConfig.transformB.x},{' '}
                      {mergeCropConfig.transformB.y})
                    </div>
                  </div>
                ) : (
                  <div className="mt-1 text-slate-400">Select an asset above as Image B</div>
                );
              })()}
            </div>
          </div>
        ) : (
          [...layers].reverse().map((layer) => {
            const isSelected = layer.id === activeLayerId;
            return (
              <div
                key={layer.id}
                onClick={() => selectLayer(layer.id)}
                className={`p-2 rounded-md border text-xs transition cursor-pointer ${
                  isSelected
                    ? 'bg-blue-600/20 border-blue-500/60 text-white'
                    : 'bg-slate-800/40 border-slate-800 text-slate-300 hover:bg-slate-800/80'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { visible: !layer.visible }, true);
                      }}
                      className={`text-slate-400 hover:text-white ${isMobileSheet ? 'p-1.5' : 'p-1'}`}
                      title={layer.visible ? 'Hide Layer' : 'Show Layer'}
                    >
                      {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-600" />}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        updateLayer(layer.id, { locked: !layer.locked }, true);
                      }}
                      className={`text-slate-400 hover:text-white ${isMobileSheet ? 'p-1.5' : 'p-1'}`}
                      title={layer.locked ? 'Unlock Layer' : 'Lock Layer'}
                    >
                      {layer.locked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-400" />
                      ) : (
                        <Unlock className="w-3.5 h-3.5 text-slate-500" />
                      )}
                    </button>
                    <span className="truncate font-medium">{layer.name}</span>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        reorderLayer(layer.id, 'up');
                      }}
                      className={`${isMobileSheet ? 'p-2' : 'p-1'} hover:bg-slate-700 rounded`}
                      title="Bring Forward"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        reorderLayer(layer.id, 'down');
                      }}
                      className={`${isMobileSheet ? 'p-2' : 'p-1'} hover:bg-slate-700 rounded`}
                      title="Send Backward"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        duplicateLayer(layer.id);
                      }}
                      className={`${isMobileSheet ? 'p-2' : 'p-1'} hover:bg-slate-700 rounded`}
                      title="Duplicate Layer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        removeLayer(layer.id);
                      }}
                      className={`${isMobileSheet ? 'p-2' : 'p-1'} hover:bg-red-500/20 text-red-400 rounded`}
                      title="Delete Layer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Layer Opacity Slider */}
                <div className="mt-2 flex items-center gap-2 text-[11px] text-slate-400">
                  <span>Opacity</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={layer.opacity}
                    onChange={(e) => updateLayer(layer.id, { opacity: Number(e.target.value) })}
                    onClick={(e) => e.stopPropagation()}
                    className="flex-1 h-1 bg-slate-700 rounded-lg cursor-pointer"
                  />
                  <span className="w-8 text-right">{layer.opacity}%</span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
};
