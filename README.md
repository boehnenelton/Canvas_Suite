# Canvas_Suite

Unified offline studio suite for spatial diagramming, deterministic node-and-flow authoring, and raster pixel-art/animation editing. All three tools share a single immutable root `core/` built on BEJSON 105 (Release 320) and MFDB 1.40, with zero duplicate core files inside individual apps and zero backward support for legacy MFDB 1.32 (`104`/`104a`) formats.

- **Author:** Elton Boehnen
- **Contact:** boehnenelton2024@gmail.com
- **Repository:** https://github.com/boehnenelton/Canvas_Suite
- **License:** PolyForm Noncommercial 1.0.0
- **Format Baseline:** BEJSON 105 / 105a (Release 320) and MFDB 1.40
- **Test Status:** 24/24 Node.js verification suites passing

## Master Table of Contents

- [Suite Overview and Quickstart](#suite-overview-and-quickstart)
- [Screenshots (Playwright Verified)](#screenshots-playwright-verified)
- [Core Immutability and Shared Architecture](#core-immutability-and-shared-architecture)
  - [Single Root Core Layout](#single-root-core-layout)
  - [Immutability Contract and Leaf-Dependency Law](#immutability-contract-and-leaf-dependency-law)
  - [BEJSON 105 and MFDB 1.40 Integrity Invariants](#bejson-105-and-mfdb-140-integrity-invariants)
  - [MFDB 1.32 Deprecation Policy](#mfdb-132-deprecation-policy)
  - [Dynamic Configuration and Launcher Resolution](#dynamic-configuration-and-launcher-resolution)
- [Tool 1: Canvas Diagrammer](#tool-1-canvas-diagrammer)
- [Tool 2: Canvas Flow](#tool-2-canvas-flow)
- [Tool 3: Canvas Paint](#tool-3-canvas-paint)
- [Unified Verification Suite](#unified-verification-suite)
- [Maintenance Invariants and Closing Notes](#maintenance-invariants-and-closing-notes)

## Suite Overview and Quickstart

Canvas_Suite ships three independent studios powered by one shared, immutable core:

| Tool | Primary Role | Default Canvas Mode | CLI Entry Point(s) |
|---|---|---|---|
| **Canvas Diagrammer** | Spatial architecture diagrams, anchor routing, territories, HTML widget rendering | Mode 1 (`scaled_world`, `2560x1440`) | `diagrammer_cli.js`, `diagrammer_render_cli.js` |
| **Canvas Flow** | Directed node/flow graphs, loopback edges, deterministic runtime | Mode 2 (`paged_world`, `2x2` pages of `1280x720`) | `flow_cli.js` |
| **Canvas Paint** | Indexed raster pixel editor, multi-frame animation, PNG/GIF89a/SMIL SVG export | Mode 1 (`scaled_world`, `2560x1440`) | `paint_cli.js`, `anim_cli.js` |

### Serve All Studios Locally

Run a single static HTTP server from the `Canvas_Suite/` root so every app resolves the shared `../../core/` scripts cleanly:

```bash
cd /path/to/Canvas_Suite
python3 -m http.server 8000
```

Open any tool in a browser:

- `http://localhost:8000/apps/Canvas_Diagrammer/`
- `http://localhost:8000/apps/Canvas_Flow/`
- `http://localhost:8000/apps/Canvas_Paint/`

### Run Suite Smoke Checks

```bash
node tests/test_suite_105_core_and_flow.js
node tests/test_diagrammer_territories.js
node tests/test_suite_105_paint.js
```

## Screenshots (Playwright Verified)

Captured at `1280x800` via headless Chromium (`termux_playwright`) with **0 console errors and 0 page errors** across all three studios.

### Canvas Diagrammer

![Canvas Diagrammer Startup Gate](docs/screenshots/01_canvas_diagrammer_startup.png)

![Canvas Diagrammer Active Workspace](docs/screenshots/02_canvas_diagrammer_workspace.png)

### Canvas Flow

![Canvas Flow Startup Gate](docs/screenshots/03_canvas_flow_startup.png)

![Canvas Flow Active Paged Workspace](docs/screenshots/04_canvas_flow_workspace.png)

### Canvas Paint

![Canvas Paint Startup Gate](docs/screenshots/05_canvas_paint_startup.png)

![Canvas Paint Active 64x64 Pixel Workspace](docs/screenshots/06_canvas_paint_workspace.png)

## Core Immutability and Shared Architecture

### Single Root Core Layout

```text
Canvas_Suite/
├── core/
│   ├── bejson_core_bundle.js              # Compiled Release 320 BEJSON 105 browser UMD bundle
│   ├── lib_bejson_canvas_core.js          # Release 320 Universal Canvas Core (MFDB 1.40)
│   ├── canvas_core_launcher.js            # BEJSON 105a offset-aware config loader & launcher
│   ├── bejson/                            # Release 320 BEJSON 105 Core JS library (15 modules + tests)
│   └── canvas/                            # Release 320 Canvas CLI, schemas, templates & tests
├── apps/
│   ├── Canvas_Diagrammer/                 # Shares ../../core/ (zero local core copies)
│   ├── Canvas_Flow/                       # Shares ../../core/ (zero local core copies)
│   └── Canvas_Paint/                      # Shares ../../core/ (zero local core copies)
├── docs/                                  # Supplemental suite documentation
└── tests/                                 # Cross-suite verification scripts
```

Every file inside `core/bejson/` and `core/lib_bejson_canvas_core.js` is vendored byte-identically from the canonical `libraries_105` (Release 320) distribution. Feature apps never fork, patch, or duplicate core files under `apps/`.

### Immutability Contract and Leaf-Dependency Law

1. **Core is a strict leaf dependency.** Every app family (`Canvas_Diagrammer`, `Canvas_Flow`, `Canvas_Paint`) imports from `core/`; `core/` never imports from any feature app.
2. **All persistence flows through Core and Validator.** App stores never write raw `.bejson` files via `fs.writeFileSync` without passing through Core serialization, validation, and field-map resolution.
3. **Immutable spatial math and collision guarantees.** `core/lib_bejson_canvas_core.js` owns world bounds, paged-world seams, rectangle-aware MTV collision, snap-to-grid calculations, and canonical export packaging. App layers compose the store rather than re-implementing physics or serialization.
4. **Zero duplicate core copies.** Suite tests explicitly assert that no duplicate `lib_bejson_Core_*` or `lib_bejson_canvas_core.js` files exist anywhere inside `apps/`.
5. **View preferences never mutate exported bytes.** Toggling grid display or snap-to-grid alters runtime interaction only; exported MFDB 1.40 entity schemas and metadata remain deterministic.

### BEJSON 105 and MFDB 1.40 Integrity Invariants

All data emitted or accepted by `Canvas_Suite` enforces the following invariants:

- **Envelope:** `Format: "BEJSON"`, `Format_Version` in `{"105", "105a"}`, `Format_Creator: "Elton Boehnen"`.
- **Implicit `record_uuid` at `row[0]`:** Every BEJSON 105 row has width `len(Fields) + 1` with a unique UUIDv4 at index `0`. `"record_uuid"` is never declared inside `Fields`.
- **Mandatory `field_uuid`:** Every field definition carries a unique UUIDv4 minted by Core.
- **Zero positional indexing:** All column lookups resolve through `bejson_core_get_field_map(doc)[name]`. Underscore-prefixed top-level keys (such as `_bejson_field_map`) are never persisted to disk.
- **MFDB 1.40 manifests:** Packaged databases use `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, and `Records_Type: ["mfdb140"]` with embedded BEJSON 105 entity documents.
- **Strict coercion and input safety:** Booleans in numeric fields, `NaN`, `Infinity`, forged UUIDs, path traversal attempts, and tampered hashes are rejected on ingress.

### MFDB 1.32 Deprecation Policy

Legacy `MFDB-132` (`MFDB_Version: "1.32"`) and BEJSON `104` / `104a` formats are **deprecated with no backward support**:

- Reference fixtures have been migrated to strict MFDB 1.40 (for example, `apps/Canvas_Diagrammer/dev/core_validator_imports.mfdb140.bejson`).
- Strict import validation (`strict_import: true`) rejects legacy `1.32` / `104` archives and tampered hashes across all three apps.
- Note: a few internal JavaScript store methods retain legacy symbol names (`exportMfdb132` / `importMfdb132`) for internal wiring stability, but their runtime output and validation contract are strictly `Format_Version: "105a"` and `MFDB_Version: "1.40"`.

### Dynamic Configuration and Launcher Resolution

Each app declares its runtime launch profile in `apps/<App>/config/canvas_core_config.105a.bejson` alongside a parity mirror `canvas_core_config.js` for `file://` offline execution. At startup, `core/canvas_core_launcher.js`:

1. Loads the BEJSON 105a configuration using offset-aware field resolution.
2. Applies supported URL query overrides (for example, `?enable_territories=false` or `?canvas_mode=2`).
3. Logs the deterministic boot summary (`[CanvasCore 105 Launch] ...`) and emits the launch event consumed by the browser studio.

## Tool 1: Canvas Diagrammer

### Overview

Canvas Diagrammer provides full feature parity across two zero-dependency runtimes:

1. **Offline Browser Studio (`index.html`)** - Interactive canvas with startup gate, tools dropdown, shape placement, anchor-based connectors, theme-aware paint inversion, snap-to-grid, rulers, properties inspector, and live MFDB 1.40 schema viewer.
2. **Loaded-Chamber Node.js CLI (`lib/Canvas_Diagrammer/diagrammer_cli.js`)** - Scriptable terminal workflow backed by `.canvas_chamber.json` and `.canvas_chamber_history.json` for creating, mutating, validating, undoing, redoing, and rendering diagrams to standalone HTML.

All geometry, collision detection, undo/redo snapshots, and MFDB 1.40 packaging route strictly through the single shared root `../../core/` directory with zero duplicate core files under `apps/Canvas_Diagrammer/`.

### Architecture and File Layout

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

### Configuration (BEJSON 105a)

Runtime behavior is declared in `config/canvas_core_config.105a.bejson` and loaded via `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `1` (`scaled_world`, fixed `2560x1440` world coordinate space).
- `grid_enabled`: `false` by default (toggled dynamically in UI).
- `snap_enabled`: `false` by default (`32px` step when enabled).
- `strict_import`: `true` (rejects tampered hashes and invalid BEJSON 105 / MFDB 1.40 packages).
- `Enable_Territories`: `true` (can be overridden in the browser via `?enable_territories=false`).

### Launching the Browser Studio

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

### Core Features

- **Shapes:** `square`, `rectangle`, `circle`, and `diamond` with automatic 3x12 character label wrapping, customizable hex fill colors, and automatic foreground font inversion for contrast.
- **Anchor Modes:**
  - `simple` mode: single center anchor (`C`), maximum 1 connector per endpoint pairing.
  - `complex` mode: cardinal anchors (`N`, `W`, `S`, `E`), maximum 2 connectors per pairing with distinct anchors, flow direction (`directed` or `duplex`), and automatic closest-anchor re-snap (`Auto-Reanchor`).
- **Custom Fields:** Add typed metadata fields (`string`, `integer`, `number`, `boolean`) to any shape with prototype-pollution and NaN/Infinity guards.
- **Live Schema View:** Inspect the active `DiagramObjectEntities` BEJSON 105a schema and full MFDB 1.40 package in real time from the browser panel.
- **Undo / Redo:** Snapshot-based history in both the browser store and the loaded-chamber CLI (`.canvas_chamber_history.json`).
- **Snap-to-Grid:** Optional 32px grid snapping for placement and drag operations; view preference only (never mutates exported MFDB 1.40 metadata bytes).

### Loaded-Chamber CLI Reference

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

### Standalone HTML Component Renderer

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

### Territories Feature

Territories are rectangular or circular grouping regions stored inside the unified MFDB 1.40 package as `data/territories.bejson` (no sidecar files):

- Automatic contrast inversion relative to the active canvas theme (`light` or `dark`).
- Center-pinned resize with an 80px minimum floor and world-edge clamping.
- Moving a territory keeps member shapes at fixed world coordinates and recomputes containment.
- Strict hostile-import sanitization: deduplicates IDs, replaces forged non-UUIDv4 `record_uuid` values, and enforces a 256-territory cap.

### Data Format and Persistence Contract

Every persisted diagram adheres strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Package Manifest:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Entity Files:** Strict `Format_Version: "105"` rows with implicit UUIDv4 `record_uuid` at `row[0]` and mandatory `field_uuid` on every field definition.
- **No Backward Support:** Legacy `104` / `104a` / `MFDB-132` (`1.32`) packages are rejected under strict import validation.
- **Zero Positional Indexing:** Column resolution flows through `bejson_core_get_field_map(doc)`.

### Programmatic Library API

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

### Verification and Test Suites

Run from the `Canvas_Suite/` root:

```bash
node apps/Canvas_Diagrammer/tests/test_canvas_diagrammer.js
node apps/Canvas_Diagrammer/tests/test_canvas_snap.js
node apps/Canvas_Diagrammer/tests/test_diagrammer_renderer.js
node tests/test_diagrammer_territories.js
```

### Known Limitations and Pitfalls

- **Legacy internal method name:** Some internal JS helpers still carry the legacy identifier `exportMfdb132` / `importMfdb132`, although they strictly emit and validate `MFDB_Version: "1.40"` (`105a`).
- **Chamber file state:** CLI commands mutate `.canvas_chamber.json` and `.canvas_chamber_history.json` in `apps/Canvas_Diagrammer/`; tests automatically save and restore those files on exit.
- **No MFDB 1.32 import:** Older `1.32` fixtures (such as pre-migration `*.mfdb132.bejson` files) fail strict validation and must be recreated as MFDB 1.40.
- **Optional Playwright suite:** `tests/test_playwright_ui.py` requires Python Playwright and a browser binary, which may not be installed in headless Termux environments.

## Tool 2: Canvas Flow

### Overview

Canvas Flow lets you author, inspect, validate, and execute directed node graphs (including loopback edges) in either an offline zero-framework browser workspace or a Node.js CLI pipeline. All BEJSON reads, writes, validation, coordinate math, and MFDB 1.40 packaging delegate to the single shared root `../../core/` directory with zero duplicate core files under `apps/Canvas_Flow/`.

Key capabilities:

- Visual flow graph authoring with pan/zoom camera controls, coordinate rulers, and snap-to-grid.
- Paged world coordinate system (`2x2` pages of `1280x720`, total `2560x1440` world).
- Deterministic validation and execution runtime (`lib_bejson_Canvas_Flow_runtime.js`).
- Component insertion modals, fullscreen node property editors, and live MFDB 1.40 schema inspection.
- Strict BEJSON 105 / 105a and MFDB 1.40 import/export with zero backward compatibility for legacy 1.32 files.

### Architecture and File Layout

```text
apps/Canvas_Flow/
├── index.html                                     # Browser Flow Studio entry point
├── bejson_project.json                            # Project metadata manifest (BEJSON 105a)
├── INSTRUCTIONS.md                                # Quick-reference workflow notes
├── config/
│   ├── canvas_core_config.105a.bejson             # Authoritative BEJSON 105a launch config
│   └── canvas_core_config.js                      # JS mirror for file:// offline parity
├── css/
│   ├── behtml_base.css                            # Base layout and typography styles
│   └── behtml_panels.css                          # Inspector, toolbar, and modal styles
├── js/
│   ├── app_main.js                                # App bootstrap, startup gate, command dispatch
│   ├── app_camera.js                              # Camera pan/zoom transforms and clamping
│   ├── app_canvas.js                              # Node/edge rendering and hit-testing
│   ├── app_panels.js                              # Node properties, transport, schema panels
│   ├── app_rulers.js                              # World and page boundary rulers
│   └── app_tools.js                               # Selection, drag, connect, and insert tools
├── lib/Canvas_Flow/
│   ├── index.js                                   # CommonJS aggregate entry point
│   ├── lib_bejson_Canvas_Flow_errors.js           # Flow error code definitions
│   ├── lib_bejson_Canvas_Flow_schemas.js          # BEJSON 105 / 105a entity schemas
│   ├── lib_bejson_Canvas_Flow_templates.js        # Built-in node and flow templates
│   ├── lib_bejson_Canvas_Flow_presets.js          # Preconfigured flow presets
│   ├── lib_bejson_Canvas_Flow_validator.js        # Graph, port, and MFDB 1.40 validator
│   ├── lib_bejson_Canvas_Flow_core.js             # Flow store, graph CRUD, MFDB 1.40 I/O
│   ├── lib_bejson_Canvas_Flow_runtime.js          # Step and run execution engine
│   └── flow_cli.js                                # Node.js CLI for init and validate
└── dev/
    ├── test_flow_enhancements.py                  # Python enhancement verification script
    └── test_playwright_controls.py                # Optional Playwright UI control suite
```

### Configuration (BEJSON 105a)

Launch configuration lives in `config/canvas_core_config.105a.bejson` and is resolved dynamically by `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `2` (`paged_world`).
- `world_width` / `world_height`: `2560 x 1440`.
- `page_cols` / `page_rows`: `2 x 2` (`1280 x 720` per page).
- `grid_enabled`: `false` by default.
- `snap_enabled`: `true` by default (`32px` step, page-origin relative in mode 2).
- `strict_import`: `true` (rejects tampered hashes and non-1.40 packages).
- `Enable_Territories`: `false` (Territories are scoped to Canvas Diagrammer).

### Launching the Browser Studio

Serve the `Canvas_Suite/` root so shared `../../core/` scripts load correctly:

```bash
cd /path/to/Canvas_Suite
python3 -m http.server 8000
```

Open in a browser:

```text
http://localhost:8000/apps/Canvas_Flow/
```

URL query overrides are parsed by `canvas_core_launcher.js` at boot and emit the launch event logged to the browser console (`[CanvasCore 105 Launch] Canvas_Flow ...`).

### Core Features

- **Startup Gate:** Create a new paged flow workspace or import an existing validated MFDB 1.40 package.
- **Insert Component Modal:** Add typed flow nodes from built-in templates and presets directly onto the active page.
- **Loopback Connections:** Connect outputs to inputs including cyclic/loopback edges with clear visual routing.
- **Fullscreen Node Properties:** Edit node labels, configuration fields, and parameters in a dedicated full-height inspector.
- **Flow Transport Controls:** Step, run, reset, and inspect runtime state directly from the browser transport bar.
- **Live Schema View:** Inspect the serialized BEJSON 105a / MFDB 1.40 representation of the active graph without leaving the editor.
- **Snap-to-Grid (ON @ 32px):** Automatically aligns node drop and drag coordinates to the active page's 32px grid while preserving collision checks.

### Canvas Modes and Paged World

Canvas Flow defaults to `canvas_mode: 2` (`paged_world`):

- Fixed world dimensions (`2560x1440`) prevent viewport resizing from shrinking or shifting saved coordinates.
- Pages are laid out as a `2x2` matrix of `1280x720` cells.
- Seam moves between adjacent pages are handled cleanly by the shared `core/lib_bejson_canvas_core.js` store.
- Snap calculations operate relative to the containing page origin so nodes never jump across page boundaries on snap.

### CLI Reference

Use `lib/Canvas_Flow/flow_cli.js` to initialize and validate flow packages headlessly:

```bash
# Initialize a new flow MFDB 1.40 project file
node apps/Canvas_Flow/lib/Canvas_Flow/flow_cli.js init ./my_flow.mfdb140.bejson

# Validate a flow package against Core + Flow validators
node apps/Canvas_Flow/lib/Canvas_Flow/flow_cli.js validate ./my_flow.mfdb140.bejson
```

All CLI operations route through `lib_bejson_Canvas_Flow_core.js` and `lib_bejson_Canvas_Flow_validator.js` with zero raw file bypasses.

### Flow Runtime and Presets

- **Templates (`lib_bejson_Canvas_Flow_templates.js`):** Defines canonical node types, port layouts, and default field values.
- **Presets (`lib_bejson_Canvas_Flow_presets.js`):** Ready-to-load graph topologies for quick prototyping and regression checks.
- **Runtime (`lib_bejson_Canvas_Flow_runtime.js`):** Deterministic traversal engine that tracks execution state, port payloads, and step limits for cyclic graphs.
- **Error Registry (`lib_bejson_Canvas_Flow_errors.js`):** Dedicated error constants for validation, wiring, and runtime faults.

### Data Format and Persistence Contract

Canvas Flow persists strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Envelope:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Entity Integrity:** Entity tables use `Format_Version: "105"` with unique UUIDv4 `record_uuid` at `row[0]` and unique `field_uuid` on every field definition.
- **No Backward Support:** Legacy `104` / `104a` / `MFDB-132` (`1.32`) packages are rejected under `strict_import: true`.
- **Field Resolution:** All column lookups use `bejson_core_get_field_map(doc)` with zero hardcoded positional indexes.

### Programmatic Library API

```javascript
const CanvasFlow = require('./lib/Canvas_Flow/index.js');
const launcher = require('../../core/canvas_core_launcher.js');

const launchConfig = launcher.resolveAppConfig(__dirname);
const flowStore = CanvasFlow.Core.createFlowStore({
  canvasMode: launchConfig.canvasMode,
  snapToGrid: launchConfig.snapEnabled,
  snapSize: launchConfig.snapSize
});

const pkg = flowStore.exportMfdb140 ? flowStore.exportMfdb140() : flowStore.exportPackage();
const check = CanvasFlow.Validator.validateFlowPackage(pkg);
console.log('Valid:', check.valid);
```

### Verification and Test Suites

Run the unified Core + Canvas Flow suite from the `Canvas_Suite/` root:

```bash
node tests/test_suite_105_core_and_flow.js
node core/canvas/tests/test_canvas_core.js
node core/canvas/tests/test_canvas_modes.js
```

What `test_suite_105_core_and_flow.js` verifies:

1. Single root BEJSON 105 Release 320 core with zero duplicate copies under `apps/`.
2. `Canvas_Flow` BEJSON 105a config parity between JSON and `config/canvas_core_config.js`.
3. Node launch, export, and strict validator pass.
4. Red team and defensive cohesion regression checks.
5. `flow_cli.js` end-to-end `init` and `validate`.
6. Browser VM boot with query overrides and launch event emission.

### Known Limitations and Pitfalls

- **Shared root dependency:** Opening `apps/Canvas_Flow/index.html` outside the `Canvas_Suite/` directory breaks relative `../../core/` script paths.
- **Optional Python/Playwright tests:** `dev/test_flow_enhancements.py` and `dev/test_playwright_controls.py` require a local Python Playwright installation and browser binary.
- **No MFDB 1.32 backward support:** Legacy `1.32` flow exports must be re-initialized under MFDB 1.40.
- **Internal legacy helper names:** Some internal adapter calls still reference `importMfdb132` from the underlying `canvas_core` store interface, while strictly validating `MFDB_Version: "1.40"` (`105a`).

## Tool 3: Canvas Paint

### Overview

Canvas Paint is a deterministic pixel-art and frame-by-frame animation studio that runs identically in the browser (`index.html`) and headlessly via two Node.js CLIs (`paint_cli.js` and `anim_cli.js`). Every pixel buffer, animation timeline, clipboard stamp, and export manifest flows strictly through the single shared root `../../core/` library with zero duplicate core files under `apps/Canvas_Paint/`.

Highlights:

- Indexed 0-9 palette contract with named color chamber (`#DE2626`, white, black, gray) and eyedropper.
- Full raster toolset: pencil, line, flood/global bucket fill, scissor cut/paste, and bitmap text stamps.
- Multi-frame animation store with frame copy-to-next, isolation, reorder, timing delays, and frameId-safe undo.
- Built-in binary encoders for PNG and GIF89a (zero external dependencies) plus SMIL SVG and HTML stage exports.
- Strict BEJSON 105 / 105a and MFDB 1.40 persistence with explicit rejection of legacy 1.32 / 104 packages.

### Architecture and File Layout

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

### Configuration (BEJSON 105a)

Launch configuration is stored in `config/canvas_core_config.105a.bejson` and loaded via `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `1` (`scaled_world`, `2560x1440` world space, `1x1` page of `1280x720`).
- `grid_enabled`: `true` by default for pixel visibility.
- `snap_enabled`: `false` by default.
- `strict_import`: `true` (rejects tampered hashes and legacy BEJSON 104 / MFDB 1.32 packages).
- `Enable_Territories`: `false`.

### Launching the Browser Studio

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

### Drawing Tools and Palette Contract

- **Indexed Palette (0-9):** Strict integer palette indices; booleans and whitespace strings are rejected by `normalizeColorIndex`.
- **Named Color Chamber:** Quick-access bindings including `#DE2626`, white, black, and gray.
- **Line Tool:** Deterministic integer line rasterization across any coordinate pair.
- **Bucket Fill:** Supports both contiguous flood fill and global color replacement.
- **Scissor Tool:** Cut, copy, and paste rectangular pixel regions with schema-validated clipboard files.
- **Text Tool:** Renders built-in bitmap glyphs directly into the pixel buffer.
- **Eyedropper:** Samples the indexed color value at any coordinate.
- **Resize and Undo:** Bounded dimension changes (`1..1024` in browser UI, up to `4096` validator cap) with undo snapshots that preserve pre-resize dimensions.

### Animation and Graphics Bridge

`AnimCore` (`lib_bejson_Canvas_Paint_anim.js`) manages ordered animation frames:

- Create, copy-to-next, isolate, reorder, and delete frames with frameId-safe undo.
- Per-frame `delay_ms` validation (rejects negative delays and non-sequential `frame_index` values).
- Path-traversal rejection during MFDB 1.40 animation round-trips.
- **GIF89a Encoder (`lib_bejson_Canvas_Paint_gif.js`):** Emits valid binary GIF89a headers, frame delays, and NaN/dimension-hardened output.
- **PNG Encoder (`lib_bejson_Canvas_Paint_png.js`):** Exports single images and 4-digit zero-padded frame sequences matching 105a `frame_filename` records.
- **GraphicsBridge (`lib_bejson_Canvas_Paint_graphics_bridge.js`):** Produces BEJSON 105a `SvgAnimationTimelineRecord` and `GraphicFrameRecord` documents, SMIL SVG (capped by `maxSvgRects`), and standalone HTML stage players with single-quote JS injection escaping.

### CLI Reference (paint_cli.js and anim_cli.js)

#### Single-Image CLI (`paint_cli.js`)

Maintains chamber state in `.canvas_paint_chamber.json` and history in `.canvas_paint_history.json`:

```bash
# Inspect CLI usage and active commands
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js --help

# Export schema-based pixel entity or full MFDB 1.40 package
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js export-schema --format mfdb140 --out ./art.mfdb140.bejson
node apps/Canvas_Paint/lib/Canvas_Paint/paint_cli.js export-schema --format pixels --out ./art.pixels.bejson
```

Supports drawing (`line`, `bucket`, `text`), `scissor`/`paste`, `stamp-schema`, and `import-schema` with format auto-detection and corrupt-clipboard rejection.

#### Multi-Frame Animation CLI (`anim_cli.js`)

```bash
# Inspect animation CLI commands
node apps/Canvas_Paint/lib/Canvas_Paint/anim_cli.js --help
```

Supports the full multi-frame lifecycle: `new`, `paint`, `copy-next`, `scissor`/`paste`, `export-graphics --png-dir <dir>`, GIF89a export, SMIL SVG export, and HTML stage generation. Malformed or `NaN` stroke coordinates are rejected cleanly.

### Data Format and Persistence Contract

Canvas Paint persists strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Package Manifest:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Pixel Entity Validation:** `validatePixelEntityDoc` rejects `0x0` buffers and dimensions exceeding `4096`.
- **No Backward Support:** Legacy BEJSON 104 / MFDB 1.32 packages are strictly rejected on import.
- **Core Discipline:** All reads/writes and field lookups route through `../../core/` and `bejson_core_get_field_map(doc)`.

### Programmatic Library API

```javascript
const CanvasPaint = require('./lib/Canvas_Paint/index.js');

const store = CanvasPaint.Core.createPaintStore({ width: 32, height: 32 });
store.setPixel(4, 4, 1);
const pkg = store.exportMfdb140 ? store.exportMfdb140() : store.exportPackage();
const pngBytes = CanvasPaint.PngCodec.encode(store.getPixels(), 32, 32);
console.log('PNG bytes:', pngBytes.length);
```

### Verification and Test Suites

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

### Known Limitations and Pitfalls

- **Node `DEP0187` warning:** Running the CLI tests on Node 26 emits a benign `DeprecationWarning` about passing an invalid argument type to `fs.existsSync`; tests still pass cleanly.
- **Chamber files:** Running `paint_cli.js` writes `.canvas_paint_chamber.json` and `.canvas_paint_history.json` in `apps/Canvas_Paint/`.
- **Large imports:** Browser imports are guarded at 32 MB; high-noise checkerboards in SVG export are capped by `maxSvgRects` to prevent DOM stalls.
- **No MFDB 1.32 support:** Legacy 1.32 / 104 packages are rejected and must be converted to MFDB 1.40.

## Unified Verification Suite

Run all 24 Node.js verification suites from the `Canvas_Suite/` root:

```bash
# Cross-suite verification (3 suites)
node tests/test_suite_105_core_and_flow.js
node tests/test_diagrammer_territories.js
node tests/test_suite_105_paint.js

# Shared Canvas Core tests (4 suites)
node core/canvas/tests/test_canvas_core.js
node core/canvas/tests/test_canvas_cli.js
node core/canvas/tests/test_canvas_modes.js
node core/canvas/tests/test_canvas_mode0_golden.js

# Shared BEJSON 105 Core tests (10 suites)
node core/bejson/bejson_cache.test.js
node core/bejson/tests/test_adversarial_remediation.js
node core/bejson/tests/test_field_map_integrity.js
node core/bejson/tests/test_legacy_104db_and_converged_core.js
node core/bejson/tests/test_mfdb.js
node core/bejson/tests/test_mfdb_spec_levels_suite.js
node core/bejson/tests/test_nesting_smoke.js
node core/bejson/tests/test_phase6_ref_integrity.js
node core/bejson/tests/test_validator_105.js
node core/bejson/tests/test_validator_types.js

# Canvas Diagrammer tests (3 JS suites)
node apps/Canvas_Diagrammer/tests/test_canvas_diagrammer.js
node apps/Canvas_Diagrammer/tests/test_canvas_snap.js
node apps/Canvas_Diagrammer/tests/test_diagrammer_renderer.js

# Canvas Paint tests (4 JS suites)
node apps/Canvas_Paint/tests/test_canvas_paint.js
node apps/Canvas_Paint/tests/test_canvas_anim.js
node apps/Canvas_Paint/tests/test_red_team_regressions.js
node apps/Canvas_Paint/tests/test_browser_ui_e2e.js
```

Current verified status: **24/24 Node.js suites passing**. Optional Python Playwright/UI scripts exist under `apps/Canvas_Diagrammer/tests/test_playwright_ui.py` and `apps/Canvas_Flow/dev/` for desktop browser testing.

## Maintenance Invariants and Closing Notes

When extending or auditing `Canvas_Suite`:

1. Keep `core/` immutable and synced byte-identically with `libraries_105` (Release 320). Never place patched core copies inside `apps/`.
2. Author and test all new fixtures strictly in BEJSON 105 / 105a and MFDB 1.40; do not re-introduce legacy 1.32 or 104 compatibility shims.
3. Preserve CLI and Browser Studio parity for every tool feature, keeping standard CLI stdout compact and deterministic.
4. Keep this root `README.md` as the single authoritative documentation entry point for the entire suite.
5. Re-run the affected suite tests and verify zero hygiene regressions before committing or publishing updates.

---
*Author: Elton Boehnen - boehnenelton2024@gmail.com - https://github.com/boehnenelton/Canvas_Suite*
*License: PolyForm Noncommercial 1.0.0*
