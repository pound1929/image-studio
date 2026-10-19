import {
  AspectRatioOption,
  BatchCropConfig,
  CropRegion,
} from '../types/studio';

export const DEFAULT_BATCH_CROP_CONFIG: BatchCropConfig = {
  ratio: 'original',
  customRatioW: 16,
  customRatioH: 9,
  strategy: 'same-geometry',
  sharedCrop: { x: 0, y: 0, width: 1, height: 1 },
  individualCrops: {},
  outputFormat: 'png',
  namingPattern: '{name}_cropped',
};

export function getNumericAspectRatio(
  option: AspectRatioOption,
  sourceWidth: number,
  sourceHeight: number,
  customW = 16,
  customH = 9
): number {
  if (sourceHeight <= 0) return 1;
  switch (option) {
    case 'original':
      return sourceWidth / sourceHeight;
    case '1:1':
      return 1;
    case '4:3':
      return 4 / 3;
    case '3:2':
      return 3 / 2;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '4:5':
      return 4 / 5;
    case 'custom':
      return customH > 0 ? Math.max(0.05, customW / customH) : 1;
  }
}

/**
 * Computes a centered normalized CropRegion (0..1) inside an image of (sourceWidth x sourceHeight)
 * that strictly adheres to the requested target aspect ratio without stretching pixels.
 */
export function computeAspectCropRegion(
  sourceWidth: number,
  sourceHeight: number,
  option: AspectRatioOption,
  customW = 16,
  customH = 9,
  offsetX = 0, // -0.5 to 0.5 normalized offset
  offsetY = 0
): CropRegion {
  if (option === 'original' || sourceWidth <= 0 || sourceHeight <= 0) {
    return { x: 0, y: 0, width: 1, height: 1 };
  }

  const targetRatio = getNumericAspectRatio(option, sourceWidth, sourceHeight, customW, customH);
  const sourceRatio = sourceWidth / sourceHeight;

  let normW = 1;
  let normH = 1;

  if (sourceRatio > targetRatio) {
    // Source is wider than target ratio -> full height, narrower width
    normH = 1;
    normW = targetRatio / sourceRatio;
  } else {
    // Source is taller than target ratio -> full width, shorter height
    normW = 1;
    normH = sourceRatio / targetRatio;
  }

  const maxX = Math.max(0, 1 - normW);
  const maxY = Math.max(0, 1 - normH);

  const centerX = maxX / 2;
  const centerY = maxY / 2;

  const x = Math.max(0, Math.min(maxX, centerX + offsetX * maxX));
  const y = Math.max(0, Math.min(maxY, centerY + offsetY * maxY));

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(normW.toFixed(4)),
    height: Number(normH.toFixed(4)),
  };
}

/**
 * Converts a normalized CropRegion (0..1) into exact integer pixel coordinates.
 */
export function normalizedToPixelCrop(
  crop: CropRegion,
  sourceWidth: number,
  sourceHeight: number
): { sx: number; sy: number; sw: number; sh: number } {
  const sx = Math.max(0, Math.min(sourceWidth - 1, Math.round(crop.x * sourceWidth)));
  const sy = Math.max(0, Math.min(sourceHeight - 1, Math.round(crop.y * sourceHeight)));
  const sw = Math.max(1, Math.min(sourceWidth - sx, Math.round(crop.width * sourceWidth)));
  const sh = Math.max(1, Math.min(sourceHeight - sy, Math.round(crop.height * sourceHeight)));
  return { sx, sy, sw, sh };
}
