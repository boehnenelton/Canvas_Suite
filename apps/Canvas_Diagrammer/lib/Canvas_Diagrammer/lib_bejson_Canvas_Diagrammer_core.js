/**
 * Library:        lib_bejson_Canvas_Diagrammer_core.js
 * Family:         Canvas_Diagrammer
 * Description:    Core engine for Canvas_Diagrammer built on immutable
 *                 CanvasCore and Core BEJSON/MFDB/Chunking libraries.
 *                 All BEJSON/MFDB file mutations and 1.32 chunking operations
 *                 delegate directly to lib_bejson_Core_bejson_core,
 *                 lib_bejson_Core_mfdb_core, and lib_bejson_Core_bejson_chunking
 *                 (MFDB140Archive session lock & atomic commit).
 * Version:        1.0.2
 * Release_Version: 320
 * Date Created:   2026-11-27
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  bde7de0c-f554-4a66-852e-679c6702bac5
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
    ? require('./lib_bejson_Canvas_Diagrammer_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS : null);

  const DiagrammerValidator = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Diagrammer_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_VALIDATOR : null);

  /* -------------------------------------------------------------------------
     BEJSON Construction & Field-Map Helpers (via lib_bejson_Core_bejson_core)
     ------------------------------------------------------------------------- */
  function serializeBejsonViaCore(doc) {
    if (Core && typeof Core.bejson_core_serialize === 'function') {
      return Core.bejson_core_serialize(doc) + '\n';
    }
    return JSON.stringify(doc, null, 2) + '\n';
  }

  function ensure105FieldUuids(fields) {
    return (fields || []).map(function (f) {
      if (f && f.field_uuid) return { name: f.name, type: f.type, field_uuid: f.field_uuid };
      const uid = (Core && typeof Core.bejson_core_generate_uuid_v4 === 'function')
        ? Core.bejson_core_generate_uuid_v4()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            const r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
          });
      return { name: f.name, type: f.type, field_uuid: uid };
    });
  }

  function addRecordCompat(doc, row) {
    const is105 = /^105/.test(String((doc && doc.Format_Version) || ''));
    if (is105 && Array.isArray(doc.Fields)) {
      doc.Fields = ensure105FieldUuids(doc.Fields);
    }
    if (is105 && Core && typeof Core.bejson_core_add_record_105 === 'function') {
      Core.bejson_core_add_record_105(doc, row);
    } else if (!is105 && Core && typeof Core.bejson_core_add_record === 'function') {
      Core.bejson_core_add_record(doc, row);
    } else if (is105) {
      const uid = (Core && typeof Core.bejson_core_generate_uuid_v4 === 'function')
        ? Core.bejson_core_generate_uuid_v4()
        : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
            const r = (Math.random() * 16) | 0;
            return (c === 'x' ? r : ((r & 0x3) | 0x8)).toString(16);
          });
      doc.Values.push([uid].concat(row));
    } else {
      doc.Values.push(row);
    }
  }

  function buildEntityDocViaCore(entityName, fields, rows, parentRel) {
    const doc = {
      Format: 'BEJSON',
      Format_Version: '105',
      Format_Creator: Schemas.FORMAT_CREATOR,
      Parent_Hierarchy: parentRel || '../105a.mfdb.bejson',
      Records_Type: [entityName],
      Fields: ensure105FieldUuids(fields),
      Values: []
    };
    if (Core && typeof Core.bejson_core_get_field_map === 'function') {
      Core.bejson_core_get_field_map(doc);
    }
    for (let i = 0; i < rows.length; i++) {
      addRecordCompat(doc, rows[i]);
    }
    return doc;
  }

  function readRowsByFieldMap(doc) {
    const fm = (Core && typeof Core.bejson_core_get_field_map === 'function')
      ? Core.bejson_core_get_field_map(doc)
      : {};
    const fields = Array.isArray(doc && doc.Fields) ? doc.Fields : [];
    if (Object.keys(fm).length === 0) {
      for (let i = 0; i < fields.length; i++) {
        fm[fields[i].name] = i;
      }
    }
    const values = Array.isArray(doc && doc.Values) ? doc.Values : [];
    const out = [];
    for (let r = 0; r < values.length; r++) {
      const row = values[r];
      const obj = {};
      for (const k in fm) {
        if (Object.prototype.hasOwnProperty.call(fm, k)) {
          obj[k] = row[fm[k]];
        }
      }
      out.push(obj);
    }
    return out;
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

  /* -------------------------------------------------------------------------
     Node File I/O — Strictly via MfdbCore & Chunking (MFDB140Archive)
     ------------------------------------------------------------------------- */
  let tempSeq = 0;

  function writeDiagramStoreToFileViaCore(destPath, store) {
    if (!fs || !path) {
      throw new Error('Core file writers require Node.js.');
    }
    const resolvedDest = path.resolve(destPath);
    const parentDir = path.dirname(resolvedDest);
    if (!fs.existsSync(parentDir)) {
      fs.mkdirSync(parentDir, { recursive: true });
    }
    const pkg = store.exportMfdb132();
    const serialized = serializeBejsonViaCore(pkg);
    if (CoreValidator && typeof CoreValidator.bejson_validator_validate_string === 'function') {
      const vc = CoreValidator.bejson_validator_validate_string(serialized);
      if (vc === false || (vc && typeof vc === 'object' && vc.valid === false)) {
        throw new Error('BEJSON 105a package validation failed: ' + JSON.stringify((vc && vc.errors) || vc));
      }
    }
    const tmpPath = `${resolvedDest}.tmp.${process.pid}.${++tempSeq}`;
    fs.writeFileSync(tmpPath, serialized, 'utf8');
    fs.renameSync(tmpPath, resolvedDest);
    return resolvedDest;
  }

  function loadDiagramStoreFromFileViaCore(targetPath, store) {
    if (!fs || !path) {
      throw new Error('Core file readers require Node.js.');
    }
    const resolvedSrc = path.resolve(targetPath);
    if (!fs.existsSync(resolvedSrc)) {
      throw new Error(`Diagram file not found: ${resolvedSrc}`);
    }
    const rawText = fs.readFileSync(resolvedSrc, 'utf8');
    const rawPkg = JSON.parse(rawText);
    const res = store.importMfdb132(rawPkg);
    if (!res.ok) {
      throw new Error(`Import validation failed: ${res.errors.join(' | ')}`);
    }
    return { manifestPath: resolvedSrc, store };
  }

  /* -------------------------------------------------------------------------
     Diagrammer Store Factory
     ------------------------------------------------------------------------- */
  function createDiagrammerStore(options) {
    const opts = options || {};
    const canvasMode = (opts.canvasMode !== undefined) ? Number(opts.canvasMode) : 1;
    let backingStore = CanvasCore
      ? CanvasCore.createCanvasStore({
          canvasMode: canvasMode,
          worldWidth: opts.worldWidth || 2560,
          worldHeight: opts.worldHeight || 1440,
          strictImport: true,
          validator: { bejson: CoreValidator, mfdb: MfdbValidator }
        })
      : null;

    const state = {
      diagramUuid: uuid(),
      dbName: CanvasCore ? CanvasCore.sanitizeDbName(opts.name || 'untitled_diagram') : (opts.name || 'untitled_diagram'),
      anchorMode: (opts.anchorMode === Schemas.ANCHOR_MODE_COMPLEX)
        ? Schemas.ANCHOR_MODE_COMPLEX
        : Schemas.ANCHOR_MODE_SIMPLE,
      autoAnchor: Boolean(opts.autoAnchor),
      theme: (opts.theme === 'light') ? 'light' : 'dark',
      canvasMode: canvasMode,
      worldWidth: backingStore ? backingStore.state.worldWidth || 2560 : 2560,
      worldHeight: backingStore ? backingStore.state.worldHeight || 1440 : 1440,
      showGrid: Boolean(opts.showGrid),
      snapToGrid: Boolean(opts.snapToGrid),
      isInitialized: false,
      activeToolId: 'selector',
      activeOptionByTool: {
        selector: 'selector-primary',
        shape: 'square',
        paint: Schemas.ACCENT_RED,
        line: 'neutral'
      },
      activeShapeType: 'square',
      activePaintColor: Schemas.ACCENT_RED,
      selectedShapeId: null,
      selectedLineId: null,
      shapes: [],
      lines: [],
      nextShapeId: 1,
      nextLineId: 1,
      history: [],
      future: [],
      updatedAt: new Date().toISOString()
    };

    let territoryStoreRef = (opts && opts.territoryStore) ? opts.territoryStore : null;

    function setTerritoryStore(tStore) {
      territoryStoreRef = tStore || null;
      return territoryStoreRef;
    }

    function getTerritoryStore() {
      return territoryStoreRef;
    }

    const listeners = new Set();

    function notify(eventType, detail) {
      state.updatedAt = new Date().toISOString();
      listeners.forEach(function (fn) {
        try { fn(state, eventType, detail); } catch (_) { /* ignore */ }
      });
    }

    function subscribe(fn) {
      if (typeof fn === 'function') listeners.add(fn);
      return function () { listeners.delete(fn); };
    }

    function cloneStateSnapshot() {
      return JSON.stringify({
        anchorMode: state.anchorMode,
        theme: state.theme,
        shapes: state.shapes,
        lines: state.lines,
        nextShapeId: state.nextShapeId,
        nextLineId: state.nextLineId,
        selectedShapeId: state.selectedShapeId,
        selectedLineId: state.selectedLineId
      });
    }

    function restoreSnapshot(raw) {
      const snap = JSON.parse(raw);
      state.anchorMode = snap.anchorMode;
      state.theme = snap.theme;
      state.shapes = snap.shapes;
      state.lines = snap.lines;
      state.nextShapeId = snap.nextShapeId;
      state.nextLineId = snap.nextLineId;
      state.selectedShapeId = snap.selectedShapeId;
      state.selectedLineId = snap.selectedLineId;
    }

    function snapshot() {
      state.history.push(cloneStateSnapshot());
      if (state.history.length > 50) state.history.shift();
      state.future = [];
    }

    function undo() {
      if (state.history.length === 0) return false;
      state.future.push(cloneStateSnapshot());
      restoreSnapshot(state.history.pop());
      notify('history:undo');
      return true;
    }

    function redo() {
      if (state.future.length === 0) return false;
      state.history.push(cloneStateSnapshot());
      restoreSnapshot(state.future.pop());
      notify('history:redo');
      return true;
    }

    function getShapeById(id) {
      const numId = Number(id);
      return state.shapes.find(function (s) { return s.id === numId; }) || null;
    }

    function getLineById(id) {
      const numId = Number(id);
      return state.lines.find(function (l) { return l.id === numId; }) || null;
    }

    function getShapeAnchors(shape) {
      if (!shape) return {};
      if (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE) {
        return { C: { x: shape.cx, y: shape.cy } };
      }
      const scale = (shape.type === 'diamond') ? Math.SQRT2 : 1;
      const hw = Math.round((Number(shape.width || 64) / 2) * scale);
      const hh = Math.round((Number(shape.height || 64) / 2) * scale);
      return {
        N: { x: shape.cx, y: shape.cy - hh },
        W: { x: shape.cx - hw, y: shape.cy },
        S: { x: shape.cx, y: shape.cy + hh },
        E: { x: shape.cx + hw, y: shape.cy }
      };
    }

    function resolveClosestAnchor(shape, targetX, targetY, excludeAnchor) {
      if (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE) return 'C';
      const anchors = getShapeAnchors(shape);
      let bestKey = null;
      let bestDist = Infinity;
      for (const key of Schemas.COMPLEX_ANCHORS) {
        if (excludeAnchor && key === excludeAnchor) continue;
        const pt = anchors[key];
        const dx = pt.x - targetX;
        const dy = pt.y - targetY;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
          bestDist = dist;
          bestKey = key;
        }
      }
      return bestKey || 'N';
    }

    function getPairSiblingLines(idA, idB, ignoreLineId) {
      if (!idA || !idB) return [];
      const minId = Math.min(Number(idA), Number(idB));
      const maxId = Math.max(Number(idA), Number(idB));
      return state.lines.filter(function (l) {
        if (ignoreLineId && l.id === Number(ignoreLineId)) return false;
        if (!l.srcShapeId || !l.dstShapeId) return false;
        const lMin = Math.min(l.srcShapeId, l.dstShapeId);
        const lMax = Math.max(l.srcShapeId, l.dstShapeId);
        return lMin === minId && lMax === maxId;
      });
    }

    function effectivePairDirKey(srcShapeId, dstShapeId, flowMode) {
      const fm = flowMode || 'neutral';
      if (fm === 'directed') {
        const minId = Math.min(Number(srcShapeId), Number(dstShapeId));
        return Number(srcShapeId) === minId ? 'directed_fwd' : 'directed_rev';
      }
      return fm;
    }

    function assertPairConnectionAllowed(srcShapeId, srcAnchor, dstShapeId, dstAnchor, flowMode, ignoreLineId) {
      if (!srcShapeId || !dstShapeId) return;
      if (Number(srcShapeId) === Number(dstShapeId)) {
        throw new Error('Cannot connect a shape to itself.');
      }
      const siblings = getPairSiblingLines(srcShapeId, dstShapeId, ignoreLineId);
      if (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE) {
        if (siblings.length >= 1) {
          throw new Error('Simple mode allows only 1 connection between the same shape pair.');
        }
        return;
      }
      if (siblings.length >= 2) {
        throw new Error('Complex mode allows at most 2 connections between the same shape pair.');
      }
      if (siblings.length === 1) {
        const sib = siblings[0];
        const sibSrcAnchor = (sib.srcShapeId === Number(srcShapeId)) ? sib.srcAnchor : sib.dstAnchor;
        const sibDstAnchor = (sib.srcShapeId === Number(dstShapeId)) ? sib.srcAnchor : sib.dstAnchor;
        if (srcAnchor === sibSrcAnchor || dstAnchor === sibDstAnchor) {
          throw new Error('Complex mode second connection between the same shapes must use different anchors on both shapes.');
        }
        const candDir = effectivePairDirKey(srcShapeId, dstShapeId, flowMode);
        const sibDir = effectivePairDirKey(sib.srcShapeId, sib.dstShapeId, sib.flowMode);
        if (candDir === sibDir) {
          throw new Error('Complex mode second connection between the same shapes must not have the same flow direction.');
        }
      }
    }

    function resolveLineEndpoints(line) {
      let sx = Number(line.srcX || 0);
      let sy = Number(line.srcY || 0);
      let dx = Number(line.dstX || 0);
      let dy = Number(line.dstY || 0);

      const srcShape = line.srcShapeId ? getShapeById(line.srcShapeId) : null;
      const dstShape = line.dstShapeId ? getShapeById(line.dstShapeId) : null;

      if (srcShape) {
        const anchors = getShapeAnchors(srcShape);
        const key = (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE)
          ? 'C'
          : (anchors[line.srcAnchor] ? line.srcAnchor : 'E');
        sx = anchors[key].x;
        sy = anchors[key].y;
      }

      if (dstShape) {
        const anchors = getShapeAnchors(dstShape);
        const key = (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE)
          ? 'C'
          : (anchors[line.dstAnchor] ? line.dstAnchor : 'W');
        dx = anchors[key].x;
        dy = anchors[key].y;
      }

      return { srcX: sx, srcY: sy, dstX: dx, dstY: dy };
    }

    function reanchorLine(line) {
      if (!state.autoAnchor || state.anchorMode !== Schemas.ANCHOR_MODE_COMPLEX || !line) return;
      const srcShape = line.srcShapeId ? getShapeById(line.srcShapeId) : null;
      const dstShape = line.dstShapeId ? getShapeById(line.dstShapeId) : null;
      const siblings = (srcShape && dstShape) ? getPairSiblingLines(srcShape.id, dstShape.id, line.id) : [];
      const sib = (siblings.length > 0 && siblings[0].id < line.id) ? siblings[0] : null;
      const excludeSrc = sib ? (sib.srcShapeId === srcShape.id ? sib.srcAnchor : sib.dstAnchor) : null;
      const excludeDst = sib ? (sib.srcShapeId === dstShape.id ? sib.srcAnchor : sib.dstAnchor) : null;

      if (srcShape) {
        const tx = dstShape ? dstShape.cx : Number(line.dstX || srcShape.cx);
        const ty = dstShape ? dstShape.cy : Number(line.dstY || srcShape.cy);
        line.srcAnchor = resolveClosestAnchor(srcShape, tx, ty, excludeSrc);
      }
      if (dstShape) {
        const sx = srcShape ? srcShape.cx : Number(line.srcX || dstShape.cx);
        const sy = srcShape ? srcShape.cy : Number(line.srcY || dstShape.cy);
        line.dstAnchor = resolveClosestAnchor(dstShape, sx, sy, excludeDst);
      }
    }

    function reanchorAllLines(shapeIdFilter) {
      if (!state.autoAnchor || state.anchorMode !== Schemas.ANCHOR_MODE_COMPLEX) return;
      for (let i = 0; i < state.lines.length; i++) {
        const l = state.lines[i];
        if (shapeIdFilter && l.srcShapeId !== shapeIdFilter && l.dstShapeId !== shapeIdFilter) continue;
        reanchorLine(l);
      }
    }

    function createNewDiagram(optsNew) {
      const cfg = optsNew || {};
      state.diagramUuid = uuid();
      state.dbName = CanvasCore
        ? CanvasCore.sanitizeDbName(cfg.name || state.dbName || 'untitled_diagram')
        : (cfg.name || 'untitled_diagram');
      state.anchorMode = (cfg.anchorMode === Schemas.ANCHOR_MODE_COMPLEX)
        ? Schemas.ANCHOR_MODE_COMPLEX
        : Schemas.ANCHOR_MODE_SIMPLE;
      state.autoAnchor = (state.anchorMode === Schemas.ANCHOR_MODE_COMPLEX) && Boolean(cfg.autoAnchor);
      state.theme = (cfg.theme === 'light') ? 'light' : 'dark';
      if (cfg.canvasMode !== undefined && cfg.canvasMode !== null) {
        const parsedMode = Number(cfg.canvasMode);
        if (parsedMode === 0 || parsedMode === 1 || parsedMode === 2) {
          state.canvasMode = parsedMode;
          if (CanvasCore) {
            backingStore = CanvasCore.createCanvasStore({
              canvasMode: state.canvasMode,
              strictImport: state.canvasMode >= 1
            });
          }
        }
      }
      state.shapes = [];
      state.lines = [];
      state.nextShapeId = 1;
      state.nextLineId = 1;
      state.selectedShapeId = null;
      state.selectedLineId = null;
      state.history = [];
      state.future = [];
      state.isInitialized = true;
      if (backingStore) {
        backingStore.createNewFile(state.dbName);
      }
      notify('diagram:new');
      return { dbName: state.dbName, anchorMode: state.anchorMode, autoAnchor: state.autoAnchor, theme: state.theme, canvasMode: state.canvasMode };
    }

    // Snap-to-grid (view preference): quantize a centre via the shared canvas core helper.
    function applySnap(cx, cy) {
      if (!state.snapToGrid || !CanvasCore || typeof CanvasCore.snapToGrid !== 'function' || !backingStore) {
        return { cx: cx, cy: cy };
      }
      return CanvasCore.snapToGrid(cx, cy, backingStore.state);
    }

    function addShape(shapeOpts) {
      const sOpts = shapeOpts || {};
      const type = Schemas.VALID_SHAPE_TYPES.indexOf(sOpts.type) !== -1 ? sOpts.type : 'square';
      const defaultW = (type === 'rectangle') ? 128 : 64;
      const defaultH = 64;
      const width = (sOpts.width !== undefined && sOpts.width !== null) ? Number(sOpts.width) : defaultW;
      const height = (sOpts.height !== undefined && sOpts.height !== null) ? Number(sOpts.height) : defaultH;
      if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(height) || height <= 0) {
        throw new Error('Shape width and height must be positive finite numbers.');
      }
      let cx = Number(sOpts.cx !== undefined ? sOpts.cx : 160);
      let cy = Number(sOpts.cy !== undefined ? sOpts.cy : 160);
      if (!Number.isFinite(cx) || !Number.isFinite(cy)) {
        throw new Error('Shape coordinates (cx, cy) must be finite numbers.');
      }
      const snappedDrop = applySnap(cx, cy);
      cx = snappedDrop.cx;
      cy = snappedDrop.cy;

      if (CanvasCore && typeof CanvasCore.resolveDropPosition === 'function' && backingStore) {
        const placed = CanvasCore.resolveDropPosition(
          state.shapes.map(function (s) {
            return { id: s.id, cx: s.cx, cy: s.cy, width: s.width, height: s.height, size: Math.max(s.width, s.height) };
          }),
          cx, cy, { w: width, h: height }, state.worldWidth, state.worldHeight
        );
        if (placed) {
          cx = placed.cx;
          cy = placed.cy;
        }
      }

      snapshot();
      const id = state.nextShapeId++;
      const parentNodeId = (sOpts.parentNode !== undefined && sOpts.parentNode !== null && Number(sOpts.parentNode) > 0) ? Number(sOpts.parentNode) : 0;
      const parentShape = parentNodeId > 0 ? getShapeById(parentNodeId) : null;
      const isTierOne = Boolean(parentShape && (!parentShape.parentNode || parentShape.parentNode === 0));
      const color = isTierOne ? parentShape.color : (sOpts.color || Schemas.getDefaultShapeColor(state.theme));
      const fontColor = isTierOne ? parentShape.fontColor : Schemas.resolveFontColorForPaint(color, state.theme);
      const shape = {
        id: id,
        uuid: uuid(),
        entityName: `shape_${String(id).padStart(3, '0')}`,
        objectType: 'shape',
        type: type,
        label: Schemas.clampShapeLabel(sOpts.label !== undefined ? sOpts.label : `${type}_${id}`),
        context: sOpts.context !== undefined ? String(sOpts.context) : '',
        cx: cx,
        cy: cy,
        width: width,
        height: height,
        color: color,
        fontColor: fontColor,
        zIndex: Schemas.Z_LAYERS.SHAPES,
        customFields: Array.isArray(sOpts.customFields) ? sOpts.customFields.slice() : [],
        parentNode: parentNodeId,
        tier: isTierOne ? 1 : 0
      };
      state.shapes.push(shape);
      if (isTierOne) {
        const lineId = state.nextLineId++;
        state.lines.push({
          id: lineId,
          uuid: uuid(),
          entityName: `line_${String(lineId).padStart(3, '0')}`,
          objectType: 'line',
          srcShapeId: parentShape.id,
          srcAnchor: 'auto',
          dstShapeId: shape.id,
          dstAnchor: 'auto',
          flowMode: 'forward',
          zIndex: Schemas.Z_LAYERS.LINES,
          irremovable: true
        });
      }
      state.selectedShapeId = id;
      state.selectedLineId = null;
      state.isInitialized = true;
      notify('shape:add', shape);
      return shape;
    }

    function moveShape(id, cx, cy, skipSnapshot) {
      const shape = getShapeById(id);
      if (!shape) throw new Error(`Shape not found: ${id}`);
      let nextX = Number(cx);
      let nextY = Number(cy);
      if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) {
        throw new Error('Target coordinates (cx, cy) must be finite numbers.');
      }
      const snappedTarget = applySnap(nextX, nextY);
      nextX = snappedTarget.cx;
      nextY = snappedTarget.cy;
      if (!skipSnapshot) snapshot();
      if (CanvasCore && typeof CanvasCore.resolveDragPosition === 'function') {
        const others = state.shapes.filter(function (s) { return s.id !== shape.id; }).map(function (s) {
          return { id: s.id, cx: s.cx, cy: s.cy, width: s.width, height: s.height, size: Math.max(s.width, s.height) };
        });
        const resolved = CanvasCore.resolveDragPosition(
          others, nextX, nextY, { w: shape.width, h: shape.height }, state.worldWidth, state.worldHeight, shape.id, shape.cx, shape.cy
        );
        nextX = resolved.cx;
        nextY = resolved.cy;
      }
      shape.cx = nextX;
      shape.cy = nextY;
      reanchorAllLines(shape.id);
      notify('shape:move', shape);
      return shape;
    }

    function resizeShape(id, width, height) {
      const shape = getShapeById(id);
      if (!shape) throw new Error(`Shape not found: ${id}`);
      const nextW = (width !== undefined && width !== null) ? Number(width) : shape.width;
      const nextH = (height !== undefined && height !== null) ? Number(height) : shape.height;
      if (!Number.isFinite(nextW) || !Number.isFinite(nextH)) {
        throw new Error('Shape width and height must be finite numbers.');
      }
      snapshot();
      shape.width = Math.max(32, nextW);
      shape.height = Math.max(32, nextH);
      reanchorAllLines(shape.id);
      notify('shape:resize', shape);
      return shape;
    }

    function paintShape(id, paintHex) {
      const shape = getShapeById(id);
      if (!shape) throw new Error(`Shape not found: ${id}`);
      const allowed = Schemas.getPaintSwatches(state.theme).map(function (c) { return c.toUpperCase(); });
      const normalized = String(paintHex || '').trim().toUpperCase();
      if (allowed.indexOf(normalized) === -1) {
        throw new Error(`Color '${paintHex}' is not in the ${state.theme} theme palette (${allowed.join(', ')}).`);
      }
      snapshot();
      shape.color = normalized;
      shape.fontColor = Schemas.resolveFontColorForPaint(normalized, state.theme);
      notify('shape:paint', shape);
      return shape;
    }

    function updateShapeProps(id, props) {
      const shape = getShapeById(id);
      if (!shape) throw new Error(`Shape not found: ${id}`);
      const pOpts = props || {};
      if (pOpts.color !== undefined) {
        const hex = String(pOpts.color || '').trim().toUpperCase();
        if (!/^#[0-9A-F]{6}$/.test(hex)) {
          throw new Error(`Invalid hex color '${pOpts.color}'. Expected #RRGGBB.`);
        }
      }
      if (pOpts.cx !== undefined && !Number.isFinite(Number(pOpts.cx))) {
        throw new Error('Shape cx must be a finite number.');
      }
      if (pOpts.cy !== undefined && !Number.isFinite(Number(pOpts.cy))) {
        throw new Error('Shape cy must be a finite number.');
      }
      snapshot();
      if (pOpts.label !== undefined) shape.label = Schemas.clampShapeLabel(pOpts.label);
      if (pOpts.context !== undefined) shape.context = String(pOpts.context);
      if (pOpts.color !== undefined) {
        shape.color = String(pOpts.color).trim().toUpperCase();
        shape.fontColor = Schemas.resolveFontColorForPaint(shape.color, state.theme);
      }
      if (pOpts.cx !== undefined || pOpts.cy !== undefined) {
        moveShape(
          id,
          pOpts.cx !== undefined ? Number(pOpts.cx) : shape.cx,
          pOpts.cy !== undefined ? Number(pOpts.cy) : shape.cy,
          true
        );
      }
      notify('shape:update', shape);
      return shape;
    }

    function addCustomField(shapeId, name, type, value) {
      const shape = getShapeById(shapeId);
      if (!shape) throw new Error(`Shape not found: ${shapeId}`);
      const cleanName = String(name || '').trim();
      if (!cleanName || cleanName === '__proto__' || cleanName === 'constructor' || cleanName === 'prototype') {
        throw new Error(`Invalid custom field name '${name}'.`);
      }
      if (Schemas.VALID_CUSTOM_FIELD_TYPES.indexOf(type) === -1) {
        throw new Error(`Invalid custom field type '${type}'.`);
      }
      let typedVal = value;
      if (type === 'number') {
        typedVal = Number(value);
        if (!Number.isFinite(typedVal)) throw new Error(`Custom field '${cleanName}' requires a finite number.`);
      } else if (type === 'integer') {
        typedVal = Number(value);
        if (!Number.isInteger(typedVal)) throw new Error(`Custom field '${cleanName}' requires an integer.`);
      } else if (type === 'boolean') {
        typedVal = Boolean(value);
      } else {
        typedVal = String(value !== undefined && value !== null ? value : '');
      }
      snapshot();
      const idx = shape.customFields.findIndex(function (f) { return f.name === cleanName; });
      const entry = { name: cleanName, type: type, value: typedVal };
      if (idx >= 0) shape.customFields[idx] = entry;
      else shape.customFields.push(entry);
      notify('shape:field_add', { shapeId, entry });
      return entry;
    }

    function removeCustomField(shapeId, name) {
      const shape = getShapeById(shapeId);
      if (!shape) throw new Error(`Shape not found: ${shapeId}`);
      snapshot();
      shape.customFields = shape.customFields.filter(function (f) { return f.name !== name; });
      notify('shape:field_remove', { shapeId, name });
    }

    function deleteShape(id) {
      const numId = Number(id);
      const idx = state.shapes.findIndex(function (s) { return s.id === numId; });
      if (idx === -1) throw new Error(`Shape not found: ${id}`);
      snapshot();
      state.shapes.splice(idx, 1);
      state.lines = state.lines.filter(function (l) {
        return l.srcShapeId !== numId && l.dstShapeId !== numId;
      });
      if (state.selectedShapeId === numId) state.selectedShapeId = null;
      notify('shape:delete', numId);
    }

    function connectLine(lineOpts) {
      const lOpts = lineOpts || {};
      const flowMode = lOpts.flowMode || 'neutral';
      if (Schemas.VALID_FLOW_MODES.indexOf(flowMode) === -1) {
        throw new Error(`Invalid flowMode '${flowMode}'.`);
      }

      const srcShape = lOpts.srcShapeId ? getShapeById(lOpts.srcShapeId) : null;
      const dstShape = lOpts.dstShapeId ? getShapeById(lOpts.dstShapeId) : null;
      if (lOpts.srcShapeId && !srcShape) throw new Error(`Source shape not found: ${lOpts.srcShapeId}`);
      if (lOpts.dstShapeId && !dstShape) throw new Error(`Target shape not found: ${lOpts.dstShapeId}`);

      let srcAnchor = lOpts.srcAnchor || null;
      let dstAnchor = lOpts.dstAnchor || null;
      if (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE) {
        if (srcShape) srcAnchor = 'C';
        if (dstShape) dstAnchor = 'C';
      } else {
        const siblings = (srcShape && dstShape) ? getPairSiblingLines(srcShape.id, dstShape.id, null) : [];
        const sib = siblings.length === 1 ? siblings[0] : null;
        const excludeSrc = sib ? (sib.srcShapeId === srcShape.id ? sib.srcAnchor : sib.dstAnchor) : null;
        const excludeDst = sib ? (sib.srcShapeId === dstShape.id ? sib.srcAnchor : sib.dstAnchor) : null;
        if (srcShape && (!srcAnchor || Schemas.COMPLEX_ANCHORS.indexOf(srcAnchor) === -1)) {
          const refX = dstShape ? dstShape.cx : Number(lOpts.dstX || srcShape.cx + 100);
          const refY = dstShape ? dstShape.cy : Number(lOpts.dstY || srcShape.cy);
          srcAnchor = resolveClosestAnchor(srcShape, refX, refY, excludeSrc);
        }
        if (dstShape && (!dstAnchor || Schemas.COMPLEX_ANCHORS.indexOf(dstAnchor) === -1)) {
          const refX = srcShape ? srcShape.cx : Number(lOpts.srcX || dstShape.cx - 100);
          const refY = srcShape ? srcShape.cy : Number(lOpts.srcY || dstShape.cy);
          dstAnchor = resolveClosestAnchor(dstShape, refX, refY, excludeDst);
        }
      }

      assertPairConnectionAllowed(
        srcShape ? srcShape.id : null,
        srcAnchor,
        dstShape ? dstShape.id : null,
        dstAnchor,
        flowMode,
        null
      );

      snapshot();
      const id = state.nextLineId++;
      const line = {
        id: id,
        uuid: uuid(),
        entityName: `line_${String(id).padStart(3, '0')}`,
        objectType: 'line',
        type: 'line',
        label: Schemas.clampShapeLabel(lOpts.label !== undefined ? lOpts.label : `line_${id}`),
        context: lOpts.context !== undefined ? String(lOpts.context) : '',
        srcShapeId: srcShape ? srcShape.id : null,
        srcAnchor: srcAnchor,
        srcX: srcShape ? srcShape.cx : Number(lOpts.srcX || 0),
        srcY: srcShape ? srcShape.cy : Number(lOpts.srcY || 0),
        dstShapeId: dstShape ? dstShape.id : null,
        dstAnchor: dstAnchor,
        dstX: dstShape ? dstShape.cx : Number(lOpts.dstX || 0),
        dstY: dstShape ? dstShape.cy : Number(lOpts.dstY || 0),
        cx: 0,
        cy: 0,
        flowMode: flowMode,
        color: lOpts.color || Schemas.ACCENT_RED,
        zIndex: Schemas.Z_LAYERS.CONNECTOR_LINES
      };
      const ep = resolveLineEndpoints(line);
      line.srcX = ep.srcX;
      line.srcY = ep.srcY;
      line.dstX = ep.dstX;
      line.dstY = ep.dstY;
      line.cx = Math.round((ep.srcX + ep.dstX) / 2);
      line.cy = Math.round((ep.srcY + ep.dstY) / 2);
      state.lines.push(line);
      state.selectedLineId = id;
      state.selectedShapeId = null;
      state.isInitialized = true;
      notify('line:connect', line);
      return line;
    }

    function moveLineEnd(lineId, endSide, target) {
      const line = getLineById(lineId);
      if (!line) throw new Error(`Line not found: ${lineId}`);
      if (endSide !== 'start' && endSide !== 'end') {
        throw new Error(`Invalid line end '${endSide}'. Expected 'start' or 'end'.`);
      }
      if (!target || typeof target !== 'object') {
        throw new Error('Target endpoint specification is required.');
      }
      if (!target.shapeId && (!Number.isFinite(Number(target.x)) || !Number.isFinite(Number(target.y)))) {
        throw new Error('Free line endpoint requires finite x and y coordinates.');
      }

      let nextSrcId = line.srcShapeId;
      let nextSrcAnchor = line.srcAnchor;
      let nextDstId = line.dstShapeId;
      let nextDstAnchor = line.dstAnchor;

      if (target && target.shapeId) {
        const shape = getShapeById(target.shapeId);
        if (!shape) throw new Error(`Target shape not found: ${target.shapeId}`);
        const anchor = (state.anchorMode === Schemas.ANCHOR_MODE_SIMPLE)
          ? 'C'
          : (Schemas.COMPLEX_ANCHORS.indexOf(target.anchor) !== -1 ? target.anchor : 'N');
        if (endSide === 'start') {
          nextSrcId = shape.id;
          nextSrcAnchor = anchor;
        } else {
          nextDstId = shape.id;
          nextDstAnchor = anchor;
        }
      } else {
        if (endSide === 'start') {
          nextSrcId = null;
          nextSrcAnchor = null;
        } else {
          nextDstId = null;
          nextDstAnchor = null;
        }
      }

      assertPairConnectionAllowed(nextSrcId, nextSrcAnchor, nextDstId, nextDstAnchor, line.flowMode, line.id);

      snapshot();
      line.srcShapeId = nextSrcId;
      line.srcAnchor = nextSrcAnchor;
      line.dstShapeId = nextDstId;
      line.dstAnchor = nextDstAnchor;
      if (!target || !target.shapeId) {
        const x = Number(target.x);
        const y = Number(target.y);
        if (endSide === 'start') {
          line.srcX = x;
          line.srcY = y;
        } else {
          line.dstX = x;
          line.dstY = y;
        }
      }
      const ep = resolveLineEndpoints(line);
      line.srcX = ep.srcX;
      line.srcY = ep.srcY;
      line.dstX = ep.dstX;
      line.dstY = ep.dstY;
      line.cx = Math.round((ep.srcX + ep.dstX) / 2);
      line.cy = Math.round((ep.srcY + ep.dstY) / 2);
      notify('line:move', line);
      return line;
    }

    function setLineFlow(lineId, flowMode) {
      const line = getLineById(lineId);
      if (!line) throw new Error(`Line not found: ${lineId}`);
      if (Schemas.VALID_FLOW_MODES.indexOf(flowMode) === -1) {
        throw new Error(`Invalid flowMode '${flowMode}'.`);
      }
      assertPairConnectionAllowed(line.srcShapeId, line.srcAnchor, line.dstShapeId, line.dstAnchor, flowMode, line.id);
      snapshot();
      line.flowMode = flowMode;
      notify('line:flow', line);
      return line;
    }

    function deleteLine(lineId) {
      const numId = Number(lineId);
      const idx = state.lines.findIndex(function (l) { return l.id === numId; });
      if (idx === -1) throw new Error(`Line not found: ${lineId}`);
      if (state.lines[idx].irremovable) {
        throw new Error('Cannot delete irremovable tier-1 parent link.');
      }
      snapshot();
      state.lines.splice(idx, 1);
      if (state.selectedLineId === numId) state.selectedLineId = null;
      notify('line:delete', numId);
    }

    function setTheme(theme) {
      if (Schemas.VALID_THEMES.indexOf(theme) === -1) {
        throw new Error(`Invalid theme '${theme}'.`);
      }
      snapshot();
      state.theme = theme;
      for (let i = 0; i < state.shapes.length; i++) {
        const s = state.shapes[i];
        if (s.color !== Schemas.ACCENT_RED) {
          s.color = Schemas.getDefaultShapeColor(theme);
        }
        s.fontColor = Schemas.resolveFontColorForPaint(s.color, theme);
      }
      notify('diagram:theme', theme);
    }

    function setAnchorMode(anchorMode) {
      if (Schemas.VALID_ANCHOR_MODES.indexOf(anchorMode) === -1) {
        throw new Error(`Invalid anchorMode '${anchorMode}'.`);
      }
      if (state.isInitialized && anchorMode !== state.anchorMode) {
        throw new Error('Anchor mode is locked at diagram creation and cannot be changed.');
      }
      state.anchorMode = anchorMode;
    }

    function setAutoAnchor(flag) {
      if (state.anchorMode !== Schemas.ANCHOR_MODE_COMPLEX && flag) {
        throw new Error('Auto-anchor is only available in Complex mode.');
      }
      snapshot();
      state.autoAnchor = (state.anchorMode === Schemas.ANCHOR_MODE_COMPLEX) && Boolean(flag);
      if (state.autoAnchor) {
        reanchorAllLines();
      }
      notify('diagram:auto_anchor', state.autoAnchor);
      return state.autoAnchor;
    }

    function buildLiveEntitiesSchema() {
      const objFields = Schemas.DIAGRAM_OBJECT_SCHEMA_FIELDS || [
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
      const doc = {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Schema_Name: 'DiagramObjectEntities',
        DB_Name: state.dbName,
        Records_Type: ['diagram_object'],
        Fields: objFields.map(function (f) { return { name: f.name, type: f.type }; }),
        Values: []
      };
      if (Core && typeof Core.bejson_core_get_field_map === 'function') {
        Core.bejson_core_get_field_map(doc);
      }
      for (let i = 0; i < state.shapes.length; i++) {
        const s = state.shapes[i];
        const eName = s.entityName || `shape_${String(s.id).padStart(3, '0')}`;
        const row = [
          'shape', eName, s.id, s.uuid, s.type, s.label || `${s.type}_${s.id}`,
          s.cx, s.cy, s.width, s.height, '', '', '', s.zIndex
        ];
        addRecordCompat(doc, row);
      }
      for (let i = 0; i < state.lines.length; i++) {
        const l = state.lines[i];
        const eName = l.entityName || `line_${String(l.id).padStart(3, '0')}`;
        const ep = resolveLineEndpoints(l);
        const midX = Math.round((ep.srcX + ep.dstX) / 2);
        const midY = Math.round((ep.srcY + ep.dstY) / 2);
        const srcEp = l.srcShapeId ? `shape_${String(l.srcShapeId).padStart(3, '0')}:${l.srcAnchor || 'C'}` : `(${ep.srcX},${ep.srcY})`;
        const dstEp = l.dstShapeId ? `shape_${String(l.dstShapeId).padStart(3, '0')}:${l.dstAnchor || 'C'}` : `(${ep.dstX},${ep.dstY})`;
        const row = [
          'line', eName, l.id, l.uuid, 'line', l.label || `line_${l.id}`,
          midX, midY, Math.abs(ep.dstX - ep.srcX), Math.abs(ep.dstY - ep.srcY),
          srcEp, dstEp, l.flowMode, l.zIndex
        ];
        addRecordCompat(doc, row);
      }
      return doc;
    }

    function exportMfdb132() {
      const metaDoc = buildEntityDocViaCore('diagram_meta', Schemas.DIAGRAM_META_FIELDS, [[
        state.diagramUuid,
        state.dbName,
        state.anchorMode,
        state.autoAnchor,
        state.theme,
        state.canvasMode,
        state.worldWidth,
        state.worldHeight,
        state.showGrid,
        state.nextShapeId,
        state.nextLineId,
        state.updatedAt
      ]], '../105a.mfdb.bejson');

      const files = [{ name: 'diagram_meta.bejson', ext: 'bejson', rel: 'data/diagram_meta.bejson', doc: metaDoc }];
      const manifestDoc = (MfdbCore && typeof MfdbCore.mfdb_core_create_manifest === 'function')
        ? MfdbCore.mfdb_core_create_manifest(state.dbName, { mfdbVersion: '1.40', author: Schemas.FORMAT_CREATOR })
        : {
            Format: 'BEJSON',
            Format_Version: '105a',
            Format_Creator: Schemas.FORMAT_CREATOR,
            MFDB_Version: '1.40',
            Network_Role: 'Standalone',
            DB_Name: state.dbName,
            Records_Type: ['mfdb'],
            Fields: [
              { name: 'entity_name', type: 'string' },
              { name: 'file_path', type: 'string' },
              { name: 'description', type: 'string' },
              { name: 'record_count', type: 'integer' },
              { name: 'schema_version', type: 'string' },
              { name: 'primary_key', type: 'string' }
            ],
            Values: []
          };

      addRecordCompat(manifestDoc, [
        'diagram_meta', 'data/diagram_meta.bejson', 'Diagram metadata', 1, '1.0', 'diagram_uuid'
      ]);

      for (let i = 0; i < state.shapes.length; i++) {
        const s = state.shapes[i];
        const eName = `shape_${String(s.id).padStart(3, '0')}`;
        const fname = `${eName}.bejson`;
        const sDoc = buildEntityDocViaCore(eName, Schemas.DIAGRAM_SHAPE_FIELDS, [[
          s.id, s.uuid, s.type, s.label, s.context, s.cx, s.cy, s.width, s.height,
          s.color, s.fontColor, s.zIndex, JSON.stringify(s.customFields || []),
          s.parentNode || 0
        ]], '../105a.mfdb.bejson');
        files.push({ name: fname, ext: 'bejson', rel: `data/${fname}`, doc: sDoc });
        addRecordCompat(manifestDoc, [
          eName, `data/${fname}`, `Shape entity ${s.id}`, 1, '1.0', 'shape_id'
        ]);
      }

      for (let i = 0; i < state.lines.length; i++) {
        const l = state.lines[i];
        const eName = `line_${String(l.id).padStart(3, '0')}`;
        const fname = `${eName}.bejson`;
        const ep = resolveLineEndpoints(l);
        const lDoc = buildEntityDocViaCore(eName, Schemas.DIAGRAM_LINE_FIELDS, [[
          l.id, l.uuid,
          l.srcShapeId !== null ? l.srcShapeId : 0,
          l.srcAnchor || '',
          ep.srcX, ep.srcY,
          l.dstShapeId !== null ? l.dstShapeId : 0,
          l.dstAnchor || '',
          ep.dstX, ep.dstY,
          l.flowMode,
          l.zIndex,
          Boolean(l.irremovable)
        ]], '../105a.mfdb.bejson');
        files.push({ name: fname, ext: 'bejson', rel: `data/${fname}`, doc: lDoc });
        addRecordCompat(manifestDoc, [
          eName, `data/${fname}`, `Line entity ${l.id}`, 1, '1.0', 'line_id'
        ]);
      }

      if (territoryStoreRef && typeof territoryStoreRef.exportBejson105 === 'function') {
        const tDoc = territoryStoreRef.exportBejson105();
        const tCount = (tDoc && Array.isArray(tDoc.Values)) ? tDoc.Values.length : 0;
        if (tCount > 0) {
          tDoc.Parent_Hierarchy = '../105a.mfdb.bejson';
          files.push({ name: 'territories.bejson', ext: 'bejson', rel: 'data/territories.bejson', doc: tDoc });
          addRecordCompat(manifestDoc, [
            'territories', 'data/territories.bejson', 'Baseline Territory entities', tCount, '1.0', 'territory_id'
          ]);
        }
      }

      const chunkFields = (Chunking && Chunking.CHUNKED_105A_FIELDS) ? Chunking.CHUNKED_105A_FIELDS : [
        { name: 'File_Name', type: 'string' },
        { name: 'File_Extension', type: 'string' },
        { name: 'File_Content', type: 'string' },
        { name: 'File_Version', type: 'string' },
        { name: 'File_Hash', type: 'string' },
        { name: 'Relative_Path', type: 'string' },
        { name: 'Is_Binary', type: 'boolean' },
        { name: 'Is_Mounted', type: 'boolean' }
      ];

      const pkg = {
        Format: 'BEJSON',
        Format_Version: '105a',
        Format_Creator: Schemas.FORMAT_CREATOR,
        Schema_Name: 'mfdb140',
        MFDB_Version: '1.40',
        DB_Name: state.dbName,
        Package_Format: 'MFDB-Chunked-105a',
        Records_Type: ['mfdb140'],
        Fields: ensure105FieldUuids(chunkFields),
        Values: []
      };

      const manifestContent = serializeBejsonViaCore(manifestDoc);
      addRecordCompat(pkg, [
        '105a.mfdb.bejson', 'bejson', manifestContent, '1', sha256(manifestContent), '105a.mfdb.bejson', false, true
      ]);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const content = serializeBejsonViaCore(f.doc);
        addRecordCompat(pkg, [
          f.name, f.ext, content, '1', sha256(content), f.rel, false, true
        ]);
      }
      return pkg;
    }

    function importMfdb132(rawInput) {
      let pkg;
      try {
        pkg = (typeof rawInput === 'string') ? JSON.parse(rawInput) : rawInput;
      } catch (err) {
        return { ok: false, errors: [`Invalid JSON: ${err.message}`] };
      }

      const check = DiagrammerValidator.validateDiagramPackage(pkg);
      if (!check.valid) {
        return { ok: false, errors: check.errors };
      }

      const rows = readRowsByFieldMap(pkg);
      const loadedShapes = [];
      const loadedLines = [];
      let loadedMeta = null;
      let loadedTerritoriesDoc = null;

      for (let i = 0; i < rows.length; i++) {
        const entry = rows[i];
        if (!entry.File_Name || !entry.File_Name.endsWith('.bejson')) continue;
        if (entry.File_Name === '105a.mfdb.bejson') continue;
        const innerDoc = JSON.parse(entry.File_Content);
        const innerRows = readRowsByFieldMap(innerDoc);
        if (entry.File_Name === 'diagram_meta.bejson' && innerRows[0]) {
          loadedMeta = innerRows[0];
        } else if (entry.File_Name.startsWith('shape_') && innerRows[0]) {
          const r = innerRows[0];
          const sid = Number(r.shape_id);
          loadedShapes.push({
            id: sid,
            uuid: r.shape_uuid || uuid(),
            entityName: `shape_${String(sid).padStart(3, '0')}`,
            objectType: 'shape',
            type: r.shape_type || 'square',
            label: r.shape_label || '',
            context: r.shape_context || '',
            cx: Number(r.pos_cx),
            cy: Number(r.pos_cy),
            width: Number(r.width || 64),
            height: Number(r.height || 64),
            color: r.shape_color || Schemas.getDefaultShapeColor('dark'),
            fontColor: r.font_color || '#000000',
            zIndex: Number(r.z_index || Schemas.Z_LAYERS.SHAPES),
            customFields: (function () {
              if (!r.custom_fields_json) return [];
              try {
                const parsed = JSON.parse(r.custom_fields_json);
                return Array.isArray(parsed) ? parsed : [];
              } catch (_) {
                return [];
              }
            })()
          });
        } else if (entry.File_Name.startsWith('line_') && innerRows[0]) {
          const r = innerRows[0];
          const lid = Number(r.line_id);
          const sx = Number(r.src_x || 0);
          const sy = Number(r.src_y || 0);
          const dx = Number(r.dst_x || 0);
          const dy = Number(r.dst_y || 0);
          loadedLines.push({
            id: lid,
            uuid: r.line_uuid || uuid(),
            entityName: `line_${String(lid).padStart(3, '0')}`,
            objectType: 'line',
            type: 'line',
            label: `line_${lid}`,
            context: '',
            srcShapeId: r.src_shape_id ? Number(r.src_shape_id) : null,
            srcAnchor: r.src_anchor || null,
            srcX: sx,
            srcY: sy,
            dstShapeId: r.dst_shape_id ? Number(r.dst_shape_id) : null,
            dstAnchor: r.dst_anchor || null,
            dstX: dx,
            dstY: dy,
            cx: Math.round((sx + dx) / 2),
            cy: Math.round((sy + dy) / 2),
            flowMode: r.flow_mode || 'neutral',
            color: Schemas.ACCENT_RED,
            zIndex: Number(r.z_index || Schemas.Z_LAYERS.CONNECTOR_LINES)
          });
        } else if (entry.File_Name === 'territories.bejson') {
          loadedTerritoriesDoc = innerDoc;
        }
      }

      if (loadedMeta) {
        state.diagramUuid = loadedMeta.diagram_uuid || uuid();
        state.dbName = loadedMeta.db_name || 'imported_diagram';
        state.anchorMode = loadedMeta.anchor_mode || Schemas.ANCHOR_MODE_SIMPLE;
        state.autoAnchor = (state.anchorMode === Schemas.ANCHOR_MODE_COMPLEX) && Boolean(loadedMeta.auto_anchor);
        state.theme = loadedMeta.theme || 'dark';
        state.canvasMode = Number(loadedMeta.canvas_mode !== undefined ? loadedMeta.canvas_mode : 1);
        if (CanvasCore && (state.canvasMode === 0 || state.canvasMode === 1 || state.canvasMode === 2)) {
          backingStore = CanvasCore.createCanvasStore({
            canvasMode: state.canvasMode,
            strictImport: state.canvasMode >= 1
          });
        }
        state.worldWidth = Number(loadedMeta.world_width || 2560);
        state.worldHeight = Number(loadedMeta.world_height || 1440);
        state.showGrid = Boolean(loadedMeta.show_grid);
        state.nextShapeId = Number(loadedMeta.next_shape_id || 1);
        state.nextLineId = Number(loadedMeta.next_line_id || 1);
      }
      const maxShapeId = loadedShapes.reduce(function (m, s) { return Math.max(m, s.id || 0); }, 0);
      const maxLineId = loadedLines.reduce(function (m, l) { return Math.max(m, l.id || 0); }, 0);
      if (state.nextShapeId <= maxShapeId) state.nextShapeId = maxShapeId + 1;
      if (state.nextLineId <= maxLineId) state.nextLineId = maxLineId + 1;

      const modelCheck = DiagrammerValidator.validateDiagramModel({
        anchorMode: state.anchorMode,
        theme: state.theme,
        shapes: loadedShapes,
        lines: loadedLines
      });
      if (!modelCheck.valid) {
        return { ok: false, errors: modelCheck.errors };
      }

      if (territoryStoreRef && typeof territoryStoreRef.importBejson === 'function') {
        if (loadedTerritoriesDoc) {
          const tRes = territoryStoreRef.importBejson(loadedTerritoriesDoc);
          if (tRes && tRes.ok === false) {
            return { ok: false, errors: tRes.errors || ['Failed to import territories.bejson'] };
          }
        } else if (typeof territoryStoreRef.clearTerritories === 'function') {
          territoryStoreRef.clearTerritories();
        } else if (typeof territoryStoreRef.clear === 'function') {
          territoryStoreRef.clear();
        }
      }

      state.shapes = loadedShapes;
      state.lines = loadedLines;
      state.selectedShapeId = null;
      state.selectedLineId = null;
      state.isInitialized = true;
      state.history = [];
      state.future = [];
      notify('diagram:import');
      return { ok: true, warnings: check.warnings };
    }

    function setStageMetrics(w, h) {
      if (Number.isFinite(Number(w)) && Number(w) > 0) state.stageWidth = Number(w);
      if (Number.isFinite(Number(h)) && Number(h) > 0) state.stageHeight = Number(h);
    }

    function setDbName(rawName) {
      const clean = CanvasCore && typeof CanvasCore.sanitizeDbName === 'function'
        ? CanvasCore.sanitizeDbName(rawName || state.dbName || 'untitled_diagram')
        : String(rawName || state.dbName || 'untitled_diagram').trim().replace(/[^a-zA-Z0-9_-]+/g, '_');
      state.dbName = clean || 'untitled_diagram';
      notify('diagram:props', state.dbName);
      return state.dbName;
    }

    function setShowGrid(flag) {
      state.showGrid = Boolean(flag);
      notify('view:grid', state.showGrid);
    }

    function setSnapToGrid(flag) {
      state.snapToGrid = Boolean(flag);
      notify('view:snap', state.snapToGrid);
    }

    function selectShape(id) {
      state.selectedShapeId = (id !== null && id !== undefined) ? Number(id) : null;
      if (state.selectedShapeId !== null) state.selectedLineId = null;
      notify('shape:select', state.selectedShapeId);
    }

    function selectLine(id) {
      state.selectedLineId = (id !== null && id !== undefined) ? Number(id) : null;
      if (state.selectedLineId !== null) state.selectedShapeId = null;
      notify('line:select', state.selectedLineId);
    }

    function deleteSelected() {
      if (state.selectedShapeId !== null) {
        deleteShape(state.selectedShapeId);
        return true;
      }
      if (state.selectedLineId !== null) {
        deleteLine(state.selectedLineId);
        return true;
      }
      return false;
    }

    return {
      state,
      subscribe,
      snapshot,
      undo,
      redo,
      createNewDiagram,
      getShapeById,
      getLineById,
      getShapeAnchors,
      resolveClosestAnchor,
      resolveLineEndpoints,
      addShape,
      moveShape,
      resizeShape,
      paintShape,
      updateShapeProps,
      addCustomField,
      removeCustomField,
      deleteShape,
      connectLine,
      moveLineEnd,
      setLineFlow,
      deleteLine,
      setDbName,
      setTheme,
      setAnchorMode,
      setAutoAnchor,
      reanchorAllLines,
      setStageMetrics,
      setShowGrid,
      setSnapToGrid,
      selectShape,
      selectLine,
      deleteSelected,
      setTerritoryStore,
      getTerritoryStore,
      buildLiveEntitiesSchema,
      exportMfdb132,
      importMfdb132
    };
  }

  const Exports = {
    createDiagrammerStore,
    writeDiagramStoreToFileViaCore,
    loadDiagramStoreFromFileViaCore
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Exports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_DIAGRAMMER_CORE = Exports;
  }
})();
