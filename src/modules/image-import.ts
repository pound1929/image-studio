import { SourceImageAsset } from '../types/studio';

const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/bmp', 'image/svg+xml'];
const MAX_DIMENSION = 16384; // Safe browser canvas limit
const THUMBNAIL_MAX_DIMENSION = 128; // preview thumbnails in sidebars

/**
 * Generates a small thumbnail data URL from a decoded image.
 * The full-resolution data URL is never retained on the asset — only the
 * HTMLImageElement — so each image lives once in memory.
 */
export function createThumbnailUrl(
  source: CanvasImageSource,
  width: number,
  height: number
): string {
  const scale = Math.min(1, THUMBNAIL_MAX_DIMENSION / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}

/**
 * Decodes and validates an uploaded File or Blob into a high-resolution SourceImageAsset.
 * Keeps the full-resolution HTMLImageElement for rendering plus a small
 * thumbnailUrl for previews; the source data URL is not retained.
 */
export async function decodeImageFile(file: File): Promise<SourceImageAsset> {
  if (!file || file.size === 0) {
    throw new Error(`File "${file?.name || 'unknown'}" is empty or unreadable.`);
  }

  if (file.type && !ALLOWED_MIME_TYPES.includes(file.type) && !file.type.startsWith('image/')) {
    throw new Error(`Unsupported file format "${file.type}" for "${file.name}". Please upload PNG, JPEG, or WebP.`);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error(`Failed to read file "${file.name}".`));
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(dataUrl, file.name);

  if (img.naturalWidth <= 0 || img.naturalHeight <= 0) {
    throw new Error(`Corrupted image dimensions in "${file.name}".`);
  }

  if (img.naturalWidth > MAX_DIMENSION || img.naturalHeight > MAX_DIMENSION) {
    throw new Error(
      `Image "${file.name}" (${img.naturalWidth}×${img.naturalHeight}) exceeds maximum safe dimension (${MAX_DIMENSION}px).`
    );
  }

  return {
    id: `asset-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name: file.name.replace(/\.[^/.]+$/, ''),
    mimeType: file.type || 'image/png',
    fileSize: file.size,
    width: img.naturalWidth,
    height: img.naturalHeight,
    thumbnailUrl: createThumbnailUrl(img, img.naturalWidth, img.naturalHeight),
    element: img,
    createdAt: Date.now(),
  };
}

export function loadImageElement(dataUrl: string, label = 'image'): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    // data: URLs don't support CORS mode — setting it logs net::ERR_INVALID_URL
    if (!dataUrl.startsWith('data:')) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to decode image data for "${label}". The file may be corrupted.`));
    img.src = dataUrl;
  });
}

/**
 * Generates built-in high-resolution sample images using an offscreen HTML5 Canvas so users
 * can immediately test Edit Mode, Smart Mode, Document Smart Crop, and Merge Crop out-of-the-box.
 */
