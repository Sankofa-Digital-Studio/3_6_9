const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { loadTaxonomy } = require("./cognitive-error-taxonomy");

const SCHEMA_VERSION = "nsc-remediation-interventions/v1";
const MAPPINGS_SCHEMA_VERSION = "nsc-intervention-mappings/v1";

const DEFAULT_MAPPINGS_PATH = path.join(
  __dirname,
  "..",
  "data",
  "intervention_mappings.json"
);

const SEQUENCE_STAGES = Object.freeze([
  "explanation",
  "contrast_example",
  "guided_drill",
  "independent_drill",
  "transfer_challenge",
  "confidence_check",
]);

const VALID_INTERVENTION_CLASSES = Object.freeze([
  "conceptual_repair",
  "procedural_fluency",
  "exam_language_decoding",
  "trap_resistance",
  "confidence_calibration",
  "lecturer_required",
]);

const VALID_INTERVENTION_CLASS_SET = new Set(VALID_INTERVENTION_CLASSES);

const INEFFECTIVE_OUTCOMES = new Set([
  "failed",
  "ineffective",
  "not_effective",
  "no_improvement",
  "repeat_error",
  "abandoned",
  "escalated",
]);

const THREE_FAILURE_THRESHOLD = 3;
const CONFIDENCE_GAP_THRESHOLD = 20;

const STAGE_TITLES = Object.freeze({
  explanation: "Targeted Explanation",
  contrast_example: "Contrast Example",
  guided_drill: "Guided Drill",
  independent_drill: "Independent Drill",
  transfer_challenge: "Transfer Challenge",
  confidence_check: "Confidence Check",
});

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function coalesce(obj, keys) {
  if (!obj || typeof obj !== "object") return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
}

function loadInterventionMappings(mappingsPath = DEFAULT_MAPPINGS_PATH) {
  const raw = fs.readFileSync(mappingsPath, "utf8");
  return JSON.parse(raw);
}

function validateStrategyShape(strategy, prefix, errors, seenStrategyIds) {
  if (!strategy || typeof strategy !== "object" || Array.isArray(strategy)) {
    errors.push(`${prefix} must be an object`);
    return;
  }

  if (!isNonEmptyString(strategy.strategy_id)) {
    errors.push(`${prefix}.strategy_id must be a non-empty string`);
  } else if (seenStrategyIds.has(strategy.strategy_id)) {
    errors.push(`Duplicate strategy_id: ${strategy.strategy_id}`);
  } else {
    seenStrategyIds.add(strategy.strategy_id);
  }

  if (!VALID_INTERVENTION_CLASS_SET.has(strategy.intervention_class)) {
    errors.push(
      `${prefix}.intervention_class "${strategy.intervention_class}" is invalid`
    );
  }

  const requiredFields = [
    "label",
    "explanation_template",
    "contrast_example_hint",
    "guided_drill_focus",
    "independent_drill_focus",
    "transfer_challenge_prompt",
    "confidence_check_prompt",
  ];
  for (const field of requiredFields) {
    if (!isNonEmptyString(strategy[field])) {
      errors.push(`${prefix}.${field} must be a non-empty string`);
    }
  }
}

