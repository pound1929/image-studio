import React, { useRef, useState } from 'react';
import {
  Move,
  Crop,
  Paintbrush,
  Eraser,
  Type,
  Square,
  Minus,
  RotateCw,
  RotateCcw,
  FlipHorizontal,
  FlipVertical,
  AlignLeft,
  AlignCenterHorizontal,
  AlignRight,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  Sparkles,
  Link2,
  Plus,
  Trash2,
  Download,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  XCircle,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { BUILT_IN_PRESETS } from '../modules/filter-presets';
import {
  AspectRatioOption,
  DocEnhancementMode,
  ImageAdjustments,
  SmartCropBoundaryMode,
} from '../types/studio';
import {
  checkImageBUpscaleWarning,
  computeExpandedCanvasDimensions,
} from '../modules/merge-crop';
import { createFallbackDetection } from '../modules/document-detection';
import {
  canvasToBlob,
  createBatchZipBlob,
  formatFilename,
  renderBatchCropItemToCanvas,
  renderSmartDocCropToCanvas,
  triggerDownloadBlob,
} from '../modules/export-engine';

const SLIDER_DEFINITIONS: Array<{
  key: keyof ImageAdjustments;
  label: string;
  min: number;
  max: number;
  group: 'Light' | 'Color' | 'Detail & Effects';
}> = [
  { key: 'brightness', label: 'Brightness', min: -100, max: 100, group: 'Light' },
  { key: 'exposure', label: 'Exposure', min: -100, max: 100, group: 'Light' },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100, group: 'Light' },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100, group: 'Light' },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100, group: 'Light' },
  { key: 'whites', label: 'Whites', min: -100, max: 100, group: 'Light' },
  { key: 'blacks', label: 'Blacks', min: -100, max: 100, group: 'Light' },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100, group: 'Color' },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100, group: 'Color' },
  { key: 'temperature', label: 'Temperature', min: -100, max: 100, group: 'Color' },
  { key: 'tint', label: 'Tint', min: -100, max: 100, group: 'Color' },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, group: 'Detail & Effects' },
  { key: 'clarity', label: 'Clarity', min: -100, max: 100, group: 'Detail & Effects' },
  { key: 'fade', label: 'Fade', min: 0, max: 100, group: 'Detail & Effects' },
  { key: 'vignette', label: 'Vignette', min: -100, max: 100, group: 'Detail & Effects' },
];

interface RightInspectorProps {
  isMobileSheet?: boolean;
}

