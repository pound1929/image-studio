import { create } from 'zustand';
import {
  AppMode,
  AspectRatioOption,
  BatchCropConfig,
  CropRegion,
  CropSubMode,
  EditTool,
  ExportConfig,
  FilterPreset,
  ImageAdjustments,
  LinkedAdjustmentConfig,
  MergeCropConfig,
  MergeImageTransform,
  MergePadding,
  MergeTemplate,
  SmartDocDetectionResult,
  SourceImageAsset,
  StudioLayer,
  UserProfile,
} from '../types/studio';
import {
  applyLinkedAdjustment,
  computeAutoEnhance,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_LINKED_CONFIG,
} from '../modules/smart-adjustments';
import { BUILT_IN_PRESETS, resolvePresetAdjustments } from '../modules/filter-presets';
import { computeAspectCropRegion, DEFAULT_BATCH_CROP_CONFIG } from '../modules/batch-crop';
import {
  AlignmentCommand,
  applyMergeAlignment,
  computeExpandedCanvasDimensions,
  DEFAULT_MERGE_CONFIG,
} from '../modules/merge-crop';
import {
  createFallbackDetection,
  detectDocumentAndTextRegions,
} from '../modules/document-detection';
import {
  CURRENT_PROFILE_SCHEMA_VERSION,
  deleteProfileFromDB,
  loadAllProfiles,
  loadLastSession,
  saveLastSession,
  saveProfileToDB,
} from '../modules/profile-manager';

interface UndoSnapshot {
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  canvasBackground: string;
  layers: StudioLayer[];
  adjustments: ImageAdjustments;
  activePresetId: string;
  mergeCropConfig: MergeCropConfig;
}

interface StudioState {
  // Navigation & UI
  activeMode: AppMode;
  activeCropSubMode: CropSubMode;
  activeTool: EditTool;
  theme: 'dark' | 'light';
  activePanel: string;
  zoom: number;
  panX: number;
  panY: number;
  showCompare: boolean;
  compareMode: 'split' | 'side-by-side';
  compareSlider: number; // 0..100
  showGridOverlay: boolean;
  enableSnapping: boolean;
  statusMessage: string;
  errorMessage: string | null;
  isProcessing: boolean;
  processingProgress: number; // 0..100

  // Source Assets & Layers
  assets: SourceImageAsset[];
  activeAssetId: string | null;
  selectedBatchIds: string[];
  layers: StudioLayer[];
  activeLayerId: string | null;

  // Canvas Geometry (Edit Mode)
  canvasWidth: number;
  canvasHeight: number;
  canvasPadding: number;
  canvasBackground: string;
  brushColor: string;
  brushSize: number;

  // Smart Mode
  adjustments: ImageAdjustments;
  linkedConfig: LinkedAdjustmentConfig;
  activePresetId: string;
  customPresets: FilterPreset[];

  // Crop Mode: Batch, Smart Doc, Merge
  batchCropConfig: BatchCropConfig;
  smartDocResults: Record<string, SmartDocDetectionResult>;
  mergeCropConfig: MergeCropConfig;
  mergeTemplates: MergeTemplate[];

  // Export & Profiles
  exportConfig: ExportConfig;
  profiles: UserProfile[];
  activeProfileId: string | null;

  // Undo / Redo Stacks
  past: UndoSnapshot[];
  future: UndoSnapshot[];

  // Actions
  setMode: (mode: AppMode) => void;
  setCropSubMode: (sub: CropSubMode) => void;
  setTool: (tool: EditTool) => void;
  toggleTheme: () => void;
  setZoom: (zoom: number) => void;
  setPan: (x: number, y: number) => void;
  resetView: () => void;
  setShowCompare: (show: boolean) => void;
  setCompareMode: (mode: 'split' | 'side-by-side') => void;
  setCompareSlider: (val: number) => void;
  setStatus: (msg: string) => void;
  setError: (err: string | null) => void;
  setProcessing: (busy: boolean, progress?: number) => void;

