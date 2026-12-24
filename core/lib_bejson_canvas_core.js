/**
 * Library:         lib_bejson_canvas_core.js
 * Family:          Canvas / Core
 * Module Purpose:  Backend engine for BEHTML Experimental Flow.
 *                  - Separates canvas state, collision geometry, and persistence from DOM UI.
 *                  - Maps every canvas object to its own dense BEJSON 104 MFDB entity.
 *                  - Maintains a live BEJSON schema (mfdb140 package, 104a manifest, and live position map).
 *                  - Supports single-file mfdb140 import/export validated via Core JS libraries.
 * Version:         1.2.0
 * Release_Version: 320
 * Date:            2026-11-30
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   90e70a11-5959-4d31-a279-8b19c595dba1
 *
 * canvas_mode gate (createCanvasStore option `canvasMode`):
 *   0 = legacy (default). Behaviour and export bytes identical to v1.0.1.
 *   1 = scaled world: fixed world bounds separate from the viewport; rectangle-aware collision.
 *   2 = paged world: mode 1 plus a pageCols x pageRows grid of pageWidth x pageHeight pages with
 *       continuous global coordinates and per-page 8-lane / Ry=32 quantization.
 *
 * Snap to grid (v1.2.0, view preference, never exported):
 *   snapToGrid(cx, cy, cfg) is a pure helper that quantizes an object centre to a snapSize square grid
 *   (default BEHTML_RY = 32). The grid origin is (0,0) in modes 0/1 and the containing page's top-left
 *   in mode 2, so snap lines coincide with the visible Ry=32 row lines and 8-lane lines. The result is
 *   kept inside the page (mode 2). Store: state.snapToGrid / state.snapSize, setSnapToGrid(flag),
 *   snapPoint(cx, cy). addObject/moveObject snap the target BEFORE collision resolution, so
 *   collision always wins over the grid. Extensions that mirror positions into their own state call
 *   the static helper directly. Default OFF: exports and behaviour are byte-identical to v1.1.0.
 */

