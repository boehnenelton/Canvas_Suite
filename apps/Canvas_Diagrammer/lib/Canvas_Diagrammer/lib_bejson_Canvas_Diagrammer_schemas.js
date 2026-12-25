/**
 * Library:        lib_bejson_Canvas_Diagrammer_schemas.js
 * Family:         Canvas_Diagrammer
 * Description:    Canonical BEJSON 104a schemas, layer Z-axis constants,
 *                 anchor mode definitions (Simple 1-anchor vs Complex N/W/S/E),
 *                 and theme-aware paint/font inversion palettes.
 * Version:        1.0.0
 * Release_Version: 320
 * Date Created:   2026-11-27
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  7a94c2e1-48d3-4b5e-9a12-8c6f3e210d4b
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const FORMAT_CREATOR = 'Elton Boehnen';
  const ACCENT_RED = '#DE2626';

  const ANCHOR_MODE_SIMPLE = 'simple';
  const ANCHOR_MODE_COMPLEX = 'complex';
  const VALID_ANCHOR_MODES = [ANCHOR_MODE_SIMPLE, ANCHOR_MODE_COMPLEX];

  const SIMPLE_ANCHORS = ['C'];
  const COMPLEX_ANCHORS = ['N', 'W', 'S', 'E'];

  const VALID_SHAPE_TYPES = ['square', 'circle', 'rectangle', 'diamond'];
  const VALID_FLOW_MODES = ['neutral', 'directed', 'duplex'];
  const VALID_THEMES = ['dark', 'light'];
  const VALID_CUSTOM_FIELD_TYPES = ['string', 'number', 'integer', 'boolean'];
  const VALID_OBJECT_TYPES = [
    'Shape_Square', 'Shape_Circle', 'Shape_Rectangle', 'Shape_Diamond',
    'Line_Forward', 'Line_Start_Pos', 'Line_End_Pos', 'Line_Bidirectional', 'Line_None'
  ];

  function normalizeObjectType(kind, rawType) {
    const val = String(rawType || '').trim();
    if (VALID_OBJECT_TYPES.indexOf(val) !== -1) return val;
    if (kind === 'shape') {
      const map = { square: 'Shape_Square', circle: 'Shape_Circle', rectangle: 'Shape_Rectangle', diamond: 'Shape_Diamond' };
      if (map[val]) return map[val];
    } else if (kind === 'line') {
      const map = { forward: 'Line_Forward', directed: 'Line_Forward', duplex: 'Line_Bidirectional', neutral: 'Line_None', start_pos: 'Line_Start_Pos', end_pos: 'Line_End_Pos' };
      if (map[val]) return map[val];
    }
    throw new Error(`Invalid object type '${rawType}' for ${kind}.`);
  }

  /**
   * BEHTML 32px Z-Axis Layer Constants (Layers 0-6)
   */
  const Z_STEP_PX = 32;
  const Z_LAYERS = Object.freeze({
    HEADER_TOOLBARS: 0,       // Layer 0: Canvas header, toolbars
    RESERVED_1: 32,           // Layer 1: Reserved
    RESERVED_2: 64,           // Layer 2: Reserved
    CONNECTOR_LINES: 96,      // Layer 3: Connector Lines (behind shapes)
    SHAPES: 128,              // Layer 4: Shapes
    DIALOGS_ALERTS: 160,      // Layer 5: Dialog Windows, alerts
    PROPERTY_PANEL: 192       // Layer 6: Property Panel (full screen overlay)
  });

  /**
   * Theme Paint Palettes (Red #DE2626 + Theme-Dependent Gray Shades)
   * Dark theme: red + shades of light gray with black font.
   * Light theme: red + shades of dark gray with white font.
   */
  const DARK_THEME_GRAYS = ['#E5E5E5', '#D4D4D4', '#BDBDBD', '#9E9E9E'];
  const LIGHT_THEME_GRAYS = ['#1A1A1A', '#2B2B2B', '#404040', '#595959'];

  function getPaintSwatches(theme) {
    const t = (theme === 'light') ? 'light' : 'dark';
    const grays = (t === 'light') ? LIGHT_THEME_GRAYS : DARK_THEME_GRAYS;
    return [ACCENT_RED].concat(grays);
  }

  function getDefaultShapeColor(theme) {
    return (theme === 'light') ? LIGHT_THEME_GRAYS[1] : DARK_THEME_GRAYS[1];
  }

  function resolveFontColorForPaint(paintHex, theme) {
    const normalized = String(paintHex || '').trim().toUpperCase();
    if (normalized === ACCENT_RED) {
      return '#FFFFFF';
    }
    const r = parseInt(normalized.slice(1, 3), 16);
    const g = parseInt(normalized.slice(3, 5), 16);
    const b = parseInt(normalized.slice(5, 7), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
      return luminance >= 0.5 ? '#000000' : '#FFFFFF';
    }
    return (theme === 'light') ? '#FFFFFF' : '#000000';
  }

  /* -------------------------------------------------------------------------
     Canonical BEJSON 104a Field Schemas
     ------------------------------------------------------------------------- */
  const DIAGRAM_META_FIELDS = [
    { name: 'diagram_uuid', type: 'string' },
    { name: 'db_name', type: 'string' },
    { name: 'anchor_mode', type: 'string' },
    { name: 'auto_anchor', type: 'boolean' },
    { name: 'theme', type: 'string' },
    { name: 'canvas_mode', type: 'integer' },
    { name: 'world_width', type: 'integer' },
    { name: 'world_height', type: 'integer' },
    { name: 'show_grid', type: 'boolean' },
    { name: 'next_shape_id', type: 'integer' },
    { name: 'next_line_id', type: 'integer' },
    { name: 'updated_at', type: 'string' }
  ];

  const DIAGRAM_SHAPE_FIELDS = [
    { name: 'shape_id', type: 'integer' },
    { name: 'shape_uuid', type: 'string' },
    { name: 'shape_type', type: 'string' },
    { name: 'shape_label', type: 'string' },
    { name: 'shape_context', type: 'string' },
    { name: 'pos_cx', type: 'number' },
    { name: 'pos_cy', type: 'number' },
    { name: 'width', type: 'number' },
    { name: 'height', type: 'number' },
    { name: 'shape_color', type: 'string' },
    { name: 'font_color', type: 'string' },
    { name: 'z_index', type: 'integer' },
    { name: 'custom_fields_json', type: 'string' },
    { name: 'parent_node', type: 'integer' }
  ];

  const DIAGRAM_LINE_FIELDS = [
    { name: 'line_id', type: 'integer' },
    { name: 'line_uuid', type: 'string' },
    { name: 'src_shape_id', type: 'integer' },
    { name: 'src_anchor', type: 'string' },
    { name: 'src_x', type: 'number' },
    { name: 'src_y', type: 'number' },
    { name: 'dst_shape_id', type: 'integer' },
    { name: 'dst_anchor', type: 'string' },
    { name: 'dst_x', type: 'number' },
    { name: 'dst_y', type: 'number' },
    { name: 'flow_mode', type: 'string' },
    { name: 'z_index', type: 'integer' },
    { name: 'irremovable', type: 'boolean' }
  ];

  const DIAGRAM_OBJECT_SCHEMA_FIELDS = [
    { name: 'object_kind', type: 'string' },
    { name: 'entity_name', type: 'string' },
    { name: 'object_id', type: 'integer' },
    { name: 'object_uuid', type: 'string' },
    { name: 'object_type', type: 'string' },
    { name: 'object_label', type: 'string' },
    { name: 'pos_cx', type: 'number' },
    { name: 'pos_cy', type: 'number' },
    { name: 'width', type: 'number' },
    { name: 'height', type: 'number' },
    { name: 'src_endpoint', type: 'string' },
    { name: 'dst_endpoint', type: 'string' },
    { name: 'flow_mode', type: 'string' },
    { name: 'z_index', type: 'integer' }
  ];

  const MAX_SHAPE_LABEL_LINE_LEN = 12;
  const MAX_SHAPE_LABEL_LINES = 3;
  const MAX_SHAPE_LABEL_CHARS = MAX_SHAPE_LABEL_LINE_LEN * MAX_SHAPE_LABEL_LINES; // 36

  function clampShapeLabel(rawLabel) {
    return String(rawLabel !== undefined && rawLabel !== null ? rawLabel : '').slice(0, MAX_SHAPE_LABEL_CHARS);
  }

  /**
   * Formats a shape label into at most 3 lines of at most 12 characters each.
   * Continuous words > 12 chars auto-wrap every 12 characters.
   */
  function formatShapeLabelLines(rawLabel) {
    const clean = clampShapeLabel(rawLabel).replace(/\r\n/g, '\n');
    if (!clean) return [''];

    const tokens = [];
    const rawWords = clean.split(/\s+/).filter(Boolean);
    for (let i = 0; i < rawWords.length; i++) {
      let w = rawWords[i];
      while (w.length > MAX_SHAPE_LABEL_LINE_LEN) {
        tokens.push(w.slice(0, MAX_SHAPE_LABEL_LINE_LEN));
        w = w.slice(MAX_SHAPE_LABEL_LINE_LEN);
      }
      if (w.length > 0) tokens.push(w);
    }

    const lines = [];
    let current = '';
    for (let i = 0; i < tokens.length; i++) {
      const tok = tokens[i];
      if (!current) {
        current = tok;
      } else if (current.length + 1 + tok.length <= MAX_SHAPE_LABEL_LINE_LEN) {
        current += ' ' + tok;
      } else {
        lines.push(current);
        if (lines.length >= MAX_SHAPE_LABEL_LINES) {
          return lines;
        }
        current = tok;
      }
    }
    if (current && lines.length < MAX_SHAPE_LABEL_LINES) {
      lines.push(current);
    }
    return lines.slice(0, MAX_SHAPE_LABEL_LINES);
  }

  const Exports = {
    FORMAT_CREATOR,
    ACCENT_RED,
    ANCHOR_MODE_SIMPLE,
    ANCHOR_MODE_COMPLEX,
    VALID_ANCHOR_MODES,
    SIMPLE_ANCHORS,
    COMPLEX_ANCHORS,
    VALID_SHAPE_TYPES,
    VALID_FLOW_MODES,
    VALID_THEMES,
    VALID_CUSTOM_FIELD_TYPES,
    MAX_SHAPE_LABEL_LINE_LEN,
    MAX_SHAPE_LABEL_LINES,
    MAX_SHAPE_LABEL_CHARS,
    clampShapeLabel,
    formatShapeLabelLines,
    Z_STEP_PX,
    Z_LAYERS,
    DARK_THEME_GRAYS,
    LIGHT_THEME_GRAYS,
    getPaintSwatches,
    getDefaultShapeColor,
    resolveFontColorForPaint,
    DIAGRAM_META_FIELDS,
    DIAGRAM_SHAPE_FIELDS,
    DIAGRAM_LINE_FIELDS,
    DIAGRAM_OBJECT_SCHEMA_FIELDS
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Exports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS = Exports;
  }
})();