  // Asset & Layer Actions
  addAssets: (newAssets: SourceImageAsset[]) => void;
  selectAsset: (id: string) => void;
  toggleBatchSelect: (id: string) => void;
  selectAllBatch: (selectAll: boolean) => void;
  addImageLayerFromAsset: (assetId: string) => void;
  addTextLayer: (text?: string) => void;
  addShapeLayer: (type: 'rect' | 'line') => void;
  addBrushStrokeLayer: (points: Array<{ x: number; y: number }>, isEraser?: boolean) => void;
  selectLayer: (id: string | null) => void;
  updateLayer: (id: string, patch: Partial<StudioLayer>, recordUndo?: boolean) => void;
  reorderLayer: (id: string, direction: 'up' | 'down') => void;
  duplicateLayer: (id: string) => void;
  removeLayer: (id: string) => void;
  alignLayerToCanvas: (id: string, alignment: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => void;
  rotateActiveContext: (deg: number) => void;
  flipActiveContext: (axis: 'h' | 'v') => void;
  setCanvasDimensions: (width: number, height: number) => void;
  cropCanvasToRect: (x: number, y: number, width: number, height: number) => void;
  setCanvasPadding: (pad: number) => void;
  setCanvasBackground: (bg: string) => void;
  setBrushSettings: (color: string, size: number) => void;

  // Smart Mode Actions
  setAdjustment: (key: keyof ImageAdjustments, value: number) => void;
  resetSingleAdjustment: (key: keyof ImageAdjustments) => void;
  resetAllAdjustments: () => void;
  setLinkedConfig: (patch: Partial<LinkedAdjustmentConfig>) => void;
  applyPreset: (preset: FilterPreset) => void;
  runAutoEnhanceOnActiveAsset: () => void;
  saveCustomPreset: (name: string) => void;
  deleteCustomPreset: (id: string) => void;

  // Batch Crop Actions
  updateBatchCropConfig: (patch: Partial<BatchCropConfig>) => void;
  setIndividualCropForAsset: (assetId: string, crop: CropRegion) => void;
  applyAspectRatioToBatch: (ratio: AspectRatioOption, customW?: number, customH?: number) => void;

  // Smart Document Crop Actions
  runSmartDocDetection: (assetId: string) => void;
  runBatchSmartDocDetection: () => void;
  updateSmartDocResult: (assetId: string, patch: Partial<SmartDocDetectionResult>) => void;

  // Merge Crop Actions
  setMergeImageA: (assetId: string) => void;
  setMergeImageB: (assetId: string) => void;
  updateMergePadding: (patch: Partial<MergePadding>) => void;
  updateMergeConfig: (patch: Partial<MergeCropConfig>) => void;
  updateMergeTransformA: (patch: Partial<MergeImageTransform>, recordUndo?: boolean) => void;
  updateMergeTransformB: (patch: Partial<MergeImageTransform>, recordUndo?: boolean) => void;
  alignMergeImage: (target: 'A' | 'B', command: AlignmentCommand) => void;
  nudgeMergeImage: (target: 'A' | 'B', dx: number, dy: number) => void;
  saveMergeTemplate: (name: string) => void;
  applyMergeTemplate: (template: MergeTemplate) => void;
  deleteMergeTemplate: (id: string) => void;

  // Export & Profile Actions
  updateExportConfig: (patch: Partial<ExportConfig>) => void;
  initializePersistence: () => Promise<void>;
  persistCurrentSession: () => void;
  createNamedProfile: (name: string, description: string) => Promise<UserProfile>;
  loadProfile: (profile: UserProfile) => void;
  updateProfile: (id: string, patch: Partial<UserProfile>) => Promise<void>;
  duplicateProfile: (id: string) => Promise<void>;
  deleteProfile: (id: string) => Promise<void>;
  importProfileObject: (profile: UserProfile) => Promise<void>;

  // Undo / Redo
  pushUndoSnapshot: () => void;
  undo: () => void;
  redo: () => void;
  revertProjectToOriginal: () => void;
}

// Off-main-thread smart-doc detection. Falls back to synchronous detection
// when workers are unavailable (tests, older browsers).
let detectionWorker: Worker | null = null;
let detectionRequestSeq = 0;
const pendingDetections = new Map<number, (result: SmartDocDetectionResult | null) => void>();

function getDetectionWorker(): Worker | null {
  if (typeof Worker === 'undefined') return null;
  if (!detectionWorker) {
    detectionWorker = new Worker(
      new URL('../workers/image-analysis.worker.ts', import.meta.url),
      { type: 'module' }
    );
    detectionWorker.onmessage = (e: MessageEvent) => {
      const { requestId, result, error } = e.data;
      const resolve = pendingDetections.get(requestId);
      pendingDetections.delete(requestId);
      resolve?.(error ? null : result);
    };
    detectionWorker.onerror = () => {
      // Mark worker dead; queued requests get sync fallback
      const pending = [...pendingDetections.values()];
      pendingDetections.clear();
      pending.forEach((resolve) => resolve(null));
    };
  }
  return detectionWorker;
}

function detectInWorker(
  imgData: ImageData,
  assetId: string
): Promise<SmartDocDetectionResult | null> {
  const worker = getDetectionWorker();
  if (!worker) return Promise.resolve(null);
  const requestId = ++detectionRequestSeq;
  // Copy the buffer so the original stays usable for the sync fallback
  const buffer = imgData.data.slice().buffer;
  return new Promise((resolve) => {
    pendingDetections.set(requestId, resolve);
    worker.postMessage(
      { requestId, assetId, width: imgData.width, height: imgData.height, buffer },
      [buffer]
    );
  });
}

// Debounced session persistence: rapid setter calls (slider ticks, drag
// frames) coalesce into a single IndexedDB write, flushed when the page hides.
const PERSIST_DEBOUNCE_MS = 450;
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let pendingPersist: (() => void) | null = null;

if (typeof window !== 'undefined') {
  const flushPersist = () => {
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = null;
    const fn = pendingPersist;
    pendingPersist = null;
    fn?.();
  };
  window.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushPersist();
  });
  window.addEventListener('pagehide', flushPersist);
}

const DEFAULT_MERGE_TEMPLATES: MergeTemplate[] = [
  {
    id: 'tpl-standard-100-50',
    name: 'Standard Frame (100px H / 50px V)',
    padding: { left: 100, right: 100, top: 50, bottom: 50, unit: 'px' },
    backgroundColor: 'transparent',
    referenceMode: 'b-to-a',
    transformARules: { opacity: 100 },
    transformBRules: { opacity: 95 },
    enableSnap: true,
    createdAt: Date.now() - 3600000,
  },
  {
    id: 'tpl-wide-comparison',
    name: 'Side Margin Expansion (300px Right)',
    padding: { left: 40, right: 320, top: 40, bottom: 40, unit: 'px' },
    backgroundColor: '#ffffff',
    referenceMode: 'both-to-canvas',
    transformARules: { opacity: 100 },
    transformBRules: { opacity: 100 },
    enableSnap: true,
    createdAt: Date.now() - 1800000,
  },
];

