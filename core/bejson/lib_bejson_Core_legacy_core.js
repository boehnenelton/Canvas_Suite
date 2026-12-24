// @bejson:mod id=legacy_core deps=bejson_core,bejson_errors,bejson_validator,legacy_validator
/**
 * Library:         lib_bejson_Core_legacy_core.js
 * Family:          Core
 * Description:     Legacy BEJSON 104db (DEPRECATED) CRUD engine and moved Nested_Core
 *                  (bejson_core_nesting) functionality. Maintained for legacy projects only;
 *                  do NOT start new projects with 104db — use BEJSON 105SF or MFDB 1.40.
 * Format_Scope:    104db (DEPRECATED) | Nested BEJSON (Legacy)
 * Version:         1.0.0
 * Release_Version: 320
 * Date:            2026-12-10
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator:  Elton Boehnen
 * RELATIONAL_ID:   b1cc63de-ff0a-4e13-afb4-dc256173d82b
 */
'use strict';

const _LEGACY_VAL = (typeof require !== 'undefined')
  ? require('./lib_bejson_Core_legacy_validator.js')
  : (typeof window !== 'undefined' ? (window.BEJSON_LEGACY_VALIDATOR || {}) : {});

// Codes are resolved through the Core error file; NESTING_ERRORS keeps its API as the nesting subset (E_NESTING_*, 130-139).
const _CORE_ERRORS = (typeof require !== 'undefined')
  ? require('./lib_bejson_Core_bejson_errors.js')
  : (window.BEJSON_ERRORS || {});
const NESTING_ERRORS = {};
Object.keys(_CORE_ERRORS).forEach(function (k) {
  if (k.indexOf('E_NESTING_') === 0) NESTING_ERRORS[k] = _CORE_ERRORS[k];
});

// Core field-map cache and Core validator: the single sources of those rules (no private copies here).
const { bejson_core_get_field_map } = (typeof require !== 'undefined') ? require('./lib_bejson_Core_bejson_core.js') : (window.BEJSON || {});
const { bejson_validator_validate_object } = (typeof require !== 'undefined') ? require('./lib_bejson_Core_bejson_validator.js') : (window.BEJSON_VALIDATOR || {});

const VERSION          = "0.6.0";
const NESTING_MAX_DEPTH = 16;
const _VALID_VERSION   = "105";

const _MANDATORY_KEYS = new Set(
  ["Format", "Format_Version", "Format_Creator", "Records_Type", "Fields", "Values"]
);

// ===========================================================================
// NestMap cache
// Key: "<parentFingerprint>:<row>:<col>:<depth>"  →  NestedCell
// ===========================================================================
/** @type {Map<string, object>} */
const _NEST_MAP = new Map();

/**
 * Builds the NestMap cache key 'fingerprint:row:col:depth' for a NestAddress.
 */
/** @param {string} fingerprint @param {number} row @param {number} col @param {number} depth */
function _addrKey(fingerprint, row, col, depth) { return `${fingerprint}:${row}:${col}:${depth}`; }

/**
 * Returns the cached NestedCell for (parentFingerprint, row, col, depth), or undefined.
 */
/**
 * O(1) NestMap lookup by full 4-part address. Returns null on miss.
 * @param {string} parentFingerprint @param {number} row @param {number} col @param {number} depth
 * @returns {object|null}
 */
function bejsonNestingCacheGet(parentFingerprint, row, col, depth) {
  return _NEST_MAP.get(_addrKey(parentFingerprint, row, col, depth)) ?? null;
}

/**
 * Stores a NestedCell under its NestAddress.
 */
/**
 * @param {string} parentFingerprint @param {number} row @param {number} col
 * @param {number} depth @param {object} cell
 */
function bejsonNestingCachePut(parentFingerprint, row, col, depth, cell) {
  _NEST_MAP.set(_addrKey(parentFingerprint, row, col, depth), cell);
}

/**
 * Clears all NestMap entries, or only those of one parent fingerprint. Returns the number removed.
 */
/**
 * Clear cache. If parentFingerprint supplied, clear only that doc's entries.
 * @param {string|null} parentFingerprint @returns {number} entries removed
 */
function bejsonNestingCacheClear(parentFingerprint = null) {
  if (parentFingerprint === null) {
    const totalCount = _NEST_MAP.size;
    _NEST_MAP.clear();
    return totalCount;
  }
  const keyPrefix = `${parentFingerprint}:`;
  let removedCount = 0;
  for (const cacheKey of _NEST_MAP.keys()) {
    if (cacheKey.startsWith(keyPrefix)) { _NEST_MAP.delete(cacheKey); removedCount++; }
  }
  return removedCount;
}

