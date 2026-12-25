#!/usr/bin/env node
/**
 * Test Suite:     test_canvas_diagrammer.js
 * Description:    Unit & CLI integration tests for Canvas_Diagrammer family.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const Schemas = require('../lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_schemas.js');
const Validator = require('../lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_validator.js');
const DCore = require('../lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_core.js');

console.log('--- Starting Canvas Diagrammer Unit & CLI Test Suite ---');

// 1. Z-Layers & Constants
assert.strictEqual(Schemas.Z_LAYERS.HEADER_TOOLBARS, 0);
assert.strictEqual(Schemas.Z_LAYERS.CONNECTOR_LINES, 96);
assert.strictEqual(Schemas.Z_LAYERS.SHAPES, 128);
assert.strictEqual(Schemas.Z_LAYERS.DIALOGS_ALERTS, 160);
assert.strictEqual(Schemas.Z_LAYERS.PROPERTY_PANEL, 192);
assert.deepStrictEqual(Schemas.SIMPLE_ANCHORS, ['C']);
assert.deepStrictEqual(Schemas.COMPLEX_ANCHORS, ['N', 'W', 'S', 'E']);
assert.strictEqual(Schemas.MAX_SHAPE_LABEL_CHARS, 36);
assert.deepStrictEqual(
  Schemas.formatShapeLabelLines('Core_bejson_validator_long_single_word_extra'),
  ['Core_bejson_', 'validator_lo', 'ng_single_wo']
);
console.log('✓ Z-Layer constants, 3x12 label auto-wrap & anchor definitions passed.');

// 2. Simple Mode (1 Anchor) & Complex Mode (4 Addressed Anchors)
const simpleStore = DCore.createDiagrammerStore({ name: 'simple_test', anchorMode: 'simple', theme: 'dark' });
simpleStore.createNewDiagram({ name: 'simple_test', anchorMode: 'simple', theme: 'dark' });
const ss1 = simpleStore.addShape({ type: 'square', cx: 100, cy: 100 });
const ss2 = simpleStore.addShape({ type: 'circle', cx: 260, cy: 100 });
assert.deepStrictEqual(Object.keys(simpleStore.getShapeAnchors(ss1)), ['C']);
const sl1 = simpleStore.connectLine({ srcShapeId: ss1.id, dstShapeId: ss2.id, flowMode: 'directed' });
assert.strictEqual(sl1.srcAnchor, 'C');
assert.strictEqual(sl1.dstAnchor, 'C');
assert.throws(function () {
  simpleStore.connectLine({ srcShapeId: ss2.id, dstShapeId: ss1.id, flowMode: 'directed' });
}, /Simple mode allows only 1 connection/);

const complexStore = DCore.createDiagrammerStore({ name: 'complex_test', anchorMode: 'complex', theme: 'light' });
complexStore.createNewDiagram({ name: 'complex_test', anchorMode: 'complex', theme: 'light' });
const cs1 = complexStore.addShape({ type: 'rectangle', cx: 160, cy: 160, width: 128, height: 64 });
const cs2 = complexStore.addShape({ type: 'diamond', cx: 400, cy: 160 });
const cAnchors = complexStore.getShapeAnchors(cs1);
assert.deepStrictEqual(Object.keys(cAnchors), ['N', 'W', 'S', 'E']);
assert.strictEqual(cAnchors.E.x, cs1.cx + 64);
const cl1 = complexStore.connectLine({ srcShapeId: cs1.id, srcAnchor: 'E', dstShapeId: cs2.id, dstAnchor: 'W', flowMode: 'directed' });
assert.strictEqual(cl1.srcAnchor, 'E');
assert.strictEqual(cl1.dstAnchor, 'W');

// Same anchor on second connection between (cs1, cs2) -> rejected
assert.throws(function () {
  complexStore.connectLine({ srcShapeId: cs2.id, srcAnchor: 'W', dstShapeId: cs1.id, dstAnchor: 'S', flowMode: 'directed' });
}, /different anchors/);

// Different anchors but same flow direction (cs1 -> cs2 directed) -> rejected
assert.throws(function () {
  complexStore.connectLine({ srcShapeId: cs1.id, srcAnchor: 'N', dstShapeId: cs2.id, dstAnchor: 'N', flowMode: 'directed' });
}, /same flow direction/);

// Different anchors AND different flow direction (cs2:S -> cs1:W directed) -> allowed (2nd connection)
const cl2 = complexStore.connectLine({ srcShapeId: cs2.id, srcAnchor: 'S', dstShapeId: cs1.id, dstAnchor: 'W', flowMode: 'directed' });
assert.strictEqual(cl2.srcAnchor, 'S');
assert.strictEqual(cl2.dstAnchor, 'W');

// Third connection between (cs1, cs2) -> rejected
assert.throws(function () {
  complexStore.connectLine({ srcShapeId: cs1.id, srcAnchor: 'N', dstShapeId: cs2.id, dstAnchor: 'N', flowMode: 'neutral' });
}, /at most 2 connections/);

assert.throws(function () { complexStore.setAnchorMode('simple'); }, /locked at diagram creation/);
complexStore.setAutoAnchor(true);
complexStore.moveShape(cs2.id, cs1.cx, cs1.cy + 200);
assert.strictEqual(cl1.srcAnchor, 'S');
assert.strictEqual(cl1.dstAnchor, 'N');
assert.notStrictEqual(cl2.srcAnchor, cl1.dstAnchor);
assert.notStrictEqual(cl2.dstAnchor, cl1.srcAnchor);
console.log('✓ Simple (max 1) & Complex (max 2, distinct anchors & flow direction) + auto-anchor re-snap passed.');

// 3. Paint & Automatic Font Inversion
complexStore.paintShape(cs1.id, '#DE2626');
assert.strictEqual(cs1.fontColor, '#FFFFFF');
complexStore.paintShape(cs2.id, Schemas.LIGHT_THEME_GRAYS[0]);
assert.strictEqual(cs2.fontColor, '#FFFFFF');
simpleStore.paintShape(ss1.id, Schemas.DARK_THEME_GRAYS[0]);
assert.strictEqual(ss1.fontColor, '#000000');
console.log('✓ Theme paint & automatic font inversion passed.');

// 4. Core MFDB-132 File Round-Trip
const outFile = path.join(os.tmpdir(), `cd_unit_${process.pid}.mfdb132.bejson`);
DCore.writeDiagramStoreToFileViaCore(outFile, complexStore);
const pkg = JSON.parse(fs.readFileSync(outFile, 'utf8'));
const pkgVal = Validator.validateDiagramPackage(pkg);
assert.strictEqual(pkgVal.valid, true, pkgVal.errors.join('; '));

const reloaded = DCore.createDiagrammerStore();
DCore.loadDiagramStoreFromFileViaCore(outFile, reloaded);
assert.strictEqual(reloaded.state.anchorMode, 'complex');
assert.strictEqual(reloaded.state.theme, 'light');
assert.strictEqual(reloaded.state.shapes.length, 2);
assert.strictEqual(reloaded.state.lines.length, 2);
fs.unlinkSync(outFile);
console.log('✓ Core MFDB-132 write/validate/load round-trip passed.');

// 5. CLI Integration Test (preserving existing .canvas_chamber.json)
const chamberPath = path.resolve(__dirname, '../.canvas_chamber.json');
const prevChamber = fs.existsSync(chamberPath) ? fs.readFileSync(chamberPath, 'utf8') : null;
const cliFile = path.join(os.tmpdir(), `cd_cli_${process.pid}.mfdb140.bejson`);
const cliPath = path.resolve(__dirname, '../lib/Canvas_Diagrammer/diagrammer_cli.js');
try {
  execFileSync('node', [cliPath, 'New-File', cliFile, '--name', 'cli_verify', '--mode', 'complex', '--theme', 'dark'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Shape-Add', 'square', '--x', '120', '--y', '120', '--label', 'A'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Shape-Add', 'circle', '--x', '320', '--y', '120', '--label', 'B'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Line-Connect', '1:E', '2:W', '--flow', 'directed'], { encoding: 'utf8' });
  const objOut = execFileSync('node', [cliPath, 'Objects-List'], { encoding: 'utf8' });
  assert.ok(objOut.includes('OBJECTS: 3 (2 shapes, 1 lines)'));
  assert.ok(objOut.includes('SHAPE #1'));
  assert.ok(objOut.includes('LINE  #1'));
  const valOut = execFileSync('node', [cliPath, 'Validate'], { encoding: 'utf8' });
  assert.ok(valOut.includes('VALID mfdb140 DIAGRAM'));
} finally {
  if (fs.existsSync(cliFile)) fs.unlinkSync(cliFile);
  if (prevChamber !== null) fs.writeFileSync(chamberPath, prevChamber, 'utf8');
}
console.log('✓ Loaded-Chamber CLI integration passed.');

// 6. Hardening & Edge-Case Regression Tests
const hardStore = DCore.createDiagrammerStore({ name: 'hard_test', anchorMode: 'complex', theme: 'dark' });
hardStore.createNewDiagram({ name: 'hard_test', anchorMode: 'complex', theme: 'dark' });
const hs1 = hardStore.addShape({ type: 'square', cx: 150, cy: 150 });
assert.throws(function () { hardStore.addShape({ type: 'square', cx: NaN, cy: 100 }); }, /finite/);
assert.throws(function () { hardStore.addShape({ type: 'square', cx: 100, cy: 100, width: -10 }); }, /positive finite/);
assert.throws(function () { hardStore.moveShape(hs1.id, Infinity, 100); }, /finite/);
assert.throws(function () { hardStore.resizeShape(hs1.id, NaN, 64); }, /finite/);
assert.throws(function () { hardStore.updateShapeProps(hs1.id, { color: 'not-a-hex' }); }, /Invalid hex color/);
assert.throws(function () { hardStore.addCustomField(hs1.id, '__proto__', 'string', 'x'); }, /Invalid custom field name/);
assert.throws(function () { hardStore.addCustomField(hs1.id, 'count', 'integer', 3.14); }, /integer/);
assert.throws(function () { hardStore.addCustomField(hs1.id, 'ratio', 'number', NaN); }, /finite number/);

// Batched updateShapeProps with cx/cy produces single undo snapshot
hardStore.updateShapeProps(hs1.id, { label: 'Updated', cx: 220, cy: 220 });
assert.strictEqual(hs1.label, 'Updated');
assert.strictEqual(hs1.cx, 220);
assert.strictEqual(hardStore.undo(), true);
const hs1AfterUndo = hardStore.getShapeById(hs1.id);
assert.strictEqual(hs1AfterUndo.cx, 150);
assert.notStrictEqual(hs1AfterUndo.label, 'Updated');

// Validator rejects duplicate line IDs and non-positive shape dimensions
const dupLineCheck = Validator.validateDiagramModel({
  anchorMode: 'simple',
  theme: 'dark',
  shapes: [
    { id: 1, type: 'square', cx: 100, cy: 100, width: 64, height: 64, color: '#DE2626' },
    { id: 2, type: 'circle', cx: 220, cy: 100, width: 64, height: 64, color: '#DE2626' }
  ],
  lines: [
    { id: 1, srcShapeId: 1, srcAnchor: 'C', dstShapeId: 2, dstAnchor: 'C', flowMode: 'neutral' },
    { id: 1, srcShapeId: 2, srcAnchor: 'C', dstShapeId: 1, dstAnchor: 'C', flowMode: 'neutral' }
  ]
});
assert.strictEqual(dupLineCheck.valid, false);
assert.ok(dupLineCheck.errors.some(function (e) { return e.includes('Duplicate line id'); }));

// Sanitized dbName
assert.strictEqual(hardStore.setDbName('My Bad/Name!'), 'My_Bad_Name');

// Lines as first-class objects and part of BEJSON 104a DiagramObjectEntities schema
const hs2 = hardStore.addShape({ type: 'circle', cx: 340, cy: 150 });
const hLine = hardStore.connectLine({ srcShapeId: hs1.id, srcAnchor: 'E', dstShapeId: hs2.id, dstAnchor: 'W', flowMode: 'directed' });
assert.strictEqual(hLine.entityName, 'line_001');
assert.strictEqual(hLine.objectType, 'line');
assert.strictEqual(hLine.type, 'line');
assert.ok(Number.isFinite(hLine.cx) && Number.isFinite(hLine.cy));
const bejsonCore = require('../../../core/bejson_core_bundle.js');
const liveEntitiesDoc = hardStore.buildLiveEntitiesSchema();
assert.strictEqual(liveEntitiesDoc.Format, 'BEJSON');
assert.strictEqual(liveEntitiesDoc.Format_Version, '105a');
assert.strictEqual(liveEntitiesDoc.Schema_Name, 'DiagramObjectEntities');
assert.strictEqual(liveEntitiesDoc.Values.length, 3);
const entMap = bejsonCore.bejson_core_get_field_map(liveEntitiesDoc);
const typeIdx = entMap.object_type !== undefined ? entMap.object_type : 1;
const nameIdx = entMap.entity_name !== undefined ? entMap.entity_name : 2;
assert.ok(liveEntitiesDoc.Values.some(function (r) { return r[typeIdx] === 'line' && r[nameIdx] === 'line_001'; }));

// CLI Undo / Redo / Auto-Reanchor
const histPath = path.resolve(__dirname, '../.canvas_chamber_history.json');
const prevHist = fs.existsSync(histPath) ? fs.readFileSync(histPath, 'utf8') : null;
const cliFile2 = path.join(os.tmpdir(), `cd_cli_hard_${process.pid}.mfdb140.bejson`);
try {
  execFileSync('node', [cliPath, 'New-File', cliFile2, '--name', 'cli_hard', '--mode', 'complex', '--theme', 'dark'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Shape-Add', 'square', '--x', '120', '--y', '120', '--label', 'S1'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Shape-Add', 'circle', '--x', '320', '--y', '120', '--label', 'S2'], { encoding: 'utf8' });
  execFileSync('node', [cliPath, 'Line-Connect', '1:N', '2:N', '--flow', 'directed'], { encoding: 'utf8' });
  const reanchorOut = execFileSync('node', [cliPath, 'Auto-Reanchor'], { encoding: 'utf8' });
  assert.ok(reanchorOut.includes('AUTO-REANCHORED 1 LINES'));
  const undoOut = execFileSync('node', [cliPath, 'Undo'], { encoding: 'utf8' });
  assert.ok(undoOut.includes('UNDO APPLIED'));
  const redoOut = execFileSync('node', [cliPath, 'Redo'], { encoding: 'utf8' });
  assert.ok(redoOut.includes('REDO APPLIED'));
} finally {
  if (fs.existsSync(cliFile2)) fs.unlinkSync(cliFile2);
  if (prevChamber !== null) fs.writeFileSync(chamberPath, prevChamber, 'utf8');
  if (prevHist !== null) fs.writeFileSync(histPath, prevHist, 'utf8');
  else if (fs.existsSync(histPath)) fs.unlinkSync(histPath);
}
console.log('✓ Hardening, validation, and CLI Undo/Redo/Auto-Reanchor tests passed.');

console.log('--- All Canvas Diagrammer Tests Passed Successfully! ---');
