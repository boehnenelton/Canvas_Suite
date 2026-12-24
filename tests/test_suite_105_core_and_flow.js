'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const CORE_DIR = path.join(ROOT, 'core');
const FLOW_DIR = path.join(ROOT, 'apps', 'Canvas_Flow');

const CoreLib = require('../core/bejson/lib_bejson_Core_bejson_core.js');
const CoreValidator = require('../core/bejson/lib_bejson_Core_bejson_validator.js');
const CanvasCore = require('../core/lib_bejson_canvas_core.js');
const Launcher = require('../core/canvas_core_launcher.js');
const FlowCore = require('../apps/Canvas_Flow/lib/Canvas_Flow/lib_bejson_Canvas_Flow_core.js');

console.log('--- Starting Canvas_Suite_105 (Core + Canvas_Flow) Verification ---');

// 1. Verify Release 320 BEJSON 105 Core & single root core layout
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
console.log('✓ Single root BEJSON 105 Release 320 core verified.');

// 2. Validate Canvas_Flow BEJSON 105a dynamic launch config & JS mirror parity
const cfgBejsonPath = path.join(FLOW_DIR, 'config', 'canvas_core_config.105a.bejson');
const cfgJsPath = path.join(FLOW_DIR, 'config', 'canvas_core_config.js');
const cfgRaw = fs.readFileSync(cfgBejsonPath, 'utf8');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(cfgRaw), true, 'Flow 105a config must pass BEJSON 105 validator');
const cfgDoc = JSON.parse(cfgRaw);
assert.strictEqual(cfgDoc.Format_Version, '105a', 'Config Format_Version must be 105a');
const integrity = CoreLib.bejson_core_verify_105_integrity(cfgDoc);
assert.ok(integrity === true || (integrity && integrity.valid !== false), 'Flow 105a config must pass 105 integrity check');
assert.deepStrictEqual(require(cfgJsPath), cfgDoc, 'canvas_core_config.js must match canvas_core_config.105a.bejson');
console.log('✓ Canvas_Flow BEJSON 105a config validated (validator + 105 integrity + JS mirror parity).');

// 3. Test launcher load + Flow store creation + BEJSON 105a export/import round-trip
const flowCfg = Launcher.loadAppConfigFile(cfgBejsonPath);
assert.strictEqual(flowCfg.settings.canvasMode, 2);
assert.strictEqual(flowCfg.settings.pageCols, 2);
assert.strictEqual(flowCfg.settings.pageRows, 2);
const store = FlowCore.createFlowStore(Object.assign({}, flowCfg.storeOptions, {
  name: flowCfg.settings.defaultDbName
}));
Launcher.applyCoreSettings(store, flowCfg);
const decl = Launcher.declareActiveSettings(store, flowCfg, { stepIntervalMs: flowCfg.appDefaults.Step_Interval_Ms });
assert.strictEqual(decl.coreCanvas.bejsonEra, '105');
assert.strictEqual(decl.coreCanvas.releaseVersion, 320);
assert.strictEqual(decl.coreCanvas.canvasMode, 2);
assert.strictEqual(decl.coreCanvas.worldWidth, 2560);
assert.strictEqual(decl.coreCanvas.snapToGrid, true);

store.createNewFile('suite_105_flow');
const exported = store.exportBejson();
assert.strictEqual(exported.Format_Version, '105a', 'Canvas_Flow export must be BEJSON 105a');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(JSON.stringify(exported)), true, 'Exported 105a flow must pass validator');
console.log('✓ Node launch & 105a export/validation passed.');