function validateInterventionMappings(mappingsDoc, taxonomy = loadTaxonomy()) {
  const errors = [];

  if (!mappingsDoc || typeof mappingsDoc !== "object" || Array.isArray(mappingsDoc)) {
    return { ok: false, errors: ["Mappings root must be an object"] };
  }

  if (mappingsDoc.schema_version !== MAPPINGS_SCHEMA_VERSION) {
    errors.push(
      `schema_version must be "${MAPPINGS_SCHEMA_VERSION}", got "${mappingsDoc.schema_version}"`
    );
  }

  if (!Array.isArray(mappingsDoc.sequence_stages)) {
    errors.push("sequence_stages must be an array");
  } else if (
    mappingsDoc.sequence_stages.length !== SEQUENCE_STAGES.length ||
    !SEQUENCE_STAGES.every((s, idx) => mappingsDoc.sequence_stages[idx] === s)
  ) {
    errors.push(
      `sequence_stages must match [${SEQUENCE_STAGES.join(", ")}] in exact order`
    );
  }

  if (!Array.isArray(mappingsDoc.valid_intervention_classes)) {
    errors.push("valid_intervention_classes must be an array");
  } else {
    const provided = new Set(mappingsDoc.valid_intervention_classes);
    for (const cls of VALID_INTERVENTION_CLASSES) {
      if (!provided.has(cls)) {
        errors.push(`valid_intervention_classes missing "${cls}"`);
      }
    }
  }

  if (!Array.isArray(mappingsDoc.mappings) || mappingsDoc.mappings.length === 0) {
    errors.push("mappings must be a non-empty array");
    return { ok: false, errors };
  }

  const taxonomyById = new Map(
    ((taxonomy && taxonomy.categories) || []).map((c) => [c.id, c])
  );
  const seenCategoryIds = new Set();
  const seenStrategyIds = new Set();

  for (let i = 0; i < mappingsDoc.mappings.length; i++) {
    const mapping = mappingsDoc.mappings[i];
    const prefix = `mappings[${i}]`;

    if (!mapping || typeof mapping !== "object" || Array.isArray(mapping)) {
      errors.push(`${prefix} must be an object`);
      continue;
    }

    const catId = mapping.category_id;
    if (!isNonEmptyString(catId)) {
      errors.push(`${prefix}.category_id must be a non-empty string`);
      continue;
    }
    if (seenCategoryIds.has(catId)) {
      errors.push(`Duplicate category_id mapping: ${catId}`);
    } else {
      seenCategoryIds.add(catId);
    }

    const taxCat = taxonomyById.get(catId);
    if (!taxCat) {
      errors.push(`${prefix}.category_id "${catId}" not found in M2.1 taxonomy`);
    } else {
      if (mapping.transfer_check_class !== taxCat.transfer_check_class) {
        errors.push(
          `${prefix}.transfer_check_class "${mapping.transfer_check_class}" does not match taxonomy "${taxCat.transfer_check_class}"`
        );
      }
      if (
        mapping.taxonomy_intervention_class !== undefined &&
        mapping.taxonomy_intervention_class !== taxCat.intervention_class
      ) {
        errors.push(
          `${prefix}.taxonomy_intervention_class "${mapping.taxonomy_intervention_class}" does not match taxonomy "${taxCat.intervention_class}"`
        );
      }
    }

    if (!isNonEmptyString(mapping.transfer_check_class)) {
      errors.push(`${prefix}.transfer_check_class must be a non-empty string`);
    }
    if (!isNonEmptyString(mapping.transfer_structural_shift)) {
      errors.push(`${prefix}.transfer_structural_shift must be a non-empty string`);
    }

    validateStrategyShape(mapping, prefix, errors, seenStrategyIds);

    if (!Array.isArray(mapping.alternate_strategies) || mapping.alternate_strategies.length === 0) {
      errors.push(`${prefix}.alternate_strategies must be a non-empty array`);
    } else {
      for (let a = 0; a < mapping.alternate_strategies.length; a++) {
        validateStrategyShape(
          mapping.alternate_strategies[a],
          `${prefix}.alternate_strategies[${a}]`,
          errors,
          seenStrategyIds
        );
      }
    }
  }

  for (const catId of taxonomyById.keys()) {
    if (!seenCategoryIds.has(catId)) {
      errors.push(`Missing intervention mapping for M2.1 category: ${catId}`);
    }
  }

  return { ok: errors.length === 0, errors };
}

const DEFAULT_MAPPINGS = loadInterventionMappings();