export async function createBuiltInSampleAssets(): Promise<SourceImageAsset[]> {
  const samples: SourceImageAsset[] = [];

  // Sample 1: Alpine Sunset Landscape (1200 x 800) - Great for Edit Mode, Smart Mode, and Merge Crop Image A
  const canvasA = document.createElement('canvas');
  canvasA.width = 1200;
  canvasA.height = 800;
  const ctxA = canvasA.getContext('2d');
  if (ctxA) {
    const skyGrad = ctxA.createLinearGradient(0, 0, 0, 520);
    skyGrad.addColorStop(0, '#1e3a8a');
    skyGrad.addColorStop(0.45, '#7c3aed');
    skyGrad.addColorStop(0.8, '#f97316');
    skyGrad.addColorStop(1, '#fde047');
    ctxA.fillStyle = skyGrad;
    ctxA.fillRect(0, 0, 1200, 800);

    // Sun
    ctxA.fillStyle = '#fef08a';
    ctxA.beginPath();
    ctxA.arc(820, 290, 85, 0, Math.PI * 2);
    ctxA.fill();

    // Far mountains
    ctxA.fillStyle = '#312e81';
    ctxA.beginPath();
    ctxA.moveTo(0, 540);
    ctxA.lineTo(240, 320);
    ctxA.lineTo(480, 470);
    ctxA.lineTo(750, 270);
    ctxA.lineTo(1020, 450);
    ctxA.lineTo(1200, 350);
    ctxA.lineTo(1200, 800);
    ctxA.lineTo(0, 800);
    ctxA.closePath();
    ctxA.fill();

    // Foreground mountains & lake reflection
    ctxA.fillStyle = '#1e1b4b';
    ctxA.beginPath();
    ctxA.moveTo(0, 580);
    ctxA.lineTo(350, 390);
    ctxA.lineTo(660, 560);
    ctxA.lineTo(960, 380);
    ctxA.lineTo(1200, 530);
    ctxA.lineTo(1200, 620);
    ctxA.lineTo(0, 620);
    ctxA.closePath();
    ctxA.fill();

    const lakeGrad = ctxA.createLinearGradient(0, 620, 0, 800);
    lakeGrad.addColorStop(0, '#4338ca');
    lakeGrad.addColorStop(0.5, '#c2410c');
    lakeGrad.addColorStop(1, '#0f172a');
    ctxA.fillStyle = lakeGrad;
    ctxA.fillRect(0, 620, 1200, 180);

    // Label watermark badge
    ctxA.fillStyle = 'rgba(255,255,255,0.85)';
    ctxA.font = 'bold 24px sans-serif';
    ctxA.fillText('Alpine Sunset • 1200×800 Native Source', 36, 760);

    const dataUrlA = canvasA.toDataURL('image/png');
    const imgA = await loadImageElement(dataUrlA, 'Alpine_Sunset');
    samples.push({
      id: 'sample-alpine-sunset',
      name: 'Alpine_Sunset_1200x800',
      mimeType: 'image/png',
      fileSize: Math.round(dataUrlA.length * 0.75),
      width: 1200,
      height: 800,
      thumbnailUrl: createThumbnailUrl(canvasA, canvasA.width, canvasA.height),
      element: imgA,
      createdAt: Date.now() - 2000,
    });
  }

  // Sample 2: Scanned Invoice / Technical Document (900 x 1100) - Great for Smart Document Crop & Merge Crop Image B
  const canvasB = document.createElement('canvas');
  canvasB.width = 900;
  canvasB.height = 1100;
  const ctxB = canvasB.getContext('2d');
  if (ctxB) {
    // Dark desk background surrounding the document page
    ctxB.fillStyle = '#1f2937';
    ctxB.fillRect(0, 0, 900, 1100);

    // Document sheet with clear borders (90, 90 to 810, 1010)
    ctxB.fillStyle = '#f8fafc';
    ctxB.fillRect(90, 90, 720, 920);

    // Document header bar
    ctxB.fillStyle = '#0f172a';
    ctxB.fillRect(140, 145, 620, 64);
    ctxB.fillStyle = '#ffffff';
    ctxB.font = 'bold 28px sans-serif';
    ctxB.fillText('INVOICE & SPECIFICATION SHEET #4092', 165, 187);

    // Simulated high-contrast text lines inside document
    ctxB.fillStyle = '#1e293b';
    ctxB.font = 'bold 20px sans-serif';
    ctxB.fillText('Document Calibration & Optical Alignment Target', 140, 265);

    ctxB.fillStyle = '#334155';
    ctxB.font = '16px monospace';
    const lines = [
      'ITEM   DESCRIPTION                          QTY     UNIT PRICE     TOTAL',
      '------------------------------------------------------------------------',
      '01     High-Res Optical Sensor Array          2       $480.00    $960.00',
      '02     Non-Destructive Color Pipeline         1       $650.00    $650.00',
      '03     Perspective Homography Calibration     4       $120.00    $480.00',
      '04     Sub-Pixel Edge Alignment Module        1       $310.00    $310.00',
      '------------------------------------------------------------------------',
      'SUBTOTAL:                                                      $2,400.00',
      'TAX (8.0%):                                                      $192.00',
      'TOTAL DUE:                                                     $2,592.00',
    ];
    lines.forEach((line, idx) => {
      ctxB.fillText(line, 140, 325 + idx * 38);
    });

    // Calibration stamp box
    ctxB.strokeStyle = '#2563eb';
    ctxB.lineWidth = 4;
    ctxB.strokeRect(140, 750, 620, 180);
    ctxB.fillStyle = '#1d4ed8';
    ctxB.font = 'bold 22px sans-serif';
    ctxB.fillText('VERIFIED NATIVE RESOLUTION • 900×1100 PX', 175, 815);
    ctxB.font = '16px sans-serif';
    ctxB.fillText('Smart Crop detects outer sheet corners or inner text bounds.', 175, 855);
    ctxB.fillText('Merge Crop aligns this secondary asset without re-encoding.', 175, 888);

    const dataUrlB = canvasB.toDataURL('image/png');
    const imgB = await loadImageElement(dataUrlB, 'Scanned_Document');
    samples.push({
      id: 'sample-scanned-doc',
      name: 'Scanned_Spec_Sheet_900x1100',
      mimeType: 'image/png',
      fileSize: Math.round(dataUrlB.length * 0.75),
      width: 900,
      height: 1100,
      thumbnailUrl: createThumbnailUrl(canvasB, canvasB.width, canvasB.height),
      element: imgB,
      createdAt: Date.now() - 1000,
    });
  }

  // Sample 3: Studio Product Badge / Portrait Overlay (640 x 480)
  const canvasC = document.createElement('canvas');
  canvasC.width = 640;
  canvasC.height = 480;
  const ctxC = canvasC.getContext('2d');
  if (ctxC) {
    const grad = ctxC.createLinearGradient(0, 0, 640, 480);
    grad.addColorStop(0, '#065f46');
    grad.addColorStop(0.5, '#059669');
    grad.addColorStop(1, '#34d399');
    ctxC.fillStyle = grad;
    ctxC.fillRect(0, 0, 640, 480);

    ctxC.strokeStyle = '#ffffff';
    ctxC.lineWidth = 6;
    ctxC.strokeRect(24, 24, 592, 432);

    ctxC.fillStyle = '#ffffff';
    ctxC.font = 'bold 30px sans-serif';
    ctxC.fillText('STUDIO OVERLAY B', 175, 220);
    ctxC.font = '20px sans-serif';
    ctxC.fillText('640 × 480 Native Source Reference', 165, 265);

    const dataUrlC = canvasC.toDataURL('image/png');
    const imgC = await loadImageElement(dataUrlC, 'Studio_Overlay');
    samples.push({
      id: 'sample-studio-overlay',
      name: 'Studio_Overlay_640x480',
      mimeType: 'image/png',
      fileSize: Math.round(dataUrlC.length * 0.75),
      width: 640,
      height: 480,
      thumbnailUrl: createThumbnailUrl(canvasC, canvasC.width, canvasC.height),
      element: imgC,
      createdAt: Date.now(),
    });
  }

  return samples;
}
