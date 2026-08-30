#!/usr/bin/env node
/*
  Contract tests for /api/feedback-get auth behavior (no network).
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const handler = require("../server/feedback-get");

function makeReq({ headers = {}, query = {} } = {}) {
  const req = new EventEmitter();
  req.method = "GET";
  req.headers = headers;
  req.query = query;
  req.url = "/api/feedback-get";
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

async function call(req) {
  const res = makeRes();
  await handler(req, res);
  await res.done;
  return { status: res.statusCode, body: res.body ? JSON.parse(res.body) : null };
}

async function run() {
  process.env.LECTURER_JWT_SECRET = "lsec";
  process.env.STUDENT_JWT_SECRET = "ssec";
  process.env.SUPABASE_URL = "https://example.local";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    return {
      ok: true,
      async json() {
        return [{ title: "t", visible: true }];
      },
      async text() {
        return "";
      },
    };
  };

  try {
    // 1) No token -> 401
    {
      const out = await call(makeReq({ query: { student_code: "s1" } }));
      assert.equal(out.status, 401);
    }

    // 2) Student token but mismatched student_code -> 401
    {
      const tok = signJwt({ role: "student", student_code: "s1" }, process.env.STUDENT_JWT_SECRET, 60);
      const out = await call(
        makeReq({
          headers: { "x-student-token": tok },
          query: { student_code: "s2" },
        })
      );
      assert.equal(out.status, 401);
    }

    // 3) Student token match -> 200 and calls Supabase
    {
      const tok = signJwt({ role: "student", student_code: "s1" }, process.env.STUDENT_JWT_SECRET, 60);
      const out = await call(
        makeReq({
          headers: { "x-student-token": tok },
          query: { student_code: "s1" },
        })
      );
      assert.equal(out.status, 200);
      assert.ok(out.body && Object.prototype.hasOwnProperty.call(out.body, "feedback"));
      assert.ok(calls.length >= 1);
      const last = calls[calls.length - 1];
      assert.ok(String(last.url).includes("/rest/v1/feedback?"));
      assert.ok(String(last.url).includes("student_code=eq.s1"));
      // Student should only receive visible feedback.
      assert.ok(String(last.url).includes("visible=eq.true"));
    }

    // 4) Lecturer token -> 200 (no visible filter requirement)
    {
      const tok = signJwt({ role: "lecturer" }, process.env.LECTURER_JWT_SECRET, 60);
      const out = await call(
        makeReq({
          headers: { "x-lecturer-token": tok },
          query: { student_code: "s1" },
        })
      );
      assert.equal(out.status, 200);
    }

    console.log("OK: feedback-get auth contract");
  } finally {
    global.fetch = realFetch;
  }
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});

