import JSZip from 'jszip';
import {
  BatchCropConfig,
  ExportConfig,
  ExportFormat,
  ImageAdjustments,
  MergeCropConfig,
  SmartDocDetectionResult,
  SourceImageAsset,
  StudioLayer,
} from '../types/studio';
import { processImageAdjustments } from './smart-adjustments';
import { computeAspectCropRegion, normalizedToPixelCrop } from './batch-crop';
import { applyDocumentEnhancement, warpDocumentPerspective } from './document-detection';
import { computeExpandedCanvasDimensions } from './merge-crop';

export function getMimeType(format: ExportFormat): string {
  switch (format) {
    case 'png':
      return 'image/png';
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
  }
}

export function formatFilename(pattern: string, baseName: string, index: number, format: ExportFormat): string {
  const cleanBase = baseName.replace(/\.[^/.]+$/, '') || `image_${index + 1}`;
  const replaced = (pattern || '{name}_edited')
    .replace(/\{name\}/g, cleanBase)
    .replace(/\{index\}/g, String(index + 1).padStart(2, '0'));
  const ext = format === 'jpeg' ? 'jpg' : format;
  return `${replaced}.${ext}`;
}

// Single-entry composition caches: preview re-renders usually change only
// adjustments (slider drags → base reused) or nothing at all (adjusted reused).
let baseCompCache: { key: string; canvas: HTMLCanvasElement } | null = null;
let adjustedCompCache: { key: string; canvas: HTMLCanvasElement } | null = null;

/**
 * Renders the Edit / Smart Mode composition at full resolution from original source assets.
 */
