#!/usr/bin/env node
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const screenshotsRoot = path.join(root, "cypress", "screenshots");
const baselineRoot = path.join(root, "cypress", "visual-baseline", "auth");
const reportRoot = path.join(root, "cypress", "visual-report", "auth");

const target = process.argv[2] || process.env.AUTH_VISUAL_TARGET || "live";
const updateBaseline = process.argv.includes("--update") || process.env.UPDATE_BASELINE === "1";
const thresholdPct = Number(process.env.AUTH_VISUAL_THRESHOLD_PCT || "1.5");

const names = [`auth-${target}-desktop`, `auth-${target}-mobile`];

function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function findLatestScreenshot(name) {
  const suffix = `${name}.png`;
  const matches = walk(screenshotsRoot)
    .filter((f) => f.toLowerCase().endsWith(suffix.toLowerCase()))
    .map((f) => ({ file: f, mtimeMs: fs.statSync(f).mtimeMs }))
    .sort((a, b) => b.mtimeMs - a.mtimeMs);
  return matches[0]?.file || null;
}

function pngDimensions(buffer) {
  if (buffer.length < 24) return { width: null, height: null };
  const signature = buffer.subarray(0, 8);
  const expected = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  if (!signature.equals(expected)) return { width: null, height: null };
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return { width, height };
}

function compareBuffers(a, b) {
  const len = Math.max(a.length, b.length);
  let diffs = 0;
  const min = Math.min(a.length, b.length);
  for (let i = 0; i < min; i += 1) {
    if (a[i] !== b[i]) diffs += 1;
  }
  diffs += Math.abs(a.length - b.length);
  const pct = len === 0 ? 0 : (diffs / len) * 100;
  return { diffs, len, pct };
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

ensureDir(baselineRoot);
ensureDir(reportRoot);

const results = [];
let failed = false;

for (const name of names) {
  const currentPath = findLatestScreenshot(name);
  const baselinePath = path.join(baselineRoot, `${name}.png`);

  if (!currentPath || !fs.existsSync(currentPath)) {
    results.push({ name, status: "missing-current", message: "Current screenshot not found" });
    failed = true;
    continue;
  }

  const current = fs.readFileSync(currentPath);
  const currentDim = pngDimensions(current);

  if (updateBaseline || !fs.existsSync(baselinePath)) {
    fs.copyFileSync(currentPath, baselinePath);
    results.push({
      name,
      status: updateBaseline ? "baseline-updated" : "baseline-created",
      currentPath,
      baselinePath,
      dimensions: currentDim,
    });
    continue;
  }

  const baseline = fs.readFileSync(baselinePath);
  const baselineDim = pngDimensions(baseline);
  const sameDimensions =
    currentDim.width === baselineDim.width && currentDim.height === baselineDim.height;

  const diff = compareBuffers(current, baseline);
  const pass = sameDimensions && diff.pct <= thresholdPct;

  results.push({
    name,
    status: pass ? "pass" : "fail",
    currentPath,
    baselinePath,
    dimensions: { current: currentDim, baseline: baselineDim },
    byteDiff: diff,
    thresholdPct,
  });

  if (!pass) failed = true;
}

const reportPath = path.join(reportRoot, `auth-visual-${target}.json`);
fs.writeFileSync(reportPath, JSON.stringify({ target, updateBaseline, thresholdPct, results }, null, 2));

console.log(`Auth visual report: ${path.relative(root, reportPath)}`);
for (const r of results) {
  console.log(`- ${r.name}: ${r.status}`);
  if (r.byteDiff) {
    console.log(`  byte-diff: ${r.byteDiff.pct.toFixed(3)}% (${r.byteDiff.diffs}/${r.byteDiff.len})`);
  }
}

if (failed) {
  process.exitCode = 1;
}
