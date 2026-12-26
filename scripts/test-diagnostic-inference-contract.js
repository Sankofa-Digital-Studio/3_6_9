#!/usr/bin/env node
/*
  Contract test: M2.4 evidence-based diagnostic inference engine
  - Validates RULE_REGISTRY covers all 24 M2.1 taxonomy categories
  - Validates all >= 42 gold-standard worked-error fixtures in data/diagnostic_fixtures.json
  - Verifies every Paper 1 topic (algebra, functions, logarithms, exponentials, finance,
    probability, number_patterns, series) and all 24 M2.1 categories are represented
  - Asserts zero diagnoses emitted without traceable supporting evidence
  - Asserts clean correct work emits 0 diagnoses (no false positives)
  - Asserts ambiguous cases return >= 2 ranked hypotheses
  - Asserts deterministic vs heuristic match_kind separation
  - Asserts cross-topic recurrence keeps distinct category_ids separate
  - Asserts raw reasoningEvents / markEvents are never mutated
  - Asserts /api/diagnostic-inference auth (401 unauth, 401 missing role, 403 foreign student_code,
    200 valid lecturer & student) and API route registration
*/

const assert = require("assert");
const { EventEmitter } = require("events");
const fs = require("fs");
const path = require("path");

const { signJwt } = require("../server/_utils");
const { loadTaxonomy } = require("../server/cognitive-error-taxonomy");
const {
  SCHEMA_VERSION,
  RULE_REGISTRY,
  inferDiagnoses,
  detectCrossTopicRecurrence,
} = require("../server/diagnostic-inference");
const apiRouter = require("../api/index");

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

function assertValidDiagnosis(diag, contextLabel) {
  assert.ok(diag.category_id && RULE_REGISTRY[diag.category_id], `${contextLabel}: invalid category_id ${diag.category_id}`);
  assert.ok(
    diag.match_kind === "deterministic" || diag.match_kind === "heuristic",
    `${contextLabel}: invalid match_kind ${diag.match_kind}`
  );
  assert.ok(typeof diag.severity === "string" && diag.severity.length > 0, `${contextLabel}: missing severity`);
  assert.ok(typeof diag.confidence === "number" && diag.confidence >= 0 && diag.confidence <= 1, `${contextLabel}: invalid confidence`);
  assert.ok(["low", "medium", "high"].includes(diag.confidence_band), `${contextLabel}: invalid confidence_band ${diag.confidence_band}`);
  assert.ok(Array.isArray(diag.supporting_evidence) && diag.supporting_evidence.length >= 1, `${contextLabel}: diagnosis ${diag.category_id} emitted without supporting_evidence`);

  for (const ev of diag.supporting_evidence) {
    assert.ok(typeof ev.observed_action === "string" && ev.observed_action.trim().length > 0, `${contextLabel}: missing observed_action in evidence`);
    const hasAnchor = Boolean(ev.event_id || Number.isInteger(ev.step_index) || ev.mark_id);
    assert.ok(hasAnchor, `${contextLabel}: supporting_evidence lacks event_id/step_index/mark_id`);
  }

  assert.ok(Array.isArray(diag.exclusions) && diag.exclusions.length >= 1, `${contextLabel}: missing exclusions`);
  assert.ok(diag.explanation && typeof diag.explanation === "object", `${contextLabel}: missing explanation object`);
  for (const field of ["observed_action", "inference", "why", "falsification"]) {
    assert.ok(
      typeof diag.explanation[field] === "string" && diag.explanation[field].trim().length > 0,
      `${contextLabel}: explanation.${field} required`
    );
  }
}

