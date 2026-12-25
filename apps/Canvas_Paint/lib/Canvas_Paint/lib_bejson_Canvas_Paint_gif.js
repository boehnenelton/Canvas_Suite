/**
 * Library:        lib_bejson_Canvas_Paint_gif.js
 * Family:         Canvas_Paint
 * Description:    Zero-dependency pure-JS Animated GIF89a encoder for Canvas_Paint.
 *                 Uses a 4-bit (16-entry) Global Color Table mapped 1:1 to the
 *                 canonical 0-9 palette, LZW compression, Netscape 2.0 loop
 *                 extension, and exact per-frame millisecond time delays.
 * Version:        1.0.0
 * Date Created:   2026-12-17
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  e1a4c9b2-7f30-4d88-9c12-5a7b2e0d4f81
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

(function () {
  'use strict';

  const Schemas = (typeof require !== 'undefined')
    ? require('./lib_bejson_Canvas_Paint_schemas.js')
    : (typeof window !== 'undefined' ? window.BEJSON_CANVAS_PAINT_SCHEMAS : null);

  const MAX_OUTPUT_PIXELS_PER_FRAME = 4096 * 4096;

  function writeU16LE(arr, val) {
    const v = Math.max(0, Math.min(65535, Math.floor(val)));
    arr.push(v & 0xFF, (v >>> 8) & 0xFF);
  }

  /**
   * Standard GIF LZW encoder for minCodeSize = 4 (16-color indexed table).
   * Returns an array of GIF sub-block bytes terminated by 0x00.
   */
  function lzwEncode(indices, minCodeSize) {
    const clearCode = 1 << minCodeSize;
    const eoiCode = clearCode + 1;
    let codeSize = minCodeSize + 1;
    let nextCode = eoiCode + 1;

    let dict = new Map();
    function resetDict() {
      dict.clear();
      codeSize = minCodeSize + 1;
      nextCode = eoiCode + 1;
    }

    const outBytes = [];
    let bitBuf = 0;
    let bitCount = 0;

    function emitCode(code) {
      bitBuf |= (code << bitCount);
      bitCount += codeSize;
      while (bitCount >= 8) {
        outBytes.push(bitBuf & 0xFF);
        bitBuf >>>= 8;
        bitCount -= 8;
      }
    }

    emitCode(clearCode);

    if (indices.length > 0) {
      let prefix = indices[0];
      for (let i = 1; i < indices.length; i++) {
        const k = indices[i];
        const key = (prefix << 8) | k;
        const found = dict.get(key);
        if (found !== undefined) {
          prefix = found;
        } else {
          emitCode(prefix);
          if (nextCode < 4096) {
            dict.set(key, nextCode++);
            if (nextCode > (1 << codeSize) && codeSize < 12) {
              codeSize++;
            }
          } else {
            emitCode(clearCode);
            resetDict();
          }
          prefix = k;
        }
      }
      emitCode(prefix);
    }

    emitCode(eoiCode);
    if (bitCount > 0) {
      outBytes.push(bitBuf & 0xFF);
    }

    // Wrap into GIF sub-blocks (max 255 bytes each) + 0x00 terminator
    const blocks = [];
    let pos = 0;
    while (pos < outBytes.length) {
      const chunkLen = Math.min(255, outBytes.length - pos);
      blocks.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) {
        blocks.push(outBytes[pos++]);
      }
    }
    blocks.push(0x00);
    return blocks;
  }

  /**
   * Encode an array of animation frames ({ pixels, delayMs }) into a GIF89a Buffer.
   * Options: { width, height, loopCount: 0 (infinite) | N, scale: 1..16 }
   */
  function encodeAnimationToGifBuffer(frames, width, height, options) {
    // Supports both Node.js Buffer and Browser Uint8Array
    if (!Array.isArray(frames) || frames.length === 0) {
      throw new Error('Animation must have at least 1 frame to export GIF.');
    }
    const opts = options || {};
    if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 65535 || height > 65535) {
      throw new Error(`Invalid GIF dimensions: ${width}x${height} (must be positive integers 1..65535).`);
    }
    const rawScale = (opts.scale === undefined || opts.scale === null) ? 1 : Number(opts.scale);
    if (!Number.isFinite(rawScale) || rawScale < 1) {
      throw new Error(`Invalid GIF scale: ${opts.scale} (must be a finite number >= 1).`);
    }
    const sc = Math.max(1, Math.min(16, Math.floor(rawScale)));
    const outW = width * sc;
    const outH = height * sc;
    if (outW > 65535 || outH > 65535 || outW * outH > MAX_OUTPUT_PIXELS_PER_FRAME) {
      throw new Error(`Scaled GIF dimensions ${outW}x${outH} exceed safe output pixel limit.`);
    }
    const loopCount = (opts.loopCount !== undefined && Number.isInteger(Number(opts.loopCount)) && Number(opts.loopCount) >= 0)
      ? Math.min(65535, Number(opts.loopCount))
      : 0;

    const bytes = [];

    // 1. GIF89a Header
    bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61); // "GIF89a"

    // 2. Logical Screen Descriptor
    writeU16LE(bytes, outW);
    writeU16LE(bytes, outH);
    // Packed byte: GCT flag=1 (0x80), ColorRes=7 (0x70), Sort=0, GCT size=3 -> 2^(3+1)=16 entries (0x03)
    bytes.push(0xF3);
    bytes.push(0x00); // Background color index = 0 (White)
    bytes.push(0x00); // Pixel aspect ratio

    // 3. Global Color Table (16 RGB triplets = 48 bytes; indices 0..9 from PAINT_PALETTE, 10..15 padded white)
    for (let i = 0; i < 16; i++) {
      const entry = Schemas.PAINT_PALETTE[i];
      if (entry) {
        bytes.push(entry.rgb[0], entry.rgb[1], entry.rgb[2]);
      } else {
        bytes.push(255, 255, 255);
      }
    }

    // 4. Netscape 2.0 Application Extension for looping (when > 1 frame)
    if (frames.length > 1) {
      bytes.push(
        0x21, 0xFF, 0x0B,
        0x4E, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2E, 0x30, // "NETSCAPE2.0"
        0x03, 0x01
      );
      writeU16LE(bytes, loopCount);
      bytes.push(0x00);
    }

    const minCodeSize = 4;
    const flatBuf = new Uint8Array(outW * outH);

    // 5. Encode each frame
    for (let f = 0; f < frames.length; f++) {
      const frame = frames[f];
      const delayMs = Math.max(10, Math.min(600000, Math.floor(Number(frame.delayMs || 100))));
      const delayCs = Math.max(1, Math.round(delayMs / 10)); // GIF delay is in centiseconds (1/100s)

      // Graphic Control Extension (8 bytes)
      bytes.push(0x21, 0xF9, 0x04);
      bytes.push(0x04); // Disposal method = 1 (do not dispose), no transparency
      writeU16LE(bytes, delayCs);
      bytes.push(0x00); // Transparent color index (unused)
      bytes.push(0x00); // Block terminator

      // Image Descriptor (10 bytes)
      bytes.push(0x2C);
      writeU16LE(bytes, 0);    // Left
      writeU16LE(bytes, 0);    // Top
      writeU16LE(bytes, outW); // Width
      writeU16LE(bytes, outH); // Height
      bytes.push(0x00);        // No local color table, not interlaced

      // Flatten scaled pixels into flatBuf
      const px = frame.pixels;
      let idx = 0;
      for (let y = 0; y < height; y++) {
        const row = px[y];
        for (let sy = 0; sy < sc; sy++) {
          for (let x = 0; x < width; x++) {
            const c = (row[x] >= 0 && row[x] <= 9) ? row[x] : 0;
            for (let sx = 0; sx < sc; sx++) {
              flatBuf[idx++] = c;
            }
          }
        }
      }

      // Image Data: LZW Minimum Code Size + Sub-blocks
      bytes.push(minCodeSize);
      const lzwBlocks = lzwEncode(flatBuf, minCodeSize);
      for (let b = 0; b < lzwBlocks.length; b++) {
        bytes.push(lzwBlocks[b]);
      }
    }

    // 6. GIF Trailer
    bytes.push(0x3B);
    return (typeof Buffer !== 'undefined') ? Buffer.from(bytes) : new Uint8Array(bytes);
  }

  const PaintGifExports = {
    encodeAnimationToGifBuffer: encodeAnimationToGifBuffer
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = PaintGifExports;
  }
  if (typeof window !== 'undefined') {
    window.BEJSON_CANVAS_PAINT_GIF = PaintGifExports;
  }
})();