/**
 * Diagnostic snapshot: total entries, unique parents, depth spread.
 */
/** @returns {{ total_entries: number, unique_parents: number, depth_spread: number[] }} */
function bejsonNestingCacheStats() {
  const fingerprintSet = new Set();
  const depthSet = new Set();
  for (const cacheKey of _NEST_MAP.keys()) {
    const keyParts = cacheKey.split(":");
    fingerprintSet.add(keyParts[0]);
    depthSet.add(Number(keyParts[keyParts.length - 1]));
  }
  return {
    total_entries:  _NEST_MAP.size,
    unique_parents: fingerprintSet.size,
    depth_spread:   [...depthSet].sort((a, b) => a - b),
  };
}

/**
 * All cached NestedCells for one parent document and column.
 */
/**
 * Return all cached NestedCells for a given parent doc + column index.
 * @param {string} parentFingerprint @param {number} col @returns {object[]}
 */
function bejsonNestingCacheLookupCol(parentFingerprint, col) {
  const matchingCells = [];
  for (const [cacheKey, cachedCell] of _NEST_MAP.entries()) {
    const keyParts = cacheKey.split(":");
    if (keyParts[0] === parentFingerprint && Number(keyParts[2]) === col) matchingCells.push(cachedCell);
  }
  return matchingCells;
}

// ===========================================================================
// INTERNAL HELPERS
// ===========================================================================

/**
 * Stable identity of a parent document: RELATIONAL_ID if present, else a hash of its Fields.
 */
/** @param {object} doc @returns {string} */
function _docFingerprint(doc) {
  const relationalIdValue = doc["RELATIONAL_ID"] ?? doc["relational_id"];
  if (relationalIdValue) return String(relationalIdValue);
  // Content hash (Fields + Values): two 32-bit string hashes (FNV-1a and djb2) plus length, so same-schema documents never share a cache entry.
  const contentRepr = JSON.stringify([doc["Fields"] ?? [], doc["Values"] ?? []]);
  let fnvHash = 0x811c9dc5, djbHash = 5381;
  for (let charIndex = 0; charIndex < contentRepr.length; charIndex++) {
    const charCode = contentRepr.charCodeAt(charIndex);
    fnvHash = Math.imul(fnvHash ^ charCode, 0x01000193) >>> 0;
    djbHash = (Math.imul(djbHash, 33) + charCode) >>> 0;
  }
  return `hash:${fnvHash.toString(16)}${djbHash.toString(16)}${contentRepr.length.toString(16)}`;
}

/**
 * Fast pre-filter: a string cell whose trimmed text starts with { and ends with }.
 */
/** @param {*} value @returns {boolean} */
function _isCandidate(value) {
  if (typeof value !== "string") return false;
  const trimmedValue = value.trim();
  return trimmedValue.startsWith("{") && trimmedValue.endsWith("}");
}

/**
 * JSON.parse of a candidate cell; returns the object or null.
 */
/** @param {string} rawCellText @returns {object|null} */
function _parseCell(rawCellText) {
  try {
    const parsedValue = JSON.parse(rawCellText);
    return (typeof parsedValue === "object" && parsedValue !== null && !Array.isArray(parsedValue)) ? parsedValue : null;
  } catch { return null; }
}

/**
 * Canonical string form of a Fields array (fingerprints, caches).
 */
/** @param {object} doc @returns {string} */
function _fieldsSignature(doc) {
  return JSON.stringify(doc["Fields"] ?? []);
}

/**
 * Strict check that an embedded document is BEJSON 105 (nested cells must be 104 -- not 104a, not 104db, not an MFDB manifest).
 */
/**
 * Validate doc as BEJSON 105 only.
 * @param {*} doc @returns {{ isValid: boolean, errors: string[] }}
 */
function _quickValidate104(doc) {
  const E = NESTING_ERRORS;
  if (typeof doc !== "object" || doc === null || Array.isArray(doc))
    return { isValid: false, errors: [`E${E.E_NESTING_NOT_BEJSON}: not an object`] };

  for (const mandatoryKey of _MANDATORY_KEYS) if (!(mandatoryKey in doc)) return { isValid: false, errors: [] };
  if (doc["Format"] !== "BEJSON")         return { isValid: false, errors: [] };
  if (doc["Format_Version"] !== _VALID_VERSION) return { isValid: false, errors: [] };

  // It IS a BEJSON 105 doc: Core's validator is the single source of the rules.
  const coreResult = bejson_validator_validate_object(doc);
  const validationErrors = coreResult.errors.map(message => `E${E.E_NESTING_VALIDATION_FAILED}: ${message}`);
  return { isValid: validationErrors.length === 0, errors: validationErrors };
}

