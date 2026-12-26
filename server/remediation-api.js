const { json, readBody, getEnv, verifyJwt } = require("./_utils");
const {
  SCHEMA_VERSION,
  SEQUENCE_STAGES,
  VALID_INTERVENTION_CLASSES,
  loadInterventionMappings,
  recommendIntervention,
} = require("./remediation-engine");

function coalesce(obj, keys) {
  if (!obj || typeof obj !== "object") return undefined;
  for (const key of keys) {
    if (obj[key] !== undefined && obj[key] !== null) return obj[key];
  }
  return undefined;
}

function authenticate(req) {
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret && !studentSecret) {
    return { status: 500, error: "Server not configured" };
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString().trim();
  const studentToken = (req.headers["x-student-token"] || "").toString().trim();

  if (lecturerToken && lecturerSecret) {
    const payload = verifyJwt(lecturerToken, lecturerSecret);
    if (payload && payload.role === "lecturer") {
      return { role: "lecturer", payload, studentCode: null };
    }
  }

  if (studentToken && studentSecret) {
    const payload = verifyJwt(studentToken, studentSecret);
    const studentCode = String((payload && payload.student_code) || "").trim();
    if (payload && payload.role === "student" && studentCode) {
      return { role: "student", payload, studentCode };
    }
  }

  return { status: 401, error: "Unauthorized" };
}

function findForeignStudentCode(auth, body, diagnosis, interventionHistory) {
  if (auth.role === "lecturer") return null;

  const topLevel = String(
    coalesce(body, ["student_code", "studentCode", "student_id", "studentId"]) || ""
  ).trim();
  if (topLevel && topLevel !== auth.studentCode) {
    return topLevel;
  }

  if (diagnosis && typeof diagnosis === "object") {
    const diagStudent = String(
      coalesce(diagnosis, ["student_code", "studentCode", "student_id", "studentId"]) ||
        (diagnosis.scope &&
          coalesce(diagnosis.scope, ["student_code", "studentCode", "student_id", "studentId"])) ||
        ""
    ).trim();
    if (diagStudent && diagStudent !== auth.studentCode) {
      return diagStudent;
    }
  }

  for (const entry of interventionHistory) {
    if (!entry || typeof entry !== "object") continue;
    const entryStudent = String(
      coalesce(entry, ["student_code", "studentCode", "student_id", "studentId"]) || ""
    ).trim();
    if (entryStudent && entryStudent !== auth.studentCode) {
      return entryStudent;
    }
  }

  return null;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const auth = authenticate(req);
  if (auth.error) {
    return json(res, auth.status, { error: auth.error });
  }

  try {
    const body = await readBody(req);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json(res, 400, { error: "JSON object body required" });
    }

    const action = String(body.action || "recommend").trim().toLowerCase();

    if (action === "mappings") {
      const mappingsDoc = loadInterventionMappings();
      return json(res, 200, {
        ok: true,
        schema_version: SCHEMA_VERSION,
        sequence_stages: [...SEQUENCE_STAGES],
        valid_intervention_classes: [...VALID_INTERVENTION_CLASSES],
        result: mappingsDoc,
      });
    }

    const diagnosis = body.diagnosis;
    if (!diagnosis || typeof diagnosis !== "object" || Array.isArray(diagnosis)) {
      return json(res, 400, { error: "diagnosis object required" });
    }

    const markEvents = coalesce(body, ["mark_events", "markEvents"]);
    const interventionHistory = coalesce(body, ["intervention_history", "interventionHistory"]);

    if (markEvents !== undefined && !Array.isArray(markEvents)) {
      return json(res, 400, { error: "mark_events must be an array" });
    }
    if (interventionHistory !== undefined && !Array.isArray(interventionHistory)) {
      return json(res, 400, { error: "intervention_history must be an array" });
    }

    const safeMarks = markEvents || [];
    const safeHistory = interventionHistory || [];

    const foreignCode = findForeignStudentCode(auth, body, diagnosis, safeHistory);
    if (foreignCode) {
      return json(res, 403, { error: "Forbidden: student_code mismatch" });
    }

    const effectiveStudentCode =
      auth.role === "student"
        ? auth.studentCode
        : String(coalesce(body, ["student_code", "studentCode"]) || "").trim() || null;

    const failedScoredAttempts = coalesce(body, [
      "failed_scored_attempts",
      "failedScoredAttempts",
    ]);
    const confidenceGap = coalesce(body, ["confidence_gap", "confidenceGap"]);
    const remediationCompleted = Boolean(
      coalesce(body, ["remediation_completed", "remediationCompleted"])
    );
    const sourceQuestionId =
      String(coalesce(body, ["source_question_id", "sourceQuestionId", "question_id", "questionId"]) || "").trim() ||
      null;
    const sourcePrompt = coalesce(body, ["source_prompt", "sourcePrompt"]) || null;
    const topicId =
      String(coalesce(body, ["topic_id", "topicId"]) || "").trim() || null;

    const recommendation = recommendIntervention({
      diagnosis,
      markEvents: safeMarks,
      failedScoredAttempts: failedScoredAttempts !== undefined ? failedScoredAttempts : 0,
      interventionHistory: safeHistory,
      confidenceGap: confidenceGap !== undefined ? confidenceGap : null,
      remediationCompleted,
      sourceQuestionId,
      sourcePrompt,
      studentCode: effectiveStudentCode,
      topicId,
    });

    return json(res, 200, {
      ok: true,
      schema_version: SCHEMA_VERSION,
      result: recommendation,
    });
  } catch (err) {
    if (err && /diagnosis/i.test(String(err.message || ""))) {
      return json(res, 400, { error: err.message });
    }
    return json(res, 400, { error: "Invalid request" });
  }
};
