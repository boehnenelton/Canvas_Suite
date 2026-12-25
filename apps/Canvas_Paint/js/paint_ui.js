/**
 * Module:         paint_ui.js
 * Family:         Canvas_Paint
 * Description:    Zero-dependency Vanilla JS browser UI controller for Canvas_Paint.
 *                 Connects the BEHTML dual-toolbar shell and 32px animation timeline
 *                 directly to AnimCore, Brushes, Font, GifCodec, and GraphicsBridge
 *                 on top of immutable CanvasCore.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const Launcher = window.BEJSON_CANVAS_CORE_LAUNCHER || null;
  const Schemas = window.BEJSON_CANVAS_PAINT_SCHEMAS;
  const PaintCore = window.BEJSON_CANVAS_PAINT_CORE;
  const AnimCore = window.BEJSON_CANVAS_PAINT_ANIM;
  const GifCodec = window.BEJSON_CANVAS_PAINT_GIF;
  const GraphicsBridge = window.BEJSON_CANVAS_PAINT_GRAPHICS_BRIDGE;
  const LAUNCH_CFG = (Launcher && window.BEJSON_APP_CANVAS_CONFIG)
    ? Launcher.resolveLaunchConfig(window.BEJSON_APP_CANVAS_CONFIG)
    : null;

  const TOOLS = [
    { id: 'brush',      label: 'BRUSH' },
    { id: 'line',       label: 'LINE' },
    { id: 'rect',       label: 'RECT' },
    { id: 'circle',     label: 'CIRCLE' },
    { id: 'bucket',     label: 'BUCKET' },
    { id: 'scissor',    label: 'SCISSOR' },
    { id: 'paste',      label: 'PASTE' },
    { id: 'text',       label: 'TEXT' },
    { id: 'eyedropper', label: 'PICK' },
    { id: 'eraser',     label: 'ERASER' },
    { id: 'pan',        label: 'PAN' }
  ];

  const ui = {
    store: null,
    tool: 'brush',
    color: 1,
    brushType: 'round',
    brushSize: 1,
    shapeFill: true,
    lineDash: 0,
    bucketGlobal: false,
    scissorCopy: false,
    pasteTransparent: true,
    textValue: 'BEJSON',
    textScale: 1,
    clipboard: null,
    zoom: 6,
    panX: 32,
    panY: 32,
    showGrid: true,
    showOnion: false,
    showSchema: false,
    schemaTab: 'frame',
    playing: false,
    playTimer: null,
    undoStack: [],
    redoStack: [],
    drag: null
  };

  // DOM References
  const el = {
    status: document.getElementById('cp-menubar-status'),
    mainTools: document.getElementById('cp-maintools-track'),
    toolOpts: document.getElementById('cp-tooloptions-track'),
    stage: document.getElementById('cp-stage'),
    viewport: document.getElementById('cp-viewport'),
    pixelCanvas: document.getElementById('cp-pixel-canvas'),
    onionCanvas: document.getElementById('cp-onion-canvas'),
    overlayCanvas: document.getElementById('cp-overlay-canvas'),
    rulerX: document.getElementById('cp-ruler-x'),
    rulerY: document.getElementById('cp-ruler-y'),
    coordsHud: document.getElementById('cp-coords-hud'),
    zoomIn: document.getElementById('cp-zoom-in'),
    zoomOut: document.getElementById('cp-zoom-out'),
    checkGrid: document.getElementById('cp-check-grid'),
    checkOnion: document.getElementById('cp-check-onion'),
    checkSchema: document.getElementById('cp-check-schema'),
    panelSchema: document.getElementById('cp-panel-schema'),
    panelSchemaClose: document.getElementById('cp-panel-schema-close'),
    schemaPre: document.getElementById('cp-schema-pre'),
    schemaStatus: document.getElementById('cp-schema-status'),
    schemaCopy: document.getElementById('cp-schema-copy'),
    schemaDownload: document.getElementById('cp-schema-download'),
    tlPlay: document.getElementById('cp-tl-play'),
    tlPrev: document.getElementById('cp-tl-prev'),
    tlNext: document.getElementById('cp-tl-next'),
    tlCopyNext: document.getElementById('cp-tl-copy-next'),
    tlAddBlank: document.getElementById('cp-tl-add-blank'),
    tlDel: document.getElementById('cp-tl-del'),
    tlOnion: document.getElementById('cp-tl-onion'),
    tlDelay: document.getElementById('cp-tl-delay'),
    tlPills: document.getElementById('cp-tl-pills'),
    gate: document.getElementById('cp-startup-gate'),
    newName: document.getElementById('cp-new-name'),
    newPreset: document.getElementById('cp-new-preset'),
    newWidth: document.getElementById('cp-new-width'),
    newHeight: document.getElementById('cp-new-height'),
    newDelay: document.getElementById('cp-new-delay'),
    newBg: document.getElementById('cp-new-bg'),
    startupCreate: document.getElementById('cp-startup-create'),
    startupCancel: document.getElementById('cp-startup-cancel'),
    startupImport: document.getElementById('cp-startup-import'),
    startupError: document.getElementById('cp-startup-error'),
    fileInput: document.getElementById('cp-file-input'),
    toast: document.getElementById('cp-toast')
  };

  const pCtx = el.pixelCanvas.getContext('2d');
  const oCtx = el.onionCanvas.getContext('2d');
  const ovCtx = el.overlayCanvas.getContext('2d');

  let toastTimer = null;
  function notify(msg) {
    el.toast.textContent = msg;
    el.toast.classList.remove('be-hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.add('be-hidden'); }, 2200);
  }

  function clonePixels(grid) {
    const out = new Array(grid.length);
    for (let y = 0; y < grid.length; y++) out[y] = grid[y].slice();
    return out;
  }

  const MAX_UNDO_BYTES = 24 * 1024 * 1024;
  const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
  const MAX_OVERLAY_DIM = 4096;
  const MAX_EXPORT_PIXELS = 4194304;

  function safeFilename(raw) {
    const cleaned = String(raw || 'untitled_paint').replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^[._]+|[._]+$/g, '');
    return cleaned || 'untitled_paint';
  }

  function maxSafeZoom(w, h) {
    const dim = Math.max(1, w || 1, h || 1);
    return Math.max(1, Math.min(16, Math.floor(MAX_OVERLAY_DIM / dim)));
  }

  function computeSafeExportScale(w, h, desired) {
    let sc = Math.max(1, Math.min(8, Math.floor(desired || 1)));
    while (sc > 1 && (w * sc) * (h * sc) > MAX_EXPORT_PIXELS) sc--;
    return sc;
  }

  function estimateUndoBytes(stack) {
    let total = 0;
    for (let i = 0; i < stack.length; i++) {
      total += (stack[i].width * stack[i].height * 8);
    }
    return total;
  }

  function findFrameIndexById(frameId) {
    if (!ui.store || !frameId) return -1;
    const frames = ui.store.state.frames;
    for (let i = 0; i < frames.length; i++) {
      if (frames[i].id === frameId) return i;
    }
    return -1;
  }

  function pushUndo() {
    if (!ui.store) return;
    const st = ui.store.state;
    const fr = ui.store.getActiveFrame();
    ui.undoStack.push({
      frameId: fr.id,
      frameIndex: st.activeFrameIndex,
      width: st.width,
      height: st.height,
      pixels: clonePixels(fr.pixels)
    });
    while (ui.undoStack.length > 25 || (ui.undoStack.length > 1 && estimateUndoBytes(ui.undoStack) > MAX_UNDO_BYTES)) {
      ui.undoStack.shift();
    }
    ui.redoStack = [];
  }

  function applyHistorySnap(sourceStack, targetStack, label) {
    if (!ui.store || !sourceStack.length) { notify('Nothing to ' + label.toLowerCase()); return; }
    const st = ui.store.state;
    while (sourceStack.length) {
      const snap = sourceStack.pop();
      if (snap.width !== st.width || snap.height !== st.height) continue;
      if (!Array.isArray(snap.pixels) || snap.pixels.length !== st.height) continue;
      const targetIdx = findFrameIndexById(snap.frameId);
      if (targetIdx === -1) continue;
      ui.store.selectFrame(targetIdx);
      const curFr = ui.store.getActiveFrame();
      targetStack.push({
        frameId: curFr.id,
        frameIndex: targetIdx,
        width: st.width,
        height: st.height,
        pixels: clonePixels(curFr.pixels)
      });
      curFr.pixels = snap.pixels;
      renderAll();
      notify(label);
      return;
    }
    notify('No compatible history state to ' + label.toLowerCase());
  }

  function doUndo() { applyHistorySnap(ui.undoStack, ui.redoStack, 'Undo'); }
  function doRedo() { applyHistorySnap(ui.redoStack, ui.undoStack, 'Redo'); }

  /* ---------------------------------------------------------------------------
     Canvas Rendering, Pixel Grid, Onion Skin & Rulers
     --------------------------------------------------------------------------- */
  function drawPixelsToCanvas(ctx, pixels, w, h) {
    const img = ctx.createImageData(w, h);
    const data = img.data;
    let p = 0;
    for (let y = 0; y < h; y++) {
      const row = pixels[y];
      for (let x = 0; x < w; x++) {
        const entry = Schemas.PAINT_PALETTE[row[x]] || Schemas.PAINT_PALETTE[0];
        data[p++] = entry.rgb[0];
        data[p++] = entry.rgb[1];
        data[p++] = entry.rgb[2];
        data[p++] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  function renderCanvas() {
    if (!ui.store) return;
    const st = ui.store.state;
    const w = st.width;
    const h = st.height;

    if (el.pixelCanvas.width !== w || el.pixelCanvas.height !== h) {
      el.pixelCanvas.width = w;
      el.pixelCanvas.height = h;
      el.onionCanvas.width = w;
      el.onionCanvas.height = h;
    }

    drawPixelsToCanvas(pCtx, ui.store.getActiveFrame().pixels, w, h);

    if (ui.showOnion && st.frames.length > 1) {
      const prevIdx = (st.activeFrameIndex - 1 + st.frames.length) % st.frames.length;
      drawPixelsToCanvas(oCtx, st.frames[prevIdx].pixels, w, h);
      el.onionCanvas.classList.remove('be-hidden');
    } else {
      el.onionCanvas.classList.add('be-hidden');
    }

    const dispW = Math.round(w * ui.zoom);
    const dispH = Math.round(h * ui.zoom);
    el.viewport.style.width = dispW + 'px';
    el.viewport.style.height = dispH + 'px';
    el.viewport.style.transform = `translate(${Math.round(ui.panX)}px, ${Math.round(ui.panY)}px)`;
    el.pixelCanvas.style.width = dispW + 'px';
    el.pixelCanvas.style.height = dispH + 'px';
    el.onionCanvas.style.width = dispW + 'px';
    el.onionCanvas.style.height = dispH + 'px';

    renderOverlay(dispW, dispH);
    renderRulers();
  }

  function renderOverlay(dispW, dispH) {
    if (!ui.store) return;
    const st = ui.store.state;
    el.overlayCanvas.width = dispW;
    el.overlayCanvas.height = dispH;
    el.overlayCanvas.style.width = dispW + 'px';
    el.overlayCanvas.style.height = dispH + 'px';
    ovCtx.clearRect(0, 0, dispW, dispH);

    // Pixel grid when zoomed >= 4x
    if (ui.showGrid && ui.zoom >= 4) {
      ovCtx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      ovCtx.lineWidth = 1;
      ovCtx.beginPath();
      for (let x = 1; x < st.width; x++) {
        const px = Math.floor(x * ui.zoom) + 0.5;
        ovCtx.moveTo(px, 0);
        ovCtx.lineTo(px, dispH);
      }
      for (let y = 1; y < st.height; y++) {
        const py = Math.floor(y * ui.zoom) + 0.5;
        ovCtx.moveTo(0, py);
        ovCtx.lineTo(dispW, py);
      }
      ovCtx.stroke();
    }

    // Active drag preview (line / rect / circle / scissor)
    if (ui.drag && (ui.tool === 'line' || ui.tool === 'rect' || ui.tool === 'circle' || ui.tool === 'scissor')) {
      const d = ui.drag;
      ovCtx.strokeStyle = '#DE2626';
      ovCtx.lineWidth = 1.5;
      if (ui.tool === 'scissor') ovCtx.setLineDash([4, 3]);
      if (ui.tool === 'line') {
        ovCtx.beginPath();
        ovCtx.moveTo((d.x0 + 0.5) * ui.zoom, (d.y0 + 0.5) * ui.zoom);
        ovCtx.lineTo((d.x1 + 0.5) * ui.zoom, (d.y1 + 0.5) * ui.zoom);
        ovCtx.stroke();
      } else if (ui.tool === 'rect' || ui.tool === 'scissor') {
        const rx = Math.min(d.x0, d.x1) * ui.zoom;
        const ry = Math.min(d.y0, d.y1) * ui.zoom;
        const rw = (Math.abs(d.x1 - d.x0) + 1) * ui.zoom;
        const rh = (Math.abs(d.y1 - d.y0) + 1) * ui.zoom;
        ovCtx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);
      } else if (ui.tool === 'circle') {
        const r = Math.round(Math.hypot(d.x1 - d.x0, d.y1 - d.y0));
        ovCtx.beginPath();
        ovCtx.arc((d.x0 + 0.5) * ui.zoom, (d.y0 + 0.5) * ui.zoom, r * ui.zoom, 0, Math.PI * 2);
        ovCtx.stroke();
      }
      ovCtx.setLineDash([]);
    }
  }

  function renderRulers() {
    if (!ui.store) return;
    const st = ui.store.state;
    const rx = el.rulerX;
    const ry = el.rulerY;
    const rectStage = el.stage.getBoundingClientRect();
    rx.width = Math.max(1, Math.floor(rectStage.width));
    rx.height = 32;
    ry.width = 32;
    ry.height = Math.max(1, Math.floor(rectStage.height));

    const cx = rx.getContext('2d');
    const cy = ry.getContext('2d');
    cx.fillStyle = '#000000'; cx.fillRect(0, 0, rx.width, rx.height);
    cy.fillStyle = '#000000'; cy.fillRect(0, 0, ry.width, ry.height);
    cx.fillStyle = '#FFFFFF'; cx.strokeStyle = '#666666'; cx.font = '10px monospace';
    cy.fillStyle = '#FFFFFF'; cy.strokeStyle = '#666666'; cy.font = '10px monospace';

    const step = ui.zoom >= 8 ? 4 : (ui.zoom >= 3 ? 8 : 16);
    for (let x = 0; x <= st.width; x += step) {
      const px = Math.round(ui.panX + x * ui.zoom) + 0.5;
      if (px < 0 || px > rx.width) continue;
      cx.beginPath(); cx.moveTo(px, 20); cx.lineTo(px, 32); cx.stroke();
      cx.fillText(String(x), px + 2, 14);
    }
    for (let y = 0; y <= st.height; y += step) {
      const py = Math.round(ui.panY + y * ui.zoom) + 0.5;
      if (py < 0 || py > ry.height) continue;
      cy.beginPath(); cy.moveTo(20, py); cy.lineTo(32, py); cy.stroke();
      cy.fillText(String(y), 2, py + 9);
    }
  }

  function centerCanvas() {
    if (!ui.store) return;
    const st = ui.store.state;
    const r = el.stage.getBoundingClientRect();
    const availW = Math.max(64, (r.width || 640) - 48);
    const availH = Math.max(64, (r.height || 480) - 48);
    const maxZ = maxSafeZoom(st.width, st.height);
    const fitZoom = Math.max(1, Math.min(12, maxZ, Math.floor(Math.min(availW / st.width, availH / st.height))));
    ui.zoom = fitZoom;
    ui.panX = Math.floor(((r.width || 640) - st.width * ui.zoom) / 2);
    ui.panY = Math.floor(((r.height || 480) - st.height * ui.zoom) / 2);
    renderCanvas();
  }

  /* ---------------------------------------------------------------------------
     Toolbars, Timeline & Live Schema Panel
     --------------------------------------------------------------------------- */
  function renderMainTools() {
    el.mainTools.innerHTML = '';
    TOOLS.forEach(function (t) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cp-tool-btn' + (ui.tool === t.id ? ' cp-tool-btn--active' : '');
      btn.textContent = t.label;
      btn.onclick = function () {
        ui.tool = t.id;
        el.stage.classList.toggle('cp-stage--pan', ui.tool === 'pan');
        renderMainTools();
        renderToolOptions();
      };
      el.mainTools.appendChild(btn);
    });
  }

  function renderToolOptions() {
    el.toolOpts.innerHTML = '';

    // Always show 0-9 Color Chamber on Row 2
    const palWrap = document.createElement('div');
    palWrap.className = 'cp-palette-strip';
    Schemas.PAINT_PALETTE.forEach(function (entry) {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'cp-swatch' + (ui.color === entry.index ? ' cp-swatch--active' : '');
      sw.style.backgroundColor = entry.hex;
      sw.style.color = (entry.index === 0 || entry.index === 3 || entry.index === 4) ? '#000000' : '#FFFFFF';
      sw.title = `[${entry.index}] ${entry.name} (${entry.hex})`;
      sw.textContent = String(entry.index);
      sw.onclick = function () {
        ui.color = entry.index;
        if (ui.store) ui.store.state.activeColor = entry.index;
        renderToolOptions();
      };
      palWrap.appendChild(sw);
    });
    el.toolOpts.appendChild(palWrap);

    function addGroup(buildFn) {
      const g = document.createElement('div');
      g.className = 'cp-opt-group';
      buildFn(g);
      el.toolOpts.appendChild(g);
    }

    if (ui.tool === 'brush' || ui.tool === 'line' || ui.tool === 'eraser') {
      if (ui.tool !== 'eraser') {
        addGroup(function (g) {
          g.innerHTML = '<span class="cp-opt-label">TYPE</span>';
          const sel = document.createElement('select');
          sel.className = 'cp-opt-select';
          ['pixel', 'round', 'square', 'spray', 'calligraphy'].forEach(function (bt) {
            const opt = document.createElement('option');
            opt.value = bt; opt.textContent = bt; opt.selected = (ui.brushType === bt);
            sel.appendChild(opt);
          });
          sel.onchange = function () { ui.brushType = sel.value; };
          g.appendChild(sel);
        });
      }
      addGroup(function (g) {
        g.innerHTML = '<span class="cp-opt-label">SIZE</span>';
        const inp = document.createElement('input');
        inp.type = 'number'; inp.min = '1'; inp.max = '32'; inp.value = String(ui.brushSize);
        inp.className = 'cp-opt-input cp-opt-input--num';
        inp.onchange = function () { ui.brushSize = Math.max(1, Math.min(32, parseInt(inp.value, 10) || 1)); };
        g.appendChild(inp);
      });
    }

    if (ui.tool === 'line') {
      addGroup(function (g) {
        g.innerHTML = '<span class="cp-opt-label">DASH</span>';
        const inp = document.createElement('input');
        inp.type = 'number'; inp.min = '0'; inp.max = '32'; inp.value = String(ui.lineDash);
        inp.className = 'cp-opt-input cp-opt-input--num';
        inp.onchange = function () { ui.lineDash = Math.max(0, parseInt(inp.value, 10) || 0); };
        g.appendChild(inp);
      });
    }

    if (ui.tool === 'rect' || ui.tool === 'circle') {
      addGroup(function (g) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-tool-btn' + (ui.shapeFill ? ' cp-tool-btn--active' : '');
        btn.textContent = ui.shapeFill ? 'FILL: ON' : 'OUTLINE';
        btn.onclick = function () { ui.shapeFill = !ui.shapeFill; renderToolOptions(); };
        g.appendChild(btn);
      });
    }

    if (ui.tool === 'bucket') {
      addGroup(function (g) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-tool-btn' + (ui.bucketGlobal ? ' cp-tool-btn--active' : '');
        btn.textContent = ui.bucketGlobal ? 'GLOBAL REPLACE' : '4-CONNECTED FILL';
        btn.onclick = function () { ui.bucketGlobal = !ui.bucketGlobal; renderToolOptions(); };
        g.appendChild(btn);
      });
    }

    if (ui.tool === 'scissor') {
      addGroup(function (g) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-tool-btn' + (ui.scissorCopy ? ' cp-tool-btn--active' : '');
        btn.textContent = ui.scissorCopy ? 'MODE: COPY' : 'MODE: CUT';
        btn.onclick = function () { ui.scissorCopy = !ui.scissorCopy; renderToolOptions(); };
        g.appendChild(btn);
      });
    }

    if (ui.tool === 'paste') {
      addGroup(function (g) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'cp-tool-btn' + (ui.pasteTransparent ? ' cp-tool-btn--active' : '');
        btn.textContent = ui.pasteTransparent ? 'SKIP WHITE(0): ON' : 'OPAQUE PASTE';
        btn.onclick = function () { ui.pasteTransparent = !ui.pasteTransparent; renderToolOptions(); };
        g.appendChild(btn);
        const info = document.createElement('span');
        info.className = 'cp-opt-label';
        info.textContent = ui.clipboard ? `CLIP ${ui.clipboard[0].length}x${ui.clipboard.length}` : 'CLIPBOARD EMPTY';
        g.appendChild(info);
      });
    }

    if (ui.tool === 'text') {
      addGroup(function (g) {
        g.innerHTML = '<span class="cp-opt-label">TEXT</span>';
        const inp = document.createElement('input');
        inp.type = 'text'; inp.value = ui.textValue;
        inp.className = 'cp-opt-input cp-opt-input--text';
        inp.oninput = function () { ui.textValue = inp.value; };
        g.appendChild(inp);
        const sc = document.createElement('input');
        sc.type = 'number'; sc.min = '1'; sc.max = '8'; sc.value = String(ui.textScale);
        sc.className = 'cp-opt-input cp-opt-input--num';
        sc.title = 'Font Scale';
        sc.onchange = function () { ui.textScale = Math.max(1, Math.min(8, parseInt(sc.value, 10) || 1)); };
        g.appendChild(sc);
      });
    }
  }

  function renderTimeline() {
    if (!ui.store) return;
    const st = ui.store.state;
    const active = ui.store.getActiveFrame();
    el.tlDelay.value = String(active.delayMs);
    el.tlPlay.textContent = ui.playing ? 'PAUSE' : 'PLAY';
    el.tlPlay.classList.toggle('cp-tool-btn--active', ui.playing);
    el.tlOnion.classList.toggle('cp-tool-btn--active', ui.showOnion);

    el.tlPills.innerHTML = '';
    st.frames.forEach(function (fr, idx) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cp-frame-pill' + (idx === st.activeFrameIndex ? ' cp-frame-pill--active' : '');
      btn.textContent = `#${idx} (${fr.delayMs}ms)`;
      btn.onclick = function () {
        stopPlayback();
        ui.store.selectFrame(idx);
        renderAll();
      };
      el.tlPills.appendChild(btn);
    });

    const totalMs = st.frames.reduce(function (a, f) { return a + f.delayMs; }, 0);
    el.status.textContent = `${st.dbName} · ${st.width}x${st.height} · F${st.activeFrameIndex}/${st.frames.length - 1} (${totalMs}ms)`;
    el.checkGrid.textContent = ui.showGrid ? '✓' : '';
    el.checkOnion.textContent = ui.showOnion ? '✓' : '';
    el.checkSchema.textContent = ui.showSchema ? '✓' : '';
  }

  function getActiveSchemaText() {
    if (!ui.store) return '';
    if (ui.schemaTab === 'frame') {
      const doc = ui.store.buildFramePixelDoc(ui.store.state.activeFrameIndex, { standalone: true });
      return PaintCore.serializePixelEntityDoc(doc);
    }
    if (ui.schemaTab === 'mfdb') {
      return JSON.stringify(ui.store.exportMfdb140Object(), null, 2);
    }
    return JSON.stringify(GraphicsBridge.buildGraphicsTimeline105a(ui.store), null, 2);
  }

  function renderSchemaPanel() {
    if (!ui.showSchema || !ui.store) return;
    try {
      const text = getActiveSchemaText();
      el.schemaPre.textContent = text.length > 180000 ? (text.slice(0, 180000) + '\n... [truncated preview; Export downloads full schema]') : text;
      el.schemaStatus.textContent = 'VALID BEJSON';
    } catch (err) {
      el.schemaPre.textContent = 'Preview error: ' + err.message;
      el.schemaStatus.textContent = 'LIMIT';
    }
  }

  function renderAll() {
    renderCanvas();
    renderTimeline();
    renderSchemaPanel();
  }

  /* ---------------------------------------------------------------------------
     Playback Loop
     --------------------------------------------------------------------------- */
  function stopPlayback() {
    ui.playing = false;
    if (ui.playTimer) { clearTimeout(ui.playTimer); ui.playTimer = null; }
  }

  function stepPlayback() {
    if (!ui.playing || !ui.store || ui.store.state.frames.length <= 1) {
      stopPlayback();
      renderTimeline();
      return;
    }
    const delay = ui.store.getActiveFrame().delayMs || 100;
    ui.playTimer = setTimeout(function () {
      if (!ui.playing) return;
      ui.store.nextFrame();
      renderCanvas();
      renderTimeline();
      stepPlayback();
    }, delay);
  }

  function togglePlayback() {
    if (!ui.store || ui.store.state.frames.length <= 1) {
      notify('Add at least 2 frames to play animation');
      return;
    }
    if (ui.playing) {
      stopPlayback();
      renderTimeline();
    } else {
      ui.playing = true;
      renderTimeline();
      stepPlayback();
    }
  }

  /* ---------------------------------------------------------------------------
     Pointer Interaction on Pixel Stage
     --------------------------------------------------------------------------- */
  function clientToPixel(clientX, clientY) {
    const r = el.stage.getBoundingClientRect();
    const px = Math.floor((clientX - r.left - ui.panX) / ui.zoom);
    const py = Math.floor((clientY - r.top - ui.panY) / ui.zoom);
    return { x: px, y: py };
  }

  function updateHud(x, y) {
    if (!ui.store) return;
    const st = ui.store.state;
    let val = '-';
    if (x >= 0 && x < st.width && y >= 0 && y < st.height) {
      val = String(ui.store.getActiveFrame().pixels[y][x]);
    }
    el.coordsHud.textContent = `X: ${x}  Y: ${y}  VAL: ${val}  ZOOM: ${ui.zoom}x`;
  }

  el.stage.addEventListener('pointerdown', function (e) {
    if (!ui.store) return;
    if (e.button !== undefined && e.button !== 0 && e.button !== 1) return;
    stopPlayback();
    try { if (el.stage.setPointerCapture) el.stage.setPointerCapture(e.pointerId); } catch (_) {}

    if (ui.tool === 'pan' || e.button === 1) {
      ui.drag = { mode: 'pan', startX: e.clientX, startY: e.clientY, origPanX: ui.panX, origPanY: ui.panY };
      el.stage.classList.add('cp-stage--panning');
      return;
    }

    const pt = clientToPixel(e.clientX, e.clientY);
    const st = ui.store.state;

    if (ui.tool === 'eyedropper') {
      if (pt.x >= 0 && pt.x < st.width && pt.y >= 0 && pt.y < st.height) {
        ui.color = ui.store.getPixel(pt.x, pt.y);
        ui.store.state.activeColor = ui.color;
        renderToolOptions();
        notify(`Picked [${ui.color}] ${Schemas.PAINT_PALETTE[ui.color].name}`);
      }
      return;
    }

    if (ui.tool === 'bucket') {
      if (pt.x >= 0 && pt.x < st.width && pt.y >= 0 && pt.y < st.height) {
        pushUndo();
        ui.store.bucketFill(pt.x, pt.y, ui.color, { global: ui.bucketGlobal });
        renderAll();
      }
      return;
    }

    if (ui.tool === 'paste') {
      if (!ui.clipboard) { notify('Clipboard empty — use Scissor first'); return; }
      pushUndo();
      ui.store.pasteRegion(pt.x, pt.y, ui.clipboard, { transparent: ui.pasteTransparent ? 0 : undefined });
      renderAll();
      notify(`Pasted at (${pt.x}, ${pt.y})`);
      return;
    }

    if (ui.tool === 'text') {
      if (!ui.textValue) return;
      pushUndo();
      ui.store.paintText(pt.x, pt.y, ui.textValue, { color: ui.color, scale: ui.textScale });
      renderAll();
      return;
    }

    if (ui.tool === 'brush' || ui.tool === 'eraser') {
      pushUndo();
      const bOpts = {
        brush: ui.tool === 'eraser' ? 'eraser' : ui.brushType,
        color: ui.tool === 'eraser' ? 0 : ui.color,
        size: ui.brushSize
      };
      ui.store.paintDot(pt.x, pt.y, bOpts);
      ui.drag = { mode: 'draw', lastX: pt.x, lastY: pt.y, bOpts: bOpts };
      renderCanvas();
      return;
    }

    // Line / Rect / Circle / Scissor drag start
    ui.drag = { mode: 'shape', x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y };
    renderCanvas();
  });

  el.stage.addEventListener('pointermove', function (e) {
    if (!ui.store) return;
    const pt = clientToPixel(e.clientX, e.clientY);
    updateHud(pt.x, pt.y);
    if (!ui.drag) return;

    if (ui.drag.mode === 'pan') {
      ui.panX = ui.drag.origPanX + (e.clientX - ui.drag.startX);
      ui.panY = ui.drag.origPanY + (e.clientY - ui.drag.startY);
      renderCanvas();
      return;
    }

    if (ui.drag.mode === 'draw') {
      if (pt.x !== ui.drag.lastX || pt.y !== ui.drag.lastY) {
        ui.store.paintLine(ui.drag.lastX, ui.drag.lastY, pt.x, pt.y, ui.drag.bOpts);
        ui.drag.lastX = pt.x;
        ui.drag.lastY = pt.y;
        renderCanvas();
      }
      return;
    }

    if (ui.drag.mode === 'shape') {
      ui.drag.x1 = pt.x;
      ui.drag.y1 = pt.y;
      renderOverlay(el.overlayCanvas.width, el.overlayCanvas.height);
    }
  });

  el.stage.addEventListener('pointerup', function () {
    if (!ui.drag || !ui.store) return;
    const d = ui.drag;
    ui.drag = null;
    el.stage.classList.remove('cp-stage--panning');

    if (d.mode === 'draw') {
      renderSchemaPanel();
      return;
    }

    if (d.mode === 'shape') {
      if (ui.tool === 'line') {
        pushUndo();
        ui.store.paintLine(d.x0, d.y0, d.x1, d.y1, {
          brush: ui.brushType, color: ui.color, size: ui.brushSize, dash: ui.lineDash
        });
      } else if (ui.tool === 'rect') {
        pushUndo();
        const rx = Math.min(d.x0, d.x1);
        const ry = Math.min(d.y0, d.y1);
        const rw = Math.abs(d.x1 - d.x0) + 1;
        const rh = Math.abs(d.y1 - d.y0) + 1;
        ui.store.paintRect(rx, ry, rw, rh, { color: ui.color, fill: ui.shapeFill, size: ui.brushSize });
      } else if (ui.tool === 'circle') {
        pushUndo();
        const r = Math.round(Math.hypot(d.x1 - d.x0, d.y1 - d.y0));
        ui.store.paintCircle(d.x0, d.y0, r, { color: ui.color, fill: ui.shapeFill, size: ui.brushSize });
      } else if (ui.tool === 'scissor') {
        try {
          if (!ui.scissorCopy) pushUndo();
          const res = ui.store.scissorRegion(d.x0, d.y0, d.x1, d.y1, { copy: ui.scissorCopy });
          ui.clipboard = res.pixels;
          ui.tool = 'paste';
          renderMainTools();
          renderToolOptions();
          notify(`${ui.scissorCopy ? 'Copied' : 'Cut'} ${res.width}x${res.height} -> switched to PASTE`);
        } catch (err) {
          notify('Scissor failed: ' + err.message);
        }
      }
      renderAll();
    }
  });

  el.stage.addEventListener('pointercancel', function () {
    ui.drag = null;
    el.stage.classList.remove('cp-stage--panning');
    if (ui.store) renderOverlay(el.overlayCanvas.width, el.overlayCanvas.height);
  });

  el.stage.addEventListener('wheel', function (e) {
    if (!ui.store) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const maxZ = maxSafeZoom(ui.store.state.width, ui.store.state.height);
    ui.zoom = Math.max(1, Math.min(maxZ, ui.zoom + delta));
    renderCanvas();
  }, { passive: false });

  /* ---------------------------------------------------------------------------
     File Download & Schema Import Helpers
     --------------------------------------------------------------------------- */
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportActiveFramePng(scale) {
    const st = ui.store.state;
    const sc = computeSafeExportScale(st.width, st.height, scale || 4);
    const tmpC = document.createElement('canvas');
    tmpC.width = st.width * sc;
    tmpC.height = st.height * sc;
    const ctx = tmpC.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(el.pixelCanvas, 0, 0, tmpC.width, tmpC.height);
    tmpC.toBlob(function (blob) {
      if (!blob) { notify('PNG export failed (canvas too large)'); return; }
      downloadBlob(blob, `${safeFilename(st.dbName)}_frame_${String(st.activeFrameIndex).padStart(4, '0')}.png`);
      notify(`Exported PNG (${sc}x)`);
    }, 'image/png');
  }

  function handleSchemaImportText(rawText, filename) {
    stopPlayback();
    const parsed = JSON.parse(rawText);
    const fNames = Array.isArray(parsed && parsed.Fields) ? parsed.Fields.map(function (f) { return f && f.name; }) : [];
    const isMfdb = fNames.indexOf('Relative_Path') !== -1 && fNames.indexOf('File_Content') !== -1;

    if (isMfdb) {
      // Try animation MFDB-140 first
      const animCheck = AnimCore.validateAnimPackage(parsed);
      if (animCheck.valid) {
        const store = AnimCore.createAnimStore();
        const res = store.importMfdb140(parsed);
        if (!res.ok) throw new Error(res.errors.join(' | '));
        ui.store = store;
        ui.undoStack = [];
        ui.redoStack = [];
        closeGate();
        centerCanvas();
        renderAll();
        notify(`Imported animation (${res.frameCount} frames)`);
        return;
      }
      // Fallback: single-frame Canvas_Paint MFDB-140
      const tmpPaint = PaintCore.createPaintStore({ width: 1, height: 1 });
      const pRes = tmpPaint.importSchemaAuto(parsed, filename);
      if (!pRes.ok) throw new Error(pRes.errors.join(' | '));
      const store = AnimCore.createAnimStore({
        name: tmpPaint.state.dbName,
        width: tmpPaint.state.width,
        height: tmpPaint.state.height,
        bgColor: tmpPaint.state.bgColor
      });
      store.state.frames[0].pixels = clonePixels(tmpPaint.state.pixels);
      ui.store = store;
      ui.undoStack = [];
      ui.redoStack = [];
      closeGate();
      centerCanvas();
      renderAll();
      notify(`Imported single-frame MFDB-140 (${store.state.width}x${store.state.height})`);
      return;
    }

    // Standalone BEJSON 105 pixel schema
    const tmpPaint = PaintCore.createPaintStore({ width: 1, height: 1 });
    const pRes = tmpPaint.importPixelSchema(parsed, filename.replace(/\.bejson$|\.json$/i, ''));
    if (!pRes.ok) throw new Error(pRes.errors.join(' | '));
    const store = AnimCore.createAnimStore({
      name: tmpPaint.state.dbName,
      width: tmpPaint.state.width,
      height: tmpPaint.state.height
    });
    store.state.frames[0].pixels = clonePixels(tmpPaint.state.pixels);
    ui.store = store;
    ui.undoStack = [];
    ui.redoStack = [];
    closeGate();
    centerCanvas();
    renderAll();
    notify(`Imported BEJSON 105 pixel schema (${store.state.width}x${store.state.height})`);
  }

  /* ---------------------------------------------------------------------------
     Menus, Modals & Keyboard Shortcuts
     --------------------------------------------------------------------------- */
  function closeAllMenus() {
    document.querySelectorAll('.be-menubar__item.be-menubar__item--open').forEach(function (item) {
      item.classList.remove('be-menubar__item--open');
      const trig = item.querySelector('.be-menubar__trigger');
      if (trig) trig.setAttribute('aria-expanded', 'false');
    });
  }

  function openGate(allowCancel) {
    el.startupError.classList.add('be-hidden');
    el.startupCancel.classList.toggle('be-hidden', !allowCancel);
    el.gate.classList.remove('be-hidden');
  }

  function closeGate() {
    el.gate.classList.add('be-hidden');
  }

  function handleAction(action) {
    closeAllMenus();
    if (action === 'file:new') { openGate(Boolean(ui.store)); return; }
    if (action === 'file:import') { el.fileInput.value = ''; el.fileInput.click(); return; }
    if (!ui.store) return;
    const st = ui.store.state;

    const baseName = safeFilename(st.dbName);
    switch (action) {
      case 'file:export-mfdb': {
        try {
          const pkg = ui.store.exportMfdb140Object();
          downloadBlob(new Blob([JSON.stringify(pkg, null, 2) + '\n'], { type: 'application/json' }), `${baseName}.anim.mfdb140.bejson`);
          notify('Exported MFDB-140 package');
        } catch (err) { notify('MFDB export failed: ' + err.message); }
        break;
      }
      case 'file:export-frame-schema': {
        try {
          const doc = ui.store.buildFramePixelDoc(st.activeFrameIndex, { standalone: true });
          downloadBlob(new Blob([PaintCore.serializePixelEntityDoc(doc)], { type: 'application/json' }), `${baseName}_frame_${st.activeFrameIndex}.bejson`);
          notify('Exported Frame 105 schema');
        } catch (err) { notify('Schema export failed: ' + err.message); }
        break;
      }
      case 'file:export-png':
        try { exportActiveFramePng(4); } catch (err) { notify('PNG export failed: ' + err.message); }
        break;
      case 'file:export-gif': {
        try {
          const sc = computeSafeExportScale(st.width, st.height, 4);
          const bytes = GifCodec.encodeAnimationToGifBuffer(st.frames, st.width, st.height, { loopCount: st.loopCount, scale: sc });
          downloadBlob(new Blob([bytes], { type: 'image/gif' }), `${baseName}.gif`);
          notify(`Exported GIF89a (${st.frames.length} frames, ${sc}x)`);
        } catch (err) { notify('GIF export failed: ' + err.message); }
        break;
      }
      case 'file:export-graphics': {
        try {
          const doc = GraphicsBridge.buildGraphicsTimeline105a(ui.store);
          downloadBlob(new Blob([JSON.stringify(doc, null, 2) + '\n'], { type: 'application/json' }), `${baseName}_timeline.105a.bejson`);
          notify('Exported Lib_JS/Graphics 105a timeline');
        } catch (err) { notify('105a export failed: ' + err.message); }
        break;
      }
      case 'file:export-svg': {
        try {
          const svg = GraphicsBridge.buildAnimatedSmilSvg(ui.store);
          downloadBlob(new Blob([svg], { type: 'image/svg+xml' }), `${baseName}.svg`);
          notify('Exported SMIL Animated SVG');
        } catch (err) { notify('SVG export failed: ' + err.message); }
        break;
      }
      case 'file:export-stage': {
        try {
          const html = GraphicsBridge.buildSpriteAnimationStageHtml(ui.store);
          downloadBlob(new Blob([html], { type: 'text/html' }), `${baseName}_stage.html`);
          notify('Exported Sprite Stage HTML');
        } catch (err) { notify('Stage HTML export failed: ' + err.message); }
        break;
      }
      case 'edit:undo': doUndo(); break;
      case 'edit:redo': doRedo(); break;
      case 'edit:clear':
        pushUndo();
        ui.store.clearActiveFrame(st.bgColor);
        renderAll();
        notify('Cleared active frame');
        break;
      case 'edit:resize': {
        const dims = window.prompt('Enter new WIDTHxHEIGHT (1..1024, e.g. 64x64):', `${st.width}x${st.height}`);
        if (!dims) return;
        const m = dims.trim().match(/^(\d+)\s*[xX,]\s*(\d+)$/);
        if (!m) { notify('Invalid format. Use WxH.'); return; }
        const nw = Number(m[1]);
        const nh = Number(m[2]);
        if (nw < 1 || nw > 1024 || nh < 1 || nh > 1024) {
          notify('Dimensions must be between 1 and 1024.');
          return;
        }
        try {
          stopPlayback();
          ui.store.resizeAllFrames(nw, nh, st.bgColor);
          ui.undoStack = [];
          ui.redoStack = [];
          centerCanvas();
          renderAll();
          notify(`Resized all frames to ${nw}x${nh}`);
        } catch (err) { notify('Resize failed: ' + err.message); }
        break;
      }
      case 'view:grid': ui.showGrid = !ui.showGrid; renderAll(); break;
      case 'view:onion': ui.showOnion = !ui.showOnion; renderAll(); break;
      case 'view:schema':
        ui.showSchema = !ui.showSchema;
        el.panelSchema.classList.toggle('be-hidden', !ui.showSchema);
        renderAll();
        break;
      case 'view:fit': centerCanvas(); break;
      case 'frame:copy-next':
        stopPlayback();
        ui.store.duplicateFrame(st.activeFrameIndex);
        renderAll();
        notify(`Copied -> active frame #${st.activeFrameIndex}`);
        break;
      case 'frame:add-blank':
        stopPlayback();
        ui.store.addFrame({ copyFrom: false });
        renderAll();
        notify(`Added blank frame #${st.activeFrameIndex}`);
        break;
      case 'frame:delete':
        stopPlayback();
        try {
          ui.store.deleteFrame(st.activeFrameIndex);
          renderAll();
          notify('Deleted frame');
        } catch (e) { notify(e.message); }
        break;
      case 'frame:play': togglePlayback(); break;
    }
  }

  /* ---------------------------------------------------------------------------
     Wire Up DOM Events & Bootstrap Startup Gate
     --------------------------------------------------------------------------- */
  function init() {
    // Populate Size Presets & BG Palette in Startup Modal
    const customOpt = document.createElement('option');
    customOpt.value = ''; customOpt.textContent = '-- Custom W x H --';
    el.newPreset.appendChild(customOpt);
    Schemas.CANVAS_SIZE_PRESETS.forEach(function (p) {
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = `${p.id} (${p.width}x${p.height})`;
      if (p.id === 'sprite') opt.selected = true;
      el.newPreset.appendChild(opt);
    });
    el.newPreset.onchange = function () {
      const p = Schemas.getCanvasSizePreset(el.newPreset.value);
      if (p) { el.newWidth.value = String(p.width); el.newHeight.value = String(p.height); }
    };

    Schemas.PAINT_PALETTE.forEach(function (c) {
      const opt = document.createElement('option');
      opt.value = String(c.index);
      opt.textContent = `[${c.index}] ${c.name} (${c.hex})`;
      el.newBg.appendChild(opt);
    });

    // Menu bar triggers
    document.querySelectorAll('.be-menubar__trigger').forEach(function (trig) {
      trig.onclick = function (e) {
        e.stopPropagation();
        const item = trig.parentElement;
        const wasOpen = item.classList.contains('be-menubar__item--open');
        closeAllMenus();
        if (!wasOpen) {
          item.classList.add('be-menubar__item--open');
          trig.setAttribute('aria-expanded', 'true');
        }
      };
    });
    document.querySelectorAll('[data-action]').forEach(function (btn) {
      btn.onclick = function () { handleAction(btn.getAttribute('data-action')); };
    });
    document.addEventListener('click', closeAllMenus);

    // Startup modal buttons
    el.startupCreate.onclick = function () {
      stopPlayback();
      const w = Math.max(1, Math.min(1024, parseInt(el.newWidth.value, 10) || 64));
      const h = Math.max(1, Math.min(1024, parseInt(el.newHeight.value, 10) || 64));
      const delay = Math.max(10, Math.min(600000, parseInt(el.newDelay.value, 10) || 120));
      const bg = Math.max(0, Math.min(9, parseInt(el.newBg.value, 10) || 0));
      ui.store = AnimCore.createAnimStore({
        name: el.newName.value.trim() || 'untitled_paint',
        width: w, height: h, bgColor: bg, delayMs: delay
      });
      ui.undoStack = [];
      ui.redoStack = [];
      closeGate();
      centerCanvas();
      renderAll();
      notify(`Created ${w}x${h} canvas`);
    };
    el.startupCancel.onclick = closeGate;
    el.startupImport.onclick = function () { el.fileInput.value = ''; el.fileInput.click(); };

    el.fileInput.onchange = function (e) {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      if (f.size > MAX_IMPORT_BYTES) {
        const msg = 'File exceeds 32 MB schema import limit.';
        el.startupError.textContent = msg;
        el.startupError.classList.remove('be-hidden');
        notify(msg);
        return;
      }
      const reader = new FileReader();
      reader.onload = function () {
        try {
          handleSchemaImportText(String(reader.result || ''), f.name);
        } catch (err) {
          el.startupError.textContent = err.message;
          el.startupError.classList.remove('be-hidden');
          notify('Import failed: ' + err.message);
        }
      };
      reader.readAsText(f);
    };

    // Zoom & Timeline controls
    el.zoomIn.onclick = function () {
      const maxZ = ui.store ? maxSafeZoom(ui.store.state.width, ui.store.state.height) : 16;
      ui.zoom = Math.min(maxZ, ui.zoom + 1);
      renderCanvas();
    };
    el.zoomOut.onclick = function () { ui.zoom = Math.max(1, ui.zoom - 1); renderCanvas(); };
    el.tlPlay.onclick = togglePlayback;
    el.tlPrev.onclick = function () { if (!ui.store) return; stopPlayback(); ui.store.prevFrame(); renderAll(); };
    el.tlNext.onclick = function () { if (!ui.store) return; stopPlayback(); ui.store.nextFrame(); renderAll(); };
    el.tlCopyNext.onclick = function () { handleAction('frame:copy-next'); };
    el.tlAddBlank.onclick = function () { handleAction('frame:add-blank'); };
    el.tlDel.onclick = function () { handleAction('frame:delete'); };
    el.tlOnion.onclick = function () { handleAction('view:onion'); };
    el.tlDelay.onchange = function () {
      if (!ui.store) return;
      const ms = Math.max(10, Math.min(600000, parseInt(el.tlDelay.value, 10) || 100));
      ui.store.setFrameDelay(ui.store.state.activeFrameIndex, ms);
      renderTimeline();
      renderSchemaPanel();
    };

    // Schema panel tabs & buttons
    el.panelSchemaClose.onclick = function () { handleAction('view:schema'); };
    document.querySelectorAll('[data-schema-tab]').forEach(function (tab) {
      tab.onclick = function () {
        ui.schemaTab = tab.getAttribute('data-schema-tab');
        document.querySelectorAll('[data-schema-tab]').forEach(function (t) {
          t.classList.toggle('be-panel__tab--active', t === tab);
        });
        renderSchemaPanel();
      };
    });
    el.schemaCopy.onclick = function () {
      const txt = getActiveSchemaText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(function () { notify('Copied schema'); }).catch(function () {
          notify('Clipboard unavailable — use Export');
        });
      } else {
        try {
          const ta = document.createElement('textarea');
          ta.value = txt;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
          notify('Copied schema');
        } catch (_) {
          notify('Clipboard unavailable — use Export');
        }
      }
    };
    el.schemaDownload.onclick = function () {
      if (ui.schemaTab === 'frame') handleAction('file:export-frame-schema');
      else if (ui.schemaTab === 'mfdb') handleAction('file:export-mfdb');
      else handleAction('file:export-graphics');
    };

    // Keyboard shortcuts
    window.addEventListener('keydown', function (e) {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); }
      else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doRedo(); }
      else if (e.key >= '0' && e.key <= '9') {
        ui.color = Number(e.key);
        renderToolOptions();
      }
    });
    window.addEventListener('resize', renderCanvas);

    if (Launcher && LAUNCH_CFG) {
      ui.showGrid = Boolean(LAUNCH_CFG.settings.showGrid);
      const bootStore = AnimCore.createAnimStore(Object.assign({}, LAUNCH_CFG.storeOptions, {
        width: (LAUNCH_CFG.appDefaults && LAUNCH_CFG.appDefaults.Default_Width) || 32,
        height: (LAUNCH_CFG.appDefaults && LAUNCH_CFG.appDefaults.Default_Height) || 32,
        dbName: LAUNCH_CFG.settings.defaultDbName
      }));
      if (bootStore.backingStore) {
        Launcher.applyCoreSettings(bootStore.backingStore, LAUNCH_CFG);
        window.BEJSON_CANVAS_PAINT_DECLARATION = Launcher.declareActiveSettings(
          bootStore.backingStore,
          LAUNCH_CFG,
          LAUNCH_CFG.appDefaults || {}
        );
      }
    }

    renderMainTools();
    renderToolOptions();
  }

  init();
})();