/**
 * Convention check relating the nested Records_Type name to the parent field name; returns a warning string or null.
 */
/** @param {object} doc @param {string} parentFieldName @returns {string|null} */
function _checkRecordsTypeConvention(doc, parentFieldName) {
  const recordsTypeValue = doc["Records_Type"];
  if (!recordsTypeValue || !recordsTypeValue[0]) return null;
  const expectedRecordsType = parentFieldName ? parentFieldName[0].toUpperCase() + parentFieldName.slice(1) : "";
  if (recordsTypeValue[0] !== expectedRecordsType)
    return `W: Records_Type '${recordsTypeValue[0]}' should be '${expectedRecordsType}' by convention`;
  return null;
}

// ===========================================================================
// CORE WALK
// ===========================================================================

/**
 * Recursive scan of one cell: records a NestedCell for an embedded 104 document and descends into its cells, up to depth 16, tracking fingerprints to stop cycles.
 */
/**
 * @param {*} value @param {number} row @param {number} col @param {string} fieldName
 * @param {number} depth @param {Set<string>} seenFingerprints @param {string} parentFingerprint
 * @param {object} parentDoc @param {Map<number,string>} colSchemas
 * @returns {object|null}  NestedCell or null
 */
function _walkCell(value, row, col, fieldName, depth, seenFingerprints, parentFingerprint, parentDoc, colSchemas) {
  const E = NESTING_ERRORS;

  if (depth > NESTING_MAX_DEPTH) {
    console.warn(`[NESTING] depth cap at row=${row} col=${col}`);
    return null;
  }
  if (!_isCandidate(value)) return null;

  const cachedCell = bejsonNestingCacheGet(parentFingerprint, row, col, depth);
  if (cachedCell !== null) return cachedCell;

  const parsedDoc = _parseCell(value);
  if (parsedDoc === null) return null;

  const { isValid: rawIsValid, errors: cellErrors } = _quickValidate104(parsedDoc);
  if (!rawIsValid && cellErrors.length === 0) return null;  // not 104 — skip silently

  const cellWarnings = [];
  let isValid = rawIsValid;

  if (isValid) {
    const fieldsSignature = _fieldsSignature(parsedDoc);
    if (!colSchemas.has(col)) {
      colSchemas.set(col, fieldsSignature);
    } else if (colSchemas.get(col) !== fieldsSignature) {
      cellErrors.push(
        `E${E.E_NESTING_SCHEMA_MISMATCH}: nested doc at row=${row} col=${col} ` +
        `has different Fields schema than other docs in this column`
      );
      isValid = false;
    }
  }

  // Eager field map injection — O(1) for all subsequent consumers (R2)
  if (isValid) bejson_core_get_field_map(parsedDoc);  // Core field-map cache (stored on the doc as _bejson_field_map)

  if (isValid) {
    const conventionWarning = _checkRecordsTypeConvention(parsedDoc, fieldName);
    if (conventionWarning) cellWarnings.push(conventionWarning);
  }

  const nestedFingerprint = _docFingerprint(parsedDoc);

  if (seenFingerprints.has(nestedFingerprint)) {
    const circularCell = {
      row, col, fieldName, depth, doc: parsedDoc, isValid: false,
      errors: [`E${E.E_NESTING_CIRCULAR_REF}: circular reference at depth ${depth}`],
      warnings: cellWarnings, children: [],
    };
    bejsonNestingCachePut(parentFingerprint, row, col, depth, circularCell);
    return circularCell;
  }

  const childCells = [];

  if (isValid) {
    const childSeenFingerprints = new Set([...seenFingerprints, nestedFingerprint]);
    const childColSchemas = new Map();
    // Pre-built inverted map: idx → name (O(1) lookup vs array[c].name per cell)
    const childFieldMap = bejson_core_get_field_map(parsedDoc);
    const childFieldNameByIndex = Object.fromEntries(Object.entries(childFieldMap).map(([fieldNameKey, indexValue]) => [indexValue, fieldNameKey]));
    const childValues = parsedDoc["Values"] ?? [];
    for (let childRowIndex = 0; childRowIndex < childValues.length; childRowIndex++) {
      const childRowArray = childValues[childRowIndex];
      if (!Array.isArray(childRowArray)) continue;
      for (let childColIndex = 0; childColIndex < childRowArray.length; childColIndex++) {
        const childFieldName = childFieldNameByIndex[childColIndex] ?? `col_${childColIndex}`;
        const childCell = _walkCell(
          childRowArray[childColIndex], childRowIndex, childColIndex, childFieldName, depth + 1,
          childSeenFingerprints, nestedFingerprint, parsedDoc, childColSchemas
        );
        if (childCell !== null) childCells.push(childCell);
      }
    }
  }

  const resolvedCell = { row, col, fieldName, depth, doc: parsedDoc, isValid, errors: cellErrors, warnings: cellWarnings, children: childCells };
  bejsonNestingCachePut(parentFingerprint, row, col, depth, resolvedCell);
  return resolvedCell;
}

