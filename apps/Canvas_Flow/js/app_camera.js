/**
 * Module: js/app_camera.js
 * Name: BEJSON Flow Camera (zoom / pan / page navigation)
 * Description: Render-only camera for canvas_mode >= 1. Zoom and pan are a CSS transform on the world layer;
 *              saved coordinates are always world units, never screen pixels. Inert (identity) in canvas_mode 0.
 * Date Created: 2026-11-23
 * Author: Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License: PolyForm Noncommercial 1.0.0
 * RELATIONAL_ID: 7e3b9c20-4d1f-4a68-b5e2-0f8d6a1c9b34
 */
(function () {
  'use strict';

  const MIN_K_FLOOR = 0.05;
  const MAX_K = 2;
  const LOD_HALF_BELOW = 0.75;
  const LOD_DOT_BELOW = 0.4;
  const WHEEL_ZOOM_SENSITIVITY = 0.0015;
  const BTN_ZOOM_FACTOR = 1.25;

  function init(ctx) {
    const store = ctx.store;
    const stage = ctx.stage;
    const world = ctx.world;
    const info = (typeof store.getWorldInfo === 'function') ? store.getWorldInfo() : { canvasMode: 0 };
    const enabled = info.canvasMode >= 1;

    const cam = { k: 1, panX: 0, panY: 0 };
    const listeners = [];
    const pointers = new Map();
    let gestureActive = false;
    let gestureStart = null;
    let panDrag = null;
    let panTool = false;
    let gestureCb = null;

    function viewport() { return { w: stage.clientWidth || 1, h: stage.clientHeight || 1 }; }
    function worldSize() {
      const wi = store.getWorldInfo();
      return { w: wi.worldWidth, h: wi.worldHeight };
    }
    function minK() {
      const v = viewport(); const w = worldSize();
      return Math.max(MIN_K_FLOOR, Math.min(v.w / w.w, v.h / w.h));
    }

    function clampPan() {
      const v = viewport(); const w = worldSize();
      cam.k = Math.min(MAX_K, Math.max(minK(), cam.k));
      const spanX = w.w * cam.k; const spanY = w.h * cam.k;
      cam.panX = spanX <= v.w ? (v.w - spanX) / 2 : Math.min(0, Math.max(v.w - spanX, cam.panX));
      cam.panY = spanY <= v.h ? (v.h - spanY) / 2 : Math.min(0, Math.max(v.h - spanY, cam.panY));
    }

    function apply() {
      if (!enabled) return;
      clampPan();
      const w = worldSize();
      world.style.width = w.w + 'px';
      world.style.height = w.h + 'px';
      world.style.transform = 'translate(' + cam.panX + 'px,' + cam.panY + 'px) scale(' + cam.k + ')';
      world.style.setProperty('--be-inv', String(1 / cam.k));
      world.classList.toggle('be-world--lod-half', cam.k < LOD_HALF_BELOW);
      world.classList.toggle('be-world--lod-dot', cam.k < LOD_DOT_BELOW);
      listeners.forEach(function (cb) { cb(cam); });
    }

    if (enabled) world.classList.add('be-world--camera');

    function screenToWorld(sx, sy) {
      return enabled ? { x: (sx - cam.panX) / cam.k, y: (sy - cam.panY) / cam.k } : { x: sx, y: sy };
    }
    function worldToScreen(wx, wy) {
      return enabled ? { x: wx * cam.k + cam.panX, y: wy * cam.k + cam.panY } : { x: wx, y: wy };
    }
    function stagePoint(e) {
      const r = stage.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    function zoomAt(factor, sx, sy) {
      if (!enabled) return;
      const before = screenToWorld(sx, sy);
      cam.k = Math.min(MAX_K, Math.max(minK(), cam.k * factor));
      cam.panX = sx - before.x * cam.k;
      cam.panY = sy - before.y * cam.k;
      apply();
    }
    function zoomCentered(factor) {
      const v = viewport();
      zoomAt(factor, v.w / 2, v.h / 2);
    }
    function panBy(dx, dy) {
      if (!enabled) return;
      cam.panX += dx; cam.panY += dy; apply();
    }
    function fit() {
      if (!enabled) return;
      cam.k = minK(); cam.panX = 0; cam.panY = 0; apply();
    }
    function actualSize() {
      if (!enabled) return;
      const v = viewport(); const c = screenToWorld(v.w / 2, v.h / 2);
      cam.k = 1; cam.panX = v.w / 2 - c.x; cam.panY = v.h / 2 - c.y; apply();
    }
    function fitPage(col, row) {
      if (!enabled) return;
      const wi = store.getWorldInfo(); const v = viewport();
      const c = Math.max(0, Math.min(wi.pageCols - 1, col)); const r = Math.max(0, Math.min(wi.pageRows - 1, row));
      cam.k = Math.min(MAX_K, Math.max(minK(), Math.min(v.w / wi.pageWidth, v.h / wi.pageHeight)));
      cam.panX = -c * wi.pageWidth * cam.k + (v.w - wi.pageWidth * cam.k) / 2;
      cam.panY = -r * wi.pageHeight * cam.k + (v.h - wi.pageHeight * cam.k) / 2;
      apply();
    }
    // Default view: mode 2 shows page (X1,Y1) so a new flow looks like a legacy one; mode 1 shows the whole world.
    function fitInitial() {
      if (!enabled) return;
      if (info.canvasMode === 2) fitPage(0, 0); else fit();
    }
    function currentPage() {
      const wi = store.getWorldInfo();
      if (!enabled || wi.canvasMode !== 2) return { col: 0, row: 0 };
      const v = viewport(); const c = screenToWorld(v.w / 2, v.h / 2);
      return {
        col: Math.max(0, Math.min(wi.pageCols - 1, Math.floor(c.x / wi.pageWidth))),
        row: Math.max(0, Math.min(wi.pageRows - 1, Math.floor(c.y / wi.pageHeight)))
      };
    }

    /* Pointer handling: return true when the camera consumed the event (canvas must ignore it). */
    function beginGesture() {
      const pts = Array.from(pointers.values());
      const dx = pts[0].x - pts[1].x; const dy = pts[0].y - pts[1].y;
      gestureStart = {
        dist: Math.max(1, Math.hypot(dx, dy)),
        cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2,
        k: cam.k, panX: cam.panX, panY: cam.panY
      };
      gestureActive = true; panDrag = null;
      if (gestureCb) gestureCb();
    }

    function resetAllPointers() {
      pointers.clear();
      if (panDrag) {
        panDrag = null;
        stage.classList.remove('be-canvas-stage--panning-active');
      }
      gestureActive = false;
      gestureStart = null;
    }

    function handlePointerDown(e) {
      if (!enabled) return false;
      const pType = e.pointerType || 'mouse';
      if (pType === 'mouse') {
        for (const [pid, pt] of pointers.entries()) {
          if (pt.type === 'mouse') pointers.delete(pid);
        }
      }
      const p = stagePoint(e);
      pointers.set(e.pointerId, { x: p.x, y: p.y, type: pType });
      if (pointers.size === 2) { beginGesture(); return true; }
      if (gestureActive) return true;
      const wantsPan = (e.button === 1) || (panTool && e.button === 0);
      if (wantsPan) {
        panDrag = { id: e.pointerId, sx: p.x, sy: p.y, panX: cam.panX, panY: cam.panY };
        if (gestureCb) gestureCb();
        if (stage.setPointerCapture) { try { stage.setPointerCapture(e.pointerId); } catch (_e) {} }
        stage.classList.add('be-canvas-stage--panning-active');
        e.preventDefault();
        return true;
      }
      return false;
    }

    function handlePointerMove(e) {
      if (!enabled) return false;
      if (pointers.has(e.pointerId)) {
        const sp = stagePoint(e);
        const prev = pointers.get(e.pointerId);
        pointers.set(e.pointerId, { x: sp.x, y: sp.y, type: prev ? prev.type : (e.pointerType || 'mouse') });
      }
      if (gestureActive) {
        if (pointers.size >= 2 && gestureStart) {
          const pts = Array.from(pointers.values());
          const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
          const cx = (pts[0].x + pts[1].x) / 2; const cy = (pts[0].y + pts[1].y) / 2;
          const anchorW = { x: (gestureStart.cx - gestureStart.panX) / gestureStart.k, y: (gestureStart.cy - gestureStart.panY) / gestureStart.k };
          cam.k = Math.min(MAX_K, Math.max(minK(), gestureStart.k * dist / gestureStart.dist));
          cam.panX = cx - anchorW.x * cam.k;
          cam.panY = cy - anchorW.y * cam.k;
          apply();
        }
        return true;
      }
      if (panDrag && panDrag.id === e.pointerId) {
        const p = stagePoint(e);
        cam.panX = panDrag.panX + (p.x - panDrag.sx);
        cam.panY = panDrag.panY + (p.y - panDrag.sy);
        apply();
        return true;
      }
      return false;
    }

    function handlePointerUp(e) {
      if (!enabled) return false;
      const wasConsumed = gestureActive || (panDrag && panDrag.id === e.pointerId);
      pointers.delete(e.pointerId);
      if (panDrag && panDrag.id === e.pointerId) {
        panDrag = null;
        stage.classList.remove('be-canvas-stage--panning-active');
        if (stage.releasePointerCapture) { try { stage.releasePointerCapture(e.pointerId); } catch (_e) {} }
      }
      if (pointers.size === 0) { gestureActive = false; gestureStart = null; }
      else if (pointers.size < 2) { gestureStart = null; }
      return Boolean(wasConsumed);
    }

    window.addEventListener('pointerup', handlePointerUp, true);
    window.addEventListener('pointercancel', handlePointerUp, true);
    window.addEventListener('blur', resetAllPointers);

    stage.addEventListener('wheel', function (e) {
      if (!enabled) return;
      e.preventDefault();
      const p = stagePoint(e);
      if (e.ctrlKey || e.metaKey) {
        zoomAt(Math.exp(-e.deltaY * WHEEL_ZOOM_SENSITIVITY * (e.deltaMode === 1 ? 16 : 1)), p.x, p.y);
      } else {
        panBy(-e.deltaX, -e.deltaY);
      }
    }, { passive: false });

    function setPanTool(on) {
      panTool = Boolean(on) && enabled;
      stage.classList.toggle('be-canvas-stage--panning', panTool);
    }

    function startPan(e) {
      if (!enabled || gestureActive) return false;
      const p = stagePoint(e);
      panDrag = { id: e.pointerId, sx: p.x, sy: p.y, panX: cam.panX, panY: cam.panY };
      if (gestureCb) gestureCb();
      if (stage.setPointerCapture && e.pointerId !== undefined) {
        try { stage.setPointerCapture(e.pointerId); } catch (_e) {}
      }
      stage.classList.add('be-canvas-stage--panning-active');
      if (typeof e.preventDefault === 'function') e.preventDefault();
      return true;
    }

    return {
      enabled: enabled,
      state: cam,
      apply: apply,
      screenToWorld: screenToWorld,
      worldToScreen: worldToScreen,
      zoomIn: function () { zoomCentered(BTN_ZOOM_FACTOR); },
      zoomOut: function () { zoomCentered(1 / BTN_ZOOM_FACTOR); },
      zoomAt: zoomAt,
      panBy: panBy,
      fit: fit,
      actualSize: actualSize,
      fitPage: fitPage,
      fitInitial: fitInitial,
      currentPage: currentPage,
      setPanTool: setPanTool,
      startPan: startPan,
      isPanTool: function () { return panTool; },
      handlePointerDown: handlePointerDown,
      handlePointerMove: handlePointerMove,
      handlePointerUp: handlePointerUp,
      onChange: function (cb) { listeners.push(cb); },
      onGestureStart: function (cb) { gestureCb = cb; }
    };
  }

  window.BEAppCamera = { init: init };
})();