function getMappingForCategory(categoryId, mappingsDoc = DEFAULT_MAPPINGS) {
  const target = String(categoryId || "").trim();
  if (!target || !mappingsDoc || !Array.isArray(mappingsDoc.mappings)) {
    return null;
  }
  return mappingsDoc.mappings.find((m) => m && m.category_id === target) || null;
}

function summarizeMarkEvents(markEvents = []) {
  if (!Array.isArray(markEvents) || markEvents.length === 0) {
    return {
      has_mark_events: false,
      total_marks: 0,
      awarded_marks: 0,
      lost_marks: 0,
      awarded_ca_marks: 0,
      denied_fatal_count: 0,
      awarded_mark_ids: [],
      failed_marks: [],
      summary_text: null,
    };
  }

  let totalMarks = 0;
  let awardedMarks = 0;
  let awardedCaMarks = 0;
  let deniedFatalCount = 0;
  const awardedMarkIds = [];
  const failedMarks = [];

  for (const m of markEvents) {
    if (!m || typeof m !== "object") continue;
    const maxVal = Number.isFinite(Number(m.max_marks))
      ? Number(m.max_marks)
      : Number.isFinite(Number(m.mark_value))
        ? Number(m.mark_value)
        : 0;
    const earnedVal = Number.isFinite(Number(m.awarded_marks))
      ? Number(m.awarded_marks)
      : 0;
    const status = String(m.status || "unknown").trim().toLowerCase();
    const markId = String(m.mark_id || "mark").trim();

    totalMarks += maxVal;
    awardedMarks += earnedVal;

    if (status === "awarded_ca") {
      awardedCaMarks += earnedVal;
    }
    if (status === "denied_fatal_error") {
      deniedFatalCount += 1;
    }

    if (earnedVal >= maxVal && maxVal > 0) {
      awardedMarkIds.push(`${markId} (${earnedVal}/${maxVal}${status === "awarded_ca" ? ", CA" : ""})`);
    } else if (maxVal > earnedVal) {
      failedMarks.push({
        mark_id: markId,
        mark_type: m.mark_type || null,
        status,
        awarded_marks: earnedVal,
        max_marks: maxVal,
        lost_marks: maxVal - earnedVal,
        reason: isNonEmptyString(m.reason) ? m.reason.trim() : null,
      });
    }
  }

  const lostMarks = Math.max(0, totalMarks - awardedMarks);
  const parts = [`Marks summary: ${awardedMarks}/${totalMarks} earned (${lostMarks} lost).`];
  if (awardedMarkIds.length > 0) {
    parts.push(`Marks gained on: ${awardedMarkIds.join(", ")}.`);
  }
  if (failedMarks.length > 0) {
    const lostList = failedMarks.map(
      (fm) => `${fm.mark_id} (${fm.status}, ${fm.awarded_marks}/${fm.max_marks})`
    );
    parts.push(`Marks lost on: ${lostList.join(", ")}.`);
  }
  if (deniedFatalCount > 0) {
    parts.push(`Fatal error denied ${deniedFatalCount} downstream mark(s).`);
  }

  return {
    has_mark_events: true,
    total_marks: totalMarks,
    awarded_marks: awardedMarks,
    lost_marks: lostMarks,
    awarded_ca_marks: awardedCaMarks,
    denied_fatal_count: deniedFatalCount,
    awarded_mark_ids: awardedMarkIds,
    failed_marks: failedMarks,
    summary_text: parts.join(" "),
  };
}

function unwrapDiagnosis(rawDiagnosis) {
  if (!rawDiagnosis || typeof rawDiagnosis !== "object" || Array.isArray(rawDiagnosis)) {
    throw new Error("recommendIntervention requires a diagnosis object");
  }

  // Allow passing the full output of M2.4 inferDiagnoses(...) directly.
  if (rawDiagnosis.primary_diagnosis && typeof rawDiagnosis.primary_diagnosis === "object") {
    return {
      diag: rawDiagnosis.primary_diagnosis,
      scope: rawDiagnosis.scope && typeof rawDiagnosis.scope === "object" ? rawDiagnosis.scope : {},
    };
  }

  return {
    diag: rawDiagnosis,
    scope: rawDiagnosis.scope && typeof rawDiagnosis.scope === "object" ? rawDiagnosis.scope : {},
  };
}

