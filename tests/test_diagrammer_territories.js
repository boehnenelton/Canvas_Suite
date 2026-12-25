'use strict';

/**
 * Comprehensive verification suite for Baseline Diagram Territories:
 *  - core/lib_bejson_diagrammer_territories.js
 *  - core/canvas_core_launcher.js (Enable_Territories config gate)
 *  - apps/Canvas_Diagrammer/config/canvas_core_config.105a.bejson
 *  - Browser VM UMD boot + ?enable_territories=true|false gating
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const suiteRoot = path.resolve(__dirname, '..');
const TerrLib = require(path.join(suiteRoot, 'core', 'lib_bejson_diagrammer_territories.js'));
const Launcher = require(path.join(suiteRoot, 'core', 'canvas_core_launcher.js'));
const CoreValidator = require(path.join(suiteRoot, 'core', 'bejson', 'lib_bejson_Core_bejson_validator.js'));
const DCore = require(path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_core.js'));

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log('  [PASS]', name);
}

console.log('=== Baseline Diagram Territories Verification Suite ===');

// 1. Opposite-end grayscale theme inversion
test('T-INV-01: Light canvas theme resolves to dark-end grayscale territory colors', () => {
  assert.strictEqual(TerrLib.getInvertedTheme('light'), 'dark');
  const c = TerrLib.resolveTerritoryColors({ color: '' }, 'light');
  assert.strictEqual(c.invertedTheme, 'dark');
  assert.strictEqual(c.backdropFill, '#141414');
  assert.strictEqual(c.stroke, '#000000');
  assert.strictEqual(c.badgeBg, '#000000');
  assert.strictEqual(c.badgeText, '#FFFFFF');
  assert.strictEqual(c.memberFill, '#1C1C1C');
  assert.strictEqual(c.memberText, '#FFFFFF');
});

test('T-INV-02: Dark canvas theme resolves to light-end grayscale territory colors', () => {
  assert.strictEqual(TerrLib.getInvertedTheme('dark'), 'light');
  const c = TerrLib.resolveTerritoryColors({ color: '' }, 'dark');
  assert.strictEqual(c.invertedTheme, 'light');
  assert.strictEqual(c.backdropFill, '#F0F0F0');
  assert.strictEqual(c.stroke, '#FFFFFF');
  assert.strictEqual(c.badgeBg, '#FFFFFF');
  assert.strictEqual(c.badgeText, '#000000');
  assert.strictEqual(c.memberFill, '#E8E8E8');
  assert.strictEqual(c.memberText, '#000000');
});

test('T-INV-03: Custom grayscale hex auto-inverts to opposite end when matching canvas luminance', () => {
  const onDark = TerrLib.resolveTerritoryColors({ color: '#262626' }, 'dark');
  assert.strictEqual(onDark.backdropFill, '#D9D9D9');
  assert.strictEqual(onDark.memberText, '#000000');

  const onLight = TerrLib.resolveTerritoryColors({ color: '#D9D9D9' }, 'light');
  assert.strictEqual(onLight.backdropFill, '#262626');
  assert.strictEqual(onLight.memberText, '#FFFFFF');

  const accent = TerrLib.resolveTerritoryColors({ color: '#DE2626' }, 'dark');
  assert.strictEqual(accent.backdropFill, '#DE2626');
  assert.strictEqual(accent.memberText, '#FFFFFF');
});

// 2. Configuration gate via canvas_core_launcher.js + 105a config
test('T-CFG-01: Canvas_Diagrammer 105a launch config declares Enable_Territories=true', () => {
  const cfgPath = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'config', 'canvas_core_config.105a.bejson');
  const resolved = Launcher.loadAppConfigFile(cfgPath);
  assert.strictEqual(resolved.appId, 'Canvas_Diagrammer');
  assert.strictEqual(resolved.formatVersion, '105a');
  assert.strictEqual(resolved.settings.enableTerritories, true);

  const dStore = DCore.createDiagrammerStore(Object.assign({}, resolved.storeOptions, { name: resolved.settings.defaultDbName }));
  const decl = Launcher.declareActiveSettings(dStore, resolved);
  assert.strictEqual(decl.coreCanvas.enableTerritories, true);
});

test('T-CFG-02: Runtime override Enable_Territories=false gates Territories OFF cleanly', () => {
  const cfgPath = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'config', 'canvas_core_config.105a.bejson');
  const resolved = Launcher.loadAppConfigFile(cfgPath, { Enable_Territories: false });
  assert.strictEqual(resolved.settings.enableTerritories, false);

  const tStore = TerrLib.createTerritoryStore({ enabled: resolved.settings.enableTerritories });
  assert.strictEqual(tStore.isEnabled(), false);
  const gatedRes = tStore.addTerritory({ cx: 300, cy: 300 });
  assert.strictEqual(gatedRes.ok, false);
  assert.strictEqual(gatedRes.gated, true);
  assert.deepStrictEqual(tStore.getRenderableTerritories(), []);
  assert.strictEqual(tStore.findContaining(300, 300), null);

  // Runtime toggle ON enables creation
  tStore.setEnabled(true);
  assert.strictEqual(tStore.isEnabled(), true);
  const createdRes = tStore.addTerritory({ id: 'zone_a', kind: 'rect', cx: 320, cy: 320, width: 256, height: 256, label: 'Core' });
  assert.strictEqual(createdRes.ok, true);
  assert.strictEqual(createdRes.territory.id, 'zone_a');
  assert.strictEqual(tStore.getRenderableTerritories().length, 1);

  // Toggling OFF hides active queries without destroying stored data
  tStore.setEnabled(false);
  assert.deepStrictEqual(tStore.getRenderableTerritories(), []);
  assert.strictEqual(tStore.findContaining(320, 320), null);
  tStore.setEnabled(true);
  assert.strictEqual(tStore.getRenderableTerritories().length, 1);
});

// 3. Baseline Geometry, Containment, Collision, Center-Pinned Resize (T-TERR-01..T-TERR-08)
test('T-TERR-01..04: Rect & Circle exact containment + collision guards + probeFreeSlot', () => {
  const tStore = TerrLib.createTerritoryStore({ enabled: true, snapToGrid: false });
  const r = tStore.addTerritory({ id: 't_rect', kind: 'rect', cx: 300, cy: 300, width: 200, height: 200, label: 'Rect Zone' }).territory;
  const c = tStore.addTerritory({ id: 't_circ', kind: 'circle', cx: 700, cy: 300, width: 200, height: 200, label: 'Circle Zone' }).territory;

  assert.strictEqual(tStore.findContaining(300, 300).id, 't_rect');
  assert.strictEqual(tStore.findContaining(200, 200).id, 't_rect');
  assert.strictEqual(tStore.findContaining(199, 300), null);

  assert.strictEqual(tStore.findContaining(700, 300).id, 't_circ');
  assert.strictEqual(tStore.findContaining(790, 300).id, 't_circ');
  assert.strictEqual(tStore.findContaining(785, 385), null);

  const r2 = tStore.addTerritory({ id: 't_rect_2', kind: 'rect', cx: 300, cy: 300, width: 200, height: 200 }).territory;
  assert.strictEqual(TerrLib.territoriesOverlap(r, r2), false);
  assert.strictEqual(TerrLib.territoriesOverlap(c, r2), false);
});

test('T-TERR-05..06: Center-pinned resize, 80px floor, and collision rejection on grow', () => {
  const tStore = TerrLib.createTerritoryStore({ enabled: true, snapToGrid: false });
  tStore.addTerritory({ id: 'z1', kind: 'rect', cx: 300, cy: 300, width: 120, height: 120 });
  tStore.addTerritory({ id: 'z2', kind: 'rect', cx: 500, cy: 300, width: 120, height: 120 });

  const shrunkRes = tStore.resizeTerritory('z1', -100);
  assert.strictEqual(shrunkRes.ok, true);
  assert.strictEqual(shrunkRes.territory.cx, 300);
  assert.strictEqual(shrunkRes.territory.cy, 300);
  assert.strictEqual(shrunkRes.territory.width, 80);
  assert.strictEqual(shrunkRes.territory.height, 80);

  const growRes = tStore.resizeTerritory('z1', 260);
  assert.strictEqual(growRes.ok, false);
  assert.strictEqual(growRes.collision, true);
});

test('T-TERR-07..10: BEJSON 105 export validates with Core Validator + legacy 104 upgrade', () => {
  const tStore = TerrLib.createTerritoryStore({ enabled: true, snapToGrid: false });
  tStore.addTerritory({ id: 'z_net', kind: 'circle', cx: 400, cy: 400, width: 256, height: 256, label: 'Network', color: '#262626' });

  const doc105 = tStore.exportBejson105();
  assert.strictEqual(doc105.Format, 'BEJSON');
  assert.strictEqual(doc105.Format_Version, '105');
  assert.strictEqual(doc105.Fields.length, 9);
  assert.strictEqual(doc105.Values.length, 1);
  assert.strictEqual(doc105.Values[0].length, 10);

  const check = CoreValidator.bejson_validator_validate_string(JSON.stringify(doc105));
  assert.strictEqual(check === true || (check && check.valid === true), true, 'Exported 105 territory doc must pass Core Validator');

  const tStore2 = TerrLib.createTerritoryStore({ enabled: true });
  tStore2.importBejson(doc105);
  const imported = tStore2.getTerritoryById('z_net');
  assert.ok(imported);
  assert.strictEqual(imported.kind, 'circle');
  assert.strictEqual(imported.label, 'Network');
  assert.strictEqual(imported.color, '#262626');

  const legacy104 = {
    Format: 'BEJSON',
    Format_Version: '104',
    Format_Creator: 'Elton Boehnen',
    Records_Type: ['Territory'],
    Fields: [
      { name: 'terr_id', type: 'string' },
      { name: 'terr_kind', type: 'string' },
      { name: 'terr_cx', type: 'number' },
      { name: 'terr_cy', type: 'number' },
      { name: 'terr_size', type: 'number' },
      { name: 'terr_label', type: 'string' },
      { name: 'terr_color', type: 'string' }
    ],
    Values: [
      ['legacy_1', 'rect', 512, 384, 300, 'Legacy Zone', '#141414'],
      ['__proto__', 'invalid_kind', NaN, 999999, 10, 'Hostile', 'javascript:alert(1)']
    ]
  };
  const tStore3 = TerrLib.createTerritoryStore({ enabled: true });
  tStore3.importBejson(legacy104);
  const list3 = tStore3.getRenderableTerritories();
  assert.strictEqual(list3.length, 2);
  assert.strictEqual(list3[0].id, 'legacy_1');
  assert.strictEqual(list3[0].width, 300);
  assert.notStrictEqual(list3[1].id, '__proto__');
  assert.strictEqual(list3[1].kind, 'rect');
  assert.strictEqual(list3[1].width, 80);
  assert.strictEqual(list3[1].color, '');
});

// 4. Browser VM UMD boot test (both ?enable_territories=true and ?enable_territories=false)
function bootBrowserVm(searchQuery) {
  const sandbox = {
    console: { info: () => {}, warn: () => {}, error: () => {}, log: () => {} },
    CustomEvent: function (name, opts) { this.type = name; this.detail = opts && opts.detail; },
    URLSearchParams: URLSearchParams,
    Math: Math,
    Date: Date,
    JSON: JSON,
    Object: Object,
    Array: Array,
    Set: Set,
    Map: Map,
    Number: Number,
    String: String,
    Boolean: Boolean,
    RegExp: RegExp,
    Error: Error
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.location = { search: searchQuery || '' };
  sandbox.dispatchEvent = () => true;
  sandbox.localStorage = { getItem: () => null, setItem: () => {} };

  const scripts = [
    path.join(suiteRoot, 'core', 'bejson_core_bundle.js'),
    path.join(suiteRoot, 'core', 'lib_bejson_canvas_core.js'),
    path.join(suiteRoot, 'core', 'lib_bejson_diagrammer_territories.js'),
    path.join(suiteRoot, 'core', 'canvas_core_launcher.js'),
    path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'config', 'canvas_core_config.js'),
    path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_schemas.js'),
    path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_validator.js'),
    path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_core.js')
  ];
  const ctx = vm.createContext(sandbox);
  for (const s of scripts) {
    vm.runInContext(fs.readFileSync(s, 'utf8'), ctx, { filename: s });
  }
  return ctx;
}

test('T-VM-01: Browser VM boots Canvas_Diagrammer + Territories core with ?enable_territories=true', () => {
  const ctx = bootBrowserVm('?enable_territories=true');
  assert.ok(ctx.BEJSON_CORE, 'window.BEJSON_CORE bridged');
  assert.ok(ctx.BEJSON_DIAGRAMMER_TERRITORIES, 'window.BEJSON_DIAGRAMMER_TERRITORIES loaded');
  const resolved = ctx.BEJSON_CANVAS_CORE_LAUNCHER.resolveLaunchConfig(ctx.BEJSON_APP_CANVAS_CONFIG);
  assert.strictEqual(resolved.settings.enableTerritories, true);
  const store = ctx.BEJSON_DIAGRAMMER_TERRITORIES.createTerritoryStore({ enabled: resolved.settings.enableTerritories });
  const res = store.addTerritory({ cx: 256, cy: 256, label: 'Browser Zone' });
  assert.strictEqual(res.ok, true);
  const darkColors = store.resolveColors(res.territory, 'light');
  const lightColors = store.resolveColors(res.territory, 'dark');
  assert.strictEqual(darkColors.invertedTheme, 'dark');
  assert.strictEqual(lightColors.invertedTheme, 'light');
});

test('T-VM-02: Browser VM query override ?enable_territories=false cleanly gates Territories OFF', () => {
  const ctx = bootBrowserVm('?enable_territories=false');
  const resolved = ctx.BEJSON_CANVAS_CORE_LAUNCHER.resolveLaunchConfig(ctx.BEJSON_APP_CANVAS_CONFIG);
  assert.strictEqual(resolved.settings.enableTerritories, false);
  const store = ctx.BEJSON_DIAGRAMMER_TERRITORIES.createTerritoryStore({ enabled: resolved.settings.enableTerritories });
  assert.strictEqual(store.isEnabled(), false);
  const res = store.addTerritory({ cx: 256, cy: 256 });
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.gated, true);
});


// 5. Red Team Hardening & CLI End-to-End Tests
const { execFileSync } = require('child_process');
const os = require('os');

test('RT-01: Center-pinned resize blocked when expansion would cross canvas world edges', () => {
  const tStore = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 1000, worldHeight: 800, snapToGrid: false });
  const r = tStore.addTerritory({ id: 'edge_z', kind: 'rect', cx: 60, cy: 60, width: 100, height: 100 });
  assert.strictEqual(r.ok, true);
  const grow = tStore.resizeTerritory('edge_z', 60);
  assert.strictEqual(grow.ok, false);
  assert.strictEqual(grow.boundsBlocked, true);
});

test('RT-02: Hostile importBejson deduplicates IDs, replaces forged non-UUIDv4 record_uuid, caps at 256', () => {
  const rows = [];
  for (let i = 0; i < 300; i++) {
    rows.push([
      'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA', // forged 32-char non-UUIDv4
      'dup_zone',
      'rect',
      100 + (i % 10) * 200,
      100 + Math.floor(i / 10) * 200,
      80,
      80,
      'Z' + i,
      '#141414',
      false
    ]);
  }
  const hostileDoc = {
    Format: 'BEJSON',
    Format_Version: '105',
    Format_Creator: 'Elton Boehnen',
    Records_Type: ['Territory'],
    Fields: TerrLib.TERRITORY_FIELDS_105,
    Values: rows
  };
  const tStore = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 8000, worldHeight: 8000 });
  const res = tStore.importBejson(hostileDoc);
  assert.strictEqual(res.ok, true);
  assert.ok(res.count <= 256, 'Capped at MAX_TERRITORIES=256');
  const exported = tStore.exportBejson105();
  const idSet = new Set(exported.Values.map(r => r[1]));
  const uuidSet = new Set(exported.Values.map(r => r[0]));
  assert.strictEqual(idSet.size, exported.Values.length, 'All IDs deduplicated');
  assert.strictEqual(uuidSet.size, exported.Values.length, 'All record_uuids unique');
  assert.strictEqual(exported.Values.some(r => r[0] === 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA'), false, 'Forged UUID replaced');
  const check = CoreValidator.bejson_validator_validate_string(JSON.stringify(exported));
  assert.strictEqual(check === true || (check && check.valid === true), true, 'Re-exported doc passes Core Validator');
});

test('RT-CLI-01: diagrammer_cli.js full Baseline Territory CLI workflow + config gating', () => {
  const cliPath = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'diagrammer_cli.js');
  const tmpFile = path.join(os.tmpdir(), 'rt_terr_cli_' + process.pid + '.mfdb140.bejson');
  const sidecar = tmpFile + '.territories.105.bejson';
  const chamberFile = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', '.canvas_chamber.json');
  const histFile = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', '.canvas_chamber_history.json');

  const runCli = (args) => execFileSync(process.execPath, [cliPath].concat(args), { encoding: 'utf8' });

  try {
    runCli(['New-File', tmpFile, '--name', 'cli_terr_test', '--theme', 'light']);
    runCli(['Shape-Add', 'square', '--x', '320', '--y', '320', '--label', 'NodeA']);

    // Config gate OFF -> Territory-Add must fail
    const offOut = runCli(['Territory-Config', 'off']);
    assert.ok(offOut.includes('OFF'));
    let blocked = false;
    try {
      runCli(['Territory-Add', 'rect', '--id', 'z_blocked', '--x', '320', '--y', '320']);
    } catch (err) {
      blocked = true;
    }
    assert.strictEqual(blocked, true, 'Territory-Add must fail when config gate is OFF');

    // Config gate ON -> full CRUD + inverted dark colors on light theme
    const onOut = runCli(['Territory-Config', 'on']);
    assert.ok(onOut.includes('ON'));
    const addOut = runCli(['Territory-Add', 'rect', '--id', 'z_core', '--x', '320', '--y', '320', '--w', '256', '--label', 'Core']);
    assert.ok(addOut.includes('INV:#141414'), 'Light theme must invert territory backdrop to #141414');

    const inspOut = runCli(['Territory-Inspect', 'z_core']);
    assert.ok(inspOut.includes('MEMBERS (1): #1'), 'Shape #1 inside Territory z_core detected');

    const resOut = runCli(['Territory-Resize', 'z_core', '32']);
    assert.ok(resOut.includes('288x288'));

    const delOut = runCli(['Territory-Delete', 'z_core']);
    assert.ok(delOut.includes('DELETED TERR #z_core'));
  } finally {
    // Restore config ON and clean up temp chamber/files
    try { runCli(['Territory-Config', 'on']); } catch (_) {}
    [tmpFile, sidecar, chamberFile, histFile].forEach((f) => {
      try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {}
    });
  }
});

// 6. Cohesion, Silent Failure & Bottleneck Verification Tests
const CohDValidator = require(path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_validator.js'));

test('COH-01: Unified mfdb140 export/import embeds data/territories.bejson without sidecars', () => {
  const storeA = DCore.createDiagrammerStore({ name: 'coh_unified', theme: 'light' });
  const tStoreA = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 2560, worldHeight: 1440 });
  storeA.setTerritoryStore(tStoreA);
  storeA.addShape({ type: 'square', cx: 320, cy: 320, label: 'Alpha' });
  const addRes = tStoreA.addTerritory({ id: 'z_uni', kind: 'rect', cx: 320, cy: 320, width: 256, height: 256, label: 'Unified Zone' });
  assert.strictEqual(addRes.ok, true);

  const pkg = storeA.exportMfdb132();
  const vRes = CohDValidator.validateDiagramPackage(pkg);
  assert.strictEqual(vRes.valid, true, 'Unified mfdb140 package with territories must pass validateDiagramPackage: ' + (vRes.errors || []).join('; '));

  const hasTerrEntry = pkg.Values.some((row) => row[1] === 'territories.bejson' && row[6] === 'data/territories.bejson');
  assert.strictEqual(hasTerrEntry, true, 'Package must contain data/territories.bejson');

  // Import into a fresh Diagrammer store + Territory store
  const storeB = DCore.createDiagrammerStore({ name: 'fresh' });
  const tStoreB = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 2560, worldHeight: 1440 });
  storeB.setTerritoryStore(tStoreB);
  const impRes = storeB.importMfdb132(pkg);
  assert.strictEqual(impRes.ok, true, 'importMfdb132 failed: ' + (impRes.errors || []).join('; '));
  assert.strictEqual(tStoreB.getTerritories().length, 1, 'Territory restored from unified package');
  assert.strictEqual(tStoreB.getTerritoryById('z_uni').label, 'Unified Zone');

  // Importing a package WITHOUT territories must clear stale territories
  const storeEmpty = DCore.createDiagrammerStore({ name: 'no_terr' });
  storeEmpty.addShape({ type: 'circle', cx: 128, cy: 128, label: 'Solo' });
  const emptyPkg = storeEmpty.exportMfdb132();
  const impEmpty = storeB.importMfdb132(emptyPkg);
  assert.strictEqual(impEmpty.ok, true);
  assert.strictEqual(tStoreB.getTerritories().length, 0, 'Stale territories cleared on import of territory-free package');
});

test('COH-05: 8-direction spiral probeFreeSlot resolves corner-blocked placement upward/diagonally', () => {
  const tStore = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 640, worldHeight: 640, snapToGrid: false });
  const r1 = tStore.addTerritory({ id: 'corner', kind: 'rect', cx: 512, cy: 512, width: 200, height: 200 });
  assert.strictEqual(r1.ok, true);
  // Attempting to place directly on top of bottom-right corner must probe -x / -y / diagonal instead of failing
  const r2 = tStore.addTerritory({ id: 'displaced', kind: 'rect', cx: 512, cy: 512, width: 200, height: 200 });
  assert.strictEqual(r2.ok, true, '8-direction spiral probeFreeSlot should find open space in upper/left quadrant');
  assert.ok(r2.territory.cx !== 512 || r2.territory.cy !== 512, 'Displaced territory must move to free slot');
  assert.strictEqual(TerrLib.territoriesOverlap(r1.territory, r2.territory), false, 'Displaced territory must not overlap corner territory');
});

test('COH-07: Offset-aware File_Content lookup in mfdb140 package resolves manifest JSON (not extension string)', () => {
  const store = DCore.createDiagrammerStore({ name: 'manifest_idx' });
  const pkg = store.exportMfdb132();
  const fcIdx = pkg.Fields.findIndex((f) => f && f.name === 'File_Content');
  assert.strictEqual(fcIdx, 2);
  const valIdx = fcIdx + 1;
  const manifestRaw = pkg.Values[0][valIdx];
  const parsed = JSON.parse(manifestRaw);
  assert.strictEqual(parsed.Format_Version, '105a');
});

test('COH-08: diagrammer_render_cli.js compiles unified mfdb140 package with territories into standalone HTML', () => {
  const renderCli = path.join(suiteRoot, 'apps', 'Canvas_Diagrammer', 'lib', 'Canvas_Diagrammer', 'diagrammer_render_cli.js');
  const tmpIn = path.join(os.tmpdir(), 'coh08_render_' + process.pid + '.mfdb140.bejson');
  const tmpOut = path.join(os.tmpdir(), 'coh08_render_' + process.pid + '.component.html');
  try {
    const store = DCore.createDiagrammerStore({ name: 'coh08_widget', theme: 'light' });
    const tStore = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 2560, worldHeight: 1440 });
    store.setTerritoryStore(tStore);
    store.addShape({ type: 'square', cx: 320, cy: 320, label: 'RenderedNode' });
    tStore.addTerritory({ id: 'z_rend', kind: 'rect', cx: 320, cy: 320, width: 256, height: 256, label: 'RenderedZone' });
    DCore.writeDiagramStoreToFileViaCore(tmpIn, store);

    const out = execFileSync(process.execPath, [renderCli, tmpIn, '--out', tmpOut], { encoding: 'utf8' });
    assert.ok(out.includes('SHAPES: 1 | LINES: 0 | TERR: 1'), 'CLI must report 1 shape and 1 territory: ' + out);
    assert.strictEqual(fs.existsSync(tmpOut), true, 'Compiled HTML must exist');
    const html = fs.readFileSync(tmpOut, 'utf8');
    assert.ok(html.includes('MFDB-140'), 'HTML must carry MFDB-140 badge');
    assert.ok(html.includes('RenderedZone'), 'HTML payload must preserve embedded territory');
  } finally {
    [tmpIn, tmpOut].forEach((f) => { try { if (fs.existsSync(f)) fs.unlinkSync(f); } catch (_) {} });
  }
});

test('T-DRAG-01: Moving a Territory leaves shapes on top at fixed world coordinates and updates containment', () => {
  const store = DCore.createDiagrammerStore({ name: 'decoupled_drag', theme: 'light' });
  const tStore = TerrLib.createTerritoryStore({ enabled: true, worldWidth: 2560, worldHeight: 1440 });
  store.setTerritoryStore(tStore);
  const shape = store.addShape({ type: 'square', cx: 320, cy: 320, label: 'Pinned' });
  const added = tStore.addTerritory({ id: 'z_slide', kind: 'rect', cx: 320, cy: 320, width: 256, height: 256, label: 'SlideZone' });
  assert.strictEqual(added.ok, true);
  assert.strictEqual(tStore.findContaining(shape.cx, shape.cy).id, 'z_slide');

  // Move territory far away — shape MUST stay pinned at (320, 320)
  const moved = tStore.moveTerritory('z_slide', 960, 640);
  assert.strictEqual(moved.ok, true);
  assert.strictEqual(moved.territory.cx, 960);
  assert.strictEqual(moved.territory.cy, 640);
  const shapeAfter = store.getShapeById(shape.id);
  assert.strictEqual(shapeAfter.cx, 320, 'Shape X must NOT move when Territory moves');
  assert.strictEqual(shapeAfter.cy, 320, 'Shape Y must NOT move when Territory moves');
  assert.strictEqual(tStore.findContaining(shapeAfter.cx, shapeAfter.cy), null, 'Shape is no longer inside Territory after Territory slides away');
});

console.log(`\nALL ${passed}/${passed} BASELINE TERRITORY + RED TEAM + CLI + COHESION TESTS PASSED.`);

