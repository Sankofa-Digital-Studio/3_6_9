const { getEnv, json, readBody, signJwt, rateLimit, safeEqual, readDevStudentsRegistry } = require("./_utils");

function normalizeCode(value) {
  return String(value || "").trim().toLowerCase();
}

function getStudentPasswords(){
  const raw = getEnv("STUDENT_PASSWORDS_JSON");
  let obj = {};
  if(raw){
    try{
      const parsed = JSON.parse(raw);
      if(parsed && typeof parsed === "object") obj = parsed;
    } catch {
      // ignore invalid env JSON in dev fallback mode
    }
  }

  const registry = readDevStudentsRegistry();
  const devStudents = registry.students || {};
  for (const [code, item] of Object.entries(devStudents)) {
    if (!item || typeof item !== "object") continue;
    if (!item.password) continue;
    obj[normalizeCode(code)] = String(item.password);
  }

  const normalized = {};
  for (const [code, pw] of Object.entries(obj)) {
    normalized[normalizeCode(code)] = String(pw);
  }

  return normalized;
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    return json(res, 405, { error: "Method not allowed" });
  }

  if (!rateLimit(req, res, { keyPrefix: "student-auth", limit: 60, windowMs: 10 * 60 * 1000 })) {
    return json(res, 429, { error: "Too many attempts. Try again later." });
  }

  try {
    const { student_code, password } = await readBody(req);
    const code = normalizeCode(student_code);
    const givenPassword = String(password || "");
    if(!code || !givenPassword){
      return json(res, 400, { error: "student_code and password required" });
    }

    const passwords = getStudentPasswords();

    const expected = String(passwords[code] || "");
    if(!expected){
      return json(res, 401, { error: "Invalid credentials" });
    }
    const passOk = safeEqual(givenPassword, expected) || safeEqual(givenPassword.trim(), expected.trim());
    if(!passOk){
      return json(res, 401, { error: "Invalid credentials" });
    }

    // Production: require an explicit student signing secret.
    const secret = getEnv("STUDENT_JWT_SECRET");
    if(!secret) return json(res, 500, { error: "STUDENT_JWT_SECRET not set" });

    const token = signJwt(
      { role: "student", student_code: code },
      secret,
      7 * 24 * 60 * 60
    );
    return json(res, 200, { token });
  } catch {
    return json(res, 400, { error: "Invalid request" });
  }
};

