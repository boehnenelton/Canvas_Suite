/**
 * Test Suite:      test_canvas_snap.js
 * Family:          Canvas_Diagrammer
 * Description:     Snap-to-grid: shared canvas core helper + Diagrammer store integration.
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:         PolyForm Noncommercial 1.0.0
 */
'use strict';

const assert = require('assert');
const core = require('../../../core/lib_bejson_canvas_core.js');
const DCore = require('../lib/Canvas_Diagrammer/lib_bejson_Canvas_Diagrammer_core.js');

console.log('--- Starting Snap-to-Grid Test Suite (Canvas_Diagrammer) ---');
// ---- Core: pure helper ----
assert.strictEqual(core.DEFAULT_SNAP_SIZE, 32);
assert.deepStrictEqual(core.snapToGrid(110, 50, { canvasMode: 0 }), { cx: 96, cy: 64 });
assert.deepStrictEqual(core.snapToGrid(96, 64), { cx: 96, cy: 64 });
assert.deepStrictEqual(core.snapToGrid(20, 20, { snapSize: 16 }), { cx: 16, cy: 16 });
assert.deepStrictEqual(core.snapToGrid(-10, 5, { canvasMode: 1 }), { cx: 0, cy: 0 });
const nanSnap = core.snapToGrid(NaN, 10);
assert(Number.isNaN(nanSnap.cx) && nanSnap.cy === 10, 'non-finite input is returned unchanged');
const pagedCfg = { canvasMode: 2, pageWidth: 1280, pageHeight: 720, pageCols: 2, pageRows: 2, snapSize: 32 };
assert.deepStrictEqual(core.snapToGrid(100, 725, pagedCfg), { cx: 96, cy: 720 }, 'mode 2 snaps to the page origin');
assert.deepStrictEqual(core.snapToGrid(1300, 100, pagedCfg), { cx: 1312, cy: 96 }, 'mode 2 second column');
assert.deepStrictEqual(core.snapToGrid(100, 1500, pagedCfg), { cx: 96, cy: 1424 }, 'mode 2 stays inside the last page');
console.log('✓ snapToGrid pure helper (modes 0/1/2, custom step, edge cases) passed.');

// ---- Core: store ----
const offStore = core.createCanvasStore({ canvasMode: 1 });
assert.strictEqual(offStore.state.snapToGrid, false, 'snap defaults OFF');
assert.deepStrictEqual(offStore.snapPoint(100, 100), { cx: 100, cy: 100 });
const offObj = offStore.addObject('square', 100, 100, 64, 800, 600);
assert.strictEqual(offObj.cx, 100);
assert.strictEqual(offObj.cy, 100);

const onStore = core.createCanvasStore({ canvasMode: 1 });
let snapEvents = 0;
onStore.subscribe(function (_s, reason) { if (reason === 'view:snap') snapEvents++; });
onStore.setSnapToGrid(true);
assert.strictEqual(onStore.state.snapToGrid, true);
assert.strictEqual(snapEvents, 1, "setSnapToGrid notifies 'view:snap'");
const a = onStore.addObject('square', 100, 100, 64, 800, 600);
assert.deepStrictEqual([a.cx, a.cy], [96, 96], 'addObject snaps the drop target');
onStore.moveObject(a.id, 205, 301, 800, 600);
assert.deepStrictEqual([a.cx, a.cy], [192, 288], 'moveObject snaps the drag target');
const b = onStore.addObject('square', 200, 290, 64, 800, 600);
assert(Math.max(Math.abs(b.cx - a.cx), Math.abs(b.cy - a.cy)) >= 64, 'collision still wins over the grid');
onStore.setSnapToGrid(false);
onStore.moveObject(a.id, 505, 411, 800, 600);
assert.deepStrictEqual([a.cx, a.cy], [505, 411], 'turning snap off restores free movement');

const legacy = core.createCanvasStore();
legacy.setSnapToGrid(true);
const lg = legacy.addObject('square', 100, 100, 64, 800, 600);
assert.deepStrictEqual([lg.cx, lg.cy], [96, 96], 'legacy mode 0 snaps too');

const pagedStore = core.createCanvasStore({ canvasMode: 2 });
pagedStore.setSnapToGrid(true);
const pg = pagedStore.addObject('square', 100, 725, 64, 800, 600);
assert.deepStrictEqual([pg.cx, pg.cy], [96, 720], 'mode 2 store snaps to the page origin');

// Snap is a view preference: it must never change the exported meta entity.
const metaOff = core.createCanvasStore({ canvasMode: 1 }).buildCanvasMetaEntityDoc();
const snapOn = core.createCanvasStore({ canvasMode: 1 });
snapOn.setSnapToGrid(true);
const metaOn = snapOn.buildCanvasMetaEntityDoc();
assert.deepStrictEqual(metaOn.Fields, metaOff.Fields);
const bejsonCore = require('../../../core/bejson_core_bundle.js');
const updatedIdx = bejsonCore.bejson_core_get_field_map(metaOff).updated_at;
const rowOff = metaOff.Values[0].slice(); rowOff[0] = null; rowOff[updatedIdx] = null;
const rowOn = metaOn.Values[0].slice(); rowOn[0] = null; rowOn[updatedIdx] = null;
assert.deepStrictEqual(rowOn, rowOff, 'export meta is identical with snap on or off');
console.log('✓ Canvas store snap-to-grid (default off, add/move, collision, export unchanged) passed.');

// ---- Diagrammer extension ----
const ds = DCore.createDiagrammerStore({ name: 'snap_test', canvasMode: 1 });
assert.strictEqual(ds.state.snapToGrid, false, 'Diagrammer snap defaults OFF');
const free = ds.addShape({ type: 'square', cx: 100, cy: 100 });
assert.deepStrictEqual([free.cx, free.cy], [100, 100]);
let dEvents = 0;
ds.subscribe(function (_s, reason) { if (reason === 'view:snap') dEvents++; });
ds.setSnapToGrid(true);
assert.strictEqual(ds.state.snapToGrid, true);
assert.strictEqual(dEvents, 1);
const placed = ds.addShape({ type: 'square', cx: 405, cy: 301 });
assert.deepStrictEqual([placed.cx, placed.cy], [416, 288], 'addShape snaps the placement');
ds.moveShape(placed.id, 605, 411);
assert.deepStrictEqual([placed.cx, placed.cy], [608, 416], 'moveShape snaps the drag target');
ds.setSnapToGrid(false);
ds.moveShape(placed.id, 605, 411);
assert.deepStrictEqual([placed.cx, placed.cy], [605, 411], 'snap off leaves moves untouched');
console.log('✓ Diagrammer snap-to-grid (addShape/moveShape/toggle) passed.');
console.log('--- All Snap-to-Grid Tests Passed Successfully! ---');