// ===========================================================================
// PUBLIC API
// ===========================================================================

/**
 * Entry point; call AFTER normal 104 validation of the parent. Finds all embedded 104 documents and returns a NestingResult. Nested BEJSON is 104-inside-104 through a cell; it is not 104db and not MFDB.
 */
/**
 * Entry point. Call AFTER normal Core 104 validation passes.
 * @param {object}  doc
 * @param {boolean} [useCache=true]
 * @returns {object}  NestingResult
 */
function bejsonNestingScan(doc, useCache = true) {
  const E = NESTING_ERRORS;
  const result = {
    scannedCells: 0, nestedFound: 0, nestedValid: 0,
    nestedInvalid: 0, maxDepthSeen: 0, schemaErrors: 0,
    cells: [], errors: [], warnings: [],
  };

  if (typeof doc !== "object" || doc === null) {
    result.errors.push(`E${E.E_NESTING_NOT_BEJSON}: doc must be an object`);
    return result;
  }

  const fieldsList = doc["Fields"] ?? [];
  const valuesList = doc["Values"] ?? [];
  if (!Array.isArray(fieldsList) || !Array.isArray(valuesList)) {
    result.errors.push(`E${E.E_NESTING_VALIDATION_FAILED}: Fields/Values malformed`);
    return result;
  }

  const documentFingerprint = _docFingerprint(doc);
  const rootSeenFingerprints = new Set([documentFingerprint]);
  const colSchemas = new Map();

  for (let rowIndex = 0; rowIndex < valuesList.length; rowIndex++) {
    const row = valuesList[rowIndex];
    if (!Array.isArray(row)) continue;
    for (let colIndex = 0; colIndex < row.length; colIndex++) {
      result.scannedCells++;
      const cellValue = row[colIndex];
      if (!_isCandidate(cellValue)) continue;

      const resolvedFieldName = fieldsList[colIndex]?.name ?? `col_${colIndex}`;

      if (useCache) {
        const cachedHit = bejsonNestingCacheGet(documentFingerprint, rowIndex, colIndex, 1);
        if (cachedHit !== null) {
          result.nestedFound++;
          cachedHit.isValid ? result.nestedValid++ : result.nestedInvalid++;
          result.maxDepthSeen = Math.max(result.maxDepthSeen, cachedHit.depth);
          result.schemaErrors += cachedHit.errors.filter(errorMessage => errorMessage.includes(`E${E.E_NESTING_SCHEMA_MISMATCH}`)).length;
          result.cells.push(cachedHit);
          continue;
        }
      }

      const nestedCell = _walkCell(cellValue, rowIndex, colIndex, resolvedFieldName, 1, rootSeenFingerprints, documentFingerprint, doc, colSchemas);
      if (nestedCell === null) continue;

      result.nestedFound++;
      nestedCell.isValid ? result.nestedValid++ : result.nestedInvalid++;
      result.maxDepthSeen = Math.max(result.maxDepthSeen, nestedCell.depth);
      result.schemaErrors += nestedCell.errors.filter(errorMessage => errorMessage.includes(`E${E.E_NESTING_SCHEMA_MISMATCH}`)).length;
      for (const warningMessage of nestedCell.warnings) result.warnings.push(warningMessage);
      result.cells.push(nestedCell);
    }
  }
  return result;
}

/**
 * Applies mutationFn to a nested document and writes the re-serialized document back into the parent cell. The nested schema is append-only.
 */