(function () {
  'use strict';

  const BEHTML_LANES = 8;
  const BEHTML_RY = 32;
  const EPS = 0.001;
  const MFDB_MANIFEST_FILENAME = '105a.mfdb.bejson';
  const MFDB_CHUNK_SCHEMA_VERSION = '1.40';
  const FORMAT_CREATOR = 'Elton Boehnen';
  const DEFAULT_OBJECT_SIZE = 64;
  const DEFAULT_WORLD_WIDTH = 2560;
  const DEFAULT_WORLD_HEIGHT = 1440;
  const DEFAULT_PAGE_WIDTH = 1280;
  const DEFAULT_PAGE_HEIGHT = 720;
  const DEFAULT_PAGE_COLS = 2;
  const DEFAULT_PAGE_ROWS = 2;
  const DEFAULT_SNAP_SIZE = BEHTML_RY;
  const CANVAS_MODE_LEGACY = 0;
  const CANVAS_MODE_SCALED = 1;
  const CANVAS_MODE_PAGED = 2;

  /* ---------------------------------------------------------------------------
     Canonical BEJSON Field Definitions (POL-002 Primitive-Only, snake_case)
     --------------------------------------------------------------------------- */
  const CHUNKED_105A_FIELDS = [
    { name: 'File_Name', type: 'string', field_uuid: 'a2aa6c79-fed9-4dd1-a722-40cac8c24767' },
    { name: 'File_Extension', type: 'string', field_uuid: '371676eb-af0c-48b8-abec-6d73f34cd6a6' },
    { name: 'File_Content', type: 'string', field_uuid: 'c3338b93-abb4-465d-ab04-0d40200917ce' },
    { name: 'File_Version', type: 'string', field_uuid: '502165b5-9e4c-434b-a379-5549edc899b0' },
    { name: 'File_Hash', type: 'string', field_uuid: '87266edd-7797-4a43-a3b6-e902df098389' },
    { name: 'Relative_Path', type: 'string', field_uuid: '0b3c12de-aec0-43c7-a643-1f6cf015afd3' },
    { name: 'Is_Binary', type: 'boolean', field_uuid: '11909882-78a4-453a-adf9-28dcfec545be' },
    { name: 'Is_Mounted', type: 'boolean', field_uuid: '95733a78-7f5d-4d69-a27a-38213ea32e5b' }
  ];

  const MFDB_MANIFEST_FIELDS = [
    { name: 'entity_name', type: 'string', field_uuid: '319c2e66-9ba5-46fe-add8-cf7a6c1e7a4e' },
    { name: 'file_path', type: 'string', field_uuid: '1b95a10e-e187-4022-a32e-5118265a29fd' },
    { name: 'record_count', type: 'integer', field_uuid: '50ab0134-284d-4c2a-a418-e1f53e7a61bb' },
    { name: 'schema_version', type: 'string', field_uuid: 'bfbdc21f-450b-4d73-ab7d-0177993e5c07' }
  ];

  const CANVAS_META_FIELDS = [
    { name: 'db_name', type: 'string', field_uuid: '8399e729-7fb6-416d-ae69-9ca241626ef7' },
    { name: 'behtml_lanes', type: 'integer', field_uuid: '619bedcb-5e02-43bf-a9b1-8742bf75c349' },
    { name: 'behtml_ry', type: 'integer', field_uuid: '8f67d67d-b570-4f2e-aec1-c170c0054207' },
    { name: 'stage_width', type: 'integer', field_uuid: '56ea2ea9-0f40-4555-a948-59f6a5badf47' },
    { name: 'stage_height', type: 'integer', field_uuid: 'd39e3e17-5bdd-455a-ac9c-823ef6b93e66' },
    { name: 'show_grid', type: 'boolean', field_uuid: '5405d572-ffba-4652-a575-3d737de6af71' },
    { name: 'next_id', type: 'integer', field_uuid: '47f83bba-6dad-43bb-ac59-97be8747e601' },
    { name: 'updated_at', type: 'string', field_uuid: 'ea6e5100-8766-449c-af9b-db28afcca635' }
  ];

  // Append-only extension of CANVAS_META_FIELDS; emitted only when canvas_mode >= 1.
  const CANVAS_META_FIELDS_V2 = CANVAS_META_FIELDS.concat([
    { name: 'canvas_mode', type: 'integer', field_uuid: 'f922446d-2ec4-4ffd-a459-957674e21e02' },
    { name: 'world_width', type: 'integer', field_uuid: '79452ded-9d0f-4f8f-abe4-754a8e97d9bd' },
    { name: 'world_height', type: 'integer', field_uuid: 'f73c528e-1714-476f-af5b-f37bcee5886f' },
    { name: 'page_cols', type: 'integer', field_uuid: 'af28d6c4-b66b-40cf-a26a-22ce0610547e' },
    { name: 'page_rows', type: 'integer', field_uuid: 'bee3735a-68d8-4ef9-acdc-4889dbe05057' }
  ]);

  const OBJECT_ENTITY_FIELDS = [
    { name: 'obj_uuid', type: 'string', field_uuid: 'e7397e64-ab6d-4e22-a2a7-7316dddc919d' },
    { name: 'obj_id', type: 'integer', field_uuid: '296f452b-b57a-4d56-a09c-7af8666e89c7' },
    { name: 'obj_entity_name', type: 'string', field_uuid: '9341b6b9-c2f6-47a7-a1f0-6aecfbc29cd7' },
    { name: 'obj_type', type: 'string', field_uuid: '1ba60277-4adc-4693-aece-a9abe6ff2017' },
    { name: 'obj_label', type: 'string', field_uuid: '80ca59d2-5d46-4071-a79d-df16ccae088c' },
    { name: 'pos_cx', type: 'number', field_uuid: 'b6c3f65e-8d90-4771-a36e-b0b66ab2fc3e' },
    { name: 'pos_cy', type: 'number', field_uuid: '630345f5-f36f-4f48-a502-98027b6f8541' },
    { name: 'pos_x', type: 'number', field_uuid: '1dd0acb5-d9de-4a6d-a64f-63088a98b62a' },
    { name: 'pos_y', type: 'number', field_uuid: 'f68cc2f7-3a60-445b-a2b9-380aeeff97d1' },
    { name: 'dim_size', type: 'number', field_uuid: '9f7ec5c0-a879-4bc1-af60-3d23fe3a9139' },
    { name: 'dim_width', type: 'number', field_uuid: '1b2aa46c-06ae-45b6-adfa-c14ee1a5c84e' },
    { name: 'dim_height', type: 'number', field_uuid: '06f49f58-a552-406e-a2ae-8ab67e6c2ff5' },
    { name: 'grid_lane', type: 'integer', field_uuid: '8b3b79a4-7024-4206-aa7d-3e3b80c4b781' },
    { name: 'grid_row', type: 'integer', field_uuid: '3d2532f3-b6d9-46f6-af68-631371bcac70' },
    { name: 'z_index', type: 'integer', field_uuid: 'b03136ca-5e3a-4059-a29a-2275116bb299' },
    { name: 'obj_updated_at', type: 'string', field_uuid: '9e5b042d-977c-419c-a39a-da8f2919d0a7' }
  ];

  /* ---------------------------------------------------------------------------
     Utility Helpers: Timestamp, UUIDv4, Field Map, Sync Pure-JS SHA-256
     --------------------------------------------------------------------------- */
  function getIsoTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function generateUuidV4() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function sanitizeDbName(rawName) {
    const cleaned = String(rawName || '')
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return cleaned || 'untitled_canvas';
  }

  function makeEntityName(type, id) {
    const safeType = String(type || 'obj').toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const padded = String(id).padStart(3, '0');
    return `obj_${safeType}_${padded}`;
  }

  function roundCoord(n) {
    return Math.round(Number(n || 0) * 100) / 100;
  }

  function getFieldMap(doc) {
    const core = (typeof window !== 'undefined' && window.BEJSON) ? window.BEJSON : null;
    if (core && typeof core.bejson_core_get_field_map === 'function') {
      try {
        return core.bejson_core_get_field_map(doc);
      } catch (_) {
        // fallback below
      }
    }
    const fields = (doc && Array.isArray(doc.Fields)) ? doc.Fields : [];
    // Field Map Cache (non-enumerable so it never serializes); invalidated if Fields array identity changes.
    if (doc && doc._field_map_cache && doc._field_map_fields === fields) return doc._field_map_cache;
    const offset = (doc && (doc.Format_Version === '105' || doc.Format_Version === '105a')) ? 1 : 0;
    const fm = {};
    fields.forEach(function (f, i) {
      if (f && f.name) fm[f.name] = i + offset;
    });
    if (doc && typeof doc === 'object' && Object.isExtensible(doc)) {
      Object.defineProperty(doc, '_field_map_cache', { value: fm, writable: true, configurable: true, enumerable: false });
      Object.defineProperty(doc, '_field_map_fields', { value: fields, writable: true, configurable: true, enumerable: false });
    }
    return fm;
  }

  /**
   * Synchronous pure-JS SHA-256 over UTF-8 string.
   * Works identically on file://, http://, https://, and Node.js without async SubtleCrypto restrictions.
   */
  const SHA256_K = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];

  function sha256Hex(str) {
    const bytes = new TextEncoder().encode(String(str));
    const bitLen = bytes.length * 8;
    const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
    const buf = new Uint8Array(paddedLen);
    buf.set(bytes);
    buf[bytes.length] = 0x80;
    const view = new DataView(buf.buffer);
    view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
    view.setUint32(paddedLen - 4, bitLen >>> 0, false);

    let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
    let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
    const w = new Uint32Array(64);

    for (let offset = 0; offset < paddedLen; offset += 64) {
      for (let i = 0; i < 16; i++) {
        w[i] = view.getUint32(offset + i * 4, false);
      }
      for (let i = 16; i < 64; i++) {
        const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
        const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
      for (let i = 0; i < 64; i++) {
        const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
        const ch = (e & f) ^ (~e & g);
        const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
        const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
        const maj = (a & b) ^ (a & c) ^ (b & c);
        const temp2 = (S0 + maj) >>> 0;
        h = g; g = f; f = e; e = (d + temp1) >>> 0;
        d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
      }
      h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
      h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
    }

    return [h0, h1, h2, h3, h4, h5, h6, h7]
      .map(function (v) { return v.toString(16).padStart(8, '0'); })
      .join('');
  }

  /* ---------------------------------------------------------------------------
     Collision Prevention Engine (Flush Edge-to-Edge Allowed)
     --------------------------------------------------------------------------- */
  function isPositive(n) {
    return Number.isFinite(n) && n > 0;
  }

  // `size` is a number (legacy square) or {w, h} (rectangle-aware, canvas_mode >= 1).
  function dimsOf(size) {
    return (size && typeof size === 'object')
      ? { w: size.w, h: size.h, rect: true }
      : { w: size, h: size, rect: false };
  }

  function otherDims(other, rect) {
    if (!rect) return { w: other.size, h: other.size };
    return {
      w: isPositive(other.width) ? other.width : other.size,
      h: isPositive(other.height) ? other.height : other.size
    };
  }

  function clampToStage(cx, cy, size, stageW, stageH) {
    const d = dimsOf(size);
    const halfW = d.w / 2;
    const halfH = d.h / 2;
    const maxW = Math.max(d.w, stageW || d.w);
    const maxH = Math.max(d.h, stageH || d.h);
    return {
      cx: Math.max(halfW, Math.min(maxW - halfW, cx)),
      cy: Math.max(halfH, Math.min(maxH - halfH, cy))
    };
  }

  function hasOverlap(shapes, cx, cy, size, ignoreId) {
    const d = dimsOf(size);
    for (let i = 0; i < shapes.length; i++) {
      const other = shapes[i];
      if (other.id === ignoreId) continue;
      const o = otherDims(other, d.rect);
      const minDistX = (d.w + o.w) / 2;
      const minDistY = (d.h + o.h) / 2;
      const overlapX = minDistX - Math.abs(cx - other.cx);
      const overlapY = minDistY - Math.abs(cy - other.cy);
      if (overlapX > EPS && overlapY > EPS) {
        return true;
      }
    }
    return false;
  }

  function resolveMTV(shapes, targetCx, targetCy, size, stageW, stageH, ignoreId, prevCx, prevCy) {
    const pCx = (prevCx !== undefined) ? prevCx : targetCx;
    const pCy = (prevCy !== undefined) ? prevCy : targetCy;
    const d = dimsOf(size);
    let pos = clampToStage(targetCx, targetCy, size, stageW, stageH);

    for (let iter = 0; iter < 16; iter++) {
      let moved = false;

      for (let i = 0; i < shapes.length; i++) {
        const other = shapes[i];
        if (other.id === ignoreId) continue;

        const o = otherDims(other, d.rect);
        const minDistX = (d.w + o.w) / 2;
        const minDistY = (d.h + o.h) / 2;
        const dx = pos.cx - other.cx;
        const dy = pos.cy - other.cy;
        const overlapX = minDistX - Math.abs(dx);
        const overlapY = minDistY - Math.abs(dy);

        if (overlapX > EPS && overlapY > EPS) {
          if (overlapX < overlapY) {
            const dirX = dx !== 0 ? Math.sign(dx) : (pCx >= other.cx ? 1 : -1);
            pos.cx = other.cx + dirX * minDistX;
          } else {
            const dirY = dy !== 0 ? Math.sign(dy) : (pCy >= other.cy ? 1 : -1);
            pos.cy = other.cy + dirY * minDistY;
          }
          pos = clampToStage(pos.cx, pos.cy, size, stageW, stageH);
          moved = true;
        }
      }

      if (!moved) break;
    }

    return pos;
  }

  function resolveDragPosition(shapes, targetCx, targetCy, size, stageW, stageH, shapeId, prevCx, prevCy) {
    const direct = resolveMTV(shapes, targetCx, targetCy, size, stageW, stageH, shapeId, prevCx, prevCy);
    if (!hasOverlap(shapes, direct.cx, direct.cy, size, shapeId)) {
      return direct;
    }

    const slideX = resolveMTV(shapes, targetCx, prevCy, size, stageW, stageH, shapeId, prevCx, prevCy);
    if (!hasOverlap(shapes, slideX.cx, slideX.cy, size, shapeId)) {
      return slideX;
    }

    const slideY = resolveMTV(shapes, prevCx, targetCy, size, stageW, stageH, shapeId, prevCx, prevCy);
    if (!hasOverlap(shapes, slideY.cx, slideY.cy, size, shapeId)) {
      return slideY;
    }

    return { cx: prevCx, cy: prevCy };
  }

  function resolveDropPosition(shapes, targetCx, targetCy, size, stageW, stageH) {
    const direct = resolveMTV(shapes, targetCx, targetCy, size, stageW, stageH, null);
    if (!hasOverlap(shapes, direct.cx, direct.cy, size, null)) {
      return direct;
    }

    const dd = dimsOf(size);
    const step = Math.max(8, Math.max(dd.w, dd.h) / 4);
    const maxRadius = Math.hypot(stageW || 800, stageH || 600);
    for (let r = step; r <= maxRadius; r += step) {
      for (let a = 0; a < 16; a++) {
        const angle = (a * Math.PI * 2) / 16;
        const cand = resolveMTV(
          shapes,
          targetCx + Math.cos(angle) * r,
          targetCy + Math.sin(angle) * r,
          size,
          stageW,
          stageH,
          null
        );
        if (!hasOverlap(shapes, cand.cx, cand.cy, size, null)) {
          return cand;
        }
      }
    }

    return null;
  }

  function posInt(v, fallback) {
    const n = Math.floor(Number(v));
    return Number.isFinite(n) && n > 0 ? n : fallback;
  }

  /**
   * Pure page lookup for canvas_mode 2. Page is derived from the node centre (cx, cy) in
   * continuous global coordinates; never stored. cfg: {pageWidth, pageHeight, pageCols, pageRows}.
   */
  function pageOf(cfg, cx, cy) {
    const col = Math.max(0, Math.min(cfg.pageCols - 1, Math.floor(cx / cfg.pageWidth)));
    const row = Math.max(0, Math.min(cfg.pageRows - 1, Math.floor(cy / cfg.pageHeight)));
    return { col: col, row: row };
  }

  // Quantize one axis (page/world-local) to the grid and keep it inside [0, span].
  function snapAxis(local, step, span) {
    let snapped = Math.round(local / step) * step;
    if (snapped > span) snapped = Math.floor(span / step) * step;
    if (snapped <= 0) snapped = 0;
    return snapped;
  }

  /**
   * Pure snap-to-grid helper. Quantizes a centre point (cx, cy) to a square grid of cfg.snapSize
   * (default DEFAULT_SNAP_SIZE = 32). cfg is a store state or any object with {canvasMode, snapSize,
   * pageWidth, pageHeight, pageCols, pageRows}. Mode 2 snaps relative to the containing page origin.
   * Does NOT check any enabled flag; callers gate on their own snap preference. Non-finite input is
   * returned unchanged.
   */
  function snapToGrid(cx, cy, cfg) {
    if (!Number.isFinite(cx) || !Number.isFinite(cy)) return { cx: cx, cy: cy };
    const c = cfg || {};
    const step = posInt(c.snapSize, DEFAULT_SNAP_SIZE);
    let ox = 0;
    let oy = 0;
    let spanW = Infinity;
    let spanH = Infinity;
    if (Number(c.canvasMode) === CANVAS_MODE_PAGED && isPositive(c.pageWidth) && isPositive(c.pageHeight) &&
        isPositive(c.pageCols) && isPositive(c.pageRows)) {
      const pg = pageOf(c, cx, cy);
      ox = pg.col * c.pageWidth;
      oy = pg.row * c.pageHeight;
      spanW = c.pageWidth;
      spanH = c.pageHeight;
    }
    return {
      cx: snapAxis(cx - ox, step, spanW) + ox,
      cy: snapAxis(cy - oy, step, spanH) + oy
    };
  }

  /* ---------------------------------------------------------------------------
     CanvasCoreStore — Reactive Backend & Live mfdb140 Engine
     --------------------------------------------------------------------------- */
  function createCanvasStore(storeOptions) {
    const injectedValidators = (storeOptions && storeOptions.validator) || {};
    const opts = storeOptions || {};
    // Fail-safe: anything other than 1 or 2 is legacy mode 0.
    const canvasMode = (Number(opts.canvasMode) === CANVAS_MODE_SCALED || Number(opts.canvasMode) === CANVAS_MODE_PAGED)
      ? Number(opts.canvasMode) : CANVAS_MODE_LEGACY;
    const strictImport = (opts.strictImport !== undefined) ? Boolean(opts.strictImport) : canvasMode >= 1;
    const pageCfg = {
      pageWidth: posInt(opts.pageWidth, DEFAULT_PAGE_WIDTH),
      pageHeight: posInt(opts.pageHeight, DEFAULT_PAGE_HEIGHT),
      pageCols: canvasMode === CANVAS_MODE_PAGED ? posInt(opts.pageCols, DEFAULT_PAGE_COLS) : 1,
      pageRows: canvasMode === CANVAS_MODE_PAGED ? posInt(opts.pageRows, DEFAULT_PAGE_ROWS) : 1
    };
    let worldWidth = 0;
    let worldHeight = 0;
    if (canvasMode === CANVAS_MODE_PAGED) {
      worldWidth = pageCfg.pageCols * pageCfg.pageWidth;
      worldHeight = pageCfg.pageRows * pageCfg.pageHeight;
    } else if (canvasMode === CANVAS_MODE_SCALED) {
      worldWidth = posInt(opts.worldWidth, DEFAULT_WORLD_WIDTH);
      worldHeight = posInt(opts.worldHeight, DEFAULT_WORLD_HEIGHT);
    }
    const state = {
      canvasMode: canvasMode,
      worldWidth: worldWidth,
      worldHeight: worldHeight,
      pageWidth: pageCfg.pageWidth,
      pageHeight: pageCfg.pageHeight,
      pageCols: pageCfg.pageCols,
      pageRows: pageCfg.pageRows,
      viewportWidth: 0,
      viewportHeight: 0,
      isInitialized: false,
      dbName: 'untitled_canvas',
      packageVersion: 1,
      activeToolId: 'selector',
      activeOptionByTool: {
        selector: 'selector-primary',
        shape: 'square'
      },
      shapes: [],
      selectedShapeId: null,
      nextId: 1,
      showGrid: false,
      snapToGrid: false,
      snapSize: DEFAULT_SNAP_SIZE,
      stageWidth: worldWidth,
      stageHeight: worldHeight,
      updatedAt: getIsoTimestamp(),
      history: [],
      future: []
    };

    const listeners = new Set();

    function notify(reason) {
      state.updatedAt = getIsoTimestamp();
      listeners.forEach(function (fn) {
        try {
          fn(state, reason || 'update');
        } catch (err) {
          console.error('[lib_bejson_canvas_core] subscriber error:', err);
        }
      });
    }

    function subscribe(fn) {
      listeners.add(fn);
      return function () { listeners.delete(fn); };
    }

    function computeObjectRow(obj) {
      const dimW = Number.isFinite(obj.width) && obj.width > 0 ? obj.width : obj.size;
      const dimH = Number.isFinite(obj.height) && obj.height > 0 ? obj.height : obj.size;
      let x, y, lane, row;
      if (canvasMode === CANVAS_MODE_LEGACY) {
        x = roundCoord(obj.cx - obj.size / 2);
        y = roundCoord(obj.cy - obj.size / 2);
        const laneW = state.stageWidth > 0 ? state.stageWidth / BEHTML_LANES : Math.max(1, obj.size);
        lane = Math.max(0, Math.min(BEHTML_LANES - 1, Math.floor(obj.cx / laneW)));
        row = Math.max(0, Math.floor(y / BEHTML_RY));
      } else {
        x = roundCoord(obj.cx - dimW / 2);
        y = roundCoord(obj.cy - dimH / 2);
        // Device-independent: lanes/rows come from world (mode 1) or page (mode 2), never the viewport.
        const page = canvasMode === CANVAS_MODE_PAGED ? pageOf(pageCfg, obj.cx, obj.cy) : { col: 0, row: 0 };
        const spanW = canvasMode === CANVAS_MODE_PAGED ? pageCfg.pageWidth : state.worldWidth;
        const originX = canvasMode === CANVAS_MODE_PAGED ? page.col * pageCfg.pageWidth : 0;
        const originY = canvasMode === CANVAS_MODE_PAGED ? page.row * pageCfg.pageHeight : 0;
        lane = Math.max(0, Math.min(BEHTML_LANES - 1, Math.floor((obj.cx - originX) / (spanW / BEHTML_LANES))));
        row = Math.max(0, Math.floor((y - originY) / BEHTML_RY));
      }
      return [
        generateUuidV4(),
        obj.uuid,
        obj.id,
        obj.entityName,
        obj.type,
        obj.label,
        roundCoord(obj.cx),
        roundCoord(obj.cy),
        x,
        y,
        roundCoord(obj.size),
        roundCoord(dimW),
        roundCoord(dimH),
        lane,
        row,
        obj.zIndex || 2,
        obj.updatedAt || state.updatedAt
      ];
    }

    function buildCanvasMetaEntityDoc() {
      const metaRow = [
        generateUuidV4(),
        state.dbName,
        BEHTML_LANES,
        BEHTML_RY,
        Math.round(state.stageWidth || 0),
        Math.round(state.stageHeight || 0),
        Boolean(state.showGrid),
        state.nextId,
        state.updatedAt
      ];
      if (canvasMode >= CANVAS_MODE_SCALED) {
        metaRow.push(canvasMode, state.worldWidth, state.worldHeight, pageCfg.pageCols, pageCfg.pageRows);
      }
      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: FORMAT_CREATOR,
        Parent_Hierarchy: '../' + MFDB_MANIFEST_FILENAME,
        Records_Type: ['canvas_meta'],
        Fields: canvasMode >= CANVAS_MODE_SCALED ? CANVAS_META_FIELDS_V2 : CANVAS_META_FIELDS,
        Values: [metaRow]
      };
    }

    function buildObjectEntityDoc(obj) {
      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: FORMAT_CREATOR,
        Parent_Hierarchy: '../' + MFDB_MANIFEST_FILENAME,
        Records_Type: [obj.entityName],
        Fields: OBJECT_ENTITY_FIELDS,
        Values: [computeObjectRow(obj)]
      };
    }

    function buildMfdbManifest() {
      const values = [
        [generateUuidV4(), 'canvas_meta', 'data/canvas_meta.bejson', 1, '1.0.0']
      ];
      state.shapes.forEach(function (obj) {
        values.push([
          generateUuidV4(),
          obj.entityName,
          'data/' + obj.entityName + '.bejson',
          1,
          '1.0.0'
        ]);
      });

      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: FORMAT_CREATOR,
        MFDB_Version: MFDB_CHUNK_SCHEMA_VERSION,
        DB_Name: state.dbName,
        Network_Role: 'Master',
        Records_Type: ['mfdb'],
        Fields: MFDB_MANIFEST_FIELDS,
        Values: values
      };
    }

    function buildLivePositionSchema() {
      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: FORMAT_CREATOR,
        Schema_Name: 'CanvasObjectPositionMap',
        Schema_Version: '1.0.0',
        DB_Name: state.dbName,
        Updated_At: state.updatedAt,
        Records_Type: ['canvas_object'],
        Fields: OBJECT_ENTITY_FIELDS,
        Values: state.shapes.map(computeObjectRow)
      };
    }

    function makeChunkRow(relPath, contentStr) {
      const parts = relPath.split('/');
      const fileName = parts[parts.length - 1];
      const dotIdx = fileName.lastIndexOf('.');
      const ext = dotIdx >= 0 ? fileName.slice(dotIdx) : '';
      return [
        generateUuidV4(),
        fileName,
        ext,
        contentStr,
        MFDB_CHUNK_SCHEMA_VERSION,
        sha256Hex(contentStr),
        relPath,
        false,
        false
      ];
    }

    function buildMfdb132Package(options) {
      const opts = options || {};
      if (opts.bumpVersion) {
        state.packageVersion += 1;
      }

      const manifestDoc = buildMfdbManifest();
      const metaDoc = buildCanvasMetaEntityDoc();
      const chunkRows = [
        makeChunkRow(MFDB_MANIFEST_FILENAME, JSON.stringify(manifestDoc, null, 2)),
        makeChunkRow('data/canvas_meta.bejson', JSON.stringify(metaDoc, null, 2))
      ];

      state.shapes.forEach(function (obj) {
        const entityDoc = buildObjectEntityDoc(obj);
        chunkRows.push(
          makeChunkRow('data/' + obj.entityName + '.bejson', JSON.stringify(entityDoc, null, 2))
        );
      });

      return {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: FORMAT_CREATOR,
        Schema_Name: 'mfdb140',
        Schema_Version: '1.0.1',
        Schema_Description: 'mfdb140 single-file package mapping each BEHTML canvas object to an MFDB entity.',
        Chunk_Date: state.updatedAt.slice(0, 10),
        Session_Is_Mounted: false,
        Mount_Path: '',
        Package_Version: String(state.packageVersion),
        MFDB_Version: MFDB_CHUNK_SCHEMA_VERSION,
        DB_Name: state.dbName,
        Package_Format: 'MFDB-Chunked-105a',
        Records_Type: ['mfdb140'],
        Fields: CHUNKED_105A_FIELDS,
        Values: chunkRows
      };
    }

    function validateMfdb132(doc) {
      const errors = [];
      const warnings = [];

      const mfdbVal = injectedValidators.mfdb || ((typeof window !== 'undefined' && window.MFDB_VALIDATOR) ? window.MFDB_VALIDATOR : null);
      const bejsonVal = injectedValidators.bejson || ((typeof window !== 'undefined' && window.BEJSON_VALIDATOR) ? window.BEJSON_VALIDATOR : null);

      if (mfdbVal && typeof mfdbVal.mfdb_validator_validate_mfdb140_package === 'function') {
        const res = mfdbVal.mfdb_validator_validate_mfdb140_package(doc);
        if (res && Array.isArray(res.errors)) errors.push.apply(errors, res.errors);
        if (res && Array.isArray(res.warnings)) warnings.push.apply(warnings, res.warnings);
      } else {
        if (!doc || doc.Format_Version !== '105a' || doc.Schema_Name !== 'mfdb140' || doc.Package_Format !== 'MFDB-Chunked-105a') {
          errors.push('Document is not a valid mfdb140 package.');
        } else {
          warnings.push('No MFDB validator available (inject via createCanvasStore({validator:{mfdb,bejson}})); only header checked.');
        }
      }

      if (bejsonVal && typeof bejsonVal.bejson_validator_validate_object === 'function') {
        try {
          const bRes = bejsonVal.bejson_validator_validate_object(doc);
          if (bRes && bRes.valid === false && Array.isArray(bRes.errors)) {
            errors.push.apply(errors, bRes.errors);
          }
          if (bRes && Array.isArray(bRes.warnings)) {
            warnings.push.apply(warnings, bRes.warnings);
          }
        } catch (err) {
          errors.push('BEJSON Validator: ' + (err && err.message ? err.message : String(err)));
        }
      }

      return { valid: errors.length === 0, errors: errors, warnings: warnings };
    }

    function createNewFile(rawDbName, stageWidth, stageHeight) {
      state.dbName = sanitizeDbName(rawDbName);
      state.packageVersion = 1;
      state.shapes = [];
      state.selectedShapeId = null;
      state.nextId = 1;
      state.history = [];
      state.future = [];
      state.isInitialized = true;
      if (canvasMode === CANVAS_MODE_LEGACY) {
        if (stageWidth) state.stageWidth = stageWidth;
        if (stageHeight) state.stageHeight = stageHeight;
      } else {
        // World is fixed; stage args describe the viewport only.
        if (isPositive(stageWidth)) state.viewportWidth = stageWidth;
        if (isPositive(stageHeight)) state.viewportHeight = stageHeight;
      }
      notify('file:new');
      return { dbName: state.dbName };
    }

    function importMfdb132(rawInput) {
      let pkg;
      try {
        pkg = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput;
      } catch (err) {
        return { ok: false, errors: ['Invalid JSON syntax: ' + err.message] };
      }

      const check = validateMfdb132(pkg);
      if (!check.valid) {
        return { ok: false, errors: check.errors, warnings: check.warnings };
      }

      const pkgFm = getFieldMap(pkg);
      const relIdx = pkgFm['Relative_Path'];
      const contentIdx = pkgFm['File_Content'];
      if (relIdx === undefined || contentIdx === undefined) {
        return { ok: false, errors: ['mfdb140 package missing Relative_Path or File_Content fields.'] };
      }

      const fileMap = Object.create(null);
      const hashIdx = pkgFm['File_Hash'];
      const hashErrors = [];
      (pkg.Values || []).forEach(function (row) {
        const rel = String(row[relIdx] || '').replace(/\\/g, '/');
        fileMap[rel] = row[contentIdx];
        if (strictImport && hashIdx !== undefined && row[hashIdx] !== undefined && row[hashIdx] !== null && row[hashIdx] !== '') {
          if (sha256Hex(String(row[contentIdx])) !== String(row[hashIdx])) {
            hashErrors.push('SHA-256 mismatch for chunk ' + rel + '.');
          }
        }
      });
      if (hashErrors.length) {
        return { ok: false, errors: hashErrors, warnings: check.warnings };
      }

      const manifestRaw = fileMap[MFDB_MANIFEST_FILENAME];
      if (!manifestRaw) {
        return { ok: false, errors: ['Missing ' + MFDB_MANIFEST_FILENAME + ' inside mfdb140 package.'] };
      }

      let manifest;
      try {
        manifest = JSON.parse(manifestRaw);
      } catch (err) {
        return { ok: false, errors: ['Corrupt manifest JSON: ' + err.message] };
      }

      const manFm = getFieldMap(manifest);
      const entNameIdx = manFm['entity_name'];
      const filePathIdx = manFm['file_path'];
      if (entNameIdx === undefined || filePathIdx === undefined) {
        return { ok: false, errors: ['Manifest missing entity_name or file_path columns.'] };
      }

      const loadedShapes = [];
      let loadedShowGrid = state.showGrid;
      let loadedStageWidth = state.stageWidth;
      let loadedStageHeight = state.stageHeight;
      let maxId = 0;
      let metaNextId = 1;
      let fileCanvasMode = 0;
      let fileWorldW = 0;
      let fileWorldH = 0;
      let fallbackIdCounter = 0;

      (manifest.Values || []).forEach(function (mRow) {
        const entityName = mRow[entNameIdx];
        const filePath = String(mRow[filePathIdx] || '').replace(/\\/g, '/');
        const entityRaw = fileMap[filePath];
        if (!entityRaw) return;

        let entityDoc;
        try {
          entityDoc = JSON.parse(entityRaw);
        } catch (_) {
          return;
        }

        const eFm = getFieldMap(entityDoc);
        const rows = entityDoc.Values || [];
        if (!rows.length) return;

        if (entityName === 'canvas_meta') {
          const metaRow = rows[0];
          if (eFm['show_grid'] !== undefined) loadedShowGrid = Boolean(metaRow[eFm['show_grid']]);
          if (eFm['stage_width'] !== undefined) {
            const parsedW = Number(metaRow[eFm['stage_width']]);
            if (Number.isFinite(parsedW) && parsedW > 0) loadedStageWidth = parsedW;
          }
          if (eFm['stage_height'] !== undefined) {
            const parsedH = Number(metaRow[eFm['stage_height']]);
            if (Number.isFinite(parsedH) && parsedH > 0) loadedStageHeight = parsedH;
          }
          if (eFm['canvas_mode'] !== undefined) fileCanvasMode = Math.floor(Number(metaRow[eFm['canvas_mode']])) || 0;
          if (eFm['world_width'] !== undefined) fileWorldW = Number(metaRow[eFm['world_width']]) || 0;
          if (eFm['world_height'] !== undefined) fileWorldH = Number(metaRow[eFm['world_height']]) || 0;
          if (eFm['next_id'] !== undefined) {
            const parsedNext = Number(metaRow[eFm['next_id']]);
            if (Number.isFinite(parsedNext) && parsedNext > 0) metaNextId = Math.floor(parsedNext);
          }
          return;
        }

        rows.forEach(function (r) {
          const id = Number(r[eFm['obj_id']]);
          const safeId = Number.isFinite(id) && id > 0 ? id : (++fallbackIdCounter);
          if (safeId > maxId) maxId = safeId;

          const size = Number(r[eFm['dim_size']]);
          const safeSize = Number.isFinite(size) && size > 0 ? size : (canvasMode === CANVAS_MODE_LEGACY ? 96 : DEFAULT_OBJECT_SIZE);
          const cx = Number(r[eFm['pos_cx']]);
          const cy = Number(r[eFm['pos_cy']]);
          const rawW = eFm['dim_width'] !== undefined ? Number(r[eFm['dim_width']]) : NaN;
          const rawH = eFm['dim_height'] !== undefined ? Number(r[eFm['dim_height']]) : NaN;
          const dimWOut = (Number.isFinite(rawW) && rawW > 0) ? rawW : safeSize;
          const dimHOut = (Number.isFinite(rawH) && rawH > 0) ? rawH : safeSize;

          loadedShapes.push({
            id: safeId,
            uuid: String(r[eFm['obj_uuid']] || generateUuidV4()),
            entityName: String(r[eFm['obj_entity_name']] || entityName || makeEntityName('square', safeId)),
            type: String(r[eFm['obj_type']] || 'square'),
            label: String(r[eFm['obj_label']] || ('Square ' + safeId)),
            cx: Number.isFinite(cx) ? cx : safeSize / 2,
            cy: Number.isFinite(cy) ? cy : safeSize / 2,
            size: safeSize,
            width: dimWOut,
            height: dimHOut,
            zIndex: Number(r[eFm['z_index']]) || 2,
            updatedAt: String(r[eFm['obj_updated_at']] || getIsoTimestamp())
          });
        });
      });

      const importWarnings = (check.warnings || []).slice();
      if (canvasMode === CANVAS_MODE_LEGACY && fileCanvasMode > 0) {
        importWarnings.push('File declares canvas_mode ' + fileCanvasMode + '; opened in legacy canvas_mode 0 (viewport-bound).');
      }
      if (canvasMode >= CANVAS_MODE_SCALED) {
        if (fileCanvasMode === canvasMode && canvasMode === CANVAS_MODE_SCALED && fileWorldW > 0 && fileWorldH > 0) {
          state.worldWidth = Math.floor(fileWorldW);
          state.worldHeight = Math.floor(fileWorldH);
          state.stageWidth = state.worldWidth;
          state.stageHeight = state.worldHeight;
        }
        // D5: re-clamp every imported node into the world (rectangle-aware).
        loadedShapes.forEach(function (sh) {
          const c = clampToStage(sh.cx, sh.cy, { w: sh.width, h: sh.height }, state.stageWidth, state.stageHeight);
          sh.cx = c.cx;
          sh.cy = c.cy;
        });
      }

      state.dbName = sanitizeDbName(pkg.DB_Name || manifest.DB_Name || 'imported_canvas');
      const parsedPkgVer = parseInt(pkg.Package_Version, 10);
      state.packageVersion = Number.isNaN(parsedPkgVer) ? 1 : parsedPkgVer;
      state.shapes = loadedShapes;
      state.selectedShapeId = null;
      state.nextId = Math.max(metaNextId, maxId + 1);
      state.showGrid = loadedShowGrid;
      if (canvasMode === CANVAS_MODE_LEGACY) {
        if (loadedStageWidth) state.stageWidth = loadedStageWidth;
        if (loadedStageHeight) state.stageHeight = loadedStageHeight;
      }
      state.history = [];
      state.future = [];
      state.isInitialized = true;

      notify('file:import');
      return {
        ok: true,
        dbName: state.dbName,
        objectCount: loadedShapes.length,
        warnings: importWarnings,
        fileCanvasMode: fileCanvasMode
      };
    }

    /* -------------------------------------------------------------------------
       History & Object CRUD
       ------------------------------------------------------------------------- */
    function snapshot() {
      state.history.push(JSON.stringify(state.shapes));
      if (state.history.length > 50) state.history.shift();
      state.future.length = 0;
    }

    function undo() {
      if (!state.history.length) return false;
      state.future.push(JSON.stringify(state.shapes));
      state.shapes = JSON.parse(state.history.pop());
      if (!state.shapes.some(function (s) { return s.id === state.selectedShapeId; })) {
        state.selectedShapeId = null;
      }
      notify('edit:undo');
      return true;
    }

    function redo() {
      if (!state.future.length) return false;
      state.history.push(JSON.stringify(state.shapes));
      state.shapes = JSON.parse(state.future.pop());
      if (!state.shapes.some(function (s) { return s.id === state.selectedShapeId; })) {
        state.selectedShapeId = null;
      }
      notify('edit:redo');
      return true;
    }

    // Mode >= 1: stage args are viewport hints; the world never changes from call arguments.
    function applyViewportHint(stageW, stageH) {
      if (isPositive(stageW)) state.viewportWidth = stageW;
      if (isPositive(stageH)) state.viewportHeight = stageH;
    }

    // extra: {width, height} rectangle dimensions, honoured only when canvas_mode >= 1.
    function addObject(type, targetCx, targetCy, size, stageW, stageH, extra) {
      if (canvasMode === CANVAS_MODE_LEGACY) {
        if (stageW) state.stageWidth = stageW;
        if (stageHeightOrFallback(stageH)) state.stageHeight = stageH;
      } else {
        applyViewportHint(stageW, stageH);
        if (!Number.isFinite(targetCx) || !Number.isFinite(targetCy)) return null;
      }

      const safeSize = (Number.isFinite(size) && size > 0) ? size : DEFAULT_OBJECT_SIZE;
      const rectW = (canvasMode >= CANVAS_MODE_SCALED && extra && isPositive(extra.width)) ? extra.width : 0;
      const rectH = (canvasMode >= CANVAS_MODE_SCALED && extra && isPositive(extra.height)) ? extra.height : 0;
      const mover = canvasMode >= CANVAS_MODE_SCALED ? { w: rectW || safeSize, h: rectH || safeSize } : safeSize;
      const snappedDrop = snapPoint(targetCx, targetCy);
      const placed = resolveDropPosition(state.shapes, snappedDrop.cx, snappedDrop.cy, mover, state.stageWidth, state.stageHeight);
      if (!placed) return null;

      snapshot();
      const id = state.nextId++;
      const objType = type || 'square';
      const now = getIsoTimestamp();
      const newObj = {
        id: id,
        uuid: generateUuidV4(),
        entityName: makeEntityName(objType, id),
        type: objType,
        label: objType.charAt(0).toUpperCase() + objType.slice(1) + ' ' + id,
        cx: placed.cx,
        cy: placed.cy,
        size: safeSize,
        zIndex: 2,
        updatedAt: now
      };
      if (rectW) newObj.width = rectW;
      if (rectH) newObj.height = rectH;
      state.shapes.push(newObj);
      state.selectedShapeId = newObj.id;
      notify('object:add');
      return newObj;
    }

    function stageHeightOrFallback(h) {
      return Number.isFinite(h) && h > 0;
    }

    function moveObject(id, targetCx, targetCy, stageW, stageH) {
      const shape = state.shapes.find(function (s) { return s.id === id; });
      if (!shape) return null;
      if (canvasMode === CANVAS_MODE_LEGACY) {
        if (stageW) state.stageWidth = stageW;
        if (stageH) state.stageHeight = stageH;
      } else {
        applyViewportHint(stageW, stageH);
        if (!Number.isFinite(targetCx) || !Number.isFinite(targetCy)) return null;
      }

      const snappedTarget = snapPoint(targetCx, targetCy);
      const resolved = resolveDragPosition(
        state.shapes,
        snappedTarget.cx,
        snappedTarget.cy,
        canvasMode >= CANVAS_MODE_SCALED
          ? { w: isPositive(shape.width) ? shape.width : shape.size, h: isPositive(shape.height) ? shape.height : shape.size }
          : shape.size,
        state.stageWidth,
        state.stageHeight,
        shape.id,
        shape.cx,
        shape.cy
      );

      shape.cx = resolved.cx;
      shape.cy = resolved.cy;
      shape.updatedAt = getIsoTimestamp();
      notify('object:move');
      return shape;
    }

    function selectObject(id) {
      if (state.selectedShapeId === id) return;
      state.selectedShapeId = id;
      notify('object:select');
    }

    function deleteObject(id) {
      const exists = state.shapes.some(function (s) { return s.id === id; });
      if (!exists) return false;
      snapshot();
      state.shapes = state.shapes.filter(function (s) { return s.id !== id; });
      if (state.selectedShapeId === id) state.selectedShapeId = null;
      notify('object:delete');
      return true;
    }

    function deleteSelected() {
      if (state.selectedShapeId == null) return false;
      return deleteObject(state.selectedShapeId);
    }

    function clearCanvas() {
      if (!state.shapes.length) return false;
      snapshot();
      state.shapes = [];
      state.selectedShapeId = null;
      notify('canvas:clear');
      return true;
    }

    function setStageMetrics(w, h) {
      if (canvasMode === CANVAS_MODE_LEGACY) {
        state.stageWidth = w;
        state.stageHeight = h;
      } else {
        applyViewportHint(w, h);
      }
    }

    function pageOfPoint(cx, cy) {
      return pageOf(pageCfg, cx, cy);
    }

    function pageLocal(cx, cy) {
      const p = pageOf(pageCfg, cx, cy);
      return { col: p.col, row: p.row, x: cx - p.col * pageCfg.pageWidth, y: cy - p.row * pageCfg.pageHeight };
    }

    function pageBounds(col, row) {
      return { x: col * pageCfg.pageWidth, y: row * pageCfg.pageHeight, width: pageCfg.pageWidth, height: pageCfg.pageHeight };
    }

    function setShowGrid(flag) {
      state.showGrid = Boolean(flag);
      notify('view:grid');
    }

    // Snap-to-grid view preference. Not part of the BEJSON export, so file bytes never change.
    function setSnapToGrid(flag) {
      state.snapToGrid = Boolean(flag);
      notify('view:snap');
    }

    // Returns the target snapped to the grid when snapping is enabled, otherwise unchanged.
    function snapPoint(cx, cy) {
      if (!state.snapToGrid) return { cx: cx, cy: cy };
      return snapToGrid(cx, cy, state);
    }

    return {
      state: state,
      subscribe: subscribe,
      notify: notify,
      snapshot: snapshot,
      createNewFile: createNewFile,
      importMfdb132: importMfdb132,
      addObject: addObject,
      moveObject: moveObject,
      selectObject: selectObject,
      deleteObject: deleteObject,
      deleteSelected: deleteSelected,
      clearCanvas: clearCanvas,
      undo: undo,
      redo: redo,
      setStageMetrics: setStageMetrics,
      setViewportMetrics: setStageMetrics,
      pageOf: pageOfPoint,
      pageLocal: pageLocal,
      pageBounds: pageBounds,
      setShowGrid: setShowGrid,
      setSnapToGrid: setSnapToGrid,
      snapPoint: snapPoint,
      buildCanvasMetaEntityDoc: buildCanvasMetaEntityDoc,
      buildObjectEntityDoc: buildObjectEntityDoc,
      buildMfdbManifest: buildMfdbManifest,
      buildLivePositionSchema: buildLivePositionSchema,
      buildMfdb132Package: buildMfdb132Package,
      validateMfdb132: validateMfdb132
    };
  }

  const CanvasCoreExports = {
    VERSION: '1.2.0',
    RELEASE_VERSION: 300,
    BEHTML_LANES: BEHTML_LANES,
    BEHTML_RY: BEHTML_RY,
    MFDB_MANIFEST_FILENAME: MFDB_MANIFEST_FILENAME,
    MFDB_CHUNK_SCHEMA_VERSION: MFDB_CHUNK_SCHEMA_VERSION,
    CHUNKED_105A_FIELDS: CHUNKED_105A_FIELDS,
    MFDB_MANIFEST_FIELDS: MFDB_MANIFEST_FIELDS,
    CANVAS_META_FIELDS: CANVAS_META_FIELDS,
    CANVAS_META_FIELDS_V2: CANVAS_META_FIELDS_V2,
    CANVAS_MODE_LEGACY: CANVAS_MODE_LEGACY,
    CANVAS_MODE_SCALED: CANVAS_MODE_SCALED,
    CANVAS_MODE_PAGED: CANVAS_MODE_PAGED,
    DEFAULT_WORLD_WIDTH: DEFAULT_WORLD_WIDTH,
    DEFAULT_WORLD_HEIGHT: DEFAULT_WORLD_HEIGHT,
    DEFAULT_PAGE_WIDTH: DEFAULT_PAGE_WIDTH,
    DEFAULT_PAGE_HEIGHT: DEFAULT_PAGE_HEIGHT,
    DEFAULT_SNAP_SIZE: DEFAULT_SNAP_SIZE,
    pageOf: pageOf,
    OBJECT_ENTITY_FIELDS: OBJECT_ENTITY_FIELDS,
    createCanvasStore: createCanvasStore,
    sanitizeDbName: sanitizeDbName,
    makeEntityName: makeEntityName,
    generateUuidV4: generateUuidV4,
    sha256Hex: sha256Hex,
    clampToStage: clampToStage,
    snapToGrid: snapToGrid,
    hasOverlap: hasOverlap,
    resolveMTV: resolveMTV,
    resolveDragPosition: resolveDragPosition,
    resolveDropPosition: resolveDropPosition
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = CanvasCoreExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_CORE = CanvasCoreExports;
  }
})();
