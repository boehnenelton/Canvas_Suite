// @bejson:mod id=bejson_state deps=bejson_core
/**
 * Library:         lib_bejson_Core_bejson_state.js
 * Family:          Core
 * RELATIONAL_ID:  e7bd51c3-8745-4d08-abac-c7c9dedfb13a
 * Module Purpose:  Application state with undo history kept in one BEJSON 105SF document (StateNode + History).
 * Format_Scope:    105SF only (single file; NOT MFDB)
 * Version:         3.0.0
 * Release_Version: 320
 * Date:            2026-12-09
 * Author:          Elton Boehnen
 * Format_Creator:  Elton Boehnen
 */
'use strict';

const {
  sf_core_define_field,
  sf_core_create_document,
  sf_core_add_record,
  sf_core_serialize,
} = require('./lib_bejson_Core_bejson_core');

class BEJSONState {
  constructor(schemaName = 'AppState', initialState = {}) {
    this.schemaName = schemaName;
    this.bejson = sf_core_create_document({
      StateNode: [
        sf_core_define_field('key', 'string'),
        sf_core_define_field('value', 'string'),
      ],
      History: [
        sf_core_define_field('timestamp', 'string'),
        sf_core_define_field('snapshot', 'string'),
      ],
    });
    this._state = Object.assign({}, initialState || {});
    this._historyIndex = -1;
    this._syncToBejson();
    this._saveHistory();
  }

  get state() { return this._state; }

  set(key, value) {
    this._state[key] = value;
    this._syncToBejson();
    this._saveHistory();
  }

  get(key, defaultValue = undefined) {
    return Object.prototype.hasOwnProperty.call(this._state, key) ? this._state[key] : defaultValue;
  }

  _syncToBejson() {
    this.bejson.Values_StateNode = [];
    for (const [k, v] of Object.entries(this._state)) {
      sf_core_add_record(this.bejson, 'StateNode', { key: String(k), value: JSON.stringify(v) });
    }
  }

  _saveHistory() {
    const snapshot = JSON.stringify(this._state);
    const timestamp = new Date().toISOString();
    sf_core_add_record(this.bejson, 'History', { timestamp, snapshot });
    this._historyIndex = this.bejson.Values_History.length - 1;
  }

  undo() {
    const rows = this.bejson.Values_History || [];
    if (this._historyIndex <= 0) return false;
    this._historyIndex -= 1;
    this._state = JSON.parse(rows[this._historyIndex][2]);
    this._syncToBejson();
    return true;
  }

  exportBejson() {
    return sf_core_serialize(this.bejson);
  }
}

module.exports = { BEJSONState };
