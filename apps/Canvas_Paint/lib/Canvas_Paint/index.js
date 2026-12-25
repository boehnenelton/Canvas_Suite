/**
 * Library:        index.js
 * Family:         Canvas_Paint
 * Description:    CommonJS facade exporting all Canvas_Paint modules (single-frame + animation + Graphics 105a bridge).
 * Version:        1.2.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  1a7d39e5-82c1-4b3a-9f14-6e2b8c4a0d78
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

module.exports = {
  Schemas: require('./lib_bejson_Canvas_Paint_schemas.js'),
  Validator: require('./lib_bejson_Canvas_Paint_validator.js'),
  Brushes: require('./lib_bejson_Canvas_Paint_brushes.js'),
  Font: require('./lib_bejson_Canvas_Paint_font.js'),
  PngCodec: require('./lib_bejson_Canvas_Paint_png.js'),
  GifCodec: require('./lib_bejson_Canvas_Paint_gif.js'),
  Core: require('./lib_bejson_Canvas_Paint_core.js'),
  AnimCore: require('./lib_bejson_Canvas_Paint_anim.js'),
  GraphicsBridge: require('./lib_bejson_Canvas_Paint_graphics_bridge.js')
};
