import {
  CropRegion,
  DocEnhancementMode,
  Point2D,
  SmartDocDetectionResult,
} from '../types/studio';

/**
 * Geometric document boundary & text region detector using spatial luminance gradients and contrast density.
 * Runs in browser memory without uploading anything externally.
 * Also provides perspective homography correction and document enhancement modes.
 */
export function detectDocumentAndTextRegions(
  imageData: ImageData,
  assetId: string
): SmartDocDetectionResult {
  const { width, height, data } = imageData;
  if (width < 8 || height < 8) {
    return createFallbackDetection(assetId);
  }

  // Compute row and column edge energy profiles to locate document boundaries and text bounding box
  const rowEdges = new Float32Array(height);
  const colEdges = new Float32Array(width);
  const rowTextEnergy = new Float32Array(height);
  const colTextEnergy = new Float32Array(width);

  let totalEdgeEnergy = 0;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const idx = (y * width + x) * 4;
      const idxLeft = (y * width + (x - 1)) * 4;
      const idxRight = (y * width + (x + 1)) * 4;
      const idxUp = ((y - 1) * width + x) * 4;
      const idxDown = ((y + 1) * width + x) * 4;

      const lumLeft = 0.299 * data[idxLeft] + 0.587 * data[idxLeft + 1] + 0.114 * data[idxLeft + 2];
      const lumRight = 0.299 * data[idxRight] + 0.587 * data[idxRight + 1] + 0.114 * data[idxRight + 2];
      const lumUp = 0.299 * data[idxUp] + 0.587 * data[idxUp + 1] + 0.114 * data[idxUp + 2];
      const lumDown = 0.299 * data[idxDown] + 0.587 * data[idxDown + 1] + 0.114 * data[idxDown + 2];
      const lumCenter = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];

      const gx = Math.abs(lumRight - lumLeft);
      const gy = Math.abs(lumDown - lumUp);
      const mag = gx + gy;

      rowEdges[y] += mag;
      colEdges[x] += mag;
      totalEdgeEnergy += mag;

      // High-frequency horizontal transitions typical of text strokes
      if (gx > 38 && lumCenter < 185) {
        rowTextEnergy[y] += gx;
        colTextEnergy[x] += gx;
      }
    }
  }

  const avgRowEdge = totalEdgeEnergy / height || 1;
  const avgColEdge = totalEdgeEnergy / width || 1;

  // Locate document bounds from outer contrast transitions
  let docTop = Math.round(height * 0.05);
  let docBottom = Math.round(height * 0.95);
  let docLeft = Math.round(width * 0.05);
  let docRight = Math.round(width * 0.95);

  const edgeThresholdRow = avgRowEdge * 0.42;
  const edgeThresholdCol = avgColEdge * 0.42;

  for (let y = 2; y < height * 0.4; y++) {
    if (rowEdges[y] > edgeThresholdRow) {
      docTop = y;
      break;
    }
  }
  for (let y = height - 3; y > height * 0.6; y--) {
    if (rowEdges[y] > edgeThresholdRow) {
      docBottom = y;
      break;
    }
  }
  for (let x = 2; x < width * 0.4; x++) {
    if (colEdges[x] > edgeThresholdCol) {
      docLeft = x;
      break;
    }
  }
  for (let x = width - 3; x > width * 0.6; x--) {
    if (colEdges[x] > edgeThresholdCol) {
      docRight = x;
      break;
    }
  }

  // Locate text region bounding box
  let maxRowText = 0;
  let maxColText = 0;
  for (let y = 0; y < height; y++) if (rowTextEnergy[y] > maxRowText) maxRowText = rowTextEnergy[y];
  for (let x = 0; x < width; x++) if (colTextEnergy[x] > maxColText) maxColText = colTextEnergy[x];

  let textTop = docTop;
  let textBottom = docBottom;
  let textLeft = docLeft;
  let textRight = docRight;

  if (maxRowText > 0 && maxColText > 0) {
    const rThresh = maxRowText * 0.15;
    const cThresh = maxColText * 0.15;
    for (let y = docTop; y <= docBottom; y++) {
      if (rowTextEnergy[y] >= rThresh) {
        textTop = y;
        break;
      }
    }
    for (let y = docBottom; y >= textTop; y--) {
      if (rowTextEnergy[y] >= rThresh) {
        textBottom = y;
        break;
      }
    }
    for (let x = docLeft; x <= docRight; x++) {
      if (colTextEnergy[x] >= cThresh) {
        textLeft = x;
        break;
      }
    }
    for (let x = docRight; x >= textLeft; x--) {
      if (colTextEnergy[x] >= cThresh) {
        textRight = x;
        break;
      }
    }
  }

  const normLeft = Number(Math.max(0.01, Math.min(0.45, docLeft / width)).toFixed(3));
  const normTop = Number(Math.max(0.01, Math.min(0.45, docTop / height)).toFixed(3));
  const normRight = Number(Math.max(0.55, Math.min(0.99, docRight / width)).toFixed(3));
  const normBottom = Number(Math.max(0.55, Math.min(0.99, docBottom / height)).toFixed(3));

  const corners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: normLeft, y: normTop },
    { x: normRight, y: normTop },
    { x: normRight, y: normBottom },
    { x: normLeft, y: normBottom },
  ];

  const tLeft = Number(Math.max(0, Math.min(0.85, textLeft / width)).toFixed(3));
  const tTop = Number(Math.max(0, Math.min(0.85, textTop / height)).toFixed(3));
  const tRight = Number(Math.max(tLeft + 0.1, Math.min(1, textRight / width)).toFixed(3));
  const tBottom = Number(Math.max(tTop + 0.1, Math.min(1, textBottom / height)).toFixed(3));

  const textBounds: CropRegion = {
    x: tLeft,
    y: tTop,
    width: Number((tRight - tLeft).toFixed(3)),
    height: Number((tBottom - tTop).toFixed(3)),
  };

  // Confidence calculation based on edge contrast clarity
  const areaCoverage = (normRight - normLeft) * (normBottom - normTop);
  const edgeStrengthScore = Math.min(1, totalEdgeEnergy / (width * height * 24));
  const confidence = Number(
    Math.max(0.35, Math.min(0.98, 0.55 + edgeStrengthScore * 0.35 + (areaCoverage > 0.25 ? 0.08 : -0.15))).toFixed(2)
  );

  return {
    assetId,
    corners,
    textBounds,
    confidence,
    detectedAngle: 0,
    rotation90: 0,
    deskewAngle: 0,
    boundaryMode: 'document',
    textMargin: 0.03,
    enhancement: 'original',
    status: 'done',
  };
}

