#!/usr/bin/env node
/**
 * Script Name:    paint_cli.js
 * Family:         Canvas_Paint
 * Description:    49-Column Loaded-Chamber CLI tool for Canvas_Paint.
 *                 Supports brushes (pixel, round, square, spray, calligraphy, eraser),
 *                 line tool (solid & dashed), paint bucket (4-connected & global),
 *                 scissor tool (cut/copy/move/paste with persistent BEJSON clipboard),
 *                 and 5x7 bitmap pixel text tool.
 * Version:        1.1.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  9f21c3a8-7d65-4e0b-b142-3a8e5f1c7b67
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const Schemas = require('./lib_bejson_Canvas_Paint_schemas.js');
const Validator = require('./lib_bejson_Canvas_Paint_validator.js');
const PaintCore = require('./lib_bejson_Canvas_Paint_core.js');
const PngCodec = require('./lib_bejson_Canvas_Paint_png.js');

const DIVIDER_49 = '='.repeat(49);
const DIVIDER_DASH_49 = '-'.repeat(49);
const CHAMBER_PATH = path.resolve(__dirname, '../../.canvas_paint_chamber.json');
const CHAMBER_HIST_PATH = path.resolve(__dirname, '../../.canvas_paint_history.json');
const CHAMBER_CLIP_PATH = path.resolve(__dirname, '../../.canvas_paint_clipboard.bejson');
const MAX_CLI_HISTORY = 20;

const EXIT_OK = 0;
const EXIT_OP_ERROR = 1;
const EXIT_SYNTAX_ERROR = 2;

function clamp49(text) {
  const s = String(text || '');
  return s.length <= 49 ? s : s.slice(0, 46) + '...';
}

function loadChamber() {
  const defaults = {
    active_file: null,
    active_color: 1,
    active_brush: 'round',
    active_size: 3
  };
  if (!fs.existsSync(CHAMBER_PATH)) return defaults;
  try {
    const raw = JSON.parse(fs.readFileSync(CHAMBER_PATH, 'utf8'));
    return {
      active_file: raw.active_file || null,
      active_color: Schemas.isValidColorIndex(raw.active_color) ? raw.active_color : 1,
      active_brush: Schemas.isValidBrushType(raw.active_brush) ? raw.active_brush : 'round',
      active_size: (Number.isInteger(raw.active_size) && raw.active_size >= 1) ? raw.active_size : 3
    };
  } catch (_) {
    return defaults;
  }
}

function atomicWriteFile(destPath, content, encoding) {
  const rnd = Math.random().toString(16).slice(2, 10);
  const tmp = `${destPath}.tmp.${process.pid}.${Date.now()}.${rnd}`;
  try {
    if (encoding) fs.writeFileSync(tmp, content, encoding);
    else fs.writeFileSync(tmp, content);
    fs.renameSync(tmp, destPath);
  } catch (err) {
    if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
    throw err;
  }
}

function saveChamber(chamber) {
  atomicWriteFile(CHAMBER_PATH, JSON.stringify(chamber, null, 2) + '\n', 'utf8');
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
  // Cap history JSON payload to <= 12 MB (Red Team Fix #4)
  const MAX_HIST_BYTES = 12 * 1024 * 1024;
  let serialized = JSON.stringify(hist);
  while (Buffer.byteLength(serialized, 'utf8') > MAX_HIST_BYTES && hist.undo.length > 1) {
    hist.undo.shift();
    serialized = JSON.stringify(hist);
  }
  while (Buffer.byteLength(serialized, 'utf8') > MAX_HIST_BYTES && hist.redo.length > 0) {
    hist.redo.shift();
    serialized = JSON.stringify(hist);
  }
  atomicWriteFile(CHAMBER_HIST_PATH, serialized, 'utf8');
}

function saveClipboardBejson(clip) {
  const fields = Schemas.buildPixelFields(clip.width).map(function (f, i) {
    return { name: f.name, type: f.type, field_uuid: 'c1050001-1050-4000-8000-' + (i + 1).toString(16).padStart(12, '0') };
  });
  const vals = clip.pixels.map(function (row, y) {
    return ['c1050001-1051-4000-8000-' + (y + 1).toString(16).padStart(12, '0')].concat(row);
  });
  const doc = {
    Format: 'BEJSON',
    Format_Version: '105',
    Format_Creator: Schemas.FORMAT_CREATOR,
    Records_Type: ['paint_clipboard'],
    Fields: fields,
    Values: vals
  };
  atomicWriteFile(CHAMBER_CLIP_PATH, PaintCore.serializePixelEntityDoc(doc), 'utf8');
}

function loadClipboardBejson() {
  if (!fs.existsSync(CHAMBER_CLIP_PATH)) {
    throw new Error('Clipboard is empty. Run `scissor <x1> <y1> <x2> <y2>` first.');
  }
  const doc = JSON.parse(fs.readFileSync(CHAMBER_CLIP_PATH, 'utf8'));
  const check = Validator.validatePixelEntityDoc(doc);
  if (!check.valid) {
    throw new Error('Clipboard schema invalid: ' + check.errors.join(' | '));
  }
  const pixels = doc.Values.map(function (r) { return r.slice(1); });
  return {
    width: pixels[0].length,
    height: pixels.length,
    pixels: pixels
  };
}

function pushUndoSnapshot(activeFile, store) {
  const hist = loadChamberHistory(activeFile);
  hist.undo.push(store.state.pixels.map(function (r) { return r.slice(); }));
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
  const booleanFlags = new Set(['fill', 'global', 'copy', 'pixels-only', 'help', 'json', 'version']);
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      if (booleanFlags.has(key)) {
        flags[key] = true;
      } else {
        const next = args[i + 1];
        if (next !== undefined && !next.startsWith('--')) {
          flags[key] = next;
          i++;
        } else {
          throw new Error(`Flag --${key} requires a value.`);
        }
      }
    } else if (a === '-h') {
      flags.help = true;
    } else if (a === '-j') {
      flags.json = true;
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function printHeader(title) {
  console.log(DIVIDER_49);
  console.log(clamp49(' ' + title));
  console.log(DIVIDER_49);
}

function printFeedback(ok, msg) {
  console.log(clamp49((ok ? '[OK] ' : '[!!] ') + msg));
}

function resolveActiveFile(flags, chamber) {
  const f = flags.file || chamber.active_file;
  if (!f) {
    throw new Error('No active paint file. Run `init <file>` or `select-file <file>` first.');
  }
  return path.resolve(f);
}

function parseNum(raw, label) {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    throw new Error(`Invalid numeric value for ${label}: "${raw}".`);
  }
  return n;
}

function parsePointPair(token) {
  const parts = String(token || '').split(',');
  if (parts.length !== 2) {
    throw new Error(`Invalid point "${token}". Expected x,y (e.g. 12,24).`);
  }
  return { x: parseNum(parts[0], 'x'), y: parseNum(parts[1], 'y') };
}

/**
 * Parse two endpoints from either 4 args (`x1 y1 x2 y2`) or 2 pairs (`x1,y1 x2,y2`).
 */
