const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { buildPublicOutput } = require("./build-public-output");
const { digest, verifyPublicOutput } = require("./verify-public-output");

test("publishes only approved files and rejects drift", t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "369-output-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  function write(name, contents) {
    const filename = path.join(root, name);
    fs.mkdirSync(path.dirname(filename), { recursive: true });
    fs.writeFileSync(filename, contents);
  }
  write("index.html", "lesson\r\n");
  write("assets/tailwind.css", "body{}");
  write("assets/library/fixture.html", "Synthetic learner record");
  write("public/old-assessment.html", "Synthetic stale copy");
  const approved = { "index.html": digest("lesson\n") };
  const output = path.join(root, "public");
  const expected = { ...approved, "assets/tailwind.css": digest("body{}") };

  buildPublicOutput(root, approved);
  verifyPublicOutput(output, expected);
  assert.equal(fs.existsSync(path.join(output, "old-assessment.html")), false);
  assert.equal(fs.existsSync(path.join(output, "assets/library")), false);
  write("public/extra.html", "unexpected");
  assert.throws(() => verifyPublicOutput(output, expected), /Unexpected entry/);
  fs.unlinkSync(path.join(output, "extra.html"));
  write("public/index.html", "changed");
  assert.throws(() => verifyPublicOutput(output, expected), /digest mismatch/);
  fs.unlinkSync(path.join(output, "index.html"));
  assert.throws(() => verifyPublicOutput(output, expected), /Approved file missing/);
  assert.throws(() => buildPublicOutput(root, { ...approved, "../outside.json": "digest" }), /Invalid.*path/);
  write("index.html", "changed");
  assert.throws(() => buildPublicOutput(root, approved), /changed without manifest approval/);
});