async function run() {
  const taxonomy = loadTaxonomy();
  const taxonomyIds = new Set((taxonomy.categories || []).map((c) => c.id));

  // 1) Schema version and 24-category rule registry coverage.
  assert.equal(SCHEMA_VERSION, "nsc-diagnostic-inference/v1");
  assert.equal(taxonomyIds.size, 24, "Expected 24 M2.1 taxonomy categories");
  for (const catId of taxonomyIds) {
    assert.ok(RULE_REGISTRY[catId], `Missing RULE_REGISTRY entry for ${catId}`);
  }
  assert.equal(Object.keys(RULE_REGISTRY).length, 24);

  // 2) Load and verify fixture corpus.
  const fixturesPath = path.join(__dirname, "..", "data", "diagnostic_fixtures.json");
  const fixturesDoc = JSON.parse(fs.readFileSync(fixturesPath, "utf8"));
  const fixtures = fixturesDoc.fixtures || [];
  assert.ok(fixtures.length >= 42, `Expected >= 42 fixtures, got ${fixtures.length}`);

  const requiredP1Topics = [
    "algebra",
    "functions",
    "logarithms",
    "exponentials",
    "finance",
    "probability",
    "number_patterns",
    "series",
  ];
  const coveredTopics = new Set(fixtures.map((f) => f.topic_id));
  for (const t of requiredP1Topics) {
    assert.ok(coveredTopics.has(t), `Missing Paper 1 topic in fixtures: ${t}`);
  }

  const coveredCategories = new Set();
  let deterministicCount = 0;
  let heuristicCount = 0;
  let ambiguousCount = 0;
  let cleanCorrectCount = 0;
  let combinedCount = 0;

  for (const fx of fixtures) {
    const reasoningSnapshot = JSON.stringify(fx.reasoning_events || []);
    const markSnapshot = JSON.stringify(fx.mark_events || []);

    const out = inferDiagnoses({
      reasoningEvents: fx.reasoning_events || [],
      markEvents: fx.mark_events || [],
      topicId: fx.topic_id,
      questionId: fx.question_id,
      studentCode: fx.student_code,
    });

    // Immutability guarantee: raw evidence must never be mutated.
    assert.equal(JSON.stringify(fx.reasoning_events || []), reasoningSnapshot, `${fx.id}: reasoningEvents mutated`);
    assert.equal(JSON.stringify(fx.mark_events || []), markSnapshot, `${fx.id}: markEvents mutated`);
    assert.equal(out.schema, SCHEMA_VERSION);

    // Every emitted hypothesis must satisfy schema & traceable evidence invariants.
    for (let i = 0; i < out.hypotheses.length; i++) {
      const h = out.hypotheses[i];
      assert.equal(h.rank, i + 1, `${fx.id}: expected sequential rank`);
      assertValidDiagnosis(h, `${fx.id}[${i}]`);
      coveredCategories.add(h.category_id);
      if (i > 0) {
        assert.ok(
          out.hypotheses[i - 1].confidence >= h.confidence,
          `${fx.id}: hypotheses not sorted descending by confidence`
        );
      }
    }

    if (fx.expected_diagnosis_count === 0) {
      cleanCorrectCount += 1;
      assert.equal(
        out.hypotheses.length,
        0,
        `${fx.id}: expected 0 diagnoses for clean work, got ${out.hypotheses.map((h) => h.category_id).join(", ")}`
      );
      assert.equal(out.primary_diagnosis, null);
      assert.equal(out.ambiguous, false);
      continue;
    }

    assert.ok(
      out.hypotheses.length >= (fx.expected_min_hypotheses || 1),
      `${fx.id}: expected >= ${fx.expected_min_hypotheses || 1} hypotheses, got ${out.hypotheses.length}`
    );

    if (fx.expected_primary_category_id) {
      assert.equal(
        out.primary_diagnosis.category_id,
        fx.expected_primary_category_id,
        `${fx.id}: expected primary ${fx.expected_primary_category_id}, got ${out.primary_diagnosis.category_id}`
      );
    }

    if (fx.expected_allowed_top_categories) {
      assert.ok(
        fx.expected_allowed_top_categories.includes(out.primary_diagnosis.category_id),
        `${fx.id}: primary ${out.primary_diagnosis.category_id} not in allowed ${fx.expected_allowed_top_categories.join(", ")}`
      );
      const present = new Set(out.hypotheses.map((h) => h.category_id));
      for (const expectedCat of fx.expected_allowed_top_categories) {
        assert.ok(present.has(expectedCat), `${fx.id}: ambiguous fixture missing hypothesis ${expectedCat}`);
      }
    }

    if (fx.expected_match_kind) {
      assert.equal(
        out.primary_diagnosis.match_kind,
        fx.expected_match_kind,
        `${fx.id}: expected match_kind ${fx.expected_match_kind}, got ${out.primary_diagnosis.match_kind}`
      );
      if (fx.expected_match_kind === "deterministic") deterministicCount += 1;
      if (fx.expected_match_kind === "heuristic") heuristicCount += 1;
    }

    if (fx.expected_ambiguous === true) {
      ambiguousCount += 1;
      assert.equal(out.ambiguous, true, `${fx.id}: expected ambiguous=true`);
      assert.ok(out.hypotheses.length >= 2, `${fx.id}: expected >= 2 ranked hypotheses`);
    }

    if (Array.isArray(fx.expected_also_includes)) {
      const present = new Set(out.hypotheses.map((h) => h.category_id));
      for (const catId of fx.expected_also_includes) {
        assert.ok(present.has(catId), `${fx.id}: expected secondary diagnosis ${catId}`);
      }
    }

    if (fx.expected_requires_mark_citation) {
      combinedCount += 1;
      const hasMarkCite = out.primary_diagnosis.supporting_evidence.some(
        (ev) => ev.source === "mark_event" && ev.mark_id
      );
      assert.ok(hasMarkCite, `${fx.id}: expected primary diagnosis to cite mark_id`);
    }
  }

  for (const catId of taxonomyIds) {
    assert.ok(coveredCategories.has(catId), `M2.1 category not exercised by fixtures: ${catId}`);
  }
  assert.ok(deterministicCount >= 20, "Expected substantial deterministic coverage");
  assert.ok(heuristicCount >= 5, "Expected heuristic coverage");
  assert.ok(ambiguousCount >= 5, "Expected >= 5 ambiguous fixtures");
  assert.ok(cleanCorrectCount >= 5, "Expected >= 5 clean correct fixtures");
  assert.ok(combinedCount >= 5, "Expected >= 5 combined reasoning+mark fixtures");

  // 3) Cross-topic recurrence keeps distinct category_ids strictly separate.
  for (const group of fixturesDoc.recurrence_groups || []) {
    const rec = detectCrossTopicRecurrence(group.records);
    assert.equal(rec.schema, SCHEMA_VERSION);
    assert.equal(
      rec.distinct_category_count,
      group.expected_distinct_categories,
      `${group.id}: expected ${group.expected_distinct_categories} distinct categories, got ${rec.distinct_category_count}`
    );
    const crossIds = rec.cross_topic_patterns.map((p) => p.category_id).sort();
    assert.deepStrictEqual(
      crossIds,
      [...group.expected_cross_topic_category_ids].sort(),
      `${group.id}: cross_topic_patterns mismatch`
    );
    for (const pattern of rec.patterns) {
      assert.equal(pattern.distinct_topic_count, pattern.topics_affected.length);
      assert.equal(pattern.distinct_question_count, pattern.question_ids.length);
      assert.ok(pattern.latest_timestamp, `${group.id}: missing latest_timestamp`);
    }
    if (group.expected_latest_timestamp) {
      const target = rec.patterns.find((p) => p.category_id === group.expected_cross_topic_category_ids[0]);
      assert.equal(target.latest_timestamp, group.expected_latest_timestamp);
    }
  }

  // 4) Guardrail: events with no anchor/observed_action never emit a diagnosis.
  {
    const emptyOut = inferDiagnoses({
      reasoningEvents: [{ step_index: 0, observed_action: "   ", correctness: "incorrect", tags: ["sign_error"] }],
      markEvents: [],
    });
    assert.equal(emptyOut.hypotheses.length, 0);
  }

  // 5) API route contract checks via api/index.js router.
  process.env.LECTURER_JWT_SECRET = "lsec-m24";
  process.env.STUDENT_JWT_SECRET = "ssec-m24";
  const lecturerToken = signJwt({ role: "lecturer" }, "lsec-m24", 3600);
  const noRoleLecturerToken = signJwt({ sub: "admin" }, "lsec-m24", 3600);
  const studentToken = signJwt({ role: "student", student_code: "STU-240" }, "ssec-m24", 3600);
  const noRoleStudentToken = signJwt({ student_code: "STU-240" }, "ssec-m24", 3600);

  const samplePayload = {
    student_code: "STU-240",
    topic_id: "logarithms",
    question_id: "logarithms_002",
    reasoning_events: [
      {
        id: "api-e1",
        student_code: "STU-240",
        step_index: 1,
        observed_action: "Rewrote log(x+3) as log(x) + log(3)",
        correctness: "incorrect",
        tags: ["log_laws"],
      },
    ],
    mark_events: [
      {
        mark_id: "LOG002-M1",
        mark_type: "M",
        max_marks: 2,
        awarded_marks: 0,
        status: "failed",
        reason: "Invalid log expansion.",
        misconception_tags: ["ERR-P1-LOG-LAW-MISAPPLIED"],
      },
    ],
  };

  // 5a) Unauthenticated rejected (401).
  {
    const req = makePostReq("/api/diagnostic-inference", samplePayload);
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 401);
  }

  // 5b) Tokens missing explicit role rejected (401).
  {
    const reqL = makePostReq("/api/diagnostic-inference", samplePayload, {
      "x-lecturer-token": noRoleLecturerToken,
    });
    const resL = makeRes();
    await apiRouter(reqL, resL);
    await resL.done;
    assert.equal(resL.statusCode, 401);

    const reqS = makePostReq("/api/diagnostic-inference", samplePayload, {
      "x-student-token": noRoleStudentToken,
    });
    const resS = makeRes();
    await apiRouter(reqS, resS);
    await resS.done;
    assert.equal(resS.statusCode, 401);
  }

  // 5c) Student with foreign top-level student_code rejected (403).
  {
    const req = makePostReq(
      "/api/diagnostic-inference",
      { ...samplePayload, student_code: "STU-999" },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 403);
  }

  // 5d) Student with foreign event student_code rejected (403).
  {
    const req = makePostReq(
      "/api/diagnostic-inference",
      {
        ...samplePayload,
        student_code: "STU-240",
        reasoning_events: [{ ...samplePayload.reasoning_events[0], student_code: "STU-OTHER" }],
      },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 403);
  }

  // 5e) Valid student request for own evidence returns 200 and preserves schema.
  {
    const req = makePostReq("/api/diagnostic-inference", samplePayload, {
      "x-student-token": studentToken,
    });
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.ok, true);
    assert.equal(out.schema, SCHEMA_VERSION);
    assert.equal(out.result.primary_diagnosis.category_id, "ERR-P1-LOG-LAW-MISAPPLIED");
    assert.equal(out.result.scope.student_code, "STU-240");
  }

  // 5f) Valid lecturer request for any student returns 200.
  {
    const req = makePostReq(
      "/api/diagnostic-inference",
      { ...samplePayload, student_code: "STU-999" },
      { "x-lecturer-token": lecturerToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.result.scope.student_code, "STU-999");
    assert.equal(out.result.primary_diagnosis.match_kind, "deterministic");
  }

  // 5g) Recurrence endpoint auth & separation check.
  {
    const req = makePostReq(
      "/api/diagnostic-inference",
      { action: "recurrence", diagnosis_records: fixturesDoc.recurrence_groups[0].records },
      { "x-lecturer-token": lecturerToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.result.distinct_category_count, 2);
  }

  console.log(
    `OK: diagnostic-inference contract (${fixtures.length} fixtures, ${coveredCategories.size}/24 categories, ${deterministicCount} det, ${heuristicCount} heur, ${ambiguousCount} ambiguous, ${cleanCorrectCount} clean, ${combinedCount} combined)`
  );
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
