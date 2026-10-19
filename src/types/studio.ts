export type AppMode = 'edit' | 'smart' | 'crop';
export type CropSubMode = 'batch' | 'smart-doc' | 'merge';
export type EditTool = 'move' | 'crop' | 'brush' | 'eraser' | 'text' | 'rect' | 'line';
export type ExportFormat = 'png' | 'jpeg' | 'webp';

export interface ImageAdjustments {
  brightness: number;
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  whites: number;
  blacks: number;
  saturation: number;
  vibrance: number;
  temperature: number;
  tint: number;
  sharpness: number;
  clarity: number;
  fade: number;
  vignette: number;
}

export interface LinkedAdjustmentConfig {
  enabled: boolean;
  linkBrightnessExposure: boolean;
  linkContrastHighlightsShadows: boolean;
  linkTemperatureTint: boolean;
}

export interface FilterPreset {
  id: string;
  name: string;
  category: 'Natural' | 'Portrait' | 'Landscape' | 'Creative' | 'Custom';
  adjustments: Partial<ImageAdjustments>;
  isCustom?: boolean;
}

export type LayerType = 'image' | 'text' | 'rect' | 'line' | 'brush';

export interface BrushPoint {
  x: number;
  y: number;
}

export interface StudioLayer {
  id: string;
  name: string;
  type: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 100
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  rotation: number; // degrees
  flipH: boolean;
  flipV: boolean;
  preserveAspectRatio: boolean;
  sourceAssetId?: string;
  // Text overlay properties
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontColor?: string;
  textAlign?: 'left' | 'center' | 'right';
  // Shape / Brush properties
  strokeColor?: string;
  fillColor?: string;
  strokeWidth?: number;
  points?: BrushPoint[];
  isEraser?: boolean;
}

export interface SourceImageAsset {
  id: string;
  name: string;
  mimeType: string;
  fileSize: number;
  width: number;
  height: number;
  thumbnailUrl: string;
  element?: HTMLImageElement;
  createdAt: number;
}

export interface CropRegion {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  width: number; // normalized 0..1
  height: number; // normalized 0..1
}

export type AspectRatioOption = 'original' | '1:1' | '4:3' | '3:2' | '16:9' | '9:16' | '4:5' | 'custom';

export interface BatchCropConfig {
  ratio: AspectRatioOption;
  customRatioW: number;
  customRatioH: number;
  strategy: 'same-geometry' | 'individual-position';
  sharedCrop: CropRegion;
  individualCrops: Record<string, CropRegion>; // assetId -> CropRegion
  targetWidth?: number;
  targetHeight?: number;
  outputFormat: ExportFormat;
  namingPattern: string; // e.g., "{name}_cropped"
}

export interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

export type DocEnhancementMode = 'original' | 'grayscale' | 'high-contrast' | 'bw' | 'shadow-reduction';
export type SmartCropBoundaryMode = 'document' | 'text' | 'manual';

export interface SmartDocDetectionResult {
  assetId: string;
  corners: [Point2D, Point2D, Point2D, Point2D]; // TL, TR, BR, BL in normalized coords
  textBounds: CropRegion;
  confidence: number; // 0..1
  detectedAngle: number; // degrees
  rotation90: number; // 0, 90, 180, 270
  deskewAngle: number; // -15..15
  boundaryMode: SmartCropBoundaryMode;
  textMargin: number; // normalized 0..0.2
  enhancement: DocEnhancementMode;
  status: 'idle' | 'processing' | 'done' | 'error';
  errorMessage?: string;
}

export interface MergePadding {
  left: number;
  right: number;
  top: number;
  bottom: number;
  unit: 'px' | 'percent';
}

export interface MergeImageTransform {
  x: number; // px in expanded canvas
  y: number; // px in expanded canvas
  width: number; // px in expanded canvas
  height: number; // px in expanded canvas
  scale: number; // 1 = 100% native
  rotation: number; // degrees
  opacity: number; // 0..100
  locked: boolean;
  preserveAspectRatio: boolean;
}

export type MergeReferenceMode = 'b-to-a' | 'a-to-b' | 'both-to-canvas' | 'fix-a';

export interface MergeCropConfig {
  imageAId: string | null;
  imageBId: string | null;
  padding: MergePadding;
  backgroundColor: string; // 'transparent' | '#ffffff' | '#000000' | custom hex
  transformA: MergeImageTransform;
  transformB: MergeImageTransform;
  referenceMode: MergeReferenceMode;
  stepIncrement: number; // 1, 5, 10 px
  showCenterGuides: boolean;
  showGrid: boolean;
  showRulers: boolean;
  enableSnap: boolean;
  differencePreview: boolean;
}

export interface MergeTemplate {
  id: string;
  name: string;
  padding: MergePadding;
  backgroundColor: string;
  referenceMode: MergeReferenceMode;
  transformARules: Partial<MergeImageTransform>;
  transformBRules: Partial<MergeImageTransform>;
  enableSnap: boolean;
  createdAt: number;
}

export interface ExportConfig {
  format: ExportFormat;
  quality: number; // 0.1 to 1.0
  width: number;
  height: number;
  useOriginalDimensions: boolean;
  maintainAspectRatio: boolean;
  jpegBackgroundColor: string;
  filenamePattern: string;
}

export interface UserProfile {
  schemaVersion: number;
  id: string;
  name: string;
  description: string;
  associatedMode: AppMode;
  adjustments: ImageAdjustments;
  linkedConfig: LinkedAdjustmentConfig;
  activePresetId: string;
  batchCropConfig: BatchCropConfig;
  mergeCropConfig: Omit<MergeCropConfig, 'imageAId' | 'imageBId'>;
  exportConfig: ExportConfig;
  createdAt: number;
  updatedAt: number;
}

export interface SessionSnapshot {
  schemaVersion: number;
  activeMode: AppMode;
  activeCropSubMode: CropSubMode;
  theme: 'dark' | 'light';
  activePanel: string;
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  canvasBackground: string;
  adjustments: ImageAdjustments;
  linkedConfig: LinkedAdjustmentConfig;
  activePresetId: string;
  customPresets: FilterPreset[];
  batchCropConfig: BatchCropConfig;
  mergeCropConfig: Omit<MergeCropConfig, 'imageAId' | 'imageBId'>;
  mergeTemplates: MergeTemplate[];
  exportConfig: ExportConfig;
  updatedAt: number;
}
