# Canvas_Flow 1.2.0 (PKG 121 -> PKG 122 - 2026-12-08)
- **Domains**: `[global, document, graphics, branding]`
- Added **View -> Take Screenshot** (`data-action="view:screenshot"`) in `index.html`, `js/app_main.js`, and `js/app_canvas.js` (`takeScreenshot()`) rendering connectors, arrows, and flow nodes to a 2x DPR PNG download.
- Verified `js/app_camera.js` `clampPan()` keeps viewport centerpoint locked inside world bounds across all zoom levels.
- Bumped `Package_Version` to `122` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Flow 1.2.0 (PKG 118 -> PKG 119 · 2026-12-07)
- Made the **Pan** (hand) tool option (`selector-pan`) unconditionally available on the lower Selector toolbar in `js/app_tools.js` regardless of `camera.enabled`.
- Added **View -> Show Zoom** (`data-action="view:zoom"`, `#be-check-zoom`) in `index.html` and `js/app_main.js`, toggling compact bottom-right `+` / `-` zoom overlay buttons (`#be-zoom-overlay`, `css/behtml_base.css`) wired to `camera.zoomIn()` / `camera.zoomOut()`.
- Bumped `Package_Version` to `119` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Flow 1.2.0 (PKG 117 -> PKG 118 · 2026-12-07)
- Enabled **Snap to Grid** by default at startup (`store.setSnapToGrid(true)` in `js/app_main.js`), wired `state.snapToGrid` / `setSnapToGrid` / 32px grid snapping in `lib/Canvas_Flow/lib_bejson_Canvas_Flow_core.js`, and added the `View -> Snap to Grid` toggle (`#be-check-snap`) in `index.html`.
- Added empty-canvas swipe/drag panning (`camera.startPan(e)` in `js/app_camera.js`, triggered when swiping/dragging on empty canvas space in `js/app_canvas.js`).
- Bumped `Package_Version` to `118` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Flow 1.2.0 (PKG 116 -> PKG 117 · 2026-12-07)
- Synced `lib/Canvas/lib_bejson_canvas_core.js` from `libraries_105/Lib_JS/Canvas/` (`1.1.0` -> `1.2.0`, SHA-256 `c9a1b536a936`, Snap-to-Grid support, default OFF).
- Synced all 12 `lib/Core/lib_bejson_Core_*.js` modules from `libraries_105/Lib_JS/Core/` and `lib/Canvas_Flow/lib_bejson_Canvas_Flow_errors.js` (`Release_Version: 311`) from `libraries_105/Lib_JS/Canvas_Flow/`.
- Updated `lib/Canvas/tests/test_canvas_core.js` VERSION assertion to `1.2.0` and bumped `Package_Version` to `117` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Flow 1.1.0 (PKG 115 -> PKG 116 · 2026-11-29)
- Fix: resolved pointer/control fighting in `js/app_camera.js`, `js/app_canvas.js`, and `js/app_tools.js`. Added `window` `pointerup`/`pointercancel`/`blur` cleanup and mouse pointer deduplication in `app_camera.js` so stale pointers from modal/off-stage releases can no longer trigger phantom pinch-zoom on single-pointer pan or block node selection/drag. Checked `.be-anchor-hit` taps before `camera.handlePointerDown` in `app_canvas.js`, and prevented `Selector` main tool from toggling off to `null` in `app_tools.js` (clicking `Selector` while in `Pan` switches back to `selector-primary`).
- Added Playwright E2E controls test suite `dev/test_playwright_controls.py` verifying pan without zoom, tool switching, and node selection/dragging after modal interactions.
- Bumped `Package_Version` to `116` in `bejson_project.json` with new `Versioned_UUID`.

# Canvas_Flow 1.1.0 (PKG 114 -> PKG 115 · 2026-11-26)
- Rename: project, local folder, GitHub repo, and metadata renamed from BEJSON_Flow to Canvas_Flow (bejson_project.json, AGENTS.md, README.md, INSTRUCTIONS.md, .nomedia, dev docs). Earlier entries keep the original name. No library or application code changed.

# BEJSON_Flow 1.1.0 (PKG 113 -> PKG 114 · 2026-11-23)
- Fix: grid/border canvas rendered at dpr x size on high-DPI screens (missing CSS width/height), making page borders and labels huge. Page border now 1px, 70% red; label 10px.

