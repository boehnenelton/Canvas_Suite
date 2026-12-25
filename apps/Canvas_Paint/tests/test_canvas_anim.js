#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const CanvasPaint = require('../lib/Canvas_Paint/index.js');
const { AnimCore, GraphicsBridge, PngCodec } = CanvasPaint;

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

console.log('=== Canvas_Paint Animation & Graphics Bridge Tests ===');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'canvas_anim_test_'));

try {
  test('AnimCore: create, copy-to-next, isolate frames, timing & reorder', function () {
    const store = AnimCore.createAnimStore({ name: 'walk_cycle', width: 16, height: 16, delayMs: 120, loopCount: 0 });
    assert.strictEqual(store.state.frames.length, 1);
    assert.strictEqual(store.state.activeFrameIndex, 0);

    // Paint frame 0
    store.paintRect(2, 2, 4, 4, { color: 1, fill: true });
    assert.strictEqual(store.getPixel(3, 3, 0), 1);

    // Copy frame 0 -> frame 1 and work off it
    const dup = store.duplicateFrame(0, { delayMs: 250, name: 'Step 1' });
    assert.strictEqual(dup.index, 1);
    assert.strictEqual(store.state.activeFrameIndex, 1);
    assert.strictEqual(store.getPixel(3, 3, 1), 1);

    // Modify frame 1 — frame 0 must stay untouched
    store.paintDot(10, 10, { color: 2, brush: 'pixel', size: 1 });
    assert.strictEqual(store.getPixel(10, 10, 1), 2);
    assert.strictEqual(store.getPixel(10, 10, 0), 0);

    // Add blank frame 2, then copyFramePixels from 1 -> 2
    store.addFrame({ copyFrom: false, delayMs: 80, name: 'Step 2' });
    assert.strictEqual(store.state.frames.length, 3);
    assert.strictEqual(store.getPixel(3, 3, 2), 0);
    store.copyFramePixels(1, 2);
    assert.strictEqual(store.getPixel(10, 10, 2), 2);

    // Frame navigation
    assert.strictEqual(store.selectFrame(0), 0);
    assert.strictEqual(store.nextFrame(), 1);
    assert.strictEqual(store.prevFrame(), 0);
    assert.strictEqual(store.prevFrame(), 2);

    // Reorder & delete
    store.moveFrame(2, 0);
    assert.strictEqual(store.state.frames[0].delayMs, 80);
    store.deleteFrame(0);
    assert.strictEqual(store.state.frames.length, 2);

    // Cannot delete last frame
    store.deleteFrame(0);
    assert.throws(function () { store.deleteFrame(0); }, /only remaining frame/);
  });

  test('AnimCore: MFDB-140 round-trip & path-traversal rejection', function () {
    const store = AnimCore.createAnimStore({ name: 'bounce', width: 32, height: 32, delayMs: 100 });
    store.paintCircle(16, 8, 4, { color: 1, fill: true });
    store.duplicateFrame(0, { delayMs: 150, name: 'Down' });
    store.clearActiveFrame(0);
    store.paintCircle(16, 22, 4, { color: 1, fill: true });

    const outPath = path.join(tmpDir, 'bounce.anim.mfdb140.bejson');
    AnimCore.writeAnimStoreToFileViaCore(outPath, store);
    assert.ok(fs.existsSync(outPath));

    const loaded = AnimCore.loadAnimStoreFromFileViaCore(outPath);
    const st = loaded.store.state;
    assert.strictEqual(st.width, 32);
    assert.strictEqual(st.height, 32);
    assert.strictEqual(st.frames.length, 2);
    assert.strictEqual(st.frames[0].delayMs, 100);
    assert.strictEqual(st.frames[1].delayMs, 150);
    assert.strictEqual(loaded.store.getPixel(16, 8, 0), 1);
    assert.strictEqual(loaded.store.getPixel(16, 22, 1), 1);
    assert.strictEqual(loaded.store.getPixel(16, 8, 1), 0);

    // Path traversal attack must be rejected before mount
    const malicious = JSON.parse(fs.readFileSync(outPath, 'utf8'));
    const relCol = malicious.Fields.findIndex(function (f) { return f.name === 'Relative_Path'; });
    malicious.Values[0][relCol] = '../evil.txt';
    const check = AnimCore.validateAnimPackage(malicious);
    assert.strictEqual(check.valid, false);
    assert.ok(check.errors.some(function (e) { return /Unsafe chunk Relative_Path/.test(e); }));
  });

  test('GifCodec & PngCodec: GIF89a binary header/delays & PNG sequence', function () {
    const store = AnimCore.createAnimStore({ name: 'blink', width: 16, height: 16, delayMs: 100 });
    store.paintRect(4, 4, 8, 8, { color: 1, fill: true });
    store.duplicateFrame(0, { delayMs: 300 });
    store.paintRect(4, 4, 8, 8, { color: 2, fill: true });

    const gifPath = path.join(tmpDir, 'blink.gif');
    const gifRes = AnimCore.exportAnimToGifFile(gifPath, store, 2);
    assert.strictEqual(gifRes.frames, 2);
    const buf = fs.readFileSync(gifPath);
    assert.strictEqual(buf.slice(0, 6).toString('ascii'), 'GIF89a');
    assert.strictEqual(buf.readUInt16LE(6), 32); // 16 * scale 2
    assert.strictEqual(buf.readUInt16LE(8), 32);
    assert.strictEqual(buf[buf.length - 1], 0x3B); // GIF trailer
    assert.ok(buf.includes(Buffer.from('NETSCAPE2.0', 'ascii')));

    const pngDir = path.join(tmpDir, 'png_seq');
    const pngs = AnimCore.exportAnimFramesToPngDir(pngDir, store, 2);
    assert.strictEqual(pngs.length, 2);
    const pngHead = fs.readFileSync(pngs[0].file).slice(0, 8);
    assert.deepStrictEqual(Array.from(pngHead), [137, 80, 78, 71, 13, 10, 26, 10]);
  });

  test('GraphicsBridge: 105a SvgAnimationTimelineRecord, GraphicFrameRecord, SMIL SVG & Stage HTML', function () {
    const store = AnimCore.createAnimStore({ name: 'radar_pulse', width: 16, height: 16, delayMs: 100 });
    store.paintCircle(8, 8, 3, { color: 1, fill: false });
    store.duplicateFrame(0, { delayMs: 200 });
    store.paintCircle(8, 8, 6, { color: 2, fill: false });

    const timeline = GraphicsBridge.buildGraphicsTimeline105a(store);
    assert.strictEqual(timeline.Format, 'BEJSON');
    assert.strictEqual(timeline.Format_Version, '105a');
    assert.deepStrictEqual(timeline.Records_Type, ['SvgAnimationTimelineRecord']);
    assert.strictEqual(timeline.Total_Frames, 2);
    assert.strictEqual(timeline.Total_Duration_Ms, 300);
    assert.strictEqual(timeline.Aspect_Ratio, '1:1');
    assert.strictEqual(timeline.Values.length, 2);
    assert.strictEqual(timeline.Values[0][1], 0); // frame_index
    assert.strictEqual(timeline.Values[0][2], 0); // timestamp_ms
    assert.strictEqual(timeline.Values[0][3], 100); // frame_duration_ms
    assert.strictEqual(timeline.Values[1][1], 1);
    assert.strictEqual(timeline.Values[1][2], 100);
    assert.strictEqual(timeline.Values[1][3], 200);
    assert.ok(timeline.Values[0][9].startsWith('<svg'));
    assert.strictEqual(timeline.Values[0][12].length, 64); // sha256

    const rowFrames = GraphicsBridge.buildGraphicsRowFrames105a(store);
    assert.strictEqual(rowFrames.Format_Version, '105a');
    assert.deepStrictEqual(rowFrames.Records_Type, ['GraphicFrameRecord']);
    assert.strictEqual(rowFrames.Values.length, 2);

    const smil = GraphicsBridge.buildAnimatedSmilSvg(store);
    assert.ok(smil.includes('<svg') && smil.includes('<animate attributeName="display"'));

    const stageHtml = GraphicsBridge.buildSpriteAnimationStageHtml(store);
    assert.ok(stageHtml.includes('#capture-stage'));
    assert.ok(stageHtml.includes('onion-layer'));
    assert.ok(stageHtml.includes('window.setAnimationFrames'));
  });

  test('anim_cli.js: end-to-end CLI workflow (new -> paint -> copy-next -> scissor/paste -> exports)', function () {
    const cliDir = path.join(tmpDir, 'cli_run');
    fs.mkdirSync(cliDir, { recursive: true });
    function runCli(args) {
      return execFileSync(process.execPath, [ANIM_CLI].concat(args), { cwd: cliDir, encoding: 'utf8' });
    }

    runCli(['new', 'hero.anim.mfdb140.bejson', '--preset', 'icon', '--delay', '120']);
    runCli(['color', '#DE2626']);
    runCli(['rect', '4', '4', '8', '8', '--fill']);
    runCli(['copy-next', '--delay', '240', '--name', 'MoveRight']);
    runCli(['scissor', '4', '4', '11', '11', '--to', '16,4']);
    runCli(['text', '2', '20', 'GO', '--color', 'black']);

    const tlOut = runCli(['frames']);
    assert.ok(tlOut.includes('[ 0]') && tlOut.includes('[ 1]') && tlOut.includes('240ms'));

    const onionOut = runCli(['preview', '--onion']);
    assert.ok(onionOut.includes('~')); // onion ghost of frame 0 visible on frame 1

    runCli(['frame', '0']);
    const get0 = runCli(['get', '5', '5']);
    assert.ok(get0.includes('[1]'));

    runCli(['export-gif', 'hero.gif', '--scale', '2']);
    runCli(['export-pngs', 'frames_out', '--scale', '2']);
    runCli(['export-graphics', 'hero_timeline.105a.bejson', '--mode', 'timeline']);
    runCli(['export-graphics', 'hero_frames.105a.bejson', '--mode', 'frames']);
    runCli(['export-svg', 'hero.svg']);
    runCli(['export-stage', 'hero_stage.html']);
    runCli(['export-frame-schema', 'frame0.bejson', '--frame', '0']);
    runCli(['import-frame', 'frame0.bejson', '--delay', '90', '--name', 'Reimported']);

    const valOut = runCli(['validate']);
    assert.ok(valOut.includes('Status: PASS'));
    assert.ok(fs.existsSync(path.join(cliDir, 'hero.gif')));
    assert.ok(fs.existsSync(path.join(cliDir, 'frames_out', 'frame_0000.png')));
    assert.ok(fs.existsSync(path.join(cliDir, 'hero_timeline.105a.bejson')));
    assert.ok(fs.existsSync(path.join(cliDir, 'hero_frames.105a.bejson')));
    assert.ok(fs.existsSync(path.join(cliDir, 'hero.svg')));
    assert.ok(fs.existsSync(path.join(cliDir, 'hero_stage.html')));
  });

  console.log(`\nAll ${passed} animation tests PASSED.`);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
