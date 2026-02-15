#!/usr/bin/env node
/*
  Build a local resource manifest from HTML files in assets/library.

  Why:
  - You are importing lots of class HTML artifacts (labs, feedback, tools).
  - The app needs a stable JSON index to render a searchable library and allow
    lecturer -> student assignment without hardcoding every filename in app.js.
*/

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const LIB_DIR = path.join(ROOT, "assets", "library");
const OUT = path.join(ROOT, "data", "library_manifest.json");

function walk(dir) {
  const out = [];
  const items = fs.readdirSync(dir, { withFileTypes: true });
  for (const it of items) {
    const full = path.join(dir, it.name);
    if (it.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

function slugify(name) {
  return String(name)
    .toLowerCase()
    .replace(/\.[a-z0-9]+$/i, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function extractTitle(html) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (!m) return "";
  return String(m[1]).replace(/\s+/g, " ").trim();
}

function inferKind(haystack) {
  const s = String(haystack).toLowerCase();
  if (s.includes("attendance")) return "tool";
  if (s.includes("register")) return "tool";
  if (s.includes("marking") || s.includes("engine")) return "tool";
  if (s.includes("feedback")) return "feedback";
  if (s.includes("audit") || s.includes("report")) return "report";
  if (s.includes("answer")) return "answers";
  if (s.includes("lab")) return "lab";
  if (s.includes("task")) return "task";
  if (s.includes("template")) return "template";
  return "resource";
}

function inferTags(haystack) {
  const s = String(haystack).toLowerCase();
  const tags = new Set();

  // Topic tags
  if (s.includes("log")) tags.add("logs");
  if (s.includes("k-method") || s.includes("k_method") || s.includes("diamond")) tags.add("kmethod");
  if (s.includes("lcm") || s.includes("fraction")) tags.add("fractions");
  if (s.includes("quadratic")) tags.add("quadratics");
  if (s.includes("function")) tags.add("functions");
  if (s.includes("graph")) tags.add("graphs");
  if (s.includes("sequence") || s.includes("series") || s.includes("number pattern")) tags.add("sequences");
  if (s.includes("toolbox")) tags.add("toolbox");
  if (s.includes("cycle closure") || s.includes("closure") || s.includes("150")) tags.add("cycle_closure");
  if (s.includes("algebra-in-disguise") || s.includes("algebra in disguise")) tags.add("algebra_in_disguise");

  // Map some tags to your internal pattern keys (so we can recommend by "leaks").
  if (tags.has("logs")) {
    tags.add("log_domain");
    tags.add("log_laws");
    tags.add("exp_log_take");
  }
  if (tags.has("kmethod")) tags.add("kmethod_middle_term");
  if (tags.has("fractions")) tags.add("fraction_lcm");

  // Known student names (from your current demo roster).
  const studentHints = [
    "siya",
    "neo",
    "mamello",
    "rea",
    "busisiwe",
    "katleho",
    "karabo",
    "olona",
    "rorisang",
    "boitumelo",
    "nomsa",
    "nompumelo",
  ];
  for (const h of studentHints) {
    if (s.includes(h)) tags.add(`student:${h}`);
  }

  return Array.from(tags);
}

function main() {
  if (!fs.existsSync(LIB_DIR)) {
    console.error(`Missing directory: ${LIB_DIR}`);
    process.exit(1);
  }

  const htmlFiles = walk(LIB_DIR).filter((f) => f.toLowerCase().endsWith(".html"));
  const items = htmlFiles
    .map((full) => {
      const rel = path.relative(ROOT, full).replace(/\\/g, "/");
      const fileName = path.basename(full);
      const html = fs.readFileSync(full, "utf8");
      const title = extractTitle(html) || fileName.replace(/\.html$/i, "");
      const hay = `${rel} ${fileName} ${title}`;
      const kind = inferKind(hay);
      const tags = inferTags(hay);
      const st = fs.statSync(full);

      return {
        // Use relative path to avoid collisions across folders.
        id: slugify(rel),
        title,
        kind,
        tags,
        path: `./${rel}`,
        bytes: st.size,
        updated_at: st.mtime.toISOString(),
      };
    })
    .sort((a, b) => a.title.localeCompare(b.title));

  const out = {
    version: 1,
    generated_at: new Date().toISOString(),
    count: items.length,
    items,
  };

  fs.writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(`Wrote ${items.length} items -> ${path.relative(ROOT, OUT)}`);
}

main();