# BEJSON_Flow 1.1.0 (PKG 112 -> PKG 113 · 2026-11-23)
- Flow app now defaults to canvas mode 2 (`DEFAULT_CANVAS_MODE` in `js/app_main.js`; override `?canvas_mode=0|1|2`). Core and libraries still default to mode 0.
- New `js/app_camera.js`: render-only pan/zoom camera (world coords unchanged), pinch / ctrl+wheel zoom, wheel/middle-button pan, LOD ghost labels.
- Selector row-2 toolbar (modes >= 1): Pan, Zoom -, Zoom +, Fit All, 100%, page jumps X1Y1/X2Y1/X1Y2/X2Y2.
- Rulers/grid/HUD redrawn in world coordinates with page borders and labels; pointer math and anchor radii camera-aware.
- Verified: 0 console errors in modes 2 and 0 (Chromium); all Canvas/Flow suites pass. Pre-existing: `lib/Core/tests/test_validator_105.js` needs a missing Python module (Core untouched).

# BEJSON_Flow 1.1.0 (PKG 111 -> PKG 112 · 2026-11-23)
- Added `INSTRUCTIONS.md` (apply, verify, canvas_mode usage, remaining work). No code changes.

# BEJSON_Flow 1.1.0 (PKG 110 -> PKG 111 · 2026-11-23)
- lib_bejson_canvas_core.js 1.0.1 -> 1.1.0: added `canvasMode` gate (0 legacy | 1 scaled world | 2 paged 2x2), world/viewport split,
  rectangle-aware collision, per-page 8-lane/Ry=32 quantization, `pageOf/pageLocal/pageBounds`, append-only `canvas_meta` fields
  (`canvas_mode, world_width, world_height, page_cols, page_rows`, mode >= 1 only), `strictImport` SHA-256 verification,
  import re-clamp, manifest 1.32 alignment. Mode 0 export is structurally identical to 1.0.1 (golden test).
- Canvas_Flow: `createFlowStore({canvasMode,...})`, single stage source in modes >= 1, mode 2 Start/End in page (0,0),
  `Canvas_Mode/World_Width/World_Height` export keys (mode >= 1 only), `flow_cli init --canvas-mode N`.
- Tests: fixed stale `test_canvas_core.js`; added `test_canvas_mode0_golden.js`, `test_canvas_modes.js`, `test_canvas_flow_modes.js`.
- Removed stale duplicate `lib/lib_bejson_canvas_core.js`; rewrote `dev/canvas_core_bugs.md`; recorded exemption in both AGENTS.md.
- Not yet built: UI camera (zoom/pan), ghost-label overlay, page navigator/overview (plan phases 3-4).

# BEJSON_Flow 1.1.0 (PKG 109 -> PKG 110 · 2026-11-22)
- Redirection Gate Side Anchor & Branch Node Insertion:
  - Added interactive side anchor stub (`getRedirectSideAnchors()`, `.be-connector-line--redirect-stub`, and `.be-anchor-dot--redirect-branch`) extending from Redirection Gate nodes to represent an alternate branch that "goes nowhere until you add a node".
  - Implemented `insertNodeOnRedirectBranch(redirectNodeId, options)` and `openInsertNodePanelForBranch(redirectNodeId)` enabling direct insertion of branch components that wire the alternate branch connector and clear the dangling stub upon addition.
- Full-Screen True High-Contrast Node Properties Overlay:
  - Relocated `#be-panel-node-props` to a top-level body element (`z-index: 10000`, `position: fixed`, `inset: 0`) to achieve an uncompromising viewport-wide full-screen overlay covering menubars, toolbars, and workspace.
  - Engineered stark black-and-white high-contrast visual hierarchy: solid jet black (`#000000`) background, crisp white headings, labels, and borders (`#FFFFFF`), with white input boxes and white buttons with black font that dynamically switch to vivid red (`#DE2626`) background with white text when selected/focused/active.
  - Added default null/placeholder option (`<option value="" selected disabled>-- Select Pre-Made Field --</option>`) to the premade field combo dropdown with validation feedback.
  - Added visual confirmation feedback on the "Add Preset" button (`Added ✓` state) and contextual banner message (`✓ Added preset field '[name]' to node [...]`).
  - Added keyboard `Escape` handler to gracefully dismiss full-screen overlays.

# BEJSON_Flow 1.1.0 (PKG 108 -> PKG 109 · 2026-11-22)
- Captured 5 live Playwright screenshots and downscaled to 420p (`420x262`) in `images/` (`01_startup_gate.png`, `02_insert_component_modal.png`, `03_flow_canvas_loopback.png`, `04_fullscreen_node_properties.png`, `05_flow_transport_and_schema.png`).
- Authored 605-line technical `README.md` with embedded 420p visual figures, Mermaid architecture diagram, spatial mathematics, BEJSON 104a / Sanitized Node Options Schemas, JS API reference, and `flow_cli.js` command matrix (passed `readme_auditor.py` with zero violations).