export function createFallbackDetection(assetId: string): SmartDocDetectionResult {
  return {
    assetId,
    corners: [
      { x: 0.05, y: 0.05 },
      { x: 0.95, y: 0.05 },
      { x: 0.95, y: 0.95 },
      { x: 0.05, y: 0.95 },
    ],
    textBounds: { x: 0.08, y: 0.08, width: 0.84, height: 0.84 },
    confidence: 0.5,
    detectedAngle: 0,
    rotation90: 0,
    deskewAngle: 0,
    boundaryMode: 'manual',
    textMargin: 0.03,
    enhancement: 'original',
    status: 'done',
  };
}

/**
 * Applies bilinear quadrilateral warp (perspective correction) from 4 normalized corners
 * onto a rectangular output ImageData buffer.
 */
export function warpDocumentPerspective(
  sourceData: ImageData,
  corners: [Point2D, Point2D, Point2D, Point2D]
): ImageData {
  const sw = sourceData.width;
  const sh = sourceData.height;
  const [tl, tr, br, bl] = corners;

  const topWidth = Math.hypot((tr.x - tl.x) * sw, (tr.y - tl.y) * sh);
  const bottomWidth = Math.hypot((br.x - bl.x) * sw, (br.y - bl.y) * sh);
  const leftHeight = Math.hypot((bl.x - tl.x) * sw, (bl.y - tl.y) * sh);
  const rightHeight = Math.hypot((br.x - tr.x) * sw, (br.y - tr.y) * sh);

  const outW = Math.max(16, Math.round(Math.max(topWidth, bottomWidth)));
  const outH = Math.max(16, Math.round(Math.max(leftHeight, rightHeight)));

  const out = new ImageData(outW, outH);
  const sBuf = sourceData.data;
  const dBuf = out.data;

  for (let y = 0; y < outH; y++) {
    const v = outH > 1 ? y / (outH - 1) : 0;
    for (let x = 0; x < outW; x++) {
      const u = outW > 1 ? x / (outW - 1) : 0;

      // Bilinear interpolation in quadrilateral coordinates
      const normX =
        (1 - u) * (1 - v) * tl.x +
        u * (1 - v) * tr.x +
        u * v * br.x +
        (1 - u) * v * bl.x;
      const normY =
        (1 - u) * (1 - v) * tl.y +
        u * (1 - v) * tr.y +
        u * v * br.y +
        (1 - u) * v * bl.y;

      const srcX = Math.max(0, Math.min(sw - 1, Math.round(normX * (sw - 1))));
      const srcY = Math.max(0, Math.min(sh - 1, Math.round(normY * (sh - 1))));

      const sIdx = (srcY * sw + srcX) * 4;
      const dIdx = (y * outW + x) * 4;
      dBuf[dIdx] = sBuf[sIdx];
      dBuf[dIdx + 1] = sBuf[sIdx + 1];
      dBuf[dIdx + 2] = sBuf[sIdx + 2];
      dBuf[dIdx + 3] = sBuf[sIdx + 3];
    }
  }

  return out;
}

/**
 * Applies document scanner enhancement filters (Grayscale, High-Contrast, B&W, Shadow Reduction).
 */
export function applyDocumentEnhancement(
  imageData: ImageData,
  mode: DocEnhancementMode
): ImageData {
  if (mode === 'original') return imageData;

  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (mode === 'grayscale') {
      const v = Math.round(lum);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
    } else if (mode === 'high-contrast') {
      const stretched = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.65 + 135)));
      data[i] = stretched;
      data[i + 1] = stretched;
      data[i + 2] = stretched;
    } else if (mode === 'bw') {
      const bw = lum > 142 ? 255 : 0;
      data[i] = bw;
      data[i + 1] = bw;
      data[i + 2] = bw;
    } else if (mode === 'shadow-reduction') {
      // Lift uneven paper shadows while keeping dark ink crisp
      const shadowLift = lum < 190 && lum > 70 ? (lum - 70) * 0.45 : lum >= 190 ? 55 : 0;
      const factor = lum > 0 ? Math.min(1.6, (lum + shadowLift) / lum) : 1;
      data[i] = Math.min(255, Math.round(r * factor));
      data[i + 1] = Math.min(255, Math.round(g * factor));
      data[i + 2] = Math.min(255, Math.round(b * factor));
    }
  }

  return imageData;
}
