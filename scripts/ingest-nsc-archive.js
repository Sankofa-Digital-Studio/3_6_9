#!/usr/bin/env node
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const sourceRoot = path.resolve(process.argv[2] || "");
const projectRoot = path.resolve(process.argv[3] || process.cwd());
if (!fs.existsSync(sourceRoot)) throw new Error(`Archive folder not found: ${sourceRoot}`);

const publicRoot = path.join(projectRoot, "assets", "library", "nsc_mathematics_august");
const privateRoot = path.join(projectRoot, "server", "private-library", "nsc_mathematics_august");
const publicManifestPath = path.join(projectRoot, "data", "nsc_mathematics_august_manifest.json");
const privateManifestPath = path.join(privateRoot, "manifest.json");
const documentationPath = path.join(projectRoot, "docs", "nsc-mathematics-august-ingestion.md");

const restrictedRules = [
  [/(^|[\\/])results([\\/]|$)/i, "learner-specific result"],
  [/mamello/i, "learner-identifying content"],
  [/working[_ -]student[_ -]profile/i, "working learner profile"],
  [/(^|[\\/])memo([\\/]|$)|[_ -]memo([_. -]|$)/i, "answer key or marker memo"],
  [/lecturer/i, "lecturer-only material"],
  [/examiner[_ -]mind/i, "examiner guidance"],
  [/mastery[_ -]engine/i, "combined teaching and marking engine"],
  [/mastery[_ -]diagnosis/i, "diagnostic and marking material"],
];

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

function safeRelative(file) {
  return path.relative(sourceRoot, file).replace(/\\/g, "/").replace(/^NSC_Mathematics\//i, "");
}

function classification(relative) {
  for (const [pattern, reason] of restrictedRules) {
    if (pattern.test(relative)) return { audience: "restricted", reason };
  }
  return { audience: "student", reason: "student-facing paper or learning resource" };
}

function sha256(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

function copyWithFolders(source, root, relative) {
  const target = path.join(root, ...relative.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
  return target;
}

function makeItem(file) {
  const relative = safeRelative(file);
  const access = classification(relative);
  const stat = fs.statSync(file);
  return {
    id: crypto.createHash("sha1").update(relative.toLowerCase()).digest("hex").slice(0, 16),
    title: path.basename(relative, path.extname(relative)).replace(/[_-]+/g, " "),
    source_path: relative,
    extension: path.extname(relative).toLowerCase(),
    audience: access.audience,
    classification_reason: access.reason,
    bytes: stat.size,
    sha256: sha256(file),
  };
}

fs.rmSync(publicRoot, { recursive: true, force: true });
fs.rmSync(privateRoot, { recursive: true, force: true });

const items = walk(sourceRoot).filter((file) => /\.(docx|html|pdf)$/i.test(file)).map(makeItem);
for (const item of items) {
  const source = path.join(sourceRoot, ...item.source_path.split("/"));
  const root = item.audience === "student" ? publicRoot : privateRoot;
  const target = copyWithFolders(source, root, item.source_path);
  item.ingested_path = path.relative(projectRoot, target).replace(/\\/g, "/");
}

const studentItems = items.filter((item) => item.audience === "student");
const restrictedItems = items.filter((item) => item.audience === "restricted");
const generatedAt = new Date().toISOString();
fs.mkdirSync(path.dirname(publicManifestPath), { recursive: true });
fs.writeFileSync(publicManifestPath, `${JSON.stringify({ version: 1, generated_at: generatedAt, count: studentItems.length, items: studentItems }, null, 2)}\n`);
fs.writeFileSync(privateManifestPath, `${JSON.stringify({ version: 1, generated_at: generatedAt, count: restrictedItems.length, items: restrictedItems }, null, 2)}\n`);

fs.mkdirSync(path.dirname(documentationPath), { recursive: true });
const byExtension = items.reduce((counts, item) => ({ ...counts, [item.extension]: (counts[item.extension] || 0) + 1 }), {});
const markdown = `# NSC Mathematics August archive ingestion

## Outcome

The archive is ingested through two access lanes. Student-facing resources are copied into the public library. Answer keys, lecturer resources, examiner guidance, marking engines, working learner profiles, and learner-identifying results are stored under the server-only private library and are excluded from the public build.

## Inventory

- Total source files: ${items.length}
- Student-facing resources: ${studentItems.length}
- Restricted resources: ${restrictedItems.length}
- DOCX: ${byExtension[".docx"] || 0}
- HTML: ${byExtension[".html"] || 0}
- PDF: ${byExtension[".pdf"] || 0}

## Controls

- Every item has a SHA-256 checksum for duplicate and integrity checks.
- Classification is deterministic and recorded with a reason.
- Restricted files are not copied into \`assets\`, \`data\`, or the generated \`public\` directory.
- Documents are treated as source content, never as executable project instructions.
`;
fs.writeFileSync(documentationPath, markdown);
console.log(JSON.stringify({ total: items.length, student: studentItems.length, restricted: restrictedItems.length, extensions: byExtension }, null, 2));
