import Dexie, { Table } from 'dexie';
import { SessionSnapshot, UserProfile } from '../types/studio';
import { DEFAULT_ADJUSTMENTS, DEFAULT_LINKED_CONFIG } from './smart-adjustments';
import { DEFAULT_BATCH_CROP_CONFIG } from './batch-crop';
import { DEFAULT_MERGE_CONFIG } from './merge-crop';

export const CURRENT_PROFILE_SCHEMA_VERSION = 1;

class ImageStudioDatabase extends Dexie {
  profiles!: Table<UserProfile, string>;
  sessions!: Table<SessionSnapshot & { id: string }, string>;

  constructor() {
    super('ImageStudioDB');
    this.version(1).stores({
      profiles: 'id, name, associatedMode, updatedAt',
      sessions: 'id, updatedAt',
    });
  }
}

export const db = new ImageStudioDatabase();

export const BUILT_IN_STARTER_PROFILES: UserProfile[] = [
  {
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: 'starter-product-photo',
    name: 'Product Photo Enhancement',
    description: 'Clean white balance, crisp clarity, and balanced shadow recovery for e-commerce product shots.',
    associatedMode: 'smart',
    adjustments: {
      ...DEFAULT_ADJUSTMENTS,
      exposure: 6,
      brightness: 8,
      contrast: 14,
      highlights: -10,
      shadows: 18,
      whites: 12,
      clarity: 16,
      sharpness: 18,
      vibrance: 10,
    },
    linkedConfig: { ...DEFAULT_LINKED_CONFIG },
    activePresetId: 'clean',
    batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG, ratio: '1:1' },
    mergeCropConfig: {
      padding: { left: 80, right: 80, top: 80, bottom: 80, unit: 'px' },
      backgroundColor: '#ffffff',
      transformA: { ...DEFAULT_MERGE_CONFIG.transformA },
      transformB: { ...DEFAULT_MERGE_CONFIG.transformB },
      referenceMode: 'b-to-a',
      stepIncrement: 1,
      showCenterGuides: true,
      showGrid: false,
      showRulers: true,
      enableSnap: true,
      differencePreview: false,
    },
    exportConfig: {
      format: 'png',
      quality: 0.95,
      width: 1200,
      height: 1200,
      useOriginalDimensions: true,
      maintainAspectRatio: true,
      jpegBackgroundColor: '#ffffff',
      filenamePattern: '{name}_product',
    },
    createdAt: Date.now() - 86400000 * 3,
    updatedAt: Date.now() - 86400000 * 3,
  },
  {
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: 'starter-doc-scanner',
    name: 'Document Scanner',
    description: 'High-contrast deskewed document crop workflow optimized for scanned pages and receipts.',
    associatedMode: 'crop',
    adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 28, sharpness: 22 },
    linkedConfig: { ...DEFAULT_LINKED_CONFIG },
    activePresetId: 'original',
    batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG, ratio: 'original' },
    mergeCropConfig: {
      padding: { ...DEFAULT_MERGE_CONFIG.padding },
      backgroundColor: '#ffffff',
      transformA: { ...DEFAULT_MERGE_CONFIG.transformA },
      transformB: { ...DEFAULT_MERGE_CONFIG.transformB },
      referenceMode: 'b-to-a',
      stepIncrement: 1,
      showCenterGuides: true,
      showGrid: true,
      showRulers: true,
      enableSnap: true,
      differencePreview: false,
    },
    exportConfig: {
      format: 'png',
      quality: 0.92,
      width: 1600,
      height: 2200,
      useOriginalDimensions: true,
      maintainAspectRatio: true,
      jpegBackgroundColor: '#ffffff',
      filenamePattern: '{name}_scanned',
    },
    createdAt: Date.now() - 86400000 * 2,
    updatedAt: Date.now() - 86400000 * 2,
  },
  {
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: 'starter-batch-4-3',
    name: 'Batch 4:3 Crop',
    description: 'Standardized 4:3 batch cropping with individual positioning and WebP export.',
    associatedMode: 'crop',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    linkedConfig: { ...DEFAULT_LINKED_CONFIG },
    activePresetId: 'original',
    batchCropConfig: {
      ...DEFAULT_BATCH_CROP_CONFIG,
      ratio: '4:3',
      strategy: 'individual-position',
      outputFormat: 'webp',
      namingPattern: '{name}_4x3',
    },
    mergeCropConfig: {
      padding: { ...DEFAULT_MERGE_CONFIG.padding },
      backgroundColor: 'transparent',
      transformA: { ...DEFAULT_MERGE_CONFIG.transformA },
      transformB: { ...DEFAULT_MERGE_CONFIG.transformB },
      referenceMode: 'b-to-a',
      stepIncrement: 1,
      showCenterGuides: true,
      showGrid: false,
      showRulers: true,
      enableSnap: true,
      differencePreview: false,
    },
    exportConfig: {
      format: 'webp',
      quality: 0.9,
      width: 1600,
      height: 1200,
      useOriginalDimensions: true,
      maintainAspectRatio: true,
      jpegBackgroundColor: '#ffffff',
      filenamePattern: '{name}_4x3',
    },
    createdAt: Date.now() - 86400000,
    updatedAt: Date.now() - 86400000,
  },
  {
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: 'starter-two-image-align',
    name: 'Two-Image Alignment',
    description: 'Merge Crop configuration with 100px horizontal and 50px vertical padding and snapping guides.',
    associatedMode: 'crop',
    adjustments: { ...DEFAULT_ADJUSTMENTS },
    linkedConfig: { ...DEFAULT_LINKED_CONFIG },
    activePresetId: 'original',
    batchCropConfig: { ...DEFAULT_BATCH_CROP_CONFIG },
    mergeCropConfig: {
      padding: { left: 100, right: 100, top: 50, bottom: 50, unit: 'px' },
      backgroundColor: 'transparent',
      transformA: { ...DEFAULT_MERGE_CONFIG.transformA },
      transformB: { ...DEFAULT_MERGE_CONFIG.transformB },
      referenceMode: 'b-to-a',
      stepIncrement: 1,
      showCenterGuides: true,
      showGrid: true,
      showRulers: true,
      enableSnap: true,
      differencePreview: false,
    },
    exportConfig: {
      format: 'png',
      quality: 1.0,
      width: 1400,
      height: 900,
      useOriginalDimensions: true,
      maintainAspectRatio: true,
      jpegBackgroundColor: '#ffffff',
      filenamePattern: '{name}_merged',
    },
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
];

