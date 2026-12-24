// @bejson:mod id=legacy_validator deps=bejson_errors,bejson_validator
/**
 * Library:         lib_bejson_Core_legacy_validator.js
 * Family:          Core
 * Description:     Legacy BEJSON 104db (DEPRECATED) and Nested BEJSON cell validator.
 *                  Maintained and debugged for legacy projects only. Do NOT start new
 *                  projects with 104db — use BEJSON 105SF or MFDB 1.40 instead.
 * Format_Scope:    104db (DEPRECATED) | Nested BEJSON (Legacy)
 * Version:         1.0.0
 * Release_Version: 320
 * Date:            2026-12-10
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   178bc004-18a2-4a4d-8541-62b9ae148af9
 */
'use strict';

const _LEGACY_V_ERRORS = (typeof require !== 'undefined')
  ? require('./lib_bejson_Core_bejson_errors.js')
  : (typeof window !== 'undefined' ? (window.BEJSON_ERRORS || {}) : {});

const _LEGACY_V_CORE = (typeof require !== 'undefined')
  ? require('./lib_bejson_Core_bejson_validator.js')
  : (typeof window !== 'undefined' ? (window.BEJSON_VALIDATOR || {}) : {});

const LEGACY_104DB_DEPRECATION_NOTICE = (
  'BEJSON 104db is OFFICIALLY DEPRECATED. It is debugged and maintained for legacy ' +
  'projects only — do NOT start new projects with 104db. Use BEJSON 105SF (converged ' +
  'in official BEJSON Core) or MFDB 1.40 (105a.mfdb.bejson) for all new development.'
);

const _104DB_MANDATORY_KEYS = ['Format', 'Format_Version', 'Format_Creator', 'Records_Type', 'Fields', 'Values'];
const _104DB_VALID_TYPES = new Set(['string', 'integer', 'number', 'boolean', 'array', 'object']);
const _104DB_IN_MEMORY_KEYS = new Set(['_bejson_field_map', '_bejson_field_map_fp']);

class LegacyValidationError extends Error {
  constructor(message, code = (_LEGACY_V_ERRORS.E_VALIDATION_FAILED || 1)) {
    super(`[${code}] ${message}`);
    this.name = 'LegacyValidationError';
    this.code = code;
  }
}

function _matchesLegacyType(val, expected) {
  if (val === null) return true;
  if (expected === 'string') return typeof val === 'string';
  if (expected === 'boolean') return typeof val === 'boolean';
  if (expected === 'integer') return typeof val === 'number' && Number.isInteger(val);
  if (expected === 'number') return typeof val === 'number' && Number.isFinite(val);
  if (expected === 'array') return Array.isArray(val);
  if (expected === 'object') return typeof val === 'object' && val !== null && !Array.isArray(val);
  return false;
}

