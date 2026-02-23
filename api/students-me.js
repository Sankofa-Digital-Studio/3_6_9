const { getEnv, json, verifyJwt, readDevStudentsRegistry } = require("./_utils");

function parseProfiles() {
  let out = {};
  const raw = getEnv("STUDENT_PROFILES_JSON");
  if (raw) {
    try {
      const obj = JSON.parse(raw);
      if (obj && typeof obj === "object") out = obj;
    } catch {
      // ignore invalid env JSON in dev fallback mode
    }
  }

  const registry = readDevStudentsRegistry();
  for (const [code, item] of Object.entries(registry.students || {})) {
    if (!item || typeof item !== "object") continue;
    out[String(code)] = { display_name: String(item.display_name || code) };
  }

  return out;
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

  const student_code = String(payload.student_code);
  const display_name = getDisplayName(profiles, student_code) || student_code;
  if (!profiles[student_code]) {
    return json(res, 404, { error: "Student profile not found" });
  }

  return json(res, 200, { ok: true, student: { student_code, display_name } });
};