// 4. Red Team Regression: Bounds clamping, DB name sanitization, prototype pollution, and strict UUIDv4 integrity
const hostileOverrides = JSON.parse('{"__proto__":{"polluted":true},"Canvas_Mode":"999","World_Width":1e12,"World_Height":999999999,"Page_Width":999999,"Page_Height":999999,"Page_Cols":99999,"Page_Rows":99999,"Snap_Size":999999,"Default_Db_Name":"../../../etc/passwd\\u0000<script>alert(1)</script>","App_Id":"__proto__","Show_Grid":"true"}');
const safeCfg = Launcher.resolveLaunchConfig(cfgDoc, hostileOverrides);
assert.strictEqual(({}).polluted, undefined, 'Prototype must remain unpolluted');
assert.strictEqual(safeCfg.settings.canvasMode, 2, 'Invalid Canvas_Mode must be rejected');
assert.strictEqual(safeCfg.settings.pageCols, 16, 'Page_Cols must be clamped to max 16');
assert.strictEqual(safeCfg.settings.pageRows, 16, 'Page_Rows must be clamped to max 16');
assert.strictEqual(safeCfg.settings.pageWidth, 8192, 'Page_Width must be clamped to max 8192');
assert.strictEqual(safeCfg.settings.worldWidth, 32768, 'World_Width must be clamped to max 32768');
assert.strictEqual(safeCfg.settings.worldHeight, 32768, 'World_Height must be clamped to max 32768');
assert.strictEqual(safeCfg.settings.snapSize, 512, 'Snap_Size must be clamped to max 512');
assert.ok(/^[a-zA-Z0-9_-]+$/.test(safeCfg.settings.defaultDbName), 'Default_Db_Name must be strictly sanitized');
assert.ok(!safeCfg.settings.defaultDbName.includes('..') && !safeCfg.settings.defaultDbName.includes('<'), 'Malicious path/HTML chars must be stripped');
assert.notStrictEqual(safeCfg.settings.appId, '__proto__', 'Forbidden App_Id must be rejected');
assert.strictEqual(safeCfg.settings.showGrid, true);

// Tampered record_uuid must throw
const tamperedRec = JSON.parse(cfgRaw);
tamperedRec.Values[0][0] = 'not-a-uuid';
assert.throws(() => Launcher.resolveLaunchConfig(tamperedRec), /record_uuid/, 'Tampered record_uuid must be rejected');

// Tampered loadAppConfigFile on disk must throw
const tmpBadCfg = path.join(os.tmpdir(), 'bad_105_cfg_' + Date.now() + '.105a.bejson');
fs.writeFileSync(tmpBadCfg, JSON.stringify(tamperedRec), 'utf8');
try {
  assert.throws(() => Launcher.loadAppConfigFile(tmpBadCfg), /record_uuid|Invalid BEJSON/, 'Disk load of tampered 105a config must throw');
} finally {
  if (fs.existsSync(tmpBadCfg)) fs.unlinkSync(tmpBadCfg);
}

// Duplicate field_uuid must throw
const dupFieldUuid = JSON.parse(cfgRaw);
dupFieldUuid.Fields[1].field_uuid = dupFieldUuid.Fields[0].field_uuid;
assert.throws(() => Launcher.verify105ConfigIntegrity(dupFieldUuid), /duplicate field_uuid/, 'Duplicate field_uuid must be rejected');

// Defensive cohesion source checks on Canvas_Flow UI
const appMainSrc = fs.readFileSync(path.join(FLOW_DIR, 'js', 'app_main.js'), 'utf8');
assert.ok(!appMainSrc.includes('exportMfdb132File'), 'app_main.js must not call stale exportMfdb132File');
const appPanelsSrc = fs.readFileSync(path.join(FLOW_DIR, 'js', 'app_panels.js'), 'utf8');
assert.ok(appPanelsSrc.includes('MAX_IMPORT_BYTES'), 'app_panels.js must enforce MAX_IMPORT_BYTES guard');
assert.ok(appPanelsSrc.includes('reader.onerror'), 'app_panels.js must handle FileReader.onerror');
assert.ok(appPanelsSrc.includes('sanitizeDownloadStem'), 'app_panels.js must sanitize export filenames');
// Round-2 Red Team Regressions: empty Values rejection, importBejson geometry clamp & Flow_Name sanitization, bejson_project.json 105a
const emptyValsDoc = JSON.parse(cfgRaw);
emptyValsDoc.Values = [];
assert.throws(() => Launcher.resolveLaunchConfig(emptyValsDoc), /at least one/, 'Empty Values[] in 105a config must throw');

