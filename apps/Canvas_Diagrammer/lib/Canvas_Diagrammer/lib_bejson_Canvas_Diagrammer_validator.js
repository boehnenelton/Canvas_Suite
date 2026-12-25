/**
 * Library:        lib_bejson_Canvas_Diagrammer_validator.js
 * Family:         Canvas_Diagrammer
 * Description:    Authoritative validator for Canvas_Diagrammer BEJSON/mfdb140
 *                 packages and in-memory diagram models. Delegates base checks
 *                 to Core BEJSON & MFDB validators and uses O(1) Field Map Cache.
 * Version:        1.0.1
 * Release_Version: 320
 * Date Created:   2026-11-27
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  5c31e8b2-9d4f-4120-b67e-1a92c4d8f03e
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const Core = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON : null);

  const CoreValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_VALIDATOR : null);

  const MfdbValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_mfdb_validator.js')
    : (typeof window !== 'undefined' ? window.MFDB_VALIDATOR : null);

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Diagrammer_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_DIAGRAMMER_SCHEMAS : null);

  function getFieldMap(doc) {
    if (Core && typeof Core.bejson_core_get_field_map === 'function') {
      return Core.bejson_core_get_field_map(doc);
    }
    const fm = {};
    const fields = (doc && Array.isArray(doc.Fields)) ? doc.Fields : [];
    for (let i = 0; i < fields.length; i++) {
      if (fields[i] && fields[i].name) fm[fields[i].name] = i;
    }
    return fm;
  }

  function validateDiagramModel(model) {
    const errors = [];
    const warnings = [];

    if (!model || typeof model !== 'object') {
      return { valid: false, errors: ['Diagram model must be an object.'], warnings: [] };
    }

    const anchorMode = model.anchorMode || Schemas.ANCHOR_MODE_SIMPLE;
    if (Schemas.VALID_ANCHOR_MODES.indexOf(anchorMode) === -1) {
      errors.push(`Invalid anchor_mode '${anchorMode}'. Expected 'simple' or 'complex'.`);
    }

    const theme = model.theme || 'dark';
    if (Schemas.VALID_THEMES.indexOf(theme) === -1) {
      errors.push(`Invalid theme '${theme}'. Expected 'dark' or 'light'.`);
    }

    const allowedAnchors = (anchorMode === Schemas.ANCHOR_MODE_COMPLEX)
      ? Schemas.COMPLEX_ANCHORS
      : Schemas.SIMPLE_ANCHORS;

    const shapes = Array.isArray(model.shapes) ? model.shapes : [];
    const lines = Array.isArray(model.lines) ? model.lines : [];
    const shapeIds = new Set();

    for (let i = 0; i < shapes.length; i++) {
      const s = shapes[i];
      if (!s || typeof s.id !== 'number' || s.id <= 0) {
        errors.push(`Shape at index ${i} is missing a positive numeric id.`);
        continue;
      }
      if (shapeIds.has(s.id)) {
        errors.push(`Duplicate shape id: ${s.id}.`);
      }
      shapeIds.add(s.id);

      if (Schemas.VALID_SHAPE_TYPES.indexOf(s.type) === -1) {
        errors.push(`Shape ${s.id} has invalid type '${s.type}'.`);
      }
      if (typeof s.label === 'string' && s.label.length > Schemas.MAX_SHAPE_LABEL_CHARS) {
        errors.push(`Shape ${s.id} label exceeds ${Schemas.MAX_SHAPE_LABEL_CHARS} chars (3 lines x 12 chars).`);
      }
      if (!Number.isFinite(Number(s.cx)) || !Number.isFinite(Number(s.cy))) {
        errors.push(`Shape ${s.id} has non-finite center coordinates.`);
      }
      if (!Number.isFinite(Number(s.width)) || Number(s.width) <= 0 ||
          !Number.isFinite(Number(s.height)) || Number(s.height) <= 0) {
        errors.push(`Shape ${s.id} must have positive finite width and height.`);
      }
      if (typeof s.color !== 'string' || !s.color.trim()) {
        errors.push(`Shape ${s.id} is missing a valid color.`);
      }
      if (s.customFields !== undefined) {
        if (!Array.isArray(s.customFields)) {
          errors.push(`Shape ${s.id} customFields must be an array.`);
        } else {
          for (let fIdx = 0; fIdx < s.customFields.length; fIdx++) {
            const cf = s.customFields[fIdx];
            if (!cf || typeof cf.name !== 'string' || !cf.name.trim() ||
                cf.name === '__proto__' || cf.name === 'constructor' || cf.name === 'prototype') {
              errors.push(`Shape ${s.id} has invalid custom field name at index ${fIdx}.`);
            } else if (Schemas.VALID_CUSTOM_FIELD_TYPES.indexOf(cf.type) === -1) {
              errors.push(`Shape ${s.id} custom field '${cf.name}' has invalid type '${cf.type}'.`);
            } else if (cf.type === 'number' && !Number.isFinite(Number(cf.value))) {
              errors.push(`Shape ${s.id} custom field '${cf.name}' must be a finite number.`);
            } else if (cf.type === 'integer' && !Number.isInteger(Number(cf.value))) {
              errors.push(`Shape ${s.id} custom field '${cf.name}' must be an integer.`);
            }
          }
        }
      }
    }

    const pairLinesMap = new Map();
    const lineIds = new Set();

    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l || typeof l.id !== 'number' || l.id <= 0) {
        errors.push(`Line at index ${i} is missing a positive numeric id.`);
        continue;
      }
      if (lineIds.has(l.id)) {
        errors.push(`Duplicate line id: ${l.id}.`);
      }
      lineIds.add(l.id);
      if (!l.srcShapeId && (!Number.isFinite(Number(l.srcX)) || !Number.isFinite(Number(l.srcY)))) {
        errors.push(`Line ${l.id} has non-finite source coordinates.`);
      }
      if (!l.dstShapeId && (!Number.isFinite(Number(l.dstX)) || !Number.isFinite(Number(l.dstY)))) {
        errors.push(`Line ${l.id} has non-finite target coordinates.`);
      }
      const flow = l.flowMode || 'neutral';
      if (Schemas.VALID_FLOW_MODES.indexOf(flow) === -1) {
        errors.push(`Line ${l.id} has invalid flowMode '${l.flowMode}'.`);
      }
      if (l.srcShapeId !== null && l.srcShapeId !== undefined) {
        if (!shapeIds.has(l.srcShapeId)) {
          errors.push(`Line ${l.id} references missing source shape ${l.srcShapeId}.`);
        }
        if (l.srcAnchor && allowedAnchors.indexOf(l.srcAnchor) === -1) {
          errors.push(`Line ${l.id} srcAnchor '${l.srcAnchor}' is invalid for anchorMode '${anchorMode}'.`);
        }
      }
      if (l.dstShapeId !== null && l.dstShapeId !== undefined) {
        if (!shapeIds.has(l.dstShapeId)) {
          errors.push(`Line ${l.id} references missing target shape ${l.dstShapeId}.`);
        }
        if (l.dstAnchor && allowedAnchors.indexOf(l.dstAnchor) === -1) {
          errors.push(`Line ${l.id} dstAnchor '${l.dstAnchor}' is invalid for anchorMode '${anchorMode}'.`);
        }
      }

      if (l.srcShapeId && l.dstShapeId) {
        if (l.srcShapeId === l.dstShapeId) {
          errors.push(`Line ${l.id} cannot connect shape ${l.srcShapeId} to itself.`);
          continue;
        }
        const minId = Math.min(l.srcShapeId, l.dstShapeId);
        const maxId = Math.max(l.srcShapeId, l.dstShapeId);
        const pairKey = `${minId}:${maxId}`;
        const list = pairLinesMap.get(pairKey) || [];
        list.push(l);
        pairLinesMap.set(pairKey, list);
      }
    }

    pairLinesMap.forEach(function (pairLines, pairKey) {
      if (anchorMode === Schemas.ANCHOR_MODE_SIMPLE) {
        if (pairLines.length > 1) {
          errors.push(`Simple mode allows only 1 connection between shape pair (${pairKey}); found ${pairLines.length}.`);
        }
      } else {
        if (pairLines.length > 2) {
          errors.push(`Complex mode allows at most 2 connections between shape pair (${pairKey}); found ${pairLines.length}.`);
        } else if (pairLines.length === 2) {
          const l1 = pairLines[0];
          const l2 = pairLines[1];
          const [minIdStr, maxIdStr] = pairKey.split(':');
          const minId = Number(minIdStr);
          const maxId = Number(maxIdStr);

          const a1Min = (l1.srcShapeId === minId) ? l1.srcAnchor : l1.dstAnchor;
          const a1Max = (l1.srcShapeId === maxId) ? l1.srcAnchor : l1.dstAnchor;
          const a2Min = (l2.srcShapeId === minId) ? l2.srcAnchor : l2.dstAnchor;
          const a2Max = (l2.srcShapeId === maxId) ? l2.srcAnchor : l2.dstAnchor;

          if (a1Min === a2Min || a1Max === a2Max) {
            errors.push(`Complex mode dual connections between (${pairKey}) must use different anchors on both shapes.`);
          }

          const dirKey = function (line) {
            const fm = line.flowMode || 'neutral';
            if (fm === 'directed') {
              return line.srcShapeId === minId ? 'directed_fwd' : 'directed_rev';
            }
            return fm;
          };
          if (dirKey(l1) === dirKey(l2)) {
            errors.push(`Complex mode dual connections between (${pairKey}) must not have the same flow direction.`);
          }
        }
      }
    });

    return { valid: errors.length === 0, errors, warnings };
  }

  function validateDiagramPackage(pkg) {
    const errors = [];
    const warnings = [];

    if (!pkg || typeof pkg !== 'object') {
      return { valid: false, errors: ['Package must be a JSON object.'], warnings: [] };
    }

    if (CoreValidator && typeof CoreValidator.bejson_validator_validate_object === 'function') {
      try {
        const res = CoreValidator.bejson_validator_validate_object(pkg);
        if (res && res.valid === false && Array.isArray(res.errors)) {
          errors.push.apply(errors, res.errors);
        }
        if (res && Array.isArray(res.warnings)) {
          warnings.push.apply(warnings, res.warnings);
        }
      } catch (err) {
        errors.push(`Core BEJSON Validator error: ${err.message}`);
      }
    }

    if (MfdbValidator && typeof MfdbValidator.mfdb_validator_validate_mfdb140_package === 'function') {
      try {
        const res = MfdbValidator.mfdb_validator_validate_mfdb140_package(pkg);
        if (res && Array.isArray(res.errors)) {
          const fmCheck = getFieldMap(pkg);
          const relIdx = fmCheck['Relative_Path'];
          const hasManifestOffsetAware = relIdx !== undefined && Array.isArray(pkg.Values) &&
            pkg.Values.some(function (row) { return Array.isArray(row) && row[relIdx] === '105a.mfdb.bejson'; });
          res.errors.forEach(function (msg) {
            if (hasManifestOffsetAware && String(msg).indexOf('does not contain the MFDB manifest') !== -1) return;
            errors.push(msg);
          });
        }
        if (res && Array.isArray(res.warnings)) warnings.push.apply(warnings, res.warnings);
      } catch (err) {
        errors.push(`Core MFDB Validator error: ${err.message}`);
      }
    }

    const fm = getFieldMap(pkg);
    const nameIdx = fm['File_Name'];
    const contentIdx = fm['File_Content'];
    if (nameIdx === undefined || contentIdx === undefined) {
      errors.push('mfdb140 package missing File_Name or File_Content field.');
      return { valid: false, errors, warnings };
    }

    const values = Array.isArray(pkg.Values) ? pkg.Values : [];
    let hasMeta = false;
    for (let i = 0; i < values.length; i++) {
      const row = values[i];
      const fileName = row[nameIdx];
      const rawContent = row[contentIdx];
      if (fileName === 'diagram_meta.bejson') hasMeta = true;
      if (typeof fileName === 'string' && fileName.endsWith('.bejson')) {
        try {
          const inner = JSON.parse(rawContent);
          if (CoreValidator && typeof CoreValidator.bejson_validator_validate_object === 'function') {
            const innerRes = CoreValidator.bejson_validator_validate_object(inner);
            if (innerRes && innerRes.valid === false && Array.isArray(innerRes.errors)) {
              errors.push(`${fileName}: ${innerRes.errors.join('; ')}`);
            }
          }
        } catch (err) {
          errors.push(`${fileName}: invalid JSON (${err.message})`);
        }
      }
    }

    if (!hasMeta) {
      warnings.push('Package does not contain diagram_meta.bejson; defaults will apply on import.');
    }

    return { valid: errors.length === 0, errors, warnings };
  }

  const Exports = {
    validateDiagramModel,
    validateDiagramPackage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Exports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_DIAGRAMMER_VALIDATOR = Exports;
  }
})();
