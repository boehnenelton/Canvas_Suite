/**
 * Library:        lib_bejson_Canvas_Paint_anim.js
 * Family:         Canvas_Paint
 * Description:    Multi-frame animation engine built on immutable CanvasCore and
 *                 Canvas_Paint primitives. Stores each animation frame as its own
 *                 BEJSON 105 pixel-matrix entity (data/frame_NNN.bejson) with
 *                 per-frame millisecond time delays in data/anim_frames.bejson,
 *                 packaged into a single MFDB-140 file (.anim.mfdb140.bejson).
 *                 Supports frame switching, copying from any frame to the next,
 *                 all paint brushes/tools on the active frame, schema import/export,
 *                 PNG sequence export, and Animated GIF89a export.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  a9c3f1d7-2e44-4b8a-8150-3c9f6e1b2d82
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

  const GifCodec = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_gif.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_GIF : null);

  const PaintCore = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_CORE : null);

  const DEFAULT_DELAY_MS = 100;
  const MIN_DELAY_MS = 10;
  const MAX_DELAY_MS = 600000;
  const MAX_FRAMES = 512;

  const ANIM_META_FIELDS = Object.freeze([
    { name: 'anim_uuid', type: 'string' },
    { name: 'db_name', type: 'string' },
    { name: 'canvas_width', type: 'integer' },
    { name: 'canvas_height', type: 'integer' },
    { name: 'bg_color_index', type: 'integer' },
    { name: 'active_frame_index', type: 'integer' },
    { name: 'default_delay_ms', type: 'integer' },
    { name: 'loop_count', type: 'integer' },
    { name: 'active_color', type: 'integer' },
    { name: 'active_brush', type: 'string' },
    { name: 'active_brush_size', type: 'integer' },
    { name: 'schema_version', type: 'string' },
    { name: 'updated_at', type: 'string' }
  ]);

  const ANIM_FRAMES_FIELDS = Object.freeze([
    { name: 'frame_index', type: 'integer' },
    { name: 'frame_id', type: 'string' },
    { name: 'frame_name', type: 'string' },
    { name: 'entity_name', type: 'string' },
    { name: 'file_path', type: 'string' },
    { name: 'delay_ms', type: 'integer' },
    { name: 'created_at', type: 'string' }
  ]);

  function getIsoTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function uuid() {
    return (CanvasCore && typeof CanvasCore.generateUuidV4 === 'function')
      ? CanvasCore.generateUuidV4()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
          const r = (Math.random() * 16) | 0;
          return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
        });
  }

  function sha256(str) {
    return (CanvasCore && typeof CanvasCore.sha256Hex === 'function') ? CanvasCore.sha256Hex(str) : '';
  }

  function sanitizeDbName(name) {
    return (CanvasCore && typeof CanvasCore.sanitizeDbName === 'function')
      ? CanvasCore.sanitizeDbName(name)
      : (String(name || 'untitled_anim').replace(/[^a-zA-Z0-9_-]+/g, '_') || 'untitled_anim');
  }

  function normalizeDelayMs(raw, fallback) {
    const fb = Number.isInteger(fallback) ? fallback : DEFAULT_DELAY_MS;
    if (raw === undefined || raw === null || raw === '') return fb;
    const n = Math.floor(Number(raw));
    if (!Number.isFinite(n) || n < MIN_DELAY_MS || n > MAX_DELAY_MS) {
      throw new Error(`Invalid delay_ms "${raw}". Must be ${MIN_DELAY_MS}..${MAX_DELAY_MS} ms.`);
    }
    return n;
  }

  function clonePixels(pixels) {
    const out = new Array(pixels.length);
    for (let y = 0; y < pixels.length; y++) out[y] = pixels[y].slice();
    return out;
  }

  function frameEntityName(idx) {
    return 'frame_' + String(idx).padStart(3, '0');
  }

  function isSafeRelativePath(rel) {
    const s = String(rel || '');
    if (!s || s.includes('\0') || s.startsWith('/') || s.startsWith('\\') || /^[a-zA-Z]:/.test(s)) {
      return false;
    }
    const parts = s.replace(/\\/g, '/').split('/');
    for (let i = 0; i < parts.length; i++) {
      if (parts[i] === '..' || parts[i] === '.') return false;
    }
    return true;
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

  /* ---------------------------------------------------------------------------
     Animation Package Validator (Validate-Before-Mount + Path Traversal Guard)
     --------------------------------------------------------------------------- */
  function validateAnimPackage(pkg) {
    const errors = [];
    const warnings = [];
    if (!pkg || typeof pkg !== 'object') {
      return { valid: false, errors: ['MFDB-140 package must be a JSON object.'], warnings: warnings };
    }

    const fm = getFieldMapSafe(pkg);
    const relIdx = fm['Relative_Path'];
    const contentIdx = fm['File_Content'];
    const hashIdx = fm['File_Hash'];
    if (relIdx === undefined || contentIdx === undefined) {
      return { valid: false, errors: ['MFDB-140 package missing Relative_Path or File_Content.'], warnings: warnings };
    }

    const fileMap = Object.create(null);
    const rows = Array.isArray(pkg.Values) ? pkg.Values : [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rel = String(row[relIdx] || '').replace(/\\/g, '/');
      if (!isSafeRelativePath(rel)) {
        errors.push(`Unsafe chunk Relative_Path rejected: "${rel}".`);
        continue;
      }
      const content = String(row[contentIdx] || '');
      fileMap[rel] = content;
      if (hashIdx !== undefined && row[hashIdx] && CanvasCore && typeof CanvasCore.sha256Hex === 'function') {
        if (CanvasCore.sha256Hex(content) !== String(row[hashIdx])) {
          errors.push(`SHA-256 mismatch for chunk "${rel}".`);
        }
      }
    }
    if (errors.length) return { valid: false, errors: errors, warnings: warnings };

    if (!fileMap['105a.mfdb.bejson']) {
      return { valid: false, errors: ['Missing required 105a.mfdb.bejson manifest.'], warnings: warnings };
    }

    let manifest;
    try { manifest = JSON.parse(fileMap['105a.mfdb.bejson']); } catch (e) {
      return { valid: false, errors: ['Corrupt manifest JSON: ' + e.message], warnings: warnings };
    }

    const mFm = getFieldMapSafe(manifest);
    const entityFiles = Object.create(null);
    (manifest.Values || []).forEach(function (r) {
      const fp = String(r[mFm['file_path']] || '').replace(/\\/g, '/');
      if (!isSafeRelativePath(fp)) {
        errors.push(`Unsafe manifest file_path rejected: "${fp}".`);
      } else {
        entityFiles[String(r[mFm['entity_name']])] = fp;
      }
    });
    if (errors.length) return { valid: false, errors: errors, warnings: warnings };

    if (!entityFiles['anim_meta'] || !fileMap[entityFiles['anim_meta']]) {
      errors.push('Missing required entity "anim_meta".');
    }
    if (!entityFiles['anim_frames'] || !fileMap[entityFiles['anim_frames']]) {
      errors.push('Missing required entity "anim_frames".');
    }
    if (errors.length) return { valid: false, errors: errors, warnings: warnings };

    let metaDoc, framesDoc;
    try {
      metaDoc = JSON.parse(fileMap[entityFiles['anim_meta']]);
      framesDoc = JSON.parse(fileMap[entityFiles['anim_frames']]);
    } catch (e) {
      return { valid: false, errors: ['Corrupt animation entity JSON: ' + e.message], warnings: warnings };
    }

    const metaFm = getFieldMapSafe(metaDoc);
    const metaRow = metaDoc.Values && metaDoc.Values[0];
    if (!metaRow) return { valid: false, errors: ['anim_meta has no records.'], warnings: warnings };

    const w = Number(metaRow[metaFm['canvas_width']]);
    const h = Number(metaRow[metaFm['canvas_height']]);
    if (!Number.isInteger(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION ||
        !Number.isInteger(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
      errors.push(`Invalid animation dimensions ${w}x${h}.`);
    }

    const fFm = getFieldMapSafe(framesDoc);
    const fRows = Array.isArray(framesDoc.Values) ? framesDoc.Values : [];
    if (fRows.length < 1 || fRows.length > MAX_FRAMES) {
      errors.push(`Invalid frame count: ${fRows.length} (must be 1..${MAX_FRAMES}).`);
    }

    if (errors.length === 0) {
      for (let i = 0; i < fRows.length; i++) {
        const fIdx = fRows[i][fFm['frame_index']];
        if (!Number.isInteger(fIdx) || fIdx !== i) {
          errors.push(`Frame row ${i} has non-sequential frame_index "${fIdx}" (expected ${i}).`);
          break;
        }
        const fDelay = fRows[i][fFm['delay_ms']];
        if (!Number.isInteger(fDelay) || fDelay < MIN_DELAY_MS || fDelay > MAX_DELAY_MS) {
          errors.push(`Frame ${i} has invalid delay_ms "${fDelay}" (must be ${MIN_DELAY_MS}..${MAX_DELAY_MS}).`);
          break;
        }
        const fp = String(fRows[i][fFm['file_path']] || '').replace(/\\/g, '/');
        if (!isSafeRelativePath(fp) || !fileMap[fp]) {
          errors.push(`Frame ${i} missing or unsafe file_path "${fp}".`);
          break;
        }
        const eName = String(fRows[i][fFm['entity_name']] || '');
        if (!eName || entityFiles[eName] !== fp) {
          errors.push(`Frame ${i} entity "${eName}" not registered with matching file_path "${fp}" in manifest.`);
          break;
        }
        let pixDoc;
        try { pixDoc = JSON.parse(fileMap[fp]); } catch (e) {
          errors.push(`Frame ${i} JSON corrupt: ${e.message}`);
          break;
        }
        const check = PaintValidator.validatePixelEntityDoc(pixDoc, w, h);
        if (!check.valid) {
          errors.push(`Frame ${i} invalid: ${check.errors.join('; ')}`);
          break;
        }
      }
    }

    return { valid: errors.length === 0, errors: errors, warnings: warnings };
  }

  /* ---------------------------------------------------------------------------
     Animation Store Factory (Built on Immutable CanvasCore)
     --------------------------------------------------------------------------- */
  function createAnimStore(options) {
    const opts = options || {};
    const width = Math.floor(Number(opts.width || Schemas.DEFAULT_WIDTH));
    const height = Math.floor(Number(opts.height || Schemas.DEFAULT_HEIGHT));
    const bgColor = Schemas.normalizeColorIndex(opts.bgColor !== undefined ? opts.bgColor : 0, 0);
    const defaultDelayMs = normalizeDelayMs(opts.delayMs, DEFAULT_DELAY_MS);
    const loopCount = (opts.loopCount !== undefined && Number.isInteger(Number(opts.loopCount)) && Number(opts.loopCount) >= 0)
      ? Number(opts.loopCount)
      : 0;

    const backingStore = CanvasCore
      ? CanvasCore.createCanvasStore({
          canvasMode: opts.canvasMode !== undefined ? Number(opts.canvasMode) : 1,
          worldWidth: opts.worldWidth !== undefined ? Number(opts.worldWidth) : width,
          worldHeight: opts.worldHeight !== undefined ? Number(opts.worldHeight) : height,
          strictImport: true,
          validator: { bejson: CoreValidator, mfdb: MfdbValidator }
        })
      : null;

    if (backingStore) {
      backingStore.createNewFile(opts.name || 'untitled_anim', width, height);
    }

    const state = {
      animUuid: uuid(),
      dbName: sanitizeDbName(opts.name || 'untitled_anim'),
      width: width,
      height: height,
      bgColor: bgColor,
      defaultDelayMs: defaultDelayMs,
      loopCount: loopCount,
      activeFrameIndex: 0,
      activeColor: Schemas.normalizeColorIndex(opts.activeColor !== undefined ? opts.activeColor : 1, 1),
      activeBrush: Schemas.normalizeBrushType(opts.activeBrush || 'round', 'round'),
      activeBrushSize: Math.max(1, Math.floor(Number(opts.activeBrushSize || 3))),
      packageVersion: 1,
      updatedAt: getIsoTimestamp(),
      frames: [
        {
          id: uuid(),
          name: 'Frame 0',
          delayMs: defaultDelayMs,
          createdAt: getIsoTimestamp(),
          pixels: Schemas.buildPixelGrid(width, height, bgColor)
        }
      ]
    };

    function getActiveFrame() {
      return state.frames[state.activeFrameIndex];
    }

    function assertFrameIndex(idx) {
      const i = Math.floor(Number(idx));
      if (!Number.isInteger(i) || i < 0 || i >= state.frames.length) {
        throw new Error(`Frame index ${idx} out of range (0..${state.frames.length - 1}).`);
      }
      return i;
    }

    function selectFrame(idx) {
      state.activeFrameIndex = assertFrameIndex(idx);
      state.updatedAt = getIsoTimestamp();
      return state.activeFrameIndex;
    }

    function nextFrame() {
      state.activeFrameIndex = (state.activeFrameIndex + 1) % state.frames.length;
      state.updatedAt = getIsoTimestamp();
      return state.activeFrameIndex;
    }

    function prevFrame() {
      state.activeFrameIndex = (state.activeFrameIndex - 1 + state.frames.length) % state.frames.length;
      state.updatedAt = getIsoTimestamp();
      return state.activeFrameIndex;
    }

    /**
     * Add a new frame — blank OR copied from `opts.copyFrom` (index or 'current').
     * Inserts right after the active frame by default (or at `insertAt`), and switches to it.
     */
    function addFrame(frameOpts) {
      if (state.frames.length >= MAX_FRAMES) {
        throw new Error(`Maximum frame limit (${MAX_FRAMES}) reached.`);
      }
      const o = frameOpts || {};
      let pixels;
      let copiedFrom = null;
      if (o.copyFrom !== undefined && o.copyFrom !== null && o.copyFrom !== false) {
        const srcIdx = (o.copyFrom === true || o.copyFrom === 'current')
          ? state.activeFrameIndex
          : assertFrameIndex(o.copyFrom);
        pixels = clonePixels(state.frames[srcIdx].pixels);
        copiedFrom = srcIdx;
      } else {
        const bg = Schemas.normalizeColorIndex(o.bgColor !== undefined ? o.bgColor : state.bgColor, 0);
        pixels = Schemas.buildPixelGrid(state.width, state.height, bg);
      }

      const delayMs = normalizeDelayMs(
        o.delayMs !== undefined ? o.delayMs : (copiedFrom !== null ? state.frames[copiedFrom].delayMs : state.defaultDelayMs),
        state.defaultDelayMs
      );
      const insertAt = (o.insertAt !== undefined && o.insertAt !== null)
        ? Math.max(0, Math.min(state.frames.length, Math.floor(Number(o.insertAt))))
        : (state.activeFrameIndex + 1);

      const newFrame = {
        id: uuid(),
        name: String(o.name || ('Frame ' + state.frames.length)),
        delayMs: delayMs,
        createdAt: getIsoTimestamp(),
        pixels: pixels
      };
      state.frames.splice(insertAt, 0, newFrame);
      state.activeFrameIndex = insertAt;
      state.updatedAt = getIsoTimestamp();
      return { index: insertAt, frame: newFrame, copiedFrom: copiedFrom };
    }

    function duplicateFrame(srcIdx, frameOpts) {
      const idx = (srcIdx !== undefined && srcIdx !== null) ? assertFrameIndex(srcIdx) : state.activeFrameIndex;
      const o = Object.assign({}, frameOpts || {}, {
        copyFrom: idx,
        insertAt: (frameOpts && frameOpts.insertAt !== undefined) ? frameOpts.insertAt : (idx + 1)
      });
      return addFrame(o);
    }

    function copyFramePixels(srcIdx, dstIdx) {
      const s = assertFrameIndex(srcIdx);
      const d = assertFrameIndex(dstIdx);
      state.frames[d].pixels = clonePixels(state.frames[s].pixels);
      state.updatedAt = getIsoTimestamp();
      return { from: s, to: d };
    }

    function deleteFrame(idx) {
      if (state.frames.length <= 1) {
        throw new Error('Cannot delete the only remaining frame.');
      }
      const target = (idx !== undefined && idx !== null) ? assertFrameIndex(idx) : state.activeFrameIndex;
      state.frames.splice(target, 1);
      if (state.activeFrameIndex >= state.frames.length) {
        state.activeFrameIndex = state.frames.length - 1;
      }
      state.updatedAt = getIsoTimestamp();
      return { deleted: target, activeFrameIndex: state.activeFrameIndex, remaining: state.frames.length };
    }

    function moveFrame(fromIdx, toIdx) {
      const from = assertFrameIndex(fromIdx);
      const to = assertFrameIndex(toIdx);
      const moved = state.frames.splice(from, 1)[0];
      state.frames.splice(to, 0, moved);
      state.activeFrameIndex = to;
      state.updatedAt = getIsoTimestamp();
      return { from: from, to: to };
    }

    function setFrameDelay(idx, delayMs) {
      const i = (idx !== undefined && idx !== null) ? assertFrameIndex(idx) : state.activeFrameIndex;
      const ms = normalizeDelayMs(delayMs, state.defaultDelayMs);
      state.frames[i].delayMs = ms;
      state.updatedAt = getIsoTimestamp();
      return { index: i, delayMs: ms };
    }

    function setAllDelays(delayMs) {
      const ms = normalizeDelayMs(delayMs, state.defaultDelayMs);
      state.defaultDelayMs = ms;
      for (let i = 0; i < state.frames.length; i++) state.frames[i].delayMs = ms;
      state.updatedAt = getIsoTimestamp();
      return { delayMs: ms, framesUpdated: state.frames.length };
    }

    function setLoopCount(n) {
      const v = Math.floor(Number(n));
      if (!Number.isInteger(v) || v < 0 || v > 65535) {
        throw new Error(`Invalid loop count "${n}". Use 0 (infinite) or 1..65535.`);
      }
      state.loopCount = v;
      state.updatedAt = getIsoTimestamp();
      return v;
    }

    function resizeAllFrames(newWidth, newHeight, fillColor) {
      const w = Math.floor(Number(newWidth));
      const h = Math.floor(Number(newHeight));
      if (!Number.isFinite(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION ||
          !Number.isFinite(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
        throw new Error(`Invalid canvas dimensions ${newWidth}x${newHeight}.`);
      }
      const bg = Schemas.normalizeColorIndex(fillColor !== undefined ? fillColor : state.bgColor, 0);
      const copyW = Math.min(state.width, w);
      const copyH = Math.min(state.height, h);
      for (let f = 0; f < state.frames.length; f++) {
        const src = state.frames[f].pixels;
        const next = Schemas.buildPixelGrid(w, h, bg);
        for (let y = 0; y < copyH; y++) {
          for (let x = 0; x < copyW; x++) next[y][x] = src[y][x];
        }
        state.frames[f].pixels = next;
      }
      state.width = w;
      state.height = h;
      if (backingStore) backingStore.createNewFile(state.dbName, w, h);
      state.updatedAt = getIsoTimestamp();
      return { width: w, height: h, framesResized: state.frames.length };
    }

    /* -------------------------------------------------------------------------
       Active-Frame Paint Operations (Full Parity with Canvas_Paint)
       ------------------------------------------------------------------------- */
    function resolveBrushOpts(opts) {
      const o = opts || {};
      const brush = Schemas.normalizeBrushType(o.brush || state.activeBrush, state.activeBrush);
      const color = (brush === 'eraser')
        ? 0
        : Schemas.normalizeColorIndex(o.color !== undefined ? o.color : state.activeColor, state.activeColor);
      const size = o.size !== undefined ? Math.max(1, Math.floor(Number(o.size))) : state.activeBrushSize;
      return Object.assign({}, o, { brush: brush, color: color, size: size });
    }

    function getPixel(x, y, frameIdx) {
      const f = frameIdx !== undefined ? state.frames[assertFrameIndex(frameIdx)] : getActiveFrame();
      const ix = Math.round(Number(x));
      const iy = Math.round(Number(y));
      if (ix < 0 || ix >= state.width || iy < 0 || iy >= state.height) {
        throw new Error(`Coordinate (${ix},${iy}) out of bounds for ${state.width}x${state.height}.`);
      }
      return f.pixels[iy][ix];
    }

    function getRowRecord(y, frameIdx) {
      const f = frameIdx !== undefined ? state.frames[assertFrameIndex(frameIdx)] : getActiveFrame();
      const iy = Math.round(Number(y));
      if (iy < 0 || iy >= state.height) throw new Error(`Row Y=${iy} out of bounds.`);
      return f.pixels[iy].slice();
    }

    function paintDot(x, y, opts) {
      return Brushes.applyDot(getActiveFrame().pixels, state.width, state.height, x, y, resolveBrushOpts(opts));
    }

    function paintLine(x0, y0, x1, y1, opts) {
      return Brushes.applyLine(getActiveFrame().pixels, state.width, state.height, x0, y0, x1, y1, resolveBrushOpts(opts));
    }

    function paintStroke(pts, opts) {
      return Brushes.applyStroke(getActiveFrame().pixels, state.width, state.height, pts, resolveBrushOpts(opts));
    }

    function paintRect(x, y, w, h, opts) {
      return Brushes.applyRect(getActiveFrame().pixels, state.width, state.height, x, y, w, h, resolveBrushOpts(opts));
    }

    function paintCircle(cx, cy, r, opts) {
      return Brushes.applyCircle(getActiveFrame().pixels, state.width, state.height, cx, cy, r, resolveBrushOpts(opts));
    }

    function bucketFill(x, y, color, opts) {
      const c = Schemas.normalizeColorIndex(color !== undefined ? color : state.activeColor, state.activeColor);
      return Brushes.applyFloodFill(getActiveFrame().pixels, state.width, state.height, x, y, c, opts);
    }

    function scissorRegion(x1, y1, x2, y2, opts) {
      const o = opts || {};
      const f = getActiveFrame();
      const clip = Brushes.applyScissor(f.pixels, state.width, state.height, x1, y1, x2, y2, {
        copy: Boolean(o.copy),
        bg: o.bg !== undefined ? o.bg : state.bgColor
      });
      let pasteRes = null;
      if (o.destX !== undefined && o.destY !== undefined) {
        pasteRes = Brushes.applyPaste(f.pixels, state.width, state.height, o.destX, o.destY, clip.pixels, {
          transparent: o.transparent
        });
      }
      return Object.assign({}, clip, { paste: pasteRes });
    }

    function pasteRegion(dx, dy, clipPixels, opts) {
      return Brushes.applyPaste(getActiveFrame().pixels, state.width, state.height, dx, dy, clipPixels, opts);
    }

    function paintText(x, y, text, opts) {
      const o = Object.assign({}, opts || {});
      o.color = Schemas.normalizeColorIndex(o.color !== undefined ? o.color : state.activeColor, state.activeColor);
      return Font.applyText(getActiveFrame().pixels, state.width, state.height, x, y, text, o);
    }

    function clearActiveFrame(color) {
      const c = Schemas.normalizeColorIndex(color !== undefined ? color : state.bgColor, 0);
      getActiveFrame().pixels = Schemas.buildPixelGrid(state.width, state.height, c);
      return { frame: state.activeFrameIndex, color: c };
    }

    function stampSchemaAuto(rawInput, dx, dy, opts) {
      const tmp = PaintCore.createPaintStore({ width: 1, height: 1 });
      const res = tmp.importSchemaAuto(rawInput, 'stamp');
      if (!res.ok) throw new Error('Stamp schema invalid: ' + (res.errors || []).join(' | '));
      const pRes = pasteRegion(dx, dy, tmp.state.pixels, opts);
      return { format: res.format, stampWidth: tmp.state.width, stampHeight: tmp.state.height, changedCount: pRes.changedCount };
    }

    function importFrameFromSchema(rawInput, opts) {
      const o = opts || {};
      const tmp = PaintCore.createPaintStore({ width: 1, height: 1 });
      const res = tmp.importSchemaAuto(rawInput, 'imported_frame');
      if (!res.ok) throw new Error('Frame schema invalid: ' + (res.errors || []).join(' | '));
      if (tmp.state.width !== state.width || tmp.state.height !== state.height) {
        throw new Error(`Frame schema size ${tmp.state.width}x${tmp.state.height} does not match animation ${state.width}x${state.height}.`);
      }
      const added = addFrame({
        copyFrom: false,
        delayMs: o.delayMs,
        name: o.name || ('Frame ' + state.frames.length),
        insertAt: o.insertAt
      });
      state.frames[added.index].pixels = clonePixels(tmp.state.pixels);
      return { index: added.index, format: res.format, delayMs: state.frames[added.index].delayMs };
    }

    /* -------------------------------------------------------------------------
       BEJSON 105 / MFDB-140 Builders & Importer (Release 320 Shared Core)
       ------------------------------------------------------------------------- */
    function buildAnimMetaDoc() {
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['anim_meta'],
        Fields: withFieldUuids(ANIM_META_FIELDS, 'd1050001'),
        Values: [[
          makeDeterministicUuid('e1050001', '1051', 1),
          state.animUuid,
          state.dbName,
          state.width,
          state.height,
          state.bgColor,
          state.activeFrameIndex,
          state.defaultDelayMs,
          state.loopCount,
          state.activeColor,
          state.activeBrush,
          state.activeBrushSize,
          Schemas.SCHEMA_VERSION,
          state.updatedAt
        ]]
      };
    }

    function buildAnimFramesDoc() {
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['anim_frames'],
        Fields: withFieldUuids(ANIM_FRAMES_FIELDS, 'd1050002'),
        Values: state.frames.map(function (fr, idx) {
          const eName = frameEntityName(idx);
          return [makeDeterministicUuid('e1050002', '1051', idx + 1), idx, fr.id, fr.name, eName, 'data/' + eName + '.bejson', fr.delayMs, fr.createdAt];
        })
      };
    }

    function buildFramePixelDoc(idx, opts) {
      const i = assertFrameIndex(idx);
      const standalone = Boolean(opts && opts.standalone);
      const framePixels = state.frames[i].pixels;
      const vals = new Array(framePixels.length);
      for (let y = 0; y < framePixels.length; y++) {
        vals[y] = [makeDeterministicUuid('e1050003', (i + 1).toString(16).padStart(4, '0'), y + 1)].concat(framePixels[y]);
      }
      const doc = {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Records_Type: [standalone ? 'paint_pixels' : frameEntityName(i)],
        Fields: withFieldUuids(Schemas.buildPixelFields(state.width), 'd1050003'),
        Values: vals
      };
      if (!standalone) {
        doc.Parent_Hierarchy = '../105a.mfdb.bejson';
      }
      return doc;
    }

    function importMfdb140(rawInput) {
      let pkg;
      try { pkg = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput; } catch (e) {
        return { ok: false, errors: ['Invalid JSON syntax: ' + e.message] };
      }
      const check = validateAnimPackage(pkg);
      if (!check.valid) return { ok: false, errors: check.errors, warnings: check.warnings };

      const fm = getFieldMapSafe(pkg);
      const fileMap = Object.create(null);
      (pkg.Values || []).forEach(function (r) {
        fileMap[String(r[fm['Relative_Path']] || '').replace(/\\/g, '/')] = String(r[fm['File_Content']] || '');
      });

      const manifest = JSON.parse(fileMap['105a.mfdb.bejson']);
      const mFm = getFieldMapSafe(manifest);
      const entityPaths = Object.create(null);
      (manifest.Values || []).forEach(function (r) {
        entityPaths[String(r[mFm['entity_name']])] = String(r[mFm['file_path']] || '').replace(/\\/g, '/');
      });

      const metaDoc = JSON.parse(fileMap[entityPaths['anim_meta']]);
      const framesDoc = JSON.parse(fileMap[entityPaths['anim_frames']]);
      const metaFm = getFieldMapSafe(metaDoc);
      const mr = metaDoc.Values[0];
      const fFm = getFieldMapSafe(framesDoc);

      const loadedFrames = framesDoc.Values.map(function (fr) {
        const fp = String(fr[fFm['file_path']] || '').replace(/\\/g, '/');
        const pixDoc = JSON.parse(fileMap[fp]);
        return {
          id: String(fr[fFm['frame_id']] || uuid()),
          name: String(fr[fFm['frame_name']] || 'Frame'),
          delayMs: normalizeDelayMs(fr[fFm['delay_ms']], DEFAULT_DELAY_MS),
          createdAt: String(fr[fFm['created_at']] || getIsoTimestamp()),
          pixels: extractPixelMatrix(pixDoc)
        };
      });

      state.animUuid = String(mr[metaFm['anim_uuid']] || uuid());
      state.dbName = sanitizeDbName(mr[metaFm['db_name']] || pkg.DB_Name || 'imported_anim');
      state.width = Number(mr[metaFm['canvas_width']]);
      state.height = Number(mr[metaFm['canvas_height']]);
      state.bgColor = Schemas.normalizeColorIndex(mr[metaFm['bg_color_index']], 0);
      state.defaultDelayMs = normalizeDelayMs(mr[metaFm['default_delay_ms']], DEFAULT_DELAY_MS);
      state.loopCount = Math.max(0, Number(mr[metaFm['loop_count']]) || 0);
      state.activeColor = Schemas.normalizeColorIndex(mr[metaFm['active_color']], 1);
      state.activeBrush = Schemas.normalizeBrushType(mr[metaFm['active_brush']], 'round');
      state.activeBrushSize = Math.max(1, Number(mr[metaFm['active_brush_size']]) || 3);
      state.frames = loadedFrames;
      const actIdx = Number(mr[metaFm['active_frame_index']]) || 0;
      state.activeFrameIndex = Math.max(0, Math.min(loadedFrames.length - 1, actIdx));
      state.updatedAt = String(mr[metaFm['updated_at']] || getIsoTimestamp());

      if (backingStore) backingStore.createNewFile(state.dbName, state.width, state.height);
      return { ok: true, dbName: state.dbName, width: state.width, height: state.height, frameCount: loadedFrames.length };
    }

    function exportGifBuffer(scale) {
      return GifCodec.encodeAnimationToGifBuffer(state.frames, state.width, state.height, {
        loopCount: state.loopCount,
        scale: scale || 1
      });
    }

    function exportFramePngBuffer(frameIdx, scale) {
      const f = frameIdx !== undefined ? state.frames[assertFrameIndex(frameIdx)] : getActiveFrame();
      return PngCodec.encodePixelsToPngBuffer(f.pixels, state.width, state.height, scale || 1);
    }

    function exportMfdb140Object() {
      const nowIso = getIsoTimestamp();
      const manifestValues = [
        [makeDeterministicUuid('e1050000', '1051', 1), 'anim_meta', 'data/anim_meta.bejson', 'Animation metadata, timing, and active frame', 1, Schemas.SCHEMA_VERSION, 'anim_uuid'],
        [makeDeterministicUuid('e1050000', '1051', 2), 'paint_palette', 'data/paint_palette.bejson', 'Canvas_Paint 0-9 integer color palette', 10, Schemas.SCHEMA_VERSION, 'color_index'],
        [makeDeterministicUuid('e1050000', '1051', 3), 'anim_frames', 'data/anim_frames.bejson', 'Ordered frame registry with millisecond delays', state.frames.length, Schemas.SCHEMA_VERSION, 'frame_index']
      ];
      for (let i = 0; i < state.frames.length; i++) {
        const eName = frameEntityName(i);
        manifestValues.push([makeDeterministicUuid('e1050000', '1051', 4 + i), eName, 'data/' + eName + '.bejson', 'Pixel matrix for frame ' + i, state.height, Schemas.SCHEMA_VERSION, 'x_0']);
      }
      const manifestDoc = {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        MFDB_Version: '1.40',
        DB_Name: state.dbName,
        Author: Schemas.FORMAT_CREATOR,
        Created_At: nowIso,
        Modified_At: nowIso,
        Records_Type: ['MFDB_Manifest'],
        Fields: withFieldUuids([
          { name: 'entity_name', type: 'string' },
          { name: 'file_path', type: 'string' },
          { name: 'description', type: 'string' },
          { name: 'record_count', type: 'integer' },
          { name: 'schema_version', type: 'string' },
          { name: 'primary_key', type: 'string' }
        ], 'd1050000'),
        Values: manifestValues
      };
      const paletteDoc = {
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
      const files = [
        { rel: '105a.mfdb.bejson', name: '105a.mfdb.bejson', content: serializeBejsonViaCore(manifestDoc) },
        { rel: 'data/anim_meta.bejson', name: 'anim_meta.bejson', content: serializeBejsonViaCore(buildAnimMetaDoc()) },
        { rel: 'data/paint_palette.bejson', name: 'paint_palette.bejson', content: serializeBejsonViaCore(paletteDoc) },
        { rel: 'data/anim_frames.bejson', name: 'anim_frames.bejson', content: serializeBejsonViaCore(buildAnimFramesDoc()) }
      ];
      for (let i = 0; i < state.frames.length; i++) {
        const eName = frameEntityName(i);
        const pixDoc = buildFramePixelDoc(i);
        files.push({ rel: 'data/' + eName + '.bejson', name: eName + '.bejson', content: PaintCore.serializePixelEntityDoc(pixDoc) });
      }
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
      const rows = files.map(function (entry, idx) {
        const h = sha256(entry.content);
        return [
          makeDeterministicUuid('f1050000', '1051', idx + 1),
          entry.name,
          '.bejson',
          entry.content,
          '1',
          h,
          entry.rel,
          false,
          false
        ];
      });
      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        MFDB_Schema_Version: CanvasCore ? CanvasCore.MFDB_CHUNK_SCHEMA_VERSION : '1.40',
        DB_Name: state.dbName,
        Created_At: nowIso,
        Records_Type: ['105_Chunk'],
        Fields: withFieldUuids(chunkFields, 'd1050009'),
        Values: rows
      };
    }

    // Pure Release 320 MFDB-140 only (zero legacy 132 aliases)

    return {
      state: state,
      backingStore: backingStore,
      getActiveFrame: getActiveFrame,
      selectFrame: selectFrame,
      nextFrame: nextFrame,
      prevFrame: prevFrame,
      addFrame: addFrame,
      duplicateFrame: duplicateFrame,
      copyFramePixels: copyFramePixels,
      deleteFrame: deleteFrame,
      moveFrame: moveFrame,
      setFrameDelay: setFrameDelay,
      setAllDelays: setAllDelays,
      setLoopCount: setLoopCount,
      resizeAllFrames: resizeAllFrames,
      getPixel: getPixel,
      getRowRecord: getRowRecord,
      paintDot: paintDot,
      paintLine: paintLine,
      paintStroke: paintStroke,
      paintRect: paintRect,
      paintCircle: paintCircle,
      bucketFill: bucketFill,
      scissorRegion: scissorRegion,
      pasteRegion: pasteRegion,
      paintText: paintText,
      clearActiveFrame: clearActiveFrame,
      stampSchemaAuto: stampSchemaAuto,
      importFrameFromSchema: importFrameFromSchema,
      buildAnimMetaDoc: buildAnimMetaDoc,
      buildAnimFramesDoc: buildAnimFramesDoc,
      buildFramePixelDoc: buildFramePixelDoc,
      importMfdb140: importMfdb140,
      exportGifBuffer: exportGifBuffer,
      exportFramePngBuffer: exportFramePngBuffer,
      exportMfdb140Object: exportMfdb140Object
    };
  }

  /* ---------------------------------------------------------------------------
     Node.js File I/O — Strictly via MfdbCore & Chunking (Validate-Before-Mount)
     --------------------------------------------------------------------------- */
  let tempSeq = 0;

  function writeAnimStoreToFileViaCore(targetPath, store) {
    if (!fs || !path || !os || !Core || !MfdbCore || !Chunking) {
      throw new Error('Core MFDB/Chunking file writers require Node.js.');
    }
    const resolvedDest = path.resolve(targetPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });

    const wsDir = path.join(os.tmpdir(), `canim_mfdb_${process.pid}_${Date.now()}_${++tempSeq}`);
    try {
      const entityDefs = [
        {
          name: 'anim_meta',
          file_path: 'data/anim_meta.bejson',
          description: 'Animation metadata, timing, and active frame',
          primary_key: 'anim_uuid',
          fields: withFieldUuids(ANIM_META_FIELDS, 'd1050001'),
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
          name: 'anim_frames',
          file_path: 'data/anim_frames.bejson',
          description: 'Ordered frame registry with millisecond delays',
          primary_key: 'frame_index',
          fields: withFieldUuids(ANIM_FRAMES_FIELDS, 'd1050002'),
          format_version: '105'
        }
      ];

      const pixFields = withFieldUuids(Schemas.buildPixelFields(store.state.width), 'd1050003');
      for (let i = 0; i < store.state.frames.length; i++) {
        const eName = frameEntityName(i);
        entityDefs.push({
          name: eName,
          file_path: `data/${eName}.bejson`,
          description: `Pixel matrix for frame ${i}`,
          primary_key: 'x_0',
          fields: pixFields,
          format_version: '105'
        });
      }

      const manifestPath = MfdbCore.mfdb_core_create_database(
        wsDir,
        store.state.dbName,
        entityDefs,
        { mfdb_version: '1.40', author: Schemas.FORMAT_CREATOR }
      );

      MfdbCore.mfdb_core_add_entity_record_105(manifestPath, 'anim_meta', store.buildAnimMetaDoc().Values[0].slice(1), true);
      const palRows = Schemas.buildPaletteRows();
      for (let i = 0; i < palRows.length; i++) {
        MfdbCore.mfdb_core_add_entity_record_105(manifestPath, 'paint_palette', palRows[i], true);
      }
      const frameRows = store.buildAnimFramesDoc().Values;
      for (let i = 0; i < frameRows.length; i++) {
        MfdbCore.mfdb_core_add_entity_record_105(manifestPath, 'anim_frames', frameRows[i].slice(1), true);
      }

      for (let i = 0; i < store.state.frames.length; i++) {
        const eName = frameEntityName(i);
        const pixDoc = store.buildFramePixelDoc(i);
        fs.writeFileSync(path.join(wsDir, 'data', eName + '.bejson'), PaintCore.serializePixelEntityDoc(pixDoc), 'utf8');
      }

      // Sync frame record_counts in manifest
      const manifestDoc = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      const mFm = getFieldMapSafe(manifestDoc);
      for (let i = 0; i < manifestDoc.Values.length; i++) {
        const en = String(manifestDoc.Values[i][mFm['entity_name']]);
        if (en.startsWith('frame_')) {
          manifestDoc.Values[i][mFm['record_count']] = store.state.height;
        }
      }
      fs.writeFileSync(manifestPath, serializeBejsonViaCore(manifestDoc), 'utf8');

      const seedPkg = Chunking.bejsonCoreChunkingCreateMfdb140Package(wsDir, store.state.dbName);
      const pkgCheck = validateAnimPackage(seedPkg);
      if (!pkgCheck.valid) {
        throw new Error(`Animation MFDB-140 validation failed: ${pkgCheck.errors.join(' | ')}`);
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

  function loadAnimStoreFromFileViaCore(targetPath, store) {
    if (!fs || !path || !os || !MfdbCore || !Chunking) {
      throw new Error('Core MFDB/Chunking file readers require Node.js.');
    }
    const resolvedSrc = path.resolve(targetPath);
    if (!fs.existsSync(resolvedSrc)) {
      throw new Error(`Animation file not found: ${resolvedSrc}`);
    }
    // Validate-Before-Mount (Red Team Fix #1)
    const rawPkg = JSON.parse(fs.readFileSync(resolvedSrc, 'utf8'));
    const preCheck = validateAnimPackage(rawPkg);
    if (!preCheck.valid) {
      throw new Error(`Animation package validation failed: ${preCheck.errors.join(' | ')}`);
    }

    // Parse directly from pre-validated in-memory package (Red Team Fix #15: no redundant disk mount)
    const targetStore = store || createAnimStore();
    const res = targetStore.importMfdb140(rawPkg);
    if (!res.ok) throw new Error(`Import failed: ${res.errors.join(' | ')}`);
    return { manifestPath: resolvedSrc, store: targetStore };
  }

  function exportAnimToGifFile(targetGifPath, store, scale) {
    const resolvedDest = path.resolve(targetGifPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    const buf = store.exportGifBuffer(scale || 1);
    const rnd = Math.random().toString(16).slice(2, 10);
    const tmp = `${resolvedDest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
    try {
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, resolvedDest);
    } catch (err) {
      if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
      throw err;
    }
    return { path: resolvedDest, bytes: buf.length, frames: store.state.frames.length };
  }

  function exportAnimFramesToPngDir(outDir, store, scale, options) {
    const o = options || {};
    const prefix = o.prefix !== undefined ? String(o.prefix) : 'frame_';
    const padDigits = Number.isInteger(o.padDigits) && o.padDigits > 0 ? o.padDigits : 4;
    const resolvedDir = path.resolve(outDir);
    if (!fs.existsSync(resolvedDir)) fs.mkdirSync(resolvedDir, { recursive: true });
    const exported = [];
    for (let i = 0; i < store.state.frames.length; i++) {
      const fname = `${prefix}${String(i).padStart(padDigits, '0')}.png`;
      const dest = path.join(resolvedDir, fname);
      const buf = store.exportFramePngBuffer(i, scale || 1);
      const rnd = Math.random().toString(16).slice(2, 10);
      const tmp = `${dest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
      try {
        fs.writeFileSync(tmp, buf);
        fs.renameSync(tmp, dest);
      } catch (err) {
        if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
        throw err;
      }
      exported.push({ index: i, file: dest, bytes: buf.length, delayMs: store.state.frames[i].delayMs });
    }
    return exported;
  }

  const AnimExports = {
    VERSION: '1.0.0',
    DEFAULT_DELAY_MS: DEFAULT_DELAY_MS,
    ANIM_META_FIELDS: ANIM_META_FIELDS,
    ANIM_FRAMES_FIELDS: ANIM_FRAMES_FIELDS,
    validateAnimPackage: validateAnimPackage,
    createAnimStore: createAnimStore,
    writeAnimStoreToFileViaCore: writeAnimStoreToFileViaCore,
    loadAnimStoreFromFileViaCore: loadAnimStoreFromFileViaCore,
    exportAnimToGifFile: exportAnimToGifFile,
    exportAnimFramesToPngDir: exportAnimFramesToPngDir
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = AnimExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_ANIM = AnimExports;
  }
})();
