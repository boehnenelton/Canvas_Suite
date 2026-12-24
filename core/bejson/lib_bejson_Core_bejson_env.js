// @bejson:mod id=bejson_env
/**
 * Library:         lib_bejson_Core_bejson_env.js
 * Family:          Core
 * Description:     Dynamic DEFINITIONS_FILE environment variable loader and ENV: pointer resolver for Node.js.
 * Version:         1.0.0
 * Release_Version: 320
 * Date:            2026-11-24
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * RELATIONAL_ID:   d639d144-84ab-4729-b167-7b5bb47df7ca
 * License:         PolyForm-Noncommercial-1.0.0
 */
"use strict";
const fs = require("fs");
const path = require("path");

function resolve_path(inputPath) {
  if (!inputPath || typeof inputPath !== "string") return inputPath;
  if (inputPath.startsWith("ENV:")) {
    const key = inputPath.slice(4).trim();
    return process.env[key] || inputPath;
  }
  return path.resolve(inputPath);
}

function load_definitions(defFile) {
  const target = defFile || process.env.DEFINITIONS_FILE;
  if (!target || !fs.existsSync(target)) return {};
  try {
    const doc = JSON.parse(fs.readFileSync(target, "utf8"));
    const out = {};
    if (Array.isArray(doc.Values)) {
      for (const row of doc.Values) {
        if (Array.isArray(row) && row.length >= 2) out[String(row[0])] = String(row[1]);
      }
    }
    return out;
  } catch (_err) {
    return {};
  }
}

module.exports = { resolve_path, load_definitions };
