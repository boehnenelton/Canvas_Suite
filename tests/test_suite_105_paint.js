'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const PAINT_DIR = path.join(ROOT, 'apps', 'Canvas_Paint');

const CoreLib = require('../core/bejson/lib_bejson_Core_bejson_core.js');
const CoreValidator = require('../core/bejson/lib_bejson_Core_bejson_validator.js');
const CanvasCore = require('../core/lib_bejson_canvas_core.js');
const Launcher = require('../core/canvas_core_launcher.js');
const CanvasPaint = require('../apps/Canvas_Paint/lib/Canvas_Paint/index.js');

console.log('--- Starting Canvas_Suite_105 (Core + Canvas_Paint) Verification ---');

// 1. Verify Release 320 BEJSON 105 Core & zero duplicate core files under apps/
assert.strictEqual(CoreLib.RELEASE_VERSION, 320, 'CoreLib must be Release 320');
assert.strictEqual(CanvasCore.MFDB_MANIFEST_FILENAME, '105a.mfdb.bejson', 'CanvasCore must use 105a.mfdb.bejson');
assert.strictEqual(CanvasCore.MFDB_CHUNK_SCHEMA_VERSION, '1.40', 'CanvasCore must use MFDB 1.40');

function walkFiles(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(full, out);
    else out.push(full);
  }
  return out;
}
const dupCore = walkFiles(path.join(ROOT, 'apps'), []).filter(f => {
  const b = path.basename(f);
  return b === 'lib_bejson_canvas_core.js' || b.startsWith('lib_bejson_Core_');
});
assert.strictEqual(dupCore.length, 0, 'Zero duplicate core files allowed under apps/');
console.log('✓ Single root BEJSON 105 Release 320 core verified (zero duplicates under apps/).');

// 2. Validate Canvas_Paint BEJSON 105a dynamic launch config & JS mirror parity
const cfgBejsonPath = path.join(PAINT_DIR, 'config', 'canvas_core_config.105a.bejson');
const cfgJsPath = path.join(PAINT_DIR, 'config', 'canvas_core_config.js');
const cfgRaw = fs.readFileSync(cfgBejsonPath, 'utf8');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(cfgRaw), true, 'Paint 105a config must pass BEJSON 105 validator');
const cfgDoc = JSON.parse(cfgRaw);
assert.strictEqual(cfgDoc.Format_Version, '105a', 'Config Format_Version must be 105a');
const integrity = CoreLib.bejson_core_verify_105_integrity(cfgDoc);
assert.ok(integrity === true || (integrity && integrity.valid !== false), 'Paint 105a config must pass 105 integrity check');
assert.deepStrictEqual(require(cfgJsPath), cfgDoc, 'canvas_core_config.js must match canvas_core_config.105a.bejson');
console.log('✓ Canvas_Paint BEJSON 105a config validated (validator + 105 integrity + JS mirror parity).');

// 3. Test launcher load + backingStore declaration
const paintCfg = Launcher.loadAppConfigFile(cfgBejsonPath);
assert.strictEqual(paintCfg.settings.appId, 'Canvas_Paint');
assert.strictEqual(paintCfg.settings.canvasMode, 1);
assert.strictEqual(paintCfg.settings.showGrid, true);
const animStore = CanvasPaint.AnimCore.createAnimStore(Object.assign({}, paintCfg.storeOptions, {
  width: 16,
  height: 16,
  dbName: paintCfg.settings.defaultDbName
}));
Launcher.applyCoreSettings(animStore.backingStore, paintCfg);
const decl = Launcher.declareActiveSettings(animStore.backingStore, paintCfg, paintCfg.appDefaults);
assert.strictEqual(decl.coreCanvas.bejsonEra, '105');
assert.strictEqual(decl.coreCanvas.releaseVersion, 320);
assert.strictEqual(decl.coreCanvas.canvasMode, 1, 'Canvas_Paint backingStore must honor config Canvas_Mode=1');
assert.strictEqual(decl.coreCanvas.worldWidth, 2560, 'Canvas_Paint backingStore must honor config World_Width=2560');
assert.strictEqual(decl.coreCanvas.worldHeight, 1440, 'Canvas_Paint backingStore must honor config World_Height=1440');
assert.strictEqual(decl.coreCanvas.showGrid, true);

const projRaw = fs.readFileSync(path.join(PAINT_DIR, 'bejson_project.json'), 'utf8');
const projDoc = JSON.parse(projRaw);
assert.strictEqual(projDoc.Format_Version, '105a', 'bejson_project.json must be 105a');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(projRaw), true, 'bejson_project.json must pass BEJSON 105 validator');
console.log('✓ Launcher resolve + backingStore sync + bejson_project.json 105a passed.');

