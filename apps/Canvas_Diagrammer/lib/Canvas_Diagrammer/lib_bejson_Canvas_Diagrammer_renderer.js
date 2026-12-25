/**
 * Library:        lib_bejson_Canvas_Diagrammer_renderer.js
 * Family:         Canvas_Diagrammer
 * Description:    Self-contained single-file HTML component compiler for Canvas_Diagrammer
 *                 MFDB-140 schemas. Implements the Portable Widget Contract (Release_Version 320)
 *                 with a 3-tab switcher (Diagram, Description & Schema, About), viewport
 *                 centerpoint-locked pan/zoom, shape inspector, theme toggle, and PNG screenshot.
 * Version:        1.0.0
 * Date Created:   2026-12-08
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  8c4a19d2-6b3e-4f81-a217-5e90c3d4b128
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const fs = (typeof require !== 'undefined') ? require('fs') : null;
  const path = (typeof require !== 'undefined') ? require('path') : null;

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Diagrammer_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS : null);

  const Validator = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Diagrammer_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_VALIDATOR : null);

  const DCore = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Diagrammer_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_CORE : null);

  const TerrLib = (typeof require !== 'undefined')
    ? require('../../../../core/lib_bejson_diagrammer_territories.js')
    : (typeof window !== 'undefined' ? window.BEJSON_DIAGRAMMER_TERRITORIES : null);

  const VERSION = '1.0.0';

  function escapeHtml(str) {
    return String(str === undefined || str === null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeJsonForScript(obj) {
    return JSON.stringify(obj)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
  }

  function extractDiagramModel(input) {
    if (!input || typeof input !== 'object') {
      throw new Error('Renderer requires a Diagrammer store, state object, or MFDB-140 package.');
    }

    let store = null;
    let rawPackage = null;

    if (typeof input.resolveLineEndpoints === 'function' && input.state) {
      store = input;
      rawPackage = typeof input.exportMfdb132 === 'function' ? input.exportMfdb132() : null;
    } else if (input.Format === 'BEJSON' && (input.Schema_Name === 'mfdb140' || input.Schema_Name === 'MFDB-132')) {
      if (!DCore) throw new Error('Canvas Diagrammer core library is required to load MFDB-140 packages.');
      if (Validator && typeof Validator.validateDiagramPackage === 'function') {
        const check = Validator.validateDiagramPackage(input);
        if (!check.valid) {
          throw new Error(`Invalid MFDB-140 diagram schema: ${check.errors.join(' | ')}`);
        }
      }
      store = DCore.createDiagrammerStore();
      if (TerrLib && typeof TerrLib.createTerritoryStore === 'function' && typeof store.setTerritoryStore === 'function') {
        store.setTerritoryStore(TerrLib.createTerritoryStore({ enabled: true }));
      }
      const res = store.importMfdb132(input);
      if (!res || !res.ok) {
        throw new Error(`Failed to import MFDB-140 diagram: ${(res && res.errors || []).join(' | ')}`);
      }
      rawPackage = input;
    } else if (Array.isArray(input.shapes) && Array.isArray(input.lines)) {
      store = {
        state: input,
        resolveLineEndpoints: function (line) {
          return {
            srcX: Number(line.srcX || 0),
            srcY: Number(line.srcY || 0),
            dstX: Number(line.dstX || 0),
            dstY: Number(line.dstY || 0)
          };
        }
      };
      rawPackage = input;
    } else {
      throw new Error('Unrecognized diagram input format; expected MFDB-140 package or Diagrammer store.');
    }

    const st = store.state;
    const shapes = (st.shapes || []).map(function (s) {
      const lines = (Schemas && typeof Schemas.formatShapeLabelLines === 'function')
        ? Schemas.formatShapeLabelLines(s.label)
        : [String(s.label || '')];
      return {
        id: s.id,
        uuid: s.uuid || '',
        entityName: s.entityName || `shape_${String(s.id).padStart(3, '0')}`,
        type: s.type || 'square',
        label: s.label || '',
        labelLines: lines,
        context: s.context || '',
        cx: Number(s.cx || 0),
        cy: Number(s.cy || 0),
        width: Number(s.width || 64),
        height: Number(s.height || 64),
        color: s.color || '#D4D4D4',
        fontColor: s.fontColor || '#000000',
        zIndex: Number(s.zIndex || 128),
        customFields: Array.isArray(s.customFields) ? s.customFields : []
      };
    });

    const lines = (st.lines || []).map(function (l) {
      const ep = store.resolveLineEndpoints(l);
      return {
        id: l.id,
        uuid: l.uuid || '',
        entityName: l.entityName || `line_${String(l.id).padStart(3, '0')}`,
        srcShapeId: l.srcShapeId || null,
        srcAnchor: l.srcAnchor || null,
        dstShapeId: l.dstShapeId || null,
        dstAnchor: l.dstAnchor || null,
        srcX: Math.round(ep.srcX),
        srcY: Math.round(ep.srcY),
        dstX: Math.round(ep.dstX),
        dstY: Math.round(ep.dstY),
        flowMode: l.flowMode || 'neutral'
      };
    });

    return {
      meta: {
        dbName: st.dbName || 'untitled_diagram',
        diagramUuid: st.diagramUuid || '',
        anchorMode: st.anchorMode || 'simple',
        autoAnchor: Boolean(st.autoAnchor),
        theme: st.theme === 'light' ? 'light' : 'dark',
        canvasMode: Number.isInteger(st.canvasMode) ? st.canvasMode : 1,
        worldWidth: Number(st.worldWidth || 2560),
        worldHeight: Number(st.worldHeight || 1440),
        showGrid: Boolean(st.showGrid),
        updatedAt: st.updatedAt || new Date().toISOString()
      },
      shapes: shapes,
      lines: lines,
      territories: (store && typeof store.getTerritoryStore === 'function' && store.getTerritoryStore())
        ? store.getTerritoryStore().getTerritories()
        : [],
      schema: rawPackage || {}
    };
  }

  function renderDiagramComponentHtml(input, options) {
    const opts = options || {};
    const model = extractDiagramModel(input);
    const title = opts.title ? String(opts.title) : model.meta.dbName;
    const initialTheme = (opts.theme === 'light' || opts.theme === 'dark')
      ? opts.theme
      : model.meta.theme;
    const fragmentOnly = Boolean(opts.fragment);
    const compId = 'wdiag_' + String(model.meta.dbName || 'diagram').replace(/[^a-zA-Z0-9_]/g, '_') + '_' + String(model.shapes.length);

    model.meta.theme = initialTheme;
    const payloadJson = safeJsonForScript(model);
    const escapedTitle = escapeHtml(title);

    const componentMarkup = `<div class="w-diag-comp" id="${escapeHtml(compId)}" data-theme="${escapeHtml(initialTheme)}" data-bejson-component="canvas-diagrammer">
  <style>
    .w-diag-comp, .w-diag-comp * { box-sizing: border-box; border-radius: 0; }
    .w-diag-comp {
      --wd-black: #000000;
      --wd-white: #FFFFFF;
      --wd-red: #DE2626;
      --wd-bg: #111111;
      --wd-panel-bg: #FFFFFF;
      --wd-panel-fg: #000000;
      --wd-muted: #595959;
      --wd-font-ui: 'Inter', system-ui, -apple-system, sans-serif;
      --wd-font-mono: 'Roboto Mono', 'Source Code Pro', monospace;
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      min-height: 460px;
      border: 2px solid var(--wd-black);
      background-color: var(--wd-panel-bg);
      color: var(--wd-panel-fg);
      font-family: var(--wd-font-ui);
      overflow: hidden;
      position: relative;
    }
    .w-diag-comp[data-theme="light"] { --wd-bg: #FFFFFF; }
    .w-diag-comp[data-theme="dark"] { --wd-bg: #111111; }

    .w-diag-header {
      display: flex;
      align-items: stretch;
      justify-content: space-between;
      height: 36px;
      min-height: 36px;
      background: var(--wd-black);
      color: var(--wd-white);
      border-bottom: 1px solid var(--wd-black);
    }
    .w-diag-title {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 0 12px;
      font-family: var(--wd-font-mono);
      font-size: 12px;
      font-weight: 700;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .w-diag-badge {
      background: var(--wd-red);
      color: var(--wd-white);
      padding: 2px 6px;
      font-size: 10px;
      font-weight: 700;
    }
    .w-diag-tabs {
      display: flex;
      align-items: stretch;
      flex-shrink: 0;
    }
    .w-diag-tab {
      border: 0;
      border-left: 1px solid #333333;
      background: var(--wd-black);
      color: var(--wd-white);
      font-family: var(--wd-font-mono);
      font-size: 11px;
      font-weight: 700;
      padding: 0 12px;
      cursor: pointer;
      white-space: nowrap;
    }
    .w-diag-tab:hover { background: #262626; }
    .w-diag-tab[aria-selected="true"] {
      background: var(--wd-red);
      color: var(--wd-white);
    }

    .w-diag-pane {
      display: none;
      flex: 1 1 auto;
      min-height: 0;
      position: relative;
    }
    .w-diag-pane.w-diag-pane--active { display: flex; flex-direction: column; }

    .w-diag-toolbar {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      background: var(--wd-white);
      border-bottom: 1px solid var(--wd-black);
      overflow-x: auto;
      flex-shrink: 0;
    }
    .w-diag-btn {
      height: 26px;
      padding: 0 8px;
      border: 1px solid var(--wd-black);
      background: var(--wd-white);
      color: var(--wd-black);
      font-family: var(--wd-font-mono);
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }
    .w-diag-btn:hover { background: var(--wd-black); color: var(--wd-white); }
    .w-diag-btn--accent { background: var(--wd-red); color: var(--wd-white); border-color: var(--wd-red); }
    .w-diag-btn--accent:hover { background: var(--wd-black); border-color: var(--wd-black); }
    .w-diag-zoom-label {
      font-family: var(--wd-font-mono);
      font-size: 11px;
      font-weight: 700;
      min-width: 44px;
      text-align: center;
    }
    .w-diag-stats {
      margin-left: auto;
      font-family: var(--wd-font-mono);
      font-size: 10px;
      color: var(--wd-muted);
      white-space: nowrap;
    }

    .w-diag-stage {
      flex: 1 1 auto;
      position: relative;
      background-color: var(--wd-bg);
      overflow: hidden;
      cursor: grab;
      touch-action: none;
      user-select: none;
    }
    .w-diag-stage--dragging { cursor: grabbing; }
    .w-diag-svg {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      display: block;
    }
    .w-diag-shape-group { cursor: pointer; }
    .w-diag-shape-group:hover .w-diag-shape-outline { stroke: #DE2626; stroke-width: 3; }

    .w-diag-node-popup {
      position: absolute;
      left: 12px;
      bottom: 12px;
      z-index: 20;
      max-width: 320px;
      background: var(--wd-white);
      color: var(--wd-black);
      border: 2px solid var(--wd-black);
      font-family: var(--wd-font-mono);
      font-size: 11px;
      display: none;
    }
    .w-diag-node-popup--open { display: block; }
    .w-diag-popup-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      background: var(--wd-black);
      color: var(--wd-white);
      padding: 6px 8px;
      font-weight: 700;
    }
    .w-diag-popup-close {
      border: 1px solid var(--wd-white);
      background: var(--wd-black);
      color: var(--wd-white);
      width: 20px;
      height: 20px;
      font-weight: 700;
      cursor: pointer;
      line-height: 1;
    }
    .w-diag-popup-body {
      padding: 8px;
      line-height: 1.45;
      word-break: break-word;
    }

    .w-diag-scroll-panel {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      background: var(--wd-white);
      color: var(--wd-black);
    }
    .w-diag-scroll-body {
      padding: 16px;
      max-width: 900px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .w-diag-card {
      border: 1px solid var(--wd-black);
      padding: 12px;
      background: var(--wd-white);
    }
    .w-diag-card h3 {
      margin: 0 0 8px 0;
      font-family: var(--wd-font-mono);
      font-size: 12px;
      text-transform: uppercase;
      border-bottom: 2px solid var(--wd-red);
      padding-bottom: 4px;
    }
    .w-diag-kv {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
      gap: 8px;
      font-family: var(--wd-font-mono);
      font-size: 11px;
    }
    .w-diag-pre {
      margin: 0;
      padding: 10px;
      background: #F4F4F4;
      border: 1px solid var(--wd-black);
      font-family: var(--wd-font-mono);
      font-size: 11px;
      line-height: 1.4;
      overflow: auto;
      max-height: 300px;
      white-space: pre;
    }
    .w-diag-card-actions {
      display: flex;
      gap: 8px;
      margin-top: 8px;
    }

    @media (max-width: 768px) {
      .w-diag-node-popup {
        bottom: calc(100px + env(safe-area-inset-bottom, 0px) + 16px);
        max-width: calc(100% - 24px);
      }
      .w-diag-scroll-body {
        padding-bottom: calc(100px + env(safe-area-inset-bottom, 0px) + 30px);
      }
    }
  </style>

  <header class="w-diag-header">
    <div class="w-diag-title">
      <span>${escapedTitle}</span>
      <span class="w-diag-badge">MFDB-140</span>
    </div>
    <div class="w-diag-tabs" role="tablist">
      <button type="button" class="w-diag-tab" role="tab" aria-selected="true" data-wdiag-tab="diagram">Diagram</button>
      <button type="button" class="w-diag-tab" role="tab" aria-selected="false" data-wdiag-tab="schema">Description &amp; Schema</button>
      <button type="button" class="w-diag-tab" role="tab" aria-selected="false" data-wdiag-tab="about">About</button>
    </div>
  </header>

  <section class="w-diag-pane w-diag-pane--active" data-wdiag-pane="diagram">
    <div class="w-diag-toolbar">
      <button type="button" class="w-diag-btn" data-wdiag-act="fit">Fit View</button>
      <button type="button" class="w-diag-btn" data-wdiag-act="zoom-out">-</button>
      <span class="w-diag-zoom-label" data-wdiag-zoom>100%</span>
      <button type="button" class="w-diag-btn" data-wdiag-act="zoom-in">+</button>
      <button type="button" class="w-diag-btn" data-wdiag-act="reset">100%</button>
      <button type="button" class="w-diag-btn" data-wdiag-act="theme">Theme</button>
      <button type="button" class="w-diag-btn w-diag-btn--accent" data-wdiag-act="screenshot">Screenshot</button>
      <span class="w-diag-stats" data-wdiag-stats></span>
    </div>
    <div class="w-diag-stage" data-wdiag-stage>
      <svg class="w-diag-svg" data-wdiag-svg xmlns="http://www.w3.org/2000/svg">
        <defs>
          <marker id="${escapeHtml(compId)}_arrow_end" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="#DE2626"></path>
          </marker>
          <marker id="${escapeHtml(compId)}_arrow_start" viewBox="0 0 10 10" refX="2" refY="5" markerWidth="6" markerHeight="6" orient="auto">
            <path d="M 10 1 L 0 5 L 10 9 z" fill="#DE2626"></path>
          </marker>
        </defs>
        <g data-wdiag-viewport>
          <g data-wdiag-territories></g>
          <g data-wdiag-lines></g>
          <g data-wdiag-shapes></g>
        </g>
      </svg>
      <div class="w-diag-node-popup" data-wdiag-popup>
        <div class="w-diag-popup-head">
          <span data-wdiag-popup-title>Element</span>
          <button type="button" class="w-diag-popup-close" data-wdiag-popup-close aria-label="Close">x</button>
        </div>
        <div class="w-diag-popup-body" data-wdiag-popup-body></div>
      </div>
    </div>
  </section>

  <section class="w-diag-pane" data-wdiag-pane="schema">
    <div class="w-diag-scroll-panel">
      <div class="w-diag-scroll-body">
        <div class="w-diag-card">
          <h3>Diagram Overview</h3>
          <div class="w-diag-kv" data-wdiag-meta></div>
        </div>
        <div class="w-diag-card">
          <h3>Inspected Element</h3>
          <div data-wdiag-inspected>Click any shape on the Diagram tab to inspect its metadata and custom fields.</div>
        </div>
        <div class="w-diag-card">
          <h3>Iframe Embed Code</h3>
          <pre class="w-diag-pre" data-wdiag-embed></pre>
          <div class="w-diag-card-actions">
            <button type="button" class="w-diag-btn" data-wdiag-copy="embed">Copy Iframe Code</button>
          </div>
        </div>
        <div class="w-diag-card">
          <h3>MFDB-140 BEJSON Schema</h3>
          <pre class="w-diag-pre" data-wdiag-schema></pre>
          <div class="w-diag-card-actions">
            <button type="button" class="w-diag-btn w-diag-btn--accent" data-wdiag-copy="schema">Copy Schema JSON</button>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="w-diag-pane" data-wdiag-pane="about">
    <div class="w-diag-scroll-panel">
      <div class="w-diag-scroll-body">
        <div class="w-diag-card">
          <h3>About This Component</h3>
          <p style="margin:0 0 8px 0;line-height:1.5;">Rendered from a validated <strong>Canvas_Diagrammer</strong> BEJSON 105 / MFDB-140 schema into a standalone zero-dependency HTML component.</p>
          <div class="w-diag-kv">
            <div><strong>Author:</strong> Elton Boehnen</div>
            <div><strong>Location:</strong> Roseburg, Oregon, United States</div>
            <div><strong>Standard:</strong> Portable Widget Contract (Release_Version 320)</div>
            <div><strong>License:</strong> PolyForm-Noncommercial-1.0.0</div>
            <div><strong>Email:</strong> boehnenelton2024@gmail.com</div>
            <div><strong>Web:</strong> boehnenelton2024.pages.dev</div>
            <div><strong>GitHub:</strong> github.com/boehnenelton</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <script>
  (function () {
    'use strict';
    const MODEL = ${payloadJson};
    const COMP_ID = ${safeJsonForScript(compId)};
    const root = document.getElementById(COMP_ID);
    if (!root) return;

    const stage = root.querySelector('[data-wdiag-stage]');
    const viewportG = root.querySelector('[data-wdiag-viewport]');
    const territoriesG = root.querySelector('[data-wdiag-territories]');
    const linesG = root.querySelector('[data-wdiag-lines]');
    const shapesG = root.querySelector('[data-wdiag-shapes]');

    function escHtml(val) {
      return String(val === undefined || val === null ? '' : val)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function resolveTerritoryColors(canvasTheme) {
      if (canvasTheme === 'light') {
        return {
          invertedTheme: 'dark',
          backdropFill: '#141414',
          backdropOpacity: 0.90,
          stroke: '#000000',
          badgeBg: '#000000',
          badgeText: '#FFFFFF',
          memberFill: '#1C1C1C',
          memberText: '#FFFFFF',
          memberStroke: '#FFFFFF'
        };
      }
      return {
        invertedTheme: 'light',
        backdropFill: '#F0F0F0',
        backdropOpacity: 0.90,
        stroke: '#FFFFFF',
        badgeBg: '#FFFFFF',
        badgeText: '#000000',
        memberFill: '#E8E8E8',
        memberText: '#000000',
        memberStroke: '#000000'
      };
    }

    function isPointInTerritory(t, x, y) {
      const w = Number(t.width || 256);
      const h = Number(t.height || w);
      if (t.kind === 'circle') {
        const r = Math.min(w, h) / 2;
        return Math.hypot(x - t.cx, y - t.cy) <= r;
      }
      return Math.abs(x - t.cx) <= w / 2 && Math.abs(y - t.cy) <= h / 2;
    }

    function findContainingTerritory(x, y) {
      const list = Array.isArray(MODEL.territories) ? MODEL.territories : [];
      for (let i = 0; i < list.length; i++) {
        if (isPointInTerritory(list[i], x, y)) return list[i];
      }
      return null;
    }
    const zoomLabel = root.querySelector('[data-wdiag-zoom]');
    const statsEl = root.querySelector('[data-wdiag-stats]');
    const popup = root.querySelector('[data-wdiag-popup]');
    const popupTitle = root.querySelector('[data-wdiag-popup-title]');
    const popupBody = root.querySelector('[data-wdiag-popup-body]');
    const metaEl = root.querySelector('[data-wdiag-meta]');
    const inspectedEl = root.querySelector('[data-wdiag-inspected]');
    const embedPre = root.querySelector('[data-wdiag-embed]');
    const schemaPre = root.querySelector('[data-wdiag-schema]');

    const SVG_NS = 'http://www.w3.org/2000/svg';
    let zoom = 1;
    let panX = 0;
    let panY = 0;
    let drag = null;
    const MIN_ZOOM = 0.2;
    const MAX_ZOOM = 3.0;

    function computeContentBounds() {
      if (!MODEL.shapes || MODEL.shapes.length === 0) {
        return { minX: 0, minY: 0, maxX: MODEL.meta.worldWidth || 1200, maxY: MODEL.meta.worldHeight || 800 };
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      MODEL.shapes.forEach(function (s) {
        const hw = (s.width || 64) / 2;
        const hh = (s.height || 64) / 2;
        if (s.cx - hw < minX) minX = s.cx - hw;
        if (s.cy - hh < minY) minY = s.cy - hh;
        if (s.cx + hw > maxX) maxX = s.cx + hw;
        if (s.cy + hh > maxY) maxY = s.cy + hh;
      });
      (MODEL.territories || []).forEach(function (t) {
        const hw = (t.width || 256) / 2;
        const hh = (t.height || t.width || 256) / 2;
        if (t.cx - hw < minX) minX = t.cx - hw;
        if (t.cy - hh < minY) minY = t.cy - hh;
        if (t.cx + hw > maxX) maxX = t.cx + hw;
        if (t.cy + hh > maxY) maxY = t.cy + hh;
      });
      const pad = 64;
      return {
        minX: Math.min(0, minX - pad),
        minY: Math.min(0, minY - pad),
        maxX: Math.max(MODEL.meta.worldWidth || 1200, maxX + pad),
        maxY: Math.max(MODEL.meta.worldHeight || 800, maxY + pad),
        tightMinX: minX,
        tightMinY: minY,
        tightMaxX: maxX,
        tightMaxY: maxY
      };
    }

    const bounds = computeContentBounds();

    function clampPan() {
      const vw = stage.clientWidth || 1;
      const vh = stage.clientHeight || 1;
      const minPanX = Math.round(vw / 2 - bounds.maxX * zoom);
      const maxPanX = Math.round(vw / 2 - bounds.minX * zoom);
      const minPanY = Math.round(vh / 2 - bounds.maxY * zoom);
      const maxPanY = Math.round(vh / 2 - bounds.minY * zoom);
      panX = Math.min(maxPanX, Math.max(minPanX, panX));
      panY = Math.min(maxPanY, Math.max(minPanY, panY));
    }

    function applyTransform() {
      clampPan();
      viewportG.setAttribute('transform', 'translate(' + panX + ',' + panY + ') scale(' + zoom + ')');
      if (zoomLabel) zoomLabel.textContent = Math.round(zoom * 100) + '%';
    }

    function fitView() {
      const vw = Math.max(100, stage.clientWidth || 800);
      const vh = Math.max(100, stage.clientHeight || 500);
      const mobileBottom = window.innerWidth <= 768 ? 160 : 40;
      const availH = Math.max(100, vh - mobileBottom);
      const x0 = bounds.tightMinX !== undefined ? bounds.tightMinX - 48 : 0;
      const y0 = bounds.tightMinY !== undefined ? bounds.tightMinY - 48 : 0;
      const cw = Math.max(120, (bounds.tightMaxX !== undefined ? bounds.tightMaxX + 48 : 800) - x0);
      const ch = Math.max(120, (bounds.tightMaxY !== undefined ? bounds.tightMaxY + 48 : 500) - y0);
      zoom = Math.min(1.5, Math.max(MIN_ZOOM, Math.min(vw / cw, availH / ch)));
      panX = Math.round((vw - cw * zoom) / 2 - x0 * zoom);
      panY = Math.round((availH - ch * zoom) / 2 - y0 * zoom);
      applyTransform();
    }

    function zoomCentered(nextZoom) {
      const clamped = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, nextZoom));
      const cx = (stage.clientWidth || 1) / 2;
      const cy = (stage.clientHeight || 1) / 2;
      const wx = (cx - panX) / zoom;
      const wy = (cy - panY) / zoom;
      zoom = clamped;
      panX = Math.round(cx - wx * zoom);
      panY = Math.round(cy - wy * zoom);
      applyTransform();
    }

    function showShapeInspector(shape) {
      const terr = findContainingTerritory(shape.cx, shape.cy);
      const fieldsHtml = (shape.customFields && shape.customFields.length > 0)
        ? '<div style="margin-top:6px;"><strong>Custom Fields:</strong><br>' +
          shape.customFields.map(function (f) { return escHtml(f.name) + ' (' + escHtml(f.type) + '): ' + escHtml(f.value); }).join('<br>') + '</div>'
        : '';
      const infoHtml =
        '<div><strong>Entity:</strong> ' + escHtml(shape.entityName) + ' (' + escHtml(shape.type) + ')</div>' +
        '<div><strong>Position:</strong> (' + Math.round(shape.cx) + ', ' + Math.round(shape.cy) + ') · ' + Math.round(shape.width) + 'x' + Math.round(shape.height) + '</div>' +
        (terr ? '<div><strong>Territory:</strong> ' + escHtml(terr.label || terr.id) + '</div>' : '') +
        (shape.context ? '<div style="margin-top:6px;"><strong>Context:</strong> ' + escHtml(shape.context) + '</div>' : '') +
        fieldsHtml;
      if (popupTitle) popupTitle.textContent = shape.label || shape.entityName;
      if (popupBody) popupBody.innerHTML = infoHtml;
      if (popup) popup.classList.add('w-diag-node-popup--open');
      if (inspectedEl) inspectedEl.innerHTML = '<strong>' + escHtml(shape.label || shape.entityName) + '</strong>' + infoHtml;
    }

    function renderDiagram() {
      const curTheme = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
      const tPal = resolveTerritoryColors(curTheme);
      if (territoriesG) {
        territoriesG.innerHTML = '';
        (MODEL.territories || []).forEach(function (t) {
          const w = Number(t.width || 256);
          const h = Number(t.height || w);
          const x = t.cx - w / 2;
          const y = t.cy - h / 2;
          const g = document.createElementNS(SVG_NS, 'g');
          g.setAttribute('data-territory-id', String(t.id));
          let bgEl;
          if (t.kind === 'circle') {
            bgEl = document.createElementNS(SVG_NS, 'circle');
            bgEl.setAttribute('cx', String(t.cx));
            bgEl.setAttribute('cy', String(t.cy));
            bgEl.setAttribute('r', String(Math.min(w, h) / 2));
          } else {
            bgEl = document.createElementNS(SVG_NS, 'rect');
            bgEl.setAttribute('x', String(x));
            bgEl.setAttribute('y', String(y));
            bgEl.setAttribute('width', String(w));
            bgEl.setAttribute('height', String(h));
          }
          bgEl.setAttribute('fill', tPal.backdropFill);
          bgEl.setAttribute('fill-opacity', String(tPal.backdropOpacity));
          bgEl.setAttribute('stroke', tPal.stroke);
          bgEl.setAttribute('stroke-width', '2');
          bgEl.setAttribute('stroke-dasharray', '8 4');
          g.appendChild(bgEl);

          const labelTxt = String(t.label || t.id || 'Territory');
          const badgeW = Math.max(96, labelTxt.length * 7.5 + 16);
          const badgeRect = document.createElementNS(SVG_NS, 'rect');
          badgeRect.setAttribute('x', String(t.kind === 'circle' ? t.cx - badgeW / 2 : x));
          badgeRect.setAttribute('y', String(y));
          badgeRect.setAttribute('width', String(badgeW));
          badgeRect.setAttribute('height', '22');
          badgeRect.setAttribute('fill', tPal.badgeBg);
          g.appendChild(badgeRect);

          const badgeText = document.createElementNS(SVG_NS, 'text');
          badgeText.setAttribute('x', String(t.kind === 'circle' ? t.cx : x + 8));
          badgeText.setAttribute('y', String(y + 11));
          badgeText.setAttribute('fill', tPal.badgeText);
          badgeText.setAttribute('font-family', '"Roboto Mono", monospace');
          badgeText.setAttribute('font-size', '11');
          badgeText.setAttribute('font-weight', '700');
          badgeText.setAttribute('text-anchor', t.kind === 'circle' ? 'middle' : 'start');
          badgeText.setAttribute('dominant-baseline', 'central');
          badgeText.textContent = labelTxt;
          g.appendChild(badgeText);
          territoriesG.appendChild(g);
        });
      }
      linesG.innerHTML = '';
      shapesG.innerHTML = '';

      MODEL.lines.forEach(function (l) {
        const lineEl = document.createElementNS(SVG_NS, 'line');
        lineEl.setAttribute('x1', String(l.srcX));
        lineEl.setAttribute('y1', String(l.srcY));
        lineEl.setAttribute('x2', String(l.dstX));
        lineEl.setAttribute('y2', String(l.dstY));
        lineEl.setAttribute('stroke', '#DE2626');
        lineEl.setAttribute('stroke-width', '2.5');
        if (l.flowMode === 'directed') {
          lineEl.setAttribute('marker-end', 'url(#' + COMP_ID + '_arrow_end)');
        } else if (l.flowMode === 'duplex') {
          lineEl.setAttribute('marker-start', 'url(#' + COMP_ID + '_arrow_start)');
          lineEl.setAttribute('marker-end', 'url(#' + COMP_ID + '_arrow_end)');
        }
        linesG.appendChild(lineEl);
      });

      MODEL.shapes.forEach(function (s) {
        const g = document.createElementNS(SVG_NS, 'g');
        g.setAttribute('class', 'w-diag-shape-group');
        g.setAttribute('transform', 'translate(' + s.cx + ',' + s.cy + ')');

        const sw = s.width || 64;
        const sh = s.height || 64;
        let shapeEl;
        if (s.type === 'circle') {
          shapeEl = document.createElementNS(SVG_NS, 'ellipse');
          shapeEl.setAttribute('cx', '0');
          shapeEl.setAttribute('cy', '0');
          shapeEl.setAttribute('rx', String(sw / 2));
          shapeEl.setAttribute('ry', String(sh / 2));
        } else if (s.type === 'diamond') {
          shapeEl = document.createElementNS(SVG_NS, 'rect');
          shapeEl.setAttribute('x', String(-sw / 2));
          shapeEl.setAttribute('y', String(-sh / 2));
          shapeEl.setAttribute('width', String(sw));
          shapeEl.setAttribute('height', String(sh));
          shapeEl.setAttribute('transform', 'rotate(45)');
        } else {
          shapeEl = document.createElementNS(SVG_NS, 'rect');
          shapeEl.setAttribute('x', String(-sw / 2));
          shapeEl.setAttribute('y', String(-sh / 2));
          shapeEl.setAttribute('width', String(sw));
          shapeEl.setAttribute('height', String(sh));
        }
        const inTerr = findContainingTerritory(s.cx, s.cy);
        shapeEl.setAttribute('class', 'w-diag-shape-outline');
        shapeEl.setAttribute('fill', inTerr ? tPal.memberFill : (s.color || '#D4D4D4'));
        shapeEl.setAttribute('stroke', inTerr ? tPal.memberStroke : '#000000');
        shapeEl.setAttribute('stroke-width', '2');
        g.appendChild(shapeEl);

        const textEl = document.createElementNS(SVG_NS, 'text');
        textEl.setAttribute('fill', inTerr ? tPal.memberText : (s.fontColor || '#000000'));
        textEl.setAttribute('font-family', '"Roboto Mono", monospace');
        textEl.setAttribute('font-size', '11');
        textEl.setAttribute('font-weight', '700');
        textEl.setAttribute('text-anchor', 'middle');
        textEl.setAttribute('dominant-baseline', 'central');
        const lines = Array.isArray(s.labelLines) && s.labelLines.length ? s.labelLines : [s.label || ''];
        const lineH = 13;
        const startY = -((lines.length - 1) * lineH) / 2;
        lines.forEach(function (ln, idx) {
          const ts = document.createElementNS(SVG_NS, 'tspan');
          ts.setAttribute('x', '0');
          ts.setAttribute('y', String(startY + idx * lineH));
          ts.textContent = ln;
          textEl.appendChild(ts);
        });
        g.appendChild(textEl);

        g.addEventListener('click', function (ev) {
          ev.stopPropagation();
          showShapeInspector(s);
        });
        shapesG.appendChild(g);
      });
    }

    function takeScreenshot() {
      const w = Math.max(1, stage.clientWidth || 800);
      const h = Math.max(1, stage.clientHeight || 500);
      const dpr = 2;
      const out = document.createElement('canvas');
      out.width = Math.floor(w * dpr);
      out.height = Math.floor(h * dpr);
      const c = out.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);
      const isDark = root.getAttribute('data-theme') !== 'light';
      c.fillStyle = isDark ? '#111111' : '#FFFFFF';
      c.fillRect(0, 0, w, h);
      c.save();
      c.translate(panX, panY);
      c.scale(zoom, zoom);

      function arrow(x1, y1, x2, y2) {
        const a = Math.atan2(y2 - y1, x2 - x1);
        c.fillStyle = '#DE2626';
        c.beginPath();
        c.moveTo(x2, y2);
        c.lineTo(x2 - 10 * Math.cos(a - Math.PI / 6), y2 - 10 * Math.sin(a - Math.PI / 6));
        c.lineTo(x2 - 10 * Math.cos(a + Math.PI / 6), y2 - 10 * Math.sin(a + Math.PI / 6));
        c.closePath();
        c.fill();
      }
      MODEL.lines.forEach(function (l) {
        c.strokeStyle = '#DE2626';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(l.srcX, l.srcY);
        c.lineTo(l.dstX, l.dstY);
        c.stroke();
        if (l.flowMode === 'directed' || l.flowMode === 'duplex') arrow(l.srcX, l.srcY, l.dstX, l.dstY);
        if (l.flowMode === 'duplex') arrow(l.dstX, l.dstY, l.srcX, l.srcY);
      });
      MODEL.shapes.forEach(function (s) {
        const sw = s.width || 64, sh = s.height || 64;
        c.save();
        c.translate(s.cx, s.cy);
        c.fillStyle = s.color || '#D4D4D4';
        c.strokeStyle = '#000000';
        c.lineWidth = 2;
        if (s.type === 'circle') {
          c.beginPath();
          c.ellipse(0, 0, sw / 2, sh / 2, 0, 0, Math.PI * 2);
          c.fill(); c.stroke();
        } else if (s.type === 'diamond') {
          c.save(); c.rotate(Math.PI / 4);
          c.fillRect(-sw / 2, -sh / 2, sw, sh); c.strokeRect(-sw / 2, -sh / 2, sw, sh);
          c.restore();
        } else {
          c.fillRect(-sw / 2, -sh / 2, sw, sh); c.strokeRect(-sw / 2, -sh / 2, sw, sh);
        }
        const lines = Array.isArray(s.labelLines) && s.labelLines.length ? s.labelLines : [s.label || ''];
        c.fillStyle = s.fontColor || '#000000';
        c.font = '700 11px "Roboto Mono", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const lineH = 13, startY = -((lines.length - 1) * lineH) / 2;
        lines.forEach(function (ln, idx) { c.fillText(ln, 0, startY + idx * lineH); });
        c.restore();
      });
      c.restore();
      const link = document.createElement('a');
      link.href = out.toDataURL('image/png');
      link.download = String(MODEL.meta.dbName || 'diagram').replace(/[^a-zA-Z0-9_-]+/g, '_') + '_screenshot.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    // Wire tabs
    root.querySelectorAll('[data-wdiag-tab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const target = btn.getAttribute('data-wdiag-tab');
        root.querySelectorAll('[data-wdiag-tab]').forEach(function (t) {
          t.setAttribute('aria-selected', t === btn ? 'true' : 'false');
        });
        root.querySelectorAll('[data-wdiag-pane]').forEach(function (p) {
          p.classList.toggle('w-diag-pane--active', p.getAttribute('data-wdiag-pane') === target);
        });
        if (target === 'diagram') applyTransform();
      });
    });

    // Wire toolbar actions
    root.querySelectorAll('[data-wdiag-act]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const act = btn.getAttribute('data-wdiag-act');
        if (act === 'fit') fitView();
        else if (act === 'zoom-in') zoomCentered(zoom * 1.25);
        else if (act === 'zoom-out') zoomCentered(zoom / 1.25);
        else if (act === 'reset') zoomCentered(1);
        else if (act === 'theme') {
          const next = root.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
          root.setAttribute('data-theme', next);
          renderDiagram();
        } else if (act === 'screenshot') takeScreenshot();
      });
    });

    // Wire popup close
    const closePopupBtn = root.querySelector('[data-wdiag-popup-close]');
    if (closePopupBtn) {
      closePopupBtn.addEventListener('click', function () {
        popup.classList.remove('w-diag-node-popup--open');
      });
    }

    // Pointer pan & wheel zoom
    stage.addEventListener('pointerdown', function (e) {
      if (e.button !== 0 || e.target.closest('[data-wdiag-popup]')) return;
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, px: panX, py: panY };
      stage.classList.add('w-diag-stage--dragging');
      try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag || drag.id !== e.pointerId) return;
      panX = Math.round(drag.px + (e.clientX - drag.sx));
      panY = Math.round(drag.py + (e.clientY - drag.sy));
      applyTransform();
    });
    function endDrag(e) {
      if (!drag || (e && drag.id !== e.pointerId)) return;
      drag = null;
      stage.classList.remove('w-diag-stage--dragging');
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      zoomCentered(zoom * (e.deltaY < 0 ? 1.12 : 1 / 1.12));
    }, { passive: false });

    // Populate Description & Schema tab
    if (statsEl) statsEl.textContent = MODEL.shapes.length + ' shapes · ' + MODEL.lines.length + ' lines' + ((MODEL.territories && MODEL.territories.length) ? (' · ' + MODEL.territories.length + ' territories') : '');
    if (metaEl) {
      metaEl.innerHTML =
        '<div><strong>Name:</strong> ' + MODEL.meta.dbName + '</div>' +
        '<div><strong>Anchor Mode:</strong> ' + MODEL.meta.anchorMode + '</div>' +
        '<div><strong>Canvas Mode:</strong> ' + MODEL.meta.canvasMode + '</div>' +
        '<div><strong>Theme:</strong> ' + MODEL.meta.theme + '</div>' +
        '<div><strong>Shapes:</strong> ' + MODEL.shapes.length + '</div>' +
        '<div><strong>Lines:</strong> ' + MODEL.lines.length + '</div>';
    }
    if (embedPre) {
      embedPre.textContent = '<iframe src="' + MODEL.meta.dbName + '.html" width="100%" height="560" style="border:0;" loading="lazy"></iframe>';
    }
    if (schemaPre) {
      schemaPre.textContent = JSON.stringify(MODEL.schema, null, 2);
    }
    root.querySelectorAll('[data-wdiag-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const which = btn.getAttribute('data-wdiag-copy');
        const txt = which === 'embed' ? (embedPre ? embedPre.textContent : '') : (schemaPre ? schemaPre.textContent : '');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(function () {
            const orig = btn.textContent;
            btn.textContent = 'Copied';
            setTimeout(function () { btn.textContent = orig; }, 1200);
          });
        }
      });
    });

    window.addEventListener('resize', applyTransform);
    renderDiagram();
    fitView();
  })();
  </script>
</div>`;

    if (fragmentOnly) {
      return componentMarkup + '\n';
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${escapedTitle} — Canvas Diagrammer Component</title>
  <link rel="icon" href="data:,">
  <style>
    html, body { margin: 0; padding: 0; width: 100%; height: 100%; overflow: hidden; background: #000000; }
  </style>
</head>
<body>
${componentMarkup}
</body>
</html>
`;
  }

  function renderDiagramFileToHtml(inputPath, outputPath, options) {
    if (!fs || !path || !DCore) {
      throw new Error('File-based rendering requires Node.js and Canvas Diagrammer core.');
    }
    const resolvedIn = path.resolve(inputPath);
    if (!fs.existsSync(resolvedIn)) {
      throw new Error(`Input diagram schema not found: ${resolvedIn}`);
    }
    const store = DCore.createDiagrammerStore();
    if (TerrLib && typeof TerrLib.createTerritoryStore === 'function' && typeof store.setTerritoryStore === 'function') {
      store.setTerritoryStore(TerrLib.createTerritoryStore({ enabled: true }));
    }
    DCore.loadDiagramStoreFromFileViaCore(resolvedIn, store);
    const html = renderDiagramComponentHtml(store, options);

    const baseName = path.basename(resolvedIn)
      .replace(/\.mfdb140\.bejson$/i, '')
      .replace(/\.mfdb132\.bejson$/i, '')
      .replace(/\.bejson$/i, '')
      .replace(/\.json$/i, '');
    const resolvedOut = outputPath
      ? path.resolve(outputPath)
      : path.join(path.dirname(resolvedIn), `${baseName}.component.html`);
    const outDir = path.dirname(resolvedOut);
    if (!fs.existsSync(outDir)) {
      fs.mkdirSync(outDir, { recursive: true });
    }
    const tmp = `${resolvedOut}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, html, 'utf8');
    fs.renameSync(tmp, resolvedOut);

    return {
      ok: true,
      inputPath: resolvedIn,
      outputPath: resolvedOut,
      title: (options && options.title) || store.state.dbName,
      shapeCount: store.state.shapes.length,
      lineCount: store.state.lines.length,
      territoryCount: (typeof store.getTerritoryStore === 'function' && store.getTerritoryStore())
        ? store.getTerritoryStore().getTerritories().length
        : 0,
      bytes: Buffer.byteLength(html, 'utf8')
    };
  }

  const Exports = {
    VERSION: VERSION,
    extractDiagramModel: extractDiagramModel,
    renderDiagramComponentHtml: renderDiagramComponentHtml,
    renderDiagramFileToHtml: renderDiagramFileToHtml
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Exports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_DIAGRAMMER_RENDERER = Exports;
  }
})();
