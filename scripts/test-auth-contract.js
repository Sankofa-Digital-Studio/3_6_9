#!/usr/bin/env node
/*
  Contract tests for auth + JWT utilities (no network).
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const utils = require("../server/_utils");
const lecturerAuth = require("../server/lecturer-auth");
const lecturerVerify = require("../server/lecturer-verify");
const studentAuth = require("../server/student-auth");

function makeReqJson({ method, url = "/", headers = {}, body = {} }) {
  const req = new EventEmitter();
  req.method = method;
  req.headers = headers;
  req.url = url;
  process.nextTick(() => {
    if (method === "POST" || method === "PUT" || method === "DELETE") {
      req.emit("data", JSON.stringify(body));
    }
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

async function call(handler, req, res) {
  await handler(req, res);
  await res.done;
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null, headers: res.headers };
}

async function run() {
  // ---- JWT utils ----
  {
    const token = utils.signJwt({ role: "lecturer", note: "a-b_c" }, "s3cr3t", 60);
    const p = utils.verifyJwt(token, "s3cr3t");
    assert.ok(p && p.role === "lecturer");
    assert.equal(p.note, "a-b_c");

    const bad = token.replace(/\.$/, "."); // no-op; ensure tamper case
    assert.ok(utils.verifyJwt(bad + "x", "s3cr3t") === null);
  }

  // ---- Lecturer auth requires explicit secret ----
  process.env.LECTURER_PASSWORD = "pw";
  process.env.LECTURER_JWT_SECRET = "";
  {
    const req = makeReqJson({ method: "POST", url: "/api/lecturer-auth", body: { password: "pw" } });
    const res = makeRes();
    const out = await call(lecturerAuth, req, res);
    assert.equal(out.status, 500);
    assert.ok(String(out.body.error).includes("LECTURER_JWT_SECRET"));
  }

  process.env.LECTURER_JWT_SECRET = "secret";
  {
    const req = makeReqJson({ method: "POST", url: "/api/lecturer-auth", body: { password: "pw" } });
    const res = makeRes();
    const out = await call(lecturerAuth, req, res);
    assert.equal(out.status, 200);
    assert.ok(out.body.token && typeof out.body.token === "string");

    const vreq = makeReqJson({
      method: "GET",
      url: "/api/lecturer-verify",
      headers: { "x-lecturer-token": out.body.token },
    });
    const vres = makeRes();
    const vout = await call(lecturerVerify, vreq, vres);
    assert.equal(vout.status, 200);
    assert.equal(vout.body.ok, true);
  }

  {
    const req = makeReqJson({ method: "POST", url: "/api/lecturer-auth", body: { password: " pw " } });
    const res = makeRes();
    const out = await call(lecturerAuth, req, res);
    assert.equal(out.status, 200);
    assert.ok(out.body.token && typeof out.body.token === "string");
  }

  // ---- Student auth requires explicit secret ----
  process.env.STUDENT_PASSWORDS_JSON = JSON.stringify({ s1: "p1" });
  process.env.STUDENT_JWT_SECRET = "";
  {
    const req = makeReqJson({
      method: "POST",
      url: "/api/student-auth",
      body: { student_code: "s1", password: "p1" },
    });
    const res = makeRes();
    const out = await call(studentAuth, req, res);
    assert.equal(out.status, 500);
    assert.ok(String(out.body.error).includes("STUDENT_JWT_SECRET"));
  }

  process.env.STUDENT_JWT_SECRET = "studsecret";
  {
    const req = makeReqJson({
      method: "POST",
      url: "/api/student-auth",
      body: { student_code: "s1", password: "p1" },
    });
    const res = makeRes();
    const out = await call(studentAuth, req, res);
    assert.equal(out.status, 200);
    assert.ok(out.body.token && typeof out.body.token === "string");
  }

  {
    const req = makeReqJson({
      method: "POST",
      url: "/api/student-auth",
      body: { student_code: "S1", password: " p1 " },
    });
    const res = makeRes();
    const out = await call(studentAuth, req, res);
    assert.equal(out.status, 200);
    assert.ok(out.body.token && typeof out.body.token === "string");
  }

  // ---- Rate limiting sanity (per-process) ----
  {
    // 20 allowed, 21st should be 429 for same "unknown" IP.
    let last = null;
    for (let i = 0; i < 21; i++) {
      const req = makeReqJson({ method: "POST", url: "/api/lecturer-auth", body: { password: "nope" } });
      const res = makeRes();
      last = await call(lecturerAuth, req, res);
    }
    assert.equal(last.status, 429);
    assert.ok(last.body && String(last.body.error).toLowerCase().includes("too many"));
  }

  console.log("OK: auth contract");
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});

