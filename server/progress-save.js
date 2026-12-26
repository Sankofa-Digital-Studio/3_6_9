const { json, readBody, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

const ALLOWED_STATUS = new Set(["not_started", "in_progress", "completed", "review"]);

function normalizeStatus(status) {
  const s = String(status || "in_progress").trim().toLowerCase();
  return ALLOWED_STATUS.has(s) ? s : "in_progress";
}

function normalizeScore(val) {
  if (val === null || typeof val === "undefined" || val === "") return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  return Math.max(0, Math.min(100, n));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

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

  let body;
  try {
    body = await readBody(req);
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }

  const requestedStudentCode = String(body.student_code || "").trim();
  const tokenStudentCode = String(student?.student_code || "").trim();
  if (!lecturer && requestedStudentCode && requestedStudentCode !== tokenStudentCode) {
    return json(res, 403, { error: "Forbidden" });
  }
  const student_code = lecturer ? requestedStudentCode : tokenStudentCode;
  if (!student_code) return json(res, 400, { error: "student_code required" });

  const task_id = String(body.task_id || "").trim();
  if (!task_id) return json(res, 400, { error: "task_id required" });

  const payload = {
    student_code,
    task_id,
    topic_id: body.topic_id ? String(body.topic_id) : null,
    status: normalizeStatus(body.status),
    score: normalizeScore(body.score),
    note: body.note ? String(body.note).slice(0, 1200) : null,
    updated_at: new Date().toISOString(),
  };

  let resp;
  try {
    const path = "/rest/v1/learning_progress?on_conflict=student_code,task_id";
    resp = await supabaseFetch(path, {
      method: "POST",
      headers: {
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify(payload),
    });
  } catch {
    return json(res, 500, { error: "Server not configured" });
  }

  if (!resp.ok) {
    const t = await resp.text();
    return json(res, 500, { error: "Supabase error", detail: t });
  }

  const rows = await resp.json();
  return json(res, 200, { ok: true, item: rows[0] || payload });
};
