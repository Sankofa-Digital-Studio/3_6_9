#!/usr/bin/env node
/*
  Contract test: M2.2 reasoning events (/api/reasoning-events-ingest & /api/reasoning-events-list)
  - Valid single and multi-event submission linked to an attempt_id
  - Preserves raw evidence separately from inferred diagnosis (students cannot spoof inferred_diagnosis)
  - Lecturer can attach valid M2.1 category_id; invalid category_id rejected
  - Malformed payload rejected (400)
  - Unauthorized write/read rejected (401 / 403)
  - Ordered read path verified for lecturer and student isolation
  - Backward compatibility: existing step_attempts API remains intact
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const ingestHandler = require("../server/reasoning-events-ingest");
const listHandler = require("../server/reasoning-events-list");
const stepAttemptsListHandler = require("../server/step-attempts-list");

function makePostReq(url, body, headers = {}) {
  const req = new EventEmitter();
  req.method = "POST";
  req.url = url;
  req.headers = headers;
  process.nextTick(() => {
    req.emit("data", JSON.stringify(body));
    req.emit("end");
  });
  return req;
}

function makeGetReq(url, headers = {}) {
  const req = new EventEmitter();
  req.method = "GET";
  req.url = url;
  req.headers = headers;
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
  process.env.LECTURER_JWT_SECRET = "lsec";
  process.env.STUDENT_JWT_SECRET = "ssec";
  process.env.SUPABASE_URL = "https://example.local";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";

  const lecturerToken = signJwt({ role: "lecturer" }, "lsec", 3600);
  const studentToken = signJwt({ role: "student", student_code: "STU-101" }, "ssec", 3600);

  const calls = [];
  const attemptFixtures = {
    "att-1": { id: "att-1", student_code: "STU-101", paper_id: "P1", topic_id: "logarithms", question_id: "q-log-1" },
    "att-999": { id: "att-999", student_code: "STU-999", paper_id: "P1", topic_id: "logarithms", question_id: "q-log-1" },
  };
  const realFetch = global.fetch;
  global.fetch = async (url, opts = {}) => {
    calls.push({ url, opts });
    if (String(url).includes("/rest/v1/step_attempts") && String(url).includes("id=eq.")) {
      const parsed = new URL(url);
      const idParam = String(parsed.searchParams.get("id") || "").replace(/^eq\./, "");
      const row = attemptFixtures[idParam];
      return {
        ok: true,
        async json() {
          return row ? [row] : [];
        },
        async text() {
          return "";
        },
      };
    }
    if (opts.method === "POST") {
      const sent = JSON.parse(opts.body || "[]");
      return {
        ok: true,
        async json() {
          return sent.map((row, idx) => ({ id: `evt-${idx + 1}`, ...row }));
        },
        async text() {
          return "";
        },
      };
    }
    return {
      ok: true,
      async json() {
        return [
          {
            id: "evt-1",
            student_code: "STU-101",
            attempt_id: "att-1",
            step_index: 0,
            sequence_order: 0,
            observed_action: "Stated domain x > 0",
          },
          {
            id: "evt-2",
            student_code: "STU-101",
            attempt_id: "att-1",
            step_index: 1,
            sequence_order: 1,
            observed_action: "Combined log terms without matching base",
          },
        ];
      },
      async text() {
        return "";
      },
    };
  };

  try {
    // 1) Unauthorized write rejected.
    {
      const req = makePostReq("/api/reasoning-events-ingest", {
        paper_id: "P1",
        topic_id: "logarithms",
        question_id: "q-1",
        step_index: 0,
        observed_action: "test",
      });
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 401);
    }

    // 2) Student writing another student's code rejected (403).
    {
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          student_code: "STU-999",
          paper_id: "P1",
          topic_id: "logarithms",
          question_id: "q-1",
          step_index: 0,
          observed_action: "test",
        },
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 403);
    }

    // 3) Valid multi-event student submission strips spoofed inferred_diagnosis and preserves raw_evidence.
    {
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          events: [
            {
              attemptId: "att-1",
              paperId: "P1",
              topicId: "logarithms",
              questionId: "q-log-1",
              stepIndex: 0,
              sequenceOrder: 0,
              observedAction: "  Stated x > 0  ",
              correctness: "correct",
              confidence: 80,
              hintUsed: false,
              sourceModality: "step_lab",
              inferred_diagnosis: { category_id: "ERR-P1-LOG-DOMAIN-INVALID" },
            },
            {
              attempt_id: "att-1",
              paper_id: "P1",
              topic_id: "logarithms",
              question_id: "q-log-1",
              step_index: 1,
              sequence_order: 1,
              observed_action: "Rewrote log(x+3) as log(x)+log(3)",
              correctness: "incorrect",
              confidence: 90,
              hint_used: true,
              source_modality: "typed_math",
            },
          ],
        },
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 200);
      const out = JSON.parse(res.body);
      assert.equal(out.ok, true);
      assert.equal(out.count, 2);

      const sent = JSON.parse(calls[calls.length - 1].opts.body);
      assert.equal(sent[0].student_code, "STU-101");
      assert.equal(sent[0].attempt_id, "att-1");
      assert.equal(sent[0].normalized_action, "stated x > 0");
      assert.equal(sent[0].inferred_diagnosis, null);
      assert.equal(sent[0].raw_evidence.observed_action, "Stated x > 0");
      assert.equal(sent[1].support_level, "hint");
      assert.equal(sent[1].source_modality, "typed_math");
    }

    // 4) Lecturer can attach valid M2.1 taxonomy ID in inferred_diagnosis.
    {
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          events: [
            {
              student_code: "STU-101",
              attempt_id: "att-1",
              paper_id: "P1",
              topic_id: "logarithms",
              question_id: "q-log-1",
              step_index: 1,
              observed_action: "Rewrote log(x+3) as log(x)+log(3)",
              correctness: "incorrect",
              inferred_diagnosis: {
                category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
                confidence_band: "high",
              },
            },
          ],
        },
        { "x-lecturer-token": lecturerToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 200);
      const sent = JSON.parse(calls[calls.length - 1].opts.body);
      assert.equal(sent[0].inferred_diagnosis.category_id, "ERR-P1-LOG-LAW-MISAPPLIED");
      assert.equal(sent[0].observed_action, "Rewrote log(x+3) as log(x)+log(3)");
    }

    // 5) Lecturer invalid taxonomy ID rejected (400).
    {
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          student_code: "STU-101",
          paper_id: "P1",
          topic_id: "logarithms",
          question_id: "q-log-1",
          step_index: 0,
          observed_action: "test",
          inferred_diagnosis: { category_id: "ERR-NOPE-FAKE" },
        },
        { "x-lecturer-token": lecturerToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 400);
    }

    // 6) Malformed payloads rejected (400).
    for (const bad of [
      { paper_id: "P1", topic_id: "t", question_id: "q", step_index: 0 }, // missing observed_action
      { paper_id: "P1", topic_id: "t", question_id: "q", step_index: -1, observed_action: "x" },
      { paper_id: "P1", topic_id: "t", question_id: "q", step_index: 0, observed_action: "x", correctness: "maybe" },
      { paper_id: "P1", topic_id: "t", question_id: "q", step_index: 0, observed_action: "x", confidence: 120 },
      { paper_id: "P1", topic_id: "t", question_id: "q", step_index: 0, observed_action: "x", source_modality: "fax" },
    ]) {
      const req = makePostReq("/api/reasoning-events-ingest", bad, { "x-student-token": studentToken });
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 400);
    }

    // 7) Read path: lecturer ordered by attempt_id, student isolated.
    {
      const req = makeGetReq(
        "/api/reasoning-events-list?student_code=STU-101&attempt_id=att-1",
        { "x-lecturer-token": lecturerToken }
      );
      const res = makeRes();
      await listHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 200);
      const out = JSON.parse(res.body);
      assert.equal(out.ok, true);
      assert.equal(out.items.length, 2);
      assert.ok(calls[calls.length - 1].url.includes("order=step_index.asc%2Csequence_order.asc%2Coccurred_at.asc"));
    }
    {
      const req = makeGetReq(
        "/api/reasoning-events-list?student_code=STU-999",
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await listHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 403);
    }

    // 8) Attempt ownership & context integrity checks.
    {
      // Foreign student's attempt_id rejected (403)
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          attempt_id: "att-999",
          paper_id: "P1",
          topic_id: "logarithms",
          question_id: "q-log-1",
          step_index: 0,
          observed_action: "attempted foreign link",
        },
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 403);
    }
    {
      // Unknown attempt_id rejected (400)
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          attempt_id: "att-missing",
          paper_id: "P1",
          topic_id: "logarithms",
          question_id: "q-log-1",
          step_index: 0,
          observed_action: "attempted unknown link",
        },
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 400);
    }
    {
      // Mismatched question/topic context for owned attempt_id rejected (400)
      const req = makePostReq(
        "/api/reasoning-events-ingest",
        {
          attempt_id: "att-1",
          paper_id: "P1",
          topic_id: "algebra",
          question_id: "q-log-1",
          step_index: 0,
          observed_action: "mismatched topic",
        },
        { "x-student-token": studentToken }
      );
      const res = makeRes();
      await ingestHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 400);
    }

    // 9) Backward compatibility: existing step-attempts-list still works.
    {
      const req = makeGetReq("/api/step-attempts-list?student_code=STU-101", {
        "x-lecturer-token": lecturerToken,
      });
      const res = makeRes();
      await stepAttemptsListHandler(req, res);
      await res.done;
      assert.equal(res.statusCode, 200);
    }

    console.log("OK: reasoning-events contract");
  } finally {
    global.fetch = realFetch;
  }
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