function analyzeHistory(interventionHistory, categoryId, studentCode) {
  const safeHistory = Array.isArray(interventionHistory) ? interventionHistory : [];
  const relevant = [];
  const ineffectiveStrategyIds = new Set();
  const effectiveStrategyIds = new Set();

  for (const entry of safeHistory) {
    if (!entry || typeof entry !== "object") continue;
    const entryCat = String(coalesce(entry, ["category_id", "categoryId"]) || "").trim();
    if (entryCat !== categoryId) continue;

    const entryStudent = String(coalesce(entry, ["student_code", "studentCode"]) || "").trim();
    if (studentCode && entryStudent && entryStudent !== studentCode) continue;

    relevant.push(entry);
    const strategyId = String(coalesce(entry, ["strategy_id", "strategyId"]) || "").trim();
    if (!strategyId) continue;

    const outcome = String(entry.outcome || "").trim().toLowerCase();
    const transferPassed = entry.transfer_passed;

    if (transferPassed === false || INEFFECTIVE_OUTCOMES.has(outcome)) {
      ineffectiveStrategyIds.add(strategyId);
    } else if (transferPassed === true || outcome === "effective" || outcome === "passed") {
      effectiveStrategyIds.add(strategyId);
    }
  }

  return {
    total_prior_attempts: relevant.length,
    attempted_strategy_ids: Array.from(
      new Set(
        relevant
          .map((e) => String(coalesce(e, ["strategy_id", "strategyId"]) || "").trim())
          .filter(Boolean)
      )
    ),
    ineffective_strategy_ids: Array.from(ineffectiveStrategyIds),
    effective_strategy_ids: Array.from(effectiveStrategyIds),
    ineffectiveSet: ineffectiveStrategyIds,
  };
}

function buildDeterministicTransferId({ transferCheckClass, categoryId, strategyId, sourceQuestionId }) {
  const slug = String(transferCheckClass || "TRANSFER")
    .replace(/^TRN-/, "")
    .replace(/[^A-Z0-9-]+/gi, "-")
    .toUpperCase();
  const digest = crypto
    .createHash("sha256")
    .update(`${categoryId || ""}|${strategyId || ""}|${sourceQuestionId || ""}`)
    .digest("hex")
    .slice(0, 6)
    .toUpperCase();
  let candidate = `TRN-${slug}-${digest}`;
  if (sourceQuestionId && candidate === sourceQuestionId) {
    candidate = `${candidate}-ALT`;
  }
  return candidate;
}

function buildTransferChallenge({
  mapping,
  selectedStrategy,
  sourceQuestionId,
  sourcePrompt,
  remediationCompleted,
  escalatedToLecturer,
}) {
  const transferCheckClass =
    (mapping && mapping.transfer_check_class) || "TRN-LECTURER-REVIEW-CHECK";
  const strategyId =
    (selectedStrategy && selectedStrategy.strategy_id) || "ESC-LECTURER-REVIEW";
  const transferQuestionId = buildDeterministicTransferId({
    transferCheckClass,
    categoryId: mapping ? mapping.category_id : "UNMAPPED",
    strategyId,
    sourceQuestionId,
  });

  let prompt =
    (selectedStrategy && selectedStrategy.transfer_challenge_prompt) ||
    "Complete a lecturer-selected transfer task in a new representation or topic context that tests the repaired reasoning rule.";

  // Guard against any accidental near-copy prompt match with caller-supplied sourcePrompt.
  if (
    isNonEmptyString(sourcePrompt) &&
    prompt.trim().toLowerCase() === sourcePrompt.trim().toLowerCase()
  ) {
    prompt = `${prompt} (Use a structurally distinct problem representation and new context rather than repeating the source item.)`;
  }

  return {
    transfer_check_class: transferCheckClass,
    transfer_question_id: transferQuestionId,
    source_question_id: sourceQuestionId || null,
    distinct_from_source_question: sourceQuestionId
      ? transferQuestionId !== sourceQuestionId
      : true,
    near_copy_allowed: false,
    structural_shift:
      (mapping && mapping.transfer_structural_shift) ||
      "Requires a lecturer-verified transfer problem using a different structure, representation, or context from the failed item.",
    skill_marker: `${transferCheckClass}:${strategyId}`,
    prompt,
    required: !escalatedToLecturer,
    mandatory_next_stage:
      remediationCompleted && !escalatedToLecturer ? "transfer_challenge" : null,
    status: escalatedToLecturer
      ? "held_pending_lecturer"
      : remediationCompleted
        ? "ready_for_transfer"
        : "queued_after_drills",
  };
}

