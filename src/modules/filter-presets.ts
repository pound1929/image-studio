import { FilterPreset, ImageAdjustments } from '../types/studio';
import { DEFAULT_ADJUSTMENTS } from './smart-adjustments';

export const BUILT_IN_PRESETS: FilterPreset[] = [
  // Natural
  {
    id: 'original',
    name: 'Original',
    category: 'Natural',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
  },
  {
    id: 'auto-enhance',
    name: 'Auto Enhance',
    category: 'Natural',
    adjustments: {
      exposure: 8,
      brightness: 6,
      contrast: 14,
      highlights: -10,
      shadows: 14,
      whites: 6,
      blacks: -4,
      saturation: 6,
      vibrance: 16,
      clarity: 10,
      sharpness: 12,
    },
  },
  {
    id: 'natural',
    name: 'Natural',
    category: 'Natural',
    adjustments: {
      brightness: 4,
      contrast: 8,
      highlights: -6,
      shadows: 8,
      vibrance: 12,
      sharpness: 8,
    },
  },
  {
    id: 'balanced',
    name: 'Balanced',
    category: 'Natural',
    adjustments: {
      exposure: 4,
      contrast: 10,
      highlights: -18,
      shadows: 20,
      whites: 5,
      blacks: -5,
      vibrance: 10,
    },
  },
  {
    id: 'clean',
    name: 'Clean',
    category: 'Natural',
    adjustments: {
      brightness: 8,
      contrast: 12,
      whites: 14,
      shadows: 6,
      temperature: -4,
      clarity: 8,
    },
  },

  // Portrait
  {
    id: 'soft-portrait',
    name: 'Soft Portrait',
    category: 'Portrait',
    adjustments: {
      exposure: 6,
      contrast: -10,
      highlights: -12,
      shadows: 16,
      clarity: -15,
      vibrance: 8,
      fade: 10,
    },
  },
  {
    id: 'warm-skin',
    name: 'Warm Skin',
    category: 'Portrait',
    adjustments: {
      brightness: 5,
      contrast: 6,
      temperature: 18,
      tint: 6,
      vibrance: 14,
      highlights: -8,
    },
  },
  {
    id: 'natural-skin',
    name: 'Natural Skin',
    category: 'Portrait',
    adjustments: {
      exposure: 4,
      contrast: 4,
      highlights: -10,
      shadows: 10,
      temperature: 6,
      saturation: -4,
      vibrance: 12,
    },
  },
  {
    id: 'bright-portrait',
    name: 'Bright Portrait',
    category: 'Portrait',
    adjustments: {
      exposure: 14,
      brightness: 10,
      contrast: 8,
      highlights: -14,
      shadows: 18,
      whites: 10,
      vibrance: 10,
    },
  },

  // Landscape
  {
    id: 'vivid-landscape',
    name: 'Vivid Landscape',
    category: 'Landscape',
    adjustments: {
      contrast: 20,
      highlights: -20,
      shadows: 18,
      saturation: 16,
      vibrance: 24,
      clarity: 22,
      sharpness: 18,
    },
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    category: 'Landscape',
    adjustments: {
      exposure: 6,
      contrast: 12,
      temperature: 32,
      tint: 10,
      highlights: -12,
      shadows: 14,
      vibrance: 20,
      vignette: 12,
    },
  },
  {
    id: 'deep-contrast',
    name: 'Deep Contrast',
    category: 'Landscape',
    adjustments: {
      contrast: 32,
      highlights: -16,
      shadows: -8,
      whites: 14,
      blacks: -18,
      clarity: 24,
      saturation: 8,
    },
  },
  {
    id: 'green-boost',
    name: 'Green Boost',
    category: 'Landscape',
    adjustments: {
      contrast: 12,
      shadows: 14,
      temperature: -6,
      tint: -14,
      vibrance: 26,
      saturation: 12,
      clarity: 14,
    },
  },

  // Creative
  {
    id: 'vintage',
    name: 'Vintage',
    category: 'Creative',
    adjustments: {
      contrast: -8,
      temperature: 22,
      tint: 8,
      saturation: -18,
      fade: 28,
      vignette: 24,
    },
  },
  {
    id: 'film',
    name: 'Film',
    category: 'Creative',
    adjustments: {
      contrast: 14,
      highlights: -16,
      shadows: 10,
      blacks: -8,
      fade: 18,
      vibrance: 10,
      temperature: 8,
      vignette: 16,
    },
  },
  {
    id: 'matte',
    name: 'Matte',
    category: 'Creative',
    adjustments: {
      contrast: -6,
      highlights: -14,
      shadows: 18,
      fade: 36,
      saturation: -8,
    },
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    category: 'Creative',
    adjustments: {
      contrast: 24,
      highlights: -20,
      shadows: -6,
      temperature: -12,
      tint: -6,
      vibrance: 14,
      fade: 12,
      vignette: 22,
    },
  },
  {
    id: 'black-and-white',
    name: 'Black and White',
    category: 'Creative',
    adjustments: {
      contrast: 26,
      highlights: -12,
      shadows: 8,
      whites: 12,
      blacks: -14,
      saturation: -100,
      vibrance: -100,
      clarity: 20,
      sharpness: 14,
    },
  },
  {
    id: 'warm',
    name: 'Warm',
    category: 'Creative',
    adjustments: {
      temperature: 28,
      tint: 8,
      brightness: 4,
      vibrance: 12,
    },
  },
  {
    id: 'cool',
    name: 'Cool',
    category: 'Creative',
    adjustments: {
      temperature: -28,
      tint: -6,
      contrast: 10,
      clarity: 8,
    },
  },
  {
    id: 'dramatic',
    name: 'Dramatic',
    category: 'Creative',
    adjustments: {
      exposure: -6,
      contrast: 38,
      highlights: -24,
      shadows: -10,
      whites: 16,
      blacks: -20,
      saturation: -14,
      clarity: 32,
      vignette: 28,
    },
  },
];

/**
 * Applies a preset cleanly by replacing previous preset adjustments with the new preset's baseline
 * (avoiding unintended cumulative stacking).
 */
export function resolvePresetAdjustments(preset: FilterPreset): ImageAdjustments {
  return {
    ...DEFAULT_ADJUSTMENTS,
    ...preset.adjustments,
  };
}
