import { describe, expect, it, beforeEach } from 'vitest';
import {
  applyLinkedAdjustment,
  computeAutoEnhance,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_LINKED_CONFIG,
} from '../modules/smart-adjustments';
import { BUILT_IN_PRESETS, resolvePresetAdjustments } from '../modules/filter-presets';
import {
  computeAspectCropRegion,
  normalizedToPixelCrop,
} from '../modules/batch-crop';
import {
  applyMergeAlignment,
  checkImageBUpscaleWarning,
  computeExpandedCanvasDimensions,
  computeSnappedPosition,
  DEFAULT_MERGE_CONFIG,
} from '../modules/merge-crop';
import {
  applyDocumentEnhancement,
  detectDocumentAndTextRegions,
  warpDocumentPerspective,
} from '../modules/document-detection';
import {
  CURRENT_PROFILE_SCHEMA_VERSION,
  loadAllProfiles,
  loadLastSession,
  saveLastSession,
  saveProfileToDB,
  validateAndMigrateProfileJSON,
} from '../modules/profile-manager';
import { useStudioStore } from '../store/useStudioStore';

describe('Smart Mode: Linked Adjustment Engine & Presets', () => {
  it('couples brightness and exposure predictably when linked adjustments are enabled', () => {
    const updated = applyLinkedAdjustment(
      DEFAULT_ADJUSTMENTS,
      'brightness',
      40,
      DEFAULT_LINKED_CONFIG
    );
    expect(updated.brightness).toBe(40);
    expect(updated.exposure).toBe(14); // 40 * 0.35 = 14
  });

  it('adjusts sliders independently when linked adjustments are disabled', () => {
    const unlinked = { ...DEFAULT_LINKED_CONFIG, enabled: false };
    const updated = applyLinkedAdjustment(
      DEFAULT_ADJUSTMENTS,
      'brightness',
      40,
      unlinked
    );
    expect(updated.brightness).toBe(40);
    expect(updated.exposure).toBe(0);
  });

  it('clamps linked adjustments safely within [-100, 100]', () => {
    const highState = { ...DEFAULT_ADJUSTMENTS, exposure: 95 };
    const updated = applyLinkedAdjustment(
      highState,
      'brightness',
      80,
      DEFAULT_LINKED_CONFIG
    );
    expect(updated.exposure).toBeLessThanOrEqual(100);
    expect(updated.brightness).toBe(80);
  });

  it('replaces presets cleanly without cumulative stacking', () => {
    const vivid = BUILT_IN_PRESETS.find((p) => p.id === 'vivid-landscape')!;
    const vintage = BUILT_IN_PRESETS.find((p) => p.id === 'vintage')!;

    const first = resolvePresetAdjustments(vivid);
    expect(first.contrast).toBe(20);
    expect(first.fade).toBe(0);

    const second = resolvePresetAdjustments(vintage);
    expect(second.contrast).toBe(-8);
    expect(second.fade).toBe(28);
    expect(second.clarity).toBe(0); // Reset from vivid's clarity: 22
  });
});

describe('Crop Mode: Batch Aspect Ratio & Normalized Pixel Geometry', () => {
  it('computes 1:1 square crop inside a 1200x800 landscape image without stretching', () => {
    const region = computeAspectCropRegion(1200, 800, '1:1');
    const px = normalizedToPixelCrop(region, 1200, 800);
    expect(px.sw).toBe(800);
    expect(px.sh).toBe(800);
    expect(px.sx).toBe(200);
    expect(px.sy).toBe(0);
  });

  it('computes 4:3 crop inside a 900x1200 portrait image accurately', () => {
    const region = computeAspectCropRegion(900, 1200, '4:3');
    const px = normalizedToPixelCrop(region, 900, 1200);
    expect(px.sw).toBe(900);
    expect(px.sh).toBe(675);
  });
});