/**
 * Apply mutationFn to nestedCell.doc, then write back into parentDoc.Values[row][col].
 * Schema field additions are safe — existing rows are null-padded automatically.
 * Field removals and reorders throw.
 * @param {object}   parentDoc
 * @param {object}   nestedCell
 * @param {Function} mutationFn  receives the live nested doc dict
 */
function bejsonNestingMutate(parentDoc, nestedCell, mutationFn) {
  const E = NESTING_ERRORS;
  const { row, col } = nestedCell;
  const parentValues = parentDoc["Values"] ?? [];

  if (row >= parentValues.length || col >= (parentValues[row] ?? []).length)
    throw new Error(`E${E.E_NESTING_INVALID_CELL}: address row=${row} col=${col} out of bounds`);

  const doc = nestedCell.doc;
  const fieldsBefore = (doc["Fields"] ?? []).map(fieldDef => ({ ...fieldDef }));
  const fieldsCountBefore = fieldsBefore.length;

  mutationFn(doc);

  const fieldsAfter = doc["Fields"] ?? [];
  const fieldsCountAfter = fieldsAfter.length;

  if (fieldsCountAfter < fieldsCountBefore)
    throw new Error(`E${E.E_NESTING_SCHEMA_MISMATCH}: mutation removed fields — not permitted`);

  for (let fieldIndex = 0; fieldIndex < fieldsCountBefore; fieldIndex++) {
    if (fieldsBefore[fieldIndex].name !== fieldsAfter[fieldIndex]?.name || fieldsBefore[fieldIndex].type !== fieldsAfter[fieldIndex]?.type)
      throw new Error(
        `E${E.E_NESTING_SCHEMA_MISMATCH}: mutation reordered/retyped field at index ${fieldIndex} — not permitted`
      );
  }

  if (fieldsCountAfter > fieldsCountBefore) {
    const fieldsAddedCount = fieldsCountAfter - fieldsCountBefore;
    for (const valueRow of (doc["Values"] ?? [])) {
      if (Array.isArray(valueRow)) for (let padIndex = 0; padIndex < fieldsAddedCount; padIndex++) valueRow.push(null);
    }
  }

  delete doc["_bejson_field_map"];
  parentDoc["Values"][row][col] = JSON.stringify(doc);
}

/**
 * Field-name -> column map for a NestedCell's embedded document.
 */
/** @param {object} nestedCell @returns {Object.<string,number>} */
function bejsonNestingGetFieldMap(nestedCell) {
  return bejson_core_get_field_map(nestedCell.doc);
}

/**
 * Depth-first flat list of every NestedCell in a NestingResult.
 */
/** @param {object} result @returns {object[]} flat depth-first NestedCell list */
function bejsonNestingFlatten(result) {
  const flattenedCells = [];
  /**
   * Inner helper of flatten: pushes cells and recurses into children.
   */
  function collect(cells) { for (const cellItem of cells) { flattenedCells.push(cellItem); collect(cellItem.children); } }
  collect(result.cells);
  return flattenedCells;
}

/**
 * All NestedCells found in one parent column.
 */
/**
 * Return all top-level NestedCells for a specific column index.
 * @param {object} result @param {number} col @returns {object[]}
 */
function bejsonNestingGetColumn(result, col) {
  return result.cells.filter(cellItem => cellItem.col === col);
}

/**
 * Human-readable summary string of a NestingResult.
 */
/** @param {object} result @returns {string} */
function bejsonNestingSummary(result) {
  const E = NESTING_ERRORS;
  const summaryLines = [
    "BEJSON Core_Nesting Scan Summary",
    `  Cells scanned    : ${result.scannedCells}`,
    `  Nested found     : ${result.nestedFound}`,
    `  Valid nested     : ${result.nestedValid}`,
    `  Invalid nested   : ${result.nestedInvalid}`,
    `  Max depth seen   : ${result.maxDepthSeen}`,
    `  Schema errors    : ${result.schemaErrors}`,
  ];
  if (result.errors.length) { summaryLines.push("  Scan errors:"); result.errors.forEach(errorMessage => summaryLines.push(`    - ${errorMessage}`)); }
  if (result.warnings.length) { summaryLines.push("  Warnings:"); result.warnings.forEach(warningMessage => summaryLines.push(`    ~ ${warningMessage}`)); }
  for (const cellItem of bejsonNestingFlatten(result)) {
    const statusLabel = cellItem.isValid ? "VALID" : "INVALID";
    const indent = "  " + "  ".repeat(cellItem.depth - 1);
    summaryLines.push(`${indent}[${statusLabel}] row=${cellItem.row} col=${cellItem.col} field='${cellItem.fieldName}' depth=${cellItem.depth}`);
    cellItem.errors.forEach(errorMessage => summaryLines.push(`${indent}  ! ${errorMessage}`));
    cellItem.warnings.forEach(warningMessage => summaryLines.push(`${indent}  ~ ${warningMessage}`));
  }
  return summaryLines.join("\n");
}

