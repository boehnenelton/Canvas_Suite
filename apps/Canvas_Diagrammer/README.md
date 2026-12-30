# Canvas Diagrammer

Pure Vanilla JavaScript spatial diagramming studio and loaded-chamber Node.js CLI built on the shared BEJSON 105 (Release 320) root `core/` and MFDB 1.40 persistence stack.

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
- [Core Features](#core-features)
- [Loaded-Chamber CLI Reference](#loaded-chamber-cli-reference)
- [Standalone HTML Component Renderer](#standalone-html-component-renderer)
- [Territories Feature](#territories-feature)
- [Data Format and Persistence Contract](#data-format-and-persistence-contract)
- [Programmatic Library API](#programmatic-library-api)
- [Verification and Test Suites](#verification-and-test-suites)
- [Known Limitations and Pitfalls](#known-limitations-and-pitfalls)

## Overview

Canvas Diagrammer provides full feature parity across two zero-dependency runtimes:

1. **Offline Browser Studio (`index.html`)** - Interactive canvas with startup gate, tools dropdown, shape placement, anchor-based connectors, theme-aware paint inversion, snap-to-grid, rulers, properties inspector, and live MFDB 1.40 schema viewer.
2. **Loaded-Chamber Node.js CLI (`lib/Canvas_Diagrammer/diagrammer_cli.js`)** - Scriptable terminal workflow backed by `.canvas_chamber.json` and `.canvas_chamber_history.json` for creating, mutating, validating, undoing, redoing, and rendering diagrams to standalone HTML.

All geometry, collision detection, undo/redo snapshots, and MFDB 1.40 packaging route strictly through the single shared root `../../core/` directory with zero duplicate core files under `apps/Canvas_Diagrammer/`.

## Architecture and File Layout

```text
apps/Canvas_Diagrammer/
├── index.html                                         # Browser Studio entry point
├── bejson_project.json                                # Project metadata manifest (BEJSON 105a)
├── config/
│   ├── canvas_core_config.105a.bejson                 # Authoritative BEJSON 105a launch config
│   └── canvas_core_config.js                          # JS mirror for file:// offline parity
├── css/
│   ├── behtml_base.css                                # Tri-color layout base styles
│   └── behtml_panels.css                              # Panel, modal, and inspector styling
├── js/
│   ├── app_main.js                                    # Bootstrap, startup gate, action routing
│   ├── app_canvas.js                                  # Canvas rendering loop and hit-testing
│   ├── app_panels.js                                  # Properties, objects, schema, import/export
│   ├── app_rulers.js                                  # Coordinate rulers and viewport guides
│   └── app_tools.js                                   # Shape, line, drag, and selection tools
├── lib/Canvas_Diagrammer/
│   ├── lib_bejson_Canvas_Diagrammer_schemas.js        # BEJSON 105 / 105a schema definitions
│   ├── lib_bejson_Canvas_Diagrammer_validator.js      # Core + Diagrammer model/package validator
│   ├── lib_bejson_Canvas_Diagrammer_core.js           # Store, anchors, lines, territories, MFDB 1.40 I/O
│   ├── lib_bejson_Canvas_Diagrammer_renderer.js       # Portable single-file HTML component compiler
│   ├── diagrammer_cli.js                              # Loaded-chamber CLI (incl. Render-Html)
│   └── diagrammer_render_cli.js                       # Standalone CLI HTML renderer
├── dev/
│   └── core_validator_imports.mfdb140.bejson          # Validated MFDB 1.40 reference diagram
└── tests/
    ├── test_canvas_diagrammer.js                      # Unit, hardening, and CLI integration tests
    ├── test_canvas_snap.js                            # Snap-to-grid helper and store tests
    ├── test_diagrammer_renderer.js                    # HTML renderer CLI & API tests
    └── test_playwright_ui.py                          # Optional Playwright UI smoke suite
```

## Configuration (BEJSON 105a)

Runtime behavior is declared in `config/canvas_core_config.105a.bejson` and loaded via `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `1` (`scaled_world`, fixed `2560x1440` world coordinate space).
- `grid_enabled`: `false` by default (toggled dynamically in UI).
- `snap_enabled`: `false` by default (`32px` step when enabled).
- `strict_import`: `true` (rejects tampered hashes and invalid BEJSON 105 / MFDB 1.40 packages).
- `Enable_Territories`: `true` (can be overridden in the browser via `?enable_territories=false`).

## Launching the Browser Studio

Serve the `Canvas_Suite/` root so shared `../../core/` scripts resolve cleanly:

```bash
cd /path/to/Canvas_Suite
python3 -m http.server 8000
```

Open in a browser:

```text
http://localhost:8000/apps/Canvas_Diagrammer/
```

Optional URL query overrides supported by `canvas_core_launcher.js`:

- `?enable_territories=false` - Disables Territories at runtime.
- `?canvas_mode=2` - Switches to paged world mode if needed for testing.

## Core Features

- **Shapes:** `square`, `rectangle`, `circle`, and `diamond` with automatic 3x12 character label wrapping, customizable hex fill colors, and automatic foreground font inversion for contrast.
- **Anchor Modes:**
  - `simple` mode: single center anchor (`C`), maximum 1 connector per endpoint pairing.
  - `complex` mode: cardinal anchors (`N`, `W`, `S`, `E`), maximum 2 connectors per pairing with distinct anchors, flow direction (`directed` or `duplex`), and automatic closest-anchor re-snap (`Auto-Reanchor`).
- **Custom Fields:** Add typed metadata fields (`string`, `integer`, `number`, `boolean`) to any shape with prototype-pollution and NaN/Infinity guards.
- **Live Schema View:** Inspect the active `DiagramObjectEntities` BEJSON 105a schema and full MFDB 1.40 package in real time from the browser panel.
- **Undo / Redo:** Snapshot-based history in both the browser store and the loaded-chamber CLI (`.canvas_chamber_history.json`).
- **Snap-to-Grid:** Optional 32px grid snapping for placement and drag operations; view preference only (never mutates exported MFDB 1.40 metadata bytes).

## Loaded-Chamber CLI Reference

The CLI operates on the active diagram recorded in `.canvas_chamber.json`:

```bash
# Create a new diagram file and load it into the chamber
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js \
  New-File ./diagram.mfdb140.bejson --name arch_demo --mode complex --theme dark

# Add shapes
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js \
  Shape-Add square --x 120 --y 120 --label "Core"
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js \
  Shape-Add circle --x 320 --y 120 --label "CLI"

# Connect shapes using cardinal anchors
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js \
  Line-Connect 1:E 2:W --flow directed

# Inspect objects and validate MFDB 1.40 integrity
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js Objects-List
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js Validate

# History and anchor maintenance
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js Auto-Reanchor
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js Undo
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js Redo

# Render the active or specified MFDB 1.40 file to standalone HTML
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_cli.js \
  Render-Html --file apps/Canvas_Diagrammer/dev/core_validator_imports.mfdb140.bejson \
  --out ./out/diagram.html --title "Core Validator Imports"
```

Additional CLI commands: `Schema-View` prints the active MFDB 1.40 JSON package to stdout, and Territory commands operate when `Enable_Territories` is enabled in `canvas_core_config.105a.bejson`.

## Standalone HTML Component Renderer

Compile any validated MFDB 1.40 diagram directly into a zero-CDN portable HTML widget containing three tabs (Diagram, Description & Schema, and About), viewport centerpoint pan lock, and a screenshot button:

```bash
# Full standalone HTML document
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_render_cli.js \
  apps/Canvas_Diagrammer/dev/core_validator_imports.mfdb140.bejson \
  --out ./core_validator_imports.html --title "Core Validator Imports"

# Embeddable HTML fragment with dark theme override
node apps/Canvas_Diagrammer/lib/Canvas_Diagrammer/diagrammer_render_cli.js \
  apps/Canvas_Diagrammer/dev/core_validator_imports.mfdb140.bejson \
  --out ./fragment.html --fragment --theme dark
```

## Territories Feature

Territories are rectangular or circular grouping regions stored inside the unified MFDB 1.40 package as `data/territories.bejson` (no sidecar files):

- Automatic contrast inversion relative to the active canvas theme (`light` or `dark`).
- Center-pinned resize with an 80px minimum floor and world-edge clamping.
- Moving a territory keeps member shapes at fixed world coordinates and recomputes containment.
- Strict hostile-import sanitization: deduplicates IDs, replaces forged non-UUIDv4 `record_uuid` values, and enforces a 256-territory cap.

## Data Format and Persistence Contract

Every persisted diagram adheres strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Package Manifest:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Entity Files:** Strict `Format_Version: "105"` rows with implicit UUIDv4 `record_uuid` at `row[0]` and mandatory `field_uuid` on every field definition.
- **No Backward Support:** Legacy `104` / `104a` / `MFDB-132` (`1.32`) packages are rejected under strict import validation.
- **Zero Positional Indexing:** Column resolution flows through `bejson_core_get_field_map(doc)`.

## Programmatic Library API

```javascript
const DCore = require('./lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_core.js');
const Validator = require('./lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_validator.js');
const Renderer = require('./lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_renderer.js');

const store = DCore.createDiagrammerStore({
  name: 'example',
  anchorMode: 'complex',
  theme: 'dark',
  canvasMode: 1
});
const a = store.addShape({ type: 'square', cx: 200, cy: 200, label: 'Source' });
const b = store.addShape({ type: 'circle', cx: 420, cy: 200, label: 'Target' });
store.connectLine(a.id, 'E', b.id, 'W', 'directed');
const model = Renderer.extractDiagramModel(store.exportMfdb132());
```

## Verification and Test Suites

Run from the `Canvas_Suite/` root:

```bash
node apps/Canvas_Diagrammer/tests/test_canvas_diagrammer.js
node apps/Canvas_Diagrammer/tests/test_canvas_snap.js
node apps/Canvas_Diagrammer/tests/test_diagrammer_renderer.js
node tests/test_diagrammer_territories.js
```

## Known Limitations and Pitfalls

- **Legacy internal method name:** Some internal JS helpers still carry the legacy identifier `exportMfdb132` / `importMfdb132`, although they strictly emit and validate `MFDB_Version: "1.40"` (`105a`).
- **Chamber file state:** CLI commands mutate `.canvas_chamber.json` and `.canvas_chamber_history.json` in `apps/Canvas_Diagrammer/`; tests automatically save and restore those files on exit.
- **No MFDB 1.32 import:** Older `1.32` fixtures (such as pre-migration `*.mfdb132.bejson` files) fail strict validation and must be recreated as MFDB 1.40.
- **Optional Playwright suite:** `tests/test_playwright_ui.py` requires Python Playwright and a browser binary, which may not be installed in headless Termux environments.

---
*Author: Elton Boehnen - License: PolyForm Noncommercial 1.0.0*
