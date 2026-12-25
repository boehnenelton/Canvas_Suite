/**
 * Library:        lib_bejson_Canvas_Paint_schemas.js
 * Family:         Canvas_Paint
 * Description:    Canonical BEJSON 105 / MFDB-140 schemas, 10-color integer palette
 *                 (0=White, 1=#DE2626, 2=Black, 3-9=Grayscale), named color aliases,
 *                 canvas size presets, and positional pixel-record builders
 *                 (Record Index = Y, Column Index = X).
 * Version:        1.2.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  7a4c91e2-6d38-4b5a-9e21-3f8d10c4a212
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const FORMAT_CREATOR = 'Elton Boehnen';
  const FAMILY_NAME = 'Canvas_Paint';
  const SCHEMA_VERSION = '1.0.0';
  const DEFAULT_WIDTH = 256;
  const DEFAULT_HEIGHT = 256;
  const MIN_DIMENSION = 1;
  const MAX_DIMENSION = 4096;

  /* ---------------------------------------------------------------------------
     Canonical 10-Integer Palette (0..9)
     0 = White (canvas background / eraser)
     1 = #DE2626 (Signal Red)
     2 = #000000 (Black)
     3..9 = Seven shades of neutral gray (lightest to darkest)
     --------------------------------------------------------------------------- */
  const PAINT_PALETTE = Object.freeze([
    Object.freeze({ index: 0, name: 'White',  hex: '#FFFFFF', rgb: Object.freeze([255, 255, 255]), ascii: ' ' }),
    Object.freeze({ index: 1, name: 'Red',    hex: '#DE2626', rgb: Object.freeze([222,  38,  38]), ascii: 'R' }),
    Object.freeze({ index: 2, name: 'Black',  hex: '#000000', rgb: Object.freeze([  0,   0,   0]), ascii: '@' }),
    Object.freeze({ index: 3, name: 'Gray 3', hex: '#E5E5E5', rgb: Object.freeze([229, 229, 229]), ascii: '.' }),
    Object.freeze({ index: 4, name: 'Gray 4', hex: '#CCCCCC', rgb: Object.freeze([204, 204, 204]), ascii: ':' }),
    Object.freeze({ index: 5, name: 'Gray 5', hex: '#B3B3B3', rgb: Object.freeze([179, 179, 179]), ascii: '-' }),
    Object.freeze({ index: 6, name: 'Gray 6', hex: '#999999', rgb: Object.freeze([153, 153, 153]), ascii: '=' }),
    Object.freeze({ index: 7, name: 'Gray 7', hex: '#737373', rgb: Object.freeze([115, 115, 115]), ascii: '+' }),
    Object.freeze({ index: 8, name: 'Gray 8', hex: '#4D4D4D', rgb: Object.freeze([ 77,  77,  77]), ascii: '*' }),
    Object.freeze({ index: 9, name: 'Gray 9', hex: '#262626', rgb: Object.freeze([ 38,  38,  38]), ascii: '#' })
  ]);

  const COLOR_ALIASES = Object.freeze({
    'white': 0, '#ffffff': 0, '#fff': 0,
    'red': 1, '#de2626': 1, 'accent': 1,
    'black': 2, '#000000': 2, '#000': 2,
    'gray3': 3, 'gray-3': 3, 'grey3': 3, 'lightest-gray': 3, '#e5e5e5': 3,
    'gray4': 4, 'gray-4': 4, 'grey4': 4, 'light-gray': 4, '#cccccc': 4,
    'gray5': 5, 'gray-5': 5, 'grey5': 5, '#b3b3b3': 5,
    'gray6': 6, 'gray-6': 6, 'grey6': 6, 'gray': 6, 'grey': 6, 'mid-gray': 6, '#999999': 6,
    'gray7': 7, 'gray-7': 7, 'grey7': 7, '#737373': 7,
    'gray8': 8, 'gray-8': 8, 'grey8': 8, 'dark-gray': 8, '#4d4d4d': 8,
    'gray9': 9, 'gray-9': 9, 'grey9': 9, 'charcoal': 9, '#262626': 9
  });

  /* ---------------------------------------------------------------------------
     Canonical Canvas Size Presets
     --------------------------------------------------------------------------- */
  const CANVAS_SIZE_PRESETS = Object.freeze([
    Object.freeze({ id: 'icon',      label: 'Icon (32x32)',          width: 32,   height: 32 }),
    Object.freeze({ id: 'sprite',    label: 'Sprite (64x64)',        width: 64,   height: 64 }),
    Object.freeze({ id: 'tile',      label: 'Tile (128x128)',        width: 128,  height: 128 }),
    Object.freeze({ id: 'square',    label: 'Square (256x256)',      width: 256,  height: 256 }),
    Object.freeze({ id: 'hd-square', label: 'HD Square (512x512)',   width: 512,  height: 512 }),
    Object.freeze({ id: '1k',        label: '1K Square (1024x1024)', width: 1024, height: 1024 }),
    Object.freeze({ id: 'banner',    label: 'Banner (512x128)',      width: 512,  height: 128 }),
    Object.freeze({ id: 'card',      label: 'Card 16:9 (320x180)',   width: 320,  height: 180 }),
    Object.freeze({ id: 'hd',        label: 'HD 16:9 (640x360)',     width: 640,  height: 360 }),
    Object.freeze({ id: 'fhd',       label: 'Page 16:9 (1280x720)',  width: 1280, height: 720 }),
    Object.freeze({ id: 'portrait',  label: 'Portrait (360x640)',    width: 360,  height: 640 })
  ]);

  const MIN_COLOR_INDEX = 0;
  const MAX_COLOR_INDEX = 9;

  const BRUSH_TYPES = Object.freeze([
    'pixel',
    'round',
    'square',
    'spray',
    'calligraphy',
    'eraser'
  ]);

  const PAINT_META_FIELDS = Object.freeze([
    { name: 'paint_uuid', type: 'string' },
    { name: 'db_name', type: 'string' },
    { name: 'canvas_width', type: 'integer' },
    { name: 'canvas_height', type: 'integer' },
    { name: 'bg_color_index', type: 'integer' },
    { name: 'active_color', type: 'integer' },
    { name: 'active_brush', type: 'string' },
    { name: 'active_brush_size', type: 'integer' },
    { name: 'canvas_mode', type: 'integer' },
    { name: 'schema_version', type: 'string' },
    { name: 'updated_at', type: 'string' }
  ]);

  const PAINT_PALETTE_FIELDS = Object.freeze([
    { name: 'color_index', type: 'integer' },
    { name: 'color_name', type: 'string' },
    { name: 'color_hex', type: 'string' }
  ]);

  function isValidColorIndex(val) {
    return typeof val === 'number' &&
      Number.isInteger(val) &&
      val >= MIN_COLOR_INDEX &&
      val <= MAX_COLOR_INDEX;
  }

  function normalizeColorIndex(raw, fallback) {
    const fb = isValidColorIndex(fallback) ? fallback : 1;
    if (raw === undefined || raw === null || raw === '') return fb;
    if (typeof raw === 'boolean') {
      throw new Error(`Invalid color "${raw}". Booleans are not valid palette colors.`);
    }
    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (trimmed === '') {
        throw new Error('Invalid color "". Use 0-9, white, red/#DE2626, black, or gray3-gray9.');
      }
      const key = trimmed.toLowerCase().replace(/\s+/g, '');
      if (Object.prototype.hasOwnProperty.call(COLOR_ALIASES, key)) {
        return COLOR_ALIASES[key];
      }
      raw = trimmed;
    }
    const n = Number(raw);
    if (!Number.isInteger(n) || n < MIN_COLOR_INDEX || n > MAX_COLOR_INDEX) {
      throw new Error(`Invalid color "${raw}". Use 0-9, white, red/#DE2626, black, or gray3-gray9.`);
    }
    return n;
  }

  function getPaletteEntry(index) {
    if (!isValidColorIndex(index)) return null;
    return PAINT_PALETTE[index];
  }

  function getCanvasSizePreset(rawId) {
    const key = String(rawId || '').trim().toLowerCase();
    for (let i = 0; i < CANVAS_SIZE_PRESETS.length; i++) {
      if (CANVAS_SIZE_PRESETS[i].id === key) {
        return CANVAS_SIZE_PRESETS[i];
      }
    }
    return null;
  }

  function isValidBrushType(brush) {
    return BRUSH_TYPES.indexOf(String(brush || '').toLowerCase()) !== -1;
  }

  function normalizeBrushType(raw, fallback) {
    const b = String(raw || fallback || 'round').toLowerCase();
    if (!isValidBrushType(b)) {
      throw new Error(`Invalid brush "${raw}". Supported brushes: ${BRUSH_TYPES.join(', ')}.`);
    }
    return b;
  }

  function buildPixelFields(width) {
    const w = Math.floor(Number(width));
    if (!Number.isFinite(w) || w < MIN_DIMENSION || w > MAX_DIMENSION) {
      throw new Error(`Invalid canvas width ${width}. Must be between ${MIN_DIMENSION} and ${MAX_DIMENSION}.`);
    }
    const fields = new Array(w);
    for (let x = 0; x < w; x++) {
      fields[x] = { name: 'x_' + x, type: 'integer' };
    }
    return fields;
  }

  function buildPixelGrid(width, height, fillIndex) {
    const w = Math.floor(Number(width));
    const h = Math.floor(Number(height));
    const fill = normalizeColorIndex(fillIndex !== undefined ? fillIndex : 0, 0);
    if (!Number.isFinite(w) || w < MIN_DIMENSION || w > MAX_DIMENSION) {
      throw new Error(`Invalid canvas width ${width}.`);
    }
    if (!Number.isFinite(h) || h < MIN_DIMENSION || h > MAX_DIMENSION) {
      throw new Error(`Invalid canvas height ${height}.`);
    }
    const grid = new Array(h);
    for (let y = 0; y < h; y++) {
      const row = new Array(w);
      row.fill(fill);
      grid[y] = row;
    }
    return grid;
  }

  function buildPaletteRows() {
    return PAINT_PALETTE.map(function (entry) {
      return [entry.index, entry.name, entry.hex];
    });
  }

  const PaintSchemasExports = {
    FORMAT_CREATOR: FORMAT_CREATOR,
    FAMILY_NAME: FAMILY_NAME,
    SCHEMA_VERSION: SCHEMA_VERSION,
    DEFAULT_WIDTH: DEFAULT_WIDTH,
    DEFAULT_HEIGHT: DEFAULT_HEIGHT,
    MIN_DIMENSION: MIN_DIMENSION,
    MAX_DIMENSION: MAX_DIMENSION,
    MIN_COLOR_INDEX: MIN_COLOR_INDEX,
    MAX_COLOR_INDEX: MAX_COLOR_INDEX,
    PAINT_PALETTE: PAINT_PALETTE,
    COLOR_ALIASES: COLOR_ALIASES,
    CANVAS_SIZE_PRESETS: CANVAS_SIZE_PRESETS,
    BRUSH_TYPES: BRUSH_TYPES,
    PAINT_META_FIELDS: PAINT_META_FIELDS,
    PAINT_PALETTE_FIELDS: PAINT_PALETTE_FIELDS,
    isValidColorIndex: isValidColorIndex,
    normalizeColorIndex: normalizeColorIndex,
    getPaletteEntry: getPaletteEntry,
    getCanvasSizePreset: getCanvasSizePreset,
    isValidBrushType: isValidBrushType,
    normalizeBrushType: normalizeBrushType,
    buildPixelFields: buildPixelFields,
    buildPixelGrid: buildPixelGrid,
    buildPaletteRows: buildPaletteRows
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintSchemasExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_SCHEMAS = PaintSchemasExports;
  }
})();
