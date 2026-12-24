'use strict';
const assert = require('assert');
const path = require('path');
const crypto = require('crypto');
const N = require(path.join(__dirname, '..', 'lib_bejson_Core_legacy_core.js'));
const Q = N;
const E = require(path.join(__dirname, '..', 'lib_bejson_Core_bejson_errors.js'));

const INNER = {
  Format: 'BEJSON', Format_Version: '105', Format_Creator: 'Elton Boehnen', Records_Type: ['Items'],
  Fields: [
    { name: 'k', type: 'string', field_uuid: '11111111-1111-4111-8111-111111111111' },
    { name: 'v', type: 'integer', field_uuid: '22222222-2222-4222-8222-222222222222' },
  ],
  Values: [
    ['aaaaaaaa-0001-4000-8000-000000000001', 'a', 1],
    ['aaaaaaaa-0002-4000-8000-000000000002', 'b', 2],
  ],
};
const outer = () => ({
  Format: 'BEJSON', Format_Version: '105', Format_Creator: 'Elton Boehnen', Records_Type: ['Order'],
  Fields: [
    { name: 'name', type: 'string', field_uuid: '33333333-3333-4333-8333-333333333333' },
    { name: 'items', type: 'string', field_uuid: '44444444-4444-4444-8444-444444444444' },
  ],
  Values: [['bbbbbbbb-0001-4000-8000-000000000001', 'o1', JSON.stringify(INNER)]],
});
const outerWith = inner => { const d = outer(); d.Values[0][2] = JSON.stringify(inner); return d; };

let passed = 0, failed = 0;
function test(name, fn) {
  try { fn(); console.log('ok   - ' + name); passed++; }
  catch (e) { console.error('FAIL - ' + name + '\n       ' + e.message); failed++; }
}

test('scan', () => {
  const r = N.bejsonNestingScan(outer(), false);
  assert.strictEqual(r.nestedValid, 1);
  assert.strictEqual(r.nestedInvalid, 0);
});
test('mutate appends field and null-pads', () => {
  const doc = outer(); const r = N.bejsonNestingScan(doc, false);
  N.bejsonNestingMutate(doc, r.cells[0], d => d.Fields.push({ name: 'note', type: 'string', field_uuid: crypto.randomUUID() }));
  assert.deepStrictEqual(JSON.parse(doc.Values[0][2]).Values[0], ['aaaaaaaa-0001-4000-8000-000000000001', 'a', 1, null]);
});
test('mutate rejects field removal', () => {
  const doc = outer(); const r = N.bejsonNestingScan(doc, false);
  assert.throws(() => N.bejsonNestingMutate(doc, r.cells[0], d => d.Fields.pop()));
});
test('query', () => {
  assert.strictEqual(Q.bejsonNestingQuery(outer(), 'items.k').length, 2);
  assert.strictEqual(Q.bejsonNestingGetPath(outer(), 'nope', 'DEF'), 'DEF');
  assert.throws(() => Q.bejsonNestingQuery(outer(), 'bad..path'));
});
test('Core validator rules apply to nested cells', () => {
  const badCreator = Object.assign({}, INNER, { Format_Creator: 'Someone' });
  const dupFields = Object.assign({}, INNER, {
    Fields: [{ name: 'a', type: 'string', field_uuid: crypto.randomUUID() }, { name: 'a', type: 'string', field_uuid: crypto.randomUUID() }],
    Values: [[crypto.randomUUID(), 'x', 'y']],
  });
  for (const bad of [badCreator, dupFields]) {
    N.bejsonNestingCacheClear();
    const r = N.bejsonNestingScan(outerWith(bad), false);
    assert.deepStrictEqual([r.nestedValid, r.nestedInvalid], [0, 1]);
  }
});
test('same-schema different content is not served from cache', () => {
  N.bejsonNestingCacheClear();
  N.bejsonNestingScan(outerWith(INNER));
  assert.strictEqual(N.bejsonNestingScan(outerWith(Object.assign({}, INNER, { Format_Creator: 'Someone' }))).nestedInvalid, 1);
});
test('error codes unchanged (130-139)', () => {
  assert.strictEqual(E.E_NESTING_INVALID_CELL, 130);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
