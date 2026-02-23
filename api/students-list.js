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
  return json(res, 200, { ok: true, students: normalizeProfiles(profiles) });
};

