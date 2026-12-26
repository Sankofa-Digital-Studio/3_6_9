const { json, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

function toLimit(raw, fallback = 100, max = 500) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) return json(res, 500, { error: "Server not configured" });

  const rawLecturer = verifyJwt(lecturerToken, lecturerSecret);
  const rawStudent = verifyJwt(studentToken, studentSecret);
  const lecturer = rawLecturer && rawLecturer.role === "lecturer" ? rawLecturer : null;
  const student = rawStudent && rawStudent.role === "student" ? rawStudent : null;
  if (!lecturer && !student) return json(res, 401, { error: "Unauthorized" });

  const url = new URL(req.url, "http://localhost");
  const requestedStudentCode = (url.searchParams.get("student_code") || "").trim();
  const tokenStudentCode = String(student?.student_code || "").trim();
  if (!lecturer && requestedStudentCode && requestedStudentCode !== tokenStudentCode) {
    return json(res, 403, { error: "Forbidden" });
  }
  const student_code = lecturer ? requestedStudentCode : tokenStudentCode;
  const status = (url.searchParams.get("status") || "").trim().toLowerCase();
  const topic_id = (url.searchParams.get("topic_id") || "").trim();
  const limit = toLimit(url.searchParams.get("limit"));

  if (!student_code) return json(res, 400, { error: "student_code required" });

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (status) params.set("status", `eq.${status}`);
  if (topic_id) params.set("topic_id", `eq.${topic_id}`);
  params.set("order", "updated_at.desc");
  params.set("limit", String(limit));

  let resp;
  try {
    resp = await supabaseFetch(`/rest/v1/learning_progress?${params.toString()}`, {
      method: "GET",
    });
  } catch {
    return json(res, 500, { error: "Server not configured" });
  }

  if (!resp.ok) {
    const t = await resp.text();
    return json(res, 500, { error: "Supabase error", detail: t });
  }

  const rows = await resp.json();
  return json(res, 200, { ok: true, items: rows });
};