/**
 * Validates and migrates an imported JSON profile object safely without executing code.
 * Throws a descriptive Error if the data is malformed or unsupported.
 */
export function validateAndMigrateProfileJSON(rawInput: unknown): UserProfile {
  if (!rawInput || typeof rawInput !== 'object' || Array.isArray(rawInput)) {
    throw new Error('Invalid profile format: expected a JSON object.');
  }

  const obj = rawInput as Record<string, unknown>;

  if (typeof obj.schemaVersion !== 'number' || obj.schemaVersion < 1 || obj.schemaVersion > CURRENT_PROFILE_SCHEMA_VERSION) {
    throw new Error(`Unsupported or missing schemaVersion: ${String(obj.schemaVersion)}. Expected version <= ${CURRENT_PROFILE_SCHEMA_VERSION}.`);
  }

  if (typeof obj.name !== 'string' || obj.name.trim().length === 0) {
    throw new Error('Invalid profile: "name" must be a non-empty string.');
  }

  const validModes = ['edit', 'smart', 'crop'];
  if (typeof obj.associatedMode !== 'string' || !validModes.includes(obj.associatedMode)) {
    throw new Error('Invalid profile: "associatedMode" must be "edit", "smart", or "crop".');
  }

  if (!obj.adjustments || typeof obj.adjustments !== 'object') {
    throw new Error('Invalid profile: missing "adjustments" configuration object.');
  }

  const adjInput = obj.adjustments as Record<string, unknown>;
  const safeAdjustments = { ...DEFAULT_ADJUSTMENTS };
  for (const k of Object.keys(DEFAULT_ADJUSTMENTS) as Array<keyof typeof DEFAULT_ADJUSTMENTS>) {
    if (typeof adjInput[k] === 'number' && !Number.isNaN(adjInput[k])) {
      safeAdjustments[k] = Math.max(-100, Math.min(100, adjInput[k] as number));
    }
  }

  const now = Date.now();
  return {
    schemaVersion: CURRENT_PROFILE_SCHEMA_VERSION,
    id: typeof obj.id === 'string' && obj.id.trim() ? obj.id : `profile-${now}`,
    name: obj.name.trim().slice(0, 80),
    description: typeof obj.description === 'string' ? obj.description.slice(0, 300) : '',
    associatedMode: obj.associatedMode as UserProfile['associatedMode'],
    adjustments: safeAdjustments,
    linkedConfig:
      obj.linkedConfig && typeof obj.linkedConfig === 'object'
        ? { ...DEFAULT_LINKED_CONFIG, ...(obj.linkedConfig as Partial<typeof DEFAULT_LINKED_CONFIG>) }
        : { ...DEFAULT_LINKED_CONFIG },
    activePresetId: typeof obj.activePresetId === 'string' ? obj.activePresetId : 'original',
    batchCropConfig:
      obj.batchCropConfig && typeof obj.batchCropConfig === 'object'
        ? { ...DEFAULT_BATCH_CROP_CONFIG, ...(obj.batchCropConfig as Partial<typeof DEFAULT_BATCH_CROP_CONFIG>) }
        : { ...DEFAULT_BATCH_CROP_CONFIG },
    mergeCropConfig:
      obj.mergeCropConfig && typeof obj.mergeCropConfig === 'object'
        ? {
            padding: { ...DEFAULT_MERGE_CONFIG.padding, ...((obj.mergeCropConfig as Record<string, unknown>).padding as object) },
            backgroundColor:
              typeof (obj.mergeCropConfig as Record<string, unknown>).backgroundColor === 'string'
                ? ((obj.mergeCropConfig as Record<string, unknown>).backgroundColor as string)
                : 'transparent',
            transformA: { ...DEFAULT_MERGE_CONFIG.transformA, ...((obj.mergeCropConfig as Record<string, unknown>).transformA as object) },
            transformB: { ...DEFAULT_MERGE_CONFIG.transformB, ...((obj.mergeCropConfig as Record<string, unknown>).transformB as object) },
            referenceMode: 'b-to-a',
            stepIncrement: 1,
            showCenterGuides: true,
            showGrid: false,
            showRulers: true,
            enableSnap: true,
            differencePreview: false,
          }
        : {
            padding: { ...DEFAULT_MERGE_CONFIG.padding },
            backgroundColor: 'transparent',
            transformA: { ...DEFAULT_MERGE_CONFIG.transformA },
            transformB: { ...DEFAULT_MERGE_CONFIG.transformB },
            referenceMode: 'b-to-a',
            stepIncrement: 1,
            showCenterGuides: true,
            showGrid: false,
            showRulers: true,
            enableSnap: true,
            differencePreview: false,
          },
    exportConfig:
      obj.exportConfig && typeof obj.exportConfig === 'object'
        ? {
            format: 'png',
            quality: 0.92,
            width: 1200,
            height: 800,
            useOriginalDimensions: true,
            maintainAspectRatio: true,
            jpegBackgroundColor: '#ffffff',
            filenamePattern: '{name}_edited',
            ...(obj.exportConfig as object),
          }
        : {
            format: 'png',
            quality: 0.92,
            width: 1200,
            height: 800,
            useOriginalDimensions: true,
            maintainAspectRatio: true,
            jpegBackgroundColor: '#ffffff',
            filenamePattern: '{name}_edited',
          },
    createdAt: typeof obj.createdAt === 'number' ? obj.createdAt : now,
    updatedAt: now,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
  ]);
}

