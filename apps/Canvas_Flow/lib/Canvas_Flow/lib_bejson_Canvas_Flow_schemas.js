/**
 * Library:        lib_bejson_Canvas_Flow_schemas.js
 * Family:         Canvas_Flow
 * Description:    Authoritative BEJSON 105a and MFDB Schema Definitions,
 *                 Field Maps, and Record Builders for Canvas Flow Models.
 * Version:        1.0.0
 * Release_Version: 320
 * Date Created:   2026-11-22
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  5a7e9123-bc44-4e12-8877-3a1b4c9e5521
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

(function () {
  const Core = (typeof require !== 'undefined')
    ? require('../../../../core/bejson/lib_bejson_Core_bejson_core.js')
    : (typeof window !== 'undefined' ? (window.BEJSON_CORE || window.BEJSON) : null);

  // ---------------------------------------------------------------------------
  // 1. Authoritative Schema Field Arrays
  // ---------------------------------------------------------------------------
  const FLOW_NODE_FIELDS = [
    { name: 'node_id',            type: 'integer', field_uuid: '2725b3e5-850f-44d3-a4f3-05e95b722cda' },
    { name: 'node_uuid',          type: 'string', field_uuid: '13feaa70-4b90-437f-a5e8-7dc4092693d6' },
    { name: 'node_type',          type: 'string', field_uuid: 'c02dbf0e-c5f6-41cc-ae29-ab8ee3c89261' },
    { name: 'node_label',         type: 'string', field_uuid: 'b5296a4b-0996-44c2-a65a-175533b836c8' },
    { name: 'pos_cx',             type: 'number', field_uuid: '4749963b-fb72-4f0a-a84b-a6dc760bcfa8' },
    { name: 'pos_cy',             type: 'number', field_uuid: '72077369-444e-4c2d-aa9c-7edf95c86f04' },
    { name: 'size',               type: 'number', field_uuid: '453660ac-3953-4a13-a4e0-0e622476b470' },
    { name: 'z_index',            type: 'integer', field_uuid: '0d45d449-9bc5-425c-ab11-8b8f75b14b54' },
    { name: 'variable_name',      type: 'string', field_uuid: '7d1649bb-356e-461f-afdd-5aef972e71b9' },
    { name: 'variable_mode',      type: 'string', field_uuid: 'd0c5bbdf-5d30-4ec0-a4ae-d31d1fb0ec66' },
    { name: 'redirect_key',       type: 'string', field_uuid: '250461c8-7f29-43f6-a808-cd7b7a663380' },
    { name: 'stop_condition',     type: 'string', field_uuid: '0cc35705-505c-422e-a3bf-0eb410a41f79' },
    { name: 'preset_fields',      type: 'string', field_uuid: '2d75ff38-166d-43aa-ada2-7545241d128c' },
    { name: 'custom_fields',      type: 'string', field_uuid: '45ec5c3e-23f7-4246-a5d3-911d840ece28' },
    { name: 'loopback_target_id', type: 'integer', field_uuid: '0fc22a1d-29f5-43b1-abcd-5047ff221333' }
  ];

  const FLOW_CONNECTOR_FIELDS = [
    { name: 'connector_id',     type: 'integer', field_uuid: '40fe2416-01d0-423a-a6ee-e0e1ab336a3a' },
    { name: 'source_id',        type: 'integer', field_uuid: '70debfd7-eecf-44dc-a0f1-677d95b343c7' },
    { name: 'target_id',        type: 'integer', field_uuid: '8155c83f-c382-43cb-a4f1-af40df0f68b5' },
    { name: 'z_index',          type: 'integer', field_uuid: '75e704da-5d2c-4014-ab87-cc84948d18d4' },
    { name: 'anchor_cx',        type: 'number', field_uuid: 'bba8d4d7-4090-4be9-a9e8-c8b83c423e99' },
    { name: 'anchor_cy',        type: 'number', field_uuid: '0535f4df-0923-4ac4-a77a-e0aaf4a88cbd' },
    { name: 'branch_condition', type: 'string', field_uuid: '1247001c-328c-4356-ad7e-1a0ff5152e64' },
    { name: 'is_loopback',      type: 'boolean', field_uuid: '86de9bca-cb57-4cbd-a9cf-64614dfd836c' },
    { name: 'anchor_points',    type: 'string', field_uuid: 'a22ff2ad-362e-4e79-a8ad-92e87e937093' }
  ];

  const FLOW_TRACE_STEP_FIELDS = [
    { name: 'step_index',       type: 'integer' },
    { name: 'node_id',          type: 'integer' },
    { name: 'node_type',        type: 'string'  },
    { name: 'node_label',       type: 'string'  },
    { name: 'executed_action',  type: 'string'  },
    { name: 'variable_state',   type: 'string'  },
    { name: 'next_connector_id',type: 'integer' }
  ];

  const FLOW_META_FIELDS = [
    { name: 'flow_name',        type: 'string'  },
    { name: 'stage_width',      type: 'integer' },
    { name: 'stage_height',     type: 'integer' },
    { name: 'total_nodes',      type: 'integer' },
    { name: 'total_connectors', type: 'integer' },
    { name: 'created_at',       type: 'string'  },
    { name: 'updated_at',       type: 'string'  }
  ];

  // ---------------------------------------------------------------------------
  // 2. Field Map Cache Builders (O(1) lookups)
  // ---------------------------------------------------------------------------
  function buildFieldMap(fields) {
    if (Core && typeof Core.bejson_core_get_field_map === 'function') {
      return Core.bejson_core_get_field_map({ Fields: fields });
    }
    const map = {};
    for (let i = 0; i < fields.length; i++) {
      map[fields[i].name] = i;
    }
    return map;
  }

  const FIELD_MAP_CACHE = {
    nodes: buildFieldMap(FLOW_NODE_FIELDS),
    connectors: buildFieldMap(FLOW_CONNECTOR_FIELDS),
    trace: buildFieldMap(FLOW_TRACE_STEP_FIELDS),
    meta: buildFieldMap(FLOW_META_FIELDS)
  };

  // ---------------------------------------------------------------------------
  // 3. Document Builders
  // ---------------------------------------------------------------------------
  function buildFlowNodeRecord(data = {}) {
    const stopCondStr = typeof data.stop_condition === 'string'
      ? data.stop_condition
      : JSON.stringify(data.stop_condition || { type: 'always', variableName: '', targetValue: '', maxTimeMs: 0 });
    const presetStr = typeof data.preset_fields === 'string'
      ? data.preset_fields
      : JSON.stringify(Array.isArray(data.preset_fields) ? data.preset_fields : []);
    const customStr = typeof data.custom_fields === 'string'
      ? data.custom_fields
      : JSON.stringify(Array.isArray(data.custom_fields) ? data.custom_fields : []);

    return [
      Number.isInteger(data.node_id) ? data.node_id : 0,
      data.node_uuid || '',
      data.node_type || 'shape',
      data.node_label || '',
      Number.isFinite(data.pos_cx) ? data.pos_cx : 0,
      Number.isFinite(data.pos_cy) ? data.pos_cy : 0,
      Number.isFinite(data.size) ? data.size : 64,
      Number.isInteger(data.z_index) ? data.z_index : 2,
      data.variable_name || '',
      data.variable_mode || '',
      data.redirect_key || '',
      stopCondStr,
      presetStr,
      customStr,
      Number.isInteger(data.loopback_target_id) ? data.loopback_target_id : 0
    ];
  }

  function buildFlowConnectorRecord(data = {}) {
    const anchorPtsStr = typeof data.anchor_points === 'string'
      ? data.anchor_points
      : JSON.stringify(Array.isArray(data.anchor_points) ? data.anchor_points : []);
    return [
      Number.isInteger(data.connector_id) ? data.connector_id : 0,
      Number.isInteger(data.source_id) ? data.source_id : 0,
      Number.isInteger(data.target_id) ? data.target_id : 0,
      Number.isInteger(data.z_index) ? data.z_index : 1,
      Number.isFinite(data.anchor_cx) ? data.anchor_cx : 0,
      Number.isFinite(data.anchor_cy) ? data.anchor_cy : 0,
      data.branch_condition || '',
      Boolean(data.is_loopback),
      anchorPtsStr
    ];
  }

  function buildFlowMetaDocument(meta = {}) {
    const now = new Date().toISOString();
    return {
      Format: 'BEJSON',
      Format_Version: '105a',
      Format_Creator: 'Elton Boehnen',
      Records_Type: ['flow_meta'],
      Fields: FLOW_META_FIELDS,
      Values: [
        [
          meta.flow_name || 'untitled_flow',
          meta.stage_width || 1280,
          meta.stage_height || 720,
          meta.total_nodes || 0,
          meta.total_connectors || 0,
          meta.created_at || now,
          meta.updated_at || now
        ]
      ]
    };
  }

  const FlowSchemasExports = {
    VERSION: '1.1.0',
    FLOW_NODE_FIELDS: FLOW_NODE_FIELDS,
    FLOW_CONNECTOR_FIELDS: FLOW_CONNECTOR_FIELDS,
    FLOW_TRACE_STEP_FIELDS: FLOW_TRACE_STEP_FIELDS,
    FLOW_META_FIELDS: FLOW_META_FIELDS,
    FIELD_MAP_CACHE: FIELD_MAP_CACHE,
    buildFieldMap: buildFieldMap,
    buildFlowNodeRecord: buildFlowNodeRecord,
    buildFlowConnectorRecord: buildFlowConnectorRecord,
    buildFlowMetaDocument: buildFlowMetaDocument
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = FlowSchemasExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_FLOW_SCHEMAS = FlowSchemasExports;
  }
})();
