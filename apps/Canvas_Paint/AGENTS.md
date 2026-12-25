# Canvas_Paint — Governance & Architecture Rules

**Description:** Standing operational rules, shared `Canvas_Suite/core/` immutability law, BEJSON 105 / MFDB-140 pixel-matrix schema contract, and CLI/UI separation for `Canvas_Paint`.

## 1. Single Shared Root Core Law
- `Canvas_Paint` MUST reference the single shared root `../../core/` (`core/bejson_core_bundle.js`, `core/lib_bejson_canvas_core.js`, `core/canvas_core_launcher.js`, `core/bejson/*`).
- **NEVER** copy `lib_bejson_canvas_core.js` or `lib_bejson_Core_*.js` into `apps/Canvas_Paint/`.
- **NEVER** modify `Canvas_Suite/core/`.

## 2. Pixel-as-Record BEJSON 105 / MFDB-140 Schema Contract
- Every image or animation is stored as an `MFDB-140` package (`.mfdb140.bejson` / `.anim.mfdb140.bejson`) with manifest `105a.mfdb.bejson`.
- Pixel entities (`data/paint_pixels.bejson`, `data/frame_NNN.bejson`) use `Format_Version: "105"` with UUIDv4 `field_uuid`s on `Fields` (`x_0..x_{width-1}`, `type: "integer"`) and UUIDv4 `record_uuid` at `row[0]` (`row[x + 1]` = pixel integer `0..9`).
- **Strict 105-Only Policy:** Legacy BEJSON `104`/`104a` and `104a.mfdb.bejson` / `MFDB-132` packages are rejected.
- **Schema-Only Import Policy:** Import BEJSON 105 / MFDB-140 schemas only (no raster image import). Export to MFDB-140, Frame 105 schema, PNG, GIF89a, `Lib_JS/Graphics` 105a, SMIL SVG, or Sprite Stage HTML.
