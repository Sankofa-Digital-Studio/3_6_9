#!/usr/bin/env node
/*
  Contract tests for /api/student-signup:
  - Enforces strong password policy
  - Honors ALLOW_STUDENT_SIGNUP gating
*/

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");

const handler = require("../server/student-signup");

function makeReqJson(body) {
  const req = new EventEmitter();
  req.method = "POST";
  req.headers = { "content-type": "application/json" };
  req.url = "/api/student-signup";
  process.nextTick(() => {
    req.emit("data", JSON.stringify(body || {}));
    req.emit("end");
  });
  return req;
}

function makeRes() {
  const res = {
    statusCode: 200,
    headers: {},
    setHeader(k, v) {
      this.headers[String(k).toLowerCase()] = String(v);
    },
    end(body) {
      this.body = body || "";
      if (this._resolve) this._resolve();
    },
  };
  res.done = new Promise((resolve) => (res._resolve = resolve));
  return res;
}

async function call(body) {
  const req = makeReqJson(body);
  const res = makeRes();
  await handler(req, res);
  await res.done;
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

async function run() {
  const registryPath = path.join(__dirname, "..", "storage", "dev-students.json");
  const hadRegistry = fs.existsSync(registryPath);
  const originalRegistry = hadRegistry ? fs.readFileSync(registryPath, "utf8") : "";

  process.env.STUDENT_PROFILES_JSON = "{}";
  process.env.STUDENT_PASSWORDS_JSON = "{}";
  process.env.ALLOW_STUDENT_SIGNUP = "true";

  const code = `signup_${Date.now().toString(36)}`;

  try {
    // weak password rejected
    {
      const out = await call({
        student_code: `${code}_w`,
        password: "weak1234",
        display_name: "Weak Test",
      });
      assert.equal(out.status, 400);
      assert.ok(String(out.body?.error || "").toLowerCase().includes("uppercase"));
    }

    // strong password accepted
    {
      const out = await call({
        student_code: code,
        password: "Strong1!",
        display_name: "Strong Test",
      });
      assert.equal(out.status, 201);
      assert.equal(out.body?.ok, true);
      assert.equal(out.body?.student?.student_code, code);
    }

    // duplicate code rejected
    {
      const out = await call({
        student_code: code,
        password: "Strong1!",
        display_name: "Duplicate Test",
      });
      assert.equal(out.status, 409);
    }

    // feature gate respected
    process.env.ALLOW_STUDENT_SIGNUP = "false";
    {
      const out = await call({
        student_code: `${code}_blocked`,
        password: "Strong1!",
        display_name: "Blocked Test",
      });
      assert.equal(out.status, 403);
    }

    console.log("OK: student-signup contract");
  } finally {
    // restore registry exactly so contract tests are non-destructive
    if (hadRegistry) fs.writeFileSync(registryPath, originalRegistry, "utf8");
    else {
      try { fs.unlinkSync(registryPath); } catch { /* ignore */ }
    }
  }
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});

