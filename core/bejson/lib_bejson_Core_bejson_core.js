// @bejson:mod id=bejson_core deps=bejson_errors,bejson_validator
/**
 * Library:        lib_bejson_Core_bejson_core.js
 * Family:         Core
 * Description:    Low-level primitive operations for BEJSON document manipulation.
 * BEJSON:         BEJSON stands for BOEHNEN ELTON JSON. Authoritative definition;
 *                 do not restate or reinterpret this acronym elsewhere.
 *                 (Pronounced Bee-Jay-Son / Bay-nin Elton JSON)
 * MFDB:           MFDB stands for Multi File Database. Authoritative definition;
 *                 do not restate or reinterpret this acronym elsewhere.
 * Version:        3.6.0
 * Date:           2026-10-27
 * Author:         Elton Boehnen
 * Contact:        boehnenelton2024@gmail.com | boehnenelton2024.pages.dev | github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  fbdec215-6b17-41bb-a3ba-b11fe180cb40
 * Release_Version: 320
 *
 * CHANGE (2026-10-06): Consolidation re-merge -- the V6-PKG101 silent-catch
 * logging fix (_bejson_hide field-map cache attach) had been reverted/lost
 * on the forward V10-PKG102 branch; re-applied here on top of the current
 * Object.defineProperty-based implementation, no behavior change.
 *
 * CHANGE (2026-10-03) 2.1.0: SELF-MAINTAINING FIELD MAP, parity with Python
 * core 3.4.0/3.5.0. get_field_map/get_field_index validate against the live
 * field layout on every read (no more stale map after Fields edits), 105-series
 * maps return ROW positions and are warmed on parse/load, cache keys are
 * non-enumerable so JSON.stringify never leaks them. New: get_field_cache(),
 * warm(). 104 load stays untouched (lazy).
 *
 * CHANGE (2026-08-08): LIB-C5 -- _keyCache was a single slot, thrashing
 * on any multi-entity session touching more than one password/salt
 * pair. Now a small fixed-size (4) LRU. Not a security fix -- worst
 * case before was just a repeated PBKDF2 derivation, never wrong
 * encryption -- purely a performance fix.
 */

'use strict';

const BEJSON_ERRORS = (typeof require !== 'undefined') 
  ? require('./lib_bejson_Core_bejson_errors.js') 
  : (window.BEJSON_ERRORS || {});

 const {
     E_CORE_INVALID_VERSION,
     E_CORE_INVALID_OPERATION,
     E_CORE_INDEX_OUT_OF_BOUNDS,
     E_CORE_FIELD_NOT_FOUND,
     E_CORE_TYPE_CONVERSION_FAILED,
     E_CORE_BACKUP_FAILED,
     E_CORE_WRITE_FAILED,
     E_CORE_QUERY_FAILED,
     E_CORE_ENCRYPTION_FAILED,
     E_CORE_DECRYPTION_FAILED
 } = BEJSON_ERRORS;

// Universal library release line (Policy 2026-08-14). Only this file --
// the Core BEJSON file -- defines RELEASE_VERSION as a real code variable;
// all other library files declare it in the header comment only.
const RELEASE_VERSION = 320;

 // --- Environment Detection ---
let crypto = (typeof window !== 'undefined' && window.crypto) ? window.crypto : null;
if (!crypto && typeof require !== 'undefined') {
    try {
        crypto = require('crypto').webcrypto;
    } catch (e) {
        // Fallback for older Node.js or other environments
    }
}

class BEJSONCoreError extends Error {
    constructor(message, code) {
        super(message);
        this.code = code;
        this.name = "BEJSONCoreError";
    }
}

class BEJSONEngine {
    constructor() {
        this.systems = new Map();
        this.state = 'BOOT';
    }
    registerSystem(name, system) { this.systems.set(name, system); }
    getSystem(name) { return this.systems.get(name); }
    loop(dt) {
        this.systems.forEach(s => {
            if (s.step) s.step(dt);
            if (s.update) s.update(dt);
        });
    }
}

// --- Internal Key Cache for current session/document operation ---
// LIB-C5 fix (2026-08-08): was a single slot, same rationale as the TS
// sibling -- small fixed-size LRU (4 slots) instead.
// MED-4 audit fix (2026-08-15): 4 slots was too small for sessions
// switching between more than 4 password/salt combos (thrashing, re-deriving
// PBKDF2 100k-iteration keys unnecessarily). Bumped to 12.
const _KEY_CACHE_MAX_SLOTS = 12;
const _keyCache = [];

