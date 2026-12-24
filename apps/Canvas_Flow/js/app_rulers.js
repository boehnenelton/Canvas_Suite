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

    const camera = ctx.camera || null;

    function worldInfo() {
      return (typeof store.getWorldInfo === 'function') ? store.getWorldInfo() : { canvasMode: 0 };
    }

    // Lane span in world units: mode 0 = viewport (legacy), mode 1 = world, mode 2 = one page.
    function laneSpanWidth(wi) {
      if (wi.canvasMode === 0) return stage.clientWidth;
      return wi.canvasMode === 2 ? wi.pageWidth : wi.worldWidth;
    }

    function getLaneWidth() {
      return laneSpanWidth(worldInfo()) / BEHTML_LANES;
    }

    function drawRulersAndGrid() {
      const dpr = window.devicePixelRatio || 1;
      const w = stage.clientWidth;
      const h = stage.clientHeight;
      store.setStageMetrics(w, h);

      const wi = worldInfo();
      const mode = wi.canvasMode;
      const cam = (camera && camera.enabled) ? camera.state : { k: 1, panX: 0, panY: 0 };
      const k = cam.k; const panX = cam.panX; const panY = cam.panY;
      const minorStep = mode === 0 ? 16 : (k >= 0.5 ? 16 : (k >= 0.25 ? 32 : 64));
      const majorStep = minorStep * 4;
      const worldMinX = -panX / k; const worldMaxX = (w - panX) / k;
      const worldMinY = -panY / k; const worldMaxY = (h - panY) / k;

      const rulerSize = rulerXCanvas.clientHeight || 32;
      const laneW = laneSpanWidth(wi) / BEHTML_LANES;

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

      const wxFirst = Math.max(0, Math.floor(worldMinX / minorStep) * minorStep);
      for (let wx = wxFirst; wx <= worldMaxX; wx += minorStep) {
        const sx = wx * k + panX;
        if (sx < 0 || sx > w) continue;
        const isMajor = wx % majorStep === 0;
        const tickH = isMajor ? 9 : 4;
        ctxX.beginPath();
        ctxX.moveTo(sx + 0.5, rulerSize);
        ctxX.lineTo(sx + 0.5, rulerSize - tickH);
        ctxX.stroke();
        if (isMajor && sx < w - 28) {
          ctxX.fillText(String(wx), sx + 4, 4);
        }
      }

      // Red BEHTML 8-lane markers along bottom edge of X ruler (mode >= 1: repeated per page / world)
      ctxX.strokeStyle = '#DE2626';
      ctxX.lineWidth = 2;
      const laneCount = mode === 0 ? BEHTML_LANES : Math.ceil(wi.worldWidth / laneW);
      for (let i = 1; i < laneCount; i++) {
        if (mode !== 0 && i % BEHTML_LANES === 0) continue;
        const lx = Math.round(i * laneW * k + panX);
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

      const wyFirst = Math.max(0, Math.floor(worldMinY / minorStep) * minorStep);
      for (let wy = wyFirst; wy <= worldMaxY; wy += minorStep) {
        const sy = wy * k + panY;
        if (sy < 0 || sy > h) continue;
        const isMajor = wy % majorStep === 0;
        const rowOrigin = mode === 2 ? Math.floor(wy / wi.pageHeight) * wi.pageHeight : 0;
        const isRow = (wy - rowOrigin) % BEHTML_RY === 0;
        const tickW = isMajor ? 8 : isRow ? 5 : 3;
        ctxY.beginPath();
        ctxY.moveTo(rulerSize, sy + 0.5);
        ctxY.lineTo(rulerSize - tickW, sy + 0.5);
        ctxY.stroke();
        if (isMajor && sy < h - 14) {
          ctxY.fillText(String(wy), 2, sy + 3);
        }
      }

      // Base-layer grid (viewport-sized canvas, drawn through the camera). Mode >= 1 always shows page/world borders.
      baseGridCanvas.classList.toggle('be-base-grid--visible', state.showGrid || mode >= 1);
      if (state.showGrid || mode >= 1) {
        baseGridCanvas.width = Math.max(1, Math.floor(w * dpr));
        baseGridCanvas.height = Math.max(1, Math.floor(h * dpr));
        const ctxG = baseGridCanvas.getContext('2d');
        ctxG.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctxG.clearRect(0, 0, w, h);

        if (mode === 0) {
          ctxG.strokeStyle = 'rgba(0, 0, 0, 0.12)';
          ctxG.lineWidth = 1;
          for (let i = 1; i < BEHTML_LANES; i++) {
            const lx = Math.round(i * laneW) + 0.5;
            ctxG.beginPath();
            ctxG.moveTo(lx, 0);
            ctxG.lineTo(lx, h);
            ctxG.stroke();
          }
          ctxG.strokeStyle = 'rgba(0, 0, 0, 0.06)';
          for (let y = BEHTML_RY; y < h; y += BEHTML_RY) {
            ctxG.beginPath();
            ctxG.moveTo(0, y + 0.5);
            ctxG.lineTo(w, y + 0.5);
            ctxG.stroke();
          }
        } else {
          const pagesX = mode === 2 ? wi.pageCols : 1;
          const pagesY = mode === 2 ? wi.pageRows : 1;
          const pw = mode === 2 ? wi.pageWidth : wi.worldWidth;
          const ph = mode === 2 ? wi.pageHeight : wi.worldHeight;
          for (let pc = 0; pc < pagesX; pc++) {
            for (let pr = 0; pr < pagesY; pr++) {
              const ox = pc * pw; const oy = pr * ph;
              const sx0 = ox * k + panX; const sy0 = oy * k + panY;
              if (sx0 > w || sy0 > h || sx0 + pw * k < 0 || sy0 + ph * k < 0) continue;
              if (state.showGrid) {
                ctxG.strokeStyle = 'rgba(0, 0, 0, 0.12)';
                ctxG.lineWidth = 1;
                for (let i = 1; i < BEHTML_LANES; i++) {
                  const lx = Math.round(sx0 + (i * pw / BEHTML_LANES) * k) + 0.5;
                  ctxG.beginPath();
                  ctxG.moveTo(lx, Math.max(0, sy0));
                  ctxG.lineTo(lx, Math.min(h, sy0 + ph * k));
                  ctxG.stroke();
                }
                ctxG.strokeStyle = 'rgba(0, 0, 0, 0.06)';
                const rowStep = BEHTML_RY * k < 4 ? BEHTML_RY * 4 : BEHTML_RY;
                for (let wy = rowStep; wy < ph; wy += rowStep) {
                  const ly = Math.round(sy0 + wy * k) + 0.5;
                  ctxG.beginPath();
                  ctxG.moveTo(Math.max(0, sx0), ly);
                  ctxG.lineTo(Math.min(w, sx0 + pw * k), ly);
                  ctxG.stroke();
                }
              }
              ctxG.strokeStyle = 'rgba(222, 38, 38, 0.7)';
              ctxG.lineWidth = 1;
              ctxG.strokeRect(sx0 + 0.5, sy0 + 0.5, pw * k - 1, ph * k - 1);
              if (mode === 2) {
                ctxG.fillStyle = '#DE2626';
                ctxG.font = '700 10px "Roboto Mono", monospace';
                ctxG.textBaseline = 'top';
                ctxG.fillText('X' + (pc + 1) + 'Y' + (pr + 1), Math.max(6, sx0 + 8), Math.max(6, sy0 + 8));
              }
            }
          }
          ctxG.lineWidth = 1;
        }
      }
    }

    function updateHud(cursorX, cursorY) {
      const wi = worldInfo();
      const lanePx = Math.round(getLaneWidth());
      const shapes = state.shapes || state.nodes || [];
      const selectedId = state.selectedShapeId !== undefined ? state.selectedShapeId : state.selectedNodeId;
      const sel = shapes.find(function (s) { return s.id === selectedId; });

      let text = '';
      if (cursorX !== null && cursorX !== undefined && cursorY !== null && cursorY !== undefined) {
        text = `X: ${cursorX}  Y: ${cursorY}`;
      } else if (sel) {
        text = `X: ${Math.round(sel.cx)}  Y: ${Math.round(sel.cy)}`;
      } else {
        text = 'X: 0  Y: 0';
      }

      if (sel) {
        text += ` | SQ: ${Math.round(sel.size)}x${Math.round(sel.size)}`;
      } else {
        text += ` | 1-LANE: ${lanePx}px`;
      }

      if (wi.canvasMode >= 1 && camera && camera.enabled) {
        if (wi.canvasMode === 2) {
          let page = camera.currentPage();
          if (cursorX !== null && cursorX !== undefined) {
            page = {
              col: Math.max(0, Math.min(wi.pageCols - 1, Math.floor(cursorX / wi.pageWidth))),
              row: Math.max(0, Math.min(wi.pageRows - 1, Math.floor(cursorY / wi.pageHeight)))
            };
          }
          text += ` | X${page.col + 1}Y${page.row + 1}`;
        }
        text += ` | ${Math.round(camera.state.k * 100)}%`;
      }

      coordsHud.textContent = text;
    }

    return {
      getLaneWidth: getLaneWidth,
      drawRulersAndGrid: drawRulersAndGrid,
      updateHud: updateHud
    };
  }

  window.BEAppRulers = { init: init };
})();