describe('Merge Crop: Four-Sided Canvas Padding, Alignment & Native Quality Warning', () => {
  it('computes 1400x900 expanded canvas from 1200x800 Image A with L100, R100, T50, B50 px padding', () => {
    const dims = computeExpandedCanvasDimensions(1200, 800, {
      left: 100,
      right: 100,
      top: 50,
      bottom: 50,
      unit: 'px',
    });
    expect(dims.canvasWidth).toBe(1400);
    expect(dims.canvasHeight).toBe(900);
    expect(dims.padLeftPx).toBe(100);
    expect(dims.padTopPx).toBe(50);
  });

  it('supports percentage-based four-sided padding', () => {
    const dims = computeExpandedCanvasDimensions(1000, 500, {
      left: 10,
      right: 10,
      top: 20,
      bottom: 20,
      unit: 'percent',
    });
    expect(dims.canvasWidth).toBe(1200); // 1000 + 100 + 100
    expect(dims.canvasHeight).toBe(700); // 500 + 100 + 100
  });

  it('aligns Image B to center and edges of Image A reference frame', () => {
    const refA = { x: 100, y: 50, width: 1200, height: 800 };
    const centeredH = applyMergeAlignment(
      { ...DEFAULT_MERGE_CONFIG.transformB, width: 400, height: 300 },
      400,
      300,
      refA,
      'center-h'
    );
    expect(centeredH.x).toBe(100 + (1200 - 400) / 2); // 500

    const alignedRight = applyMergeAlignment(
      centeredH,
      400,
      300,
      refA,
      'align-right'
    );
    expect(alignedRight.x).toBe(100 + 1200 - 400); // 900
  });

  it('warns when Image B is upscaled beyond its native source resolution', () => {
    const nativeW = 640;
    const nativeH = 480;
    const normal = checkImageBUpscaleWarning(
      { ...DEFAULT_MERGE_CONFIG.transformB, width: 640, height: 480, scale: 1 },
      nativeW,
      nativeH
    );
    expect(normal.isUpscaled).toBe(false);

    const upscaled = checkImageBUpscaleWarning(
      { ...DEFAULT_MERGE_CONFIG.transformB, width: 960, height: 720, scale: 1.5 },
      nativeW,
      nativeH
    );
    expect(upscaled.isUpscaled).toBe(true);
    expect(upscaled.scalePercent).toBe(150);
    expect(upscaled.message).toContain('150%');
  });

  it('snaps coordinates to reference guides within threshold', () => {
    const snap = computeSnappedPosition(
      104,
      53,
      400,
      300,
      1400,
      900,
      { x: 100, y: 50, width: 1200, height: 800 },
      8
    );
    expect(snap.x).toBe(100);
    expect(snap.y).toBe(50);
    expect(snap.snappedXGuide).toBe(100);
    expect(snap.snappedYGuide).toBe(50);
  });
});

describe('Profile Management & Schema Validation', () => {
  it('validates a well-formed versioned JSON profile', () => {
    const raw = {
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
      name: 'Custom Studio Profile',
      description: 'Test profile import',
      associatedMode: 'smart',
      adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 15, contrast: 20 },
    };
    const validated = validateAndMigrateProfileJSON(raw);
    expect(validated.name).toBe('Custom Studio Profile');
    expect(validated.adjustments.brightness).toBe(15);
    expect(validated.schemaVersion).toBe(CURRENT_PROFILE_SCHEMA_VERSION);
  });

  it('rejects malformed or unsupported profile JSON safely', () => {
    expect(() => validateAndMigrateProfileJSON(null)).toThrow(/expected a JSON object/i);
    expect(() =>
      validateAndMigrateProfileJSON({ schemaVersion: 999, name: 'Future' })
    ).toThrow(/Unsupported or missing schemaVersion/i);
    expect(() =>
      validateAndMigrateProfileJSON({
        schemaVersion: 1,
        name: '',
        associatedMode: 'smart',
        adjustments: {},
      })
    ).toThrow(/"name" must be a non-empty string/i);
  });
});

describe('Studio Store: Undo / Redo & Non-Destructive State', () => {
  beforeEach(() => {
    useStudioStore.setState({
      canvasWidth: 1200,
      canvasHeight: 800,
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      past: [],
      future: [],
    });
  });

  it('supports undo and redo across canvas and adjustment changes', () => {
    const store = useStudioStore.getState();
    store.setCanvasDimensions(1600, 1000);
    expect(useStudioStore.getState().canvasWidth).toBe(1600);

    useStudioStore.getState().undo();
    expect(useStudioStore.getState().canvasWidth).toBe(1200);

    useStudioStore.getState().redo();
    expect(useStudioStore.getState().canvasWidth).toBe(1600);
  });

  it('crops canvas non-destructively and offsets layer coordinates with full undo support', () => {
    useStudioStore.setState({
      canvasWidth: 1200,
      canvasHeight: 800,
      layers: [
        {
          id: 'layer-1',
          name: 'Test Layer',
          type: 'image',
          visible: true,
          locked: false,
          opacity: 100,
          x: 200,
          y: 150,
          width: 600,
          height: 400,
          scaleX: 1,
          scaleY: 1,
          rotation: 0,
          flipH: false,
          flipV: false,
          preserveAspectRatio: true,
        },
      ],
    });

    useStudioStore.getState().cropCanvasToRect(100, 50, 800, 600);
    const afterCrop = useStudioStore.getState();
    expect(afterCrop.canvasWidth).toBe(800);
    expect(afterCrop.canvasHeight).toBe(600);
    expect(afterCrop.layers[0].x).toBe(100); // 200 - 100
    expect(afterCrop.layers[0].y).toBe(100); // 150 - 50

    useStudioStore.getState().undo();
    const afterUndo = useStudioStore.getState();
    expect(afterUndo.canvasWidth).toBe(1200);
    expect(afterUndo.layers[0].x).toBe(200);
  });
});

