#!/usr/bin/env node
/**
 * Script Name:    diagrammer_cli.js
 * Family:         Canvas_Diagrammer
 * Description:    49-Column Loaded-Chamber CLI tool for Canvas_Diagrammer.
 *                 Persists active_file, selected_shape_id, and selected_line_id
 *                 in .canvas_chamber.json. All BEJSON/mfdb140 file reads and
 *                 writes execute exclusively via lib_bejson_Canvas_Diagrammer_core
 *                 (which delegates to Core BEJSON, MFDB, and Chunking libraries).
 * Version:        1.0.1
 * Release_Version: 320
 * Date Created:   2026-11-27
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  4d71a9c3-6e28-4f19-83b5-2c90e4a1f76d
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const Schemas = require('./lib_bejson_Canvas_Diagrammer_schemas.js');
const Validator = require('./lib_bejson_Canvas_Diagrammer_validator.js');
const DCore = require('./lib_bejson_Canvas_Diagrammer_core.js');
const TerrLib = require('../../../../core/lib_bejson_diagrammer_territories.js');
const Launcher = require('../../../../core/canvas_core_launcher.js');

const CONFIG_BEJSON_PATH = path.resolve(__dirname, '../../config/canvas_core_config.105a.bejson');
const CONFIG_JS_PATH = path.resolve(__dirname, '../../config/canvas_core_config.js');

const DIVIDER_49 = '='.repeat(49);
const DIVIDER_DASH_49 = '-'.repeat(49);
const CHAMBER_PATH = path.resolve(__dirname, '../../.canvas_chamber.json');
const CHAMBER_HIST_PATH = path.resolve(__dirname, '../../.canvas_chamber_history.json');
const MAX_CLI_HISTORY = 20;

const EXIT_OK = 0;
const EXIT_OP_ERROR = 1;
const EXIT_SYNTAX_ERROR = 2;

function clamp49(text) {
  const s = String(text || '');
  return s.length <= 49 ? s : s.slice(0, 46) + '...';
}

function loadChamber() {
  if (!fs.existsSync(CHAMBER_PATH)) {
    return { active_file: null, selected_shape_id: null, selected_line_id: null };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CHAMBER_PATH, 'utf8'));
    return {
      active_file: raw.active_file || null,
      selected_shape_id: raw.selected_shape_id !== undefined ? raw.selected_shape_id : null,
      selected_line_id: raw.selected_line_id !== undefined ? raw.selected_line_id : null
    };
  } catch (_) {
    return { active_file: null, selected_shape_id: null, selected_line_id: null };
  }
}

function saveChamber(chamber) {
  const tmp = `${CHAMBER_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(chamber, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, CHAMBER_PATH);
}

function loadChamberHistory(activeFile) {
  if (!fs.existsSync(CHAMBER_HIST_PATH)) {
    return { active_file: activeFile || null, undo: [], redo: [] };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(CHAMBER_HIST_PATH, 'utf8'));
    if (raw.active_file !== activeFile) {
      return { active_file: activeFile || null, undo: [], redo: [] };
    }
    return {
      active_file: raw.active_file || null,
      undo: Array.isArray(raw.undo) ? raw.undo : [],
      redo: Array.isArray(raw.redo) ? raw.redo : []
    };
  } catch (_) {
    return { active_file: activeFile || null, undo: [], redo: [] };
  }
}

function saveChamberHistory(hist) {
  const tmp = `${CHAMBER_HIST_PATH}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(hist), 'utf8');
  fs.renameSync(tmp, CHAMBER_HIST_PATH);
}

function pushCliUndoSnapshot(activeFile, store) {
  const hist = loadChamberHistory(activeFile);
  hist.undo.push(store.exportMfdb132());
  if (hist.undo.length > MAX_CLI_HISTORY) hist.undo.shift();
  hist.redo = [];
  saveChamberHistory(hist);
}

function resetCliHistory(activeFile) {
  saveChamberHistory({ active_file: activeFile || null, undo: [], redo: [] });
}

function parseFlags(args) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = args[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function parseEndpointSpec(spec) {
  const str = String(spec || '').trim();
  if (!str) throw new Error('missing endpoint specification');
  if (str.includes(',')) {
    const parts = str.split(',');
    const x = Number(parts[0]);
    const y = Number(parts[1]);
    if (parts.length !== 2 || !Number.isFinite(x) || !Number.isFinite(y)) {
      throw new Error(`invalid coordinate endpoint '${spec}'; expected <x>,<y>`);
    }
    return { shapeId: null, anchor: null, x: x, y: y };
  }
  if (str.includes(':')) {
    const parts = str.split(':');
    const id = Number(parts[0]);
    if (!Number.isInteger(id) || id <= 0 || !parts[1]) {
      throw new Error(`invalid anchor endpoint '${spec}'; expected <id>:<anchor>`);
    }
    return { shapeId: id, anchor: parts[1].toUpperCase(), x: 0, y: 0 };
  }
  const id = Number(str);
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`invalid shape id endpoint '${spec}'`);
  }
  return { shapeId: id, anchor: null, x: 0, y: 0 };
}

function requireActiveStore(chamber) {
  if (!chamber.active_file) {
    throw new Error('no active file in chamber. run Select-File or New-File first.');
  }
  const store = DCore.createDiagrammerStore();
  const tStore = TerrLib.createTerritoryStore({
    enabled: readTerritoriesConfigEnabled(),
    worldWidth: 2560,
    worldHeight: 1440,
    snapSize: 32,
    snapToGrid: true
  });
  if (typeof store.setTerritoryStore === 'function') {
    store.setTerritoryStore(tStore);
  }
  DCore.loadDiagramStoreFromFileViaCore(chamber.active_file, store);
  if (tStore.getTerritories().length === 0) {
    const sidecar = getTerritorySidecarPath(chamber.active_file);
    if (fs.existsSync(sidecar)) {
      const doc = JSON.parse(fs.readFileSync(sidecar, 'utf8'));
      tStore.importBejson(doc);
    }
  }
  return store;
}

function coerceCustomValue(type, rawVal) {
  if (type === 'number') return Number(rawVal);
  if (type === 'integer') return parseInt(rawVal, 10);
  if (type === 'boolean') return rawVal === 'true' || rawVal === '1';
  return String(rawVal);
}

function getTerritorySidecarPath(activeFile) {
  return String(activeFile) + '.territories.105.bejson';
}

function readTerritoriesConfigEnabled() {
  if (!fs.existsSync(CONFIG_BEJSON_PATH)) {
    process.stderr.write('[!] CONFIG ERROR (fail-closed): canvas_core_config.105a.bejson missing; Territories disabled.\n');
    return false;
  }
  try {
    const resolved = Launcher.loadAppConfigFile(CONFIG_BEJSON_PATH);
    return Boolean(resolved.settings && resolved.settings.enableTerritories);
  } catch (err) {
    process.stderr.write('[!] CONFIG ERROR (fail-closed): ' + (err && err.message ? err.message : String(err)) + '\n');
    return false;
  }
}

function setTerritoriesConfigEnabled(flag) {
  if (!fs.existsSync(CONFIG_BEJSON_PATH)) {
    throw new Error('config/canvas_core_config.105a.bejson not found');
  }
  const doc = JSON.parse(fs.readFileSync(CONFIG_BEJSON_PATH, 'utf8'));
  const idx = doc.Fields.findIndex(function (f) { return f.name === 'Enable_Territories'; });
  if (idx === -1) throw new Error('Enable_Territories field missing in 105a config');
  const colIdx = idx + 1; // +1 for BEJSON 105 record_uuid at row[0]
  doc.Values[0][colIdx] = Boolean(flag);

  const tmpCfg = CONFIG_BEJSON_PATH + '.tmp.' + process.pid;
  fs.writeFileSync(tmpCfg, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  fs.renameSync(tmpCfg, CONFIG_BEJSON_PATH);

  const jsMirror = [
    '/**',
    ' * Dynamic Canvas Core Launch Configuration (BEJSON 105a mirror)',
    ' * App: Canvas_Diagrammer (Release_Version 320)',
    ' * Includes Enable_Territories feature gate for Baseline Territories.',
    ' */',
    '(function () {',
    "  'use strict';",
    '  window.BEJSON_APP_CANVAS_CONFIG = ' + JSON.stringify(doc, null, 2) + ';',
    '})();',
    ''
  ].join('\n');
  const tmpJs = CONFIG_JS_PATH + '.tmp.' + process.pid;
  fs.writeFileSync(tmpJs, jsMirror, 'utf8');
  fs.renameSync(tmpJs, CONFIG_JS_PATH);
  return Boolean(flag);
}

