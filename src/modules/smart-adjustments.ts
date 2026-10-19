import { ImageAdjustments, LinkedAdjustmentConfig } from '../types/studio';

export const DEFAULT_ADJUSTMENTS: ImageAdjustments = {
  brightness: 0,
  exposure: 0,
  contrast: 0,
  highlights: 0,
  shadows: 0,
  whites: 0,
  blacks: 0,
  saturation: 0,
  vibrance: 0,
  temperature: 0,
  tint: 0,
  sharpness: 0,
  clarity: 0,
  fade: 0,
  vignette: 0,
};

export const DEFAULT_LINKED_CONFIG: LinkedAdjustmentConfig = {
  enabled: true,
  linkBrightnessExposure: true,
  linkContrastHighlightsShadows: true,
  linkTemperatureTint: true,
};

export function clampAdjustment(val: number, min = -100, max = 100): number {
  if (Number.isNaN(val)) return 0;
  return Math.max(min, Math.min(max, Math.round(val)));
}

/**
 * Predictable, clamped linked adjustment calculation without feedback loops.
 * Computes delta from previous state and applies deterministic proportional coupling.
 */
export function applyLinkedAdjustment(
  current: ImageAdjustments,
  key: keyof ImageAdjustments,
  newValue: number,
  linked: LinkedAdjustmentConfig
): ImageAdjustments {
  const clampedNew =
    key === 'sharpness' || key === 'fade'
      ? clampAdjustment(newValue, 0, 100)
      : clampAdjustment(newValue, -100, 100);

  const next: ImageAdjustments = {
    ...current,
    [key]: clampedNew,
  };

  if (!linked.enabled) {
    return next;
  }

  const delta = clampedNew - current[key];
  if (delta === 0) return next;

  // 1. Brightness <-> Exposure coupling
  if (linked.linkBrightnessExposure) {
    if (key === 'brightness') {
      next.exposure = clampAdjustment(current.exposure + delta * 0.35);
    } else if (key === 'exposure') {
      next.brightness = clampAdjustment(current.brightness + delta * 0.45);
      // Exposure also gently lifts or lowers highlights
      next.highlights = clampAdjustment(current.highlights + delta * 0.2);
    }
  }

  // 2. Contrast <-> Highlights & Shadows detail preservation
  if (linked.linkContrastHighlightsShadows) {
    if (key === 'contrast') {
      // Increasing contrast recovers highlight and shadow detail slightly so they don't clip
      next.highlights = clampAdjustment(current.highlights - delta * 0.25);
      next.shadows = clampAdjustment(current.shadows + delta * 0.25);
    }
  }

  // 3. Temperature <-> Tint natural white balance compensation
  if (linked.linkTemperatureTint) {
    if (key === 'temperature') {
      next.tint = clampAdjustment(current.tint + delta * 0.18);
    }
  }

  return next;
}

/**
 * Analyzes an ImageData histogram to propose balanced non-destructive Auto Enhance adjustments.
 * Avoids aggressive color shifts.
 */
export function computeAutoEnhance(imageData: ImageData): Partial<ImageAdjustments> {
  const data = imageData.data;
  const totalPixels = data.length / 4;
  if (totalPixels === 0) return { ...DEFAULT_ADJUSTMENTS };

  let sumLum = 0;
  let darkCount = 0;
  let brightCount = 0;
  let sumR = 0;
  let sumG = 0;
  let sumB = 0;
  let sumSat = 0;

  // Sample every 4th pixel for fast analysis
  const step = Math.max(1, Math.floor(totalPixels / 10000)) * 4;
  let sampled = 0;

  for (let i = 0; i < data.length; i += step) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    sumLum += lum;
    if (lum < 45) darkCount++;
    if (lum > 215) brightCount++;

    sumR += r;
    sumG += g;
    sumB += b;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    const sat = maxC === 0 ? 0 : (maxC - minC) / maxC;
    sumSat += sat;
    sampled++;
  }

  const avgLum = sumLum / sampled; // 0..255, target ~128
  const darkRatio = darkCount / sampled;
  const brightRatio = brightCount / sampled;
  const avgSat = sumSat / sampled; // 0..1

  // Propose gentle, non-aggressive adjustments
  const lumDiff = 128 - avgLum;
  const exposure = clampAdjustment((lumDiff / 128) * 32, -25, 25);
  const brightness = clampAdjustment((lumDiff / 128) * 18, -20, 20);
  const contrast = clampAdjustment(darkRatio < 0.05 && brightRatio < 0.05 ? 18 : 10, 0, 25);
  const shadows = darkRatio > 0.25 ? clampAdjustment(darkRatio * 45, 5, 30) : 8;
  const highlights = brightRatio > 0.2 ? clampAdjustment(-brightRatio * 45, -30, -5) : -6;
  const vibrance = avgSat < 0.35 ? 16 : 8;
  const saturation = avgSat < 0.25 ? 8 : 4;
  const clarity = 10;
  const sharpness = 12;

  // Gentle white balance nudge if strong cast exists
  const avgR = sumR / sampled;
  const avgB = sumB / sampled;
  const rbDiff = avgR - avgB;
  const temperature = clampAdjustment((-rbDiff / 255) * 20, -12, 12);

  return {
    ...DEFAULT_ADJUSTMENTS,
    exposure,
    brightness,
    contrast,
    highlights,
    shadows,
    whites: 4,
    blacks: -4,
    saturation,
    vibrance,
    temperature,
    tint: 0,
    sharpness,
    clarity,
    fade: 0,
    vignette: 0,
  };
}

