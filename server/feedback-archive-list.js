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
  const claimedStudent = student?.student_code || "";

  const url = new URL(req.url, "http://localhost");
  const studentCode = url.searchParams.get("student_code") || "";
  const limit = Math.min(parseInt(url.searchParams.get("limit") || "50", 10), 200);

  if (!lecturer && !studentCode) {
    return json(res, 401, { error: "Unauthorized" });
  }
  if (!lecturer && (!student || student.role !== "student" || claimedStudent !== studentCode)) {
    return json(res, 401, { error: "Unauthorized" });
  }

  try {
    let query = `/rest/v1/feedback_archive?select=*&order=created_at.desc&limit=${limit}`;
    if (studentCode) {
      query += `&student_code=eq.${encodeURIComponent(studentCode)}`;
    }

    let resp;
    try {
      resp = await supabaseFetch(query, { method: "GET" });
    } catch {
      return json(res, 500, { error: "Server not configured" });
    }
    if (!resp.ok) {
      const t = await resp.text();
      return json(res, 500, { error: "Supabase error", detail: t });
    }

    const rows = await resp.json();
    return json(res, 200, { ok: true, archive: rows });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
