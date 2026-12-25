/**
 * Library:        lib_bejson_Canvas_Paint_brushes.js
 * Family:         Canvas_Paint
 * Description:    Deterministic raster brush & tool engine operating directly on
 *                 the BEJSON positional pixel grid (Values[y][x] = integer 0..9).
 *                 Supports: pixel, round, square, spray, calligraphy, eraser,
 *                 line (solid or dashed), rect, circle, paint bucket (4-connected
 *                 flood fill & global replace), and scissor (cut/copy/paste/move).
 * Version:        1.1.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  4d9f62b1-90c4-47a2-8c1e-6b3e5a229d34
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  function createSeededRng(seed) {
    let s = (Number(seed) >>> 0) || 0x1337BEEF;
    return function nextFloat() {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function createBoundsTracker() {
    return {
      minX: Infinity,
      minY: Infinity,
      maxX: -Infinity,
      maxY: -Infinity,
      changedCount: 0
    };
  }

  function plotPixel(pixels, width, height, x, y, colorIndex, tracker) {
    const ix = Math.round(x);
    const iy = Math.round(y);
    if (ix < 0 || ix >= width || iy < 0 || iy >= height) return false;
    const prev = pixels[iy][ix];
    if (prev !== colorIndex) {
      pixels[iy][ix] = colorIndex;
      tracker.changedCount++;
    }
    if (ix < tracker.minX) tracker.minX = ix;
    if (iy < tracker.minY) tracker.minY = iy;
    if (ix > tracker.maxX) tracker.maxX = ix;
    if (iy > tracker.maxY) tracker.maxY = iy;
    return true;
  }

  function finalizeTracker(tracker) {
    if (tracker.minX === Infinity) {
      return { changedCount: 0, bounds: null };
    }
    return {
      changedCount: tracker.changedCount,
      bounds: {
        minX: tracker.minX,
        minY: tracker.minY,
        maxX: tracker.maxX,
        maxY: tracker.maxY
      }
    };
  }

  function normalizeSize(rawSize) {
    const s = Math.floor(Number(rawSize));
    if (!Number.isFinite(s) || s < 1) return 1;
    return Math.min(s, 256);
  }

  function stampBrush(pixels, width, height, cx, cy, options, tracker, rng) {
    const opts = options || {};
    const brush = Schemas.normalizeBrushType(opts.brush || 'round', 'round');
    const color = (brush === 'eraser')
      ? 0
      : Schemas.normalizeColorIndex(opts.color, 1);
    const size = normalizeSize(opts.size !== undefined ? opts.size : 1);
    const ix = Math.round(cx);
    const iy = Math.round(cy);

    if (brush === 'pixel' || (size === 1 && brush !== 'spray')) {
      plotPixel(pixels, width, height, ix, iy, color, tracker);
      return;
    }

    if (brush === 'round' || brush === 'eraser') {
      const r = (size - 1) / 2;
      const rSq = (r + 0.25) * (r + 0.25);
      const minDx = Math.floor(-r);
      const maxDx = Math.ceil(r);
      for (let dy = minDx; dy <= maxDx; dy++) {
        for (let dx = minDx; dx <= maxDx; dx++) {
          if (dx * dx + dy * dy <= rSq) {
            plotPixel(pixels, width, height, ix + dx, iy + dy, color, tracker);
          }
        }
      }
      return;
    }

    if (brush === 'square') {
      const halfFloor = Math.floor(size / 2);
      const startX = ix - halfFloor;
      const startY = iy - halfFloor;
      for (let dy = 0; dy < size; dy++) {
        for (let dx = 0; dx < size; dx++) {
          plotPixel(pixels, width, height, startX + dx, startY + dy, color, tracker);
        }
      }
      return;
    }

    if (brush === 'spray') {
      const r = Math.max(1, size / 2);
      const density = Math.max(0.05, Math.min(1, Number(opts.density !== undefined ? opts.density : 0.35)));
      const area = Math.PI * r * r;
      const dots = Math.max(1, Math.round(area * density));
      const rand = rng || createSeededRng(opts.seed !== undefined ? opts.seed : 1337);
      for (let i = 0; i < dots; i++) {
        const theta = rand() * Math.PI * 2;
        const dist = Math.sqrt(rand()) * r;
        const px = Math.round(ix + Math.cos(theta) * dist);
        const py = Math.round(iy + Math.sin(theta) * dist);
        plotPixel(pixels, width, height, px, py, color, tracker);
      }
      return;
    }

    if (brush === 'calligraphy') {
      const angleDeg = Number.isFinite(Number(opts.angle)) ? Number(opts.angle) : 45;
      const rad = (angleDeg * Math.PI) / 180;
      const cosA = Math.cos(rad);
      const sinA = Math.sin(rad);
      const halfLen = (size - 1) / 2;
      const halfThick = Math.max(0.5, size / 6);
      const bound = Math.ceil(halfLen + halfThick) + 1;
      for (let dy = -bound; dy <= bound; dy++) {
        for (let dx = -bound; dx <= bound; dx++) {
          const along = dx * cosA + dy * sinA;
          const across = -dx * sinA + dy * cosA;
          if (Math.abs(along) <= halfLen + 0.35 && Math.abs(across) <= halfThick) {
            plotPixel(pixels, width, height, ix + dx, iy + dy, color, tracker);
          }
        }
      }
    }
  }

  function drawLineSegment(pixels, width, height, x0, y0, x1, y1, options, tracker, rng) {
    if (!Number.isFinite(Number(x0)) || !Number.isFinite(Number(y0)) ||
        !Number.isFinite(Number(x1)) || !Number.isFinite(Number(y1))) {
      throw new Error('Line coordinates must be finite numbers.');
    }
    const maxCoord = Math.max(width, height) * 4 + 1024;
    let ix0 = Math.max(-maxCoord, Math.min(maxCoord, Math.round(Number(x0))));
    let iy0 = Math.max(-maxCoord, Math.min(maxCoord, Math.round(Number(y0))));
    const ix1 = Math.max(-maxCoord, Math.min(maxCoord, Math.round(Number(x1))));
    const iy1 = Math.max(-maxCoord, Math.min(maxCoord, Math.round(Number(y1))));
    const dashLen = (options && Number(options.dash) > 0) ? Math.floor(Number(options.dash)) : 0;

    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const maxSteps = Math.max(width + height, 1024) * 8;
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;
    let step = 0;

    while (true) {
      if (dashLen === 0 || (Math.floor(step / dashLen) % 2 === 0)) {
        stampBrush(pixels, width, height, ix0, iy0, options, tracker, rng);
      }
      if (ix0 === ix1 && iy0 === iy1 || step >= maxSteps) break;
      const e2 = 2 * err;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
      step++;
    }
  }

  function applyDot(pixels, width, height, x, y, options) {
    const tracker = createBoundsTracker();
    const rng = createSeededRng(options && options.seed !== undefined ? options.seed : 1337);
    stampBrush(pixels, width, height, x, y, options, tracker, rng);
    return finalizeTracker(tracker);
  }

  function applyLine(pixels, width, height, x0, y0, x1, y1, options) {
    const tracker = createBoundsTracker();
    const rng = createSeededRng(options && options.seed !== undefined ? options.seed : 1337);
    drawLineSegment(pixels, width, height, x0, y0, x1, y1, options, tracker, rng);
    return finalizeTracker(tracker);
  }

  function applyStroke(pixels, width, height, points, options) {
    const tracker = createBoundsTracker();
    if (!Array.isArray(points) || points.length === 0) {
      return finalizeTracker(tracker);
    }
    const rng = createSeededRng(options && options.seed !== undefined ? options.seed : 1337);
    if (points.length === 1) {
      stampBrush(pixels, width, height, points[0].x, points[0].y, options, tracker, rng);
      return finalizeTracker(tracker);
    }
    for (let i = 0; i < points.length - 1; i++) {
      drawLineSegment(
        pixels, width, height,
        points[i].x, points[i].y,
        points[i + 1].x, points[i + 1].y,
        options, tracker, rng
      );
    }
    return finalizeTracker(tracker);
  }

  function applyRect(pixels, width, height, x, y, rectW, rectH, options) {
    const opts = options || {};
    const color = Schemas.normalizeColorIndex(opts.color, 1);
    const fill = Boolean(opts.fill);
    const ix = Math.round(x);
    const iy = Math.round(y);
    const iw = Math.round(rectW);
    const ih = Math.round(rectH);
    const tracker = createBoundsTracker();

    if (iw <= 0 || ih <= 0) return finalizeTracker(tracker);

    if (fill) {
      const xStart = Math.max(0, ix);
      const yStart = Math.max(0, iy);
      const xEnd = Math.min(width - 1, ix + iw - 1);
      const yEnd = Math.min(height - 1, iy + ih - 1);
      for (let py = yStart; py <= yEnd; py++) {
        for (let px = xStart; px <= xEnd; px++) {
          plotPixel(pixels, width, height, px, py, color, tracker);
        }
      }
      return finalizeTracker(tracker);
    }

    const x2 = ix + iw - 1;
    const y2 = iy + ih - 1;
    const strokeOpts = Object.assign({}, opts, { color: color, brush: opts.brush || 'pixel' });
    const rng = createSeededRng(opts.seed !== undefined ? opts.seed : 1337);
    drawLineSegment(pixels, width, height, ix, iy, x2, iy, strokeOpts, tracker, rng);
    drawLineSegment(pixels, width, height, x2, iy, x2, y2, strokeOpts, tracker, rng);
    drawLineSegment(pixels, width, height, x2, y2, ix, y2, strokeOpts, tracker, rng);
    drawLineSegment(pixels, width, height, ix, y2, ix, iy, strokeOpts, tracker, rng);
    return finalizeTracker(tracker);
  }

  function applyCircle(pixels, width, height, cx, cy, radius, options) {
    if (!Number.isFinite(Number(cx)) || !Number.isFinite(Number(cy)) || !Number.isFinite(Number(radius))) {
      throw new Error('Circle coordinates and radius must be finite numbers.');
    }
    const opts = options || {};
    const color = Schemas.normalizeColorIndex(opts.color, 1);
    const fill = Boolean(opts.fill);
    const icx = Math.round(Number(cx));
    const icy = Math.round(Number(cy));
    const maxR = Math.max(width, height) * 2;
    const r = Math.max(0, Math.min(maxR, Math.round(Number(radius))));
    const tracker = createBoundsTracker();

    if (fill) {
      const rSq = (r + 0.25) * (r + 0.25);
      const minDy = Math.max(-r, -icy);
      const maxDy = Math.min(r, height - 1 - icy);
      const minDx = Math.max(-r, -icx);
      const maxDx = Math.min(r, width - 1 - icx);
      for (let dy = minDy; dy <= maxDy; dy++) {
        for (let dx = minDx; dx <= maxDx; dx++) {
          if (dx * dx + dy * dy <= rSq) {
            plotPixel(pixels, width, height, icx + dx, icy + dy, color, tracker);
          }
        }
      }
      return finalizeTracker(tracker);
    }

    const strokeOpts = Object.assign({}, opts, { color: color, brush: opts.brush || 'pixel' });
    const rng = createSeededRng(opts.seed !== undefined ? opts.seed : 1337);
    let x = r;
    let y = 0;
    let d = 1 - r;
    function plotOctants(ox, oy) {
      stampBrush(pixels, width, height, icx + ox, icy + oy, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx - ox, icy + oy, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx + ox, icy - oy, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx - ox, icy - oy, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx + oy, icy + ox, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx - oy, icy + ox, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx + oy, icy - ox, strokeOpts, tracker, rng);
      stampBrush(pixels, width, height, icx - oy, icy - ox, strokeOpts, tracker, rng);
    }
    while (x >= y) {
      plotOctants(x, y);
      y++;
      if (d < 0) {
        d += 2 * y + 1;
      } else {
        x--;
        d += 2 * (y - x) + 1;
      }
    }
    return finalizeTracker(tracker);
  }

  /**
   * Paint Bucket: 4-connected scanline flood fill (default) or global color replace (--global).
   */
  function applyFloodFill(pixels, width, height, startX, startY, colorIndex, options) {
    const opts = options || {};
    const sx = Math.round(startX);
    const sy = Math.round(startY);
    const fillColor = Schemas.normalizeColorIndex(colorIndex, 1);
    const tracker = createBoundsTracker();
    if (sx < 0 || sx >= width || sy < 0 || sy >= height) {
      return finalizeTracker(tracker);
    }
    const targetColor = pixels[sy][sx];
    if (targetColor === fillColor) {
      return finalizeTracker(tracker);
    }

    if (opts.global) {
      for (let y = 0; y < height; y++) {
        const row = pixels[y];
        for (let x = 0; x < width; x++) {
          if (row[x] === targetColor) {
            plotPixel(pixels, width, height, x, y, fillColor, tracker);
          }
        }
      }
      return finalizeTracker(tracker);
    }

    const stack = [[sx, sy]];
    while (stack.length > 0) {
      const pt = stack.pop();
      const x = pt[0];
      const y = pt[1];
      if (y < 0 || y >= height) continue;
      const row = pixels[y];
      if (row[x] !== targetColor) continue;

      let left = x;
      while (left > 0 && row[left - 1] === targetColor) left--;
      let right = x;
      while (right < width - 1 && row[right + 1] === targetColor) right++;

      let spanAbove = false;
      let spanBelow = false;
      for (let px = left; px <= right; px++) {
        row[px] = fillColor;
        tracker.changedCount++;
        if (px < tracker.minX) tracker.minX = px;
        if (px > tracker.maxX) tracker.maxX = px;
        if (y < tracker.minY) tracker.minY = y;
        if (y > tracker.maxY) tracker.maxY = y;

        if (y > 0) {
          const matchUp = pixels[y - 1][px] === targetColor;
          if (!spanAbove && matchUp) {
            stack.push([px, y - 1]);
            spanAbove = true;
          } else if (spanAbove && !matchUp) {
            spanAbove = false;
          }
        }
        if (y < height - 1) {
          const matchDown = pixels[y + 1][px] === targetColor;
          if (!spanBelow && matchDown) {
            stack.push([px, y + 1]);
            spanBelow = true;
          } else if (spanBelow && !matchDown) {
            spanBelow = false;
          }
        }
      }
    }

    return finalizeTracker(tracker);
  }

  /**
   * Scissor Tool: Extract rectangular region from (x1,y1) to (x2,y2) inclusive.
   * Automatically normalizes coordinate order and clamps to canvas bounds.
   * Unless options.copy === true, clears the source region to options.bg (default 0 White).
   */
  function applyScissor(pixels, width, height, x1, y1, x2, y2, options) {
    const opts = options || {};
    const rx1 = Math.max(0, Math.min(width - 1, Math.round(Math.min(x1, x2))));
    const ry1 = Math.max(0, Math.min(height - 1, Math.round(Math.min(y1, y2))));
    const rx2 = Math.max(0, Math.min(width - 1, Math.round(Math.max(x1, x2))));
    const ry2 = Math.max(0, Math.min(height - 1, Math.round(Math.max(y1, y2))));

    const clipW = rx2 - rx1 + 1;
    const clipH = ry2 - ry1 + 1;
    const copyOnly = Boolean(opts.copy);
    const bgColor = Schemas.normalizeColorIndex(opts.bg !== undefined ? opts.bg : 0, 0);

    const clipPixels = new Array(clipH);
    let clearedCount = 0;
    for (let cy = 0; cy < clipH; cy++) {
      const row = new Array(clipW);
      const srcRow = pixels[ry1 + cy];
      for (let cx = 0; cx < clipW; cx++) {
        row[cx] = srcRow[rx1 + cx];
        if (!copyOnly && srcRow[rx1 + cx] !== bgColor) {
          srcRow[rx1 + cx] = bgColor;
          clearedCount++;
        }
      }
      clipPixels[cy] = row;
    }

    return {
      width: clipW,
      height: clipH,
      sourceBounds: { x1: rx1, y1: ry1, x2: rx2, y2: ry2 },
      copyOnly: copyOnly,
      clearedCount: clearedCount,
      pixels: clipPixels
    };
  }

  /**
   * Paste a scissor clipboard pixel matrix at top-left destination (dx, dy).
   * If options.transparent is a valid color index (e.g. 0), pixels matching it are skipped.
   */
  function applyPaste(pixels, width, height, dx, dy, clipPixels, options) {
    const opts = options || {};
    const destX = Math.round(dx);
    const destY = Math.round(dy);
    const hasTrans = opts.transparent !== undefined && opts.transparent !== null && opts.transparent !== '';
    const transColor = hasTrans ? Schemas.normalizeColorIndex(opts.transparent, 0) : -1;
    const tracker = createBoundsTracker();

    if (!Array.isArray(clipPixels) || clipPixels.length === 0) {
      return finalizeTracker(tracker);
    }

    for (let cy = 0; cy < clipPixels.length; cy++) {
      const row = clipPixels[cy];
      if (!Array.isArray(row)) continue;
      for (let cx = 0; cx < row.length; cx++) {
        const val = row[cx];
        if (!Schemas.isValidColorIndex(val)) continue;
        if (hasTrans && val === transColor) continue;
        plotPixel(pixels, width, height, destX + cx, destY + cy, val, tracker);
      }
    }

    return finalizeTracker(tracker);
  }

  const PaintBrushesExports = {
    createSeededRng: createSeededRng,
    stampBrush: stampBrush,
    applyDot: applyDot,
    applyLine: applyLine,
    applyStroke: applyStroke,
    applyRect: applyRect,
    applyCircle: applyCircle,
    applyFloodFill: applyFloodFill,
    applyScissor: applyScissor,
    applyPaste: applyPaste
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintBrushesExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_BRUSHES = PaintBrushesExports;
  }
})();
