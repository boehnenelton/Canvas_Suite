// @bejson:mod id=bejson_errors
/**
 * Library:        lib_bejson_Core_bejson_errors.js
 * Family:         Core
 * Description:    Unified error registry for BEJSON ecosystem.
 * Version:        2.4.0
 * Date:           2026-07-18
 * Author:         Elton Boehnen
 * Contact:        boehnenelton2024@gmail.com | boehnenelton2024.pages.dev | github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  8a0e2248-cdd6-490f-8381-e51d9b370535
 * Release_Version: 320
 *
 * Changelog:
 *   2.4.0 - 2026-10-03: Added 105-series codes mirroring PY/SH registries:
 *           FK/cascade referential integrity (43-47) and field/record
 *           identity guards (80-85). FK_UNRESOLVED (39) reused, not duplicated.
 *   2.3.0 - Removed Core_Nesting range (130-159) — that family now owns
 *           its codes in lib_bejson_CoreNesting_bejson_errors.js. Removed
 *           the Cognition range (270-275): verified zero references
 *           anywhere in Lib_JS (no Lib_JS/Cognition family exists) and
 *           dropped as dead code per the dead-code cleanup policy, rather
 *           than moved, since there is nowhere in JS to move it to.
 *           MFDB codes (30-49, 50-72) remain here: MFDB is implemented
 *           as part of the Core family, not a separate family directory.
 */

const BEJSON_ERRORS = {
    // BEJSON Core/Validator (1-29)
    E_INVALID_JSON: 1,
    E_MISSING_MANDATORY_KEY: 2,
    E_INVALID_FORMAT: 3,
    E_INVALID_VERSION: 4,
    E_INVALID_RECORDS_TYPE: 5,
    E_INVALID_FIELDS: 6,
    E_INVALID_VALUES: 7,
    E_TYPE_MISMATCH: 8,
    E_RECORD_LENGTH_MISMATCH: 9,
    E_RESERVED_KEY_COLLISION: 10,
    E_INVALID_RECORD_TYPE_PARENT: 11,
    E_NULL_VIOLATION: 12,
    E_FILE_NOT_FOUND: 13,
    E_PERMISSION_DENIED: 14,
    E_ATOMIC_WRITE_FAILED: 15,
    E_INVALID_FORMAT_CREATOR: 16,

    // Core Extended (17-19) — merged from engine dump, verified unallocated in canonical registry
    E_CORE_PARSE_ERROR: 17,
    E_CORE_SERIALIZATION_ERROR: 18,
    E_CORE_NULL_DOCUMENT: 19,
    
    E_CORE_INVALID_VERSION: 20,
    E_CORE_INVALID_OPERATION: 21,
    E_CORE_INDEX_OUT_OF_BOUNDS: 22,
    E_CORE_FIELD_NOT_FOUND: 23,
    E_CORE_TYPE_CONVERSION_FAILED: 24,
    E_CORE_BACKUP_FAILED: 25,
    E_CORE_WRITE_FAILED: 26,
    E_CORE_QUERY_FAILED: 27,
    E_CORE_ENCRYPTION_FAILED: 28,
    E_CORE_DECRYPTION_FAILED: 29,

    // MFDB Core/Validator (30-49)
    E_MFDB_NOT_MANIFEST: 30,
    E_MFDB_NOT_ENTITY_FILE: 31,
    E_MFDB_MANIFEST_RECORDS_TYPE: 32,
    E_MFDB_ENTITY_NOT_FOUND: 33,
    E_MFDB_ENTITY_NAME_MISMATCH: 34,
    E_MFDB_DUPLICATE_ENTRY: 35,
    E_MFDB_NO_PARENT_HIERARCHY: 36,
    E_MFDB_MANIFEST_NOT_FOUND: 37,
    E_MFDB_BIDIRECTIONAL_FAIL: 38,
    E_MFDB_FK_UNRESOLVED: 39,
    E_MFDB_MISSING_REQUIRED_FIELD: 40,
    E_MFDB_NULL_REQUIRED: 41,
    E_MFDB_INVALID_ARCHIVE: 42,
    // 105-series FK / cascade referential integrity (Phase 6)
    E_MFDB_FK_TARGET_ENTITY_UNKNOWN: 43,
    E_MFDB_FK_RESTRICT_VIOLATION: 44,
    E_MFDB_FK_CASCADE_CYCLE: 45,
    E_MFDB_FK_ENTITY_STILL_REFERENCED: 46,
    E_MFDB_FK_INVALID_ON_DELETE: 47,
    
    E_MFDB_CORE_MANIFEST_NOT_FOUND: 50,
    E_MFDB_CORE_ENTITY_NOT_FOUND: 51,
    E_MFDB_CORE_WRITE_FAILED: 52,
    E_MFDB_CORE_LOCK_FAILED: 53,
    E_MFDB_CORE_INVALID_OPERATION: 54,
    E_MFDB_CORE_INDEX_OUT_OF_BOUNDS: 55,
    E_MFDB_CORE_JOIN_FAILED: 56,
    E_MFDB_CORE_DUPLICATE_ENTITY_NAME: 57,
    E_MFDB_CORE_RECORD_COUNT_SYNC_FAILED: 58,
    E_MFDB_CORE_NULL_MANIFEST: 59,
    E_MFDB_CORE_ENTITY_NOT_IN_MANIFEST: 60,
    E_MFDB_CORE_ARCHIVE_ERROR: 70,
    E_MFDB_CORE_MOUNT_CONFLICT: 71,
    E_MFDB_CORE_CREATE_FAILED: 72,

    // 105-series field / record identity guards
    E_FIELD_INTEGRITY_MISMATCH: 80,
    E_FORMAT_UNSUPPORTED: 81,
    E_RECORD_NOT_FOUND: 82,
    E_UPGRADE_VALIDATION_FAILED: 83,
    E_DUPLICATE_FIELD_NAME: 84,
    E_DUPLICATE_FIELD_UUID: 85,
    // SF (105SF / 105SF) & legacy DB isolation (86-89)
    E_SF_ENTITY_KEY_MISMATCH: 86,
    E_SF_INVALID_ENTITY_NAME: 87,
    E_SF_DUPLICATE_RECORD_UUID: 88,
    E_SF_DEPRECATED_DB_REDIRECT: 89,

    // Core nesting (130-159)
    E_NESTING_INVALID_CELL:               130,
    E_NESTING_NOT_BEJSON:                 131,
    E_NESTING_DEPTH_EXCEEDED:             132,
    E_NESTING_CACHE_MISS:                 133,
    E_NESTING_SCHEMA_MISMATCH:            134,
    E_NESTING_CIRCULAR_REF:               135,
    E_NESTING_VALIDATION_FAILED:          136,
    E_NESTING_FIELD_MAP_FAILED:           137,
    E_NESTING_QUERY_INVALID_PATH:         138,
    E_NESTING_QUERY_EMPTY_PATH:           139,

    // Cognition (270-275) removed v2.3.0 — dead code, no Lib_JS/Cognition family exists
    // Core_Nesting codes moved to lib_bejson_CoreNesting_bejson_errors.js (v2.3.0)
};

if (typeof module !== 'undefined' && module.exports) {
    module.exports = BEJSON_ERRORS;
}
if (typeof window !== 'undefined') {
    window.BEJSON_ERRORS = BEJSON_ERRORS;
}
