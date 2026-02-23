const {
  getEnv,
  json,
  readBody,
  rateLimit,
  safeEqual,
  readDevStudentsRegistry,
  writeDevStudentsRegistry,
} = require("./_utils");

function parseObjectEnv(name) {
  const raw = getEnv(name);
  if (!raw) return {};
  try {
    const obj = JSON.parse(raw);
    return obj && typeof obj === "object" ? obj : {};
  } catch {
    return {};
  }
}

function getProfilesMap() {
  return parseObjectEnv("STUDENT_PROFILES_JSON");
}

function getPasswordsMap() {
  return parseObjectEnv("STUDENT_PASSWORDS_JSON");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });

  if (!rateLimit(req, res, { keyPrefix: "student-signup", limit: 20, windowMs: 10 * 60 * 1000 })) {
    return json(res, 429, { error: "Too many attempts. Try again later." });
  }

  try {
    const { student_code, password, display_name } = await readBody(req);
    const code = String(student_code || "").trim().toLowerCase();
    const pw = String(password || "").trim();
    const name = String(display_name || "").trim();

    if (!/^[a-z0-9_-]{3,32}$/.test(code)) {
      return json(res, 400, { error: "student_code must be 3-32 chars [a-z0-9_-]" });
    }
    if (pw.length < 6) {
      return json(res, 400, { error: "password must be at least 6 characters" });
    }

    const envProfiles = getProfilesMap();
    const envPasswords = getPasswordsMap();
    const registry = readDevStudentsRegistry();
    const students = registry.students || {};

    if (envProfiles[code] || envPasswords[code] || students[code]) {
      return json(res, 409, { error: "Student code already exists" });
    }

    students[code] = {
      student_code: code,
      display_name: name || code,
      password: pw,
      created_at: new Date().toISOString(),
    };

    writeDevStudentsRegistry({ students });
    return json(res, 201, { ok: true, student: { student_code: code, display_name: students[code].display_name } });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};
