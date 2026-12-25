/**
 * Module:         canvas_core_launcher.js
 * Family:         Canvas / Core Launcher (BEJSON 105 / Release 320)
 * Description:    Shared dynamic configuration loader and launch-time active settings
 *                 declarator for apps sourcing the single root core/ canvas engine
 *                 under BEJSON 105 / 105a / MFDB v1.40 (libraries_105 Release 320).
 *                 Reads BEJSON 105a launch configuration documents (offset-aware +1
 *                 record_uuid at row[0]), validates strict 105 UUIDv4 integrity,
 *                 enforces bounded numeric ranges and DB name sanitization, applies
 *                 optional runtime overrides, and declares active core canvas settings.
 * Version:        2.1.0
 * Release_Version: 320
 * Date Updated:   2026-12-24
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const isNode = (typeof module !== 'undefined' && typeof module.exports !== 'undefined' && typeof require === 'function');

  // Bridge browser global alias so extensions expecting window.BEJSON_CORE receive Release 320 window.BEJSON.
  if (typeof window !== 'undefined' && window.BEJSON && !window.BEJSON_CORE) {
    window.BEJSON_CORE = window.BEJSON;
  }

  const fs = isNode ? require('fs') : null;
  const path = isNode ? require('path') : null;

  const CoreLib = isNode
    ? require('./bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? (window.BEJSON || window.BEJSON_CORE) : null);

  const CoreValidator = isNode
    ? require('./bejson/lib_bejson_Core_bejson_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_VALIDATOR : null);

  const CanvasCore = isNode
    ? require('./lib_bejson_canvas_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_CORE : null);

  const MODE_LABELS = {
    0: 'legacy',
    1: 'scaled_world',
    2: 'paged_world'
  };

  const BOUNDS = {
    World_Width:  { min: 64, max: 32768 },
    World_Height: { min: 64, max: 32768 },
    Page_Width:   { min: 64, max: 8192 },
    Page_Height:  { min: 64, max: 8192 },
    Page_Cols:    { min: 1,  max: 16 },
    Page_Rows:    { min: 1,  max: 16 },
    Snap_Size:    { min: 1,  max: 512 },
    Behtml_Lanes: { min: 1,  max: 32 },
    Behtml_Ry:    { min: 4,  max: 256 }
  };

  const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

  function getIsoTimestamp() {
    return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
  }

  function is105Format(doc) {
    const v = doc && doc.Format_Version ? String(doc.Format_Version) : '';
    return v === '105' || v === '105a' || v === '105SF';
  }

  function sanitizeIdentifier(raw, fallback) {
    const fb = fallback || 'untitled_canvas';
    if (raw === undefined || raw === null) return fb;
    let candidate = String(raw);
    if (CanvasCore && typeof CanvasCore.sanitizeDbName === 'function') {
      try {
        candidate = CanvasCore.sanitizeDbName(candidate);
      } catch (_e) {
        // Fall back to local strict sanitizer below
      }
    }
    const cleaned = String(candidate)
      .replace(/\0/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    if (!cleaned || FORBIDDEN_KEYS.has(cleaned)) return fb;
    return cleaned;
  }

  /**
   * Strict structural & UUIDv4 integrity verification for BEJSON 105 / 105a config documents.
   */
  function verify105ConfigIntegrity(doc) {
    if (!is105Format(doc)) return true;
    if (!Array.isArray(doc.Fields) || !Array.isArray(doc.Values)) {
      throw new Error('BEJSON 105 config integrity error: Fields and Values must be arrays.');
    }

    const seenFieldNames = new Set();
    const seenFieldUuids = new Set();
    for (let i = 0; i < doc.Fields.length; i++) {
      const f = doc.Fields[i];
      if (!f || typeof f !== 'object') {
        throw new Error('BEJSON 105 config integrity error: invalid field definition at index ' + i + '.');
      }
      if (!f.name || typeof f.name !== 'string' || FORBIDDEN_KEYS.has(f.name)) {
        throw new Error('BEJSON 105 config integrity error: invalid or forbidden field name at index ' + i + '.');
      }
      if (seenFieldNames.has(f.name)) {
        throw new Error('BEJSON 105 config integrity error: duplicate field name "' + f.name + '".');
      }
      seenFieldNames.add(f.name);

      if (typeof f.field_uuid !== 'string' || !UUID_V4_RE.test(f.field_uuid)) {
        throw new Error('BEJSON 105 config integrity error: field "' + f.name + '" has invalid or missing UUIDv4 field_uuid.');
      }
      const normFieldUuid = f.field_uuid.toLowerCase();
      if (seenFieldUuids.has(normFieldUuid)) {
        throw new Error('BEJSON 105 config integrity error: duplicate field_uuid "' + f.field_uuid + '".');
      }
      seenFieldUuids.add(normFieldUuid);
    }

    if (doc.Values.length === 0) {
      throw new Error('BEJSON 105 config integrity error: Values must contain at least one configuration record.');
    }

    const expectedLen = doc.Fields.length + 1;
    const seenRecordUuids = new Set();
    for (let r = 0; r < doc.Values.length; r++) {
      const row = doc.Values[r];
      if (!Array.isArray(row) || row.length !== expectedLen) {
        throw new Error('BEJSON 105 config integrity error: row ' + r + ' length mismatch (expected ' + expectedLen + ').');
      }
      const recUuid = row[0];
      if (typeof recUuid !== 'string' || !UUID_V4_RE.test(recUuid)) {
        throw new Error('BEJSON 105 config integrity error: row ' + r + ' has invalid UUIDv4 record_uuid at row[0].');
      }
      const normRecUuid = recUuid.toLowerCase();
      if (seenRecordUuids.has(normRecUuid)) {
        throw new Error('BEJSON 105 config integrity error: duplicate record_uuid "' + recUuid + '" at row ' + r + '.');
      }
      seenRecordUuids.add(normRecUuid);
    }

    return true;
  }

  function buildFieldMap(doc) {
    if (CoreLib && typeof CoreLib.bejson_core_get_field_map === 'function') {
      try {
        return CoreLib.bejson_core_get_field_map(doc);
      } catch (_e) {
        // fall through to offset-aware local map
      }
    }
    const fm = {};
    const fields = (doc && Array.isArray(doc.Fields)) ? doc.Fields : [];
    const offset = is105Format(doc) ? 1 : 0;
    for (let i = 0; i < fields.length; i++) {
      if (fields[i] && fields[i].name) {
        fm[fields[i].name] = i + offset;
      }
    }
    return fm;
  }

  function parseBool(val, fallback) {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    if (typeof val === 'string') {
      const s = val.trim().toLowerCase();
      if (s === 'true' || s === '1' || s === 'yes' || s === 'on') return true;
      if (s === 'false' || s === '0' || s === 'no' || s === 'off') return false;
    }
    return fallback;
  }

  function parseBoundedInt(val, fallback, key) {
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return fallback;
    let floored = Math.floor(n);
    const b = key && BOUNDS[key];
    if (b) {
      if (floored < b.min) floored = b.min;
      if (floored > b.max) floored = b.max;
    }
    return floored;
  }

  function parseCanvasMode(val, fallback) {
    if (val === undefined || val === null || val === '') return fallback;
    const n = Number(val);
    if (n === 0 || n === 1 || n === 2) return n;
    return fallback;
  }

  /**
   * Parse a BEJSON 105a (or compatible) Canvas_Core_Launch_Config document into a flat record.
   */
  function parseConfigDoc(doc) {
    if (!doc || typeof doc !== 'object') {
      throw new Error('CanvasCoreLauncher: config document must be a non-null object.');
    }
    if (is105Format(doc) || (Array.isArray(doc.Fields) && Array.isArray(doc.Values))) {
      if (is105Format(doc)) {
        verify105ConfigIntegrity(doc);
      }
      if (!Array.isArray(doc.Values) || doc.Values.length === 0) {
        throw new Error('CanvasCoreLauncher: tabular config Values must contain at least one record.');
      }
      const fm = buildFieldMap(doc);
      const row = doc.Values[0];
      const out = {};
      if (is105Format(doc) && typeof row[0] === 'string') {
        out._record_uuid = row[0];
      }
      Object.keys(fm).forEach(function (fieldName) {
        if (FORBIDDEN_KEYS.has(fieldName)) return;
        out[fieldName] = row[fm[fieldName]];
      });
      return out;
    }
    const out = {};
    Object.keys(doc).forEach(function (k) {
      if (!FORBIDDEN_KEYS.has(k)) out[k] = doc[k];
    });
    return out;
  }

  function readQueryOverrides() {
    const overrides = {};
    if (typeof window === 'undefined' || !window.location || !window.location.search) {
      return overrides;
    }
    try {
      const params = new URLSearchParams(window.location.search);
      const map = [
        ['canvas_mode', 'Canvas_Mode', 'mode'],
        ['world_width', 'World_Width', 'int'],
        ['world_height', 'World_Height', 'int'],
        ['page_width', 'Page_Width', 'int'],
        ['page_height', 'Page_Height', 'int'],
        ['page_cols', 'Page_Cols', 'int'],
        ['page_rows', 'Page_Rows', 'int'],
        ['strict_import', 'Strict_Import', 'bool'],
        ['show_grid', 'Show_Grid', 'bool'],
        ['snap_to_grid', 'Snap_To_Grid', 'bool'],
        ['snap_size', 'Snap_Size', 'int'],
        ['db_name', 'Default_Db_Name', 'str'],
        ['name', 'Default_Db_Name', 'str'],
        ['theme', 'Theme', 'str'],
        ['anchor_mode', 'Anchor_Mode', 'str'],
        ['enable_territories', 'Enable_Territories', 'bool']
      ];
      for (let i = 0; i < map.length; i++) {
        const qKey = map[i][0];
        const cfgKey = map[i][1];
        const kind = map[i][2];
        if (!params.has(qKey)) continue;
        const raw = params.get(qKey);
        if (kind === 'mode') {
          const parsed = parseCanvasMode(raw, null);
          if (parsed !== null) overrides[cfgKey] = parsed;
        } else if (kind === 'int') {
          const parsed = parseBoundedInt(raw, null, cfgKey);
          if (parsed !== null) overrides[cfgKey] = parsed;
        } else if (kind === 'bool') {
          const parsed = parseBool(raw, null);
          if (parsed !== null) overrides[cfgKey] = parsed;
        } else if (kind === 'str' && raw && raw.trim()) {
          overrides[cfgKey] = cfgKey === 'Default_Db_Name'
            ? sanitizeIdentifier(raw.trim(), 'untitled_canvas')
            : raw.trim().slice(0, 64);
        }
      }
    } catch (_e) {
      // Ignore environments without URLSearchParams
    }
    return overrides;
  }

  function readStorageOverrides(appId) {
    const overrides = {};
    if (typeof window === 'undefined' || !window.localStorage || !appId) {
      return overrides;
    }
    try {
      const raw = window.localStorage.getItem('bejson_canvas_core_config:' + appId);
      if (!raw) return overrides;
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.keys(parsed).forEach(function (k) {
          if (FORBIDDEN_KEYS.has(k)) return;
          overrides[k] = parsed[k];
        });
      }
    } catch (_e) {
      // Ignore blocked localStorage
    }
    return overrides;
  }

  /**
   * Resolve a dynamic launch configuration from a BEJSON 105a config document
   * plus optional localStorage, URL query, and programmatic overrides.
   */
  function resolveLaunchConfig(configDoc, runtimeOverrides, meta) {
    const base = parseConfigDoc(configDoc);
    const appId = sanitizeIdentifier(base.App_Id, 'Unknown_Canvas_App');
    const allowQuery = parseBool(base.Allow_Query_Overrides, true);
    const allowStorage = parseBool(base.Allow_Storage_Overrides, true);

    const merged = Object.assign({}, base);
    const overridesApplied = [];

    function validateOverrideValue(key, rawVal) {
      if (key === 'Canvas_Mode') return parseCanvasMode(rawVal, null);
      if (BOUNDS[key]) {
        return parseBoundedInt(rawVal, null, key);
      }
      if (key === 'Default_Db_Name') {
        return sanitizeIdentifier(rawVal, 'untitled_canvas');
      }
      if (key === 'App_Id') {
        return sanitizeIdentifier(rawVal, appId);
      }
      if (key === 'Strict_Import' || key === 'Show_Grid' || key === 'Snap_To_Grid' || key === 'Enable_Territories' ||
          key === 'Allow_Query_Overrides' || key === 'Allow_Storage_Overrides' || key === 'Declare_On_Launch') {
        return parseBool(rawVal, null);
      }
      return rawVal;
    }

    function applyMap(sourceTag, obj) {
      if (!obj || typeof obj !== 'object') return;
      Object.keys(obj).forEach(function (k) {
        if (FORBIDDEN_KEYS.has(k)) return;
        if (obj[k] === undefined || obj[k] === null) return;
        const validated = validateOverrideValue(k, obj[k]);
        if (validated === null) return;
        if (merged[k] !== validated) {
          merged[k] = validated;
          overridesApplied.push(sourceTag + ':' + k);
        }
      });
    }

    if (allowStorage) {
      applyMap('storage', readStorageOverrides(appId));
    }
    if (allowQuery) {
      applyMap('query', readQueryOverrides());
    }
    if (runtimeOverrides && typeof runtimeOverrides === 'object') {
      applyMap('runtime', runtimeOverrides);
    }

    const canvasMode = parseCanvasMode(merged.Canvas_Mode, 0);
    const pageWidth = parseBoundedInt(merged.Page_Width, CanvasCore ? CanvasCore.DEFAULT_PAGE_WIDTH : 1280, 'Page_Width');
    const pageHeight = parseBoundedInt(merged.Page_Height, CanvasCore ? CanvasCore.DEFAULT_PAGE_HEIGHT : 720, 'Page_Height');
    const pageCols = canvasMode === 2 ? parseBoundedInt(merged.Page_Cols, CanvasCore ? CanvasCore.DEFAULT_PAGE_COLS : 2, 'Page_Cols') : 1;
    const pageRows = canvasMode === 2 ? parseBoundedInt(merged.Page_Rows, CanvasCore ? CanvasCore.DEFAULT_PAGE_ROWS : 2, 'Page_Rows') : 1;

    const rawWorldWidth = canvasMode === 2
      ? pageCols * pageWidth
      : parseBoundedInt(merged.World_Width, CanvasCore ? CanvasCore.DEFAULT_WORLD_WIDTH : 2560, 'World_Width');
    const rawWorldHeight = canvasMode === 2
      ? pageRows * pageHeight
      : parseBoundedInt(merged.World_Height, CanvasCore ? CanvasCore.DEFAULT_WORLD_HEIGHT : 1440, 'World_Height');

    const worldWidth = parseBoundedInt(rawWorldWidth, 2560, 'World_Width');
    const worldHeight = parseBoundedInt(rawWorldHeight, 1440, 'World_Height');

    const settings = {
      appId: appId,
      recordUuid: base._record_uuid || null,
      formatVersion: (configDoc && configDoc.Format_Version) ? String(configDoc.Format_Version) : '105a',
      defaultDbName: sanitizeIdentifier(merged.Default_Db_Name, 'untitled_canvas'),
      canvasMode: canvasMode,
      worldWidth: worldWidth,
      worldHeight: worldHeight,
      pageWidth: pageWidth,
      pageHeight: pageHeight,
      pageCols: pageCols,
      pageRows: pageRows,
      strictImport: parseBool(merged.Strict_Import, canvasMode >= 1),
      showGrid: parseBool(merged.Show_Grid, false),
      snapToGrid: parseBool(merged.Snap_To_Grid, false),
      snapSize: parseBoundedInt(merged.Snap_Size, CanvasCore ? CanvasCore.DEFAULT_SNAP_SIZE : 32, 'Snap_Size'),
      enableTerritories: parseBool(merged.Enable_Territories, false),
      behtmlLanes: parseBoundedInt(merged.Behtml_Lanes, CanvasCore ? CanvasCore.BEHTML_LANES : 8, 'Behtml_Lanes'),
      behtmlRy: parseBoundedInt(merged.Behtml_Ry, CanvasCore ? CanvasCore.BEHTML_RY : 32, 'Behtml_Ry'),
      allowQueryOverrides: allowQuery,
      allowStorageOverrides: allowStorage,
      declareOnLaunch: parseBool(merged.Declare_On_Launch, true)
    };

    const storeOptions = {
      canvasMode: settings.canvasMode,
      worldWidth: settings.worldWidth,
      worldHeight: settings.worldHeight,
      pageWidth: settings.pageWidth,
      pageHeight: settings.pageHeight,
      pageCols: settings.pageCols,
      pageRows: settings.pageRows,
      strictImport: settings.strictImport
    };

    const coreKeys = new Set([
      '_record_uuid', 'App_Id', 'Default_Db_Name', 'Canvas_Mode', 'World_Width', 'World_Height',
      'Page_Width', 'Page_Height', 'Page_Cols', 'Page_Rows', 'Strict_Import',
      'Show_Grid', 'Snap_To_Grid', 'Snap_Size', 'Enable_Territories', 'Behtml_Lanes', 'Behtml_Ry',
      'Allow_Query_Overrides', 'Allow_Storage_Overrides', 'Declare_On_Launch'
    ]);
    const appDefaults = {};
    Object.keys(merged).forEach(function (k) {
      if (!coreKeys.has(k) && !FORBIDDEN_KEYS.has(k)) {
        appDefaults[k] = merged[k];
      }
    });

    return {
      appId: appId,
      formatVersion: settings.formatVersion,
      source: (meta && meta.source) || 'config/canvas_core_config.105a.bejson',
      overridesApplied: overridesApplied,
      raw: merged,
      settings: settings,
      storeOptions: storeOptions,
      appDefaults: appDefaults
    };
  }

  /**
   * Apply post-construction core canvas toggles (showGrid, snapToGrid) to a store.
   */
  function applyCoreSettings(store, resolvedConfig) {
    if (!store || !resolvedConfig || !resolvedConfig.settings) return;
    const s = resolvedConfig.settings;
    if (typeof store.setShowGrid === 'function') {
      store.setShowGrid(Boolean(s.showGrid));
    }
    if (typeof store.setSnapToGrid === 'function') {
      store.setSnapToGrid(Boolean(s.snapToGrid));
    }
  }

  /**
   * Inspect live core canvas state and declare active settings on launch.
   */
  function declareActiveSettings(store, resolvedConfig, extraAppSettings) {
    const cfg = resolvedConfig || { appId: 'Unknown_Canvas_App', formatVersion: '105a', source: 'inline', overridesApplied: [], settings: {}, appDefaults: {} };
    const safeAppId = sanitizeIdentifier(cfg.appId, 'Unknown_Canvas_App');
    const st = (store && store.state) ? store.state : {};
    const wi = (store && typeof store.getWorldInfo === 'function') ? store.getWorldInfo() : null;

    const activeCanvasMode = (wi && wi.canvasMode !== undefined)
      ? wi.canvasMode
      : (st.canvasMode !== undefined ? st.canvasMode : cfg.settings.canvasMode);

    const activeWorldWidth = (wi && wi.worldWidth !== undefined) ? wi.worldWidth : (st.worldWidth !== undefined ? st.worldWidth : cfg.settings.worldWidth);
    const activeWorldHeight = (wi && wi.worldHeight !== undefined) ? wi.worldHeight : (st.worldHeight !== undefined ? st.worldHeight : cfg.settings.worldHeight);
    const activePageWidth = (wi && wi.pageWidth !== undefined) ? wi.pageWidth : (st.pageWidth !== undefined ? st.pageWidth : cfg.settings.pageWidth);
    const activePageHeight = (wi && wi.pageHeight !== undefined) ? wi.pageHeight : (st.pageHeight !== undefined ? st.pageHeight : cfg.settings.pageHeight);
    const activePageCols = (wi && wi.pageCols !== undefined)
      ? wi.pageCols
      : (st.pageCols !== undefined ? st.pageCols : (activeCanvasMode === 2 ? Math.max(1, Math.round(activeWorldWidth / activePageWidth)) : 1));
    const activePageRows = (wi && wi.pageRows !== undefined)
      ? wi.pageRows
      : (st.pageRows !== undefined ? st.pageRows : (activeCanvasMode === 2 ? Math.max(1, Math.round(activeWorldHeight / activePageHeight)) : 1));

    const activeCore = {
      bejsonEra: '105',
      releaseVersion: (CoreLib && CoreLib.RELEASE_VERSION) || 320,
      mfdbSchemaVersion: (CanvasCore && CanvasCore.MFDB_CHUNK_SCHEMA_VERSION) || '1.40',
      canvasMode: activeCanvasMode,
      canvasModeLabel: MODE_LABELS[activeCanvasMode] || 'legacy',
      worldWidth: activeWorldWidth,
      worldHeight: activeWorldHeight,
      pageWidth: activePageWidth,
      pageHeight: activePageHeight,
      pageCols: activePageCols,
      pageRows: activePageRows,
      strictImport: Boolean(cfg.settings.strictImport),
      showGrid: (st.showGrid !== undefined) ? Boolean(st.showGrid) : Boolean(cfg.settings.showGrid),
      snapToGrid: (st.snapToGrid !== undefined) ? Boolean(st.snapToGrid) : Boolean(cfg.settings.snapToGrid),
      snapSize: (st.snapSize !== undefined) ? st.snapSize : cfg.settings.snapSize,
      behtmlLanes: CanvasCore ? CanvasCore.BEHTML_LANES : (cfg.settings.behtmlLanes || 8),
      behtmlRy: CanvasCore ? CanvasCore.BEHTML_RY : (cfg.settings.behtmlRy || 32),
      enableTerritories: Boolean(cfg.settings.enableTerritories)
    };

    const declaration = {
      appId: safeAppId,
      declaredAt: getIsoTimestamp(),
      coreLibraryVersion: 'lib_bejson_canvas_core v1.2.0 (BEJSON 105 / Release 320)',
      configFormatVersion: cfg.formatVersion || '105a',
      configSource: cfg.source,
      overridesApplied: cfg.overridesApplied.slice(),
      coreCanvas: activeCore,
      appSettings: Object.assign({}, cfg.appDefaults || {}, extraAppSettings || {})
    };

    if (typeof window !== 'undefined') {
      window.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS = declaration;
      if (!window.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS_BY_APP) {
        window.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS_BY_APP = Object.create(null);
      }
      window.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS_BY_APP[safeAppId] = declaration;

      if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
        try {
          window.dispatchEvent(new CustomEvent('bejson:canvas-core-launch', { detail: declaration }));
        } catch (_e) {
          // Ignore partial CustomEvent support
        }
      }
    }

    if (cfg.settings.declareOnLaunch !== false && typeof console !== 'undefined' && typeof console.info === 'function') {
      const summary = [
        '[CanvasCore 105 Launch] ' + declaration.appId,
        'era=BEJSON-' + activeCore.bejsonEra + '/R' + activeCore.releaseVersion,
        'mode=' + activeCore.canvasMode + ' (' + activeCore.canvasModeLabel + ')',
        'world=' + activeCore.worldWidth + 'x' + activeCore.worldHeight,
        'pages=' + activeCore.pageCols + 'x' + activeCore.pageRows + ' (' + activeCore.pageWidth + 'x' + activeCore.pageHeight + ')',
        'grid=' + (activeCore.showGrid ? 'ON' : 'OFF'),
        'snap=' + (activeCore.snapToGrid ? ('ON@' + activeCore.snapSize + 'px') : 'OFF'),
        'strictImport=' + (activeCore.strictImport ? 'ON' : 'OFF'),
        'territories=' + (activeCore.enableTerritories ? 'ON' : 'OFF'),
        'source=' + declaration.configSource
      ].join(' | ');
      console.info(summary);
    }

    return declaration;
  }

  /**
   * Node.js helper: load and validate an app's BEJSON 105a launch config from disk.
   */
  function loadAppConfigFile(filePath, runtimeOverrides) {
    if (!isNode || !fs) {
      throw new Error('loadAppConfigFile is only available in Node.js.');
    }
    const absPath = path.resolve(filePath);
    const rawText = fs.readFileSync(absPath, 'utf8');
    if (CoreValidator && typeof CoreValidator.bejson_validator_validate_string === 'function') {
      const check = CoreValidator.bejson_validator_validate_string(rawText);
      if (check === false || (check && typeof check === 'object' && check.valid === false)) {
        throw new Error('Invalid BEJSON 105a launch config at ' + absPath + ': ' + JSON.stringify((check && check.errors) || check));
      }
    }
    const doc = JSON.parse(rawText);
    if (is105Format(doc)) {
      verify105ConfigIntegrity(doc);
      if (CoreLib && typeof CoreLib.bejson_core_verify_105_integrity === 'function') {
        const integrity = CoreLib.bejson_core_verify_105_integrity(doc);
        if (integrity === false || (integrity && integrity.valid === false)) {
          throw new Error('BEJSON 105 integrity verification failed for ' + absPath + ': ' + JSON.stringify(integrity));
        }
      }
    }
    return resolveLaunchConfig(doc, runtimeOverrides, { source: path.basename(absPath) });
  }

  const API = {
    MODE_LABELS: MODE_LABELS,
    BOUNDS: BOUNDS,
    sanitizeIdentifier: sanitizeIdentifier,
    verify105ConfigIntegrity: verify105ConfigIntegrity,
    parseConfigDoc: parseConfigDoc,
    resolveLaunchConfig: resolveLaunchConfig,
    applyCoreSettings: applyCoreSettings,
    declareActiveSettings: declareActiveSettings,
    loadAppConfigFile: loadAppConfigFile
  };

  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_CORE_LAUNCHER = API;
  }
  if (isNode) {
    module.exports = API;
  }
})();