// SECURITY (adversarial review, finding 5): the cache must never retain the
// plaintext password. Entries are looked up by an HMAC-SHA-256 fingerprint of
// (salt, password) computed under a random per-process, NON-extractable key,
// so a heap dump yields neither the password nor an offline-crackable hash.
let _cacheMacKeyPromise = null;
function _getCacheMacKey() {
    if (!_cacheMacKeyPromise) {
        _cacheMacKeyPromise = crypto.subtle.generateKey({ name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    }
    return _cacheMacKeyPromise;
}
async function _cacheFingerprint(password, saltB64) {
    const macKey = await _getCacheMacKey();
    const data = new TextEncoder().encode(saltB64 + "\u0000" + password);
    const sig = await crypto.subtle.sign("HMAC", macKey, data);
    return CryptoUtils.ab2base64(sig);
}
/** Drop every cached derived key (call when a session/document is closed). */
function clearKeyCache() { _keyCache.length = 0; }

async function _getOrDeriveKey(password, salt, providedKey = null) {
    if (providedKey) return providedKey;
    const saltB64 = CryptoUtils.ab2base64(salt);
    const fp = await _cacheFingerprint(password, saltB64);
    const hitIdx = _keyCache.findIndex((e) => e.fp === fp);
    if (hitIdx !== -1) {
        const [hit] = _keyCache.splice(hitIdx, 1);
        _keyCache.push(hit); // move to most-recently-used end
        return hit.key;
    }
    const key = await CryptoUtils.deriveKey(password, salt);
    if (_keyCache.length >= _KEY_CACHE_MAX_SLOTS) {
        _keyCache.shift(); // evict least-recently-used
    }
    _keyCache.push({ fp, key });
    return key;
}

const CryptoUtils = {
    async deriveKey(password, salt) {
        const enc = new TextEncoder();
        const keyMaterial = await crypto.subtle.importKey("raw", enc.encode(password), { name: "PBKDF2" }, false, ["deriveKey"]);
        return await crypto.subtle.deriveKey(
            { name: "PBKDF2", salt: salt, iterations: 100000, hash: "SHA-256" },
            keyMaterial,
            { name: "AES-GCM", length: 256 },
            false,
            ["encrypt", "decrypt"]
        );
    },

    ab2base64(buf) { const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]); return btoa(s); },
    base642ab(base64) { const b = atob(base64); return new Uint8Array(b.length).map((_, i) => b.charCodeAt(i)); },

    async encryptRecord(doc, recordIndex, password, providedSalt = null, providedKey = null) {
        if (recordIndex < 0 || recordIndex >= doc.Values.length) throw new BEJSONCoreError("Index out of bounds", E_CORE_INDEX_OUT_OF_BOUNDS);
        
        const record = doc.Values[recordIndex];
        // REUSE salt if provided, otherwise generate. Reusing salt allows key caching.
        const salt = providedSalt || crypto.getRandomValues(new Uint8Array(16));
        const key = await _getOrDeriveKey(password, salt, providedKey);
        const saltB64 = this.ab2base64(salt);
        
        const newRecord = [...record];
        for (let i = 0; i < newRecord.length; i++) {
            const field = doc.Fields[i];
            if (field.name === "Record_Type_Parent" || field.name === "is_encrypted") continue;
            
            const val = newRecord[i];
            if (val === null) continue;
            if (typeof val === "object" && val._enc === "AES-GCM") continue;

            const dataEnc = new TextEncoder().encode(JSON.stringify(val));
            const iv = crypto.getRandomValues(new Uint8Array(12));
            const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv }, key, dataEnc);
            
            const ivB64 = this.ab2base64(iv);
            const ctB64 = this.ab2base64(ciphertext);
            
            newRecord[i] = {
                _enc: "AES-GCM",
                salt: saltB64,
                iv: ivB64,
                ct: ctB64
            };
        }

        const ieIdx = bejson_core_get_field_index(doc, "is_encrypted");
        if (ieIdx !== -1) newRecord[ieIdx] = true;

        doc.Values[recordIndex] = newRecord;
        return doc;
    },

    async decryptRecord(doc, recordIndex, password) {
        if (recordIndex < 0 || recordIndex >= doc.Values.length) throw new BEJSONCoreError("Index out of bounds", E_CORE_INDEX_OUT_OF_BOUNDS);
        
        const record = doc.Values[recordIndex];
        const newRecord = [...record];
        
        for (let i = 0; i < newRecord.length; i++) {
            const val = newRecord[i];
            
            // Handle both legacy string format and new object format for transition
            let saltB64, ivB64, ctB64;
            
            if (typeof val === "string" && val.startsWith("ENC:AES-GCM:")) {
                const parts = val.split(":");
                if (parts.length === 5) {
                    saltB64 = parts[2];
                    ivB64 = parts[3];
                    ctB64 = parts[4];
                }
            } else if (val && typeof val === "object" && val._enc === "AES-GCM") {
                saltB64 = val.salt;
                ivB64 = val.iv;
                ctB64 = val.ct;
            }
            
            if (!saltB64 || !ivB64 || !ctB64) continue;
            
            try {
                const salt = this.base642ab(saltB64);
                const iv = this.base642ab(ivB64);
                const ct = this.base642ab(ctB64);
                const key = await _getOrDeriveKey(password, salt);
                
                const decrypted = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv }, key, ct);
                newRecord[i] = JSON.parse(new TextDecoder().decode(decrypted));
            } catch (e) {
                throw new BEJSONCoreError("Decryption failed at field " + i + ": " + e.message, E_CORE_DECRYPTION_FAILED);
            }
        }

        const ieIdx = bejson_core_get_field_index(doc, "is_encrypted");
        if (ieIdx !== -1) {
            newRecord[ieIdx] = newRecord.some((v, idx) => {
                if (doc.Fields[idx].name === "is_encrypted") return false;
                return (typeof v === "string" && v.startsWith("ENC:AES-GCM:")) || (v && v._enc === "AES-GCM");
            });
        }

        doc.Values[recordIndex] = newRecord;
        return doc;
    }
};

// Stubs for parser compatibility (Audit 2 Finding)
function bejson_core_is_valid(doc) { return !!(doc && doc.Format === "BEJSON"); }
function bejson_core_get_version(doc) { return doc ? (doc.Format_Version || doc.Version) : null; }
function bejson_core_get_stats(doc) {
    if (!doc || !doc.Values) return { records: 0, fields: 0 };
    return { records: doc.Values.length, fields: doc.Fields ? doc.Fields.length : 0 };
}

// ---------------------------------------------------------------------------
// FIELD MAP CACHE -- SELF-MAINTAINING (v2.1.0, mirrors Python core 3.4.0/3.5.0)
//
// Callers never build or refresh a field map. Every lookup validates the
// cache against the document's live field layout (cheap version+name+uuid
// fingerprint) and rebuilds it if it is missing, wrong-shaped or stale, so
// add-field, rename, reorder or an out-of-band Fields edit can never leave a
// stale index behind. 105-series documents are also warmed the moment they
// are parsed/loaded. Cache keys live on the doc as NON-ENUMERABLE properties,
// so a bare JSON.stringify(doc) can never leak them into a file.
// ---------------------------------------------------------------------------
const _FIELD_MAP_CACHE = new Map();           // shared 104-series name->index maps
const _105_SERIES = ["105", "105a"];

function _bejson_hide(doc, key, value) {
    try {
        Object.defineProperty(doc, key, { value, enumerable: false, writable: true, configurable: true });
    } catch (e) {
        /* frozen / sealed doc: lookups still work, just uncached */
        console.debug(`[Core] Could not attach field-map cache to document (frozen/sealed or not extensible): ${e.message}`);
    }
}

/**
 * Absolute Values-row column for Fields[fieldIdx].
 * 105/105a: row = [record_uuid, ...Fields] -> fieldIdx + 1.
 * 105db: row = [Record_Type_Parent, record_uuid, ...Fields[1:]]. Fields[0] IS
 * Record_Type_Parent (column 0); only Fields[1:] shift by the single inserted
 * record_uuid column: Fields[0] -> 0, Fields[i>=1] -> i + 1.
 * (A flat "+2" for 105db mis-addresses every data field by one column.)
 */
function bejson_core_abs_col(doc, fieldIdx) {
    const v = doc && doc.Format_Version;
    return _105_SERIES.includes(v) ? fieldIdx + 1 : fieldIdx;
}
function _bejson_abs_col(doc, fieldIdx) {
    const v = doc.Format_Version;
    
    return _105_SERIES.includes(v) ? fieldIdx + 1 : fieldIdx;
}

function _bejson_fields_fingerprint(doc) {
    const fields = doc.Fields || [];
    const n = fields.length;
    const ver = String(doc.Format_Version || "");
    if (n === 0) return ver + "\u00010";
    const f0 = fields[0], fm = fields[n >> 1], fl = fields[n - 1];
    return (
        ver + "\u0001" + n + "\u0001" +
        f0.name + "\u0000" + (f0.field_uuid || "") + "\u0001" +
        fm.name + "\u0000" + (fm.field_uuid || "") + "\u0001" +
        fl.name + "\u0000" + (fl.field_uuid || "")
    );
}

function _bejson_build_field_cache(doc) {
    const by_name = {}, by_uuid = {}, by_name_row = {};
    (doc.Fields || []).forEach((f, i) => {
        by_name[f.name] = i;
        by_name_row[f.name] = _bejson_abs_col(doc, i);
        if (f.field_uuid !== undefined) by_uuid[f.field_uuid] = i;
    });
    return { by_name, by_uuid, by_name_row, fingerprint: _bejson_fields_fingerprint(doc) };
}

/**
 * 105-shaped field map cache {by_name, by_uuid, by_name_row, fingerprint}.
 * Self-maintaining: built on first touch, rebuilt whenever Fields change.
 */
function bejson_core_get_field_cache(doc) {
    if (!doc || !Array.isArray(doc.Fields)) return null;
    const cached = doc._bejson_field_map;
    if (!cached || !cached.by_name || cached.fingerprint !== _bejson_fields_fingerprint(doc)) {
        const built = _bejson_build_field_cache(doc);
        _bejson_hide(doc, "_bejson_field_map", built);
        return built;
    }
    return cached;
}

