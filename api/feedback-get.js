const { json, getEnv, verifyJwt, supabaseFetch } = require("./_utils");

module.exports = async function handler(req, res) {
  if (req.method !== "GET") {
    return json(res, 405, { error: "Method not allowed" });
  }

  const token = (req.headers["x-lecturer-token"] || "").toString();
  const lecturerSecret = getEnv("LECTURER_JWT_SECRET");
  if (!lecturerSecret) return json(res, 500, { error: "Server not configured" });
  const lecturer = verifyJwt(token, lecturerSecret);

  const studentToken = (req.headers["x-student-token"] || "").toString();
  const studentSecret = getEnv("STUDENT_JWT_SECRET");
  if (!studentSecret) return json(res, 500, { error: "Server not configured" });
  const student = verifyJwt(studentToken, studentSecret);

  const url = new URL(req.url, "http://localhost");
  const queryStudentCode = req.query && typeof req.query.student_code === "string"
    ? req.query.student_code
    : "";
  const queryCycleId = req.query && typeof req.query.cycle_id === "string"
    ? req.query.cycle_id
    : "";
  const student_code = (url.searchParams.get("student_code") || queryStudentCode || "").trim();
  const cycle_id = (url.searchParams.get("cycle_id") || queryCycleId || "").trim();
  if (!student_code) {
    return json(res, 400, { error: "student_code required" });
  }
  const claimedStudent = student?.student_code || "";
  if (!lecturer && (!student || student.role !== "student" || claimedStudent !== student_code)) {
    return json(res, 401, { error: "Unauthorized" });
  }

  const params = new URLSearchParams();
  params.set("student_code", `eq.${student_code}`);
  if (cycle_id) params.set("cycle_id", `eq.${cycle_id}`);
  if (!lecturer) params.set("visible", "eq.true");
  params.set("order", "created_at.desc");
  params.set("limit", "1");

  let resp;
  try {
    resp = await supabaseFetch(`/rest/v1/feedback?${params.toString()}`, {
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
  return json(res, 200, { feedback: rows[0] || null });
};
