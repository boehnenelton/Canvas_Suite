/**
 * Module: js/app_main.js
 * Purpose: Application bootstrap, flow runtime initialization, menu bar controller,
 *          keyboard shortcuts, and module wiring.
 */

(function () {
  'use strict';

  const launcher = window.BEJSON_CANVAS_CORE_LAUNCHER;
  const launchConfig = (launcher && window.BEJSON_APP_CANVAS_CONFIG)
    ? launcher.resolveLaunchConfig(window.BEJSON_APP_CANVAS_CONFIG, null, { source: 'apps/Canvas_Flow/config/canvas_core_config.105a.bejson' })
    : {
        appId: 'Canvas_Flow',
        source: 'inline-fallback',
        overridesApplied: [],
        settings: { defaultDbName: 'untitled_flow', canvasMode: 2, showGrid: false, snapToGrid: true },
        storeOptions: { canvasMode: 2, pageWidth: 1280, pageHeight: 720, pageCols: 2, pageRows: 2, strictImport: true },
        appDefaults: { Step_Interval_Ms: 350 }
      };

  const store = (window.BEJSON_CANVAS_FLOW && typeof window.BEJSON_CANVAS_FLOW.createFlowStore === 'function')
    ? window.BEJSON_CANVAS_FLOW.createFlowStore(Object.assign({}, launchConfig.storeOptions, {
        name: launchConfig.settings.defaultDbName
      }))
    : window.BEJSON_CANVAS_CORE.createCanvasStore(launchConfig.storeOptions);
  if (launcher) {
    launcher.applyCoreSettings(store, launchConfig);
    launcher.declareActiveSettings(store, launchConfig, {
      stepIntervalMs: Number(launchConfig.appDefaults.Step_Interval_Ms) || 350
    });
  } else if (typeof store.setSnapToGrid === 'function') {
    store.setSnapToGrid(true);
  }
  const state = store.state;

  const runtime = (window.BEJSON_CANVAS_FLOW_RUNTIME && typeof window.BEJSON_CANVAS_FLOW_RUNTIME.createFlowRuntime === 'function')
    ? window.BEJSON_CANVAS_FLOW_RUNTIME.createFlowRuntime(store, { stepIntervalMs: Number(launchConfig.appDefaults.Step_Interval_Ms) || 350 })
    : null;

  const mainToolsTrack = document.getElementById('be-maintools-track');
  const toolOptionsTrack = document.getElementById('be-tooloptions-track');
  const menuItems = Array.from(document.querySelectorAll('.be-menubar__item'));

  const stage = document.getElementById('be-canvas-stage');
  const objectLayer = document.getElementById('be-object-layer');
  const connectorLayer = document.getElementById('be-connector-layer');
  const baseGridCanvas = document.getElementById('be-base-grid');
  const rulerXCanvas = document.getElementById('be-ruler-x-canvas');
  const rulerYCanvas = document.getElementById('be-ruler-y-canvas');
  const trackerX = document.getElementById('be-tracker-x');
  const trackerY = document.getElementById('be-tracker-y');
  const coordsHud = document.getElementById('be-coords-hud');

  const viewGridCheck = document.getElementById('be-check-grid');
  const viewSnapCheck = document.getElementById('be-check-snap');
  const viewZoomCheck = document.getElementById('be-check-zoom');
  const viewObjectsCheck = document.getElementById('be-check-objects');
  const viewSchemaCheck = document.getElementById('be-check-schema');
  const zoomOverlay = document.getElementById('be-zoom-overlay');
  const zoomInBtn = document.getElementById('be-zoom-in-btn');
  const zoomOutBtn = document.getElementById('be-zoom-out-btn');
  let showZoomControls = false;

  const camera = window.BEAppCamera.init({
    store: store,
    stage: stage,
    world: document.getElementById('be-world')
  });

  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (camera && typeof camera.zoomIn === 'function') camera.zoomIn();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (camera && typeof camera.zoomOut === 'function') camera.zoomOut();
    });
  }

  // Initialize separated UI modules
  const tools = window.BEAppTools.init({
    camera: camera,
    store: store,
    runtime: runtime,
    mainToolsTrack: mainToolsTrack,
    toolOptionsTrack: toolOptionsTrack,
    stage: stage
  });

  const rulers = window.BEAppRulers.init({
    camera: camera,
    store: store,
    stage: stage,
    baseGridCanvas: baseGridCanvas,
    rulerXCanvas: rulerXCanvas,
    rulerYCanvas: rulerYCanvas,
    coordsHud: coordsHud
  });

  const canvas = window.BEAppCanvas.init({
    camera: camera,
    store: store,
    stage: stage,
    objectLayer: objectLayer,
    connectorLayer: connectorLayer,
    trackerX: trackerX,
    trackerY: trackerY,
    rulers: rulers,
    tools: tools
  });

  function syncMenuChecks(panelState) {
    if (viewGridCheck) viewGridCheck.textContent = state.showGrid ? 'ON' : '';
    if (viewSnapCheck) viewSnapCheck.textContent = state.snapToGrid ? 'ON' : '';
    if (viewZoomCheck) viewZoomCheck.textContent = showZoomControls ? 'ON' : '';
    if (zoomOverlay) zoomOverlay.classList.toggle('be-hidden', !showZoomControls);
    if (viewObjectsCheck) viewObjectsCheck.textContent = panelState.showObjects ? 'ON' : '';
    if (viewSchemaCheck) viewSchemaCheck.textContent = panelState.showSchema ? 'ON' : '';
  }

  const panels = window.BEAppPanels.init({
    store: store,
    stage: stage,
    onPanelsChanged: syncMenuChecks
  });

  if (typeof canvas.setPanels === 'function') {
    canvas.setPanels(panels);
  }

  /* ---------------------------------------------------------
     Menu Bar Dropdown Logic
     --------------------------------------------------------- */
  function closeAllMenus() {
    menuItems.forEach(function (item) {
      item.classList.remove('be-menubar__item--open');
      const trigger = item.querySelector('.be-menubar__trigger');
      if (trigger) trigger.setAttribute('aria-expanded', 'false');
    });
  }

  function openMenu(targetItem) {
    closeAllMenus();
    targetItem.classList.add('be-menubar__item--open');
    const trigger = targetItem.querySelector('.be-menubar__trigger');
    if (trigger) trigger.setAttribute('aria-expanded', 'true');
  }

  function isAnyMenuOpen() {
    return menuItems.some(function (item) {
      return item.classList.contains('be-menubar__item--open');
    });
  }

  menuItems.forEach(function (item) {
    const trigger = item.querySelector('.be-menubar__trigger');

    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      if (item.classList.contains('be-menubar__item--open')) {
        closeAllMenus();
      } else {
        openMenu(item);
      }
    });

    trigger.addEventListener('mouseenter', function () {
      if (isAnyMenuOpen() && !item.classList.contains('be-menubar__item--open')) {
        openMenu(item);
      }
    });
  });

  document.addEventListener('click', function (e) {
    const selectToolBtn = e.target.closest('[data-select-tool]');
    if (selectToolBtn) {
      tools.selectMainTool(selectToolBtn.dataset.selectTool, true);
      closeAllMenus();
      return;
    }

    const actionBtn = e.target.closest('[data-action]');
    if (actionBtn) {
      const action = actionBtn.dataset.action;
      if (action === 'file:new') {
        panels.openStartupGate(state.isInitialized);
      } else if (action === 'file:open') {
        panels.triggerImportFileDialog();
      } else if (action === 'file:save') {
        panels.exportBejsonFile();
      } else if (action === 'edit:undo') {
        store.undo();
      } else if (action === 'edit:redo') {
        store.redo();
      } else if (action === 'edit:properties') {
        if ((state.selectedNodeId !== null && state.selectedNodeId !== undefined)) {
          panels.openNodePropertiesPanel(state.selectedNodeId);
        }
      } else if (action === 'edit:delete') {
        store.deleteSelected();
      } else if (action === 'view:grid') {
        store.setShowGrid(!state.showGrid);
        rulers.drawRulersAndGrid();
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:snap') {
        if (typeof store.setSnapToGrid === 'function') {
          store.setSnapToGrid(!state.snapToGrid);
        }
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:zoom') {
        showZoomControls = !showZoomControls;
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:objects') {
        panels.toggleObjectsPanel();
      } else if (action === 'view:schema') {
        panels.toggleSchemaPanel();
      } else if (action === 'view:screenshot') {
        if (canvas && typeof canvas.takeScreenshot === 'function') {
          canvas.takeScreenshot();
        }
      }
      closeAllMenus();
      return;
    }

    if (!e.target.closest('.be-menubar')) {
      closeAllMenus();
    }
  });

  document.addEventListener('keydown', function (e) {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeAllMenus();
      if (panels && typeof panels.closeInsertNodePanel === 'function') {
        panels.closeInsertNodePanel();
      }
      if (panels && typeof panels.closeNodePropertiesPanel === 'function') {
        panels.closeNodePropertiesPanel();
      }
      if (!isTyping) {
        if (store.selectNode) store.selectNode(null);
        else if (store.selectObject) store.selectObject(null);
        rulers.updateHud();
      }
      return;
    }

    if (isTyping || !state.isInitialized) return;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      store.deleteSelected();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
    }
  });

  camera.onChange(function () {
    rulers.drawRulersAndGrid();
    canvas.renderConnectors();
    rulers.updateHud();
  });

  store.subscribe(function (_s, reason) {
    if (camera.enabled && (reason === 'file:import' || reason === 'file:new')) {
      camera.fitInitial();
    }
    if (reason === 'file:import' || reason === 'view:grid') {
      rulers.drawRulersAndGrid();
      syncMenuChecks(panels.panelState);
    }
    if (reason === 'view:snap') {
      syncMenuChecks(panels.panelState);
    }
  });

  window.addEventListener('resize', function () {
    if (camera.enabled) camera.apply(); else rulers.drawRulersAndGrid();
    rulers.updateHud();
  });

  // Initial render
  tools.renderMainTools();
  tools.renderToolOptions();
  tools.updateStageCursor();
  camera.fitInitial();
  rulers.drawRulersAndGrid();
  canvas.renderShapes();
  rulers.updateHud();
  syncMenuChecks(panels.panelState);

  // Force user to create or import an MFDB-140 file at startup
  panels.openStartupGate(false);

  // Expose app handle for debugging/inspection
  window.BEHTML_FLOW_APP = {
    store: store,
    runtime: runtime,
    tools: tools,
    rulers: rulers,
    canvas: canvas,
    panels: panels,
    camera: camera
  };
})();