/**
 * Returns name -> index. 105-series: name -> ROW position (record_uuid /
 * discriminator offset already applied) so row[map[name]] is correct on
 * every Format_Version. 104-series: plain Fields index, validated against
 * the live layout on every read.
 */
const _BEJSON_OWNED_MAPS = new WeakMap();
function _bejson_core_field_map_is_fresh(cached, fields) {
    if (!cached || typeof cached !== "object" || !Array.isArray(fields)) return false;
    const count = fields.length;
    if (_BEJSON_OWNED_MAPS.get(cached) !== count) return false;
    if (count === 0) return true;
    const last = count - 1, mid = count >> 1;
    return cached[fields[0].name] === 0 && cached[fields[last].name] === last && cached[fields[mid].name] === mid;
}

function bejson_core_get_field_map(doc) {
    if (!doc || !Array.isArray(doc.Fields)) return {};
    if (_105_SERIES.includes(doc.Format_Version)) {
        return bejson_core_get_field_cache(doc).by_name_row;
    }
    if (!doc.Fields.length) return {};

    if (_bejson_core_field_map_is_fresh(doc._bejson_field_map, doc.Fields)) {
        return doc._bejson_field_map;
    }

    const fieldMap = {};
    for (let i = 0; i < doc.Fields.length; i++) {
        fieldMap[doc.Fields[i].name] = i;
    }
    _BEJSON_OWNED_MAPS.set(fieldMap, Object.keys(fieldMap).length);
    _bejson_hide(doc, "_bejson_field_map", fieldMap);
    return fieldMap;
}

/**
 * Returns the positional index of a field name using the cache.
 * Returns -1 on miss (consistent with JS/PY; TS core throws -- see audit FM4).
 */
function bejson_core_get_field_index_or_throw(doc, fieldName) {
    const idx = bejson_core_get_field_index(doc, fieldName);
    if (idx === -1) {
        throw new BEJSONCoreError(`Field not found: ${fieldName}`, BEJSON_ERRORS.E_CORE_FIELD_NOT_FOUND !== undefined ? BEJSON_ERRORS.E_CORE_FIELD_NOT_FOUND : 23);
    }
    return idx;
}

function bejson_core_get_field_index(doc, fieldName) {
    const fieldMap = bejson_core_get_field_map(doc);
    const idx = Object.prototype.hasOwnProperty.call(fieldMap, fieldName) ? fieldMap[fieldName] : undefined;
    return (idx !== undefined) ? idx : -1;
}

/**
 * Warms a freshly parsed/loaded document: 105-series docs get their cache
 * built immediately; 104-series docs are returned untouched (lazy, per the
 * standing contract). Returns the same doc so it chains: warm(JSON.parse(t)).
 */
function bejson_core_warm(doc) {
    if (doc && _105_SERIES.includes(doc.Format_Version) && Array.isArray(doc.Fields)) {
        bejson_core_get_field_cache(doc);
    }
    return doc;
}

/**
 * Clears the shared 104-series map table. NOT required for correctness any
 * more (every lookup self-validates); kept for API parity and memory control.
 */
function bejson_core_clear_field_map_cache() {
    _FIELD_MAP_CACHE.clear();
}

/**
 * Serializes a BEJSON document to a string, stripping internal metadata keys
 * (those starting with '_') to prevent leakage into persisted files.
 * @param {Object} doc - The BEJSON document to serialize.
 * @param {number} indent - Indentation spaces.
 * @returns {string} The JSON string.
 */
function bejson_core_serialize(doc, indent = 2) {
    if (!doc) return "";
    const cleanDoc = {};
    Object.keys(doc).forEach(key => {
        if (!key.startsWith("_")) cleanDoc[key] = doc[key];
    });
    return JSON.stringify(cleanDoc, null, indent);
}


// ---------------------------------------------------------------------------
// 105-SERIES UUID-ADDRESSED CRUD (Phase 6 prerequisite, JS port of PY core)
// Added 2026-10-03. Mirrors PY bejson_core_find_row_by_uuid / resolve_field_index
// / write_cell / add_record_105 / delete_record exactly: same offsets (105 -> 1,
// 105db -> Fields[0] at col 0, Fields[i>=1] at i+1), same error codes (80-82), same "never address by row offset"
// contract. 104-series documents raise E_FORMAT_UNSUPPORTED (81).
// ---------------------------------------------------------------------------
const _E_FIELD_INTEGRITY_MISMATCH = (BEJSON_ERRORS.E_FIELD_INTEGRITY_MISMATCH !== undefined) ? BEJSON_ERRORS.E_FIELD_INTEGRITY_MISMATCH : 80;
const _E_FORMAT_UNSUPPORTED       = (BEJSON_ERRORS.E_FORMAT_UNSUPPORTED !== undefined) ? BEJSON_ERRORS.E_FORMAT_UNSUPPORTED : 81;
const _E_RECORD_NOT_FOUND         = (BEJSON_ERRORS.E_RECORD_NOT_FOUND !== undefined) ? BEJSON_ERRORS.E_RECORD_NOT_FOUND : 82;

