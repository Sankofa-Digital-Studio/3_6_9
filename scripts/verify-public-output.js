const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");

function digest(contents) {
  return createHash("sha256").update(contents).digest("hex");
}

function verifyPublicOutput(directory, expected) {
  const seen = new Set();

  function visit(folder, prefix) {
    for (const entry of fs.readdirSync(folder, { withFileTypes: true })) {
      const name = prefix + entry.name;
      const filename = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        visit(filename, name + "/");
      } else {
        if (!entry.isFile() || !Object.hasOwn(expected, name)) {
          throw new Error("Unexpected entry in public output");
        }
        if (digest(fs.readFileSync(filename)) !== expected[name]) {
          throw new Error("Public output digest mismatch");
        }
        seen.add(name);
      }
    }
  }

  if (!fs.lstatSync(directory).isDirectory()) throw new Error("Invalid public output directory");
  visit(directory, "");
  if (seen.size !== Object.keys(expected).length) throw new Error("Approved file missing from public output");
}

module.exports = { digest, verifyPublicOutput };
