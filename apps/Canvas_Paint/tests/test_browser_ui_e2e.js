/**
 * Test Suite:     test_browser_ui_e2e.js
 * Family:         Canvas_Paint
 * Description:    End-to-end Browser Studio VM test suite & Pass 3 Red Team
 *                 regression verification. Loads all 21 <script> tags from
 *                 index.html + js/paint_ui.js in a browser-like VM (Buffer=undefined)
 *                 and verifies painting, multi-frame timeline, undo/redo after
 *                 resize/delete, pointercancel/right-click safety, schema-only
 *                 import, all 7 browser exports, and GIF89a NaN/dimension bounds.
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeClassList(initial) {
  const set = new Set(initial || []);
  return {
    add: (...cls) => cls.forEach(c => set.add(c)),
    remove: (...cls) => cls.forEach(c => set.delete(c)),
    contains: (c) => set.has(c),
    toggle: (c, force) => {
      if (force === undefined) {
        if (set.has(c)) { set.delete(c); return false; }
        set.add(c); return true;
      }
      if (force) set.add(c); else set.delete(c);
      return Boolean(force);
    }
  };
}

function makeMockElement(tag, id, attrs) {
  const listeners = new Map();
  const children = [];
  const attrMap = Object.assign({}, attrs || {});
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    id: id || '',
    className: '',
    classList: makeClassList(attrMap.class ? attrMap.class.split(/\s+/).filter(Boolean) : []),
    style: {},
    value: attrMap.value || '',
    textContent: '',
    innerHTML: '',
    width: 300,
    height: 150,
    children,
    parentElement: null,
    onclick: null,
    onchange: null,
    oninput: null,
    appendChild(child) { child.parentElement = el; children.push(child); return child; },
    removeChild(child) { const i = children.indexOf(child); if (i !== -1) children.splice(i, 1); return child; },
    getAttribute(k) { return attrMap[k] !== undefined ? attrMap[k] : null; },
    setAttribute(k, v) { attrMap[k] = String(v); },
    addEventListener(ev, fn) {
      if (!listeners.has(ev)) listeners.set(ev, []);
      listeners.get(ev).push(fn);
    },
    dispatch(ev, evtObj) {
      const list = listeners.get(ev) || [];
      for (const fn of list) fn(evtObj || {});
    },
    click() { if (typeof el.onclick === 'function') el.onclick({ stopPropagation() {} }); },
    select() {},
    setPointerCapture() {},
    getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 600 }; },
    getContext() {
      return {
        imageSmoothingEnabled: true,
        fillStyle: '#000',
        strokeStyle: '#000',
        lineWidth: 1,
        font: '10px monospace',
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        clearRect() {},
        fillRect() {},
        strokeRect() {},
        beginPath() {},
        moveTo() {},
        lineTo() {},
        arc() {},
        stroke() {},
        setLineDash() {},
        fillText() {},
        drawImage() {}
      };
    },
    toBlob(cb, mime) {
      cb(new MockBlob([new Uint8Array([0x89, 0x50, 0x4E, 0x47])], { type: mime || 'image/png' }));
    },
    querySelector() { return null; }
  };
  return el;
}

class MockBlob {
  constructor(parts, opts) {
    this.parts = parts || [];
    this.type = (opts && opts.type) || '';
  }
}

function bootBrowserStudio() {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scriptMatches = [...html.matchAll(/<script\s+src="([^"]+)"/g)].map(m => m[1]);

  const byId = new Map();
  const actionButtons = [];
  const schemaTabs = [];

  for (const m of html.matchAll(/id="([^"]+)"/g)) {
    if (!byId.has(m[1])) byId.set(m[1], makeMockElement('DIV', m[1]));
  }
  byId.get('cp-new-name').value = 'studio_test';
  byId.get('cp-new-width').value = '16';
  byId.get('cp-new-height').value = '16';
  byId.get('cp-new-delay').value = '120';
  byId.get('cp-new-bg').value = '0';

  for (const m of html.matchAll(/data-action="([^"]+)"/g)) {
    actionButtons.push(makeMockElement('BUTTON', '', { 'data-action': m[1] }));
  }
  for (const m of html.matchAll(/data-schema-tab="([^"]+)"/g)) {
    schemaTabs.push(makeMockElement('BUTTON', '', { 'data-schema-tab': m[1] }));
  }

  const downloads = [];
  let promptResponse = null;
  const winListeners = new Map();

  const mockDoc = {
    body: makeMockElement('BODY', 'body'),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => {
      const node = makeMockElement(tag);
      if (tag === 'a') {
        node.click = () => {
          downloads.push({ filename: node.download, blob: node._blob || lastBlob });
        };
      }
      return node;
    },
    querySelectorAll: (sel) => {
      if (sel === '[data-action]') return actionButtons;
      if (sel === '[data-schema-tab]') return schemaTabs;
      return [];
    },
    addEventListener() {},
    execCommand: () => true
  };

  let lastBlob = null;
  const sandbox = {
    Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray, ArrayBuffer, DataView,
    TextEncoder, TextDecoder,
    Array, Object, Math, Error, TypeError, RangeError, Number, String, Boolean, JSON, Date, RegExp, Map, Set,
    parseInt, parseFloat, isNaN, isFinite, encodeURIComponent, decodeURIComponent,
    setTimeout: (fn) => { return 1; },
    clearTimeout: () => {},
    console,
    Buffer: undefined,
    document: mockDoc,
    navigator: {},
    Blob: MockBlob,
    URL: {
      createObjectURL: (b) => { lastBlob = b; return 'blob:mock'; },
      revokeObjectURL: () => {}
    },
    FileReader: class MockFileReader {
      readAsText(file) {
        this.result = file._text;
        if (typeof this.onload === 'function') this.onload();
      }
    },
    prompt: () => promptResponse,
    addEventListener: (ev, fn) => {
      if (!winListeners.has(ev)) winListeners.set(ev, []);
      winListeners.get(ev).push(fn);
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  vm.createContext(sandbox);

  for (const src of scriptMatches) {
    const code = fs.readFileSync(path.join(ROOT, src), 'utf8');
    vm.runInContext(code, sandbox, { filename: src });
  }

  return {
    sandbox,
    byId,
    downloads,
    setPrompt: (v) => { promptResponse = v; },
    triggerAction: (act) => {
      const btn = actionButtons.find(b => b.getAttribute('data-action') === act);
      assert.ok(btn, `Missing action button: ${act}`);
      btn.click();
    },
    triggerKey: (evt) => {
      for (const fn of (winListeners.get('keydown') || [])) fn(evt);
    }
  };
}

function run() {
  console.log('=== Canvas_Paint Browser Studio E2E & Pass 3 Regression Suite ===');

  const app = bootBrowserStudio();
  const { sandbox, byId, downloads, triggerAction, setPrompt, triggerKey } = app;

  // Test 1: Startup create + paint + right-click ignored + pointercancel cleanup
  byId.get('cp-startup-create').click();
  assert.ok(byId.get('cp-toast').textContent.includes('Created 16x16'), 'Startup create toast expected');

  const stage = byId.get('cp-stage');
  // Right-click should be ignored (no paint, no undo push)
  stage.dispatch('pointerdown', { button: 2, pointerId: 1, clientX: 400, clientY: 300 });
  triggerAction('edit:undo');
  assert.strictEqual(byId.get('cp-toast').textContent, 'Nothing to undo', 'Right-click must not paint or push undo');

  // Left-click paint at center of canvas
  stage.dispatch('pointerdown', { button: 0, pointerId: 2, clientX: 400, clientY: 300 });
  stage.dispatch('pointercancel', { pointerId: 2 });
  assert.strictEqual(stage.classList.contains('cp-stage--panning'), false, 'pointercancel cleans panning state');
  console.log('  [PASS] 1. Browser VM bootstrap, startup create, right-click guard & pointercancel');

  // Test 2: Copy->Next frame, delete frame, and Undo frameId targeting
  triggerAction('frame:copy-next');
  assert.ok(byId.get('cp-menubar-status').textContent.includes('F1/1'), 'Should now be on frame 1 of 2');
  // Paint on frame 1
  stage.dispatch('pointerdown', { button: 0, pointerId: 3, clientX: 400, clientY: 300 });
  stage.dispatch('pointerup', { pointerId: 3 });
  // Delete frame 0 (first select frame 0 via prev)
  byId.get('cp-tl-prev').click();
  triggerAction('frame:delete');
  // Now the old frame 1 is at index 0; Undo should still match its frameId cleanly without crashing
  triggerAction('edit:undo');
  assert.strictEqual(byId.get('cp-toast').textContent, 'Undo', 'Undo should match frame by frameId after deleting another frame');
  console.log('  [PASS] 2. Multi-frame Copy->Next, frame deletion, and frameId-safe Undo');

  // Test 3: Resize bounds rejection & Undo safety after valid resize
  setPrompt('0x0');
  triggerAction('edit:resize');
  assert.ok(byId.get('cp-toast').textContent.includes('between 1 and 1024'), '0x0 resize rejected');

  setPrompt('9999x9999');
  triggerAction('edit:resize');
  assert.ok(byId.get('cp-toast').textContent.includes('between 1 and 1024'), '9999x9999 resize rejected');

  setPrompt('32x32');
  triggerAction('edit:resize');
  assert.ok(byId.get('cp-toast').textContent.includes('Resized all frames to 32x32'), 'Valid resize succeeded');

  // Undo after resize must NOT crash or restore stale 16x16 pixels
  triggerKey({ ctrlKey: true, key: 'z', preventDefault() {} });
  assert.ok(byId.get('cp-toast').textContent.includes('Nothing to undo'), 'Resize clears incompatible undo history');
  console.log('  [PASS] 3. Resize bounds (1..1024) & Undo dimension-corruption prevention');

  // Test 4: All 7 Browser Exports + filename sanitization
  byId.get('cp-new-name').value = '../evil/name?bad*';
  byId.get('cp-new-width').value = '16';
  byId.get('cp-new-height').value = '16';
  byId.get('cp-startup-create').click();
  triggerAction('frame:copy-next');

  downloads.length = 0;
  triggerAction('file:export-mfdb');
  triggerAction('file:export-frame-schema');
  triggerAction('file:export-png');
  triggerAction('file:export-gif');
  triggerAction('file:export-graphics');
  triggerAction('file:export-svg');
  triggerAction('file:export-stage');

  assert.strictEqual(downloads.length, 7, `Expected 7 browser exports, got ${downloads.length}`);
  for (const d of downloads) {
    assert.ok(!d.filename.includes('..') && !d.filename.includes('/') && !d.filename.includes('*'), `Unsafe filename: ${d.filename}`);
  }
  const gifDownload = downloads.find(d => d.filename.endsWith('.gif'));
  assert.ok(gifDownload && gifDownload.blob.parts[0] instanceof Uint8Array, 'Browser GIF export must emit Uint8Array');
  const gifHeader = String.fromCharCode(...gifDownload.blob.parts[0].slice(0, 6));
  assert.strictEqual(gifHeader, 'GIF89a', 'Browser GIF export must have valid GIF89a header');
  console.log('  [PASS] 4. All 7 browser exports verified with sanitized filenames & GIF89a Uint8Array');

  // Test 5: Schema-only import round-trip + 32 MB size guard
  const exportedMfdbText = downloads.find(d => d.filename.endsWith('.anim.mfdb140.bejson')).blob.parts[0];
  byId.get('cp-file-input').onchange({ target: { files: [{ name: 'roundtrip.anim.mfdb140.bejson', size: exportedMfdbText.length, _text: exportedMfdbText }] } });
  assert.ok(byId.get('cp-toast').textContent.includes('Imported animation (2 frames)'), 'MFDB-140 browser import round-trip failed');

  byId.get('cp-file-input').onchange({ target: { files: [{ name: 'huge.bejson', size: 40 * 1024 * 1024, _text: '{}' }] } });
  assert.ok(byId.get('cp-toast').textContent.includes('32 MB'), 'Oversized import (>32 MB) must be rejected');
  console.log('  [PASS] 5. Schema-only browser import round-trip & 32 MB import guard');

  // Test 6: GIF89a Pass 3 hardening (NaN scale, 0 scale, 0x0 dims) + 1024x1024 safe browser export
  const GifCodec = sandbox.BEJSON_CANVAS_PAINT_GIF;
  const tinyFrame = [{ pixels: [[0, 1], [1, 0]], delayMs: 100 }];
  assert.throws(() => GifCodec.encodeAnimationToGifBuffer(tinyFrame, 2, 2, { scale: 'abc' }), /Invalid GIF scale/);
  assert.throws(() => GifCodec.encodeAnimationToGifBuffer(tinyFrame, 2, 2, { scale: 0 }), /Invalid GIF scale/);
  assert.throws(() => GifCodec.encodeAnimationToGifBuffer(tinyFrame, 0, 2, { scale: 1 }), /Invalid GIF dimensions/);

  // 1024x1024 canvas GIF export in browser should auto-scale to 1x and succeed cleanly without throwing
  byId.get('cp-new-name').value = 'big_1k';
  byId.get('cp-new-width').value = '1024';
  byId.get('cp-new-height').value = '1024';
  byId.get('cp-startup-create').click();
  downloads.length = 0;
  triggerAction('file:export-gif');
  assert.strictEqual(downloads.length, 1, '1024x1024 browser GIF export should succeed with auto-scaled 1x');
  assert.ok(byId.get('cp-toast').textContent.includes('2x'), '1024x1024 GIF export should clamp scale from 4x to 2x (4.19M px cap)');
  console.log('  [PASS] 6. GIF89a NaN/dimension hardening & 1024x1024 safe auto-scaled browser export');

  console.log('\nAll 6 Browser Studio E2E & Pass 3 regression tests PASSED.');
}

run();
