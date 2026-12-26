#!/usr/bin/env node
/*
  Contract test: M2.5 remediation and transfer intervention mappings
  - Validates 24/24 M2.1 taxonomy categories have valid intervention_class & transfer_check_class
  - Verifies full 6-stage sequence:
    explanation -> contrast_example -> guided_drill -> independent_drill -> transfer_challenge -> confidence_check
  - Verifies deterministic output given identical inputs
  - Verifies failedScoredAttempts >= 3 escalates to lecturer_required with evidence summary + next_action
  - Verifies interventionHistory avoids repeating failed strategies and escalates when exhausted
  - Verifies transfer_challenge is structurally distinct (never near-copy with same question_id or prompt)
  - Verifies markEvents summary flows into the recommendation explanation when present
  - Verifies confidence-gap calibration signal (|gap| >= 20)
  - Verifies append-only history_record shape and input immutability
  - Verifies /api/remediation auth (405, 401 unauth, 401 missing role, 403 foreign student_code, 200 valid, 400 bad body)
*/

const assert = require("assert");
const { EventEmitter } = require("events");

const { signJwt } = require("../server/_utils");
const { loadTaxonomy } = require("../server/cognitive-error-taxonomy");
const { inferDiagnoses } = require("../server/diagnostic-inference");
const {
  SCHEMA_VERSION,
  SEQUENCE_STAGES,
  VALID_INTERVENTION_CLASSES,
  loadInterventionMappings,
  validateInterventionMappings,
  getMappingForCategory,
  recommendIntervention,
} = require("../server/remediation-engine");
const apiRouter = require("../api/index");