# BEJSON_Flow 1.1.0 (PKG 107 -> PKG 108 · 2026-11-22)
- Hostile Audit & Resilience Hardening:
  - Added prototype-pollution and reserved-key guards (`FORBIDDEN_FIELD_NAMES`, `Object.create(null)`, and underscore-prefix rejection) in `lib_bejson_Canvas_Flow_presets.js`.
  - Replaced manual `Fields.forEach` indexing in `parseNodeOptionsSchema` with `Core.bejson_core_get_field_map` $O(1)$ field-map resolution.
  - Hardened `importBejson` in `lib_bejson_Canvas_Flow_core.js` to validate payload structure before mutating state (preventing corrupt imports from wiping active sessions), synchronize the backing `CanvasCore` store for MTV collision resolution, and support legacy `MFDB_132_Package` imports.
  - Hardened `deleteNode` to prevent self-loops and duplicate bridging edges and to safely reassign `loopbackTargetId` references if a loopback target node is deleted.
  - Added store subscription guard in `lib_bejson_Canvas_Flow_runtime.js` (v1.1.0) to automatically stop active execution timers when `file:new`, `file:import`, or active-node deletion occurs mid-run.
  - Optimized `js/app_canvas.js` to record undo snapshots only when a drag actually crosses the `6px` movement threshold rather than on every click/selection, and reset file input values in `js/app_panels.js`.

# BEJSON_Flow 1.1.0 (PKG 106 -> PKG 107 · 2026-11-22)
- Upgraded `#be-panel-node-props` (Node Properties Editor) to a full-screen overlay (`100vw x 100vh`) with high-contrast Tri-Color styling: white inputs/selects/textareas/buttons with black text by default, switching to `#DE2626` red background with `#FFFFFF` white text when selected/focused/active.
- Added Sanitized Node Options Schema export & import (`exportNodeOptionsSchema`, `importNodeOptionsSchema`, `parseNodeOptionsSchema`, and `flow_cli.js` subcommands `export-node-options` / `import-node-options`) exporting structural field definitions (`field_category`, `field_name`, `field_type`, `field_role`) with zero personal identifiers, zero UUIDs, zero session specifics, and zero instance values.

# BEJSON_Flow 1.0.0 -> 1.1.0 (PKG 106 · 2026-11-22)
- Added `lib/Canvas_Flow/lib_bejson_Canvas_Flow_presets.js` with shape-specific preset field catalogs (`start`, `end`, `shape`, `redirect`, `variable`, `loopback`), custom constant field type coercion/validation (`string`, `number`, `integer`, `boolean`), and end-node stop condition evaluation (`always`, `time_running`, `variable_equals`, `variable_gte`).
- Added `lib/Canvas_Flow/lib_bejson_Canvas_Flow_runtime.js` for asynchronous step-by-step flow execution (`Play`, `Pause`, `Resume`, `Stop`) with live `time_running` tracking and active node/connector highlighting.
- Added `loopback` node shape (`NODE_TYPE_LOOPBACK`) with multi-anchor backward return routing (`3` interactive anchor points along the U-loop return path so intermediate nodes can be inserted inside the loop).
- Added 450ms long-press gesture on canvas nodes to select and open the Node Specific Properties overlay panel (`#be-panel-node-props`) for configuring preset fields, custom constant fields, and end-node stop conditions.
- Added `Flow` option to the main toolbar with `Play`, `Pause`, `Resume`, `Stop` transport buttons and live status telemetry.
- Added `lib/Canvas_Flow/flow_cli.js` (49-column terminal discipline) for CLI flow creation, mutation, validation, and simulation.

# lib_bejson_canvas_core.js 1.0.0 -> 1.0.1 (2026-11-22)
- CC-01 addObject: default size 64 when missing/invalid (no NaN)
- CC-02 getFieldMap: non-enumerable doc._field_map_cache, Fields-identity invalidation
- CC-03 createCanvasStore({validator:{mfdb,bejson}}) injection; warning when no validator present
- CC-04 child entities Format_Version 104a
- CC-05 dim_width/dim_height from obj.width/height (fallback size); import restores them
- CC-06 nextId = max(meta next_id, maxShapeId+1); bad ids use separate fallback counter