// ===========================================================================
// DOTTED-PATH QUERIES (merged in from the former lib_bejson_Core_bejson_nesting_query module)
// e.g. player_inventory[*].item_id
// ===========================================================================
const { E_NESTING_QUERY_INVALID_PATH, E_NESTING_QUERY_EMPTY_PATH } = NESTING_ERRORS;

const _SEGMENT_RE = /^([A-Za-z_][A-Za-z0-9_]*)(\[(\*|\d+)\])?$/;

/**
 * Parses a dotted path such as player_inventory[*].item_id into (fieldName, selector) steps.
 */
function _parsePath(path) {
    if (!path || !path.trim()) {
        throw new Error(`E${E_NESTING_QUERY_EMPTY_PATH}: path is empty`);
    }
    return path.trim().split('.').map((rawSegment) => {
        const segmentMatch = _SEGMENT_RE.exec(rawSegment);
        if (!segmentMatch) {
            throw new Error(
                `E${E_NESTING_QUERY_INVALID_PATH}: bad segment '${rawSegment}' in path '${path}'`
            );
        }
        const [, segmentFieldName, , selectorText] = segmentMatch;
        let selector = null;
        if (selectorText === '*') selector = '*';
        else if (selectorText !== undefined) selector = parseInt(selectorText, 10);
        return { name: segmentFieldName, selector };
    });
}

/**
 * Recursive walk of a nested-104 document along parsed path steps, collecting matches.
 */
function _queryWalk(doc, segments, segmentIndex, fullPath, fieldChain, rowChain, colChain, matchValue, results) {
    if (doc === null || typeof doc !== 'object') return;

    const { name: fieldName, selector } = segments[segmentIndex];
    const fieldMap = bejson_core_get_field_map(doc);
    if (!(fieldName in fieldMap)) return; // dead branch — not an error

    const col = fieldMap[fieldName];
    const values = Array.isArray(doc.Values) ? doc.Values : [];
    const isLastSegment = segmentIndex === segments.length - 1;

    const rowIndices =
        selector === null || selector === '*'
            ? values.map((_, indexValue) => indexValue)
            : [selector];

    for (const rowIndex of rowIndices) {
        if (rowIndex < 0 || rowIndex >= values.length) continue;
        const row = values[rowIndex];
        if (!Array.isArray(row) || col >= row.length) continue;
        const cellValue = row[col];

        if (isLastSegment) {
            if (matchValue === undefined || matchValue === null || cellValue === matchValue) {
                results.push({
                    path: fullPath,
                    value: cellValue,
                    fieldChain: [...fieldChain, fieldName],
                    rowChain: [...rowChain, rowIndex],
                    colChain: [...colChain, col],
                });
            }
            continue;
        }

        if (!_isCandidate(cellValue)) continue;
        const nestedDoc = _parseCell(cellValue);
        if (nestedDoc === null) continue;

        _queryWalk(
            nestedDoc, segments, segmentIndex + 1, fullPath,
            [...fieldChain, fieldName], [...rowChain, rowIndex], [...colChain, col],
            matchValue, results
        );
    }
}

/**
 * Finds values in a nested 104 document by dotted path (selectors [*], [n]; optional matchValue filter). Returns QueryMatch objects.
 */
/**
 * Resolve a dotted path through doc and its nested BEJSON 105 cells.
 * @param {object} doc          Root or already-nested BEJSON 105 document.
 * @param {string} path         Dotted path, e.g. "player_inventory[*].item_id".
 * @param {*} [matchValue]      If provided, only cells === this value are
 *                              returned. If omitted, every cell reached by
 *                              the path is returned unfiltered.
 * @returns {Array} QueryMatch objects — empty array if nothing matched.
 * @throws {Error} On malformed path syntax only.
 */
