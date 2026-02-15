const { getEnv, json, verifyJwt } = require("./_utils");

function parseProfiles() {
  const raw = getEnv("STUDENT_PROFILES_JSON");
  if (!raw) return null;
  try {
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== "object") return null;
    return obj;
  } catch {
    return null;
  }
}

function getDisplayName(profiles, code) {
  const val = profiles ? profiles[String(code)] : null;
  if (!val) return "";
  if (typeof val === "string") return val;
  if (val && typeof val === "object" && val.display_name) return String(val.display_name);
  return "";
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const secret = getEnv("STUDENT_JWT_SECRET");
  if (!secret) return json(res, 500, { error: "Server not configured" });
  const token = (req.headers["x-student-token"] || "").toString();
  const payload = verifyJwt(token, secret);
  if (!payload || payload.role !== "student" || !payload.student_code) {
    return json(res, 401, { error: "Unauthorized" });
  }

  const profiles = parseProfiles();
  if (!profiles) {
    return json(res, 500, { error: "STUDENT_PROFILES_JSON not set (or invalid JSON)" });
  }

  const student_code = String(payload.student_code);
  const display_name = getDisplayName(profiles, student_code) || student_code;
  if (!profiles[student_code]) {
    return json(res, 404, { error: "Student profile not found" });
  }

  return json(res, 200, { ok: true, student: { student_code, display_name } });
};