function parseTwoPoints(positional, usageMsg) {
  if (positional.length === 2 && positional[0].includes(',') && positional[1].includes(',')) {
    const p1 = parsePointPair(positional[0]);
    const p2 = parsePointPair(positional[1]);
    return { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y };
  }
  if (positional.length >= 4) {
    return {
      x1: parseNum(positional[0], 'x1'),
      y1: parseNum(positional[1], 'y1'),
      x2: parseNum(positional[2], 'x2'),
      y2: parseNum(positional[3], 'y2')
    };
  }
  throw new Error(usageMsg);
}

function buildBrushOptions(flags, chamber) {
  const brush = flags.brush !== undefined
    ? Schemas.normalizeBrushType(flags.brush)
    : chamber.active_brush;
  const color = (brush === 'eraser')
    ? 0
    : (flags.color !== undefined
        ? Schemas.normalizeColorIndex(flags.color)
        : chamber.active_color);
  const size = flags.size !== undefined
    ? Math.max(1, Math.floor(parseNum(flags.size, 'size')))
    : chamber.active_size;
  const opts = { brush: brush, color: color, size: size };
  if (flags.density !== undefined) opts.density = parseNum(flags.density, 'density');
  if (flags.angle !== undefined) opts.angle = parseNum(flags.angle, 'angle');
  if (flags.seed !== undefined) opts.seed = Math.floor(parseNum(flags.seed, 'seed'));
  if (flags.dash !== undefined) opts.dash = Math.floor(parseNum(flags.dash, 'dash'));
  if (flags.fill) opts.fill = true;
  return opts;
}

function parseWxH(token) {
  const m = /^(\d+)[xX](\d+)$/.exec(String(token || '').trim());
  if (!m) return null;
  return { width: parseInt(m[1], 10), height: parseInt(m[2], 10) };
}

