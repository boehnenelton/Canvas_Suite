/**
 * Module: js/app_tools.js
 * Purpose: Tool registry (Selector, Shape, Paint, Line) and dual horizontally-scrollable toolbars.
 */

(function () {
  'use strict';

  const HAND_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M18 11V6a2 2 0 0 0-4 0v4"/><path d="M14 10V4a2 2 0 0 0-4 0v6"/><path d="M10 10.5V5a2 2 0 0 0-4 0v9"/><path d="M18 11a2 2 0 1 1 4 0v4a7 7 0 0 1-7 7h-2c-2.8 0-4.5-1.4-5.7-3.4L4.2 13.5a2 2 0 0 1 3.2-2.4L9 13"/></svg>`;
  const SHAPES_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="10" height="10"/><polygon points="15,11 21,21 9,21"/></svg>`;
  const PAINT_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M19 11l-8-8-8 8 8 8 8-8z"/><path d="M19 15c1.5 1.5 2 3 2 4a2 2 0 1 1-4 0c0-1 .5-2.5 2-4z"/></svg>`;
  const LINE_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><line x1="4" y1="20" x2="20" y2="4"/><polyline points="14 4 20 4 20 10"/></svg>`;

  const SQUARE_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="4" y="4" width="16" height="16"/></svg>`;
  const CIRCLE_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/></svg>`;
  const RECT_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="2" y="6" width="20" height="12"/></svg>`;
  const DIAMOND_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12,3 21,12 12,21 3,12"/></svg>`;
  const TERRITORY_SVG = `<svg class="be-tool-btn__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray="4 2" aria-hidden="true"><rect x="3" y="3" width="18" height="18"/><rect x="3" y="3" width="8" height="4" fill="currentColor" stroke="none"/></svg>`;

  function init(ctx) {
    const store = ctx.store;
    const state = store.state;
    const mainToolsTrack = ctx.mainToolsTrack;
    const toolOptionsTrack = ctx.toolOptionsTrack;
    const stage = ctx.stage;
    const territoryStore = ctx.territoryStore || null;
    const Schemas = window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS;

    function getToolRegistry() {
      const swatches = Schemas.getPaintSwatches(state.theme);
      const registry = [
        {
          id: 'selector',
          label: 'Selector',
          icon: HAND_SVG,
          defaultOption: 'selector-primary',
          options: [
            { id: 'selector-primary', label: 'Selector', icon: HAND_SVG },
            { id: 'selector-pan', label: 'Pan', icon: HAND_SVG }
          ]
        },
        {
          id: 'shape',
          label: 'Shape',
          icon: SHAPES_SVG,
          defaultOption: 'square',
          options: [
            { id: 'square', label: 'Square', icon: SQUARE_SVG },
            { id: 'circle', label: 'Circle', icon: CIRCLE_SVG },
            { id: 'rectangle', label: 'Rectangle', icon: RECT_SVG },
            { id: 'diamond', label: 'Diamond', icon: DIAMOND_SVG }
          ]
        },
        {
          id: 'paint',
          label: 'Paint',
          icon: PAINT_SVG,
          defaultOption: swatches[0],
          options: swatches.map(function (hex, idx) {
            return {
              id: hex,
              label: idx === 0 ? 'Red #DE2626' : `Gray ${idx}`,
              swatch: hex
            };
          })
        },
        {
          id: 'line',
          label: 'Line',
          icon: LINE_SVG,
          defaultOption: 'neutral',
          options: [
            { id: 'neutral', label: 'Neutral', icon: LINE_SVG },
            { id: 'directed', label: 'Directed', icon: LINE_SVG },
            { id: 'duplex', label: 'Duplex', icon: LINE_SVG }
          ]
        }
      ];
      if (territoryStore && typeof territoryStore.isEnabled === 'function' && territoryStore.isEnabled()) {
        registry.push({
          id: 'territory',
          label: 'Territory',
          icon: TERRITORY_SVG,
          defaultOption: 'rect',
          options: [
            { id: 'rect', label: 'Square Zone', icon: SQUARE_SVG },
            { id: 'circle', label: 'Circle Zone', icon: CIRCLE_SVG }
          ]
        });
      }
      return registry;
    }

    function updateStageCursor() {
      const isPlacing = state.activeToolId === 'shape' || state.activeToolId === 'territory';
      const isPanning = state.activeToolId === 'selector' && state.activeOptionByTool.selector === 'selector-pan';
      stage.classList.toggle('be-canvas-stage--placing', isPlacing);
      stage.classList.toggle('be-canvas-stage--panning', isPanning);
      stage.classList.toggle('be-canvas-stage--selecting', !isPlacing && !isPanning);
    }

    function renderMainTools() {
      mainToolsTrack.innerHTML = '';
      getToolRegistry().forEach(function (tool) {
        const isSelected = state.activeToolId === tool.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'be-tool-btn' + (isSelected ? ' be-tool-btn--active' : '');
        btn.dataset.beTool = tool.id;
        btn.title = tool.label;
        btn.setAttribute('aria-label', tool.label);
        btn.setAttribute('aria-pressed', String(isSelected));
        btn.innerHTML = `${tool.icon}<span class="be-tool-btn__label">${tool.label}</span>`;
        btn.addEventListener('click', function () { selectMainTool(tool.id); });
        mainToolsTrack.appendChild(btn);
      });
    }

    function renderToolOptions() {
      toolOptionsTrack.innerHTML = '';
      if (!state.activeToolId) return;

      const tool = getToolRegistry().find(function (t) { return t.id === state.activeToolId; });
      if (!tool || !tool.options.length) return;

      const activeOptId = state.activeOptionByTool[tool.id];
      tool.options.forEach(function (opt) {
        const isSelected = activeOptId === opt.id;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'be-tool-btn' + (isSelected ? ' be-tool-btn--active' : '');
        btn.dataset.beOption = opt.id;
        btn.title = opt.label;
        btn.setAttribute('aria-label', opt.label);
        btn.setAttribute('aria-pressed', String(isSelected));
        if (opt.swatch) {
          const sw = document.createElement('span');
          sw.style.display = 'inline-block';
          sw.style.width = '14px';
          sw.style.height = '14px';
          sw.style.backgroundColor = opt.swatch;
          sw.style.border = '1px solid #000000';
          btn.appendChild(sw);
        } else {
          btn.innerHTML = opt.icon;
        }
        const lbl = document.createElement('span');
        lbl.className = 'be-tool-btn__label';
        lbl.textContent = opt.label;
        btn.appendChild(lbl);
        btn.addEventListener('click', function () { selectToolOption(tool.id, opt.id); });
        toolOptionsTrack.appendChild(btn);
      });
    }

    function selectMainTool(toolId, forceSelect) {
      if (toolId === 'territory' && (!territoryStore || !territoryStore.isEnabled())) {
        toolId = 'selector';
      }
      if (!forceSelect && state.activeToolId === toolId) {
        if (toolId === 'selector') {
          state.activeOptionByTool.selector = 'selector-primary';
        } else {
          state.activeToolId = null;
        }
      } else {
        state.activeToolId = toolId;
        const tool = getToolRegistry().find(function (t) { return t.id === toolId; });
        if (tool && !state.activeOptionByTool[toolId]) {
          state.activeOptionByTool[toolId] = tool.defaultOption;
        }
      }
      renderMainTools();
      renderToolOptions();
      updateStageCursor();
      if (ctx.onToolChanged) ctx.onToolChanged();
    }

    function selectToolOption(toolId, optionId) {
      state.activeOptionByTool[toolId] = optionId;
      renderToolOptions();
      updateStageCursor();
    }

    document.querySelectorAll('.be-toolbar').forEach(function (bar) {
      bar.addEventListener('wheel', function (e) {
        if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.preventDefault();
          bar.scrollLeft += e.deltaY;
        }
      }, { passive: false });
    });

    store.subscribe(function (_s, reason) {
      if (reason === 'diagram:theme' || reason === 'diagram:new' || reason === 'diagram:import') {
        const swatches = Schemas.getPaintSwatches(state.theme);
        if (swatches.indexOf(state.activeOptionByTool.paint) === -1) {
          state.activeOptionByTool.paint = swatches[0];
        }
        renderToolOptions();
      }
    });

    return {
      selectMainTool,
      selectToolOption,
      renderMainTools,
      renderToolOptions,
      updateStageCursor
    };
  }

  window.BEAppTools = { init: init };
})();
