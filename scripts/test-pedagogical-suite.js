#!/usr/bin/env node
/*
  Pedagogical Contract Test Suite (M2.6 — Milestone M2 Exit Gate, Issue #23)
  -------------------------------------------------------------------------
  Parameterized end-to-end runner executing:
    M2.3 mark-bearing event evaluation (when rubric attached)
      -> M2.4 evidence-based diagnostic inference
        -> M2.5 remediation, escalation, calibration & transfer recommendation

  Usage:
    node scripts/test-pedagogical-suite.js                 # defaults to --paper paper1
    node scripts/test-pedagogical-suite.js --paper paper1
    node scripts/test-pedagogical-suite.js --paper all

  Exits 1 on ANY regression across taxonomy, marks, follow-through, fatal denial,
  negative assertions, intervention selection, escalation, calibration, or transfer.
*/

const fs = require("fs");
const path = require("path");

const { loadTaxonomy } = require("../server/cognitive-error-taxonomy");
const {
  loadRubrics,
  getRubricForQuestion,
  evaluateMarkEvents,
} = require("../server/mark-events");
const {
  SCHEMA_VERSION: DIAGNOSTIC_SCHEMA_VERSION,
  RULE_REGISTRY,
  inferDiagnoses,
} = require("../server/diagnostic-inference");
const {
  SCHEMA_VERSION: REMEDIATION_SCHEMA_VERSION,
  SEQUENCE_STAGES,
  VALID_INTERVENTION_CLASSES,
  recommendIntervention,
} = require("../server/remediation-engine");

const EXPECTED_FIXTURES_SCHEMA = "nsc-pedagogical-fixtures/v1";
const FIXED_SERVED_AT = "2026-12-26T05:45:00.000Z";
const DEFAULT_FIXTURES_PATH = path.join(
  __dirname,
  "..",
  "data",
  "pedagogical_fixtures.json"
);

const REQUIRED_PAPER1_FAMILIES = [
  "algebra",
  "functions",
  "finance",
  "probability",
  "patterns_series",
  "exponentials_logarithms",
];

const REQUIRED_PAPER1_TOPICS = [
  "algebra",
  "functions",
  "finance",
  "probability",
  "number_patterns",
  "series",
  "exponentials",
  "logarithms",
];

const REQUIRED_SCENARIOS = [
  "clean_correct",
  "final_answer_correct_method_invalid",
  "valid_method_arithmetic_slip",
  "fatal_conceptual_error",
  "alternate_valid_method",
  "ambiguous_multi_hypothesis",
  "confidence_mismatch",
  "strategy_rotation_or_escalation",
  "transfer_distinctness",
];

const MIN_PAPER1_FIXTURES = 64;

function parseArgs(argv) {
  let paper = "paper1";
  let fixturesPath = DEFAULT_FIXTURES_PATH;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--paper" && i + 1 < argv.length) {
      paper = String(argv[++i]).trim().toLowerCase();
    } else if (arg.startsWith("--paper=")) {
      paper = arg.slice("--paper=".length).trim().toLowerCase();
    } else if (arg === "--fixtures" && i + 1 < argv.length) {
      fixturesPath = path.resolve(argv[++i]);
    } else if (arg.startsWith("--fixtures=")) {
      fixturesPath = path.resolve(arg.slice("--fixtures=".length));
    }
  }

  return { paper, fixturesPath };
}

function summarizeLearnerEvidence(fx, evaluatedMarks) {
  const parts = [];
  const events = Array.isArray(fx.reasoning_events) ? fx.reasoning_events : [];
  if (events.length > 0) {
    const eventText = events
      .map((e) => `[step ${e.step_index ?? "?"} ${e.correctness || "?"}] ${e.observed_action || ""}`)
      .join(" | ");
    parts.push(`reasoning: ${eventText}`);
  }
  if (evaluatedMarks) {
    const stepText = evaluatedMarks.mark_events
      .map((m) => `${m.mark_id}:${m.status}(${m.awarded_marks}/${m.max_marks})`)
      .join(", ");
    parts.push(`marks(${evaluatedMarks.earned_marks}/${evaluatedMarks.total_marks}): ${stepText}`);
  } else if (Array.isArray(fx.mark_events) && fx.mark_events.length > 0) {
    const stepText = fx.mark_events
      .map((m) => `${m.mark_id}:${m.status}(${m.awarded_marks}/${m.max_marks})`)
      .join(", ");
    parts.push(`mark_events: ${stepText}`);
  }
  if (fx.remediation_input) {
    const ri = fx.remediation_input;
    const extras = [];
    if (ri.failed_scored_attempts !== undefined) extras.push(`failedAttempts=${ri.failed_scored_attempts}`);
    if (ri.confidence_gap !== undefined && ri.confidence_gap !== null) extras.push(`confidenceGap=${ri.confidence_gap}`);
    if (ri.remediation_completed !== undefined) extras.push(`remediationCompleted=${ri.remediation_completed}`);
    if (Array.isArray(ri.intervention_history) && ri.intervention_history.length > 0) {
      extras.push(`history=[${ri.intervention_history.map((h) => `${h.strategy_id}:${h.outcome}`).join(",")}]`);
    }
    if (extras.length > 0) parts.push(`remediation_ctx: ${extras.join(", ")}`);
  }
  return parts.join(" ; ") || "(empty)";
}