describe('Smart Document Detection, Perspective Warp & Auto Enhance', () => {
  it('detects document boundaries and text bounds on synthetic document ImageData', () => {
    const width = 100;
    const height = 120;
    const buf = new Uint8ClampedArray(width * height * 4);
    // Dark desk background, bright page inside [15..85, 15..105]
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = (y * width + x) * 4;
        const isPage = x >= 15 && x <= 85 && y >= 15 && y <= 105;
        const isTextLine = isPage && y % 8 === 0 && x >= 25 && x <= 75 && x % 2 === 0;
        const v = isTextLine ? 20 : isPage ? 245 : 30;
        buf[idx] = v;
        buf[idx + 1] = v;
        buf[idx + 2] = v;
        buf[idx + 3] = 255;
      }
    }

    const imgData = new ImageData(buf, width, height);
    const res = detectDocumentAndTextRegions(imgData, 'doc-test');
    expect(res.status).toBe('done');
    expect(res.confidence).toBeGreaterThanOrEqual(0.35);
    expect(res.corners[0].x).toBeGreaterThan(0);
    expect(res.corners[2].x).toBeLessThan(1);
    expect(res.textBounds.width).toBeGreaterThan(0.1);
  });

  it('warps quadrilateral document perspective into rectangular output ImageData', () => {
    const src = new ImageData(new Uint8ClampedArray(40 * 40 * 4), 40, 40);
    const warped = warpDocumentPerspective(src, [
      { x: 0.1, y: 0.1 },
      { x: 0.9, y: 0.1 },
      { x: 0.9, y: 0.9 },
      { x: 0.1, y: 0.9 },
    ]);
    expect(warped.width).toBe(32);
    expect(warped.height).toBe(32);

    const enhanced = applyDocumentEnhancement(warped, 'bw');
    expect(enhanced.width).toBe(32);
  });

  it('proposes balanced Auto Enhance adjustments for an underexposed image buffer', () => {
    const buf = new Uint8ClampedArray(20 * 20 * 4);
    for (let i = 0; i < buf.length; i += 4) {
      buf[i] = 55;
      buf[i + 1] = 60;
      buf[i + 2] = 65;
      buf[i + 3] = 255;
    }
    const proposed = computeAutoEnhance(new ImageData(buf, 20, 20));
    expect(proposed.exposure).toBeGreaterThan(0);
    expect(proposed.brightness).toBeGreaterThan(0);
  });
});

describe('IndexedDB Persistence Round-Trip', () => {
  it('saves and loads named profiles and last session in IndexedDB', async () => {
    const initialProfiles = await loadAllProfiles();
    expect(initialProfiles.length).toBeGreaterThanOrEqual(4);

    const customProfile = validateAndMigrateProfileJSON({
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
      id: 'test-db-profile',
      name: 'DB Persisted Workflow',
      description: 'Round-trip IndexedDB test',
      associatedMode: 'crop',
      adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 25 },
    });

    await saveProfileToDB(customProfile);
    const afterSave = await loadAllProfiles();
    expect(afterSave.some((p) => p.name === 'DB Persisted Workflow')).toBe(true);

    const store = useStudioStore.getState();
    store.setMode('smart');
    await saveLastSession({
      schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
      activeMode: 'smart',
      activeCropSubMode: 'merge',
      theme: 'dark',
      activePanel: 'layers',
      canvasWidth: 1400,
      canvasHeight: 900,
      canvasPadding: 20,
      canvasBackground: 'transparent',
      adjustments: { ...DEFAULT_ADJUSTMENTS, vibrance: 18 },
      linkedConfig: { ...DEFAULT_LINKED_CONFIG },
      activePresetId: 'natural',
      customPresets: [],
      batchCropConfig: store.batchCropConfig,
      mergeCropConfig: {
        padding: { left: 100, right: 100, top: 50, bottom: 50, unit: 'px' },
        backgroundColor: 'transparent',
        transformA: DEFAULT_MERGE_CONFIG.transformA,
        transformB: DEFAULT_MERGE_CONFIG.transformB,
        referenceMode: 'b-to-a',
        stepIncrement: 1,
        showCenterGuides: true,
        showGrid: false,
        showRulers: true,
        enableSnap: true,
        differencePreview: false,
      },
      mergeTemplates: [],
      exportConfig: store.exportConfig,
      updatedAt: Date.now(),
    });

    const restored = await loadLastSession();
    expect(restored).not.toBeNull();
    expect(restored?.activeMode).toBe('smart');
    expect(restored?.adjustments.vibrance).toBe(18);
  });
});