function loadTerritoryStoreForChamber(chamber, diagramStore) {
  if (diagramStore && typeof diagramStore.getTerritoryStore === 'function' && diagramStore.getTerritoryStore()) {
    return diagramStore.getTerritoryStore();
  }
  const enabled = readTerritoriesConfigEnabled();
  const st = diagramStore ? diagramStore.state : {};
  const tStore = TerrLib.createTerritoryStore({
    enabled: enabled,
    worldWidth: st.worldWidth || 2560,
    worldHeight: st.worldHeight || 1440,
    snapSize: st.snapSize || 32,
    snapToGrid: st.snapToGrid !== false
  });
  const sidecar = getTerritorySidecarPath(chamber.active_file);
  if (fs.existsSync(sidecar)) {
    const doc = JSON.parse(fs.readFileSync(sidecar, 'utf8'));
    tStore.importBejson(doc);
  }
  return tStore;
}

function saveTerritoryStoreForChamber(chamber, tStore, diagramStore) {
  if (diagramStore && typeof diagramStore.setTerritoryStore === 'function') {
    diagramStore.setTerritoryStore(tStore);
    DCore.writeDiagramStoreToFileViaCore(chamber.active_file, diagramStore);
    return;
  }
  const sidecar = getTerritorySidecarPath(chamber.active_file);
  const doc = tStore.exportBejson105();
  const tmp = sidecar + '.tmp.' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, sidecar);
}