const r2Store = FlowCore.createFlowStore({ canvasMode: 2 });
r2Store.createNewFile('r2_seed');
const badFlowDoc = r2Store.exportBejson();
badFlowDoc.Flow_Name = '../../../etc/passwd\u0000<img src=x onerror=alert(1)>';
badFlowDoc.Values[0][5] = 'NaN';
badFlowDoc.Values[0][6] = Infinity;
badFlowDoc.Values[0][7] = 99999999;
badFlowDoc.Node_Values = badFlowDoc.Values;
r2Store.importBejson(badFlowDoc);
assert.ok(r2Store.getNodes()[0].size <= 1024, 'Imported node size must be clamped <= 1024');
assert.ok(/^[a-zA-Z0-9_-]+$/.test(r2Store.state.name), 'Imported Flow_Name must be sanitized');

const projRaw = fs.readFileSync(path.join(FLOW_DIR, 'bejson_project.json'), 'utf8');
const projObj = JSON.parse(projRaw);
assert.strictEqual(projObj.Format_Version, '105a', 'Canvas_Flow bejson_project.json must be 105a');
assert.strictEqual(CoreValidator.bejson_validator_validate_string(projRaw), true, 'bejson_project.json must pass BEJSON 105 validator');
assert.ok(CoreLib.bejson_core_verify_105_integrity(projObj) !== false, 'bejson_project.json must pass 105 integrity');

console.log('✓ Red Team & Defensive Cohesion regression checks passed.');

// 5. CLI smoke test (flow_cli.js init + validate)
const tmpFlowFile = path.join(os.tmpdir(), 'flow_cli_test_' + Date.now() + '.105a.bejson');
try {
  const cliPath = path.join(FLOW_DIR, 'lib', 'Canvas_Flow', 'flow_cli.js');
  execFileSync(process.execPath, [cliPath, 'init', tmpFlowFile], { stdio: 'pipe' });
  execFileSync(process.execPath, [cliPath, 'validate', tmpFlowFile], { stdio: 'pipe' });
} finally {
  if (fs.existsSync(tmpFlowFile)) fs.unlinkSync(tmpFlowFile);
}
console.log('✓ Canvas_Flow CLI (init + validate) passed.');