function recordFailure(failures, fx, violatedRule, expected, actual, evaluatedMarks) {
  failures.push({
    fixture_id: fx.id || "(unknown)",
    paper_id: fx.paper_id || "(unknown)",
    family: fx.family || "(unknown)",
    scenario: fx.scenario || "(unknown)",
    evidence: summarizeLearnerEvidence(fx, evaluatedMarks),
    expected,
    actual,
    violated_rule: violatedRule,
  });
}

function validateFixtureCorpus(fixturesDoc, selectedPaper) {
  const errors = [];

  if (!fixturesDoc || typeof fixturesDoc !== "object" || Array.isArray(fixturesDoc)) {
    return ["Fixtures root must be a JSON object"];
  }
  if (fixturesDoc.schema_version !== EXPECTED_FIXTURES_SCHEMA) {
    errors.push(
      `schema_version must be "${EXPECTED_FIXTURES_SCHEMA}", got "${fixturesDoc.schema_version}"`
    );
  }
  if (!Array.isArray(fixturesDoc.paper_registry) || fixturesDoc.paper_registry.length === 0) {
    errors.push("paper_registry must be a non-empty array");
  }
  if (!Array.isArray(fixturesDoc.fixtures) || fixturesDoc.fixtures.length === 0) {
    errors.push("fixtures must be a non-empty array");
    return errors;
  }

  const registeredPapers = new Set();
  for (const entry of fixturesDoc.paper_registry || []) {
    if (!entry || typeof entry.paper_id !== "string" || !entry.paper_id.trim()) {
      errors.push("paper_registry entry missing non-empty paper_id");
      continue;
    }
    const pid = entry.paper_id.trim().toLowerCase();
    if (registeredPapers.has(pid)) {
      errors.push(`Duplicate paper_id in paper_registry: ${pid}`);
    }
    registeredPapers.add(pid);
  }

  if (selectedPaper !== "all" && !registeredPapers.has(selectedPaper)) {
    errors.push(
      `Requested paper "${selectedPaper}" not found in paper_registry [${Array.from(registeredPapers).join(", ")}]`
    );
  }

  const seenIds = new Set();
  for (const fx of fixturesDoc.fixtures) {
    if (!fx || typeof fx.id !== "string" || !fx.id.trim()) {
      errors.push("Fixture missing non-empty id");
      continue;
    }
    if (seenIds.has(fx.id)) {
      errors.push(`Duplicate fixture id: ${fx.id}`);
    }
    seenIds.add(fx.id);

    const pid = String(fx.paper_id || "").trim().toLowerCase();
    if (!registeredPapers.has(pid)) {
      errors.push(`${fx.id}: paper_id "${fx.paper_id}" is not registered in paper_registry`);
    }
  }

  return errors;
}

function checkNormalizedDistinct(a, b) {
  if (!a || !b) return true;
  return String(a).trim().toLowerCase() !== String(b).trim().toLowerCase();
}

