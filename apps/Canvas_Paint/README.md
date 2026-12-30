# Canvas Paint

Offline raster pixel-art editor, multi-frame animation studio, GraphicsBridge exporter, and dual Node.js CLIs built on the shared BEJSON 105 (Release 320) root `core/` and MFDB 1.40 persistence stack.

- **Author:** Elton Boehnen
- **Contact:** boehnenelton2024@gmail.com
- **Repository:** https://github.com/boehnenelton/Canvas_Suite
- **License:** PolyForm Noncommercial 1.0.0
- **Format Baseline:** BEJSON 105 / 105a and MFDB 1.40 (MFDB 1.32 is deprecated and unsupported)

## Table of Contents

- [Overview](#overview)
- [Architecture and File Layout](#architecture-and-file-layout)
- [Configuration (BEJSON 105a)](#configuration-bejson-105a)
- [Launching the Browser Studio](#launching-the-browser-studio)
- [Drawing Tools and Palette Contract](#drawing-tools-and-palette-contract)
- [Animation and Graphics Bridge](#animation-and-graphics-bridge)
- [CLI Reference (paint_cli.js and anim_cli.js)](#cli-reference-paint_clijs-and-anim_clijs)
- [Data Format and Persistence Contract](#data-format-and-persistence-contract)
- [Programmatic Library API](#programmatic-library-api)
- [Verification and Test Suites](#verification-and-test-suites)
- [Known Limitations and Pitfalls](#known-limitations-and-pitfalls)

## Overview

Canvas Paint is a deterministic pixel-art and frame-by-frame animation studio that runs identically in the browser (`index.html`) and headlessly via two Node.js CLIs (`paint_cli.js` and `anim_cli.js`). Every pixel buffer, animation timeline, clipboard stamp, and export manifest flows strictly through the single shared root `../../core/` library with zero duplicate core files under `apps/Canvas_Paint/`.

Highlights:

- Indexed 0-9 palette contract with named color chamber (`#DE2626`, white, black, gray) and eyedropper.
- Full raster toolset: pencil, line, flood/global bucket fill, scissor cut/paste, and bitmap text stamps.
- Multi-frame animation store with frame copy-to-next, isolation, reorder, timing delays, and frameId-safe undo.
- Built-in binary encoders for PNG and GIF89a (zero external dependencies) plus SMIL SVG and HTML stage exports.
- Strict BEJSON 105 / 105a and MFDB 1.40 persistence with explicit rejection of legacy 1.32 / 104 packages.

## Architecture and File Layout

```text
apps/Canvas_Paint/
├── index.html                                         # Browser Paint Studio entry point
├── bejson_project.json                                # Project metadata manifest (BEJSON 105a)
├── config/
│   ├── canvas_core_config.105a.bejson                 # Authoritative BEJSON 105a launch config
│   └── canvas_core_config.js                          # JS mirror for file:// offline parity
├── css/
│   ├── behtml_base.css                                # Base layout styles
│   ├── behtml_panels.css                              # Toolbars, panels, and modals
│   └── canvas_paint.css                               # Canvas Paint studio grid and controls
├── js/
│   └── paint_ui.js                                    # Browser studio UI, tools, export wiring
├── lib/Canvas_Paint/
│   ├── index.js                                       # CommonJS aggregate entry point
│   ├── lib_bejson_Canvas_Paint_schemas.js             # Pixel, frame, timeline, and MFDB 1.40 schemas
│   ├── lib_bejson_Canvas_Paint_validator.js           # Dimension, palette, frame, and schema validator
│   ├── lib_bejson_Canvas_Paint_core.js                # Raster PaintCore buffer, tools, resize, undo
│   ├── lib_bejson_Canvas_Paint_anim.js                # Multi-frame AnimCore store & MFDB 1.40 I/O
│   ├── lib_bejson_Canvas_Paint_brushes.js             # Deterministic brush and line rasterizers
│   ├── lib_bejson_Canvas_Paint_font.js                # Built-in bitmap font renderer
│   ├── lib_bejson_Canvas_Paint_png.js                 # Zero-dependency PNG encoder
│   ├── lib_bejson_Canvas_Paint_gif.js                 # Zero-dependency GIF89a binary encoder
│   ├── lib_bejson_Canvas_Paint_graphics_bridge.js     # 105a GraphicsBridge, SMIL SVG & HTML stage
│   ├── paint_cli.js                                   # Single-image loaded-chamber CLI
│   └── anim_cli.js                                    # Multi-frame animation loaded-chamber CLI
├── dev/
│   └── red_team_audit_notes.md                        # Security & hardening audit notes
└── tests/
    ├── test_canvas_paint.js                           # Raster, CLI, 1024x1024 & schema tests
    ├── test_canvas_anim.js                            # AnimCore, GIF89a, PNG & GraphicsBridge tests
    ├── test_red_team_regressions.js                   # 11 security/input hardening regression tests
    └── test_browser_ui_e2e.js                         # 6 Browser VM E2E & export tests
```

## Configuration (BEJSON 105a)

Launch configuration is stored in `config/canvas_core_config.105a.bejson` and loaded via `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `1` (`scaled_world`, `2560x1440` world space, `1x1` page of `1280x720`).
- `grid_enabled`: `true` by default for pixel visibility.
- `snap_enabled`: `false` by default.
- `strict_import`: `true` (rejects tampered hashes and legacy BEJSON 104 / MFDB 1.32 packages).
- `Enable_Territories`: `false`.

## Launching the Browser Studio

Serve the `Canvas_Suite/` root so shared `../../core/` scripts load properly:

```bash
cd /path/to/Canvas_Suite
python3 -m http.server 8000
```

Open in a browser:

```text
http://localhost:8000/apps/Canvas_Paint/
```

The Browser Studio supports right-click guard, `pointercancel` safety, resize bounds (`1..1024`), 32 MB import guard, and 7 sanitized browser exports (including binary GIF89a `Uint8Array`).

## Drawing Tools and Palette Contract

- **Indexed Palette (0-9):** Strict integer palette indices; booleans and whitespace strings are rejected by `normalizeColorIndex`.
- **Named Color Chamber:** Quick-access bindings including `#DE2626`, white, black, and gray.
- **Line Tool:** Deterministic integer line rasterization across any coordinate pair.
- **Bucket Fill:** Supports both contiguous flood fill and global color replacement.
- **Scissor Tool:** Cut, copy, and paste rectangular pixel regions with schema-validated clipboard files.
- **Text Tool:** Renders built-in bitmap glyphs directly into the pixel buffer.
- **Eyedropper:** Samples the indexed color value at any coordinate.
- **Resize and Undo:** Bounded dimension changes (`1..1024` in browser UI, up to `4096` validator cap) with undo snapshots that preserve pre-resize dimensions.

## Animation and Graphics Bridge

`AnimCore` (`lib_bejson_Canvas_Paint_anim.js`) manages ordered animation frames:

- Create, copy-to-next, isolate, reorder, and delete frames with frameId-safe undo.
- Per-frame `delay_ms` validation (rejects negative delays and non-sequential `frame_index` values).
- Path-traversal rejection during MFDB 1.40 animation round-trips.
- **GIF89a Encoder (`lib_bejson_Canvas_Paint_gif.js`):** Emits valid binary GIF89a headers, frame delays, and NaN/dimension-hardened output.
- **PNG Encoder (`lib_bejson_Canvas_Paint_png.js`):** Exports single images and 4-digit zero-padded frame sequences matching 105a `frame_filename` records.
- **GraphicsBridge (`lib_bejson_Canvas_Paint_graphics_bridge.js`):** Produces BEJSON 105a `SvgAnimationTimelineRecord` and `GraphicFrameRecord` documents, SMIL SVG (capped by `maxSvgRects`), and standalone HTML stage players with single-quote JS injection escaping.

## CLI Reference (paint_cli.js and anim_cli.js)

### Single-Image CLI (`paint_cli.js`)

Maintains chamber state in `.canvas_paint_chamber.json` and history in `.canvas_paint_history.json`:

```bash
# Inspect CLI usage and active commands
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js --help

# Export schema-based pixel entity or full MFDB 1.40 package
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js export-schema --format mfdb140 --out ./art.mfdb140.bejson
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js export-schema --format pixels --out ./art.pixels.bejson
```

Supports drawing (`line`, `bucket`, `text`), `scissor`/`paste`, `stamp-schema`, and `import-schema` with format auto-detection and corrupt-clipboard rejection.

### Multi-Frame Animation CLI (`anim_cli.js`)

```bash
# Inspect animation CLI commands
node apps/Canvas_Paint/lib/Canvas_Paint/anim_cli.js --help
```

Supports the full multi-frame lifecycle: `new`, `paint`, `copy-next`, `scissor`/`paste`, `export-graphics --png-dir <dir>`, GIF89a export, SMIL SVG export, and HTML stage generation. Malformed or `NaN` stroke coordinates are rejected cleanly.

## Data Format and Persistence Contract

Canvas Paint persists strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Package Manifest:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Pixel Entity Validation:** `validatePixelEntityDoc` rejects `0x0` buffers and dimensions exceeding `4096`.
- **No Backward Support:** Legacy BEJSON 104 / MFDB 1.32 packages are strictly rejected on import.
- **Core Discipline:** All reads/writes and field lookups route through `../../core/` and `bejson_core_get_field_map(doc)`.

## Programmatic Library API

```javascript
const CanvasPaint = require('./lib/Canvas_Paint/index.js');

const store = CanvasPaint.Core.createPaintStore({ width: 32, height: 32 });
store.setPixel(4, 4, 1);
const pkg = store.exportMfdb140 ? store.exportMfdb140() : store.exportPackage();
const pngBytes = CanvasPaint.PngCodec.encode(store.getPixels(), 32, 32);
console.log('PNG bytes:', pngBytes.length);
```

## Verification and Test Suites

Run all Canvas Paint suites from the `Canvas_Suite/` root:

```bash
node tests/test_suite_105_paint.js
node apps/Canvas_Paint/tests/test_canvas_paint.js
node apps/Canvas_Paint/tests/test_canvas_anim.js
node apps/Canvas_Paint/tests/test_red_team_regressions.js
node apps/Canvas_Paint/tests/test_browser_ui_e2e.js
```

All 5 suites verify:

- Zero duplicate core files under `apps/`.
- Palette 0-9 contract, drawing tools, presets, resize/undo, and eyedropper.
- `1024x1024` MFDB 1.40 round-trip performance and strict legacy 104 rejection.
- GIF89a binary headers/delays, 4-digit PNG frame sequences, and GraphicsBridge SMIL SVG/HTML exports.
- 11 red team hardening checks (injection escaping, NaN coordinates, corrupt clipboards, `maxSvgRects` cap).
- 6 Browser VM E2E checks (startup gate, multi-frame undo, resize bounds, 7 exports, 32 MB import guard).

## Known Limitations and Pitfalls

- **Node `DEP0187` warning:** Running the CLI tests on Node 26 emits a benign `DeprecationWarning` about passing an invalid argument type to `fs.existsSync`; tests still pass cleanly.
- **Chamber files:** Running `paint_cli.js` writes `.canvas_paint_chamber.json` and `.canvas_paint_history.json` in `apps/Canvas_Paint/`.
- **Large imports:** Browser imports are guarded at 32 MB; high-noise checkerboards in SVG export are capped by `maxSvgRects` to prevent DOM stalls.
- **No MFDB 1.32 support:** Legacy 1.32 / 104 packages are rejected and must be converted to MFDB 1.40.

---
*Author: Elton Boehnen - License: PolyForm Noncommercial 1.0.0*
