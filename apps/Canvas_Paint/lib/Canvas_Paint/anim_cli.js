#!/usr/bin/env node
/**
 * Tool:           anim_cli.js
 * Family:         Canvas_Paint
 * Description:    49-column Loaded-Chamber CLI for frame-based pixel animations
 *                 backed by BEJSON 105 pixel-record frames inside MFDB-140
 *                 packages (.anim.mfdb140.bejson) on immutable CanvasCore.
 *                 Supports frame switching, copying from one frame to the next
 *                 to build off it, per-frame millisecond delays, full paint
 *                 brushes/tools, zero-dep GIF89a & PNG sequence export, and
 *                 Lib_JS/Graphics 105a timeline / SMIL SVG / Sprite Stage HTML
 *                 exports.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  4d8e2c91-5a1f-4b73-9e62-8c0a3f5d1e29
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

const fs = require('fs');
const path = require('path');

const Schemas = require('./lib_bejson_Canvas_Paint_schemas.js');
const Brushes = require('./lib_bejson_Canvas_Paint_brushes.js');
const PaintCore = require('./lib_bejson_Canvas_Paint_core.js');
const PaintValidator = require('./lib_bejson_Canvas_Paint_validator.js');
const PngCodec = require('./lib_bejson_Canvas_Paint_png.js');
const AnimCore = require('./lib_bejson_Canvas_Paint_anim.js');
const GraphicsBridge = require('./lib_bejson_Canvas_Paint_graphics_bridge.js');

const DIVIDER_49 = '=================================================';
const CHAMBER_FILE = path.join(process.cwd(), '.canvas_anim_chamber.json');
const CLIPBOARD_FILE = path.join(process.cwd(), '.canvas_anim_clipboard.bejson');

function defaultChamber() {
  return {
    loaded_file: null,
    active_color: 1,
    active_brush: 'round',
    active_brush_size: 3,
    default_delay_ms: AnimCore.DEFAULT_DELAY_MS
  };
}

function readChamber() {
  if (!fs.existsSync(CHAMBER_FILE)) return defaultChamber();
  try {
    return Object.assign(defaultChamber(), JSON.parse(fs.readFileSync(CHAMBER_FILE, 'utf8')));
  } catch (_) {
    return defaultChamber();
  }
}

function atomicWriteText(dest, text) {
  const rnd = Math.random().toString(16).slice(2, 10);
  const tmp = `${dest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
  try {
    fs.writeFileSync(tmp, text, 'utf8');
    fs.renameSync(tmp, dest);
  } catch (err) {
    if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
    throw err;
  }
}

function requireFiniteNum(raw, label) {
  const n = Number(raw);
  if (raw === undefined || raw === null || raw === '' || !Number.isFinite(n)) {
    throw new Error(`Invalid numeric value for ${label}: "${raw}".`);
  }
  return n;
}

function writeChamber(ch) {
  atomicWriteText(CHAMBER_FILE, JSON.stringify(ch, null, 2) + '\n');
}

function saveClipboard(clipPixels) {
  const w = clipPixels[0] ? clipPixels[0].length : 0;
  const fields = Schemas.buildPixelFields(w).map(function (f, i) {
    return { name: f.name, type: f.type, field_uuid: 'c1050002-1050-4000-8000-' + (i + 1).toString(16).padStart(12, '0') };
  });
  const vals = clipPixels.map(function (row, y) {
    return ['c1050002-1051-4000-8000-' + (y + 1).toString(16).padStart(12, '0')].concat(row);
  });
  const doc = {
    Format: 'BEJSON',
    Format_Version: '105',
    Format_Creator: Schemas.FORMAT_CREATOR,
    Records_Type: ['paint_pixels'],
    Fields: fields,
    Values: vals
  };
  const tmp = `${CLIPBOARD_FILE}.tmp.${process.pid}.${Date.now()}`;
  try {
    fs.writeFileSync(tmp, PaintCore.serializePixelEntityDoc(doc), 'utf8');
    fs.renameSync(tmp, CLIPBOARD_FILE);
  } catch (err) {
    if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
    throw err;
  }
}

function loadClipboard() {
  if (!fs.existsSync(CLIPBOARD_FILE)) {
    throw new Error('Clipboard is empty. Run "scissor x1 y1 x2 y2" first.');
  }
  const doc = JSON.parse(fs.readFileSync(CLIPBOARD_FILE, 'utf8'));
  const check = PaintValidator.validatePixelEntityDoc(doc);
  if (!check.valid) {
    throw new Error('Clipboard schema invalid: ' + check.errors.join(' | '));
  }
  return doc.Values.map(function (r) { return r.slice(1); });
}

const VALUE_FLAGS = new Set([
  'preset', 'width', 'height', 'bg', 'delay', 'loop', 'name', 'at', 'copy-from',
  'frame', 'color', 'brush', 'size', 'seed', 'dash', 'density', 'to', 'transparent',
  'scale', 'spacing', 'mode', 'png-dir', 'prefix', 'file'
]);

function parseArgs(argv) {
  const positional = [];
  const flags = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const tok = argv[i];
    if (tok.startsWith('--')) {
      const eq = tok.indexOf('=');
      if (eq !== -1) {
        flags[tok.slice(2, eq)] = tok.slice(eq + 1);
      } else {
        const key = tok.slice(2);
        const next = argv[i + 1];
        if (VALUE_FLAGS.has(key)) {
          if (next === undefined || next.startsWith('--')) {
            throw new Error(`Flag --${key} requires a value.`);
          }
          flags[key] = next;
          i++;
        } else if (next !== undefined && !next.startsWith('--') && key === 'copy' && /^\d+$/.test(next)) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else {
      positional.push(tok);
    }
  }
  return { positional: positional, flags: flags };
}

function resolveTargetFile(flags, chamber) {
  const f = flags.file || chamber.loaded_file;
  if (!f) {
    throw new Error('No animation loaded. Run "anim_cli.js new <file>" or "anim_cli.js open <file>".');
  }
  return path.resolve(f);
}

function loadActiveStore(flags, chamber) {
  const filePath = resolveTargetFile(flags, chamber);
  const loaded = AnimCore.loadAnimStoreFromFileViaCore(filePath);
  const store = loaded.store;
  // Sync chamber brush/color preferences into store
  store.state.activeColor = Schemas.normalizeColorIndex(chamber.active_color, store.state.activeColor);
  store.state.activeBrush = Schemas.normalizeBrushType(chamber.active_brush, store.state.activeBrush);
  store.state.activeBrushSize = Math.max(1, Math.floor(Number(chamber.active_brush_size || store.state.activeBrushSize)));
  if (flags.frame !== undefined) {
    store.selectFrame(Number(flags.frame));
  }
  return { filePath: filePath, store: store };
}

function saveStore(filePath, store) {
  AnimCore.writeAnimStoreToFileViaCore(filePath, store);
}

function resolveColorArg(raw, fallback) {
  if (raw === undefined || raw === null || raw === '') return fallback;
  if (typeof raw === 'boolean') throw new Error('Color flag requires a palette index (0-9), name, or #hex.');
  return Schemas.normalizeColorIndex(raw, undefined);
}

function resolveDimensions(flags, defW, defH) {
  if (flags.preset) {
    const p = Schemas.getCanvasSizePreset(flags.preset);
    if (!p) throw new Error(`Unknown canvas preset "${flags.preset}". Run "presets" to list valid names.`);
    return { width: p.width, height: p.height, preset: p.id };
  }
  const w = flags.width !== undefined ? Math.floor(Number(flags.width)) : defW;
  const h = flags.height !== undefined ? Math.floor(Number(flags.height)) : defH;
  if (!Number.isInteger(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION ||
      !Number.isInteger(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
    throw new Error(`Invalid dimensions ${w}x${h} (must be ${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}).`);
  }
  return { width: w, height: h, preset: null };
}

function countNonBgPixels(pixels, bgColor) {
  let n = 0;
  for (let y = 0; y < pixels.length; y++) {
    const row = pixels[y];
    for (let x = 0; x < row.length; x++) {
      if (row[x] !== bgColor) n++;
    }
  }
  return n;
}

function printBanner(title) {
  console.log(DIVIDER_49);
  console.log(`CANVAS_PAINT ANIM CLI // ${title}`);
  console.log(DIVIDER_49);
}

function printHelp() {
  printBanner('HELP');
  console.log([
    'FILE & CANVAS:',
    '  new <file> [--preset P|--width W --height H]',
    '             [--bg 0-9] [--delay MS] [--loop N]',
    '  open <file>                  Load animation',
    '  status                       Show chamber/anim',
    '  resize [--preset P|--width W --height H]',
    '  presets | palette | brushes  Reference tables',
    '',
    'FRAMES & TIMELINE:',
    '  frames | timeline            List all frames',
    '  frame <idx>                  Switch to frame',
    '  next | prev                  Step frame',
    '  copy-next [--delay MS]       Dup current->next',
    '  add-frame [--copy [N]|--blank] [--delay MS]',
    '            [--name S] [--at N]',
    '  copy-frame <src> <dst>       Copy pixels',
    '  del-frame [idx]              Delete frame',
    '  move-frame <from> <to>       Reorder frame',
    '  delay <ms> [--frame N|--all] Set frame delay',
    '  loop <count>                 0=infinite, 1..N',
    '',
    'CHAMBER & PAINT (ON ACTIVE FRAME):',
    '  color <0-9|name|#hex>        Set active color',
    '  brush <type> | size <1-64>   Set brush / size',
    '  dot <x> <y>                  Paint dot',
    '  line <x0> <y0> <x1> <y1> [--dash N]',
    '  stroke <x,y;x,y;...>',
    '  rect <x> <y> <w> <h> [--fill]',
    '  circle <cx> <cy> <r> [--fill]',
    '  bucket <x> <y> [--color C] [--global]',
    '  scissor <x1> <y1> <x2> <y2> [--copy]',
    '          [--to dx,dy] [--transparent C]',
    '  paste <dx> <dy> [--transparent C]',
    '  text <x> <y> "<msg>" [--scale S] [--bg C]',
    '  pick <x> <y> | get <x> <y> | row <y>',
    '  clear [--color C]',
    '  preview [--frame N] [--onion]',
    '',
    'SCHEMA & GRAPHICS EXPORTS:',
    '  import-frame <schema> [--delay MS] [--name S]',
    '  stamp-schema <schema> <dx> <dy>',
    '  export-frame-schema <out.bejson> [--frame N]',
    '  export-gif <out.gif> [--scale S]',
    '  export-pngs <outDir> [--scale S]',
    '  export-graphics <out.105a.bejson>',
    '                  [--mode timeline|frames]',
    '                  [--png-dir <dir>] [--scale S]',
    '  export-svg <out.svg>         SMIL Animated SVG',
    '  export-stage <out.html>      Onion-skin player',
    '  validate [file]',
    DIVIDER_49
  ].join('\n'));
}

function renderAsciiWithOnion(store, frameIdx, onion) {
  const st = store.state;
  const fIdx = frameIdx !== undefined ? frameIdx : st.activeFrameIndex;
  const cur = st.frames[fIdx].pixels;
  if (!onion || st.frames.length <= 1) {
    return PngCodec.renderAsciiPreview(cur, st.width, st.height);
  }
  const prev = st.frames[(fIdx - 1 + st.frames.length) % st.frames.length].pixels;
  const maxCols = 49;
  const maxRows = 32;
  const stepX = Math.max(1, Math.ceil(st.width / maxCols));
  const stepY = Math.max(1, Math.ceil(st.height / maxRows));
  const ramp = ['.', '#', '@', '1', '2', '3', '4', '5', '6', '7'];
  const lines = [];
  for (let y = 0; y < st.height; y += stepY) {
    let line = '';
    for (let x = 0; x < st.width; x += stepX) {
      const c = cur[y][x];
      const p = prev[y][x];
      if (c !== st.bgColor) {
        line += ramp[c] || '?';
      } else if (p !== st.bgColor) {
        line += '~'; // onion ghost from previous frame
      } else {
        line += '.';
      }
    }
    lines.push(line);
  }
  return lines.join('\n');
}

function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === '--help' || argv[0] === '-h' || argv[0] === 'help') {
    printHelp();
    return;
  }

  const cmd = argv[0].toLowerCase();
  const parsed = parseArgs(argv.slice(1));
  const pos = parsed.positional;
  const flags = parsed.flags;
  const chamber = readChamber();

  switch (cmd) {
    case 'presets': {
      printBanner('CANVAS PRESETS');
      Schemas.CANVAS_SIZE_PRESETS.forEach(function (p) {
        console.log(`  ${p.id.padEnd(11)} ${String(p.width).padStart(4)}x${String(p.height).padEnd(4)}  ${p.label}`);
      });
      console.log(DIVIDER_49);
      return;
    }

    case 'palette': {
      printBanner('PALETTE (0-9)');
      Schemas.PAINT_PALETTE.forEach(function (p) {
        console.log(`  [${p.index}] ${p.hex}  ${p.name}`);
      });
      console.log(DIVIDER_49);
      return;
    }

    case 'brushes': {
      printBanner('BRUSHES');
      console.log('  ' + Schemas.BRUSH_TYPES.join(', '));
      console.log(DIVIDER_49);
      return;
    }

    case 'new': {
      const target = pos[0] || 'untitled.anim.mfdb140.bejson';
      const resolved = path.resolve(target);
      const dims = resolveDimensions(flags, Schemas.DEFAULT_WIDTH, Schemas.DEFAULT_HEIGHT);
      const bg = flags.bg !== undefined ? resolveColorArg(flags.bg, 0) : 0;
      const delayMs = flags.delay !== undefined ? Number(flags.delay) : AnimCore.DEFAULT_DELAY_MS;
      const loopCount = flags.loop !== undefined ? Number(flags.loop) : 0;
      const dbName = path.basename(resolved).replace(/\.anim\.mfdb140\.bejson$|\.mfdb140\.bejson$|\.bejson$/i, '');

      const store = AnimCore.createAnimStore({
        name: dbName,
        width: dims.width,
        height: dims.height,
        bgColor: bg,
        delayMs: delayMs,
        loopCount: loopCount,
        activeColor: chamber.active_color,
        activeBrush: chamber.active_brush,
        activeBrushSize: chamber.active_brush_size
      });
      saveStore(resolved, store);
      chamber.loaded_file = resolved;
      chamber.default_delay_ms = store.state.defaultDelayMs;
      writeChamber(chamber);

      printBanner('NEW ANIMATION');
      console.log(`File:   ${resolved}`);
      console.log(`Size:   ${dims.width}x${dims.height}${dims.preset ? ' (' + dims.preset + ')' : ''}`);
      console.log(`Frames: 1 (active: #0, delay: ${store.state.defaultDelayMs}ms, loop: ${store.state.loopCount})`);
      console.log(DIVIDER_49);
      return;
    }

    case 'open':
    case 'load': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js open <file.anim.mfdb140.bejson>');
      const resolved = path.resolve(pos[0]);
      const loaded = AnimCore.loadAnimStoreFromFileViaCore(resolved);
      const st = loaded.store.state;
      chamber.loaded_file = resolved;
      chamber.active_color = st.activeColor;
      chamber.active_brush = st.activeBrush;
      chamber.active_brush_size = st.activeBrushSize;
      chamber.default_delay_ms = st.defaultDelayMs;
      writeChamber(chamber);

      printBanner('LOADED ANIMATION');
      console.log(`File:   ${resolved}`);
      console.log(`Size:   ${st.width}x${st.height} · ${st.frames.length} frames`);
      console.log(`Active: Frame #${st.activeFrameIndex} (${st.frames[st.activeFrameIndex].delayMs}ms)`);
      console.log(DIVIDER_49);
      return;
    }

    case 'status':
    case 'info': {
      printBanner('CHAMBER STATUS');
      console.log(`File:   ${chamber.loaded_file || '(none)'}`);
      const cEntry = Schemas.PAINT_PALETTE[chamber.active_color];
      console.log(`Color:  [${chamber.active_color}] ${cEntry.name} (${cEntry.hex})`);
      console.log(`Brush:  ${chamber.active_brush} (size ${chamber.active_brush_size})`);
      if (chamber.loaded_file && fs.existsSync(chamber.loaded_file)) {
        const { store } = loadActiveStore(flags, chamber);
        const st = store.state;
        const totalMs = st.frames.reduce(function (a, f) { return a + f.delayMs; }, 0);
        console.log(`Canvas: ${st.width}x${st.height} (bg: ${st.bgColor})`);
        console.log(`Frames: ${st.frames.length} · Active: #${st.activeFrameIndex} (${st.frames[st.activeFrameIndex].name})`);
        console.log(`Timing: ${totalMs}ms total · Loop: ${st.loopCount === 0 ? 'infinite' : st.loopCount}`);
      }
      console.log(DIVIDER_49);
      return;
    }

    case 'color': {
      if (pos[0] === undefined) throw new Error('Usage: anim_cli.js color <0..9|name|#hex>');
      const c = resolveColorArg(pos[0], undefined);
      chamber.active_color = c;
      writeChamber(chamber);
      if (chamber.loaded_file && fs.existsSync(chamber.loaded_file)) {
        const { filePath, store } = loadActiveStore(flags, chamber);
        store.state.activeColor = c;
        saveStore(filePath, store);
      }
      const p = Schemas.PAINT_PALETTE[c];
      console.log(`Color chamber -> [${c}] ${p.name} (${p.hex})`);
      return;
    }

    case 'brush': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js brush <pixel|round|square|spray|calligraphy|eraser>');
      const b = Schemas.normalizeBrushType(pos[0], null);
      if (!b || !Schemas.BRUSH_TYPES.includes(pos[0].toLowerCase())) {
        throw new Error(`Unknown brush "${pos[0]}". Valid: ${Schemas.BRUSH_TYPES.join(', ')}`);
      }
      chamber.active_brush = b;
      writeChamber(chamber);
      if (chamber.loaded_file && fs.existsSync(chamber.loaded_file)) {
        const { filePath, store } = loadActiveStore(flags, chamber);
        store.state.activeBrush = b;
        saveStore(filePath, store);
      }
      console.log(`Brush chamber -> ${b}`);
      return;
    }

    case 'size': {
      const sz = Math.floor(Number(pos[0]));
      if (!Number.isInteger(sz) || sz < 1 || sz > 64) {
        throw new Error('Brush size must be integer 1..64.');
      }
      chamber.active_brush_size = sz;
      writeChamber(chamber);
      if (chamber.loaded_file && fs.existsSync(chamber.loaded_file)) {
        const { filePath, store } = loadActiveStore(flags, chamber);
        store.state.activeBrushSize = sz;
        saveStore(filePath, store);
      }
      console.log(`Brush size -> ${sz}`);
      return;
    }

    case 'frames':
    case 'timeline': {
      const { store } = loadActiveStore(flags, chamber);
      const st = store.state;
      printBanner(`TIMELINE (${st.frames.length} FRAMES)`);
      let cursorMs = 0;
      st.frames.forEach(function (fr, idx) {
        const mark = (idx === st.activeFrameIndex) ? '*' : ' ';
        const painted = countNonBgPixels(fr.pixels, st.bgColor);
        console.log(`${mark} [${String(idx).padStart(2)}] ${fr.name.padEnd(14)} ${String(fr.delayMs).padStart(5)}ms  @${String(cursorMs).padStart(6)}ms  px:${painted}`);
        cursorMs += fr.delayMs;
      });
      console.log(DIVIDER_49);
      console.log(`Total: ${cursorMs}ms · Loop: ${st.loopCount === 0 ? 'infinite' : st.loopCount}`);
      return;
    }

    case 'frame':
    case 'select-frame': {
      if (pos[0] === undefined) throw new Error('Usage: anim_cli.js frame <index>');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const idx = store.selectFrame(Number(pos[0]));
      saveStore(filePath, store);
      console.log(`Active frame -> #${idx} (${store.state.frames[idx].name}, ${store.state.frames[idx].delayMs}ms)`);
      return;
    }

    case 'next': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const idx = store.nextFrame();
      saveStore(filePath, store);
      console.log(`Active frame -> #${idx} (${store.state.frames[idx].name}, ${store.state.frames[idx].delayMs}ms)`);
      return;
    }

    case 'prev': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const idx = store.prevFrame();
      saveStore(filePath, store);
      console.log(`Active frame -> #${idx} (${store.state.frames[idx].name}, ${store.state.frames[idx].delayMs}ms)`);
      return;
    }

    case 'copy-next':
    case 'dup': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const res = store.duplicateFrame(store.state.activeFrameIndex, {
        delayMs: flags.delay !== undefined ? Number(flags.delay) : undefined,
        name: flags.name
      });
      saveStore(filePath, store);
      console.log(`Copied frame #${res.copiedFrom} -> new active frame #${res.index} (${res.frame.delayMs}ms). Ready to paint.`);
      return;
    }

    case 'add-frame': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      let copyFrom = false;
      if (flags['copy-from'] !== undefined) {
        copyFrom = Number(flags['copy-from']);
      } else if (flags.copy !== undefined) {
        copyFrom = (flags.copy === true) ? 'current' : Number(flags.copy);
      } else if (!flags.blank) {
        copyFrom = false;
      }
      const res = store.addFrame({
        copyFrom: copyFrom,
        delayMs: flags.delay !== undefined ? Number(flags.delay) : undefined,
        name: flags.name,
        insertAt: flags.at !== undefined ? Number(flags.at) : undefined,
        bgColor: flags.bg !== undefined ? resolveColorArg(flags.bg, store.state.bgColor) : undefined
      });
      saveStore(filePath, store);
      const srcNote = res.copiedFrom !== null ? `copied from #${res.copiedFrom}` : 'blank';
      console.log(`Added frame #${res.index} (${srcNote}, ${res.frame.delayMs}ms) -> now active.`);
      return;
    }

    case 'copy-frame': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js copy-frame <srcIdx> <dstIdx>');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const res = store.copyFramePixels(Number(pos[0]), Number(pos[1]));
      saveStore(filePath, store);
      console.log(`Copied pixels: frame #${res.from} -> frame #${res.to}`);
      return;
    }

    case 'del-frame': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const idx = pos[0] !== undefined ? Number(pos[0]) : undefined;
      const res = store.deleteFrame(idx);
      saveStore(filePath, store);
      console.log(`Deleted frame #${res.deleted}. Active -> #${res.activeFrameIndex} (${res.remaining} remaining).`);
      return;
    }

    case 'move-frame': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js move-frame <fromIdx> <toIdx>');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const res = store.moveFrame(Number(pos[0]), Number(pos[1]));
      saveStore(filePath, store);
      console.log(`Moved frame #${res.from} -> #${res.to} (now active).`);
      return;
    }

    case 'delay': {
      if (pos[0] === undefined) throw new Error('Usage: anim_cli.js delay <ms> [--frame N | --all]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const ms = Number(pos[0]);
      if (flags.all) {
        const res = store.setAllDelays(ms);
        saveStore(filePath, store);
        console.log(`All ${res.framesUpdated} frames delay -> ${res.delayMs}ms`);
      } else {
        const targetIdx = flags.frame !== undefined ? Number(flags.frame) : store.state.activeFrameIndex;
        const res = store.setFrameDelay(targetIdx, ms);
        saveStore(filePath, store);
        console.log(`Frame #${res.index} delay -> ${res.delayMs}ms`);
      }
      return;
    }

    case 'loop': {
      if (pos[0] === undefined) throw new Error('Usage: anim_cli.js loop <0|N>');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const v = store.setLoopCount(Number(pos[0]));
      saveStore(filePath, store);
      console.log(`Loop count -> ${v === 0 ? '0 (infinite)' : v}`);
      return;
    }

    case 'resize': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const dims = resolveDimensions(flags, store.state.width, store.state.height);
      const bg = flags.bg !== undefined ? resolveColorArg(flags.bg, store.state.bgColor) : store.state.bgColor;
      const res = store.resizeAllFrames(dims.width, dims.height, bg);
      saveStore(filePath, store);
      console.log(`Resized all ${res.framesResized} frames -> ${res.width}x${res.height}`);
      return;
    }

    case 'dot': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js dot <x> <y> [--color C] [--brush B] [--size S]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const opts = {
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        brush: flags.brush,
        size: flags.size !== undefined ? Number(flags.size) : undefined,
        seed: flags.seed !== undefined ? Number(flags.seed) : undefined
      };
      const res = store.paintDot(Number(pos[0]), Number(pos[1]), opts);
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} dot (${pos[0]},${pos[1]}): ${res.changedCount} px changed.`);
      return;
    }

    case 'line': {
      if (pos.length < 4) throw new Error('Usage: anim_cli.js line <x0> <y0> <x1> <y1> [--color C] [--brush B] [--size S] [--dash N]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const opts = {
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        brush: flags.brush,
        size: flags.size !== undefined ? Number(flags.size) : undefined,
        dash: flags.dash !== undefined ? Number(flags.dash) : 0
      };
      const res = store.paintLine(Number(pos[0]), Number(pos[1]), Number(pos[2]), Number(pos[3]), opts);
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} line (${pos[0]},${pos[1]})->(${pos[2]},${pos[3]}): ${res.changedCount} px changed.`);
      return;
    }

    case 'stroke': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js stroke "x1,y1;x2,y2;..."');
      const pts = pos[0].split(';').map(function (pair, idx) {
        const parts = pair.split(',');
        if (parts.length !== 2) throw new Error(`Malformed stroke point #${idx}: "${pair}". Use x,y.`);
        return { x: requireFiniteNum(parts[0], 'stroke.x'), y: requireFiniteNum(parts[1], 'stroke.y') };
      });
      const { filePath, store } = loadActiveStore(flags, chamber);
      const opts = {
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        brush: flags.brush,
        size: flags.size !== undefined ? Number(flags.size) : undefined
      };
      const res = store.paintStroke(pts, opts);
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} stroke (${pts.length} pts): ${res.changedCount} px changed.`);
      return;
    }

    case 'rect': {
      if (pos.length < 4) throw new Error('Usage: anim_cli.js rect <x> <y> <w> <h> [--fill] [--color C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const opts = {
        fill: Boolean(flags.fill),
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        brush: flags.brush,
        size: flags.size !== undefined ? Number(flags.size) : undefined
      };
      const res = store.paintRect(Number(pos[0]), Number(pos[1]), Number(pos[2]), Number(pos[3]), opts);
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} rect (${pos[0]},${pos[1]} ${pos[2]}x${pos[3]}): ${res.changedCount} px changed.`);
      return;
    }

    case 'circle': {
      if (pos.length < 3) throw new Error('Usage: anim_cli.js circle <cx> <cy> <r> [--fill] [--color C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const opts = {
        fill: Boolean(flags.fill),
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        brush: flags.brush,
        size: flags.size !== undefined ? Number(flags.size) : undefined
      };
      const res = store.paintCircle(Number(pos[0]), Number(pos[1]), Number(pos[2]), opts);
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} circle (${pos[0]},${pos[1]} r=${pos[2]}): ${res.changedCount} px changed.`);
      return;
    }

    case 'bucket':
    case 'fill': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js bucket <x> <y> [--color C] [--global]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const c = flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined;
      const res = store.bucketFill(Number(pos[0]), Number(pos[1]), c, { global: Boolean(flags.global) });
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} bucket (${pos[0]},${pos[1]}): ${res.changedCount} px filled.`);
      return;
    }

    case 'scissor': {
      if (pos.length < 4) throw new Error('Usage: anim_cli.js scissor <x1> <y1> <x2> <y2> [--copy] [--to dx,dy] [--transparent C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      let destX, destY;
      if (flags.to) {
        const parts = String(flags.to).split(',');
        destX = Number(parts[0]);
        destY = Number(parts[1]);
      }
      const transparent = flags.transparent !== undefined ? resolveColorArg(flags.transparent, undefined) : undefined;
      const res = store.scissorRegion(Number(pos[0]), Number(pos[1]), Number(pos[2]), Number(pos[3]), {
        copy: Boolean(flags.copy),
        destX: destX,
        destY: destY,
        transparent: transparent
      });
      saveClipboard(res.pixels);
      saveStore(filePath, store);
      const mode = flags.copy ? 'copied' : 'cut';
      console.log(`Frame #${store.state.activeFrameIndex} scissor ${mode} ${res.width}x${res.height} -> clipboard${res.paste ? ' & pasted' : ''}.`);
      return;
    }

    case 'paste': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js paste <dx> <dy> [--transparent C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const clip = loadClipboard();
      const transparent = flags.transparent !== undefined ? resolveColorArg(flags.transparent, undefined) : undefined;
      const res = store.pasteRegion(Number(pos[0]), Number(pos[1]), clip, { transparent: transparent });
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} pasted at (${pos[0]},${pos[1]}): ${res.changedCount} px changed.`);
      return;
    }

    case 'text': {
      if (pos.length < 3) throw new Error('Usage: anim_cli.js text <x> <y> "<message>" [--scale S] [--spacing P] [--bg C] [--color C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const res = store.paintText(Number(pos[0]), Number(pos[1]), pos[2], {
        color: flags.color !== undefined ? resolveColorArg(flags.color, undefined) : undefined,
        scale: flags.scale !== undefined ? Number(flags.scale) : 1,
        spacing: flags.spacing !== undefined ? Number(flags.spacing) : 1,
        bg: flags.bg !== undefined ? resolveColorArg(flags.bg, undefined) : undefined
      });
      saveStore(filePath, store);
      console.log(`Frame #${store.state.activeFrameIndex} text "${pos[2]}": ${res.changedCount} px changed.`);
      return;
    }

    case 'pick': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js pick <x> <y>');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const c = store.getPixel(Number(pos[0]), Number(pos[1]));
      chamber.active_color = c;
      writeChamber(chamber);
      store.state.activeColor = c;
      saveStore(filePath, store);
      const p = Schemas.PAINT_PALETTE[c];
      console.log(`Picked (${pos[0]},${pos[1]}) on frame #${store.state.activeFrameIndex} -> [${c}] ${p.name} (${p.hex})`);
      return;
    }

    case 'get': {
      if (pos.length < 2) throw new Error('Usage: anim_cli.js get <x> <y> [--frame N]');
      const { store } = loadActiveStore(flags, chamber);
      const c = store.getPixel(Number(pos[0]), Number(pos[1]));
      const p = Schemas.PAINT_PALETTE[c];
      console.log(`Frame #${store.state.activeFrameIndex} (${pos[0]},${pos[1]}) = [${c}] ${p.name} (${p.hex})`);
      return;
    }

    case 'row': {
      if (pos[0] === undefined) throw new Error('Usage: anim_cli.js row <y> [--frame N]');
      const { store } = loadActiveStore(flags, chamber);
      const r = store.getRowRecord(Number(pos[0]));
      console.log(JSON.stringify(r));
      return;
    }

    case 'clear': {
      const { filePath, store } = loadActiveStore(flags, chamber);
      const c = flags.color !== undefined ? resolveColorArg(flags.color, store.state.bgColor) : store.state.bgColor;
      const res = store.clearActiveFrame(c);
      saveStore(filePath, store);
      console.log(`Cleared frame #${res.frame} to color [${res.color}].`);
      return;
    }

    case 'preview': {
      const { store } = loadActiveStore(flags, chamber);
      const fIdx = store.state.activeFrameIndex;
      printBanner(`PREVIEW F#${fIdx} (${store.state.frames[fIdx].delayMs}ms)${flags.onion ? ' +ONION' : ''}`);
      console.log(renderAsciiWithOnion(store, fIdx, Boolean(flags.onion)));
      console.log(DIVIDER_49);
      return;
    }

    case 'import-frame': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js import-frame <schema.bejson|.mfdb140.bejson> [--delay MS] [--name S]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const raw = fs.readFileSync(path.resolve(pos[0]), 'utf8');
      const res = store.importFrameFromSchema(raw, {
        delayMs: flags.delay !== undefined ? Number(flags.delay) : undefined,
        name: flags.name,
        insertAt: flags.at !== undefined ? Number(flags.at) : undefined
      });
      saveStore(filePath, store);
      console.log(`Imported ${res.format} -> active frame #${res.index} (${res.delayMs}ms).`);
      return;
    }

    case 'stamp-schema': {
      if (pos.length < 3) throw new Error('Usage: anim_cli.js stamp-schema <schema> <dx> <dy> [--transparent C]');
      const { filePath, store } = loadActiveStore(flags, chamber);
      const raw = fs.readFileSync(path.resolve(pos[0]), 'utf8');
      const transparent = flags.transparent !== undefined ? resolveColorArg(flags.transparent, undefined) : undefined;
      const res = store.stampSchemaAuto(raw, Number(pos[1]), Number(pos[2]), { transparent: transparent });
      saveStore(filePath, store);
      console.log(`Stamped ${res.stampWidth}x${res.stampHeight} (${res.format}) onto frame #${store.state.activeFrameIndex}: ${res.changedCount} px changed.`);
      return;
    }

    case 'export-frame-schema': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-frame-schema <out.bejson> [--frame N]');
      const { store } = loadActiveStore(flags, chamber);
      const doc = store.buildFramePixelDoc(store.state.activeFrameIndex, { standalone: true });
      const resolvedOut = path.resolve(pos[0]);
      const dir = path.dirname(resolvedOut);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      atomicWriteText(resolvedOut, PaintCore.serializePixelEntityDoc(doc));
      console.log(`Exported frame #${store.state.activeFrameIndex} pixel schema -> ${resolvedOut}`);
      return;
    }

    case 'export-gif': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-gif <out.gif> [--scale S]');
      const { store } = loadActiveStore(flags, chamber);
      const sc = flags.scale !== undefined ? Number(flags.scale) : 1;
      const res = AnimCore.exportAnimToGifFile(pos[0], store, sc);
      console.log(`Exported GIF89a (${res.frames} frames, ${res.bytes} bytes) -> ${res.path}`);
      return;
    }

    case 'export-pngs': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-pngs <outDir> [--scale S]');
      const { store } = loadActiveStore(flags, chamber);
      const sc = flags.scale !== undefined ? Number(flags.scale) : 1;
      const exported = AnimCore.exportAnimFramesToPngDir(pos[0], store, sc);
      console.log(`Exported ${exported.length} PNG frames -> ${path.resolve(pos[0])}`);
      return;
    }

    case 'export-graphics': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-graphics <out.105a.bejson> [--mode timeline|frames] [--png-dir <dir>] [--scale S]');
      const { store } = loadActiveStore(flags, chamber);
      const mode = String(flags.mode || 'timeline').toLowerCase();
      let isRendered = false;
      const outPrefix = flags.prefix || 'frame_';
      if (flags['png-dir']) {
        const sc = flags.scale !== undefined ? Number(flags.scale) : 1;
        AnimCore.exportAnimFramesToPngDir(flags['png-dir'], store, sc, { prefix: outPrefix, padDigits: 4 });
        isRendered = true;
      }
      const opts = {
        outputPrefix: outPrefix,
        isRendered: isRendered,
        includeSvg: !flags['no-svg']
      };
      const res = (mode === 'frames')
        ? GraphicsBridge.exportGraphicsRowFrames105aFile(pos[0], store, opts)
        : GraphicsBridge.exportGraphicsTimeline105aFile(pos[0], store, opts);
      console.log(`Exported Lib_JS/Graphics 105a (${res.recordsType}, ${res.totalFrames} frames, ${res.bytes} bytes) -> ${res.path}`);
      return;
    }

    case 'export-svg': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-svg <out.svg>');
      const { store } = loadActiveStore(flags, chamber);
      const res = GraphicsBridge.exportAnimatedSmilSvgFile(pos[0], store);
      console.log(`Exported SMIL Animated SVG (${res.frames} frames, ${res.bytes} bytes) -> ${res.path}`);
      return;
    }

    case 'export-stage': {
      if (!pos[0]) throw new Error('Usage: anim_cli.js export-stage <out.html>');
      const { store } = loadActiveStore(flags, chamber);
      const res = GraphicsBridge.exportSpriteStageHtmlFile(pos[0], store);
      console.log(`Exported Sprite Animation Stage HTML (${res.frames} frames, ${res.bytes} bytes) -> ${res.path}`);
      return;
    }

    case 'validate': {
      const target = pos[0] ? path.resolve(pos[0]) : resolveTargetFile(flags, chamber);
      const raw = JSON.parse(fs.readFileSync(target, 'utf8'));
      const res = AnimCore.validateAnimPackage(raw);
      printBanner('VALIDATION');
      console.log(`File:   ${target}`);
      console.log(`Status: ${res.valid ? 'PASS' : 'FAIL'}`);
      if (res.errors.length) {
        res.errors.forEach(function (e) { console.log(`  [ERR] ${e}`); });
      }
      console.log(DIVIDER_49);
      if (!res.valid) process.exitCode = 1;
      return;
    }

    default:
      throw new Error(`Unknown command "${cmd}". Run "anim_cli.js help" for commands.`);
  }
}

try {
  main();
} catch (err) {
  console.error(`[ERROR] ${err.message}`);
  process.exit(1);
}
