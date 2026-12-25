# Canvas_Paint 1.0.0 (PKG 1 -> PKG 6 · 2026-12-17)
- Built BEJSON 104 / MFDB-132 pixel-as-record raster paint engine (`lib/Canvas_Paint/`) and 49-column Loaded-Chamber CLI (`paint_cli.js`) on top of an untouched, byte-identical `Canvas_Core_Framework` (`lib/lib_bejson_canvas_core.js` v1.2.0 + `lib/core/`).
- Added multi-frame animation engine (`lib_bejson_Canvas_Paint_anim.js`), zero-dep pure-JS GIF89a encoder (`lib_bejson_Canvas_Paint_gif.js`), `Lib_JS/Graphics` 105a bridge (`lib_bejson_Canvas_Paint_graphics_bridge.js` — 105a Timeline/Frames, SMIL SVG, Sprite Stage HTML), and 49-column animation CLI (`anim_cli.js`).
- Added offline BECSS Policy 8.1 Browser Studio (`index.html`, `css/canvas_paint.css`, `js/paint_ui.js`) with all 11 tools, 0-9 Color Chamber, live BEJSON schema inspector, animation timeline, schema-only import, and 7 offline exports.
- Completed 3-pass Red Team + Final Deep Inspection audits (28 total findings remediated), removed inherited dead files (`js/app_*.js`, broken `tests/test_canvas_cli.js`), and verified all 7 test suites + `Lib_JS/Graphics` 105a barrier + Core byte-immutability.

# Canvas_Core_Framework 1.2.0 (PKG 106 -> PKG 107 - 2026-12-08)
- Locked viewport centerpoint inside actual canvas bounds in `js/app_canvas.js` (`clampPan()` in `applyPan()`, plus `resize` hook in `js/app_main.js`) so panning cannot leave the canvas.
- Added **View -> Take Screenshot** (`data-action="view:screenshot"`) in `index.html`, `js/app_main.js`, and `js/app_canvas.js` (`takeScreenshot()`) exporting the current canvas view to a 2x DPR PNG download.
- Bumped `Package_Version` to `107` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Core_Framework 1.2.0 (PKG 103 -> PKG 104 · 2026-12-07)
- Added an always-available **Pan** (hand) tool option (`selector-pan`) on the lower Selector toolbar in `js/app_tools.js` and `js/app_canvas.js`.
- Added **View -> Show Zoom** (`data-action="view:zoom"`, `#be-check-zoom`) in `index.html` and `js/app_main.js`, toggling compact bottom-right `+` / `-` zoom overlay buttons (`#be-zoom-overlay`, `css/behtml_base.css`) wired to centered canvas zoom (`zoomIn`/`zoomOut` in `js/app_canvas.js`).
- Bumped `Package_Version` to `104` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Core_Framework 1.2.0 (PKG 102 -> PKG 103 · 2026-12-07)
- Enabled **Snap to Grid** by default at startup (`store.setSnapToGrid(true)` in `js/app_main.js`) and added the `View -> Snap to Grid` toggle (`#be-check-snap`) in `index.html`.
- Added empty-canvas swipe/drag viewport panning in `js/app_canvas.js` and pan-aware X/Y rulers & grid rendering in `js/app_rulers.js` (world coordinates unchanged; pan resets on `file:new`/`file:import`).
- Bumped `Package_Version` to `103` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Core_Framework 1.2.0 (PKG 101 -> PKG 102 · 2026-12-07)
- Synced `lib/lib_bejson_canvas_core.js` from `libraries_105/Lib_JS/Canvas/` (`1.1.0` -> `1.2.0`, SHA-256 `c9a1b536a936`, Snap-to-Grid support, default OFF).
- Synced all 12 `lib/core/lib_bejson_Core_*.js` modules from `libraries_105/Lib_JS/Core/` (2026-12-06 canonical release).
- Updated `tests/test_canvas_core.js` VERSION assertion to `1.2.0` and bumped `Package_Version` to `102` in `bejson_project.json` with a new `Versioned_UUID`.

# Canvas_Core_Framework 1.1.0 (PKG 100 -> PKG 101 · 2026-11-23)
- `lib/lib_bejson_canvas_core.js` 1.0.0 -> 1.1.0 (includes the 1.0.1 fixes: safe default size, field-map cache, injectable validators,
  104a child entities, width/height export, stage-size restore, nextId ordering) plus the `canvasMode` gate
  (0 legacy default | 1 scaled world | 2 paged 2x2), rectangle-aware collision, per-page lanes, `strictImport`, `pageOf/pageLocal/pageBounds`.
- Behaviour change in mode 0 vs the previous 1.0.0 file: exported child entities are now `Format_Version: "104a"` (was "104").
- Added `tests/` (mode 0 golden parity, canvas_mode tests). Recorded owner-scoped exemption in `AGENTS.md` §7. The app still runs in mode 0.
