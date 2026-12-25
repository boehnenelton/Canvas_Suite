/**
 * Library:        lib_bejson_Canvas_Paint_png.js
 * Family:         Canvas_Paint
 * Description:    Zero-dependency pure-JS PNG encoder (Node.js stdlib zlib) that
 *                 translates BEJSON positional pixel integer grids (0..9) into
 *                 standards-compliant 24-bit RGB PNG buffers with optional
 *                 nearest-neighbor integer scaling.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  2b6a18c3-f491-4c7d-b831-0e9f77a41d44
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const zlib = (typeof require !== 'undefined') ? require('zlib') : null;
  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  // Precompute standard IEEE 802.3 CRC32 table for PNG chunk integrity
  const CRC_TABLE = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    CRC_TABLE[n] = c >>> 0;
  }

  function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) {
      c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    }
    return (c ^ 0xFFFFFFFF) >>> 0;
  }

  function makePngChunk(typeStr, dataBuf) {
    const typeBuf = Buffer.from(typeStr, 'ascii');
    const lenBuf = Buffer.alloc(4);
    lenBuf.writeUInt32BE(dataBuf.length, 0);
    const crcInput = Buffer.concat([typeBuf, dataBuf]);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(crc32(crcInput), 0);
    return Buffer.concat([lenBuf, typeBuf, dataBuf, crcBuf]);
  }

  /**
   * Encode a Canvas_Paint integer pixel grid (Values[y][x] in 0..9) to a 24-bit RGB PNG Buffer.
   */
  function encodePixelsToPngBuffer(pixels, width, height, scale) {
    if (!zlib || typeof Buffer === 'undefined') {
      throw new Error('Pure-JS PNG Buffer encoding requires Node.js zlib.');
    }
    const sc = Math.max(1, Math.min(32, Math.floor(Number(scale || 1))));
    const outW = width * sc;
    const outH = height * sc;
    const MAX_PNG_OUTPUT_PIXELS = 4096 * 4096; // 16.7M pixels (~50 MB raw RGB)
    if (!Number.isFinite(outW) || !Number.isFinite(outH) || outW <= 0 || outH <= 0 || (outW * outH) > MAX_PNG_OUTPUT_PIXELS) {
      throw new Error(`Scaled PNG dimensions ${outW}x${outH} exceed safe output pixel limit (${MAX_PNG_OUTPUT_PIXELS}).`);
    }

    // Build raw scanlines: 1 filter byte (0 = None) + outW * 3 RGB bytes per row
    const rowBytes = 1 + outW * 3;
    const raw = Buffer.alloc(rowBytes * outH);

    for (let y = 0; y < height; y++) {
      const srcRow = pixels[y];
      for (let sy = 0; sy < sc; sy++) {
        const outY = y * sc + sy;
        const rowOffset = outY * rowBytes;
        raw[rowOffset] = 0; // PNG Filter type 0 (None)
        let pos = rowOffset + 1;
        for (let x = 0; x < width; x++) {
          const entry = Schemas.PAINT_PALETTE[srcRow[x]] || Schemas.PAINT_PALETTE[0];
          const r = entry.rgb[0];
          const g = entry.rgb[1];
          const b = entry.rgb[2];
          for (let sx = 0; sx < sc; sx++) {
            raw[pos++] = r;
            raw[pos++] = g;
            raw[pos++] = b;
          }
        }
      }
    }

    const compressed = zlib.deflateSync(raw, { level: 6 });

    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(outW, 0);
    ihdr.writeUInt32BE(outH, 4);
    ihdr[8] = 8; // bit depth = 8
    ihdr[9] = 2; // color type = 2 (Truecolor RGB)
    ihdr[10] = 0; // compression = deflate
    ihdr[11] = 0; // filter = adaptive
    ihdr[12] = 0; // interlace = none

    return Buffer.concat([
      signature,
      makePngChunk('IHDR', ihdr),
      makePngChunk('IDAT', compressed),
      makePngChunk('IEND', Buffer.alloc(0))
    ]);
  }

  /**
   * Render a compact ASCII terminal preview of the integer pixel grid (maxWidth cols).
   */
  function renderAsciiPreview(pixels, width, height, maxWidth) {
    const capW = Math.max(8, Math.min(48, Math.floor(Number(maxWidth || 44))));
    const stepX = Math.max(1, Math.ceil(width / capW));
    const stepY = Math.max(1, stepX * 2); // terminal characters are ~2x taller than wide
    const lines = [];
    for (let y = 0; y < height; y += stepY) {
      let line = '';
      for (let x = 0; x < width; x += stepX) {
        const entry = Schemas.PAINT_PALETTE[pixels[y][x]] || Schemas.PAINT_PALETTE[0];
        line += entry.ascii;
      }
      lines.push(line);
    }
    return lines;
  }

  const PaintPngExports = {
    encodePixelsToPngBuffer: encodePixelsToPngBuffer,
    renderAsciiPreview: renderAsciiPreview
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintPngExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_PNG = PaintPngExports;
  }
})();
