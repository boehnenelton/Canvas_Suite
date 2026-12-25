/**
 * Module: js/app_rulers.js
 * Purpose: High-contrast X/Y canvas rulers, 8-lane markers, optional base grid, and X/Y HUD.
 */

(function () {
  'use strict';

  function init(ctx) {
    const store = ctx.store;
    const state = store.state;
    const stage = ctx.stage;
    const baseGridCanvas = ctx.baseGridCanvas;
    const rulerXCanvas = ctx.rulerXCanvas;
    const rulerYCanvas = ctx.rulerYCanvas;
    const coordsHud = ctx.coordsHud;

    const BEHTML_LANES = window.BEJSON_CANVAS_CORE.BEHTML_LANES;
    const BEHTML_RY = window.BEJSON_CANVAS_CORE.BEHTML_RY;
    let panX = 0;
    let panY = 0;

    function getLaneWidth() {
      return stage.clientWidth / BEHTML_LANES;
    }

    function setPanOffset(x, y) {
      panX = Number.isFinite(x) ? Math.round(x) : 0;
      panY = Number.isFinite(y) ? Math.round(y) : 0;
      drawRulersAndGrid();
    }

    function drawRulersAndGrid() {
      const dpr = window.devicePixelRatio || 1;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      store.setStageMetrics(w, h);

      const rulerSize = rulerXCanvas.clientHeight || 32;
      const laneW = w / BEHTML_LANES;

      // X Ruler (Top): Black background, pure white bold 11px numbers & ticks
      rulerXCanvas.width = Math.max(1, Math.floor(w * dpr));
      rulerXCanvas.height = Math.max(1, Math.floor(rulerSize * dpr));
      const ctxX = rulerXCanvas.getContext('2d');
      ctxX.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxX.fillStyle = '#000000';
      ctxX.fillRect(0, 0, w, rulerSize);

      ctxX.strokeStyle = '#FFFFFF';
      ctxX.fillStyle = '#FFFFFF';
      ctxX.font = '700 11px "Roboto Mono", monospace';
      ctxX.textBaseline = 'top';

      const startWX = Math.floor(-panX / 16) * 16;
      const endWX = Math.ceil((w - panX) / 16) * 16;
      for (let wx = startWX; wx <= endWX; wx += 16) {
        const sx = wx + panX;
        if (sx < 0 || sx > w) continue;
        const isMajor = ((wx % 64) + 64) % 64 === 0;
        const tickH = isMajor ? 9 : 4;
        ctxX.beginPath();
        ctxX.moveTo(sx + 0.5, rulerSize);
        ctxX.lineTo(sx + 0.5, rulerSize - tickH);
        ctxX.stroke();
        if (isMajor && sx < w - 28) {
          ctxX.fillText(String(wx), sx + 4, 4);
        }
      }

      // Red BEHTML 8-lane markers along bottom edge of X ruler
      ctxX.strokeStyle = '#DE2626';
      ctxX.lineWidth = 2;
      for (let i = 1; i < BEHTML_LANES; i++) {
        const lx = Math.round(i * laneW + panX);
        if (lx < 0 || lx > w) continue;
        ctxX.beginPath();
        ctxX.moveTo(lx, rulerSize);
        ctxX.lineTo(lx, rulerSize - 11);
        ctxX.stroke();
      }
      ctxX.lineWidth = 1;

      // Y Ruler (Left): Black background, pure white bold 11px numbers & ticks
      rulerYCanvas.width = Math.max(1, Math.floor(rulerSize * dpr));
      rulerYCanvas.height = Math.max(1, Math.floor(h * dpr));
      const ctxY = rulerYCanvas.getContext('2d');
      ctxY.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctxY.fillStyle = '#000000';
      ctxY.fillRect(0, 0, rulerSize, h);

      ctxY.strokeStyle = '#FFFFFF';
      ctxY.fillStyle = '#FFFFFF';
      ctxY.font = '700 11px "Roboto Mono", monospace';
      ctxY.textBaseline = 'top';

      const startWY = Math.floor(-panY / 16) * 16;
      const endWY = Math.ceil((h - panY) / 16) * 16;
      for (let wy = startWY; wy <= endWY; wy += 16) {
        const sy = wy + panY;
        if (sy < 0 || sy > h) continue;
        const isMajor = ((wy % 64) + 64) % 64 === 0;
        const isRow = ((wy % BEHTML_RY) + BEHTML_RY) % BEHTML_RY === 0;
        const tickW = isMajor ? 8 : isRow ? 5 : 3;
        ctxY.beginPath();
        ctxY.moveTo(rulerSize, sy + 0.5);
        ctxY.lineTo(rulerSize - tickW, sy + 0.5);
        ctxY.stroke();
        if (isMajor && sy < h - 14) {
          ctxY.fillText(String(wy), 2, sy + 3);
        }
      }

      // Optional base-layer grid
      baseGridCanvas.classList.toggle('be-base-grid--visible', state.showGrid);
      if (state.showGrid) {
        baseGridCanvas.width = Math.max(1, Math.floor(w * dpr));
        baseGridCanvas.height = Math.max(1, Math.floor(h * dpr));
        const ctxG = baseGridCanvas.getContext('2d');
        ctxG.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctxG.clearRect(0, 0, w, h);

        const isDark = state.theme === 'dark';
        ctxG.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.14)' : 'rgba(0, 0, 0, 0.12)';
        ctxG.lineWidth = 1;

        for (let i = 1; i < BEHTML_LANES; i++) {
          const lx = Math.round(i * laneW + panX) + 0.5;
          if (lx < 0 || lx > w) continue;
          ctxG.beginPath();
          ctxG.moveTo(lx, 0);
          ctxG.lineTo(lx, h);
          ctxG.stroke();
        }

        ctxG.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(0, 0, 0, 0.06)';
        const startRowY = Math.floor(-panY / BEHTML_RY) * BEHTML_RY;
        for (let wy = startRowY; wy <= h - panY; wy += BEHTML_RY) {
          const sy = wy + panY;
          if (sy <= 0 || sy >= h) continue;
          ctxG.beginPath();
          ctxG.moveTo(0, sy + 0.5);
          ctxG.lineTo(w, sy + 0.5);
          ctxG.stroke();
        }
      }
    }

    function updateHud(cursorX, cursorY) {
      const lanePx = Math.round(getLaneWidth());
      const sel = state.shapes.find(function (s) { return s.id === state.selectedShapeId; });

      let text = '';
      if (cursorX !== null && cursorX !== undefined && cursorY !== null && cursorY !== undefined) {
        text = `X: ${cursorX}  Y: ${cursorY}`;
      } else if (sel) {
        text = `X: ${Math.round(sel.cx)}  Y: ${Math.round(sel.cy)}`;
      } else {
        text = 'X: 0  Y: 0';
      }

      if (sel) {
        text += ` | ${String(sel.type || 'SHAPE').toUpperCase()}: ${Math.round(sel.width)}x${Math.round(sel.height)}`;
      } else {
        text += ` | 1-LANE: ${lanePx}px`;
      }

      coordsHud.textContent = text;
    }

    return {
      getLaneWidth: getLaneWidth,
      setPanOffset: setPanOffset,
      drawRulersAndGrid: drawRulersAndGrid,
      updateHud: updateHud
    };
  }

  window.BEAppRulers = { init: init };
})();
