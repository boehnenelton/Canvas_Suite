'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const E = require(path.join(__dirname, '..', 'lib_bejson_Core_bejson_errors.js'));
const V = require(path.join(__dirname, '..', 'lib_bejson_Core_bejson_validator.js'));

let passed = 0;
function ok(doc, label) {
  V.bejson_validator_validate_string(JSON.stringify(doc));
  assert.strictEqual(V.bejson_validator_has_errors(), false, label);
  passed++;
}
function bad(doc, code, label) {
  let caught = null;
  try { V.bejson_validator_validate_string(JSON.stringify(doc)); } catch (e) { caught = e; }
  assert.ok(caught, `${label}: expected error ${code}`);
  if (code !== undefined) assert.strictEqual(caught.code, code, `${label}: got ${caught.code} (${caught.message})`);
  passed++;
}

const mk = (ver) => ({
  Format: 'BEJSON', Format_Version: ver, Format_Creator: 'Elton Boehnen', Records_Type: ['R'],
  Fields: [
    { name: 'a', type: 'string', field_uuid: crypto.randomUUID() },
    { name: 'b', type: 'integer', field_uuid: crypto.randomUUID() },
  ],
  Values: [
    [crypto.randomUUID(), 'x', 1],
    [crypto.randomUUID(), null, 2],
  ],
});

for (const v of ['105', '105a']) ok(mk(v), `valid ${v}`);

let d;
d = mk('105'); d.Fields.forEach(f => delete f.field_uuid); bad(d, E.E_INVALID_FIELDS, 'missing field_uuid');
d = mk('105'); d.Values[1][0] = d.Values[0][0]; bad(d, E.E_INVALID_VALUES, 'duplicate record_uuid');
d = mk('105'); d.Values[0] = ['x', 1]; bad(d, E.E_RECORD_LENGTH_MISMATCH, 'row missing record_uuid');
d = mk('105'); d.Values[1][2] = 'not-int'; bad(d, E.E_TYPE_MISMATCH, 'type mismatch');
for (const v of ['105', '105a']) { d = mk(v); d.Fields[0].type = 'any'; bad(d, E.E_INVALID_FIELDS, `${v} type any`); }
for (const v of ['104', '104a', '104db', '105db', '106']) { d = mk('105'); d.Format_Version = v; bad(d, E.E_INVALID_VERSION, `rejected version ${v}`); }

console.log(`PASS test_validator_105.js (${passed} assertions)`);
