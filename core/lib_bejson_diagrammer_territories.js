/**
 * Module:          lib_bejson_diagrammer_territories.js
 * Family:          Canvas / Diagrammer Territories Core (BEJSON 105 / Release 320)
 * Description:     Baseline Diagram Territories library core for Canvas_Diagrammer.
 *                  Provides spatial grouping, exact rect/circle containment & collision
 *                  guards, inverted-theme color resolution (Light theme -> Dark territory
 *                  colors; Dark theme -> Light territory colors), configuration gating,
 *                  and BEJSON 105 / MFDB v1.40 persistence with legacy 104 upgrade.
 * Version:         1.0.0
 * Release_Version: 320
 * Date Updated:    2026-12-24
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * License:         PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const isNode = (typeof module !== 'undefined' && typeof module.exports !== 'undefined' && typeof require === 'function');

  const CoreLib = isNode
    ? require('./bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? (window.BEJSON || window.BEJSON_CORE) : null);

  const CanvasCore = isNode
    ? require('./lib_bejson_canvas_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_CORE : null);

  const VERSION = '1.0.0';
  const RELEASE_VERSION = 320;
  const MIN_SIZE_PX = 80;
  const MAX_SIZE_PX = 8192;
  const DEFAULT_SIZE_PX = 256;
  const DEFAULT_STEP_PX = 32;
  const PROBE_MAX_STEPS = 30;
  const VALID_KINDS = new Set(['rect', 'circle']);
  const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const HEX_6_RE = /^#[0-9a-f]{6}$/i;
  const HEX_3_RE = /^#[0-9a-f]{3}$/i;
  const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  const MAX_TERRITORIES = 256;

  // Canonical 9-field BEJSON 105 Baseline Territory Schema (diagramterrotories.md §10.1)
  const TERRITORY_FIELDS_105 = [
    { name: 'Territory_Identifier',  type: 'string',  field_uuid: '11111111-1111-4111-8111-111111111101' },
    { name: 'Territory_Kind',        type: 'string',  field_uuid: '11111111-1111-4111-8111-111111111102' },
    { name: 'Territory_Center_X_PX', type: 'number',  field_uuid: '11111111-1111-4111-8111-111111111103' },
    { name: 'Territory_Center_Y_PX', type: 'number',  field_uuid: '11111111-1111-4111-8111-111111111104' },
    { name: 'Territory_Width_PX',    type: 'number',  field_uuid: '11111111-1111-4111-8111-111111111105' },
    { name: 'Territory_Height_PX',   type: 'number',  field_uuid: '11111111-1111-4111-8111-111111111106' },
    { name: 'Territory_Label',       type: 'string',  field_uuid: '11111111-1111-4111-8111-111111111107' },
    { name: 'Territory_Color_Hex',   type: 'string',  field_uuid: '11111111-1111-4111-8111-111111111108' },
    { name: 'Is_Member_Drag_Locked', type: 'boolean', field_uuid: '11111111-1111-4111-8111-111111111109' }
  ];

  // Inverted Opposite-End Grayscale Theme Palettes:
  // When Canvas is in LIGHT theme (white/light grayscale) -> Territories use the opposite DARK end of grayscale.
  // When Canvas is in DARK theme (black/dark grayscale)   -> Territories use the opposite LIGHT end of grayscale.
  const THEME_PALETTES = {
    dark: {
      themeName: 'dark',
      backdropFill: '#141414',
      backdropOpacity: 0.36,
      stroke: '#000000',
      badgeBg: '#000000',
      badgeText: '#FFFFFF',
      memberFill: '#1C1C1C',
      memberText: '#FFFFFF',
      accent: '#DE2626',
      swatches: ['#000000', '#141414', '#262626', '#3A3A3A', '#DE2626']
    },
    light: {
      themeName: 'light',
      backdropFill: '#F0F0F0',
      backdropOpacity: 0.36,
      stroke: '#FFFFFF',
      badgeBg: '#FFFFFF',
      badgeText: '#000000',
      memberFill: '#E8E8E8',
      memberText: '#000000',
      accent: '#DE2626',
      swatches: ['#FFFFFF', '#F0F0F0', '#DCDCDC', '#C4C4C4', '#DE2626']
    }
  };

  function generateUuidV4() {
    if (CoreLib && typeof CoreLib.bejson_core_generate_uuid_v4 === 'function') {
      return CoreLib.bejson_core_generate_uuid_v4();
    }
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : ((r & 0x3) | 0x8);
      return v.toString(16);
    });
  }

  function sanitizeId(raw, fallback) {
    const fb = fallback || ('terr_' + Math.floor(Math.random() * 100000));
    const cleaned = String(raw || '')
      .replace(/\0/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 64);
    if (!cleaned || FORBIDDEN_KEYS.has(cleaned)) return fb;
    return cleaned;
  }

  function sanitizeLabel(raw) {
    const s = String(raw === undefined || raw === null ? '' : raw).replace(/\0/g, '').trim().slice(0, 64);
    return s || 'Territory';
  }

  function normalizeKind(raw) {
    const k = String(raw || 'rect').trim().toLowerCase();
    return VALID_KINDS.has(k) ? k : 'rect';
  }

  function normalizeHex(raw) {
    if (raw === undefined || raw === null) return '';
    const s = String(raw).trim();
    if (!s || s.toLowerCase() === 'auto') return '';
    if (HEX_6_RE.test(s)) return s.toUpperCase();
    if (HEX_3_RE.test(s)) {
      return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toUpperCase();
    }
    return '';
  }

  function computeAutoContrastText(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return '#FFFFFF';
    const r = parseInt(norm.slice(1, 3), 16);
    const g = parseInt(norm.slice(3, 5), 16);
    const b = parseInt(norm.slice(5, 7), 16);
    const lum = (r * 299 + g * 587 + b * 114) / 1000;
    return lum >= 128 ? '#000000' : '#FFFFFF';
  }

  function invertHexColor(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return '';
    const r = (255 - parseInt(norm.slice(1, 3), 16)).toString(16).padStart(2, '0');
    const g = (255 - parseInt(norm.slice(3, 5), 16)).toString(16).padStart(2, '0');
    const b = (255 - parseInt(norm.slice(5, 7), 16)).toString(16).padStart(2, '0');
    return ('#' + r + g + b).toUpperCase();
  }

  /**
   * Returns the inverted theme name for Territory rendering:
   *   activeCanvasTheme === 'light' -> 'dark'
   *   activeCanvasTheme === 'dark'  -> 'light'
   */
  function getInvertedTheme(activeCanvasTheme) {
    return String(activeCanvasTheme || 'dark').toLowerCase() === 'light' ? 'dark' : 'light';
  }

  function getInvertedPalette(activeCanvasTheme) {
    const inv = getInvertedTheme(activeCanvasTheme);
    return Object.assign({}, THEME_PALETTES[inv], {
      swatches: THEME_PALETTES[inv].swatches.slice()
    });
  }

  /**
   * Resolve exact Territory rendering & ambient inheritance colors using inverted theme rules.
   * - Light canvas theme -> Dark theme territory colors.
   * - Dark canvas theme  -> Light theme territory colors.
   * - If territory.color is explicitly set to a custom #RRGGBB hex, use it with luminance-matched
   *   contrast text while preserving the inverted theme accent/opacity.
   */
  function isGrayscaleHex(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return false;
    const r = parseInt(norm.slice(1, 3), 16);
    const g = parseInt(norm.slice(3, 5), 16);
    const b = parseInt(norm.slice(5, 7), 16);
    return Math.abs(r - g) <= 2 && Math.abs(g - b) <= 2 && Math.abs(r - b) <= 2;
  }

  function getHexLuminance(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return 0;
    const r = parseInt(norm.slice(1, 3), 16);
    const g = parseInt(norm.slice(3, 5), 16);
    const b = parseInt(norm.slice(5, 7), 16);
    return (r * 299 + g * 587 + b * 114) / 1000;
  }

  function resolveTerritoryColors(territory, activeCanvasTheme) {
    const invPalette = getInvertedPalette(activeCanvasTheme);
    let customHex = territory ? normalizeHex(territory.color) : '';
    if (!customHex) {
      return {
        invertedTheme: invPalette.themeName,
        backdropFill: invPalette.backdropFill,
        backdropOpacity: invPalette.backdropOpacity,
        stroke: invPalette.stroke,
        badgeBg: invPalette.badgeBg,
        badgeText: invPalette.badgeText,
        memberFill: invPalette.memberFill,
        memberText: invPalette.memberText,
        accent: invPalette.accent
      };
    }
    // Opposite-end grayscale inversion: if a grayscale hex sits on the same luminance side
    // as the active canvas theme, invert it to the opposite end of the grayscale automatically.
    if (isGrayscaleHex(customHex)) {
      const lum = getHexLuminance(customHex);
      const canvasIsLight = String(activeCanvasTheme || 'dark').toLowerCase() === 'light';
      if ((canvasIsLight && lum >= 128) || (!canvasIsLight && lum < 128)) {
        customHex = invertHexColor(customHex);
      }
    }
    const contrast = computeAutoContrastText(customHex);
    return {
      invertedTheme: invPalette.themeName,
      backdropFill: customHex,
      backdropOpacity: invPalette.backdropOpacity,
      stroke: customHex,
      badgeBg: customHex,
      badgeText: contrast,
      memberFill: customHex,
      memberText: contrast,
      accent: invPalette.accent
    };
  }

  function snapValue(val, step) {
    const s = (Number.isFinite(step) && step > 0) ? step : DEFAULT_STEP_PX;
    return Math.round(val / s) * s;
  }

  function clampFinite(val, min, max, fallback) {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, n));
  }

  /**
   * Center-anchored bounding box derivation.
   */
  function getTerritoryBounds(t) {
    const w = clampFinite(t.width, MIN_SIZE_PX, MAX_SIZE_PX, DEFAULT_SIZE_PX);
    const h = t.kind === 'circle' ? w : clampFinite(t.height, MIN_SIZE_PX, MAX_SIZE_PX, w);
    const cx = Number.isFinite(Number(t.cx)) ? Number(t.cx) : 0;
    const cy = Number.isFinite(Number(t.cy)) ? Number(t.cy) : 0;
    return {
      x: cx - w / 2,
      y: cy - h / 2,
      w: w,
      h: h,
      cx: cx,
      cy: cy,
      r: w / 2
    };
  }

  /**
   * Exact point-in-territory containment predicate.
   */
  function isPointInTerritory(t, px, py) {
    if (!t || !Number.isFinite(px) || !Number.isFinite(py)) return false;
    const b = getTerritoryBounds(t);
    if (t.kind === 'circle') {
      return Math.hypot(px - b.cx, py - b.cy) <= b.r;
    }
    return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h;
  }

  function findContainingTerritory(territories, px, py) {
    if (!Array.isArray(territories)) return null;
    for (let i = 0; i < territories.length; i++) {
      if (isPointInTerritory(territories[i], px, py)) {
        return territories[i];
      }
    }
    return null;
  }

  /**
   * Exact primitive-aware non-overlapping collision predicate (rect-rect, circle-circle, circle-rect).
   */
  function territoriesOverlap(a, b) {
    const ba = getTerritoryBounds(a);
    const bb = getTerritoryBounds(b);
    const aCircle = a.kind === 'circle';
    const bCircle = b.kind === 'circle';

    if (aCircle && bCircle) {
      return Math.hypot(ba.cx - bb.cx, ba.cy - bb.cy) < (ba.r + bb.r);
    }
    if (!aCircle && !bCircle) {
      return ba.x < bb.x + bb.w && ba.x + ba.w > bb.x && ba.y < bb.y + bb.h && ba.y + ba.h > bb.y;
    }
    // Circle vs Rect
    const c = aCircle ? ba : bb;
    const r = aCircle ? bb : ba;
    const closestX = Math.max(r.x, Math.min(c.cx, r.x + r.w));
    const closestY = Math.max(r.y, Math.min(c.cy, r.y + r.h));
    return Math.hypot(c.cx - closestX, c.cy - closestY) < c.r;
  }

  function checkCollision(candidate, list, ignoreId) {
    if (!Array.isArray(list)) return false;
    for (let i = 0; i < list.length; i++) {
      if (ignoreId !== undefined && ignoreId !== null && list[i].id === ignoreId) continue;
      if (territoriesOverlap(candidate, list[i])) return true;
    }
    return false;
  }

  function clampCenterToWorld(cx, cy, w, h, worldW, worldH) {
    const halfW = w / 2;
    const halfH = h / 2;
    const maxW = (Number.isFinite(worldW) && worldW >= w) ? worldW : Math.max(w, 2560);
    const maxH = (Number.isFinite(worldH) && worldH >= h) ? worldH : Math.max(h, 1440);
    return {
      cx: Math.max(halfW, Math.min(maxW - halfW, cx)),
      cy: Math.max(halfH, Math.min(maxH - halfH, cy))
    };
  }

  function probeFreeSlot(cx, cy, w, h, kind, list, worldW, worldH, snapSize) {
    const step = (Number.isFinite(snapSize) && snapSize > 0) ? snapSize : DEFAULT_STEP_PX;
    const start = clampCenterToWorld(snapValue(cx, step), snapValue(cy, step), w, h, worldW, worldH);
    const baseCandidate = { kind: kind, cx: start.cx, cy: start.cy, width: w, height: h };
    if (!checkCollision(baseCandidate, list, null)) {
      return { cx: start.cx, cy: start.cy, found: true };
    }
    const strideX = Math.max(step * 2, Math.round(w / 2));
    const strideY = Math.max(step * 2, Math.round(h / 2));
    const maxSteps = PROBE_MAX_STEPS * 2;
    for (let i = 1; i <= maxSteps; i++) {
      const ring = Math.ceil(i / 8);
      const dir = (i - 1) % 8;
      const offsets = [
        [ring * strideX, 0],
        [0, ring * strideY],
        [-ring * strideX, 0],
        [0, -ring * strideY],
        [ring * strideX, ring * strideY],
        [-ring * strideX, ring * strideY],
        [-ring * strideX, -ring * strideY],
        [ring * strideX, -ring * strideY]
      ];
      const clamped = clampCenterToWorld(
        snapValue(start.cx + offsets[dir][0], step),
        snapValue(start.cy + offsets[dir][1], step),
        w, h, worldW, worldH
      );
      const cand = { kind: kind, cx: clamped.cx, cy: clamped.cy, width: w, height: h };
      if (!checkCollision(cand, list, null)) {
        return { cx: clamped.cx, cy: clamped.cy, found: true };
      }
    }
    return { cx: start.cx, cy: start.cy, found: false };
  }

  /**
   * Create a configuration-gated Baseline Territory Store for Canvas_Diagrammer.
   */
  function createTerritoryStore(options) {
    const opts = options && typeof options === 'object' ? options : {};
    const listeners = [];
    const state = {
      enabled: Boolean(opts.enabled),
      worldWidth: clampFinite(opts.worldWidth, 256, 32768, 2560),
      worldHeight: clampFinite(opts.worldHeight, 256, 32768, 1440),
      snapSize: clampFinite(opts.snapSize, 4, 256, DEFAULT_STEP_PX),
      snapToGrid: opts.snapToGrid !== false,
      territories: [],
      selectedTerritoryId: null,
      nextSeq: 1
    };

    function notify(eventType) {
      listeners.forEach(function (fn) {
        try { fn(eventType, state); } catch (_e) { /* listener isolation */ }
      });
    }

    function subscribe(fn) {
      if (typeof fn === 'function') listeners.push(fn);
      return function unsubscribe() {
        const idx = listeners.indexOf(fn);
        if (idx !== -1) listeners.splice(idx, 1);
      };
    }

    function isEnabled() {
      return state.enabled;
    }

    function setEnabled(flag) {
      const next = Boolean(flag);
      if (state.enabled !== next) {
        state.enabled = next;
        if (!next) state.selectedTerritoryId = null;
        notify('territories:gate');
      }
      return state.enabled;
    }

    function gateError() {
      return { ok: false, gated: true, error: 'Territories are disabled by configuration gate.' };
    }

    function getTerritories() {
      return state.territories.slice();
    }

    function getRenderableTerritories() {
      return state.enabled ? state.territories.slice() : [];
    }

    function getTerritoryById(id) {
      return state.territories.find(function (t) { return t.id === id; }) || null;
    }

    function selectTerritory(id) {
      if (!state.enabled) {
        state.selectedTerritoryId = null;
        return null;
      }
      if (id === null || id === undefined) {
        state.selectedTerritoryId = null;
      } else {
        const found = getTerritoryById(id);
        state.selectedTerritoryId = found ? found.id : null;
      }
      notify('territory:select');
      return state.selectedTerritoryId;
    }

    function addTerritory(params) {
      if (!state.enabled) return gateError();
      if (state.territories.length >= MAX_TERRITORIES) {
        return { ok: false, error: 'Maximum Territory limit (' + MAX_TERRITORIES + ') reached.' };
      }
      const p = params && typeof params === 'object' ? params : {};
      const kind = normalizeKind(p.kind);
      const rawW = p.width !== undefined ? p.width : (p.size !== undefined ? p.size : DEFAULT_SIZE_PX);
      const rawH = kind === 'circle' ? rawW : (p.height !== undefined ? p.height : rawW);
      const w = clampFinite(rawW, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldWidth), DEFAULT_SIZE_PX);
      const h = kind === 'circle' ? w : clampFinite(rawH, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldHeight), w);
      const reqCx = Number.isFinite(Number(p.cx)) ? Number(p.cx) : Math.round(state.worldWidth / 2);
      const reqCy = Number.isFinite(Number(p.cy)) ? Number(p.cy) : Math.round(state.worldHeight / 2);

      const slot = probeFreeSlot(reqCx, reqCy, w, h, kind, state.territories, state.worldWidth, state.worldHeight, state.snapToGrid ? state.snapSize : 1);
      if (!slot.found) {
        return { ok: false, error: 'No non-overlapping Territory slot available on canvas.' };
      }

      const seq = state.nextSeq++;
      let id = sanitizeId(p.id, 'terr_' + seq);
      while (getTerritoryById(id)) {
        id = sanitizeId(id + '_' + state.nextSeq++, 'terr_' + state.nextSeq);
      }

      const terr = {
        recordUuid: generateUuidV4(),
        id: id,
        kind: kind,
        cx: slot.cx,
        cy: slot.cy,
        width: w,
        height: h,
        label: sanitizeLabel(p.label || ('Territory ' + seq)),
        color: normalizeHex(p.color), // '' = dynamic inverted theme color
        isMemberDragLocked: Boolean(p.isMemberDragLocked)
      };

      state.territories.push(terr);
      state.selectedTerritoryId = terr.id;
      notify('territory:add');
      return { ok: true, territory: terr };
    }

    function updateTerritory(id, patch) {
      if (!state.enabled) return gateError();
      const terr = getTerritoryById(id);
      if (!terr) return { ok: false, error: 'Territory not found: ' + id };
      const p = patch && typeof patch === 'object' ? patch : {};

      const nextKind = p.kind !== undefined ? normalizeKind(p.kind) : terr.kind;
      const nextW = p.width !== undefined ? clampFinite(p.width, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldWidth), terr.width) : terr.width;
      const nextH = nextKind === 'circle'
        ? nextW
        : (p.height !== undefined ? clampFinite(p.height, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldHeight), terr.height) : terr.height);
      const rawCx = p.cx !== undefined ? Number(p.cx) : terr.cx;
      const rawCy = p.cy !== undefined ? Number(p.cy) : terr.cy;
      const clamped = clampCenterToWorld(
        Number.isFinite(rawCx) ? rawCx : terr.cx,
        Number.isFinite(rawCy) ? rawCy : terr.cy,
        nextW, nextH, state.worldWidth, state.worldHeight
      );

      const candidate = { kind: nextKind, cx: clamped.cx, cy: clamped.cy, width: nextW, height: nextH };
      if (checkCollision(candidate, state.territories, terr.id)) {
        return { ok: false, collision: true, error: 'Territory update blocked by neighboring Territory collision.' };
      }

      terr.kind = nextKind;
      terr.width = nextW;
      terr.height = nextH;
      terr.cx = clamped.cx;
      terr.cy = clamped.cy;
      if (p.label !== undefined) terr.label = sanitizeLabel(p.label);
      if (p.color !== undefined) terr.color = normalizeHex(p.color);
      if (p.isMemberDragLocked !== undefined) terr.isMemberDragLocked = Boolean(p.isMemberDragLocked);

      notify('territory:update');
      return { ok: true, territory: terr };
    }

    function moveTerritory(id, targetCx, targetCy) {
      if (!state.enabled) return gateError();
      const terr = getTerritoryById(id);
      if (!terr) return { ok: false, error: 'Territory not found: ' + id };
      if (!Number.isFinite(Number(targetCx)) || !Number.isFinite(Number(targetCy))) {
        return { ok: false, error: 'Invalid non-finite Territory coordinates.' };
      }
      const snappedX = state.snapToGrid ? snapValue(Number(targetCx), state.snapSize) : Number(targetCx);
      const snappedY = state.snapToGrid ? snapValue(Number(targetCy), state.snapSize) : Number(targetCy);
      const clamped = clampCenterToWorld(snappedX, snappedY, terr.width, terr.height, state.worldWidth, state.worldHeight);
      const candidate = { kind: terr.kind, cx: clamped.cx, cy: clamped.cy, width: terr.width, height: terr.height };
      if (checkCollision(candidate, state.territories, terr.id)) {
        return { ok: false, collision: true, error: 'Territory move blocked by collision.' };
      }
      const dx = clamped.cx - terr.cx;
      const dy = clamped.cy - terr.cy;
      terr.cx = clamped.cx;
      terr.cy = clamped.cy;
      notify('territory:move');
      return { ok: true, territory: terr, dx: dx, dy: dy, isMemberDragLocked: terr.isMemberDragLocked };
    }

    function resizeTerritory(id, deltaW, deltaH) {
      if (!state.enabled) return gateError();
      const terr = getTerritoryById(id);
      if (!terr) return { ok: false, error: 'Territory not found: ' + id };
      const dw = Number.isFinite(Number(deltaW)) ? Number(deltaW) : 0;
      const dh = terr.kind === 'circle' ? dw : (Number.isFinite(Number(deltaH)) ? Number(deltaH) : dw);
      const nextW = clampFinite(terr.width + dw, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldWidth), terr.width);
      const nextH = terr.kind === 'circle'
        ? nextW
        : clampFinite(terr.height + dh, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldHeight), terr.height);

      // Keep center (cx, cy) stationary for center-pinned controls & enforce world bounds
      if ((nextW > terr.width || nextH > terr.height) && (
        terr.cx - nextW / 2 < 0 ||
        terr.cy - nextH / 2 < 0 ||
        terr.cx + nextW / 2 > state.worldWidth ||
        terr.cy + nextH / 2 > state.worldHeight
      )) {
        return { ok: false, boundsBlocked: true, error: 'Territory expansion blocked by canvas world bounds.' };
      }
      const candidate = { kind: terr.kind, cx: terr.cx, cy: terr.cy, width: nextW, height: nextH };
      if ((nextW > terr.width || nextH > terr.height) && checkCollision(candidate, state.territories, terr.id)) {
        return { ok: false, collision: true, error: 'Territory expansion blocked by neighbor collision.' };
      }
      terr.width = nextW;
      terr.height = nextH;
      notify('territory:resize');
      return { ok: true, territory: terr };
    }

    function deleteTerritory(id) {
      if (!state.enabled) return gateError();
      const idx = state.territories.findIndex(function (t) { return t.id === id; });
      if (idx === -1) return { ok: false, error: 'Territory not found: ' + id };
      state.territories.splice(idx, 1);
      if (state.selectedTerritoryId === id) state.selectedTerritoryId = null;
      notify('territory:delete');
      return { ok: true };
    }

    function clearTerritories() {
      state.territories = [];
      state.selectedTerritoryId = null;
      notify('territory:clear');
    }

    function findContaining(px, py) {
      if (!state.enabled) return null;
      return findContainingTerritory(state.territories, px, py);
    }

    function resolveColors(territory, activeCanvasTheme) {
      return resolveTerritoryColors(territory, activeCanvasTheme);
    }

    /**
     * Export current Territories as a validator-compliant BEJSON 105 entity document.
     */
    function exportBejson105() {
      const rows = state.territories.map(function (t) {
        return [
          t.recordUuid || generateUuidV4(),
          t.id,
          t.kind,
          t.cx,
          t.cy,
          t.width,
          t.height,
          t.label,
          t.color || '',
          Boolean(t.isMemberDragLocked)
        ];
      });
      return {
        Format: 'BEJSON',
        Format_Version: '105',
        Format_Creator: 'Elton Boehnen',
        Parent_Hierarchy: '../105a.mfdb.bejson',
        Records_Type: ['Territory'],
        Fields: TERRITORY_FIELDS_105.map(function (f) { return Object.assign({}, f); }),
        Values: rows
      };
    }

    /**
     * Import BEJSON 105 or legacy BEJSON 104 Territory entity document with hostile input sanitization.
     */
    function importBejson(doc) {
      if (!doc || typeof doc !== 'object' || doc.Format !== 'BEJSON') {
        throw new Error('Invalid Territory BEJSON document: missing Format="BEJSON".');
      }
      if (!Array.isArray(doc.Fields) || !Array.isArray(doc.Values)) {
        throw new Error('Invalid Territory BEJSON document: Fields and Values must be arrays.');
      }

      const is105 = /^105/.test(String(doc.Format_Version || ''));
      const offset = is105 ? 1 : 0;
      const fm = Object.create(null);
      doc.Fields.forEach(function (f, i) {
        if (f && typeof f.name === 'string' && !FORBIDDEN_KEYS.has(f.name)) {
          fm[f.name] = i + offset;
        }
      });

      const imported = [];
      const seenIds = new Set();
      const seenUuids = new Set();
      const maxRows = Math.min(doc.Values.length, MAX_TERRITORIES);
      for (let r = 0; r < maxRows; r++) {
        const row = doc.Values[r];
        if (!Array.isArray(row)) continue;

        let id = sanitizeId(
          fm.Territory_Identifier !== undefined ? row[fm.Territory_Identifier] : row[fm.terr_id],
          'terr_' + (r + 1)
        );
        if (seenIds.has(id)) {
          let suffix = 2;
          while (seenIds.has(id + '_' + suffix)) suffix++;
          id = sanitizeId(id + '_' + suffix, 'terr_' + (r + 1) + '_' + suffix);
        }
        const kind = normalizeKind(
          fm.Territory_Kind !== undefined ? row[fm.Territory_Kind] : row[fm.terr_kind]
        );
        const rawW = fm.Territory_Width_PX !== undefined ? row[fm.Territory_Width_PX] : row[fm.terr_size];
        const rawH = kind === 'circle'
          ? rawW
          : (fm.Territory_Height_PX !== undefined ? row[fm.Territory_Height_PX] : rawW);
        const w = clampFinite(rawW, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldWidth), DEFAULT_SIZE_PX);
        const h = kind === 'circle' ? w : clampFinite(rawH, MIN_SIZE_PX, Math.min(MAX_SIZE_PX, state.worldHeight), w);

        const rawCx = fm.Territory_Center_X_PX !== undefined ? row[fm.Territory_Center_X_PX] : row[fm.terr_cx];
        const rawCy = fm.Territory_Center_Y_PX !== undefined ? row[fm.Territory_Center_Y_PX] : row[fm.terr_cy];
        const clamped = clampCenterToWorld(
          Number.isFinite(Number(rawCx)) ? Number(rawCx) : Math.round(state.worldWidth / 2),
          Number.isFinite(Number(rawCy)) ? Number(rawCy) : Math.round(state.worldHeight / 2),
          w, h, state.worldWidth, state.worldHeight
        );

        const label = sanitizeLabel(
          fm.Territory_Label !== undefined ? row[fm.Territory_Label] : row[fm.terr_label]
        );
        const color = normalizeHex(
          fm.Territory_Color_Hex !== undefined ? row[fm.Territory_Color_Hex] : row[fm.terr_color]
        );
        const locked = fm.Is_Member_Drag_Locked !== undefined ? Boolean(row[fm.Is_Member_Drag_Locked]) : false;

        let recUuid = (is105 && typeof row[0] === 'string' && UUID_V4_RE.test(row[0])) ? row[0] : generateUuidV4();
        if (seenUuids.has(recUuid.toLowerCase())) {
          recUuid = generateUuidV4();
        }
        const cand = {
          recordUuid: recUuid,
          id: id,
          kind: kind,
          cx: clamped.cx,
          cy: clamped.cy,
          width: w,
          height: h,
          label: label,
          color: color,
          isMemberDragLocked: locked
        };

        if (!checkCollision(cand, imported, null)) {
          seenIds.add(cand.id);
          seenUuids.add(cand.recordUuid.toLowerCase());
          imported.push(cand);
        }
      }

      state.territories = imported;
      state.selectedTerritoryId = null;
      state.nextSeq = imported.length + 1;
      notify('territory:import');
      return { ok: true, count: imported.length };
    }

    return {
      state: state,
      subscribe: subscribe,
      isEnabled: isEnabled,
      setEnabled: setEnabled,
      getTerritories: getTerritories,
      getRenderableTerritories: getRenderableTerritories,
      getTerritoryById: getTerritoryById,
      selectTerritory: selectTerritory,
      addTerritory: addTerritory,
      updateTerritory: updateTerritory,
      moveTerritory: moveTerritory,
      resizeTerritory: resizeTerritory,
      deleteTerritory: deleteTerritory,
      clearTerritories: clearTerritories,
      findContaining: findContaining,
      resolveColors: resolveColors,
      exportBejson105: exportBejson105,
      importBejson: importBejson
    };
  }

  const API = {
    VERSION: VERSION,
    RELEASE_VERSION: RELEASE_VERSION,
    MIN_SIZE_PX: MIN_SIZE_PX,
    MAX_SIZE_PX: MAX_SIZE_PX,
    DEFAULT_SIZE_PX: DEFAULT_SIZE_PX,
    DEFAULT_STEP_PX: DEFAULT_STEP_PX,
    TERRITORY_FIELDS_105: TERRITORY_FIELDS_105,
    THEME_PALETTES: THEME_PALETTES,
    getInvertedTheme: getInvertedTheme,
    getInvertedPalette: getInvertedPalette,
    invertHexColor: invertHexColor,
    computeAutoContrastText: computeAutoContrastText,
    resolveTerritoryColors: resolveTerritoryColors,
    getTerritoryBounds: getTerritoryBounds,
    isPointInTerritory: isPointInTerritory,
    findContainingTerritory: findContainingTerritory,
    territoriesOverlap: territoriesOverlap,
    checkCollision: checkCollision,
    probeFreeSlot: probeFreeSlot,
    createTerritoryStore: createTerritoryStore
  };

  if (typeof window !== 'undefined') {
    window.BEJSON_DIAGRAMMER_TERRITORIES = API;
  }
  if (isNode) {
    module.exports = API;
  }
})();
