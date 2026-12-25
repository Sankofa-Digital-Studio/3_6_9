const { json, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

function toLimit(raw, fallback = 100, max = 500) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret && !studentSecret) {
    return json(res, 500, { error: "Server not configured" });
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturer = lecturerSecret ? verifyJwt(lecturerToken, lecturerSecret) : null;
  const student = studentSecret ? verifyJwt(studentToken, studentSecret) : null;

  if (!lecturer && !student) {
    return json(res, 401, { error: "Unauthorized" });
  }

  const url = new URL(req.url || "/api/reasoning-events-list", "http://localhost");
  const requestedStudentCode = (url.searchParams.get("student_code") || "").trim();
  const student_code = lecturer
    ? requestedStudentCode
    : String(student?.student_code || "").trim();

  if (!student_code) {
    return json(res, 400, { error: "student_code required" });
  }
  if (!lecturer && requestedStudentCode && requestedStudentCode !== student_code) {
    return json(res, 403, { error: "Forbidden" });
  }

  const attempt_id = (url.searchParams.get("attempt_id") || "").trim();
  const paper_id = (url.searchParams.get("paper_id") || "").trim();
  const topic_id = (url.searchParams.get("topic_id") || "").trim();
  const question_id = (url.searchParams.get("question_id") || "").trim();
  const limit = toLimit(url.searchParams.get("limit"));

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (attempt_id) params.set("attempt_id", `eq.${attempt_id}`);
  if (paper_id) params.set("paper_id", `eq.${paper_id}`);
  if (topic_id) params.set("topic_id", `eq.${topic_id}`);
  if (question_id) params.set("question_id", `eq.${question_id}`);
  params.set(
    "order",
    attempt_id
      ? "step_index.asc,sequence_order.asc,occurred_at.asc"
      : "occurred_at.desc"
  );
  params.set("limit", String(limit));

  let resp;
  try {
    resp = await supabaseFetch(`/rest/v1/reasoning_events?${params.toString()}`, {
      method: "GET",
    });
  } catch {
    return json(res, 500, { error: "Server not configured" });
  }

  if (!resp.ok) {
    const detail = await resp.text();
    return json(res, 500, { error: "Supabase error", detail });
  }

  const rows = await resp.json();
  return json(res, 200, { ok: true, items: rows });
};