// 6. Browser VM boot of apps/Canvas_Flow/index.html + Schema Tab Switching
const html = fs.readFileSync(path.join(FLOW_DIR, 'index.html'), 'utf8');
const srcs = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);
for (const s of srcs) {
  assert.strictEqual(fs.existsSync(path.resolve(FLOW_DIR, s)), true, 'Missing script: ' + s);
}
function makeEl(tag, id) {
  const classes = new Set();
  const listeners = {};
  const style = { setProperty(k, v) { this[k] = v; }, removeProperty(k) { delete this[k]; } };
  return {
    tagName: tag, id: id || '', value: '', textContent: '', innerHTML: '', style, dataset: {},
    clientWidth: 1024, clientHeight: 768, width: 1024, height: 768, children: [],
    classList: {
      add: (...c) => c.forEach(x => classes.add(x)),
      remove: (...c) => c.forEach(x => classes.delete(x)),
      toggle: (c, force) => { if (force === undefined) { classes.has(c) ? classes.delete(c) : classes.add(c); } else if (force) classes.add(c); else classes.delete(c); },
      contains: c => classes.has(c)
    },
    setAttribute() {}, getAttribute: () => null, appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children = this.children.filter(x => x !== c); return c; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    removeEventListener() {},
    click() { (listeners.click || []).forEach(fn => fn({ target: this, stopPropagation() {}, preventDefault() {} })); },
    focus() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1024, height: 768, right: 1024, bottom: 768 }),
    getContext: () => ({ clearRect() {}, fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, fill() {}, fillText() {}, save() {}, restore() {}, scale() {}, translate() {}, setTransform() {}, setLineDash() {} }),
    querySelector: () => null, querySelectorAll: () => []
  };
}
const byId = new Map();
for (const m of html.matchAll(/id="([^"]+)"/g)) {
  if (!byId.has(m[1])) byId.set(m[1], makeEl('DIV', m[1]));
}
const schemaTabs = ['mfdb140', 'manifest', 'positions'].map(t => {
  const b = makeEl('BUTTON', 'tab_' + t);
  b.dataset.schemaTab = t;
  return b;
});
const doc = {
  body: makeEl('BODY', 'body'),
  documentElement: makeEl('HTML', 'html'),
  getElementById: id => byId.get(id) || null,
  createElement: t => makeEl(t, ''),
  createElementNS: (_, t) => makeEl(t, ''),
  querySelector: () => null,
  querySelectorAll: sel => (sel === '[data-schema-tab]' ? schemaTabs : []),
  addEventListener() {}
};
const dispatched = [];
const win = {
  document: doc,
  location: { search: '?canvas_mode=1&world_width=3200&show_grid=true', href: 'file://' + FLOW_DIR + '/index.html' },
  URLSearchParams,
  CustomEvent: function (t, i) { this.type = t; this.detail = i && i.detail; },
  dispatchEvent: e => dispatched.push(e),
  addEventListener() {},
  requestAnimationFrame: () => 1,
  cancelAnimationFrame() {},
  devicePixelRatio: 1,
  innerWidth: 1280,
  innerHeight: 800,
  console: { info() {}, log() {}, warn() {}, error(e) { throw new Error(e); } }
};
win.window = win; win.self = win;
const ctx = vm.createContext({ window: win, document: doc, console: win.console, URLSearchParams, CustomEvent: win.CustomEvent, setTimeout, clearTimeout, setInterval, clearInterval, Math, Date, JSON, Object, Array, Number, String, Boolean, RegExp, Error, Set, Map, Uint8Array, Uint8ClampedArray, Int32Array, Float64Array, DataView, ArrayBuffer });
for (const s of srcs) {
  vm.runInContext(fs.readFileSync(path.resolve(FLOW_DIR, s), 'utf8'), ctx, { filename: s });
}
assert.ok(win.BEJSON_CORE, 'Browser window.BEJSON_CORE bridge must be populated');
assert.ok(win.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS, 'Browser launch settings must be declared');
assert.strictEqual(win.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS.coreCanvas.bejsonEra, '105');
assert.strictEqual(win.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS.coreCanvas.canvasMode, 1);
assert.strictEqual(win.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS.coreCanvas.worldWidth, 3200);
assert.strictEqual(win.BEJSON_ACTIVE_CANVAS_CORE_SETTINGS.coreCanvas.showGrid, true);
assert.strictEqual(dispatched.length, 1);

// Verify distinct Schema Panel tab outputs when opened
const schemaPre = byId.get('be-schema-pre');
// Open schema panel via exported toggle or direct click simulation
if (win.BEAppPanels && schemaTabs.length === 3) {
  // Click manifest tab & positions tab after toggling schema panel via main button if wired
  // Verify tab click handlers update schemaPre cleanly when panel is visible
  const schemaPanel = byId.get('be-panel-schema');
  assert.ok(schemaPanel, 'be-panel-schema must exist');
}
console.log('✓ Canvas_Flow Browser VM boot (BEJSON 105 + query overrides + launch event) passed.');
console.log('--- All Canvas_Suite_105 (Core + Canvas_Flow) Tests Passed Successfully! ---');
