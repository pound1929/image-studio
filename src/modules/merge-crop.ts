import {
  MergeCropConfig,
  MergeImageTransform,
  MergePadding,
} from '../types/studio';

export const DEFAULT_MERGE_PADDING: MergePadding = {
  left: 100,
  right: 100,
  top: 50,
  bottom: 50,
  unit: 'px',
};

export const DEFAULT_MERGE_CONFIG: MergeCropConfig = {
  imageAId: null,
  imageBId: null,
  padding: { ...DEFAULT_MERGE_PADDING },
  backgroundColor: 'transparent',
  transformA: {
    x: 100,
    y: 50,
    width: 800,
    height: 600,
    scale: 1,
    rotation: 0,
    opacity: 100,
    locked: false,
    preserveAspectRatio: true,
  },
  transformB: {
    x: 150,
    y: 100,
    width: 400,
    height: 300,
    scale: 1,
    rotation: 0,
    opacity: 90,
    locked: false,
    preserveAspectRatio: true,
  },
  referenceMode: 'b-to-a',
  stepIncrement: 1,
  showCenterGuides: true,
  showGrid: false,
  showRulers: true,
  enableSnap: true,
  differencePreview: false,
};

export interface ExpandedCanvasDimensions {
  canvasWidth: number;
  canvasHeight: number;
  padLeftPx: number;
  padRightPx: number;
  padTopPx: number;
  padBottomPx: number;
}

/**
 * Calculates expanded canvas dimensions from Image A's native source dimensions and padding configuration.
 * Example: Image A (1200x800) + Left 100, Right 100, Top 50, Bottom 50 => 1400x900.
 */
export function computeExpandedCanvasDimensions(
  imageAWidth: number,
  imageAHeight: number,
  padding: MergePadding
): ExpandedCanvasDimensions {
  const safeW = Math.max(1, imageAWidth);
  const safeH = Math.max(1, imageAHeight);

  const padLeftPx =
    padding.unit === 'px'
      ? Math.max(0, Math.round(padding.left))
      : Math.max(0, Math.round((padding.left / 100) * safeW));
  const padRightPx =
    padding.unit === 'px'
      ? Math.max(0, Math.round(padding.right))
      : Math.max(0, Math.round((padding.right / 100) * safeW));
  const padTopPx =
    padding.unit === 'px'
      ? Math.max(0, Math.round(padding.top))
      : Math.max(0, Math.round((padding.top / 100) * safeH));
  const padBottomPx =
    padding.unit === 'px'
      ? Math.max(0, Math.round(padding.bottom))
      : Math.max(0, Math.round((padding.bottom / 100) * safeH));

  return {
    canvasWidth: safeW + padLeftPx + padRightPx,
    canvasHeight: safeH + padTopPx + padBottomPx,
    padLeftPx,
    padRightPx,
    padTopPx,
    padBottomPx,
  };
}

export type AlignmentCommand =
  | 'center-h'
  | 'center-v'
  | 'align-left'
  | 'align-right'
  | 'align-top'
  | 'align-bottom'
  | 'match-width'
  | 'match-height'
  | 'fit-inside'
  | 'fill-frame'
  | 'reset';

/**
 * Computes aligned transform for target image relative to a reference rectangle
 * (either Image A's frame or the expanded canvas).
 */