function resolveInitDimensions(flags) {
  if (flags.preset) {
    const preset = Schemas.getCanvasSizePreset(flags.preset);
    if (!preset) {
      const ids = Schemas.CANVAS_SIZE_PRESETS.map(function (pr) { return pr.id; }).join(', ');
      throw new Error(`Unknown preset "${flags.preset}". Available: ${ids}`);
    }
    return { width: preset.width, height: preset.height, presetId: preset.id };
  }
  if (flags.size) {
    const parsed = parseWxH(flags.size);
    if (!parsed) throw new Error(`Invalid --size "${flags.size}". Expected WxH (e.g. 512x256).`);
    return { width: parsed.width, height: parsed.height, presetId: null };
  }
  const w = flags.width !== undefined ? Math.floor(parseNum(flags.width, 'width')) : Schemas.DEFAULT_WIDTH;
  const h = flags.height !== undefined ? Math.floor(parseNum(flags.height, 'height')) : Schemas.DEFAULT_HEIGHT;
  return { width: w, height: h, presetId: null };
}

function printHelp() {
  printHeader('CANVAS_PAINT CLI (v1.1.0)');
  console.log('Usage: paint_cli <command> [args] [flags]');
  console.log(DIVIDER_DASH_49);
  console.log('Session & Chamber:');
  console.log('  init <file> [--preset P | --size WxH | --width W --height H]');
  console.log('  select-file <file> | status | palette | presets | brushes');
  console.log('  set-color <0-9|white|red|#DE2626|black|gray3-9> | pick <x> <y>');
  console.log(DIVIDER_DASH_49);
  console.log('Brushes & Tools (MFDB Pixel Records):');
  console.log('  dot <x> <y> [--brush B] [--color C] [--size S]');
  console.log('  line <x1 y1 x2 y2 | x1,y1 x2,y2> [--dash N]');
  console.log('  stroke <x1,y1> <x2,y2> [...] [brush flags]');
  console.log('  rect <x> <y> <w> <h> [--fill] [--color C]');
  console.log('  circle <cx> <cy> <r> [--fill] [--color C]');
  console.log('  bucket <x> <y> [--color C] [--global] (alias:fill)');
  console.log('  scissor <x1 y1 x2 y2 | x1,y1 x2,y2> [--copy]');
  console.log('          [--bg 0-9] [--to dx,dy] [--transparent C]');
  console.log('  paste <dx> <dy> [--transparent 0-9]');
  console.log('  text <x> <y> "<str>" [--color C] [--scale N]');
  console.log('       [--spacing N] [--bg 0-9]');
  console.log('  resize <W H | WxH | --preset P> | erase | clear');
  console.log('  undo | redo');
  console.log(DIVIDER_DASH_49);
  console.log('Inspection & Export:');
  console.log('  get-pixel <x> <y> | get-row <y> | preview');
  console.log('  validate [file] | import-schema <in>');
  console.log('  export-schema <out> | export-png <out> [--scale]');
  console.log(DIVIDER_49);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv.includes('--help') || argv.includes('-h')) {
    printHelp();
    process.exit(EXIT_OK);
  }
  if (argv.includes('--version')) {
    console.log('Canvas_Paint CLI v1.1.0 (CanvasCore Release 320 / MFDB-140)');
    process.exit(EXIT_OK);
  }

  const cmd = argv[0].toLowerCase();
  const { positional, flags } = parseFlags(argv.slice(1));
  const chamber = loadChamber();

  try {
    if (cmd === 'palette') {
      if (flags.json) {
        console.log(JSON.stringify(Schemas.PAINT_PALETTE, null, 2));
      } else {
        printHeader('CANVAS_PAINT PALETTE (0-9)');
        Schemas.PAINT_PALETTE.forEach(function (c) {
          console.log(`  [${c.index}] ${c.name.padEnd(7)} ${c.hex}  ASCII:'${c.ascii}'`);
        });
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'presets') {
      if (flags.json) {
        console.log(JSON.stringify(Schemas.CANVAS_SIZE_PRESETS, null, 2));
      } else {
        printHeader('CANVAS SIZE PRESETS');
        Schemas.CANVAS_SIZE_PRESETS.forEach(function (pr) {
          console.log(`  ${pr.id.padEnd(10)} ${String(pr.width + 'x' + pr.height).padEnd(11)} (${pr.height} Y-records)`);
        });
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'brushes' || cmd === 'tools') {
      if (flags.json) {
        console.log(JSON.stringify({
          brushes: Schemas.BRUSH_TYPES,
          tools: ['dot', 'line', 'stroke', 'rect', 'circle', 'bucket', 'scissor', 'paste', 'text', 'erase']
        }, null, 2));
      } else {
        printHeader('CANVAS_PAINT BRUSHES & TOOLS');
        console.log('  pixel       : Exact 1x1 integer pixel');
        console.log('  round       : Circular nib (--size)');
        console.log('  square      : Axis-aligned square (--size)');
        console.log('  spray       : Seeded airbrush (--density --seed)');
        console.log('  calligraphy : Angled chisel (--size --angle)');
        console.log('  eraser      : Paints color 0 (White) (--size)');
        console.log('  line        : Straight line (--brush --dash)');
        console.log('  bucket      : Flood fill (--global for replace)');
        console.log('  scissor     : Cut/copy/move x1,y1..x2,y2 + paste');
        console.log('  text        : 5x7 bitmap pixel text (--scale)');
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'init') {
      const targetFile = positional[0];
      if (!targetFile) {
        printFeedback(false, 'Usage: paint_cli init <file> [--width N] [--height N]');
        process.exit(EXIT_SYNTAX_ERROR);
      }
      const dims = resolveInitDimensions(flags);
      const w = dims.width;
      const h = dims.height;
      const bg = flags.bg !== undefined ? Schemas.normalizeColorIndex(flags.bg) : 0;
      const name = flags.name || path.basename(targetFile).replace(/\.mfdb140\.bejson$|\.bejson$|\.json$/i, '');

      const store = PaintCore.createPaintStore({ name: name, width: w, height: h, bgColor: bg });
      const savedPath = PaintCore.writePaintStoreToFileViaCore(targetFile, store);

      chamber.active_file = savedPath;
      saveChamber(chamber);
      resetCliHistory(savedPath);

      if (flags.json) {
        console.log(JSON.stringify({
          status: 'ok',
          file: savedPath,
          dbName: store.state.dbName,
          width: w,
          height: h,
          records: h,
          bgColor: bg
        }, null, 2));
      } else {
        printHeader('CANVAS_PAINT INITIALIZED');
        printFeedback(true, `Saved: ${path.basename(savedPath)}`);
        console.log(`  Canvas   : ${w}x${h} px (${h} Y-records)`);
        console.log(`  BG Color : ${bg} (${Schemas.getPaletteEntry(bg).hex})`);
        console.log(`  Chamber  : active_file locked`);
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'select-file' || cmd === 'import-schema') {
      const targetFile = positional[0];
      if (!targetFile) {
        printFeedback(false, `Usage: paint_cli ${cmd} <file.mfdb140.bejson|file.paint.bejson> [--out dest.mfdb140.bejson]`);
        process.exit(EXIT_SYNTAX_ERROR);
      }
      const { format, store } = PaintCore.loadSchemaAutoFromFile(targetFile);
      let activePath = path.resolve(targetFile);
      if (format === 'pixels' || flags.out) {
        const dest = flags.out
          ? path.resolve(flags.out)
          : activePath.replace(/\.paint\.bejson$|\.bejson$|\.json$/i, '') + '.mfdb140.bejson';
        activePath = PaintCore.writePaintStoreToFileViaCore(dest, store);
      }
      chamber.active_file = activePath;
      chamber.active_color = store.state.activeColor;
      chamber.active_brush = store.state.activeBrush;
      chamber.active_size = store.state.activeBrushSize;
      saveChamber(chamber);
      resetCliHistory(activePath);

      if (flags.json) {
        console.log(JSON.stringify({
          status: 'ok',
          sourceFormat: format,
          file: activePath,
          width: store.state.width,
          height: store.state.height,
          records: store.state.height
        }, null, 2));
      } else {
        printHeader('SCHEMA IMAGE IMPORTED');
        printFeedback(true, `Loaded (${format}): ${path.basename(activePath)}`);
        console.log(`  Canvas : ${store.state.width}x${store.state.height} (${store.state.height} Y-records)`);
        console.log(`  Brush  : ${chamber.active_brush} (size ${chamber.active_size}) color ${chamber.active_color}`);
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'set-color') {
      const c = Schemas.normalizeColorIndex(positional[0]);
      chamber.active_color = c;
      saveChamber(chamber);
      const entry = Schemas.getPaletteEntry(c);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', active_color: c, hex: entry.hex, name: entry.name }, null, 2));
      } else {
        printFeedback(true, `Color -> [${c}] ${entry.name} (${entry.hex})`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'set-brush') {
      const b = Schemas.normalizeBrushType(positional[0]);
      chamber.active_brush = b;
      saveChamber(chamber);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', active_brush: b }, null, 2));
      } else {
        printFeedback(true, `Brush -> ${b}`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'set-size') {
      const s = Math.floor(parseNum(positional[0], 'size'));
      if (s < 1 || s > 256) throw new Error('Size must be between 1 and 256.');
      chamber.active_size = s;
      saveChamber(chamber);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', active_size: s }, null, 2));
      } else {
        printFeedback(true, `Brush Size -> ${s}px`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'status') {
      const info = Object.assign({}, chamber);
      info.clipboard = fs.existsSync(CHAMBER_CLIP_PATH);
      if (chamber.active_file && fs.existsSync(chamber.active_file)) {
        const { store } = PaintCore.loadPaintStoreFromFileViaCore(chamber.active_file);
        info.width = store.state.width;
        info.height = store.state.height;
        info.dbName = store.state.dbName;
        info.histogram = store.getColorHistogram();
      }
      if (flags.json) {
        console.log(JSON.stringify(info, null, 2));
      } else {
        printHeader('CANVAS_PAINT CHAMBER STATUS');
        console.log(clamp49(`  File  : ${chamber.active_file ? path.basename(chamber.active_file) : '(none)'}`));
        if (info.width) {
          console.log(`  Size  : ${info.width}x${info.height} (${info.height} Y-records)`);
        }
        const ce = Schemas.getPaletteEntry(chamber.active_color);
        console.log(`  Color : [${chamber.active_color}] ${ce.name} (${ce.hex})`);
        console.log(`  Brush : ${chamber.active_brush} (size ${chamber.active_size})`);
        console.log(`  Clip  : ${info.clipboard ? 'loaded' : 'empty'}`);
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'validate') {
      const target = positional[0] ? path.resolve(positional[0]) : resolveActiveFile(flags, chamber);
      const rawDoc = JSON.parse(fs.readFileSync(target, 'utf8'));
      const fNames = Array.isArray(rawDoc && rawDoc.Fields) ? rawDoc.Fields.map(function (f) { return f && f.name; }) : [];
      const isMfdb = (fNames.indexOf('Relative_Path') !== -1 && fNames.indexOf('File_Content') !== -1) || Boolean(rawDoc && rawDoc.MFDB_Schema_Version);
      const res = isMfdb
        ? Validator.validatePaintPackage(rawDoc)
        : Validator.validatePixelEntityDoc(rawDoc);
      res.format = isMfdb ? 'mfdb140' : 'pixels';
      if (flags.json) {
        console.log(JSON.stringify(res, null, 2));
      } else {
        printHeader(`SCHEMA VALIDATION (${res.format.toUpperCase()})`);
        printFeedback(res.valid, res.valid ? `VALID: ${path.basename(target)}` : `INVALID (${res.errors.length} errors)`);
        res.errors.forEach(function (e) { console.log('  - ' + e); });
        console.log(DIVIDER_49);
      }
      process.exit(res.valid ? EXIT_OK : EXIT_OP_ERROR);
    }

    const activeFile = resolveActiveFile(flags, chamber);
    const { store } = PaintCore.loadPaintStoreFromFileViaCore(activeFile);

    if (cmd === 'pick' || cmd === 'eyedropper') {
      if (positional.length < 2) throw new Error('Usage: paint_cli pick <x> <y>');
      const x = Math.round(parseNum(positional[0], 'x'));
      const y = Math.round(parseNum(positional[1], 'y'));
      const val = store.getPixel(x, y);
      chamber.active_color = val;
      saveChamber(chamber);
      const entry = Schemas.getPaletteEntry(val);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', x: x, y: y, active_color: val, name: entry.name, hex: entry.hex }, null, 2));
      } else {
        printFeedback(true, `Picked (${x},${y}) -> Color [${val}] ${entry.name} (${entry.hex})`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'resize') {
      let rw, rh;
      if (flags.preset) {
        const pr = Schemas.getCanvasSizePreset(flags.preset);
        if (!pr) throw new Error(`Unknown preset "${flags.preset}". Run \`presets\`.`);
        rw = pr.width; rh = pr.height;
      } else if (flags.size) {
        const parsed = parseWxH(flags.size);
        if (!parsed) throw new Error(`Invalid --size "${flags.size}". Expected WxH.`);
        rw = parsed.width; rh = parsed.height;
      } else if (positional.length === 1 && parseWxH(positional[0])) {
        const parsed = parseWxH(positional[0]);
        rw = parsed.width; rh = parsed.height;
      } else if (positional.length >= 2) {
        rw = Math.floor(parseNum(positional[0], 'width'));
        rh = Math.floor(parseNum(positional[1], 'height'));
      } else {
        throw new Error('Usage: paint_cli resize <W H | WxH | --preset P> [--bg 0-9]');
      }
      const bg = flags.bg !== undefined ? Schemas.normalizeColorIndex(flags.bg) : store.state.bgColor;
      pushUndoSnapshot(activeFile, store);
      const res = store.resizeCanvas(rw, rh, bg);
      PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', command: 'resize', width: res.width, height: res.height, records: res.height, bgColor: res.bgColor }, null, 2));
      } else {
        printFeedback(true, `Resized canvas -> ${res.width}x${res.height} (${res.height} Y-records)`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'get-pixel') {
      if (positional.length < 2) throw new Error('Usage: paint_cli get-pixel <x> <y>');
      const x = Math.round(parseNum(positional[0], 'x'));
      const y = Math.round(parseNum(positional[1], 'y'));
      const val = store.getPixel(x, y);
      const entry = Schemas.getPaletteEntry(val);
      if (flags.json) {
        console.log(JSON.stringify({ x: x, y: y, color: val, name: entry.name, hex: entry.hex }, null, 2));
      } else {
        printFeedback(true, `(${x},${y}) = [${val}] ${entry.name} (${entry.hex})`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'get-row') {
      if (positional.length < 1) throw new Error('Usage: paint_cli get-row <y>');
      const y = Math.round(parseNum(positional[0], 'y'));
      const row = store.getRowRecord(y);
      if (flags.json) {
        console.log(JSON.stringify({ y: y, length: row.length, values: row }));
      } else {
        printHeader(`ROW RECORD Y=${y} (${row.length} X-cols)`);
        console.log('[' + row.join(',') + ']');
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'preview') {
      const maxW = flags['max-w'] !== undefined ? parseNum(flags['max-w'], 'max-w') : 44;
      const lines = PngCodec.renderAsciiPreview(store.state.pixels, store.state.width, store.state.height, maxW);
      if (flags.json) {
        console.log(JSON.stringify({ width: store.state.width, height: store.state.height, lines: lines }, null, 2));
      } else {
        printHeader(`ASCII PREVIEW (${store.state.width}x${store.state.height})`);
        lines.forEach(function (l) { console.log('|' + l + '|'); });
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'export-schema') {
      const outPath = positional[0];
      if (!outPath) throw new Error('Usage: paint_cli export-schema <out> [--format mfdb140|pixels]');
      const fmt = flags['pixels-only'] ? 'pixels' : String(flags.format || 'mfdb140').toLowerCase();
      if (fmt === 'pixels' || fmt === 'bejson') {
        const res = PaintCore.writePixelSchemaToFile(outPath, store);
        if (flags.json) {
          console.log(JSON.stringify({ status: 'ok', format: 'pixels', exported: res.path, bytes: res.bytes, width: res.width, height: res.height }, null, 2));
        } else {
          printFeedback(true, `Exported pixel schema: ${path.basename(res.path)} (${res.bytes} bytes)`);
        }
      } else if (fmt === 'mfdb140' || fmt === 'mfdb') {
        const written = PaintCore.writePaintStoreToFileViaCore(outPath, store);
        if (flags.json) {
          console.log(JSON.stringify({ status: 'ok', format: 'mfdb140', exported: written }, null, 2));
        } else {
          printFeedback(true, `Exported MFDB-140 schema: ${path.basename(written)}`);
        }
      } else {
        throw new Error(`Unknown --format "${fmt}". Use mfdb140 or pixels.`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'stamp-schema') {
      const srcSchema = positional[0];
      if (!srcSchema) throw new Error('Usage: paint_cli stamp-schema <in.bejson> <dx> <dy> [--transparent 0-9]');
      let dx, dy;
      if (positional.length === 2 && positional[1].includes(',')) {
        const p = parsePointPair(positional[1]);
        dx = p.x; dy = p.y;
      } else if (positional.length >= 3) {
        dx = parseNum(positional[1], 'dx');
        dy = parseNum(positional[2], 'dy');
      } else {
        throw new Error('Usage: paint_cli stamp-schema <in.bejson> <dx> <dy> [--transparent 0-9]');
      }
      const rawText = fs.readFileSync(path.resolve(srcSchema), 'utf8');
      const stampOpts = {};
      if (flags.transparent !== undefined) {
        stampOpts.transparent = Schemas.normalizeColorIndex(flags.transparent);
      }
      pushUndoSnapshot(activeFile, store);
      const res = store.stampSchemaAuto(rawText, dx, dy, stampOpts);
      PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', command: 'stamp-schema', dest: { x: dx, y: dy }, result: res }, null, 2));
      } else {
        printFeedback(true, `Stamped ${res.stampWidth}x${res.stampHeight} (${res.format}) @(${dx},${dy}) -> ${res.changedCount} px`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'export-png') {
      const outPng = positional[0];
      if (!outPng) throw new Error('Usage: paint_cli export-png <out.png> [--scale N]');
      const scale = flags.scale !== undefined ? Math.floor(parseNum(flags.scale, 'scale')) : 1;
      const res = PaintCore.exportPaintStoreToPngFile(outPng, store, scale);
      if (flags.json) {
        console.log(JSON.stringify({
          status: 'ok',
          png: res.path,
          bytes: res.bytes,
          width: store.state.width * scale,
          height: store.state.height * scale,
          scale: scale
        }, null, 2));
      } else {
        printHeader('PNG EXPORT COMPLETE');
        printFeedback(true, `PNG: ${path.basename(res.path)} (${res.bytes} bytes)`);
        console.log(`  Output : ${store.state.width * scale}x${store.state.height * scale} px (scale ${scale}x)`);
        console.log(DIVIDER_49);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'undo' || cmd === 'redo') {
      const hist = loadChamberHistory(activeFile);
      if (cmd === 'undo') {
        if (!hist.undo.length) throw new Error('Nothing to undo.');
        hist.redo.push(store.state.pixels.map(function (r) { return r.slice(); }));
        store.state.pixels = hist.undo.pop();
        store.state.height = store.state.pixels.length;
        store.state.width = store.state.pixels[0] ? store.state.pixels[0].length : store.state.width;
      } else {
        if (!hist.redo.length) throw new Error('Nothing to redo.');
        hist.undo.push(store.state.pixels.map(function (r) { return r.slice(); }));
        store.state.pixels = hist.redo.pop();
        store.state.height = store.state.pixels.length;
        store.state.width = store.state.pixels[0] ? store.state.pixels[0].length : store.state.width;
      }
      PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      saveChamberHistory(hist);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', action: cmd }, null, 2));
      } else {
        printFeedback(true, `${cmd.toUpperCase()} applied to ${path.basename(activeFile)}`);
      }
      process.exit(EXIT_OK);
    }

    // Mutating brush & tool commands
    const bOpts = buildBrushOptions(flags, chamber);
    let result = null;
    let shouldPersistCanvas = true;

    if (cmd === 'scissor' || cmd === 'scissors') {
      const pts = parseTwoPoints(positional, 'Usage: paint_cli scissor <x1> <y1> <x2> <y2> [--copy] [--to dx,dy]');
      const scissorOpts = {
        copy: Boolean(flags.copy),
        bg: flags.bg !== undefined ? Schemas.normalizeColorIndex(flags.bg) : store.state.bgColor
      };
      const destRaw = flags.to || flags.move;
      if (destRaw) {
        const destPt = parsePointPair(destRaw);
        scissorOpts.destX = destPt.x;
        scissorOpts.destY = destPt.y;
      }
      if (flags.transparent !== undefined) {
        scissorOpts.transparent = Schemas.normalizeColorIndex(flags.transparent);
      }
      if (!scissorOpts.copy || destRaw) {
        pushUndoSnapshot(activeFile, store);
      } else {
        shouldPersistCanvas = false;
      }
      result = store.scissorRegion(pts.x1, pts.y1, pts.x2, pts.y2, scissorOpts);
      saveClipboardBejson(result);

      if (shouldPersistCanvas) {
        PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      }
      if (flags.json) {
        console.log(JSON.stringify({
          status: 'ok',
          command: 'scissor',
          copyOnly: result.copyOnly,
          width: result.width,
          height: result.height,
          sourceBounds: result.sourceBounds,
          clearedCount: result.clearedCount,
          paste: result.paste
        }, null, 2));
      } else {
        const modeLabel = result.copyOnly ? 'copied' : 'cut';
        const destMsg = destRaw ? ` -> pasted @${destRaw}` : ' -> clipboard';
        printFeedback(true, `scissor ${modeLabel} ${result.width}x${result.height}${destMsg}`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'paste') {
      let dx, dy;
      if (positional.length === 1 && positional[0].includes(',')) {
        const p = parsePointPair(positional[0]);
        dx = p.x; dy = p.y;
      } else if (positional.length >= 2) {
        dx = parseNum(positional[0], 'dx');
        dy = parseNum(positional[1], 'dy');
      } else {
        throw new Error('Usage: paint_cli paste <dx> <dy> [--transparent 0-9]');
      }
      const clip = loadClipboardBejson();
      const pasteOpts = {};
      if (flags.transparent !== undefined) {
        pasteOpts.transparent = Schemas.normalizeColorIndex(flags.transparent);
      }
      pushUndoSnapshot(activeFile, store);
      result = store.pasteRegion(dx, dy, clip.pixels, pasteOpts);
      PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', command: 'paste', dest: { x: dx, y: dy }, result: result }, null, 2));
      } else {
        printFeedback(true, `pasted ${clip.width}x${clip.height} @(${dx},${dy}) -> ${result.changedCount} px`);
      }
      process.exit(EXIT_OK);
    }

    if (cmd === 'text') {
      if (positional.length < 3) {
        throw new Error('Usage: paint_cli text <x> <y> "<string>" [--color C] [--scale N] [--bg 0-9]');
      }
      const tx = parseNum(positional[0], 'x');
      const ty = parseNum(positional[1], 'y');
      const str = positional.slice(2).join(' ');
      const textOpts = {
        color: flags.color !== undefined ? Schemas.normalizeColorIndex(flags.color) : chamber.active_color,
        scale: flags.scale !== undefined ? Math.floor(parseNum(flags.scale, 'scale')) : 1,
        spacing: flags.spacing !== undefined ? Math.floor(parseNum(flags.spacing, 'spacing')) : 1
      };
      if (flags.bg !== undefined) textOpts.bg = Schemas.normalizeColorIndex(flags.bg);
      pushUndoSnapshot(activeFile, store);
      result = store.paintText(tx, ty, str, textOpts);
      PaintCore.writePaintStoreToFileViaCore(activeFile, store);
      if (flags.json) {
        console.log(JSON.stringify({ status: 'ok', command: 'text', text: str, options: textOpts, result: result }, null, 2));
      } else {
        printFeedback(true, `text "${str}" @(${tx},${ty}) s=${textOpts.scale} -> ${result.changedCount} px`);
      }
      process.exit(EXIT_OK);
    }

    pushUndoSnapshot(activeFile, store);

    if (cmd === 'dot') {
      if (positional.length < 2) throw new Error('Usage: paint_cli dot <x> <y> [brush flags]');
      result = store.paintDot(parseNum(positional[0], 'x'), parseNum(positional[1], 'y'), bOpts);
    } else if (cmd === 'line') {
      const pts = parseTwoPoints(positional, 'Usage: paint_cli line <x1> <y1> <x2> <y2> [brush flags]');
      result = store.paintLine(pts.x1, pts.y1, pts.x2, pts.y2, bOpts);
    } else if (cmd === 'stroke') {
      if (positional.length < 1) throw new Error('Usage: paint_cli stroke <x1,y1> <x2,y2> [...] [brush flags]');
      const pts = positional.map(parsePointPair);
      result = store.paintStroke(pts, bOpts);
    } else if (cmd === 'rect') {
      if (positional.length < 4) throw new Error('Usage: paint_cli rect <x> <y> <w> <h> [--fill] [--color C]');
      result = store.paintRect(
        parseNum(positional[0], 'x'), parseNum(positional[1], 'y'),
        parseNum(positional[2], 'w'), parseNum(positional[3], 'h'),
        bOpts
      );
    } else if (cmd === 'circle') {
      if (positional.length < 3) throw new Error('Usage: paint_cli circle <cx> <cy> <r> [--fill] [--color C]');
      result = store.paintCircle(
        parseNum(positional[0], 'cx'), parseNum(positional[1], 'cy'),
        parseNum(positional[2], 'r'),
        bOpts
      );
    } else if (cmd === 'bucket' || cmd === 'fill') {
      if (positional.length < 2) throw new Error('Usage: paint_cli bucket <x> <y> [--color C] [--global]');
      result = store.floodFill(
        parseNum(positional[0], 'x'),
        parseNum(positional[1], 'y'),
        bOpts.color,
        { global: Boolean(flags.global) }
      );
    } else if (cmd === 'erase') {
      const eraseOpts = Object.assign({}, bOpts, { brush: 'eraser', color: 0 });
      if (positional.length >= 4) {
        result = store.paintLine(
          parseNum(positional[0], 'x1'), parseNum(positional[1], 'y1'),
          parseNum(positional[2], 'x2'), parseNum(positional[3], 'y2'),
          eraseOpts
        );
      } else if (positional.length >= 2) {
        result = store.paintDot(parseNum(positional[0], 'x'), parseNum(positional[1], 'y'), eraseOpts);
      } else {
        throw new Error('Usage: paint_cli erase <x1> <y1> [x2 y2] [--size S]');
      }
    } else if (cmd === 'clear') {
      const clearColor = flags.color !== undefined ? Schemas.normalizeColorIndex(flags.color) : store.state.bgColor;
      result = store.clearCanvas(clearColor);
    } else {
      printFeedback(false, `Unknown command: "${cmd}". Run --help.`);
      process.exit(EXIT_SYNTAX_ERROR);
    }

    store.state.activeColor = bOpts.color;
    store.state.activeBrush = bOpts.brush;
    store.state.activeBrushSize = bOpts.size;
    PaintCore.writePaintStoreToFileViaCore(activeFile, store);

    if (flags.json) {
      console.log(JSON.stringify({
        status: 'ok',
        command: cmd,
        brush: bOpts.brush,
        color: bOpts.color,
        size: bOpts.size,
        result: result
      }, null, 2));
    } else {
      const changed = (result && result.changedCount !== undefined) ? result.changedCount : 'all';
      printFeedback(true, `${cmd} [${bOpts.brush} s=${bOpts.size} c=${bOpts.color}] -> ${changed} px`);
    }
    process.exit(EXIT_OK);
  } catch (err) {
    if (flags.json) {
      console.log(JSON.stringify({ status: 'error', error: err.message }, null, 2));
    } else {
      printFeedback(false, err.message);
    }
    process.exit(EXIT_OP_ERROR);
  }
}

main();
