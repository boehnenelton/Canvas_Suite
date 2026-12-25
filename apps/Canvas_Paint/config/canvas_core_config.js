/**
 * Dynamic Canvas Core Launch Configuration (BEJSON 105a mirror)
 * App: Canvas_Paint (Release_Version 320)
 */
(function () {
  'use strict';
  const CONFIG_DOC = {
    "Format": "BEJSON",
    "Format_Version": "105a",
    "Format_Creator": "Elton Boehnen",
    "Schema_Name": "Canvas_Core_Launch_Config",
    "Release_Version": 320,
    "Records_Type": [
      "Canvas_Core_Launch_Config"
    ],
    "Fields": [
      { "name": "App_Id", "type": "string", "field_uuid": "c1d2e3f4-0001-4000-8000-000000000001" },
      { "name": "Default_Db_Name", "type": "string", "field_uuid": "c1d2e3f4-0002-4000-8000-000000000002" },
      { "name": "Canvas_Mode", "type": "integer", "field_uuid": "c1d2e3f4-0003-4000-8000-000000000003" },
      { "name": "World_Width", "type": "integer", "field_uuid": "c1d2e3f4-0004-4000-8000-000000000004" },
      { "name": "World_Height", "type": "integer", "field_uuid": "c1d2e3f4-0005-4000-8000-000000000005" },
      { "name": "Page_Width", "type": "integer", "field_uuid": "c1d2e3f4-0006-4000-8000-000000000006" },
      { "name": "Page_Height", "type": "integer", "field_uuid": "c1d2e3f4-0007-4000-8000-000000000007" },
      { "name": "Page_Cols", "type": "integer", "field_uuid": "c1d2e3f4-0008-4000-8000-000000000008" },
      { "name": "Page_Rows", "type": "integer", "field_uuid": "c1d2e3f4-0009-4000-8000-000000000009" },
      { "name": "Strict_Import", "type": "boolean", "field_uuid": "c1d2e3f4-0010-4000-8000-000000000010" },
      { "name": "Show_Grid", "type": "boolean", "field_uuid": "c1d2e3f4-0011-4000-8000-000000000011" },
      { "name": "Snap_To_Grid", "type": "boolean", "field_uuid": "c1d2e3f4-0012-4000-8000-000000000012" },
      { "name": "Snap_Size", "type": "integer", "field_uuid": "c1d2e3f4-0013-4000-8000-000000000013" },
      { "name": "Behtml_Lanes", "type": "integer", "field_uuid": "c1d2e3f4-0015-4000-8000-000000000015" },
      { "name": "Behtml_Ry", "type": "integer", "field_uuid": "c1d2e3f4-0016-4000-8000-000000000016" },
      { "name": "Allow_Query_Overrides", "type": "boolean", "field_uuid": "c1d2e3f4-0019-4000-8000-000000000019" },
      { "name": "Allow_Storage_Overrides", "type": "boolean", "field_uuid": "c1d2e3f4-0020-4000-8000-000000000020" },
      { "name": "Declare_On_Launch", "type": "boolean", "field_uuid": "c1d2e3f4-0021-4000-8000-000000000021" },
      { "name": "Default_Width", "type": "integer", "field_uuid": "c1d2e3f4-0030-4000-8000-000000000030" },
      { "name": "Default_Height", "type": "integer", "field_uuid": "c1d2e3f4-0031-4000-8000-000000000031" },
      { "name": "Default_Delay_Ms", "type": "integer", "field_uuid": "c1d2e3f4-0032-4000-8000-000000000032" }
    ],
    "Values": [
      [
        "f1a2b3c4-1001-4000-8000-000000000001",
        "Canvas_Paint",
        "untitled_paint",
        1,
        2560,
        1440,
        1280,
        720,
        1,
        1,
        true,
        true,
        false,
        32,
        8,
        32,
        true,
        true,
        true,
        64,
        64,
        120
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
