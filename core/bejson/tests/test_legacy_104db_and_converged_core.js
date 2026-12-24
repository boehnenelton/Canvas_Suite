'use strict';
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const core = require('../lib_bejson_Core_bejson_core.js');
const validator = require('../lib_bejson_Core_bejson_validator.js');
const legacyCore = require('../lib_bejson_Core_legacy_core.js');
const legacyVal = require('../lib_bejson_Core_legacy_validator.js');
const { BEJSONState } = require('../lib_bejson_Core_bejson_state.js');

// 1. Official Core supports 105SF natively (converged sf_core + sf_validator)
const sfDoc = core.bejson_core_create_105sf({
  User: [core.sf_core_define_field('name', 'string')],
  Post: [core.sf_core_define_field('title', 'string'), core.sf_core_define_field('author_fk', 'string', { fk_target_entity: 'User', fk_on_delete: 'cascade' })],
});
assert.strictEqual(sfDoc.Format_Version, '105SF');
const uid = core.sf_core_add_record(sfDoc, 'User', { name: 'Elton' });
const pid = core.sf_core_add_record(sfDoc, 'Post', { title: 'Hello 105SF', author_fk: uid });
assert.ok(uid && pid);
const sfRes = validator.validate_sf_document(sfDoc, { persisted: false, strict_fk: true });
assert.strictEqual(sfRes.valid, true, JSON.stringify(sfRes.errors));
assert.strictEqual(validator.bejson_validator_validate_object(sfDoc).valid, true);

// Cascade delete via converged Core
core.sf_core_delete_record(sfDoc, 'User', uid);
assert.strictEqual(core.sf_core_get_records(sfDoc, 'Post').length, 0);

// 2. Official Core rejects 104db (strict separation)
const dbDoc = legacyCore.legacy_104db_create(['User', 'Task'], [
  { name: 'username', type: 'string' },
  { name: 'title', type: 'string' },
]);
assert.strictEqual(dbDoc.Format_Version, '104db');
assert.strictEqual(validator.bejson_validator_validate_object(dbDoc).valid, false);

// 3. Legacy 104db CRUD + deprecation warning + file roundtrip
assert.ok(legacyCore.legacy_104db_deprecation_notice().includes('DEPRECATED'));
const r0 = legacyCore.legacy_104db_add_record(dbDoc, 'User', { username: 'elton' });
const r1 = legacyCore.legacy_104db_add_record(dbDoc, 'Task', { title: 'Migrate to 105SF' });
assert.strictEqual(r0, 0);
assert.strictEqual(r1, 1);
assert.strictEqual(legacyCore.legacy_104db_get_records(dbDoc, 'User').length, 1);
legacyCore.legacy_104db_update_record(dbDoc, r1, { title: 'Done' });
assert.strictEqual(legacyCore.legacy_104db_get_records(dbDoc, 'Task')[0].title, 'Done');

const tmpFile = path.join(os.tmpdir(), `test_legacy_104db_${Date.now()}.bejson`);
legacyCore.legacy_104db_save_file(dbDoc, tmpFile);
const loaded = legacyCore.legacy_104db_load_file(tmpFile);
assert.strictEqual(loaded.Values.length, 2);
const valRes = legacyVal.validate_104db_file(tmpFile);
assert.strictEqual(valRes.valid, true);
assert.ok(valRes.warnings.some(w => w.includes('DEPRECATED')));
fs.unlinkSync(tmpFile);

legacyCore.legacy_104db_delete_record(dbDoc, 0);
assert.strictEqual(dbDoc.Values.length, 1);

// 4. Moved Nested_Core functions live in legacy_core
assert.strictEqual(typeof legacyCore.bejsonNestingScan, 'function');
assert.strictEqual(typeof legacyCore.bejsonNestingQuery, 'function');
assert.strictEqual(typeof legacyVal.validate_nested_cell, 'function');

// 5. BEJSONState works with converged bejson_core
assert.strictEqual(typeof BEJSONState, 'function');

console.log('ALL JS LEGACY + CONVERGED CORE TESTS PASSED (5/5)');
