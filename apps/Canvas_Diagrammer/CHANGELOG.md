# Canvas_Diagrammer Changelog
- **Domains**: `[global, document, graphics, branding]`

All notable changes to the Canvas_Diagrammer project will be documented in this file.

The format is based on Keep a Changelog, and this project adheres to PolyForm Noncommercial License 1.0.0.

## [1.0.3-PKG113] - 2026-12-08
- Locked viewport centerpoint inside actual canvas bounds in `js/app_canvas.js` (`clampPan()` in `applyPan()`, plus `resize` hook in `js/app_main.js`) so panning cannot leave the canvas.
- Added **View -> Take Screenshot** (`data-action="view:screenshot"`) in `index.html`, `js/app_main.js`, and `js/app_canvas.js` (`takeScreenshot()`) rendering theme background, optional grid, connector lines/arrows, and wrapped shapes to a 2x DPR PNG.
- Added Diagrammer-only CLI HTML component renderer (`lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_renderer.js`, `lib/Canvas_Diagrammer/diagrammer_render_cli.js`, and `Render-Html` in `diagrammer_cli.js`) converting validated MFDB-132 schemas into self-contained single-file 3-tab HTML components, plus `tests/test_diagrammer_renderer.js`.
- Bumped `Package_Version` to `113` in `bejson_project.json` with a new `Versioned_UUID`.

## [1.0.3-PKG110] - 2026-12-07
- Added an always-available **Pan** (hand) tool option (`selector-pan`) on the lower Selector toolbar in `js/app_tools.js` and `js/app_canvas.js`.
- Added **View -> Show Zoom** (`data-action="view:zoom"`, `#be-check-zoom`) in `index.html` and `js/app_main.js`, toggling compact bottom-right `+` / `-` zoom overlay buttons (`#be-zoom-overlay`, `css/behtml_base.css`) wired to centered canvas zoom (`zoomIn`/`zoomOut` in `js/app_canvas.js`).
- Bumped `Package_Version` to `110` in `bejson_project.json` with a new `Versioned_UUID`.

## [1.0.3-PKG109] - 2026-12-07
- Enabled **Snap to Grid** by default at startup (`store.setSnapToGrid(true)` in `js/app_main.js`; library default remains `false` for unit test parity).
- Added empty-canvas swipe/drag viewport panning in `js/app_canvas.js` (translating object and connector layers + selection toolbar) and pan-aware X/Y rulers & grid in `js/app_rulers.js` (world coordinates unchanged; pan resets on `diagram:new`/`diagram:import`).
- Bumped `Package_Version` to `109` in `bejson_project.json` with a new `Versioned_UUID`.

## [1.0.3-PKG108] - 2026-12-07
- Synced `lib/core/lib_bejson_Core_bejson_errors.js` (SF/legacy DB isolation error codes `86-89`) and `lib/core/lib_bejson_Core_bejson_validator.js` from `libraries_105/Lib_JS/Core/` (`lib/lib_bejson_canvas_core.js` v1.2.0 already matched canonical `c9a1b536a936`).
- Bumped `Package_Version` to `108` in `bejson_project.json` with a new `Versioned_UUID`.

## [1.0.3-PKG107] - 2026-11-30
- Added **View → Snap to Grid** (`data-action="view:snap"`, `#be-check-snap` ON indicator; default OFF). Snapping quantizes a shape centre to a 32px square grid (`BEHTML_RY`) on placement and drag; the grid origin is world `(0,0)`, so snap lines coincide with the visible Ry=32 row lines. Collision resolution runs after snapping, so shapes never overlap because of the grid.
- `lib/lib_bejson_canvas_core.js` 1.1.0 -> 1.2.0 (identical to the copy in Canvas_Flow `lib/Canvas/`): new pure helper `snapToGrid(cx, cy, cfg)` and `DEFAULT_SNAP_SIZE`; store `state.snapToGrid` / `state.snapSize`, `setSnapToGrid(flag)`, `snapPoint(cx, cy)`; `addObject` / `moveObject` snap before collision. Mode 2 snaps relative to the containing page origin and stays inside the page. Snap is a view preference and is never exported, so MFDB-132 bytes and the mode 0 golden baseline are unchanged.
- `lib_bejson_Canvas_Diagrammer_core.js`: `state.snapToGrid`, `setSnapToGrid(flag)` (emits `view:snap`); `addShape` and `moveShape` snap through `CanvasCore.snapToGrid` before `resolveDropPosition` / `resolveDragPosition`.
- Added `tests/test_canvas_snap.js`; `tests/test_canvas_core.js` now asserts core `VERSION` 1.2.0.
- Bumped `Project_Version` to `1.0.3` and `Package_Version` to `107` in `bejson_project.json` with new `Versioned_UUID`.

