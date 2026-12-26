#!/usr/bin/env node
/*
  Contract test: M2.3 structured memo marking rubrics & mark-bearing events
  - Validates data/marking_rubrics.json against schema and M2.1 taxonomy IDs
  - Verifies >= 25 real NSC Paper 1 questions across >= 6 topics match question bank marks
  - Verifies partial method credit (M earned, later A missed)
  - Verifies follow-through (CA) credit when allowed vs denied when disallowed
  - Verifies downstream marks denied after a fatal_conceptual_error
  - Verifies alternate valid methods earn equivalent full marks
  - Verifies validator rejects duplicate mark_id, unknown/self/cyclic depends_on,
    total-mark mismatch, invalid mark_type, and invalid M2.1 taxonomy tags
  - Verifies /api/marking-rubrics GET and lecturer-JWT-protected POST validation/evaluation
*/

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const { loadTaxonomy } = require("../server/cognitive-error-taxonomy");
const {
  loadRubrics,
  getRubricForQuestion,
  validateRubrics,
  evaluateMarkEvents,
} = require("../server/mark-events");
const apiHandler = require("../server/marking-rubrics-api");

function makeGetReq(url, headers = {}) {
  const req = new EventEmitter();
  req.method = "GET";
  req.url = url;
  req.headers = headers;
  return req;
}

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

function loadQuestionBankIndex() {
  const qbDir = path.join(__dirname, "..", "data", "question_bank");
  const index = new Map();
  for (const file of fs.readdirSync(qbDir)) {
    if (!file.endsWith(".json") || file.includes("manifest")) continue;
    const data = JSON.parse(fs.readFileSync(path.join(qbDir, file), "utf8"));
    for (const q of data.questions || []) {
      index.set(q.id, q);
    }
  }
  return index;
}

