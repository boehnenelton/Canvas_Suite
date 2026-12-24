/**
 * Module:         apps/Canvas_Flow/config/canvas_core_config.js
 * Description:    BEJSON 105a dynamic launch configuration for Canvas_Flow.
 *                 Mirrors apps/Canvas_Flow/config/canvas_core_config.105a.bejson
 *                 for zero-CORS file:// browser execution and Node.js parity.
 *                 Declares active core canvas settings on launch via core/canvas_core_launcher.js.
 */

(function () {
  'use strict';

  const CONFIG_DOC = {
  "Format": "BEJSON",
  "Format_Version": "105a",
  "Format_Creator": "Elton Boehnen",
  "Records_Type": [
    "Canvas_Core_Launch_Config"
  ],
  "Fields": [
    {
      "name": "App_Id",
      "type": "string",
      "field_uuid": "51050000-0001-4000-8000-000000000001"
    },
    {
      "name": "Default_Db_Name",
      "type": "string",
      "field_uuid": "51050000-0002-4000-8000-000000000001"
    },
    {
      "name": "Canvas_Mode",
      "type": "integer",
      "field_uuid": "51050000-0003-4000-8000-000000000001"
    },
    {
      "name": "World_Width",
      "type": "integer",
      "field_uuid": "51050000-0004-4000-8000-000000000001"
    },
    {
      "name": "World_Height",
      "type": "integer",
      "field_uuid": "51050000-0005-4000-8000-000000000001"
    },
    {
      "name": "Page_Width",
      "type": "integer",
      "field_uuid": "51050000-0006-4000-8000-000000000001"
    },
    {
      "name": "Page_Height",
      "type": "integer",
      "field_uuid": "51050000-0007-4000-8000-000000000001"
    },
    {
      "name": "Page_Cols",
      "type": "integer",
      "field_uuid": "51050000-0008-4000-8000-000000000001"
    },
    {
      "name": "Page_Rows",
      "type": "integer",
      "field_uuid": "51050000-0009-4000-8000-000000000001"
    },
    {
      "name": "Strict_Import",
      "type": "boolean",
      "field_uuid": "51050000-0010-4000-8000-000000000001"
    },
    {
      "name": "Show_Grid",
      "type": "boolean",
      "field_uuid": "51050000-0011-4000-8000-000000000001"
    },
    {
      "name": "Snap_To_Grid",
      "type": "boolean",
      "field_uuid": "51050000-0012-4000-8000-000000000001"
    },
    {
      "name": "Snap_Size",
      "type": "integer",
      "field_uuid": "51050000-0013-4000-8000-000000000001"
    },
    {
      "name": "Behtml_Lanes",
      "type": "integer",
      "field_uuid": "51050000-0014-4000-8000-000000000001"
    },
    {
      "name": "Behtml_Ry",
      "type": "integer",
      "field_uuid": "51050000-0015-4000-8000-000000000001"
    },
    {
      "name": "Allow_Query_Overrides",
      "type": "boolean",
      "field_uuid": "51050000-0016-4000-8000-000000000001"
    },
    {
      "name": "Allow_Storage_Overrides",
      "type": "boolean",
      "field_uuid": "51050000-0017-4000-8000-000000000001"
    },
    {
      "name": "Declare_On_Launch",
      "type": "boolean",
      "field_uuid": "51050000-0018-4000-8000-000000000001"
    },
    {
      "name": "Step_Interval_Ms",
      "type": "integer",
      "field_uuid": "51050000-0019-4000-8000-000000000001"
    }
  ],
  "Values": [
    [
      "5105ffff-0001-4000-8000-000000000001",
      "Canvas_Flow",
      "untitled_flow",
      2,
      2560,
      1440,
      1280,
      720,
      2,
      2,
      true,
      false,
      true,
      32,
      8,
      32,
      true,
      true,
      true,
      350
    ]
  ]
};

  if (typeof window !== 'undefined') {
    window.BEJSON_APP_CANVAS_CONFIG = CONFIG_DOC;
  }
  if (typeof module !== 'undefined' && typeof module.exports !== 'undefined') {
    module.exports = CONFIG_DOC;
  }
})();
