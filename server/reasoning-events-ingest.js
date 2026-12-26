const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");
const { loadTaxonomy } = require("./cognitive-error-taxonomy");

const VALID_CORRECTNESS = new Set(["correct", "partial", "incorrect", "unknown"]);
const VALID_SUPPORT_LEVELS = new Set(["none", "hint", "scaffold", "worked_example", "lecturer"]);
const VALID_MODALITIES = new Set([
  "step_lab",
  "typed_math",
  "photo_ocr",
  "voice",
  "lecturer_review",
  "import",
]);

function coalesce(obj, keys) {
  for (const k of keys) {
    if (obj && obj[k] !== undefined && obj[k] !== null) return obj[k];
  }
  return undefined;
}

function normalizeText(value) {
  return String(value || "").trim().replace(/\s+/g, " ");
}

function isNonNegativeInt(value) {
  return Number.isInteger(value) && value >= 0;
}

function buildValidCategorySet() {
  const taxonomy = loadTaxonomy();
  return new Set((taxonomy.categories || []).map((c) => c.id));
}

function validateAndNormalizeEvent(raw, idx, context) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { error: `events[${idx}] must be an object` };
  }

  const rawStudentCode = String(
    coalesce(raw, ["student_code", "studentCode", "student_id", "studentId"]) || ""
  ).trim();
  const student_code = context.isLecturer
    ? rawStudentCode
    : rawStudentCode || context.studentCode;

  if (!student_code) {
    return { error: `events[${idx}].student_code required` };
  }
  if (!context.isLecturer && student_code !== context.studentCode) {
    return { status: 403, error: `events[${idx}].student_code forbidden` };
  }

  const attemptRaw = coalesce(raw, ["attempt_id", "attemptId"]);
  const attempt_id = attemptRaw !== undefined && String(attemptRaw).trim() ? String(attemptRaw).trim() : null;
  const paper_id = String(coalesce(raw, ["paper_id", "paperId"]) || "").trim();
  const topic_id = String(coalesce(raw, ["topic_id", "topicId"]) || "").trim();
  const question_id = String(coalesce(raw, ["question_id", "questionId"]) || "").trim();

  if (!paper_id) return { error: `events[${idx}].paper_id required` };
  if (!topic_id) return { error: `events[${idx}].topic_id required` };
  if (!question_id) return { error: `events[${idx}].question_id required` };

  const stepIndexRaw = coalesce(raw, ["step_index", "stepIndex"]);
  const step_index = Number(stepIndexRaw);
  if (stepIndexRaw === undefined || !isNonNegativeInt(step_index)) {
    return { error: `events[${idx}].step_index must be a non-negative integer` };
  }

  const seqRaw = coalesce(raw, ["sequence_order", "sequenceOrder"]);
  const sequence_order = seqRaw === undefined ? idx : Number(seqRaw);
  if (!isNonNegativeInt(sequence_order)) {
    return { error: `events[${idx}].sequence_order must be a non-negative integer` };
  }

  const observed_action = String(coalesce(raw, ["observed_action", "observedAction"]) || "").trim();
  if (!observed_action) {
    return { error: `events[${idx}].observed_action required` };
  }

  const normalizedRaw = coalesce(raw, ["normalized_action", "normalizedAction"]);
  const normalized_action = normalizedRaw !== undefined && String(normalizedRaw).trim()
    ? normalizeText(normalizedRaw)
    : normalizeText(observed_action).toLowerCase();

  const correctness = String(raw.correctness || "unknown").trim().toLowerCase();
  if (!VALID_CORRECTNESS.has(correctness)) {
    return { error: `events[${idx}].correctness must be one of ${Array.from(VALID_CORRECTNESS).join(", ")}` };
  }

  const confRaw = raw.confidence;
  let confidence = null;
  if (confRaw !== undefined && confRaw !== null && confRaw !== "") {
    const n = Number(confRaw);
    if (!Number.isFinite(n) || n < 0 || n > 100) {
      return { error: `events[${idx}].confidence must be a number between 0 and 100` };
    }
    confidence = n;
  }

  const hint_used = typeof raw.hint_used === "boolean"
    ? raw.hint_used
    : typeof raw.hintUsed === "boolean"
      ? raw.hintUsed
      : false;

  const support_level = String(
    coalesce(raw, ["support_level", "supportLevel"]) || (hint_used ? "hint" : "none")
  ).trim().toLowerCase();
  if (!VALID_SUPPORT_LEVELS.has(support_level)) {
    return { error: `events[${idx}].support_level must be one of ${Array.from(VALID_SUPPORT_LEVELS).join(", ")}` };
  }

  const source_modality = String(
    coalesce(raw, ["source_modality", "sourceModality"]) || "step_lab"
  ).trim().toLowerCase();
  if (!VALID_MODALITIES.has(source_modality)) {
    return { error: `events[${idx}].source_modality must be one of ${Array.from(VALID_MODALITIES).join(", ")}` };
  }

  const occurredRaw = coalesce(raw, ["occurred_at", "occurredAt", "timestamp"]);
  let occurred_at = new Date().toISOString();
  if (occurredRaw !== undefined && String(occurredRaw).trim()) {
    const d = new Date(occurredRaw);
    if (Number.isNaN(d.getTime())) {
      return { error: `events[${idx}].occurred_at must be a valid timestamp` };
    }
    occurred_at = d.toISOString();
  }

  const clientEvidence = coalesce(raw, ["raw_evidence", "rawEvidence"]);
  const raw_evidence = clientEvidence && typeof clientEvidence === "object" && !Array.isArray(clientEvidence)
    ? { ...clientEvidence, observed_action }
    : { observed_action };

  // Keep inferred diagnosis strictly separate from raw evidence.
  // Students cannot inject or spoof diagnostic classifications.
  let inferred_diagnosis = null;
  if (context.isLecturer) {
    const diag = coalesce(raw, ["inferred_diagnosis", "inferredDiagnosis"]);
    if (diag !== undefined && diag !== null) {
      if (typeof diag !== "object" || Array.isArray(diag)) {
        return { error: `events[${idx}].inferred_diagnosis must be an object` };
      }
      if (diag.category_id && !context.validCategoryIds.has(String(diag.category_id))) {
        return { error: `events[${idx}].inferred_diagnosis.category_id is not a valid taxonomy ID` };
      }
      inferred_diagnosis = diag;
    }
  }

  return {
    record: {
      student_code,
      attempt_id,
      paper_id,
      topic_id,
      question_id,
      step_index,
      sequence_order,
      observed_action,
      normalized_action,
      correctness,
      confidence,
      hint_used,
      support_level,
      source_modality,
      raw_evidence,
      inferred_diagnosis,
      occurred_at,
    },
  };
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret && !studentSecret) {
    return json(res, 500, { error: "Server not configured" });
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const rawLecturer = lecturerSecret ? verifyJwt(lecturerToken, lecturerSecret) : null;
  const rawStudent = studentSecret ? verifyJwt(studentToken, studentSecret) : null;
  const lecturer = rawLecturer && rawLecturer.role === "lecturer" ? rawLecturer : null;
  const student = rawStudent && rawStudent.role === "student" ? rawStudent : null;

  if (!lecturer && !student) {
    return json(res, 401, { error: "Unauthorized" });
  }

  try {
    const body = await readBody(req);
    const items = Array.isArray(body)
      ? body
      : Array.isArray(body?.events)
        ? body.events
        : body && typeof body === "object"
          ? [body]
          : [];

    if (!items.length) {
      return json(res, 400, { error: "events array required" });
    }

    const context = {
      isLecturer: Boolean(lecturer),
      studentCode: String(student?.student_code || "").trim(),
      validCategoryIds: lecturer ? buildValidCategorySet() : new Set(),
    };

    const payload = [];
    for (let idx = 0; idx < items.length; idx++) {
      const result = validateAndNormalizeEvent(items[idx], idx, context);
      if (result.error) {
        return json(res, result.status || 400, { error: result.error });
      }
      payload.push(result.record);
    }

    // Verify ownership & context for every referenced attempt_id before writing via service role.
    const uniqueAttemptIds = Array.from(new Set(payload.map((ev) => ev.attempt_id).filter(Boolean)));
    const attemptMap = new Map();
    for (const attemptId of uniqueAttemptIds) {
      const q = new URLSearchParams({
        id: `eq.${attemptId}`,
        select: "id,student_code,paper_id,topic_id,question_id",
        limit: "1",
      });
      let lookupResp;
      try {
        lookupResp = await supabaseFetch(`/rest/v1/step_attempts?${q.toString()}`, { method: "GET" });
      } catch {
        return json(res, 500, { error: "Server not configured" });
      }
      if (!lookupResp.ok) {
        const detail = await lookupResp.text();
        return json(res, 500, { error: "Supabase error", detail });
      }
      const found = await lookupResp.json();
      if (!Array.isArray(found) || !found.length) {
        return json(res, 400, { error: `Unknown attempt_id: ${attemptId}` });
      }
      attemptMap.set(attemptId, found[0]);
    }

    for (let idx = 0; idx < payload.length; idx++) {
      const ev = payload[idx];
      if (!ev.attempt_id) continue;
      const attempt = attemptMap.get(ev.attempt_id);
      if (String(attempt.student_code || "") !== ev.student_code) {
        return json(res, 403, { error: `events[${idx}].attempt_id forbidden` });
      }
      if (attempt.paper_id && String(attempt.paper_id) !== ev.paper_id) {
        return json(res, 400, { error: `events[${idx}].paper_id does not match attempt_id` });
      }
      if (attempt.topic_id && String(attempt.topic_id) !== ev.topic_id) {
        return json(res, 400, { error: `events[${idx}].topic_id does not match attempt_id` });
      }
      if (attempt.question_id && String(attempt.question_id) !== ev.question_id) {
        return json(res, 400, { error: `events[${idx}].question_id does not match attempt_id` });
      }
    }

    let resp;
    try {
      resp = await supabaseFetch("/rest/v1/reasoning_events", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(payload),
      });
    } catch {
      return json(res, 500, { error: "Server not configured" });
    }

    if (!resp.ok) {
      const detail = await resp.text();
      return json(res, 500, { error: "Supabase error", detail });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, count: rows.length, items: rows });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