function bejsonNestingQuery(doc, path, matchValue) {
    const parsedSegments = _parsePath(path); // throws on bad grammar
    const matchResults = [];
    _queryWalk(doc, parsedSegments, 0, path, [], [], [], matchValue, matchResults);
    return matchResults;
}

/**
 * Safe-get: first value at a path, or defaultValue.
 */
/**
 * Safe-Get convenience wrapper (Section 9 standard): returns the value of
 * the FIRST match for path, or `defaultValue` if the path resolves to
 * nothing or is malformed. Never throws.
 */
function bejsonNestingGetPath(doc, path, defaultValue = null) {
    let matches;
    try {
        matches = bejsonNestingQuery(doc, path);
    } catch (pathError) {
        return defaultValue;
    }
    return matches.length ? matches[0].value : defaultValue;
}

/**
 * Human-readable summary of query results.
 */
/** Human-readable summary of a query() result list. */
function bejsonNestingQuerySummary(matches) {
    if (!matches || matches.length === 0) {
        return 'BEJSON Core_Nesting Query Summary\n  0 matches';
    }
    const summaryLines = [`BEJSON Core_Nesting Query Summary — ${matches.length} match(es)`];
    for (const queryMatch of matches) {
        const chainText = queryMatch.fieldChain
            .map((chainFieldName, chainIndex) => `${chainFieldName}[row=${queryMatch.rowChain[chainIndex]},col=${queryMatch.colChain[chainIndex]}]`)
            .join(' -> ');
        summaryLines.push(`  ${chainText} = ${JSON.stringify(queryMatch.value)}`);
    }
    return summaryLines.join('\n');
}

// ===========================================================================
// EXPORTS
// ===========================================================================

// ===========================================================================
// LEGACY 104db (DEPRECATED) CORE CRUD ENGINE
// ===========================================================================
class LegacyCoreError extends Error {
  constructor(message, code = (_CORE_ERRORS.E_CORE_INVALID_OPERATION || 21)) {
    super(`[${code}] ${message}`);
    this.name = 'LegacyCoreError';
    this.code = code;
  }
}

function legacy_104db_deprecation_notice() {
  return _LEGACY_VAL.LEGACY_104DB_DEPRECATION_NOTICE;
}

function legacy_104db_create(recordsTypes, fields, creator = 'Elton Boehnen') {
  if (!Array.isArray(recordsTypes) || recordsTypes.length < 1) {
    throw new LegacyCoreError('104db requires a non-empty Records_Type array.', _CORE_ERRORS.E_INVALID_RECORDS_TYPE || 6);
  }
  const normFields = [];
  const hasDiscriminator = Array.isArray(fields) && fields.length > 0 && fields[0].name === 'Record_Type_Parent';
  if (!hasDiscriminator) {
    normFields.push({ name: 'Record_Type_Parent', type: 'string' });
  }
  for (const f of (fields || [])) {
    normFields.push({ name: f.name, type: f.type });
  }
  const doc = {
    Format: 'BEJSON',
    Format_Version: '104db',
    Format_Creator: creator,
    Records_Type: [...recordsTypes],
    Fields: normFields,
    Values: [],
  };
  const res = _LEGACY_VAL.validate_104db(doc, { persisted: false });
  if (!res.valid) {
    throw new LegacyCoreError(res.errors[0].message, res.errors[0].code);
  }
  return doc;
}

function legacy_104db_get_field_map(doc) {
  const map = {};
  (doc.Fields || []).forEach((f, idx) => { map[f.name] = idx; });
  return map;
}

function legacy_104db_add_record(doc, recordType, recordObj) {
  if (!doc || doc.Format_Version !== '104db') {
    throw new LegacyCoreError('Document is not a 104db document.', _CORE_ERRORS.E_INVALID_VERSION || 5);
  }
  if (!Array.isArray(doc.Records_Type) || !doc.Records_Type.includes(recordType)) {
    throw new LegacyCoreError(`Unknown Record_Type_Parent '${recordType}' in 104db.`, _CORE_ERRORS.E_INVALID_RECORDS_TYPE || 6);
  }
  const row = doc.Fields.map((f, idx) => {
    if (idx === 0) return recordType;
    return Object.prototype.hasOwnProperty.call(recordObj || {}, f.name) ? recordObj[f.name] : null;
  });
  doc.Values.push(row);
  const res = _LEGACY_VAL.validate_104db(doc, { persisted: false });
  if (!res.valid) {
    doc.Values.pop();
    throw new LegacyCoreError(res.errors[0].message, res.errors[0].code);
  }
  return doc.Values.length - 1;
}