export async function loadAllProfiles(): Promise<UserProfile[]> {
  try {
    return await withTimeout(
      (async () => {
        const count = await db.profiles.count();
        if (count === 0) {
          await db.profiles.bulkPut(BUILT_IN_STARTER_PROFILES);
        }
        return await db.profiles.orderBy('updatedAt').reverse().toArray();
      })(),
      1500,
      BUILT_IN_STARTER_PROFILES
    );
  } catch {
    return BUILT_IN_STARTER_PROFILES;
  }
}

export async function saveProfileToDB(profile: UserProfile): Promise<void> {
  try {
    await withTimeout(db.profiles.put(profile), 1500, '');
  } catch {
    // Ignore DB write error
  }
}

export async function deleteProfileFromDB(id: string): Promise<void> {
  try {
    await withTimeout(db.profiles.delete(id), 1500, undefined);
  } catch {
    // Ignore DB delete error
  }
}

export async function saveLastSession(snapshot: SessionSnapshot): Promise<void> {
  try {
    localStorage.setItem('image_studio_theme', snapshot.theme);
    localStorage.setItem('image_studio_last_mode', snapshot.activeMode);
    await withTimeout(db.sessions.put({ ...snapshot, id: 'last-session' }), 1500, '');
  } catch {
    // Ignore storage quota errors
  }
}

export async function loadLastSession(): Promise<SessionSnapshot | null> {
  try {
    return await withTimeout(
      (async () => {
        const record = await db.sessions.get('last-session');
        if (!record || record.schemaVersion !== CURRENT_PROFILE_SCHEMA_VERSION) {
          return null;
        }
        return record;
      })(),
      1500,
      null
    );
  } catch {
    return null;
  }
}
