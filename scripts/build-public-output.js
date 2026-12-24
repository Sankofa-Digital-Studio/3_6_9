#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const { digest, verifyPublicOutput } = require("./verify-public-output");
const approved = require("./public-output-manifest.json");

const ROOT = path.join(__dirname, "..");
const GENERATED_CSS = "assets/tailwind.css";

function readApprovedSource(root, name) {
  const parts = name.split("/");
  if (!parts.every(part => /^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/.test(part))) {
    throw new Error("Invalid public output manifest path");
  }

  let filename = root;
  for (const [index, part] of parts.entries()) {
    filename = path.join(filename, part);
    const stat = fs.lstatSync(filename, { throwIfNoEntry: false });
    const valid = index === parts.length - 1 ? stat?.isFile() : stat?.isDirectory();
    if (!valid) throw new Error("Approved public source is missing or unsupported");
  }

  const contents = fs.readFileSync(filename);
  return /\.(?:html|m?js|css|json|webmanifest)$/.test(name)
    ? Buffer.from(contents.toString("utf8").replace(/\r\n/g, "\n"))
    : contents;
}

function buildPublicOutput(root = ROOT, manifest = approved) {
  if (!manifest || typeof manifest !== "object" || Array.isArray(manifest) ||
      !Object.hasOwn(manifest, "index.html") || Object.hasOwn(manifest, GENERATED_CSS)) {
    throw new Error("Invalid public output manifest");
  }

  const output = path.join(root, "public");
  const staging = fs.mkdtempSync(path.join(root, ".public-build-"));
  const expected = { ...manifest };

  try {
    // Normal npm build generates this one stylesheet with the pinned Tailwind toolchain.
    const css = readApprovedSource(root, GENERATED_CSS);
    expected[GENERATED_CSS] = digest(css);
    for (const [name, hash] of Object.entries(expected)) {
      const contents = name === GENERATED_CSS ? css : readApprovedSource(root, name);
      if (digest(contents) !== hash) throw new Error("Public source changed without manifest approval");
      const target = path.join(staging, name);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, contents);
    }
    verifyPublicOutput(staging, expected);
    fs.rmSync(output, { recursive: true, force: true });
    fs.renameSync(staging, output);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

if (require.main === module) {
  try {
    buildPublicOutput();
    console.log("Prepared verified static output in public");
  } catch (error) {
    console.error(error.code ? "Could not prepare verified public output" : error.message);
    process.exitCode = 1;
  }
}

module.exports = { buildPublicOutput };