function buildSequence({
  strategy,
  explanationText,
  marksSummary,
  transferChallenge,
  calibrationRequired,
  confidenceGap,
  escalatedToLecturer,
  escalationReason,
}) {
  const calibrationSuffix = calibrationRequired
    ? ` [Confidence Calibration Flag: gap of ${confidenceGap} points detected — tie your rating directly to an independent verification check before submitting.]`
    : "";

  const confidencePrompt = `${strategy.confidence_check_prompt}${calibrationSuffix}`;

  return [
    {
      stage: "explanation",
      order: 1,
      title: escalatedToLecturer ? "Lecturer Escalation Summary" : STAGE_TITLES.explanation,
      content: explanationText,
      marks_summary: marksSummary.summary_text,
    },
    {
      stage: "contrast_example",
      order: 2,
      title: STAGE_TITLES.contrast_example,
      content: strategy.contrast_example_hint,
    },
    {
      stage: "guided_drill",
      order: 3,
      title: STAGE_TITLES.guided_drill,
      content: strategy.guided_drill_focus,
    },
    {
      stage: "independent_drill",
      order: 4,
      title: STAGE_TITLES.independent_drill,
      content: strategy.independent_drill_focus,
    },
    {
      stage: "transfer_challenge",
      order: 5,
      title: STAGE_TITLES.transfer_challenge,
      content: transferChallenge.prompt,
      transfer_check_class: transferChallenge.transfer_check_class,
      transfer_question_id: transferChallenge.transfer_question_id,
      structural_shift: transferChallenge.structural_shift,
      skill_marker: transferChallenge.skill_marker,
      near_copy_allowed: false,
      distinct_from_source_question: transferChallenge.distinct_from_source_question,
      status: transferChallenge.status,
    },
    {
      stage: "confidence_check",
      order: 6,
      title: STAGE_TITLES.confidence_check,
      content: confidencePrompt,
      calibration_required: calibrationRequired,
      confidence_gap: confidenceGap,
      escalation_reason: escalationReason || null,
    },
  ];
}

