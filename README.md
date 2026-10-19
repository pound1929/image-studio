# Image Studio — Online Image Editor & Smart Image Alignment Studio

A modern, non-destructive browser-based image editing and alignment application combining essential Photoshop-style layer editing, macOS Photos-inspired smart linked adjustments, document scanner smart cropping, and a dedicated Two-Image Merge & Alignment Studio.

---

## Multi-Agent Architecture & Execution Summary (`/senior-pm`, `/senior-backend`, `/senior-frontend`)

### 1. `/senior-pm` — Product Management, Scope & Quality Governance
- **Product Vision**: Unified three-mode studio (`Edit Mode`, `Smart Enhance Mode`, `Crop & Align Mode`) that preserves 100% of original source asset resolution until final export.
- **Prioritization & Phased Delivery**:
  - **Phase 1 (Foundation)**: React 18 + TypeScript + Vite + Tailwind CSS workspace shell, non-destructive layer & document model, undo/redo history stack.
  - **Phase 2 (Smart Mode)**: 15 photo enhancement controls, deterministic Linked Adjustment Engine, 20+ categorized presets (`Natural`, `Portrait`, `Landscape`, `Creative`), histogram-based Auto Enhance, and split/side-by-side Before/After comparison.
  - **Phase 3 (Crop Mode — Batch & Smart Document)**: Normalized aspect-ratio batch cropping without pixel stretching, JSZip batch archive download, geometric document boundary & text-region detection, perspective homography warp correction, 90° + deskew rotation, and document enhancement filters (`Original`, `Grayscale`, `High-Contrast`, `B&W`, `Shadow Reduction`).
  - **Phase 4 (Merge Crop — Two-Image Alignment Studio)**: Dedicated `Image A` (base frame) + `Image B` (movable overlay) workspace with four-sided `px` or `%` canvas padding, snapping guides, numeric coordinate controls, arrow-key nudging, difference blend preview, native resolution upscale warning, and reusable merge templates.
  - **Phase 5 (Profiles & Persistence)**: IndexedDB persistence via Dexie (`ImageStudioDB`) for automatic last-session restoration and named profiles with versioned JSON import/export and schema validation.

### 2. `/senior-backend` — Core Image Processing Engine & Data Layer
- **Modular Architecture (`src/modules/`)**:
  - `image-import.ts`: Strict MIME & dimension validation, lossless `HTMLImageElement` source retention, and procedural high-resolution sample asset generator.
  - `smart-adjustments.ts`: 15-parameter pixel pipeline (`Exposure`, `Brightness`, `Contrast`, `Highlights`, `Shadows`, `Whites`, `Blacks`, `Saturation`, `Vibrance`, `Temperature`, `Tint`, `Sharpness`, `Clarity`, `Fade`, `Vignette`) + clamped, feedback-loop-free Linked Adjustment Engine + histogram Auto Enhance.
  - `filter-presets.ts`: 21 categorized non-destructive presets that replace baseline adjustments cleanly without unintended cumulative stacking.
  - `batch-crop.ts`: Normalized (`0..1`) to native pixel crop coordinate solver ensuring zero aspect-ratio distortion.
  - `document-detection.ts`: Spatial gradient edge & text-density detector, bilinear quadrilateral perspective warp, and scanner enhancement filters.
  - `merge-crop.ts`: Four-sided canvas expansion calculator (`px` and `%`), 11 alignment commands (`Center H/V`, `Align Left/Right/Top/Bottom`, `Match Width/Height`, `Fit`, `Fill`, `Reset`), edge/center snapping engine, and Image B native upscale detector.
  - `profile-manager.ts`: IndexedDB (`Dexie`) storage for sessions and profiles + strict `schemaVersion` JSON validator.
  - `export-engine.ts`: Full-resolution re-renderer from original source assets to `PNG`, `JPEG`, and `WebP`, plus `JSZip` batch archiver.

### 3. `/senior-frontend` — Desktop-First Responsive Studio UI
- **Components (`src/components/`)**:
  - `HeaderBar.tsx`: Mode switcher (`Edit`, `Smart`, `Crop`), Undo/Redo/Revert, Before/After Compare toggle, Profile Manager launcher, Theme toggle (`Dark`/`Light`), and Export launcher.
  - `LeftSidebar.tsx`: Source Asset queue with native dimensions/file sizes, batch selection checkboxes, `Image A` / `Image B` assignment buttons in Merge Crop, and interactive Layer Stack (`visibility`, `lock`, `opacity`, `reorder`, `duplicate`, `delete`).
  - `CentralWorkspace.tsx`: Zoomable (`10%`–`400%`, `100%`, `Fit`) checkerboard canvas viewport with interactive mouse drag for layers and Merge Crop `Image A`/`Image B`, live brush/eraser annotation, snapping guide lines, upscale warning banner, and split/side-by-side comparison.
  - `RightInspector.tsx`: Contextual controls for Edit Mode tools/canvas padding, Smart Mode sliders/presets, Batch Crop, Smart Document Scanner, and Merge Crop alignment.
  - `ProfileModal.tsx` & `ExportModal.tsx`: Full CRUD profile management with JSON import/export and high-resolution export dialog with file size estimation.

---

## Installation & Development

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run automated unit & integration tests (Vitest)
npm test

# Build for production
npm run build
```

---

## Known Limitations & Future Improvements
- **Local Browser Storage**: Profiles and session states are persisted locally in the browser's IndexedDB (`ImageStudioDB`) and `localStorage`. Large source image binaries are intentionally not auto-stored in IndexedDB to avoid browser quota exhaustion; built-in high-resolution sample images load automatically when starting a fresh session.
- **Document Detection**: Uses fast in-browser spatial gradient edge & high-frequency text contrast analysis with manual corner override and bilinear perspective warp rather than downloading a 10MB+ WASM bundle on startup.