export const useStudioStore = create<StudioState>((set, get) => ({
  activeMode: 'edit',
  activeCropSubMode: 'merge',
  activeTool: 'move',
  theme: 'dark',
  activePanel: 'layers',
  zoom: 0.75,
  panX: 0,
  panY: 0,
  showCompare: false,
  compareMode: 'split',
  compareSlider: 50,
  showGridOverlay: false,
  enableSnapping: true,
  statusMessage: 'Ready • Non-destructive pipeline active',
  errorMessage: null,
  isProcessing: false,
  processingProgress: 0,

  assets: [],
  activeAssetId: null,
  selectedBatchIds: [],
  layers: [],
  activeLayerId: null,

  canvasWidth: 1200,
  canvasHeight: 800,
  canvasPadding: 0,
  canvasBackground: 'transparent',
  brushColor: '#3b82f6',
  brushSize: 6,

  adjustments: { ...DEFAULT_ADJUSTMENTS },
  linkedConfig: { ...DEFAULT_LINKED_CONFIG },
  activePresetId: 'original',
  customPresets: [],

  batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG },
  smartDocResults: {},
  mergeCropConfig: { ...DEFAULT_MERGE_CONFIG },
  mergeTemplates: DEFAULT_MERGE_TEMPLATES,

  exportConfig: {
    format: 'png',
    quality: 0.92,
    width: 1200,
    height: 800,
    useOriginalDimensions: true,
    maintainAspectRatio: true,
    jpegBackgroundColor: '#ffffff',
    filenamePattern: '{name}_edited',
  },
  profiles: [],
  activeProfileId: null,

  past: [],
  future: [],

  setMode: (mode) => {
    set({ activeMode: mode, statusMessage: `Switched to ${mode.toUpperCase()} mode` });
    get().persistCurrentSession();
  },

  setCropSubMode: (sub) => {
    set({ activeCropSubMode: sub, statusMessage: `Crop workspace: ${sub}` });
    get().persistCurrentSession();
  },

  setTool: (tool) => set({ activeTool: tool }),

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', next === 'dark');
      document.documentElement.classList.toggle('light', next === 'light');
    }
    set({ theme: next });
    get().persistCurrentSession();
  },

  setZoom: (zoom) => set({ zoom: Math.max(0.1, Math.min(4, Number(zoom.toFixed(2)))) }),
  setPan: (panX, panY) => set({ panX, panY }),
  resetView: () => set({ zoom: 0.75, panX: 0, panY: 0 }),
  setShowCompare: (showCompare) => set({ showCompare }),
  setCompareMode: (compareMode) => set({ compareMode }),
  setCompareSlider: (compareSlider) => set({ compareSlider }),
  setStatus: (statusMessage) => set({ statusMessage }),
  setError: (errorMessage) => set({ errorMessage }),
  setProcessing: (isProcessing, processingProgress = 0) => set({ isProcessing, processingProgress }),

  pushUndoSnapshot: () => {
    const st = get();
    const snap: UndoSnapshot = {
      canvasWidth: st.canvasWidth,
      canvasHeight: st.canvasHeight,
      canvasPadding: st.canvasPadding,
      canvasBackground: st.canvasBackground,
      layers: JSON.parse(JSON.stringify(st.layers)),
      adjustments: { ...st.adjustments },
      activePresetId: st.activePresetId,
      mergeCropConfig: JSON.parse(JSON.stringify(st.mergeCropConfig)),
    };
    set({ past: [...st.past.slice(-29), snap], future: [] });
  },

  undo: () => {
    const { past, future } = get();
    if (past.length === 0) return;
    const st = get();
    const currentSnap: UndoSnapshot = {
      canvasWidth: st.canvasWidth,
      canvasHeight: st.canvasHeight,
      canvasPadding: st.canvasPadding,
      canvasBackground: st.canvasBackground,
      layers: JSON.parse(JSON.stringify(st.layers)),
      adjustments: { ...st.adjustments },
      activePresetId: st.activePresetId,
      mergeCropConfig: JSON.parse(JSON.stringify(st.mergeCropConfig)),
    };
    const previous = past[past.length - 1];
    set({
      canvasWidth: previous.canvasWidth,
      canvasHeight: previous.canvasHeight,
      canvasPadding: previous.canvasPadding,
      canvasBackground: previous.canvasBackground,
      layers: previous.layers,
      adjustments: previous.adjustments,
      activePresetId: previous.activePresetId,
      mergeCropConfig: previous.mergeCropConfig,
      past: past.slice(0, -1),
      future: [currentSnap, ...future],
      statusMessage: 'Undid last action',
    });
    get().persistCurrentSession();
  },

  redo: () => {
    const { past, future } = get();
    if (future.length === 0) return;
    const st = get();
    const currentSnap: UndoSnapshot = {
      canvasWidth: st.canvasWidth,
      canvasHeight: st.canvasHeight,
      canvasPadding: st.canvasPadding,
      canvasBackground: st.canvasBackground,
      layers: JSON.parse(JSON.stringify(st.layers)),
      adjustments: { ...st.adjustments },
      activePresetId: st.activePresetId,
      mergeCropConfig: JSON.parse(JSON.stringify(st.mergeCropConfig)),
    };
    const next = future[0];
    set({
      canvasWidth: next.canvasWidth,
      canvasHeight: next.canvasHeight,
      canvasPadding: next.canvasPadding,
      canvasBackground: next.canvasBackground,
      layers: next.layers,
      adjustments: next.adjustments,
      activePresetId: next.activePresetId,
      mergeCropConfig: next.mergeCropConfig,
      past: [...past, currentSnap],
      future: future.slice(1),
      statusMessage: 'Redid action',
    });
    get().persistCurrentSession();
  },

  revertProjectToOriginal: () => {
    get().pushUndoSnapshot();
    const st = get();
    const primaryAsset = st.assets.find((a) => a.id === st.activeAssetId) || st.assets[0];
    const baseLayer: StudioLayer[] = primaryAsset
      ? [
          {
            id: `layer-base-${primaryAsset.id}`,
            name: primaryAsset.name,
            type: 'image',
            visible: true,
            locked: false,
            opacity: 100,
            x: 0,
            y: 0,
            width: primaryAsset.width,
            height: primaryAsset.height,
            scaleX: 1,
            scaleY: 1,
            rotation: 0,
            flipH: false,
            flipV: false,
            preserveAspectRatio: true,
            sourceAssetId: primaryAsset.id,
          },
        ]
      : [];

    set({
      canvasWidth: primaryAsset ? primaryAsset.width : 1200,
      canvasHeight: primaryAsset ? primaryAsset.height : 800,
      canvasPadding: 0,
      canvasBackground: 'transparent',
      layers: baseLayer,
      activeLayerId: baseLayer[0]?.id || null,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      activePresetId: 'original',
      statusMessage: 'Reverted to original untouched source image',
    });
    get().persistCurrentSession();
  },

  addAssets: (newAssets) => {
    if (newAssets.length === 0) return;
    const st = get();
    const allAssets = [...st.assets, ...newAssets];
    const firstNew = newAssets[0];
    const activeAssetId = st.activeAssetId || firstNew.id;
    const selectedBatchIds = Array.from(new Set([...st.selectedBatchIds, ...newAssets.map((a) => a.id)]));

    // If no layers yet, initialize canvas and base layer with first asset
    let layers = st.layers;
    let canvasWidth = st.canvasWidth;
    let canvasHeight = st.canvasHeight;
    let activeLayerId = st.activeLayerId;

    if (layers.length === 0) {
      canvasWidth = firstNew.width;
      canvasHeight = firstNew.height;
      const baseLayer: StudioLayer = {
        id: `layer-${Date.now()}`,
        name: firstNew.name,
        type: 'image',
        visible: true,
        locked: false,
        opacity: 100,
        x: 0,
        y: 0,
        width: firstNew.width,
        height: firstNew.height,
        scaleX: 1,
        scaleY: 1,
        rotation: 0,
        flipH: false,
        flipV: false,
        preserveAspectRatio: true,
        sourceAssetId: firstNew.id,
      };
      layers = [baseLayer];
      activeLayerId = baseLayer.id;
    }

    // Initialize Merge Crop Image A & Image B if unset
    const mergeConfig = { ...st.mergeCropConfig };
    if (!mergeConfig.imageAId && allAssets[0]) {
      const imgA = allAssets[0];
      mergeConfig.imageAId = imgA.id;
      const dims = computeExpandedCanvasDimensions(imgA.width, imgA.height, mergeConfig.padding);
      mergeConfig.transformA = {
        ...mergeConfig.transformA,
        x: dims.padLeftPx,
        y: dims.padTopPx,
        width: imgA.width,
        height: imgA.height,
        scale: 1,
      };
    }
    if (!mergeConfig.imageBId && allAssets.length > 1) {
      const imgB = allAssets[allAssets.length - 1];
      mergeConfig.imageBId = imgB.id;
      mergeConfig.transformB = {
        ...mergeConfig.transformB,
        x: mergeConfig.transformA.x + 60,
        y: mergeConfig.transformA.y + 60,
        width: imgB.width,
        height: imgB.height,
        scale: 1,
      };
    }

    // Populate initial batch crop coordinates
    const individualCrops = { ...st.batchCropConfig.individualCrops };
    for (const asset of newAssets) {
      individualCrops[asset.id] = computeAspectCropRegion(
        asset.width,
        asset.height,
        st.batchCropConfig.ratio,
        st.batchCropConfig.customRatioW,
        st.batchCropConfig.customRatioH
      );
    }

    set({
      assets: allAssets,
      activeAssetId,
      selectedBatchIds,
      layers,
      activeLayerId,
      canvasWidth,
      canvasHeight,
      mergeCropConfig: mergeConfig,
      batchCropConfig: { ...st.batchCropConfig, individualCrops },
      exportConfig: {
        ...st.exportConfig,
        width: canvasWidth,
        height: canvasHeight,
      },
      statusMessage: `Loaded ${newAssets.length} image(s) at full native resolution`,
      errorMessage: null,
    });

    // Run document detection on newly imported assets, deferred off the
    // caller's synchronous path (boot/import) so the UI can paint first
    for (const asset of newAssets) {
      const assetId = asset.id;
      setTimeout(() => get().runSmartDocDetection(assetId), 0);
    }
  },

  selectAsset: (id) => {
    const st = get();
    const asset = st.assets.find((a) => a.id === id);
    if (!asset) return;

    // Also update primary base image layer if only one image layer exists
    let layers = st.layers;
    let canvasWidth = st.canvasWidth;
    let canvasHeight = st.canvasHeight;
    if (layers.length === 1 && layers[0].type === 'image') {
      canvasWidth = asset.width;
      canvasHeight = asset.height;
      layers = [
        {
          ...layers[0],
          name: asset.name,
          sourceAssetId: asset.id,
          width: asset.width,
          height: asset.height,
          x: 0,
          y: 0,
        },
      ];
    }

    set({
      activeAssetId: id,
      layers,
      canvasWidth,
      canvasHeight,
      statusMessage: `Active image: ${asset.name} (${asset.width}×${asset.height}px)`,
    });
  },

  toggleBatchSelect: (id) => {
    const current = get().selectedBatchIds;
    const exists = current.includes(id);
    set({
      selectedBatchIds: exists ? current.filter((item) => item !== id) : [...current, id],
    });
  },

  selectAllBatch: (selectAll) => {
    set({
      selectedBatchIds: selectAll ? get().assets.map((a) => a.id) : [],
    });
  },

  addImageLayerFromAsset: (assetId) => {
    const st = get();
    const asset = st.assets.find((a) => a.id === assetId);
    if (!asset) return;
    st.pushUndoSnapshot();
    const newLayer: StudioLayer = {
      id: `layer-img-${Date.now()}`,
      name: `${asset.name} Layer`,
      type: 'image',
      visible: true,
      locked: false,
      opacity: 100,
      x: Math.round((st.canvasWidth - asset.width) / 2),
      y: Math.round((st.canvasHeight - asset.height) / 2),
      width: asset.width,
      height: asset.height,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      preserveAspectRatio: true,
      sourceAssetId: asset.id,
    };
    set({
      layers: [...st.layers, newLayer],
      activeLayerId: newLayer.id,
      statusMessage: `Added image layer "${newLayer.name}"`,
    });
  },

  addTextLayer: (text = 'Studio Overlay Text') => {
    const st = get();
    st.pushUndoSnapshot();
    const newLayer: StudioLayer = {
      id: `layer-txt-${Date.now()}`,
      name: `Text: ${text.slice(0, 16)}`,
      type: 'text',
      visible: true,
      locked: false,
      opacity: 100,
      x: Math.round(st.canvasWidth / 2 - 140),
      y: Math.round(st.canvasHeight / 2 - 24),
      width: 280,
      height: 48,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      preserveAspectRatio: true,
      text,
      fontFamily: 'Inter, sans-serif',
      fontSize: 36,
      fontColor: '#ffffff',
      textAlign: 'left',
    };
    set({
      layers: [...st.layers, newLayer],
      activeLayerId: newLayer.id,
      activeTool: 'move',
      statusMessage: 'Added editable text layer',
    });
  },

  addShapeLayer: (type) => {
    const st = get();
    st.pushUndoSnapshot();
    const newLayer: StudioLayer = {
      id: `layer-shape-${Date.now()}`,
      name: type === 'rect' ? 'Rectangle Shape' : 'Line Guide',
      type,
      visible: true,
      locked: false,
      opacity: 100,
      x: Math.round(st.canvasWidth / 2 - 120),
      y: Math.round(st.canvasHeight / 2 - 80),
      width: 240,
      height: type === 'rect' ? 160 : 4,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      preserveAspectRatio: false,
      strokeColor: '#3b82f6',
      fillColor: type === 'rect' ? 'rgba(59, 130, 246, 0.15)' : 'transparent',
      strokeWidth: 4,
    };
    set({
      layers: [...st.layers, newLayer],
      activeLayerId: newLayer.id,
      activeTool: 'move',
      statusMessage: `Added ${newLayer.name}`,
    });
  },

  addBrushStrokeLayer: (points, isEraser = false) => {
    if (points.length < 2) return;
    const st = get();
    st.pushUndoSnapshot();
    const newLayer: StudioLayer = {
      id: `layer-brush-${Date.now()}`,
      name: isEraser ? 'Eraser Mask' : 'Brush Annotation',
      type: 'brush',
      visible: true,
      locked: false,
      opacity: 100,
      x: 0,
      y: 0,
      width: st.canvasWidth,
      height: st.canvasHeight,
      scaleX: 1,
      scaleY: 1,
      rotation: 0,
      flipH: false,
      flipV: false,
      preserveAspectRatio: true,
      strokeColor: st.brushColor,
      strokeWidth: st.brushSize,
      points,
      isEraser,
    };
    set({
      layers: [...st.layers, newLayer],
      activeLayerId: newLayer.id,
    });
  },

  selectLayer: (activeLayerId) => set({ activeLayerId }),

  updateLayer: (id, patch, recordUndo = false) => {
    const st = get();
    if (recordUndo) st.pushUndoSnapshot();
    const layers = st.layers.map((layer) => {
      if (layer.id !== id) return layer;
      const updated = { ...layer, ...patch };
      if (
        updated.preserveAspectRatio &&
        layer.width > 0 &&
        layer.height > 0 &&
        patch.width !== undefined &&
        patch.height === undefined
      ) {
        const aspect = layer.width / layer.height;
        updated.height = Math.max(1, Math.round(patch.width / aspect));
      } else if (
        updated.preserveAspectRatio &&
        layer.width > 0 &&
        layer.height > 0 &&
        patch.height !== undefined &&
        patch.width === undefined
      ) {
        const aspect = layer.width / layer.height;
        updated.width = Math.max(1, Math.round(patch.height * aspect));
      }
      return updated;
    });
    set({ layers });
  },

  reorderLayer: (id, direction) => {
    const st = get();
    const idx = st.layers.findIndex((l) => l.id === id);
    if (idx === -1) return;
    const targetIdx = direction === 'up' ? idx + 1 : idx - 1;
    if (targetIdx < 0 || targetIdx >= st.layers.length) return;
    st.pushUndoSnapshot();
    const copy = [...st.layers];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    set({ layers: copy });
  },

  duplicateLayer: (id) => {
    const st = get();
    const target = st.layers.find((l) => l.id === id);
    if (!target) return;
    st.pushUndoSnapshot();
    const dup: StudioLayer = {
      ...JSON.parse(JSON.stringify(target)),
      id: `layer-dup-${Date.now()}`,
      name: `${target.name} Copy`,
      x: target.x + 24,
      y: target.y + 24,
    };
    set({ layers: [...st.layers, dup], activeLayerId: dup.id });
  },

  removeLayer: (id) => {
    const st = get();
    if (!st.layers.some((l) => l.id === id)) return;
    st.pushUndoSnapshot();
    const remaining = st.layers.filter((l) => l.id !== id);
    set({
      layers: remaining,
      activeLayerId: st.activeLayerId === id ? remaining[remaining.length - 1]?.id || null : st.activeLayerId,
    });
  },

  alignLayerToCanvas: (id, alignment) => {
    const st = get();
    const layer = st.layers.find((l) => l.id === id);
    if (!layer || layer.locked) return;
    st.pushUndoSnapshot();
    let { x, y } = layer;
    if (alignment === 'left') x = 0;
    if (alignment === 'center-h') x = Math.round((st.canvasWidth - layer.width) / 2);
    if (alignment === 'right') x = st.canvasWidth - layer.width;
    if (alignment === 'top') y = 0;
    if (alignment === 'center-v') y = Math.round((st.canvasHeight - layer.height) / 2);
    if (alignment === 'bottom') y = st.canvasHeight - layer.height;
    st.updateLayer(id, { x, y });
  },

  rotateActiveContext: (deg) => {
    const st = get();
    const targetId = st.activeLayerId || st.layers[st.layers.length - 1]?.id;
    if (!targetId) return;
    const layer = st.layers.find((l) => l.id === targetId);
    if (!layer || layer.locked) return;
    st.pushUndoSnapshot();
    st.updateLayer(targetId, { rotation: (layer.rotation + deg) % 360 });
  },

  flipActiveContext: (axis) => {
    const st = get();
    const targetId = st.activeLayerId || st.layers[st.layers.length - 1]?.id;
    if (!targetId) return;
    const layer = st.layers.find((l) => l.id === targetId);
    if (!layer || layer.locked) return;
    st.pushUndoSnapshot();
    if (axis === 'h') st.updateLayer(targetId, { flipH: !layer.flipH });
    else st.updateLayer(targetId, { flipV: !layer.flipV });
  },

  setCanvasDimensions: (width, height) => {
    const st = get();
    st.pushUndoSnapshot();
    set({
      canvasWidth: Math.max(16, Math.round(width)),
      canvasHeight: Math.max(16, Math.round(height)),
    });
    get().persistCurrentSession();
  },

  cropCanvasToRect: (x, y, width, height) => {
    const st = get();
    const cropW = Math.max(16, Math.round(width));
    const cropH = Math.max(16, Math.round(height));
    const offsetX = Math.round(x);
    const offsetY = Math.round(y);
    st.pushUndoSnapshot();

    const shiftedLayers = st.layers.map((layer) => ({
      ...layer,
      x: layer.x - offsetX,
      y: layer.y - offsetY,
      points: layer.points
        ? layer.points.map((pt) => ({ x: pt.x - offsetX, y: pt.y - offsetY }))
        : undefined,
    }));

    set({
      canvasWidth: cropW,
      canvasHeight: cropH,
      layers: shiftedLayers,
      activeTool: 'move',
      statusMessage: `Cropped canvas to ${cropW}×${cropH}px (non-destructive layer offset applied)`,
    });
    get().persistCurrentSession();
  },

  setCanvasPadding: (canvasPadding) => {
    set({ canvasPadding: Math.max(0, Math.round(canvasPadding)) });
    get().persistCurrentSession();
  },

  setCanvasBackground: (canvasBackground) => {
    set({ canvasBackground });
    get().persistCurrentSession();
  },

  setBrushSettings: (brushColor, brushSize) => set({ brushColor, brushSize }),

  // Smart Mode Actions
  setAdjustment: (key, value) => {
    const st = get();
    const next = applyLinkedAdjustment(st.adjustments, key, value, st.linkedConfig);
    set({ adjustments: next });
    get().persistCurrentSession();
  },

  resetSingleAdjustment: (key) => {
    const st = get();
    st.pushUndoSnapshot();
    set({
      adjustments: {
        ...st.adjustments,
        [key]: DEFAULT_ADJUSTMENTS[key],
      },
    });
    get().persistCurrentSession();
  },

  resetAllAdjustments: () => {
    const st = get();
    st.pushUndoSnapshot();
    set({
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      activePresetId: 'original',
      statusMessage: 'Reset all adjustments to Original',
    });
    get().persistCurrentSession();
  },

  setLinkedConfig: (patch) => {
    set({ linkedConfig: { ...get().linkedConfig, ...patch } });
    get().persistCurrentSession();
  },

  applyPreset: (preset) => {
    const st = get();
    st.pushUndoSnapshot();
    const resolved = resolvePresetAdjustments(preset);
    set({
      adjustments: resolved,
      activePresetId: preset.id,
      statusMessage: `Applied preset "${preset.name}"`,
    });
    get().persistCurrentSession();
  },

  runAutoEnhanceOnActiveAsset: () => {
    const st = get();
    const asset = st.assets.find((a) => a.id === st.activeAssetId) || st.assets[0];
    if (!asset?.element) return;
    st.pushUndoSnapshot();

    const c = document.createElement('canvas');
    const sampleW = Math.min(400, asset.width);
    const sampleH = Math.min(400, asset.height);
    c.width = sampleW;
    c.height = sampleH;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(asset.element, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH);
    const proposed = computeAutoEnhance(data);
    set({
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...proposed },
      activePresetId: 'auto-enhance',
      statusMessage: 'Applied histogram-analyzed Auto Enhance',
    });
    get().persistCurrentSession();
  },

  saveCustomPreset: (name) => {
    const st = get();
    const trimmed = name.trim();
    if (!trimmed) return;
    const preset: FilterPreset = {
      id: `custom-${Date.now()}`,
      name: trimmed,
      category: 'Custom',
      adjustments: { ...st.adjustments },
      isCustom: true,
    };
    set({
      customPresets: [...st.customPresets, preset],
      activePresetId: preset.id,
      statusMessage: `Saved custom preset "${trimmed}"`,
    });
    get().persistCurrentSession();
  },

  deleteCustomPreset: (id) => {
    set({
      customPresets: get().customPresets.filter((p) => p.id !== id),
    });
    get().persistCurrentSession();
  },

  // Batch Crop Actions
  updateBatchCropConfig: (patch) => {
    set({ batchCropConfig: { ...get().batchCropConfig, ...patch } });
    get().persistCurrentSession();
  },

  setIndividualCropForAsset: (assetId, crop) => {
    const st = get();
    set({
      batchCropConfig: {
        ...st.batchCropConfig,
        individualCrops: {
          ...st.batchCropConfig.individualCrops,
          [assetId]: crop,
        },
      },
    });
  },

  applyAspectRatioToBatch: (ratio, customW, customH) => {
    const st = get();
    const cw = customW ?? st.batchCropConfig.customRatioW;
    const ch = customH ?? st.batchCropConfig.customRatioH;

    const primaryAsset = st.assets.find((a) => a.id === st.activeAssetId) || st.assets[0];
    const sharedCrop = primaryAsset
      ? computeAspectCropRegion(primaryAsset.width, primaryAsset.height, ratio, cw, ch)
      : { x: 0, y: 0, width: 1, height: 1 };

    const individualCrops: Record<string, CropRegion> = {};
    for (const asset of st.assets) {
      individualCrops[asset.id] = computeAspectCropRegion(asset.width, asset.height, ratio, cw, ch);
    }

    set({
      batchCropConfig: {
        ...st.batchCropConfig,
        ratio,
        customRatioW: cw,
        customRatioH: ch,
        sharedCrop,
        individualCrops,
      },
      statusMessage: `Updated batch crop ratio to ${ratio}`,
    });
    get().persistCurrentSession();
  },

  // Smart Document Crop Actions
  runSmartDocDetection: (assetId) => {
    const st = get();
    const asset = st.assets.find((a) => a.id === assetId);
    if (!asset) return;

    if (!asset.element) {
      set({
        smartDocResults: {
          ...st.smartDocResults,
          [assetId]: createFallbackDetection(assetId),
        },
      });
      return;
    }

    try {
      const sampleScale = Math.min(1, 500 / Math.max(asset.width, asset.height));
      const sw = Math.max(16, Math.round(asset.width * sampleScale));
      const sh = Math.max(16, Math.round(asset.height * sampleScale));
      const canvas = document.createElement('canvas');
      canvas.width = sw;
      canvas.height = sh;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(asset.element, 0, 0, sw, sh);
      const imgData = ctx.getImageData(0, 0, sw, sh);
      void detectInWorker(imgData, assetId).then((workerRes) => {
        try {
          const res = workerRes ?? detectDocumentAndTextRegions(imgData, assetId);
          set({
            smartDocResults: {
              ...get().smartDocResults,
              [assetId]: res,
            },
          });
        } catch (err) {
          set({
            smartDocResults: {
              ...get().smartDocResults,
              [assetId]: {
                ...createFallbackDetection(assetId),
                status: 'error',
                errorMessage: err instanceof Error ? err.message : 'Detection fallback triggered',
              },
            },
          });
        }
      });
    } catch (err) {
      set({
        smartDocResults: {
          ...get().smartDocResults,
          [assetId]: {
            ...createFallbackDetection(assetId),
            status: 'error',
            errorMessage: err instanceof Error ? err.message : 'Detection fallback triggered',
          },
        },
      });
    }
  },

  runBatchSmartDocDetection: () => {
    const st = get();
    for (const asset of st.assets) {
      st.runSmartDocDetection(asset.id);
    }
    set({ statusMessage: `Completed smart boundary & text detection across ${st.assets.length} document(s)` });
  },

  updateSmartDocResult: (assetId, patch) => {
    const st = get();
    const existing = st.smartDocResults[assetId] || createFallbackDetection(assetId);
    set({
      smartDocResults: {
        ...st.smartDocResults,
        [assetId]: { ...existing, ...patch },
      },
    });
  },

  // Merge Crop Actions
  setMergeImageA: (assetId) => {
    const st = get();
    const assetA = st.assets.find((a) => a.id === assetId);
    if (!assetA) return;
    st.pushUndoSnapshot();
    const dims = computeExpandedCanvasDimensions(assetA.width, assetA.height, st.mergeCropConfig.padding);
    set({
      mergeCropConfig: {
        ...st.mergeCropConfig,
        imageAId: assetId,
        transformA: {
          ...st.mergeCropConfig.transformA,
          x: dims.padLeftPx,
          y: dims.padTopPx,
          width: assetA.width,
          height: assetA.height,
          scale: 1,
          rotation: 0,
        },
      },
      statusMessage: `Set Image A (Base Frame): ${assetA.name} (${assetA.width}×${assetA.height}px)`,
    });
  },

  setMergeImageB: (assetId) => {
    const st = get();
    const assetB = st.assets.find((a) => a.id === assetId);
    if (!assetB) return;
    st.pushUndoSnapshot();
    set({
      mergeCropConfig: {
        ...st.mergeCropConfig,
        imageBId: assetId,
        transformB: {
          ...st.mergeCropConfig.transformB,
          width: assetB.width,
          height: assetB.height,
          scale: 1,
          rotation: 0,
        },
      },
      statusMessage: `Set Image B (Secondary Overlay): ${assetB.name} (${assetB.width}×${assetB.height}px)`,
    });
  },

  updateMergePadding: (patch) => {
    const st = get();
    st.pushUndoSnapshot();
    const nextPadding: MergePadding = { ...st.mergeCropConfig.padding, ...patch };
    const assetA = st.assets.find((a) => a.id === st.mergeCropConfig.imageAId) || st.assets[0];
    const dims = computeExpandedCanvasDimensions(
      assetA ? assetA.width : 1200,
      assetA ? assetA.height : 800,
      nextPadding
    );
    set({
      mergeCropConfig: {
        ...st.mergeCropConfig,
        padding: nextPadding,
        transformA: {
          ...st.mergeCropConfig.transformA,
          x: dims.padLeftPx,
          y: dims.padTopPx,
        },
      },
    });
    get().persistCurrentSession();
  },

  updateMergeConfig: (patch) => {
    set({ mergeCropConfig: { ...get().mergeCropConfig, ...patch } });
    get().persistCurrentSession();
  },

  updateMergeTransformA: (patch, recordUndo = false) => {
    const st = get();
    if (st.mergeCropConfig.transformA.locked && patch.locked === undefined) return;
    if (recordUndo) st.pushUndoSnapshot();
    const assetA = st.assets.find((a) => a.id === st.mergeCropConfig.imageAId) || st.assets[0];
    const nativeW = assetA ? assetA.width : 1200;
    const nativeH = assetA ? assetA.height : 800;
    const cur = st.mergeCropConfig.transformA;
    const next = { ...cur, ...patch };

    if (patch.scale !== undefined && patch.width === undefined) {
      next.width = Math.max(1, Math.round(nativeW * patch.scale));
      next.height = Math.max(1, Math.round(nativeH * patch.scale));
    } else if (patch.width !== undefined && next.preserveAspectRatio && patch.height === undefined) {
      const aspect = nativeW / nativeH;
      next.height = Math.max(1, Math.round(patch.width / aspect));
      next.scale = Number((next.width / nativeW).toFixed(4));
    } else if (patch.height !== undefined && next.preserveAspectRatio && patch.width === undefined) {
      const aspect = nativeW / nativeH;
      next.width = Math.max(1, Math.round(patch.height * aspect));
      next.scale = Number((next.width / nativeW).toFixed(4));
    }
    set({
      mergeCropConfig: {
        ...st.mergeCropConfig,
        transformA: next,
      },
    });
  },

  updateMergeTransformB: (patch, recordUndo = false) => {
    const st = get();
    if (st.mergeCropConfig.transformB.locked && patch.locked === undefined) return;
    if (recordUndo) st.pushUndoSnapshot();
    const assetB = st.assets.find((a) => a.id === st.mergeCropConfig.imageBId) || st.assets[1] || st.assets[0];
    const nativeW = assetB ? assetB.width : 640;
    const nativeH = assetB ? assetB.height : 480;
    const cur = st.mergeCropConfig.transformB;
    const next = { ...cur, ...patch };

    if (patch.scale !== undefined && patch.width === undefined) {
      next.width = Math.max(1, Math.round(nativeW * patch.scale));
      next.height = Math.max(1, Math.round(nativeH * patch.scale));
    } else if (patch.width !== undefined && next.preserveAspectRatio && patch.height === undefined) {
      const aspect = nativeW / nativeH;
      next.height = Math.max(1, Math.round(patch.width / aspect));
      next.scale = Number((next.width / nativeW).toFixed(4));
    } else if (patch.height !== undefined && next.preserveAspectRatio && patch.width === undefined) {
      const aspect = nativeW / nativeH;
      next.width = Math.max(1, Math.round(patch.height * aspect));
      next.scale = Number((next.width / nativeW).toFixed(4));
    }
    set({
      mergeCropConfig: {
        ...st.mergeCropConfig,
        transformB: next,
      },
    });
  },

  alignMergeImage: (target, command) => {
    const st = get();
    const cfg = st.mergeCropConfig;
    const assetA = st.assets.find((a) => a.id === cfg.imageAId) || st.assets[0];
    const assetB = st.assets.find((a) => a.id === cfg.imageBId) || st.assets[1] || st.assets[0];
    const dims = computeExpandedCanvasDimensions(
      assetA ? assetA.width : 1200,
      assetA ? assetA.height : 800,
      cfg.padding
    );

    const canvasRect = { x: 0, y: 0, width: dims.canvasWidth, height: dims.canvasHeight };
    const rectA = {
      x: cfg.transformA.x,
      y: cfg.transformA.y,
      width: cfg.transformA.width,
      height: cfg.transformA.height,
    };
    const rectB = {
      x: cfg.transformB.x,
      y: cfg.transformB.y,
      width: cfg.transformB.width,
      height: cfg.transformB.height,
    };

    if (target === 'A') {
      if (cfg.transformA.locked) return;
      st.pushUndoSnapshot();
      const refRect =
        cfg.referenceMode === 'a-to-b'
          ? rectB
          : command === 'reset'
          ? { x: dims.padLeftPx, y: dims.padTopPx, width: assetA?.width || 1200, height: assetA?.height || 800 }
          : canvasRect;
      const nextA = applyMergeAlignment(
        cfg.transformA,
        assetA ? assetA.width : 1200,
        assetA ? assetA.height : 800,
        refRect,
        command
      );
      set({ mergeCropConfig: { ...cfg, transformA: nextA } });
    } else {
      if (cfg.transformB.locked) return;
      st.pushUndoSnapshot();
      const refRect = cfg.referenceMode === 'both-to-canvas' ? canvasRect : rectA;
      const nextB = applyMergeAlignment(
        cfg.transformB,
        assetB ? assetB.width : 640,
        assetB ? assetB.height : 480,
        refRect,
        command
      );
      set({ mergeCropConfig: { ...cfg, transformB: nextB } });
    }
  },

  nudgeMergeImage: (target, dx, dy) => {
    const st = get();
    const cfg = st.mergeCropConfig;
    const step = cfg.stepIncrement || 1;
    if (target === 'A' && !cfg.transformA.locked && cfg.referenceMode !== 'fix-a') {
      set({
        mergeCropConfig: {
          ...cfg,
          transformA: {
            ...cfg.transformA,
            x: cfg.transformA.x + dx * step,
            y: cfg.transformA.y + dy * step,
          },
        },
      });
    } else if (target === 'B' && !cfg.transformB.locked) {
      set({
        mergeCropConfig: {
          ...cfg,
          transformB: {
            ...cfg.transformB,
            x: cfg.transformB.x + dx * step,
            y: cfg.transformB.y + dy * step,
          },
        },
      });
    }
  },

  saveMergeTemplate: (name) => {
    const st = get();
    const trimmed = name.trim();
    if (!trimmed) return;
    const cfg = st.mergeCropConfig;
    const tpl: MergeTemplate = {
      id: `tpl-${Date.now()}`,
      name: trimmed,
      padding: { ...cfg.padding },
      backgroundColor: cfg.backgroundColor,
      referenceMode: cfg.referenceMode,
      transformARules: { ...cfg.transformA },
      transformBRules: { ...cfg.transformB },
      enableSnap: cfg.enableSnap,
      createdAt: Date.now(),
    };
    set({
      mergeTemplates: [tpl, ...st.mergeTemplates],
      statusMessage: `Saved Merge Template "${trimmed}"`,
    });
    get().persistCurrentSession();
  },

  applyMergeTemplate: (tpl) => {
    const st = get();
    st.pushUndoSnapshot();
    const cfg = st.mergeCropConfig;
    const assetA = st.assets.find((a) => a.id === cfg.imageAId) || st.assets[0];
    const dims = computeExpandedCanvasDimensions(
      assetA ? assetA.width : 1200,
      assetA ? assetA.height : 800,
      tpl.padding
    );

    set({
      mergeCropConfig: {
        ...cfg,
        padding: { ...tpl.padding },
        backgroundColor: tpl.backgroundColor,
        referenceMode: tpl.referenceMode,
        enableSnap: tpl.enableSnap,
        transformA: {
          ...cfg.transformA,
          ...tpl.transformARules,
          x: tpl.transformARules.x ?? dims.padLeftPx,
          y: tpl.transformARules.y ?? dims.padTopPx,
        },
        transformB: {
          ...cfg.transformB,
          ...tpl.transformBRules,
        },
      },
      statusMessage: `Applied Merge Template "${tpl.name}"`,
    });
    get().persistCurrentSession();
  },

  deleteMergeTemplate: (id) => {
    set({ mergeTemplates: get().mergeTemplates.filter((t) => t.id !== id) });
    get().persistCurrentSession();
  },

  updateExportConfig: (patch) => {
    const st = get();
    const cur = st.exportConfig;
    const next = { ...cur, ...patch };
    if (next.maintainAspectRatio && st.canvasWidth > 0 && st.canvasHeight > 0) {
      const ratio = st.canvasWidth / st.canvasHeight;
      if (patch.width !== undefined && patch.height === undefined) {
        next.height = Math.max(1, Math.round(patch.width / ratio));
      } else if (patch.height !== undefined && patch.width === undefined) {
        next.width = Math.max(1, Math.round(patch.height * ratio));
      }
    }
    set({ exportConfig: next });
    get().persistCurrentSession();
  },

  initializePersistence: async () => {
    const [profiles, lastSession] = await Promise.all([loadAllProfiles(), loadLastSession()]);
    set({ profiles });

    if (lastSession) {
      const { imageAId, imageBId } = get().mergeCropConfig;
      if (typeof document !== 'undefined') {
        document.documentElement.classList.toggle('dark', lastSession.theme === 'dark');
        document.documentElement.classList.toggle('light', lastSession.theme === 'light');
      }
      set({
        activeMode: lastSession.activeMode,
        activeCropSubMode: lastSession.activeCropSubMode,
        theme: lastSession.theme,
        activePanel: lastSession.activePanel || 'layers',
        canvasPadding: lastSession.canvasPadding ?? 0,
        canvasBackground: lastSession.canvasBackground || 'transparent',
        adjustments: { ...DEFAULT_ADJUSTMENTS, ...lastSession.adjustments },
        linkedConfig: { ...DEFAULT_LINKED_CONFIG, ...lastSession.linkedConfig },
        activePresetId: lastSession.activePresetId || 'original',
        customPresets: lastSession.customPresets || [],
        batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG, ...lastSession.batchCropConfig },
        mergeCropConfig: {
          ...DEFAULT_MERGE_CONFIG,
          ...lastSession.mergeCropConfig,
          imageAId,
          imageBId,
        },
        mergeTemplates:
          lastSession.mergeTemplates && lastSession.mergeTemplates.length > 0
            ? lastSession.mergeTemplates
            : DEFAULT_MERGE_TEMPLATES,
        exportConfig: { ...get().exportConfig, ...lastSession.exportConfig },
        statusMessage: 'Restored last session settings from IndexedDB',
      });
    }
  },

  persistCurrentSession: () => {
    pendingPersist = () => {
      const st = get();
      const { imageAId: _a, imageBId: _b, ...mergeRest } = st.mergeCropConfig;
      saveLastSession({
        schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
        activeMode: st.activeMode,
        activeCropSubMode: st.activeCropSubMode,
        theme: st.theme,
        activePanel: st.activePanel,
        canvasWidth: st.canvasWidth,
        canvasHeight: st.canvasHeight,
        canvasPadding: st.canvasPadding,
        canvasBackground: st.canvasBackground,
        adjustments: st.adjustments,
        linkedConfig: st.linkedConfig,
        activePresetId: st.activePresetId,
        customPresets: st.customPresets,
        batchCropConfig: st.batchCropConfig,
        mergeCropConfig: mergeRest,
        mergeTemplates: st.mergeTemplates,
        exportConfig: st.exportConfig,
        updatedAt: Date.now(),
      });
    };
    if (persistTimer) clearTimeout(persistTimer);
    persistTimer = setTimeout(() => {
      persistTimer = null;
      const fn = pendingPersist;
      pendingPersist = null;
      fn?.();
    }, PERSIST_DEBOUNCE_MS);
  },

  createNamedProfile: async (name, description) => {
    const st = get();
    const { imageAId: _a, imageBId: _b, ...mergeRest } = st.mergeCropConfig;
    const now = Date.now();
    const profile: UserProfile = {
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
      id: `profile-${now}`,
      name: name.trim() || 'Untitled Profile',
      description: description.trim(),
      associatedMode: st.activeMode,
      adjustments: { ...st.adjustments },
      linkedConfig: { ...st.linkedConfig },
      activePresetId: st.activePresetId,
      batchCropConfig: JSON.parse(JSON.stringify(st.batchCropConfig)),
      mergeCropConfig: JSON.parse(JSON.stringify(mergeRest)),
      exportConfig: { ...st.exportConfig },
      createdAt: now,
      updatedAt: now,
    };
    await saveProfileToDB(profile);
    set({
      profiles: [profile, ...st.profiles],
      activeProfileId: profile.id,
      statusMessage: `Saved profile "${profile.name}"`,
    });
    return profile;
  },

  loadProfile: (profile) => {
    const st = get();
    st.pushUndoSnapshot();
    const { imageAId, imageBId } = st.mergeCropConfig;
    const assetA = st.assets.find((a) => a.id === imageAId) || st.assets[0];
    const dims = computeExpandedCanvasDimensions(
      assetA ? assetA.width : 1200,
      assetA ? assetA.height : 800,
      profile.mergeCropConfig.padding
    );

    set({
      activeMode: profile.associatedMode,
      activeProfileId: profile.id,
      adjustments: { ...DEFAULT_ADJUSTMENTS, ...profile.adjustments },
      linkedConfig: { ...DEFAULT_LINKED_CONFIG, ...profile.linkedConfig },
      activePresetId: profile.activePresetId || 'original',
      batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG, ...profile.batchCropConfig },
      mergeCropConfig: {
        ...DEFAULT_MERGE_CONFIG,
        ...profile.mergeCropConfig,
        imageAId,
        imageBId,
        transformA: {
          ...st.mergeCropConfig.transformA,
          x: dims.padLeftPx,
          y: dims.padTopPx,
        },
      },
      exportConfig: { ...st.exportConfig, ...profile.exportConfig },
      statusMessage: `Loaded profile "${profile.name}"`,
    });
    get().persistCurrentSession();
  },

  updateProfile: async (id, patch) => {
    const st = get();
    const existing = st.profiles.find((p) => p.id === id);
    if (!existing) return;
    const updated: UserProfile = {
      ...existing,
      ...patch,
      updatedAt: Date.now(),
    };
    await saveProfileToDB(updated);
    set({
      profiles: st.profiles.map((p) => (p.id === id ? updated : p)),
      statusMessage: `Updated profile "${updated.name}"`,
    });
  },

  duplicateProfile: async (id) => {
    const st = get();
    const existing = st.profiles.find((p) => p.id === id);
    if (!existing) return;
    const now = Date.now();
    const copy: UserProfile = {
      ...JSON.parse(JSON.stringify(existing)),
      id: `profile-${now}`,
      name: `${existing.name} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    await saveProfileToDB(copy);
    set({
      profiles: [copy, ...st.profiles],
      statusMessage: `Duplicated profile "${copy.name}"`,
    });
  },

  deleteProfile: async (id) => {
    const st = get();
    await deleteProfileFromDB(id);
    set({
      profiles: st.profiles.filter((p) => p.id !== id),
      activeProfileId: st.activeProfileId === id ? null : st.activeProfileId,
      statusMessage: 'Deleted profile',
    });
  },

  importProfileObject: async (profile) => {
    const st = get();
    const toSave: UserProfile = {
      ...profile,
      id: `profile-imp-${Date.now()}`,
      updatedAt: Date.now(),
    };
    await saveProfileToDB(toSave);
    set({
      profiles: [toSave, ...st.profiles],
      activeProfileId: toSave.id,
      statusMessage: `Imported profile "${toSave.name}"`,
    });
  },
}));