async function run() {
  const taxonomy = loadTaxonomy();
  const validTaxonomyIds = new Set((taxonomy.categories || []).map((c) => c.id));
  const rubricsDoc = loadRubrics();

  // 1) Canonical rubrics pass validation and meet coverage criteria.
  const validation = validateRubrics(rubricsDoc, validTaxonomyIds);
  assert.equal(
    validation.ok,
    true,
    `Expected marking_rubrics.json to be valid, got: ${validation.errors.join("; ")}`
  );
  assert.ok(
    rubricsDoc.rubrics.length >= 25,
    `Expected >= 25 rubrics, got ${rubricsDoc.rubrics.length}`
  );
  const topics = new Set(rubricsDoc.rubrics.map((r) => r.topic_id));
  assert.ok(
    topics.size >= 6,
    `Expected >= 6 Paper 1 topics, got ${topics.size}: ${Array.from(topics).join(", ")}`
  );

  // Every rubric references a real Paper 1 question with matching marks and topicId.
  const questionIndex = loadQuestionBankIndex();
  let alternateMethodCount = 0;
  for (const rubric of rubricsDoc.rubrics) {
    const q = questionIndex.get(rubric.question_id);
    assert.ok(q, `Unknown question_id in marking_rubrics.json: ${rubric.question_id}`);
    assert.equal(rubric.paper_id, q.paperId, `${rubric.question_id}: paper_id mismatch`);
    assert.equal(rubric.topic_id, q.topicId, `${rubric.question_id}: topic_id mismatch`);
    assert.equal(
      rubric.total_marks,
      q.marks,
      `${rubric.question_id}: total_marks=${rubric.total_marks} != question.marks=${q.marks}`
    );
    if (rubric.methods.some((m) => m.is_primary === false)) {
      alternateMethodCount += 1;
    }
  }
  assert.ok(alternateMethodCount >= 1, "Expected at least 1 rubric with an alternate valid method");

  // 2) Partial method credit (M earned, later A missed).
  {
    const rubric = getRubricForQuestion("algebra_001", rubricsDoc);
    const res = evaluateMarkEvents(rubric, {
      "ALG001-M1": { status: "correct" },
      "ALG001-A1": { status: "correct" },
      "ALG001-A2": { status: "incorrect", note: "Sign slip on second root" },
    });
    assert.equal(res.method_used, "factorisation");
    assert.equal(res.earned_marks, 3);
    assert.equal(res.total_marks, 4);
    assert.equal(res.fatal_error_triggered, false);
    const a2 = res.mark_events.find((e) => e.mark_id === "ALG001-A2");
    assert.equal(a2.awarded_marks, 0);
    assert.equal(a2.status, "failed");
    assert.ok(a2.misconception_tags.includes("ERR-XT-SIGN-PROPAGATION"));
    const m1 = res.mark_events.find((e) => e.mark_id === "ALG001-M1");
    assert.equal(m1.awarded_marks, 2);
    assert.deepStrictEqual(m1.misconception_tags, []);
  }

  // 3) Follow-through (CA) credit allowed vs denied.
  {
    // Allowed: algebra_066 M2 (follow_through_allowed: true), CA1 (true), A2 (true)
    const rubric = getRubricForQuestion("algebra_066", rubricsDoc);
    const allowedRes = evaluateMarkEvents(rubric, {
      "ALG066-M1": { status: "correct" },
      "ALG066-A1": { status: "incorrect", note: "Slipped 9/3 = 2" },
      "ALG066-M2": { status: "consistent", consistent_with_prior: true },
      "ALG066-CA1": { status: "consistent", consistent_with_prior: true },
      "ALG066-A2": { status: "consistent", consistent_with_prior: true },
    });
    assert.equal(allowedRes.method_used, "elimination");
    assert.equal(allowedRes.earned_marks, 5); // M1(2) + M2(1) + CA1(1) + A2(1); A1(1) missed
    assert.equal(
      allowedRes.mark_events.find((e) => e.mark_id === "ALG066-CA1").status,
      "awarded_ca"
    );

    // Denied: logarithms_076 A1 has follow_through_allowed: false when M4 failed.
    const logRubric = getRubricForQuestion("logarithms_076", rubricsDoc);
    const deniedRes = evaluateMarkEvents(logRubric, {
      "LOG076-M1": { status: "correct" },
      "LOG076-M2": { status: "correct" },
      "LOG076-M3": { status: "correct" },
      "LOG076-M4": { status: "incorrect", note: "Bad factor pair" },
      "LOG076-A1": { status: "consistent", consistent_with_prior: true },
      "LOG076-CA1": { status: "consistent", consistent_with_prior: true },
    });
    const a1 = deniedRes.mark_events.find((e) => e.mark_id === "LOG076-A1");
    const ca1 = deniedRes.mark_events.find((e) => e.mark_id === "LOG076-CA1");
    assert.equal(a1.awarded_marks, 0);
    assert.equal(a1.status, "denied_no_follow_through");
    assert.equal(ca1.awarded_marks, 1);
    assert.equal(ca1.status, "awarded_ca");
    assert.equal(deniedRes.earned_marks, 4); // M1(1)+M2(1)+M3(1)+CA1(1)
  }

  // 4) Downstream marks denied after a fatal_conceptual_error (independent step preserved).
  {
    const logRubric = getRubricForQuestion("logarithms_076", rubricsDoc);
    const fatalRes = evaluateMarkEvents(logRubric, {
      "LOG076-M1": { status: "correct" }, // independent domain check
      "LOG076-M2": { status: "incorrect", note: "Wrote log(x+1+x-2)" }, // fatal!
      "LOG076-M3": { status: "correct" },
      "LOG076-M4": { status: "correct" },
      "LOG076-A1": { status: "correct" },
      "LOG076-CA1": { status: "correct" },
    });
    assert.equal(fatalRes.fatal_error_triggered, true);
    assert.deepStrictEqual(fatalRes.fatal_mark_ids, ["LOG076-M2"]);
    assert.equal(fatalRes.earned_marks, 1); // Only independent M1 survives
    for (const id of ["LOG076-M3", "LOG076-M4", "LOG076-A1", "LOG076-CA1"]) {
      const ev = fatalRes.mark_events.find((e) => e.mark_id === id);
      assert.equal(ev.awarded_marks, 0, `Expected ${id} denied after fatal error`);
      assert.equal(ev.status, "denied_fatal_error");
    }
  }

  // 5) Alternate valid methods earn equivalent full marks.
  {
    const algRubric = getRubricForQuestion("algebra_001", rubricsDoc);
    const altRes = evaluateMarkEvents(algRubric, {
      "ALG001-ALT-M1": { status: "correct" },
      "ALG001-ALT-M2": { status: "correct" },
      "ALG001-ALT-A1": { status: "correct" },
      "ALG001-ALT-A2": { status: "correct" },
    });
    assert.equal(altRes.method_used, "quadratic_formula");
    assert.equal(altRes.is_alternate_method, true);
    assert.equal(altRes.earned_marks, 4);
    assert.equal(altRes.total_marks, 4);
    assert.equal(altRes.fatal_error_triggered, false);

    // Also test finance_001 alternate method (I = Prt, A = P + I).
    const finRubric = getRubricForQuestion("finance_001", rubricsDoc);
    const finAlt = evaluateMarkEvents(finRubric, {
      "FIN001-ALT-M1": { status: "correct" },
      "FIN001-ALT-M2": { status: "correct" },
      "FIN001-ALT-CA1": { status: "correct" },
    });
    assert.equal(finAlt.method_used, "interest_plus_principal");
    assert.equal(finAlt.is_alternate_method, true);
    assert.equal(finAlt.earned_marks, finRubric.total_marks);
  }

  // 6) Validator rejects malformed rubrics.
  // 6a) Duplicate mark_id inside same method.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    const steps = broken.rubrics[0].methods[0].steps;
    steps[1].mark_id = steps[0].mark_id;
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("duplicate mark_id")));
  }

  // 6b) Duplicate mark_id across methods in same rubric.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    broken.rubrics[0].methods[1].steps[0].mark_id =
      broken.rubrics[0].methods[0].steps[0].mark_id;
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("duplicate mark_id")));
  }

  // 6c) Unknown / missing depends_on.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    broken.rubrics[0].methods[0].steps[1].depends_on = ["DOES-NOT-EXIST"];
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("unknown mark_id")));
  }

  // 6d) Self-referencing depends_on.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    const step = broken.rubrics[0].methods[0].steps[0];
    step.depends_on = [step.mark_id];
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("cannot reference itself")));
  }

  // 6e) Cyclic depends_on (A -> B -> A).
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    const steps = broken.rubrics[0].methods[0].steps;
    steps[0].depends_on = [steps[1].mark_id];
    steps[1].depends_on = [steps[0].mark_id];
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("cyclic depends_on")));
  }

  // 6f) Total-mark mismatch.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    broken.rubrics[0].methods[0].steps[0].mark_value += 1;
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("total-mark mismatch")));
  }

  // 6g) Invalid mark_type.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    broken.rubrics[0].methods[0].steps[0].mark_type = "BONUS";
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("mark_type")));
  }

  // 6h) Invalid M2.1 taxonomy tag.
  {
    const broken = JSON.parse(JSON.stringify(rubricsDoc));
    broken.rubrics[0].methods[0].steps[0].misconception_tags.push("ERR-FAKE-NOT-IN-M21");
    const res = validateRubrics(broken, validTaxonomyIds);
    assert.equal(res.ok, false);
    assert.ok(res.errors.some((e) => e.includes("ERR-FAKE-NOT-IN-M21")));
  }

  // 7) API route contract checks.
  process.env.LECTURER_JWT_SECRET = "lsec-m23";
  process.env.STUDENT_JWT_SECRET = "ssec-m23";
  const lecturerToken = signJwt({ role: "lecturer" }, "lsec-m23", 3600);
  const studentToken = signJwt({ role: "student", student_code: "STU-200" }, "ssec-m23", 3600);

  // GET all
  {
    const req = makeGetReq("/api/marking-rubrics");
    const res = makeRes();
    await apiHandler(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.ok, true);
    assert.equal(out.count, rubricsDoc.rubrics.length);
  }
  // GET single + topic filter + 404
  {
    const req = makeGetReq("/api/marking-rubrics?question_id=logarithms_076");
    const res = makeRes();
    await apiHandler(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    assert.equal(JSON.parse(res.body).rubric.total_marks, 6);

    const reqTopic = makeGetReq("/api/marking-rubrics?topic_id=finance");
    const resTopic = makeRes();
    await apiHandler(reqTopic, resTopic);
    await resTopic.done;
    assert.equal(resTopic.statusCode, 200);
    assert.ok(JSON.parse(resTopic.body).count >= 3);

    const reqMissing = makeGetReq("/api/marking-rubrics?question_id=no_such_question");
    const resMissing = makeRes();
    await apiHandler(reqMissing, resMissing);
    await resMissing.done;
    assert.equal(resMissing.statusCode, 404);
  }
  // POST requires lecturer JWT
  {
    const reqNoAuth = makePostReq("/api/marking-rubrics", {
      action: "validate",
      rubric: rubricsDoc.rubrics[0],
    });
    const resNoAuth = makeRes();
    await apiHandler(reqNoAuth, resNoAuth);
    await resNoAuth.done;
    assert.equal(resNoAuth.statusCode, 401);

    const reqStudent = makePostReq(
      "/api/marking-rubrics",
      { action: "validate", rubric: rubricsDoc.rubrics[0] },
      { "x-lecturer-token": studentToken }
    );
    const resStudent = makeRes();
    await apiHandler(reqStudent, resStudent);
    await resStudent.done;
    assert.equal(resStudent.statusCode, 401);
  }
  // POST lecturer validate ok + bad + evaluate
  {
    const reqOk = makePostReq(
      "/api/marking-rubrics",
      { action: "validate", rubric: rubricsDoc.rubrics[0] },
      { "x-lecturer-token": lecturerToken }
    );
    const resOk = makeRes();
    await apiHandler(reqOk, resOk);
    await resOk.done;
    assert.equal(resOk.statusCode, 200);
    assert.equal(JSON.parse(resOk.body).ok, true);

    const badRubric = JSON.parse(JSON.stringify(rubricsDoc.rubrics[0]));
    badRubric.methods[0].steps[0].misconception_tags = ["ERR-NOPE"];
    const reqBad = makePostReq(
      "/api/marking-rubrics",
      { action: "validate", rubric: badRubric },
      { "x-lecturer-token": lecturerToken }
    );
    const resBad = makeRes();
    await apiHandler(reqBad, resBad);
    await resBad.done;
    assert.equal(resBad.statusCode, 400);

    const reqEval = makePostReq(
      "/api/marking-rubrics",
      {
        action: "evaluate",
        question_id: "series_001",
        observed_steps: {
          "SER001-ALT-M1": { status: "correct" },
          "SER001-ALT-M2": { status: "correct" },
          "SER001-ALT-CA1": { status: "correct" },
        },
      },
      { "x-lecturer-token": lecturerToken }
    );
    const resEval = makeRes();
    await apiHandler(reqEval, resEval);
    await resEval.done;
    assert.equal(resEval.statusCode, 200);
    const evalOut = JSON.parse(resEval.body);
    assert.equal(evalOut.result.method_used, "last_term_sum_form");
    assert.equal(evalOut.result.earned_marks, 5);
  }

  console.log(
    `OK: mark-events contract (${rubricsDoc.rubrics.length} rubrics, ${topics.size} topics, ${alternateMethodCount} with alternate methods)`
  );
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