## [1.0.2-PKG106] - 2026-11-29
- Fixed startup `Create New` failure (`TypeError: Assignment to constant variable.`): changed `const backingStore` to `let backingStore` in `lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_core.js` so `createNewDiagram()` and `importMfdb132()` can reinitialize `backingStore` for the selected `canvasMode`.
- Added Playwright E2E UI test suite `tests/test_playwright_ui.py` covering startup gate `Create New`, shape placement, selector drag, MFDB-132 export, and MFDB-132 file import.
- Bumped `Package_Version` to `106` in `bejson_project.json` with new `Versioned_UUID`.

## [1.0.2-PKG105] - 2026-11-28
- Fixed object moving on canvas: anchor dots (`.be-anchor-dot`) are now rendered only when the Line tool is active (`state.activeToolId === 'line'`) instead of overlaying selected shapes in Selector mode and intercepting `pointerdown` at the shape center; selection class updates run in-place during `pointerdown` without destroying the active `.be-shape` DOM target mid-gesture.
- Improved Line tool interaction: selecting the Line tool displays 22px anchor dots on all shapes (`C` in Simple mode, `N/W/S/E` in Complex mode); clicking Anchor 1 highlights it active (`.be-anchor-dot--active`) and clicking Anchor 2 connects the line while keeping anchors visible for subsequent connections.
- Promoted connector lines to first-class canvas objects (`entityName: 'line_NNN'`, `objectType: 'line'`, `type: 'line'`, `label`, midpoint `cx`/`cy`, SVG `.be-connector-hit` 16px touch target + `.be-line-midpoint` handle) and added `store.buildLiveEntitiesSchema()` so the Live BEJSON Schema `Entities` tab renders a valid BEJSON 104a `DiagramObjectEntities` table covering both shape and line entities.
- Raised `.be-overlay-panel` z-index to `155` above `.be-object-layer` (`128`) and set `.be-connector-layer` `pointer-events: none` with stroke-level hit events.
- Bumped `Project_Version` to `1.0.2` and `Package_Version` to `105` in `bejson_project.json` with new `Versioned_UUID`.

## [1.0.1-PKG104] - 2026-11-27
- Hardened `lib_bejson_Canvas_Diagrammer_validator.js` and `lib_bejson_Canvas_Diagrammer_core.js` with duplicate line ID detection, finite/positive geometry validation, prototype-pollution guards (`__proto__`/`constructor`/`prototype`), safe JSON import parsing, ID collision prevention, and sanitized `setDbName`.
- Eliminated `innerHTML` XSS sinks across `js/app_panels.js` and `js/app_tools.js` using safe DOM APIs.
- Fixed UI bugs: `.be-menubar` z-index stacking context, dark-theme 8-lane grid contrast, `SQ: NaNxNaN` HUD readout, unhandled `connectLine`/`setLineFlow`/`paintShape` UI exceptions, and drag undo-snapshot pollution.
- Optimized drag performance with O(connected) SVG endpoint updates and 150ms debounced schema SHA-256 serialization.
- Added persistent `Undo`, `Redo`, and `Auto-Reanchor` commands and strict 49-column help formatting to `diagrammer_cli.js`, and synced `README.md` CLI and schema tables with implementation.
- Bumped `Project_Version` to `1.0.1` and `Package_Version` to `104` in `bejson_project.json` with new `Versioned_UUID`.

## [1.0.0-PKG103] - 2026-11-28
- Cleaned repository of legacy framework artifacts, obsolete tests, and scratch files.
- Resized all UI screenshot assets in `images/` to the 420p aspect-ratio standard.
- Authored comprehensive, zero-filler `README.md` passing hostile audit verification.
- Bumped `Package_Version` to 103 in `bejson_project.json` with minting of new `Versioned_UUID`.
- Initialized dedicated standalone git repository for `Canvas_Diagrammer`.

## [1.0.0-PKG102] - 2026-11-28
- Built `lib/Canvas_Diagrammer/` extension family (`schemas`, `validator`, `core`, `diagrammer_cli.js`) on top of immutable `lib/core/` and `lib/lib_bejson_canvas_core.js`.
- Enforced immutable diagram anchor mode at creation: Simple (`1` center anchor `C`) or Complex (`4` addressed anchors `N`, `W`, `S`, `E`), theme-aware gray/`#DE2626` paint with automatic font inversion, and `neutral`/`directed`/`duplex` connector lines.
- Wired Vanilla JS UI (`index.html`, `css/behtml_panels.css`, `js/app_tools.js`, `js/app_canvas.js`, `js/app_panels.js`, `js/app_main.js`) with Layers 0–6, Selection Toolbar, Canvas Properties dialog, Line dialog, and Layer 6 Shape Properties panel.
- Built loaded-chamber Node.js CLI `diagrammer_cli.js` with full command suite (`chamber`, `create-diagram`, `select-file`, `add-shape`, `select-shape`, `move-shape`, `delete-shape`, `list-shapes`, `connect-line`, `select-line`, `set-line-flow`, `delete-line`, `list-lines`, `auto-reanchor`, `set-shape-prop`, `get-shape-prop`, `paint-shape`, `export-chunk`, `validate`).
- Added `tests/test_canvas_diagrammer.js` and verified Core + Diagrammer test suites.
