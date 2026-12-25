# Canvas_Diagrammer — CLI Command Plan
- **Domains**: `[global, document, graphics, branding]`
**Target Script:** `lib/Canvas_Diagrammer/diagrammer_cli.js` (Pure Node.js, Vanilla JS, 49-column terminal discipline `DIVIDER_49 = "=".repeat(49)`)
**Chamber State File:** `.canvas_chamber.json` (`active_file`, `selected_shape_id`, `selected_line_id`)
**Persistence Contract:** All BEJSON / MFDB-132 reads, writes, and mutations route through `lib_bejson_Canvas_Diagrammer_validator.js` -> `lib_bejson_Canvas_Diagrammer_core.js` -> `lib_bejson_canvas_core.js` & `lib/core/` (Field Map Cache + atomic write + resilient PID lock).

---

## 1. Chamber & File Lifecycle Commands

| Command | Arguments / Flags | Description |
|---|---|---|
| `New-File` | `<path> [--name <dbName>] [--mode simple\|complex] [--theme dark\|light] [--canvas-mode 0\|1\|2]` | Creates a new diagram BEJSON/MFDB-132 file, validates via Core + Diagrammer validators, and sets `active_file` in `.canvas_chamber.json`. |
| `Select-File` | `<path>` | Validates and loads an existing diagram file into the chamber (`active_file`), clearing stale `selected_shape_id` and `selected_line_id`. |
| `Import-Chunk` | `<chunk132Path> [--out <diagramPath>]` | Validates an `.mfdb132.bejson` single-file package via `Core` + `CanvasCore` (`strictImport`) + `DiagrammerValidator`, unpacks/loads it, and sets `active_file`. |
| `Export-Chunk` | `[--out <chunk132Path>]` | Exports the active chamber diagram as a validated single-file `.mfdb132.bejson` chunk. |
| `Chamber-Status` | *(none)* | Prints current `active_file`, `selected_shape_id`, `selected_line_id`, anchor mode (`simple` \| `complex`), theme, and object/line counts (49-col). |
| `Clear-Selection` | `[--shapes] [--lines]` | Clears `selected_shape_id` and/or `selected_line_id` in `.canvas_chamber.json`. |

---

## 2. Canvas Properties (`Edit > Properties`)

| Command | Arguments / Flags | Description |
|---|---|---|
| `Canvas-Props` | `[--name <dbName>] [--mode simple\|complex] [--theme dark\|light] [--grid on\|off] [--world-w <n>] [--world-h <n>]` | Views or updates general canvas properties on the active diagram file. |

---

## 3. Shape Commands

| Command | Arguments / Flags | Description |
|---|---|---|
| `Select-Shape` | `<shapeId>` | Persistently selects a shape by ID in `.canvas_chamber.json` (`selected_shape_id`). |
| `Shape-Add` | `<square\|circle\|rectangle\|diamond> [--x <cx>] [--y <cy>] [--w <width>] [--h <height>] [--label <text>] [--context <text>] [--color <hex>] [--select]` | Adds a new shape (mapped as an MFDB entity with center `(cx, cy)`). Resolves non-overlap placement via `CanvasCore`. |
| `Shape-Move` | `<x> <y> [--id <shapeId>]` | Moves the target (or selected) shape center to `(x, y)` using `CanvasCore.resolveDragPosition` and updates connected line endpoints. |
| `Shape-Resize` | `<w> <h> [--id <shapeId>]` | Resizes the target (or selected) shape and re-evaluates anchor coordinates. |
| `Shape-Paint` | `<color> [--id <shapeId>]` | Applies `#DE2626` or a valid theme gray shade to the shape and automatically computes the inverted font color. |
| `Shape-Set` | `[--label <text>] [--context <text>] [--color <hex>] [--id <shapeId>]` | Updates `Shape_Label`, `Shape_Context`, or `Shape_Color` on the target (or selected) shape. |
| `Shape-Add-Field` | `<name> <string\|number\|integer\|boolean> <value> [--id <shapeId>]` | Appends a custom constant field to the shape's MFDB entity record. |
| `Shape-Remove-Field` | `<name> [--id <shapeId>]` | Removes a custom field from the shape's MFDB entity record. |
| `Shape-Delete` | `[--id <shapeId>]` | Deletes the target (or selected) shape and cleans up any attached lines. |
| `Shape-List` | *(none)* | Lists all shapes in the active diagram (ID, type, label, `(cx, cy)`, color) in 49-col table format. |
| `Shape-Inspect` | `[--id <shapeId>]` | Prints all properties, anchors (`C` in simple mode; `N, W, S, E` in complex mode), and custom fields of the shape. |

---

## 4. Line & Anchor Commands

### Anchor Addressing Contract
- **Simple Mode (`1` anchor):** `<shapeId>` or `<shapeId>:C` (single center anchor).
- **Complex Mode (`4` addressed anchors):** `<shapeId>:N`, `<shapeId>:W`, `<shapeId>:S`, `<shapeId>:E` (or `<shapeId>` to auto-select closest anchor).
- **Free Coordinate:** `<x>,<y>` (unattached endpoint).

| Command | Arguments / Flags | Description |
|---|---|---|
| `Select-Line` | `<lineId>` | Persistently selects a connector line by ID in `.canvas_chamber.json` (`selected_line_id`). |
| `Line-Connect` | `<srcSpec> <dstSpec> [--flow neutral\|directed\|duplex] [--select]` | Connects two shapes/anchors/coordinates. Validates anchor addresses against the active anchor mode (`simple` vs `complex`). |
| `Line-Move` | `<start\|end> <posOrAnchorSpec> [--id <lineId>]` | Moves the `start` or `end` of the target (or selected) line to a new `(x, y)` position or shape anchor (`<id>[:N\|W\|S\|E\|C]`). |
| `Line-Flow` | `<neutral\|directed\|duplex> [--id <lineId>]` | Toggles the flow direction mode on the target (or selected) line. |
| `Line-Delete` | `[--id <lineId>]` | Deletes the target (or selected) line. |
| `Line-List` | *(none)* | Lists all lines (ID, source spec, target spec, flow mode) in 49-col format. |
| `Line-Inspect` | `[--id <lineId>]` | Prints full line details, resolved endpoint coordinates, and MFDB entity metadata. |

---

## 5. History, Validation & Inspection

| Command | Arguments / Flags | Description |
|---|---|---|
| `Undo` | *(none)* | Reverts the last recorded state snapshot in the active diagram. |
| `Redo` | *(none)* | Re-applies the last undone state snapshot. |
| `Validate` | `[--file <path>]` | Runs Core BEJSON validator, Core MFDB validator, CanvasCore MFDB-132 validator, and `lib_bejson_Canvas_Diagrammer_validator`. |
| `Schema-View` | *(none)* | Outputs the live MFDB-132 / 104a manifest JSON for the active diagram. |
| `Help` | `[--cmd <name>]` | Prints 49-column CLI usage reference. |
