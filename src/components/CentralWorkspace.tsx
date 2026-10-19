import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Grid,
  Magnet,
  AlertTriangle,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  renderBatchCropItemToCanvas,
  renderCompositionToCanvas,
  renderMergeCropToCanvas,
  renderSmartDocCropToCanvas,
} from '../modules/export-engine';
import {
  checkImageBUpscaleWarning,
  computeExpandedCanvasDimensions,
  computeSnappedPosition,
} from '../modules/merge-crop';
import { DEFAULT_ADJUSTMENTS } from '../modules/smart-adjustments';
import { createFallbackDetection } from '../modules/document-detection';
import type { MergeImageTransform } from '../types/studio';

export const CentralWorkspace: React.FC = () => {
  const {
    activeMode,
    activeCropSubMode,
    activeTool,
    assets,
    activeAssetId,
    layers,
    activeLayerId,
    updateLayer,
    addBrushStrokeLayer,
    canvasWidth,
    canvasHeight,
    canvasPadding,
    canvasBackground,
    adjustments,
    batchCropConfig,
    setIndividualCropForAsset,
    smartDocResults,
    updateSmartDocResult,
    mergeCropConfig,
    updateMergeTransformA,
    updateMergeTransformB,
    nudgeMergeImage,
    zoom,
    setZoom,
    showCompare,
    compareMode,
    compareSlider,
    setCompareSlider,
    showGridOverlay,
    enableSnapping,
    statusMessage,
    errorMessage,
    setError,
  } = useStudioStore();

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const originalCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [draggingState, setDraggingState] = useState<{
    mode: 'layer' | 'merge-A' | 'merge-B' | 'merge-resize' | 'brush' | null;
    startX: number;
    startY: number;
    initialX: number;
    initialY: number;
    initialW?: number;
    initialH?: number;
    target?: 'A' | 'B';
    corner?: 'tl' | 'tr' | 'bl' | 'br';
    brushPoints?: Array<{ x: number; y: number }>;
  }>({ mode: null, startX: 0, startY: 0, initialX: 0, initialY: 0 });

  const [snapGuides, setSnapGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });

  const assetsMap = React.useMemo(() => {
    const map = new Map();
    for (const a of assets) map.set(a.id, a);
    return map;
  }, [assets]);

  const activeAsset = assets.find((a) => a.id === activeAssetId) || assets[0] || null;
  const assetA = assets.find((a) => a.id === mergeCropConfig.imageAId) || assets[0] || null;
  const assetB = assets.find((a) => a.id === mergeCropConfig.imageBId) || assets[1] || assets[0] || null;

  // Logical pixel dimensions of the active composition
  const logicalDimensions = React.useMemo(() => {
    if (activeMode === 'crop' && activeCropSubMode === 'merge' && assetA) {
      const dims = computeExpandedCanvasDimensions(
        assetA.width,
        assetA.height,
        mergeCropConfig.padding
      );
      return { w: dims.canvasWidth, h: dims.canvasHeight };
    }
    if (activeMode === 'crop' && (activeCropSubMode === 'batch' || activeCropSubMode === 'smart-doc') && activeAsset) {
      return { w: activeAsset.width, h: activeAsset.height };
    }
    return {
      w: Math.max(16, canvasWidth + canvasPadding * 2),
      h: Math.max(16, canvasHeight + canvasPadding * 2),
    };
  }, [
    activeMode,
    activeCropSubMode,
    assetA,
    activeAsset,
    mergeCropConfig.padding,
    canvasWidth,
    canvasHeight,
    canvasPadding,
  ]);

  // Compute responsive fit-to-screen zoom based on viewport container dimensions
  const fitCanvasToViewport = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const availW = Math.max(160, vp.clientWidth - 36);
    const availH = Math.max(160, vp.clientHeight - 56);
    const scaleX = availW / Math.max(1, logicalDimensions.w);
    const scaleY = availH / Math.max(1, logicalDimensions.h);
    const idealZoom = Math.max(0.12, Math.min(1, Number((Math.min(scaleX, scaleY) * 0.94).toFixed(2))));
    setZoom(idealZoom);
  }, [logicalDimensions.w, logicalDimensions.h, setZoom]);

  // Auto-fit when mode, submode, or window resize occurs
  useEffect(() => {
    const timer = setTimeout(() => {
      fitCanvasToViewport();
    }, 40);
    const handleResize = () => fitCanvasToViewport();
    window.addEventListener('resize', handleResize);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', handleResize);
    };
  }, [activeMode, activeCropSubMode, activeAssetId, fitCanvasToViewport]);

  // Keyboard arrow nudging for Merge Crop & Edit Mode layers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;

      const deltaMap: Record<string, [number, number]> = {
        ArrowLeft: [-1, 0],
        ArrowRight: [1, 0],
        ArrowUp: [0, -1],
        ArrowDown: [0, 1],
      };
      const delta = deltaMap[e.key];
      if (!delta) return;

      e.preventDefault();
      const mult = e.shiftKey ? 10 : 1;
      if (activeMode === 'crop' && activeCropSubMode === 'merge') {
        nudgeMergeImage('B', delta[0] * mult, delta[1] * mult);
      } else if (activeLayerId) {
        const layer = layers.find((l) => l.id === activeLayerId);
        if (layer && !layer.locked) {
          updateLayer(activeLayerId, {
            x: layer.x + delta[0] * mult,
            y: layer.y + delta[1] * mult,
          });
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activeMode, activeCropSubMode, activeLayerId, layers, nudgeMergeImage, updateLayer]);

  // Render preview to mainCanvasRef (and originalCanvasRef when comparing).
  // Coalesced to one render per animation frame so rapid state changes
  // (slider ticks, drags) don't queue multiple full compositions per frame.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const canvas = mainCanvasRef.current;
      if (!canvas) return;

    let rendered: HTMLCanvasElement | null = null;

    if (activeMode === 'edit' || activeMode === 'smart') {
      rendered = renderCompositionToCanvas(
        canvasWidth,
        canvasHeight,
        canvasPadding,
        canvasBackground,
        layers,
        assetsMap,
        adjustments,
        undefined,
        480
      );

      if (showCompare && originalCanvasRef.current) {
        const origRendered = renderCompositionToCanvas(
          canvasWidth,
          canvasHeight,
          canvasPadding,
          canvasBackground,
          layers,
          assetsMap,
          DEFAULT_ADJUSTMENTS,
          undefined,
          480
        );
        originalCanvasRef.current.width = origRendered.width;
        originalCanvasRef.current.height = origRendered.height;
        const oCtx = originalCanvasRef.current.getContext('2d');
        if (oCtx) oCtx.drawImage(origRendered, 0, 0);
      }
    } else if (activeMode === 'crop') {
      if (activeCropSubMode === 'merge' && assetA) {
        rendered = renderMergeCropToCanvas(assetA, assetB, mergeCropConfig, undefined, undefined, 480);
      } else if (activeCropSubMode === 'batch' && activeAsset) {
        rendered = renderBatchCropItemToCanvas(activeAsset, batchCropConfig);
      } else if (activeCropSubMode === 'smart-doc' && activeAsset) {
        const det = smartDocResults[activeAsset.id] || createFallbackDetection(activeAsset.id);
        rendered = renderSmartDocCropToCanvas(activeAsset, det, 480);
      }
    }

    if (rendered) {
      canvas.width = rendered.width;
      canvas.height = rendered.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(rendered, 0, 0);

      // Draw active brush stroke while drawing
      if (draggingState.mode === 'brush' && draggingState.brushPoints && draggingState.brushPoints.length > 1) {
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(draggingState.brushPoints[0].x, draggingState.brushPoints[0].y);
        for (let i = 1; i < draggingState.brushPoints.length; i++) {
          ctx.lineTo(draggingState.brushPoints[i].x, draggingState.brushPoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Draw Merge Crop overlays (Frame A boundary, Frame B boundary, Center Guides, Snap Guides, Rulers)
      if (activeMode === 'crop' && activeCropSubMode === 'merge' && assetA) {
        const dims = computeExpandedCanvasDimensions(assetA.width, assetA.height, mergeCropConfig.padding);
        const oScale = canvas.width / Math.max(1, logicalDimensions.w);
        ctx.save();
        ctx.scale(oScale, oScale);

        if (mergeCropConfig.showGrid || showGridOverlay) {
          ctx.save();
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
          ctx.lineWidth = 1 / oScale;
          for (let gx = 0; gx < dims.canvasWidth; gx += 100) {
            ctx.beginPath();
            ctx.moveTo(gx, 0);
            ctx.lineTo(gx, dims.canvasHeight);
            ctx.stroke();
          }
          for (let gy = 0; gy < dims.canvasHeight; gy += 100) {
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.lineTo(dims.canvasWidth, gy);
            ctx.stroke();
          }
          ctx.restore();
        }

        if (mergeCropConfig.showRulers) {
          ctx.save();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
          ctx.fillRect(0, 0, dims.canvasWidth, 20);
          ctx.fillRect(0, 0, 24, dims.canvasHeight);
          ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.fillStyle = '#94a3b8';
          ctx.font = `${10 / oScale}px monospace`;
          for (let rx = 0; rx <= dims.canvasWidth; rx += 100) {
            ctx.beginPath();
            ctx.moveTo(rx, 12);
            ctx.lineTo(rx, 20);
            ctx.stroke();
            if (rx > 0) ctx.fillText(String(rx), rx + 2, 11);
          }
          for (let ry = 0; ry <= dims.canvasHeight; ry += 100) {
            ctx.beginPath();
            ctx.moveTo(14, ry);
            ctx.lineTo(24, ry);
            ctx.stroke();
          }
          ctx.restore();
        }

        if (mergeCropConfig.showCenterGuides) {
          ctx.save();
          ctx.strokeStyle = 'rgba(59, 130, 246, 0.45)';
          ctx.setLineDash([6 / oScale, 6 / oScale]);
          ctx.lineWidth = 1.5 / oScale;
          ctx.beginPath();
          ctx.moveTo(dims.canvasWidth / 2, 0);
          ctx.lineTo(dims.canvasWidth / 2, dims.canvasHeight);
          ctx.moveTo(0, dims.canvasHeight / 2);
          ctx.lineTo(dims.canvasWidth, dims.canvasHeight / 2);
          ctx.stroke();
          ctx.restore();
        }

        // Image A outline
        const tA = mergeCropConfig.transformA;
        ctx.save();
        ctx.strokeStyle = '#10b981';
        ctx.lineWidth = 2 / oScale;
        ctx.strokeRect(tA.x, tA.y, tA.width, tA.height);
        ctx.fillStyle = '#10b981';
        ctx.font = `bold ${13 / oScale}px sans-serif`;
        ctx.fillText(`Image A (${tA.width}×${tA.height})`, tA.x + 6, Math.max(16, tA.y - 6));
        ctx.restore();

        // Image B outline
        if (assetB) {
          const tB = mergeCropConfig.transformB;
          ctx.save();
          ctx.strokeStyle = '#a855f7';
          ctx.lineWidth = 2.5 / oScale;
          ctx.strokeRect(tB.x, tB.y, tB.width, tB.height);
          ctx.fillStyle = '#a855f7';
          ctx.font = `bold ${13 / oScale}px sans-serif`;
          ctx.fillText(`Image B (${tB.width}×${tB.height})`, tB.x + 6, Math.max(16, tB.y - 6));
          ctx.restore();
        }

        // Corner resize handles (~7 preview px)
        const hs = Math.max(5, 7 / oScale);
        const drawCornerHandles = (t: MergeImageTransform, color: string) => {
          ctx.save();
          ctx.fillStyle = color;
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1.5 / oScale;
          for (const [hx, hy] of [
            [t.x, t.y],
            [t.x + t.width, t.y],
            [t.x, t.y + t.height],
            [t.x + t.width, t.y + t.height],
          ] as Array<[number, number]>) {
            ctx.beginPath();
            ctx.rect(hx - hs / 2, hy - hs / 2, hs, hs);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        };
        if (!tA.locked && mergeCropConfig.referenceMode !== 'fix-a') {
          drawCornerHandles(tA, '#10b981');
        }
        if (assetB && !mergeCropConfig.transformB.locked) {
          drawCornerHandles(mergeCropConfig.transformB, '#a855f7');
        }

        // Active snap guide lines
        if (snapGuides.x !== null) {
          ctx.save();
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2 / oScale;
          ctx.beginPath();
          ctx.moveTo(snapGuides.x, 0);
          ctx.lineTo(snapGuides.x, dims.canvasHeight);
          ctx.stroke();
          ctx.restore();
        }
        if (snapGuides.y !== null) {
          ctx.save();
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2 / oScale;
          ctx.beginPath();
          ctx.moveTo(0, snapGuides.y);
          ctx.lineTo(dims.canvasWidth, snapGuides.y);
          ctx.stroke();
          ctx.restore();
        }

        ctx.restore(); // end oScale
      }

      // Draw Edit Mode active layer bounding box
      if (activeMode === 'edit' && activeLayerId) {
        const layer = layers.find((l) => l.id === activeLayerId);
        if (layer && layer.visible) {
          const pScale = canvas.width / Math.max(1, logicalDimensions.w);
          ctx.save();
          ctx.scale(pScale, pScale);
          ctx.strokeStyle = '#3b82f6';
          ctx.lineWidth = 2 / pScale;
          ctx.setLineDash([5 / pScale, 4 / pScale]);
          ctx.strokeRect(
            layer.x + canvasPadding,
            layer.y + canvasPadding,
            layer.width,
            layer.height
          );
          ctx.restore();
        }
      }
    }
    });
    return () => cancelAnimationFrame(frame);
  }, [
    activeMode,
    activeCropSubMode,
    assets,
    activeAsset,
    assetA,
    assetB,
    layers,
    activeLayerId,
    canvasWidth,
    canvasHeight,
    canvasPadding,
    canvasBackground,
    adjustments,
    batchCropConfig,
    smartDocResults,
    mergeCropConfig,
    showCompare,
    showGridOverlay,
    draggingState,
    snapGuides,
    assetsMap,
    logicalDimensions.w,
  ]);

  const clientToCanvasCoords = (clientX: number, clientY: number) => {
    const canvas = mainCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const scaleX = logicalDimensions.w / Math.max(1, rect.width);
    const scaleY = logicalDimensions.h / Math.max(1, rect.height);
    return {
      x: Math.round((clientX - rect.left) * scaleX),
      y: Math.round((clientY - rect.top) * scaleY),
    };
  };

  const beginPointerInteraction = (clientX: number, clientY: number) => {
    const pt = clientToCanvasCoords(clientX, clientY);

    if (activeMode === 'edit') {
      if (activeTool === 'brush' || activeTool === 'eraser') {
        setDraggingState({
          mode: 'brush',
          startX: pt.x,
          startY: pt.y,
          initialX: 0,
          initialY: 0,
          brushPoints: [{ x: pt.x - canvasPadding, y: pt.y - canvasPadding }],
        });
        return;
      }

      const layer = layers.find((l) => l.id === activeLayerId);
      if (layer && !layer.locked) {
        setDraggingState({
          mode: 'layer',
          startX: pt.x,
          startY: pt.y,
          initialX: layer.x,
          initialY: layer.y,
        });
      }
    } else if (activeMode === 'crop' && activeCropSubMode === 'merge') {
      const tB = mergeCropConfig.transformB;
      const tA = mergeCropConfig.transformA;

      // Corner resize handles (checked before move hit-tests)
      const canvasEl = mainCanvasRef.current;
      const cRect = canvasEl?.getBoundingClientRect();
      const grabRadius = cRect
        ? Math.max(8, (14 * logicalDimensions.w) / Math.max(1, cRect.width))
        : 14;
      const hitCorner = (t: MergeImageTransform): 'tl' | 'tr' | 'bl' | 'br' | null => {
        const corners: Array<['tl' | 'tr' | 'bl' | 'br', number, number]> = [
          ['tl', t.x, t.y],
          ['tr', t.x + t.width, t.y],
          ['bl', t.x, t.y + t.height],
          ['br', t.x + t.width, t.y + t.height],
        ];
        for (const [c, cx, cy] of corners) {
          if (Math.hypot(pt.x - cx, pt.y - cy) <= grabRadius) return c;
        }
        return null;
      };

      if (!tB.locked) {
        const c = hitCorner(tB);
        if (c) {
          setDraggingState({
            mode: 'merge-resize',
            target: 'B',
            corner: c,
            startX: pt.x,
            startY: pt.y,
            initialX: tB.x,
            initialY: tB.y,
            initialW: tB.width,
            initialH: tB.height,
          });
          return;
        }
      }
      if (!tA.locked && mergeCropConfig.referenceMode !== 'fix-a') {
        const c = hitCorner(tA);
        if (c) {
          setDraggingState({
            mode: 'merge-resize',
            target: 'A',
            corner: c,
            startX: pt.x,
            startY: pt.y,
            initialX: tA.x,
            initialY: tA.y,
            initialW: tA.width,
            initialH: tA.height,
          });
          return;
        }
      }

      const insideB =
        !tB.locked &&
        pt.x >= tB.x &&
        pt.x <= tB.x + tB.width &&
        pt.y >= tB.y &&
        pt.y <= tB.y + tB.height;

      if (insideB) {
        setDraggingState({
          mode: 'merge-B',
          startX: pt.x,
          startY: pt.y,
          initialX: tB.x,
          initialY: tB.y,
        });
        return;
      }

      const insideA =
        !tA.locked &&
        mergeCropConfig.referenceMode !== 'fix-a' &&
        pt.x >= tA.x &&
        pt.x <= tA.x + tA.width &&
        pt.y >= tA.y &&
        pt.y <= tA.y + tA.height;

      if (insideA) {
        setDraggingState({
          mode: 'merge-A',
          startX: pt.x,
          startY: pt.y,
          initialX: tA.x,
          initialY: tA.y,
        });
      }
    }
  };

  const movePointerInteraction = (clientX: number, clientY: number) => {
    if (!draggingState.mode) return;
    const pt = clientToCanvasCoords(clientX, clientY);
    const dx = pt.x - draggingState.startX;
    const dy = pt.y - draggingState.startY;

    if (draggingState.mode === 'merge-resize' && draggingState.target && draggingState.corner) {
      const t =
        draggingState.target === 'A' ? mergeCropConfig.transformA : mergeCropConfig.transformB;
      const asset = draggingState.target === 'A' ? assetA : assetB;
      const initW = draggingState.initialW || t.width;
      const initH = draggingState.initialH || t.height;
      // Anchor = corner opposite the one being dragged
      const anchoredRight = draggingState.corner === 'tl' || draggingState.corner === 'bl';
      const anchoredBottom = draggingState.corner === 'tl' || draggingState.corner === 'tr';
      const anchorX = anchoredRight ? draggingState.initialX + initW : draggingState.initialX;
      const anchorY = anchoredBottom ? draggingState.initialY + initH : draggingState.initialY;

      let w: number;
      let h: number;
      if (t.preserveAspectRatio) {
        // Scale proportionally to how far the corner is dragged from the anchor
        const startCornerX = anchoredRight
          ? draggingState.initialX
          : draggingState.initialX + initW;
        const startCornerY = anchoredBottom
          ? draggingState.initialY
          : draggingState.initialY + initH;
        const d0 = Math.max(1, Math.hypot(startCornerX - anchorX, startCornerY - anchorY));
        const s = Math.max(0.02, Math.hypot(pt.x - anchorX, pt.y - anchorY) / d0);
        w = Math.max(8, Math.round(initW * s));
        h = Math.max(8, Math.round(initH * s));
      } else {
        w = Math.max(8, Math.round(Math.abs(pt.x - anchorX)));
        h = Math.max(8, Math.round(Math.abs(pt.y - anchorY)));
      }

      const patch = {
        x: anchoredRight ? Math.round(anchorX - w) : Math.round(anchorX),
        y: anchoredBottom ? Math.round(anchorY - h) : Math.round(anchorY),
        width: w,
        height: h,
        scale: asset ? Number((w / asset.width).toFixed(4)) : t.scale,
      };
      if (draggingState.target === 'A') updateMergeTransformA(patch);
      else updateMergeTransformB(patch);
      return;
    }

    if (draggingState.mode === 'brush' && draggingState.brushPoints) {
      setDraggingState({
        ...draggingState,
        brushPoints: [
          ...draggingState.brushPoints,
          { x: pt.x - canvasPadding, y: pt.y - canvasPadding },
        ],
      });
      return;
    }

    if (draggingState.mode === 'layer' && activeLayerId) {
      const layer = layers.find((l) => l.id === activeLayerId);
      if (!layer) return;
      let nextX = draggingState.initialX + dx;
      let nextY = draggingState.initialY + dy;

      if (enableSnapping) {
        const snap = computeSnappedPosition(
          nextX,
          nextY,
          layer.width,
          layer.height,
          canvasWidth,
          canvasHeight,
          { x: 0, y: 0, width: canvasWidth, height: canvasHeight },
          8
        );
        nextX = snap.x;
        nextY = snap.y;
        setSnapGuides({ x: snap.snappedXGuide, y: snap.snappedYGuide });
      }
      updateLayer(activeLayerId, { x: nextX, y: nextY });
    } else if (draggingState.mode === 'merge-B' && assetA) {
      const dims = computeExpandedCanvasDimensions(
        assetA.width,
        assetA.height,
        mergeCropConfig.padding
      );
      const tB = mergeCropConfig.transformB;
      const tA = mergeCropConfig.transformA;
      let nextX = draggingState.initialX + dx;
      let nextY = draggingState.initialY + dy;

      if (mergeCropConfig.enableSnap) {
        const snap = computeSnappedPosition(
          nextX,
          nextY,
          tB.width,
          tB.height,
          dims.canvasWidth,
          dims.canvasHeight,
          { x: tA.x, y: tA.y, width: tA.width, height: tA.height },
          10
        );
        nextX = snap.x;
        nextY = snap.y;
        setSnapGuides({ x: snap.snappedXGuide, y: snap.snappedYGuide });
      }
      updateMergeTransformB({ x: nextX, y: nextY });
    } else if (draggingState.mode === 'merge-A') {
      updateMergeTransformA({
        x: draggingState.initialX + dx,
        y: draggingState.initialY + dy,
      });
    }
  };

  const endPointerInteraction = () => {
    if (draggingState.mode === 'brush' && draggingState.brushPoints) {
      addBrushStrokeLayer(draggingState.brushPoints, activeTool === 'eraser');
    }
    setDraggingState({ mode: null, startX: 0, startY: 0, initialX: 0, initialY: 0 });
    setSnapGuides({ x: null, y: null });
  };

  // Check Merge Crop upscale warning for Image B
  const upscaleWarning =
    activeMode === 'crop' && activeCropSubMode === 'merge' && assetB
      ? checkImageBUpscaleWarning(mergeCropConfig.transformB, assetB.width, assetB.height)
      : { isUpscaled: false, scalePercent: 100, message: null };

  const displayWidthPx = Math.max(40, Math.round(logicalDimensions.w * zoom));
  const displayHeightPx = Math.max(40, Math.round(logicalDimensions.h * zoom));

  return (
    <main className="flex-1 min-w-0 flex flex-col bg-slate-950 overflow-hidden relative">
      {/* Top Sub-bar for Crop Mode Subtabs */}
      {activeMode === 'crop' && (
        <div className="min-h-[42px] bg-slate-900/90 border-b border-slate-800 px-2.5 md:px-4 py-1.5 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="hidden sm:inline text-[11px] font-semibold text-slate-400 uppercase tracking-wider mr-1">
              Workspace:
            </span>
            {(
              [
                { id: 'batch', label: 'Batch Crop', fullLabel: '6.1 Batch Crop' },
                { id: 'smart-doc', label: 'Smart Doc', fullLabel: '6.2 Smart Document Crop' },
                { id: 'merge', label: 'Merge Studio', fullLabel: '6.3 Merge & Alignment Studio' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => useStudioStore.getState().setCropSubMode(tab.id)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition whitespace-nowrap ${
                  activeCropSubMode === tab.id
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <span className="hidden md:inline">{tab.fullLabel}</span>
                <span className="md:hidden">{tab.label}</span>
              </button>
            ))}
          </div>

          {activeCropSubMode === 'merge' && (
            <div className="text-[11px] text-slate-400 hidden xl:block truncate">
              Drag images to move • drag corners to resize • Arrow Keys nudge (Shift = 10×)
            </div>
          )}
        </div>
      )}

      {/* Upscale Warning Banner */}
      {upscaleWarning.isUpscaled && upscaleWarning.message && (
        <div className="bg-amber-500/15 border-b border-amber-500/40 px-3 py-1.5 flex items-center gap-2 text-[11px] md:text-xs text-amber-200 shrink-0">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="line-clamp-2">{upscaleWarning.message}</span>
        </div>
      )}

      {/* Error Banner */}
      {errorMessage && (
        <div className="bg-red-500/20 border-b border-red-500/40 px-3 py-1.5 flex items-center justify-between text-xs text-red-200 shrink-0">
          <span className="truncate">{errorMessage}</span>
          <button
            onClick={() => setError(null)}
            className="px-2 py-0.5 rounded bg-red-500/30 hover:bg-red-500/40 text-white ml-2 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Central Canvas Viewport with real layout sizing so scrollbars & centering never clip */}
      <div
        ref={viewportRef}
        onWheel={(e) => {
          if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            setZoom(zoom + delta);
          }
        }}
        className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-3 md:p-6 checkerboard relative"
      >
        <div className="m-auto flex items-center justify-center">
          {showCompare && (activeMode === 'edit' || activeMode === 'smart') ? (
            <div className="flex items-center gap-3">
              {compareMode === 'side-by-side' ? (
                <div className="flex flex-col md:flex-row gap-3">
                  <div className="relative shadow-2xl border border-slate-700/80">
                    <canvas
                      ref={originalCanvasRef}
                      style={{
                        width: `${Math.round(displayWidthPx * 0.48)}px`,
                        height: `${Math.round(displayHeightPx * 0.48)}px`,
                      }}
                      className="block"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-slate-200">
                      Original Source
                    </span>
                  </div>
                  <div className="relative shadow-2xl border border-slate-700/80">
                    <canvas
                      ref={mainCanvasRef}
                      style={{
                        width: `${Math.round(displayWidthPx * 0.48)}px`,
                        height: `${Math.round(displayHeightPx * 0.48)}px`,
                      }}
                      className="block"
                    />
                    <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-blue-600/90 text-[10px] text-white">
                      Edited Preview
                    </span>
                  </div>
                </div>
              ) : (
                <div
                  className="relative overflow-hidden shadow-2xl border border-slate-700/80"
                  style={{ width: `${displayWidthPx}px`, height: `${displayHeightPx}px` }}
                >
                  <canvas
                    ref={mainCanvasRef}
                    style={{ width: `${displayWidthPx}px`, height: `${displayHeightPx}px` }}
                    className="block"
                  />
                  <div
                    className="absolute top-0 left-0 bottom-0 overflow-hidden border-r-2 border-amber-400"
                    style={{ width: `${compareSlider}%` }}
                  >
                    <canvas
                      ref={originalCanvasRef}
                      style={{ width: `${displayWidthPx}px`, height: `${displayHeightPx}px` }}
                      className="block"
                    />
                  </div>
                  <span className="absolute top-2 left-2 px-2 py-0.5 rounded bg-black/70 text-[10px] text-amber-300">
                    Before ({compareSlider}%)
                  </span>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-blue-600/80 text-[10px] text-white">
                    After
                  </span>
                </div>
              )}
            </div>
          ) : (
            <div
              className="relative shadow-2xl border border-slate-700/80"
              style={{ width: `${displayWidthPx}px`, height: `${displayHeightPx}px` }}
            >
              <canvas
                ref={mainCanvasRef}
                style={{ width: `${displayWidthPx}px`, height: `${displayHeightPx}px` }}
                onMouseDown={(e) => beginPointerInteraction(e.clientX, e.clientY)}
                onMouseMove={(e) => movePointerInteraction(e.clientX, e.clientY)}
                onMouseUp={endPointerInteraction}
                onMouseLeave={endPointerInteraction}
                onTouchStart={(e) => {
                  if (e.touches.length === 1) {
                    beginPointerInteraction(e.touches[0].clientX, e.touches[0].clientY);
                  }
                }}
                onTouchMove={(e) => {
                  if (e.touches.length === 1 && draggingState.mode) {
                    e.preventDefault();
                    movePointerInteraction(e.touches[0].clientX, e.touches[0].clientY);
                  }
                }}
                onTouchEnd={endPointerInteraction}
                className={`block touch-none ${
                  activeTool === 'brush' || activeTool === 'eraser'
                    ? 'cursor-crosshair'
                    : 'cursor-move'
                }`}
              />
            </div>
          )}
        </div>

        {/* Floating Before/After Slider Control when Split Compare is active */}
        {showCompare && (activeMode === 'edit' || activeMode === 'smart') && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-900/95 border border-slate-700 px-3 py-1.5 rounded-full flex items-center gap-2.5 shadow-xl max-w-[92vw]">
            <button
              onClick={() =>
                useStudioStore
                  .getState()
                  .setCompareMode(compareMode === 'split' ? 'side-by-side' : 'split')
              }
              className="text-[11px] px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-blue-300 font-medium whitespace-nowrap"
            >
              {compareMode === 'split' ? 'Side-by-Side' : 'Split Wipe'}
            </button>
            {compareMode === 'split' && (
              <div className="flex items-center gap-2 text-xs text-slate-300">
                <span className="hidden sm:inline">Split</span>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={compareSlider}
                  onChange={(e) => setCompareSlider(Number(e.target.value))}
                  className="w-24 sm:w-32"
                />
              </div>
            )}
          </div>
        )}

        {/* Interactive Batch Crop Offset Sliders when in Batch Crop */}
        {activeMode === 'crop' && activeCropSubMode === 'batch' && activeAsset && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-900/95 border border-slate-700 px-3 py-1.5 rounded-xl flex flex-wrap items-center justify-center gap-3 shadow-xl text-[11px] max-w-[92vw]">
            <span className="font-medium text-blue-300 truncate max-w-[140px]">
              {activeAsset.name}:
            </span>
            {(() => {
              const cur = batchCropConfig.individualCrops[activeAsset.id] || batchCropConfig.sharedCrop;
              const maxX = Math.max(0, 1 - cur.width);
              const maxY = Math.max(0, 1 - cur.height);
              return (
                <>
                  <label className="flex items-center gap-1 text-slate-300">
                    <span>X</span>
                    <input
                      type="range"
                      min={0}
                      max={maxX || 0.01}
                      step={0.01}
                      disabled={maxX <= 0}
                      value={cur.x}
                      onChange={(e) =>
                        setIndividualCropForAsset(activeAsset.id, {
                          ...cur,
                          x: Number(e.target.value),
                        })
                      }
                      className="w-20"
                    />
                  </label>
                  <label className="flex items-center gap-1 text-slate-300">
                    <span>Y</span>
                    <input
                      type="range"
                      min={0}
                      max={maxY || 0.01}
                      step={0.01}
                      disabled={maxY <= 0}
                      value={cur.y}
                      onChange={(e) =>
                        setIndividualCropForAsset(activeAsset.id, {
                          ...cur,
                          y: Number(e.target.value),
                        })
                      }
                      className="w-20"
                    />
                  </label>
                </>
              );
            })()}
          </div>
        )}

        {/* Interactive Document Corner Adjustment Bar when in Smart Document Crop */}
        {activeMode === 'crop' && activeCropSubMode === 'smart-doc' && activeAsset && (
          <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-slate-900/95 border border-slate-700 px-3 py-1.5 rounded-xl flex items-center gap-3 shadow-xl text-[11px] max-w-[92vw]">
            {(() => {
              const det = smartDocResults[activeAsset.id] || createFallbackDetection(activeAsset.id);
              return (
                <>
                  <span className="text-emerald-300 font-semibold whitespace-nowrap">
                    Confidence: {Math.round(det.confidence * 100)}%
                  </span>
                  <span className="hidden sm:inline text-slate-400">
                    Mode: <strong className="text-slate-200 uppercase">{det.boundaryMode}</strong>
                  </span>
                  <button
                    onClick={() =>
                      updateSmartDocResult(activeAsset.id, {
                        rotation90: (det.rotation90 + 90) % 360,
                      })
                    }
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 whitespace-nowrap"
                  >
                    Rotate 90° ({det.rotation90}°)
                  </button>
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Bottom Status & Zoom Toolbar */}
      <footer className="h-9 border-t border-slate-800 bg-slate-900 px-2.5 md:px-4 flex items-center justify-between gap-2 text-[11px] md:text-xs text-slate-400 select-none shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-slate-300 font-medium truncate">{statusMessage}</span>
          <span className="hidden sm:inline text-blue-400 font-medium whitespace-nowrap">
            Canvas: {logicalDimensions.w} × {logicalDimensions.h} px
          </span>
        </div>

        <div className="flex items-center gap-1 md:gap-1.5 shrink-0">
          <button
            onClick={() =>
              useStudioStore.setState((s) => ({ showGridOverlay: !s.showGridOverlay }))
            }
            className={`p-1 rounded ${
              showGridOverlay ? 'bg-blue-600/30 text-blue-300' : 'hover:bg-slate-800'
            }`}
            title="Toggle Reference Grid"
          >
            <Grid className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() =>
              useStudioStore.setState((s) => ({ enableSnapping: !s.enableSnapping }))
            }
            className={`p-1 rounded ${
              enableSnapping ? 'bg-blue-600/30 text-blue-300' : 'hover:bg-slate-800'
            }`}
            title="Toggle Edge & Center Snapping"
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>

          <div className="h-3 w-px bg-slate-800 mx-0.5" />

          <button
            onClick={() => setZoom(zoom - 0.12)}
            className="p-1 rounded hover:bg-slate-800"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="w-10 text-center font-mono text-[11px] text-slate-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom(zoom + 0.12)}
            className="p-1 rounded hover:bg-slate-800"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setZoom(1)}
            className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300"
            title="View 100% Native Pixels"
          >
            100%
          </button>
          <button
            onClick={fitCanvasToViewport}
            className="px-1.5 py-0.5 rounded bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 flex items-center gap-1 text-[10px]"
            title="Fit Canvas to Current Viewport"
          >
            <Maximize2 className="w-3 h-3" />
            <span>Fit</span>
          </button>
        </div>
      </footer>
    </main>
  );
};
