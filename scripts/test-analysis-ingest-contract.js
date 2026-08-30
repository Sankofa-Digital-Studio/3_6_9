#!/usr/bin/env node
/*
  Contract test: /api/analysis-ingest
  - Verifies camelCase and snake_case payloads are accepted
  - Verifies required fields are enforced
  - Does not call real Supabase (stubs global.fetch)
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const handler = require("../server/analysis-ingest");

function makeReqJson(body, headers = {}) {
  const req = new EventEmitter();
  req.method = "POST";
  req.headers = headers;
  req.url = "/api/analysis-ingest";
  process.nextTick(() => {
    req.emit("data", JSON.stringify(body));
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

async function run() {
  process.env.LECTURER_PASSWORD = "pw";
  process.env.LECTURER_JWT_SECRET = "secret";
  process.env.SUPABASE_URL = "https://example.local";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

  const token = signJwt({ role: "lecturer" }, process.env.LECTURER_JWT_SECRET, 3600);

  const calls = [];
  const realFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    return {
      ok: true,
      async json() {
        // Return same number of rows as sent.
        const sent = JSON.parse(opts.body || "[]");
        return Array.isArray(sent) ? sent : [];
      },
      async text() {
        return "";
      },
    };
  };

  try {
    // 1) Accept frontend camelCase items.
    {
      const req = makeReqJson(
        {
          items: [
            {
              studentId: "s1",
              cycleId: "c1",
              questionId: "q1",
              analysis: "ok",
              score: 7,
              tags: ["t1"],
              visible: false,
            },
          ],
        },
        { "x-lecturer-token": token }
      );
      const res = makeRes();
      await handler(req, res);
      await res.done;

      assert.equal(res.statusCode, 200);
      const out = JSON.parse(res.body);
      assert.equal(out.ok, true);
      assert.equal(out.count, 1);

      assert.equal(calls.length >= 1, true);
      const last = calls[calls.length - 1];
      const sent = JSON.parse(last.opts.body);
      assert.deepStrictEqual(sent, [
        {
          student_code: "s1",
          cycle_id: "c1",
          question_id: "q1",
          analysis: "ok",
          score: 7,
          tags: ["t1"],
          visible: false,
        },
      ]);
    }

    // 2) Reject missing student code.
    {
      const req = makeReqJson(
        { items: [{ analysis: "x" }] },
        { "x-lecturer-token": token }
      );
      const res = makeRes();
      await handler(req, res);
      await res.done;
      assert.equal(res.statusCode, 400);
      const out = JSON.parse(res.body);
      assert.ok(String(out.error || "").includes("student_code required"));
    }

    // 3) Accept snake_case.
    {
      const req = makeReqJson(
        {
          items: [
            {
              student_code: "s2",
              cycle_id: "c2",
              question_id: "q2",
              analysis: "ok2",
              visible: true,
            },
          ],
        },
        { "x-lecturer-token": token }
      );
      const res = makeRes();
      await handler(req, res);
      await res.done;
      assert.equal(res.statusCode, 200);
      const out = JSON.parse(res.body);
      assert.equal(out.ok, true);
      assert.equal(out.count, 1);
    }

    console.log("OK: analysis-ingest contract");
  } finally {
    global.fetch = realFetch;
  }
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});