export const RightInspector: React.FC<RightInspectorProps> = ({ isMobileSheet = false }) => {
  const {
    activeMode,
    activeCropSubMode,
    activeTool,
    setTool,
    assets,
    activeAssetId,
    selectedBatchIds,
    layers,
    activeLayerId,
    updateLayer,
    alignLayerToCanvas,
    rotateActiveContext,
    flipActiveContext,
    addTextLayer,
    addShapeLayer,
    canvasWidth,
    canvasHeight,
    setCanvasDimensions,
    cropCanvasToRect,
    canvasPadding,
    setCanvasPadding,
    canvasBackground,
    setCanvasBackground,
    brushColor,
    brushSize,
    setBrushSettings,
    adjustments,
    setAdjustment,
    resetSingleAdjustment,
    resetAllAdjustments,
    linkedConfig,
    setLinkedConfig,
    activePresetId,
    customPresets,
    applyPreset,
    runAutoEnhanceOnActiveAsset,
    saveCustomPreset,
    deleteCustomPreset,
    batchCropConfig,
    updateBatchCropConfig,
    applyAspectRatioToBatch,
    smartDocResults,
    updateSmartDocResult,
    runBatchSmartDocDetection,
    mergeCropConfig,
    updateMergePadding,
    updateMergeConfig,
    updateMergeTransformA,
    updateMergeTransformB,
    alignMergeImage,
    mergeTemplates,
    saveMergeTemplate,
    applyMergeTemplate,
    deleteMergeTemplate,
    isProcessing,
    processingProgress,
    setProcessing,
    setStatus,
    bumpExportSeq,
  } = useStudioStore();

  const [newPresetName, setNewPresetName] = useState('');
  const [newTemplateName, setNewTemplateName] = useState('');
  const [presetCategoryFilter, setPresetCategoryFilter] = useState<string>('All');
  const [editCropRect, setEditCropRect] = useState({ x: 0, y: 0, width: 800, height: 600 });
  const [batchItemStates, setBatchItemStates] = useState<Record<string, 'pending' | 'processing' | 'done' | 'cancelled'>>({});
  const cancelBatchRef = useRef(false);

  const activeLayer = layers.find((l) => l.id === activeLayerId) || null;
  const activeAsset = assets.find((a) => a.id === activeAssetId) || assets[0] || null;
  const assetA = assets.find((a) => a.id === mergeCropConfig.imageAId) || assets[0] || null;
  const assetB = assets.find((a) => a.id === mergeCropConfig.imageBId) || assets[1] || assets[0] || null;

  const handleBatchZipExport = async (isSmartDoc = false) => {
    const targets = assets.filter((a) => selectedBatchIds.includes(a.id));
    const list = targets.length > 0 ? targets : assets;
    if (list.length === 0) return;

    cancelBatchRef.current = false;
    const initStates: Record<string, 'pending' | 'processing' | 'done' | 'cancelled'> = {};
    list.forEach((a) => {
      initStates[a.id] = 'pending';
    });
    setBatchItemStates(initStates);
    setProcessing(true, 5);

    try {
      const zipItems: Array<{ filename: string; blob: Blob }> = [];
      for (let i = 0; i < list.length; i++) {
        if (cancelBatchRef.current) {
          setStatus('Batch processing cancelled by user');
          return;
        }
        const asset = list[i];
        setBatchItemStates((prev) => ({ ...prev, [asset.id]: 'processing' }));
        // Yield to UI thread so progress & cancel button remain responsive
        await new Promise((r) => setTimeout(r, 20));

        const canvas = isSmartDoc
          ? renderSmartDocCropToCanvas(
              asset,
              smartDocResults[asset.id] || createFallbackDetection(asset.id)
            )
          : renderBatchCropItemToCanvas(asset, batchCropConfig);

        const fmt = isSmartDoc ? 'png' : batchCropConfig.outputFormat;
        const blob = await canvasToBlob(canvas, fmt, 0.92);
        const filename = formatFilename(
          isSmartDoc ? '{name}_doc_crop' : batchCropConfig.namingPattern,
          asset.name,
          i,
          fmt
        );
        zipItems.push({ filename, blob });
        setBatchItemStates((prev) => ({ ...prev, [asset.id]: 'done' }));
        setProcessing(true, Math.round(((i + 1) / list.length) * 90));
      }

      if (!cancelBatchRef.current) {
        const zipBlob = await createBatchZipBlob(zipItems);
        triggerDownloadBlob(
          zipBlob,
          isSmartDoc ? 'Smart_Document_Crop_Batch.zip' : 'Batch_Cropped_Images.zip'
        );
        setStatus(`Exported ${zipItems.length} images as ZIP archive`);
        bumpExportSeq();
      }
    } finally {
      setProcessing(false, 0);
    }
  };

  return (
    <aside
      className={`${
        isMobileSheet
          ? 'w-full h-full'
          : 'w-72 lg:w-80 border-l border-slate-800 h-full'
      } bg-slate-900/95 text-slate-200 flex flex-col shrink-0 select-none overflow-y-auto`}
    >
      {/* ===================================================================== */}
      {/* MODE A: EDIT MODE INSPECTOR                                           */}
      {/* ===================================================================== */}
      {activeMode === 'edit' && (
        <div className="p-3.5 space-y-5 text-xs">
          {/* Tool Palette */}
          <div>
            <div className="font-semibold uppercase tracking-wider text-slate-400 mb-2">
              Editing Tools
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => setTool('move')}
                className={`p-2 rounded border flex flex-col items-center gap-1 transition ${
                  activeTool === 'move'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Move className="w-4 h-4" />
                <span>Move / Scale</span>
              </button>
              <button
                onClick={() => {
                  setEditCropRect({
                    x: Math.round(canvasWidth * 0.1),
                    y: Math.round(canvasHeight * 0.1),
                    width: Math.round(canvasWidth * 0.8),
                    height: Math.round(canvasHeight * 0.8),
                  });
                  setTool('crop');
                }}
                className={`p-2 rounded border flex flex-col items-center gap-1 transition ${
                  activeTool === 'crop'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Crop className="w-4 h-4" />
                <span>Crop Canvas</span>
              </button>
              <button
                onClick={() => setTool('brush')}
                className={`p-2 rounded border flex flex-col items-center gap-1 transition ${
                  activeTool === 'brush'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Paintbrush className="w-4 h-4" />
                <span>Brush</span>
              </button>
              <button
                onClick={() => setTool('eraser')}
                className={`p-2 rounded border flex flex-col items-center gap-1 transition ${
                  activeTool === 'eraser'
                    ? 'bg-blue-600 text-white border-blue-500'
                    : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <Eraser className="w-4 h-4" />
                <span>Eraser</span>
              </button>
              <button
                onClick={() => addTextLayer()}
                className="p-2 rounded border bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800 flex flex-col items-center gap-1 transition"
              >
                <Type className="w-4 h-4 text-emerald-400" />
                <span>Add Text</span>
              </button>
              <button
                onClick={() => addShapeLayer('rect')}
                className="p-2 rounded border bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800 flex flex-col items-center gap-1 transition"
              >
                <Square className="w-4 h-4 text-purple-400" />
                <span>Rectangle</span>
              </button>
              <button
                onClick={() => addShapeLayer('line')}
                className="p-2 rounded border bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800 flex flex-col items-center gap-1 transition"
              >
                <Minus className="w-4 h-4 text-amber-400" />
                <span>Line Shape</span>
              </button>
            </div>

            {activeTool === 'crop' && (
              <div className="mt-3 p-2.5 rounded-lg bg-blue-950/30 border border-blue-600/40 space-y-2">
                <div className="font-semibold text-blue-300">Non-Destructive Canvas Crop</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Crop X (px)</span>
                    <input
                      type="number"
                      min={0}
                      value={editCropRect.x}
                      onChange={(e) =>
                        setEditCropRect({ ...editCropRect, x: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Crop Y (px)</span>
                    <input
                      type="number"
                      min={0}
                      value={editCropRect.y}
                      onChange={(e) =>
                        setEditCropRect({ ...editCropRect, y: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Crop Width (px)</span>
                    <input
                      type="number"
                      min={16}
                      value={editCropRect.width}
                      onChange={(e) =>
                        setEditCropRect({ ...editCropRect, width: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    />
                  </label>
                  <label className="space-y-0.5">
                    <span className="text-[10px] text-slate-400">Crop Height (px)</span>
                    <input
                      type="number"
                      min={16}
                      value={editCropRect.height}
                      onChange={(e) =>
                        setEditCropRect({ ...editCropRect, height: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700"
                    />
                  </label>
                </div>
                <div className="flex gap-1.5 pt-1">
                  <button
                    onClick={() =>
                      cropCanvasToRect(
                        editCropRect.x,
                        editCropRect.y,
                        editCropRect.width,
                        editCropRect.height
                      )
                    }
                    className="flex-1 py-1.5 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold"
                  >
                    Apply Crop
                  </button>
                  <button
                    onClick={() => setTool('move')}
                    className="px-3 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {(activeTool === 'brush' || activeTool === 'eraser') && (
              <div className="mt-3 p-2.5 rounded-lg bg-slate-800/60 border border-slate-700 space-y-2">
                <div className="flex items-center justify-between">
                  <span>Stroke Color</span>
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushSettings(e.target.value, brushSize)}
                    className="w-7 h-6 rounded cursor-pointer bg-transparent"
                  />
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span>Brush Size ({brushSize}px)</span>
                  <input
                    type="range"
                    min={2}
                    max={48}
                    value={brushSize}
                    onChange={(e) => setBrushSettings(brushColor, Number(e.target.value))}
                    className="w-32"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Transform & Alignment */}
          <div className="pt-3 border-t border-slate-800 space-y-3">
            <div className="font-semibold uppercase tracking-wider text-slate-400">
              Layer Transform & Alignment
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              <button
                onClick={() => rotateActiveContext(-90)}
                className="p-2 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1"
                title="Rotate 90° Counterclockwise"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="text-[10px]">-90°</span>
              </button>
              <button
                onClick={() => rotateActiveContext(90)}
                className="p-2 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1"
                title="Rotate 90° Clockwise"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="text-[10px]">+90°</span>
              </button>
              <button
                onClick={() => flipActiveContext('h')}
                className="p-2 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1"
                title="Flip Horizontal"
              >
                <FlipHorizontal className="w-3.5 h-3.5" />
                <span className="text-[10px]">Flip H</span>
              </button>
              <button
                onClick={() => flipActiveContext('v')}
                className="p-2 rounded bg-slate-800 hover:bg-slate-700 flex flex-col items-center gap-1"
                title="Flip Vertical"
              >
                <FlipVertical className="w-3.5 h-3.5" />
                <span className="text-[10px]">Flip V</span>
              </button>
            </div>

            {activeLayer && (
              <>
                <div className="grid grid-cols-6 gap-1">
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'left')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Align Left Edge"
                  >
                    <AlignLeft className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'center-h')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Center Horizontally"
                  >
                    <AlignCenterHorizontal className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'right')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Align Right Edge"
                  >
                    <AlignRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'top')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Align Top Edge"
                  >
                    <AlignStartVertical className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'center-v')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Center Vertically"
                  >
                    <AlignCenterVertical className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => alignLayerToCanvas(activeLayer.id, 'bottom')}
                    className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 flex justify-center"
                    title="Align Bottom Edge"
                  >
                    <AlignEndVertical className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Layer X (px)</span>
                    <input
                      type="number"
                      value={activeLayer.x}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { x: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Layer Y (px)</span>
                    <input
                      type="number"
                      value={activeLayer.y}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { y: Number(e.target.value) })
                      }
                      className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Width (px)</span>
                    <input
                      type="number"
                      min={1}
                      value={activeLayer.width}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { width: Number(e.target.value) }, true)
                      }
                      className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] text-slate-400">Height (px)</span>
                    <input
                      type="number"
                      min={1}
                      value={activeLayer.height}
                      onChange={(e) =>
                        updateLayer(activeLayer.id, { height: Number(e.target.value) }, true)
                      }
                      className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                    />
                  </label>
                </div>

                {activeLayer.type === 'text' && (
                  <div className="p-2.5 rounded-lg bg-slate-800/60 border border-slate-700 space-y-2">
                    <div className="font-semibold text-emerald-300">Text Overlay Settings</div>
                    <input
                      type="text"
                      value={activeLayer.text || ''}
                      onChange={(e) => updateLayer(activeLayer.id, { text: e.target.value })}
                      className="w-full px-2 py-1 rounded bg-slate-900 border border-slate-700 text-white"
                      placeholder="Enter text..."
                    />
                    <div className="flex items-center justify-between gap-2">
                      <span>Font Size ({activeLayer.fontSize || 32}px)</span>
                      <input
                        type="range"
                        min={12}
                        max={120}
                        value={activeLayer.fontSize || 32}
                        onChange={(e) =>
                          updateLayer(activeLayer.id, { fontSize: Number(e.target.value) })
                        }
                        className="w-28"
                      />
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Color</span>
                      <input
                        type="color"
                        value={activeLayer.fontColor || '#ffffff'}
                        onChange={(e) =>
                          updateLayer(activeLayer.id, { fontColor: e.target.value })
                        }
                        className="w-7 h-6 bg-transparent"
                      />
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Independent Canvas Dimensions & Padding */}
          <div className="pt-3 border-t border-slate-800 space-y-3">
            <div className="font-semibold uppercase tracking-wider text-slate-400">
              Canvas Size & Padding
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Canvas W (px)</span>
                <input
                  type="number"
                  min={16}
                  value={canvasWidth}
                  onChange={(e) => setCanvasDimensions(Number(e.target.value), canvasHeight)}
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Canvas H (px)</span>
                <input
                  type="number"
                  min={16}
                  value={canvasHeight}
                  onChange={(e) => setCanvasDimensions(canvasWidth, Number(e.target.value))}
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
                />
              </label>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-300">Uniform Padding ({canvasPadding}px)</span>
              <input
                type="range"
                min={0}
                max={250}
                value={canvasPadding}
                onChange={(e) => setCanvasPadding(Number(e.target.value))}
                className="w-32"
              />
            </div>

            <div className="flex items-center justify-between">
              <span className="text-slate-300">Canvas Background</span>
              <div className="flex items-center gap-1.5">
                {['transparent', '#ffffff', '#000000', '#1e293b'].map((bg) => (
                  <button
                    key={bg}
                    onClick={() => setCanvasBackground(bg)}
                    className={`px-2 py-0.5 rounded text-[11px] border ${
                      canvasBackground === bg
                        ? 'border-blue-400 bg-blue-500/20 text-white'
                        : 'border-slate-700 bg-slate-800 text-slate-400'
                    }`}
                  >
                    {bg === 'transparent' ? 'Transp' : bg}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE B: SMART PHOTO ENHANCEMENT INSPECTOR                             */}
      {/* ===================================================================== */}
      {activeMode === 'smart' && (
        <div className="p-3.5 space-y-5 text-xs">
          {/* Quick Actions: Auto Enhance + Reset */}
          <div className="flex items-center gap-2">
            <button
              onClick={runAutoEnhanceOnActiveAsset}
              className="flex-1 py-2 px-3 rounded-lg bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-semibold flex items-center justify-center gap-1.5 shadow"
            >
              <Sparkles className="w-4 h-4" />
              <span>Auto Enhance</span>
            </button>
            <button
              onClick={resetAllAdjustments}
              className="py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 font-medium"
            >
              Reset All
            </button>
          </div>

          {/* 5.2 Linked Adjustment Engine Toggle */}
          <div className="p-2.5 rounded-lg bg-slate-800/70 border border-slate-700/80 space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold text-blue-300">
                <Link2 className="w-4 h-4" />
                <span>Linked Adjustment Engine</span>
              </div>
              <input
                type="checkbox"
                checked={linkedConfig.enabled}
                onChange={(e) => setLinkedConfig({ enabled: e.target.checked })}
                className="rounded cursor-pointer"
              />
            </div>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Coordinates Brightness/Exposure, preserves Highlight/Shadow detail on Contrast shifts,
              and balances Tint with Temperature.
            </p>
          </div>

          {/* 5.3 Built-in & Custom Filter Presets */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold uppercase tracking-wider text-slate-400">
                Filter Presets
              </span>
              <select
                value={presetCategoryFilter}
                onChange={(e) => setPresetCategoryFilter(e.target.value)}
                className="bg-slate-800 border border-slate-700 rounded px-2 py-0.5 text-[11px]"
              >
                <option value="All">All Categories</option>
                <option value="Natural">Natural</option>
                <option value="Portrait">Portrait</option>
                <option value="Landscape">Landscape</option>
                <option value="Creative">Creative</option>
                <option value="Custom">Custom</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-1.5 max-h-44 overflow-y-auto pr-1">
              {[...BUILT_IN_PRESETS, ...customPresets]
                .filter(
                  (p) => presetCategoryFilter === 'All' || p.category === presetCategoryFilter
                )
                .map((preset) => {
                  const isActive = activePresetId === preset.id;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => applyPreset(preset)}
                      className={`p-2 rounded border text-left cursor-pointer flex items-center justify-between transition ${
                        isActive
                          ? 'bg-blue-600/25 border-blue-500 text-white'
                          : 'bg-slate-800/60 border-slate-800 hover:border-slate-700 text-slate-300'
                      }`}
                    >
                      <div className="truncate">
                        <div className="font-medium truncate">{preset.name}</div>
                        <div className="text-[10px] text-slate-400">{preset.category}</div>
                      </div>
                      {preset.isCustom && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCustomPreset(preset.id);
                          }}
                          className="p-1 text-red-400 hover:bg-red-500/20 rounded"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  );
                })}
            </div>

            {/* Save Custom Preset */}
            <div className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                placeholder="Save current as preset..."
                className="flex-1 px-2.5 py-1 rounded bg-slate-800 border border-slate-700 text-slate-100"
              />
              <button
                onClick={() => {
                  saveCustomPreset(newPresetName);
                  setNewPresetName('');
                }}
                className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-medium flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </div>
          </div>

          {/* 5.1 All 15 Adjustment Sliders */}
          <div className="space-y-4 pt-2 border-t border-slate-800">
            {(['Light', 'Color', 'Detail & Effects'] as const).map((groupName) => (
              <div key={groupName} className="space-y-2.5">
                <div className="font-semibold uppercase tracking-wider text-slate-400">
                  {groupName}
                </div>
                {SLIDER_DEFINITIONS.filter((s) => s.group === groupName).map((slider) => {
                  const val = adjustments[slider.key];
                  return (
                    <div key={slider.key} className="space-y-1">
                      <div className="flex items-center justify-between">
                        <span
                          onDoubleClick={() => resetSingleAdjustment(slider.key)}
                          className="text-slate-300 cursor-pointer hover:text-white"
                          title="Double-click to reset to 0"
                        >
                          {slider.label}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={slider.min}
                            max={slider.max}
                            value={val}
                            onChange={(e) =>
                              setAdjustment(slider.key, Number(e.target.value))
                            }
                            className="w-12 px-1 py-0.5 text-right rounded bg-slate-800 border border-slate-700 text-[11px] font-mono text-slate-200"
                          />
                          {val !== 0 && (
                            <button
                              onClick={() => resetSingleAdjustment(slider.key)}
                              className="text-[10px] text-slate-400 hover:text-blue-400"
                              title="Reset slider"
                            >
                              ↺
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="range"
                        min={slider.min}
                        max={slider.max}
                        value={val}
                        onDoubleClick={() => resetSingleAdjustment(slider.key)}
                        onChange={(e) => setAdjustment(slider.key, Number(e.target.value))}
                        className="w-full h-1.5 bg-slate-800 rounded-lg cursor-pointer"
                      />
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODE C: CROP MODE INSPECTORS (6.1 BATCH, 6.2 SMART DOC, 6.3 MERGE)    */}
      {/* ===================================================================== */}
      {activeMode === 'crop' && activeCropSubMode === 'batch' && (
        <div className="p-3.5 space-y-4 text-xs">
          <div className="font-semibold uppercase tracking-wider text-slate-400">
            6.1 Batch Crop Configuration
          </div>

          <div className="space-y-2">
            <span className="text-slate-300 font-medium">Predefined Aspect Ratios</span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                ['original', '1:1', '4:3', '3:2', '16:9', '9:16', '4:5', 'custom'] as AspectRatioOption[]
              ).map((r) => (
                <button
                  key={r}
                  onClick={() => applyAspectRatioToBatch(r)}
                  className={`py-1.5 px-2 rounded border text-center font-medium transition ${
                    batchCropConfig.ratio === r
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-slate-800 border-slate-700 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {batchCropConfig.ratio === 'custom' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-slate-400">Custom Ratio W</span>
                <input
                  type="number"
                  min={1}
                  value={batchCropConfig.customRatioW}
                  onChange={(e) =>
                    applyAspectRatioToBatch(
                      'custom',
                      Number(e.target.value),
                      batchCropConfig.customRatioH
                    )
                  }
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700"
                />
              </label>
              <label className="space-y-1">
                <span className="text-slate-400">Custom Ratio H</span>
                <input
                  type="number"
                  min={1}
                  value={batchCropConfig.customRatioH}
                  onChange={(e) =>
                    applyAspectRatioToBatch(
                      'custom',
                      batchCropConfig.customRatioW,
                      Number(e.target.value)
                    )
                  }
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700"
                />
              </label>
            </div>
          )}

          {/* Batch Strategy */}
          <div className="space-y-1.5 pt-2 border-t border-slate-800">
            <span className="text-slate-300 font-medium">Batch Positioning Strategy</span>
            <select
              value={batchCropConfig.strategy}
              onChange={(e) =>
                updateBatchCropConfig({
                  strategy: e.target.value as 'same-geometry' | 'individual-position',
                })
              }
              className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700 text-slate-100"
            >
              <option value="same-geometry">
                A. Same Normalized Crop Geometry Across All Images
              </option>
              <option value="individual-position">
                B. Shared Aspect Ratio with Individual Image Positioning
              </option>
            </select>
            <p className="text-[11px] text-slate-400">
              Coordinates are normalized (0..1) relative to each image&apos;s native pixel dimensions
              so images are never stretched.
            </p>
          </div>

          {/* Output Format & Naming */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <label className="block space-y-1">
              <span className="text-slate-300">Output Format</span>
              <select
                value={batchCropConfig.outputFormat}
                onChange={(e) =>
                  updateBatchCropConfig({
                    outputFormat: e.target.value as 'png' | 'jpeg' | 'webp',
                  })
                }
                className="w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700"
              >
                <option value="png">PNG (Lossless)</option>
                <option value="jpeg">JPEG</option>
                <option value="webp">WebP</option>
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-slate-300">Naming Pattern</span>
              <input
                type="text"
                value={batchCropConfig.namingPattern}
                onChange={(e) => updateBatchCropConfig({ namingPattern: e.target.value })}
                className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700"
              />
            </label>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Optional Target W (px)</span>
                <input
                  type="number"
                  min={0}
                  placeholder="Auto"
                  value={batchCropConfig.targetWidth || ''}
                  onChange={(e) =>
                    updateBatchCropConfig({
                      targetWidth: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] text-slate-400">Optional Target H (px)</span>
                <input
                  type="number"
                  min={0}
                  placeholder="Auto"
                  value={batchCropConfig.targetHeight || ''}
                  onChange={(e) =>
                    updateBatchCropConfig({
                      targetHeight: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                  className="w-full px-2 py-1 rounded bg-slate-800 border border-slate-700"
                />
              </label>
            </div>
          </div>

          {Object.keys(batchItemStates).length > 0 && (
            <div className="p-2 rounded bg-slate-800/60 border border-slate-700 space-y-1 max-h-28 overflow-y-auto">
              <div className="text-[10px] font-semibold uppercase text-slate-400">
                Per-Image Batch Status
              </div>
              {assets.map((a) => {
                const st = batchItemStates[a.id];
                if (!st) return null;
                return (
                  <div key={a.id} className="flex items-center justify-between text-[11px]">
                    <span className="truncate max-w-[160px] text-slate-300">{a.name}</span>
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                        st === 'done'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : st === 'processing'
                          ? 'bg-blue-500/20 text-blue-300'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {st}
                    </span>
                  </div>
                );
              })}
            </div>
          )}

          <div className="flex gap-2">
            <button
              onClick={() => handleBatchZipExport(false)}
              disabled={isProcessing}
              className="flex-1 py-2.5 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-2 shadow"
            >
              <Download className="w-4 h-4" />
              <span>
                {isProcessing
                  ? `Processing (${processingProgress}%)...`
                  : `Export Batch ZIP (${selectedBatchIds.length || assets.length})`}
              </span>
            </button>
            {isProcessing && (
              <button
                onClick={() => {
                  cancelBatchRef.current = true;
                }}
                className="px-3 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white font-semibold flex items-center gap-1"
                title="Cancel Batch Operation"
              >
                <XCircle className="w-4 h-4" />
                <span>Cancel</span>
              </button>
            )}
          </div>
        </div>
      )}

      {activeMode === 'crop' && activeCropSubMode === 'smart-doc' && activeAsset && (
        <div className="p-3.5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold uppercase tracking-wider text-slate-400">
              6.2 Smart Document Scanner
            </span>
            <button
              onClick={runBatchSmartDocDetection}
              className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 flex items-center gap-1"
            >
              <RefreshCw className="w-3 h-3" />
              <span>Re-Scan All</span>
            </button>
          </div>

          {(() => {
            const det =
              smartDocResults[activeAsset.id] || createFallbackDetection(activeAsset.id);
            return (
              <>
                <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    {det.confidence >= 0.6 ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-amber-400" />
                    )}
                    <span>Boundary Detection Confidence</span>
                  </div>
                  <span className="font-mono font-bold text-emerald-300">
                    {Math.round(det.confidence * 100)}%
                  </span>
                </div>

                {/* Boundary Mode Selection */}
                <div className="space-y-1.5">
                  <span className="text-slate-300 font-medium">Crop Target Region</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'document', label: 'Doc Corners' },
                        { id: 'text', label: 'Text Bounds' },
                        { id: 'manual', label: 'Manual Box' },
                      ] as Array<{ id: SmartCropBoundaryMode; label: string }>
                    ).map((m) => (
                      <button
                        key={m.id}
                        onClick={() =>
                          updateSmartDocResult(activeAsset.id, { boundaryMode: m.id })
                        }
                        className={`py-1.5 px-2 rounded border font-medium ${
                          det.boundaryMode === m.id
                            ? 'bg-blue-600 border-blue-500 text-white'
                            : 'bg-slate-800 border-slate-700 text-slate-300'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {det.boundaryMode === 'text' && (
                  <div className="space-y-1">
                    <div className="flex justify-between">
                      <span>Text Safe Margin</span>
                      <span>{Math.round(det.textMargin * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={0.15}
                      step={0.01}
                      value={det.textMargin}
                      onChange={(e) =>
                        updateSmartDocResult(activeAsset.id, {
                          textMargin: Number(e.target.value),
                        })
                      }
                      className="w-full"
                    />
                  </div>
                )}

                {/* Manual Corner Fine-Tuning */}
                {det.boundaryMode === 'document' && (
                  <div className="p-2.5 rounded-lg bg-slate-800/50 border border-slate-800 space-y-2">
                    <div className="font-medium text-slate-300">
                      Perspective Corner Coordinates (Normalized 0..1)
                    </div>
                    {(['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'] as const).map(
                      (label, idx) => (
                        <div key={label} className="flex items-center justify-between gap-2">
                          <span className="text-[11px] text-slate-400 w-24">{label}</span>
                          <input
                            type="number"
                            step={0.01}
                            min={0}
                            max={1}
                            value={det.corners[idx].x}
                            onChange={(e) => {
                              const nextCorners = [...det.corners] as typeof det.corners;
                              nextCorners[idx] = {
                                ...nextCorners[idx],
                                x: Number(e.target.value),
                              };
                              updateSmartDocResult(activeAsset.id, { corners: nextCorners });
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px]"
                          />
                          <input
                            type="number"
                            step={0.01}
                            min={0}
                            max={1}
                            value={det.corners[idx].y}
                            onChange={(e) => {
                              const nextCorners = [...det.corners] as typeof det.corners;
                              nextCorners[idx] = {
                                ...nextCorners[idx],
                                y: Number(e.target.value),
                              };
                              updateSmartDocResult(activeAsset.id, { corners: nextCorners });
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 font-mono text-[11px]"
                          />
                        </div>
                      )
                    )}
                  </div>
                )}

                {/* Orientation & Deskew */}
                <div className="space-y-2 pt-2 border-t border-slate-800">
                  <div className="flex items-center justify-between">
                    <span>Deskew Fine Angle ({det.deskewAngle}°)</span>
                    <button
                      onClick={() => updateSmartDocResult(activeAsset.id, { deskewAngle: 0 })}
                      className="text-[11px] text-blue-400"
                    >
                      Reset
                    </button>
                  </div>
                  <input
                    type="range"
                    min={-15}
                    max={15}
                    step={0.5}
                    value={det.deskewAngle}
                    onChange={(e) =>
                      updateSmartDocResult(activeAsset.id, {
                        deskewAngle: Number(e.target.value),
                      })
                    }
                    className="w-full"
                  />
                </div>

                {/* Document Enhancement Mode */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800">
                  <span className="text-slate-300 font-medium">Document Filter Mode</span>
                  <select
                    value={det.enhancement}
                    onChange={(e) =>
                      updateSmartDocResult(activeAsset.id, {
                        enhancement: e.target.value as DocEnhancementMode,
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded bg-slate-800 border border-slate-700"
                  >
                    <option value="original">Original Color</option>
                    <option value="grayscale">Grayscale Document</option>
                    <option value="high-contrast">High-Contrast Document</option>
                    <option value="bw">Black & White Crisp Ink</option>
                    <option value="shadow-reduction">Shadow Reduction</option>
                  </select>
                </div>

                <button
                  onClick={() => handleBatchZipExport(true)}
                  className="w-full py-2.5 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-2 shadow"
                >
                  <Download className="w-4 h-4" />
                  <span>Batch Export Scanned Documents (ZIP)</span>
                </button>
              </>
            );
          })()}
        </div>
      )}

      {/* ===================================================================== */}
      {/* 6.3 MERGE CROP — TWO-IMAGE ALIGNMENT STUDIO INSPECTOR                 */}
      {/* ===================================================================== */}
      {activeMode === 'crop' && activeCropSubMode === 'merge' && (
        <div className="p-3.5 space-y-4 text-xs">
          <div className="font-semibold uppercase tracking-wider text-purple-300">
            6.3 Merge Crop & Two-Image Alignment
          </div>

          {/* Source vs Expanded Dimensions Readout */}
          {assetA && (
            <div className="p-2.5 rounded-lg bg-slate-800/80 border border-slate-700 space-y-1 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-400">Image A Native:</span>
                <span className="font-mono text-emerald-300">
                  {assetA.width} × {assetA.height} px
                </span>
              </div>
              {assetB && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Image B Native:</span>
                  <span className="font-mono text-purple-300">
                    {assetB.width} × {assetB.height} px
                  </span>
                </div>
              )}
              {(() => {
                const dims = computeExpandedCanvasDimensions(
                  assetA.width,
                  assetA.height,
                  mergeCropConfig.padding
                );
                return (
                  <div className="flex justify-between pt-1 border-t border-slate-700 font-semibold">
                    <span className="text-slate-200">Expanded Canvas:</span>
                    <span className="font-mono text-blue-300">
                      {dims.canvasWidth} × {dims.canvasHeight} px
                    </span>
                  </div>
                );
              })()}
            </div>
          )}

          {/* Four-Sided Canvas Padding Around Image A */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-300">Four-Sided Canvas Padding</span>
              <select
                value={mergeCropConfig.padding.unit}
                onChange={(e) =>
                  updateMergePadding({ unit: e.target.value as 'px' | 'percent' })
                }
                className="bg-slate-800 border border-slate-700 rounded px-2 py-0.5 text-[11px]"
              >
                <option value="px">Pixels (px)</option>
                <option value="percent">Percent (%)</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
                <label key={side} className="space-y-1">
                  <span className="text-[11px] text-slate-400 capitalize">
                    Padding {side} ({mergeCropConfig.padding.unit})
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={mergeCropConfig.padding[side]}
                    onChange={(e) =>
                      updateMergePadding({ [side]: Math.max(0, Number(e.target.value)) })
                    }
                    className={`w-full px-2 ${isMobileSheet ? 'py-1.5' : 'py-1'} rounded bg-slate-800 border border-slate-700 font-mono`}
                  />
                </label>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-slate-400">Added Area Fill</span>
              <div className="flex gap-1">
                {(['transparent', '#ffffff', '#000000'] as const).map((c) => (
                  <button
                    key={c}
                    onClick={() => updateMergeConfig({ backgroundColor: c })}
                    title={c === 'transparent' ? 'Transparent' : c}
                    className={`h-7 min-w-[36px] px-2 rounded text-[11px] border flex items-center justify-center ${
                      mergeCropConfig.backgroundColor === c
                        ? 'bg-blue-600/30 border-blue-400'
                        : 'bg-slate-800 border-slate-700'
                    }`}
                  >
                    {c === 'transparent' ? (
                      <span className="text-slate-300">Transp</span>
                    ) : (
                      <span
                        className="w-4 h-4 rounded-sm border border-slate-500/60"
                        style={{ backgroundColor: c }}
                      />
                    )}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Reference Mode & Alignment Aids */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <span className="font-semibold text-slate-300">Reference Alignment Mode</span>
            <select
              value={mergeCropConfig.referenceMode}
              onChange={(e) =>
                updateMergeConfig({
                  referenceMode: e.target.value as typeof mergeCropConfig.referenceMode,
                })
              }
              className="w-full px-2 py-1.5 rounded bg-slate-800 border border-slate-700"
            >
              <option value="b-to-a">Align Image B to Image A Frame</option>
              <option value="both-to-canvas">Align Both to Expanded Canvas</option>
              <option value="a-to-b">Align Image A to Image B</option>
              <option value="fix-a">Keep Image A Fixed While Moving Image B</option>
            </select>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <label className="p-2 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Snap Guides</span>
                <input
                  type="checkbox"
                  checked={mergeCropConfig.enableSnap}
                  onChange={(e) => updateMergeConfig({ enableSnap: e.target.checked })}
                />
              </label>
              <label className="p-2 rounded-lg bg-slate-800/60 border border-slate-700/80 flex items-center justify-between cursor-pointer">
                <span>Difference Blend</span>
                <input
                  type="checkbox"
                  checked={mergeCropConfig.differencePreview}
                  onChange={(e) =>
                    updateMergeConfig({ differencePreview: e.target.checked })
                  }
                />
              </label>
            </div>
          </div>

          {/* Image B Precise Positioning & Quick Alignment Controls */}
          <div className="space-y-2.5 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-purple-300">
                Image B Controls (Secondary)
              </span>
              <label className="flex items-center justify-between gap-1 px-2 py-1 rounded-lg bg-slate-800/60 border border-slate-700/80 text-[11px] text-slate-300 cursor-pointer">
                <span>Lock B</span>
                <input
                  type="checkbox"
                  checked={mergeCropConfig.transformB.locked}
                  onChange={(e) =>
                    updateMergeTransformB({ locked: e.target.checked })
                  }
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { cmd: 'align-left', label: 'Left' },
                  { cmd: 'center-h', label: 'Center H' },
                  { cmd: 'align-right', label: 'Right' },
                  { cmd: 'align-top', label: 'Top' },
                  { cmd: 'center-v', label: 'Center V' },
                  { cmd: 'align-bottom', label: 'Bottom' },
                  { cmd: 'match-width', label: 'Match W' },
                  { cmd: 'match-height', label: 'Match H' },
                  { cmd: 'fit-inside', label: 'Fit Frame' },
                  { cmd: 'fill-frame', label: 'Fill Frame' },
                  { cmd: 'reset', label: 'Reset' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.cmd}
                  onClick={() => alignMergeImage('B', btn.cmd)}
                  className={`${isMobileSheet ? 'py-1.5' : 'py-1'} px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700/80`}
                >
                  {btn.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <span className="text-[11px] text-slate-400">X Coord (px)</span>
                <input
                  type="number"
                  value={mergeCropConfig.transformB.x}
                  onChange={(e) =>
                    updateMergeTransformB({ x: Number(e.target.value) }, true)
                  }
                  className={`w-full px-2 ${isMobileSheet ? 'py-1.5' : 'py-1'} rounded bg-slate-800 border border-slate-700 font-mono`}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-slate-400">Y Coord (px)</span>
                <input
                  type="number"
                  value={mergeCropConfig.transformB.y}
                  onChange={(e) =>
                    updateMergeTransformB({ y: Number(e.target.value) }, true)
                  }
                  className={`w-full px-2 ${isMobileSheet ? 'py-1.5' : 'py-1'} rounded bg-slate-800 border border-slate-700 font-mono`}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-slate-400">Width (px)</span>
                <input
                  type="number"
                  min={1}
                  value={mergeCropConfig.transformB.width}
                  onChange={(e) =>
                    updateMergeTransformB({ width: Number(e.target.value) }, true)
                  }
                  className={`w-full px-2 ${isMobileSheet ? 'py-1.5' : 'py-1'} rounded bg-slate-800 border border-slate-700 font-mono`}
                />
              </label>
              <label className="space-y-0.5">
                <span className="text-[11px] text-slate-400">Height (px)</span>
                <input
                  type="number"
                  min={1}
                  value={mergeCropConfig.transformB.height}
                  onChange={(e) =>
                    updateMergeTransformB({ height: Number(e.target.value) }, true)
                  }
                  className={`w-full px-2 ${isMobileSheet ? 'py-1.5' : 'py-1'} rounded bg-slate-800 border border-slate-700 font-mono`}
                />
              </label>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between">
                <span>Image B Opacity</span>
                <span>{mergeCropConfig.transformB.opacity}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={100}
                value={mergeCropConfig.transformB.opacity}
                onChange={(e) =>
                  updateMergeTransformB({ opacity: Number(e.target.value) })
                }
                className="w-full"
              />
            </div>

            {assetB && (
              <div className="text-[11px] text-slate-400">
                {(() => {
                  const w = checkImageBUpscaleWarning(
                    mergeCropConfig.transformB,
                    assetB.width,
                    assetB.height
                  );
                  return w.isUpscaled ? (
                    <span className="text-amber-300 font-medium">{w.message}</span>
                  ) : (
                    <span className="text-emerald-400">
                      Native Quality Preserved ({w.scalePercent}% of source resolution)
                    </span>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Image A Positioning Controls */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-emerald-300">
                Image A Controls (Base Frame)
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  { cmd: 'align-left', label: 'Left' },
                  { cmd: 'center-h', label: 'Center H' },
                  { cmd: 'align-right', label: 'Right' },
                  { cmd: 'align-top', label: 'Top' },
                  { cmd: 'center-v', label: 'Center V' },
                  { cmd: 'align-bottom', label: 'Bottom' },
                  { cmd: 'reset', label: 'Reset' },
                ] as const
              ).map((b) => (
                <button
                  key={b.cmd}
                  onClick={() => alignMergeImage('A', b.cmd)}
                  className={`${isMobileSheet ? 'py-1.5' : 'py-1'} px-1.5 rounded bg-slate-800 hover:bg-slate-700 text-[11px] text-slate-200 border border-slate-700/80`}
                >
                  {b.label}
                </button>
              ))}
            </div>
          </div>

          {/* Saved Merge Templates */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <span className="font-semibold text-slate-300">Reusable Merge Templates</span>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {mergeTemplates.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => applyMergeTemplate(tpl)}
                  className="p-2 rounded bg-slate-800/70 hover:bg-slate-800 border border-slate-700/80 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <div className="font-medium text-slate-200">{tpl.name}</div>
                    <div className="text-[10px] text-slate-400">
                      Pad: L{tpl.padding.left} R{tpl.padding.right} T{tpl.padding.top} B
                      {tpl.padding.bottom} ({tpl.padding.unit})
                    </div>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteMergeTemplate(tpl.id);
                    }}
                    className="p-1 text-red-400 hover:bg-red-500/20 rounded"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-1.5">
              <input
                type="text"
                value={newTemplateName}
                onChange={(e) => setNewTemplateName(e.target.value)}
                placeholder="Save merge template..."
                className="flex-1 px-2 py-1 rounded bg-slate-800 border border-slate-700"
              />
              <button
                onClick={() => {
                  saveMergeTemplate(newTemplateName);
                  setNewTemplateName('');
                }}
                className="px-2.5 py-1 rounded bg-purple-600 hover:bg-purple-500 text-white font-medium"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
