/**
 * Module: js/app_panels.js
 * Purpose: Startup Gate, Layer 5 Dialogs (Canvas Properties, Line Flow/Delete),
 *          Layer 6 Shape Properties Panel, View Objects, View Schema, and MFDB-140 I/O.
 */

(function () {
  'use strict';

  function init(ctx) {
    const store = ctx.store;
    const state = store.state;
    const onPanelsChanged = ctx.onPanelsChanged || function () {};
    const Schemas = window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS;

    const panelState = {
      showObjects: false,
      showSchema: false,
      schemaTab: 'mfdb140',
      expandedObjects: new Set()
    };

    function makePanelDraggable(panelEl) {
      if (!panelEl) return;
      const header = panelEl.querySelector('.be-panel__header');
      if (!header) return;
      let drag = null;
      header.style.cursor = 'move';

      header.addEventListener('pointerdown', function (e) {
        if (e.target.closest('button')) return;
        const parentEl = panelEl.offsetParent || document.body;
        const parentRect = parentEl.getBoundingClientRect();
        const rect = panelEl.getBoundingClientRect();
        drag = {
          offsetX: e.clientX - rect.left,
          offsetY: e.clientY - rect.top,
          parentRect: parentRect
        };
        panelEl.style.right = 'auto';
        panelEl.style.left = `${rect.left - parentRect.left}px`;
        panelEl.style.top = `${rect.top - parentRect.top}px`;
        header.setPointerCapture(e.pointerId);
      });

      header.addEventListener('pointermove', function (e) {
        if (!drag) return;
        const maxX = Math.max(0, drag.parentRect.width - panelEl.offsetWidth);
        const maxY = Math.max(0, drag.parentRect.height - panelEl.offsetHeight);
        const nextX = Math.max(0, Math.min(maxX, e.clientX - drag.parentRect.left - drag.offsetX));
        const nextY = Math.max(0, Math.min(maxY, e.clientY - drag.parentRect.top - drag.offsetY));
        panelEl.style.left = `${nextX}px`;
        panelEl.style.top = `${nextY}px`;
      });

      header.addEventListener('pointerup', function (e) {
        if (drag) {
          drag = null;
          if (header.hasPointerCapture(e.pointerId)) {
            header.releasePointerCapture(e.pointerId);
          }
        }
      });
    }

    // Startup gate
    const startupGate = document.getElementById('be-startup-gate');
    const startupDbInput = document.getElementById('be-startup-dbname');
    const startupAnchorSel = document.getElementById('be-startup-anchormode');
    const startupThemeSel = document.getElementById('be-startup-theme');
    const startupCanvasSel = document.getElementById('be-startup-canvasmode');
    const startupCreateBtn = document.getElementById('be-startup-create');
    const startupImportBtn = document.getElementById('be-startup-import');
    const startupError = document.getElementById('be-startup-error');
    const startupCancelBtn = document.getElementById('be-startup-cancel');
    const fileInput = document.getElementById('be-mfdb-file-input');
    const menubarStatus = document.getElementById('be-menubar-status');

    // Objects & Schema panels
    const objectsPanel = document.getElementById('be-panel-objects');
    const objectsCountBadge = document.getElementById('be-objects-count');
    const objectsListEl = document.getElementById('be-objects-list');
    const objectsEmptyEl = document.getElementById('be-objects-empty');
    const objectsCloseBtn = document.getElementById('be-panel-objects-close');

    const schemaPanel = document.getElementById('be-panel-schema');
    const schemaPreEl = document.getElementById('be-schema-pre');
    const schemaValidEl = document.getElementById('be-schema-valid');
    const schemaCopyBtn = document.getElementById('be-schema-copy');
    const schemaExportBtn = document.getElementById('be-schema-export');
    const schemaCloseBtn = document.getElementById('be-panel-schema-close');
    const schemaTabBtns = Array.from(document.querySelectorAll('[data-schema-tab]'));

    // Layer 5: Canvas Properties Dialog
    const cpropsDialog = document.getElementById('be-dialog-canvas-props');
    const cpropsName = document.getElementById('be-cprops-name');
    const cpropsAnchor = document.getElementById('be-cprops-anchormode');
    const cpropsTheme = document.getElementById('be-cprops-theme');
    const cpropsAutoAnchor = document.getElementById('be-cprops-autoanchor');
    const cpropsSave = document.getElementById('be-cprops-save');
    const cpropsCancel = document.getElementById('be-cprops-cancel');
    const cpropsClose = document.getElementById('be-canvas-props-close');

    // Layer 5: Line Dialog
    const lineDialog = document.getElementById('be-dialog-line');
    const lineDialogTitle = document.getElementById('be-line-dialog-title');
    const lineDialogInfo = document.getElementById('be-line-dialog-info');
    const lineDialogClose = document.getElementById('be-line-dialog-close');
    const lineDialogDelete = document.getElementById('be-line-dialog-delete');
    const lineDialogError = document.getElementById('be-line-dialog-error');
    let activeLineDialogId = null;

    // Layer 6: Shape Properties Fullscreen
    const spropsPanel = document.getElementById('be-panel-shape-props');
    const spropsTitle = document.getElementById('be-sprops-title');
    const spropsBadge = document.getElementById('be-sprops-type-badge');
    const spropsLabel = document.getElementById('be-sprops-label');
    const spropsContext = document.getElementById('be-sprops-context');
    const spropsX = document.getElementById('be-sprops-x');
    const spropsY = document.getElementById('be-sprops-y');
    const spropsSwatches = document.getElementById('be-sprops-swatches');
    const spropsFieldsList = document.getElementById('be-sprops-fields-list');
    const spropsNewFName = document.getElementById('be-sprops-new-fname');
    const spropsNewFType = document.getElementById('be-sprops-new-ftype');
    const spropsNewFVal = document.getElementById('be-sprops-new-fval');
    const spropsAddFieldBtn = document.getElementById('be-sprops-add-field');
    const spropsSaveBtn = document.getElementById('be-sprops-save');
    const spropsCloseBtn = document.getElementById('be-sprops-close');
    let activeShapePropsId = null;
    let activeShapeSwatch = null;

    makePanelDraggable(objectsPanel);
    makePanelDraggable(schemaPanel);

    function syncThemeBody() {
      document.body.dataset.theme = state.theme || 'dark';
    }

    let statusErrTimer = null;
    function showStatusError(msg) {
      if (!menubarStatus) return;
      menubarStatus.textContent = `ERR: ${String(msg || 'Action rejected')}`;
      menubarStatus.style.color = '#DE2626';
      if (statusErrTimer) clearTimeout(statusErrTimer);
      statusErrTimer = setTimeout(function () {
        statusErrTimer = null;
        menubarStatus.style.color = '';
        updateMenubarStatus();
      }, 3200);
    }

    function updateMenubarStatus() {
      if (!menubarStatus) return;
      if (!state.isInitialized) {
        menubarStatus.textContent = 'NO FILE LOADED';
      } else {
        const objTotal = state.shapes.length + state.lines.length;
        menubarStatus.textContent = `${state.dbName} · ${state.anchorMode.toUpperCase()} · ${objTotal} OBJ`;
      }
      syncThemeBody();
    }

    function showStartupError(msg) {
      startupError.textContent = msg || '';
      startupError.classList.toggle('be-hidden', !msg);
    }

    function openStartupGate(allowCancel) {
      showStartupError('');
      startupDbInput.value = state.isInitialized ? '' : (state.dbName || 'untitled_diagram');
      if (startupCanvasSel) startupCanvasSel.value = String(state.canvasMode);
      if (startupAnchorSel) startupAnchorSel.value = state.anchorMode;
      if (startupThemeSel) startupThemeSel.value = state.theme;
      startupCancelBtn.classList.toggle('be-hidden', !allowCancel);
      startupGate.classList.remove('be-hidden');
    }

    function closeStartupGate() {
      startupGate.classList.add('be-hidden');
      showStartupError('');
    }

    startupCreateBtn.addEventListener('click', function () {
      store.createNewDiagram({
        name: (startupDbInput.value || '').trim() || 'untitled_diagram',
        anchorMode: startupAnchorSel.value,
        theme: startupThemeSel.value,
        canvasMode: startupCanvasSel ? Number(startupCanvasSel.value) : state.canvasMode
      });
      if (window.BEJSON_CANVAS_CORE_LAUNCHER && window.BEJSON_APP_CANVAS_CONFIG) {
        const cfg = window.BEJSON_CANVAS_CORE_LAUNCHER.resolveLaunchConfig(window.BEJSON_APP_CANVAS_CONFIG, {
          Canvas_Mode: state.canvasMode
        }, { source: 'apps/Canvas_Diagrammer/config/canvas_core_config.105a.bejson' });
        window.BEJSON_CANVAS_CORE_LAUNCHER.declareActiveSettings(store, cfg, {
          anchorMode: state.anchorMode,
          theme: state.theme
        });
      }
      closeStartupGate();
      updateMenubarStatus();
    });

    startupCancelBtn.addEventListener('click', closeStartupGate);

    startupImportBtn.addEventListener('click', function () {
      fileInput.value = '';
      fileInput.click();
    });

    fileInput.addEventListener('change', function (e) {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const MAX_IMPORT_BYTES = 32 * 1024 * 1024;
      if (typeof file.size === 'number' && file.size > MAX_IMPORT_BYTES) {
        showStartupError('Import rejected: file exceeds 32 MB safety limit.');
        openStartupGate(state.isInitialized);
        return;
      }
      const reader = new FileReader();
      reader.onerror = function () {
        showStartupError('Failed to read selected file.');
        openStartupGate(state.isInitialized);
      };
      reader.onload = function () {
        try {
          const res = store.importMfdb132(String(reader.result || ''));
          if (!res.ok) {
            showStartupError(res.errors.join(' | '));
            openStartupGate(state.isInitialized);
            return;
          }
          closeStartupGate();
          updateMenubarStatus();
        } catch (err) {
          showStartupError(err.message || String(err));
          openStartupGate(state.isInitialized);
        }
      };
      reader.readAsText(file);
    });

    function exportMfdb132File() {
      if (!state.isInitialized) return;
      const pkg = store.exportMfdb132();
      const json = JSON.stringify(pkg, null, 2) + '\n';
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = String(state.dbName || 'diagram').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 64) || 'diagram';
      a.download = `${safeName}.mfdb140.bejson`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    /* ---------------------------------------------------------
       Canvas Properties Dialog (Edit > Properties, Layer 5)
       --------------------------------------------------------- */
    function openCanvasProps() {
      if (!state.isInitialized) return;
      cpropsName.value = state.dbName;
      cpropsAnchor.value = state.anchorMode;
      cpropsTheme.value = state.theme;
      cpropsAutoAnchor.checked = Boolean(state.autoAnchor);
      cpropsAutoAnchor.disabled = state.anchorMode !== 'complex';
      cpropsDialog.classList.remove('be-hidden');
    }

    function closeCanvasProps() {
      cpropsDialog.classList.add('be-hidden');
    }

    cpropsSave.addEventListener('click', function () {
      if (cpropsName.value.trim()) store.setDbName(cpropsName.value.trim());
      if (state.anchorMode === 'complex' && cpropsAutoAnchor.checked !== state.autoAnchor) {
        store.setAutoAnchor(cpropsAutoAnchor.checked);
      }
      if (cpropsTheme.value !== state.theme) store.setTheme(cpropsTheme.value);
      updateMenubarStatus();
      closeCanvasProps();
    });
    cpropsCancel.addEventListener('click', closeCanvasProps);
    cpropsClose.addEventListener('click', closeCanvasProps);

    /* ---------------------------------------------------------
       Line Dialog (Layer 5)
       --------------------------------------------------------- */
    function openLineDialog(lineId) {
      const line = store.getLineById(lineId);
      if (!line) return;
      activeLineDialogId = line.id;
      lineDialogTitle.textContent = `Line #${line.id}`;
      lineDialogInfo.textContent = `${line.srcShapeId || 'pt'}:${line.srcAnchor || ''} -> ${line.dstShapeId || 'pt'}:${line.dstAnchor || ''} (${line.flowMode})`;
      if (lineDialogError) { lineDialogError.textContent = ''; lineDialogError.classList.add('be-hidden'); }
      lineDialog.classList.remove('be-hidden');
    }

    function closeLineDialog() {
      lineDialog.classList.add('be-hidden');
      activeLineDialogId = null;
    }

    lineDialog.addEventListener('click', function (e) {
      const flowBtn = e.target.closest('[data-line-flow]');
      if (flowBtn && activeLineDialogId) {
        try {
          store.setLineFlow(activeLineDialogId, flowBtn.dataset.lineFlow);
          closeLineDialog();
        } catch (err) {
          if (lineDialogError) {
            lineDialogError.textContent = String(err.message || err);
            lineDialogError.classList.remove('be-hidden');
          }
        }
      }
    });
    lineDialogDelete.addEventListener('click', function () {
      if (activeLineDialogId) store.deleteLine(activeLineDialogId);
      closeLineDialog();
    });
    lineDialogClose.addEventListener('click', closeLineDialog);

    /* ---------------------------------------------------------
       Shape Properties Panel (Layer 6 Full Screen)
       --------------------------------------------------------- */
    function renderShapeCustomFields(shape) {
      spropsFieldsList.innerHTML = '';
      (shape.customFields || []).forEach(function (f) {
        const li = document.createElement('li');
        li.className = 'be-objects-item';
        const span = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = f.name;
        span.appendChild(strong);
        span.appendChild(document.createTextNode(` (${f.type}): ${String(f.value)}`));
        li.appendChild(span);
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'be-btn-mini';
        rm.textContent = '×';
        rm.addEventListener('click', function () {
          store.removeCustomField(shape.id, f.name);
          renderShapeCustomFields(store.getShapeById(shape.id));
        });
        li.appendChild(rm);
        spropsFieldsList.appendChild(li);
      });
    }

    function renderShapeSwatches(selectedColor) {
      spropsSwatches.innerHTML = '';
      Schemas.getPaintSwatches(state.theme).forEach(function (hex) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'be-swatch-btn' + (hex.toUpperCase() === String(selectedColor).toUpperCase() ? ' be-swatch-btn--active' : '');
        btn.style.backgroundColor = hex;
        btn.title = hex;
        btn.addEventListener('click', function () {
          activeShapeSwatch = hex;
          renderShapeSwatches(hex);
        });
        spropsSwatches.appendChild(btn);
      });
    }

    function openShapeProps(shapeId) {
      const shape = store.getShapeById(shapeId);
      if (!shape) return;
      activeShapePropsId = shape.id;
      activeShapeSwatch = shape.color;
      spropsTitle.textContent = `Shape #${shape.id}`;
      spropsBadge.textContent = shape.type;
      spropsLabel.value = shape.label || '';
      spropsContext.value = shape.context || '';
      spropsX.value = String(shape.cx);
      spropsY.value = String(shape.cy);
      renderShapeSwatches(shape.color);
      renderShapeCustomFields(shape);
      spropsPanel.classList.remove('be-hidden');
    }

    function closeShapeProps() {
      spropsPanel.classList.add('be-hidden');
      activeShapePropsId = null;
    }

    spropsAddFieldBtn.addEventListener('click', function () {
      if (!activeShapePropsId) return;
      const fname = spropsNewFName.value.trim();
      const ftype = spropsNewFType.value;
      const raw = spropsNewFVal.value;
      if (!fname) return;
      let val = raw;
      if (ftype === 'number') {
        val = Number(raw);
        if (!Number.isFinite(val)) { spropsNewFVal.focus(); return; }
      } else if (ftype === 'integer') {
        val = Number(raw);
        if (!Number.isInteger(val)) { spropsNewFVal.focus(); return; }
      } else if (ftype === 'boolean') {
        val = raw === 'true' || raw === '1';
      }
      try {
        store.addCustomField(activeShapePropsId, fname, ftype, val);
        spropsNewFName.value = '';
        spropsNewFVal.value = '';
        renderShapeCustomFields(store.getShapeById(activeShapePropsId));
      } catch (err) {
        showStatusError((err && err.message) ? err.message : 'Invalid custom field');
        spropsNewFName.focus();
      }
    });

    spropsSaveBtn.addEventListener('click', function () {
      if (!activeShapePropsId) return;
      const nextX = Number(spropsX.value);
      const nextY = Number(spropsY.value);
      if (!Number.isFinite(nextX) || !Number.isFinite(nextY)) {
        spropsX.focus();
        return;
      }
      store.updateShapeProps(activeShapePropsId, {
        label: spropsLabel.value,
        context: spropsContext.value,
        color: activeShapeSwatch,
        cx: nextX,
        cy: nextY
      });
      closeShapeProps();
    });
    spropsCloseBtn.addEventListener('click', closeShapeProps);

    /* ---------------------------------------------------------
       Objects & Schema Panels
       --------------------------------------------------------- */
    function renderObjectsPanel() {
      const totalObjects = state.shapes.length + state.lines.length;
      objectsCountBadge.textContent = String(totalObjects);
      objectsListEl.innerHTML = '';
      objectsEmptyEl.classList.toggle('be-hidden', totalObjects > 0);

      state.shapes.forEach(function (s) {
        const key = `shape_${s.id}`;
        const isExpanded = panelState.expandedObjects.has(key);
        const isSelected = s.id === state.selectedShapeId;
        const entityFile = `shape_${String(s.id).padStart(3, '0')}.bejson`;

        const li = document.createElement('li');
        li.className = 'be-obj-card' + (isSelected ? ' be-obj-card--selected' : '');
        li.dataset.objectType = 'shape';
        li.dataset.objectId = String(s.id);

        const head = document.createElement('div');
        head.className = 'be-obj-card__head';
        const headLeft = document.createElement('span');
        headLeft.textContent = `${isExpanded ? '▼' : '▶'} SHAPE #${s.id} [${s.type}] ${s.label}`;
        const headRight = document.createElement('span');
        headRight.textContent = `(${s.cx},${s.cy})`;
        head.appendChild(headLeft);
        head.appendChild(headRight);
        head.addEventListener('click', function () {
          store.selectShape(s.id);
          if (panelState.expandedObjects.has(key)) panelState.expandedObjects.delete(key);
          else panelState.expandedObjects.add(key);
          renderObjectsPanel();
        });
        li.appendChild(head);

        if (isExpanded) {
          const body = document.createElement('div');
          body.className = 'be-obj-card__body';
          const row1 = document.createElement('div');
          row1.textContent = `ENTITY: ${entityFile}`;
          const row2 = document.createElement('div');
          row2.textContent = `SIZE: ${s.width}×${s.height} · COLOR: ${s.color}`;
          const row3 = document.createElement('div');
          row3.textContent = `FIELDS: ${(s.customFields || []).length}`;
          body.appendChild(row1);
          body.appendChild(row2);
          body.appendChild(row3);
          const actions = document.createElement('div');
          actions.className = 'be-obj-card__actions';

          const propsBtn = document.createElement('button');
          propsBtn.type = 'button';
          propsBtn.className = 'be-btn-mini';
          propsBtn.textContent = 'Props';
          propsBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            openShapeProps(s.id);
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'be-btn-mini be-btn-mini--accent';
          delBtn.textContent = 'Delete';
          delBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            store.deleteShape(s.id);
          });

          actions.appendChild(propsBtn);
          actions.appendChild(delBtn);
          body.appendChild(actions);
          li.appendChild(body);
        }

        objectsListEl.appendChild(li);
      });

      state.lines.forEach(function (l) {
        const key = `line_${l.id}`;
        const isExpanded = panelState.expandedObjects.has(key);
        const isSelected = l.id === state.selectedLineId;
        const entityFile = `line_${String(l.id).padStart(3, '0')}.bejson`;
        const ep = store.resolveLineEndpoints(l);
        const routeStr = `${l.srcShapeId || 'pt'}:${l.srcAnchor || ''} -> ${l.dstShapeId || 'pt'}:${l.dstAnchor || ''}`;

        const li = document.createElement('li');
        li.className = 'be-obj-card' + (isSelected ? ' be-obj-card--selected' : '');
        li.dataset.objectType = 'line';
        li.dataset.objectId = String(l.id);

        const head = document.createElement('div');
        head.className = 'be-obj-card__head';
        const lHeadLeft = document.createElement('span');
        lHeadLeft.textContent = `${isExpanded ? '▼' : '▶'} LINE #${l.id} [${l.flowMode}]`;
        const lHeadRight = document.createElement('span');
        lHeadRight.textContent = routeStr;
        head.appendChild(lHeadLeft);
        head.appendChild(lHeadRight);
        head.addEventListener('click', function () {
          store.selectLine(l.id);
          if (panelState.expandedObjects.has(key)) panelState.expandedObjects.delete(key);
          else panelState.expandedObjects.add(key);
          renderObjectsPanel();
        });
        li.appendChild(head);

        if (isExpanded) {
          const body = document.createElement('div');
          body.className = 'be-obj-card__body';
          const lRow1 = document.createElement('div');
          lRow1.textContent = `ENTITY: ${entityFile}`;
          const lRow2 = document.createElement('div');
          lRow2.textContent = `ENDPOINTS: (${ep.srcX},${ep.srcY}) -> (${ep.dstX},${ep.dstY})`;
          const lRow3 = document.createElement('div');
          lRow3.textContent = `FLOW: ${l.flowMode.toUpperCase()}`;
          body.appendChild(lRow1);
          body.appendChild(lRow2);
          body.appendChild(lRow3);
          const actions = document.createElement('div');
          actions.className = 'be-obj-card__actions';

          const editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'be-btn-mini';
          editBtn.textContent = 'Flow / Edit';
          editBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            openLineDialog(l.id);
          });

          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'be-btn-mini be-btn-mini--accent';
          delBtn.textContent = 'Delete';
          delBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            store.deleteLine(l.id);
          });

          actions.appendChild(editBtn);
          actions.appendChild(delBtn);
          body.appendChild(actions);
          li.appendChild(body);
        }

        objectsListEl.appendChild(li);
      });
    }

    function renderSchemaPanel() {
      if (!panelState.showSchema) return;
      const pkg = store.exportMfdb132();
      if (panelState.schemaTab === 'mfdb140' || panelState.schemaTab === 'mfdb132') {
        schemaPreEl.textContent = JSON.stringify(pkg, null, 2);
      } else if (panelState.schemaTab === 'manifest') {
        const fcIdx = Array.isArray(pkg.Fields) ? pkg.Fields.findIndex(function (f) { return f && f.name === 'File_Content'; }) : 2;
        const valIdx = (fcIdx >= 0 ? fcIdx : 2) + 1;
        schemaPreEl.textContent = (pkg.Values[0] && pkg.Values[0][valIdx] !== undefined) ? String(pkg.Values[0][valIdx]) : '';
      } else {
        const entitiesDoc = (typeof store.buildLiveEntitiesSchema === 'function')
          ? store.buildLiveEntitiesSchema()
          : { shapes: state.shapes, lines: state.lines };
        schemaPreEl.textContent = JSON.stringify(entitiesDoc, null, 2);
      }
      schemaValidEl.textContent = 'VALID MFDB-140';
    }

    function toggleObjectsPanel(force) {
      panelState.showObjects = force !== undefined ? Boolean(force) : !panelState.showObjects;
      objectsPanel.classList.toggle('be-hidden', !panelState.showObjects);
      if (panelState.showObjects) renderObjectsPanel();
      onPanelsChanged(panelState);
    }

    function toggleSchemaPanel(force) {
      panelState.showSchema = force !== undefined ? Boolean(force) : !panelState.showSchema;
      schemaPanel.classList.toggle('be-hidden', !panelState.showSchema);
      if (panelState.showSchema) renderSchemaPanel();
      onPanelsChanged(panelState);
    }

    objectsCloseBtn.addEventListener('click', function () { toggleObjectsPanel(false); });
    schemaCloseBtn.addEventListener('click', function () { toggleSchemaPanel(false); });
    schemaExportBtn.addEventListener('click', exportMfdb132File);
    schemaCopyBtn.addEventListener('click', function () {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') { navigator.clipboard.writeText(schemaPreEl.textContent || '').catch(function (err) { showStatusError('Clipboard copy failed: ' + (err && err.message ? err.message : 'permission denied')); }); }
    });
    schemaTabBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        panelState.schemaTab = btn.dataset.schemaTab;
        schemaTabBtns.forEach(function (b) {
          b.classList.toggle('be-panel__tab--active', b === btn);
        });
        renderSchemaPanel();
      });
    });

    let schemaDebounceTimer = null;
    function scheduleSchemaRender() {
      if (!panelState.showSchema) return;
      if (schemaDebounceTimer) clearTimeout(schemaDebounceTimer);
      schemaDebounceTimer = setTimeout(function () {
        schemaDebounceTimer = null;
        renderSchemaPanel();
      }, 150);
    }

    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!spropsPanel.classList.contains('be-hidden')) closeShapeProps();
      else if (!lineDialog.classList.contains('be-hidden')) closeLineDialog();
      else if (!cpropsDialog.classList.contains('be-hidden')) closeCanvasProps();
    });

    store.subscribe(function (_s, reason) {
      updateMenubarStatus();
      if (panelState.showObjects && reason !== 'shape:move') renderObjectsPanel();
      if (panelState.showSchema) {
        if (reason === 'shape:move') scheduleSchemaRender();
        else renderSchemaPanel();
      }
    });

    return {
      panelState,
      openStartupGate,
      closeStartupGate,
      triggerImportFileDialog: function () { fileInput.value = ''; fileInput.click(); },
      exportMfdb132File,
      openCanvasProps,
      openLineDialog,
      openShapeProps,
      toggleObjectsPanel,
      toggleSchemaPanel,
      showStatusError
    };
  }

  window.BEAppPanels = { init: init };
})();
