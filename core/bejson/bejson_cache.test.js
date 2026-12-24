/**
 * Library:        bejson_cache.test.js
 * Family:         Core
 * RELATIONAL_ID:  7a29c6aa-a0cd-440e-ba71-5e51a4ddf263
 * Description:    Tests for the SELF-MAINTAINING Field Map Cache in lib_bejson_Core_bejson_core.js
 *                 (callers never build/refresh it; parity with Python TestAutoFieldMap).
 */
const assert = require('assert');
const BEJSON = require('./lib_bejson_Core_bejson_core.js');
let n = 0;
const t = (name, fn) => { fn(); n++; console.log('  ok -', name); };

const doc105 = () => ({ Format: 'BEJSON', Format_Version: '105', Format_Creator: 'x', Records_Type: ['T'],
  Fields: [{ name: 'a', type: 'string', field_uuid: '11111111-1111-4111-8111-111111111111' }, { name: 'b', type: 'string', field_uuid: '22222222-2222-4222-8222-222222222222' }],
  Values: [['33333333-3333-4333-8333-333333333333', 'x', 'y']] });

t('105 lookup + miss', () => {
  const d = doc105();
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'a'), 1);
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'b'), 2);
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'missing'), -1);
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'toString'), -1);
});
t('105 identical-name docs do not collide', () => {
  const d1 = doc105();
  const d2 = { Format: 'BEJSON', Format_Version: '105', Format_Creator: 'x', Records_Type: ['T'],
    Fields: [{ name: 'b', type: 'string', field_uuid: '22222222-2222-4222-8222-222222222222' }, { name: 'a', type: 'string', field_uuid: '11111111-1111-4111-8111-111111111111' }],
    Values: [] };
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d1, 'a'), 1);
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d2, 'a'), 2);
});
t('105 map is never stale after Fields edit (add / reorder)', () => {
  const d = doc105();
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'c'), -1);
  d.Fields.push({ name: 'c', type: 'string', field_uuid: '44444444-4444-4444-8444-444444444444' });
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'c'), 3);
  d.Fields.reverse();
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'a'), 3);
});
t('105 returns ROW positions (record_uuid offset) with no setup', () => {
  const d = doc105();
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'a'), 1);
  assert.strictEqual(d.Values[0][BEJSON.bejson_core_get_field_index(d, 'b')], 'y');
});
t('105 self-heals after a rename and after add', () => {
  const d = doc105();
  BEJSON.bejson_core_get_field_index(d, 'a');
  d.Fields[0].name = 'alpha';
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'alpha'), 1);
  assert.strictEqual(BEJSON.bejson_core_get_field_index(d, 'a'), -1);
  BEJSON.bejson_core_write_cell(d, '33333333-3333-4333-8333-333333333333', '11111111-1111-4111-8111-111111111111', 'x2');
  assert.strictEqual(d.Values[0][1], 'x2');
});
console.log(`ALL ${n} cache tests passed.`);