export function renderCompositionToCanvas(
  canvasWidth: number,
  canvasHeight: number,
  canvasPadding: number,
  canvasBackground: string,
  layers: StudioLayer[],
  assetsMap: Map<string, SourceImageAsset>,
  adjustments: ImageAdjustments,
  exportConfig?: ExportConfig,
  maxPreviewDimension?: number
): HTMLCanvasElement {
  const fullW = Math.max(1, canvasWidth + canvasPadding * 2);
  const fullH = Math.max(1, canvasHeight + canvasPadding * 2);

  // If rendering an interactive preview, cap internal processing resolution to keep the main thread 60fps
  const previewScale =
    !exportConfig && maxPreviewDimension && Math.max(fullW, fullH) > maxPreviewDimension
      ? maxPreviewDimension / Math.max(fullW, fullH)
      : 1;

  const totalW = Math.max(1, Math.round(fullW * previewScale));
  const totalH = Math.max(1, Math.round(fullH * previewScale));

  const outW = exportConfig && !exportConfig.useOriginalDimensions ? Math.max(1, exportConfig.width) : totalW;
  const outH = exportConfig && !exportConfig.useOriginalDimensions ? Math.max(1, exportConfig.height) : totalH;

  const baseKey = JSON.stringify({
    w: totalW,
    h: totalH,
    pad: canvasPadding,
    bg: canvasBackground,
    fmt: exportConfig?.format || '',
    jbg: exportConfig?.jpegBackgroundColor || '',
    layers: layers.map((l) => [
      l.id, l.type, l.visible, l.opacity, l.x, l.y, l.width, l.height, l.rotation,
      l.flipH, l.flipV, l.fillColor, l.strokeColor, l.strokeWidth, l.text,
      l.fontSize, l.fontColor, l.fontFamily, l.textAlign, l.isEraser,
      l.sourceAssetId, l.points?.length || 0,
    ]),
  });

  let workCanvas = baseCompCache?.key === baseKey ? baseCompCache.canvas : null;
  if (!workCanvas) {
    workCanvas = document.createElement('canvas');
    workCanvas.width = totalW;
    workCanvas.height = totalH;
    const ctx = workCanvas.getContext('2d');
    if (!ctx) return workCanvas;

  // Fill background if opaque or if exporting to JPEG
  if (exportConfig?.format === 'jpeg') {
    ctx.fillStyle = exportConfig.jpegBackgroundColor || '#ffffff';
    ctx.fillRect(0, 0, totalW, totalH);
  } else if (canvasBackground && canvasBackground !== 'transparent') {
    ctx.fillStyle = canvasBackground;
    ctx.fillRect(0, 0, totalW, totalH);
  }

  ctx.save();
  ctx.scale(previewScale, previewScale);
  ctx.translate(canvasPadding, canvasPadding);

  // Render layers bottom-to-top
  for (const layer of layers) {
    if (!layer.visible || layer.opacity <= 0) continue;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));

    if (layer.type === 'image' && layer.sourceAssetId) {
      const asset = assetsMap.get(layer.sourceAssetId);
      if (asset?.element) {
        const cx = layer.x + layer.width / 2;
        const cy = layer.y + layer.height / 2;
        ctx.translate(cx, cy);
        ctx.rotate((layer.rotation * Math.PI) / 180);
        ctx.scale(layer.flipH ? -1 : 1, layer.flipV ? -1 : 1);
        ctx.drawImage(asset.element, -layer.width / 2, -layer.height / 2, layer.width, layer.height);
      }
    } else if (layer.type === 'rect') {
      const cx = layer.x + layer.width / 2;
      const cy = layer.y + layer.height / 2;
      ctx.translate(cx, cy);
      ctx.rotate((layer.rotation * Math.PI) / 180);
      if (layer.fillColor && layer.fillColor !== 'transparent') {
        ctx.fillStyle = layer.fillColor;
        ctx.fillRect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
      }
      if (layer.strokeColor) {
        ctx.strokeStyle = layer.strokeColor;
        ctx.lineWidth = layer.strokeWidth || 3;
        ctx.strokeRect(-layer.width / 2, -layer.height / 2, layer.width, layer.height);
      }
    } else if (layer.type === 'line') {
      ctx.strokeStyle = layer.strokeColor || '#3b82f6';
      ctx.lineWidth = layer.strokeWidth || 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(layer.x, layer.y);
      ctx.lineTo(layer.x + layer.width, layer.y + layer.height);
      ctx.stroke();
    } else if (layer.type === 'text' && layer.text) {
      ctx.font = `bold ${layer.fontSize || 32}px ${layer.fontFamily || 'sans-serif'}`;
      ctx.fillStyle = layer.fontColor || '#ffffff';
      ctx.textAlign = layer.textAlign || 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(layer.text, layer.x, layer.y);
    } else if (layer.type === 'brush' && layer.points && layer.points.length > 1) {
      ctx.save();
      if (layer.isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
      }
      ctx.strokeStyle = layer.strokeColor || '#ef4444';
      ctx.lineWidth = layer.strokeWidth || 6;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(layer.points[0].x, layer.points[0].y);
      for (let i = 1; i < layer.points.length; i++) {
        ctx.lineTo(layer.points[i].x, layer.points[i].y);
      }
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  }

    ctx.restore();

    baseCompCache = { key: baseKey, canvas: workCanvas };
  }

  // Apply non-destructive Smart Mode adjustments (on a copy so the cached
  // base composition stays untouched and reusable)
  const hasAdjustments = Object.values(adjustments).some((v) => v !== 0);
  if (hasAdjustments) {
    const isPreview = Boolean(maxPreviewDimension && !exportConfig);
    const adjKey = `${baseKey}|adj|${JSON.stringify(adjustments)}|${isPreview ? 1 : 0}`;
    const cached = adjustedCompCache?.key === adjKey ? adjustedCompCache.canvas : null;
    if (cached) {
      workCanvas = cached;
    } else {
      const adjusted = document.createElement('canvas');
      adjusted.width = totalW;
      adjusted.height = totalH;
      const actx = adjusted.getContext('2d');
      if (actx) {
        actx.drawImage(workCanvas, 0, 0);
        const imgData = actx.getImageData(0, 0, totalW, totalH);
        processImageAdjustments(imgData, adjustments, isPreview);
        actx.putImageData(imgData, 0, 0);
        workCanvas = adjusted;
        adjustedCompCache = { key: adjKey, canvas: adjusted };
      }
    }
  }

  if (outW === totalW && outH === totalH) {
    return workCanvas;
  }

  const finalCanvas = document.createElement('canvas');
  finalCanvas.width = outW;
  finalCanvas.height = outH;
  const fCtx = finalCanvas.getContext('2d');
  if (fCtx) {
    fCtx.imageSmoothingEnabled = true;
    fCtx.imageSmoothingQuality = 'high';
    fCtx.drawImage(workCanvas, 0, 0, outW, outH);
  }
  return finalCanvas;
}

/**
 * Renders the Merge Crop two-image composition directly from original high-resolution source assets
 * without any intermediate resampling.
 */
export function renderMergeCropToCanvas(
  assetA: SourceImageAsset,
  assetB: SourceImageAsset | null,
  config: MergeCropConfig,
  exportFormat?: ExportFormat,
  jpegBg?: string,
  maxPreviewDimension?: number
): HTMLCanvasElement {
  const dims = computeExpandedCanvasDimensions(assetA.width, assetA.height, config.padding);
  // Preview cap: scale the context so all drawing below stays in logical coordinates
  const previewScale = maxPreviewDimension
    ? Math.min(1, maxPreviewDimension / Math.max(dims.canvasWidth, dims.canvasHeight))
    : 1;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(dims.canvasWidth * previewScale));
  canvas.height = Math.max(1, Math.round(dims.canvasHeight * previewScale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  if (previewScale !== 1) ctx.scale(previewScale, previewScale);

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Background fill
  if (exportFormat === 'jpeg') {
    ctx.fillStyle = jpegBg || '#ffffff';
    ctx.fillRect(0, 0, dims.canvasWidth, dims.canvasHeight);
  } else if (config.backgroundColor && config.backgroundColor !== 'transparent') {
    ctx.fillStyle = config.backgroundColor;
    ctx.fillRect(0, 0, dims.canvasWidth, dims.canvasHeight);
  }

  // Draw Image A from native source
  if (assetA.element) {
    const tA = config.transformA;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, tA.opacity / 100));
    const cxA = tA.x + tA.width / 2;
    const cyA = tA.y + tA.height / 2;
    ctx.translate(cxA, cyA);
    ctx.rotate((tA.rotation * Math.PI) / 180);
    ctx.drawImage(assetA.element, -tA.width / 2, -tA.height / 2, tA.width, tA.height);
    ctx.restore();
  }

  // Draw Image B from native source
  if (assetB?.element) {
    const tB = config.transformB;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, tB.opacity / 100));
    if (config.differencePreview) {
      ctx.globalCompositeOperation = 'difference';
    }
    const cxB = tB.x + tB.width / 2;
    const cyB = tB.y + tB.height / 2;
    ctx.translate(cxB, cyB);
    ctx.rotate((tB.rotation * Math.PI) / 180);
    ctx.drawImage(assetB.element, -tB.width / 2, -tB.height / 2, tB.width, tB.height);
    ctx.restore();
  }

  return canvas;
}

