#!/usr/bin/env node
/**
 * Script Name:    diagrammer_render_cli.js
 * Family:         Canvas_Diagrammer
 * Description:    Standalone 49-column CLI renderer for Canvas_Diagrammer.
 *                 Validates a BEJSON 105 / MFDB-140 diagram schema file and compiles
 *                 it into a single self-contained HTML file component.
 * Version:        1.0.0
 * Date Created:   2026-12-08
 * Author:         Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * Format_Creator: Elton Boehnen
 * RELATIONAL_ID:  5a7e29c1-3f04-4b88-9c61-2d84f6a0e319
 * License:        PolyForm Noncommercial License 1.0.0 (PolyForm-Noncommercial-1.0.0)
 */

'use strict';

const path = require('path');
const Renderer = require('./lib_bejson_Canvas_Diagrammer_renderer.js');

const DIVIDER_49 = '='.repeat(49);
const EXIT_OK = 0;
const EXIT_OP_ERROR = 1;
const EXIT_SYNTAX_ERROR = 2;

function clamp49(text) {
  const s = String(text || '');
  return s.length <= 49 ? s : s.slice(0, 46) + '...';
}

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        flags[key] = next;
        i++;
      } else {
        flags[key] = true;
      }
    } else if (a === '-h') {
      flags.help = true;
    } else if (a === '-v') {
      flags.version = true;
    } else if (a === '-o' && argv[i + 1]) {
      flags.out = argv[++i];
    } else {
      positional.push(a);
    }
  }
  return { positional, flags };
}

function printHelp() {
  const lines = [
    DIVIDER_49,
    'CANVAS DIAGRAMMER HTML COMPONENT RENDERER CLI',
    DIVIDER_49,
    'USAGE:',
    '  node diagrammer_render_cli.js <schema.bejson>',
    '    [--out <output.html>]',
    '    [--title <diagram title>]',
    '    [--theme dark|light]',
    '    [--fragment]',
    '    [--version] [--help]',
    DIVIDER_49
  ];
  process.stdout.write(lines.join('\n') + '\n');
}

function main(argv) {
  const args = Array.isArray(argv) ? argv : process.argv.slice(2);
  const { positional, flags } = parseArgs(args);

  if (flags.help || args.length === 0) {
    printHelp();
    return EXIT_OK;
  }
  if (flags.version) {
    process.stdout.write(`diagrammer_render_cli v${Renderer.VERSION}\n`);
    return EXIT_OK;
  }

  const inputFile = flags.file || positional[0];
  if (!inputFile) {
    process.stderr.write(clamp49('[X] missing input schema path') + '\n');
    return EXIT_SYNTAX_ERROR;
  }

  try {
    const res = Renderer.renderDiagramFileToHtml(inputFile, flags.out || null, {
      title: flags.title || undefined,
      theme: flags.theme || undefined,
      fragment: Boolean(flags.fragment)
    });
    process.stdout.write(DIVIDER_49 + '\n');
    process.stdout.write(clamp49(`[✓] RENDERED: ${path.basename(res.outputPath)}`) + '\n');
    process.stdout.write(clamp49(`SHAPES: ${res.shapeCount} | LINES: ${res.lineCount} | TERR: ${res.territoryCount || 0}`) + '\n');
    process.stdout.write(clamp49(`BYTES:  ${res.bytes}`) + '\n');
    process.stdout.write(DIVIDER_49 + '\n');
    return EXIT_OK;
  } catch (err) {
    process.stderr.write(clamp49(`[X] ${String(err.message || err)}`) + '\n');
    return EXIT_OP_ERROR;
  }
}

if (require.main === module) {
  process.exit(main(process.argv.slice(2)));
}

module.exports = { main };
