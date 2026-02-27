#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const OUT_DIR = path.join(ROOT, "public");
const STATIC_ENTRIES = ["index.html", "favicon.ico", "app.js", "src", "assets", "data"];

function ensureCleanOutput() {
  fs.rmSync(OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

function copyEntry(entry) {
  const src = path.join(ROOT, entry);
  if (!fs.existsSync(src)) return;

  const dest = path.join(OUT_DIR, entry);
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.cpSync(src, dest, { recursive: true });
    return;
  }
  fs.copyFileSync(src, dest);
}

function main() {
  ensureCleanOutput();
  for (const entry of STATIC_ENTRIES) copyEntry(entry);
  console.log(`Prepared static output in ${path.relative(ROOT, OUT_DIR)}`);
}

main();
