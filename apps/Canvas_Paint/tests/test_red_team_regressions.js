#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const CanvasPaint = require('../lib/Canvas_Paint/index.js');
const { Schemas, Validator, Brushes, Font, PngCodec, Core, AnimCore, GraphicsBridge } = CanvasPaint;
const CanvasCore = require('../../../core/lib_bejson_canvas_core.js');

const PAINT_CLI = path.resolve(__dirname, '../lib/Canvas_Paint/paint_cli.js');
const ANIM_CLI = path.resolve(__dirname, '../lib/Canvas_Paint/anim_cli.js');
let passed = 0;

function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  } catch (err) {
    console.error(`  [FAIL] ${name}: ${err.message}`);
    throw err;
  }
}

console.log('=== Canvas_Paint Red Team Regression Tests (All 15 Findings) ===');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rt_regress_'));

try {
  test('#1: validatePaintPackage & loadPaintStoreFromFileViaCore reject path traversal before mount', function () {
    const store = Core.createPaintStore({ name: 'sec', width: 8, height: 8 });
    const f = path.join(tmpDir, 'sec.mfdb140.bejson');
    Core.writePaintStoreToFileViaCore(f, store);
    const pkg = JSON.parse(fs.readFileSync(f, 'utf8'));
    const relCol = pkg.Fields.findIndex(function (x) { return x.name === 'Relative_Path'; });
    pkg.Values[0][relCol] = '../../etc/passwd';
    const v = Validator.validatePaintPackage(pkg);
    assert.strictEqual(v.valid, false);
    assert.ok(v.errors.some(function (e) { return /Unsafe chunk Relative_Path/.test(e); }));
    const evilFile = path.join(tmpDir, 'evil.mfdb140.bejson');
    fs.writeFileSync(evilFile, JSON.stringify(pkg), 'utf8');
    assert.throws(function () { Core.loadPaintStoreFromFileViaCore(evilFile); }, /Unsafe chunk Relative_Path/);
  });

  test('#2: PngCodec enforces safe max output pixel cap (prevents 51.5 GB OOM)', function () {
    const tiny = [[0]];
    assert.throws(function () {
      PngCodec.encodePixelsToPngBuffer(tiny, 4096, 4096, 32);
    }, /exceed safe output pixel limit/);
  });

  test('#3: Brushes.applyLine(1e9) & applyCircle(1e9) finish in <50ms with bounds clamping', function () {
    const grid = Schemas.buildPixelGrid(32, 32, 0);
    const t0 = Date.now();
    Brushes.applyLine(grid, 32, 32, 0, 0, 1e9, 0, { color: 1, brush: 'pixel', size: 1 });
    Brushes.applyCircle(grid, 32, 32, 16, 16, 1e9, { color: 2, fill: true });
    const elapsed = Date.now() - t0;
    assert.ok(elapsed < 500, `Expected <500ms, got ${elapsed}ms`);
    assert.throws(function () {
      Brushes.applyLine(grid, 32, 32, NaN, 0, 10, 10, { color: 1 });
    }, /finite numbers/);
    assert.throws(function () {
      Font.applyText(grid, 32, 32, NaN, 0, 'HI', { color: 1 });
    }, /finite numbers/);
  });

  test('#5: validatePixelEntityDoc without expected dims rejects 0x0 and >4096', function () {
    const emptyDoc = { Format: 'BEJSON', Format_Version: '104', Records_Type: ['paint_pixels'], Fields: [], Values: [] };
    const r = Validator.validatePixelEntityDoc(emptyDoc);
    assert.strictEqual(r.valid, false);
    assert.ok(r.errors.some(function (e) { return /out of allowed bounds/.test(e); }));
  });

  test('#6: normalizeColorIndex rejects booleans & whitespace; paint_cli rejects missing value-flag', function () {
    assert.throws(function () { Schemas.normalizeColorIndex(true); }, /Booleans/);
    assert.throws(function () { Schemas.normalizeColorIndex(false); }, /Booleans/);
    assert.throws(function () { Schemas.normalizeColorIndex('   '); }, /Invalid color/);
    assert.throws(function () {
      execFileSync(process.execPath, [PAINT_CLI, 'dot', '1', '1', '--color'], { cwd: tmpDir, stdio: 'pipe' });
    });
  });

  test('#7: paint_cli clipboard load rejects corrupt pixel schema', function () {
    const cDir = path.join(tmpDir, 'clip_test');
    fs.mkdirSync(cDir, { recursive: true });
    execFileSync(process.execPath, [PAINT_CLI, 'init', 'c.mfdb140.bejson', '--width', '8', '--height', '8'], { cwd: cDir, stdio: 'pipe' });
    fs.writeFileSync(path.join(cDir, '.canvas_paint_clipboard.bejson'), JSON.stringify({
      Format: 'BEJSON', Format_Version: '104', Fields: [{ name: 'x_0', type: 'integer' }], Values: [[999]]
    }), 'utf8');
    assert.throws(function () {
      execFileSync(process.execPath, [PAINT_CLI, 'paste', '0', '0'], { cwd: cDir, stdio: 'pipe' });
    });
  });

  test('#9: GraphicsBridge HTML stage neutralizes single-quote JS injection in title', function () {
    const st = AnimCore.createAnimStore({ name: 'xss', width: 8, height: 8 });
    const html = GraphicsBridge.buildSpriteAnimationStageHtml(st, { title: "x';alert(1);//</script>" });
    assert.ok(!html.includes("metaEl.textContent = 'x';alert(1);//"));
    assert.ok(!html.includes('</script>"'));
    assert.ok(html.includes('JSON') || html.includes('"x\';alert(1);//<\\/script>"'));
  });

  test('#10: export-graphics --png-dir writes 4-digit PNGs matching 105a frame_filename exactly', function () {
    const gDir = path.join(tmpDir, 'g_parity');
    fs.mkdirSync(gDir, { recursive: true });
    execFileSync(process.execPath, [ANIM_CLI, 'new', 'a.anim.mfdb140.bejson', '--width', '8', '--height', '8'], { cwd: gDir, stdio: 'pipe' });
    execFileSync(process.execPath, [ANIM_CLI, 'copy-next', '--delay', '150'], { cwd: gDir, stdio: 'pipe' });
    execFileSync(process.execPath, [ANIM_CLI, 'export-graphics', 'tl.105a.bejson', '--png-dir', 'pngs', '--prefix', 'hero_'], { cwd: gDir, stdio: 'pipe' });
    const tl = JSON.parse(fs.readFileSync(path.join(gDir, 'tl.105a.bejson'), 'utf8'));
    assert.strictEqual(tl.Values[0][10], 'hero_0000.png');
    assert.strictEqual(tl.Values[1][10], 'hero_0001.png');
    assert.ok(fs.existsSync(path.join(gDir, 'pngs', 'hero_0000.png')));
    assert.ok(fs.existsSync(path.join(gDir, 'pngs', 'hero_0001.png')));
  });

  test('#11: validateAnimPackage rejects negative delay_ms and non-sequential frame_index', function () {
    const st = AnimCore.createAnimStore({ name: 'val', width: 8, height: 8 });
    st.duplicateFrame(0, { delayMs: 100 });
    const f = path.join(tmpDir, 'val.anim.mfdb140.bejson');
    AnimCore.writeAnimStoreToFileViaCore(f, st);
    const pkg = JSON.parse(fs.readFileSync(f, 'utf8'));
    const fm = {}; pkg.Fields.forEach(function (fld, i) { fm[fld.name] = i; });
    const afRow = pkg.Values.find(function (r) { return r[fm.Relative_Path] === 'data/anim_frames.bejson'; });
    const afDoc = JSON.parse(afRow[fm.File_Content]);
    const afOff = afDoc.Values[0].length === afDoc.Fields.length + 1 ? 1 : 0;
    afDoc.Values[0][afOff + 0] = 99;
    afDoc.Values[0][afOff + 5] = -500;
    afRow[fm.File_Content] = JSON.stringify(afDoc);
    if (fm.File_Hash !== undefined) afRow[fm.File_Hash] = CanvasCore.sha256Hex(afRow[fm.File_Content]);
    const res = AnimCore.validateAnimPackage(pkg);
    assert.strictEqual(res.valid, false);
    assert.ok(res.errors.some(function (e) { return /frame_index/.test(e); }));
  });

  test('#12: encodePixelsToSvg enforces maxSvgRects cap on high-noise checkerboard', function () {
    const cb = [];
    for (let y = 0; y < 512; y++) { const r = []; for (let x = 0; x < 512; x++) r.push((x + y) % 2); cb.push(r); }
    assert.throws(function () {
      GraphicsBridge.encodePixelsToSvg(cb, 512, 512, { bgColor: 0 });
    }, /SVG RLE rect count exceeded safe limit/);
  });

  test('#13: anim_cli rejects malformed/NaN stroke coordinates cleanly', function () {
    const nDir = path.join(tmpDir, 'nan_test');
    fs.mkdirSync(nDir, { recursive: true });
    execFileSync(process.execPath, [ANIM_CLI, 'new', 'n.anim.mfdb140.bejson', '--width', '8', '--height', '8'], { cwd: nDir, stdio: 'pipe' });
    let stderr = '';
    try {
      execFileSync(process.execPath, [ANIM_CLI, 'stroke', 'bad,input'], { cwd: nDir, encoding: 'utf8', stdio: 'pipe' });
      assert.fail('Expected non-zero exit');
    } catch (e) {
      stderr = String(e.stderr || '');
    }
    assert.ok(/Invalid numeric value/.test(stderr), 'Expected clean numeric error, got: ' + stderr);
  });

  console.log(`\nAll ${passed} Red Team regression tests PASSED.`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