function _bejson_new_uuid() {
    if (crypto && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    const b = new Uint8Array(16);
    if (crypto && typeof crypto.getRandomValues === 'function') crypto.getRandomValues(b);
    else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
    b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
    const h = Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}

function _bejson_require_105(doc, fn) {
    if (!doc || !_105_SERIES.includes(doc.Format_Version)) {
        throw new BEJSONCoreError(
            `E_FORMAT_UNSUPPORTED: ${fn} requires a 105-series document, got ${JSON.stringify(doc && doc.Format_Version)}.`,
            _E_FORMAT_UNSUPPORTED);
    }
}

function _bejson_get_uuid_row_index(doc) {
    const vals = doc.Values || [];
    const existing = doc._bejson_uuid_index;
    if (existing && existing.len === vals.length && existing.map instanceof Map) {
        return existing.map;
    }
    const map = new Map();
    for (let i = 0; i < vals.length; i++) {
        if (vals[i] && vals[i].length > 0) map.set(vals[i][0], i);
    }
    _bejson_hide(doc, "_bejson_uuid_index", { len: vals.length, map });
    return map;
}

/** Row index of record_uuid, or null (O(1) via lazy hidden Map index). */
function bejson_core_find_row_by_uuid(doc, recordUuid) {
    const vals = doc.Values || [];
    const map = _bejson_get_uuid_row_index(doc);
    let pos = map.get(recordUuid);
    if (pos !== undefined && pos < vals.length && vals[pos] && vals[pos][0] === recordUuid) {
        return pos;
    }
    // Fallback rebuild if Values was mutated directly outside Core helpers
    _bejson_hide(doc, "_bejson_uuid_index", null);
    pos = _bejson_get_uuid_row_index(doc).get(recordUuid);
    if (pos !== undefined && pos < vals.length && vals[pos] && vals[pos][0] === recordUuid) {
        return pos;
    }
    return null;
}

/**
 * Absolute row column for a field. target: name string, field_uuid string, or
 * {name, field_uuid} (both must agree).
 */
function bejson_core_resolve_field_index(doc, target) {
    _bejson_require_105(doc, "resolve_field_index");
    const fm = bejson_core_get_field_cache(doc);
    const has = (o, k) => k !== undefined && k !== null && Object.prototype.hasOwnProperty.call(o, k);
    if (target && typeof target === 'object') {
        const byName = has(fm.by_name, target.name) ? fm.by_name[target.name] : undefined;
        const byUuid = has(fm.by_uuid, target.field_uuid) ? fm.by_uuid[target.field_uuid] : undefined;
        if (byName === undefined || byUuid === undefined || byName !== byUuid) {
            throw new BEJSONCoreError(
                `E_FIELD_INTEGRITY_MISMATCH: name=${JSON.stringify(target.name)} resolves to ${byName}, field_uuid=${JSON.stringify(target.field_uuid)} resolves to ${byUuid}`,
                _E_FIELD_INTEGRITY_MISMATCH);
        }
        return _bejson_abs_col(doc, byName);
    }
    if (has(fm.by_uuid, target)) return _bejson_abs_col(doc, fm.by_uuid[target]);
    if (has(fm.by_name, target)) return _bejson_abs_col(doc, fm.by_name[target]);
    throw new BEJSONCoreError(`E_FIELD_INTEGRITY_MISMATCH: unresolvable target ${JSON.stringify(target)}`, _E_FIELD_INTEGRITY_MISMATCH);
}

function _getTypeProblem(val, type) {
    try {
        const V = (typeof require !== 'undefined') ? require('./lib_bejson_Core_bejson_validator.js') : window.BEJSON_VALIDATOR;
        if (V && V._bejson_validator_type_problem) {
            return V._bejson_validator_type_problem(val, type);
        }
    } catch (_) {}
    if (val === null) return null;
    if (val === undefined) return 'expected value, got undefined';
    if (type === 'string') return typeof val === 'string' ? null : 'expected string';
    if (type === 'integer') return (typeof val === 'number' && Number.isInteger(val) && typeof val !== 'boolean') ? null : 'expected integer';
    if (type === 'number') {
        if (typeof val === 'boolean') return 'expected number, got bool';
        return (typeof val === 'number' && Number.isFinite(val)) ? null : 'expected finite number';
    }
    if (type === 'boolean') return typeof val === 'boolean' ? null : 'expected boolean';
    if (type === 'array') return Array.isArray(val) ? null : 'expected array';
    if (type === 'object') return (typeof val === 'object' && !Array.isArray(val)) ? null : 'expected object';
    return null;
}

function bejson_core_coerce_value(val, fieldType) {
    if (val === null) return null;
    const problem = _getTypeProblem(val, fieldType);
    if (problem) {
        throw new BEJSONCoreError(
            `E_TYPE_MISMATCH: coerce (${fieldType}): ${problem}`,
            BEJSON_ERRORS.E_TYPE_MISMATCH !== undefined ? BEJSON_ERRORS.E_TYPE_MISMATCH : 8
        );
    }
    return val;
}

function _bejson_core_check_value_type(field, value, where) {
    const problem = _getTypeProblem(value, field && field.type);
    if (problem) {
        throw new BEJSONCoreError(
            `E_TYPE_MISMATCH: ${where} (${field && field.name}): ${problem}`,
            BEJSON_ERRORS.E_TYPE_MISMATCH !== undefined ? BEJSON_ERRORS.E_TYPE_MISMATCH : 8
        );
    }
}

/** Write one cell addressed by (record_uuid, field_uuid). Returns {row, col, healed}. */
function bejson_core_write_cell(doc, recordUuid, fieldUuid, newValue, opts = {}) {
    _bejson_require_105(doc, "write_cell");
    const fm = bejson_core_get_field_cache(doc);
    if (!Object.prototype.hasOwnProperty.call(fm.by_uuid, fieldUuid)) {
        throw new BEJSONCoreError(`E_FIELD_INTEGRITY_MISMATCH: unknown field_uuid ${JSON.stringify(fieldUuid)}`, _E_FIELD_INTEGRITY_MISMATCH);
    }
    const row = bejson_core_find_row_by_uuid(doc, recordUuid);
    if (row === null) {
        throw new BEJSONCoreError(`E_RECORD_NOT_FOUND: unknown record_uuid ${JSON.stringify(recordUuid)}`, _E_RECORD_NOT_FOUND);
    }
    const col = fm.by_uuid[fieldUuid];
    const fieldDef = (doc.Fields || [])[col];
    _bejson_core_check_value_type(fieldDef, newValue, `write_cell record ${recordUuid}`);
    const absCol = _bejson_abs_col(doc, col);
    const healed = (opts.expected_row !== undefined && opts.expected_row !== row) ||
                   (opts.expected_col !== undefined && opts.expected_col !== absCol);
    doc.Values[row][absCol] = newValue;
    return { row, col: absCol, healed };
}

/**
 * 105-series add. values excludes the record_uuid; for 105db values[0] is the
 * caller-supplied discriminator. Returns the new record_uuid.
 */
function bejson_core_add_record_105(doc, values) {
    _bejson_require_105(doc, "add_record_105");
    const fields = doc.Fields || [];
    if (!Array.isArray(values) || values.length !== fields.length) {
        throw new BEJSONCoreError(
            `E_RECORD_LENGTH_MISMATCH: add_record_105 expects ${fields.length} values (one per field, WITHOUT record_uuid), got ${Array.isArray(values) ? values.length : typeof values}`,
            BEJSON_ERRORS.E_RECORD_LENGTH_MISMATCH !== undefined ? BEJSON_ERRORS.E_RECORD_LENGTH_MISMATCH : 9
        );
    }
    for (let j = 0; j < fields.length; j++) {
        _bejson_core_check_value_type(fields[j], values[j], "add_record_105 value");
    }
    if (false && values && !((doc.Records_Type || []).includes(values[0]))) {
        throw new BEJSONCoreError(
            `E_FIELD_INTEGRITY_MISMATCH: Record_Type_Parent '${values[0]}' not in Records_Type`,
            _E_FIELD_INTEGRITY_MISMATCH
        );
    }
    const recordUuid = _bejson_new_uuid();
    const row = false
        ? [values[0], recordUuid, ...values.slice(1)]
        : [recordUuid, ...values];
    if (!Array.isArray(doc.Values)) doc.Values = [];
    doc.Values.push(row);
    return recordUuid;
}

/** 104-series add_record: rejects 105-series documents with E_FORMAT_UNSUPPORTED (81). */
function bejson_core_add_record(doc, record) {
    if (doc && _105_SERIES.includes(doc.Format_Version)) {
        throw new BEJSONCoreError(
            `E_FORMAT_UNSUPPORTED: add_record is 104-series only, got '${doc.Format_Version}'. Use bejson_core_add_record_105().`,
            _E_FORMAT_UNSUPPORTED
        );
    }
    if (!Array.isArray(record) || !Array.isArray(doc.Fields) || record.length !== doc.Fields.length) {
        return false;
    }
    if (!Array.isArray(doc.Values)) doc.Values = [];
    doc.Values.push(record);
    return true;
}

/** Field adder for 104 and 105 series. */
function bejson_core_add_field(doc, name, fieldType) {
    if (!doc || !_105_SERIES.includes(doc.Format_Version)) {
        if (!doc.Fields) doc.Fields = [];
        doc.Fields.push({ name, type: fieldType });
        for (const row of (doc.Values || [])) row.push(null);
        return null;
    }
    const validTypes = ['string', 'integer', 'number', 'boolean', 'array', 'object'];
    if (!validTypes.includes(fieldType)) {
        throw new BEJSONCoreError(
            `E_FIELD_INTEGRITY_MISMATCH: field_type must be one of ${JSON.stringify(validTypes)}, got '${fieldType}'`,
            _E_FIELD_INTEGRITY_MISMATCH
        );
    }
    const existingNames = new Set((doc.Fields || []).map(f => f.name));
    if (existingNames.has(name)) {
        throw new BEJSONCoreError(
            `E_DUPLICATE_FIELD_NAME: '${name}' already exists`,
            BEJSON_ERRORS.E_DUPLICATE_FIELD_NAME !== undefined ? BEJSON_ERRORS.E_DUPLICATE_FIELD_NAME : 84
        );
    }
    const newUuid = _bejson_new_uuid();
    if (!doc.Fields) doc.Fields = [];
    doc.Fields.push({ name, type: fieldType, field_uuid: newUuid });
    for (const row of (doc.Values || [])) row.push(null);
    return newUuid;
}

/** 105 integrity verification. */
function bejson_core_verify_105_integrity(doc) {
    if (!doc || !_105_SERIES.includes(doc.Format_Version)) {
        return { ok: false, reason: "E_FORMAT_UNSUPPORTED", errors: [] };
    }
    const V = (typeof require !== 'undefined') ? require('./lib_bejson_Core_bejson_validator.js') : window.BEJSON_VALIDATOR;
    const res = V.validate_bejson ? V.validate_bejson(doc) : V.bejson_validator_validate_object(doc);
    const fm = bejson_core_get_field_cache(doc);
    return {
        ok: res.valid,
        field_count: (doc.Fields || []).length,
        record_count: (doc.Values || []).length,
        field_map_content_hash: fm ? fm.content_hash : "",
        errors: res.errors
    };
}

/** 105-series delete by record_uuid (never by row offset). */
function bejson_core_delete_record(doc, recordUuid) {
    _bejson_require_105(doc, "delete_record");
    const row = bejson_core_find_row_by_uuid(doc, recordUuid);
    if (row === null) {
        throw new BEJSONCoreError(`E_RECORD_NOT_FOUND: unknown record_uuid ${JSON.stringify(recordUuid)}`, _E_RECORD_NOT_FOUND);
    }
    doc.Values.splice(row, 1);
    _bejson_hide(doc, "_bejson_uuid_index", null);
}


// ===========================================================================
// CONVERGED 105SF SINGLE-FILE MULTI-ENTITY CORE ENGINE (Official Core: 105/105a/105SF)
// ===========================================================================
const _sfNodeFs = () => (typeof require !== 'undefined' ? require('fs') : null);
const _sfNodePath = () => (typeof require !== 'undefined' ? require('path') : null);
const _sfNodeCrypto = () => (typeof require !== 'undefined' ? require('crypto') : null);
const _sfValidatorMod = () => (typeof require !== 'undefined'
    ? require('./lib_bejson_Core_bejson_validator.js')
    : (typeof window !== 'undefined' ? window.BEJSON_VALIDATOR : {}));
const {
    ALLOWED_TYPES,
    ALLOWED_FK_ACTIONS,
    SUPPORTED_SF_VERSIONS,
    ENTITY_NAME_RE,
    _isValidUuid4,
    _matchesType,
    validate_sf_document,
} = _sfValidatorMod();

const SF_FIELD_MAP_CACHE_KEY = '_bejson_field_map';

class SFCoreError extends Error {
    constructor(message, code = BEJSON_ERRORS.E_CORE_INVALID_OPERATION) {
        super(`[${code}] ${message}`);
        this.name = 'SFCoreError';
        this.code = code;
    }
}

class SFCascadeCycleError extends SFCoreError {
    constructor(message) {
        super(message, BEJSON_ERRORS.E_MFDB_FK_CASCADE_CYCLE);
        this.name = 'SFCascadeCycleError';
    }
}

function _uuid4() {
    return _sfNodeCrypto().randomUUID();
}

function sf_core_serialize(doc) {
    const out = {};
    for (const [k, v] of Object.entries(doc)) {
        if (!k.startsWith('_') && !k.startsWith('*')) out[k] = v;
    }
    return out;
}

function _sfFieldsFingerprint(doc) {
    const entities = Array.isArray(doc.Records_Type) ? doc.Records_Type : [];
    const parts = [doc.Format_Version || ''];
    for (const ent of entities) {
        const fields = Array.isArray(doc[`Fields_${ent}`]) ? doc[`Fields_${ent}`] : [];
        const sig = fields.map(f => `${f && f.name}|${f && f.field_uuid}|${f && f.fk_target_entity}|${f && f.fk_on_delete}`).join(',');
        parts.push(`${ent}:${sig}`);
    }
    return parts.join(';');
}

function _isValidCache(cached) {
    return Boolean(cached && typeof cached === 'object' && cached.by_entity && cached.by_uuid && cached.reverse_fks && typeof cached.fingerprint === 'string');
}

function _buildFieldMap(doc) {
    const version = doc.Format_Version;
    if (!SUPPORTED_SF_VERSIONS.has(version)) {
        throw new SFCoreError(`Expected 105SF or 105SF, got '${version}'.`, BEJSON_ERRORS.E_INVALID_VERSION);
    }
    const is105 = version === '105SF';
    const rowOffset = is105 ? 1 : 0;
    const entities = doc.Records_Type;

    const by_entity = Object.create(null);
    const by_uuid = Object.create(null);
    const reverse_fks = Object.create(null);
    for (const ent of entities) reverse_fks[ent] = [];

    for (const ent of entities) {
        const fields = doc[`Fields_${ent}`];
        const by_name_row = Object.create(null);
        const by_col_type = Object.create(null);
        const ent_by_uuid = Object.create(null);
        const fk_fields = Object.create(null);
        for (let idx = 0; idx < fields.length; idx++) {
            const fDef = fields[idx];
            const rowCol = idx + rowOffset;
            by_name_row[fDef.name] = rowCol;
            by_col_type[rowCol] = fDef.type;
            if (is105) {
                ent_by_uuid[fDef.field_uuid] = rowCol;
                by_uuid[fDef.field_uuid] = [ent, rowCol];
                if (fDef.fk_target_entity !== undefined && fDef.fk_target_entity !== null) {
                    fk_fields[rowCol] = [fDef.fk_target_entity, fDef.fk_on_delete];
                    if (!reverse_fks[fDef.fk_target_entity]) reverse_fks[fDef.fk_target_entity] = [];
                    reverse_fks[fDef.fk_target_entity].push([ent, rowCol, fDef.fk_on_delete, fDef.name]);
                }
            }
        }
        by_entity[ent] = { by_name_row, by_col_type, by_uuid: ent_by_uuid, row_width: fields.length + rowOffset, fk_fields };
    }
    return { format_version: version, by_entity, by_uuid, reverse_fks, fingerprint: _sfFieldsFingerprint(doc) };
}

function sf_core_get_field_map(doc) {
    const cached = doc[SF_FIELD_MAP_CACHE_KEY];
    if (_isValidCache(cached) && cached.fingerprint === _sfFieldsFingerprint(doc)) {
        return cached;
    }
    const rebuilt = _buildFieldMap(doc);
    doc[SF_FIELD_MAP_CACHE_KEY] = rebuilt;
    return rebuilt;
}

function sf_core_field_map_is_fresh(doc, fieldMap = null) {
    const target = fieldMap || doc[SF_FIELD_MAP_CACHE_KEY];
    return _isValidCache(target) && target.fingerprint === _sfFieldsFingerprint(doc);
}

function sf_core_define_field(name, fieldType, opts = {}) {
    const fmt = opts.format_version || '105SF';
    if (!SUPPORTED_SF_VERSIONS.has(fmt)) throw new SFCoreError(`Unsupported SF version '${fmt}'.`, BEJSON_ERRORS.E_INVALID_VERSION);
    if (!name || name.startsWith('_') || (fmt === '105SF' && name === 'record_uuid')) {
        throw new SFCoreError(`Invalid or reserved field name '${name}'.`, BEJSON_ERRORS.E_RESERVED_KEY_COLLISION);
    }
    if (!ALLOWED_TYPES.has(fieldType)) throw new SFCoreError(`Unsupported field type '${fieldType}'.`, BEJSON_ERRORS.E_INVALID_FIELDS);
    const spec = { name, type: fieldType };
    if (false) {
        if (opts.field_uuid !== undefined && opts.field_uuid !== null) {
            throw new SFCoreError("105SF fields forbid 'field_uuid'.", BEJSON_ERRORS.E_INVALID_FIELDS);
        }
        if ((opts.fk_target_entity !== undefined && opts.fk_target_entity !== null) || (opts.fk_on_delete !== undefined && opts.fk_on_delete !== null)) {
            throw new SFCoreError("105SF fields forbid FK metadata.", BEJSON_ERRORS.E_MFDB_FK_INVALID_ON_DELETE);
        }
        return spec;
    }
    if (opts.field_uuid !== undefined && opts.field_uuid !== null && !_isValidUuid4(opts.field_uuid)) {
        throw new SFCoreError(`Invalid UUIDv4 field_uuid '${opts.field_uuid}'.`, BEJSON_ERRORS.E_FIELD_INTEGRITY_MISMATCH);
    }
    spec.field_uuid = opts.field_uuid || _uuid4();
    if (opts.fk_target_entity !== undefined && opts.fk_target_entity !== null) {
        if (fieldType !== 'string') throw new SFCoreError(`FK field '${name}' must have type 'string'.`, BEJSON_ERRORS.E_MFDB_FK_INVALID_ON_DELETE);
        const action = opts.fk_on_delete || 'restrict';
        if (!ALLOWED_FK_ACTIONS.has(action)) throw new SFCoreError(`Invalid fk_on_delete '${action}'.`, BEJSON_ERRORS.E_MFDB_FK_INVALID_ON_DELETE);
        spec.fk_target_entity = opts.fk_target_entity;
        spec.fk_on_delete = action;
    } else if (opts.fk_on_delete !== undefined && opts.fk_on_delete !== null) {
        throw new SFCoreError(`Field '${name}' declares fk_on_delete without fk_target_entity.`, BEJSON_ERRORS.E_MFDB_FK_INVALID_ON_DELETE);
    }
    return spec;
}

function sf_core_create_document(entities, opts = {}) {
    const fmt = opts.format_version || '105SF';
    const validate = opts.validate !== undefined ? Boolean(opts.validate) : true;
    const entityNames = Object.keys(entities);
    if (!SUPPORTED_SF_VERSIONS.has(fmt)) throw new SFCoreError(`Unsupported SF version '${fmt}'.`, BEJSON_ERRORS.E_INVALID_VERSION);
    if (entityNames.length < 2) throw new SFCoreError(`${fmt} requires at least 2 entities.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    for (const ent of entityNames) {
        if (!ENTITY_NAME_RE.test(ent)) throw new SFCoreError(`Invalid entity identifier '${ent}'.`, BEJSON_ERRORS.E_SF_INVALID_ENTITY_NAME);
    }
    const doc = { Format: 'BEJSON', Format_Version: fmt, Format_Creator: 'Elton Boehnen', Records_Type: entityNames };
    for (const ent of entityNames) {
        doc[`Fields_${ent}`] = entities[ent].map(f => (f && typeof f === 'object' ? { ...f } : f));
        doc[`Values_${ent}`] = [];
    }
    if (validate) {
        const res = validate_sf_document(doc);
        if (!res.valid) throw new SFCoreError(`Invalid ${fmt} document: ${res.errors.map(e => e.message).join('; ')}`, res.errors[0].code);
    }
    sf_core_get_field_map(doc); // born warm
    return doc;
}

function _getUuidIndex(doc, fmap) {
    const entities = doc.Records_Type;
    const countsKey = entities.map(e => doc[`Values_${e}`].length).join(',');
    const idx = fmap._uuid_index;
    if (idx && idx.countsKey === countsKey) return idx;
    const byEntity = Object.create(null);
    const allUuids = new Set();
    for (const ent of entities) {
        const s = new Set();
        for (const r of doc[`Values_${ent}`]) {
            if (r && r.length) {
                s.add(r[0]);
                allUuids.add(r[0]);
            }
        }
        byEntity[ent] = s;
    }
    const built = { countsKey, byEntity, allUuids };
    fmap._uuid_index = built;
    return built;
}

function _entityUuidSet(doc, entity, fmap = null) {
    if (fmap && fmap.format_version === '105SF') return _getUuidIndex(doc, fmap).byEntity[entity] || new Set();
    return new Set(doc[`Values_${entity}`].filter(r => r && r.length).map(r => r[0]));
}

function sf_core_add_record(doc, entity, record, opts = {}) {
    const fmap = sf_core_get_field_map(doc);
    const entMeta = fmap.by_entity[entity];
    if (!entMeta) throw new SFCoreError(`Unknown entity '${entity}'.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    const enforceFk = opts.enforce_fk !== undefined ? Boolean(opts.enforce_fk) : true;

    for (const k of Object.keys(record)) {
        if (entMeta.by_name_row[k] === undefined) throw new SFCoreError(`Unknown field '${k}' for '${entity}'.`, BEJSON_ERRORS.E_INVALID_FIELDS);
    }
    const is105 = fmap.format_version === '105SF';
    const row = new Array(entMeta.row_width).fill(null);
    let recId = null;
    let uuidIdx = null;
    if (is105) {
        if (opts.record_uuid !== undefined && opts.record_uuid !== null && !_isValidUuid4(opts.record_uuid)) {
            throw new SFCoreError(`Invalid UUIDv4 record_uuid '${opts.record_uuid}'.`, BEJSON_ERRORS.E_RECORD_NOT_FOUND);
        }
        recId = opts.record_uuid || _uuid4();
        uuidIdx = _getUuidIndex(doc, fmap);
        if (uuidIdx.allUuids.has(recId)) throw new SFCoreError(`Duplicate document-wide record_uuid '${recId}'.`, BEJSON_ERRORS.E_SF_DUPLICATE_RECORD_UUID);
        row[0] = recId;
    }
    for (const [k, v] of Object.entries(record)) {
        const colIdx = entMeta.by_name_row[k];
        const expectedType = entMeta.by_col_type[colIdx];
        if (!_matchesType(v, expectedType)) {
            throw new SFCoreError(`Type mismatch on '${entity}.${k}': expected ${expectedType}.`, BEJSON_ERRORS.E_TYPE_MISMATCH);
        }
        if (is105 && enforceFk && entMeta.fk_fields[colIdx] && v !== null) {
            const [targetEnt] = entMeta.fk_fields[colIdx];
            if (!(uuidIdx.byEntity[targetEnt] && uuidIdx.byEntity[targetEnt].has(v))) {
                throw new SFCoreError(`Dangling FK on '${entity}.${k}': '${v}' not found in '${targetEnt}'.`, BEJSON_ERRORS.E_MFDB_FK_UNRESOLVED);
            }
        }
        row[colIdx] = v;
    }
    doc[`Values_${entity}`].push(row);
    if (is105 && uuidIdx && recId) {
        uuidIdx.allUuids.add(recId);
        uuidIdx.byEntity[entity].add(recId);
        uuidIdx.countsKey = doc.Records_Type.map(e => doc[`Values_${e}`].length).join(',');
    }
    return is105 ? recId : doc[`Values_${entity}`].length - 1;
}

function sf_core_get_records(doc, entity, predicate = null) {
    const fmap = sf_core_get_field_map(doc);
    const entMeta = fmap.by_entity[entity];
    if (!entMeta) throw new SFCoreError(`Unknown entity '${entity}'.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    const is105 = fmap.format_version === '105SF';
    const out = [];
    for (const row of doc[`Values_${entity}`]) {
        const item = is105 ? { record_uuid: row[0] } : {};
        for (const [colName, colIdx] of Object.entries(entMeta.by_name_row)) item[colName] = row[colIdx];
        if (!predicate || predicate(item)) out.push(item);
    }
    return out;
}

function sf_core_get_by_uuid(doc, entity, recordUuid) {
    const fmap = sf_core_get_field_map(doc);
    if (fmap.format_version !== '105SF') throw new SFCoreError("sf_core_get_by_uuid requires '105SF'.", BEJSON_ERRORS.E_INVALID_VERSION);
    const entMeta = fmap.by_entity[entity];
    if (!entMeta) throw new SFCoreError(`Unknown entity '${entity}'.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    for (const row of doc[`Values_${entity}`]) {
        if (row[0] === recordUuid) {
            const item = { record_uuid: row[0] };
            for (const [colName, colIdx] of Object.entries(entMeta.by_name_row)) item[colName] = row[colIdx];
            return item;
        }
    }
    return null;
}

function sf_core_update_record(doc, entity, recordUuid, updates, opts = {}) {
    const fmap = sf_core_get_field_map(doc);
    if (fmap.format_version !== '105SF') throw new SFCoreError("sf_core_update_record requires '105SF'.", BEJSON_ERRORS.E_INVALID_VERSION);
    const entMeta = fmap.by_entity[entity];
    if (!entMeta) throw new SFCoreError(`Unknown entity '${entity}'.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    const enforceFk = opts.enforce_fk !== undefined ? Boolean(opts.enforce_fk) : true;

    const uuidIdx = enforceFk ? _getUuidIndex(doc, fmap) : null;
    for (const [k, v] of Object.entries(updates)) {
        const colIdx = entMeta.by_name_row[k];
        if (colIdx === undefined) throw new SFCoreError(`Unknown field '${k}' for '${entity}'.`, BEJSON_ERRORS.E_INVALID_FIELDS);
        const expectedType = entMeta.by_col_type[colIdx];
        if (!_matchesType(v, expectedType)) {
            throw new SFCoreError(`Type mismatch on '${entity}.${k}': expected ${expectedType}.`, BEJSON_ERRORS.E_TYPE_MISMATCH);
        }
        if (enforceFk && entMeta.fk_fields[colIdx] && v !== null) {
            const [targetEnt] = entMeta.fk_fields[colIdx];
            if (!(uuidIdx.byEntity[targetEnt] && uuidIdx.byEntity[targetEnt].has(v))) {
                throw new SFCoreError(`Dangling FK on '${entity}.${k}': '${v}' not found in '${targetEnt}'.`, BEJSON_ERRORS.E_MFDB_FK_UNRESOLVED);
            }
        }
    }
    for (const row of doc[`Values_${entity}`]) {
        if (row[0] === recordUuid) {
            for (const [k, v] of Object.entries(updates)) row[entMeta.by_name_row[k]] = v;
            return true;
        }
    }
    return false;
}

function sf_core_delete_record(doc, entity, recordUuid) {
    const fmap = sf_core_get_field_map(doc);
    if (fmap.format_version !== '105SF') throw new SFCoreError("sf_core_delete_record requires '105SF'.", BEJSON_ERRORS.E_INVALID_VERSION);
    if (!fmap.by_entity[entity]) throw new SFCoreError(`Unknown entity '${entity}'.`, BEJSON_ERRORS.E_INVALID_RECORDS_TYPE);
    if (!_entityUuidSet(doc, entity, fmap).has(recordUuid)) throw new SFCoreError(`Record '${recordUuid}' not found in '${entity}'.`, BEJSON_ERRORS.E_RECORD_NOT_FOUND);

    const keyOf = (e, u) => `${e}\u0000${u}`;
    const toDelete = new Map();
    const toNullify = [];
    const pendingRestricts = [];
    const visiting = new Set();

    // Build reverse FK lookup index for O(1) child lookup
    const revRowsByEdge = new Map();
    for (const edges of Object.values(fmap.reverse_fks)) {
        for (const [childEnt, colIdx] of edges) {
            const edgeKey = `${childEnt}\u0000${colIdx}`;
            if (!revRowsByEdge.has(edgeKey)) {
                const idxMap = new Map();
                for (const crow of doc[`Values_${childEnt}`]) {
                    const fkVal = crow[colIdx];
                    if (fkVal !== null && fkVal !== undefined) {
                        if (!idxMap.has(fkVal)) idxMap.set(fkVal, []);
                        idxMap.get(fkVal).push(crow[0]);
                    }
                }
                revRowsByEdge.set(edgeKey, idxMap);
            }
        }
    }

    // Iterative DFS with ENTER(0) / EXIT(1) frames
    const stack = [[0, entity, recordUuid]];
    while (stack.length > 0) {
        const [phase, curEnt, curUuid] = stack.pop();
        const k = keyOf(curEnt, curUuid);
        if (phase === 1) {
            visiting.delete(k);
            continue;
        }
        if (visiting.has(k)) throw new SFCascadeCycleError(`FK cascade cycle detected involving (${curEnt}, ${curUuid}).`);
        if (toDelete.has(k)) continue;
        visiting.add(k);
        toDelete.set(k, [curEnt, curUuid]);
        stack.push([1, curEnt, curUuid]);

        const cascadeChildren = [];
        for (const [childEnt, colIdx, action, fName] of (fmap.reverse_fks[curEnt] || [])) {
            const idxMap = revRowsByEdge.get(`${childEnt}\u0000${colIdx}`);
            const childUuids = idxMap ? (idxMap.get(curUuid) || []) : [];
            for (const childUuid of childUuids) {
                if (action === 'restrict') {
                    pendingRestricts.push([childEnt, childUuid, fName, curEnt, curUuid]);
                } else if (action === 'cascade') {
                    cascadeChildren.push([childEnt, childUuid]);
                } else if (action === 'null') {
                    toNullify.push([childEnt, childUuid, colIdx, fName]);
                }
            }
        }
        for (let i = cascadeChildren.length - 1; i >= 0; i--) {
            stack.push([0, cascadeChildren[i][0], cascadeChildren[i][1]]);
        }
    }

    // Pass 2: Check restrict constraints after full cascade closure
    for (const [childEnt, childUuid, fName, curEnt, curUuid] of pendingRestricts) {
        if (!toDelete.has(keyOf(childEnt, childUuid))) {
            throw new SFCoreError(`FK restrict violation: '${childEnt}.${fName}' references '${curEnt}' '${curUuid}'.`, BEJSON_ERRORS.E_MFDB_FK_RESTRICT_VIOLATION);
        }
    }

    // Phase 2: Commit atomically in memory
    const deletedByEntity = Object.create(null);
    for (const [delEnt, delUuid] of toDelete.values()) {
        if (!deletedByEntity[delEnt]) deletedByEntity[delEnt] = new Set();
        deletedByEntity[delEnt].add(delUuid);
    }
    const nullIndex = new Map();
    for (const [childEnt, childUuid, colIdx, fName] of toNullify) {
        const ck = keyOf(childEnt, childUuid);
        if (!toDelete.has(ck)) {
            if (!nullIndex.has(ck)) nullIndex.set(ck, []);
            nullIndex.get(ck).push([colIdx, fName]);
        }
    }
    const appliedNulls = [];
    for (const ent of doc.Records_Type) {
        const delSet = deletedByEntity[ent];
        const kept = [];
        for (const row of doc[`Values_${ent}`]) {
            if (delSet && delSet.has(row[0])) continue;
            const nCols = nullIndex.get(keyOf(ent, row[0]));
            if (nCols) {
                for (const [colIdx, fName] of nCols) {
                    row[colIdx] = null;
                    appliedNulls.push([ent, row[0], fName]);
                }
            }
            kept.push(row);
        }
        doc[`Values_${ent}`] = kept;
    }

    const deletedSummary = {};
    for (const [ent, set] of Object.entries(deletedByEntity)) deletedSummary[ent] = [...set].sort();
    delete fmap._uuid_index;
    return { deleted: deletedSummary, nullified: appliedNulls };
}

function sf_core_load_file(filePath, opts = {}) {
    const validate = opts.validate !== undefined ? Boolean(opts.validate) : true;
    const doc = JSON.parse(_sfNodeFs().readFileSync(filePath, 'utf8'));
    if (validate) {
        const res = validate_sf_document(doc, { persisted: true });
        if (!res.valid) throw new SFCoreError(`Validation failed: ${res.errors.map(e => e.message).join('; ')}`, res.errors[0].code);
    }
    sf_core_get_field_map(doc); // born warm
    return doc;
}

function sf_core_atomic_write(filePath, doc, opts = {}) {
    const validate = opts.validate !== undefined ? Boolean(opts.validate) : true;
    if (validate) {
        const res = validate_sf_document(doc);
        if (!res.valid) throw new SFCoreError(`Refusing to write invalid SF document: ${res.errors.map(e => e.message).join('; ')}`, res.errors[0].code);
    }
    const target = _sfNodePath().resolve(filePath);
    _sfNodeFs().mkdirSync(_sfNodePath().dirname(target), { recursive: true });
    const tmp = `${target}.${_sfNodeCrypto().randomBytes(8).toString('hex')}.tmp`;
    try {
        _sfNodeFs().writeFileSync(tmp, JSON.stringify(sf_core_serialize(doc), null, 2) + '\n', 'utf8');
        _sfNodeFs().renameSync(tmp, target);
    } catch (err) {
        try { if (_sfNodeFs().existsSync(tmp)) _sfNodeFs().unlinkSync(tmp); } catch (_) {}
        throw err;
    }
}


function bejson_core_create_105sf(entities, opts = {}) {
    return sf_core_create_document(entities, opts);
}

const CoreExports = {
    RELEASE_VERSION,
    BEJSONCoreError,
    BEJSONEngine,
    Crypto: CryptoUtils,
    clearKeyCache,
    bejson_core_is_valid,
    bejson_core_get_version,
    bejson_core_get_stats,
    bejson_core_get_field_map,
    bejson_core_get_field_cache,
    bejson_core_warm,
    bejson_core_get_field_index,
    bejson_core_get_field_index_or_throw,
    bejson_core_abs_col,
    bejson_core_coerce_value,
    bejson_core_clear_field_map_cache,
    bejson_core_serialize,
    // 104 CRUD
    bejson_core_add_record,
    // 105-series uuid-addressed CRUD
    bejson_core_find_row_by_uuid,
    bejson_core_resolve_field_index,
    bejson_core_write_cell,
    bejson_core_add_record_105,
    bejson_core_add_field,
    bejson_core_delete_record,
    bejson_core_verify_105_integrity,
    // Error codes
    E_CORE_INVALID_VERSION, E_CORE_INVALID_OPERATION, E_CORE_INDEX_OUT_OF_BOUNDS,
    E_CORE_FIELD_NOT_FOUND, E_CORE_TYPE_CONVERSION_FAILED, E_CORE_BACKUP_FAILED,
    E_CORE_WRITE_FAILED, E_CORE_QUERY_FAILED, E_CORE_ENCRYPTION_FAILED, E_CORE_DECRYPTION_FAILED,
    E_FIELD_INTEGRITY_MISMATCH: _E_FIELD_INTEGRITY_MISMATCH,
    E_FORMAT_UNSUPPORTED: _E_FORMAT_UNSUPPORTED,
    E_RECORD_NOT_FOUND: _E_RECORD_NOT_FOUND,
    E_DUPLICATE_FIELD_NAME: (BEJSON_ERRORS.E_DUPLICATE_FIELD_NAME !== undefined ? BEJSON_ERRORS.E_DUPLICATE_FIELD_NAME : 84),
    E_RECORD_LENGTH_MISMATCH: (BEJSON_ERRORS.E_RECORD_LENGTH_MISMATCH !== undefined ? BEJSON_ERRORS.E_RECORD_LENGTH_MISMATCH : 9),
    E_TYPE_MISMATCH: (BEJSON_ERRORS.E_TYPE_MISMATCH !== undefined ? BEJSON_ERRORS.E_TYPE_MISMATCH : 8),
    // Converged 105SF core exports
    SFCoreError,
    SFCascadeCycleError,
    sf_core_serialize,
    sf_core_get_field_map,
    sf_core_field_map_is_fresh,
    sf_core_define_field,
    sf_core_create_document,
    sf_core_add_record,
    sf_core_get_records,
    sf_core_get_by_uuid,
    sf_core_update_record,
    sf_core_delete_record,
    sf_core_load_file,
    sf_core_atomic_write,
    bejson_core_create_105sf,
};

// UMD-like export
if (typeof module !== 'undefined' && module.exports) {
    module.exports = CoreExports;
}
if (typeof window !== 'undefined') {
    window.BEJSON = window.BEJSON || {};
    Object.assign(window.BEJSON, CoreExports);
}