function makeEscalationStrategy(escalationReason, mapping) {
  const isThreeFailures = escalationReason === "three_failed_scored_attempts";
  const isExhausted = escalationReason === "strategies_exhausted";

  const label = isThreeFailures
    ? "Lecturer Escalation (3 Failed Scored Attempts)"
    : isExhausted
      ? "Lecturer Escalation (Remediation Strategies Exhausted)"
      : "Lecturer Escalation (Unmapped Diagnostic Category)";

  const explanationTemplate = isThreeFailures
    ? "Three or more failed scored attempts triggered the mastery escalation rule. Automated retries are paused until a lecturer reviews the step-level evidence and mark breakdown."
    : isExhausted
      ? "All automated remediation strategies for this error category were previously ineffective. Escalate to targeted lecturer intervention before assigning another scored attempt."
      : "The diagnosed error category does not have a mapped automated remediation strategy. Route this attempt to a lecturer for manual review.";

  return {
    strategy_id: isThreeFailures
      ? "ESC-LECTURER-3-FAILURES"
      : isExhausted
        ? "ESC-LECTURER-STRATEGIES-EXHAUSTED"
        : "ESC-LECTURER-UNMAPPED-CATEGORY",
    intervention_class: "lecturer_required",
    label,
    explanation_template: explanationTemplate,
    contrast_example_hint:
      "Lecturer reviews the learner's latest failed line side-by-side with the rubric criterion and highlights the recurring mental-model breakpoint.",
    guided_drill_focus:
      "Conduct a brief 1-on-1 diagnostic check (or Support session) using the prior step-level evidence before re-entering Step Lab.",
    independent_drill_focus:
      "Assign one scaffolded verification item selected by the lecturer only after the conceptual blockage is confirmed resolved.",
    transfer_challenge_prompt:
      (mapping && mapping.transfer_challenge_prompt) ||
      "Lecturer assigns a structurally distinct transfer item across a new context or representation to confirm mastery after Support intervention.",
    confidence_check_prompt:
      "After the lecturer check-in, ask the learner to rate readiness (0-100%) and state the specific rule or condition they will verify first.",
  };
}

