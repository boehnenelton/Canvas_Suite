/**
 * Module: js/app_main.js
 * Purpose: Application bootstrap, menu bar controller, keyboard shortcuts, and module wiring.
 */

(function () {
  'use strict';

  const launcher = window.BEJSON_CANVAS_CORE_LAUNCHER;
  const launchConfig = (launcher && window.BEJSON_APP_CANVAS_CONFIG)
    ? launcher.resolveLaunchConfig(window.BEJSON_APP_CANVAS_CONFIG, null, { source: 'apps/Canvas_Diagrammer/config/canvas_core_config.105a.bejson' })
    : {
        appId: 'Canvas_Diagrammer',
        source: 'inline-fallback',
        overridesApplied: [],
        settings: { defaultDbName: 'untitled_diagram', canvasMode: 1, worldWidth: 2560, worldHeight: 1440, showGrid: false, snapToGrid: true, snapSize: 32, enableTerritories: true },
        storeOptions: { canvasMode: 1, worldWidth: 2560, worldHeight: 1440, strictImport: true },
        appDefaults: { Anchor_Mode: 'simple', Theme: 'dark' }
      };

  const store = window.BEJSON_CANVAS_DIAGRAMMER_CORE.createDiagrammerStore(Object.assign({}, launchConfig.storeOptions, {
    name: launchConfig.settings.defaultDbName,
    anchorMode: launchConfig.appDefaults.Anchor_Mode || 'simple',
    theme: launchConfig.appDefaults.Theme || 'dark',
    showGrid: launchConfig.settings.showGrid,
    snapToGrid: launchConfig.settings.snapToGrid
  }));
  if (launcher) {
    launcher.applyCoreSettings(store, launchConfig);
    launcher.declareActiveSettings(store, launchConfig, {
      anchorMode: store.state.anchorMode,
      theme: store.state.theme
    });
  } else if (typeof store.setSnapToGrid === 'function') {
    store.setSnapToGrid(true);
  }
  const state = store.state;

  const territoryStore = (window.BEJSON_DIAGRAMMER_TERRITORIES && typeof window.BEJSON_DIAGRAMMER_TERRITORIES.createTerritoryStore === 'function')
    ? window.BEJSON_DIAGRAMMER_TERRITORIES.createTerritoryStore({
        enabled: Boolean(launchConfig.settings && launchConfig.settings.enableTerritories),
        worldWidth: launchConfig.settings.worldWidth || 2560,
        worldHeight: launchConfig.settings.worldHeight || 1440,
        snapSize: launchConfig.settings.snapSize || 32,
        snapToGrid: Boolean(launchConfig.settings.snapToGrid)
      })
    : null;
  if (territoryStore) {
    window.BEJSON_DIAGRAMMER_TERRITORY_STORE = territoryStore;
    if (typeof store.setTerritoryStore === 'function') {
      store.setTerritoryStore(territoryStore);
    }
  }

  const mainToolsTrack = document.getElementById('be-maintools-track');
  const toolOptionsTrack = document.getElementById('be-tooloptions-track');
  const menuItems = Array.from(document.querySelectorAll('.be-menubar__item'));

  const stage = document.getElementById('be-canvas-stage');
  const territoryLayer = document.getElementById('be-territory-layer');
  const territoryToolbar = document.getElementById('be-territory-toolbar');
  const objectLayer = document.getElementById('be-object-layer');
  const connectorLayer = document.getElementById('be-connector-layer');
  const selectionToolbar = document.getElementById('be-selection-toolbar');
  const baseGridCanvas = document.getElementById('be-base-grid');
  const rulerXCanvas = document.getElementById('be-ruler-x-canvas');
  const rulerYCanvas = document.getElementById('be-ruler-y-canvas');
  const trackerX = document.getElementById('be-tracker-x');
  const trackerY = document.getElementById('be-tracker-y');
  const coordsHud = document.getElementById('be-coords-hud');

  const viewGridCheck = document.getElementById('be-check-grid');
  const viewSnapCheck = document.getElementById('be-check-snap');
  const viewTerritoriesCheck = document.getElementById('be-check-territories');
  const menuToolTerritory = document.getElementById('be-menu-tool-territory');
  const viewZoomCheck = document.getElementById('be-check-zoom');
  const viewAutoAnchorCheck = document.getElementById('be-check-auto-anchor');
  const viewObjectsCheck = document.getElementById('be-check-objects');
  const viewSchemaCheck = document.getElementById('be-check-schema');
  const zoomOverlay = document.getElementById('be-zoom-overlay');
  const zoomInBtn = document.getElementById('be-zoom-in-btn');
  const zoomOutBtn = document.getElementById('be-zoom-out-btn');
  let showZoomControls = false;

  let canvas = null;

  const tools = window.BEAppTools.init({
    store: store,
    territoryStore: territoryStore,
    mainToolsTrack: mainToolsTrack,
    toolOptionsTrack: toolOptionsTrack,
    stage: stage,
    onToolChanged: function () {
      if (canvas) canvas.renderShapes();
    }
  });

  const rulers = window.BEAppRulers.init({
    store: store,
    stage: stage,
    baseGridCanvas: baseGridCanvas,
    rulerXCanvas: rulerXCanvas,
    rulerYCanvas: rulerYCanvas,
    coordsHud: coordsHud
  });

  function syncMenuChecks(panelState) {
    if (viewGridCheck) viewGridCheck.textContent = state.showGrid ? 'ON' : '';
    if (viewSnapCheck) viewSnapCheck.textContent = state.snapToGrid ? 'ON' : '';
    const terrEnabled = Boolean(territoryStore && territoryStore.isEnabled());
    if (viewTerritoriesCheck) viewTerritoriesCheck.textContent = terrEnabled ? 'ON' : '';
    if (menuToolTerritory) menuToolTerritory.classList.toggle('be-hidden', !terrEnabled);
    if (viewZoomCheck) viewZoomCheck.textContent = showZoomControls ? 'ON' : '';
    if (zoomOverlay) zoomOverlay.classList.toggle('be-hidden', !showZoomControls);
    if (viewAutoAnchorCheck) {
      viewAutoAnchorCheck.textContent = (state.anchorMode === 'complex' && state.autoAnchor) ? 'ON' : '';
    }
    if (viewObjectsCheck) viewObjectsCheck.textContent = panelState.showObjects ? 'ON' : '';
    if (viewSchemaCheck) viewSchemaCheck.textContent = panelState.showSchema ? 'ON' : '';
  }

  const panels = window.BEAppPanels.init({
    store: store,
    stage: stage,
    onPanelsChanged: syncMenuChecks
  });

  canvas = window.BEAppCanvas.init({
    store: store,
    territoryStore: territoryStore,
    stage: stage,
    territoryLayer: territoryLayer,
    territoryToolbar: territoryToolbar,
    objectLayer: objectLayer,
    connectorLayer: connectorLayer,
    selectionToolbar: selectionToolbar,
    trackerX: trackerX,
    trackerY: trackerY,
    rulers: rulers,
    tools: tools,
    onOpenShapeProps: panels.openShapeProps,
    onOpenLineDialog: panels.openLineDialog,
    onError: panels.showStatusError
  });

  if (zoomInBtn) {
    zoomInBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (canvas && typeof canvas.zoomIn === 'function') canvas.zoomIn();
    });
  }
  if (zoomOutBtn) {
    zoomOutBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      if (canvas && typeof canvas.zoomOut === 'function') canvas.zoomOut();
    });
  }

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

  menuItems.forEach(function (item) {
    const trigger = item.querySelector('.be-menubar__trigger');
    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      if (item.classList.contains('be-menubar__item--open')) closeAllMenus();
      else openMenu(item);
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
      if (action === 'file:new') panels.openStartupGate(state.isInitialized);
      else if (action === 'file:open') panels.triggerImportFileDialog();
      else if (action === 'file:save') panels.exportMfdb132File();
      else if (action === 'edit:undo') store.undo();
      else if (action === 'edit:redo') store.redo();
      else if (action === 'edit:properties') panels.openCanvasProps();
      else if (action === 'edit:delete') store.deleteSelected();
      else if (action === 'view:grid') {
        store.setShowGrid(!state.showGrid);
        rulers.drawRulersAndGrid();
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:snap') {
        store.setSnapToGrid(!state.snapToGrid);
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:territories') {
        if (territoryStore) {
          const nextEnabled = !territoryStore.isEnabled();
          territoryStore.setEnabled(nextEnabled);
          if (!nextEnabled && state.activeToolId === 'territory') {
            tools.selectMainTool('selector', true);
          } else {
            tools.renderMainTools();
            tools.renderToolOptions();
          }
          if (canvas) canvas.renderShapes();
          syncMenuChecks(panels.panelState);
        }
      } else if (action === 'view:zoom') {
        showZoomControls = !showZoomControls;
        syncMenuChecks(panels.panelState);
      } else if (action === 'view:auto-anchor') {
        if (state.anchorMode === 'complex') {
          store.setAutoAnchor(!state.autoAnchor);
          syncMenuChecks(panels.panelState);
        }
      } else if (action === 'view:objects') panels.toggleObjectsPanel();
      else if (action === 'view:schema') panels.toggleSchemaPanel();
      else if (action === 'view:screenshot') {
        if (canvas && typeof canvas.takeScreenshot === 'function') {
          canvas.takeScreenshot();
        }
      }
      closeAllMenus();
      return;
    }

    if (!e.target.closest('.be-menubar')) closeAllMenus();
  });

  document.addEventListener('keydown', function (e) {
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeAllMenus();
      if (!isTyping) {
        store.selectShape(null);
        store.selectLine(null);
        if (canvas && typeof canvas.clearTerritorySelection === 'function') {
          canvas.clearTerritorySelection();
        }
        rulers.updateHud();
      }
      return;
    }

    if (isTyping || !state.isInitialized) return;
    if (e.key === 'Delete' || e.key === 'Backspace') store.deleteSelected();
    else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) store.redo();
      else store.undo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      store.redo();
    }
  });

  store.subscribe(function (_s, reason) {
    if (reason === 'diagram:import' || reason === 'view:grid') {
      rulers.drawRulersAndGrid();
      syncMenuChecks(panels.panelState);
    }
    if (reason === 'view:snap') {
      if (territoryStore) territoryStore.state.snapToGrid = Boolean(state.snapToGrid);
      syncMenuChecks(panels.panelState);
    }
    if (reason === 'diagram:new' && territoryStore) {
      territoryStore.clearTerritories();
      if (canvas) canvas.renderShapes();
    }
    if (reason === 'diagram:theme' && canvas) {
      canvas.renderShapes();
    }
  });

  window.addEventListener('resize', function () {
    if (canvas && typeof canvas.applyPan === 'function') canvas.applyPan();
    rulers.drawRulersAndGrid();
    rulers.updateHud();
  });

  tools.renderMainTools();
  tools.renderToolOptions();
  tools.updateStageCursor();
  rulers.drawRulersAndGrid();
  canvas.renderShapes();
  rulers.updateHud();
  syncMenuChecks(panels.panelState);
  panels.openStartupGate(false);

  window.BEHTML_DIAGRAMMER_APP = {
    store: store,
    tools: tools,
    rulers: rulers,
    canvas: canvas,
    panels: panels
  };
})();
