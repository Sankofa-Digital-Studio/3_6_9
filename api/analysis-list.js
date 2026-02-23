const { json, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const lecturerToken = (req.headers["x-lecturer-token"] || "").toString();
  const studentToken = (req.headers["x-student-token"] || "").toString();
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!lecturerSecret || !studentSecret) return json(res, 500, { error: "Server not configured" });

  const lecturer = verifyJwt(lecturerToken, lecturerSecret);
  const student = verifyJwt(studentToken, studentSecret);
  if (!lecturer && !student) return json(res, 401, { error: "Unauthorized" });

  const url = new URL(req.url, "http://localhost");
  const student_code = (url.searchParams.get("student_code") || "").trim();
  const cycle_id = (url.searchParams.get("cycle_id") || "").trim();
  const limitRaw = Number(url.searchParams.get("limit") || 20);
  const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? Math.min(Math.floor(limitRaw), 200) : 20;

  if (!student_code) return json(res, 400, { error: "student_code required" });

  if (!lecturer) {
    if (!student || student.role !== "student" || String(student.student_code) !== student_code) {
      return json(res, 401, { error: "Unauthorized" });
    }
  }

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (cycle_id) params.set("cycle_id", `eq.${cycle_id}`);
  if (!lecturer) params.set("visible", "eq.true");
  params.set("order", "created_at.desc");
  params.set("limit", String(limit));

  let resp;
  try {
    resp = await supabaseFetch(`/rest/v1/analysis?${params.toString()}`, {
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