function recommendIntervention({
  diagnosis,
  markEvents = [],
  failedScoredAttempts = 0,
  interventionHistory = [],
  confidenceGap = null,
  remediationCompleted = false,
  sourceQuestionId = null,
  sourcePrompt = null,
  studentCode = null,
  topicId = null,
  servedAt = null,
  mappingsDoc = DEFAULT_MAPPINGS,
} = {}) {
  const { diag, scope } = unwrapDiagnosis(diagnosis);
  const categoryId = String(coalesce(diag, ["category_id", "categoryId"]) || "").trim();
  if (!categoryId) {
    throw new Error("diagnosis must include a non-empty category_id");
  }

  const effectiveStudentCode =
    String(
      studentCode ||
        coalesce(diag, ["student_code", "studentCode"]) ||
        coalesce(scope, ["student_code", "studentCode"]) ||
        ""
    ).trim() || null;

  const effectiveQuestionId =
    String(
      sourceQuestionId ||
        coalesce(diag, ["question_id", "questionId"]) ||
        coalesce(scope, ["question_id", "questionId"]) ||
        ""
    ).trim() || null;

  const effectiveTopicId =
    String(
      topicId ||
        coalesce(diag, ["topic_id", "topicId"]) ||
        coalesce(scope, ["topic_id", "topicId"]) ||
        ""
    ).trim() || null;

  const normalizedFailedAttempts = Number.isFinite(Number(failedScoredAttempts))
    ? Math.max(0, Math.floor(Number(failedScoredAttempts)))
    : 0;

  const hasRawGap = confidenceGap !== null && confidenceGap !== undefined && confidenceGap !== "";
  const numericGap = hasRawGap ? Number(confidenceGap) : NaN;
  const normalizedConfidenceGap = Number.isFinite(numericGap) ? numericGap : null;
  const calibrationRequired =
    normalizedConfidenceGap !== null && Math.abs(normalizedConfidenceGap) >= CONFIDENCE_GAP_THRESHOLD;

  const servedAtIso = isNonEmptyString(servedAt) ? servedAt.trim() : new Date().toISOString();

  const mapping = getMappingForCategory(categoryId, mappingsDoc);
  const marksSummary = summarizeMarkEvents(markEvents);
  const historyAnalysis = analyzeHistory(interventionHistory, categoryId, effectiveStudentCode);

  let escalatedToLecturer = false;
  let escalationReason = null;
  let selectedStrategy = null;
  let strategyRotated = false;
  const skippedStrategyIds = [];

  if (normalizedFailedAttempts >= THREE_FAILURE_THRESHOLD) {
    escalatedToLecturer = true;
    escalationReason = "three_failed_scored_attempts";
    selectedStrategy = makeEscalationStrategy(escalationReason, mapping);
  } else if (!mapping) {
    escalatedToLecturer = true;
    escalationReason = "unmapped_category";
    selectedStrategy = makeEscalationStrategy(escalationReason, null);
  } else {
    const candidates = [
      {
        strategy_id: mapping.strategy_id,
        intervention_class: mapping.intervention_class,
        label: mapping.label,
        explanation_template: mapping.explanation_template,
        contrast_example_hint: mapping.contrast_example_hint,
        guided_drill_focus: mapping.guided_drill_focus,
        independent_drill_focus: mapping.independent_drill_focus,
        transfer_challenge_prompt: mapping.transfer_challenge_prompt,
        confidence_check_prompt: mapping.confidence_check_prompt,
      },
      ...(Array.isArray(mapping.alternate_strategies) ? mapping.alternate_strategies : []),
    ];

    for (let i = 0; i < candidates.length; i++) {
      const candidate = candidates[i];
      if (historyAnalysis.ineffectiveSet.has(candidate.strategy_id)) {
        skippedStrategyIds.push(candidate.strategy_id);
        continue;
      }
      selectedStrategy = candidate;
      strategyRotated = i > 0;
      break;
    }

    if (!selectedStrategy) {
      escalatedToLecturer = true;
      escalationReason = "strategies_exhausted";
      selectedStrategy = makeEscalationStrategy(escalationReason, mapping);
    }
  }

  const effectiveInterventionClass = selectedStrategy.intervention_class;
  const secondaryFocus = [];
  if (calibrationRequired && effectiveInterventionClass !== "confidence_calibration") {
    secondaryFocus.push("confidence_calibration");
  }

  const observedAction =
    diag.explanation && isNonEmptyString(diag.explanation.observed_action)
      ? diag.explanation.observed_action.trim()
      : null;

  const explanationParts = [selectedStrategy.explanation_template];
  if (observedAction) {
    explanationParts.push(`Observed evidence: ${observedAction}`);
  }
  if (strategyRotated) {
    explanationParts.push(
      `Strategy rotated away from previously ineffective remediation (${skippedStrategyIds.join(", ")}) to "${selectedStrategy.label}".`
    );
  }
  if (marksSummary.summary_text) {
    explanationParts.push(marksSummary.summary_text);
  }
  if (calibrationRequired) {
    explanationParts.push(
      `Confidence calibration focus added: confidence gap is ${normalizedConfidenceGap} (>= ${CONFIDENCE_GAP_THRESHOLD} threshold).`
    );
  }
  const renderedExplanation = explanationParts.join(" ");

  const nextAction = escalatedToLecturer
    ? escalationReason === "three_failed_scored_attempts"
      ? "Escalate to lecturer review with step-level evidence, mark breakdown, and prior remediation history before unlocking another scored attempt."
      : escalationReason === "strategies_exhausted"
        ? "Pause automated remediation rotation and schedule targeted lecturer support with the full ineffective-strategy log."
        : "Route this unmapped diagnosis to a lecturer for manual classification and targeted intervention."
    : remediationCompleted
      ? "Serve the structurally distinct transfer_challenge next before awarding mastery or unlocking the next scored item."
      : "Deliver the 6-stage remediation sequence starting with explanation and contrast_example, followed by guided/independent drills, transfer_challenge, and confidence_check.";

  const transferChallenge = buildTransferChallenge({
    mapping,
    selectedStrategy,
    sourceQuestionId: effectiveQuestionId,
    sourcePrompt,
    remediationCompleted: Boolean(remediationCompleted),
    escalatedToLecturer,
  });

  const sequence = buildSequence({
    strategy: selectedStrategy,
    explanationText: renderedExplanation,
    marksSummary,
    transferChallenge,
    calibrationRequired,
    confidenceGap: normalizedConfidenceGap,
    escalatedToLecturer,
    escalationReason,
  });

  const evidenceSummary = {
    category_id: categoryId,
    diagnosis_label: diag.label || null,
    diagnosis_confidence: Number.isFinite(Number(diag.confidence)) ? Number(diag.confidence) : null,
    diagnosis_match_kind: diag.match_kind || null,
    observed_action: observedAction,
    failed_scored_attempts: normalizedFailedAttempts,
    attempted_strategy_ids: historyAnalysis.attempted_strategy_ids,
    ineffective_strategy_ids: historyAnalysis.ineffective_strategy_ids,
    marks_summary: marksSummary.summary_text,
    confidence_gap: normalizedConfidenceGap,
    calibration_required: calibrationRequired,
  };

  const historyRecord = {
    strategy_id: selectedStrategy.strategy_id,
    category_id: categoryId,
    intervention_class: effectiveInterventionClass,
    transfer_check_class: transferChallenge.transfer_check_class,
    outcome: escalatedToLecturer
      ? "escalated"
      : remediationCompleted
        ? "transfer_pending"
        : "pending",
    served_at: servedAtIso,
    transfer_passed: null,
    question_id: effectiveQuestionId,
    transfer_question_id: transferChallenge.transfer_question_id,
    student_code: effectiveStudentCode,
    failed_scored_attempts: normalizedFailedAttempts,
    confidence_gap: normalizedConfidenceGap,
    strategy_rotated: strategyRotated,
  };

  return {
    schema_version: SCHEMA_VERSION,
    category_id: categoryId,
    topic_id: effectiveTopicId,
    question_id: effectiveQuestionId,
    student_code: effectiveStudentCode,
    strategy_id: selectedStrategy.strategy_id,
    strategy_label: selectedStrategy.label,
    taxonomy_intervention_class: (mapping && mapping.taxonomy_intervention_class) || null,
    intervention_class: effectiveInterventionClass,
    secondary_focus: secondaryFocus,
    transfer_check_class: transferChallenge.transfer_check_class,
    strategy_rotated: strategyRotated,
    skipped_strategy_ids: skippedStrategyIds,
    escalated_to_lecturer: escalatedToLecturer,
    escalation_reason: escalationReason,
    next_action: nextAction,
    confidence_calibration_required: calibrationRequired,
    confidence_gap: normalizedConfidenceGap,
    remediation_completed: Boolean(remediationCompleted),
    explanation: {
      template: selectedStrategy.explanation_template,
      observed_action: observedAction,
      marks_summary: marksSummary.summary_text,
      confidence_calibration_note: calibrationRequired
        ? `Confidence gap of ${normalizedConfidenceGap} meets or exceeds the ${CONFIDENCE_GAP_THRESHOLD}-point calibration threshold.`
        : null,
      rendered_explanation: renderedExplanation,
    },
    marks_breakdown: marksSummary,
    evidence_summary: evidenceSummary,
    history_summary: {
      total_prior_attempts: historyAnalysis.total_prior_attempts,
      attempted_strategy_ids: historyAnalysis.attempted_strategy_ids,
      ineffective_strategy_ids: historyAnalysis.ineffective_strategy_ids,
      effective_strategy_ids: historyAnalysis.effective_strategy_ids,
    },
    transfer_challenge: transferChallenge,
    sequence_stages: [...SEQUENCE_STAGES],
    sequence,
    history_record: historyRecord,
  };
}

module.exports = {
  SCHEMA_VERSION,
  MAPPINGS_SCHEMA_VERSION,
  DEFAULT_MAPPINGS_PATH,
  SEQUENCE_STAGES,
  VALID_INTERVENTION_CLASSES,
  THREE_FAILURE_THRESHOLD,
  CONFIDENCE_GAP_THRESHOLD,
  loadInterventionMappings,
  validateInterventionMappings,
  getMappingForCategory,
  summarizeMarkEvents,
  buildTransferChallenge,
  recommendIntervention,
};
