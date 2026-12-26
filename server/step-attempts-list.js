const { json, getEnv, verifyJwt, supabaseFetch, readDevStudentsRegistry } = require("./_utils");

function toLimit(raw, fallback = 30, max = 400) {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return fallback;
  return Math.min(Math.floor(n), max);
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) return json(res, 500, { error: "Server not configured" });

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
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
  if (!student_code) return json(res, 400, { error: "student_code required" });

  const topic_id = (url.searchParams.get("topic_id") || "").trim();
  const mode = (url.searchParams.get("mode") || "").trim().toLowerCase();
  const limit = toLimit(url.searchParams.get("limit"));

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (topic_id) params.set("topic_id", `eq.${topic_id}`);
  if (mode) params.set("mode", `eq.${mode}`);
  params.set("order", "created_at.desc");
  params.set("limit", String(limit));

  let resp;
  try {
    resp = await supabaseFetch(`/rest/v1/step_attempts?${params.toString()}`, { method: "GET" });
  } catch {
    const registry = readDevStudentsRegistry();
    const items = registry.students?.[student_code]?.attempts || [];
    return json(res, 200, { ok: true, items, warnings: ["Using local demo attempt data."] });
  }

  if (!resp.ok) {
    const t = await resp.text();
    return json(res, 500, { error: "Supabase error", detail: t });
  }

  const rows = await resp.json();
  return json(res, 200, { ok: true, items: rows });
};
