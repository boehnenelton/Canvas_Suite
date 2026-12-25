/**
 * Library:        lib_bejson_Canvas_Paint_validator.js
 * Family:         Canvas_Paint
 * Description:    Validator for Canvas_Paint models, positional pixel BEJSON 105
 *                 records (Y=record index, X=value index, values in 0..9), and
 *                 MFDB-140 single-file packages delegating to Core BEJSON/MFDB validators.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  8e12b4f0-21a7-4e9c-a503-9c1d4b887e22
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const CoreValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_VALIDATOR : null);

  const MfdbValidator = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_mfdb_validator.js')
    : (typeof window !== 'undefined' ? window.MFDB_VALIDATOR : null);

  const Core = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON : null);

  const CanvasCore = (typeof require !== 'undefined')
    ? require('../../../../core/lib_bejson_canvas_core.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_CORE : null);

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

  function is105Format(doc) {
    return Boolean(doc && (doc.Format_Version === '105' || doc.Format_Version === '105a'));
  }

  function getFieldMapSafe(doc) {
    const fields = Array.isArray(doc && doc.Fields) ? doc.Fields : [];
    const firstRow = (Array.isArray(doc && doc.Values) && Array.isArray(doc.Values[0])) ? doc.Values[0] : null;
    let offset = is105Format(doc) ? 1 : 0;
    if (firstRow) {
      if (firstRow.length === fields.length) offset = 0;
      else if (firstRow.length === fields.length + 1) offset = 1;
    }
    const fm = {};
    for (let i = 0; i < fields.length; i++) {
      if (fields[i] && fields[i].name) fm[fields[i].name] = i + offset;
    }
    return fm;
  }

  function validatePaintModel(state) {
    const errors = [];
    const warnings = [];
    if (!state || typeof state !== 'object') {
      return { valid: false, errors: ['Paint state must be an object.'], warnings: warnings };
    }

    const w = state.width;
    const h = state.height;
    if (!Number.isInteger(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION) {
      errors.push(`Invalid canvas width: ${w} (must be integer ${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}).`);
    }
    if (!Number.isInteger(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
      errors.push(`Invalid canvas height: ${h} (must be integer ${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}).`);
    }

    if (!Schemas.isValidColorIndex(state.bgColor)) {
      errors.push(`Invalid bgColor: ${state.bgColor} (must be integer 0..9).`);
    }
    if (!Schemas.isValidColorIndex(state.activeColor)) {
      errors.push(`Invalid activeColor: ${state.activeColor} (must be integer 0..9).`);
    }
    if (!Schemas.isValidBrushType(state.activeBrush)) {
      errors.push(`Invalid activeBrush: ${state.activeBrush}.`);
    }

    if (!Array.isArray(state.pixels)) {
      errors.push('state.pixels must be an array of Y-row records.');
    } else if (errors.length === 0) {
      if (state.pixels.length !== h) {
        errors.push(`Row count mismatch: expected ${h} Y-records, found ${state.pixels.length}.`);
      } else {
        for (let y = 0; y < h; y++) {
          const row = state.pixels[y];
          if (!Array.isArray(row) || row.length !== w) {
            errors.push(`Row Y=${y} column count mismatch: expected ${w}, found ${Array.isArray(row) ? row.length : typeof row}.`);
            break;
          }
          for (let x = 0; x < w; x++) {
            const v = row[x];
            if (!Schemas.isValidColorIndex(v)) {
              errors.push(`Invalid color integer at (x=${x}, y=${y}): ${v} (must be 0..9).`);
              break;
            }
          }
          if (errors.length > 0) break;
        }
      }
    }

    return { valid: errors.length === 0, errors: errors, warnings: warnings };
  }

  function validatePixelEntityDoc(doc, expectedWidth, expectedHeight) {
    const errors = [];
    const warnings = [];
    if (!doc || typeof doc !== 'object') {
      return { valid: false, errors: ['paint_pixels document must be an object.'], warnings: warnings };
    }
    if (doc.Format !== 'BEJSON') {
      errors.push('paint_pixels.Format must be "BEJSON".');
    }
    if (!is105Format(doc)) {
      errors.push(`paint_pixels.Format_Version must be "105" or "105a", got "${doc.Format_Version}".`);
    }
    const is105 = true;
    const offset = 1;
    if (!Array.isArray(doc.Fields) || !Array.isArray(doc.Values)) {
      errors.push('paint_pixels must contain Fields and Values arrays.');
      return { valid: false, errors: errors, warnings: warnings };
    }

    const w = expectedWidth !== undefined ? expectedWidth : doc.Fields.length;
    const h = expectedHeight !== undefined ? expectedHeight : doc.Values.length;

    if (!Number.isInteger(w) || w < Schemas.MIN_DIMENSION || w > Schemas.MAX_DIMENSION) {
      errors.push(`paint_pixels width (${w}) out of allowed bounds (${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}).`);
    }
    if (!Number.isInteger(h) || h < Schemas.MIN_DIMENSION || h > Schemas.MAX_DIMENSION) {
      errors.push(`paint_pixels height (${h}) out of allowed bounds (${Schemas.MIN_DIMENSION}..${Schemas.MAX_DIMENSION}).`);
    }
    if (errors.length > 0) {
      return { valid: false, errors: errors, warnings: warnings };
    }

    if (doc.Fields.length !== w) {
      errors.push(`paint_pixels Fields length (${doc.Fields.length}) does not match canvas width (${w}).`);
    }
    if (doc.Values.length !== h) {
      errors.push(`paint_pixels Values record count (${doc.Values.length}) does not match canvas height (${h}).`);
    }

    for (let x = 0; x < doc.Fields.length; x++) {
      const f = doc.Fields[x];
      if (!f || f.name !== ('x_' + x) || f.type !== 'integer') {
        errors.push(`Field ${x} must be { name: "x_${x}", type: "integer" }.`);
        break;
      }
      if (is105 && (!f.field_uuid || !UUID_V4_RE.test(String(f.field_uuid)))) {
        errors.push(`Field ${x} ("x_${x}") missing valid UUIDv4 field_uuid.`);
        break;
      }
    }

    if (errors.length === 0) {
      for (let y = 0; y < doc.Values.length; y++) {
        const row = doc.Values[y];
        if (!Array.isArray(row) || row.length !== (w + offset)) {
          errors.push(`Record Y=${y} length mismatch: expected ${w + offset}.`);
          break;
        }
        if (is105 && (typeof row[0] !== 'string' || !UUID_V4_RE.test(row[0]))) {
          errors.push(`Record Y=${y} missing valid UUIDv4 record_uuid at index 0.`);
          break;
        }
        for (let x = 0; x < w; x++) {
          const val = row[x + offset];
          if (!Schemas.isValidColorIndex(val)) {
            errors.push(`Invalid pixel integer at (x=${x}, y=${y}): ${val} (must be 0..9).`);
            break;
          }
        }
        if (errors.length > 0) break;
      }
    }

    return { valid: errors.length === 0, errors: errors, warnings: warnings };
  }

  function validatePaintPackage(pkg) {
    const errors = [];
    const warnings = [];
    if (!pkg || typeof pkg !== 'object') {
      return { valid: false, errors: ['MFDB-140 package must be a JSON object.'], warnings: warnings };
    }

    if (CoreValidator && typeof CoreValidator.bejson_validator_validate_document === 'function') {
      try {
        const res = CoreValidator.bejson_validator_validate_document(pkg);
        if (res && res.valid === false) {
          (res.errors || []).forEach(function (e) {
            errors.push('CoreValidator: ' + (e.message || JSON.stringify(e)));
          });
        }
      } catch (err) {
        errors.push('CoreValidator error: ' + err.message);
      }
    }

    const fm = getFieldMapSafe(pkg);
    const relIdx = fm['Relative_Path'];
    const contentIdx = fm['File_Content'];
    const hashIdx = fm['File_Hash'];
    if (relIdx === undefined || contentIdx === undefined) {
      errors.push('MFDB-140 package missing Relative_Path or File_Content fields.');
      return { valid: false, errors: errors, warnings: warnings };
    }

    function isSafeRelativePath(relPath) {
      const s = String(relPath || '');
      if (!s || s.includes('\0') || s.startsWith('/') || s.startsWith('\\') || /^[a-zA-Z]:/.test(s)) {
        return false;
      }
      const segs = s.replace(/\\/g, '/').split('/');
      for (let k = 0; k < segs.length; k++) {
        if (segs[k] === '..' || segs[k] === '.') return false;
      }
      return true;
    }

    const fileMap = Object.create(null);
    const rows = Array.isArray(pkg.Values) ? pkg.Values : [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rel = String(row[relIdx] || '').replace(/\\/g, '/');
      if (!isSafeRelativePath(rel)) {
        errors.push(`Unsafe chunk Relative_Path rejected: "${rel}".`);
        continue;
      }
      const content = String(row[contentIdx] || '');
      fileMap[rel] = content;
      if (hashIdx !== undefined && row[hashIdx] && CanvasCore && typeof CanvasCore.sha256Hex === 'function') {
        const computed = CanvasCore.sha256Hex(content);
        if (computed !== String(row[hashIdx])) {
          errors.push(`SHA-256 mismatch for chunk "${rel}".`);
        }
      }
    }

    const manifestName = '105a.mfdb.bejson';
    if (!fileMap[manifestName]) {
      errors.push('Missing required "105a.mfdb.bejson" manifest in MFDB-140 package.');
      return { valid: false, errors: errors, warnings: warnings };
    }

    let manifest;
    try {
      manifest = JSON.parse(fileMap[manifestName]);
    } catch (err) {
      errors.push(`Corrupt ${manifestName} manifest JSON: ` + err.message);
      return { valid: false, errors: errors, warnings: warnings };
    }

    if (MfdbValidator && typeof MfdbValidator.mfdb_validator_validate_manifest === 'function') {
      try {
        const mRes = MfdbValidator.mfdb_validator_validate_manifest(manifest);
        if (mRes && mRes.valid === false) {
          (mRes.errors || []).forEach(function (e) {
            errors.push('MfdbValidator: ' + (e.message || JSON.stringify(e)));
          });
        }
      } catch (err) {
        warnings.push('MfdbValidator notice: ' + err.message);
      }
    }

    const mFm = getFieldMapSafe(manifest);
    const entIdx = mFm['entity_name'];
    const pathIdx = mFm['file_path'];
    if (entIdx === undefined || pathIdx === undefined) {
      errors.push('Manifest missing entity_name or file_path fields.');
      return { valid: false, errors: errors, warnings: warnings };
    }

    const entityFiles = Object.create(null);
    (manifest.Values || []).forEach(function (r) {
      const fp = String(r[pathIdx] || '').replace(/\\/g, '/');
      if (!isSafeRelativePath(fp)) {
        errors.push(`Unsafe manifest file_path rejected: "${fp}".`);
      } else {
        entityFiles[String(r[entIdx])] = fp;
      }
    });
    if (errors.length > 0) {
      return { valid: false, errors: errors, warnings: warnings };
    }

    if (!entityFiles['paint_meta'] || !fileMap[entityFiles['paint_meta']]) {
      errors.push('MFDB package missing required entity "paint_meta".');
    }
    if (!entityFiles['paint_pixels'] || !fileMap[entityFiles['paint_pixels']]) {
      errors.push('MFDB package missing required entity "paint_pixels".');
    }
    if (errors.length > 0) {
      return { valid: false, errors: errors, warnings: warnings };
    }

    let metaDoc;
    let pixelsDoc;
    try {
      metaDoc = JSON.parse(fileMap[entityFiles['paint_meta']]);
      pixelsDoc = JSON.parse(fileMap[entityFiles['paint_pixels']]);
    } catch (err) {
      errors.push('Corrupt paint entity JSON: ' + err.message);
      return { valid: false, errors: errors, warnings: warnings };
    }

    const metaFm = getFieldMapSafe(metaDoc);
    const metaRow = (metaDoc.Values && metaDoc.Values[0]) ? metaDoc.Values[0] : null;
    if (!metaRow) {
      errors.push('paint_meta entity has no records.');
      return { valid: false, errors: errors, warnings: warnings };
    }

    const expectedW = Number(metaRow[metaFm['canvas_width']]);
    const expectedH = Number(metaRow[metaFm['canvas_height']]);
    const pixCheck = validatePixelEntityDoc(pixelsDoc, expectedW, expectedH);
    if (!pixCheck.valid) {
      pixCheck.errors.forEach(function (e) { errors.push(e); });
    }

    return { valid: errors.length === 0, errors: errors, warnings: warnings };
  }

  const PaintValidatorExports = {
    validatePaintModel: validatePaintModel,
    validatePixelEntityDoc: validatePixelEntityDoc,
    validatePaintPackage: validatePaintPackage
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintValidatorExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_VALIDATOR = PaintValidatorExports;
  }
})();
