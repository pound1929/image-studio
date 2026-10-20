import React, { useEffect, useState } from 'react';
import {
  X,
  Download,
  Archive,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  canvasToBlob,
  createBatchZipBlob,
  formatFilename,
  renderBatchCropItemToCanvas,
  renderCompositionToCanvas,
  renderMergeCropToCanvas,
  renderSmartDocCropToCanvas,
  triggerDownloadBlob,
} from '../modules/export-engine';
import {
  checkImageBUpscaleWarning,
  computeExpandedCanvasDimensions,
} from '../modules/merge-crop';
import { createFallbackDetection } from '../modules/document-detection';
import { ExportFormat } from '../types/studio';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ExportModal: React.FC<ExportModalProps> = ({ isOpen, onClose }) => {
  const {
    activeMode,
    activeCropSubMode,
    assets,
    activeAssetId,
    selectedBatchIds,
    layers,
    canvasWidth,
    canvasHeight,
    canvasPadding,
    canvasBackground,
    adjustments,
    batchCropConfig,
    smartDocResults,
    mergeCropConfig,
    exportConfig,
    updateExportConfig,
    setStatus,
    bumpExportSeq,
  } = useStudioStore();

  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const activeAsset = assets.find((a) => a.id === activeAssetId) || assets[0] || null;
  const assetA = assets.find((a) => a.id === mergeCropConfig.imageAId) || assets[0] || null;
  const assetB = assets.find((a) => a.id === mergeCropConfig.imageBId) || assets[1] || assets[0] || null;

  const assetsMap = React.useMemo(() => {
    const map = new Map();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const buildCurrentCanvas = React.useCallback(() => {
    if (activeMode === 'crop' && activeCropSubMode === 'merge' && assetA) {
      return renderMergeCropToCanvas(
        assetA,
        assetB,
        mergeCropConfig,
        exportConfig.format,
        exportConfig.jpegBackgroundColor
      );
    }
    if (activeMode === 'crop' && activeCropSubMode === 'batch' && activeAsset) {
      return renderBatchCropItemToCanvas(activeAsset, batchCropConfig);
    }
    if (activeMode === 'crop' && activeCropSubMode === 'smart-doc' && activeAsset) {
      return renderSmartDocCropToCanvas(
        activeAsset,
        smartDocResults[activeAsset.id] || createFallbackDetection(activeAsset.id)
      );
    }
    return renderCompositionToCanvas(
      canvasWidth,
      canvasHeight,
      canvasPadding,
      canvasBackground,
      layers,
      assetsMap,
      adjustments,
      exportConfig
    );
  }, [
    activeMode,
    activeCropSubMode,
    assetA,
    assetB,
    activeAsset,
    mergeCropConfig,
    batchCropConfig,
    smartDocResults,
    canvasWidth,
    canvasHeight,
    canvasPadding,
    canvasBackground,
    layers,
    assetsMap,
    adjustments,
    exportConfig,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const canvas = buildCurrentCanvas();
    canvasToBlob(canvas, exportConfig.format, exportConfig.quality)
      .then((blob) => {
        if (!cancelled) setEstimatedBytes(blob.size);
      })
      .catch(() => {
        if (!cancelled) setEstimatedBytes(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen, buildCurrentCanvas, exportConfig.format, exportConfig.quality]);

  if (!isOpen) return null;

  const nativeDimensions = (() => {
    if (activeMode === 'crop' && activeCropSubMode === 'merge' && assetA) {
      const dims = computeExpandedCanvasDimensions(
        assetA.width,
        assetA.height,
        mergeCropConfig.padding
      );
      return { w: dims.canvasWidth, h: dims.canvasHeight };
    }
    return { w: canvasWidth + canvasPadding * 2, h: canvasHeight + canvasPadding * 2 };
  })();

  const finalW = exportConfig.useOriginalDimensions ? nativeDimensions.w : exportConfig.width;
  const finalH = exportConfig.useOriginalDimensions ? nativeDimensions.h : exportConfig.height;

  const mergeUpscaleWarn =
    activeMode === 'crop' && activeCropSubMode === 'merge' && assetB
      ? checkImageBUpscaleWarning(mergeCropConfig.transformB, assetB.width, assetB.height)
      : { isUpscaled: false, scalePercent: 100, message: null };

  const handleSingleDownload = async () => {
    setIsExporting(true);
    try {
      const canvas = buildCurrentCanvas();
      const blob = await canvasToBlob(canvas, exportConfig.format, exportConfig.quality);
      const baseName =
        activeMode === 'crop' && activeCropSubMode === 'merge' && assetA
          ? `${assetA.name}_merged`
          : activeAsset?.name || 'composition';
      const filename = formatFilename(
        exportConfig.filenamePattern,
        baseName,
        0,
        exportConfig.format
      );
      triggerDownloadBlob(blob, filename);
      setStatus(`Exported ${filename} (${canvas.width}×${canvas.height}px)`);
      bumpExportSeq();
      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchZipDownload = async () => {
    setIsExporting(true);
    try {
      const targets = assets.filter((a) => selectedBatchIds.includes(a.id));
      const list = targets.length > 0 ? targets : assets;
      const items: Array<{ filename: string; blob: Blob }> = [];

      for (let i = 0; i < list.length; i++) {
        const asset = list[i];
        const c =
          activeMode === 'crop' && activeCropSubMode === 'smart-doc'
            ? renderSmartDocCropToCanvas(
                asset,
                smartDocResults[asset.id] || createFallbackDetection(asset.id)
              )
            : renderBatchCropItemToCanvas(asset, {
                ...batchCropConfig,
                outputFormat: exportConfig.format,
              });
        const blob = await canvasToBlob(c, exportConfig.format, exportConfig.quality);
        const filename = formatFilename(
          exportConfig.filenamePattern,
          asset.name,
          i,
          exportConfig.format
        );
        items.push({ filename, blob });
      }

      const zipBlob = await createBatchZipBlob(items);
      triggerDownloadBlob(zipBlob, `Image_Studio_Batch_${exportConfig.format.toUpperCase()}.zip`);
      setStatus(`Exported batch ZIP with ${items.length} images`);
      bumpExportSeq();
      onClose();
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 animate-[fade-in_180ms_ease-out]">
      <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-lg shadow-2xl overflow-hidden animate-[modal-pop_200ms_ease-out]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Download className="w-5 h-5 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">
                High-Resolution Export Pipeline
              </h2>
              <p className="text-[11px] text-slate-400">
                Renders directly from untouched original source assets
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
        <div className="p-5 space-y-4 text-xs">
          {/* Format Selector */}
          <div className="space-y-1.5">
            <span className="font-semibold text-slate-300">Output Format</span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'png', label: 'PNG', sub: 'Lossless + Alpha' },
                  { id: 'jpeg', label: 'JPEG', sub: 'Compact Photo' },
                  { id: 'webp', label: 'WebP', sub: 'Modern High-Eff' },
                ] as Array<{ id: ExportFormat; label: string; sub: string }>
              ).map((fmt) => (
                <button
                  key={fmt.id}
                  onClick={() => updateExportConfig({ format: fmt.id })}
                  className={`p-2.5 rounded-lg border text-left transition ${
                    exportConfig.format === fmt.id
                      ? 'bg-blue-600/20 border-blue-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="font-bold">{fmt.label}</div>
                  <div className="text-[10px] text-slate-400">{fmt.sub}</div>
                </button>
              ))}
            </div>
          </div>

          {/* Quality Slider for JPEG / WebP */}
          {exportConfig.format !== 'png' && (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Encoding Quality (Lossy Format)</span>
                <span className="font-mono font-semibold text-blue-300">
                  {Math.round(exportConfig.quality * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={exportConfig.quality}
                onChange={(e) =>
                  updateExportConfig({ quality: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>
          )}

          {exportConfig.format === 'jpeg' && (
            <div className="flex items-center justify-between p-2.5 rounded bg-slate-800/70 border border-slate-700">
              <span>JPEG Matte Background (for transparent areas)</span>
              <input
                type="color"
                value={exportConfig.jpegBackgroundColor}
                onChange={(e) =>
                  updateExportConfig({ jpegBackgroundColor: e.target.value })
                }
                className="w-8 h-6 bg-transparent cursor-pointer"
              />
            </div>
          )}

          {/* Dimensions */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 cursor-pointer font-medium text-slate-200">
              <input
                type="checkbox"
                checked={exportConfig.useOriginalDimensions}
                onChange={(e) =>
                  updateExportConfig({ useOriginalDimensions: e.target.checked })
                }
              />
              <span>
                Preserve Original Native Output Dimensions ({nativeDimensions.w} ×{' '}
                {nativeDimensions.h} px)
              </span>
            </label>

            {!exportConfig.useOriginalDimensions && (
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="text-slate-400">Custom Width (px)</span>
                  <input
                    type="number"
                    min={16}
                    value={exportConfig.width}
                    onChange={(e) =>
                      updateExportConfig({ width: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-400">Custom Height (px)</span>
                  <input
                    type="number"
                    min={16}
                    value={exportConfig.height}
                    onChange={(e) =>
                      updateExportConfig({ height: Number(e.target.value) })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Filename Pattern */}
          <div className="space-y-1 pt-2 border-t border-slate-800">
            <span className="text-slate-300">Filename Pattern</span>
            <input
              type="text"
              value={exportConfig.filenamePattern}
              onChange={(e) =>
                updateExportConfig({ filenamePattern: e.target.value })
              }
              className="w-full px-3 py-1.5 rounded bg-slate-800 border border-slate-700 text-white"
              placeholder="{name}_edited"
            />
          </div>

          {/* Summary & Quality Readout */}
          <div className="p-3 rounded-lg bg-slate-950 border border-slate-800 space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-400">Final Output Resolution:</span>
              <span className="font-mono font-semibold text-white">
                {finalW} × {finalH} px
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-400">Estimated File Size:</span>
              <span className="font-mono text-blue-300">
                {estimatedBytes
                  ? `${(estimatedBytes / 1024).toFixed(1)} KB`
                  : 'Calculating...'}
              </span>
            </div>
            {mergeUpscaleWarn.isUpscaled ? (
              <div className="flex items-start gap-1.5 text-amber-300 pt-1">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{mergeUpscaleWarn.message}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-emerald-400 pt-1">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Zero intermediate re-sampling • Full source fidelity</span>
              </div>
            )}
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-2.5 pt-2">
            <button
              onClick={handleSingleDownload}
              disabled={isExporting}
              className="flex-1 py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-2 shadow"
            >
              <Download className="w-4 h-4" />
              <span>Download Current Image</span>
            </button>

            <button
              onClick={handleBatchZipDownload}
              disabled={isExporting}
              className="py-2.5 px-4 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-semibold flex items-center justify-center gap-2"
              title="Export all selected images as a ZIP archive"
            >
              <Archive className="w-4 h-4 text-purple-400" />
              <span>Batch ZIP ({selectedBatchIds.length || assets.length})</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