function legacy_104db_get_records(doc, recordType = null) {
  const out = [];
  for (let i = 0; i < (doc.Values || []).length; i++) {
    const row = doc.Values[i];
    if (recordType !== null && row[0] !== recordType) continue;
    const obj = { _row_index: i };
    doc.Fields.forEach((f, c) => { obj[f.name] = row[c]; });
    out.push(obj);
  }
  return out;
}

function legacy_104db_update_record(doc, rowIndex, updates) {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= doc.Values.length) {
    throw new LegacyCoreError(`Row index out of bounds: ${rowIndex}`, _CORE_ERRORS.E_CORE_INDEX_OUT_OF_BOUNDS || 22);
  }
  const fmap = legacy_104db_get_field_map(doc);
  const backup = [...doc.Values[rowIndex]];
  for (const [k, v] of Object.entries(updates || {})) {
    if (!(k in fmap)) {
      doc.Values[rowIndex] = backup;
      throw new LegacyCoreError(`Unknown 104db field: ${k}`, _CORE_ERRORS.E_CORE_FIELD_NOT_FOUND || 23);
    }
    doc.Values[rowIndex][fmap[k]] = v;
  }
  const res = _LEGACY_VAL.validate_104db(doc, { persisted: false });
  if (!res.valid) {
    doc.Values[rowIndex] = backup;
    throw new LegacyCoreError(res.errors[0].message, res.errors[0].code);
  }
  return doc.Values[rowIndex];
}

function legacy_104db_delete_record(doc, rowIndex) {
  if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= doc.Values.length) {
    throw new LegacyCoreError(`Row index out of bounds: ${rowIndex}`, _CORE_ERRORS.E_CORE_INDEX_OUT_OF_BOUNDS || 22);
  }
  return doc.Values.splice(rowIndex, 1)[0];
}

function legacy_104db_load_file(filePath) {
  const fs = require('fs');
  const raw = fs.readFileSync(filePath, 'utf8');
  const doc = JSON.parse(raw);
  const res = _LEGACY_VAL.validate_104db(doc, { persisted: true });
  if (!res.valid) {
    throw new LegacyCoreError(res.errors[0].message, res.errors[0].code);
  }
  return doc;
}

function legacy_104db_save_file(doc, filePath) {
  const fs = require('fs');
  const path = require('path');
  const crypto = require('crypto');
  const clean = {};
  for (const [k, v] of Object.entries(doc)) {
    if (k === '_bejson_field_map' || k === '_bejson_field_map_fp') continue;
    clean[k] = v;
  }
  const res = _LEGACY_VAL.validate_104db(clean, { persisted: true });
  if (!res.valid) {
    throw new LegacyCoreError(res.errors[0].message, res.errors[0].code);
  }
  const target = path.resolve(filePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${crypto.randomBytes(8).toString('hex')}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(clean, null, 2) + '\n', 'utf8');
  fs.renameSync(tmp, target);
}

// ===========================================================================
// EXPORTS
// ===========================================================================
const LegacyCoreExports = {
  // Moved Nested_Core exports
  VERSION, NESTING_ERRORS, NESTING_MAX_DEPTH,
  bejsonNestingScan, bejsonNestingMutate,
  bejsonNestingCacheGet, bejsonNestingCachePut,
  bejsonNestingCacheClear, bejsonNestingCacheStats, bejsonNestingCacheLookupCol,
  bejsonNestingGetFieldMap, bejsonNestingFlatten,
  bejsonNestingGetColumn, bejsonNestingSummary,
  bejsonNestingQuery, bejsonNestingGetPath, bejsonNestingQuerySummary,
  E_NESTING_QUERY_INVALID_PATH, E_NESTING_QUERY_EMPTY_PATH,
  // Legacy 104db DEPRECATED CRUD exports
  LEGACY_104DB_DEPRECATION_NOTICE: _LEGACY_VAL.LEGACY_104DB_DEPRECATION_NOTICE,
  LegacyCoreError,
  legacy_104db_deprecation_notice,
  legacy_104db_create,
  legacy_104db_get_field_map,
  legacy_104db_add_record,
  legacy_104db_get_records,
  legacy_104db_update_record,
  legacy_104db_delete_record,
  legacy_104db_load_file,
  legacy_104db_save_file,
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = LegacyCoreExports;
} else if (typeof window !== 'undefined') {
  window.BejsonLegacyCore = LegacyCoreExports;
}