function validate_104db(doc, opts = {}) {
  const persisted = Boolean(opts.persisted);
  const errors = [];
  const warnings = [LEGACY_104DB_DEPRECATION_NOTICE];

  if (!doc || typeof doc !== 'object' || Array.isArray(doc)) {
    errors.push({ code: _LEGACY_V_ERRORS.E_SYNTAX_ERROR || 2, message: '104db document must be a JSON object.' });
    return { valid: false, errors, warnings };
  }

  for (const k of _104DB_MANDATORY_KEYS) {
    if (!(k in doc)) {
      errors.push({ code: _LEGACY_V_ERRORS.E_MISSING_KEY || 3, message: `Missing mandatory 104db key: ${k}` });
    }
  }
  if (errors.length) return { valid: false, errors, warnings };

  if (persisted) {
    for (const k of _104DB_IN_MEMORY_KEYS) {
      if (k in doc) {
        errors.push({ code: _LEGACY_V_ERRORS.E_UNPERSISTABLE_CACHE || 16, message: `In-memory cache key '${k}' must be stripped before persisting 104db.` });
      }
    }
  }

  if (doc.Format !== 'BEJSON') {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FORMAT || 4, message: `Expected Format="BEJSON", got ${JSON.stringify(doc.Format)}` });
  }
  if (doc.Format_Version !== '104db') {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_VERSION || 5, message: `Expected Format_Version="104db", got ${JSON.stringify(doc.Format_Version)}` });
  }
  if (typeof doc.Format_Creator !== 'string' || !doc.Format_Creator.trim()) {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FORMAT || 4, message: 'Format_Creator must be a non-empty string.' });
  }
  if (!Array.isArray(doc.Records_Type) || doc.Records_Type.length < 1 || !doc.Records_Type.every(r => typeof r === 'string' && r.trim())) {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_RECORDS_TYPE || 6, message: '104db Records_Type must be a non-empty array of non-empty entity strings.' });
    return { valid: false, errors, warnings };
  }
  if (new Set(doc.Records_Type).size !== doc.Records_Type.length) {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_RECORDS_TYPE || 6, message: '104db Records_Type contains duplicate entity names.' });
  }
  const declaredTypes = new Set(doc.Records_Type);

  if (!Array.isArray(doc.Fields) || doc.Fields.length < 1) {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FIELDS || 7, message: '104db Fields must be a non-empty array.' });
    return { valid: false, errors, warnings };
  }

  if (doc.Fields[0]?.name !== 'Record_Type_Parent' || doc.Fields[0]?.type !== 'string') {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FIELDS || 7, message: '104db Fields[0] must be { name: "Record_Type_Parent", type: "string" }.' });
  }

  const seenFieldNames = new Set();
  for (let i = 0; i < doc.Fields.length; i++) {
    const f = doc.Fields[i];
    if (!f || typeof f !== 'object' || Array.isArray(f)) {
      errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FIELDS || 7, message: `Fields[${i}] must be an object.` });
      continue;
    }
    if (typeof f.name !== 'string' || !f.name.trim()) {
      errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FIELDS || 7, message: `Fields[${i}].name must be a non-empty string.` });
    } else if (seenFieldNames.has(f.name)) {
      errors.push({ code: _LEGACY_V_ERRORS.E_DUPLICATE_FIELD_NAME || 84, message: `Duplicate 104db field name: ${f.name}` });
    } else {
      seenFieldNames.add(f.name);
    }
    if (!_104DB_VALID_TYPES.has(f.type)) {
      errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_FIELDS || 7, message: `Fields[${i}].type invalid: ${JSON.stringify(f.type)}` });
    }
  }

  if (!Array.isArray(doc.Values)) {
    errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_VALUES || 10, message: '104db Values must be an array of rows.' });
    return { valid: false, errors, warnings };
  }

  const expectedLen = doc.Fields.length;
  for (let r = 0; r < doc.Values.length; r++) {
    const row = doc.Values[r];
    if (!Array.isArray(row)) {
      errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_VALUES || 10, message: `Values[${r}] must be an array.` });
      continue;
    }
    if (row.length !== expectedLen) {
      errors.push({ code: _LEGACY_V_ERRORS.E_RECORD_LENGTH_MISMATCH || 9, message: `Values[${r}] length ${row.length} != Fields length ${expectedLen}.` });
      continue;
    }
    if (typeof row[0] !== 'string' || !declaredTypes.has(row[0])) {
      errors.push({ code: _LEGACY_V_ERRORS.E_INVALID_RECORDS_TYPE || 6, message: `Values[${r}][0] Record_Type_Parent ${JSON.stringify(row[0])} is not declared in Records_Type.` });
    }
    for (let c = 0; c < expectedLen; c++) {
      const ftype = doc.Fields[c]?.type;
      if (_104DB_VALID_TYPES.has(ftype) && !_matchesLegacyType(row[c], ftype)) {
        errors.push({ code: _LEGACY_V_ERRORS.E_TYPE_MISMATCH || 8, message: `Values[${r}][${c}] (${doc.Fields[c].name}) expected ${ftype}, got ${typeof row[c]}.` });
      }
    }
  }

  return { valid: errors.length === 0, errors, warnings };
}

function validate_104db_string(jsonString, opts = {}) {
  let doc;
  try {
    doc = JSON.parse(jsonString);
  } catch (e) {
    return {
      valid: false,
      errors: [{ code: _LEGACY_V_ERRORS.E_SYNTAX_ERROR || 2, message: `Invalid JSON: ${e.message}` }],
      warnings: [LEGACY_104DB_DEPRECATION_NOTICE],
    };
  }
  return validate_104db(doc, { ...opts, persisted: opts.persisted !== undefined ? opts.persisted : true });
}

function validate_104db_file(filePath) {
  const fs = require('fs');
  const raw = fs.readFileSync(filePath, 'utf8');
  return validate_104db_string(raw, { persisted: true });
}

function validate_nested_cell(doc) {
  try {
    if (typeof _LEGACY_V_CORE.bejson_validator_validate_object === 'function') {
      _LEGACY_V_CORE.bejson_validator_validate_object(doc);
      return { valid: true, errors: [], warnings: [] };
    }
    return { valid: false, errors: [{ code: 130, message: 'Core validator unavailable.' }], warnings: [] };
  } catch (e) {
    return { valid: false, errors: [{ code: e.code || 130, message: e.message }], warnings: [] };
  }
}

const LegacyValidatorExports = {
  LEGACY_104DB_DEPRECATION_NOTICE,
  LegacyValidationError,
  validate_104db,
  validate_104db_string,
  validate_104db_file,
  validate_nested_cell,
  legacy_validator_validate_104db: validate_104db,
  legacy_validator_validate_104db_string: validate_104db_string,
  legacy_validator_validate_104db_file: validate_104db_file,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LegacyValidatorExports;
}
if (typeof window !== 'undefined') {
  window.BEJSON_LEGACY_VALIDATOR = Object.assign(window.BEJSON_LEGACY_VALIDATOR || {}, LegacyValidatorExports);
}