function printHelp() {
  const lines = [
    DIVIDER_49,
    'CANVAS DIAGRAMMER CLI (49-COL LOADED CHAMBER)',
    DIVIDER_49,
    'CHAMBER & FILES:',
    '  New-File <path> [--name N]',
    '    [--mode simple|complex] [--theme dark|light]',
    '  Select-File <path>',
    '  Import-Chunk <132path> [--out <path>]',
    '  Export-Chunk [--out <132path>]',
    '  Chamber-Status | Clear-Selection',
    '  Canvas-Props [--mode M] [--theme T]',
    '    [--grid on|off] [--auto-anchor on|off]',
    DIVIDER_DASH_49,
    'SHAPES:',
    '  Select-Shape <id>',
    '  Shape-Add <square|circle|rectangle|diamond>',
    '    [--x X] [--y Y] [--label L] [--color C]',
    '  Shape-Move <x> <y> [--id ID]',
    '  Shape-Resize <w> <h> [--id ID]',
    '  Shape-Paint <hex> [--id ID]',
    '  Shape-Set [--label L] [--context C]',
    '    [--color H] [--id ID]',
    '  Shape-Add-Field <name> <type> <val> [--id ID]',
    '  Shape-Remove-Field <name> [--id ID]',
    '  Shape-Delete [--id ID]',
    '  Shape-List | Objects-List',
    '  Shape-Inspect [--id ID]',
    DIVIDER_DASH_49,
    'LINES (Simple=C | Complex=N,W,S,E):',
    '  Select-Line <id>',
    '  Line-Connect <src> <dst>',
    '    [--flow neutral|directed|duplex]',
    '  Line-Move <start|end> <id[:A]|x,y> [--id ID]',
    '  Line-Flow <neutral|directed|duplex> [--id ID]',
    '  Line-Delete [--id ID]',
    '  Line-List | Line-Inspect [--id ID]',
    '  Auto-Reanchor',
    DIVIDER_DASH_49,
    'TERRITORIES (Inverted Grayscale · Config-Gated):',
    '  Territory-Config <on|off|status>',
    '  Territory-Add <rect|circle> [--x X] [--y Y]',
    '    [--w W] [--h H] [--label L] [--color C]',
    '  Territory-Move <id> <x> <y>',
    '  Territory-Resize <id> <dw> [dh]',
    '  Territory-Set <id> [--label L] [--color C]',
    '  Territory-Delete <id>',
    '  Territory-List | Territory-Inspect <id>',
    DIVIDER_DASH_49,
    'VALIDATION & HISTORY:',
    '  Validate [--file <path>] | Schema-View',
    '  Undo | Redo | Help',
    DIVIDER_49
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h' || argv[0].toLowerCase() === 'help') {
    printHelp();
    process.exit(EXIT_OK);
  }

  const cmd = argv[0].toLowerCase();
  const { positional, flags } = parseFlags(argv.slice(1));
  const chamber = loadChamber();

  try {
    if (cmd === 'new-file') {
      const target = positional[0];
      if (!target) throw new Error('missing <path> for New-File');
      const resolved = path.resolve(target);
      const autoAnchor = flags['auto-anchor'] === 'on' || flags['auto-anchor'] === 'true';
      const store = DCore.createDiagrammerStore({
        name: flags.name || path.basename(resolved, path.extname(resolved)),
        anchorMode: flags.mode || 'simple',
        autoAnchor: autoAnchor,
        theme: flags.theme || 'dark',
        canvasMode: flags['canvas-mode'] !== undefined ? Number(flags['canvas-mode']) : 1
      });
      store.createNewDiagram({
        name: flags.name || path.basename(resolved, path.extname(resolved)),
        anchorMode: flags.mode || 'simple',
        autoAnchor: autoAnchor,
        theme: flags.theme || 'dark'
      });
      DCore.writeDiagramStoreToFileViaCore(resolved, store);
      chamber.active_file = resolved;
      chamber.selected_shape_id = null;
      chamber.selected_line_id = null;
      saveChamber(chamber);
      resetCliHistory(resolved);
      process.stdout.write(clamp49(`[✓] CREATED & LOADED: ${path.basename(resolved)}`) + '\n');
      return;
    }

    if (cmd === 'select-file') {
      const target = positional[0];
      if (!target) throw new Error('missing <path> for Select-File');
      const resolved = path.resolve(target);
      const store = DCore.createDiagrammerStore();
      DCore.loadDiagramStoreFromFileViaCore(resolved, store);
      chamber.active_file = resolved;
      chamber.selected_shape_id = null;
      chamber.selected_line_id = null;
      saveChamber(chamber);
      resetCliHistory(resolved);
      process.stdout.write(clamp49(`[✓] CHAMBER FILE: ${path.basename(resolved)}`) + '\n');
      return;
    }

    if (cmd === 'import-chunk') {
      const src = positional[0];
      if (!src) throw new Error('missing <132path> for Import-Chunk');
      const resolvedSrc = path.resolve(src);
      const outPath = flags.out ? path.resolve(flags.out) : resolvedSrc;
      const store = DCore.createDiagrammerStore();
      DCore.loadDiagramStoreFromFileViaCore(resolvedSrc, store);
      if (outPath !== resolvedSrc) {
        DCore.writeDiagramStoreToFileViaCore(outPath, store);
      }
      chamber.active_file = outPath;
      chamber.selected_shape_id = null;
      chamber.selected_line_id = null;
      saveChamber(chamber);
      resetCliHistory(outPath);
      process.stdout.write(clamp49(`[✓] IMPORTED 1.32 CHUNK: ${path.basename(outPath)}`) + '\n');
      return;
    }

    if (cmd === 'export-chunk') {
      const store = requireActiveStore(chamber);
      const outPath = flags.out ? path.resolve(flags.out) : chamber.active_file;
      DCore.writeDiagramStoreToFileViaCore(outPath, store);
      process.stdout.write(clamp49(`[✓] EXPORTED 1.32 CHUNK: ${path.basename(outPath)}`) + '\n');
      return;
    }

    if (cmd === 'chamber-status') {
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`FILE:  ${chamber.active_file ? path.basename(chamber.active_file) : 'NONE'}`) + '\n');
      process.stdout.write(clamp49(`SHAPE: ${chamber.selected_shape_id !== null ? chamber.selected_shape_id : 'NONE'}`) + '\n');
      process.stdout.write(clamp49(`LINE:  ${chamber.selected_line_id !== null ? chamber.selected_line_id : 'NONE'}`) + '\n');
      if (chamber.active_file && fs.existsSync(chamber.active_file)) {
        const store = requireActiveStore(chamber);
        process.stdout.write(clamp49(`MODE:  ${store.state.anchorMode.toUpperCase()} | AUTO: ${store.state.autoAnchor ? 'ON' : 'OFF'} | ${store.state.theme.toUpperCase()}`) + '\n');
        process.stdout.write(clamp49(`COUNT: ${store.state.shapes.length} shapes, ${store.state.lines.length} lines`) + '\n');
      }
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'clear-selection') {
      chamber.selected_shape_id = null;
      chamber.selected_line_id = null;
      saveChamber(chamber);
      process.stdout.write('[✓] CHAMBER SELECTION CLEARED\n');
      return;
    }

    if (cmd === 'canvas-props') {
      const store = requireActiveStore(chamber);
      pushCliUndoSnapshot(chamber.active_file, store);
      if (flags.name) store.setDbName(flags.name);
      if (flags.mode) store.setAnchorMode(flags.mode);
      if (flags['auto-anchor'] !== undefined) {
        store.setAutoAnchor(flags['auto-anchor'] === 'on' || flags['auto-anchor'] === 'true');
      }
      if (flags.theme) store.setTheme(flags.theme);
      if (flags.grid) store.state.showGrid = flags.grid === 'on' || flags.grid === 'true';
      if (flags['world-w'] !== undefined) {
        const ww = Number(flags['world-w']);
        if (!Number.isFinite(ww) || ww < 320) throw new Error('world-w must be a finite number >= 320');
        store.state.worldWidth = ww;
      }
      if (flags['world-h'] !== undefined) {
        const wh = Number(flags['world-h']);
        if (!Number.isFinite(wh) || wh < 240) throw new Error('world-h must be a finite number >= 240');
        store.state.worldHeight = wh;
      }
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] PROPS: mode=${store.state.anchorMode} auto=${store.state.autoAnchor ? 'on' : 'off'} theme=${store.state.theme}`) + '\n');
      return;
    }

    if (cmd === 'select-shape') {
      const id = Number(positional[0]);
      const store = requireActiveStore(chamber);
      const s = store.getShapeById(id);
      if (!s) throw new Error(`shape ${id} not found`);
      chamber.selected_shape_id = s.id;
      chamber.selected_line_id = null;
      saveChamber(chamber);
      process.stdout.write(clamp49(`[✓] SELECTED SHAPE #${s.id} (${s.type})`) + '\n');
      return;
    }

    if (cmd === 'shape-add') {
      const type = (positional[0] || 'square').toLowerCase();
      const store = requireActiveStore(chamber);
      pushCliUndoSnapshot(chamber.active_file, store);
      const s = store.addShape({
        type: type,
        cx: flags.x !== undefined ? Number(flags.x) : 160,
        cy: flags.y !== undefined ? Number(flags.y) : 160,
        width: flags.w !== undefined ? Number(flags.w) : undefined,
        height: flags.h !== undefined ? Number(flags.h) : undefined,
        label: flags.label,
        context: flags.context,
        color: flags.color
      });
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      chamber.selected_shape_id = s.id;
      saveChamber(chamber);
      process.stdout.write(clamp49(`[✓] ADDED SHAPE #${s.id} ${s.type} @ (${s.cx},${s.cy})`) + '\n');
      return;
    }

    if (cmd === 'shape-move') {
      if (positional.length < 2) throw new Error('usage: Shape-Move <x> <y> [--id ID]');
      const x = Number(positional[0]);
      const y = Number(positional[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('x and y must be finite numbers');
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      const s = store.moveShape(id, x, y);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] MOVED SHAPE #${s.id} -> (${s.cx},${s.cy})`) + '\n');
      return;
    }

    if (cmd === 'shape-resize') {
      if (positional.length < 2) throw new Error('usage: Shape-Resize <w> <h> [--id ID]');
      const w = Number(positional[0]);
      const h = Number(positional[1]);
      if (!Number.isFinite(w) || !Number.isFinite(h)) throw new Error('width and height must be finite numbers');
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      const s = store.resizeShape(id, w, h);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] RESIZED SHAPE #${s.id} -> ${s.width}x${s.height}`) + '\n');
      return;
    }

    if (cmd === 'shape-paint') {
      const color = positional[0];
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      const s = store.paintShape(id, color);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] PAINTED SHAPE #${s.id} bg=${s.color} fg=${s.fontColor}`) + '\n');
      return;
    }

    if (cmd === 'shape-set') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      const s = store.updateShapeProps(id, {
        label: flags.label,
        context: flags.context,
        color: flags.color
      });
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] UPDATED SHAPE #${s.id} (${s.label})`) + '\n');
      return;
    }

    if (cmd === 'shape-add-field') {
      const [name, type, rawVal] = positional;
      if (!name || !type || rawVal === undefined) {
        throw new Error('usage: Shape-Add-Field <name> <type> <value>');
      }
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      store.addCustomField(id, name, type, coerceCustomValue(type, rawVal));
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] FIELD ADDED ON #${id}: ${name} (${type})`) + '\n');
      return;
    }

    if (cmd === 'shape-remove-field') {
      const name = positional[0];
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      store.removeCustomField(id, name);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] FIELD REMOVED ON #${id}: ${name}`) + '\n');
      return;
    }

    if (cmd === 'shape-delete') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      pushCliUndoSnapshot(chamber.active_file, store);
      store.deleteShape(id);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      if (chamber.selected_shape_id === id) {
        chamber.selected_shape_id = null;
        saveChamber(chamber);
      }
      process.stdout.write(clamp49(`[✓] DELETED SHAPE #${id}`) + '\n');
      return;
    }

    if (cmd === 'shape-list' || cmd === 'objects-list') {
      const store = requireActiveStore(chamber);
      const total = store.state.shapes.length + store.state.lines.length;
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`OBJECTS: ${total} (${store.state.shapes.length} shapes, ${store.state.lines.length} lines)`) + '\n');
      for (const s of store.state.shapes) {
        process.stdout.write(clamp49(`SHAPE #${s.id} [${s.type}] "${s.label}" (${s.cx},${s.cy})`) + '\n');
      }
      if (cmd === 'objects-list') {
        for (const l of store.state.lines) {
          const ep = store.resolveLineEndpoints(l);
          process.stdout.write(clamp49(`LINE  #${l.id} [${l.flowMode}] ${l.srcShapeId || 'pt'}:${l.srcAnchor || ''} (${ep.srcX},${ep.srcY}) -> ${l.dstShapeId || 'pt'}:${l.dstAnchor || ''} (${ep.dstX},${ep.dstY})`) + '\n');
        }
      }
      if (total === 0) process.stdout.write('[*] NO OBJECTS\n');
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'shape-inspect') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_shape_id;
      if (!id) throw new Error('no shape selected; pass --id or run Select-Shape');
      const s = store.getShapeById(id);
      if (!s) throw new Error(`shape ${id} not found`);
      const anchors = store.getShapeAnchors(s);
      const addrList = Object.keys(anchors).map((k) => `${k}:(${anchors[k].x},${anchors[k].y})`).join(' ');
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`SHAPE #${s.id} (${s.type})`) + '\n');
      process.stdout.write(clamp49(`LABEL:   ${s.label}`) + '\n');
      process.stdout.write(clamp49(`CONTEXT: ${s.context}`) + '\n');
      process.stdout.write(clamp49(`POS:     (${s.cx}, ${s.cy}) ${s.width}x${s.height}`) + '\n');
      process.stdout.write(clamp49(`COLOR:   ${s.color} / FONT: ${s.fontColor}`) + '\n');
      process.stdout.write(clamp49(`ADDRESS: ${addrList}`) + '\n');
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'line-inspect') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_line_id;
      if (!id) throw new Error('no line selected; pass --id or run Select-Line');
      const l = store.getLineById(id);
      if (!l) throw new Error(`line ${id} not found`);
      const ep = store.resolveLineEndpoints(l);
      const midX = Math.round((ep.srcX + ep.dstX) / 2);
      const midY = Math.round((ep.srcY + ep.dstY) / 2);
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`LINE #${l.id} (${l.flowMode})`) + '\n');
      process.stdout.write(clamp49(`SRC: ${l.srcShapeId || 'pt'}:${l.srcAnchor || ''} (${ep.srcX},${ep.srcY})`) + '\n');
      process.stdout.write(clamp49(`DST: ${l.dstShapeId || 'pt'}:${l.dstAnchor || ''} (${ep.dstX},${ep.dstY})`) + '\n');
      process.stdout.write(clamp49(`MID: (${midX}, ${midY}) Z:${l.zIndex}`) + '\n');
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'select-line') {
      const id = Number(positional[0]);
      const store = requireActiveStore(chamber);
      const l = store.getLineById(id);
      if (!l) throw new Error(`line ${id} not found`);
      chamber.selected_line_id = l.id;
      chamber.selected_shape_id = null;
      saveChamber(chamber);
      process.stdout.write(clamp49(`[✓] SELECTED LINE #${l.id} (${l.flowMode})`) + '\n');
      return;
    }

    if (cmd === 'line-connect') {
      const src = parseEndpointSpec(positional[0]);
      const dst = parseEndpointSpec(positional[1]);
      const store = requireActiveStore(chamber);
      pushCliUndoSnapshot(chamber.active_file, store);
      const l = store.connectLine({
        srcShapeId: src.shapeId,
        srcAnchor: src.anchor,
        srcX: src.x,
        srcY: src.y,
        dstShapeId: dst.shapeId,
        dstAnchor: dst.anchor,
        dstX: dst.x,
        dstY: dst.y,
        flowMode: flags.flow || 'neutral'
      });
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      chamber.selected_line_id = l.id;
      saveChamber(chamber);
      process.stdout.write(clamp49(`[✓] CONNECTED LINE #${l.id} (${l.srcShapeId || 'pt'}:${l.srcAnchor || ''} -> ${l.dstShapeId || 'pt'}:${l.dstAnchor || ''})`) + '\n');
      return;
    }

    if (cmd === 'line-move') {
      if (positional.length < 2) throw new Error('usage: Line-Move <start|end> <id[:N|W|S|E]|x,y> [--id ID]');
      const side = (positional[0] || '').toLowerCase();
      const target = parseEndpointSpec(positional[1]);
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_line_id;
      if (!id) throw new Error('no line selected; pass --id or run Select-Line');
      pushCliUndoSnapshot(chamber.active_file, store);
      const l = store.moveLineEnd(id, side, target);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] MOVED LINE #${l.id} ${side.toUpperCase()}`) + '\n');
      return;
    }

    if (cmd === 'line-flow') {
      const flow = (positional[0] || 'neutral').toLowerCase();
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_line_id;
      if (!id) throw new Error('no line selected; pass --id or run Select-Line');
      pushCliUndoSnapshot(chamber.active_file, store);
      const l = store.setLineFlow(id, flow);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] LINE #${l.id} FLOW -> ${l.flowMode.toUpperCase()}`) + '\n');
      return;
    }

    if (cmd === 'line-flip') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_line_id;
      if (!id) throw new Error('no line selected; pass --id or run Select-Line');
      const l = store.getLineById(id);
      if (!l) throw new Error(`line ${id} not found`);
      pushCliUndoSnapshot(chamber.active_file, store);
      const tmpShape = l.srcShapeId;
      const tmpAnchor = l.srcAnchor;
      l.srcShapeId = l.dstShapeId;
      l.srcAnchor = l.dstAnchor;
      l.dstShapeId = tmpShape;
      l.dstAnchor = tmpAnchor;
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] FLIPPED LINE #${l.id} (${l.srcShapeId}->${l.dstShapeId})`) + '\n');
      return;
    }

    if (cmd === 'line-delete') {
      const store = requireActiveStore(chamber);
      const id = flags.id !== undefined ? Number(flags.id) : chamber.selected_line_id;
      if (!id) throw new Error('no line selected; pass --id or run Select-Line');
      pushCliUndoSnapshot(chamber.active_file, store);
      store.deleteLine(id);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      if (chamber.selected_line_id === id) {
        chamber.selected_line_id = null;
        saveChamber(chamber);
      }
      process.stdout.write(clamp49(`[✓] DELETED LINE #${id}`) + '\n');
      return;
    }

    if (cmd === 'line-list') {
      const store = requireActiveStore(chamber);
      process.stdout.write(DIVIDER_49 + '\n');
      for (const l of store.state.lines) {
        process.stdout.write(clamp49(`#${l.id} [${l.flowMode}] ${l.srcShapeId || 'pt'}:${l.srcAnchor || ''} -> ${l.dstShapeId || 'pt'}:${l.dstAnchor || ''}`) + '\n');
      }
      if (store.state.lines.length === 0) process.stdout.write('[*] NO LINES\n');
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'territory-config') {
      const mode = String(positional[0] || 'status').toLowerCase();
      if (mode === 'status') {
        const cur = readTerritoriesConfigEnabled();
        process.stdout.write(clamp49(`TERRITORIES CONFIG: ${cur ? 'ENABLED (ON)' : 'DISABLED (OFF)'}`) + '\n');
        return;
      }
      if (mode !== 'on' && mode !== 'off' && mode !== 'true' && mode !== 'false') {
        throw new Error('usage: Territory-Config <on|off|status>');
      }
      const next = setTerritoriesConfigEnabled(mode === 'on' || mode === 'true');
      process.stdout.write(clamp49(`[✓] TERRITORIES CONFIG: ${next ? 'ON' : 'OFF'}`) + '\n');
      return;
    }

    if (cmd === 'territory-add') {
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      const kind = String(positional[0] || 'rect').toLowerCase();
      const res = tStore.addTerritory({
        id: flags.id,
        kind: kind,
        cx: flags.x !== undefined ? Number(flags.x) : 320,
        cy: flags.y !== undefined ? Number(flags.y) : 320,
        width: flags.w !== undefined ? Number(flags.w) : (flags.size !== undefined ? Number(flags.size) : 256),
        height: flags.h !== undefined ? Number(flags.h) : undefined,
        label: flags.label,
        color: flags.color
      });
      if (!res.ok) throw new Error(res.error || 'Territory-Add failed');
      saveTerritoryStoreForChamber(chamber, tStore, store);
      const inv = tStore.resolveColors(res.territory, store.state.theme);
      process.stdout.write(clamp49(`[✓] TERR #${res.territory.id} (${res.territory.kind}) @${res.territory.cx},${res.territory.cy} INV:${inv.backdropFill}`) + '\n');
      return;
    }

    if (cmd === 'territory-move') {
      if (positional.length < 3) throw new Error('usage: Territory-Move <id> <x> <y>');
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      const res = tStore.moveTerritory(positional[0], Number(positional[1]), Number(positional[2]));
      if (!res.ok) throw new Error(res.error || 'Territory-Move failed');
      saveTerritoryStoreForChamber(chamber, tStore, store);
      process.stdout.write(clamp49(`[✓] MOVED TERR #${res.territory.id} -> ${res.territory.cx},${res.territory.cy}`) + '\n');
      return;
    }

    if (cmd === 'territory-resize') {
      if (positional.length < 2) throw new Error('usage: Territory-Resize <id> <dw> [dh]');
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      const dw = Number(positional[1]);
      const dh = positional[2] !== undefined ? Number(positional[2]) : dw;
      const res = tStore.resizeTerritory(positional[0], dw, dh);
      if (!res.ok) throw new Error(res.error || 'Territory-Resize failed');
      saveTerritoryStoreForChamber(chamber, tStore, store);
      process.stdout.write(clamp49(`[✓] RESIZED TERR #${res.territory.id} -> ${res.territory.width}x${res.territory.height}`) + '\n');
      return;
    }

    if (cmd === 'territory-set') {
      if (!positional[0]) throw new Error('usage: Territory-Set <id> [--label L] [--color C]');
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      const res = tStore.updateTerritory(positional[0], { label: flags.label, color: flags.color });
      if (!res.ok) throw new Error(res.error || 'Territory-Set failed');
      saveTerritoryStoreForChamber(chamber, tStore, store);
      process.stdout.write(clamp49(`[✓] UPDATED TERR #${res.territory.id} "${res.territory.label}"`) + '\n');
      return;
    }

    if (cmd === 'territory-delete') {
      if (!positional[0]) throw new Error('usage: Territory-Delete <id>');
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      const res = tStore.deleteTerritory(positional[0]);
      if (!res.ok) throw new Error(res.error || 'Territory-Delete failed');
      saveTerritoryStoreForChamber(chamber, tStore, store);
      process.stdout.write(clamp49(`[✓] DELETED TERR #${positional[0]}`) + '\n');
      return;
    }

    if (cmd === 'territory-list') {
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      if (!tStore.isEnabled()) {
        process.stdout.write(clamp49('TERRITORIES: DISABLED (config gate OFF)') + '\n');
        return;
      }
      const list = tStore.getRenderableTerritories();
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`TERRITORIES (${list.length}) THEME:${store.state.theme}->INV`) + '\n');
      process.stdout.write(DIVIDER_DASH_49 + '\n');
      list.forEach(function (t) {
        const inv = tStore.resolveColors(t, store.state.theme);
        process.stdout.write(clamp49(`#${t.id} ${t.kind} ${t.width}x${t.height} @${t.cx},${t.cy} ${inv.backdropFill} "${t.label}"`) + '\n');
      });
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'territory-inspect') {
      if (!positional[0]) throw new Error('usage: Territory-Inspect <id>');
      const store = requireActiveStore(chamber);
      const tStore = loadTerritoryStoreForChamber(chamber, store);
      if (!tStore.isEnabled()) throw new Error('Territories are disabled by configuration gate.');
      const t = tStore.getTerritoryById(positional[0]);
      if (!t) throw new Error(`territory '${positional[0]}' not found`);
      const inv = tStore.resolveColors(t, store.state.theme);
      const members = store.state.shapes.filter(function (s) {
        return TerrLib.isPointInTerritory(t, s.cx, s.cy);
      });
      process.stdout.write(DIVIDER_49 + '\n');
      process.stdout.write(clamp49(`TERR #${t.id} (${t.kind}) "${t.label}"`) + '\n');
      process.stdout.write(clamp49(`CENTER: (${t.cx},${t.cy}) SIZE: ${t.width}x${t.height}`) + '\n');
      process.stdout.write(clamp49(`THEME: ${store.state.theme} -> INV: ${inv.invertedTheme} BG:${inv.backdropFill} TXT:${inv.memberText}`) + '\n');
      process.stdout.write(clamp49(`MEMBERS (${members.length}): ${members.map(function (m) { return '#' + m.id; }).join(',') || 'none'}`) + '\n');
      process.stdout.write(DIVIDER_49 + '\n');
      return;
    }

    if (cmd === 'validate') {
      const target = flags.file ? path.resolve(flags.file) : chamber.active_file;
      if (!target) throw new Error('no file to validate');
      const pkg = JSON.parse(fs.readFileSync(target, 'utf8'));
      const res = Validator.validateDiagramPackage(pkg);
      if (!res.valid) {
        process.stderr.write(clamp49(`[X] validation failed: ${res.errors[0]}`) + '\n');
        process.exit(EXIT_OP_ERROR);
      }
      process.stdout.write(clamp49(`[✓] VALID mfdb140 DIAGRAM: ${path.basename(target)}`) + '\n');
      return;
    }

    if (cmd === 'auto-reanchor') {
      const store = requireActiveStore(chamber);
      pushCliUndoSnapshot(chamber.active_file, store);
      store.setAutoAnchor(true);
      store.reanchorAllLines();
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      process.stdout.write(clamp49(`[✓] AUTO-REANCHORED ${store.state.lines.length} LINES`) + '\n');
      return;
    }

    if (cmd === 'undo') {
      const store = requireActiveStore(chamber);
      const hist = loadChamberHistory(chamber.active_file);
      if (hist.undo.length === 0) throw new Error('nothing to undo');
      hist.redo.push(store.exportMfdb132());
      const prevPkg = hist.undo.pop();
      const res = store.importMfdb132(prevPkg);
      if (!res.ok) throw new Error(`undo failed: ${res.errors.join(' | ')}`);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      saveChamberHistory(hist);
      process.stdout.write(clamp49(`[✓] UNDO APPLIED (${hist.undo.length} remaining)`) + '\n');
      return;
    }

    if (cmd === 'redo') {
      const store = requireActiveStore(chamber);
      const hist = loadChamberHistory(chamber.active_file);
      if (hist.redo.length === 0) throw new Error('nothing to redo');
      hist.undo.push(store.exportMfdb132());
      const nextPkg = hist.redo.pop();
      const res = store.importMfdb132(nextPkg);
      if (!res.ok) throw new Error(`redo failed: ${res.errors.join(' | ')}`);
      DCore.writeDiagramStoreToFileViaCore(chamber.active_file, store);
      saveChamberHistory(hist);
      process.stdout.write(clamp49(`[✓] REDO APPLIED (${hist.redo.length} remaining)`) + '\n');
      return;
    }

    if (cmd === 'schema-view') {
      const store = requireActiveStore(chamber);
      process.stdout.write(JSON.stringify(store.exportMfdb132(), null, 2) + '\n');
      return;
    }

    if (cmd === 'render-html') {
      const renderCliPath = path.join(__dirname, 'diagrammer_render_cli.js');
      const { execFileSync } = require('child_process');
      const inputFile = flags.file ? path.resolve(flags.file) : chamber.active_file;
      if (!inputFile) throw new Error('render-html requires --file <path> or an active chamber file');
      if (!flags.out) throw new Error('render-html requires --out <path>');
      const outPath = path.resolve(flags.out);
      const fwdArgs = [renderCliPath, inputFile, '--out', outPath];
      if (flags.fragment) fwdArgs.push('--fragment');
      if (flags.theme) fwdArgs.push('--theme', String(flags.theme));
      if (flags.title) fwdArgs.push('--title', String(flags.title));
      execFileSync(process.execPath, fwdArgs, { encoding: 'utf8' });
      process.stdout.write(clamp49(`[✓] RENDERED HTML: ${path.basename(outPath)}`) + '\n');
      return;
    }

    throw new Error(`unknown command: ${argv[0]}`);
  } catch (err) {
    process.stderr.write(clamp49(`[X] ${String(err.message || err).toLowerCase()}`) + '\n');
    process.exit(EXIT_OP_ERROR);
  }
}

if (require.main === module) {
  main();
}

module.exports = { main };
