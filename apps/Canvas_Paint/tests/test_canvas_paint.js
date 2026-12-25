#!/usr/bin/env node
/**
 * Test Suite:     test_canvas_paint.js
 * Family:         Canvas_Paint
 * Description:    End-to-end verification of Canvas_Paint schemas, 0-9 palette,
 *                 all brushes, line tool (solid & dashed), paint bucket (4-connected
 *                 & global), scissor tool (cut/copy/move/paste), 5x7 text tool,
 *                 MFDB-140 round-trip (including 1024x1024), PNG export, and CLI.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const Paint = require('../lib/Canvas_Paint/index.js');
const { Schemas, Validator, Core: PaintCore } = Paint;
const CLI_PATH = path.resolve(__dirname, '../lib/Canvas_Paint/paint_cli.js');

console.log('--- Starting Canvas_Paint Unit & CLI Test Suite ---');

// 1. Palette contract
assert.strictEqual(Schemas.PAINT_PALETTE.length, 10, 'Palette must have 10 integers 0..9');
assert.strictEqual(Schemas.getPaletteEntry(0).hex, '#FFFFFF');
assert.strictEqual(Schemas.getPaletteEntry(1).hex, '#DE2626');
assert.strictEqual(Schemas.getPaletteEntry(2).hex, '#000000');
for (let c = 3; c <= 9; c++) {
  const e = Schemas.getPaletteEntry(c);
  assert.ok(e && e.rgb[0] === e.rgb[1] && e.rgb[1] === e.rgb[2], `Color ${c} must be neutral gray`);
}
assert.throws(() => Schemas.normalizeColorIndex(-1));
assert.throws(() => Schemas.normalizeColorIndex(10));
console.log('✓ Palette 0-9 contract passed.');

// 2. Brushes, dashed line, paint bucket (flood + global), scissor, text
const store = PaintCore.createPaintStore({ name: 'unit_art', width: 48, height: 32, bgColor: 0 });

store.paintDot(5, 7, { brush: 'pixel', color: 1, size: 1 });
assert.strictEqual(store.getPixel(5, 7), 1);

// Dashed line tool
store.paintLine(0, 0, 15, 0, { brush: 'pixel', color: 2, size: 1, dash: 2 });
assert.strictEqual(store.getPixel(0, 0), 2);
assert.strictEqual(store.getPixel(1, 0), 2);
assert.strictEqual(store.getPixel(2, 0), 0);
assert.strictEqual(store.getPixel(3, 0), 0);
assert.strictEqual(store.getPixel(4, 0), 2);

// Paint bucket: 4-connected + global replace
store.paintRect(2, 4, 8, 6, { color: 2, fill: false });
const bRes = store.bucketFill(4, 6, 5);
assert.ok(bRes.changedCount > 0);
assert.strictEqual(store.getPixel(4, 6), 5);
assert.strictEqual(store.getPixel(40, 20), 0);

// Global replace all 5s -> 7s
const gRes = store.bucketFill(4, 6, 7, { global: true });
assert.strictEqual(gRes.changedCount, bRes.changedCount);
assert.strictEqual(store.getPixel(4, 6), 7);

// Scissor cut + paste + copy + one-shot move
const cutRes = store.scissorRegion(2, 4, 9, 9, { copy: false, bg: 0 });
assert.strictEqual(cutRes.width, 8);
assert.strictEqual(cutRes.height, 6);
assert.strictEqual(store.getPixel(4, 6), 0, 'Source cleared after cut');
store.pasteRegion(20, 4, cutRes.pixels);
assert.strictEqual(store.getPixel(22, 6), 7, 'Pasted interior matches cut pixel');
assert.strictEqual(store.getPixel(20, 4), 2, 'Pasted border matches cut pixel');

// Text tool (5x7 bitmap font + scale + bg)
const txtRes = store.paintText(2, 16, 'HI 1!', { color: 1, scale: 2, bg: 3 });
assert.ok(txtRes.changedCount > 0);
assert.strictEqual(store.getPixel(2, 16), 1, 'Top-left of H should be foreground color 1');
assert.strictEqual(store.getPixel(4, 16), 3, 'Gap inside H should be background color 3');
console.log('✓ Line, bucket (flood/global), scissor (cut/paste), and text tools passed.');

// 3. MFDB-140 round-trip, PNG, 1024x1024 scale, and CLI end-to-end
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cpaint_test_'));
try {
  const mfdbPath = path.join(tmpDir, 'unit_art.mfdb140.bejson');
  PaintCore.writePaintStoreToFileViaCore(mfdbPath, store);
  const loaded = PaintCore.loadPaintStoreFromFileViaCore(mfdbPath).store;
  assert.deepStrictEqual(loaded.state.pixels, store.state.pixels);

  const pngPath = path.join(tmpDir, 'unit_art.png');
  PaintCore.exportPaintStoreToPngFile(pngPath, loaded, 2);
  const pngBuf = fs.readFileSync(pngPath);
  assert.deepStrictEqual(Array.from(pngBuf.slice(0, 8)), [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.strictEqual(pngBuf.readUInt32BE(16), 96);
  assert.strictEqual(pngBuf.readUInt32BE(20), 64);
  console.log('✓ MFDB-140 round-trip and PNG export verified.');

  // 1024x1024 scale test
  const t0 = Date.now();
  const bigStore = PaintCore.createPaintStore({ name: 'scale_1024', width: 1024, height: 1024, bgColor: 0 });
  bigStore.paintLine(0, 0, 1023, 1023, { brush: 'round', color: 1, size: 5 });
  bigStore.paintText(40, 40, 'CANVAS PAINT', { color: 2, scale: 4 });
  const bigPath = path.join(tmpDir, 'scale_1024.mfdb140.bejson');
  PaintCore.writePaintStoreToFileViaCore(bigPath, bigStore);
  const bigLoaded = PaintCore.loadPaintStoreFromFileViaCore(bigPath).store;
  assert.strictEqual(bigLoaded.state.pixels.length, 1024);
  assert.strictEqual(bigLoaded.getPixel(512, 512), 1);
  console.log(`✓ 1024x1024 MFDB-140 round-trip passed in ${Date.now() - t0}ms.`);

  // CLI end-to-end test covering line, bucket, scissor, paste, text
  const cliFile = path.join(tmpDir, 'cli_tools.mfdb140.bejson');
  const cliPng = path.join(tmpDir, 'cli_tools.png');
  const runCli = (args) => execFileSync(process.execPath, [CLI_PATH].concat(args), { encoding: 'utf8' });

  runCli(['init', cliFile, '--width', '64', '--height', '32', '--json']);
  runCli(['line', '2,2', '61,2', '--color', '1', '--brush', 'pixel', '--dash', '3']);
  runCli(['rect', '4', '6', '12', '10', '--color', '2']);
  runCli(['bucket', '8', '10', '--color', '6']);
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '8', '10', '--json'])).color, 6);

  // Scissor one-shot move with --to
  const scMove = JSON.parse(runCli(['scissor', '4', '6', '15', '15', '--to', '20,6', '--json']));
  assert.strictEqual(scMove.status, 'ok');
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '8', '10', '--json'])).color, 0, 'Source cleared after scissor move');
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '24', '10', '--json'])).color, 6, 'Destination has moved region');

  // Scissor --copy + separate paste with --transparent 0
  runCli(['scissor', '20,6', '31,15', '--copy', '--json']);
  runCli(['paste', '36', '6', '--transparent', '0', '--json']);
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '40', '10', '--json'])).color, 6);

  // Text tool via CLI
  const txtCli = JSON.parse(runCli(['text', '4', '20', 'BEJSON', '--color', '1', '--scale', '1', '--json']));
  assert.strictEqual(txtCli.status, 'ok');
  assert.ok(txtCli.result.changedCount > 20);

  // Global bucket replace 6 -> 9
  runCli(['bucket', '24', '10', '--color', '9', '--global', '--json']);
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '24', '10', '--json'])).color, 9);
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '40', '10', '--json'])).color, 9);

  assert.strictEqual(JSON.parse(runCli(['validate', '--json'])).valid, true);
  runCli(['export-png', cliPng, '--scale', '4', '--json']);
  assert.ok(fs.existsSync(cliPng));
  console.log('✓ CLI end-to-end tests for line, bucket, scissor/paste, and text passed.');
  // Presets, --size WxH, resize + undo, named color chamber (#DE2626/black/white/gray), eyedropper pick
  const presetList = JSON.parse(runCli(['presets', '--json']));
  assert.ok(presetList.some((pr) => pr.id === '1k' && pr.width === 1024 && pr.height === 1024));
  assert.ok(presetList.some((pr) => pr.id === 'sprite' && pr.width === 64 && pr.height === 64));

  const presetFile = path.join(tmpDir, 'preset_sprite.mfdb140.bejson');
  const pInit = JSON.parse(runCli(['init', presetFile, '--preset', 'sprite', '--json']));
  assert.strictEqual(pInit.width, 64);
  assert.strictEqual(pInit.height, 64);

  assert.strictEqual(JSON.parse(runCli(['set-color', '#DE2626', '--json'])).active_color, 1);
  runCli(['dot', '5', '5', '--brush', 'pixel']);
  assert.strictEqual(JSON.parse(runCli(['set-color', 'black', '--json'])).active_color, 2);
  runCli(['dot', '6', '5', '--brush', 'pixel']);
  assert.strictEqual(JSON.parse(runCli(['set-color', 'gray5', '--json'])).active_color, 5);
  runCli(['dot', '7', '5', '--brush', 'pixel']);
  assert.strictEqual(JSON.parse(runCli(['set-color', 'white', '--json'])).active_color, 0);

  // Pick/eyedropper loads #DE2626 (1) back into Color Chamber from (5,5)
  const picked = JSON.parse(runCli(['pick', '5', '5', '--json']));
  assert.strictEqual(picked.active_color, 1);
  assert.strictEqual(picked.hex, '#DE2626');

  // Resize to icon (32x32) preserving (5,5)=1, then undo back to 64x64
  const rOut = JSON.parse(runCli(['resize', '--preset', 'icon', '--json']));
  assert.strictEqual(rOut.width, 32);
  assert.strictEqual(rOut.height, 32);
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '5', '5', '--json'])).color, 1);
  runCli(['undo']);
  assert.strictEqual(JSON.parse(runCli(['status', '--json'])).width, 64);
  console.log('✓ Presets, resize/undo, named color chamber (#DE2626/white/black/gray), and eyedropper passed.');
  // Standalone BEJSON 104 pixel schema export, validate, import-schema auto-detect, and stamp-schema
  const rawPixSchema = path.join(tmpDir, 'sprite_raw.paint.bejson');
  const expPix = JSON.parse(runCli(['export-schema', rawPixSchema, '--format', 'pixels', '--json']));
  assert.strictEqual(expPix.status, 'ok');
  assert.strictEqual(expPix.format, 'pixels');
  assert.strictEqual(JSON.parse(runCli(['validate', rawPixSchema, '--json'])).valid, true);

  // Import standalone pixel schema directly into a fresh MFDB-140 file
  const importedMfdb = path.join(tmpDir, 'from_raw_pixels.mfdb140.bejson');
  const impOut = JSON.parse(runCli(['import-schema', rawPixSchema, '--out', importedMfdb, '--json']));
  assert.strictEqual(impOut.status, 'ok');
  assert.strictEqual(impOut.sourceFormat, 'pixels');
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '5', '5', '--json'])).color, 1);

  // Stamp the raw pixel schema onto a fresh 64x64 canvas at (20,20) with --transparent 0
  const sceneFile = path.join(tmpDir, 'scene.mfdb140.bejson');
  runCli(['init', sceneFile, '--preset', 'sprite', '--bg', '3', '--json']);
  const stampOut = JSON.parse(runCli(['stamp-schema', rawPixSchema, '20', '20', '--transparent', '0', '--json']));
  assert.strictEqual(stampOut.status, 'ok');
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '25', '25', '--json'])).color, 1, 'Stamped #DE2626 pixel landed at (25,25)');
  assert.strictEqual(JSON.parse(runCli(['get-pixel', '20', '20', '--json'])).color, 3, 'Transparent White 0 preserved underlying Gray 3');
  console.log('✓ Schema-based image export (--format pixels/mfdb140), import-schema auto-detect, and stamp-schema passed.');


} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
  const cleanup = [
    path.resolve(__dirname, '../.canvas_paint_chamber.json'),
    path.resolve(__dirname, '../.canvas_paint_history.json'),
    path.resolve(__dirname, '../.canvas_paint_clipboard.bejson')
  ];
  cleanup.forEach((f) => { if (fs.existsSync(f)) fs.unlinkSync(f); });
}

console.log('--- All Canvas_Paint Tests Passed Successfully! ---');
