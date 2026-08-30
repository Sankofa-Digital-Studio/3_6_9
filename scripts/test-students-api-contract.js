#!/usr/bin/env node
/*
  Contract tests for /api/students-list and /api/students-me (no network).
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const listHandler = require("../server/students-list");
const meHandler = require("../server/students-me");

function makeReq({ headers = {} } = {}) {
  const req = new EventEmitter();
  req.method = "GET";
  req.headers = headers;
  req.url = "/";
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

async function call(handler, req) {
  const res = makeRes();
  await handler(req, res);
  await res.done;
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

async function run() {
  process.env.LECTURER_JWT_SECRET = "lsec";
  process.env.STUDENT_JWT_SECRET = "ssec";
  process.env.STUDENT_PROFILES_JSON = JSON.stringify({
    s1: { display_name: "Student One" },
    s2: "Student Two",
  });

  const lecturerToken = signJwt({ role: "lecturer" }, process.env.LECTURER_JWT_SECRET, 60);
  const studentToken = signJwt({ role: "student", student_code: "s1" }, process.env.STUDENT_JWT_SECRET, 60);

  // 1) Lecturer list
  {
    const out = await call(listHandler, makeReq({ headers: { "x-lecturer-token": lecturerToken } }));
    assert.equal(out.status, 200);
    assert.equal(out.body.ok, true);
    assert.ok(Array.isArray(out.body.students));
    assert.ok(out.body.students.find((s) => s.student_code === "s1"));
  }

  // 2) Student me
  {
    const out = await call(meHandler, makeReq({ headers: { "x-student-token": studentToken } }));
    assert.equal(out.status, 200);
    assert.equal(out.body.ok, true);
    assert.equal(out.body.student.student_code, "s1");
    assert.equal(out.body.student.display_name, "Student One");
  }

  // 3) Unauthorized me
  {
    const out = await call(meHandler, makeReq());
    assert.equal(out.status, 401);
  }

  console.log("OK: students api contract");
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});

