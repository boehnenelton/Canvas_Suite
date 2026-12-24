/**
 * Module: js/app_canvas.js
 * Purpose: Canvas Flow rendering (SVG connectors with directional arrows, midpoint & multi-anchor
 *          loopback anchor dots behind shapes, runtime execution highlights) and pointer interactions
 *          (450ms long-press node properties trigger, drag & drop, selection, anchor click).
 */

(function () {
  'use strict';

  const LONG_PRESS_DURATION_MS = 450;
  const LONG_PRESS_MOVE_TOLERANCE_PX = 6;

  function init(ctx) {
    const store = ctx.store;
    const state = store.state;
    const stage = ctx.stage;
    const objectLayer = ctx.objectLayer;
    const connectorLayer = ctx.connectorLayer || document.getElementById('be-connector-layer');
    const trackerX = ctx.trackerX;
    const trackerY = ctx.trackerY;
    const rulers = ctx.rulers;
    const camera = ctx.camera || { enabled: false, state: { k: 1 }, screenToWorld: function (x, y) { return { x: x, y: y }; }, handlePointerDown: function () { return false; }, handlePointerMove: function () { return false; }, handlePointerUp: function () { return false; }, onGestureStart: function () {} };
    let panels = ctx.panels || null;

    function setPanels(p) {
      panels = p;
    }

    let dragContext = null;
    let longPressTimer = null;
    let longPressTriggered = false;

    function cancelLongPressTimer() {
      if (longPressTimer !== null) {
        clearTimeout(longPressTimer);
        longPressTimer = null;
      }
    }

    // Screen (viewport) pixels relative to the stage: used for rulers/trackers and drag thresholds.
    function getScreenCoords(e) {
      const rect = stage.getBoundingClientRect();
      return {
        x: Math.round(e.clientX - rect.left),
        y: Math.round(e.clientY - rect.top)
      };
    }

    // World units (identity in canvas_mode 0): used for every saved coordinate.
    function getStageCoords(e) {
      const sc = getScreenCoords(e);
      const wc = camera.screenToWorld(sc.x, sc.y);
      return { x: Math.round(wc.x), y: Math.round(wc.y) };
    }

    camera.onGestureStart(function () {
      cancelLongPressTimer();
      dragContext = null;
    });

    function renderConnectors() {
      if (!connectorLayer) return;
      connectorLayer.innerHTML = '';

      const connectors = store.getConnectors ? store.getConnectors() : [];
      const activeConnId = (state.runtimeState && state.runtimeState.activeConnectorId) || null;

      connectors.forEach(function (conn) {
        if (!conn.sourceCenter || !conn.targetCenter) return;

        const isRuntimeActive = conn.id === activeConnId;
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        g.dataset.connectorId = String(conn.id);

        if (conn.isLoopback && Array.isArray(conn.waypoints) && conn.waypoints.length >= 2) {
          // Multi-segment backward U-loop polyline (zIndex: 1, behind shapes)
          const polyLine = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
          const ptsStr = conn.waypoints.map(function (pt) { return `${pt.x},${pt.y}`; }).join(' ');
          polyLine.setAttribute('points', ptsStr);
          polyLine.setAttribute('fill', 'none');
          polyLine.setAttribute(
            'class',
            'be-connector-line be-connector-line--loopback' + (isRuntimeActive ? ' be-connector-line--active' : '')
          );
          g.appendChild(polyLine);
        } else {
          // Standard straight connector line behind shapes (zIndex: 1)
          const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
          line.setAttribute('x1', conn.sourceCenter.cx);
          line.setAttribute('y1', conn.sourceCenter.cy);
          line.setAttribute('x2', conn.targetCenter.cx);
          line.setAttribute('y2', conn.targetCenter.cy);
          line.setAttribute(
            'class',
            'be-connector-line' + (isRuntimeActive ? ' be-connector-line--active' : '')
          );
          g.appendChild(line);
        }

        // Directional flow arrow pointing at target shape
        if (conn.flowArrow) {
          const arrow = conn.flowArrow;
          const arrowLen = arrow.length || 10;
          const rad = arrow.angleRad;
          const tipX = arrow.tipX;
          const tipY = arrow.tipY;

          const p1x = tipX - arrowLen * Math.cos(rad - Math.PI / 6);
          const p1y = tipY - arrowLen * Math.sin(rad - Math.PI / 6);
          const p2x = tipX - arrowLen * Math.cos(rad + Math.PI / 6);
          const p2y = tipY - arrowLen * Math.sin(rad + Math.PI / 6);

          const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
          poly.setAttribute('points', `${tipX},${tipY} ${p1x},${p1y} ${p2x},${p2y}`);
          poly.setAttribute(
            'class',
            'be-connector-arrow' + (isRuntimeActive ? ' be-connector-arrow--active' : '')
          );
          g.appendChild(poly);
        }

        // Render all anchor dots (1 midpoint for normal connectors, 3 anchors for loopback connectors)
        const anchors = (Array.isArray(conn.anchorPoints) && conn.anchorPoints.length > 0)
          ? conn.anchorPoints
          : (conn.anchorDot ? [conn.anchorDot] : []);

        anchors.forEach(function (anchor, idx) {
          const anchorIdx = anchor.index !== undefined ? anchor.index : idx;

          const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          dot.setAttribute('cx', anchor.cx);
          dot.setAttribute('cy', anchor.cy);
          dot.setAttribute('r', (anchor.radius || 6) / Math.min(1, camera.state.k));
          dot.setAttribute(
            'class',
            'be-anchor-dot' + (conn.isLoopback ? ' be-anchor-dot--loopback' : '')
          );
          dot.dataset.connectorId = String(conn.id);
          dot.dataset.anchorIndex = String(anchorIdx);

          const hit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
          hit.setAttribute('cx', anchor.cx);
          hit.setAttribute('cy', anchor.cy);
          hit.setAttribute('r', String(14 / Math.min(1, camera.state.k)));
          hit.setAttribute('class', 'be-anchor-hit');
          hit.dataset.connectorId = String(conn.id);
          hit.dataset.anchorIndex = String(anchorIdx);

          g.appendChild(dot);
          g.appendChild(hit);
        });

        connectorLayer.appendChild(g);
      });

      // Render Redirection Gate side anchor stubs that go nowhere until a node is added
      const sideAnchors = (store.getRedirectSideAnchors && typeof store.getRedirectSideAnchors === 'function')
        ? store.getRedirectSideAnchors()
        : [];

      sideAnchors.forEach(function (sa) {
        const sg = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        sg.setAttribute('class', 'be-redirect-stub-group');

        // Dashed stub branch line extending from gate right side out to anchor dot
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        line.setAttribute('x1', sa.startX);
        line.setAttribute('y1', sa.startY);
        line.setAttribute('x2', sa.cx);
        line.setAttribute('y2', sa.cy);
        line.setAttribute('class', 'be-connector-line be-connector-line--redirect-stub');
        sg.appendChild(line);

        // Branch indicator label "ALT"
        const txt = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        txt.setAttribute('x', Math.round((sa.startX + sa.cx) / 2));
        txt.setAttribute('y', sa.startY - 6);
        txt.setAttribute('class', 'be-redirect-stub-label');
        txt.textContent = 'ALT';
        sg.appendChild(txt);

        // Side Anchor Dot (distinct red dot with white border)
        const sdot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        sdot.setAttribute('cx', sa.cx);
        sdot.setAttribute('cy', sa.cy);
        sdot.setAttribute('r', sa.radius || 6);
        sdot.setAttribute('class', 'be-anchor-dot be-anchor-dot--redirect-branch');
        sdot.dataset.redirectNodeId = String(sa.redirectNodeId);

        // Hit circle for click tolerance
        const shit = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        shit.setAttribute('cx', sa.cx);
        shit.setAttribute('cy', sa.cy);
        shit.setAttribute('r', '16');
        shit.setAttribute('class', 'be-anchor-hit be-anchor-hit--redirect-branch');
        shit.dataset.redirectNodeId = String(sa.redirectNodeId);

        sg.appendChild(sdot);
        sg.appendChild(shit);
        connectorLayer.appendChild(sg);
      });
    }

    function renderShapes() {
      objectLayer.innerHTML = '';

      const nodes = store.getNodes ? store.getNodes() : (state.shapes || []);
      const selectedId = state.selectedNodeId !== undefined ? state.selectedNodeId : state.selectedShapeId;
      const activeNodeId = (state.runtimeState && state.runtimeState.activeNodeId) || null;

      nodes.forEach(function (node) {
        const el = document.createElement('div');
        const nodeType = node.type || 'shape';
        const isSelected = node.id === selectedId;
        const isRuntimeActive = node.id === activeNodeId;

        el.className = `be-shape be-flow-node be-shape--${nodeType}` +
          (isSelected ? ' be-shape--selected' : '') +
          (isRuntimeActive ? ' be-shape--runtime-active' : '');
        el.dataset.nodeId = String(node.id);
        el.dataset.shapeId = String(node.id);
        el.style.width = `${node.size}px`;
        el.style.height = `${node.size}px`;
        el.style.left = `${node.cx - node.size / 2}px`;
        el.style.top = `${node.cy - node.size / 2}px`;

        const pill = document.createElement('div');
        pill.className = `be-node-pill be-node-pill--${nodeType}`;
        if (nodeType === 'start') pill.textContent = 'START';
        else if (nodeType === 'end') {
          const stopType = (node.stopCondition && node.stopCondition.type) || 'always';
          pill.textContent = stopType === 'always' ? 'END' : `END (${stopType.toUpperCase()})`;
        } else if (nodeType === 'redirect') pill.textContent = 'GATE';
        else if (nodeType === 'variable') pill.textContent = (node.mode === 'counter') ? 'CTR (+1)' : 'VAR';
        else if (nodeType === 'loopback') pill.textContent = `LOOP (${node.loopCountMax || 2}x)`;
        else pill.textContent = 'STEP';
        el.appendChild(pill);

        const labelEl = document.createElement('div');
        labelEl.className = 'be-node-label';
        labelEl.textContent = node.label || nodeType;
        el.appendChild(labelEl);

        // Indicator badge showing count of attached preset + custom fields
        const presetCount = Array.isArray(node.presetFields) ? node.presetFields.length : 0;
        const customCount = Array.isArray(node.customFields) ? node.customFields.length : 0;
        if (presetCount + customCount > 0) {
          const metaBadge = document.createElement('div');
          metaBadge.className = 'be-node-fields-badge';
          metaBadge.textContent = `P:${presetCount} C:${customCount}`;
          el.appendChild(metaBadge);
        }

        objectLayer.appendChild(el);
      });

      renderConnectors();
    }

    stage.addEventListener('pointermove', function (e) {
      const screen = getScreenCoords(e);
      trackerX.style.display = 'block';
      trackerY.style.display = 'block';
      trackerX.style.left = `${screen.x}px`;
      trackerY.style.top = `${screen.y}px`;

      if (camera.handlePointerMove(e)) return;

      const coords = getStageCoords(e);
      const x = coords.x;
      const y = coords.y;

      if (dragContext) {
        const movedDist = Math.hypot(screen.x - dragContext.startScreenX, screen.y - dragContext.startScreenY);
        if (movedDist > LONG_PRESS_MOVE_TOLERANCE_PX) {
          cancelLongPressTimer();
          if (!dragContext.hasDragged) {
            dragContext.hasDragged = true;
            if (store.snapshot) store.snapshot();
          }
        }

        if (dragContext.hasDragged && !longPressTriggered) {
          const targetCx = x - dragContext.offsetX;
          const targetCy = y - dragContext.offsetY;
          const movedNode = store.moveNode
            ? store.moveNode(dragContext.nodeId, targetCx, targetCy)
            : store.moveObject(dragContext.nodeId, targetCx, targetCy, stage.clientWidth, stage.clientHeight);

          if (movedNode) {
            const el = objectLayer.querySelector(`[data-node-id="${movedNode.id}"]`) ||
                       objectLayer.querySelector(`[data-shape-id="${movedNode.id}"]`);
            if (el) {
              el.style.left = `${movedNode.cx - movedNode.size / 2}px`;
              el.style.top = `${movedNode.cy - movedNode.size / 2}px`;
            }
            renderConnectors();
          }
        }
      }

      rulers.updateHud(x, y);
    });

    stage.addEventListener('pointerleave', function () {
      cancelLongPressTimer();
      if (!dragContext) {
        trackerX.style.display = 'none';
        trackerY.style.display = 'none';
      }
    });

    stage.addEventListener('pointerdown', function (e) {
      if (!state.isInitialized) return;
      if (e.target.closest('.be-zoom-overlay')) return;

      cancelLongPressTimer();
      longPressTriggered = false;

      // Click on anchor dot (midpoint, loopback anchor point, or redirect side branch anchor) to insert component
      const anchorHit = (e.button === 0 && !(camera.isPanTool && camera.isPanTool()))
        ? (e.target.closest('.be-anchor-hit') || e.target.closest('.be-anchor-dot'))
        : null;
      if (anchorHit) {
        e.stopPropagation();
        if (anchorHit.dataset.redirectNodeId) {
          const redirectNodeId = Number(anchorHit.dataset.redirectNodeId);
          if (panels && typeof panels.openInsertNodePanelForBranch === 'function') {
            panels.openInsertNodePanelForBranch(redirectNodeId);
          }
          return;
        }

        const connectorId = Number(anchorHit.dataset.connectorId);
        const anchorIndex = anchorHit.dataset.anchorIndex !== undefined
          ? Number(anchorHit.dataset.anchorIndex)
          : 0;
        if (panels && typeof panels.openInsertNodePanel === 'function') {
          panels.openInsertNodePanel(connectorId, anchorIndex);
        }
        return;
      }

      if (camera.handlePointerDown(e)) return;
      if (e.button !== 0) return;

      const screenStart = getScreenCoords(e);
      const coords = getStageCoords(e);
      const x = coords.x;
      const y = coords.y;

      // Select & drag node, or hold for 450ms long-press to open specific Node Properties panel
      const hitEl = e.target.closest('.be-shape');
      if (hitEl) {
        const id = Number(hitEl.dataset.nodeId || hitEl.dataset.shapeId);
        const nodes = store.getNodes ? store.getNodes() : (state.shapes || []);
        const node = nodes.find(function (n) { return n.id === id; });
        if (node) {
          if (store.selectNode) store.selectNode(id);
          else if (store.selectObject) store.selectObject(id);

          dragContext = {
            nodeId: id,
            startX: x,
            startY: y,
            startScreenX: screenStart.x,
            startScreenY: screenStart.y,
            offsetX: x - node.cx,
            offsetY: y - node.cy,
            hasDragged: false
          };

          longPressTimer = setTimeout(function () {
            longPressTimer = null;
            if (dragContext && !dragContext.hasDragged) {
              longPressTriggered = true;
              const targetNodeId = dragContext.nodeId;
              dragContext = null;
              if (panels && typeof panels.openNodePropertiesPanel === 'function') {
                panels.openNodePropertiesPanel(targetNodeId);
              }
            }
          }, LONG_PRESS_DURATION_MS);

          if (stage.setPointerCapture && e.pointerId !== undefined) {
            try { stage.setPointerCapture(e.pointerId); } catch (_err) {}
          }
          rulers.updateHud(x, y);
        }
      } else {
        if (store.selectNode) store.selectNode(null);
        else if (store.selectObject) store.selectObject(null);
        if (camera && typeof camera.startPan === 'function') {
          camera.startPan(e);
        }
        rulers.updateHud(x, y);
      }
    });

    stage.addEventListener('pointerup', function (e) {
      if (camera.handlePointerUp(e)) { cancelLongPressTimer(); dragContext = null; return; }
      cancelLongPressTimer();
      if (dragContext) {
        dragContext = null;
        if (stage.hasPointerCapture && e.pointerId !== undefined) {
          try {
            if (stage.hasPointerCapture(e.pointerId)) {
              stage.releasePointerCapture(e.pointerId);
            }
          } catch (_err) {}
        }
      }
    });

    stage.addEventListener('pointercancel', function (e) {
      camera.handlePointerUp(e);
      cancelLongPressTimer();
      dragContext = null;
    });

    // Prevent native mobile context menu from interrupting long-press on canvas nodes
    stage.addEventListener('contextmenu', function (e) {
      const hitEl = e.target.closest('.be-shape');
      if (hitEl) {
        e.preventDefault();
      }
    });

    store.subscribe(function (_state, reason) {
      if (reason !== 'node:move' && reason !== 'object:move') {
        renderShapes();
      }
      rulers.updateHud();
    });

    function takeScreenshot() {
      const w = Math.max(1, stage.clientWidth || 800);
      const h = Math.max(1, stage.clientHeight || 600);
      const dpr = Math.min(2, window.devicePixelRatio || 2);
      const out = document.createElement('canvas');
      out.width = Math.floor(w * dpr);
      out.height = Math.floor(h * dpr);
      const c = out.getContext('2d');
      c.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Background
      c.fillStyle = '#FFFFFF';
      c.fillRect(0, 0, w, h);

      // Optional grid canvas snapshot (already aligned with camera)
      const gridCanvas = document.getElementById('be-base-grid');
      if (state.showGrid && gridCanvas && gridCanvas.width > 0 && gridCanvas.height > 0) {
        try { c.drawImage(gridCanvas, 0, 0, w, h); } catch (_e) {}
      }

      const camK = camera.enabled ? camera.state.k : 1;
      const camX = camera.enabled ? camera.state.panX : 0;
      const camY = camera.enabled ? camera.state.panY : 0;

      c.save();
      c.translate(camX, camY);
      c.scale(camK, camK);

      // Connectors & arrows
      const connectors = store.getConnectors ? store.getConnectors() : [];
      connectors.forEach(function (conn) {
        if (!conn.sourceCenter || !conn.targetCenter) return;
        c.strokeStyle = conn.isLoopback ? '#DE2626' : '#000000';
        c.lineWidth = 2;
        c.beginPath();
        if (conn.isLoopback && Array.isArray(conn.waypoints) && conn.waypoints.length >= 2) {
          c.moveTo(conn.waypoints[0].x, conn.waypoints[0].y);
          for (let i = 1; i < conn.waypoints.length; i++) {
            c.lineTo(conn.waypoints[i].x, conn.waypoints[i].y);
          }
        } else {
          c.moveTo(conn.sourceCenter.cx, conn.sourceCenter.cy);
          c.lineTo(conn.targetCenter.cx, conn.targetCenter.cy);
        }
        c.stroke();

        if (conn.flowArrow) {
          const arrow = conn.flowArrow;
          const arrowLen = arrow.length || 10;
          const rad = arrow.angleRad;
          const tipX = arrow.tipX;
          const tipY = arrow.tipY;
          c.fillStyle = conn.isLoopback ? '#DE2626' : '#000000';
          c.beginPath();
          c.moveTo(tipX, tipY);
          c.lineTo(tipX - arrowLen * Math.cos(rad - Math.PI / 6), tipY - arrowLen * Math.sin(rad - Math.PI / 6));
          c.lineTo(tipX - arrowLen * Math.cos(rad + Math.PI / 6), tipY - arrowLen * Math.sin(rad + Math.PI / 6));
          c.closePath();
          c.fill();
        }
      });

      // Nodes
      const nodes = store.getNodes ? store.getNodes() : (state.shapes || []);
      nodes.forEach(function (node) {
        const sz = node.size || 64;
        const left = node.cx - sz / 2;
        const top = node.cy - sz / 2;
        const nodeType = node.type || 'shape';

        c.fillStyle = '#FFFFFF';
        c.fillRect(left, top, sz, sz);
        c.strokeStyle = (nodeType === 'start' || nodeType === 'end' || nodeType === 'loopback') ? '#DE2626' : '#000000';
        c.lineWidth = 2;
        c.strokeRect(left + 1, top + 1, sz - 2, sz - 2);

        // Header pill
        c.fillStyle = (nodeType === 'start' || nodeType === 'end' || nodeType === 'loopback') ? '#DE2626' : '#000000';
        c.fillRect(left + 2, top + 2, sz - 4, 14);
        c.fillStyle = '#FFFFFF';
        c.font = '700 9px "Roboto Mono", monospace';
        c.textAlign = 'center';
        c.textBaseline = 'middle';
        const pillText = nodeType === 'start' ? 'START' : nodeType === 'end' ? 'END' : nodeType === 'redirect' ? 'GATE' : nodeType === 'variable' ? 'VAR' : nodeType === 'loopback' ? 'LOOP' : 'STEP';
        c.fillText(pillText, node.cx, top + 9, sz - 6);

        // Node label
        c.fillStyle = '#000000';
        c.font = '600 10px "Inter", sans-serif';
        c.fillText(String(node.label || nodeType).slice(0, 16), node.cx, node.cy + 6, sz - 8);
      });

      c.restore();

      const dataUrl = out.toDataURL('image/png');
      const safeName = String(state.dbName || 'flow').replace(/[^a-zA-Z0-9_-]+/g, '_');
      const filename = `${safeName}_screenshot.png`;
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      return { dataUrl: dataUrl, filename: filename, width: out.width, height: out.height };
    }

    return {
      renderShapes: renderShapes,
      renderConnectors: renderConnectors,
      setPanels: setPanels,
      takeScreenshot: takeScreenshot
    };
  }

  window.BEAppCanvas = { init: init };
})();