function makeReq(method, url, body, headers = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  req.headers = headers;
  process.nextTick(() => {
    if (body !== undefined) {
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

async function run() {
  const taxonomy = loadTaxonomy();
  const taxonomyCategories = taxonomy.categories || [];
  assert.equal(taxonomyCategories.length, 24, "Expected 24 M2.1 taxonomy categories");

  // 1) Validate schema version, sequence stages, and 24/24 mapping coverage.
  assert.equal(SCHEMA_VERSION, "nsc-remediation-interventions/v1");
  assert.deepStrictEqual(SEQUENCE_STAGES, [
    "explanation",
    "contrast_example",
    "guided_drill",
    "independent_drill",
    "transfer_challenge",
    "confidence_check",
  ]);
  assert.deepStrictEqual(VALID_INTERVENTION_CLASSES, [
    "conceptual_repair",
    "procedural_fluency",
    "exam_language_decoding",
    "trap_resistance",
    "confidence_calibration",
    "lecturer_required",
  ]);

  const mappingsDoc = loadInterventionMappings();
  const validation = validateInterventionMappings(mappingsDoc, taxonomy);
  assert.equal(
    validation.ok,
    true,
    `Intervention mapping validation failed:\n${validation.errors.join("\n")}`
  );
  assert.equal(mappingsDoc.mappings.length, 24, "Expected exactly 24 mappings");

  // Check every M2.1 category produces a complete 6-stage deterministic recommendation.
  const servedAtFixed = "2026-12-26T05:30:00.000Z";
  for (const cat of taxonomyCategories) {
    const mapping = getMappingForCategory(cat.id, mappingsDoc);
    assert.ok(mapping, `Missing mapping for ${cat.id}`);
    assert.ok(
      VALID_INTERVENTION_CLASSES.includes(mapping.intervention_class),
      `${cat.id}: invalid intervention_class ${mapping.intervention_class}`
    );
    assert.equal(
      mapping.transfer_check_class,
      cat.transfer_check_class,
      `${cat.id}: transfer_check_class mismatch`
    );
    assert.ok(
      Array.isArray(mapping.alternate_strategies) && mapping.alternate_strategies.length >= 2,
      `${cat.id}: expected >= 2 alternate strategies`
    );

    const rec = recommendIntervention({
      diagnosis: {
        category_id: cat.id,
        label: cat.label,
        confidence: 0.9,
        match_kind: "deterministic",
        question_id: `Q-${cat.id}`,
        student_code: "STU-M25",
        explanation: { observed_action: `Sample evidence for ${cat.id}` },
      },
      servedAt: servedAtFixed,
    });

    assert.equal(rec.schema_version, SCHEMA_VERSION);
    assert.deepStrictEqual(
      rec.sequence.map((s) => s.stage),
      SEQUENCE_STAGES,
      `${cat.id}: sequence stages mismatch`
    );
    assert.equal(rec.transfer_challenge.distinct_from_source_question, true);
    assert.notEqual(rec.transfer_challenge.transfer_question_id, `Q-${cat.id}`);
    assert.equal(rec.transfer_challenge.near_copy_allowed, false);
    assert.equal(rec.history_record.category_id, cat.id);
    assert.equal(rec.history_record.strategy_id, rec.strategy_id);
    assert.equal(rec.history_record.served_at, servedAtFixed);
  }

  // 2) Full M2.4 -> M2.5 integration with M2.3 markEvents summary + determinism + immutability.
  const reasoningEvents = [
    {
      id: "ev-log-1",
      student_code: "STU-101",
      step_index: 1,
      observed_action: "Rewrote log(x+3) as log(x) + log(3)",
      correctness: "incorrect",
      tags: ["log_laws"],
    },
  ];
  const markEvents = [
    {
      mark_id: "LOG002-M1",
      mark_type: "M",
      max_marks: 2,
      awarded_marks: 2,
      status: "awarded",
      reason: "Correctly stated log equation setup.",
      misconception_tags: [],
    },
    {
      mark_id: "LOG002-M2",
      mark_type: "M",
      max_marks: 2,
      awarded_marks: 0,
      status: "failed",
      reason: "Applied illegal log(a+b) split.",
      misconception_tags: ["ERR-P1-LOG-LAW-MISAPPLIED"],
    },
    {
      mark_id: "LOG002-A1",
      mark_type: "A",
      max_marks: 1,
      awarded_marks: 0,
      status: "denied_fatal_error",
      reason: "Downstream answer denied after fatal error.",
      misconception_tags: [],
    },
  ];

  const diagOutput = inferDiagnoses({
    reasoningEvents,
    markEvents,
    topicId: "logarithms",
    questionId: "logarithms_002",
    studentCode: "STU-101",
  });

  const diagSnapshot = JSON.stringify(diagOutput);
  const marksSnapshot = JSON.stringify(markEvents);

  const recA = recommendIntervention({
    diagnosis: diagOutput,
    markEvents,
    failedScoredAttempts: 1,
    remediationCompleted: false,
    servedAt: servedAtFixed,
  });
  const recB = recommendIntervention({
    diagnosis: diagOutput,
    markEvents,
    failedScoredAttempts: 1,
    remediationCompleted: false,
    servedAt: servedAtFixed,
  });

  assert.deepStrictEqual(recA, recB, "Recommendation must be strictly deterministic");
  assert.equal(JSON.stringify(diagOutput), diagSnapshot, "diagnosis input mutated");
  assert.equal(JSON.stringify(markEvents), marksSnapshot, "markEvents input mutated");
  assert.equal(recA.category_id, "ERR-P1-LOG-LAW-MISAPPLIED");
  assert.equal(recA.intervention_class, "conceptual_repair");
  assert.equal(recA.escalated_to_lecturer, false);

  // Verify markEvents summary flows into explanation + explanation stage.
  assert.equal(recA.marks_breakdown.awarded_marks, 2);
  assert.equal(recA.marks_breakdown.total_marks, 5);
  assert.equal(recA.marks_breakdown.lost_marks, 3);
  assert.ok(recA.explanation.marks_summary.includes("2/5 earned"));
  assert.ok(recA.explanation.marks_summary.includes("3 lost"));
  assert.ok(recA.explanation.marks_summary.includes("LOG002-M1"));
  assert.ok(recA.explanation.marks_summary.includes("LOG002-M2"));
  assert.ok(recA.explanation.rendered_explanation.includes("2/5 earned"));
  assert.equal(recA.sequence[0].marks_summary, recA.explanation.marks_summary);

  // 3) 3-failure mastery rule: failedScoredAttempts = 2 does NOT escalate; >= 3 MUST escalate.
  {
    const atTwo = recommendIntervention({
      diagnosis: diagOutput,
      markEvents,
      failedScoredAttempts: 2,
      servedAt: servedAtFixed,
    });
    assert.equal(atTwo.escalated_to_lecturer, false);
    assert.notEqual(atTwo.intervention_class, "lecturer_required");

    const atThree = recommendIntervention({
      diagnosis: diagOutput,
      markEvents,
      failedScoredAttempts: 3,
      servedAt: servedAtFixed,
    });
    assert.equal(atThree.escalated_to_lecturer, true);
    assert.equal(atThree.intervention_class, "lecturer_required");
    assert.equal(atThree.escalation_reason, "three_failed_scored_attempts");
    assert.equal(atThree.evidence_summary.failed_scored_attempts, 3);
    assert.ok(atThree.evidence_summary.marks_summary.includes("2/5 earned"));
    assert.ok(atThree.next_action.toLowerCase().includes("lecturer"));
    assert.equal(atThree.history_record.outcome, "escalated");

    const atFour = recommendIntervention({
      diagnosis: diagOutput,
      failedScoredAttempts: 4,
      servedAt: servedAtFixed,
    });
    assert.equal(atFour.intervention_class, "lecturer_required");
    assert.equal(atFour.escalated_to_lecturer, true);
  }

  // 4) interventionHistory avoids repeating ineffective strategies and escalates when exhausted.
  {
    const logMapping = getMappingForCategory("ERR-P1-LOG-LAW-MISAPPLIED", mappingsDoc);
    const primaryId = logMapping.strategy_id;
    const alt1Id = logMapping.alternate_strategies[0].strategy_id;
    const alt2Id = logMapping.alternate_strategies[1].strategy_id;

    // History for a different category or different student must NOT skip primary.
    const unrelatedHistory = [
      {
        strategy_id: primaryId,
        category_id: "ERR-XT-SIGN-PROPAGATION",
        outcome: "failed",
        transfer_passed: false,
        student_code: "STU-101",
      },
      {
        strategy_id: primaryId,
        category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
        outcome: "failed",
        transfer_passed: false,
        student_code: "STU-OTHER",
      },
    ];
    const noRotate = recommendIntervention({
      diagnosis: diagOutput,
      interventionHistory: unrelatedHistory,
      servedAt: servedAtFixed,
    });
    assert.equal(noRotate.strategy_id, primaryId);
    assert.equal(noRotate.strategy_rotated, false);

    // One ineffective attempt rotates to alternate_strategies[0].
    const history1 = [
      {
        strategy_id: primaryId,
        category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
        outcome: "ineffective",
        served_at: "2026-12-25T10:00:00.000Z",
        transfer_passed: false,
        question_id: "logarithms_001",
        student_code: "STU-101",
      },
    ];
    const history1Snap = JSON.stringify(history1);
    const rotated1 = recommendIntervention({
      diagnosis: diagOutput,
      interventionHistory: history1,
      servedAt: servedAtFixed,
    });
    assert.equal(JSON.stringify(history1), history1Snap, "interventionHistory mutated");
    assert.equal(rotated1.strategy_rotated, true);
    assert.equal(rotated1.strategy_id, alt1Id);
    assert.notEqual(rotated1.strategy_id, primaryId);
    assert.deepStrictEqual(rotated1.skipped_strategy_ids, [primaryId]);

    // Two ineffective attempts rotate to alternate_strategies[1].
    const history2 = [
      ...history1,
      {
        strategy_id: alt1Id,
        category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
        outcome: "failed",
        transfer_passed: false,
        student_code: "STU-101",
      },
    ];
    const rotated2 = recommendIntervention({
      diagnosis: diagOutput,
      interventionHistory: history2,
      servedAt: servedAtFixed,
    });
    assert.equal(rotated2.strategy_rotated, true);
    assert.equal(rotated2.strategy_id, alt2Id);
    assert.deepStrictEqual(rotated2.skipped_strategy_ids, [primaryId, alt1Id]);

    // Exhausting all strategies escalates to lecturer_required.
    const historyAll = [
      ...history2,
      {
        strategy_id: alt2Id,
        category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
        outcome: "repeat_error",
        transfer_passed: false,
        student_code: "STU-101",
      },
    ];
    const exhausted = recommendIntervention({
      diagnosis: diagOutput,
      interventionHistory: historyAll,
      servedAt: servedAtFixed,
    });
    assert.equal(exhausted.escalated_to_lecturer, true);
    assert.equal(exhausted.intervention_class, "lecturer_required");
    assert.equal(exhausted.escalation_reason, "strategies_exhausted");
    assert.ok(exhausted.next_action.toLowerCase().includes("lecturer"));
  }

  // 5) remediationCompleted mandates a structurally different transfer_challenge.
  {
    const transferRec = recommendIntervention({
      diagnosis: diagOutput,
      remediationCompleted: true,
      sourceQuestionId: "logarithms_002",
      sourcePrompt: "Solve log(x+3) = log(x) + log(3)",
      servedAt: servedAtFixed,
    });
    assert.equal(transferRec.remediation_completed, true);
    assert.equal(transferRec.transfer_challenge.required, true);
    assert.equal(transferRec.transfer_challenge.status, "ready_for_transfer");
    assert.equal(transferRec.transfer_challenge.mandatory_next_stage, "transfer_challenge");
    assert.equal(transferRec.transfer_challenge.near_copy_allowed, false);
    assert.equal(transferRec.transfer_challenge.distinct_from_source_question, true);
    assert.notEqual(transferRec.transfer_challenge.transfer_question_id, "logarithms_002");
    assert.notEqual(
      transferRec.transfer_challenge.prompt.trim().toLowerCase(),
      "solve log(x+3) = log(x) + log(3)"
    );
    assert.ok(transferRec.transfer_challenge.skill_marker.includes(transferRec.transfer_check_class));
    assert.equal(transferRec.history_record.outcome, "transfer_pending");
  }

  // 6) High confidence mismatch (|confidenceGap| >= 20) flags confidence_calibration focus.
  {
    const highGap = recommendIntervention({
      diagnosis: diagOutput,
      confidenceGap: 30,
      servedAt: servedAtFixed,
    });
    assert.equal(highGap.confidence_calibration_required, true);
    assert.equal(highGap.confidence_gap, 30);
    assert.ok(highGap.secondary_focus.includes("confidence_calibration"));
    assert.equal(highGap.sequence[5].calibration_required, true);
    assert.equal(highGap.sequence[5].confidence_gap, 30);
    assert.ok(highGap.explanation.confidence_calibration_note);

    const negHighGap = recommendIntervention({
      diagnosis: diagOutput,
      confidenceGap: -25,
      servedAt: servedAtFixed,
    });
    assert.equal(negHighGap.confidence_calibration_required, true);
    assert.ok(negHighGap.secondary_focus.includes("confidence_calibration"));

    const lowGap = recommendIntervention({
      diagnosis: diagOutput,
      confidenceGap: 10,
      servedAt: servedAtFixed,
    });
    assert.equal(lowGap.confidence_calibration_required, false);
    assert.deepStrictEqual(lowGap.secondary_focus, []);
    assert.equal(lowGap.sequence[5].calibration_required, false);
  }

  // 7) Append-only history_record shape verification.
  {
    const requiredKeys = [
      "strategy_id",
      "category_id",
      "outcome",
      "served_at",
      "transfer_passed",
      "question_id",
      "student_code",
    ];
    for (const k of requiredKeys) {
      assert.ok(
        Object.prototype.hasOwnProperty.call(recA.history_record, k),
        `history_record missing required key: ${k}`
      );
    }
    assert.equal(recA.history_record.student_code, "STU-101");
    assert.equal(recA.history_record.question_id, "logarithms_002");
    assert.equal(recA.history_record.transfer_passed, null);
  }

  // 8) /api/remediation route contract & JWT auth checks.
  process.env.LECTURER_JWT_SECRET = "lsec-m25";
  process.env.STUDENT_JWT_SECRET = "ssec-m25";
  const lecturerToken = signJwt({ role: "lecturer" }, "lsec-m25", 3600);
  const noRoleLecturerToken = signJwt({ sub: "admin" }, "lsec-m25", 3600);
  const studentToken = signJwt({ role: "student", student_code: "STU-101" }, "ssec-m25", 3600);
  const noRoleStudentToken = signJwt({ student_code: "STU-101" }, "ssec-m25", 3600);

  const apiPayload = {
    student_code: "STU-101",
    topic_id: "logarithms",
    question_id: "logarithms_002",
    diagnosis: diagOutput,
    mark_events: markEvents,
    failed_scored_attempts: 1,
    confidence_gap: 25,
    remediation_completed: true,
    intervention_history: [],
  };

  // 8a) Non-POST rejected (405).
  {
    const req = makeReq("GET", "/api/remediation", undefined, {
      "x-lecturer-token": lecturerToken,
    });
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 405);
  }

  // 8b) Unauthenticated rejected (401).
  {
    const req = makeReq("POST", "/api/remediation", apiPayload);
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 401);
  }

  // 8c) Tokens missing explicit role rejected (401).
  {
    const reqL = makeReq("POST", "/api/remediation", apiPayload, {
      "x-lecturer-token": noRoleLecturerToken,
    });
    const resL = makeRes();
    await apiRouter(reqL, resL);
    await resL.done;
    assert.equal(resL.statusCode, 401);

    const reqS = makeReq("POST", "/api/remediation", apiPayload, {
      "x-student-token": noRoleStudentToken,
    });
    const resS = makeRes();
    await apiRouter(reqS, resS);
    await resS.done;
    assert.equal(resS.statusCode, 401);
  }

  // 8d) Student with foreign top-level student_code rejected (403).
  {
    const req = makeReq(
      "POST",
      "/api/remediation",
      { ...apiPayload, student_code: "STU-999" },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 403);
  }

  // 8e) Student with foreign diagnosis.scope.student_code rejected (403).
  {
    const req = makeReq(
      "POST",
      "/api/remediation",
      {
        ...apiPayload,
        student_code: "STU-101",
        diagnosis: { ...diagOutput, scope: { ...diagOutput.scope, student_code: "STU-FOREIGN" } },
      },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 403);
  }

  // 8f) Student with foreign intervention_history entry rejected (403).
  {
    const req = makeReq(
      "POST",
      "/api/remediation",
      {
        ...apiPayload,
        intervention_history: [
          {
            strategy_id: "STR-1",
            category_id: "ERR-P1-LOG-LAW-MISAPPLIED",
            student_code: "STU-OTHER",
            outcome: "failed",
          },
        ],
      },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 403);
  }

  // 8g) Missing diagnosis rejected (400).
  {
    const req = makeReq(
      "POST",
      "/api/remediation",
      { student_code: "STU-101" },
      { "x-student-token": studentToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 400);
  }

  // 8h) Valid student request returns 200.
  {
    const req = makeReq("POST", "/api/remediation", apiPayload, {
      "x-student-token": studentToken,
    });
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.ok, true);
    assert.equal(out.schema_version, SCHEMA_VERSION);
    assert.equal(out.result.category_id, "ERR-P1-LOG-LAW-MISAPPLIED");
    assert.equal(out.result.student_code, "STU-101");
    assert.equal(out.result.confidence_calibration_required, true);
    assert.equal(out.result.transfer_challenge.status, "ready_for_transfer");
    assert.ok(out.result.explanation.marks_summary.includes("2/5 earned"));
  }

  // 8i) Valid lecturer request for any student (with 3-failure escalation) returns 200.
  {
    const req = makeReq(
      "POST",
      "/api/remediation",
      { ...apiPayload, student_code: "STU-999", failed_scored_attempts: 3 },
      { "x-lecturer-token": lecturerToken }
    );
    const res = makeRes();
    await apiRouter(req, res);
    await res.done;
    assert.equal(res.statusCode, 200);
    const out = JSON.parse(res.body);
    assert.equal(out.ok, true);
    assert.equal(out.result.student_code, "STU-999");
    assert.equal(out.result.intervention_class, "lecturer_required");
    assert.equal(out.result.escalated_to_lecturer, true);
  }

  console.log(
    `OK: remediation contract (${mappingsDoc.mappings.length}/24 categories, ${SEQUENCE_STAGES.length} stages, ${VALID_INTERVENTION_CLASSES.length} classes, 3-fail escalation, history rotation & exhaustion, distinct transfer, mark summary, confidence calibration, API auth 405/401/403/400/200)`
  );
}

run().catch((err) => {
  console.error(err && err.stack ? err.stack : String(err));
  process.exit(1);
});