/**
 * Renders a single image from Batch Crop without stretching.
 */
export function renderBatchCropItemToCanvas(
  asset: SourceImageAsset,
  config: BatchCropConfig
): HTMLCanvasElement {
  const normCrop =
    config.strategy === 'individual-position' && config.individualCrops[asset.id]
      ? config.individualCrops[asset.id]
      : config.ratio === 'original'
      ? config.sharedCrop
      : computeAspectCropRegion(asset.width, asset.height, config.ratio, config.customRatioW, config.customRatioH);

  const { sx, sy, sw, sh } = normalizedToPixelCrop(normCrop, asset.width, asset.height);
  const outW = config.targetWidth && config.targetWidth > 0 ? config.targetWidth : sw;
  const outH = config.targetHeight && config.targetHeight > 0 ? config.targetHeight : sh;

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (ctx && asset.element) {
    if (config.outputFormat === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, outW, outH);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(asset.element, sx, sy, sw, sh, 0, 0, outW, outH);
  }
  return canvas;
}

/**
 * Renders a Smart Document Crop item with perspective correction or text bounds + enhancement.
 */
export function renderSmartDocCropToCanvas(
  asset: SourceImageAsset,
  detection: SmartDocDetectionResult,
  maxPreviewDimension?: number
): HTMLCanvasElement {
  const previewScale =
    maxPreviewDimension && Math.max(asset.width, asset.height) > maxPreviewDimension
      ? maxPreviewDimension / Math.max(asset.width, asset.height)
      : 1;

  const workW = Math.max(16, Math.round(asset.width * previewScale));
  const workH = Math.max(16, Math.round(asset.height * previewScale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = workW;
  srcCanvas.height = workH;
  const sCtx = srcCanvas.getContext('2d');
  if (!sCtx || !asset.element) return srcCanvas;

  // Apply 90-degree or deskew rotation around center if configured
  const totalAngle = detection.rotation90 + detection.deskewAngle;
  if (totalAngle !== 0) {
    sCtx.save();
    sCtx.translate(workW / 2, workH / 2);
    sCtx.rotate((totalAngle * Math.PI) / 180);
    sCtx.drawImage(asset.element, -workW / 2, -workH / 2, workW, workH);
    sCtx.restore();
  } else {
    sCtx.drawImage(asset.element, 0, 0, workW, workH);
  }

  const fullData = sCtx.getImageData(0, 0, workW, workH);
  let croppedData: ImageData;

  if (detection.boundaryMode === 'document') {
    croppedData = warpDocumentPerspective(fullData, detection.corners);
  } else {
    const margin = detection.boundaryMode === 'text' ? detection.textMargin : 0;
    const tb = detection.textBounds;
    const normCrop = {
      x: Math.max(0, tb.x - margin),
      y: Math.max(0, tb.y - margin),
      width: Math.min(1 - Math.max(0, tb.x - margin), tb.width + margin * 2),
      height: Math.min(1 - Math.max(0, tb.y - margin), tb.height + margin * 2),
    };
    const { sx, sy, sw, sh } = normalizedToPixelCrop(normCrop, workW, workH);
    croppedData = sCtx.getImageData(sx, sy, sw, sh);
  }

  applyDocumentEnhancement(croppedData, detection.enhancement);

  const outCanvas = document.createElement('canvas');
  outCanvas.width = croppedData.width;
  outCanvas.height = croppedData.height;
  const outCtx = outCanvas.getContext('2d');
  if (outCtx) {
    outCtx.putImageData(croppedData, 0, 0);
  }
  return outCanvas;
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: ExportFormat,
  quality: number
): Promise<Blob> {
  const mime = getMimeType(format);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode canvas output.'));
      },
      mime,
      format === 'png' ? undefined : Math.max(0.1, Math.min(1, quality))
    );
  });
}

export function triggerDownloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export async function createBatchZipBlob(
  items: Array<{ filename: string; blob: Blob }>
): Promise<Blob> {
  const zip = new JSZip();
  for (const item of items) {
    zip.file(item.filename, item.blob);
  }
  return await zip.generateAsync({ type: 'blob' });
}
