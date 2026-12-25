# Canvas Diagrammer
- **Domains**: `[global, document, graphics, branding]`

Pure Vanilla JavaScript technical diagramming environment and loaded-chamber Node.js CLI built on the immutable Canvas Core Framework.

![System Architecture Overview](images/library_architecture_diagram.png)  
*_Figure 1: Canvas Diagrammer Architecture & Foundation Hierarchy_*

---

## Table of Contents

- [Overview & Design Principles](#overview--design-principles)
- [Prerequisites & Setup](#prerequisites--setup)
- [Installation & Quick Start](#installation--quick-start)
- [Core Features & Visual Interface Tour](#core-features--visual-interface-tour)
- [System Architecture & Z-Layers](#system-architecture--z-layers)
- [Anchor Modes & Connection Mechanics](#anchor-modes--connection-mechanics)
- [Loaded-Chamber CLI Reference](#loaded-chamber-cli-reference)
- [Technical Specifications & Schemas](#technical-specifications--schemas)
- [Testing & Verification](#testing--verification)
- [Attribution & License](#attribution--license)

---

## Overview & Design Principles

Canvas Diagrammer is a high-performance spatial diagramming suite operating in full parity across two runtimes: an interactive zero-framework browser application and a headless loaded-chamber command-line interface. Built upon the immutable `Canvas Core Framework` baseline, all diagram components—shapes, connector lines, canvas metadata, and custom entity attributes—are persisted as first-class relational entities within dense BEJSON 104/104a Multi-File Databases (`MFDB-132`).

### Key Design Tenets:
- **Zero Runtime Dependencies**: The browser UI executes entirely on modern vanilla ECMAScript without frontend frameworks, bundlers, or CSS preprocessors.
- **Immutable Foundation Layer**: Core spatial calculations, minimum translation vector (MTV) collision geometry, and base BEJSON serialization are delegated directly to frozen foundation libraries (`lib/lib_bejson_canvas_core.js` and `lib/core/`).
- **Tri-Color Visual Discipline**: Strict adherence to Pure White (`#FFFFFF`), True Black (`#000000`), and Signal Red (`#DE2626`), complemented by neutral grays with automatic font contrast inversion.
- **Ry=32px Vertical Rhythm**: Toolbars, dialog windows, menus, and layer elevations align to deterministic 32px increments.
- **Single-File MFDB-132 Chunk Portability**: Entire multi-table diagram databases export into atomic `.mfdb132.bejson` packages with embedded SHA-256 integrity verification.

---

## Prerequisites & Setup

### Environment Requirements
- **Web Browser**: Any modern evergreen browser (Chromium, Firefox, Safari) with ES6 module support.
- **Node.js**: Node.js 16.0.0 or higher (for the headless CLI and automated test suite).
- **Static HTTP Server**: Any standard local static web server (such as Python `http.server`, Node `http-server`, or Termux local servers).

---

## Installation & Quick Start

### 1. Launching the Web Application
Serve the repository root via any static web server and open the interface in your browser:

```bash
# Using Python standard library
python3 -m http.server 8080

# Using Node.js
npx serve -l 8080 .
```

Navigate to `http://localhost:8080/index.html` in your web browser.

![Startup Gate Modal](images/01_startup_gate.png)  
*_Figure 2: Mandatory Startup Gate — Mode and Theme Selection_*

### 2. Startup Gate Workflow
Upon launch, Canvas Diagrammer requires explicit session initialization:
1. **Create New Diagram**: Choose an initial Diagram Name, select an immutable Anchor Mode (**Simple** or **Complex**), and designate the Canvas Theme (**Dark** or **Light**).
2. **Import 132 Diagram Chunk**: Alternatively, load an existing `.mfdb132.bejson` diagram package directly from disk.

---

## Core Features & Visual Interface Tour

### Top Menu Bar & Contextual Toolbars
The top system row provides standard desktop-grade menu bars (`File`, `Edit`, `View`, `Tools`, `Apps`) alongside live session indicators. **View → Snap to Grid** snaps placed and dragged shapes to the 32px grid (default off). Directly beneath the menu bar, dual scrollable toolbars offer instant access to drawing primitives, selection controls, paint palettes, and line flow modifiers.

![Tools Dropdown & Workspace Toolbars](images/02_tools_dropdown_open.png)  
*_Figure 3: Dual Workspace Toolbars and Contextual Tools Menu_*

### Geometric Shape Primitives
Canvas Diagrammer supports four primary spatial shape primitives:
- **Square** (`64x64px` default)
- **Circle** (`64x64px` diameter)
- **Rectangle** (`128x64px` default)
- **Diamond** (`80x80px` default)

All shapes feature 3-line by 12-character label text auto-wrapping (`max 36 chars`), persistent spatial positions, and configurable stroke and fill colors.

![Simple Mode 1 Center Anchor](images/03_simple_mode_1_center_anchor_and_floating_label.png)  
*_Figure 4: Simple Mode Topology with Center Anchor and Floating Label_*

### Selection Toolbar & Quick Actions
Selecting any shape triggers an elevated, compact horizontal action toolbar directly above the node:
- **Paint Quick-Apply**: Paint node with the active palette color.
- **Connect Line**: Immediately arm connector line creation from this shape.
- **Properties (Long-Press)**: Inspect and edit deep entity attributes.
- **Delete Node**: Remove shape and cascade-delete connected lines.

![Complex Mode Connectors & Duplex Lines](images/04_complex_mode_all_4_shapes_paint_and_duplex_lines.png)  
*_Figure 5: Complex Mode Topology with 4 Addressed Anchors, Paint, and Duplex Connectors_*

### Theme Engine & Automatic Font Inversion
- **Dark Theme**: Signal Red (`#DE2626`) and light gray nodes (`#E0E0E0`, `#CCCCCC`) paired with black typography against a dark stage (`#0D1117`).
- **Light Theme**: Signal Red (`#DE2626`) and dark gray nodes (`#333333`, `#555555`) paired with white typography against a clean stage (`#FFFFFF`).
- **Font Inversion**: The paint engine automatically computes luminance and flips label font color to ensure readability across all color transitions.

![Light Theme Font Inversion](images/05_light_theme_dark_gray_white_font_inversion.png)  
*_Figure 6: Light Theme with Dark Gray Nodes and Automatic White Font Inversion_*

### Layer 6 Shape Properties Panel
Long-pressing any shape or selecting **Properties** from the selection toolbar opens the dedicated Layer 6 Properties overlay:
- Edit Shape Label, Context notes, and Dimensions.
- Real-time center coordinate (`cx`, `cy`) readouts and modifications.
- Custom key-value field builder to attach arbitrary metadata to diagram entities.

![Layer 6 Shape Properties Panel](images/06_layer6_properties_panel_with_ai_context_and_fields.png)  
*_Figure 7: Layer 6 Properties Panel with Custom Entity Field Mapping_*

### Object Inventory & Live MFDB Inspector
Track all canvas nodes, connector records, and raw BEJSON entity tables in real time via floating draggable panels.

![Object Inventory & Live Schema Inspector](images/07_objects_and_live_mfdb132_schema_panels.png)  
*_Figure 8: Floating Objects Inventory and Live MFDB-132 Schema Inspector_*

---

## System Architecture & Z-Layers

Canvas Diagrammer implements a strict 7-tier BEHTML elevation stack quantized to 32px vertical steps:

| Layer | Elevation | System Component | Function & Scope |
|---|---|---|---|
| **Layer 0** | `Z = 0` | Header & Toolbars | Menu bars, tool options, and ruler controls |
| **Layer 1** | `Z = 32` | Reserved | Reserved for future spatial extensions |
| **Layer 2** | `Z = 64` | Reserved | Reserved for future spatial extensions |
| **Layer 3** | `Z = 96` | Connector Lines | Renders directional and duplex lines behind shapes |
| **Layer 4** | `Z = 128` | Shapes & Anchors | Renders shape geometry, label lines, and anchor ports |
| **Layer 5** | `Z = 160` | Dialogs & Alerts | Modal gates, canvas properties, and confirmations |
| **Layer 6** | `Z = 192` | Property Panel | Full-height shape property editing overlay |

```
Layer 6 (Z=192) ─────────────────────────────── Property Panel Overlay
Layer 5 (Z=160) ─────────────────────────────── Modal Dialogs & Alerts
Layer 4 (Z=128) ─────────────────────────────── Shapes & Anchor Ports
Layer 3 (Z=96)  ─────────────────────────────── Connector Lines (Behind Shapes)
Layer 0 (Z=0)   ─────────────────────────────── Top Menu & Horizontal Toolbars
```

![Core Validator Import Hierarchy](images/09_core_validator_imports_diagram.png)  
*_Figure 9: Foundation Library Import Order & Safe Validation Pipeline_*

---

## Anchor Modes & Connection Mechanics

The Diagram Anchor Mode is an **immutable property** designated when a diagram is created:

### 1. Simple Mode (`anchorMode: "simple"`)
- Every shape exposes exactly one central anchor: `C`.
- **Constraint**: At most **one connection** can exist between any two shapes.
- Connectors calculate boundary intersection lines directly between shape centers.

### 2. Complex Mode (`anchorMode: "complex"`)
- Every shape exposes four directional perimeter anchors: `N` (North), `W` (West), `S` (South), `E` (East).
- **Constraint**: Up to **two distinct connections** can exist between any pair of shapes (e.g. `Shape1[E] -> Shape2[W]` and `Shape2[S] -> Shape1[S]`), provided each uses distinct anchor pairs and opposite flow directions.
- Flow options: `neutral` (solid connector), `directed` (single arrow), and `duplex` (bidirectional arrows).

### 3. Auto-Reanchor Optimization
When shapes are moved or rearranged, the auto-reanchor routine recalculates Manhattan distances and snaps connectors to the closest valid anchor pair:

![Auto-Reanchor Calculation](images/08_auto_reanchor_closest_anchors.png)  
*_Figure 10: Auto-Reanchor Engine Snapping Lines to Shortest Spatial Anchor Pairs_*

---

## Loaded-Chamber CLI Reference

The Node.js CLI (`lib/Canvas_Diagrammer/diagrammer_cli.js`) implements a persistent state machine ("loaded chamber"). Subsequent commands automatically target the active file, selected shape, or selected line without requiring repetitive arguments.

Chamber state is stored locally in `.canvas_chamber.json`:
- `active_file`: Path to the currently loaded diagram database.
- `selected_shape_id`: Currently active shape ID for single-target actions.
- `selected_line_id`: Currently active connector line ID.

### Complete CLI Command Matrix

```bash
# Display loaded chamber state and active targets
node lib/Canvas_Diagrammer/diagrammer_cli.js Chamber-Status

# Initialize a new diagram file
node lib/Canvas_Diagrammer/diagrammer_cli.js New-File <path> [--name <name>] [--mode simple|complex] [--theme dark|light]

# Bind a diagram file to the loaded chamber
node lib/Canvas_Diagrammer/diagrammer_cli.js Select-File <path>

# Import or export a portable .mfdb132.bejson chunk
node lib/Canvas_Diagrammer/diagrammer_cli.js Import-Chunk <132path> [--out <path>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Export-Chunk [--out <132path>]

# Update general canvas properties
node lib/Canvas_Diagrammer/diagrammer_cli.js Canvas-Props [--name <name>] [--theme dark|light] [--grid on|off] [--auto-anchor on|off]

# Add, select, move, resize, paint, update, inspect, list, or delete shapes
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Add <square|circle|rectangle|diamond> [--x <cx>] [--y <cy>] [--w <w>] [--h <h>] [--label <text>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Select-Shape <shape_id>
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Move <x> <y> [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Resize <w> <h> [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Paint <#DE2626|gray_hex> [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Set [--label <text>] [--context <text>] [--color <hex>] [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Add-Field <name> <string|number|integer|boolean> <value> [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Remove-Field <name> [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Inspect [--id <shape_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-List
node lib/Canvas_Diagrammer/diagrammer_cli.js Objects-List
node lib/Canvas_Diagrammer/diagrammer_cli.js Shape-Delete [--id <shape_id>]

# Connect, select, move, set flow, reanchor, list, inspect, or delete lines
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-Connect <src_id[:N|W|S|E|C]|x,y> <dst_id[:N|W|S|E|C]|x,y> [--flow neutral|directed|duplex]
node lib/Canvas_Diagrammer/diagrammer_cli.js Select-Line <line_id>
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-Move <start|end> <id[:A]|x,y> [--id <line_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-Flow <neutral|directed|duplex> [--id <line_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Auto-Reanchor
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-List
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-Inspect [--id <line_id>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Line-Delete [--id <line_id>]

# Clear chamber selection, undo/redo, validate, or view live MFDB-132 schema
node lib/Canvas_Diagrammer/diagrammer_cli.js Clear-Selection
node lib/Canvas_Diagrammer/diagrammer_cli.js Undo
node lib/Canvas_Diagrammer/diagrammer_cli.js Redo
node lib/Canvas_Diagrammer/diagrammer_cli.js Validate [--file <path>]
node lib/Canvas_Diagrammer/diagrammer_cli.js Schema-View
```

---

## Technical Specifications & Schemas

### Canvas Diagram MFDB-132 Package Envelope
Every diagram export conforms to the canonical BEJSON 104a `MFDB-132` chunk envelope containing `104a.mfdb.bejson`, `data/diagram_meta.bejson`, `data/shape_###.bejson`, and `data/line_###.bejson` with per-file SHA-256 hashes.

### Diagram Metadata Schema (`diagram_meta.bejson`)
`diagram_uuid` (`string`), `db_name` (`string`), `anchor_mode` (`string`), `auto_anchor` (`boolean`), `theme` (`string`), `canvas_mode` (`integer`), `world_width` (`integer`), `world_height` (`integer`), `show_grid` (`boolean`), `next_shape_id` (`integer`), `next_line_id` (`integer`), `updated_at` (`string`).

### Shape Entity Schema (`shape_###.bejson`)
| Field Name | Type | Description |
|---|---|---|
| `shape_id` | `integer` | Primary key identifier for the canvas shape |
| `shape_uuid` | `string` | UUID v4 identifier for the shape entity |
| `shape_type` | `string` | Primitive geometry: `square`, `circle`, `rectangle`, `diamond` |
| `shape_label` | `string` | Display label (auto-wrapped to 3 lines x 12 chars max) |
| `shape_context` | `string` | Internal schema notes for AI & consumers (hidden on canvas) |
| `pos_cx` | `number` | Horizontal stage coordinate (center point) |
| `pos_cy` | `number` | Vertical stage coordinate (center point) |
| `width` | `number` | Bounding width in pixels |
| `height` | `number` | Bounding height in pixels |
| `shape_color` | `string` | Hex fill color (`#DE2626` or theme-managed gray) |
| `font_color` | `string` | Calculated high-contrast text color (`#000000` or `#FFFFFF`) |
| `z_index` | `integer` | BEHTML Layer 4 elevation (`128`) |
| `custom_fields_json` | `string` | JSON-serialized array of typed custom metadata fields |

### Line Entity Schema (`line_###.bejson`)
| Field Name | Type | Description |
|---|---|---|
| `line_id` | `integer` | Primary key identifier for the connector line |
| `line_uuid` | `string` | UUID v4 identifier for the line entity |
| `src_shape_id` | `integer` | Originating shape ID (`0` if free endpoint) |
| `src_anchor` | `string` | Originating anchor port (`C` in Simple; `N`, `W`, `S`, `E` in Complex) |
| `src_x` | `number` | Resolved source X coordinate |
| `src_y` | `number` | Resolved source Y coordinate |
| `dst_shape_id` | `integer` | Terminating shape ID (`0` if free endpoint) |
| `dst_anchor` | `string` | Terminating anchor port (`C` in Simple; `N`, `W`, `S`, `E` in Complex) |
| `dst_x` | `number` | Resolved target X coordinate |
| `dst_y` | `number` | Resolved target Y coordinate |
| `flow_mode` | `string` | Flow indicator: `neutral`, `directed`, or `duplex` |
| `z_index` | `integer` | BEHTML Layer 3 elevation (`96`) |

---|---|---|
| `shape_id` | `integer` | Primary key identifier for the canvas shape |
| `shape_type` | `string` | Primitive geometry: `square`, `circle`, `rectangle`, `diamond` |
| `cx` | `number` | Horizontal stage coordinate (center point) |
| `cy` | `number` | Vertical stage coordinate (center point) |
| `width` | `number` | Bounding width in pixels |
| `height` | `number` | Bounding height in pixels |
| `label` | `string` | Display label (auto-wrapped to 3 lines x 12 chars max) |
| `color` | `string` | Hex fill color (`#DE2626` or theme-managed gray) |
| `font_color` | `string` | Calculated high-contrast text color (`#000000` or `#FFFFFF`) |
| `context` | `string` | Extended functional notes or documentation context |

### Line Entity Schema (`line_entities`)
Connections store directional topology and anchor bindings:

| Field Name | Type | Description |
|---|---|---|
| `line_id` | `integer` | Primary key identifier for the connector line |
| `src_shape_id` | `integer` | Originating shape ID |
| `src_anchor` | `string` | Originating anchor port (`C` in Simple; `N`, `W`, `S`, `E` in Complex) |
| `dst_shape_id` | `integer` | Terminating shape ID |
| `dst_anchor` | `string` | Terminating anchor port (`C` in Simple; `N`, `W`, `S`, `E` in Complex) |
| `flow_mode` | `string` | Flow indicator: `neutral`, `directed`, or `duplex` |

---

## Testing & Verification

The test harness provides comprehensive verification covering unit logic, golden baseline parity, anchor constraints, and CLI integration.

Run the test suites directly via Node.js:

```bash
# Execute Canvas Core foundation tests
node tests/test_canvas_core.js

# Execute Mode parity and golden baseline tests
node tests/test_canvas_modes.js
node tests/test_canvas_mode0_golden.js

# Execute Canvas Diagrammer and CLI integration tests
node tests/test_canvas_diagrammer.js
```

### Verification Criteria:
- **Zero Collision Failures**: MTV collision engine resolves overlapping shape placements deterministically.
- **Strict Anchor Mode Enforcement**: Rejection of illegal anchor IDs or second connections in Simple Mode.
- **Complex Mode Multi-Line Bounds**: Validation ensuring duplicate connections between identical shape pairs enforce distinct anchors and opposite directions.
- **Round-Trip Data Integrity**: 100% byte-exact preservation across export and import of `.mfdb132.bejson` packages.

---

## Attribution & License

- **Author:** Elton Boehnen · boehnenelton2024@gmail.com · [boehnenelton2024.pages.dev](https://boehnenelton2024.pages.dev) · [github.com/boehnenelton](https://github.com/boehnenelton)
- **License:** PolyForm Noncommercial License 1.0.0 (`PolyForm-Noncommercial-1.0.0`)
