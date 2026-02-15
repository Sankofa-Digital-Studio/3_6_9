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

function normalizeProfiles(obj) {
  const out = [];
  for (const [code, val] of Object.entries(obj || {})) {
    if (!code) continue;
    if (typeof val === "string") out.push({ student_code: code, display_name: val });
    else if (val && typeof val === "object" && val.display_name) out.push({ student_code: code, display_name: String(val.display_name) });
    else out.push({ student_code: code, display_name: code });
  }
  out.sort((a, b) => a.display_name.localeCompare(b.display_name));
  return out;
}

module.exports = async function handler(req, res) {
  if (req.method !== "GET") return json(res, 405, { error: "Method not allowed" });

  const secret = getEnv("LECTURER_JWT_SECRET");
  if (!secret) return json(res, 500, { error: "Server not configured" });
  const token = (req.headers["x-lecturer-token"] || "").toString();
  const payload = verifyJwt(token, secret);
  if (!payload || payload.role !== "lecturer") return json(res, 401, { error: "Unauthorized" });

  const profiles = parseProfiles();
  if (!profiles) {
    return json(res, 500, { error: "STUDENT_PROFILES_JSON not set (or invalid JSON)" });
  }

  return json(res, 200, { ok: true, students: normalizeProfiles(profiles) });
};

