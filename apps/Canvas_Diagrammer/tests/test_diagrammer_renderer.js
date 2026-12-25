#!/usr/bin/env node
/**
 * Test Suite:     test_diagrammer_renderer.js
 * Family:         Canvas_Diagrammer
 * Description:    Verifies single-file HTML component rendering via both the
 *                 standalone diagrammer_render_cli.js and diagrammer_cli.js Render-Html.
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const root = path.resolve(__dirname, '..');
const renderCli = path.join(root, 'lib', 'Canvas_Diagrammer', 'diagrammer_render_cli.js');
const mainCli = path.join(root, 'lib', 'Canvas_Diagrammer', 'diagrammer_cli.js');
const Renderer = require(path.join(root, 'lib', 'Canvas_Diagrammer', 'lib_bejson_Canvas_Diagrammer_renderer.js'));
const sampleSchema = path.join(root, 'dev', 'core_validator_imports.mfdb132.bejson');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cdiag_render_test_'));

try {
  console.log('--- Starting Canvas Diagrammer CLI HTML Renderer Test Suite ---');

  // 1. Standalone CLI full single-file HTML
  const outHtml = path.join(tmpDir, 'core_validator_imports.html');
  const stdout1 = execFileSync(process.execPath, [
    renderCli, sampleSchema, '--out', outHtml, '--title', 'Core Validator Imports'
  ], { encoding: 'utf8' });
  assert(stdout1.includes('RENDERED:'), 'Expected RENDERED confirmation in CLI output');
  assert(fs.existsSync(outHtml), 'Expected output HTML file to exist');

  const html = fs.readFileSync(outHtml, 'utf8');
  assert(html.startsWith('<!DOCTYPE html>'), 'Full mode must start with <!DOCTYPE html>');
  assert(html.includes('class="w-diag-comp"'), 'Must include Portable Widget root');
  assert(html.includes('data-wdiag-tab="diagram"'), 'Must include Diagram tab');
  assert(html.includes('data-wdiag-tab="schema"'), 'Must include Description & Schema tab');
  assert(html.includes('data-wdiag-tab="about"'), 'Must include About tab');
  assert(html.includes('Elton Boehnen'), 'Must include Elton Boehnen attribution');
  assert(html.includes('Core_bejson_validator'), 'Must include diagram shape labels');
  assert(html.includes('clampPan()'), 'Must include viewport centerpoint pan lock');
  assert(html.includes('data-wdiag-act="screenshot"'), 'Must include Screenshot button');
  assert(!/https?:\/\/cdn\./i.test(html), 'Must have zero external CDN dependencies');
  console.log('✓ Standalone diagrammer_render_cli.js full HTML export passed.');

  // 2. Fragment mode
  const outFrag = path.join(tmpDir, 'fragment.html');
  execFileSync(process.execPath, [
    renderCli, sampleSchema, '--out', outFrag, '--fragment', '--theme', 'dark'
  ], { encoding: 'utf8' });
  const frag = fs.readFileSync(outFrag, 'utf8');
  assert(frag.startsWith('<div class="w-diag-comp"'), 'Fragment mode must start with <div class="w-diag-comp"');
  assert(frag.includes('data-theme="dark"'), 'Theme override must apply to fragment');
  assert(!frag.includes('<!DOCTYPE html>'), 'Fragment mode must omit DOCTYPE shell');
  console.log('✓ Standalone diagrammer_render_cli.js --fragment & --theme passed.');

  // 3. Loaded-Chamber diagrammer_cli.js Render-Html integration
  const outMain = path.join(tmpDir, 'via_main_cli.html');
  const stdout2 = execFileSync(process.execPath, [
    mainCli, 'Render-Html', '--file', sampleSchema, '--out', outMain
  ], { encoding: 'utf8' });
  assert(stdout2.includes('RENDERED HTML:'), 'Expected RENDERED HTML confirmation from diagrammer_cli.js');
  assert(fs.existsSync(outMain), 'Expected output HTML from diagrammer_cli.js Render-Html');
  console.log('✓ diagrammer_cli.js Render-Html command passed.');

  // 4. Direct API verification
  const pkg = JSON.parse(fs.readFileSync(sampleSchema, 'utf8'));
  const model = Renderer.extractDiagramModel(pkg);
  assert.strictEqual(model.shapes.length, 9, 'Expected 9 shapes in sample diagram');
  assert.strictEqual(model.lines.length, 8, 'Expected 8 lines in sample diagram');
  console.log('✓ Renderer.extractDiagramModel schema extraction passed.');

  console.log('--- All Canvas Diagrammer CLI HTML Renderer Tests Passed Successfully! ---');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
