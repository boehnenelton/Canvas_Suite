// @bejson:mod id=bejson_path_guard
/**
 * Library:         lib_bejson_Core_bejson_path_guard.js
 * Family:          Core
 * Description:     Path confinement guard preventing root escape, symlink traversal, and null-byte injection in Node.js.
 * Version:         1.1.0
 * Release_Version: 320
 * Date:            2026-12-14
 * Author:          Elton Boehnen · boehnenelton2024@gmail.com · boehnenelton2024.pages.dev · github.com/boehnenelton
 * RELATIONAL_ID:   5c2aed3b-d2cb-4f71-9d18-9bb7be9eaa1f
 * License:         PolyForm-Noncommercial-1.0.0
 */
"use strict";
const fs = require("fs");
const path = require("path");

function _resolveRealWithAncestors(targetPath) {
  const abs = path.resolve(targetPath);
  const tail = [];
  let cur = abs;
  while (true) {
    try {
      return path.join(fs.realpathSync(cur), ...tail.reverse());
    } catch (_) {
      try {
        const st = fs.lstatSync(cur);
        if (st.isSymbolicLink()) {
          const linkTarget = fs.readlinkSync(cur);
          const next = path.resolve(path.dirname(cur), linkTarget);
          return _resolveRealWithAncestors(path.join(next, ...tail.reverse()));
        }
      } catch (_lstatErr) {}
      const parent = path.dirname(cur);
      if (parent === cur) {
        return path.join(cur, ...tail.reverse());
      }
      tail.push(path.basename(cur));
      cur = parent;
    }
  }
}

function bejson_path_guard_is_within_root(candidatePath, rootDir) {
  if (!candidatePath || !rootDir || String(candidatePath).includes("\0") || String(rootDir).includes("\0")) return false;
  try {
    const realRoot = _resolveRealWithAncestors(rootDir);
    const resolvedCandidate = path.resolve(realRoot, candidatePath);
    const realCandidate = _resolveRealWithAncestors(resolvedCandidate);
    const rel = path.relative(realRoot, realCandidate);
    return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
  } catch (_err) {
    return false;
  }
}

function bejson_path_guard_resolve_confined(candidatePath, rootDir) {
  if (!bejson_path_guard_is_within_root(candidatePath, rootDir)) {
    throw new Error(`[E_PATH_ESCAPE] Candidate path escapes root directory: ${candidatePath}`);
  }
  const realRoot = _resolveRealWithAncestors(rootDir);
  return _resolveRealWithAncestors(path.resolve(realRoot, candidatePath));
}

module.exports = {
  bejson_path_guard_is_within_root,
  bejson_path_guard_resolve_confined
};
