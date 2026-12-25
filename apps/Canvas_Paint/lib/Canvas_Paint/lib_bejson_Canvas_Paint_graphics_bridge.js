/**
 * Library:        lib_bejson_Canvas_Paint_graphics_bridge.js
 * Family:         Canvas_Paint
 * Description:    Zero-dependency bridge exporting Canvas_Paint multi-frame
 *                 animations into Lib_JS/Graphics & Lib_PY/Graphics BEJSON 105a
 *                 formats (SvgAnimationTimelineRecord & GraphicFrameRecord),
 *                 crisp RLE SVG frames, self-playing SMIL Animated SVGs, and
 *                 game_sprite_animation_stage_400-compatible HTML previewers
 *                 with 1x/2x/4x/8x zoom and onion-skinning.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  7f2d4e81-9b0c-4a62-8d3e-1c5f7a902b44
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const fs = (typeof require !== 'undefined') ? require('fs') : null;
  const path = (typeof require !== 'undefined') ? require('path') : null;
  const crypto = (typeof require !== 'undefined') ? require('crypto') : null;

  const CanvasCore = (typeof require !== 'undefined')
    ? require('../../../../core/lib_bejson_canvas_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_CORE : null);

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  // Canonical field definitions matching libraries_105/Lib_JS/Graphics/lib_bejson_Graphics_graphics_schemas.js (Release 320)
  const GRAPHIC_ROW_FRAME_FIELDS = Object.freeze([
    { name: 'frame_index',     type: 'integer', field_uuid: '9b2c3d4e-2222-4000-8000-000000000001' },
    { name: 'timestamp_sec',   type: 'number',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000002' },
    { name: 'seek_progress',   type: 'number',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000003' },
    { name: 'fps',             type: 'integer', field_uuid: '9b2c3d4e-2222-4000-8000-000000000004' },
    { name: 'frame_filename',  type: 'string',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000005' },
    { name: 'svg_markup',      type: 'string',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000006' },
    { name: 'frame_data_json', type: 'string',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000007' },
    { name: 'is_rendered',     type: 'boolean', field_uuid: '9b2c3d4e-2222-4000-8000-000000000008' },
    { name: 'checksum_sha256', type: 'string',  field_uuid: '9b2c3d4e-2222-4000-8000-000000000009' }
  ]);

  const GRAPHIC_ANIMATION_TIMELINE_FIELDS = Object.freeze([
    { name: 'frame_index',       type: 'integer', field_uuid: '9d4e5f6a-4444-4000-8000-000000000001' },
    { name: 'timestamp_ms',      type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000002' },
    { name: 'frame_duration_ms', type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000003' },
    { name: 'fps',               type: 'integer', field_uuid: '9d4e5f6a-4444-4000-8000-000000000004' },
    { name: 'seek_progress',     type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000005' },
    { name: 'rotation_deg',      type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000006' },
    { name: 'scale_factor',      type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000007' },
    { name: 'opacity',           type: 'number',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000008' },
    { name: 'svg_markup',        type: 'string',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000009' },
    { name: 'frame_filename',    type: 'string',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000010' },
    { name: 'is_rendered',       type: 'boolean', field_uuid: '9d4e5f6a-4444-4000-8000-000000000011' },
    { name: 'checksum_sha256',   type: 'string',  field_uuid: '9d4e5f6a-4444-4000-8000-000000000012' }
  ]);

  function generateUuid() {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    if (CanvasCore && typeof CanvasCore.generateUuidV4 === 'function') return CanvasCore.generateUuidV4();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
    });
  }

  function sha256Hex(str) {
    if (crypto && typeof crypto.createHash === 'function') {
      return crypto.createHash('sha256').update(String(str), 'utf8').digest('hex');
    }
    if (CanvasCore && typeof CanvasCore.sha256Hex === 'function') {
      return CanvasCore.sha256Hex(String(str));
    }
    return '';
  }

  function gcd(a, b) {
    let x = Math.abs(Math.floor(a)) || 1;
    let y = Math.abs(Math.floor(b)) || 1;
    while (y !== 0) {
      const t = x % y;
      x = y;
      y = t;
    }
    return x || 1;
  }

  function computeAspectRatio(w, h) {
    const d = gcd(w, h);
    return `${Math.floor(w / d)}:${Math.floor(h / d)}`;
  }

  function paletteHex(idx) {
    const entry = Schemas.PAINT_PALETTE[idx];
    return entry ? entry.hex : '#FFFFFF';
  }

  function escapeHtml(s) {
    return String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Run-length encode a 2D pixel grid into compact crisp-edge SVG rects.
   * Returns only the inner <rect> elements if opts.innerOnly is true,
   * otherwise wraps in a full <svg>...</svg> element.
   */
  const MAX_SVG_RECTS_DEFAULT = 120000;

  function encodePixelsToSvg(pixels, width, height, options) {
    const o = options || {};
    const bgColor = (o.bgColor !== undefined && o.bgColor !== null) ? Number(o.bgColor) : 0;
    const maxRects = Number.isInteger(o.maxSvgRects) && o.maxSvgRects > 0 ? o.maxSvgRects : MAX_SVG_RECTS_DEFAULT;
    const parts = [];
    parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="${paletteHex(bgColor)}"/>`);

    for (let y = 0; y < height; y++) {
      const row = pixels[y];
      if (!row) continue;
      let x = 0;
      while (x < width) {
        const c = (row[x] >= 0 && row[x] <= 9) ? row[x] : 0;
        let runEnd = x + 1;
        while (runEnd < width && row[runEnd] === c) runEnd++;
        if (c !== bgColor) {
          if (parts.length >= maxRects) {
            throw new Error(`SVG RLE rect count exceeded safe limit (${maxRects}). Use PNG export or --no-svg for high-noise large canvases.`);
          }
          parts.push(`<rect x="${x}" y="${y}" width="${runEnd - x}" height="1" fill="${paletteHex(c)}"/>`);
        }
        x = runEnd;
      }
    }

    const inner = parts.join('');
    if (o.innerOnly) return inner;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" shape-rendering="crispEdges">${inner}</svg>`;
  }

  /**
   * Build a Lib_JS/Graphics-compliant BEJSON 105a SvgAnimationTimelineRecord document.
   * Passes Lib_JS/Graphics/lib_bejson_Graphics_graphics_validator.js Barrier 1 + Barrier 2.
   */
  function buildGraphicsTimeline105a(store, options) {
    const o = options || {};
    const st = store.state;
    const frames = st.frames;
    const totalFrames = frames.length;
    const outputPrefix = o.outputPrefix || 'frame_';
    const includeSvg = o.includeSvg !== false;

    let totalDurationMs = 0;
    for (let i = 0; i < totalFrames; i++) {
      totalDurationMs += Math.max(10, Number(frames[i].delayMs || st.defaultDelayMs || 100));
    }
    const avgDelayMs = totalDurationMs / Math.max(1, totalFrames);
    const fps = Math.max(1, Math.round(1000 / Math.max(1, avgDelayMs)));

    let cursorMs = 0;
    const valuesRows = [];
    for (let idx = 0; idx < totalFrames; idx++) {
      const fr = frames[idx];
      const durMs = Math.max(10, Number(fr.delayMs || st.defaultDelayMs || 100));
      const progress = totalFrames > 1 ? Math.round((idx / (totalFrames - 1)) * 10000) / 100 : 100;
      const svgMarkup = includeSvg
        ? encodePixelsToSvg(fr.pixels, st.width, st.height, { bgColor: st.bgColor })
        : '';
      const frameFilename = `${outputPrefix}${String(idx).padStart(4, '0')}.png`;
      const checksum = svgMarkup ? sha256Hex(svgMarkup) : '';

      valuesRows.push([
        fr.id || generateUuid(),
        idx,
        cursorMs,
        durMs,
        fps,
        progress,
        0.0,
        1.0,
        1.0,
        svgMarkup,
        frameFilename,
        Boolean(o.isRendered),
        checksum
      ]);
      cursorMs += durMs;
    }

    return {
      Format: 'BEJSON',
      Format_Version: '105a',
      Format_Creator: 'Elton Boehnen',
      Animation_Name: o.animationName || st.dbName || 'canvas_paint_anim',
      Total_Duration_Ms: totalDurationMs,
      FPS: fps,
      Total_Frames: totalFrames,
      Width_Px: st.width,
      Height_Px: st.height,
      Aspect_Ratio: computeAspectRatio(st.width, st.height),
      Remove_Frame_Source: Boolean(o.removeFrameSource),
      Records_Type: ['SvgAnimationTimelineRecord'],
      Fields: GRAPHIC_ANIMATION_TIMELINE_FIELDS.map(function (f) { return Object.assign({}, f); }),
      Values: valuesRows
    };
  }

  /**
   * Build a Lib_JS/Graphics-compliant BEJSON 105a GraphicFrameRecord (row-per-frame) document.
   */
  function buildGraphicsRowFrames105a(store, options) {
    const o = options || {};
    const st = store.state;
    const frames = st.frames;
    const totalFrames = frames.length;
    const outputPrefix = o.outputPrefix || 'frame_';
    const includeSvg = o.includeSvg !== false;

    let totalDurationMs = 0;
    for (let i = 0; i < totalFrames; i++) {
      totalDurationMs += Math.max(10, Number(frames[i].delayMs || st.defaultDelayMs || 100));
    }
    const durationSec = Math.round((totalDurationMs / 1000) * 1000) / 1000;
    const fps = Math.max(1, Math.round(totalFrames / Math.max(0.001, totalDurationMs / 1000)));

    let cursorMs = 0;
    const valuesRows = [];
    for (let idx = 0; idx < totalFrames; idx++) {
      const fr = frames[idx];
      const durMs = Math.max(10, Number(fr.delayMs || st.defaultDelayMs || 100));
      const tsSec = Math.round((cursorMs / 1000) * 1000) / 1000;
      const progress = totalFrames > 1 ? Math.round((idx / (totalFrames - 1)) * 10000) / 100 : 100;
      const svgMarkup = includeSvg
        ? encodePixelsToSvg(fr.pixels, st.width, st.height, { bgColor: st.bgColor })
        : '';
      const frameFilename = `${outputPrefix}${String(idx).padStart(4, '0')}.png`;
      const frameDataJson = JSON.stringify({
        frame_id: fr.id,
        frame_name: fr.name,
        delay_ms: durMs,
        width: st.width,
        height: st.height
      });
      const checksum = svgMarkup ? sha256Hex(svgMarkup) : '';

      valuesRows.push([
        fr.id || generateUuid(),
        idx,
        tsSec,
        progress,
        fps,
        frameFilename,
        svgMarkup,
        frameDataJson,
        Boolean(o.isRendered),
        checksum
      ]);
      cursorMs += durMs;
    }

    return {
      Format: 'BEJSON',
      Format_Version: '105a',
      Format_Creator: 'Elton Boehnen',
      Animation_Name: o.animationName || st.dbName || 'canvas_paint_anim',
      FPS: fps,
      Duration_Sec: durationSec,
      Total_Frames: totalFrames,
      Width_Px: st.width,
      Height_Px: st.height,
      Aspect_Ratio: computeAspectRatio(st.width, st.height),
      Remove_Frame_Source: Boolean(o.removeFrameSource),
      Records_Type: ['GraphicFrameRecord'],
      Fields: GRAPHIC_ROW_FRAME_FIELDS.map(function (f) { return Object.assign({}, f); }),
      Values: valuesRows
    };
  }

  /**
   * Build a self-playing SMIL Animated SVG using exact per-frame delay_ms.
   * Compatible with Lib_PY/Graphics compile_row_per_frame_to_animated_svg conventions.
   */
  function buildAnimatedSmilSvg(store, options) {
    const st = store.state;
    const frames = st.frames;
    const totalFrames = frames.length;
    const totalMs = frames.reduce(function (acc, f) {
      return acc + Math.max(10, Number(f.delayMs || st.defaultDelayMs || 100));
    }, 0);
    const totalSec = (totalMs / 1000).toFixed(3);
    const repeatCount = (st.loopCount === 0) ? 'indefinite' : String(st.loopCount);

    const groups = [];
    let cursorMs = 0;
    for (let idx = 0; idx < totalFrames; idx++) {
      const fr = frames[idx];
      const durMs = Math.max(10, Number(fr.delayMs || st.defaultDelayMs || 100));
      const inner = encodePixelsToSvg(fr.pixels, st.width, st.height, { bgColor: st.bgColor, innerOnly: true });
      if (totalFrames === 1) {
        groups.push(`  <g id="frame-${idx}">${inner}</g>`);
      } else {
        const tStart = (cursorMs / totalMs).toFixed(5);
        const tEnd = ((cursorMs + durMs) / totalMs).toFixed(5);
        let keyTimes, values;
        if (idx === 0) {
          keyTimes = `0;${tEnd};1`;
          values = 'inline;none;none';
        } else if (idx === totalFrames - 1) {
          keyTimes = `0;${tStart};1`;
          values = 'none;inline;inline';
        } else {
          keyTimes = `0;${tStart};${tEnd};1`;
          values = 'none;inline;none;none';
        }
        groups.push(
          `  <g id="frame-${idx}" display="${idx === 0 ? 'inline' : 'none'}">\n` +
          `    ${inner}\n` +
          `    <animate attributeName="display" values="${values}" keyTimes="${keyTimes}" dur="${totalSec}s" calcMode="discrete" repeatCount="${repeatCount}"/>\n` +
          `  </g>`
        );
      }
      cursorMs += durMs;
    }

    return (
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${st.width} ${st.height}" width="${st.width}" height="${st.height}" shape-rendering="crispEdges">\n` +
      `  <!-- Canvas_Paint Animated SVG · ${escapeHtml(st.dbName)} · ${totalFrames} frames · ${totalMs}ms -->\n` +
      groups.join('\n') + '\n</svg>\n'
    );
  }

  /**
   * Build a self-contained HTML previewer modeled on Lib_JS/Graphics
   * game_sprite_animation_stage_400: Policy §8.1 Tri-Color (#000000/#FFFFFF/#DE2626),
   * 1x/2x/4x/8x crisp pixel zoom, onion-skin ghost layer, frame pill strip,
   * and window.setAnimationFrames(...) hook.
   */
  function buildSpriteAnimationStageHtml(store, options) {
    const o = options || {};
    const st = store.state;
    const rawTitle = String(o.title || st.dbName || 'Canvas_Paint Animation');
    const title = escapeHtml(rawTitle);
    const safeJsTitle = JSON.stringify(rawTitle).replace(/<\//g, '<\\/');
    const framePayload = st.frames.map(function (fr, idx) {
      return {
        index: idx,
        name: fr.name || ('Frame ' + idx),
        delayMs: Math.max(10, Number(fr.delayMs || st.defaultDelayMs || 100)),
        svg: encodePixelsToSvg(fr.pixels, st.width, st.height, { bgColor: st.bgColor })
      };
    });
    const safeJson = JSON.stringify(framePayload).replace(/<\//g, '<\\/');

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>${title} — Sprite Animation Stage</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    background: #000000;
    color: #FFFFFF;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    min-height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 16px;
  }
  #capture-stage {
    background: #000000;
    border: 2px solid #DE2626;
    width: 100%;
    max-width: 720px;
    display: flex;
    flex-direction: column;
  }
  .stage-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-bottom: 1px solid #333333;
    font-size: 12px;
    gap: 8px;
    flex-wrap: wrap;
  }
  .brand { color: #DE2626; font-weight: 700; letter-spacing: 0.08em; }
  .viewport {
    position: relative;
    min-height: 360px;
    display: flex;
    align-items: center;
    justify-content: center;
    overflow: auto;
    padding: 24px;
    background: repeating-conic-gradient(#14141A 0% 25%, #0C0C10 0% 50%) 50% / 16px 16px;
  }
  .frame-stack {
    position: relative;
    display: inline-block;
    border: 1px solid #333333;
    line-height: 0;
  }
  .frame-stack svg {
    display: block;
    image-rendering: pixelated;
    shape-rendering: crispEdges;
  }
  #onion-layer {
    position: absolute;
    inset: 0;
    opacity: 0.28;
    pointer-events: none;
    display: none;
    filter: hue-rotate(180deg);
  }
  #onion-layer.on { display: block; }
  .controls {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 12px;
    border-top: 1px solid #333333;
    gap: 6px;
    flex-wrap: wrap;
  }
  button {
    background: #000000;
    color: #FFFFFF;
    border: 1px solid #FFFFFF;
    padding: 4px 10px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
  }
  button.active, button:hover {
    background: #DE2626;
    border-color: #DE2626;
    color: #FFFFFF;
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 8px 12px;
    border-top: 1px solid #333333;
    background: #08080C;
  }
  .pill {
    font-size: 11px;
    padding: 3px 8px;
    border: 1px solid #333333;
    color: #FFFFFF;
    background: #000000;
    cursor: pointer;
  }
  .pill.active {
    border-color: #DE2626;
    background: #DE2626;
  }
</style>
</head>
<body>
<div id="capture-stage">
  <div class="stage-bar">
    <span class="brand">CANVAS_PAINT // ANIMATION STAGE</span>
    <span id="meta-readout">${title} · ${st.width}x${st.height} · ${st.frames.length}f</span>
  </div>
  <div class="viewport">
    <div class="frame-stack" id="frame-stack">
      <div id="active-layer"></div>
      <div id="onion-layer"></div>
    </div>
  </div>
  <div class="controls">
    <div>
      <button id="btn-play" class="active">PAUSE</button>
      <button id="btn-prev">PREV</button>
      <button id="btn-next">NEXT</button>
      <button id="btn-onion">ONION: OFF</button>
    </div>
    <div>
      <button class="zoom-btn" data-z="1">1x</button>
      <button class="zoom-btn" data-z="2">2x</button>
      <button class="zoom-btn active" data-z="4">4x</button>
      <button class="zoom-btn" data-z="8">8x</button>
    </div>
  </div>
  <div class="pills" id="frame-pills"></div>
</div>
<script>
(function () {
  var W = ${st.width};
  var H = ${st.height};
  var frames = ${safeJson};
  var idx = 0;
  var zoom = 4;
  var playing = true;
  var onion = false;
  var timer = null;

  var activeLayer = document.getElementById('active-layer');
  var onionLayer = document.getElementById('onion-layer');
  var pillsEl = document.getElementById('frame-pills');
  var metaEl = document.getElementById('meta-readout');
  var btnPlay = document.getElementById('btn-play');
  var btnOnion = document.getElementById('btn-onion');

  function applyZoom() {
    var sw = W * zoom;
    var sh = H * zoom;
    var svgs = document.querySelectorAll('#frame-stack svg');
    for (var i = 0; i < svgs.length; i++) {
      svgs[i].setAttribute('width', sw);
      svgs[i].setAttribute('height', sh);
    }
  }

  function renderPills() {
    pillsEl.innerHTML = '';
    for (var i = 0; i < frames.length; i++) {
      (function (k) {
        var b = document.createElement('button');
        b.className = 'pill' + (k === idx ? ' active' : '');
        b.textContent = '#' + k + ' (' + frames[k].delayMs + 'ms)';
        b.onclick = function () { idx = k; playing = false; btnPlay.textContent = 'PLAY'; btnPlay.className = ''; render(); };
        pillsEl.appendChild(b);
      })(i);
    }
  }

  function render() {
    if (!frames.length) return;
    var cur = frames[idx];
    var prev = frames[(idx - 1 + frames.length) % frames.length];
    activeLayer.innerHTML = cur.svg;
    onionLayer.innerHTML = prev.svg;
    onionLayer.className = onion ? 'on' : '';
    applyZoom();
    metaEl.textContent = ${safeJsTitle} + ' · ' + W + 'x' + H + ' · F' + idx + '/' + (frames.length - 1) + ' (' + cur.delayMs + 'ms)';
    renderPills();
  }

  function tick() {
    if (timer) clearTimeout(timer);
    if (!playing || frames.length <= 1) return;
    var delay = frames[idx].delayMs || 100;
    timer = setTimeout(function () {
      idx = (idx + 1) % frames.length;
      render();
      tick();
    }, delay);
  }

  btnPlay.onclick = function () {
    playing = !playing;
    btnPlay.textContent = playing ? 'PAUSE' : 'PLAY';
    btnPlay.className = playing ? 'active' : '';
    if (playing) tick();
  };
  document.getElementById('btn-prev').onclick = function () {
    playing = false; btnPlay.textContent = 'PLAY'; btnPlay.className = '';
    idx = (idx - 1 + frames.length) % frames.length; render();
  };
  document.getElementById('btn-next').onclick = function () {
    playing = false; btnPlay.textContent = 'PLAY'; btnPlay.className = '';
    idx = (idx + 1) % frames.length; render();
  };
  btnOnion.onclick = function () {
    onion = !onion;
    btnOnion.textContent = onion ? 'ONION: ON' : 'ONION: OFF';
    btnOnion.className = onion ? 'active' : '';
    render();
  };
  var zBtns = document.querySelectorAll('.zoom-btn');
  for (var i = 0; i < zBtns.length; i++) {
    zBtns[i].onclick = function (e) {
      zoom = Number(e.target.getAttribute('data-z')) || 4;
      for (var j = 0; j < zBtns.length; j++) zBtns[j].className = 'zoom-btn' + (zBtns[j] === e.target ? ' active' : '');
      applyZoom();
    };
  }

  // Compatibility hook matching Lib_JS/Graphics game_sprite_animation_stage_400
  window.setAnimationFrames = function (nextFrames) {
    if (Array.isArray(nextFrames) && nextFrames.length) {
      frames = nextFrames;
      idx = 0;
      render();
      tick();
    }
  };
  window.seekFrame = function (frameIndex) {
    playing = false;
    idx = Math.max(0, Math.min(frames.length - 1, Number(frameIndex) || 0));
    render();
  };

  render();
  tick();
})();
</script>
</body>
</html>
`;
  }

  function atomicWriteText(targetPath, text) {
    if (!fs || !path) throw new Error('File export requires Node.js.');
    const resolvedDest = path.resolve(targetPath);
    const destDir = path.dirname(resolvedDest);
    if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
    const rnd = Math.random().toString(16).slice(2, 10);
    const tmp = `${resolvedDest}.tmp.${process.pid}.${Date.now()}.${rnd}`;
    try {
      fs.writeFileSync(tmp, text, 'utf8');
      fs.renameSync(tmp, resolvedDest);
    } catch (err) {
      if (fs.existsSync(tmp)) { try { fs.unlinkSync(tmp); } catch (_) {} }
      throw err;
    }
    return { path: resolvedDest, bytes: Buffer.byteLength(text, 'utf8') };
  }

  function exportGraphicsTimeline105aFile(targetPath, store, options) {
    const doc = buildGraphicsTimeline105a(store, options);
    const res = atomicWriteText(targetPath, JSON.stringify(doc, null, 2) + '\n');
    return Object.assign(res, {
      recordsType: doc.Records_Type[0],
      totalFrames: doc.Total_Frames,
      totalDurationMs: doc.Total_Duration_Ms,
      fps: doc.FPS
    });
  }

  function exportGraphicsRowFrames105aFile(targetPath, store, options) {
    const doc = buildGraphicsRowFrames105a(store, options);
    const res = atomicWriteText(targetPath, JSON.stringify(doc, null, 2) + '\n');
    return Object.assign(res, {
      recordsType: doc.Records_Type[0],
      totalFrames: doc.Total_Frames,
      durationSec: doc.Duration_Sec,
      fps: doc.FPS
    });
  }

  function exportAnimatedSmilSvgFile(targetPath, store, options) {
    const svg = buildAnimatedSmilSvg(store, options);
    const res = atomicWriteText(targetPath, svg);
    return Object.assign(res, { frames: store.state.frames.length });
  }

  function exportSpriteStageHtmlFile(targetPath, store, options) {
    const html = buildSpriteAnimationStageHtml(store, options);
    const res = atomicWriteText(targetPath, html);
    return Object.assign(res, { frames: store.state.frames.length });
  }

  const BridgeExports = {
    VERSION: '1.0.0',
    GRAPHIC_ROW_FRAME_FIELDS: GRAPHIC_ROW_FRAME_FIELDS,
    GRAPHIC_ANIMATION_TIMELINE_FIELDS: GRAPHIC_ANIMATION_TIMELINE_FIELDS,
    computeAspectRatio: computeAspectRatio,
    encodePixelsToSvg: encodePixelsToSvg,
    buildGraphicsTimeline105a: buildGraphicsTimeline105a,
    buildGraphicsRowFrames105a: buildGraphicsRowFrames105a,
    buildAnimatedSmilSvg: buildAnimatedSmilSvg,
    buildSpriteAnimationStageHtml: buildSpriteAnimationStageHtml,
    exportGraphicsTimeline105aFile: exportGraphicsTimeline105aFile,
    exportGraphicsRowFrames105aFile: exportGraphicsRowFrames105aFile,
    exportAnimatedSmilSvgFile: exportAnimatedSmilSvgFile,
    exportSpriteStageHtmlFile: exportSpriteStageHtmlFile
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = BridgeExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_GRAPHICS_BRIDGE = BridgeExports;
  }
})();