// 4. Verify Release 320 BEJSON 105 / MFDB-140 export + legacy BEJSON 104 import compatibility
const pStore = CanvasPaint.Core.createPaintStore({ name: 'suite_paint_105', width: 8, height: 8, bgColor: 0 });
pStore.paintLine(0, 0, 7, 7, { color: 1, brushType: 'pixel', size: 1 });
const mfdb140Obj = pStore.exportMfdb140();
assert.strictEqual(mfdb140Obj.Format_Version, '105a', 'exportMfdb140 must emit Format_Version 105a');
assert.strictEqual(mfdb140Obj.MFDB_Schema_Version, '1.40', 'exportMfdb140 must emit MFDB_Schema_Version 1.40');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(JSON.stringify(mfdb140Obj)), true, 'MFDB-140 package must pass CoreValidator');

const reimported = CanvasPaint.Core.createPaintStore({ width: 4, height: 4 });
const imp140 = reimported.importMfdb140(mfdb140Obj);
assert.strictEqual(imp140.ok, true, 'importMfdb140 must succeed');
assert.strictEqual(reimported.getPixel(3, 3), 1, 'MFDB-140 pixel round-trip mismatch');

// Strict Release 320: legacy BEJSON 104 pixel schema must be REJECTED
const legacy104Doc = {
  Format: 'BEJSON',
  Format_Version: '104',
  Format_Creator: 'Elton Boehnen',
  Records_Type: ['paint_pixels'],
  Fields: [{ name: 'x_0', type: 'integer' }, { name: 'x_1', type: 'integer' }],
  Values: [[0, 1], [2, 9]]
};
const legacyStore = CanvasPaint.Core.createPaintStore({ width: 1, height: 1 });
const legRes = legacyStore.importPixelSchema(legacy104Doc, 'legacy_104');
assert.strictEqual(legRes.ok, false, 'Legacy BEJSON 104 must be rejected (pure 105 only)');
console.log('✓ BEJSON 105 / MFDB-140 export + strict legacy BEJSON 104 rejection passed.');

// 5. Verify index.html references exact shared ../../core/* scripts (zero local core copies)
const html = fs.readFileSync(path.join(PAINT_DIR, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
assert.ok(srcs.includes('../../core/bejson_core_bundle.js'), 'index.html must load ../../core/bejson_core_bundle.js');
assert.ok(srcs.includes('../../core/lib_bejson_canvas_core.js'), 'index.html must load ../../core/lib_bejson_canvas_core.js');
assert.ok(srcs.includes('../../core/canvas_core_launcher.js'), 'index.html must load ../../core/canvas_core_launcher.js');
assert.ok(srcs.includes('config/canvas_core_config.js'), 'index.html must load config/canvas_core_config.js');
for (const s of srcs) {
  assert.strictEqual(fs.existsSync(path.resolve(PAINT_DIR, s)), true, 'Missing script: ' + s);
  assert.ok(!s.startsWith('lib/core/'), 'index.html must not reference duplicated lib/core/*: ' + s);
}
console.log('✓ index.html shared root core script wiring verified.');

// 6. CLI smoke test (paint_cli.js + anim_cli.js)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'suite_paint_cli_'));
try {
  const paintCli = path.join(PAINT_DIR, 'lib', 'Canvas_Paint', 'paint_cli.js');
  const animCli = path.join(PAINT_DIR, 'lib', 'Canvas_Paint', 'anim_cli.js');
  const pFile = path.join(tmpDir, 'art.mfdb140.bejson');
  const aFile = path.join(tmpDir, 'anim.mfdb140.bejson');
  execFileSync(process.execPath, [paintCli, 'init', pFile, '--width', '8', '--height', '8'], { cwd: tmpDir, stdio: 'pipe' });
  execFileSync(process.execPath, [paintCli, 'line', '0', '0', '7', '7', '--color', '1'], { cwd: tmpDir, stdio: 'pipe' });
  execFileSync(process.execPath, [paintCli, 'validate'], { cwd: tmpDir, stdio: 'pipe' });

  execFileSync(process.execPath, [animCli, 'new', aFile, '--width', '8', '--height', '8'], { cwd: tmpDir, stdio: 'pipe' });
  execFileSync(process.execPath, [animCli, 'copy-next', '--delay', '100'], { cwd: tmpDir, stdio: 'pipe' });
  execFileSync(process.execPath, [animCli, 'validate'], { cwd: tmpDir, stdio: 'pipe' });
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
console.log('✓ paint_cli.js & anim_cli.js smoke tests passed.');
console.log('--- All Canvas_Suite_105 (Core + Canvas_Paint) Tests Passed Successfully! ---');
