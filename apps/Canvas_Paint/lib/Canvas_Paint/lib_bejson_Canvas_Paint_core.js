/**
 * Library:        lib_bejson_Canvas_Paint_core.js
 * Family:         Canvas_Paint
 * Description:    Core engine for Canvas_Paint built on immutable CanvasCore and
 *                 Core BEJSON/MFDB/Chunking libraries. Stores every pixel as an
 *                 integer (0..9) in BEJSON 105 entity `paint_pixels.bejson`
 *                 where Record Index = Y coordinate and Column Index = X coordinate.
 *                 Supports brushes, line, paint bucket, scissor cut/copy/paste,
 *                 and 5x7 bitmap pixel text tool.
 * Version:        1.1.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  5c3e80d9-14b2-4f6e-9a72-81c4f6d90e56
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const fs = (typeof require !== 'undefined') ? require('fs') : null;
  const os = (typeof require !== 'undefined') ? require('os') : null;
  const path = (typeof require !== 'undefined') ? require('path') : null;

  const Core = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON : null);

  const CoreValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_VALIDATOR : null);

  const MfdbValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_mfdb_validator.js')
    : (typeof window !== 'undefined' ? window.MFDB_VALIDATOR : null);

  const MfdbCore = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_mfdb_core.js')
    : (typeof window !== 'undefined' ? window.MFDB_CORE : null);

  const Chunking = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_chunking.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CORE_CHUNKING : null);

  const CanvasCore = (typeof require !== 'undefined')
    ? require('../../../../core/lib_bejson_canvas_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_CORE : null);

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  const PaintValidator = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_VALIDATOR : null);

  const Brushes = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_brushes.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_BRUSHES : null);

  const Font = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_font.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_FONT : null);

  const PngCodec = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_png.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_PNG : null);

  function getIsoTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function sha256(str) {
    if (CanvasCore && typeof CanvasCore.sha256Hex === 'function') {
      return CanvasCore.sha256Hex(str);
    }
    return '';
  }

  function uuid() {
    if (CanvasCore && typeof CanvasCore.generateUuidV4 === 'function') {
      return CanvasCore.generateUuidV4();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function sanitizeDbName(name) {
    if (CanvasCore && typeof CanvasCore.sanitizeDbName === 'function') {
      return CanvasCore.sanitizeDbName(name);
    }
    return String(name || 'untitled_paint').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'untitled_paint';
  }

  function is105Format(doc) {
    return Boolean(doc && (doc.Format_Version === '105' || doc.Format_Version === '105a'));
  }

  function makeDeterministicUuid(nsHex8, midHex4, idx) {
    const tail = (idx >>> 0).toString(16).padStart(12, '0');
    return `${nsHex8}-${midHex4}-4000-8000-${tail}`;
  }

  function withFieldUuids(fields, nsHex8) {
    return fields.map(function (f, i) {
      return {
        name: f.name,
        type: f.type,
        field_uuid: f.field_uuid || makeDeterministicUuid(nsHex8, '1050', i + 1)
      };
    });
  }

  function extractPixelMatrix(pixelsDoc) {
    const rows = Array.isArray(pixelsDoc && pixelsDoc.Values) ? pixelsDoc.Values : [];
    const out = new Array(rows.length);
    for (let y = 0; y < rows.length; y++) {
      out[y] = rows[y].slice(1);
    }
    return out;
  }

  function getFieldMapSafe(doc) {
    const fields = Array.isArray(doc && doc.Fields) ? doc.Fields : [];
    const firstRow = (Array.isArray(doc && doc.Values) && Array.isArray(doc.Values[0])) ? doc.Values[0] : null;
    let offset = is105Format(doc) ? 1 : 0;
    if (firstRow) {
      if (firstRow.length === fields.length) offset = 0;
      else if (firstRow.length === fields.length + 1) offset = 1;
    }
    const fm = {};
    for (let i = 0; i < fields.length; i++) {
      if (fields[i] && fields[i].name) fm[fields[i].name] = i + offset;
    }
    return fm;
  }

  function serializeBejsonViaCore(doc) {
    if (Core && typeof Core.bejson_core_serialize === 'function') {
      return Core.bejson_core_serialize(doc) + '\n';
    }
    return JSON.stringify(doc, null, 2) + '\n';
  }

  function serializePixelEntityDoc(doc) {
    const headerObj = {
      Format: doc.Format,
      Format_Version: doc.Format_Version,
      Format_Creator: doc.Format_Creator
    };
    if (doc.Parent_Hierarchy) headerObj.Parent_Hierarchy = doc.Parent_Hierarchy;
    headerObj.Records_Type = doc.Records_Type;
    headerObj.Fields = doc.Fields;
    const headStr = JSON.stringify(headerObj);
    const rowLines = new Array(doc.Values.length);
    for (let y = 0; y < doc.Values.length; y++) {
      const r = doc.Values[y];
      if (r.length > 0 && typeof r[0] === 'string') {
        rowLines[y] = '    [' + JSON.stringify(r[0]) + (r.length > 1 ? ',' + r.slice(1).join(',') : '') + ']';
      } else {
        rowLines[y] = '    [' + r.join(',') + ']';
      }
    }
    return headStr.slice(0, -1) + ',\n  "Values": [\n' + rowLines.join(',\n') + '\n  ]\n}\n';
  }

  function clonePixels(pixels) {
    const out = new Array(pixels.length);
    for (let y = 0; y < pixels.length; y++) {
      out[y] = pixels[y].slice();
    }
    return out;
  }

  /* ---------------------------------------------------------------------------
     Paint Store Factory (Built on Immutable CanvasCore.createCanvasStore)
     --------------------------------------------------------------------------- */
  function createPaintStore(options) {
    const opts = options || {};
    const width = Math.floor(Number(opts.width || Schemas.DEFAULT_WIDTH));
    const height = Math.floor(Number(opts.height || Schemas.DEFAULT_HEIGHT));
    const bgColor = Schemas.normalizeColorIndex(opts.bgColor !== undefined ? opts.bgColor : 0, 0);
    const canvasMode = (opts.canvasMode !== undefined) ? Number(opts.canvasMode) : 0;

    const backingStore = CanvasCore
      ? CanvasCore.createCanvasStore({
          canvasMode: canvasMode,
          worldWidth: width,
          worldHeight: height,
          strictImport: true,
          validator: { bejson: CoreValidator, mfdb: MfdbValidator }
        })
      : null;

    if (backingStore) {
      backingStore.createNewFile(opts.name || 'untitled_paint', width, height);
    }

    const state = {
      paintUuid: uuid(),
      dbName: sanitizeDbName(opts.name || 'untitled_paint'),
      width: width,
      height: height,
      bgColor: bgColor,
      activeColor: Schemas.normalizeColorIndex(opts.activeColor !== undefined ? opts.activeColor : 1, 1),
      activeBrush: Schemas.normalizeBrushType(opts.activeBrush || 'round', 'round'),
      activeBrushSize: Math.max(1, Math.floor(Number(opts.activeBrushSize || 3))),
      canvasMode: canvasMode,
      packageVersion: 1,
      isInitialized: true,
      updatedAt: getIsoTimestamp(),
      pixels: Schemas.buildPixelGrid(width, height, bgColor),
      clipboard: null,
      history: [],
      future: []
    };

    const listeners = [];
    const MAX_HISTORY = 50;

    function subscribe(fn) {
      if (typeof fn === 'function') listeners.push(fn);
      return function unsubscribe() {
        const idx = listeners.indexOf(fn);
        if (idx !== -1) listeners.splice(idx, 1);
      };
    }

    function notify(eventType, detail) {
      state.updatedAt = getIsoTimestamp();
      for (let i = 0; i < listeners.length; i++) {
        try {
          listeners[i](eventType, state, detail);
        } catch (_) {
          // keep store notifications resilient
        }
      }
    }

    function pushHistory() {
      state.history.push(clonePixels(state.pixels));
      if (state.history.length > MAX_HISTORY) state.history.shift();
      state.future.length = 0;
    }

    function undo() {
      if (!state.history.length) return false;
      state.future.push(clonePixels(state.pixels));
      state.pixels = state.history.pop();
      notify('edit:undo');
      return true;
    }

    function redo() {
      if (!state.future.length) return false;
      state.history.push(clonePixels(state.pixels));
      state.pixels = state.future.pop();
      notify('edit:redo');
      return true;
    }

    function createNewFile(rawName, newWidth, newHeight, newBgColor) {
      const w = Math.floor(Number(newWidth || state.width || Schemas.DEFAULT_WIDTH));
      const h = Math.floor(Number(newHeight || state.height || Schemas.DEFAULT_HEIGHT));
      const bg = Schemas.normalizeColorIndex(newBgColor !== undefined ? newBgColor : 0, 0);
      state.paintUuid = uuid();
      state.dbName = sanitizeDbName(rawName || 'untitled_paint');
      state.width = w;
      state.height = h;
      state.bgColor = bg;
      state.packageVersion = 1;
      state.pixels = Schemas.buildPixelGrid(w, h, bg);
      state.clipboard = null;
      state.history = [];
      state.future = [];
      state.isInitialized = true;
      if (backingStore) {
        backingStore.createNewFile(state.dbName, w, h);
      }
      notify('file:new');
      return { dbName: state.dbName, width: w, height: h, bgColor: bg };
    }

    function setActiveColor(colorIndex) {
      state.activeColor = Schemas.normalizeColorIndex(colorIndex, state.activeColor);
      notify('paint:color');
      return state.activeColor;
    }

    function setActiveBrush(brush) {
      state.activeBrush = Schemas.normalizeBrushType(brush, state.activeBrush);
      notify('paint:brush');
      return state.activeBrush;
    }

    function setActiveBrushSize(size) {
      const s = Math.floor(Number(size));
      if (!Number.isFinite(s) || s < 1 || s > 256) {
        throw new Error(`Invalid brush size "${size}". Must be integer 1..256.`);
      }
      state.activeBrushSize = s;
      notify('paint:size');
      return state.activeBrushSize;
    }

    function getPixel(x, y) {
      const ix = Math.round(Number(x));
      const iy = Math.round(Number(y));
      if (ix < 0 || ix >= state.width || iy < 0 || iy >= state.height) {
        throw new Error(`Coordinate (${ix}, ${iy}) out of bounds for ${state.width}x${state.height}.`);
      }
      return state.pixels[iy][ix];
    }

    function setPixel(x, y, colorIndex) {
      const ix = Math.round(Number(x));
      const iy = Math.round(Number(y));
      if (ix < 0 || ix >= state.width || iy < 0 || iy >= state.height) {
        throw new Error(`Coordinate (${ix}, ${iy}) out of bounds for ${state.width}x${state.height}.`);
      }
      const c = Schemas.normalizeColorIndex(colorIndex !== undefined ? colorIndex : state.activeColor, state.activeColor);
      pushHistory();
      state.pixels[iy][ix] = c;
      notify('paint:pixel', { x: ix, y: iy, color: c });
      return { x: ix, y: iy, color: c };
    }

    function getRowRecord(y) {
      const iy = Math.round(Number(y));
      if (iy < 0 || iy >= state.height) {
        throw new Error(`Row Y=${iy} out of bounds (0..${state.height - 1}).`);
      }
      return state.pixels[iy].slice();
    }

    function resolveBrushOpts(opts) {
      const o = opts || {};
      const brush = Schemas.normalizeBrushType(o.brush || state.activeBrush, state.activeBrush);
      const color = (brush === 'eraser')
        ? 0
        : Schemas.normalizeColorIndex(o.color !== undefined ? o.color : state.activeColor, state.activeColor);
      const size = o.size !== undefined ? Math.max(1, Math.floor(Number(o.size))) : state.activeBrushSize;
      return Object.assign({}, o, { brush: brush, color: color, size: size });
    }

    function paintDot(x, y, opts) {
      const bOpts = resolveBrushOpts(opts);
      pushHistory();
      const res = Brushes.applyDot(state.pixels, state.width, state.height, x, y, bOpts);
      notify('paint:dot', res);
      return res;
    }

    function paintLine(x0, y0, x1, y1, opts) {
      const bOpts = resolveBrushOpts(opts);
      pushHistory();
      const res = Brushes.applyLine(state.pixels, state.width, state.height, x0, y0, x1, y1, bOpts);
      notify('paint:line', res);
      return res;
    }

    function paintStroke(points, opts) {
      const bOpts = resolveBrushOpts(opts);
      pushHistory();
      const res = Brushes.applyStroke(state.pixels, state.width, state.height, points, bOpts);
      notify('paint:stroke', res);
      return res;
    }

    function paintRect(x, y, w, h, opts) {
      const bOpts = resolveBrushOpts(opts);
      pushHistory();
      const res = Brushes.applyRect(state.pixels, state.width, state.height, x, y, w, h, bOpts);
      notify('paint:rect', res);
      return res;
    }

    function paintCircle(cx, cy, r, opts) {
      const bOpts = resolveBrushOpts(opts);
      pushHistory();
      const res = Brushes.applyCircle(state.pixels, state.width, state.height, cx, cy, r, bOpts);
      notify('paint:circle', res);
      return res;
    }

    function floodFill(x, y, colorIndex, opts) {
      const c = Schemas.normalizeColorIndex(colorIndex !== undefined ? colorIndex : state.activeColor, state.activeColor);
      pushHistory();
      const res = Brushes.applyFloodFill(state.pixels, state.width, state.height, x, y, c, opts);
      notify('paint:bucket', res);
      return res;
    }

    function scissorRegion(x1, y1, x2, y2, opts) {
      const o = opts || {};
      const copyOnly = Boolean(o.copy);
      const hasDest = o.destX !== undefined && o.destY !== undefined;
      if (!copyOnly || hasDest) {
        pushHistory();
      }
      const clip = Brushes.applyScissor(state.pixels, state.width, state.height, x1, y1, x2, y2, {
        copy: copyOnly,
        bg: o.bg !== undefined ? o.bg : state.bgColor
      });
      state.clipboard = {
        width: clip.width,
        height: clip.height,
        sourceBounds: clip.sourceBounds,
        pixels: clonePixels(clip.pixels)
      };
      let pasteResult = null;
      if (hasDest) {
        pasteResult = Brushes.applyPaste(state.pixels, state.width, state.height, o.destX, o.destY, clip.pixels, {
          transparent: o.transparent
        });
      }
      notify('paint:scissor', { clip: clip, paste: pasteResult });
      return {
        width: clip.width,
        height: clip.height,
        sourceBounds: clip.sourceBounds,
        copyOnly: copyOnly,
        clearedCount: clip.clearedCount,
        pixels: clip.pixels,
        paste: pasteResult
      };
    }

    function pasteRegion(dx, dy, clipPixels, opts) {
      const source = clipPixels || (state.clipboard && state.clipboard.pixels);
      if (!source || !source.length) {
        throw new Error('Clipboard is empty. Run scissor first.');
      }
      pushHistory();
      const res = Brushes.applyPaste(state.pixels, state.width, state.height, dx, dy, source, opts);
      notify('paint:paste', res);
      return res;
    }

    function paintText(x, y, text, opts) {
      if (!Font || typeof Font.applyText !== 'function') {
        throw new Error('Font module is not available.');
      }
      const o = Object.assign({}, opts || {});
      o.color = Schemas.normalizeColorIndex(o.color !== undefined ? o.color : state.activeColor, state.activeColor);
      pushHistory();
      const res = Font.applyText(state.pixels, state.width, state.height, x, y, text, o);
      notify('paint:text', res);
      return res;
    }

    function resizeCanvas(newWidth, newHeight, fillColor) {
      const w = Math.floor(Number(newWidth));
      const h = Math.floor(Number(newHeight));
      if (!Number.isFinite(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION) {
        throw new Error(`Invalid canvas width ${newWidth}. Must be ${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}.`);
      }
      if (!Number.isFinite(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
        throw new Error(`Invalid canvas height ${newHeight}. Must be ${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}.`);
      }
      const bg = Schemas.normalizeColorIndex(fillColor !== undefined ? fillColor : state.bgColor, 0);
      pushHistory();
      const next = Schemas.buildPixelGrid(w, h, bg);
      const copyH = Math.min(state.height, h);
      const copyW = Math.min(state.width, w);
      for (let y = 0; y < copyH; y++) {
        for (let x = 0; x < copyW; x++) {
          next[y][x] = state.pixels[y][x];
        }
      }
      state.width = w;
      state.height = h;
      state.pixels = next;
      if (backingStore) {
        backingStore.createNewFile(state.dbName, w, h);
      }
      notify('canvas:resize', { width: w, height: h });
      return { width: w, height: h, bgColor: bg };
    }

    function clearCanvas(colorIndex) {
      const c = Schemas.normalizeColorIndex(colorIndex !== undefined ? colorIndex : state.bgColor, 0);
      pushHistory();
      state.pixels = Schemas.buildPixelGrid(state.width, state.height, c);
      notify('canvas:clear', { color: c });
      return { width: state.width, height: state.height, color: c };
    }

    function getColorHistogram() {
      const counts = new Array(10).fill(0);
      for (let y = 0; y < state.height; y++) {
        const row = state.pixels[y];
        for (let x = 0; x < state.width; x++) {
          const v = row[x];
          if (v >= 0 && v <= 9) counts[v]++;
        }
      }
      return counts;
    }

    /* -------------------------------------------------------------------------
       BEJSON 105 / MFDB-140 Builders (Release 320 Shared Core)
       ------------------------------------------------------------------------- */
    function buildPaintMetaDoc() {
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['paint_meta'],
        Fields: withFieldUuids(Schemas.PAINT_META_FIELDS, 'a1050001'),
        Values: [[
          makeDeterministicUuid('b1050001', '1051', 1),
          state.paintUuid,
          state.dbName,
          state.width,
          state.height,
          state.bgColor,
          state.activeColor,
          state.activeBrush,
          state.activeBrushSize,
          state.canvasMode,
          Schemas.SCHEMA_VERSION,
          state.updatedAt
        ]]
      };
    }

    function buildPaintPaletteDoc() {
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['paint_palette'],
        Fields: withFieldUuids(Schemas.PAINT_PALETTE_FIELDS, 'a1050002'),
        Values: Schemas.buildPaletteRows().map(function (r, idx) {
          return [makeDeterministicUuid('b1050002', '1051', idx + 1)].concat(r);
        })
      };
    }

    function buildPaintPixelsDoc() {
      const vals = new Array(state.pixels.length);
      for (let y = 0; y < state.pixels.length; y++) {
        vals[y] = [makeDeterministicUuid('b1050003', '1051', y + 1)].concat(state.pixels[y]);
      }
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['paint_pixels'],
        Fields: withFieldUuids(Schemas.buildPixelFields(state.width), 'a1050003'),
        Values: vals
      };
    }

    function buildMfdbManifestDoc() {
      const manifestFields = [
        { name: 'entity_name', type: 'string' },
        { name: 'file_path', type: 'string' },
        { name: 'description', type: 'string' },
        { name: 'record_count', type: 'integer' },
        { name: 'schema_version', type: 'string' },
        { name: 'primary_key', type: 'string' }
      ];
      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        DB_Name: state.dbName,
        MFDB_Version: '1.40',
        App_Family: Schemas.FAMILY_NAME,
        Records_Type: ['MFDB_Manifest'],
        Fields: withFieldUuids(manifestFields, 'a1050000'),
        Values: [
          [makeDeterministicUuid('b1050000', '1051', 1), 'paint_meta', 'data/paint_meta.bejson', 'Canvas_Paint metadata', 1, '105', 'paint_uuid'],
          [makeDeterministicUuid('b1050000', '1051', 2), 'paint_palette', 'data/paint_palette.bejson', 'Canvas_Paint 0-9 palette', Schemas.PAINT_PALETTE.length, '105', 'color_index'],
          [makeDeterministicUuid('b1050000', '1051', 3), 'paint_pixels', 'data/paint_pixels.bejson', 'Positional pixel matrix', state.height, '105', 'x_0']
        ]
      };
    }

    function exportMfdb140() {
      const manifestDoc = buildMfdbManifestDoc();
      const metaDoc = buildPaintMetaDoc();
      const paletteDoc = buildPaintPaletteDoc();
      const pixelsDoc = buildPaintPixelsDoc();

      const files = [
        { rel: '105a.mfdb.bejson', name: '105a.mfdb.bejson', ext: '.bejson', content: serializeBejsonViaCore(manifestDoc) },
        { rel: 'data/paint_meta.bejson', name: 'paint_meta.bejson', ext: '.bejson', content: serializeBejsonViaCore(metaDoc) },
        { rel: 'data/paint_palette.bejson', name: 'paint_palette.bejson', ext: '.bejson', content: serializeBejsonViaCore(paletteDoc) },
        { rel: 'data/paint_pixels.bejson', name: 'paint_pixels.bejson', ext: '.bejson', content: serializePixelEntityDoc(pixelsDoc) }
      ];

      const chunkFields = (CanvasCore && CanvasCore.CHUNKED_105A_FIELDS) ? CanvasCore.CHUNKED_105A_FIELDS : [
        { name: 'File_Name', type: 'string' },
        { name: 'File_Extension', type: 'string' },
        { name: 'File_Content', type: 'string' },
        { name: 'File_Version', type: 'string' },
        { name: 'File_Hash', type: 'string' },
        { name: 'Relative_Path', type: 'string' },
        { name: 'Is_Binary', type: 'boolean' },
        { name: 'Is_Mounted', type: 'boolean' }
      ];

      const values = files.map(function (f, idx) {
        return [
          makeDeterministicUuid('c1050000', '1051', idx + 1),
          f.name,
          f.ext,
          f.content,
          String(state.packageVersion),
          sha256(f.content),
          f.rel,
          false,
          false
        ];
      });

      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        DB_Name: state.dbName,
        App_Family: Schemas.FAMILY_NAME,
        MFDB_Schema_Version: CanvasCore ? CanvasCore.MFDB_CHUNK_SCHEMA_VERSION : '1.40',
        Package_Version: String(state.packageVersion),
        Exported_At: getIsoTimestamp(),
        Records_Type: ['105_Chunk'],
        Fields: withFieldUuids(chunkFields, 'a1050009'),
        Values: values
      };
    }

    function importMfdb140(rawInput) {
      let pkg;
      try {
        pkg = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput;
      } catch (err) {
        return { ok: false, errors: ['Invalid JSON syntax: ' + err.message] };
      }

      const check = PaintValidator.validatePaintPackage(pkg);
      if (!check.valid) {
        return { ok: false, errors: check.errors, warnings: check.warnings };
      }

      const fm = getFieldMapSafe(pkg);
      const relIdx = fm['Relative_Path'];
      const contentIdx = fm['File_Content'];
      const fileMap = Object.create(null);
      (pkg.Values || []).forEach(function (row) {
        const rel = String(row[relIdx] || '').replace(/\\/g, '/');
        fileMap[rel] = String(row[contentIdx] || '');
      });

      const manifest = JSON.parse(fileMap['105a.mfdb.bejson']);
      const mFm = getFieldMapSafe(manifest);
      const entityPaths = Object.create(null);
      (manifest.Values || []).forEach(function (r) {
        entityPaths[String(r[mFm['entity_name']])] = String(r[mFm['file_path']] || '').replace(/\\/g, '/');
      });

      const metaDoc = JSON.parse(fileMap[entityPaths['paint_meta']]);
      const pixelsDoc = JSON.parse(fileMap[entityPaths['paint_pixels']]);
      const metaFm = getFieldMapSafe(metaDoc);
      const metaRow = metaDoc.Values[0];

      const w = Number(metaRow[metaFm['canvas_width']]);
      const h = Number(metaRow[metaFm['canvas_height']]);

      state.paintUuid = String(metaRow[metaFm['paint_uuid']] || uuid());
      state.dbName = sanitizeDbName(metaRow[metaFm['db_name']] || pkg.DB_Name || 'imported_paint');
      state.width = w;
      state.height = h;
      state.bgColor = Schemas.normalizeColorIndex(metaRow[metaFm['bg_color_index']], 0);
      state.activeColor = Schemas.normalizeColorIndex(metaRow[metaFm['active_color']], 1);
      state.activeBrush = Schemas.normalizeBrushType(metaRow[metaFm['active_brush']], 'round');
      state.activeBrushSize = Math.max(1, Number(metaRow[metaFm['active_brush_size']]) || 3);
      state.canvasMode = Number(metaRow[metaFm['canvas_mode']]) || 0;
      state.updatedAt = String(metaRow[metaFm['updated_at']] || getIsoTimestamp());
      state.pixels = extractPixelMatrix(pixelsDoc);
      state.history = [];
      state.future = [];
      state.isInitialized = true;

      if (backingStore) {
        backingStore.createNewFile(state.dbName, w, h);
      }

      notify('file:import');
      return { ok: true, dbName: state.dbName, width: w, height: h, warnings: check.warnings || [] };
    }

    function exportPixelSchema() {
      const doc = buildPaintPixelsDoc();
      const check = PaintValidator.validatePixelEntityDoc(doc, state.width, state.height);
      if (!check.valid) {
        throw new Error('Pixel schema validation failed: ' + check.errors.join(' | '));
      }
      return doc;
    }

    function importPixelSchema(rawInput, fallbackName) {
      let doc;
      try {
        doc = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput;
      } catch (err) {
        return { ok: false, errors: ['Invalid JSON syntax: ' + err.message] };
      }
      const check = PaintValidator.validatePixelEntityDoc(doc);
      if (!check.valid) {
        return { ok: false, errors: check.errors, warnings: check.warnings };
      }
      const w = doc.Fields.length;
      const h = doc.Values.length;
      state.paintUuid = uuid();
      state.dbName = sanitizeDbName(fallbackName || doc.DB_Name || state.dbName || 'imported_pixels');
      state.width = w;
      state.height = h;
      state.pixels = extractPixelMatrix(doc);
      state.history = [];
      state.future = [];
      state.isInitialized = true;
      if (backingStore) {
        backingStore.createNewFile(state.dbName, w, h);
      }
      notify('file:import');
      return { ok: true, format: 'pixels', dbName: state.dbName, width: w, height: h, warnings: check.warnings || [] };
    }

    function importSchemaAuto(rawInput, fallbackName) {
      let parsed;
      try {
        parsed = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput;
      } catch (err) {
        return { ok: false, errors: ['Invalid JSON syntax: ' + err.message] };
      }
      const fNames = Array.isArray(parsed && parsed.Fields) ? parsed.Fields.map(function (f) { return f && f.name; }) : [];
      const isMfdbPkg = (fNames.indexOf('Relative_Path') !== -1 && fNames.indexOf('File_Content') !== -1) || Boolean(parsed && parsed.MFDB_Schema_Version);
      if (isMfdbPkg) {
        const res = importMfdb140(parsed);
        if (res.ok) res.format = 'mfdb140';
        return res;
      }
      return importPixelSchema(parsed, fallbackName);
    }

    function stampSchemaAuto(rawInput, dx, dy, opts) {
      const tempStore = createPaintStore({ width: 1, height: 1 });
      const res = tempStore.importSchemaAuto(rawInput, 'stamp');
      if (!res.ok) {
        throw new Error('Stamp schema validation failed: ' + (res.errors || []).join(' | '));
      }
      const pasteRes = pasteRegion(dx, dy, tempStore.state.pixels, opts);
      return {
        format: res.format,
        stampWidth: tempStore.state.width,
        stampHeight: tempStore.state.height,
        changedCount: pasteRes.changedCount,
        bounds: pasteRes.bounds
      };
    }

    function exportPngBuffer(scale) {
      if (!PngCodec || typeof PngCodec.encodePixelsToPngBuffer !== 'function') {
        throw new Error('PNG encoder module is not available.');
      }
      return PngCodec.encodePixelsToPngBuffer(state.pixels, state.width, state.height, scale || 1);
    }

    return {
      state: state,
      backingStore: backingStore,
      subscribe: subscribe,
      notify: notify,
      createNewFile: createNewFile,
      setActiveColor: setActiveColor,
      setActiveBrush: setActiveBrush,
      setActiveBrushSize: setActiveBrushSize,
      getPixel: getPixel,
      setPixel: setPixel,
      getRowRecord: getRowRecord,
      paintDot: paintDot,
      paintLine: paintLine,
      paintStroke: paintStroke,
      paintRect: paintRect,
      paintCircle: paintCircle,
      floodFill: floodFill,
      bucketFill: floodFill,
      scissorRegion: scissorRegion,
      pasteRegion: pasteRegion,
      paintText: paintText,
      resizeCanvas: resizeCanvas,
      clearCanvas: clearCanvas,
      getColorHistogram: getColorHistogram,
      undo: undo,
      redo: redo,
      buildPaintMetaDoc: buildPaintMetaDoc,
      buildPaintPaletteDoc: buildPaintPaletteDoc,
      buildPaintPixelsDoc: buildPaintPixelsDoc,
      buildMfdbManifestDoc: buildMfdbManifestDoc,
      exportMfdb140: exportMfdb140,
      importMfdb140: importMfdb140,
      exportPixelSchema: exportPixelSchema,
      importPixelSchema: importPixelSchema,
      importSchemaAuto: importSchemaAuto,
      stampSchemaAuto: stampSchemaAuto,
      exportPngBuffer: exportPngBuffer
    };
  }

  /* ---------------------------------------------------------------------------
     Node.js File I/O — Strictly via MfdbCore & Chunking (MFDB140Archive)
     --------------------------------------------------------------------------- */
  let tempSeq = 0;

  function writePaintStoreToFileViaCore(targetPath, store) {
    if (!fs || !path || !os || !Core || !MfdbCore || !Chunking) {
      throw new Error('Core MFDB/Chunking file writers require Node.js.');
    }
    const modelCheck = PaintValidator.validatePaintModel(store.state);
    if (!modelCheck.valid) {
      throw new Error(`Paint model validation failed: ${modelCheck.errors.join(' | ')}`);
    }

    const resolvedDest = path.resolve(targetPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }

    const wsDir = path.join(os.tmpdir(), `cpaint_mfdb_${process.pid}_${Date.now()}_${++tempSeq}`);
    try {
      const entityDefs = [
        {
          name: 'paint_meta',
          file_path: 'data/paint_meta.bejson',
          description: 'Canvas_Paint metadata and active brush settings',
          primary_key: 'paint_uuid',
          fields: withFieldUuids(Schemas.PAINT_META_FIELDS, 'a1050001'),
          format_version: '105'
        },
        {
          name: 'paint_palette',
          file_path: 'data/paint_palette.bejson',
          description: 'Canvas_Paint 0-9 integer color palette',
          primary_key: 'color_index',
          fields: withFieldUuids(Schemas.PAINT_PALETTE_FIELDS, 'a1050002'),
          format_version: '105'
        },
        {
          name: 'paint_pixels',
          file_path: 'data/paint_pixels.bejson',
          description: 'Positional pixel matrix (Y=record index, X=column index, values 0..9)',
          primary_key: 'x_0',
          fields: withFieldUuids(Schemas.buildPixelFields(store.state.width), 'a1050003'),
          format_version: '105'
        }
      ];

      const manifestPath = MfdbCore.mfdb_core_create_database(
        wsDir,
        store.state.dbName,
        entityDefs,
        { mfdb_version: '1.40', author: Schemas.FORMAT_CREATOR }
      );

      const metaDoc = store.buildPaintMetaDoc();
      MfdbCore.mfdb_core_add_entity_record_105(manifestPath, 'paint_meta', metaDoc.Values[0].slice(1), true);

      const paletteRows = Schemas.buildPaletteRows();
      for (let i = 0; i < paletteRows.length; i++) {
        MfdbCore.mfdb_core_add_entity_record_105(manifestPath, 'paint_palette', paletteRows[i], true);
      }

      const pixelsDoc = store.buildPaintPixelsDoc();
      const pixelsDest = path.join(wsDir, 'data', 'paint_pixels.bejson');
      fs.writeFileSync(pixelsDest, serializePixelEntityDoc(pixelsDoc), 'utf8');

      const manifestDoc = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const mFm = getFieldMapSafe(manifestDoc);
      const entIdx = mFm['entity_name'];
      const rcIdx = mFm['record_count'];
      if (entIdx !== undefined && rcIdx !== undefined) {
        for (let i = 0; i < manifestDoc.Values.length; i++) {
          if (manifestDoc.Values[i][entIdx] === 'paint_pixels') {
            manifestDoc.Values[i][rcIdx] = store.state.height;
          }
        }
        fs.writeFileSync(manifestPath, serializeBejsonViaCore(manifestDoc), 'utf8');
      }

      const seedPkg = Chunking.bejsonCoreChunkingCreateMfdb140Package(wsDir, store.state.dbName);
      const pkgCheck = PaintValidator.validatePaintPackage(seedPkg);
      if (!pkgCheck.valid) {
        throw new Error(`MFDB-140 package validation failed: ${pkgCheck.errors.join(' | ')}`);
      }

      const lockFile = path.join(wsDir, Chunking.LOCK_FILE_140);
      fs.writeFileSync(lockFile, Core.bejson_core_serialize({
        pid: process.pid,
        mounted_at: new Date().toISOString(),
        original_hash: '',
        chunk_doc_path: resolvedDest,
        workspace_dir: wsDir
      }), 'utf8');

      Chunking.MFDB140Archive.commit(wsDir, resolvedDest, true);
      Chunking.MFDB140Archive.unmount(wsDir, true);
      return resolvedDest;
    } finally {
      if (fs.existsSync(wsDir)) {
        try { fs.rmSync(wsDir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
      }
    }
  }

  function loadPaintStoreFromFileViaCore(targetPath, store) {
    if (!fs || !path || !os || !MfdbCore || !Chunking) {
      throw new Error('Core MFDB/Chunking file readers require Node.js.');
    }
    const resolvedSrc = path.resolve(targetPath);
    if (!fs.existsSync(resolvedSrc)) {
      throw new Error(`Paint MFDB-140 file not found: ${resolvedSrc}`);
    }
    // Validate-Before-Mount (Red Team Fix #1)
    const rawPkg = JSON.parse(fs.readFileSync(resolvedSrc, 'utf8'));
    const preCheck = PaintValidator.validatePaintPackage(rawPkg);
    if (!preCheck.valid) {
      throw new Error(`Import validation failed: ${preCheck.errors.join(' | ')}`);
    }
    const targetStore = store || createPaintStore();
    const res = targetStore.importMfdb140(rawPkg);
    if (!res.ok) {
      throw new Error(`Import validation failed: ${res.errors.join(' | ')}`);
    }
    return { manifestPath: resolvedSrc, store: targetStore };
  }

  function _unusedLegacyMountCleanup() {
    const wsDir = '';
    try { return wsDir; } finally {
      if (fs.existsSync(wsDir)) {
        try { fs.rmSync(wsDir, { recursive: true, force: true }); } catch (_) { /* ignore */ }
      }
    }
  }

  function writePixelSchemaToFile(targetPath, store) {
    if (!fs || !path) {
      throw new Error('Pixel schema file export requires Node.js.');
    }
    const resolvedDest = path.resolve(targetPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const doc = store.exportPixelSchema();
    const content = serializePixelEntityDoc(doc);
    const rnd = Math.random().toString(16).slice(2, 10);
    const tmp = `${resolvedDest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
    try {
      fs.writeFileSync(tmp, content, 'utf8');
      fs.renameSync(tmp, resolvedDest);
    } catch (err) {
      if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
      throw err;
    }
    return { path: resolvedDest, bytes: Buffer.byteLength(content, 'utf8'), width: store.state.width, height: store.state.height };
  }

  function loadSchemaAutoFromFile(srcPath, store) {
    if (!fs || !path) {
      throw new Error('Schema file import requires Node.js.');
    }
    const resolvedSrc = path.resolve(srcPath);
    if (!fs.existsSync(resolvedSrc)) {
      throw new Error(`Schema image file not found: ${resolvedSrc}`);
    }
    const rawText = fs.readFileSync(resolvedSrc, 'utf8');
    const parsed = JSON.parse(rawText);
    const fNames = Array.isArray(parsed && parsed.Fields) ? parsed.Fields.map(function (f) { return f && f.name; }) : [];
    const isMfdbPkg = (fNames.indexOf('Relative_Path') !== -1 && fNames.indexOf('File_Content') !== -1) || Boolean(parsed && parsed.MFDB_Schema_Version);
    const targetStore = store || createPaintStore();
    if (isMfdbPkg) {
      const loaded = loadPaintStoreFromFileViaCore(resolvedSrc, targetStore);
      return { format: 'mfdb140', store: loaded.store };
    }
    const fallbackName = path.basename(resolvedSrc).replace(/\.paint\.bejson$|\.bejson$|\.json$/i, '');
    const res = targetStore.importPixelSchema(parsed, fallbackName);
    if (!res.ok) {
      throw new Error('Pixel schema import failed: ' + res.errors.join(' | '));
    }
    return { format: 'pixels', store: targetStore };
  }

  function exportPaintStoreToPngFile(targetPngPath, store, scale) {
    if (!fs || !path) {
      throw new Error('PNG file export requires Node.js.');
    }
    const resolvedDest = path.resolve(targetPngPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) {
      fs.mkdirSync(destDir, { recursive: true });
    }
    const pngBuf = store.exportPngBuffer(scale || 1);
    const rnd = Math.random().toString(16).slice(2, 10);
    const tmp = `${resolvedDest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
    try {
      fs.writeFileSync(tmp, pngBuf);
      fs.renameSync(tmp, resolvedDest);
    } catch (err) {
      if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
      throw err;
    }
    return { path: resolvedDest, bytes: pngBuf.length };
  }

  const PaintCoreExports = {
    VERSION: '1.1.0',
    createPaintStore: createPaintStore,
    writePaintStoreToFileViaCore: writePaintStoreToFileViaCore,
    loadPaintStoreFromFileViaCore: loadPaintStoreFromFileViaCore,
    writePixelSchemaToFile: writePixelSchemaToFile,
    loadSchemaAutoFromFile: loadSchemaAutoFromFile,
    exportPaintStoreToPngFile: exportPaintStoreToPngFile,
    serializePixelEntityDoc: serializePixelEntityDoc
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintCoreExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_CORE = PaintCoreExports;
  }
})();
