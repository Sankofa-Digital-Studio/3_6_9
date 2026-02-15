#!/usr/bin/env node
/*
  Sanitize PII-like student references from static library artifacts under assets/library.

  Why:
  - assets/library is static and therefore publicly readable in production deployments.
  - Student names must not ship in tracked/static content (use secured app flows instead).

  This script:
  - Replaces a conservative, explicit list of known names with neutral placeholders.
  - Normalizes a handful of common phrasing patterns ("Ms <Name>", "<Name>'s", etc.).
  - Writes files in-place and prints a short summary.

  Notes:
  - This is a best-effort scrub. If you add new student names, extend NAME_TOKENS.
*/

const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const LIB_DIR = path.join(ROOT, "assets", "library");

// Expand this list if you discover more names in the library.
const NAME_TOKENS = [
  "Busisiwe",
  "Zwelibanzi",
  "Nokukhanya",
  "Katlego",
  "Nomsa",
  "Neo",
  "Keletso",
  "Olona",
  "Rorisang",
  "Boitumelo",
  "Sibusiso",
  "Katleho",
  "Reaoboka",
  "Reapboka",
  "Rea",
  "Mamello",
  "Jabulile",
  "Mokgadi",
  "Poloko",
  "Rethabile",
  "Zanele",
  "Nompumelelo",
  "Karabo",
  "Siya",
  "Siyasanga",

  // Surnames / other identifiers observed in the library.
  "Togo",
  "Dandiso",
  "Mtinkwevu",
  "Dlamini",
  "Dini",
  "Magadlela",
  "Thulo",
  "Mplaatyi",
  "Chaka",
  "Vinolia",
  "Phatlanyane",
  "Thame",
  "Lebeko",
  "Hlohlolo",
  "Modise",
  "Ndikandika",
  "Mdhluli",
  "Monnye",
  "Malakoane",
  "Pitso",
  "Malhobohzla",
  "Masilela",
  "Ledimo",
  "Letjoba",
];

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

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeHtml(content) {
  let s = String(content);

  // Normalize some common encoding artifacts found in older library files.
  s = s
    .replace(/â†’/g, "->")
    .replace(/â€”/g, "-")
    .replace(/â€¢/g, "*")
    .replace(/âœ“/g, "OK");

  // Generic examples: "e.g., Mamello Mokhele" -> "e.g., Student Name"
  s = s.replace(/e\.g\.,\s*[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+/g, "e.g., Student Name");

  // Remove honorific + name combos where we can.
  // Example: "Ms Katlego Dlamini" / "Ms. Rea" -> "Student"
  s = s.replace(/\b(Ms\.?|Mr\.?|Mrs\.?)\s+[A-Z][a-z]+(?:\s+[A-Z][a-z]+)*/g, "Student");

  // Replace explicit known tokens (word-boundary) with "Student".
  for (const tok of NAME_TOKENS) {
    const re = new RegExp(`\\b${escapeRegExp(tok)}\\b`, "g");
    s = s.replace(re, "Student");
  }

  // If previous passes created "Student <Surname>" sequences, collapse them.
  s = s.replace(/\bStudent\s+Student\b/g, "Student");
  s = s.replace(/\bStudent\s+[A-Z][a-z]+\b/g, "Student");

  // Possessive: "Student's" might already be fine, but fix "<Name>'s" cases missed by token replacement.
  s = s.replace(/\bStudent\s*'s\b/g, "Student's");

  return s;
}

function main() {
  if (!fs.existsSync(LIB_DIR)) {
    console.error(`Missing directory: ${LIB_DIR}`);
    process.exit(1);
  }

  const files = walk(LIB_DIR).filter((f) => f.toLowerCase().endsWith(".html"));
  let changed = 0;

  for (const full of files) {
    const before = fs.readFileSync(full, "utf8");
    const after = sanitizeHtml(before);
    if (after !== before) {
      fs.writeFileSync(full, after);
      changed += 1;
    }
  }

  console.log(`sanitize-library-pii: scanned=${files.length} changed=${changed}`);
}

main();
