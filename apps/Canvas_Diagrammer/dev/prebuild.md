# Canvas_Diagrammer — Prebuild Report
- **Domains**: `[global, document, graphics, branding]`
**Date:** 2026-11-27
**Repository:** `/storage/emulated/0/Admin/Dev/Repos/Canvas_Diagrammer`

---

## 1. Ground-Truth Baseline (Observed on Disk)
- **Forked Foundation:** `Canvas_Diagrammer/lib/` is byte-for-byte identical to `Canvas_Core_Framework/lib/` (`12` Core JS modules in `lib/core/` + `lib/lib_bejson_canvas_core.js` v1.1.0).
- **App Files:** `index.html`, `css/`, `js/`, `tests/`, and `bejson_project.json` are currently unmodified copies of `Canvas_Core_Framework` (note: `bejson_project.json` still lists `Project_Name: "Canvas_Core_Framework"` and `Package_Version: "101"`).
- **Existing Artifacts:** `images/` contains 9 reference PNGs (`01_startup_gate.png` through `08_auto_reanchor_closest_anchors.png`, `library_architecture_diagram.png`) and `.canvas_chamber.json` exists at the repo root (`active_file`, `selected_shape_id`, `selected_line_id`).
- **Extension Family Status:** `lib/Canvas_Diagrammer/` does not exist yet; `dev/` did not exist prior to this report.

---

## 2. Ecosystem & Architecture Findings (Steps 1–3)
1. **Family Import & Validator Pattern (`libraries_105`):**
   - Domain families (`Canvas_Flow`, `Gaming_Editors`, `Graphics`, `Standardized_Entities`) import `lib_bejson_Core_bejson_core`, `lib_bejson_Core_bejson_validator`, and `lib_bejson_Core_mfdb_validator` directly (CommonJS `require` with `window.*` browser fallbacks).
   - Family validators delegate base BEJSON/MFDB checks to Core and use `bejson_core_get_field_map` (Field Map Cache) before running domain-specific structural validation.
2. **Canvas Core Integration (`Canvas_Core_Framework`):**
   - `lib_bejson_canvas_core.js` delegates field map indexing to `window.BEJSON.bejson_core_get_field_map` when loaded in browser, and accepts `{ validator: { mfdb, bejson }, canvasMode, strictImport }` in `createCanvasStore(...)` for Node/CLI validation.
3. **Extension Pattern (`Canvas_Flow`):**
   - `lib/Core/` and `lib/Canvas/` remain strictly immutable.
   - `Canvas_Flow` isolates its domain logic in `lib/Canvas_Flow/` (`schemas`, `validator`, `core`, `cli`) and composes `CanvasCore.createCanvasStore(...)` as a backing spatial/MTV collision engine. Any Core defects are logged at app level in `dev/canvas_core_bugs.md` rather than patching `lib/Canvas/`.

---

## 3. Ambiguities, Contradictions & Items Requiring Confirmation

1. **Missing `Template:` Reference (`AGENTS.md` line 40):**
   - The `Template:` line is blank.
   - *Assumption:* Use the forked `Canvas_Core_Framework` / `Canvas_Flow` BEHTML 3-row (`Ry=32px`) workspace shell (`index.html`, `css/behtml_base.css`, `css/behtml_panels.css`) as the UI base.
2. **Theme & Paint Font-Inversion Wording (`AGENTS.md` line 62 vs line 109):**
   - Line 109 states: *"dark theme would use red and shades of light grey with black font and light theme using red and shades of dark grey ... nodes with white font."*
   - *Clarification needed:* Confirm exact palette pairing for `#DE2626` red nodes in both themes (white font on `#DE2626` in both themes, vs black font in dark theme).
3. **Layer Z-Axis Step (`AGENTS.md` lines 75–86):**
   - `AGENTS.md` notes BEHTML increments Z-axis by `32px`, and states Layer 1 *"may or may not be at 32px, depending on the editor"*.
   - *Plan:* Define `Z_LAYERS` in a dedicated constants file (`js/app_layers.js` / `lib_bejson_Canvas_Diagrammer_schemas.js`) with explicit values for Layers 0–6 (`0, 32, 64, 96, 128, 160, 192` or `0..6` — confirm preferred step).
4. **Simple vs. Complex Anchor Mode Switching:**
   - User confirmed: **Simple mode = `1` anchor** (center); **Complex mode = `4` addressed anchors (`N`, `W`, `S`, `E`)**.
   - *Clarification needed:* When switching an existing diagram between Simple and Complex modes, should attached lines auto-remap (`N/W/S/E <-> C` or closest anchor) or should anchor mode be locked per diagram at creation?
5. **Line Flow States:**
   - `AGENTS.md` line 63 specifies `neutral` vs `directional` flow toggle, while `images/04_complex_mode_all_4_shapes_paint_and_duplex_lines.png` references `duplex` lines.
   - *Plan:* Support `neutral`, `directed`, and `duplex` in the schema/CLI/UI unless `duplex` should be omitted.
6. **PID Concurrency Lock in Node.js (`AGENTS.md` line 32):**
   - `AGENTS.md` requires *"Ressilliant PID concurrency prevention"* and writing BEJSON files via `lib_bejson_core`. `Lib_JS/Core/` does not ship a Node PID-lock helper (unlike `Lib_PY`), so `lib_bejson_Canvas_Diagrammer_core.js` / `diagrammer_cli.js` will wrap atomic file writes with a stale-PID-checked `.lock` file guard unless an external JS lock module is designated.
7. **Project Metadata (`bejson_project.json`):**
   - Currently still identifies as `Canvas_Core_Framework` (`PKG 101`). Will update to `Canvas_Diagrammer` (`PKG 100` or `102`) once implementation begins.