export function applyMergeAlignment(
  target: MergeImageTransform,
  nativeWidth: number,
  nativeHeight: number,
  refRect: { x: number; y: number; width: number; height: number },
  command: AlignmentCommand
): MergeImageTransform {
  const safeNativeW = Math.max(1, nativeWidth);
  const safeNativeH = Math.max(1, nativeHeight);
  const aspect = safeNativeW / safeNativeH;

  const next = { ...target };

  switch (command) {
    case 'center-h':
      next.x = Math.round(refRect.x + (refRect.width - next.width) / 2);
      break;
    case 'center-v':
      next.y = Math.round(refRect.y + (refRect.height - next.height) / 2);
      break;
    case 'align-left':
      next.x = Math.round(refRect.x);
      break;
    case 'align-right':
      next.x = Math.round(refRect.x + refRect.width - next.width);
      break;
    case 'align-top':
      next.y = Math.round(refRect.y);
      break;
    case 'align-bottom':
      next.y = Math.round(refRect.y + refRect.height - next.height);
      break;
    case 'match-width': {
      next.width = Math.round(refRect.width);
      if (next.preserveAspectRatio) {
        next.height = Math.max(1, Math.round(next.width / aspect));
      }
      next.scale = Number((next.width / safeNativeW).toFixed(4));
      break;
    }
    case 'match-height': {
      next.height = Math.round(refRect.height);
      if (next.preserveAspectRatio) {
        next.width = Math.max(1, Math.round(next.height * aspect));
      }
      next.scale = Number((next.width / safeNativeW).toFixed(4));
      break;
    }
    case 'fit-inside': {
      const scaleX = refRect.width / safeNativeW;
      const scaleY = refRect.height / safeNativeH;
      const fitScale = Math.min(scaleX, scaleY);
      next.width = Math.max(1, Math.round(safeNativeW * fitScale));
      next.height = Math.max(1, Math.round(safeNativeH * fitScale));
      next.scale = Number(fitScale.toFixed(4));
      next.x = Math.round(refRect.x + (refRect.width - next.width) / 2);
      next.y = Math.round(refRect.y + (refRect.height - next.height) / 2);
      break;
    }
    case 'fill-frame': {
      const scaleX = refRect.width / safeNativeW;
      const scaleY = refRect.height / safeNativeH;
      const fillScale = Math.max(scaleX, scaleY);
      next.width = Math.max(1, Math.round(safeNativeW * fillScale));
      next.height = Math.max(1, Math.round(safeNativeH * fillScale));
      next.scale = Number(fillScale.toFixed(4));
      next.x = Math.round(refRect.x + (refRect.width - next.width) / 2);
      next.y = Math.round(refRect.y + (refRect.height - next.height) / 2);
      break;
    }
    case 'reset': {
      next.width = safeNativeW;
      next.height = safeNativeH;
      next.scale = 1;
      next.rotation = 0;
      next.x = Math.round(refRect.x);
      next.y = Math.round(refRect.y);
      break;
    }
  }

  return next;
}

/**
 * Checks whether Image B is being upscaled beyond its native source resolution (scale > 1.0).
 */
export function checkImageBUpscaleWarning(
  transformB: MergeImageTransform,
  nativeWidth: number,
  nativeHeight: number
): { isUpscaled: boolean; scalePercent: number; message: string | null } {
  if (nativeWidth <= 0 || nativeHeight <= 0) {
    return { isUpscaled: false, scalePercent: 100, message: null };
  }
  const ratioW = transformB.width / nativeWidth;
  const ratioH = transformB.height / nativeHeight;
  const maxRatio = Math.max(ratioW, ratioH, transformB.scale);
  const scalePercent = Math.round(maxRatio * 100);

  if (maxRatio > 1.01) {
    return {
      isUpscaled: true,
      scalePercent,
      message: `Image B is scaled to ${scalePercent}% of its native resolution (${nativeWidth}×${nativeHeight}px → ${transformB.width}×${transformB.height}px). Interpolation may reduce effective sharpness.`,
    };
  }
  return { isUpscaled: false, scalePercent, message: null };
}

/**
 * Snaps candidate (x, y) coordinates to reference edges and centers within snapThreshold px.
 */
export function computeSnappedPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  canvasWidth: number,
  canvasHeight: number,
  refRect: { x: number; y: number; width: number; height: number },
  snapThreshold = 8
): { x: number; y: number; snappedXGuide: number | null; snappedYGuide: number | null } {
  let snappedX = x;
  let snappedY = y;
  let snappedXGuide: number | null = null;
  let snappedYGuide: number | null = null;

  const xTargets = [
    { val: 0, guide: 0 },
    { val: canvasWidth - width, guide: canvasWidth },
    { val: Math.round((canvasWidth - width) / 2), guide: Math.round(canvasWidth / 2) },
    { val: refRect.x, guide: refRect.x },
    { val: refRect.x + refRect.width - width, guide: refRect.x + refRect.width },
    { val: Math.round(refRect.x + (refRect.width - width) / 2), guide: Math.round(refRect.x + refRect.width / 2) },
  ];

  const yTargets = [
    { val: 0, guide: 0 },
    { val: canvasHeight - height, guide: canvasHeight },
    { val: Math.round((canvasHeight - height) / 2), guide: Math.round(canvasHeight / 2) },
    { val: refRect.y, guide: refRect.y },
    { val: refRect.y + refRect.height - height, guide: refRect.y + refRect.height },
    { val: Math.round(refRect.y + (refRect.height - height) / 2), guide: Math.round(refRect.y + refRect.height / 2) },
  ];

  for (const t of xTargets) {
    if (Math.abs(x - t.val) <= snapThreshold) {
      snappedX = t.val;
      snappedXGuide = t.guide;
      break;
    }
  }

  for (const t of yTargets) {
    if (Math.abs(y - t.val) <= snapThreshold) {
      snappedY = t.val;
      snappedYGuide = t.guide;
      break;
    }
  }

  return { x: snappedX, y: snappedY, snappedXGuide, snappedYGuide };
}