function runFixture(fx, { rubricsDoc, taxonomyIds, failures }) {
  const expected = fx.expected || {};
  const expMarks = expected.marks || null;
  const expDiag = expected.diagnosis || null;
  const expRem = expected.remediation || null;

  let evaluatedMarks = null;
  let markEvents = Array.isArray(fx.mark_events) ? fx.mark_events : [];

  // ---------------------------------------------------------------------------
  // Stage 1: M2.3 Mark Evaluation (when rubric attached via observed_steps)
  // ---------------------------------------------------------------------------
  if (fx.observed_steps !== undefined && fx.observed_steps !== null) {
    const rubric = getRubricForQuestion(fx.question_id, rubricsDoc);
    if (!rubric) {
      recordFailure(
        failures,
        fx,
        "rubric_lookup",
        `Rubric exists for question_id "${fx.question_id}"`,
        "null",
        null
      );
      return { evaluatedMarks: null, diagOut: null, remOut: null };
    }

    const stepsSnapshot = JSON.stringify(fx.observed_steps);
    evaluatedMarks = evaluateMarkEvents(rubric, fx.observed_steps);
    if (JSON.stringify(fx.observed_steps) !== stepsSnapshot) {
      recordFailure(
        failures,
        fx,
        "immutability.observed_steps",
        "observed_steps unchanged after M2.3 evaluation",
        "observed_steps mutated",
        evaluatedMarks
      );
    }

    markEvents = evaluatedMarks.mark_events;

    if (expMarks) {
      if (expMarks.earned_marks !== undefined && evaluatedMarks.earned_marks !== expMarks.earned_marks) {
        recordFailure(
          failures,
          fx,
          "marks.earned_marks",
          expMarks.earned_marks,
          evaluatedMarks.earned_marks,
          evaluatedMarks
        );
      }
      if (expMarks.total_marks !== undefined && evaluatedMarks.total_marks !== expMarks.total_marks) {
        recordFailure(
          failures,
          fx,
          "marks.total_marks",
          expMarks.total_marks,
          evaluatedMarks.total_marks,
          evaluatedMarks
        );
      }
      if (expMarks.method_used !== undefined && evaluatedMarks.method_used !== expMarks.method_used) {
        recordFailure(
          failures,
          fx,
          "marks.method_used",
          expMarks.method_used,
          evaluatedMarks.method_used,
          evaluatedMarks
        );
      }
      if (
        expMarks.is_alternate_method !== undefined &&
        evaluatedMarks.is_alternate_method !== expMarks.is_alternate_method
      ) {
        recordFailure(
          failures,
          fx,
          "marks.is_alternate_method",
          expMarks.is_alternate_method,
          evaluatedMarks.is_alternate_method,
          evaluatedMarks
        );
      }
      if (
        expMarks.fatal_error_triggered !== undefined &&
        evaluatedMarks.fatal_error_triggered !== expMarks.fatal_error_triggered
      ) {
        recordFailure(
          failures,
          fx,
          "marks.fatal_error_triggered",
          expMarks.fatal_error_triggered,
          evaluatedMarks.fatal_error_triggered,
          evaluatedMarks
        );
      }
      if (Array.isArray(expMarks.fatal_mark_ids)) {
        const expectedFatal = [...expMarks.fatal_mark_ids].sort();
        const actualFatal = [...evaluatedMarks.fatal_mark_ids].sort();
        if (JSON.stringify(expectedFatal) !== JSON.stringify(actualFatal)) {
          recordFailure(
            failures,
            fx,
            "marks.fatal_mark_ids",
            expectedFatal,
            actualFatal,
            evaluatedMarks
          );
        }
      }
      if (expMarks.step_statuses && typeof expMarks.step_statuses === "object") {
        const byId = new Map(evaluatedMarks.mark_events.map((m) => [m.mark_id, m.status]));
        for (const [markId, expectedStatus] of Object.entries(expMarks.step_statuses)) {
          const actualStatus = byId.get(markId);
          if (actualStatus !== expectedStatus) {
            recordFailure(
              failures,
              fx,
              `marks.step_status.${markId}`,
              `${markId}=${expectedStatus}`,
              `${markId}=${actualStatus}`,
              evaluatedMarks
            );
          }
        }
      }
      if (expMarks.min_m_marks_awarded !== undefined) {
        const actualM = evaluatedMarks.mark_events
          .filter((m) => m.mark_type === "M")
          .reduce((acc, m) => acc + (m.awarded_marks || 0), 0);
        if (actualM < expMarks.min_m_marks_awarded) {
          recordFailure(
            failures,
            fx,
            "marks.partial_m_preserved",
            `M marks >= ${expMarks.min_m_marks_awarded}`,
            `M marks = ${actualM}`,
            evaluatedMarks
          );
        }
      }
      if (expMarks.min_ca_marks_awarded !== undefined) {
        const actualCa = evaluatedMarks.mark_events
          .filter((m) => m.status === "awarded_ca")
          .reduce((acc, m) => acc + (m.awarded_marks || 0), 0);
        if (actualCa < expMarks.min_ca_marks_awarded) {
          recordFailure(
            failures,
            fx,
            "marks.follow_through_ca_awarded",
            `CA marks >= ${expMarks.min_ca_marks_awarded}`,
            `CA marks = ${actualCa}`,
            evaluatedMarks
          );
        }
      }
      if (expMarks.denied_fatal_count !== undefined) {
        const actualDenied = evaluatedMarks.mark_events.filter(
          (m) => m.status === "denied_fatal_error"
        ).length;
        if (actualDenied !== expMarks.denied_fatal_count) {
          recordFailure(
            failures,
            fx,
            "marks.denied_fatal_count",
            expMarks.denied_fatal_count,
            actualDenied,
            evaluatedMarks
          );
        }
      }
      if (expMarks.denied_no_ft_count !== undefined) {
        const actualNoFt = evaluatedMarks.mark_events.filter(
          (m) => m.status === "denied_no_follow_through"
        ).length;
        if (actualNoFt !== expMarks.denied_no_ft_count) {
          recordFailure(
            failures,
            fx,
            "marks.denied_no_ft_count",
            expMarks.denied_no_ft_count,
            actualNoFt,
            evaluatedMarks
          );
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 2: M2.4 Evidence-Based Diagnostic Inference
  // ---------------------------------------------------------------------------
  const reasoningEvents = Array.isArray(fx.reasoning_events) ? fx.reasoning_events : [];
  const reasoningSnap = JSON.stringify(reasoningEvents);
  const marksSnap = JSON.stringify(markEvents);

  const diagOut = inferDiagnoses({
    reasoningEvents,
    markEvents,
    topicId: fx.topic_id,
    questionId: fx.question_id,
    studentCode: fx.student_code,
  });

  if (JSON.stringify(reasoningEvents) !== reasoningSnap) {
    recordFailure(
      failures,
      fx,
      "immutability.reasoning_events",
      "reasoning_events unchanged after M2.4 inference",
      "reasoning_events mutated",
      evaluatedMarks
    );
  }
  if (JSON.stringify(markEvents) !== marksSnap) {
    recordFailure(
      failures,
      fx,
      "immutability.mark_events",
      "mark_events unchanged after M2.4 inference",
      "mark_events mutated",
      evaluatedMarks
    );
  }
  if (diagOut.schema !== DIAGNOSTIC_SCHEMA_VERSION) {
    recordFailure(
      failures,
      fx,
      "diagnosis.schema",
      DIAGNOSTIC_SCHEMA_VERSION,
      diagOut.schema,
      evaluatedMarks
    );
  }

  // Structural & evidence invariants on every emitted hypothesis.
  const emittedIds = diagOut.hypotheses.map((h) => h.category_id);
  const emittedSet = new Set(emittedIds);
  for (const h of diagOut.hypotheses) {
    if (!taxonomyIds.has(h.category_id) || !RULE_REGISTRY[h.category_id]) {
      recordFailure(
        failures,
        fx,
        "taxonomy.valid_category_id",
        "valid M2.1 taxonomy category_id",
        h.category_id,
        evaluatedMarks
      );
    }
    if (!Array.isArray(h.supporting_evidence) || h.supporting_evidence.length === 0) {
      recordFailure(
        failures,
        fx,
        "diagnosis.traceable_evidence",
        "supporting_evidence.length >= 1",
        `0 citations for ${h.category_id}`,
        evaluatedMarks
      );
    } else {
      for (const ev of h.supporting_evidence) {
        const hasAnchor = Boolean(ev.event_id || Number.isInteger(ev.step_index) || ev.mark_id);
        if (!hasAnchor || !ev.observed_action) {
          recordFailure(
            failures,
            fx,
            "diagnosis.evidence_anchor",
            "event_id/step_index/mark_id + observed_action",
            JSON.stringify(ev),
            evaluatedMarks
          );
        }
      }
    }
  }

  if (expDiag) {
    if (expDiag.count === 0) {
      if (diagOut.hypotheses.length !== 0 || diagOut.primary_diagnosis !== null) {
        recordFailure(
          failures,
          fx,
          "diagnosis.clean_solution_zero_diagnoses",
          "0 diagnoses (primary_diagnosis = null)",
          `${diagOut.hypotheses.length} diagnoses: [${emittedIds.join(", ")}]`,
          evaluatedMarks
        );
      }
    } else {
      const minHyp = expDiag.min_hypotheses || 1;
      if (diagOut.hypotheses.length < minHyp) {
        recordFailure(
          failures,
          fx,
          "diagnosis.min_hypotheses",
          `>= ${minHyp} hypotheses`,
          `${diagOut.hypotheses.length} hypotheses: [${emittedIds.join(", ")}]`,
          evaluatedMarks
        );
      }
      if (
        expDiag.primary_category_id &&
        (!diagOut.primary_diagnosis ||
          diagOut.primary_diagnosis.category_id !== expDiag.primary_category_id)
      ) {
        recordFailure(
          failures,
          fx,
          "diagnosis.primary_category_id",
          expDiag.primary_category_id,
          diagOut.primary_diagnosis ? diagOut.primary_diagnosis.category_id : "null",
          evaluatedMarks
        );
      }
      if (Array.isArray(expDiag.allowed_top_categories)) {
        const topId = diagOut.primary_diagnosis ? diagOut.primary_diagnosis.category_id : null;
        if (!topId || !expDiag.allowed_top_categories.includes(topId)) {
          recordFailure(
            failures,
            fx,
            "diagnosis.allowed_top_categories",
            `one of [${expDiag.allowed_top_categories.join(", ")}]`,
            topId || "null",
            evaluatedMarks
          );
        }
        for (const reqCat of expDiag.allowed_top_categories) {
          if (!emittedSet.has(reqCat)) {
            recordFailure(
              failures,
              fx,
              "diagnosis.competing_hypothesis_present",
              `hypotheses includes ${reqCat}`,
              `[${emittedIds.join(", ")}]`,
              evaluatedMarks
            );
          }
        }
      }
      if (
        expDiag.match_kind &&
        diagOut.primary_diagnosis &&
        diagOut.primary_diagnosis.match_kind !== expDiag.match_kind
      ) {
        recordFailure(
          failures,
          fx,
          "diagnosis.match_kind",
          expDiag.match_kind,
          diagOut.primary_diagnosis.match_kind,
          evaluatedMarks
        );
      }
      if (expDiag.ambiguous !== undefined && diagOut.ambiguous !== expDiag.ambiguous) {
        recordFailure(
          failures,
          fx,
          "diagnosis.ambiguous_flag",
          expDiag.ambiguous,
          diagOut.ambiguous,
          evaluatedMarks
        );
      }
      if (Array.isArray(expDiag.also_includes)) {
        for (const catId of expDiag.also_includes) {
          if (!emittedSet.has(catId)) {
            recordFailure(
              failures,
              fx,
              "diagnosis.secondary_hypothesis_missing",
              `hypotheses includes ${catId}`,
              `[${emittedIds.join(", ")}]`,
              evaluatedMarks
            );
          }
        }
      }
      if (expDiag.requires_mark_citation && diagOut.primary_diagnosis) {
        const hasMarkCite = diagOut.primary_diagnosis.supporting_evidence.some(
          (ev) => ev.source === "mark_event" && Boolean(ev.mark_id)
        );
        if (!hasMarkCite) {
          recordFailure(
            failures,
            fx,
            "diagnosis.requires_mark_citation",
            "primary supporting_evidence cites mark_id",
            JSON.stringify(diagOut.primary_diagnosis.supporting_evidence.map((e) => e.source)),
            evaluatedMarks
          );
        }
      }
    }

    // Negative assertions: must_not_diagnose checked against ALL emitted hypotheses.
    if (Array.isArray(expDiag.must_not_diagnose) && expDiag.must_not_diagnose.length > 0) {
      for (const forbidden of expDiag.must_not_diagnose) {
        if (emittedSet.has(forbidden)) {
          recordFailure(
            failures,
            fx,
            `negative_assertion.must_not_diagnose(${forbidden})`,
            `must NOT diagnose ${forbidden}`,
            `emitted [${emittedIds.join(", ")}]`,
            evaluatedMarks
          );
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Stage 3: M2.5 Remediation, Escalation, Calibration & Transfer Recommendation
  // ---------------------------------------------------------------------------
  let remOut = null;
  if (diagOut.primary_diagnosis || expRem) {
    const ri = fx.remediation_input || {};
    const diagForRem = diagOut.primary_diagnosis ? diagOut : ri.diagnosis_override;
    if (!diagForRem) {
      recordFailure(
        failures,
        fx,
        "remediation.missing_diagnosis_input",
        "primary_diagnosis present for M2.5 remediation",
        "null",
        evaluatedMarks
      );
      return { evaluatedMarks, diagOut, remOut: null };
    }

    const historySnap = JSON.stringify(ri.intervention_history || []);
    const remMarksSnap = JSON.stringify(markEvents);

    remOut = recommendIntervention({
      diagnosis: diagForRem,
      markEvents,
      failedScoredAttempts: ri.failed_scored_attempts || 0,
      interventionHistory: ri.intervention_history || [],
      confidenceGap: ri.confidence_gap !== undefined ? ri.confidence_gap : null,
      remediationCompleted: Boolean(ri.remediation_completed),
      sourceQuestionId: ri.source_question_id || fx.question_id,
      sourcePrompt: ri.source_prompt || fx.prompt || null,
      studentCode: fx.student_code,
      topicId: fx.topic_id,
      servedAt: FIXED_SERVED_AT,
    });

    if (JSON.stringify(ri.intervention_history || []) !== historySnap) {
      recordFailure(
        failures,
        fx,
        "immutability.intervention_history",
        "intervention_history unchanged after M2.5",
        "intervention_history mutated",
        evaluatedMarks
      );
    }
    if (JSON.stringify(markEvents) !== remMarksSnap) {
      recordFailure(
        failures,
        fx,
        "immutability.mark_events_m25",
        "mark_events unchanged after M2.5",
        "mark_events mutated",
        evaluatedMarks
      );
    }

    // Core M2.5 pedagogical invariants for every recommendation.
    if (remOut.schema_version !== REMEDIATION_SCHEMA_VERSION) {
      recordFailure(
        failures,
        fx,
        "remediation.schema_version",
        REMEDIATION_SCHEMA_VERSION,
        remOut.schema_version,
        evaluatedMarks
      );
    }
    if (!VALID_INTERVENTION_CLASSES.includes(remOut.intervention_class)) {
      recordFailure(
        failures,
        fx,
        "remediation.valid_intervention_class",
        VALID_INTERVENTION_CLASSES.join(" | "),
        remOut.intervention_class,
        evaluatedMarks
      );
    }
    const actualStages = (remOut.sequence || []).map((s) => s.stage);
    if (JSON.stringify(actualStages) !== JSON.stringify(SEQUENCE_STAGES)) {
      recordFailure(
        failures,
        fx,
        "remediation.six_stage_sequence",
        SEQUENCE_STAGES,
        actualStages,
        evaluatedMarks
      );
    }

    // Transfer distinctness invariant (never a near-copy).
    const srcQid = ri.source_question_id || fx.question_id;
    const srcPrompt = ri.source_prompt || fx.prompt || null;
    if (
      remOut.transfer_challenge.near_copy_allowed !== false ||
      remOut.transfer_challenge.distinct_from_source_question !== true ||
      remOut.transfer_challenge.transfer_question_id === srcQid ||
      !checkNormalizedDistinct(remOut.transfer_challenge.prompt, srcPrompt)
    ) {
      recordFailure(
        failures,
        fx,
        "transfer.distinct_not_near_copy",
        `distinct transfer_question_id != "${srcQid}", near_copy_allowed=false, prompt != source_prompt`,
        `transfer_question_id="${remOut.transfer_challenge.transfer_question_id}", near_copy_allowed=${remOut.transfer_challenge.near_copy_allowed}, distinct=${remOut.transfer_challenge.distinct_from_source_question}`,
        evaluatedMarks
      );
    }

    // Mark summary propagation invariant when mark events exist.
    if (markEvents.length > 0 && evaluatedMarks) {
      const expectedSummarySubstr = `${evaluatedMarks.earned_marks}/${evaluatedMarks.total_marks} earned`;
      if (
        !remOut.explanation.marks_summary ||
        !remOut.explanation.marks_summary.includes(expectedSummarySubstr) ||
        !remOut.explanation.rendered_explanation.includes(expectedSummarySubstr)
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.marks_summary_propagated",
          `explanation includes "${expectedSummarySubstr}"`,
          remOut.explanation.marks_summary || "null",
          evaluatedMarks
        );
      }
    }

    // Explicit M2.5 fixture expectations.
    if (expRem) {
      if (expRem.strategy_id !== undefined && remOut.strategy_id !== expRem.strategy_id) {
        recordFailure(
          failures,
          fx,
          "remediation.strategy_id",
          expRem.strategy_id,
          remOut.strategy_id,
          evaluatedMarks
        );
      }
      if (
        expRem.intervention_class !== undefined &&
        remOut.intervention_class !== expRem.intervention_class
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.intervention_class",
          expRem.intervention_class,
          remOut.intervention_class,
          evaluatedMarks
        );
      }
      if (
        expRem.strategy_rotated !== undefined &&
        remOut.strategy_rotated !== expRem.strategy_rotated
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.strategy_rotated",
          expRem.strategy_rotated,
          remOut.strategy_rotated,
          evaluatedMarks
        );
      }
      if (Array.isArray(expRem.skipped_strategy_ids)) {
        if (JSON.stringify(remOut.skipped_strategy_ids) !== JSON.stringify(expRem.skipped_strategy_ids)) {
          recordFailure(
            failures,
            fx,
            "remediation.skipped_strategy_ids",
            expRem.skipped_strategy_ids,
            remOut.skipped_strategy_ids,
            evaluatedMarks
          );
        }
      }
      if (
        expRem.escalated_to_lecturer !== undefined &&
        remOut.escalated_to_lecturer !== expRem.escalated_to_lecturer
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.escalated_to_lecturer",
          expRem.escalated_to_lecturer,
          remOut.escalated_to_lecturer,
          evaluatedMarks
        );
      }
      if (
        expRem.escalation_reason !== undefined &&
        remOut.escalation_reason !== expRem.escalation_reason
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.escalation_reason",
          expRem.escalation_reason,
          remOut.escalation_reason,
          evaluatedMarks
        );
      }
      if (
        expRem.confidence_calibration_required !== undefined &&
        remOut.confidence_calibration_required !== expRem.confidence_calibration_required
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.confidence_calibration_required",
          expRem.confidence_calibration_required,
          remOut.confidence_calibration_required,
          evaluatedMarks
        );
      }
      if (Array.isArray(expRem.secondary_focus_includes)) {
        for (const item of expRem.secondary_focus_includes) {
          if (!remOut.secondary_focus.includes(item)) {
            recordFailure(
              failures,
              fx,
              "remediation.secondary_focus",
              `secondary_focus includes "${item}"`,
              `[${remOut.secondary_focus.join(", ")}]`,
              evaluatedMarks
            );
          }
        }
      }
      if (
        expRem.transfer_status !== undefined &&
        remOut.transfer_challenge.status !== expRem.transfer_status
      ) {
        recordFailure(
          failures,
          fx,
          "transfer.status",
          expRem.transfer_status,
          remOut.transfer_challenge.status,
          evaluatedMarks
        );
      }
      if (
        expRem.transfer_check_class !== undefined &&
        remOut.transfer_check_class !== expRem.transfer_check_class
      ) {
        recordFailure(
          failures,
          fx,
          "transfer.check_class",
          expRem.transfer_check_class,
          remOut.transfer_check_class,
          evaluatedMarks
        );
      }
      if (
        expRem.mandatory_next_stage !== undefined &&
        remOut.transfer_challenge.mandatory_next_stage !== expRem.mandatory_next_stage
      ) {
        recordFailure(
          failures,
          fx,
          "transfer.mandatory_next_stage",
          expRem.mandatory_next_stage,
          remOut.transfer_challenge.mandatory_next_stage,
          evaluatedMarks
        );
      }
      if (
        expRem.history_outcome !== undefined &&
        remOut.history_record.outcome !== expRem.history_outcome
      ) {
        recordFailure(
          failures,
          fx,
          "remediation.history_outcome",
          expRem.history_outcome,
          remOut.history_record.outcome,
          evaluatedMarks
        );
      }
    }
  }

  return { evaluatedMarks, diagOut, remOut };
}

function main() {
  const { paper, fixturesPath } = parseArgs(process.argv.slice(2));
  const raw = fs.readFileSync(fixturesPath, "utf8");
  const fixturesDoc = JSON.parse(raw);

  const corpusErrors = validateFixtureCorpus(fixturesDoc, paper);
  if (corpusErrors.length > 0) {
    console.error("FAIL: pedagogical fixture corpus schema validation failed:");
    for (const err of corpusErrors) console.error(`  - ${err}`);
    process.exit(1);
  }

  const taxonomy = loadTaxonomy();
  const taxonomyIds = new Set((taxonomy.categories || []).map((c) => c.id));
  const rubricsDoc = loadRubrics();

  const selectedFixtures =
    paper === "all"
      ? fixturesDoc.fixtures
      : fixturesDoc.fixtures.filter(
          (fx) => String(fx.paper_id || "").trim().toLowerCase() === paper
        );

  if (selectedFixtures.length === 0) {
    console.log(
      `OK: pedagogical suite (--paper ${paper}): 0 fixtures registered in extensible slot`
    );
    return;
  }

  const includesPaper1 = paper === "paper1" || paper === "all";
  if (includesPaper1) {
    const p1 = selectedFixtures.filter(
      (fx) => String(fx.paper_id || "").trim().toLowerCase() === "paper1"
    );
    const gateErrors = [];
    if (p1.length < MIN_PAPER1_FIXTURES) {
      gateErrors.push(
        `Paper 1 requires >= ${MIN_PAPER1_FIXTURES} fixtures, found ${p1.length}`
      );
    }
    const families = new Set(p1.map((fx) => fx.family));
    for (const fam of REQUIRED_PAPER1_FAMILIES) {
      if (!families.has(fam)) {
        gateErrors.push(`Missing required Paper 1 family: ${fam}`);
      }
    }
    const topics = new Set(p1.map((fx) => fx.topic_id));
    for (const topic of REQUIRED_PAPER1_TOPICS) {
      if (!topics.has(topic)) {
        gateErrors.push(`Missing required Paper 1 topic: ${topic}`);
      }
    }
    const scenarios = new Set(p1.map((fx) => fx.scenario));
    for (const scen of REQUIRED_SCENARIOS) {
      if (!scenarios.has(scen)) {
        gateErrors.push(`Missing required pedagogical scenario: ${scen}`);
      }
    }
    const negAssertionCount = p1.filter(
      (fx) =>
        fx.expected &&
        fx.expected.diagnosis &&
        Array.isArray(fx.expected.diagnosis.must_not_diagnose) &&
        fx.expected.diagnosis.must_not_diagnose.length > 0
    ).length;
    if (negAssertionCount === 0) {
      gateErrors.push("Paper 1 requires negative assertions (must_not_diagnose)");
    }

    if (gateErrors.length > 0) {
      console.error("FAIL: pedagogical exit-gate coverage requirements not met:");
      for (const err of gateErrors) console.error(`  - ${err}`);
      process.exit(1);
    }
  }

  const failures = [];
  const familyCounts = {};
  const scenarioCounts = {};
  let rubricEvaluatedCount = 0;
  let remediationEvaluatedCount = 0;
  let negativeAssertionCount = 0;

  for (const fx of selectedFixtures) {
    familyCounts[fx.family] = (familyCounts[fx.family] || 0) + 1;
    scenarioCounts[fx.scenario] = (scenarioCounts[fx.scenario] || 0) + 1;
    if (
      fx.expected &&
      fx.expected.diagnosis &&
      Array.isArray(fx.expected.diagnosis.must_not_diagnose)
    ) {
      negativeAssertionCount += fx.expected.diagnosis.must_not_diagnose.length;
    }

    const res = runFixture(fx, { rubricsDoc, taxonomyIds, failures });
    if (res.evaluatedMarks) rubricEvaluatedCount += 1;
    if (res.remOut) remediationEvaluatedCount += 1;
  }

  if (failures.length > 0) {
    console.error(
      `\nFAIL: pedagogical contract suite (--paper ${paper}) — ${failures.length} failure(s) across ${selectedFixtures.length} fixtures:\n`
    );
    for (const f of failures) {
      console.error(`  [${f.fixture_id}] (${f.paper_id} / ${f.family} / ${f.scenario})`);
      console.error(`    Violated rule : ${f.violated_rule}`);
      console.error(`    Evidence      : ${f.evidence}`);
      console.error(`    Expected      : ${JSON.stringify(f.expected)}`);
      console.error(`    Actual        : ${JSON.stringify(f.actual)}\n`);
    }
    process.exit(1);
  }

  const familySummary = Object.entries(familyCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join(", ");

  console.log(
    `OK: pedagogical contract suite (--paper ${paper}: ${selectedFixtures.length} fixtures, ${rubricEvaluatedCount} rubric-scored, ${remediationEvaluatedCount} remediated, ${negativeAssertionCount} negative assertions; families: ${familySummary})`
  );
}

if (require.main === module) {
  main();
}

module.exports = {
  EXPECTED_FIXTURES_SCHEMA,
  validateFixtureCorpus,
  runFixture,
};
