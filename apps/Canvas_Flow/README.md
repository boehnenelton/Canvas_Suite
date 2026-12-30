# Canvas Flow

Deterministic 2D node-and-flow canvas editor, execution runtime, and Node.js CLI built on the shared BEJSON 105 (Release 320) root `core/` and MFDB 1.40 persistence stack.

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
- [Canvas Modes and Paged World](#canvas-modes-and-paged-world)
- [CLI Reference](#cli-reference)
- [Flow Runtime and Presets](#flow-runtime-and-presets)
- [Data Format and Persistence Contract](#data-format-and-persistence-contract)
- [Programmatic Library API](#programmatic-library-api)
- [Verification and Test Suites](#verification-and-test-suites)
- [Known Limitations and Pitfalls](#known-limitations-and-pitfalls)

## Overview

Canvas Flow lets you author, inspect, validate, and execute directed node graphs (including loopback edges) in either an offline zero-framework browser workspace or a Node.js CLI pipeline. All BEJSON reads, writes, validation, coordinate math, and MFDB 1.40 packaging delegate to the single shared root `../../core/` directory with zero duplicate core files under `apps/Canvas_Flow/`.

Key capabilities:

- Visual flow graph authoring with pan/zoom camera controls, coordinate rulers, and snap-to-grid.
- Paged world coordinate system (`2x2` pages of `1280x720`, total `2560x1440` world).
- Deterministic validation and execution runtime (`lib_bejson_Canvas_Flow_runtime.js`).
- Component insertion modals, fullscreen node property editors, and live MFDB 1.40 schema inspection.
- Strict BEJSON 105 / 105a and MFDB 1.40 import/export with zero backward compatibility for legacy 1.32 files.

## Architecture and File Layout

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

## Configuration (BEJSON 105a)

Launch configuration lives in `config/canvas_core_config.105a.bejson` and is resolved dynamically by `../../core/canvas_core_launcher.js`:

- `canvas_mode`: `2` (`paged_world`).
- `world_width` / `world_height`: `2560 x 1440`.
- `page_cols` / `page_rows`: `2 x 2` (`1280 x 720` per page).
- `grid_enabled`: `false` by default.
- `snap_enabled`: `true` by default (`32px` step, page-origin relative in mode 2).
- `strict_import`: `true` (rejects tampered hashes and non-1.40 packages).
- `Enable_Territories`: `false` (Territories are scoped to Canvas Diagrammer).

## Launching the Browser Studio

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

## Core Features

- **Startup Gate:** Create a new paged flow workspace or import an existing validated MFDB 1.40 package.
- **Insert Component Modal:** Add typed flow nodes from built-in templates and presets directly onto the active page.
- **Loopback Connections:** Connect outputs to inputs including cyclic/loopback edges with clear visual routing.
- **Fullscreen Node Properties:** Edit node labels, configuration fields, and parameters in a dedicated full-height inspector.
- **Flow Transport Controls:** Step, run, reset, and inspect runtime state directly from the browser transport bar.
- **Live Schema View:** Inspect the serialized BEJSON 105a / MFDB 1.40 representation of the active graph without leaving the editor.
- **Snap-to-Grid (ON @ 32px):** Automatically aligns node drop and drag coordinates to the active page's 32px grid while preserving collision checks.

## Canvas Modes and Paged World

Canvas Flow defaults to `canvas_mode: 2` (`paged_world`):

- Fixed world dimensions (`2560x1440`) prevent viewport resizing from shrinking or shifting saved coordinates.
- Pages are laid out as a `2x2` matrix of `1280x720` cells.
- Seam moves between adjacent pages are handled cleanly by the shared `core/lib_bejson_canvas_core.js` store.
- Snap calculations operate relative to the containing page origin so nodes never jump across page boundaries on snap.

## CLI Reference

Use `lib/Canvas_Flow/flow_cli.js` to initialize and validate flow packages headlessly:

```bash
# Initialize a new flow MFDB 1.40 project file
node apps/Canvas_Flow/lib/Canvas_Flow/flow_cli.js init ./my_flow.mfdb140.bejson

# Validate a flow package against Core + Flow validators
node apps/Canvas_Flow/lib/Canvas_Flow/flow_cli.js validate ./my_flow.mfdb140.bejson
```

All CLI operations route through `lib_bejson_Canvas_Flow_core.js` and `lib_bejson_Canvas_Flow_validator.js` with zero raw file bypasses.

## Flow Runtime and Presets

- **Templates (`lib_bejson_Canvas_Flow_templates.js`):** Defines canonical node types, port layouts, and default field values.
- **Presets (`lib_bejson_Canvas_Flow_presets.js`):** Ready-to-load graph topologies for quick prototyping and regression checks.
- **Runtime (`lib_bejson_Canvas_Flow_runtime.js`):** Deterministic traversal engine that tracks execution state, port payloads, and step limits for cyclic graphs.
- **Error Registry (`lib_bejson_Canvas_Flow_errors.js`):** Dedicated error constants for validation, wiring, and runtime faults.

## Data Format and Persistence Contract

Canvas Flow persists strictly to BEJSON 105 / 105a and MFDB 1.40:

- **Envelope:** `Format: "BEJSON"`, `Format_Version: "105a"`, `MFDB_Version: "1.40"`, `Schema_Name: "mfdb140"`, `Records_Type: ["mfdb140"]`.
- **Entity Integrity:** Entity tables use `Format_Version: "105"` with unique UUIDv4 `record_uuid` at `row[0]` and unique `field_uuid` on every field definition.
- **No Backward Support:** Legacy `104` / `104a` / `MFDB-132` (`1.32`) packages are rejected under `strict_import: true`.
- **Field Resolution:** All column lookups use `bejson_core_get_field_map(doc)` with zero hardcoded positional indexes.

## Programmatic Library API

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

## Verification and Test Suites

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

## Known Limitations and Pitfalls

- **Shared root dependency:** Opening `apps/Canvas_Flow/index.html` outside the `Canvas_Suite/` directory breaks relative `../../core/` script paths.
- **Optional Python/Playwright tests:** `dev/test_flow_enhancements.py` and `dev/test_playwright_controls.py` require a local Python Playwright installation and browser binary.
- **No MFDB 1.32 backward support:** Legacy `1.32` flow exports must be re-initialized under MFDB 1.40.
- **Internal legacy helper names:** Some internal adapter calls still reference `importMfdb132` from the underlying `canvas_core` store interface, while strictly validating `MFDB_Version: "1.40"` (`105a`).

---
*Author: Elton Boehnen - License: PolyForm Noncommercial 1.0.0*