/**
 * Applies all 15 adjustments to an ImageData buffer in place.
 */
export function processImageAdjustments(
  imageData: ImageData,
  adj: ImageAdjustments,
  isPreview = false
): ImageData {
  const isDefault = Object.values(adj).every((v) => v === 0);
  if (isDefault) return imageData;

  const data = imageData.data;
  const width = imageData.width;
  const height = imageData.height;

  const exposureFactor = Math.pow(2, adj.exposure / 50);
  const brightnessOffset = (adj.brightness / 100) * 85;
  // Contrast factor
  const contrastGain = Math.pow((adj.contrast + 100) / 100, 2);
  const clarityGain = adj.clarity / 100;
  const fadeLift = (adj.fade / 100) * 45;
  const satFactor = 1 + adj.saturation / 100;
  const vibFactor = adj.vibrance / 100;
  const tempShift = (adj.temperature / 100) * 35;
  const tintShift = (adj.tint / 100) * 30;
  const vignetteStrength = adj.vignette / 100;

  const cx = width / 2;
  const cy = height / 2;
  const maxDist = Math.sqrt(cx * cx + cy * cy) || 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (data[idx + 3] === 0) continue; // preserve transparent pixels

      let r = data[idx];
      let g = data[idx + 1];
      let b = data[idx + 2];

      // 1. Exposure & Brightness
      r = r * exposureFactor + brightnessOffset;
      g = g * exposureFactor + brightnessOffset;
      b = b * exposureFactor + brightnessOffset;

      // 2. Temperature & Tint
      r += tempShift;
      b -= tempShift;
      g += tintShift;

      // 3. Luminance for Highlights / Shadows / Whites / Blacks
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      const clampedLum = Math.max(0, Math.min(1, lum));

      // Shadows & Blacks affect low luminance; Highlights & Whites affect high luminance
      const shadowWeight = Math.pow(1 - clampedLum, 2);
      const highlightWeight = Math.pow(clampedLum, 2);
      const blackWeight = Math.pow(1 - clampedLum, 4);
      const whiteWeight = Math.pow(clampedLum, 4);

      const toneDelta =
        shadowWeight * (adj.shadows * 0.75) +
        highlightWeight * (adj.highlights * 0.75) +
        blackWeight * (adj.blacks * 0.65) +
        whiteWeight * (adj.whites * 0.65);

      r += toneDelta;
      g += toneDelta;
      b += toneDelta;

      // 4. Contrast & Midtone Clarity
      const midtoneMask = 4 * clampedLum * (1 - clampedLum);
      const effectiveContrast = contrastGain * (1 + clarityGain * midtoneMask * 0.35);
      r = (r - 128) * effectiveContrast + 128;
      g = (g - 128) * effectiveContrast + 128;
      b = (b - 128) * effectiveContrast + 128;

      // 5. Fade (matte black point lift)
      if (fadeLift > 0) {
        r = r * (1 - fadeLift / 255) + fadeLift;
        g = g * (1 - fadeLift / 255) + fadeLift;
        b = b * (1 - fadeLift / 255) + fadeLift;
      }

      // 6. Saturation & Vibrance (independent effects)
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const currentSat = maxC === 0 ? 0 : (maxC - minC) / 255;
      // Vibrance boosts muted colors more than already saturated colors
      const dynamicVib = 1 + vibFactor * (1 - Math.min(1, currentSat * 1.4));
      const combinedSat = Math.max(0, satFactor * dynamicVib);

      r = gray + (r - gray) * combinedSat;
      g = gray + (g - gray) * combinedSat;
      b = gray + (b - gray) * combinedSat;

      // 7. Vignette
      if (vignetteStrength !== 0) {
        const dx = x - cx;
        const dy = y - cy;
        const distRatio = Math.sqrt(dx * dx + dy * dy) / maxDist;
        const vigMask = Math.pow(distRatio, 1.8);
        const vigFactor = 1 - vignetteStrength * vigMask * 0.75;
        r *= vigFactor;
        g *= vigFactor;
        b *= vigFactor;
      }

      data[idx] = Math.max(0, Math.min(255, Math.round(r)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  // 8. Sharpness (lightweight unsharp mask on luminance if > 0; skip during live preview for instant 60fps UI)
  if (!isPreview && adj.sharpness > 0 && width > 4 && height > 4) {
    const amount = (adj.sharpness / 100) * 0.45;
    const copy = new Uint8ClampedArray(data);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) {
          const center = copy[idx + c];
          const neighbors =
            (copy[((y - 1) * width + x) * 4 + c] +
              copy[((y + 1) * width + x) * 4 + c] +
              copy[(y * width + (x - 1)) * 4 + c] +
              copy[(y * width + (x + 1)) * 4 + c]) *
            0.25;
          const sharpened = center + (center - neighbors) * amount * 2.5;
          data[idx + c] = Math.max(0, Math.min(255, Math.round(sharpened)));
        }
      }
    }
  }

  return imageData;
}
