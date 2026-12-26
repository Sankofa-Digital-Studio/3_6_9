const { json, readBody, getEnv, verifyJwt } = require("./_utils");
const {
  SCHEMA_VERSION,
  inferDiagnoses,
  detectCrossTopicRecurrence,
} = require("./diagnostic-inference");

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

function findForeignStudentCode(auth, body, reasoningEvents) {
  if (auth.role === "lecturer") return null;

  const requestedTopLevel = String(
    coalesce(body, ["student_code", "studentCode", "student_id", "studentId"]) || ""
  ).trim();
  if (requestedTopLevel && requestedTopLevel !== auth.studentCode) {
    return requestedTopLevel;
  }

  for (const ev of reasoningEvents) {
    if (!ev || typeof ev !== "object") continue;
    const evStudent = String(
      coalesce(ev, ["student_code", "studentCode", "student_id", "studentId"]) || ""
    ).trim();
    if (evStudent && evStudent !== auth.studentCode) {
      return evStudent;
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

    const action = String(body.action || "infer").trim().toLowerCase();

    if (action === "recurrence") {
      const records = Array.isArray(body.diagnosis_records)
        ? body.diagnosis_records
        : Array.isArray(body.records)
          ? body.records
          : null;
      if (!records) {
        return json(res, 400, { error: "diagnosis_records array required" });
      }
      if (auth.role === "student") {
        for (const rec of records) {
          const recStudent = String(
            coalesce(rec, ["student_code", "studentCode"]) ||
              (rec && rec.scope && rec.scope.student_code) ||
              ""
          ).trim();
          if (recStudent && recStudent !== auth.studentCode) {
            return json(res, 403, { error: "Forbidden: student_code mismatch" });
          }
        }
      }
      const recurrence = detectCrossTopicRecurrence(records);
      return json(res, 200, { ok: true, schema: SCHEMA_VERSION, result: recurrence });
    }

    const reasoningEvents = coalesce(body, ["reasoning_events", "reasoningEvents"]);
    const markEvents = coalesce(body, ["mark_events", "markEvents"]);

    if (reasoningEvents !== undefined && !Array.isArray(reasoningEvents)) {
      return json(res, 400, { error: "reasoning_events must be an array" });
    }
    if (markEvents !== undefined && !Array.isArray(markEvents)) {
      return json(res, 400, { error: "mark_events must be an array" });
    }

    const safeReasoning = reasoningEvents || [];
    const safeMarks = markEvents || [];

    const foreignCode = findForeignStudentCode(auth, body, safeReasoning);
    if (foreignCode) {
      return json(res, 403, { error: "Forbidden: student_code mismatch" });
    }

    const effectiveStudentCode =
      auth.role === "student"
        ? auth.studentCode
        : String(coalesce(body, ["student_code", "studentCode"]) || "").trim() || null;

    const topicId = String(coalesce(body, ["topic_id", "topicId"]) || "").trim() || null;
    const questionId = String(coalesce(body, ["question_id", "questionId"]) || "").trim() || null;

    const diagnosis = inferDiagnoses({
      reasoningEvents: safeReasoning,
      markEvents: safeMarks,
      topicId,
      questionId,
      studentCode: effectiveStudentCode,
    });

    return json(res, 200, {
      ok: true,
      schema: SCHEMA_VERSION,
      result: diagnosis,
    });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
